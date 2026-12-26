/**
 * Component: SupervisionSidebar
 * القائمة الجانبية المظلمة الثابتة (#0B0F19) لبوابة المشرف الوزاري
 * متوافقة مع معايير UI_STANDARDS (§1 و §2):
 * - العرض: 260px موسع، 76px مصغر مع منع التفاف النصوص (white-space: nowrap)
 * - نصوص قصيرة أقل من 18 حرفاً لتفادي المشاكل على تكبير 125%-150% DPI
 * - تذييل متزن: حالة المنظومة متصلة ومستقرة + شارة وثيقة المعايير الوطنية v2.1
 * - إزالة أي تكرار لملف المستخدم من التذييل
 */

import React from 'react';
import {
  LayoutDashboard,
  Calendar,
  FileCheck2,
  FileEdit,
  ClipboardList,
  BarChart3,
  History,
  ChevronLeft,
  ChevronRight,
  Building2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { SupervisionScreenKey } from '../../api/supervisionTypes';

interface SupervisionSidebarProps {
  activeScreen: SupervisionScreenKey;
  onSelectScreen: (screen: SupervisionScreenKey) => void;
  selectedSchoolName?: string;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobile?: boolean;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  standardVersionNo?: string;
}

interface NavItemConfig {
  key: SupervisionScreenKey;
  label: string;
  badge?: string;
  icon: React.ComponentType<{ size?: number; color?: string; style?: React.CSSProperties }>;
}

// القسم 1: المتابعة المركزية وإدارة الدورات (نطاق الإشراف العام)
const centralNavItems: NavItemConfig[] = [
  { key: 'dashboard', label: 'لوحة المتابعة', icon: LayoutDashboard },
  { key: 'cycles-list', label: 'إدارة الدورات التقييمية', icon: Calendar },
  { key: 'reports', label: 'التقارير والتحليل', icon: BarChart3 },
  { key: 'completion-tracker', label: 'متابعة طلبات الاستكمال', icon: FileEdit },
];

// القسم 2: ملفات المدارس الفردية (متابعة مدرسة محددة)
const schoolNavItems: NavItemConfig[] = [
  { key: 'submissions', label: 'استلام ومراجعة', icon: FileCheck2 },
  { key: 'completion-requests', label: 'طلبات الاستكمال', icon: FileEdit },
  { key: 'tracking-log', label: 'سجل إجراءات المتابعة', icon: ClipboardList },
  { key: 'historical', label: 'المقارنة التاريخية', icon: History },
];

export const SupervisionSidebar: React.FC<SupervisionSidebarProps> = ({
  activeScreen,
  onSelectScreen,
  selectedSchoolName = 'لم تُحدد مدرسة بعد',
  isCollapsed = false,
  onToggleCollapse,
  isMobile = false,
  isMobileOpen = false,
  onCloseMobile,
  standardVersionNo,
}) => {
  const sidebarWidth = isMobile ? '280px' : isCollapsed ? '76px' : '260px';

  const sidebarStyle: React.CSSProperties = isMobile
    ? {
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: 'min(280px, 85vw)',
        maxWidth: '85vw',
        backgroundColor: '#0B0F19',
        borderLeft: '1px solid #1E293B',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 9999,
        transform: isMobileOpen ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        boxShadow: isMobileOpen ? '-4px 0 24px rgba(0, 0, 0, 0.5)' : 'none',
        color: '#CBD5E1',
        userSelect: 'none',
      }
    : {
        width: sidebarWidth,
        minWidth: sidebarWidth,
        maxWidth: sidebarWidth,
        height: '100vh',
        maxHeight: '100vh',
        backgroundColor: '#0B0F19',
        borderLeft: '1px solid #1E293B',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        zIndex: 50,
        position: 'relative',
        color: '#CBD5E1',
        transition: 'width 0.25s cubic-bezier(0.16, 1, 0.3, 1), min-width 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        userSelect: 'none',
      };

  return (
    <aside style={sidebarStyle}>
      {/* 1. Header: Platform Short Name & Authority Badge */}
      <div
        style={{
          height: '68px',
          padding: '0 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid #1E293B',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', overflow: 'hidden' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              backgroundColor: '#FFFFFF',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '3px',
              flexShrink: 0,
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
            }}
          >
            <img
              src="/erteqa-mark.png"
              alt="شعار منصة ارتقاء"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>

          {(!isCollapsed || isMobile) && (
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <div
                style={{
                  fontSize: '15px',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  letterSpacing: '-0.3px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                منصة ارتقاء
              </div>
              <div
                style={{
                  fontSize: '11px',
                  color: 'var(--brand-on-dark)',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                المشرف الوزاري
              </div>
            </div>
          )}
        </div>

        {/* Mobile Close Button or Desktop Collapse Toggle */}
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            title="إغلاق القائمة"
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: '#1E293B',
              color: '#94A3B8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              border: 'none',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        ) : (
          onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? 'توسيع القائمة' : 'طي القائمة'}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                backgroundColor: '#1E293B',
                color: '#94A3B8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                border: 'none',
                flexShrink: 0,
              }}
            >
              {isCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
            </button>
          )
        )}
      </div>

      {/* 2. Navigation Items (Divided into 2 Logical Sections) */}
      <nav
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '16px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        {/* عنوان القسم 1: المتابعة المركزية وإدارة الدورات */}
        {!isCollapsed && (
          <div style={{ padding: '0 6px 4px', fontSize: '10.5px', fontWeight: 800, color: '#64748B', letterSpacing: '0.3px' }}>
            المتابعة المركزية والدورات
          </div>
        )}

        {centralNavItems.map((item) => {
          const isActive =
            item.key === 'cycles-list'
              ? activeScreen === 'cycles-list' || activeScreen === 'cycles-new'
              : activeScreen === item.key;
          const Icon = item.icon;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectScreen(item.key);
                if (isMobile && onCloseMobile) {
                  onCloseMobile();
                }
              }}
              title={isCollapsed && !isMobile ? item.label : undefined}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: isCollapsed ? 'center' : 'space-between',
                gap: '12px',
                padding: isCollapsed ? '10px 0' : '9px 12px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: isActive ? 700 : 500,
                color: isActive ? 'var(--brand-on-dark)' : '#94A3B8',
                backgroundColor: isActive ? 'var(--brand-on-dark-bg)' : 'transparent',
                cursor: 'pointer',
                border: isActive ? '1px solid var(--brand-on-dark-border)' : '1px solid transparent',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = '#1E293B';
                  e.currentTarget.style.color = '#F8FAFC';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.color = '#94A3B8';
                }
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <Icon size={18} color={isActive ? 'var(--brand-on-dark)' : '#94A3B8'} />
                {!isCollapsed && (
                  <span
                    style={{
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {item.label}
                  </span>
                )}
              </div>

              {!isCollapsed && item.badge && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: '999px',
                    backgroundColor: isActive ? 'rgba(255, 255, 255, 0.2)' : '#1E293B',
                    color: isActive ? '#FFFFFF' : 'var(--brand-on-dark)',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        {/* فاصل وعنوان القسم 2: ملفات المدارس الفردية */}
        {!isCollapsed ? (
          <div style={{ margin: '14px 4px 6px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <div style={{ height: '1px', backgroundColor: '#1E293B', marginBottom: '4px' }} />
            <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748B', letterSpacing: '0.3px' }}>
              متابعة مدرسة محددة
            </span>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 8px',
                backgroundColor: '#0F172A',
                border: '1px solid #1E293B',
                borderRadius: '8px',
                fontSize: '11px',
                color: 'var(--brand-on-dark)',
                overflow: 'hidden',
              }}
              title={`المدرسة النشطة حالياً: ${selectedSchoolName}`}
            >
              <Building2 size={13} style={{ flexShrink: 0, color: 'var(--brand-on-dark)' }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700 }}>
                {selectedSchoolName}
              </span>
            </div>
          </div>
        ) : (
          <div style={{ height: '1px', backgroundColor: '#1E293B', margin: '10px 4px' }} />
        )}

        {schoolNavItems.map((item) => {
          const isActive = activeScreen === item.key;
          const Icon = item.icon;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onSelectScreen(item.key);
                if (isMobile && onCloseMobile) {
                  onCloseMobile();
                }
              }}
              title={isCollapsed && !isMobile ? item.label : undefined}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: isCollapsed ? 'center' : 'space-between',
                gap: '12px',
                padding: isCollapsed ? '10px 0' : '9px 12px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: isActive ? 700 : 500,
                color: isActive ? 'var(--brand-on-dark)' : '#94A3B8',
                backgroundColor: isActive ? 'var(--brand-on-dark-bg)' : 'transparent',
                cursor: 'pointer',
                border: isActive ? '1px solid var(--brand-on-dark-border)' : '1px solid transparent',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = '#1E293B';
                  e.currentTarget.style.color = '#F8FAFC';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.color = '#94A3B8';
                }
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <Icon size={18} color={isActive ? 'var(--brand-on-dark)' : '#94A3B8'} />
                {!isCollapsed && (
                  <span
                    style={{
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {item.label}
                  </span>
                )}
              </div>

              {!isCollapsed && item.badge && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: '999px',
                    backgroundColor: isActive ? 'rgba(255, 255, 255, 0.2)' : '#1E293B',
                    color: isActive ? '#FFFFFF' : 'var(--brand-on-dark)',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 3. Balanced Footer (§2): Status Widget + Active Version Pill */}
      <div
        style={{
          padding: isCollapsed ? '12px 8px' : '14px 16px',
          borderTop: '1px solid #1E293B',
          backgroundColor: '#070B14',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          flexShrink: 0,
        }}
      >
        {/* Glowing system status widget */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'flex-start',
            gap: '8px',
          }}
          title="المنظومة متصلة ومستقرة"
        >
          <span
            style={{
              position: 'relative',
              display: 'flex',
              height: '8px',
              width: '8px',
            }}
          >
            <span
              style={{
                position: 'absolute',
                display: 'inline-flex',
                height: '100%',
                width: '100%',
                borderRadius: '50%',
                backgroundColor: 'var(--brand-primary)',
                opacity: 0.75,
                animation: 'ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite',
              }}
            />
            <span
              style={{
                position: 'relative',
                display: 'inline-flex',
                borderRadius: '50%',
                height: '8px',
                width: '8px',
                backgroundColor: 'var(--brand-primary)',
              }}
            />
          </span>

          {(!isCollapsed || isMobile) && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: 'var(--brand-primary)',
                whiteSpace: 'nowrap',
              }}
            >
              المنظومة متصلة ومستقرة
            </span>
          )}
        </div>

        {/* Active standards version pill (dynamic version) */}
        {(!isCollapsed || isMobile) ? (
          <div
            title={`وثيقة المعايير الوطنية ${standardVersionNo || '2026.1'}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              backgroundColor: '#1E293B',
              borderRadius: '8px',
              border: '1px solid #334155',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={14} color="#60A5FA" />
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--brand-border)',
                  whiteSpace: 'nowrap',
                }}
              >
                وثيقة المعايير الوطنية
              </span>
            </div>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 800,
                color: '#FFFFFF',
                backgroundColor: 'var(--brand-primary)',
                padding: '1px 6px',
                borderRadius: '4px',
              }}
            >
              {standardVersionNo || '2026.1'}
            </span>
          </div>
        ) : (
          <div
            title={`وثيقة المعايير الوطنية ${standardVersionNo || '2026.1'}`}
            style={{
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <span
              style={{
                fontSize: '10px',
                fontWeight: 800,
                color: 'var(--brand-border)',
                backgroundColor: '#1E293B',
                padding: '2px 5px',
                borderRadius: '4px',
              }}
            >
              {standardVersionNo ? (standardVersionNo.startsWith('v') ? standardVersionNo : `v${standardVersionNo}`) : 'v2026.1'}
            </span>
          </div>
        )}
      </div>
    </aside>
  );
};
