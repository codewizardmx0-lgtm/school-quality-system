<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\CompletionRequest;
use App\Models\CycleParticipation;
use App\Models\Evaluation;
use App\Models\EvaluationCycle;
use App\Models\EvaluationResult;
use App\Models\EvaluationSubmission;
use App\Models\InternalReviewNote;
use App\Models\School;
use App\Models\SchoolEnrollmentMetric;
use App\Models\SchoolFacility;
use App\Models\SchoolStaffMetric;
use App\Models\ScoreLevel;
use App\Models\Standard;
use App\Models\StandardVersion;
use App\Models\SupervisionDeficiencyNote;
use App\Models\User;
use Database\Seeders\ProductionSimulationSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductionSimulationStateTest extends TestCase
{
    use DatabaseTransactions;

    protected static bool $seeded = false;
    protected static ?string $sqliteDbPath = null;

    public static function setUpBeforeClass(): void
    {
        parent::setUpBeforeClass();
        static::$sqliteDbPath = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'school_eval_sim_state_' . getmypid() . '.sqlite';
        if (file_exists(static::$sqliteDbPath)) {
            @unlink(static::$sqliteDbPath);
        }
        touch(static::$sqliteDbPath);
        static::$seeded = false;
    }

    public static function tearDownAfterClass(): void
    {
        if (static::$sqliteDbPath && file_exists(static::$sqliteDbPath)) {
            @unlink(static::$sqliteDbPath);
        }
        static::$sqliteDbPath = null;
        static::$seeded = false;
        parent::tearDownAfterClass();
    }

    protected function refreshApplication(): void
    {
        parent::refreshApplication();
        $this->app['config']->set('database.default', 'sqlite');
        $this->app['config']->set('database.connections.sqlite.database', static::$sqliteDbPath);
        DB::purge('sqlite');

        if (!static::$seeded) {
            $this->artisan('migrate', ['--force' => true]);
            $this->seed(ProductionSimulationSeeder::class);
            static::$seeded = true;
        }
    }

    protected function tearDown(): void
    {
        DB::disconnect('sqlite');
        parent::tearDown();
    }

    public function test_three_standard_versions_and_dynamic_score_levels_and_diff_log(): void
    {
        $v2024 = StandardVersion::where('version_no', 'v2024.1')->firstOrFail();
        $v2025 = StandardVersion::where('version_no', 'v2025.1')->firstOrFail();
        $v2026 = StandardVersion::where('version_no', 'v2026.1')->firstOrFail();

        $this->assertEquals('Archived', $v2024->status);
        $this->assertEquals('Active', $v2025->status);
        $this->assertEquals('Draft', $v2026->status);

        // كل إصدار يمتلك 4 مستويات تقدير مستقلة (12 إجمالاً للثلاثة)
        $this->assertEquals(4, ScoreLevel::where('standard_version_id', $v2024->version_id)->count());
        $this->assertEquals(4, ScoreLevel::where('standard_version_id', $v2025->version_id)->count());
        $this->assertEquals(4, ScoreLevel::where('standard_version_id', $v2026->version_id)->count());

        // التحقق من ربط نتائج الدورة الأولى بمستويات v2024.1 والدورة الثالثة بمستويات v2025.1 (وليس version_id=1 ثابت)
        $cycle1 = EvaluationCycle::where('version_id', $v2024->version_id)->firstOrFail();
        $cycle3 = EvaluationCycle::where('status', 'Active')->firstOrFail();

        $eval1 = Evaluation::where('cycle_id', $cycle1->cycle_id)->firstOrFail();
        $eval3 = Evaluation::where('cycle_id', $cycle3->cycle_id)->firstOrFail();

        $res1 = EvaluationResult::where('evaluation_id', $eval1->evaluation_id)->with('scoreDescriptor')->firstOrFail();
        $res3 = EvaluationResult::where('evaluation_id', $eval3->evaluation_id)->with('scoreDescriptor')->firstOrFail();

        $this->assertEquals($v2024->version_id, $res1->standard_version_id);
        $this->assertEquals($v2024->version_id, $res1->scoreDescriptor->standard_version_id);
        $this->assertEquals($v2025->version_id, $res3->standard_version_id);
        $this->assertEquals($v2025->version_id, $res3->scoreDescriptor->standard_version_id);

        // مجموع أوزان v2026.1 = 100% مع التوازن الثلاثي (رئيسي = فرعي = مؤشرات) وسجل الفروقات غير صفري
        $standards2026 = Standard::where('version_id', $v2026->version_id)->with('subStandards.indicators')->get();
        $this->assertEquals(100.00, round((float) $standards2026->sum('weight'), 2));
        foreach ($standards2026 as $std) {
            $subSum = round((float) $std->subStandards->sum('weight'), 2);
            $this->assertEquals(round((float) $std->weight, 2), $subSum, "توازن فرعيات المعيار {$std->code} في v2026.1");
            foreach ($std->subStandards as $sub) {
                $indSum = round((float) $sub->indicators->sum('weight'), 2);
                $this->assertEquals(round((float) $sub->weight, 2), $indSum, "توازن مؤشرات الفرعي {$sub->code} في v2026.1");
            }
        }

        $standardsManager = User::where('username', 'standards_manager_ministry')->firstOrFail();
        Sanctum::actingAs($standardsManager);

        $diffResponse = $this->getJson("/api/v1/standard-versions/{$v2026->version_id}/diff-log");
        $diffResponse->assertStatus(200);
        $diffs = $diffResponse->json('data.diffs') ?? [];
        $this->assertNotEmpty($diffs, 'يجب أن يحتوي سجل الفروقات لـ v2026.1 على تغييرات مقارنة بـ v2025.1');
    }

    public function test_three_cycles_thirty_participations_and_geographic_distribution(): void
    {
        $this->assertEquals(3, EvaluationCycle::count());
        $this->assertEquals(30, CycleParticipation::count());

        $cycle3 = EvaluationCycle::where('status', 'Active')->firstOrFail();
        $this->assertNull($cycle3->scope_governorate);

        $amanaCount = School::where('governorate', 'أمانة العاصمة')->count();
        $taizCount = School::where('governorate', 'محافظة تعز')->count();
        $this->assertEquals(6, $amanaCount);
        $this->assertEquals(4, $taizCount);

        // تغطية الإحصاءات المدرسية والمرافق لكل المدارس الـ 10 وسجل التدقيق (>25)
        $this->assertEquals(10, SchoolStaffMetric::distinct('school_id')->count('school_id'));
        $this->assertGreaterThanOrEqual(10, SchoolEnrollmentMetric::distinct('school_id')->count('school_id'));
        $this->assertEquals(10, SchoolFacility::distinct('school_id')->count('school_id'));
        $this->assertGreaterThanOrEqual(25, AuditLog::count());
    }

    public function test_supervisor_geographic_scope_enforcement(): void
    {
        $supervisorMinistry = User::where('username', 'supervisor_ministry')->firstOrFail();
        $supervisorTaiz = User::where('username', 'supervisor_taiz')->firstOrFail();

        // المشرف المركزي يرى جميع المدارس الـ 10 مع حالات خطط التحسين الدقيقة للمدرستين 1 و 2
        Sanctum::actingAs($supervisorMinistry);
        $ministryDash = $this->getJson('/api/v1/supervision/dashboard');
        $ministryDash->assertStatus(200);
        $ministrySchools = $ministryDash->json('data.schools') ?? [];
        $this->assertCount(10, $ministrySchools);

        $row1 = collect($ministrySchools)->firstWhere('schoolCode', 'SCH-AMANA-2026-001');
        $row2 = collect($ministrySchools)->firstWhere('schoolCode', 'SCH-AMANA-2026-002');
        $this->assertStringContainsString('قيد التنفيذ', (string) ($row1['improvementPlanStatus'] ?? ''));
        $this->assertEquals('مكتملة التنفيذ', $row2['improvementPlanStatus'] ?? '');

        // متابعة طلبات الاستكمال: المدرسة 6 تظهر بتصنيف «أُعيد رفعها للمراجعة»
        $tracker = $this->getJson('/api/v1/supervision/completion-requests');
        $tracker->assertStatus(200);
        $this->assertGreaterThanOrEqual(1, (int) ($tracker->json('data.summary.resubmittedRequests') ?? 0));
        $crSchool6 = collect($tracker->json('data.requests') ?? [])->firstWhere('schoolCode', 'SCH-TAIZ-2026-001');
        $this->assertNotNull($crSchool6);
        $this->assertTrue((bool) $crSchool6['isResubmitted']);
        $this->assertEquals('أُعيد رفعها للمراجعة', $crSchool6['statusDisplay']);

        // مشرف تعز يرى مدارس تعز الأربع فقط
        Sanctum::actingAs($supervisorTaiz);
        $taizDash = $this->getJson('/api/v1/supervision/dashboard');
        $taizDash->assertStatus(200);
        $taizSchools = $taizDash->json('data.schools') ?? [];
        $this->assertCount(4, $taizSchools);
        foreach ($taizSchools as $s) {
            $this->assertEquals('محافظة تعز', $s['governorate']);
        }

        // مشرف تعز يُمنع (403) من استعراض مدرسة في أمانة العاصمة
        $amanaSchool3 = School::where('identification_data', 'SCH-AMANA-2026-003')->firstOrFail();
        $this->getJson("/api/v1/schools/{$amanaSchool3->school_id}/tracking-log")
            ->assertStatus(403);
    }

    public function test_principal_review_is_optional_and_school_8_passes_preflight_and_submits(): void
    {
        $school3 = School::where('identification_data', 'SCH-AMANA-2026-003')->firstOrFail();
        $school4 = School::where('identification_data', 'SCH-TAIZ-2026-002')->firstOrFail();
        $cycle3 = EvaluationCycle::where('status', 'Active')->firstOrFail();

        $eval3 = Evaluation::where('cycle_id', $cycle3->cycle_id)->where('school_id', $school3->school_id)->firstOrFail();
        $eval4 = Evaluation::where('cycle_id', $cycle3->cycle_id)->where('school_id', $school4->school_id)->firstOrFail();

        $this->assertGreaterThan(0, InternalReviewNote::whereHas('report', fn ($q) => $q->where('evaluation_id', $eval3->evaluation_id))->count());
        $this->assertEquals(0, InternalReviewNote::whereHas('report', fn ($q) => $q->where('evaluation_id', $eval4->evaluation_id))->count());

        // مدير المدرسة ممنوع من الرفع النهائي (403)
        $principal8 = User::where('username', 'principal_school_8')->firstOrFail();
        Sanctum::actingAs($principal8);
        $this->postJson('/api/v1/evaluation-submissions/submit', [
            'password' => env('SEED_DEFAULT_PASSWORD'),
        ])->assertStatus(403);

        // مقيّم المدرسة 8 يجتاز فحص الجاهزية ويرفع التقييم دون الحاجة لمراجعة المدير
        $evaluator8 = User::where('username', 'evaluator_school_8')->firstOrFail();
        Sanctum::actingAs($evaluator8);

        $preflight = $this->getJson('/api/v1/evaluations/current/preflight-check');
        $preflight->assertStatus(200);
        $this->assertTrue((bool) $preflight->json('data.canSubmit'));

        $submit = $this->postJson('/api/v1/evaluation-submissions/submit', [
            'password' => env('SEED_DEFAULT_PASSWORD'),
        ]);
        $submit->assertStatus(200);
    }

    public function test_school_4_enforces_three_attempt_ceiling(): void
    {
        $school4 = School::where('identification_data', 'SCH-TAIZ-2026-002')->firstOrFail();
        $cycle3 = EvaluationCycle::where('status', 'Active')->firstOrFail();
        $eval4 = Evaluation::where('cycle_id', $cycle3->cycle_id)->where('school_id', $school4->school_id)->firstOrFail();

        $supervisorTaiz = User::where('username', 'supervisor_taiz')->firstOrFail();
        Sanctum::actingAs($supervisorTaiz);

        $ind = \App\Models\Indicator::whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $cycle3->version_id))->firstOrFail();

        $response = $this->postJson("/api/v1/evaluations/{$eval4->evaluation_id}/completion-requests", [
            'completion_deadline' => now()->addDays(5)->toDateString(),
            'items' => [
                [
                    'indicator_id'        => $ind->indicator_id,
                    'missing_description' => 'محاولة رابعة يفترض رفضها.',
                    'allowed_actions'     => ['upload_replace_evidence'],
                ],
            ],
        ]);

        $response->assertStatus(422);
    }

    public function test_school_5_partial_unlock_resolution_and_resubmission(): void
    {
        $evaluator5 = User::where('username', 'evaluator_school_5')->firstOrFail();
        Sanctum::actingAs($evaluator5);

        $current = $this->getJson('/api/v1/completion-requests/current');
        $current->assertStatus(200);
        $requestId = $current->json('data.requestId');
        $items = $current->json('data.flaggedItems') ?? [];
        $this->assertCount(4, $items);

        $actionsSeen = collect($items)->flatMap(fn ($it) => $it['allowedActions'] ?? [])->unique()->values()->all();
        foreach (['review_score', 'edit_justification', 'upload_replace_evidence', 'link_improvement_plan'] as $act) {
            $this->assertContains($act, $actionsSeen);
        }

        // التحقق من وجود SupervisionDeficiencyNote متزامنة
        $school5 = School::where('identification_data', 'SCH-AMANA-2026-004')->firstOrFail();
        $cycle3 = EvaluationCycle::where('status', 'Active')->firstOrFail();
        $eval5 = Evaluation::where('cycle_id', $cycle3->cycle_id)->where('school_id', $school5->school_id)->firstOrFail();
        $this->assertEquals(4, SupervisionDeficiencyNote::where('evaluation_id', $eval5->evaluation_id)->count());

        // منع إعادة الرفع قبل معالجة البنود
        $this->postJson("/api/v1/completion-requests/{$requestId}/resubmit", [
            'schoolNotes' => 'محاولة مبكرة',
        ])->assertStatus(422);

        // معالجة البنود الأربعة ثم إعادة الرفع
        foreach ($items as $item) {
            $itemId = $item['itemId'];
            $this->postJson("/api/v1/completion-request-items/{$itemId}/resolve", [
                'resolutionNotes' => 'تم الاستيفاء الكامل للبند.',
            ])->assertStatus(200);
        }

        $resubmit = $this->postJson("/api/v1/completion-requests/{$requestId}/resubmit", [
            'schoolNotes' => 'تمت معالجة كافة البنود الأربعة.',
        ]);
        $resubmit->assertStatus(200);
        $this->assertEquals('UnderReview', $resubmit->json('data.status'));
        $this->assertEquals(2, $resubmit->json('data.attemptNo'));
        $this->assertStringContainsString('-R1-', (string) $resubmit->json('data.trackingCode'));
    }

    public function test_school_6_supervisor_closes_resubmitted_completion_request(): void
    {
        $school6 = School::where('identification_data', 'SCH-TAIZ-2026-001')->firstOrFail();
        $cycle3 = EvaluationCycle::where('status', 'Active')->firstOrFail();
        $eval6 = Evaluation::where('cycle_id', $cycle3->cycle_id)->where('school_id', $school6->school_id)->firstOrFail();

        $req = CompletionRequest::whereHas('submission.report', fn ($q) => $q->where('evaluation_id', $eval6->evaluation_id))
            ->where('status', 'UnderReview')
            ->firstOrFail();

        $supervisorTaiz = User::where('username', 'supervisor_taiz')->firstOrFail();
        Sanctum::actingAs($supervisorTaiz);

        $close = $this->postJson("/api/v1/completion-requests/{$req->request_id}/close");
        $close->assertStatus(200);

        $req->refresh();
        $eval6->refresh();
        $this->assertEquals('Resolved', $req->status);
        $this->assertEquals('Completed', $eval6->status);
    }

    public function test_school_7_expired_deadline_blocks_until_extended_then_resubmits_r2(): void
    {
        $evaluator7 = User::where('username', 'evaluator_school_7')->firstOrFail();
        Sanctum::actingAs($evaluator7);

        $current = $this->getJson('/api/v1/completion-requests/current');
        $current->assertStatus(200);
        $requestId = $current->json('data.requestId');
        $itemId = $current->json('data.flaggedItems.0.itemId');

        // المهلة منتهية (-2 يوم) => رفض (422)
        $this->postJson("/api/v1/completion-request-items/{$itemId}/resolve", [
            'resolutionNotes' => 'محاولة بعد انتهاء المهلة',
        ])->assertStatus(422);

        // المشرف الإقليمي لتعز يمدد المهلة
        $supervisorTaiz = User::where('username', 'supervisor_taiz')->firstOrFail();
        Sanctum::actingAs($supervisorTaiz);
        $this->patchJson("/api/v1/completion-requests/{$requestId}/deadline", [
            'new_deadline' => now()->addDays(5)->toDateString(),
            'reason'       => 'تمديد مهلة الاستكمال لإتاحة الرفع.',
        ])->assertStatus(200);

        // الآن يتمكن المقيّم من الحل وإعادة الرفع إلى المحاولة الثالثة (R2)
        Sanctum::actingAs($evaluator7);
        $this->postJson("/api/v1/completion-request-items/{$itemId}/resolve", [
            'resolutionNotes' => 'تم الاستيفاء بعد التمديد.',
        ])->assertStatus(200);

        $resubmit = $this->postJson("/api/v1/completion-requests/{$requestId}/resubmit", [
            'schoolNotes' => 'إعادة رفع R2 بعد تمديد المهلة.',
        ]);
        $resubmit->assertStatus(200);
        $this->assertEquals(3, $resubmit->json('data.attemptNo'));
        $this->assertStringContainsString('-R2-', (string) $resubmit->json('data.trackingCode'));
    }

    public function test_school_10_overdue_flag_and_historical_comparison_across_versions(): void
    {
        $supervisorTaiz = User::where('username', 'supervisor_taiz')->firstOrFail();
        Sanctum::actingAs($supervisorTaiz);

        $dash = $this->getJson('/api/v1/supervision/dashboard');
        $dash->assertStatus(200);

        $school10 = School::where('identification_data', 'SCH-TAIZ-2026-004')->firstOrFail();
        $row10 = collect($dash->json('data.schools'))->firstWhere('schoolId', $school10->school_id);
        $this->assertNotNull($row10);
        $this->assertTrue((bool) ($row10['isDelayed'] ?? false), 'المدرسة 10 بنسبة رصد 25% في دورة منقضٍ منها 82% يجب أن تُوسم كمتأخرة (FR-SUP-15)');

        // المقارنة التاريخية عبر الإصدارين v2024.1 و v2025.1
        $school6 = School::where('identification_data', 'SCH-TAIZ-2026-001')->firstOrFail();
        $hist = $this->getJson("/api/v1/schools/{$school6->school_id}/historical-comparison?base_cycle=2024/2025&compare_cycle=2023/2024");
        $hist->assertStatus(200);
        $this->assertTrue((bool) $hist->json('data.hasPreviousCycle'));
        $this->assertNotEmpty($hist->json('data.standardsDeltas') ?? []);
    }
}
