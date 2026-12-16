<?php

namespace Database\Seeders;

use App\Enums\ProgressLevel;
use App\Models\AiEvidenceInspection;
use App\Models\AuditLog;
use App\Models\CompletionRequest;
use App\Models\CompletionRequestItem;
use App\Models\CycleParticipation;
use App\Models\DocumentVersion;
use App\Models\Evaluation;
use App\Models\EvaluationCycle;
use App\Models\EvaluationResult;
use App\Models\EvaluationSubmission;
use App\Models\EvidenceLink;
use App\Models\ImprovementAction;
use App\Models\ImprovementArea;
use App\Models\ImprovementPlan;
use App\Models\Indicator;
use App\Models\IndicatorEvidenceRequirement;
use App\Models\IndicatorScoreDescriptor;
use App\Models\InternalReviewNote;
use App\Models\Ministry;
use App\Models\Notification;
use App\Models\PlanImprovementArea;
use App\Models\Report;
use App\Models\Role;
use App\Models\School;
use App\Models\SchoolDocument;
use App\Models\SchoolEnrollmentMetric;
use App\Models\SchoolFacility;
use App\Models\SchoolStaffMetric;
use App\Models\ScoreLevel;
use App\Models\Standard;
use App\Models\StandardVersion;
use App\Models\SupervisionDeficiencyNote;
use App\Models\SupervisorNote;
use App\Models\User;
use App\Models\UserRole;
use App\Services\AI\DocxTemplateService;
use App\Services\AuditLoggerService;
use App\Services\StandardManagementService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

/**
 * Seeder: ProductionSimulationSeeder
 *
 * محاكاة سنة تشغيلية كاملة (3 إصدارات معيارية متعاقبة، 3 دورات تقييمية، 10 مدارس عبر محافظتين)
 * لاختبار كافة القواعد البرمجية وحالات الحوكمة والاستكمال والصلاحيات دفعة واحدة.
 */
class ProductionSimulationSeeder extends Seeder
{
    private const SAMPLE_PDF = "%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\nxref\n0 4\n0000000000 65535 f \ntrailer << /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF";

    public function run(): void
    {
        if (!app()->environment(['local', 'testing'])) {
            throw new \RuntimeException('ProductionSimulationSeeder is restricted to local and testing environments only.');
        }

        $defaultPassword = env('SEED_DEFAULT_PASSWORD');
        if (empty($defaultPassword)) {
            throw new \RuntimeException('Environment variable SEED_DEFAULT_PASSWORD must be defined.');
        }
        $passwordHash = Hash::make($defaultPassword);

        // 1. البيانات المرجعية الأساسية (الأدوار، الصلاحيات، الوزارة، المحافظات، المديريات، أدوات التحقق)
        $this->call([
            RoleSeeder::class,
            PermissionSeeder::class,
            RolePermissionSeeder::class,
            MinistrySeeder::class,
            GovernorateSeeder::class,
            DirectorateSeeder::class,
            VerificationToolSeeder::class,
        ]);

        // 2. بناء الإصدارات المعيارية الثلاثة والدورات الثلاث بالترتيب المعتمد
        [$v2024, $v2025, $v2026, $cycle1, $cycle2, $cycle3] = $this->seedVersionsAndCycles();

        // 3. تهيئة المدارس العشر (6 أمانة العاصمة + 4 محافظة تعز) والمستخدمين والإحصاءات المدرسية
        $schools = $this->seedTenSchools();
        $this->seedSchoolMetricsAndFacilities($schools);
        [$usersByKey, $supervisorMinistry, $supervisorTaiz] = $this->seedUsers($schools, $passwordHash);

        // 4. تسجيل مشاركات المدارس العشر في الدورات الثلاث (30 صفاً في cycle_participations)
        foreach ([$cycle1, $cycle2, $cycle3] as $cycle) {
            foreach ($schools as $school) {
                CycleParticipation::firstOrCreate([
                    'cycle_id'  => $cycle->cycle_id,
                    'school_id' => $school->school_id,
                ]);
            }
        }

        // 5. بذر تقييمات الدورة الأولى (v2024.1 - Closed) والثانية (v2025.1 - Closed) لجميع المدارس الـ 10
        $this->seedHistoricalCycle($cycle1, $schools, $usersByKey, 'baseline');
        $this->seedHistoricalCycle($cycle2, $schools, $usersByKey, 'varied');

        // 6. بذر حالات المدارس العشر في الدورة الثالثة الجارية (v2025.1 - Active)
        $this->seedCycle3Scenarios($cycle3, $schools, $usersByKey, $supervisorMinistry, $supervisorTaiz);

        // 7. بذر سجل التدقيق الأمني والإجرائي (> 25 سجلاً لتغذية الترقيم وسجل المتابعة)
        $this->seedAuditLogs($schools, $usersByKey, $supervisorMinistry, $supervisorTaiz, $v2025);
    }

    /**
     * بناء الإصدارات المعيارية الثلاثة (v2024.1 Archived, v2025.1 Active, v2026.1 Draft) والدورات الثلاث.
     */
    private function seedVersionsAndCycles(): array
    {
        $standardService = app(StandardManagementService::class);

        // بناء v2024.1 أولاً عبر البذور المرجعية ثم تسميته v2024.1
        $v2024 = StandardVersion::where('version_no', 'v2024.1')->first();
        if (!$v2024) {
            $this->call([
                StandardVersionSeeder::class,
                ScoreLevelSeeder::class,
                StandardSeeder::class,
                SubStandardSeeder::class,
                IndicatorSeeder::class,
                IndicatorScoreDescriptorSeeder::class,
                IndicatorEvidenceRequirementSeeder::class,
                IndicatorVerificationMethodSeeder::class,
            ]);

            $v2024 = StandardVersion::where('version_no', '2026.1')->firstOrFail();
            $v2024->update([
                'version_no'         => 'v2024.1',
                'issue_date'         => '2024-01-01',
                'source_number'      => 'قرار وزاري رقم (1) لسنة 2024م',
                'source_description' => 'الإصدار التأسيسي الأول لمعايير تقويم الجودة المدرسية (2024م).',
                'status'             => StandardVersion::STATUS_ACTIVE,
            ]);
        }

        // إنشاء الدورة الأولى (التأسيسية - Closed) أثناء كون v2024.1 Active لتجاوز خطاف EvaluationCycle::creating
        $cycle1 = EvaluationCycle::updateOrCreate(
            ['academic_year' => '2023/2024', 'version_id' => $v2024->version_id],
            [
                'name'                => 'الدورة التأسيسية الأولى للعام الدراسي 2023/2024',
                'scope_governorate'   => null,
                'start_date'          => now()->subMonths(12)->toDateString(),
                'end_date'            => now()->subMonths(10)->toDateString(),
                'max_completion_days' => 14,
                'status'              => 'Closed',
            ]
        );

        // استنساخ v2025.1 من v2024.1 وتفعيله (يحوّل v2024.1 تلقائياً إلى Archived عبر StandardVersion::booted)
        $v2025 = StandardVersion::where('version_no', 'v2025.1')->first();
        if (!$v2025) {
            $v2025 = $standardService->cloneVersion($v2024, [
                'version_no'         => 'v2025.1',
                'issue_date'         => '2025-01-01',
                'source_number'      => 'قرار وزاري رقم (1) لسنة 2025م',
                'source_description' => 'الإصدار المحدث لمعايير تقويم الجودة المدرسية للعام 2025م.',
            ]);
        }
        if ($v2025->status !== StandardVersion::STATUS_ACTIVE) {
            $v2025->update(['status' => StandardVersion::STATUS_ACTIVE]);
        }

        // الدورة الثانية (السابقة - Closed) مرتبطة بـ v2025.1
        $cycle2 = EvaluationCycle::updateOrCreate(
            ['academic_year' => '2024/2025', 'version_id' => $v2025->version_id],
            [
                'name'                => 'الدورة التقييمية الثانية للعام الدراسي 2024/2025',
                'scope_governorate'   => null,
                'start_date'          => now()->subMonths(6)->toDateString(),
                'end_date'            => now()->subMonths(4)->toDateString(),
                'max_completion_days' => 14,
                'status'              => 'Closed',
            ]
        );

        // الدورة الثالثة (الجارية - Active) مرتبطة بـ v2025.1 وبنطاق مركزي عام (null) ونسبة انقضاء 82%
        $cycle3 = EvaluationCycle::updateOrCreate(
            ['academic_year' => '2025/2026', 'version_id' => $v2025->version_id],
            [
                'name'                => 'الدورة التقييمية الثالثة (الجارية) 2025/2026',
                'scope_governorate'   => null,
                'start_date'          => now()->subDays(82)->toDateString(),
                'end_date'            => now()->addDays(18)->toDateString(),
                'max_completion_days' => 14,
                'status'              => 'Active',
            ]
        );

        // استنساخ v2026.1 بحالة Draft من v2025.1 مع تعديلات مقصودة لتغذية Diff Log
        $v2026 = StandardVersion::where('version_no', 'v2026.1')->first();
        if (!$v2026) {
            $v2026 = $standardService->cloneVersion($v2025, [
                'version_no'         => 'v2026.1',
                'issue_date'         => '2026-01-01',
                'source_number'      => 'مسودة مراجعة 2026م',
                'source_description' => 'مسودة التحديث المعياري لعام 2026م قيد المراجعة في ورشة المعايير.',
            ]);

            // إعادة معايرة وزن معيارين رئيسيين (+1% و -1%) مع مواءمة المعايير الفرعية والمؤشرات التابعة لضمان التوازن الثلاثي 100%
            $draftStandards = Standard::where('version_id', $v2026->version_id)
                ->with('subStandards')
                ->orderBy('standard_id')
                ->get();

            if ($draftStandards->count() >= 2) {
                $std1 = $draftStandards[0];
                $std2 = $draftStandards[1];
                $sub1 = $std1->subStandards->sortBy('sub_standard_id')->first();
                $sub2 = $std2->subStandards->sortBy('sub_standard_id')->first();

                if ($sub1 && $sub2) {
                    $standardService->updateWeights(
                        $v2026,
                        [
                            ['standard_id' => $std1->standard_id, 'weight' => round((float) $std1->weight + 1.00, 2)],
                            ['standard_id' => $std2->standard_id, 'weight' => round((float) $std2->weight - 1.00, 2)],
                        ],
                        null,
                        [
                            ['sub_standard_id' => $sub1->sub_standard_id, 'weight' => round((float) $sub1->weight + 1.00, 2)],
                            ['sub_standard_id' => $sub2->sub_standard_id, 'weight' => round((float) $sub2->weight - 1.00, 2)],
                        ]
                    );
                }
            }

            // تعديل عنوان ووصف مؤشرين في المسودة v2026.1
            $draftIndicators = Indicator::whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $v2026->version_id))
                ->orderBy('indicator_id')
                ->take(2)
                ->get();

            foreach ($draftIndicators as $idx => $ind) {
                $ind->update([
                    'name'        => $ind->name . ' (محدّث 2026)',
                    'description' => ($ind->description ?? $ind->name) . ' — صياغة مطورة لمسودة إصدار v2026.1 رقم ' . ($idx + 1) . '.',
                ]);
            }
        }

        return [$v2024, $v2025, $v2026, $cycle1, $cycle2, $cycle3];
    }

    /**
     * تهيئة المدارس العشر (6 أمانة العاصمة + 4 محافظة تعز).
     *
     * @return array<int, School>
     */
    private function seedTenSchools(): array
    {
        $defs = [
            1 => [
                'identification_data'  => 'SCH-AMANA-2026-001',
                'school_name'          => 'مدرسة بلقيس الثانوية للبنات',
                'educational_stage'    => 'ثانوي (10-12)',
                'governorate_id'       => 1,
                'directorate_id'       => 1,
                'educational_district' => 'مديرية التحرير',
                'governorate'          => 'أمانة العاصمة',
                'school_type'          => 'government',
            ],
            2 => [
                'identification_data'  => 'SCH-AMANA-2026-002',
                'school_name'          => 'مدرسة أروى النموذجية للبنات',
                'educational_stage'    => 'أساسي وثانوي (1-12)',
                'governorate_id'       => 1,
                'directorate_id'       => 2,
                'educational_district' => 'مديرية الصافية',
                'governorate'          => 'أمانة العاصمة',
                'school_type'          => 'government',
            ],
            3 => [
                'identification_data'  => 'SCH-AMANA-2026-003',
                'school_name'          => 'مدرسة بغداد الأساسية الثانوية',
                'educational_stage'    => 'أساسي وثانوي (1-12)',
                'governorate_id'       => 1,
                'directorate_id'       => 3,
                'educational_district' => 'مديرية الوحدة',
                'governorate'          => 'أمانة العاصمة',
                'school_type'          => 'government',
            ],
            4 => [
                'identification_data'  => 'SCH-TAIZ-2026-002',
                'school_name'          => 'مدرسة تعز النموذجية للبنات',
                'educational_stage'    => 'ثانوي (10-12)',
                'governorate_id'       => 3,
                'directorate_id'       => 12,
                'educational_district' => 'مديرية القاهرة',
                'governorate'          => 'محافظة تعز',
                'school_type'          => 'government',
            ],
            5 => [
                'identification_data'  => 'SCH-AMANA-2026-004',
                'school_name'          => 'مدارس الرشيد الحديثة الأهلية',
                'educational_stage'    => 'أساسي وثانوي (1-12)',
                'governorate_id'       => 1,
                'directorate_id'       => 4,
                'educational_district' => 'مديرية معين',
                'governorate'          => 'أمانة العاصمة',
                'school_type'          => 'private',
            ],
            6 => [
                'identification_data'  => 'SCH-TAIZ-2026-001',
                'school_name'          => 'مدرسة الفاروق الأساسية للبنين',
                'educational_stage'    => 'أساسي (1-9)',
                'governorate_id'       => 3,
                'directorate_id'       => 11,
                'educational_district' => 'مديرية المظفر',
                'governorate'          => 'محافظة تعز',
                'school_type'          => 'government',
            ],
            7 => [
                'identification_data'  => 'SCH-TAIZ-2026-003',
                'school_name'          => 'مدرسة السعيد الثانوية',
                'educational_stage'    => 'ثانوي (10-12)',
                'governorate_id'       => 3,
                'directorate_id'       => 13,
                'educational_district' => 'مديرية صالة',
                'governorate'          => 'محافظة تعز',
                'school_type'          => 'government',
            ],
            8 => [
                'identification_data'  => 'SCH-AMANA-2026-005',
                'school_name'          => 'مدارس الأقصى الأهلية النموذجية',
                'educational_stage'    => 'أساسي وثانوي (1-12)',
                'governorate_id'       => 1,
                'directorate_id'       => 5,
                'educational_district' => 'مديرية السبعين',
                'governorate'          => 'أمانة العاصمة',
                'school_type'          => 'private',
            ],
            9 => [
                'identification_data'  => 'SCH-AMANA-2026-006',
                'school_name'          => 'مدرسة الشهيد الكبسي الثانوية',
                'educational_stage'    => 'ثانوي (10-12)',
                'governorate_id'       => 1,
                'directorate_id'       => 6,
                'educational_district' => 'مديرية الثورة',
                'governorate'          => 'أمانة العاصمة',
                'school_type'          => 'government',
            ],
            10 => [
                'identification_data'  => 'SCH-TAIZ-2026-004',
                'school_name'          => 'مدرسة النور الأساسية الثانوية',
                'educational_stage'    => 'أساسي وثانوي (1-12)',
                'governorate_id'       => 3,
                'directorate_id'       => 11,
                'educational_district' => 'مديرية المظفر',
                'governorate'          => 'محافظة تعز',
                'school_type'          => 'government',
            ],
        ];

        $schools = [];
        foreach ($defs as $idx => $def) {
            $schools[$idx] = School::updateOrCreate(
                ['identification_data' => $def['identification_data']],
                array_merge($def, ['status' => 'Active'])
            );
        }

        return $schools;
    }

    /**
     * تهيئة المستخدمين والأدوار (مشرف مركزي، مشرف تعز، مقيّمو المدارس الـ 10، ومديرو مدارس).
     */
    private function seedUsers(array $schools, string $passwordHash): array
    {
        $ministry = Ministry::where('ministry_name', 'وزارة التربية والتعليم والبحث العلمي')->firstOrFail();
        $roles = Role::all()->keyBy('role_name');

        $createUser = function (array $attrs, string $roleName) use ($passwordHash, $roles): User {
            $user = User::updateOrCreate(
                ['username' => $attrs['username']],
                array_merge($attrs, [
                    'password_hash' => $passwordHash,
                    'status'        => 'Active',
                ])
            );

            $role = $roles->get($roleName);
            if ($role) {
                UserRole::firstOrCreate(
                    ['user_id' => $user->user_id, 'role_id' => $role->role_id],
                    ['assigned_at' => now(), 'revoked_at' => null, 'active' => true]
                );
                UserRole::where('user_id', $user->user_id)
                    ->where('role_id', '!=', $role->role_id)
                    ->delete();
            }

            return $user;
        };

        $usersByKey = [];
        $usersByKey['admin'] = $createUser([
            'username'    => 'admin',
            'full_name'   => 'مدير النظام',
            'email'       => 'admin@school-eval.gov.ye',
            'user_type'   => 'system',
            'school_id'   => null,
            'ministry_id' => null,
        ], 'admin');

        $supervisorMinistry = $createUser([
            'username'    => 'supervisor_ministry',
            'full_name'   => 'مشرف وزاري مركزي',
            'email'       => 'supervisor@moe.gov.ye',
            'user_type'   => 'ministry',
            'school_id'   => null,
            'ministry_id' => $ministry->ministry_id,
            'governorate' => null,
        ], 'ministry_supervisor');

        $supervisorTaiz = $createUser([
            'username'    => 'supervisor_taiz',
            'full_name'   => 'مشرف إقليمي — محافظة تعز',
            'email'       => 'supervisor.taiz@moe.gov.ye',
            'user_type'   => 'ministry',
            'school_id'   => null,
            'ministry_id' => $ministry->ministry_id,
            'governorate' => 'محافظة تعز',
        ], 'ministry_supervisor');

        $usersByKey['standards_manager'] = $createUser([
            'username'    => 'standards_manager_ministry',
            'full_name'   => 'مسؤول المعايير الوزارية',
            'email'       => 'standards.manager@moe.gov.ye',
            'user_type'   => 'ministry',
            'school_id'   => null,
            'ministry_id' => $ministry->ministry_id,
            'governorate' => null,
        ], 'ministry_standards_manager');

        foreach ($schools as $idx => $school) {
            $usersByKey["eval_{$idx}"] = $createUser([
                'username'    => "evaluator_school_{$idx}",
                'full_name'   => "مقيّم الجودة — مدرسة {$idx}",
                'email'       => "evaluator.s{$idx}@school-eval.edu.ye",
                'user_type'   => 'school',
                'school_id'   => $school->school_id,
                'ministry_id' => null,
            ], 'school_evaluator');
        }

        // حسابات مديري مدارس للمدارس 1، 2، 3، 5، 8
        foreach ([1, 2, 3, 5, 8] as $idx) {
            $usersByKey["principal_{$idx}"] = $createUser([
                'username'    => "principal_school_{$idx}",
                'full_name'   => "مدير المدرسة — مدرسة {$idx}",
                'email'       => "principal.s{$idx}@school-eval.edu.ye",
                'user_type'   => 'school',
                'school_id'   => $schools[$idx]->school_id,
                'ministry_id' => null,
            ], 'school_principal');
        }

        return [$usersByKey, $supervisorMinistry, $supervisorTaiz];
    }

    /**
     * بذر نتائج الدورتين السابقتين المغلقتين (v2024.1 و v2025.1) لجميع المدارس الـ 10.
     */
    private function seedHistoricalCycle(EvaluationCycle $cycle, array $schools, array $usersByKey, string $mode): void
    {
        $versionId = (int) $cycle->version_id;
        $scoreLevelMap = $this->getScoreLevelMap($versionId);
        $descriptorMap = $this->getDescriptorMap($versionId);
        $indicators = $this->getIndicatorsForVersion($versionId);

        foreach ($schools as $idx => $school) {
            $evaluator = $usersByKey["eval_{$idx}"];
            $eval = Evaluation::updateOrCreate(
                ['cycle_id' => $cycle->cycle_id, 'school_id' => $school->school_id],
                ['created_by_user_id' => $evaluator->user_id, 'status' => 'Completed']
            );

            if (EvaluationResult::where('evaluation_id', $eval->evaluation_id)->exists()) {
                continue;
            }

            $rows = [];
            $now = now();
            foreach ($indicators as $i => $ind) {
                if ($mode === 'baseline') {
                    $score = ($i + $idx) % 4 === 0 ? 1 : (($i + $idx) % 3 === 0 ? 3 : 2);
                } else {
                    // الدورة الثانية: المدارس 1-5 تحسن، 6-7 تراجع طفيف، 8-10 ثبات
                    if ($idx <= 5) {
                        $score = ($i + $idx) % 5 === 0 ? 2 : 3;
                    } elseif ($idx <= 7) {
                        $score = ($i + $idx) % 3 === 0 ? 1 : 2;
                    } else {
                        $score = ($i + $idx) % 4 === 0 ? 1 : (($i + $idx) % 3 === 0 ? 3 : 2);
                    }
                }

                $scoreLevelId = $scoreLevelMap[$score];
                $descriptorId = $descriptorMap["{$ind->indicator_id}_{$scoreLevelId}"];

                $rows[] = [
                    'evaluation_id'       => $eval->evaluation_id,
                    'indicator_id'        => $ind->indicator_id,
                    'score_descriptor_id' => $descriptorId,
                    'standard_version_id' => $versionId,
                    'evaluator_user_id'   => $evaluator->user_id,
                    'score'               => $score,
                    'textual_result'      => "تقييم تاريخي مرصود للمؤشر {$ind->code} في {$cycle->academic_year}.",
                    'completion_status'   => 'Completed',
                    'is_excluded'         => false,
                    'created_at'          => $now,
                    'updated_at'          => $now,
                ];
            }
            EvaluationResult::insert($rows);

            $report = Report::create([
                'evaluation_id' => $eval->evaluation_id,
                'generated_at'  => $cycle->end_date,
                'status'        => 'Final',
            ]);

            $year = explode('/', $cycle->academic_year)[0] ?? '2024';
            $trackingCode = $this->buildTrackingCode($eval->evaluation_id, $report->report_id, $school, 1, $year);
            EvaluationSubmission::create([
                'report_id'            => $report->report_id,
                'submitted_by_user_id' => $evaluator->user_id,
                'attempt_no'           => 1,
                'submitted_at'         => $cycle->end_date,
                'status'               => 'Completed',
                'tracking_code'        => $trackingCode,
                'digital_hash'         => hash('sha256', "{$eval->evaluation_id}|{$report->report_id}|1|{$trackingCode}"),
            ]);
        }
    }

    /**
     * بذر سيناريوهات المدارس العشر في الدورة الثالثة الجارية (Active).
     */
    private function seedCycle3Scenarios(
        EvaluationCycle $cycle,
        array $schools,
        array $usersByKey,
        User $supervisorMinistry,
        User $supervisorTaiz
    ): void {
        $versionId = (int) $cycle->version_id;
        $scoreLevelMap = $this->getScoreLevelMap($versionId);
        $indicators = $this->getIndicatorsForVersion($versionId);

        foreach ($schools as $idx => $school) {
            $evaluator = $usersByKey["eval_{$idx}"];
            $principal = $usersByKey["principal_{$idx}"] ?? null;
            $supervisor = $school->governorate === 'محافظة تعز' ? $supervisorTaiz : $supervisorMinistry;

            $statusMap = [
                1  => 'Completed',
                2  => 'Completed',
                3  => 'Submitted',
                4  => 'UnderReview',
                5  => 'NeedsCompletion',
                6  => 'Submitted',
                7  => 'NeedsCompletion',
                8  => 'InProgress',
                9  => 'InProgress',
                10 => 'InProgress',
            ];

            $eval = Evaluation::updateOrCreate(
                ['cycle_id' => $cycle->cycle_id, 'school_id' => $school->school_id],
                ['created_by_user_id' => $evaluator->user_id, 'status' => $statusMap[$idx]]
            );

            // تجنب التكرار عند إعادة التشغيل
            if (EvaluationResult::where('evaluation_id', $eval->evaluation_id)->exists()) {
                if (in_array($idx, [3, 8], true)) {
                    $this->seedAiInspectionDemoRecords($eval, $school, $evaluator, $indicators, $versionId, $scoreLevelMap);
                } elseif ($idx === 9) {
                    $this->seedSchool9UninspectedDocxEvidences($eval, $school, $evaluator, $indicators);
                }
                continue;
            }

            // تحديد عدد المؤشرات المرصودة لكل مدرسة
            $scoreCount = match ($idx) {
                9       => 71,  // ~65%
                10      => 27,  // ~25% (متأخرة عند 82% من زمن الدورة)
                default => $indicators->count(), // 109 كاملة
            };

            $ratedResults = $this->seedEvaluationResults(
                $eval,
                $evaluator,
                $indicators->take($scoreCount),
                $versionId,
                $scoreLevelMap,
                $idx
            );

            // الشواهد: تغطية كاملة للمدارس 1-8، وجزئية للمدرسة 9، ومحدودة للمدرسة 10
            $evidenceCount = match ($idx) {
                9       => 30,
                10      => 5,
                default => $ratedResults->count(),
            };
            $evidenceLinks = $this->seedEvidenceForEvaluation(
                $eval,
                $school,
                $evaluator,
                $indicators->take($evidenceCount),
                $ratedResults,
                $versionId
            );

            // خطط التحسين: للمدارس 1-8 (تغطية كاملة)، والمدرسة 9 (جزئية)، والمدرسة 10 (بدون)
            if ($idx <= 9) {
                $this->seedImprovementPlanForSchool($eval, $cycle, $school, $evaluator, $ratedResults, $idx);
            }

            // التقارير والمحاولات وطلبات الاستكمال حسب كل مدرسة
            $this->seedSubmissionAndGovernanceState(
                $idx,
                $eval,
                $school,
                $evaluator,
                $principal,
                $supervisor,
                $indicators,
                $evidenceLinks
            );

            if (in_array($idx, [3, 8], true)) {
                $this->seedAiInspectionDemoRecords($eval, $school, $evaluator, $indicators, $versionId, $scoreLevelMap);
            } elseif ($idx === 9) {
                $this->seedSchool9UninspectedDocxEvidences($eval, $school, $evaluator, $indicators);
            }
        }
    }

    private function seedEvaluationResults(
        Evaluation $eval,
        User $evaluator,
        Collection $indicators,
        int $versionId,
        array $scoreLevelMap,
        int $schoolIdx
    ): Collection {
        $descriptorMap = $this->getDescriptorMap($versionId);
        $now = now();
        $rows = [];
        foreach ($indicators as $i => $ind) {
            if ($i % 20 === 0) {
                $score = 0;
            } elseif ($i % 11 === 0) {
                $score = 1;
            } elseif ($i % 3 === 0) {
                $score = 2;
            } else {
                $score = 3;
            }

            $scoreLevelId = $scoreLevelMap[$score];
            $descriptorId = $descriptorMap["{$ind->indicator_id}_{$scoreLevelId}"];

            $rows[] = [
                'evaluation_id'       => $eval->evaluation_id,
                'indicator_id'        => $ind->indicator_id,
                'score_descriptor_id' => $descriptorId,
                'standard_version_id' => $versionId,
                'evaluator_user_id'   => $evaluator->user_id,
                'score'               => $score,
                'textual_result'      => "تبرير التقييم للمؤشر {$ind->code} — مدرسة {$schoolIdx}.",
                'completion_status'   => 'Completed',
                'is_excluded'         => false,
                'created_at'          => $now,
                'updated_at'          => $now,
            ];
        }
        EvaluationResult::insert($rows);

        return EvaluationResult::where('evaluation_id', $eval->evaluation_id)
            ->get()
            ->keyBy('indicator_id');
    }

    private function seedEvidenceForEvaluation(
        Evaluation $eval,
        School $school,
        User $evaluator,
        Collection $indicators,
        Collection $ratedResults,
        int $versionId
    ): Collection {
        $doc = SchoolDocument::create([
            'school_id'          => $school->school_id,
            'title'              => "ملف الشواهد الشامل — {$school->school_name}",
            'document_type'      => 'record',
            'description'        => 'ملف شواهد موثق لتغطية مؤشرات الدورة الثالثة.',
            'created_by_user_id' => $evaluator->user_id,
        ]);

        $fileName = "sim_school_{$school->school_id}_evidence_v1.pdf";
        $storageUri = "documents/{$school->school_id}/{$fileName}";
        Storage::disk('local')->put($storageUri, self::SAMPLE_PDF);

        $docVersion = DocumentVersion::create([
            'school_document_id' => $doc->id,
            'version_no'         => 1,
            'school_id'          => $school->school_id,
            'is_current'         => true,
            'file_name'          => $fileName,
            'storage_uri'        => $storageUri,
            'file_size'          => strlen(self::SAMPLE_PDF),
            'mime_type'          => 'application/pdf',
            'notes'              => 'نسخة معتمدة للمحاكاة الإنتاجية',
        ]);

        $reqMap = IndicatorEvidenceRequirement::where('standard_version_id', $versionId)
            ->where('required', true)
            ->get()
            ->groupBy('indicator_id');

        $links = collect();
        foreach ($indicators as $ind) {
            $reqIds = ($reqMap->get($ind->indicator_id) ?? collect())
                ->pluck('requirement_id')
                ->map(fn ($id) => (int) $id)
                ->values()
                ->all();

            $links->push(EvidenceLink::create([
                'evaluation_id'        => $eval->evaluation_id,
                'indicator_id'         => $ind->indicator_id,
                'document_version_id'  => $docVersion->id,
                'school_id'            => $school->school_id,
                'evaluation_result_id' => $ratedResults->get($ind->indicator_id)?->result_id,
                'justification'        => "شاهد موثق للمؤشر {$ind->code}.",
                'covered_requirements' => $reqIds,
                'status'               => 'completed',
            ]));
        }

        return $links->keyBy('indicator_id');
    }

    private function seedImprovementPlanForSchool(
        Evaluation $eval,
        EvaluationCycle $cycle,
        School $school,
        User $evaluator,
        Collection $ratedResults,
        int $schoolIdx
    ): void {
        $planStatus = match (true) {
            $schoolIdx === 2                   => 'Completed',
            $schoolIdx === 1                   => 'Active',
            in_array($schoolIdx, [3, 4, 5, 6, 7], true) => 'Submitted',
            default                            => 'Draft',
        };

        $plan = ImprovementPlan::create([
            'school_id'            => $school->school_id,
            'cycle_id'             => $cycle->cycle_id,
            'title'                => "خطة تحسين الجودة — {$school->school_name}",
            'plan_type'            => ImprovementPlan::TYPE_QUALITY_IMPROVEMENT,
            'version_number'       => 1,
            'version_tag'          => in_array($schoolIdx, [3, 4, 5, 6, 7], true) ? 'مرفوعة للمراجعة الوزارية' : 'خطة أساسية',
            'start_date'           => now()->subDays(30)->toDateString(),
            'end_date'             => now()->addMonths(5)->toDateString(),
            'status'               => $planStatus,
            'progress_description' => $schoolIdx === 2 ? ProgressLevel::Complete->value : ProgressLevel::Moderate->value,
            'created_by_user_id'   => $evaluator->user_id,
        ]);

        $lowResults = $ratedResults->filter(fn ($r) => $r->score !== null && $r->score <= 1)->take(3)->values();
        foreach ($lowResults as $k => $res) {
            $isDone = ($schoolIdx === 2) || ($schoolIdx === 1 && $k === 0);
            $pct = $schoolIdx === 2 ? 100 : ($schoolIdx === 1 ? ($k === 0 ? 100 : ($k === 1 ? 40 : 25)) : 25);

            $area = ImprovementArea::create([
                'result_id'    => $res->result_id,
                'indicator_id' => $res->indicator_id,
                'name'         => "مجال تحسين للمؤشر رقم {$res->indicator_id}",
                'priority'     => 'High',
                'target_score' => 3,
                'status'       => $isDone ? ImprovementArea::STATUS_COMPLETED : ImprovementArea::STATUS_IN_PROGRESS,
                'description'  => 'تحسين الأداء للمؤشرات المتدنية.',
            ]);

            PlanImprovementArea::create([
                'plan_id' => $plan->plan_id,
                'area_id' => $area->area_id,
            ]);

            // المدرسة 9: تغطية جزئية (تترك مجالاً واحداً دون إجراء)
            if ($schoolIdx === 9 && $k > 0) {
                continue;
            }

            ImprovementAction::create([
                'plan_id'                        => $plan->plan_id,
                'area_id'                        => $area->area_id,
                'title'                          => "إجراء تحسيني {$k} لمدرسة {$schoolIdx}",
                'responsible_person_description' => 'فريق الجودة بالمدرسة',
                'start_date'                     => now()->subDays(20)->toDateString(),
                'due_date'                       => now()->addDays(40)->toDateString(),
                'status'                         => $isDone ? 'Done' : 'InProgress',
                'completion_percentage'          => $pct,
                'progress_description'           => $isDone ? ProgressLevel::Complete->value : ProgressLevel::Moderate->value,
                'baseline_score'                 => (int) $res->score,
                'baseline_target_score'          => 3,
                'baseline_gap'                   => 3 - (int) $res->score,
            ]);
        }
    }

    private function seedSubmissionAndGovernanceState(
        int $idx,
        Evaluation $eval,
        School $school,
        User $evaluator,
        ?User $principal,
        User $supervisor,
        Collection $indicators,
        Collection $evidenceLinks
    ): void {
        // المدارس 9 و 10: InProgress بدون تقرير بعد؛ المدرسة 8: مسودة تقرير جاهزة لـ preflightCheck
        if (in_array($idx, [8, 9, 10], true)) {
            if ($idx === 8) {
                Report::create([
                    'evaluation_id' => $eval->evaluation_id,
                    'generated_at'  => now()->subDay(),
                    'status'        => 'Draft',
                ]);
            }
            return;
        }

        $reportStatus = in_array($idx, [1, 2], true) ? 'Final' : 'Draft';
        $report = Report::create([
            'evaluation_id' => $eval->evaluation_id,
            'generated_at'  => now()->subDays(5),
            'status'        => $reportStatus,
        ]);

        // مدرسة 3: مع وجود ملاحظة مراجعة داخلية من مدير المدرسة
        if ($idx === 3 && $principal) {
            InternalReviewNote::create([
                'report_id'      => $report->report_id,
                'author_user_id' => $principal->user_id,
                'text'           => 'تمت المراجعة الداخلية للتقرير من قِبل مدير المدرسة، وجميع البيانات مطابقة للواقع.',
            ]);
        }

        $createSub = function (int $attemptNo, string $status, int $daysAgo) use ($eval, $report, $school, $evaluator): EvaluationSubmission {
            $code = $this->buildTrackingCode($eval->evaluation_id, $report->report_id, $school, $attemptNo, '2026');
            return EvaluationSubmission::create([
                'report_id'            => $report->report_id,
                'submitted_by_user_id' => $evaluator->user_id,
                'attempt_no'           => $attemptNo,
                'submitted_at'         => now()->subDays($daysAgo),
                'status'               => $status,
                'tracking_code'        => $code,
                'digital_hash'         => hash('sha256', "{$eval->evaluation_id}|{$report->report_id}|{$attemptNo}|{$code}"),
            ]);
        };

        $indList = $indicators->values();

        switch ($idx) {
            case 1: // Completed + خطة جارية + مذكرة إغلاق إشرافي
                $sub = $createSub(1, 'Completed', 10);
                SupervisorNote::create([
                    'submission_id'  => $sub->submission_id,
                    'author_user_id' => $supervisor->user_id,
                    'text'           => 'مذكرة إغلاق إشرافي: التقييم مكتمل ومعتمد مع متابعة خطة التحسين الجارية.',
                ]);
                break;

            case 2: // Completed + خطة مكتملة 100%
                $createSub(1, 'Completed', 8);
                break;

            case 3: // Submitted (01) + InternalReviewNote
                $createSub(1, 'Submitted', 3);
                break;

            case 4: // UnderReview, attempt_no = 3 (R2), طلبان سابقان Resolved، بدون InternalReviewNote
                $s1 = $createSub(1, 'NeedsCompletion', 20);
                $r1 = CompletionRequest::create([
                    'submission_id'       => $s1->submission_id,
                    'issued_by_user_id'   => $supervisor->user_id,
                    'completion_deadline' => now()->subDays(12),
                    'resolved_at'         => now()->subDays(13),
                    'status'              => 'Resolved',
                ]);
                CompletionRequestItem::create([
                    'request_id'          => $r1->request_id,
                    'indicator_id'        => $indList[0]->indicator_id,
                    'evidence_link_id'    => $evidenceLinks->get($indList[0]->indicator_id)?->id,
                    'missing_description' => 'استيفاء شاهد المحاولة الأولى.',
                    'allowed_actions'     => ['upload_replace_evidence'],
                    'resolution_notes'    => 'تم رفع الشاهد المحدث.',
                    'status'              => 'Resolved',
                ]);

                $s2 = $createSub(2, 'NeedsCompletion', 11);
                $r2 = CompletionRequest::create([
                    'submission_id'       => $s2->submission_id,
                    'issued_by_user_id'   => $supervisor->user_id,
                    'completion_deadline' => now()->subDays(5),
                    'resolved_at'         => now()->subDays(6),
                    'status'              => 'Resolved',
                ]);
                CompletionRequestItem::create([
                    'request_id'          => $r2->request_id,
                    'indicator_id'        => $indList[1]->indicator_id,
                    'evidence_link_id'    => $evidenceLinks->get($indList[1]->indicator_id)?->id,
                    'missing_description' => 'استيفاء مبرر المؤشر في المحاولة الثانية.',
                    'allowed_actions'     => ['edit_justification'],
                    'resolution_notes'    => 'تم تحديث المبرر.',
                    'status'              => 'Resolved',
                ]);

                $createSub(3, 'UnderReview', 2);
                break;

            case 5: // NeedsCompletion, attempt_no = 1 (01), Open, deadline +5d, 4 allowed_actions + SupervisionDeficiencyNote
                $s1 = $createSub(1, 'NeedsCompletion', 4);
                $req = CompletionRequest::create([
                    'submission_id'       => $s1->submission_id,
                    'issued_by_user_id'   => $supervisor->user_id,
                    'completion_deadline' => now()->addDays(5),
                    'status'              => 'Open',
                    'notes'               => 'يرجى استيفاء البنود الأربعة المحددة قبل انتهاء المهلة.',
                ]);

                $actionsMatrix = [
                    0 => ['action' => 'review_score', 'desc' => 'مراجعة تقدير المؤشر وتصحيحه وفق الدليل.'],
                    1 => ['action' => 'edit_justification', 'desc' => 'توضيح مبرر التقدير بشكل تفصيلي.'],
                    2 => ['action' => 'upload_replace_evidence', 'desc' => 'استبدال الشاهد المرفق بنسخة معتمدة.'],
                    3 => ['action' => 'link_improvement_plan', 'desc' => 'ربط المؤشر بإجراء في خطة التحسين.'],
                ];

                foreach ($actionsMatrix as $k => $cfg) {
                    $ind = $indList[$k];
                    $link = $evidenceLinks->get($ind->indicator_id);
                    if ($link) {
                        $link->update(['status' => 'draft']);
                    }
                    CompletionRequestItem::create([
                        'request_id'          => $req->request_id,
                        'indicator_id'        => $ind->indicator_id,
                        'evidence_link_id'    => $link?->id,
                        'missing_description' => $cfg['desc'],
                        'allowed_actions'     => [$cfg['action']],
                        'status'              => 'Pending',
                    ]);

                    SupervisionDeficiencyNote::create([
                        'evaluation_id'         => $eval->evaluation_id,
                        'submission_id'         => $s1->submission_id,
                        'indicator_id'          => $ind->indicator_id,
                        'deficiency_category'   => 'نقص توثيق أو تقدير',
                        'deficiency_categories' => ['نقص توثيق أو تقدير'],
                        'supervisor_note'       => $cfg['desc'],
                        'directives'            => 'تنفيذ الإجراء المطلوب في وضع القفل الجزئي.',
                        'allowed_actions'       => [$cfg['action']],
                        'created_by'            => $supervisor->user_id,
                    ]);
                }

                Notification::create([
                    'recipient_user_id'   => $evaluator->user_id,
                    'title'               => 'طلب استكمال مفتوح',
                    'message'             => 'لديك 4 بنود استكمال مفتوحة بمهلة 5 أيام.',
                    'type'                => 'completion_requested',
                    'related_entity_type' => 'completion_request',
                    'related_entity_id'   => $req->request_id,
                    'is_read'             => false,
                    'created_at'          => now(),
                ]);
                break;

            case 6: // Submitted (R1, attempt_no = 2), مسبوقة بـ S1 NeedsCompletion، طلب #1 UnderReview وبنود Resolved
                $s1 = $createSub(1, 'NeedsCompletion', 7);
                $req = CompletionRequest::create([
                    'submission_id'       => $s1->submission_id,
                    'issued_by_user_id'   => $supervisor->user_id,
                    'completion_deadline' => now()->addDays(3),
                    'status'              => 'UnderReview',
                ]);
                CompletionRequestItem::create([
                    'request_id'          => $req->request_id,
                    'indicator_id'        => $indList[0]->indicator_id,
                    'evidence_link_id'    => $evidenceLinks->get($indList[0]->indicator_id)?->id,
                    'missing_description' => 'إرفاق محضر اللجنة المعتمد.',
                    'allowed_actions'     => ['upload_replace_evidence'],
                    'resolution_notes'    => 'تم إرفاق محضر اللجنة المعتمد وإعادة الرفع.',
                    'status'              => 'Resolved',
                ]);
                $createSub(2, 'Submitted', 1);
                break;

            case 7: // NeedsCompletion, attempt_no = 2 (R1), طلب #1 Resolved + طلب #2 Open بمهلة منتهية (-2 يوم)
                $s1 = $createSub(1, 'NeedsCompletion', 16);
                $r1 = CompletionRequest::create([
                    'submission_id'       => $s1->submission_id,
                    'issued_by_user_id'   => $supervisor->user_id,
                    'completion_deadline' => now()->subDays(10),
                    'resolved_at'         => now()->subDays(11),
                    'status'              => 'Resolved',
                ]);
                CompletionRequestItem::create([
                    'request_id'          => $r1->request_id,
                    'indicator_id'        => $indList[0]->indicator_id,
                    'evidence_link_id'    => $evidenceLinks->get($indList[0]->indicator_id)?->id,
                    'missing_description' => 'استيفاء المحاولة الأولى.',
                    'allowed_actions'     => ['upload_replace_evidence'],
                    'resolution_notes'    => 'تم الاستيفاء في المحاولة الأولى.',
                    'status'              => 'Resolved',
                ]);

                $s2 = $createSub(2, 'NeedsCompletion', 6);
                $r2 = CompletionRequest::create([
                    'submission_id'       => $s2->submission_id,
                    'issued_by_user_id'   => $supervisor->user_id,
                    'completion_deadline' => now()->subDays(2),
                    'status'              => 'Open',
                ]);
                $s2Link = $evidenceLinks->get($indList[1]->indicator_id);
                if ($s2Link) {
                    $s2Link->update(['status' => 'draft']);
                }
                CompletionRequestItem::create([
                    'request_id'          => $r2->request_id,
                    'indicator_id'        => $indList[1]->indicator_id,
                    'evidence_link_id'    => $s2Link?->id,
                    'missing_description' => 'استيفاء بند المحاولة الثانية بمهلة منتهية.',
                    'allowed_actions'     => ['upload_replace_evidence', 'edit_justification'],
                    'status'              => 'Pending',
                ]);
                break;
        }
    }

    /**
     * جلب خريطة score_value => score_level_id ديناميكياً حسب الإصدار المعياري.
     *
     * @return array<int, int>
     */
    private function getScoreLevelMap(int $versionId): array
    {
        return ScoreLevel::where('standard_version_id', $versionId)
            ->pluck('score_level_id', 'score_value')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    /**
     * @return array<string, int>
     */
    private function getDescriptorMap(int $versionId): array
    {
        return IndicatorScoreDescriptor::where('standard_version_id', $versionId)
            ->get(['descriptor_id', 'indicator_id', 'score_level_id'])
            ->mapWithKeys(fn ($d) => ["{$d->indicator_id}_{$d->score_level_id}" => (int) $d->descriptor_id])
            ->all();
    }

    private function getIndicatorsForVersion(int $versionId): Collection
    {
        return Indicator::whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $versionId))
            ->orderBy('indicator_id')
            ->get();
    }

    private function buildTrackingCode(int $evaluationId, int $reportId, School $school, int $attemptNo, string $year): string
    {
        $schoolCode = 'SCH' . str_pad((string) $school->school_id, 3, '0', STR_PAD_LEFT);
        $phase = $attemptNo === 1 ? '01' : 'R' . ($attemptNo - 1);
        $crc = strtoupper(substr(hash('crc32b', "{$evaluationId}-{$attemptNo}-{$reportId}"), 0, 4));
        return "ARQ-{$year}-{$schoolCode}-{$phase}-{$crc}";
    }

    /**
     * بذر بيانات الملف التعريفي وإحصاءات الكادر والطلاب والمرافق للمدارس العشر لتغذية السياق الاسترشادي.
     */
    private function seedSchoolMetricsAndFacilities(array $schools): void
    {
        $this->call(SchoolMetricsAndFacilitiesSeeder::class);

        $academicYear = '2025/2026';
        foreach ($schools as $idx => $school) {
            if (in_array($idx, [1, 6], true)) {
                continue;
            }

            $school->update([
                'address'           => "الشارع العام — {$school->educational_district}، {$school->governorate}",
                'phone'             => $school->governorate === 'محافظة تعز' ? ('0421' . str_pad((string) (1000 + $idx), 4, '0', STR_PAD_LEFT)) : ('0127' . str_pad((string) (1000 + $idx), 4, '0', STR_PAD_LEFT)),
                'email'             => "school{$idx}@moe.edu.ye",
                'educational_admin' => "{$school->educational_district} - {$school->governorate}",
                'building_type'     => $school->school_type === 'private' ? 'مستأجر/مملوك أهلي' : 'حكومي',
                'shift_type'        => 'صباحي',
                'total_area'        => 3600 + ($idx * 150),
                'built_up_area'     => 2100 + ($idx * 100),
            ]);

            $teachers = 18 + ($idx * 2);
            SchoolStaffMetric::updateOrCreate(
                ['school_id' => $school->school_id, 'academic_year' => $academicYear],
                [
                    'total_teachers'               => $teachers,
                    'qualified_teachers_count'     => (int) round($teachers * 0.78),
                    'permanent_teachers_count'     => (int) round($teachers * 0.75),
                    'matched_specialization_count' => (int) round($teachers * 0.82),
                    'total_admin_staff'            => 5,
                    'total_service_staff'          => 3,
                ]
            );

            $gradeDefs = $school->educational_stage === 'ثانوي (10-12)'
                ? [
                    ['level' => 'ثانوي', 'grade' => 'الأول ثانوي', 'classes' => 3, 'm' => 45, 'f' => 45],
                    ['level' => 'ثانوي', 'grade' => 'الثاني ثانوي', 'classes' => 3, 'm' => 42, 'f' => 43],
                    ['level' => 'ثانوي', 'grade' => 'الثالث ثانوي', 'classes' => 3, 'm' => 40, 'f' => 42],
                ]
                : [
                    ['level' => 'أساسي', 'grade' => 'الصف السابع', 'classes' => 3, 'm' => 50, 'f' => 45],
                    ['level' => 'أساسي', 'grade' => 'الصف الثامن', 'classes' => 3, 'm' => 48, 'f' => 44],
                    ['level' => 'ثانوي', 'grade' => 'الأول ثانوي', 'classes' => 2, 'm' => 35, 'f' => 35],
                ];

            foreach ($gradeDefs as $g) {
                SchoolEnrollmentMetric::updateOrCreate(
                    [
                        'school_id'       => $school->school_id,
                        'academic_year'   => $academicYear,
                        'education_level' => $g['level'],
                        'grade_level'     => $g['grade'],
                    ],
                    [
                        'classes_count'         => $g['classes'],
                        'male_students_count'   => $g['m'],
                        'female_students_count' => $g['f'],
                        'special_needs_count'   => 2,
                        'talented_count'        => 5,
                    ]
                );
            }

            $facilities = [
                ['facility_type' => 'classroom', 'name' => 'فصول دراسية مجهزة', 'count' => 9 + $idx, 'is_usable' => true],
                ['facility_type' => 'science_lab', 'name' => 'معمل العلوم', 'count' => 1, 'is_usable' => true],
                ['facility_type' => 'computer_lab', 'name' => 'معمل الحاسوب', 'count' => 1, 'is_usable' => true],
                ['facility_type' => 'library', 'name' => 'المكتبة المدرسية', 'count' => 1, 'is_usable' => true],
                ['facility_type' => 'restroom', 'name' => 'دورات المياه', 'count' => 8, 'is_usable' => true],
                ['facility_type' => 'safety_equipment', 'name' => 'معدات السلامة والطوارئ', 'count' => 5, 'is_usable' => true],
            ];

            foreach ($facilities as $f) {
                SchoolFacility::updateOrCreate(
                    [
                        'school_id'     => $school->school_id,
                        'facility_type' => $f['facility_type'],
                        'name'          => $f['name'],
                    ],
                    [
                        'count'     => $f['count'],
                        'is_usable' => $f['is_usable'],
                        'details'   => null,
                    ]
                );
            }
        }
    }

    /**
     * بذر سجل التدقيق الأمني وسجل المتابعة لتغطية الترقيم (> 25 صفاً) ومراقبة الأحداث الفعلية.
     */
    private function seedAuditLogs(
        array $schools,
        array $usersByKey,
        User $supervisorMinistry,
        User $supervisorTaiz,
        StandardVersion $activeVersion
    ): void {
        if (AuditLog::count() >= 25) {
            return;
        }

        $admin = $usersByKey['admin'];
        $standardsManager = $usersByKey['standards_manager'];

        $entries = [
            [$admin->user_id, null, AuditLoggerService::ACTION_LOGIN_SUCCESS, User::class, $admin->user_id, 'تسجيل دخول مدير النظام إلى البوابة المركزية', 5],
            [$standardsManager->user_id, null, AuditLoggerService::ACTION_STANDARD_VERSION_ACTIVATED, StandardVersion::class, $activeVersion->version_id, 'تفعيل الإصدار المعياري v2025.1 وأرشفة v2024.1 تلقائياً', 10],
            [$supervisorMinistry->user_id, $schools[1]->school_id, AuditLoggerService::ACTION_EVALUATION_DIRECT_CLOSED, Evaluation::class, 1, 'إغلاق المراجعة الإشرافية لمدرسة بلقيس الثانوية للبنات بحالة مكتمل', 15],
            [$supervisorMinistry->user_id, $schools[2]->school_id, AuditLoggerService::ACTION_EVALUATION_DIRECT_CLOSED, Evaluation::class, 2, 'إغلاق المراجعة الإشرافية لمدرسة أروى النموذجية للبنات بحالة مكتمل', 20],
            [$supervisorTaiz->user_id, $schools[4]->school_id, AuditLoggerService::ACTION_COMPLETION_RESUBMITTED, CompletionRequest::class, 2, 'إعادة رفع الاستكمال الثاني R2 من مدرسة تعز النموذجية للبنات', 30],
            [$supervisorMinistry->user_id, $schools[5]->school_id, AuditLoggerService::ACTION_COMPLETION_CREATED, CompletionRequest::class, 3, 'إصدار طلب استكمال مفتوح لمدارس الرشيد الحديثة الأهلية (4 بنود)', 35],
            [$supervisorTaiz->user_id, $schools[6]->school_id, AuditLoggerService::ACTION_COMPLETION_RESUBMITTED, CompletionRequest::class, 4, 'إعادة رفع الاستكمال الأول R1 من مدرسة الفاروق الأساسية للبنين', 40],
            [$supervisorTaiz->user_id, $schools[7]->school_id, AuditLoggerService::ACTION_COMPLETION_CREATED, CompletionRequest::class, 6, 'إصدار طلب استكمال ثانٍ لمدرسة السعيد الثانوية', 45],
            [null, null, AuditLoggerService::ACTION_LOGIN_FAILED, User::class, null, 'محاولة تسجيل دخول فاشلة لاسم مستخدم غير مصرح به', 50],
            [null, null, AuditLoggerService::ACTION_LOGIN_FAILED, User::class, null, 'محاولة دخول بكلمة مرور غير صحيحة لحساب اختباري', 55],
        ];

        foreach ($schools as $idx => $school) {
            $evalUser = $usersByKey["eval_{$idx}"];
            $entries[] = [$evalUser->user_id, $school->school_id, AuditLoggerService::ACTION_LOGIN_SUCCESS, User::class, $evalUser->user_id, "تسجيل دخول مقيّم الجودة للمدرسة رقم {$idx}", 60 + ($idx * 5)];
            $entries[] = [$evalUser->user_id, $school->school_id, AuditLoggerService::ACTION_EVALUATION_SCORED, EvaluationResult::class, $idx, "رصد تقديرات مؤشرات الأداء لمدرسة {$school->school_name}", 65 + ($idx * 5)];
            if ($idx <= 7) {
                $entries[] = [$evalUser->user_id, $school->school_id, AuditLoggerService::ACTION_EVALUATION_SUBMITTED, Evaluation::class, $idx, "رفع ملف التقييم الذاتي لمدرسة {$school->school_name} إلى المراجعة الوزارية", 70 + ($idx * 5)];
            }
        }

        foreach ($entries as [$userId, $schoolId, $action, $targetType, $targetId, $desc, $minsAgo]) {
            AuditLog::create([
                'user_id'        => $userId,
                'school_id'      => $schoolId,
                'action'         => $action,
                'description_ar' => $desc,
                'target_type'    => $targetType,
                'target_id'      => $targetId,
                'old_values'     => null,
                'new_values'     => ['simulation' => true],
                'ip_address'     => '127.0.0.1',
                'user_agent'     => 'ProductionSimulationSeeder/1.0',
                'created_at'     => now()->subMinutes($minsAgo),
            ]);
        }
    }

    /**
     * بذر القوالب الخمسة المعتمدة (.docx) عبر DocxTemplateService بجميع حالات الفحص الممكنة
     * (compliant / partial / non_compliant + case_6 / جاهز للفحص الحي / قالب فارغ لحارس القالب الفارغ)
     * للمدرسة 8 (InProgress) والمدرسة 3 (Submitted) دون المساس بمدارس الاختبارات الأخرى.
     *
     * @param array<int, int> $scoreLevelMap
     */
    private function seedAiInspectionDemoRecords(
        Evaluation $eval,
        School $school,
        User $evaluator,
        Collection $indicators,
        int $versionId,
        array $scoreLevelMap
    ): void {
        $indMap = [
            '2-1-1' => $indicators->firstWhere('code', '2-1-1'),
            '3-1-2' => $indicators->firstWhere('code', '3-1-2'),
            '1-2-7' => $indicators->firstWhere('code', '1-2-7'),
            '4-2-5' => $indicators->firstWhere('code', '4-2-5'),
            '1-6'   => $indicators->firstWhere('code', '1-6'),
        ];
        if (!$indMap['2-1-1'] || !$indMap['3-1-2']) {
            return;
        }

        $isSchool8 = ((int) $school->school_id === 8) || str_contains((string) $evaluator->username, 'school_8');
        $headerMeta = [
            'schoolName'        => $school->school_name,
            'schoolCode'        => $school->identification_data,
            'location'          => trim(($school->governorate ?? '') . ' — ' . ($school->educational_district ?? ''), ' —'),
            'cycleLabel'        => 'الدورة التقييمية الثالثة (الجارية) 2025/2026',
            'standardVersion'   => 'v2025.1',
            'evaluatorName'     => $evaluator->full_name,
            'principalName'     => 'إدارة المدرسة',
            'requirementsLabel' => 'متطلبات القالب الرسمي المعتمدة',
        ];

        // 1) STD-01-1 (مؤشر 2-1-1): شاهد معبأ بالكامل بحالة compliant (92%)
        $md1 = <<<MD
# قالب الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية

## أولاً: بطاقة التعريف والبيانات المؤسسية
* **اسم المدرسة:** [ .................... ] | **الرمز الوزاري:** [ .................... ]
* **المحافظة / المديرية:** [ .................... ]
* **الدورة التقييمية والعام الدراسي:** [ .................... ] — **إصدار المعايير:** [ .................... ]
* **المعيار الرئيسي:** STD-01 (الإدارة المدرسية) | **المؤشر المستهدف:** 2-1-1 (ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية)
* **المتطلب المرتبط بالقالب:** نسخة الخطة + تقارير تنفيذ الخطة
* **مقيّم المدرسة:** [ .................... ] | **مدير المدرسة:** [ .................... ]
* **مستوى الأداء المستهدف:** المستوى (3) - متحقق

## ثانياً: مجالات الخطة العامة السنوية المشمولة في المدرسة
* [✓] الإدارة المدرسية والتنظيم الإداري والأرشفة
* [✓] شؤون المعلمين والتنمية المهنية
* [✓] شؤون الطلاب والتحصيل العلمي والرعاية والإرشاد
* [✓] الجودة والتقويم والتحسين المستمر

## ثالثاً: كشف وتوقيعات المشاركين في إعداد وبناء الخطة السنوية (محضر المشاركة المجتمعية)
| م | المجال / الفئة | اسم العضو المشارك أو الصفة التمثيلية | الدور في إعداد الخطة | التوقيع |
| :---: | :--- | :--- | :--- | :---: |
| 1 | مجلس أولياء الأمور | رئيس مجلس الآباء (24 ولي أمر مشارك) | مراجعة أولويات الشراكة والانضباط | موقع |
| 2 | الجودة والتقويم | منسق الجودة بالمدرسة | صياغة الأهداف ومؤشرات الأداء | موقع |

## رابعاً: مصفوفة الأهداف التشغيلية والأنشطة والمسؤوليات والمتابعة
| المجال | الهدف الإجرائي | الأنشطة والفعاليات التنفيذية | المسؤول عن التنفيذ | الفترة الزمنية | مؤشر التحقق وأداة المتابعة | حالة التنفيذ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| القيادة والإدارة | إعداد الخطة التشغيلية السنوية بمشاركة اللجان المدرسية ومجلس الآباء | عقد 3 ورش تخطيط تشاركية واعتماد المصفوفة | مدير المدرسة ومنسق الجودة | الفصل الأول والثاني | نسبة إنجاز 92% ومحاضر موقعة | قيد التنفيذ |
| التعليم والتعلم | رفع جودة التدريس والأنشطة التربوية وبرامج الأمن والسلامة | تطبيق خطة الزيارات الصفية وبرامج السلامة | وكيل الشؤون التعليمية | 2025-09 إلى 2026-05 | تقارير متابعة دورية معتمدة | مكتمل |

## خامساً: التوثيق والمصادقة الرسمية للوثيقة
* **معد الخطة / منسق الجودة:** منسق الجودة المدرسية — **التاريخ:** 15 / 09 / 2025م
* **مصادقة مدير المدرسة:** إدارة المدرسة — **التوقيع والختم الرسمي:** [معتمد ومختوم]
MD;

        $this->upsertTemplateDocxEvidence(
            $eval,
            $school,
            $evaluator,
            $indMap['2-1-1'],
            'STD-01-1',
            "الخطة العامة السنوية الموثقة (.docx) — {$school->school_name}",
            'plan',
            'شاهد Word (.docx) مكتمل العناصر ومطابق لقالب STD-01-1.',
            "annual_plan_school_{$school->school_id}.docx",
            "documents/{$school->school_id}/sim_annual_plan_{$school->school_id}.docx",
            $md1,
            $headerMeta,
            [
                'extracted_summary' => 'تغطي الوثيقة المحاور الخمسة للخطة السنوية بوضوح وتشتمل على مصفوفة التنفيذ الزمني ومحضر المشاركة المجتمعية بتوقيعات مجلس الآباء.',
                'compliance_status' => AiEvidenceInspection::STATUS_COMPLIANT,
                'compliance_score'  => 92,
                'matched_elements'  => [
                    'بطاقة تعريف الشاهد والربط بالمعيار (STD-01 / 2-1-1)',
                    'مصفوفة الأهداف الإجرائية والجدول الزمني والمسؤوليات',
                    'محضر المشاركة المجتمعية ومجلس الآباء والأمهات',
                ],
                'missing_elements'  => [],
                'raw_response_meta' => ['seeded_demo' => true, 'latency_ms' => 1120, 'fallback_reason' => null],
                'inspected_at'      => now()->subHours(6),
            ]
        );

        // 2) STD-02-2 (مؤشر 3-1-2): شاهد ناقص العناصر بحالة non_compliant (28%) مع درجة 3/3 لإبراز case_6
        $highLevelId = $scoreLevelMap[3] ?? null;
        $highDescriptorId = $highLevelId
            ? IndicatorScoreDescriptor::where('standard_version_id', $versionId)
                ->where('indicator_id', $indMap['3-1-2']->indicator_id)
                ->where('score_level_id', $highLevelId)
                ->value('descriptor_id')
            : null;
        $conflictResult = EvaluationResult::where('evaluation_id', $eval->evaluation_id)
            ->where('indicator_id', $indMap['3-1-2']->indicator_id)
            ->first();
        if ($conflictResult && (int) $conflictResult->score < 2 && $highDescriptorId) {
            $conflictResult->update([
                'score'               => 3,
                'score_descriptor_id' => $highDescriptorId,
                'textual_result'      => "تبرير التقييم للمؤشر 3-1-2: تم تنفيذ ورش التطوير المهني وتوثيق الحضور والأثر.",
            ]);
        }

        $md2 = $this->loadOfficialTemplateMarkdown('STD-02-2') . "\n\n"
            . "## بيانات الورشة المرفوعة\n"
            . "| 1 | لقاء تعريفي عام حول التطوير المهني | نفذ لقاء تمهيدي قصير للمعلمين دون كشوف حضور أو محاور تفصيلية أو تقييم أثر | غير محدد |";

        $this->upsertTemplateDocxEvidence(
            $eval,
            $school,
            $evaluator,
            $indMap['3-1-2'],
            'STD-02-2',
            "تقرير ورشة التطوير المهني (.docx) — {$school->school_name}",
            'report',
            'شاهد Word ناقص العناصر يوضح رصد حالة تعارض (case_6) مع التقدير المرتفع 3/3.',
            "training_workshop_school_{$school->school_id}.docx",
            "documents/{$school->school_id}/sim_training_workshop_{$school->school_id}.docx",
            $md2,
            $headerMeta,
            [
                'extracted_summary' => 'الشاهد المرفق مختصر جداً ويفتقر إلى دراسة الاحتياجات التدريبية، كشوف الحضور الموقّعة، وأداة قياس أثر التدريب الصفي.',
                'compliance_status' => AiEvidenceInspection::STATUS_NON_COMPLIANT,
                'compliance_score'  => 28,
                'matched_elements'  => ['ذكر عنوان عام لورشة التطوير المهني'],
                'missing_elements'  => [
                    'كشف توقيعات المشاركين وتاريخ التنفيذ والمدرب',
                    'محاور البرنامج التدريبي والأدلة التطبيقية',
                    'نتائج قياس أثر التدريب على الأداء الصفي',
                ],
                'raw_response_meta' => ['seeded_demo' => true, 'case_6_trigger' => true, 'latency_ms' => 960, 'fallback_reason' => null],
                'inspected_at'      => now()->subHours(5),
            ]
        );

        // 3) STD-07-2 (مؤشر 1-2-7): شاهد معبأ جزئياً بحالة partial (68%)
        if ($indMap['1-2-7']) {
            $md3 = $this->loadOfficialTemplateMarkdown('STD-07-2') . "\n\n"
                . "## خلاصة المراقبة الدورية المرصودة\n"
                . "| 1 | التحصيل الدراسي والانضباط | نتائج اختبارات منتصف الفصل | تحسن متوسط التحصيل إلى 81% في المواد الأساسية | استمرار الحاجة لقياس أثر خطة الدعم للطلبة المتعثرين |";

            $this->upsertTemplateDocxEvidence(
                $eval,
                $school,
                $evaluator,
                $indMap['1-2-7'],
                'STD-07-2',
                "تقرير المراقبة الدورية للأداء (.docx) — {$school->school_name}",
                'report',
                'شاهد Word معبأ جزئياً يظهر حالة التطابق الجزئي (partial 68%) مقارنة بمتطلبات STD-07-2.',
                "periodic_monitoring_school_{$school->school_id}.docx",
                "documents/{$school->school_id}/sim_periodic_monitoring_{$school->school_id}.docx",
                $md3,
                $headerMeta,
                [
                    'extracted_summary' => 'يتضمن الشاهد بيانات المراقبة الدورية للتحصيل والانضباط بنسبة مقبولة، لكنه يفتقر إلى مؤشرات التحقق الزمنية التفصيلية لإجراءات التحسين العلاجي.',
                    'compliance_status' => AiEvidenceInspection::STATUS_PARTIAL,
                    'compliance_score'  => 68,
                    'matched_elements'  => [
                        'آلية المراقبة الدورية ونتائج منتصف الفصل',
                        'تشخيص الفجوة في المواد الأساسية',
                    ],
                    'missing_elements'  => [
                        'الجدول الزمني المحدد لإجراءات خطة التحسين والتطوير',
                        'توثيق مصادقة لجنة الجودة وتقارير المتابعة اللاحقة',
                    ],
                    'raw_response_meta' => ['seeded_demo' => true, 'latency_ms' => 1050, 'fallback_reason' => null],
                    'inspected_at'      => now()->subHours(4),
                ]
            );
        }

        // 4) STD-05-3 (مؤشر 4-2-5): شاهد معبأ بالكامل للأمن والسلامة بحالة compliant (90%)
        if ($indMap['4-2-5']) {
            $md4 = <<<MD
# قالب خطة الدفاع المدني والأمن والسلامة المدرسية وإجراءات الإخلاء

## أولاً: بطاقة التعريف والبيانات المؤسسية
* **اسم المدرسة:** [ .................... ] | **الرمز الوزاري:** [ .................... ]
* **المحافظة / المديرية:** [ .................... ]
* **الدورة التقييمية والعام الدراسي:** [ .................... ] — **إصدار المعايير:** [ .................... ]
* **المعيار الرئيسي:** STD-05 (البيئة المدرسية) | **المؤشر المستهدف:** 4-2-5 (خطة للطوارئ والإخلاء والتدريب عليها بالمدرسة)
* **المتطلب المرتبط بالقالب:** خطط الطوارئ والإخلاء + خطة التدريب + أدبيات التدريب
* **مقيّم المدرسة:** [ .................... ] | **مدير المدرسة:** [ .................... ]
* **مستوى الأداء المستهدف:** المستوى (3) - متحقق

## ثانياً: تشكيل لجنة الأمن والسلامة المدرسية وتوزيع المهام
| م | الصفة في اللجنة | المسمى الوظيفي / المكلف | المهمة الموكلة أثناء الطوارئ | التوقيع بالعلم |
| :---: | :--- | :--- | :--- | :---: |
| 1 | رئيس لجنة السلامة | منسق الأمن والسلامة المدرسية | الإشراف على إخلاء الدور الأرضي وفحص طفايات الحريق شهرياً | موقع بالعلم |
| 2 | منسق الإخلاء الطبي | مشرف الصحة المدرسية | تجهيز حقيبة الإسعاف وحصر الطلبة في نقطة التجمع | موقع بالعلم |

## ثالثاً: خطوات الإخلاء المعتمدة وأرقام الطوارئ الوطنية (الجمهورية اليمنية)
1. إطلاق جرس الإنذار وإيقاف الأنشطة الصفية فوراً مع حفظ الهدوء.
2. الخروج المنظم عبر مسارات الهروب ومخارج الطوارئ إلى الساحة الرئيسية.
* **أرقام الطوارئ المعتمدة والمعلنة في لوحات المدرسة:** **الدفاع المدني:** `191` | **الإسعاف:** `195` | **الشرطة:** `199`

## رابعاً: سجل تنفيذ تجارب الإخلاء الوهمية وفحص أدوات السلامة
| تاريخ التجربة | نوع السيناريو (حريق / طوارئ) | زمن الإخلاء المستغرق | عدد الطلبة والكوادر المشاركين | الملاحظات والإجراءات التصحيحية |
| :--- | :--- | :---: | :---: | :--- |
| 15 / 02 / 2026م | سيناريو حريق افتراضي في المبنى الرئيسي | دقيقتان و15 ثانية | 420 طالباً و26 معلماً | تم الإخلاء الكامل بنجاح وتحديث لوحات المخارج |

## خامساً: التوثيق والمصادقة الرسمية للوثيقة
* **مسؤول الأمن والسلامة المدرسية:** منسق الأمن والسلامة — **التاريخ:** 16 / 02 / 2026م
* **مصادقة مدير المدرسة:** إدارة المدرسة — **التوقيع والختم الرسمي:** [معتمد ومختوم]
MD;

            $this->upsertTemplateDocxEvidence(
                $eval,
                $school,
                $evaluator,
                $indMap['4-2-5'],
                'STD-05-3',
                "خطة الطوارئ والأمن والسلامة والإخلاء (.docx) — {$school->school_name}",
                'plan',
                'شاهد Word مكتمل لتوثيق خطة الطوارئ وتجربة الإخلاء (STD-05-3 / 4-2-5).',
                "safety_evacuation_school_{$school->school_id}.docx",
                "documents/{$school->school_id}/sim_safety_evacuation_{$school->school_id}.docx",
                $md4,
                $headerMeta,
                [
                    'extracted_summary' => 'وثيقة مكتملة تغطي تشكيل لجنة الأمن والسلامة، توزيع المهام، وتنفيذ تجربة الإخلاء الميدانية بتسجيل الزمن الفعلي والعدد المشارك.',
                    'compliance_status' => AiEvidenceInspection::STATUS_COMPLIANT,
                    'compliance_score'  => 90,
                    'matched_elements'  => [
                        'خطة الطوارئ وتشكيل لجنة السلامة المدرسية',
                        'سجل تجربة الإخلاء العملي بالزمن والعدد الفعلي',
                        'متابعة صلاحية أدوات السلامة ومخارج الطوارئ',
                    ],
                    'missing_elements'  => [],
                    'raw_response_meta' => ['seeded_demo' => true, 'latency_ms' => 1010, 'fallback_reason' => null],
                    'inspected_at'      => now()->subHours(3),
                ]
            );
        }

        // 5) STD-06-1 (مؤشر 1-6):
        //    - للمدرسة 8 (InProgress): (أ) ملف معبأ جاهز للفحص المباشر عبر Gemini (غير مفحوص بعد) + (ب) ملف قالب فارغ لاختبار TemplateBoilerplateCleaner بضغطة زر
        //    - للمدرسة 3 (Submitted): ملف معبأ ومحفوظ بحالة compliant (88%) للقراءة فقط
        if ($indMap['1-6']) {
            $md5Filled = $this->loadOfficialTemplateMarkdown('STD-06-1') . "\n\n"
                . "## سجل اجتماع الجمعية العمومية وتفعيل مجلس الآباء المنفذ\n"
                . "* **تاريخ الاجتماع:** 2026-01-12 | **عدد المدعوين:** 120 | **الحاضرون:** 98 | **نسبة الحضور:** 82%\n"
                . "| 1 | رئيس مجلس الآباء والأمهات | ولي أمر منتخب (القطاع التربوي) | متابعة مبادرات الشراكة المجتمعية ودعم الأنشطة اللاصفية والانضباط الطلابي | موقع |\n"
                . "| 2 | الصف الثامن / زيارة ولي أمر | 2026-02-04 | متابعة التحصيل في الرياضيات وتنسيق برنامج تقوية مع معلم المادة | تم التنفيذ |";

            if ($isSchool8) {
                // أ) ملف معبأ جاهز للفحص المباشر عبر Gemini (بدون سجل فحص مسبق)
                $this->upsertTemplateDocxEvidence(
                    $eval,
                    $school,
                    $evaluator,
                    $indMap['1-6'],
                    'STD-06-1',
                    "محاضر مجلس الآباء الجاهز للفحص المباشر (.docx) — {$school->school_name}",
                    'minutes',
                    'شاهد Word معبأ وجاهز لتشغيل الفحص الاستشاري عبر Gemini لأول مرة بضغطة زر.',
                    "parents_council_ready_school_{$school->school_id}.docx",
                    "documents/{$school->school_id}/sim_parents_council_ready_{$school->school_id}.docx",
                    $md5Filled,
                    $headerMeta,
                    null,
                    true
                );

                // ب) ملف قالب فارغ رسمي (إرشادات القالب فقط) لاختبار حارس القالب الفارغ بضغطة زر
                $md5Empty = $this->loadOfficialTemplateMarkdown('STD-06-1');
                $this->upsertTemplateDocxEvidence(
                    $eval,
                    $school,
                    $evaluator,
                    $indMap['1-6'],
                    'STD-06-1',
                    "قالب مجلس الآباء الفارغ (لاختبار حارس القالب .docx) — {$school->school_name}",
                    'minutes',
                    'قالب STD-06-1 خام بدون تعبئة للتحقق من تفعيل حارس القالب الفارغ محلياً دون إرسال لـ Gemini.',
                    "STD-06-1_empty_template_school_{$school->school_id}.docx",
                    "documents/{$school->school_id}/sim_parents_council_empty_{$school->school_id}.docx",
                    $md5Empty,
                    $headerMeta,
                    null,
                    true
                );
            } else {
                $this->upsertTemplateDocxEvidence(
                    $eval,
                    $school,
                    $evaluator,
                    $indMap['1-6'],
                    'STD-06-1',
                    "محاضر مجالس الآباء والأمهات الموثقة (.docx) — {$school->school_name}",
                    'minutes',
                    'شاهد Word مكتمل لتفعيل مجلس الآباء والأمهات (STD-06-1 / 1-6).',
                    "parents_council_school_{$school->school_id}.docx",
                    "documents/{$school->school_id}/sim_parents_council_{$school->school_id}.docx",
                    $md5Filled,
                    $headerMeta,
                    [
                        'extracted_summary' => 'يوثق الشاهد اجتماع الجمعية العمومية ونسبة الحضور (82%) وتشكيل مجلس الآباء وسجل زيارات أولياء الأمور مع التوصيات المنفذة.',
                        'compliance_status' => AiEvidenceInspection::STATUS_COMPLIANT,
                        'compliance_score'  => 88,
                        'matched_elements'  => [
                            'محضر اجتماع الجمعية العمومية وتشكيل مجلس الآباء',
                            'سجل متابعة وزيارات أولياء الأمور والإجراءات المتخذة',
                            'نسبة حضور موثقة ومصادقة رسمية',
                        ],
                        'missing_elements'  => [],
                        'raw_response_meta' => ['seeded_demo' => true, 'latency_ms' => 990, 'fallback_reason' => null],
                        'inspected_at'      => now()->subHours(2),
                    ]
                );
            }
        }
    }

    /**
     * @param array<string, string|null> $headerMeta
     * @param array<string, mixed>|null  $inspectionData
     */
    private function upsertTemplateDocxEvidence(
        Evaluation $eval,
        School $school,
        User $evaluator,
        Indicator $indicator,
        string $templateCode,
        string $docTitle,
        string $docType,
        string $docDesc,
        string $fileName,
        string $storageUri,
        string $markdownContent,
        array $headerMeta,
        ?array $inspectionData = null,
        bool $clearExistingInspections = false
    ): DocumentVersion {
        $fileSize = $this->createDocxFromTemplateMarkdown($templateCode, $markdownContent, $headerMeta, $storageUri);

        $doc = SchoolDocument::firstOrCreate(
            ['school_id' => $school->school_id, 'title' => $docTitle],
            [
                'document_type'      => $docType,
                'description'        => $docDesc,
                'created_by_user_id' => $evaluator->user_id,
            ]
        );

        $docVersion = DocumentVersion::updateOrCreate(
            ['school_document_id' => $doc->id, 'version_no' => 1],
            [
                'school_id'   => $school->school_id,
                'is_current'  => true,
                'file_name'   => $fileName,
                'storage_uri' => $storageUri,
                'file_size'   => $fileSize,
                'mime_type'   => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'notes'       => "شاهد Word رسمي ({$templateCode})",
            ]
        );

        $evalResult = EvaluationResult::where('evaluation_id', $eval->evaluation_id)
            ->where('indicator_id', $indicator->indicator_id)
            ->first();

        $coveredRequirementIds = IndicatorEvidenceRequirement::where('indicator_id', $indicator->indicator_id)
            ->pluck('requirement_id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();

        EvidenceLink::updateOrCreate(
            [
                'evaluation_id'       => $eval->evaluation_id,
                'indicator_id'        => $indicator->indicator_id,
                'document_version_id' => $docVersion->id,
            ],
            [
                'school_id'            => $school->school_id,
                'evaluation_result_id' => $evalResult?->result_id,
                'justification'        => "شاهد موثق بصيغة Word للمؤشر {$indicator->code} ({$templateCode}).",
                'covered_requirements' => $coveredRequirementIds,
                'status'               => 'completed',
            ]
        );

        if ($clearExistingInspections) {
            AiEvidenceInspection::where('school_id', $school->school_id)
                ->where('document_version_id', $docVersion->id)
                ->delete();
        } elseif ($inspectionData !== null) {
            $insp = AiEvidenceInspection::updateOrCreate(
                [
                    'school_id'           => $school->school_id,
                    'document_version_id' => $docVersion->id,
                ],
                array_merge($inspectionData, [
                    'indicator_id'         => $indicator->indicator_id,
                    'requested_by_user_id' => $evaluator->user_id,
                    'template_id'          => $templateCode,
                    'ai_provider'          => $inspectionData['ai_provider'] ?? 'gemini-2.5-flash',
                ])
            );
            AiEvidenceInspection::where('school_id', $school->school_id)
                ->where('document_version_id', $docVersion->id)
                ->where('inspection_id', '!=', $insp->inspection_id)
                ->delete();
        }

        return $docVersion;
    }

    /**
     * تجهيز 5 شواهد Word (.docx) واقعية للمدرسة 9 (InProgress) دون أي فحص مسبق في ai_evidence_inspections.
     */
    private function seedSchool9UninspectedDocxEvidences(
        Evaluation $eval,
        School $school,
        User $evaluator,
        Collection $indicators
    ): void {
        $indMap = [
            '2-1-1' => $indicators->firstWhere('code', '2-1-1'),
            '3-1-2' => $indicators->firstWhere('code', '3-1-2'),
            '1-2-7' => $indicators->firstWhere('code', '1-2-7'),
            '4-2-5' => $indicators->firstWhere('code', '4-2-5'),
            '1-6'   => $indicators->firstWhere('code', '1-6'),
        ];
        if (!$indMap['2-1-1'] || !$indMap['3-1-2'] || !$indMap['1-2-7'] || !$indMap['4-2-5'] || !$indMap['1-6']) {
            return;
        }

        $headerMeta = [
            'schoolName'        => $school->school_name,
            'schoolCode'        => $school->identification_data,
            'location'          => trim(($school->governorate ?? '') . ' — ' . ($school->educational_district ?? ''), ' —'),
            'cycleLabel'        => 'الدورة التقييمية الثالثة (الجارية) 2026/2027',
            'standardVersion'   => 'v2025.1',
            'evaluatorName'     => $evaluator->full_name,
            'principalName'     => 'مدير المدرسة — مدرسة 9',
            'requirementsLabel' => 'متطلبات القالب الرسمي المعتمدة',
        ];

        $items = [
            [
                'ind'   => $indMap['2-1-1'],
                'tpl'   => 'STD-01-1',
                'title' => "الخطة العامة السنوية (.docx) — {$school->school_name}",
                'type'  => 'plan',
                'desc'  => 'شاهد Word جاهز للفحص الحي (غير مفحوص بعد) لقالب STD-01-1.',
                'file'  => "school_9_STD-01-1_annual_plan.docx",
                'uri'   => "documents/{$school->school_id}/sim_s9_std01_1.docx",
                'md'    => <<<MD
# قالب الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية

## أولاً: بطاقة التعريف والبيانات المؤسسية
* **اسم المدرسة:** [ .................... ] | **الرمز الوزاري:** [ .................... ]
* **المحافظة / المديرية:** [ .................... ]
* **الدورة التقييمية والعام الدراسي:** [ .................... ] — **إصدار المعايير:** [ .................... ]
* **المعيار الرئيسي:** STD-01 (الإدارة المدرسية) | **المؤشر المستهدف:** 2-1-1 (ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية)
* **المتطلب المرتبط بالقالب:** نسخة الخطة + تقارير تنفيذ الخطة
* **مقيّم المدرسة:** [ .................... ] | **مدير المدرسة:** [ .................... ]
* **مستوى الأداء المستهدف:** المستوى (3) - متحقق

## ثانياً: مجالات الخطة العامة السنوية المشمولة في المدرسة
* [✓] الإدارة المدرسية والتنظيم الإداري والأرشفة
* [✓] شؤون المعلمين والتنمية المهنية
* [✓] شؤون الطلاب والتحصيل العلمي والرعاية والإرشاد
* [✓] الجودة والتقويم والتحسين المستمر

## ثالثاً: كشف وتوقيعات المشاركين في إعداد وبناء الخطة السنوية (محضر المشاركة المجتمعية)
| م | المجال / الفئة | اسم العضو المشارك أو الصفة التمثيلية | الدور في إعداد الخطة | التوقيع |
| :---: | :--- | :--- | :--- | :---: |
| 1 | مجلس أولياء الأمور | الحاج محمد الذماري (رئيس مجلس الآباء) | مراجعة أولويات الشراكة والانضباط | موقع رسمياً |
| 2 | الجودة والتقويم | أ. طارق المقطري (منسق الجودة بالمدرسة) | صياغة الأهداف ومؤشرات التحقق | موقع رسمياً |

## رابعاً: مصفوفة الأهداف التشغيلية والأنشطة والمسؤوليات والمتابعة
| المجال | الهدف الإجرائي | الأنشطة والفعاليات التنفيذية | المسؤول عن التنفيذ | الفترة الزمنية | مؤشر التحقق وأداة المتابعة | حالة التنفيذ |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| التعليم والتعلم | رفع نواتج التعلم في الرياضيات والفيزياء إلى 88% | تنفيذ 4 حصص إثرائية أسبوعياً وبنك أسئلة موحد | أ. ماجد السماوي | الفصل الدراسي الأول 2026/2027 | اختبارات تشخيصية شهرية | قيد التنفيذ |
| التنمية المهنية | تدريب 100% من المعلمين على التقويم التكويني | عقد 3 ورش تدريبية وتبادل 18 زيارة صفية | أ. نبيل الشرجبي | 10/2026 – 12/2026 | كشوف الحضور والملاحظة الصفية | مكتمل |

## خامساً: التوثيق والمصادقة الرسمية للوثيقة
* **معد الخطة / منسق الجودة:** أ. طارق المقطري — **التاريخ:** 15 / 09 / 2026م
* **مصادقة مدير المدرسة:** أ. عبدالحكيم الكبسي — **التوقيع والختم الرسمي:** [معتمد ومختوم]
MD,
            ],
            [
                'ind'   => $indMap['3-1-2'],
                'tpl'   => 'STD-02-2',
                'title' => "تقرير ورشة التطوير المهني (.docx) — {$school->school_name}",
                'type'  => 'report',
                'desc'  => 'شاهد Word جاهز للفحص الحي (غير مفحوص بعد) لقالب STD-02-2.',
                'file'  => "school_9_STD-02-2_training_workshop.docx",
                'uri'   => "documents/{$school->school_id}/sim_s9_std02_2.docx",
                'md'    => <<<MD
# قالب تقرير تنفيذ ورشة تدريبية وتطوير مهني أثناء الخدمة

## أولاً: بطاقة التعريف والبيانات المؤسسية
* **اسم المدرسة:** [ .................... ] | **الرمز الوزاري:** [ .................... ]
* **المحافظة / المديرية:** [ .................... ]
* **الدورة التقييمية والعام الدراسي:** [ .................... ] — **إصدار المعايير:** [ .................... ]
* **المعيار الرئيسي:** STD-02 (المعلمون والكوادر) | **المؤشر المستهدف:** 3-1-2 (خطة تدريب المعلمين وفقاً للاحتياجات التدريبية)
* **المتطلب المرتبط بالقالب:** دراسة الاحتياجات التدريبية + خطة التدريب
* **مقيّم المدرسة:** [ .................... ] | **مدير المدرسة:** [ .................... ]
* **مستوى الأداء المستهدف:** المستوى (3) - متحقق

## ثانياً: بطاقة بيانات الورشة التدريبية
| البيان | التفاصيل المسجلة |
| :--- | :--- |
| عنوان الورشة التدريبية | استراتيجيات التعليم النشط والتقويم التكويني |
| اليوم والتاريخ والمدة الزمنية | الثلاثاء 06 / 10 / 2026م — 3 ساعات تدريبية |
| مكان التنفيذ والفئة المستهدفة | قاعة التدريب بالمدرسة — معلمو المرحلة الثانوية (18 معلماً) |
| المدرب / الجهة المنفذة | أ. نبيل الشرجبي — وحدة التدريب والجودة |

## ثالثاً: الأهداف والمحاور والمخرجات وتوصيات المتابعة الميدانية
| العنصر | التفاصيل الفعلية المنفذة |
| :--- | :--- |
| 1. الأهداف العامة للورشة | تمكين المعلمين من توظيف التقويم التكويني وبناء أسئلة مهارات التفكير العليا |
| 2. المحاور والموضوعات المطروحة | تصميم الأنشطة التفاعلية وبناء جدول المواصفات |
| 3. مخرجات الورشة والمهارات المكتسبة | إعداد 12 نموذج درس تطبيقي وبنك أسئلة تقويمية |
| 4. التوصيات وخطوات المتابعة الميدانية | تطبيق بطاقة الملاحظة الصفية خلال أسبوعين في 12 فصلاً |

## رابعاً: كشف حضور وتوقيع المشاركين
| م | اسم المشارك / الصفة | التخصص | الصفوف المسندة | التوقيع |
| :---: | :--- | :--- | :--- | :---: |
| 1 | أ. ماجد السماوي | رياضيات | الصفوف 10 – 12 | حضر ووقّع |
| 2 | أ. سمير الحداد | فيزياء | الصفوف 10 – 12 | حضر ووقّع |
| 3 | أ. مروان الأغبري | كيمياء | الصفوف 10 – 11 | حضر ووقّع |

## خامساً: التوثيق والمصادقة الرسمية للوثيقة
* **مسؤول / منسق التدريب:** أ. نبيل الشرجبي — **التاريخ:** 07 / 10 / 2026م
* **مصادقة مدير المدرسة:** أ. عبدالحكيم الكبسي — **التوقيع والختم الرسمي:** [مختوم]
MD,
            ],
            [
                'ind'   => $indMap['1-2-7'],
                'tpl'   => 'STD-07-2',
                'title' => "تقرير المراقبة الدورية لأداء المدرسة (.docx) — {$school->school_name}",
                'type'  => 'report',
                'desc'  => 'شاهد Word جاهز للفحص الحي (غير مفحوص بعد) لقالب STD-07-2.',
                'file'  => "school_9_STD-07-2_periodic_monitoring.docx",
                'uri'   => "documents/{$school->school_id}/sim_s9_std07_2.docx",
                'md'    => <<<MD
# قالب تقرير المراقبة الدورية لأداء المدرسة وخطة التحسين والتطوير

## أولاً: بطاقة التعريف والبيانات المؤسسية
* **اسم المدرسة:** [ .................... ] | **الرمز الوزاري:** [ .................... ]
* **المحافظة / المديرية:** [ .................... ]
* **الدورة التقييمية والعام الدراسي:** [ .................... ] — **إصدار المعايير:** [ .................... ]
* **المعيار الرئيسي:** STD-07 (ضمان الجودة والتحسين المستمر) | **المؤشر المستهدف:** 1-2-7 (مراقبة أداء المدرسة بصفة دورية)
* **المتطلب المرتبط بالقالب:** آلية المراقبة الدورية + نتائج المراقبة + تقارير الأداء + خطة التحسين
* **مقيّم المدرسة:** [ .................... ] | **مدير المدرسة:** [ .................... ]
* **مستوى الأداء المستهدف:** المستوى (3) - متحقق

## ثانياً: آلية المراقبة الدورية ونتائج وتقارير الأداء المدرسي
* **تاريخ المراجعة الدورية:** 20 / 11 / 2026م | **الفترة المشمولة:** الربع الأول من العام الدراسي 2026/2027م
* **أدوات وآلية المراقبة المعتمدة:** بطاقة الملاحظة الصفية الأسبوعية + تحليل نتائج الاختبارات الشهرية

| مجال المراقبة الدورية | الأداة / التقرير المستخدم | النتيجة الفعلية المرصودة | الفجوة أو التحدي المرصود | التقييم العام |
| :--- | :--- | :---: | :--- | :---: |
| التحصيل الدراسي والزيارات الصفية | بطاقة الملاحظة الصفية وكشوف الاختبارات | 86% | انخفاض درجات 14% من طلبة الصف الحادي عشر | جيد |
| الانضباط والحضور الصفي | سجل المتابعة اليومية للوكيل | 94% | تأخر صباحي متكرر لدى 9 طلاب | جيد جداً |

## ثالثاً: خطة التحسين والتطوير والإجراءات التصحيحية الدورية
| الأولوية / المجال المستهدف | السبب الجذري للفجوة | الإجراء التحسيني والتطويري التنفيذي | المسؤول عن التنفيذ | الجدول الزمني ومؤشر التحقق |
| :--- | :--- | :--- | :--- | :--- |
| رفع تحصيل الصف الحادي عشر | غياب خطط المراجعة الأسبوعية | تنفيذ حصص تقوية أسبوعية وبنك أسئلة | منسق المواد العلمية | 6 أسابيع — نسبة تحسن 90% |

## رابعاً: التوثيق والمصادقة الرسمية للوثيقة
* **رئيس لجنة الجودة والتحليل:** أ. طارق المقطري — **التاريخ:** 21 / 11 / 2026م
* **مصادقة مدير المدرسة:** أ. عبدالحكيم الكبسي — **التوقيع والختم الرسمي:** [مختوم]
MD,
            ],
            [
                'ind'   => $indMap['4-2-5'],
                'tpl'   => 'STD-05-3',
                'title' => "خطة الدفاع المدني والأمن والسلامة (.docx) — {$school->school_name}",
                'type'  => 'plan',
                'desc'  => 'شاهد Word جاهز للفحص الحي (غير مفحوص بعد) لقالب STD-05-3.',
                'file'  => "school_9_STD-05-3_safety_evacuation.docx",
                'uri'   => "documents/{$school->school_id}/sim_s9_std05_3.docx",
                'md'    => <<<MD
# قالب خطة الدفاع المدني والأمن والسلامة المدرسية وإجراءات الإخلاء

## أولاً: بطاقة التعريف والبيانات المؤسسية
* **اسم المدرسة:** [ .................... ] | **الرمز الوزاري:** [ .................... ]
* **المحافظة / المديرية:** [ .................... ]
* **الدورة التقييمية والعام الدراسي:** [ .................... ] — **إصدار المعايير:** [ .................... ]
* **المعيار الرئيسي:** STD-05 (البيئة المدرسية) | **المؤشر المستهدف:** 4-2-5 (خطة للطوارئ والإخلاء والتدريب عليها بالمدرسة)
* **المتطلب المرتبط بالقالب:** خطط الطوارئ والإخلاء + خطة التدريب + أدبيات التدريب
* **مقيّم المدرسة:** [ .................... ] | **مدير المدرسة:** [ .................... ]
* **مستوى الأداء المستهدف:** المستوى (3) - متحقق

## ثانياً: تشكيل لجنة الأمن والسلامة المدرسية وتوزيع المهام
| م | الصفة في اللجنة | المسمى الوظيفي / المكلف | المهمة الموكلة أثناء الطوارئ | التوقيع بالعلم |
| :---: | :--- | :--- | :--- | :---: |
| 1 | مسؤول الأمن والسلامة | أ. خالد الوصابي | إطلاق جرس الإنذار وتفقد الطفايات | موقع |
| 2 | منسق الإخلاء الطبي | أ. عادل البريهي | تجهيز حقيبة الإسعاف ونقطة التجمع | موقع |

## ثالثاً: خطوات الإخلاء المعتمدة وأرقام الطوارئ الوطنية (الجمهورية اليمنية)
1. إطلاق جرس الإنذار وإيقاف الأنشطة الصفية فوراً مع حفظ الهدوء.
2. الخروج المنظم عبر مسارات الهروب ومخارج الطوارئ إلى الساحة الرئيسية.
3. التوجه إلى نقطة التجمع الآمنة وعدّ الطلبة والكوادر.
* **أرقام الطوارئ المعتمدة والمعلنة في لوحات المدرسة:** **الدفاع المدني:** `191` | **الإسعاف:** `195` | **الشرطة:** `199`

## رابعاً: سجل تنفيذ تجارب الإخلاء الوهمية وفحص أدوات السلامة
| تاريخ التجربة | نوع السيناريو (حريق / طوارئ) | زمن الإخلاء المستغرق | عدد الطلبة والكوادر المشاركين | الملاحظات والإجراءات التصحيحية |
| :--- | :--- | :---: | :---: | :--- |
| 18 / 10 / 2026م | إخلاء وهمي لجناح المختبرات | دقيقتان و5 ثوانٍ | 390 طالباً و24 معلماً | استبدال طفايتي حريق وتوسيع المسار الشرقي |

## خامساً: التوثيق والمصادقة الرسمية للوثيقة
* **مسؤول الأمن والسلامة المدرسية:** أ. خالد الوصابي — **التاريخ:** 19 / 10 / 2026م
* **مصادقة مدير المدرسة:** أ. عبدالحكيم الكبسي — **التوقيع والختم الرسمي:** [مختوم]
MD,
            ],
            [
                'ind'   => $indMap['1-6'],
                'tpl'   => 'STD-06-1',
                'title' => "محضر اجتماع مجلس الآباء وسجل الزيارات (.docx) — {$school->school_name}",
                'type'  => 'minutes',
                'desc'  => 'شاهد Word جاهز للفحص الحي (غير مفحوص بعد) لقالب STD-06-1.',
                'file'  => "school_9_STD-06-1_parents_council.docx",
                'uri'   => "documents/{$school->school_id}/sim_s9_std06_1.docx",
                'md'    => <<<MD
# قالب محاضر مجالس الآباء والأمهات وسجل زيارات أولياء الأمور

## أولاً: بطاقة التعريف والبيانات المؤسسية
* **اسم المدرسة:** [ .................... ] | **الرمز الوزاري:** [ .................... ]
* **المحافظة / المديرية:** [ .................... ]
* **الدورة التقييمية والعام الدراسي:** [ .................... ] — **إصدار المعايير:** [ .................... ]
* **المعيار الرئيسي:** STD-06 (الشراكة المجتمعية) | **المؤشر المستهدف:** 1-6 (تفعيل مجلس الآباء أو الأمهات بالمدرسة)
* **المتطلب المرتبط بالقالب:** سجل مجلس الآباء + خطة المجلس + محضر تشكيل المجلس
* **مقيّم المدرسة:** [ .................... ] | **مدير المدرسة:** [ .................... ]
* **مستوى الأداء المستهدف:** المستوى (3) - متحقق

## ثانياً: محضر اجتماع الجمعية العمومية وتشكيل مجلس الآباء / الأمهات
* **تاريخ الاجتماع:** 25 / 09 / 2026م | **عدد المدعوين:** 120 | **الحاضرون:** 98 | **نسبة الحضور:** 81.7%
* **أهم القرارات والتوصيات المعتمدة في الاجتماع:** إطلاق مبادرة دعم الطلبة المتعثرين علمياً وتفعيل التواصل الأسبوعي مع أولياء الأمور.

| م | الصفة في المجلس / اللجنة | الممثل (ولي أمر / كادر) | المهام والمسؤوليات المتفق عليها | التوقيع |
| :---: | :--- | :--- | :--- | :---: |
| 1 | رئيس المجلس | الحاج محمد الذماري (ولي أمر) | تنسيق الشراكة المجتمعية ودعم الأنشطة | موقع |
| 2 | أمين السر | أ. يحيى العريقي (أخصائي اجتماعي) | توثيق المحاضر ومتابعة التوصيات | موقع |

## ثالثاً: سجل متابعة وزيارات أولياء الأمور ومقترحاتهم التربوية
| م | الصف الدراسي | صلة القرابة | تاريخ الزيارة | سبب الزيارة أو المقترح المقدم | الإجراء المتخذ وتوصية المدرسة | التوقيع |
| :---: | :---: | :---: | :---: | :--- | :--- | :---: |
| 1 | الحادي عشر | الأب | 14 / 10 / 2026م | متابعة المواظبة والتحصيل في الكيمياء | إعداد خطة متابعة أسبوعية مع المرشد | موقع |

## رابعاً: التوثيق والمصادقة الرسمية للوثيقة
* **أمين سر المجلس / الأخصائي الاجتماعي:** أ. يحيى العريقي — **التاريخ:** 15 / 10 / 2026م
* **مصادقة مدير المدرسة:** أ. عبدالحكيم الكبسي — **التوقيع والختم الرسمي:** [مختوم]
MD,
            ],
        ];

        foreach ($items as $item) {
            $this->upsertTemplateDocxEvidence(
                $eval,
                $school,
                $evaluator,
                $item['ind'],
                $item['tpl'],
                $item['title'],
                $item['type'],
                $item['desc'],
                $item['file'],
                $item['uri'],
                $item['md'],
                $headerMeta,
                null,
                true
            );
        }
    }

    private function loadOfficialTemplateMarkdown(string $templateCode): string
    {
        $stdPrefix = substr($templateCode, 0, 6);
        $path = base_path("../docs/evidence_templates/{$stdPrefix}/{$templateCode}/TEMPLATE.md");
        if (is_file($path)) {
            return (string) file_get_contents($path);
        }

        return "# قالب {$templateCode}\n\n## أولاً: بطاقة التعريف والبيانات المؤسسية\n* **اسم المدرسة:** [ .................... ] | **الرمز الوزاري:** [ .................... ]\n";
    }

    /**
     * @param array<string, string|null> $headerMeta
     */
    private function createDocxFromTemplateMarkdown(
        string $templateCode,
        string $markdown,
        array $headerMeta,
        string $storageUri
    ): int {
        $docxService = app(DocxTemplateService::class);
        $tempPath = $docxService->generateDocxFromMarkdown($templateCode, $markdown, $headerMeta);
        $bytes = (string) file_get_contents($tempPath);
        @unlink($tempPath);

        Storage::disk('local')->put($storageUri, $bytes);

        return strlen($bytes);
    }
}
