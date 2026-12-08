<?php

use App\Models\Rtp;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $months = [
            1 => 'Januari', 2 => 'Februari', 3 => 'Maret', 4 => 'April',
            5 => 'Mei', 6 => 'Juni', 7 => 'Juli', 8 => 'Agustus',
            9 => 'September', 10 => 'Oktober', 11 => 'November', 12 => 'Desember',
        ];

        Rtp::whereIn('target', ['100% kegiatan terlaksana', '1 dokumen', ''])->get()->each(function (Rtp $rtp) use ($months) {
            $sm = (int) substr((string) $rtp->start_date, 5, 2);
            $em = (int) substr((string) $rtp->end_date, 5, 2);
            if ($sm >= 1 && $sm <= 12) {
                $em = ($em >= $sm && $em <= 12) ? $em : $sm;
                $label = $sm === $em ? $months[$sm] : "{$months[$sm]} - {$months[$em]}";
                $rtp->update(['target' => $label]);
            }
        });
    }

    public function down(): void
    {
        // Data migration
    }
};
