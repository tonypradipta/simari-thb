<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\User;
use App\Services\SimariService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function loginOptions(): JsonResponse
    {
        return response()->json([
            'users' => User::orderBy('id')->get()->map->toFrontendArray()->values(),
            'orgs' => Organization::orderBy('id')->get()->map->toFrontendArray()->values(),
        ]);
    }

    public function login(Request $request): JsonResponse
    {
        $demoUserId = $request->input('demoUserId');

        if ($demoUserId) {
            $user = User::find($demoUserId);
            if (!$user) {
                return response()->json(['message' => 'Akun tidak ditemukan.'], 404);
            }
        } else {
            $validated = $request->validate([
                'email' => ['required', 'email'],
                'password' => ['required', 'string', 'min:6'],
            ]);

            $user = User::whereRaw('LOWER(email) = ?', [mb_strtolower(trim($validated['email']))])->first();
            if (!$user || !Hash::check($validated['password'], $user->password)) {
                return response()->json(['message' => 'Email atau kata sandi tidak sesuai.'], 422);
            }
        }

        if (!$user->active) {
            return response()->json(['message' => 'Akun Anda dinonaktifkan. Hubungi Bagian Litbang.'], 403);
        }

        $user->last_login = now()->toISOString();
        $user->save();

        $token = $user->createToken('simari-session')->plainTextToken;
        SimariService::log($user, 'Login', '-');

        return response()->json([
            'token' => $token,
            'user' => $user->toFrontendArray(),
        ]);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
        ]);

        return response()->json([
            'ok' => true,
            'message' => "Jika email {$validated['email']} terdaftar, instruksi pengaturan ulang kata sandi akan dikirim.",
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'user' => $request->user()->toFrontendArray(),
        ]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'position' => ['nullable', 'string', 'max:255'],
            'nip' => ['nullable', 'string', 'max:64'],
        ]);

        $prev = "{$user->name} ({$user->position})";
        $user->update([
            'name' => trim($validated['name']),
            'position' => trim((string) ($validated['position'] ?? $user->position)),
            'nip' => trim((string) ($validated['nip'] ?? $user->nip)),
        ]);

        SimariService::log($user, 'Ubah Data', 'Profil Pengguna', $prev, "{$user->name} ({$user->position})");

        return response()->json(['user' => $user->fresh()->toFrontendArray()]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'currentPassword' => ['required', 'string'],
            'newPassword' => ['required', 'string', 'min:6', 'confirmed'],
        ]);

        if (!Hash::check($validated['currentPassword'], $user->password)) {
            return response()->json(['message' => 'Kata sandi saat ini tidak sesuai.'], 422);
        }

        $user->update(['password' => Hash::make($validated['newPassword'])]);
        SimariService::log($user, 'Ubah Data', 'Kata Sandi Pengguna', '-', 'Diperbarui');

        return response()->json(['ok' => true, 'message' => 'Kata sandi berhasil diperbarui.']);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        SimariService::log($user, 'Logout', '-');
        $user?->currentAccessToken()?->delete();

        return response()->json(['ok' => true]);
    }
}
