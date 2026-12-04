<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_logs', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('ts', 64);
            $table->string('user_name');
            $table->string('role', 32);
            $table->string('action', 64);
            $table->string('record');
            $table->text('prev')->nullable();
            $table->text('next')->nullable();
            $table->text('reason')->nullable();
            $table->timestamps();

            $table->index('ts');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
    }
};
