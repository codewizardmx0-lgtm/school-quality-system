# الصفحات التمهيدية والمراجع والملاحق المكملة (Front Matter, References & Appendices)

> **المشروع:** منصة ارتقاء للتقييم الذاتي والتحسين المدرسي (`ERTEQA Platform`)  
> **الكلية والقسم:** قسم علوم الحاسوب (هندسة البرمجيات) — كلية الحاسبات وتكنولوجيا المعلومات — جامعة العلوم والتكنولوجيا (`2026/2027`)

---

## 1. الخلاصة باللغة العربية (Arabic Summary)

تُعدّ إدارة الجودة والتقييم الذاتي المدرسي ركيزةً أساسيةً للارتقاء بالأداء التعليمي والإداري في المدارس، غير أن اعتماد الأساليب الورقية التقليدية في إدارة المعايير الوطنية وتوثيق الشواهد وبناء خطط التحسين يؤدي إلى تشتت السجلات، وصعوبة تتبع الإجراءات التصحيحية، وتكرار الأخطاء الحسابية في احتساب النتائج الموزونة، فضلاً عن بطء دورة رفع المخرجات ومراجعتها بين المدارس والمستوى الوزاري مع غياب العزل المؤسسي والضبط الدقيق للمحاولات والمهل. ومن هذا المنطلق، هدف المشروع إلى تصميم وتنفيذ منصة ويب عربية متكاملة («منصة ارتقاء») تدير الإطار الوطني المكون من `7` معايير رئيسية و`14` معياراً فرعياً و`109` مؤشرات و`436` واصفة أداء و`278` متطلب شاهد عبر `6` أدوات تحقق، مع إدارة الإصدارات المعيارية بأوزان مضبوطة عند `100%`، وتنظيم مستودع الشواهد ثلاثي المستويات، وأتمتة دورة حياة مخرج التقييم وطلبات الاستكمال بسقف ثلاث محاولات عبر خمس بوابات متكاملة (`admin`، و`standards`، و`supervision`، و`principal`، و`evaluator`) مدعومة بمكوّن ذكاء اصطناعي استشاري يحافظ على القرار البشري. طُوّرت المنصة على بيئة `Windows / Laragon` بمعمارية مفصولة (`Client-Server REST API`) باستخدام `PHP 8.4.20` وإطار `Laravel 13.39.0` و`MySQL 8.4` (`57` جدولاً فعلياً: `49` تصميمياً + `8` جداول تشغيلية لإطار Laravel، و`55` ملف ترحيل، و`231` مسار `/api/v1`) في الخادم، و`Node.js v24.13.0` و`React 19.2.8` و`TypeScript` و`Vite 8.3.0` (`26` ملف صفحة `*Page.tsx`) في الواجهة الأمامية، مع توظيف `mPDF 8.3` و`Maatwebsite Excel 4.0` للتصدير الرسمي، وتوليد قوالب `.docx` عبر `DocxTemplateService` (`ZipArchive`)، وتشفير `AES-256-CBC` للنسخ الاحتياطي، وإعداد عقد `PiiSanitizer` المعماري (يعمل بوضع التمرير المباشر في `v1.0.0`) مع التخزين المؤقت ببصمة الحالة وحتمية التقييم (`temperature = 0.0`) والتعديل البشري الشامل للمبادرات وإتاحة اطلاع المشرف الوزاري بوضع القراءة فقط. وأثبتت المحاكاة التشغيلية عبر `10` مدارس في محافظتين و`3` دورات تقييمية، إلى جانب نتائج الاختبارات الآلية الشاملة (**`592`** اختباراً: `556` اختبار خادم `PHPUnit` بـ `15,118` تحققاً، و`32` اختبار واجهة `Vitest`، و`4` اختبارات متصفح حقيقية `Playwright E2E`) وإغلاق جميع حالات الاختبار اليدوي (`36 / 36 Pass`)، دقة المعادلة الموزونة وسلامة العزل المؤسسي والجغرافي وفعالية دورة الاستكمال. وخلص المشروع إلى أن حوكمة الإصدارات وقفل المخرجات وسجلات التدقيق غير القابلة للتعديل ترفع موثوقية التقييم الذاتي، مع التوصية مستقبلاً بدمج التعرف الضوئي على النصوص العربية (`OCR`) وتوسيع قوالب الفحص الذكي والتخزين السحابي الموزع وتطوير تطبيق ميداني يعمل دون اتصال.

---

## 2. English Summary (Abstract)

School quality management and institutional self-evaluation are essential pillars for improving educational and administrative performance; however, relying on traditional paper-based workflows causes scattered documentation, difficulty linking evidence to performance indicators, calculation errors in weighted scoring, and slow review cycles between schools and the Ministry of Education without strict isolation or submission-attempt governance. To address this problem, this project designed and implemented **ERTEQA**, a centralized Arabic-first (`RTL`) web platform covering the national school evaluation framework (`7` main standards, `14` sub-standards, `109` indicators, `436` score descriptors, `278` evidence requirements, and `6` verification tools). The system aims to govern standard versions with strict `100%` weight balancing, manage a three-tier evidence repository, automate hybrid improvement plans and weighted scoring, enforce a three-attempt completion request workflow across five role-isolated portals (`admin`, `standards`, `supervision`, `principal`, and `evaluator`), and provide an advisory two-stage AI assistant strictly compliant with human-in-the-loop governance, state-hash caching, deterministic scoring (`temperature = 0.0`), full initiative human editing, read-only supervisory inspection review, and a pluggable `PiiSanitizer` privacy boundary contract (configured in pass-through mode in `v1.0.0` to preserve Arabic rubric context). Implemented under a decoupled `Client-Server REST` architecture on `Windows / Laragon`, the backend leverages `PHP 8.4.20`, `Laravel Framework 13.39.0`, `Laravel Sanctum 4.0`, `MySQL 8.4` (`55` migrations, `49` domain/custom models, `57` total tables including `8` Laravel tables, and `231` `/api/v1` endpoints), `mPDF 8.3`, `Maatwebsite Excel 4.0`, and `ZipArchive`-based `.docx` template generation (`DocxTemplateService`) with `AES-256-CBC` encrypted backups, while the frontend utilizes `Node.js v24.13.0`, `React 19.2.8`, `TypeScript`, `Vite 8.3.0` (`26` `*Page.tsx` components), `TanStack React Query`, and bidirectional `URL` routing guards. Experimental simulation across `10` schools in two governorates over `3` evaluation cycles—alongside **`592` automated tests** (`556` `PHPUnit` tests with `15,118` assertions, `32` `Vitest` component tests, and `4` `Playwright` Chromium `E2E` tests) and `36/36` passing manual QA cases—verified exact `100%` weighted scoring, strict institutional and geographic isolation, and resilient `.docx` template inspection with deterministic fallback. The project concludes that automated lifecycle locking and append-only auditing markedly enhance self-evaluation integrity, and recommends future integration of Arabic `OCR` for scanned files, expanded AI template coverage, cloud object storage, and an offline-capable mobile field companion.

---

## 3. قائمة المختصرات والرموز (List of Abbreviations & Mathematical Notations)

### 3.1 المختصرات التقنية والتربوية

**جدول م-1: قائمة المختصرات والمصطلحات التقنية المعتمدة في الوثيقة**

| المختصر | الدلالة الإنجليزية الكاملة | المقابل العربي المعتمد |
|---|---|---|
| **`API`** | `Application Programming Interface` | واجهة برمجة التطبيقات |
| **`AES-256-CBC`** | `Advanced Encryption Standard (256-bit, Cipher Block Chaining)` | معيار التشفير المتقدم بمفتاح `256` بت لحماية النسخ الاحتياطي |
| **`BR`** | `Business Rule` | قاعدة عمل حاكمة |
| **`CD / ERD`** | `Class Diagram / Entity Relationship Diagram` | مخطط الفئات / مخطط الكيانات والعلاقات |
| **`DOCX`** | `Office Open XML Document Format` | صيغة مستندات `Word` القياسية المعتمدة لقوالب الفحص الذكي |
| **`E2E`** | `End-to-End Testing` | اختبار التكامل الشامل من الطرف إلى الطرف عبر المتصفح الحقيقي |
| **`FR / NFR`** | `Functional Requirement / Non-Functional Requirement` | متطلب وظيفي / متطلب غير وظيفي |
| **`HTTP / HTTPS`** | `Hypertext Transfer Protocol (Secure)` | بروتوكول نقل النص التشعبي (الآمن) |
| **`LLM`** | `Large Language Model` | نموذج لغوي كبير |
| **`MIME`** | `Multipurpose Internet Mail Extensions` | فحص نوع الملف الفعلي من الترويسة الثنائية |
| **`OCR`** | `Optical Character Recognition` | التعرف الضوئي على الحروف (ضمن الأعمال المستقبلية) |
| **`ORM`** | `Object-Relational Mapping` | تحويل الكائنات العلائقية (`Eloquent ORM`) |
| **`PDF / XLSX / ZIP`** | `Portable Document / Excel Spreadsheet / ZIP Archive` | صيغ التصدير الرسمية الثلاث للتقارير وحزم الشواهد |
| **`PII`** | `Personally Identifiable Information` | البيانات التعريفية الشخصية والمؤسسية (مُعدّ لها عقد `PiiSanitizer` معماري؛ يعمل في `v1.0.0` بوضع التمرير المباشر للحفاظ على السياق التربوي) |
| **`QA`** | `Quality Assurance` | ضمان الجودة والاختبار اليدوي |
| **`RBAC`** | `Role-Based Access Control` | التحكم بالوصول القائم على الأدوار (`5` أدوار و`19` صلاحية) |
| **`REST`** | `Representational State Transfer` | نمط معمارية الواجهات البرمجية التمثيلية |
| **`RTL / LTR`** | `Right-to-Left / Left-to-Right` | اتجاه الواجهات من اليمين لليسار / المعرفات من اليسار لليمين |
| **`SHA-256`** | `Secure Hash Algorithm 256-bit` | خوارزمية التجزئة الآمنة للختم الرقمي والتحقق من سلامة المخرجات |
| **`SPA`** | `Single Page Application` | تطبيق الصفحة الواحدة (`React SPA`) |
| **`UC / AD / SD`** | `Use Case / Activity Diagram / Sequence Diagram` | حالة استخدام / مخطط نشاط / مخطط تسلسل |

### 3.2 الرموز الرياضية لمعادلة التوزين (`BR-SCH-08`)

**جدول م-2: الرموز الرياضية المستخدمة في معادلة احتساب الدرجات الموزونة**

| الرمز | التعريف والدلالة الحسابية |
|---|---|
| $\text{score}_i \in \{0, 1, 2, 3\}$ | الدرجة الخام المرصودة للمؤشر النشط المكتمل $i$ على سلّم التقدير الرباعي (`0` إلى `3`) |
| $w_i$ | الوزن النسبي المحدد للمؤشر $i$ داخل المعيار |
| $\text{Raw}_{\text{std}}$ | المتوسط المرجّح لدرجات مؤشرات المعيار الرئيسي: $\frac{\sum (\text{score}_i \times w_i)}{\sum w_i}$ |
| $\text{Pct}_{\text{std}}$ | النسبة المئوية لتحقق المعيار الرئيسي: $\left(\frac{\text{Raw}_{\text{std}}}{3}\right) \times 100$ |
| $\text{std\_weight}$ | الوزن الوطني للمعيار الرئيسي من أصل `100%` (`15%, 20%, 15%, 20%, 15%, 5%, 10%`) |
| $\text{Score}_{\text{total}}$ | النتيجة الإجمالية الموزونة للمدرسة من `100%`: $\sum_{\text{std}=1}^{7} \text{Pct}_{\text{std}} \times \left(\frac{\text{std\_weight}}{100}\right)$ |

---

## 4. قائمة المراجع الموحدة بنظام IEEE (References)

[1] UNESCO International Institute for Educational Planning, “Support for Basic Education Quality Management.” [Online]. Available: https://www.iiep.unesco.org/en/projects/basic-education-quality-management. [Accessed: Aug. 19, 2026].

[2] UNESCO European Centre for Higher Education, *Quality Assurance and Accreditation: A Glossary of Basic Terms and Definitions*. Bucharest, Romania: UNESCO-CEPES, 2004. [Online]. Available: https://unesdoc.unesco.org/ark:/48223/pf0000134621. [Accessed: Aug. 19, 2026].

[3] مجلس الاعتماد الأكاديمي وضمان جودة التعليم، وزارة التربية والتعليم والبحث العلمي، «معايير الاعتماد المدرسي وضمان جودة التعليم»، اليمن، فبراير 2026.

[4] مجلس الاعتماد الأكاديمي وضمان جودة التعليم، وزارة التربية والتعليم والبحث العلمي، «استمارة التقييم الذاتي للمدارس»، اليمن، فبراير 2026.

[5] مجلس الاعتماد الأكاديمي وضمان جودة التعليم، وزارة التربية والتعليم والبحث العلمي، «سلّم التقديرات وأداة التقييم المدرسي»، اليمن، فبراير 2026.

[6] UNESCO International Institute for Educational Planning, “Data and Evidence: Fostering Strong Education Management Information Systems.” [Online]. Available: https://www.iiep.unesco.org/en/projects/data-and-evidence. [Accessed: Aug. 19, 2026].

[7] UNESCO, *Guidance for Generative AI in Education and Research*. Paris, France: UNESCO, 2023. [Online]. Available: https://www.unesco.org/en/articles/guidance-generative-ai-education-and-research. [Accessed: Aug. 19, 2026].

[8] National Institute of Standards and Technology, *Artificial Intelligence Risk Management Framework (AI RMF 1.0)*, NIST AI 100-1. Gaithersburg, MD, USA: NIST, Jan. 2023. [Online]. Available: https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf. [Accessed: Aug. 19, 2026].

[9] OpenEMIS, “OpenEMIS Resources.” [Online]. Available: https://www.openemis.org/resources/. [Accessed: Aug. 19, 2026].

[10] UNESCO, “Technical Assistance for the Ministry of Education’s WebGIS School Maintenance System,” 2024. [Online]. Available: https://www.unesco.org/en/articles/technical-assistance-ministry-educations-webgis-school-maintenance-system. [Accessed: Aug. 19, 2026].

[11] V. Dyomina, T. Bilova, and I. Pobizhenko, “An Information System to Support Internal Quality Assurance of Educational Programs,” *CEUR Workshop Proceedings*, vol. 3013, pp. 173–181, 2021. [Online]. Available: https://ceur-ws.org/Vol-3013/20210173.pdf. [Accessed: Aug. 19, 2026].

[12] G. McNamara, M. Brown, S. Gardezi, J. O’Hara, S. O’Brien, and C. Skerritt, “Embedding Self-Evaluation in School Routines,” *SAGE Open*, vol. 11, no. 4, 2021, doi: 10.1177/21582440211052552.

[13] Creatrix Campus, “Accreditation Management Software.” [Online]. Available: https://www.creatrixcampus.com/accreditation-management-software. [Accessed: Aug. 19, 2026].

[14] Laravel, “Laravel 13.x Documentation — Architecture, Eloquent ORM, and Sanctum Authentication.” [Online]. Available: https://laravel.com/docs. [Accessed: Dec. 10, 2026].

[15] Meta Open Source, “React Documentation — Component Architecture and Hooks.” [Online]. Available: https://react.dev/. [Accessed: Dec. 10, 2026].

[16] Microsoft, “TypeScript Handbook & Static Type Checking.” [Online]. Available: https://www.typescriptlang.org/docs/. [Accessed: Dec. 10, 2026].

[17] Oracle Corporation, “MySQL 8.4 Reference Manual.” [Online]. Available: https://dev.mysql.com/doc/refman/8.4/en/. [Accessed: Dec. 10, 2026].

[18] mPDF Contributors, “mPDF Documentation — PHP Library Generating PDF Files from UTF-8 Encoded HTML with RTL Support.” [Online]. Available: https://mpdf.github.io/. [Accessed: Dec. 10, 2026].

[19] Microsoft, “Playwright Documentation — End-to-End Browser Testing Framework.” [Online]. Available: https://playwright.dev/docs/intro. [Accessed: Dec. 10, 2026].

[20] Vitest Team, “Vitest — Next Generation Testing Framework.” [Online]. Available: https://vitest.dev/guide/. [Accessed: Dec. 10, 2026].

[21] OWASP Foundation, “OWASP API Security Top 10.” [Online]. Available: https://owasp.org/API-Security/. [Accessed: Dec. 10, 2026].

[22] Google AI, “Gemini API Documentation — Structured Output and Prompt Engineering.” [Online]. Available: https://ai.google.dev/gemini-api/docs. [Accessed: Dec. 10, 2026].

---

## 5. الملاحق (Appendices)

### الملحق (أ): مسرد المصطلحات المعتمدة (Appendix A: Glossary of Terms)

**جدول م-3: مسرد المصطلحات التربوية والهندسية الموحدة في منصة ارتقاء**

| المصطلح | التعريف النظامي المعتمد |
|---|---|
| **الإصدار المعياري (`Standard Version`)** | نسخة رسمية مُقرّة من هيكل المعايير والمعايير الفرعية والمؤشرات، لا تُعدَّل بعد تفعيلها وتُدار دورة حياتها عبر مسؤول إدارة المرجعية الرسمية مع الأرشفة الذرية للنسخة السابقة. |
| **المعيار الفرعي (`Sub-standard`)** | مستوى تجزيئي ضمن المعيار الرئيس يضم مجموعة مؤشرات قابلة للقياس ويُخزَّن له وزن ضبط إداري. |
| **المؤشر (`Indicator`)** | وحدة التقييم الذرية؛ وحدة القياس الرسمية التي تُقدَّر على سلّم رباعي (`0–3`) وترتبط بها النتائج والشواهد وأدوات التحقق. |
| **وصف التقدير (`Score Descriptor`)** | النص المعياري الذي يصف مستوى الأداء المقابل لكل قيمة تقدير (`0–3`) لمؤشر بعينه ضمن إصدار معياري محدد (`436` واصفة). |
| **دورة التقييم (`Evaluation Cycle`)** | الفترة الزمنية المحددة جغرافياً أو وطنياً التي تُنفَّذ فيها عملية التقييم الذاتي للمدارس، من الإطلاق حتى الإغلاق والأرشفة. |
| **المشاركة في الدورة (`Cycle Participation`)** | سجل انتماء المدرسة إلى دورة تقييم محددة بمفتاح مركب `(cycle_id, school_id)` يضمن مشاركة واحدة لكل مدرسة في الدورة الواحدة. |
| **التقييم الذاتي (`Self-Evaluation`)** | عملية تقدير المدرسة لأدائها على مؤشرات الإصدار المعياري النشط ضمن دورة جارية عبر بوابة مقيّم الجودة بالمدرسة. |
| **النتيجة (`Evaluation Result`)** | التقدير المسجّل لمؤشر بعينه ضمن تقييم محدد مع المبرر النصي ووقت التسجيل والإصدار المعياري المستخدم. |
| **الشاهد / الدليل (`Evidence`)** | وثيقة مؤسسية (`SchoolDocument`) مرتبطة بمؤشر أو إجراء تحسين لإثبات الأداء، وتُحفظ إصداراتها المتتابعة (`DocumentVersion`) دون فقدان السوابق. |
| **أداة التحقق (`Verification Tool`)** | مرجعية منهجية مقرّرة من الأدوات الست (`فحص الوثائق`، `الملاحظة`، `المقابلة`، `تحليل المضمون`، `استبانة`، `بطاقة ملاحظة`) تُستخدم للتأكد من صحة التقدير أو الشاهد. |
| **مخرج التقييم (`Evaluation Submission`)** | الحزمة النهائية (النتائج، التقارير، والشواهد) التي ترفعها المدرسة إلى المستوى الوزاري عبر محاولات متتابعة بحد أقصى `3` محاولات، مقترنة بكود تتبع وبصمة `SHA-256`. |
| **حالة المخرج (`Submission Status`)** | حالات دورة حياة المخرج المقرّرة: `مسودة (InProgress/Draft)`، `مُسلّم (Submitted)`، `قيد المراجعة (UnderReview)`، `يحتاج استكمال (NeedsCompletion)`، و`مكتمل (Completed)`. |
| **طلب الاستكمال (`Completion Request`)** | طلب رسمي يصدره المشرف الوزاري عند رصد نواقص، يفتح تعديل بنود محددة للمدرسة ضمن مهلة مقيدة بزمن الدورة التقييمية وبحد أقصى `3` محاولات تسليم. |
| **مجال التحسين وخطة التحسين (`Improvement Plan`)** | نطاق تحسين مستخلص من مؤشر منخفض الأداء (`score < 2`) أو وثيقة مرجعية، تُبنى عليه خطة إجرائية (`ImprovementAction`) بمسؤوليات وتواريخ وشواهد تنفيذ ونسب إنجاز مساعدة (`0–100%`) وتوصيف إجمالي (`ProgressLevel`). |
| **المكوّن المساعد بالذكاء الاصطناعي (`AI Assistant`)** | مكوّن استشاري من مرحلتين يفحص قوالب `.docx` الخمسة ويولّد توصيات تحليل الفجوات بعد تنقية البيانات (`PiiSanitizer`)، وتخضع مخرجاته كلياً للقرار البشري (`BR-AI-01`). |
| **التحليل المركزي والإغلاق الإشرافي (`Central Analysis & Review Closure`)** | تجميع ومقارنة نتائج المدارس عبر المحافظات والدورات لأغراض المتابعة، وإغلاق المراجعة الإشرافية للمدرسة بحالة `مكتمل (Completed)` دون ممارسة صلاحية منح اعتماد خارجي (`BR-MIN-03`). |

---

### الملحق (ب): قاموس البيانات الفيزيائي الكامل (Appendix B: Physical Data Dictionary)

يرد التوثيق الكامل والشامل لجميع جداول قاعدة البيانات الفيزيائية الـ **`49` جدولاً نطاقياً (`433` حقلاً)** مكتملة الأوصاف والقيود المرجعية والفهارس والموزّعة عبر مخططات الكيانات والعلاقات (`ERD-01` إلى `ERD-06`) في الملف المستقل المرافق للوثيقة:
- **المرجع الداخلي في المستودع:** [03b_appendix_b_data_dictionary.md](03b_appendix_b_data_dictionary.md) (الملحق ب المكمّل للقسم `4.6` من الفصل الرابع).

---

### الملحق (ج): دليل القوالب الموحدة الخمسة وأدوات التحقق الست (Appendix C: Standardized Evidence Templates & Verification Tools)

#### ج.1 القوالب الموحدة الخمسة المغطاة بالفحص الذكي (`.docx`)

تغطي المرحلة الأولى من خط أنابيب الذكاء الاصطناعي (`EvidenceTemplateResolver.php`) خمسة قوالب رسمية بصيغة `.docx` مرتبطة بخمسة مؤشرات قياس محورية، ولكل قالب أربعة عناصر تحقق دلالية:

**جدول م-4: القوالب الخمسة الرسمية للفحص الذكي وعناصر تحققها المعتمدة**

| رمز القالب | رمز المؤشر | المعيار الرئيسي المرتبط | عنوان القالب الرسمي | عناصر التحقق الأربعة المطلوبة في القالب |
|---|---|---|---|---|
| **`STD-01-1`** | `2-1-1` | `STD-01` (الإدارة المدرسية) | قالب الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية | (1) بطاقة التعريف والربط بالمعيار، (2) مجالات الخطة الإدارية والتربوية، (3) محضر المشاركة المجتمعية والتوقيعات، (4) مصفوفة الأهداف والأنشطة والمسؤوليات والزمن والتقويم. |
| **`STD-02-2`** | `3-1-2` | `STD-02` (المعلمون والكوادر) | قالب تقرير تنفيذ ورشة تدريبية وتطوير مهني أثناء الخدمة | (1) بطاقة تعريف التطوير المهني، (2) بيانات الورشة والأهداف والمحاور، (3) مخرجات الورشة وتوصيات المتابعة الميدانية، (4) كشف حضور المشاركين ومصادقة إدارة المدرسة. |
| **`STD-07-2`** | `1-2-7` | `STD-07` (ضمان الجودة والتحسين) | قالب تقرير المراقبة الدورية لأداء المدرسة وخطة التحسين والتطوير | (1) بطاقة التعريف بالمراقبة الدورية، (2) آلية المراقبة وأدوات القياس، (3) نتائج المراقبة وتقارير الأداء والفجوات المرصودة، (4) الإجراءات التصحيحية ومصادقة الإدارة. |
| **`STD-05-3`** | `4-2-5` | `STD-05` (المبنى والبيئة المدرسية) | قالب خطة الدفاع المدني والأمن والسلامة المدرسية وإجراءات الإخلاء | (1) بطاقة التعريف بالأمن والسلامة، (2) تشكيل لجنة الأمن والسلامة ومهام الطوارئ، (3) خطوات الإخلاء المنظم ونقطة التجمع، (4) أرقام هواتف الطوارئ ومصادقة إدارة المدرسة. |
| **`STD-06-1`** | `1-6` | `STD-06` (الشراكة المجتمعية) | قالب محاضر مجالس الآباء والأمهات وسجل زيارات أولياء الأمور | (1) بطاقة التعريف بالشراكة المجتمعية، (2) محضر الجمعية العمومية ونسبة الحضور، (3) أسماء الهيئة الإدارية ولجان المجلس، (4) سجل زيارات أولياء الأمور والإجراءات التربوية. |

#### ج.2 أدوات التحقق الست الرسمية (`VerificationToolSeeder`)

**جدول م-5: أدوات التحقق الست الرسمية في منظومة التقييم الذاتي**

| # | اسم الأداة (`name`) | النوع (`tool_type`) | الوصف الوظيفي والتطبيقي في المعايير |
| :-: |---|---|---|
| **1** | **فحص الوثائق** | `وثائق وسجلات` | فحص ومراجعة الوثائق المكتوبة، والخطط التشغيلية والاستراتيجية، والسجلات والتقارير الرسمية للمدرسة. |
| **2** | **الملاحظة** | `ميداني` | الملاحظة المباشرة لواقع البيئة المدرسية، والمرافق، وسير الحصص الدراسية، وطابور الصباح، والأنشطة. |
| **3** | **المقابلة** | `شخصي` | المقابلات الفردية والجماعية مع القيادة المدرسية، والمعلمين، والمتعلمين، وأولياء الأمور والمجتمع. |
| **4** | **تحليل المضمون** | `تحليلي` | التحليل المعمّق لمحتوى الخطط، ودفاتر التحضير، ونماذج التقييم الذاتي، وسجلات التحصيل ونتاجات التعلم. |
| **5** | **استبانة** | `استبانة` | استطلاعات الرأي والاستبانات المقنّنة الموجهة للمتعلمين والمعلمين وأولياء الأمور لقياس مستوى الرضا والخدمات. |
| **6** | **بطاقة ملاحظة** | `ميداني مقنن` | بطاقة ملاحظة ميدانية مقنّنة لمعاينة المبنى المدرسي، والمعامل، والمقصف، والمرافق الصحية، وتجهيزات السلامة. |
