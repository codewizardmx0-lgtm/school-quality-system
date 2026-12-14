# ذاكرة الحقائق المرجعية المستخلصة (النسخة 5 + الواقع البرمجي الفعلي)
> **الغرض من الملف:** تجميد وحفظ كافة البيانات والأرقام والمعرفات وقواعد العمل والمتطلبات وجرد الكود والمخططات المستخرجة خلال الدفعة 1، بحيث يمكن لأي جلسة لاحقة (أو في الدفعات 2، 3، 4) الرجوع إليها فوراً دون إعادة استخراج أو فحص الـ 126 صفحة من الصفر.
> **ملاحظة:** النصوص المستخرجة كاملة وصور الأشكال الـ 22 المقصوصة محفوظة محلياً خارج تتبع Git في مجلد الـ Scratch المرجعي للمحادثة (مفهرسة في البند سادساً أدناه).

---

## أولاً: جرد الكود الفعلي (`school-eval-api` و`school-eval-web` على `develop`)
- **عدد ملفات الـ Migrations:** **55** ملفاً في `school-eval-api/database/migrations/`.
- **عدد نماذج Eloquent (`app/Models/`):** **49** نموذجاً مرتبة أبجدياً:
  `AiAnalysis`, `AiEvidenceInspection`, `AiRecommendation`, `Attachment`, `AuditLog`, `CompletionRequest`, `CompletionRequestItem`, `CycleParticipation`, `Directorate`, `DocumentVersion`, `Evaluation`, `EvaluationCycle`, `EvaluationResult`, `EvaluationResultVerificationMethod`, `EvaluationSubmission`, `EvidenceLink`, `Governorate`, `ImprovementAction`, `ImprovementArea`, `ImprovementPlan`, `Indicator`, `IndicatorEvidenceRequirement`, `IndicatorScoreDescriptor`, `IndicatorVerificationMethod`, `InternalReviewNote`, `Ministry`, `Note`, `Notification`, `Permission`, `PlanImprovementArea`, `PlanReviewNote`, `Report`, `Role`, `RolePermission`, `School`, `SchoolDocument`, `SchoolEnrollmentMetric`, `SchoolFacility`, `SchoolStaffMetric`, `ScoreLevel`, `Session`, `Standard`, `StandardVersion`, `SubStandard`, `SupervisionDeficiencyNote`, `SupervisorNote`, `User`, `UserRole`, `VerificationTool`.
- **الأدوار الـ 5 الفعالة (`RoleSeeder.php`):**
  1. `admin` (`مدير النظام`) ➔ `users.manage`, `schools.manage` (**2**).
  2. `school_evaluator` (`مقيّم ومسؤول الجودة بالمدرسة`) ➔ `standards.view`, `evaluations.create`, `evaluations.view`, `evaluations.edit`, `evaluations.submit`, `evidence.manage`, `reports.generate`, `reports.view`, `plans.manage`, `plans.view`, `ai.use` (**11**).
  3. `school_principal` (`مدير المدرسة / المراجع الداخلي`) ➔ `standards.view`, `evaluations.view`, `reports.view`, `plans.view`, `reviews.write` (**5**).
  4. `ministry_standards_manager` (`مسؤول المعايير بالوزارة`) ➔ `standards.view`, `standards.manage` (**2**).
  5. `ministry_supervisor` (`المشرف والمراجع الوزاري`) ➔ `standards.view`, `evaluations.view`, `reports.view`, `supervision.review`, `completion.request`, `cycles.launch`, `analytics.view` (**7**).
- **إجمالي الصلاحيات (`PermissionSeeder.php`):** **19** صلاحية (13 أساسية + 6 مضافة؛ مع مرادفة `cycles.manage` ⇄ `cycles.launch` في `User::hasPermission()`).
- **أدوات التحقق الست (`VerificationToolSeeder.php`):**
  1. `فحص الوثائق` (`وثائق وسجلات`)
  2. `الملاحظة` (`ميداني`)
  3. `المقابلة` (`شخصي`)
  4. `تحليل المضمون` (`تحليلي`)
  5. `استبانة` (`استبانة`)
  6. `بطاقة ملاحظة` (`ميداني مقنن`)
- **الحقول والتعديلات المفصلية بعد مسودات ERD القديمة (الـ 42 جدولاً):**
  - `sub_standards.weight`: `decimal(5,2) nullable` (`2026_11_17_180000` + تعبئة 14 معياراً فرعياً في `2026_11_17_230000`).
  - `evaluations.school_id`: FK ➔ `schools.school_id` مع `unique(['cycle_id', 'school_id'])` و`school_context_snapshot` (`json`).
  - `supervisor_notes`: `submission_id` أصبح `nullable` (`nullOnDelete`)، مع إضافة `school_id`, `cycle_id`, `completion_request_id`, `memo_type`, `subject`, `is_visible_to_school` (`2026_11_19_163000`).
  - `audit_logs`: جدول تدقيق مستقل Append-Only Immutable (`AuditLog.php` يمنع `updating`/`deleting` بـ `LogicException`).
  - استبدال `evidences`/`evidence_versions` بنموذج المستندات المركزي: `school_documents` + `document_versions` + `evidence_links` (مع `action_id` nullable للربط بإجراءات التحسين، و`covered_requirements`).
  - الجداول السبع المضافة غير الموجودة في الـ 42 جدولاً القديمة: `school_staff_metrics`, `school_enrollment_metrics`, `school_facilities`, `governorates`, `directorates`, `supervision_deficiency_notes`, `ai_evidence_inspections`.
  - `improvement_actions.completion_percentage` (`0–100` في `2026_10_30_160000`) و`responsible_person_description` (`VARCHAR(150)` نص حر).
  - `improvement_plans.progress_description`: يُحسب برمجياً عبر `ProgressLevel` (`NotStarted..Complete`) في `ImprovementPlanController::calculateOverallProgress()`.

---

## ثانياً: قواعد العمل ومعادلة التوزين ونطاق الذكاء الاصطناعي
- **معادلة التوزين الرسمية (`ReportsAnalyticsService.php` أسطر 133–293 — المقترح توثيقها برمز `BR-SCH-08`):**
  - المؤشرات المحتسبة: `status = 'Active'` و`completion_status === 'Completed'` و`score !== null`.
  - درجة المعيار الخام: $\text{Raw}_{\text{std}} = \frac{\sum (\text{score}_i \times w_i)}{\sum w_i}$ ➔ النسبة: $\left(\frac{\text{Raw}_{\text{std}}}{3}\right) \times 100$ ➔ الإسهام الموزون: $\text{Pct}_{\text{std}} \times \left(\frac{\text{std\_weight}}{100}\right)$.
  - أوزان المعايير السبعة: `15%, 20%, 15%, 20%, 15%, 5%, 10%` (المجموع = `100%`).
- **حدود رفع المرفقات وسقف المحاولات:**
  - الحد الأقصى للملف: **`25 MB`**؛ الصيغ المسموحة في الرفع: `.pdf, .png, .jpg, .jpeg, .docx, .xlsx`.
  - سقف محاولات تسليم المخرج بعد طلبات الاستكمال: **`3` محاولات** (`CompletionRequestController`).
- **نطاق الذكاء الاصطناعي (`Slice 12`):**
  - الصيغ المدعومة للفحص الذكي (`AiTextExtractor`): **`.docx`** (`ZipArchive` لقراءة `word/document.xml` حتى `24000` حرف) والنصوص البسيطة (`txt/md/csv`) فقط؛ **يرفض `PDF` والصور** بـ `ValidationException` HTTP 422 (`الفحص الذكي متاح حالياً لقوالب Word (.docx) فقط`).
  - القوالب الخمسة المعتمدة (`EvidenceTemplateResolver`):
    - `STD-01-1` ⇄ `2-1-1`
    - `STD-02-2` ⇄ `3-1-2`
    - `STD-07-2` ⇄ `1-2-7`
    - `STD-05-3` ⇄ `4-2-5`
    - `STD-06-1` ⇄ `1-6`
  - حارس القالب الفارغ (`TemplateBoilerplateCleaner`): `MIN_MEANINGFUL_CHARS = 35` (يُصنّف فوراً `non_compliant` بنتيجة `5` دون استدعاء Gemini).
  - تعقيم الهوية (`PiiSanitizer`): يحجب أسماء المدرسة (`المدرسة المرجعية #ID`)، المحافظة/المديرية (`[نطاق-جغرافي]`)، أسماء الكادر (`[عضو-كادر]`)، البريد (`[بريد-محمي]`)، والهواتف والأرقام الطويلة (`[هاتف-محمي]` / `[رقم-محمي]`).
  - البوابة (`AiGatewayService`): `Gemini` (`gemini-3.5-flash-lite` / Vertex AI Express لمفاتيح `AQ.`) أو `OpenRouter` مع سقوط آمن تلقائي إلى `deterministic-fallback`؛ عتبات التوافق: `>=75` `compliant`، `40–74` `partial`، `<40` `non_compliant`.

---

## ثالثاً: فهرس المعرفات الكامل في «النسخة النهائية كامل 5.pdf» (صفحات مطبوعة)
- **قواعد العمل (`19` قاعدة موجودة + `BR-SCH-08` المقترحة):**
  - `BR-GEN-01..07` (`ص 32`)
  - `BR-SCH-01..07` (`ص 33`)
  - `BR-MIN-01..03` (`ص 34`)
  - `BR-AI-01..02` (`ص 34`)
- **المتطلبات الوظيفية (`77` متطلباً حالياً + `FR-AI-07` المقترح):**
  - `FR-GEN-01..05` (`ص 35`)
  - `FR-ADM-01..04` (`ص 35`)
  - `FR-SCH-01..14, FR-SCH-14b, FR-SCH-15..36` (`ص 36–39`)
  - `FR-PRIN-01..03` (`ص 39`)
  - `FR-MSM-01..04` (`ص 40`)
  - `FR-SUP-01..18` (`ص 40–42`)
  - `FR-AI-01..06` (`ص 42`)
- **المتطلبات غير الوظيفية (`22` متطلباً):**
  - `NFR-SEC-01..05` (`ص 43`)، `NFR-PER-01..02` (`ص 44`)، `NFR-REL-01..03` (`ص 44`)، `NFR-USA-01..03` (`ص 45`)، `NFR-COM-01..02` (`ص 45`)، `NFR-MNT-01..02` (`ص 46`)، `NFR-INT-01..03` (`ص 46`)، `NFR-TRC-01` & `NFR-NOT-01` (`ص 47`).
- **حالات الاستخدام (`21` حالة استخدام):**
  - `UC-GEN-01` (`ص 53`)، `UC-ADM-01` (`ص 54`)، `UC-SCH-01..09` (`ص 55–63`)، `UC-PRIN-01` (`ص 64`)، `UC-MSM-01` (`ص 65`)، `UC-SUP-01..07` (`ص 66–72`)، `UC-AI-01` (`ص 73`)، جدول الملخص `3.68` (`ص 85`).

---

## رابعاً: خريطة الأشكال والصفحات في النسخة 5 (`شكل 3.1` إلى `شكل 3.28`)
| الرمز | الرقم في الوثيقة | ص (مطبوع) | ص (PDF) | حالة الفحص في v5 |
| :--- | :--- | :---: | :---: | :--- |
| `UC-Overview` | شكل `3.1` | 74 | 75 | صورة PNG؛ أخطاء همزات طفيفة |
| `UC-Access-Admin` | شكل `3.2` | 75 | 76 | صورة PNG؛ خطأ `لتحكم و الوصول` |
| `UC-School` | شكل `3.3` | 76 | 77 | صورة PNG؛ أخطاء إملائية (`الاسال`, `بداء`) + تسمية `UC-SCH-05` |
| `UC-Standards` | الشكل `3.4` | 77 | 78 | صورة PNG؛ `ادارة المعاير` + `بالتاريخ إصدارها` |
| `UC-Supervision` | شكل `3.5` | 77 | 78 | صورة PNG؛ `دوره تقييم جديده` |
| `AD-01` | الشكل `3.6` | 89 | 90 | SVG مقطّع؛ 7+ مواضع «عنصر تقييم» |
| `AD-02` | شكل `3.7` | 90 | 91 | صورة PNG؛ صيغة `FR-SCH-24` القديمة |
| `AD-03` | شكل `3.8` | 91 | 92 | صورة JPEG؛ «عناصر التقييم» + غياب حد 3 محاولات |
| `AD-04` | شكل `3.9` | 92 | 93 | صورة PNG؛ ألوان مختلفة عن الرمادي/الأبيض |
| `AD-05` | شكل `3.10` | 93 | 94 | SVG مقطّع؛ سهم **`اعتماد`** مخالف لـ `BR-MIN-03` |
| `SD-01` (ج1–2) | شكل `3.11` | 96–97 | 97–98 | صور PNG؛ تكرار «عنصر التقييم / العنصر» |
| `SD-02` (ج1–2) | شكل `3.12` | 98–99 | 99–100 | صور PNG؛ `FR-SCH-24` القديمة |
| `SD-03` (ج1–2) | شكل `3.13` | 100–101 | 101–102 | صور PNG؛ «عناصر التقييم» |
| `SD-04` (ج1–2) | شكل `3.14` | 102–103 | 103–104 | صور PNG؛ غياب 3 محاولات + **`الاعتماد المباشر`** ص 103 |
| `SD-05` | شكل `3.15` | 104 | 105 | صورة PNG؛ يحتاج توحيد نمط الطباعة |
| `SD-06` | شكل `3.16` | 105 | 106 | صورة PNG؛ يحتاج توحيد نمط الطباعة + نطاق `.docx` |
| `CD-0` | شكل `3.17` | 108 | 109 | SVG مقطّع؛ قص أسماء + أقواس `))` + خطأ `(Evidence) شهادة` |
| `CD-01..CD-06` | الشكل `3.18–3.23` | 109–114 | 110–115 | SVG مقطّع؛ نواقص `weight`, `schoolId`, `SupervisorNote`, `AuditLog`, `AiEvidenceInspection` |
| `ERD-01..ERD-05` | الشكل `3.24–3.28` | 116–120 | 117–121 | صور PNG بنفسجية؛ نواقص `sub_standards.weight`, `evaluations.school_id`, توسعة `supervisor_notes`, والـ 7 جداول الجديدة |

---

## خامساً: جرد وثائق `docs/` القديمة (ما يُستفاد منه vs ما تقادم)
- **تُعتمد كمرجع مباشر في الدفعتين 2 و3:** `docs/SLICE_12_INCREMENTAL_PLAN.md` (دقيق ومحدث 2026-12-07)، `docs/evaluation-lifecycle-and-edge-cases.md` (دقيق ما عدا ملاحظة إجبارية مراجعة المدير)، `docs/supervision-impact-register.md`.
- **متقادمة وتُحدّث قبل النسخ منها:** `docs/erd/` (يتوقف عند 42 جدولاً قبل `supervisor_notes` الموسّعة و`ai_evidence_inspections` و`audit_logs` و`supervision_deficiency_notes`)، `docs/chapter4/chapter4_system_design.md` (42 جدولاً / 43 نموذجاً / 27 migration)، `docs/Data Dictionary/` (42 جدولاً)، `docs/requirements-implementation-matrix.md` (`FR-AI-04` لم تُحدّث لشريحة 12، و`FR-SCH-17` تدعي وجود `AttachActionEvidenceModal.tsx` غير الموجود فعلاً)، `docs/SLICE_12_AI_ARCHITECTURE_DECISIONS.md` (ملغى تفاصيله التنفيذية لصالح `SLICE_12_INCREMENTAL_PLAN.md`)، `docs/class/` (صور PNG بدون مصدر `.drawio` نصي).
- **ملاحظة:** ملف `docs/standards-impact-register.md` غير موجود في المستودع.

---

## سادساً: موقع الملفات والصور المستخرجة المحفوظة محلياً (Scratch Cache)
المسار المحلي الدائم للمحادثة (خارج تتبع Git):  
`C:\Users\alhadi1910.DESKTOP-H4DQPFO.000\.gemini\antigravity\brain\f33e39aa-9c2b-45c6-bcce-5ce23cf59239\scratch\`
ويضم فهرساً كاملاً (`INDEX.md`) يشمل:
- `v5_pages.txt` (النص الكامل للـ 126 صفحة من `النسخة النهائية كامل 5.pdf`).
- `ministry_guide.txt` (الدليل الوزاري 12 صفحة) و`faculty_logbook.txt` (دفتر المتابعة 38 صفحة).
- `codes_index.txt`، `v5_itimad.txt`، `v5_part1.txt`، `v5_part2.txt`، `v5_p48_57.txt`، `v5_extra.txt`، `v5_ch1_ch2.txt`.
- `page_*.pdf` (`38, 43, 90, 94, 109..115, 122`) للعرض البصري المباشر لصفحات الـ SVG/RTL.
- `v5_imgs/*.png|jpeg` (22 صورة شكل مستخرجة من `PDF 75–121` تشمل كل مخططات `UC`, `AD`, `SD`, `ERD`).
