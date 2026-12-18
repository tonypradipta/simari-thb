<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\AuditLog;
use App\Models\ConsolidationBatch;
use App\Models\Organization;
use App\Models\Period;
use App\Models\RiskContext;
use App\Models\UnitReport;
use App\Models\UnlockRequest;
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

    /**
     * Status periode satu tahun: `aktif`, `ditutup`, atau null bila belum dibuka Super Admin.
     * Mengikuti periode tahunan; tanpa periode tahunan, dibaca dari semua periode tahun itu. Sama dengan yearStatus di frontend.
     */
    public static function yearStatus(int $year): ?string
    {
        $periods = Period::where('year', $year)->get();
        $annual = $periods->firstWhere('type', 'tahunan');
        $relevant = $annual ? collect([$annual]) : $periods;

        return match (true) {
            $relevant->contains(fn (Period $p) => in_array($p->status, ['aktif', 'dibuka'], true)) => 'aktif',
            $relevant->isNotEmpty() && $relevant->every(fn (Period $p) => $p->status === 'ditutup') => 'ditutup',
            default => null,
        };
    }

    /** Pesan penolakan karena kunci; bila penyebabnya periode belum dibuka, sebutkan itu. */
    public static function lockMessage(int $year, string $default): string
    {
        return self::yearStatus($year) === null ? "Periode {$year} belum dibuka oleh Super Admin." : $default;
    }

    public const TRIWULAN_RANGE = [
        'I' => ['01-01', '03-31'],
        'II' => ['04-01', '06-30'],
        'III' => ['07-01', '09-30'],
        'IV' => ['10-01', '12-31'],
    ];

    public static function triwulanOfMonth(int $month): string
    {
        return $month <= 3 ? 'I' : ($month <= 6 ? 'II' : ($month <= 9 ? 'III' : 'IV'));
    }

    private static function monthOf(?string $date): int
    {
        if ($date && preg_match('/^\d{4}-(\d{2})/', $date, $m) && (int) $m[1] >= 1 && (int) $m[1] <= 12) {
            return (int) $m[1];
        }

        return 1;
    }

    /** Triwulan sebuah periode berjenis triwulan, dibaca dari label atau tanggal mulainya. */
    public static function periodTriwulan(Period $period): string
    {
        $label = strtolower((string) $period->label);
        foreach (['iv' => 'IV', 'iii' => 'III', 'ii' => 'II', 'i' => 'I'] as $needle => $tw) {
            if (str_contains($label, "triwulan {$needle}")) {
                return $tw;
            }
        }

        return self::triwulanOfMonth(self::monthOf($period->open_date));
    }

    /**
     * Status pencatatan satu triwulan: berjalan, belum (belum dimulai), berakhir (melewati akhir triwulan),
     * admin (ditutup Super Admin lewat periode triwulan), atau dibuka (dibuka kembali Super Admin). Sama dengan triwulanState di frontend.
     */
    public static function triwulanState(int $year, string $triwulan): string
    {
        $period = Period::where('year', $year)->where('type', 'triwulan')->get()
            ->first(fn (Period $p) => self::periodTriwulan($p) === $triwulan);
        if ($period && $period->status === 'ditutup') {
            return 'admin';
        }
        // Dibuka kembali oleh Super Admin: catatan triwulan yang sudah lewat boleh diubah atau dihapus.
        if ($period && $period->status === 'dibuka') {
            return 'dibuka';
        }
        [$start, $end] = self::TRIWULAN_RANGE[$triwulan] ?? self::TRIWULAN_RANGE['I'];
        $today = now()->toDateString();
        if ($today > ($period?->close_date ?: "{$year}-{$end}")) {
            return 'berakhir';
        }

        return $today < ($period?->open_date ?: "{$year}-{$start}") ? 'belum' : 'berjalan';
    }

    /** Divisi punya pengajuan buka kunci yang disetujui dan belum ditutup kembali untuk triwulan ini. */
    public static function hasTriwulanUnlock(string $orgId, int $year, string $triwulan): bool
    {
        return UnlockRequest::where('org_id', $orgId)
            ->where('year', $year)
            ->where('triwulan', $triwulan)
            ->where('status', UnlockRequest::APPROVED)
            ->exists();
    }

    /** Pesan penolakan bila triwulan sudah tertutup untuk divisi; Super Admin tidak dibatasi. */
    public static function triwulanClosedMessage(?User $user, int $year, string $triwulan): ?string
    {
        if ($user && $user->role === 'superadmin') {
            return null;
        }
        if ($user && self::hasTriwulanUnlock($user->org_id, $year, $triwulan)) {
            return null;
        }

        return match (self::triwulanState($year, $triwulan)) {
            'admin' => "Triwulan {$triwulan} {$year} sudah ditutup oleh Super Admin, sehingga tidak dapat dicatat atau diubah lagi.",
            'berakhir' => "Triwulan {$triwulan} {$year} sudah berakhir, sehingga tidak dapat dicatat atau diubah lagi.",
            default => null,
        };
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
        // Data hanya dapat diisi selama periode tahunnya dibuka Super Admin.
        if (self::yearStatus($year) !== 'aktif') {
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
            return false;
        }

        return in_array($report->status, $lockedStatuses, true);
    }

    /**
     * Tandai batch konsolidasi yang tidak lagi sama dengan data sumbernya. Berlaku untuk divisi itu dan semua
     * induknya, karena laporan induk memuat data anaknya. Isi arsip batch tidak diubah.
     *
     * $periodic: perubahan hanya menyangkut monitoring atau bukti, yang baru berdampak bila isi dokumennya berubah.
     */
    public static function markConsolidationsChanged(string $orgId, int $year, bool $periodic = false): void
    {
        $orgs = Organization::all(['id', 'name', 'parent_id'])->keyBy('id');
        $path = [];
        for ($id = $orgId; $id && !in_array($id, $path, true); $id = $orgs->get($id)?->parent_id) {
            $path[] = $id;
        }
        $reopened = UnitReport::whereIn('org_id', $path)->where('year', $year)->where('changed_after_reopen', true)->exists();

        foreach (ConsolidationBatch::where('year', $year)->where('flagged', false)->get() as $batch) {
            // Unit terpilih yang terdekat adalah tempat data divisi ini dicetak.
            $unitId = collect($path)->first(fn ($id) => in_array($id, $batch->org_ids ?? [], true));
            if (!$unitId) {
                continue;
            }
            $name = $orgs->get($unitId)?->name ?? $unitId;
            if ($reopened && !$periodic) {
                $reason = "Data {$name} berubah setelah laporan dibuka kembali";
            } elseif ($batch->snapshot === null) {
                $reason = "Data {$name} berubah dan batch ini tidak menyimpan isi dokumennya";
            } else {
                $current = ConsolidationDocument::build($year, $batch->triwulan, $batch->org_ids);
                if (ConsolidationDocument::printedContent($current, $unitId) === ConsolidationDocument::printedContent($batch->snapshot, $unitId)) {
                    continue;
                }
                $reason = "Data {$name} berubah setelah dikonsolidasikan";
            }
            $batch->update(['flagged' => true, 'flag_reason' => $reason]);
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

    /** $year: tahun periode yang dibicarakan, supaya tautannya membuka data tahun itu (openNotification di frontend). */
    public static function notify(string $title, string $body, string $href, array $audience, ?int $year = null): AppNotification
    {
        return AppNotification::create([
            'id' => self::uid('n'),
            'ts' => now()->toISOString(),
            'title' => $title,
            'body' => $body,
            'href' => $year ? "{$href}?tahun={$year}" : $href,
            'read' => false,
            'audience' => $audience,
        ]);
    }
}
