import React, { Suspense, lazy, useState, useEffect } from 'react';
import { useAuth } from './features/auth/AuthContext';
import { LoginPage } from './features/auth/LoginPage';
import { PortalLoader } from './components/ui/PortalLoader';
import {
  PORTAL_NAVIGATE_EVENT,
  normalizePathname,
  resolveAuthorizedRoute,
  resolveUserPortalAccess,
  syncBrowserPath,
} from './utils/portalRouting';
import type { AdminScreen } from './features/admin/types/admin.types';
import type { EvaluatorScreen } from './features/evaluation/api/evaluationTypes';
import type { StandardsScreenKey } from './features/standards/components/layout/StandardsSidebar';
import type { SupervisionScreenKey } from './features/supervision/api/supervisionTypes';

const ResetPasswordPage = lazy(() => import('./features/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));
const MaintenancePage = lazy(() => import('./components/MaintenancePage').then((m) => ({ default: m.MaintenancePage })));
const AdminLayout = lazy(() => import('./features/admin/components/layout/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const EvaluatorLayout = lazy(() => import('./features/evaluation/components/layout/EvaluatorLayout').then((m) => ({ default: m.EvaluatorLayout })));
const StandardsLayout = lazy(() => import('./features/standards/components/layout/StandardsLayout').then((m) => ({ default: m.StandardsLayout })));
const SupervisionLayout = lazy(() => import('./features/supervision/components/layout/SupervisionLayout').then((m) => ({ default: m.SupervisionLayout })));

export const AppContent: React.FC = () => {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [isMaintenanceMode, setIsMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState<string | undefined>(undefined);
  const [currentPath, setCurrentPath] = useState(() =>
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/login'
  );

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePathname(window.location.pathname));
    };
    const handlePortalNavigate = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      setCurrentPath(
        normalizePathname(customEvent.detail ?? window.location.pathname)
      );
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener(PORTAL_NAVIGATE_EVENT, handlePortalNavigate);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener(PORTAL_NAVIGATE_EVENT, handlePortalNavigate);
    };
  }, []);

  useEffect(() => {
    const handleMaintenance = (e: Event) => {
      const customEvent = e as CustomEvent<{ message?: string }>;
      setIsMaintenanceMode(true);
      if (customEvent.detail?.message) {
        setMaintenanceMessage(customEvent.detail.message);
      }
    };
    window.addEventListener('app:maintenance', handleMaintenance);
    return () => window.removeEventListener('app:maintenance', handleMaintenance);
  }, []);

  // مزامنة رابط /login عند عدم المصادقة وحارس الصلاحيات عند المصادقة
  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      if (currentPath !== '/reset-password' && !currentPath.startsWith('/reset-password') && currentPath !== '/login') {
        syncBrowserPath('/login', 'replace');
      }
      return;
    }

    const resolved = resolveAuthorizedRoute(currentPath, user);
    if (resolved.redirected) {
      syncBrowserPath(resolved.canonicalPath, 'replace');
    }
  }, [isLoading, isAuthenticated, currentPath, user]);

  if (isLoading) {
    return <PortalLoader />;
  }

  if (!isAuthenticated) {
    if (currentPath === '/reset-password' || currentPath.startsWith('/reset-password')) {
      return (
        <Suspense fallback={<PortalLoader />}>
          <ResetPasswordPage
            onNavigateToLogin={() => {
              syncBrowserPath('/login', 'push');
              setCurrentPath('/login');
            }}
          />
        </Suspense>
      );
    }
    return (
      <LoginPage
        onNavigateToReset={(email, token) => {
          const params = new URLSearchParams();
          if (email) params.set('email', email);
          if (token) params.set('token', token);
          const qs = params.toString();
          const targetUrl = `/reset-password${qs ? `?${qs}` : ''}`;
          window.history.pushState({}, '', targetUrl);
          setCurrentPath('/reset-password');
        }}
      />
    );
  }

  const access = resolveUserPortalAccess(user);
  const isAdmin = access.allowedPortals.includes('admin');
  const resolved = resolveAuthorizedRoute(currentPath, user);

  const renderAuthenticatedPortal = () => {
    if (isMaintenanceMode && !isAdmin) {
      return (
        <MaintenancePage
          message={maintenanceMessage}
          onRetry={() => {
            setIsMaintenanceMode(false);
            window.location.reload();
          }}
        />
      );
    }

    switch (resolved.portal) {
      case 'admin':
        return (
          <AdminLayout
            initialScreen={resolved.screen as AdminScreen}
            routeScreen={resolved.screen as AdminScreen}
            onLogout={logout}
          />
        );
      case 'standards':
        return (
          <StandardsLayout
            initialScreen={resolved.screen as StandardsScreenKey}
            routeScreen={resolved.screen as StandardsScreenKey}
            onLogout={logout}
          />
        );
      case 'supervision':
        return (
          <SupervisionLayout
            initialScreen={resolved.screen as SupervisionScreenKey}
            routeScreen={resolved.screen as SupervisionScreenKey}
            onLogout={logout}
          />
        );
      case 'principal':
      case 'evaluator':
      default:
        return (
          <EvaluatorLayout
            initialScreen={resolved.screen as EvaluatorScreen}
            routeScreen={resolved.screen as EvaluatorScreen}
            onLogout={logout}
          />
        );
    }
  };

  return (
    <Suspense fallback={<PortalLoader />}>
      {renderAuthenticatedPortal()}
    </Suspense>
  );
};
