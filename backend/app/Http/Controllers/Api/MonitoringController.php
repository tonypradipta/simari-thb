<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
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
        if ($deny = $this->denyChange($request, $rtp)) {
            return $deny;
        }

        $entry = MonitoringEntry::create([
            'id' => $validated['id'] ?? SimariService::uid('mon'),
            'rtp_id' => $rtp->id,
            'by' => $validated['by'] ?? $request->user()->name,
        ] + self::attributes($validated));

        return $this->saved($request, $rtp, $entry, 'Buat Data', 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $entry = MonitoringEntry::findOrFail($id);
        $rtp = Rtp::findOrFail($entry->rtp_id);
        if ($deny = $this->denyChange($request, $rtp)) {
            return $deny;
        }
        $entry->update(self::attributes($request->validate(self::RULES)));

        return $this->saved($request, $rtp, $entry->fresh(), 'Ubah Data', 200);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $entry = MonitoringEntry::findOrFail($id);
        $rtp = Rtp::findOrFail($entry->rtp_id);
        if ($deny = $this->denyChange($request, $rtp)) {
            return $deny;
        }
        $entry->delete();
        $this->syncStatus($rtp);
        SimariService::markChangedAfterReopen($rtp->risk->org_id, (int) $rtp->risk->year);
        SimariService::log($request->user(), 'Hapus Data', "Monitoring RTP {$rtp->id}", $entry->actual_result, 'dihapus');

        return response()->json(['ok' => true, 'rtp' => $rtp->fresh()->toFrontendArray()]);
    }

    private const RULES = [
        'id' => ['nullable', 'string', 'max:64'],
        'reportDate' => ['required', 'string', 'max:32'],
        'actualDate' => ['nullable', 'string', 'max:32'],
        'actualResult' => ['required', 'string'],
        'status' => ['required', 'in:Belum Dimulai,Berjalan,Selesai,Terlambat,Dibatalkan'],
        'obstacles' => ['nullable', 'string'],
        'effectiveness' => ['required', 'in:Efektif,Kurang Efektif'],
        'attachmentIds' => ['nullable', 'array'],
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

    private function denyChange(Request $request, Rtp $rtp): ?JsonResponse
    {
        $user = $request->user();
        $risk = $rtp->risk;
        if (!in_array($risk->org_id, SimariService::scopeOrgIds($user), true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        if (SimariService::isMonitoringLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => 'Monitoring terkunci: laporan sedang diperiksa, dikunci, atau periode sudah ditutup.'], 403);
        }

        return null;
    }

    /** Status RTP mengikuti catatan terbaru. */
    private function syncStatus(Rtp $rtp): void
    {
        $latest = $rtp->monitoringEntries()->orderByDesc('report_date')->orderByDesc('created_at')->first();
        $rtp->update(['status' => $latest->status ?? 'Belum Dimulai']);
    }

    private function saved(Request $request, Rtp $rtp, MonitoringEntry $entry, string $action, int $code): JsonResponse
    {
        $this->syncStatus($rtp);
        SimariService::markChangedAfterReopen($rtp->risk->org_id, (int) $rtp->risk->year);
        SimariService::log($request->user(), $action, "Monitoring RTP {$rtp->id}", '-', $entry->status);

        return response()->json([
            'entry' => $entry->toFrontendArray(),
            'rtp' => $rtp->fresh()->toFrontendArray(),
        ], $code);
    }
}
