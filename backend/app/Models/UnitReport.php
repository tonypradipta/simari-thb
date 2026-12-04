<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UnitReport extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'org_id',
        'year',
        'status',
        'submitted_at',
        'checklist',
        'reviewer_notes',
        'revision_comments',
        'history',
        'changed_after_reopen',
    ];

    protected $casts = [
        'year' => 'integer',
        'checklist' => 'array',
        'history' => 'array',
        'changed_after_reopen' => 'boolean',
    ];

    public function toFrontendArray(): array
    {
        $data = [
            'id' => $this->id,
            'orgId' => $this->org_id,
            'year' => (int) $this->year,
            'status' => $this->status,
            'checklist' => $this->checklist ?? [],
            'reviewerNotes' => $this->reviewer_notes ?? '',
            'revisionComments' => $this->revision_comments ?? '',
            'history' => $this->history ?? [],
            'changedAfterReopen' => (bool) $this->changed_after_reopen,
        ];
        if ($this->submitted_at !== null) {
            $data['submittedAt'] = $this->submitted_at;
        }
        return $data;
    }
}
