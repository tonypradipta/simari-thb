<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Risk extends Model
{
    /** Jumlah kejadian Triwulan I–IV secara berurutan. */
    public const NO_OCCURRENCE = ['triwulan' => [0, 0, 0, 0]];

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'number',
        'org_id',
        'year',
        'objective',
        'business_process',
        'category',
        'event',
        'cause',
        'cause_type',
        'impact_desc',
        'stakeholders',
        'fraud_indicator',
        'fraud_scenario',
        'owner',
        'status',
        'controls',
        'inherent',
        'residual',
        'treated',
        'evaluation',
        'rca',
        'occurrence',
        'created_at_iso',
        'updated_at_iso',
    ];

    protected $casts = [
        'year' => 'integer',
        'fraud_indicator' => 'boolean',
        'controls' => 'array',
        'inherent' => 'array',
        'residual' => 'array',
        'treated' => 'array',
        'evaluation' => 'array',
        'rca' => 'array',
        'occurrence' => 'array',
    ];

    public function rtps()
    {
        return $this->hasMany(Rtp::class, 'risk_id');
    }

    public function attachments()
    {
        return $this->hasMany(Attachment::class, 'risk_id');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'number' => $this->number,
            'orgId' => $this->org_id,
            'year' => (int) $this->year,
            'objective' => $this->objective,
            'businessProcess' => $this->business_process,
            'category' => $this->category,
            'event' => $this->event,
            'cause' => $this->cause,
            'causeType' => $this->cause_type,
            'impactDesc' => $this->impact_desc,
            'stakeholders' => $this->stakeholders ?? '',
            'fraudIndicator' => (bool) $this->fraud_indicator,
            'fraudScenario' => $this->fraud_scenario ?? '',
            'owner' => $this->owner,
            'status' => $this->status,
            'controls' => $this->controls ?? [],
            'inherent' => $this->inherent,
            'residual' => $this->residual,
            'treated' => $this->treated,
            'evaluation' => $this->evaluation,
            'rca' => $this->rca,
            'occurrence' => $this->occurrence ?? self::NO_OCCURRENCE,
            'createdAt' => $this->created_at_iso,
            'updatedAt' => $this->updated_at_iso,
        ];
    }
}
