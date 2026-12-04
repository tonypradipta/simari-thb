<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ConsolidationBatch extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'year',
        'org_ids',
        'risk_count',
        'generated_at',
        'by',
        'flagged',
        'flag_reason',
    ];

    protected $casts = [
        'year' => 'integer',
        'org_ids' => 'array',
        'risk_count' => 'integer',
        'flagged' => 'boolean',
    ];

    public function toFrontendArray(): array
    {
        $data = [
            'id' => $this->id,
            'year' => (int) $this->year,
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
