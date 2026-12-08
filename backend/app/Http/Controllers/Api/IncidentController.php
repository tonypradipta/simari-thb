<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Risk;
use App\Models\RiskIncident;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class IncidentController extends Controller
{
    private function inferTriwulan(?string $date, ?string $fallback = 'I'): string
    {
        if ($date && preg_match('/^\d{4}-(\d{2})/', $date, $m)) {
            $month = (int) $m[1];
            if ($month <= 3) return 'I';
            if ($month <= 6) return 'II';
            if ($month <= 9) return 'III';
            return 'IV';
        }
        return in_array($fallback, ['I', 'II', 'III', 'IV'], true) ? $fallback : 'I';
    }

    private function syncRiskOccurrence(Risk $risk): void
    {
        $incidents = RiskIncident::where('risk_id', $risk->id)
            ->where('is_nihil', false)
            ->get();

        $s1 = 0;
        $s2 = 0;
        foreach ($incidents as $inc) {
            if ($inc->incident_date && preg_match('/^\d{4}-(\d{2})/', $inc->incident_date, $m)) {
                $month = (int) $m[1];
                if ($month <= 6) $s1++;
                else $s2++;
            } elseif ($inc->triwulan === 'I' || $inc->triwulan === 'II') {
                $s1++;
            } else {
                $s2++;
            }
        }

        $risk->update([
            'occurrence' => ['semester1' => $s1, 'semester2' => $s2],
            'updated_at_iso' => now()->toISOString(),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $scope = SimariService::scopeOrgIds($request->user());
        $items = RiskIncident::whereIn('org_id', $scope)
            ->orderByDesc('incident_date')
            ->orderByDesc('created_at')
            ->get()
            ->map->toFrontendArray()
            ->values();

        return response()->json(['data' => $items]);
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
            'triwulan' => ['nullable', 'in:I,II,III,IV'],
            'incidentName' => ['required', 'string'],
            'isNihil' => ['sometimes', 'boolean'],
            'incidentDate' => ['nullable', 'string', 'max:32'],
            'location' => ['nullable', 'string'],
            'probabilityScore' => ['required', 'integer', 'min:1', 'max:5'],
            'probabilityNote' => ['nullable', 'string', 'max:128'],
            'impactScore' => ['required', 'integer', 'min:1', 'max:5'],
            'trigger' => ['nullable', 'string'],
        ]);

        $risk = Risk::findOrFail($validated['riskId']);
        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($risk->org_id, $scope, true)) {
            return response()->json(['message' => 'Risiko di luar cakupan akses Anda.'], 403);
        }
        if (SimariService::isLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => 'Laporan periode ini sudah terkunci.'], 403);
        }

        $isNihil = (bool) ($validated['isNihil'] ?? false);
        $date = $validated['incidentDate'] ?? '';
        $triwulan = $validated['triwulan'] ?? $this->inferTriwulan($date, 'I');

        $incId = $id ?? $validated['id'] ?? SimariService::uid('inc');
        $existing = RiskIncident::find($incId);

        $incident = RiskIncident::updateOrCreate(
            ['id' => $incId],
            [
                'risk_id' => $risk->id,
                'org_id' => $risk->org_id,
                'year' => (int) $risk->year,
                'triwulan' => $triwulan,
                'incident_name' => $isNihil ? 'NIHIL' : trim($validated['incidentName']),
                'is_nihil' => $isNihil,
                'incident_date' => $date,
                'location' => trim((string) ($validated['location'] ?? '')),
                'probability_score' => (int) $validated['probabilityScore'],
                'probability_note' => trim((string) ($validated['probabilityNote'] ?? '')),
                'impact_score' => (int) $validated['impactScore'],
                'trigger' => trim((string) ($validated['trigger'] ?? '')),
                'by' => $user->name,
            ]
        );

        $this->syncRiskOccurrence($risk);
        SimariService::markChangedAfterReopen($risk->org_id, (int) $risk->year);
        SimariService::log(
            $user,
            $existing ? 'Ubah Data' : 'Buat Data',
            "Kejadian Risiko {$risk->number} (TW {$triwulan})",
            '-',
            $incident->incident_name
        );

        return response()->json([
            'incident' => $incident->toFrontendArray(),
            'risk' => $risk->fresh()->toFrontendArray(),
        ], $existing ? 200 : 201);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $incident = RiskIncident::findOrFail($id);
        $risk = Risk::findOrFail($incident->risk_id);
        $user = $request->user();
        $scope = SimariService::scopeOrgIds($user);

        if (!in_array($risk->org_id, $scope, true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        if (SimariService::isLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => 'Laporan periode ini sudah terkunci.'], 403);
        }

        $label = $incident->incident_name;
        $incident->delete();
        $this->syncRiskOccurrence($risk);
        SimariService::markChangedAfterReopen($risk->org_id, (int) $risk->year);
        SimariService::log($user, 'Hapus Data', "Kejadian Risiko {$risk->number}", $label, 'dihapus');

        return response()->json([
            'ok' => true,
            'risk' => $risk->fresh()->toFrontendArray(),
        ]);
    }
}
