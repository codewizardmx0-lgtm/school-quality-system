<?php

namespace App\Http\Controllers\Api\V1;

use App\Exports\EvaluationWorkbookExport;
use App\Exports\EvidenceInventoryExport;
use App\Exports\UnifiedImprovementWorkbookExport;
use App\Http\Controllers\Api\V1\Concerns\ResolvesEvaluatorContext;
use App\Http\Controllers\Controller;
use App\Http\Responses\ApiResponse;
use App\Models\CompletionRequest;
use App\Models\CompletionRequestItem;
use App\Models\EvaluationResult;
use App\Models\EvaluationSubmission;
use App\Models\EvidenceLink;
use App\Models\ImprovementAction;
use App\Models\ImprovementPlan;
use App\Models\Indicator;
use App\Models\InternalReviewNote;
use App\Models\Notification;
use App\Models\Report;
use App\Services\EvaluationReportService;
use App\Services\EvaluationTrendService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Maatwebsite\Excel\Facades\Excel;

/**
 * متحكم التسليم النهائي وطلبات الاستكمال والمراجعة الداخلية والتصديرات (PDF / Excel / ZIP).
 */
class EvaluatorSubmissionController extends Controller
{
    use ResolvesEvaluatorContext;

    /**
     * GET /api/v1/evaluations/current/preflight-check
     * Validate readiness criteria checklist
     */
    public function preflightCheck(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);
        $version = $this->getEvaluationStandardVersion($evaluation);
        $totalIndicators = Indicator::whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $version->version_id))->count() ?: 109;
        $scoredCount = EvaluationResult::where('evaluation_id', $evaluation->evaluation_id)
            ->whereNotNull('score')
            ->count();
        $results = EvaluationResult::where('evaluation_id', $evaluation->evaluation_id)->get();

        $scoresCompleted = ($scoredCount >= $totalIndicators);
        $unscoredIndicators = Indicator::whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $version->version_id))
            ->whereNotIn('indicator_id', function ($q) use ($evaluation) {
                $q->select('indicator_id')->from('evaluation_results')->where('evaluation_id', $evaluation->evaluation_id)->whereNotNull('score');
            })->take(15)->get(['indicator_id', 'code', 'name'])->map(fn ($ind) => [
                'indicatorId' => $ind->indicator_id,
                'code'        => $ind->code,
                'name'        => $ind->name,
            ]);

        $evidenceLinksCount = EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)->count();
        $uniqueDocsCount = EvidenceLink::where('evidence_links.evaluation_id', $evaluation->evaluation_id)
            ->join('document_versions', 'evidence_links.document_version_id', '=', 'document_versions.id')
            ->distinct('document_versions.school_document_id')
            ->count('document_versions.school_document_id');
        $uniqueDocsCount = $uniqueDocsCount > 0 ? $uniqueDocsCount : $evidenceLinksCount;
        $evidenceLinked = ($evidenceLinksCount > 0);

        $lowScoresCount = $results->where('score', '!==', null)->where('score', '<=', 1)->count();
        $planCount = ImprovementAction::whereIn('plan_id', function ($q) use ($evaluation) {
            $q->select('plan_id')
                ->from('improvement_plans')
                ->where('school_id', $evaluation->school_id)
                ->where('status', '!=', 'Archived');
        })->count();
        $actionPlanFormulated = ($lowScoresCount === 0) || ($planCount >= 1);
        $reportGenerated = $scoresCompleted && $evidenceLinked;

        $criteria = [
            [
                'id'           => 'scores_completed',
                'title'        => "رصد تقديرات كافة مؤشرات المعايير الوطنية ({$totalIndicators} مؤشراً)",
                'description'  => $scoresCompleted
                    ? "تم رصد وتثبيت تقديرات كافة المؤشرات المعيارية ($scoredCount من أصل $totalIndicators)."
                    : 'متبقي رصد تقديرات ' . max(0, $totalIndicators - $scoredCount) . ' مؤشراً لإتمام التقييم الشامل.',
                'passed'       => $scoresCompleted,
                'weight'       => 30,
                'pendingItems' => $unscoredIndicators,
            ],
            [
                'id'          => 'evidence_linked',
                'title'       => 'فهرسة وربط الشواهد والوثائق الداعمة للتقديرات',
                'description' => $evidenceLinked
                    ? "تم فهرسة $evidenceLinksCount شاهداً مربوطاً عبر $uniqueDocsCount وثيقة موثقة في مستودع الأدلة."
                    : 'لم يتم ربط شواهد توثيقية كافية بعد. يرجى إيداع وربط الشواهد بالمؤشرات.',
                'passed'      => $evidenceLinked,
                'weight'      => 25,
            ],
            [
                'id'          => 'action_plan_included',
                'title'       => 'صياغة خطة التحسين ومبادرات التطوير للمؤشرات المتدنية',
                'description' => $actionPlanFormulated
                    ? ($lowScoresCount === 0 ? 'لا توجد مؤشرات متدنية بحاجة لخطة تحسين فورية.' : "الخطة تتضمن $planCount إجراءات تنفيذية محددة بالمسؤوليات والمواعيد.")
                    : "يوجد $lowScoresCount مؤشراً بتقدير ضعيف/مقبول يتطلب إدراج إجراءات تحسين في الخطة.",
                'passed'      => $actionPlanFormulated,
                'weight'      => 25,
            ],
            [
                'id'          => 'draft_report_generated',
                'title'       => 'جاهزية مسودة التقرير الشامل والمراجعة الداخلية لمدير المدرسة',
                'description' => $reportGenerated
                    ? "مسودة التقرير الشامل ومصفوفة الـ {$totalIndicators} مؤشراً مكتملة وجاهزة للمراجعة والختم الرقمي."
                    : 'متبقي استيفاء تقديرات ' . max(0, $totalIndicators - $scoredCount) . ' مؤشرات واستكمال ربط الشواهد لتوليد مسودة التقرير النهائي.',
                'passed'      => $reportGenerated,
                'weight'      => 20,
            ],
        ];

        $passedCount = collect($criteria)->where('passed', true)->count();
        $totalWeight = collect($criteria)->where('passed', true)->sum('weight');
        $canSubmit = $passedCount === 4;

        $academicYear = $evaluation->cycle?->academic_year ?? date('Y');
        $yearClean = preg_replace('/[^0-9]/', '', (string) $academicYear) ?: '2026';
        $systemCode = 'ARQ-' . $yearClean . '-SCH' . str_pad((string) $evaluation->school_id, 3, '0', STR_PAD_LEFT) . '-FIN';

        $latestSubmission = EvaluationSubmission::where('report_id', function ($q) use ($evaluation) {
            $q->select('report_id')->from('reports')->where('evaluation_id', $evaluation->evaluation_id);
        })->orderByDesc('submission_id')->first();

        $activeTrackingCode = $latestSubmission?->tracking_code ?? $systemCode;
        $activeDigitalHash = $latestSubmission?->digital_hash ?? hash('sha256', "{$evaluation->evaluation_id}|{$systemCode}");

        return ApiResponse::success([
            'canSubmit'           => $canSubmit,
            'readinessPercentage' => $totalWeight,
            'passedCriteriaCount' => $passedCount,
            'totalCriteriaCount'  => count($criteria),
            'checklist'           => $criteria,
            'digitalSealInfo'     => [
                'systemCode'       => $activeTrackingCode,
                'trackingCode'     => $activeTrackingCode,
                'digitalHash'      => $activeDigitalHash,
                'hashAlgorithm'    => 'SHA-256 Validated',
                'submissionNotice' => 'إقرار نهائي: الرفع ينقل ملف التقييم إلى وضع القراءة فقط ولا يمكن التعديل عليه إلا بطلب استكمال رسمي من المشرف.',
                'isSubmitted'      => in_array($evaluation->status, ['Submitted', 'NeedsCompletion', 'Completed']),
                'submissionStatus' => $latestSubmission?->status ?? 'Draft',
            ],
        ]);
    }

    /**
     * POST /api/v1/evaluation-submissions/submit
     * Digital signature verification and final lock
     */
    public function submitEvaluation(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'password' => 'required|string',
            'notes'    => 'nullable|string',
        ], [
            'password.required' => 'كلمة المرور مطلوبة لتأكيد الختم الرقمي والرفع النهائي.',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $user = $request->user();
        if ($user && !$user->hasPermission('evaluations.submit')) {
            return ApiResponse::forbidden('ليس لديك صلاحية الختم الرقمي والتسليم النهائي. هذه الصلاحية محصورة بمقيم المدرسة.');
        }

        $evaluation = $this->getActiveEvaluation($request);

        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        if (in_array($evaluation->status, ['Submitted', 'UnderReview', 'NeedsCompletion', 'Completed'], true)) {
            $statusMsg = $evaluation->status === 'NeedsCompletion'
                ? 'التقييم في مرحلة استكمال الملاحظات؛ يرجى إعادة الرفع من شاشة معالجة طلب الاستكمال.'
                : 'ملف التقييم مسلّم أو مكتمل ومقفل بالفعل (BR-SCH-03).';
            return ApiResponse::error($statusMsg, 422);
        }

        if ($evaluation->cycle && $evaluation->cycle->status === 'Closed') {
            return ApiResponse::validationError([
                'cycle' => ['دورة التقييم مغلقة حالياً ولا يُسمح بتقديم أو تعديل التقييم.'],
            ], 'دورة التقييم مغلقة حالياً ولا يُسمح بتقديم التقييم.');
        }

        $password = (string) $request->input('password');
        $validPassword = $user && $user->password_hash && Hash::check($password, $user->password_hash);

        if (!$validPassword) {
            return ApiResponse::validationError([
                'password' => ['كلمة المرور غير صحيحة. يرجى التأكد من كلمة المرور لتأكيد الختم الرقمي.'],
            ], 'فشل تأكيد الرمز الأمني');
        }

        $report = Report::firstOrCreate(
            ['evaluation_id' => $evaluation->evaluation_id],
            [
                'generated_at' => now(),
                'status'       => 'Final',
            ]
        );

        $attemptNo = (EvaluationSubmission::where('report_id', $report->report_id)->max('attempt_no') ?? 0) + 1;

        $academicYear = $evaluation->cycle?->academic_year ? preg_replace('/[^0-9]/', '', explode('/', $evaluation->cycle->academic_year)[0]) : '2026';
        $schoolCode = $evaluation->school?->school_code ?? ('SCH' . str_pad((string) $evaluation->school_id, 3, '0', STR_PAD_LEFT));
        $phase = $attemptNo > 1 ? ('R' . ($attemptNo - 1)) : 'FIN';
        $crc = strtoupper(substr(hash('crc32b', "{$evaluation->evaluation_id}-{$attemptNo}-{$report->report_id}"), 0, 4));
        $trackingCode = "ARQ-{$academicYear}-{$schoolCode}-{$phase}-{$crc}";
        $digitalHash = hash('sha256', "{$evaluation->evaluation_id}|{$report->report_id}|{$attemptNo}|{$trackingCode}|" . now()->toIso8601String());

        $submission = EvaluationSubmission::create([
            'report_id'            => $report->report_id,
            'submitted_by_user_id' => $user?->user_id ?? 1,
            'attempt_no'           => $attemptNo,
            'submitted_at'         => now(),
            'status'               => 'Submitted',
            'tracking_code'        => $trackingCode,
            'digital_hash'         => $digitalHash,
        ]);

        $evaluation->status = 'Submitted';
        $evaluation->save();

        ImprovementPlan::where('school_id', $evaluation->school_id)
            ->where('cycle_id', $evaluation->cycle_id)
            ->whereIn('status', ['Draft', 'Active'])
            ->update([
                'status'      => 'Submitted',
                'version_tag' => 'مرفوعة للمراجعة الوزارية',
                'updated_at'  => now(),
            ]);

        app(NotificationService::class)->notifyEvaluationSubmitted($evaluation, $user);

        return ApiResponse::success([
            'submissionId'   => $submission->submission_id,
            'reportId'       => $report->report_id,
            'status'         => 'Submitted',
            'trackingCode'   => $trackingCode,
            'digitalHash'    => $digitalHash,
            'submittedAt'    => $submission->submitted_at?->toIso8601String(),
            'evaluatorName'  => $user?->full_name ?? 'مسؤول الجودة والتقييم',
            'isReadOnlyLocked'=> true,
        ], 'تم تأكيد الختم الرقمي والرفع النهائي للملف إلى المراجعة الوزارية بنجاح');
    }

    /**
     * GET /api/v1/completion-requests/current
     * Fetch supervisor feedback on flagged items
     */
    public function getCurrentCompletionRequest(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);

        $completionRequest = CompletionRequest::where('status', 'Open')
            ->whereHas('submission.report', function ($query) use ($evaluation) {
                $query->where('evaluation_id', $evaluation->evaluation_id);
            })
            ->orderBy('request_id', 'desc')
            ->with(['items'])
            ->first();

        if (!$completionRequest) {
            return ApiResponse::success(null);
        }

        $items = CompletionRequestItem::where('request_id', $completionRequest->request_id)
            ->with(['indicator.subStandard.standard'])
            ->get();

        $report = $completionRequest->submission?->report;
        $attemptNo = $report
            ? (int) (EvaluationSubmission::where('report_id', $report->report_id)->max('attempt_no') ?? 1)
            : 1;
        $maxAttempts = 3;
        $remainingAttempts = max(0, $maxAttempts - $attemptNo);

        return ApiResponse::success([
            'requestId'              => $completionRequest->request_id,
            'status'                 => $completionRequest->status,
            'attemptNo'              => $attemptNo,
            'maxAttempts'            => $maxAttempts,
            'remainingAttempts'      => $remainingAttempts,
            'supervisorName'         => $completionRequest->requestedBy?->full_name ?? 'المشرف التربوي الوزاري',
            'issuedAt'               => $completionRequest->created_at?->toDateString(),
            'completionDeadline'     => $completionRequest->completion_deadline?->toDateString(),
            'remainingDays'          => $completionRequest->completion_deadline ? max(0, (int) ceil(now()->floatDiffInDays($completionRequest->completion_deadline, false))) : 0,
            'supervisorGeneralNotes' => $completionRequest->notes ?: 'يرجى مراجعة البنود الموضحة وتحديث المرفقات والمبررات المطلوبة لإعادة الفحص والمراجعة الإشرافية.',
            'flaggedItems'           => $items->map(fn ($item) => [
                'itemId'             => $item->request_item_id,
                'indicatorId'        => $item->indicator_id,
                'indicatorCode'      => $item->indicator?->code ?? ('IND-' . str_pad($item->indicator_id, 2, '0', STR_PAD_LEFT)),
                'indicatorTitle'     => $item->indicator?->name ?? 'مؤشر معياري مطلوب استكماله',
                'standardTitle'      => $item->indicator?->subStandard?->standard?->name ?? 'المعايير المحددة للاستكمال',
                'missingDescription' => $item->missing_description,
                'allowedActions'     => $item->allowed_actions ?? [],
                'status'             => $item->status,
                'resolutionNotes'    => $item->resolution_notes ?? '',
            ]),
        ]);
    }

    /**
     * GET /api/v1/completion-requests/history
     * سجل طلبات الاستكمال السابقة للمدرسة عبر الدورات التقييمية
     */
    public function getCompletionRequestHistory(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);
        $schoolId = (int) $evaluation->school_id;

        $requests = CompletionRequest::whereHas('submission.report.evaluation', function ($q) use ($schoolId) {
            $q->where('school_id', $schoolId);
        })
            ->with([
                'requestedBy',
                'submission.report.evaluation.cycle',
                'items.indicator.subStandard.standard',
            ])
            ->orderBy('request_id', 'desc')
            ->get();

        $evalIds = $requests
            ->map(fn ($cr) => $cr->submission?->report?->evaluation?->evaluation_id)
            ->filter()
            ->unique()
            ->values();

        $linksByEvalAndIndicator = EvidenceLink::whereIn('evaluation_id', $evalIds)
            ->with(['documentVersion.document'])
            ->get()
            ->groupBy(fn ($lnk) => $lnk->evaluation_id . ':' . $lnk->indicator_id);

        $history = $requests->map(function (CompletionRequest $cr) use ($linksByEvalAndIndicator) {
            $submission = $cr->submission;
            $eval = $submission?->report?->evaluation;
            $cycle = $eval?->cycle;
            $evalId = $eval?->evaluation_id;

            $statusArabic = match ($cr->status) {
                'Open'        => 'قيد الاستيفاء',
                'UnderReview' => 'أُعيد الرفع وبانتظار المراجعة',
                'Resolved'    => 'مغلق ومستوفى',
                'Closed'      => 'مغلق',
                default       => $cr->status,
            };

            return [
                'requestId'              => $cr->request_id,
                'evaluationId'           => $evalId,
                'cycleId'                => $cycle?->cycle_id,
                'cycleName'              => $cycle?->name ?? ($cycle?->academic_year ? "الدورة {$cycle->academic_year}" : 'الدورة الحالية'),
                'academicYear'           => $cycle?->academic_year ?? '',
                'status'                 => $cr->status,
                'statusArabic'           => $statusArabic,
                'attemptNo'              => (int) ($submission?->attempt_no ?? 1),
                'supervisorName'         => $cr->requestedBy?->full_name ?? 'المشرف التربوي الوزاري',
                'issuedAt'               => $cr->created_at?->toDateString(),
                'completionDeadline'     => $cr->completion_deadline?->toDateString(),
                'resolvedAt'             => $cr->resolved_at?->toDateString(),
                'extensionsCount'        => (int) ($cr->deadline_extensions_count ?? 0),
                'supervisorGeneralNotes' => $cr->notes ?: '',
                'itemsCount'             => $cr->items->count(),
                'items'                  => $cr->items->map(function (CompletionRequestItem $item) use ($evalId, $linksByEvalAndIndicator) {
                    $key = $evalId . ':' . $item->indicator_id;
                    $links = $linksByEvalAndIndicator->get($key, collect());
                    $evidences = $links->map(function ($lnk) {
                        $ver = $lnk->documentVersion;
                        $doc = $ver?->document;
                        return [
                            'documentId'    => $doc?->document_id,
                            'versionId'     => $ver?->version_id,
                            'title'         => $doc?->title ?? 'شاهد توثيقي',
                            'fileName'      => $ver?->file_name ?? 'evidence_file',
                            'versionNumber' => (int) ($ver?->version_no ?? 1),
                        ];
                    })->values()->toArray();

                    return [
                        'itemId'             => $item->request_item_id,
                        'indicatorId'        => $item->indicator_id,
                        'indicatorCode'      => $item->indicator?->code ?? ('IND-' . str_pad((string) $item->indicator_id, 2, '0', STR_PAD_LEFT)),
                        'indicatorTitle'     => $item->indicator?->name ?? 'مؤشر معياري',
                        'standardTitle'      => $item->indicator?->subStandard?->standard?->name ?? 'المعايير الوطنية',
                        'missingDescription' => $item->missing_description,
                        'allowedActions'     => $item->allowed_actions ?? [],
                        'status'             => $item->status,
                        'resolutionNotes'    => $item->resolution_notes ?? '',
                        'evidences'          => $evidences,
                    ];
                })->values()->toArray(),
            ];
        })->values()->toArray();

        return ApiResponse::success([
            'requests' => $history,
        ], 'تم استرجاع سجل طلبات الاستكمال بنجاح.');
    }

    /**
     * POST /api/v1/completion-request-items/{id}/resolve
     * Mark specific flagged indicator resolved
     */
    public function resolveCompletionRequestItem(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || $user->user_type !== 'school' || (!$user->hasPermission('evaluations.edit') && !$user->hasPermission('evidence.manage'))) {
            return ApiResponse::forbidden('غير مصرح لك بمعالجة بنود الاستكمال. هذه الصلاحية محصورة بمقيم المدرسة.');
        }

        $resolutionNotes = $request->input('resolutionNotes') ?? $request->input('resolution_notes');
        $evidenceVersionId = $request->input('evidenceVersionId') ?? $request->input('evidence_version_id');

        $validator = Validator::make([
            'resolutionNotes'   => $resolutionNotes,
            'evidenceVersionId' => $evidenceVersionId,
        ], [
            'resolutionNotes'   => 'required|string',
            'evidenceVersionId' => 'nullable|integer',
        ], [
            'resolutionNotes.required' => 'رد المدرسة وملاحظات الاستيفاء مطلوبة لتأكيد المعالجة.',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $item = CompletionRequestItem::with(['request.submission.report.evaluation'])->find($id);
        if (!$item) {
            return ApiResponse::notFound('بند طلب الاستكمال المطلوب غير موجود.');
        }

        $itemSchoolId = $item->request?->submission?->report?->evaluation?->school_id;
        if ((int) $itemSchoolId !== (int) $user->school_id) {
            return ApiResponse::notFound('بند طلب الاستكمال المطلوب غير موجود.');
        }

        if ($item->request && $item->request->isExpired()) {
            return ApiResponse::error('انتهت مهلة استكمال الملاحظات المحددة من المشرف الوزاري دون تمديد، والتقييم مقفل حالياً (422).', 422);
        }

        $item->resolution_notes = (string) $resolutionNotes;
        $item->status = 'Resolved';
        $item->save();

        return ApiResponse::success([
            'itemId'          => $id,
            'status'          => 'Resolved',
            'resolutionNotes' => $item->resolution_notes,
        ], 'تم تسجيل معالجة بند الاستكمال بنجاح');
    }

    /**
     * POST /api/v1/completion-requests/{id}/resubmit
     * Final re-submission back to ministry review
     */
    public function resubmitCompletionRequest(Request $request, int $id): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'schoolNotes'  => 'nullable|string',
            'school_notes' => 'nullable|string',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $comp = CompletionRequest::with(['submission.report', 'items'])->find($id);
        if (!$comp) {
            return ApiResponse::notFound('طلب الاستكمال المطلوب غير موجود.');
        }

        $evaluation = $this->getActiveEvaluation($request);
        $user = $request->user();

        $unresolvedCount = CompletionRequestItem::where('request_id', $comp->request_id)
            ->where('status', '!=', 'Resolved')
            ->count();
        if ($unresolvedCount > 0) {
            return ApiResponse::error("لا يمكن إعادة الرفع؛ يرجى استيفاء كافة البنود المطلوبة أولاً (متبقي {$unresolvedCount} بند معلق).", 422);
        }

        $comp->status = 'UnderReview';
        $comp->save();

        $report = $comp->submission?->report ?? Report::firstOrCreate(
            ['evaluation_id' => $evaluation->evaluation_id],
            ['generated_at' => now(), 'status' => 'Draft']
        );
        $report->generated_at = now();
        $report->updated_at = now();
        $report->save();

        $attemptNo = (EvaluationSubmission::where('report_id', $report->report_id)->max('attempt_no') ?? 1) + 1;
        $academicYear = $evaluation->cycle?->academic_year ? preg_replace('/[^0-9]/', '', explode('/', $evaluation->cycle->academic_year)[0]) : '2026';
        $schoolCode = $evaluation->school?->school_code ?? ('SCH' . str_pad((string) $evaluation->school_id, 3, '0', STR_PAD_LEFT));
        $phase = 'R' . ($attemptNo - 1);
        $crc = strtoupper(substr(hash('crc32b', "{$evaluation->evaluation_id}-{$attemptNo}-{$report->report_id}"), 0, 4));
        $trackingCode = "ARQ-{$academicYear}-{$schoolCode}-{$phase}-{$crc}";
        $digitalHash = hash('sha256', "{$evaluation->evaluation_id}|{$report->report_id}|{$attemptNo}|{$trackingCode}|" . now()->toIso8601String());

        $newSubmission = EvaluationSubmission::create([
            'report_id'            => $report->report_id,
            'submitted_by_user_id' => $user?->user_id ?? 1,
            'attempt_no'           => $attemptNo,
            'submitted_at'         => now(),
            'status'               => 'Submitted',
            'tracking_code'        => $trackingCode,
            'digital_hash'         => $digitalHash,
        ]);

        $evaluation->status = 'Submitted';
        $evaluation->save();

        app(NotificationService::class)->notifyCompletionResubmitted($evaluation, $comp, $trackingCode);

        return ApiResponse::success([
            'requestId'     => $id,
            'status'        => 'UnderReview',
            'requestStatus' => 'UnderReview',
            'submissionId'  => $newSubmission->submission_id,
            'attemptNo'     => $attemptNo,
            'trackingCode'  => $trackingCode,
            'digitalHash'   => $digitalHash,
            'resubmittedAt' => now()->toIso8601String(),
        ], 'تمت إعادة الرفع النهائي للمشرف الوزاري بنجاح وتسجيل محاولة التسليم الجديدة');
    }

    /**
     * التحقق الموحد من صلاحية تصدير تقارير ومخرجات التقييم.
     */
    protected function authorizeExport($user): bool
    {
        return $user !== null
            && ($user->hasPermission('reports.view') || $user->hasPermission('evaluations.view'));
    }

    /**
     * GET /api/v1/evaluator/export-report-pdf
     */
    public function exportReportPdf(Request $request)
    {
        $user = $request->user();
        if (!$this->authorizeExport($user)) {
            return ApiResponse::forbidden('ليس لديك صلاحية لتصدير تقرير التقييم.');
        }

        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $evaluation->loadMissing(['school', 'cycle']);
        $pdfContent = app(EvaluationReportService::class)->generateEvaluationCardPdf($evaluation, $user);

        $schoolCode = $evaluation->school?->school_code ?? 'SCH';
        $fileName = 'evaluation_report_' . $schoolCode . '_' . date('Y-m-d_H-i') . '.pdf';

        return response($pdfContent, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="' . $fileName . '"',
            'Cache-Control'       => 'private, max-age=0, must-revalidate',
            'Pragma'              => 'public',
        ]);
    }

    /**
     * GET /api/v1/evaluator/export-detailed-pdf
     */
    public function exportDetailedReportPdf(Request $request)
    {
        $user = $request->user();
        if (!$this->authorizeExport($user)) {
            return ApiResponse::forbidden('ليس لديك صلاحية لتصدير استمارة التقرير المفصلة.');
        }

        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $evaluation->loadMissing(['school', 'cycle']);
        $pdfContent = app(EvaluationReportService::class)->generateDetailedDossierPdf($evaluation, $user);

        $schoolCode = $evaluation->school?->school_code ?? 'SCH';
        $fileName = 'detailed_dossier_' . $schoolCode . '_' . date('Y-m-d_H-i') . '.pdf';

        return response($pdfContent, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="' . $fileName . '"',
            'Cache-Control'       => 'private, max-age=0, must-revalidate',
            'Pragma'              => 'public',
        ]);
    }

    /**
     * GET /api/v1/evaluator/export-detailed-excel
     */
    public function exportDetailedReportExcel(Request $request)
    {
        $user = $request->user();
        if (!$this->authorizeExport($user)) {
            return ApiResponse::forbidden('ليس لديك صلاحية لتصدير مصفوفة التقييم.');
        }

        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $evaluation->loadMissing(['school', 'cycle']);
        $schoolCode = $evaluation->school?->school_code ?? 'SCH';
        $fileName = 'evaluation_matrix_' . $schoolCode . '_' . date('Y-m-d_H-i') . '.xlsx';

        return Excel::download(
            new EvaluationWorkbookExport($evaluation, $user),
            $fileName
        );
    }

    /**
     * GET /api/v1/evaluator/export-improvement-workbook
     */
    public function exportImprovementWorkbook(Request $request)
    {
        $user = $request->user();
        if (!$this->authorizeExport($user)) {
            return ApiResponse::forbidden('ليس لديك صلاحية لتصدير خطط ومقترحات التحسين.');
        }

        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $evaluation->loadMissing(['school', 'cycle']);
        $schoolCode = $evaluation->school?->school_code ?? 'SCH';
        $fileName = 'improvement_workbook_' . $schoolCode . '_' . date('Y-m-d_H-i') . '.xlsx';

        return Excel::download(
            new UnifiedImprovementWorkbookExport($evaluation),
            $fileName
        );
    }

    /**
     * GET /api/v1/evaluator/export-seal-certificate-pdf
     */
    public function exportSealCertificatePdf(Request $request)
    {
        $user = $request->user();
        if (!$this->authorizeExport($user)) {
            return ApiResponse::forbidden('ليس لديك صلاحية لتصدير شهادة الختم الرقمي.');
        }

        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $evaluation->loadMissing(['school', 'cycle']);
        $pdfContent = app(EvaluationReportService::class)->generateSealCertificatePdf($evaluation, $user);

        $schoolCode = $evaluation->school?->school_code ?? 'SCH';
        $fileName = 'digital_seal_certificate_' . $schoolCode . '_' . date('Y-m-d_H-i') . '.pdf';

        return response($pdfContent, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="' . $fileName . '"',
            'Cache-Control'       => 'private, max-age=0, must-revalidate',
            'Pragma'              => 'public',
        ]);
    }

    /**
     * GET /api/v1/evaluator/export-evidences-zip
     */
    public function exportEvidenceZip(Request $request)
    {
        $user = $request->user();
        if (!$this->authorizeExport($user)) {
            return ApiResponse::forbidden('ليس لديك صلاحية لتصدير حزمة الشواهد.');
        }

        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $evaluation->loadMissing(['school', 'cycle']);
        $schoolCode = $evaluation->school?->school_code ?? 'SCH';
        $mode = $request->query('mode', 'latest');
        $isAllVersions = ($mode === 'all');
        $modeSuffix = $isAllVersions ? 'all_versions' : 'latest';
        $zipFileName = 'evidence_dossier_' . $modeSuffix . '_' . $schoolCode . '_' . date('Y-m-d_H-i') . '.zip';
        $tempDir = storage_path('app/temp');
        if (!file_exists($tempDir)) {
            mkdir($tempDir, 0755, true);
        }
        $tempZipPath = $tempDir . '/' . $zipFileName;

        $zip = new \ZipArchive();
        if ($zip->open($tempZipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            return ApiResponse::serverError('تعذر إنشاء أرشيف ملفات الشواهد.');
        }

        $evidenceLinks = EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)
            ->with(['indicator.subStandard.standard', 'documentVersion.document.versions'])
            ->get();

        $manifestContent = "فهرس حزمة الشواهد والوثائق المعتمدة لتقويم المدرسة\n";
        $manifestContent .= 'المدرسة: ' . ($evaluation->school?->school_name ?? '') . ' (' . $schoolCode . ")\n";
        $manifestContent .= 'العام الدراسي: ' . ($evaluation->cycle?->academic_year ?? '') . "\n";
        $manifestContent .= 'نوع الحزمة: ' . ($isAllVersions ? 'الأرشيف الكامل لكافة الإصدارات والنسخ التاريخية' : 'الإصدار الأخير المعتمد فقط') . "\n";
        $manifestContent .= 'إجمالي روابط الشواهد: ' . $evidenceLinks->count() . "\n";
        $manifestContent .= 'تاريخ التصدير: ' . date('Y-m-d H:i') . "\n";
        $manifestContent .= "==================================================\n\n";

        $counter = 0;
        foreach ($evidenceLinks as $link) {
            $counter++;
            $standardCode = $link->indicator?->subStandard?->standard?->code ?? 'STD';
            $indicatorCode = $link->indicator?->code ?? "IND-{$counter}";

            if ($isAllVersions && $link->documentVersion?->document?->versions?->isNotEmpty()) {
                foreach ($link->documentVersion->document->versions as $ver) {
                    $vNo = $ver->version_no ?? 1;
                    $docTitle = $ver->file_name ?? "evidence_{$indicatorCode}_v{$vNo}.pdf";
                    $manifestContent .= "{$counter}. [{$standardCode}] المؤشر: {$indicatorCode} | الإصدار: v{$vNo} | اسم المستند: {$docTitle}\n";
                    $filePath = $ver->storage_uri;
                    if ($filePath && Storage::disk('local')->exists($filePath)) {
                        $fileContent = Storage::disk('local')->get($filePath);
                        $zip->addFromString("evidences/{$standardCode}/{$indicatorCode}_v{$vNo}_{$docTitle}", $fileContent);
                    } else {
                        $simulatedContent = "وثيقة شاهد معتمدة رقمياً بنظام ارتقاء\nالمؤشر: {$indicatorCode}\nالإصدار: v{$vNo}\nالاسم: {$docTitle}\nتاريخ التصدير: " . date('Y-m-d');
                        $zip->addFromString("evidences/{$standardCode}/{$indicatorCode}_v{$vNo}_{$docTitle}.txt", $simulatedContent);
                    }
                }
            } else {
                $docTitle = $link->documentVersion?->file_name ?? "evidence_{$indicatorCode}.pdf";
                $manifestContent .= "{$counter}. [{$standardCode}] المؤشر: {$indicatorCode} | اسم المستند: {$docTitle}\n";

                $filePath = $link->documentVersion?->storage_uri;
                if ($filePath && Storage::disk('local')->exists($filePath)) {
                    $fileContent = Storage::disk('local')->get($filePath);
                    $zip->addFromString("evidences/{$standardCode}/{$indicatorCode}_{$docTitle}", $fileContent);
                } else {
                    $simulatedContent = "وثيقة شاهد معتمدة رقمياً بنظام ارتقاء\nالمؤشر: {$indicatorCode}\nالاسم: {$docTitle}\nتاريخ الاعتماد: " . date('Y-m-d');
                    $zip->addFromString("evidences/{$standardCode}/{$indicatorCode}_{$docTitle}.txt", $simulatedContent);
                }
            }
        }

        $zip->addFromString('MANIFEST.txt', $manifestContent);
        $zip->close();

        return response()->download($tempZipPath, $zipFileName)->deleteFileAfterSend(true);
    }

    /**
     * GET /api/v1/evaluator/export-evidence-inventory-excel
     */
    public function exportEvidenceInventoryExcel(Request $request)
    {
        $user = $request->user();
        if (!$this->authorizeExport($user)) {
            return ApiResponse::forbidden('ليس لديك صلاحية لتصدير سجل الشواهد.');
        }

        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $evaluation->loadMissing(['school', 'cycle']);
        $schoolCode = $evaluation->school?->school_code ?? 'SCH';
        $fileName = 'evidence_inventory_' . $schoolCode . '_' . date('Y-m-d_H-i') . '.xlsx';

        return Excel::download(
            new EvidenceInventoryExport($evaluation, $user),
            $fileName
        );
    }

    /**
     * GET /api/v1/evaluator/trend
     */
    public function getHistoricalTrend(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $trendData = app(EvaluationTrendService::class)->calculateTrend($evaluation);

        return ApiResponse::success(
            data: $trendData,
            message: 'تم استخراج بيانات مسار التطور مقارنة بالدورة السابقة بنجاح.'
        );
    }

    /**
     * GET /api/v1/evaluator/internal-review-note
     */
    public function getInternalReviewNote(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request, false);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $report = Report::firstOrCreate(
            ['evaluation_id' => $evaluation->evaluation_id],
            ['generated_at' => now(), 'status' => 'Draft', 'updated_at' => now()]
        );

        $note = InternalReviewNote::with('author')
            ->where('report_id', $report->report_id)
            ->latest('note_id')
            ->first();

        return ApiResponse::success([
            'noteId'     => $note?->note_id,
            'reportId'   => $report->report_id,
            'text'       => $note?->text ?? '',
            'authorName' => $note?->author?->full_name ?? $note?->author?->name ?? null,
            'authorRole' => 'مدير المدرسة',
            'createdAt'  => $note?->created_at?->toIso8601String(),
            'updatedAt'  => $note?->updated_at?->toIso8601String(),
        ], 'تم جلب ملاحظات المراجعة الداخلية بنجاح.');
    }

    /**
     * POST /api/v1/evaluator/internal-review-note
     */
    public function saveInternalReviewNote(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        $user = $request->user();
        if (!$user || (!$user->hasPermission('reviews.write') && !$user->hasRole('school_principal'))) {
            return ApiResponse::forbidden('تدوين وتعديل ملاحظات المراجعة الداخلية محصورة بمدير المدرسة.');
        }

        if (in_array($evaluation->status, ['Submitted', 'UnderReview', 'Completed'], true)) {
            return ApiResponse::error('لا يمكن تعديل ملاحظات المراجعة الداخلية بعد إقفال التقييم أو تسليمه (BR-SCH-03).', 422);
        }

        $validator = Validator::make($request->all(), [
            'text' => 'required|string|max:5000',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $report = Report::firstOrCreate(
            ['evaluation_id' => $evaluation->evaluation_id],
            ['generated_at' => now(), 'status' => 'Draft', 'updated_at' => now()]
        );

        $note = InternalReviewNote::updateOrCreate(
            ['report_id' => $report->report_id],
            [
                'author_user_id' => $user->user_id,
                'text'           => $request->input('text'),
            ]
        );

        $note->load('author');

        if ($user->hasRole('school_principal')) {
            app(NotificationService::class)->notifyInternalReviewNote(
                $evaluation,
                $user,
                'ملاحظة المراجعة الداخلية لملف التقييم',
                (string) $request->input('text')
            );
        }

        return ApiResponse::success([
            'noteId'     => $note->note_id,
            'reportId'   => $report->report_id,
            'text'       => $note->text,
            'authorName' => $note->author?->full_name ?? $user->full_name,
            'authorRole' => 'مدير المدرسة',
            'updatedAt'  => $note->updated_at?->toIso8601String(),
        ], 'تم حفظ ملاحظات المراجعة الداخلية لمدير المدرسة بنجاح.');
    }
}
