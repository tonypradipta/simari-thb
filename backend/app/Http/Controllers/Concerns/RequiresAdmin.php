<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

trait RequiresAdmin
{
    private function requireAdmin(Request $request): ?JsonResponse
    {
        if ($request->user()->role !== 'superadmin') {
            return response()->json(['message' => 'Hanya Super Admin yang memiliki akses.'], 403);
        }
        return null;
    }
}
