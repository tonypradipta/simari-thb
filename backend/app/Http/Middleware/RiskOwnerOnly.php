<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Data risiko hanya boleh diubah oleh divisi pemiliknya. Super Admin hanya memantau. */
class RiskOwnerOnly
{
    public function handle(Request $request, Closure $next): Response
    {
        if (!$request->isMethodSafe() && $request->user()?->role !== 'user') {
            return response()->json([
                'ok' => false,
                'message' => 'Super Admin hanya dapat memantau. Data risiko diubah oleh divisi pemiliknya.',
            ], 403);
        }

        return $next($request);
    }
}
