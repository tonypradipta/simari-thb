<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\Risk;
use App\Services\AttachmentStorage;
use App\Services\RiskEngine;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RiskController extends Controller
{
    private function nextRiskNumber(string $orgId, int $year): string
    {
        $org = Organization::find($orgId);
        $code = $org?->code ?? 'UNIT';
        $prefix = "R-{$code}-{$year}-";

        $existing = Risk::where('org_id', $orgId)
            ->where('year', $year)
            ->pluck('number');

        $maxSeq = 0;
        foreach ($existing as $num) {
            if (preg_match('/-(\d+)$/', (string) $num, $m)) {
                $maxSeq = max($maxSeq, (int) $m[1]);
            }
        }

        $seq = $maxSeq + 1;
        do {
            $candidate = $prefix . str_pad((string) $seq, 3, '0', STR_PAD_LEFT);
            $seq++;
        } while (Risk::where('number', $candidate)->exists());

        return $candidate;
    }

    private function authorizeRiskAccess(Request $request, Risk $risk, bool $forWrite = false): ?JsonResponse
    {
        $user = $request->user();
        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($risk->org_id, $scope, true)) {
            return response()->json(['message' => 'Risiko di luar cakupan akses Anda.'], 403);
        }
        if ($forWrite && SimariService::isLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => SimariService::lockMessage((int) $risk->year, 'Laporan periode ini sudah terkunci. Perubahan tidak diizinkan.')], 403);
        }
        return null;
    }

    public function index(Request $request): JsonResponse
    {
        $scope = SimariService::scopeOrgIds($request->user());
        $query = Risk::whereIn('org_id', $scope);

        if ($request->filled('year')) {
            $query->where('year', (int) $request->input('year'));
        }
        if ($request->filled('orgId')) {
            $query->where('org_id', $request->input('orgId'));
        }
        if ($request->filled('category')) {
            $query->where('category', $request->input('category'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        return response()->json([
            'data' => $query->orderByDesc('created_at_iso')->get()->map->toFrontendArray()->values(),
        ]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $risk = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $risk)) {
            return $deny;
        }

        return response()->json(['risk' => $risk->toFrontendArray()]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'number' => ['nullable', 'string', 'max:64'],
            'orgId' => ['nullable', 'string', 'exists:organizations,id'],
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'objective' => ['nullable', 'string'],
            'businessProcess' => ['nullable', 'string'],
            'category' => ['required', 'string', 'max:64'],
            'event' => ['nullable', 'string'],
            'cause' => ['nullable', 'string'],
            'causeType' => ['required', 'in:UC,C'],
            'impactDesc' => ['nullable', 'string'],
            'stakeholders' => ['nullable', 'string'],
            'fraudIndicator' => ['boolean'],
            'fraudScenario' => ['nullable', 'string'],
            'owner' => ['nullable', 'string'],
            'status' => ['required', 'in:draft,aktif,arsip'],
            'controls' => ['nullable', 'array'],
        ]);

        $orgId = $validated['orgId'] ?? $user->org_id;
        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($orgId, $scope, true)) {
            return response()->json(['message' => 'Divisi di luar cakupan akses Anda.'], 403);
        }
        $year = (int) $validated['year'];
        if (SimariService::isLocked($user, $orgId, $year)) {
            return response()->json(['message' => SimariService::lockMessage($year, 'Laporan periode ini sudah terkunci.')], 403);
        }

        if ($validated['status'] === 'aktif') {
            $request->validate([
                'objective' => ['required', 'string'],
                'businessProcess' => ['required', 'string'],
                'event' => ['required', 'string', 'min:10'],
                'impactDesc' => ['required', 'string'],
                'owner' => ['required', 'string'],
            ]);
        }

        $number = $validated['number'] ?? null;
        if (!$number || Risk::where('number', $number)->exists()) {
            $number = $this->nextRiskNumber($orgId, $year);
        }
        $now = now()->toISOString();

        $risk = Risk::create([
            'id' => $validated['id'] ?? SimariService::uid('r'),
            'number' => $number,
            'org_id' => $orgId,
            'year' => $year,
            'objective' => $validated['objective'] ?? '',
            'business_process' => $validated['businessProcess'] ?? '',
            'category' => $validated['category'],
            'event' => $validated['event'] ?? '',
            'cause' => $validated['cause'] ?? '',
            'cause_type' => $validated['causeType'],
            'impact_desc' => $validated['impactDesc'] ?? '',
            'stakeholders' => $validated['stakeholders'] ?? '',
            'fraud_indicator' => (bool) ($validated['fraudIndicator'] ?? false),
            'fraud_scenario' => $validated['fraudScenario'] ?? '',
            'owner' => $validated['owner'] ?? '',
            'status' => $validated['status'],
            'controls' => $validated['controls'] ?? [],
            'inherent' => null,
            'residual' => null,
            'treated' => null,
            'evaluation' => null,
            'rca' => null,
            'occurrence' => Risk::NO_OCCURRENCE,
            'created_at_iso' => $now,
            'updated_at_iso' => $now,
        ]);

        SimariService::markConsolidationsChanged($orgId, $year);
        SimariService::log($user, 'Buat Data', "Risiko {$risk->number}", '-', $risk->event);

        return response()->json(['risk' => $risk->toFrontendArray()], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $risk = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $risk, true)) {
            return $deny;
        }

        $validated = $request->validate([
            'objective' => ['nullable', 'string'],
            'businessProcess' => ['nullable', 'string'],
            'category' => ['required', 'string', 'max:64'],
            'event' => ['nullable', 'string'],
            'cause' => ['nullable', 'string'],
            'causeType' => ['required', 'in:UC,C'],
            'impactDesc' => ['nullable', 'string'],
            'stakeholders' => ['nullable', 'string'],
            'fraudIndicator' => ['boolean'],
            'fraudScenario' => ['nullable', 'string'],
            'owner' => ['nullable', 'string'],
            'status' => ['required', 'in:draft,aktif,arsip'],
        ]);

        if ($validated['status'] === 'aktif') {
            $request->validate([
                'objective' => ['required', 'string'],
                'businessProcess' => ['required', 'string'],
                'event' => ['required', 'string', 'min:10'],
                'impactDesc' => ['required', 'string'],
                'owner' => ['required', 'string'],
            ]);
        }

        $risk->update([
            'objective' => $validated['objective'] ?? '',
            'business_process' => $validated['businessProcess'] ?? '',
            'category' => $validated['category'],
            'event' => $validated['event'] ?? '',
            'cause' => $validated['cause'] ?? '',
            'cause_type' => $validated['causeType'],
            'impact_desc' => $validated['impactDesc'] ?? '',
            'stakeholders' => $validated['stakeholders'] ?? '',
            'fraud_indicator' => (bool) ($validated['fraudIndicator'] ?? false),
            'fraud_scenario' => $validated['fraudScenario'] ?? '',
            'owner' => $validated['owner'] ?? '',
            'status' => $risk->status === 'arsip' ? 'arsip' : $validated['status'],
            'updated_at_iso' => now()->toISOString(),
        ]);

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log($request->user(), 'Ubah Data', "Risiko {$risk->number}", '-', $risk->event);

        return response()->json(['risk' => $risk->fresh()->toFrontendArray()]);
    }

    public function archive(Request $request, string $id): JsonResponse
    {
        $risk = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $risk, true)) {
            return $deny;
        }

        $prevStatus = $risk->status;
        $risk->update([
            'status' => 'arsip',
            'updated_at_iso' => now()->toISOString(),
        ]);

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log($request->user(), 'Arsipkan Risiko', "Risiko {$risk->number}", $prevStatus, 'arsip');

        return response()->json(['risk' => $risk->fresh()->toFrontendArray()]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $risk = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $risk, true)) {
            return $deny;
        }

        $number = $risk->number;
        $prevStatus = $risk->status;
        $files = $risk->attachments()->whereNotNull('disk_path')->pluck('disk_path')->all();

        // RTP, monitoring, kejadian, dan data lampiran ikut terhapus lewat foreign key cascade.
        $risk->delete();
        AttachmentStorage::delete($files);

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log(
            $request->user(),
            $prevStatus === 'draft' ? 'Hapus Draft' : 'Hapus Data',
            "Risiko {$number}",
            "{$prevStatus}: {$risk->event}",
            'dihapus'
        );

        return response()->json(['ok' => true]);
    }

    public function duplicate(Request $request, string $id): JsonResponse
    {
        $source = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $source, true)) {
            return $deny;
        }

        $now = now()->toISOString();

        $copy = Risk::create([
            'id' => SimariService::uid('r'),
            'number' => $this->nextRiskNumber($source->org_id, (int) $source->year),
            'org_id' => $source->org_id,
            'year' => $source->year,
            'objective' => $source->objective,
            'business_process' => $source->business_process,
            'category' => $source->category,
            'event' => "{$source->event} (salinan)",
            'cause' => $source->cause,
            'cause_type' => $source->cause_type,
            'impact_desc' => $source->impact_desc,
            'stakeholders' => $source->stakeholders,
            'fraud_indicator' => $source->fraud_indicator,
            'owner' => $source->owner,
            'status' => 'draft',
            'controls' => $source->controls ?? [],
            'inherent' => null,
            'residual' => null,
            'treated' => null,
            'evaluation' => null,
            'rca' => null,
            'occurrence' => Risk::NO_OCCURRENCE,
            'created_at_iso' => $now,
            'updated_at_iso' => $now,
        ]);

        SimariService::markConsolidationsChanged($copy->org_id, (int) $copy->year);
        SimariService::log($request->user(), 'Buat Data', "Risiko {$copy->number}", '-', "Duplikasi dari {$source->number}");

        return response()->json(['risk' => $copy->toFrontendArray()], 201);
    }

    public function saveAssessment(Request $request, string $id): JsonResponse
    {
        $risk = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $risk, true)) {
            return $deny;
        }

        $validated = $request->validate([
            'stage' => ['required', 'in:inheren,residual,perlakuan'],
            'likelihood' => ['required', 'integer', 'min:1', 'max:5'],
            'impact' => ['required', 'integer', 'min:1', 'max:5'],
            'date' => ['required', 'string', 'max:32'],
            'method' => ['required', 'in:langsung,fgd'],
            'fgd' => ['exclude_unless:method,fgd', 'required', 'array'],
            'fgd.date' => ['exclude_unless:method,fgd', 'required', 'date_format:Y-m-d'],
            'fgd.respondents' => ['exclude_unless:method,fgd', 'required', 'array', 'min:1'],
            'fgd.respondents.*.name' => ['exclude_unless:method,fgd', 'required', 'string', 'max:255'],
            'fgd.respondents.*.likelihood' => ['exclude_unless:method,fgd', 'required', 'integer', 'min:1', 'max:5'],
            'fgd.respondents.*.impact' => ['exclude_unless:method,fgd', 'required', 'integer', 'min:1', 'max:5'],
            'fgd.notes' => ['exclude_unless:method,fgd', 'nullable', 'string'],
            'fgd.tieResolution' => ['exclude_unless:method,fgd', 'nullable', 'string'],
        ]);

        if ($validated['stage'] === 'residual' && !$risk->inherent) {
            return response()->json(['message' => 'Lakukan penilaian inheren terlebih dahulu.'], 422);
        }

        $calculated = RiskEngine::assess((int) $validated['likelihood'], (int) $validated['impact']);
        $assessment = [
            'stage' => $validated['stage'],
            'likelihood' => (int) $validated['likelihood'],
            'impact' => (int) $validated['impact'],
            'score' => $calculated['score'],
            'level' => $calculated['level'],
            'date' => $validated['date'],
            'method' => $validated['method'],
            'policyVersion' => RiskEngine::POLICY_VERSION,
        ];
        if ($validated['method'] === 'fgd') {
            $fgd = $validated['fgd'];
            $tieResolution = trim((string) ($fgd['tieResolution'] ?? ''));
            if ($problem = RiskEngine::fgdProblem($fgd['respondents'], $assessment['likelihood'], $assessment['impact'], $tieResolution)) {
                return response()->json(['message' => $problem], 422);
            }
            $assessment['fgd'] = [
                'date' => $fgd['date'],
                'respondents' => array_map(fn ($r) => [
                    'name' => trim($r['name']), 'likelihood' => (int) $r['likelihood'], 'impact' => (int) $r['impact'],
                ], array_values($fgd['respondents'])),
                'notes' => trim((string) ($fgd['notes'] ?? '')),
            ] + ($tieResolution !== '' ? ['tieResolution' => $tieResolution] : []);
        }

        $col = match ($validated['stage']) {
            'inheren' => 'inherent',
            'residual' => 'residual',
            'perlakuan' => 'treated',
        };
        $prev = $risk->{$col};

        $risk->update([
            $col => $assessment,
            'updated_at_iso' => now()->toISOString(),
        ]);

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log(
            $request->user(),
            'Perubahan Skor Risiko',
            "{$risk->number} ({$validated['stage']})",
            $prev ? "K{$prev['likelihood']} x D{$prev['impact']} = {$prev['score']} ({$prev['level']})" : '-',
            "K{$assessment['likelihood']} x D{$assessment['impact']} = {$assessment['score']} ({$assessment['level']})",
            $assessment['fgd']['tieResolution'] ?? ($assessment['method'] === 'fgd' ? 'Hasil FGD (modus)' : '')
        );

        return response()->json(['risk' => $risk->fresh()->toFrontendArray()]);
    }

    public function saveControls(Request $request, string $id): JsonResponse
    {
        $risk = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $risk, true)) {
            return $deny;
        }

        $validated = $request->validate([
            'controls' => ['present', 'array'],
            'controls.*.id' => ['required', 'string'],
            'controls.*.type' => ['required', 'string'],
            'controls.*.target' => ['nullable', 'string', 'in:Kemungkinan,Dampak'],
            'controls.*.description' => ['required', 'string'],
            'controls.*.effectiveness' => ['required', 'string', 'in:Efektif,Kurang Efektif'],
        ]);

        $risk->update([
            'controls' => $validated['controls'],
            'updated_at_iso' => now()->toISOString(),
        ]);

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log($request->user(), 'Ubah Data', "Pengendalian eksisting {$risk->number}", '-', count($validated['controls']) . ' pengendalian');

        return response()->json(['risk' => $risk->fresh()->toFrontendArray()]);
    }

    public function saveEvaluation(Request $request, string $id): JsonResponse
    {
        $risk = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $risk, true)) {
            return $deny;
        }

        $basis = $risk->residual ?? $risk->inherent;
        if (!$basis) {
            return response()->json(['message' => 'Lakukan penilaian risiko terlebih dahulu sebelum evaluasi.'], 422);
        }

        $validated = $request->validate([
            'appetite' => ['nullable', 'string'],
            'tolerance' => ['nullable', 'string'],
            'priority' => ['required', 'integer', 'min:1'],
            'decision' => ['required', 'in:Diterima (Dipantau),Perlu Perlakuan'],
            'escalation' => ['required', 'string'],
            'reason' => ['required', 'string'],
            'responsible' => ['nullable', 'string'],
            'notes' => ['nullable', 'string'],
            'date' => ['required', 'string'],
        ]);

        $rule = RiskEngine::appetiteRule($basis['level']);
        $fraud = RiskEngine::isFraud($risk->category, (bool) $risk->fraud_indicator);
        $mustTreat = $rule['requiresTreatment'] || $fraud;

        $evaluation = [
            'appetite' => $rule['appetite'],
            'tolerance' => $validated['tolerance'] ?? '',
            'priority' => (int) $validated['priority'],
            'decision' => $mustTreat ? 'Perlu Perlakuan' : $validated['decision'],
            'escalation' => $validated['escalation'],
            'reason' => $validated['reason'],
            'responsible' => $validated['responsible'] ?? $risk->owner,
            'notes' => $validated['notes'] ?? '',
            'date' => $validated['date'],
        ];

        $risk->update([
            'evaluation' => $evaluation,
            'updated_at_iso' => now()->toISOString(),
        ]);

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log($request->user(), 'Ubah Data', "Evaluasi {$risk->number}", '-', "{$evaluation['decision']} / {$evaluation['escalation']}", $evaluation['reason']);

        return response()->json(['risk' => $risk->fresh()->toFrontendArray()]);
    }

    public function saveRca(Request $request, string $id): JsonResponse
    {
        $risk = Risk::findOrFail($id);
        if ($deny = $this->authorizeRiskAccess($request, $risk, true)) {
            return $deny;
        }

        $validated = $request->validate([
            'whys' => ['present', 'array'],
            'rootCause' => ['nullable', 'string'],
            'fishbone' => ['present', 'array'],
            'status' => ['required', 'in:draft,direviu,final'],
        ]);

        if ($validated['status'] === 'final' && !trim((string) ($validated['rootCause'] ?? ''))) {
            return response()->json(['message' => 'Kesimpulan akar penyebab wajib diisi untuk status final.'], 422);
        }

        $rootCause = trim((string) ($validated['rootCause'] ?? ''));

        $rca = [
            'whys' => $validated['whys'],
            'rootCause' => $rootCause,
            'fishbone' => $validated['fishbone'],
            'status' => $validated['status'],
            'updatedAt' => now()->toISOString(),
        ];

        $updateData = [
            'rca' => $rca,
            'updated_at_iso' => now()->toISOString(),
        ];
        if ($rootCause !== '') {
            $updateData['cause'] = $rootCause;
        }

        $risk->update($updateData);

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year);
        SimariService::log($request->user(), 'Ubah Data', "RCA {$risk->number}", '-', $rca['status']);

        return response()->json(['risk' => $risk->fresh()->toFrontendArray()]);
    }
}
