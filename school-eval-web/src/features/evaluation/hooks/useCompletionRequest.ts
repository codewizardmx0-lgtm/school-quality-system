import { useState, useEffect, useCallback } from 'react';
import { evaluatorApi } from '../api/evaluatorApi';
import type {
  CompletionHistoryRequest,
  CompletionRequestData,
  ResubmitCompletionResponse,
} from '../api/evaluationTypes';

export function useCompletionRequest() {
  const [completionData, setCompletionData] = useState<CompletionRequestData | null>(null);
  const [historyRequests, setHistoryRequests] = useState<CompletionHistoryRequest[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [isResubmitting, setIsResubmitting] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [resubmitResult, setResubmitResult] = useState<ResubmitCompletionResponse | null>(null);

  const fetchCompletionRequest = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await evaluatorApi.getCurrentCompletionRequest();
      setCompletionData(data);
    } catch (err) {
      console.error('Failed to load completion request:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchCompletionHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    try {
      const list = await evaluatorApi.getCompletionRequestHistory();
      setHistoryRequests(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load completion request history:', err);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => fetchCompletionRequest());
    void Promise.resolve().then(() => fetchCompletionHistory());
  }, [fetchCompletionRequest, fetchCompletionHistory]);

  const isNeedsCompletionMode = Boolean(completionData && completionData.status === 'Open');

  // التحقق مما إذا كان مؤشر معين مفتوحاً للتعديل الجزئي
  const isIndicatorUnlockedForCompletion = useCallback(
    (indicatorId: number): boolean => {
      if (!completionData || completionData.status !== 'Open') return false;
      return completionData.flaggedItems.some(
        (item) => item.indicatorId === indicatorId && item.status.toLowerCase() === 'pending'
      );
    },
    [completionData]
  );

  // استخراج صلاحيات التعديل الدقيقة للمؤشر أثناء طلب الاستكمال
  const getItemPermissions = useCallback(
    (indicatorId: number) => {
      if (!completionData || completionData.status !== 'Open') {
        return {
          isFlagged: false,
          isPending: false,
          isResolved: false,
          canReviewScore: true,
          canEditJustification: true,
          canUploadEvidence: true,
          canLinkPlan: true,
          allowedActions: [] as string[],
          missingDescription: null as string | null,
        };
      }

      const item = completionData.flaggedItems.find((i) => i.indicatorId === indicatorId);
      if (!item) {
        return {
          isFlagged: false,
          isPending: false,
          isResolved: false,
          canReviewScore: false,
          canEditJustification: false,
          canUploadEvidence: false,
          canLinkPlan: false,
          allowedActions: [] as string[],
          missingDescription: null as string | null,
        };
      }

      const isPending = item.status.toLowerCase() === 'pending';
      const isResolved = item.status.toLowerCase() === 'resolved';
      const actions = item.allowedActions && item.allowedActions.length > 0
        ? item.allowedActions
        : ['upload_replace_evidence'];

      return {
        isFlagged: true,
        isPending,
        isResolved,
        canReviewScore: isPending && actions.includes('review_score'),
        canEditJustification: isPending && actions.includes('edit_justification'),
        canUploadEvidence: isPending && actions.includes('upload_replace_evidence'),
        canLinkPlan: isPending && actions.includes('link_improvement_plan'),
        allowedActions: actions,
        missingDescription: item.missingDescription,
      };
    },
    [completionData]
  );

  const hasAnyLinkPlanPermission = Boolean(
    completionData &&
      completionData.status === 'Open' &&
      completionData.flaggedItems.some(
        (item) =>
          item.status.toLowerCase() === 'pending' &&
          (item.allowedActions || []).includes('link_improvement_plan')
      )
  );

  // حل بند استكمال محدد
  const resolveItem = useCallback(
    async (itemId: number, resolutionNotes: string, evidenceVersionId?: number) => {
      setIsResolving(true);
      try {
        await evaluatorApi.resolveCompletionItem(itemId, resolutionNotes, evidenceVersionId);
        setCompletionData((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            flaggedItems: prev.flaggedItems.map((item) =>
              item.itemId === itemId
                ? {
                    ...item,
                    status: 'Resolved',
                    resolutionNotes,
                  }
                : item
            ),
          };
        });
        setSuccessMessage('تم تسجيل المعالجة بنجاح');
        setTimeout(() => setSuccessMessage(null), 3000);
      } catch (err) {
        console.error(`Failed to resolve item ${itemId}:`, err);
        throw err;
      } finally {
        setIsResolving(false);
      }
    },
    []
  );

  // إعادة الرفع النهائي للمشرف بعد حل كافة البنود
  const resubmitToMinistry = useCallback(
    async (schoolNotes?: string) => {
      if (!completionData) return null;
      setIsResubmitting(true);

      try {
        const res = await evaluatorApi.resubmitCompletionRequest(completionData.requestId, schoolNotes);
        setCompletionData((prev) => (prev ? { ...prev, status: 'UnderReview' } : null));
        setResubmitResult(res);
        setSuccessMessage('تمت إعادة الرفع للمراجعة الإشرافية بنجاح وتوليد رمز تتبع جديد للمحاولة.');
        return res;
      } catch (err) {
        console.error('Failed to resubmit completion request:', err);
        throw err;
      } finally {
        setIsResubmitting(false);
      }
    },
    [completionData]
  );

  return {
    completionData,
    historyRequests,
    isLoading,
    isLoadingHistory,
    isResolving,
    isResubmitting,
    successMessage,
    resubmitResult,
    isNeedsCompletionMode,
    hasAnyLinkPlanPermission,
    getItemPermissions,
    isIndicatorUnlockedForCompletion,
    resolveItem,
    resubmitToMinistry,
    refreshCompletion: fetchCompletionRequest,
    refreshHistory: fetchCompletionHistory,
  };
}
