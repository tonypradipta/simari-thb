<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RiskContext;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ContextController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $scope = SimariService::scopeOrgIds($request->user());
        $contexts = RiskContext::whereIn('org_id', $scope)->get()->map->toFrontendArray()->values();

        return response()->json(['data' => $contexts]);
    }

    public function upsert(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'orgId' => ['required', 'string', 'exists:organizations,id'],
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'owner' => ['nullable', 'string'],
            'ownerPosition' => ['nullable', 'string'],
            'coordinator' => ['nullable', 'string'],
            'scope' => ['nullable', 'string'],
            'strategicObjective' => ['nullable', 'string'],
            'program' => ['nullable', 'string'],
            'businessProcess' => ['nullable', 'string'],
            'kpi' => ['nullable', 'string'],
            'internalFactors' => ['nullable', 'string'],
            'externalFactors' => ['nullable', 'string'],
            'stakeholders' => ['nullable', 'string'],
            'regulations' => ['nullable', 'string'],
            'policies' => ['nullable', 'string'],
            'sopRefs' => ['nullable', 'string'],
            'status' => ['required', 'in:draft,diajukan'],
        ]);

        if ($validated['status'] === 'diajukan') {
            $request->validate([
                'owner' => ['required', 'string'],
                'ownerPosition' => ['required', 'string'],
                'scope' => ['required', 'string'],
                'strategicObjective' => ['required', 'string'],
                'businessProcess' => ['required', 'string'],
            ]);
        }

        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($validated['orgId'], $scope, true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        if (SimariService::isLocked($user, $validated['orgId'], (int) $validated['year'])) {
            return response()->json(['message' => 'Laporan periode ini sudah terkunci.'], 403);
        }

        $ctx = RiskContext::updateOrCreate(
            ['org_id' => $validated['orgId'], 'year' => (int) $validated['year']],
            [
                'owner' => $validated['owner'] ?? '',
                'owner_position' => $validated['ownerPosition'] ?? '',
                'coordinator' => $validated['coordinator'] ?? '',
                'scope' => $validated['scope'] ?? '',
                'strategic_objective' => $validated['strategicObjective'] ?? '',
                'program' => $validated['program'] ?? '',
                'business_process' => $validated['businessProcess'] ?? '',
                'kpi' => $validated['kpi'] ?? '',
                'internal_factors' => $validated['internalFactors'] ?? '',
                'external_factors' => $validated['externalFactors'] ?? '',
                'stakeholders' => $validated['stakeholders'] ?? '',
                'regulations' => $validated['regulations'] ?? '',
                'policies' => $validated['policies'] ?? '',
                'sop_refs' => $validated['sopRefs'] ?? '',
                'status' => $validated['status'],
                'updated_at_iso' => now()->toISOString(),
            ]
        );

        SimariService::log($user, 'Ubah Data', "Konteks MR {$ctx->year}", '-', $ctx->status);

        return response()->json(['context' => $ctx->toFrontendArray()]);
    }
}
