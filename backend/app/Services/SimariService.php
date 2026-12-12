<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\AuditLog;
use App\Models\ConsolidationBatch;
use App\Models\Organization;
use App\Models\Period;
use App\Models\RiskContext;
use App\Models\UnitReport;
use App\Models\User;
use Illuminate\Support\Str;

class SimariService
{
    public static function uid(string $prefix): string
    {
        return $prefix . '-' . base_convert((string) ((int) (microtime(true) * 1000)), 10, 36) . '-' . strtolower(Str::random(4));
    }

    public static function descendantIds(string $rootId): array
    {
        $orgs = Organization::all(['id', 'parent_id'])->toArray();
        $out = [$rootId];

        $walk = function (string $id) use (&$out, $orgs, &$walk) {
            foreach ($orgs as $org) {
                if (($org['parent_id'] ?? null) === $id) {
                    $out[] = $org['id'];
                    $walk($org['id']);
                }
            }
        };

        $walk($rootId);

        return array_values(array_unique($out));
    }

    public static function scopeOrgIds(?User $user): array
    {
        if (!$user) {
            return [];
        }
        if ($user->role === 'superadmin') {
            return Organization::pluck('id')->all();
        }

        return self::descendantIds($user->org_id);
    }

    /** Samakan Pemilik Risiko pada Konteks yang belum terkunci saat nama/jabatan akun berubah. */
    public static function syncContextOwner(User $user, string $previousName): void
    {
        if ($user->role !== 'user') {
            return;
        }

        RiskContext::where('org_id', $user->org_id)
            ->where('owner', $previousName)
            ->get()
            ->reject(fn (RiskContext $ctx) => self::isLocked($user, $ctx->org_id, (int) $ctx->year))
            ->each(fn (RiskContext $ctx) => $ctx->update(['owner' => $user->name, 'owner_position' => $user->position]));
    }

    /** Periode ditutup: ikut periode tahunan; tanpa periode tahunan, semua periode tahun itu harus ditutup. */
    public static function isPeriodClosed(int $year): bool
    {
        $periods = Period::where('year', $year)->get();
        $annual = $periods->firstWhere('type', 'tahunan');
        $relevant = $annual ? collect([$annual]) : $periods;

        return $relevant->isNotEmpty() && $relevant->every(fn (Period $p) => $p->status === 'ditutup');
    }

    /** Kunci seluruh data laporan divisi (Konteks s.d. RTP). */
    public static function isLocked(?User $user, string $orgId, int $year): bool
    {
        return self::isLockedByStatus($user, $orgId, $year, RiskEngine::LOCKED_FOR_USER);
    }

    /** Kunci Monitoring & Keterjadian Risiko: tetap terbuka setelah laporan disetujui, sampai periode ditutup. */
    public static function isMonitoringLocked(?User $user, string $orgId, int $year): bool
    {
        return self::isLockedByStatus($user, $orgId, $year, RiskEngine::LOCKED_FOR_MONITORING);
    }

    private static function isLockedByStatus(?User $user, string $orgId, int $year, array $lockedStatuses): bool
    {
        if ($user && $user->role === 'superadmin') {
            return false;
        }
        if (self::isPeriodClosed($year)) {
            return true;
        }

        $unitRoot = Organization::find($orgId);
        $report = UnitReport::where('year', $year)
            ->where(function ($q) use ($orgId, $unitRoot) {
                $q->where('org_id', $orgId);
                if ($unitRoot && $unitRoot->parent_id) {
                    $q->orWhere('org_id', $unitRoot->parent_id);
                }
            })
            ->first();

        if (!$report) {
            return $year < 2026;
        }

        return in_array($report->status, $lockedStatuses, true);
    }

    public static function markChangedAfterReopen(string $orgId, int $year): void
    {
        $rep = UnitReport::where('org_id', $orgId)->where('year', $year)->first();
        if (!$rep || !$rep->changed_after_reopen) {
            return;
        }

        $batches = ConsolidationBatch::where('year', $year)->get();
        foreach ($batches as $batch) {
            if (in_array($orgId, $batch->org_ids ?? [], true)) {
                $batch->flagged = true;
                $batch->flag_reason = "Data sumber {$orgId} berubah setelah dibuka kembali";
                $batch->save();
            }
        }
    }

    public static function log(?User $user, string $action, string $record, string $prev = '-', string $next = '-', string $reason = ''): AuditLog
    {
        return AuditLog::create([
            'id' => self::uid('log'),
            'ts' => now()->toISOString(),
            'user_name' => $user?->name ?? 'Sistem',
            'role' => $user?->role ?? 'superadmin',
            'action' => $action,
            'record' => $record,
            'prev' => $prev,
            'next' => $next,
            'reason' => $reason,
        ]);
    }

    public static function notify(string $title, string $body, string $href, array $audience): AppNotification
    {
        return AppNotification::create([
            'id' => self::uid('n'),
            'ts' => now()->toISOString(),
            'title' => $title,
            'body' => $body,
            'href' => $href,
            'read' => false,
            'audience' => $audience,
        ]);
    }
}
