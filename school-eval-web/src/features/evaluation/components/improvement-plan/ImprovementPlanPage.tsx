import React, { useState, useEffect } from 'react';
import { evaluatorApi } from '../../api/evaluatorApi';
import { useImprovementPlan } from '../../hooks/useImprovementPlan';
import { EvaluationWorkflowStepper } from '../common/EvaluationWorkflowStepper';
import { ConfirmationDialog } from '../../../../components/ui/ConfirmationDialog';
import { AddActionModal } from './AddActionModal';
import { AddPlanModal } from './AddPlanModal';
import { ActionProgressModal } from './ActionProgressModal';
import { ActionEvidenceModal } from './ActionEvidenceModal';
import { PlanExplanationsCard } from './PlanExplanationsCard';
import { MasterPlansSection } from './MasterPlansSection';
import { PlanSummaryCards } from './PlanSummaryCards';
import { PlanActionFilterBar } from './PlanActionFilterBar';
import { PlanActionsTable } from './PlanActionsTable';
import { PlanReviewNotesSection } from './PlanReviewNotesSection';
import { useToast } from '../../../admin/components/common/useToast';
import { ToastNotification } from '../../../admin/components/common/ToastNotification';
import { UnifiedTabs } from '../../../../components/ui/UnifiedTabs';
import { extractApiErrorMessage } from '../../../../api/apiTypes';
import type {
  ImprovementPlanAction,
  EvaluatorScreen,
  PlanType,
  CompletionRequestData,
  PriorityLevel,
} from '../../api/evaluationTypes';
import {
  Target,
  Plus,
  CheckCircle2,
  FileSpreadsheet,
  FolderPlus,
  RefreshCw,
  GitBranch,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Lock,
  AlertTriangle,
} from 'lucide-react';

interface ImprovementPlanPageProps {
  onNavigate?: (screen: EvaluatorScreen, param?: number) => void;
  readOnly?: boolean;
  isPrincipal?: boolean;
}

export const ImprovementPlanPage: React.FC<ImprovementPlanPageProps> = ({
  onNavigate,
  readOnly = false,
  isPrincipal = false,
}) => {
  const {
    selectedPlanType,
    selectPlan,
    switchPlan,
    plansList,
    refreshPlansList,
    cloneVersion,
    planData,
    summary,
    isLoading,
    isSubmitting,
    editingAction,
    setEditingAction,
    addAction,
    updateAction,
    createPlan,
    addReviewNote,
    refreshPlan,
  } = useImprovementPlan();

  const { toasts, addToast, dismissToast } = useToast();

  const planTypeTabs: { id: PlanType; label: string; desc: string }[] = [
    { id: 'QualityImprovement', label: 'خطة تحسين الجودة المدرسية', desc: 'معالجة الفجوات المعيارية الشاملة' },
    { id: 'StaffProfessionalDevelopment', label: 'خطة التطوير المهني للكوادر', desc: 'تأهيل وتدريب المعلمين والإدارة' },
    { id: 'AnnualOperational', label: 'الخطة التشغيلية السنوية', desc: 'البرامج والأنشطة الميدانية المجدولة' },
  ];

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAddPlanModalOpen, setIsAddPlanModalOpen] = useState(false);
  const [evidenceModalAction, setEvidenceModalAction] = useState<ImprovementPlanAction | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterAreaId, setFilterAreaId] = useState<string>('ALL');
  const [filterPriority, setFilterPriority] = useState<string>('ALL');
  const [filterGap, setFilterGap] = useState<string>('ALL');
  const [filterTimeRemaining, setFilterTimeRemaining] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<string>('default');
  const [searchActionTerm, setSearchActionTerm] = useState<string>('');
  const [isMasterTableExpanded, setIsMasterTableExpanded] = useState<boolean>(false);
  const [newReviewNoteText, setNewReviewNoteText] = useState('');
  const [isSubmittingReviewNote, setIsSubmittingReviewNote] = useState(false);
  const [isExportingWorkbook, setIsExportingWorkbook] = useState(false);
  const [isCloningVersion, setIsCloningVersion] = useState(false);
  const [showExplanations, setShowExplanations] = useState(false);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);
  const [sideContextTab, setSideContextTab] = useState<'plans' | 'notes'>('plans');
  const [showUnscheduledList, setShowUnscheduledList] = useState(false);
  const [completionRequest, setCompletionRequest] = useState<CompletionRequestData | null>(null);
  const [preselectedAreaId, setPreselectedAreaId] = useState<number | null>(null);
  const [showCloneConfirm, setShowCloneConfirm] = useState(false);

  // مجالات التحسين المتبناة بالخطة الحالية التي لا تزال بحالة pending_action أو ليس لها أي إجراءات تنفيذية بعد
  const areasWithoutActions = React.useMemo(() => {
    if (!planData?.areas || planData.areas.length === 0) return [];
    const scheduledAreaIds = new Set((planData.actions || []).map((a) => a.areaId));
    return planData.areas.filter((area) => area.status === 'pending_action' || !scheduledAreaIds.has(area.areaId));
  }, [planData]);

  // قائمة خطط النوع المحدد بالتبويب فقط للسجل الماستر
  const tabPlansList = React.useMemo(() => {
    return plansList.filter((p) => p.planType === selectedPlanType);
  }, [plansList, selectedPlanType]);

  // التحقق من حالة الخطة وقفل التعديل
  const isNeedsCompletionActive = completionRequest?.status === 'Open';
  const hasLinkPlanPerm = Boolean(
    completionRequest?.flaggedItems?.some(
      (item) =>
        item.status !== 'Resolved' &&
        (item.allowedActions || []).includes('link_improvement_plan')
    )
  );
  const isLockedByCompletionPermissions = isNeedsCompletionActive && !hasLinkPlanPerm;
  const isPlanReadOnly =
    readOnly ||
    isPrincipal ||
    isLockedByCompletionPermissions ||
    planData?.status === 'Archived' ||
    planData?.status === 'Submitted';
  const isCurrentVersionActive = planData?.status === 'Active' || planData?.status === 'Draft';
  const newerVersion = React.useMemo(() => {
    return tabPlansList.find((p) => (p.versionNumber || 1) > (planData?.versionNumber || 1)) || null;
  }, [tabPlansList, planData?.versionNumber]);

  // دالة مساعدة لتنسيق التاريخ بالعربية مع اسم اليوم
  const formatArabicDateWithDay = (dateStr?: string | null): string => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
      const dayName = dayNames[d.getDay()];
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${dayName}، ${yyyy}-${mm}-${dd}`;
    } catch {
      return dateStr;
    }
  };

  // دالة حساب المهلة والوقت المتبقي بدقة
  const getRemainingDaysInfo = (dueDateStr?: string | null, status?: string) => {
    if (!dueDateStr) return null;
    if (status === 'Done') {
      return { text: 'مكتمل', isOverdue: false, isToday: false, days: 0 };
    }
    const due = new Date(dueDateStr);
    if (isNaN(due.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    const diffMs = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return { text: `متأخر (${Math.abs(diffDays)} يوم)`, isOverdue: true, isToday: false, days: diffDays };
    } else if (diffDays === 0) {
      return { text: 'يستحق اليوم', isOverdue: false, isToday: true, days: 0 };
    } else {
      return { text: `متبقي ${diffDays} يوم`, isOverdue: false, isToday: false, days: diffDays };
    }
  };

  // التنقل المباشر وتحديد الخطة تلقائياً إذا تم التوجيه من شاشة المقترحات
  useEffect(() => {
    const savedPlanId = sessionStorage.getItem('selectedImprovementPlanId');
    if (savedPlanId) {
      const pId = Number(savedPlanId);
      if (!isNaN(pId)) {
        const matching = plansList.find((p) => p.planId === pId);
        if (matching) {
          switchPlan(matching.planType, pId);
          sessionStorage.removeItem('selectedImprovementPlanId');
        } else {
          selectPlan(pId);
        }
      }
    }
  }, [selectPlan, switchPlan, plansList]);

  // فحص طلبات الاستكمال المفتوحة من المشرف
  useEffect(() => {
    evaluatorApi
      .getCurrentCompletionRequest()
      .then((data) => {
        setCompletionRequest(data);
      })
      .catch((err) => {
        console.error('Failed to check completion request:', err);
      });
  }, []);

  const actions = React.useMemo(() => planData?.actions || [], [planData?.actions]);

  // قائمة المجالات المتاحة للفلترة
  const availableAreasForFilter = React.useMemo(() => {
    if (planData?.availableAreas && planData.availableAreas.length > 0) {
      return planData.availableAreas;
    }
    const map = new Map<number, { areaId: number; name: string; indicatorCode?: string; standardCode?: string; standardName?: string; priority: PriorityLevel }>();
    actions.forEach((a) => {
      if (a.areaId) {
        map.set(a.areaId, {
          areaId: a.areaId,
          name: a.indicatorName || a.areaName || `مجال #${a.areaId}`,
          indicatorCode: a.indicatorCode,
          standardCode: a.standardCode,
          standardName: a.standardName,
          priority: a.priority || 'High',
        });
      }
    });
    return Array.from(map.values());
  }, [planData?.availableAreas, actions]);

  // فحص ما إذا كان الإجراء متأخراً عن تاريخ الاستحقاق
  const isActionOverdue = (act: ImprovementPlanAction) => {
    if (act.status === 'Done') return false;
    if (!act.dueDate) return false;
    const due = new Date(act.dueDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return due < today;
  };

  const filteredActions = actions.filter((act) => {
    // 1. فلتر الحالة
    if (filterStatus !== 'ALL' && act.status !== filterStatus) return false;

    // 2. فلتر المجال
    if (filterAreaId !== 'ALL' && act.areaId !== Number(filterAreaId)) return false;

    // 3. فلتر الأولوية
    if (filterPriority !== 'ALL' && act.priority !== filterPriority) return false;

    // 4. فلتر الفجوة
    if (filterGap !== 'ALL') {
      const g = act.gap ?? (act.targetScore && act.score !== undefined && act.score !== null ? Math.max(0, act.targetScore - act.score) : 0);
      if (filterGap === 'has_gap' && g <= 0) return false;
      if (filterGap === 'gap_1' && g !== 1) return false;
      if (filterGap === 'gap_2' && g !== 2) return false;
      if (filterGap === 'gap_3' && g < 3) return false;
    }

    // 5. فلتر المهلة والوقت المتبقي
    if (filterTimeRemaining !== 'ALL') {
      const rem = getRemainingDaysInfo(act.dueDate, act.status);
      if (!rem) return false;
      if (filterTimeRemaining === 'overdue' && !rem.isOverdue) return false;
      if (filterTimeRemaining === 'today' && !rem.isToday) return false;
      if (filterTimeRemaining === 'this_week' && (rem.isOverdue || rem.days > 7)) return false;
      if (filterTimeRemaining === 'this_month' && (rem.isOverdue || rem.days > 30)) return false;
      if (filterTimeRemaining === 'more' && (rem.isOverdue || rem.days <= 30)) return false;
    }

    // 6. فلتر البحث النصي
    if (searchActionTerm.trim()) {
      const term = searchActionTerm.trim().toLowerCase();
      const matchTitle = (act.title || '').toLowerCase().includes(term);
      const matchLeader = (act.leader || '').toLowerCase().includes(term);
      const matchStandard = (act.standardName || '').toLowerCase().includes(term);
      const matchProgress = (act.progressDescription || '').toLowerCase().includes(term);
      const matchArea = (act.areaName || '').toLowerCase().includes(term);
      const matchIndicatorCode = (act.indicatorCode || '').toLowerCase().includes(term);
      const matchIndicatorName = (act.indicatorName || '').toLowerCase().includes(term);
      if (!matchTitle && !matchLeader && !matchStandard && !matchProgress && !matchArea && !matchIndicatorCode && !matchIndicatorName) {
        return false;
      }
    }

    return true;
  });

  // فرز الإجراءات حسب الأولوية، الفجوة، المهلة المتبقية، أو تاريخ البدء
  const sortedActions = React.useMemo(() => {
    const list = [...filteredActions];
    if (sortBy === 'default') return list;

    const priorityWeight: Record<string, number> = { High: 3, Medium: 2, Low: 1 };

    list.sort((a, b) => {
      if (sortBy === 'priority_desc') {
        return (priorityWeight[b.priority || 'Low'] || 0) - (priorityWeight[a.priority || 'Low'] || 0);
      }
      if (sortBy === 'priority_asc') {
        return (priorityWeight[a.priority || 'Low'] || 0) - (priorityWeight[b.priority || 'Low'] || 0);
      }
      if (sortBy === 'gap_desc') {
        const gapA = a.gap ?? 0;
        const gapB = b.gap ?? 0;
        return gapB - gapA;
      }
      if (sortBy === 'gap_asc') {
        const gapA = a.gap ?? 0;
        const gapB = b.gap ?? 0;
        return gapA - gapB;
      }
      if (sortBy === 'time_remaining_asc') {
        const daysA = getRemainingDaysInfo(a.dueDate, a.status)?.days ?? 99999;
        const daysB = getRemainingDaysInfo(b.dueDate, b.status)?.days ?? 99999;
        return daysA - daysB;
      }
      if (sortBy === 'time_remaining_desc') {
        const daysA = getRemainingDaysInfo(a.dueDate, a.status)?.days ?? -99999;
        const daysB = getRemainingDaysInfo(b.dueDate, b.status)?.days ?? -99999;
        return daysB - daysA;
      }
      if (sortBy === 'start_date_asc') {
        return (a.startDate || '').localeCompare(b.startDate || '');
      }
      if (sortBy === 'start_date_desc') {
        return (b.startDate || '').localeCompare(a.startDate || '');
      }
      if (sortBy === 'title_asc') {
        return (a.title || '').localeCompare(b.title || '', 'ar');
      }
      if (sortBy === 'title_desc') {
        return (b.title || '').localeCompare(a.title || '', 'ar');
      }
      if (sortBy === 'indicator_asc') {
        return (a.indicatorCode || a.standardName || '').localeCompare(b.indicatorCode || b.standardName || '', 'ar');
      }
      if (sortBy === 'indicator_desc') {
        return (b.indicatorCode || b.standardName || '').localeCompare(a.indicatorCode || a.standardName || '', 'ar');
      }
      if (sortBy === 'owner_asc') {
        return (a.leader || '').localeCompare(b.leader || '', 'ar');
      }
      if (sortBy === 'owner_desc') {
        return (b.leader || '').localeCompare(a.leader || '', 'ar');
      }
      if (sortBy === 'progress_asc') {
        return (a.completionPercentage ?? 0) - (b.completionPercentage ?? 0);
      }
      if (sortBy === 'progress_desc') {
        return (b.completionPercentage ?? 0) - (a.completionPercentage ?? 0);
      }
      if (sortBy === 'status_asc') {
        return (a.status || '').localeCompare(b.status || '');
      }
      if (sortBy === 'status_desc') {
        return (b.status || '').localeCompare(a.status || '');
      }
      return 0;
    });
    return list;
  }, [filteredActions, sortBy]);

  const handleActionHeaderSort = (columnKey: string) => {
    if (sortBy === `${columnKey}_asc`) {
      setSortBy(`${columnKey}_desc`);
    } else if (sortBy === `${columnKey}_desc`) {
      setSortBy('default');
    } else {
      setSortBy(`${columnKey}_asc`);
    }
  };

  const renderActionSortIcon = (columnKey: string) => {
    if (sortBy === `${columnKey}_asc`) {
      return <ArrowUp size={12} color="var(--brand-primary)" />;
    }
    if (sortBy === `${columnKey}_desc`) {
      return <ArrowDown size={12} color="var(--brand-primary)" />;
    }
    return <ArrowUpDown size={12} color="#94A3B8" />;
  };

  if (isLoading && !planData) {
    return (
      <div style={{ padding: '32px', textAlign: 'center', color: '#64748B' }}>
        جاري تحميل خطة التحسين المدرسي...
      </div>
    );
  }

  const handleExportUnifiedWorkbook = async () => {
    setIsExportingWorkbook(true);
    try {
      await evaluatorApi.exportImprovementWorkbook();
      addToast('success', 'تم تصدير المصنف الموحد للخطط والمقترحات (3 أوراق) بنجاح.');
    } catch (err: unknown) {
      addToast('error', 'تعذر تصدير المصنف الموحد: ' + extractApiErrorMessage(err, 'خطأ في الخادم'));
    } finally {
      setIsExportingWorkbook(false);
    }
  };

  const handleAddReviewNoteSubmit = async () => {
    if (!newReviewNoteText.trim() || !planData?.planId || isSubmittingReviewNote) return;
    setIsSubmittingReviewNote(true);
    try {
      await addReviewNote(planData.planId, newReviewNoteText.trim());
      setNewReviewNoteText('');
      addToast('success', 'تم تدوين ملاحظة المراجعة الداخلية بنجاح.');
    } catch (err: unknown) {
      addToast('error', extractApiErrorMessage(err, 'تعذر تسجيل ملاحظة المراجعة.'));
    } finally {
      setIsSubmittingReviewNote(false);
    }
  };

  // استنساخ ذكي لإصدار جديد (v1 -> v2) عند طلب الاستكمال
  const handleCloneVersion = () => {
    if (!planData?.planId) return;
    setShowCloneConfirm(true);
  };

  const confirmCloneVersion = async () => {
    if (!planData?.planId) return;
    const nextVer = (planData.versionNumber || 1) + 1;
    setIsCloningVersion(true);
    try {
      await cloneVersion(planData.planId);
      setShowCloneConfirm(false);
      addToast('success', `تم إنشاء الإصدار الجديد (v${nextVer}) بنجاح وأرشفة الإصدار السابق.`);
    } catch (err: unknown) {
      addToast('error', extractApiErrorMessage(err, 'تعذر استنساخ إصدار الخطة.'));
    } finally {
      setIsCloningVersion(false);
    }
  };

  return (
    <div style={{ padding: '20px 24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '16px', direction: 'rtl' }}>
      <EvaluationWorkflowStepper currentStage="improvement-plan" onNavigate={onNavigate} />

      {/* شريط الحالة الموحد المضغوط (يدمج تنبيه الاستكمال + حالة النسخة والقفل في صف واحد) */}
      {(completionRequest || planData?.status === 'Archived' || planData?.status === 'Submitted') && (
        <div
          style={{
            padding: '12px 18px',
            borderRadius: '12px',
            backgroundColor: completionRequest
              ? (isLockedByCompletionPermissions ? '#FFFBEB' : isCurrentVersionActive ? '#F0FDF4' : '#FFFBEB')
              : '#F8FAFC',
            border: completionRequest
              ? `1px solid ${isLockedByCompletionPermissions || !isCurrentVersionActive ? '#FCD34D' : '#86EFAC'}`
              : '1px solid #CBD5E1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 320px' }}>
            {completionRequest ? (
              isCurrentVersionActive && !isLockedByCompletionPermissions ? (
                <CheckCircle2 size={18} color="var(--brand-primary)" />
              ) : (
                <ShieldAlert size={18} color="#D97706" />
              )
            ) : (
              <Lock size={17} color="#64748B" />
            )}
            <div style={{ fontSize: '12.5px', lineHeight: 1.45, color: '#0F172A' }}>
              {completionRequest ? (
                isLockedByCompletionPermissions ? (
                  <>
                    <strong>خطة التحسين مقفلة أثناء الاستكمال:</strong>{' '}
                    <span style={{ color: '#92400E' }}>
                      طلب المشرف ({completionRequest.supervisorName}) لا يشمل صلاحية تعديل الخطة.
                    </span>
                  </>
                ) : isCurrentVersionActive ? (
                  <>
                    <strong>طلب استكمال نشط — الإصدار المستنسخ (v{planData?.versionNumber || 1}):</strong>{' '}
                    <span style={{ color: '#15803D' }}>مفتوح للتعديل استجابةً لملاحظات ({completionRequest.supervisorName}).</span>
                  </>
                ) : newerVersion ? (
                  <>
                    <strong>نسخة مؤرشفة (v{planData?.versionNumber || 1}):</strong>{' '}
                    <span style={{ color: '#475569' }}>تم استنساخ إصدار أحدث (v{newerVersion.versionNumber}).</span>
                  </>
                ) : (
                  <>
                    <strong>طلب استكمال من ({completionRequest.supervisorName}):</strong>{' '}
                    <span style={{ color: '#92400E' }}>هذه النسخة مقفلة؛ أنشئ نسخة جديدة لاستكمال التعديلات.</span>
                  </>
                )
              ) : (
                <span style={{ color: '#475569', fontWeight: 600 }}>
                  {planData?.status === 'Archived'
                    ? 'نسخة مؤرشفة تاريخياً (للقراءة فقط).'
                    : 'خطة مرفوعة للمراجعة الإشرافية ومقفلة عن التعديل.'}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {newerVersion && (
              <button
                type="button"
                onClick={() => switchPlan(newerVersion.planType, newerVersion.planId)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 13px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--brand-primary)',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <GitBranch size={14} />
                <span>الانتقال للنسخة الأحدث (v{newerVersion.versionNumber})</span>
              </button>
            )}
            {completionRequest && !isLockedByCompletionPermissions && !isCurrentVersionActive && !newerVersion && !isPrincipal && (
              <button
                type="button"
                onClick={handleCloneVersion}
                disabled={isCloningVersion}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: '8px',
                  backgroundColor: '#D97706',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: isCloningVersion ? 'not-allowed' : 'pointer',
                }}
              >
                <GitBranch size={14} />
                <span>{isCloningVersion ? 'جاري الاستنساخ...' : `إنشاء نسخة جديدة (v${(planData?.versionNumber || 1) + 1})`}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 0. Top Plan Type Tabs + Smart Info Popover (?) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          borderBottom: '1px solid #E2E8F0',
          paddingBottom: '12px',
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <UnifiedTabs
            activeId={selectedPlanType}
            onChange={(tabId) => switchPlan(tabId as PlanType, null)}
            items={planTypeTabs.map((tab) => ({
              id: tab.id,
              label: tab.label,
            }))}
          />

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowExplanations((p) => !p)}
              title="شرح أنواع الخطط الثلاث"
              aria-label="شرح أنواع الخطط الثلاث"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                padding: '6px 10px',
                borderRadius: '999px',
                backgroundColor: showExplanations ? 'var(--brand-soft)' : '#F8FAFC',
                border: `1px solid ${showExplanations ? 'var(--brand-primary)' : '#CBD5E1'}`,
                color: showExplanations ? 'var(--brand-primary)' : '#475569',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <BookOpen size={13} />
              <span>؟</span>
            </button>
            {showExplanations && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  zIndex: 60,
                  width: 'min(760px, 90vw)',
                  boxShadow: '0 16px 36px rgba(15, 23, 42, 0.16)',
                  borderRadius: '14px',
                }}
              >
                <PlanExplanationsCard visible={true} />
              </div>
            )}
          </div>
        </div>

        {/* Action Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={async () => {
              await refreshPlan();
              await refreshPlansList();
              addToast('success', 'تم تحديث خطة وإجراءات التحسين بنجاح.');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '7px 12px',
              borderRadius: '8px',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              border: '1px solid #CBD5E1',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} />
            <span>تحديث</span>
          </button>

          <button
            type="button"
            onClick={handleExportUnifiedWorkbook}
            disabled={isExportingWorkbook}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '7px 12px',
              borderRadius: '8px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-primary-hover)',
              border: '1px solid var(--brand-border)',
              fontSize: '12px',
              fontWeight: 700,
              cursor: isExportingWorkbook ? 'not-allowed' : 'pointer',
            }}
          >
            <FileSpreadsheet size={14} />
            <span>{isExportingWorkbook ? 'جاري التصدير...' : 'تصدير إكسل موحد'}</span>
          </button>

          {!isPlanReadOnly && (
            <>
              <button
                type="button"
                onClick={() => setIsAddPlanModalOpen(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-primary-hover)',
                  border: '1px solid var(--brand-border)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <FolderPlus size={14} />
                <span>خطة جديدة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreselectedAreaId(null);
                  setIsAddModalOpen(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--brand-primary)',
                  color: '#FFFFFF',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                <Plus size={15} />
                <span>إضافة إجراء</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 1. Compact Active Plan Title Bar */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          padding: '14px 18px',
          border: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Target size={20} color="var(--brand-primary)" />
          <h2 style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
            {planData?.title || 'خطة التحسين والتطوير المدرسي'}
          </h2>
          {planData?.versionNumber && (
            <span style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-text)', fontSize: '11px', fontWeight: 800 }}>
              v{planData.versionNumber}
            </span>
          )}
        </div>
        <div style={{ fontSize: '12px', color: '#64748B', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span>الفترة: {planData?.startDate || '2026-10-01'} إلى {planData?.endDate || '2027-03-31'}</span>
          <span>•</span>
          <span style={{ color: 'var(--brand-primary)', fontWeight: 700 }}>
            {planData?.status === 'Active' ? 'نشطة للمتابعة' : planData?.status === 'Submitted' ? 'مرفوعة للمراجعة' : planData?.status === 'Archived' ? 'مؤرشفة للقراءة' : 'مسودة'}
          </span>
          <button
            type="button"
            onClick={() => setIsSidePanelOpen((prev) => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 11px',
              borderRadius: '8px',
              border: isSidePanelOpen ? '1px solid var(--brand-primary)' : '1px solid #CBD5E1',
              backgroundColor: isSidePanelOpen ? 'var(--brand-soft)' : '#F8FAFC',
              color: isSidePanelOpen ? 'var(--brand-text)' : '#334155',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            title="إظهار أو طي لوحة خطط الدورة والمراجعة والمذكرات"
          >
            <span>{isSidePanelOpen ? 'طي خطط الدورة والمراجعة' : `خطط الدورة (${tabPlansList.length}) والمراجعة`}</span>
            {isSidePanelOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {/* 2. Static Summary Cards (ساكنة تماماً بدون نقر أو فلترة) */}
      <PlanSummaryCards summary={summary} />

      {/* 3. Workspace (توسيع تلقائي للجدول بالكامل عند طي اللوحة الجانبية) */}
      <div
        style={
          isSidePanelOpen
            ? {
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
                gap: '18px',
                alignItems: 'start',
              }
            : {
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
              }
        }
      >
        {/* Main Column (Actions Matrix) */}
        <div
          style={{
            gridColumn: isSidePanelOpen ? 'span 2' : undefined,
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            minWidth: 0,
            width: '100%',
          }}
        >
          {areasWithoutActions.length > 0 && (
            <div
              data-testid="unscheduled-areas-banner"
              style={{
                backgroundColor: '#FFFBEB',
                border: '1px solid #FCD34D',
                borderRadius: '12px',
                padding: '12px 16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={17} color="#D97706" />
                  <span style={{ fontSize: '13px', fontWeight: 800, color: '#92400E' }}>
                    يوجد ({areasWithoutActions.length}) مجالات متبناة بانتظار صياغة إجراءاتها التنفيذية
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUnscheduledList((p) => !p)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    border: '1px solid #FDE68A',
                    backgroundColor: '#FFFFFF',
                    color: '#92400E',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span>{showUnscheduledList ? 'طي القائمة' : 'عرض المجالات وجدولتها'}</span>
                  {showUnscheduledList ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              </div>

              {showUnscheduledList && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
                  {areasWithoutActions.map((area) => (
                    <div
                      key={area.areaId}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '8px',
                        border: '1px solid #FDE68A',
                        padding: '10px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {area.indicatorCode && (
                          <span style={{ padding: '2px 7px', borderRadius: '6px', backgroundColor: '#F1F5F9', fontSize: '11px', fontWeight: 800 }}>
                            {area.indicatorCode}
                          </span>
                        )}
                        <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0F172A' }}>{area.name}</span>
                      </div>
                      {!isPlanReadOnly && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreselectedAreaId(area.areaId);
                            setIsAddModalOpen(true);
                          }}
                          style={{
                            padding: '5px 11px',
                            borderRadius: '7px',
                            backgroundColor: 'var(--brand-primary)',
                            color: '#FFFFFF',
                            border: 'none',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Plus size={13} />
                          <span>صياغة إجراء</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              border: '1px solid #E2E8F0',
              overflow: 'hidden',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ fontSize: '14.5px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                مصفوفة الإجراءات والمسؤوليات الميدانية ({filteredActions.length} إجراء)
              </h3>
              <span style={{ fontSize: '11.5px', color: '#64748B' }}>
                التغيير في حالة الإجراء يُعيد حساب مؤشرات الخطة فورياً
              </span>
            </div>

            <PlanActionFilterBar
              actions={actions}
              sortedCount={sortedActions.length}
              availableAreasForFilter={availableAreasForFilter}
              planAreas={planData?.areas}
              searchActionTerm={searchActionTerm}
              onSearchActionTermChange={setSearchActionTerm}
              filterAreaId={filterAreaId}
              onFilterAreaIdChange={setFilterAreaId}
              filterPriority={filterPriority}
              onFilterPriorityChange={setFilterPriority}
              filterGap={filterGap}
              onFilterGapChange={setFilterGap}
              filterTimeRemaining={filterTimeRemaining}
              onFilterTimeRemainingChange={setFilterTimeRemaining}
              filterStatus={filterStatus}
              onFilterStatusChange={setFilterStatus}
              sortBy={sortBy}
              onSortByChange={setSortBy}
              onResetAll={() => {
                setSearchActionTerm('');
                setFilterAreaId('ALL');
                setFilterPriority('ALL');
                setFilterGap('ALL');
                setFilterTimeRemaining('ALL');
                setFilterStatus('ALL');
                setSortBy('default');
              }}
            />

            <PlanActionsTable
              actions={actions}
              sortedActions={sortedActions}
              areasWithoutActions={areasWithoutActions}
              planData={planData}
              isPlanReadOnly={isPlanReadOnly}
              formatArabicDateWithDay={formatArabicDateWithDay}
              getRemainingDaysInfo={getRemainingDaysInfo}
              isActionOverdue={isActionOverdue}
              onSortColumn={handleActionHeaderSort}
              renderSortIcon={renderActionSortIcon}
              onSelectFirstAreaForAction={(areaId) => {
                setPreselectedAreaId(areaId);
                setIsAddModalOpen(true);
              }}
              onEditAction={setEditingAction}
              onAttachEvidence={setEvidenceModalAction}
              onNavigate={onNavigate}
            />
          </div>
        </div>

        {/* Collapsible Sticky Side Context Panel (Plans of Cycle + Internal & Supervisory Review Notes) */}
        {isSidePanelOpen && (
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              border: '1px solid #E2E8F0',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              position: 'sticky',
              top: '84px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <UnifiedTabs
                size="sm"
                variant="pill"
                activeId={sideContextTab}
                onChange={(id) => setSideContextTab(id as 'plans' | 'notes')}
                items={[
                  { id: 'plans', label: `خطط الدورة (${tabPlansList.length})` },
                  { id: 'notes', label: 'المراجعة والمذكرات' },
                ]}
              />
              <button
                type="button"
                onClick={() => setIsSidePanelOpen(false)}
                title="طي اللوحة الجانبية"
                style={{
                  padding: '5px 8px',
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  backgroundColor: '#F8FAFC',
                  color: '#475569',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <span>طي</span>
                <ChevronUp size={13} />
              </button>
            </div>

            {sideContextTab === 'plans' ? (
              <MasterPlansSection
                plansList={plansList}
                tabPlansList={tabPlansList}
                planData={planData}
                summary={summary}
                isMasterTableExpanded={isMasterTableExpanded}
                onToggleExpand={setIsMasterTableExpanded}
                onRefreshPlansList={refreshPlansList}
                onSwitchPlan={switchPlan}
              />
            ) : (
              <PlanReviewNotesSection
                planData={planData}
                readOnly={readOnly}
                isPrincipal={isPrincipal}
                newReviewNoteText={newReviewNoteText}
                isSubmittingReviewNote={isSubmittingReviewNote}
                onReviewNoteTextChange={setNewReviewNoteText}
                onSubmitReviewNote={handleAddReviewNoteSubmit}
              />
            )}
          </div>
        )}
      </div>

      {/* Add Plan Modal */}
      <AddPlanModal
        isOpen={isAddPlanModalOpen}
        onClose={() => setIsAddPlanModalOpen(false)}
        availableAreas={planData?.availableAreas || []}
        defaultPlanType={selectedPlanType}
        existingActivePlanTypes={plansList.filter((p) => p.status === 'Active').map((p) => p.planType)}
        onCreatePlan={async (payload) => {
          await createPlan(payload);
          await refreshPlansList();
          addToast('success', 'تم إنشاء خطة التحسين وربط مجالاتها بنجاح.');
        }}
        isSubmitting={isSubmitting}
      />

      {/* Add Action Modal - Pass all available areas for school/evaluation */}
      <AddActionModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setPreselectedAreaId(null);
        }}
        initialAreaId={preselectedAreaId}
        areas={planData?.availableAreas && planData.availableAreas.length > 0 ? planData.availableAreas : planData?.areas || []}
        onAddAction={async (payload) => {
          await addAction(payload);
          await refreshPlansList();
          addToast('success', 'تمت إضافة الإجراء التنفيذي وربطه بمجال التحسين بنجاح.');
        }}
        isSubmitting={isSubmitting}
      />

      {/* Action Edit / Progress Modal */}
      <ActionProgressModal
        isOpen={!!editingAction}
        onClose={() => setEditingAction(null)}
        action={editingAction}
        onUpdateAction={async (actionId, payload) => {
          try {
            await updateAction(actionId, payload);
            addToast('success', 'تم حفظ وتحديث بيانات الإجراء التنفيذي بنجاح.');
          } catch (err: unknown) {
            const msg =
              (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ||
              (err as { message?: string })?.message ||
              'تعذر حفظ تعديلات الإجراء التنفيذي على الخادم.';
            addToast('error', msg);
            throw err;
          }
        }}
        isSubmitting={isSubmitting}
        readOnly={isPlanReadOnly}
      />

      <ActionEvidenceModal
        isOpen={!!evidenceModalAction}
        action={evidenceModalAction}
        readOnly={isPlanReadOnly}
        onClose={() => setEvidenceModalAction(null)}
        onSuccess={async (message) => {
          await refreshPlan();
          addToast('success', message);
        }}
        onError={(msg) => addToast('error', msg)}
      />

      {/* Toasts */}
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />
      <ConfirmationDialog
        isOpen={showCloneConfirm}
        title="إنشاء نسخة جديدة من خطة التحسين"
        message={`هل أنت متأكد من إنشاء النسخة الجديدة (v${(planData?.versionNumber || 1) + 1})؟\nسيتم استنساخ كافة المجالات والإجراءات الحالية تلقائياً، وتفعيل الإصدار الجديد للتعديل، مع أرشفة الإصدار الحالي (v${planData?.versionNumber || 1}) للقراءة فقط كمرجع تاريخي.`}
        confirmLabel="إنشاء النسخة الجديدة"
        variant="info"
        isLoading={isCloningVersion}
        onConfirm={confirmCloneVersion}
        onCancel={() => setShowCloneConfirm(false)}
      />
    </div>
  );
};
