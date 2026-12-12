<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AppNotification;
use App\Models\Attachment;
use App\Models\AuditLog;
use App\Models\ConsolidationBatch;
use App\Models\MasterCriteria;
use App\Models\MasterVersion;
use App\Models\MonitoringEntry;
use App\Models\Organization;
use App\Models\Period;
use App\Models\Risk;
use App\Models\RiskContext;
use App\Models\RiskIncident;
use App\Models\Rtp;
use App\Models\SystemSetting;
use App\Models\UnitReport;
use App\Models\User;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BootstrapController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $scopeOrgIds = SimariService::scopeOrgIds($user);

        $orgs = Organization::orderBy('id')->get();
        $users = User::orderBy('id')->get();
        $periods = Period::orderByDesc('year')->orderBy('id')->get();

        if ($user->role === 'superadmin') {
            $risks = Risk::orderByDesc('created_at_iso')->get();
            $rtps = Rtp::all();
            $monitoring = MonitoringEntry::orderByDesc('report_date')->get();
            $incidents = RiskIncident::orderByDesc('incident_date')->orderByDesc('created_at')->get();
            $attachments = Attachment::orderByDesc('uploaded_at')->get();
            $reports = UnitReport::all();
            $contexts = RiskContext::all();
            $audit = AuditLog::orderByDesc('ts')->get();
        } else {
            $risks = Risk::whereIn('org_id', $scopeOrgIds)->orderByDesc('created_at_iso')->get();
            $riskIds = $risks->pluck('id')->all();
            $rtps = Rtp::whereIn('risk_id', $riskIds)->get();
            $rtpIds = $rtps->pluck('id')->all();
            $monitoring = MonitoringEntry::whereIn('rtp_id', $rtpIds)->orderByDesc('report_date')->get();
            $incidents = RiskIncident::whereIn('org_id', $scopeOrgIds)->orderByDesc('incident_date')->orderByDesc('created_at')->get();
            $attachments = Attachment::whereIn('org_id', $scopeOrgIds)->orderByDesc('uploaded_at')->get();
            $userOrg = $orgs->firstWhere('id', $user->org_id);
            $reportOrgIds = array_values(array_unique(array_filter([$user->org_id, $userOrg?->parent_id, ...$scopeOrgIds])));
            $reports = UnitReport::whereIn('org_id', $reportOrgIds)->get();
            $contexts = RiskContext::whereIn('org_id', $scopeOrgIds)->get();
            $audit = AuditLog::where('user_name', $user->name)->orderByDesc('ts')->limit(100)->get();
        }

        $notifications = AppNotification::orderByDesc('ts')
            ->get()
            ->filter(function ($n) use ($user, $scopeOrgIds) {
                $audience = $n->audience ?? [];
                if (($audience['role'] ?? null) !== $user->role) {
                    return false;
                }
                if (!empty($audience['orgId'])) {
                    return in_array($audience['orgId'], $scopeOrgIds, true);
                }
                return true;
            })
            ->values();

        $settings = SystemSetting::first() ?? SystemSetting::create([
            'fgd_respondents' => 6,
            'treated_assessment_enabled' => false,
            'autosave_draft' => true,
            'max_upload_mb' => 10,
        ]);

        return response()->json([
            'user' => $user->toFrontendArray(),
            'orgs' => $orgs->map->toFrontendArray()->values(),
            'users' => $users->map(fn (User $u) => $user->role === 'superadmin' || $u->id === $user->id
                ? $u->toFrontendArray()
                : $u->toPublicArray())->values(),
            'periods' => $periods->map->toFrontendArray()->values(),
            'risks' => $risks->map->toFrontendArray()->values(),
            'rtps' => $rtps->map->toFrontendArray()->values(),
            'monitoring' => $monitoring->map->toFrontendArray()->values(),
            'incidents' => $incidents->map->toFrontendArray()->values(),
            'attachments' => $attachments->map->toFrontendArray()->values(),
            'reports' => $reports->map->toFrontendArray()->values(),
            'consolidations' => ConsolidationBatch::orderByDesc('generated_at')->get()->map->toFrontendArray()->values(),
            'audit' => $audit->map->toFrontendArray()->values(),
            'notifications' => $notifications->map->toFrontendArray()->values(),
            'contexts' => $contexts->map->toFrontendArray()->values(),
            'masterVersions' => MasterVersion::latestFirst()->get()->map->toFrontendArray()->values(),
            'masterCriteria' => MasterCriteria::toFrontend(),
            'settings' => $settings->toFrontendArray(),
        ]);
    }
}
