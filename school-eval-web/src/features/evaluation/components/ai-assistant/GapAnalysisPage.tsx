import React, { useState } from 'react';
import { useAiAnalysis } from '../../hooks/useAiAnalysis';
import { AiRecommendationCard } from './AiRecommendationCard';
import { AdoptSuggestionModal } from './AdoptSuggestionModal';
import { EditInitiativeModal } from './EditInitiativeModal';
import { FormulaSuggestionsSection } from './FormulaSuggestionsSection';
import { AiDiscrepancyReviewTab } from './AiDiscrepancyReviewTab';
import { EvidenceAiInspectorTab } from './EvidenceAiInspectorTab';
import {
  extractIndicatorCodesFromText,
  parseGapSummaryDetails,
  parseStrengthSummaryDetails,
  splitDescriptionAndImpactMetric,
} from '../../utils/aiRecommendationUtils';
import { useToast } from '../../../admin/components/common/useToast';
import { ToastNotification } from '../../../admin/components/common/ToastNotification';
import { PageHeader } from '../../../../components/ui/PageHeader';
import { UnifiedTabs } from '../../../../components/ui/UnifiedTabs';
import { EvaluationWorkflowStepper } from '../common/EvaluationWorkflowStepper';
import type { AiInitiative, EvaluatorScreen } from '../../api/evaluationTypes';
import {
  Sparkles,
  FileSearch,
  TrendingUp,
  AlertTriangle,
  Target,
  CheckCircle2,
  ArrowLeft,
  ArrowDown,
  RefreshCw,
  Lightbulb,
  ShieldAlert,
  Table,
  LayoutGrid,
  Cpu,
  Edit3,
  Info,
} from 'lucide-react';

interface GapAnalysisPageProps {
  onNavigate: (screen: EvaluatorScreen, param?: number) => void;
  readOnly?: boolean;
}

type GapAnalysisTabId = 'inspector' | 'audit' | 'ai' | 'suggestions';

const TAB_GUIDE_MAP: Record<
  GapAnalysisTabId,
  { badge: string; title: string; description: string }
> = {
  inspector: {
    badge: 'المرحلة 1 • ذكاء اصطناعي',
    title: 'فحص الشواهد الذكي (.docx)',
    description:
      'ابدأ هنا لفحص ملفات Word الخمسة المعتمدة ومطابقة محتواها مع المتطلبات وحماية الخصوصية (PiiSanitizer) دون تعديل الدرجات.',
  },
  audit: {
    badge: 'فحص منطقي حتمي • 6 قواعد',
    title: 'تدقيق التناقضات المنطقية',
    description:
      'يُظهر فجوات التناسق تلقائياً (مثل درجة مرتفعة بلا شاهد أو متعارضة مع فحص AI في case_6) لتصحيحها قبل الإقرار.',
  },
  ai: {
    badge: 'المرحلة 2 • استشارة Gemini',
    title: 'المستشار التربوي والمبادرات (Gemini)',
    description:
      'يحلّل التقديرات ومبررات المقيّم وفحوصات الشواهد لاستخلاص نقاط القوة والفجوات وتوليد مبادرات تحسين قابلة للتعديل والتبني.',
  },
  suggestions: {
    badge: 'سجل رقمي شامل • FR-SCH-16 (بدون AI)',
    title: 'السجل الرياضي الشامل للمؤشرات دون المستوى المستهدف',
    description:
      'أداة تخطيط كمية مستقلة تعرض كافة المؤشرات التي لم تبلغ الدرجة المستهدفة (بما فيها الدرجة 2) لتعديل المستهدف الجماعي (1/2/3) أو التبني/الاستبعاد السريع بنداً ببند — بعكس المستشار التربوي (Gemini) الذي يصوغ مبادرات استراتيجية مدمجة بمؤشر أثر لأهم الفجوات (0–1).',
  },
};

export const GapAnalysisPage: React.FC<GapAnalysisPageProps> = ({
  onNavigate,
  readOnly = false,
}) => {
  const {
    analysisData,
    recommendations,
    isAnalyzing,
    analysisError,
    selectedInitiativeForTransfer,
    setSelectedInitiativeForTransfer,
    transferSuccessNotice,
    runAiAnalysis,
    updateRecommendationStatus,
    transferInitiativeToPlan,
  } = useAiAnalysis();

  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [editingInitiative, setEditingInitiative] = useState<AiInitiative | null>(null);
  const [isBatchTransferring, setIsBatchTransferring] = useState(false);
  const [updatingRecId, setUpdatingRecId] = useState<number | null>(null);
  const [focusedStage1VersionId, setFocusedStage1VersionId] = useState<number | null>(null);
  const [activeView, setActiveView] = useState<GapAnalysisTabId>('inspector');
  const [aiViewMode, setAiViewMode] = useState<'table' | 'cards'>('table');
  const { toasts, addToast, dismissToast } = useToast();

  const activeAiProvider = analysisData?.aiProvider || recommendations?.aiProvider || null;
  const isLiveGeminiProvider = activeAiProvider !== null && activeAiProvider !== 'deterministic-fallback';
  const stage1Summary = analysisData?.stage1Summary || recommendations?.stage1Summary || null;
  const pendingTransferCount = (recommendations?.initiatives || []).filter(
    (init) => init.status !== 'Ignored' && init.status !== 'Accepted'
  ).length;
  const activeGuide = TAB_GUIDE_MAP[activeView];

  const handleOpenTransfer = (initiative: AiInitiative) => {
    if (readOnly) return;
    setSelectedInitiativeForTransfer(initiative);
    setIsTransferModalOpen(true);
  };

  const handleBatchTransferAll = async () => {
    if (readOnly || isBatchTransferring || isAnalyzing || !recommendations?.initiatives) return;
    const pendingInitiatives = recommendations.initiatives.filter((init) => init.status !== 'Ignored');
    if (pendingInitiatives.length === 0) return;
    setIsBatchTransferring(true);
    try {
      for (const init of pendingInitiatives) {
        await transferInitiativeToPlan(
          init,
          'فريق التحسين والجودة',
          '2026-12-31',
          'تم تضمين المبادرة دفعة واحدة من مستكشف التحليل الذكي.'
        );
      }
    } finally {
      setIsBatchTransferring(false);
    }
  };

  const scrollToInitiatives = () => {
    const el = document.getElementById('ai-initiatives-section');
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div style={{ padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <EvaluationWorkflowStepper currentStage="gap-analysis" onNavigate={onNavigate} />
      <PageHeader
        title="تحليل الفجوات ومقترحات التحسين"
        subtitle="مسار الذكاء الاصطناعي والتدقيق (1 ← 2 ← 3) إلى جانب السجل الكمي الشامل للمؤشرات دون المستوى المستهدف (FR-SCH-16)."
      />

      {/* Ordered 3-Step AI/Audit Flow + Unnumbered FR-SCH-16 Catalog */}
      <UnifiedTabs
        activeId={activeView}
        onChange={setActiveView}
        items={[
          {
            id: 'inspector',
            label: '1. فحص الشواهد الذكي (.docx)',
            icon: <FileSearch size={16} />,
          },
          {
            id: 'audit',
            label: '2. تدقيق التناقضات المنطقية',
            icon: <ShieldAlert size={16} />,
          },
          {
            id: 'ai',
            label: '3. المستشار التربوي والمبادرات (Gemini)',
            icon: <Sparkles size={16} />,
          },
          {
            id: 'suggestions',
            label: 'السجل الكمي للفجوات (FR-SCH-16 — بدون AI)',
            icon: <Lightbulb size={16} />,
          },
        ]}
      />

      {/* Compact Tab Guide Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '10px 16px',
          borderRadius: '10px',
          backgroundColor: 'var(--surface-subtle)',
          border: '1px solid var(--surface-border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '3px 10px',
              borderRadius: '999px',
              fontSize: '11.5px',
              fontWeight: 800,
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-text)',
              border: '1px solid var(--brand-border)',
            }}
          >
            <Info size={13} />
            <span>{activeGuide.badge}</span>
          </span>
          <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <strong style={{ color: 'var(--text-primary)', marginLeft: '6px' }}>{activeGuide.title}:</strong>
            {activeGuide.description}
          </span>
        </div>
      </div>

      {activeView === 'inspector' ? (
        <EvidenceAiInspectorTab
          readOnly={readOnly}
          focusedVersionId={focusedStage1VersionId}
          onNavigate={onNavigate}
          onToast={(type, msg) => addToast(type, msg)}
        />
      ) : activeView === 'audit' ? (
        <AiDiscrepancyReviewTab
          readOnly={readOnly}
          onNavigateToIndicator={(_stdId, indicatorId) => onNavigate('rubric-assessment', indicatorId)}
          onToast={(type, msg) => addToast(type, msg)}
        />
      ) : activeView === 'suggestions' ? (
        <FormulaSuggestionsSection
          readOnly={readOnly}
          onNavigateToPlans={() => onNavigate('improvement-plan')}
          onToast={(type, msg) => addToast(type, msg)}
        />
      ) : (
        <>
          {/* 1. Header with AI Trigger */}
          <div
            style={{
              background: 'var(--brand-gradient)',
              borderRadius: '16px',
              padding: '24px 30px',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '16px',
              boxShadow: '0 8px 24px rgba(4, 120, 87, 0.25)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '14px',
                  backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backdropFilter: 'blur(8px)',
                }}
              >
                <Sparkles size={28} color="var(--brand-border)" />
              </div>
              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 800, margin: 0 }}>
                  المستشار التربوي وتحليل الفجوات المعيارية (AI Gap Analysis)
                </h2>
                <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.9)', margin: '4px 0 0 0' }}>
                  تحليل نتائج التقييم ومبررات المقيّم وفحوصات الشواهد واقتراح مبادرات بمؤشرات أثر قابلة للقياس (BR-AI-01 / BR-AI-02)
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      padding: '3px 10px',
                      borderRadius: '999px',
                      backgroundColor: isLiveGeminiProvider ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.28)',
                      color: '#FFFFFF',
                      border: '1px solid rgba(255,255,255,0.28)',
                    }}
                  >
                    {isLiveGeminiProvider ? <Sparkles size={12} /> : <Cpu size={12} />}
                    <span>
                      المزود:{' '}
                      {activeAiProvider === null
                        ? 'لم يُشغّل التحليل بعد'
                        : isLiveGeminiProvider
                          ? `Gemini (${activeAiProvider})`
                          : 'الوضع المحلي الاحتياطي'}
                    </span>
                  </span>
                  {analysisData?.cached && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(16,185,129,0.24)',
                        color: '#ECFDF5',
                        border: '1px solid rgba(167,243,208,0.45)',
                      }}
                    >
                      نتيجة محفوظة (Cached)
                    </span>
                  )}
                  {typeof analysisData?.latencyMs === 'number' && analysisData.latencyMs >= 0 && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        fontFamily: 'monospace',
                        padding: '3px 8px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(255,255,255,0.16)',
                        color: '#FFFFFF',
                      }}
                    >
                      {analysisData.latencyMs} ms
                    </span>
                  )}
                </div>
              </div>
            </div>

            {!readOnly && (
              <button
                type="button"
                onClick={() => void runAiAnalysis(true)}
                disabled={isAnalyzing}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '11px 22px',
                  borderRadius: '10px',
                  backgroundColor: '#FFFFFF',
                  color: '#0F172A',
                  fontWeight: 800,
                  fontSize: '13.5px',
                  border: 'none',
                  cursor: isAnalyzing ? 'not-allowed' : 'pointer',
                  opacity: isAnalyzing ? 0.75 : 1,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                }}
              >
                <RefreshCw size={16} className={isAnalyzing ? 'animate-spin' : ''} />
                <span>{isAnalyzing ? 'جاري التحليل واستخراج الفجوات...' : 'إعادة تشغيل التحليل الذكي'}</span>
              </button>
            )}
          </div>

          {/* Analysis Error Banner */}
          {analysisError && (
            <div
              style={{
                padding: '12px 18px',
                borderRadius: '10px',
                backgroundColor: 'var(--sem-danger-bg)',
                border: '1px solid var(--sem-danger-border)',
                color: 'var(--sem-danger-text)',
                fontSize: '13px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <AlertTriangle size={18} />
              <span>{analysisError}</span>
            </div>
          )}

          {/* Executive AI Summary Banner */}
          {(analysisData?.summary || recommendations?.summary) && (
            <div
              style={{
                padding: '14px 18px',
                borderRadius: '12px',
                backgroundColor: 'var(--surface-card)',
                border: '1px solid var(--surface-border)',
                color: 'var(--text-body)',
                fontSize: '13px',
                lineHeight: 1.65,
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <strong style={{ color: 'var(--text-primary)', marginLeft: '6px' }}>ملخص التحليل التربوي:</strong>
              <span>{analysisData?.summary || recommendations?.summary}</span>
            </div>
          )}

          {/* Stage 1 Evidence Inputs Summary Card */}
          {stage1Summary && (
            <div
              style={{
                padding: '14px 18px',
                borderRadius: '12px',
                backgroundColor: 'var(--surface-card)',
                border: '1px solid var(--surface-border)',
                boxShadow: 'var(--shadow-card)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <FileSearch size={16} color="var(--brand-primary)" />
                  <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                    مدخلات المرحلة الأولى المغذّية للاستشارة (Stage 1)
                  </strong>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    تدمج الاستشارة درجات (0–1) ومبررات المقيّم وواصفات المستوى 3 مع نتائج فحوصات الشواهد:
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', backgroundColor: 'var(--surface-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--surface-border)' }}>
                    مفحوصة: {stage1Summary.inspectedCount}
                  </span>
                  <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', backgroundColor: 'var(--sem-success-bg)', color: 'var(--sem-success-text)', border: '1px solid var(--sem-success-border)' }}>
                    مطابقة: {stage1Summary.compliantCount}
                  </span>
                  <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', backgroundColor: 'var(--sem-warning-bg)', color: 'var(--sem-warning-text)', border: '1px solid var(--sem-warning-border)' }}>
                    جزئية/ناقصة: {stage1Summary.partialCount + stage1Summary.nonCompliantCount}
                  </span>
                  {stage1Summary.discrepanciesCount > 0 && (
                    <span style={{ fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', backgroundColor: 'var(--sem-danger-bg)', color: 'var(--sem-danger-text)', border: '1px solid var(--sem-danger-border)' }}>
                      تعارض (case_6): {stage1Summary.discrepanciesCount}
                    </span>
                  )}
                </div>
              </div>

              {stage1Summary.items.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  لم تُفحص أي شواهد `.docx` بعد؛ يمكنك تشغيل فحص المرحلة 1 أو الاعتماد مباشرة على الدرجات والمبررات.
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {stage1Summary.items.map((item) => {
                    const isGood = item.complianceStatus === 'compliant';
                    const isBad = item.complianceStatus === 'non_compliant' || item.hasDiscrepancy;
                    return (
                      <button
                        key={item.inspectionId}
                        type="button"
                        onClick={() => {
                          setFocusedStage1VersionId(item.documentVersionId);
                          setActiveView('inspector');
                        }}
                        title={`عرض نتيجة فحص الشاهد: ${item.documentTitle}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '5px 10px',
                          borderRadius: '8px',
                          backgroundColor: isGood ? 'var(--sem-success-bg)' : isBad ? 'var(--sem-danger-bg)' : 'var(--sem-warning-bg)',
                          color: isGood ? 'var(--sem-success-text)' : isBad ? 'var(--sem-danger-text)' : 'var(--sem-warning-text)',
                          border: `1px solid ${isGood ? 'var(--sem-success-border)' : isBad ? 'var(--sem-danger-border)' : 'var(--sem-warning-border)'}`,
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <bdi dir="ltr">{item.indicatorCode || item.templateId || 'DOCX'}</bdi>
                        <span>• {item.complianceScore}%</span>
                        {item.hasDiscrepancy && <span>⚠️ تعارض</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Success Banner if initiative transferred */}
          {transferSuccessNotice && (
            <div
              style={{
                padding: '12px 18px',
                borderRadius: '10px',
                backgroundColor: 'var(--brand-soft)',
                border: '1px solid var(--brand-border)',
                color: 'var(--brand-text)',
                fontSize: '13px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <CheckCircle2 size={18} />
              <span>{transferSuccessNotice}</span>
            </div>
          )}

          {/* 2. Wide 50% / 50% Strengths & Weaknesses Diagnosis (FR-AI-01) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
              gap: '18px',
              alignItems: 'stretch',
            }}
          >
            {/* Strengths Card */}
            <div
              style={{
                backgroundColor: 'var(--surface-card)',
                borderRadius: '14px',
                padding: '20px',
                border: '1px solid var(--sem-success-border)',
                boxShadow: 'var(--shadow-card)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '9px',
                      backgroundColor: 'var(--sem-success-bg)',
                      color: 'var(--sem-success-icon)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <TrendingUp size={18} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                      نقاط القوة الموثقة ({recommendations?.strengths.length || 0})
                    </h3>
                    <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                      المعايير المتقدمة (المستوى 2 و 3) ومؤشرات التميز في المدرسة
                    </p>
                  </div>
                </div>
              </div>

              {!recommendations?.strengths || recommendations.strengths.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', fontSize: '12.5px', color: 'var(--text-muted)', backgroundColor: 'var(--surface-subtle)', borderRadius: '10px' }}>
                  ستظهر مجالات القوة التفصيلية بعد تشغيل التحليل التربوي للمؤشرات المرصودة.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {recommendations.strengths.map((str) => {
                    const parsed = parseStrengthSummaryDetails(str);
                    const pct = parsed.averageScore !== null ? Math.round((parsed.averageScore / 3) * 100) : null;
                    return (
                      <div
                        key={str.id}
                        style={{
                          padding: '12px 14px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--sem-success-bg)',
                          border: '1px solid var(--sem-success-border)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--sem-success-text)' }}>
                            {parsed.standardLabel}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {parsed.advancedCount !== null && (
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  backgroundColor: 'var(--surface-card)',
                                  color: 'var(--sem-success-text)',
                                  border: '1px solid var(--sem-success-border)',
                                }}
                              >
                                {parsed.advancedCount} مؤشراً متقدماً
                              </span>
                            )}
                            {parsed.averageScore !== null && (
                              <span
                                style={{
                                  fontSize: '11.5px',
                                  fontWeight: 800,
                                  fontFamily: 'monospace',
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  backgroundColor: 'var(--surface-card)',
                                  color: 'var(--sem-success-text)',
                                  border: '1px solid var(--sem-success-border)',
                                }}
                              >
                                <bdi dir="ltr">{parsed.averageScore.toFixed(2)} / 3.00</bdi>
                              </span>
                            )}
                          </div>
                        </div>

                        {pct !== null && (
                          <div
                            style={{
                              width: '100%',
                              height: '6px',
                              borderRadius: '999px',
                              backgroundColor: 'rgba(22, 163, 74, 0.18)',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${pct}%`,
                                height: '100%',
                                borderRadius: '999px',
                                backgroundColor: 'var(--sem-success-icon)',
                              }}
                            />
                          </div>
                        )}

                        <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                          {parsed.narrative}
                        </p>

                        {parsed.topIndicatorCodes.length > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--sem-success-text)' }}>
                              مؤشرات المستوى 3:
                            </span>
                            {parsed.topIndicatorCodes.map((code) => (
                              <span
                                key={code}
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  fontFamily: 'monospace',
                                  padding: '1px 7px',
                                  borderRadius: '5px',
                                  backgroundColor: 'var(--surface-card)',
                                  color: 'var(--sem-success-text)',
                                  border: '1px solid var(--sem-success-border)',
                                }}
                              >
                                <bdi dir="ltr">{code}</bdi>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Weaknesses & Gaps Card */}
            <div
              style={{
                backgroundColor: 'var(--surface-card)',
                borderRadius: '14px',
                padding: '20px',
                border: '1px solid var(--sem-danger-border)',
                boxShadow: 'var(--shadow-card)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '9px',
                      backgroundColor: 'var(--sem-danger-bg)',
                      color: 'var(--sem-danger-icon)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AlertTriangle size={18} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                      الفجوات ونقاط الضعف ذات الأولوية ({recommendations?.improvements.length || 0})
                    </h3>
                    <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                      المؤشرات المتدنية وتباينات شواهد المرحلة الأولى التي تستوجب خطة معالجة
                    </p>
                  </div>
                </div>
                {recommendations && recommendations.initiatives.length > 0 && (
                  <button
                    type="button"
                    onClick={scrollToInitiatives}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px solid var(--surface-border)',
                      color: 'var(--text-secondary)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <span>المبادرات المقترحة</span>
                    <ArrowDown size={13} />
                  </button>
                )}
              </div>

              {!recommendations?.improvements || recommendations.improvements.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', fontSize: '12.5px', color: 'var(--text-muted)', backgroundColor: 'var(--surface-subtle)', borderRadius: '10px' }}>
                  لا توجد فجوات أو نقاط ضعف مسجلة في أحدث تحليل للمدرسة.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {recommendations.improvements.map((imp) => {
                    const parsedGap = parseGapSummaryDetails(imp);
                    const useWarningPalette = !parsedGap.isStage1Conflict && imp.priority !== 'High';
                    return (
                      <div
                        key={imp.id}
                        style={{
                          padding: '12px 14px',
                          borderRadius: '10px',
                          backgroundColor: useWarningPalette ? 'var(--sem-warning-bg)' : 'var(--sem-danger-bg)',
                          border: `1px solid ${useWarningPalette ? 'var(--sem-warning-border)' : 'var(--sem-danger-border)'}`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '7px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            {parsedGap.indicatorCodes.map((code) => (
                              <span
                                key={code}
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  fontFamily: 'monospace',
                                  padding: '2px 7px',
                                  borderRadius: '5px',
                                  backgroundColor: 'var(--surface-card)',
                                  color: useWarningPalette ? 'var(--sem-warning-text)' : 'var(--sem-danger-text)',
                                  border: `1px solid ${useWarningPalette ? 'var(--sem-warning-border)' : 'var(--sem-danger-border)'}`,
                                }}
                              >
                                <bdi dir="ltr">{code}</bdi>
                              </span>
                            ))}
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: '999px',
                                backgroundColor: 'var(--surface-card)',
                                color: useWarningPalette ? 'var(--sem-warning-text)' : 'var(--sem-danger-text)',
                              }}
                            >
                              {parsedGap.gapSeverityTag}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 800,
                              color: useWarningPalette ? 'var(--sem-warning-text)' : 'var(--sem-danger-text)',
                            }}
                          >
                            أولوية {imp.priority === 'High' ? 'عالية' : imp.priority === 'Low' ? 'منخفضة' : 'متوسطة'}
                          </span>
                        </div>

                        <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.45 }}>
                          {parsedGap.cleanTitle}
                        </div>
                        <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                          {imp.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 3. Full-Width Initiatives Main Section */}
          <div
            id="ai-initiatives-section"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderRadius: '14px',
              padding: '20px',
              border: '1px solid var(--surface-border)',
              boxShadow: 'var(--shadow-card)',
              minWidth: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ fontSize: '15.5px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  المبادرات والإجراءات التنفيذية المقترحة للخطة ({recommendations?.initiatives.length || 0})
                </h3>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
                  توصيات نوعية مفصولة الوصف عن مؤشر قياس الأثر، مع إمكانية التعديل الشامل قبل الإدراج بالخطة
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {/* View Mode Toggle: Table vs Cards */}
                <div style={{ display: 'flex', border: '1px solid var(--surface-border-strong)', borderRadius: '8px', overflow: 'hidden' }}>
                  <button
                    type="button"
                    onClick={() => setAiViewMode('table')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '6px 12px',
                      fontSize: '12px',
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer',
                      backgroundColor: aiViewMode === 'table' ? 'var(--brand-primary)' : 'var(--surface-card)',
                      color: aiViewMode === 'table' ? '#FFFFFF' : 'var(--text-muted)',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <Table size={13} />
                    <span>عرض كجدول</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiViewMode('cards')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '6px 12px',
                      fontSize: '12px',
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer',
                      backgroundColor: aiViewMode === 'cards' ? 'var(--brand-primary)' : 'var(--surface-card)',
                      color: aiViewMode === 'cards' ? '#FFFFFF' : 'var(--text-muted)',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <LayoutGrid size={13} />
                    <span>عرض كبطاقات</span>
                  </button>
                </div>

                {!readOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleBatchTransferAll()}
                      disabled={isBatchTransferring || isAnalyzing || pendingTransferCount === 0}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 16px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--brand-primary)',
                        color: '#FFFFFF',
                        fontSize: '12.5px',
                        fontWeight: 800,
                        border: 'none',
                        cursor: isBatchTransferring || isAnalyzing || pendingTransferCount === 0 ? 'not-allowed' : 'pointer',
                        opacity: isBatchTransferring || isAnalyzing || pendingTransferCount === 0 ? 0.55 : 1,
                        boxShadow: 'var(--brand-glow)',
                      }}
                    >
                      <Target size={15} />
                      <span>{isBatchTransferring ? 'جاري النقل...' : 'نقل التوصيات المحددة إلى مسودة الخطة'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('improvement-plan')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--surface-subtle)',
                        color: 'var(--text-secondary)',
                        border: '1px solid var(--surface-border-strong)',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <span>استعراض الخطة</span>
                      <ArrowLeft size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Initiatives View: Table or Cards */}
            {aiViewMode === 'table' ? (
              <div style={{ overflowX: 'auto', border: '1px solid var(--surface-border)', borderRadius: '10px' }}>
                <table style={{ width: '100%', minWidth: '920px', borderCollapse: 'collapse', textAlign: 'right' }}>
                  <thead>
                    <tr style={{ backgroundColor: 'var(--surface-subtle)', borderBottom: '2px solid var(--surface-border)' }}>
                      <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', width: '45px', textAlign: 'center' }}>#</th>
                      <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', minWidth: '340px' }}>المبادرة والوصف ومؤشر قياس الأثر</th>
                      <th style={{ padding: '12px 12px', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', width: '90px', textAlign: 'center' }}>الأولوية</th>
                      <th style={{ padding: '12px 12px', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', width: '115px', textAlign: 'center' }}>الحالة</th>
                      <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', width: '200px' }}>سجل التعديل البشري</th>
                      <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', textAlign: 'center', width: '240px' }}>الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(!recommendations?.initiatives || recommendations.initiatives.length === 0) ? (
                      <tr>
                        <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
                          لا توجد مبادرات مقترحة حالياً. اضغط على «إعادة تشغيل التحليل الذكي».
                        </td>
                      </tr>
                    ) : (
                      recommendations.initiatives.map((init, idx) => {
                        const isAccepted = init.status === 'Accepted';
                        const isIgnored = init.status === 'Ignored';
                        const { operationalDescription, impactMetric } = splitDescriptionAndImpactMetric(init.description);
                        const indicatorCodes = extractIndicatorCodesFromText(`${init.title} ${init.description}`);

                        return (
                          <tr
                            key={init.id}
                            style={{
                              borderBottom: '1px solid var(--surface-border)',
                              backgroundColor: isAccepted
                                ? 'var(--sem-success-bg)'
                                : isIgnored
                                  ? 'var(--surface-subtle)'
                                  : 'transparent',
                              opacity: isIgnored ? 0.65 : 1,
                            }}
                          >
                            <td style={{ padding: '14px 12px', textAlign: 'center', fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>
                              {idx + 1}
                            </td>
                            <td style={{ padding: '14px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '5px' }}>
                                {indicatorCodes.map((code) => (
                                  <span
                                    key={code}
                                    style={{
                                      fontSize: '10.5px',
                                      fontWeight: 800,
                                      fontFamily: 'monospace',
                                      padding: '1px 7px',
                                      borderRadius: '5px',
                                      backgroundColor: 'var(--sem-info-bg)',
                                      color: 'var(--sem-info-text)',
                                      border: '1px solid var(--sem-info-border)',
                                    }}
                                  >
                                    <bdi dir="ltr">{code}</bdi>
                                  </span>
                                ))}
                                <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                                  {init.title}
                                </span>
                              </div>
                              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                                {operationalDescription}
                              </div>
                              {impactMetric && (
                                <div
                                  style={{
                                    marginTop: '7px',
                                    padding: '5px 10px',
                                    borderRadius: '7px',
                                    backgroundColor: 'var(--brand-soft)',
                                    border: '1px solid var(--brand-border)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    fontSize: '11.5px',
                                    color: 'var(--brand-text)',
                                  }}
                                >
                                  <Target size={13} style={{ flexShrink: 0 }} />
                                  <span>
                                    <strong>مؤشر قياس الأثر:</strong> {impactMetric}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '14px 10px', textAlign: 'center' }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '3px 8px',
                                  borderRadius: '8px',
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  backgroundColor: init.priority === 'High' ? 'var(--sem-danger-bg)' : 'var(--brand-soft)',
                                  color: init.priority === 'High' ? 'var(--sem-danger-text)' : 'var(--brand-text)',
                                  border: `1px solid ${init.priority === 'High' ? 'var(--sem-danger-border)' : 'var(--brand-border)'}`,
                                }}
                              >
                                {init.priority === 'High' ? 'عالية' : init.priority === 'Low' ? 'منخفضة' : 'متوسطة'}
                              </span>
                            </td>
                            <td style={{ padding: '14px 10px', textAlign: 'center' }}>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '3px 10px',
                                  borderRadius: '12px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  backgroundColor:
                                    init.status === 'Accepted' || init.status === 'Modified'
                                      ? 'var(--brand-soft)'
                                      : init.status === 'Ignored'
                                        ? 'var(--surface-muted)'
                                        : 'var(--sem-warning-bg)',
                                  color:
                                    init.status === 'Accepted' || init.status === 'Modified'
                                      ? 'var(--brand-text)'
                                      : init.status === 'Ignored'
                                        ? 'var(--text-muted)'
                                        : 'var(--sem-warning-text)',
                                }}
                              >
                                {init.status === 'Accepted'
                                  ? 'مُدرجة بالخطة'
                                  : init.status === 'Modified'
                                    ? 'معدلة بشرياً'
                                    : init.status === 'Ignored'
                                      ? 'مستبعدة'
                                      : 'قيد المراجعة'}
                              </span>
                            </td>
                            <td style={{ padding: '14px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                              {init.humanModifications ? (
                                <div
                                  style={{
                                    fontStyle: 'italic',
                                    color: 'var(--text-primary)',
                                    backgroundColor: 'var(--surface-subtle)',
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    border: '1px solid var(--surface-border)',
                                  }}
                                >
                                  {init.humanModifications}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>لم تُعدّل بشرياً بعد</span>
                              )}
                            </td>
                            <td style={{ padding: '14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={() => setEditingInitiative(init)}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '6px 10px',
                                      borderRadius: '8px',
                                      backgroundColor: 'var(--surface-subtle)',
                                      color: 'var(--text-secondary)',
                                      border: '1px solid var(--surface-border-strong)',
                                      fontSize: '11.5px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                    title="تعديل عنوان المبادرة والوصف ومؤشر قياس الأثر والأولوية"
                                  >
                                    <Edit3 size={12} />
                                    <span>تعديل المبادرة</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenTransfer(init)}
                                  disabled={readOnly}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    backgroundColor: isAccepted ? 'var(--brand-soft)' : 'var(--brand-primary)',
                                    color: isAccepted ? 'var(--brand-text)' : '#FFFFFF',
                                    border: isAccepted ? '1px solid var(--brand-border)' : 'none',
                                    fontSize: '11.5px',
                                    fontWeight: 700,
                                    cursor: readOnly ? 'not-allowed' : 'pointer',
                                  }}
                                  title="تبني المبادرة ونقلها إلى خطة التحسين المحددة"
                                >
                                  <Target size={13} />
                                  <span>{isAccepted ? 'إعادة الإدراج' : 'تبنّي وإدراج'}</span>
                                </button>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    disabled={updatingRecId === init.id}
                                    onClick={async () => {
                                      setUpdatingRecId(init.id);
                                      try {
                                        await updateRecommendationStatus(init.id, isIgnored ? 'PendingReview' : 'Ignored');
                                      } finally {
                                        setUpdatingRecId(null);
                                      }
                                    }}
                                    style={{
                                      padding: '6px 10px',
                                      borderRadius: '8px',
                                      backgroundColor: 'var(--surface-muted)',
                                      color: 'var(--text-muted)',
                                      border: '1px solid var(--surface-border-strong)',
                                      fontSize: '11px',
                                      fontWeight: 600,
                                      cursor: updatingRecId === init.id ? 'wait' : 'pointer',
                                      opacity: updatingRecId === init.id ? 0.6 : 1,
                                    }}
                                    title={isIgnored ? 'استعادة المبادرة' : 'استبعاد المبادرة'}
                                  >
                                    {updatingRecId === init.id ? '...' : isIgnored ? 'استعادة' : 'استبعاد'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Initiatives Grid */
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' }}>
                {recommendations?.initiatives.map((init) => (
                  <AiRecommendationCard
                    key={init.id}
                    initiative={init}
                    onUpdateStatus={updateRecommendationStatus}
                    onOpenEditModal={(item) => setEditingInitiative(item)}
                    onOpenTransferModal={handleOpenTransfer}
                    readOnly={readOnly}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Comprehensive Human Edit Modal (FR-AI-03 / BR-AI-02) */}
          <EditInitiativeModal
            isOpen={editingInitiative !== null}
            initiative={editingInitiative}
            onClose={() => setEditingInitiative(null)}
            onSave={async (id, payload) => {
              await updateRecommendationStatus(id, 'Modified', payload);
              addToast('success', 'تم حفظ التعديلات البشرية الكاملة على المبادرة بنجاح.');
            }}
          />

          {/* Unified Adoption Modal */}
          <AdoptSuggestionModal
            isOpen={isTransferModalOpen}
            onClose={() => {
              setIsTransferModalOpen(false);
              setSelectedInitiativeForTransfer(null);
            }}
            initiative={selectedInitiativeForTransfer}
            onSuccess={(msg) => {
              addToast('success', msg);
              runAiAnalysis();
            }}
          />
        </>
      )}

      {/* Toasts */}
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
