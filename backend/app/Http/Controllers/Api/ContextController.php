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
        // Pemilik Risiko selalu mengikuti akun divisi, bukan isian form.
        if ($user->role === 'user') {
            $request->merge(['owner' => $user->name, 'ownerPosition' => $user->position]);
        }

        $validated = $request->validate([
            'orgId' => ['required', 'string', 'exists:organizations,id'],
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'owner' => ['nullable', 'string'],
            'ownerPosition' => ['nullable', 'string'],
            'coordinator' => ['nullable', 'string'],
            'coordinatorPosition' => ['nullable', 'string'],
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
            'riskAppetite' => ['nullable', 'string', 'max:64'],
            'strategicItems' => ['nullable', 'array'],
            'strategicItems.*.id' => ['nullable', 'string'],
            'strategicItems.*.name' => ['nullable', 'string'],
            'strategicItems.*.unit' => ['nullable', 'string'],
            'businessProcessItems' => ['nullable', 'array'],
            'businessProcessItems.*.id' => ['nullable', 'string'],
            'businessProcessItems.*.name' => ['nullable', 'string'],
            'businessProcessItems.*.unit' => ['nullable', 'string'],
            'stakeholderItems' => ['nullable', 'array'],
            'stakeholderItems.*.id' => ['nullable', 'string'],
            'stakeholderItems.*.name' => ['nullable', 'string'],
            'stakeholderItems.*.category' => ['nullable', 'string'],
            'status' => ['required', 'in:draft,diajukan'],
        ]);

        if ($validated['status'] === 'diajukan') {
            $request->validate([
                'owner' => ['required', 'string'],
                'ownerPosition' => ['required', 'string'],
                'strategicObjective' => ['required', 'string'],
                'businessProcess' => ['required', 'string'],
            ]);
        }

        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($validated['orgId'], $scope, true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        if (SimariService::isLocked($user, $validated['orgId'], (int) $validated['year'])) {
            return response()->json(['message' => SimariService::lockMessage((int) $validated['year'], 'Laporan periode ini sudah terkunci.')], 403);
        }

        $ctx = RiskContext::updateOrCreate(
            ['org_id' => $validated['orgId'], 'year' => (int) $validated['year']],
            [
                'owner' => $validated['owner'] ?? '',
                'owner_position' => $validated['ownerPosition'] ?? '',
                'coordinator' => $validated['coordinator'] ?? '',
                'coordinator_position' => $validated['coordinatorPosition'] ?? '',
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
                'risk_appetite' => $validated['riskAppetite'] ?? '10',
                'strategic_items' => $validated['strategicItems'] ?? [],
                'business_process_items' => $validated['businessProcessItems'] ?? [],
                'stakeholder_items' => $validated['stakeholderItems'] ?? [],
                'status' => $validated['status'],
                'updated_at_iso' => now()->toISOString(),
            ]
        );

        SimariService::log($user, 'Ubah Data', "Konteks MR {$ctx->year}", '-', $ctx->status);

        return response()->json(['context' => $ctx->toFrontendArray()]);
    }
}
