/**
 * Component: ReviewSubmissionPage
 * الشاشة 4: مركز استلام ومراجعة وتدقيق مخرجات التقييم المدرسي
 * منصة ارتقاء للتقييم الذاتي والتحسين المدرسي
 * 
 * متوافقة 100% مع:
 * - FR-SUP-03..11, UC-SUP-03, BR-MIN-02, BR-MIN-03, BR-SCH-03
 * - عرض كامل 100% (Full-Width Layout) بدون العمود الجانبي الضيق
 * - شريط علوي مدمج لاختيار المدارس المستلم مخرجاتها مع مزامنة القائمة الجانبية تلقائياً
 * - 4 تبويبات رئيسية عريضة وشاملة:
 *   1. شجرة المعايير والتقييم الذاتي (109 مؤشرات مع واصفات الروبك الرباعية ورصد النواقص)
 *   2. مستودع وجرد الشواهد الميدانية (إحصائيات الوثائق الفريدة الحقيقية، خزانة الوثائق، وجرد الشواهد)
 *   3. خطة تحسين الأداء المدرسية (مجالات التحسين، الفجوة المعيارية، جدول الإجراءات التنفيذية)
 *   4. نتائج الفحص الآلي والقرار الإشرافي (الفحص الآلي، سجل النواقص، ضوابط الحوكمة، خيارات القرار)
 */

import React, { useState, useEffect } from 'react';
import type { PreloadedCompletionItem } from '../../api/supervisionTypes';
import {
  Building2,
  ChevronRight,
  RefreshCw,
  FileText,
  FileSpreadsheet,
  AlertTriangle,
  Layers,
  FolderGit2,
  TrendingUp,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { supervisionApi } from '../../api/supervisionApi';
import { useSubmissionsReview } from '../../hooks/useSubmissionsReview';
import { SupervisionStandardsTreeTab } from './SupervisionStandardsTreeTab';
import { SupervisionEvidenceVaultTab } from './SupervisionEvidenceVaultTab';
import { SupervisionImprovementPlanTab } from './SupervisionImprovementPlanTab';
import { SupervisionDecisionTab } from './SupervisionDecisionTab';
import { EmptySupervisionState } from '../common/EmptySupervisionState';
import { UnifiedTabs } from '../../../../components/ui/UnifiedTabs';
import type { SupervisionScreenKey } from '../../api/supervisionTypes';

interface ReviewSubmissionPageProps {
  submissionId?: number;
  schoolId?: number;
  initialTab?: 'standards' | 'vault' | 'plan' | 'decision';
  onSelectSchool?: (schoolId: number, schoolName: string) => void;
  onNavigate: (
    screen: SupervisionScreenKey,
    params?: { submissionId?: number; schoolId?: number; preloadedItems?: PreloadedCompletionItem[]; targetTab?: string }
  ) => void;
}

export const ReviewSubmissionPage: React.FC<ReviewSubmissionPageProps> = ({
  submissionId,
  schoolId: _schoolId,
  initialTab = 'standards',
  onSelectSchool,
  onNavigate,
}) => {
  const {
    reviewData,
    isLoading,
    error,
    refetch,
    availableSubmissions,
    isLoadingAvailable,
  } = useSubmissionsReview(submissionId);

  // التبويب النشط (افتراضياً: شجرة المعايير)
  const [activeTab, setActiveTab] = useState<'standards' | 'vault' | 'plan' | 'decision'>(initialTab);

  useEffect(() => {
    if (initialTab) {
      void Promise.resolve().then(() => setActiveTab(initialTab));
    }
  }, [initialTab]);
  const [targetIndicatorId, setTargetIndicatorId] = useState<number | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // الانتقال المباشر للمؤشر في شجرة المعايير
  const handleNavigateToIndicator = (indicatorId: number) => {
    setActiveTab('standards');
    setTargetIndicatorId(indicatorId);
  };

  // تصدير PDF مصادق
  const handleExportPdf = async () => {
    if (!reviewData) return;
    setIsExportingPdf(true);
    try {
      await supervisionApi.exportEvaluationPdf(reviewData.evaluationId, reviewData.school?.schoolName);
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'تعذر تصدير تقرير التقييم PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // تصدير Excel مصادق
  const handleExportExcel = async () => {
    if (!reviewData) return;
    setIsExportingExcel(true);
    try {
      await supervisionApi.exportEvaluationExcel(reviewData.evaluationId, reviewData.school?.schoolName);
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'تعذر تصدير سجل التقييم Excel.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  // مزامنة المدرسة المختارة مع الشريط الجانبي والـ Layout
  useEffect(() => {
    if (reviewData?.school && onSelectSchool) {
      onSelectSchool(
        reviewData.school.schoolId,
        reviewData.school.schoolName || 'مدرسة التقييم'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewData?.school?.schoolId, reviewData?.school?.schoolName, onSelectSchool]);

  // حالة عدم وجود أي مخرجات متاحة للمراجعة
  if (!isLoadingAvailable && availableSubmissions.length === 0 && !reviewData && !isLoading) {
    return (
      <div style={{ padding: '32px', maxWidth: '1440px', margin: '0 auto' }}>
        <EmptySupervisionState
          title="لا توجد مخرجات تقييم مرفوعة حالياً للمراجعة"
          description="لم تقم أي مدرسة برفع مخرج تقييمها الذاتي في نطاقك الجغرافي حتى الآن، أو أن كافة المدارس ما زالت في مرحلة المسودة والإعداد الميداني."
          actionText="العودة للوحة المتابعة المركزية"
          onAction={() => onNavigate('dashboard')}
        />
      </div>
    );
  }

  // حالة التحميل الأولي
  if (isLoading && !reviewData) {
    return (
      <div style={{ padding: '32px', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ height: '70px', borderRadius: '12px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
        <div style={{ height: '54px', borderRadius: '10px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
        <div style={{ height: '360px', borderRadius: '12px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
      </div>
    );
  }

  // حالة حدوث خطأ
  if (error && !reviewData) {
    return (
      <div style={{ padding: '32px', maxWidth: '1440px', margin: '0 auto' }}>
        <div
          style={{
            padding: '24px',
            borderRadius: '12px',
            backgroundColor: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#DC2626',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
            <AlertTriangle size={18} />
            <span>تعذر تحميل مخرج التقييم المطلوب</span>
          </div>
          <p style={{ margin: 0, fontSize: '13px' }}>{error}</p>
          <button
            type="button"
            onClick={refetch}
            style={{
              alignSelf: 'flex-start',
              padding: '8px 16px',
              borderRadius: '8px',
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '12px',
            }}
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  if (!reviewData) return null;

  const school = reviewData.school;
  const status = reviewData.status;
  const isReReview = reviewData.isReReview || reviewData.attemptNo > 1;
  const attemptNo = reviewData.attemptNo || 1;
  const deficienciesCount = reviewData.deficienciesCount || 0;

  // شارة حالة المخرج
  const statusConfig = {
    Completed: { label: 'مكتمل المراجعة', bg: '#DCFCE7', text: '#15803D', border: '#86EFAC' },
    NeedsCompletion: { label: 'يحتاج استكمال', bg: '#FEF3C7', text: '#B45309', border: '#FCD34D' },
    Submitted: { label: 'مرفوع جديد', bg: 'var(--brand-soft)', text: 'var(--brand-primary-hover)', border: 'var(--brand-border)' },
    UnderReview: { label: 'قيد التدقيق الإشرافي', bg: 'var(--sem-info-bg)', text: 'var(--brand-text)', border: 'var(--sem-info-border)' },
    Draft: { label: 'مسودة', bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
  }[status] || { label: status, bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' };

  return (
    <div style={{ padding: '24px 32px', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. مسار التصفح (Breadcrumb) وأدوات التصدير */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#64748B' }}>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: 'var(--brand-primary)',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            لوحة المتابعة المركزية
          </button>
          <ChevronRight size={14} />
          <span style={{ color: '#1E293B', fontWeight: 700 }}>
            مركز استلام ومراجعة المخرجات
          </span>
        </div>

        {/* أزرار التصدير وتحديث البيانات */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={refetch}
            title="تحديث بيانات المخرج"
            style={{
              padding: '7px 12px',
              borderRadius: '8px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              color: '#475569',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            <RefreshCw size={13} />
            تحديث
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              color: '#1E293B',
              cursor: isExportingPdf ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              fontWeight: 600,
              opacity: isExportingPdf ? 0.7 : 1,
            }}
          >
            {isExportingPdf ? (
              <Loader2 size={14} className="animate-spin" color="#DC2626" />
            ) : (
              <FileText size={14} color="#DC2626" />
            )}
            {isExportingPdf ? 'جارِ التصدير...' : 'تصدير تقرير الجودة (PDF)'}
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              color: '#1E293B',
              cursor: isExportingExcel ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              fontWeight: 600,
              opacity: isExportingExcel ? 0.7 : 1,
            }}
          >
            {isExportingExcel ? (
              <Loader2 size={14} className="animate-spin" color="#16A34A" />
            ) : (
              <FileSpreadsheet size={14} color="#16A34A" />
            )}
            {isExportingExcel ? 'جارِ التصدير...' : 'تصدير سجل المراجعة (Excel)'}
          </button>
        </div>
      </div>

      {/* 2. شريط السياق المقتضب للمدرسة (تمت إزالة محول المدرسة المكرر للاكتفاء بـ SchoolContextBar) */}
      <div
        style={{
          padding: '14px 20px',
          borderRadius: '14px',
          backgroundColor: '#FFFFFF',
          border: '1px solid #E2E8F0',
          boxShadow: 'var(--shadow-card)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '240px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Building2 size={20} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#0F172A' }}>
              {school.schoolName}
            </h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px', fontSize: '12px', color: '#64748B' }}>
              <span>{school.schoolCode}</span>
              <span>•</span>
              <span>{school.educationalStage}</span>
              <span>•</span>
              <span>{school.directorate} ({school.governorate})</span>
            </div>
          </div>
        </div>

        {/* الشارات والحالة */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* شارة إعادة المراجعة إن كانت المحاولة > 1 */}
          {isReReview && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 800,
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary-hover)',
                border: '1.5px solid var(--brand-border)',
              }}
            >
              <RefreshCw size={13} />
              إعادة مراجعة (المحاولة {attemptNo})
            </span>
          )}

          {/* شارة الحالة الرسمية للمخرج */}
          <span
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 800,
              backgroundColor: statusConfig.bg,
              color: statusConfig.text,
              border: `1px solid ${statusConfig.border}`,
            }}
          >
            {statusConfig.label}
          </span>
        </div>
      </div>

      {/* 3. شريط التبويبات الأربعة الرئيسية الموحد */}
      <UnifiedTabs
        fullWidth
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'standards',
            label: 'شجرة المعايير',
            icon: <Layers size={15} />,
            badge: 109,
          },
          {
            id: 'vault',
            label: 'الشواهد والوثائق',
            icon: <FolderGit2 size={15} />,
            badge: reviewData.vault?.stats?.totalDocuments,
          },
          {
            id: 'plan',
            label: 'خطة التحسين',
            icon: <TrendingUp size={15} />,
            badge: reviewData.planDetails?.stats?.totalActions ?? reviewData.improvementPlan?.actionsCount,
          },
          {
            id: 'decision',
            label: 'الفحص والقرار',
            icon: <ShieldCheck size={15} />,
            badge: deficienciesCount > 0 ? `${deficienciesCount} نقص` : undefined,
            badgeVariant: 'danger',
          },
        ]}
      />

      {/* 4. محتوى التبويب المختار */}
      <div>
        {activeTab === 'standards' && (
          <SupervisionStandardsTreeTab
            standards={reviewData.standards || []}
            evaluationId={reviewData.evaluationId}
            submissionId={reviewData.submissionId}
            isReadOnly={status === 'Completed'}
            onDeficiencyUpdated={refetch}
            targetIndicatorId={targetIndicatorId}
          />
        )}

        {activeTab === 'vault' && (
          <SupervisionEvidenceVaultTab
            vault={reviewData.vault}
            evidenceInventory={reviewData.evidenceInventory}
            standards={reviewData.standards || []}
          />
        )}

        {activeTab === 'plan' && (
          <SupervisionImprovementPlanTab
            planDetails={reviewData.planDetails}
            plans={reviewData.plans || reviewData.allPlans || (reviewData.planDetails ? [reviewData.planDetails] : [])}
            lowIndicatorsMatrix={reviewData.lowIndicatorsMatrix}
            indicatorsAudit={reviewData.indicators}
            onNavigateToIndicator={handleNavigateToIndicator}
          />
        )}

        {activeTab === 'decision' && (
          <SupervisionDecisionTab
            data={reviewData}
            evaluationId={reviewData.evaluationId}
            submissionId={reviewData.submissionId}
            onDecisionSuccess={() => {
              refetch();
            }}
            onNavigateToCompletionRequest={() => {
              onNavigate('completion-requests', {
                submissionId: reviewData.submissionId,
                schoolId: reviewData.school.schoolId,
                preloadedItems: reviewData.deficienciesList?.map((d) => ({
                  indicatorId: d.indicatorId,
                  code: d.indicatorCode,
                  title: d.indicatorTitle,
                  defectReason: d.note,
                  grantedPermission: 'UploadEvidence',
                  directives: d.directives || 'استيفاء الوثائق والشواهد اللازمة وفق أداة التحقق المقررة.',
                })),
              });
            }}
          />
        )}
      </div>
    </div>
  );
};
