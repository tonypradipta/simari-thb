<?php

namespace App\Services;

use App\Models\Attachment;
use App\Models\MonitoringEntry;
use App\Models\Risk;
use App\Models\RiskContext;
use App\Models\Rtp;
use App\Models\SystemSetting;
use Illuminate\Support\Collection;

/**
 * Syarat kelengkapan laporan divisi sebelum diajukan.
 * Aturannya harus sama dengan frontend/components/report/unit-checklist.ts.
 */
class ReportReadiness
{
    /** @return string[] Daftar syarat yang belum terpenuhi; kosong berarti laporan siap diajukan. */
    public static function problems(string $orgId, int $year): array
    {
        $risks = Risk::whereIn('org_id', SimariService::descendantIds($orgId))
            ->where('year', $year)
            ->where('status', '!=', 'arsip')
            ->orderBy('number')
            ->get();
        if ($risks->isEmpty()) {
            return ['Minimal terdapat satu risiko sebelum mengajukan laporan divisi.'];
        }

        $rtps = Rtp::whereIn('risk_id', $risks->pluck('id'))->where('status', '!=', 'Dibatalkan')->get();
        $withRtp = $rtps->pluck('risk_id')->unique()->flip();
        $hasRtp = fn (Risk $r) => $withRtp->has($r->id);
        $isFraud = fn (Risk $r) => RiskEngine::isFraud($r->category, (bool) $r->fraud_indicator);
        $needsTreatment = $risks->filter(fn (Risk $r) => $isFraud($r)
            || in_array(($r->residual ?? $r->inherent)['level'] ?? null, ['Sangat Tinggi', 'Tinggi', 'Sedang'], true));

        $problems = [];
        $require = function (string $label, Collection $failing) use (&$problems) {
            if ($failing->isNotEmpty()) {
                $problems[] = $label . ' ' . self::numbers($failing);
            }
        };

        $missingContext = self::missingContext(RiskContext::where('org_id', $orgId)->where('year', $year)->first());
        if ($missingContext) {
            $problems[] = 'Konteks belum dilengkapi: ' . implode(', ', $missingContext);
        }

        $require('Risiko fraud belum memiliki RTP mitigasi:', $risks->filter(fn ($r) => $isFraud($r) && !$hasRtp($r)));
        $require('Pernyataan risiko kosong pada', $risks->filter(fn ($r) => self::blank($r->event)));
        $require('Sebab / akar penyebab belum diisi pada', $risks->filter(fn ($r) => self::blank($r->cause) && self::blank($r->rca['rootCause'] ?? '')));
        $require('Dampak belum diisi pada', $risks->filter(fn ($r) => self::blank($r->impact_desc)));
        $require('UC/C belum dipilih pada', $risks->filter(fn ($r) => !in_array($r->cause_type, ['UC', 'C'], true)));
        $require('Penilaian Inheren belum diisi pada', $risks->filter(fn ($r) => !$r->inherent));
        $require('Penilaian Residual belum diisi pada', $risks->filter(fn ($r) => !$r->residual));
        // Risiko Rendah / Sangat Rendah non-fraud tidak tampil di Evaluasi Risiko (isLowRisk di frontend), jadi tidak wajib dievaluasi.
        $isLow = fn (Risk $r) => !$isFraud($r) && in_array(($r->residual ?? $r->inherent)['level'] ?? null, ['Rendah', 'Sangat Rendah'], true);
        $require('Evaluasi Risiko belum diisi pada', $risks->filter(fn ($r) => !$r->evaluation && !$isLow($r)));
        $require('RTP belum dibuat untuk', $needsTreatment->filter(fn ($r) => !$isFraud($r) && !$hasRtp($r)));
        if (SystemSetting::first()?->treated_assessment_enabled) {
            $require('Penilaian Treated Risk belum diisi pada', $needsTreatment->filter(fn ($r) => !$r->treated));
        }

        // Setiap RTP aktif yang jadwalnya sudah mulai: minimal satu catatan monitoring dan satu foto bukti.
        $today = now('Asia/Makassar')->toDateString();
        $due = $rtps->filter(fn (Rtp $t) => (string) $t->start_date <= $today);
        $entries = MonitoringEntry::whereIn('rtp_id', $rtps->pluck('id'))->get()->groupBy('rtp_id');
        $photos = Attachment::whereIn('risk_id', $risks->pluck('id'))->where('mime', 'like', 'image/%')->get();
        $photoIds = $photos->pluck('id')->flip();
        $evidenced = $photos->pluck('rtp_id')->flip();
        $hasEvidence = fn (Rtp $t) => $evidenced->has($t->id)
            || $entries->get($t->id, collect())->contains(fn ($m) => collect($m->attachment_ids)->contains(fn ($id) => $photoIds->has($id)));
        $risksOf = fn (Collection $list) => $risks->whereIn('id', $list->pluck('risk_id'));

        $unmonitored = $due->filter(fn ($t) => !$entries->has($t->id));
        $require($unmonitored->count() . ' RTP belum memiliki catatan monitoring pada', $risksOf($unmonitored));
        $unproven = $due->reject($hasEvidence);
        $require($unproven->count() . ' RTP belum memiliki foto bukti pada', $risksOf($unproven));

        return $problems;
    }

    /** @return string[] */
    private static function missingContext(?RiskContext $context): array
    {
        if (!$context) {
            return ['data konteks periode ini belum dibuat'];
        }
        $hasItem = fn (?array $items) => collect($items)->contains(fn ($i) => !self::blank($i['name'] ?? ''));

        return array_keys(array_filter([
            'Pemilik Risiko' => self::blank($context->owner),
            'Sasaran Strategis' => !$hasItem($context->strategic_items) && self::blank($context->strategic_objective),
            'Proses Bisnis' => !$hasItem($context->business_process_items) && self::blank($context->business_process),
            'Pemangku Kepentingan' => !$hasItem($context->stakeholder_items) && self::blank($context->stakeholders),
            'Selera Risiko' => self::blank($context->risk_appetite ?? '10'),
        ]));
    }

    private static function blank(?string $value): bool
    {
        return trim((string) $value) === '';
    }

    private static function numbers(Collection $risks): string
    {
        $shown = $risks->take(3)->pluck('number')->implode(', ');

        return $risks->count() > 3 ? $shown . ', dan ' . ($risks->count() - 3) . ' risiko lainnya' : $shown;
    }
}
