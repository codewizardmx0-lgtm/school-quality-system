import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  ShieldAlert,
  FileSearch,
  Eye,
  EyeOff,
  Cpu,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  FileText,
  ShieldCheck,
  Loader2,
  ArrowUpRight,
  ChevronDown,
} from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import { getScoreLevelColor } from '../../../../styles/designTokens';
import { EvidenceQuickPreviewModal } from '../evidences/EvidenceQuickPreviewModal';
import {
  DOCX_ONLY_AI_NOTICE,
  isWordExtractableEvidence,
  resolveEvidenceTemplateId,
  useEvidenceAiInspector,
} from '../../hooks/useEvidenceAiInspector';
import { AiInspectionResultView } from './AiInspectionResultView';
import type {
  AiEvidenceReadiness,
  AiTemplateScopeItem,
  EvidenceItem,
  EvaluatorScreen,
} from '../../api/evaluationTypes';

const DEFAULT_FIVE_TEMPLATES: AiTemplateScopeItem[] = [
  {
    templateId: 'STD-01-1',
    title: 'قالب الخطة العامة السنوية للمدرسة ومحضر المشاركة المجتمعية',
    standardCode: 'STD-01',
    indicatorCode: '2-1-1',
    indicatorName: 'ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية',
    requirements: [
      { requirementId: 0, title: 'نسخة الخطة', required: true },
      { requirementId: 0, title: 'تقارير تنفيذ الخطة', required: true },
    ],
    downloadFileName: 'STD-01-1_template.docx',
  },
  {
    templateId: 'STD-02-2',
    title: 'قالب تقرير تنفيذ ورشة تدريبية وتطوير مهني أثناء الخدمة',
    standardCode: 'STD-02',
    indicatorCode: '3-1-2',
    indicatorName: 'خطة تدريب المعلمين وفقاً للاحتياجات التدريبية',
    requirements: [
      { requirementId: 0, title: 'دراسة الاحتياجات التدريبية', required: true },
      { requirementId: 0, title: 'خطة التدريب', required: true },
    ],
    downloadFileName: 'STD-02-2_template.docx',
  },
  {
    templateId: 'STD-07-2',
    title: 'قالب تقرير المراقبة الدورية لأداء المدرسة وخطة التحسين والتطوير',
    standardCode: 'STD-07',
    indicatorCode: '1-2-7',
    indicatorName: 'مراقبة أداء المدرسة بصفة دورية',
    requirements: [
      { requirementId: 0, title: 'آلية المراقبة الدورية', required: true },
      { requirementId: 0, title: 'نتائج المراقبة الدورية', required: true },
      { requirementId: 0, title: 'تقارير الأداء الدورية', required: true },
      { requirementId: 0, title: 'خطة التحسين والتطوير', required: true },
    ],
    downloadFileName: 'STD-07-2_template.docx',
  },
  {
    templateId: 'STD-05-3',
    title: 'قالب خطة الدفاع المدني والأمن والسلامة المدرسية وإجراءات الإخلاء',
    standardCode: 'STD-05',
    indicatorCode: '4-2-5',
    indicatorName: 'خطة للطوارئ والإخلاء والتدريب عليها بالمدرسة',
    requirements: [
      { requirementId: 0, title: 'خطط الطوارئ والإخلاء', required: true },
      { requirementId: 0, title: 'خطة التدريب', required: true },
      { requirementId: 0, title: 'أدبيات التدريب', required: true },
    ],
    downloadFileName: 'STD-05-3_template.docx',
  },
  {
    templateId: 'STD-06-1',
    title: 'قالب محاضر مجالس الآباء والأمهات وسجل زيارات أولياء الأمور',
    standardCode: 'STD-06',
    indicatorCode: '1-6',
    indicatorName: 'تفعيل مجلس الآباء أو الأمهات بالمدرسة',
    requirements: [
      { requirementId: 0, title: 'سجل مجلس الآباء/الأمهات', required: true },
      { requirementId: 0, title: 'خطة مجلس الآباء/الأمهات', required: true },
      { requirementId: 0, title: 'محضر تشكيل مجلس الآباء أو الأمهات', required: true },
    ],
    downloadFileName: 'STD-06-1_template.docx',
  },
];

interface EvidenceAiInspectorTabProps {
  readOnly?: boolean;
  focusedVersionId?: number | null;
  onNavigate?: (screen: EvaluatorScreen, param?: number) => void;
  onToast?: (type: 'success' | 'error', msg: string) => void;
}

function getReadinessBadgeStyle(readiness?: AiEvidenceReadiness | null) {
  if (!readiness) return null;
  switch (readiness.status) {
    case 'ready_gemini':
      return {
        bg: 'var(--sem-success-bg)',
        text: 'var(--sem-success-text)',
        border: 'var(--sem-success-border)',
      };
    case 'empty_template':
    case 'ready_fallback':
    case 'needs_template':
      return {
        bg: 'var(--sem-warning-bg)',
        text: 'var(--sem-warning-text)',
        border: 'var(--sem-warning-border)',
      };
    case 'out_of_scope':
    case 'unsupported_format':
    case 'unreadable':
    default:
      return {
        bg: 'var(--sem-danger-bg)',
        text: 'var(--sem-danger-text)',
        border: 'var(--sem-danger-border)',
      };
  }
}

export const EvidenceAiInspectorTab: React.FC<EvidenceAiInspectorTabProps> = ({
  readOnly = false,
  focusedVersionId = null,
  onNavigate,
  onToast,
}) => {
  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [scopeFilter, setScopeFilter] = useState<'eligible' | 'all'>('eligible');
  const [manualTemplates, setManualTemplates] = useState<Record<number, string>>({});
  const [readinessOverrides, setReadinessOverrides] = useState<Record<number, AiEvidenceReadiness>>({});
  const [downloadingTpl, setDownloadingTpl] = useState<string | null>(null);
  const [openPopoverId, setOpenPopoverId] = useState<number | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<EvidenceItem | null>(null);
  const inlineResultRef = useRef<HTMLDivElement | null>(null);

  const {
    mvpScope,
    selectedInspection,
    setSelectedInspection,
    inspectingVersionId,
    loadingVersionId,
    checkingReadinessId,
    inspectError,
    loadInspection,
    checkReadiness,
    requestInspect,
  } = useEvidenceAiInspector(
    (res) => {
      setEvidences((prev) =>
        prev.map((ev) =>
          ev.id === res.documentVersionId
            ? {
                ...ev,
                latestAiInspection: {
                  inspectionId: res.inspectionId,
                  complianceStatus: res.complianceStatus,
                  complianceScore: res.complianceScore,
                  aiProvider: res.aiProvider,
                  templateId: res.templateId,
                  inspectedAt: res.inspectedAt,
                },
              }
            : ev
        )
      );
      onToast?.('success', `تم فحص الشاهد بنسبة تطابق ${res.complianceScore}% (${res.aiProviderLabel}).`);
      setTimeout(() => inlineResultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), 60);
    },
    (msg) => {
      onToast?.('error', msg);
    }
  );

  useEffect(() => {
    let active = true;
    setIsLoadingList(true);
    evaluatorApi
      .getEvidences()
      .then((res) => {
        if (active) setEvidences(res.evidences || []);
      })
      .catch(() => {
        // واجهة فارغة آمنة عند تعذر التحميل
      })
      .finally(() => {
        if (active) setIsLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const templatesList = useMemo(
    () => (mvpScope?.scope.templates && mvpScope.scope.templates.length > 0 ? mvpScope.scope.templates : DEFAULT_FIVE_TEMPLATES),
    [mvpScope]
  );

  const eligibleEvidences = useMemo(
    () =>
      evidences.filter(
        (ev) =>
          isWordExtractableEvidence(ev) ||
          ev.isAiPilotEligible ||
          Boolean(ev.latestAiInspection)
      ),
    [evidences]
  );

  const displayedEvidences = scopeFilter === 'eligible' && eligibleEvidences.length > 0 ? eligibleEvidences : evidences;

  const handleDownloadDocx = async (tpl: AiTemplateScopeItem) => {
    setDownloadingTpl(tpl.templateId);
    try {
      await evaluatorApi.downloadEvidenceTemplate(tpl.templateId, `${tpl.templateId}_template.docx`);
      onToast?.('success', `تم تحميل قالب Word (${tpl.templateId}.docx) بنجاح.`);
    } catch {
      onToast?.('error', `تعذر تحميل القالب ${tpl.templateId}.`);
    } finally {
      setDownloadingTpl(null);
    }
  };

  const handleToggleViewResult = async (versionId: number) => {
    if (selectedInspection?.documentVersionId === versionId) {
      setSelectedInspection(null);
      return;
    }
    const res = await loadInspection(versionId);
    if (res) {
      setTimeout(() => inlineResultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), 60);
    }
  };

  const handleCheckReadiness = async (ev: EvidenceItem, templateId?: string) => {
    const res = await checkReadiness(ev, templateId);
    if (res) {
      setReadinessOverrides((prev) => ({ ...prev, [ev.id]: res }));
      onToast?.(res.willCallGemini ? 'success' : 'error', `${res.label}: ${res.reason}`);
    }
  };

  useEffect(() => {
    if (focusedVersionId && evidences.length > 0) {
      const targetEv = evidences.find((e) => e.id === focusedVersionId);
      if (targetEv && !eligibleEvidences.some((e) => e.id === focusedVersionId)) {
        setScopeFilter('all');
      }
      if (targetEv?.latestAiInspection) {
        void loadInspection(focusedVersionId).then((res) => {
          if (res) {
            setTimeout(() => inlineResultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), 80);
          }
        });
      }
    }
  }, [focusedVersionId, evidences, eligibleEvidences, loadInspection]);

  const jumpToIndicator = (indicatorId: number) => {
    if (!onNavigate) return;
    setOpenPopoverId(null);
    if (!readOnly && typeof window !== 'undefined') {
      sessionStorage.setItem('navigated_from_ai_inspector_indicator_id', String(indicatorId));
    }
    onNavigate(readOnly ? 'standards-tree' : 'rubric-assessment', indicatorId);
  };

  const renderIndicatorJumpControl = (ev: EvidenceItem, activeTplId: string, compact = false) => {
    if (!onNavigate) return null;
    const links = ev.linkedIndicators || [];

    if (links.length === 1) {
      const single = links[0];
      return (
        <button
          type="button"
          onClick={() => jumpToIndicator(single.indicatorId)}
          title={`الانتقال إلى المؤشر ${single.indicatorCode} — ${single.indicatorTitle}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: compact ? '6px 10px' : '6px 11px',
            borderRadius: '8px',
            border: '1px solid var(--surface-border-strong)',
            backgroundColor: 'var(--surface-card)',
            color: 'var(--text-primary)',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <ArrowUpRight size={13} />
          <span>الانتقال للمؤشر (<bdi dir="ltr">{single.indicatorCode}</bdi>)</span>
        </button>
      );
    }

    if (links.length > 1) {
      const isOpen = openPopoverId === ev.id;
      return (
        <div style={{ position: 'relative', display: 'inline-block' }}>
          <button
            type="button"
            onClick={() => setOpenPopoverId(isOpen ? null : ev.id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: compact ? '6px 10px' : '6px 11px',
              borderRadius: '8px',
              border: isOpen ? '1px solid var(--brand-primary)' : '1px solid var(--surface-border-strong)',
              backgroundColor: isOpen ? 'var(--brand-soft)' : 'var(--surface-card)',
              color: isOpen ? 'var(--brand-text)' : 'var(--text-primary)',
              fontSize: '11.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <ArrowUpRight size={13} />
            <span>المؤشرات المرتبطة ({links.length})</span>
            <ChevronDown size={12} />
          </button>

          {isOpen && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                left: 0,
                zIndex: 60,
                minWidth: '290px',
                maxWidth: '360px',
                backgroundColor: 'var(--surface-card)',
                border: '1px solid var(--surface-border-strong)',
                borderRadius: '10px',
                boxShadow: '0 10px 28px rgba(0,0,0,0.16)',
                padding: '6px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-muted)', padding: '4px 8px' }}>
                اختر المؤشر للانتقال المباشر:
              </div>
              {links.map((li) => {
                const hasScore = li.score !== null && li.score !== undefined;
                const scTheme = hasScore ? getScoreLevelColor(li.score as number) : null;
                return (
                  <button
                    key={li.linkId || li.indicatorId}
                    type="button"
                    onClick={() => jumpToIndicator(li.indicatorId)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      width: '100%',
                      textAlign: 'right',
                      padding: '7px 8px',
                      borderRadius: '7px',
                      border: 'none',
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <span style={{ fontWeight: 800, fontFamily: 'monospace', color: 'var(--brand-primary)', marginLeft: '6px' }}>
                        <bdi dir="ltr">{li.indicatorCode}</bdi>
                      </span>
                      <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{li.indicatorTitle}</span>
                    </div>
                    <span
                      style={{
                        flexShrink: 0,
                        fontSize: '10.5px',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '999px',
                        backgroundColor: scTheme ? scTheme.bg : 'var(--surface-muted)',
                        color: scTheme ? scTheme.primary : 'var(--text-muted)',
                        border: `1px solid ${scTheme ? scTheme.border : 'var(--surface-border)'}`,
                      }}
                    >
                      {hasScore ? `${li.score}/3` : 'غير مرصود'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const matchedTplItem = templatesList.find((t) => t.templateId === activeTplId);
    const tplIndicatorId = matchedTplItem?.indicatorId ?? null;
    if (tplIndicatorId) {
      return (
        <button
          type="button"
          onClick={() => jumpToIndicator(tplIndicatorId)}
          title="الشاهد غير مربوط بعد؛ انتقال استرشادي لمؤشر القالب المقترح"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '6px 10px',
            borderRadius: '8px',
            border: '1px dashed var(--sem-warning-border)',
            backgroundColor: 'var(--sem-warning-bg)',
            color: 'var(--sem-warning-text)',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <ArrowUpRight size={12} />
          <span>غير مرتبط • مؤشر القالب (<bdi dir="ltr">{matchedTplItem?.indicatorCode}</bdi>)</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        disabled
        title="هذا الشاهد غير مرتبط بأي مؤشر بعد؛ اربطه أولاً من مستودع الشواهد"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '6px 10px',
          borderRadius: '8px',
          border: '1px solid var(--surface-border)',
          backgroundColor: 'var(--surface-muted)',
          color: 'var(--text-muted)',
          fontSize: '11px',
          fontWeight: 600,
          cursor: 'not-allowed',
        }}
      >
        <ArrowUpRight size={12} />
        <span>غير مرتبط بمؤشر</span>
      </button>
    );
  };

  const selectedIsRenderedInline = Boolean(
    selectedInspection && displayedEvidences.some((ev) => ev.id === selectedInspection.documentVersionId)
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* 1. بطاقة النطاق المعتمد وحالة المزود */}
      <div
        style={{
          background: 'var(--brand-gradient)',
          borderRadius: '14px',
          padding: '20px 24px',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FileSearch size={24} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>
              {mvpScope?.scope.phaseLabel ?? 'الفحص الاستشاري لقوالب Word المعتمدة (.docx)'}
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', opacity: 0.92 }}>
              يرتبط كل قالب بمؤشره المعتمد تلقائياً:{' '}
              <bdi dir="ltr">2-1-1</bdi> • <bdi dir="ltr">3-1-2</bdi> • <bdi dir="ltr">1-2-7</bdi> •{' '}
              <bdi dir="ltr">4-2-5</bdi> • <bdi dir="ltr">1-6</bdi> — ولا يظهر اختيار القالب يدوياً إلا للملفات غير المربوطة بمؤشر.
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: 'rgba(255,255,255,0.16)',
            padding: '7px 14px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 700,
          }}
        >
          {mvpScope?.provider.hasLiveKey ? <Sparkles size={14} /> : <Cpu size={14} />}
          <span>
            المزود:{' '}
            {mvpScope?.provider.hasLiveKey
              ? `Gemini (${mvpScope.provider.activeModel})`
              : 'الوضع المحلي الاحتياطي (Fallback)'}
          </span>
        </div>
      </div>

      {/* 2. شريط الحوكمة والخصوصية الثابت + دليل حالات Gemini مقابل الحارس المحلي */}
      <div
        style={{
          backgroundColor: 'var(--sem-warning-bg)',
          border: '1px solid var(--sem-warning-border)',
          borderRadius: '10px',
          padding: '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          fontSize: '12.5px',
          color: 'var(--sem-warning-text)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ShieldAlert size={18} style={{ flexShrink: 0 }} />
          <span>
            <strong>ضابط الخصوصية والحوكمة (BR-AI-01 / BR-AI-02):</strong> الفحص الذكي متاح حالياً لقوالب Word (<code>.docx</code>) فقط؛ يتم تجريد اسم المدرسة والأسماء والهواتف والبريد تلقائياً قبل أي تحليل سحابي، ولا يغيّر الفحص أي درجة رسمية.
          </span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '8px',
            paddingTop: '8px',
            borderTop: '1px solid var(--sem-warning-border)',
            fontSize: '11.5px',
          }}
        >
          <div style={{ backgroundColor: 'var(--surface-card)', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--sem-success-border)', color: 'var(--sem-success-text)' }}>
            <strong>🟢 يعمل عبر Gemini:</strong> ملف <code>.docx</code> مطابق للقالب ومحتواه الفعلي المعبأ <strong>≥ 35 حرفاً</strong> بعد تجريد الإرشادات.
          </div>
          <div style={{ backgroundColor: 'var(--surface-card)', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--sem-warning-border)', color: 'var(--sem-warning-text)' }}>
            <strong>🟠 حارس القالب الفارغ (محلي):</strong> قالب <code>.docx</code> فارغ أو يحتوي على الإرشادات و<code>[مثال]</code> فقط (<strong>&lt; 35 حرفاً</strong>) ← لا يُرسل لـ Gemini.
          </div>
          <div style={{ backgroundColor: 'var(--surface-card)', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--sem-danger-border)', color: 'var(--sem-danger-text)' }}>
            <strong>🔴 خارج النطاق / غير مدعوم:</strong> ملفات <code>PDF</code>/الصور أو مؤشرات خارج الـ 5 قوالب (تحقق عبر زر <strong>«فحص الجاهزية»</strong> قبل التشغيل).
          </div>
        </div>
      </div>

      {/* 3. بطاقة تحميل القوالب الخمسة المعتمدة بصيغة Word (.docx) */}
      <div
        style={{
          backgroundColor: 'var(--surface-card)',
          borderRadius: '12px',
          border: '1px solid var(--surface-border)',
          padding: '16px 20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '14.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
              تحميل قوالب الشواهد المعتمدة بصيغة Word (.docx)
            </h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
              حمّل القالب المناسب، عبّئ بياناته في برنامج Word، ثم ارفعه واربطه بمؤشره لفحصه بالذكاء الاصطناعي.
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '10px',
          }}
        >
          {templatesList.map((tpl) => {
            const isBusy = downloadingTpl === tpl.templateId;
            return (
              <div
                key={tpl.templateId}
                style={{
                  border: '1px solid var(--surface-border)',
                  borderRadius: '10px',
                  padding: '12px',
                  backgroundColor: 'var(--surface-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '10px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '4px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, fontFamily: 'monospace', color: 'var(--sem-info-text)', backgroundColor: 'var(--sem-info-bg)', border: '1px solid var(--sem-info-border)', padding: '2px 7px', borderRadius: '6px' }}>
                      {tpl.templateId} ({tpl.standardCode})
                    </span>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--sem-success-text)', backgroundColor: 'var(--sem-success-bg)', border: '1px solid var(--sem-success-border)', padding: '2px 7px', borderRadius: '6px' }}>
                      مؤشر <bdi dir="ltr">{tpl.indicatorCode}</bdi>
                    </span>
                  </div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.45 }}>
                    {tpl.title}
                  </div>
                  {tpl.requirements && tpl.requirements.length > 0 && (
                    <div style={{ marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {tpl.requirements.slice(0, 3).map((req, rIdx) => (
                        <span
                          key={`${tpl.templateId}-req-${rIdx}`}
                          style={{
                            fontSize: '10px',
                            fontWeight: 600,
                            color: 'var(--text-secondary)',
                            backgroundColor: 'var(--surface-muted)',
                            border: '1px solid var(--surface-border)',
                            padding: '1px 6px',
                            borderRadius: '4px',
                          }}
                        >
                          {req.title}
                        </span>
                      ))}
                      {tpl.requirements.length > 3 && (
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>
                          +{tpl.requirements.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDownloadDocx(tpl)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    width: '100%',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--brand-border)',
                    backgroundColor: 'var(--surface-card)',
                    color: 'var(--brand-primary)',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: isBusy ? 'wait' : 'pointer',
                  }}
                >
                  <Download size={13} />
                  <span>{isBusy ? 'جاري التحميل...' : `تحميل ${tpl.templateId}.docx`}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {inspectError && (
        <div
          style={{
            backgroundColor: 'var(--sem-danger-bg)',
            border: '1px solid var(--sem-danger-border)',
            borderRadius: '10px',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: 'var(--sem-danger-text)',
            fontSize: '12.5px',
            fontWeight: 700,
          }}
        >
          <AlertCircle size={16} />
          <span>{inspectError}</span>
        </div>
      )}

      {/* 4. شريط التبديل وقائمة الشواهد */}
      <div
        style={{
          backgroundColor: 'var(--surface-card)',
          borderRadius: '12px',
          border: '1px solid var(--surface-border)',
          padding: '16px 20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setScopeFilter('eligible')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: scopeFilter === 'eligible' ? '1px solid var(--brand-primary)' : '1px solid var(--surface-border-strong)',
                backgroundColor: scopeFilter === 'eligible' ? 'var(--brand-soft)' : 'var(--surface-card)',
                color: scopeFilter === 'eligible' ? 'var(--brand-text)' : 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              الشواهد المؤهلة للـ 5 قوالب ({eligibleEvidences.length})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: scopeFilter === 'all' ? '1px solid var(--brand-primary)' : '1px solid var(--surface-border-strong)',
                backgroundColor: scopeFilter === 'all' ? 'var(--brand-soft)' : 'var(--surface-card)',
                color: scopeFilter === 'all' ? 'var(--brand-text)' : 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              كافة شواهد المستودع ({evidences.length})
            </button>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('evidences')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--surface-border-strong)',
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <ExternalLink size={13} />
              <span>رفع أو إدارة الشواهد في المستودع</span>
            </button>
          )}
        </div>

        {isLoadingList ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
            جاري تحميل قائمة الشواهد...
          </div>
        ) : displayedEvidences.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
            لا توجد شواهد مرفوعة حالياً؛ حمّل أحد قوالب Word (.docx) أعلاه وارفعه من مستودع الشواهد.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {displayedEvidences.slice(0, 50).map((ev) => {
              const insp = ev.latestAiInspection;
              const isBusy = inspectingVersionId === ev.id;
              const isLoadingView = loadingVersionId === ev.id;
              const isCheckingReadiness = checkingReadinessId === ev.id;
              const isAnyBusy = inspectingVersionId !== null;
              const isWord = isWordExtractableEvidence(ev);
              const detectedTemplate = resolveEvidenceTemplateId(ev);
              const activeTemplateId = manualTemplates[ev.id] || detectedTemplate || templatesList[0]?.templateId || 'STD-01-1';
              const readiness = readinessOverrides[ev.id] ?? ev.aiReadiness;
              const readinessStyle = getReadinessBadgeStyle(readiness);
              const isInlineExpanded = selectedInspection?.documentVersionId === ev.id;
              const isUnlinkedWord = isWord && !detectedTemplate && readiness?.status !== 'out_of_scope';
              const isOutOfScope = readiness?.status === 'out_of_scope';

              return (
                <div
                  key={ev.id}
                  style={{
                    borderRadius: '10px',
                    border: isInlineExpanded ? '1.5px solid var(--brand-primary)' : '1px solid var(--surface-border)',
                    backgroundColor: isInlineExpanded ? 'var(--brand-soft)' : 'var(--surface-subtle)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '10px',
                      padding: '12px 14px',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: '1 1 280px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>{ev.title}</span>

                        {detectedTemplate && (
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 800,
                              fontFamily: 'monospace',
                              padding: '2px 7px',
                              borderRadius: '6px',
                              backgroundColor: 'var(--sem-info-bg)',
                              color: 'var(--sem-info-text)',
                              border: '1px solid var(--sem-info-border)',
                            }}
                            title="مربوط تلقائياً بالقالب المعتمد"
                          >
                            مطابق تلقائياً: {detectedTemplate}
                          </span>
                        )}

                        {readiness && readinessStyle && (
                          <span
                            title={readiness.reason}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '999px',
                              backgroundColor: readinessStyle.bg,
                              color: readinessStyle.text,
                              border: `1px solid ${readinessStyle.border}`,
                            }}
                          >
                            <ShieldCheck size={11} />
                            <span>
                              {readiness.label}
                              {isWord && typeof readiness.meaningfulCharCount === 'number'
                                ? ` (${readiness.meaningfulCharCount} حرفاً)`
                                : ''}
                            </span>
                          </span>
                        )}

                        {!isWord && (
                          <span
                            title={DOCX_ONLY_AI_NOTICE}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: '999px',
                              backgroundColor: 'var(--sem-warning-bg)',
                              color: 'var(--sem-warning-text)',
                              border: '1px solid var(--sem-warning-border)',
                            }}
                          >
                            <FileText size={11} />
                            <span>متاح لقوالب .docx فقط</span>
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                        {ev.fileName} • المعيار: {ev.standardCode} • المؤشر: <bdi dir="ltr">{ev.indicatorCode}</bdi>
                        {ev.coveredRequirementLabels && ev.coveredRequirementLabels.length > 0 && (
                          <> • المتطلب: {ev.coveredRequirementLabels.join('، ')}</>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {insp ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            backgroundColor:
                              insp.complianceStatus === 'compliant'
                                ? 'var(--sem-success-bg)'
                                : insp.complianceStatus === 'partial'
                                  ? 'var(--sem-warning-bg)'
                                  : 'var(--sem-danger-bg)',
                            color:
                              insp.complianceStatus === 'compliant'
                                ? 'var(--sem-success-text)'
                                : insp.complianceStatus === 'partial'
                                  ? 'var(--sem-warning-text)'
                                  : 'var(--sem-danger-text)',
                            border: `1px solid ${
                              insp.complianceStatus === 'compliant'
                                ? 'var(--sem-success-border)'
                                : insp.complianceStatus === 'partial'
                                  ? 'var(--sem-warning-border)'
                                  : 'var(--sem-danger-border)'
                            }`,
                          }}
                        >
                          <CheckCircle2 size={12} />
                          <span>مطابقة: {insp.complianceScore}%</span>
                        </span>
                      ) : (
                        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>لم يُفحص بعد</span>
                      )}

                      {isWord && (
                        <button
                          type="button"
                          disabled={isCheckingReadiness}
                          onClick={() => void handleCheckReadiness(ev, detectedTemplate || manualTemplates[ev.id])}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '6px 9px',
                            borderRadius: '8px',
                            border: '1px solid var(--surface-border)',
                            backgroundColor: 'transparent',
                            color: 'var(--text-muted)',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            cursor: isCheckingReadiness ? 'wait' : 'pointer',
                          }}
                          title="تحقق استباقي من الجاهزية وهل سيعمل Gemini لهذا الملف دون استهلاك الحصة"
                        >
                          {isCheckingReadiness ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
                          <span>{isCheckingReadiness ? 'جاري التحقق...' : 'الجاهزية'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setPreviewEvidence(ev)}
                        title="عرض ومعاينة محتوى الشاهد مباشرة"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '6px 10px',
                          borderRadius: '8px',
                          border: '1px solid var(--surface-border-strong)',
                          backgroundColor: 'var(--surface-card)',
                          color: 'var(--text-secondary)',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <FileText size={12} />
                        <span>عرض الشاهد</span>
                      </button>

                      {renderIndicatorJumpControl(ev, activeTemplateId)}

                      {insp && (
                        <button
                          type="button"
                          disabled={isLoadingView}
                          onClick={() => void handleToggleViewResult(ev.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '6px 11px',
                            borderRadius: '8px',
                            border: isInlineExpanded ? '1px solid var(--brand-primary)' : '1px solid var(--surface-border-strong)',
                            backgroundColor: isInlineExpanded ? 'var(--brand-primary)' : 'var(--surface-card)',
                            color: isInlineExpanded ? '#FFFFFF' : 'var(--text-primary)',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: isLoadingView ? 'wait' : 'pointer',
                          }}
                        >
                          {isLoadingView ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : isInlineExpanded ? (
                            <EyeOff size={13} />
                          ) : (
                            <Eye size={13} />
                          )}
                          <span>
                            {isLoadingView ? 'جاري العرض...' : isInlineExpanded ? 'إخفاء النتيجة' : 'عرض النتيجة'}
                          </span>
                        </button>
                      )}

                      {!readOnly && isUnlinkedWord && (
                        <select
                          aria-label={`اختيار القالب للشاهد ${ev.title}`}
                          value={activeTemplateId}
                          onChange={(e) => setManualTemplates((prev) => ({ ...prev, [ev.id]: e.target.value }))}
                          style={{
                            padding: '5px 8px',
                            borderRadius: '8px',
                            border: '1px solid var(--surface-border-strong)',
                            backgroundColor: 'var(--surface-card)',
                            color: 'var(--text-primary)',
                            fontSize: '11.5px',
                            fontWeight: 700,
                          }}
                        >
                          {templatesList.map((t) => (
                            <option key={t.templateId} value={t.templateId}>
                              {t.templateId} (مؤشر {t.indicatorCode})
                            </option>
                          ))}
                        </select>
                      )}

                      {!readOnly && (
                        <button
                          type="button"
                          disabled={isAnyBusy || isOutOfScope}
                          onClick={() => void requestInspect(ev, activeTemplateId, undefined, Boolean(insp))}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '6px 13px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: isWord && !isOutOfScope ? 'var(--brand-primary)' : '#94A3B8',
                            color: '#FFFFFF',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: isAnyBusy ? 'wait' : isOutOfScope ? 'not-allowed' : 'pointer',
                            opacity: isAnyBusy || isOutOfScope ? 0.7 : 1,
                          }}
                          title={
                            !isWord
                              ? DOCX_ONLY_AI_NOTICE
                              : isOutOfScope
                                ? 'هذا المؤشر خارج القوالب الخمسة المعتمدة حالياً'
                                : `فحص مقابل القالب ${activeTemplateId}`
                          }
                        >
                          <Sparkles size={13} />
                          <span>
                            {isBusy
                              ? 'جاري الفحص...'
                              : !isWord
                                ? 'فحص .docx فقط'
                                : isOutOfScope
                                  ? 'خارج النطاق الـ 5'
                                  : insp
                                    ? 'إعادة فحص AI'
                                    : `فحص AI (${activeTemplateId})`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* عرض النتيجة المفصلة مباشرةً تحت الشاهد المحدد لضمان الوضوح الفوري */}
                  {isInlineExpanded && selectedInspection && (
                    <div
                      ref={inlineResultRef}
                      style={{
                        padding: '0 14px 14px 14px',
                        borderTop: '1px solid var(--brand-border)',
                        paddingTop: '12px',
                        backgroundColor: 'var(--surface-page)',
                      }}
                    >
                      <AiInspectionResultView
                        inspection={selectedInspection}
                        onPreviewEvidence={() => setPreviewEvidence(ev)}
                        extraActions={renderIndicatorJumpControl(ev, activeTemplateId, true)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* عرض احتياطي في حال تم تحديد نتيجة خارج القائمة المعروضة */}
      {selectedInspection && !selectedIsRenderedInline && (
        <div ref={inlineResultRef}>
          <AiInspectionResultView inspection={selectedInspection} />
        </div>
      )}

      <EvidenceQuickPreviewModal
        isOpen={previewEvidence !== null}
        versionId={previewEvidence?.id ?? null}
        title={previewEvidence?.title}
        fileName={previewEvidence?.fileName}
        mimeType={previewEvidence?.mimeType}
        onClose={() => setPreviewEvidence(null)}
      />
    </div>
  );
};
