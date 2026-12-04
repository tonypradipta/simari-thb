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
        $user = $request->user();
        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'rtpId' => ['required', 'string', 'exists:rtps,id'],
            'reportDate' => ['required', 'string', 'max:32'],
            'actualDate' => ['nullable', 'string', 'max:32'],
            'actualResult' => ['required', 'string'],
            'status' => ['required', 'in:Belum Dimulai,Berjalan,Selesai,Terlambat,Dibatalkan'],
            'obstacles' => ['nullable', 'string'],
            'effectiveness' => ['required', 'in:Efektif,Cukup Efektif,Kurang Efektif,Belum Dinilai'],
            'attachmentIds' => ['nullable', 'array'],
            'by' => ['nullable', 'string'],
        ]);

        $rtp = Rtp::findOrFail($validated['rtpId']);
        $risk = Risk::findOrFail($rtp->risk_id);
        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($risk->org_id, $scope, true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        if (SimariService::isLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => 'Laporan periode ini sudah terkunci.'], 403);
        }

        $entry = MonitoringEntry::create([
            'id' => $validated['id'] ?? SimariService::uid('mon'),
            'rtp_id' => $rtp->id,
            'report_date' => $validated['reportDate'],
            'actual_date' => $validated['actualDate'] ?? '',
            'actual_result' => $validated['actualResult'],
            'status' => $validated['status'],
            'obstacles' => $validated['obstacles'] ?? '-',
            'effectiveness' => $validated['effectiveness'],
            'attachment_ids' => $validated['attachmentIds'] ?? [],
            'by' => $validated['by'] ?? $user->name,
        ]);

        $rtp->update(['status' => $validated['status']]);
        SimariService::log($user, 'Buat Data', "Monitoring RTP {$rtp->id}", '-', $entry->status);

        return response()->json([
            'entry' => $entry->toFrontendArray(),
            'rtp' => $rtp->fresh()->toFrontendArray(),
        ], 201);
    }
}
