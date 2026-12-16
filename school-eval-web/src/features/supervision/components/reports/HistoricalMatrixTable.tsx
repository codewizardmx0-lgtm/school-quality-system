/**
 * Component: HistoricalMatrixTable
 * مصفوفة المقارنة التراكمية الهرمية (7 معايير رئيسية ← 14 معياراً فرعياً ← 109 مؤشرات ← بطاقة مقارنة تفصيلية).
 */

import React, { useState, useMemo } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Minus,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Layers,
  Paperclip,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import {
  UnifiedFilterSortBar,
  type FilterSectionConfig,
  type SortOptionConfig,
  type ActiveChipItem,
} from '../../../../components/ui/UnifiedFilterSortBar';
import { IndicatorComparisonCard } from './IndicatorComparisonCard';
import type { HistoricalStandardDelta, HistoricalIndicatorDelta } from '../../api/supervisionTypes';

interface HistoricalMatrixTableProps {
  standardsDeltas: HistoricalStandardDelta[];
  allIndicatorsDeltas?: HistoricalIndicatorDelta[];
  baseCycleYear: string;
  comparedCycleYear: string;
  previousTotal: number;
  currentTotal: number;
  netDelta: number;
  isSameCycle?: boolean;
  onOpenImprovementPlan?: () => void;
  onOpenRubric?: () => void;
}

type DeltaSortKey = 'name' | 'previousScore' | 'currentScore' | 'delta';
type SortDirection = 'asc' | 'desc';

export const HistoricalMatrixTable: React.FC<HistoricalMatrixTableProps> = ({
  standardsDeltas,
  allIndicatorsDeltas = [],
  baseCycleYear,
  comparedCycleYear,
  previousTotal,
  currentTotal,
  netDelta,
  isSameCycle = false,
  onOpenImprovementPlan,
  onOpenRubric,
}) => {
  const [sortKey, setSortKey] = useState<DeltaSortKey>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [expandedStandards, setExpandedStandards] = useState<Record<number, boolean>>({});
  const [expandedIndicators, setExpandedIndicators] = useState<Record<number, boolean>>({});
  const [selectedTrends, setSelectedTrends] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const effectiveStandardsDeltas = useMemo(() => {
    if (!isSameCycle) return standardsDeltas;
    return standardsDeltas.map((s) => ({
      ...s,
      previousScore: s.currentScore,
      previousPercentage: s.currentPercentage,
      delta: 0.0,
      percentageDelta: 0.0,
      trend: 'same' as const,
      subStandards: (s.subStandards ?? []).map((sub) => ({
        ...sub,
        previousScore: sub.currentScore,
        previousPercentage: sub.currentPercentage,
        delta: 0.0,
        percentageDelta: 0.0,
        trend: 'same' as const,
      })),
    }));
  }, [standardsDeltas, isSameCycle]);

  const effectiveIndicatorsDeltas = useMemo(() => {
    if (!isSameCycle) return allIndicatorsDeltas;
    return allIndicatorsDeltas.map((ind) => ({
      ...ind,
      previousScore: ind.currentScore,
      previousPercentage: ind.currentPercentage,
      delta: 0,
      percentageDelta: 0,
      trend: 'maintained' as const,
    }));
  }, [allIndicatorsDeltas, isSameCycle]);

  const displayPrevTotal = isSameCycle ? currentTotal : previousTotal;
  const displayNetDelta = isSameCycle ? 0.0 : netDelta;

  const toggleStandard = (stdId: number) => {
    setExpandedStandards((prev) => ({ ...prev, [stdId]: !prev[stdId] }));
  };

  const toggleIndicator = (indicatorId: number) => {
    setExpandedIndicators((prev) => ({ ...prev, [indicatorId]: !prev[indicatorId] }));
  };

  const toggleAllStandards = (expand: boolean) => {
    const updated: Record<number, boolean> = {};
    effectiveStandardsDeltas.forEach((s) => {
      updated[s.standardId] = expand;
    });
    setExpandedStandards(updated);
  };

  const handleSort = (key: DeltaSortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection(key === 'name' ? 'asc' : 'desc');
    }
  };

  const renderSortIndicator = (key: DeltaSortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown size={13} style={{ opacity: 0.35, flexShrink: 0 }} />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp size={13} style={{ color: 'var(--brand-primary)', flexShrink: 0 }} />
    ) : (
      <ArrowDown size={13} style={{ color: 'var(--brand-primary)', flexShrink: 0 }} />
    );
  };

  const sortedDeltas = useMemo(() => {
    const list = [...effectiveStandardsDeltas];
    return list.sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortDirection === 'asc' ? valA - valB : valB - valA;
      }
      return sortDirection === 'asc'
        ? String(valA || '').localeCompare(String(valB || ''), 'ar')
        : String(valB || '').localeCompare(String(valA || ''), 'ar');
    });
  }, [effectiveStandardsDeltas, sortKey, sortDirection]);

  const filteredIndicatorsMap = useMemo(() => {
    const map: Record<number, HistoricalIndicatorDelta[]> = {};
    effectiveStandardsDeltas.forEach((s) => {
      map[s.standardId] = [];
    });

    const q = searchQuery.trim().toLowerCase();
    effectiveIndicatorsDeltas.forEach((ind) => {
      if (selectedTrends.length > 0 && !selectedTrends.includes(ind.trend)) {
        return;
      }
      if (q) {
        const matched =
          ind.code.toLowerCase().includes(q) ||
          ind.name.toLowerCase().includes(q) ||
          (ind.subStandardName ?? '').toLowerCase().includes(q) ||
          (ind.currentJustification ?? '').toLowerCase().includes(q) ||
          (ind.previousJustification ?? '').toLowerCase().includes(q);
        if (!matched) return;
      }
      if (!map[ind.standardId]) {
        map[ind.standardId] = [];
      }
      map[ind.standardId].push(ind);
    });

    return map;
  }, [effectiveStandardsDeltas, effectiveIndicatorsDeltas, selectedTrends, searchQuery]);

  const indicatorsCounts = useMemo(() => {
    const counts = { all: allIndicatorsDeltas.length, improved: 0, regressed: 0, maintained: 0, new: 0 };
    allIndicatorsDeltas.forEach((i) => {
      if (i.trend === 'improved') counts.improved++;
      else if (i.trend === 'regressed') counts.regressed++;
      else if (i.trend === 'maintained') counts.maintained++;
      else if (i.trend === 'new') counts.new++;
    });
    return counts;
  }, [allIndicatorsDeltas]);

  const filterSections: FilterSectionConfig[] = [
    {
      id: 'trend',
      label: 'اتجاه تغيّر المؤشر',
      mode: 'multi',
      options: [
        { value: 'improved', label: 'تحسن', count: indicatorsCounts.improved },
        { value: 'regressed', label: 'تراجع', count: indicatorsCounts.regressed },
        { value: 'maintained', label: 'ثبات', count: indicatorsCounts.maintained },
        { value: 'new', label: 'مستحدث', count: indicatorsCounts.new },
      ],
      selectedValues: selectedTrends,
      onChange: setSelectedTrends,
    },
  ];

  const sortOptions: SortOptionConfig[] = [
    { key: 'name', label: 'ترتيب المعيار', defaultDirection: 'asc' },
    { key: 'delta', label: 'صافي التغيّر (Delta)', defaultDirection: 'desc' },
    { key: 'currentScore', label: 'درجة الدورة الحالية', defaultDirection: 'desc' },
    { key: 'previousScore', label: 'درجة الدورة السابقة', defaultDirection: 'desc' },
  ];

  const activeChips: ActiveChipItem[] = selectedTrends.map((t) => ({
    id: `trend-${t}`,
    label:
      t === 'improved'
        ? 'الاتجاه: تحسن'
        : t === 'regressed'
          ? 'الاتجاه: تراجع'
          : t === 'maintained'
            ? 'الاتجاه: ثبات'
            : 'الاتجاه: مستحدث',
    onRemove: () => setSelectedTrends((prev) => prev.filter((item) => item !== t)),
  }));

  const filteredTotalCount = useMemo(
    () => Object.values(filteredIndicatorsMap).reduce((sum, arr) => sum + arr.length, 0),
    [filteredIndicatorsMap]
  );

  const getTrendBadge = (trend: string, delta: number) => {
    if (trend === 'up' || trend === 'improved') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 9px',
            borderRadius: '999px',
            backgroundColor: 'var(--brand-soft)',
            color: 'var(--brand-primary-hover)',
            border: '1px solid var(--brand-border)',
            fontSize: '12px',
            fontWeight: 700,
          }}
        >
          <ArrowUp size={13} />
          <span>+{delta.toFixed(2)}</span>
        </span>
      );
    }
    if (trend === 'down' || trend === 'regressed') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 9px',
            borderRadius: '999px',
            backgroundColor: '#FEE2E2',
            color: '#B91C1C',
            border: '1px solid #FECACA',
            fontSize: '12px',
            fontWeight: 700,
          }}
        >
          <ArrowDown size={13} />
          <span>{delta.toFixed(2)}</span>
        </span>
      );
    }
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '3px 9px',
          borderRadius: '999px',
          backgroundColor: '#F1F5F9',
          color: '#475569',
          border: '1px solid #E2E8F0',
          fontSize: '12px',
          fontWeight: 700,
        }}
      >
        <Minus size={13} />
        <span>0.00</span>
      </span>
    );
  };

  const getIndicatorTrendPill = (trend: string, delta: number) => {
    if (trend === 'improved') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 8px',
            borderRadius: '6px',
            backgroundColor: '#DCFCE7',
            color: '#15803D',
            fontSize: '11px',
            fontWeight: 700,
          }}
        >
          <ArrowUp size={11} />
          <span>تحسن (+{delta})</span>
        </span>
      );
    }
    if (trend === 'regressed') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 8px',
            borderRadius: '6px',
            backgroundColor: '#FEE2E2',
            color: '#B91C1C',
            fontSize: '11px',
            fontWeight: 700,
          }}
        >
          <ArrowDown size={11} />
          <span>تراجع ({delta})</span>
        </span>
      );
    }
    if (trend === 'new') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 8px',
            borderRadius: '6px',
            backgroundColor: '#DBEAFE',
            color: '#1D4ED8',
            fontSize: '11px',
            fontWeight: 700,
          }}
        >
          <Sparkles size={11} />
          <span>مستحدث</span>
        </span>
      );
    }
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '2px 8px',
          borderRadius: '6px',
          backgroundColor: '#F1F5F9',
          color: '#475569',
          fontSize: '11px',
          fontWeight: 700,
        }}
      >
        <Minus size={11} />
        <span>ثبات</span>
      </span>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
      {/* شريط الفلترة والفرز الموحد */}
      <UnifiedFilterSortBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="ابحث برمز أو عنوان المؤشر، المجال الفرعي، أو مبرر المقيم..."
        filterSections={filterSections}
        sortOptions={sortOptions}
        sortKey={sortKey}
        sortDirection={sortDirection}
        onSortChange={(key, dir) => {
          setSortKey(key as DeltaSortKey);
          setSortDirection(dir);
        }}
        activeChips={activeChips}
        onResetAll={() => {
          setSearchQuery('');
          setSelectedTrends([]);
        }}
        totalResultsCount={filteredTotalCount}
        extraActions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => toggleAllStandards(true)}
              style={{
                padding: '6px 11px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                backgroundColor: '#FFFFFF',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              توسيع المعايير
            </button>
            <button
              type="button"
              onClick={() => toggleAllStandards(false)}
              style={{
                padding: '6px 11px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                backgroundColor: '#F8FAFC',
                color: '#475569',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              طي الكل
            </button>
          </div>
        }
      />

      {/* جدول المعايير والمجالات والمؤشرات */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 2px 4px rgba(0, 0, 0, 0.03)',
          overflow: 'hidden',
          width: '100%',
        }}
      >
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid #E2E8F0',
            backgroundColor: '#F8FAFC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={18} color="var(--brand-primary)" />
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
              المصفوفة الهرمية للمعايير الوطنية (7 رئيسية ← 14 فرعية ← 109 مؤشرات)
            </h3>
          </div>
          <span style={{ fontSize: '12px', color: '#64748B' }}>
            انقر على أي معيار لعرض المجالات الفرعية ومؤشراته، ثم على أي مؤشر لاستعراض الواصفات والشواهد
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
            <thead>
              <tr
                style={{
                  backgroundColor: '#F8FAFC',
                  borderBottom: '2px solid #E2E8F0',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#475569',
                }}
              >
                <th
                  onClick={() => handleSort('name')}
                  style={{ padding: '12px 18px', cursor: 'pointer', userSelect: 'none', width: '44%' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>المعيار الوطني الرئيسي / المؤشرات</span>
                    {renderSortIndicator('name')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('previousScore')}
                  style={{ padding: '12px 14px', cursor: 'pointer', userSelect: 'none', width: '19%' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>السابقة ({comparedCycleYear})</span>
                    {renderSortIndicator('previousScore')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('currentScore')}
                  style={{ padding: '12px 14px', cursor: 'pointer', userSelect: 'none', width: '19%' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>الحالية ({baseCycleYear})</span>
                    {renderSortIndicator('currentScore')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('delta')}
                  style={{ padding: '12px 16px', cursor: 'pointer', userSelect: 'none', width: '18%', textAlign: 'center' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <span>الفارق والاتجاه (Delta)</span>
                    {renderSortIndicator('delta')}
                  </div>
                </th>
              </tr>
            </thead>

            <tbody>
              {sortedDeltas.map((std, index) => {
                const isExpanded = Boolean(expandedStandards[std.standardId]);
                const stdIndicators = filteredIndicatorsMap[std.standardId] ?? [];
                const subStandards = std.subStandards ?? [];
                const prevPct = std.previousPercentage ?? Number(((std.previousScore / 3.0) * 100).toFixed(1));
                const currPct = std.currentPercentage ?? Number(((std.currentScore / 3.0) * 100).toFixed(1));

                return (
                  <React.Fragment key={std.standardId}>
                    <tr
                      onClick={() => toggleStandard(std.standardId)}
                      style={{
                        backgroundColor: isExpanded ? 'var(--brand-soft)' : index % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                        borderBottom: '1px solid #E2E8F0',
                        cursor: 'pointer',
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                          <span
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '7px',
                              backgroundColor: isExpanded ? 'var(--brand-primary)' : '#F1F5F9',
                              color: isExpanded ? '#FFFFFF' : '#475569',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              marginTop: '2px',
                            }}
                          >
                            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </span>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              {std.code && (
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    color: '#334155',
                                    backgroundColor: '#E2E8F0',
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    fontFamily: 'monospace',
                                  }}
                                >
                                  {std.code}
                                </span>
                              )}
                              <span style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>{std.name}</span>
                              {std.weight !== undefined && (
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    color: '#475569',
                                    backgroundColor: '#F1F5F9',
                                    padding: '2px 8px',
                                    borderRadius: '999px',
                                  }}
                                >
                                  وزن {std.weight}%
                                  {typeof std.weightDelta === 'number' && Math.abs(std.weightDelta) > 0.001
                                    ? ` (${std.weightDelta > 0 ? '+' : ''}${std.weightDelta}%)`
                                    : ''}
                                </span>
                              )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '11px', color: '#64748B' }}>
                              <span>{stdIndicators.length} مؤشر معروض</span>
                              {typeof std.improvedCount === 'number' && (
                                <>
                                  <span style={{ color: '#15803D', fontWeight: 700 }}>▲ {std.improvedCount} تحسن</span>
                                  <span style={{ color: '#B91C1C', fontWeight: 700 }}>▼ {std.regressedCount ?? 0} تراجع</span>
                                  <span style={{ color: '#475569' }}>= {std.maintainedCount ?? 0} ثبات</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '14px 14px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>
                            {std.previousScore.toFixed(2)} / 3.0{' '}
                            <span style={{ fontSize: '11px', color: '#94A3B8', fontWeight: 600 }}>({prevPct}%)</span>
                          </div>
                          <div style={{ width: '100%', maxWidth: '140px', height: '6px', backgroundColor: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, prevPct)}%`, height: '100%', backgroundColor: '#94A3B8' }} />
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '14px 14px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                            {std.currentScore.toFixed(2)} / 3.0{' '}
                            <span style={{ fontSize: '11px', color: 'var(--brand-primary)', fontWeight: 700 }}>({currPct}%)</span>
                          </div>
                          <div style={{ width: '100%', maxWidth: '140px', height: '6px', backgroundColor: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, currPct)}%`, height: '100%', backgroundColor: 'var(--brand-primary)' }} />
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                        {getTrendBadge(std.trend, std.delta)}
                      </td>
                    </tr>

                    {isExpanded && (
                      <>
                        {/* صف المجالات الفرعية (Sub-Standards) */}
                        {subStandards.length > 0 && (
                          <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                            <td colSpan={4} style={{ padding: '12px 24px 12px 40px' }}>
                              <div
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  color: '#475569',
                                  marginBottom: '8px',
                                }}
                              >
                                المجالات الفرعية التابعة لهذا المعيار ({subStandards.length}):
                              </div>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                                  gap: '10px',
                                }}
                              >
                                {subStandards.map((sub) => (
                                  <div
                                    key={sub.subStandardId}
                                    style={{
                                      backgroundColor: '#FFFFFF',
                                      border: '1px solid #CBD5E1',
                                      borderRadius: '8px',
                                      padding: '10px 12px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '10px',
                                    }}
                                  >
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A' }}>
                                        {sub.code ? `${sub.code} — ` : ''}
                                        {sub.name}
                                      </div>
                                      <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                                        {sub.indicatorsCount ?? 0} مؤشرات | السابقة: {sub.previousScore.toFixed(2)} ← الحالية: {sub.currentScore.toFixed(2)} ({sub.currentPercentage ?? 0}%)
                                      </div>
                                    </div>
                                    {getTrendBadge(sub.trend, sub.delta)}
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}

                        {stdIndicators.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              style={{
                                padding: '14px 48px',
                                backgroundColor: '#FAFBFD',
                                color: '#94A3B8',
                                fontSize: '13px',
                                borderBottom: '1px solid #E2E8F0',
                              }}
                            >
                              لا توجد مؤشرات مطابقة لمعايير البحث والتصفية الحالية ضمن هذا المعيار.
                            </td>
                          </tr>
                        ) : (
                          stdIndicators.map((ind, indIdx) => {
                            const isIndExpanded = Boolean(expandedIndicators[ind.indicatorId]);
                            return (
                              <React.Fragment key={ind.indicatorId}>
                                <tr
                                  onClick={() => toggleIndicator(ind.indicatorId)}
                                  style={{
                                    backgroundColor: isIndExpanded ? '#EFF6FF' : indIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                                    borderBottom: '1px solid #F1F5F9',
                                    fontSize: '12px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <td style={{ padding: '10px 18px 10px 36px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                      <span
                                        style={{
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          color: '#475569',
                                          backgroundColor: '#F1F5F9',
                                          padding: '1px 6px',
                                          borderRadius: '4px',
                                          fontFamily: 'monospace',
                                          flexShrink: 0,
                                        }}
                                      >
                                        {ind.code}
                                      </span>
                                      <span style={{ color: '#1E293B', fontWeight: 600 }}>{ind.name}</span>

                                      {typeof ind.currentEvidenceCount === 'number' && (
                                        <span
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '3px',
                                            fontSize: '10px',
                                            color: '#475569',
                                            backgroundColor: '#F1F5F9',
                                            padding: '1px 6px',
                                            borderRadius: '4px',
                                          }}
                                        >
                                          <Paperclip size={10} />
                                          <span>
                                            شواهد: {ind.previousEvidenceCount ?? 0} ← {ind.currentEvidenceCount}
                                          </span>
                                        </span>
                                      )}

                                      {ind.hasImprovementAction && (
                                        <span
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '3px',
                                            fontSize: '10px',
                                            fontWeight: 700,
                                            color: '#065F46',
                                            backgroundColor: '#D1FAE5',
                                            padding: '1px 6px',
                                            borderRadius: '4px',
                                          }}
                                        >
                                          <CheckCircle2 size={10} />
                                          <span>خطة تحسين</span>
                                        </span>
                                      )}

                                      <span
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '3px',
                                          fontSize: '10px',
                                          fontWeight: 700,
                                          color: 'var(--brand-primary)',
                                          marginRight: 'auto',
                                        }}
                                      >
                                        <Eye size={11} />
                                        <span>{isIndExpanded ? 'إخفاء التفاصيل' : 'الواصفات والشواهد'}</span>
                                      </span>
                                    </div>
                                  </td>

                                  <td style={{ padding: '10px 14px', color: '#64748B' }}>
                                    <span style={{ fontWeight: 700 }}>{ind.previousScore}</span> / 3
                                  </td>

                                  <td style={{ padding: '10px 14px', color: '#0F172A', fontWeight: 700 }}>
                                    <span>{ind.currentScore}</span> / 3
                                  </td>

                                  <td style={{ padding: '10px 16px', textAlign: 'center' }}>
                                    {getIndicatorTrendPill(ind.trend, ind.delta)}
                                  </td>
                                </tr>

                                {isIndExpanded && (
                                  <tr style={{ backgroundColor: '#FAFBFD', borderBottom: '1px solid #CBD5E1' }}>
                                    <td colSpan={4} style={{ padding: '12px 24px 16px 36px' }}>
                                      <IndicatorComparisonCard
                                        indicator={ind}
                                        baseCycleLabel={baseCycleYear}
                                        comparedCycleLabel={comparedCycleYear}
                                        compact={true}
                                        onOpenImprovementPlan={onOpenImprovementPlan}
                                        onOpenRubric={onOpenRubric}
                                      />
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })
                        )}
                      </>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>

            <tfoot>
              <tr
                style={{
                  backgroundColor: 'var(--brand-soft)',
                  borderTop: '2px solid var(--brand-border)',
                  fontWeight: 800,
                  color: '#1E3A8A',
                }}
              >
                <td style={{ padding: '16px 18px', fontSize: '14px' }}>المتوسط التراكمي العام للمدرسة</td>
                <td style={{ padding: '16px 14px', fontSize: '14px', color: '#475569' }}>
                  {displayPrevTotal.toFixed(2)} / 3.0 ({((displayPrevTotal / 3.0) * 100).toFixed(1)}%)
                </td>
                <td style={{ padding: '16px 14px', fontSize: '15px', color: 'var(--brand-text)' }}>
                  {currentTotal.toFixed(2)} / 3.0 ({((currentTotal / 3.0) * 100).toFixed(1)}%)
                </td>
                <td style={{ padding: '16px 16px', textAlign: 'center' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      backgroundColor: isSameCycle
                        ? '#64748B'
                        : displayNetDelta >= 0
                          ? 'var(--brand-primary)'
                          : '#EF4444',
                      color: '#FFFFFF',
                      fontSize: '12px',
                      fontWeight: 800,
                    }}
                  >
                    {isSameCycle ? <Minus size={14} /> : displayNetDelta >= 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                    <span>
                      {isSameCycle
                        ? '0.00 أداء متطابق'
                        : displayNetDelta >= 0
                          ? `+${displayNetDelta.toFixed(2)} نمو إيجابي`
                          : `${displayNetDelta.toFixed(2)} تراجع صافي`}
                    </span>
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
