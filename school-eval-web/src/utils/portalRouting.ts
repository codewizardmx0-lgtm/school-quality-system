import type { User } from '../features/auth/types';
import type { AdminScreen } from '../features/admin/types/admin.types';
import type { EvaluatorScreen } from '../features/evaluation/api/evaluationTypes';
import type { StandardsScreenKey } from '../features/standards/components/layout/StandardsSidebar';
import type { SupervisionScreenKey } from '../features/supervision/api/supervisionTypes';

export type PortalKind = 'admin' | 'standards' | 'supervision' | 'principal' | 'evaluator';

export interface ParsedPortalRoute {
  portal: PortalKind;
  screen: string;
}

const ADMIN_SCREEN_PATHS: Record<AdminScreen, string> = {
  dashboard: '/admin/dashboard',
  users: '/admin/users',
  schools: '/admin/schools',
  audit: '/admin/audit',
  backup: '/admin/backup',
  notifications: '/admin/notifications',
};

const STANDARDS_SCREEN_PATHS: Record<StandardsScreenKey, string> = {
  versions: '/standards/versions',
  workspace: '/standards/workspace',
  'diff-log': '/standards/diff-log',
  tree: '/standards/tree',
  weights: '/standards/weights',
  'audit-lock': '/standards/audit-lock',
  notifications: '/standards/notifications',
};

const SUPERVISION_SCREEN_PATHS: Record<SupervisionScreenKey, string> = {
  dashboard: '/supervision/dashboard',
  'cycles-list': '/supervision/cycles',
  'cycles-new': '/supervision/cycles/new',
  'completion-tracker': '/supervision/completion-tracker',
  submissions: '/supervision/submissions',
  'completion-requests': '/supervision/completion-requests',
  'tracking-log': '/supervision/tracking-log',
  reports: '/supervision/reports',
  historical: '/supervision/historical',
  notifications: '/supervision/notifications',
};

const EVALUATOR_SCREEN_PATHS: Record<EvaluatorScreen, string> = {
  dashboard: '/evaluator/dashboard',
  'standards-tree': '/evaluator/standards-tree',
  'rubric-assessment': '/evaluator/rubric-assessment',
  evidences: '/evaluator/evidences',
  'ai-assistant': '/evaluator/ai-assistant',
  'improvement-plan': '/evaluator/improvement-plan',
  'audit-hub': '/evaluator/audit-hub',
  'final-review': '/evaluator/final-review',
  'completion-request': '/evaluator/completion-request',
  notifications: '/evaluator/notifications',
  reports: '/evaluator/reports',
  historical: '/evaluator/historical',
};

const PRINCIPAL_ALLOWED_SCREENS: readonly EvaluatorScreen[] = [
  'dashboard',
  'standards-tree',
  'evidences',
  'ai-assistant',
  'improvement-plan',
  'audit-hub',
  'final-review',
  'completion-request',
  'notifications',
  'reports',
  'historical',
];

const PRINCIPAL_SCREEN_PATHS: Record<Exclude<EvaluatorScreen, 'rubric-assessment'>, string> = {
  dashboard: '/principal/dashboard',
  'standards-tree': '/principal/standards-tree',
  evidences: '/principal/evidences',
  'ai-assistant': '/principal/ai-assistant',
  'improvement-plan': '/principal/improvement-plan',
  'audit-hub': '/principal/review',
  'final-review': '/principal/final-review',
  'completion-request': '/principal/completion-request',
  notifications: '/principal/notifications',
  reports: '/principal/reports',
  historical: '/principal/historical',
};

export function normalizePathname(pathname: string): string {
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

export function getPortalPath(portal: PortalKind, screen: string): string {
  switch (portal) {
    case 'admin':
      return ADMIN_SCREEN_PATHS[screen as AdminScreen] ?? '/admin/dashboard';
    case 'standards':
      return STANDARDS_SCREEN_PATHS[screen as StandardsScreenKey] ?? '/standards/versions';
    case 'supervision':
      return SUPERVISION_SCREEN_PATHS[screen as SupervisionScreenKey] ?? '/supervision/dashboard';
    case 'principal':
      if (screen === 'rubric-assessment') return '/principal/dashboard';
      return PRINCIPAL_SCREEN_PATHS[screen as Exclude<EvaluatorScreen, 'rubric-assessment'>] ?? '/principal/dashboard';
    case 'evaluator':
      return EVALUATOR_SCREEN_PATHS[screen as EvaluatorScreen] ?? '/evaluator/dashboard';
  }
}

export function getDefaultPortalScreen(portal: PortalKind): string {
  return portal === 'standards' ? 'versions' : 'dashboard';
}

export function parsePortalRoute(pathname: string): ParsedPortalRoute | null {
  const path = normalizePathname(pathname);

  if (path === '/admin' || path.startsWith('/admin/')) {
    const sub = path.slice('/admin'.length);
    if (sub === '' || sub === '/dashboard') return { portal: 'admin', screen: 'dashboard' };
    if (sub === '/users') return { portal: 'admin', screen: 'users' };
    if (sub === '/schools') return { portal: 'admin', screen: 'schools' };
    if (sub === '/audit') return { portal: 'admin', screen: 'audit' };
    if (sub === '/backup') return { portal: 'admin', screen: 'backup' };
    if (sub === '/notifications') return { portal: 'admin', screen: 'notifications' };
    return { portal: 'admin', screen: 'dashboard' };
  }

  if (path === '/standards' || path.startsWith('/standards/')) {
    const sub = path.slice('/standards'.length);
    if (sub === '' || sub === '/versions') return { portal: 'standards', screen: 'versions' };
    if (sub === '/workspace') return { portal: 'standards', screen: 'workspace' };
    if (sub === '/diff-log') return { portal: 'standards', screen: 'diff-log' };
    if (sub === '/tree' || sub === '/standards-tree') return { portal: 'standards', screen: 'tree' };
    if (sub === '/weights' || sub === '/rubrics') return { portal: 'standards', screen: 'weights' };
    if (sub === '/audit-lock' || sub === '/lock' || sub === '/audit') return { portal: 'standards', screen: 'audit-lock' };
    if (sub === '/notifications') return { portal: 'standards', screen: 'notifications' };
    return { portal: 'standards', screen: 'versions' };
  }

  if (path === '/supervision' || path.startsWith('/supervision/')) {
    const sub = path.slice('/supervision'.length);
    if (sub === '' || sub === '/dashboard') return { portal: 'supervision', screen: 'dashboard' };
    if (sub === '/cycles/new' || sub === '/cycles-new') return { portal: 'supervision', screen: 'cycles-new' };
    if (sub === '/cycles' || sub === '/cycles-list') return { portal: 'supervision', screen: 'cycles-list' };
    if (sub === '/completion-tracker') return { portal: 'supervision', screen: 'completion-tracker' };
    if (sub === '/submissions' || sub === '/review') return { portal: 'supervision', screen: 'submissions' };
    if (sub === '/completion-requests' || sub === '/completion') return { portal: 'supervision', screen: 'completion-requests' };
    if (sub === '/tracking-log' || sub === '/tracking') return { portal: 'supervision', screen: 'tracking-log' };
    if (sub === '/reports') return { portal: 'supervision', screen: 'reports' };
    if (sub === '/historical') return { portal: 'supervision', screen: 'historical' };
    if (sub === '/notifications') return { portal: 'supervision', screen: 'notifications' };
    return { portal: 'supervision', screen: 'dashboard' };
  }

  if (path === '/principal' || path.startsWith('/principal/')) {
    const sub = path.slice('/principal'.length);
    if (sub === '' || sub === '/dashboard') return { portal: 'principal', screen: 'dashboard' };
    if (sub === '/review' || sub === '/audit-hub') return { portal: 'principal', screen: 'audit-hub' };
    if (sub === '/final-review') return { portal: 'principal', screen: 'final-review' };
    if (sub === '/standards-tree') return { portal: 'principal', screen: 'standards-tree' };
    if (sub === '/evidences') return { portal: 'principal', screen: 'evidences' };
    if (sub === '/ai-assistant' || sub === '/ai') return { portal: 'principal', screen: 'ai-assistant' };
    if (sub === '/improvement-plan' || sub === '/plan') return { portal: 'principal', screen: 'improvement-plan' };
    if (sub === '/completion-request' || sub === '/completion') return { portal: 'principal', screen: 'completion-request' };
    if (sub === '/notifications') return { portal: 'principal', screen: 'notifications' };
    if (sub === '/reports') return { portal: 'principal', screen: 'reports' };
    if (sub === '/historical' || sub === '/trend') return { portal: 'principal', screen: 'historical' };
    return { portal: 'principal', screen: 'dashboard' };
  }

  if (path === '/evaluator' || path.startsWith('/evaluator/') || path === '/school' || path.startsWith('/school/')) {
    const prefix = path.startsWith('/evaluator') ? '/evaluator' : '/school';
    const sub = path.slice(prefix.length);
    if (sub === '' || sub === '/dashboard') return { portal: 'evaluator', screen: 'dashboard' };
    if (sub === '/standards-tree') return { portal: 'evaluator', screen: 'standards-tree' };
    if (sub === '/rubric-assessment' || sub === '/rubric' || sub === '/assessment') {
      return { portal: 'evaluator', screen: 'rubric-assessment' };
    }
    if (sub === '/evidences') return { portal: 'evaluator', screen: 'evidences' };
    if (sub === '/ai-assistant' || sub === '/ai') return { portal: 'evaluator', screen: 'ai-assistant' };
    if (sub === '/improvement-plan' || sub === '/plan') return { portal: 'evaluator', screen: 'improvement-plan' };
    if (sub === '/audit-hub') return { portal: 'evaluator', screen: 'audit-hub' };
    if (sub === '/final-review' || sub === '/review' || sub === '/final') {
      return { portal: 'evaluator', screen: 'final-review' };
    }
    if (sub === '/completion-request' || sub === '/completion') {
      return { portal: 'evaluator', screen: 'completion-request' };
    }
    if (sub === '/notifications') return { portal: 'evaluator', screen: 'notifications' };
    if (sub === '/reports') return { portal: 'evaluator', screen: 'reports' };
    if (sub === '/historical' || sub === '/trend') return { portal: 'evaluator', screen: 'historical' };
    return { portal: 'evaluator', screen: 'dashboard' };
  }

  return null;
}

export interface UserPortalAccess {
  primaryPortal: PortalKind;
  allowedPortals: PortalKind[];
}

export function resolveUserPortalAccess(user: User | null): UserPortalAccess {
  const isAdmin = Boolean(
    user?.roles?.some((r) => r.roleName === 'admin' || r.roleName === 'مسؤول النظام')
  );
  const isStandardsManager = Boolean(
    user?.roles?.some((r) => r.roleName === 'ministry_standards_manager') ||
    user?.permissions?.includes('standards.manage')
  );
  const isMinistrySupervisor = Boolean(
    user?.roles?.some((r) => r.roleName === 'ministry_supervisor') ||
    user?.permissions?.includes('supervision.view') ||
    user?.permissions?.includes('supervision.review') ||
    user?.permissions?.includes('submissions.review')
  );
  const isSchoolUser = Boolean(
    user?.userType === 'school' ||
    user?.roles?.some((r) => r.roleName === 'school_evaluator' || r.roleName === 'school_principal')
  );
  const isPrincipal = Boolean(
    user?.roles?.some((r) => r.roleName === 'school_principal') ||
    (isSchoolUser && !user?.permissions?.includes('evaluations.edit'))
  );
  const isEvaluator = Boolean(isSchoolUser && !isPrincipal);

  const allowedPortals: PortalKind[] = [];
  if (isStandardsManager) allowedPortals.push('standards');
  if (isAdmin) allowedPortals.push('admin');
  if (isMinistrySupervisor) allowedPortals.push('supervision');
  if (isPrincipal) allowedPortals.push('principal');
  if (isEvaluator) allowedPortals.push('evaluator');

  let primaryPortal: PortalKind = 'evaluator';
  if (isStandardsManager) primaryPortal = 'standards';
  else if (isAdmin) primaryPortal = 'admin';
  else if (isSchoolUser) primaryPortal = isPrincipal ? 'principal' : 'evaluator';
  else if (isMinistrySupervisor) primaryPortal = 'supervision';

  return { primaryPortal, allowedPortals };
}

export function isRouteAllowedForUser(
  parsed: ParsedPortalRoute | null,
  access: UserPortalAccess
): boolean {
  if (!parsed) return false;
  if (!access.allowedPortals.includes(parsed.portal)) return false;
  if (parsed.portal === 'principal') {
    return PRINCIPAL_ALLOWED_SCREENS.includes(parsed.screen as EvaluatorScreen);
  }
  return true;
}

export function resolveAuthorizedRoute(
  pathname: string,
  user: User | null
): { portal: PortalKind; screen: string; canonicalPath: string; redirected: boolean } {
  const access = resolveUserPortalAccess(user);
  const parsed = parsePortalRoute(pathname);

  if (parsed && isRouteAllowedForUser(parsed, access)) {
    const canonicalPath = getPortalPath(parsed.portal, parsed.screen);
    return {
      portal: parsed.portal,
      screen: parsed.screen,
      canonicalPath,
      redirected: normalizePathname(pathname) !== canonicalPath,
    };
  }

  const defaultScreen = getDefaultPortalScreen(access.primaryPortal);
  const canonicalPath = getPortalPath(access.primaryPortal, defaultScreen);
  return {
    portal: access.primaryPortal,
    screen: defaultScreen,
    canonicalPath,
    redirected: true,
  };
}

export const PORTAL_NAVIGATE_EVENT = 'app:portal-navigate';

export function syncBrowserPath(
  targetPath: string,
  mode: 'push' | 'replace' = 'push'
): void {
  if (typeof window === 'undefined') return;
  const [rawPathname, rawSearch] = targetPath.split('?');
  const normalizedTarget = normalizePathname(rawPathname || '/');
  const nextSearch = rawSearch ? `?${rawSearch}` : '';
  const currentPath = normalizePathname(window.location.pathname);
  const currentSearch = window.location.search || '';

  if (currentPath === normalizedTarget && (!nextSearch || currentSearch === nextSearch)) {
    return;
  }

  const nextUrl = `${normalizedTarget}${nextSearch}`;
  if (mode === 'replace') {
    window.history.replaceState({}, '', nextUrl);
  } else {
    window.history.pushState({}, '', nextUrl);
  }
  window.dispatchEvent(new CustomEvent<string>(PORTAL_NAVIGATE_EVENT, { detail: normalizedTarget }));
}

export function resolveNotificationTarget(
  portal: PortalKind,
  type: string,
  relatedEntityType?: string
): { screen: string; path: string } {
  const normalizedType = (type || '').toLowerCase();
  const normalizedEntity = (relatedEntityType || '').toLowerCase();

  let screen: string;
  if (portal === 'supervision') {
    if (normalizedType.includes('completion') || normalizedEntity === 'completion_request') {
      screen = 'completion-tracker';
    } else if (
      normalizedType === 'evaluation_submitted' ||
      normalizedType === 'submission_reviewed' ||
      normalizedType === 'evaluation_initiated' ||
      normalizedType === 'resubmission'
    ) {
      screen = 'submissions';
    } else if (normalizedType === 'supervisor_memo' || normalizedEntity === 'supervisor_note') {
      screen = 'tracking-log';
    } else if (normalizedType === 'cycle_launched' || normalizedEntity === 'evaluation_cycle') {
      screen = 'cycles-list';
    } else {
      screen = 'dashboard';
    }
  } else if (portal === 'standards') {
    screen = 'versions';
  } else if (portal === 'admin') {
    screen = normalizedType === 'security_alert' ? 'audit' : 'dashboard';
  } else {
    // evaluator & principal
    if (normalizedType.includes('completion') || normalizedEntity === 'completion_request') {
      screen = 'completion-request';
    } else if (normalizedType === 'supervisor_memo' || normalizedEntity === 'supervisor_note') {
      screen = 'notifications';
    } else if (normalizedType === 'internal_review_note') {
      screen = 'audit-hub';
    } else if (normalizedType === 'submission_reviewed' || normalizedType === 'evaluation_submitted') {
      screen = 'final-review';
    } else if (normalizedType === 'version_activated' || normalizedEntity === 'standard_version') {
      screen = 'standards-tree';
    } else if (normalizedType.includes('improvement') || normalizedType.includes('action')) {
      screen = 'improvement-plan';
    } else {
      screen = 'dashboard';
    }
  }

  return {
    screen,
    path: getPortalPath(portal, screen),
  };
}
