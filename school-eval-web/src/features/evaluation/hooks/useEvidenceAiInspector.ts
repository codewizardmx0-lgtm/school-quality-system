import { useState, useEffect, useCallback, useRef } from 'react';
import { evaluatorApi } from '../api/evaluatorApi';
import { extractApiErrorMessage } from '../../../api/apiTypes';
import { CORE_INDICATOR_TEMPLATE_MAP } from '../data/evidenceTemplates';
import type {
  AiEvidenceInspectionResult,
  AiEvidenceReadiness,
  AiMvpScopeResponse,
  EvidenceItem,
} from '../api/evaluationTypes';

export const DOCX_ONLY_AI_NOTICE = 'الفحص الذكي متاح حالياً لقوالب Word (.docx) فقط.';

export function isWordExtractableEvidence(ev: Pick<EvidenceItem, 'fileName' | 'mimeType' | 'isWordExtractable'>): boolean {
  if (typeof ev.isWordExtractable === 'boolean') {
    return ev.isWordExtractable;
  }

  const fileName = (ev.fileName || '').toLowerCase();
  const mime = (ev.mimeType || '').toLowerCase();

  return (
    /\.(docx|txt|md|csv)$/i.test(fileName) ||
    mime.includes('wordprocessingml') ||
    mime.startsWith('text/')
  );
}

export function resolveEvidenceTemplateId(ev: EvidenceItem): string | null {
  if (ev.suggestedTemplateId) {
    return ev.suggestedTemplateId;
  }

  const normalizedPrimary = (ev.indicatorCode || '').trim().replace(/\./g, '-');
  if (normalizedPrimary && CORE_INDICATOR_TEMPLATE_MAP[normalizedPrimary]) {
    return CORE_INDICATOR_TEMPLATE_MAP[normalizedPrimary];
  }

  if (ev.linkedIndicators) {
    for (const li of ev.linkedIndicators) {
      const code = (li.indicatorCode || '').trim().replace(/\./g, '-');
      if (code && CORE_INDICATOR_TEMPLATE_MAP[code]) {
        return CORE_INDICATOR_TEMPLATE_MAP[code];
      }
    }
  }

  const hay = `${ev.fileName || ''} ${ev.title || ''}`;
  const match = hay.match(/\b(STD-(?:01-1|02-2|05-3|06-1|07-2))\b/i);
  if (match) {
    return match[1].toUpperCase();
  }

  return null;
}

export function useEvidenceAiInspector(
  onInspectSuccess?: (res: AiEvidenceInspectionResult) => void,
  onInspectValidationError?: (msg: string) => void
) {
  const [mvpScope, setMvpScope] = useState<AiMvpScopeResponse | null>(null);
  const [selectedInspection, setSelectedInspection] = useState<AiEvidenceInspectionResult | null>(null);
  const [inspectingVersionId, setInspectingVersionId] = useState<number | null>(null);
  const [loadingVersionId, setLoadingVersionId] = useState<number | null>(null);
  const [checkingReadinessId, setCheckingReadinessId] = useState<number | null>(null);
  const [isLoadingInspection, setIsLoadingInspection] = useState<boolean>(false);
  const [inspectError, setInspectError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    evaluatorApi
      .getAiMvpScope()
      .then((res) => {
        if (active) setMvpScope(res);
      })
      .catch(() => {
        // عرض واجهة الفحص ببيانات القوالب الخمسة المعتمدة عند تعذر الجلب المسبق
      });
    return () => {
      active = false;
    };
  }, []);

  const loadInspection = useCallback(async (versionId: number) => {
    setLoadingVersionId(versionId);
    setIsLoadingInspection(true);
    setInspectError(null);
    try {
      const res = await evaluatorApi.getEvidenceAiInspection(versionId);
      if (!res) {
        setInspectError('لا توجد نتيجة فحص محفوظة لهذه النسخة بعد.');
        onInspectValidationError?.('لا توجد نتيجة فحص محفوظة لهذه النسخة بعد.');
        return null;
      }
      setSelectedInspection(res);
      return res;
    } catch (err: unknown) {
      const msg = extractApiErrorMessage(err, 'تعذر تحميل نتيجة فحص الشاهد.');
      setInspectError(msg);
      onInspectValidationError?.(msg);
      return null;
    } finally {
      setLoadingVersionId(null);
      setIsLoadingInspection(false);
    }
  }, [onInspectValidationError]);

  const checkReadiness = useCallback(
    async (evidence: EvidenceItem, templateId?: string): Promise<AiEvidenceReadiness | null> => {
      setCheckingReadinessId(evidence.id);
      setInspectError(null);
      try {
        const res = await evaluatorApi.checkEvidenceAiReadiness(evidence.id, templateId);
        return res;
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, 'تعذر فحص جاهزية الشاهد.');
        setInspectError(msg);
        onInspectValidationError?.(msg);
        return null;
      } finally {
        setCheckingReadinessId(null);
      }
    },
    [onInspectValidationError]
  );

  const inFlightVersionRef = useRef<number | null>(null);

  const requestInspect = useCallback(
    async (evidence: EvidenceItem, templateId?: string, indicatorId?: number, force = false) => {
      if (inFlightVersionRef.current !== null) {
        return null;
      }
      if (!isWordExtractableEvidence(evidence)) {
        setInspectError(DOCX_ONLY_AI_NOTICE);
        onInspectValidationError?.(DOCX_ONLY_AI_NOTICE);
        return null;
      }

      const resolvedTemplate = templateId || resolveEvidenceTemplateId(evidence) || undefined;
      inFlightVersionRef.current = evidence.id;
      setInspectingVersionId(evidence.id);
      setInspectError(null);
      try {
        const res = await evaluatorApi.inspectEvidenceAi(evidence.id, {
          templateId: resolvedTemplate,
          indicatorId,
          ...(force ? { force: true } : {}),
        });
        setSelectedInspection(res);
        onInspectSuccess?.(res);
        return res;
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, 'تعذر إتمام فحص الشاهد بالذكاء الاصطناعي.');
        setInspectError(msg);
        onInspectValidationError?.(msg);
        return null;
      } finally {
        inFlightVersionRef.current = null;
        setInspectingVersionId(null);
      }
    },
    [onInspectSuccess, onInspectValidationError]
  );

  return {
    mvpScope,
    selectedInspection,
    setSelectedInspection,
    inspectingVersionId,
    loadingVersionId,
    checkingReadinessId,
    isLoadingInspection,
    inspectError,
    setInspectError,
    loadInspection,
    checkReadiness,
    requestInspect,
  };
}
