<?php

namespace Tests\Feature;

use App\Models\CompletionRequest;
use App\Models\CompletionRequestItem;
use App\Models\Evaluation;
use App\Models\EvaluationCycle;
use App\Models\EvaluationSubmission;
use App\Models\ImprovementAction;
use App\Models\ImprovementArea;
use App\Models\ImprovementPlan;
use App\Models\Indicator;
use App\Models\Notification;
use App\Models\PlanImprovementArea;
use App\Models\Report;
use App\Models\Role;
use App\Models\School;
use App\Models\StandardVersion;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * اختبارات التحقق الشاملة لإصلاحات خطة الاختبار اليدوي (TC-SUP-01, TC-EVL-06, TC-EVL-09, TC-REV-02..06).
 */
class ManualQaRemediationTest extends TestCase
{
    use DatabaseTransactions;

    public function test_tc_sup_01_cycle_returns_real_version_no_and_notified_count(): void
    {
        $supervisor = User::where('username', 'supervisor_ministry')->first();
        if (!$supervisor) {
            $role = Role::firstOrCreate(['role_name' => 'ministry_supervisor'], ['description' => 'مشرف وزاري']);
            $supervisor = User::create([
                'username' => 'sup_qa_test_01',
                'full_name' => 'مشرف اختبار 01',
                'email' => 'sup_qa_01@moe.gov.ye',
                'password_hash' => bcrypt('password'),
                'user_type' => 'ministry',
                'status' => 'Active',
                'governorate' => null,
            ]);
            $supervisor->roles()->syncWithoutDetaching([$role->role_id => ['assigned_at' => now(), 'active' => 1]]);
        }

        // إغلاق الدورات النشطة في المحافظة المستهدفة لإتاحة إطلاق دورة جديدة نظيفة
        EvaluationCycle::where('status', 'Active')->update(['status' => 'Closed']);

        $version = StandardVersion::where('status', 'Active')->first()
            ?? StandardVersion::where('status', 'Approved')->first()
            ?? StandardVersion::firstOrFail();

        $school = School::where('status', 'Active')->firstOrFail();

        Sanctum::actingAs($supervisor);

        $activeVersionResp = $this->getJson('/api/v1/standard-versions/active');
        $activeVersionResp->assertStatus(200)
            ->assertJsonPath('data.versionNo', $version->version_no)
            ->assertJsonPath('data.versionNumber', $version->version_no);

        $launchResp = $this->postJson('/api/v1/evaluation-cycles', [
            'name' => 'دورة التحقق الميداني QA',
            'academic_year' => '2028/2029',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addMonths(2)->toDateString(),
            'target_governorate' => $school->governorate ?: 'أمانة العاصمة',
            'school_ids' => [$school->school_id],
        ]);

        $launchResp->assertStatus(201)
            ->assertJsonPath('data.version.versionNo', $version->version_no)
            ->assertJsonPath('data.version.versionNumber', $version->version_no)
            ->assertJsonStructure([
                'data' => ['cycleId', 'notified_count', 'notifiedCount', 'version' => ['versionNo', 'versionNumber']],
            ]);
    }

    public function test_tc_evl_09_exports_work_without_creating_empty_inprogress_evaluation_on_read(): void
    {
        $evaluator = User::where('username', 'quality_belqees')->firstOrFail();
        $school = School::findOrFail($evaluator->school_id);

        $existingEval = Evaluation::where('school_id', $school->school_id)->latest('evaluation_id')->firstOrFail();

        // إنشاء دورة نشطة ثانية جديدة لا تضم تقييماً للمدرسة للتحقق من عدم القفز إلى تقييم فارغ عند التصدير
        $version = StandardVersion::firstOrFail();
        $otherGov = ($school->governorate === 'محافظة تعز') ? 'محافظة إب' : 'محافظة تعز';
        $newerCycle = EvaluationCycle::create([
            'version_id' => $version->version_id,
            'academic_year' => '2029/2030',
            'name' => 'دورة أحدث لنطاق مختلف',
            'scope_governorate' => $otherGov,
            'start_date' => now()->toDateString(),
            'end_date' => now()->addMonth()->toDateString(),
            'status' => 'Active',
        ]);

        $beforeCount = Evaluation::where('school_id', $school->school_id)->count();

        Sanctum::actingAs($evaluator);

        $pdfResp = $this->get("/api/v1/evaluator/export-report-pdf?evaluationId={$existingEval->evaluation_id}");
        $pdfResp->assertStatus(200);
        $this->assertStringStartsWith('%PDF-', $pdfResp->getContent());

        $excelResp = $this->get("/api/v1/evaluator/export-detailed-excel?evaluationId={$existingEval->evaluation_id}");
        $excelResp->assertStatus(200);

        $zipResp = $this->get("/api/v1/evaluator/export-evidences-zip?mode=latest&evaluationId={$existingEval->evaluation_id}");
        $zipResp->assertStatus(200);

        $afterCount = Evaluation::where('school_id', $school->school_id)->count();
        $this->assertEquals($beforeCount, $afterCount, 'Read/export endpoints must never auto-create empty evaluations.');
        $this->assertNotNull($newerCycle->cycle_id);
    }

    public function test_tc_evl_06_attach_evidence_file_to_improvement_action_and_return_in_plan(): void
    {
        Storage::fake('local');

        $evaluator = User::where('username', 'quality_belqees')->firstOrFail();
        $evaluation = Evaluation::where('school_id', $evaluator->school_id)->latest('evaluation_id')->firstOrFail();

        // التأكد من عدم قفل التقييم والعثور على دورة مفتوحة
        $evaluation->update(['status' => 'InProgress']);
        $cycle = EvaluationCycle::findOrFail($evaluation->cycle_id);
        $cycle->update(['status' => 'Active']);

        $indicator = Indicator::firstOrFail();
        $area = ImprovementArea::firstOrCreate(
            ['indicator_id' => $indicator->indicator_id],
            ['name' => 'مجال تطوير تجريبي', 'priority' => 'High', 'target_score' => 3]
        );

        $plan = ImprovementPlan::create([
            'cycle_id' => $cycle->cycle_id,
            'school_id' => $evaluator->school_id,
            'plan_type' => ImprovementPlan::TYPE_QUALITY_IMPROVEMENT,
            'version_number' => 1,
            'created_by_user_id' => $evaluator->user_id,
            'title' => 'خطة تحسين تجريبية',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addMonth()->toDateString(),
            'status' => 'Active',
        ]);

        PlanImprovementArea::firstOrCreate([
            'plan_id' => $plan->plan_id,
            'area_id' => $area->area_id,
        ]);

        $action = ImprovementAction::create([
            'plan_id' => $plan->plan_id,
            'area_id' => $area->area_id,
            'title' => 'تنفيذ ورشة عمل تطبيقية',
            'responsible_person_description' => 'فريق الجودة',
            'start_date' => now()->toDateString(),
            'due_date' => now()->addDays(15)->toDateString(),
            'status' => 'InProgress',
            'completion_percentage' => 50,
        ]);

        Sanctum::actingAs($evaluator);

        $file = UploadedFile::fake()->create('workshop_evidence.pdf', 120, 'application/pdf');
        $attachResp = $this->post("/api/v1/improvement-actions/{$action->action_id}/evidences", [
            'file' => $file,
            'title' => 'محضر الورشة التطبيقية',
        ]);

        $attachResp->assertStatus(200)
            ->assertJsonPath('data.actionId', $action->action_id)
            ->assertJsonPath('data.title', 'محضر الورشة التطبيقية');

        $planResp = $this->getJson("/api/v1/improvement-plans/current?plan_id={$plan->plan_id}");
        $planResp->assertStatus(200);
        $actions = collect($planResp->json('data.actions'));
        $matchedAction = $actions->firstWhere('actionId', $action->action_id);
        $this->assertNotNull($matchedAction);
        $this->assertNotEmpty($matchedAction['evidences']);
        $this->assertEquals('محضر الورشة التطبيقية', $matchedAction['evidences'][0]['title']);
    }

    public function test_tc_rev_02_and_03_completion_tracker_notifications_and_snake_camel_resolve(): void
    {
        $supervisor = User::where('username', 'supervisor_ministry')->firstOrFail();
        $evaluator = User::where('username', 'quality_belqees')->firstOrFail();
        $school = School::findOrFail($evaluator->school_id);
        $version = StandardVersion::firstOrFail();
        $indicator = Indicator::firstOrFail();

        // دورتان نشطتان مختلفتان للتحقق من عدم اختفاء طلب الدورة الأولى عند إطلاق دورة ثانية
        $cycleOld = EvaluationCycle::create([
            'version_id' => $version->version_id,
            'academic_year' => '2026/2027',
            'name' => 'دورة نشطة أولى',
            'scope_governorate' => $school->governorate,
            'start_date' => now()->subDays(10)->toDateString(),
            'end_date' => now()->addDays(20)->toDateString(),
            'status' => 'Active',
        ]);

        EvaluationCycle::create([
            'version_id' => $version->version_id,
            'academic_year' => '2027/2028',
            'name' => 'دورة نشطة ثانية أحدث',
            'scope_governorate' => 'محافظة لحج',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
            'status' => 'Active',
        ]);

        $evaluation = Evaluation::create([
            'school_id' => $school->school_id,
            'cycle_id' => $cycleOld->cycle_id,
            'created_by_user_id' => $evaluator->user_id,
            'status' => 'Submitted',
        ]);

        $report = Report::create([
            'evaluation_id' => $evaluation->evaluation_id,
            'status' => 'Submitted',
            'generated_at' => now(),
        ]);

        EvaluationSubmission::create([
            'report_id' => $report->report_id,
            'attempt_no' => 1,
            'submitted_by_user_id' => $evaluator->user_id,
            'submitted_at' => now(),
            'status' => 'Submitted',
        ]);

        Notification::where('recipient_user_id', $evaluator->user_id)->delete();

        // 1. إنشاء طلب الاستكمال من المشرف الوزاري
        Sanctum::actingAs($supervisor);
        $createResp = $this->postJson("/api/v1/evaluations/{$evaluation->evaluation_id}/completion-requests", [
            'completion_deadline' => now()->addDays(7)->toDateString(),
            'notes' => 'استيفاء المؤشر الناقص',
            'items' => [
                [
                    'indicator_id' => $indicator->indicator_id,
                    'missing_description' => 'يرجى إرفاق الشاهد الموثق',
                    'allowed_actions' => ['upload_replace_evidence'],
                ],
            ],
        ]);
        $createResp->assertStatus(201);
        $requestId = $createResp->json('data.request_id');
        $itemId = $createResp->json('data.items.0.request_item_id');

        // التحقق من وصول الإشعار لمقيّم المدرسة
        $this->assertTrue(
            Notification::where('recipient_user_id', $evaluator->user_id)
                ->where('type', 'completion_requested')
                ->where('related_entity_id', $requestId)
                ->exists(),
            'Notification must be sent to school evaluator upon completion request creation.'
        );

        // التحقق من ظهور الطلب في المتتبع رغم وجود دورة نشطة أخرى أحدث
        $trackerResp = $this->getJson('/api/v1/supervision/completion-requests');
        $trackerResp->assertStatus(200);
        $trackedIds = collect($trackerResp->json('data.requests'))->pluck('requestId')->all();
        $this->assertContains($requestId, $trackedIds);

        // 2. معالجة البند من المقيّم بصيغة snake_case (التي كانت تُرجع 422)
        Sanctum::actingAs($evaluator);
        $resolveResp = $this->postJson("/api/v1/completion-request-items/{$itemId}/resolve", [
            'resolution_notes' => 'تم رفع الشاهد المطلوب ومعالجة الملاحظة.',
        ]);
        $resolveResp->assertStatus(200)
            ->assertJsonPath('data.status', 'Resolved');

        $this->assertEquals('Resolved', CompletionRequestItem::find($itemId)?->status);
    }

    public function test_tc_rev_05_and_06_geo_scope_enforcement_analytics_pdf_and_same_year_cycle_id_comparison(): void
    {
        $roleSup = Role::firstOrCreate(['role_name' => 'ministry_supervisor'], ['description' => 'مشرف وزاري']);
        $centralSup = User::where('username', 'supervisor_ministry')->firstOrFail();

        $schoolAmana = School::where('governorate', 'أمانة العاصمة')->first()
            ?? School::create([
                'school_name' => 'مدرسة أمانة اختبارية',
                'school_type' => 'government',
                'educational_stage' => 'أساسي (1-9)',
                'governorate' => 'أمانة العاصمة',
                'educational_district' => 'التحرير',
                'status' => 'Active',
            ]);

        $schoolTaiz = School::where('governorate', 'محافظة تعز')->first()
            ?? School::create([
                'school_name' => 'مدرسة تعز اختبارية',
                'school_type' => 'government',
                'educational_stage' => 'ثانوي (10-12)',
                'governorate' => 'محافظة تعز',
                'educational_district' => 'المظفر',
                'status' => 'Active',
            ]);

        $regionalSup = User::firstOrCreate(
            ['username' => 'sup_regional_amana_qa'],
            [
                'full_name' => 'مشرف إقليمي أمانة',
                'email' => 'sup_reg_amana_qa@moe.gov.ye',
                'password_hash' => bcrypt('password'),
                'user_type' => 'ministry',
                'status' => 'Active',
                'governorate' => 'أمانة العاصمة',
            ]
        );
        $regionalSup->roles()->syncWithoutDetaching([$roleSup->role_id => ['assigned_at' => now(), 'active' => 1]]);

        // 1. اختبار العزل الجغرافي على الخادم (BR-GEN-03): منع المشرف الإقليمي من تمرير محافظة/مديرية خارج نطاقه
        Sanctum::actingAs($regionalSup);
        $forbiddenGov = $this->getJson('/api/v1/supervision/reports/analytics?governorate=' . urlencode($schoolTaiz->governorate));
        $forbiddenGov->assertStatus(403);

        if ($schoolTaiz->educational_district) {
            $forbiddenDir = $this->getJson('/api/v1/supervision/reports/analytics?directorate=' . urlencode($schoolTaiz->educational_district));
            $forbiddenDir->assertStatus(403);
        }

        // 2. المشرف العام يفلتر بالمحافظة والمديرية ويصدر PDF بنجاح
        Sanctum::actingAs($centralSup);
        $centralFiltered = $this->getJson('/api/v1/supervision/reports/analytics?governorate=' . urlencode($schoolAmana->governorate));
        $centralFiltered->assertStatus(200)
            ->assertJsonStructure([
                'data' => ['availableGovernorates', 'availableDirectorates'],
            ]);

        $pdfResp = $this->get('/api/v1/supervision/reports/analytics/pdf?governorate=' . urlencode($schoolAmana->governorate));
        $pdfResp->assertStatus(200);
        $this->assertStringStartsWith('%PDF-', $pdfResp->getContent());

        // 3. مقارنة دورتين بنفس العام الدراسي باستخدام cycle_id الفعلي دون خطأ 422
        $version = StandardVersion::firstOrFail();
        $c1 = EvaluationCycle::create([
            'version_id' => $version->version_id,
            'academic_year' => '2030/2031',
            'name' => 'الفصل الأول 2030',
            'scope_governorate' => $schoolAmana->governorate,
            'start_date' => now()->subMonths(4)->toDateString(),
            'end_date' => now()->subMonths(2)->toDateString(),
            'status' => 'Closed',
        ]);
        $c2 = EvaluationCycle::create([
            'version_id' => $version->version_id,
            'academic_year' => '2030/2031',
            'name' => 'الفصل الثاني 2030',
            'scope_governorate' => $schoolAmana->governorate,
            'start_date' => now()->subMonth()->toDateString(),
            'end_date' => now()->addMonth()->toDateString(),
            'status' => 'Active',
        ]);

        Evaluation::create([
            'school_id' => $schoolAmana->school_id,
            'cycle_id' => $c1->cycle_id,
            'created_by_user_id' => $centralSup->user_id,
            'status' => 'Completed',
        ]);
        Evaluation::create([
            'school_id' => $schoolAmana->school_id,
            'cycle_id' => $c2->cycle_id,
            'created_by_user_id' => $centralSup->user_id,
            'status' => 'InProgress',
        ]);

        $histSameYearResp = $this->getJson(
            "/api/v1/schools/{$schoolAmana->school_id}/historical-comparison?base_cycle={$c2->cycle_id}&compare_cycle={$c1->cycle_id}"
        );
        $histSameYearResp->assertStatus(200)
            ->assertJsonPath('data.hasPreviousCycle', true);
    }

    public function test_notification_lifecycle_for_supervisor_memo_internal_notes_and_review_completion(): void
    {
        $supervisor = User::where('username', 'supervisor_ministry')->firstOrFail();
        $evaluator = User::where('username', 'quality_belqees')->firstOrFail();
        $principal = User::where('username', 'principal_belqees')->first();
        $school = School::findOrFail($evaluator->school_id);

        Notification::whereIn('recipient_user_id', array_filter([
            $evaluator->user_id,
            $principal?->user_id,
            $supervisor->user_id,
        ]))->delete();

        // 1. إضافة مذكرة إشرافية مرئية للمدرسة -> يجب أن يصل إشعار supervisor_memo للمقيّم والمدير
        Sanctum::actingAs($supervisor);
        $memoResp = $this->postJson("/api/v1/schools/{$school->school_id}/supervisor-notes", [
            'memoType'          => 'مذكرة إشرافية',
            'subject'           => 'متابعة استيفاء الشواهد الميدانية',
            'details'           => 'يرجى استكمال شواهد المعيار الأول قبل انتهاء المهلة المحددة.',
            'isVisibleToSchool' => true,
        ]);
        $memoResp->assertStatus(200);
        $memoId = $memoResp->json('data.id');

        $this->assertTrue(
            Notification::where('recipient_user_id', $evaluator->user_id)
                ->where('type', 'supervisor_memo')
                ->where('related_entity_id', $memoId)
                ->exists(),
            'Visible supervisor memo must notify school_evaluator.'
        );

        if ($principal) {
            $this->assertTrue(
                Notification::where('recipient_user_id', $principal->user_id)
                    ->where('type', 'supervisor_memo')
                    ->where('related_entity_id', $memoId)
                    ->exists(),
                'Visible supervisor memo must notify school_principal.'
            );
        }

        // 2. إضافة مذكرة إشرافية داخلية غير مرئية للمدرسة -> يجب ألا يُرسل أي إشعار للمدرسة
        $hiddenResp = $this->postJson("/api/v1/schools/{$school->school_id}/supervisor-notes", [
            'memoType'          => 'مذكرة إشرافية',
            'subject'           => 'ملاحظة داخلية للمشرف فقط',
            'details'           => 'سجل داخلي غير مرئي للمدرسة.',
            'isVisibleToSchool' => false,
        ]);
        $hiddenResp->assertStatus(200);
        $hiddenId = $hiddenResp->json('data.id');

        $this->assertFalse(
            Notification::where('type', 'supervisor_memo')
                ->where('related_entity_id', $hiddenId)
                ->exists(),
            'Hidden supervisor memo must not notify school users.'
        );

        // 3. تدوين ملاحظة مراجعة داخلية من مدير المدرسة -> إشعار internal_review_note للمقيّم
        if ($principal) {
            $eval = Evaluation::where('school_id', $school->school_id)->latest('evaluation_id')->firstOrFail();
            $eval->update(['status' => 'InProgress']);
            $indicator = Indicator::firstOrFail();

            Sanctum::actingAs($principal);
            $noteResp = $this->postJson("/api/v1/evaluator/audit-hub/indicators/{$indicator->indicator_id}/review-note?evaluationId={$eval->evaluation_id}", [
                'text' => 'يرجى مراجعة صياغة المبرر وإرفاق المحضر الموقع.',
            ]);
            $noteResp->assertStatus(200);

            $this->assertTrue(
                Notification::where('recipient_user_id', $evaluator->user_id)
                    ->where('type', 'internal_review_note')
                    ->exists(),
                'Principal review note must notify school_evaluator.'
            );
        }
    }

    public function test_completion_request_history_school_scoped_tracker_and_close_resubmitted(): void
    {
        $supervisor = User::where('username', 'supervisor_ministry')->firstOrFail();
        $evaluator = User::where('username', 'quality_belqees')->firstOrFail();
        $school = School::findOrFail($evaluator->school_id);
        $version = StandardVersion::firstOrFail();
        $indicator = Indicator::firstOrFail();

        $cycle = EvaluationCycle::create([
            'version_id' => $version->version_id,
            'academic_year' => '2031/2032',
            'name' => 'دورة اختبار سجل الاستكمال والإغلاق',
            'scope_governorate' => $school->governorate,
            'start_date' => now()->subDays(5)->toDateString(),
            'end_date' => now()->addDays(25)->toDateString(),
            'status' => 'Active',
        ]);

        $evaluation = Evaluation::create([
            'school_id' => $school->school_id,
            'cycle_id' => $cycle->cycle_id,
            'created_by_user_id' => $evaluator->user_id,
            'status' => 'Submitted',
        ]);

        $report = Report::create([
            'evaluation_id' => $evaluation->evaluation_id,
            'status' => 'Submitted',
            'generated_at' => now(),
        ]);

        EvaluationSubmission::create([
            'report_id' => $report->report_id,
            'attempt_no' => 1,
            'submitted_by_user_id' => $evaluator->user_id,
            'submitted_at' => now(),
            'status' => 'Submitted',
        ]);

        // 1. إصدار طلب استكمال ثم معالجة البند وإعادة الرفع
        Sanctum::actingAs($supervisor);
        $createResp = $this->postJson("/api/v1/evaluations/{$evaluation->evaluation_id}/completion-requests", [
            'completion_deadline' => now()->addDays(7)->toDateString(),
            'notes' => 'مطلوب استكمال المؤشر قبل الإغلاق',
            'items' => [
                [
                    'indicator_id' => $indicator->indicator_id,
                    'missing_description' => 'يرجى إرفاق محضر المراجعة الموقّع',
                    'allowed_actions' => ['upload_replace_evidence'],
                ],
            ],
        ]);
        $createResp->assertStatus(201);
        $requestId = $createResp->json('data.request_id');
        $itemId = $createResp->json('data.items.0.request_item_id');

        Sanctum::actingAs($evaluator);
        $this->postJson("/api/v1/completion-request-items/{$itemId}/resolve", [
            'resolution_notes' => 'تم إرفاق محضر المراجعة الموقّع وتحديث المبرر.',
        ])->assertStatus(200);

        // محاكاة إعادة التسليم من المدرسة (UnderReview + محاولة ثانية)
        CompletionRequest::where('request_id', $requestId)->update(['status' => 'UnderReview']);
        $sub1 = EvaluationSubmission::where('report_id', $report->report_id)->where('attempt_no', 1)->firstOrFail();
        $sub1->update(['status' => 'NeedsCompletion']);
        $sub2 = EvaluationSubmission::create([
            'report_id' => $report->report_id,
            'attempt_no' => 2,
            'submitted_by_user_id' => $evaluator->user_id,
            'submitted_at' => now(),
            'status' => 'Submitted',
        ]);
        $evaluation->update(['status' => 'Submitted']);

        // 2. التحقق من نقطة نهاية سجل طلبات الاستكمال السابقة للمدرسة (History)
        $historyResp = $this->getJson("/api/v1/completion-requests/history?evaluation_id={$evaluation->evaluation_id}");
        $historyResp->assertStatus(200);
        $historyItem = collect($historyResp->json('data.requests'))->firstWhere('requestId', $requestId);
        $this->assertNotNull($historyItem);
        $this->assertEquals('UnderReview', $historyItem['status']);
        $this->assertEquals('تم إرفاق محضر المراجعة الموقّع وتحديث المبرر.', $historyItem['items'][0]['resolutionNotes']);

        // 3. التحقق من فلترة متتبع المشرف بالمدرسة وتوجيهه لأحدث محاولة إعادة رفع (Attempt 2)
        Sanctum::actingAs($supervisor);
        $trackerResp = $this->getJson("/api/v1/supervision/completion-requests?school_id={$school->school_id}");
        $trackerResp->assertStatus(200);
        $tracked = collect($trackerResp->json('data.requests'))->firstWhere('requestId', $requestId);
        $this->assertNotNull($tracked);
        $this->assertEquals($sub2->submission_id, $tracked['submissionId']);
        $this->assertEquals($cycle->start_date->toDateString(), $tracked['cycleStartDate']);
        $this->assertArrayHasKey('cycleRemainingDays', $tracked);
        $this->assertGreaterThanOrEqual(24, $tracked['cycleRemainingDays']);

        // 3.5 التحقق من أن مراجعة المحاولة الثانية (أو رابط المحاولة الأولى) ترجع طلب الاستكمال UnderReview
        $reviewSub2 = $this->getJson("/api/v1/evaluation-submissions/{$sub2->submission_id}/review");
        $reviewSub2->assertStatus(200)
            ->assertJsonPath('data.status', 'Submitted')
            ->assertJsonPath('data.openCompletionRequest.requestId', $requestId)
            ->assertJsonPath('data.openCompletionRequest.status', 'UnderReview');

        $reviewSub1 = $this->getJson("/api/v1/evaluation-submissions/{$sub1->submission_id}/review");
        $reviewSub1->assertStatus(200)
            ->assertJsonPath('data.submissionId', $sub2->submission_id)
            ->assertJsonPath('data.status', 'Submitted')
            ->assertJsonPath('data.openCompletionRequest.requestId', $requestId)
            ->assertJsonPath('data.openCompletionRequest.status', 'UnderReview');

        // 4. إغلاق طلب الاستكمال وإنهاء المراجعة (مكتمل) مع ملاحظة إشرافية
        $closeResp = $this->postJson("/api/v1/completion-requests/{$requestId}/close", [
            'supervisor_notes' => 'تم التحقق من الاستيفاء وإنهاء المراجعة.',
        ]);
        $closeResp->assertStatus(200);

        $this->assertEquals('Resolved', CompletionRequest::find($requestId)?->status);
        $this->assertEquals('Completed', Evaluation::find($evaluation->evaluation_id)?->status);
        $this->assertStringContainsString(
            'تم التحقق من الاستيفاء وإنهاء المراجعة.',
            (string) CompletionRequest::find($requestId)?->notes
        );
    }
}
