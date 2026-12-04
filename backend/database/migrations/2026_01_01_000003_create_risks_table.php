<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('risks', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('number', 64)->unique();
            $table->string('org_id', 64);
            $table->unsignedSmallInteger('year');
            $table->text('objective');
            $table->text('business_process');
            $table->string('category', 64);
            $table->text('event');
            $table->text('cause');
            $table->string('cause_type', 8)->default('C');
            $table->text('impact_desc');
            $table->text('stakeholders')->nullable();
            $table->boolean('fraud_indicator')->default(false);
            $table->string('owner');
            $table->string('status', 32)->default('draft');
            $table->json('controls');
            $table->json('inherent')->nullable();
            $table->json('residual')->nullable();
            $table->json('treated')->nullable();
            $table->json('evaluation')->nullable();
            $table->json('rca')->nullable();
            $table->json('occurrence');
            $table->string('created_at_iso', 64);
            $table->string('updated_at_iso', 64);
            $table->timestamps();

            $table->index(['org_id', 'year']);
            $table->foreign('org_id')->references('id')->on('organizations')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('risks');
    }
};
