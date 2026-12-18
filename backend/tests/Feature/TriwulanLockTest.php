<?php

namespace Tests\Feature;

use App\Models\Period;
use App\Models\RiskIncident;
use App\Models\Rtp;
use App\Models\UnitReport;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

/** Triwulan yang sudah berakhir atau ditutup Super Admin tidak dapat dicatat lagi oleh divisi. */
class TriwulanLockTest extends TestCase
{
    use DatabaseTransactions;

    private Rtp $rtp;

    protected function setUp(): void
    {
        parent::setUp();
        UnitReport::updateOrCreate(
            ['org_id' => 'bag-distribusi', 'year' => 2026],
            ['id' => 'rep-bag-distribusi-2026', 'status' => 'Draft'],
        );
        RiskIncident::where('year', 2026)->delete();
        Period::where('year', 2026)->where('type', 'triwulan')->update(['status' => 'aktif']);
        $this->rtp = Rtp::where('risk_id', 'r-1')->firstOrFail();
        $this->travelTo('2026-05-10');
        $this->actingAs(User::findOrFail('u-dst'), 'sanctum');
    }

    /** Progres dicatat per triwulan tanggal laporannya; RTP-nya sama sepanjang tahun. */
    private function progress(string $reportDate)
    {
        return $this->postJson('/api/monitoring', [
            'rtpId' => $this->rtp->id, 'reportDate' => $reportDate, 'actualResult' => 'Uji',
            'status' => 'Berjalan', 'effectiveness' => 'Efektif',
        ]);
    }

    private function incident(string $date)
    {
        return $this->postJson('/api/incidents', [
            'riskId' => 'r-1', 'incidentName' => 'Uji', 'incidentDate' => $date,
            'probabilityScore' => 1, 'impactScore' => 1,
        ]);
    }

    private function setQuarterStatus(string $label, string $status): void
    {
        Period::where('year', 2026)->where('type', 'triwulan')->where('label', $label)->update(['status' => $status]);
    }

    public function test_ended_quarter_is_closed_and_current_quarter_is_open(): void
    {
        $this->progress('2026-02-10')->assertForbidden();
        $this->progress('2026-05-10')->assertCreated();
        $this->progress('2025-05-10')->assertStatus(422);

        $this->incident('2026-02-01')->assertForbidden();
        $this->incident('2026-05-01')->assertCreated();
        $this->postJson('/api/incidents/nihil', ['year' => 2026, 'triwulan' => 'I'])->assertForbidden();
    }

    public function test_admin_can_close_and_reopen_a_running_quarter(): void
    {
        $this->setQuarterStatus('Triwulan II', 'ditutup');
        $this->progress('2026-05-10')->assertForbidden();
        $this->incident('2026-05-01')->assertForbidden();

        $this->setQuarterStatus('Triwulan II', 'aktif');
        $this->progress('2026-05-10')->assertCreated();
        $this->incident('2026-05-01')->assertCreated();
    }

    public function test_admin_can_reopen_an_ended_quarter(): void
    {
        $this->progress('2026-02-10')->assertForbidden();

        $this->setQuarterStatus('Triwulan I', 'dibuka');
        $id = $this->progress('2026-02-10')->assertCreated()->json('entry.id');
        $this->deleteJson("/api/monitoring/{$id}")->assertOk();

        $this->setQuarterStatus('Triwulan I', 'aktif');
        $this->progress('2026-02-10')->assertForbidden();
    }

    public function test_records_of_a_closed_quarter_cannot_be_edited_or_deleted(): void
    {
        $id = $this->incident('2026-05-01')->assertCreated()->json('incident.id');
        $this->setQuarterStatus('Triwulan II', 'ditutup');

        $this->putJson("/api/incidents/{$id}", [
            'riskId' => 'r-1', 'incidentName' => 'Ubah', 'incidentDate' => '2026-05-02',
            'probabilityScore' => 1, 'impactScore' => 1,
        ])->assertForbidden();
        $this->deleteJson("/api/incidents/{$id}")->assertForbidden();
    }
}
