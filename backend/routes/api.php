<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AttachmentController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BootstrapController;
use App\Http\Controllers\Api\ConsolidationController;
use App\Http\Controllers\Api\ContextController;
use App\Http\Controllers\Api\IncidentController;
use App\Http\Controllers\Api\MonitoringController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\RiskController;
use App\Http\Controllers\Api\RtpController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| SIMARI THB API Routes
|--------------------------------------------------------------------------
*/

Route::get('/health', fn () => response()->json(['status' => 'ok', 'app' => 'SIMARI THB']));

Route::get('/public/login-options', [AuthController::class, 'loginOptions']);
Route::post('/auth/login', [AuthController::class, 'login']);
Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword']);

Route::get('/attachments/{id}/download', [AttachmentController::class, 'download']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
    Route::put('/auth/password', [AuthController::class, 'changePassword']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    Route::get('/bootstrap', [BootstrapController::class, 'index']);

    // Risks & sub-modules
    Route::get('/risks', [RiskController::class, 'index']);
    Route::post('/risks', [RiskController::class, 'store']);
    Route::get('/risks/{id}', [RiskController::class, 'show']);
    Route::put('/risks/{id}', [RiskController::class, 'update']);
    Route::delete('/risks/{id}', [RiskController::class, 'destroy']);
    Route::post('/risks/{id}/archive', [RiskController::class, 'archive']);
    Route::post('/risks/{id}/duplicate', [RiskController::class, 'duplicate']);
    Route::put('/risks/{id}/assessment', [RiskController::class, 'saveAssessment']);
    Route::put('/risks/{id}/controls', [RiskController::class, 'saveControls']);
    Route::put('/risks/{id}/evaluation', [RiskController::class, 'saveEvaluation']);
    Route::put('/risks/{id}/rca', [RiskController::class, 'saveRca']);
    Route::put('/risks/{id}/occurrence', [RiskController::class, 'saveOccurrence']);

    // RTPs
    Route::get('/rtps', [RtpController::class, 'index']);
    Route::post('/rtps', [RtpController::class, 'store']);
    Route::put('/rtps/{id}', [RtpController::class, 'update']);
    Route::delete('/rtps/{id}', [RtpController::class, 'destroy']);

    // Monitoring & Risk Incidents
    Route::get('/monitoring', [MonitoringController::class, 'index']);
    Route::post('/monitoring', [MonitoringController::class, 'store']);
    Route::get('/incidents', [IncidentController::class, 'index']);
    Route::post('/incidents', [IncidentController::class, 'store']);
    Route::put('/incidents/{id}', [IncidentController::class, 'update']);
    Route::delete('/incidents/{id}', [IncidentController::class, 'destroy']);

    // Attachments
    Route::get('/attachments', [AttachmentController::class, 'index']);
    Route::post('/attachments', [AttachmentController::class, 'store']);
    Route::delete('/attachments/{id}', [AttachmentController::class, 'destroy']);

    // Risk Context
    Route::get('/contexts', [ContextController::class, 'index']);
    Route::put('/contexts', [ContextController::class, 'upsert']);

    // Unit Reports
    Route::get('/reports', [ReportController::class, 'index']);
    Route::post('/reports/submit', [ReportController::class, 'submit']);
    Route::post('/reports/{id}/review', [ReportController::class, 'review']);
    Route::patch('/reports/{id}', [ReportController::class, 'update']);
    Route::delete('/reports/{id}', [ReportController::class, 'destroy']);

    // Consolidations
    Route::get('/consolidations', [ConsolidationController::class, 'index']);
    Route::post('/consolidations', [ConsolidationController::class, 'store']);
    Route::delete('/consolidations/{id}', [ConsolidationController::class, 'destroy']);

    // Admin & Governance
    Route::post('/organizations', [AdminController::class, 'saveOrg']);
    Route::put('/organizations/{id}', [AdminController::class, 'saveOrg']);
    Route::delete('/organizations/{id}', [AdminController::class, 'deleteOrg']);
    Route::post('/users', [AdminController::class, 'saveUser']);
    Route::put('/users/{id}', [AdminController::class, 'saveUser']);
    Route::delete('/users/{id}', [AdminController::class, 'deleteUser']);
    Route::post('/periods', [AdminController::class, 'savePeriod']);
    Route::put('/periods/{id}', [AdminController::class, 'savePeriod']);
    Route::delete('/periods/{id}', [AdminController::class, 'deletePeriod']);
    Route::post('/master-versions', [AdminController::class, 'addMasterVersion']);
    Route::put('/settings', [AdminController::class, 'updateSettings']);

    // Notifications & Audit
    Route::post('/notifications/{id}/read', [AdminController::class, 'markNotification']);
    Route::post('/notifications/read-all', [AdminController::class, 'markAllNotifications']);
    Route::get('/audit-logs', [AdminController::class, 'auditLogs']);
    Route::delete('/audit-logs', [AdminController::class, 'resetAuditLogs']);
    Route::post('/audit-logs/export', [AdminController::class, 'logExport']);
});
