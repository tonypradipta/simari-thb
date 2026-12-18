<?php

namespace Tests\Feature;

use App\Models\Period;
use App\Models\Risk;
use App\Models\Rtp;
use App\Models\UnitReport;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CompletesReport;
use Tests\TestCase;

/**
 * White-box test: AuthController::login, RiskController::saveAssessment, ReportController::submit
 */
class WhiteBoxApiTest extends TestCase
{
    use CompletesReport;
    use DatabaseTransactions;

    private const YEAR = 2030;

    /** Data hanya dapat diisi pada tahun yang periodenya sudah dibuka Super Admin. */
    protected function setUp(): void
    {
        parent::setUp();
        Period::create([
            'id' => 'p-wb-' . self::YEAR, 'name' => 'Periode uji', 'year' => self::YEAR, 'type' => 'tahunan', 'label' => 'Tahunan',
            'open_date' => '2030-01-01', 'close_date' => '2030-12-31', 'deadline' => '2031-01-10', 'status' => 'aktif', 'admin' => 'Super Admin',
        ]);
    }

    private function makeRisk(string $orgId, array $extra = []): Risk
    {
        return Risk::create(array_merge([
            'id' => 'r-wb-' . uniqid(),
            'number' => 'WB-' . uniqid(),
            'org_id' => $orgId,
            'year' => self::YEAR,
            'objective' => 'Sasaran uji',
            'business_process' => 'Proses uji',
            'category' => 'Risiko Operasional',
            'event' => 'Kebocoran pipa distribusi utama',
            'cause' => '',
            'cause_type' => 'C',
            'impact_desc' => 'Gangguan layanan',
            'stakeholders' => 'Pelanggan',
            'fraud_indicator' => false,
            'fraud_scenario' => '',
            'owner' => 'Kabid',
            'status' => 'aktif',
            'controls' => [],
            'occurrence' => Risk::NO_OCCURRENCE,
            'created_at_iso' => now()->toISOString(),
            'updated_at_iso' => now()->toISOString(),
        ], $extra));
    }

    private function actAsUnitUser(): User
    {
        $u = User::where('email', 'distribusi@thb.id')->firstOrFail();
        Sanctum::actingAs($u);
        return $u;
    }

    /* ---------------- AuthController::login ---------------- */

    // WB-13: validasi gagal (format email salah)
    public function test_wb13_login_validation_fails(): void
    {
        $this->postJson('/api/auth/login', ['email' => 'bukan-email', 'password' => '123'])->assertStatus(422);
    }

    // WB-14: email tidak terdaftar / kata sandi salah
    public function test_wb14_login_wrong_credentials(): void
    {
        $this->postJson('/api/auth/login', ['email' => 'distribusi@thb.id', 'password' => 'salah123'])
            ->assertStatus(422)->assertJson(['message' => 'Email atau kata sandi tidak sesuai.']);
    }

    // WB-15: akun nonaktif
    public function test_wb15_login_inactive_account(): void
    {
        User::where('email', 'spi@thb.id')->update(['active' => false]);
        $this->postJson('/api/auth/login', ['email' => 'spi@thb.id', 'password' => 'password123'])->assertStatus(403);
    }

    // WB-16: login berhasil
    public function test_wb16_login_success(): void
    {
        $this->postJson('/api/auth/login', ['email' => 'distribusi@thb.id', 'password' => 'password123'])
            ->assertOk()->assertJsonStructure(['token', 'user']);
    }

    // WB-17: jalur demo lama (demoUserId) ditolak tanpa kata sandi
    public function test_wb17_login_by_user_id_only_is_rejected(): void
    {
        $this->postJson('/api/auth/login', ['demoUserId' => 'u-admin'])
            ->assertStatus(422)->assertJsonMissingPath('token');
    }

    // WB-18: demoUserId diabaikan - kata sandi salah tetap ditolak
    public function test_wb18_login_user_id_does_not_bypass_password(): void
    {
        $this->postJson('/api/auth/login', ['demoUserId' => 'u-admin', 'email' => 'distribusi@thb.id', 'password' => 'salah123'])
            ->assertStatus(422)->assertJsonMissingPath('token');
    }

    /* ---------------- RiskController::saveAssessment ---------------- */

    // WB-19: risiko di luar cakupan divisi
    public function test_wb19_assessment_out_of_scope(): void
    {
        $risk = $this->makeRisk('bag-keu');
        $this->actAsUnitUser();
        $this->putJson("/api/risks/{$risk->id}/assessment", [
            'stage' => 'inheren', 'likelihood' => 3, 'impact' => 3, 'date' => '2030-01-10', 'method' => 'langsung',
        ])->assertStatus(403);
    }

    // WB-20: periode terkunci (laporan sudah diajukan)
    public function test_wb20_assessment_locked_period(): void
    {
        $risk = $this->makeRisk('bag-distribusi');
        UnitReport::create([
            'id' => 'rep-wb-lock', 'org_id' => 'bag-distribusi', 'year' => self::YEAR, 'status' => 'Diajukan',
            'checklist' => [], 'reviewer_notes' => '', 'revision_comments' => '', 'history' => [], 'changed_after_reopen' => false,
        ]);
        $this->actAsUnitUser();
        $this->putJson("/api/risks/{$risk->id}/assessment", [
            'stage' => 'inheren', 'likelihood' => 3, 'impact' => 3, 'date' => '2030-01-10', 'method' => 'langsung',
        ])->assertStatus(403);
    }

    // WB-21: validasi gagal (nilai kemungkinan di luar 1..5)
    public function test_wb21_assessment_validation_fails(): void
    {
        $risk = $this->makeRisk('bag-distribusi');
        $this->actAsUnitUser();
        $this->putJson("/api/risks/{$risk->id}/assessment", [
            'stage' => 'inheren', 'likelihood' => 6, 'impact' => 3, 'date' => '2030-01-10', 'method' => 'langsung',
        ])->assertStatus(422);
    }

    // WB-22: residual sebelum inheren
    public function test_wb22_residual_before_inherent(): void
    {
        $risk = $this->makeRisk('bag-distribusi');
        $this->actAsUnitUser();
        $this->putJson("/api/risks/{$risk->id}/assessment", [
            'stage' => 'residual', 'likelihood' => 2, 'impact' => 2, 'date' => '2030-01-10', 'method' => 'langsung',
        ])->assertStatus(422)->assertJson(['message' => 'Lakukan penilaian inheren terlebih dahulu.']);
    }

    // WB-23: penilaian inheren langsung berhasil, skor dari matriks resmi (bukan perkalian)
    public function test_wb23_inherent_direct_success(): void
    {
        $risk = $this->makeRisk('bag-distribusi');
        $this->actAsUnitUser();
        $this->putJson("/api/risks/{$risk->id}/assessment", [
            'stage' => 'inheren', 'likelihood' => 4, 'impact' => 4, 'date' => '2030-01-10', 'method' => 'langsung',
        ])->assertOk()
            ->assertJsonPath('risk.inherent.score', 19)
            ->assertJsonPath('risk.inherent.level', 'Tinggi');
    }

    // WB-24: penilaian ulang inheren melalui FGD (data prev ada, fgd tidak kosong)
    public function test_wb24_inherent_fgd_overwrite(): void
    {
        $risk = $this->makeRisk('bag-distribusi', [
            'inherent' => ['stage' => 'inheren', 'likelihood' => 2, 'impact' => 2, 'score' => 7, 'level' => 'Rendah', 'date' => '2030-01-01', 'method' => 'langsung'],
        ]);
        $this->actAsUnitUser();
        $this->putJson("/api/risks/{$risk->id}/assessment", [
            'stage' => 'inheren', 'likelihood' => 5, 'impact' => 5, 'date' => '2030-01-15', 'method' => 'fgd',
            'fgd' => ['date' => '2030-01-15', 'respondents' => [['name' => 'R1', 'likelihood' => 5, 'impact' => 5]], 'notes' => '', 'tieResolution' => ''],
        ])->assertOk()->assertJsonPath('risk.inherent.level', 'Sangat Tinggi');
    }

    // WB-25: penilaian residual setelah inheren
    public function test_wb25_residual_success(): void
    {
        $risk = $this->makeRisk('bag-distribusi', [
            'inherent' => ['stage' => 'inheren', 'likelihood' => 4, 'impact' => 4, 'score' => 19, 'level' => 'Tinggi', 'date' => '2030-01-01', 'method' => 'langsung'],
        ]);
        $this->actAsUnitUser();
        $this->putJson("/api/risks/{$risk->id}/assessment", [
            'stage' => 'residual', 'likelihood' => 2, 'impact' => 3, 'date' => '2030-02-01', 'method' => 'langsung',
        ])->assertOk()->assertJsonPath('risk.residual.score', 11);
    }

    // WB-26: penilaian setelah perlakuan (treated risk)
    public function test_wb26_treated_success(): void
    {
        $risk = $this->makeRisk('bag-distribusi', [
            'inherent' => ['stage' => 'inheren', 'likelihood' => 4, 'impact' => 4, 'score' => 19, 'level' => 'Tinggi', 'date' => '2030-01-01', 'method' => 'langsung'],
        ]);
        $this->actAsUnitUser();
        $this->putJson("/api/risks/{$risk->id}/assessment", [
            'stage' => 'perlakuan', 'likelihood' => 1, 'impact' => 2, 'date' => '2030-03-01', 'method' => 'langsung',
        ])->assertOk()->assertJsonPath('risk.treated.level', 'Sangat Rendah');
    }

    /* ---------------- ReportController::submit ---------------- */

    // WB-27: validasi gagal (orgId tidak ada)
    public function test_wb27_submit_validation_fails(): void
    {
        $this->actAsUnitUser();
        $this->postJson('/api/reports/submit', ['orgId' => 'org-tidak-ada', 'year' => self::YEAR])->assertStatus(422);
    }

    // WB-28: divisi di luar cakupan
    public function test_wb28_submit_out_of_scope(): void
    {
        $this->actAsUnitUser();
        $this->postJson('/api/reports/submit', ['orgId' => 'bag-keu', 'year' => self::YEAR])->assertStatus(403);
    }

    // WB-29: status laporan tidak dapat diajukan
    public function test_wb29_submit_wrong_status(): void
    {
        UnitReport::create([
            'id' => 'rep-wb-ok', 'org_id' => 'bag-distribusi', 'year' => self::YEAR, 'status' => 'Disetujui',
            'checklist' => [], 'reviewer_notes' => '', 'revision_comments' => '', 'history' => [], 'changed_after_reopen' => false,
        ]);
        $this->actAsUnitUser();
        $this->postJson('/api/reports/submit', ['orgId' => 'bag-distribusi', 'year' => self::YEAR])->assertStatus(422);
    }

    // WB-30: belum ada risiko
    public function test_wb30_submit_without_risk(): void
    {
        $this->actAsUnitUser();
        $this->postJson('/api/reports/submit', ['orgId' => 'bag-distribusi', 'year' => self::YEAR])
            ->assertStatus(422)->assertJson(['message' => 'Minimal terdapat satu risiko sebelum mengajukan laporan divisi.']);
    }

    // WB-31: risiko fraud tanpa RTP (zero tolerance)
    public function test_wb31_submit_fraud_without_rtp(): void
    {
        $this->makeRisk('bag-distribusi', ['category' => 'Risiko Fraud/Korupsi']);
        $this->actAsUnitUser();
        $this->postJson('/api/reports/submit', ['orgId' => 'bag-distribusi', 'year' => self::YEAR])->assertStatus(422);
    }

    // WB-32: pengajuan pertama berhasil (risiko fraud sudah punya RTP + risiko non-fraud)
    public function test_wb32_submit_success(): void
    {
        $fraud = $this->makeRisk('bag-distribusi', ['category' => 'Risiko Operasional', 'fraud_indicator' => true]);
        $this->makeRisk('bag-distribusi');
        Rtp::create([
            'id' => 'rtp-wb-' . uniqid(), 'risk_id' => $fraud->id, 'strategy' => 'Mengurangi Kemungkinan',
            'description' => 'Rotasi petugas', 'output_indicator' => 'SK rotasi', 'target' => 'Jan–Mar', 'pic' => 'Kasubag',
            'start_date' => '2030-01-01', 'end_date' => '2030-03-31', 'budget' => '', 'expected_level' => 'Rendah',
            'approval_ref' => '', 'status' => 'Belum Dimulai',
        ]);
        $this->completeReport('bag-distribusi', self::YEAR);
        $this->actAsUnitUser();
        $this->postJson('/api/reports/submit', ['orgId' => 'bag-distribusi', 'year' => self::YEAR])
            ->assertOk()->assertJsonPath('report.status', 'Diajukan');
    }

    // WB-33: pengajuan ulang setelah revisi
    public function test_wb33_resubmit_after_revision(): void
    {
        $this->makeRisk('bag-distribusi');
        UnitReport::create([
            'id' => 'rep-wb-rev', 'org_id' => 'bag-distribusi', 'year' => self::YEAR, 'status' => 'Perlu Revisi',
            'checklist' => [], 'reviewer_notes' => '', 'revision_comments' => 'Lengkapi RTP', 'history' => [], 'changed_after_reopen' => false,
        ]);
        $this->completeReport('bag-distribusi', self::YEAR);
        $this->actAsUnitUser();
        $this->postJson('/api/reports/submit', ['orgId' => 'bag-distribusi', 'year' => self::YEAR])
            ->assertOk()->assertJsonPath('report.status', 'Diajukan Ulang');
    }
}
