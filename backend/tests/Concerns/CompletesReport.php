<?php

namespace Tests\Concerns;

use App\Models\Attachment;
use App\Models\MonitoringEntry;
use App\Models\Risk;
use App\Models\RiskContext;
use App\Models\Rtp;
use App\Services\SimariService;

/** Melengkapi data divisi sampai semua syarat pengajuan laporan terpenuhi. */
trait CompletesReport
{
    private function completeReport(string $orgId, int $year): void
    {
        RiskContext::updateOrCreate(['org_id' => $orgId, 'year' => $year], [
            'owner' => 'Kepala Divisi', 'owner_position' => 'Kepala Divisi', 'coordinator' => 'Litbang', 'scope' => 'Divisi',
            'strategic_objective' => 'Layanan andal', 'program' => '-', 'business_process' => 'Distribusi air', 'kpi' => '-',
            'internal_factors' => '-', 'external_factors' => '-', 'stakeholders' => 'Pelanggan', 'regulations' => '-',
            'policies' => '-', 'sop_refs' => '-', 'risk_appetite' => '10', 'status' => 'draft', 'updated_at_iso' => now()->toISOString(),
        ]);

        $score = ['likelihood' => 3, 'impact' => 3, 'score' => 14, 'level' => 'Sedang'];
        foreach (Risk::whereIn('org_id', SimariService::descendantIds($orgId))->where('year', $year)->get() as $risk) {
            $risk->update([
                'cause' => $risk->cause ?: 'Pipa tua',
                'inherent' => $risk->inherent ?? $score,
                'residual' => $risk->residual ?? $score,
                'treated' => $risk->treated ?? $score,
                'evaluation' => $risk->evaluation ?? ['decision' => 'Perlu Perlakuan'],
            ]);
            if (!$risk->rtps()->where('status', '!=', 'Dibatalkan')->exists()) {
                $this->makeRtp($risk);
            }
            foreach ($risk->rtps()->get() as $rtp) {
                $this->addMonitoring($rtp);
                $this->addEvidence($rtp);
            }
        }
    }

    private function makeRtp(Risk $risk, string $status = 'Berjalan'): Rtp
    {
        return Rtp::create([
            'id' => SimariService::uid('rtp'), 'risk_id' => $risk->id, 'strategy' => 'Mengurangi Kemungkinan',
            'description' => 'Penggantian pipa', 'output_indicator' => 'Laporan', 'target' => 'Jan–Mar', 'pic' => 'Kasubag',
            'start_date' => "{$risk->year}-01-01", 'end_date' => "{$risk->year}-03-31", 'budget' => '',
            'expected_level' => 'Rendah', 'approval_ref' => '', 'status' => $status,
        ]);
    }

    private function addMonitoring(Rtp $rtp, array $attachmentIds = []): void
    {
        MonitoringEntry::create([
            'id' => SimariService::uid('mon'), 'rtp_id' => $rtp->id, 'report_date' => '2026-03-01', 'actual_date' => '',
            'actual_result' => 'Berjalan', 'status' => 'Berjalan', 'obstacles' => '-', 'effectiveness' => 'Efektif',
            'attachment_ids' => $attachmentIds, 'by' => 'Uji',
        ]);
    }

    private function addEvidence(Rtp $rtp): void
    {
        Attachment::create([
            'id' => SimariService::uid('att'), 'name' => 'bukti.jpg', 'mime' => 'image/jpeg', 'size' => 10,
            'description' => 'Bukti', 'uploaded_at' => now()->toISOString(), 'uploaded_by' => 'Uji',
            'risk_id' => $rtp->risk_id, 'rtp_id' => $rtp->id, 'org_id' => $rtp->risk->org_id,
        ]);
    }
}
