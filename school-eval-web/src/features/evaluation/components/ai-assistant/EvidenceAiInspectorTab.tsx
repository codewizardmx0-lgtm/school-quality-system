import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  ShieldAlert,
  FileSearch,
  Eye,
  Cpu,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  FileText,
} from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import {
  DOCX_ONLY_AI_NOTICE,
  isWordExtractableEvidence,
  resolveEvidenceTemplateId,
  useEvidenceAiInspector,
} from '../../hooks/useEvidenceAiInspector';
import { AiInspectionResultView } from './AiInspectionResultView';
import type { AiTemplateScopeItem, EvidenceItem, EvaluatorScreen } from '../../api/evaluationTypes';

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
  onNavigate?: (screen: EvaluatorScreen, param?: number) => void;
  onToast?: (type: 'success' | 'error', msg: string) => void;
}

export const EvidenceAiInspectorTab: React.FC<EvidenceAiInspectorTabProps> = ({
  readOnly = false,
  onNavigate,
  onToast,
}) => {
  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [scopeFilter, setScopeFilter] = useState<'eligible' | 'all'>('eligible');
  const [manualTemplates, setManualTemplates] = useState<Record<number, string>>({});
  const [downloadingTpl, setDownloadingTpl] = useState<string | null>(null);

  const {
    mvpScope,
    selectedInspection,
    inspectingVersionId,
    inspectError,
    loadInspection,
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
              يدعم النظام <strong>5 قوالب Word (.docx)</strong> ومؤشراتها المحورية:{' '}
              <bdi dir="ltr">2-1-1</bdi> • <bdi dir="ltr">3-1-2</bdi> • <bdi dir="ltr">1-2-7</bdi> •{' '}
              <bdi dir="ltr">4-2-5</bdi> • <bdi dir="ltr">1-6</bdi>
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

      {/* 2. شريط الحوكمة والخصوصية الثابت BR-AI-01 / BR-AI-02 */}
      <div
        style={{
          backgroundColor: '#FFFBEB',
          border: '1px solid #FDE68A',
          borderRadius: '10px',
          padding: '11px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '12.5px',
          color: '#92400E',
        }}
      >
        <ShieldAlert size={18} color="#D97706" style={{ flexShrink: 0 }} />
        <span>
          <strong>ضابط الخصوصية والحوكمة (BR-AI-01 / BR-AI-02):</strong> الفحص الذكي متاح حالياً لقوالب Word (<code>.docx</code>) فقط؛ يتم تجريد اسم المدرسة والأسماء والهواتف والبريد تلقائياً قبل أي تحليل سحابي، ولا يغيّر الفحص أي درجة رسمية.
        </span>
      </div>

      {/* 3. بطاقة تحميل القوالب الخمسة المعتمدة بصيغة Word (.docx) */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          padding: '16px 20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '14.5px', fontWeight: 800, color: '#0F172A' }}>
              تحميل قوالب الشواهد المعتمدة بصيغة Word (.docx)
            </h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748B' }}>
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
                  border: '1px solid #E2E8F0',
                  borderRadius: '10px',
                  padding: '12px',
                  backgroundColor: '#F8FAFC',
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
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A', lineHeight: 1.45 }}>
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
                        <span style={{ fontSize: '10px', color: '#64748B', fontWeight: 600 }}>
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
                    backgroundColor: '#FFFFFF',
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
            backgroundColor: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: '10px',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: '#991B1B',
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
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setScopeFilter('eligible')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: scopeFilter === 'eligible' ? '1px solid var(--brand-primary)' : '1px solid #CBD5E1',
                backgroundColor: scopeFilter === 'eligible' ? 'var(--brand-soft)' : '#FFFFFF',
                color: scopeFilter === 'eligible' ? 'var(--brand-primary)' : '#475569',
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
                border: scopeFilter === 'all' ? '1px solid var(--brand-primary)' : '1px solid #CBD5E1',
                backgroundColor: scopeFilter === 'all' ? 'var(--brand-soft)' : '#FFFFFF',
                color: scopeFilter === 'all' ? 'var(--brand-primary)' : '#475569',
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
                border: '1px solid #CBD5E1',
                backgroundColor: '#F8FAFC',
                color: '#334155',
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
          <div style={{ padding: '24px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
            جاري تحميل قائمة الشواهد...
          </div>
        ) : displayedEvidences.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
            لا توجد شواهد مرفوعة حالياً؛ حمّل أحد قوالب Word (.docx) أعلاه وارفعه من مستودع الشواهد.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {displayedEvidences.slice(0, 20).map((ev) => {
              const insp = ev.latestAiInspection;
              const isBusy = inspectingVersionId === ev.id;
              const isAnyBusy = inspectingVersionId !== null;
              const isWord = isWordExtractableEvidence(ev);
              const detectedTemplate = resolveEvidenceTemplateId(ev);
              const activeTemplateId = manualTemplates[ev.id] || detectedTemplate || templatesList[0]?.templateId || 'STD-01-1';

              return (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border:
                      selectedInspection?.documentVersionId === ev.id
                        ? '1px solid var(--brand-primary)'
                        : '1px solid #E2E8F0',
                    backgroundColor:
                      selectedInspection?.documentVersionId === ev.id ? 'var(--brand-soft)' : '#F8FAFC',
                  }}
                >
                  <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>{ev.title}</span>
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
                            backgroundColor: '#FEF3C7',
                            color: '#92400E',
                            border: '1px solid #FDE68A',
                          }}
                        >
                          <FileText size={11} />
                          <span>متاح لقوالب .docx فقط</span>
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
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
                              ? '#DCFCE7'
                              : insp.complianceStatus === 'partial'
                                ? '#FEF3C7'
                                : '#FEE2E2',
                          color:
                            insp.complianceStatus === 'compliant'
                              ? '#166534'
                              : insp.complianceStatus === 'partial'
                                ? '#92400E'
                                : '#991B1B',
                        }}
                      >
                        <CheckCircle2 size={12} />
                        <span>مطابقة: {insp.complianceScore}%</span>
                      </span>
                    ) : (
                      <span style={{ fontSize: '11.5px', color: '#64748B' }}>لم يُفحص بعد</span>
                    )}

                    {insp && (
                      <button
                        type="button"
                        onClick={() => void loadInspection(ev.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '6px 11px',
                          borderRadius: '8px',
                          border: '1px solid #CBD5E1',
                          backgroundColor: '#FFFFFF',
                          color: '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Eye size={13} />
                        <span>عرض النتيجة</span>
                      </button>
                    )}

                    {!readOnly && isWord && (
                      <select
                        aria-label={`اختيار القالب للشاهد ${ev.title}`}
                        value={activeTemplateId}
                        onChange={(e) => setManualTemplates((prev) => ({ ...prev, [ev.id]: e.target.value }))}
                        style={{
                          padding: '5px 8px',
                          borderRadius: '8px',
                          border: '1px solid #CBD5E1',
                          backgroundColor: '#FFFFFF',
                          color: '#0F172A',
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
                        disabled={isAnyBusy}
                        onClick={() => void requestInspect(ev, activeTemplateId, undefined, Boolean(insp))}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '6px 13px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: isWord ? 'var(--brand-primary)' : '#94A3B8',
                          color: '#FFFFFF',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: isAnyBusy ? 'wait' : 'pointer',
                          opacity: isAnyBusy ? 0.7 : 1,
                        }}
                        title={!isWord ? DOCX_ONLY_AI_NOTICE : `فحص مقابل القالب ${activeTemplateId}`}
                      >
                        <Sparkles size={13} />
                        <span>
                          {isBusy
                            ? 'جاري الفحص...'
                            : !isWord
                              ? 'فحص .docx فقط'
                              : insp
                                ? 'إعادة فحص AI'
                                : `فحص AI (${activeTemplateId})`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. عرض النتيجة المفصلة */}
      {selectedInspection && <AiInspectionResultView inspection={selectedInspection} />}
    </div>
  );
};
