import React, { useState } from 'react';
import { useAiAnalysis } from '../../hooks/useAiAnalysis';
import { AiRecommendationCard } from './AiRecommendationCard';
import { AdoptSuggestionModal } from './AdoptSuggestionModal';
import { FormulaSuggestionsSection } from './FormulaSuggestionsSection';
import { AiDiscrepancyReviewTab } from './AiDiscrepancyReviewTab';
import { EvidenceAiInspectorTab } from './EvidenceAiInspectorTab';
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
  RefreshCw,
  Lightbulb,
  ShieldAlert,
  Table,
  LayoutGrid,
  Cpu,
} from 'lucide-react';

interface GapAnalysisPageProps {
  onNavigate: (screen: EvaluatorScreen, param?: number) => void;
  readOnly?: boolean;
}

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
  const [isBatchTransferring, setIsBatchTransferring] = useState(false);
  const [activeView, setActiveView] = useState<'suggestions' | 'inspector' | 'ai' | 'audit'>('suggestions');
  const [aiViewMode, setAiViewMode] = useState<'table' | 'cards'>('table');
  const { toasts, addToast, dismissToast } = useToast();

  const activeAiProvider = analysisData?.aiProvider || recommendations?.aiProvider || null;
  const isLiveGeminiProvider = activeAiProvider !== null && activeAiProvider !== 'deterministic-fallback';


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

  return (
    <div style={{ padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <EvaluationWorkflowStepper currentStage="gap-analysis" onNavigate={onNavigate} />
      <PageHeader
        title="تحليل الفجوات ومقترحات التحسين"
        subtitle="رصد الفجوات المعيارية، تبني الإجراءات المقترحة، ومراجعة التناقضات قبل الإدراج في خطة التحسين."
      />

      {/* Tab Switcher: Formula Suggestions (FR-SCH-16) vs AI Qualitative Analysis vs Discrepancy Auditor */}
      <UnifiedTabs
        activeId={activeView}
        onChange={setActiveView}
        items={[
          {
            id: 'suggestions',
            label: 'مقترحات إجراءات التحسين',
            icon: <Lightbulb size={16} />,
          },
          {
            id: 'inspector',
            label: 'فحص الشواهد (AI)',
            icon: <FileSearch size={16} />,
          },
          {
            id: 'ai',
            label: 'المساعد الذكي والتحليل النوعي',
            icon: <Sparkles size={16} />,
          },
          {
            id: 'audit',
            label: 'مراجعة وتدقيق الإدخالات',
            icon: <ShieldAlert size={16} />,
          },
        ]}
      />

      {activeView === 'suggestions' ? (
        <FormulaSuggestionsSection
          readOnly={readOnly}
          onNavigateToPlans={() => onNavigate('improvement-plan')}
          onToast={(type, msg) => addToast(type, msg)}
        />
      ) : activeView === 'inspector' ? (
        <EvidenceAiInspectorTab
          readOnly={readOnly}
          onNavigate={onNavigate}
          onToast={(type, msg) => addToast(type, msg)}
        />
      ) : activeView === 'audit' ? (
        <AiDiscrepancyReviewTab
          onNavigateToIndicator={(_stdId, indicatorId) => onNavigate('rubric-assessment', indicatorId)}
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
              width: '52px',
              height: '52px',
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
              المساعد الذكي وتحليل الفجوات المعيارية (AI Gap Analysis)
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--brand-soft-hover)', margin: '4px 0 0 0' }}>
              تحليل نتائج التقييم والمبررات واقتراح مبادرات التحسين وفق ضوابط الحوكمة الوطنية (BR-AI-01 / BR-AI-02)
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
                  backgroundColor: isLiveGeminiProvider ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.24)',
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
              color: 'var(--brand-text)',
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
            backgroundColor: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#991B1B',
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
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            color: '#1E293B',
            fontSize: '13px',
            lineHeight: 1.65,
          }}
        >
          <strong style={{ color: '#0F172A', marginLeft: '6px' }}>ملخص التحليل التربوي:</strong>
          <span>{analysisData?.summary || recommendations?.summary}</span>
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

      {/* 2. Split AI View: Initiatives Main Column (2 cols) + Strengths/Weaknesses Context Column (1 col) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: '18px',
          alignItems: 'start',
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            padding: '20px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            gridColumn: 'span 2',
            minWidth: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontSize: '15.5px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                المبادرات والإجراءات التنفيذية المقترحة للخطة ({recommendations?.initiatives.length || 0})
              </h3>
              <p style={{ fontSize: '12px', color: '#64748B', margin: '3px 0 0 0' }}>
                توصيات نوعية مستخرجة عبر الذكاء الاصطناعي من تحليل المعايير والشواهد
              </p>
            </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* View Mode Toggle: Table vs Cards */}
            <div style={{ display: 'flex', border: '1px solid #CBD5E1', borderRadius: '8px', overflow: 'hidden' }}>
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
                  backgroundColor: aiViewMode === 'table' ? 'var(--brand-primary)' : '#FFFFFF',
                  color: aiViewMode === 'table' ? '#FFFFFF' : '#64748B',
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
                  backgroundColor: aiViewMode === 'cards' ? 'var(--brand-primary)' : '#FFFFFF',
                  color: aiViewMode === 'cards' ? '#FFFFFF' : '#64748B',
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
                  disabled={isBatchTransferring || isAnalyzing}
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
                    cursor: isBatchTransferring || isAnalyzing ? 'not-allowed' : 'pointer',
                    opacity: isBatchTransferring || isAnalyzing ? 0.7 : 1,
                    boxShadow: 'var(--brand-glow)',
                  }}
                >
                  <Target size={15} />
                  <span>{isBatchTransferring ? 'جاري النقل...' : 'نقل التوصيات المحددة إلى مسودة الخطة'}</span>
                </button>

                <button
                  onClick={() => onNavigate('improvement-plan')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#F8FAFC',
                    color: '#334155',
                    border: '1px solid #CBD5E1',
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
          <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: '10px' }}>
            <table style={{ width: '100%', minWidth: '950px', borderCollapse: 'collapse', textAlign: 'right' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '2px solid #F1F5F9' }}>
                  <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '45px', textAlign: 'center' }}>#</th>
                  <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', minWidth: '280px' }}>المبادرة الاستراتيجية المقترحة</th>
                  <th style={{ padding: '12px 12px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '90px', textAlign: 'center' }}>الأولوية</th>
                  <th style={{ padding: '12px 12px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '110px', textAlign: 'center' }}>الحالة</th>
                  <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '220px' }}>التعديل والتخصيص البشري</th>
                  <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'center', width: '170px' }}>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {(!recommendations?.initiatives || recommendations.initiatives.length === 0) ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                      لا توجد مبادرات مقترحة حالياً. اضغط على «إعادة تشغيل التحليل الذكي».
                    </td>
                  </tr>
                ) : (
                  recommendations.initiatives.map((init, idx) => {
                    const isAccepted = init.status === 'Accepted';
                    const isIgnored = init.status === 'Ignored';
                    return (
                      <tr
                        key={init.id}
                        style={{
                          borderBottom: '1px solid #F1F5F9',
                          backgroundColor: isAccepted ? '#F0FDF4' : isIgnored ? '#F8FAFC' : 'transparent',
                          opacity: isIgnored ? 0.65 : 1,
                        }}
                      >
                        <td style={{ padding: '14px 12px', textAlign: 'center', fontSize: '12px', fontWeight: 700, color: '#94A3B8' }}>
                          {idx + 1}
                        </td>
                        <td style={{ padding: '14px' }}>
                          <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A', marginBottom: '4px' }}>
                            {init.title}
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748B', lineHeight: 1.5 }}>
                            {init.description}
                          </div>
                        </td>
                        <td style={{ padding: '14px 10px', textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '8px',
                              fontSize: '11px',
                              fontWeight: 800,
                              backgroundColor: init.priority === 'High' ? '#FEE2E2' : 'var(--brand-soft)',
                              color: init.priority === 'High' ? '#DC2626' : 'var(--brand-primary)',
                              border: `1px solid ${init.priority === 'High' ? '#FECACA' : 'var(--brand-border)'}`,
                            }}
                          >
                            {init.priority === 'High' ? 'عالية' : 'متوسطة'}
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
                                init.status === 'Accepted'
                                  ? 'var(--brand-soft)'
                                  : init.status === 'Modified'
                                  ? 'var(--brand-soft)'
                                  : init.status === 'Ignored'
                                  ? '#F1F5F9'
                                  : '#FFFBEB',
                              color:
                                init.status === 'Accepted'
                                  ? 'var(--brand-primary)'
                                  : init.status === 'Modified'
                                  ? 'var(--brand-primary)'
                                  : init.status === 'Ignored'
                                  ? '#64748B'
                                  : '#D97706',
                            }}
                          >
                            {init.status === 'Accepted'
                              ? 'مُدرجة بالخطة'
                              : init.status === 'Modified'
                              ? 'معدلة'
                              : init.status === 'Ignored'
                              ? 'مستبعدة'
                              : 'قيد المراجعة'}
                          </span>
                        </td>
                        <td style={{ padding: '14px', fontSize: '12px', color: '#334155' }}>
                          {init.humanModifications ? (
                            <div style={{ fontStyle: 'italic', color: '#1E293B', backgroundColor: '#F8FAFC', padding: '6px 10px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                              "{init.humanModifications}"
                            </div>
                          ) : (
                            <span style={{ color: '#94A3B8' }}>لم يتم تعديلها بعد</span>
                          )}
                        </td>
                        <td style={{ padding: '14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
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
                                onClick={() => updateRecommendationStatus(init.id, isIgnored ? 'PendingReview' : 'Ignored')}
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '8px',
                                  backgroundColor: '#F1F5F9',
                                  color: '#64748B',
                                  border: '1px solid #CBD5E1',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                                title={isIgnored ? 'استعادة المبادرة' : 'استبعاد المبادرة'}
                              >
                                {isIgnored ? 'استعادة' : 'استبعاد'}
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
                onOpenTransferModal={handleOpenTransfer}
                readOnly={readOnly}
              />
            ))}
          </div>
        )}
        </div>

        {/* Sticky Side Context Column: Strengths & Weaknesses Highlights */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', position: 'sticky', top: '84px' }}>
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              padding: '16px',
              border: '1px solid var(--brand-border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <TrendingUp size={16} color="var(--brand-primary)" />
              <h4 style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--brand-text)', margin: 0 }}>
                نقاط القوة الموثقة ({recommendations?.strengths.length || 0})
              </h4>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
              {recommendations?.strengths.map((str) => (
                <div key={str.id} style={{ padding: '8px 10px', borderRadius: '8px', backgroundColor: '#F0FDF4', border: '1px solid #DCFCE7' }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#166534' }}>{str.title}</div>
                  <div style={{ fontSize: '11px', color: '#15803D', marginTop: '2px' }}>{str.description}</div>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              padding: '16px',
              border: '1px solid #FECACA',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <AlertTriangle size={16} color="#EF4444" />
              <h4 style={{ fontSize: '13.5px', fontWeight: 800, color: '#991B1B', margin: 0 }}>
                الفجوات ذات الأولوية ({recommendations?.improvements.length || 0})
              </h4>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
              {recommendations?.improvements.map((imp) => (
                <div key={imp.id} style={{ padding: '8px 10px', borderRadius: '8px', backgroundColor: '#FEF2F2', border: '1px solid #FEE2E2' }}>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#991B1B' }}>{imp.title}</div>
                  <div style={{ fontSize: '11px', color: '#B91C1C', marginTop: '2px' }}>{imp.description}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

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
