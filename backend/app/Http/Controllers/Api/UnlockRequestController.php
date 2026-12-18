<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RequiresAdmin;
use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\UnlockRequest;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Pengajuan buka kunci triwulan oleh divisi dan verifikasinya oleh Super Admin. */
class UnlockRequestController extends Controller
{
    use RequiresAdmin;

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'triwulan' => ['required', 'in:I,II,III,IV'],
            'reason' => ['required', 'string', 'max:1000'],
        ]);
        $year = (int) $validated['year'];
        $triwulan = $validated['triwulan'];
        $name = "Triwulan {$triwulan} {$year}";

        if (SimariService::isMonitoringLocked($user, $user->org_id, $year)) {
            return response()->json(['message' => SimariService::lockMessage($year, 'Buka kunci triwulan belum dapat diajukan: laporan sedang diperiksa, dikunci, atau periode sudah ditutup.')], 422);
        }
        if (!SimariService::triwulanClosedMessage($user, $year, $triwulan)) {
            return response()->json(['message' => "{$name} tidak terkunci, jadi tidak perlu diajukan."], 422);
        }

        // Baris divisi dikunci agar klik ganda tidak membuat dua pengajuan.
        $item = DB::transaction(function () use ($user, $year, $triwulan, $validated) {
            $org = Organization::whereKey($user->org_id)->lockForUpdate()->firstOrFail();
            $pending = UnlockRequest::where('org_id', $org->id)->where('year', $year)
                ->where('triwulan', $triwulan)->where('status', UnlockRequest::PENDING)->exists();

            return $pending ? null : UnlockRequest::create([
                'id' => SimariService::uid('unl'),
                'org_id' => $org->id,
                'year' => $year,
                'triwulan' => $triwulan,
                'reason' => trim($validated['reason']),
                'status' => UnlockRequest::PENDING,
                'requested_by' => $user->name,
                'requested_at' => now()->toISOString(),
            ]);
        });
        if (!$item) {
            return response()->json(['message' => "Pengajuan buka kunci {$name} masih menunggu verifikasi Super Admin."], 422);
        }

        $orgName = Organization::find($item->org_id)?->name ?? $item->org_id;
        SimariService::log($user, 'Ajukan Buka Kunci', "{$name} – {$orgName}", '-', $item->status, $item->reason);
        SimariService::notify('Pengajuan buka kunci triwulan', "{$orgName} mengajukan buka kunci {$name}: {$item->reason}", '/admin/periode', ['role' => 'superadmin'], $year);

        return response()->json(['request' => $item->toFrontendArray()], 201);
    }

    /** Super Admin menyetujui, menolak, atau menutup kembali akses yang pernah disetujui. */
    public function decide(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }
        $validated = $request->validate([
            'action' => ['required', 'in:setujui,tolak,tutup'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);
        $action = $validated['action'];
        $note = trim((string) ($validated['note'] ?? ''));
        if ($action === 'tolak' && $note === '') {
            return response()->json(['message' => 'Alasan penolakan wajib diisi.'], 422);
        }

        $admin = $request->user();
        $result = DB::transaction(function () use ($id, $action, $note, $admin) {
            $item = UnlockRequest::whereKey($id)->lockForUpdate()->firstOrFail();
            $from = $action === 'tutup' ? UnlockRequest::APPROVED : UnlockRequest::PENDING;
            if ($item->status !== $from) {
                return "Pengajuan ini sudah berstatus {$item->status}. Muat ulang halaman.";
            }
            if ($action === 'setujui' && SimariService::yearStatus((int) $item->year) !== 'aktif') {
                return "Periode {$item->year} tidak sedang dibuka. Buka periodenya terlebih dahulu.";
            }
            $now = now()->toISOString();
            $item->update($action === 'tutup'
                ? ['status' => UnlockRequest::CLOSED, 'closed_at' => $now]
                : [
                    'status' => $action === 'setujui' ? UnlockRequest::APPROVED : UnlockRequest::REJECTED,
                    'decided_by' => $admin->name,
                    'decided_at' => $now,
                    'decision_note' => $note,
                ]);

            return $item;
        });
        if (is_string($result)) {
            return response()->json(['message' => $result], 422);
        }

        $name = "Triwulan {$result->triwulan} {$result->year}";
        $orgName = Organization::find($result->org_id)?->name ?? $result->org_id;
        $suffix = $note !== '' ? " Catatan: {$note}" : '';
        [$label, $title, $body] = match ($action) {
            'setujui' => ['Setujui Buka Kunci', "Buka kunci {$name} disetujui", "Catatan progres pengendalian dan keterjadian risiko {$name} dapat diubah sampai ditutup kembali oleh Super Admin.{$suffix}"],
            'tolak' => ['Tolak Buka Kunci', "Buka kunci {$name} ditolak", "Alasan: {$note}"],
            'tutup' => ['Tutup Buka Kunci', "{$name} ditutup kembali", "Akses perubahan {$name} untuk divisi Anda telah diakhiri oleh Super Admin."],
        };
        $prev = $action === 'tutup' ? UnlockRequest::APPROVED : UnlockRequest::PENDING;
        SimariService::log($admin, $label, "{$name} – {$orgName}", $prev, $result->status, $note);
        SimariService::notify($title, $body, '/unit/monitoring', ['role' => 'user', 'orgId' => $result->org_id], (int) $result->year);

        return response()->json(['request' => $result->toFrontendArray()]);
    }
}
