<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('unit_reports', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('org_id', 64);
            $table->unsignedSmallInteger('year');
            $table->string('status', 32)->default('Draft');
            $table->string('submitted_at', 64)->nullable();
            $table->json('checklist');
            $table->text('reviewer_notes')->nullable();
            $table->text('revision_comments')->nullable();
            $table->json('history');
            $table->boolean('changed_after_reopen')->default(false);
            $table->timestamps();

            $table->unique(['org_id', 'year']);
            $table->foreign('org_id')->references('id')->on('organizations')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('unit_reports');
    }
};
