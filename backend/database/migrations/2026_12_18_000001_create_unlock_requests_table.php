<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('unlock_requests', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('org_id', 64);
            $table->unsignedSmallInteger('year');
            $table->string('triwulan', 8);
            $table->text('reason');
            $table->string('status', 16)->default('menunggu');
            $table->string('requested_by');
            $table->string('requested_at', 64);
            $table->string('decided_by')->default('');
            $table->string('decided_at', 64)->default('');
            $table->text('decision_note')->nullable();
            $table->string('closed_at', 64)->default('');
            $table->timestamps();

            $table->index(['org_id', 'year', 'triwulan', 'status']);
            $table->foreign('org_id')->references('id')->on('organizations')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('unlock_requests');
    }
};
