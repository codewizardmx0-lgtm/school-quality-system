import { useState, useEffect, useCallback } from 'react';
import { evaluatorApi } from '../api/evaluatorApi';
import { extractApiErrorMessage } from '../../../api/apiTypes';
import type {
  AiEvidenceInspectionResult,
  AiMvpScopeResponse,
  EvidenceItem,
} from '../api/evaluationTypes';

const PRIVACY_SESSION_KEY = 'slice12_ai_binary_privacy_confirmed';

interface PendingPrivacyInspect {
  evidence: EvidenceItem;
  templateId?: string;
  indicatorId?: number;
}

export function useEvidenceAiInspector(onInspectSuccess?: (res: AiEvidenceInspectionResult) => void) {
  const [mvpScope, setMvpScope] = useState<AiMvpScopeResponse | null>(null);
  const [selectedInspection, setSelectedInspection] = useState<AiEvidenceInspectionResult | null>(null);
  const [inspectingVersionId, setInspectingVersionId] = useState<number | null>(null);
  const [isLoadingInspection, setIsLoadingInspection] = useState<boolean>(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [pendingPrivacy, setPendingPrivacy] = useState<PendingPrivacyInspect | null>(null);

  useEffect(() => {
    let active = true;
    evaluatorApi
      .getAiMvpScope()
      .then((res) => {
        if (active) setMvpScope(res);
      })
      .catch(() => {
        // عرض واجهة الفحص مع معلومات مبدئية عند فشل الجلب المسبق
      });
    return () => {
      active = false;
    };
  }, []);

  const loadInspection = useCallback(async (versionId: number) => {
    setIsLoadingInspection(true);
    setInspectError(null);
    try {
      const res = await evaluatorApi.getEvidenceAiInspection(versionId);
      setSelectedInspection(res);
      return res;
    } catch (err: unknown) {
      setInspectError(extractApiErrorMessage(err, 'تعذر تحميل نتيجة فحص الشاهد.'));
      return null;
    } finally {
      setIsLoadingInspection(false);
    }
  }, []);

  const executeInspect = useCallback(
    async (evidence: EvidenceItem, templateId?: string, indicatorId?: number) => {
      setInspectingVersionId(evidence.id);
      setInspectError(null);
      try {
        const res = await evaluatorApi.inspectEvidenceAi(evidence.id, {
          templateId,
          indicatorId,
        });
        setSelectedInspection(res);
        onInspectSuccess?.(res);
        return res;
      } catch (err: unknown) {
        setInspectError(extractApiErrorMessage(err, 'تعذر إتمام فحص الشاهد بالذكاء الاصطناعي.'));
        return null;
      } finally {
        setInspectingVersionId(null);
      }
    },
    [onInspectSuccess]
  );

  const requestInspect = useCallback(
    async (evidence: EvidenceItem, templateId?: string, indicatorId?: number) => {
      const isBinaryMedia =
        evidence.mimeType?.includes('pdf') ||
        evidence.mimeType?.startsWith('image/') ||
        /\.(pdf|png|jpe?g|webp)$/i.test(evidence.fileName || '');

      const hasSessionConsent =
        typeof window !== 'undefined' && window.sessionStorage.getItem(PRIVACY_SESSION_KEY) === '1';

      if (isBinaryMedia && !hasSessionConsent) {
        setPendingPrivacy({ evidence, templateId, indicatorId });
        return null;
      }

      return executeInspect(evidence, templateId, indicatorId);
    },
    [executeInspect]
  );

  const confirmPrivacyAndInspect = useCallback(async () => {
    if (!pendingPrivacy) return null;
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(PRIVACY_SESSION_KEY, '1');
    }
    const target = pendingPrivacy;
    setPendingPrivacy(null);
    return executeInspect(target.evidence, target.templateId, target.indicatorId);
  }, [pendingPrivacy, executeInspect]);

  const cancelPrivacyPrompt = useCallback(() => {
    setPendingPrivacy(null);
  }, []);

  return {
    mvpScope,
    selectedInspection,
    setSelectedInspection,
    inspectingVersionId,
    isLoadingInspection,
    inspectError,
    setInspectError,
    pendingPrivacy,
    loadInspection,
    requestInspect,
    confirmPrivacyAndInspect,
    cancelPrivacyPrompt,
  };
}
