<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MasterVersion extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'key',
        'name',
        'version',
        'effective_date',
        'status',
        'description',
        'editor',
    ];

    public function scopeLatestFirst($query)
    {
        return $query->orderByDesc('effective_date')->orderByDesc('created_at');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'key' => $this->key,
            'name' => $this->name,
            'version' => $this->version,
            'effectiveDate' => $this->effective_date,
            'status' => $this->status,
            'description' => $this->description ?? '',
            'editor' => $this->editor,
        ];
    }
}
