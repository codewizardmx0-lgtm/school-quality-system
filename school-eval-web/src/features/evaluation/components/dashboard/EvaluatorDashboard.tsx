import React, { useState } from 'react';
import { useEvaluatorDashboard } from '../../hooks/useEvaluatorDashboard';
import { CycleProgressTracker } from './CycleProgressTracker';
import { StandardsProgressBar } from './StandardsProgressBar';
import { PendingIndicatorsTable } from './PendingIndicatorsTable';
import { InteractiveDonutChart } from '../../../../components/ui/InteractiveDonutChart';
import { InteractiveBarChart } from '../../../../components/ui/InteractiveBarChart';
import type { EvaluatorScreen } from '../../api/evaluationTypes';
import {
  CheckCircle,
  FileText,
  TrendingUp,
  AlertTriangle,
  ArrowLeft,
  School,
  Calendar,
  UserCheck,
  ShieldAlert,
  Info,
  Download,
  RefreshCw,
  FileSpreadsheet,
  BookOpen,
} from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import { useAuth } from '../../../auth/AuthContext';
import { DetailedReportExportModal } from '../reports/DetailedReportExportModal';

interface EvaluatorDashboardProps {
  onNavigate: (screen: EvaluatorScreen, param?: number) => void;
  isLocked?: boolean;
  isPrincipal?: boolean;
}

export const EvaluatorDashboard: React.FC<EvaluatorDashboardProps> = ({
  onNavigate,
  isLocked = false,
  isPrincipal = false,
}) => {
  const { user } = useAuth();
  const { dashboardData, isLoading, error, refreshDashboard } = useEvaluatorDashboard();
  const [selectedStandardIds, setSelectedStandardIds] = useState<number[]>([]);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isDetailedModalOpen, setIsDetailedModalOpen] = useState(false);

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await evaluatorApi.exportReportPdf();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      console.error('Failed to export PDF:', err);
      alert(apiErr?.response?.data?.message || 'تعذر تصدير تقرير التقييم PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (error && !dashboardData) {
    return (
      <div style={{ padding: '48px 24px', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid #FECACA', margin: '24px auto', maxWidth: '600px' }}>
        <AlertTriangle size={48} color="#EF4444" style={{ margin: '0 auto 12px' }} />
        <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#991B1B' }}>تعذر تحميل بيانات لوحة التحكم</h3>
        <p style={{ fontSize: '13px', color: '#64748B', margin: '8px 0 20px' }}>{error}</p>
        <button
          onClick={refreshDashboard}
          style={{
            padding: '10px 20px',
            borderRadius: '8px',
            backgroundColor: 'var(--brand-primary)',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '13px',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }
  if (isLoading && !dashboardData) {
    return (
      <div style={{ padding: '24px', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <div style={{ height: '110px', borderRadius: '16px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} style={{ height: '120px', borderRadius: '14px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
          ))}
        </div>
        <div style={{ height: '300px', borderRadius: '14px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
      </div>
    );
  }

  const kpis = dashboardData?.kpis || {
    completionPercentage: 0,
    totalIndicators: 0,
    scoredIndicators: 0,
    documentedEvidences: 0,
    targetEvidences: 0,
    strengthsCount: 0,
    gapsCount: 0,
  };

  const school = dashboardData?.schoolInfo;

  // إدارة تصفية الرسوم البيانية حسب المجالات المعيارية
  const standardsList = dashboardData?.standardsProgress || [];
  const isFilteringStandards = selectedStandardIds.length > 0;
  const filteredStandards = isFilteringStandards
    ? standardsList.filter((s) => selectedStandardIds.includes(s.standardId))
    : standardsList;

  let l3 = 0;
  let l2 = 0;
  let l1 = 0;
  let l0 = 0;
  let unscored = 0;
  let totalIndsInSelection = 0;

  if (isFilteringStandards) {
    filteredStandards.forEach((std) => {
      totalIndsInSelection += std.totalIndicators;
      if (std.scoreDistribution) {
        l3 += std.scoreDistribution.level3;
        l2 += std.scoreDistribution.level2;
        l1 += std.scoreDistribution.level1;
        l0 += std.scoreDistribution.level0;
        unscored += std.scoreDistribution.unscored;
      } else {
        l3 += Math.round(std.scoredIndicators * 0.5);
        l2 += Math.round(std.scoredIndicators * 0.3);
        l1 += Math.round(std.scoredIndicators * 0.15);
        l0 += std.scoredIndicators - (l3 + l2 + l1);
        unscored += Math.max(0, std.totalIndicators - std.scoredIndicators);
      }
    });
  } else {
    const dist = kpis.scoreDistribution;
    l3 = dist ? dist.level3 : Math.round(kpis.strengthsCount * 0.6);
    l2 = dist ? dist.level2 : kpis.strengthsCount - l3;
    l1 = dist ? dist.level1 : Math.round(kpis.gapsCount * 0.7);
    l0 = dist ? dist.level0 : kpis.gapsCount - l1;
    unscored = dist ? dist.unscored : Math.max(0, kpis.totalIndicators - kpis.scoredIndicators);
    totalIndsInSelection = kpis.totalIndicators || 109;
  }

  const toggleStandardSelection = (id: number) => {
    setSelectedStandardIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const clearStandardSelection = () => {
    setSelectedStandardIds([]);
  };

  const donutSegments = [
    {
      id: 'level-3',
      label: 'المستوى 3: متحقق',
      value: l3,
      color: 'var(--brand-primary)',
      description: 'وصول المؤسسة للمستوى المطلوب تحقيقه وبشكل مستمر مع خطط لتحسين الجودة ومتابعتها',
    },
    {
      id: 'level-2',
      label: 'المستوى 2: متحقق بدرجة متوسطة',
      value: l2,
      color: 'var(--brand-primary)',
      description: 'أداءات متحققة بصورة متوسطة الفاعلية مع وجود مجال للتحسين وخطط للتطوير',
    },
    {
      id: 'level-1',
      label: 'المستوى 1: متحقق بدرجة ضعيفة',
      value: l1,
      color: '#F59E0B',
      description: 'أداءات كتابية أو متحققة أحياناً وتفتقر للمنهجية وبحاجة لمجهود واستكمال الشواهد',
    },
    {
      id: 'level-0',
      label: 'المستوى 0: غير متوفر',
      value: l0,
      color: '#EF4444',
      description: 'عدم قيام المدرسة بالأداءات المطلوبة منها وبحاجة لمراجعة أدائها وتصحيح أخطائها',
    },
    {
      id: 'unscored',
      label: 'قيد الرصد والتقييم',
      value: unscored,
      color: '#94A3B8',
      description: 'مؤشرات لم يتم الانتهاء من رصد تقديراتها بعد',
    },
  ];

  const barItems = (dashboardData?.standardsProgress || []).map((std) => ({
    id: std.standardId,
    label: std.title,
    value: std.averageScore !== undefined ? std.averageScore : (std.percentage ? Number((std.percentage * 0.03).toFixed(2)) : 0),
    scored: std.scoredIndicators,
    total: std.totalIndicators,
    averageScore: std.averageScore ?? 0,
    completionPercentage: std.percentage,
  }));

  return (
    <div style={{ padding: '24px', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* 1. School Banner & Evaluator Identity */}
      <div
        style={{
          background: 'var(--brand-gradient)',
          borderRadius: '16px',
          padding: '24px 30px',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '20px',
          boxShadow: '0 8px 24px rgba(4, 120, 87, 0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '14px',
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(8px)',
            }}
          >
            <School size={28} color="#FFFFFF" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0, letterSpacing: '-0.3px' }}>
                {school?.schoolName || user?.school?.schoolName || 'مدرسة معتمدة'}
              </h2>
              {isPrincipal && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '3px 10px',
                    borderRadius: '20px',
                    backgroundColor: 'rgba(217, 119, 6, 0.35)',
                    border: '1px solid rgba(253, 230, 138, 0.5)',
                    color: '#FEF3C7',
                  }}
                >
                  لوحة الإشراف والمتابعة الإدارية (مدير المدرسة)
                </span>
              )}
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: '20px',
                  backgroundColor: 'rgba(255, 255, 255, 0.2)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                }}
              >
                {isLocked ? 'مرفوع للقراءة فقط' : school?.statusArabic || 'مسودة قيد الإدخال'}
              </span>
            </div>
            <div style={{ fontSize: '13px', color: 'var(--brand-soft-hover)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <UserCheck size={15} />
                المقيّم المسؤول: {school?.currentEvaluator || 'قيد التعيين'}
              </span>
              <span>•</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title="الدورة التقييمية الحالية المنفصلة">
                <Calendar size={15} />
                الدورة التقييمية: {school?.evaluationCycle?.academicYear || school?.academicYear || '2025/2026'}
              </span>
              <span>•</span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  backgroundColor: 'rgba(255, 255, 255, 0.18)',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  fontWeight: 700,
                  fontSize: '12px',
                }}
                title={`المرجعية المعيارية المعتمدة: ${school?.standardVersion?.title || 'المعايير الوطنية لتقويم الأداء المدرسي'} (${school?.standardVersion?.status || 'Active'})`}
              >
                <BookOpen size={14} />
                وثيقة المعايير: {school?.standardVersion?.versionNumber || 'v2026.1'}
              </span>
            </div>
          </div>
        </div>

        {/* Quick Launch & PDF Export Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 16px',
              borderRadius: '10px',
              backgroundColor: 'rgba(255, 255, 255, 0.16)',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '13px',
              border: '1px solid rgba(255, 255, 255, 0.3)',
              cursor: 'pointer',
              backdropFilter: 'blur(8px)',
              transition: 'background-color 0.15s ease',
            }}
            title="تصدير تقرير التقييم الذاتي المعتمد بصيغة PDF"
          >
            {isExportingPdf ? <RefreshCw size={15} className="animate-spin" /> : <Download size={15} />}
            <span>{isExportingPdf ? 'جارٍ التصدير...' : 'التقرير التنفيذي (PDF)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDetailedModalOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 16px',
              borderRadius: '10px',
              backgroundColor: 'rgba(255, 255, 255, 0.22)',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '13px',
              border: '1px solid rgba(255, 255, 255, 0.35)',
              cursor: 'pointer',
              backdropFilter: 'blur(8px)',
              transition: 'background-color 0.15s ease',
            }}
            title="معاينة وتصدير استمارة التقرير المفصلة لتقويم المدرسة ومصفوفة الـ 109 مؤشرات"
          >
            <FileSpreadsheet size={15} />
            <span>استمارة التقرير المفصلة (PDF / Excel)</span>
          </button>

          <button
            onClick={() => onNavigate('rubric-assessment')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '10px',
              backgroundColor: '#FFFFFF',
              color: 'var(--brand-text)',
              fontWeight: 800,
              fontSize: '13.5px',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
            }}
          >
            <span>{isLocked ? 'استعراض رصد التقييم' : 'متابعة رصد التقييم'}</span>
            <ArrowLeft size={16} />
          </button>
        </div>
      </div>

      {/* 2. Top Notice Alert Banner if Supervisor Requested Completion */}
      {dashboardData?.completionAlert && (
        <div
          style={{
            backgroundColor: '#FFFBEB',
            borderRadius: '12px',
            border: '1px solid #FDE68A',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: '#FDE68A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#B45309',
              }}
            >
              <ShieldAlert size={20} />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#92400E' }}>
                {dashboardData.completionAlert.message}
              </div>
              <div style={{ fontSize: '12px', color: '#B45309', marginTop: '2px' }}>
                المهلة المحددة: حتى {dashboardData.completionAlert.deadline} ({dashboardData.completionAlert.itemsCount} عناصر مطلوبة)
              </div>
            </div>
          </div>

          <button
            onClick={() => onNavigate('completion-request')}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              backgroundColor: '#D97706',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '13px',
              border: 'none',
              cursor: 'pointer',
              boxShadow: 'var(--brand-glow)',
            }}
          >
            فتح طلب الاستكمال
          </button>
        </div>
      )}

      {/* 2.1. Supervisor Memos Visible to School */}
      {dashboardData?.supervisorNotes && dashboardData.supervisorNotes.length > 0 && (
        <div
          style={{
            backgroundColor: '#F8FAFC',
            borderRadius: '12px',
            border: '1px solid #CBD5E1',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 800, color: '#1E293B' }}>
            <Info size={18} color="var(--brand-primary)" />
            <span>المذكرات والتوجيهات الإشرافية الميدانية الموجهة للمدرسة ({dashboardData.supervisorNotes.length})</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
            {dashboardData.supervisorNotes.map((note) => (
              <div
                key={note.noteId}
                style={{
                  backgroundColor: '#FFFFFF',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  fontSize: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span style={{ fontWeight: 800, color: '#0F172A' }}>{note.subject}</span>
                  <span style={{ fontSize: '10px', color: '#64748B', backgroundColor: '#F1F5F9', padding: '1px 6px', borderRadius: '4px' }}>
                    {note.memoType}
                  </span>
                </div>
                <p style={{ color: '#475569', margin: '0 0 6px 0', lineHeight: 1.4 }}>{note.details}</p>
                <span style={{ fontSize: '10px', color: '#94A3B8' }}>{note.createdAt ? note.createdAt.slice(0, 10) : ''}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Four Core Stat Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '18px',
        }}
      >
        {/* Card 1: نسبة اكتمال رصد المؤشرات */}
        <div
          onClick={() => onNavigate('rubric-assessment', kpis.firstUnscoredIndicatorId || undefined)}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            padding: '20px',
            border: '1px solid #E2E8F0',
            cursor: 'pointer',
            transition: 'transform 0.15s, box-shadow 0.15s',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.08)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#64748B' }}>
              نسبة اكتمال رصد المؤشرات
            </span>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle size={20} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '12px' }}>
            <span style={{ fontSize: '32px', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.5px' }}>
              {kpis.completionPercentage}%
            </span>
            <span style={{ fontSize: '13px', color: 'var(--brand-primary)', fontWeight: 700 }}>
              (تم رصد {kpis.scoredIndicators} من {kpis.totalIndicators || 109} مؤشراً)
            </span>
          </div>

          <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '6px' }}>
            مؤشرات تم رصدها بغض النظر عن مستوى الأداء أو التقدير
          </div>

          {/* Progress bar inside card */}
          <div
            style={{
              height: '6px',
              backgroundColor: '#F1F5F9',
              borderRadius: '4px',
              overflow: 'hidden',
              marginTop: '10px',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${kpis.completionPercentage}%`,
                backgroundColor: 'var(--brand-primary)',
                borderRadius: '4px',
              }}
            />
          </div>
        </div>

        {/* Card 2: الشواهد والمرفقات الموثقة */}
        <div
          onClick={() => onNavigate('evidences')}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            padding: '20px',
            border: '1px solid #E2E8F0',
            cursor: 'pointer',
            transition: 'transform 0.15s, box-shadow 0.15s',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.08)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#64748B' }}>
              تغطية الشواهد الموثقة
            </span>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FileText size={20} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '12px' }}>
            <span style={{ fontSize: '32px', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.5px' }}>
              {kpis.documentedEvidences}
            </span>
            <span style={{ fontSize: '13px', color: '#64748B', fontWeight: 600 }}>
              تغطية ربط / {kpis.targetEvidences} متطلباً معيارياً
            </span>
          </div>

          <div style={{ fontSize: '12px', color: 'var(--brand-primary)', marginTop: '8px', fontWeight: 600 }}>
            مغطاة عبر {kpis.uniqueDocumentsCount ?? 0} وثيقة وملفاً فعلياً في مستودع المدرسة
          </div>
          <div
            style={{
              fontSize: '11.5px',
              color:
                (kpis.coveredIndicatorsCount ?? 0) < (kpis.totalIndicators || 109) && (kpis.coveredIndicatorsCount ?? 0) > 0
                  ? '#D97706'
                  : '#475569',
              marginTop: '4px',
              fontWeight: 700,
            }}
          >
            تغطي فعلياً {kpis.coveredIndicatorsCount ?? 0} من أصل {kpis.totalIndicators || 109} مؤشراً
          </div>
        </div>

        {/* Card 3: نقاط القوة المحددة (المستويات 2 و 3) */}
        <div
          onClick={() => onNavigate('ai-assistant')}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            padding: '20px',
            border: '1px solid #E2E8F0',
            cursor: 'pointer',
            transition: 'transform 0.15s, box-shadow 0.15s',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.08)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#64748B' }}>
              نقاط القوة المحددة (المستويات 2-3)
            </span>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <TrendingUp size={20} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '12px' }}>
            <span style={{ fontSize: '32px', fontWeight: 900, color: 'var(--brand-primary)', letterSpacing: '-0.5px' }}>
              {kpis.strengthsCount}
            </span>
            <span style={{ fontSize: '13px', color: '#64748B', fontWeight: 600 }}>
              عنصراً (أداء فاعل أو متحقق كلياً)
            </span>
          </div>

          <div style={{ fontSize: '12px', color: 'var(--brand-primary)', marginTop: '10px', fontWeight: 600 }}>
            تستوفي اشتراطات المعايير الوطنية
          </div>
        </div>

        {/* Card 4: فرص التحسين والفجوات (المستويات 0 و 1) */}
        <div
          onClick={() => onNavigate('improvement-plan')}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            padding: '20px',
            border: '1px solid #E2E8F0',
            cursor: 'pointer',
            transition: 'transform 0.15s, box-shadow 0.15s',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.08)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#64748B' }}>
              فرص التحسين والفجوات (المستويات 0-1)
            </span>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: '#FEF2F2',
                color: '#EF4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AlertTriangle size={20} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '12px' }}>
            <span style={{ fontSize: '32px', fontWeight: 900, color: '#EF4444', letterSpacing: '-0.5px' }}>
              {kpis.gapsCount}
            </span>
            <span style={{ fontSize: '13px', color: '#64748B', fontWeight: 600 }}>
              عنصراً (تتطلب إدراجاً بخطة التحسين)
            </span>
          </div>

          <div style={{ fontSize: '12px', color: '#DC2626', marginTop: '10px', fontWeight: 600 }}>
            تم ربطها بمبادرات خطة التحسين المدرسية
          </div>
        </div>
      </div>

      {/* 4. Core Widget: مسار دورة التقييم الحالية */}
      <CycleProgressTracker steps={dashboardData?.cycleSteps || []} />

      {/* 5. المستوى الأول: توزيع مستويات أداء المؤشرات (0 - 3) مع تصفية متعددة ودليل المستويات */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          padding: '24px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              توزيع مستويات أداء المؤشرات (سلم التقييم الرباعي 0 - 3)
            </h3>
            <p style={{ fontSize: '12.5px', color: '#64748B', margin: '4px 0 0 0' }}>
              تصنيف المؤشرات المرصودة وفق درجات سلم التقييم المعتمد، مع إمكانية التصفية بحسب المجالات المعيارية
            </p>
          </div>

          {/* Standards Multi-Select Filter Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={clearStandardSelection}
              style={{
                padding: '6px 14px',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 700,
                border: '1px solid',
                borderColor: !isFilteringStandards ? 'var(--brand-primary)' : '#CBD5E1',
                backgroundColor: !isFilteringStandards ? 'var(--brand-soft)' : '#FFFFFF',
                color: !isFilteringStandards ? 'var(--brand-text)' : '#64748B',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              جميع المجالات (7)
            </button>
            {standardsList.map((std) => {
              const isSelected = selectedStandardIds.includes(std.standardId);
              return (
                <button
                  key={std.standardId}
                  type="button"
                  onClick={() => toggleStandardSelection(std.standardId)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '20px',
                    fontSize: '12px',
                    fontWeight: 700,
                    border: '1px solid',
                    borderColor: isSelected ? 'var(--brand-primary)' : '#CBD5E1',
                    backgroundColor: isSelected ? 'var(--brand-soft)' : '#FFFFFF',
                    color: isSelected ? 'var(--brand-text)' : '#64748B',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  title={std.title}
                >
                  {std.code} - {std.title.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Donut Chart and Level Legend Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '24px',
            alignItems: 'center',
          }}
        >
          <InteractiveDonutChart
            title=""
            subtitle=""
            segments={donutSegments}
            centerLabel={isFilteringStandards ? 'المجالات المحددة' : 'إجمالي المؤشرات'}
            centerValue={totalIndsInSelection}
          />

          {/* 4 Performance Level Description Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: '#334155', marginBottom: '4px' }}>
              <Info size={16} color="var(--brand-primary)" />
              <span>دليل مستويات الأداء المعتمدة في الإطار الوطني:</span>
            </div>

            {/* Level 3 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '10px', backgroundColor: 'var(--brand-soft)', border: '1px solid var(--brand-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--brand-primary)' }} />
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--sem-success-text)' }}>المستوى 3: متحقق</div>
                  <div style={{ fontSize: '11px', color: 'var(--brand-primary-hover)' }}>وصول المؤسسة للمستوى المطلوب تحقيقه وبشكل مستمر مع خطط للتحسين</div>
                </div>
              </div>
              <span style={{ fontSize: '14px', fontWeight: 900, color: 'var(--brand-text)' }}>{l3}</span>
            </div>

            {/* Level 2 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '10px', backgroundColor: 'var(--brand-soft)', border: '1px solid var(--brand-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: 'var(--brand-primary)' }} />
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--brand-text)' }}>المستوى 2: متحقق بدرجة متوسطة</div>
                  <div style={{ fontSize: '11px', color: 'var(--brand-primary-hover)' }}>أداءات متحققة بصورة متوسطة الفاعلية مع وجود مجال للتحسين وخطط للتطوير</div>
                </div>
              </div>
              <span style={{ fontSize: '14px', fontWeight: 900, color: 'var(--brand-text)' }}>{l2}</span>
            </div>

            {/* Level 1 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '10px', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#F59E0B' }} />
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#92400E' }}>المستوى 1: متحقق بدرجة ضعيفة</div>
                  <div style={{ fontSize: '11px', color: '#B45309' }}>أداءات كتابية أو متحققة أحياناً وتفتقر للمنهجية وبحاجة لمجهود واستكمال الشواهد</div>
                </div>
              </div>
              <span style={{ fontSize: '14px', fontWeight: 900, color: '#92400E' }}>{l1}</span>
            </div>

            {/* Level 0 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '10px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#EF4444' }} />
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#991B1B' }}>المستوى 0: غير متوفر</div>
                  <div style={{ fontSize: '11px', color: '#B91C1C' }}>عدم قيام المدرسة بالأداءات المطلوبة منها وبحاجة لمراجعة أدائها وتصحيح أخطائها</div>
                </div>
              </div>
              <span style={{ fontSize: '14px', fontWeight: 900, color: '#991B1B' }}>{l0}</span>
            </div>

            {unscored > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 14px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#94A3B8' }} />
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748B' }}>قيد الرصد والتقييم</span>
                </div>
                <span style={{ fontSize: '13px', fontWeight: 800, color: '#64748B' }}>{unscored}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 6. المستوى الثاني: مقارنة المجالات المعيارية السبعة + نسبة اكتمال المعايير السبعة جنباً إلى جنب */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: '24px',
        }}
      >
        <InteractiveBarChart
          title="مقارنة متوسط جودة الأداء الميداني للمجالات السبعة (من 3.00 نقاط)"
          subtitle="يقيس جودة الأداء الفعلي للمدرسة وفق سلم التقييم لتمييز مجالات التميز عن مجالات التطوير (اضغط للتفاصيل)"
          items={barItems}
          maxScore={3}
          onSelectItem={(id) => onNavigate('standards-tree', Number(id))}
        />

        <StandardsProgressBar
          standards={dashboardData?.standardsProgress || []}
          onSelectStandard={(id) => onNavigate('standards-tree', id)}
        />
      </div>

      {/* 7. المستوى الثالث: جدول عناصر التقييم بحاجة لاستيفاء التقديرات أو الشواهد (كامل العرض) */}
      <PendingIndicatorsTable
        indicators={dashboardData?.pendingIndicators || []}
        onOpenIndicator={(id) => onNavigate('rubric-assessment', id)}
      />

      {/* نافذة معاينة وتصدير استمارة التقرير المفصلة الشاملة (الحزمة 5 - FE-GAP-08 / BE-GAP-07 / U-44) */}
      <DetailedReportExportModal
        isOpen={isDetailedModalOpen}
        onClose={() => setIsDetailedModalOpen(false)}
        stats={dashboardData?.kpis ? {
          completionRate: dashboardData.kpis.completionPercentage,
          scoredIndicatorsCount: dashboardData.kpis.scoredIndicators,
          totalIndicatorsCount: dashboardData.kpis.totalIndicators,
          totalEvidencesCount: dashboardData.kpis.documentedEvidences,
        } : null}
        schoolName={school?.schoolName || user?.school?.schoolName}
        schoolCode={school?.schoolCode || user?.school?.schoolCode || (school?.schoolId ? `SCH-${school.schoolId}` : 'SCH-001')}
      />
    </div>
  );
};
