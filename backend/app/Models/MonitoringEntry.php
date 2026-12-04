<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MonitoringEntry extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'rtp_id',
        'report_date',
        'actual_date',
        'actual_result',
        'status',
        'obstacles',
        'effectiveness',
        'attachment_ids',
        'by',
    ];

    protected $casts = [
        'attachment_ids' => 'array',
    ];

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'rtpId' => $this->rtp_id,
            'reportDate' => $this->report_date,
            'actualDate' => $this->actual_date ?? '',
            'actualResult' => $this->actual_result,
            'status' => $this->status,
            'obstacles' => $this->obstacles ?? '-',
            'effectiveness' => $this->effectiveness,
            'attachmentIds' => $this->attachment_ids ?? [],
            'by' => $this->by,
        ];
    }
}
