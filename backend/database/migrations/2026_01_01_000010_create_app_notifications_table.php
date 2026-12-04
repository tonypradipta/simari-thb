<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('app_notifications', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('ts', 64);
            $table->string('title');
            $table->text('body');
            $table->string('href');
            $table->boolean('read')->default(false);
            $table->json('audience');
            $table->timestamps();

            $table->index('ts');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('app_notifications');
    }
};
