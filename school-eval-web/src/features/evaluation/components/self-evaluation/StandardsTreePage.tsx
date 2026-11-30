import React, { useState } from 'react';
import { useSelfEvaluation } from '../../hooks/useSelfEvaluation';
import type { EvaluatorScreen } from '../../api/evaluationTypes';
import {
  ChevronDown,
  ChevronUp,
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
} from 'lucide-react';
import { DetailedReportExportModal } from '../reports/DetailedReportExportModal';
import { SafeResetConfirmModal } from './SafeResetConfirmModal';
import { useAuth } from '../../../auth/AuthContext';
import { designTokens, getScoreLevelColor } from '../../../../styles/designTokens';
import { useCompletionRequest } from '../../hooks/useCompletionRequest';

interface StandardsTreePageProps {
  onSelectIndicator: (indicatorId: number) => void;
  onNavigate: (screen: EvaluatorScreen, param?: number) => void;
  isLocked?: boolean;
  isPrincipal?: boolean;
  onResetSuccess?: () => void;
}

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
  const [expandedStandards, setExpandedStandards] = useState<Record<number, boolean>>({ 1: true, 2: true });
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

  if (isLoadingTree && !treeData) {
    return (
      <div style={{ padding: '24px', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ height: '80px', borderRadius: '14px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} style={{ height: '140px', borderRadius: '12px', backgroundColor: '#E2E8F0' }} className="animate-pulse" />
        ))}
      </div>
    );
  }

  const standards = treeData?.standards || [];

  const filteredStandards = standards
    .map((std) => {
      const filteredSubs = std.subStandards
        .map((sub) => {
          const filteredInds = sub.indicators.filter(
            (ind) =>
              ind.title.includes(searchTerm) ||
              ind.code.includes(searchTerm) ||
              sub.title.includes(searchTerm) ||
              std.title.includes(searchTerm)
          );
          return { ...sub, indicators: filteredInds };
        })
        .filter((sub) => sub.indicators.length > 0);

      return { ...std, subStandards: filteredSubs };
    })
    .filter((std) => std.subStandards.length > 0);

  return (
    <div style={{ padding: '24px', maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header, Search & Contextual Excel Export */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '14px',
          padding: '24px',
          border: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              مستكشف المعايير الوطنية والمؤشرات المعتمدة
            </h2>
            {treeData?.versionNumber && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '8px',
                  backgroundColor: '#FEF3C7',
                  color: '#92400E',
                  border: '1px solid #FCD34D',
                }}
              >
                وثيقة المعايير: v{treeData.versionNumber}
              </span>
            )}
            {treeData?.academicYear && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-text)',
                  border: '1px solid var(--brand-border)',
                }}
              >
                الدورة التقييمية: {treeData.academicYear}
              </span>
            )}
          </div>
          <p style={{ fontSize: '13px', color: '#64748B', margin: '4px 0 0 0' }}>
            {treeData?.title || 'المعايير الوطنية لتقويم جودة الأداء المدرسي 2026'} — {standards.length} معايير رئيسية
          </p>
        </div>

        {/* Action Buttons & Search Input */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => reloadTree()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 14px',
              borderRadius: '8px',
              backgroundColor: '#FFFFFF',
              color: '#475569',
              fontSize: '12.5px',
              fontWeight: 600,
              border: '1px solid #CBD5E1',
              cursor: 'pointer',
            }}
            title="تحديث شجرة المعايير ونسب الإنجاز"
          >
            <RefreshCw size={15} />
            <span>تحديث</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '8px',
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
            <FileSpreadsheet size={16} />
            <span>استمارة التقرير والمصفوفة (PDF / Excel)</span>
          </button>

          <div style={{ position: 'relative', width: '280px' }}>
            <Search size={16} color="#94A3B8" style={{ position: 'absolute', right: '12px', top: '11px' }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث في المعايير أو المؤشرات..."
              style={{
                width: '100%',
                padding: '9px 36px 9px 14px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                fontSize: '13px',
                outline: 'none',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
          </div>
        </div>
      </div>

      {/* بطاقة التوثيق المرجعي للوثيقة الحاكمة (BR-GEN-04) */}
      <div
        data-testid="governing-version-metadata-card"
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          padding: '12px 18px',
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          fontSize: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '8px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-text)',
              fontWeight: 700,
              border: '1px solid var(--brand-border)',
            }}
          >
            <ShieldCheck size={15} color="var(--brand-primary)" />
            <span>الوثيقة الحاكمة:</span>
            <strong>{treeData?.title || 'المعايير الوطنية لتقويم الأداء المدرسي 2026'}</strong>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '8px',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-text)',
              fontWeight: 600,
              border: '1px solid var(--brand-border)',
            }}
          >
            <FileText size={14} color="var(--brand-primary)" />
            <span>رقم قرار الإقرار:</span>
            <strong style={{ fontFamily: 'monospace' }}>{treeData?.approvalCode || 'DEC-2026-QA-01'}</strong>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '8px',
              backgroundColor: '#FFFBEB',
              color: '#92400E',
              fontWeight: 600,
              border: '1px solid #FDE68A',
            }}
          >
            <Calendar size={14} color="#D97706" />
            <span>تاريخ النفاذ:</span>
            <strong>{treeData?.effectiveFrom || '2026-01-01'}</strong>
          </div>
        </div>

        {treeData?.integrityHash && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              borderRadius: '8px',
              backgroundColor: '#F8FAFC',
              color: '#475569',
              border: '1px solid #CBD5E1',
              fontSize: '11px',
            }}
            title={`البصمة المشفرة الكاملة (SHA-256): ${treeData.integrityHash}`}
          >
            <Hash size={13} color="#64748B" />
            <span>بصمة النزاهة الرقمية (SHA-256):</span>
            <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0F172A' }}>
              {treeData.integrityHash.substring(0, 16)}...
            </span>
          </div>
        )}
      </div>

      {/* Standards List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {filteredStandards.length === 0 ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A', marginBottom: '6px' }}>
              لا توجد معايير أو مؤشرات مطابقة لبحثك «{searchTerm}»
            </div>
            <div style={{ fontSize: '12.5px', color: '#64748B' }}>
              يرجى التحقق من صياغة البحث أو مسح حقل البحث لاستعراض كافة المعايير.
            </div>
          </div>
        ) : (
          filteredStandards.map((std) => {
            const isExpanded = expandedStandards[std.standardId] ?? false;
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

            return (
              <div
                key={std.standardId}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  overflow: 'hidden',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                }}
              >
                {/* Standard Header (Enhanced per Note 19) */}
                <div
                  onClick={() => toggleStandard(std.standardId)}
                  style={{
                    padding: '16px 20px',
                    backgroundColor: '#F8FAFC',
                    borderBottom: isExpanded ? '1px solid #E2E8F0' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '14px',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 800,
                        padding: '4px 10px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--brand-primary)',
                        color: '#FFFFFF',
                      }}
                    >
                      {std.code}
                    </span>
                    <div>
                      <h3 style={{ fontSize: '15px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                        {std.title}
                      </h3>
                      <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                        {std.description}
                      </div>
                    </div>
                  </div>

                  {/* Enhanced Header Summary Badges (Official Nomenclature & BiDi Safe) */}
                  <div dir="rtl" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {/* Weight badge */}
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: 'var(--brand-text)',
                        backgroundColor: 'var(--brand-soft)',
                        border: '1px solid var(--brand-border)',
                        padding: '4px 8px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>الوزن:</span>
                      <strong>{std.weight}%</strong>
                    </span>

                    {/* Entry status badge */}
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: 'var(--brand-text)',
                        backgroundColor: 'var(--brand-soft)',
                        border: '1px solid var(--brand-border)',
                        padding: '4px 8px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>رُصد</span>
                      <strong>{stats.scoredIndicators}</strong>
                      <span>من</span>
                      <strong>{totalIndsCount}</strong>
                    </span>

                    {/* Score breakdown pills */}
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: designTokens.colors.status.success.primary,
                        backgroundColor: designTokens.colors.status.success.bg,
                        border: `1px solid ${designTokens.colors.status.success.border}`,
                        padding: '4px 8px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                      title="المستوى 3: متحقق"
                    >
                      <span>متحقق (3):</span>
                      <strong>{stats.level3Count}</strong>
                    </span>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: designTokens.colors.status.info.primary,
                        backgroundColor: designTokens.colors.status.info.bg,
                        border: `1px solid ${designTokens.colors.status.info.border}`,
                        padding: '4px 8px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                      title="المستوى 2: متحقق بدرجة متوسطة"
                    >
                      <span>متوسط (2):</span>
                      <strong>{stats.level2Count}</strong>
                    </span>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: designTokens.colors.status.warning.primary,
                        backgroundColor: designTokens.colors.status.warning.bg,
                        border: `1px solid ${designTokens.colors.status.warning.border}`,
                        padding: '4px 8px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                      title="المستوى 1: متحقق بدرجة ضعيفة"
                    >
                      <span>ضعيف (1):</span>
                      <strong>{stats.level1Count}</strong>
                    </span>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        color: designTokens.colors.status.danger.primary,
                        backgroundColor: designTokens.colors.status.danger.bg,
                        border: `1px solid ${designTokens.colors.status.danger.border}`,
                        padding: '4px 8px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                      title="المستوى 0: غير متوفر"
                    >
                      <span>غير متوفر (0):</span>
                      <strong>{stats.level0Count}</strong>
                    </span>

                    {/* Total evidences badge */}
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: 'var(--brand-primary-hover)',
                        backgroundColor: 'var(--brand-soft)',
                        border: '1px solid var(--brand-border)',
                        padding: '4px 8px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <strong>{stats.totalEvidences}</strong>
                      <span>{stats.totalEvidences === 1 ? 'شاهد' : 'شواهد'}</span>
                      {stats.totalMandatoryRequirements !== undefined && stats.totalMandatoryRequirements > 0 && (
                        <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--brand-text)' }}>
                          ({stats.coveredRequirements ?? 0} / {stats.totalMandatoryRequirements} متطلب)
                        </span>
                      )}
                    </span>

                    {/* Unentered badge */}
                    {stats.unenteredIndicators > 0 && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: '#64748B',
                          backgroundColor: '#F1F5F9',
                          border: '1px solid #CBD5E1',
                          padding: '4px 8px',
                          borderRadius: '8px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <strong>{stats.unenteredIndicators}</strong>
                        <span>معلق</span>
                      </span>
                    )}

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
                          borderRadius: '7px',
                          backgroundColor: '#FEF2F2',
                          color: '#DC2626',
                          border: '1px solid #FECACA',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        title="تصفير كافة تقديرات هذا المعيار وإعادته لقائمة الاستيفاء"
                      >
                        <RotateCcw size={13} />
                        <span>تصفير المعيار</span>
                      </button>
                    )}

                    {isExpanded ? <ChevronUp size={18} color="#64748B" /> : <ChevronDown size={18} color="#64748B" />}
                  </div>
                </div>

                {/* SubStandards & Indicators */}
                {isExpanded && (
                  <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {std.subStandards.map((sub) => (
                      <div key={sub.subStandardId} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 700,
                            color: '#334155',
                            padding: '6px 12px',
                            backgroundColor: '#F1F5F9',
                            borderRadius: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            alignSelf: 'flex-start',
                          }}
                        >
                          <span>{sub.code}: {sub.title}</span>
                          {sub.weight !== undefined && (
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: 800,
                                padding: '1px 8px',
                                borderRadius: '4px',
                                backgroundColor: 'var(--brand-soft)',
                                color: 'var(--brand-text)',
                                border: '1px solid var(--brand-border)',
                              }}
                            >
                              الوزن: {sub.weight}%
                            </span>
                          )}
                        </div>

                        {/* Indicators Cards */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {sub.indicators.map((ind) => {
                            const isScored = ind.score !== null && ind.score !== undefined;
                            const evCount = ind.evidenceCount ?? 0;
                            const mandatoryCount = ind.mandatoryRequirementsCount ?? 0;
                            const coveredCount = ind.coveredRequirementsCount ?? evCount;
                            const isEvSufficient = mandatoryCount > 0 ? coveredCount >= mandatoryCount : evCount > 0;

                            return (
                              <div
                                key={ind.indicatorId}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: '12px',
                                  padding: '12px 16px',
                                  borderRadius: '8px',
                                  border: '1px solid #E2E8F0',
                                  backgroundColor: '#FFFFFF',
                                  transition: 'background-color 0.15s',
                                }}
                                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F8FAFC')}
                                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#FFFFFF')}
                              >
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      padding: '3px 8px',
                                      borderRadius: '4px',
                                      backgroundColor: 'var(--brand-soft)',
                                      color: 'var(--brand-primary)',
                                      marginTop: '2px',
                                    }}
                                  >
                                    {ind.code}
                                  </span>
                                  <div>
                                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#1E293B', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <span>{ind.title}</span>
                                      {/* Indicator Score Badge */}
                                      {isScored ? (
                                        (() => {
                                          const scoreTheme = getScoreLevelColor(ind.score);
                                          return (
                                            <span
                                              style={{
                                                fontSize: '10.5px',
                                                fontWeight: 800,
                                                padding: '2px 8px',
                                                borderRadius: '8px',
                                                backgroundColor: scoreTheme.bg,
                                                color: scoreTheme.primary,
                                                border: `1px solid ${scoreTheme.border}`,
                                              }}
                                            >
                                              {scoreTheme.label}
                                            </span>
                                          );
                                        })()
                                      ) : (
                                        <span
                                          style={{
                                            fontSize: '10.5px',
                                            fontWeight: 700,
                                            padding: '2px 6px',
                                            borderRadius: '8px',
                                            backgroundColor: '#F1F5F9',
                                            color: '#64748B',
                                            border: '1px solid #E2E8F0',
                                          }}
                                        >
                                          غير مرصود
                                        </span>
                                      )}

                                      {/* Evidence count & requirement coverage badge (UX-6) */}
                                      <span
                                        style={{
                                          fontSize: '10.5px',
                                          fontWeight: 700,
                                          padding: '2px 6px',
                                          borderRadius: '8px',
                                          backgroundColor: isEvSufficient ? 'var(--brand-soft)' : evCount > 0 ? '#FFFBEB' : '#FEF2F2',
                                          color: isEvSufficient ? 'var(--brand-primary)' : evCount > 0 ? '#B45309' : '#DC2626',
                                          border: `1px solid ${isEvSufficient ? 'var(--brand-border)' : evCount > 0 ? '#FDE68A' : '#FECACA'}`,
                                        }}
                                      >
                                        {evCount} {evCount === 1 ? 'شاهد' : 'شواهد'}
                                        {mandatoryCount > 0 ? ` (غطى ${coveredCount} من ${mandatoryCount} متطلبات)` : ''}
                                      </span>
                                    </div>
                                    <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '3px' }}>
                                      {ind.description}
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectIndicator(ind.indicatorId);
                                    onNavigate('rubric-assessment', ind.indicatorId);
                                  }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '7px 14px',
                                    borderRadius: '8px',
                                    backgroundColor: 'var(--brand-primary)',
                                    color: '#FFFFFF',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    border: 'none',
                                    cursor: 'pointer',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  <SlidersHorizontal size={14} />
                                  <span>{isPrincipal ? (isScored ? 'استعراض التقدير والشواهد' : 'استعراض مؤشر التقييم') : (isScored ? 'تعديل التقدير والشواهد' : 'رصد التقدير والشواهد')}</span>
                                  <ArrowLeft size={14} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* نافذة معاينة وتصدير استمارة التقرير المفصلة الشاملة (الحزمة 5 - FE-GAP-08 / BE-GAP-07 / U-44) */}
      <DetailedReportExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        schoolName={user?.school?.schoolName}
        schoolCode={user?.school?.schoolCode || (user?.school?.schoolId ? `SCH-${user.school.schoolId}` : 'SCH-001')}
      />

      {/* نافذة تأكيد التصفير الآمن لمعيار كامل مع Double Confirm (الملاحظة 11) */}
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
