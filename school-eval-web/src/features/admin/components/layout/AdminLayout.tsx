import React, { Suspense, lazy, useState, useEffect } from 'react';
import { AdminSidebar } from './AdminSidebar';
import { AdminTopBar } from './AdminTopBar';
import { ToastNotification } from '../common/ToastNotification';
import { useToast } from '../common/useToast';
import { PortalLoader } from '../../../../components/ui/PortalLoader';
import { PortalErrorBoundary } from '../../../../components/ui/PortalErrorBoundary';
import { PORTAL_SCREEN_KEYS } from '../../../../utils/portalScreenStorage';
import { usePortalScreen } from '../../../../utils/usePortalScreen';
import { backupApi } from '../../api/backupApi';
import type { AdminScreen } from '../../types/admin.types';

const AdminDashboard = lazy(() => import('../dashboard/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const UsersManagement = lazy(() => import('../users/UsersManagement').then((m) => ({ default: m.UsersManagement })));
const SchoolsDirectory = lazy(() => import('../schools/SchoolsDirectory').then((m) => ({ default: m.SchoolsDirectory })));
const SecurityAudit = lazy(() => import('../audit/SecurityAudit').then((m) => ({ default: m.SecurityAudit })));
const BackupAndSettings = lazy(() => import('../backup/BackupAndSettings').then((m) => ({ default: m.BackupAndSettings })));
const UniversalNotificationsPage = lazy(() => import('../../../../components/notifications/UniversalNotificationsPage').then((m) => ({ default: m.UniversalNotificationsPage })));
const ChangePasswordModal = lazy(() => import('../../../auth/ChangePasswordModal').then((m) => ({ default: m.ChangePasswordModal })));

interface AdminLayoutProps {
  initialScreen?: AdminScreen;
  routeScreen?: AdminScreen;
  onLogout?: () => void;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  initialScreen = 'dashboard',
  routeScreen,
  onLogout,
}) => {
  const [activeScreen, setActiveScreen] = usePortalScreen<AdminScreen>({
    portal: 'admin',
    storageKey: PORTAL_SCREEN_KEYS.admin,
    initialScreen,
    routeScreen,
  });
  const [isMaintenanceMode, setIsMaintenanceMode] = useState(false);
  const [isTogglingMaintenance, setIsTogglingMaintenance] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const { toasts, addToast, dismissToast } = useToast();

  useEffect(() => {
    let mounted = true;
    backupApi.getSystemSettings().then((res) => {
      if (mounted && res?.data?.maintenanceMode) {
        setIsMaintenanceMode(!!res.data.maintenanceMode.isEnabled);
      }
    }).catch((err) => {
      console.error('Failed to load initial maintenance mode setting', err);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Responsive & Sidebar Collapse state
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

  const handleToggleMaintenance = async () => {
    if (isTogglingMaintenance) return;
    setIsTogglingMaintenance(true);
    try {
      const res = await backupApi.toggleMaintenanceMode();
      const nextState = res?.data?.isEnabled ?? !isMaintenanceMode;
      setIsMaintenanceMode(nextState);
      addToast(
        nextState ? 'warning' : 'info',
        nextState
          ? 'تم تفعيل وضع الصيانة المجدولة: تم تعليق وصول المستخدمين العاديين للنظام'
          : 'تم إلغاء وضع الصيانة: النظام متاح الآن لكافة المدارس والمشرفين'
      );
    } catch {
      addToast('error', 'تعذر تغيير حالة وضع الصيانة، يرجى المحاولة لاحقاً');
    } finally {
      setIsTogglingMaintenance(false);
    }
  };

  const renderScreen = () => {
    switch (activeScreen) {
      case 'dashboard':
        return <AdminDashboard onNavigate={setActiveScreen} addToast={addToast} />;
      case 'users':
        return <UsersManagement onNavigate={setActiveScreen} addToast={addToast} />;
      case 'schools':
        return <SchoolsDirectory onNavigate={setActiveScreen} addToast={addToast} isMobile={isMobile} />;
      case 'audit':
        return <SecurityAudit onNavigate={setActiveScreen} addToast={addToast} />;
      case 'backup':
        return <BackupAndSettings onNavigate={setActiveScreen} addToast={addToast} />;
      case 'notifications':
        return (
          <UniversalNotificationsPage
            portal="admin"
            onNavigate={(screen) => setActiveScreen(screen as AdminScreen)}
          />
        );
      default:
        return <AdminDashboard onNavigate={setActiveScreen} addToast={addToast} />;
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        minHeight: '100vh',
        width: '100%',
        maxWidth: '100vw',
        direction: 'rtl',
        backgroundColor: 'var(--surface-page)',
        fontFamily: "'Cairo', 'Tajawal', system-ui, -apple-system, sans-serif",
        position: 'relative',
        overflowX: 'hidden',
      }}
    >
      {/* Backdrop for Mobile Drawer */}
      {isMobile && isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 9998,
            transition: 'opacity 0.25s ease',
          }}
        />
      )}

      {/* Sidebar: Persistent on Desktop (Expandable/Collapsible), Slide-over Drawer on Mobile */}
      <AdminSidebar
        activeScreen={activeScreen}
        onNavigate={(screen) => {
          setActiveScreen(screen);
          if (isMobile) setIsMobileOpen(false);
        }}
        onLogout={onLogout}
        onOpenChangePassword={() => setIsChangePasswordOpen(true)}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
        isMobile={isMobile}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      {/* Main Content Area */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          marginRight: isMobile ? 0 : isCollapsed ? '76px' : '260px',
          width: isMobile ? '100%' : isCollapsed ? 'calc(100% - 76px)' : 'calc(100% - 260px)',
          transition: 'margin-right 0.25s cubic-bezier(0.4, 0, 0.2, 1), width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        <AdminTopBar
          activeScreen={activeScreen}
          isMaintenanceMode={isMaintenanceMode}
          onToggleMaintenance={handleToggleMaintenance}
          isMobile={isMobile}
          onToggleMobileMenu={() => setIsMobileOpen((prev) => !prev)}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
          onOpenChangePassword={() => setIsChangePasswordOpen(true)}
          addToast={addToast}
          onLogout={onLogout}
        />
        <main
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            maxWidth: '100%',
          }}
        >
          <PortalErrorBoundary
            key={activeScreen}
            homeLabel="لوحة الإدارة"
            onNavigateHome={() => setActiveScreen('dashboard')}
          >
            <Suspense fallback={<PortalLoader inline />}>
              {renderScreen()}
            </Suspense>
          </PortalErrorBoundary>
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

      {/* Global Toast Notifications */}
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
