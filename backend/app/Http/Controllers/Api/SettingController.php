<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RequiresAdmin;
use App\Http\Controllers\Controller;
use App\Models\SystemSetting;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Pengaturan sistem. */
class SettingController extends Controller
{
    use RequiresAdmin;

    public function update(Request $request): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $validated = $request->validate([
            'fgdRespondents' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'treatedAssessmentEnabled' => ['sometimes', 'boolean'],
            'autosaveDraft' => ['sometimes', 'boolean'],
            'maxUploadMb' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $settings = SystemSetting::firstOrCreate(['id' => 1]);
        $map = [
            'fgdRespondents' => 'fgd_respondents',
            'treatedAssessmentEnabled' => 'treated_assessment_enabled',
            'autosaveDraft' => 'autosave_draft',
            'maxUploadMb' => 'max_upload_mb',
        ];
        $patch = [];
        $summary = [];
        foreach ($validated as $k => $v) {
            if (isset($map[$k])) {
                $patch[$map[$k]] = $v;
                $summary[] = "{$k}=" . (is_bool($v) ? ($v ? 'true' : 'false') : $v);
            }
        }
        $settings->update($patch);

        SimariService::log($request->user(), 'Perubahan Master Data', 'Pengaturan Sistem', '-', implode(', ', $summary));

        return response()->json(['settings' => $settings->fresh()->toFrontendArray()]);
    }
}
