<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('system_settings', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('fgd_respondents')->default(6);
            $table->boolean('treated_assessment_enabled')->default(false);
            $table->boolean('autosave_draft')->default(true);
            $table->unsignedInteger('max_upload_mb')->default(10);
            $table->boolean('spi_approval_required')->default(false);
            $table->boolean('director_approval_required')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('system_settings');
    }
};
