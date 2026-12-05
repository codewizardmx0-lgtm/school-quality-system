# الخطة التنفيذية المعتمدة للشريحة 12 (طبقة الذكاء الاصطناعي ذات المرحلتين `UC-AI-01`)

> **الفرع النشط:** `feature/gemini-two-stage-ai`  
> **المرجعية المعمارية الحاكمـة:** [`docs/SLICE_12_AI_ARCHITECTURE_DECISIONS.md`](./SLICE_12_AI_ARCHITECTURE_DECISIONS.md)  
> **الاستراتيجية المعتمدة:** **الإكمال العملي المركز لمناقشة التخرج** — **5 قوالب Word (`.docx`) رسمية قابلة للتحميل والتعبئة والرفع والفحص الفردي الذكي** تغطي 5 معايير أساسية بمؤشر محوري لكل قالب، مع حوكمة كاملة (`BR-AI-01` و`BR-AI-02`) والارتباط المباشر بالمرحلة الثانية (`GapAnalysisService`) ومدقق التناقضات (`case_6`).

---

## 1. النطاق النهائي المعتمد (Approved Final Scope)

| م | القالب الرسمي (`.docx`) | المعيار الرئيسي | رمز المؤشر في `standards_data.php` | عنوان المؤشر في قاعدة البيانات |
| :-: | :--- | :--- | :---: | :--- |
| 1 | [`STD-01-1`](./evidence_templates/STD-01/STD-01-1/TEMPLATE.md) | `STD-01` الإدارة المدرسية | **`2-1-1`** | ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية |
| 2 | [`STD-02-2`](./evidence_templates/STD-02/STD-02-2/TEMPLATE.md) | `STD-02` المعلمون والكوادر | **`3-1-2`** | خطة تدريب المعلمين وفقاً للاحتياجات التدريبية |
| 3 | [`STD-07-2`](./evidence_templates/STD-07/STD-07-2/TEMPLATE.md) | `STD-04`/`STD-07` نواتج التعلم والجودة | **`5-2-4`** | العمل على رفع مستوى التحصيل الدراسي للمتعلمين *(الخطة العلاجية والتحليل الإحصائي)* |
| 4 | [`STD-05-3`](./evidence_templates/STD-05/STD-05-3/TEMPLATE.md) | `STD-05` البيئة المدرسية | **`4-2-5`** | خطة للطوارئ والإخلاء والتدريب عليها بالمدرسة *(الأمن والسلامة)* |
| 5 | [`STD-06-1`](./evidence_templates/STD-06/STD-06-1/TEMPLATE.md) | `STD-06` الشراكة المجتمعية | **`1-6`** | تفعيل مجلس الآباء أو الأمهات بالمدرسة |

---

## 2. القرارات التقنية والتبسيط الهندسي المعتمد

1. **التوليد الديناميكي لملفات `.docx` الرسمية بالعربية (`RTL`):**
   - خدمة `DocxTemplateService` في Laravel تولّد ملفات `.docx` صالحة ومنسقة باتجاه عربي (`w:bidi`, `w:rtl`, `w:bidiVisual`) عبر `ZipArchive` مباشرة من ملفات `TEMPLATE.md` دون حزم خارجية إضافية.
   - نقطة النهاية [`GET /api/v1/evidences/templates/{templateCode}/download`](../school-eval-api/routes/api/evaluator.php) تُنزّل `.docx` جاهزاً للقوالب الخمسة المعتمدة (مع الإبقاء على تنزيل `.zip`/`.md` لبقية القوالب العشرة)، وتُربط بأزرار التحميل في الواجهة عبر `apiClient.get(..., { responseType: 'blob' })`.
   - تحديث مطابقة الرموز في [`evidenceTemplates.ts`](../school-eval-web/src/features/evaluation/data/evidenceTemplates.ts) لتربط المؤشرات الخمسة (`2-1-1`, `3-1-2`, `5-2-4`, `4-2-5`, `1-6`) بقوالبها الصحيحة في نافذة [`EvidenceUploader.tsx`](../school-eval-web/src/features/evaluation/components/self-evaluation/EvidenceUploader.tsx).

2. **حصر الفحص الذكي على قوالب `.docx` (وتأجيل `PDF` والصور):**
   - [`AiTextExtractor`](../school-eval-api/app/Services/AI/AiTextExtractor.php) و[`EvidenceAiInspectorService`](../school-eval-api/app/Services/AI/EvidenceAiInspectorService.php) يستخلصان النصوص من `.docx` (والمحتوى النصي) حصراً.
   - عند محاولة فحص ملف `PDF` أو صورة، يُرجع الباك إند استجابة `422` لطيفة وواضحة (*«الفحص الذكي متاح حالياً لقوالب Word (.docx) فقط.»*) دون تلويث جدول `ai_evidence_inspections` بسجلات فاشلة.

3. **ضوابط الخصوصية والحوكمة المبسطة (`BR-AI-01` / `BR-AI-02`):**
   - تمرير كافة النصوص والعناوين والأوصاف والمبررات المستخلصة عبر [`PiiSanitizer`](../school-eval-api/app/Services/AI/PiiSanitizer.php) قبل أي اتصال سحابي.
   - بما أن جميع المخرجات الخارجة نصية ومنقاة عبر `PiiSanitizer`، تم **إزالة `ConfirmationDialog` ومنطق `sessionStorage`** من الواجهة والاكتفاء بشريط التنويه الاستشاري الثابت (`BR-AI-01` و`BR-AI-02`).
   - الحفاظ التام على الفصل السلطوي: لا تعديل على `evaluation_results` إطلاقاً، والتشغيل محصور بـ `school` + `ai.use`، بينما يبقى مدير المدرسة والمشرف بوضع القراءة فقط `readOnly`.

4. **دعم بوابة Gemini المزدوج (`AI Studio` + `Vertex AI Express` + `Fallback`):**
   - [`AiGatewayService`](../school-eval-api/app/Services/AI/AiGatewayService.php) يتصل بمسار `generativelanguage.googleapis.com/v1beta` (يدعم مفاتيح `AIza` و`AQ.` معاً) باستخدام `gemini-3.5-flash-lite` كافتراضي (وإعادة المحاولة تلقائياً على `gemini-3.5-flash-lite` إن أرجع نموذج قديم `404`، وعلى `aiplatform.googleapis.com` لمفاتيح Vertex Express المحض عند `401/403`)، مع البديل المحلي الحتمي (`deterministic-fallback`) عند غياب المفتاح أو الخطأ/`429`.
   - عزل بيئة الاختبارات في [`phpunit.xml`](../school-eval-api/phpunit.xml) بـ `AI_PROVIDER=fallback` و`GEMINI_API_KEY=""`.

5. **حذف التعقيدات غير اللازمة:**
   - تم استبعاد التوسع إلى 15 قالباً و109 مؤشرات، والفحص الدفعي (`Batch`)، والـ `Queues`، والـ `Rate Limiters`؛ والاكتفاء بالفحص الفردي المتكامل على القوالب الـ 5.
