<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('organizations', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('code', 32)->unique();
            $table->string('name');
            $table->string('type', 32);
            $table->string('parent_id', 64)->nullable();
            $table->boolean('active')->default(true);
            $table->boolean('is_reporting_unit')->default(false);
            $table->timestamps();

            $table->index('parent_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('organizations');
    }
};
