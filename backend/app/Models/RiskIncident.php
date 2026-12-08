<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RiskIncident extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'risk_id',
        'org_id',
        'year',
        'triwulan',
        'incident_name',
        'is_nihil',
        'incident_date',
        'location',
        'probability_score',
        'probability_note',
        'impact_score',
        'trigger',
        'by',
    ];

    protected $casts = [
        'year' => 'integer',
        'is_nihil' => 'boolean',
        'probability_score' => 'integer',
        'impact_score' => 'integer',
    ];

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'riskId' => $this->risk_id,
            'orgId' => $this->org_id,
            'year' => (int) $this->year,
            'triwulan' => $this->triwulan,
            'incidentName' => $this->incident_name,
            'isNihil' => (bool) $this->is_nihil,
            'incidentDate' => $this->incident_date ?? '',
            'location' => $this->location ?? '',
            'probabilityScore' => (int) $this->probability_score,
            'probabilityNote' => $this->probability_note ?? '',
            'impactScore' => (int) $this->impact_score,
            'trigger' => $this->trigger ?? '',
            'by' => $this->by,
        ];
    }
}
