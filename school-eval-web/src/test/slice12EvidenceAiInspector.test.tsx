import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EvidenceAiInspectorTab } from '../features/evaluation/components/ai-assistant/EvidenceAiInspectorTab';
import { GapAnalysisPage } from '../features/evaluation/components/ai-assistant/GapAnalysisPage';
import { findEvidenceTemplate, isCoreDocxTemplate } from '../features/evaluation/data/evidenceTemplates';

const mockGetAiMvpScope = vi.fn();
const mockGetEvidences = vi.fn();
const mockInspectEvidenceAi = vi.fn();
const mockGetEvidenceAiInspection = vi.fn();
const mockCheckEvidenceAiReadiness = vi.fn();
const mockDownloadEvidenceTemplate = vi.fn();
const mockGetAiRecommendations = vi.fn();
const mockUpdateAiRecommendationStatus = vi.fn();
const mockTriggerAiAnalysis = vi.fn();

vi.mock('../features/evaluation/api/evaluatorApi', () => ({
  evaluatorApi: {
    getAiMvpScope: (...args: unknown[]) => mockGetAiMvpScope(...args),
    getEvidences: (...args: unknown[]) => mockGetEvidences(...args),
    inspectEvidenceAi: (...args: unknown[]) => mockInspectEvidenceAi(...args),
    getEvidenceAiInspection: (...args: unknown[]) => mockGetEvidenceAiInspection(...args),
    checkEvidenceAiReadiness: (...args: unknown[]) => mockCheckEvidenceAiReadiness(...args),
    downloadEvidenceTemplate: (...args: unknown[]) => mockDownloadEvidenceTemplate(...args),
    getImprovementSuggestions: vi.fn().mockResolvedValue([]),
    getDiscrepanciesAudit: vi.fn().mockResolvedValue({
      summary: {
        totalDiscrepancies: 0,
        criticalCount: 0,
        mediumCount: 0,
        warningCount: 0,
        evaluatedIndicatorsCount: 0,
        auditPassed: true,
      },
      cases: [],
    }),
    getAiRecommendations: (...args: unknown[]) => mockGetAiRecommendations(...args),
    updateAiRecommendationStatus: (...args: unknown[]) => mockUpdateAiRecommendationStatus(...args),
    triggerAiAnalysis: (...args: unknown[]) => mockTriggerAiAnalysis(...args),
    getSchoolImprovementPlans: vi.fn().mockResolvedValue([]),
    createImprovementAction: vi.fn().mockResolvedValue({}),
  },
}));

describe('Slice 12 Finalized 5-Template DOCX Evidence AI Inspector UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockDownloadEvidenceTemplate.mockResolvedValue(undefined);
    mockCheckEvidenceAiReadiness.mockResolvedValue({
      documentVersionId: 55,
      status: 'ready_gemini',
      willCallGemini: true,
      label: 'جاهز للفحص عبر Gemini (gemini-3.5-flash-lite)',
      reason: 'ملف صالح بمحتوى فعلي (140 حرفاً).',
      meaningfulCharCount: 140,
      minRequiredChars: 35,
      matchedTemplateId: 'STD-02-2',
      matchedIndicatorCode: '3-1-2',
      configuredModel: 'gemini-3.5-flash-lite',
    });
    mockGetEvidenceAiInspection.mockResolvedValue({
      inspectionId: 10,
      documentVersionId: 55,
      documentTitle: 'تقرير ورشة التطوير المهني',
      indicatorId: 12,
      indicatorCode: '3-1-2',
      indicatorName: 'خطة تدريب المعلمين وفقاً للاحتياجات التدريبية',
      templateId: 'STD-02-2',
      aiProvider: 'gemini-2.5-flash',
      aiProviderLabel: 'gemini-2.5-flash',
      complianceStatus: 'compliant',
      complianceStatusLabel: 'مطابق للقالب والمتطلبات',
      complianceScore: 90,
      extractedSummary: 'تقرير ورشة متكامل يوثق الأهداف والحضور والتوصيات.',
      matchedElements: ['بطاقة تعريف الشاهد'],
      missingElements: [],
      inspectedAt: '2026-12-05T12:00:00Z',
      governanceNotice: 'فحص استشاري تمكيني (BR-AI-01) لا يغيّر درجة التقييم الرسمية أو قرار المقيّم.',
    });
    mockUpdateAiRecommendationStatus.mockResolvedValue({
      id: 301,
      title: 'خطة المتابعة الصفية المطورة',
      description: 'زيارات أسبوعية | مؤشر قياس الأثر: 95% تغطية',
      priority: 'High',
      status: 'Modified',
      humanModifications: 'تعديل شامل من المقيّم',
    });
    mockGetAiRecommendations.mockResolvedValue({
      analysisId: 99,
      aiProvider: 'gemini-3.5-flash-lite',
      summary: 'خلاصة استشارية لاختبار عرض القوة والفجوات.',
      strengths: [
        {
          id: 101,
          title: 'تفوق الأداء في مجال: الإدارة المدرسية',
          description: 'حقق المجال 12 مؤشراً بمستويات متقدمة (2 و 3) وبمتوسط جودة بلغ 2.75 من 3.00 نقاط وفق المرصود الفعلي في المدرسة. | أبرز المؤشرات المتميزة: 2-1-1، 1-2-7',
          priority: 'High',
        },
      ],
      improvements: [
        {
          id: 201,
          title: 'فجوة شاهد (3-1-2): تباين الدرجة (3/3) مع فحص الشاهد (28%)',
          description: 'صُنّف الشاهد المربوط بالمؤشر في المرحلة الأولى بحالة (non_compliant).',
          priority: 'High',
        },
      ],
      initiatives: [
        {
          id: 301,
          title: 'مبادرة تطويرية للمؤشر (3-1-2): ورش التدريب',
          description: 'تحديث خطة التدريب وتوثيق الحضور | مؤشر قياس الأثر: رفع التطابق إلى 85%.',
          priority: 'Medium',
          status: 'Accepted',
          humanModifications: null,
        },
      ],
    });
    mockGetAiMvpScope.mockResolvedValue({
      scope: {
        phase: 2,
        phaseLabel: 'الفحص الاستشاري لقوالب Word المعتمدة (.docx)',
        supportedTemplates: ['STD-01-1', 'STD-02-2', 'STD-07-2', 'STD-05-3', 'STD-06-1'],
        supportedIndicators: ['2-1-1', '3-1-2', '1-2-7', '4-2-5', '1-6'],
        allowedFormats: ['docx'],
        templates: [
          {
            templateId: 'STD-01-1',
            title: 'قالب الخطة العامة السنوية للمدرسة',
            standardCode: 'STD-01',
            indicatorCode: '2-1-1',
            indicatorName: 'ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية',
            downloadFileName: 'STD-01-1_template.docx',
          },
          {
            templateId: 'STD-02-2',
            title: 'قالب تقرير تنفيذ ورشة تدريبية وتطوير مهني أثناء الخدمة',
            standardCode: 'STD-02',
            indicatorCode: '3-1-2',
            indicatorName: 'خطة تدريب المعلمين وفقاً للاحتياجات التدريبية',
            downloadFileName: 'STD-02-2_template.docx',
          },
          {
            templateId: 'STD-07-2',
            title: 'قالب تقرير المراقبة الدورية لأداء المدرسة وخطة التحسين والتطوير',
            standardCode: 'STD-07',
            indicatorCode: '1-2-7',
            indicatorName: 'مراقبة أداء المدرسة بصفة دورية',
            downloadFileName: 'STD-07-2_template.docx',
          },
          {
            templateId: 'STD-05-3',
            title: 'قالب خطة الدفاع المدني والأمن والسلامة المدرسية وإجراءات الإخلاء',
            standardCode: 'STD-05',
            indicatorCode: '4-2-5',
            indicatorName: 'خطة للطوارئ والإخلاء والتدريب عليها بالمدرسة',
            downloadFileName: 'STD-05-3_template.docx',
          },
          {
            templateId: 'STD-06-1',
            title: 'قالب محاضر مجالس الآباء والأمهات وسجل زيارات أولياء الأمور',
            standardCode: 'STD-06',
            indicatorCode: '1-6',
            indicatorName: 'تفعيل مجلس الآباء أو الأمهات بالمدرسة',
            downloadFileName: 'STD-06-1_template.docx',
          },
        ],
        nextPhasePreview: 'نطاق العرض المعتمد: 5 قوالب .docx رسمية بمؤشر محوري لكل قالب',
      },
      provider: {
        configuredDriver: 'gemini',
        activeModel: 'gemini-2.5-flash',
        hasLiveKey: true,
        supportsBinary: false,
        geminiEndpointMode: 'vertex-express',
      },
    });

    mockGetEvidences.mockResolvedValue({
      vaultStats: { totalEvidences: 2 },
      evidences: [
        {
          id: 55,
          documentId: 20,
          title: 'تقرير ورشة التطوير المهني',
          fileName: 'workshop_report.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          fileSize: 4096,
          formattedSize: '0.01 MB',
          versionNumber: 1,
          standardCode: 'STD-02',
          standardName: 'المعلمون والكوادر الإدارية والخدمية',
          indicatorCode: '3-1-2',
          indicatorTitle: 'خطة تدريب المعلمين وفقاً للاحتياجات التدريبية',
          documentType: 'report',
          uploadedAt: '2026-12-05',
          uploadedBy: 'المقيّم',
          verificationStatus: 'Compliant',
          verificationStatusArabic: 'مطابق ومعتمد داخلياً',
          isAiPilotEligible: true,
          suggestedTemplateId: 'STD-02-2',
          isWordExtractable: true,
          latestAiInspection: null,
        },
        {
          id: 56,
          documentId: 21,
          title: 'ملف شواهد قديم PDF',
          fileName: 'legacy_scan.pdf',
          mimeType: 'application/pdf',
          fileSize: 2048,
          formattedSize: '0.01 MB',
          versionNumber: 1,
          standardCode: 'STD-01',
          standardName: 'الإدارة المدرسية',
          indicatorCode: '2-1-1',
          indicatorTitle: 'ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية',
          documentType: 'plan',
          uploadedAt: '2026-12-05',
          uploadedBy: 'المقيّم',
          verificationStatus: 'Compliant',
          verificationStatusArabic: 'مطابق ومعتمد داخلياً',
          isAiPilotEligible: true,
          suggestedTemplateId: 'STD-01-1',
          isWordExtractable: false,
          latestAiInspection: null,
        },
      ],
    });

    mockInspectEvidenceAi.mockResolvedValue({
      inspectionId: 10,
      documentVersionId: 55,
      documentTitle: 'تقرير ورشة التطوير المهني',
      indicatorId: 12,
      indicatorCode: '3-1-2',
      indicatorName: 'خطة تدريب المعلمين وفقاً للاحتياجات التدريبية',
      templateId: 'STD-02-2',
      aiProvider: 'gemini-2.5-flash',
      aiProviderLabel: 'gemini-2.5-flash',
      complianceStatus: 'compliant',
      complianceStatusLabel: 'مطابق للقالب والمتطلبات',
      complianceScore: 90,
      extractedSummary: 'تقرير ورشة متكامل يوثق الأهداف والحضور والتوصيات.',
      matchedElements: ['بطاقة تعريف الشاهد', 'كشف حضور وتوقيع المشاركين'],
      missingElements: [],
      inspectedAt: '2026-12-05T12:00:00Z',
      governanceNotice: 'فحص استشاري تمكيني (BR-AI-01) لا يغيّر درجة التقييم الرسمية أو قرار المقيّم.',
    });
  });

  it('downloads .docx templates, inspects .docx directly without ConfirmationDialog, and auto-matches indicator template', async () => {
    const onToast = vi.fn();
    render(<EvidenceAiInspectorTab onToast={onToast} />);

    await waitFor(() => {
      expect(screen.getByText('تقرير ورشة التطوير المهني')).toBeInTheDocument();
    });

    // تنزيل أحد قوالب Word الخمسة عبر apiClient Blob
    fireEvent.click(screen.getByRole('button', { name: /تحميل STD-02-2\.docx/ }));
    await waitFor(() => {
      expect(mockDownloadEvidenceTemplate).toHaveBeenCalledWith('STD-02-2', 'STD-02-2_template.docx');
    });

    // تشغيل فحص AI على ملف .docx المرتبط بـ 3-1-2 مباشرة دون نافذة ConfirmationDialog
    const inspectBtn = screen.getByRole('button', { name: /فحص AI \(STD-02-2\)/ });
    fireEvent.click(inspectBtn);

    expect(screen.queryByText('تأكيد الخصوصية قبل فحص الشاهد')).toBeNull();

    await waitFor(() => {
      expect(mockInspectEvidenceAi).toHaveBeenCalledWith(55, {
        templateId: 'STD-02-2',
        indicatorId: undefined,
      });
    });

    expect(screen.getByText(/نسبة التطابق الاسترشادية: 90%/)).toBeInTheDocument();
    expect(screen.getByText('تقرير ورشة متكامل يوثق الأهداف والحضور والتوصيات.')).toBeInTheDocument();

    // التحقق من دليل الحالات، إخفاء القائمة المنسدلة عند الربط التلقائي، وزر فحص الجاهزية، وتبديل عرض/إخفاء النتيجة الموضعي
    expect(screen.getByText(/مطابق تلقائياً: STD-02-2/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /اختيار القالب للشاهد/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /الجاهزية/ }));
    await waitFor(() => {
      expect(mockCheckEvidenceAiReadiness).toHaveBeenCalledWith(55, 'STD-02-2');
    });
    expect(screen.getByText(/جاهز للفحص عبر Gemini/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /إخفاء النتيجة/ }));
    expect(screen.queryByText('تقرير ورشة متكامل يوثق الأهداف والحضور والتوصيات.')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /عرض النتيجة/ }));
    await waitFor(() => {
      expect(mockGetEvidenceAiInspection).toHaveBeenCalledWith(55);
      expect(screen.getByText('تقرير ورشة متكامل يوثق الأهداف والحضور والتوصيات.')).toBeInTheDocument();
    });
  });

  it('shows friendly Word-only notice when attempting to inspect PDF without calling AI backend', async () => {
    const onToast = vi.fn();
    render(<EvidenceAiInspectorTab onToast={onToast} />);

    await waitFor(() => {
      expect(screen.getByText('ملف شواهد قديم PDF')).toBeInTheDocument();
    });

    const pdfInspectBtn = screen.getByRole('button', { name: /فحص \.docx فقط/ });
    fireEvent.click(pdfInspectBtn);

    expect(mockInspectEvidenceAi).not.toHaveBeenCalled();
    expect(screen.getByText('الفحص الذكي متاح حالياً لقوالب Word (.docx) فقط.')).toBeInTheDocument();
    expect(onToast).toHaveBeenCalledWith('error', 'الفحص الذكي متاح حالياً لقوالب Word (.docx) فقط.');
  });

  it('hides inspection triggers when readOnly=true and resolves all 5 indicator mappings in evidenceTemplates.ts', async () => {
    expect(findEvidenceTemplate('2-1-1')?.id).toBe('STD-01-1');
    expect(findEvidenceTemplate('3-1-2')?.id).toBe('STD-02-2');
    expect(findEvidenceTemplate('1-2-7', 'STD-07')?.id).toBe('STD-07-2');
    expect(findEvidenceTemplate('4-2-5')?.id).toBe('STD-05-3');
    expect(findEvidenceTemplate('1-6')?.id).toBe('STD-06-1');
    expect(isCoreDocxTemplate('STD-07-2')).toBe(true);
    expect(isCoreDocxTemplate('STD-01-2')).toBe(false);

    render(<GapAnalysisPage onNavigate={vi.fn()} readOnly={true} />);

    const inspectorTab = screen.getByRole('tab', { name: /1\. فحص الشواهد الذكي/ });
    fireEvent.click(inspectorTab);

    await waitFor(() => {
      expect(screen.getByText('تقرير ورشة التطوير المهني')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /فحص AI/ })).toBeNull();
  });

  it('renders 4 numbered workflow tabs, rich strengths/gaps cards, BR-MIN-03 label, and full 5-field initiative edit modal', async () => {
    render(<GapAnalysisPage onNavigate={vi.fn()} readOnly={false} />);

    expect(screen.getByRole('tab', { name: /1\. فحص الشواهد الذكي/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /2\. تدقيق التناقضات المنطقية/ })).toBeInTheDocument();
    const aiTab = screen.getByRole('tab', { name: /3\. المستشار التربوي والمبادرات/ });
    expect(aiTab).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /السجل الكمي للفجوات \(FR-SCH-16 — بدون AI\)/ })).toBeInTheDocument();

    fireEvent.click(aiTab);

    await waitFor(() => {
      expect(screen.getByText(/الإدارة المدرسية/)).toBeInTheDocument();
    });

    // تحقق من البطاقتين المتقابلتين (القوة والفجوات) ومؤشر الأثر المنفصل ولفظ مُدرجة بالخطة
    expect(screen.getByText(/2\.75 \/ 3\.00/)).toBeInTheDocument();
    expect(screen.getByText(/تحديث خطة التدريب وتوثيق الحضور/)).toBeInTheDocument();
    expect(screen.getByText(/رفع التطابق إلى 85%/)).toBeInTheDocument();
    expect(screen.getByText('مُدرجة بالخطة')).toBeInTheDocument();
    expect(screen.queryByText('معتمدة بالخطة')).toBeNull();

    // فتح نافذة التعديل الشامل (5 حقول) وتعديل المبادرة
    fireEvent.click(screen.getByRole('button', { name: /تعديل المبادرة/ }));
    expect(screen.getByLabelText('عنوان المبادرة')).toBeInTheDocument();
    expect(screen.getByLabelText('الوصف الإجرائي التفصيلي')).toBeInTheDocument();
    expect(screen.getByLabelText('مؤشر قياس الأثر القابل للقياس')).toBeInTheDocument();
    expect(screen.getByLabelText('مستوى الأولوية')).toBeInTheDocument();
    expect(screen.getByLabelText('ملاحظة المراجعة البشرية (BR-AI-02)')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('عنوان المبادرة'), {
      target: { value: 'خطة المتابعة الصفية المطورة' },
    });
    fireEvent.change(screen.getByLabelText('مؤشر قياس الأثر القابل للقياس'), {
      target: { value: '95% تغطية' },
    });
    fireEvent.change(screen.getByLabelText('مستوى الأولوية'), {
      target: { value: 'High' },
    });
    fireEvent.change(screen.getByLabelText('ملاحظة المراجعة البشرية (BR-AI-02)'), {
      target: { value: 'تعديل شامل من المقيّم' },
    });

    fireEvent.click(screen.getByRole('button', { name: /حفظ التعديلات في السجل/ }));

    await waitFor(() => {
      expect(mockUpdateAiRecommendationStatus).toHaveBeenCalledWith(
        301,
        'Modified',
        expect.objectContaining({
          title: 'خطة المتابعة الصفية المطورة',
          impactMetric: '95% تغطية',
          priority: 'High',
          humanModifications: 'تعديل شامل من المقيّم',
        })
      );
    });
  });
});
