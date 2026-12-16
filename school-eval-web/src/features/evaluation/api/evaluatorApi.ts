/**
 * evaluatorApi.ts
 * API Integration Layer for the School Evaluator Suite (ERTEQA Platform)
 * Direct connection to Laravel backend endpoints with Zero Mock Fallbacks (UI_STANDARDS §16)
 */

import { get, post, put, patch, del, apiClient } from '../../../api/apiClient';
import type { JsonRecord } from '../../../api/apiTypes';
import type {
  EvaluatorDashboardData,
  StandardsTreeData,
  EvaluationResultData,
  SaveEvaluationResultPayload,
  EvidencesRepositoryResponse,
  UploadEvidencePayload,
  AiAnalysisData,
  AiRecommendationsResponse,
  AiRecommendationStatus,
  AiRecommendationUpdatePayload,
  AiEvidenceReadiness,
  ImprovementPlanData,
  ImprovementPlanListItem,
  ImprovementPlanAction,
  PlanType,
  EvaluationCycleArchiveItem,
  CreateImprovementActionPayload,
  UpdateImprovementActionPayload,
  PreflightCheckData,
  FinalSubmissionResponse,
  CompletionHistoryRequest,
  CompletionRequestData,
  ResubmitCompletionResponse,
  EvidenceInventoryData,
  ActionCatalogItem,
  ImprovementSuggestion,
  PriorityLevel,
  EvaluatorNotificationItem,
  IndicatorsContextResponse,
  ActionRecommendationsResponse,
  VersionsArchiveData,
  LinkedIndicatorBrief,
  DiscrepancyAuditResponse,
  HistoricalTrendData,
  AuditHubData,
  AiMvpScopeResponse,
  AiEvidenceInspectionResult,
  DocumentPreviewContentResponse,
} from './evaluationTypes';

export const evaluatorApi = {
  /**
   * 1. GET /api/v1/evaluator/dashboard-stats
   * Fetch aggregated KPIs and progress tracker
   */
  async getDashboardStats(): Promise<EvaluatorDashboardData> {
    const response = await get<EvaluatorDashboardData>('/evaluator/dashboard-stats');
    return response.data!;
  },

  /**
   * 2. GET /api/v1/standard-versions/active/tree
   * Load active standards tree with sub-standards and indicators
   */
  async getActiveStandardsTree(): Promise<StandardsTreeData> {
    const response = await get<StandardsTreeData>('/standard-versions/active/tree');
    return response.data!;
  },

  /**
   * 3. GET /api/v1/evaluation-results/{indicatorId}
   * Retrieve current score, notes, and evidences for a specific indicator
   */
  async getEvaluationResult(indicatorId: number): Promise<EvaluationResultData> {
    const response = await get<EvaluationResultData>(`/evaluation-results/${indicatorId}`);
    return response.data!;
  },

  /**
   * 4. POST /api/v1/evaluation-results
   * Persist rubric assessment and justifications
   */
  async saveEvaluationResult(payload: SaveEvaluationResultPayload): Promise<EvaluationResultData> {
    const response = await post<EvaluationResultData>('/evaluation-results', payload);
    return response.data!;
  },

  /**
   * 5. POST /api/v1/evidences/upload
   * Upload evidence file with optional indicator or action linking
   */
  async uploadEvidence(
    payload: UploadEvidencePayload,
    onProgress?: (percent: number) => void
  ): Promise<{
    documentId: number;
    versionId: number;
    versionNumber: number;
    fileName: string;
    title: string;
    linkId?: number;
    isUnlinked?: boolean;
    indicatorId?: number;
    standardCode?: string;
    standardName?: string;
    indicatorCode?: string;
    indicatorTitle?: string;
    linkedIndicators?: LinkedIndicatorBrief[];
    coveredRequirements?: number[];
    uploadedAt?: string;
  }> {
    const formData = new FormData();
    formData.append('file', payload.file);

    if (payload.indicatorId) {
      formData.append('indicatorId', String(payload.indicatorId));
    }
    if (payload.actionId) {
      formData.append('actionId', String(payload.actionId));
    }
    if (payload.title) {
      formData.append('title', payload.title);
    }
    if (payload.documentId) {
      formData.append('documentId', String(payload.documentId));
    }
    if (payload.notes) {
      formData.append('notes', payload.notes);
    }
    if (payload.coveredRequirements && payload.coveredRequirements.length > 0) {
      formData.append('coveredRequirements', JSON.stringify(payload.coveredRequirements));
    }

    const response = await post<{
      documentId: number;
      versionId: number;
      versionNumber: number;
      fileName: string;
      title: string;
      linkId?: number;
      isUnlinked?: boolean;
      indicatorId?: number;
      standardCode?: string;
      standardName?: string;
      indicatorCode?: string;
      indicatorTitle?: string;
      linkedIndicators?: LinkedIndicatorBrief[];
      coveredRequirements?: number[];
      uploadedAt?: string;
    }>('/evidences/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total && onProgress) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      },
    });

    return response.data!;
  },

  /**
   * 6. GET /api/v1/evidences
   * Fetch school evidences vault with filters
   */
  async getEvidences(standardId?: number, format?: string): Promise<EvidencesRepositoryResponse> {
    const params: Record<string, string | number> = {};
    if (standardId) params.standardId = standardId;
    if (format) params.format = format;

    const response = await get<EvidencesRepositoryResponse>('/evidences', { params });
    return response.data!;
  },

  /**
   * 6b. PATCH /api/v1/evidences/documents/{documentId}
   * Update evidence document metadata and justification
   */
  async updateDocumentMetadata(
    documentId: number,
    payload: { title?: string; documentType?: string; description?: string; justification?: string; linkId?: number }
  ): Promise<{ documentId: number; title: string; documentType?: string; description?: string }> {
    const response = await patch<{ documentId: number; title: string; documentType?: string; description?: string }>(
      `/evidences/documents/${documentId}`,
      payload
    );
    return response.data!;
  },

  /**
   * DELETE /api/v1/evidences/documents/{documentId}
   * حذف الشاهد نهائياً إذا لم يكن مرتبطاً بأي مؤشر (رفع بالخطأ أو مفكوك الارتباط)
   */
  async deleteUnlinkedDocument(documentId: number): Promise<void> {
    await del(`/evidences/documents/${documentId}`);
  },

  /**
   * 6c. GET /api/v1/evidences/documents/{documentId}/versions
   * استرجاع سجل الإصدارات التاريخية للشاهد
   */
  async getDocumentVersions(documentId: number): Promise<{
    document: {
      id: number;
      title: string;
      documentType: string;
      description?: string;
      totalVersions: number;
    };
    versions: Array<{
      versionId: number;
      documentId: number;
      versionNo: number;
      isCurrent: boolean;
      fileName: string;
      fileSize: number;
      mimeType: string;
      notes?: string;
      createdAt: string;
      downloadUrl: string;
    }>;
  }> {
    type DocumentVersionsResponse = {
      document: {
        id: number;
        title: string;
        documentType: string;
        description?: string;
        totalVersions: number;
      };
      versions: Array<{
        versionId: number;
        documentId: number;
        versionNo: number;
        isCurrent: boolean;
        fileName: string;
        fileSize: number;
        mimeType: string;
        notes?: string;
        createdAt: string;
        downloadUrl: string;
      }>;
    };
    const response = await get<DocumentVersionsResponse>(`/evidences/documents/${documentId}/versions`);
    return response.data!;
  },

  /**
   * 6d. GET /api/v1/evidences/versions-archive
   * استرجاع السجل الأرشيفي الشامل لكافة الوثائق وإصداراتها التاريخية
   */
  async getVersionsArchive(): Promise<VersionsArchiveData> {
    const response = await get<VersionsArchiveData>('/evidences/versions-archive');
    return response.data!;
  },

  /**
   * 6e. DELETE /api/v1/evidences/versions/{versionId}/file
   * حذف الملف الفيزيائي للنسخة السابقة مع الحفاظ على سجل الأرشيف
   */
  async pruneVersionFile(versionId: number): Promise<{
    versionId: number;
    versionNo: number;
    notes: string;
    fileSize: number;
    isFilePruned: boolean;
  }> {
    const response = await del<{
      versionId: number;
      versionNo: number;
      notes: string;
      fileSize: number;
      isFilePruned: boolean;
    }>(`/evidences/versions/${versionId}/file`);
    return response.data!;
  },

  /**
   * 7. POST /api/v1/ai/analyses
   * Trigger automated gap analysis on scores
   */
  async triggerAiAnalysis(evaluationId?: number, force = false): Promise<AiAnalysisData> {
    const response = await post<AiAnalysisData>('/ai/analyses', {
      evaluation_id: evaluationId,
      ...(force ? { force: true } : {}),
    });
    return response.data!;
  },

  /**
   * 8. GET /api/v1/ai/analyses/{id}/recommendations
   * Retrieve identified strengths, gaps, and initiatives
   */
  async getAiRecommendations(analysisId: number): Promise<AiRecommendationsResponse> {
    const response = await get<AiRecommendationsResponse>(`/ai/analyses/${analysisId}/recommendations`);
    return response.data!;
  },

  /**
   * 9. PATCH /api/v1/ai/recommendations/{id}
   * Update recommendation status and optional full fields (FR-AI-03 / BR-AI-02)
   */
  async updateAiRecommendationStatus(
    recommendationId: number,
    status: AiRecommendationStatus,
    modificationsOrPayload?: string | AiRecommendationUpdatePayload
  ): Promise<{
    id: number;
    title?: string;
    description?: string;
    priority?: 'High' | 'Medium' | 'Low';
    status: AiRecommendationStatus;
    humanModifications?: string | null;
  } | undefined> {
    const payload =
      typeof modificationsOrPayload === 'string' || modificationsOrPayload === undefined
        ? {
            status,
            ...(modificationsOrPayload !== undefined ? { humanModifications: modificationsOrPayload } : {}),
          }
        : {
            status,
            ...modificationsOrPayload,
          };
    const response = await patch<{
      id: number;
      title?: string;
      description?: string;
      priority?: 'High' | 'Medium' | 'Low';
      status: AiRecommendationStatus;
      humanModifications?: string | null;
    }>(`/ai/recommendations/${recommendationId}`, payload);
    return response.data ?? undefined;
  },

  /**
   * 10. GET /api/v1/improvement-plans/current
   * Fetch active improvement plan with summary and actions (supports plan_type tabs and plan_id)
   */
  async getCurrentImprovementPlan(planType?: PlanType, planId?: number): Promise<ImprovementPlanData> {
    const params: Record<string, string> = {};
    if (planType) params.plan_type = planType;
    if (planId) params.plan_id = String(planId);
    const response = await get<ImprovementPlanData>('/improvement-plans/current', { params });
    return response.data!;
  },

  /**
   * 10.b GET /api/v1/evaluator/improvement-plans
   * Fetch all improvement plans for the school/cycle (Master Plans List & Version history)
   */
  async getSchoolImprovementPlans(planType?: PlanType): Promise<ImprovementPlanListItem[]> {
    const params: Record<string, string> = {};
    if (planType) params.plan_type = planType;
    const response = await get<ImprovementPlanListItem[]>('/evaluator/improvement-plans', { params });
    return response.data!;
  },

  /**
   * 10.c POST /api/v1/evaluator/improvement-plans/{id}/clone-version
   * Smart version cloning (v1 -> v2) upon supervisor completion request
   */
  async clonePlanVersion(planId: number): Promise<{ data?: { planId?: number; planType?: PlanType } } & JsonRecord> {
    const response = await post<{ data?: { planId?: number; planType?: PlanType } } & JsonRecord>(
      `/evaluator/improvement-plans/${planId}/clone-version`
    );
    return response.data!;
  },

  /**
   * 11. POST /api/v1/improvement-actions
   * Add a new action to current improvement plan (supports composite key areaId)
   */
  async createImprovementAction(payload: CreateImprovementActionPayload): Promise<ImprovementPlanAction> {
    const response = await post<ImprovementPlanAction>('/improvement-actions', payload);
    return response.data!;
  },

  /**
   * 11.b POST /api/v1/evaluator/improvement-plans
   * Create a new improvement plan scoped to school's active evaluation
   */
  async createImprovementPlan(payload: {
    title: string;
    planType?: PlanType;
    startDate?: string;
    endDate?: string;
    areaIds?: number[];
  }): Promise<ImprovementPlanData> {
    const response = await post<ImprovementPlanData>('/evaluator/improvement-plans', payload);
    return response.data!;
  },

  /**
   * 11.c POST /api/v1/evaluator/improvement-plans/{id}/review-notes
   * Add an internal review note to the plan
   */
  async createPlanReviewNote(planId: number, text: string): Promise<JsonRecord> {
    const response = await post<JsonRecord>(`/evaluator/improvement-plans/${planId}/review-notes`, { text });
    return response.data!;
  },

  /**
   * 12. PUT /api/v1/improvement-actions/{id}
   * Update progress, leader, or status of an action
   */
  async updateImprovementAction(actionId: number, payload: UpdateImprovementActionPayload): Promise<void> {
    await put(`/improvement-actions/${actionId}`, payload);
  },

  /**
   * Update priority or target score of an adopted improvement area
   */
  async updateImprovementArea(areaId: number, payload: { priority?: PriorityLevel; targetScore?: number; name?: string }): Promise<void> {
    await patch(`/improvement-areas/${areaId}`, payload);
  },

  /**
   * 13. GET /api/v1/evaluations/current/preflight-check
   * Run pre-flight checklist validation before final lock
   */
  async getPreflightCheck(): Promise<PreflightCheckData> {
    const response = await get<PreflightCheckData>('/evaluations/current/preflight-check');
    return response.data!;
  },

  /**
   * 14. POST /api/v1/evaluation-submissions/submit
   * Confirm digital seal lock and submit evaluation
   */
  async submitFinalEvaluation(password: string, notes?: string): Promise<FinalSubmissionResponse> {
    const response = await post<FinalSubmissionResponse>('/evaluation-submissions/submit', {
      password,
      notes,
    });
    return response.data!;
  },

  /**
   * 15. GET /api/v1/completion-requests/current
   * Fetch supervisor feedback on flagged items
   */
  async getCurrentCompletionRequest(): Promise<CompletionRequestData | null> {
    const response = await get<CompletionRequestData | null>('/completion-requests/current');
    return response.data!;
  },

  /**
   * 15.ب. GET /api/v1/completion-requests/history
   * استرجاع سجل طلبات الاستكمال السابقة للمدرسة عبر الدورات
   */
  async getCompletionRequestHistory(): Promise<CompletionHistoryRequest[]> {
    const response = await get<{ requests: CompletionHistoryRequest[] }>('/completion-requests/history');
    return response?.data?.requests || [];
  },

  /**
   * 16. POST /api/v1/completion-request-items/{id}/resolve
   * Mark a single completion item as resolved
   */
  async resolveCompletionItem(
    itemId: number,
    resolutionNotes: string,
    evidenceVersionId?: number
  ): Promise<void> {
    await post(`/completion-request-items/${itemId}/resolve`, {
      resolutionNotes,
      resolution_notes: resolutionNotes,
      evidenceVersionId,
      evidence_version_id: evidenceVersionId,
    });
  },

  /**
   * 17. POST /api/v1/completion-requests/{id}/resubmit
   * Resubmit completed items back to ministry supervisor
   */
  async resubmitCompletionRequest(requestId: number, schoolNotes?: string): Promise<ResubmitCompletionResponse> {
    const response = await post<ResubmitCompletionResponse>(`/completion-requests/${requestId}/resubmit`, {
      school_notes: schoolNotes,
    });
    return response.data!;
  },

  /**
   * 18. Export Official Report PDF via dedicated evaluator route
   */
  async exportReportPdf(context?: { evaluationId?: number; cycleId?: number }): Promise<void> {
    const response = await apiClient.get('/evaluator/export-report-pdf', {
      params: context,
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
    link.download = `تقرير_التقييم_الذاتي_الموثق_${dateStr}_${timeStr}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * 18.b Export Detailed Dossier Report PDF (Batch 5 - FE-GAP-08 / BE-GAP-07 / U-44)
   */
  async exportDetailedReportPdf(context?: { evaluationId?: number; cycleId?: number }): Promise<void> {
    const response = await apiClient.get('/evaluator/export-detailed-pdf', {
      params: context,
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
    link.download = `استمارة_التقرير_المفصلة_للتقييم_${dateStr}_${timeStr}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * 18.c Export Detailed Matrix Excel Workbook (Batch 5 - FE-GAP-08 / BE-GAP-07 / U-44)
   */
  async exportDetailedReportExcel(context?: { evaluationId?: number; cycleId?: number }): Promise<void> {
    const response = await apiClient.get('/evaluator/export-detailed-excel', {
      params: context,
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
    link.download = `مصفوفة_التقييم_الشاملة_${dateStr}_${timeStr}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * 18.d Export Unified Improvement Workbook (Suggestions, Plans, Actions) Excel
   */
  async exportImprovementWorkbook(context?: { evaluationId?: number; cycleId?: number }): Promise<void> {
    const response = await apiClient.get('/evaluator/export-improvement-workbook', {
      params: context,
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    link.download = `مصنف_خطط_ومقترحات_التطوير_${dateStr}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * 18.e Export Evidences Archive ZIP package (mode: 'latest' or 'all')
   */
  async exportEvidenceZip(
    mode: 'latest' | 'all' = 'latest',
    context?: { evaluationId?: number; cycleId?: number }
  ): Promise<void> {
    const response = await apiClient.get('/evaluator/export-evidences-zip', {
      params: { mode, ...context },
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart], {
      type: 'application/zip',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const modeName = mode === 'all' ? 'كافة_الإصدارات_التاريخية' : 'الإصدار_الأخير_الموثق';
    link.download = `حزمة_وثائق_الشواهد_${modeName}_${dateStr}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * 18.e2 Export Evidence Inventory & Compliance Registry Excel (XLSX)
   */
  async exportEvidenceInventoryExcel(context?: { evaluationId?: number; cycleId?: number }): Promise<void> {
    const response = await apiClient.get('/evaluator/export-evidence-inventory-excel', {
      params: context,
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    link.download = `سجل_جرد_ومطابقة_الشواهد_الموثقة_${dateStr}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * 18.f Export Digital Seal Certificate PDF with QR
   */
  async exportSealCertificatePdf(context?: { evaluationId?: number; cycleId?: number }): Promise<void> {
    const response = await apiClient.get('/evaluator/export-seal-certificate-pdf', {
      params: context,
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    link.download = `شهادة_الختم_الرقمي_الموثق_${dateStr}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * 18.g Fetch Historical Performance Trend for active school evaluation
   */
  async getHistoricalTrend(): Promise<HistoricalTrendData> {
    const response = await get<HistoricalTrendData>('/evaluator/trend');
    return response.data!;
  },

  /**
   * Fetch principal internal review note on draft report
   */
  async getInternalReviewNote(): Promise<{
    noteId?: number;
    reportId?: number;
    text: string;
    authorName?: string;
    authorRole?: string;
    updatedAt?: string;
  }> {
    const response = await get<{
      noteId?: number;
      reportId?: number;
      text: string;
      authorName?: string;
      authorRole?: string;
      updatedAt?: string;
    }>('/evaluator/internal-review-note');
    return response.data!;
  },

  /**
   * Save principal internal review note on draft report
   */
  async saveInternalReviewNote(text: string): Promise<{
    noteId: number;
    reportId: number;
    text: string;
    authorName: string;
    authorRole: string;
    updatedAt: string;
  }> {
    const response = await post<{
      noteId: number;
      reportId: number;
      text: string;
      authorName: string;
      authorRole: string;
      updatedAt: string;
    }>('/evaluator/internal-review-note', { text });
    return response.data!;
  },

  /**
   * 19. GET /api/v1/evaluator/evidence-inventory
   * Fetch 109 indicators evidence inventory and sufficiency stats
   */
  async getEvidenceInventory(): Promise<EvidenceInventoryData> {
    const response = await get<EvidenceInventoryData>('/evaluator/evidence-inventory');
    return response.data!;
  },

  /**
   * 20. POST /api/v1/evaluator/evidence-links/multi
   * Multi-link a document version to multiple indicators
   */
  async multiLinkEvidence(payload: {
    documentId: number;
    versionId?: number;
    indicatorIds: number[];
    unlinkedIndicatorIds?: number[];
    coveredRequirements?: number[];
    justification?: string;
  }): Promise<void> {
    await post('/evaluator/evidence-links/multi', {
      documentId: payload.documentId,
      versionId: payload.versionId,
      indicatorIds: payload.indicatorIds,
      unlinkedIndicatorIds: payload.unlinkedIndicatorIds,
      coveredRequirements: payload.coveredRequirements,
      justification: payload.justification,
    });
  },

  /**
   * 21. DELETE /api/v1/evidence-links/{linkId}
   * Unlink an evidence link safely without deleting the underlying file
   */
  async unlinkEvidence(linkId: number): Promise<void> {
    await del(`/evidence-links/${linkId}`);
  },

  /**
   * 21.a2 PATCH /api/v1/evidence-links/{id}/covered-requirements
   * Update covered mandatory requirements for an existing evidence link
   */
  async updateLinkCoveredRequirements(
    linkId: number,
    coveredRequirements: number[]
  ): Promise<{ linkId: number; coveredRequirements: number[] }> {
    const response = await patch<{ linkId: number; coveredRequirements: number[] }>(
      `/evidence-links/${linkId}/covered-requirements`,
      { coveredRequirements }
    );
    return response.data!;
  },

  /**
   * 21.b POST /api/v1/evaluator/indicators/{indicatorId}/reset
   * Safely reset a single indicator score/evaluation result (and optionally unlink evidences)
   */
  async resetIndicator(
    indicatorId: number,
    unlinkEvidences: boolean = false
  ): Promise<{ indicatorId: number; resetResultsCount: number; unlinkedEvidencesCount: number }> {
    const response = await post<{ indicatorId: number; resetResultsCount: number; unlinkedEvidencesCount: number }>(
      `/evaluator/indicators/${indicatorId}/reset`,
      { unlinkEvidences }
    );
    return response.data!;
  },

  /**
   * 21.c POST /api/v1/evaluator/standards/{standardId}/reset
   * Safely reset all indicators in a standard (and optionally unlink evidences)
   */
  async resetStandard(
    standardId: number,
    unlinkEvidences: boolean = false
  ): Promise<{ standardId: number; affectedIndicatorsCount: number; resetResultsCount: number; unlinkedEvidencesCount: number }> {
    const response = await post<{
      standardId: number;
      affectedIndicatorsCount: number;
      resetResultsCount: number;
      unlinkedEvidencesCount: number;
    }>(`/evaluator/standards/${standardId}/reset`, { unlinkEvidences });
    return response.data!;
  },

  /**
   * 22. GET /api/v1/improvement-plans/action-catalog
   * Retrieve standard action templates for improvement plans
   */
  async getActionCatalog(standardCode?: string, planType?: string): Promise<ActionCatalogItem[]> {
    const params: Record<string, string> = {};
    if (standardCode) params.sub_standard_code = standardCode;
    if (planType) params.plan_type = planType;

    const response = await get<unknown>('/improvement-plans/action-catalog', { params });
    const raw = response.data;
    const items = (
      Array.isArray(raw)
        ? raw
        : raw && typeof raw === 'object' && Array.isArray((raw as { data?: unknown }).data)
          ? (raw as { data: unknown[] }).data
          : []
    ) as JsonRecord[];

    return items.map((item) => ({
      catalog_id: Number(item.catalog_id || item.catalogId || item.id || 0),
      sub_standard_code: String(item.sub_standard_code || item.standardCode || ''),
      plan_type: (item.plan_type || item.planType || 'QualityImprovement') as PlanType,
      title: String(item.title || item.action_title || ''),
      description: String(item.description || item.suggested_responsible_description || ''),
      target_score: Number(item.target_score || item.defaultTarget || 3),
      timeframe: item.suggested_duration_days
        ? `${String(item.suggested_duration_days)} يوم`
        : String(item.timeframe || item.defaultTimeframe || 'فصل دراسي'),
      responsible_role: String(
        item.suggested_responsible_description || item.responsible_role || 'فريق التحسين المدرسي'
      ),
    }));
  },

  /**
   * 23. GET /api/v1/evaluator/improvement-suggestions
   * Formula-based auto suggestions (FR-SCH-16)
   */
  async getImprovementSuggestions(targetScore?: number): Promise<ImprovementSuggestion[]> {
    const params: Record<string, number> = {};
    if (targetScore) params.target_score = targetScore;

    const res = await get<unknown>('/evaluator/improvement-suggestions', { params });
    const raw = res?.data;
    const rawObj = raw && typeof raw === 'object' ? (raw as JsonRecord) : {};
    const suggestions = (
      Array.isArray(raw) ? raw : Array.isArray(rawObj.suggestions) ? rawObj.suggestions : []
    ) as JsonRecord[];

    return suggestions.map((s) => {
      const score = Number(s.currentScore !== undefined ? s.currentScore : s.score ?? 1);
      const target = Number(s.targetScore ?? rawObj.targetScore ?? 3);
      const gap = Number(s.gap ?? target - score);
      const priority = (s.priority || s.suggestedPriority || (score <= 1 ? 'High' : 'Medium')) as PriorityLevel;
      const resultId = Number(s.resultId || s.result_id || s.indicatorId || 0);
      const indicatorId = Number(s.indicatorId || s.indicator_id || s.resultId || 0);
      const indicatorTitle = s.indicatorName || s.indicator_name || s.indicatorTitle;

      return {
        resultId,
        indicatorId,
        indicatorCode: String(s.indicatorCode || s.indicator_code || 'IND-GAP'),
        indicatorName: String(indicatorTitle || `مؤشر فجوة #${indicatorId}`),
        standardCode: String(s.standardCode || s.standard_code || ''),
        standardName: String(s.standardName || s.standard_name || 'المعايير الوطنية'),
        score,
        targetScore: target,
        gap,
        suggestedPriority: priority,
        priorityLabel: priority === 'High' ? 'أولوية قصوى (فجوة حرجة)' : 'أولوية متوسطة',
        suggestedName: String(s.suggestedName || s.name || `تحسين أداء: ${String(indicatorTitle || 'المؤشر')}`),
        isAdopted: Boolean(s.isAdopted || s.isAlreadyAdopted),
        isPreviouslyAdopted: Boolean(s.isPreviouslyAdopted),
        adoptedAreaId: (s.adoptedAreaId || s.area_id || null) as number | null,
        adoptedPlan: (s.adoptedPlan || null) as ImprovementSuggestion['adoptedPlan'],
        isExcluded: Boolean(s.isExcluded),
        excludedAt: (s.excludedAt || null) as string | null,
      };
    });
  },

  /**
   * POST /api/v1/evaluator/suggestions/{resultId}/exclude
   * Exclude an unadopted improvement suggestion
   */
  async excludeSuggestion(resultId: number): Promise<void> {
    await post(`/evaluator/suggestions/${resultId}/exclude`);
  },

  /**
   * POST /api/v1/evaluator/suggestions/{resultId}/restore
   * Restore an excluded improvement suggestion
   */
  async restoreSuggestion(resultId: number): Promise<void> {
    await post(`/evaluator/suggestions/${resultId}/restore`);
  },

  /**
   * GET /api/v1/evaluator/discrepancies/audit
   * Deterministic Discrepancy Auditor for early inconsistency detection (AI Audit Tab)
   */
  async getDiscrepanciesAudit(): Promise<DiscrepancyAuditResponse> {
    const response = await get<DiscrepancyAuditResponse>('/evaluator/discrepancies/audit');
    return response.data!;
  },

  /**
   * 24. POST /api/v1/improvement-areas
   * Adopt a suggestion and create an approved improvement area with its executable action
   */
  async adoptSuggestion(payload: {
    resultId: number;
    name?: string;
    actionTitle?: string;
    leader?: string;
    startDate?: string;
    dueDate?: string;
    description?: string;
    priority?: PriorityLevel;
    targetScore?: number;
    planId?: number;
  }): Promise<void> {
    await post('/improvement-areas', {
      resultId: payload.resultId,
      name: payload.name || payload.actionTitle || 'مجال تحسين معتمد لمؤشر الفجوة',
      actionTitle: payload.actionTitle || payload.name,
      leader: payload.leader,
      startDate: payload.startDate,
      dueDate: payload.dueDate,
      description: payload.description,
      priority: payload.priority || 'High',
      targetScore: payload.targetScore,
      planId: payload.planId,
    });
  },

  /**
   * DELETE /api/v1/improvement-areas/{id}
   * Cancel adopting an improvement area
   */
  async deleteImprovementArea(areaId: number): Promise<void> {
    await del(`/improvement-areas/${areaId}`);
  },

  /**
   * 25. POST /api/v1/improvement-actions/{id}/evidences
   * Attach an evidence to a plan action
   */
  async attachActionEvidence(actionId: number, payload: number | {
    evidenceId?: number;
    evidenceLinkId?: number;
    documentVersionId?: number;
    file?: File;
    title?: string;
  }): Promise<void> {
    if (typeof payload === 'number') {
      await post(`/improvement-actions/${actionId}/evidences`, {
        evidenceLinkId: payload,
        evidenceId: payload,
      });
      return;
    }
    if (payload.file) {
      const formData = new FormData();
      formData.append('file', payload.file);
      if (payload.title) formData.append('title', payload.title);
      formData.append('actionId', String(actionId));
      await post(`/improvement-actions/${actionId}/evidences`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    } else {
      await post(`/improvement-actions/${actionId}/evidences`, {
        evidenceLinkId: payload.evidenceLinkId ?? payload.evidenceId,
        evidenceId: payload.evidenceId ?? payload.evidenceLinkId,
        documentVersionId: payload.documentVersionId,
      });
    }
  },

  /**
   * 26. GET /api/v1/notifications
   * Fetch authenticated user notifications
   */
  async getNotifications(isRead?: boolean): Promise<EvaluatorNotificationItem[]> {
    const params: Record<string, boolean> = {};
    if (isRead !== undefined) params.is_read = isRead;
    const response = await get<EvaluatorNotificationItem[] | { data?: EvaluatorNotificationItem[] }>('/notifications', {
      params,
    });
    const raw = response.data;
    return Array.isArray(raw) ? raw : raw?.data || [];
  },

  /**
   * 27. GET /api/v1/notifications/unread-count
   * Fetch count of unread notifications
   */
  async getUnreadNotificationsCount(): Promise<number> {
    const response = await get<{ unreadCount: number }>('/notifications/unread-count');
    return response.data?.unreadCount ?? 0;
  },

  /**
   * 28. PATCH /api/v1/notifications/{id}/read
   * Mark a single notification as read
   */
  async markNotificationAsRead(id: number): Promise<void> {
    await patch(`/notifications/${id}/read`);
  },

  /**
   * 29. POST /api/v1/notifications/mark-all-read
   * Mark all notifications as read
   */
  async markAllNotificationsAsRead(): Promise<void> {
    await post('/notifications/mark-all-read');
  },

  /**
   * 30. Download evidence physical file via backend storage stream
   */
  async downloadEvidence(versionId: number, fileName: string): Promise<void> {
    const response = await apiClient.get(`/document-versions/${versionId}/download`, {
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart]);
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * 30.b GET /api/v1/document-versions/{versionId}/preview-content
   * Extract structured .docx/text preview content for in-app quick modal
   */
  async previewDocumentContent(versionId: number): Promise<DocumentPreviewContentResponse> {
    const response = await get<DocumentPreviewContentResponse>(`/document-versions/${versionId}/preview-content`);
    return response.data!;
  },

  /**
   * 30.c Fetch raw document Blob (for PDF/image inline preview)
   */
  async fetchDocumentBlob(versionId: number, defaultMimeType?: string): Promise<Blob> {
    const response = await apiClient.get(`/document-versions/${versionId}/download`, {
      responseType: 'blob',
    });
    const raw =
      response && typeof response === 'object' && 'data' in response && (response as { data: unknown }).data instanceof Blob
        ? (response as { data: Blob }).data
        : response;
    if (raw instanceof Blob) {
      return defaultMimeType ? new Blob([raw], { type: raw.type || defaultMimeType }) : raw;
    }
    return new Blob([raw as unknown as BlobPart], defaultMimeType ? { type: defaultMimeType } : undefined);
  },

  /**
   * 31. GET /api/v1/evaluations
   * List all evaluation cycles/dossiers of the school for archive viewing (IMP-06)
   */
  async getSchoolEvaluations(): Promise<EvaluationCycleArchiveItem[]> {
    const response = await get<JsonRecord[]>('/evaluations');
    const items = Array.isArray(response.data) ? response.data : [];
    return items.map((ev) => {
      const cycle = (ev.cycle && typeof ev.cycle === 'object' ? ev.cycle : {}) as JsonRecord;
      const cycleStatus = String(cycle.status || 'Active');
      const evaluationStatus = String(ev.status || 'InProgress');
      const isLocked =
        ['Submitted', 'UnderReview', 'Completed'].includes(evaluationStatus) ||
        cycleStatus === 'Closed';
      return {
        evaluationId: Number(ev.evaluationId || ev.evaluation_id || 0),
        cycleId: Number(ev.cycleId || ev.cycle_id || cycle.cycleId || cycle.cycle_id || 1),
        academicYear: String(cycle.academicYear || cycle.academic_year || ev.academicYear || '2026/2027'),
        cycleStatus,
        evaluationStatus,
        isLocked,
        createdAt: String(ev.createdAt || ev.created_at || ''),
      };
    });
  },

  /**
   * 32. GET /api/v1/evaluations/{id}/indicators-context
   * Fetch school quantitative metrics context for indicators (IMP-07 / GAP-EV-08)
   */
  async getIndicatorsContext(evaluationId: number): Promise<IndicatorsContextResponse> {
    const response = await get<Partial<IndicatorsContextResponse>>(`/evaluations/${evaluationId}/indicators-context`);
    const raw = response.data || {};
    return {
      evaluationId,
      is_snapshot: Boolean(raw.is_snapshot),
      is_legacy_completed_without_snapshot: Boolean(raw.is_legacy_completed_without_snapshot),
      notice: raw.notice || '',
      indicators: raw.indicators || {},
    };
  },

  /**
   * 33. GET /api/v1/evaluations/{id}/action-recommendations
   * Fetch action catalog recommendations for weak indicators 0/1 (IMP-08 / GAP-EV-09)
   */
  async getActionRecommendations(evaluationId: number, indicatorCode: string): Promise<ActionRecommendationsResponse> {
    const response = await get<Partial<ActionRecommendationsResponse>>(
      `/evaluations/${evaluationId}/action-recommendations`,
      { params: { indicator_code: indicatorCode } }
    );
    const raw = response.data || {};
    return {
      is_weak: Boolean(raw.is_weak),
      indicator_code: raw.indicator_code || indicatorCode,
      indicator_name: raw.indicator_name || null,
      sub_standard_code: raw.sub_standard_code || null,
      score: raw.score ?? null,
      recommendations_count: raw.recommendations_count ?? (raw.recommendations?.length || 0),
      message: raw.message || '',
      recommendations: Array.isArray(raw.recommendations) ? raw.recommendations : [],
    };
  },

  /**
   * 34. POST /api/v1/evaluation-results/{resultId}/notes
   * Add a reviewer or evaluator note to an evaluation result
   */
  async addEvaluationResultNote(resultId: number, text: string): Promise<void> {
    await post(`/evaluation-results/${resultId}/notes`, { text });
  },

  /**
   * 35. GET /api/v1/evaluator/audit-hub
   * Fetch aggregated indicators, review status, plans, and completion for the Audit Hub
   */
  async getAuditHub(): Promise<AuditHubData> {
    const response = await get<AuditHubData>('/evaluator/audit-hub');
    return response.data!;
  },

  /**
   * 36. POST /api/v1/evaluator/audit-hub/indicators/{indicatorId}/review-note
   * Add a quick administrative review note from the Audit Hub
   */
  async addAuditIndicatorReviewNote(indicatorId: number, text: string): Promise<JsonRecord> {
    const response = await post<JsonRecord>(`/evaluator/audit-hub/indicators/${indicatorId}/review-note`, { text });
    return response.data!;
  },

  /**
   * 37. GET /api/v1/ai/mvp-scope
   * Fetch Slice 12 Phase 1 MVP scope & active AI provider summary
   */
  async getAiMvpScope(): Promise<AiMvpScopeResponse> {
    const response = await get<AiMvpScopeResponse>('/ai/mvp-scope');
    return response.data!;
  },

  /**
   * 38. POST /api/v1/ai/evidences/{versionId}/inspect
   * Run Stage 1 AI compliance inspection for an evidence version
   */
  async inspectEvidenceAi(
    versionId: number,
    payload?: { indicatorId?: number; templateId?: string; force?: boolean }
  ): Promise<AiEvidenceInspectionResult> {
    const response = await post<AiEvidenceInspectionResult>(`/ai/evidences/${versionId}/inspect`, payload || {});
    return response.data!;
  },

  /**
   * 39. GET /api/v1/ai/evidences/{versionId}/inspection
   * Fetch latest Stage 1 AI inspection result for an evidence version
   */
  async getEvidenceAiInspection(versionId: number): Promise<AiEvidenceInspectionResult | null> {
    const response = await get<AiEvidenceInspectionResult | null>(`/ai/evidences/${versionId}/inspection`);
    return response.data ?? null;
  },

  /**
   * 39b. GET /api/v1/ai/evidences/{versionId}/readiness
   * Pre-check whether an evidence version will trigger Gemini, Empty Guard, or Out-of-Scope
   */
  async checkEvidenceAiReadiness(versionId: number, templateId?: string): Promise<AiEvidenceReadiness> {
    const response = await get<AiEvidenceReadiness>(`/ai/evidences/${versionId}/readiness`, {
      params: templateId ? { templateId } : undefined,
    });
    return response.data!;
  },

  /**
   * 40. GET /api/v1/evidences/templates/{templateCode}/download
   * Download official evidence template (.docx for the 5 core templates, or .zip/.md otherwise) via authenticated Blob
   */
  async downloadEvidenceTemplate(templateCode: string, fileName?: string): Promise<void> {
    const cleanCode = templateCode.trim().toUpperCase();
    const response = await apiClient.get(`/evidences/templates/${encodeURIComponent(cleanCode)}/download`, {
      responseType: 'blob',
    });

    const blob = new Blob([response as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || `${cleanCode}_template.docx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },
};
