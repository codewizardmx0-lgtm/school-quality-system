# الملحق (ب): قاموس البيانات الفيزيائي الكامل (`Appendix B: Complete Physical Data Dictionary`)

> **النطاق:** التوثيق الفيزيائي الكامل لجميع جداول التصميم الفيزيائي للنظام (`49` جدولاً علائقياً — تشمل `48` جدولاً نطاقياً وجدول الجلسات المخصّص `sessions` — بإجمالي `433` حقلاً و`91` قيد مفتاح أجنبي)، موزعةً على النطاقات الستة (`ERD-01` إلى `ERD-06`) ومستخرجةً من التوصيف الفيزيائي الفعلي في محرك `MySQL 8.4 (InnoDB / utf8mb4_unicode_ci)`. *(تُضاف إليها في قاعدة البيانات الفعلية `8` جداول تشغيلية وإدارية قياسية لإطار `Laravel`: `migrations`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `password_reset_tokens`, و`personal_access_tokens` ليبلغ إجمالي الجداول الفعلي **`57`** جدولاً).*

---

**جدول ب-1: الفهرس العام للجداول التصميمية الـ 49 (48 نطاقياً + جدول sessions المخصّص؛ إضافةً إلى 8 جداول لإطار Laravel = 57 جدولاً فعلياً)**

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

---

## النطاق الأول (`ERD-01`): الهوية والجهات والصلاحيات

**جدول ب-2: البنية الفيزيائية لجدول `governorates` (6 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `governorate_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمحافظة (PK) |
| `name_ar` | `VARCHAR(100)` | إلزامي (NOT NULL) | UNIQUE | اسم المحافظة الرسمي باللغة العربية (فريد) |
| `name_en` | `VARCHAR(100)` | إلزامي (NOT NULL) | لا يوجد | اسم المحافظة باللغة الإنجليزية |
| `code` | `VARCHAR(20)` | إلزامي (NOT NULL) | UNIQUE | الرمز التعريفي المختصر للمحافظة (فريد) |
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |

- قيود التفرّد (UNIQUE): `(name_ar)` ، `(code)`

**جدول ب-3: البنية الفيزيائية لجدول `directorates` (8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `directorate_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمديرية التعليمية (PK) |
| `governorate_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `governorates(governorate_id)` ON DELETE CASCADE | المحافظة التي تتبع لها المديرية (FK) |
| `name_ar` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | اسم المديرية التعليمية بالعربية (فريد ضمن المحافظة) |
| `name_en` | `VARCHAR(150)` | اختياري (NULL) | لا يوجد | اسم المديرية التعليمية بالإنجليزية |
| `code` | `VARCHAR(20)` | اختياري (NULL) | لا يوجد | الرمز المختصر للمديرية التعليمية |
| `is_active` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | حالة تفعيل المديرية في النظام (افتراضي: `true`) |
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |

- قيود التفرّد (UNIQUE): `(governorate_id, name_ar)`

**جدول ب-4: البنية الفيزيائية لجدول `schools` (18 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `school_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمدرسة (PK) |
| `school_name` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | الاسم الرسمي للمدرسة |
| `educational_stage` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | المرحلة التعليمية (ابتدائي، متوسط، ثانوي...) |
| `identification_data` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | الرقم الإحصائي أو البيانات التعريفية |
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

**جدول ب-5: البنية الفيزيائية لجدول `school_staff_metrics` (11 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لسجل إحصاءات الكادر (PK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` ON DELETE CASCADE | المدرسة المعنية بإحصاءات الكادر (FK) |
| `academic_year` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | العام الدراسي (مثل 2025/2026) |
| `total_teachers` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — إجمالي المعلمين |
| `qualified_teachers_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — المؤهلون تربوياً |
| `permanent_teachers_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — المعينون رسمياً/الثابتون |
| `matched_specialization_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — المتطابق تخصصهم مع المادة |
| `total_admin_staff` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — الكادر الإداري |
| `total_service_staff` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — الكادر الخدمي |
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |

- قيود التفرّد (UNIQUE): `(school_id, academic_year)`

**جدول ب-6: البنية الفيزيائية لجدول `school_enrollment_metrics` (12 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لسجل إحصاءات الطلبة (PK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` ON DELETE CASCADE | المدرسة المعنية بإحصاءات الطلبة والفصول (FK) |
| `academic_year` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | العام الدراسي (مثل 2025/2026) |
| `education_level` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | المرحلة (أساسي، ثانوي، ...) |
| `grade_level` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | الصف الدراسي (الأول، الثاني، ...) |
| `classes_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `1` — عدد الشعب / الفصول لهذا الصف |
| `male_students_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — عدد الطلاب الذكور |
| `female_students_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — عدد الطالبات الإناث |
| `special_needs_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — عدد ذوي الاحتياجات الخاصة |
| `talented_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `0` — عدد الطلبة الموهوبين/المبدعين |
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |

- قيود التفرّد (UNIQUE): `(school_id, academic_year, education_level, grade_level)`

**جدول ب-7: البنية الفيزيائية لجدول `school_facilities` (10 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `facility_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمرفق المدرسي (PK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` ON DELETE CASCADE | المدرسة المالكة للمرفق والتجهيز (FK) |
| `facility_type` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | نوع المرفق (classroom, science_lab, computer_lab, library, restroom, ...) |
| `name` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | اسم أو وصف المرفق |
| `count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `1` — العدد (1 للمرفق الفردي أو عدد للمرافق المتعددة كدورات المياه) |
| `is_usable` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `true` — صالح للاستخدام والتشغيل |
| `details` | `JSON` | اختياري (NULL) | لا يوجد | تفاصيل إضافية (أجهزة صالحة، شبكة، نظافة، طفايات سلامة) |
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |
| `deleted_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | الحذف اللطيف (تعطيل لا حذف) |

**جدول ب-8: البنية الفيزيائية لجدول `ministries` (3 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `ministry_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للجهة الوزارية (PK) |
| `ministry_name` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | الاسم الرسمي للجهة الوزارية |
| `description` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | وصف اختصاص الجهة الوزارية |

**جدول ب-9: البنية الفيزيائية لجدول `users` (14 حقول)**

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
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء الحساب |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للحساب |
| `governorate` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | اسم المحافظة لنطاق عمل المشرف الوزاري الجغرافي |
| `directorate_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `directorates(directorate_id)` ON DELETE SET NULL | معرّف المديرية التعليمية لنطاق المستخدم الجغرافي (FK) |
| `preferred_theme` | `VARCHAR(20)` | اختياري (NULL) | لا يوجد | السمة اللونية المفضلة لواجهة المستخدم (emerald / royal / amber-brown) (افتراضي: `null`) |

- قيود التفرّد (UNIQUE): `(username)`

**جدول ب-10: البنية الفيزيائية لجدول `roles` (3 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `role_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للدور (PK) |
| `role_name` | `VARCHAR(50)` | إلزامي (NOT NULL) | UNIQUE | اسم الدور الوظيفي - فريد |
| `description` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | وصف الدور واختصاصه |

- قيود التفرّد (UNIQUE): `(role_name)`

**جدول ب-11: البنية الفيزيائية لجدول `permissions` (4 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `permission_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للصلاحية (PK) |
| `permission_code` | `VARCHAR(50)` | إلزامي (NOT NULL) | UNIQUE | رمز الصلاحية الفريد بالإنجليزية (مثل: evaluations.create) |
| `permission_name` | `VARCHAR(100)` | إلزامي (NOT NULL) | لا يوجد | اسم الصلاحية بالعربية |
| `description` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | وصف الصلاحية |

- قيود التفرّد (UNIQUE): `(permission_code)`

**جدول ب-12: البنية الفيزيائية لجدول `user_roles` (5 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | PK / FK -> `users(user_id)` | معرّف المستخدم (جزء من المفتاح المركب وFK) |
| `role_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | PK / FK -> `roles(role_id)` | معرّف الدور (جزء من المفتاح المركب وFK) |
| `assigned_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إسناد الدور |
| `revoked_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ ووقت سحب الدور (فارغ طالما الدور نشط) |
| `active` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | حالة تفعيل الدور للمستخدم حاليًا |

**جدول ب-13: البنية الفيزيائية لجدول `role_permissions` (3 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `role_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | PK / FK -> `roles(role_id)` | معرّف الدور (جزء من المفتاح المركب وFK) |
| `permission_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | PK / FK -> `permissions(permission_id)` | معرّف الصلاحية (جزء من المفتاح المركب وFK) |
| `assigned_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت منح الصلاحية للدور |

**جدول ب-14: البنية الفيزيائية لجدول `sessions` (8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `session_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للجلسة (PK) |
| `user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | صاحب الجلسة (FK) |
| `session_token` | `VARCHAR(255)` | إلزامي (NOT NULL) | UNIQUE | رمز الجلسة أو بصمة التجزئة - فريد |
| `started_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | وقت بداية الجلسة |
| `ended_at` | `DATETIME` | اختياري (NULL) | لا يوجد | وقت نهاية الجلسة (فارغ ما دامت الجلسة جارية) |
| `active` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | هل الجلسة نشطة حاليًا |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ إنشاء سجل الجلسة |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ آخر نشاط أو تحديث للجلسة |

- قيود التفرّد (UNIQUE): `(session_token)`

## النطاق الثاني (`ERD-02`): الإطار المرجعي والإصدارات وأدوات التحقق

**جدول ب-15: البنية الفيزيائية لجدول `standard_versions` (9 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `version_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للإصدار (PK) |
| `version_no` | `VARCHAR(20)` | إلزامي (NOT NULL) | UNIQUE | رقم الإصدار المعياري الرسمي (فريد) |
| `issue_date` | `DATE` | إلزامي (NOT NULL) | لا يوجد | تاريخ إصدار الوثيقة الرسمية |
| `source_organization` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | الجهة المصدرة الرسمية |
| `source_number` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | رقم وثيقة الإقرار أو القرار |
| `source_description` | `TEXT` | اختياري (NULL) | لا يوجد | وصف المصدر وتوثيقه |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة الإصدار (Draft, Active, Retired) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء السجل |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للسجل |

- قيود التفرّد (UNIQUE): `(version_no)`

**جدول ب-16: البنية الفيزيائية لجدول `standards` (8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `standard_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمعيار الرئيس (PK) |
| `version_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `standard_versions(version_id)` | الإصدار المعياري الحاوي (FK) |
| `code` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | رمز المعيار داخل الإصدار (مثل: ST-01) |
| `name` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | اسم المعيار الرئيس |
| `description` | `TEXT` | اختياري (NULL) | لا يوجد | الوصف التفصيلي للمعيار |
| `weight` | `DECIMAL(5, 2)` | اختياري (NULL) | لا يوجد | وزن المعيار النسبي في الاحتساب |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء السجل |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للسجل |

**جدول ب-17: البنية الفيزيائية لجدول `sub_standards` (8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `sub_standard_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمعيار الفرعي (PK) |
| `standard_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `standards(standard_id)` | المعيار الرئيس الحاوي (FK) |
| `code` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | رمز المعيار الفرعي (مثل: SUB-01) |
| `name` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | اسم المعيار الفرعي |
| `description` | `TEXT` | اختياري (NULL) | لا يوجد | شرح المعيار الفرعي |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء السجل |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للسجل |
| `weight` | `DECIMAL(5, 2)` | اختياري (NULL) | لا يوجد | الوزن النسبي للمعيار الفرعي ضمن معياره الرئيسي |

**جدول ب-18: البنية الفيزيائية لجدول `indicators` (9 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `indicator_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمؤشر (PK) |
| `sub_standard_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `sub_standards(sub_standard_id)` | المعيار الفرعي الحاوي (FK) |
| `code` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | رمز المؤشر |
| `name` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | نص المؤشر الرسمي |
| `description` | `TEXT` | اختياري (NULL) | لا يوجد | شرح وتوجيهات المؤشر |
| `weight` | `DECIMAL(5, 2)` | اختياري (NULL) | لا يوجد | وزن المؤشر النسبي |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة المؤشر (Active, Inactive) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء السجل |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للسجل |

**جدول ب-19: البنية الفيزيائية لجدول `score_levels` (6 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `score_level_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لمستوى التقدير (PK) |
| `standard_version_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `standard_versions(version_id)` | الإصدار المعياري المطبق عليه السلم (FK) |
| `score_value` | `INT` | إلزامي (NOT NULL) | لا يوجد | قيمة التقدير الرقمية (0, 1, 2, 3) |
| `label` | `VARCHAR(100)` | إلزامي (NOT NULL) | لا يوجد | تسمية المستوى (ضعيف، مقبول، جيد، ممتاز...) |
| `general_description` | `TEXT` | اختياري (NULL) | لا يوجد | الوصف العام لمستوى الأداء |
| `display_order` | `INT` | إلزامي (NOT NULL) | لا يوجد | ترتيب العرض في الواجهات |

**جدول ب-20: البنية الفيزيائية لجدول `indicator_score_descriptors` (8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `descriptor_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للوصف (PK) |
| `indicator_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `indicators(indicator_id)` | المؤشر التابع له (FK) |
| `score_level_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `score_levels(score_level_id)` | مستوى الدرجة المرتبط به (FK) |
| `standard_version_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `standard_versions(version_id)` | الإصدار المعياري المرجعي (FK) |
| `label` | `VARCHAR(100)` | إلزامي (NOT NULL) | لا يوجد | عنوان أو مسمى الوصف |
| `description` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | النص الكامل للوصف التقديري الرسمي |
| `display_order` | `INT` | إلزامي (NOT NULL) | لا يوجد | ترتيب العرض في واجهة التقييم |
| `is_active` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | هل الوصف نشط ورسمي للاستخدام |

**جدول ب-21: البنية الفيزيائية لجدول `indicator_evidence_requirements` (7 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `requirement_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لمتطلب الشاهد (PK) |
| `indicator_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `indicators(indicator_id)` | المؤشر التابع له (FK) |
| `standard_version_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `standard_versions(version_id)` | الإصدار المعياري (FK) |
| `title` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | عنوان المتطلب المرجعي للشاهد |
| `description` | `TEXT` | اختياري (NULL) | لا يوجد | الشرح التفصيلي لما يجب أن يحتويه الشاهد |
| `required` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | هل إرفاق هذا الشاهد إلزامي للمؤشر |
| `display_order` | `INT` | إلزامي (NOT NULL) | لا يوجد | ترتيب العرض |

**جدول ب-22: البنية الفيزيائية لجدول `verification_tools` (7 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `tool_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لأداة التحقق (PK) |
| `name` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | اسم الأداة (مثل: بطاقة ملاحظة، استبانة، مراجعة ملف) |
| `tool_type` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | نوع الأداة وتصنيفها |
| `description` | `TEXT` | اختياري (NULL) | لا يوجد | الوصف التفصيلي للأداة وطريقة تطبيقها |
| `approved` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | هل الأداة رسمية رسميًا من الوزارة |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء السجل |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للسجل |

**جدول ب-23: البنية الفيزيائية لجدول `indicator_verification_methods` (6 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للسجل (PK) |
| `indicator_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `indicators(indicator_id)` | المؤشر المستهدف (FK) |
| `tool_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `verification_tools(tool_id)` | أداة التحقق المخصصة (FK) |
| `required` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | هل استخدام هذه الأداة إلزامي لهذا المؤشر |
| `usage_guidance` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | إرشادات وتوجيهات الاستخدام الميداني |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء السجل (لا يوجد updated_at وفق القاموس) |

## النطاق الثالث (`ERD-03`): دورات التقييم والنتائج والشواهد

**جدول ب-24: البنية الفيزيائية لجدول `evaluation_cycles` (11 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `cycle_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للدورة (PK) |
| `version_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `standard_versions(version_id)` | الإصدار المعياري الحاكم للدورة (FK) |
| `academic_year` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | العام الدراسي (مثل: 2026/2027) |
| `start_date` | `DATE` | إلزامي (NOT NULL) | لا يوجد | تاريخ بداية فترة الدورة |
| `end_date` | `DATE` | إلزامي (NOT NULL) | لا يوجد | تاريخ نهاية فترة الدورة |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة الدورة (Active, Closed - تغلق تلقائيًا بانتهاء الفترة) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء السجل |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للسجل |
| `name` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | الاسم التعريفي للدورة التقييمية المركزية |
| `scope_governorate` | `VARCHAR(100)` | اختياري (NULL) | لا يوجد | تخصيص النطاق الجغرافي للدورة بمحافظة محددة (اختياري) |
| `max_completion_days` | `SMALLINT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `14` |

**جدول ب-25: البنية الفيزيائية لجدول `cycle_participations` (4 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `cycle_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | PK / FK -> `evaluation_cycles(cycle_id)` | معرّف الدورة (جزء من المفتاح المركب وFK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | PK / FK -> `schools(school_id)` | معرّف المدرسة المشاركة (جزء من المفتاح المركب وFK) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت تسجيل المشاركة |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث |

**جدول ب-26: البنية الفيزيائية لجدول `evaluations` (8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `evaluation_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لملف التقييم (PK) |
| `cycle_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluation_cycles(cycle_id)` | الدورة التقييمية التابع لها (FK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` | المدرسة صاحبة التقييم (FK) |
| `created_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم منشئ ملف التقييم (FK) |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة ملف التقييم (InProgress, Completed) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء ملف التقييم |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للملف |
| `school_context_snapshot` | `JSON` | اختياري (NULL) | لا يوجد | لقطة مرجعية لبيانات المدرسة وكادرها وطلبتها ومرافقها وقت التقييم (JSON) |

- قيود التفرّد (UNIQUE): `(cycle_id, school_id)`

**جدول ب-27: البنية الفيزيائية لجدول `evaluation_results` (13 حقول)**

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
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء النتيجة |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تعديل للنتيجة |
| `is_excluded` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | مؤشر استبعاد نتيجة المؤشر مؤقتاً من التوصيات أو الحساب (افتراضي: `false`) |
| `excluded_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ ووقت استبعاد النتيجة عن المبادرات |

**جدول ب-28: البنية الفيزيائية لجدول `evaluation_result_verification_methods` (3 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للسجل (PK) |
| `evaluation_result_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluation_results(result_id)` | نتيجة التقييم (FK) |
| `tool_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `verification_tools(tool_id)` | أداة التحقق المستخدمة (FK) |

**جدول ب-29: البنية الفيزيائية لجدول `notes` (6 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `note_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للملاحظة (PK) |
| `result_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluation_results(result_id)` | النتيجة الموثقة بالملاحظة (FK) |
| `author_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم كاتب الملاحظة (FK) |
| `text` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | نص الملاحظة |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت كتابة الملاحظة |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تعديل للملاحظة |

**جدول ب-30: البنية الفيزيائية لجدول `school_documents` (8 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمستند (PK) |
| `school_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `schools(school_id)` | المدرسة المالكة للمستند (عزل مؤسسي) |
| `title` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | عنوان المستند |
| `document_type` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `'other'` — نوع المستند (minutes, plan, record, report, board, image, other) |
| `description` | `TEXT` | اختياري (NULL) | لا يوجد | وصف المستند |
| `created_by_user_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `users(user_id)` | المستخدم الذي أنشأ المستند |
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |

**جدول ب-31: البنية الفيزيائية لجدول `document_versions` (12 حقول)**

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
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |
| `notes` | `TEXT` | اختياري (NULL) | لا يوجد | ملاحظات توضيحية مرفقة مع نسخة الوثيقة التاريخية |

- قيود التفرّد (UNIQUE): `(school_document_id, version_no)`

**جدول ب-32: البنية الفيزيائية لجدول `evidence_links` (12 حقول)**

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
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |
| `action_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `improvement_actions(action_id)` ON DELETE SET NULL | ربط اختياري بإجراء تحسيني تنفيذي في خطة التحسين (FK) |
| `covered_requirements` | `JSON` | اختياري (NULL) | لا يوجد | قائمة معرفات متطلبات الشاهد المرجعية التي يغطيها هذا الرابط (JSON) |

- قيود التفرّد (UNIQUE): `(evaluation_id, indicator_id, document_version_id)`

**جدول ب-33: البنية الفيزيائية لجدول `attachments` (9 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `attachment_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمرفق (PK) |
| `target_type` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | نوع الكيان المرتبط (evidence_version أو report) |
| `target_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | معرّف الكيان المرتبط وفق نوعه |
| `file_name` | `VARCHAR(255)` | إلزامي (NOT NULL) | لا يوجد | الاسم الأصلي للملف المرفوع |
| `file_type` | `VARCHAR(100)` | إلزامي (NOT NULL) | لا يوجد | النوع الفعلي MIME للملف |
| `file_size` | `BIGINT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | حجم الملف بالبايت |
| `storage_uri` | `VARCHAR(500)` | إلزامي (NOT NULL) | لا يوجد | مسار التخزين الآمن خارج مسار التنفيذ العام |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ رفع الملف |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ آخر تحديث |

## النطاق الرابع (`ERD-04`): خطط التحسين وإجراءاتها

**جدول ب-34: البنية الفيزيائية لجدول `improvement_areas` (10 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `area_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لمجال التحسين (PK) |
| `result_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `evaluation_results(result_id)` | مصدر المجال: نتيجة تقييم (شرطي / FK) |
| `indicator_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `indicators(indicator_id)` | مصدر المجال: مؤشر مباشرة (شرطي / FK) |
| `name` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | اسم أو عنوان مجال التحسين |
| `description` | `TEXT` | اختياري (NULL) | لا يوجد | الوصف والتحليل لمبررات التحسين |
| `priority` | `VARCHAR(10)` | إلزامي (NOT NULL) | لا يوجد | أولوية المجال (Low, Medium, High) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء المجال |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تعديل للمجال |
| `target_score` | `TINYINT UNSIGNED` | اختياري (NULL) | لا يوجد | الدرجة المستهدفة للمجال بعد التحسين (1 إلى 3، افتراضياً 3) (افتراضي: `3`) |
| `status` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | حالة معالجة مجال التحسين (pending_action, in_progress, completed) (افتراضي: `'pending_action'`) |

- قيود الفحص (CHECK): `chk_improvement_areas_source`: `result_id IS NOT NULL OR indicator_id IS NOT NULL`

**جدول ب-35: البنية الفيزيائية لجدول `improvement_plans` (15 حقول)**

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
| `progress_description` | `TEXT` | اختياري (NULL) | لا يوجد | وصف التقدم نصيًا (بدل نسبة مئوية مفروضة) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء الخطة |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تعديل للخطة |
| `plan_type` | `VARCHAR(40)` | اختياري (NULL) | لا يوجد | نوع خطة التحسين (QualityImprovement) (افتراضي: `'QualityImprovement'`) |
| `version_number` | `TINYINT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | رقم الإصدار المتسلسل لخطة التحسين (افتراضي: `1`) |
| `parent_plan_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `improvement_plans(plan_id)` ON DELETE SET NULL | مرجع الإصدار السابق من الخطة عند الاستنساخ التطويري (FK ذاتي) |
| `version_tag` | `VARCHAR(60)` | اختياري (NULL) | لا يوجد | الوسم التعريفي لإصدار خطة التحسين |

**جدول ب-36: البنية الفيزيائية لجدول `plan_improvement_areas` (3 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `plan_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | PK / FK -> `improvement_plans(plan_id)` | معرّف الخطة (جزء من المفتاح المركب وFK) |
| `area_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | PK / FK -> `improvement_areas(area_id)` | معرّف مجال التحسين (جزء من المفتاح المركب وFK) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت الربط (لا يوجد updated_at وفق القاموس) |

**جدول ب-37: البنية الفيزيائية لجدول `improvement_actions` (15 حقول)**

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
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء الإجراء |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للإجراء |
| `completion_percentage` | `TINYINT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | نسبة الإنجاز الرقمية المساعدة للإجراء (0–100% بمضاعفات 5) (افتراضي: `0`) |
| `baseline_score` | `TINYINT UNSIGNED` | اختياري (NULL) | لا يوجد | الدرجة المسجلة للمؤشر لحظة إضافة الإجراء للخطة |
| `baseline_target_score` | `TINYINT UNSIGNED` | اختياري (NULL) | لا يوجد | الدرجة المستهدفة لحظة إضافة الإجراء للخطة |
| `baseline_gap` | `TINYINT UNSIGNED` | اختياري (NULL) | لا يوجد | الفجوة المحسوبة لحظة إضافة الإجراء للخطة |

## النطاق الخامس (`ERD-05`): المخرجات والاستكمال والتدقيق والإشعارات

**جدول ب-38: البنية الفيزيائية لجدول `reports` (5 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `report_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للتقرير (PK) |
| `evaluation_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluations(evaluation_id)` | ملف التقييم المصدر (FK) |
| `generated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت توليد التقرير |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للتقرير |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة التقرير (Draft, Final) |

**جدول ب-39: البنية الفيزيائية لجدول `evaluation_submissions` (9 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `submission_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للمحاولة (PK) |
| `report_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `reports(report_id)` | التقرير المرفوع (FK) |
| `submitted_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم المخول بالرفع (مدير المدرسة دون سواه) (FK) |
| `attempt_no` | `INT` | إلزامي (NOT NULL) | لا يوجد | رقم المحاولة المتسلسل (يبدأ من 1 ويتصاعد مع كل إعادة إرسال) |
| `submitted_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ الإرسال الفعلي (فارغ طالما الحالة مسودة Draft) |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للمحاولة |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة المخرج (Draft, Submitted, UnderReview, NeedsCompletion, Completed) |
| `tracking_code` | `VARCHAR(64)` | اختياري (NULL) | لا يوجد | رمز التتبع الموحد لمحاولة الإرسال الرسمية (مفهرس) |
| `digital_hash` | `VARCHAR(64)` | اختياري (NULL) | لا يوجد | البصمة الرقمية للتحقق من سلامة المخرج المُرسَل (SHA-256) |

- قيود التفرّد (UNIQUE): `(report_id, attempt_no)` | قيود الفحص (CHECK): `chk_submission_submitted_at`: `(status = 'Draft' AND submitted_at IS NULL) OR (status <> 'Draft' AND submitted_at IS NOT NULL)`

**جدول ب-40: البنية الفيزيائية لجدول `internal_review_notes` (6 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `note_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للملاحظة (PK) |
| `report_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `reports(report_id)` | التقرير المراجَع (FK) |
| `author_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | كاتب الملاحظة (مدير المدرسة) (FK) |
| `text` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | نص الملاحظة |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت كتابة الملاحظة |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تعديل للملاحظة |

**جدول ب-41: البنية الفيزيائية لجدول `plan_review_notes` (7 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `note_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للملاحظة (PK) |
| `plan_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `improvement_plans(plan_id)` | الخطة المراجَعة (FK) |
| `author_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | كاتب الملاحظة (مدير المدرسة) (FK) |
| `text` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | نص الملاحظة |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت كتابة الملاحظة |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تعديل للملاحظة |
| `reviewer_role` | `VARCHAR(40)` | اختياري (NULL) | لا يوجد | الدور الوظيفي لكاتب ملاحظة مراجعة الخطة (افتراضي: `'school_principal'`) |

**جدول ب-42: البنية الفيزيائية لجدول `supervisor_notes` (12 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `note_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للملاحظة (PK) |
| `submission_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `evaluation_submissions(submission_id)` ON DELETE SET NULL | محاولة الإرسال الموثَّقة بالملاحظة (FK) |
| `author_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | كاتب الملاحظة (المشرف الوزاري) (FK) |
| `text` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | نص الملاحظة الإشرافية |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت كتابة الملاحظة |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تعديل للملاحظة |
| `school_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `schools(school_id)` ON DELETE CASCADE | المدرسة المعنية بالملاحظة الإشرافية المباشرة وفق FR-SUP-16 (FK اختياري) |
| `cycle_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `evaluation_cycles(cycle_id)` ON DELETE CASCADE | الدورة التقييمية المرتبطة بالملاحظة الإشرافية (FK اختياري) |
| `completion_request_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `completion_requests(request_id)` ON DELETE SET NULL | طلب الاستكمال المرتبط بالملاحظة الإشرافية (FK اختياري) |
| `memo_type` | `VARCHAR(50)` | إلزامي (NOT NULL) | لا يوجد | تصنيف المذكرة الإشرافية (supervisor_memo أو متابعة ميدانية) (افتراضي: `'supervisor_memo'`) |
| `subject` | `VARCHAR(255)` | اختياري (NULL) | لا يوجد | موضوع أو عنوان المذكرة الإشرافية |
| `is_visible_to_school` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | تحديد إتاحة اطلاع المدرسة على الملاحظة الإشرافية (افتراضي: `true`) |

**جدول ب-43: البنية الفيزيائية لجدول `supervision_deficiency_notes` (12 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لملاحظة النقص الإشرافية (PK) |
| `evaluation_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluations(evaluation_id)` ON DELETE CASCADE | ملف التقييم المرتبط برصد النقص (FK) |
| `submission_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `evaluation_submissions(submission_id)` ON DELETE SET NULL | محاولة الإرسال التي رُصد عندها النقص (FK اختياري) |
| `indicator_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `indicators(indicator_id)` ON DELETE CASCADE | المؤشر الذي سُجِّل عليه النقص الإشرافي (FK) |
| `deficiency_category` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | التصنيف الرئيسي لسبب النقص أو عدم الكفاية |
| `supervisor_note` | `TEXT` | اختياري (NULL) | لا يوجد | نص الملاحظة التفصيلية من المشرف الوزاري حول النقص |
| `directives` | `TEXT` | اختياري (NULL) | لا يوجد | التوجيهات الإجرائية المطلوبة من المدرسة لمعالجة النقص |
| `created_by` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` ON DELETE CASCADE | المشرف الوزاري الذي سجل ملاحظة النقص (FK) |
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |
| `deficiency_categories` | `JSON` | اختياري (NULL) | لا يوجد | قائمة التصنيفات المتعددة للنقص المرصود (JSON) |
| `allowed_actions` | `JSON` | اختياري (NULL) | لا يوجد | قائمة الإجراءات المسموح للمدرسة تنفيذها أثناء فتح القفل (JSON) |

- قيود التفرّد (UNIQUE): `(evaluation_id, indicator_id)`

**جدول ب-44: البنية الفيزيائية لجدول `completion_requests` (11 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `request_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لطلب الاستكمال (PK) |
| `submission_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluation_submissions(submission_id)` | محاولة الإرسال التي صدر عنها الطلب (FK) |
| `issued_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المشرف الوزاري مُصدر الطلب (FK) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إصدار الطلب |
| `resolved_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ ووقت معالجة الطلب وإغلاقه (فارغ حتى الحل) |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للطلب |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة الطلب (Open, Resolved) |
| `completion_deadline` | `DATETIME` | اختياري (NULL) | لا يوجد | الموعد النهائي المحدد للمدرسة لاستيفاء متطلبات الاستكمال |
| `deadline_extended_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ ووقت آخر تمديد لمهلة الاستكمال |
| `deadline_extensions_count` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | عدد مرات تمديد المهلة الزمنية لطلب الاستكمال (افتراضي: `0`) |
| `notes` | `TEXT` | اختياري (NULL) | لا يوجد | ملاحظات وتوجيهات إجمالية مرفقة بطلب الاستكمال |

**جدول ب-45: البنية الفيزيائية لجدول `completion_request_items` (10 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `request_item_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لبند الاستكمال (PK) |
| `request_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `completion_requests(request_id)` | طلب الاستكمال الحاوي (FK) |
| `indicator_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `indicators(indicator_id)` | المؤشر المستهدف بالنقص (شرطي / FK) |
| `missing_description` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | وصف النقص أو عدم الوضوح المطلوب استيفاؤه |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة معالجة البند (Pending, Resolved) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء البند |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تعديل للبند |
| `evidence_link_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `evidence_links(id)` ON DELETE SET NULL | مرجع رابط الشاهد المستهدف بالاستكمال (FK اختياري) |
| `allowed_actions` | `JSON` | اختياري (NULL) | لا يوجد | الإجراءات المحددة المسموح تعديلها لهذا البند (JSON) |
| `resolution_notes` | `TEXT` | اختياري (NULL) | لا يوجد | ملاحظات المدرسة التوضيحية حول كيفية معالجة البند |

- قيود الفحص (CHECK): `chk_completion_item_indicator`: `indicator_id IS NOT NULL` *(استُبدل القيد القديم `chk_completion_item_target` في ترقية المخطط `2026_11_03_100000`)*

**جدول ب-46: البنية الفيزيائية لجدول `notifications` (10 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `notification_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للإشعار (PK) |
| `recipient_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم المستلم للإشعار (FK) |
| `title` | `VARCHAR(150)` | إلزامي (NOT NULL) | لا يوجد | عنوان الإشعار |
| `message` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | نص ومحتوى الإشعار |
| `type` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | نوع الحدث (cycle_launched, cycle_closed, completion_requested, action_due_soon, version_activated) |
| `related_entity_type` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | نوع الكيان المرتبط (completion_request, evaluation_cycle, standard_version, improvement_action) |
| `related_entity_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | لا يوجد | معرّف الكيان المرتبط |
| `is_read` | `TINYINT(1) (BOOLEAN)` | إلزامي (NOT NULL) | لا يوجد | افتراضي: `false` — هل تمت قراءة الإشعار (افتراضيًا false) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إرسال الإشعار (لا يوجد updated_at وفق القاموس) |
| `read_at` | `DATETIME` | اختياري (NULL) | لا يوجد | تاريخ ووقت القراءة الفعلي |

**جدول ب-47: البنية الفيزيائية لجدول `audit_logs` (12 حقول)**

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

## النطاق السادس (`ERD-06`): المكوّن المساعد بالذكاء الاصطناعي وفحص الشواهد

**جدول ب-48: البنية الفيزيائية لجدول `ai_analysis` (10 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `analysis_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد لعملية التحليل (PK) |
| `evaluation_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `evaluations(evaluation_id)` | ملف التقييم المحلَّل (FK) |
| `requested_by_user_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `users(user_id)` | المستخدم طالب التحليل (FK) |
| `analysis_date` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت تنفيذ عملية التحليل |
| `input_scope` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | نطاق المدخلات (results, results_and_notes) |
| `summary` | `TEXT` | اختياري (NULL) | لا يوجد | الملخص العام للتحليل |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | حالة التحليل (Pending, Completed, Failed) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء الطلب |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث لطلب التحليل |
| `ai_provider` | `VARCHAR(60)` | اختياري (NULL) | لا يوجد | اسم مزود الذكاء الاصطناعي أو المسار الاحتياطي المنفّذ للتحليل |

**جدول ب-49: البنية الفيزيائية لجدول `ai_recommendations` (11 حقول)**

| الحقل | النوع الفيزيائي | الإلزامية | القيد / المرجع | الافتراضي والوصف |
|---|---|---|---|---|
| `recommendation_id` | `INT UNSIGNED AUTO_INCREMENT` | إلزامي (NOT NULL) | PK | المعرف الفريد للتوصية (PK) |
| `analysis_id` | `INT UNSIGNED` | إلزامي (NOT NULL) | FK -> `ai_analysis(analysis_id)` | عملية التحليل المصدر (FK) |
| `improvement_action_id` | `INT UNSIGNED` | اختياري (NULL) | FK -> `improvement_actions(action_id)` | الإجراء الرسمي المدعوم (FK - يُربط بعد القبول البشري فقط) |
| `type` | `VARCHAR(30)` | إلزامي (NOT NULL) | لا يوجد | نوع المخرج المقترح (strength, improvement, recommendation, draft) |
| `title` | `VARCHAR(200)` | إلزامي (NOT NULL) | لا يوجد | عنوان التوصية |
| `description` | `TEXT` | إلزامي (NOT NULL) | لا يوجد | النص التفصيلي للتوصية |
| `priority` | `VARCHAR(10)` | إلزامي (NOT NULL) | لا يوجد | الأولوية المقترحة (Low, Medium, High) |
| `human_modifications` | `TEXT` | اختياري (NULL) | لا يوجد | نص تعديل المستخدم البشري على التوصية |
| `status` | `VARCHAR(20)` | إلزامي (NOT NULL) | لا يوجد | قرار المراجعة البشرية (PendingReview, Accepted, Modified, Ignored) |
| `created_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت إنشاء التوصية |
| `updated_at` | `DATETIME` | إلزامي (NOT NULL) | لا يوجد | تاريخ ووقت آخر تحديث للتوصية |

**جدول ب-50: البنية الفيزيائية لجدول `ai_evidence_inspections` (16 حقول)**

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
| `created_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ الإنشاء |
| `updated_at` | `TIMESTAMP` | اختياري (NULL) | لا يوجد | تاريخ آخر تحديث |
