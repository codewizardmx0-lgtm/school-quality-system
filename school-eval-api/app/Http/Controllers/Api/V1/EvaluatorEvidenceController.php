<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\V1\Concerns\ResolvesEvaluatorContext;
use App\Http\Controllers\Controller;
use App\Http\Responses\ApiResponse;
use App\Models\AiEvidenceInspection;
use App\Models\DocumentVersion;
use App\Models\EvaluationCycle;
use App\Models\EvaluationResult;
use App\Models\EvidenceLink;
use App\Models\Indicator;
use App\Models\IndicatorEvidenceRequirement;
use App\Models\School;
use App\Models\SchoolDocument;
use App\Models\StandardVersion;
use App\Models\User;
use App\Services\AI\DocxTemplateService;
use App\Services\AI\EvidenceAiInspectorService;
use App\Services\AI\EvidenceTemplateResolver;
use App\Services\EvaluationLockChecker;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

/**
 * متحكم إدارة الشواهد والأدلة ونسخ الوثائق والروابط المتعددة في بوابة المقيّم.
 */
class EvaluatorEvidenceController extends Controller
{
    use ResolvesEvaluatorContext;

    /**
     * POST /api/v1/evidences/upload
     * Multipart file upload (versioned evidence)
     */
    public function uploadEvidence(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'file'          => 'required|file|max:25600|mimes:pdf,png,jpg,jpeg,docx,xlsx',
            'title'         => 'nullable|string|max:255',
            'documentType'  => 'nullable|string|in:evidence,minutes,plan,record,report,board,image,other',
            'document_type' => 'nullable|string|in:evidence,minutes,plan,record,report,board,image,other',
            'description'   => 'nullable|string|max:2000',
            'justification' => 'nullable|string|max:1000',
            'indicatorId'   => 'nullable|integer',
            'actionId'      => 'nullable|integer',
            'notes'         => 'nullable|string',
            'documentId'    => 'nullable|integer',
        ], [
            'file.required' => 'الملف مطلوب.',
            'file.max'      => 'حجم الملف يتجاوز الحد الأقصى المسموح (25 ميجابايت).',
            'file.mimes'    => 'نوع الملف غير مسموح. الأنواع المسموحة: pdf, png, jpg, jpeg, docx, xlsx.',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $user = $request->user();
        if ($user && !$user->hasPermission('evidence.manage')) {
            return ApiResponse::forbidden('ليس لديك صلاحية رفع أو تعديل الشواهد. هذه الصلاحية محصورة بمقيم المدرسة.');
        }

        $evaluation = $this->getActiveEvaluation($request);
        $generalLock = EvaluationLockChecker::checkEvaluationGeneralStatus($evaluation);
        if (!$generalLock['allowed'] && !$generalLock['isNeedsCompletion']) {
            return ApiResponse::error($generalLock['reason'] ?? 'لا يمكن رفع شواهد على ملف تقييم مقفل أو دورة مغلقة (للقراءة فقط).', 422);
        }

        if ($generalLock['isNeedsCompletion']) {
            if ($request->filled('indicatorId')) {
                $evCheck = EvaluationLockChecker::canModifyEvidenceLink($evaluation, (int) $request->input('indicatorId'), null, 'upload_replace_evidence');
                if (!$evCheck['allowed']) {
                    return ApiResponse::error($evCheck['message'] ?? 'غير مصرح برفع شاهد لهذا المؤشر أثناء الاستكمال.', 422);
                }
            } elseif ($request->filled('documentId')) {
                $docVerIds = DocumentVersion::where('school_document_id', (int) $request->input('documentId'))->pluck('id');
                $linkedIndicators = EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)
                    ->whereIn('document_version_id', $docVerIds)
                    ->pluck('indicator_id')
                    ->filter()
                    ->unique();
                $anyAllowed = $linkedIndicators->contains(function ($indId) use ($evaluation) {
                    return EvaluationLockChecker::canModifyEvidenceLink($evaluation, (int) $indId, null, 'upload_replace_evidence')['allowed'];
                });
                if (!$anyAllowed) {
                    return ApiResponse::error('غير مصرح باستبدال هذا الشاهد لأنه غير مرتبط بمؤشر مفتوح بصلاحية رفع/استبدال الشواهد في طلب الاستكمال.', 422);
                }
            } else {
                return ApiResponse::error('أثناء طلب الاستكمال، يجب ربط الشاهد المرفوع بمؤشر مشمول بصلاحية رفع الشواهد.', 422);
            }
        }
        $schoolId = $evaluation->school_id;
        $uploadedFile = $request->file('file');

        $originalName = $uploadedFile->getClientOriginalName();
        $mimeType = $uploadedFile->getClientMimeType();
        $fileSize = $uploadedFile->getSize();
        $storageName = Str::uuid()->toString() . '.' . $uploadedFile->getClientOriginalExtension();
        $storedPath = $uploadedFile->storeAs('evidences/' . $schoolId, $storageName, 'local');

        $docId = $request->input('documentId');
        if ($docId) {
            $document = SchoolDocument::where('school_id', $schoolId)->where('id', $docId)->first();
            if (!$document) {
                return ApiResponse::notFound('المستند المطلوب استبداله غير موجود.');
            }
            $updateData = [];
            if ($request->filled('title')) {
                $updateData['title'] = $request->input('title');
            }
            if ($request->filled('description')) {
                $updateData['description'] = $request->input('description');
            }
            if ($request->filled('documentType') || $request->filled('document_type')) {
                $updateData['document_type'] = $request->input('documentType') ?: $request->input('document_type');
            }
            if (!empty($updateData)) {
                $document->update($updateData);
            }
        } else {
            $title = $request->input('title') ?: pathinfo($originalName, PATHINFO_FILENAME);
            $documentType = $request->input('documentType') ?: $request->input('document_type', 'evidence');
            $description = $request->input('description');
            $document = SchoolDocument::create([
                'school_id'          => $schoolId,
                'title'              => $title,
                'document_type'      => $documentType,
                'description'        => $description,
                'created_by_user_id' => $user?->user_id ?? 1,
            ]);
        }

        $previousVersions = DocumentVersion::where('school_document_id', $document->id)->get();
        $latestVersion = $previousVersions->max('version_no') ?? 0;
        $newVersionNumber = $latestVersion + 1;

        DocumentVersion::where('school_document_id', $document->id)->update(['is_current' => false]);

        $versionNotes = $request->input('notes');
        if (empty($versionNotes) && $newVersionNumber > 1) {
            $versionNotes = "نسخة محدثة (الإصدار {$newVersionNumber})";
        }

        $docVersion = DocumentVersion::create([
            'school_id'          => $schoolId,
            'school_document_id' => $document->id,
            'version_no'         => $newVersionNumber,
            'is_current'         => true,
            'storage_uri'        => $storedPath,
            'file_name'          => $originalName,
            'mime_type'          => $mimeType,
            'file_size'          => $fileSize,
            'notes'              => $versionNotes,
        ]);

        $previousVersionIds = $previousVersions->pluck('id')->filter()->all();
        if (!empty($previousVersionIds)) {
            EvidenceLink::whereIn('document_version_id', $previousVersionIds)
                ->update(['document_version_id' => $docVersion->id]);
        }

        $linkId = null;
        $coveredReqs = null;
        if ($request->filled('coveredRequirements')) {
            $rawCovered = $request->input('coveredRequirements');
            if (is_string($rawCovered)) {
                $decoded = json_decode($rawCovered, true);
                $rawCovered = is_array($decoded) ? $decoded : [];
            }
            if (is_array($rawCovered)) {
                $coveredReqs = array_values(array_unique(array_map('intval', array_filter($rawCovered, fn ($v) => is_numeric($v)))));
            }
        }

        if ($request->filled('indicatorId')) {
            $indicatorId = (int) $request->input('indicatorId');
            $existingLink = EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)
                ->where('indicator_id', $indicatorId)
                ->where('document_version_id', $docVersion->id)
                ->first();

            if ($existingLink) {
                $linkUpdates = [];
                if ($coveredReqs !== null) {
                    $linkUpdates['covered_requirements'] = $coveredReqs;
                }
                if ($request->filled('justification')) {
                    $linkUpdates['justification'] = $request->input('justification');
                }
                if (!empty($linkUpdates)) {
                    $existingLink->update($linkUpdates);
                }
                $linkId = $existingLink->id;
            } else {
                $link = EvidenceLink::create([
                    'school_id'            => $schoolId,
                    'evaluation_id'        => $evaluation->evaluation_id,
                    'indicator_id'         => $indicatorId,
                    'document_version_id'  => $docVersion->id,
                    'action_id'            => $request->input('actionId'),
                    'justification'        => $request->input('justification') ?: $request->input('notes', ''),
                    'covered_requirements' => $coveredReqs ?? [],
                    'status'               => 'completed',
                ]);
                $linkId = $link->id;
            }
        }

        $allLinks = EvidenceLink::where('document_version_id', $docVersion->id)
            ->where('evaluation_id', $evaluation->evaluation_id)
            ->with(['indicator.subStandard.standard'])
            ->get();

        $linkedIndicators = $allLinks->map(fn ($l) => [
            'linkId'              => (int) $l->id,
            'indicatorId'         => (int) $l->indicator_id,
            'indicatorCode'       => $l->indicator?->code ?? '',
            'indicatorTitle'      => $l->indicator?->name ?? '',
            'standardId'          => $l->indicator?->subStandard?->standard?->standard_id,
            'standardCode'        => $l->indicator?->subStandard?->standard?->code ?? '',
            'standardName'        => $l->indicator?->subStandard?->standard?->name ?? '',
            'justification'       => $l->justification ?? '',
            'coveredRequirements' => $l->covered_requirements ?? [],
        ])->values()->all();

        $firstLink = $allLinks->first();
        $isUnlinked = ($allLinks->isEmpty());

        return ApiResponse::created([
            'documentId'          => (int) $document->id,
            'versionId'           => (int) $docVersion->id,
            'linkId'              => $linkId ?? $firstLink?->id,
            'title'               => $document->title,
            'fileName'            => $originalName,
            'fileSize'            => $fileSize,
            'mimeType'            => $mimeType,
            'versionNumber'       => $newVersionNumber,
            'isUnlinked'          => $isUnlinked,
            'indicatorId'         => $firstLink?->indicator_id,
            'standardCode'        => $firstLink?->indicator?->subStandard?->standard?->code ?? 'UNLINKED',
            'standardName'        => $firstLink?->indicator?->subStandard?->standard?->name ?? 'مستودع المدرسة (غير مرتبط)',
            'indicatorCode'       => $firstLink?->indicator?->code ?? 'غير مرتبط',
            'indicatorTitle'      => $firstLink?->indicator?->name ?? 'غير مرتبط بأي مؤشر',
            'linkedIndicators'    => $linkedIndicators,
            'coveredRequirements' => $coveredReqs ?? $firstLink?->covered_requirements ?? [],
            'uploadedAt'          => $docVersion->created_at?->toIso8601String(),
        ], 'تم رفع المستند وتوثيقه كشاهد معياري بنجاح');
    }

    /**
     * GET /api/v1/evidences/documents/{documentId}/versions
     * استرجاع سجل الإصدارات التاريخية للمستند
     */
    public function getDocumentVersions(Request $request, int $documentId): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);
        $schoolId = $evaluation->school_id;

        $document = SchoolDocument::where('school_id', $schoolId)->where('id', $documentId)->first();
        if (!$document) {
            return ApiResponse::notFound('المستند غير موجود.');
        }

        $versions = DocumentVersion::where('school_document_id', $document->id)
            ->orderBy('version_no', 'desc')
            ->get();

        $data = $versions->map(function (DocumentVersion $ver) use ($document) {
            return [
                'versionId'   => (int) $ver->id,
                'documentId'  => (int) $document->id,
                'versionNo'   => (int) $ver->version_no,
                'isCurrent'   => (bool) $ver->is_current,
                'fileName'    => $ver->file_name,
                'fileSize'    => (int) $ver->file_size,
                'mimeType'    => $ver->mime_type,
                'notes'       => $ver->notes ?: ($ver->is_current ? 'النسخة المعتمدة الحالية' : 'نسخة أرشيفية سابقة'),
                'createdAt'   => $ver->created_at?->toIso8601String(),
                'downloadUrl' => route('api.v1.document-versions.download', ['versionId' => $ver->id]),
            ];
        });

        return ApiResponse::success([
            'document' => [
                'id'            => (int) $document->id,
                'title'         => $document->title,
                'documentType'  => $document->document_type,
                'description'   => $document->description,
                'totalVersions' => $versions->count(),
            ],
            'versions' => $data,
        ], 'تم جلب سجل إصدارات المستند بنجاح');
    }

    /**
     * GET /api/v1/evidences/versions-archive
     * استرجاع السجل الأرشيفي الشامل لكافة الوثائق وإصداراتها التاريخية
     */
    public function getVersionsArchive(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);
        $schoolId = $evaluation->school_id;

        $documents = SchoolDocument::where('school_id', $schoolId)
            ->with(['versions' => fn ($q) => $q->orderBy('version_no', 'desc'), 'creator'])
            ->orderBy('id', 'desc')
            ->get();

        $archive = $documents->map(function (SchoolDocument $doc) use ($evaluation) {
            $currentVer = $doc->versions->firstWhere('is_current', true);
            $historicalVers = $doc->versions->where('is_current', false)->values();

            $activeLinks = $currentVer
                ? EvidenceLink::where('document_version_id', $currentVer->id)
                    ->where('evaluation_id', $evaluation->evaluation_id)
                    ->with('indicator')
                    ->get()
                : collect();

            $docType = $doc->document_type ?? 'evidence';
            $docTypeArabic = match ($docType) {
                'minutes' => 'محضر اجتماع',
                'plan'    => 'خطة تشغيلية',
                'record'  => 'سجل توثيقي',
                'report'  => 'تقرير إنجاز',
                'board'   => 'لوحة حائطية/بيانية',
                'image'   => 'صورة ميدانية',
                default   => 'شاهد توثيقي',
            };

            return [
                'documentId'         => (int) $doc->id,
                'title'              => $doc->title,
                'documentType'       => $docType,
                'documentTypeArabic' => $docTypeArabic,
                'description'        => $doc->description ?? '',
                'totalVersionsCount' => $doc->versions->count(),
                'activeLinksCount'   => $activeLinks->count(),
                'linkedIndicators'   => $activeLinks->map(fn ($l) => [
                    'indicatorId'    => (int) $l->indicator_id,
                    'indicatorCode'  => $l->indicator?->code ?? '',
                    'indicatorTitle' => $l->indicator?->name ?? '',
                ])->values()->all(),
                'currentVersion' => $currentVer ? [
                    'versionId'     => (int) $currentVer->id,
                    'versionNo'     => (int) $currentVer->version_no,
                    'fileName'      => $currentVer->file_name,
                    'fileSize'      => (int) $currentVer->file_size,
                    'formattedSize' => round($currentVer->file_size / (1024 * 1024), 2) . ' MB',
                    'notes'         => $currentVer->notes ?: 'النسخة المعتمدة الحالية',
                    'createdAt'     => $currentVer->created_at?->toIso8601String(),
                    'downloadUrl'   => route('api.v1.document-versions.download', ['versionId' => $currentVer->id]),
                ] : null,
                'historicalVersions' => $historicalVers->map(function (DocumentVersion $ver) {
                    $isPruned = empty($ver->storage_uri) || (int) $ver->file_size === 0 || str_contains($ver->notes ?? '', 'تم شطب الملف الفيزيائي');
                    return [
                        'versionId'     => (int) $ver->id,
                        'versionNo'     => (int) $ver->version_no,
                        'fileName'      => $ver->file_name,
                        'fileSize'      => (int) $ver->file_size,
                        'formattedSize' => round($ver->file_size / (1024 * 1024), 2) . ' MB',
                        'notes'         => $ver->notes ?: 'نسخة أرشيفية سابقة',
                        'createdAt'     => $ver->created_at?->toIso8601String(),
                        'isFilePruned'  => $isPruned,
                        'downloadUrl'   => $isPruned ? null : route('api.v1.document-versions.download', ['versionId' => $ver->id]),
                    ];
                })->all(),
            ];
        });

        $totalVersions = DocumentVersion::where('school_id', $schoolId)->count();
        $prunedVersionsCount = DocumentVersion::where('school_id', $schoolId)
            ->where(function ($q) {
                $q->whereNull('storage_uri')
                  ->orWhere('storage_uri', '')
                  ->orWhere('file_size', 0)
                  ->orWhere('notes', 'like', '%تم شطب الملف الفيزيائي%');
            })->count();

        return ApiResponse::success([
            'archiveStats' => [
                'totalDocuments'          => $documents->count(),
                'totalVersions'           => $totalVersions,
                'historicalVersionsCount' => max(0, $totalVersions - $documents->count()),
                'prunedVersionsCount'     => $prunedVersionsCount,
            ],
            'documents' => $archive,
        ], 'تم جلب سجل أرشيف الإصدارات بنجاح');
    }

    /**
     * DELETE /api/v1/evidences/versions/{versionId}/file
     * حذف الملف الفيزيائي للإصدار القديم مع الحفاظ على سجل الأرشيف
     */
    public function pruneVersionPhysicalFile(Request $request, int $versionId): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);
        $lockStatus = EvaluationLockChecker::checkEvaluationGeneralStatus($evaluation);
        if (!$lockStatus['allowed']) {
            return ApiResponse::error($lockStatus['reason'] ?? 'لا يمكن حذف الشواهد في تقييم مقفل أو قيد الاستكمال.', 422);
        }
        $schoolId = $evaluation->school_id;

        $user = $request->user();
        if ($user && !$user->hasPermission('evidence.manage') && !$user->hasPermission('evaluations.edit')) {
            return ApiResponse::forbidden('غير مصرح لك بإدارة وحذف ملفات الشواهد.');
        }

        $lockStatus = EvaluationLockChecker::checkEvaluationGeneralStatus($evaluation);
        if (!$lockStatus['allowed']) {
            return ApiResponse::error($lockStatus['reason'] ?? 'لا يمكن حذف ملفات الشواهد في تقييم مقفل أو قيد الاستكمال.', 422);
        }

        $version = DocumentVersion::where('id', $versionId)
            ->where('school_id', $schoolId)
            ->first();

        if (!$version) {
            return ApiResponse::notFound('إصدار الشاهد المطلوب غير موجود.');
        }

        if ($version->is_current) {
            return ApiResponse::validationError([
                'version' => ['لا يمكن حذف الملف الفيزيائي للإصدار المعتمد الحالي للشاهد. يُسمح فقط بتفريغ ملفات الإصدارات الأرشيفية السابقة.'],
            ], 'لا يمكن حذف الملف الفيزيائي للإصدار المعتمد الحالي.');
        }

        if ($version->storage_uri && Storage::disk('local')->exists($version->storage_uri)) {
            Storage::disk('local')->delete($version->storage_uri);
        }

        $noteNotice = '[تم شطب الملف الفيزيائي لتوفير المساحة - الأرشيف محفوظ]';
        $currentNotes = $version->notes ?: '';
        $updatedNotes = !str_contains($currentNotes, 'تم شطب الملف الفيزيائي')
            ? trim($currentNotes . ' ' . $noteNotice)
            : $currentNotes;

        $version->update([
            'storage_uri' => '',
            'file_size'   => 0,
            'notes'       => $updatedNotes,
        ]);

        return ApiResponse::success([
            'versionId'    => (int) $version->id,
            'versionNo'    => (int) $version->version_no,
            'notes'        => $version->notes,
            'fileSize'     => 0,
            'isFilePruned' => true,
        ], 'تم حذف الملف الفيزيائي للنسخة السابقة بنجاح مع الحفاظ على سجل الأرشيف.');
    }

    /**
     * PATCH /api/v1/evidence-links/{id}/covered-requirements
     * Update mandatory requirements covered by an existing evidence link
     */
    public function updateLinkCoveredRequirements(Request $request, int $linkId): JsonResponse
    {
        $user = $request->user();
        if ($user && !$user->hasPermission('evidence.manage')) {
            return ApiResponse::forbidden('ليس لديك صلاحية تعديل تغطية الشواهد.');
        }

        $evaluation = $this->getActiveEvaluation($request);
        $link = EvidenceLink::where('id', $linkId)
            ->where('evaluation_id', $evaluation->evaluation_id)
            ->where('school_id', $evaluation->school_id)
            ->first();

        if (!$link) {
            return ApiResponse::notFound('رابط الشاهد المطلوب غير موجود ضمن هذا التقييم.');
        }

        $evCheck = EvaluationLockChecker::canModifyEvidenceLink($evaluation, (int) $link->indicator_id, (int) $link->id, 'upload_replace_evidence');
        if (!$evCheck['allowed']) {
            return ApiResponse::error($evCheck['message'] ?? 'لا يمكن تعديل تغطية الشواهد لأن ملف التقييم مقفل.', 422);
        }

        $validator = Validator::make($request->all(), [
            'coveredRequirements'   => 'required|array',
            'coveredRequirements.*' => 'integer',
        ], [
            'coveredRequirements.required' => 'يرجى تحديد المتطلبات المغطاة.',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $mandatoryIds = IndicatorEvidenceRequirement::where('indicator_id', $link->indicator_id)
            ->where('required', true)
            ->pluck('requirement_id')
            ->map(fn ($id) => (int) $id)
            ->all();

        $requestedIds = array_map('intval', $request->input('coveredRequirements', []));
        $validCovered = array_values(array_unique(array_intersect($requestedIds, $mandatoryIds)));

        $link->covered_requirements = $validCovered;
        $link->save();

        return ApiResponse::success([
            'linkId'              => $link->id,
            'coveredRequirements' => $validCovered,
        ], 'تم تحديث تغطية متطلبات الشاهد بنجاح.');
    }

    /**
     * GET /api/v1/evidences
     * Filter repository evidences with metadata
     */
    public function getEvidences(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);
        $schoolId = $evaluation->school_id;

        $standardFilter = $request->query('standardId');
        $formatFilter = $request->query('format');

        $query = DocumentVersion::with(['document.creator', 'evidenceLinks.indicator.subStandard.standard'])
            ->whereHas('document', function ($q) use ($schoolId) {
                $q->where('school_id', $schoolId);
            })
            ->where('is_current', true);

        if ($formatFilter) {
            $query->where('mime_type', 'like', '%' . $formatFilter . '%');
        }

        if ($standardFilter) {
            $query->whereHas('evidenceLinks.indicator.subStandard.standard', function ($q) use ($standardFilter) {
                if (is_numeric($standardFilter)) {
                    $q->where('standard_id', (int) $standardFilter);
                } else {
                    $q->where('code', $standardFilter)->orWhere('name', 'like', '%' . $standardFilter . '%');
                }
            });
        }

        $versions = $query->orderBy('id', 'desc')->get();

        $versionIds = $versions->pluck('id')->all();
        $inspectionsByVersion = !empty($versionIds)
            ? AiEvidenceInspection::where('school_id', $schoolId)
                ->whereIn('document_version_id', $versionIds)
                ->orderByDesc('inspection_id')
                ->get()
                ->unique('document_version_id')
                ->keyBy('document_version_id')
            : collect();
        $templateResolver = app(EvidenceTemplateResolver::class);
        $aiInspector = app(EvidenceAiInspectorService::class);
        $scoresByIndicator = EvaluationResult::where('evaluation_id', $evaluation->evaluation_id)
            ->pluck('score', 'indicator_id');

        $evidencesList = $versions->map(function ($ver) use ($evaluation, $inspectionsByVersion, $templateResolver, $aiInspector, $scoresByIndicator) {
            $links = EvidenceLink::where('document_version_id', $ver->id)
                ->where('evaluation_id', $evaluation->evaluation_id)
                ->with(['indicator.subStandard.standard', 'indicator.evidenceRequirements'])
                ->get();
            $link = $links->first();
            $isUnlinked = ($link === null);

            $coveredReqLabels = [];
            $linkedIndicators = $links->map(function ($l) use (&$coveredReqLabels, $scoresByIndicator) {
                $reqsById = $l->indicator?->evidenceRequirements?->keyBy('requirement_id') ?? collect();
                $coveredIds = array_map('intval', $l->covered_requirements ?? []);
                $coveredDetails = collect($coveredIds)
                    ->map(fn ($rid) => $reqsById->get($rid))
                    ->filter()
                    ->map(function ($r) use (&$coveredReqLabels) {
                        $coveredReqLabels[] = $r->title;
                        return [
                            'requirementId' => (int) $r->requirement_id,
                            'title'         => $r->title,
                            'required'      => (bool) $r->required,
                        ];
                    })
                    ->values()
                    ->all();

                $allReqs = $l->indicator?->evidenceRequirements?->map(fn ($r) => [
                    'requirementId' => (int) $r->requirement_id,
                    'title'         => $r->title,
                    'required'      => (bool) $r->required,
                ])->values()->all() ?? [];

                return [
                    'linkId'                     => $l->id,
                    'indicatorId'                => $l->indicator_id,
                    'indicatorCode'              => $l->indicator?->code ?? '',
                    'indicatorTitle'             => $l->indicator?->name ?? '',
                    'standardId'                 => $l->indicator?->subStandard?->standard?->standard_id,
                    'standardCode'               => $l->indicator?->subStandard?->standard?->code ?? '',
                    'standardName'               => $l->indicator?->subStandard?->standard?->name ?? '',
                    'score'                      => ($scoresByIndicator->has($l->indicator_id) && $scoresByIndicator->get($l->indicator_id) !== null)
                        ? (int) $scoresByIndicator->get($l->indicator_id)
                        : null,
                    'justification'              => $l->justification ?? '',
                    'coveredRequirements'        => $l->covered_requirements ?? [],
                    'coveredRequirementsDetails' => $coveredDetails,
                    'indicatorRequirements'      => $allReqs,
                ];
            })->values()->all();
            $coveredReqLabels = array_values(array_unique($coveredReqLabels));

            $docType = $ver->document?->document_type ?? 'evidence';
            $docTypeArabic = match ($docType) {
                'minutes' => 'محضر اجتماع',
                'plan'    => 'خطة تشغيلية',
                'record'  => 'سجل توثيقي',
                'report'  => 'تقرير إنجاز',
                'board'   => 'لوحة حائطية/بيانية',
                'image'   => 'صورة ميدانية',
                default   => 'شاهد توثيقي',
            };

            $latestInsp = $inspectionsByVersion->get($ver->id);
            $suggestedTemplateId = $links
                ->map(fn ($l) => $templateResolver->resolveTemplateIdForIndicator($l->indicator))
                ->filter()
                ->first();
            $isPilotEligible = $suggestedTemplateId !== null;
            $fileExt = strtolower(pathinfo((string) $ver->file_name, PATHINFO_EXTENSION));
            $mimeLower = strtolower((string) $ver->mime_type);
            $isWordExtractable = $fileExt === 'docx'
                || str_contains($mimeLower, 'wordprocessingml')
                || in_array($fileExt, ['txt', 'md', 'csv'], true)
                || str_starts_with($mimeLower, 'text/');

            $aiReadiness = $isWordExtractable
                ? $aiInspector->assessReadiness($ver, $suggestedTemplateId)
                : [
                    'documentVersionId'    => (int) $ver->id,
                    'status'               => 'unsupported_format',
                    'willCallGemini'       => false,
                    'label'                => 'صيغة غير مدعومة (.docx فقط)',
                    'reason'               => 'الفحص الاستشاري بالذكاء الاصطناعي مقتصر حالياً على قوالب Word (.docx).',
                    'meaningfulCharCount'  => 0,
                    'minRequiredChars'     => 35,
                    'matchedTemplateId'    => $suggestedTemplateId,
                    'matchedIndicatorCode' => $link?->indicator?->code,
                    'configuredModel'      => null,
                ];

            return [
                'id'                       => $ver->id,
                'linkId'                   => $link?->id,
                'isUnlinked'               => $isUnlinked,
                'documentId'               => $ver->school_document_id,
                'indicatorId'              => $link?->indicator_id,
                'title'                    => $ver->document?->title ?? $ver->file_name,
                'fileName'                 => $ver->file_name,
                'mimeType'                 => $ver->mime_type,
                'fileSize'                 => $ver->file_size,
                'formattedSize'            => round($ver->file_size / (1024 * 1024), 2) . ' MB',
                'versionNumber'            => $ver->version_no,
                'standardCode'             => $link?->indicator?->subStandard?->standard?->code ?? 'UNLINKED',
                'standardName'             => $link?->indicator?->subStandard?->standard?->name ?? 'مستودع المدرسة (غير مرتبط)',
                'indicatorCode'            => $link?->indicator?->code ?? 'غير مرتبط',
                'indicatorTitle'           => $link?->indicator?->name ?? 'غير مرتبط بأي مؤشر',
                'documentType'             => $docType,
                'documentTypeArabic'       => $docTypeArabic,
                'description'              => $ver->document?->description ?? '',
                'justification'            => $link?->justification ?? '',
                'linkedIndicators'         => $linkedIndicators,
                'coveredRequirementLabels' => $coveredReqLabels,
                'uploadedAt'               => $ver->created_at?->toDateString() ?? $ver->document?->created_at?->toDateString(),
                'uploadedBy'               => $ver->document?->creator?->full_name ?? 'مسؤول الجودة',
                'verificationStatus'       => $ver->version_no > 2 ? 'NeedsReplacement' : 'Compliant',
                'verificationStatusArabic' => $ver->version_no > 2 ? 'يتطلب استبدال' : 'مطابق ومعتمد داخلياً',
                'isAiPilotEligible'        => $isPilotEligible,
                'suggestedTemplateId'      => $suggestedTemplateId,
                'isWordExtractable'        => $isWordExtractable,
                'aiReadiness'              => $aiReadiness,
                'latestAiInspection'       => $latestInsp ? [
                    'inspectionId'     => (int) $latestInsp->inspection_id,
                    'complianceStatus' => $latestInsp->compliance_status,
                    'complianceScore'  => (int) $latestInsp->compliance_score,
                    'aiProvider'       => $latestInsp->ai_provider,
                    'templateId'       => $latestInsp->template_id,
                    'inspectedAt'      => $latestInsp->inspected_at?->toIso8601String(),
                ] : null,
            ];
        });

        $totalDocs = $versions->count();
        $compliantDocs = $versions->where('version_no', '<=', 2)->count();
        $needsReplacementDocs = $versions->where('version_no', '>', 2)->count();
        $storageUsedMb = round($versions->sum('file_size') / (1024 * 1024), 2);
        $storageLimitMb = 500.0;

        $coveredIndicatorsCount = EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)
            ->distinct('indicator_id')
            ->count('indicator_id');
        $version = $this->getEvaluationStandardVersion($evaluation);
        $totalIndicatorsCount = Indicator::whereHas('subStandard.standard', fn ($q) => $q->where('version_id', $version->version_id))->count() ?: 109;

        return ApiResponse::success([
            'vaultStats' => [
                'totalEvidences'         => $totalDocs,
                'compliantEvidences'     => $compliantDocs,
                'needsReplacement'       => $needsReplacementDocs,
                'storageUsedMb'          => $storageUsedMb,
                'storageLimitMb'         => $storageLimitMb,
                'storagePercentage'      => round(($storageUsedMb / $storageLimitMb) * 100, 1),
                'coveredIndicatorsCount' => $coveredIndicatorsCount,
                'totalIndicatorsCount'   => $totalIndicatorsCount,
            ],
            'evidences' => $evidencesList,
        ]);
    }

    /**
     * PATCH /api/v1/evidences/documents/{documentId}
     * Update school document title, type, description, and link justification
     */
    public function updateDocumentMetadata(Request $request, int $documentId): JsonResponse
    {
        $user = $request->user();
        if ($user && !$user->hasPermission('evidence.manage')) {
            return ApiResponse::forbidden('ليس لديك صلاحية تعديل بيانات الشواهد.');
        }

        $evaluation = $this->getActiveEvaluation($request);
        $schoolId = $evaluation->school_id;

        $generalLock = EvaluationLockChecker::checkEvaluationGeneralStatus($evaluation);
        if (!$generalLock['allowed'] && !$generalLock['isNeedsCompletion']) {
            return ApiResponse::error($generalLock['reason'] ?? 'لا يمكن تعديل بيانات الشواهد في تقييم مقفل.', 422);
        }

        $document = SchoolDocument::where('school_id', $schoolId)->where('id', $documentId)->first();
        if (!$document) {
            return ApiResponse::notFound('المستند غير موجود في ملف المدرسة.');
        }

        if ($generalLock['isNeedsCompletion']) {
            $docVerIds = DocumentVersion::where('school_document_id', $document->id)->pluck('id');
            $linkedIndicators = EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)
                ->whereIn('document_version_id', $docVerIds)
                ->pluck('indicator_id')
                ->filter()
                ->unique();
            $anyAllowed = $linkedIndicators->contains(function ($indId) use ($evaluation) {
                return EvaluationLockChecker::canModifyEvidenceLink($evaluation, (int) $indId, null, 'upload_replace_evidence')['allowed']
                    || EvaluationLockChecker::canModifyIndicator($evaluation, (int) $indId, 'edit_justification')['allowed'];
            });
            if (!$anyAllowed) {
                return ApiResponse::error('غير مصرح بتعديل بيانات هذا الشاهد أثناء طلب الاستكمال.', 422);
            }
        }

        $validator = Validator::make($request->all(), [
            'title'         => 'nullable|string|max:255',
            'documentType'  => 'nullable|string|in:evidence,minutes,plan,record,report,board,image,other',
            'document_type' => 'nullable|string|in:evidence,minutes,plan,record,report,board,image,other',
            'description'   => 'nullable|string|max:2000',
            'justification' => 'nullable|string|max:1000',
            'linkId'        => 'nullable|integer',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        if ($request->filled('title')) {
            $document->title = $request->input('title');
        }
        $docType = $request->input('documentType') ?: $request->input('document_type');
        if ($docType) {
            $document->document_type = $docType;
        }
        if ($request->has('description')) {
            $document->description = $request->input('description');
        }
        $document->save();

        if ($request->filled('justification')) {
            $justification = $request->input('justification');
            if ($request->filled('linkId')) {
                EvidenceLink::where('id', $request->input('linkId'))
                    ->where('school_id', $schoolId)
                    ->update(['justification' => $justification]);
            } else {
                $versionIds = DocumentVersion::where('school_document_id', $document->id)->pluck('id');
                EvidenceLink::whereIn('document_version_id', $versionIds)
                    ->where('evaluation_id', $evaluation->evaluation_id)
                    ->update(['justification' => $justification]);
            }
        }

        return ApiResponse::success([
            'documentId'   => $document->id,
            'title'        => $document->title,
            'documentType' => $document->document_type,
            'description'  => $document->description,
        ], 'تم تحديث بيانات الشاهد بنجاح.');
    }

    /**
     * DELETE /api/v1/evidences/documents/{documentId}
     * حذف الشاهد نهائياً إذا لم يكن مرتبطاً بأي مؤشر
     */
    public function deleteUnlinkedDocument(Request $request, int $documentId): JsonResponse
    {
        $user = $request->user();
        if ($user && !$user->hasPermission('evidence.manage')) {
            return ApiResponse::forbidden('ليس لديك صلاحية إدارة وحذف الشواهد.');
        }

        $evaluation = $this->getActiveEvaluation($request);
        $lockStatus = EvaluationLockChecker::checkEvaluationGeneralStatus($evaluation);
        if (!$lockStatus['allowed']) {
            return ApiResponse::error($lockStatus['reason'] ?? 'لا يمكن حذف الشواهد في تقييم مقفل أو قيد الاستكمال.', 422);
        }
        $schoolId = $evaluation->school_id;

        $document = SchoolDocument::where('school_id', $schoolId)->where('id', $documentId)->first();
        if (!$document) {
            return ApiResponse::notFound('المستند غير موجود في ملف المدرسة.');
        }

        $versionIds = DocumentVersion::where('school_document_id', $document->id)->pluck('id');
        $linkedCount = EvidenceLink::whereIn('document_version_id', $versionIds)->count();
        if ($linkedCount > 0) {
            return ApiResponse::validationError([
                'documentId' => ["لا يمكن حذف هذا الشاهد لأنه مرتبط بـ {$linkedCount} مؤشر/مؤشرات. يرجى فك ارتباطه من كافة المؤشرات أولاً قبل الحذف."],
            ], 'لا يمكن حذف الشاهد المرتبط بمؤشرات.');
        }

        $versions = DocumentVersion::where('school_document_id', $document->id)->get();
        foreach ($versions as $v) {
            if ($v->storage_uri && Storage::disk('local')->exists($v->storage_uri)) {
                try {
                    Storage::disk('local')->delete($v->storage_uri);
                } catch (\Throwable) {
                }
            }
        }

        DocumentVersion::where('school_document_id', $document->id)->delete();
        $documentTitle = $document->title;
        $document->delete();

        return ApiResponse::success([
            'documentId' => $documentId,
        ], "تم حذف الشاهد غير المرتبط «{$documentTitle}» نهائياً من مستودع المدرسة.");
    }

    /**
     * GET /api/v1/evaluator/evidence-inventory
     * جرد وحصر الشواهد للمدرسة الحالية
     */
    public function getEvidenceInventory(Request $request): JsonResponse
    {
        $evaluation = $this->getActiveEvaluation($request);
        if (!$evaluation) {
            return ApiResponse::notFound('ملف التقييم غير موجود.');
        }

        return app(EvidenceController::class)->inventory($request, $evaluation->evaluation_id);
    }

    /**
     * POST /api/v1/evaluator/evidence-links/multi
     * ربط شاهد بعدة مؤشرات دفعة واحدة أو نقل شاهد
     */
    public function multiLinkEvidence(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'documentId'             => 'nullable|integer',
            'versionId'              => 'nullable|integer',
            'indicatorIds'           => 'nullable|array',
            'indicatorIds.*'         => 'integer',
            'targetIndicatorIds'     => 'nullable|array',
            'targetIndicatorIds.*'   => 'integer',
            'unlinkedIndicatorIds'   => 'nullable|array',
            'unlinkedIndicatorIds.*' => 'integer',
            'coveredRequirements'    => 'nullable|array',
            'coveredRequirements.*'  => 'integer',
            'justification'          => 'nullable|string',
        ]);

        if ($validator->fails()) {
            return ApiResponse::validationError($validator->errors()->toArray());
        }

        $indicatorIds = $request->input('indicatorIds') ?? $request->input('targetIndicatorIds') ?? [];
        $unlinkedIds = $request->input('unlinkedIndicatorIds', []);
        if ((!is_array($indicatorIds) || count($indicatorIds) === 0) && (!is_array($unlinkedIds) || count($unlinkedIds) === 0)) {
            return ApiResponse::validationError([
                'indicatorIds' => ['يرجى اختيار مؤشر واحد على الأقل لربط الشاهد به أو فك ارتباطه.'],
            ]);
        }

        $user = $request->user();
        if ($user && !$user->hasPermission('evidence.manage')) {
            return ApiResponse::forbidden('ليس لديك صلاحية إدارة روابط الشواهد. هذه الصلاحية محصورة بمقيم المدرسة.');
        }

        $evaluation = $this->getActiveEvaluation($request);
        $generalLock = EvaluationLockChecker::checkEvaluationGeneralStatus($evaluation);
        if (!$generalLock['allowed'] && !$generalLock['isNeedsCompletion']) {
            return ApiResponse::error($generalLock['reason'] ?? 'لا يمكن تعديل روابط الشواهد لأن ملف التقييم مقفل أو مرفوع للمراجعة.', 422);
        }

        if ($generalLock['isNeedsCompletion']) {
            $allTargetIds = array_unique(array_merge(
                is_array($indicatorIds) ? $indicatorIds : [],
                is_array($unlinkedIds) ? $unlinkedIds : []
            ));
            foreach ($allTargetIds as $targetIndId) {
                $evCheck = EvaluationLockChecker::canModifyEvidenceLink($evaluation, (int) $targetIndId, null, 'upload_replace_evidence');
                if (!$evCheck['allowed']) {
                    return ApiResponse::error($evCheck['message'] ?? 'أحد المؤشرات المحددة مقفل أثناء طلب الاستكمال.', 422);
                }
            }
        }

        $documentId = $request->input('documentId');
        $versionId = $request->input('versionId');
        $justification = $request->input('justification');

        if ($versionId) {
            $versionExists = DocumentVersion::where('id', $versionId)
                ->whereHas('document', fn ($q) => $q->where('school_id', $evaluation->school_id))
                ->exists();
            if (!$versionExists) {
                $versionId = null;
            }
        }
        if (!$versionId && $documentId) {
            $versionId = DocumentVersion::where('school_document_id', $documentId)
                ->whereHas('document', fn ($q) => $q->where('school_id', $evaluation->school_id))
                ->orderByDesc('is_current')
                ->orderByDesc('id')
                ->value('id');
        }

        if (!$versionId) {
            return ApiResponse::validationError([
                'versionId' => ['تعذر تحديد نسخة المستند المطلوب ربطها.'],
            ]);
        }

        if (is_array($unlinkedIds) && count($unlinkedIds) > 0) {
            EvidenceLink::where('evaluation_id', $evaluation->evaluation_id)
                ->where('document_version_id', $versionId)
                ->whereIn('indicator_id', array_map('intval', $unlinkedIds))
                ->delete();
        }

        $coveredReqs = null;
        if ($request->filled('coveredRequirements')) {
            $rawCovered = $request->input('coveredRequirements');
            if (is_string($rawCovered)) {
                $decoded = json_decode($rawCovered, true);
                $rawCovered = is_array($decoded) ? $decoded : [];
            }
            if (is_array($rawCovered)) {
                $coveredReqs = array_values(array_unique(array_map('intval', array_filter($rawCovered, fn ($v) => is_numeric($v)))));
            }
        }

        $targetIndIds = array_unique(array_map('intval', $indicatorIds));

        foreach ($targetIndIds as $tIndId) {
            $mandatoryReqIds = IndicatorEvidenceRequirement::where('indicator_id', $tIndId)
                ->where('required', true)
                ->pluck('requirement_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            if (!empty($mandatoryReqIds)) {
                $matching = array_intersect($coveredReqs ?? [], $mandatoryReqIds);
                if (empty($matching)) {
                    $indObj = Indicator::find($tIndId);
                    $code = $indObj?->code ?? (string) $tIndId;
                    return ApiResponse::error("لا بد أن تحدد متطلباً إلزامياً واحداً على الأقل للمؤشر ({$code}).", 422);
                }
            }
        }

        $createdLinks = [];
        foreach ($targetIndIds as $indId) {
            $mandatoryReqIds = IndicatorEvidenceRequirement::where('indicator_id', $indId)
                ->where('required', true)
                ->pluck('requirement_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            $linkReqs = !empty($mandatoryReqIds)
                ? array_values(array_intersect($coveredReqs ?? [], $mandatoryReqIds))
                : ($coveredReqs ?? []);

            $link = EvidenceLink::firstOrCreate([
                'evaluation_id'       => $evaluation->evaluation_id,
                'indicator_id'        => $indId,
                'document_version_id' => $versionId,
            ], [
                'school_id'            => $evaluation->school_id,
                'justification'        => $justification,
                'covered_requirements' => $linkReqs,
                'status'               => 'completed',
            ]);

            $link->covered_requirements = $linkReqs;
            if ($justification) {
                $link->justification = $justification;
            }
            $link->status = 'completed';
            $link->save();

            $createdLinks[] = $link->id;
        }

        return ApiResponse::success([
            'linkedCount'   => count($createdLinks),
            'unlinkedCount' => is_array($unlinkedIds) ? count($unlinkedIds) : 0,
            'linkIds'       => $createdLinks,
        ], count($createdLinks) > 0 ? 'تم ربط الشاهد بالمؤشرات المحددة بنجاح' : 'تم تحديث روابط الشاهد بنجاح');
    }

    /**
     * GET /api/v1/evidences/templates
     * استعراض قائمة القوالب الـ 15 الرسمية من docs/evidence_templates
     */
    public function listEvidenceTemplates(): JsonResponse
    {
        $baseDir = realpath(base_path('../docs/evidence_templates'));
        if (!$baseDir || !is_dir($baseDir)) {
            return ApiResponse::success(['templates' => []], 'لا توجد قوالب متاحة.');
        }

        $templates = [];
        $stdDirs = glob($baseDir . DIRECTORY_SEPARATOR . 'STD-*', GLOB_ONLYDIR) ?: [];
        foreach ($stdDirs as $stdDir) {
            $subDirs = glob($stdDir . DIRECTORY_SEPARATOR . 'STD-*', GLOB_ONLYDIR) ?: [$stdDir];
            foreach ($subDirs as $dir) {
                $code = basename($dir);
                $files = array_values(array_filter(scandir($dir) ?: [], fn ($f) => $f !== '.' && $f !== '..'));
                $templates[] = [
                    'code'      => $code,
                    'fileCount' => count($files),
                    'files'     => $files,
                ];
            }
        }

        return ApiResponse::success(['templates' => $templates]);
    }

    /**
     * GET /api/v1/evidences/templates/{templateCode}/download
     * تنزيل قالب شاهد رسمي بصيغة Word (.docx) للقوالب الخمسة المعتمدة، أو أرشيف ZIP/MD لبقية القوالب.
     */
    public function downloadEvidenceTemplate(
        Request $request,
        string $templateCode,
        DocxTemplateService $docxService
    ): mixed {
        if (!preg_match('/^STD-\d{2}(?:-\d+)?$/', $templateCode)) {
            return ApiResponse::validationError(['templateCode' => ['رمز القالب غير صالح.']]);
        }

        $baseDir = realpath(base_path('../docs/evidence_templates'));
        if (!$baseDir || !is_dir($baseDir)) {
            return ApiResponse::notFound('مجلد القوالب غير موجود.');
        }

        $stdPrefix = substr($templateCode, 0, 6);
        $candidateDir = $baseDir . DIRECTORY_SEPARATOR . $stdPrefix . DIRECTORY_SEPARATOR . $templateCode;
        if (!is_dir($candidateDir)) {
            $candidateDir = $baseDir . DIRECTORY_SEPARATOR . $templateCode;
        }
        $realDir = realpath($candidateDir);

        if (!$realDir || !str_starts_with($realDir, $baseDir) || !is_dir($realDir)) {
            return ApiResponse::notFound('القالب المطلوب غير موجود.');
        }

        $mdPath = $realDir . DIRECTORY_SEPARATOR . 'TEMPLATE.md';
        if ($docxService->supportsDocxTemplate($templateCode) && is_file($mdPath)) {
            $headerMeta = $this->resolveTemplateHeaderMetadata($request, $templateCode);
            $docxPath = $docxService->generateDocxFromMarkdown(
                $templateCode,
                (string) file_get_contents($mdPath),
                $headerMeta
            );

            return response()
                ->download($docxPath, "{$templateCode}_template.docx", [
                    'Content-Type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                ])
                ->deleteFileAfterSend(true);
        }

        $tempZipPath = storage_path('app/template_' . $templateCode . '_' . time() . '.zip');
        $zip = new \ZipArchive();
        if ($zip->open($tempZipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) === true) {
            foreach (scandir($realDir) ?: [] as $file) {
                if ($file === '.' || $file === '..') {
                    continue;
                }
                $fullPath = $realDir . DIRECTORY_SEPARATOR . $file;
                if (is_file($fullPath)) {
                    $zip->addFile($fullPath, $file);
                }
            }
            $zip->close();
            return response()->download($tempZipPath, "{$templateCode}_template.zip")->deleteFileAfterSend(true);
        }

        if (is_file($mdPath)) {
            return response()->download($mdPath, "{$templateCode}_TEMPLATE.md");
        }

        return ApiResponse::notFound('لم يتم العثور على ملفات القالب.');
    }

    /**
     * استخلاص بيانات الترويسة للمدرسة والدورة وإصدار المعايير والمقيّم والمدير للتعبئة التلقائية في القالب.
     *
     * @return array<string, string|null>
     */
    private function resolveTemplateHeaderMetadata(Request $request, ?string $templateCode = null): array
    {
        $user = $request->user();
        $school = ($user && $user->school_id) ? School::find((int) $user->school_id) : null;

        $activeCycle = EvaluationCycle::where('status', 'Active')
            ->when($school && $school->governorate, function ($q) use ($school) {
                $q->where(function ($sub) use ($school) {
                    $sub->whereNull('scope_governorate')
                        ->orWhere('scope_governorate', $school->governorate);
                });
            })
            ->latest('cycle_id')
            ->first()
            ?? EvaluationCycle::latest('cycle_id')->first();

        $standardVersion = ($activeCycle && $activeCycle->version_id)
            ? StandardVersion::find((int) $activeCycle->version_id)
            : (StandardVersion::where('status', StandardVersion::STATUS_ACTIVE)->orderByDesc('version_id')->first()
                ?? StandardVersion::orderByDesc('version_id')->first());

        $locationParts = array_filter([
            $school?->governorate,
            $school?->educational_district,
        ], fn ($v) => is_string($v) && trim($v) !== '');

        $cycleLabel = null;
        if ($activeCycle) {
            $cycleLabel = trim($activeCycle->name . ($activeCycle->academic_year ? " ({$activeCycle->academic_year})" : ''));
        }

        $evaluatorName = null;
        $principalName = null;

        if ($school) {
            if ($user && $user->hasRole('school_evaluator')) {
                $evaluatorName = $user->full_name;
            } else {
                $evaluatorName = User::where('school_id', $school->school_id)
                    ->where('status', 'Active')
                    ->whereHas('roles', fn ($q) => $q->where('role_name', 'school_evaluator'))
                    ->value('full_name');
            }

            if ($user && $user->hasRole('school_principal')) {
                $principalName = $user->full_name;
            } else {
                $principalName = User::where('school_id', $school->school_id)
                    ->where('status', 'Active')
                    ->whereHas('roles', fn ($q) => $q->where('role_name', 'school_principal'))
                    ->value('full_name');
            }
        }

        $requirementsLabel = null;
        if ($templateCode !== null) {
            $resolver = app(\App\Services\AI\EvidenceTemplateResolver::class);
            $ctx = $resolver->resolveContext(null, $templateCode);
            $reqTitles = array_map(fn ($r) => $r['title'], $ctx['requirements'] ?? []);
            if (!empty($reqTitles)) {
                $requirementsLabel = implode(' + ', $reqTitles);
            }
        }

        return [
            'schoolName'        => $school?->school_name,
            'schoolCode'        => $school?->identification_data,
            'location'          => !empty($locationParts) ? implode(' — ', $locationParts) : null,
            'cycleLabel'        => $cycleLabel,
            'standardVersion'   => $standardVersion?->version_no,
            'evaluatorName'     => $evaluatorName,
            'principalName'     => $principalName,
            'requirementsLabel' => $requirementsLabel,
        ];
    }
}
