<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Batch lama dibiarkan kosong: triwulannya dahulu hanya dipilih di layar dan tidak pernah disimpan,
     * sehingga tidak boleh ditebak dari tanggal pembuatan.
     */
    public function up(): void
    {
        Schema::table('consolidation_batches', function (Blueprint $table) {
            $table->string('triwulan', 8)->nullable()->after('year');
            $table->json('snapshot')->nullable()->after('flag_reason');
            $table->index(['year', 'triwulan'], 'consolidation_batches_year_triwulan_index');
        });
    }

    public function down(): void
    {
        Schema::table('consolidation_batches', function (Blueprint $table) {
            $table->dropIndex('consolidation_batches_year_triwulan_index');
            $table->dropColumn(['triwulan', 'snapshot']);
        });
    }
};
