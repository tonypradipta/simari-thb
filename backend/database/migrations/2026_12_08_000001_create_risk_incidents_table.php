<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('risk_incidents', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('risk_id', 64)->index();
            $table->string('org_id', 64)->index();
            $table->unsignedSmallInteger('year')->index();
            $table->string('triwulan', 8)->default('I');
            $table->text('incident_name');
            $table->boolean('is_nihil')->default(false);
            $table->string('incident_date', 32)->nullable();
            $table->text('location')->nullable();
            $table->unsignedTinyInteger('probability_score')->default(1);
            $table->string('probability_note', 128)->nullable();
            $table->unsignedTinyInteger('impact_score')->default(1);
            $table->text('trigger')->nullable();
            $table->string('by');
            $table->timestamps();

            $table->foreign('risk_id')->references('id')->on('risks')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('risk_incidents');
    }
};
