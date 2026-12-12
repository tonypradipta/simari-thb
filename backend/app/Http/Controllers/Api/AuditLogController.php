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

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = AuditLog::orderByDesc('ts');
        if ($user->role !== 'superadmin') {
            $query->where('user_name', $user->name);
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
