<?php

namespace App\Http\Controllers\Api\V1;

use App\Events\EvaluationSubmitted;
use App\Http\Controllers\Controller;
use App\Http\Responses\ApiResponse;
use App\Models\CompletionRequest;
use App\Models\CompletionRequestItem;
use App\Models\Evaluation;
use App\Models\EvaluationSubmission;
use App\Models\Report;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

/**
 * متحكم إدارة طلبات الاستكمال وسجل محاولات التسليم (U-03, U-11, U-29).
 *
 * يوفر إدارة دورة حياة الاستكمال بين المدرسة والإشراف الوزاري:
 * 1. إنشاء طلب استكمال بمهلة زمنية يحددها المشرف وبنود نواقص تفصيلية.
 * 2. استعراض قائمة وتفاصيل طلبات الاستكمال مع الفحص الآلي لحالة البنود.
 * 3. تمديد مهلة الاستكمال من قبل المشرف الوزاري حصراً.
 * 4. إعادة تقديم التقييم (resubmit) من قبل المدرسة بعد معالجة كافة البنود وداخل المهلة.
 * 5. الإغلاق النهائي للطلب والتقييم من قبل المشرف الوزاري.
 */
class CompletionRequestController extends Controller
{
    /**
     * إنشاء طلب استكمال جديد لملف تقييم من قِبل المشرف الوزاري.
     *
     * POST /api/v1/evaluations/{id}/completion-requests
     */
    public function store(Request $request, int $id): JsonResponse
    {
        $user = $request->user();

        // 1. التحقق من صلاحية المشرف الوزاري
        if ($user->user_type !== 'ministry' || (!$user->hasRole('ministry_supervisor') && !$user->hasPermission('completion.request') && !$user->hasPermission('supervision.review'))) {
            return ApiResponse::forbidden('غير مصرح لك بإنشاء طلب استكمال. هذه العملية مخصصة للمشرف الوزاري فقط.');
        }

        // 2. التحقق من وجود ملف التقييم
        $evaluation = Evaluation::with(['cycle', 'school'])->find($id);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم المطلوب غير موجود.');
        }

        // 2.ب التحقق من العزل الجغرافي للمشرف الوزاري (FR-SUP-02)
        if ($user->hasRole('ministry_supervisor') && !empty($user->governorate)) {
            $schoolGov = $evaluation->school?->governorate;
            if ($schoolGov && $schoolGov !== $user->governorate) {
                return ApiResponse::forbidden('غير مصرح: المدرسة تقع خارج النطاق الجغرافي المسند إليك (' . $user->governorate . ').');
            }
        }

        // 3. التحقق من حالة التقييم المؤهلة لطلب الاستكمال
        if ($evaluation->status === 'Completed') {
            return ApiResponse::validationError([
                'evaluation' => ['لا يمكن إنشاء طلب استكمال لتقييم مغلق ومكتمل نهائياً.'],
            ], 'لا يمكن إنشاء طلب استكمال لتقييم مكتمل.');
        }

        if ($evaluation->status === 'InProgress') {
            return ApiResponse::validationError([
                'evaluation' => ['لا يمكن إنشاء طلب استكمال لتقييم لم يتم تسليمه بعد وهو لا يزال قيد الإنجاز (InProgress).'],
            ], 'لا يمكن إنشاء طلب استكمال لتقييم قيد الإنجاز.');
        }

        $existingOpen = CompletionRequest::whereHas('submission.report', fn($q) => $q->where('evaluation_id', $evaluation->evaluation_id))
            ->where('status', 'Open')
            ->exists();
        if ($evaluation->status === 'NeedsCompletion' || $existingOpen) {
            return ApiResponse::validationError([
                'evaluation' => ['يوجد طلب استكمال مفتوح مسبقاً لهذا التقييم ويجب معالجته أو إغلاقه أولاً.'],
            ], 'يوجد طلب استكمال مفتوح مسبقاً لهذا التقييم.');
        }

        // 3.ب التحقق من سقف محاولات الاستكمال (attempt_no <= 3)
        $report = Report::where('evaluation_id', $evaluation->evaluation_id)->first();
        if ($report) {
            $latestSubmission = EvaluationSubmission::where('report_id', $report->report_id)
                ->orderBy('attempt_no', 'desc')
                ->first();

            if ($latestSubmission && (int) $latestSubmission->attempt_no >= 3) {
                return ApiResponse::validationError([
                    'attempt_no' => [
                        'تم بلوغ الحد الأقصى لمحاولات الاستكمال (3 محاولات). لا يمكن إصدار طلب استكمال جديد؛ يجب إكمال المراجعة الإشرافية وقفل المخرج وتثبيت التقييم.'
                    ],
                ], 'تم بلوغ الحد الأقصى لمحاولات الاستكمال المسموح بها (3 محاولات).');
            }
        }

        // 4. التحقق من صحة المدخلات
        $validator = Validator::make($request->all(), [
            'completion_deadline' => 'required|date|after:now',
            'notes' => 'nullable|string|max:2000',
            'items' => 'required|array|min:1',
            'items.*.indicator_id' => 'required|integer|exists:indicators,indicator_id',
            'items.*.missing_description' => 'required|string|max:1000',
            'items.*.evidence_link_id' => 'nullable|integer|exists:evidence_links,id',
            'items.*.allowed_actions' => 'nullable|array',
            'items.*.allowed_actions.*' => 'string|max:100',
        ], [
            'completion_deadline.required' => 'حقل مهلة الاستكمال (completion_deadline) إلزامي.',
            'completion_deadline.after' => 'يجب أن يكون تاريخ مهلة الاستكمال بعد الوقت الحالي.',
            'items.required' => 'يجب تحديد بند استكمال واحد على الأقل.',
            'items.min' => 'يجب تحديد بند استكمال واحد على الأقل.',
            'items.*.indicator_id.required' => 'معرف المؤشر (indicator_id) إلزامي لكل بند استكمال.',
            'items.*.missing_description.required' => 'وصف النقص المطلوب (missing_description) إلزامي لكل بند استكمال.',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        // 4.ب التحقق من قيد نهاية الدورة التقييمية وقيد سقف مهلة الاستكمال للدورة (FR-SUP-09, BR-MIN-02)
        $cycle = $evaluation->cycle;
        if ($cycle) {
            if ($cycle->end_date && Carbon::parse($request->input('completion_deadline'))->gt(Carbon::parse($cycle->end_date)->endOfDay())) {
                return ApiResponse::validationError([
                    'completion_deadline' => [
                        'مهلة الاستكمال لا يمكن أن تتجاوز تاريخ نهاية الدورة التقييمية (' . Carbon::parse($cycle->end_date)->format('Y/m/d') . '). يرجى تمديد الدورة أولاً أو تحديد مهلة تنتهي قبل إغلاقها.'
                    ],
                ], 'مهلة الاستكمال تتجاوز موعد إغلاق الدورة التقييمية.');
            }

            $maxDays = (int) ($cycle->max_completion_days ?? 14);
            $maxAllowedDate = now()->addDays($maxDays)->endOfDay();
            if (Carbon::parse($request->input('completion_deadline'))->gt($maxAllowedDate)) {
                return ApiResponse::validationError([
                    'completion_deadline' => [
                        "مهلة الاستكمال لا يمكن أن تتجاوز الحد الأقصى المعتمد في الدورة ({$maxDays} يوماً). يرجى تعديل المهلة أو تعديل الحد الأقصى من إعدادات الدورة."
                    ],
                ], 'مهلة الاستكمال تتجاوز الحد الأقصى المسموح به للدورة.');
            }
        }

        // 5. التنفيذ داخل Transaction
        $createdRequest = DB::transaction(function () use ($evaluation, $user, $request) {
            // ضمان وجود التقرير
            $report = Report::firstOrCreate(
                ['evaluation_id' => $evaluation->evaluation_id],
                [
                    'status' => 'Draft',
                    'generated_at' => now(),
                ]
            );

            // جلب آخر محاولة تسليم أو إنشاء المحاولة الأولى إذا لم تكن موجودة
            $latestSubmission = EvaluationSubmission::where('report_id', $report->report_id)
                ->orderBy('attempt_no', 'desc')
                ->first();

            if (!$latestSubmission) {
                $latestSubmission = EvaluationSubmission::create([
                    'report_id' => $report->report_id,
                    'attempt_no' => 1,
                    'submitted_by_user_id' => $evaluation->created_by_user_id ?? $user->user_id,
                    'submitted_at' => now(),
                    'status' => 'Submitted',
                ]);
            }

            // إنشاء طلب الاستكمال
            $completionRequest = CompletionRequest::create([
                'submission_id' => $latestSubmission->submission_id,
                'issued_by_user_id' => $user->user_id,
                'status' => 'Open',
                'completion_deadline' => $request->input('completion_deadline'),
                'notes' => $request->input('notes'),
                'deadline_extensions_count' => 0,
            ]);

            // إنشاء بنود طلب الاستكمال
            foreach ($request->input('items') as $item) {
                $completionRequest->items()->create([
                    'indicator_id' => $item['indicator_id'],
                    'evidence_link_id' => $item['evidence_link_id'] ?? null,
                    'missing_description' => $item['missing_description'],
                    'allowed_actions' => !empty($item['allowed_actions']) ? (array) $item['allowed_actions'] : ['upload_replace_evidence'],
                    'status' => 'pending',
                ]);
            }

            // تحديث حالة المحاولة والتقييم إلى NeedsCompletion
            $latestSubmission->update(['status' => 'NeedsCompletion']);
            $evaluation->update(['status' => 'NeedsCompletion']);

            return $completionRequest;
        });

        // تسجيل إنشاء طلب الاستكمال في سجل التدقيق
        app(\App\Services\AuditLoggerService::class)->log(
            action: 'completion.created',
            targetType: 'CompletionRequest',
            targetId: $createdRequest->request_id,
            oldValues: ['evaluation_status' => 'Submitted'],
            newValues: [
                'evaluation_id' => $evaluation->evaluation_id,
                'submission_id' => $createdRequest->submission_id,
                'deadline' => $createdRequest->completion_deadline?->toIso8601ZuluString() ?? (string) $createdRequest->completion_deadline,
                'items_count' => count($request->input('items')),
            ],
            userId: $user->user_id,
            schoolId: $evaluation->school_id
        );

        // إشعار مقيّم المدرسة ومدير المدرسة بطلب الاستكمال الجديد (FR-GEN-05 / TC-REV-02)
        $evaluation->loadMissing('school');
        app(\App\Services\NotificationService::class)->notifyCompletionRequestIssued(
            $createdRequest,
            $evaluation,
            count($request->input('items'))
        );

        $createdRequest->load(['items.indicator', 'items.evidenceLink', 'requestedBy', 'submission']);

        return ApiResponse::success(
            data: $createdRequest,
            message: 'تم إنشاء طلب الاستكمال وتحديد المهلة بنجاح ونقل التقييم إلى حالة NeedsCompletion.',
            status: 201
        );
    }

    /**
     * استعراض قائمة طلبات الاستكمال لتقييم محدد مع التحقق الصارم من العزل المؤسسي (القرار المعماري 9).
     *
     * GET /api/v1/evaluations/{id}/completion-requests
     */
    public function index(Request $request, int $id): JsonResponse
    {
        $user = $request->user();

        $evaluation = Evaluation::with('school')->find($id);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم المطلوب غير موجود.');
        }

        // عزل المدارس الصارم (القرار المعماري 9): إرجاع 404 إذا طلب مستخدم مدرسة تقييم مدرسة أخرى
        if ($user->user_type === 'school' && (int) $user->school_id !== (int) $evaluation->school_id) {
            return ApiResponse::notFound('ملف التقييم المطلوب غير موجود.');
        }

        if ($user->user_type === 'ministry' && !$user->hasPermission('evaluations.view') && !$user->hasPermission('supervision.review')) {
            return ApiResponse::forbidden('غير مصرح لك باستعراض طلبات الاستكمال.');
        }

        $requests = CompletionRequest::query()
            ->whereHas('submission.report', function ($q) use ($id) {
                $q->where('evaluation_id', $id);
            })
            ->with(['items.indicator', 'items.evidenceLink', 'requestedBy', 'submission'])
            ->orderBy('request_id', 'desc')
            ->get();

        // فحص وتحديث حالة البنود آلياً للطلبات المفتوحة
        foreach ($requests as $cr) {
            if ($cr->status === 'Open') {
                foreach ($cr->items as $item) {
                    if ($item->status !== 'rejected') {
                        $item->refreshResolutionStatus();
                    }
                }
            }
        }

        return ApiResponse::success(
            data: $requests,
            message: 'تم جلب طلبات الاستكمال بنجاح.'
        );
    }

    /**
     * استعراض تفاصيل طلب استكمال محدد.
     *
     * GET /api/v1/completion-requests/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $user = $request->user();

        $completionRequest = CompletionRequest::with([
            'items.indicator',
            'items.evidenceLink',
            'requestedBy',
            'submission.report.evaluation.school',
        ])->find($id);

        if (!$completionRequest) {
            return ApiResponse::notFound('طلب الاستكمال المطلوب غير موجود.');
        }

        $evaluation = $completionRequest->evaluation;

        // عزل المدارس الصارم: إرجاع 404 إذا طلب مستخدم مدرسة طلب مدرسة أخرى
        if ($user->user_type === 'school' && $evaluation && (int) $user->school_id !== (int) $evaluation->school_id) {
            return ApiResponse::notFound('طلب الاستكمال المطلوب غير موجود.');
        }

        // فحص وتحديث حالة البنود آلياً إذا كان الطلب مفتوحاً
        if ($completionRequest->status === 'Open') {
            foreach ($completionRequest->items as $item) {
                if ($item->status !== 'rejected') {
                    $item->refreshResolutionStatus();
                }
            }
        }

        $responseData = $completionRequest->toArray();
        $responseData['is_expired'] = $completionRequest->isExpired();

        return ApiResponse::success(
            data: $responseData,
            message: 'تم استرجاع تفاصيل طلب الاستكمال بنجاح.'
        );
    }

    /**
     * تمديد مهلة طلب الاستكمال (المشرف الوزاري حصراً).
     *
     * PATCH /api/v1/completion-requests/{id}/deadline
     */
    public function extendDeadline(Request $request, int $id): JsonResponse
    {
        $user = $request->user();

        // 1. المشرف الوزاري فقط
        if ($user->user_type !== 'ministry' || (!$user->hasRole('ministry_supervisor') && !$user->hasPermission('supervision.review'))) {
            return ApiResponse::forbidden('غير مصرح لك بتمديد المهلة. هذه العملية مخصصة للمشرف الوزاري فقط.');
        }

        $completionRequest = CompletionRequest::with(['submission.report.evaluation.school'])->find($id);
        if (!$completionRequest) {
            return ApiResponse::notFound('طلب الاستكمال المطلوب غير موجود.');
        }

        // التحقق من العزل الجغرافي للمشرف الوزاري (FR-SUP-02)
        $school = $completionRequest->submission?->report?->evaluation?->school ?? $completionRequest->evaluation?->school;
        if ($user->hasRole('ministry_supervisor') && !empty($user->governorate)) {
            if ($school && $school->governorate && $school->governorate !== $user->governorate) {
                return ApiResponse::forbidden('غير مصرح: المدرسة تقع خارج النطاق الجغرافي المسند إليك (' . $user->governorate . ').');
            }
        }

        if ($completionRequest->status !== 'Open') {
            return ApiResponse::validationError([
                'request' => ["لا يمكن تمديد مهلة لطلب بحالة ({$completionRequest->status}). التمديد متاح للطلبات المفتوحة فقط."],
            ], 'لا يمكن تمديد مهلة هذا الطلب.');
        }

        $validator = Validator::make($request->all(), [
            'new_deadline' => 'required|date',
            'reason' => 'nullable|string|max:1000',
        ], [
            'new_deadline.required' => 'حقل المهلة الجديدة (new_deadline) إلزامي.',
            'new_deadline.date' => 'صيغة تاريخ المهلة الجديدة غير صحيحة.',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $newDeadline = Carbon::parse($request->input('new_deadline'));
        $currentDeadline = $completionRequest->completion_deadline ? Carbon::parse($completionRequest->completion_deadline) : null;

        if ($currentDeadline && $newDeadline->lte($currentDeadline)) {
            return ApiResponse::validationError([
                'new_deadline' => ['يجب أن يكون تاريخ المهلة الجديد بعد تاريخ المهلة الحالي (' . $currentDeadline->toIso8601String() . ').'],
            ], 'يجب أن يكون تاريخ المهلة الجديد بعد تاريخ المهلة الحالي.');
        }

        // التحقق من قيد نهاية الدورة التقييمية (FR-SUP-09)
        $cycle = $completionRequest->submission?->report?->evaluation?->cycle ?? $completionRequest->evaluation?->cycle;
        if ($cycle && $cycle->end_date && $newDeadline->gt(Carbon::parse($cycle->end_date)->endOfDay())) {
            return ApiResponse::validationError([
                'new_deadline' => [
                    'مهلة التمديد لا يمكن أن تتجاوز تاريخ نهاية الدورة التقييمية (' . Carbon::parse($cycle->end_date)->format('Y/m/d') . '). يرجى تمديد الدورة أولاً أو تحديد مهلة تقع ضمن الدورة.'
                ],
            ], 'مهلة التمديد تتجاوز موعد إغلاق الدورة التقييمية.');
        }

        $reason = $request->input('reason');
        $completionRequest->completion_deadline = $newDeadline;
        $completionRequest->deadline_extended_at = now();
        $completionRequest->deadline_extensions_count = ((int) $completionRequest->deadline_extensions_count) + 1;
        $completionRequest->save();

        // تسجيل تمديد المهلة مع المبرر الإشرافي في سجل التدقيق (FR-SUP-11)
        app(\App\Services\AuditLoggerService::class)->log(
            action: 'completion.deadline_extended',
            targetType: 'CompletionRequest',
            targetId: $completionRequest->request_id,
            oldValues: ['completion_deadline' => $currentDeadline?->toIso8601ZuluString()],
            newValues: [
                'completion_deadline' => $newDeadline->toIso8601ZuluString(),
                'deadline_extensions_count' => $completionRequest->deadline_extensions_count,
                'extension_reason' => $reason,
            ],
            userId: $user->user_id,
            schoolId: $completionRequest->submission?->report?->evaluation?->school_id
        );

        return ApiResponse::success(
            data: [
                'requestId' => $completionRequest->request_id,
                'status' => $completionRequest->status,
                'completionDeadline' => $completionRequest->completion_deadline?->toIso8601ZuluString(),
                'deadlineExtendedAt' => $completionRequest->deadline_extended_at?->toIso8601ZuluString(),
                'deadlineExtensionsCount' => $completionRequest->deadline_extensions_count,
            ],
            message: 'تم تمديد مهلة طلب الاستكمال بنجاح.'
        );
    }

    /**
     * إعادة تقديم التقييم من المدرسة بعد استيفاء بنود الاستكمال وداخل المهلة.
     *
     * POST /api/v1/completion-requests/{id}/resubmit
     */
    public function resubmit(Request $request, int $id): JsonResponse
    {
        $user = $request->user();

        // 1. مستخدم المدرسة ومخول بتقديم التقييم حصراً
        if ($user->user_type !== 'school' || !$user->hasPermission('evaluations.submit')) {
            return ApiResponse::forbidden('غير مصرح لك بإعادة تسليم التقييم.');
        }

        $completionRequest = CompletionRequest::with(['items.indicator', 'submission.report.evaluation'])->find($id);
        if (!$completionRequest) {
            return ApiResponse::notFound('طلب الاستكمال المطلوب غير موجود.');
        }

        $evaluation = $completionRequest->evaluation;

        // عزل المدارس الصارم (القرار المعماري 9)
        if (!$evaluation || (int) $user->school_id !== (int) $evaluation->school_id) {
            return ApiResponse::notFound('طلب الاستكمال المطلوب غير موجود.');
        }

        // 2. التحقق من أن الطلب في حالة مفتوحة
        if ($completionRequest->status !== 'Open') {
            return ApiResponse::validationError([
                'request' => ["طلب الاستكمال ليس في حالة مفتوحة تقبل إعادة التقديم (الحالة الحالية: {$completionRequest->status})."],
            ], 'طلب الاستكمال غير قابل لإعادة التقديم.');
        }

        // 3. التحقق الصارم من سريان المهلة الزمانية
        if ($completionRequest->isExpired()) {
            return ApiResponse::validationError([
                'deadline' => ['انتهت مهلة استكمال الملاحظات المحددة من المشرف الوزاري دون تمديد، ولا يمكن إعادة تقديم التقييم (422).'],
            ], 'انتهت مهلة استكمال الملاحظات المحددة من المشرف الوزاري دون تمديد، ولا يمكن إعادة تقديم التقييم (422).');
        }

        // 3.ب التحقق من سقف محاولات التسليم (attempt_no <= 3)
        $reportForCap = $completionRequest->submission?->report;
        if ($reportForCap) {
            $currentMaxAttempt = (int) (EvaluationSubmission::where('report_id', $reportForCap->report_id)->max('attempt_no') ?? 1);
            if ($currentMaxAttempt >= 3) {
                return ApiResponse::validationError([
                    'attempt_no' => ['تم بلوغ الحد الأقصى لمحاولات التسليم والاستكمال (3 محاولات). لا يمكن إعادة التقديم مجدداً.'],
                ], 'تم بلوغ الحد الأقصى لمحاولات التسليم المسموح بها (3 محاولات).');
            }
        }

        // 4. التحقق الصارم من معالجة كافة البنود (عدم وجود أي بند Pending أو Rejected)
        $unresolvedItems = [];
        foreach ($completionRequest->items as $item) {
            $item->refreshResolutionStatus();
            if (strtolower($item->status) !== 'resolved') {
                $unresolvedItems[] = [
                    'request_item_id' => $item->request_item_id,
                    'indicator_id' => $item->indicator_id,
                    'status' => $item->status,
                    'missing_description' => $item->missing_description,
                ];
            }
        }

        if (!empty($unresolvedItems)) {
            return ApiResponse::validationError([
                'unresolved_items' => $unresolvedItems,
            ], 'لا يمكن إعادة تقديم التقييم لوجود بنود استكمال لم يتم معالجتها واستيفاؤها بالكامل.');
        }

        // 5. التنفيذ داخل Transaction: تحديث لقطة التقرير وإنشاء محاولة جديدة ونقل الحالة إلى UnderReview و Submitted
        $resubmitResult = DB::transaction(function () use ($completionRequest, $evaluation, $user) {
            $report = $completionRequest->submission->report;
            if ($report) {
                $report->generated_at = now();
                $report->updated_at = now();
                $report->save();
            }
            $maxAttempt = EvaluationSubmission::where('report_id', $report->report_id)->max('attempt_no') ?? 1;
            $newAttemptNo = $maxAttempt + 1;

            $academicYear = $evaluation->cycle?->academic_year ? preg_replace('/[^0-9]/', '', explode('/', $evaluation->cycle->academic_year)[0]) : '2026';
            $schoolCode = $evaluation->school?->school_code ?? ('SCH' . str_pad((string)$evaluation->school_id, 3, '0', STR_PAD_LEFT));
            $phase = 'R' . ($newAttemptNo - 1);
            $crc = strtoupper(substr(hash('crc32b', "{$evaluation->evaluation_id}-{$newAttemptNo}-{$report->report_id}"), 0, 4));
            $trackingCode = "ARQ-{$academicYear}-{$schoolCode}-{$phase}-{$crc}";
            $digitalHash = hash('sha256', "{$evaluation->evaluation_id}|{$report->report_id}|{$newAttemptNo}|{$trackingCode}|" . now()->toIso8601String());

            $newSubmission = EvaluationSubmission::create([
                'report_id' => $report->report_id,
                'attempt_no' => $newAttemptNo,
                'submitted_by_user_id' => $user->user_id,
                'submitted_at' => now(),
                'status' => 'Submitted',
                'tracking_code' => $trackingCode,
                'digital_hash' => $digitalHash,
            ]);

            // حالة الطلب تنتقل إلى UnderReview
            $completionRequest->status = 'UnderReview';
            $completionRequest->save();

            // حالة التقييم تنتقل إلى Submitted
            $evaluation->status = 'Submitted';
            $evaluation->updated_at = now();
            $evaluation->save();

            event(new EvaluationSubmitted($evaluation, $user));

            return [
                'newSubmission' => $newSubmission,
                'attemptNo' => $newAttemptNo,
                'trackingCode' => $trackingCode,
                'digitalHash' => $digitalHash,
            ];
        });

        // تسجيل إعادة التسليم في سجل التدقيق
        app(\App\Services\AuditLoggerService::class)->log(
            action: 'completion.resubmitted',
            targetType: 'CompletionRequest',
            targetId: $completionRequest->request_id,
            oldValues: [
                'request_status' => 'Open',
                'evaluation_status' => 'NeedsCompletion',
            ],
            newValues: [
                'request_status' => 'UnderReview',
                'evaluation_status' => 'Submitted',
                'attempt_no' => $resubmitResult['attemptNo'],
                'submission_id' => $resubmitResult['newSubmission']->submission_id,
            ],
            userId: $user->user_id,
            schoolId: $evaluation->school_id
        );

        app(\App\Services\NotificationService::class)->notifyCompletionResubmitted(
            $evaluation,
            $completionRequest,
            $resubmitResult['trackingCode']
        );

        return ApiResponse::success(
            data: [
                'requestId' => $completionRequest->request_id,
                'requestStatus' => $completionRequest->status,
                'status' => $completionRequest->status,
                'evaluationStatus' => $evaluation->status,
                'newAttemptNo' => $resubmitResult['attemptNo'],
                'attemptNo' => $resubmitResult['attemptNo'],
                'trackingCode' => $resubmitResult['trackingCode'],
                'digitalHash' => $resubmitResult['digitalHash'],
                'submissionId' => $resubmitResult['newSubmission']->submission_id,
                'submittedAt' => $resubmitResult['newSubmission']->submitted_at?->toIso8601ZuluString(),
            ],
            message: "تمت إعادة تسليم ملف التقييم بنجاح ونقله إلى قيد المراجعة الإشرافية (محاولة رقم {$resubmitResult['attemptNo']})."
        );
    }

    /**
     * الإغلاق النهائي لطلب الاستكمال وإتمام التقييم بحالة مكتمل (المشرف الوزاري حصراً).
     *
     * POST /api/v1/completion-requests/{id}/close
     */
    public function close(Request $request, int $id): JsonResponse
    {
        $user = $request->user();

        // 1. المشرف الوزاري فقط
        if ($user->user_type !== 'ministry' || (!$user->hasRole('ministry_supervisor') && !$user->hasPermission('supervision.review'))) {
            return ApiResponse::forbidden('غير مصرح لك بإغلاق طلب الاستكمال. هذه العملية مخصصة للمشرف الوزاري فقط.');
        }

        $completionRequest = CompletionRequest::with(['submission.report.evaluation.school'])->find($id);
        if (!$completionRequest) {
            return ApiResponse::notFound('طلب الاستكمال المطلوب غير موجود.');
        }

        $evalSchool = $completionRequest->submission?->report?->evaluation?->school;
        if ($user->hasRole('ministry_supervisor') && !empty($user->governorate)) {
            if (!$evalSchool || $evalSchool->governorate !== $user->governorate) {
                return ApiResponse::forbidden('غير مصرح: المدرسة تقع خارج النطاق الجغرافي المسند إليك (' . $user->governorate . ').');
            }
        }

        if ($completionRequest->status === 'Resolved') {
            return ApiResponse::validationError([
                'request' => ['طلب الاستكمال مغلق ومحلول نهائياً مسبقاً.'],
            ], 'طلب الاستكمال مغلق ومحلول نهائياً مسبقاً.');
        }

        $supervisorNotes = trim((string) ($request->input('supervisor_notes') ?? $request->input('notes') ?? ''));

        DB::transaction(function () use ($completionRequest, $supervisorNotes) {
            // تحديث طلب الاستكمال إلى Resolved
            $completionRequest->status = 'Resolved';
            $completionRequest->resolved_at = now();
            if ($supervisorNotes !== '') {
                $existing = trim((string) ($completionRequest->notes ?? ''));
                $completionRequest->notes = $existing !== ''
                    ? $existing . "\n[ملاحظة الإغلاق]: " . $supervisorNotes
                    : $supervisorNotes;
            }
            $completionRequest->save();

            // تحديث التقييم إلى Completed
            $evaluation = $completionRequest->evaluation;
            if ($evaluation) {
                $evaluation->status = 'Completed';
                $evaluation->updated_at = now();
                $evaluation->save();
            }

            // تحديث التقرير إلى Final وآخر محاولة إلى Completed
            $report = $completionRequest->submission?->report;
            if ($report) {
                $report->status = 'Final';
                $report->save();

                EvaluationSubmission::where('report_id', $report->report_id)
                    ->orderBy('attempt_no', 'desc')
                    ->limit(1)
                    ->update(['status' => 'Completed']);
            }
        });

        // تسجيل إغلاق طلب الاستكمال في سجل التدقيق
        app(\App\Services\AuditLoggerService::class)->log(
            action: 'completion.closed',
            targetType: 'CompletionRequest',
            targetId: $completionRequest->request_id,
            oldValues: [
                'request_status' => 'UnderReview',
                'evaluation_status' => 'Submitted',
            ],
            newValues: [
                'request_status' => 'Resolved',
                'evaluation_status' => 'Completed',
            ],
            userId: $user->user_id,
            schoolId: $completionRequest->evaluation?->school_id
        );

        if ($completionRequest->evaluation) {
            app(\App\Services\NotificationService::class)->notifySubmissionStatusChanged(
                $completionRequest->evaluation,
                'Completed',
                $user
            );
        }

        return ApiResponse::success(
            data: [
                'requestId' => $completionRequest->request_id,
                'status' => 'Resolved',
                'resolvedAt' => $completionRequest->resolved_at?->toIso8601ZuluString(),
                'resolvedBy' => [
                    'userId' => $user->user_id,
                    'name' => $user->full_name,
                ],
                'evaluationStatus' => 'Completed',
            ],
            message: 'تم إغلاق طلب الاستكمال بنجاح وإتمام المراجعة لملف التقييم بحالة مكتمل (Completed).'
        );
    }
}
