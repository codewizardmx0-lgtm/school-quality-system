/**
 * Component: StandardsTopBar
 * الشريط العلوي الموحد الثابت (68px) لقطاع المعايير والمرجعية
 * متوافق تماماً مع UI_STANDARDS (§1 و §3 و §7):
 * - الارتفاع: 68px تماماً ثابت
 * - مسار التتبع يبدأ بـ «منصة ارتقاء»
 * - شارة الإصدار الرسمي المعتمد الحاكم للدورات
 * - كبسولة المستخدم التفاعلية مع قائمة الإجراءات (الملف الشخصي، تغيير كلمة المرور، تسجيل الخروج)
 * - ربط حقيقي بالمودالات وسياق المصادقة useAuth
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronLeft,
  ShieldCheck,
  ChevronDown,
  User as UserIcon,
  KeyRound,
  LogOut,
  Bell,
  Menu,
} from 'lucide-react';
import type { StandardsScreenKey } from './StandardsSidebar';
import { useAuth } from '../../../../hooks/useAuth';
import { ProfileModal } from '../../../auth/ProfileModal';
import { ChangePasswordModal } from '../../../auth/ChangePasswordModal';
import { ConfirmationDialog } from '../../../admin/components/common/ConfirmationDialog';
import { ToastNotification } from '../../../admin/components/common/ToastNotification';
import { useToast } from '../../../admin/components/common/useToast';
import { UniversalNotificationsDrawer } from '../../../../components/notifications/UniversalNotificationsDrawer';
import { NOTIFICATIONS_UPDATED_EVENT } from '../../../../hooks/useNotifications';
import { getPortalPath, syncBrowserPath } from '../../../../utils/portalRouting';
import { ColorModeToggle } from '../../../../components/ui/ColorModeToggle';
import { get } from '../../../../api/apiClient';

interface StandardsTopBarProps {
  activeScreen: StandardsScreenKey;
  activeVersionNo?: string;
  onNavigateHome?: () => void;
  isMobile?: boolean;
  onToggleMobileMenu?: () => void;
  onLogout?: () => void;
}

const screenTitles: Record<StandardsScreenKey, string> = {
  versions: 'سجل وثائق المعايير الوطنية',
  workspace: 'بيئة عمل وتطوير الإصدار المعياري الموحدة',
  'diff-log': 'سجل الفروقات والتدقيق الوزاري وقفل الإقرار',
  tree: 'بناء وهيكلة الشجرة المعيارية والمؤشرات',
  weights: 'معايرة الأوزان وسلالم التقدير',
  'audit-lock': 'تدقيق الفروقات وقفل الإقرار المعياري',
  notifications: 'سجل الإشعارات والتنبيهات',
};

export const StandardsTopBar: React.FC<StandardsTopBarProps> = ({
  activeScreen,
  activeVersionNo,
  onNavigateHome,
  isMobile = false,
  onToggleMobileMenu,
  onLogout,
}) => {
  const { user, logout } = useAuth();
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isNotificationsDrawerOpen, setIsNotificationsDrawerOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const { toasts, addToast, dismissToast } = useToast();
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch and sync unread notifications count
  useEffect(() => {
    let isMounted = true;
    get<{ unreadCount: number }>('/notifications/unread-count')
      .then((res) => {
        if (isMounted && res?.data?.unreadCount !== undefined) {
          setUnreadCount(res.data.unreadCount);
        }
      })
      .catch(() => {});

    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<{ unreadCount?: number }>;
      if (typeof custom.detail?.unreadCount === 'number') {
        setUnreadCount(custom.detail.unreadCount);
      }
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSync);
    return () => {
      isMounted = false;
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSync);
    };
  }, [isNotificationsDrawerOpen]);

  const handleLogout = () => {
    setIsMenuOpen(false);
    setIsLogoutConfirmOpen(true);
  };

  const displayName = user?.fullName || user?.username || 'مدير المعايير';
  const roleName = user?.roles?.[0]?.description || 'مسؤول إدارة المعايير والمؤشرات';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('.') || 'د.خ';

  return (
    <>
      <header
        className="std-topbar-fixed"
        style={{
          height: '68px',
          minHeight: '68px',
          maxHeight: '68px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: isMobile ? '0 12px' : '0 20px',
          backgroundColor: 'var(--surface-card)',
          borderBottom: '1px solid var(--surface-border-light)',
          flexShrink: 0,
          zIndex: 40,
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
          gap: '12px',
        }}
      >
        {/* 1. Breadcrumbs + Mobile Menu Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', minWidth: 0, flex: 1, overflow: 'hidden', whiteSpace: 'nowrap' }}>
          {isMobile && onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              title="فتح القائمة الجانبية"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '38px',
                height: '38px',
                borderRadius: '8px',
                border: '1px solid #E2E8F0',
                backgroundColor: '#F8FAFC',
                color: '#1E293B',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <Menu size={20} />
            </button>
          )}

          {!isMobile && (
            <>
              <button
                type="button"
                onClick={onNavigateHome}
                style={{
                  fontWeight: 700,
                  color: '#1E293B',
                  cursor: 'pointer',
                  border: 'none',
                  background: 'none',
                  padding: 0,
                  flexShrink: 0,
                }}
              >
                منصة ارتقاء
              </button>
              <ChevronLeft size={14} color="#94A3B8" className="topbar-hide-compact" style={{ flexShrink: 0 }} />
              <span className="topbar-hide-compact" style={{ color: '#64748B', fontWeight: 500, flexShrink: 0 }}>إدارة المعايير والمؤشرات</span>
              <ChevronLeft size={14} color="#94A3B8" style={{ flexShrink: 0 }} />
            </>
          )}
          <span style={{ fontWeight: 700, color: 'var(--brand-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{screenTitles[activeScreen]}</span>
        </div>

        {/* 2. Right Side: Official Version Pill & User Capsule */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
          {/* Active Official Version Pill */}
          {activeVersionNo && (
            <div
              className="topbar-hide-compact"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                borderRadius: '9999px',
                backgroundColor: 'var(--sem-success-bg)',
                border: '1px solid var(--sem-success-border)',
                fontSize: '12px',
                fontWeight: 700,
                color: 'var(--sem-success-text)',
                whiteSpace: 'nowrap',
              }}
            >
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--sem-success-icon)',
                  display: 'inline-block',
                }}
              />
              <ShieldCheck size={15} color="var(--sem-success-icon)" />
              <span>إصدار نافذ ({activeVersionNo})</span>
            </div>
          )}

          <ColorModeToggle />

          {/* Notification Bell Button */}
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
            title={unreadCount > 0 ? `لديك ${unreadCount} إشعار غير مقروء` : 'مركز التنبيهات'}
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
            {unreadCount > 0 && (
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
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* User Capsule with Interactive Dropdown Menu */}
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '5px 12px 5px 6px',
                backgroundColor: isMenuOpen ? '#F1F5F9' : '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: '9999px',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              title="خيارات الحساب الشخصي"
            >
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: 'var(--brand-gradient)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '12px',
                  boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.2)',
                  flexShrink: 0,
                }}
              >
                {initials}
              </div>
              {!isMobile && (
                <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'right', maxWidth: '150px', overflow: 'hidden' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#1E293B', lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {displayName}
                  </span>
                  <span title={roleName} style={{ fontSize: '10px', fontWeight: 500, color: '#64748B', lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {roleName}
                  </span>
                </div>
              )}
              <ChevronDown
                size={14}
                style={{
                  color: '#94A3B8',
                  transform: isMenuOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.2s ease',
                  marginRight: '2px',
                }}
              />
            </button>

            {/* Dropdown Menu */}
            {isMenuOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  left: 0,
                  width: '210px',
                  backgroundColor: '#FFFFFF',
                  borderRadius: '14px',
                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)',
                  border: '1px solid #E2E8F0',
                  padding: '6px',
                  zIndex: 50,
                  direction: 'rtl',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    setIsProfileOpen(true);
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '9px 12px',
                    borderRadius: '9px',
                    fontSize: '12px',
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
                  <UserIcon size={15} color="#D97706" />
                  <span>ملفي الشخصي</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    setIsChangePasswordOpen(true);
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '9px 12px',
                    borderRadius: '9px',
                    fontSize: '12px',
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

                <div style={{ height: '1px', backgroundColor: '#E2E8F0', margin: '4px 0' }} />

                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '9px 12px',
                    borderRadius: '9px',
                    fontSize: '12px',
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
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Profile Modal */}
      {isProfileOpen && (
        <ProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          addToast={addToast}
        />
      )}

      {/* Change Password Modal */}
      {isChangePasswordOpen && (
        <ChangePasswordModal
          isOpen={isChangePasswordOpen}
          onClose={() => setIsChangePasswordOpen(false)}
          addToast={addToast}
        />
      )}

      {/* Confirmation Dialog for Logout */}
      {isLogoutConfirmOpen && (
        <ConfirmationDialog
          isOpen={isLogoutConfirmOpen}
          title="تأكيد تسجيل الخروج"
          message="هل أنت متأكد من رغبتك في تسجيل الخروج من منصة ارتقاء لإدارة المعايير؟"
          confirmLabel="نعم، تسجيل الخروج"
          cancelLabel="إلغاء"
          variant="danger"
          onConfirm={async () => {
            setIsLogoutConfirmOpen(false);
            if (onLogout) {
              onLogout();
            } else {
              await logout();
            }
          }}
          onCancel={() => setIsLogoutConfirmOpen(false)}
        />
      )}

      {/* Universal Notifications Drawer (FE-GAP-10) */}
      <UniversalNotificationsDrawer
        isOpen={isNotificationsDrawerOpen}
        onClose={() => setIsNotificationsDrawerOpen(false)}
        onNavigate={(screen) => syncBrowserPath(getPortalPath('standards', screen), 'push')}
      />
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};
