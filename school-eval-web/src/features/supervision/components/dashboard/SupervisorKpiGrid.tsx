/**
 * Component: SupervisorKpiGrid
 * بطاقات المؤشرات الرئيسية الأربعة الساكنة للوحة المشرف الوزاري
 * لا تحتوي على أي سلوك نقر أو فلترة (يُحصر التصفية في UnifiedFilterSortBar).
 */

import React from 'react';
import { School, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { SupervisionKpis } from '../../api/supervisionTypes';
import { StaticKpiCard } from '../../../../components/ui/StaticKpiCard';

interface SupervisorKpiGridProps {
  kpis?: SupervisionKpis;
  isLoading?: boolean;
  scopeNote?: string;
}

export const SupervisorKpiGrid: React.FC<SupervisorKpiGridProps> = ({
  kpis = {
    totalSchools: 0,
    pendingReviewCount: 0,
    openCompletionRequestsCount: 0,
    completedReviewCount: 0,
  },
  isLoading = false,
  scopeNote,
}) => {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
        gap: '16px',
        marginBottom: '18px',
      }}
    >
      <StaticKpiCard
        title="إجمالي المدارس بالنطاق"
        value={isLoading ? '...' : kpis.totalSchools}
        suffix="مدرسة"
        subtitle={scopeNote ? `نطاق: ${scopeNote}` : 'نطاق الإشراف المركزي العام'}
        icon={<School size={19} />}
        accentColor="var(--brand-primary)"
        borderAccentRight
      />

      <StaticKpiCard
        title="مخرجات مرفوعة قيد المراجعة"
        value={isLoading ? '...' : kpis.pendingReviewCount}
        suffix="مخرجاً"
        subtitle="تتطلب تدقيق الشواهد والتقديرات"
        icon={<Clock size={19} />}
        accentColor="#2563EB"
        iconBgColor="#EFF6FF"
        iconColor="#2563EB"
        borderAccentRight
      />

      <StaticKpiCard
        title="طلبات استكمال مفتوحة"
        value={isLoading ? '...' : kpis.openCompletionRequestsCount}
        suffix="طلبات"
        subtitle="بانتظار استيفاء المدارس للنواقص"
        icon={<AlertTriangle size={19} />}
        accentColor="#D97706"
        iconBgColor="#FEF3C7"
        iconColor="#D97706"
        valueColor="#B45309"
        borderAccentRight
      />

      <StaticKpiCard
        title="مخرجات مكتملة المراجعة"
        value={isLoading ? '...' : kpis.completedReviewCount}
        suffix="مدرسة"
        subtitle="تم استيفاء الشواهد وإغلاق المراجعة بنجاح"
        icon={<CheckCircle2 size={19} />}
        accentColor="#059669"
        iconBgColor="#ECFDF5"
        iconColor="#059669"
        valueColor="#047857"
        borderAccentRight
      />
    </div>
  );
};
