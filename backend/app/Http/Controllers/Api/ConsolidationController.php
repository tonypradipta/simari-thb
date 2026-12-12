<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ConsolidationBatch;
use App\Models\UnitReport;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ConsolidationController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => ConsolidationBatch::orderByDesc('generated_at')->get()->map->toFrontendArray()->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->role !== 'superadmin') {
            return response()->json(['message' => 'Hanya Super Admin yang dapat melakukan konsolidasi.'], 403);
        }

        $validated = $request->validate([
            'year' => ['required', 'integer'],
            'orgIds' => ['required', 'array', 'min:1'],
            'orgIds.*' => ['string', 'exists:organizations,id'],
            'riskCount' => ['required', 'integer', 'min:0'],
        ]);

        $year = (int) $validated['year'];
        $readyCount = UnitReport::where('year', $year)
            ->whereIn('org_id', $validated['orgIds'])
            ->whereIn('status', ['Disetujui', 'Dikunci', 'Dikonsolidasikan'])
            ->count();
        if ($readyCount !== count(array_unique($validated['orgIds']))) {
            return response()->json(['message' => 'Hanya laporan yang sudah disetujui yang dapat dikonsolidasikan. Muat ulang halaman.'], 422);
        }

        $existingIds = ConsolidationBatch::where('year', $year)->pluck('id');
        $maxSeq = 0;
        foreach ($existingIds as $bid) {
            if (preg_match('/-(\d+)$/', (string) $bid, $m)) {
                $maxSeq = max($maxSeq, (int) $m[1]);
            }
        }
        $n = $maxSeq + 1;
        do {
            $batchId = "KONS-{$year}-" . str_pad((string) $n, 3, '0', STR_PAD_LEFT);
            $n++;
        } while (ConsolidationBatch::where('id', $batchId)->exists());

        $batch = ConsolidationBatch::create([
            'id' => $batchId,
            'year' => $year,
            'org_ids' => $validated['orgIds'],
            'risk_count' => (int) $validated['riskCount'],
            'generated_at' => now()->toISOString(),
            'by' => $user->name,
            'flagged' => false,
        ]);

        UnitReport::where('year', $year)
            ->whereIn('org_id', $validated['orgIds'])
            ->update([
                'status' => 'Dikonsolidasikan',
                'changed_after_reopen' => false,
            ]);

        SimariService::log($user, 'Konsolidasi', $batch->id, '-', count($validated['orgIds']) . " divisi, {$validated['riskCount']} risiko");

        return response()->json([
            'batch' => $batch->toFrontendArray(),
            'reports' => UnitReport::where('year', $year)->get()->map->toFrontendArray()->values(),
        ], 201);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if ($user->role !== 'superadmin') {
            return response()->json(['message' => 'Hanya Super Admin yang dapat menghapus batch konsolidasi.'], 403);
        }

        $batch = ConsolidationBatch::findOrFail($id);
        $year = (int) $batch->year;
        $orgIds = $batch->org_ids ?? [];
        $batch->delete();

        $stillCovered = [];
        foreach (ConsolidationBatch::where('year', $year)->get() as $other) {
            foreach (($other->org_ids ?? []) as $oid) {
                $stillCovered[$oid] = true;
            }
        }

        $reopenedOrgIds = array_values(array_filter($orgIds, fn ($oid) => !isset($stillCovered[$oid])));
        if (count($reopenedOrgIds) > 0) {
            UnitReport::where('year', $year)
                ->whereIn('org_id', $reopenedOrgIds)
                ->where('status', 'Dikonsolidasikan')
                ->update(['status' => 'Disetujui']);
        }

        SimariService::log($user, 'Hapus Konsolidasi', $id, count($orgIds) . ' divisi', 'Dikembalikan ke Disetujui');

        return response()->json([
            'ok' => true,
            'reports' => UnitReport::where('year', $year)->get()->map->toFrontendArray()->values(),
        ]);
    }
}
