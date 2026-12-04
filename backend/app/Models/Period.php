<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Period extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'name',
        'year',
        'type',
        'label',
        'open_date',
        'close_date',
        'deadline',
        'status',
        'admin',
    ];

    protected $casts = [
        'year' => 'integer',
    ];

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'year' => (int) $this->year,
            'type' => $this->type,
            'label' => $this->label,
            'openDate' => $this->open_date,
            'closeDate' => $this->close_date,
            'deadline' => $this->deadline,
            'status' => $this->status,
            'admin' => $this->admin,
        ];
    }
}
