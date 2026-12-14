<?php

namespace App\Services;

use App\Models\CompletionRequest;
use App\Models\Evaluation;
use App\Models\EvaluationCycle;
use App\Models\Notification;
use App\Models\School;
use App\Models\StandardVersion;
use App\Models\SupervisorNote;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * خدمة إدارة وبث الإشعارات النظامية (In-App Notification Service).
 *
 * تتولى توثيق وبث التنبيهات في سجل الإشعارات الدائم (FR-GEN-05) لجميع الفاعلين
 * عند وقوع الأحداث المحورية: إطلاق الدورات، بدء التقييمات، تسليم التقييمات، وتدوين الملاحظات.
 */
class NotificationService
{
    /**
     * إرسال إشعار لمستخدم فردي.
     */
    public function send(
        int $recipientUserId,
        string $title,
        string $message,
        string $type,
        string $relatedEntityType,
        int $relatedEntityId
    ): Notification {
        return Notification::create([
            'recipient_user_id'   => $recipientUserId,
            'title'               => $title,
            'message'             => $message,
            'type'                => $type,
            'related_entity_type' => $relatedEntityType,
            'related_entity_id'   => $relatedEntityId,
            'is_read'             => false,
            'created_at'          => now(),
        ]);
    }

    /**
     * إرسال إشعار لمجموعة من المستخدمين.
     */
    public function sendBulk(
        array|Collection $recipientUserIds,
        string $title,
        string $message,
        string $type,
        string $relatedEntityType,
        int $relatedEntityId
    ): void {
        $now = now();
        $records = [];

        foreach ($recipientUserIds as $userId) {
            $records[] = [
                'recipient_user_id'   => $userId,
                'title'               => $title,
                'message'             => $message,
                'type'                => $type,
                'related_entity_type' => $relatedEntityType,
                'related_entity_id'   => $relatedEntityId,
                'is_read'             => false,
                'created_at'          => $now,
            ];
        }

        if (!empty($records)) {
            Notification::insert($records);
        }
    }

    /**
     * إشعار مديري ومقيمي المدارس المشاركة عند إطلاق دورة تقييمية جديدة.
     *
     * @return array{notifiedSchoolsCount: int, notifiedRecipientsCount: int}
     */
    public function notifyCycleLaunched(EvaluationCycle $cycle): array
    {
        $schoolIds = $cycle->participations()->pluck('school_id')->toArray();
        if (empty($schoolIds)) {
            return ['notifiedSchoolsCount' => 0, 'notifiedRecipientsCount' => 0];
        }

        $recipients = User::whereIn('school_id', $schoolIds)
            ->where('status', 'Active')
            ->whereHas('roles', function ($q) {
                $q->whereIn('role_name', ['school_principal', 'school_evaluator']);
            })
            ->get(['user_id', 'school_id']);

        $userIds = $recipients->pluck('user_id')->unique()->values()->toArray();
        $notifiedSchoolsCount = $recipients->pluck('school_id')->filter()->unique()->count();

        $cycleName = $cycle->name ?? "الدورة التقييمية {$cycle->academic_year}";
        $title = 'إطلاق دورة تقييمية جديدة';
        $message = "تم إطلاق دورة التقييم المركزية «{$cycleName}» للعام الدراسي {$cycle->academic_year}. يمكن الآن للمدارس المشاركة بدء ملفات التقييم الذاتي.";

        $this->sendBulk($userIds, $title, $message, 'cycle_launched', 'evaluation_cycle', $cycle->cycle_id);

        return [
            'notifiedSchoolsCount'    => $notifiedSchoolsCount,
            'notifiedRecipientsCount' => count($userIds),
        ];
    }

    /**
     * إشعار مدير المدرسة والمشرفين الوزاريين عند بدء المقيّم لملف تقييم ذاتي جديد.
     */
    public function notifyEvaluationInitiated(Evaluation $evaluation, User $evaluator): void
    {
        $school = $evaluation->school;
        $cycle = $evaluation->cycle;
        $cycleName = $cycle?->name ?? "الدورة {$cycle?->academic_year}";
        $schoolName = $school?->school_name ?? 'المدرسة';

        // 1. إشعار مدير المدرسة
        $principals = User::where('school_id', $evaluation->school_id)
            ->where('status', 'Active')
            ->where('user_id', '!=', $evaluator->user_id)
            ->whereHas('roles', fn ($q) => $q->where('role_name', 'school_principal'))
            ->pluck('user_id')
            ->toArray();

        $principalTitle = 'بدء ملف تقييم ذاتي جديد';
        $principalMsg = "قام المقيّم {$evaluator->full_name} ببدء ملف التقييم الذاتي لمدرسة «{$schoolName}» ضمن دورة {$cycleName}.";
        $this->sendBulk($principals, $principalTitle, $principalMsg, 'evaluation_initiated', 'evaluation', $evaluation->evaluation_id);

        // 2. إشعار المشرفين الوزاريين
        $supervisors = User::where('status', 'Active')
            ->whereHas('roles', fn ($q) => $q->where('role_name', 'ministry_supervisor'))
            ->pluck('user_id')
            ->toArray();

        $supervisorTitle = 'بدء تقييم ذاتي لمدرسة';
        $supervisorMsg = "بدأت مدرسة «{$schoolName}» العمل على ملف التقييم الذاتي ضمن دورة {$cycleName}.";
        $this->sendBulk($supervisors, $supervisorTitle, $supervisorMsg, 'evaluation_initiated', 'evaluation', $evaluation->evaluation_id);
    }

    /**
     * إرجاع معرفات المشرفين الوزاريين المختصين جغرافياً بالمدرسة (المشرف العام أو مشرف نفس المحافظة).
     *
     * @return array<int, int>
     */
    protected function getScopedSupervisorIds(?School $school): array
    {
        $gov = $school?->governorate;

        return User::where('status', 'Active')
            ->whereHas('roles', fn ($q) => $q->where('role_name', 'ministry_supervisor'))
            ->when($gov, function ($q) use ($gov) {
                $q->where(function ($sub) use ($gov) {
                    $sub->whereNull('governorate')
                        ->orWhere('governorate', '')
                        ->orWhere('governorate', $gov);
                });
            }, function ($q) {
                $q->where(function ($sub) {
                    $sub->whereNull('governorate')->orWhere('governorate', '');
                });
            })
            ->pluck('user_id')
            ->unique()
            ->values()
            ->toArray();
    }

    /**
     * إرجاع معرفات مستخدمي المدرسة الفعّالين حسب الأدوار المطلوبة.
     *
     * @param array<int, string> $roles
     * @return array<int, int>
     */
    protected function getSchoolUserIds(int $schoolId, array $roles, ?int $excludeUserId = null): array
    {
        return User::where('school_id', $schoolId)
            ->where('status', 'Active')
            ->when($excludeUserId !== null, fn ($q) => $q->where('user_id', '!=', $excludeUserId))
            ->whereHas('roles', fn ($q) => $q->whereIn('role_name', $roles))
            ->pluck('user_id')
            ->unique()
            ->values()
            ->toArray();
    }

    /**
     * إشعار المشرفين الوزاريين ومدير المدرسة عند تقديم التقييم الذاتي المكتمل.
     */
    public function notifyEvaluationSubmitted(Evaluation $evaluation, ?User $evaluator = null): void
    {
        $evaluation->loadMissing(['school', 'cycle']);
        $school = $evaluation->school;
        $cycle = $evaluation->cycle;
        $schoolName = $school?->school_name ?? 'المدرسة';
        $cycleName = $cycle?->name ?? "الدورة {$cycle?->academic_year}";

        // إشعار المشرفين الوزاريين المختصين جغرافياً بالمدرسة
        $supervisors = $this->getScopedSupervisorIds($school);

        $title = 'تقديم التقييم الذاتي للمدرسة';
        $msg = "أكملت مدرسة «{$schoolName}» متطلبات التقييم الذاتي وقامت برفعه للمراجعة الإشرافية ضمن دورة {$cycleName}.";
        $this->sendBulk($supervisors, $title, $msg, 'evaluation_submitted', 'evaluation', $evaluation->evaluation_id);

        // إشعار مدير المدرسة إذا لم يكن هو من سلّم
        if ($evaluator) {
            $principals = $this->getSchoolUserIds($evaluation->school_id, ['school_principal'], $evaluator->user_id);

            $pMsg = "تم إكمال ورفع ملف التقييم الذاتي للمدرسة بنجاح إلى الإشراف الوزاري بواسطة {$evaluator->full_name}.";
            $this->sendBulk($principals, $title, $pMsg, 'evaluation_submitted', 'evaluation', $evaluation->evaluation_id);
        }
    }

    /**
     * إشعار مقيّم المدرسة عند تدوين مدير المدرسة لملاحظة مراجعة داخلية.
     */
    public function notifyInternalReviewNote(
        Evaluation $evaluation,
        User $author,
        string $contextLabel,
        string $noteText
    ): int {
        $evaluatorIds = $this->getSchoolUserIds(
            (int) $evaluation->school_id,
            ['school_evaluator'],
            (int) $author->user_id
        );

        if (empty($evaluatorIds)) {
            return 0;
        }

        $excerpt = mb_strlen(trim($noteText)) > 90
            ? mb_substr(trim($noteText), 0, 90) . '...'
            : trim($noteText);

        $title = 'ملاحظة مراجعة داخلية من مدير المدرسة';
        $message = "أضاف {$author->full_name} {$contextLabel}: «{$excerpt}».";

        $this->sendBulk(
            $evaluatorIds,
            $title,
            $message,
            'internal_review_note',
            'evaluation',
            $evaluation->evaluation_id
        );

        return count($evaluatorIds);
    }

    /**
     * إشعار مقيّم المدرسة ومديرها عند تسجيل مذكرة إشرافية مرئية للمدرسة (FR-SUP-08 / FR-SUP-16).
     */
    public function notifySupervisorMemo(SupervisorNote $note, School $school): int
    {
        if (!$note->is_visible_to_school) {
            return 0;
        }

        $recipientIds = $this->getSchoolUserIds(
            (int) $school->school_id,
            ['school_evaluator', 'school_principal']
        );

        if (empty($recipientIds)) {
            return 0;
        }

        $memoType = $note->memo_type ?: 'مذكرة إشرافية';
        $excerpt = mb_strlen(trim((string) $note->text)) > 90
            ? mb_substr(trim((string) $note->text), 0, 90) . '...'
            : trim((string) $note->text);

        $title = "{$memoType}: {$note->subject}";
        $message = "أضاف المشرف الوزاري {$memoType} لمدرسة «{$school->school_name}» — {$excerpt}";

        $this->sendBulk(
            $recipientIds,
            $title,
            $message,
            'supervisor_memo',
            'supervisor_note',
            (int) $note->note_id
        );

        return count($recipientIds);
    }

    /**
     * إشعار مقيّم المدرسة ومدير المدرسة عند إصدار طلب استكمال وزاري.
     */
    public function notifyCompletionRequestIssued(
        CompletionRequest $completionRequest,
        Evaluation $evaluation,
        int $itemsCount
    ): int {
        $recipientIds = $this->getSchoolUserIds(
            (int) $evaluation->school_id,
            ['school_evaluator', 'school_principal']
        );

        if (empty($recipientIds)) {
            return 0;
        }

        $deadlineStr = $completionRequest->completion_deadline
            ? $completionRequest->completion_deadline->format('Y-m-d')
            : 'غير محدد';
        $schoolName = $evaluation->school?->school_name ?? 'المدرسة';

        $title = 'طلب استكمال وزاري جديد';
        $message = "صدر طلب استكمال وزاري (#{$completionRequest->request_id}) لمدرسة «{$schoolName}» يتضمن {$itemsCount} بنود مطلوبة قبل تاريخ {$deadlineStr}.";

        $this->sendBulk(
            $recipientIds,
            $title,
            $message,
            'completion_requested',
            'completion_request',
            $completionRequest->request_id
        );

        return count($recipientIds);
    }

    /**
     * إشعار المشرف الوزاري المختص عند إعادة رفع مخرج المدرسة بعد الاستكمال.
     */
    public function notifyCompletionResubmitted(
        Evaluation $evaluation,
        CompletionRequest $completionRequest,
        string $trackingCode
    ): int {
        $evaluation->loadMissing('school');
        $school = $evaluation->school;
        $supervisorIds = $this->getScopedSupervisorIds($school);

        if ($completionRequest->issued_by_user_id) {
            $supervisorIds[] = (int) $completionRequest->issued_by_user_id;
        }
        $recipientIds = array_values(array_unique(array_filter($supervisorIds)));

        if (empty($recipientIds)) {
            return 0;
        }

        $schoolName = $school?->school_name ?? 'المدرسة';
        $title = 'إعادة رفع ملف التقييم بعد الاستكمال';
        $message = "أعادت مدرسة «{$schoolName}» رفع ملف التقييم بعد استيفاء بنود الاستكمال برمز التتبع {$trackingCode}.";

        $this->sendBulk(
            $recipientIds,
            $title,
            $message,
            'submission_reviewed',
            'evaluation',
            $evaluation->evaluation_id
        );

        return count($recipientIds);
    }

    /**
     * إشعار مقيّم المدرسة ومديرها عند تحديث حالة المخرج إلى قيد المراجعة أو مكتمل.
     */
    public function notifySubmissionStatusChanged(
        Evaluation $evaluation,
        string $newStatus,
        ?User $supervisor = null
    ): int {
        $recipientIds = $this->getSchoolUserIds(
            (int) $evaluation->school_id,
            ['school_evaluator', 'school_principal']
        );

        if (empty($recipientIds)) {
            return 0;
        }

        $evaluation->loadMissing('school');
        $schoolName = $evaluation->school?->school_name ?? 'المدرسة';
        $statusLabel = $newStatus === 'Completed' ? 'مكتمل المراجعة' : 'قيد المراجعة الإشرافية';
        $byText = $supervisor?->full_name ? " بواسطة {$supervisor->full_name}" : '';

        $title = "تحديث حالة ملف التقييم إلى «{$statusLabel}»";
        $message = $newStatus === 'Completed'
            ? "تم إنهاء المراجعة الإشرافية لملف تقييم مدرسة «{$schoolName}»{$byText} وتحديث حالته إلى مكتمل."
            : "انتقل ملف تقييم مدرسة «{$schoolName}»{$byText} إلى مرحلة المراجعة الإشرافية.";

        $this->sendBulk(
            $recipientIds,
            $title,
            $message,
            'submission_reviewed',
            'evaluation',
            $evaluation->evaluation_id
        );

        return count($recipientIds);
    }

    /**
     * إشعار المشرفين الوزاريين وكوادر المدارس عند تفعيل إصدار رسمي جديد للمعايير.
     */
    public function notifyStandardVersionActivated(StandardVersion $version): int
    {
        $recipientIds = User::where('status', 'Active')
            ->whereHas('roles', function ($q) {
                $q->whereIn('role_name', ['ministry_supervisor', 'school_evaluator', 'school_principal']);
            })
            ->pluck('user_id')
            ->unique()
            ->values()
            ->toArray();

        if (empty($recipientIds)) {
            return 0;
        }

        $versionLabel = $version->version_no ?: ('v' . $version->version_id);
        $title = "تفعيل الإصدار المعياري الرسمي ({$versionLabel})";
        $message = "تم تفعيل وثيقة المعايير الوطنية الرسمية «{$versionLabel}» من إدارة المعايير للعمل بها في الدورات التقييمية القادمة.";

        $this->sendBulk(
            $recipientIds,
            $title,
            $message,
            'version_activated',
            'standard_version',
            (int) $version->version_id
        );

        return count($recipientIds);
    }
}
