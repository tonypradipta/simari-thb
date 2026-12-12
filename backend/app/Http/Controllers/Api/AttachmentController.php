<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\MonitoringEntry;
use App\Models\Risk;
use App\Models\SystemSetting;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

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
        // Bukti monitoring RTP mengikuti kunci Monitoring, lampiran lain mengikuti kunci laporan.
        $locked = !empty($validated['rtpId'])
            ? SimariService::isMonitoringLocked($user, $risk->org_id, (int) $risk->year)
            : SimariService::isLocked($user, $risk->org_id, (int) $risk->year);
        if ($locked) {
            return response()->json(['message' => 'Laporan periode ini sudah terkunci.'], 403);
        }

        $file = $request->file('file');
        $mime = $file->getMimeType() ?: $file->getClientMimeType();
        if (!in_array($mime, self::ALLOWED_MIMES, true)) {
            return response()->json(['message' => 'Bukti harus berupa foto (JPG atau PNG).'], 422);
        }

        $id = SimariService::uid('att');
        $path = $file->store('attachments', 'public');

        $attachment = Attachment::create([
            'id' => $id,
            'name' => $file->getClientOriginalName(),
            'mime' => $mime,
            'size' => $file->getSize(),
            'description' => $validated['description'] ?: 'Bukti pendukung',
            'uploaded_at' => now()->toISOString(),
            'uploaded_by' => $user->name,
            'risk_id' => $risk->id,
            'rtp_id' => $validated['rtpId'] ?? '',
            'org_id' => $risk->org_id,
            'disk_path' => $path,
            'url' => url("/api/attachments/{$id}/download"),
        ]);

        SimariService::log($user, 'Unggah Dokumen', $attachment->name, '-', $attachment->description ?? '');

        return response()->json(['attachment' => $attachment->toFrontendArray()], 201);
    }

    public function download(string $id)
    {
        $attachment = Attachment::findOrFail($id);
        if (!$attachment->disk_path || !Storage::disk('public')->exists($attachment->disk_path)) {
            return response()->json(['message' => 'Berkas fisik tidak tersedia pada server.'], 404);
        }

        return Storage::disk('public')->download($attachment->disk_path, $attachment->name);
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
            return response()->json(['message' => 'Laporan periode ini sudah terkunci.'], 403);
        }

        if ($attachment->disk_path && Storage::disk('public')->exists($attachment->disk_path)) {
            Storage::disk('public')->delete($attachment->disk_path);
        }

        $monEntries = MonitoringEntry::all();
        foreach ($monEntries as $entry) {
            $ids = $entry->attachment_ids ?? [];
            if (in_array($id, $ids, true)) {
                $entry->attachment_ids = array_values(array_filter($ids, fn ($x) => $x !== $id));
                $entry->save();
            }
        }

        $name = $attachment->name;
        $attachment->delete();
        SimariService::log($user, 'Hapus Dokumen', $name, $name, 'dihapus');

        return response()->json(['ok' => true]);
    }
}
