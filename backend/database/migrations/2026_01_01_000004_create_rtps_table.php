<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rtps', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('risk_id', 64);
            $table->string('strategy', 64);
            $table->text('description');
            $table->text('output_indicator');
            $table->string('target')->default('');
            $table->string('pic');
            $table->string('start_date', 32);
            $table->string('end_date', 32);
            $table->string('budget')->default('');
            $table->string('expected_level', 32);
            $table->string('approval_ref')->default('');
            $table->string('status', 32)->default('Belum Dimulai');
            $table->timestamps();

            $table->foreign('risk_id')->references('id')->on('risks')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rtps');
    }
};
