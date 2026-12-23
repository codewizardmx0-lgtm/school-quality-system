# الفصل الرابع: تصميم المشروع (Chapter 4: Project Design)

## 4.1 مقدمة الفصل ونطاق التصميم (`Introduction and Design Scope`)

ينقل هذا الفصل المشروع من مرحلة التحليل والنمذجة المنطقية في الفصل الثالث (الفاعلون، المتطلبات الوظيفية وغير الوظيفية، قواعد العمل، حالات الاستخدام، ومخططات الفئات والكيانات) إلى مرحلة **التصميم الهندسي والفيزيائي التفصيلي للنظام**: توصيف المعمارية الطبقية ومعمارية النشر الفيزيائي، تصميم واجهة برمجة التطبيقات (`REST API v1`) والخدمات المساندة، ضوابط الأمان ومصفوفة التفويض (`RBAC`)، التحويل الفيزيائي لقاعدة البيانات وقاموس البيانات المحوري، تصميم العمليات الحيوية وخط أنابيب الذكاء الاصطناعي الاستشاري، وتصميم واجهات المستخدم عبر البوابات الخمس.

### 4.1.1 أهداف التصميم ومرتكزاته (`Design Objectives and Principles`)
1. **فصل الاهتمامات (`Decoupled Client-Server Architecture`):** بناء واجهة أمامية مستقلة أحادية الصفحة (`React SPA`) تتواصل عبر بروتوكول `HTTPS JSON` مع خادم واجهة برمجة تطبيقات (`Laravel REST API`) بما يتيح استقلالية التطوير وسهولة استبدال طبقة العرض أو التوسع مستقبلاً.
2. **العزل المؤسسي الصارم (`Multi-Tenant School Isolation`):** عزل بيانات كل مدرسة ومنع أي وصول عابر بين المدارس، مع حجب وجود المورد غير التابع للمستخدم وإرجاع رمز الحالة `404 Not Found` بدلاً من `403` منعاً لاستكشاف المعرفات (`ID Enumeration`).
3. **نزاهة الأثر التاريخي والرقابي:** استبدال الحذف الفيزيائي للبيانات الرئيسية والقرارات التقييمية بآليات التعطيل (`toggle-status`) والحذف اللطيف (`SoftDeletes` في `school_facilities`)، وحفظ النسخ التاريخية للوثائق (`document_versions`)، وتقييد الإرسال بثلاث محاولات (`evaluation_submissions`)، وتحصين سجل التدقيق بصيغة الإضافة فقط (`audit_logs`).
4. **الذكاء الاصطناعي الاستشاري المعزول (`BR-AI-01` و`BR-AI-02`):** ضمان عدم تعديل الدرجات التقييمية الرسمية آلياً، وإخضاع كل مخرج للمراجعة البشرية الإلزامية، وتوفير واجهة معمارية لتنقية البيانات الشخصية (`PiiSanitizer` — تعمل في `v1.0.0` بوضع التمرير المباشر للحفاظ على دقة السياق المدرسي، وجاهزة لتفعيل الحجب في البيئات السحابية المقيدة)، مع مسار احتياطي حتمي (`deterministic-fallback`) يحفظ استمرارية الخدمة.

---

## 4.2 المعمارية العامة للنظام وطبقاته (`Overall System Architecture and Layers`)

### 4.2.1 النظرة المعمارية الطبقية (`Layered Client-Server REST Architecture`)
يعتمد النظام معمارية الطبقات المترابطة التي تتوزع فيها المسؤوليات بين عميل الواجهة (`school-eval-web`) وخادم التطبيق (`school-eval-api`). يمر كل طلب (`Request`) قادم من البوابات الخمس عبر `/api/v1` بصيغة `JSON (camelCase)` ليعبر خط أنابيب الوسائط (`Middleware Pipeline`)، ثم طبقة المتحكمات والطلبات والسياسات، فطبقة الخدمات المركزية والنماذج والتخزين الفيزيائي، كما يوضّح الشكل (4-1):

![الرؤية المعمارية الشاملة للنظام](../diagrams_ch4_v2/CH4-01_system_architecture.png)

**شكل 4-1: الرؤية المعمارية الشاملة للنظام (`High-Level 3-Tier Architecture`)**

ويوضّح الشكل (4-2) التفصيل الداخلي لخط معالجة الطلبات والاستجابة داخل الخادم الخلفي عبر الوسائط والمتحكمات والخدمات والنماذج ومخرجات التصدير (في صفحة أفقية مستقلة `A4 Landscape` لوضوح القراءة):

![المعمارية التفصيلية لطبقة الخادم وتدفق الطلبات والخدمات](../diagrams_ch4_v2/CH4-02_backend_layered_architecture.png)

**شكل 4-2: المعمارية التفصيلية لطبقة الخادم وتدفق الطلبات والخدمات**

### 4.2.2 توزيع الطبقات ومسؤولياتها التصميمية (`Layer Distribution and Responsibilities`)

ويلخّص الجدول (4-1) طبقات النظام ومسؤولياتها التصميمية والمكوّنات البرمجية الفعلية المقابلة لكل طبقة:

**جدول 4-1: طبقات النظام ومسؤولياتها والمكونات المقابلة لها**

| الطبقة | المسؤولية التصميمية | المكوّنات التصميمية المقابلة |
|---|---|---|
| **العرض (`Presentation Layer`)** | شاشات البوابات الخمس (`RTL`)، إدارة حالة الخادم والمزامنة، والالتزام بالسمات الموحدة | تطبيق `React` أحادي الصفحة (`AppContent.tsx`، `portalRouting.ts` بـ `46` مساراً، `26` ملف `*Page.tsx` مع إعادة استخدام بعض الصفحات عبر أكثر من مسار أو دور، `TanStack React Query`، `Axios`) |
| **الوسائط (`Middleware Layer`)** | مصادقة `Sanctum`، مهلة الخمول (`30` دقيقة)، حارس وضع الصيانة (`503` لغير `admin`)، فحص الصلاحيات والأدوار، وترويسات الأمان على الاستجابة الصادرة | التسلسل الوارد الفعلي: `auth:sanctum` ← `EnforceSessionTimeout` ← `CheckMaintenanceMode` ← `CheckPermission` / `CheckRole`؛ إضافةً إلى `SecurityHeadersMiddleware` كوسيط عام يغلّف الاستجابة الصادرة |
| **الواجهة البرمجية (`API Controllers`)** | استقبال `231` نقطة نهاية تحت `/api/v1` (إضافةً إلى `9` مسارات توافقية تحت `/api/schools/...`)، تنسيق التدفق، وإرجاع المغلف الموحد `ApiResponse` (`app/Http/Responses/`) | `32` متحكماً تحت `Api\V1` (تشمل التشفير `AES-256-CBC` داخل `AdminBackupController`) وسمتي السياق `ResolvesEvaluatorContext` و`ResolvesSupervisorScope` |
| **التحقق والتفويض (`Validation & Policies`)** | التحقق الهيكلي من المدخلات وفرض قواعد الصلاحيات والعزل المؤسسي للمدارس والمحافظات | `22` فئة `FormRequest` و`5` سياسات تفويض (`EvaluationPolicy`, `EvaluationSubmissionPolicy`, `ImprovementPlanPolicy`, `ReportPolicy`, `SchoolPolicy`) |
| **منطق الأعمال (`Domain Services`)** | تنفيذ قفل التعديل (`BR-SCH-03`)، المعادلات الحسابية الموزونة (`BR-SCH-08`)، التدقيق الأمني، التحليلات، وخط أنابيب الذكاء الاصطناعي | `21` خدمة فعلية: `12` خدمة نطاقية مباشرة أبرزها `EvaluationLockChecker`, `AuditLoggerService`, `ReportsAnalyticsService`, `EvaluationTrendService`, `EvaluationAuditService` (`case_1..case_6`)؛ وخدمتا `Evaluation/` (`GapAnalysisService`, `StandardsTreeBuilderService`)؛ ومجموعة خدمات `AI/` السبع (تشمل `DocxTemplateService` و`PiiSanitizer` و`TemplateBoilerplateCleaner` و`AiGatewayService`) |
| **تمثيل البيانات والتقارير (`Resources & Exports`)** | تحويل الكائنات إلى `JSON (camelCase)` وتغليف الاستجابة الموحّدة وتوليد تقارير `PDF` وملفات `Excel` (مع ملاحظة أن `DocxTemplateService` إحدى خدمات `AI/` السبع) | `7` فئات `API Resource`، ومغلف `ApiResponse` (`app/Http/Responses/` المستخدَم أيضاً في الوسائط ومعالجات الاستثناء في `bootstrap/app.php` لرموز `429/401/403/404`)، و`9` فئات تصدير `Excel`، ومحرك `mPDF` |
| **الوصول للبيانات والتخزين (`Persistence Layer`)** | تمثيل الكيانات والعلاقات العلائقية، فرض القيود المرجعية، وحفظ الملفات والنسخ المشفرة خارج جذر الويب | `49` نموذج `Eloquent` (تشمل نموذج `Session.php`)، وقاعدة بيانات `MySQL 8.4.3` (`49` جدولاً تصميمياً منها `sessions` المخصص + `8` جداول تشغيلية وترحيل لإطار `Laravel` = `57` جدولاً فعلياً)، ومنطقة التخزين الخاص |

### 4.2.3 الحزمة التقنية المعتمدة للنظام (`Approved Technology Stack`)

ويفصّل الجدول (4-2) الحزمة التقنية والإصدارات الفعلية المثبّتة (`composer.lock` و`package-lock.json`) في طبقات النظام:

**جدول 4-2: التقنيات والأدوات المعتمدة في تصميم واجهات النظام وخادمه وقاعدة بياناته**

| المكوّن المعماري | التقنية / المكتبة | الإصدار | الغرض التصميمي في المنصة |
|---|---|---|---|
| لغة تطوير الخادم | `PHP` | `8.4.20` | بيئة تشغيل منطق الأعمال وخدمات الواجهة البرمجية |
| إطار تطوير الخلفية | `Laravel Framework` | `13.39.0` | التوجيه، الوسائط، `Eloquent ORM`، والتحقق والسياسات |
| مصادقة الواجهة البرمجية | `Laravel Sanctum` | `4.3.3` | مصادقة `Bearer Tokens` المتوافقة مع تطبيقات العميل المنفصلة |
| محرك تقارير `PDF` | `mPDF` (`mpdf/mpdf`) | `8.3.1` | توليد تقارير عربية `RTL` مع الشعار والختم والبصمة الرقمية |
| محرك تصدير `Excel` | `Maatwebsite Excel` | `4.0.6` | بناء المصنفات متعددة الأوراق وجرد الشواهد وخطط التحسين |
| نظام إدارة قاعدة البيانات | `MySQL` (`InnoDB / utf8mb4`) | `8.4.3` | دعم قيود `CHECK` والمفاتيح المركبة وسلامة المراجع الصارمة |
| إطار الواجهة الأمامية | `React` و`React DOM` | `19.3.1` | بناء مكونات تفاعلية سريعة وفق معمارية الصفحة الواحدة (`SPA`) |
| لغة الواجهة وأداة التجميع | `TypeScript` و`Vite` | `6.0.3` و`8.3.8` | ضبط الأنواع الثابتة (`Type Safety`) وتجميع الحزم المخصص |
| إدارة حالة الخادم والاتصال (`HTTP`) | `TanStack React Query` و`Axios` | `5.108.4` و`1.21.1` | التخزين المؤقت الذكي للاستعلامات وتوحيد الترويسات والمعالجة |
| التصدير بالعميل والأيقونات | `SheetJS (xlsx)` و`Lucide React` | `0.18.5` و`1.80.0` | التصدير المساند في المتصفح وتوحيد الأيقونات البصرية |

---

## 4.3 معمارية النشر الفيزيائي (`Deployment Architecture`)

صُممت بيئة النشر لفصل العقد الفيزيائية والمسارات الشبكية بشكل يضمن أمان البيانات وتدرج الوصول:
1. **عقدة العميل (`Client Browser Node`):** تشغيل حزمة الواجهة (`React 19 SPA`) داخل متصفح حديث يدعم الاتجاه `RTL`، مع الاحتفاظ برمز الوصول وتفضيل السمة والوضع الليلي محلياً، والتواصل الحصري مع الخادم عبر `HTTPS`.
2. **عقدة الويب والتطبيق (`Application & Web Server Node`):** يستقبل خادم الويب (`Nginx / Apache Reverse Proxy`) الطلبات المشفرة (`TLS`) ويمررها إلى بيئة `PHP 8.4.20 (FPM)` لتنفيذ طبقة `Laravel 13.39.0 API` ومحركات التصدير (`mPDF 8.3.1` / `Excel 4.0.6`)، مع جداول مهيّأة لطابور المهام (`QUEUE_CONNECTION=database` دون مهام مخصصة داخل `app/Jobs/` في `v1.0.0`).
3. **عقدة قاعدة البيانات والتخزين المحمي (`Data & Storage Nodes`):** تشمل خادم `MySQL 8.4.3` المتصل عبر `TCP/PDO` مع معاملات `ACID`، ومنطقة تخزين محلية معزولة عن جذر الويب العام (`storage/app/documents` لحفظ ملفات الشواهد بأسماء `UUID` عشوائية، و`storage/app/backups` لحفظ أرشيف النسخ الاحتياطية المشفرة `.enc`).
4. **بوابة الخدمات السحابية الاختيارية (`External AI Gateway Node`):** عقدة خارجية اختيارية للذكاء الاصطناعي (`Gemini AI Studio` — مع تحويل برمجي تلقائي لنقطة `Vertex AI Express` عند مفاتيح `AQ.` دون مدخل منفصل في `config/services.php` — أو مزود `OpenAI-Compatible` اختياري) تستقبل مقتطفات النصوص المعبّأة بعد إزالة الإرشادات وصفوف `[مثال]` عبر `HTTPS REST`، وتمر عبر واجهة `PiiSanitizer` المعمارية القابلة للتفعيل (تعمل بوضع التمرير المباشر في `v1.0.0`)، مع التحول الفوري للمسار الاحتياطي المحلي (`deterministic-fallback` داخل الخادم) عند تعذر الاتصال أو غياب المفتاح.

ويُبيّن الشكل (4-3) توزّع العقد الفيزيائية وفصل البروتوكولات الشبكية والتخزينية بينها:

![مخطط النشر الفيزيائي للنظام](../diagrams_ch4_v2/CH4-03_deployment_architecture.png)

**شكل 4-3: مخطط النشر الفيزيائي للنظام (`Physical Deployment Architecture`)**

---

## 4.4 تصميم الخلفية وواجهة برمجة التطبيقات والخدمات المساندة (`Backend, API & Supporting Services`)

### 4.4.1 اتفاقيات الواجهة البرمجية وعقد الاستجابة الموحد (`API Conventions & Response Contract`)
- **المسار وتسمية الموارد:** تبدأ جميع المسارات الرسمية بالبادئة `/api/v1` (`231` مساراً، إضافةً إلى `9` مسارات توافقية بدون بادئة `v1` تحت `/api/schools/...`) وتستخدم أسماء موارد بصيغة `kebab-case` الجمع (مثل `/school-documents` و`/completion-requests` و`/evidence-links`).
- **توحيد صيغة التبادل والزمن:** تعتمد قاعدة البيانات صيغة `snake_case` وتُحوَّل المخرجات في طبقة `API Resources` إلى `camelCase`. كما تُخزَّن التواريخ بتوقيت `UTC` وتُرسل بصيغة `ISO-8601 (Z)` ليتم تحويلها إلى التوقيت المحلي (`+03:00`) في طبقة العرض فقط.
- **المغلف الموحد (`ApiResponse`) ورموز الحالة:** تُعاد كافة الاستجابات عبر بنية ثابتة تضم `data` و`message` و`errors` و`meta`، مع دلالات واضحة: `200/201` للنجاح، `401` لانتهاء الجلسة أو غياب المصادقة، `403` لغياب صلاحية `RBAC`، `404` للعزل المؤسسي أو عدم وجود السجل، `422` لانتهاك قواعد العمل (`BR-SCH-03` أو `BR-AI-02` أو سقف المحاولات)، و`503` لوضع الصيانة.

### 4.4.2 خريطة المجموعات الوظيفية لنقاط النهاية (`231` مساراً عبر `32` متحكماً — `Endpoint Groups`)

ويوضّح الجدول (4-3) التوزيع المعماري للمجموعات الوظيفية الـ `8` ضمن واجهة البرمجة `/api/v1`:

**جدول 4-3: التوزيع المعماري للمجموعات الوظيفية في واجهة البرمجة `/api/v1`**

| المجموعة الوظيفية | المتحكمات (`Controllers`) | عدد المسارات | أبرز المسارات والوظائف المصممة |
|---|---|---|---|
| **المصادقة والملف الشخصي وكلمة المرور** | `AuthController` (7), `PasswordResetController` (2) | `9` | `/auth/login` (محمي بـ Throttle)، `/auth/logout`، `/auth/me`، `/auth/password/change`، `/auth/profile`، `/auth/theme`، واستعادة كلمة المرور |
| **إدارة النظام والجهات والأمان والنسخ الاحتياطي** | `AdminController` (8), `AdminDirectorateController` (4), `AdminSecurityController` (3), `AdminBackupController` (4), `AdminSystemSettingsController` (4), `AuditLogController` (1), `GovernorateController` (2), `SchoolController` (7), `SchoolManagementController` (10), `UserController` (7) | `50` | إدارة المدارس والمديريات والمحافظات الـ `22`، بيانات ملف المدرسة (`staff-metrics`, `enrollment-metrics`, `facilities`)، إسناد المقيم والمدير، سجل التدقيق (`audit-logs`)، `blocked-ips`، النسخ الاحتياطي المشفر، وإعدادات الصيانة |
| **حوكمة الإطار المعياري والإصدارات** | `StandardManagementController` (27), `StandardGovernanceController` (7), `StandardVersionController` (1) | `35` | إدارة الإصدارات واستنساخها، المعايير والفرعيات والمؤشرات والأوزان، الواصفات، متطلبات الشواهد، أدوات التحقق، والقفل والإقرار والتفعيل والأرشفة وسجل الفروقات (`diff-log`) وتصدير `PDF` |
| **التقييم الذاتي والدورات والمحاولات** | `EvaluationCycleController` (7), `EvaluationController` (16), `EvaluatorApiController` (9) | `32` | إطلاق الدورات ومشاركة المدارس، شجرة المعايير المدمجة بالتقييم، رصد الدرجات (`0–3`)، ملاحظات المؤشر، مركز المراجعة الداخلية (`audit-hub`)، وإرسال التقييم (`submit`) |
| **معمارية الشواهد والوثائق ثلاثية المستويات** | `EvaluatorEvidenceController` (12), `EvidenceController` (9) | `21` | مستودع الوثائق (`school-documents`)، رفع النسخ وأرشفتها، ربط وفك ربط الشواهد (`evidence-links`، `multi`، `bulk-unlink`)، معاينة المحتوى المهيكَل، تغطية المتطلبات، وتنزيل القوالب الرسمية الخمسة `.docx` |
| **خطط التحسين ومجالاتها وإجراءاتها ومسارات AI** | `ImprovementAreaController` (4), `ImprovementPlanController` (11), `ImprovementSuggestionController` (1), `EvaluatorImprovementController` (14، تشمل مسارات `ai/analyses` و`ai/recommendations`) | `30` | توليد اقتراحات التحسين وفق `target_score`، استثناء واستعادة النتائج، تبني المجالات، استنساخ إصدارات الخطط، إدارة الإجراءات وربط الشواهد التنفيذية، وملاحظات مراجعة المدير وتحليل الفجوات الذكي |
| **المراجعة الإشرافية والاستكمال والتنبيهات** | `CompletionRequestController` (6), `SupervisionController` (5), `SupervisionReviewController` (8), `EvaluatorSubmissionController` (15), `NotificationController` (4) | `38` | بوابة طلبات الاستكمال وبنودها، تمديد المهل، الإغلاق المباشر والنهائي، ملاحظات النواقص، المذكرات الإشرافية وسجل متابعة المدرسة (`tracking-log` `PDF/Excel`)، والتنبيهات |
| **التقارير والتحليلات وفحص الشواهد الذكي** | `ReportsAnalyticsController` (6), `SupervisionAnalyticsController` (6), `AiInspectionController` (4) | `16` | لوحة المدرسة، التقارير الموزونة، تصدير `PDF/Excel/ZIP` وشهادة الختم الرقمي، التحليلات المركزية والمقارنة التاريخية، وفحص قوالب `.docx` عبر `AiInspectionController` |

### 4.4.3 التخزين الآمن وتوليد التقارير (`mPDF` و`Excel`)
- **التخزين المحمي للوثائق (`document_versions`):** تُخزن الملفات المرفوعة في القرص المحلي الخاص خارج جذر الويب العام بأسماء `UUID` عشوائية تمنع تخمين المسارات، مع ربط كل ملف ببياناته الوصفية (`file_name`, `mime_type`, `file_size`) وحماية النسخ المربوطة بشواهد من الحذف (`ON DELETE RESTRICT`).
- **محرك التقارير والمصنفات:** يوفّر النظام `9` فئات تصدير لجداول البيانات (`Excel`) تشمل مصنف التقييم الكامل، ومصنف التحسين الموحد، وجرد الشواهد؛ إلى جانب محرك `mPDF` لإنتاج تقارير عربية `RTL` تشمل التقرير التنفيذي، وشهادة الختم الرقمي (`digital_hash`)، ووثيقة المعايير، وسجل المتابعة الإشرافية.

### 4.4.4 تصميم النسخ الاحتياطي المشفر ومحرك الإشعارات (`Encrypted Backups & Notifications`)
1. **آلية النسخ الاحتياطي المشفر والتحقق (`AdminBackupController`):** صُممت خدمة النسخ الاحتياطي لتدعم ثلاثة أنواع (`full`, `db_only`, `incremental`)؛ إذ تُفرّغ البيانات أولاً وتُضغط بخوارزمية `gzip` (`gzencode`) بمستوى ضغط أقصى (`9`)، ثم تُشفّر باستخدام خوارزمية **`AES-256-CBC`** عبر مفتاح مشتق بـ `SHA-256` ومتجه تهيئة عشوائي (`IV`) وتُحفظ بترويسة (`SQS-AES256-V1`) بامتداد `.enc` داخل `storage/app/backups` مع احتساب بصمة سلامة الملف `sha256Hash` وإتاحة مسار للتحقق من النزاهة (`/backups/{id}/verify`) قبل التنزيل.
2. **محرك الإشعارات المرتبط بالأحداث (`NotificationService`):** يتولى بث تنبيهات فورية فردية وجماعية داخل جدول `notifications` مرتبطة بنوع الحدث والكيان المرجعي (`related_entity_type`, `related_entity_id`) عند إطلاق الدورات المركزية، أو تسليم التقييمات، أو إصدار طلبات الاستكمال وتمديدها، أو تدوين الملاحظات؛ مع تتبع حالة القراءة (`is_read`, `read_at`) ومزامنتها عبر قائمة التنبيهات الموحدة في الواجهة.

---

## 4.5 تصميم الأمان والحوكمة والصلاحيات (`RBAC`)

### 4.5.1 المصادقة وإدارة الجلسات وأمن الاستجابات (`Authentication, Sessions & Response Security`)
1. **تدوير الجلسات وحصر الجلسة النشطة:** عند المصادقة الناجحة (`AuthController@login` — مسار عام خارج `check.maintenance`؛ وتجدر الإشارة إلى أن قائمة `blocked_ips` تُدار كبيانات كاش إدارية داخل `AdminSecurityController` للعرض فقط دون فحصها في مسار الدخول)، يُنشأ رمز `Sanctum` شخصي وتُسجَّل مقابله جلسة وظيفية في جدول `sessions` بتجزئة `SHA-256` لمعرّف التوكن، مع إغلاق أي جلسات نشطة سابقة للحساب نفسه (`active = false, ended_at = now()`) لضمان جلسة نشطة واحدة.
2. **مهلة الخمول (`30` دقيقة — `EnforceSessionTimeout`):** يفحص الوسيط طابع آخر نشاط (`updated_at`) عند كل طلب محمي بعد `auth:sanctum`؛ وفي حال تجاوز `30` دقيقة من الخمول تُنهى الجلسة الوظيفية ويُحذف رمز `Sanctum` ويُرجع `401 Unauthorized`.
3. **تغيير كلمة المرور وتقييد المحاولات (`Throttle`):** تخضع مسارات الدخول واستعادة كلمة المرور وتغييرها لتحديد معدل الطلبات؛ كما يؤدي تغيير كلمة المرور إلى التحقق من الحالية وإلغاء كافة الجلسات والرموز السابقة عدا الجلسة الحالية مع تدوين الحدث في `audit_logs`.
4. **ترويسات الأمان (`SecurityHeadersMiddleware`) ووضع الصيانة (`CheckMaintenanceMode`):** يعمل `SecurityHeadersMiddleware` كوسيط عام يغلّف كل استجابة صادرة بترويسات `X-Frame-Options: DENY` و`X-Content-Type-Options: nosniff` و`Referrer-Policy` (مع تفعيل `HSTS` في الإنتاج عبر `HTTPS`)، فيما يعمل `CheckMaintenanceMode` بعد `auth:sanctum` و`session.timeout` ليفرض رمز `503` على غير دور `admin` أثناء الصيانة المجدولة.

ويلخّص الشكل (4-4) مسار التحقق الأمني المتسلسل لكل طلب محمي من تسجيل الدخول وحتى تطبيق العزل المؤسسي والجغرافي:

![مخطط تدفق المصادقة وإدارة الجلسات والعزل المؤسسي](../diagrams_ch4_v2/CH4-04_auth_rbac_isolation_flow.png)

**شكل 4-4: مخطط تدفق المصادقة وإدارة الجلسات والعزل المؤسسي (`Auth, RBAC & Isolation`)**

### 4.5.2 مصفوفة الأدوار والصلاحيات وحوكمة سجل التدقيق (`RBAC Matrix & Audit Governance`)

**جدول 4-4: مصفوفة الصلاحيات الوظيفية المعتمدة عبر الأدوار الخمسة (`5` أدوار و`19` صلاحية)**

| الصلاحية (`permission_code`) | `admin` | `school_evaluator` | `school_principal` | `ministry_supervisor` | `ministry_standards_manager` |
|---|---|---|---|---|---|
| `users.manage` | ✓ |  |  |  |  |
| `schools.manage` | ✓ |  |  |  |  |
| `standards.view` |  | ✓ | ✓ | ✓ | ✓ |
| `standards.manage` |  |  |  |  | ✓ |
| `evaluations.create` |  | ✓ |  |  |  |
| `evaluations.view` |  | ✓ | ✓ | ✓ |  |
| `evaluations.edit` |  | ✓ |  |  |  |
| `evaluations.submit` |  | ✓ |  |  |  |
| `evidence.manage` |  | ✓ |  |  |  |
| `reports.generate` |  | ✓ |  |  |  |
| `reports.view` |  | ✓ | ✓ | ✓ |  |
| `plans.manage` |  | ✓ |  |  |  |
| `plans.view` |  | ✓ | ✓ |  |  |
| `reviews.write` |  |  | ✓ |  |  |
| `ai.use` |  | ✓ |  |  |  |
| `cycles.launch` |  |  |  | ✓ |  |
| `supervision.review` |  |  |  | ✓ |  |
| `completion.request` |  |  |  | ✓ |  |
| `analytics.view` |  |  |  | ✓ |  |

> [!IMPORTANT]
> - **فصل السلطات (`Separation of Duties`):** يقتصر دور `admin` على الإدارة التقنية والهيكلية (`users.manage`, `schools.manage`) دون أي صلاحية للتقييم أو المعايير، وينحصر `ministry_standards_manager` في `standards.view` و`standards.manage`، بينما يعمل `school_principal` بوضع القراءة والمراجعة الداخلية فقط (`reviews.write`).
> - **حوكمة سجل التدقيق (`audit_logs`):** صُمم السجل بنمط الإضافة فقط (`Append-Only Immutable`) لتحقيق `NFR-INT-02` دون أي نقاط نهاية للتعديل أو الحذف، مع قصر استعراضه على مسؤول النظام والمشرف الوزاري حصراً وحجبه بـ `403` عن المستخدمين المدرسيين.

---

## 4.6 التصميم الفيزيائي لقاعدة البيانات وقاموس البيانات (`Physical Database Design & Data Dictionary`)

### 4.6.1 التحويل من النموذج المنطقي إلى الفيزيائي (`Logical-to-Physical Mapping`)
يُبنى التصميم الفيزيائي لقاعدة البيانات على محرك **`MySQL 8.4.3 (InnoDB)`** بترميز **`utf8mb4_unicode_ci`**، ويضم **`57` جدولاً فعلياً**: **`49` جدولاً تصميمياً** (`433` حقلاً و`91` قيد مفتاح أجنبي — تشمل `48` جدولاً نطاقياً إلى جانب جدول الجلسات المخصّص `sessions`) موزعةً بتطابق `1:1` على النطاقات الستة (`ERD-01` إلى `ERD-06`)، إضافةً إلى **`8` جداول تشغيلية وإدارية لإطار Laravel** (`personal_access_tokens`, `password_reset_tokens`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, و`migrations`)، بعد استبعاد الجدولين المُلغيين تاريخياً (`evidences` و`evidence_versions`) لصالح معمارية الشواهد ثلاثية المستويات، كما يوضّح الشكل (4-5):

![المخطط الفيزيائي لقاعدة البيانات وتوزيع الجداول النشطة](../diagrams_ch4_v2/CH4-05_physical_database_schema.png)

**شكل 4-5: النظرة العامة للمخطط الفيزيائي لقاعدة البيانات (`57` جدولاً نشطاً)**

ولضمان كفاءة الاستعلام وسلامة البيانات عند التحويل من المخططات المنطقية في الفصل الثالث إلى الجداول الفيزيائية في `MySQL 8.4.3`، اعتُمدت القواعد الفيزيائية المبيّنة في الجدول التالي:

**جدول 4-5: قواعد التحويل الفيزيائي واستراتيجية الفهرسة والقيود التكاملية**

| البعد الفيزيائي | الآلية التصميمية المعتمدة | المواضع الفيزيائية والغاية الهندسية |
|---|---|---|
| **تسريع العزل المؤسسي (`Explicit Denormalization`)** | إضافة العمود `school_id` صراحةً في الجداول التشغيلية متكررة الاستعلام | الجداول: `document_versions`, `evidence_links`, `audit_logs`, `ai_evidence_inspections`؛ لتفادي الانضمام الثلاثي المتكرر (`JOIN`) وضمان عزل المدرسة في فهرس مباشر |
| **استراتيجية الفهارس المركبة (`Composite Indexes`)** | إنشاء فهارس مركبة مطابقة لأنماط القراءة الحرجة في اللوحات والربط | `document_versions(school_id, is_current)`، `evidence_links(evaluation_id, indicator_id, status)` و`(document_version_id, status)`، `ai_evidence_inspections(document_version_id, indicator_id)` و`(school_id, compliance_status)`، و`audit_logs(target_type, target_id)` |
| **سياسات التكامل والحذف (`FK Referential Actions`)** | تخصيص سلوك الحذف بحسب حساسية الأثر التاريخي لكل علاقة | `ON DELETE RESTRICT` على `school_documents ➔ document_versions ➔ evidence_links` لحماية الشواهد من الفقدان؛ `ON DELETE SET NULL` للروابط الاختيارية (`supervisor_notes.submission_id`, `evidence_links.action_id`, `audit_logs.user_id`)؛ و`ON DELETE CASCADE` لإحصاءات ومرافق المدرسة |
| **القيود المركبة وقواعد الفحص (`Composite FK & CHECK`)** | فرض اتساق البيانات صفّياً في طبقة التخزين الفيزيائي | `COMPOSITE FK (plan_id, area_id)` بين `improvement_actions` و`plan_improvement_areas`؛ قيود `UNIQUE(cycle_id, school_id)` و`UNIQUE(report_id, attempt_no)` و`UNIQUE(evaluation_id, indicator_id, document_version_id)`؛ وقيود `CHECK` في `improvement_areas` و`completion_request_items` و`evaluation_submissions` |
| **الربط متعدد الأشكال (`Polymorphic Targets`)** | توظيف الثنائية المفهرسة `(target_type, target_id)` أو `(related_entity_type, related_entity_id)` | الجداول: `attachments`، `notifications`، و`audit_logs` لربط المرفقات والإشعارات والتدقيق بعدة أنواع من الكيانات دون تضخيم مفاتيح أجنبية متناثرة |
| **تنويع المفاتيح الأساسية وضبط الحالات** | مفاتيح `INT UNSIGNED AUTO_INCREMENT` بأسماء دلالية (`<entity>_id`) أو `id` للجداول التحديثية، وحفظ الحالات بنصوص `VARCHAR` | استيعاب حالات الكيانات (`Draft`, `Submitted`, `UnderReview`, `NeedsCompletion`, `Completed`, وغيرها) بمرونة في طبقة النماذج دون قيود `MySQL ENUM` الصلبة |

### 4.6.2 بنية البيانات المرجعية والإطار المعياري والمخططات الفيزيائية التفصيلية (`Reference Data & Physical ERDs`)
تُنمذج البيانات المرجعية في النظام بوصفها بنيةً هرميةً ثابتةً على مستوى الإصدار المعياري (`standard_versions`) بحيث لا يؤثر فتح إصدار جديد أو تعديل الأوزان على أي دورات أو تقييمات سابقة:
- **البنية الهرمية للإطار المعياري (`ERD-02`):** ينقسم الإصدار الرسمي النشط إلى **`7` معايير رئيسية** بأوزان نسبية مجموعها **`100%`** (`15%، 20%، 15%، 20%، 15%، 5%، 10%`)، وتتفرع إلى **`14` معياراً فرعياً** تضم **`109` مؤشرات قياس**، ولكل مؤشر **`4` مستويات تقدير** (`0` إلى `3`) بمجموع **`436` واصفة أداء رسمية**، و**`278` متطلب شاهد مرجعي**، مرتبطةً بـ **`6` أدوات تحقق** عبر **`168` أسلوب تحقق مخصص**.
- **البنية الإدارية والحوكمية (`ERD-01`):** تضم التقسيم الإداري للمحافظات الـ **`22`** ومديرياتها التعليمية المرتبطة بالمدارس والمستخدمين (`13` مديرية أساسية في التهيئة الأولية)، إلى جانب هيكل الصلاحيات المكون من **`5` أدوار** و**`19` صلاحية ذرية** و**`27` ربطاً** في `role_permissions`.

ولتسهيل استعراض التفاصيل الكاملة للأعمدة والعلاقات داخل المجموعات الفرعية دون ازدحام، يوضح الجدول التالي خريطة الإحالات إلى مخططات الكيانات والعلاقات الفيزيائية الستة (`Physical ERDs`):

**جدول 4-6: إحالات المخططات الفيزيائية التفصيلية للكيانات والعلاقات (`ERD-01` إلى `ERD-06`)**

| رمز المخطط | النطاق الفيزيائي المغطى | عدد الجداول الأساسية | المصدر الفيزيائي المعتمد |
|---|---|---|---|
| `ERD-01` | الهوية والجهات الإدارية والمدارس والصلاحيات | `13` جدولاً | `ERD-01.mmd` (ضمن ملف Draw.io الموحد لمخططات ERD — النسخة 6) |
| `ERD-02` | الإطار المرجعي والإصدارات والواصفات وأدوات التحقق | `9` جداول | `ERD-02.mmd` (ضمن ملف Draw.io الموحد لمخططات ERD — النسخة 6) |
| `ERD-03` | دورات التقييم والنتائج والشواهد ثلاثية المستويات | `10` جداول *(+ 7 مرجعية)* | `ERD-03.mmd` (ضمن ملف Draw.io الموحد لمخططات ERD — النسخة 6) |
| `ERD-04` | مجالات وخطط التحسين وإجراءاتها | `4` جداول *(+ 6 مرجعية)* | `ERD-04.mmd` (ضمن ملف Draw.io الموحد لمخططات ERD — النسخة 6) |
| `ERD-05` | المخرجات والتقارير والاستكمال والملاحظات والتدقيق | `10` جداول *(+ 7 مرجعية)* | `ERD-05.mmd` (ضمن ملف Draw.io الموحد لمخططات ERD — النسخة 6) |
| `ERD-06` | المكوّن المساعد بالذكاء الاصطناعي وفحص الشواهد | `3` جداول *(+ 6 مرجعية)* | `ERD-06.mmd` (ضمن ملف Draw.io الموحد لمخططات ERD — النسخة 6) |

### 4.6.3 الفهرس العام للـ `49` جدولاً وتفصيل الجداول المحورية الـ `18` (`Schema Index & Core Tables`)

> [!NOTE]
> **قاعدة الطوابع الزمنية الموحّدة (`Timestamp Standardization`):** تلتزم معظم الجداول النطاقية بتضمين حقلي التتبع الزمني `created_at` (تاريخ ووقت الإنشاء) و`updated_at` (تاريخ ووقت آخر تعديل) بصيغة `TIMESTAMP` أو `DATETIME (UTC)`. ومنعاً للتكرار الرتيب في متن هذا الفصل، استُبعدت هاتان الخانتان القياسيتان من جداول المواصفات المحورية الثمانية عشر أدناه (باستثناء الطوابع ذات الدلالة الرقابية الخاصة مثل `audit_logs.created_at` بوصفه جدول إضافة فقط؛ كما يضم `evaluation_submissions` حقل `updated_at` فقط دون `created_at`، ولا يضم `schools` أو `roles` طوابع زمنية)، بينما تُوثَّق **جميع الجداول الـ `49` بحقولها الـ `433` كاملةً** في **[الملحق (ب): قاموس البيانات الفيزيائي الكامل](03b_appendix_b_data_dictionary.md)**.

**جدول 4-7: الفهرس العام للجداول التصميمية الـ 49 (48 نطاقياً + sessions المخصّص؛ إضافةً إلى 8 جداول لإطار Laravel = 57 جدولاً فعلياً)**

| # | الجدول الفيزيائي | الحزمة | عدد الحقول | المفتاح الأساسي (PK) | أبرز القيود والفهارس |
|---|---|---|---|---|---|
| 1 | `governorates` | ERD-01 | 6 | `governorate_id` | UK: (name_ar), (code) |
| 2 | `directorates` | ERD-01 | 8 | `directorate_id` | 1 FK; UK: (governorate_id, name_ar) |
| 3 | `schools` | ERD-01 | 18 | `school_id` | 2 FK; UK: (identification_data) |
| 4 | `school_staff_metrics` | ERD-01 | 11 | `id` | 1 FK; UK: (school_id, academic_year) |
| 5 | `school_enrollment_metrics` | ERD-01 | 12 | `id` | 1 FK; UK: (school_id, academic_year, education_level, grade_level) |
| 6 | `school_facilities` | ERD-01 | 10 | `facility_id` | 1 FK |
| 7 | `ministries` | ERD-01 | 3 | `ministry_id` | لا يوجد |
| 8 | `users` | ERD-01 | 14 | `user_id` | 3 FK; UK: (username) |
| 9 | `roles` | ERD-01 | 3 | `role_id` | UK: (role_name) |
| 10 | `permissions` | ERD-01 | 4 | `permission_id` | UK: (permission_code) |
| 11 | `user_roles` | ERD-01 | 5 | `role_id, user_id` | 2 FK |
| 12 | `role_permissions` | ERD-01 | 3 | `permission_id, role_id` | 2 FK |
| 13 | `sessions` | ERD-01 | 8 | `session_id` | 1 FK; UK: (session_token) |
| 14 | `standard_versions` | ERD-02 | 9 | `version_id` | UK: (version_no) |
| 15 | `standards` | ERD-02 | 8 | `standard_id` | 1 FK |
| 16 | `sub_standards` | ERD-02 | 8 | `sub_standard_id` | 1 FK |
| 17 | `indicators` | ERD-02 | 9 | `indicator_id` | 1 FK |
| 18 | `score_levels` | ERD-02 | 6 | `score_level_id` | 1 FK |
| 19 | `indicator_score_descriptors` | ERD-02 | 8 | `descriptor_id` | 3 FK |
| 20 | `indicator_evidence_requirements` | ERD-02 | 7 | `requirement_id` | 2 FK |
| 21 | `verification_tools` | ERD-02 | 7 | `tool_id` | لا يوجد |
| 22 | `indicator_verification_methods` | ERD-02 | 6 | `id` | 2 FK |
| 23 | `evaluation_cycles` | ERD-03 | 11 | `cycle_id` | 1 FK |
| 24 | `cycle_participations` | ERD-03 | 4 | `cycle_id, school_id` | 2 FK |
| 25 | `evaluations` | ERD-03 | 8 | `evaluation_id` | 3 FK; UK: (cycle_id, school_id) |
| 26 | `evaluation_results` | ERD-03 | 13 | `result_id` | 5 FK |
| 27 | `evaluation_result_verification_methods` | ERD-03 | 3 | `id` | 2 FK |
| 28 | `notes` | ERD-03 | 6 | `note_id` | 2 FK |
| 29 | `school_documents` | ERD-03 | 8 | `id` | 2 FK |
| 30 | `document_versions` | ERD-03 | 12 | `id` | 2 FK; UK: (school_document_id, version_no) |
| 31 | `evidence_links` | ERD-03 | 12 | `id` | 6 FK; UK: (evaluation_id, indicator_id, document_version_id) |
| 32 | `attachments` | ERD-03 | 9 | `attachment_id` | لا يوجد |
| 33 | `improvement_areas` | ERD-04 | 10 | `area_id` | 2 FK; CHECK |
| 34 | `improvement_plans` | ERD-04 | 15 | `plan_id` | 4 FK |
| 35 | `plan_improvement_areas` | ERD-04 | 3 | `area_id, plan_id` | 2 FK |
| 36 | `improvement_actions` | ERD-04 | 15 | `action_id` | 1 FK |
| 37 | `reports` | ERD-05 | 5 | `report_id` | 1 FK |
| 38 | `evaluation_submissions` | ERD-05 | 9 | `submission_id` | 2 FK; UK: (report_id, attempt_no); CHECK |
| 39 | `internal_review_notes` | ERD-05 | 6 | `note_id` | 2 FK |
| 40 | `plan_review_notes` | ERD-05 | 7 | `note_id` | 2 FK |
| 41 | `supervisor_notes` | ERD-05 | 12 | `note_id` | 5 FK |
| 42 | `supervision_deficiency_notes` | ERD-05 | 12 | `id` | 4 FK; UK: (evaluation_id, indicator_id) |
| 43 | `completion_requests` | ERD-05 | 11 | `request_id` | 2 FK |
| 44 | `completion_request_items` | ERD-05 | 10 | `request_item_id` | 3 FK; CHECK |
| 45 | `notifications` | ERD-05 | 10 | `notification_id` | 1 FK |
| 46 | `audit_logs` | ERD-05 | 12 | `log_id` | 2 FK |
| 47 | `ai_analysis` | ERD-06 | 10 | `analysis_id` | 2 FK |
| 48 | `ai_recommendations` | ERD-06 | 11 | `recommendation_id` | 2 FK |
| 49 | `ai_evidence_inspections` | ERD-06 | 16 | `inspection_id` | 4 FK |

#### المواصفات الفيزيائية للجداول المحورية الـ `18` في متن الفصل

تعرض الجداول (4-8) إلى (4-25) أدناه المواصفات الفيزيائية للحقول الأساسية في الجداول المحورية الثمانية عشر عبر النطاقات الستة (مع توثيق الجداول الـ `49` كاملةً في الملحق ب):

**جدول 4-8: المواصفة الفيزيائية للجدول المحوري `users` (ERD-01 — يعرض 12 حقلاً، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 14 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `user_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمستخدم (PK) |
| `school_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `schools(school_id)` | معرّف المدرسة (شرطي - إذا كان نوع المستخدم school) |
| `ministry_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `ministries(ministry_id)` | معرّف الوزارة (شرطي - إذا كان نوع المستخدم ministry) |
| `username` | `VARCHAR(50)` | إلزامي (NOT NULL) | UNIQUE | اسم تسجيل الدخول - فريد |
| `password_hash` | `VARCHAR(255)` | إلزامي (NOT NULL) | لا يوجد | التجزئة الآمنة لكلمة المرور (لا تُخزن نصًا صريحًا) |
| `full_name` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | الاسم الكامل للمستخدم |
| `email` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | البريد الإلكتروني لاستعادة الحساب والإشعارات |
| `user_type` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | نوع المستخدم (school, ministry, system) |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة الحساب (Active, Disabled) |
| `governorate` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | اسم المحافظة لنطاق عمل المشرف الوزاري الجغرافي |
| `directorate_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `directorates(directorate_id)` ON DELETE SET NULL | معرّف المديرية التعليمية لنطاق المستخدم الجغرافي (FK) |
| `preferred_theme` | `VARCHAR(20)` | اختياري (NULL) | لا يوجد | السمة اللونية المفضلة لواجهة المستخدم (emerald / royal / amber-brown) (افتراضي: `null`) |

- قيود التفرّد (UNIQUE): `(username)`

**جدول 4-9: المواصفة الفيزيائية للجدول المحوري `schools` (ERD-01)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `school_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمدرسة (PK) |
| `school_name` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | الاسم الرسمي للمدرسة |
| `educational_stage` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | المرحلة التعليمية (ابتدائي، متوسط، ثانوي...) |
| `identification_data` | `VARCHAR(100)` | اختياري (NULL) | UNIQUE | الرقم الإحصائي أو البيانات التعريفية |
| `educational_district` | `VARCHAR(100)` | إلزامي (NOT NULL) | لا يوجد | المديرية التعليمية التابعة لها |
| `governorate` | `VARCHAR(100)` | إلزامي (NOT NULL) | لا يوجد | المحافظة |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة المدرسة (Active, Inactive) كنص VARCHAR |
| `address` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | العنوان الجغرافي التفصيلي لمقر المدرسة |
| `phone` | `VARCHAR(50)` | اختياري (NULL) | لا يوجد | رقم هاتف المدرسة الرسمي للتواصل |
| `email` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | البريد الإلكتروني الرسمي للمدرسة |
| `educational_admin` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | الإدارة التعليمية التابعة لها المدرسة |
| `building_type` | `VARCHAR(50)` | اختياري (NULL) | لا يوجد | نوع المبنى المدرسي (حكومي، مستأجر، مشترك) |
| `shift_type` | `VARCHAR(50)` | اختياري (NULL) | لا يوجد | نظام الدوام المدرسي (صباحي، مسائي، فترتان) |
| `total_area` | `DECIMAL(10, 2)` | اختياري (NULL) | لا يوجد | المساحة الإجمالية لموقع المدرسة بالمتر المربع |
| `built_up_area` | `DECIMAL(10, 2)` | اختياري (NULL) | لا يوجد | المساحة المبنية الفعلية بالمتر المربع |
| `school_type` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | نوع المدرسة (government حكومية أو private أهلية) (افتراضي: `'government'`) |
| `governorate_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `governorates(governorate_id)` ON DELETE SET NULL | مرجع المحافظة في جدول governorates (FK) |
| `directorate_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `directorates(directorate_id)` ON DELETE SET NULL | مرجع المديرية التعليمية في جدول directorates (FK) |

- قيود التفرّد (UNIQUE): `(identification_data)`

**جدول 4-10: المواصفة الفيزيائية للجدول المحوري `roles` (ERD-01)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `role_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للدور (PK) |
| `role_name` | `VARCHAR(50)` | إلزامي (NOT NULL) | UNIQUE | اسم الدور الوظيفي - فريد |
| `description` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | وصف الدور واختصاصه |

- قيود التفرّد (UNIQUE): `(role_name)`

**جدول 4-11: المواصفة الفيزيائية للجدول المحوري `sessions` (ERD-01 — يعرض 6 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `session_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للجلسة (PK) |
| `user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | صاحب الجلسة (FK) |
| `session_token` | `VARCHAR(255)` | إلزامي (NOT NULL) | UNIQUE | رمز الجلسة أو بصمة التجزئة - فريد |
| `started_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | وقت بداية الجلسة |
| `ended_at` | `DATETIME` | اختياري (NULL) | لا يوجد | وقت نهاية الجلسة (فارغ ما دامت الجلسة جارية) |
| `active` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | هل الجلسة نشطة حاليًا |

- قيود التفرّد (UNIQUE): `(session_token)`

**جدول 4-12: المواصفة الفيزيائية للجدول المحوري `standard_versions` (ERD-02 — يعرض 7 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 9 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `version_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للإصدار (PK) |
| `version_no` | `VARCHAR(20)` | إلزامي (NOT NULL) | UNIQUE | رقم الإصدار المعياري الرسمي (فريد) |
| `issue_date` | `DATE` | إلزامي (NOT NULL) | لا يوجد | تاريخ إصدار الوثيقة الرسمية |
| `source_organization` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | الجهة المصدرة الرسمية |
| `source_number` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | رقم وثيقة الإقرار أو القرار |
| `source_description` | `TEXT` | اختياري (NULL) | لا يوجد | وصف المصدر وتوثيقه |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة الإصدار (Draft, Active, Retired) |

- قيود التفرّد (UNIQUE): `(version_no)`

**جدول 4-13: المواصفة الفيزيائية للجدول المحوري `indicators` (ERD-02 — يعرض 7 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 9 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `indicator_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمؤشر (PK) |
| `sub_standard_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `sub_standards(sub_standard_id)` | المعيار الفرعي الحاوي (FK) |
| `code` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | رمز المؤشر |
| `name` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | نص المؤشر الرسمي |
| `description` | `TEXT` | اختياري (NULL) | لا يوجد | شرح وتوجيهات المؤشر |
| `weight` | `DECIMAL(5, 2)` | اختياري (NULL) | لا يوجد | وزن المؤشر النسبي |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة المؤشر (Active, Inactive) |

**جدول 4-14: المواصفة الفيزيائية للجدول المحوري `evaluations` (ERD-03 — يعرض 6 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `evaluation_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لملف التقييم (PK) |
| `cycle_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluation_cycles(cycle_id)` | الدورة التقييمية التابع لها (FK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` | المدرسة صاحبة التقييم (FK) |
| `created_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم منشئ ملف التقييم (FK) |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة ملف التقييم (InProgress, Completed) |
| `school_context_snapshot` | `JSON` | اختياري (NULL) | لا يوجد | لقطة مرجعية لبيانات المدرسة وكادرها وطلبتها ومرافقها وقت التقييم (JSON) |

- قيود التفرّد (UNIQUE): `(cycle_id, school_id)`

**جدول 4-15: المواصفة الفيزيائية للجدول المحوري `evaluation_results` (ERD-03 — يعرض 11 حقلاً، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 13 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `result_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لنتيجة التقييم (PK) |
| `evaluation_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluations(evaluation_id)` | ملف التقييم التابع له (FK) |
| `indicator_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `indicators(indicator_id)` | المؤشر المُقيَّم (FK) |
| `score_descriptor_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `indicator_score_descriptors(descriptor_id)` | وصف التقدير المختار (FK) |
| `standard_version_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `standard_versions(version_id)` | الإصدار المعياري المرجعي (FK) |
| `evaluator_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم المقيم الذي سجل التقدير (FK) |
| `score` | `INT` | اختياري (NULL) | لا يوجد | قيمة التقدير الرقمية الرسمية (0, 1, 2, 3) |
| `textual_result` | `TEXT` | اختياري (NULL) | لا يوجد | التعليل والتحليل النصي للنتيجة |
| `completion_status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة اكتمال إدخال النتيجة (Pending, Completed) |
| `is_excluded` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | مؤشر استبعاد نتيجة المؤشر مؤقتاً من التوصيات أو الحساب (افتراضي: `false`) |
| `excluded_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ ووقت استبعاد النتيجة عن المبادرات |

**جدول 4-16: المواصفة الفيزيائية للجدول المحوري `document_versions` (ERD-03 — يعرض 10 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 12 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لنسخة المستند (PK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` | المدرسة (عزل مؤسسي صريح) |
| `school_document_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `school_documents(id)` ON DELETE RESTRICT | المستند الأب التابعة له هذه النسخة |
| `version_no` | `INT` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `1` — رقم النسخة المتسلسل |
| `is_current` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `true` — هل هي النسخة الحالية الفعالة للمستند |
| `file_name` | `VARCHAR(255)` | إلزامي (NOT NULL) | لا يوجد | الاسم الأصلي للملف |
| `storage_uri` | `VARCHAR(500)` | إلزامي (NOT NULL) | لا يوجد | مسار التخزين الفيزيائي الآمن |
| `file_size` | `BIGINT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | حجم الملف بالبايت |
| `mime_type` | `VARCHAR(100)` | إلزامي (NOT NULL) | لا يوجد | نوع MIME للملف |
| `notes` | `TEXT` | اختياري (NULL) | لا يوجد | ملاحظات توضيحية مرفقة مع نسخة الوثيقة التاريخية |

- قيود التفرّد (UNIQUE): `(school_document_id, version_no)`

**جدول 4-17: المواصفة الفيزيائية للجدول المحوري `evidence_links` (ERD-03 — يعرض 10 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 12 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لرابط الشاهد (PK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` | المدرسة (عزل مؤسسي صريح) |
| `evaluation_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluations(evaluation_id)` | ملف التقييم المعني |
| `evaluation_result_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `evaluation_results(result_id)` | نتيجة التقييم المرتبطة (إن وجدت) |
| `indicator_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `indicators(indicator_id)` | المؤشر المستهدف |
| `document_version_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `document_versions(id)` ON DELETE RESTRICT | نسخة المستند المستخدمة كشاهد |
| `justification` | `TEXT` | اختياري (NULL) | لا يوجد | مبررات وأوجه دلالة المستند على المؤشر |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `'draft'` — حالة الرابط: draft أو completed فقط |
| `action_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `improvement_actions(action_id)` ON DELETE SET NULL | ربط اختياري بإجراء تحسيني تنفيذي في خطة التحسين (FK) |
| `covered_requirements` | `JSON` | اختياري (NULL) | لا يوجد | قائمة معرفات متطلبات الشاهد المرجعية التي يغطيها هذا الرابط (JSON) |

- قيود التفرّد (UNIQUE): `(evaluation_id, indicator_id, document_version_id)`

**جدول 4-18: المواصفة الفيزيائية للجدول المحوري `improvement_plans` (ERD-04 — يعرض 13 حقلاً، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 15 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `plan_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للخطة (PK) |
| `cycle_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluation_cycles(cycle_id)` | دورة التقييم المرتبطة بها الخطة (FK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` | المدرسة صاحبة الخطة (FK) |
| `created_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم منشئ الخطة (FK) |
| `title` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | عنوان الخطة |
| `start_date` | `DATE` | إلزامي (NOT NULL) | لا يوجد | تاريخ بداية تنفيذ الخطة |
| `end_date` | `DATE` | إلزامي (NOT NULL) | لا يوجد | تاريخ نهاية تنفيذ الخطة |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة الخطة (Draft, Active, Completed, Cancelled) |
| `progress_description` | `TEXT` | اختياري (NULL) | لا يوجد | التصنيف الوصفي الإجمالي لتقدم الخطة والمحتسب تلقائياً من نسب إنجاز الإجراءات المساعدة (`0–100%` بمضاعفات `5`) وفق النموذج الهجين في `FR-SCH-24` |
| `plan_type` | `VARCHAR(40)` | اختياري (NULL) | لا يوجد | نوع خطة التحسين (QualityImprovement) (افتراضي: `'QualityImprovement'`) |
| `version_number` | `TINYINT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | رقم الإصدار المتسلسل لخطة التحسين (افتراضي: `1`) |
| `parent_plan_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `improvement_plans(plan_id)` ON DELETE SET NULL | مرجع الإصدار السابق من الخطة عند الاستنساخ التطويري (FK ذاتي) |
| `version_tag` | `VARCHAR(60)` | اختياري (NULL) | لا يوجد | الوسم التعريفي لإصدار خطة التحسين |

**جدول 4-19: المواصفة الفيزيائية للجدول المحوري `improvement_actions` (ERD-04 — يعرض 13 حقلاً، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 15 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `action_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للإجراء (PK) |
| `plan_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | COMPOSITE FK (plan_id, area_id) -> `plan_improvement_areas(plan_id, area_id)` | معرّف الخطة الحاوية (جزء من القيد الأجنبي المركب) |
| `area_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | COMPOSITE FK (plan_id, area_id) -> `plan_improvement_areas(plan_id, area_id)` | معرّف المجال المستهدف (جزء من القيد الأجنبي المركب) |
| `title` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | عنوان الإجراء التنفيذي |
| `responsible_person_description` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | وصف الشخص أو الجهة المسؤولة عن التنفيذ |
| `start_date` | `DATE` | إلزامي (NOT NULL) | لا يوجد | تاريخ بداية تنفيذ الإجراء |
| `due_date` | `DATE` | إلزامي (NOT NULL) | لا يوجد | الموعد النهائي للإنجاز (أساس تذكير اقتراب المهلة) |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة الإجراء (Pending, InProgress, Done, Cancelled) |
| `progress_description` | `TEXT` | اختياري (NULL) | لا يوجد | وصف التقدم الفعلي في تنفيذ الإجراء |
| `completion_percentage` | `TINYINT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | نسبة الإنجاز الرقمية المساعدة للإجراء (0–100% بمضاعفات 5) (افتراضي: `0`) |
| `baseline_score` | `TINYINT UNSIGNED` | اختياري (NULL) | لا يوجد | الدرجة المسجلة للمؤشر لحظة إضافة الإجراء للخطة |
| `baseline_target_score` | `TINYINT UNSIGNED` | اختياري (NULL) | لا يوجد | الدرجة المستهدفة لحظة إضافة الإجراء للخطة |
| `baseline_gap` | `TINYINT UNSIGNED` | اختياري (NULL) | لا يوجد | الفجوة المحسوبة لحظة إضافة الإجراء للخطة |

**جدول 4-20: المواصفة الفيزيائية للجدول المحوري `evaluation_submissions` (ERD-05 — يعرض 8 حقول، ويُستكمل حقل `updated_at` في الملحق ب = 9 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `submission_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمحاولة (PK) |
| `report_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `reports(report_id)` | التقرير المرفوع (FK) |
| `submitted_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم المخول بالرفع (مقيّم المدرسة الحاصل على صلاحية `evaluations.submit`) (FK) |
| `attempt_no` | `INT` | إلزامي (NOT NULL) | لا يوجد | رقم المحاولة المتسلسل (يبدأ من 1 ويتصاعد مع كل إعادة إرسال) |
| `submitted_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ الإرسال الفعلي (فارغ طالما الحالة مسودة Draft) |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة المخرج (Draft, Submitted, UnderReview, NeedsCompletion, Completed) |
| `tracking_code` | `VARCHAR(64)` | اختياري (NULL) | لا يوجد | رمز التتبع الموحد لمحاولة الإرسال الرسمية (مفهرس) |
| `digital_hash` | `VARCHAR(64)` | اختياري (NULL) | لا يوجد | البصمة الرقمية للتحقق من سلامة المخرج المُرسَل (SHA-256) |

- قيود التفرّد (UNIQUE): `(report_id, attempt_no)` | قيود الفحص (CHECK): `chk_submission_submitted_at`: `(status = 'Draft' AND submitted_at IS NULL) OR (status <> 'Draft' AND submitted_at IS NOT NULL)`

**جدول 4-21: المواصفة الفيزيائية للجدول المحوري `completion_requests` (ERD-05 — يعرض 9 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 11 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `request_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لطلب الاستكمال (PK) |
| `submission_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluation_submissions(submission_id)` | محاولة الإرسال التي صدر عنها الطلب (FK) |
| `issued_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المشرف الوزاري مُصدر الطلب (FK) |
| `resolved_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ ووقت معالجة الطلب وإغلاقه (فارغ حتى الحل) |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة الطلب (Open, Resolved) |
| `completion_deadline` | `DATETIME` | اختياري (NULL) | لا يوجد | الموعد النهائي المحدد للمدرسة لاستيفاء متطلبات الاستكمال |
| `deadline_extended_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ ووقت آخر تمديد لمهلة الاستكمال |
| `deadline_extensions_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | عدد مرات تمديد المهلة الزمنية لطلب الاستكمال (افتراضي: `0`) |
| `notes` | `TEXT` | اختياري (NULL) | لا يوجد | ملاحظات وتوجيهات إجمالية مرفقة بطلب الاستكمال |

**جدول 4-22: المواصفة الفيزيائية للجدول المحوري `supervisor_notes` (ERD-05 — يعرض 10 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 12 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `note_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للملاحظة (PK) |
| `submission_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `evaluation_submissions(submission_id)` ON DELETE SET NULL | محاولة الإرسال الموثَّقة بالملاحظة (FK) |
| `author_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | كاتب الملاحظة (المشرف الوزاري) (FK) |
| `text` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | نص الملاحظة الإشرافية |
| `school_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `schools(school_id)` ON DELETE CASCADE | المدرسة المعنية بالملاحظة الإشرافية المباشرة وفق FR-SUP-16 (FK اختياري) |
| `cycle_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `evaluation_cycles(cycle_id)` ON DELETE CASCADE | الدورة التقييمية المرتبطة بالملاحظة الإشرافية (FK اختياري) |
| `completion_request_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `completion_requests(request_id)` ON DELETE SET NULL | طلب الاستكمال المرتبط بالملاحظة الإشرافية (FK اختياري) |
| `memo_type` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | تصنيف المذكرة الإشرافية (supervisor_memo أو متابعة ميدانية) (افتراضي: `'supervisor_memo'`) |
| `subject` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | موضوع أو عنوان المذكرة الإشرافية |
| `is_visible_to_school` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | تحديد إتاحة اطلاع المدرسة على الملاحظة الإشرافية (افتراضي: `true`) |

**جدول 4-23: المواصفة الفيزيائية للجدول المحوري `audit_logs` (ERD-05)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `log_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لسجل التدقيق غير القابل للتعديل (PK) |
| `user_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `users(user_id)` ON DELETE SET NULL | المستخدم منفّذ العملية المسجلة في التدقيق (FK اختياري) |
| `school_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `schools(school_id)` ON DELETE SET NULL | المدرسة التي جرت ضمن نطاقها العملية (FK اختياري) |
| `action` | `VARCHAR(60)` | إلزامي (NOT NULL) | لا يوجد | رمز الحدث أو العملية الحساسة المنفذة |
| `target_type` | `VARCHAR(60)` | اختياري (NULL) | لا يوجد | نوع الكيان المستهدف بالعملية (متعدد الأشكال) |
| `target_id` | `INT UNSIGNED` | اختياري (NULL) | لا يوجد | المعرف الرقمي للكيان المستهدف بالعملية |
| `old_values` | `JSON` | اختياري (NULL) | لا يوجد | لقطة القيم السابقة قبل تنفيذ التعديل (JSON) |
| `new_values` | `JSON` | اختياري (NULL) | لا يوجد | لقطة القيم الجديدة بعد تنفيذ العملية (JSON) |
| `ip_address` | `VARCHAR(45)` | اختياري (NULL) | لا يوجد | عنوان بروتوكول الإنترنت لمصدر الطلب |
| `user_agent` | `TEXT` | اختياري (NULL) | لا يوجد | معلومات متصفح ووكيل المستخدم المنفّذ للطلب |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت تسجيل الحدث التدقيقي (إضافة فقط) |
| `description_ar` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | الوصف النصي الواضح للحدث التدقيقي باللغة العربية |

**جدول 4-24: المواصفة الفيزيائية للجدول المحوري `ai_analysis` (ERD-06 — يعرض 8 حقول، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 10 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `analysis_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لعملية التحليل (PK) |
| `evaluation_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluations(evaluation_id)` | ملف التقييم المحلَّل (FK) |
| `requested_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم طالب التحليل (FK) |
| `analysis_date` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت تنفيذ عملية التحليل |
| `input_scope` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | نطاق المدخلات (results, results_and_notes) |
| `summary` | `TEXT` | اختياري (NULL) | لا يوجد | الملخص العام للتحليل |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة التحليل (Pending, Completed, Failed) |
| `ai_provider` | `VARCHAR(60)` | اختياري (NULL) | لا يوجد | اسم مزود الذكاء الاصطناعي أو المسار الاحتياطي المنفّذ للتحليل |

**جدول 4-25: المواصفة الفيزيائية للجدول المحوري `ai_evidence_inspections` (ERD-06 — يعرض 14 حقلاً، ويُستكمل حقلا `created_at`/`updated_at` في الملحق ب = 16 حقلاً)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `inspection_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لعملية فحص الشاهد الذكي (PK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` | المدرسة المالكة لنسخة الوثيقة المفحوصة (FK) |
| `document_version_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `document_versions(id)` | نسخة ملف .docx المفحوصة في المرحلة الأولى (FK) |
| `indicator_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `indicators(indicator_id)` | المؤشر المرجعي المستهدف بالفحص الاستشاري (FK اختياري) |
| `requested_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم طالب تنفيذ الفحص الذكي (FK) |
| `template_id` | `VARCHAR(30)` | اختياري (NULL) | لا يوجد | رمز القالب الرسمي الخاضع للفحص من القوالب الخمسة |
| `ai_provider` | `VARCHAR(60)` | إلزامي (NOT NULL) | لا يوجد | مزود الذكاء المستخدم أو المسار الاحتياطي الحتمي (افتراضي: `'deterministic-fallback'`) |
| `extracted_summary` | `TEXT` | اختياري (NULL) | لا يوجد | الملخص النصي المستخلص لمحتوى الشاهد بعد التعقيم |
| `compliance_status` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | حالة التطابق الاستشارية (compliant, partial, non_compliant, unreadable) |
| `compliance_score` | `TINYINT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | درجة التطابق الاستشارية المئوية (0 إلى 100) (افتراضي: `0`) |
| `matched_elements` | `JSON` | اختياري (NULL) | لا يوجد | قائمة العناصر المتحققة في محتوى القالب (JSON) |
| `missing_elements` | `JSON` | اختياري (NULL) | لا يوجد | قائمة العناصر الناقصة عن القالب الرسمي (JSON) |
| `raw_response_meta` | `JSON` | اختياري (NULL) | لا يوجد | البيانات الوصفية ونتائج الحارس للاستجابة (JSON) |
| `inspected_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إتمام الفحص الاستشاري للشاهد |

---

## 4.7 تصميم العمليات الحيوية وخط أنابيب الذكاء الاصطناعي (`Core Workflows & AI Pipeline`)

### 4.7.1 معمارية الشواهد ثلاثية المستويات ودورة حياتها (`Three-Tier Evidence Architecture`)
تُفصل بيانات الشاهد المدرسي إلى ثلاث طبقات لمنع ازدواجية رفع الملفات وحفظ الأثر التاريخي أثناء طلبات الاستكمال:
1. **المستند المؤسسي (`school_documents`):** وعاء توثيقي دائم ملكيته للمدرسة (`school_id`) يحفظ العنوان وتصنيف الوثيقة (`evidence`, `minutes`, `plan`, `record`, `report`, `board`, `image`, `other`) بصرف النظر عن الدورات التقييمية.
2. **النسخة الفيزيائية التاريخية (`document_versions`):** تحفظ كل ملف مرفوع برقم نسخة متسلسل متفرد (`UNIQUE(school_document_id, version_no)`) ومؤشر `is_current` بحيث تحمل نسخة واحدة فقط القيمة `true` داخل معاملة قاعدة بيانات (`DB::transaction`). وتُمنع أي نسخة مرتبطة بشاهد من الحذف عبر قيد `ON DELETE RESTRICT`.
3. **رابط الشاهد (`evidence_links`):** يربط نسخة المستند بالمؤشر وملف التقييم (`UNIQUE(evaluation_id, indicator_id, document_version_id)`) مع تسجيل مبررات الاستدلال وقائمة المتطلبات المغطاة (`covered_requirements`) ودعم الربط الاختياري بإجراء تحسيني (`action_id`).

### 4.7.2 دورة حياة التقييم الذاتي والاستكمال وسقف المحاولات الثلاث (`Evaluation Lifecycle & Resubmission`)
1. **الرصد والقفل (`BR-SCH-03`):** تدير خدمة `EvaluationLockChecker` صلاحية التعديل مركزياً؛ ففي حالة `InProgress` يُسمح برصد الدرجات (`0–3`)، وعند التسليم (`POST /evaluations/{id}/submit`) ينشئ النظام تقريراً في `reports` (`Draft`) ومحاولة أولى في `evaluation_submissions` (`attempt_no = 1`) ويُقفل التعديل العام.
2. **المراجعة الإشرافية وطلب الاستكمال:** يراجع المشرف الوزاري المخرج ليُصدر إما إغلاقاً مباشراً (`Completed` + `Final`)، أو يرصد نواقص (`supervision_deficiency_notes`) ويصدر طلب استكمال بمهلة محددة (`completion_deadline` قابلة للتمديد) وبنود تستهدف مؤشرات محددة إلزامياً (`chk_completion_item_indicator`).
3. **سقف المحاولات الـ `3`:** عند معالجة المدرسة للبنود وإعادة الإرسال (`POST /completion-requests/{id}/resubmit`)، يتحقق النظام من إغلاق جميع البنود، وسريان المهلة الزمنية، وعدم تجاوز سقف المحاولات الـ `3` المعتمد، ثم ينشئ محاولة جديدة بحالة `Submitted` وبرقم `attempt_no` متصاعد ورمز تتبع (`tracking_code`) وبصمة تحقق رقمية (`digital_hash`).

ويُجسّد الشكل (4-6) انتقالات الحالة الرسمية لمخرج التقييم الذاتي وآلية فتح البنود الجزئية للاستكمال ضمن سقف المحاولات الثلاث:

![مخطط آلة الحالة لدورة حياة مخرج التقييم وطلبات الاستكمال](../diagrams_ch4_v2/CH4-06_evaluation_lifecycle_state_machine.png)

**شكل 4-6: مخطط آلة الحالة لدورة حياة مخرج التقييم وطلبات الاستكمال (`State Machine`)**

### 4.7.3 معادلة احتساب الدرجة الموزونة (`BR-SCH-08`)
تُحتسب النتيجة الموزونة في `ReportsAnalyticsService` على مستوى المؤشرات المكتملة غير المستبعدة (`is_excluded = false`) داخل كل معيار رئيسي، ثم تُحوّل إلى نسبة مئوية من `3` وتُضرب بأوزان المعايير السبعة التي مجموعها `100%` (`15%، 20%، 15%، 20%، 15%، 5%، 10%`):

$$\text{StandardScore}_s = \left(\frac{\sum_{i \in s} \text{score}_i \times \text{weight}_i}{\sum_{i \in s} \text{weight}_i} \div 3\right) \times 100$$

$$\text{TotalWeightedScore} = \sum_{s=1}^{7} \text{StandardScore}_s \times \frac{\text{StandardWeight}_s}{100}$$

### 4.7.4 خط أنابيب الذكاء الاصطناعي الاستشاري ذو المرحلتين (`Two-Stage Advisory AI Pipeline`)
صُممت طبقة الذكاء الاصطناعي في مرحلتين متكاملتين تضمنان عدم تعديل أي تقدير رسمي (`BR-AI-01`) وإخضاع كل مخرج للمراجعة البشرية الإلزامية مع إتاحة واجهة معمارية قابلة للتفعيل لتنقية البيانات (`PiiSanitizer` ضمن `BR-AI-02`)، كما يوضّح الشكل (4-7) المرحلة الأولى:

![خط أنابيب الذكاء الاصطناعي — المرحلة الأولى: فحص شواهد .docx](../diagrams_ch4_v2/CH4-07_ai_two_stage_pipeline.png)

**شكل 4-7: خط أنابيب الذكاء الاصطناعي — المرحلة الأولى: فحص شواهد `.docx`**

وتستكمل المرحلة الثانية في الشكل (4-8) تحليل الفجوات واقتراح مبادرات التحسين تحت حوكمة المراجعة البشرية الإلزامية:

![خط أنابيب الذكاء الاصطناعي — المرحلة الثانية: تحليل الفجوات والمراجعة البشرية](../diagrams_ch4_v2/CH4-08_ai_stage2_gap_analysis.png)

**شكل 4-8: خط أنابيب الذكاء الاصطناعي — المرحلة الثانية: تحليل الفجوات والمراجعة البشرية**

- **المرحلة الأولى — الفحص الذكي للشواهد (`EvidenceAiInspectorService`):**
  1. **التحقق من النطاق والصيغة (`EvidenceTemplateResolver` و`AiTextExtractor`):** تقبل هذه النسخة حصرياً ملفات Word (`.docx`) المستخلصة عبر `ZipArchive` من `word/document.xml` (بحد أقصى `24,000` حرف) والنصوص البسيطة (`txt/md/csv`) ضمن القوالب الخمسة المحددة (`STD-01-1/2-1-1`, `STD-02-2/3-1-2`, `STD-07-2/1-2-7`, `STD-05-3/4-2-5`, `STD-06-1/1-6`)، وترفض ملفات `PDF` والصور برمز `422`.
  2. **تنظيف القوالب وحارس الفراغ (`TemplateBoilerplateCleaner`):** يفصل الترويسات والإرشادات وصفوف `[مثال]` والتذييل الآلي، وإذا قل المحتوى الميداني عن `35` حرفاً (`MIN_MEANINGFUL_CHARS`) يحفظ فوراً نتيجة `non_compliant` بدرجة `5` دون استدعاء سحابي.
  3. **واجهة تنقية الهوية المعمارية (`PiiSanitizer`):** مُصمّمة كعقد خدمة مستقل (`sanitize($text, $school, $knownNames)`) جاهز لتجريد المعرفات الشخصية والمؤسسية قبل الاتصال السحابي؛ وتعمل في النسخة التشغيلية الحالية (`v1.0.0`) بوضع التمرير المباشر (`return trim($text);`) لمنع تشويه السياق التربوي وجداول القوالب العربية أثناء التقييم الميداني.
  4. **البوابة الثنائية والمسار الاحتياطي (`AiGatewayService`):** تتصل بمزود السحابة النشط (`Gemini AI Studio` — مع تحويل تلقائي لنقطة `Vertex AI Express` عند مفاتيح `AQ.` — أو `OpenAI-Compatible` اختيارياً) أو تنتقل تلقائياً إلى `deterministic-fallback` داخل الخادم، وتحفظ النتيجة في `ai_evidence_inspections` دون التأثير على `evaluation_results`.
- **المرحلة الثانية — التحليل النوعي واقتراح المبادرات (`GapAnalysisService`):**
  تدمج نتائج التقييم مع أحدث فحوصات المرحلة الأولى لكشف التباين عبر قواعد التدقيق الست (`case_1..case_6`) المعرّفة في `EvaluationAuditService` (مع استدعاء `case_6` من `GapAnalysisService` عند تقدير `>= 2` مقابل شاهد نتيجته `< 60%` بحالة `partial` أو `non_compliant`)، وتسترجع واصفات المستوى `3` لصياغة مبادرات تطويرية في `ai_analysis` و`ai_recommendations` بحالة `PendingReview` لإخضاعها للمراجعة البشرية الإلزامية (`Accepted`, `Modified`, `Ignored`).

---

## 4.8 تصميم واجهات المستخدم وهيكلة البوابات الخمس (`UI/UX Design`)

### 4.8.1 نظام التصميم الموحد ودعم السمات والوضعين الفاتح والداكن (`Design System & Themes`)
يستند تصميم الواجهة (`school-eval-web`) إلى دليل موحد (`UI_STANDARDS.md`) ورموز تصميم مركزية (`designTokens.ts`) تفرض الاتجاه `dir="rtl"` وخطوط `Tajawal / IBM Plex Sans Arabic` والمصفوفة اللونية الرباعية لمستويات التقييم (`#059669` للمستوى `3`، `#2563EB` للمستوى `2`، `#D97706` للمستوى `1`، `#DC2626` للمستوى `0`، و`#94A3B8` — نص `#64748B` — لغير المرصود)، مع تثبيت الاسمين المعتمدين («منصة ارتقاء» في القوائم والترويسات، و«منصة ارتقاء للتقييم الذاتي والتحسين المدرسي» في شاشة الدخول والتقارير الرسمية ووضع الصيانة).

كما يدعم `ThemeContext` محورين متكاملين للتخصيص البصري:
1. **الوضعان الفاتح والداكن (`Light / Dark Mode`):** التبديل الفوري عبر `ColorModeToggle` باستخدام السمة `data-theme="light | dark"` مع حفظ تفضيل المتصفح تلقائياً.
2. **السمات اللونية الثلاث المرتبطة بالأدوار (`Brand Themes`):** إتاحة ثلاث هويات بصرية عبر `data-brand-theme`: **الزمردي الحكومي** (`emerald`: `#0F5C4D`) افتراضياً لأدوار المدرسة عبر `getSmartDefaultTheme`، **الأزرق الملكي** (`royal`: `#163A6B`) افتراضياً للمشرف الوزاري، و**البني الترابي الدافئ** (`amber-brown`: `#6B4423`) افتراضياً لمسؤول المعايير؛ مع حفظ التفضيل الشخصي للمستخدم في العمود `users.preferred_theme` عبر `PATCH /api/v1/auth/theme`.

### 4.8.2 خريطة التوجيه وهيكلة البوابات الخمس وآلية `effectiveReadOnly`
تبدأ تجربة المستخدم من بوابة الدخول الموحّدة (`AppContent.tsx`) التي تتولى توجيه الحساب المصادق عليه وفق دوره وصلاحياته من `/api/v1/auth/me` إلى إحدى البوابات الخمس، مع حماية شاملة ضد أعطال التصيير (`PortalErrorBoundary`) وحارس وضع الصيانة (`MaintenancePage` عند `503`). وتجدر الإشارة إلى أن بوابة المدرسة (`EvaluatorLayout`) تخدم دورين عبر آلية التحقق الذكي `effectiveReadOnly = isLocked || isPrincipal || isArchiveMode`؛ إذ تمنح `school_evaluator` صلاحيات التحرير الكامل عند انفتاح الدورة، بينما تفتحها لـ `school_principal` في **وضع القراءة فقط + المراجعة الداخلية**، وتطبّق الوضع ذاته عند تصفح أرشيف الدورات السابقة، كما يوضّح الشكل (4-9) والجدول (4-26):

![هيكلة البوابات الخمس ونطاق الوصول المبني على الأدوار](../diagrams_ch4_v2/CH4-05_five_portals_architecture.png)

**شكل 4-9: هيكلة البوابات الخمس ومسارات التوجيه المحمية (`Five Portals Architecture`)**

**جدول 4-26: توصيف البوابات الخمس في واجهة النظام وأوضاع تشغيلها**

| # | البوابة | الدور الحاكم | التخطيط البرمجي | أبرز الشاشات ووضع التشغيل |
|---|---|---|---|---|
| 1 | **بوابة مسؤول النظام** | `admin` | `AdminLayout` | لوحة المؤشرات الحية، إدارة المستخدمين والأدوار، دليل المدارس والمديريات، الأمان وسجل التدقيق وعناوين `IP` المحظورة، والنسخ الاحتياطي وإعدادات الصيانة (`503`) |
| 2 | **بوابة مسؤول المعايير** | `ministry_standards_manager` | `StandardsLayout` | سجل إصدارات المعايير، بيئة عمل الإصدار (`7/14/109`)، توزيع الأوزان ومصفوفة الواصفات الـ `436` وأدوات التحقق الـ `6`، وسجل الفروقات والقفل والتصدير `PDF` |
| 3 | **بوابة مقيّم المدرسة** | `school_evaluator` | `EvaluatorLayout` *(تحرير كامل)* | لوحة التحكم، التقييم الذاتي ورصد الدرجات (`0–3`)، مستودع الشواهد ثلاثي المستويات، فحص `.docx` ومبادرات الذكاء الاصطناعي، خطط التحسين، المراجعة النهائية والإرسال، معالجة الاستكمال، مركز التقارير، المقارنة التاريخية، والتنبيهات |
| 4 | **بوابة مدير المدرسة** | `school_principal` | `EvaluatorLayout` *(`effectiveReadOnly = true`)* | لوحة المتابعة الإدارية، استعراض شجرة المعايير والنتائج وأرشيف الدورات، الاطلاع على مستودع الشواهد والتقارير بوضع قراءة فقط، وتدوين الملاحظات الداخلية وملاحظات مراجعة الخطة (`reviews.write`) |
| 5 | **بوابة المشرف الوزاري** | `ministry_supervisor` | `SupervisionLayout` | لوحة المتابعة الإشرافية، إطلاق وإغلاق الدورات، استلام ومراجعة المخرجات ورصد النواقص، إصدار طلبات الاستكمال وتمديد المهل، سجل إجراءات المتابعة والمذكرات (`FR-SUP-16`)، التقارير التحليلية المركزية، والمقارنة التاريخية |

### 4.8.3 التشريح البصري لتخطيط الشاشات الموحد والشاشات المحورية الست (`Unified Layout & Core Screens`)
تلتزم جميع البوابات بهيكل تخطيطي قياسي (`Unified RTL Page Layout`) عبر `26` ملف صفحة (`*Page.tsx`) في مجلد `school-eval-web/src/features/`، ويقسّم مساحة الشاشة إلى شريط علوي موحّد (`TopBar`)، وقائمة تنقل جانبية قابلة للطي (`Collapsible RTL Sidebar` مع حفظ الشاشة النشطة في `sessionStorage` ومحوّل أرشيف الدورات)، ومنطقة عمل رئيسة تضم أربع طبقات وظيفية متدرجة، كما يبيّن الشكل (4-10):

![التشريح البصري لتخطيط الشاشات الموحد عبر البوابات الخمس](../diagrams_ch4_v2/CH4-06_ui_layout_wireframe.png)

**شكل 4-10: التشريح البصري لتخطيط الشاشات الموحد عبر البوابات الخمس**

**جدول 4-27: المواصفات التصميمية لأهم ست شاشات محورية في المنصة**

| # | الشاشة المحورية | البوابة المستفيدة | المكونات التفاعلية الرئيسة | الوظيفة التصميمية الحاكمة |
|---|---|---|---|---|
| 1 | **شاشة رصد التقييم وشجرة المعايير** (`UnifiedStandardsAssessmentPage`) | مقيّم المدرسة ومدير المدرسة *(قراءة)* | شجرة هرمية قابلة للطي (`7/14/109`)، بطاقات التقدير الرباعية (`0–3`)، عارض الواصفات الـ `4`، ونموذج الملاحظات | رصد مباشر للدرجة مع اشتقاق الواصفة آلياً وإظهار حالة قفل التعديل (`BR-SCH-03`) لحظياً |
| 2 | **شاشة مستودع الشواهد والفحص الذكي** (`EvidencesRepository`) | مقيّم المدرسة ومدير المدرسة *(أرشيف)* | جدولة الوثائق، قائمة النسخ التاريخية، نافذة تنزيل قوالب `.docx` الخمسة، وبطاقة فحص الذكاء الاصطناعي | إدارة دورة الشواهد الثلاثية ومنع الحذف المقيد وإظهار نتائج `AiEvidenceInspection` استشارياً |
| 3 | **شاشة خطط التحسين والإجراءات** (`ImprovementPlanPage`) | مقيّم المدرسة ومدير المدرسة *(مراجعة)* | مقترحات `target_score`، لوحة استبعاد/استعادة، تبني المجالات، شريط تقدم الإجراءات بمضاعفات `5%`، ونموذج `completion_percentage` | ترجمة الفجوات إلى إجراءات تنفيذية واحتساب الوصف الإجمالي للخطة آلياً (`FR-SCH-24`) |
| 4 | **شاشة المراجعة الإشرافية والاستكمال** (`ReviewSubmissionPage`) | المشرف الوزاري | شريط سياق المدرسة، تبويبات شجرة المعايير والشواهد والخطة، لوحة قرار المشرف، ونموذج رصد النواقص والمهلة | إصدار الإغلاق المباشر أو طلب استكمال محدد البنود والمهل وتدوين مذكرات المتابعة (`FR-SUP-16`) |
| 5 | **شاشة مركز التقارير والمقارنة التاريخية** (`ReportsHubPage` / `CentralReportsPage`) | المدرسة والمشرف | أزرار التصفية متعددة الاختيار، رسوم بيانية تفاعلية، جدول المقارنة التاريخي، وأزرار التصدير `PDF / Excel / ZIP` | عرض المؤشرات الموزونة (`BR-SCH-08`) وإصدار الشهادة الرقمية والتقارير المطبوعة |
| 6 | **لوحة إدارة النظام والأمان والتدقيق** (`AdminDashboard` / `SecurityAudit` / `BackupAndSettings`) | مسؤول النظام | بطاقات صحة النظام، مصفوفة التصفية لسجل التدقيق، جدول `blocked-ips`، ولوحة النسخ المشفر ووضع الصيانة | مراقبة العمليات الحساسة في `audit_logs` وإدارة النسخ الاحتياطية `.enc` وتفعيل `503` |

---

## 4.9 مصفوفة تتبع المتطلبات إلى عناصر التصميم (`Requirements Traceability Matrix`)

يربط الجدول (4-28) متطلبات النظام الوظيفية وقواعد العمل الرئيسة بمكونات الواجهة ونقاط النهاية والخدمات والجداول الفيزيائية المستهدفة:

**جدول 4-28: مصفوفة تتبع المتطلبات وقواعد العمل من التحليل إلى التصميم الفعلي**

| المعرف / القاعدة | مكون الواجهة (`Web Portal`) | نقطة النهاية (`API v1`) | الخدمة / السياسة (`Service / Policy`) | الجداول الفيزيائية المستهدفة |
|---|---|---|---|---|
| `FR-GEN-01..05` | `LoginPage`, `ProfileModal`, `ChangePasswordModal`, `UniversalNotificationsDrawer` | `/auth/login`, `/logout`, `/me`, `/password/change`, `/notifications/*` | `EnforceSessionTimeout`, `AuditLoggerService`, `NotificationService` | `users`, `sessions`, `personal_access_tokens`, `notifications`, `audit_logs` |
| `FR-ADM-01..04` | `AdminDashboard`, `SchoolsDirectory`, `UsersManagement`, `SecurityAudit`, `BackupAndSettings` | `/schools`, `/directorates`, `/governorates`, `/users`, `/audit-logs`, `/backups`, `/system-settings` | `SchoolPolicy`, `AdminBackupController`, `CheckMaintenanceMode` | `governorates`, `directorates`, `schools`, `school_staff_metrics`, `school_enrollment_metrics`, `school_facilities`, `users`, `roles`, `audit_logs` |
| `FR-MSM-01..04` | `StandardsVersionsPage`, `StandardVersionWorkspacePage`, `StandardsWeightsRubricsPage` | `/standard-versions/*`, `/standards/*`, `/sub-standards/*`, `/indicators/*`, `/verification-tools` | `StandardManagementService`, `StandardGovernanceController` | `standard_versions`, `standards`, `sub_standards`, `indicators`, `score_levels`, `indicator_score_descriptors`, `indicator_evidence_requirements`, `verification_tools`, `indicator_verification_methods` |
| `FR-SCH-01..14`, `BR-SCH-03`, `BR-SCH-08` | `UnifiedStandardsAssessmentPage`, `EvidencesRepository`, `AuditReviewHubPage` | `/evaluations/{id}/standards-tree`, `/score`, `/notes`, `/school-documents/*`, `/evidence-links/*` | `EvaluationPolicy`, `EvaluationLockChecker`, `StandardsTreeBuilderService`, `ReportsAnalyticsService` | `evaluation_cycles`, `cycle_participations`, `evaluations`, `evaluation_results`, `notes`, `school_documents`, `document_versions`, `evidence_links` |
| `FR-SCH-15..25` | `ImprovementPlanPage`, `InternalReviewPage` | `/improvement-suggestions`, `/improvement-areas`, `/improvement-plans/*`, `/improvement-actions/*` | `ImprovementPlanPolicy`, `ActionCatalogService`, `EvaluationLockChecker` | `improvement_areas`, `improvement_plans`, `plan_improvement_areas`, `improvement_actions`, `plan_review_notes` |
| `FR-SCH-26..36`, `FR-SUP-01..18` | `HandleCompletionPage`, `ReportsHubPage`, `ReviewSubmissionPage`, `CompletionRequestsTrackerTab`, `SchoolTrackingLogPage`, `CentralReportsPage` | `/submit`, `/close`, `/completion-requests/*`, `/deficiency-notes`, `/supervisor-notes`, `/tracking-log/*`, `/export-*`, `/supervision/reports/*` | `EvaluationSubmissionPolicy`, `ReportPolicy`, `ReportsAnalyticsService`, `EvaluationReportService`, `EvaluationTrendService`, `NotificationService` | `reports`, `evaluation_submissions`, `internal_review_notes`, `supervisor_notes`, `supervision_deficiency_notes`, `completion_requests`, `completion_request_items`, `notifications` |
| `FR-AI-01..07`, `BR-AI-01`, `BR-AI-02` | `EvidencesRepository` (فحص `.docx`), `GapAnalysisPage` | `POST /ai/evidences/{versionId}/inspect`, `GET /ai/mvp-scope`, `POST /ai/analyses`, `PATCH /ai/recommendations/{id}` | `EvidenceAiInspectorService`, `AiTextExtractor`, `TemplateBoilerplateCleaner`, `PiiSanitizer`, `AiGatewayService`, `GapAnalysisService` | `ai_evidence_inspections`, `ai_analysis`, `ai_recommendations`, `document_versions` |

---

## 4.10 خلاصة الفصل (`Chapter Summary`)

أرسى هذا الفصل التصميم الهندسي والفيزيائي المتكامل لـ **منصة ارتقاء للتقييم الذاتي والتحسين المدرسي** عبر عشرة أقسام متدرجة تربط مخرجات التحليل بالبنية القابلة للتنفيذ. فُصّلت المعمارية الطبقية ومعمارية النشر الفيزيائي التي تفصل العميل أحادي الصفحة (`React 19.3.1` — `26` ملف `*Page.tsx` و`46` مساراً في `portalRouting.ts`) عن الخادم الخلفي (`Laravel 13.39.0 / PHP 8.4.20`) عبر `231` مساراً تحت `/api/v1` مؤمَّنةً بمهلة خمول `30` دقيقة، ومصفوفة صلاحيات (`5` أدوار و`19` صلاحية)، وعزل مؤسسي (`404`)، ونسخ احتياطي مشفر بخوارزمية `AES-256-CBC`، وسجل تدقيق غير قابل للتعديل (`audit_logs`). كما وُثّق التحويل الفيزيائي لقاعدة البيانات (`57` جدولاً فعلياً: `49` جدولاً تصميمياً بـ `433` حقلاً و`91` مفتاحاً أجنبياً موزعةً على `ERD-01` إلى `ERD-06` ومكتملةً في [الملحق ب](03b_appendix_b_data_dictionary.md) إضافةً إلى `8` جداول تشغيلية وترحيل لإطار Laravel)، وتصميم خط أنابيب الذكاء الاصطناعي الاستشاري ذي المرحلتين مع حارس القالب الفارغ (`TemplateBoilerplateCleaner`) وواجهة تنقية الهوية المعمارية (`PiiSanitizer`)، وتشريح البوابات الخمس وتخطيط الشاشات الموحد؛ وبذلك تكتمل جميع المواصفات التصميمية اللازمة للانتقال إلى **الفصل الخامس: التنفيذ والاختبار (`Chapter 5: Implementation and Testing`)** الذي يستعرض بيئة التطوير، والوحدات البرمجية المنفذة، ونتائج الاختبارات الآلية واليدوية الفعلية.
