/**
 * useCentralReports.ts
 * خطاف إدارة التحليلات المركزية ومؤشرات الجودة الوطنية والمقارنة التاريخية
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { supervisionApi } from '../api/supervisionApi';
import { extractApiErrorMessage } from '../../../api/apiTypes';
import type { AvailableCycleSummary, CentralReportsData, HistoricalComparisonData } from '../api/supervisionTypes';
import {
  exportCentralStandardsMatrixToExcel,
  exportHistoricalComparisonToExcel,
} from '../utils/supervisionExportUtils';

export function useCentralReports(schoolId?: number) {
  // 1. بيانات التحليلات المركزية (Screen 8)
  const [analyticsData, setAnalyticsData] = useState<CentralReportsData | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState<boolean>(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  // شريط التصفية العلوي للتحليلات
  const [selectedCycleId, setSelectedCycleId] = useState<number | string | undefined>(undefined);
  const [selectedStage, setSelectedStage] = useState<string>('');
  const [selectedGovernorate, setSelectedGovernorateState] = useState<string>('');
  const [selectedDirectorate, setSelectedDirectorate] = useState<string>('');
  const [selectedSchoolIds, setSelectedSchoolIdsState] = useState<number[]>([]);

  const setSelectedGovernorate = useCallback((gov: string) => {
    setSelectedGovernorateState(gov);
    setSelectedDirectorate('');
    setSelectedSchoolIdsState([]);
  }, []);

  // ضبط محدد المدارس مع سقف أقصى 10 مدارس
  const setSelectedSchoolIds = useCallback((ids: number[]) => {
    setSelectedSchoolIdsState(ids.slice(0, 10));
  }, []);

  // فلاتر التبويبات الداخلية
  const [selectedBenchmarkFilter, setSelectedBenchmarkFilter] = useState<string>('all');
  const [selectedStageIndex, setSelectedStageIndex] = useState<number | null>(null);

  // 2. بيانات المقارنة التاريخية التراكمية (Screen 7)
  const [historicalData, setHistoricalData] = useState<HistoricalComparisonData | null>(null);
  const [isLoadingHistorical, setIsLoadingHistorical] = useState<boolean>(false);
  const [historicalError, setHistoricalError] = useState<string | null>(null);
  const [availableCycles, setAvailableCycles] = useState<AvailableCycleSummary[]>([]);

  const [baseCycle, setBaseCycle] = useState<string>('');
  const [compareCycle, setCompareCycle] = useState<string>('');

  // جلب قائمة الدورات التقييمية المسجلة
  useEffect(() => {
    let isMounted = true;
    supervisionApi.getEvaluationCycles().then((cycles) => {
      if (isMounted && Array.isArray(cycles)) {
        setAvailableCycles(cycles);
      }
    }).catch(() => {});
    return () => { isMounted = false; };
  }, []);

  // جلب التحليلات المركزية مع تطبيق فلاتر الشريط العلوي
  const fetchAnalytics = useCallback(async () => {
    setIsLoadingAnalytics(true);
    setAnalyticsError(null);
    try {
      const result = await supervisionApi.getCentralAnalytics({
        cycle_id: selectedCycleId,
        stage: selectedStage || undefined,
        governorate: selectedGovernorate || undefined,
        directorate: selectedDirectorate || undefined,
        school_ids: selectedSchoolIds.length > 0 ? selectedSchoolIds : undefined,
      });
      setAnalyticsData(result);
      if (selectedCycleId === undefined && result.activeCycleId) {
        setSelectedCycleId(result.activeCycleId);
      }
    } catch (err: unknown) {
      setAnalyticsError(extractApiErrorMessage(err, 'تعذر استرجاع مؤشرات التحليل المركزي.'));
    } finally {
      setIsLoadingAnalytics(false);
    }
  }, [selectedCycleId, selectedStage, selectedGovernorate, selectedDirectorate, selectedSchoolIds]);

  // جلب المقارنة التاريخية لمدرسة
  const fetchHistorical = useCallback(async () => {
    if (!schoolId) {
      setIsLoadingHistorical(false);
      return;
    }
    // منع إرسال طلب غير صالح للخادم عند تطابق الدورتين المحددين
    if (baseCycle && compareCycle && baseCycle === compareCycle) {
      setIsLoadingHistorical(false);
      return;
    }
    setIsLoadingHistorical(true);
    setHistoricalError(null);
    try {
      const result = await supervisionApi.getHistoricalComparison(
        schoolId,
        baseCycle || undefined,
        compareCycle || undefined
      );
      setHistoricalData(result);
      if (!baseCycle && result?.baseCycle?.cycleId) {
        setBaseCycle(String(result.baseCycle.cycleId));
      }
      if (!compareCycle && result?.hasPreviousCycle && result?.comparedCycle?.cycleId) {
        setCompareCycle(String(result.comparedCycle.cycleId));
      }
    } catch (err: unknown) {
      setHistoricalError(extractApiErrorMessage(err, 'تعذر استرجاع المقارنة التاريخية للمدرسة.'));
    } finally {
      setIsLoadingHistorical(false);
    }
  }, [schoolId, baseCycle, compareCycle]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchAnalytics());
  }, [fetchAnalytics]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchHistorical());
  }, [fetchHistorical]);

  // تصفية المعايير بحسب المستوى
  const filteredStandardsMeans = useMemo(() => {
    if (!analyticsData?.standardsMeans) return [];
    if (selectedBenchmarkFilter === 'all') return analyticsData.standardsMeans;
    return analyticsData.standardsMeans.filter(
      (item) => item.status === selectedBenchmarkFilter
    );
  }, [analyticsData, selectedBenchmarkFilter]);

  // تصدير التحليلات المركزية إلى Excel (3 أوراق عمل RTL)
  const handleExportAnalyticsExcel = () => {
    if (analyticsData?.standardsMeans) {
      exportCentralStandardsMatrixToExcel(
        analyticsData.standardsMeans,
        analyticsData.centralSchoolsReport,
        analyticsData.allIndicatorsMeans,
        analyticsData.stageBreakdown,
        analyticsData.scopeSummary
      );
    }
  };

  // تصدير التحليلات المركزية إلى PDF (تنزيل حقيقي عبر mPDF)
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const handleExportAnalyticsPdf = async () => {
    setIsExportingPdf(true);
    try {
      await supervisionApi.exportAnalyticsPdf({
        cycle_id: selectedCycleId,
        stage: selectedStage || undefined,
        governorate: selectedGovernorate || undefined,
        directorate: selectedDirectorate || undefined,
        school_ids: selectedSchoolIds.length > 0 ? selectedSchoolIds : undefined,
      });
    } catch (err) {
      console.error(err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // تصدير المقارنة التاريخية إلى Excel
  const handleExportHistoricalExcel = () => {
    if (historicalData) {
      exportHistoricalComparisonToExcel(
        historicalData.school?.schoolName ?? 'مدرسة التقييم',
        historicalData.baseCycle?.academicYear ?? baseCycle,
        historicalData.comparedCycle?.academicYear ?? compareCycle,
        historicalData.standardsDeltas ?? [],
        historicalData.allIndicatorsDeltas ?? []
      );
    }
  };

  // تصدير المقارنة التاريخية إلى PDF
  const handleExportHistoricalPdf = async () => {
    if (!schoolId) return;
    try {
      await supervisionApi.exportHistoricalComparisonPdf(
        schoolId,
        historicalData?.baseCycle?.cycleId ? String(historicalData.baseCycle.cycleId) : (historicalData?.baseCycle?.academicYear ?? baseCycle),
        historicalData?.comparedCycle?.cycleId ? String(historicalData.comparedCycle.cycleId) : (historicalData?.comparedCycle?.academicYear ?? compareCycle),
        historicalData?.school?.schoolName
      );
    } catch (err) {
      console.error(err);
    }
  };

  return {
    // Analytics
    analyticsData,
    standardsMeans: filteredStandardsMeans,
    isLoadingAnalytics,
    analyticsError,
    refetchAnalytics: fetchAnalytics,
    selectedCycleId,
    setSelectedCycleId,
    selectedStage,
    setSelectedStage,
    selectedGovernorate,
    setSelectedGovernorate,
    selectedDirectorate,
    setSelectedDirectorate,
    selectedSchoolIds,
    setSelectedSchoolIds,
    selectedBenchmarkFilter,
    setSelectedBenchmarkFilter,
    selectedStageIndex,
    setSelectedStageIndex,
    handleExportAnalyticsExcel,
    handleExportAnalyticsPdf,
    isExportingPdf,

    // Historical
    historicalData,
    availableCycles,
    isLoadingHistorical,
    historicalError,
    refetchHistorical: fetchHistorical,
    baseCycle,
    setBaseCycle,
    compareCycle,
    setCompareCycle,
    handleExportHistoricalExcel,
    handleExportHistoricalPdf,
  };
}
