<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('periods', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('name');
            $table->unsignedSmallInteger('year');
            $table->string('type', 32);
            $table->string('label', 64);
            $table->string('open_date', 32);
            $table->string('close_date', 32);
            $table->string('deadline', 32);
            $table->string('status', 32)->default('draft');
            $table->string('admin');
            $table->timestamps();

            $table->index(['year', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('periods');
    }
};
