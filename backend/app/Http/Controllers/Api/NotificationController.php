<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Status baca notifikasi. */
class NotificationController extends Controller
{
    public function markRead(Request $request, string $id): JsonResponse
    {
        $n = AppNotification::findOrFail($id);
        $n->update(['read' => true]);

        return response()->json(['notification' => $n->fresh()->toFrontendArray()]);
    }

    public function markAllRead(Request $request): JsonResponse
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
}
