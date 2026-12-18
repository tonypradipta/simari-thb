<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Tahun yang dahulu hanya punya periode triwulan diberi periode tahunan, karena buka/tutup tahun dan batas
 * pengajuan laporan kini diatur lewat periode tahunan. Status tahunnya tidak berubah.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('periods')->get()->groupBy('year') as $year => $periods) {
            $open = $periods->whereIn('status', ['aktif', 'dibuka'])->isNotEmpty();
            $closed = $periods->every(fn ($p) => $p->status === 'ditutup');
            if ($periods->contains('type', 'tahunan') || (!$open && !$closed)) {
                continue;
            }
            DB::table('periods')->insert([
                'id' => "p-tahunan-{$year}",
                'name' => "Periode Manajemen Risiko {$year}",
                'year' => $year,
                'type' => 'tahunan',
                'label' => 'Tahunan',
                'open_date' => "{$year}-01-01",
                'close_date' => "{$year}-12-31",
                'deadline' => $periods->max('deadline') ?: ($year + 1) . '-01-10',
                'status' => $open ? 'aktif' : 'ditutup',
                'admin' => $periods->last()->admin,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    /** Periode tahunan tidak dihapus: sesudah migrasi, barisnya tidak dapat dibedakan dari yang dibuat Super Admin. */
    public function down(): void
    {
    }
};
