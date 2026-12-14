import { describe, it, expect } from 'vitest';
import {
  getPortalPath,
  parsePortalRoute,
  resolveAuthorizedRoute,
  resolveNotificationTarget,
} from '../utils/portalRouting';
import type { User } from '../features/auth/types';

function makeUser(overrides: Partial<User>): User {
  return {
    userId: 1,
    username: 'user',
    fullName: 'مستخدم اختبار',
    email: 'user@example.com',
    userType: 'school',
    schoolId: 1,
    status: 'Active',
    roles: [],
    permissions: [],
    ...overrides,
  } as User;
}

describe('portalRouting & Role Route Guard', () => {
  it('redirects /login after authentication to each role default portal path', () => {
    const admin = makeUser({ userType: 'system', roles: [{ roleId: 1, roleName: 'admin', description: 'مسؤول النظام' }] });
    const standards = makeUser({ userType: 'ministry', roles: [{ roleId: 2, roleName: 'ministry_standards_manager', description: 'مدير المعايير' }] });
    const supervisor = makeUser({ userType: 'ministry', roles: [{ roleId: 3, roleName: 'ministry_supervisor', description: 'مشرف وزاري' }] });
    const evaluator = makeUser({
      userType: 'school',
      roles: [{ roleId: 4, roleName: 'school_evaluator', description: 'مقيم جودة' }],
      permissions: ['evaluations.edit'],
    });
    const principal = makeUser({
      userType: 'school',
      roles: [{ roleId: 5, roleName: 'school_principal', description: 'مدير مدرسة' }],
      permissions: ['evaluations.view'],
    });

    expect(resolveAuthorizedRoute('/login', admin).canonicalPath).toBe('/admin/dashboard');
    expect(resolveAuthorizedRoute('/login', standards).canonicalPath).toBe('/standards/versions');
    expect(resolveAuthorizedRoute('/login', supervisor).canonicalPath).toBe('/supervision/dashboard');
    expect(resolveAuthorizedRoute('/login', evaluator).canonicalPath).toBe('/evaluator/dashboard');
    expect(resolveAuthorizedRoute('/login', principal).canonicalPath).toBe('/principal/dashboard');
  });

  it('blocks unauthorized portal access and redirects back to the user authorized portal', () => {
    const evaluator = makeUser({
      userType: 'school',
      roles: [{ roleId: 4, roleName: 'school_evaluator', description: 'مقيم جودة' }],
      permissions: ['evaluations.edit'],
    });
    const principal = makeUser({
      userType: 'school',
      roles: [{ roleId: 5, roleName: 'school_principal', description: 'مدير مدرسة' }],
      permissions: ['evaluations.view'],
    });

    const blockedAdmin = resolveAuthorizedRoute('/admin/users', evaluator);
    expect(blockedAdmin.redirected).toBe(true);
    expect(blockedAdmin.canonicalPath).toBe('/evaluator/dashboard');

    const blockedSupervision = resolveAuthorizedRoute('/supervision/cycles', evaluator);
    expect(blockedSupervision.redirected).toBe(true);
    expect(blockedSupervision.canonicalPath).toBe('/evaluator/dashboard');

    const blockedPrincipalRubric = resolveAuthorizedRoute('/principal/rubric-assessment', principal);
    expect(blockedPrincipalRubric.redirected).toBe(true);
    expect(blockedPrincipalRubric.canonicalPath).toBe('/principal/dashboard');
  });

  it('parses and generates screen paths cleanly for two-way URL synchronization', () => {
    expect(getPortalPath('supervision', 'cycles-list')).toBe('/supervision/cycles');
    expect(getPortalPath('supervision', 'cycles-new')).toBe('/supervision/cycles/new');
    expect(getPortalPath('principal', 'audit-hub')).toBe('/principal/review');

    expect(parsePortalRoute('/supervision/cycles/new')).toEqual({
      portal: 'supervision',
      screen: 'cycles-new',
    });
    expect(parsePortalRoute('/evaluator/reports')).toEqual({
      portal: 'evaluator',
      screen: 'reports',
    });
    expect(parsePortalRoute('/principal/review')).toEqual({
      portal: 'principal',
      screen: 'audit-hub',
    });
  });

  it('maps notification types to valid portal-specific routes and URLs', () => {
    expect(resolveNotificationTarget('evaluator', 'supervisor_memo', 'supervisor_note')).toEqual({
      screen: 'notifications',
      path: '/evaluator/notifications',
    });
    expect(resolveNotificationTarget('evaluator', 'internal_review_note', 'evaluation')).toEqual({
      screen: 'audit-hub',
      path: '/evaluator/audit-hub',
    });
    expect(resolveNotificationTarget('principal', 'completion_requested', 'completion_request')).toEqual({
      screen: 'completion-request',
      path: '/principal/completion-request',
    });
    expect(resolveNotificationTarget('supervision', 'evaluation_submitted', 'evaluation')).toEqual({
      screen: 'submissions',
      path: '/supervision/submissions',
    });
    expect(resolveNotificationTarget('standards', 'version_activated', 'standard_version')).toEqual({
      screen: 'versions',
      path: '/standards/versions',
    });
    expect(resolveNotificationTarget('supervision', 'completion_requested', 'completion_request')).toEqual({
      screen: 'completion-tracker',
      path: '/supervision/completion-tracker',
    });
    expect(parsePortalRoute('/admin/notifications')).toEqual({ portal: 'admin', screen: 'notifications' });
    expect(parsePortalRoute('/standards/notifications')).toEqual({ portal: 'standards', screen: 'notifications' });
    expect(parsePortalRoute('/supervision/notifications')).toEqual({ portal: 'supervision', screen: 'notifications' });
    expect(parsePortalRoute('/supervision/completion-tracker')).toEqual({ portal: 'supervision', screen: 'completion-tracker' });
  });
});
