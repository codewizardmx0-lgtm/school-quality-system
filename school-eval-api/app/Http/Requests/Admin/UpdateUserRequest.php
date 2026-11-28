<?php

namespace App\Http\Requests\Admin;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * طلب التحقق لتعديل بيانات مستخدم (UI-ADM-05).
 */
class UpdateUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission('users.manage') ?? false;
    }

    public function rules(): array
    {
        $userId = $this->route('id');

        return [
            'username'   => ['sometimes', 'required', 'string', 'max:50', 'alpha_dash', 'unique:users,username,' . $userId . ',user_id'],
            'fullName'   => ['sometimes', 'required', 'string', 'max:150'],
            'email'      => ['sometimes', 'required', 'email', 'max:150', 'unique:users,email,' . $userId . ',user_id'],
            'password'   => ['nullable', 'string', 'min:8'],
            'userType'      => ['sometimes', 'required', 'string', 'in:school,ministry,system'],
            'governorate'   => ['nullable', 'string', 'max:100'],
            'directorateId' => ['nullable', 'exists:directorates,directorate_id'],
            'schoolId'      => ['nullable', 'exists:schools,school_id'],
            'ministryId' => ['nullable', 'exists:ministries,ministry_id'],
            'roleId'     => ['nullable', 'integer', 'exists:roles,role_id'],
            'status'     => ['sometimes', 'required', 'string', 'in:Active,Disabled'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $userId = $this->route('id');
            $existingUser = $userId ? User::with('roles')->find($userId) : null;

            $userType = $this->input('userType', $existingUser?->user_type);
            $schoolId = $this->has('schoolId') ? $this->input('schoolId') : $existingUser?->school_id;
            $ministryId = $this->has('ministryId') ? $this->input('ministryId') : $existingUser?->ministry_id;
            $roleId = $this->input('roleId', $existingUser?->roles?->first()?->role_id);

            if (!empty($schoolId) && !empty($ministryId)) {
                $validator->errors()->add('schoolId', 'لا يمكن ربط المستخدم بمدرسة ووزارة في الوقت نفسه (قيد XOR).');
            }

            $userTypeChanged = $this->has('userType') && $this->input('userType') !== $existingUser?->user_type;

            if ($userType === 'school') {
                if (($userTypeChanged || $this->has('schoolId')) && empty($schoolId)) {
                    $validator->errors()->add('schoolId', 'يجب ربط الحساب المدرسي بمدرسة محددة.');
                }
                if (!empty($ministryId)) {
                    $validator->errors()->add('ministryId', 'الحساب المدرسي لا يمكن ربطه بجهة وزارية.');
                }
            } elseif ($userType === 'ministry') {
                if (($userTypeChanged || $this->has('ministryId')) && empty($ministryId)) {
                    $validator->errors()->add('ministryId', 'يجب ربط الحساب الوزاري بجهة وزارية.');
                }
                if (!empty($schoolId)) {
                    $validator->errors()->add('schoolId', 'الحساب الوزاري لا يمكن ربطه بمدرسة.');
                }
            } elseif ($userType === 'system' && (!empty($schoolId) || !empty($ministryId))) {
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
            'username.required'   => 'اسم المستخدم مطلوب.',
            'username.unique'     => 'اسم المستخدم مسجل مسبقاً بحساب آخر.',
            'username.alpha_dash' => 'اسم المستخدم يجب أن يحتوي على أحرف وأرقام وشرطات فقط.',
            'fullName.required'   => 'الاسم الكامل مطلوب.',
            'email.required'      => 'البريد الإلكتروني مطلوب.',
            'email.email'         => 'صيغة البريد الإلكتروني غير صحيحة.',
            'email.unique'        => 'البريد الإلكتروني مستخدم بالفعل بحساب آخر.',
            'password.min'        => 'كلمة المرور يجب ألا تقل عن 8 أحرف.',
            'status.in'           => 'حالة الحساب يجب أن تكون Active أو Disabled.',
        ];
    }
}
