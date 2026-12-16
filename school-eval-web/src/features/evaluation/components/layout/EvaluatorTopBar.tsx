import React, { useState, useEffect, useRef } from 'react';
import type { EvaluatorSchoolInfo, EvaluatorScreen, EvaluationCycleArchiveItem } from '../../api/evaluationTypes';
import {
  Bell,
  Menu,
  KeyRound,
  LogOut,
  ChevronLeft,
  ChevronDown,
  User as UserIcon,
} from 'lucide-react';
import { SYSTEM_SHORT_NAME } from '../../../../constants/systemConstants';
import { evaluatorApi } from '../../api/evaluatorApi';
import { useAuth } from '../../../auth/AuthContext';
import { ConfirmationDialog } from '../../../admin/components/common/ConfirmationDialog';
import { UniversalNotificationsDrawer } from '../../../../components/notifications/UniversalNotificationsDrawer';
import { NOTIFICATIONS_UPDATED_EVENT } from '../../../../hooks/useNotifications';
import { ColorModeToggle } from '../../../../components/ui/ColorModeToggle';

interface EvaluatorTopBarProps {
  activeScreen: EvaluatorScreen;
  schoolInfo?: EvaluatorSchoolInfo | null;
  hasOpenCompletionRequest?: boolean;
  onOpenCompletionRequest?: () => void;
  onNavigate: (screen: EvaluatorScreen, param?: number, fromHub?: boolean) => void;
  isLocked?: boolean;
  isMobile?: boolean;
  onOpenMobile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onOpenChangePassword?: () => void;
  onOpenProfile?: () => void;
  onLogout?: () => void;
  notifRefreshKey?: number;
  addToast?: (type: 'error' | 'success' | 'warning' | 'info', message: string, duration?: number) => void;
  archiveEvaluations?: EvaluationCycleArchiveItem[];
  selectedArchiveEvalId?: number | null;
  onSelectArchiveEvaluation?: (evalId: number | null) => void;
  isPrincipal?: boolean;
}

export const EvaluatorTopBar: React.FC<EvaluatorTopBarProps> = ({
  activeScreen,
  schoolInfo,
  hasOpenCompletionRequest: _hasOpenCompletionRequest = false,
  onOpenCompletionRequest: _onOpenCompletionRequest,
  onNavigate,
  isLocked: _isLocked = false,
  isMobile = false,
  onOpenMobile,
  onOpenChangePassword,
  onOpenProfile,
  onLogout,
  notifRefreshKey = 0,
  addToast: _addToast,
  archiveEvaluations: _archiveEvaluations = [],
  selectedArchiveEvalId: _selectedArchiveEvalId = null,
  onSelectArchiveEvaluation: _onSelectArchiveEvaluation,
  isPrincipal = false,
}) => {
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(0);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isNotificationsDrawerOpen, setIsNotificationsDrawerOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close user menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const { user: authUser } = useAuth();
  const displayName = authUser?.fullName || authUser?.username || schoolInfo?.currentEvaluator || 'مقيّم المدرسة';
  const roleObj = authUser?.roles?.[0];
  const roleNameMap: Record<string, string> = {
    admin: 'مدير النظام المركزي',
    school_evaluator: 'مقيّم المدرسة',
    school_principal: 'مدير المدرسة',
    ministry_standards_manager: 'مسؤول إدارة المعايير',
    ministry_supervisor: 'المشرف الوزاري',
  };
  const displayRole = roleObj
    ? (roleNameMap[roleObj.roleName] || roleObj.description || roleObj.roleName)
    : 'مقيّم المدرسة';

  const userInitials = displayName
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0])
    .join('') || 'مق';

  useEffect(() => {
    evaluatorApi.getUnreadNotificationsCount()
      .then((count) => setUnreadNotificationsCount(count))
      .catch(() => {});

    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<{ unreadCount?: number }>;
      if (typeof custom.detail?.unreadCount === 'number') {
        setUnreadNotificationsCount(custom.detail.unreadCount);
      }
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSync);
    return () => window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSync);
  }, [notifRefreshKey, isNotificationsDrawerOpen]);

  const getScreenTitle = (screen: EvaluatorScreen) => {
    switch (screen) {
      case 'dashboard':
        return isPrincipal ? 'لوحة المتابعة الإدارية والتقدم' : 'لوحة تحكم التقييم والتقدم';
      case 'standards-tree':
        return isPrincipal ? 'دليل واستعراض المعايير والمؤشرات' : 'شجرة المعايير والمؤشرات الوطنية';
      case 'rubric-assessment':
        return isPrincipal ? 'استعراض رصد التقديرات وأدلة التحقق' : 'استمارة رصد التقديرات وأدلة التحقق';
      case 'evidences':
        return 'مستودع الشواهد والأدلة الميدانية';
      case 'ai-assistant':
        return 'تحليل الفجوات والمساعد الذكي (AI)';
      case 'improvement-plan':
        return isPrincipal ? 'متابعة خطة التحسين والتطوير المدرسي' : 'خطة التحسين والتطوير المدرسي';
      case 'audit-hub':
        return isPrincipal ? 'مركز التدقيق والمراجعة الإدارية الشاملة' : 'سجل تدقيق ومراجعات مدير المدرسة';
      case 'final-review':
        return isPrincipal ? 'المراجعة والإقرار الداخلي لمدير المدرسة' : 'المراجعة الداخلية والختم الرقمي';
      case 'completion-request':
        return 'معالجة طلب استكمال المشرف الوزاري';
      case 'reports':
        return 'مركز التقارير وحزم الوثائق الرسمية';
      case 'historical':
        return 'مقارنة الأداء التاريخي ومسار التطور';
      case 'notifications':
        return 'مركز الإشعارات والتنبيهات';
      default:
        return isPrincipal ? 'بوابة مدير المدرسة' : 'بوابة التقييم الذاتي';
    }
  };

  return (
    <header
      style={{
        backgroundColor: 'var(--surface-card)',
        borderBottom: '1px solid var(--surface-border-light)',
        padding: '0 20px',
        position: 'sticky',
        top: 0,
        zIndex: 20,
      }}
    >
      {/* Main TopBar Content - Standard 68px height (UI_STANDARDS.md §3.1) */}
      <div
        style={{
          height: '68px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        {/* Right (RTL Start): Mobile Hamburger + Breadcrumb & Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1, overflow: 'hidden' }}>
          {/* Mobile Hamburger Drawer Button */}
          {isMobile && onOpenMobile && (
            <button
              onClick={onOpenMobile}
              title="فتح القائمة الجانبية"
              style={{
                background: 'transparent',
                border: '1px solid #E2E8F0',
                borderRadius: '8px',
                padding: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              <Menu size={20} />
            </button>
          )}

          <div style={{ minWidth: 0 }}>
            {/* Breadcrumb with SYSTEM_SHORT_NAME */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#94A3B8', fontWeight: 600 }}>
              <span>{SYSTEM_SHORT_NAME}</span>
              <ChevronLeft size={12} />
              <span>{isPrincipal ? 'بوابة مدير المدرسة' : 'بوابة التقييم'}</span>
            </div>

            <h1
              style={{
                fontSize: '16px',
                fontWeight: 800,
                color: '#0F172A',
                margin: '2px 0 0 0',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {getScreenTitle(activeScreen)}
            </h1>
          </div>
        </div>

        {/* Left (RTL End): Color Mode Toggle, Notifications Bell & User Capsule */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <ColorModeToggle />

          {/* Notifications Bell */}
          <button
            type="button"
            onClick={() => setIsNotificationsDrawerOpen(true)}
            style={{
              position: 'relative',
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--surface-border-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              transition: 'all 0.15s ease',
            }}
            title="مركز التنبيهات والإشعارات"
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--brand-soft)';
              e.currentTarget.style.color = 'var(--brand-primary)';
              e.currentTarget.style.borderColor = 'var(--brand-border)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--surface-subtle)';
              e.currentTarget.style.color = 'var(--text-muted)';
              e.currentTarget.style.borderColor = 'var(--surface-border-light)';
            }}
          >
            <Bell size={18} />
            {unreadNotificationsCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: '-3px',
                  right: '-3px',
                  minWidth: '18px',
                  height: '18px',
                  padding: '0 4px',
                  borderRadius: '999px',
                  backgroundColor: '#EF4444',
                  color: '#FFFFFF',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 4px rgba(239, 68, 68, 0.4)',
                  border: '2px solid #FFFFFF',
                  boxSizing: 'border-box',
                }}
              >
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* User Profile Capsule with Dropdown Menu (UI_STANDARDS.md §7.1) */}
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setIsUserMenuOpen((prev) => !prev)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '4px 10px 4px 6px',
                borderRadius: '10px',
                backgroundColor: isUserMenuOpen ? '#F1F5F9' : '#F8FAFC',
                border: '1px solid #E2E8F0',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              title="خيارات الحساب الشخصي"
            >
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--brand-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '12px',
                  boxShadow: isPrincipal
                    ? 'var(--brand-glow)'
                    : 'var(--brand-glow)',
                  flexShrink: 0,
                }}
              >
                {userInitials}
              </div>
              <div className="hidden sm:block" style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A', lineHeight: 1.25 }}>
                  {displayName}
                </div>
                <div style={{ fontSize: '10px', color: '#64748B', fontWeight: 500 }}>
                  {displayRole}
                </div>
              </div>
              <ChevronDown
                size={14}
                style={{
                  color: '#94A3B8',
                  transform: isUserMenuOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.2s ease',
                  marginRight: '2px',
                }}
              />
            </button>

            {/* Dropdown Menu */}
            {isUserMenuOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  left: 0,
                  width: '210px',
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)',
                  border: '1px solid #E2E8F0',
                  padding: '6px',
                  zIndex: 50,
                  direction: 'rtl',
                }}
              >
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onOpenProfile();
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      color: '#334155',
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      textAlign: 'right',
                      transition: 'background 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F8FAFC')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                  >
                    <UserIcon size={15} color="var(--brand-primary)" />
                    <span>ملفي الشخصي</span>
                  </button>
                )}

                {onOpenChangePassword && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onOpenChangePassword();
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      color: '#334155',
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      textAlign: 'right',
                      transition: 'background 0.15s ease',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F8FAFC')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                  >
                    <KeyRound size={15} color="#64748B" />
                    <span>تغيير كلمة المرور</span>
                  </button>
                )}

                {onLogout && (
                  <>
                    <div style={{ height: '1px', backgroundColor: '#F1F5F9', margin: '4px 0' }} />
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        setIsLogoutConfirmOpen(true);
                      }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        color: '#DC2626',
                        border: 'none',
                        background: 'none',
                        cursor: 'pointer',
                        textAlign: 'right',
                        transition: 'background 0.15s ease',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#FEF2F2')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <LogOut size={15} color="#DC2626" />
                      <span>تسجيل الخروج</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Dialog for Logout */}
      {isLogoutConfirmOpen && (
        <ConfirmationDialog
          isOpen={isLogoutConfirmOpen}
          title="تأكيد تسجيل الخروج"
          message="هل أنت متأكد من رغبتك في تسجيل الخروج من منصة ارتقاء للتقييم الذاتي والتحسين المدرسي؟"
          confirmLabel="نعم، تسجيل الخروج"
          cancelLabel="إلغاء"
          variant="danger"
          onConfirm={() => {
            setIsLogoutConfirmOpen(false);
            onLogout?.();
          }}
          onCancel={() => setIsLogoutConfirmOpen(false)}
        />
      )}

      {/* Universal Notifications Drawer (FE-GAP-10) */}
      <UniversalNotificationsDrawer
        isOpen={isNotificationsDrawerOpen}
        onClose={() => setIsNotificationsDrawerOpen(false)}
        onNavigate={(screen, param) => onNavigate(screen as EvaluatorScreen, typeof param === 'number' ? param : undefined)}
      />
    </header>
  );
};
