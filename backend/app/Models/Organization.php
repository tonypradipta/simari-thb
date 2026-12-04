<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Organization extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'code',
        'name',
        'type',
        'parent_id',
        'active',
        'is_reporting_unit',
    ];

    protected $casts = [
        'active' => 'boolean',
        'is_reporting_unit' => 'boolean',
    ];

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'type' => $this->type,
            'parentId' => $this->parent_id,
            'active' => (bool) $this->active,
            'isReportingUnit' => (bool) $this->is_reporting_unit,
        ];
    }
}
