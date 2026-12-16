import React from 'react';
import type { EvaluatorScreen } from '../../api/evaluationTypes';
import { UniversalNotificationsPage } from '../../../../components/notifications/UniversalNotificationsPage';
import { parsePortalRoute, resolveUserPortalAccess } from '../../../../utils/portalRouting';
import { useAuth } from '../../../auth/AuthContext';

interface NotificationsCenterProps {
  onNavigate: (screen: EvaluatorScreen, param?: number) => void;
  onNotificationsChanged?: () => void;
}

export const NotificationsCenter: React.FC<NotificationsCenterProps> = ({
  onNavigate,
  onNotificationsChanged,
}) => {
  const { user } = useAuth();
  const parsed = typeof window !== 'undefined' ? parsePortalRoute(window.location.pathname) : null;
  const portal = parsed?.portal ?? resolveUserPortalAccess(user).primaryPortal;

  return (
    <UniversalNotificationsPage
      portal={portal}
      onNavigate={(screen, entityId) => onNavigate(screen as EvaluatorScreen, entityId)}
      onNotificationsChanged={onNotificationsChanged}
    />
  );
};
