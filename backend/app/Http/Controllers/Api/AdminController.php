<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\Attachment;
use App\Models\AuditLog;
use App\Models\MasterVersion;
use App\Models\Organization;
use App\Models\Period;
use App\Models\Risk;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
    private function requireAdmin(Request $request): ?JsonResponse
    {
        if ($request->user()->role !== 'superadmin') {
            return response()->json(['message' => 'Hanya Super Admin yang memiliki akses.'], 403);
        }
        return null;
    }

    public function saveOrg(Request $request, ?string $id = null): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $orgId = $id ?? $request->input('id') ?? SimariService::uid('org');
        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'code' => ['required', 'string', 'max:32', Rule::unique('organizations', 'code')->ignore($orgId, 'id')],
            'name' => ['required', 'string', 'max:255'],
            'type' => ['required', 'in:perusahaan,bidang,cabang,bagian,seksi'],
            'parentId' => ['nullable', 'string'],
            'active' => ['required', 'boolean'],
            'isReportingUnit' => ['nullable', 'boolean'],
        ]);

        $prev = Organization::find($orgId);

        $org = Organization::updateOrCreate(
            ['id' => $orgId],
            [
                'code' => $validated['code'],
                'name' => $validated['name'],
                'type' => $validated['type'],
                'parent_id' => $validated['parentId'] ?? null,
                'active' => (bool) $validated['active'],
                'is_reporting_unit' => (bool) ($validated['isReportingUnit'] ?? ($prev?->is_reporting_unit ?? false)),
            ]
        );

        SimariService::log(
            $request->user(),
            $prev ? 'Ubah Data' : 'Buat Data',
            "Organisasi {$org->name}",
            $prev ? "{$prev->name} (" . ($prev->active ? 'aktif' : 'nonaktif') . ')' : '-',
            "{$org->name} (" . ($org->active ? 'aktif' : 'nonaktif') . ')'
        );

        return response()->json(['organization' => $org->toFrontendArray()], $prev ? 200 : 201);
    }

    public function deleteOrg(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $org = Organization::findOrFail($id);
        if (Organization::where('parent_id', $id)->exists()) {
            return response()->json(['message' => 'Divisi masih memiliki sub-divisi di bawahnya. Hapus atau pindahkan sub-divisi terlebih dahulu.'], 422);
        }
        if (User::where('org_id', $id)->exists()) {
            return response()->json(['message' => 'Divisi masih memiliki akun pengguna terdaftar.'], 422);
        }
        if (Risk::where('org_id', $id)->exists() || Attachment::where('org_id', $id)->exists()) {
            return response()->json(['message' => 'Divisi masih memiliki data risiko atau dokumen terkait.'], 422);
        }

        $name = $org->name;
        $org->delete();

        SimariService::log($request->user(), 'Hapus Data', "Organisasi {$name}", $name, 'dihapus');

        return response()->json(['ok' => true]);
    }

    public function saveUser(Request $request, ?string $id = null): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $userId = $id ?? $request->input('id') ?? SimariService::uid('u');
        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'nip' => ['nullable', 'string', 'max:64'],
            'name' => ['nullable', 'string', 'max:255'],
            'email' => ['required', 'email', Rule::unique('users', 'email')->ignore($userId, 'id')],
            'password' => ['nullable', 'string', 'min:6'],
            'role' => ['required', 'in:user,superadmin'],
            'orgId' => ['required', 'string', 'exists:organizations,id'],
            'position' => ['nullable', 'string', 'max:255'],
            'active' => ['required', 'boolean'],
        ]);

        if ($validated['role'] === 'superadmin' && User::where('role', 'superadmin')->where('id', '!=', $userId)->exists()) {
            return response()->json(['message' => 'Akun Super Admin hanya diperbolehkan satu akun.'], 422);
        }
        if ($validated['role'] !== 'superadmin' && trim((string) ($validated['name'] ?? '')) === '') {
            return response()->json(['message' => 'Nama lengkap wajib diisi untuk User Divisi.'], 422);
        }

        $prev = User::find($userId);

        $payload = [
            'nip' => $validated['role'] === 'superadmin' ? '' : ($validated['nip'] ?? ''),
            'name' => $validated['role'] === 'superadmin' ? 'Super Admin' : trim((string) $validated['name']),
            'email' => $validated['email'],
            'role' => $validated['role'],
            'org_id' => $validated['orgId'],
            'position' => $validated['position'] ?? '',
            'active' => (bool) $validated['active'],
        ];

        if (!empty($validated['password'])) {
            $payload['password'] = Hash::make($validated['password']);
        } elseif (!$prev) {
            $payload['password'] = Hash::make('password123');
        }

        $saved = User::updateOrCreate(['id' => $userId], $payload);

        SimariService::log(
            $request->user(),
            $prev ? 'Ubah Data' : 'Buat Data',
            "Pengguna {$saved->name}",
            $prev ? "{$prev->org_id} / " . ($prev->active ? 'aktif' : 'nonaktif') : '-',
            "{$saved->org_id} / " . ($saved->active ? 'aktif' : 'nonaktif')
        );

        return response()->json(['user' => $saved->toFrontendArray()], $prev ? 200 : 201);
    }

    public function deleteUser(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }
        if ($request->user()->id === $id) {
            return response()->json(['message' => 'Tidak dapat menghapus akun yang sedang digunakan.'], 422);
        }

        $target = User::findOrFail($id);
        if ($target->role === 'superadmin') {
            return response()->json(['message' => 'Akun Super Admin utama tidak dapat dihapus.'], 422);
        }
        $name = $target->name;
        $email = $target->email;
        $target->tokens()->delete();
        $target->delete();

        SimariService::log($request->user(), 'Hapus Data', "Pengguna {$name}", $email, 'dihapus');

        return response()->json(['ok' => true]);
    }

    public function savePeriod(Request $request, ?string $id = null): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'name' => ['required', 'string', 'max:255'],
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'type' => ['required', 'in:tahunan,semester,triwulan'],
            'label' => ['required', 'string', 'max:64'],
            'openDate' => ['required', 'string', 'max:32'],
            'closeDate' => ['required', 'string', 'max:32'],
            'deadline' => ['required', 'string', 'max:32'],
            'status' => ['required', 'in:draft,aktif,ditutup'],
            'admin' => ['nullable', 'string'],
        ]);

        $periodId = $id ?? $validated['id'] ?? SimariService::uid('p');
        $prev = Period::find($periodId);

        $period = Period::updateOrCreate(
            ['id' => $periodId],
            [
                'name' => $validated['name'],
                'year' => (int) $validated['year'],
                'type' => $validated['type'],
                'label' => $validated['label'],
                'open_date' => $validated['openDate'],
                'close_date' => $validated['closeDate'],
                'deadline' => $validated['deadline'],
                'status' => $validated['status'],
                'admin' => $validated['admin'] ?? $request->user()->name,
            ]
        );

        SimariService::log($request->user(), $prev ? 'Ubah Data' : 'Buat Data', "Periode {$period->name}", $prev?->status ?? '-', $period->status);
        if (!$prev && $period->status === 'aktif') {
            SimariService::notify('Periode baru dibuka', "{$period->name} telah dibuka.", '/unit/dashboard', ['role' => 'user']);
        }

        return response()->json(['period' => $period->toFrontendArray()], $prev ? 200 : 201);
    }

    public function deletePeriod(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $period = Period::findOrFail($id);
        $name = $period->name;
        $prevStatus = $period->status;
        $period->delete();

        SimariService::log($request->user(), 'Hapus Data', "Periode {$name}", $prevStatus, 'dihapus');

        return response()->json(['ok' => true]);
    }

    public function addMasterVersion(Request $request): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'key' => ['required', 'string', 'max:64'],
            'name' => ['required', 'string', 'max:255'],
            'version' => ['required', 'string', 'max:32'],
            'effectiveDate' => ['required', 'string', 'max:32'],
            'status' => ['required', 'in:Berlaku,Draft,Tidak Berlaku'],
            'description' => ['nullable', 'string'],
            'editor' => ['nullable', 'string'],
        ]);

        if ($validated['status'] === 'Berlaku') {
            MasterVersion::where('key', $validated['key'])
                ->where('status', 'Berlaku')
                ->update(['status' => 'Tidak Berlaku']);
        }

        $mv = MasterVersion::create([
            'id' => $validated['id'] ?? SimariService::uid('mv'),
            'key' => $validated['key'],
            'name' => $validated['name'],
            'version' => $validated['version'],
            'effective_date' => $validated['effectiveDate'],
            'status' => $validated['status'],
            'description' => $validated['description'] ?? '',
            'editor' => $validated['editor'] ?? $request->user()->name,
        ]);

        SimariService::log($request->user(), 'Perubahan Master Data', $mv->name, '-', $mv->version, $mv->description ?? '');

        return response()->json(['masterVersion' => $mv->toFrontendArray()], 201);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $validated = $request->validate([
            'fgdRespondents' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'treatedAssessmentEnabled' => ['sometimes', 'boolean'],
            'autosaveDraft' => ['sometimes', 'boolean'],
            'maxUploadMb' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'spiApprovalRequired' => ['sometimes', 'boolean'],
            'directorApprovalRequired' => ['sometimes', 'boolean'],
        ]);

        $settings = SystemSetting::firstOrCreate(['id' => 1]);
        $map = [
            'fgdRespondents' => 'fgd_respondents',
            'treatedAssessmentEnabled' => 'treated_assessment_enabled',
            'autosaveDraft' => 'autosave_draft',
            'maxUploadMb' => 'max_upload_mb',
            'spiApprovalRequired' => 'spi_approval_required',
            'directorApprovalRequired' => 'director_approval_required',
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

    public function markNotification(Request $request, string $id): JsonResponse
    {
        $n = AppNotification::findOrFail($id);
        $n->update(['read' => true]);

        return response()->json(['notification' => $n->fresh()->toFrontendArray()]);
    }

    public function markAllNotifications(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = SimariService::scopeOrgIds($user);

        AppNotification::all()->each(function ($n) use ($user, $scope) {
            $audience = $n->audience ?? [];
            if (($audience['role'] ?? null) === $user->role && (empty($audience['orgId']) || in_array($audience['orgId'], $scope, true))) {
                if (!$n->read) {
                    $n->update(['read' => true]);
                }
            }
        });

        return response()->json(['ok' => true]);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = AuditLog::orderByDesc('ts');
        if ($user->role !== 'superadmin') {
            $query->where('user_name', $user->name);
        }

        return response()->json(['data' => $query->get()->map->toFrontendArray()->values()]);
    }

    public function logExport(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'record' => ['required', 'string', 'max:255'],
        ]);

        $entry = SimariService::log($request->user(), 'Ekspor Laporan', $validated['record']);

        return response()->json(['auditLog' => $entry->toFrontendArray()], 201);
    }

    public function resetAuditLogs(Request $request): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        AuditLog::query()->delete();

        return response()->json(['ok' => true]);
    }
}
