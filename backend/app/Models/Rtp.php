<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Rtp extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'risk_id',
        'strategy',
        'description',
        'output_indicator',
        'target',
        'pic',
        'start_date',
        'end_date',
        'budget',
        'expected_level',
        'approval_ref',
        'status',
    ];

    public function risk()
    {
        return $this->belongsTo(Risk::class, 'risk_id');
    }

    public function monitoringEntries()
    {
        return $this->hasMany(MonitoringEntry::class, 'rtp_id');
    }

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'riskId' => $this->risk_id,
            'strategy' => $this->strategy,
            'description' => $this->description,
            'outputIndicator' => $this->output_indicator,
            'target' => $this->target ?? '',
            'pic' => $this->pic,
            'startDate' => $this->start_date,
            'endDate' => $this->end_date,
            'budget' => $this->budget ?? '',
            'expectedLevel' => $this->expected_level,
            'approvalRef' => $this->approval_ref ?? '',
            'status' => $this->status,
        ];
    }
}
