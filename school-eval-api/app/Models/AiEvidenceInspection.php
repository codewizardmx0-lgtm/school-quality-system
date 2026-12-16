<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * نموذج نتيجة فحص الشاهد بالذكاء الاصطناعي الاستشاري (AiEvidenceInspection).
 *
 * يحفظ مخرجات المرحلة الأولى (Stage 1) معزولاً بالكامل عن درجات التقييم الرسمية (BR-AI-01).
 */
class AiEvidenceInspection extends Model
{
    use HasFactory;

    public const STATUS_COMPLIANT     = 'compliant';
    public const STATUS_PARTIAL       = 'partial';
    public const STATUS_NON_COMPLIANT = 'non_compliant';
    public const STATUS_UNREADABLE    = 'unreadable';

    protected $table = 'ai_evidence_inspections';
    protected $primaryKey = 'inspection_id';

    protected $fillable = [
        'school_id',
        'document_version_id',
        'indicator_id',
        'requested_by_user_id',
        'template_id',
        'ai_provider',
        'extracted_summary',
        'compliance_status',
        'compliance_score',
        'matched_elements',
        'missing_elements',
        'raw_response_meta',
        'inspected_at',
    ];

    protected function casts(): array
    {
        return [
            'school_id'            => 'integer',
            'document_version_id'  => 'integer',
            'indicator_id'         => 'integer',
            'requested_by_user_id' => 'integer',
            'compliance_score'     => 'integer',
            'matched_elements'     => 'array',
            'missing_elements'     => 'array',
            'raw_response_meta'    => 'array',
            'inspected_at'         => 'datetime',
            'created_at'           => 'datetime',
            'updated_at'           => 'datetime',
        ];
    }

    public function school(): BelongsTo
    {
        return $this->belongsTo(School::class, 'school_id', 'school_id');
    }

    public function documentVersion(): BelongsTo
    {
        return $this->belongsTo(DocumentVersion::class, 'document_version_id', 'id');
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class, 'indicator_id', 'indicator_id');
    }

    public function requestedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by_user_id', 'user_id');
    }
}
