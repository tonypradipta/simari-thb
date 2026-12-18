<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RequiresAdmin;
use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\Period;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
            'closeDate' => ['required', 'string', 'max:32'],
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
                SimariService::notify('Periode baru dibuka', "{$period->name} telah dibuka.", '/unit/dashboard', ['role' => 'user', 'orgId' => $orgId]);
            }
        }
        // Penutupan / pembukaan kembali triwulan memengaruhi pencatatan progres dan kejadian setiap divisi.
        $prevStatus = $prev?->status;
        if ($period->type === 'triwulan' && $period->status !== $prevStatus
            && (in_array($period->status, ['ditutup', 'dibuka'], true) || in_array($prevStatus, ['ditutup', 'dibuka'], true))) {
            $tw = SimariService::periodTriwulan($period);
            $name = "Triwulan {$tw} {$period->year}";
            [$title, $body] = match (true) {
                $period->status === 'ditutup' => ["{$name} ditutup", "Pencatatan progres pengendalian dan keterjadian risiko {$name} telah ditutup oleh Super Admin."],
                $period->status === 'dibuka' || $prevStatus === 'ditutup' => ["{$name} dibuka kembali", "Super Admin membuka kembali {$name}: catatan progres pengendalian dan keterjadian risiko triwulan ini dapat dicatat, diubah, atau dihapus."],
                default => ["{$name} mengikuti jadwal", "{$name} kembali mengikuti jadwalnya; bila tanggal akhirnya sudah lewat, catatannya tidak dapat diubah lagi."],
            };
            foreach (Organization::where('is_reporting_unit', true)->where('active', true)->pluck('id') as $orgId) {
                SimariService::notify($title, $body, '/unit/monitoring', ['role' => 'user', 'orgId' => $orgId]);
            }
        }

        return response()->json(['period' => $period->toFrontendArray()], $prev ? 200 : 201);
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
