<?php

namespace App\Http\Resources;

use App\Models\Evaluation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * مورد تحويل دورة التقييم إلى كائن JSON بنمط camelCase المعتمد.
 */
class EvaluationCycleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $schoolId = $user?->school_id;

        $isEnrolled = false;
        $evaluation = null;
        $canStart = false;

        if ($schoolId) {
            $isEnrolled = $this->participations()->where('school_id', $schoolId)->exists();
            $evaluation = Evaluation::where('cycle_id', $this->cycle_id)->where('school_id', $schoolId)->first();
            $today = now()->toDateString();
            $isDateValid = $today >= $this->start_date->toDateString() && $today <= $this->end_date->toDateString();
            $canStart = $isEnrolled && !$evaluation && $this->status === 'Active' && $isDateValid && $user->hasPermission('evaluations.create');
        }

        return [
            'cycleId'             => $this->cycle_id,
            'name'                => $this->name ?? "الدورة التقييمية {$this->academic_year}",
            'academicYear'        => $this->academic_year,
            'scopeGovernorate'    => $this->scope_governorate,
            'versionId'           => $this->version_id,
            'startDate'           => $this->start_date?->format('Y-m-d'),
            'endDate'             => $this->end_date?->format('Y-m-d'),
            'maxCompletionDays'   => (int) ($this->max_completion_days ?? 14),
            'status'              => $this->status,
            'createdAt'           => $this->created_at?->toIso8601ZuluString(),
            'updatedAt'           => $this->updated_at?->toIso8601ZuluString(),
            'version'             => $this->version ? [
                'versionId'     => $this->version->version_id,
                'versionNo'     => $this->version->version_no,
                'versionName'   => $this->version->source_description ?? $this->version->version_name ?? ('الإصدار الوطني ' . ($this->version->version_no ?? '')),
                'versionNumber' => $this->version->version_no ?? $this->version->version_number,
                'status'        => $this->version->status,
            ] : null,
            'participationsCount' => $this->participations()->count(),
            'evaluationsCount'    => $this->evaluations()->count(),
            'participatingSchools'=> $this->when(
                $user && ($user->hasRole('ministry_supervisor') || $user->hasRole('admin') || $user->hasPermission('cycles.manage') || $user->hasPermission('cycles.manage_local')),
                fn () => $this->schools->map(fn ($s) => [
                    'schoolId'    => $s->school_id,
                    'schoolName'  => $s->school_name,
                    'schoolCode'  => $s->school_code ?? $s->identification_data ?? "SCH-{$s->school_id}",
                    'stage'       => $s->educational_stage,
                    'governorate' => $s->governorate,
                    'district'    => $s->educational_district,
                    'enrolledAt'  => $s->pivot?->created_at?->toIso8601String() ?? $this->created_at?->toIso8601String(),
                ])
            ),
            'schoolContext'       => $schoolId ? [
                'isEnrolled'         => $isEnrolled,
                'evaluationId'       => $evaluation?->evaluation_id,
                'evaluationStatus'   => $evaluation?->status,
                'canStartEvaluation' => $canStart,
            ] : null,
        ];
    }
}
