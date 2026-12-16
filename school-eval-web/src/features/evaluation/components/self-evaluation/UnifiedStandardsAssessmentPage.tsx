import React, { Suspense, lazy, useState, useEffect } from 'react';
import { useEvaluatorDashboard } from '../../hooks/useEvaluatorDashboard';
import { PortalLoader } from '../../../../components/ui/PortalLoader';
import { UnifiedTabs } from '../../../../components/ui/UnifiedTabs';
import { EvaluationWorkflowStepper } from '../common/EvaluationWorkflowStepper';
import type { EvaluatorScreen } from '../../api/evaluationTypes';

const StandardsTreePage = lazy(() => import('./StandardsTreePage').then((m) => ({ default: m.StandardsTreePage })));
const RubricAssessmentPage = lazy(() => import('./RubricAssessmentPage').then((m) => ({ default: m.RubricAssessmentPage })));
const PendingIndicatorsTable = lazy(() => import('../dashboard/PendingIndicatorsTable').then((m) => ({ default: m.PendingIndicatorsTable })));
import {
  ClipboardList,
  SlidersHorizontal,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';

interface UnifiedStandardsAssessmentPageProps {
  initialTab?: 'tree' | 'rubric' | 'pending';
  selectedIndicatorId?: number | null;
  onSelectIndicator: (indicatorId: number) => void;
  onNavigate: (screen: EvaluatorScreen, param?: number) => void;
  isLocked?: boolean;
  isPrincipal?: boolean;
  isArchiveMode?: boolean;
}

export const UnifiedStandardsAssessmentPage: React.FC<UnifiedStandardsAssessmentPageProps> = ({
  initialTab = 'tree',
  selectedIndicatorId,
  onSelectIndicator,
  onNavigate,
  isLocked = false,
  isPrincipal = false,
  isArchiveMode = false,
}) => {
  const [activeTab, setActiveTab] = useState<'tree' | 'rubric' | 'pending'>(initialTab);
  const [currentIndicatorId, setCurrentIndicatorId] = useState<number | null>(selectedIndicatorId ?? null);

  const targetPlanIndicatorId = typeof window !== 'undefined'
    ? sessionStorage.getItem('navigated_from_improvement_plan_indicator_id')
    : null;
  const isFromImprovementPlan = Boolean(
    targetPlanIndicatorId && currentIndicatorId && Number(targetPlanIndicatorId) === currentIndicatorId
  );

  const handleReturnToImprovementPlan = () => {
    sessionStorage.removeItem('navigated_from_improvement_plan');
    sessionStorage.removeItem('navigated_from_improvement_plan_indicator_id');
    onNavigate('improvement-plan');
  };

  const { dashboardData, refreshDashboard } = useEvaluatorDashboard();

  useEffect(() => {
    if (selectedIndicatorId !== undefined && selectedIndicatorId !== null) {
      void Promise.resolve().then(() => setCurrentIndicatorId(selectedIndicatorId));
    }
  }, [selectedIndicatorId]);

  useEffect(() => {
    if (initialTab) {
      void Promise.resolve().then(() => setActiveTab(initialTab));
    }
  }, [initialTab]);

  const handleIndicatorSelect = (id: number) => {
    setCurrentIndicatorId(id);
    onSelectIndicator(id);
    if (targetPlanIndicatorId && Number(targetPlanIndicatorId) !== id) {
      sessionStorage.removeItem('navigated_from_improvement_plan');
      sessionStorage.removeItem('navigated_from_improvement_plan_indicator_id');
    }
    setActiveTab('rubric');
  };

  const pendingCount = dashboardData?.pendingIndicators?.length ?? 0;

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Unified Parent-Level Stepper (Visible across ALL 3 tabs) */}
      <div style={{ padding: '16px 24px 0', backgroundColor: '#FFFFFF' }}>
        <EvaluationWorkflowStepper currentStage="standards-tree" onNavigate={onNavigate} />
      </div>

      {/* Top Navigation Tabs Header */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <UnifiedTabs
          activeId={activeTab}
          onChange={(tabId) => {
            setActiveTab(tabId);
            if (tabId === 'pending') {
              refreshDashboard();
            }
          }}
          items={
            isArchiveMode
              ? [
                  {
                    id: 'tree' as const,
                    label: 'شجرة المعايير المؤرشفة',
                    icon: <ClipboardList size={16} />,
                  },
                ]
              : [
                  {
                    id: 'tree' as const,
                    label: 'شجرة المعايير الوطنية',
                    icon: <ClipboardList size={16} />,
                  },
                  {
                    id: 'rubric' as const,
                    label: 'استمارة الرصد والتقييم',
                    icon: <SlidersHorizontal size={16} />,
                  },
                  {
                    id: 'pending' as const,
                    label: 'عناصر بحاجة لاستيفاء التوثيق',
                    icon: <AlertCircle size={16} />,
                    badge: pendingCount > 0 ? pendingCount : undefined,
                    badgeVariant: 'danger' as const,
                  },
                ]
          }
        />

        {/* زر العودة إلى خطة التحسين إذا تم الدخول عبر زر الاختصار في الخطة */}
        {isFromImprovementPlan && (
          <button
            type="button"
            onClick={handleReturnToImprovementPlan}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-text)',
              border: '1.5px solid var(--brand-primary)',
              fontSize: '12px',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: 'var(--brand-glow)',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--brand-soft-hover)';
              e.currentTarget.style.borderColor = 'var(--brand-primary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--brand-soft)';
              e.currentTarget.style.borderColor = 'var(--brand-primary)';
            }}
          >
            <ArrowRight size={14} />
            <span>العودة إلى خطة التحسين</span>
          </button>
        )}
      </div>

      {/* 3. Main Content Rendering */}
      <div style={{ flex: 1 }}>
        <Suspense fallback={<PortalLoader inline />}>
          {activeTab === 'tree' && (
            <StandardsTreePage
              onSelectIndicator={handleIndicatorSelect}
              onNavigate={onNavigate}
              isLocked={isLocked}
              isPrincipal={isPrincipal}
              onResetSuccess={refreshDashboard}
            />
          )}

          {activeTab === 'rubric' && (
            <RubricAssessmentPage
              selectedIndicatorId={currentIndicatorId}
              onSelectIndicator={(newId) => {
                setCurrentIndicatorId(newId);
                onSelectIndicator(newId);
                if (targetPlanIndicatorId && Number(targetPlanIndicatorId) !== newId) {
                  sessionStorage.removeItem('navigated_from_improvement_plan');
                  sessionStorage.removeItem('navigated_from_improvement_plan_indicator_id');
                }
              }}
              onNavigate={onNavigate}
              isLocked={isLocked}
              isPrincipal={isPrincipal}
              onResetSuccess={refreshDashboard}
            />
          )}

          {activeTab === 'pending' && (
            <div style={{ padding: '24px', width: '100%', boxSizing: 'border-box' }}>
              <PendingIndicatorsTable
                indicators={dashboardData?.pendingIndicators || []}
                onOpenIndicator={handleIndicatorSelect}
              />
            </div>
          )}
        </Suspense>
      </div>
    </div>
  );
};
