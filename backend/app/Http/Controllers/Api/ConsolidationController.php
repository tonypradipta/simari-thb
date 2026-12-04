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
        $n = ConsolidationBatch::where('year', $year)->count() + 1;
        $batchId = "KONS-{$year}-" . str_pad((string) $n, 3, '0', STR_PAD_LEFT);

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
}
