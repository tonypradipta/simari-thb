<?php

use App\Http\Controllers\Api\AttachmentController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BootstrapController;
use App\Http\Controllers\Api\ConsolidationController;
use App\Http\Controllers\Api\ContextController;
use App\Http\Controllers\Api\IncidentController;
use App\Http\Controllers\Api\MasterCriteriaController;
use App\Http\Controllers\Api\MonitoringController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OrganizationController;
use App\Http\Controllers\Api\PeriodController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\RiskController;
use App\Http\Controllers\Api\RtpController;
use App\Http\Controllers\Api\SettingController;
use App\Http\Controllers\Api\UnlockRequestController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| SIMARI THB API Routes
|--------------------------------------------------------------------------
*/

Route::get('/health', fn () => response()->json(['status' => 'ok', 'app' => 'SIMARI THB']));

Route::post('/auth/login', [AuthController::class, 'login']);
Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
    Route::put('/auth/password', [AuthController::class, 'changePassword']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);

    Route::get('/bootstrap', [BootstrapController::class, 'index']);

    // Data milik divisi: Super Admin hanya dapat membaca.
    Route::middleware('risk.owner')->group(function () {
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

        // RTPs
        Route::get('/rtps', [RtpController::class, 'index']);
        Route::post('/rtps', [RtpController::class, 'store']);
        Route::put('/rtps/{id}', [RtpController::class, 'update']);
        Route::delete('/rtps/{id}', [RtpController::class, 'destroy']);

        // Monitoring & Risk Incidents
        Route::get('/monitoring', [MonitoringController::class, 'index']);
        Route::post('/monitoring', [MonitoringController::class, 'store']);
        Route::put('/monitoring/{id}', [MonitoringController::class, 'update']);
        Route::delete('/monitoring/{id}', [MonitoringController::class, 'destroy']);
        Route::get('/incidents', [IncidentController::class, 'index']);
        Route::post('/incidents', [IncidentController::class, 'store']);
        Route::post('/incidents/nihil', [IncidentController::class, 'markNihil']);
        Route::put('/incidents/{id}', [IncidentController::class, 'update']);
        Route::delete('/incidents/{id}', [IncidentController::class, 'destroy']);

        // Attachments
        Route::get('/attachments', [AttachmentController::class, 'index']);
        Route::post('/attachments', [AttachmentController::class, 'store']);
        Route::get('/attachments/{id}/download', [AttachmentController::class, 'download']);
        Route::delete('/attachments/{id}', [AttachmentController::class, 'destroy']);

        // Risk Context
        Route::get('/contexts', [ContextController::class, 'index']);
        Route::put('/contexts', [ContextController::class, 'upsert']);

        Route::post('/reports/submit', [ReportController::class, 'submit']);
        Route::post('/unlock-requests', [UnlockRequestController::class, 'store']);
    });

    // Unit Reports
    Route::get('/reports', [ReportController::class, 'index']);
    Route::post('/reports/{id}/review', [ReportController::class, 'review']);
    Route::patch('/reports/{id}', [ReportController::class, 'update']);
    Route::delete('/reports/{id}', [ReportController::class, 'destroy']);

    // Consolidations
    Route::get('/consolidations', [ConsolidationController::class, 'index']);
    Route::post('/consolidations', [ConsolidationController::class, 'store']);
    Route::get('/consolidations/{id}/document', [ConsolidationController::class, 'document']);
    Route::get('/consolidations/{id}/photos/{attachmentId}', [ConsolidationController::class, 'photo']);
    Route::delete('/consolidations/{id}', [ConsolidationController::class, 'destroy']);

    // Admin & Governance
    Route::post('/organizations', [OrganizationController::class, 'save']);
    Route::put('/organizations/{id}', [OrganizationController::class, 'save']);
    Route::delete('/organizations/{id}', [OrganizationController::class, 'destroy']);
    Route::post('/users', [UserController::class, 'save']);
    Route::put('/users/{id}', [UserController::class, 'save']);
    Route::delete('/users/{id}', [UserController::class, 'destroy']);
    Route::post('/periods', [PeriodController::class, 'save']);
    Route::post('/periods/year/{year}', [PeriodController::class, 'setYear'])->whereNumber('year');
    Route::put('/periods/{id}', [PeriodController::class, 'save']);
    Route::delete('/periods/{id}', [PeriodController::class, 'destroy']);
    Route::post('/unlock-requests/{id}/decision', [UnlockRequestController::class, 'decide']);
    Route::put('/master-criteria/likelihood', [MasterCriteriaController::class, 'updateLikelihood']);
    Route::put('/master-criteria/impact', [MasterCriteriaController::class, 'updateImpact']);
    Route::put('/settings', [SettingController::class, 'update']);

    // Notifications & Audit
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markRead']);
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::get('/audit-logs', [AuditLogController::class, 'index']);
    Route::delete('/audit-logs', [AuditLogController::class, 'reset']);
    Route::post('/audit-logs/export', [AuditLogController::class, 'storeExport']);
});
