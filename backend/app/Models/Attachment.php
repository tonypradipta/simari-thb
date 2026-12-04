<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Attachment extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'name',
        'mime',
        'size',
        'description',
        'uploaded_at',
        'uploaded_by',
        'risk_id',
        'rtp_id',
        'org_id',
        'disk_path',
        'url',
    ];

    protected $casts = [
        'size' => 'integer',
    ];

    public function toFrontendArray(): array
    {
        $data = [
            'id' => $this->id,
            'name' => $this->name,
            'mime' => $this->mime,
            'size' => (int) $this->size,
            'description' => $this->description ?? '',
            'uploadedAt' => $this->uploaded_at,
            'uploadedBy' => $this->uploaded_by,
            'riskId' => $this->risk_id,
            'rtpId' => $this->rtp_id ?? '',
            'orgId' => $this->org_id,
        ];
        if ($this->url) {
            $data['url'] = $this->url;
        }
        return $data;
    }
}
