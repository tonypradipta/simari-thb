<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\RequiresAdmin;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

/** Kelola akun pengguna. */
class UserController extends Controller
{
    use RequiresAdmin;

    public function save(Request $request, ?string $id = null): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }

        $userId = $id ?? $request->input('id') ?? SimariService::uid('u');
        $validated = $request->validate([
            'id' => ['nullable', 'string', 'max:64'],
            'nip' => ['nullable', 'string', 'max:64'],
            'phone' => ['nullable', 'string', 'max:32'],
            'name' => ['nullable', 'string', 'max:255'],
            'email' => ['required', 'email', Rule::unique('users', 'email')->ignore($userId, 'id')],
            'password' => ['nullable', 'string', 'min:6'],
            'role' => ['required', 'in:user,superadmin'],
            'orgId' => ['required', 'string', 'exists:organizations,id'],
            'position' => ['nullable', 'string', 'max:255'],
            'active' => ['required', 'boolean'],
        ]);

        if ($validated['role'] === 'superadmin' && User::where('role', 'superadmin')->where('id', '!=', $userId)->exists()) {
            return response()->json(['message' => 'Akun Super Admin hanya diperbolehkan satu akun.'], 422);
        }
        if ($validated['role'] !== 'superadmin' && trim((string) ($validated['name'] ?? '')) === '') {
            return response()->json(['message' => 'Nama lengkap wajib diisi untuk User Divisi.'], 422);
        }

        $prev = User::find($userId);

        $payload = [
            'nip' => $validated['role'] === 'superadmin' ? '' : ($validated['nip'] ?? ''),
            'phone' => $validated['role'] === 'superadmin' ? '' : ($validated['phone'] ?? ''),
            'name' => $validated['role'] === 'superadmin' ? 'Super Admin' : trim((string) $validated['name']),
            'email' => $validated['email'],
            'role' => $validated['role'],
            'org_id' => $validated['orgId'],
            'position' => $validated['position'] ?? '',
            'active' => (bool) $validated['active'],
        ];

        if (!empty($validated['password'])) {
            $payload['password'] = Hash::make($validated['password']);
        } elseif (!$prev) {
            $payload['password'] = Hash::make('password123');
        }

        $saved = User::updateOrCreate(['id' => $userId], $payload);
        if (!$saved->active) {
            $saved->tokens()->delete(); // akun nonaktif langsung keluar
        }
        if ($prev) {
            SimariService::syncContextOwner($saved, $prev->name);
        }

        SimariService::log(
            $request->user(),
            $prev ? 'Ubah Data' : 'Buat Data',
            "Pengguna {$saved->name}",
            $prev ? "{$prev->org_id} / " . ($prev->active ? 'aktif' : 'nonaktif') : '-',
            "{$saved->org_id} / " . ($saved->active ? 'aktif' : 'nonaktif')
        );

        return response()->json(['user' => $saved->toFrontendArray()], $prev ? 200 : 201);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        if ($deny = $this->requireAdmin($request)) {
            return $deny;
        }
        if ($request->user()->id === $id) {
            return response()->json(['message' => 'Tidak dapat menghapus akun yang sedang digunakan.'], 422);
        }

        $target = User::findOrFail($id);
        if ($target->role === 'superadmin') {
            return response()->json(['message' => 'Akun Super Admin utama tidak dapat dihapus.'], 422);
        }
        $name = $target->name;
        $email = $target->email;
        $target->tokens()->delete();
        $target->delete();

        SimariService::log($request->user(), 'Hapus Data', "Pengguna {$name}", $email, 'dihapus');

        return response()->json(['ok' => true]);
    }
}
