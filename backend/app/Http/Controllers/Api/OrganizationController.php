<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RequiresAdmin;
use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\Organization;
use App\Models\Risk;
use App\Models\User;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Kelola divisi/organisasi. */
class OrganizationController extends Controller
{
    use RequiresAdmin;

    /** Tingkat induk yang boleh untuk setiap tingkat; harus sama dengan PARENT_TYPES di organizations-view.tsx. */
    private const PARENT_TYPES = [
        'perusahaan' => [],
        'bidang' => ['perusahaan', 'bidang'],
        'bagian' => ['bidang', 'perusahaan'],
        'cabang' => ['cabang', 'bidang', 'perusahaan'],
        'seksi' => ['bagian', 'cabang'],
    ];

    private function hierarchyError(string $orgId, string $type, ?string $parentId): ?string
    {
        if ($type === 'seksi' && Organization::where('parent_id', $orgId)->exists()) {
            return 'Organisasi ini masih memiliki bagian di bawahnya, jadi tidak dapat dijadikan sub bidang.';
        }
        if ($type === 'perusahaan') {
            return $parentId ? 'Perusahaan adalah tingkat teratas dan tidak memiliki induk.' : null;
        }
        $parent = $parentId ? Organization::find($parentId) : null;
        if (!$parent || !in_array($parent->type, self::PARENT_TYPES[$type], true)) {
            return 'Pilih induk organisasi yang sesuai dengan tingkatnya.';
        }
        // Induk di bawah dirinya sendiri akan membuat susunan melingkar.
        if (in_array($parentId, SimariService::descendantIds($orgId), true)) {
            return 'Organisasi tidak dapat ditempatkan di bawah dirinya sendiri.';
        }

        return null;
    }

    public function save(Request $request, ?string $id = null): JsonResponse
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

        if ($error = $this->hierarchyError($orgId, $validated['type'], $validated['parentId'] ?? null)) {
            return response()->json(['message' => $error], 422);
        }

        $prev = Organization::find($orgId);

        $org = Organization::updateOrCreate(
            ['id' => $orgId],
            [
                'code' => $validated['code'],
                'name' => $validated['name'],
                'type' => $validated['type'],
                'parent_id' => $validated['parentId'] ?? null,
                'active' => (bool) $validated['active'],
                // Hanya bidang dan cabang yang menyusun laporan.
                'is_reporting_unit' => in_array($validated['type'], ['bagian', 'cabang'], true)
                    && ($validated['isReportingUnit'] ?? ($prev?->is_reporting_unit ?? false)),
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

    public function destroy(Request $request, string $id): JsonResponse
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
}
