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
use App\Services\AI\AiTextExtractor;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;
use ZipArchive;

/**
 * اختبارات الشريحة 12 النهائية:
 * - القوالب الخمسة المعتمدة (.docx RTL) ومؤشراتها (2-1-1, 3-1-2, 1-2-7, 4-2-5, 1-6)
 * - التحويل التلقائي بين Google AI Studio (AIza) وVertex AI Express (AQ.) وOpenAI-Compatible وFallback
 * - حصر الفحص على .docx (422 للـ PDF/الصور) + PiiSanitizer + التكامل مع المرحلة 2 وcase_6.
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
    private StandardVersion $standardVersion;
    private Indicator $pilotIndicator;
    private Indicator $nonPilotIndicator;
    private DocumentVersion $pilotDocxVersion;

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

        $this->standardVersion = StandardVersion::whereIn('status', ['Approved', 'Active'])->firstOrFail();
        $cycle = EvaluationCycle::firstOrCreate(
            ['academic_year' => '2025/2026', 'version_id' => $this->standardVersion->version_id],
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

        $this->pilotIndicator = $this->findIndicatorByCode('2-1-1');
        $this->nonPilotIndicator = $this->findIndicatorByCode('1-2-1');

        $planContent = "الخطة العامة السنوية للعمل التربوي في مدرسة النخبة النموذجية للتجربة\n"
            . "إعداد: أحمد سعيد المنصور | البريد: ahmad.mansour@example.ye | هاتف: +967771234567\n"
            . "المجالات المعتمدة: الإدارة المدرسية، المعلمون، الطلاب، الأنشطة، الجودة.\n"
            . "كشف وتوقيعات محضر المشاركة المجتمعية ومجلس الآباء.\n"
            . "مصفوفة الأهداف الإجرائية والأنشطة والمسؤول عن التنفيذ والفترة الزمنية واعتماد مدير المدرسة.";

        $this->pilotDocxVersion = $this->createDocxEvidence(
            $this->pilotIndicator,
            'الخطة العامة السنوية لمدرسة النخبة النموذجية للتجربة',
            'annual_plan_2026.docx',
            $planContent,
            'خطة شاملة مع محضر المشاركة المجتمعية وتوقيعات مجلس الآباء',
            'تم رفع خطة مدرسة النخبة النموذجية للتجربة المعتمدة.',
            3
        );
    }

    private function findIndicatorByCode(string $code): Indicator
    {
        return Indicator::where('code', $code)
            ->whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $this->standardVersion->version_id))
            ->firstOrFail();
    }

    private function createDocxEvidence(
        Indicator $indicator,
        string $title,
        string $fileName,
        string $bodyText,
        string $description = '',
        string $justification = '',
        ?int $score = null
    ): DocumentVersion {
        $doc = SchoolDocument::create([
            'school_id'          => $this->school->school_id,
            'title'              => $title,
            'document_type'      => 'plan',
            'description'        => $description,
            'created_by_user_id' => $this->evaluator->user_id,
        ]);

        $relPath = 'test_slice12/' . uniqid('', true) . '_' . $fileName;
        $fullPath = Storage::disk('local')->path($relPath);
        if (!is_dir(dirname($fullPath))) {
            mkdir(dirname($fullPath), 0755, true);
        }

        $zip = new ZipArchive();
        $zip->open($fullPath, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        $escaped = htmlspecialchars($bodyText, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $zip->addFromString('word/document.xml', "<w:document><w:body><w:p><w:r><w:t>{$escaped}</w:t></w:r></w:p></w:body></w:document>");
        $zip->close();

        $version = DocumentVersion::create([
            'school_id'          => $this->school->school_id,
            'school_document_id' => $doc->id,
            'version_no'         => 1,
            'is_current'         => true,
            'file_name'          => $fileName,
            'storage_uri'        => $relPath,
            'file_size'          => filesize($fullPath) ?: 512,
            'mime_type'          => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ]);

        $resultId = null;
        if ($score !== null) {
            $desc = IndicatorScoreDescriptor::where('indicator_id', $indicator->indicator_id)->first();
            $result = EvaluationResult::create([
                'evaluation_id'       => $this->evaluation->evaluation_id,
                'indicator_id'        => $indicator->indicator_id,
                'score_descriptor_id' => $desc?->descriptor_id,
                'standard_version_id' => $this->standardVersion->version_id,
                'evaluator_user_id'   => $this->evaluator->user_id,
                'score'               => $score,
                'completion_status'   => 'Completed',
            ]);
            $resultId = $result->result_id;
        }

        EvidenceLink::create([
            'school_id'            => $this->school->school_id,
            'evaluation_id'        => $this->evaluation->evaluation_id,
            'evaluation_result_id' => $resultId,
            'indicator_id'         => $indicator->indicator_id,
            'document_version_id'  => $version->id,
            'justification'        => $justification ?: "شاهد المؤشر {$indicator->code}.",
            'status'               => 'completed',
        ]);

        return $version;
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

    public function test_mvp_scope_endpoint_exposes_five_templates_and_vertex_mode_without_leaking_secrets(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AQ.FakeVertexSecretKeyForTest123');
        Sanctum::actingAs($this->evaluator);

        $res = $this->getJson('/api/v1/ai/mvp-scope');
        $res->assertStatus(200)
            ->assertJsonPath('data.scope.supportedTemplates', ['STD-01-1', 'STD-02-2', 'STD-07-2', 'STD-05-3', 'STD-06-1'])
            ->assertJsonPath('data.scope.supportedIndicators', ['2-1-1', '3-1-2', '1-2-7', '4-2-5', '1-6'])
            ->assertJsonPath('data.scope.allowedFormats.0', 'docx')
            ->assertJsonPath('data.provider.hasLiveKey', true)
            ->assertJsonPath('data.provider.supportsBinary', false)
            ->assertJsonPath('data.provider.geminiEndpointMode', 'ai-studio-aq');

        $this->assertStringNotContainsString('AQ.FakeVertexSecretKeyForTest123', $res->getContent());
    }

    public function test_generated_docx_templates_are_valid_rtl_and_readable_by_ai_text_extractor(): void
    {
        Sanctum::actingAs($this->evaluator);
        $extractor = app(AiTextExtractor::class);

        $coreCodes = ['STD-01-1', 'STD-02-2', 'STD-07-2', 'STD-05-3', 'STD-06-1'];

        foreach ($coreCodes as $idx => $code) {
            $res = $this->get("/api/v1/evidences/templates/{$code}/download");
            $res->assertStatus(200);
            $contentDisposition = (string) $res->headers->get('content-disposition');
            $this->assertStringContainsString("{$code}_template.docx", $contentDisposition);

            $file = $res->getFile();
            $tempCopy = sys_get_temp_dir() . DIRECTORY_SEPARATOR . "verify_{$code}_" . uniqid('', true) . '.docx';
            copy($file->getPathname(), $tempCopy);

            // التحقق من بنية أرشيف Word RTL وسلامة كل ملفات XML بداخله
            $zip = new ZipArchive();
            $this->assertTrue($zip->open($tempCopy) === true, "Failed opening generated DOCX for {$code}");
            $xmlEntries = [
                '[Content_Types].xml',
                '_rels/.rels',
                'word/_rels/document.xml.rels',
                'word/document.xml',
                'word/styles.xml',
                'word/footer1.xml',
            ];
            foreach ($xmlEntries as $entry) {
                $xmlContent = $zip->getFromName($entry);
                $this->assertIsString($xmlContent, "Missing {$entry} inside {$code}.docx");
                $this->assertNotFalse(@simplexml_load_string($xmlContent), "Invalid XML in {$entry} for {$code}.docx");
            }

            $docXml = (string) $zip->getFromName('word/document.xml');
            $footerXml = (string) $zip->getFromName('word/footer1.xml');
            $zip->close();

            $this->assertStringContainsString('<w:bidi/>', $docXml);
            $this->assertStringContainsString('<w:rtl/>', $docXml);
            $this->assertStringContainsString('xmlns:r=', $docXml);
            $this->assertStringContainsString('<w:footerReference', $docXml);
            $this->assertStringContainsString($code, $footerXml);
            $this->assertStringContainsString('بطاقة التعريف والبيانات المؤسسية', $docXml);
            // التحقق من التعبئة التلقائية لبيانات المدرسة والمقيّم والمدير والدورة والإصدار
            $this->assertStringContainsString($this->school->school_name, $docXml);
            $this->assertStringContainsString($this->school->identification_data, $docXml);
            $this->assertStringContainsString($this->evaluator->full_name, $docXml);
            $this->assertStringContainsString($this->principal->full_name, $docXml);
            $this->assertStringContainsString($this->standardVersion->version_no, $docXml);
            $this->assertStringContainsString('دليل وإرشادات تعبئة القالب', $docXml);
            $this->assertStringContainsString('[مثال]', $docXml);

            // التحقق من قراءة النص العربي بنجاح عبر AiTextExtractor
            $relPath = "test_slice12/downloaded_{$code}.docx";
            Storage::disk('local')->put($relPath, file_get_contents($tempCopy));
            @unlink($tempCopy);

            $ver = DocumentVersion::create([
                'school_id'          => $this->school->school_id,
                'school_document_id' => $this->pilotDocxVersion->school_document_id,
                'version_no'         => 100 + $idx,
                'is_current'         => false,
                'file_name'          => "{$code}_template.docx",
                'storage_uri'        => $relPath,
                'file_size'          => 1024,
                'mime_type'          => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ]);

            $extracted = $extractor->extract($ver);
            $this->assertTrue($extracted['supportedFormat']);
            $this->assertTrue($extracted['readable']);
            $this->assertSame('docx_text', $extracted['mode']);
            $this->assertStringContainsString('بطاقة التعريف والبيانات المؤسسية', $extracted['text']);
        }

        // التحقق من التعويض بالبديل [ .................... ] لمستخدم بدون school_id (مثل المشرف)
        Sanctum::actingAs($this->supervisor);
        $supRes = $this->get('/api/v1/evidences/templates/STD-01-1/download');
        $supRes->assertStatus(200);
        $supCopy = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'verify_sup_' . uniqid('', true) . '.docx';
        copy($supRes->getFile()->getPathname(), $supCopy);
        $zipSup = new ZipArchive();
        $zipSup->open($supCopy);
        $supDocXml = (string) $zipSup->getFromName('word/document.xml');
        $zipSup->close();
        @unlink($supCopy);
        $this->assertStringContainsString('[ .................... ]', $supDocXml);

        // بقية القوالب العشرة تبقى بصيغة .zip دون كسر
        Sanctum::actingAs($this->evaluator);
        $otherRes = $this->get('/api/v1/evidences/templates/STD-01-2/download');
        $otherRes->assertStatus(200);
        $this->assertStringContainsString('STD-01-2_template.zip', (string) $otherRes->headers->get('content-disposition'));
    }

    public function test_empty_downloaded_template_is_classified_non_compliant(): void
    {
        Sanctum::actingAs($this->evaluator);

        // تنزيل قالب STD-01-1 المعبأ بترويسة المدرسة والمقيّم والمدير، ورفعه فارغاً دون تعبئة الجداول
        $dlRes = $this->get('/api/v1/evidences/templates/STD-01-1/download');
        $dlRes->assertStatus(200);
        $emptyRel = "test_slice12/empty_std011_{$this->school->school_id}.docx";
        Storage::disk('local')->put($emptyRel, file_get_contents($dlRes->getFile()->getPathname()));

        $emptyVer = DocumentVersion::create([
            'school_id'          => $this->school->school_id,
            'school_document_id' => $this->pilotDocxVersion->school_document_id,
            'version_no'         => 110,
            'is_current'         => false,
            'file_name'          => 'empty_STD-01-1.docx',
            'storage_uri'        => $emptyRel,
            'file_size'          => 2048,
            'mime_type'          => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ]);

        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AQ.FakeShouldNotBeCalledForEmptyTemplate');
        Http::fake(function () {
            $this->fail('Gemini API should NOT be called for an unfilled empty template.');
        });

        $emptyInspect = $this->postJson("/api/v1/ai/evidences/{$emptyVer->id}/inspect", ['templateId' => 'STD-01-1']);
        $emptyInspect->assertStatus(201)
            ->assertJsonPath('data.complianceStatus', 'non_compliant')
            ->assertJsonPath('data.complianceScore', 5);
        $this->assertEmpty($emptyInspect->json('data.matchedElements'));
        $this->assertStringContainsString('فارغاً', (string) $emptyInspect->json('data.extractedSummary'));
    }

    public function test_filled_template_passes_and_sanitizes_all_school_staff_and_boilerplate(): void
    {
        Sanctum::actingAs($this->evaluator);

        $filledBody = "أولاً: بطاقة التعريف والبيانات المؤسسية\n"
            . "* اسم المدرسة: {$this->school->school_name} | الرمز الوزاري: {$this->school->identification_data}\n"
            . "* المحافظة / المديرية: {$this->school->governorate} — {$this->school->educational_district}\n"
            . "* مقيّم المدرسة: {$this->evaluator->full_name} | مدير المدرسة: {$this->principal->full_name}\n"
            . "> دليل وإرشادات تعبئة القالب: هذا الشرح يجب تجاهله.\n"
            . "ثالثاً: كشف وتوقيعات المشاركين\n"
            . "[مثال] | مجلس أولياء الأمور | مثال إرشادي يجب تجاهله\n"
            . "1 | الكادر التعليمي | ممثل معلمي العلوم والرياضيات | صياغة أهداف التعليم والتعلم | موقع\n"
            . "رابعاً: مصفوفة الأهداف التشغيلية\n"
            . "الجودة | تفعيل التقييم الذاتي المستمر | ورش مراجعة أسبوعية وتقارير إنجاز شهرية | فريق الجودة | العام الدراسي | سجل المتابعة | منفذ";

        $filledVer = $this->createDocxEvidence(
            $this->pilotIndicator,
            'خطة معبأة فعلياً',
            'filled_STD-01-1.docx',
            $filledBody
        );

        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AQ.FakeKeyForFilledTemplate');

        $capturedPrompt = '';
        Http::fake(function ($request) use (&$capturedPrompt) {
            $capturedPrompt = (string) data_get($request->data(), 'contents.0.parts.0.text', '');

            return Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'extracted_summary' => 'وثيقة خطة معبأة بمحتوى ميداني حقيقي ومشاركة الكادر.',
                                'compliance_status' => 'compliant',
                                'compliance_score'  => 94,
                                'matched_elements'  => ['مشاركة الكادر التعليمي', 'مصفوفة الأهداف التشغيلية'],
                                'missing_elements'  => [],
                            ], JSON_UNESCAPED_UNICODE),
                        ]],
                    ],
                ]],
            ], 200);
        });

        $filledInspect = $this->postJson("/api/v1/ai/evidences/{$filledVer->id}/inspect", ['templateId' => 'STD-01-1']);
        $filledInspect->assertStatus(201)
            ->assertJsonPath('data.complianceStatus', 'compliant')
            ->assertJsonPath('data.complianceScore', 94);

        // التحقق من تجريد اسم المدرسة والمقيّم والمدير والمحافظة والمديرية قبل Gemini
        $this->assertStringNotContainsString($this->school->school_name, $capturedPrompt);
        $this->assertStringNotContainsString($this->evaluator->full_name, $capturedPrompt);
        $this->assertStringNotContainsString($this->principal->full_name, $capturedPrompt);
        $this->assertStringNotContainsString($this->school->governorate, $capturedPrompt);
        $this->assertStringNotContainsString($this->school->educational_district, $capturedPrompt);
        $this->assertStringNotContainsString('هذا الشرح يجب تجاهله', $capturedPrompt);
        $this->assertStringNotContainsString('مثال إرشادي يجب تجاهله', $capturedPrompt);
    }

    public function test_stage1_gemini_routes_aq_key_via_ai_studio_and_falls_back_to_vertex_on_403_with_pii_sanitized(): void
    {
        // 1. اختبار استجابة AI Studio مباشرة لمفتاح يبدأ بـ AQ.
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AQ.FakeUnifiedKeyTest');
        config()->set('services.ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta');
        config()->set('services.ai.gemini.model', 'gemini-3.5-flash-lite');

        $capturedUrls = [];
        $capturedPrompt = '';
        Http::fake(function ($request) use (&$capturedUrls, &$capturedPrompt) {
            $capturedUrls[] = $request->url();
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
        $res = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect");

        $res->assertStatus(201)
            ->assertJsonPath('data.aiProvider', 'gemini-3.5-flash-lite')
            ->assertJsonPath('data.complianceStatus', 'compliant')
            ->assertJsonPath('data.complianceScore', 92)
            ->assertJsonPath('data.indicatorCode', '2-1-1')
            ->assertJsonPath('data.templateId', 'STD-01-1');

        $this->assertStringStartsWith('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=AQ.FakeUnifiedKeyTest', $capturedUrls[0]);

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

    public function test_stage1_gemini_falls_back_to_vertex_express_on_ai_studio_403(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AQ.FakeVertexOnlyKeyTest');
        config()->set('services.ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta');
        config()->set('services.ai.gemini.model', 'gemini-3.5-flash-lite');

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(['error' => ['code' => 403]], 403),
            'aiplatform.googleapis.com/*'         => Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'extracted_summary' => 'رد عبر مسار Vertex AI Express.',
                                'compliance_status' => 'compliant',
                                'compliance_score'  => 90,
                                'matched_elements'  => ['بطاقة التعريف'],
                                'missing_elements'  => [],
                            ], JSON_UNESCAPED_UNICODE),
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        Sanctum::actingAs($this->evaluator);
        $vertexRes = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect");
        $vertexRes->assertStatus(201)->assertJsonPath('data.complianceScore', 90);
    }

    public function test_stage1_inspects_all_remaining_four_core_templates_via_docx_with_fallback_on_429(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'fake-key');
        Http::fake(['*' => Http::response(['error' => 'RESOURCE_EXHAUSTED'], 429)]);

        Sanctum::actingAs($this->evaluator);

        $cases = [
            [
                'code'     => '3-1-2',
                'template' => 'STD-02-2',
                'text'     => 'قالب تقرير تنفيذ ورشة تدريبية وتطوير مهني أثناء الخدمة STD-02-2 عنوان الورشة المدرب الأهداف المحاور مخرجات وتوصيات المتابعة كشف حضور وتوقيع المشاركين واعتماد مدير المدرسة.',
            ],
            [
                'code'     => '1-2-7',
                'template' => 'STD-07-2',
                'text'     => 'تقرير المراقبة الدورية لأداء المدرسة وخطة التحسين والتطوير STD-07-2 آلية وأدوات المراجعة الدورية وبطاقة الزيارة ونتائج وتقارير الأداء والفجوة المرصودة وخطة التحسين والتطوير والإجراءات التصحيحية واعتماد مدير المدرسة.',
            ],
            [
                'code'     => '4-2-5',
                'template' => 'STD-05-3',
                'text'     => 'خطة الدفاع المدني والأمن والسلامة المدرسية وإجراءات الإخلاء STD-05-3 تشكيل لجنة الأمن والسلامة وتوزيع المهام وجرس الإنذار ونقطة التجمع بالساحة وأرقام هواتف الطوارئ 998 997 999 واعتماد مدير المدرسة.',
            ],
            [
                'code'     => '1-6',
                'template' => 'STD-06-1',
                'text'     => 'محضر اجتماع الجمعية العمومية وتشكيل مجلس الآباء والأمهات STD-06-1 جدول الأعمال ونسبة الحضور وأسماء رئيس المجلس وأمين السر وسجل زيارات أولياء الأمور والإجراء المتخذ واعتماد مدير المدرسة.',
            ],
        ];

        foreach ($cases as $idx => $case) {
            $ind = $this->findIndicatorByCode($case['code']);
            $ver = $this->createDocxEvidence(
                $ind,
                "شاهد {$case['template']}",
                "evidence_{$idx}.docx",
                $case['text']
            );

            $res = $this->postJson("/api/v1/ai/evidences/{$ver->id}/inspect");
            $res->assertStatus(201)
                ->assertJsonPath('data.aiProvider', 'deterministic-fallback')
                ->assertJsonPath('data.templateId', $case['template'])
                ->assertJsonPath('data.indicatorCode', $case['code'])
                ->assertJsonPath('data.complianceStatus', 'compliant');
        }
    }

    public function test_stage1_rejects_pdf_and_image_with_422_without_saving_inspection_row(): void
    {
        Sanctum::actingAs($this->evaluator);

        $beforeCount = AiEvidenceInspection::where('school_id', $this->school->school_id)->count();

        $pdfRel = "test_slice12/sample_{$this->school->school_id}.pdf";
        Storage::disk('local')->put($pdfRel, '%PDF-1.4 fake');
        $pdfVer = DocumentVersion::create([
            'school_id'          => $this->school->school_id,
            'school_document_id' => $this->pilotDocxVersion->school_document_id,
            'version_no'         => 3,
            'is_current'         => false,
            'file_name'          => 'annual_plan.pdf',
            'storage_uri'        => $pdfRel,
            'file_size'          => 128,
            'mime_type'          => 'application/pdf',
        ]);

        $pdfRes = $this->postJson("/api/v1/ai/evidences/{$pdfVer->id}/inspect", ['templateId' => 'STD-01-1']);
        $pdfRes->assertStatus(422)
            ->assertJsonFragment(['message' => AiTextExtractor::UNSUPPORTED_FORMAT_MESSAGE]);

        $imgRel = "test_slice12/sample_{$this->school->school_id}.png";
        Storage::disk('local')->put($imgRel, 'PNG');
        $imgVer = DocumentVersion::create([
            'school_id'          => $this->school->school_id,
            'school_document_id' => $this->pilotDocxVersion->school_document_id,
            'version_no'         => 4,
            'is_current'         => false,
            'file_name'          => 'scan.png',
            'storage_uri'        => $imgRel,
            'file_size'          => 64,
            'mime_type'          => 'image/png',
        ]);

        $imgRes = $this->postJson("/api/v1/ai/evidences/{$imgVer->id}/inspect", ['templateId' => 'STD-01-1']);
        $imgRes->assertStatus(422)
            ->assertJsonFragment(['message' => AiTextExtractor::UNSUPPORTED_FORMAT_MESSAGE]);

        $this->assertSame($beforeCount, AiEvidenceInspection::where('school_id', $this->school->school_id)->count());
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
        $res = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect");

        $res->assertStatus(201)
            ->assertJsonPath('data.aiProvider', 'openai-compatible:deepseek/deepseek-r1')
            ->assertJsonPath('data.complianceStatus', 'partial')
            ->assertJsonPath('data.complianceScore', 65);
    }

    public function test_mvp_rejects_out_of_scope_indicator_enforces_isolation_404_and_readonly_roles(): void
    {
        Sanctum::actingAs($this->evaluator);

        $outScope = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect", [
            'indicatorId' => $this->nonPilotIndicator->indicator_id,
        ]);
        $outScope->assertStatus(422);

        Sanctum::actingAs($this->otherEvaluator);
        $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect")->assertStatus(404);
        $this->getJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspection")->assertStatus(404);

        Sanctum::actingAs($this->admin);
        $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect")->assertStatus(403);
        $this->getJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspection")->assertStatus(403);

        Sanctum::actingAs($this->principal);
        $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect")->assertStatus(403);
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
        $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect")->assertStatus(201);

        $auditRes = $this->getJson('/api/v1/evaluator/discrepancies/audit');
        $auditRes->assertStatus(200);
        $case6 = collect($auditRes->json('data.cases'))->firstWhere('caseId', 'case_6');
        $this->assertNotNull($case6);
        $this->assertGreaterThanOrEqual(1, $case6['count']);
        $this->assertEquals('2-1-1', $case6['items'][0]['code']);

        Http::fake(['*' => Http::response([], 429)]);
        $stage2Res = $this->postJson('/api/v1/ai/analyses');
        $stage2Res->assertStatus(201)
            ->assertJsonPath('data.stage1InspectionsCount', 1)
            ->assertJsonPath('data.stage1DiscrepanciesCount', 1);

        $analysisId = $stage2Res->json('data.analysisId');
        $recsRes = $this->getJson("/api/v1/ai/analyses/{$analysisId}/recommendations");
        $recsRes->assertStatus(200);
        $impTitles = collect($recsRes->json('data.improvements'))->pluck('title')->implode(' ');
        $this->assertStringContainsString('2-1-1', $impTitles);

        Sanctum::actingAs($this->principal);
        $this->getJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspection")
            ->assertStatus(200)
            ->assertJsonPath('data.complianceScore', 25);

        Sanctum::actingAs($this->supervisor);
        $this->getJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspection")
            ->assertStatus(200)
            ->assertJsonPath('data.complianceScore', 25);
    }

    public function test_cross_standard_template_mismatch_is_rejected_and_empty_template_guard_label_is_distinct(): void
    {
        Sanctum::actingAs($this->evaluator);

        // 1. رفض فحص مؤشر 2-1-1 (STD-01) بقالب STD-07-2 (STD-07) عبر الحدود المعيارية
        $mismatchRes = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect", [
            'templateId'  => 'STD-07-2',
            'indicatorId' => $this->pilotIndicator->indicator_id,
        ]);
        $mismatchRes->assertStatus(422);

        // 2. التحقق من عودة المتطلبات المرتبطة في mvp-scope لقالب STD-07-2 (1-2-7)
        $scopeRes = $this->getJson('/api/v1/ai/mvp-scope');
        $scopeRes->assertStatus(200);
        $tpl7 = collect($scopeRes->json('data.scope.templates'))->firstWhere('templateId', 'STD-07-2');
        $this->assertNotNull($tpl7);
        $this->assertSame('STD-07', $tpl7['standardCode']);
        $this->assertSame('1-2-7', $tpl7['indicatorCode']);
        $this->assertNotEmpty($tpl7['requirements']);

        // 3. تنزيل قالب STD-06-1 فارغ وفحصه كما هو -> يُفعل حارس القالب الفارغ بتسمية واضحة
        $dlRes = $this->get('/api/v1/evidences/templates/STD-06-1/download');
        $dlRes->assertStatus(200);
        $rawDocx = (string) file_get_contents($dlRes->getFile()->getPathname());

        $rel = "test_slice12/empty_std061_{$this->school->school_id}.docx";
        Storage::disk('local')->put($rel, $rawDocx);
        $doc = \App\Models\SchoolDocument::create([
            'school_id'          => $this->school->school_id,
            'document_type'      => 'minutes',
            'title'              => 'قالب STD-06-1 فارغ',
            'created_by_user_id' => $this->evaluator->user_id,
        ]);
        $emptyVer = DocumentVersion::create([
            'school_id'          => $this->school->school_id,
            'school_document_id' => $doc->id,
            'version_no'         => 1,
            'is_current'         => true,
            'file_name'          => 'STD-06-1_template.docx',
            'storage_uri'        => $rel,
            'file_size'          => strlen($rawDocx),
            'mime_type'          => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ]);

        $ind16 = $this->findIndicatorByCode('1-6');
        $guardRes = $this->postJson("/api/v1/ai/evidences/{$emptyVer->id}/inspect", [
            'templateId'  => 'STD-06-1',
            'indicatorId' => $ind16->indicator_id,
        ]);
        $guardRes->assertStatus(201)
            ->assertJsonPath('data.complianceStatus', 'non_compliant')
            ->assertJsonPath('data.isEmptyTemplateGuard', true)
            ->assertJsonPath('data.aiProviderLabel', 'حارس القالب الفارغ (لم يُرسل لـ Gemini — أضف بيانات فعلية)');
    }

    public function test_stage2_gap_analysis_invokes_gemini_without_stage1_inspections_and_caches_with_force_bypass(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AIzaTestKeyForGeminiStage2');
        config()->set('services.ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta');
        config()->set('services.ai.gemini.model', 'gemini-2.5-flash');

        // إنشاء نتيجة تقييم ضعيفة (score = 0) مع مبرر نصي بدون أي فحص مسبق بالمرحلة الأولى
        $zeroLevel = \App\Models\ScoreLevel::where('standard_version_id', $this->standardVersion->version_id)
            ->where('score_value', 0)
            ->firstOrFail();
        $zeroDescriptor = IndicatorScoreDescriptor::where('standard_version_id', $this->standardVersion->version_id)
            ->where('indicator_id', $this->nonPilotIndicator->indicator_id)
            ->where('score_level_id', $zeroLevel->score_level_id)
            ->firstOrFail();

        $targetLevel = \App\Models\ScoreLevel::where('standard_version_id', $this->standardVersion->version_id)
            ->where('score_value', 3)
            ->firstOrFail();
        $targetDescriptor = IndicatorScoreDescriptor::where('standard_version_id', $this->standardVersion->version_id)
            ->where('indicator_id', $this->nonPilotIndicator->indicator_id)
            ->where('score_level_id', $targetLevel->score_level_id)
            ->first();

        EvaluationResult::create([
            'evaluation_id'       => $this->evaluation->evaluation_id,
            'indicator_id'        => $this->nonPilotIndicator->indicator_id,
            'score_descriptor_id' => $zeroDescriptor->descriptor_id,
            'standard_version_id' => $this->standardVersion->version_id,
            'evaluator_user_id'   => $this->evaluator->user_id,
            'score'               => 0,
            'textual_result'      => 'نقص ملحوظ في زيارات المتابعة الصفية وبرامج الدعم الأكاديمي.',
            'completion_status'   => 'Completed',
            'is_excluded'         => false,
        ]);

        $capturedPrompts = [];
        Http::fake([
            'generativelanguage.googleapis.com/*' => function ($request) use (&$capturedPrompts) {
                $body = json_decode((string) $request->body(), true);
                $capturedPrompts[] = (string) ($body['contents'][0]['parts'][0]['text'] ?? '');

                return Http::response([
                    'candidates' => [[
                        'content' => [
                            'parts' => [[
                                'text' => json_encode([
                                    'qualitative_summary' => 'تحليل تربوي حي يظهر أولوية تفعيل المتابعة الصفية المنظمة.',
                                    'initiatives' => [[
                                        'improvement_title'       => 'جسر فجوة المتابعة الصفية',
                                        'improvement_description' => 'غياب جدول موثق للزيارات الصفية والتغذية الراجعة.',
                                        'draft_title'             => 'برنامج الزيارات الصفية التشاركية',
                                        'draft_description'       => 'تطبيق جدول زيارات أسبوعية موثقة مع استمارة تغذية راجعة.',
                                        'impact_metric'           => 'رفع نسبة المعلمين المشمولين بزيارات موثقة إلى 90% خلال 8 أسابيع.',
                                        'priority'                => 'High',
                                    ]],
                                ], JSON_UNESCAPED_UNICODE),
                            ]],
                        ],
                    ]],
                ], 200);
            },
        ]);

        Sanctum::actingAs($this->evaluator);

        // 1. التشغيل الأول يستدعي Gemini رغم عدم وجود فحوصات مرحلة 1
        $first = $this->postJson('/api/v1/ai/analyses');
        $first->assertStatus(201)
            ->assertJsonPath('data.aiProvider', 'gemini-2.5-flash')
            ->assertJsonPath('data.cached', false)
            ->assertJsonPath('data.stage1InspectionsCount', 0);
        $this->assertGreaterThanOrEqual(0, (int) $first->json('data.latencyMs'));

        $this->assertCount(1, $capturedPrompts);
        $this->assertStringContainsString('نقص ملحوظ في زيارات المتابعة الصفية', $capturedPrompts[0]);
        if ($targetDescriptor && trim((string) $targetDescriptor->description) !== '') {
            $this->assertStringContainsString(
                mb_substr(trim((string) $targetDescriptor->description), 0, 20),
                $capturedPrompts[0]
            );
        }

        // التحقق من تضمين مؤشر قياس الأثر داخل وصف المبادرة
        $recsRes = $this->getJson('/api/v1/ai/analyses/' . $first->json('data.analysisId') . '/recommendations');
        $recsRes->assertStatus(200);
        $descriptions = collect($recsRes->json('data.initiatives'))->pluck('description')->implode(' ');
        $this->assertStringContainsString('مؤشر قياس الأثر:', $descriptions);

        // 2. إعادة الطلب دون تغيير الحالة تعيد من التخزين المؤقت دون استدعاء Gemini
        $second = $this->postJson('/api/v1/ai/analyses');
        $second->assertStatus(201)
            ->assertJsonPath('data.cached', true);
        $this->assertCount(1, $capturedPrompts);

        // 3. التمرير بـ force = true يتجاوز التخزين المؤقت ويستدعي Gemini مجدداً
        $third = $this->postJson('/api/v1/ai/analyses', ['force' => true]);
        $third->assertStatus(201)
            ->assertJsonPath('data.cached', false)
            ->assertJsonPath('data.aiProvider', 'gemini-2.5-flash');
        $this->assertCount(2, $capturedPrompts);
    }

    public function test_stage1_state_hash_caching_force_bypass_and_transient_failure_not_cached(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AIzaTestKeyForGeminiStage1');
        config()->set('services.ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta');
        config()->set('services.ai.gemini.model', 'gemini-2.5-flash');

        Sanctum::actingAs($this->evaluator);

        $attempt = 0;
        $liveCallCount = 0;
        Http::fake([
            'generativelanguage.googleapis.com/*' => function () use (&$attempt, &$liveCallCount) {
                $attempt++;
                if ($attempt === 1) {
                    return Http::response([], 429);
                }
                $liveCallCount++;
                return Http::response([
                    'candidates' => [[
                        'content' => [
                            'parts' => [[
                                'text' => json_encode([
                                    'extracted_summary' => 'وثيقة خطة شاملة ومكتملة الأركان.',
                                    'compliance_status' => 'compliant',
                                    'compliance_score'  => 88,
                                    'matched_elements'  => ['الأهداف', 'المشاركة المجتمعية'],
                                    'missing_elements'  => [],
                                ], JSON_UNESCAPED_UNICODE),
                            ]],
                        ],
                    ]],
                ], 200);
            },
        ]);

        // 1. فشل مؤقت (429) يسجل fallback_reason = quota_429 ولا يُحفظ في الكاش
        $rateLimited = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect", [
            'templateId'  => 'STD-01-1',
            'indicatorId' => $this->pilotIndicator->indicator_id,
        ]);
        $rateLimited->assertStatus(201)
            ->assertJsonPath('data.aiProvider', 'deterministic-fallback')
            ->assertJsonPath('data.fallbackReason', 'quota_429')
            ->assertJsonPath('data.cached', false);

        $savedFail = AiEvidenceInspection::findOrFail($rateLimited->json('data.inspectionId'));
        $this->assertSame('quota_429', $savedFail->raw_response_meta['fallback_reason'] ?? null);
        $this->assertArrayHasKey('latency_ms', $savedFail->raw_response_meta);

        // 2. عند عودة الخدمة 200 OK لا يُعاد استخدام نتيجة 429 الفاشلة، بل يستدعى Gemini وتُحفظ النتيجة
        $liveRun = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect", [
            'templateId'  => 'STD-01-1',
            'indicatorId' => $this->pilotIndicator->indicator_id,
        ]);
        $liveRun->assertStatus(201)
            ->assertJsonPath('data.aiProvider', 'gemini-2.5-flash')
            ->assertJsonPath('data.complianceScore', 88)
            ->assertJsonPath('data.cached', false);
        $this->assertSame(1, $liveCallCount);

        // 3. إعادة الطلب بنفس البصمة تُرجع من التخزين المؤقت مباشرة (cached = true)
        $cachedRun = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect", [
            'templateId'  => 'STD-01-1',
            'indicatorId' => $this->pilotIndicator->indicator_id,
        ]);
        $cachedRun->assertStatus(201)
            ->assertJsonPath('data.cached', true)
            ->assertJsonPath('data.complianceScore', 88);
        $this->assertSame(1, $liveCallCount);

        // 4. الطلب مع force = true يتجاوز الكاش ويعيد الفحص الحقيقي
        $forcedRun = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect", [
            'templateId'  => 'STD-01-1',
            'indicatorId' => $this->pilotIndicator->indicator_id,
            'force'       => true,
        ]);
        $forcedRun->assertStatus(201)
            ->assertJsonPath('data.cached', false)
            ->assertJsonPath('data.aiProvider', 'gemini-2.5-flash');
        $this->assertSame(2, $liveCallCount);
    }

    public function test_patch_ai_recommendation_updates_all_initiative_fields_and_records_human_modifications(): void
    {
        $analysis = \App\Models\AiAnalysis::create([
            'evaluation_id'        => $this->evaluation->evaluation_id,
            'requested_by_user_id' => $this->evaluator->user_id,
            'analysis_date'        => now(),
            'input_scope'          => 'results_and_notes',
            'ai_provider'          => 'gemini-3.5-flash-lite',
            'summary'              => 'تحليل اختباري لتحديث المبادرة بالكامل.',
            'status'               => 'Completed',
        ]);

        $rec = \App\Models\AiRecommendation::create([
            'analysis_id' => $analysis->analysis_id,
            'type'        => 'draft',
            'title'       => 'عنوان مبدئي للمبادرة',
            'description' => 'وصف مبدئي | مؤشر قياس الأثر: مؤشر أولي',
            'priority'    => 'Medium',
            'status'      => 'PendingReview',
        ]);

        Sanctum::actingAs($this->evaluator);

        // 1. تعديل كافة العناصر مع ملاحظة بشرية صريحة (FR-AI-03 / BR-AI-02)
        $res = $this->patchJson("/api/v1/ai/recommendations/{$rec->recommendation_id}", [
            'status'             => 'Modified',
            'title'              => 'برنامج الزيارات الصفية المطور',
            'description'        => 'تنفيذ زيارات إشرافية صفية أسبوعية للمعلمين مع تغذية راجعة.',
            'impactMetric'       => 'وصول تغطية الزيارات إلى 95% بنهاية الفصل الدراسي.',
            'priority'           => 'High',
            'humanModifications' => 'تم توسيع نطاق الزيارات ليشمل جميع المواد العلمية.',
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('data.id', $rec->recommendation_id)
            ->assertJsonPath('data.title', 'برنامج الزيارات الصفية المطور')
            ->assertJsonPath('data.priority', 'High')
            ->assertJsonPath('data.status', 'Modified')
            ->assertJsonPath('data.humanModifications', 'تم توسيع نطاق الزيارات ليشمل جميع المواد العلمية.');

        $rec->refresh();
        $this->assertSame('برنامج الزيارات الصفية المطور', $rec->title);
        $this->assertSame(
            'تنفيذ زيارات إشرافية صفية أسبوعية للمعلمين مع تغذية راجعة. | مؤشر قياس الأثر: وصول تغطية الزيارات إلى 95% بنهاية الفصل الدراسي.',
            $rec->description
        );
        $this->assertSame('High', $rec->priority);
        $this->assertSame('Modified', $rec->status);

        // 2. إذا لم تُمرر ملاحظة صريحة، يوثق الخادم ملخص الحقول المعدلة تلقائياً في human_modifications
        $rec2 = \App\Models\AiRecommendation::create([
            'analysis_id' => $analysis->analysis_id,
            'type'        => 'draft',
            'title'       => 'مبادرة ثانية',
            'description' => 'وصف ثانٍ',
            'priority'    => 'Low',
            'status'      => 'PendingReview',
        ]);

        $autoAuditRes = $this->patchJson("/api/v1/ai/recommendations/{$rec2->recommendation_id}", [
            'status'       => 'Modified',
            'title'        => 'مبادرة ثانية معدلة',
            'impactMetric' => 'تحقيق نسبة 85% التزام.',
        ]);

        $autoAuditRes->assertStatus(200)
            ->assertJsonPath('data.title', 'مبادرة ثانية معدلة');

        $rec2->refresh();
        $this->assertStringContainsString('تعديل بشري على:', (string) $rec2->human_modifications);
        $this->assertStringContainsString('العنوان', (string) $rec2->human_modifications);
        $this->assertStringContainsString('مؤشر قياس الأثر', (string) $rec2->human_modifications);
    }

    public function test_all_five_official_templates_generation_readiness_and_empty_guard(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AIzaTestKeyForFiveTemplates');
        config()->set('services.ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta');
        config()->set('services.ai.gemini.model', 'gemini-3.5-flash-lite');

        $docxService = app(\App\Services\AI\DocxTemplateService::class);
        $templatePairs = [
            'STD-01-1' => '2-1-1',
            'STD-02-2' => '3-1-2',
            'STD-07-2' => '1-2-7',
            'STD-05-3' => '4-2-5',
            'STD-06-1' => '1-6',
        ];

        Sanctum::actingAs($this->evaluator);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => json_encode([
                                'extracted_summary' => 'وثيقة رسمية مكتملة الأركان ومطابقة لمتطلبات القالب المعتمد.',
                                'compliance_status' => 'compliant',
                                'compliance_score'  => 90,
                                'matched_elements'  => ['بطاقة التعريف', 'البيانات الميدانية الفعلية', 'التوثيق'],
                                'missing_elements'  => [],
                            ], JSON_UNESCAPED_UNICODE),
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        foreach ($templatePairs as $tplCode => $indCode) {
            $indicator = $this->findIndicatorByCode($indCode);
            $stdPrefix = substr($tplCode, 0, 6);
            $mdPath = base_path("../docs/evidence_templates/{$stdPrefix}/{$tplCode}/TEMPLATE.md");
            $rawMd = is_file($mdPath) ? (string) file_get_contents($mdPath) : "# قالب {$tplCode}\n";

            // 1. اختبار فحص جاهزية القالب الفارغ (بدون تعبئة) -> empty_template و willCallGemini = false
            $emptyTemp = $docxService->generateDocxFromMarkdown($tplCode, $rawMd, ['schoolName' => 'مدرسة الاختبار']);
            $emptyRel = "test_slice12/{$tplCode}_empty.docx";
            Storage::disk('local')->put($emptyRel, (string) file_get_contents($emptyTemp));
            @unlink($emptyTemp);

            $emptyDoc = SchoolDocument::create([
                'school_id'          => $this->school->school_id,
                'title'              => "قالب فارغ {$tplCode}",
                'document_type'      => 'plan',
                'created_by_user_id' => $this->evaluator->user_id,
            ]);
            $emptyVer = DocumentVersion::create([
                'school_id'          => $this->school->school_id,
                'school_document_id' => $emptyDoc->id,
                'version_no'         => 1,
                'is_current'         => true,
                'file_name'          => "{$tplCode}_empty.docx",
                'storage_uri'        => $emptyRel,
                'file_size'          => 1024,
                'mime_type'          => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ]);
            EvidenceLink::create([
                'evaluation_id'       => $this->evaluation->evaluation_id,
                'indicator_id'        => $indicator->indicator_id,
                'document_version_id' => $emptyVer->id,
                'school_id'           => $this->school->school_id,
                'justification'       => 'اختبار قالب فارغ',
                'status'              => 'completed',
            ]);

            $emptyReadiness = $this->getJson("/api/v1/ai/evidences/{$emptyVer->id}/readiness");
            $emptyReadiness->assertStatus(200)
                ->assertJsonPath('data.status', 'empty_template')
                ->assertJsonPath('data.willCallGemini', false)
                ->assertJsonPath('data.matchedTemplateId', $tplCode)
                ->assertJsonPath('data.matchedIndicatorCode', $indCode);

            // 2. اختبار القالب المعبأ بمحتوى ميداني -> ready_gemini ثم الفحص بنجاح 201
            $filledMd = $rawMd . "\n\n## التنفيذ الفعلي\n"
                . "| 1 | تطبيق البرنامج التنفيذي الميداني للمؤشر {$indCode} | توثيق كامل الإجراءات والزيارات الميدانية واللجان المدرسية خلال الفصل الدراسي | مكتمل ومعتمد |\n";
            $filledTemp = $docxService->generateDocxFromMarkdown($tplCode, $filledMd, ['schoolName' => 'مدرسة الاختبار']);
            $filledRel = "test_slice12/{$tplCode}_filled.docx";
            Storage::disk('local')->put($filledRel, (string) file_get_contents($filledTemp));
            @unlink($filledTemp);

            $filledDoc = SchoolDocument::create([
                'school_id'          => $this->school->school_id,
                'title'              => "شاهد معبأ {$tplCode}",
                'document_type'      => 'plan',
                'created_by_user_id' => $this->evaluator->user_id,
            ]);
            $filledVer = DocumentVersion::create([
                'school_id'          => $this->school->school_id,
                'school_document_id' => $filledDoc->id,
                'version_no'         => 1,
                'is_current'         => true,
                'file_name'          => "{$tplCode}_filled.docx",
                'storage_uri'        => $filledRel,
                'file_size'          => 2048,
                'mime_type'          => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ]);
            EvidenceLink::create([
                'evaluation_id'       => $this->evaluation->evaluation_id,
                'indicator_id'        => $indicator->indicator_id,
                'document_version_id' => $filledVer->id,
                'school_id'           => $this->school->school_id,
                'justification'       => 'اختبار شاهد معبأ',
                'status'              => 'completed',
            ]);

            $filledReadiness = $this->getJson("/api/v1/ai/evidences/{$filledVer->id}/readiness");
            $filledReadiness->assertStatus(200)
                ->assertJsonPath('data.status', 'ready_gemini')
                ->assertJsonPath('data.willCallGemini', true)
                ->assertJsonPath('data.matchedTemplateId', $tplCode)
                ->assertJsonPath('data.matchedIndicatorCode', $indCode);
            $this->assertGreaterThanOrEqual(35, (int) $filledReadiness->json('data.meaningfulCharCount'));

            $inspectRes = $this->postJson("/api/v1/ai/evidences/{$filledVer->id}/inspect");
            $inspectRes->assertStatus(201)
                ->assertJsonPath('data.templateId', $tplCode)
                ->assertJsonPath('data.indicatorCode', $indCode)
                ->assertJsonPath('data.complianceScore', 90);
        }

        // التحقق من تضمين aiReadiness في GET /api/v1/evidences
        $listRes = $this->getJson('/api/v1/evidences');
        $listRes->assertStatus(200);
        $firstItem = collect($listRes->json('data.evidences'))->first();
        $this->assertArrayHasKey('aiReadiness', $firstItem);
    }

    public function test_docx_preview_content_endpoint_returns_structured_blocks_and_enforces_isolation(): void
    {
        Sanctum::actingAs($this->evaluator);
        $res = $this->getJson("/api/v1/document-versions/{$this->pilotDocxVersion->id}/preview-content");
        $res->assertStatus(200)
            ->assertJsonPath('data.mode', 'docx')
            ->assertJsonPath('data.readable', true);
        $this->assertNotEmpty($res->json('data.blocks'));

        Sanctum::actingAs($this->otherEvaluator);
        $this->getJson("/api/v1/document-versions/{$this->pilotDocxVersion->id}/preview-content")
            ->assertStatus(404);
    }

    public function test_evidence_inspection_includes_section_five_and_structured_missing_details_plus_linked_scores(): void
    {
        config()->set('services.ai.provider', 'gemini');
        config()->set('services.ai.gemini.api_key', 'AIzaTestMissingDetailsKey');
        config()->set('services.ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta');
        config()->set('services.ai.gemini.model', 'gemini-2.5-flash');

        $capturedPrompt = '';
        Http::fake([
            'generativelanguage.googleapis.com/*' => function ($request) use (&$capturedPrompt) {
                $body = json_decode((string) $request->body(), true);
                $capturedPrompt = (string) ($body['contents'][0]['parts'][0]['text'] ?? '');

                return Http::response([
                    'candidates' => [[
                        'content' => [
                            'parts' => [[
                                'text' => json_encode([
                                    'extracted_summary' => 'وثيقة خطة مدرسية تنقصها خانات المصادقة في القسم خامساً.',
                                    'compliance_status' => 'partial',
                                    'compliance_score'  => 62,
                                    'matched_elements'  => ['مصفوفة الأهداف التشغيلية'],
                                    'missing_details'   => [[
                                        'location' => 'القسم خامساً — التوثيق والمصادقة الرسمية للوثيقة',
                                        'issue'    => 'خانة مصادقة مدير المدرسة والتاريخ فارغة',
                                        'action'   => 'إضافة اسم مدير المدرسة والتوقيع والختم الرسمي والتاريخ.',
                                    ]],
                                ], JSON_UNESCAPED_UNICODE),
                            ]],
                        ],
                    ]],
                ], 200);
            },
        ]);

        Sanctum::actingAs($this->evaluator);
        $inspectRes = $this->postJson("/api/v1/ai/evidences/{$this->pilotDocxVersion->id}/inspect", [
            'templateId'  => 'STD-01-1',
            'indicatorId' => $this->pilotIndicator->indicator_id,
            'force'       => true,
        ]);

        $inspectRes->assertStatus(201)
            ->assertJsonPath('data.missingDetails.0.location', 'القسم خامساً — التوثيق والمصادقة الرسمية للوثيقة')
            ->assertJsonPath('data.missingDetails.0.issue', 'خانة مصادقة مدير المدرسة والتاريخ فارغة');

        $this->assertStringContainsString('خامساً: التوثيق والمصادقة الرسمية للوثيقة', $capturedPrompt);
        $this->assertStringContainsString('📍 القسم خامساً', (string) ($inspectRes->json('data.missingElements.0') ?? ''));

        // التحقق من تضمين الدرجة الحالية (score) في linkedIndicators داخل GET /api/v1/evidences
        $evRes = $this->getJson('/api/v1/evidences');
        $evRes->assertStatus(200);
        $targetEv = collect($evRes->json('data.evidences'))->firstWhere('id', $this->pilotDocxVersion->id);
        $this->assertNotNull($targetEv);
        $this->assertArrayHasKey('score', $targetEv['linkedIndicators'][0]);
        $this->assertSame(3, $targetEv['linkedIndicators'][0]['score']);
    }

    public function test_stage1_summary_persists_in_recommendations_and_supervision_review_surfaces_ai_insights(): void
    {
        config()->set('services.ai.provider', 'deterministic-fallback');
        config()->set('services.ai.gemini.api_key', '');

        // 1. فحص شاهد متدني مقابل درجة 3 لإنتاج تناقض case_6
        AiEvidenceInspection::create([
            'school_id'            => $this->school->school_id,
            'document_version_id'  => $this->pilotDocxVersion->id,
            'indicator_id'         => $this->pilotIndicator->indicator_id,
            'requested_by_user_id' => $this->evaluator->user_id,
            'template_id'          => 'STD-01-1',
            'ai_provider'          => 'gemini-2.5-flash',
            'extracted_summary'    => 'خطة ناقصة جداً.',
            'compliance_status'    => AiEvidenceInspection::STATUS_NON_COMPLIANT,
            'compliance_score'     => 28,
            'matched_elements'     => [],
            'missing_elements'     => ['📍 القسم رابعاً | النقص: الجدول فارغ ← المطلوب: تعبئة الأهداف'],
            'inspected_at'         => now(),
        ]);

        Sanctum::actingAs($this->evaluator);
        $analysisRes = $this->postJson('/api/v1/ai/analyses', ['force' => true]);
        $analysisRes->assertStatus(201)
            ->assertJsonPath('data.stage1Summary.inspectedCount', 1)
            ->assertJsonPath('data.stage1Summary.discrepanciesCount', 1);

        $analysisId = (int) $analysisRes->json('data.analysisId');
        $recsRes = $this->getJson("/api/v1/ai/analyses/{$analysisId}/recommendations");
        $recsRes->assertStatus(200)
            ->assertJsonPath('data.stage1Summary.inspectedCount', 1)
            ->assertJsonPath('data.stage1Summary.items.0.hasDiscrepancy', true);

        // 2. ربط إجراء خطة تحسين بتوصية AI معدّلة بشرياً مع مؤشر قياس الأثر
        $plan = \App\Models\ImprovementPlan::create([
            'school_id'          => $this->school->school_id,
            'evaluation_id'      => $this->evaluation->evaluation_id,
            'cycle_id'           => $this->evaluation->cycle_id,
            'created_by_user_id' => $this->evaluator->user_id,
            'plan_type'          => 'QualityImprovement',
            'title'              => 'خطة التحسين الاختبارية',
            'academic_year'      => '2026/2027',
            'start_date'         => now()->toDateString(),
            'end_date'           => now()->addMonths(3)->toDateString(),
            'version_number'     => 1,
            'status'             => 'InProgress',
        ]);
        $area = \App\Models\ImprovementArea::create([
            'school_id'     => $this->school->school_id,
            'evaluation_id' => $this->evaluation->evaluation_id,
            'indicator_id'  => $this->pilotIndicator->indicator_id,
            'name'          => 'تطوير الخطة العامة',
            'priority'      => 'high',
            'target_score'  => 3,
            'status'        => 'in_progress',
        ]);
        \App\Models\PlanImprovementArea::create([
            'plan_id' => $plan->plan_id,
            'area_id' => $area->area_id,
        ]);
        $action = \App\Models\ImprovementAction::create([
            'plan_id'                        => $plan->plan_id,
            'area_id'                        => $area->area_id,
            'title'                          => 'استكمال محضر المشاركة والخطة',
            'responsible_person_description' => 'منسق الجودة',
            'start_date'                     => now()->toDateString(),
            'due_date'                       => now()->addMonths(2)->toDateString(),
            'status'                         => 'InProgress',
            'completion_percentage'          => 25,
            'progress_description'           => 'تنفيذ ورشة التخطيط | مؤشر قياس الأثر: رفع توافق الشاهد إلى 90%',
            'baseline_score'                 => 1,
            'baseline_target_score'          => 3,
            'baseline_gap'                   => 2,
        ]);
        \App\Models\AiRecommendation::create([
            'analysis_id'           => $analysisId,
            'improvement_action_id' => $action->action_id,
            'type'                  => 'draft',
            'title'                 => 'استكمال محضر المشاركة والخطة',
            'description'           => 'تنفيذ ورشة التخطيط | مؤشر قياس الأثر: رفع توافق الشاهد إلى 90%',
            'priority'              => 'High',
            'human_modifications'   => 'تم تعديل الجدول الزمني ومؤشر الأثر بواسطة مقيّم المدرسة.',
            'status'                => 'Modified',
        ]);

        // 3. التحقق من ظهور aiAdvisorySummary + sourceType + humanModifications + impactMetric في مراجعة المشرف
        Sanctum::actingAs($this->supervisor);
        $reviewRes = $this->getJson("/api/v1/evaluation-submissions/{$this->evaluation->evaluation_id}/review");
        $reviewRes->assertStatus(200);

        $flatIndicators = collect($reviewRes->json('data.indicators'));
        $pilotIndPayload = $flatIndicators->firstWhere('indicatorId', $this->pilotIndicator->indicator_id);
        $this->assertNotNull($pilotIndPayload);
        $this->assertTrue((bool) ($pilotIndPayload['aiAdvisorySummary']['hasDiscrepancyCase6'] ?? false));
        $this->assertSame(28, $pilotIndPayload['evidences'][0]['latestAiInspection']['complianceScore'] ?? null);

        $planActions = collect($reviewRes->json('data.planDetails.actions'));
        $linkedAct = $planActions->firstWhere('actionId', $action->action_id);
        $this->assertNotNull($linkedAct);
        $this->assertSame('ai_modified', $linkedAct['sourceType']);
        $this->assertSame('رفع توافق الشاهد إلى 90%', $linkedAct['impactMetric']);
        $this->assertSame('تم تعديل الجدول الزمني ومؤشر الأثر بواسطة مقيّم المدرسة.', $linkedAct['humanModifications']);
    }
}
