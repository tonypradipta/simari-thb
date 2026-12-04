<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SimariApiTest extends TestCase
{
    use DatabaseTransactions;

    public function test_health_and_public_login_options(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertJson(['status' => 'ok', 'app' => 'SIMARI THB']);

        $this->getJson('/api/public/login-options')
            ->assertOk()
            ->assertJsonStructure(['users', 'orgs']);
    }

    public function test_login_validation_disabled_account_and_bootstrap_scoping(): void
    {
        $this->postJson('/api/auth/login', [
            'email' => 'distribusi@thb.id',
            'password' => 'wrongpass',
        ])->assertStatus(422);

        $this->postJson('/api/auth/login', [
            'email' => 'spi@thb.id',
            'password' => 'password123',
        ])->assertStatus(403);

        $res = $this->postJson('/api/auth/login', [
            'email' => 'distribusi@thb.id',
            'password' => 'password123',
        ])->assertOk();

        $token = $res->json('token');
        $this->assertNotEmpty($token);

        $bootstrap = $this->withToken($token)
            ->getJson('/api/bootstrap')
            ->assertOk();

        $risks = $bootstrap->json('risks');
        $this->assertNotEmpty($risks);
        foreach ($risks as $risk) {
            $this->assertContains($risk['orgId'], ['bag-distribusi', 'sek-jaringan', 'sek-nrw']);
        }
    }

    public function test_risk_lifecycle_and_official_matrix_assessment(): void
    {
        $user = User::findOrFail('u-dst');
        $this->actingAs($user, 'sanctum');

        // Create draft risk
        $create = $this->postJson('/api/risks', [
            'year' => 2026,
            'objective' => 'Menjamin pasokan air',
            'businessProcess' => 'Distribusi',
            'category' => 'Risiko Operasional',
            'event' => 'Kebocoran pipa utama distribusi',
            'cause' => 'Tekanan berlebih',
            'causeType' => 'C',
            'impactDesc' => 'Gangguan suplai',
            'stakeholders' => 'Pelanggan',
            'fraudIndicator' => false,
            'owner' => 'Ni Made Sri Wahyuni',
            'status' => 'draft',
        ])->assertCreated();

        $riskId = $create->json('risk.id');

        // Residual before inherent must fail
        $this->putJson("/api/risks/{$riskId}/assessment", [
            'stage' => 'residual',
            'likelihood' => 3,
            'impact' => 3,
            'date' => '2026-03-15',
            'method' => 'langsung',
        ])->assertStatus(422);

        // Inherent 4x4 => score 19 (Tinggi) per official 5x5 matrix
        $this->putJson("/api/risks/{$riskId}/assessment", [
            'stage' => 'inheren',
            'likelihood' => 4,
            'impact' => 4,
            'date' => '2026-03-15',
            'method' => 'langsung',
        ])->assertOk()
            ->assertJsonPath('risk.inherent.score', 19)
            ->assertJsonPath('risk.inherent.level', 'Tinggi');

        // Duplicate and delete draft
        $dup = $this->postJson("/api/risks/{$riskId}/duplicate")->assertCreated();
        $dupId = $dup->json('risk.id');
        $this->deleteJson("/api/risks/{$dupId}")->assertOk();
    }

    public function test_fraud_zero_tolerance_and_report_workflow(): void
    {
        $unitUser = User::findOrFail('u-dst');
        $admin = User::findOrFail('u-admin');

        $this->actingAs($unitUser, 'sanctum');

        // r-6 is seeded fraud risk in bag-distribusi
        $this->postJson('/api/rtps', [
            'riskId' => 'r-6',
            'strategy' => 'Menerima Risiko',
            'description' => 'Terima saja',
            'outputIndicator' => 'None',
            'pic' => 'Ni Made Sri Wahyuni',
            'startDate' => '2026-03-01',
            'endDate' => '2026-06-30',
            'expectedLevel' => 'Rendah',
            'status' => 'Belum Dimulai',
        ])->assertStatus(422);

        // Cannot delete last RTP of fraud risk (rtp-6-1)
        $this->deleteJson('/api/rtps/rtp-6-1')->assertStatus(422);

        // Submit unit report for bag-distribusi 2026
        $this->postJson('/api/reports/submit', [
            'orgId' => 'bag-distribusi',
            'year' => 2026,
        ])->assertOk()
            ->assertJsonPath('report.status', 'Diajukan');

        // Locked user cannot edit risk once submitted
        $this->putJson('/api/risks/r-1/occurrence', [
            'semester1' => 1,
            'semester2' => 0,
        ])->assertStatus(403);

        // Admin approves & consolidates, then reopens, then user edits -> flags consolidation
        $this->actingAs($admin, 'sanctum');
        $this->postJson('/api/reports/rep-bag-distribusi-2026/review', [
            'action' => 'setujui',
            'note' => 'Lengkap',
        ])->assertOk()
            ->assertJsonPath('report.status', 'Disetujui');

        $kons = $this->postJson('/api/consolidations', [
            'year' => 2026,
            'orgIds' => ['bag-distribusi'],
            'riskCount' => 6,
        ])->assertCreated();
        $batchId = $kons->json('batch.id');

        $this->postJson('/api/reports/rep-bag-distribusi-2026/review', [
            'action' => 'buka',
            'note' => 'Perbaikan minor',
        ])->assertOk()
            ->assertJsonPath('report.changedAfterReopen', true);

        $this->actingAs($unitUser, 'sanctum');
        $this->putJson('/api/risks/r-1/occurrence', [
            'semester1' => 2,
            'semester2' => 1,
        ])->assertOk();

        $this->actingAs($admin, 'sanctum');
        $consolidations = $this->getJson('/api/consolidations')->assertOk()->json('data');
        $flaggedBatch = collect($consolidations)->firstWhere('id', $batchId);
        $this->assertTrue($flaggedBatch['flagged']);
    }

    public function test_attachment_upload_and_delete(): void
    {
        Storage::fake('public');
        $unitUser = User::findOrFail('u-dst');
        $this->actingAs($unitUser, 'sanctum');

        $file = UploadedFile::fake()->create('bukti.pdf', 120, 'application/pdf');
        $res = $this->post('/api/attachments', [
            'riskId' => 'r-1',
            'rtpId' => 'rtp-1-1',
            'description' => 'Bukti uji upload',
            'file' => $file,
        ], ['Accept' => 'application/json'])->assertCreated();

        $attId = $res->json('attachment.id');
        $this->deleteJson("/api/attachments/{$attId}")->assertOk();
    }
}
