<?php

namespace App\Console\Commands;

use App\Models\Attachment;
use App\Services\AttachmentStorage;
use App\Services\ConsolidationDocument;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

class SecureAttachments extends Command
{
    protected $signature = 'simari:amankan-lampiran {--hapus-publik : Hapus salinan publik setelah salinan privatnya terbukti identik}';

    protected $description = 'Salin berkas lampiran lama dari penyimpanan publik ke penyimpanan privat';

    public function handle(): int
    {
        $private = Storage::disk(AttachmentStorage::DISK);
        $public = Storage::disk(AttachmentStorage::LEGACY_DISK);
        $count = ['disalin' => 0, 'sudah privat' => 0, 'berkas tidak ditemukan' => 0, 'gagal verifikasi' => 0, 'salinan publik dihapus' => 0];

        $paths = Attachment::whereNotNull('disk_path')->pluck('disk_path')
            ->merge(ConsolidationDocument::archivedPaths())->filter()->unique();
        foreach ($paths as $path) {
            if (!$public->exists($path)) {
                $count[$private->exists($path) ? 'sudah privat' : 'berkas tidak ditemukan']++;
                continue;
            }
            $isNew = !$private->exists($path);
            if ($isNew) {
                $private->put($path, $public->get($path));
            }
            if (!$private->exists($path) || !hash_equals(hash('sha256', $public->get($path)), hash('sha256', $private->get($path)))) {
                $count['gagal verifikasi']++;
                continue;
            }
            $count[$isNew ? 'disalin' : 'sudah privat']++;
            if ($this->option('hapus-publik') && $public->delete($path)) {
                $count['salinan publik dihapus']++;
            }
        }

        $this->table(['Hasil', 'Jumlah'], collect($count)->map(fn ($n, $label) => [$label, $n])->values()->all());

        return $count['gagal verifikasi'] > 0 ? self::FAILURE : self::SUCCESS;
    }
}
