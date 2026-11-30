import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ImprovementPlanPage } from '../features/evaluation/components/improvement-plan/ImprovementPlanPage';
import { PendingIndicatorsTable } from '../features/evaluation/components/dashboard/PendingIndicatorsTable';
import type {
  CompletionRequestData,
  ImprovementPlanData,
  ImprovementPlanListItem,
  ImprovementPlanSummary,
  PendingIndicatorItem,
  PlanType,
} from '../features/evaluation/api/evaluationTypes';

const mockSelectPlan = vi.fn();
const mockSwitchPlan = vi.fn();
const mockRefreshPlansList = vi.fn().mockResolvedValue(undefined);
const mockCloneVersion = vi.fn().mockResolvedValue({ data: { planId: 2, planType: 'QualityImprovement' } });
const mockAddAction = vi.fn().mockResolvedValue(undefined);
const mockUpdateAction = vi.fn().mockResolvedValue(undefined);
const mockCreatePlan = vi.fn().mockResolvedValue(undefined);
const mockAddReviewNote = vi.fn().mockResolvedValue(undefined);
const mockRefreshPlan = vi.fn().mockResolvedValue(undefined);

const mockGetCurrentCompletionRequest = vi.fn<() => Promise<CompletionRequestData | null>>();

interface MockHookState {
  selectedPlanType: PlanType;
  plansList: ImprovementPlanListItem[];
  planData: ImprovementPlanData | null;
  summary: ImprovementPlanSummary;
  isLoading: boolean;
  isSubmitting: boolean;
}

const defaultSummary: ImprovementPlanSummary = {
  totalActions: 1,
  inProgressActions: 1,
  doneActions: 0,
  pendingActions: 0,
};

let hookState: MockHookState;

vi.mock('../features/evaluation/hooks/useImprovementPlan', () => ({
  useImprovementPlan: () => ({
    selectedPlanType: hookState.selectedPlanType,
    selectPlan: mockSelectPlan,
    switchPlan: mockSwitchPlan,
    plansList: hookState.plansList,
    refreshPlansList: mockRefreshPlansList,
    cloneVersion: mockCloneVersion,
    planData: hookState.planData,
    summary: hookState.summary,
    isLoading: hookState.isLoading,
    isSubmitting: hookState.isSubmitting,
    editingAction: null,
    setEditingAction: vi.fn(),
    addAction: mockAddAction,
    updateAction: mockUpdateAction,
    createPlan: mockCreatePlan,
    addReviewNote: mockAddReviewNote,
    refreshPlan: mockRefreshPlan,
  }),
}));

vi.mock('../features/evaluation/api/evaluatorApi', () => ({
  evaluatorApi: {
    getCurrentCompletionRequest: () => mockGetCurrentCompletionRequest(),
    exportImprovementWorkbook: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      userId: 10,
      username: 'evaluator_school',
      fullName: 'مقيّم المدرسة الاختباري',
      roles: [{ roleName: 'school_evaluator', description: 'مقيّم المدرسة' }],
    },
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

const samplePlanData: ImprovementPlanData = {
  planId: 11,
  planType: 'QualityImprovement',
  versionNumber: 1,
  parentPlanId: null,
  versionTag: 'v1',
  title: 'خطة تحسين الجودة المدرسية 2026',
  status: 'Submitted',
  startDate: '2026-09-01',
  endDate: '2026-12-30',
  areas: [
    {
      areaId: 101,
      name: 'تطوير تفعيل المختبرات المدرسية',
      indicatorCode: 'IND-03-02',
      standardCode: 'STD-03',
      standardName: 'التعليم والتعلم',
      priority: 'High',
      status: 'in_progress',
    },
  ],
  availableAreas: [
    {
      areaId: 101,
      name: 'تطوير تفعيل المختبرات المدرسية',
      indicatorCode: 'IND-03-02',
      standardCode: 'STD-03',
      standardName: 'التعليم والتعلم',
      priority: 'High',
      status: 'in_progress',
    },
  ],
  summary: defaultSummary,
  actions: [
    {
      actionId: 501,
      planId: 11,
      areaId: 101,
      areaName: 'تطوير تفعيل المختبرات المدرسية',
      title: 'تجهيز دليل التجارب العملية وتفعيله أسبوعياً',
      standardCode: 'STD-03',
      standardName: 'التعليم والتعلم',
      indicatorId: 32,
      indicatorCode: 'IND-03-02',
      indicatorName: 'توفر مصادر التعلم والمختبرات',
      score: 1,
      targetScore: 3,
      gap: 2,
      priority: 'High',
      priorityArabic: 'عالية',
      leader: 'منسق العلوم',
      startDate: '2026-09-10',
      dueDate: '2026-11-30',
      status: 'InProgress',
      statusArabic: 'قيد التنفيذ',
      completionPercentage: 45,
      progressDescription: 'تم حصر النواقص وتوزيع الجدول الأسبوعي',
    },
  ],
  reviewNotes: [],
};

const samplePlansList: ImprovementPlanListItem[] = [
  {
    planId: 11,
    planType: 'QualityImprovement',
    planTypeLabel: 'خطة تحسين الجودة المدرسية',
    title: 'خطة تحسين الجودة المدرسية 2026',
    versionNumber: 1,
    parentPlanId: null,
    versionTag: 'v1',
    academicYear: '2026/2027',
    startDate: '2026-09-01',
    endDate: '2026-12-30',
    status: 'Submitted',
    statusArabic: 'مرفوعة للمراجعة',
    overallProgressPercentage: 45,
    areasCount: 1,
    totalActions: 1,
    doneActions: 0,
    inProgressActions: 1,
    pendingActions: 0,
    delayedActions: 0,
    createdAt: '2026-09-01',
  },
];

describe('ImprovementPlanPage & PendingIndicatorsTable Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentCompletionRequest.mockResolvedValue(null);
    hookState = {
      selectedPlanType: 'QualityImprovement',
      plansList: [],
      planData: null,
      summary: { totalActions: 0, inProgressActions: 0, doneActions: 0, pendingActions: 0 },
      isLoading: true,
      isSubmitting: false,
    };
  });

  it('transitions from loading state to loaded plan without React Hooks mismatch error', async () => {
    const { rerender } = render(<ImprovementPlanPage onNavigate={vi.fn()} />);
    expect(screen.getByText('جاري تحميل خطة التحسين المدرسي...')).toBeInTheDocument();

    hookState = {
      selectedPlanType: 'QualityImprovement',
      plansList: samplePlansList,
      planData: samplePlanData,
      summary: defaultSummary,
      isLoading: false,
      isSubmitting: false,
    };

    expect(() => rerender(<ImprovementPlanPage onNavigate={vi.fn()} />)).not.toThrow();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'خطة تحسين الجودة المدرسية 2026' })).toBeInTheDocument();
      expect(screen.getByText('تجهيز دليل التجارب العملية وتفعيله أسبوعياً')).toBeInTheDocument();
    });
  });

  it('opens clone confirmation dialog safely and invokes cloneVersion on confirm', async () => {
    mockGetCurrentCompletionRequest.mockResolvedValueOnce({
      requestId: 77,
      status: 'Open',
      attemptNo: 2,
      maxAttempts: 3,
      remainingAttempts: 1,
      supervisorName: 'أ. خالد السالمي',
      issuedAt: '2026-11-20',
      completionDeadline: '2026-12-05',
      remainingDays: 5,
      supervisorGeneralNotes: 'يرجى تحديث خطة التحسين لمؤشرات البيئة المدرسية.',
      flaggedItems: [
        {
          itemId: 901,
          indicatorId: 32,
          indicatorCode: 'IND-03-02',
          indicatorTitle: 'توفر مصادر التعلم والمختبرات',
          standardTitle: 'التعليم والتعلم',
          missingDescription: 'الإجراء يحتاج توسيع نطاق التغطية',
          allowedActions: ['link_improvement_plan'],
          status: 'Pending',
          resolutionNotes: '',
        },
      ],
    });

    hookState = {
      selectedPlanType: 'QualityImprovement',
      plansList: samplePlansList,
      planData: samplePlanData,
      summary: defaultSummary,
      isLoading: false,
      isSubmitting: false,
    };

    render(<ImprovementPlanPage onNavigate={vi.fn()} />);

    const cloneBtn = await screen.findByRole('button', { name: /إنشاء نسخة جديدة \(v2\)/ });
    fireEvent.click(cloneBtn);

    expect(screen.getByText('إنشاء نسخة جديدة من خطة التحسين')).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: 'إنشاء النسخة الجديدة' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(mockCloneVersion).toHaveBeenCalledWith(11);
    });
  });

  it('PendingIndicatorsTable renders weight badges, summary breakdown pills, and weight sorting', () => {
    const items: PendingIndicatorItem[] = [
      {
        indicatorId: 1,
        code: '1.1.1',
        name: 'رؤية المدرسة ورسالتها',
        weight: 1,
        standardName: 'القيادة المدرسية',
        subStandardName: 'التخطيط الاستراتيجي',
        status: 'تقدير غير مدخل',
        scoreStatus: 'unscored',
        evidenceStatus: 'sufficient',
        evidenceCount: 2,
        coveredRequirementsCount: 2,
        mandatoryRequirementsCount: 2,
        score: null,
      },
      {
        indicatorId: 2,
        code: '2.1.3',
        name: 'تفعيل أساليب التقويم المتنوعة',
        weight: 3,
        standardName: 'التعليم والتعلم',
        subStandardName: 'نواتج التعلم',
        status: 'شواهد ناقصة',
        scoreStatus: 'scored',
        evidenceStatus: 'missing',
        evidenceCount: 1,
        coveredRequirementsCount: 1,
        mandatoryRequirementsCount: 3,
        score: 2,
      },
    ];

    const onOpenIndicator = vi.fn();
    render(<PendingIndicatorsTable indicators={items} onOpenIndicator={onOpenIndicator} />);

    expect(screen.getByText('2 عنصر بحاجة لإجراء')).toBeInTheDocument();
    expect(screen.getByText('1 غير مرصود')).toBeInTheDocument();
    expect(screen.getByText('1 شواهد ناقصة')).toBeInTheDocument();
    expect(screen.getByText('التخطيط الاستراتيجي')).toBeInTheDocument();
    expect(screen.getByText('نواتج التعلم')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    // Sort by weight descending via column header
    fireEvent.click(screen.getByTitle('انقر للفرز حسب الوزن النسبي للمؤشر'));
    const rows = screen.getAllByRole('row');
    // Row 0 is header, Row 1 should now be the weight=3 indicator (2.1.3)
    expect(rows[1]).toHaveTextContent('2.1.3');

    fireEvent.click(screen.getAllByRole('button', { name: /استكمال/ })[0]);
    expect(onOpenIndicator).toHaveBeenCalledWith(2);
  });
});
