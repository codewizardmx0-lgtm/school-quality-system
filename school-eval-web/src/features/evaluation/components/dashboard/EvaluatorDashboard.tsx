import React, { useState } from 'react';
import { useEvaluatorDashboard } from '../../hooks/useEvaluatorDashboard';
import { UnifiedCycleLifecycleTracker } from '../../../../components/ui/UnifiedCycleLifecycleTracker';
import { StandardsProgressBar } from './StandardsProgressBar';
import { PendingIndicatorsTable } from './PendingIndicatorsTable';
import { InteractiveDonutChart } from '../../../../components/ui/InteractiveDonutChart';
import { InteractiveBarChart } from '../../../../components/ui/InteractiveBarChart';
import { InteractiveActionCard } from '../../../../components/ui/InteractiveActionCard';
import type { EvaluatorScreen } from '../../api/evaluationTypes';
import {
  CheckCircle,
  FileText,
  TrendingUp,
  AlertTriangle,
  ArrowLeft,
  School,
  UserCheck,
  ShieldAlert,
  Info,
  Download,
  RefreshCw,
  FileSpreadsheet,
} from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import { useAuth } from '../../../auth/AuthContext';
import { DetailedReportExportModal } from '../reports/DetailedReportExportModal';
import { useToast } from '../../../admin/components/common/useToast';
import { ToastNotification } from '../../../admin/components/common/ToastNotification';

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
  const [showMemosDrawer, setShowMemosDrawer] = useState(false);
  const { toasts, addToast, dismissToast } = useToast();

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await evaluatorApi.exportReportPdf();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } } };
      console.error('Failed to export PDF:', err);
      addToast('error', apiErr?.response?.data?.message || 'تعذر تصدير تقرير التقييم PDF.');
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
      <div style={{ padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '24px' }}>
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
      color: '#059669',
      description: 'وصول المؤسسة للمستوى المطلوب تحقيقه وبشكل مستمر مع خطط لتحسين الجودة ومتابعتها',
    },
    {
      id: 'level-2',
      label: 'المستوى 2: متحقق بدرجة متوسطة',
      value: l2,
      color: '#2563EB',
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
    <div style={{ padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '24px' }}>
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
            {school?.currentEvaluator && (
              <div style={{ fontSize: '13px', color: 'rgba(255, 255, 255, 0.88)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <UserCheck size={15} />
                  المقيّم المسؤول: {school.currentEvaluator}
                </span>
              </div>
            )}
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

      {/* 2. شريط التنبيهات والمذكرات المضغوط (Collapsible Strip) */}
      {(dashboardData?.completionAlert || (dashboardData?.supervisorNotes && dashboardData.supervisorNotes.length > 0)) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              padding: '12px 18px',
              borderRadius: '12px',
              backgroundColor: dashboardData?.completionAlert ? '#FFFBEB' : '#F8FAFC',
              border: dashboardData?.completionAlert ? '1px solid #FCD34D' : '1px solid #CBD5E1',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              {dashboardData?.completionAlert && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={18} color="#B45309" />
                  <span style={{ fontSize: '13px', fontWeight: 800, color: '#92400E' }}>
                    {dashboardData.completionAlert.message}
                  </span>
                  <span style={{ fontSize: '11.5px', color: '#B45309' }}>
                    (المهلة: {dashboardData.completionAlert.deadline} • {dashboardData.completionAlert.itemsCount} عناصر)
                  </span>
                </div>
              )}

              {dashboardData?.supervisorNotes && dashboardData.supervisorNotes.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Info size={16} color="var(--brand-primary)" />
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#1E293B' }}>
                    مذكرات إشرافية للمدرسة ({dashboardData.supervisorNotes.length})
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {dashboardData?.supervisorNotes && dashboardData.supervisorNotes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowMemosDrawer((prev) => !prev)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    color: '#334155',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {showMemosDrawer ? 'إخفاء المذكرات' : 'استعراض المذكرات'}
                </button>
              )}

              {dashboardData?.completionAlert && (
                <button
                  type="button"
                  onClick={() => onNavigate('completion-request')}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#D97706',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '12.5px',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  فتح طلب الاستكمال
                </button>
              )}
            </div>
          </div>

          {showMemosDrawer && dashboardData?.supervisorNotes && dashboardData.supervisorNotes.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
              {dashboardData.supervisorNotes.map((note) => (
                <div
                  key={note.noteId}
                  style={{
                    backgroundColor: '#FFFFFF',
                    padding: '12px 14px',
                    borderRadius: '10px',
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
                  <p style={{ color: '#475569', margin: '0 0 6px 0', lineHeight: 1.45 }}>{note.details}</p>
                  <span style={{ fontSize: '10px', color: '#94A3B8' }}>{note.createdAt ? note.createdAt.slice(0, 10) : ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. Four Interactive Action Cards (دلالة تفاعلية موحدة للانتقال السريع) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: '16px',
        }}
      >
        <InteractiveActionCard
          title="نسبة اكتمال رصد المؤشرات"
          value={`${kpis.completionPercentage}%`}
          suffix={`(تم رصد ${kpis.scoredIndicators} من ${kpis.totalIndicators || 109} مؤشراً)`}
          description="مؤشرات تم رصدها بغض النظر عن مستوى الأداء أو التقدير"
          progressPercent={kpis.completionPercentage}
          icon={<CheckCircle size={20} />}
          actionLabel={isLocked ? 'استعراض شاشة الرصد' : 'متابعة رصد المؤشرات'}
          onClick={() => onNavigate('rubric-assessment', kpis.firstUnscoredIndicatorId || undefined)}
        />

        <InteractiveActionCard
          title="تغطية الشواهد الموثقة"
          value={kpis.documentedEvidences}
          suffix={`ربط / ${kpis.targetEvidences} متطلباً`}
          description={`عبر ${kpis.uniqueDocumentsCount ?? 0} وثيقة • تغطي ${kpis.coveredIndicatorsCount ?? 0} من ${kpis.totalIndicators || 109} مؤشراً`}
          icon={<FileText size={20} />}
          accentTextColor="#475569"
          actionLabel="فتح مستودع الشواهد"
          onClick={() => onNavigate('evidences')}
        />

        <InteractiveActionCard
          title="نقاط القوة المحددة (المستويات 2-3)"
          value={kpis.strengthsCount}
          suffix="عنصراً فاعلاً"
          description="تستوفي اشتراطات المعايير الوطنية وتؤهل للتحليل النوعي"
          valueColor="var(--brand-primary)"
          accentTextColor="#475569"
          icon={<TrendingUp size={20} />}
          actionLabel="تحليل الفجوات والمقترحات"
          onClick={() => onNavigate('ai-assistant')}
        />

        <InteractiveActionCard
          title="فرص التحسين والفجوات (المستويات 0-1)"
          value={kpis.gapsCount}
          suffix="عنصراً يتطلب معالجة"
          description="مؤشرات ذات أولوية للربط بمبادرات خطة التحسين المدرسية"
          valueColor="#EF4444"
          accentTextColor="#475569"
          iconBgColor="#FEF2F2"
          iconColor="#EF4444"
          icon={<AlertTriangle size={20} />}
          actionLabel="إدارة خطة التحسين"
          onClick={() => onNavigate('improvement-plan')}
        />
      </div>

      {/* 4. Core Widget: رحلة دورة الجودة الوطنية (8 محطات) */}
      <UnifiedCycleLifecycleTracker
        steps={dashboardData?.lifecycleSteps || dashboardData?.cycleSteps || []}
        portalRole={isPrincipal ? 'principal' : 'evaluator'}
        onStepClick={(step) => {
          if (step.targetScreen) {
            onNavigate(step.targetScreen as EvaluatorScreen);
          }
        }}
        onCompletionActionClick={() => onNavigate('completion-request')}
      />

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
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
