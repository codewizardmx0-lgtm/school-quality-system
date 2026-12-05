import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EvidenceAiInspectorTab } from '../features/evaluation/components/ai-assistant/EvidenceAiInspectorTab';
import { GapAnalysisPage } from '../features/evaluation/components/ai-assistant/GapAnalysisPage';
import { findEvidenceTemplate, isCoreDocxTemplate } from '../features/evaluation/data/evidenceTemplates';

const mockGetAiMvpScope = vi.fn();
const mockGetEvidences = vi.fn();
const mockInspectEvidenceAi = vi.fn();
const mockGetEvidenceAiInspection = vi.fn();
const mockDownloadEvidenceTemplate = vi.fn();

vi.mock('../features/evaluation/api/evaluatorApi', () => ({
  evaluatorApi: {
    getAiMvpScope: (...args: unknown[]) => mockGetAiMvpScope(...args),
    getEvidences: (...args: unknown[]) => mockGetEvidences(...args),
    inspectEvidenceAi: (...args: unknown[]) => mockInspectEvidenceAi(...args),
    getEvidenceAiInspection: (...args: unknown[]) => mockGetEvidenceAiInspection(...args),
    downloadEvidenceTemplate: (...args: unknown[]) => mockDownloadEvidenceTemplate(...args),
    getImprovementSuggestions: vi.fn().mockResolvedValue({ suggestions: [], gapsCount: 0, meta: {} }),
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
    getAiRecommendations: vi.fn().mockResolvedValue({ analysisId: 0, strengths: [], improvements: [], initiatives: [] }),
    triggerAiAnalysis: vi.fn(),
  },
}));

describe('Slice 12 Finalized 5-Template DOCX Evidence AI Inspector UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockDownloadEvidenceTemplate.mockResolvedValue(undefined);
    mockGetAiMvpScope.mockResolvedValue({
      scope: {
        phase: 2,
        phaseLabel: 'الفحص الاستشاري لقوالب Word المعتمدة (.docx)',
        supportedTemplates: ['STD-01-1', 'STD-02-2', 'STD-07-2', 'STD-05-3', 'STD-06-1'],
        supportedIndicators: ['2-1-1', '3-1-2', '5-2-4', '4-2-5', '1-6'],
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
            title: 'قالب محضر التحليل الإحصائي لنتائج الطلاب والخطة العلاجية',
            standardCode: 'STD-04',
            indicatorCode: '5-2-4',
            indicatorName: 'العمل على رفع مستوى التحصيل الدراسي للمتعلمين',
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
    expect(findEvidenceTemplate('5-2-4', 'STD-04')?.id).toBe('STD-07-2');
    expect(findEvidenceTemplate('4-2-5')?.id).toBe('STD-05-3');
    expect(findEvidenceTemplate('1-6')?.id).toBe('STD-06-1');
    expect(isCoreDocxTemplate('STD-07-2')).toBe(true);
    expect(isCoreDocxTemplate('STD-01-2')).toBe(false);

    render(<GapAnalysisPage onNavigate={vi.fn()} readOnly={true} />);

    const inspectorTab = screen.getByRole('tab', { name: /فحص الشواهد \(AI\)/ });
    fireEvent.click(inspectorTab);

    await waitFor(() => {
      expect(screen.getByText('تقرير ورشة التطوير المهني')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /فحص AI/ })).toBeNull();
  });
});
