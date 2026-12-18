<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RequiresAdmin;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Audit trail. */
class AuditLogController extends Controller
{
    use RequiresAdmin;

    /** Super Admin melihat semua catatan; `mine` dan `limit` dipakai halaman Profil. */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'mine' => ['nullable', 'boolean'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $user = $request->user();
        $query = AuditLog::orderByDesc('ts');
        if ($user->role !== 'superadmin' || ($validated['mine'] ?? false)) {
            $query->where('user_name', $user->name);
        }
        if (isset($validated['limit'])) {
            $query->limit((int) $validated['limit']);
        }

        return response()->json(['data' => $query->get()->map->toFrontendArray()->values()]);
    }

    public function storeExport(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'record' => ['required', 'string', 'max:255'],
        ]);

        $entry = SimariService::log($request->user(), 'Ekspor Laporan', $validated['record']);

        return response()->json(['auditLog' => $entry->toFrontendArray()], 201);
    }

    public function reset(Request $request): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        AuditLog::query()->delete();

        return response()->json(['ok' => true]);
    }
}
