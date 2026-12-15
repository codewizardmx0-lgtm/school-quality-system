<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\V1\Concerns\ResolvesSupervisorScope;
use App\Http\Controllers\Controller;
use App\Http\Responses\ApiResponse;
use App\Models\AiEvidenceInspection;
use App\Models\DocumentVersion;
use App\Models\Indicator;
use App\Services\AI\AiGatewayService;
use App\Services\AI\EvidenceAiInspectorService;
use App\Services\AI\EvidenceTemplateResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * متحكم المرحلة الأولى للذكاء الاصطناعي الاستشاري (فحص الشواهد مقابل القوالب والمتطلبات).
 */
class AiInspectionController extends Controller
{
    use ResolvesSupervisorScope;

    /**
     * GET /api/v1/ai/mvp-scope
     * إرجاع النطاق التدريجي المفعل حالياً وحالة مزود الذكاء الاصطناعي.
     */
    public function mvpScope(EvidenceTemplateResolver $resolver, AiGatewayService $gateway): JsonResponse
    {
        return ApiResponse::success([
            'scope'    => $resolver->getCurrentScopeMetadata(),
            'provider' => $gateway->getStatusSummary(),
        ]);
    }

    /**
     * POST /api/v1/ai/evidences/{versionId}/inspect
     * تشغيل الفحص الاستشاري لشاهد Word (.docx) مقابل القوالب الخمسة المعتمدة ومؤشراتها.
     */
    public function inspectEvidence(
        Request $request,
        int $versionId,
        EvidenceAiInspectorService $inspector
    ): JsonResponse {
        $user = $request->user();
        if (!$user) {
            return ApiResponse::unauthorized();
        }

        // فصل السلطات: منع مسؤول النظام ومدير المعايير والمشرف من تشغيل الفحص على ملفات المدرسة
        if ($user->user_type !== 'school' || !$user->hasPermission('ai.use')) {
            return ApiResponse::forbidden('غير مصرح بتشغيل الفحص الذكي للشواهد.');
        }

        $validator = Validator::make($request->all(), [
            'indicatorId' => 'nullable|integer|exists:indicators,indicator_id',
            'templateId'  => 'nullable|string|max:30',
            'force'       => 'nullable|boolean',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $version = DocumentVersion::with(['document', 'school', 'evidenceLinks.indicator'])->find($versionId);
        if (!$version || (int) $version->school_id !== (int) $user->school_id) {
            return ApiResponse::notFound('نسخة الشاهد المطلوبة غير موجودة.');
        }

        $indicator = $request->filled('indicatorId')
            ? Indicator::find((int) $request->input('indicatorId'))
            : null;

        try {
            $inspection = $inspector->inspectVersion(
                $version,
                $user,
                $indicator,
                $request->input('templateId'),
                (bool) $request->boolean('force', false)
            );
        } catch (ValidationException $e) {
            return ApiResponse::unprocessable(
                collect($e->errors())->flatten()->first() ?: 'المؤشر أو القالب خارج النطاق المفعّل حالياً.',
                $e->errors()
            );
        }

        return ApiResponse::created(
            $inspector->formatInspectionResponse($inspection),
            'تم إتمام الفحص الاستشاري للشاهد وحفظ النتيجة بنجاح.'
        );
    }

    /**
     * GET /api/v1/ai/evidences/{versionId}/inspection
     * استعراض أحدث نتيجة فحص ذكي محفوظة للشاهد (للمدرسة ولمشرفها ضمن النطاق بوضع القراءة).
     */
    public function showEvidenceInspection(
        Request $request,
        int $versionId,
        EvidenceAiInspectorService $inspector
    ): JsonResponse {
        $user = $request->user();
        if (!$user) {
            return ApiResponse::unauthorized();
        }

        $version = DocumentVersion::with('school')->find($versionId);
        if (!$version) {
            return ApiResponse::notFound('نسخة الشاهد المطلوبة غير موجودة.');
        }

        if ($user->user_type === 'school') {
            if ((int) $version->school_id !== (int) $user->school_id) {
                return ApiResponse::notFound('نسخة الشاهد المطلوبة غير موجودة.');
            }
        } elseif ($user->hasRole('ministry_supervisor')) {
            if ($denied = $this->ensureSchoolInSupervisorScope($user, $version->school)) {
                return $denied;
            }
        } else {
            return ApiResponse::forbidden('غير مصرح بالاطلاع على نتائج فحص الشاهد.');
        }

        $inspection = AiEvidenceInspection::where('document_version_id', $version->id)
            ->orderByDesc('inspection_id')
            ->first();

        if (!$inspection) {
            return ApiResponse::success(null, 'لم يتم فحص هذه النسخة بالذكاء الاصطناعي بعد.');
        }

        return ApiResponse::success($inspector->formatInspectionResponse($inspection));
    }

    /**
     * GET /api/v1/ai/evidences/{versionId}/readiness
     * فحص جاهزية الشاهد المسبق (هل سيعمل عبر Gemini أم حارس القالب الفارغ أم خارج النطاق).
     */
    public function checkReadiness(
        Request $request,
        int $versionId,
        EvidenceAiInspectorService $inspector
    ): JsonResponse {
        $user = $request->user();
        if (!$user) {
            return ApiResponse::unauthorized();
        }

        $version = DocumentVersion::with(['document', 'evidenceLinks.indicator'])->find($versionId);
        if (!$version) {
            return ApiResponse::notFound('نسخة الشاهد المطلوبة غير موجودة.');
        }

        if ($user->user_type === 'school' && (int) $version->school_id !== (int) $user->school_id) {
            return ApiResponse::notFound('نسخة الشاهد المطلوبة غير موجودة.');
        } elseif ($user->hasRole('ministry_supervisor')) {
            if ($denied = $this->ensureSchoolInSupervisorScope($user, $version->school)) {
                return $denied;
            }
        } elseif ($user->user_type !== 'school') {
            return ApiResponse::forbidden('غير مصرح بفحص جاهزية الشاهد.');
        }

        return ApiResponse::success(
            $inspector->assessReadiness($version, $request->query('templateId'))
        );
    }
}
