<?php

namespace Tests\Feature;

use App\Models\Attachment;
use App\Models\AuditLog;
use App\Models\ConsolidationBatch;
use App\Models\MonitoringEntry;
use App\Models\Organization;
use App\Models\Risk;
use App\Models\Rtp;
use App\Models\UnitReport;
use App\Models\User;
use App\Services\ConsolidationDocument;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Isi dokumen konsolidasi triwulanan, riwayatnya, dan status laporan tahunan. Seluruh datanya sintetis. */
class ConsolidationDocumentTest extends TestCase
{
    use DatabaseTransactions;

    private const UNIT = 'uji-induk';

    protected function setUp(): void
    {
        parent::setUp();
        $this->reopenQuarters();
        Storage::fake('local');
        Storage::fake('public');
        $this->makeOrg(self::UNIT, null);
        User::create(['id' => 'u-uji', 'nip' => '', 'name' => 'Pengguna Uji', 'email' => 'uji@example.test', 'password' => 'x',
            'role' => 'user', 'org_id' => self::UNIT, 'position' => 'Kepala', 'active' => true]);
        $this->makeReport(self::UNIT);
        $this->makeRisk('risk-1', self::UNIT);
        $this->makeRtp('rtp-1', 'risk-1');
    }

    private function makeOrg(string $id, ?string $parent): void
    {
        Organization::create(['id' => $id, 'code' => strtoupper($id), 'name' => "Unit {$id}", 'type' => 'bagian',
            'parent_id' => $parent, 'active' => true, 'is_reporting_unit' => true]);
    }

    private function makeReport(string $orgId, string $status = 'Disetujui'): UnitReport
    {
        return UnitReport::create(['id' => "rep-{$orgId}", 'org_id' => $orgId, 'year' => 2026, 'status' => $status,
            'checklist' => [], 'reviewer_notes' => '', 'revision_comments' => '', 'history' => [], 'changed_after_reopen' => false]);
    }

    private function makeRisk(string $id, string $orgId, string $status = 'aktif'): Risk
    {
        return Risk::create(['id' => $id, 'number' => "N-{$id}", 'org_id' => $orgId, 'year' => 2026, 'objective' => 'Sasaran',
            'business_process' => 'Proses', 'category' => 'Risiko Operasional', 'event' => "Peristiwa {$id}", 'cause' => 'Sebab',
            'cause_type' => 'C', 'impact_desc' => 'Dampak', 'owner' => 'Kepala', 'status' => $status, 'controls' => [], 'occurrence' => Risk::NO_OCCURRENCE,
            'created_at_iso' => '2026-01-01T00:00:00Z', 'updated_at_iso' => '2026-01-01T00:00:00Z']);
    }

    private function makeRtp(string $id, string $riskId): Rtp
    {
        return Rtp::create(['id' => $id, 'risk_id' => $riskId, 'strategy' => 'Mengurangi Kemungkinan', 'description' => "Kegiatan {$id}",
            'output_indicator' => 'Laporan', 'target' => 'Jan–Des', 'pic' => 'Kasubag', 'start_date' => '2026-01-01',
            'end_date' => '2026-12-31', 'budget' => '', 'expected_level' => 'Rendah', 'approval_ref' => '', 'status' => 'Berjalan']);
    }

    private function makePhoto(string $id, string $rtpId = 'rtp-1', string $riskId = 'risk-1'): string
    {
        Storage::disk('local')->put("attachments/{$id}.jpg", "isi {$id}");
        Attachment::create(['id' => $id, 'name' => "{$id}.jpg", 'mime' => 'image/jpeg', 'size' => 10, 'description' => 'Bukti pendukung',
            'uploaded_at' => '2026-12-13T00:00:00Z', 'uploaded_by' => 'Uji', 'risk_id' => $riskId, 'rtp_id' => $rtpId,
            'org_id' => Risk::find($riskId)->org_id, 'disk_path' => "attachments/{$id}.jpg"]);

        return $id;
    }

    private function makeEntry(string $date, array $photos = [], array $extra = []): MonitoringEntry
    {
        return MonitoringEntry::create($extra + ['id' => "mon-{$date}", 'rtp_id' => 'rtp-1', 'report_date' => $date, 'actual_date' => $date,
            'actual_result' => 'Berjalan', 'status' => 'Berjalan', 'obstacles' => "Kendala {$date}", 'effectiveness' => 'Efektif',
            'attachment_ids' => $photos, 'by' => 'Uji']);
    }

    private function build(string $triwulan, array $orgIds = [self::UNIT]): array
    {
        return ConsolidationDocument::build(2026, $triwulan, $orgIds);
    }

    private static function photoIds(array $document): array
    {
        return array_column($document['groups'][0]['docs'], 'attachmentId');
    }

    private function asAdmin(): static
    {
        return $this->actingAs(User::findOrFail('u-admin'), 'sanctum');
    }

    private function asUnit(): static
    {
        return $this->actingAs(User::findOrFail('u-uji'), 'sanctum');
    }

    private function consolidate(string $triwulan, array $extra = []): TestResponse
    {
        return $this->asAdmin()->postJson('/api/consolidations', $extra + ['year' => 2026, 'triwulan' => $triwulan, 'orgIds' => [self::UNIT]]);
    }

    private function document(string $batchId): array
    {
        return $this->asAdmin()->getJson("/api/consolidations/{$batchId}/document")->assertOk()->json('document');
    }

    private static function reportStatus(): string
    {
        return UnitReport::findOrFail('rep-' . self::UNIT)->status;
    }

    private static function setReport(array $values): void
    {
        UnitReport::where('id', 'rep-' . self::UNIT)->update($values);
    }

    public static function quarterBoundaries(): array
    {
        return [
            'Maret/April' => ['I', '2026-03-31', 'II', '2026-04-01'],
            'Juni/Juli' => ['II', '2026-06-30', 'III', '2026-07-01'],
            'September/Oktober' => ['III', '2026-09-30', 'IV', '2026-10-01'],
        ];
    }

    /** @dataProvider quarterBoundaries */
    public function test_realization_and_photo_after_quarter_end_are_excluded(string $tw, string $last, string $nextTw, string $first): void
    {
        foreach ([[$first, $last], [$last, $first]] as $order) {
            MonitoringEntry::where('rtp_id', 'rtp-1')->delete();
            Attachment::where('risk_id', 'risk-1')->delete();
            foreach ($order as $date) {
                $this->makeEntry($date, [$this->makePhoto("foto-{$date}")]);
            }

            $document = $this->build($tw);
            $this->assertSame($last, $document['groups'][0]['rows'][0]['realization']['reportDate']);
            $this->assertSame(["foto-{$last}"], self::photoIds($document));
            $this->assertSame($first, $this->build($nextTw)['groups'][0]['rows'][0]['realization']['reportDate']);
        }
    }

    public function test_entries_of_another_year_never_enter_the_document(): void
    {
        $this->makeEntry('2025-12-31', [$this->makePhoto('foto-2025')]);
        $this->makeEntry('2027-01-01', [$this->makePhoto('foto-2027')]);
        $document = $this->build('IV');
        $this->assertNull($document['groups'][0]['rows'][0]['realization']);
        $this->assertSame([], self::photoIds($document));
        $this->assertCount(2, $document['review']);

        $this->makeEntry('2026-12-31');
        $this->assertSame('2026-12-31', $this->build('IV')['groups'][0]['rows'][0]['realization']['reportDate']);
    }

    public function test_empty_quarter_keeps_the_annual_plan_without_realization(): void
    {
        $this->makeEntry('2026-07-01', [$this->makePhoto('foto-tw3')]);
        $group = $this->build('II')['groups'][0];
        $this->assertSame('Kegiatan rtp-1', $group['rows'][0]['rtp']['description']);
        $this->assertNull($group['rows'][0]['realization']);
        $this->assertSame([], $group['docs']);
    }

    public function test_entry_without_photo_is_still_listed(): void
    {
        $this->makeEntry('2026-05-10');
        $group = $this->build('II')['groups'][0];
        $this->assertSame('mon-2026-05-10', $group['rows'][0]['realization']['id']);
        $this->assertSame([], $group['docs']);
    }

    public function test_same_date_is_resolved_by_record_time_then_id(): void
    {
        $this->makeEntry('2026-05-10', [], ['id' => 'mon-b'])->forceFill(['created_at' => '2026-05-10 08:00:00'])->save();
        $this->makeEntry('2026-05-10', [], ['id' => 'mon-a'])->forceFill(['created_at' => '2026-05-10 09:00:00'])->save();
        $this->assertSame('mon-a', $this->build('II')['groups'][0]['rows'][0]['realization']['id']);

        MonitoringEntry::whereIn('id', ['mon-a', 'mon-b'])->update(['created_at' => '2026-05-10 08:00:00']);
        $this->assertSame('mon-b', $this->build('II')['groups'][0]['rows'][0]['realization']['id']);
    }

    public function test_two_rtps_of_one_risk_keep_their_own_realization_and_photo(): void
    {
        $this->makeRtp('rtp-2', 'risk-1');
        $this->makeEntry('2026-05-01', [$this->makePhoto('foto-1')]);
        $this->makeEntry('2026-05-02', [$this->makePhoto('foto-2', 'rtp-2')], ['rtp_id' => 'rtp-2']);

        $document = $this->build('II');
        $group = $document['groups'][0];
        $this->assertSame(['2026-05-01', '2026-05-02'], array_map(fn ($r) => $r['realization']['reportDate'], $group['rows']));
        $this->assertSame([['1.1', 'foto-1'], ['2.1', 'foto-2']], array_map(fn ($d) => [$d['number'], $d['attachmentId']], $group['docs']));
        $this->assertSame(1, $document['riskCount']);
    }

    public function test_unverifiable_records_are_listed_for_review_instead_of_guessed(): void
    {
        $this->makePhoto('foto-lepas');
        $this->makeEntry('Mei 2026', [], ['id' => 'mon-tanggal']);
        $this->makeEntry('2026-06-20', [], ['id' => 'mon-lewat', 'actual_date' => '2026-07-05']);
        $this->makeEntry('2026-07-10', [], ['id' => 'mon-telat', 'actual_date' => '2026-06-25']);

        $document = $this->build('II');
        $this->assertNull($document['groups'][0]['rows'][0]['realization']);
        $this->assertSame([], self::photoIds($document));
        $this->assertEqualsCanonicalizing([
            'Tanggal tidak sah',
            'Tanggal realisasi melewati akhir triwulan',
            'Realisasi dalam periode, tetapi dilaporkan setelah akhir triwulan',
            'Tidak dikaitkan ke catatan monitoring sehingga periodenya tidak diketahui',
        ], array_column($document['review'], 'reason'));
    }

    public function test_parent_and_child_units_do_not_count_the_same_risk_twice(): void
    {
        $this->makeOrg('uji-anak', self::UNIT);
        $this->makeRisk('risk-anak', 'uji-anak');
        $this->makeRisk('risk-arsip', 'uji-anak', 'arsip');

        $this->assertSame(2, $this->build('I')['riskCount']);
        $both = $this->build('I', [self::UNIT, 'uji-anak']);
        $this->assertSame(2, $both['riskCount']);
        $this->assertSame([['risk-1'], ['risk-anak']], array_map(fn ($g) => array_column($g['rows'], 'riskId'), $both['groups']));
    }

    public function test_batch_stores_quarter_and_server_side_risk_count(): void
    {
        $this->makeEntry('2026-06-30', [$this->makePhoto('foto-tw2')]);
        $batch = $this->consolidate('II', ['riskCount' => 999])->assertCreated()->json('batch');
        $this->assertSame(['II', 1, true, false], [$batch['triwulan'], $batch['riskCount'], $batch['archived'], $batch['flagged']]);
        $this->assertSame('Dikonsolidasikan', self::reportStatus());
        $this->assertTrue(AuditLog::where('action', 'Konsolidasi')->where('record', $batch['id'])->exists());

        $listed = collect($this->getJson('/api/bootstrap')->json('consolidations'))->firstWhere('id', $batch['id']);
        $this->assertSame(['II', true], [$listed['triwulan'], $listed['archived']]);
        $this->assertArrayNotHasKey('snapshot', $listed);
        $this->assertStringNotContainsString('disk_path', json_encode($this->document($batch['id'])));
        $this->assertArrayNotHasKey('path', $this->document($batch['id'])['groups'][0]['docs'][0]);
    }

    public function test_quarter_is_required(): void
    {
        $this->consolidate('V')->assertStatus(422);
        $this->postJson('/api/consolidations', ['year' => 2026, 'orgIds' => [self::UNIT]])->assertStatus(422);
        $this->assertSame('Disetujui', self::reportStatus());
    }

    public function test_next_quarter_needs_no_new_annual_submission(): void
    {
        $this->makeEntry('2026-06-30');
        $tw2 = $this->consolidate('II')->assertCreated()->json('batch.id');

        $this->asUnit()->postJson('/api/monitoring', ['rtpId' => 'rtp-1', 'reportDate' => '2026-07-01', 'actualDate' => '2026-07-01',
            'actualResult' => 'Lanjut', 'status' => 'Berjalan', 'effectiveness' => 'Efektif'])->assertCreated();
        $this->assertFalse(ConsolidationBatch::find($tw2)->flagged);

        $tw3 = $this->consolidate('III')->assertCreated()->json('batch.id');
        $this->assertSame('2026-06-30', $this->document($tw2)['groups'][0]['rows'][0]['realization']['reportDate']);
        $this->assertSame('2026-07-01', $this->document($tw3)['groups'][0]['rows'][0]['realization']['reportDate']);
        $this->assertSame(1, UnitReport::where('org_id', self::UNIT)->where('year', 2026)->count());
    }

    public function test_duplicate_batch_is_rejected_until_the_first_one_is_outdated(): void
    {
        $this->makeEntry('2026-06-30');
        $first = $this->consolidate('II')->assertCreated()->json('batch.id');
        $this->consolidate('II')->assertStatus(422)
            ->assertJsonPath('message', "Triwulan II 2026 untuk divisi yang sama sudah ada pada batch {$first}.");

        $this->asUnit()->putJson('/api/monitoring/mon-2026-06-30', ['reportDate' => '2026-06-30', 'actualDate' => '2026-06-30',
            'actualResult' => 'Selesai', 'status' => 'Selesai', 'obstacles' => 'Sudah diperbaiki', 'effectiveness' => 'Efektif'])->assertOk();
        $this->assertTrue(ConsolidationBatch::find($first)->flagged);

        $second = $this->consolidate('II')->assertCreated()->json('batch.id');
        $this->assertNotSame($first, $second);
        $this->assertSame('Kendala 2026-06-30', $this->document($first)['groups'][0]['rows'][0]['realization']['obstacles']);
        $this->assertSame('Sudah diperbaiki', $this->document($second)['groups'][0]['rows'][0]['realization']['obstacles']);
    }

    public function test_adding_editing_and_removing_records_without_reopening_flags_the_batch(): void
    {
        $entry = ['actualResult' => 'x', 'status' => 'Berjalan', 'obstacles' => 'Kendala 2026-05-01', 'effectiveness' => 'Efektif'];
        $this->makeEntry('2026-05-01', [$this->makePhoto('foto-1')]);
        $flagged = fn (string $id) => ConsolidationBatch::find($id)->flagged;

        $batch = $this->consolidate('II')->json('batch.id');
        $this->asUnit()->postJson('/api/monitoring', $entry + ['rtpId' => 'rtp-1', 'reportDate' => '2026-06-01', 'actualDate' => '2026-06-01'])->assertCreated();
        $this->assertTrue($flagged($batch), 'tambah catatan');

        $batch = $this->consolidate('II')->json('batch.id');
        $this->makePhoto('foto-2');
        $this->asUnit()->putJson('/api/monitoring/mon-2026-05-01', $entry + ['reportDate' => '2026-05-01', 'actualDate' => '2026-05-01',
            'attachmentIds' => ['foto-1', 'foto-2']])->assertOk();
        $this->assertTrue($flagged($batch), 'tambah foto');

        $batch = $this->consolidate('II')->json('batch.id');
        $this->asUnit()->deleteJson('/api/monitoring/mon-2026-05-01')->assertOk();
        $this->assertTrue($flagged($batch), 'hapus catatan beserta kaitan fotonya');
        $this->assertSame(['foto-1', 'foto-2'], self::photoIds($this->document($batch)), 'arsip batch tidak ikut berubah');
    }

    public function test_child_unit_change_flags_the_parent_batch(): void
    {
        $this->makeOrg('uji-anak', self::UNIT);
        $this->makeRisk('risk-anak', 'uji-anak');
        $batch = $this->consolidate('I')->json('batch.id');
        self::setReport(['status' => 'Perlu Revisi']);

        $this->asUnit()->postJson('/api/risks/risk-anak/archive')->assertOk();
        $this->assertTrue(ConsolidationBatch::find($batch)->flagged);
    }

    public function test_archived_photo_survives_deletion_of_its_source(): void
    {
        $this->makeEntry('2026-05-01', [$this->makePhoto('foto-1')]);
        $batch = $this->consolidate('II')->json('batch.id');
        self::setReport(['status' => 'Perlu Revisi']);

        $this->asUnit()->deleteJson('/api/risks/risk-1')->assertOk();
        $this->assertNull(Attachment::find('foto-1'));
        $this->asAdmin()->get("/api/consolidations/{$batch}/photos/foto-1")->assertOk();

        $this->deleteJson("/api/consolidations/{$batch}")->assertOk();
        Storage::disk('local')->assertMissing('attachments/foto-1.jpg');
    }

    public function test_deleting_one_of_several_batches_keeps_the_consolidated_status(): void
    {
        $tw1 = $this->consolidate('I')->json('batch.id');
        $tw2 = $this->consolidate('II')->json('batch.id');
        $this->deleteJson("/api/consolidations/{$tw1}")->assertOk();
        $this->assertSame('Dikonsolidasikan', self::reportStatus());
        $this->deleteJson("/api/consolidations/{$tw2}")->assertOk();
        $this->assertSame('Disetujui', self::reportStatus());
    }

    public function test_locked_report_stays_locked_through_consolidation_and_deletion(): void
    {
        self::setReport(['status' => 'Dikunci']);
        $batch = $this->consolidate('I')->assertCreated()->json('batch.id');
        $this->assertSame('Dikunci', self::reportStatus());
        $this->asUnit()->postJson('/api/monitoring', ['rtpId' => 'rtp-1', 'reportDate' => '2026-03-01', 'actualResult' => 'x',
            'status' => 'Berjalan', 'effectiveness' => 'Efektif'])->assertStatus(403);
        $this->asAdmin()->deleteJson("/api/consolidations/{$batch}")->assertOk();
        $this->assertSame('Dikunci', self::reportStatus());
    }

    public function test_legacy_batch_keeps_unknown_quarter_and_restores_locked_report(): void
    {
        $this->makeEntry('2026-07-01');
        self::setReport(['status' => 'Dikonsolidasikan', 'history' => json_encode([['action' => 'Kunci Laporan']])]);
        ConsolidationBatch::create(['id' => 'KONS-2026-900', 'year' => 2026, 'org_ids' => [self::UNIT], 'risk_count' => 5,
            'generated_at' => '2026-06-30T00:00:00Z', 'by' => 'Admin', 'flagged' => false]);

        $document = $this->document('KONS-2026-900');
        $this->assertNull($document['triwulan']);
        $this->assertFalse($document['archived']);

        $this->asUnit()->deleteJson('/api/monitoring/mon-2026-07-01')->assertOk();
        $this->assertTrue(ConsolidationBatch::find('KONS-2026-900')->flagged);

        $this->assertSame('KONS-2026-901', $this->consolidate('II')->assertCreated()->json('batch.id'));
        $this->deleteJson('/api/consolidations/KONS-2026-901')->assertOk();
        $this->assertSame('Dikonsolidasikan', self::reportStatus());
        $this->deleteJson('/api/consolidations/KONS-2026-900')->assertOk();
        $this->assertSame('Dikunci', self::reportStatus());
    }

    public function test_consolidation_is_only_open_to_super_admin(): void
    {
        $batch = $this->consolidate('I')->json('batch.id');
        $this->asUnit()->postJson('/api/consolidations', ['year' => 2026, 'triwulan' => 'II', 'orgIds' => [self::UNIT]])->assertStatus(403);
        foreach (['/api/consolidations', "/api/consolidations/{$batch}/document", "/api/consolidations/{$batch}/photos/x"] as $url) {
            $this->getJson($url)->assertStatus(403);
        }
        $this->assertSame([], $this->getJson('/api/bootstrap')->json('consolidations'));
    }

    public function test_new_dates_must_be_valid(): void
    {
        $entry = ['rtpId' => 'rtp-1', 'actualResult' => 'x', 'status' => 'Berjalan', 'effectiveness' => 'Efektif'];
        $this->asUnit()->postJson('/api/monitoring', $entry + ['reportDate' => '2026-06-31'])->assertStatus(422);
        $this->postJson('/api/monitoring', $entry + ['reportDate' => '2026-06-30', 'actualDate' => 'Juni'])->assertStatus(422);
    }

    public function test_evidence_must_belong_to_the_same_risk_and_rtp(): void
    {
        $this->makeRisk('risk-2', self::UNIT);
        $this->makeRtp('rtp-2', 'risk-2');
        $this->makePhoto('foto-lain', 'rtp-2', 'risk-2');
        $this->asUnit()->postJson('/api/monitoring', ['rtpId' => 'rtp-1', 'reportDate' => '2026-06-30', 'actualResult' => 'x', 'status' => 'Berjalan',
            'effectiveness' => 'Efektif', 'attachmentIds' => ['foto-lain']])->assertStatus(422);
        $this->post('/api/attachments', ['riskId' => 'risk-1', 'rtpId' => 'rtp-2', 'file' => UploadedFile::fake()->create('a.jpg', 5, 'image/jpeg')],
            ['Accept' => 'application/json'])->assertStatus(422);
    }
}
