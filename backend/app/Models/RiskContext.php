<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RiskContext extends Model
{
    protected $fillable = [
        'org_id',
        'year',
        'owner',
        'owner_position',
        'coordinator',
        'scope',
        'strategic_objective',
        'program',
        'business_process',
        'kpi',
        'internal_factors',
        'external_factors',
        'stakeholders',
        'regulations',
        'policies',
        'sop_refs',
        'status',
        'updated_at_iso',
    ];

    protected $casts = [
        'year' => 'integer',
    ];

    public function toFrontendArray(): array
    {
        return [
            'orgId' => $this->org_id,
            'year' => (int) $this->year,
            'owner' => $this->owner ?? '',
            'ownerPosition' => $this->owner_position ?? '',
            'coordinator' => $this->coordinator ?? '',
            'scope' => $this->scope ?? '',
            'strategicObjective' => $this->strategic_objective ?? '',
            'program' => $this->program ?? '',
            'businessProcess' => $this->business_process ?? '',
            'kpi' => $this->kpi ?? '',
            'internalFactors' => $this->internal_factors ?? '',
            'externalFactors' => $this->external_factors ?? '',
            'stakeholders' => $this->stakeholders ?? '',
            'regulations' => $this->regulations ?? '',
            'policies' => $this->policies ?? '',
            'sopRefs' => $this->sop_refs ?? '',
            'status' => $this->status ?? 'draft',
            'updatedAt' => $this->updated_at_iso ?? now()->toISOString(),
        ];
    }
}
