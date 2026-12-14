/**
 * Component: HistoricalComparisonPage
 * الشاشة 7: المقارنة التاريخية التراكمية عبر الدورات ومسار النمو المدرسي (بوابة المشرف الوزاري)
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  FileCheck2,
  ClipboardList,
} from 'lucide-react';
import { useCentralReports } from '../../hooks/useCentralReports';
import { HistoricalComparisonWorkspace } from './HistoricalComparisonWorkspace';
import { EmptySupervisionState } from '../common/EmptySupervisionState';
import type { SupervisionScreenKey } from '../../api/supervisionTypes';

interface HistoricalComparisonPageProps {
  schoolId?: number;
  onNavigate: (screen: SupervisionScreenKey, params?: { submissionId?: number; schoolId?: number }) => void;
}

export const HistoricalComparisonPage: React.FC<HistoricalComparisonPageProps> = ({
  schoolId,
  onNavigate,
}) => {
  const [activeSchoolId, setActiveSchoolId] = useState<number | undefined>(schoolId);

  useEffect(() => {
    if (schoolId) {
      setActiveSchoolId(schoolId);
    }
  }, [schoolId]);

  const {
    analyticsData,
    historicalData,
    availableCycles,
    isLoadingHistorical,
    historicalError,
    refetchHistorical,
    baseCycle,
    setBaseCycle,
    compareCycle,
    setCompareCycle,
    handleExportHistoricalExcel,
    handleExportHistoricalPdf,
  } = useCentralReports(activeSchoolId);

  const availableSchools = analyticsData?.availableSchools ?? [];

  useEffect(() => {
    if (!activeSchoolId && availableSchools.length > 0) {
      setActiveSchoolId(availableSchools[0].schoolId);
    }
  }, [activeSchoolId, availableSchools]);

  const cyclesList =
    historicalData?.availableCycles && historicalData.availableCycles.length > 0
      ? historicalData.availableCycles
      : availableCycles;

  useEffect(() => {
    if (cyclesList && cyclesList.length > 1 && (!compareCycle || compareCycle === baseCycle)) {
      const priorCycle = cyclesList.find((c) => {
        const key = String(c.cycleId || c.id || c.academicYear || c.academic_year || c.name || '');
        return key && key !== baseCycle;
      });
      if (priorCycle) {
        setCompareCycle(String(priorCycle.cycleId || priorCycle.id || priorCycle.academicYear || priorCycle.academic_year || priorCycle.name || ''));
      }
    } else if (cyclesList && cyclesList.length <= 1 && compareCycle !== '') {
      setCompareCycle('');
    }
  }, [cyclesList, baseCycle, compareCycle, setCompareCycle]);

  const handleBaseCycleChange = (newBase: string) => {
    setBaseCycle(newBase);
    if (compareCycle === newBase) {
      const remaining = cyclesList.filter((c) => {
        const key = String(c.cycleId || c.id || c.academicYear || c.academic_year || c.name || '');
        return key && key !== newBase;
      });
      if (remaining.length > 0) {
        setCompareCycle(String(remaining[0].cycleId || remaining[0].id || remaining[0].academicYear || remaining[0].academic_year || remaining[0].name || ''));
      }
    }
  };

  const handleSwapCycles = () => {
    if (!baseCycle || !compareCycle || baseCycle === compareCycle) return;
    const prevBase = baseCycle;
    setBaseCycle(compareCycle);
    setCompareCycle(prevBase);
  };

  if (!activeSchoolId && availableSchools.length === 0 && !isLoadingHistorical) {
    return (
      <div style={{ padding: '24px 28px' }}>
        <EmptySupervisionState
          title="اختر مدرسة لعرض المقارنة التاريخية"
          description="يمكنك اختيار أي مدرسة من لوحة المتابعة أو التحليلات المركزية لاستعراض سجل النمو التراكمي عبر الدورات."
          actionText="الانتقال إلى التحليلات المركزية"
          onAction={() => onNavigate('reports')}
        />
      </div>
    );
  }

  return (
    <HistoricalComparisonWorkspace
      portalMode="supervisor"
      title="المقارنة التاريخية التراكمية ومسار النمو المدرسي"
      data={historicalData}
      availableCycles={availableCycles}
      baseCycle={baseCycle}
      compareCycle={compareCycle}
      onBaseCycleChange={handleBaseCycleChange}
      onCompareCycleChange={setCompareCycle}
      onSwapCycles={handleSwapCycles}
      isLoading={isLoadingHistorical}
      error={historicalError}
      onRetry={refetchHistorical}
      onExportExcel={handleExportHistoricalExcel}
      onExportPdf={handleExportHistoricalPdf}
      topNavigationAction={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 600,
              color: '#475569',
              cursor: 'pointer',
            }}
          >
            <ArrowRight size={14} />
            <span>العودة للتحليلات المركزية والتقارير</span>
          </button>

          {availableSchools.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Building2 size={15} color="var(--brand-primary)" />
              <label style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>المدرسة المعروضة:</label>
              <select
                value={activeSchoolId ?? ''}
                onChange={(e) => setActiveSchoolId(Number(e.target.value))}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: '#0F172A',
                  backgroundColor: '#FFFFFF',
                }}
              >
                {availableSchools.map((s) => (
                  <option key={s.schoolId} value={s.schoolId}>
                    {s.schoolName} ({s.schoolCode})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      }
      bottomNavigation={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '16px 20px',
            backgroundColor: '#FFFFFF',
            borderRadius: '10px',
            border: '1px solid #E2E8F0',
          }}
        >
          <span style={{ fontSize: '13px', color: '#64748B' }}>خيارات سريعة ذات صلة بملف المدرسة:</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onNavigate('submissions', { schoolId: activeSchoolId })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                border: '1px solid var(--brand-border)',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <FileCheck2 size={15} />
              <span>عرض مخرج الدورة الحالية</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('tracking-log', { schoolId: activeSchoolId })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                backgroundColor: '#F8FAFC',
                color: '#475569',
                border: '1px solid #CBD5E1',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <ClipboardList size={15} />
              <span>فتح سجل المتابعة والمذكرات</span>
            </button>
          </div>
        </div>
      }
    />
  );
};
