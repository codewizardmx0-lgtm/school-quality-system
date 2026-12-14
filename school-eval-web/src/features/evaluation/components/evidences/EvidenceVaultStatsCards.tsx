import React from 'react';
import { AlertTriangle, CheckCircle2, FolderLock, HardDrive } from 'lucide-react';
import { StaticKpiCard } from '../../../../components/ui/StaticKpiCard';

interface EvidenceVaultStatsCardsProps {
  stats: {
    totalEvidences: number;
    compliantEvidences: number;
    needsReplacement: number;
    storageUsedMb: number;
    storageLimitMb: number;
    storagePercentage: number;
  };
  coveredIndicators: number;
  totalIndicators: number;
}

/**
 * بطاقات الإحصاءات الأربع الساكنة لمستودع الشواهد والأدلة المدرسية.
 */
export const EvidenceVaultStatsCards: React.FC<EvidenceVaultStatsCardsProps> = ({
  stats,
  coveredIndicators,
  totalIndicators,
}) => {
  const safeTotal = totalIndicators || 109;
  const coveragePct = Math.min(100, Math.round((coveredIndicators / safeTotal) * 100));

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
        gap: '16px',
      }}
    >
      <StaticKpiCard
        title="إجمالي وثائق الشواهد المودعة"
        value={stats.totalEvidences}
        suffix="وثيقة"
        subtitle={`تغطي ${coveredIndicators} من أصل ${safeTotal} مؤشراً معيارياً (${coveragePct}%)`}
        icon={<FolderLock size={18} />}
        accentColor="var(--brand-primary)"
        borderAccentRight
      />

      <StaticKpiCard
        title="شواهد مطابقة وموثقة داخلياً"
        value={stats.compliantEvidences}
        suffix="وثيقة"
        subtitle="مستوفية لشروط التوثيق والربط"
        icon={<CheckCircle2 size={18} />}
        accentColor="#059669"
        iconBgColor="#ECFDF5"
        iconColor="#059669"
        valueColor="var(--brand-primary)"
        borderAccentRight
      />

      <StaticKpiCard
        title="شواهد تتطلب استبدال / استكمال"
        value={stats.needsReplacement}
        suffix={stats.needsReplacement === 1 ? 'وثيقة' : stats.needsReplacement === 2 ? 'وثيقتان' : 'وثائق'}
        subtitle="بحاجة لتحديث النسخة أو توثيقها"
        icon={<AlertTriangle size={18} />}
        accentColor="#D97706"
        iconBgColor="#FFFBEB"
        iconColor="#D97706"
        valueColor="#B45309"
        borderAccentRight
      />

      <StaticKpiCard
        title="المساحة التخزينية للمستودع"
        value={stats.storageUsedMb}
        suffix={`MB من ${stats.storageLimitMb} MB`}
        progressPercent={stats.storagePercentage}
        icon={<HardDrive size={18} />}
        accentColor="var(--brand-primary)"
        borderAccentRight
      />
    </div>
  );
};
