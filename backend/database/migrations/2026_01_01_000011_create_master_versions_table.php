<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('master_versions', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('key', 64);
            $table->string('name');
            $table->string('version', 32);
            $table->string('effective_date', 32);
            $table->string('status', 32)->default('Draft');
            $table->text('description')->nullable();
            $table->string('editor');
            $table->timestamps();

            $table->index(['key', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('master_versions');
    }
};
