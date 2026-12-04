<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attachments', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('name');
            $table->string('mime');
            $table->unsignedBigInteger('size');
            $table->text('description')->nullable();
            $table->string('uploaded_at', 64);
            $table->string('uploaded_by');
            $table->string('risk_id', 64);
            $table->string('rtp_id', 64)->default('');
            $table->string('org_id', 64);
            $table->string('disk_path')->nullable();
            $table->string('url')->nullable();
            $table->timestamps();

            $table->foreign('risk_id')->references('id')->on('risks')->cascadeOnDelete();
            $table->foreign('org_id')->references('id')->on('organizations')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attachments');
    }
};
