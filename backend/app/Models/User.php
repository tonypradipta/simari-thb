<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, Notifiable;

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'nip',
        'phone',
        'name',
        'email',
        'password',
        'role',
        'org_id',
        'position',
        'active',
        'last_login',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected $casts = [
        'active' => 'boolean',
    ];

    public function organization()
    {
        return $this->belongsTo(Organization::class, 'org_id');
    }

    public function toFrontendArray(): array
    {
        $data = [
            'id' => $this->id,
            'nip' => $this->nip,
            'phone' => $this->phone ?? '',
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role,
            'orgId' => $this->org_id,
            'position' => $this->position,
            'active' => (bool) $this->active,
        ];
        if ($this->last_login !== null) {
            $data['lastLogin'] = $this->last_login;
        }
        return $data;
    }

    /** Versi tanpa NIK & nomor HP, untuk pihak selain Super Admin dan pemilik akun. */
    public function toPublicArray(): array
    {
        return array_merge($this->toFrontendArray(), ['nip' => '', 'phone' => '']);
    }
}
