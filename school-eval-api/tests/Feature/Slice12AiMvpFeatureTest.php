<?php

namespace Tests\Feature;

use App\Models\AiEvidenceInspection;
use App\Models\DocumentVersion;
use App\Models\Evaluation;
use App\Models\EvaluationCycle;
use App\Models\EvaluationResult;
use App\Models\EvidenceLink;
use App\Models\Indicator;
use App\Models\IndicatorScoreDescriptor;
use App\Models\Role;
use App\Models\School;
use App\Models\SchoolDocument;
use App\Models\StandardVersion;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;
use ZipArchive;

/**
 * اختبارات المرحلة 1 (MVP) من الشريحة 12:
 * القالب STD-01-1 + المؤشر 2-1-1 + PiiSanitizer + Gemini/OpenAI-Compatible + Deterministic Fallback + التكامل مع المرحلة 2.
 */
class Slice12AiMvpFeatureTest extends TestCase
{
    use DatabaseTransactions;

    private User $evaluator;
    private User $principal;
    private User $otherEvaluator;
    private User $admin;
    private User $supervisor;
    private School $school;
    private School $otherSchool;
    private Evaluation $evaluation;
    private Indicator $pilotIndicator;
    private Indicator $nonPilotIndicator;
    private DocumentVersion $pilotVersion;

    protected function setUp(): void
    {
        parent::setUp();

        if (!StandardVersion::exists()) {
            $this->seed(DatabaseSeeder::class);
        }

        $this->school = School::create([
            'identification_data'  => 'SCH-SLICE12-TEST-01',
            'school_name'          => 'مدرسة النخبة النموذجية للتجربة',
            'educational_stage'    => 'ثانوي',
            'educational_district' => 'المظفر',
            'governorate'          => 'محافظة تعز',
            'status'               => 'Active',
        ]);

        $this->otherSchool = School::create([
            'identification_data'  => 'SCH-SLICE12-TEST-02',
            'school_name'          => 'مدرسة أخرى معزولة للاختبار',
            'educational_stage'    => 'أساسي',
            'educational_district' => 'التحرير',
            'governorate'          => 'أمانة العاصمة',
            'status'               => 'Active',
        ]);

        $this->evaluator = $this->createUserWithRole('s12_eval_1', 'أحمد سعيد المنصور', 'school', $this->school->school_id, 'school_evaluator');
        $this->principal = $this->createUserWithRole('s12_princ_1', 'مديرة المدرسة للاختبار', 'school', $this->school->school_id, 'school_principal');
        $this->otherEvaluator = $this->createUserWithRole('s12_eval_other', 'مقيم مدرسة أخرى', 'school', $this->otherSchool->school_id, 'school_evaluator');
        $this->admin = $this->createUserWithRole('s12_admin', 'أدمن النظام', 'system', null, 'admin');
        $this->supervisor = $this->createUserWithRole('s12_sup', 'مشرف تعز', 'ministry', null, 'ministry_supervisor', 'محافظة تعز');

        $version = StandardVersion::whereIn('status', ['Approved', 'Active'])->firstOrFail();
        $cycle = EvaluationCycle::firstOrCreate(
            ['academic_year' => '2025/2026', 'version_id' => $version->version_id],
            [
                'name'                => 'دورة اختبار شريحة 12',
                'status'              => 'Active',
                'start_date'          => now()->subMonth()->toDateString(),
                'end_date'            => now()->addMonth()->toDateString(),
                'max_completion_days' => 14,
            ]
        );

        $this->evaluation = Evaluation::create([
            'cycle_id'           => $cycle->cycle_id,
            'school_id'          => $this->school->school_id,
            'created_by_user_id' => $this->evaluator->user_id,
            'status'             => 'InProgress',
        ]);

        $this->pilotIndicator = Indicator::where('code', '2-1-1')
            ->whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $version->version_id))
            ->firstOrFail();

        $this->nonPilotIndicator = Indicator::where('code', '1-2-1')
            ->whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $version->version_id))
            ->firstOrFail();

        $doc = SchoolDocument::create([
            'school_id'          => $this->school->school_id,
            'title'              => 'الخطة العامة السنوية لمدرسة النخبة النموذجية للتجربة',
            'document_type'      => 'plan',
            'description'        => 'خطة شاملة مع محضر المشاركة المجتمعية وتوقيعات مجلس الآباء',
            'created_by_user_id' => $this->evaluator->user_id,
        ]);

        // إنشاء ملف نصي حقيقي يحتوي PII لاختبار PiiSanitizer والقراءة الفعلية
        $relPath = "test_slice12/plan_{$this->school->school_id}.txt";
        Storage::disk('local')->put(
            $relPath,
            "الخطة العامة السنوية للعمل التربوي في مدرسة النخبة النموذجية للتجربة\n"
            . "إعداد: أحمد سعيد المنصور | البريد: ahmad.mansour@example.ye | هاتف: +967771234567\n"
            . "المجالات المعتمدة: الإدارة المدرسية، المعلمون، الطلاب، الأنشطة، الجودة.\n"
            . "كشف وتوقيعات محضر المشاركة المجتمعية ومجلس الآباء.\n"
            . "مصفوفة الأهداف الإجرائية والأنشطة والمسؤول عن التنفيذ والفترة الزمنية واعتماد مدير المدرسة."
        );

        $this->pilotVersion = DocumentVersion::create([
            'school_id'          => $this->school->school_id,
            'school_document_id' => $doc->id,
            'version_no'         => 1,
            'is_current'         => true,
            'file_name'          => 'annual_plan_2026.txt',
            'storage_uri'        => $relPath,
            'file_size'          => 512,
            'mime_type'          => 'text/plain',
        ]);

        $desc = IndicatorScoreDescriptor::where('indicator_id', $this->pilotIndicator->indicator_id)->first();
        $result = EvaluationResult::create([
            'evaluation_id'       => $this->evaluation->evaluation_id,
            'indicator_id'        => $this->pilotIndicator->indicator_id,
            'score_descriptor_id' => $desc?->descriptor_id,
            'standard_version_id' => $version->version_id,
            'evaluator_user_id'   => $this->evaluator->user_id,
            'score'               => 3,
            'completion_status'   => 'Completed',
        ]);

        EvidenceLink::create([
            'school_id'            => $this->school->school_id,
            'evaluation_id'        => $this->evaluation->evaluation_id,
            'evaluation_result_id' => $result->result_id,
            'indicator_id'         => $this->pilotIndicator->indicator_id,
            'document_version_id'  => $this->pilotVersion->id,
            'justification'        => 'تم رفع خطة مدرسة النخبة النموذجية للتجربة المعتمدة.',
            'status'               => 'completed',
        ]);
    }

    private function createUserWithRole(
        string $username,
        string $fullName,
        string $userType,
        ?int $schoolId,
        string $roleName,
        ?string $governorate = null
    ): User {
        $user = User::create([
            'username'      => $username,
            'full_name'     => $fullName,
            'email'         => "{$username}@test.ye",
            'password_hash' => bcrypt('password'),
            'user_type'     => $userType,
            'school_id'     => $schoolId,
            'governorate'   => $governorate,
            'status'        => 'Active',
        ]);

        $role = Role::firstOrCreate(['role_name' => $roleName], ['description' => $roleName]);
        $user->roles()->syncWithoutDetaching([$role->role_id => ['assigned_at' => now(), 'active' => 1]]);

        return $user;
    }

    public function test_mvp_scope_endpoint_exposes_phase1_metadata_without_leaking_secrets(): void
    {
        config()->set('services.ai.gemini.api_key', 'AIzaFakeSecretKeyForTest123');
        Sanctum::actingAs($this->evaluator);

        $res = $this->getJson('/api/v1/ai/mvp-scope');
        $res->assertStatus(200)
            ->assertJsonPath('data.scope.phase', 1)
            ->assertJsonPath('data.scope.supportedTemplates.0', 'STD-01-1')
            ->assertJsonPath('data.scope.supportedIndicators.0', '2-1-1')
            ->assertJsonPath('data.provider.hasLiveKey', true);

        $this->assertStringNotContainsString('AIzaFakeSecretKeyForTest123', $res->getContent());
    }

    public function test_stage1_gemini_inspection_sanitizes_pii_and_respects_br_ai_01(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'fake-gemini-key');
        config()->set('services.ai.gemini.model', 'gemini-2.5-flash');

        $capturedPrompt = '';
        Http::fake(function ($request) use (&$capturedPrompt) {
            $capturedPrompt = (string) data_get($request->data(), 'contents.0.parts.0.text', '');

            return Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'extracted_summary' => 'وثيقة خطة عامة سنوية تغطي المجالات التربوية بمشاركة مجتمعية.',
                                'compliance_status' => 'compliant',
                                'compliance_score'  => 92,
                                'matched_elements'  => ['مجالات الخطة الـ 13', 'محضر المشاركة المجتمعية'],
                                'missing_elements'  => [],
                            ], JSON_UNESCAPED_UNICODE),
                        ]],
                    ],
                ]],
            ], 200);
        });

        Sanctum::actingAs($this->evaluator);
        $res = $this->postJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspect");

        $res->assertStatus(201)
            ->assertJsonPath('data.aiProvider', 'gemini-2.5-flash')
            ->assertJsonPath('data.complianceStatus', 'compliant')
            ->assertJsonPath('data.complianceScore', 92)
            ->assertJsonPath('data.indicatorCode', '2-1-1')
            ->assertJsonPath('data.templateId', 'STD-01-1');

        // التحقق من تجريد البيانات الشخصية والمؤسسية قبل الإرسال السحابي (BR-AI-02)
        $this->assertStringContainsString("المدرسة المرجعية #{$this->school->school_id}", $capturedPrompt);
        $this->assertStringNotContainsString('مدرسة النخبة النموذجية للتجربة', $capturedPrompt);
        $this->assertStringNotContainsString('أحمد سعيد المنصور', $capturedPrompt);
        $this->assertStringNotContainsString('ahmad.mansour@example.ye', $capturedPrompt);
        $this->assertStringNotContainsString('+967771234567', $capturedPrompt);

        // التحقق من بقاء الدرجة الرسمية غير معدلة (BR-AI-01)
        $this->assertDatabaseHas('evaluation_results', [
            'evaluation_id' => $this->evaluation->evaluation_id,
            'indicator_id'  => $this->pilotIndicator->indicator_id,
            'score'         => 3,
        ]);
    }

    public function test_stage1_triggers_deterministic_fallback_on_rate_limit_or_missing_key_and_reads_docx(): void
    {
        // 1. إنشاء ملف DOCX حقيقي عبر ZipArchive
        $docxRel = "test_slice12/docx_plan_{$this->school->school_id}.docx";
        $fullDocxPath = Storage::disk('local')->path($docxRel);
        if (!is_dir(dirname($fullDocxPath))) {
            mkdir(dirname($fullDocxPath), 0755, true);
        }

        $zip = new ZipArchive();
        $zip->open($fullDocxPath, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        $zip->addFromString('word/document.xml', '<w:document><w:body><w:p><w:r><w:t>الخطة العامة السنوية في المجالات التعليمية مع محضر المشاركة المجتمعية وتوقيع مجلس أولياء الأمور ومصفوفة الأهداف والأنشطة والفترة الزمنية واعتماد مدير المدرسة.</w:t></w:r></w:p></w:body></w:document>');
        $zip->close();

        $docxVer = DocumentVersion::create([
            'school_id'          => $this->school->school_id,
            'school_document_id' => $this->pilotVersion->school_document_id,
            'version_no'         => 2,
            'is_current'         => true,
            'file_name'          => 'plan.docx',
            'storage_uri'        => $docxRel,
            'file_size'          => filesize($fullDocxPath),
            'mime_type'          => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ]);

        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'fake-key');
        Http::fake(['*' => Http::response(['error' => 'RESOURCE_EXHAUSTED'], 429)]);

        Sanctum::actingAs($this->evaluator);
        $res = $this->postJson("/api/v1/ai/evidences/{$docxVer->id}/inspect", [
            'indicatorId' => $this->pilotIndicator->indicator_id,
        ]);

        $res->assertStatus(201)
            ->assertJsonPath('data.aiProvider', 'deterministic-fallback')
            ->assertJsonPath('data.complianceStatus', 'compliant')
            ->assertJsonPath('data.complianceScore', 100);
    }

    public function test_openai_compatible_driver_parses_deepseek_reasoning_output(): void
    {
        config()->set('services.ai.provider', 'openai_compatible');
        config()->set('services.ai.openai_compatible.api_key', 'sk-compat-test');
        config()->set('services.ai.openai_compatible.model', 'deepseek/deepseek-r1');

        Http::fake([
            '*' => Http::response([
                'choices' => [[
                    'message' => [
                        'content' => "<think>أفحص عناصر الخطة...</think>\n```json\n"
                            . json_encode([
                                'extracted_summary' => 'ملخص DeepSeek للشاهد المنقى.',
                                'compliance_status' => 'partial',
                                'compliance_score'  => 65,
                                'matched_elements'  => ['بطاقة تعريف الشاهد'],
                                'missing_elements'  => ['توقيعات مجلس أولياء الأمور'],
                            ], JSON_UNESCAPED_UNICODE)
                            . "\n```",
                    ],
                ]],
            ], 200),
        ]);

        Sanctum::actingAs($this->evaluator);
        $res = $this->postJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspect");

        $res->assertStatus(201)
            ->assertJsonPath('data.aiProvider', 'openai-compatible:deepseek/deepseek-r1')
            ->assertJsonPath('data.complianceStatus', 'partial')
            ->assertJsonPath('data.complianceScore', 65);
    }

    public function test_mvp_rejects_out_of_scope_indicator_enforces_isolation_404_and_readonly_roles(): void
    {
        Sanctum::actingAs($this->evaluator);

        // 1. مؤشر خارج المرحلة 1 (MVP) يرفض برسالة واضحة 422
        $outScope = $this->postJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspect", [
            'indicatorId' => $this->nonPilotIndicator->indicator_id,
        ]);
        $outScope->assertStatus(422);

        // 2. العزل المؤسسي (404 لمقيم مدرسة أخرى)
        Sanctum::actingAs($this->otherEvaluator);
        $this->postJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspect")->assertStatus(404);
        $this->getJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspection")->assertStatus(404);

        // 3. فصل السلطات: الأدمن ومدير المدرسة ممنوعان من تشغيل الفحص (403)
        Sanctum::actingAs($this->admin);
        $this->postJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspect")->assertStatus(403);
        $this->getJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspection")->assertStatus(403);

        Sanctum::actingAs($this->principal);
        $this->postJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspect")->assertStatus(403);
    }

    public function test_stage1_non_compliant_inspection_feeds_stage2_and_discrepancy_audit_case6(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'fake-key');
        Http::fake([
            '*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'extracted_summary' => 'ملف مبدئي تنقصه الخطة التشغيلية والتوقيعات.',
                                'compliance_status' => 'non_compliant',
                                'compliance_score'  => 25,
                                'matched_elements'  => [],
                                'missing_elements'  => ['مصفوفة الأهداف التشغيلية', 'محضر المشاركة المجتمعية'],
                            ], JSON_UNESCAPED_UNICODE),
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        Sanctum::actingAs($this->evaluator);
        $this->postJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspect")->assertStatus(201);

        // 1. فحص ظهور case_6 في المدقق الحتمي (درجة 3 رغم شاهد 25%)
        $auditRes = $this->getJson('/api/v1/evaluator/discrepancies/audit');
        $auditRes->assertStatus(200);
        $case6 = collect($auditRes->json('data.cases'))->firstWhere('caseId', 'case_6');
        $this->assertNotNull($case6);
        $this->assertGreaterThanOrEqual(1, $case6['count']);
        $this->assertEquals('2-1-1', $case6['items'][0]['code']);

        // 2. فحص انعكاس نتيجة المرحلة 1 في المرحلة 2 (GapAnalysisService)
        Http::fake(['*' => Http::response([], 429)]); // اختبار المرحلة 2 بالـ fallback أيضاً
        $stage2Res = $this->postJson('/api/v1/ai/analyses');
        $stage2Res->assertStatus(201)
            ->assertJsonPath('data.stage1InspectionsCount', 1)
            ->assertJsonPath('data.stage1DiscrepanciesCount', 1);

        $analysisId = $stage2Res->json('data.analysisId');
        $recsRes = $this->getJson("/api/v1/ai/analyses/{$analysisId}/recommendations");
        $recsRes->assertStatus(200);
        $impTitles = collect($recsRes->json('data.improvements'))->pluck('title')->implode(' ');
        $this->assertStringContainsString('2-1-1', $impTitles);

        // 3. مدير المدرسة والمشرف يطلعان بوضع القراءة فقط (200)
        Sanctum::actingAs($this->principal);
        $this->getJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspection")
            ->assertStatus(200)
            ->assertJsonPath('data.complianceScore', 25);

        Sanctum::actingAs($this->supervisor);
        $this->getJson("/api/v1/ai/evidences/{$this->pilotVersion->id}/inspection")
            ->assertStatus(200)
            ->assertJsonPath('data.complianceScore', 25);
    }
}
