# خطة الجاهزية الشاملة لما قبل الإطلاق الأول (Pre-Release Master Plan)

> **الفرع النشط:** `fix/e2e-audit-remediation` (دون دمج في `develop` حتى اكتمال بوابة الإطلاق)  
> **الهدف:** سد فجوات الجاهزية البرمجية، بناء ونشر «رحلة المشروع ككل» (`8 محطات`) عبر البوابات الخمس، تعميم `WorkflowStepper` في الشاشات المتصلة، توحيد نوافذ التأكيد وحفظ الشاشة، واجتياز اختبار الإطلاق الشامل.

---

## أولاً: القواعد المعمارية المعتمدة

### 1. قاعدة دور مدير المدرسة («مراجعة اختيارية غير حاجبة للرفع»)
- صلاحية الرفع النهائي للوزارة (`evaluations.submit`) محصورة بمقيّم المدرسة (`school_evaluator`).
- فحص الجاهزية المسبق (`preflightCheck` في `EvaluatorSubmissionController`) يتحقق من 4 معايير فقط:
  1. رصد تقديرات كافة المؤشرات (`scores_completed`).
  2. فهرسة وربط الشواهد (`evidence_linked`).
  3. إدراج إجراءات خطة التحسين للمؤشرات المتدنية `0–1` (`action_plan_included`).
  4. جاهزية مسودة التقرير الشامل (`draft_report_generated`).
- **لا يُشترط** إقرار أو موافقة مدير المدرسة كقفل مانع للرفع؛ تبقى ملاحظة المدير (`InternalReviewNote`) دوراً اختيارياً للمراجعة والتوجيه يظهر في المحطة `6` كوسم: `مراجعة المدير (اختياري — غير حاجب للرفع)`.

### 2. الضوابط الخمسة لمسار الاستكمال (`NeedsCompletion`)
1. **شروط الفتح:** لا يُصدر طلب الاستكمال إلا من المشرف الوزاري لتقييم مرفوع (`Submitted` / `UnderReview`)، ولا يُسمح بفتح طلب جديد مع وجود طلب `Open` قائم، وبسقف **3 محاولات تسليم إجمالية كحد أقصى** (`attempt_no <= 3`: الرفع الأول + استكمالان `R1`, `R2`).
2. **القفل الجزئي (`Partial Unlock Mode`):** عند حالة `NeedsCompletion` يُقفل التقييم العام، ويُفتح التعديل حصراً للمؤشرات الواردة في `flaggedItems` ذات الحالة `Pending` ووفق مصفوفة الصلاحيات (`allowedActions`: `review_score`, `edit_justification`, `upload_replace_evidence`, `link_improvement_plan`).
3. **قيد المهلة والتمديد:** عند انتهاء المهلة (`isExpired()`) يُمنع حل البنود وإعادة الرفع (`422`) حتى يمددها المشرف (`PATCH /completion-requests/{id}/deadline`).
4. **اكتمال البنود قبل إعادة الرفع:** يجب معالجة كافة البنود لتصبح `Resolved` قبل إعادة الرفع (`POST /completion-requests/{id}/resubmit`) التي تولّد محاولة جديدة (`attempt_no + 1`) ورمز تتبع جديداً (`R1` / `R2`).
5. **توحيد حالة `resubmit` في الباك إند:** كلا مساري إعادة الرفع (`CompletionRequestController::resubmit` و`EvaluatorSubmissionController::resubmitCompletionRequest`) يضعان حالة `CompletionRequest` على **`'UnderReview'`** عند إعادة الرفع من المدرسة، ولا تتحول إلى **`'Resolved'`** إلا عند إغلاق المشرف للمراجعة (`CompletionRequestController::close`).

---

## ثانياً: الضوابط الهندسية الأربعة المضافة

1. **توحيد `resubmit` في الباك إند وليس في العرض فقط:** مواءمة `EvaluatorSubmissionController::resubmitCompletionRequest` مع `CompletionRequestController::resubmit` على حالة `'UnderReview'` لتظهر الطلبات بدقة في لوحة متابعة المشرف (`CompletionRequestsTrackerTab`) تحت تصنيف «أُعيد رفعها للمراجعة».
2. **ثوابت الحالة الفعلية ومسمى المحطة 8 (`BR-MIN-03`):**
   - مسمى المحطة 8 هو **«إتمام المراجعة والتقارير الختامية»** (حصر مصطلح «الإقرار» لوثائق المعايير فقط).
   - احترام الثوابت الفعلية في قاعدة البيانات: جدول `evaluations` يستخدم `'InProgress'`، `'Submitted'`، `'UnderReview'`، `'NeedsCompletion'`، `'Completed'`، بينما تستخدم جداول المخرجات (`reports`, `evaluation_submissions`, `improvement_plans`) وحالة العرض المشتقة (`submissionStatus`) القيمة `'Draft'`.
3. **تأمين حفظ الشاشة (`F5`) وإعادة ضبط `PortalErrorBoundary`:**
   - مزامنة `activeScreen` مع `sessionStorage` عند كل انتقال داخلي (`onNavigate`)، ومسح القيمة المحفوظة فوراً عند تسجيل الخروج أو تغيّر الدور.
   - تمرير `key={activeScreen}` لمكوّن `PortalErrorBoundary` لتمكين المستخدم من الخروج من شاشة الخطأ بمجرد النقر على أي رابط في القائمة الجانبية.
4. **تأمين تعديل الخطة والتقرير في `NeedsCompletion` ومنع النقر المزدوج:**
   - السماح بتحديث/إضافة إجراء خطة التحسين المرتبط في وضع `NeedsCompletion` عند وجود صلاحية `link_improvement_plan` أو عند تعديل درجة مؤشر مفتوح إلى `0` أو `1`، وإعادة توليد/تحديث مسودة التقرير تلقائياً قبل `resubmit`.
   - دعم خاصية `isLoading` في `ConfirmationDialog` لتعطيل أزرار التأكيد والإلغاء والإغلاق والخلفية أثناء تنفيذ طلب الـ API.

---

## ثالثاً: خريطة الدفعات التنفيذية (Batches 1–5)

### [x] الدفعة 1: تصحيح منطق الباك إند لرحلة الدورة + توحيد `resubmit` + `BR-MIN-03` + البذور
- **1.1** تحديث `cycleSteps` الحي في `EvaluatorApiController.php` بـ 8 محطات مرتبطة بالحالات الفعلية (`InProgress` / `Draft`، `Submitted`، `UnderReview`، `NeedsCompletion`، `Completed`)، وبيانات `$completionRequest`، وملاحظة المدير الاختيارية (`InternalReviewNote`)، مع البيانات الوصفية (`stepKey`, `actorRole`, `targetScreen`, `badgeText`, `isOptional`, `completionBranch`) ومسمى المحطة 8 «إتمام المراجعة والتقارير الختامية».
- **1.2** توحيد `EvaluatorSubmissionController::resubmitCompletionRequest` مع `CompletionRequestController::resubmit` على حالة `'UnderReview'`، والسماح بتحديث إجراء خطة التحسين عند الدرجة `0`/`1` أو صلاحية `link_improvement_plan`، وتحديث مسودة التقرير تلقائياً قبل `resubmit`.
- **1.3** تنقية مصطلحات `BR-MIN-03` (إزالة لفظ «الاعتماد» الإجرائي) في الباك إند (`EvaluatorApiController.php`, `EvaluatorSubmissionController.php`, `EvaluationLockChecker.php`, `CompletionRequestController.php`) والواجهة (`EvaluatorSidebar.tsx`, `StandardsVersionsPage.tsx`, `CreateDraftModal.tsx`, `VersionRuleCallout.tsx`, `RubricLevelsGuide.tsx`, `AdoptSuggestionModal.tsx`).
- **1.4** إصلاح مهلة `CompletionRequest` في `Seeders` لتستخدم تواريخ نسبية (`now()->addDays(7)`).
- **1.5** التحقق الآلي: `php artisan test --compact` و`npx tsc --noEmit`.

### [x] الدفعة 2: بناء ونشر «رحلة المشروع ككل» (`UnifiedCycleLifecycleTracker`) + تعميم `WorkflowStepper`
- **2.1** بناء `src/components/ui/UnifiedCycleLifecycleTracker.tsx` بـ 8 محطات متصلة (الوضع الكامل + الوضع المختصر `compact`) متجاوب على `1280×800` مع تفرع الاستكمال الحي.
- **2.2** نشره في لوحات التحكم الخمس (`EvaluatorDashboard`, `SupervisionDashboardPage`, `ReviewSubmissionPage`, `StandardsVersionsPage`, `AdminDashboard`).
- **2.3** تعميم `WorkflowStepper` داخل الشاشات المتصلة (التقييم المدرسي الـ 5، معالجة الاستكمال `HandleCompletionPage` بـ 4 خطوات، هندسة المعايير، التدقيق الإشرافي) ومواءمة `useCompletionRequest.ts` مع `'UnderReview'`.
- **2.4** إصلاح استجابة وضع الجوال (`< 1024px`) في بوابتي المشرف والمعايير (القائمة الجانبية المنزلقة والشريط العلوي).

### [x] الدفعة 3: سد فجوات الجاهزية البرمجية للإطلاق الأول
- **3.1** حفظ حالة الشاشة (`F5`) في `sessionStorage` عبر البوابات الأربعة مع مسحها عند تسجيل الخروج وتغيّر الدور.
- **3.2** تعميم `PortalErrorBoundary` (`src/components/ui/PortalErrorBoundary.tsx`) مع `key={activeScreen}` في البوابات الأربعة.
- **3.3** ترقية `ConfirmationDialog` إلى مكون مشترك مع قفل `isLoading` الكامل (الأزرار + الخلفية)، واستبدال الـ 27 موضعاً لـ `alert()` و`window.confirm()`.

### [x] الدفعة 4: استكمال الفلاتر والفرز والترويسات وتنظيف البقايا + توحيد التشريح البصري للشاشات
- **4.1** استكمال `UnifiedFilterSortBar` و`PageHeader` في الشاشات المتبقية (`PlanActionFilterBar`, `AiDiscrepancyReviewTab`, `StandardsTreePage`, `CentralSchoolsStatusTab`, `SecurityAudit`).
- **4.2** معالجة قص جدول `SchoolsDirectory.tsx` على `1280×800`، وحذف الملفين غير المستخدمين (`DirectorateSidebar.tsx`, `LaunchCyclePage.tsx`).
- **4.3** تفريق بصري صارم (`WorkflowStepper` خطي متصل رفيع + `UnifiedTabs` بنمط `Underline`) وتوحيد موضع الرحلة فوق الرأس والتبويبات في جميع الشاشات بما فيها `UnifiedStandardsAssessmentPage` و`StandardVersionWorkspacePage` و`ReviewSubmissionPage` و`AuditReviewHubPage`.

### [x] الدفعة 5: التحسينات الميدانية بعد الاختبار اليدوي + التوثيق والالتزام (`Commit`)
- **5.1** إصلاحات ملاحظات الاختبار اليدوي بعد الدفعة 4:
  - إصلاح خطأ React Hooks (`Rendered more hooks`) في `ImprovementPlanPage.tsx` بنقل `useState(showCloneConfirm)` قبل `early return`.
  - إضافة شريط الرحلة `EvaluationWorkflowStepper` في شاشة «المراجعة الداخلية والختم» (`InternalReviewPage.tsx`) على غرار شاشة التدقيق.
  - إبراز عداد محاولات الاستكمال والمتبقي (`المحاولة X من 3 • متبقي Y إعادة رفع`) في الباك إند (`EvaluatorApiController`, `EvaluatorSubmissionController`) والواجهة (`UnifiedCycleLifecycleTracker`, `HandleCompletionPage`, `ReviewSubmissionPage`).
  - توسيع عرض شاشة الاستمارة والرصد (`RubricAssessmentPage.tsx`) وإزالة قيود `maxWidth` الثابتة عن 16+ صفحة لكي تتمدد بسلاسة عند التصغير (`Zoom Out`).
  - إصلاح تباين الألوان في `VersionRuleCallout.tsx` (`bg-[var(--brand-soft)]` مع `text-[var(--brand-text)]`)، وتبسيط `StandardVersionWorkspacePage.tsx` (إزالة `WorkflowStepper` المكرر وتفادي تكرار حالة الوثيقة)، وتحسين تمرير نافذة `EditScoreDescriptorsModal.tsx` و`IndicatorEditorModal.tsx`، وتوحيد ترويسة `ReviewSubmissionPage.tsx`.
- **5.2** فحوصات الكود: تم اجتياز `npx tsc --noEmit` بلا أخطاء بعد تعديلات الدفعة 5؛ أما اختبارات `php artisan test` و`vitest`/`vite build` واختبار المتصفح E2E فكانت قد اجتازت سابقاً في الدفعات 1–4 وجرى **تخطي إعادة تشغيلها في الدفعة 5 بناءً على طلب المستخدم**.
- **5.3** تحديث المرجع وتثبيت التعديلات (`git commit`) على الفرع `fix/e2e-audit-remediation` دون دمج في `develop`.

---

## رابعاً: المرحلة اللاحقة لما بعد الدمج
- **خطة البذور الشاملة (`ProductionSimulationSeeder`):** تم توثيق الخارطة الكاملة والضوابط الثمانية لتهيئة بيئة محاكاة سنة تشغيلية كاملة (3 إصدارات معيارية، 3 دورات تقييمية، 10 مدارس عبر محافظتين) في الوثيقة المستقلة [PRODUCTION_SIMULATION_SEEDER_PLAN.md](./PRODUCTION_SIMULATION_SEEDER_PLAN.md) لتنفيذها بعد الدمج وتصفير قاعدة البيانات.
