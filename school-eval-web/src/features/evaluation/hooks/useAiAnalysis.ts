import { useState, useEffect, useCallback, useRef } from 'react';
import { evaluatorApi } from '../api/evaluatorApi';
import type {
  AiAnalysisData,
  AiRecommendationsResponse,
  AiInitiative,
  AiRecommendationStatus,
  AiRecommendationUpdatePayload,
} from '../api/evaluationTypes';

export function useAiAnalysis() {
  const [analysisData, setAnalysisData] = useState<AiAnalysisData | null>(null);
  const [recommendations, setRecommendations] = useState<AiRecommendationsResponse | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isLoadingRecs, setIsLoadingRecs] = useState<boolean>(false);
  const [selectedInitiativeForTransfer, setSelectedInitiativeForTransfer] = useState<AiInitiative | null>(null);
  const [transferSuccessNotice, setTransferSuccessNotice] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const isAnalyzingRef = useRef<boolean>(false);

  // بدء تشغيل التحليل الآلي (مع قفل منع النقر المتكرر ودعم إعادة التشغيل القسري)
  const runAiAnalysis = useCallback(async (force = false) => {
    if (isAnalyzingRef.current) return;
    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const result = await evaluatorApi.triggerAiAnalysis(undefined, force);
      setAnalysisData(result);
      // جلب التوصيات فوراً
      const recs = await evaluatorApi.getAiRecommendations(result.analysisId);
      setRecommendations(recs);
    } catch (err) {
      console.error('Failed to run AI analysis:', err);
      setAnalysisError('تعذر إتمام التحليل الذكي حالياً، يرجى المحاولة مجدداً.');
    } finally {
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  }, []);

  // جلب التوصيات المبدئية عند التحميل (آخر تحليل خاص بملف تقييم المدرسة الحالية)
  const loadInitialRecommendations = useCallback(async () => {
    setIsLoadingRecs(true);
    try {
      const recs = await evaluatorApi.getAiRecommendations(0);
      setRecommendations(recs);
    } catch (err) {
      console.error('Failed to load AI recommendations:', err);
    } finally {
      setIsLoadingRecs(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadInitialRecommendations());
  }, [loadInitialRecommendations]);

  // تحديث حالة أو تفاصيل توصية معينة (قبول / تعديل كامل / تجاهل)
  const updateRecommendationStatus = useCallback(
    async (
      id: number,
      status: AiRecommendationStatus,
      modificationsOrPayload?: string | AiRecommendationUpdatePayload
    ) => {
      const updates: AiRecommendationUpdatePayload =
        typeof modificationsOrPayload === 'string' || modificationsOrPayload === undefined
          ? {
              ...(modificationsOrPayload !== undefined ? { humanModifications: modificationsOrPayload } : {}),
            }
          : modificationsOrPayload;

      setRecommendations((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          initiatives: prev.initiatives.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status,
                  title: updates.title ?? item.title,
                  priority: updates.priority ?? item.priority,
                  description:
                    updates.description !== undefined
                      ? updates.impactMetric
                        ? `${updates.description} | مؤشر قياس الأثر: ${updates.impactMetric}`
                        : updates.description
                      : item.description,
                  humanModifications:
                    updates.humanModifications !== undefined
                      ? updates.humanModifications
                      : item.humanModifications,
                }
              : item
          ),
        };
      });

      try {
        const saved = await evaluatorApi.updateAiRecommendationStatus(id, status, modificationsOrPayload);
        if (saved) {
          setRecommendations((prev) => {
            if (!prev) return null;
            return {
              ...prev,
              initiatives: prev.initiatives.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      status: saved.status ?? item.status,
                      title: saved.title ?? item.title,
                      description: saved.description ?? item.description,
                      priority: saved.priority ?? item.priority,
                      humanModifications:
                        saved.humanModifications !== undefined ? saved.humanModifications : item.humanModifications,
                    }
                  : item
              ),
            };
          });
        }
      } catch (err) {
        console.error(`Failed to update recommendation ${id}:`, err);
      }
    },
    []
  );

  // نقل التوصية إلى مسودة الخطة المدرسية
  const transferInitiativeToPlan = useCallback(
    async (initiative: AiInitiative, leader: string, dueDate: string, progressDescription?: string) => {
      try {
        await evaluatorApi.createImprovementAction({
          title: initiative.title,
          leader,
          startDate: new Date().toISOString().split('T')[0],
          dueDate,
          status: 'InProgress',
          progressDescription: progressDescription || 'تم نقل المبادرة وتضمينها من مقترحات التحليل الذكي.',
          completionPercentage: 10,
          recommendationId: initiative.id,
        });

        // تحديث حالة المبادرة إلى Accepted
        setRecommendations((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            initiatives: prev.initiatives.map((item) =>
              item.id === initiative.id ? { ...item, status: 'Accepted' } : item
            ),
          };
        });

        setTransferSuccessNotice(`تم نقل مبادرة "${initiative.title}" بنجاح إلى خطة التحسين المدرسي.`);
        setTimeout(() => setTransferSuccessNotice(null), 4000);
      } catch (err) {
        console.error('Failed to transfer initiative to plan:', err);
      }
    },
    []
  );

  return {
    analysisData,
    recommendations,
    isAnalyzing,
    isLoadingRecs,
    selectedInitiativeForTransfer,
    setSelectedInitiativeForTransfer,
    transferSuccessNotice,
    analysisError,
    runAiAnalysis,
    updateRecommendationStatus,
    transferInitiativeToPlan,
  };
}
