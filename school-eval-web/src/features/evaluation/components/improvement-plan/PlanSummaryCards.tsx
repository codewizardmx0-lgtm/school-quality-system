import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Target } from 'lucide-react';
import type { ImprovementPlanSummary } from '../../api/evaluationTypes';
import { StaticKpiCard } from '../../../../components/ui/StaticKpiCard';

interface PlanSummaryCardsProps {
  summary: ImprovementPlanSummary;
}

/**
 * بطاقات المؤشرات الإحصائية الساكنة لإجمالي الإجراءات وتوزيعها حسب الحالة.
 * الفلترة متاحة حصراً عبر PlanActionFilterBar (UnifiedFilterSortBar).
 */
export const PlanSummaryCards: React.FC<PlanSummaryCardsProps> = ({ summary }) => {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '14px',
      }}
    >
      <StaticKpiCard
        title="إجمالي إجراءات خطة التحسين"
        value={summary.totalActions}
        suffix="إجراء"
        icon={<Target size={18} />}
        accentColor="var(--brand-primary)"
        borderAccentRight
      />

      <StaticKpiCard
        title="قيد التنفيذ والمتابعة"
        value={summary.inProgressActions}
        suffix="إجراءات"
        icon={<Clock size={18} />}
        accentColor="#2563EB"
        iconBgColor="#EFF6FF"
        iconColor="#2563EB"
        valueColor="#1D4ED8"
        borderAccentRight
      />

      <StaticKpiCard
        title="إجراءات مكتملة بنجاح"
        value={summary.doneActions}
        suffix="منجزة بالكامل"
        icon={<CheckCircle2 size={18} />}
        accentColor="#059669"
        iconBgColor="#ECFDF5"
        iconColor="#059669"
        valueColor="#047857"
        borderAccentRight
      />

      <StaticKpiCard
        title="إجراءات معلقة بانتظار البدء"
        value={summary.pendingActions}
        suffix="إجراءات"
        icon={<AlertCircle size={18} />}
        accentColor="#F59E0B"
        iconBgColor="#FFFBEB"
        iconColor="#D97706"
        valueColor="#B45309"
        borderAccentRight
      />
    </div>
  );
};
