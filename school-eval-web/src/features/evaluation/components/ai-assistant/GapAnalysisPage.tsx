import React, { useState } from 'react';
import { useAiAnalysis } from '../../hooks/useAiAnalysis';
import { AiRecommendationCard } from './AiRecommendationCard';
import { AdoptSuggestionModal } from './AdoptSuggestionModal';
import { FormulaSuggestionsSection } from './FormulaSuggestionsSection';
import { AiDiscrepancyReviewTab } from './AiDiscrepancyReviewTab';
import { useToast } from '../../../admin/components/common/useToast';
import { ToastNotification } from '../../../admin/components/common/ToastNotification';
import type { AiInitiative, EvaluatorScreen } from '../../api/evaluationTypes';
import {
  Sparkles,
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
    recommendations,
    isAnalyzing,
    selectedInitiativeForTransfer,
    setSelectedInitiativeForTransfer,
    transferSuccessNotice,
    runAiAnalysis,
    updateRecommendationStatus,
    transferInitiativeToPlan,
  } = useAiAnalysis();

  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<'suggestions' | 'ai' | 'audit'>('suggestions');
  const [aiViewMode, setAiViewMode] = useState<'table' | 'cards'>('table');
  const { toasts, addToast, dismissToast } = useToast();


  const handleOpenTransfer = (initiative: AiInitiative) => {
    if (readOnly) return;
    setSelectedInitiativeForTransfer(initiative);
    setIsTransferModalOpen(true);
  };

  const handleBatchTransferAll = async () => {
    if (readOnly || !recommendations?.initiatives) return;
    const pendingInitiatives = recommendations.initiatives.filter((init) => init.status !== 'Ignored');
    for (const init of pendingInitiatives) {
      await transferInitiativeToPlan(
        init,
        'فريق التحسين والجودة',
        '2026-12-31',
        'تم تضمين المبادرة دفعة واحدة من مستكشف التحليل الذكي.'
      );
    }
  };

  return (
    <div style={{ padding: '24px', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Tab Switcher: Formula Suggestions (FR-SCH-16) vs AI Qualitative Analysis vs Discrepancy Auditor */}
      <div
        style={{
          display: 'flex',
          gap: '10px',
          borderBottom: '2px solid #e2e8f0',
          paddingBottom: '12px',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveView('suggestions')}
          style={{
            padding: '8px 18px',
            borderRadius: '8px',
            fontSize: '13.5px',
            fontWeight: 700,
            cursor: 'pointer',
            border: activeView === 'suggestions' ? '2px solid var(--brand-primary)' : '1px solid #e2e8f0',
            backgroundColor: activeView === 'suggestions' ? 'var(--brand-soft)' : '#ffffff',
            color: activeView === 'suggestions' ? 'var(--brand-text)' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Lightbulb size={16} />
          💡 مقترحات إجراءات التحسين (تبني الإجراءات والفجوات)
        </button>

        <button
          type="button"
          onClick={() => setActiveView('ai')}
          style={{
            padding: '8px 18px',
            borderRadius: '8px',
            fontSize: '13.5px',
            fontWeight: 700,
            cursor: 'pointer',
            border: activeView === 'ai' ? '2px solid var(--brand-primary)' : '1px solid #e2e8f0',
            backgroundColor: activeView === 'ai' ? 'var(--brand-soft)' : '#ffffff',
            color: activeView === 'ai' ? 'var(--brand-text)' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <Sparkles size={16} />
          ✨ المساعد الذكي والتحليل النوعي (AI Analysis)
        </button>

        <button
          type="button"
          onClick={() => setActiveView('audit')}
          style={{
            padding: '8px 18px',
            borderRadius: '8px',
            fontSize: '13.5px',
            fontWeight: 700,
            cursor: 'pointer',
            border: activeView === 'audit' ? '2px solid var(--brand-primary-hover)' : '1px solid #e2e8f0',
            backgroundColor: activeView === 'audit' ? 'var(--brand-soft)' : '#ffffff',
            color: activeView === 'audit' ? 'var(--brand-primary-hover)' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <ShieldAlert size={16} />
          🛡️ مراجعة وتدقيق الإدخالات (AI Audit)
        </button>
      </div>

      {activeView === 'suggestions' ? (
        <FormulaSuggestionsSection
          readOnly={readOnly}
          onNavigateToPlans={() => onNavigate('improvement-plan')}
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
          </div>
        </div>

        {!readOnly && (
          <button
            onClick={runAiAnalysis}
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
              boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
            }}
          >
            <RefreshCw size={16} className={isAnalyzing ? 'animate-spin' : ''} />
            <span>{isAnalyzing ? 'جاري التحليل واستخراج الفجوات...' : 'إعادة تشغيل التحليل الذكي'}</span>
          </button>
        )}
      </div>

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

      {/* 2. Observation Highlights: Strengths Green Card & Weaknesses Pink Card */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '20px',
        }}
      >
        {/* Strengths Card */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            padding: '24px',
            border: '1px solid var(--brand-border)',
            boxShadow: 'var(--brand-glow)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <TrendingUp size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--brand-text)', margin: 0 }}>
                نقاط القوة التمكينية الموثقة (المستويان 2 و 3)
              </h3>
              <p style={{ fontSize: '12px', color: 'var(--brand-primary-hover)', margin: '2px 0 0 0' }}>
                الممارسات القيادية والتربوية التي حققت التميز المؤسسي المستدام
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {recommendations?.strengths.map((str) => (
              <div
                key={str.id}
                style={{
                  padding: '12px 16px',
                  borderRadius: '10px',
                  backgroundColor: '#F0FDF4',
                  border: '1px solid #DCFCE7',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 800, color: '#166534' }}>
                  {str.title}
                </div>
                <div style={{ fontSize: '12px', color: '#15803D', marginTop: '4px', lineHeight: 1.4 }}>
                  {str.description}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Weaknesses & Opportunities Card */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            padding: '24px',
            border: '1px solid #FECACA',
            boxShadow: '0 2px 8px rgba(239, 68, 68, 0.05)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: '#FEF2F2',
                color: '#EF4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AlertTriangle size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#991B1B', margin: 0 }}>
                فرص التحسين والفجوات المعيارية (المستويان 0 و 1)
              </h3>
              <p style={{ fontSize: '12px', color: '#B91C1C', margin: '2px 0 0 0' }}>
                المؤشرات التي تتطلب تدخلاً عاجلاً وصياغة مبادرات تنفيذية لمعالجتها
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {recommendations?.improvements.map((imp) => (
              <div
                key={imp.id}
                style={{
                  padding: '12px 16px',
                  borderRadius: '10px',
                  backgroundColor: '#FEF2F2',
                  border: '1px solid #FEE2E2',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 800, color: '#991B1B' }}>
                  {imp.title}
                </div>
                <div style={{ fontSize: '12px', color: '#B91C1C', marginTop: '4px', lineHeight: 1.4 }}>
                  {imp.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Suggested Initiatives Section with direct transfer button */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '14px',
          padding: '24px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              المبادرات والإجراءات التنفيذية المقترحة للخطة ({recommendations?.initiatives.length || 0})
            </h3>
            <p style={{ fontSize: '12px', color: '#64748B', margin: '3px 0 0 0' }}>
              توصيات نوعية ومشاريع تحسين مؤسسية مستخرجة عبر الذكاء الاصطناعي من تحليل المعايير والشواهد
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
                  onClick={handleBatchTransferAll}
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
                    cursor: 'pointer',
                    boxShadow: 'var(--brand-glow)',
                  }}
                >
                  <Target size={15} />
                  <span>نقل التوصيات المحددة إلى مسودة الخطة</span>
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
                              ? 'معتمدة بالخطة'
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
