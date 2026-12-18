<?php

namespace Tests\Feature;

use App\Models\Attachment;
use App\Models\MonitoringEntry;
use App\Models\Risk;
use App\Models\RiskContext;
use App\Models\Rtp;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\ReportReadiness;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Concerns\CompletesReport;
use Tests\TestCase;

class ReportReadinessTest extends TestCase
{
    use CompletesReport;
    use DatabaseTransactions;

    private const ORG = 'bag-umum';

    protected function setUp(): void
    {
        parent::setUp();
        SystemSetting::query()->update(['treated_assessment_enabled' => true]);
        $this->completeReport(self::ORG, 2026);
    }

    private function assertProblem(string $text): void
    {
        $problems = ReportReadiness::problems(self::ORG, 2026);
        $this->assertCount(1, $problems, implode(' | ', $problems));
        $this->assertStringContainsString($text, $problems[0]);
    }

    private function risk(): Risk
    {
        return Risk::where('org_id', self::ORG)->where('year', 2026)->firstOrFail();
    }

    public function test_complete_report_has_no_problem(): void
    {
        $this->assertSame([], ReportReadiness::problems(self::ORG, 2026));
    }

    public function test_context_needs_stakeholders_and_appetite(): void
    {
        RiskContext::where('org_id', self::ORG)->where('year', 2026)
            ->update(['stakeholders' => '', 'stakeholder_items' => json_encode([['name' => ' ']]), 'risk_appetite' => '']);
        $this->assertProblem('Pemangku Kepentingan, Selera Risiko');
    }

    public function test_cause_type_is_required(): void
    {
        $this->risk()->update(['cause_type' => '']);
        $this->assertProblem('UC/C belum dipilih');
    }

    public function test_cancelled_rtp_is_not_a_fraud_mitigation(): void
    {
        $risk = $this->risk();
        $risk->update(['fraud_indicator' => true]);
        Rtp::where('risk_id', $risk->id)->update(['status' => 'Dibatalkan']);
        $this->assertProblem('Risiko fraud belum memiliki RTP mitigasi');
    }

    public function test_treated_risk_follows_system_setting(): void
    {
        $this->risk()->update(['treated' => null, 'fraud_indicator' => true]);
        $this->assertProblem('Treated Risk belum diisi');
        SystemSetting::query()->update(['treated_assessment_enabled' => false]);
        $this->assertSame([], ReportReadiness::problems(self::ORG, 2026));
    }

    public function test_low_scored_fraud_still_needs_treatment_but_other_low_risks_do_not(): void
    {
        $risk = $this->risk();
        $risk->update(['residual' => ['likelihood' => 1, 'impact' => 1, 'score' => 1, 'level' => 'Sangat Rendah'], 'treated' => null]);
        $this->assertSame([], ReportReadiness::problems(self::ORG, 2026));
        $risk->update(['fraud_indicator' => true]);
        $this->assertProblem('Treated Risk belum diisi');
        Rtp::where('risk_id', $risk->id)->update(['status' => 'Dibatalkan']);
        $this->assertCount(2, ReportReadiness::problems(self::ORG, 2026));
    }

    public function test_low_risk_needs_no_evaluation_unless_it_is_fraud(): void
    {
        $risk = $this->risk();
        $risk->update(['residual' => ['likelihood' => 2, 'impact' => 2, 'score' => 7, 'level' => 'Rendah'], 'evaluation' => null]);
        $this->assertSame([], ReportReadiness::problems(self::ORG, 2026));
        $risk->update(['fraud_indicator' => true]);
        $this->assertProblem('Evaluasi Risiko belum diisi');
    }

    public function test_manual_cause_is_enough_while_rca_is_still_a_draft(): void
    {
        $draft = ['whys' => [], 'rootCause' => '', 'fishbone' => [], 'status' => 'draft'];
        $this->risk()->update(['cause' => 'Pipa tua', 'rca' => $draft]);
        $this->assertSame([], ReportReadiness::problems(self::ORG, 2026));
        $this->risk()->update(['cause' => '', 'rca' => $draft]);
        $this->assertProblem('akar penyebab belum diisi');
        $this->risk()->update(['rca' => ['rootCause' => 'Usia pipa'] + $draft]);
        $this->assertSame([], ReportReadiness::problems(self::ORG, 2026));
    }

    public function test_every_active_rtp_needs_monitoring_and_evidence(): void
    {
        $rtp = $this->makeRtp($this->risk());
        $this->assertCount(2, ReportReadiness::problems(self::ORG, 2026));

        $this->addMonitoring($rtp);
        $this->assertProblem('1 RTP belum memiliki foto bukti');

        // Bukti boleh ditautkan lewat catatan monitoring, tetapi berkasnya harus ada
        $evidence = Attachment::where('risk_id', $rtp->risk_id)->firstOrFail();
        MonitoringEntry::where('rtp_id', $rtp->id)->update(['attachment_ids' => json_encode(['berkas-terhapus'])]);
        $this->assertProblem('1 RTP belum memiliki foto bukti');
        MonitoringEntry::where('rtp_id', $rtp->id)->update(['attachment_ids' => json_encode([$evidence->id])]);
        $this->assertSame([], ReportReadiness::problems(self::ORG, 2026));
    }

    public function test_rtp_that_has_not_started_needs_no_monitoring_yet(): void
    {
        $rtp = $this->makeRtp($this->risk());
        $rtp->update(['start_date' => '2099-01-01', 'end_date' => '2099-03-31']);
        $this->assertSame([], ReportReadiness::problems(self::ORG, 2026));
    }

    public function test_only_photos_count_as_evidence(): void
    {
        Attachment::where('risk_id', $this->risk()->id)->update(['mime' => 'application/pdf']);
        $this->assertProblem('RTP belum memiliki foto bukti');
    }

    public function test_server_rejects_incomplete_submission(): void
    {
        // Risiko Rendah tidak wajib dievaluasi, jadi pakai risiko bertingkat Sedang yang belum dievaluasi.
        $this->risk()->update([
            'evaluation' => null,
            'residual' => ['likelihood' => 3, 'impact' => 3, 'score' => 14, 'level' => 'Sedang'],
        ]);
        $this->actingAs(User::findOrFail('u-umm'), 'sanctum')
            ->postJson('/api/reports/submit', ['orgId' => self::ORG, 'year' => 2026])
            ->assertStatus(422)
            ->assertJsonPath('ok', false);
        $this->assertDatabaseHas('unit_reports', ['org_id' => self::ORG, 'year' => 2026, 'status' => 'Draft']);
    }
}
