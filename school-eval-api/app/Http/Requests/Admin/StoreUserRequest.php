<?php

namespace App\Http\Requests\Admin;

use App\Models\Role;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * طلب التحقق لإنشاء حساب مستخدم جديد (UI-ADM-05).
 */
class StoreUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission('users.manage') ?? false;
    }

    public function rules(): array
    {
        return [
            'username'      => ['required', 'string', 'max:50', 'alpha_dash', 'unique:users,username'],
            'password'      => ['required', 'string', 'min:8'],
            'fullName'      => ['required', 'string', 'max:150'],
            'email'         => ['required', 'email', 'max:150', 'unique:users,email'],
            'userType'      => ['required', 'string', 'in:school,ministry,system'],
            'governorate'   => ['nullable', 'string', 'max:100'],
            'directorateId' => ['nullable', 'exists:directorates,directorate_id'],
            'schoolId'      => ['nullable', 'required_if:userType,school', 'exists:schools,school_id'],
            'ministryId'    => ['nullable', 'exists:ministries,ministry_id'],
            'roleId'        => ['required', 'integer', 'exists:roles,role_id'],
            'status'        => ['required', 'string', 'in:Active,Disabled'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $userType = $this->input('userType');
            $schoolId = $this->input('schoolId');
            $ministryId = $this->input('ministryId');
            $roleId = $this->input('roleId');

            if (!empty($schoolId) && !empty($ministryId)) {
                $validator->errors()->add('schoolId', 'لا يمكن ربط المستخدم بمدرسة ووزارة في الوقت نفسه (قيد XOR).');
            }

            if ($userType === 'school' && !empty($ministryId)) {
                $validator->errors()->add('ministryId', 'الحساب المدرسي لا يمكن ربطه بجهة وزارية.');
            }
            if ($userType === 'ministry' && !empty($schoolId)) {
                $validator->errors()->add('schoolId', 'الحساب الوزاري لا يمكن ربطه بمدرسة.');
            }
            if ($userType === 'system' && (!empty($schoolId) || !empty($ministryId))) {
                $validator->errors()->add('userType', 'حساب مدير النظام لا يجب ربطه بمدرسة أو وزارة.');
            }

            if ($roleId && $userType) {
                $role = Role::find($roleId);
                $allowedRoles = match ($userType) {
                    'school'   => ['school_evaluator', 'school_principal'],
                    'ministry' => ['ministry_supervisor', 'ministry_standards_manager'],
                    'system'   => ['admin'],
                    default    => [],
                };
                if ($role && !in_array($role->role_name, $allowedRoles, true)) {
                    $validator->errors()->add('roleId', 'الدور الوظيفي المختار لا يتوافق مع نوع الحساب (' . $userType . ').');
                }
            }
        });
    }

    public function messages(): array
    {
        return [
            'username.required'        => 'اسم المستخدم مطلوب.',
            'username.alpha_dash'      => 'اسم المستخدم يجب أن يحتوي على أحرف وأرقام وشرطات فقط.',
            'username.unique'          => 'اسم المستخدم مسجل مسبقاً في النظام.',
            'password.required'        => 'كلمة المرور مطلوبة.',
            'password.min'             => 'كلمة المرور يجب ألا تقل عن 8 أحرف.',
            'fullName.required'        => 'الاسم الكامل مطلوب.',
            'email.required'           => 'البريد الإلكتروني مطلوب.',
            'email.email'              => 'صيغة البريد الإلكتروني غير صحيحة.',
            'email.unique'             => 'البريد الإلكتروني مستخدم بالفعل.',
            'userType.required'        => 'نوع الحساب مطلوب.',
            'userType.in'              => 'نوع الحساب يجب أن يكون: school أو ministry أو system.',
            'schoolId.required_if'     => 'يجب ربط الحساب المدرسي بمدرسة محددة.',
            'schoolId.exists'          => 'المدرسة المختارة غير موجودة.',
            'ministryId.required_if'   => 'يجب ربط الحساب الوزاري بجهة وزارية.',
            'ministryId.exists'        => 'الجهة الوزارية المختارة غير موجودة.',
            'roleId.required'          => 'يجب إسناد دور وظيفي للمستخدم.',
            'roleId.exists'            => 'الدور الوظيفي المحدد غير موجود.',
            'status.in'                => 'حالة الحساب يجب أن تكون Active أو Disabled.',
        ];
    }
}
