<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Pengajuan divisi untuk membuka kunci satu triwulan; hanya berlaku bagi divisi yang mengajukan. */
class UnlockRequest extends Model
{
    public const PENDING = 'menunggu';
    /** Triwulan terbuka bagi divisi ini sampai Super Admin menutupnya kembali. */
    public const APPROVED = 'disetujui';
    public const REJECTED = 'ditolak';
    public const CLOSED = 'selesai';

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'org_id',
        'year',
        'triwulan',
        'reason',
        'status',
        'requested_by',
        'requested_at',
        'decided_by',
        'decided_at',
        'decision_note',
        'closed_at',
    ];

    protected $casts = [
        'year' => 'integer',
    ];

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'orgId' => $this->org_id,
            'year' => (int) $this->year,
            'triwulan' => $this->triwulan,
            'reason' => $this->reason,
            'status' => $this->status,
            'requestedBy' => $this->requested_by,
            'requestedAt' => $this->requested_at,
            'decidedBy' => $this->decided_by ?? '',
            'decidedAt' => $this->decided_at ?? '',
            'decisionNote' => $this->decision_note ?? '',
            'closedAt' => $this->closed_at ?? '',
        ];
    }
}
