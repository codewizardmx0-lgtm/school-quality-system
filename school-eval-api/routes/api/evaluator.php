<?php

use App\Http\Controllers\Api\V1\AiInspectionController;
use App\Http\Controllers\Api\V1\EvaluatorApiController;
use App\Http\Controllers\Api\V1\EvaluatorEvidenceController;
use App\Http\Controllers\Api\V1\EvaluatorImprovementController;
use App\Http\Controllers\Api\V1\EvaluatorSubmissionController;
use Illuminate\Support\Facades\Route;

// --------------------------------------------------------------------------
// بوابة مستخدم التقييم بالمدرسة (School Evaluator Suite - ERTEQA)
// --------------------------------------------------------------------------
Route::prefix('evaluator')->group(function () {
    Route::get('/dashboard-stats', [EvaluatorApiController::class, 'dashboardStats'])->middleware('permission:evaluations.view')->name('api.v1.evaluator.dashboard-stats');
    Route::get('/export-report-pdf', [EvaluatorSubmissionController::class, 'exportReportPdf'])->middleware('permission:reports.view')->name('api.v1.evaluator.export-report-pdf');
    Route::get('/export-detailed-pdf', [EvaluatorSubmissionController::class, 'exportDetailedReportPdf'])->middleware('permission:reports.view')->name('api.v1.evaluator.export-detailed-pdf');
    Route::get('/export-detailed-excel', [EvaluatorSubmissionController::class, 'exportDetailedReportExcel'])->middleware('permission:reports.view')->name('api.v1.evaluator.export-detailed-excel');
    Route::get('/export-improvement-workbook', [EvaluatorSubmissionController::class, 'exportImprovementWorkbook'])->middleware('permission:reports.view')->name('api.v1.evaluator.export-improvement-workbook');
    Route::get('/export-seal-certificate-pdf', [EvaluatorSubmissionController::class, 'exportSealCertificatePdf'])->middleware('permission:reports.view')->name('api.v1.evaluator.export-seal-certificate-pdf');
    Route::get('/export-evidences-zip', [EvaluatorSubmissionController::class, 'exportEvidenceZip'])->middleware('permission:reports.view')->name('api.v1.evaluator.export-evidences-zip');
    Route::get('/export-evidence-inventory-excel', [EvaluatorSubmissionController::class, 'exportEvidenceInventoryExcel'])->middleware('permission:reports.view')->name('api.v1.evaluator.export-evidence-inventory-excel');
    Route::get('/trend', [EvaluatorSubmissionController::class, 'getHistoricalTrend'])->middleware('permission:evaluations.view')->name('api.v1.evaluator.trend');
    Route::get('/internal-review-note', [EvaluatorSubmissionController::class, 'getInternalReviewNote'])->middleware('permission:evaluations.view')->name('api.v1.evaluator.internal-review-note.show');
    Route::post('/internal-review-note', [EvaluatorSubmissionController::class, 'saveInternalReviewNote'])->middleware('permission:reviews.write')->name('api.v1.evaluator.internal-review-note.store');
    Route::get('/evidence-inventory', [EvaluatorEvidenceController::class, 'getEvidenceInventory'])->middleware('permission:evaluations.view')->name('api.v1.evaluator.evidence-inventory');
    Route::get('/improvement-suggestions', [EvaluatorImprovementController::class, 'getImprovementSuggestions'])->middleware('permission:plans.view')->name('api.v1.evaluator.improvement-suggestions');
    Route::post('/evidence-links/multi', [EvaluatorEvidenceController::class, 'multiLinkEvidence'])->middleware('permission:evidence.manage')->name('api.v1.evaluator.evidence-links.multi');
    Route::post('/indicators/{indicatorId}/reset', [EvaluatorApiController::class, 'resetIndicator'])->middleware('permission:evaluations.edit')->name('api.v1.evaluator.indicators.reset');
    Route::post('/standards/{standardId}/reset', [EvaluatorApiController::class, 'resetStandard'])->middleware('permission:evaluations.edit')->name('api.v1.evaluator.standards.reset');
    Route::get('/discrepancies/audit', [EvaluatorApiController::class, 'auditDiscrepancies'])->middleware('permission:evaluations.view')->name('api.v1.evaluator.discrepancies.audit');
    Route::get('/audit-hub', [EvaluatorApiController::class, 'getAuditHub'])->middleware('permission:evaluations.view')->name('api.v1.evaluator.audit-hub');
    Route::post('/audit-hub/indicators/{indicatorId}/review-note', [EvaluatorApiController::class, 'storeIndicatorReviewNote'])->middleware('permission:evaluations.edit,reviews.write')->name('api.v1.evaluator.audit-hub.indicator-review-note');
});

Route::get('/standard-versions/active/tree', [EvaluatorApiController::class, 'activeStandardsTree'])->middleware('permission:standards.view')->name('api.v1.standard-versions.active.tree');
Route::get('/evaluation-results/{indicatorId}', [EvaluatorApiController::class, 'getEvaluationResult'])->middleware('permission:evaluations.view')->name('api.v1.evaluation-results.indicator.show');
Route::post('/evaluation-results', [EvaluatorApiController::class, 'saveEvaluationResult'])->middleware('permission:evaluations.edit')->name('api.v1.evaluation-results.store');

Route::post('/evidences/upload', [EvaluatorEvidenceController::class, 'uploadEvidence'])->middleware('permission:evidence.manage')->name('api.v1.evidences.upload');
Route::get('/evidences/templates', [EvaluatorEvidenceController::class, 'listEvidenceTemplates'])->middleware('permission:evaluations.view')->name('api.v1.evidences.templates.index');
Route::get('/evidences/templates/{templateCode}/download', [EvaluatorEvidenceController::class, 'downloadEvidenceTemplate'])->middleware('permission:evaluations.view')->name('api.v1.evidences.templates.download');
Route::get('/evidences', [EvaluatorEvidenceController::class, 'getEvidences'])->middleware('permission:evaluations.view')->name('api.v1.evidences.index');
Route::get('/evidences/versions-archive', [EvaluatorEvidenceController::class, 'getVersionsArchive'])->middleware('permission:evaluations.view')->name('api.v1.evidences.versions.archive');
Route::delete('/evidences/versions/{versionId}/file', [EvaluatorEvidenceController::class, 'pruneVersionPhysicalFile'])->middleware('permission:evidence.manage')->name('api.v1.evidences.versions.prune-file');
Route::get('/evidences/documents/{documentId}/versions', [EvaluatorEvidenceController::class, 'getDocumentVersions'])->middleware('permission:evaluations.view')->name('api.v1.evidences.documents.versions');
Route::patch('/evidences/documents/{documentId}', [EvaluatorEvidenceController::class, 'updateDocumentMetadata'])->middleware('permission:evidence.manage')->name('api.v1.evidences.documents.update');
Route::delete('/evidences/documents/{documentId}', [EvaluatorEvidenceController::class, 'deleteUnlinkedDocument'])->middleware('permission:evidence.manage')->name('api.v1.evidences.documents.delete');
Route::patch('/evidence-links/{id}/covered-requirements', [EvaluatorEvidenceController::class, 'updateLinkCoveredRequirements'])->middleware('permission:evidence.manage')->name('api.v1.evidence-links.covered-requirements');

Route::prefix('ai')->group(function () {
    Route::get('/mvp-scope', [AiInspectionController::class, 'mvpScope'])->middleware('permission:evaluations.view')->name('api.v1.ai.mvp-scope');
    Route::post('/evidences/{versionId}/inspect', [AiInspectionController::class, 'inspectEvidence'])->middleware('permission:ai.use')->name('api.v1.ai.evidences.inspect');
    Route::get('/evidences/{versionId}/inspection', [AiInspectionController::class, 'showEvidenceInspection'])->middleware('permission:evaluations.view')->name('api.v1.ai.evidences.inspection.show');
    Route::get('/evidences/{versionId}/readiness', [AiInspectionController::class, 'checkReadiness'])->middleware('permission:evaluations.view')->name('api.v1.ai.evidences.readiness');
    Route::post('/analyses', [EvaluatorImprovementController::class, 'triggerAiAnalysis'])->middleware('permission:ai.use')->name('api.v1.ai.analyses.store');
    Route::get('/analyses/{id}/recommendations', [EvaluatorImprovementController::class, 'getAiRecommendations'])->middleware('permission:evaluations.view,plans.view')->name('api.v1.ai.analyses.recommendations');
    Route::patch('/recommendations/{id}', [EvaluatorImprovementController::class, 'updateAiRecommendation'])->middleware('permission:ai.use,plans.manage')->name('api.v1.ai.recommendations.update');
});

Route::get('/improvement-plans/current', [EvaluatorImprovementController::class, 'getCurrentImprovementPlan'])->middleware('permission:plans.view')->name('api.v1.improvement-plans.current');
Route::get('/evaluator/improvement-plans', [EvaluatorImprovementController::class, 'getSchoolImprovementPlans'])->middleware('permission:plans.view')->name('api.v1.evaluator.improvement-plans.index');
Route::post('/evaluator/improvement-plans/{id}/clone-version', [EvaluatorImprovementController::class, 'clonePlanVersion'])->middleware('permission:plans.manage')->name('api.v1.evaluator.improvement-plans.clone-version');
Route::post('/evaluator/suggestions/{resultId}/exclude', [EvaluatorImprovementController::class, 'excludeSuggestion'])->middleware('permission:plans.manage')->name('api.v1.evaluator.suggestions.exclude');
Route::post('/evaluator/suggestions/{resultId}/restore', [EvaluatorImprovementController::class, 'restoreSuggestion'])->middleware('permission:plans.manage')->name('api.v1.evaluator.suggestions.restore');
Route::post('/evaluator/improvement-plans', [EvaluatorImprovementController::class, 'createImprovementPlan'])->middleware('permission:plans.manage')->name('api.v1.evaluator.improvement-plans.store');
Route::post('/evaluator/improvement-plans/{id}/review-notes', [EvaluatorImprovementController::class, 'storePlanReviewNote'])->middleware('permission:reviews.write')->name('api.v1.evaluator.improvement-plans.review-notes.store');
Route::post('/improvement-actions', [EvaluatorImprovementController::class, 'createImprovementAction'])->middleware('permission:plans.manage')->name('api.v1.improvement-actions.store');
Route::put('/improvement-actions/{id}', [EvaluatorImprovementController::class, 'updateImprovementAction'])->middleware('permission:plans.manage')->name('api.v1.improvement-actions.update');
Route::post('/improvement-actions/{id}/evidences', [EvaluatorImprovementController::class, 'attachActionEvidence'])->middleware('permission:plans.manage')->name('api.v1.improvement-actions.evidences.store');

Route::get('/evaluations/current/preflight-check', [EvaluatorSubmissionController::class, 'preflightCheck'])->middleware('permission:evaluations.view')->name('api.v1.evaluations.current.preflight-check');
Route::post('/evaluation-submissions/submit', [EvaluatorSubmissionController::class, 'submitEvaluation'])->middleware('permission:evaluations.submit')->name('api.v1.evaluation-submissions.submit');

Route::get('/completion-requests/current', [EvaluatorSubmissionController::class, 'getCurrentCompletionRequest'])->middleware('permission:evaluations.view')->name('api.v1.completion-requests.current');
Route::get('/completion-requests/history', [EvaluatorSubmissionController::class, 'getCompletionRequestHistory'])->middleware('permission:evaluations.view')->name('api.v1.completion-requests.history');
Route::post('/completion-request-items/{id}/resolve', [EvaluatorSubmissionController::class, 'resolveCompletionRequestItem'])->middleware('permission:evaluations.edit,evidence.manage')->name('api.v1.completion-request-items.resolve');
