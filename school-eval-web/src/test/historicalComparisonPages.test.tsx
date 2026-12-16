import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { HistoricalPerformancePage } from '../features/evaluation/components/historical/HistoricalPerformancePage';
import { HistoricalComparisonPage } from '../features/supervision/components/reports/HistoricalComparisonPage';
import type { HistoricalComparisonData } from '../features/supervision/api/supervisionTypes';

const mockGetHistoricalComparison = vi.fn();
const mockExportHistoricalComparisonPdf = vi.fn().mockResolvedValue(undefined);
const mockGetEvaluationCycles = vi.fn().mockResolvedValue([]);
const mockGetCentralAnalytics = vi.fn().mockResolvedValue({
  availableSchools: [
    { schoolId: 6, schoolCode: 'SCH-TAIZ-2026-001', schoolName: 'مدرسة الفاروق الأساسية', stage: 'أساسي', directorate: 'المظفر' },
  ],
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: {
      userId: 10,
      username: 'evaluator_school_6',
      fullName: 'مقيّم مدرسة الفاروق',
      userType: 'school',
      schoolId: 6,
      role: 'school_evaluator',
      roles: ['school_evaluator'],
    },
  }),
}));

vi.mock('../features/supervision/api/supervisionApi', () => ({
  supervisionApi: {
    getHistoricalComparison: (...args: unknown[]) => mockGetHistoricalComparison(...args),
    exportHistoricalComparisonPdf: (...args: unknown[]) => mockExportHistoricalComparisonPdf(...args),
    getEvaluationCycles: (...args: unknown[]) => mockGetEvaluationCycles(...args),
    getCentralAnalytics: (...args: unknown[]) => mockGetCentralAnalytics(...args),
  },
}));

const sampleComparisonData: HistoricalComparisonData = {
  school: {
    schoolId: 6,
    schoolCode: 'SCH-TAIZ-2026-001',
    schoolName: 'مدرسة الفاروق الأساسية للبنين',
    governorate: 'محافظة تعز',
  },
  hasPreviousCycle: true,
  alternateFlow: false,
  isSingleCycleOnly: false,
  baseCycle: {
    cycleId: 3,
    name: 'الدورة التقييمية الثالثة',
    academicYear: '2025/2026',
    versionNo: 'v2025.1',
    versionName: 'الإصدار المحدث 2025',
  },
  comparedCycle: {
    cycleId: 1,
    name: 'الدورة التأسيسية الأولى',
    academicYear: '2023/2024',
    versionNo: 'v2024.1',
    versionName: 'الإصدار التأسيسي 2024',
  },
  isVersionMismatch: true,
  versionNotice: 'تفاوت الإصدارات بين v2024.1 و v2025.1 وفق BR-GEN-05',
  versionDiffSummary: {
    baseVersionNo: 'v2025.1',
    comparedVersionNo: 'v2024.1',
    sharedCount: 108,
    newInBaseCount: 1,
    deprecatedCount: 0,
    rewordedCount: 1,
    reweightedStandards: 1,
  },
  trajectory: {
    growthPercentage: 25.0,
    growthDirection: 'positive',
    growthPillText: 'اتجاه نمو إيجابي +25%',
    previousTotalScore: 1.8,
    currentTotalScore: 2.25,
    previousPercentage: 60.0,
    currentPercentage: 75.0,
    netDelta: 0.45,
    improvedCount: 1,
    regressedCount: 0,
    maintainedCount: 0,
    newlyEvaluatedCount: 0,
  },
  evidenceAndPlanStats: {
    previousEvidenceTotal: 2,
    currentEvidenceTotal: 5,
    previousIndicatorsWithEvidence: 1,
    currentIndicatorsWithEvidence: 1,
    previousCompletionRequests: 1,
    currentCompletionRequests: 0,
    planActionsTotal: 4,
    planActionsDone: 3,
    planProgressPercentage: 75.0,
    indicatorsCoveredByPlans: 1,
  },
  impactMetrics: {
    planGapsClosedPercentage: 75.0,
    evidenceQualityGrowthPercentage: 150.0,
    completionRequestsReductionPercentage: 100.0,
  },
  standardsDeltas: [
    {
      standardId: 1,
      code: 'STD-01',
      name: 'القيادة والحوكمة المدرسية',
      weight: 20,
      previousWeight: 18,
      weightDelta: 2,
      indicatorsCount: 1,
      previousScore: 1.8,
      currentScore: 2.25,
      delta: 0.45,
      previousPercentage: 60.0,
      currentPercentage: 75.0,
      improvedCount: 1,
      regressedCount: 0,
      maintainedCount: 0,
      trend: 'up',
      subStandards: [
        {
          subStandardId: 11,
          code: '1.1',
          name: 'التخطيط الاستراتيجي والقيادة',
          indicatorsCount: 1,
          previousScore: 1.8,
          currentScore: 2.25,
          delta: 0.45,
          currentPercentage: 75.0,
          trend: 'up',
        },
      ],
    },
  ],
  allIndicatorsDeltas: [
    {
      indicatorId: 101,
      code: 'IND-01-01',
      name: 'وضوح الرؤية والرسالة والخطة التشغيلية',
      standardId: 1,
      standardName: 'القيادة والحوكمة المدرسية',
      subStandardId: 11,
      subStandardName: 'التخطيط الاستراتيجي والقيادة',
      weight: 5,
      previousScore: 1,
      currentScore: 3,
      delta: 2,
      trend: 'improved',
      previousScoreLabel: 'متحقق جزئياً',
      currentScoreLabel: 'متميز',
      previousDescriptor: 'تتوفر خطة تشغيلية أولية دون مراجعة دورية.',
      currentDescriptor: 'تُحدَّث الخطة التشغيلية دورياً بمشاركة المجتمع المدرسي.',
      previousJustification: 'تم الاكتفاء بمسودة الخطة.',
      currentJustification: 'اعتُمدت الخطة المحدثة ونوقشت مع مجلس الآباء.',
      previousEvidenceCount: 1,
      currentEvidenceCount: 2,
      previousEvidenceDocs: [{ title: 'خطة 2024', documentType: 'خطة' }],
      currentEvidenceDocs: [{ title: 'خطة 2026 المعتمدة', documentType: 'خطة' }],
      verificationTools: ['فحص الوثائق', 'مقابلة قيادة المدرسة'],
      isIndicatorTextChanged: true,
      previousIndicatorName: 'وضوح الرؤية والرسالة',
      hasImprovementAction: true,
      improvementPlanInfo: {
        planId: 1,
        planTitle: 'خطة التطوير',
        planStatus: 'Active',
        actionsCount: 2,
        completedActionsCount: 2,
      },
    },
  ],
  cyclesTimeline: [
    {
      evaluationId: 1,
      cycleId: 1,
      name: 'الدورة التأسيسية الأولى',
      academicYear: '2023/2024',
      evaluationStatus: 'Completed',
      versionNo: 'v2024.1',
      overallScore: 1.8,
      overallPercentage: 60.0,
      evaluatedIndicatorsCount: 109,
      evidenceLinksCount: 2,
      completionRequestsCount: 1,
      improvementActionsCount: 2,
    },
    {
      evaluationId: 3,
      cycleId: 3,
      name: 'الدورة التقييمية الثالثة',
      academicYear: '2025/2026',
      evaluationStatus: 'UnderReview',
      versionNo: 'v2025.1',
      overallScore: 2.25,
      overallPercentage: 75.0,
      evaluatedIndicatorsCount: 109,
      evidenceLinksCount: 5,
      completionRequestsCount: 0,
      improvementActionsCount: 4,
    },
  ],
  availableCycles: [
    { cycleId: 3, name: 'الدورة التقييمية الثالثة', academicYear: '2025/2026' },
    { cycleId: 1, name: 'الدورة التأسيسية الأولى', academicYear: '2023/2024' },
  ],
  recommendations: ['توثيق وتعميم الممارسات الناجحة في القيادة والحوكمة.'],
};

describe('HistoricalComparison Pages (School & Supervisor)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetHistoricalComparison.mockResolvedValue(sampleComparisonData);
  });

  it('renders School HistoricalPerformancePage with accurate 3.00 scale, 4 tabs, sub-standards, and indicator comparison details', async () => {
    const onNavigate = vi.fn();
    render(<HistoricalPerformancePage onNavigate={onNavigate} />);

    await waitFor(() => {
      expect(mockGetHistoricalComparison).toHaveBeenCalledWith(6, undefined, undefined);
    });

    // التحقق من عرض الدرجة الصحيحة على مقياس 3.00 دون كتابة 2.25%
    expect(screen.getAllByText('2.25 / 3.00').length).toBeGreaterThan(0);
    expect(screen.queryByText('2.25%')).toBeNull();

    // توسيع المعيار الرئيسي لعرض المعيار الفرعي والمؤشر
    fireEvent.click(screen.getByText('القيادة والحوكمة المدرسية'));
    expect(screen.getByText(/التخطيط الاستراتيجي والقيادة/)).toBeInTheDocument();
    expect(screen.getByText('وضوح الرؤية والرسالة والخطة التشغيلية')).toBeInTheDocument();

    // توسيع المؤشر لعرض الواصف والمبرر والشواهد وأداة التحقق
    fireEvent.click(screen.getByText('وضوح الرؤية والرسالة والخطة التشغيلية'));
    expect(screen.getByText('تُحدَّث الخطة التشغيلية دورياً بمشاركة المجتمع المدرسي.')).toBeInTheDocument();
    expect(screen.getByText('اعتُمدت الخطة المحدثة ونوقشت مع مجلس الآباء.')).toBeInTheDocument();
    expect(screen.getByText('فحص الوثائق')).toBeInTheDocument();

    // التبديل إلى تبويب تحليلات النمو والدورات
    fireEvent.click(screen.getByRole('tab', { name: /تحليلات النمو والدورات/ }));
    expect(screen.getByText(/المسار الزمني المتراكم عبر جميع الدورات/)).toBeInTheDocument();

    // التبديل إلى تبويب فروقات الإصدارات المعيارية
    fireEvent.click(screen.getByRole('tab', { name: /فروقات الإصدارات المعيارية/ }));
    expect(screen.getByText(/التغيرات في أوزان المعايير/)).toBeInTheDocument();

    // التحقق من أزرار التنقل للمدرسة
    fireEvent.click(screen.getByRole('button', { name: /الانتقال إلى خطة التحسين/ }));
    expect(onNavigate).toHaveBeenCalledWith('improvement-plan');
  });

  it('renders Supervisor HistoricalComparisonPage with all 4 tabs and indicator drill-down', async () => {
    const onNavigate = vi.fn();
    render(<HistoricalComparisonPage schoolId={6} onNavigate={onNavigate} />);

    await waitFor(() => {
      expect(mockGetHistoricalComparison).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('tab', { name: /مقارنة المؤشرات التفصيلية/ }));
    expect(screen.getByText('IND-01-01')).toBeInTheDocument();

    fireEvent.click(screen.getByText('وضوح الرؤية والرسالة والخطة التشغيلية'));
    expect(screen.getByText('تتوفر خطة تشغيلية أولية دون مراجعة دورية.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /فتح سجل المتابعة والمذكرات/ }));
    expect(onNavigate).toHaveBeenCalledWith('tracking-log', { schoolId: 6 });
  });
});
