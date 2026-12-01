# دليل الحسابات وكلمات المرور وتفاصيل المدارس — بيئة المحاكاة الشاملة (`ProductionSimulationSeeder`)

> **الفرع:** `feat/seeder-state-tests-and-fixes`  
> **المرجع المرتبط:** [PRODUCTION_SIMULATION_SEEDER_PLAN.md](./PRODUCTION_SIMULATION_SEEDER_PLAN.md)  
> **نطاق التشغيل:** بيئتا التطوير والاختبار فقط (`local` و `testing`).

---

## أولاً: كلمة المرور الموحدة لجميع الحسابات

جميع الحسابات الـ **19** المنشأة عبر `ProductionSimulationSeeder` تستخدم كلمة المرور المقروءة من متغير البيئة `SEED_DEFAULT_PASSWORD` في ملف `school-eval-api/.env`:

- **متغير البيئة المطلوب في `school-eval-api/.env`:**
  ```env
  SEED_DEFAULT_PASSWORD=ChangeMeDevPassword@2026
  ```
- **كلمة المرور للدخول (الافتراضية في `.env.example`):** `ChangeMeDevPassword@2026`

> [!IMPORTANT]
> حسابات **`ProductionSimulationSeeder`** تختلف عن الحسابات التجريبية القديمة في `UserSeeder` (`quality_belqees`, `principal_belqees`, `quality_farouq`, `principal_farouq`). عند تشغيل `migrate:fresh` مع `ProductionSimulationSeeder` يجب تسجيل الدخول بأسماء المستخدمين المذكورة في الجداول أدناه (`evaluator_school_1`..`10` وغيرها).

---

## ثانياً: الحسابات المركزية والوزارية (4 حسابات)

| الدور الوظيفي | اسم المستخدم (`username`) | البريد الإلكتروني (`email`) | كلمة المرور | الصلاحية / النطاق الجغرافي |
| :--- | :--- | :--- | :--- | :--- |
| **مدير النظام (`admin`)** | `admin` | `admin@school-eval.gov.ye` | `ChangeMeDevPassword@2026` | إدارة المدارس والمستخدمين والمديريات وسجل التدقيق والنسخ الاحتياطي (محظور من التقييم والدورات `403`). |
| **المشرف الوزاري المركزي (`ministry_supervisor`)** | `supervisor_ministry` | `supervisor@moe.gov.ye` | `ChangeMeDevPassword@2026` | `governorate = null` — يشاهد ويدير **جميع المدارس العشر** (أمانة العاصمة + محافظة تعز). |
| **المشرف الإقليمي — تعز (`ministry_supervisor`)** | `supervisor_taiz` | `supervisor.taiz@moe.gov.ye` | `ChangeMeDevPassword@2026` | `governorate = 'محافظة تعز'` — يرى **مدارس تعز الأربع فقط (4، 6، 7، 10)** ويُمنع (`403`) عن مدارس أمانة العاصمة. |
| **مسؤول المعايير الوزارية (`ministry_standards_manager`)** | `standards_manager_ministry` | `standards.manager@moe.gov.ye` | `ChangeMeDevPassword@2026` | إدارة وثيقة المعايير وورشة العمل وسجل الفروقات (`v2024.1` Archived، `v2025.1` Active، `v2026.1` Draft). |

---

## ثالثاً: مصفوفة المدارس العشر وحساباتها وسيناريو كل مدرسة (الدورة الثالثة الجارية)

| # | كود المدرسة (`identification_data`) | اسم المدرسة | المحافظة والمديرية | النوع والمرحلة | حساب المقيّم (`school_evaluator`) | حساب المدير (`school_principal`) | الحالة في الدورة 3 (`2025/2026`) وما تختبره |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | `SCH-AMANA-2026-001` | **مدرسة بلقيس الثانوية للبنات** | أمانة العاصمة — مديرية التحرير | حكومي / ثانوي (10-12) | `evaluator_school_1`<br>`evaluator.s1@school-eval.edu.ye` | `principal_school_1`<br>`principal.s1@school-eval.edu.ye` | **`Completed`** (المحاولة 1، تقرير `Final`) + خطة تحسين جارية + مذكرة إغلاق إشرافي. |
| **2** | `SCH-AMANA-2026-002` | **مدرسة أروى النموذجية للبنات** | أمانة العاصمة — مديرية الصافية | حكومي / أساسي وثانوي (1-12) | `evaluator_school_2`<br>`evaluator.s2@school-eval.edu.ye` | `principal_school_2`<br>`principal.s2@school-eval.edu.ye` | **`Completed`** (المحاولة 1، تقرير `Final`) + خطة تحسين منجزة إجراءاتُها 100% (`Done`). |
| **3** | `SCH-AMANA-2026-003` | **مدرسة بغداد الأساسية الثانوية** | أمانة العاصمة — مديرية الوحدة | حكومي / أساسي وثانوي (1-12) | `evaluator_school_3`<br>`evaluator.s3@school-eval.edu.ye` | `principal_school_3`<br>`principal.s3@school-eval.edu.ye` | **`Submitted`** (المحاولة 1 `01`، تقرير `Draft`) + **توجد** ملاحظة مراجعة داخلية من المدير (`InternalReviewNote`). |
| **4** | `SCH-TAIZ-2026-002` | **مدرسة تعز النموذجية للبنات** | محافظة تعز — مديرية القاهرة | حكومي / ثانوي (10-12) | `evaluator_school_4`<br>`evaluator.s4@school-eval.edu.ye` | *بدون حساب مدير* | **`UnderReview`** (المحاولة 3 `R2` بعد طلبَي استكمال `Resolved`) **دون** ملاحظة مدير ← يثبت أن مراجعة المدير اختيارية، ويختبر **قفل سقف 3 محاولات (`422`)**. |
| **5** | `SCH-AMANA-2026-004` | **مدارس الرشيد الحديثة الأهلية** | أمانة العاصمة — مديرية معين | أهلي / أساسي وثانوي (1-12) | `evaluator_school_5`<br>`evaluator.s5@school-eval.edu.ye` | `principal_school_5`<br>`principal.s5@school-eval.edu.ye` | **`NeedsCompletion`** (المحاولة 1، طلب `Open` مهلة `+5 أيام`) ← يضم 4 بنود تغطي صلاحيات `allowed_actions` الأربع + `SupervisionDeficiencyNote` لاختبار **القفل الجزئي (`Partial Unlock`)**. |
| **6** | `SCH-TAIZ-2026-001` | **مدرسة الفاروق الأساسية للبنين** | محافظة تعز — مديرية المظفر | حكومي / أساسي (1-9) | `evaluator_school_6`<br>`evaluator.s6@school-eval.edu.ye` | *بدون حساب مدير* | **`Submitted`** (المحاولة 2 `R1`، طلب الاستكمال `#1` بحالة `UnderReview` مع بنود `Resolved`) ← لاختبار إغلاق المراجعة أو إصدار `R2` + مقارنة تاريخية. |
| **7** | `SCH-TAIZ-2026-003` | **مدرسة السعيد الثانوية** | محافظة تعز — مديرية صالة | حكومي / ثانوي (10-12) | `evaluator_school_7`<br>`evaluator.s7@school-eval.edu.ye` | *بدون حساب مدير* | **`NeedsCompletion`** (المحاولة 2 `R1`، طلب #1 `Resolved` + طلب #2 `Open` **بمهلة منتهية `-2 يوم`**) ← يختبر المنع عند انتهاء المهلة (`422`) ثم التمديد وإعادة الرفع `R2`. |
| **8** | `SCH-AMANA-2026-005` | **مدارس الأقصى الأهلية النموذجية** | أمانة العاصمة — مديرية السبعين | أهلي / أساسي وثانوي (1-12) | `evaluator_school_8`<br>`evaluator.s8@school-eval.edu.ye` | `principal_school_8`<br>`principal.s8@school-eval.edu.ye` | **`InProgress`** (`109/109` مؤشرات مرصودة + شواهد + خطة + تقرير `Draft`) ← جاهزة 100% لاجتياز **`preflightCheck`** والرفع النهائي مباشرة. |
| **9** | `SCH-AMANA-2026-006` | **مدرسة الشهيد الكبسي الثانوية** | أمانة العاصمة — مديرية الثورة | حكومي / ثانوي (10-12) | `evaluator_school_9`<br>`evaluator.s9@school-eval.edu.ye` | *بدون حساب مدير* | **`InProgress`** (`71/109` مؤشراً ~65% + 30 شاهداً + خطة جزئية) ← لاختبار إكمال الرصد وحساب النواقص. |
| **10** | `SCH-TAIZ-2026-004` | **مدرسة النور الأساسية الثانوية** | محافظة تعز — مديرية المظفر | حكومي / أساسي وثانوي (1-12) | `evaluator_school_10`<br>`evaluator.s10@school-eval.edu.ye` | *بدون حساب مدير* | **`InProgress`** (`27/109` مؤشراً ~25% + 5 شواهد، بدون خطة) في دورة منقضٍ منها 82% ← يفعّل حالة **«متأخرة عن التسليم» (`FR-SUP-15`)**. |

> [!NOTE]
> - إجمالي المدارس: **10 مدارس** (`6` في أمانة العاصمة + `4` في محافظة تعز).
> - إجمالي المستخدمين: **19 مستخدماً** (`1` مدير نظام + `2` مشرفين + `1` مدير معايير + `10` مقيّمين + `5` مديري مدارس).

---

## رابعاً: الإصدارات المعيارية والدورات التقييمية المبذورة

### 1. الإصدارات المعيارية (`standard_versions`)
| `version_id` | رقم الإصدار (`version_no`) | الحالة (`status`) | الغرض |
| :-: | :--- | :--- | :--- |
| `1` | `v2024.1` | `Archived` | الإصدار التأسيسي الأول (مرتبط بالدورة الأولى المغلقة). |
| `2` | `v2025.1` | `Active` | الإصدار الساري المعتمد للدورتين الثانية والثالثة. |
| `3` | `v2026.1` | `Draft` | مسودة تحديث قيد الإعداد (معدّل بها مؤشران ووزنا معيارين) لاختبار ورشة المعايير وسجل الفروقات (`Diff Log`). |

### 2. الدورات التقييمية (`evaluation_cycles`)
| `cycle_id` | المسمى والعام الدراسي | الحالة | الإصدار | التواريخ النسبية | المشاركات |
| :-: | :--- | :--- | :--- | :--- | :--- |
| `1` | الدورة التأسيسية الأولى (`2023/2024`) | `Closed` | `v2024.1` | من `-12` شهر إلى `-10` أشهر | 10 مدارس (`Completed`) |
| `2` | الدورة التقييمية الثانية (`2024/2025`) | `Closed` | `v2025.1` | من `-6` أشهر إلى `-4` أشهر | 10 مدارس (`Completed`) |
| `3` | الدورة التقييمية الثالثة الجارية (`2025/2026`) | `Active` | `v2025.1` | من `-82` يوم إلى `+18` يوم (انقضاء 82%) | 10 مدارس (حسب الجدول أعلاه) |

---

## خامساً: مرجع سريع — الفرق عن حسابات `DatabaseSeeder` الافتراضية

إذا شغّل المطور `php artisan db:seed` (بدون `ProductionSimulationSeeder`)، فالحسابات التي تنشأ هي الحسابات القديمة من `UserSeeder` فقط (ولا توجد فيها مدارس 3–10 أو `supervisor_taiz`):

| الدور | `DatabaseSeeder` (القديم) | `ProductionSimulationSeeder` (المحاكاة الشاملة) |
| :--- | :--- | :--- |
| مدير النظام | `admin` | `admin` |
| المشرف المركزي | `supervisor_ministry` | `supervisor_ministry` |
| مشرف تعز الإقليمي | *(غير موجود)* | `supervisor_taiz` |
| مسؤول المعايير | `standards_manager_ministry` | `standards_manager_ministry` |
| مقيّم بلقيس (مدرسة 1) | `quality_belqees` | `evaluator_school_1` |
| مدير بلقيس (مدرسة 1) | `principal_belqees` | `principal_school_1` |
| مقيّم الفاروق (مدرسة 6 في المحاكاة) | `quality_farouq` | `evaluator_school_6` (وبقية المدارس `evaluator_school_2..10`) |
| مدير الفاروق | `principal_farouq` | *(مُلغى عمداً في مدرسة 6 لاختبار غياب المدير)* |
