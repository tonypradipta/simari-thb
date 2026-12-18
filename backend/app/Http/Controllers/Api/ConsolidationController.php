<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\ConsolidationBatch;
use App\Models\UnitReport;
use App\Services\AttachmentStorage;
use App\Services\ConsolidationDocument;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ConsolidationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if ($request->user()->role !== 'superadmin') {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        return response()->json(['data' => ConsolidationBatch::listed()]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->role !== 'superadmin') {
            return response()->json(['message' => 'Hanya Super Admin yang dapat melakukan konsolidasi.'], 403);
        }

        $validated = $request->validate([
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'triwulan' => ['required', 'in:I,II,III,IV'],
            'orgIds' => ['required', 'array', 'min:1'],
            'orgIds.*' => ['string', 'distinct', 'exists:organizations,id'],
            'unitTitle' => ['nullable', 'string', 'max:255'],
        ]);

        $year = (int) $validated['year'];
        $triwulan = $validated['triwulan'];
        $orgIds = array_values($validated['orgIds']);

        return DB::transaction(function () use ($user, $validated, $year, $triwulan, $orgIds) {
            // Kunci laporan tahun ini lebih dahulu supaya pembuatan bersamaan berjalan bergantian.
            $reports = UnitReport::where('year', $year)->lockForUpdate()->get()->whereIn('org_id', $orgIds);
            if ($reports->whereIn('status', self::READY)->count() !== count($orgIds)) {
                return response()->json(['message' => 'Hanya laporan yang sudah disetujui yang dapat dikonsolidasikan. Muat ulang halaman.'], 422);
            }

            $batches = ConsolidationBatch::where('year', $year)->get(['id', 'triwulan', 'org_ids', 'flagged']);
            $sameScope = fn (ConsolidationBatch $b) => $b->triwulan === $triwulan && !$b->flagged
                && !array_diff($b->org_ids, $orgIds) && !array_diff($orgIds, $b->org_ids);
            if ($duplicate = $batches->first($sameScope)) {
                return response()->json(['message' => "Triwulan {$triwulan} {$year} untuk divisi yang sama sudah ada pada batch {$duplicate->id}."], 422);
            }

            $document = ConsolidationDocument::build($year, $triwulan, $orgIds, $validated['unitTitle'] ?? null);
            $batch = ConsolidationBatch::create([
                'id' => self::nextId($year, $batches->pluck('id')),
                'year' => $year,
                'triwulan' => $triwulan,
                'org_ids' => $orgIds,
                'risk_count' => $document['riskCount'],
                'generated_at' => now()->toISOString(),
                'by' => $user->name,
                'flagged' => false,
                'snapshot' => $document,
            ]);

            // Laporan yang dikunci tetap dikunci; konsolidasinya tercatat pada batch.
            UnitReport::whereIn('id', $reports->pluck('id'))->where('status', 'Disetujui')->update(['status' => 'Dikonsolidasikan']);
            UnitReport::whereIn('id', $reports->pluck('id'))->update(['changed_after_reopen' => false]);

            SimariService::log($user, 'Konsolidasi', $batch->id, '-', "Triwulan {$triwulan}, " . count($orgIds) . " divisi, {$document['riskCount']} risiko");

            return response()->json([
                'batch' => $batch->toFrontendArray(),
                'reports' => self::reports($year),
            ], 201);
        });
    }

    /** Isi dokumen batch: arsip saat dibuat, atau susunan ulang dari data terkini untuk batch lama tanpa arsip. */
    public function document(Request $request, string $id): JsonResponse
    {
        if ($request->user()->role !== 'superadmin') {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        $batch = ConsolidationBatch::findOrFail($id);
        $document = self::documentOf($batch);
        foreach ($document['groups'] as &$group) {
            $group['docs'] = array_map(fn ($d) => Arr::except($d, 'path'), $group['docs']);
        }

        return response()->json(['document' => ['batchId' => $batch->id, 'archived' => $batch->snapshot !== null] + $document]);
    }

    /** Foto yang tercantum pada dokumen batch, termasuk yang lampirannya sudah dihapus dari data aktif. */
    public function photo(Request $request, string $id, string $attachmentId)
    {
        if ($request->user()->role !== 'superadmin') {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }
        $photo = collect(self::documentOf(ConsolidationBatch::findOrFail($id))['groups'])
            ->flatMap(fn ($g) => $g['docs'])->firstWhere('attachmentId', $attachmentId);
        $disk = AttachmentStorage::locate($photo['path'] ?? null);

        return $disk
            ? $disk->download($photo['path'], $photo['name'])
            : response()->json(['message' => 'Berkas foto tidak tersedia.'], 404);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if ($user->role !== 'superadmin') {
            return response()->json(['message' => 'Hanya Super Admin yang dapat menghapus batch konsolidasi.'], 403);
        }

        [$year, $paths] = DB::transaction(function () use ($user, $id) {
            $year = (int) ConsolidationBatch::findOrFail($id)->year;
            $reports = UnitReport::where('year', $year)->lockForUpdate()->get();
            $batch = ConsolidationBatch::findOrFail($id);
            $orgIds = $batch->org_ids ?? [];
            $paths = ConsolidationDocument::paths($batch->snapshot ?? []);
            $batch->delete();

            $stillCovered = ConsolidationBatch::where('year', $year)->get(['org_ids'])->flatMap(fn ($b) => $b->org_ids ?? []);
            $released = $reports->where('status', 'Dikonsolidasikan')->whereIn('org_id', array_diff($orgIds, $stillCovered->all()));
            foreach ($released as $report) {
                // Versi lama mengubah Dikunci menjadi Dikonsolidasikan; pulihkan dari riwayat laporan.
                $wasLocked = (collect($report->history)->last()['action'] ?? null) === 'Kunci Laporan';
                $report->update(['status' => $wasLocked ? 'Dikunci' : 'Disetujui']);
            }
            SimariService::log($user, 'Hapus Konsolidasi', $id, count($orgIds) . ' divisi', $released->count() . ' laporan dikembalikan ke status sebelum konsolidasi');

            return [$year, $paths];
        });

        // Foto arsip yang lampirannya sudah dihapus tidak lagi dirujuk oleh apa pun.
        AttachmentStorage::delete(array_diff($paths, Attachment::whereIn('disk_path', $paths)->pluck('disk_path')->all()));

        return response()->json(['ok' => true, 'reports' => self::reports($year)]);
    }

    private const READY = ['Disetujui', 'Dikunci', 'Dikonsolidasikan'];

    private static function documentOf(ConsolidationBatch $batch): array
    {
        return $batch->snapshot ?? ConsolidationDocument::build((int) $batch->year, $batch->triwulan, $batch->org_ids ?? []);
    }

    private static function nextId(int $year, Collection $existingIds): string
    {
        $last = $existingIds->map(fn ($id) => preg_match('/-(\d+)$/', (string) $id, $m) ? (int) $m[1] : 0)->max() ?? 0;

        return "KONS-{$year}-" . str_pad((string) ($last + 1), 3, '0', STR_PAD_LEFT);
    }

    private static function reports(int $year): Collection
    {
        return UnitReport::where('year', $year)->get()->map->toFrontendArray()->values();
    }
}
