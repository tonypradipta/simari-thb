<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\MonitoringEntry;
use App\Models\Risk;
use App\Models\Rtp;
use App\Models\SystemSetting;
use App\Services\AttachmentStorage;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttachmentController extends Controller
{
    /** Bukti hanya berupa foto karena ditampilkan sebagai gambar pada konsolidasi laporan. */
    private const ALLOWED_MIMES = ['image/png', 'image/jpeg'];

    public function index(Request $request): JsonResponse
    {
        $scope = SimariService::scopeOrgIds($request->user());
        $list = Attachment::whereIn('org_id', $scope)->orderByDesc('uploaded_at')->get()->map->toFrontendArray()->values();

        return response()->json(['data' => $list]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $settings = SystemSetting::first();
        $maxMb = $settings?->max_upload_mb ?? 10;

        $validated = $request->validate([
            'riskId' => ['required', 'string', 'exists:risks,id'],
            'rtpId' => ['nullable', 'string'],
            'description' => ['nullable', 'string'],
            'file' => ['required', 'file', 'max:' . ($maxMb * 1024)],
        ]);

        $risk = Risk::findOrFail($validated['riskId']);
        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($risk->org_id, $scope, true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        if (!empty($validated['rtpId']) && !Rtp::where('id', $validated['rtpId'])->where('risk_id', $risk->id)->exists()) {
            return response()->json(['message' => 'RTP tidak sesuai dengan risiko yang dipilih.'], 422);
        }
        // Bukti monitoring RTP mengikuti kunci Monitoring, lampiran lain mengikuti kunci laporan.
        $locked = !empty($validated['rtpId'])
            ? SimariService::isMonitoringLocked($user, $risk->org_id, (int) $risk->year)
            : SimariService::isLocked($user, $risk->org_id, (int) $risk->year);
        if ($locked) {
            return response()->json(['message' => SimariService::lockMessage((int) $risk->year, 'Laporan periode ini sudah terkunci.')], 403);
        }

        $file = $request->file('file');
        $mime = $file->getMimeType() ?: $file->getClientMimeType();
        if (!in_array($mime, self::ALLOWED_MIMES, true)) {
            return response()->json(['message' => 'Bukti harus berupa foto (JPG atau PNG).'], 422);
        }

        $id = SimariService::uid('att');
        $path = AttachmentStorage::store($file);

        $attachment = Attachment::create([
            'id' => $id,
            'name' => $file->getClientOriginalName(),
            'mime' => $mime,
            'size' => $file->getSize(),
            'description' => ($validated['description'] ?? '') ?: 'Bukti pendukung',
            'uploaded_at' => now()->toISOString(),
            'uploaded_by' => $user->name,
            'risk_id' => $risk->id,
            'rtp_id' => $validated['rtpId'] ?? '',
            'org_id' => $risk->org_id,
            'disk_path' => $path,
            'url' => url("/api/attachments/{$id}/download"),
        ]);

        SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year, true);

        return response()->json(['attachment' => $attachment->toFrontendArray()], 201);
    }

    public function download(Request $request, string $id)
    {
        $attachment = Attachment::findOrFail($id);
        if (!in_array($attachment->org_id, SimariService::scopeOrgIds($request->user()), true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        $disk = AttachmentStorage::locate($attachment->disk_path);
        if (!$disk) {
            return response()->json(['message' => 'Berkas fisik tidak tersedia pada server.'], 404);
        }

        return $disk->download($attachment->disk_path, $attachment->name);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $attachment = Attachment::findOrFail($id);
        $risk = Risk::find($attachment->risk_id);

        $scope = SimariService::scopeOrgIds($user);
        if (!in_array($attachment->org_id, $scope, true)) {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        if ($risk && SimariService::isLocked($user, $risk->org_id, (int) $risk->year)) {
            return response()->json(['message' => SimariService::lockMessage((int) $risk->year, 'Laporan periode ini sudah terkunci.')], 403);
        }
        $monEntries = MonitoringEntry::all();
        // Bukti yang sudah menjadi bagian progres triwulan tertutup tidak dapat dihapus.
        foreach ($monEntries as $entry) {
            if ($risk && in_array($id, $entry->attachment_ids ?? [], true)) {
                $tw = SimariService::triwulanOfMonth((int) substr((string) $entry->report_date, 5, 2) ?: 1);
                if ($message = SimariService::triwulanClosedMessage($user, (int) $risk->year, $tw)) {
                    return response()->json(['message' => $message], 403);
                }
            }
        }

        foreach ($monEntries as $entry) {
            $ids = $entry->attachment_ids ?? [];
            if (in_array($id, $ids, true)) {
                $entry->attachment_ids = array_values(array_filter($ids, fn ($x) => $x !== $id));
                $entry->save();
            }
        }

        $name = $attachment->name;
        $attachment->delete();
        AttachmentStorage::delete([$attachment->disk_path]);
        if ($risk) {
            SimariService::markConsolidationsChanged($risk->org_id, (int) $risk->year, true);
        }
        SimariService::log($user, 'Hapus Dokumen', $name, $name, 'dihapus');

        return response()->json(['ok' => true]);
    }
}
