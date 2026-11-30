import React from 'react';
import {
  UnifiedFilterSortBar,
  type FilterSectionConfig,
  type ActiveChipItem,
} from '../../../../components/ui/UnifiedFilterSortBar';
import type { ImprovementAreaBrief, ImprovementPlanAction } from '../../api/evaluationTypes';

export interface PlanFilterAreaOption {
  areaId: number;
  name: string;
  indicatorCode?: string;
  standardCode?: string;
}

interface PlanActionFilterBarProps {
  actions: ImprovementPlanAction[];
  sortedCount: number;
  availableAreasForFilter: PlanFilterAreaOption[];
  planAreas?: ImprovementAreaBrief[];
  searchActionTerm: string;
  onSearchActionTermChange: (value: string) => void;
  filterAreaId: string;
  onFilterAreaIdChange: (value: string) => void;
  filterPriority: string;
  onFilterPriorityChange: (value: string) => void;
  filterGap: string;
  onFilterGapChange: (value: string) => void;
  filterTimeRemaining: string;
  onFilterTimeRemainingChange: (value: string) => void;
  filterStatus: string;
  onFilterStatusChange: (value: string) => void;
  sortBy: string;
  onSortByChange: (value: string) => void;
  onResetAll: () => void;
}

/**
 * شريط البحث والفلاتر الموحد لجدول الإجراءات التنفيذية (UnifiedFilterSortBar).
 */
export const PlanActionFilterBar: React.FC<PlanActionFilterBarProps> = ({
  actions,
  sortedCount,
  availableAreasForFilter,
  planAreas,
  searchActionTerm,
  onSearchActionTermChange,
  filterAreaId,
  onFilterAreaIdChange,
  filterPriority,
  onFilterPriorityChange,
  filterGap,
  onFilterGapChange,
  filterTimeRemaining,
  onFilterTimeRemainingChange,
  filterStatus,
  onFilterStatusChange,
  sortBy,
  onSortByChange,
  onResetAll,
}) => {
  const filterSections: FilterSectionConfig[] = [
    {
      id: 'status',
      label: 'حالة التنفيذ',
      mode: 'single',
      selectedValues: filterStatus === 'ALL' ? [] : [filterStatus],
      onChange: (vals) => onFilterStatusChange(vals[0] ?? 'ALL'),
      options: [
        { value: 'InProgress', label: 'قيد التنفيذ', count: actions.filter((a) => a.status === 'InProgress').length },
        { value: 'Done', label: 'مكتمل', count: actions.filter((a) => a.status === 'Done').length },
        { value: 'Pending', label: 'لم يبدأ / معلق', count: actions.filter((a) => a.status === 'Pending').length },
        { value: 'Cancelled', label: 'ملغي / مؤجل', count: actions.filter((a) => a.status === 'Cancelled').length },
      ],
    },
    {
      id: 'priority',
      label: 'الأولوية',
      mode: 'single',
      selectedValues: filterPriority === 'ALL' ? [] : [filterPriority],
      onChange: (vals) => onFilterPriorityChange(vals[0] ?? 'ALL'),
      options: [
        { value: 'High', label: 'عالية', count: actions.filter((a) => a.priority === 'High').length },
        { value: 'Medium', label: 'متوسطة', count: actions.filter((a) => a.priority === 'Medium').length },
        { value: 'Low', label: 'منخفضة', count: actions.filter((a) => a.priority === 'Low').length },
      ],
    },
    {
      id: 'area',
      label: 'المجال والمؤشر',
      mode: 'single',
      searchable: true,
      selectedValues: filterAreaId === 'ALL' ? [] : [filterAreaId],
      onChange: (vals) => onFilterAreaIdChange(vals[0] ?? 'ALL'),
      options: availableAreasForFilter.map((ar) => ({
        value: String(ar.areaId),
        label: ar.indicatorCode ? `${ar.indicatorCode}: ${ar.name}` : ar.name,
      })),
    },
    {
      id: 'gap',
      label: 'الفجوة',
      mode: 'single',
      selectedValues: filterGap === 'ALL' ? [] : [filterGap],
      onChange: (vals) => onFilterGapChange(vals[0] ?? 'ALL'),
      options: [
        { value: 'HAS_GAP', label: 'توجد فجوة (1+)' },
        { value: 'HIGH_GAP', label: 'فجوة عالية (2–3)' },
        { value: 'ZERO_GAP', label: 'بدون فجوة' },
      ],
    },
    {
      id: 'timeRemaining',
      label: 'المهلة الزمنية',
      mode: 'single',
      selectedValues: filterTimeRemaining === 'ALL' ? [] : [filterTimeRemaining],
      onChange: (vals) => onFilterTimeRemainingChange(vals[0] ?? 'ALL'),
      options: [
        { value: 'OVERDUE', label: 'متأخر عن الموعد' },
        { value: 'URGENT', label: 'عاجل (خلال 7 أيام)' },
        { value: 'ON_TRACK', label: 'ضمن الجدول' },
      ],
    },
  ];

  const [sortKey, sortDirection] = (() => {
    if (sortBy === 'default') return ['default', 'desc' as const];
    const parts = sortBy.split('_');
    const dir = parts[parts.length - 1] === 'asc' ? ('asc' as const) : ('desc' as const);
    return [parts.slice(0, -1).join('_'), dir];
  })();

  const activeChips: ActiveChipItem[] = [];
  if (filterStatus !== 'ALL') {
    const lbl = filterSections[0].options.find((o) => o.value === filterStatus)?.label || filterStatus;
    activeChips.push({ id: 'status', label: `الحالة: ${lbl}`, onRemove: () => onFilterStatusChange('ALL') });
  }
  if (filterPriority !== 'ALL') {
    const lbl = filterSections[1].options.find((o) => o.value === filterPriority)?.label || filterPriority;
    activeChips.push({ id: 'priority', label: `الأولوية: ${lbl}`, onRemove: () => onFilterPriorityChange('ALL') });
  }
  if (filterAreaId !== 'ALL') {
    const areaObj = planAreas?.find((a) => String(a.areaId) === filterAreaId);
    activeChips.push({
      id: 'area',
      label: `المجال: ${areaObj?.name || filterAreaId}`,
      onRemove: () => onFilterAreaIdChange('ALL'),
    });
  }
  if (filterGap !== 'ALL') {
    const lbl = filterSections[3].options.find((o) => o.value === filterGap)?.label || filterGap;
    activeChips.push({ id: 'gap', label: `الفجوة: ${lbl}`, onRemove: () => onFilterGapChange('ALL') });
  }
  if (filterTimeRemaining !== 'ALL') {
    const lbl = filterSections[4].options.find((o) => o.value === filterTimeRemaining)?.label || filterTimeRemaining;
    activeChips.push({ id: 'time', label: `المهلة: ${lbl}`, onRemove: () => onFilterTimeRemainingChange('ALL') });
  }

  return (
    <div style={{ padding: '12px 16px', backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
      <UnifiedFilterSortBar
        searchValue={searchActionTerm}
        onSearchChange={onSearchActionTermChange}
        searchPlaceholder="بحث في الإجراءات، المسؤولين، المعايير..."
        filterSections={filterSections}
        sortOptions={[
          { key: 'default', label: 'الترتيب الافتراضي', defaultDirection: 'desc' },
          { key: 'priority', label: 'الأولوية', defaultDirection: 'desc' },
          { key: 'gap', label: 'الفجوة', defaultDirection: 'desc' },
          { key: 'start_date', label: 'تاريخ البدء', defaultDirection: 'asc' },
          { key: 'time_remaining', label: 'المهلة المتبقية', defaultDirection: 'asc' },
        ]}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSortChange={(key, dir) => {
          onSortByChange(key === 'default' ? 'default' : `${key}_${dir}`);
        }}
        activeChips={activeChips}
        totalResultsCount={sortedCount}
        onResetAll={onResetAll}
      />
    </div>
  );
};
