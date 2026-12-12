<?php

namespace Tests\Feature;

use App\Models\RiskContext;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class ContextOwnerTest extends TestCase
{
    use DatabaseTransactions;

    public function test_context_owner_always_follows_the_account(): void
    {
        $user = User::findOrFail('u-dst');
        $this->actingAs($user, 'sanctum')->putJson('/api/contexts', [
            'orgId' => 'bag-distribusi', 'year' => 2026, 'status' => 'draft',
            'owner' => 'Orang Lain', 'ownerPosition' => 'Jabatan Lain',
        ])->assertOk()
            ->assertJsonPath('context.owner', $user->name)
            ->assertJsonPath('context.ownerPosition', $user->position);
    }

    public function test_context_owner_is_synced_when_the_account_changes(): void
    {
        $this->actingAs(User::findOrFail('u-dst'), 'sanctum')
            ->putJson('/api/auth/profile', ['name' => 'Nama Baru', 'position' => 'Jabatan Baru'])->assertOk();

        $ctx = RiskContext::where('org_id', 'bag-distribusi')->where('year', 2026)->firstOrFail();
        $this->assertSame(['Nama Baru', 'Jabatan Baru'], [$ctx->owner, $ctx->owner_position]);
    }

    public function test_contact_data_is_hidden_from_other_users(): void
    {
        User::whereKey('u-keu')->update(['nip' => '9999', 'phone' => '0800']);

        $public = collect($this->getJson('/api/public/login-options')->assertOk()->json('users'))->firstWhere('id', 'u-keu');
        $this->assertSame(['', ''], [$public['nip'], $public['phone']]);

        $asUser = $this->actingAs(User::findOrFail('u-dst'), 'sanctum')->getJson('/api/bootstrap')->json('users');
        $this->assertSame('', collect($asUser)->firstWhere('id', 'u-keu')['phone']);

        $asAdmin = $this->actingAs(User::findOrFail('u-admin'), 'sanctum')->getJson('/api/bootstrap')->json('users');
        $this->assertSame('0800', collect($asAdmin)->firstWhere('id', 'u-keu')['phone']);
    }
}
