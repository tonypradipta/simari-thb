<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RequiresAdmin;
use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\Period;
use App\Models\UnlockRequest;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Kelola periode pelaporan. */
class PeriodController extends Controller
{
    use RequiresAdmin;

    public function save(Request $request, ?string $id = null): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'name' => ['required', 'string', 'max:255'],
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'type' => ['required', 'in:tahunan,triwulan'],
            'label' => ['required', 'string', 'max:64'],
            'openDate' => ['required', 'string', 'max:32'],
            'closeDate' => ['required', 'string', 'max:32', 'after_or_equal:openDate'],
            'deadline' => ['required', 'string', 'max:32'],
            'status' => ['required', 'in:draft,aktif,ditutup,dibuka'],
            'admin' => ['nullable', 'string'],
        ]);

        $periodId = $id ?? $validated['id'] ?? SimariService::uid('p');
        $prev = Period::find($periodId);

        $period = Period::updateOrCreate(
            ['id' => $periodId],
            [
                'name' => $validated['name'],
                'year' => (int) $validated['year'],
                'type' => $validated['type'],
                'label' => $validated['label'],
                'open_date' => $validated['openDate'],
                'close_date' => $validated['closeDate'],
                'deadline' => $validated['deadline'],
                'status' => $validated['status'],
                'admin' => $validated['admin'] ?? $request->user()->name,
            ]
        );

        SimariService::log($request->user(), $prev ? 'Ubah Data' : 'Buat Data', "Periode {$period->name}", $prev?->status ?? '-', $period->status);
        if (!$prev && $period->status === 'aktif') {
            // Satu notifikasi per divisi agar status "dibaca" tidak saling memengaruhi.
            foreach (Organization::where('is_reporting_unit', true)->where('active', true)->pluck('id') as $orgId) {
                SimariService::notify('Periode baru dibuka', "{$period->name} telah dibuka.", '/unit/dashboard', ['role' => 'user', 'orgId' => $orgId], (int) $period->year);
            }
        }
        // Penutupan / pembukaan kembali triwulan memengaruhi pencatatan progres dan kejadian setiap divisi.
        $prevStatus = $prev?->status;
        if ($period->type === 'triwulan' && $period->status !== $prevStatus
            && (in_array($period->status, ['ditutup', 'dibuka'], true) || in_array($prevStatus, ['ditutup', 'dibuka'], true))) {
            $tw = SimariService::periodTriwulan($period);
            $name = "Triwulan {$tw} {$period->year}";
            // Menutup triwulan untuk semua divisi juga mengakhiri buka kunci yang pernah disetujui per divisi.
            if ($period->status === 'ditutup' || $prevStatus === 'dibuka') {
                UnlockRequest::where('year', $period->year)->where('triwulan', $tw)->where('status', UnlockRequest::APPROVED)
                    ->update(['status' => UnlockRequest::CLOSED, 'closed_at' => now()->toISOString()]);
            }
            [$title, $body] = match (true) {
                $period->status === 'ditutup' => ["{$name} ditutup", "Pencatatan progres pengendalian dan keterjadian risiko {$name} telah ditutup oleh Super Admin."],
                $period->status === 'dibuka' || $prevStatus === 'ditutup' => ["{$name} dibuka kembali", "Super Admin membuka kembali {$name}: catatan progres pengendalian dan keterjadian risiko triwulan ini dapat dicatat, diubah, atau dihapus."],
                default => ["{$name} mengikuti jadwal", "{$name} kembali mengikuti jadwalnya; bila tanggal akhirnya sudah lewat, catatannya tidak dapat diubah lagi."],
            };
            foreach (Organization::where('is_reporting_unit', true)->where('active', true)->pluck('id') as $orgId) {
                SimariService::notify($title, $body, '/unit/monitoring', ['role' => 'user', 'orgId' => $orgId], (int) $period->year);
            }
        }

        return response()->json(['period' => $period->toFrontendArray()], $prev ? 200 : 201);
    }

    /**
     * Membuka atau menutup satu tahun penuh lewat periode tahunannya. Membuka tahun baru sekaligus menyiapkan
     * keempat triwulannya; menutupnya mengunci seluruh data divisi pada tahun itu.
     */
    public function setYear(Request $request, int $year): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }
        $validated = $request->validate([
            'action' => ['required', 'in:buka,tutup'],
            'deadline' => ['nullable', 'date_format:Y-m-d'],
        ]);
        if ($year < 2020 || $year > 2100) {
            return response()->json(['message' => 'Tahun harus antara 2020 dan 2100.'], 422);
        }

        $admin = $request->user();
        $open = $validated['action'] === 'buka';
        $prev = SimariService::yearStatus($year);
        if ($prev === ($open ? 'aktif' : 'ditutup')) {
            return response()->json(['message' => "Periode {$year} sudah " . ($open ? 'dibuka.' : 'ditutup.')], 422);
        }
        if (!$open && $prev === null) {
            return response()->json(['message' => "Periode {$year} belum dibuka."], 422);
        }

        DB::transaction(function () use ($year, $open, $validated, $admin) {
            $periods = Period::where('year', $year)->lockForUpdate()->get();
            $annual = $periods->firstWhere('type', 'tahunan');
            $defaultDeadline = ($year + 1) . '-01-10';
            $attributes = ['status' => $open ? 'aktif' : 'ditutup', 'admin' => $admin->name]
                + (!empty($validated['deadline']) ? ['deadline' => $validated['deadline']] : []);
            $annual ? $annual->update($attributes) : Period::create($attributes + [
                'id' => "p-tahunan-{$year}",
                'name' => "Periode Manajemen Risiko {$year}",
                'year' => $year,
                'type' => 'tahunan',
                'label' => 'Tahunan',
                'open_date' => "{$year}-01-01",
                'close_date' => "{$year}-12-31",
                'deadline' => $defaultDeadline,
            ]);

            if (!$open) {
                UnlockRequest::where('year', $year)->where('status', UnlockRequest::APPROVED)
                    ->update(['status' => UnlockRequest::CLOSED, 'closed_at' => now()->toISOString()]);

                return;
            }
            $existing = $periods->where('type', 'triwulan')->map(fn (Period $p) => SimariService::periodTriwulan($p))->all();
            $deadlines = ['I' => "{$year}-04-10", 'II' => "{$year}-07-10", 'III' => "{$year}-10-10", 'IV' => $defaultDeadline];
            foreach (array_diff_key(SimariService::TRIWULAN_RANGE, array_flip($existing)) as $tw => [$start, $end]) {
                Period::create([
                    'id' => SimariService::uid('p'),
                    'name' => "Pelaporan Triwulan {$tw} {$year}",
                    'year' => $year,
                    'type' => 'triwulan',
                    'label' => "Triwulan {$tw}",
                    'open_date' => "{$year}-{$start}",
                    'close_date' => "{$year}-{$end}",
                    'deadline' => $deadlines[$tw],
                    'status' => 'aktif',
                    'admin' => $admin->name,
                ]);
            }
        });

        SimariService::log($admin, $open ? 'Buka Periode' : 'Tutup Periode', "Periode {$year}", $prev ?? 'belum dibuka', $open ? 'aktif' : 'ditutup');
        [$title, $body, $href] = $open
            ? ["Periode {$year} dibuka", "Konteks, risiko, dan data manajemen risiko {$year} sudah dapat diisi.", '/unit/konteks']
            : ["Periode {$year} ditutup", "Seluruh data manajemen risiko {$year} kini hanya dapat dibaca.", '/unit/dashboard'];
        foreach (Organization::where('is_reporting_unit', true)->where('active', true)->pluck('id') as $orgId) {
            SimariService::notify($title, $body, $href, ['role' => 'user', 'orgId' => $orgId], $year);
        }

        return response()->json(['periods' => Period::orderByDesc('year')->orderBy('id')->get()->map->toFrontendArray()->values()]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $period = Period::findOrFail($id);
        $name = $period->name;
        $prevStatus = $period->status;
        $period->delete();

        SimariService::log($request->user(), 'Hapus Data', "Periode {$name}", $prevStatus, 'dihapus');

        return response()->json(['ok' => true]);
    }
}
