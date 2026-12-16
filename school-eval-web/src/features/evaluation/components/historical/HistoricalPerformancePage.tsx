/**
 * Component: HistoricalPerformancePage
 * شاشة مقارنة الأداء التاريخي ومسار التطور لمدرستي (بوابة المدرسة: المقيّم ومدير المدرسة).
 */

import React, { useState, useEffect, useCallback } from 'react';
import { ClipboardCheck, Target, FileBarChart } from 'lucide-react';
import { useAuth } from '../../../../hooks/useAuth';
import { supervisionApi } from '../../../supervision/api/supervisionApi';
import { exportHistoricalComparisonToExcel } from '../../../supervision/utils/supervisionExportUtils';
import { HistoricalComparisonWorkspace } from '../../../supervision/components/reports/HistoricalComparisonWorkspace';
import type { HistoricalComparisonData } from '../../../supervision/api/supervisionTypes';
import type { EvaluatorScreen } from '../../api/evaluationTypes';
import { extractApiErrorMessage } from '../../../../api/apiTypes';

interface HistoricalPerformancePageProps {
  onNavigate?: (screen: EvaluatorScreen, param?: number) => void;
}

export const HistoricalPerformancePage: React.FC<HistoricalPerformancePageProps> = ({
  onNavigate,
}) => {
  const { user } = useAuth();
  const schoolId = user?.schoolId || user?.school?.schoolId;

  const [data, setData] = useState<HistoricalComparisonData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBaseCycle, setSelectedBaseCycle] = useState<string>('');
  const [selectedCompareCycle, setSelectedCompareCycle] = useState<string>('');
  const [sameCycleWarning, setSameCycleWarning] = useState<string | null>(null);
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);

  const fetchComparison = useCallback(
    async (baseCycle?: string, compareCycle?: string) => {
      if (!schoolId) {
        setError('تعذر تحديد المدرسة المرتبطة بالحساب الحالي.');
        setIsLoading(false);
        return;
      }

      if (baseCycle && compareCycle && baseCycle === compareCycle) {
        setSameCycleWarning('لا يمكن إجراء مقارنة تاريخية بين نفس الدورة التقييمية؛ يرجى اختيار دورتين مختلفتين.');
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);
      setSameCycleWarning(null);

      try {
        const res = await supervisionApi.getHistoricalComparison(schoolId, baseCycle, compareCycle);
        setData(res);
        if (!baseCycle && (res.baseCycle?.cycleId || res.baseCycle?.academicYear)) {
          setSelectedBaseCycle(String(res.baseCycle.cycleId ?? res.baseCycle.academicYear));
        }
        if (!compareCycle && res.hasPreviousCycle && (res.comparedCycle?.cycleId || res.comparedCycle?.academicYear)) {
          setSelectedCompareCycle(String(res.comparedCycle.cycleId ?? res.comparedCycle.academicYear));
        }
      } catch (err: unknown) {
        setError(extractApiErrorMessage(err, 'تعذر تحميل بيانات المقارنة التاريخية للمدرسة.'));
      } finally {
        setIsLoading(false);
      }
    },
    [schoolId]
  );

  useEffect(() => {
    void Promise.resolve().then(() => fetchComparison());
  }, [fetchComparison]);

  const handleBaseCycleChange = (newBase: string) => {
    setSelectedBaseCycle(newBase);
    if (newBase && selectedCompareCycle && newBase === selectedCompareCycle) {
      setSameCycleWarning('لا يمكن إجراء مقارنة تاريخية بين نفس الدورة التقييمية؛ يرجى اختيار دورتين مختلفتين.');
      return;
    }
    setSameCycleWarning(null);
    void fetchComparison(newBase, selectedCompareCycle);
  };

  const handleCompareCycleChange = (newCompare: string) => {
    setSelectedCompareCycle(newCompare);
    if (selectedBaseCycle && newCompare && selectedBaseCycle === newCompare) {
      setSameCycleWarning('لا يمكن إجراء مقارنة تاريخية بين نفس الدورة التقييمية؛ يرجى اختيار دورتين مختلفتين.');
      return;
    }
    setSameCycleWarning(null);
    void fetchComparison(selectedBaseCycle, newCompare);
  };

  const handleSwapCycles = () => {
    if (!selectedBaseCycle || !selectedCompareCycle || selectedBaseCycle === selectedCompareCycle) {
      return;
    }
    const nextBase = selectedCompareCycle;
    const nextCompare = selectedBaseCycle;
    setSelectedBaseCycle(nextBase);
    setSelectedCompareCycle(nextCompare);
    setSameCycleWarning(null);
    void fetchComparison(nextBase, nextCompare);
  };

  const handleExportExcel = () => {
    if (!data) return;
    setIsExportingExcel(true);
    try {
      exportHistoricalComparisonToExcel(
        data.school?.schoolName ?? 'المدرسة',
        data.baseCycle?.academicYear ?? selectedBaseCycle,
        data.comparedCycle?.academicYear ?? selectedCompareCycle,
        data.standardsDeltas ?? [],
        data.allIndicatorsDeltas ?? []
      );
      setExportSuccessMessage('تم تصدير مصفوفة المقارنة التاريخية بصيغة Excel بنجاح.');
      setTimeout(() => setExportSuccessMessage(null), 3500);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    if (!data || !schoolId) return;
    setIsExportingPdf(true);
    try {
      await supervisionApi.exportHistoricalComparisonPdf(
        schoolId,
        data.baseCycle?.cycleId ? String(data.baseCycle.cycleId) : (data.baseCycle?.academicYear ?? selectedBaseCycle),
        data.comparedCycle?.cycleId ? String(data.comparedCycle.cycleId) : (data.comparedCycle?.academicYear ?? selectedCompareCycle),
        data.school?.schoolName
      );
      setExportSuccessMessage('تم توليد وتنزيل تقرير المقارنة التاريخية PDF بنجاح.');
      setTimeout(() => setExportSuccessMessage(null), 3500);
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, 'تعذر تصدير ملف PDF للمقارنة التاريخية.'));
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <HistoricalComparisonWorkspace
      portalMode="school"
      title="المقارنة التاريخية ومؤشر التطور المؤسسي"
      data={data}
      availableCycles={data?.availableCycles ?? []}
      baseCycle={selectedBaseCycle}
      compareCycle={selectedCompareCycle}
      onBaseCycleChange={handleBaseCycleChange}
      onCompareCycleChange={handleCompareCycleChange}
      onSwapCycles={handleSwapCycles}
      isLoading={isLoading}
      error={error}
      onRetry={() => fetchComparison(selectedBaseCycle, selectedCompareCycle)}
      sameCycleWarning={sameCycleWarning}
      onExportExcel={handleExportExcel}
      onExportPdf={handleExportPdf}
      isExportingExcel={isExportingExcel}
      isExportingPdf={isExportingPdf}
      exportSuccessMessage={exportSuccessMessage}
      onOpenImprovementPlan={onNavigate ? () => onNavigate('improvement-plan') : undefined}
      onOpenRubric={onNavigate ? () => onNavigate('rubric-assessment') : undefined}
      bottomNavigation={
        onNavigate ? (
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
            <span style={{ fontSize: '13px', color: '#64748B' }}>انتقال سريع لإجراءات التحسين والتقييم:</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => onNavigate('improvement-plan')}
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
                <Target size={15} />
                <span>الانتقال إلى خطة التحسين</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('rubric-assessment')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  backgroundColor: '#F8FAFC',
                  color: '#334155',
                  border: '1px solid #CBD5E1',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <ClipboardCheck size={15} />
                <span>استمارة التقييم والرصد</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('reports')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  backgroundColor: '#F8FAFC',
                  color: '#334155',
                  border: '1px solid #CBD5E1',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <FileBarChart size={15} />
                <span>مركز التقارير والشواهد</span>
              </button>
            </div>
          </div>
        ) : undefined
      }
    />
  );
};
