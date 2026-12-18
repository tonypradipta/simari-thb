<?php

namespace Tests\Feature;

use App\Models\Attachment;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Berkas bukti hanya dapat dibuka pengguna yang berwenang. Berkasnya sintetis. */
class AttachmentAccessTest extends TestCase
{
    use DatabaseTransactions;

    private string $id;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        $this->id = $this->as('u-dst')->post('/api/attachments', [
            'riskId' => 'r-1', 'rtpId' => 'rtp-1-1', 'file' => UploadedFile::fake()->create('bukti.jpg', 10, 'image/jpeg'),
        ], ['Accept' => 'application/json'])->assertCreated()->json('attachment.id');
    }

    private function as(string $userId): static
    {
        return $this->actingAs(User::findOrFail($userId), 'sanctum');
    }

    private function url(): string
    {
        return "/api/attachments/{$this->id}/download";
    }

    public function test_new_file_is_stored_privately(): void
    {
        $path = Attachment::findOrFail($this->id)->disk_path;
        Storage::disk('local')->assertExists($path);
        Storage::disk('public')->assertMissing($path);
    }

    public function test_owner_and_super_admin_can_download(): void
    {
        $this->as('u-dst')->get($this->url())->assertOk()->assertDownload('bukti.jpg');
        $this->as('u-admin')->get($this->url())->assertOk();
    }

    public function test_other_unit_is_denied(): void
    {
        $this->as('u-keu')->getJson($this->url())->assertStatus(403);
    }

    public function test_anonymous_visitor_is_denied(): void
    {
        $this->app['auth']->forgetGuards();
        $this->getJson($this->url())->assertStatus(401);
        $this->getJson('/api/bootstrap')->assertStatus(401);
        $this->getJson('/api/public/login-options')->assertNotFound();
    }

    public function test_signed_out_session_cannot_download(): void
    {
        $this->app['auth']->forgetGuards();
        $token = User::findOrFail('u-dst')->createToken('uji')->plainTextToken;
        $this->withToken($token)->get($this->url())->assertOk();
        $this->withToken($token)->postJson('/api/auth/logout')->assertOk();
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson($this->url())->assertStatus(401);
    }

    public function test_legacy_public_file_stays_readable_and_can_be_moved(): void
    {
        $path = Attachment::findOrFail($this->id)->disk_path;
        Attachment::where('id', '!=', $this->id)->update(['disk_path' => null]);
        Storage::disk('public')->put($path, 'isi lama');
        Storage::disk('local')->delete($path);
        $this->as('u-dst')->get($this->url())->assertOk();

        $this->artisan('simari:amankan-lampiran')->assertSuccessful();
        Storage::disk('public')->assertExists($path);
        $this->assertSame('isi lama', Storage::disk('local')->get($path));

        $this->artisan('simari:amankan-lampiran', ['--hapus-publik' => true])->assertSuccessful();
        Storage::disk('public')->assertMissing($path);
        $this->as('u-dst')->get($this->url())->assertOk();
    }

    public function test_public_copy_is_kept_when_verification_fails(): void
    {
        $path = Attachment::findOrFail($this->id)->disk_path;
        Attachment::where('id', '!=', $this->id)->update(['disk_path' => null]);
        Storage::disk('public')->put($path, 'isi berbeda');
        $this->artisan('simari:amankan-lampiran', ['--hapus-publik' => true])->assertFailed();
        Storage::disk('public')->assertExists($path);
    }
}
