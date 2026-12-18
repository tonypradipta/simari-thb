<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

class ConsolidationBatch extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'year',
        'triwulan',
        'org_ids',
        'risk_count',
        'generated_at',
        'by',
        'flagged',
        'flag_reason',
        'snapshot',
    ];

    protected $casts = [
        'year' => 'integer',
        'org_ids' => 'array',
        'risk_count' => 'integer',
        'flagged' => 'boolean',
        'snapshot' => 'array',
    ];

    /** Daftar batch tanpa isi dokumennya, agar muatan daftar tetap ringan. */
    public static function listed(): Collection
    {
        return self::select('id', 'year', 'triwulan', 'org_ids', 'risk_count', 'generated_at', 'by', 'flagged', 'flag_reason')
            ->selectRaw('snapshot is not null as archived')
            ->orderByDesc('generated_at')->get()->map->toFrontendArray()->values();
    }

    public function toFrontendArray(): array
    {
        $data = [
            'id' => $this->id,
            'year' => (int) $this->year,
            'triwulan' => $this->triwulan,
            // Batch sebelum 13 Desember 2026 tidak menyimpan isi dokumennya.
            'archived' => (bool) ($this->archived ?? $this->snapshot !== null),
            'orgIds' => $this->org_ids ?? [],
            'riskCount' => (int) $this->risk_count,
            'generatedAt' => $this->generated_at,
            'by' => $this->by,
            'flagged' => (bool) $this->flagged,
        ];
        if ($this->flag_reason !== null) {
            $data['flagReason'] = $this->flag_reason;
        }
        return $data;
    }
}
