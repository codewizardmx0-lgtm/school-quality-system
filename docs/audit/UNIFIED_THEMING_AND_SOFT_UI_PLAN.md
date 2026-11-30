# دراسة وتخطيط: نظام الثيمات الموحد (3 ثيمات) وتحسين الواجهات البصرية (Soft UI & Elevation)

> **المرجع:** فرع العمل `fix/e2e-audit-remediation`  
> **النطاق:** الواجهة الأمامية (`school-eval-web`) + الباك إند (`school-eval-api`)  
> **تاريخ الاعتماد:** 2026-11-28  

---

## 1. نتائج فحص الواقع الحالي في الكود (Current State Audit)

1. **آلية عمل Tailwind والأنماط في الواجهة الأمامية (`school-eval-web`):**
   - الملف `school-eval-web/index.html` يحمّل محرك Tailwind محلياً وقت التشغيل عبر `<script src="/tailwind.js"></script>` (407,362 بايت) وليس عبر PostCSS build-time، مع خطوط Google Fonts (`Cairo` و `Tajawal`).
   - الملف `school-eval-web/src/main.tsx` يستورد `index.css` فقط (بينما `App.css` قالب Vite غير مستورد فعلياً).
   - الغالبية العظمى من مكونات النظام مبنية بأسلوب `inline style={{ ... }}` وبقيم لونية ثابتة (Hex) من `src/styles/theme.ts` و`src/styles/designTokens.ts` و`src/features/standards/styles/standards.css` (التي تستخدم `!important` بكثافة). لذا يجب استخدام **CSS Custom Properties (`var(--...)`)** داخل `index.css` وتمريرها عبر `theme.ts` و`designTokens.ts` و`standards.css`.

2. **منع التعارض مع «الوضع الداكن» الحالي (`data-theme`):**
   - الملف `src/features/auth/ProfileModal.tsx` و`src/index.css` يستخدمان السمة `data-theme="light" | "dark"` ومفتاح `localStorage` باسم `'app_theme'` فعلياً لتبديل الوضع الفاتح/الداكن.
   - **القرار المعماري:** الإبقاء على `data-theme` للسطوع (`light`/`dark`)، واستخدام سمة مستقلة **`data-brand-theme="emerald" | "royal" | "amber-brown"`** ومفتاح **`app_brand_theme`**.

3. **جرد الألوان الثابتة عبر البوابات الخمس:**
   - الأزرق والنيلي والبنفسجي: `#2563EB` (297 موضعاً في 80 ملفاً)، `#1D4ED8` (118 موضعاً في 51 ملفاً)، `#4F46E5` (71 موضعاً في 29 ملفاً)، `#1E40AF` (65 موضعاً في 37 ملفاً)، `#3B82F6` (16)، `#6366F1` (13)، `#7C3AED` (18)، `#8B5CF6` (10)، مقابل فئات Tailwind محدودة (`bg-blue-*` 10، `text-blue-*` 14، `border-blue-*` 9، `bg-purple-*`/`text-purple-*` 6).
   - الأخضر والعنبر متجذران في `theme.ts` و`designTokens.ts` (`#059669` في 411 موضعاً بـ 97 ملفاً، `#D97706` في 194 موضعاً بـ 80 ملفاً).
   - الأشرطة العلوية الأربعة (`AdminTopBar`, `EvaluatorTopBar`, `StandardsTopBar`, `SupervisionTopBar`) تحتوي على أزرق ثابت عند hover الجرس (`#EFF6FF` / `#2563EB`) وتفتقر إلى محول ثيم.
   - الشرائط الجانبية الأربعة (`AdminSidebar`, `EvaluatorSidebar`, `StandardsSidebar`, `SupervisionSidebar`) تشترك في الخلفية الداكنة `#0B0F19` وتختلف في لون العنصر النشط.
   - يوجد 85 عنصر `<select>` بدون تنسيق موحد، و13 قاعدة إخفاء scrollbar، بينما قوالب PDF في `school-eval-api/resources/views/reports/*.blade.php` تُولّد في الباك إند للطباعة الرسمية ولا تتأثر بثيم المتصفح.

4. **الباك إند (`school-eval-api`):**
   - جدول `users` (`app/Models/User.php`) يفتقر إلى عمود `preferred_theme`.
   - `UserResource.php` يرجع حقول المستخدم بصيغة `camelCase`، و`routes/api/auth_admin.php` يعرّف مسارات المصادقة تحت `/api/v1/auth`.

---

## 2. التحسينات والقرارات الهندسية المعتمدة

1. **فصل `data-brand-theme` عن `data-theme`:** لضمان عدم كسر تفضيلات الوضع الداكن/الفاتح في `ProfileModal.tsx`.
2. **تدقيق التباين اللوني (WCAG AA ≥ 4.5:1) وإضافة متغيرات `--brand-on-dark*`:** لأن `#6B4423` الداكن لا يظهر بوضوح فوق الشريط الجانبي الداكن `#0B0F19`، لذا يُستخدم `--brand-on-dark` (`#34D399`، `#60A5FA`، `#F59E0B`) للأسطح الداكنة.
3. **اتساق مسار الـ API:** إضافة `PATCH /api/v1/auth/theme` ضمن مجموعة `/auth` في `auth_admin.php` + دعم `preferredTheme` اختيارياً في `PUT /api/v1/auth/profile`. وتُترك قيمة `users.preferred_theme` في قاعدة البيانات `nullable` (`NULL` افتراضياً لتطبيق الافتراضي الذكي حسب الدور).
4. **ثبات الألوان الدلالية في الرسوم البيانية والطباعة:** تبقى مؤشرات التقييم في `InteractiveBarChart.tsx` و`StandardsMeanChart.tsx` وقوالب PDF الرسمية (`*.blade.php`) مستقلة بدلالاتها اللونية الثابتة.

---

## 3. مصفوفة المتغيرات اللونية الكاملة (CSS Tokens & Themes)

### 3.1 المتغيرات المركزية للثيمات الثلاثة (`src/index.css`)

| المتغير (CSS Variable) | الوصف الوظيفي | `emerald` (الزمردي الحكومي) | `royal` (الأزرق الملكي) | `amber-brown` (البني الترابي) |
| :--- | :--- | :---: | :---: | :---: |
| `--brand-primary` | الأزرار الأساسية، الشريط النشط، التأكيد | `#0F5C4D` | `#163A6B` | `#6B4423` |
| `--brand-primary-hover` | حالة تمرير الماوس على الأساسي | `#0B473B` | `#102B52` | `#543419` |
| `--brand-soft` | خلفيات البطاقات المميزة، hover القوائم | `#EDF7F5` | `#EEF4FB` | `#F8F3EE` |
| `--brand-soft-hover` | تظليل أعمق قليلاً للخيارات المنتقاة | `#DCF0EC` | `#DFEBFA` | `#EFE4D9` |
| `--brand-border` | حدود البطاقات النشطة والشارات | `#BBDCD5` | `#BDD1EC` | `#E0CEBC` |
| `--brand-ring` | حلقة التركيز `:focus-visible` | `rgba(15, 92, 77, 0.22)` | `rgba(22, 58, 107, 0.22)` | `rgba(107, 68, 35, 0.22)` |
| `--brand-text` | نص ملوّن واضح على خلفية بيضاء | `#0D5244` | `#143563` | `#5E3B1E` |
| `--brand-text-on-primary` | نص الأزرار الممتلئة باللون الأساسي | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| `--brand-on-dark` | أيقونة ونص العنصر النشط في الـ Sidebar الداكن | `#34D399` | `#60A5FA` | `#F59E0B` |
| `--brand-on-dark-bg` | خلفية العنصر النشط في الـ Sidebar الداكن | `rgba(16, 185, 129, 0.16)` | `rgba(59, 130, 246, 0.18)` | `rgba(245, 158, 11, 0.14)` |
| `--brand-on-dark-border` | إطار العنصر النشط في الـ Sidebar الداكن | `rgba(52, 211, 153, 0.35)` | `rgba(96, 165, 250, 0.35)` | `rgba(245, 158, 11, 0.35)` |
| `--brand-gradient` | تدرج الأزرار البارزة والشعارات | `linear-gradient(135deg, #0F5C4D, #157F6B)` | `linear-gradient(135deg, #163A6B, #1E4E8C)` | `linear-gradient(135deg, #6B4423, #8A5A32)` |

### 3.2 الألوان الدلالية الموحدة (Semantic Tokens)

| الحالة | النص `--sem-*-text` | الخلفية `--sem-*-bg` | الحدود `--sem-*-border` | الأيقونة `--sem-*-icon` |
| :--- | :---: | :---: | :---: | :---: |
| **نجاح (`success`)** | `#166534` | `#F0FDF4` | `#BBF7D0` | `#16A34A` |
| **تحذير (`warning`)** | `#9A3412` | `#FFFBEB` | `#FDE68A` | `#D97706` |
| **خطر / رفض (`danger`)** | `#991B1B` | `#FEF2F2` | `#FECACA` | `#DC2626` |
| **معلومة (`info`)** | `#1E40AF` | `#F0F7FF` | `#BFDBFE` | `#2563EB` |

### 3.3 الافتراضي الذكي حسب الدور (عند `preferredTheme === null`)

| الدور (`roleName`) | الثيم الافتراضي |
| :--- | :--- |
| `school_evaluator`, `school_principal` | `emerald` |
| `ministry_supervisor` | `royal` |
| `ministry_standards_manager` | `amber-brown` |
| `admin` / أخرى | `emerald` |

---

## 4. مواصفات التصميم المرن والعمق البصري (Soft UI & Elevation)

- **الأسطح والظلال:** خلفية الصفحة `--surface-page: #F6F8FA` مقابل أسطح البطاقات `--surface-card: #FFFFFF` بحد `rgba(15, 23, 42, 0.08)` وظل `--shadow-card: 0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.03)`، مع `--shadow-card-hover: 0 8px 20px rgba(15, 23, 42, 0.07)`.
- **الحواف الناعمة (`radii`):** أزرار وحقول `10px–12px`، بطاقات وجداول `16px`، نوافذ منبثقة (`Modals`) وأدراج `20px–22px`، قوائم منسدلة `14px` مع `box-shadow: 0 12px 30px rgba(15, 23, 42, 0.12)`.
- **العناصر القياسية:** تفعيل `accent-color: var(--brand-primary)` على عناصر الإدخال والـ 85 عنصر `<select>`، وتخصيص `:focus-visible` بحلقة `0 0 0 3px var(--brand-ring)`، وتخصيص `::selection` وشريط التمرير الرشيق (`6px`)، وإضافة `backdrop-filter: blur(6px)` على خلفيات النوافذ المنبثقة.

---

## 5. قائمة الملفات المستهدفة

### 5.1 الباك إند (`school-eval-api`)
- `database/migrations/2026_11_29_000001_add_preferred_theme_to_users_table.php` (جديد)
- `app/Models/User.php`
- `app/Http/Resources/UserResource.php`
- `app/Http/Controllers/Api/V1/AuthController.php`
- `routes/api/auth_admin.php`
- `tests/Feature/UserThemePreferenceTest.php` (جديد)

### 5.2 الواجهة الأمامية (`school-eval-web`)
- **النواة والهوية:** `src/contexts/ThemeContext.tsx` (جديد)، `src/components/ui/ThemeSwitcher.tsx` (جديد)، `src/index.css`، `src/styles/theme.ts`، `src/styles/designTokens.ts`، `src/App.tsx`، `src/features/auth/types.ts`، `src/features/admin/api/usersApi.ts`.
- **الأشرطة العلوية والجانبية (8 ملفات):** `AdminTopBar.tsx`, `EvaluatorTopBar.tsx`, `StandardsTopBar.tsx`, `SupervisionTopBar.tsx`, `AdminSidebar.tsx`, `EvaluatorSidebar.tsx`, `StandardsSidebar.tsx`, `SupervisionSidebar.tsx`.
- **المكونات المشتركة والصفحات:** `standards.css`, `ConfirmationDialog.tsx`, `ToastNotification.tsx`, `StatusBadge.tsx`, `ProfileModal.tsx`, `LoginPage.tsx`، وتنظيف الألوان الثابتة عبر صفحات البوابات (~80 ملفاً).

---

## 6. خطة التنفيذ المرحلية وحالة التتبع

- [x] **المرحلة 1 (الباك إند `school-eval-api`):** إضافة عمود `preferred_theme` (تهجير على `school_eval` و `school_eval_test`)، تحديث `User`/`UserResource`/`AuthController`، إضافة `PATCH /api/v1/auth/theme` ودعم `preferredTheme` في `PUT /api/v1/auth/profile`، كتابة اختبارات `UserThemePreferenceTest.php`، وتشغيل كامل حزمة PHPUnit (520 اختباراً / 14498 تحققاً — نجاح كامل).
- [x] **المرحلة 2 (النواة ونظام الثيمات في `school-eval-web`):** إعداد `index.css` (`data-brand-theme` و `--sem-*` و `--surface-*` و `--radius-*` و `--shadow-*` و `<select>` / `:focus-visible` / `::selection` / Scrollbar)، إنشاء `ThemeContext` و`ThemeSwitcher`، ربط `theme.ts` و`designTokens.ts` و`standards.css`، ودمج المحول في الأشرطة العلوية والجانبية الثمانية (نجاح `tsc --noEmit` و `vite build` و `vitest` بـ 16/16 اختباراً).
- [x] **المرحلة 3 (تصفية الألوان المضمنة والـ Soft UI ونقل المحول إلى `ProfileModal.tsx`):** إزالة `<ThemeSwitcher />` من الأشرطة العلوية الأربعة ودمجه داخل «تفضيلات الواجهة» في `ProfileModal.tsx` بنمط البطاقات؛ تحديث `ConfirmationDialog.tsx`، `ToastNotification.tsx`، `StatusBadge.tsx`، `UniversalNotificationsDrawer.tsx`، و`LoginPage.tsx`؛ وتصفية الألوان الثابتة عبر `127` ملفاً في البوابات (`1243` استبدالاً) مع الإبقاء على الألوان الدلالية للرسوم البيانية وقوالب PDF (نجاح `tsc --noEmit` و `vite build` و `vitest` بـ 16/16 اختباراً).
- [x] **المرحلة 4 (التحقق والاختبار الشامل وتصفية بقايا الأخضر غير الدلالي):** جرد وتصنيف بقايا الأخضر (`113` ملفاً: `969` استبدال هوية `--brand-*` و`37` استبدال دلالي `--sem-success-*`) بما في ذلك بطاقة الدورة النشطة في `EvaluatorTopBar.tsx`، التحقق البصري في المتصفح الحقيقي عبر البوابات الخمس تحت `royal` و `amber-brown` مع تأكيد ثبات الحفظ بعد إعادة التحميل (`0` بقايا خضراء غير دلالية في الـ DOM)، ونجاح `tsc --noEmit` و `vite build` و `vitest` (`16/16`) و `php artisan test --compact` (`520/520` اختباراً / `14498` تحققاً).
- [x] **جولة التطهير العميق الإضافية وإصلاح تلامس `1280×800`:** إضافة متغيرات `--brand-hero-gradient` / `--brand-hero-card` / `--brand-hero-border` وفئة `.topbar-hide-compact` في `index.css` و`theme.ts`؛ معالجة شاشات التقارير والتدرجات (`ReportsHubPage.tsx`, `DetailedReportExportModal.tsx`, `DraftReportPreview.tsx`, `CentralReportsPage.tsx` وتبويباتها، `AiDiscrepancyReviewTab.tsx`, `LoginPage.tsx`, `ResetPasswordPage.tsx`, `MaintenancePage.tsx`)؛ تنظيف درجات `Teal`/`Sky`/`Cyan`/`Dark-Indigo` وفئات `Tailwind` الصلبة في بوابة المعايير (`108` ملفات: `202` استبدال Hex/تدرج، `299` فئة Tailwind، `411` تحسين حواف ناعمة)؛ إصلاح تلامس شارات الأشرطة العلوية على عرض `1280px`؛ ونجاح `tsc --noEmit` و `vite build` (`1.01s`) و `vitest` (`16/16`).
