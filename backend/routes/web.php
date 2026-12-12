<?php

use Illuminate\Support\Facades\Route;

// Backend hanya menyediakan REST API (routes/api.php); tampilan ada di folder frontend.
Route::get('/', fn () => response()->json(['app' => 'SIMARI THB', 'health' => url('/api/health')]));
