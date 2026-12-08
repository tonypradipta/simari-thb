<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('risk_contexts', function (Blueprint $table) {
            $table->text('coordinator_position')->nullable()->after('coordinator');
            $table->string('risk_appetite', 64)->nullable()->after('sop_refs');
            $table->json('strategic_items')->nullable()->after('risk_appetite');
            $table->json('business_process_items')->nullable()->after('strategic_items');
            $table->json('stakeholder_items')->nullable()->after('business_process_items');
        });
    }

    public function down(): void
    {
        Schema::table('risk_contexts', function (Blueprint $table) {
            $table->dropColumn([
                'coordinator_position',
                'risk_appetite',
                'strategic_items',
                'business_process_items',
                'stakeholder_items',
            ]);
        });
    }
};
