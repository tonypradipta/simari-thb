<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Hanya menyimpan kriteria yang sudah diubah/dikonfirmasi admin; selebihnya memakai bawaan di risk-engine.ts.
        Schema::create('master_criteria', function (Blueprint $table) {
            $table->string('key', 32)->primary();
            $table->json('value');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('master_criteria');
    }
};
