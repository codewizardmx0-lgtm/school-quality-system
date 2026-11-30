# خطة توحيد منظومة الفلاتر والفرز واستدراك الترويسات والتبويبات

**الفرع النشط:** `fix/e2e-audit-remediation`  
**الحالة:** مكتملة ومحققة برمجياً وبصرياً على دقة `1280×800`

---

## سجل التنفيذ

- [x] **المرحلة 1: نواة الفلاتر والفرز ومسار العمل**
  - إنشاء `school-eval-web/src/components/ui/UnifiedFilterSortBar.tsx` (حقل بحث مرن، زر `تصفية (N)` بـ Multi-Select Checkboxes، زر `فرز`، أزرار التبديل السريع `quickToggles` للشاشات محدودة الصفوف، و`Active Filter Chips` مع `مسح الكل`).
  - إنشاء `school-eval-web/src/components/ui/WorkflowStepper.tsx` (مخطط خطوات مدمج وتفاعلي من 5 مراحل متوافق مع `1280×800`).
- [x] **المرحلة 2: استدراك الترويسات والتبويبات ومسار الخطوات**
  - تحديث `GapAnalysisPage.tsx` لاستخدام `PageHeader` و`WorkflowStepper` و`UnifiedTabs`، وإزالة شريط الخطوات الثابت القديم من `FormulaSuggestionsSection.tsx`.
  - تحويل التبويبات المتبقية إلى `UnifiedTabs` في `ImprovementPlanPage.tsx` و`NotificationsCenter.tsx` و`SupervisionImprovementPlanTab.tsx`.
- [x] **المرحلة 3: بوابة المقيّم والمدير**
  - تطبيق `UnifiedFilterSortBar` وإصلاح العلل في `FormulaSuggestionsSection.tsx`، `AuditReviewHubPage.tsx` (مع KPI Toggle وتوليد المعايير ديناميكياً)، `PendingIndicatorsTable.tsx`، `OldEvidenceVersionsView.tsx`، `EvidenceInventoryPage.tsx` (مع KPI Toggle)، وإصلاح خلل رقاقة `filterGap` وتسمية `Pending` (لم يبدأ / معلق) في `PlanActionFilterBar.tsx`.
- [x] **المرحلة 4: بوابات الإشراف والمعايير والإدارة**
  - الإشراف: تطبيق `UnifiedFilterSortBar` ومزامنة KPI Toggle وإزالة التكرارات في `SupervisionDashboardPage.tsx` و`CompletionRequestsTrackerTab.tsx`.
  - المعايير: تطبيق `UnifiedFilterSortBar` في `StandardsVersionsPage.tsx` (مع إصلاح فرز `versionNo` رقمياً، وإصلاح النص الثابت لبطاقة المسودات وتفعيل Toggle) والوضع الخفيف (`المختلة فقط`) في `WeightsDistributionTable.tsx`.
  - الإدارة: تطبيق `UnifiedFilterSortBar` وإزالة أزرار التحديث المكررة في `UsersManagement.tsx` و`SchoolsDirectory.tsx` و`BackupArchiveTable.tsx`، وإضافة `30d` في `AuditFilterBar.tsx`.
- [x] **المرحلة 5: الاختبار والتحقق الشامل**
  - `npx tsc --noEmit` و`npm run build` (`645ms`) و`npx vitest run` (`16/16` اختباراً ناجحاً).
  - الفحص البصري والتفاعلي في المتصفح الحقيقي على دقة `1280×800` عبر البوابات الخمس مع 0 أخطاء Console و0 أخطاء `HTTP >= 400`.
