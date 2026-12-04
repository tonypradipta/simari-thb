<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('risk_contexts', function (Blueprint $table) {
            $table->id();
            $table->string('org_id', 64);
            $table->unsignedSmallInteger('year');
            $table->string('owner')->default('');
            $table->string('owner_position')->default('');
            $table->string('coordinator')->default('');
            $table->text('scope')->nullable();
            $table->text('strategic_objective')->nullable();
            $table->text('program')->nullable();
            $table->text('business_process')->nullable();
            $table->text('kpi')->nullable();
            $table->text('internal_factors')->nullable();
            $table->text('external_factors')->nullable();
            $table->text('stakeholders')->nullable();
            $table->text('regulations')->nullable();
            $table->text('policies')->nullable();
            $table->text('sop_refs')->nullable();
            $table->string('status', 32)->default('draft');
            $table->string('updated_at_iso', 64)->nullable();
            $table->timestamps();

            $table->unique(['org_id', 'year']);
            $table->foreign('org_id')->references('id')->on('organizations')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('risk_contexts');
    }
};
