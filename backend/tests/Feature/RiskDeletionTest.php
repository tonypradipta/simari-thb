<?php

namespace Tests\Feature;

use App\Models\Attachment;
use App\Models\MonitoringEntry;
use App\Models\Risk;
use App\Models\RiskIncident;
use App\Models\Rtp;
use App\Models\UnitReport;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class RiskDeletionTest extends TestCase
{
    use DatabaseTransactions;

    public function test_active_risk_can_be_deleted_with_all_related_data(): void
    {
        $this->reopenQuarters();
        Storage::fake('local');
        Storage::fake('public');
        $this->actingAs(User::findOrFail('u-dst'), 'sanctum');
        UnitReport::where('org_id', 'bag-distribusi')->where('year', 2026)->update(['status' => 'Draft']);

        $this->assertSame('aktif', Risk::findOrFail('r-1')->status);
        $this->post('/api/attachments', [
            'riskId' => 'r-1',
            'rtpId' => 'rtp-1-1',
            'description' => 'Bukti',
            'file' => UploadedFile::fake()->create('bukti.jpg', 10, 'image/jpeg'),
        ], ['Accept' => 'application/json'])->assertCreated();
        $this->postJson('/api/incidents', [
            'riskId' => 'r-1',
            'incidentName' => 'Pipa bocor',
            'incidentDate' => '2026-05-10',
            'probabilityScore' => 3,
            'impactScore' => 3,
        ])->assertCreated();

        $rtpIds = Rtp::where('risk_id', 'r-1')->pluck('id');
        $this->assertNotEmpty($rtpIds);
        $this->assertCount(1, Storage::disk('local')->files('attachments'));

        $this->deleteJson('/api/risks/r-1')->assertOk();

        $this->assertNull(Risk::find('r-1'));
        $this->assertSame(0, Rtp::where('risk_id', 'r-1')->count());
        $this->assertSame(0, MonitoringEntry::whereIn('rtp_id', $rtpIds)->count());
        $this->assertSame(0, RiskIncident::where('risk_id', 'r-1')->count());
        $this->assertSame(0, Attachment::where('risk_id', 'r-1')->count());
        $this->assertCount(0, Storage::disk('local')->files('attachments'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'Hapus Data', 'next' => 'dihapus']);
    }

    public function test_risk_cannot_be_deleted_when_report_is_locked_or_out_of_scope(): void
    {
        UnitReport::where('org_id', 'bag-distribusi')->where('year', 2026)->update(['status' => 'Diajukan']);

        $this->actingAs(User::findOrFail('u-dst'), 'sanctum');
        $this->deleteJson('/api/risks/r-1')->assertStatus(403);

        $this->actingAs(User::findOrFail('u-keu'), 'sanctum');
        $this->deleteJson('/api/risks/r-1')->assertStatus(403);

        $this->assertNotNull(Risk::find('r-1'));
    }
}
