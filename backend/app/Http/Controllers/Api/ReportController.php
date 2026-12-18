<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\UnitReport;
use App\Services\ReportReadiness;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->role === 'superadmin') {
            $reports = UnitReport::all();
        } else {
            $scope = SimariService::scopeOrgIds($user);
            $userOrg = Organization::find($user->org_id);
            $orgIds = array_values(array_unique(array_filter([$user->org_id, $userOrg?->parent_id, ...$scope])));
            $reports = UnitReport::whereIn('org_id', $orgIds)->get();
        }

        return response()->json(['data' => $reports->map->toFrontendArray()->values()]);
    }

    public function submit(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'orgId' => ['required', 'string', 'exists:organizations,id'],
            'year' => ['required', 'integer'],
        ]);

        $orgId = $validated['orgId'];
        $year = (int) $validated['year'];

        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($orgId, $scope, true)) {
            return response()->json(['ok' => false, 'message' => 'Akses ditolak.'], 403);
        }
        if ($user->role !== 'superadmin' && SimariService::yearStatus($year) !== 'aktif') {
            $message = SimariService::lockMessage($year, "Periode {$year} sudah ditutup. Laporan tidak dapat diajukan.");

            return response()->json(['ok' => false, 'message' => $message], 422);
        }

        $rep = UnitReport::firstOrCreate(
            ['org_id' => $orgId, 'year' => $year],
            [
                'id' => "rep-{$orgId}-{$year}",
                'status' => 'Draft',
                'checklist' => [],
                'reviewer_notes' => '',
                'revision_comments' => '',
                'history' => [],
                'changed_after_reopen' => false,
            ]
        );

        if (!in_array($rep->status, ['Draft', 'Perlu Revisi'], true)) {
            return response()->json(['ok' => false, 'message' => "Laporan berstatus {$rep->status} dan tidak dapat diajukan."], 422);
        }

        $problems = ReportReadiness::problems($orgId, $year);
        if ($problems) {
            return response()->json([
                'ok' => false,
                'message' => count($problems) === 1 ? $problems[0] : 'Laporan belum lengkap. ' . implode('; ', $problems) . '.',
                'problems' => $problems,
            ], 422);
        }

        $prevStatus = $rep->status;
        $nextStatus = $rep->status === 'Perlu Revisi' ? 'Diajukan Ulang' : 'Diajukan';
        $now = now()->toISOString();
        $history = $rep->history ?? [];
        $history[] = [
            'id' => SimariService::uid('h'),
            'ts' => $now,
            'by' => $user->name,
            'action' => $nextStatus,
            'note' => 'Pengajuan oleh pemilik risiko',
        ];

        $rep->update([
            'status' => $nextStatus,
            'submitted_at' => $now,
            'history' => $history,
        ]);

        $orgName = Organization::find($orgId)?->name ?? $orgId;
        SimariService::log($user, 'Pengajuan Laporan', "Laporan {$orgName} {$year}", $prevStatus, $nextStatus);
        SimariService::notify(
            $nextStatus === 'Diajukan' ? 'Laporan diajukan' : 'Laporan diajukan ulang',
            "{$orgName} mengajukan laporan {$year}.",
            "/admin/pemeriksaan/{$rep->id}",
            ['role' => 'superadmin'],
            $year
        );

        return response()->json(['ok' => true, 'report' => $rep->fresh()->toFrontendArray()]);
    }

    public function review(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if ($user->role !== 'superadmin') {
            return response()->json(['message' => 'Hanya Super Admin yang dapat melakukan pemeriksaan laporan.'], 403);
        }

        $validated = $request->validate([
            'action' => ['required', 'in:mulai,setujui,revisi,kunci,buka'],
            'note' => ['nullable', 'string'],
        ]);

        if (in_array($validated['action'], ['revisi', 'buka'], true) && !trim((string) ($validated['note'] ?? ''))) {
            return response()->json(['message' => 'Catatan atau alasan wajib diisi untuk aksi revisi dan buka kembali.'], 422);
        }

        $rep = UnitReport::findOrFail($id);
        $action = $validated['action'];
        $note = $validated['note'] ?? '';

        // Cegah aksi dari halaman admin yang sudah tidak sesuai status terbaru.
        $allowedFrom = [
            'mulai' => ['Diajukan', 'Diajukan Ulang'],
            'setujui' => ['Diajukan', 'Diajukan Ulang', 'Dalam Pemeriksaan'],
            'revisi' => ['Diajukan', 'Diajukan Ulang', 'Dalam Pemeriksaan'],
            'kunci' => ['Disetujui'],
            'buka' => ['Disetujui', 'Dikunci', 'Dikonsolidasikan'],
        ];
        if (!in_array($rep->status, $allowedFrom[$action], true)) {
            return response()->json(['message' => "Laporan berstatus {$rep->status}, aksi ini tidak dapat dilakukan. Muat ulang halaman."], 422);
        }

        $statusMap = [
            'mulai' => 'Dalam Pemeriksaan',
            'setujui' => 'Disetujui',
            'revisi' => 'Perlu Revisi',
            'kunci' => 'Dikunci',
            'buka' => 'Perlu Revisi',
        ];
        $labels = [
            'mulai' => 'Mulai Pemeriksaan',
            'setujui' => 'Persetujuan',
            'revisi' => 'Permintaan Revisi',
            'kunci' => 'Kunci Laporan',
            'buka' => 'Buka Kembali Laporan',
        ];

        $prevStatus = $rep->status;
        $nextStatus = $statusMap[$action];
        $history = $rep->history ?? [];
        $history[] = [
            'id' => SimariService::uid('h'),
            'ts' => now()->toISOString(),
            'by' => $user->name,
            'action' => $labels[$action],
            'note' => $note,
        ];

        $rep->update([
            'status' => $nextStatus,
            'changed_after_reopen' => $action === 'buka' ? true : (bool) $rep->changed_after_reopen,
            'revision_comments' => in_array($action, ['revisi', 'buka'], true) ? $note : $rep->revision_comments,
            'history' => $history,
        ]);

        $orgName = Organization::find($rep->org_id)?->name ?? $rep->org_id;
        SimariService::log($user, $labels[$action], "Laporan {$orgName} {$rep->year}", $prevStatus, $nextStatus, $note);

        $titles = [
            'setujui' => 'Laporan disetujui',
            'revisi' => 'Revisi diminta',
            'kunci' => 'Laporan dikunci',
            'buka' => 'Laporan dibuka kembali',
        ];
        if (isset($titles[$action])) {
            SimariService::notify(
                $titles[$action],
                "Laporan {$orgName} {$rep->year}: " . ($note ?: $nextStatus),
                '/unit/laporan',
                ['role' => 'user', 'orgId' => $rep->org_id],
                (int) $rep->year
            );
        }

        return response()->json(['report' => $rep->fresh()->toFrontendArray()]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        if ($request->user()->role !== 'superadmin') {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $rep = UnitReport::findOrFail($id);
        $validated = $request->validate([
            'checklist' => ['nullable', 'array'],
            'reviewerNotes' => ['nullable', 'string'],
            'revisionComments' => ['nullable', 'string'],
        ]);

        $patch = [];
        if (array_key_exists('checklist', $validated)) {
            $patch['checklist'] = $validated['checklist'];
        }
        if (array_key_exists('reviewerNotes', $validated)) {
            $patch['reviewer_notes'] = $validated['reviewerNotes'] ?? '';
        }
        if (array_key_exists('revisionComments', $validated)) {
            $patch['revision_comments'] = $validated['revisionComments'] ?? '';
        }

        $rep->update($patch);

        return response()->json(['report' => $rep->fresh()->toFrontendArray()]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        if ($request->user()->role !== 'superadmin') {
            return response()->json(['message' => 'Hanya Super Admin yang dapat menghapus laporan.'], 403);
        }

        $rep = UnitReport::findOrFail($id);
        if (in_array($rep->status, ['Disetujui', 'Dikunci', 'Dikonsolidasikan'], true)) {
            return response()->json(['message' => 'Laporan yang sudah disetujui tidak dapat dihapus.'], 422);
        }

        $orgName = Organization::find($rep->org_id)?->name ?? $rep->org_id;
        $prevStatus = $rep->status;
        $year = $rep->year;
        $rep->delete();

        SimariService::log($request->user(), 'Hapus Data', "Laporan {$orgName} {$year}", $prevStatus, 'dihapus');
        SimariService::notify(
            'Laporan dihapus Super Admin',
            "Laporan {$orgName} {$year} dihapus. Data terbuka kembali dan laporan dapat diajukan ulang.",
            '/unit/laporan',
            ['role' => 'user', 'orgId' => $rep->org_id],
            (int) $year
        );

        return response()->json(['ok' => true]);
    }
}
