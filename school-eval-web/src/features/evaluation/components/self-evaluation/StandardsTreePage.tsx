import React, { useState, useMemo } from 'react';
import { useSelfEvaluation } from '../../hooks/useSelfEvaluation';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';
import type { EvaluatorScreen } from '../../api/evaluationTypes';
import {
  ChevronDown,
  ChevronLeft,
  Folder,
  FolderOpen,
  SlidersHorizontal,
  Search,
  ArrowLeft,
  FileSpreadsheet,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
  FileText,
  Calendar,
  Hash,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { DetailedReportExportModal } from '../reports/DetailedReportExportModal';
import { SafeResetConfirmModal } from './SafeResetConfirmModal';
import { useAuth } from '../../../auth/AuthContext';
import { getScoreLevelColor } from '../../../../styles/designTokens';
import { useCompletionRequest } from '../../hooks/useCompletionRequest';
import { EmptyStateCard } from '../../../../components/ui/EmptyStateCard';

interface StandardsTreePageProps {
  onSelectIndicator: (indicatorId: number) => void;
  onNavigate: (screen: EvaluatorScreen, param?: number) => void;
  isLocked?: boolean;
  isPrincipal?: boolean;
  onResetSuccess?: () => void;
}

const highlightMatch = (text?: string | null, query?: string) => {
  if (!text) return null;
  if (!query || !query.trim()) return text;
  const q = query.trim();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark
            key={i}
            style={{
              backgroundColor: '#FDE68A',
              color: '#78350F',
              borderRadius: '4px',
              padding: '0 3px',
              fontWeight: 800,
            }}
          >
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
};

export const StandardsTreePage: React.FC<StandardsTreePageProps> = ({
  onSelectIndicator,
  onNavigate,
  isLocked = false,
  isPrincipal = false,
  onResetSuccess,
}) => {
  const { user } = useAuth();
  const { treeData, isLoadingTree, resetStandardAssessment, reloadTree } = useSelfEvaluation(undefined, isLocked);
  const { isNeedsCompletionMode } = useCompletionRequest();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedScoreFilters, setSelectedScoreFilters] = useState<string[]>([]);
  const [selectedEvidenceFilters, setSelectedEvidenceFilters] = useState<string[]>([]);
  const [expandedStandards, setExpandedStandards] = useState<Record<number, boolean>>({ 1: true });
  const [expandedSubStandards, setExpandedSubStandards] = useState<Record<number, boolean>>({});
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [standardToReset, setStandardToReset] = useState<{
    standardId: number;
    title: string;
    affectedCount: number;
    hasLinkedEvidences: boolean;
  } | null>(null);

  const toggleStandard = (id: number) => {
    setExpandedStandards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSubStandard = (subId: number) => {
    setExpandedSubStandards((prev) => ({ ...prev, [subId]: !prev[subId] }));
  };

  const standards = treeData?.standards || [];

  const expandAll = () => {
    const allStds: Record<number, boolean> = {};
    const allSubs: Record<number, boolean> = {};
    standards.forEach((std) => {
      allStds[std.standardId] = true;
      std.subStandards.forEach((sub) => {
        allSubs[sub.subStandardId] = true;
      });
    });
    setExpandedStandards(allStds);
    setExpandedSubStandards(allSubs);
  };

  const collapseAll = () => {
    setExpandedStandards({});
    setExpandedSubStandards({});
  };

  const isSearching = searchTerm.trim().length > 0;
  const hasTreeFilters = isSearching || selectedScoreFilters.length > 0 || selectedEvidenceFilters.length > 0;
  const normalizedQuery = searchTerm.trim().toLowerCase();

  const filteredStandards = useMemo(() => {
    if (!hasTreeFilters) return standards;
    return standards
      .map((std) => {
        const stdMatches =
          !isSearching ||
          std.title.toLowerCase().includes(normalizedQuery) ||
          std.code.toLowerCase().includes(normalizedQuery);
        const filteredSubs = std.subStandards
          .map((sub) => {
            const subMatches =
              !isSearching ||
              stdMatches ||
              sub.title.toLowerCase().includes(normalizedQuery) ||
              sub.code.toLowerCase().includes(normalizedQuery);
            const filteredInds = sub.indicators.filter((ind) => {
              const textOk =
                !isSearching ||
                subMatches ||
                ind.title.toLowerCase().includes(normalizedQuery) ||
                ind.code.toLowerCase().includes(normalizedQuery);
              if (!textOk) return false;

              if (selectedScoreFilters.length > 0) {
                const isScored = ind.score !== null && ind.score !== undefined;
                const scoreKey = isScored ? String(ind.score) : 'unscored';
                if (!selectedScoreFilters.includes(scoreKey)) return false;
              }

              if (selectedEvidenceFilters.length > 0) {
                const evCount = ind.evidenceCount ?? 0;
                const mandatoryCount = ind.mandatoryRequirementsCount ?? 0;
                const coveredCount = ind.coveredRequirementsCount ?? evCount;
                const isEvSufficient = mandatoryCount > 0 ? coveredCount >= mandatoryCount : evCount > 0;
                const evKey = isEvSufficient ? 'sufficient' : 'missing';
                if (!selectedEvidenceFilters.includes(evKey)) return false;
              }

              return true;
            });
            return { ...sub, indicators: filteredInds };
          })
          .filter((sub) => sub.indicators.length > 0);
        return { ...std, subStandards: filteredSubs };
      })
      .filter((std) => std.subStandards.length > 0);
  }, [standards, hasTreeFilters, isSearching, normalizedQuery, selectedScoreFilters, selectedEvidenceFilters]);

  const totalIndicatorsAll = standards.reduce(
    (sum, s) => sum + s.subStandards.reduce((ss, sub) => ss + sub.indicators.length, 0),
    0
  );
  const scoredIndicatorsAll = standards.reduce(
    (sum, s) => sum + (s.stats?.scoredIndicators ?? 0),
    0
  );

  if (isLoadingTree && !treeData) {
    return (
      <div style={{ padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ height: '76px', borderRadius: '14px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} style={{ height: '100px', borderRadius: '14px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div style={{ padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Clean Single-Row Toolbar Header */}
      <div
        style={{
          backgroundColor: 'var(--surface-card)',
          borderRadius: 'var(--radius-card)',
          padding: '18px 22px',
          border: '1px solid var(--surface-border)',
          boxShadow: 'var(--shadow-card)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <h2 style={{ fontSize: '17px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
            دليل المعايير الوطنية والمؤشرات
          </h2>
          <p style={{ fontSize: '12.5px', color: '#64748B', margin: '3px 0 0 0' }}>
            {standards.length} معايير رئيسية • {scoredIndicatorsAll} / {totalIndicatorsAll} مؤشرات مرصودة
          </p>
        </div>

        {/* Search + Expand/Collapse + Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: '250px' }}>
            <Search size={15} color="#94A3B8" style={{ position: 'absolute', right: '11px', top: '10px', pointerEvents: 'none' }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث في المعايير أو المؤشرات..."
              style={{
                width: '100%',
                padding: '8px 34px 8px 30px',
                borderRadius: 'var(--radius-control)',
                border: '1px solid #CBD5E1',
                fontSize: '12.5px',
                backgroundColor: '#F8FAFC',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
            {isSearching && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                title="مسح البحث"
                style={{
                  position: 'absolute',
                  left: '8px',
                  top: '8px',
                  border: 'none',
                  background: 'none',
                  color: '#94A3B8',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'flex',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={expandAll}
            title="توسيع جميع المعايير"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '8px 12px',
              borderRadius: 'var(--radius-control)',
              backgroundColor: '#FFFFFF',
              color: '#475569',
              fontSize: '12px',
              fontWeight: 600,
              border: '1px solid #CBD5E1',
              cursor: 'pointer',
            }}
          >
            <Maximize2 size={14} />
            <span>توسيع الكل</span>
          </button>

          <button
            type="button"
            onClick={collapseAll}
            title="طي جميع المعايير"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '8px 12px',
              borderRadius: 'var(--radius-control)',
              backgroundColor: '#FFFFFF',
              color: '#475569',
              fontSize: '12px',
              fontWeight: 600,
              border: '1px solid #CBD5E1',
              cursor: 'pointer',
            }}
          >
            <Minimize2 size={14} />
            <span>طي الكل</span>
          </button>

          <button
            type="button"
            onClick={() => reloadTree()}
            title="تحديث شجرة المعايير ونسب الإنجاز"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '36px',
              height: '36px',
              borderRadius: 'var(--radius-control)',
              backgroundColor: '#FFFFFF',
              color: '#475569',
              border: '1px solid #CBD5E1',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={15} />
          </button>

          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              borderRadius: 'var(--radius-control)',
              backgroundColor: 'var(--brand-primary)',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: 700,
              border: 'none',
              cursor: 'pointer',
              boxShadow: 'var(--brand-glow)',
            }}
            title="معاينة وتصدير استمارة التقرير المفصلة أو مصفوفة المعايير (PDF / Excel)"
          >
            <FileSpreadsheet size={15} />
            <span>تصدير (PDF / Excel)</span>
          </button>
        </div>
      </div>

      {/* Unified Quick Filter Bar for Indicators (0-3, Unscored, Missing Evidences) */}
      <UnifiedFilterSortBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="بحث برمز أو اسم المعيار أو المؤشر..."
        filterSections={[
          {
            id: 'score',
            label: 'تقدير المؤشر',
            mode: 'multi',
            selectedValues: selectedScoreFilters,
            onChange: setSelectedScoreFilters,
            options: [
              { value: 'unscored', label: 'غير مرصود' },
              { value: '0', label: 'درجة 0 (ضعيف جداً)' },
              { value: '1', label: 'درجة 1 (يحتاج تحسين)' },
              { value: '2', label: 'درجة 2 (جيد)' },
              { value: '3', label: 'درجة 3 (متميز)' },
            ],
          },
          {
            id: 'evidence',
            label: 'حالة الشواهد',
            mode: 'multi',
            selectedValues: selectedEvidenceFilters,
            onChange: setSelectedEvidenceFilters,
            options: [
              { value: 'missing', label: 'ناقص شواهد' },
              { value: 'sufficient', label: 'شواهد مكتملة' },
            ],
          },
        ]}
        totalResultsCount={filteredStandards.reduce(
          (sum, s) => sum + s.subStandards.reduce((ss, sub) => ss + sub.indicators.length, 0),
          0
        )}
        onResetAll={() => {
          setSearchTerm('');
          setSelectedScoreFilters([]);
          setSelectedEvidenceFilters([]);
        }}
      />

      {/* Hierarchical Collapsible Accordion Tree */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {filteredStandards.length === 0 ? (
          <EmptyStateCard
            icon={<Search size={22} />}
            title={`لا توجد معايير أو مؤشرات مطابقة لبحثك «${searchTerm}»`}
            description="يرجى التحقق من صياغة البحث أو مسح حقل البحث لاستعراض كافة المعايير."
            action={
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{
                  padding: '8px 16px',
                  borderRadius: 'var(--radius-control)',
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-text)',
                  border: '1px solid var(--brand-border)',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                مسح البحث
              </button>
            }
          />
        ) : (
          filteredStandards.map((std) => {
            const isExpanded = isSearching ? true : (expandedStandards[std.standardId] ?? false);
            const totalIndsCount = std.subStandards.reduce((acc, sub) => acc + sub.indicators.length, 0);
            const stats = std.stats || {
              totalIndicators: totalIndsCount,
              scoredIndicators: 0,
              unenteredIndicators: totalIndsCount,
              level3Count: 0,
              level2Count: 0,
              level1Count: 0,
              level0Count: 0,
              totalEvidences: 0,
            };
            const completionPct = totalIndsCount > 0 ? Math.round((stats.scoredIndicators / totalIndsCount) * 100) : 0;

            return (
              <div
                key={std.standardId}
                style={{
                  backgroundColor: 'var(--surface-card)',
                  borderRadius: 'var(--radius-card)',
                  border: isExpanded ? '1px solid var(--brand-border)' : '1px solid var(--surface-border)',
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-card)',
                  transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                }}
              >
                {/* Level 1: Standard Accordion Header */}
                <div
                  onClick={() => toggleStandard(std.standardId)}
                  style={{
                    padding: '15px 20px',
                    backgroundColor: isExpanded ? 'var(--brand-soft)' : '#FFFFFF',
                    borderBottom: isExpanded ? '1px solid var(--brand-border)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    transition: 'background-color 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 320px', minWidth: 0 }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        backgroundColor: isExpanded ? 'var(--brand-primary)' : '#F1F5F9',
                        color: isExpanded ? '#FFFFFF' : '#475569',
                        flexShrink: 0,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {isExpanded ? <ChevronDown size={16} /> : <ChevronLeft size={16} />}
                    </span>

                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 800,
                        padding: '4px 10px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--brand-primary)',
                        color: '#FFFFFF',
                        flexShrink: 0,
                      }}
                    >
                      {std.code}
                    </span>

                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ fontSize: '14.5px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                        {highlightMatch(std.title, searchTerm)}
                      </h3>
                      {std.description && (
                        <div
                          style={{
                            fontSize: '12px',
                            color: '#64748B',
                            marginTop: '2px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '620px',
                          }}
                        >
                          {std.description}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Concise Summary Pills + Progress */}
                  <div dir="rtl" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: '#334155',
                      }}
                    >
                      <span>{stats.scoredIndicators}/{totalIndsCount} مرصود</span>
                      <div style={{ width: '48px', height: '6px', borderRadius: '999px', backgroundColor: '#E2E8F0', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${completionPct}%`,
                            height: '100%',
                            backgroundColor: completionPct === 100 ? 'var(--sem-success-icon)' : 'var(--brand-primary)',
                            borderRadius: '999px',
                          }}
                        />
                      </div>
                    </div>

                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: 'var(--brand-text)',
                        backgroundColor: '#FFFFFF',
                        border: '1px solid var(--brand-border)',
                        padding: '4px 10px',
                        borderRadius: '999px',
                      }}
                    >
                      الوزن: {std.weight}%
                    </span>

                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: '#475569',
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        padding: '4px 10px',
                        borderRadius: '999px',
                      }}
                    >
                      {stats.totalEvidences} {stats.totalEvidences === 1 ? 'شاهد' : 'شواهد'}
                    </span>

                    {!isLocked && !isPrincipal && !isNeedsCompletionMode && (stats.scoredIndicators > 0 || stats.totalEvidences > 0) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setStandardToReset({
                            standardId: std.standardId,
                            title: `${std.code} - ${std.title}`,
                            affectedCount: totalIndsCount,
                            hasLinkedEvidences: stats.totalEvidences > 0,
                          });
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '4px 10px',
                          borderRadius: '999px',
                          backgroundColor: 'var(--sem-danger-bg)',
                          color: 'var(--sem-danger-text)',
                          border: '1px solid var(--sem-danger-border)',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        title="تصفير كافة تقديرات هذا المعيار وإعادته لقائمة الاستيفاء"
                      >
                        <RotateCcw size={12} />
                        <span>تصفير</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Level 2: Collapsible Sub-Standards inside Expanded Standard */}
                {isExpanded && (
                  <div
                    style={{
                      padding: '14px 20px 18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      backgroundColor: '#FAFBFD',
                    }}
                  >
                    <div
                      style={{
                        borderRight: '2px solid var(--brand-border)',
                        paddingRight: '14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      {std.subStandards.map((sub) => {
                        const isSubExpanded = isSearching
                          ? true
                          : (expandedSubStandards[sub.subStandardId] ?? false);
                        const subScored = sub.indicators.filter(
                          (i) => i.score !== null && i.score !== undefined
                        ).length;

                        return (
                          <div
                            key={sub.subStandardId}
                            style={{
                              backgroundColor: '#FFFFFF',
                              borderRadius: '12px',
                              border: '1px solid #E2E8F0',
                              overflow: 'hidden',
                            }}
                          >
                            {/* Sub-Standard Accordion Bar */}
                            <div
                              onClick={() => toggleSubStandard(sub.subStandardId)}
                              style={{
                                padding: '11px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '10px',
                                cursor: 'pointer',
                                backgroundColor: isSubExpanded ? '#F8FAFC' : '#FFFFFF',
                                borderBottom: isSubExpanded ? '1px solid #E2E8F0' : 'none',
                                userSelect: 'none',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                                {isSubExpanded ? (
                                  <FolderOpen size={16} color="var(--brand-primary)" style={{ flexShrink: 0 }} />
                                ) : (
                                  <Folder size={16} color="#64748B" style={{ flexShrink: 0 }} />
                                )}
                                <span style={{ fontSize: '13px', fontWeight: 800, color: '#1E293B' }}>
                                  {highlightMatch(`${sub.code}: ${sub.title}`, searchTerm)}
                                </span>
                                {sub.weight !== undefined && (
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      padding: '2px 8px',
                                      borderRadius: '999px',
                                      backgroundColor: 'var(--brand-soft)',
                                      color: 'var(--brand-text)',
                                      border: '1px solid var(--brand-border)',
                                    }}
                                  >
                                    {sub.weight}%
                                  </span>
                                )}
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    color: subScored === sub.indicators.length && sub.indicators.length > 0 ? 'var(--sem-success-text)' : '#64748B',
                                    backgroundColor: subScored === sub.indicators.length && sub.indicators.length > 0 ? 'var(--sem-success-bg)' : '#F1F5F9',
                                    padding: '2px 9px',
                                    borderRadius: '999px',
                                  }}
                                >
                                  {subScored} / {sub.indicators.length} مؤشرات
                                </span>
                                {isSubExpanded ? (
                                  <ChevronDown size={16} color="#64748B" />
                                ) : (
                                  <ChevronLeft size={16} color="#64748B" />
                                )}
                              </div>
                            </div>

                            {/* Level 3: Indicator Rows */}
                            {isSubExpanded && (
                              <div
                                style={{
                                  padding: '10px 14px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '8px',
                                  borderRight: '2px solid #E2E8F0',
                                  marginRight: '14px',
                                }}
                              >
                                {sub.indicators.map((ind) => {
                                  const isScored = ind.score !== null && ind.score !== undefined;
                                  const evCount = ind.evidenceCount ?? 0;
                                  const mandatoryCount = ind.mandatoryRequirementsCount ?? 0;
                                  const coveredCount = ind.coveredRequirementsCount ?? evCount;
                                  const isEvSufficient = mandatoryCount > 0 ? coveredCount >= mandatoryCount : evCount > 0;
                                  const scoreTheme = isScored ? getScoreLevelColor(ind.score) : null;

                                  return (
                                    <div
                                      key={ind.indicatorId}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        flexWrap: 'wrap',
                                        gap: '12px',
                                        padding: '11px 14px',
                                        borderRadius: '10px',
                                        border: '1px solid #E2E8F0',
                                        backgroundColor: '#FFFFFF',
                                        transition: 'background-color 0.15s ease, border-color 0.15s ease',
                                      }}
                                      onMouseEnter={(e) => {
                                        e.currentTarget.style.backgroundColor = '#F8FAFC';
                                        e.currentTarget.style.borderColor = 'var(--brand-border)';
                                      }}
                                      onMouseLeave={(e) => {
                                        e.currentTarget.style.backgroundColor = '#FFFFFF';
                                        e.currentTarget.style.borderColor = '#E2E8F0';
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: '1 1 320px', minWidth: 0 }}>
                                        <span
                                          style={{
                                            fontSize: '11px',
                                            fontWeight: 800,
                                            padding: '3px 8px',
                                            borderRadius: '6px',
                                            backgroundColor: 'var(--brand-soft)',
                                            color: 'var(--brand-text)',
                                            border: '1px solid var(--brand-border)',
                                            flexShrink: 0,
                                            marginTop: '1px',
                                          }}
                                        >
                                          {highlightMatch(ind.code, searchTerm)}
                                        </span>

                                        <div style={{ minWidth: 0 }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                                              {highlightMatch(ind.title, searchTerm)}
                                            </span>

                                            {scoreTheme ? (
                                              <span
                                                style={{
                                                  fontSize: '10.5px',
                                                  fontWeight: 800,
                                                  padding: '2px 8px',
                                                  borderRadius: '999px',
                                                  backgroundColor: scoreTheme.bg,
                                                  color: scoreTheme.primary,
                                                  border: `1px solid ${scoreTheme.border}`,
                                                }}
                                              >
                                                {scoreTheme.label}
                                              </span>
                                            ) : (
                                              <span
                                                style={{
                                                  fontSize: '10.5px',
                                                  fontWeight: 700,
                                                  padding: '2px 8px',
                                                  borderRadius: '999px',
                                                  backgroundColor: '#F1F5F9',
                                                  color: '#64748B',
                                                }}
                                              >
                                                غير مرصود
                                              </span>
                                            )}

                                            <span
                                              style={{
                                                fontSize: '10.5px',
                                                fontWeight: 700,
                                                padding: '2px 8px',
                                                borderRadius: '999px',
                                                backgroundColor: isEvSufficient ? 'var(--sem-success-bg)' : evCount > 0 ? 'var(--sem-warning-bg)' : '#F8FAFC',
                                                color: isEvSufficient ? 'var(--sem-success-text)' : evCount > 0 ? 'var(--sem-warning-text)' : '#64748B',
                                                border: `1px solid ${isEvSufficient ? 'var(--sem-success-border)' : evCount > 0 ? 'var(--sem-warning-border)' : '#E2E8F0'}`,
                                              }}
                                            >
                                              {evCount} {evCount === 1 ? 'شاهد' : 'شواهد'}
                                              {mandatoryCount > 0 ? ` (${coveredCount}/${mandatoryCount})` : ''}
                                            </span>
                                          </div>

                                          {ind.description && (
                                            <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '3px', lineHeight: 1.45 }}>
                                              {ind.description}
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          onSelectIndicator(ind.indicatorId);
                                          onNavigate('rubric-assessment', ind.indicatorId);
                                        }}
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '6px',
                                          padding: '7px 14px',
                                          borderRadius: 'var(--radius-control)',
                                          backgroundColor: isPrincipal || isLocked ? '#FFFFFF' : 'var(--brand-primary)',
                                          color: isPrincipal || isLocked ? 'var(--brand-text)' : '#FFFFFF',
                                          fontSize: '12px',
                                          fontWeight: 700,
                                          border: isPrincipal || isLocked ? '1px solid var(--brand-border)' : 'none',
                                          cursor: 'pointer',
                                          whiteSpace: 'nowrap',
                                          flexShrink: 0,
                                        }}
                                      >
                                        <SlidersHorizontal size={13} />
                                        <span>
                                          {isPrincipal || isLocked
                                            ? 'استعراض'
                                            : isScored
                                            ? 'تعديل التقييم'
                                            : 'رصد وتقييم'}
                                        </span>
                                        <ArrowLeft size={13} />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Compact Governance Metadata Footer Strip (replaces redundant top metadata card) */}
      {(treeData?.title || treeData?.approvalCode || treeData?.integrityHash) && (
        <div
          data-testid="governing-version-metadata-card"
          style={{
            backgroundColor: '#F8FAFC',
            borderRadius: '12px',
            padding: '10px 16px',
            border: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            fontSize: '11.5px',
            color: '#64748B',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {treeData?.title && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <ShieldCheck size={14} color="var(--brand-primary)" />
                <span>المرجعية: <strong style={{ color: '#334155' }}>{treeData.title}</strong></span>
              </span>
            )}
            {treeData?.approvalCode && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <FileText size={13} />
                <span>رقم الإقرار: <strong style={{ fontFamily: 'monospace', color: '#334155' }}>{treeData.approvalCode}</strong></span>
              </span>
            )}
            {treeData?.effectiveFrom && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <Calendar size={13} />
                <span>النفاذ: <strong style={{ color: '#334155' }}>{treeData.effectiveFrom}</strong></span>
              </span>
            )}
          </div>

          {treeData?.integrityHash && (
            <span
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontFamily: 'monospace' }}
              title={`SHA-256: ${treeData.integrityHash}`}
            >
              <Hash size={13} />
              <span>SHA-256: {treeData.integrityHash.substring(0, 16)}...</span>
            </span>
          )}
        </div>
      )}

      {/* Detailed Report Export Modal */}
      <DetailedReportExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        schoolName={user?.school?.schoolName}
        schoolCode={user?.school?.schoolCode || (user?.school?.schoolId ? `SCH-${user.school.schoolId}` : undefined)}
        academicYear={treeData?.academicYear}
      />

      {/* Safe Reset Confirmation Modal */}
      <SafeResetConfirmModal
        isOpen={Boolean(standardToReset)}
        mode="standard"
        targetTitle={standardToReset?.title || ''}
        affectedCount={standardToReset?.affectedCount || 0}
        hasLinkedEvidences={Boolean(standardToReset?.hasLinkedEvidences)}
        onClose={() => setStandardToReset(null)}
        onConfirm={async (unlinkEvidences) => {
          if (!standardToReset) return;
          await resetStandardAssessment(standardToReset.standardId, unlinkEvidences);
          onResetSuccess?.();
        }}
      />
    </div>
  );
};
