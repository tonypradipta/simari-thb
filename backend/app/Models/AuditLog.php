<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditLog extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'ts',
        'user_name',
        'role',
        'action',
        'record',
        'prev',
        'next',
        'reason',
    ];

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'ts' => $this->ts,
            'userName' => $this->user_name,
            'role' => $this->role,
            'action' => $this->action,
            'record' => $this->record,
            'prev' => $this->prev ?? '-',
            'next' => $this->next ?? '-',
            'reason' => $this->reason ?? '',
        ];
    }
}
