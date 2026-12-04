<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('consolidation_batches', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->unsignedSmallInteger('year');
            $table->json('org_ids');
            $table->unsignedInteger('risk_count')->default(0);
            $table->string('generated_at', 64);
            $table->string('by');
            $table->boolean('flagged')->default(false);
            $table->text('flag_reason')->nullable();
            $table->timestamps();

            $table->index('year');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('consolidation_batches');
    }
};
