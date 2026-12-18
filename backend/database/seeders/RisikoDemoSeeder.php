<?php

namespace Database\Seeders;

use App\Models\Organization;
use App\Models\Risk;
use App\Models\Rtp;
use App\Models\User;
use App\Services\RiskEngine;
use App\Services\SimariService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Menambahkan 10 risiko contoh tahun 2026 untuk setiap user divisi, tanpa mengubah data yang sudah ada.
 * Aman dijalankan ulang. Divisi yang laporannya terkunci dilewati.
 *
 * php artisan db:seed --class=RisikoDemoSeeder
 */
class RisikoDemoSeeder extends Seeder
{
    private const YEAR = 2026;

    public function run(): void
    {
        $data = require __DIR__ . '/data/risiko-demo.php';

        foreach (User::where('role', 'user')->where('active', true)->orderBy('id')->get() as $user) {
            $rows = $data[$user->org_id] ?? null;
            if (!$rows) {
                $this->command?->warn("{$user->name}: belum ada data contoh untuk {$user->org_id}.");
                continue;
            }
            if (SimariService::isLocked($user, $user->org_id, self::YEAR)) {
                $this->command?->warn("{$user->name}: dilewati, laporan " . self::YEAR . ' terkunci.');
                continue;
            }

            $added = DB::transaction(fn () => $this->seedUnit($user, $rows));
            if ($added > 0) {
                SimariService::markConsolidationsChanged($user->org_id, self::YEAR);
            }
            $this->command?->info("{$user->name}: {$added} risiko ditambahkan.");
        }
    }

    private function seedUnit(User $user, array $rows): int
    {
        $code = Organization::findOrFail($user->org_id)->code;
        $existing = Risk::where('org_id', $user->org_id)->where('year', self::YEAR)->get();
        $sequence = $existing->map(fn (Risk $r) => preg_match('/-(\d+)$/', $r->number, $m) ? (int) $m[1] : 0)->max() ?? 0;
        $priority = $existing->max(fn (Risk $r) => $r->evaluation['priority'] ?? 0) ?? 0;
        $added = 0;

        foreach ($rows as $i => $row) {
            $id = sprintf('r-demo-%s-%02d', $user->org_id, $i + 1);
            if (Risk::whereKey($id)->exists()) {
                continue;
            }

            [$category, $process, $objective, $event, $cause, $causeType, $impact, $stakeholders, $control, $plan, $output, $scores] = $row;
            [$inhL, $inhI, $resL, $resI] = array_map('intval', str_split($scores));
            $category = "Risiko {$category}";
            $fraud = RiskEngine::isFraud($category, false);
            $residual = $this->assessment('residual', $resL, $resI, '2026-10-12');
            $rule = RiskEngine::appetiteRule($residual['level']);
            $treat = $rule['requiresTreatment'] || $fraud;
            $strategy = $resL >= $resI ? 'Mengurangi Kemungkinan' : 'Mengurangi Dampak';

            Risk::create([
                'id' => $id,
                'number' => sprintf('R-%s-%d-%03d', $code, self::YEAR, ++$sequence),
                'org_id' => $user->org_id,
                'year' => self::YEAR,
                'objective' => $objective,
                'business_process' => $process,
                'category' => $category,
                'event' => $event,
                'cause' => $cause,
                'cause_type' => $causeType,
                'impact_desc' => $impact,
                'stakeholders' => $stakeholders,
                'fraud_indicator' => $fraud,
                'fraud_scenario' => $fraud ? "{$event}, dengan memanfaatkan kelemahan: " . lcfirst($cause) . '.' : '',
                'owner' => $user->name,
                'status' => 'aktif',
                'controls' => [[
                    'id' => "c-{$id}",
                    'type' => str_starts_with($control, 'SOP') ? 'SOP' : 'Monitoring Operasional',
                    'target' => $inhL > $resL ? 'Kemungkinan' : 'Dampak',
                    'description' => $control,
                    'effectiveness' => $treat ? 'Kurang Efektif' : 'Efektif',
                ]],
                'inherent' => $this->assessment('inheren', $inhL, $inhI, '2026-10-08'),
                'residual' => $residual,
                'treated' => null,
                // Risiko Rendah non-fraud tidak masuk halaman Evaluasi Risiko.
                'evaluation' => $treat ? [
                    'appetite' => $rule['appetite'],
                    'tolerance' => '',
                    'priority' => ++$priority,
                    'decision' => 'Perlu Perlakuan',
                    'escalation' => $rule['requiresEscalation'] ? 'Eskalasi ke Manajemen Atas' : 'Dikelola Pemilik Risiko',
                    'reason' => "{$strategy}: {$plan}",
                    'responsible' => $user->name,
                    'notes' => '',
                    'date' => '2026-10-14',
                ] : null,
                'rca' => null,
                'occurrence' => Risk::NO_OCCURRENCE,
                'created_at_iso' => sprintf('2026-10-05T09:%02d:00.000000Z', $i),
                'updated_at_iso' => sprintf('2026-10-14T09:%02d:00.000000Z', $i),
            ]);

            if ($treat) {
                Rtp::create([
                    'id' => "rtp-{$id}",
                    'risk_id' => $id,
                    'strategy' => $strategy,
                    'description' => $plan,
                    'output_indicator' => $output,
                    'target' => 'Triwulan IV',
                    'pic' => $user->name,
                    'start_date' => '2026-10-01',
                    'end_date' => '2026-12-31',
                    'budget' => '',
                    'expected_level' => 'Rendah',
                    'approval_ref' => '',
                    'status' => 'Berjalan',
                ]);
            }
            $added++;
        }

        return $added;
    }

    private function assessment(string $stage, int $likelihood, int $impact, string $date): array
    {
        return ['stage' => $stage, 'likelihood' => $likelihood, 'impact' => $impact]
            + RiskEngine::assess($likelihood, $impact)
            + ['date' => $date, 'method' => 'langsung', 'policyVersion' => RiskEngine::POLICY_VERSION];
    }
}
