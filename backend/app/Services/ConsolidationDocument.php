<?php

namespace App\Services;

use App\Models\Attachment;
use App\Models\ConsolidationBatch;
use App\Models\MonitoringEntry;
use App\Models\Organization;
use App\Models\Risk;
use App\Models\Rtp;
use DateTimeImmutable;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;

/**
 * Satu-satunya tempat menyeleksi isi dokumen konsolidasi. Pratinjau, Word, dan cetak memakai hasil fungsi ini.
 */
class ConsolidationDocument
{
    public const SCHEMA_VERSION = 1;

    public const DEFAULT_UNIT_TITLE = 'PERUMDA AIR MINUM TIRTA HITA BULELENG';

    /** Hari terakhir tiap triwulan. */
    public const QUARTER_END = ['I' => '03-31', 'II' => '06-30', 'III' => '09-30', 'IV' => '12-31'];

    private const QUARTER_START = ['I' => '01-01', 'II' => '04-01', 'III' => '07-01', 'IV' => '10-01'];

    /**
     * Awal cakupan realisasi. true: sejak 1 Januari (kumulatif). false: sejak awal triwulan.
     * Pedoman yang tersedia belum menetapkan awal cakupan; ubah nilai ini setelah LITBANG memutuskan.
     * Batas akhir triwulan berlaku pada kedua pilihan.
     */
    public const CUMULATIVE = true;

    /** Keterangan bawaan sistem; kurang informatif, jadi diganti uraian kegiatan pengendaliannya. */
    private const GENERIC_CAPTIONS = ['Bukti pendukung', 'Bukti monitoring pengendalian', 'Bukti pelaksanaan kegiatan pengendalian'];

    /** Rentang tanggal realisasi yang boleh masuk dokumen. */
    public static function period(int $year, ?string $triwulan): array
    {
        $start = $triwulan && !self::CUMULATIVE ? self::QUARTER_START[$triwulan] : '01-01';

        return ['start' => "{$year}-{$start}", 'end' => "{$year}-" . self::QUARTER_END[$triwulan ?? 'IV']];
    }

    public static function build(int $year, ?string $triwulan, array $orgIds, ?string $unitTitle = null): array
    {
        $period = self::period($year, $triwulan);
        $orgIds = array_values(array_unique($orgIds));
        $orgs = Organization::all(['id', 'name', 'parent_id'])->keyBy('id');

        $risks = self::risks($year, $orgIds, $orgs);
        $rtps = Rtp::whereIn('risk_id', $risks->pluck('id'))->where('status', '!=', 'Dibatalkan')->orderBy('id')->get()->groupBy('risk_id');
        $monitoring = MonitoringEntry::whereIn('rtp_id', $rtps->flatten()->pluck('id'))->get()
            ->sort(self::newestFirst(...))->groupBy('rtp_id');
        $attachments = Attachment::whereIn('risk_id', $risks->pluck('id'))->where('mime', 'like', 'image/%')
            ->orderBy('uploaded_at')->orderBy('id')->get()->groupBy('risk_id');

        $groups = [];
        $review = [];
        foreach ($orgIds as $orgId) {
            $orgName = $orgs->get($orgId)?->name ?? $orgId;
            $rows = [];
            $docs = [];
            foreach ($risks->where('consolidation_org_id', $orgId) as $risk) {
                $photos = ($attachments->get($risk->id) ?? collect())->keyBy('id');
                $linked = [];
                $base = [
                    'riskId' => $risk->id,
                    'riskNumber' => $risk->number,
                    'event' => $risk->event,
                    'owner' => $risk->owner,
                ];
                $riskRtps = $rtps->get($risk->id) ?? collect();
                if ($riskRtps->isEmpty()) {
                    $rows[] = ['no' => count($rows) + 1] + $base + ['rtp' => null, 'realization' => null];
                }
                foreach ($riskRtps as $rtp) {
                    $no = count($rows) + 1;
                    $inScope = collect();
                    foreach ($monitoring->get($rtp->id) ?? [] as $entry) {
                        foreach (self::photosOf(collect([$entry]), $photos, $rtp) as $photo) {
                            $linked[$photo->id] = true;
                        }
                        if (self::isInPeriod($entry, $period)) {
                            $inScope->push($entry);
                        } elseif ($reason = self::reviewReason($entry, $period)) {
                            $review[] = self::reviewItem($orgName, $risk, 'Catatan monitoring', $entry->report_date ?: '-', $reason);
                        }
                    }
                    $rows[] = ['no' => $no] + $base + [
                        'rtp' => [
                            'id' => $rtp->id,
                            'description' => $rtp->description,
                            'pic' => $rtp->pic,
                            'outputIndicator' => $rtp->output_indicator,
                            'target' => $rtp->target ?? '',
                            'startDate' => $rtp->start_date,
                            'endDate' => $rtp->end_date,
                        ],
                        'realization' => self::realization($inScope->first()),
                    ];
                    foreach (self::photosOf($inScope, $photos, $rtp) as $i => $photo) {
                        $docs[] = ['number' => "{$no}." . ($i + 1), 'caption' => self::caption($photo, $rtp, $risk)] + self::photo($photo);
                    }
                }
                foreach ($photos as $photo) {
                    $reason = self::photoReviewReason($photo, isset($linked[$photo->id]), $riskRtps);
                    if ($reason) {
                        $review[] = self::reviewItem($orgName, $risk, 'Foto', $photo->name, $reason);
                    }
                }
            }
            $groups[] = ['orgId' => $orgId, 'orgName' => $orgName, 'rows' => $rows, 'docs' => $docs];
        }

        return [
            'schemaVersion' => self::SCHEMA_VERSION,
            'year' => $year,
            'triwulan' => $triwulan,
            'cumulative' => self::CUMULATIVE,
            'periodStart' => $period['start'],
            'periodEnd' => $period['end'],
            'unitTitle' => trim((string) $unitTitle) ?: self::DEFAULT_UNIT_TITLE,
            'riskCount' => $risks->count(),
            'groups' => $groups,
            'review' => $review,
        ];
    }

    /** Isi yang tercetak untuk satu unit, tanpa atribut teknis berkas, sebagai dasar mendeteksi perubahan. */
    public static function printedContent(array $document, string $orgId): array
    {
        $group = collect($document['groups'] ?? [])->firstWhere('orgId', $orgId) ?? ['rows' => [], 'docs' => []];

        // Diratakan dan diurutkan karena kolom JSON MySQL tidak mempertahankan urutan kunci.
        $content = Arr::dot([
            'rows' => $group['rows'],
            'docs' => array_map(fn ($d) => [$d['number'], $d['caption'], $d['attachmentId']], $group['docs']),
        ]);
        ksort($content);

        return $content;
    }

    /** Path berkas yang dirujuk arsip konsolidasi; berkasnya tidak boleh dihapus selama batch masih ada. */
    public static function archivedPaths(): array
    {
        return ConsolidationBatch::whereNotNull('snapshot')
            ->get(['id', 'snapshot'])
            ->flatMap(fn (ConsolidationBatch $b) => self::paths($b->snapshot ?? []))
            ->unique()->values()->all();
    }

    public static function paths(array $document): array
    {
        return collect($document['groups'] ?? [])->flatMap(fn ($g) => array_column($g['docs'], 'path'))->filter()->unique()->values()->all();
    }

    /** Tiap risiko masuk ke unit terpilih yang terdekat agar induk dan anak tidak menghitungnya dua kali. */
    private static function risks(int $year, array $orgIds, Collection $orgs): Collection
    {
        $selected = array_flip($orgIds);
        $nearest = function (string $orgId) use ($selected, $orgs): ?string {
            $seen = [];
            for ($id = $orgId; $id && !isset($seen[$id]); $id = $orgs->get($id)?->parent_id) {
                if (isset($selected[$id])) {
                    return $id;
                }
                $seen[$id] = true;
            }

            return null;
        };

        return Risk::where('year', $year)->where('status', '!=', 'arsip')->orderByDesc('created_at_iso')->orderBy('id')->get()
            ->each(fn (Risk $r) => $r->consolidation_org_id = $nearest($r->org_id))
            ->filter(fn (Risk $r) => $r->consolidation_org_id !== null)
            ->values();
    }

    /** Terbaru lebih dahulu: tanggal laporan, waktu pencatatan, lalu id agar hasilnya tetap saat tanggal sama. */
    private static function newestFirst(MonitoringEntry $a, MonitoringEntry $b): int
    {
        return [$b->report_date, (string) $b->created_at, $b->id] <=> [$a->report_date, (string) $a->created_at, $a->id];
    }

    private static function isDate(?string $value): bool
    {
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', (string) $value);

        return $date !== false && $date->format('Y-m-d') === $value;
    }

    private static function within(string $date, array $period): bool
    {
        return $date >= $period['start'] && $date <= $period['end'];
    }

    private static function isInPeriod(MonitoringEntry $entry, array $period): bool
    {
        return self::isDate($entry->report_date) && self::within($entry->report_date, $period)
            && (!$entry->actual_date || (self::isDate($entry->actual_date) && $entry->actual_date <= $period['end']));
    }

    private static function reviewReason(MonitoringEntry $entry, array $period): ?string
    {
        if (!self::isDate($entry->report_date) || ($entry->actual_date && !self::isDate($entry->actual_date))) {
            return 'Tanggal tidak sah';
        }
        if (substr($entry->report_date, 0, 4) !== substr($period['end'], 0, 4)) {
            return 'Tanggal laporan di luar tahun dokumen';
        }
        if ($entry->report_date <= $period['end']) {
            return $entry->report_date >= $period['start'] ? 'Tanggal realisasi melewati akhir triwulan' : null;
        }

        return $entry->actual_date && self::within($entry->actual_date, $period)
            ? 'Realisasi dalam periode, tetapi dilaporkan setelah akhir triwulan'
            : null;
    }

    private static function photoReviewReason(Attachment $photo, bool $linked, Collection $riskRtps): ?string
    {
        if ($photo->rtp_id && !$riskRtps->contains('id', $photo->rtp_id)) {
            return 'Kegiatan pengendaliannya tidak ditemukan atau dibatalkan';
        }

        return $linked ? null : 'Tidak dikaitkan ke catatan monitoring sehingga periodenya tidak diketahui';
    }

    private static function reviewItem(string $orgName, Risk $risk, string $type, string $name, string $reason): array
    {
        return ['orgName' => $orgName, 'riskNumber' => $risk->number, 'type' => $type, 'name' => $name, 'reason' => $reason];
    }

    private static function realization(?MonitoringEntry $entry): ?array
    {
        return $entry ? [
            'id' => $entry->id,
            'reportDate' => $entry->report_date,
            'actualDate' => $entry->actual_date ?? '',
            'status' => $entry->status,
            'obstacles' => $entry->obstacles ?? '-',
        ] : null;
    }

    private static function photosOf(Collection $entries, Collection $photos, Rtp $rtp): array
    {
        $ids = $entries->flatMap(fn (MonitoringEntry $m) => $m->attachment_ids ?? [])->flip();

        return $photos->filter(fn (Attachment $a) => $ids->has($a->id) && (!$a->rtp_id || $a->rtp_id === $rtp->id))->values()->all();
    }

    private static function caption(Attachment $photo, Rtp $rtp, Risk $risk): string
    {
        $description = trim((string) $photo->description);

        return $description === '' || in_array($description, self::GENERIC_CAPTIONS, true) ? ($rtp->description ?: $risk->event) : $description;
    }

    private static function photo(Attachment $photo): array
    {
        return ['attachmentId' => $photo->id, 'name' => $photo->name, 'mime' => $photo->mime, 'path' => $photo->disk_path];
    }
}
