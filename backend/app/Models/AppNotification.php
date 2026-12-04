<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AppNotification extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'ts',
        'title',
        'body',
        'href',
        'read',
        'audience',
    ];

    protected $casts = [
        'read' => 'boolean',
        'audience' => 'array',
    ];

    public function toFrontendArray(): array
    {
        return [
            'id' => $this->id,
            'ts' => $this->ts,
            'title' => $this->title,
            'body' => $this->body,
            'href' => $this->href,
            'read' => (bool) $this->read,
            'audience' => $this->audience,
        ];
    }
}
