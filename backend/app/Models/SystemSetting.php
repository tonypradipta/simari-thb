<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SystemSetting extends Model
{
    protected $fillable = [
        'fgd_respondents',
        'treated_assessment_enabled',
        'autosave_draft',
        'max_upload_mb',
        'spi_approval_required',
        'director_approval_required',
    ];

    protected $casts = [
        'fgd_respondents' => 'integer',
        'treated_assessment_enabled' => 'boolean',
        'autosave_draft' => 'boolean',
        'max_upload_mb' => 'integer',
        'spi_approval_required' => 'boolean',
        'director_approval_required' => 'boolean',
    ];

    public function toFrontendArray(): array
    {
        return [
            'fgdRespondents' => (int) $this->fgd_respondents,
            'treatedAssessmentEnabled' => (bool) $this->treated_assessment_enabled,
            'autosaveDraft' => (bool) $this->autosave_draft,
            'maxUploadMb' => (int) $this->max_upload_mb,
            'spiApprovalRequired' => (bool) $this->spi_approval_required,
            'directorApprovalRequired' => (bool) $this->director_approval_required,
        ];
    }
}
