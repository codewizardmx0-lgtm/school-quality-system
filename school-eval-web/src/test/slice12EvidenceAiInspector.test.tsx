import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EvidenceAiInspectorTab } from '../features/evaluation/components/ai-assistant/EvidenceAiInspectorTab';
import { GapAnalysisPage } from '../features/evaluation/components/ai-assistant/GapAnalysisPage';

const mockGetAiMvpScope = vi.fn();
const mockGetEvidences = vi.fn();
const mockInspectEvidenceAi = vi.fn();
const mockGetEvidenceAiInspection = vi.fn();

vi.mock('../features/evaluation/api/evaluatorApi', () => ({
  evaluatorApi: {
    getAiMvpScope: (...args: unknown[]) => mockGetAiMvpScope(...args),
    getEvidences: (...args: unknown[]) => mockGetEvidences(...args),
    inspectEvidenceAi: (...args: unknown[]) => mockInspectEvidenceAi(...args),
    getEvidenceAiInspection: (...args: unknown[]) => mockGetEvidenceAiInspection(...args),
    getImprovementSuggestions: vi.fn().mockResolvedValue({ suggestions: [], gapsCount: 0, meta: {} }),
    getDiscrepanciesAudit: vi.fn().mockResolvedValue({ summary: { totalDiscrepancies: 0, criticalCount: 0, mediumCount: 0, warningCount: 0, evaluatedIndicatorsCount: 0, auditPassed: true }, cases: [] }),
    getAiRecommendations: vi.fn().mockResolvedValue({ analysisId: 0, strengths: [], improvements: [], initiatives: [] }),
    triggerAiAnalysis: vi.fn(),
  },
}));

describe('Slice 12 MVP Stage 1 Evidence AI Inspector UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();

    mockGetAiMvpScope.mockResolvedValue({
      scope: {
        phase: 1,
        phaseLabel: 'المرحلة 1 — الإكمال المبدئي (MVP)',
        supportedTemplates: ['STD-01-1'],
        supportedIndicators: ['2-1-1'],
        nextPhasePreview: 'المرحلة 2: التوسع إلى أهم 5 قوالب',
      },
      provider: {
        configuredDriver: 'gemini',
        activeModel: 'deterministic-fallback',
        hasLiveKey: false,
        supportsBinary: false,
      },
    });

    mockGetEvidences.mockResolvedValue({
      vaultStats: { totalEvidences: 1 },
      evidences: [
        {
          id: 55,
          documentId: 20,
          title: 'الخطة العامة السنوية للمدرسة',
          fileName: 'annual_plan.pdf',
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
          latestAiInspection: null,
        },
      ],
    });

    mockInspectEvidenceAi.mockResolvedValue({
      inspectionId: 10,
      documentVersionId: 55,
      documentTitle: 'الخطة العامة السنوية للمدرسة',
      indicatorId: 2,
      indicatorCode: '2-1-1',
      indicatorName: 'ترجمة الرؤية والرسالة إلى خطط استراتيجية وتنفيذية',
      templateId: 'STD-01-1',
      aiProvider: 'deterministic-fallback',
      aiProviderLabel: 'الوضع المحلي الاحتياطي (بدون API خارجي)',
      complianceStatus: 'partial',
      complianceStatusLabel: 'مطابق جزئياً — يحتاج استكمال',
      complianceScore: 75,
      extractedSummary: 'ملخص تجريبي للخطة السنوية.',
      matchedElements: ['بطاقة تعريف الشاهد', 'مجالات الخطة ومكوناتها'],
      missingElements: ['كشف ومشاركة الأطراف المعنية (محضر المشاركة المجتمعية)'],
      inspectedAt: '2026-12-05T12:00:00Z',
      governanceNotice: 'فحص استشاري تمكيني (BR-AI-01) لا يغيّر درجة التقييم الرسمية أو قرار المقيّم.',
    });
  });

  it('prompts for one-time privacy confirmation on PDF and renders AI inspection findings', async () => {
    const onToast = vi.fn();
    render(<EvidenceAiInspectorTab onToast={onToast} />);

    await waitFor(() => {
      expect(screen.getByText('الخطة العامة السنوية للمدرسة')).toBeInTheDocument();
    });

    const inspectBtn = screen.getByRole('button', { name: /فحص AI \(STD-01-1\)/ });
    fireEvent.click(inspectBtn);

    // ظهور نافذة تأكيد الخصوصية قبل فحص ملف PDF
    expect(screen.getByText('تأكيد الخصوصية قبل فحص الشاهد')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /موافق — ابدأ الفحص الاستشاري/ }));

    await waitFor(() => {
      expect(mockInspectEvidenceAi).toHaveBeenCalledWith(55, {
        templateId: 'STD-01-1',
        indicatorId: undefined,
      });
    });

    expect(screen.getByText(/نسبة التطابق الاسترشادية: 75%/)).toBeInTheDocument();
    expect(screen.getByText('ملخص تجريبي للخطة السنوية.')).toBeInTheDocument();
    expect(screen.getByText('كشف ومشاركة الأطراف المعنية (محضر المشاركة المجتمعية)')).toBeInTheDocument();
  });

  it('hides inspection trigger button when readOnly=true and renders tab inside GapAnalysisPage', async () => {
    render(<GapAnalysisPage onNavigate={vi.fn()} readOnly={true} />);

    const inspectorTab = screen.getByRole('tab', { name: /فحص الشواهد \(AI — MVP\)/ });
    fireEvent.click(inspectorTab);

    await waitFor(() => {
      expect(screen.getByText('الخطة العامة السنوية للمدرسة')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /فحص AI/ })).toBeNull();
  });
});
