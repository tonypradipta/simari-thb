<?php

namespace Tests\Feature;

use App\Models\Risk;
use App\Models\RiskIncident;
use App\Models\Rtp;
use App\Models\UnitReport;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class IncidentNihilTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->reopenQuarters();
        UnitReport::updateOrCreate(
            ['org_id' => 'bag-distribusi', 'year' => 2026],
            ['id' => 'rep-bag-distribusi-2026', 'status' => 'Draft'],
        );
        RiskIncident::where('year', 2026)->delete();
        $this->actingAs(User::findOrFail('u-dst'), 'sanctum');
    }

    private function event(array $extra = [])
    {
        return $this->postJson('/api/incidents', $extra + [
            'riskId' => 'r-1', 'incidentName' => 'Uji', 'incidentDate' => '2026-07-01',
            'probabilityScore' => 1, 'impactScore' => 1,
        ]);
    }

    private function records(string $riskId, string $triwulan): array
    {
        return RiskIncident::where('risk_id', $riskId)->where('triwulan', $triwulan)->pluck('is_nihil')->all();
    }

    public function test_quarter_follows_the_event_date(): void
    {
        $this->event(['incidentDate' => '2026-06-30', 'triwulan' => 'IV'])->assertCreated()->assertJsonPath('incident.triwulan', 'II');
        $this->event(['incidentDate' => '2026-07-01', 'triwulan' => 'IV'])->assertCreated()->assertJsonPath('incident.triwulan', 'III');
    }

    public function test_bulk_nihil_only_fills_risks_without_a_record(): void
    {
        $this->event()->assertCreated();
        $this->postJson('/api/incidents/nihil', ['year' => 2026, 'triwulan' => 'III'])->assertSuccessful();

        $this->assertSame([false], $this->records('r-1', 'III'));
        $active = Risk::where('org_id', 'bag-distribusi')->where('year', 2026)->where('status', '!=', 'arsip')->pluck('id');
        foreach ($active->diff(['r-1']) as $riskId) {
            $this->assertSame([true], $this->records($riskId, 'III'), $riskId);
        }
        $this->assertSame([], $this->records('r-1', 'II'));
    }

    public function test_nihil_and_event_never_share_a_quarter(): void
    {
        $this->postJson('/api/incidents', ['riskId' => 'r-1', 'isNihil' => true, 'triwulan' => 'III'])->assertCreated();
        $this->event()->assertCreated();
        $this->assertSame([false], $this->records('r-1', 'III'));

        $this->postJson('/api/incidents', ['riskId' => 'r-1', 'isNihil' => true, 'triwulan' => 'III'])->assertStatus(422);
    }

    public function test_quarter_that_has_not_started_is_rejected(): void
    {
        $this->travelTo('2026-08-15');
        $this->postJson('/api/incidents/nihil', ['year' => 2026, 'triwulan' => 'IV'])->assertStatus(422);
        $this->assertSame([], $this->records('r-1', 'IV'));
    }

    public function test_record_of_another_unit_cannot_be_overwritten(): void
    {
        $risk = Risk::where('org_id', '!=', 'bag-distribusi')->firstOrFail();
        RiskIncident::create([
            'id' => 'inc-unit-lain', 'risk_id' => $risk->id, 'org_id' => $risk->org_id, 'year' => 2026, 'triwulan' => 'III',
            'incident_name' => 'Asli', 'is_nihil' => false, 'incident_date' => '2026-07-02', 'location' => '', 'probability_score' => 1,
            'probability_note' => '', 'impact_score' => 1, 'trigger' => '', 'by' => 'Uji',
        ]);

        $this->event(['id' => 'inc-unit-lain'])->assertForbidden();
        $this->assertSame('Asli', RiskIncident::find('inc-unit-lain')->incident_name);
    }

    public function test_rtp_of_another_risk_cannot_be_taken_over(): void
    {
        $other = Rtp::where('risk_id', '!=', 'r-1')->firstOrFail();
        $this->postJson('/api/rtps', [
            'id' => $other->id, 'riskId' => 'r-1', 'strategy' => 'Mengurangi Risiko', 'description' => 'Uji', 'outputIndicator' => 'Uji',
            'pic' => 'Uji', 'startDate' => '2026-01-01', 'endDate' => '2026-03-31', 'expectedLevel' => 'Rendah', 'status' => 'Berjalan',
        ])->assertForbidden();
        $this->assertSame($other->risk_id, $other->fresh()->risk_id);
    }
}
