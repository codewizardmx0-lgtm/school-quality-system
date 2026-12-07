/**
 * Component: HistoricalComparisonWorkspace
 * مساحة العمل الموحدة للمقارنة التاريخية التراكمية (4 تبويبات قياسية + 5 مؤشرات قياس + تصدير Excel/PDF).
 * تُستخدم بشكل مشترك في بوابة المشرف الوزاري وبوابة المدرسة دون تكرار للكود.
 */

import React, { useState } from 'react';
import {
  TrendingUp,
  ArrowUp,
  ArrowDown,
  Minus,
  AlertTriangle,
  AlertCircle,
  Info,
  FileSpreadsheet,
  Download,
  ArrowLeftRight,
  Layers,
  ListChecks,
  BarChart3,
  GitCompare,
  Paperclip,
  RefreshCw,
} from 'lucide-react';
import { PageHeader } from '../../../../components/ui/PageHeader';
import { UnifiedTabs, type UnifiedTabItem } from '../../../../components/ui/UnifiedTabs';
import { EmptySupervisionState } from '../common/EmptySupervisionState';
import { HistoricalMatrixTable } from './HistoricalMatrixTable';
import { HistoricalIndicatorsTab } from './HistoricalIndicatorsTab';
import { HistoricalAnalyticsTab } from './HistoricalAnalyticsTab';
import { HistoricalVersionDiffTab } from './HistoricalVersionDiffTab';
import type { AvailableCycleSummary, HistoricalComparisonData } from '../../api/supervisionTypes';

type ComparisonTabId = 'standards' | 'indicators' | 'analytics' | 'versions';

interface HistoricalComparisonWorkspaceProps {
  portalMode: 'supervisor' | 'school';
  title: string;
  subtitle?: string;
  data: HistoricalComparisonData | null;
  availableCycles: AvailableCycleSummary[];
  baseCycle: string;
  compareCycle: string;
  onBaseCycleChange: (cycle: string) => void;
  onCompareCycleChange: (cycle: string) => void;
  onSwapCycles?: () => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  sameCycleWarning?: string | null;
  onExportExcel?: () => void;
  onExportPdf?: () => void;
  isExportingExcel?: boolean;
  isExportingPdf?: boolean;
  exportSuccessMessage?: string | null;
  topNavigationAction?: React.ReactNode;
  bottomNavigation?: React.ReactNode;
  onOpenImprovementPlan?: () => void;
  onOpenRubric?: () => void;
}

const getCycleKey = (c: AvailableCycleSummary): string =>
  String(c.academicYear || c.academic_year || c.name || c.cycleId || c.id || '');

export const HistoricalComparisonWorkspace: React.FC<HistoricalComparisonWorkspaceProps> = ({
  portalMode,
  title,
  subtitle,
  data,
  availableCycles,
  baseCycle,
  compareCycle,
  onBaseCycleChange,
  onCompareCycleChange,
  onSwapCycles,
  isLoading = false,
  error = null,
  onRetry,
  sameCycleWarning = null,
  onExportExcel,
  onExportPdf,
  isExportingExcel = false,
  isExportingPdf = false,
  exportSuccessMessage = null,
  topNavigationAction,
  bottomNavigation,
  onOpenImprovementPlan,
  onOpenRubric,
}) => {
  const [activeTab, setActiveTab] = useState<ComparisonTabId>('standards');

  const cyclesList =
    data?.availableCycles && data.availableCycles.length > 0 ? data.availableCycles : availableCycles;

  const isSingleCycle = Boolean(data?.alternateFlow || data?.isSingleCycleOnly);
  const isSameCycle = Boolean(sameCycleWarning || (baseCycle && compareCycle && baseCycle === compareCycle));

  const trajectory = data?.trajectory;
  const currentTotal = trajectory?.currentTotalScore ?? 0;
  const prevTotal = trajectory?.previousTotalScore ?? 0;
  const currentPct = trajectory?.currentPercentage ?? Number(((currentTotal / 3.0) * 100).toFixed(1));
  const prevPct = trajectory?.previousPercentage ?? Number(((prevTotal / 3.0) * 100).toFixed(1));
  const netDelta = isSameCycle ? 0 : (trajectory?.netDelta ?? 0);
  const isPositive = netDelta > 0;
  const isNeutral = netDelta === 0;

  const subStandardsCount = (data?.standardsDeltas ?? []).reduce(
    (sum, s) => sum + (s.subStandards?.length ?? 0),
    0
  );
  const indicatorsCount = data?.allIndicatorsDeltas?.length ?? 0;
  const deprecatedCount = data?.deprecatedIndicators?.length ?? 0;

  const tabs: Array<UnifiedTabItem<ComparisonTabId>> = [
    {
      id: 'standards',
      label: 'المعايير والمجالات',
      icon: <Layers size={15} />,
      badge: `${data?.standardsDeltas?.length ?? 0}${subStandardsCount > 0 ? ` / ${subStandardsCount}` : ''}`,
    },
    {
      id: 'indicators',
      label: 'مقارنة المؤشرات التفصيلية',
      icon: <ListChecks size={15} />,
      badge: indicatorsCount,
    },
    {
      id: 'analytics',
      label: 'تحليلات النمو والدورات',
      icon: <BarChart3 size={15} />,
      badge: data?.cyclesTimeline?.length || undefined,
    },
    {
      id: 'versions',
      label: 'فروقات الإصدارات المعيارية',
      icon: <GitCompare size={15} />,
      badge: data?.isVersionMismatch ? deprecatedCount + (data.versionDiffSummary?.newInBaseCount ?? 0) || 'تفاوت' : undefined,
      badgeVariant: data?.isVersionMismatch ? 'warning' : 'default',
    },
  ];

  const resolvedSubtitle =
    subtitle ||
    (data?.school?.schoolName
      ? `${data.school.schoolName}${data.school.schoolCode ? ` (${data.school.schoolCode})` : ''}${data.school.governorate ? ` — ${data.school.governorate}` : ''}`
      : portalMode === 'supervisor'
        ? 'تحليل الفوارق ومؤشرات النمو التراكمي للمدرسة عبر الدورات التقييمية'
        : 'تتبع التطور المؤسسي لمدرستك عبر الدورات التقييمية المتعاقبة');

  return (
    <div style={{ padding: '24px 28px', width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
      {topNavigationAction && <div style={{ marginBottom: '12px' }}>{topNavigationAction}</div>}

      <PageHeader
        title={title}
        subtitle={resolvedSubtitle}
        badge={
          data?.baseCycle?.academicYear && !isSingleCycle ? (
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: '999px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                border: '1px solid var(--brand-border)',
              }}
            >
              {data.comparedCycle?.academicYear} ← {data.baseCycle?.academicYear}
            </span>
          ) : undefined
        }
        actions={
          <>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                disabled={isLoading}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 13px',
                  backgroundColor: '#FFFFFF',
                  color: '#334155',
                  border: '1px solid #CBD5E1',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <RefreshCw size={15} />
                <span>تحديث</span>
              </button>
            )}
            {onExportExcel && (
              <button
                type="button"
                onClick={onExportExcel}
                disabled={!data || isExportingExcel}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  backgroundColor: '#FFFFFF',
                  color: 'var(--brand-primary)',
                  border: '1px solid var(--brand-border)',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: !data || isExportingExcel ? 'not-allowed' : 'pointer',
                  opacity: !data ? 0.6 : 1,
                }}
              >
                <FileSpreadsheet size={15} />
                <span>{isExportingExcel ? 'جاري التصدير...' : 'تصدير Excel'}</span>
              </button>
            )}
            {onExportPdf && (
              <button
                type="button"
                onClick={onExportPdf}
                disabled={!data || isExportingPdf}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  backgroundColor: 'var(--brand-primary)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: !data || isExportingPdf ? 'not-allowed' : 'pointer',
                  opacity: !data ? 0.6 : 1,
                }}
              >
                <Download size={15} />
                <span>{isExportingPdf ? 'جاري التوليد...' : 'تصدير التقرير PDF'}</span>
              </button>
            )}
          </>
        }
      />

      {exportSuccessMessage && (
        <div
          style={{
            marginBottom: '16px',
            padding: '10px 14px',
            borderRadius: '8px',
            backgroundColor: '#F0FDF4',
            border: '1px solid #BBF7D0',
            color: '#166534',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {exportSuccessMessage}
        </div>
      )}

      {/* شريط اختيار الدورتين للتقويم */}
      {!isSingleCycle && cyclesList.length > 0 && (
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            padding: '14px 18px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>الدورة الحالية (الأساس):</label>
              <select
                value={baseCycle}
                onChange={(e) => onBaseCycleChange(e.target.value)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  fontSize: '13px',
                  fontWeight: 700,
                  color: '#0F172A',
                  backgroundColor: '#F8FAFC',
                }}
              >
                {cyclesList.map((c, idx) => {
                  const key = getCycleKey(c);
                  return (
                    <option key={idx} value={key}>
                      {c.name || key} ({c.academicYear || key})
                    </option>
                  );
                })}
              </select>
            </div>

            {onSwapCycles && cyclesList.length >= 2 && (
              <button
                type="button"
                onClick={onSwapCycles}
                title="تبديل الدورتين"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#475569',
                  cursor: 'pointer',
                }}
              >
                <ArrowLeftRight size={15} />
              </button>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>مقارنة بالدورة:</label>
              <select
                value={compareCycle}
                onChange={(e) => onCompareCycleChange(e.target.value)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  fontSize: '13px',
                  fontWeight: 700,
                  color: '#0F172A',
                  backgroundColor: '#F8FAFC',
                }}
              >
                {cyclesList.map((c, idx) => {
                  const key = getCycleKey(c);
                  return (
                    <option key={idx} value={key}>
                      {c.name || key} ({c.academicYear || key})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {data?.baseCycle?.versionNo && (
            <div style={{ fontSize: '12px', color: '#64748B', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>إصدار المعايير:</span>
              <span style={{ fontWeight: 700, color: '#334155', fontFamily: 'monospace' }}>
                v{data.comparedCycle?.versionNo} ← v{data.baseCycle.versionNo}
              </span>
            </div>
          )}
        </div>
      )}

      {/* تنبيهات الحوكمة والتدفقات البديلة */}
      {isSameCycle && (
        <div
          style={{
            backgroundColor: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: '10px',
            padding: '12px 16px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            color: '#991B1B',
            fontSize: '13px',
            fontWeight: 700,
          }}
        >
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span>
            {sameCycleWarning ||
              'تنبيه: الدورة المختارة للمقارنة مطابقة للدورة الحالية؛ يرجى اختيار دورتين مختلفتين لإظهار الفارق التراكمي.'}
          </span>
        </div>
      )}

      {isSingleCycle && (
        <div
          style={{
            backgroundColor: '#F0F9FF',
            border: '1px solid #BAE6FD',
            borderRadius: '10px',
            padding: '16px 20px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
          }}
        >
          <Info size={20} color="#0284C7" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h4 style={{ margin: '0 0 4px 0', fontSize: '14px', fontWeight: 800, color: '#0369A1' }}>
              التقييم التأسيسي الأول للمدرسة (UC-SUP-07)
            </h4>
            <p style={{ margin: 0, fontSize: '13px', color: '#0C4A6E', lineHeight: 1.6 }}>
              {data?.notice ||
                'لا تتوفر نتائج لدورات تقييمية سابقة لهذه المدرسة حتى الآن؛ تُعرض نتائج الدورة الحالية كخط أساس مرجعي للدورات القادمة.'}
            </p>
          </div>
        </div>
      )}

      {data?.isVersionMismatch && data.versionNotice && (
        <div
          style={{
            backgroundColor: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderRadius: '10px',
            padding: '12px 16px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '13px',
            color: '#92400E',
          }}
        >
          <AlertTriangle size={18} color="#D97706" style={{ flexShrink: 0 }} />
          <span>{data.versionNotice}</span>
        </div>
      )}

      {/* حالة التحميل أو الخطأ أو المحتوى */}
      {isLoading && !data ? (
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            padding: '48px 24px',
            textAlign: 'center',
            color: '#64748B',
            fontSize: '14px',
            fontWeight: 600,
          }}
        >
          جاري تحميل مصفوفة المقارنة التاريخية التفصيلية...
        </div>
      ) : error ? (
        <EmptySupervisionState
          isError={true}
          title="تعذر تحميل المقارنة التاريخية"
          description={error}
          actionText="إعادة المحاولة"
          onAction={onRetry}
        />
      ) : data ? (
        <>
          {/* بطاقات المؤشرات التلخيصية (5 KPIs دقيقة بمقياس 3.00 + %) */}
          {!isSingleCycle && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '14px',
                marginBottom: '20px',
              }}
            >
              {/* KPI 1: المعدل العام */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748B' }}>المعدل العام للمدرسة</span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      fontSize: '11px',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor: isPositive ? '#DCFCE7' : isNeutral ? '#F1F5F9' : '#FEE2E2',
                      color: isPositive ? '#15803D' : isNeutral ? '#475569' : '#B91C1C',
                    }}
                  >
                    {isPositive ? <ArrowUp size={12} /> : isNeutral ? <Minus size={12} /> : <ArrowDown size={12} />}
                    <span>{netDelta > 0 ? `+${netDelta.toFixed(2)}` : netDelta.toFixed(2)}</span>
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                  <span style={{ fontSize: '24px', fontWeight: 900, color: '#0F172A' }}>
                    {currentTotal.toFixed(2)} / 3.00
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--brand-primary)' }}>
                    ({currentPct}%)
                  </span>
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                  السابقة: {isSameCycle ? currentTotal.toFixed(2) : prevTotal.toFixed(2)} / 3.00 (
                  {isSameCycle ? currentPct : prevPct}%)
                </div>
              </div>

              {/* KPI 2: مؤشرات تحسنت */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px solid #BBF7D0',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#166534' }}>مؤشرات تحسنت</span>
                  <TrendingUp size={17} color="#15803D" />
                </div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#15803D' }}>
                  {isSameCycle ? 0 : (trajectory?.improvedCount ?? 0)}
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                  ارتفعت درجتها مقارنة بالدورة السابقة
                </div>
              </div>

              {/* KPI 3: مؤشرات مستقرة */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>مؤشرات مستقرة</span>
                  <Minus size={17} color="#64748B" />
                </div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#0F172A' }}>
                  {isSameCycle ? indicatorsCount : (trajectory?.maintainedCount ?? 0)}
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                  {(trajectory?.newlyEvaluatedCount ?? 0) > 0 && !isSameCycle
                    ? `بالإضافة إلى ${trajectory?.newlyEvaluatedCount} مؤشر مستحدث`
                    : 'حافظت على نفس المستوى المعياري'}
                </div>
              </div>

              {/* KPI 4: مؤشرات تراجعت */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px solid #FECACA',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#991B1B' }}>مؤشرات تراجعت</span>
                  <ArrowDown size={17} color="#B91C1C" />
                </div>
                <div style={{ fontSize: '24px', fontWeight: 900, color: '#B91C1C' }}>
                  {isSameCycle ? 0 : (trajectory?.regressedCount ?? 0)}
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                  تستلزم إدراجها ضمن أولويات خطط التحسين
                </div>
              </div>

              {/* KPI 5: التوثيق وخطط التحسين */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748B' }}>كثافة الشواهد والتحسين</span>
                  <Paperclip size={16} color="var(--brand-primary)" />
                </div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: 'var(--brand-primary)' }}>
                  {data.evidenceAndPlanStats
                    ? `${data.evidenceAndPlanStats.previousEvidenceTotal} ← ${data.evidenceAndPlanStats.currentEvidenceTotal}`
                    : `${data.impactMetrics?.planGapsClosedPercentage ?? 0}%`}
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                  {data.evidenceAndPlanStats
                    ? `شاهد | تغطية الخطة: ${data.evidenceAndPlanStats.indicatorsCoveredByPlans} مؤشر`
                    : 'تطور مؤشرات التحسين والشواهد'}
                </div>
              </div>
            </div>
          )}

          {/* التبويبات الأربعة القياسية */}
          <div style={{ marginBottom: '18px' }}>
            <UnifiedTabs items={tabs} activeId={activeTab} onChange={setActiveTab} variant="underline" />
          </div>

          {activeTab === 'standards' && (
            <HistoricalMatrixTable
              standardsDeltas={data.standardsDeltas ?? []}
              allIndicatorsDeltas={data.allIndicatorsDeltas ?? []}
              baseCycleYear={data.baseCycle?.academicYear ?? baseCycle}
              comparedCycleYear={data.comparedCycle?.academicYear ?? compareCycle}
              previousTotal={prevTotal}
              currentTotal={currentTotal}
              netDelta={netDelta}
              isSameCycle={isSameCycle}
              onOpenImprovementPlan={onOpenImprovementPlan}
              onOpenRubric={onOpenRubric}
            />
          )}

          {activeTab === 'indicators' && (
            <HistoricalIndicatorsTab
              standardsDeltas={data.standardsDeltas ?? []}
              indicators={data.allIndicatorsDeltas ?? []}
              baseCycleLabel={data.baseCycle?.academicYear ?? baseCycle}
              comparedCycleLabel={data.comparedCycle?.academicYear ?? compareCycle}
              onOpenImprovementPlan={onOpenImprovementPlan}
              onOpenRubric={onOpenRubric}
            />
          )}

          {activeTab === 'analytics' && <HistoricalAnalyticsTab data={data} />}

          {activeTab === 'versions' && <HistoricalVersionDiffTab data={data} />}
        </>
      ) : null}

      {bottomNavigation && <div style={{ marginTop: '20px' }}>{bottomNavigation}</div>}
    </div>
  );
};
