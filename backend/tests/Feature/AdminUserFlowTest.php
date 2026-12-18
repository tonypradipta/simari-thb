<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Concerns\CompletesReport;
use Tests\TestCase;

/** Alur laporan yang melibatkan dua pihak: user divisi dan Super Admin. */
class AdminUserFlowTest extends TestCase
{
    use CompletesReport;
    use DatabaseTransactions;

    private const REPORT = 'rep-bag-umum-2026';

    private function as(string $id): self
    {
        return $this->actingAs(User::findOrFail($id), 'sanctum');
    }

    private function statusSeenBy(string $id): ?string
    {
        return collect($this->as($id)->getJson('/api/bootstrap')->json('reports'))->firstWhere('id', self::REPORT)['status'] ?? null;
    }

    private function saveContext(): int
    {
        return $this->as('u-umm')->putJson('/api/contexts', ['orgId' => 'bag-umum', 'year' => 2026, 'status' => 'draft'])->status();
    }

    private function review(string $action): int
    {
        return $this->as('u-admin')->postJson('/api/reports/' . self::REPORT . '/review', ['action' => $action, 'note' => 'uji'])->status();
    }

    private function unread(string $id, string $title): int
    {
        return collect($this->as($id)->getJson('/api/bootstrap')->json('notifications'))->where('title', $title)->count();
    }

    public function test_full_report_flow_is_seen_the_same_by_admin_and_user(): void
    {
        $same = fn (string $status) => $this->assertSame([$status, $status], [$this->statusSeenBy('u-umm'), $this->statusSeenBy('u-admin')]);
        $submit = function () {
            $this->completeReport('bag-umum', 2026);
            $this->as('u-umm')->postJson('/api/reports/submit', ['orgId' => 'bag-umum', 'year' => 2026])->assertOk();
        };

        $same('Draft');
        $this->assertSame(200, $this->saveContext());

        $submit();
        $same('Diajukan');
        $this->assertSame(403, $this->saveContext());
        $this->assertSame(1, $this->unread('u-admin', 'Laporan diajukan'));

        $this->assertSame(200, $this->review('mulai'));
        $this->assertSame(200, $this->review('revisi'));
        $same('Perlu Revisi');
        $this->assertSame(200, $this->saveContext());
        $this->assertSame(1, $this->unread('u-umm', 'Revisi diminta'));
        $this->assertSame(0, $this->unread('u-keu', 'Revisi diminta'));

        // Halaman admin yang usang tidak bisa menyetujui laporan yang belum diajukan ulang
        $this->assertSame(422, $this->review('setujui'));

        $submit();
        $same('Diajukan Ulang');
        $this->assertSame(200, $this->review('setujui'));
        $same('Disetujui');
        $this->assertSame(403, $this->saveContext());

        $this->assertSame(200, $this->review('buka'));
        $same('Perlu Revisi');
        $this->assertSame(200, $this->saveContext());
    }

    public function test_only_approved_reports_can_be_consolidated(): void
    {
        $this->as('u-admin')->postJson('/api/consolidations', ['year' => 2026, 'triwulan' => 'I', 'orgIds' => ['bag-umum']])
            ->assertStatus(422)->assertJsonPath('message', 'Hanya laporan yang sudah disetujui yang dapat dikonsolidasikan. Muat ulang halaman.');
    }

    public function test_deactivated_account_is_signed_out(): void
    {
        $user = User::findOrFail('u-keu');
        $user->createToken('uji');
        $this->as('u-admin')->putJson('/api/users/u-keu', [
            'name' => $user->name, 'email' => $user->email, 'role' => 'user', 'orgId' => $user->org_id, 'active' => false,
        ])->assertOk();
        $this->assertSame(0, $user->tokens()->count());
    }
}
