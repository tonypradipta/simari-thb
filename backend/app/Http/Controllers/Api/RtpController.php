<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Risk;
use App\Models\Rtp;
use App\Services\RiskEngine;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RtpController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $scope = SimariService::scopeOrgIds($request->user());
        $riskIds = Risk::whereIn('org_id', $scope)->pluck('id');
        $rtps = Rtp::whereIn('risk_id', $riskIds)->get()->map->toFrontendArray()->values();

        return response()->json(['data' => $rtps]);
    }

    public function store(Request $request): JsonResponse
    {
        return $this->upsert($request, null);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        return $this->upsert($request, $id);
    }

    private function upsert(Request $request, ?string $id): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'riskId' => ['required', 'string', 'exists:risks,id'],
            'strategy' => ['required', 'string', 'max:64'],
            'description' => ['required', 'string'],
            'outputIndicator' => ['required', 'string'],
            'target' => ['nullable', 'string'],
            'pic' => ['required', 'string'],
            'startDate' => ['required', 'string', 'max:32'],
            'endDate' => ['required', 'string', 'max:32'],
            'budget' => ['nullable', 'string'],
            'expectedLevel' => ['required', 'string', 'max:32'],
            'approvalRef' => ['nullable', 'string'],
            'status' => ['required', 'in:Belum Dimulai,Berjalan,Selesai,Terlambat,Dibatalkan'],
        ]);

        if ($validated['endDate'] < $validated['startDate']) {
            return response()->json(['ok' => false, 'message' => 'Target selesai tidak boleh sebelum tanggal mulai.'], 422);
        }

        $risk = Risk::findOrFail($validated['riskId']);
        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($risk->org_id, $scope, true)) {
            return response()->json(['ok' => false, 'message' => 'Risiko di luar cakupan akses Anda.'], 403);
        }
        if (SimariService::isLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['ok' => false, 'message' => SimariService::lockMessage((int) $risk->year, 'Laporan periode ini sudah terkunci.')], 403);
        }

        if (RiskEngine::isFraud($risk->category, (bool) $risk->fraud_indicator) && $validated['strategy'] === 'Menerima Risiko') {
            return response()->json([
                'ok' => false,
                'message' => 'Risiko fraud/korupsi berlaku prinsip zero tolerance: strategi "Menerima Risiko" tidak diperbolehkan.',
            ], 422);
        }

        $rtpId = $id ?? $validated['id'] ?? SimariService::uid('rtp');
        $existing = Rtp::find($rtpId);
        if ($existing && $existing->risk_id !== $risk->id) {
            return response()->json(['ok' => false, 'message' => 'RTP ini milik risiko lain.'], 403);
        }

        $rtp = Rtp::updateOrCreate(
            ['id' => $rtpId],
            [
                'risk_id' => $risk->id,
                'strategy' => $validated['strategy'],
                'description' => $validated['description'],
                'output_indicator' => $validated['outputIndicator'],
                'target' => $validated['target'] ?? '',
                'pic' => $validated['pic'],
                'start_date' => $validated['startDate'],
                'end_date' => $validated['endDate'],
                'budget' => $validated['budget'] ?? '',
                'expected_level' => $validated['expectedLevel'],
                'approval_ref' => $validated['approvalRef'] ?? '',
                'status' => $validated['status'],
            ]
        );

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log($user, $existing ? 'Ubah Data' : 'Buat Data', "RTP {$risk->number}", '-', "{$rtp->strategy} – {$rtp->status}");

        return response()->json(['ok' => true, 'rtp' => $rtp->toFrontendArray()], $existing ? 200 : 201);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $rtp = Rtp::findOrFail($id);
        $risk = Risk::findOrFail($rtp->risk_id);

        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($risk->org_id, $scope, true)) {
            return response()->json(['ok' => false, 'message' => 'Akses ditolak.'], 403);
        }
        if (SimariService::isLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['ok' => false, 'message' => SimariService::lockMessage((int) $risk->year, 'Laporan periode ini sudah terkunci.')], 403);
        }

        $siblingsCount = Rtp::where('risk_id', $rtp->risk_id)->where('id', '!=', $id)->count();
        if (RiskEngine::isFraud($risk->category, (bool) $risk->fraud_indicator) && $siblingsCount === 0) {
            return response()->json([
                'ok' => false,
                'message' => 'Risiko fraud wajib memiliki minimal satu mitigasi. RTP terakhir tidak dapat dihapus.',
            ], 422);
        }

        $desc = $rtp->description;
        $rtp->delete();

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log($user, 'Hapus Draft', "RTP {$risk->number}", $desc, 'dihapus');

        return response()->json(['ok' => true]);
    }
}
