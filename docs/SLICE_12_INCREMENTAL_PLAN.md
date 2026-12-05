# الخطة التنفيذية التفصيلية والتدريجية للشريحة 12 (طبقة الذكاء الاصطناعي ذات المرحلتين `UC-AI-01`)

> **الفرع النشط:** `feature/gemini-two-stage-ai` (منبثق من `feat/seeder-state-tests-and-fixes` @ `2b4fbe2` ليضم كافة الإصلاحات وبذور المحاكاة العشر والشاشات المحدثة)  
> **المرجعية المعمارية الحاكمـة:** [`docs/SLICE_12_AI_ARCHITECTURE_DECISIONS.md`](./SLICE_12_AI_ARCHITECTURE_DECISIONS.md)  
> **الاستراتيجية الهندسية:** **الإكمال المبدئي المتكامل عمودياً أولاً (`MVP Vertical Slice` على مؤشر واحد وقالب واحد)** لضمان تكامل السلسلة الكاملة من قاعدة البيانات حتى الواجهة والاختبارات، يليه **التوسع التدريجي المنضبط** حتى تغطية القوالب الـ 15 والمؤشرات الـ 109.

---

## 1. جرد نقطة الانطلاق الحالية في الكود (Baseline Verified Audit)

قبل البدء بالتنفيذ، تم فحص الكود الفعلي وتثبيت ما هو موجود مسبقاً وما ينقصنا في الشريحة 12:

### أ. الموجود فعلياً وجاهز للبناء عليه
1. **قاعدة البيانات والنماذج (`school-eval-api`):**
   - جدول `ai_analysis` ونموذج [`AiAnalysis.php`](../school-eval-api/app/Models/AiAnalysis.php) (يربط التحليل بـ `evaluation_id` وطالب التحليل).
   - جدول `ai_recommendations` ونموذج [`AiRecommendation.php`](../school-eval-api/app/Models/AiRecommendation.php) (مع `status` للمراجعة البشرية: `PendingReview | Accepted | Modified | Ignored` و`human_modifications` وربط `improvement_action_id` الاختياري).
2. **المحرك الإحصائي الحتمي الحالي:**
   - [`GapAnalysisService.php`](../school-eval-api/app/Services/Evaluation/GapAnalysisService.php) يستخلص نقاط القوة والضعف ومبادرات `draft` حسابياً فقط من جدول `evaluation_results`.
   - مسارات [`routes/api/evaluator.php`](../school-eval-api/routes/api/evaluator.php): `POST /api/v1/ai/analyses`، `GET /api/v1/ai/analyses/{id}/recommendations`، و`PATCH /api/v1/ai/recommendations/{id}` في [`EvaluatorImprovementController.php`](../school-eval-api/app/Http/Controllers/Api/V1/EvaluatorImprovementController.php).
3. **مستودع القوالب الرسمية الـ 15:**
   - ملفات Markdown في [`docs/evidence_templates/STD-01..STD-07/`](./evidence_templates/)، ومرايتها في الواجهة [`evidenceTemplates.ts`](../school-eval-web/src/features/evaluation/data/evidenceTemplates.ts).
4. **واجهات الفرونت إند القائمة:**
   - [`GapAnalysisPage.tsx`](../school-eval-web/src/features/evaluation/components/ai-assistant/GapAnalysisPage.tsx) (630 سطراً تضم 3 تبويبات حالية: `suggestions`، `ai`، `audit`).
   - [`AiDiscrepancyReviewTab.tsx`](../school-eval-web/src/features/evaluation/components/ai-assistant/AiDiscrepancyReviewTab.tsx)، [`AiRecommendationCard.tsx`](../school-eval-web/src/features/evaluation/components/ai-assistant/AiRecommendationCard.tsx)، [`AdoptSuggestionModal.tsx`](../school-eval-web/src/features/evaluation/components/ai-assistant/AdoptSuggestionModal.tsx)، و[`useAiAnalysis.ts`](../school-eval-web/src/features/evaluation/hooks/useAiAnalysis.ts).
   - [`EvidencePresentationSection.tsx`](../school-eval-web/src/features/evaluation/components/evidences/EvidencePresentationSection.tsx) و[`EvidenceCard.tsx`](../school-eval-web/src/features/evaluation/components/evidences/EvidenceCard.tsx) في مستودع الشواهد.
5. **بيئة التشغيل:** PHP 8.4 يحمل إضافات `curl`, `zip` (`ZipArchive`), `openssl`, `mbstring`, `fileinfo`, `gd`، مع Laravel 13 `Http::` الجاهز للاتصال بـ Gemini دون حزم خارجية ثقيلة.

### ب. النواقص واكتشاف تقني حرج تم رصده قبل البرمجة
1. **عدم وجود مكونات الشريحة 12 بعد:** لا يوجد `ai_evidence_inspections`، ولا `PiiSanitizer`، ولا `GeminiClientService`، ولا المرحلة 1 (`EvidenceAiInspectorService`)، ولا `GEMINI_API_KEY` في `.env` / `config/services.php`، ولا تبويب فحص الشواهد في الواجهة.
2. **⚠️ اكتشاف تقني حرج في مطابقة أكواد المؤشرات مع القوالب:**
   - قاعدة البيانات في [`standards_data.php`](../school-eval-api/database/seeders/data/standards_data.php) تخزن رمز المؤشر بصيغة `{indicator}-{sub}-{standard}` (مثلاً: المؤشر الثاني في المعيار الفرعي الأول من المعيار الأول رمزه **`2-1-1`** «ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية»).
   - بينما ملفات القوالب مثل [`docs/evidence_templates/STD-01/STD-01-1/TEMPLATE.md`](./evidence_templates/STD-01/STD-01-1/TEMPLATE.md) و[`evidenceTemplates.ts`](../school-eval-web/src/features/evaluation/data/evidenceTemplates.ts) كتبت الأكواد أحياناً بصيغة معكوسة (`1-1-1 و 1-1-2 و 1-1-3`).
   - **الحل المعتمد في خطتنا:** بناء خريطة مطابقة ذكية في `EvidenceTemplateResolver` تعالج الصيغتين مع ربط صريح بالـ `indicator.code` الفعلي في قاعدة البيانات حتى لا يفشل الربط أثناء الفحص أبداً.

---

## 2. ضوابط الحوكمة غير القابلة للتنازل عبر جميع المراحل
1. **`BR-AI-01` (القراءة والاستشارة فقط):** يُمنع برمجياً تعديل `evaluation_results` أو تغيير الدرجات أو حالات القفل من خدمات الذكاء الاصطناعي.
2. **`BR-AI-02` (الخصوصية والتدخل البشري):** تمرير جميع النصوص عبر `PiiSanitizer` قبل الإرسال السحابي، وإبقاء التوصيات ومسودات الخطط في حالة `PendingReview` حتى يتخذ المقيّم قراره (`Accepted / Modified / Ignored`).
3. **`BR-MIN-03` (سلامة المصطلحات):** حظر أي تعبير يوحي بـ «الاعتماد النهائي الآلي»، واستخدام مصطلحات «الإقرار البشري / المراجعة الاستشارية / الفحص الاسترشادي».
4. **العزل المؤسسي (`Decision 9`):** فحص أي مستند/شاهد يقتصر على `school_id` الخاص بالمستخدم (`404` لغير مدرسته)، ويُحظر التشغيل عن `admin` أو `ministry_standards_manager` (`403`)، ويبقى وضع مدير المدرسة والمشرف `readOnly`.
5. **المرونة الدائمة (`Smart Deterministic Fallback`):** لا تنهار أي واجهة أو مسار عند غياب `GEMINI_API_KEY` أو خطأ الشبكة أو `429`؛ ينتقل النظام تلقائياً إلى المحلل المحلي الحتمي مع شارة توضح المزود المستخدم.

---

## 3. المراحل التنفيذية التدريجية للشريحة 12 (من النواة إلى الاكتمال الشامل)

```mermaid
flowchart LR
    P1["المرحلة 1 (MVP الآن)<br/>مؤشر واحد (2-1-1) + قالب واحد (STD-01-1)<br/>سلسلة متكاملة End-to-End"]
    P2["المرحلة 2<br/>المعيار الأول كاملاً (STD-01)<br/>القالبان + الفحص الدفعي (Max 5)"]
    P3["المرحلة 3<br/>المعايير السبعة + القوالب الـ 15 كاملة<br/>التعارض الدلالي + Clustering"]
    P4["المرحلة 4<br/>الصقل الإنتاجي والـ Queue<br/>وتكامل الاختبار اليدوي E2E"]
    P1 --> P2 --> P3 --> P4
```

---

### المرحلة 1 (الإكمال المبدئي الفوري — MVP Vertical Slice): مؤشر واحد `2-1-1` وقالب واحد `STD-01-1`
**الهدف:** إنجاز نسخة شغّالة بالكامل (`End-to-End`) من الشريحة 12 تمر عبر جميع الطبقات (قاعدة البيانات ← الخصوصية ← الذكاء/الفولباك ← المرحلة 1 ← المرحلة 2 ← الواجهة ← الاختبارات)، محصورة مؤقتاً على نطاق مضبوط وقابل للتحقق الفوري:
* **القالب المختار:** `STD-01-1` (*قالب الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية*).
* **المؤشر المختار:** `2-1-1` (*ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية* — مع متطلباته `نسخة الخطة` و`تقارير تنفيذ الخطة` وواصفاته الـ 4 من `0` إلى `3`).

#### الحزمة 1.1: البنية التحتية، الإعدادات، والخصوصية (`Backend Foundation`)
1. **Migration جديد:** `create_ai_evidence_inspections_table.php`
   - الحقول: `inspection_id (PK)`, `school_id (FK)`, `document_version_id (FK)`, `indicator_id (FK nullable)`, `requested_by_user_id (FK)`, `template_id (nullable)`, `ai_provider`, `extracted_summary`, `compliance_status` (`compliant|partial|non_compliant|unreadable`), `compliance_score (0..100)`, `matched_elements (JSON)`, `missing_elements (JSON)`, `raw_response_meta (JSON nullable)`, `inspected_at`, `created_at`, `updated_at`.
   - فهرس مركب على `(document_version_id, indicator_id)` و`(school_id, compliance_status)`.
2. **تعديل `ai_analysis` / `AiAnalysis` (خفيف ومتوافق عكسياً):** إضافة `ai_provider` الاختياري (أو `scope` / `metadata` عند الحاجة) لتوثيق المزود في المرحلة الثانية أيضاً.
3. **Model `AiEvidenceInspection`:** مع علاقات `school`, `documentVersion`, `indicator`, `requestedBy`، وإضافة علاقة `aiInspections()` في `DocumentVersion`.
4. **إعدادات Gemini (`config/services.php` و`.env.example`):**
   - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`, `GEMINI_TIMEOUT=25`, `GEMINI_ENABLED=true`.
5. **خدمة `App\Services\AI\PiiSanitizer`:**
   - تجريد اسم المدرسة الحالي وأسماء الموظفين المعروفة (استبدالها بـ `المدرسة المرجعية #{school_id}` و`[عضو كادر]`)، وتجريد البريد الإلكتروني، أرقام الهواتف، والأرقام الوطنية.
6. **خدمة `App\Services\AI\EvidenceTemplateResolver` (نسخة MVP على `STD-01-1` + `2-1-1`):**
   - قراءة [`docs/evidence_templates/STD-01/STD-01-1/TEMPLATE.md`](./evidence_templates/STD-01/STD-01-1/TEMPLATE.md) مهيكلاً (الأقسام الأربعة المطلوبة: بطاقة التعريف، مجالات الخطة الـ 13، كشف التوقيعات، ومصفوفة الأهداف التشغيلية والاعتماد).
   - إرجاع سياق القالب + متطلبات المؤشر `2-1-1` من `IndicatorEvidenceRequirement`، وعند طلب مؤشر خارج نطاق MVP الحالي يرجع حالة واضحة `out_of_pilot_scope` أو توجيهاً استرشادياً بأن التغطية التدريجية حالياً على `STD-01-1 / 2-1-1`.

#### الحزمة 1.2: محرك Gemini ذو المرحلتين + الفولباك (`Stage 1 & Stage 2 Services`)
1. **خدمة `App\Services\AI\GeminiClientService`:**
   - عميل خفيف عبر Laravel `Http::` يتواصل مع Gemini REST API (`generateContent` مع `responseMimeType: application/json`).
   - يدعم إرسال نص (`TXT/MD/DOCX` بعد `PiiSanitizer`) أو ملف ثنائي (`PDF/Image` بصيغة `inlineData` Base64).
   - في حال غياب المفتاح أو خطأ HTTP / `429` / `Timeout` يرمي استثناءً مضبوطاً تلتقطه الطبقة الأعلى لتفعيل `Fallback`.
2. **خدمة `App\Services\AI\EvidenceAiInspectorService` (المرحلة 1):**
   - استخلاص النص من الملف الفيزيائي في `storage_uri`:
     - `TXT/MD/CSV`: قراءة مباشرة + `PiiSanitizer`.
     - `DOCX`: فك ضغط `word/document.xml` عبر `ZipArchive` + `strip_tags` + `PiiSanitizer`.
     - `PDF / PNG / JPG / WEBP`: إرسال `inlineData` إلى Gemini (أو تحليل الميتاداتا محلياً في `Fallback`).
   - إرسال البرومبت المهيكل مع قالب `STD-01-1` ومتطلبات المؤشر `2-1-1` للحصول على JSON صارم: (`extracted_summary`, `compliance_status`, `compliance_score`, `matched_elements`, `missing_elements`).
   - **خط البديل الحتمي (`deterministic-fallback`):** عند تعذر Gemini، يفحص النص المستخرج/عنوان المستند/الميتاداتا مقابل الكلمات المفتاحية لعناصر `STD-01-1` ومتطلبات `2-1-1`، ويحفظ نتيجة صالحة بنسبة تطابق واسترشادات حقيقية تحت `ai_provider = 'deterministic-fallback'`.
3. **تطوير `GapAnalysisService` (المرحلة 2 — ربط مبدئي):**
   - قراءة آخر فحوصات `ai_evidence_inspections` المرتبطة بالتقييم ودمجها مع نتائج التقييم.
   - إذا وجد شاهد مرتبط بالمؤشر `2-1-1` وصُنّف كـ `partial` أو `non_compliant` بينما درجته المرصودة `>= 2` ← يسجل تنبيه **تعارض ذكي** ويعزّز اقتراحات المرحلة 2 بالاعتماد على واصف المستوى `3` للمؤشر `2-1-1` (عبر Gemini إذا متاح مع `PiiSanitizer`، أو عبر الفولباك المحسّن).

#### الحزمة 1.3: نقاط النهاية والواجهات المبدئية (`API + React MVP`)
1. **مسارات API في [`routes/api/evaluator.php`](../school-eval-api/routes/api/evaluator.php):**
   - `POST /api/v1/ai/evidences/{versionId}/inspect` (محمية بـ `permission:ai.use`, عزل المدرسة `404`, مع اختيار `indicatorId` الاختياري).
   - `GET /api/v1/ai/evidences/{versionId}/inspection` (محمية بـ `permission:evaluations.view`).
   - دمج حقل اختياري `latestAiInspection` داخل استجابة قائمة الشواهد `getEvidences` وتنبيهات المرحلة 1 داخل `auditDiscrepancies` (`AiDiscrepancyReviewTab`).
2. **واجهات React (`school-eval-web`):**
   - تحديث `evaluationTypes.ts` و`evaluatorApi.ts` بدوال الفحص الذكي (`inspectEvidence`, `getEvidenceInspection`).
   - إنشاء المكوّن الجديد **`EvidenceAiInspectorTab.tsx`** كأحد تبويبات [`GapAnalysisPage.tsx`](../school-eval-web/src/features/evaluation/components/ai-assistant/GapAnalysisPage.tsx) (البدء بتفكيك الصفحة تدريجياً، وإضافة التبويب الجديد باسم واضح، مع نافذة تأكيد الخصوصية لمرة واحدة في `sessionStorage` قبل إرسال أي ملف `PDF`/صورة خارجياً، وشارة المزود: `Gemini 2.5 Flash` أو `الوضع المحلي الاحتياطي`).
   - إضافة شارة مختصرة وزر **`فحص AI`** في [`EvidencePresentationSection.tsx`](../school-eval-web/src/features/evaluation/components/evidences/EvidencePresentationSection.tsx) و[`EvidenceCard.tsx`](../school-eval-web/src/features/evaluation/components/evidences/EvidenceCard.tsx) يفتح نتائج الفحص المبدئي فوراً للشواهد المرتبطة بالمؤشر `2-1-1` / القالب `STD-01-1` (وإخفاؤها في وضع `readOnly`).

#### الحزمة 1.4: بوابة اختبار المرحلة 1 (`MVP Tests`)
- **PHPUnit:** ملف اختبار مخصص `Slice12AiMvpFeatureTest.php` يغطي عبر `Http::fake()`:
  1. نجاح الفحص بمؤشر `2-1-1` وقالب `STD-01-1` وحفظه في `ai_evidence_inspections` دون تغيير `evaluation_results`.
  2. نجاح التبديل التلقائي إلى `deterministic-fallback` عند غياب المفتاح أو استجابة `429`.
  3. تحقق `PiiSanitizer` من إزالة اسم المدرسة والبريد والهاتف من النص المرسل.
  4. عزل المدرسة (`404` لمدرسة أخرى) وحظر `admin` (`403`) وقراءة ملفات `DOCX`/`TXT` بأمان.
  5. دمج نتيجة المرحلة 1 داخل المرحلة 2 وكشف التعارض عندما تكون الدرجة عالية والشاهد غير مطابق.
- **Vitest + `tsc` + `vite build`:** اختبار تبويب `EvidenceAiInspectorTab` مع وضع `readOnly` ومع نافذة تأكيد الخصوصية.

---

### المرحلة 2 (التوسع التالي المتفق عليه): أهم 5 قوالب + الفحص الدفعي (`Batch <= 5`)
**الهدف:** بعد نجاح المرحلة 1 (`STD-01-1` + `2-1-1`)، نوسّع النطاق في الخطوة الثانية ليشمل **أهم 5 قوالب** تغطي المعايير الأساسية للمدرسة مع الفحص الدفعي (`max:5`)، ثم نتوقف للمراجعة والمناقشة:
1. **`STD-01-1` (الإدارة المدرسية):** الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية.
2. **`STD-02-1` أو `STD-02-2` (المعلمون والكوادر):** كشف بيانات العاملين والأنصبة (`STD-02-1`) / تقرير ورشة التطوير المهني (`STD-02-2`).
3. **`STD-03-1` (المتعلمون):** سجلات وخطط شؤون ورعاية وانضباط المتعلمين.
4. **`STD-05-1` (البيئة المدرسية):** حصر بيانات المبنى المدرسي وخطة الصيانة وسجل النظافة.
5. **`STD-06-1` أو `STD-07-1`:** محاضر مجالس الآباء والشراكة المجتمعية (`STD-06-1`) أو تقرير الإنجاز الشهري لضمان الجودة (`STD-07-1`).

*(ملاحظة مضافة أثناء التنفيذ: جرى بناء طبقة المزودين بنمط محول مرن `AI_PROVIDER=gemini|openai_compatible|fallback` في `config/services.php` ليدعم Gemini 2.5 Flash أساسياً لقراءة PDF والصور عربياً، أو أي نقطة متوافقة مع OpenAI مثل DeepSeek / OpenRouter / OpenCode للوثائق النصية وتحليل المرحلة الثانية، مع التحويل التلقائي للوضع الحتمي المحلي عند غياب المفتاح أو `429`).*

خطوات المرحلة 2 التنفيذية:
1. ترقية `EvidenceTemplateResolver` ليشمل القوالب الخمسة المختارة مع خريطة الأكواد الثنائية لكل مؤشراتها.
2. إضافة مسار الفحص الدفعي `POST /api/v1/ai/evidences/inspect-batch` بقيد التحقق الصارم `'versionIds' => 'required|array|min:1|max:5'` (`422` لأكثر من 5 ملفات).
3. تحديث الواجهة لدعم تحديد ما يصل إلى 5 شواهد للفحص المتسلسل (`Sequential`) مع شريط تقدم ومنع التحديد فوق 5.
4. اختبارات PHPUnit + Vitest لقيد الحد الأقصى `max:5` وفحص القوالب الخمسة.

---

### المرحلة 3 (التوسع الكامل): القوالب الـ 15 والمؤشرات الـ 109 + المرحلة الثانية الكاملة (`Qualitative AI Advisor`)
**الهدف:** شمول كافة المعايير السبعة والـ 109 مؤشرات وتفكيك `GapAnalysisPage.tsx` بالكامل إلى 4 تبويبات قياسية.
1. توسيع `EvidenceTemplateResolver` لقراءة كافة القوالب الـ 15 في `docs/evidence_templates/STD-01..STD-07` وفهرسة كل مؤشراتها بالصيغتين (`{ind}-{sub}-{std}` و`{std}-{sub}-{ind}`) مع اختبار وحدوي يتحقق من ارتباط جميع القوالب الـ 15 دون أخطاء.
2. تفكيك [`GapAnalysisPage.tsx`](../school-eval-web/src/features/evaluation/components/ai-assistant/GapAnalysisPage.tsx) إلى حاوية خفيفة (~120 سطراً) تدير 4 تبويبات:
   - `EvidenceAiInspectorTab.tsx` (المرحلة 1)
   - `QualitativeAiAdvisorTab.tsx` (المرحلة 2 — استشاري مدعوم بـ Gemini + تجميع ومنع تكرار المبادرات `Clustering`)
   - `AiDiscrepancyReviewTab.tsx` (التدقيق وكشف التعارض المدمج بالمرحلة 1)
   - `FormulaSuggestionsSection.tsx` (المعادلات الإحصائية الحتمية)
3. تعزيز المرحلة 2 في الباك إند لقراءة ملخصات المرحلة 1 عبر الـ 109 مؤشرات وتوليد مسودات مخصصة لواصف المستوى `3` عبر Gemini + Fallback.

---

### المرحلة 4 (الصقل الإنتاجي والاستعداد للنشر)
1. **حماية الاستهلاك والمهل:** إضافة Rate Limiter مخصص (`throttle:ai.inspect`) لمنع استنزاف الحصة، وتوفير خيار التشغيل عبر Laravel Queue (`ShouldQueue`) للدفعات والملفات الكبيرة عند تفعيل طابور الإنتاج.
2. **اختيار المزود البديل (OpenRouter Fallback):** إضافة دعم اختياري لمفتاح `OPENROUTER_API_KEY` كخطة بديلة وسيطة بين Gemini والمحلل المحلي الحتمي عند الحاجة.
3. **بوابة التحقق والدمج النهائي:** إضافة سيناريوهات اختبار الشريحة 12 إلى [`COMPREHENSIVE_MANUAL_TEST_PLAN_10_SCHOOLS.md`](./COMPREHENSIVE_MANUAL_TEST_PLAN_10_SCHOOLS.md)، تشغيل كافة الاختبارات الآلية (`php artisan test`, `vitest`, `tsc`, `vite build`)، والتحقق من خلو الواجهات عبر المتصفح قبل الدمج.

---

## 4. تعريف «النجاح» عند الانتهاء من المرحلة 1 (الخطوة القادمة مباشرة)
يُعدّ الإكمال المبدئي للشريحة 12 ناجحاً فور أن يتمكن المقيم في المتصفح (مثلاً في **مدرسة 8 أو 9**) من:
1. رفع أو اختيار شاهد مرتبط بالمؤشر `2-1-1` (قالب `STD-01-1`).
2. الضغط على زر **`فحص AI`** ← ظهور تنويه الخصوصية ← إتمام الفحص عبر `Gemini 2.5 Flash` (عند توفر المفتاح) أو `deterministic-fallback` (بدونه).
3. مشاهدة نسبة المطابقة، العناصر المتوفرة، النواقص الاسترشادية، والملخص محفوظةً في قاعدة البيانات ومقروءةً بوضع `readOnly` عند المدير والمشرف.
4. تشغيل التحليل الذكي للمرحلة 2 ومشاهدة انعكاس نتيجة فحص الشاهد `2-1-1` وتنبيه التعارض واقتراح خطة التحسين الخاضع للقبول البشري.
