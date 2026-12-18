<?php

namespace App\Services;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/**
 * Berkas bukti disimpan pada disk privat. Berkas lama yang masih di disk publik tetap dapat dibaca sampai
 * dipindahkan dengan `php artisan simari:amankan-lampiran`.
 */
class AttachmentStorage
{
    public const DISK = 'local';

    public const LEGACY_DISK = 'public';

    public static function store(UploadedFile $file): string
    {
        return $file->store('attachments', self::DISK);
    }

    /** Disk tempat berkas berada; null bila berkasnya tidak ada. */
    public static function locate(?string $path): ?Filesystem
    {
        foreach ($path ? [self::DISK, self::LEGACY_DISK] : [] as $disk) {
            if (Storage::disk($disk)->exists($path)) {
                return Storage::disk($disk);
            }
        }

        return null;
    }

    /** Hapus berkas, kecuali yang masih dirujuk arsip konsolidasi. */
    public static function delete(array $paths): void
    {
        $paths = array_values(array_diff(array_filter($paths), ConsolidationDocument::archivedPaths()));
        Storage::disk(self::DISK)->delete($paths);
        Storage::disk(self::LEGACY_DISK)->delete($paths);
    }
}
