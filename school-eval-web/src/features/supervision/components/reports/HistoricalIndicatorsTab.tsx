/**
 * Component: HistoricalIndicatorsTab
 * تبويب مقارنة المؤشرات التفصيلية (109 مؤشرات) مع التصفية المتعددة والبطاقات التفاعلية.
 */

import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Minus,
  Sparkles,
  Paperclip,
  CheckCircle2,
} from 'lucide-react';
import {
  UnifiedFilterSortBar,
  type FilterSectionConfig,
  type SortOptionConfig,
  type ActiveChipItem,
} from '../../../../components/ui/UnifiedFilterSortBar';
import { IndicatorComparisonCard } from './IndicatorComparisonCard';
import type { HistoricalIndicatorDelta, HistoricalStandardDelta } from '../../api/supervisionTypes';

interface HistoricalIndicatorsTabProps {
  standardsDeltas: HistoricalStandardDelta[];
  indicators: HistoricalIndicatorDelta[];
  baseCycleLabel: string;
  comparedCycleLabel: string;
  onOpenImprovementPlan?: () => void;
  onOpenRubric?: () => void;
}

type IndicatorSortKey = 'default' | 'delta_desc' | 'delta_asc' | 'score_asc' | 'score_desc' | 'evidence_desc';

export const HistoricalIndicatorsTab: React.FC<HistoricalIndicatorsTabProps> = ({
  standardsDeltas,
  indicators,
  baseCycleLabel,
  comparedCycleLabel,
  onOpenImprovementPlan,
  onOpenRubric,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStandardIds, setSelectedStandardIds] = useState<string[]>([]);
  const [selectedTrends, setSelectedTrends] = useState<string[]>([]);
  const [selectedCoverage, setSelectedCoverage] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<string>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});
  const [visibleLimit, setVisibleLimit] = useState<number>(30);

  const filteredIndicators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = indicators.filter((ind) => {
      if (selectedStandardIds.length > 0 && !selectedStandardIds.includes(String(ind.standardId))) {
        return false;
      }
      if (selectedTrends.length > 0 && !selectedTrends.includes(ind.trend)) {
        return false;
      }
      if (selectedCoverage.length > 0) {
        const isCovered = Boolean(ind.hasImprovementAction);
        const isUncoveredWeak = !isCovered && ind.currentScore <= 1;
        const hasEvidence = (ind.currentEvidenceCount ?? 0) > 0;
        const isTextChanged = Boolean(ind.isIndicatorTextChanged);

        const matchesAny = selectedCoverage.some((c) => {
          if (c === 'covered') return isCovered;
          if (c === 'uncovered_weak') return isUncoveredWeak;
          if (c === 'has_evidence') return hasEvidence;
          if (c === 'no_evidence') return !hasEvidence;
          if (c === 'text_changed') return isTextChanged;
          return false;
        });
        if (!matchesAny) return false;
      }
      if (q) {
        const hit =
          ind.code.toLowerCase().includes(q) ||
          ind.name.toLowerCase().includes(q) ||
          (ind.standardName ?? '').toLowerCase().includes(q) ||
          (ind.subStandardName ?? '').toLowerCase().includes(q) ||
          (ind.currentDescriptor ?? '').toLowerCase().includes(q) ||
          (ind.previousDescriptor ?? '').toLowerCase().includes(q) ||
          (ind.currentJustification ?? '').toLowerCase().includes(q) ||
          (ind.previousJustification ?? '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    const sorted = [...list];
    const mode = sortKey as IndicatorSortKey;
    if (mode !== 'default') {
      sorted.sort((a, b) => {
        let diff = 0;
        if (mode === 'delta_desc') diff = b.delta - a.delta;
        else if (mode === 'delta_asc') diff = a.delta - b.delta;
        else if (mode === 'score_asc') diff = a.currentScore - b.currentScore;
        else if (mode === 'score_desc') diff = b.currentScore - a.currentScore;
        else if (mode === 'evidence_desc') {
          diff = (b.currentEvidenceCount ?? 0) - (a.currentEvidenceCount ?? 0);
        }
        return sortDir === 'asc' && (mode === 'score_asc' || mode === 'delta_asc')
          ? diff
          : sortDir === 'desc' && (mode === 'score_desc' || mode === 'delta_desc' || mode === 'evidence_desc')
            ? diff
            : -diff;
      });
    }
    return sorted;
  }, [indicators, searchQuery, selectedStandardIds, selectedTrends, selectedCoverage, sortKey, sortDir]);

  const filterSections: FilterSectionConfig[] = [
    {
      id: 'standard',
      label: 'المعيار الوطني الرئيسي',
      mode: 'multi',
      searchable: true,
      options: standardsDeltas.map((s) => ({
        value: String(s.standardId),
        label: s.name,
        count: s.indicatorsCount,
      })),
      selectedValues: selectedStandardIds,
      onChange: setSelectedStandardIds,
    },
    {
      id: 'trend',
      label: 'مسار تغيّر الدرجة',
      mode: 'multi',
      options: [
        { value: 'improved', label: 'تحسن ↑', count: indicators.filter((i) => i.trend === 'improved').length },
        { value: 'regressed', label: 'تراجع ↓', count: indicators.filter((i) => i.trend === 'regressed').length },
        { value: 'maintained', label: 'ثبات =', count: indicators.filter((i) => i.trend === 'maintained').length },
        { value: 'new', label: 'مستحدث 🆕', count: indicators.filter((i) => i.trend === 'new').length },
      ],
      selectedValues: selectedTrends,
      onChange: setSelectedTrends,
    },
    {
      id: 'coverage',
      label: 'الشواهد وخطط التحسين',
      mode: 'multi',
      options: [
        { value: 'covered', label: 'مغطى بخطة تحسين' },
        { value: 'uncovered_weak', label: 'ضعيف دون إجراء تحسين (0-1)' },
        { value: 'has_evidence', label: 'يمتلك شواهد مرفقة' },
        { value: 'no_evidence', label: 'بلا شواهد مرفقة' },
        { value: 'text_changed', label: 'مؤشرات تغيّر نصها بين الإصدارات' },
      ],
      selectedValues: selectedCoverage,
      onChange: setSelectedCoverage,
    },
  ];

  const sortOptions: SortOptionConfig[] = [
    { key: 'default', label: 'الترتيب المعياري التسلسلي', defaultDirection: 'asc' },
    { key: 'delta_desc', label: 'الأعلى تحسناً (+Delta)', defaultDirection: 'desc' },
    { key: 'delta_asc', label: 'الأشد تراجعاً (-Delta)', defaultDirection: 'asc' },
    { key: 'score_asc', label: 'الأدنى درجة حالياً (0←3)', defaultDirection: 'asc' },
    { key: 'score_desc', label: 'الأعلى درجة حالياً (3←0)', defaultDirection: 'desc' },
    { key: 'evidence_desc', label: 'الأكثر شواهد حالياً', defaultDirection: 'desc' },
  ];

  const activeChips: ActiveChipItem[] = [
    ...selectedStandardIds.map((id) => ({
      id: `std-${id}`,
      label: `معيار: ${standardsDeltas.find((s) => String(s.standardId) === id)?.name ?? id}`,
      onRemove: () => setSelectedStandardIds((p) => p.filter((x) => x !== id)),
    })),
    ...selectedTrends.map((t) => ({
      id: `tr-${t}`,
      label:
        t === 'improved' ? 'تحسن' : t === 'regressed' ? 'تراجع' : t === 'maintained' ? 'ثبات' : 'مستحدث',
      onRemove: () => setSelectedTrends((p) => p.filter((x) => x !== t)),
    })),
    ...selectedCoverage.map((c) => ({
      id: `cov-${c}`,
      label:
        c === 'covered'
          ? 'مغطى بخطة'
          : c === 'uncovered_weak'
            ? 'فجوة بلا خطة'
            : c === 'has_evidence'
              ? 'بشواهد'
              : c === 'no_evidence'
                ? 'بلا شواهد'
                : 'صياغة معدلة',
      onRemove: () => setSelectedCoverage((p) => p.filter((x) => x !== c)),
    })),
  ];

  const visibleItems = filteredIndicators.slice(0, visibleLimit);

  const toggleAllVisible = (expand: boolean) => {
    const next: Record<number, boolean> = { ...expandedCards };
    visibleItems.forEach((ind) => {
      next[ind.indicatorId] = expand;
    });
    setExpandedCards(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <UnifiedFilterSortBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="ابحث برمز المؤشر، عنوانه، نص الواصف المعياري، أو مبرر المقيم..."
        filterSections={filterSections}
        sortOptions={sortOptions}
        sortKey={sortKey}
        sortDirection={sortDir}
        onSortChange={(k, d) => {
          setSortKey(k);
          setSortDir(d);
        }}
        activeChips={activeChips}
        onResetAll={() => {
          setSearchQuery('');
          setSelectedStandardIds([]);
          setSelectedTrends([]);
          setSelectedCoverage([]);
        }}
        totalResultsCount={filteredIndicators.length}
        extraActions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => toggleAllVisible(true)}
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
              توسيع البطاقات
            </button>
            <button
              type="button"
              onClick={() => toggleAllVisible(false)}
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

      {visibleItems.length === 0 ? (
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            padding: '40px 24px',
            textAlign: 'center',
            color: '#64748B',
            fontSize: '14px',
          }}
        >
          لا توجد مؤشرات تطابق معايير البحث والفلترة المحددة حالياً.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {visibleItems.map((ind) => {
            const isOpen = Boolean(expandedCards[ind.indicatorId]);
            return (
              <div
                key={ind.indicatorId}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '10px',
                  border: isOpen ? '1px solid var(--brand-border)' : '1px solid #E2E8F0',
                  overflow: 'hidden',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                }}
              >
                <div
                  onClick={() => setExpandedCards((p) => ({ ...p, [ind.indicatorId]: !p[ind.indicatorId] }))}
                  style={{
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    cursor: 'pointer',
                    backgroundColor: isOpen ? 'var(--brand-soft)' : '#FFFFFF',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 320px', minWidth: 0 }}>
                    <span
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: '7px',
                        backgroundColor: isOpen ? 'var(--brand-primary)' : '#F1F5F9',
                        color: isOpen ? '#FFFFFF' : '#475569',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </span>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        fontFamily: 'monospace',
                        backgroundColor: '#F1F5F9',
                        color: '#334155',
                        padding: '2px 7px',
                        borderRadius: '5px',
                        flexShrink: 0,
                      }}
                    >
                      {ind.code}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>{ind.name}</div>
                      <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                        {ind.standardName} {ind.subStandardName ? `• ${ind.subStandardName}` : ''}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        color: '#475569',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        padding: '3px 8px',
                        borderRadius: '6px',
                      }}
                    >
                      <Paperclip size={11} />
                      <span>
                        {ind.previousEvidenceCount ?? 0} ← {ind.currentEvidenceCount ?? 0}
                      </span>
                    </span>

                    {ind.hasImprovementAction && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          fontWeight: 700,
                          color: '#065F46',
                          backgroundColor: '#D1FAE5',
                          padding: '3px 8px',
                          borderRadius: '6px',
                        }}
                      >
                        <CheckCircle2 size={11} />
                        <span>خطة</span>
                      </span>
                    )}

                    <div
                      style={{
                        fontSize: '12.5px',
                        fontWeight: 800,
                        color: '#0F172A',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        padding: '4px 10px',
                        borderRadius: '8px',
                      }}
                    >
                      <span style={{ color: '#64748B' }}>{ind.previousScore}/3</span>
                      <span style={{ margin: '0 6px', color: '#94A3B8' }}>←</span>
                      <span style={{ color: 'var(--brand-primary)' }}>{ind.currentScore}/3</span>
                    </div>

                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 9px',
                        borderRadius: '999px',
                        fontSize: '11px',
                        fontWeight: 800,
                        backgroundColor:
                          ind.trend === 'improved'
                            ? '#DCFCE7'
                            : ind.trend === 'regressed'
                              ? '#FEE2E2'
                              : ind.trend === 'new'
                                ? '#DBEAFE'
                                : '#F1F5F9',
                        color:
                          ind.trend === 'improved'
                            ? '#15803D'
                            : ind.trend === 'regressed'
                              ? '#B91C1C'
                              : ind.trend === 'new'
                                ? '#1D4ED8'
                                : '#475569',
                      }}
                    >
                      {ind.trend === 'improved' && <ArrowUp size={11} />}
                      {ind.trend === 'regressed' && <ArrowDown size={11} />}
                      {ind.trend === 'new' && <Sparkles size={11} />}
                      {ind.trend === 'maintained' && <Minus size={11} />}
                      <span>
                        {ind.trend === 'improved'
                          ? `+${ind.delta}`
                          : ind.trend === 'regressed'
                            ? `${ind.delta}`
                            : ind.trend === 'new'
                              ? 'مستحدث'
                              : '0'}
                      </span>
                    </span>
                  </div>
                </div>

                {isOpen && (
                  <div style={{ padding: '14px 16px', borderTop: '1px solid #E2E8F0', backgroundColor: '#FAFBFD' }}>
                    <IndicatorComparisonCard
                      indicator={ind}
                      baseCycleLabel={baseCycleLabel}
                      comparedCycleLabel={comparedCycleLabel}
                      onOpenImprovementPlan={onOpenImprovementPlan}
                      onOpenRubric={onOpenRubric}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {filteredIndicators.length > visibleLimit && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '6px' }}>
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + 40)}
            style={{
              padding: '9px 18px',
              borderRadius: '8px',
              border: '1px solid var(--brand-border)',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-primary)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            عرض المزيد ({filteredIndicators.length - visibleLimit} مؤشراً إضافياً)
          </button>
          <button
            type="button"
            onClick={() => setVisibleLimit(filteredIndicators.length)}
            style={{
              padding: '9px 18px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              backgroundColor: '#FFFFFF',
              color: '#334155',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            عرض الكل ({filteredIndicators.length})
          </button>
        </div>
      )}
    </div>
  );
};
