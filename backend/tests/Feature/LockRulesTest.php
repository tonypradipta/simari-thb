<?php

namespace Tests\Feature;

use App\Models\Period;
use App\Models\UnitReport;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class LockRulesTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->reopenQuarters();
        $this->actingAs(User::findOrFail('u-dst'), 'sanctum');
    }

    private function setStatus(string $status): void
    {
        UnitReport::updateOrCreate(
            ['org_id' => 'bag-distribusi', 'year' => 2026],
            ['id' => 'rep-bag-distribusi-2026', 'status' => $status],
        );
    }

    /** @return array{context: int, incident: int, monitoring: int} */
    private function tryEditing(): array
    {
        return [
            'context' => $this->putJson('/api/contexts', ['orgId' => 'bag-distribusi', 'year' => 2026, 'status' => 'draft'])->status(),
            'incident' => $this->postJson('/api/incidents', [
                'riskId' => 'r-1', 'incidentName' => 'Uji', 'probabilityScore' => 1, 'impactScore' => 1,
            ])->status(),
            'monitoring' => $this->postJson('/api/monitoring', [
                'rtpId' => 'rtp-1-1', 'reportDate' => '2026-08-01', 'actualResult' => 'Uji',
                'status' => 'Berjalan', 'effectiveness' => 'Efektif',
            ])->status(),
        ];
    }

    public function test_draft_is_open(): void
    {
        $this->setStatus('Draft');
        $this->assertSame(['context' => 200, 'incident' => 201, 'monitoring' => 201], $this->tryEditing());
    }

    public function test_everything_is_locked_during_review_or_when_locked_by_admin(): void
    {
        foreach (['Diajukan', 'Dalam Pemeriksaan', 'Diajukan Ulang', 'Dikunci'] as $status) {
            $this->setStatus($status);
            $this->assertSame(['context' => 403, 'incident' => 403, 'monitoring' => 403], $this->tryEditing(), $status);
        }
    }

    public function test_only_monitoring_is_open_after_approval(): void
    {
        $this->setStatus('Disetujui');
        $this->assertSame(['context' => 403, 'incident' => 201, 'monitoring' => 201], $this->tryEditing());
    }

    public function test_closed_period_locks_everything_for_users(): void
    {
        $this->setStatus('Draft');
        Period::where('year', 2026)->where('type', 'tahunan')->update(['status' => 'ditutup']);
        $this->assertSame(['context' => 403, 'incident' => 403, 'monitoring' => 403], $this->tryEditing());
        $this->postJson('/api/reports/submit', ['orgId' => 'bag-distribusi', 'year' => 2026])->assertStatus(422);
    }
}
