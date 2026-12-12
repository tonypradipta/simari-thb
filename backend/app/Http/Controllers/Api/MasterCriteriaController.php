<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RequiresAdmin;
use App\Http\Controllers\Controller;
use App\Models\MasterCriteria;
use App\Models\MasterVersion;
use App\Services\RiskEngine;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Kriteria kemungkinan dan dampak. Setiap perubahan otomatis tercatat sebagai versi baru. */
class MasterCriteriaController extends Controller
{
    use RequiresAdmin;

    public function updateLikelihood(Request $request): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }
        $validated = $request->validate([
            'levels' => ['required', 'array', 'size:5'],
            'levels.*.freq' => ['required', 'string', 'max:255'],
            'levels.*.pct' => ['required', 'string', 'max:64'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $levels = array_map(
            fn (array $l) => ['freq' => trim($l['freq']), 'pct' => trim($l['pct'])],
            array_values($validated['levels'])
        );

        return $this->save($request, 'likelihood', 'Kriteria Kemungkinan', $levels, $validated['reason']);
    }

    public function updateImpact(Request $request): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }
        $validated = $request->validate([
            'category' => ['required', Rule::in(RiskEngine::RISK_CATEGORIES)],
            'levels' => ['required', 'array', 'size:5'],
            'levels.*' => ['required', 'string', 'max:500'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $value = MasterCriteria::find('impact')->value ?? [];
        $value[$validated['category']] = array_map('trim', array_values($validated['levels']));

        return $this->save($request, 'impact', 'Kriteria Dampak per Kategori', $value, "{$validated['category']}: {$validated['reason']}");
    }

    private function save(Request $request, string $key, string $name, array $value, string $note): JsonResponse
    {
        $user = $request->user();
        DB::transaction(function () use ($key, $name, $value, $note, $user) {
            MasterCriteria::updateOrCreate(['key' => $key], ['value' => $value]);

            $version = $this->nextVersion($key);
            MasterVersion::where('key', $key)->where('status', 'Berlaku')->update(['status' => 'Tidak Berlaku']);
            MasterVersion::create([
                'id' => SimariService::uid('mv'),
                'key' => $key,
                'name' => $name,
                'version' => $version,
                'effective_date' => now()->toDateString(),
                'status' => 'Berlaku',
                'description' => $note,
                'editor' => $user->name,
            ]);
            SimariService::log($user, 'Perubahan Master Data', $name, '-', $version, $note);
        });

        return response()->json([
            'masterCriteria' => MasterCriteria::toFrontend(),
            'masterVersions' => MasterVersion::latestFirst()->get()->map->toFrontendArray()->values(),
        ]);
    }

    /** v1.0 → v1.1, dihitung dari versi tertinggi yang pernah ada. */
    private function nextVersion(string $key): string
    {
        $highest = [1, -1];
        foreach (MasterVersion::where('key', $key)->pluck('version') as $version) {
            if (preg_match('/(\d+)\.(\d+)/', $version, $m)) {
                $highest = max($highest, [(int) $m[1], (int) $m[2]]);
            }
        }

        return "v{$highest[0]}." . ($highest[1] + 1);
    }
}
