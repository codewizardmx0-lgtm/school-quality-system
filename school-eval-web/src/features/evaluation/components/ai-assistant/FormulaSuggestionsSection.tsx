import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ConfirmationDialog } from '../../../../components/ui/ConfirmationDialog';
import {
  Target,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import type { ImprovementSuggestion, PriorityLevel } from '../../api/evaluationTypes';
import { AdoptSuggestionModal } from './AdoptSuggestionModal';
import { getRecommendedPlanType } from '../../utils/planRecommendation';
import { extractApiErrorMessage } from '../../../../api/apiTypes';
import { getScoreLevelColor } from '../../../../styles/designTokens';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';

interface FormulaSuggestionsSectionProps {
  readOnly?: boolean;
  onNavigateToPlans?: (planId?: number) => void;
  onToast: (type: 'success' | 'error', msg: string) => void;
}

export const FormulaSuggestionsSection: React.FC<FormulaSuggestionsSectionProps> = ({
  readOnly = false,
  onNavigateToPlans,
  onToast,
}) => {
  const [suggestions, setSuggestions] = useState<ImprovementSuggestion[]>([]);
  const [targetScore, setTargetScore] = useState<1 | 2 | 3>(3);
  const [customTargetScores, setCustomTargetScores] = useState<Record<number, number>>({});
  const [customPriorities, setCustomPriorities] = useState<Record<number, PriorityLevel>>({});
  
  // Unified Multi-Select Filters
  const [selectedScoreLevels, setSelectedScoreLevels] = useState<string[]>([]);
  const [selectedAdoptions, setSelectedAdoptions] = useState<string[]>([]);
  const [exclusionFilter, setExclusionFilter] = useState<'active' | 'excluded' | 'all'>('active');
  const [selectedPlanTypes, setSelectedPlanTypes] = useState<string[]>([]);

  type SortField = 'gap' | 'code' | 'title' | 'standard' | 'score' | 'target' | 'priority' | 'adopted';
  type SortDirection = 'asc' | 'desc';
  const [sortField, setSortField] = useState<SortField>('gap');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [selectedStandards, setSelectedStandards] = useState<string[]>([]);

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSuggestion, setSelectedSuggestion] = useState<ImprovementSuggestion | null>(null);
  const [isAdoptModalOpen, setIsAdoptModalOpen] = useState(false);
  const [isExcluding, setIsExcluding] = useState<number | null>(null);
  const [isUnadopting, setIsUnadopting] = useState<number | null>(null);

  const handleHeaderSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'gap' || field === 'score' || field === 'priority' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown size={13} color="#94A3B8" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp size={13} color="var(--brand-primary)" />
    ) : (
      <ArrowDown size={13} color="var(--brand-primary)" />
    );
  };

  const onToastRef = useRef(onToast);
  useEffect(() => {
    onToastRef.current = onToast;
  }, [onToast]);

  const fetchSuggestions = useCallback(async (scoreTarget: number = targetScore) => {
    setIsLoading(true);
    try {
      const data = await evaluatorApi.getImprovementSuggestions(scoreTarget);
      setSuggestions(data);
    } catch (err) {
      console.error('Failed to load improvement suggestions:', err);
      onToastRef.current('error', 'تعذر تحميل مقترحات التحسين الحسابية.');
    } finally {
      setIsLoading(false);
    }
  }, [targetScore]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchSuggestions(targetScore));
  }, [fetchSuggestions, targetScore]);

  const [pendingAction, setPendingAction] = useState<
    | { type: 'targetScore'; newScore: 1 | 2 | 3 }
    | { type: 'unadopt'; sugg: ImprovementSuggestion }
    | { type: 'exclude'; sugg: ImprovementSuggestion }
    | null
  >(null);

  const handleToggleTargetScore = (newScore: 1 | 2 | 3) => {
    if (newScore === targetScore) return;
    setPendingAction({ type: 'targetScore', newScore });
  };

  // Dynamic counts for dropdown filters
  const totalCount = suggestions.length;
  const count0 = suggestions.filter((s) => s.score === 0).length;
  const count1 = suggestions.filter((s) => s.score === 1).length;
  const count2 = suggestions.filter((s) => s.score === 2).length;
  const count3 = suggestions.filter((s) => s.score === 3).length;

  const adoptedCount = suggestions.filter((s) => s.isAdopted).length;
  const unadoptedCount = suggestions.filter((s) => !s.isAdopted).length;

  const excludedCount = suggestions.filter((s) => s.isExcluded).length;

  const standardsList = Array.from(new Set(suggestions.map((s) => s.standardName).filter(Boolean))) as string[];

  const filteredSuggestions = suggestions
    // 1. Exclusion filter
    .filter((s) => {
      if (exclusionFilter === 'active') return !s.isExcluded;
      if (exclusionFilter === 'excluded') return Boolean(s.isExcluded);
      return true; // 'all'
    })
    // 2. Score / Priority Level filter (Multi-select)
    .filter((s) => {
      if (selectedScoreLevels.length === 0) return true;
      return selectedScoreLevels.includes(String(s.score));
    })
    // 3. Adoption status filter (Multi-select)
    .filter((s) => {
      if (selectedAdoptions.length === 0) return true;
      const key = s.isAdopted ? 'adopted' : 'unadopted';
      return selectedAdoptions.includes(key);
    })
    // 4. Standard filter (Multi-select)
    .filter((s) => {
      if (selectedStandards.length === 0) return true;
      return selectedStandards.includes(s.standardName || '');
    })
    // 5. Recommended Plan Type filter (Multi-select)
    .filter((s) => {
      if (selectedPlanTypes.length === 0) return true;
      const rec = getRecommendedPlanType(s);
      return selectedPlanTypes.includes(rec.type);
    })
    // 6. Search query
    .filter((s) => {
      if (!searchTerm.trim()) return true;
      const term = searchTerm.trim().toLowerCase();
      return (
        s.indicatorCode?.toLowerCase().includes(term) ||
        s.indicatorName?.toLowerCase().includes(term) ||
        s.standardName?.toLowerCase().includes(term)
      );
    })
    .sort((a, b) => {
      const aTarget = customTargetScores[a.resultId] ?? a.targetScore;
      const aGap = Math.max(0, aTarget - a.score);
      const bTarget = customTargetScores[b.resultId] ?? b.targetScore;
      const bGap = Math.max(0, bTarget - b.score);

      const parseCodeNumeric = (code?: string): [number, number, number] => {
        if (!code) return [999, 999, 999];
        const parts = code.split(/[-._]/).map((p) => parseInt(p.replace(/\D/g, ''), 10)).filter((n) => !isNaN(n));
        if (parts.length >= 3) {
          return [parts[2] ?? 999, parts[1] ?? 999, parts[0] ?? 999];
        }
        return [parts[0] ?? 999, parts[1] ?? 999, parts[2] ?? 999];
      };

      const compareCodesNumeric = (codeA?: string, codeB?: string): number => {
        const [sA, subA, iA] = parseCodeNumeric(codeA);
        const [sB, subB, iB] = parseCodeNumeric(codeB);
        if (sA !== sB) return sA - sB;
        if (subA !== subB) return subA - subB;
        return iA - iB;
      };

      if (sortField === 'gap') {
        const diff = sortDirection === 'asc' ? aGap - bGap : bGap - aGap;
        if (diff !== 0) return diff;
        return compareCodesNumeric(a.indicatorCode, b.indicatorCode);
      }
      if (sortField === 'code') {
        const comp = compareCodesNumeric(a.indicatorCode, b.indicatorCode);
        return sortDirection === 'asc' ? comp : -comp;
      }
      if (sortField === 'standard') {
        const comp = (a.standardName || '').localeCompare(b.standardName || '', 'ar');
        return sortDirection === 'asc' ? comp : -comp;
      }
      if (sortField === 'title') {
        const comp = (a.indicatorName || '').localeCompare(b.indicatorName || '', 'ar');
        return sortDirection === 'asc' ? comp : -comp;
      }
      if (sortField === 'score') {
        const diff = sortDirection === 'asc' ? a.score - b.score : b.score - a.score;
        if (diff !== 0) return diff;
        return compareCodesNumeric(a.indicatorCode, b.indicatorCode);
      }
      if (sortField === 'target') {
        const diff = sortDirection === 'asc' ? aTarget - bTarget : bTarget - aTarget;
        if (diff !== 0) return diff;
        return compareCodesNumeric(a.indicatorCode, b.indicatorCode);
      }
      if (sortField === 'priority') {
        const pOrder: Record<string, number> = { High: 3, Medium: 2, Low: 1 };
        const pA = pOrder[customPriorities[a.resultId] ?? a.suggestedPriority] || 0;
        const pB = pOrder[customPriorities[b.resultId] ?? b.suggestedPriority] || 0;
        const diff = sortDirection === 'asc' ? pA - pB : pB - pA;
        if (diff !== 0) return diff;
        return compareCodesNumeric(a.indicatorCode, b.indicatorCode);
      }
      if (sortField === 'adopted') {
        const vA = a.isAdopted ? 1 : 0;
        const vB = b.isAdopted ? 1 : 0;
        const diff = sortDirection === 'asc' ? vA - vB : vB - vA;
        if (diff !== 0) return diff;
        return compareCodesNumeric(a.indicatorCode, b.indicatorCode);
      }
      return compareCodesNumeric(a.indicatorCode, b.indicatorCode);
    });

  const clearAllFilters = () => {
    setSearchTerm('');
    setSelectedScoreLevels([]);
    setSelectedAdoptions([]);
    setExclusionFilter('active');
    setSelectedStandards([]);
    setSelectedPlanTypes([]);
    setSortField('gap');
    setSortDirection('desc');
  };

  const handleUnadopt = (sugg: ImprovementSuggestion) => {
    if (readOnly) return;
    if (!sugg.adoptedAreaId) {
      onToast('error', 'تعذر تحديد معرف إجراء التحسين المتبنى.');
      return;
    }
    setPendingAction({ type: 'unadopt', sugg });
  };

  const executeUnadopt = async (sugg: ImprovementSuggestion) => {
    if (!sugg.adoptedAreaId) return;
    setIsUnadopting(sugg.resultId);
    try {
      await evaluatorApi.deleteImprovementArea(sugg.adoptedAreaId);
      onToast('success', 'تم إلغاء تبني المقترح وحذفه من إجراءات التحسين بنجاح.');
      setPendingAction(null);
      await fetchSuggestions(targetScore);
    } catch (err: unknown) {
      onToast('error', extractApiErrorMessage(err, 'تعذر إلغاء تبني إجراء التحسين.'));
    } finally {
      setIsUnadopting(null);
    }
  };

  const handleOpenAdopt = (sugg: ImprovementSuggestion) => {
    if (readOnly) return;
    const target = customTargetScores[sugg.resultId] ?? sugg.targetScore;
    const priority = customPriorities[sugg.resultId] ?? sugg.suggestedPriority;
    const gap = Math.max(0, target - sugg.score);
    setSelectedSuggestion({
      ...sugg,
      targetScore: target,
      suggestedPriority: priority,
      gap,
    });
    setIsAdoptModalOpen(true);
  };

  const handleExclude = (sugg: ImprovementSuggestion) => {
    if (readOnly) return;
    if (sugg.isAdopted) {
      onToast('error', 'لا يمكن استبعاد مقترح تم تبنيه كإجراء تحسين مسبقاً.');
      return;
    }
    setPendingAction({ type: 'exclude', sugg });
  };

  const executeExclude = async (sugg: ImprovementSuggestion) => {
    setIsExcluding(sugg.resultId);
    try {
      await evaluatorApi.excludeSuggestion(sugg.resultId);
      onToast('success', 'تم استبعاد المقترح من قائمة العمل بنجاح.');
      setPendingAction(null);
      await fetchSuggestions(targetScore);
    } catch (err: unknown) {
      onToast('error', extractApiErrorMessage(err, 'تعذر استبعاد المقترح.'));
    } finally {
      setIsExcluding(null);
    }
  };

  const handleRestore = async (sugg: ImprovementSuggestion) => {
    if (readOnly) return;
    setIsExcluding(sugg.resultId);
    try {
      await evaluatorApi.restoreSuggestion(sugg.resultId);
      onToast('success', 'تمت استعادة المقترح وإعادته لقائمة الاقتراحات النشطة بنجاح.');
      await fetchSuggestions(targetScore);
    } catch (err: unknown) {
      onToast('error', extractApiErrorMessage(err, 'تعذر استعادة المقترح.'));
    } finally {
      setIsExcluding(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', direction: 'rtl' }}>
      {/* Description & Navigation Header */}
      <div
        style={{
          backgroundColor: 'var(--surface-card)',
          borderRadius: '12px',
          padding: '18px 24px',
          border: '1px solid var(--surface-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
            السجل الرياضي الشامل للمؤشرات دون المستوى المستهدف (FR-SCH-16)
          </h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            جدول حسابي حتمي (بدون ذكاء اصطناعي) يعرض كافة المؤشرات المرصودة بدرجة أقل من المستهدف العام ({targetScore}) — بما فيها الدرجة 2 نحو التميز — لتعديل المستهدف الجماعي والأولوية أو التبني/الاستبعاد السريع.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* مفتاح تبديل التقدير المستهدف الجماعي (مع تحذير تأكيدي) - يشمل المستويات 1 و 2 و 3 */}
          <div
            style={{
              display: 'inline-flex',
              backgroundColor: 'var(--surface-subtle)',
              borderRadius: '8px',
              padding: '3px',
              border: '1px solid var(--surface-border)',
            }}
          >
            <button
              type="button"
              onClick={() => handleToggleTargetScore(3)}
              style={{
                padding: '5px 12px',
                borderRadius: '8px',
                border: 'none',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: targetScore === 3 ? 'var(--surface-card)' : 'transparent',
                color: targetScore === 3 ? 'var(--sem-success-icon)' : 'var(--text-muted)',
                boxShadow: targetScore === 3 ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              المستهدف: 3 (التميز)
            </button>
            <button
              type="button"
              onClick={() => handleToggleTargetScore(2)}
              style={{
                padding: '5px 12px',
                borderRadius: '8px',
                border: 'none',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: targetScore === 2 ? 'var(--surface-card)' : 'transparent',
                color: targetScore === 2 ? 'var(--sem-warning-icon)' : 'var(--text-muted)',
                boxShadow: targetScore === 2 ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              المستهدف: 2 (الفجوات الحرجة)
            </button>
            <button
              type="button"
              onClick={() => handleToggleTargetScore(1)}
              style={{
                padding: '5px 12px',
                borderRadius: '8px',
                border: 'none',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: targetScore === 1 ? 'var(--surface-card)' : 'transparent',
                color: targetScore === 1 ? 'var(--sem-danger-icon)' : 'var(--text-muted)',
                boxShadow: targetScore === 1 ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              المستهدف: 1 (الحد الأدنى)
            </button>
          </div>

          <button
            type="button"
            onClick={() => fetchSuggestions(targetScore)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              border: '1px solid var(--surface-border-strong)',
              backgroundColor: 'var(--surface-card)',
              color: 'var(--text-secondary)',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            تحديث الاقتراحات
          </button>
          {onNavigateToPlans && (
            <button
              type="button"
              onClick={() => onNavigateToPlans()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--brand-primary)',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <span>الذهاب لخطط التحسين</span>
              <ArrowRight size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Unified Search, Filter & Sort Controls */}
      <UnifiedFilterSortBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="ابحث برمز المؤشر أو اسمه أو المعيار..."
        totalResultsCount={filteredSuggestions.length}
        onResetAll={clearAllFilters}
        filterSections={[
          {
            id: 'score',
            label: 'مستوى الدرجة',
            mode: 'multi',
            selectedValues: selectedScoreLevels,
            onChange: setSelectedScoreLevels,
            options: [
              { value: '0', label: 'أولوية حرجة — درجة 0', count: count0 },
              { value: '1', label: 'أولوية عالية — درجة 1', count: count1 },
              { value: '2', label: 'أولوية متوسطة — درجة 2', count: count2 },
              { value: '3', label: 'فجوات التميز — درجة 3', count: count3 },
            ],
          },
          {
            id: 'adoption',
            label: 'حالة التبني',
            mode: 'multi',
            selectedValues: selectedAdoptions,
            onChange: setSelectedAdoptions,
            options: [
              { value: 'unadopted', label: 'لم يتم تبنيها بعد', count: unadoptedCount },
              { value: 'adopted', label: 'تم تبنيها مسبقاً', count: adoptedCount },
            ],
          },
          {
            id: 'exclusion',
            label: 'حالة الاستبعاد',
            mode: 'single',
            selectedValues: exclusionFilter === 'active' ? [] : [exclusionFilter],
            onChange: (vals) => setExclusionFilter((vals[0] as 'active' | 'excluded' | 'all') || 'active'),
            options: [
              { value: 'excluded', label: 'المستبعدة فقط', count: excludedCount },
              { value: 'all', label: 'عرض الكل مع المستبعدة', count: totalCount },
            ],
          },
          {
            id: 'standard',
            label: 'المعيار الرئيسي',
            mode: 'multi',
            searchable: true,
            selectedValues: selectedStandards,
            onChange: setSelectedStandards,
            options: standardsList.map((std) => ({ value: std, label: std })),
          },
          {
            id: 'planType',
            label: 'مسار الخطة الموصى به',
            mode: 'multi',
            selectedValues: selectedPlanTypes,
            onChange: setSelectedPlanTypes,
            options: [
              { value: 'QualityImprovement', label: 'خطة تحسين الجودة المدرسية' },
              { value: 'StaffProfessionalDevelopment', label: 'خطة التطوير المهني للكوادر' },
              { value: 'AnnualOperational', label: 'الخطة التشغيلية السنوية' },
            ],
          },
        ]}
        sortKey={sortField}
        sortDirection={sortDirection}
        onSortChange={(key, dir) => {
          setSortField(key as SortField);
          setSortDirection(dir);
        }}
        sortOptions={[
          { key: 'gap', label: 'حجم الفجوة', defaultDirection: 'desc' },
          { key: 'priority', label: 'الأولوية المحددة', defaultDirection: 'desc' },
          { key: 'score', label: 'الدرجة الحالية', defaultDirection: 'asc' },
          { key: 'code', label: 'رمز المؤشر', defaultDirection: 'asc' },
          { key: 'standard', label: 'المعيار الرئيسي', defaultDirection: 'asc' },
          { key: 'adopted', label: 'حالة التبني', defaultDirection: 'desc' },
        ]}
      />

      {/* Suggestions Table */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          overflow: 'hidden',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'right' }}>
                <th
                  onClick={() => handleHeaderSort('standard')}
                  style={{ padding: '12px 14px', width: '130px', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب المعيار الرئيسي"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span>المعيار الرئيسي</span>
                    {renderSortIcon('standard')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('code')}
                  style={{ padding: '12px 14px', width: '100px', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب كود المؤشر"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span>كود المؤشر</span>
                    {renderSortIcon('code')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('title')}
                  style={{ padding: '12px 14px', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب اسم المؤشر"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <span>اسم المؤشر المعياري</span>
                    {renderSortIcon('title')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('score')}
                  style={{ padding: '12px 14px', width: '80px', textAlign: 'center', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب الدرجة الحالية"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <span>الدرجة</span>
                    {renderSortIcon('score')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('target')}
                  style={{ padding: '12px 14px', width: '90px', textAlign: 'center', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب التقدير المستهدف"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <span>المستهدف</span>
                    {renderSortIcon('target')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('gap')}
                  style={{ padding: '12px 14px', width: '80px', textAlign: 'center', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب حجم الفجوة"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <span>الفجوة</span>
                    {renderSortIcon('gap')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('priority')}
                  style={{ padding: '12px 14px', width: '130px', textAlign: 'center', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب الأولوية"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <span>الأولوية</span>
                    {renderSortIcon('priority')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('adopted')}
                  style={{ padding: '12px 14px', width: '105px', textAlign: 'center', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب حالة التبني"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <span>حالة التبني</span>
                    {renderSortIcon('adopted')}
                  </div>
                </th>
                <th style={{ padding: '12px 14px', width: '180px', textAlign: 'center' }}>إجراء التحسين</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                    جارِ احتساب مقترحات الفجوات المعيارية...
                  </td>
                </tr>
              ) : filteredSuggestions.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: '#64748b', fontWeight: 600 }}>
                    {suggestions.length === 0
                      ? 'ممتاز! كافة المؤشرات المرصودة حققت التقدير المستهدف ولا توجد فجوات حالياً.'
                      : 'لا توجد مقترحات تطابق خيارات التصفية المحددة.'}
                  </td>
                </tr>
              ) : (
                filteredSuggestions.map((sugg) => {
                  const effectiveTarget = customTargetScores[sugg.resultId] ?? sugg.targetScore;
                  const effectiveGap = Math.max(0, effectiveTarget - sugg.score);
                  const effectivePriority = customPriorities[sugg.resultId] ?? sugg.suggestedPriority;
                  const isBusy = isExcluding === sugg.resultId || isUnadopting === sugg.resultId;

                  return (
                    <tr
                      key={sugg.resultId}
                      style={{
                        borderBottom: '1px solid var(--surface-border)',
                        backgroundColor: sugg.isExcluded ? 'var(--sem-danger-bg)' : sugg.isAdopted ? 'var(--surface-subtle)' : 'var(--surface-card)',
                        opacity: sugg.isExcluded ? 0.78 : 1,
                      }}
                    >
                      <td style={{ padding: '12px 14px', color: 'var(--text-secondary)', fontSize: '12.5px', fontWeight: 700 }}>
                        {sugg.standardName || 'المعايير الوطنية'}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: 'var(--brand-primary)' }}>
                        {sugg.indicatorCode}
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {sugg.indicatorName}
                          {sugg.isExcluded && (
                            <span
                              style={{
                                marginRight: '8px',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                backgroundColor: 'var(--sem-danger-bg)',
                                color: 'var(--sem-danger-text)',
                                border: '1px solid var(--sem-danger-border)',
                                fontSize: '10.5px',
                                fontWeight: 700,
                              }}
                            >
                              مستبعد من الخطة
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          الإجراء المقترح: {sugg.suggestedName}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {(() => {
                          const scoreTheme = getScoreLevelColor(sugg.score);
                          return (
                            <span
                              style={{
                                display: 'inline-block',
                                minWidth: '30px',
                                padding: '2px 8px',
                                borderRadius: '8px',
                                backgroundColor: scoreTheme.bg,
                                color: scoreTheme.primary,
                                border: `1px solid ${scoreTheme.border}`,
                                fontWeight: 800,
                                fontSize: '12.5px',
                              }}
                              title={scoreTheme.label}
                            >
                              {sugg.score}
                            </span>
                          );
                        })()}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <select
                          disabled={readOnly}
                          title={readOnly ? 'تعديل التقدير المستهدف محصور بمقيم المدرسة المعتمد (وضع الملاحظة فقط)' : undefined}
                          value={effectiveTarget}
                          onChange={async (e) => {
                            const val = Number(e.target.value);
                            setCustomTargetScores((prev) => ({ ...prev, [sugg.resultId]: val }));
                            if (sugg.isAdopted && sugg.adoptedAreaId) {
                              try {
                                await evaluatorApi.updateImprovementArea(sugg.adoptedAreaId, { targetScore: val });
                                onToast('success', 'تم تحديث التقدير المستهدف للإجراء المتبنى بنجاح.');
                              } catch {
                                onToast('error', 'تعذر تحديث المستهدف في قاعدة البيانات.');
                              }
                            }
                          }}
                          style={{
                            padding: '4px 6px',
                            borderRadius: '8px',
                            border: '1px solid var(--surface-border-strong)',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            backgroundColor: 'var(--surface-card)',
                            color: 'var(--sem-success-icon)',
                            cursor: readOnly ? 'default' : 'pointer',
                          }}
                        >
                          <option value={1}>1 (مقبول)</option>
                          <option value={2}>2 (جيد)</option>
                          <option value={3}>3 (متميز)</option>
                        </select>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 800, color: '#d97706' }}>
                        -{effectiveGap}
                      </td>

                      {/* Priority Control Directly from Table */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <select
                          disabled={readOnly}
                          title={readOnly ? 'تعديل مستوى الأولوية محصور بمقيم المدرسة المعتمد (وضع الملاحظة فقط)' : undefined}
                          value={effectivePriority}
                          onChange={async (e) => {
                            const val = e.target.value as PriorityLevel;
                            setCustomPriorities((prev) => ({ ...prev, [sugg.resultId]: val }));
                            if (sugg.isAdopted && sugg.adoptedAreaId) {
                              try {
                                await evaluatorApi.updateImprovementArea(sugg.adoptedAreaId, { priority: val });
                                onToast('success', 'تم تحديث أولوية الإجراء المتبنى بنجاح.');
                              } catch {
                                onToast('error', 'تعذر تحديث الأولوية في قاعدة البيانات.');
                              }
                            }
                          }}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '8px',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            backgroundColor:
                              effectivePriority === 'High'
                                ? 'var(--sem-danger-bg)'
                                : effectivePriority === 'Medium'
                                ? 'var(--sem-warning-bg)'
                                : 'var(--sem-success-bg)',
                            color:
                              effectivePriority === 'High'
                                ? 'var(--sem-danger-text)'
                                : effectivePriority === 'Medium'
                                ? 'var(--sem-warning-text)'
                                : 'var(--sem-success-text)',
                            border: `1px solid ${
                              effectivePriority === 'High'
                                ? 'var(--sem-danger-border)'
                                : effectivePriority === 'Medium'
                                ? 'var(--sem-warning-border)'
                                : 'var(--sem-success-border)'
                            }`,
                            cursor: readOnly ? 'default' : 'pointer',
                            outline: 'none',
                          }}
                        >
                          <option value="High">عالية</option>
                          <option value="Medium">متوسطة</option>
                          <option value="Low">منخفضة</option>
                        </select>
                      </td>

                      {/* Adoption Status */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {sugg.isAdopted ? (
                          <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                color: 'var(--brand-primary)',
                                fontSize: '12px',
                                fontWeight: 800,
                              }}
                            >
                              <CheckCircle2 size={14} />
                              متبنى بالخطة
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (sugg.adoptedPlan?.planId) {
                                  sessionStorage.setItem('selectedImprovementPlanId', String(sugg.adoptedPlan.planId));
                                  onNavigateToPlans?.(sugg.adoptedPlan.planId);
                                } else {
                                  onNavigateToPlans?.();
                                }
                              }}
                              style={{
                                fontSize: '11px',
                                padding: '3px 8px',
                                borderRadius: '8px',
                                backgroundColor: '#F0FDF4',
                                border: '1px solid #BBF7D0',
                                color: '#15803D',
                                fontWeight: 700,
                                maxWidth: '190px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#DCFCE7';
                                e.currentTarget.style.borderColor = '#86EFAC';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = '#F0FDF4';
                                e.currentTarget.style.borderColor = '#BBF7D0';
                              }}
                              title={
                                sugg.adoptedPlan
                                  ? `انتقال مباشر إلى الخطة: ${sugg.adoptedPlan.planTitle} (${sugg.adoptedPlan.versionTag || `v${sugg.adoptedPlan.versionNumber || 1}`})`
                                  : 'انتقال إلى خطة التحسين المعتمدة'
                              }
                            >
                              <span>
                                {sugg.adoptedPlan?.planTitle
                                  ? `متبناة في: ${sugg.adoptedPlan.planTitle} (v${sugg.adoptedPlan.versionNumber || 1}${sugg.adoptedPlan.versionTag ? ` - ${sugg.adoptedPlan.versionTag}` : ''})`
                                  : 'خطة التحسين'}
                              </span>
                              <ArrowRight size={11} style={{ flexShrink: 0 }} />
                            </button>
                          </div>
                        ) : sugg.isPreviouslyAdopted ? (
                          <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                color: '#D97706',
                                fontSize: '11.5px',
                                fontWeight: 800,
                              }}
                            >
                              <Clock size={13} />
                              متبنى سابقاً (مؤرشف)
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (sugg.adoptedPlan?.planId) {
                                  sessionStorage.setItem('selectedImprovementPlanId', String(sugg.adoptedPlan.planId));
                                  onNavigateToPlans?.(sugg.adoptedPlan.planId);
                                } else {
                                  onNavigateToPlans?.();
                                }
                              }}
                              style={{
                                fontSize: '11px',
                                padding: '3px 8px',
                                borderRadius: '8px',
                                backgroundColor: '#FFFBEB',
                                border: '1px solid #FDE68A',
                                color: '#B45309',
                                fontWeight: 700,
                                maxWidth: '190px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#FEF3C7';
                                e.currentTarget.style.borderColor = '#FCD34D';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = '#FFFBEB';
                                e.currentTarget.style.borderColor = '#FDE68A';
                              }}
                              title={
                                sugg.adoptedPlan
                                  ? `تم تبنيه آخر مرة في: ${sugg.adoptedPlan.planTitle} (v${sugg.adoptedPlan.versionNumber || 1}) - اضغط للاستعراض`
                                  : 'تم تبنيه في نسخة سابقة مؤرشفة'
                              }
                            >
                              <span>
                                {sugg.adoptedPlan?.planTitle
                                  ? `آخر تبنٍّ: ${sugg.adoptedPlan.planTitle} (v${sugg.adoptedPlan.versionNumber || 1})`
                                  : 'نسخة سابقة مؤرشفة'}
                              </span>
                              <ArrowRight size={11} style={{ flexShrink: 0 }} />
                            </button>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '12px', fontWeight: 500 }}>بانتظار التبني</span>
                        )}
                      </td>

                      {/* Action & Exclude Controls */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                          {!sugg.isAdopted && !readOnly ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleOpenAdopt(sugg)}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '8px',
                                  backgroundColor: sugg.isPreviouslyAdopted ? 'var(--brand-primary)' : 'var(--brand-primary)',
                                  color: '#ffffff',
                                  border: 'none',
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  cursor: isBusy ? 'not-allowed' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  boxShadow: sugg.isPreviouslyAdopted
                                    ? 'var(--brand-glow)'
                                    : 'var(--brand-glow)',
                                }}
                                title={
                                  sugg.isPreviouslyAdopted
                                    ? 'إعادة تبني هذا المؤشر في الخطة النشطة الحالية'
                                    : 'تبني هذا المؤشر كإجراء تحسين في الخطة المدرسية'
                                }
                              >
                                <Target size={13} />
                                {sugg.isPreviouslyAdopted ? 'تبني بالخطة الحالية' : 'تبني الإجراء'}
                              </button>

                              {!sugg.isExcluded ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleExclude(sugg)}
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '8px',
                                    backgroundColor: 'var(--surface-card)',
                                    color: 'var(--text-secondary)',
                                    border: '1px solid var(--surface-border-strong)',
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    cursor: isBusy ? 'not-allowed' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                  }}
                                  title="استبعاد هذا المقترح من خطة العمل الحالية"
                                >
                                  <EyeOff size={12} color="#94A3B8" />
                                  <span>استبعاد</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRestore(sugg)}
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '8px',
                                    backgroundColor: 'var(--brand-soft)',
                                    color: 'var(--brand-primary-hover)',
                                    border: '1px solid var(--brand-border)',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: isBusy ? 'not-allowed' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                  }}
                                  title="استعادة هذا المقترح وإعادته للمقترحات النشطة"
                                >
                                  <RotateCcw size={12} color="var(--brand-primary)" />
                                  <span>استعادة</span>
                                </button>
                              )}
                            </>
                          ) : sugg.isAdopted && !readOnly && sugg.adoptedAreaId ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleUnadopt(sugg)}
                              style={{
                                padding: '5px 10px',
                                borderRadius: '8px',
                                backgroundColor: '#FEF2F2',
                                color: '#DC2626',
                                border: '1px solid #FECACA',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: isBusy ? 'not-allowed' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                              title="إلغاء تبني هذا المؤشر وحذفه من إجراءات التحسين"
                            >
                              <Trash2 size={12} />
                              <span>{isUnadopting === sugg.resultId ? 'جارٍ الإلغاء...' : 'إلغاء التبني'}</span>
                            </button>
                          ) : (
                            <span
                              style={{
                                fontSize: '11px',
                                color: sugg.isAdopted ? 'var(--brand-primary)' : '#64748B',
                                backgroundColor: sugg.isAdopted ? 'var(--brand-soft)' : '#F1F5F9',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontWeight: 600,
                              }}
                              title={readOnly ? 'وضع الملاحظة الإدارية فقط — تعديل المبادرات محصور بالمقيم المعتمد' : undefined}
                            >
                              {sugg.isAdopted ? 'متبنى بالخطة' : 'للاطلاع'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adopt Suggestion Modal */}
      <AdoptSuggestionModal
        isOpen={isAdoptModalOpen}
        onClose={() => {
          setIsAdoptModalOpen(false);
          setSelectedSuggestion(null);
        }}
        suggestion={selectedSuggestion}
        onSuccess={(msg) => {
          onToast('success', msg);
          fetchSuggestions();
        }}
      />
      <ConfirmationDialog
        isOpen={pendingAction !== null}
        title={
          pendingAction?.type === 'targetScore'
            ? 'تغيير التقدير المستهدف الجماعي'
            : pendingAction?.type === 'unadopt'
            ? 'إلغاء تبني المقترح'
            : 'استبعاد مقترح المؤشر'
        }
        message={
          pendingAction?.type === 'targetScore'
            ? 'تغيير التقدير المستهدف الجماعي سيؤدي إلى إعادة احتساب كافة فجوات المؤشرات وفق المستهدف الجديد. هل تريد الاستمرار؟'
            : pendingAction?.type === 'unadopt'
            ? `هل أنت متأكد من إلغاء تبني مؤشر «${pendingAction.sugg.indicatorName}» وحذفه من إجراءات التحسين؟`
            : pendingAction?.type === 'exclude'
            ? `هل أنت متأكد من استبعاد مقترح المؤشر «${pendingAction.sugg.indicatorName}» من خطة العمل الحالية؟`
            : ''
        }
        confirmLabel={pendingAction?.type === 'targetScore' ? 'تأكيد التغيير' : 'تأكيد'}
        variant={pendingAction?.type === 'unadopt' ? 'danger' : 'warning'}
        isLoading={Boolean(isUnadopting || isExcluding)}
        onCancel={() => setPendingAction(null)}
        onConfirm={async () => {
          if (!pendingAction) return;
          if (pendingAction.type === 'targetScore') {
            setCustomTargetScores({});
            setTargetScore(pendingAction.newScore);
            setPendingAction(null);
          } else if (pendingAction.type === 'unadopt') {
            await executeUnadopt(pendingAction.sugg);
          } else if (pendingAction.type === 'exclude') {
            await executeExclude(pendingAction.sugg);
          }
        }}
      />
    </div>
  );
};
