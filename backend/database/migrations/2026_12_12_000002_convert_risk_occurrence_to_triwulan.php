<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Jumlah kejadian per semester diganti per triwulan, dihitung ulang dari catatan Keterjadian Risiko. */
return new class extends Migration
{
    private const TRIWULAN = ['I', 'II', 'III', 'IV'];

    public function up(): void
    {
        $this->rewrite(fn (array $counts) => ['triwulan' => $counts]);
    }

    public function down(): void
    {
        $this->rewrite(fn (array $counts) => ['semester1' => $counts[0] + $counts[1], 'semester2' => $counts[2] + $counts[3]]);
    }

    private function rewrite(callable $shape): void
    {
        $incidents = DB::table('risk_incidents')->where('is_nihil', false)->get(['risk_id', 'triwulan'])->groupBy('risk_id');
        foreach (DB::table('risks')->pluck('id') as $id) {
            $perTriwulan = $incidents->get($id, collect())->countBy('triwulan');
            $counts = array_map(fn ($tw) => (int) $perTriwulan->get($tw, 0), self::TRIWULAN);
            DB::table('risks')->where('id', $id)->update(['occurrence' => json_encode($shape($counts))]);
        }
    }
};
