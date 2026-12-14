<?php

namespace App\Http\Controllers\Api\V1\Concerns;

use App\Models\CycleParticipation;
use App\Models\Evaluation;
use App\Models\EvaluationCycle;
use App\Models\School;
use App\Models\StandardVersion;
use Illuminate\Http\Request;

/**
 * سمة مشتركة لاسترجاع التقييم النشط والإصدار المعياري المرجعي لبوابة المقيّم ومدير المدرسة.
 */
trait ResolvesEvaluatorContext
{
    /**
     * الحصول على التقييم الحالي للمدرسة والمستخدم.
     * عند تمرير $createIfMissing = false (مثل مسارات القراءة والتصدير) يُمنع إنشاء تقييم فارغ تلقائياً.
     */
    protected function getActiveEvaluation(Request $request, bool $createIfMissing = true): ?Evaluation
    {
        $user = $request->user();
        $schoolId = $user ? $user->school_id : null;

        if (!$schoolId) {
            abort(403, 'هذا المسار مخصص لحسابات المدارس المرتبطة بمدرسة محددة فقط.');
        }

        $requestedEvalId = $request->query('evaluationId')
            ?? $request->query('evaluation_id')
            ?? $request->header('X-Evaluation-Id');

        if ($requestedEvalId && is_numeric($requestedEvalId)) {
            return Evaluation::where('school_id', $schoolId)
                ->where('evaluation_id', (int) $requestedEvalId)
                ->first();
        }

        $school = School::find($schoolId);

        $requestedCycleId = $request->query('cycleId')
            ?? $request->query('cycle_id')
            ?? $request->header('X-Cycle-Id');

        if ($requestedCycleId && is_numeric($requestedCycleId)) {
            $evalInCycle = Evaluation::where('school_id', $schoolId)
                ->where('cycle_id', (int) $requestedCycleId)
                ->latest('evaluation_id')
                ->first();

            if ($evalInCycle || !$createIfMissing) {
                return $evalInCycle;
            }

            $cycle = EvaluationCycle::where('cycle_id', (int) $requestedCycleId)
                ->where('status', 'Active')
                ->first();

            if ($cycle) {
                return Evaluation::create([
                    'school_id'          => $schoolId,
                    'cycle_id'           => $cycle->cycle_id,
                    'created_by_user_id' => $user?->user_id ?? 1,
                    'status'             => 'InProgress',
                ]);
            }

            return null;
        }

        $activeCycles = EvaluationCycle::where('status', 'Active')
            ->where(function ($q) use ($school) {
                $q->whereNull('scope_governorate');
                if ($school && $school->governorate) {
                    $q->orWhere('scope_governorate', $school->governorate);
                }
            })
            ->orderByDesc('cycle_id')
            ->get();

        if ($activeCycles->isNotEmpty()) {
            $activeCycleIds = $activeCycles->pluck('cycle_id')->all();

            // تفضيل التقييم القائم بالفعل في أي دورة نشطة مطابقة لنطاق المدرسة
            $existingActiveEval = Evaluation::where('school_id', $schoolId)
                ->whereIn('cycle_id', $activeCycleIds)
                ->orderByDesc('cycle_id')
                ->orderByDesc('evaluation_id')
                ->first();

            if ($existingActiveEval) {
                return $existingActiveEval;
            }

            if (!$createIfMissing) {
                return Evaluation::where('school_id', $schoolId)
                    ->orderByDesc('evaluation_id')
                    ->first();
            }

            // عند الإنشاء الأولي: نختار الدورة التي تضم المدرسة في cycle_participations أو أحدث دورة مطابقة لا تحدد قائمة مشاركات أخرى
            $enrolledCycleId = CycleParticipation::where('school_id', $schoolId)
                ->whereIn('cycle_id', $activeCycleIds)
                ->orderByDesc('cycle_id')
                ->value('cycle_id');

            $targetCycleId = $enrolledCycleId;
            if (!$targetCycleId) {
                $eligibleCycle = $activeCycles->first(function (EvaluationCycle $cycle) {
                    return !CycleParticipation::where('cycle_id', $cycle->cycle_id)->exists();
                }) ?? $activeCycles->first();
                $targetCycleId = $eligibleCycle?->cycle_id;
            }

            if ($targetCycleId) {
                return Evaluation::create([
                    'school_id'          => $schoolId,
                    'cycle_id'           => $targetCycleId,
                    'created_by_user_id' => $user?->user_id ?? 1,
                    'status'             => 'InProgress',
                ]);
            }
        }

        $evaluation = Evaluation::where('school_id', $schoolId)
            ->orderByDesc('evaluation_id')
            ->first();

        if (!$evaluation && $createIfMissing) {
            $cycle = EvaluationCycle::where('status', 'Active')->first() ?? EvaluationCycle::first();
            if ($cycle) {
                $evaluation = Evaluation::create([
                    'school_id'          => $schoolId,
                    'cycle_id'           => $cycle->cycle_id,
                    'created_by_user_id' => $user?->user_id ?? 1,
                    'status'             => 'InProgress',
                ]);
            }
        }

        return $evaluation;
    }

    /**
     * Resolves the authoritative standard version for an evaluation.
     * Prioritizes the evaluation's cycle version, then Active version, then latest.
     */
    protected function getEvaluationStandardVersion(?Evaluation $evaluation): StandardVersion
    {
        if ($evaluation && $evaluation->cycle && $evaluation->cycle->version_id) {
            $version = StandardVersion::find($evaluation->cycle->version_id);
            if ($version) {
                return $version;
            }
        }

        $activeVersion = StandardVersion::where('status', StandardVersion::STATUS_ACTIVE)->orderBy('version_id', 'desc')->first();
        if ($activeVersion) {
            return $activeVersion;
        }

        return StandardVersion::orderBy('version_id', 'desc')->firstOrFail();
    }
}
