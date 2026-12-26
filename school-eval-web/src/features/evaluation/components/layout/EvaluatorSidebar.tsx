import React from 'react';
import type { EvaluatorScreen, EvaluationCycleArchiveItem } from '../../api/evaluationTypes';
import {
  LayoutDashboard,
  ClipboardList,
  FolderLock,
  Target,
  FileCheck2,
  AlertCircle,
  Bell,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Lock,
  X,
  Lightbulb,
  Archive,
  BarChart3,
  ClipboardCheck,
  Calendar,
} from 'lucide-react';
import { SYSTEM_SHORT_NAME } from '../../../../constants/systemConstants';
import { useAuth } from '../../../auth/AuthContext';

interface EvaluatorSidebarProps {
  activeScreen: EvaluatorScreen;
  onNavigate: (screen: EvaluatorScreen) => void;
  hasOpenCompletionRequest?: boolean;
  isLocked?: boolean;
  onLogout?: () => void;
  onOpenProfile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobile?: boolean;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  isPrincipal?: boolean;
  archiveEvaluations?: EvaluationCycleArchiveItem[];
  selectedArchiveEvalId?: number | null;
  onSelectArchiveEvaluation?: (evalId: number | null) => void;
  standardVersionNumber?: string | null;
}

export const EvaluatorSidebar: React.FC<EvaluatorSidebarProps> = ({
  activeScreen,
  onNavigate,
  hasOpenCompletionRequest = false,
  isLocked = false,
  isCollapsed = false,
  onToggleCollapse,
  isMobile = false,
  isMobileOpen = false,
  onCloseMobile,
  isPrincipal: isPrincipalProp,
  archiveEvaluations = [],
  selectedArchiveEvalId = null,
  onSelectArchiveEvaluation,
  standardVersionNumber = null,
}) => {
  const { user, hasPermission } = useAuth();
  const isPrincipal = isPrincipalProp !== undefined
    ? isPrincipalProp
    : (user?.roles?.some((r) => r.roleName === 'school_principal') || (!hasPermission('evaluations.edit') && user?.userType === 'school'));
  const isArchiveMode = selectedArchiveEvalId !== null;

  interface NavItem {
    id: EvaluatorScreen;
    label: string;
    icon: React.ReactNode;
    badge?: string;
    badgeColor?: string;
  }

  interface NavSection {
    title: string;
    items: NavItem[];
  }

  const allNavSections: NavSection[] = [
    {
      title: isPrincipal ? 'الملاحظة الإدارية والمعايير' : '1. الرصد والتقييم الذاتي',
      items: [
        {
          id: 'dashboard',
          label: isPrincipal ? 'لوحة المتابعة الإدارية' : 'لوحة التحكم',
          icon: <LayoutDashboard size={19} />,
        },
        {
          id: 'standards-tree',
          label: isArchiveMode
            ? 'أرشيف المعايير والنتائج'
            : isPrincipal
            ? 'دليل واستعراض المعايير'
            : 'دليل وتقييم المعايير',
          icon: <ClipboardList size={19} />,
        },
        {
          id: 'evidences',
          label: isArchiveMode ? 'أرشيف الشواهد' : 'مستودع الشواهد',
          icon: <FolderLock size={19} />,
        },
      ],
    },
    {
      title: isPrincipal ? 'متابعة خطط التحسين' : '2. التحسين والتطوير',
      items: [
        {
          id: 'ai-assistant',
          label: 'مقترحات ومبادرات AI',
          icon: <Lightbulb size={19} />,
        },
        {
          id: 'improvement-plan',
          label: isPrincipal ? 'متابعة خطة التحسين' : 'خطة التحسين المدرسية',
          icon: <Target size={19} />,
        },
      ],
    },
    {
      title: isPrincipal ? 'الإقرار الداخلي والحوكمة' : '3. المراجعة والإقرار',
      items: [
        {
          id: 'audit-hub',
          label: isPrincipal ? 'مركز التدقيق والمراجعة' : 'سجل تدقيق ومراجعات المدير',
          icon: <ClipboardCheck size={19} />,
        },
        {
          id: 'final-review',
          label: isArchiveMode
            ? 'ملخص الختم والنتائج'
            : isPrincipal
            ? 'المراجعة الداخلية (اختياري)'
            : 'المراجعة والختم',
          icon: <FileCheck2 size={19} />,
          badge: !isArchiveMode ? (isLocked ? 'مختوم' : isPrincipal ? 'اختياري' : undefined) : undefined,
          badgeColor: isLocked ? 'var(--brand-primary)' : '#D97706',
        },
        {
          id: 'completion-request',
          label: 'طلبات الاستكمال الوزارية',
          icon: <AlertCircle size={19} />,
          badge: hasOpenCompletionRequest ? 'تنبيه' : undefined,
          badgeColor: '#DC2626',
        },
      ],
    },
    {
      title: isPrincipal ? 'التقارير والمخرجات التنفيذية' : '4. المخرجات وسجل الإشعارات',
      items: [
        {
          id: 'reports',
          label: 'مركز التقارير',
          icon: <Archive size={19} />,
        },
        {
          id: 'historical',
          label: 'مقارنة الأداء التاريخي',
          icon: <BarChart3 size={19} />,
        },
        {
          id: 'notifications',
          label: 'مركز التنبيهات',
          icon: <Bell size={19} />,
        },
      ],
    },
  ];

  const archiveHiddenIds: EvaluatorScreen[] = [
    'ai-assistant',
    'improvement-plan',
    'audit-hub',
    'completion-request',
  ];

  const navSections = isArchiveMode
    ? allNavSections
        .map((sec) => ({
          ...sec,
          items: sec.items.filter((it) => !archiveHiddenIds.includes(it.id)),
        }))
        .filter((sec) => sec.items.length > 0)
    : allNavSections;

  const sidebarWidth = isMobile ? '280px' : isCollapsed ? '76px' : '260px';

  const sidebarStyle: React.CSSProperties = isMobile
    ? {
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: '280px',
        backgroundColor: '#0B0F19',
        color: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 9999,
        transform: isMobileOpen ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        boxShadow: isMobileOpen ? '-4px 0 24px rgba(0, 0, 0, 0.5)' : 'none',
        fontFamily: "'Cairo', 'Tajawal', system-ui, -apple-system, sans-serif",
      }
    : {
        width: sidebarWidth,
        backgroundColor: '#0B0F19',
        color: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        position: 'fixed',
        top: 0,
        bottom: 0,
        right: 0,
        zIndex: 30,
        borderLeft: '1px solid #1E293B',
        fontFamily: "'Cairo', 'Tajawal', system-ui, -apple-system, sans-serif",
        transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        overflowX: 'hidden',
      };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobile && isMobileOpen && (
        <div
          onClick={onCloseMobile}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(6px)',
            zIndex: 9998,
            transition: 'opacity 0.3s ease',
          }}
        />
      )}

      <aside className="evaluator-sidebar" style={sidebarStyle}>
        {/* 1. Brand Header */}
        <div
          style={{
            padding: isCollapsed && !isMobile ? '20px 12px' : '20px',
            borderBottom: '1px solid #1E293B',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsed && !isMobile ? 'center' : 'space-between',
            gap: '12px',
            minHeight: '68px',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: '#FFFFFF',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '3px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
                flexShrink: 0,
              }}
            >
              <img
                src="/erteqa-mark.png"
                alt="شعار منصة ارتقاء"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>

            {(!isCollapsed || isMobile) && (
              <div style={{ overflow: 'hidden' }}>
                <div style={{ fontSize: '15px', fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.3px', whiteSpace: 'nowrap' }}>
                  {SYSTEM_SHORT_NAME}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--brand-on-dark)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                  {isPrincipal ? 'بوابة مدير المدرسة' : 'بوابة التقييم والتحسين'}
                </div>
              </div>
            )}
          </div>

          {/* Close button for Mobile Drawer */}
          {isMobile && (
            <button
              onClick={onCloseMobile}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94A3B8',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '8px',
              }}
            >
              <X size={20} />
            </button>
          )}

          {/* Desktop Collapse Toggle */}
          {!isMobile && !isCollapsed && onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              title="طي القائمة الجانبية"
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid #1E293B',
                color: '#94A3B8',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '8px',
              }}
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>

        {/* Cycle Switcher directly below Portal Header */}
        {(!isCollapsed || isMobile) ? (
          <div
            style={{
              margin: '12px 12px 2px',
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: isArchiveMode ? 'var(--brand-on-dark-bg)' : '#0F172A',
              border: isArchiveMode ? '1px solid var(--brand-on-dark-border)' : '1px solid #1E293B',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, color: '#94A3B8' }}>
                <Calendar size={13} color={isArchiveMode ? 'var(--brand-on-dark)' : '#94A3B8'} />
                <span>الدورة التقييمية</span>
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '1px 7px',
                  borderRadius: '999px',
                  backgroundColor: isArchiveMode ? 'rgba(245, 158, 11, 0.2)' : 'rgba(16, 185, 129, 0.16)',
                  color: isArchiveMode ? '#FBBF24' : '#34D399',
                }}
              >
                {isArchiveMode ? 'أرشيف' : 'نشطة'}
              </span>
            </div>

            {archiveEvaluations.length > 0 && onSelectArchiveEvaluation ? (
              <select
                aria-label="اختيار الدورة التقييمية"
                value={selectedArchiveEvalId ? String(selectedArchiveEvalId) : ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onSelectArchiveEvaluation(val ? Number(val) : null);
                }}
                style={{
                  width: '100%',
                  backgroundColor: '#0B0F19',
                  color: '#F8FAFC',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="">
                  الدورة الحالية ({archiveEvaluations[0]?.academicYear || 'النشطة'})
                </option>
                {archiveEvaluations.slice(1).map((ev) => (
                  <option key={ev.evaluationId} value={String(ev.evaluationId)}>
                    أرشيف {ev.academicYear} ({ev.evaluationStatus})
                  </option>
                ))}
              </select>
            ) : (
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#E2E8F0' }}>
                الدورة التقييمية الحالية
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '10px' }}>
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isArchiveMode ? 'استعراض أرشيف دورة سابقة — اضغط للتوسيع' : 'الدورة التقييمية الحالية — اضغط للتوسيع'}
              style={{
                width: '40px',
                height: '36px',
                borderRadius: '8px',
                border: isArchiveMode ? '1px solid var(--brand-on-dark-border)' : '1px solid #1E293B',
                backgroundColor: isArchiveMode ? 'var(--brand-on-dark-bg)' : '#0F172A',
                color: isArchiveMode ? 'var(--brand-on-dark)' : '#94A3B8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Calendar size={16} />
            </button>
          </div>
        )}

        {/* Lock indicator if applicable */}
        {isLocked && (
          <div
            style={{
              margin: isCollapsed && !isMobile ? '8px 6px 0' : '12px 14px 0',
              padding: isCollapsed && !isMobile ? '8px 4px' : '8px 12px',
              borderRadius: '8px',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: isCollapsed && !isMobile ? 'center' : 'flex-start',
              gap: '8px',
            }}
            title={isCollapsed && !isMobile ? 'الملف مقفل (للقراءة فقط)' : undefined}
          >
            <Lock size={15} color="#EF4444" />
            {(!isCollapsed || isMobile) && (
              <div style={{ fontSize: '11.5px', color: '#FCA5A5', fontWeight: 600, whiteSpace: 'nowrap' }}>
                الملف مقفل (للقراءة فقط)
              </div>
            )}
          </div>
        )}

        {/* 2. Navigation Items */}
        <nav
          className="hide-scrollbar"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: isCollapsed && !isMobile ? '12px 6px' : '14px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {navSections.map((section, sIdx) => (
            <div key={section.title} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {(!isCollapsed || isMobile) ? (
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    color: '#64748B',
                    padding: '8px 10px 4px',
                    letterSpacing: '0.3px',
                    borderTop: sIdx > 0 ? '1px solid rgba(255, 255, 255, 0.06)' : 'none',
                    marginTop: sIdx > 0 ? '4px' : '0',
                  }}
                >
                  {section.title}
                </div>
              ) : sIdx > 0 ? (
                <div style={{ height: '1px', backgroundColor: 'rgba(255, 255, 255, 0.08)', margin: '6px 8px' }} />
              ) : null}

              {section.items.map((item) => {
                const isActive = item.id === 'standards-tree'
                  ? (activeScreen === 'standards-tree' || activeScreen === 'rubric-assessment')
                  : activeScreen === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      if (isMobile && onCloseMobile) {
                        onCloseMobile();
                      }
                    }}
                    title={isCollapsed && !isMobile ? item.label : undefined}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: isCollapsed && !isMobile ? 'center' : 'space-between',
                      width: '100%',
                      padding: isCollapsed && !isMobile ? '10px 0' : '9px 12px',
                      borderRadius: '10px',
                      backgroundColor: isActive ? 'var(--brand-on-dark-bg)' : 'transparent',
                      color: isActive ? 'var(--brand-on-dark)' : '#94A3B8',
                      border: isActive ? '1px solid var(--brand-on-dark-border)' : '1px solid transparent',
                      cursor: 'pointer',
                      transition: 'all 0.18s ease',
                      textAlign: 'right',
                      boxSizing: 'border-box',
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.backgroundColor = '#131A29';
                        e.currentTarget.style.color = '#F1F5F9';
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
                      <span style={{ color: isActive ? 'var(--brand-primary)' : '#64748B', flexShrink: 0 }}>{item.icon}</span>
                      {(!isCollapsed || isMobile) && (
                        <span
                          style={{
                            fontSize: '13px',
                            fontWeight: isActive ? 700 : 500,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {item.label}
                        </span>
                      )}
                    </div>

                    {(!isCollapsed || isMobile) && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                        {item.badge && (
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: '12px',
                              backgroundColor: item.badgeColor || 'var(--brand-primary)',
                              color: '#FFFFFF',
                            }}
                          >
                            {item.badge}
                          </span>
                        )}
                        {isActive && <ChevronLeft size={15} color="var(--brand-primary)" />}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Expand toggle when collapsed */}
        {!isMobile && isCollapsed && onToggleCollapse && (
          <div style={{ padding: '8px', borderTop: '1px solid #1E293B', display: 'flex', justifyContent: 'center' }}>
            <button
              onClick={onToggleCollapse}
              title="توسيع القائمة الجانبية"
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid #1E293B',
                color: '#94A3B8',
                cursor: 'pointer',
                padding: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '8px',
                width: '100%',
              }}
            >
              <ChevronLeft size={16} />
            </button>
          </div>
        )}

        {/* 3. Footer Balanced Identity (UI_STANDARDS.md §2.5) */}
        <div
          style={{
            marginTop: 'auto',
            flexShrink: 0,
            padding: isCollapsed && !isMobile ? '12px 6px' : '14px',
            borderTop: '1px solid #1E293B',
            backgroundColor: '#080C14',
          }}
        >
          {isCollapsed && !isMobile ? (
            <div
              title={`${SYSTEM_SHORT_NAME} • بوابة التقييم الذاتي متصلة ومستقرة`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span
                style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--brand-primary)',
                  boxShadow: '0 0 8px var(--brand-soft)',
                }}
              />
              <span style={{ fontSize: '0.62rem', color: '#64748B', fontWeight: 700 }}>v1.0</span>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  padding: '4px 6px',
                  marginBottom: '8px',
                  color: '#94A3B8',
                  fontSize: '11px',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={user?.school?.schoolName || 'المدرسة'}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  🏫 {user?.school?.schoolName || 'المدرسة المسجلة'}
                </span>
                {standardVersionNumber && (() => {
                  const versionLabel = standardVersionNumber.startsWith('v')
                    ? standardVersionNumber
                    : `v${standardVersionNumber}`;
                  return (
                    <span
                      style={{
                        fontSize: '10px',
                        padding: '1px 6px',
                        borderRadius: '999px',
                        backgroundColor: '#1E293B',
                        color: '#CBD5E1',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                      title={`وثيقة المعايير المعتمدة: ${versionLabel}`}
                    >
                      {versionLabel}
                    </span>
                  );
                })()}
              </div>

              {/* Glowing System Status Indicator */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 10px',
                  borderRadius: '8px',
                  backgroundColor: 'rgba(30, 41, 59, 0.5)',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#CBD5E1',
                }}
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--brand-primary)',
                    boxShadow: '0 0 8px var(--brand-primary)',
                    display: 'inline-block',
                  }}
                />
                <span style={{ whiteSpace: 'nowrap' }}>المنظومة متصلة ومستقرة</span>
                <span
                  style={{
                    marginRight: 'auto',
                    fontSize: '9px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    backgroundColor: '#0F172A',
                    color: '#94A3B8',
                    fontWeight: 700,
                  }}
                >
                  v1.0
                </span>
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  );
};
