/**
 * Component: SupervisionDashboardPage
 * الشاشة 1: لوحة المتابعة المركزية لحالة المدارس الميدانية ومصفوفة الحالات
 * منصة ارتقاء للتقييم الذاتي والتحسين المدرسي
 */

import React, { useMemo, useState } from 'react';
import {
  Plus,
  FileSpreadsheet,
  ShieldAlert,
  RefreshCw,
  TrendingUp,
  Calendar,
} from 'lucide-react';
import { useSupervisionDashboard } from '../../hooks/useSupervisionDashboard';
import { SupervisorKpiGrid } from './SupervisorKpiGrid';
import { SchoolsStatusMatrixTable } from './SchoolsStatusMatrixTable';
import { EmptySupervisionState } from '../common/EmptySupervisionState';
import { exportSchoolsStatusMatrixToExcel } from '../../utils/supervisionExportUtils';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';
import { UnifiedCycleLifecycleTracker } from '../../../../components/ui/UnifiedCycleLifecycleTracker';
import type { CycleStep } from '../../../evaluation/api/evaluationTypes';
import type { SupervisionScreenKey } from '../../api/supervisionTypes';

interface SupervisionDashboardPageProps {
  cycleId?: number;
  onNavigate: (
    screen: SupervisionScreenKey,
    params?: { cycleId?: number; submissionId?: number; schoolId?: number; schoolName?: string }
  ) => void;
}

export const SupervisionDashboardPage: React.FC<SupervisionDashboardPageProps> = ({
  cycleId,
  onNavigate,
}) => {
  const {
    dashboardData,
    schools,
    totalCount,
    kpis,
    governanceCallout,
    scope,
    isLoading,
    error,
    refetch,
    searchTerm,
    setSearchTerm,
    setStatusFilter,
    setStageFilter,
  } = useSupervisionDashboard(cycleId);

  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedStages, setSelectedStages] = useState<string[]>([]);
  const [selectedGovs, setSelectedGovs] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<'default' | 'schoolName' | 'progress' | 'requests'>('default');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const statusCounts = useMemo(() => {
    const raw = dashboardData?.schools || [];
    return {
      all: raw.length,
      Submitted: raw.filter((s) => s.outputStatus === 'Submitted').length,
      NeedsCompletion: raw.filter((s) => s.outputStatus === 'NeedsCompletion').length,
      UnderReview: raw.filter((s) => s.outputStatus === 'UnderReview').length,
      Completed: raw.filter((s) => s.outputStatus === 'Completed').length,
      Delayed: raw.filter((s) => s.isDelayed).length,
      Draft: raw.filter((s) => s.outputStatus === 'Draft').length,
    };
  }, [dashboardData?.schools]);

  const isCentralSupervisor = !scope?.governorate;

  const availableGovs = useMemo(() => {
    const set = new Set<string>();
    (dashboardData?.schools || []).forEach((s) => {
      if (s.governorate) set.add(s.governorate);
    });
    return Array.from(set);
  }, [dashboardData?.schools]);

  const displayedSchools = useMemo(() => {
    let list = [...(dashboardData?.schools || [])];

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.schoolName?.toLowerCase().includes(q) ||
          s.schoolCode?.toLowerCase().includes(q) ||
          s.principalName?.toLowerCase().includes(q) ||
          s.evaluatorName?.toLowerCase().includes(q) ||
          s.governorate?.toLowerCase().includes(q) ||
          s.directorate?.toLowerCase().includes(q)
      );
    }

    if (selectedStatuses.length > 0) {
      list = list.filter((s) => {
        if (selectedStatuses.includes('Delayed') && s.isDelayed) return true;
        return selectedStatuses.includes(s.outputStatus);
      });
    }

    if (selectedStages.length > 0) {
      list = list.filter((s) => selectedStages.some((st) => (s.educationalStage || '').includes(st)));
    }

    if (selectedGovs.length > 0) {
      list = list.filter((s) => selectedGovs.includes(s.governorate || ''));
    }

    if (sortKey !== 'default') {
      list.sort((a, b) => {
        let diff = 0;
        if (sortKey === 'schoolName') {
          diff = (a.schoolName || '').localeCompare(b.schoolName || '', 'ar');
        } else if (sortKey === 'progress') {
          diff = (a.selfEvaluationProgress || 0) - (b.selfEvaluationProgress || 0);
        } else if (sortKey === 'requests') {
          diff = (a.completionRequestsCount || 0) - (b.completionRequestsCount || 0);
        }
        return sortDirection === 'asc' ? diff : -diff;
      });
    }

    return list;
  }, [dashboardData?.schools, searchTerm, selectedStatuses, selectedStages, selectedGovs, sortKey, sortDirection]);

  const activeKpiFilter = selectedStatuses.length === 1 ? selectedStatuses[0] : 'all';

  return (
    <div style={{ padding: '24px 32px', width: '100%', boxSizing: 'border-box' }}>
      {/* 1. الترويسة الرئيسية والإجراء البارز */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          marginBottom: '20px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--brand-primary)',
                backgroundColor: 'var(--brand-soft)',
                padding: '2px 8px',
                borderRadius: '999px',
              }}
            >
              منصة ارتقاء • الإدارة العامة لتقويم الجودة المدرسية
            </span>
          </div>
          <h1
            style={{
              fontSize: '22px',
              fontWeight: 800,
              color: '#0F172A',
              letterSpacing: '-0.3px',
              margin: 0,
            }}
          >
            لوحة المتابعة المركزية لحالة المدارس الميدانية
          </h1>
          <p style={{ fontSize: '13px', color: '#64748B', marginTop: '4px', margin: 0 }}>
            رصد مباشر لتقدم مخرجات التقييم الذاتي وتدقيق الشواهد لنطاق {scope?.governorate ? `محافظة ${scope.governorate}` : (scope?.name || 'الإشراف المركزي العام')} ({totalCount} مدرسة)
          </p>
        </div>

        {/* أزرار الإجراءات الرئيسية */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* تصدير المصفوفة Excel */}
          <button
            type="button"
            onClick={() => exportSchoolsStatusMatrixToExcel(displayedSchools)}
            title="تصدير مصفوفة حالة المدارس إلى جدول Excel (.xlsx)"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 14px',
              backgroundColor: '#FFFFFF',
              color: 'var(--brand-primary)',
              border: '1px solid var(--brand-border)',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--brand-soft)';
              e.currentTarget.style.borderColor = 'var(--brand-primary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#FFFFFF';
              e.currentTarget.style.borderColor = 'var(--brand-border)';
            }}
          >
            <FileSpreadsheet size={16} />
            <span>تصدير المصفوفة (XLSX)</span>
          </button>

          {/* زر سجل الدورات التقييمية */}
          <button
            type="button"
            onClick={() => onNavigate('cycles-list')}
            title="الانتقال إلى سجل وإدارة دورات التقييم"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 14px',
              backgroundColor: '#FFFFFF',
              color: '#1E293B',
              border: '1px solid #CBD5E1',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#F1F5F9';
              e.currentTarget.style.borderColor = '#94A3B8';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#FFFFFF';
              e.currentTarget.style.borderColor = '#CBD5E1';
            }}
          >
            <Calendar size={16} />
            <span>سجل الدورات</span>
          </button>

          {/* زر إطلاق دورة تقييم جديدة */}
          <button
            type="button"
            onClick={() => {
              onNavigate('cycles-new');
            }}
            disabled={!isCentralSupervisor && scope?.hasActiveCycle}
            title={
              isCentralSupervisor
                ? 'إدارة وإطلاق دورات التقييم المركزية والمحلية'
                : scope?.hasActiveCycle
                ? `توجد دورة تقييم نشطة حالياً لنطاقك (${scope.activeCycleName || scope.activeCycle}).`
                : 'إطلاق دورة تقييم جديدة وتحديد المدارس المستهدفة'
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 18px',
              backgroundColor: !isCentralSupervisor && scope?.hasActiveCycle ? '#94A3B8' : 'var(--brand-primary)',
              color: '#FFFFFF',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: !isCentralSupervisor && scope?.hasActiveCycle ? 'not-allowed' : 'pointer',
              border: 'none',
              boxShadow: !isCentralSupervisor && scope?.hasActiveCycle ? 'none' : 'var(--brand-glow)',
              opacity: !isCentralSupervisor && scope?.hasActiveCycle ? 0.7 : 1,
              transition: 'background-color 0.15s ease',
            }}
            onMouseEnter={(e) => {
              if (!scope?.hasActiveCycle) e.currentTarget.style.backgroundColor = 'var(--brand-primary-hover)';
            }}
            onMouseLeave={(e) => {
              if (!scope?.hasActiveCycle) e.currentTarget.style.backgroundColor = 'var(--brand-primary)';
            }}
          >
            <Plus size={16} />
            <span>إطلاق دورة تقييم جديدة</span>
          </button>
        </div>
      </div>

      {/* 2. بطاقة سياق الدورة النشطة والوثيقة المعيارية الحاكمة */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '16px 20px',
          backgroundColor: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '12px',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              backgroundColor: 'var(--brand-soft)',
              border: '1px solid var(--brand-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--brand-primary)',
              flexShrink: 0,
            }}
          >
            <Calendar size={22} />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                {scope?.activeCycleName || 'الدورة الوطنية للتقييم الذاتي المدرسي'}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: scope?.cycleStatus === 'Active' ? 'var(--brand-primary-hover)' : '#64748B',
                  backgroundColor: scope?.cycleStatus === 'Active' ? 'var(--brand-soft)' : '#F1F5F9',
                  border: `1px solid ${scope?.cycleStatus === 'Active' ? 'var(--brand-border)' : '#E2E8F0'}`,
                  padding: '1px 8px',
                  borderRadius: '999px',
                }}
              >
                {scope?.cycleStatus === 'Active' ? 'دورة نشطة ونافذة' : (scope?.cycleStatus || 'غير محددة')}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '4px', fontSize: '12px', color: '#64748B', flexWrap: 'wrap' }}>
              <span>
                <strong>الفترة:</strong> {scope?.startDate || 'غير محدد'} إلى {scope?.endDate || 'غير محدد'}
              </span>
              <span>•</span>
              <span style={{ color: (scope?.daysRemaining ?? 30) <= 7 ? '#DC2626' : 'var(--brand-primary)', fontWeight: 700 }}>
                متبقي {scope?.daysRemaining ?? 0} يوماً على إغلاق الدورة
              </span>
              <span>•</span>
              <span>
                <strong>الوثيقة المعيارية:</strong> {scope?.standardVersion?.versionTitle || 'الوثيقة الوطنية لمعايير جودة التعليم المدرسي'} (v{scope?.standardVersion?.versionNo || '1.0'})
              </span>
            </div>
          </div>
        </div>

        {scope?.isOverdueThresholdReached && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              backgroundColor: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: '8px',
              fontSize: '11px',
              fontWeight: 700,
              color: '#B91C1C',
            }}
          >
            <ShieldAlert size={15} color="#DC2626" />
            <span>انقضى 80% أو أكثر من فترة الدورة (فترة تقديم متأخرة للمدارس)</span>
          </div>
        )}
      </div>

      {/* 3. رحلة دورة الجودة الوطنية (المنظور الإشرافي التجميعي) */}
      <UnifiedCycleLifecycleTracker
        portalRole="supervision"
        title="رحلة دورة الجودة الوطنية (المنظور الإشرافي)"
        subtitle={`متابعة حية لـ ${dashboardData?.schools?.length ?? 0} مدرسة في النطاق الإشرافي`}
        steps={[
          { id: 1, stepKey: 'standards_approved', label: 'إقرار المعايير', status: 'completed', date: 'مُقرّة', description: 'وثيقة المعايير الوطنية المُقرّة.', actorRole: 'إدارة المعايير' },
          { id: 2, stepKey: 'schools_readiness', label: 'تهيئة المدارس والكوادر', status: 'completed', date: `${dashboardData?.schools?.length ?? 0} مدرسة`, description: 'المدارس المشاركة في الدورة.', actorRole: 'إدارة النظام' },
          { id: 3, stepKey: 'cycle_launch', label: 'إطلاق الدورة', status: 'completed', date: 'نشطة', description: 'الدورة التقييمية مفتوحة.', actorRole: 'المشرف الوزاري', targetScreen: 'cycles-list' },
          { id: 4, stepKey: 'self_evaluation_evidence', label: 'التقييم الذاتي والشواهد (109)', status: statusCounts.Draft > 0 ? 'current' : 'completed', date: `${statusCounts.Draft} قيد الإدخال`, description: 'المدارس في مرحلة الرصد وتوثيق الشواهد.', actorRole: 'مقيّم المدرسة', targetScreen: 'filter:Draft' },
          { id: 5, stepKey: 'gaps_improvement_plan', label: 'الفجوات وخطة التحسين', status: statusCounts.Draft > 0 ? 'current' : 'completed', date: 'بالتوازي مع الرصد', description: 'تغطية الفجوات وإجراءات التحسين.', actorRole: 'مقيّم المدرسة' },
          { id: 6, stepKey: 'ministry_submission', label: 'الرفع والتسليم للوزارة', status: statusCounts.Submitted > 0 ? 'current' : (statusCounts.Completed > 0 ? 'completed' : 'pending'), date: `${statusCounts.Submitted} مرفوعة`, description: 'مراجعة المدير اختيارية وغير حاجبة للرفع.', actorRole: 'مقيّم المدرسة', targetScreen: 'filter:Submitted', isOptional: true },
          { id: 7, stepKey: 'supervision_audit', label: 'التدقيق الإشرافي والاستكمال', status: (statusCounts.Submitted > 0 || statusCounts.NeedsCompletion > 0) ? 'current' : (statusCounts.Completed > 0 ? 'completed' : 'pending'), date: `${statusCounts.NeedsCompletion} استكمال`, description: 'تدقيق المخرجات وطلبات الاستكمال.', actorRole: 'المشرف الوزاري', targetScreen: 'filter:NeedsCompletion' },
          { id: 8, stepKey: 'review_completed_reports', label: 'إتمام المراجعة والتقارير الختامية', status: statusCounts.Completed > 0 && statusCounts.Completed === (dashboardData?.schools?.length ?? 0) ? 'completed' : (statusCounts.Completed > 0 ? 'current' : 'pending'), date: `${statusCounts.Completed} مكتملة`, description: 'إغلاق المراجعة بحالة مكتمل وإصدار التقارير.', actorRole: 'المشرف الوزاري', targetScreen: 'filter:Completed' },
        ] satisfies CycleStep[]}
        onStepClick={(step) => {
          if (step.targetScreen === 'cycles-list') {
            onNavigate('cycles-list');
          } else if (step.targetScreen?.startsWith('filter:')) {
            const st = step.targetScreen.replace('filter:', '');
            setSelectedStatuses([st]);
            document.getElementById('schools-status-matrix-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }}
      />

      {/* 4. بطاقات المؤشرات الرئيسية الأربعة (تدعم Toggle والتزامن مع الفلاتر) */}
      <SupervisorKpiGrid
        kpis={kpis}
        isLoading={isLoading}
        scopeNote={scope?.governorate ? `محافظة ${scope.governorate}` : (scope?.name || 'الإشراف المركزي العام')}
        activeFilter={activeKpiFilter}
        onSelectFilter={(filterKey) => {
          if (filterKey === 'all') {
            setSelectedStatuses([]);
          } else {
            setSelectedStatuses((prev) =>
              prev.length === 1 && prev[0] === filterKey ? [] : [filterKey]
            );
          }
          const targetSection = document.getElementById('schools-status-matrix-section');
          if (targetSection) {
            targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }}
      />

      {/* 4. صندوق التوجيه والمحددات الحوكمية BR-MIN-03 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px',
          padding: '14px 18px',
          backgroundColor: 'var(--brand-soft)',
          border: '1px solid var(--brand-border)',
          borderRadius: '10px',
          marginBottom: '20px',
        }}
      >
        <ShieldAlert size={20} color="var(--brand-primary)" style={{ marginTop: '2px', flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--brand-text)' }}>
              محددات الصلاحيات الإشرافية الميدانية (قاعدة عمل {governanceCallout?.ruleCode ?? 'BR-MIN-03'})
            </span>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                color: 'var(--brand-primary)',
                backgroundColor: 'var(--brand-soft-hover)',
                padding: '1px 6px',
                borderRadius: '4px',
              }}
            >
              حاكمية نظامية
            </span>
          </div>
          <p style={{ fontSize: '12px', color: '#1E3A8A', margin: 0, lineHeight: 1.5 }}>
            {governanceCallout?.description ??
              'تقتصر صلاحيات المشرف الوزاري على المراجعة الإشرافية وإصدار طلبات الاستكمال الموجهة للمدارس فقط، دون أي تعديل مباشر على درجات التقييم أو إعادة ترتيب المدارس تنافسياً (قاعدة BR-MIN-03).'}
          </p>
        </div>
      </div>

      {/* 4. شريط البحث والتصفية والفرز الموحد */}
      <div id="schools-status-matrix-section" style={{ marginBottom: '20px' }}>
        <UnifiedFilterSortBar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="بحث باسم المدرسة أو الرمز، المدير، المقيم، أو المحافظة..."
          totalResultsCount={displayedSchools.length}
          onResetAll={() => {
            setSearchTerm('');
            setSelectedStatuses([]);
            setSelectedStages([]);
            setSelectedGovs([]);
            setStatusFilter('all');
            setStageFilter('all');
            setSortKey('default');
          }}
          filterSections={[
            {
              id: 'status',
              label: 'حالة المخرج',
              mode: 'multi',
              selectedValues: selectedStatuses,
              onChange: setSelectedStatuses,
              options: [
                { value: 'Submitted', label: 'مرفوع جديد', count: statusCounts.Submitted },
                { value: 'NeedsCompletion', label: 'يحتاج استكمال', count: statusCounts.NeedsCompletion },
                { value: 'UnderReview', label: 'قيد التدقيق', count: statusCounts.UnderReview },
                { value: 'Completed', label: 'مكتملة الرصد', count: statusCounts.Completed },
                { value: 'Delayed', label: 'متأخرة عن التسليم (80%)', count: statusCounts.Delayed },
                { value: 'Draft', label: 'مسودة', count: statusCounts.Draft },
              ],
            },
            {
              id: 'stage',
              label: 'المرحلة الدراسية',
              mode: 'multi',
              selectedValues: selectedStages,
              onChange: setSelectedStages,
              options: [
                { value: 'أساسي', label: 'المرحلة الأساسية (1-9)' },
                { value: 'ثانوي', label: 'المرحلة الثانوية (10-12)' },
              ],
            },
            ...(isCentralSupervisor && availableGovs.length > 0
              ? [
                  {
                    id: 'gov',
                    label: 'المحافظة',
                    mode: 'multi' as const,
                    searchable: true,
                    selectedValues: selectedGovs,
                    onChange: setSelectedGovs,
                    options: availableGovs.map((g) => ({ value: g, label: g })),
                  },
                ]
              : []),
          ]}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={(key, dir) => {
            setSortKey(key as 'default' | 'schoolName' | 'progress' | 'requests');
            setSortDirection(dir);
          }}
          sortOptions={[
            { key: 'default', label: 'الترتيب الافتراضي', defaultDirection: 'desc' },
            { key: 'progress', label: 'نسبة اكتمال الرصد', defaultDirection: 'desc' },
            { key: 'schoolName', label: 'اسم المدرسة', defaultDirection: 'asc' },
            { key: 'requests', label: 'طلبات الاستكمال', defaultDirection: 'desc' },
          ]}
          extraActions={
            <button
              type="button"
              onClick={refetch}
              title="تحديث البيانات"
              style={{
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#F8FAFC',
                color: '#64748B',
                border: '1px solid #CBD5E1',
                borderRadius: '10px',
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={15} />
            </button>
          }
        />
      </div>

      {/* 5. جدول مصفوفة حالة المدارس أو الحالة الفارغة */}
      {error ? (
        <EmptySupervisionState
          isError={true}
          title="تعذر تحميل مصفوفة المدارس"
          description={error}
          actionText="إعادة المحاولة"
          onAction={refetch}
        />
      ) : displayedSchools.length === 0 ? (
        <EmptySupervisionState
          title="لم يتم العثور على مدارس مطابقة"
          description="لا توجد مدارس تطابق معايير البحث والتصفية المحددة حالياً."
          actionText="إلغاء الفلاتر"
          onAction={() => {
            setSearchTerm('');
            setSelectedStatuses([]);
            setSelectedStages([]);
            setSelectedGovs([]);
            setStatusFilter('all');
            setStageFilter('all');
          }}
        />
      ) : (
        <SchoolsStatusMatrixTable
          schools={displayedSchools}
          onReviewSubmission={(submissionId, schoolId, schoolName) =>
            onNavigate('submissions', { submissionId, schoolId, schoolName })
          }
          onOpenTrackingLog={(schoolId, schoolName) =>
            onNavigate('tracking-log', { schoolId, schoolName })
          }
          onOpenCompletionRequest={(submissionId, schoolId, schoolName) =>
            onNavigate('completion-requests', { submissionId, schoolId, schoolName })
          }
          onCompareHistorical={(schoolId, schoolName) =>
            onNavigate('historical', { schoolId, schoolName })
          }
        />
      )}

      {/* 6. إجراءات التذييل الانتقالية السريعة */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          marginTop: '20px',
          padding: '16px 20px',
          backgroundColor: '#FFFFFF',
          borderRadius: '10px',
          border: '1px solid #E2E8F0',
        }}
      >
        <span style={{ fontSize: '13px', color: '#64748B' }}>
          إجمالي المدارس المعروضة:{' '}
          <strong style={{ color: '#0F172A' }}>{schools.length}</strong> من أصل{' '}
          <strong style={{ color: '#0F172A' }}>{totalCount}</strong> مدرسة
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={() => onNavigate('tracking-log')}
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
            <span>سجل الإجراءات الشامل</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-primary-hover)',
              border: '1px solid var(--brand-border)',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <TrendingUp size={15} />
            <span>الانتقال للتحليلات التراكمية المركزية</span>
          </button>
        </div>
      </div>
    </div>
  );
};
