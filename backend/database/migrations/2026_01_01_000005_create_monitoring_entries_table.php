<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('monitoring_entries', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('rtp_id', 64);
            $table->string('report_date', 32);
            $table->string('actual_date', 32)->default('');
            $table->text('actual_result');
            $table->string('status', 32);
            $table->text('obstacles')->nullable();
            $table->string('effectiveness', 32)->default('Belum Dinilai');
            $table->json('attachment_ids');
            $table->string('by');
            $table->timestamps();

            $table->foreign('rtp_id')->references('id')->on('rtps')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('monitoring_entries');
    }
};
