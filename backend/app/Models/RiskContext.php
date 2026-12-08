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
        'coordinator_position',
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
        'risk_appetite',
        'strategic_items',
        'business_process_items',
        'stakeholder_items',
        'status',
        'updated_at_iso',
    ];

    protected $casts = [
        'year' => 'integer',
        'strategic_items' => 'array',
        'business_process_items' => 'array',
        'stakeholder_items' => 'array',
    ];

    public function toFrontendArray(): array
    {
        return [
            'orgId' => $this->org_id,
            'year' => (int) $this->year,
            'owner' => $this->owner ?? '',
            'ownerPosition' => $this->owner_position ?? '',
            'coordinator' => $this->coordinator ?? '',
            'coordinatorPosition' => $this->coordinator_position ?? '',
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
            'riskAppetite' => $this->risk_appetite ?? '10',
            'strategicItems' => $this->strategic_items ?? [],
            'businessProcessItems' => $this->business_process_items ?? [],
            'stakeholderItems' => $this->stakeholder_items ?? [],
            'status' => $this->status ?? 'draft',
            'updatedAt' => $this->updated_at_iso ?? now()->toISOString(),
        ];
    }
}
