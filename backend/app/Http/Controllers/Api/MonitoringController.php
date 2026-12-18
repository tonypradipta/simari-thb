<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\MonitoringEntry;
use App\Models\Risk;
use App\Models\Rtp;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MonitoringController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $scope = SimariService::scopeOrgIds($request->user());
        $riskIds = Risk::whereIn('org_id', $scope)->pluck('id');
        $rtpIds = Rtp::whereIn('risk_id', $riskIds)->pluck('id');
        $entries = MonitoringEntry::whereIn('rtp_id', $rtpIds)->orderByDesc('report_date')->get()->map->toFrontendArray()->values();

        return response()->json(['data' => $entries]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate(['rtpId' => ['required', 'string', 'exists:rtps,id']] + self::RULES);
        $rtp = Rtp::findOrFail($validated['rtpId']);
        if ($deny = $this->denyChange($request, $rtp, [$validated['reportDate']], true)) {
            return $deny;
        }

        if ($deny = self::denyForeignEvidence($rtp, $validated['attachmentIds'] ?? [])) {
            return $deny;
        }

        $entry = MonitoringEntry::create([
            'id' => $validated['id'] ?? SimariService::uid('mon'),
            'rtp_id' => $rtp->id,
            'by' => $validated['by'] ?? $request->user()->name,
        ] + self::attributes($validated));

        return $this->saved($rtp, $entry, 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $entry = MonitoringEntry::findOrFail($id);
        $rtp = Rtp::findOrFail($entry->rtp_id);
        $validated = $request->validate(self::RULES);
        // Triwulan catatan lama dan triwulan tanggal barunya sama-sama harus masih terbuka.
        if ($deny = $this->denyChange($request, $rtp, [$entry->report_date, $validated['reportDate']], $entry->report_date !== $validated['reportDate'])) {
            return $deny;
        }
        // Kaitan lama tidak diperiksa ulang agar catatan terdahulu tetap dapat disunting.
        $added = array_values(array_diff($validated['attachmentIds'] ?? [], $entry->attachment_ids ?? []));
        if ($deny = self::denyForeignEvidence($rtp, $added)) {
            return $deny;
        }
        $entry->update(self::attributes($validated));

        return $this->saved($rtp, $entry->fresh(), 200);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $entry = MonitoringEntry::findOrFail($id);
        $rtp = Rtp::findOrFail($entry->rtp_id);
        if ($deny = $this->denyChange($request, $rtp, [$entry->report_date])) {
            return $deny;
        }
        $entry->delete();
        $this->syncStatus($rtp);
        SimariService::markConsolidationsChanged($rtp->risk->org_id, (int) $rtp->risk->year, true);
        SimariService::log($request->user(), 'Hapus Data', "Monitoring RTP {$rtp->id}", $entry->actual_result, 'dihapus');

        return response()->json(['ok' => true, 'rtp' => $rtp->fresh()->toFrontendArray()]);
    }

    private const RULES = [
        'id' => ['nullable', 'string', 'max:64'],
        'reportDate' => ['required', 'date_format:Y-m-d'],
        'actualDate' => ['nullable', 'date_format:Y-m-d'],
        'actualResult' => ['required', 'string'],
        'status' => ['required', 'in:Belum Dimulai,Berjalan,Selesai,Terlambat,Dibatalkan'],
        'obstacles' => ['nullable', 'string'],
        'effectiveness' => ['required', 'in:Efektif,Kurang Efektif'],
        'attachmentIds' => ['nullable', 'array'],
        'attachmentIds.*' => ['string', 'max:64'],
        'by' => ['nullable', 'string'],
    ];

    private static function attributes(array $validated): array
    {
        return [
            'report_date' => $validated['reportDate'],
            'actual_date' => $validated['actualDate'] ?? '',
            'actual_result' => $validated['actualResult'],
            'status' => $validated['status'],
            'obstacles' => $validated['obstacles'] ?? '-',
            'effectiveness' => $validated['effectiveness'],
            'attachment_ids' => $validated['attachmentIds'] ?? [],
        ];
    }

    /**
     * @param  string[]  $reportDates  tanggal laporan yang disentuh; progres dicatat per triwulan tanggal laporannya.
     * @param  bool  $newDate  tanggal terakhir di $reportDates baru diisi, jadi wajib berada dalam tahun periode risiko.
     */
    private function denyChange(Request $request, Rtp $rtp, array $reportDates, bool $newDate = false): ?JsonResponse
    {
        $user = $request->user();
        $risk = $rtp->risk;
        if (!in_array($risk->org_id, SimariService::scopeOrgIds($user), true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        if (SimariService::isMonitoringLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => SimariService::lockMessage((int) $risk->year, 'Monitoring terkunci: laporan sedang diperiksa, dikunci, atau periode sudah ditutup.')], 403);
        }
        $year = (int) $risk->year;
        if ($newDate && !str_starts_with((string) end($reportDates), "{$year}-")) {
            return response()->json(['message' => "Tanggal laporan harus berada dalam periode {$year}."], 422);
        }
        // Daftar RTP sama sepanjang tahun; yang dikunci adalah progres pada triwulan yang berakhir atau ditutup admin.
        foreach (array_unique($reportDates) as $date) {
            $tw = SimariService::triwulanOfMonth((int) substr((string) $date, 5, 2) ?: 1);
            if ($message = SimariService::triwulanClosedMessage($user, $year, $tw)) {
                return response()->json(['message' => $message], 403);
            }
        }

        return null;
    }

    /** Bukti harus milik risiko yang sama dan tidak sudah tercatat untuk RTP lain. */
    private static function denyForeignEvidence(Rtp $rtp, array $attachmentIds): ?JsonResponse
    {
        $ids = array_unique($attachmentIds);
        $valid = Attachment::whereIn('id', $ids)->where('risk_id', $rtp->risk_id)->whereIn('rtp_id', ['', $rtp->id])->count();

        return $valid === count($ids) ? null : response()->json(['message' => 'Bukti tidak sesuai dengan risiko atau RTP ini.'], 422);
    }

    /** Status RTP mengikuti catatan terbaru. */
    private function syncStatus(Rtp $rtp): void
    {
        $latest = $rtp->monitoringEntries()->orderByDesc('report_date')->orderByDesc('created_at')->orderByDesc('id')->first();
        $rtp->update(['status' => $latest->status ?? 'Belum Dimulai']);
    }

    /** Catatan baru dan perubahannya tampil di Riwayat Progres, jadi tidak dicatat lagi di Audit Trail. */
    private function saved(Rtp $rtp, MonitoringEntry $entry, int $code): JsonResponse
    {
        $this->syncStatus($rtp);
        SimariService::markConsolidationsChanged($rtp->risk->org_id, (int) $rtp->risk->year, true);

        return response()->json([
            'entry' => $entry->toFrontendArray(),
            'rtp' => $rtp->fresh()->toFrontendArray(),
        ], $code);
    }
}
