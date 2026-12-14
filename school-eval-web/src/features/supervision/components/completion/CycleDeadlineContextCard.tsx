import React from 'react';
import { Calendar, Clock, AlertTriangle } from 'lucide-react';

interface CycleDeadlineContextCardProps {
  cycleName?: string | null;
  cycleStartDate?: string | null;
  cycleEndDate?: string | null;
  cycleRemainingDays?: number | null;
  maxAllowedDays?: number;
  selectedDeadlineDate?: string | null;
}

/**
 * بطاقة السياق الزمني للدورة التقييمية (تُعرض فوق محدد مهلة طلب الاستكمال وتمديد المهلة).
 */
export const CycleDeadlineContextCard: React.FC<CycleDeadlineContextCardProps> = ({
  cycleName,
  cycleStartDate,
  cycleEndDate,
  cycleRemainingDays,
  maxAllowedDays = 14,
  selectedDeadlineDate,
}) => {
  const computedRemaining = React.useMemo(() => {
    if (typeof cycleRemainingDays === 'number') return Math.max(0, cycleRemainingDays);
    if (!cycleEndDate) return null;
    const end = new Date(`${cycleEndDate.slice(0, 10)}T00:00:00`);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(0, Math.ceil((end.getTime() - today.getTime()) / 86400000));
  }, [cycleRemainingDays, cycleEndDate]);

  const effectiveCap =
    computedRemaining !== null ? Math.min(maxAllowedDays, computedRemaining) : maxAllowedDays;
  const isCycleTight = computedRemaining !== null && computedRemaining < maxAllowedDays;

  return (
    <div
      style={{
        backgroundColor: '#F8FAFC',
        border: '1px solid #CBD5E1',
        borderRadius: '10px',
        padding: '10px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        marginBottom: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 800, color: '#0F172A' }}>
          <Calendar size={14} color="var(--brand-primary)" />
          <span>{cycleName || 'الدورة التقييمية النشطة'}</span>
        </div>

        {computedRemaining !== null && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 800,
              padding: '2px 8px',
              borderRadius: '999px',
              backgroundColor: computedRemaining <= 5 ? '#FEE2E2' : isCycleTight ? '#FEF3C7' : 'var(--brand-soft)',
              color: computedRemaining <= 5 ? '#DC2626' : isCycleTight ? '#B45309' : 'var(--brand-primary)',
            }}
          >
            <Clock size={12} />
            <span>متبقي على إغلاق الدورة: {computedRemaining} {computedRemaining === 1 ? 'يوم' : 'يوماً'}</span>
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', fontSize: '11.5px', color: '#475569' }}>
        <span>
          نطاق الدورة:{' '}
          <strong>
            {cycleStartDate ? cycleStartDate.slice(0, 10) : '—'} ← {cycleEndDate ? cycleEndDate.slice(0, 10) : 'غير محدد'}
          </strong>
        </span>
        <span>
          الحد الأقصى المتاح للمهلة: <strong style={{ color: '#B45309' }}>{effectiveCap} يوماً</strong>
        </span>
      </div>

      {selectedDeadlineDate && (
        <div style={{ fontSize: '11.5px', color: '#334155', paddingTop: '4px', borderTop: '1px dashed #E2E8F0' }}>
          تاريخ الاستحقاق المتوقع للطلب:{' '}
          <strong style={{ color: 'var(--brand-primary)' }}>{selectedDeadlineDate.slice(0, 10)}</strong>
        </div>
      )}

      {computedRemaining === 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, color: '#DC2626' }}>
          <AlertTriangle size={13} />
          <span>تنبيه: انتهت المدة الزمنية للدورة أو تغلق اليوم؛ يرجى تحديث تاريخ إغلاق الدورة قبل التمديد أو الإصدار.</span>
        </div>
      )}
    </div>
  );
};
