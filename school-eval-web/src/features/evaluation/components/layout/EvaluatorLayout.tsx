import React, { Suspense, lazy, useState, useEffect } from 'react';
import { EvaluatorSidebar } from './EvaluatorSidebar';
import { EvaluatorTopBar } from './EvaluatorTopBar';
import { useAuth } from '../../../auth/AuthContext';
import { ToastNotification } from '../../../admin/components/common/ToastNotification';
import { useToast } from '../../../admin/components/common/useToast';
import { PortalLoader } from '../../../../components/ui/PortalLoader';
import { PortalErrorBoundary } from '../../../../components/ui/PortalErrorBoundary';
import { PORTAL_SCREEN_KEYS } from '../../../../utils/portalScreenStorage';
import { usePortalScreen } from '../../../../utils/usePortalScreen';
import type { EvaluatorScreen, EvaluatorSchoolInfo, EvaluationCycleArchiveItem } from '../../api/evaluationTypes';
import { evaluatorApi } from '../../api/evaluatorApi';
import { AlertTriangle, ArrowLeft, History } from 'lucide-react';

const EvaluatorDashboard = lazy(() => import('../dashboard/EvaluatorDashboard').then((m) => ({ default: m.EvaluatorDashboard })));
const UnifiedStandardsAssessmentPage = lazy(() => import('../self-evaluation/UnifiedStandardsAssessmentPage').then((m) => ({ default: m.UnifiedStandardsAssessmentPage })));
const EvidencesRepository = lazy(() => import('../evidences/EvidencesRepository').then((m) => ({ default: m.EvidencesRepository })));
const GapAnalysisPage = lazy(() => import('../ai-assistant/GapAnalysisPage').then((m) => ({ default: m.GapAnalysisPage })));
const ImprovementPlanPage = lazy(() => import('../improvement-plan/ImprovementPlanPage').then((m) => ({ default: m.ImprovementPlanPage })));
const InternalReviewPage = lazy(() => import('../final-review/InternalReviewPage').then((m) => ({ default: m.InternalReviewPage })));
const HandleCompletionPage = lazy(() => import('../completion-request/HandleCompletionPage').then((m) => ({ default: m.HandleCompletionPage })));
const NotificationsCenter = lazy(() => import('../notifications/NotificationsCenter').then((m) => ({ default: m.NotificationsCenter })));
const ReportsHubPage = lazy(() => import('../reports/ReportsHubPage').then((m) => ({ default: m.ReportsHubPage })));
const HistoricalPerformancePage = lazy(() => import('../historical/HistoricalPerformancePage').then((m) => ({ default: m.HistoricalPerformancePage })));
const AuditReviewHubPage = lazy(() => import('../audit-hub/AuditReviewHubPage').then((m) => ({ default: m.AuditReviewHubPage })));
const ChangePasswordModal = lazy(() => import('../../../auth/ChangePasswordModal').then((m) => ({ default: m.ChangePasswordModal })));
const ProfileModal = lazy(() => import('../../../auth/ProfileModal').then((m) => ({ default: m.ProfileModal })));

interface EvaluatorLayoutProps {
  initialScreen?: EvaluatorScreen;
  routeScreen?: EvaluatorScreen;
  onLogout?: () => void;
}

export const EvaluatorLayout: React.FC<EvaluatorLayoutProps> = ({
  initialScreen = 'dashboard',
  routeScreen,
  onLogout,
}) => {
  const { user, hasPermission } = useAuth();
  const isPrincipal = Boolean(
    user?.roles?.some((r) => r.roleName === 'school_principal') ||
    (!hasPermission('evaluations.edit') && user?.userType === 'school')
  );
  const [activeScreen, setActiveScreen] = usePortalScreen<EvaluatorScreen>({
    portal: isPrincipal ? 'principal' : 'evaluator',
    storageKey: PORTAL_SCREEN_KEYS.evaluator,
    initialScreen,
    routeScreen,
  });
  const [selectedIndicatorId, setSelectedIndicatorId] = useState<number | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [hasOpenCompletionRequest, setHasOpenCompletionRequest] = useState<boolean>(false);
  const [schoolInfo, setSchoolInfo] = useState<EvaluatorSchoolInfo | null>(null);
  const [archiveEvaluations, setArchiveEvaluations] = useState<EvaluationCycleArchiveItem[]>([]);
  const [selectedArchiveEvalId, setSelectedArchiveEvalId] = useState<number | null>(() => {
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('active_archive_evaluation_id');
      return saved ? Number(saved) : null;
    }
    return null;
  });
  const [notifRefreshKey, setNotifRefreshKey] = useState<number>(0);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState<boolean>(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [navigatedFromHub, setNavigatedFromHub] = useState<boolean>(false);
  const { toasts, addToast, dismissToast } = useToast();

  const isArchiveMode = selectedArchiveEvalId !== null;
  const effectiveReadOnly = isLocked || isPrincipal || isArchiveMode;

  const handleSelectArchiveEvaluation = (evalId: number | null) => {
    const latestId = archiveEvaluations[0]?.evaluationId;
    if (evalId === null || (latestId && evalId === latestId)) {
      sessionStorage.removeItem('active_archive_evaluation_id');
      setSelectedArchiveEvalId(null);
      addToast('info', 'تمت العودة إلى الدورة التقييمية الحالية النشطة.');
    } else {
      sessionStorage.setItem('active_archive_evaluation_id', String(evalId));
      setSelectedArchiveEvalId(evalId);
      const archiveHiddenScreens: EvaluatorScreen[] = [
        'rubric-assessment',
        'ai-assistant',
        'improvement-plan',
        'audit-hub',
        'completion-request',
      ];
      if (archiveHiddenScreens.includes(activeScreen)) {
        setActiveScreen('dashboard');
      }
      addToast('info', 'تم التبديل إلى استعراض دورة سابقة (وضع القراءة فقط).');
    }
  };

  // Responsive & Sidebar Collapse state (UI_STANDARDS.md §2)
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 1024;
    }
    return false;
  });

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) {
        setIsMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // جلب قائمة الدورات للأرشيف ومزامنة حالة طلب الاستكمال وقفل التقييم من قاعدة البيانات الفعلية
  useEffect(() => {
    let mounted = true;
    evaluatorApi.getSchoolEvaluations()
      .then((list) => {
        if (mounted) setArchiveEvaluations(list);
      })
      .catch(() => {});

    evaluatorApi.getDashboardStats()
      .then((data) => {
        if (!mounted || !data) return;
        setHasOpenCompletionRequest(Boolean(data.completionAlert));
        if (data.schoolInfo) {
          setSchoolInfo(data.schoolInfo);
          setIsLocked(data.schoolInfo.status === 'Submitted' || data.schoolInfo.status === 'Completed' || data.schoolInfo.status === 'UnderReview');
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [user?.userId, selectedArchiveEvalId]);

  const handleNavigate = (screen: EvaluatorScreen, param?: number, fromHub?: boolean) => {
    if (param !== undefined) {
      setSelectedIndicatorId(param);
    }
    if (fromHub) {
      setNavigatedFromHub(true);
    } else {
      setNavigatedFromHub(false);
    }
    setActiveScreen(screen);
    if (isMobile) {
      setIsMobileOpen(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalLockSuccess = () => {
    setIsLocked(true);
    setHasOpenCompletionRequest(false);
  };

  const renderScreenContent = () => {
    switch (activeScreen) {
      case 'dashboard':
        return (
          <EvaluatorDashboard
            onNavigate={handleNavigate}
            isLocked={effectiveReadOnly}
            isPrincipal={isPrincipal}
          />
        );
      case 'standards-tree':
        return (
          <UnifiedStandardsAssessmentPage
            initialTab="tree"
            selectedIndicatorId={selectedIndicatorId}
            onSelectIndicator={(id) => {
              setSelectedIndicatorId(id);
            }}
            onNavigate={handleNavigate}
            isLocked={effectiveReadOnly}
            isPrincipal={isPrincipal}
            isArchiveMode={isArchiveMode}
          />
        );
      case 'rubric-assessment':
        return (
          <UnifiedStandardsAssessmentPage
            initialTab="rubric"
            selectedIndicatorId={selectedIndicatorId}
            onSelectIndicator={(id) => {
              setSelectedIndicatorId(id);
            }}
            onNavigate={handleNavigate}
            isLocked={effectiveReadOnly}
            isPrincipal={isPrincipal}
            isArchiveMode={isArchiveMode}
          />
        );
      case 'evidences':
        return (
          <EvidencesRepository
            onNavigate={handleNavigate}
            readOnly={effectiveReadOnly}
          />
        );
      case 'ai-assistant':
        return (
          <GapAnalysisPage
            onNavigate={handleNavigate}
            readOnly={effectiveReadOnly}
          />
        );
      case 'improvement-plan':
        return (
          <ImprovementPlanPage
            onNavigate={handleNavigate}
            readOnly={effectiveReadOnly}
            isPrincipal={isPrincipal}
          />
        );
      case 'audit-hub':
        return (
          <AuditReviewHubPage
            onNavigate={handleNavigate}
            isPrincipal={isPrincipal}
          />
        );
      case 'final-review':
        return (
          <InternalReviewPage
            onNavigate={handleNavigate}
            onFinalLockSuccess={handleFinalLockSuccess}
            isLocked={isLocked}
            isPrincipal={isPrincipal}
          />
        );
      case 'completion-request':
        return (
          <HandleCompletionPage
            onNavigate={handleNavigate}
          />
        );
      case 'reports':
        return (
          <ReportsHubPage
            onNavigate={handleNavigate}
          />
        );
      case 'historical':
        return (
          <HistoricalPerformancePage
            onNavigate={handleNavigate}
          />
        );
      case 'notifications':
        return (
          <NotificationsCenter
            onNavigate={handleNavigate}
            onNotificationsChanged={() => setNotifRefreshKey((k) => k + 1)}
          />
        );
      default:
        return (
          <EvaluatorDashboard
            onNavigate={handleNavigate}
            isLocked={effectiveReadOnly}
          />
        );
    }
  };

  const contentMarginRight = isMobile ? '0' : isCollapsed ? '76px' : '260px';

  return (
    <div
      style={{
        display: 'flex',
        height: '100vh',
        width: '100%',
        maxWidth: '100%',
        overflow: 'hidden',
        direction: 'rtl',
        fontFamily: "'Cairo', 'Tajawal', system-ui, -apple-system, sans-serif",
        backgroundColor: 'var(--surface-page)',
        color: 'var(--text-primary)',
      }}
    >
      {/* 1. Evaluator Dark Sidebar (Responsive Drawer on mobile, Collapsible on desktop) */}
      <EvaluatorSidebar
        activeScreen={activeScreen}
        onNavigate={handleNavigate}
        hasOpenCompletionRequest={hasOpenCompletionRequest}
        isLocked={isLocked}
        onLogout={onLogout}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
        isMobile={isMobile}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
        isPrincipal={isPrincipal}
        archiveEvaluations={archiveEvaluations}
        selectedArchiveEvalId={selectedArchiveEvalId}
        onSelectArchiveEvaluation={handleSelectArchiveEvaluation}
        standardVersionNumber={schoolInfo?.standardVersion?.versionNumber || null}
      />

      {/* 2. Main Content Area */}
      <div
        style={{
          flex: 1,
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          marginRight: contentMarginRight,
          transition: 'margin-right 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          overflow: 'hidden',
        }}
      >
        <EvaluatorTopBar
          addToast={addToast}
          activeScreen={activeScreen}
          schoolInfo={schoolInfo}
          hasOpenCompletionRequest={hasOpenCompletionRequest}
          onOpenCompletionRequest={() => setActiveScreen('completion-request')}
          onNavigate={handleNavigate}
          isLocked={effectiveReadOnly}
          isMobile={isMobile}
          onOpenMobile={() => setIsMobileOpen(true)}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
          onOpenChangePassword={() => setIsChangePasswordOpen(true)}
          onOpenProfile={() => setIsProfileModalOpen(true)}
          onLogout={() => {
            sessionStorage.removeItem('active_archive_evaluation_id');
            onLogout?.();
          }}
          notifRefreshKey={notifRefreshKey}
          archiveEvaluations={archiveEvaluations}
          selectedArchiveEvalId={selectedArchiveEvalId}
          onSelectArchiveEvaluation={handleSelectArchiveEvaluation}
          isPrincipal={isPrincipal}
        />

        <main style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minWidth: 0 }}>
          {/* Archive Read-Only Banner (IMP-06) */}
          {isArchiveMode && (
            <div
              style={{
                backgroundColor: 'var(--brand-soft)',
                borderBottom: '1px solid var(--brand-border)',
                padding: '10px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                color: 'var(--brand-text)',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <History size={18} color="var(--brand-primary)" />
                <span>
                  وضع استعراض الأرشيف التاريخي: أنت تعرض دورة تقييم سابقة في وضع القراءة فقط (يُحظر التعديل أو الحذف).
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleSelectArchiveEvaluation(null)}
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '5px 14px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                العودة للدورة الحالية النشطة
              </button>
            </div>
          )}

          {/* 1. تنبيه طلب الاستكمال الموحد (يظهر فقط في الشاشات العادية التي لا تعالج الاستكمال ذاتياً لتجنب التكرار والازدواج) */}
          {hasOpenCompletionRequest && !['completion-request', 'dashboard', 'final-review', 'audit-hub'].includes(activeScreen) && (
            <div
              style={{
                backgroundColor: '#FEF2F2',
                borderBottom: '1px solid #FCA5A5',
                padding: '12px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                color: '#991B1B',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertTriangle size={19} color="#DC2626" style={{ flexShrink: 0 }} />
                <span>
                  {isPrincipal
                    ? 'تنبيه إداري: يوجد طلب استكمال شواهد وملاحظات وارد من المشرف الوزاري يتطلب المراجعة والاستيفاء.'
                    : 'يوجد طلب استكمال شواهد وملاحظات وارد من المشرف الوزاري بحاجة إلى معالجتك واستيفاء الشواهد المطلوبة.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleNavigate('completion-request')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#DC2626',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>معالجة طلب الاستكمال</span>
                <ArrowLeft size={14} />
              </button>
            </div>
          )}

          {/* زر العودة المختصر إلى مركز التدقيق والمراجعة الإدارية (يظهر حصرياً عند الانتقال من المركز) */}
          {navigatedFromHub && activeScreen !== 'audit-hub' && (
            <div
              style={{
                position: 'sticky',
                top: 0,
                zIndex: 45,
                backgroundColor: '#0F172A',
                color: '#FFFFFF',
                padding: '10px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                boxShadow: '0 4px 14px rgba(0, 0, 0, 0.2)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    backgroundColor: isPrincipal ? 'var(--brand-primary)' : 'var(--brand-primary)',
                    color: '#FFFFFF',
                    padding: '2px 8px',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  {isPrincipal ? 'بوابة المدير' : 'سجل التدقيق'}
                </span>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>
                  أنت تتصفح تفاصيل منبثقة من {isPrincipal ? 'مركز التدقيق والمراجعة الإدارية' : 'سجل تدقيق ومراجعات المدير'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNavigatedFromHub(false);
                  setActiveScreen('audit-hub');
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: isPrincipal ? 'var(--brand-primary)' : 'var(--brand-primary)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '7px 18px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.25)',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>العودة إلى {isPrincipal ? 'مركز التدقيق والمراجعة' : 'سجل التدقيق والمراجعات'}</span>
                <span style={{ fontSize: '16px' }}>↩</span>
              </button>
            </div>
          )}

          <div key={selectedArchiveEvalId ?? 'current'}>
            <PortalErrorBoundary
              key={activeScreen}
              homeLabel="لوحة التقييم"
              onNavigateHome={() => setActiveScreen('dashboard')}
            >
              <Suspense fallback={<PortalLoader inline />}>
                {renderScreenContent()}
              </Suspense>
            </PortalErrorBoundary>
          </div>
        </main>
      </div>

      {/* Change Password Modal */}
      {isChangePasswordOpen && (
        <Suspense fallback={null}>
          <ChangePasswordModal
            isOpen={isChangePasswordOpen}
            onClose={() => setIsChangePasswordOpen(false)}
            addToast={addToast}
          />
        </Suspense>
      )}

      {/* Profile Modal */}
      {isProfileModalOpen && (
        <Suspense fallback={null}>
          <ProfileModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
            addToast={addToast}
          />
        </Suspense>
      )}

      {/* Global Toast Notification Container */}
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
