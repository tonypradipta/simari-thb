<?php

namespace Tests\Feature;

use App\Models\Risk;
use App\Models\UnitReport;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Hasil FGD dihitung ulang di server dari jawaban responden. Respondennya sintetis. */
class FgdAssessmentTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        UnitReport::where('org_id', 'bag-distribusi')->where('year', 2026)->update(['status' => 'Draft']);
        $this->actingAs(User::findOrFail('u-dst'), 'sanctum');
    }

    /** @param array<int, array{int, int}> $answers pasangan K dan D */
    private function save(array $answers, int $k, int $d, string $reason = '', string $method = 'fgd'): TestResponse
    {
        $respondents = array_map(fn ($a, $i) => ['name' => 'R' . ($i + 1), 'likelihood' => $a[0], 'impact' => $a[1]], $answers, array_keys($answers));

        return $this->send($k, $d, ['date' => '2026-12-13', 'respondents' => $respondents, 'notes' => '', 'tieResolution' => $reason], $method);
    }

    private function send(int $k, int $d, ?array $fgd, string $method = 'fgd'): TestResponse
    {
        return $this->putJson('/api/risks/r-1/assessment', ['stage' => 'inheren', 'likelihood' => $k, 'impact' => $d, 'date' => '2026-12-13',
            'method' => $method, 'fgd' => $fgd]);
    }

    public function test_single_mode_must_match(): void
    {
        $answers = [[3, 4], [3, 4], [2, 5]];
        $this->save($answers, 3, 4)->assertOk()->assertJsonPath('risk.inherent.score', 17)->assertJsonPath('risk.inherent.fgd.respondents.2.likelihood', 2);
        $this->save($answers, 5, 4)->assertStatus(422)->assertJsonPath('message', 'Nilai Kemungkinan tidak sesuai dengan modus jawaban responden (3).');
        $this->save($answers, 3, 5)->assertStatus(422);
    }

    public function test_tie_needs_a_candidate_and_a_reason(): void
    {
        $answers = [[2, 3], [4, 3]];
        $this->save($answers, 4, 3)->assertStatus(422)->assertJsonPath('message', 'Alasan penetapan skor wajib diisi karena modus lebih dari satu.');
        $this->save($answers, 3, 3, 'Nilai tengah')->assertStatus(422);
        $this->save($answers, 4, 3, 'Kehati-hatian')->assertOk()->assertJsonPath('risk.inherent.fgd.tieResolution', 'Kehati-hatian');
    }

    public function test_all_different_answers_are_all_candidates(): void
    {
        $this->save([[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]], 1, 5, 'Kesepakatan')->assertOk()->assertJsonPath('risk.inherent.score', 20);
    }

    public function test_incomplete_fgd_is_rejected(): void
    {
        $this->save([], 3, 3)->assertStatus(422);
        $this->save([[3, 6]], 3, 5)->assertStatus(422);
        $this->send(3, 3, null)->assertStatus(422);
        $this->send(3, 3, ['participants' => [['name' => 'R1', 'likelihood' => 3, 'impact' => 3]]])->assertStatus(422);
        $this->send(3, 3, ['date' => '2026-12-13', 'respondents' => [['name' => 'R1', 'likelihood' => 3]]])->assertStatus(422);
        $this->send(3, 3, ['date' => '2026-12-13', 'respondents' => [['name' => '', 'likelihood' => 3, 'impact' => 3]]])->assertStatus(422);
        $this->send(3, 3, ['respondents' => [['name' => 'R1', 'likelihood' => 3, 'impact' => 3]]])->assertStatus(422);
    }

    public function test_direct_assessment_is_unaffected_and_stores_no_fgd(): void
    {
        $this->save([[1, 1]], 4, 4, '', 'langsung')->assertOk()->assertJsonPath('risk.inherent.score', 19)->assertJsonMissingPath('risk.inherent.fgd');
        $this->send(4, 4, null, 'langsung')->assertOk();
    }

    public function test_old_fgd_format_is_still_readable(): void
    {
        $old = ['stage' => 'inheren', 'likelihood' => 5, 'impact' => 5, 'score' => 25, 'level' => 'Sangat Tinggi', 'date' => '2026-01-01',
            'method' => 'fgd', 'fgd' => ['participants' => [['name' => 'R1']]]];
        Risk::whereKey('r-1')->update(['inherent' => json_encode($old)]);
        $this->getJson('/api/risks/r-1')->assertOk()->assertJsonPath('risk.inherent.score', 25);
    }
}
