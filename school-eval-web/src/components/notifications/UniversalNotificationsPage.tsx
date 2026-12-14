import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  Target,
  CheckCheck,
  ShieldAlert,
  ArrowLeft,
  Inbox,
  FileEdit,
  Calendar,
  FileCheck2,
  Sparkles,
} from 'lucide-react';
import { useNotifications, type AppNotificationItem } from '../../hooks/useNotifications';
import { UnifiedTabs } from '../ui/UnifiedTabs';
import { UnifiedFilterSortBar } from '../ui/UnifiedFilterSortBar';
import { resolveNotificationTarget, type PortalKind } from '../../utils/portalRouting';

interface UniversalNotificationsPageProps {
  portal: PortalKind;
  onNavigate?: (screen: string, relatedEntityId?: number) => void;
  onNotificationsChanged?: () => void;
}

type NotificationCategory = 'all' | 'completion' | 'supervision' | 'improvement' | 'standards' | 'security';

const formatNotificationDate = (dateStr?: string): string => {
  if (!dateStr) return 'مؤخراً';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('ar-YE', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return dateStr;
  }
};

/**
 * صفحة سجل الإشعارات الكاملة الموحدة عبر جميع البوابات الخمس.
 * تدعم استقبال ?notificationId=... لتمييز الإشعار المحدد من الدرج المنزلق وعرض تفاصيله فورياً.
 */
export const UniversalNotificationsPage: React.FC<UniversalNotificationsPageProps> = ({
  portal,
  onNavigate,
  onNotificationsChanged,
}) => {
  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  const [category, setCategory] = useState<NotificationCategory>('all');
  const [selectedReadFilter, setSelectedReadFilter] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortKey, setSortKey] = useState<string>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [highlightedId, setHighlightedId] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('notificationId');
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  });

  const itemRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    const syncFromUrl = () => {
      const raw = new URLSearchParams(window.location.search).get('notificationId');
      const parsed = raw ? Number(raw) : NaN;
      setHighlightedId(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('app:portal-navigate', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('app:portal-navigate', syncFromUrl);
    };
  }, []);

  // تمييز الإشعار المحدد في الرابط وتوسيمه كمقروء وتمريره لمجال الرؤية
  useEffect(() => {
    if (!highlightedId || notifications.length === 0) return;
    const targetItem = notifications.find((n) => n.notificationId === highlightedId);
    if (targetItem && !targetItem.isRead) {
      void markAsRead(targetItem.notificationId).then(() => {
        onNotificationsChanged?.();
      });
    }
    const el = itemRefs.current[highlightedId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedId, notifications, markAsRead, onNotificationsChanged]);

  const classifyNotification = (item: AppNotificationItem): NotificationCategory => {
    const t = (item.type || '').toLowerCase();
    const ent = (item.relatedEntityType || '').toLowerCase();
    if (t.includes('completion') || ent === 'completion_request') return 'completion';
    if (t === 'supervisor_memo' || ent === 'supervisor_note' || t === 'internal_review_note' || t === 'submission_reviewed' || t === 'evaluation_submitted' || t === 'evaluation_initiated' || t === 'cycle_launched') {
      return 'supervision';
    }
    if (t.includes('action') || t.includes('improvement') || t.includes('plan')) return 'improvement';
    if (t === 'version_activated' || ent === 'standard_version') return 'standards';
    if (t === 'security_alert') return 'security';
    return 'supervision';
  };

  const getIcon = (item: AppNotificationItem) => {
    const t = (item.type || '').toLowerCase();
    if (t.includes('completion')) return <FileEdit size={18} color="#D97706" />;
    if (t === 'supervisor_memo' || t === 'internal_review_note') return <BookOpen size={18} color="var(--brand-primary)" />;
    if (t === 'cycle_launched') return <Calendar size={18} color="var(--brand-primary)" />;
    if (t === 'version_activated') return <Sparkles size={18} color="var(--brand-primary)" />;
    if (t === 'security_alert') return <ShieldAlert size={18} color="#DC2626" />;
    if (t.includes('improvement') || t.includes('action')) return <Target size={18} color="var(--brand-primary)" />;
    return <FileCheck2 size={18} color="var(--brand-primary)" />;
  };

  const counts = useMemo(() => ({
    all: notifications.length,
    completion: notifications.filter((n) => classifyNotification(n) === 'completion').length,
    supervision: notifications.filter((n) => classifyNotification(n) === 'supervision').length,
    improvement: notifications.filter((n) => classifyNotification(n) === 'improvement').length,
    standards: notifications.filter((n) => classifyNotification(n) === 'standards').length,
    security: notifications.filter((n) => classifyNotification(n) === 'security').length,
  }), [notifications]);

  const filteredAndSorted = useMemo(() => {
    const list = notifications.filter((n) => {
      if (category !== 'all' && classifyNotification(n) !== category) return false;
      if (selectedReadFilter.length === 1) {
        if (selectedReadFilter[0] === 'unread' && n.isRead) return false;
        if (selectedReadFilter[0] === 'read' && !n.isRead) return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          (n.title || '').toLowerCase().includes(q) ||
          (n.message || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortKey === 'isRead') {
        const diff = (a.isRead ? 1 : 0) - (b.isRead ? 1 : 0);
        return sortDirection === 'asc' ? diff : -diff;
      }
      const dateA = a.createdAt || '';
      const dateB = b.createdAt || '';
      return sortDirection === 'asc'
        ? dateA.localeCompare(dateB)
        : dateB.localeCompare(dateA);
    });
  }, [notifications, category, selectedReadFilter, searchTerm, sortKey, sortDirection]);

  const selectedNotification = useMemo(
    () => (highlightedId ? notifications.find((n) => n.notificationId === highlightedId) || null : null),
    [notifications, highlightedId]
  );

  const handleActionNavigate = async (item: AppNotificationItem) => {
    if (!item.isRead) {
      await markAsRead(item.notificationId);
      onNotificationsChanged?.();
    }
    const target = resolveNotificationTarget(portal, item.type, item.relatedEntityType);
    onNavigate?.(target.screen, item.relatedEntityId);
  };

  return (
    <div style={{ padding: '24px', maxWidth: '1240px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '18px', direction: 'rtl' }}>
      {/* Header Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 55%, #334155 100%)',
          borderRadius: '16px',
          padding: '22px 26px',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Bell size={24} color="#38BDF8" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '19px', fontWeight: 800, margin: 0 }}>
                سجل الإشعارات والتنبيهات النظامية الكامل
              </h1>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '2px 9px',
                  borderRadius: '999px',
                  backgroundColor: unreadCount > 0 ? '#EF4444' : 'rgba(56, 189, 248, 0.2)',
                  color: '#FFFFFF',
                }}
              >
                {unreadCount} غير مقروء
              </span>
            </div>
            <p style={{ fontSize: '12.5px', color: '#CBD5E1', margin: '4px 0 0 0' }}>
              استعراض وتتبع كافة المذكرات الإشرافية، طلبات الاستكمال، المراجعات الداخلية، وتحديثات الدورات والمعايير
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            void markAllAsRead().then(() => onNotificationsChanged?.());
          }}
          disabled={unreadCount === 0}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 16px',
            borderRadius: '8px',
            backgroundColor: 'rgba(255, 255, 255, 0.14)',
            color: '#FFFFFF',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: unreadCount === 0 ? 'not-allowed' : 'pointer',
            opacity: unreadCount === 0 ? 0.55 : 1,
          }}
        >
          <CheckCheck size={15} />
          <span>تحديد الكل كمقروء</span>
        </button>
      </div>

      {/* بطاقة تفاصيل الإشعار المحدد عبر ?notificationId= */}
      {selectedNotification && (
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            border: '2px solid var(--brand-primary)',
            padding: '18px 22px',
            boxShadow: '0 8px 22px rgba(15, 23, 42, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: '999px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                border: '1px solid var(--brand-border)',
              }}
            >
              تفاصيل الإشعار المحدد (#{selectedNotification.notificationId})
            </span>
            <span style={{ fontSize: '11.5px', color: '#64748B' }}>
              {formatNotificationDate(selectedNotification.createdAt)}
            </span>
          </div>
          <h2 style={{ fontSize: '16px', fontWeight: 900, color: '#0F172A', margin: 0 }}>
            {selectedNotification.title}
          </h2>
          <p style={{ fontSize: '13.5px', color: '#334155', margin: 0, lineHeight: 1.65 }}>
            {selectedNotification.message}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginTop: '4px' }}>
            <button
              type="button"
              onClick={() => void handleActionNavigate(selectedNotification)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                borderRadius: '8px',
                backgroundColor: 'var(--brand-primary)',
                color: '#FFFFFF',
                border: 'none',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <span>الانتقال إلى شاشة العمل المعنية</span>
              <ArrowLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => setHighlightedId(null)}
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                backgroundColor: '#F8FAFC',
                color: '#475569',
                border: '1px solid #E2E8F0',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              إخفاء لوحة التفاصيل
            </button>
          </div>
        </div>
      )}

      {/* تبويبات التصنيف */}
      <UnifiedTabs
        activeId={category}
        onChange={(id) => setCategory(id as NotificationCategory)}
        items={[
          { id: 'all', label: 'الكل', badge: counts.all },
          { id: 'supervision', label: 'المتابعة والمذكرات والمراجعات', icon: <BookOpen size={14} />, badge: counts.supervision },
          { id: 'completion', label: 'طلبات الاستكمال', icon: <AlertTriangle size={14} />, badge: counts.completion, badgeVariant: 'warning' },
          { id: 'standards', label: 'إصدارات المعايير', icon: <Sparkles size={14} />, badge: counts.standards },
          { id: 'improvement', label: 'خطط التحسين', icon: <Target size={14} />, badge: counts.improvement },
          { id: 'security', label: 'الأمان والنظام', icon: <ShieldAlert size={14} />, badge: counts.security },
        ]}
      />

      {/* شريط البحث والفلترة والفرز الموحد */}
      <UnifiedFilterSortBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="بحث في عنوان الإشعار أو نص الرسالة..."
        totalResultsCount={filteredAndSorted.length}
        onResetAll={() => {
          setSearchTerm('');
          setSelectedReadFilter([]);
          setCategory('all');
          setSortKey('createdAt');
          setSortDirection('desc');
        }}
        filterSections={[
          {
            id: 'readState',
            label: 'حالة القراءة',
            mode: 'single',
            selectedValues: selectedReadFilter,
            onChange: setSelectedReadFilter,
            options: [
              { value: 'unread', label: 'غير مقروء فقط', count: unreadCount },
              { value: 'read', label: 'مقروء مسبقاً', count: notifications.length - unreadCount },
            ],
          },
        ]}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSortChange={(key, dir) => {
          setSortKey(key);
          setSortDirection(dir);
        }}
        sortOptions={[
          { key: 'createdAt', label: 'تاريخ الإشعار', defaultDirection: 'desc' },
          { key: 'isRead', label: 'حالة القراءة', defaultDirection: 'asc' },
        ]}
      />

      {/* قائمة الإشعارات */}
      {isLoading && notifications.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{ height: '84px', borderRadius: '12px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div style={{ padding: '30px', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #FECACA' }}>
          <AlertTriangle size={34} color="#DC2626" style={{ margin: '0 auto 8px' }} />
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#991B1B' }}>تعذر استرجاع الإشعارات</div>
          <p style={{ fontSize: '12.5px', color: '#64748B', margin: '4px 0 14px' }}>{error}</p>
          <button
            type="button"
            onClick={() => void fetchNotifications()}
            style={{
              padding: '7px 16px',
              borderRadius: '8px',
              backgroundColor: 'var(--brand-primary)',
              color: '#FFFFFF',
              border: 'none',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            إعادة المحاولة
          </button>
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div style={{ padding: '48px 24px', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0' }}>
          <Inbox size={38} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>لا توجد إشعارات مطابقة</div>
          <p style={{ fontSize: '12.5px', color: '#64748B', marginTop: '4px' }}>
            لم يتم العثور على إشعارات في هذا التصنيف وفق محددات التصفية الحالية.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filteredAndSorted.map((item) => {
            const isHighlighted = highlightedId === item.notificationId;
            const isUnread = !item.isRead;
            return (
              <div
                key={item.notificationId}
                ref={(el) => {
                  itemRefs.current[item.notificationId] = el;
                }}
                style={{
                  backgroundColor: isHighlighted ? '#F0FDF4' : '#FFFFFF',
                  borderRadius: '12px',
                  border: isHighlighted
                    ? '2px solid var(--brand-primary)'
                    : isUnread
                    ? '1.5px solid var(--brand-border)'
                    : '1px solid #E2E8F0',
                  padding: '16px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  flexWrap: 'wrap',
                  boxShadow: isHighlighted ? '0 6px 18px rgba(15, 92, 77, 0.14)' : '0 1px 2px rgba(0,0,0,0.03)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: 1, minWidth: '280px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      backgroundColor: isUnread || isHighlighted ? 'var(--brand-soft)' : '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getIcon(item)}
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: '14px', fontWeight: isUnread || isHighlighted ? 800 : 700, color: '#0F172A', margin: 0 }}>
                        {item.title}
                      </h3>
                      {isUnread && (
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            backgroundColor: 'var(--brand-soft)',
                            color: 'var(--brand-primary)',
                          }}
                        >
                          جديد
                        </span>
                      )}
                      {isHighlighted && (
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            backgroundColor: 'var(--brand-primary)',
                            color: '#FFFFFF',
                          }}
                        >
                          الإشعار المحدد
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '12.8px', color: '#475569', margin: '5px 0 0 0', lineHeight: 1.55 }}>
                      {item.message}
                    </p>
                    <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '6px' }}>
                      {formatNotificationDate(item.createdAt)}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => void handleActionNavigate(item)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--brand-soft)',
                      color: 'var(--brand-primary)',
                      border: '1px solid var(--brand-border)',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span>فتح شاشة العمل</span>
                    <ArrowLeft size={13} />
                  </button>

                  {isUnread && (
                    <button
                      type="button"
                      onClick={() => {
                        void markAsRead(item.notificationId).then(() => onNotificationsChanged?.());
                      }}
                      title="تحديد كمقروء"
                      style={{
                        padding: '8px',
                        borderRadius: '8px',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        color: '#64748B',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      <CheckCircle2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
