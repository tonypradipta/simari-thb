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
        $perTriwulan = RiskIncident::where('risk_id', $risk->id)
            ->where('is_nihil', false)
            ->pluck('triwulan')
            ->countBy();

        $risk->update([
            'occurrence' => ['triwulan' => array_map(fn ($tw) => (int) $perTriwulan->get($tw, 0), ['I', 'II', 'III', 'IV'])],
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
            'incidentName' => ['required_unless:isNihil,true', 'nullable', 'string'],
            'isNihil' => ['sometimes', 'boolean'],
            'incidentDate' => ['nullable', 'string', 'max:32'],
            'location' => ['nullable', 'string'],
            // NIHIL berarti tidak ada kejadian, jadi tidak punya skor.
            'probabilityScore' => ['exclude_if:isNihil,true', 'required', 'integer', 'min:1', 'max:5'],
            'probabilityNote' => ['nullable', 'string', 'max:128'],
            'impactScore' => ['exclude_if:isNihil,true', 'required', 'integer', 'min:1', 'max:5'],
            'trigger' => ['nullable', 'string'],
        ]);

        $risk = Risk::findOrFail($validated['riskId']);
        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($risk->org_id, $scope, true)) {
            return response()->json(['message' => 'Risiko di luar cakupan akses Anda.'], 403);
        }
        if (SimariService::isMonitoringLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => SimariService::lockMessage((int) $risk->year, 'Monitoring terkunci: laporan sedang diperiksa, dikunci, atau periode sudah ditutup.')], 403);
        }

        $isNihil = (bool) ($validated['isNihil'] ?? false);
        $date = $isNihil ? '' : ($validated['incidentDate'] ?? '');
        // Triwulan mengikuti tanggal kejadian; pilihan manual hanya untuk NIHIL.
        $triwulan = $this->inferTriwulan($date, $validated['triwulan'] ?? 'I');

        $incId = $id ?? $validated['id'] ?? SimariService::uid('inc');
        $existing = RiskIncident::find($incId);
        if ($existing && !in_array($existing->org_id, $scope, true)) {
            return response()->json(['message' => 'Catatan di luar cakupan akses Anda.'], 403);
        }
        // Kejadian pada triwulan yang berakhir atau ditutup admin tidak dapat dicatat, dipindah, atau diubah.
        foreach (array_unique(array_filter([$triwulan, $existing?->triwulan])) as $tw) {
            if ($message = SimariService::triwulanClosedMessage($user, (int) $risk->year, $tw)) {
                return response()->json(['message' => $message], 403);
            }
        }
        $sameQuarter = fn (bool $nihil) => RiskIncident::where('risk_id', $risk->id)
            ->where('year', (int) $risk->year)
            ->where('triwulan', $triwulan)
            ->where('is_nihil', $nihil)
            ->where('id', '!=', $incId);
        if ($isNihil && $sameQuarter(false)->exists()) {
            return response()->json(['message' => "Risiko ini sudah punya catatan kejadian pada Triwulan {$triwulan}, jadi tidak dapat ditandai NIHIL."], 422);
        }

        $incident = RiskIncident::updateOrCreate(
            ['id' => $incId],
            [
                'risk_id' => $risk->id,
                'org_id' => $risk->org_id,
                'year' => (int) $risk->year,
                'triwulan' => $triwulan,
                'incident_name' => $isNihil ? 'NIHIL' : trim((string) $validated['incidentName']),
                'is_nihil' => $isNihil,
                'incident_date' => $date,
                'location' => trim((string) ($validated['location'] ?? '')),
                'probability_score' => (int) ($validated['probabilityScore'] ?? 0),
                'probability_note' => trim((string) ($validated['probabilityNote'] ?? '')),
                'impact_score' => (int) ($validated['impactScore'] ?? 0),
                'trigger' => trim((string) ($validated['trigger'] ?? '')),
                'by' => $user->name,
            ]
        );

        // Begitu ada kejadian, tanda NIHIL pada triwulan yang sama tidak berlaku lagi.
        $replaced = $isNihil ? collect() : $sameQuarter(true)->pluck('id');
        RiskIncident::whereIn('id', $replaced)->delete();

        $this->syncRiskOccurrence($risk);
        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log(
            $user,
            $existing ? 'Ubah Data' : 'Buat Data',
            "Kejadian Risiko {$risk->number} (TW {$triwulan})",
            '-',
            $incident->incident_name
        );

        return response()->json([
            'incident' => $incident->toFrontendArray(),
            'removedIds' => $replaced->values(),
            'risk' => $risk->fresh()->toFrontendArray(),
        ], $existing ? 200 : 201);
    }

    /** Menandai NIHIL semua risiko divisi yang belum punya catatan pada satu triwulan. */
    public function markNihil(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'year' => ['required', 'integer'],
            'triwulan' => ['required', 'in:I,II,III,IV'],
        ]);
        $year = (int) $validated['year'];
        $triwulan = $validated['triwulan'];

        if ($user->role !== 'user') {
            return response()->json(['message' => 'NIHIL hanya dapat ditandai oleh divisi pemilik risiko.'], 403);
        }
        if (SimariService::isMonitoringLocked($user, $user->org_id, $year)) {
            return response()->json(['message' => SimariService::lockMessage($year, 'Monitoring terkunci: laporan sedang diperiksa, dikunci, atau periode sudah ditutup.')], 403);
        }
        $startMonth = ['I' => '01', 'II' => '04', 'III' => '07', 'IV' => '10'][$triwulan];
        if (now()->toDateString() < "{$year}-{$startMonth}-01") {
            return response()->json(['message' => "Triwulan {$triwulan} {$year} belum dimulai."], 422);
        }
        if ($message = SimariService::triwulanClosedMessage($user, $year, $triwulan)) {
            return response()->json(['message' => $message], 403);
        }

        $recorded = RiskIncident::where('year', $year)->where('triwulan', $triwulan)->pluck('risk_id');
        $risks = Risk::whereIn('org_id', SimariService::scopeOrgIds($user))
            ->where('year', $year)
            ->where('status', '!=', 'arsip')
            ->whereNotIn('id', $recorded)
            ->get();
        $created = $risks->map(fn (Risk $risk) => RiskIncident::create([
            'id' => SimariService::uid('inc'),
            'risk_id' => $risk->id,
            'org_id' => $risk->org_id,
            'year' => $year,
            'triwulan' => $triwulan,
            'incident_name' => 'NIHIL',
            'is_nihil' => true,
            'incident_date' => '',
            'location' => '-',
            'probability_score' => 0,
            'probability_note' => '',
            'impact_score' => 0,
            'trigger' => '-',
            'by' => $user->name,
        ]));

        if ($created->isNotEmpty()) {
            SimariService::markConsolidationsChanged($user->org_id, $year);
            SimariService::log($user, 'Buat Data', "NIHIL Triwulan {$triwulan} {$year}", '-', "{$created->count()} risiko");
        }

        return response()->json(['incidents' => $created->map->toFrontendArray()->values()], 201);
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
        if (SimariService::isMonitoringLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => SimariService::lockMessage((int) $risk->year, 'Monitoring terkunci: laporan sedang diperiksa, dikunci, atau periode sudah ditutup.')], 403);
        }

        if ($message = SimariService::triwulanClosedMessage($user, (int) $risk->year, $incident->triwulan)) {
            return response()->json(['message' => $message], 403);
        }

        $label = $incident->incident_name;
        $incident->delete();
        $this->syncRiskOccurrence($risk);
        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log($user, 'Hapus Data', "Kejadian Risiko {$risk->number}", $label, 'dihapus');

        return response()->json([
            'ok' => true,
            'risk' => $risk->fresh()->toFrontendArray(),
        ]);
    }
}
