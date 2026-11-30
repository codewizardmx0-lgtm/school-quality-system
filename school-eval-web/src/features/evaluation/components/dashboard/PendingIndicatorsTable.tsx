import React, { useState } from 'react';
import { useAuth } from '../../../auth/AuthContext';
import type { PendingIndicatorItem } from '../../api/evaluationTypes';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';

interface PendingIndicatorsTableProps {
  indicators: PendingIndicatorItem[];
  onOpenIndicator: (indicatorId: number) => void;
}

export const PendingIndicatorsTable: React.FC<PendingIndicatorsTableProps> = ({
  indicators,
  onOpenIndicator,
}) => {
  const { user } = useAuth();
  const isPrincipal = user?.roles?.some((r) => r.roleName === 'school_principal');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [selectedStandards, setSelectedStandards] = useState<string[]>([]);
  type SortKey = 'code' | 'name' | 'standard' | 'weight' | 'score' | 'evidence' | 'missingGap';
  type SortDirection = 'asc' | 'desc';
  const [sortKey, setSortKey] = useState<SortKey>('code');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const availableStandards = Array.from(
    new Set(indicators.map((i) => i.standardName).filter(Boolean))
  ) as string[];

  const unscoredCount = indicators.filter(
    (item) => item.scoreStatus === 'unscored' || item.score === null || item.score === undefined
  ).length;
  const missingEvidenceCount = indicators.filter(
    (item) => item.evidenceStatus === 'missing' || (item.evidenceCount ?? 0) === 0 || (item.mandatoryRequirementsCount ?? 0) > (item.coveredRequirementsCount ?? item.evidenceCount ?? 0)
  ).length;

  const getMissingGapScore = (item: PendingIndicatorItem): number => {
    const isUnscored = item.scoreStatus === 'unscored' || item.score === null || item.score === undefined;
    const mandatory = item.mandatoryRequirementsCount ?? 0;
    const covered = item.coveredRequirementsCount ?? (item.evidenceCount ?? 0);
    const missingReqs = mandatory > 0 ? Math.max(0, mandatory - covered) : ((item.evidenceCount ?? 0) === 0 ? 1 : 0);
    return (isUnscored ? 10 : 0) + missingReqs;
  };

  const handleHeaderSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'score' || key === 'evidence' || key === 'weight' || key === 'missingGap' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown size={12} color="#94A3B8" />;
    }
    return sortDir === 'asc' ? <ArrowUp size={12} color="var(--brand-primary)" /> : <ArrowDown size={12} color="var(--brand-primary)" />;
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setSelectedReasons([]);
    setSelectedStandards([]);
    setSortKey('code');
    setSortDir('asc');
  };

  const filteredIndicators = indicators
    .filter((item) => {
      const stdName = item.standardName || '';
      const subName = item.subStandardName || '';
      const matchesSearch =
        item.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        stdName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        subName.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (selectedStandards.length > 0 && !selectedStandards.includes(stdName)) {
        return false;
      }

      if (selectedReasons.length > 0) {
        const isUnscored = item.scoreStatus === 'unscored' || item.score === null || item.score === undefined;
        const isMissingEv = (item.evidenceCount ?? 0) === 0 || item.evidenceStatus === 'missing';
        const matchReason =
          (selectedReasons.includes('unscored') && isUnscored) ||
          (selectedReasons.includes('missing-evidence') && isMissingEv);
        if (!matchReason) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortKey === 'code') {
        const comp = a.code.localeCompare(b.code, undefined, { numeric: true });
        return sortDir === 'asc' ? comp : -comp;
      }
      if (sortKey === 'name') {
        const comp = (a.name || '').localeCompare(b.name || '', 'ar');
        return sortDir === 'asc' ? comp : -comp;
      }
      if (sortKey === 'standard') {
        const comp = (a.standardName || '').localeCompare(b.standardName || '', 'ar');
        return sortDir === 'asc' ? comp : -comp;
      }
      if (sortKey === 'weight') {
        const wA = a.weight ?? 1;
        const wB = b.weight ?? 1;
        const diff = wA - wB;
        return sortDir === 'asc' ? diff : -diff;
      }
      if (sortKey === 'score') {
        const sA = a.score ?? -1;
        const sB = b.score ?? -1;
        const diff = sA - sB;
        return sortDir === 'asc' ? diff : -diff;
      }
      if (sortKey === 'evidence') {
        const eA = a.evidenceCount ?? 0;
        const eB = b.evidenceCount ?? 0;
        const diff = eA - eB;
        return sortDir === 'asc' ? diff : -diff;
      }
      if (sortKey === 'missingGap') {
        const gA = getMissingGapScore(a);
        const gB = getMissingGapScore(b);
        const diff = gA - gB;
        return sortDir === 'asc' ? diff : -diff;
      }
      return 0;
    });

  const getScoreBadge = (item: PendingIndicatorItem) => {
    const isScored = item.scoreStatus === 'scored' || (item.score !== null && item.score !== undefined);
    if (!isScored) {
      return (
        <span
          style={{
            fontSize: '11.5px',
            fontWeight: 700,
            padding: '4px 10px',
            borderRadius: '12px',
            backgroundColor: '#F1F5F9',
            color: '#64748B',
            border: '1px solid #CBD5E1',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#94A3B8' }} />
          غير مدخل (معلق)
        </span>
      );
    }

    const level = item.score ?? 0;
    const config: Record<number, { bg: string; text: string; border: string; label: string }> = {
      3: { bg: 'var(--sem-success-bg)', text: 'var(--sem-success-icon)', border: 'var(--sem-success-border)', label: 'المستوى 3: متحقق' },
      2: { bg: 'var(--brand-soft)', text: 'var(--brand-primary)', border: 'var(--brand-border)', label: 'المستوى 2: متحقق بدرجة متوسطة' },
      1: { bg: '#FFFBEB', text: '#D97706', border: '#FDE68A', label: 'المستوى 1: متحقق بدرجة ضعيفة' },
      0: { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA', label: 'المستوى 0: غير متوفر' },
    };
    const c = config[level] || config[0];

    return (
      <span
        style={{
          fontSize: '11.5px',
          fontWeight: 700,
          padding: '4px 10px',
          borderRadius: '12px',
          backgroundColor: c.bg,
          color: c.text,
          border: `1px solid ${c.border}`,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
        }}
      >
        <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: c.text }} />
        {c.label}
      </span>
    );
  };

  const getEvidenceBadge = (item: PendingIndicatorItem) => {
    const isSufficient = item.evidenceStatus === 'sufficient';
    const count = item.evidenceCount ?? 0;
    const covered = item.coveredRequirementsCount ?? count;
    const mandatory = item.mandatoryRequirementsCount ?? 0;

    if (isSufficient) {
      return (
        <span
          style={{
            fontSize: '11.5px',
            fontWeight: 700,
            padding: '4px 10px',
            borderRadius: '12px',
            backgroundColor: 'var(--brand-soft)',
            color: 'var(--brand-primary)',
            border: '1px solid var(--brand-border)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--brand-primary)' }} />
          مستوفٍ ({count} شاهد{mandatory > 0 ? ` • غطى ${covered}/${mandatory}` : ''})
        </span>
      );
    }

    const missingLabel = mandatory > 0
      ? `ناقص (مطلوب ${mandatory} • غطى ${covered} • ناقص ${Math.max(0, mandatory - covered)})`
      : `ناقص (${count} شاهد)`;

    return (
      <span
        style={{
          fontSize: '11.5px',
          fontWeight: 700,
          padding: '4px 10px',
          borderRadius: '12px',
          backgroundColor: '#FEF2F2',
          color: '#DC2626',
          border: '1px solid #FECACA',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
        }}
      >
        <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#DC2626' }} />
        {missingLabel}
      </span>
    );
  };

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '14px',
        padding: '24px',
        border: '1px solid #E2E8F0',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
      }}
    >
      {/* Title & Filter Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: '#FEF3C7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#D97706',
              flexShrink: 0,
            }}
          >
            <AlertCircle size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                عناصر تقييم بحاجة لاستيفاء التقديرات أو الشواهد
              </h3>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '20px',
                  backgroundColor: indicators.length > 0 ? '#FEF2F2' : 'var(--brand-soft)',
                  color: indicators.length > 0 ? '#DC2626' : 'var(--brand-primary)',
                  border: `1px solid ${indicators.length > 0 ? '#FECACA' : 'var(--brand-border)'}`,
                }}
              >
                {indicators.length} عنصر بحاجة لإجراء
              </span>
              {unscoredCount > 0 && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '20px',
                    backgroundColor: '#F1F5F9',
                    color: '#475569',
                    border: '1px solid #CBD5E1',
                  }}
                >
                  {unscoredCount} غير مرصود
                </span>
              )}
              {missingEvidenceCount > 0 && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '20px',
                    backgroundColor: '#FFFBEB',
                    color: '#B45309',
                    border: '1px solid #FDE68A',
                  }}
                >
                  {missingEvidenceCount} شواهد ناقصة
                </span>
              )}
            </div>
            <p style={{ fontSize: '12px', color: '#64748B', margin: '4px 0 0 0' }}>
              قائمة مهام الإغلاق السريع للمؤشرات التي تتطلب استيفاء التقديرات أو تغطية متطلبات الشواهد قبل الرفع للوزارة
            </p>
          </div>
        </div>
      </div>

      {/* Unified Search, Filter & Sort Controls */}
      {indicators.length > 0 && (
        <div style={{ marginBottom: '16px' }}>
          <UnifiedFilterSortBar
            compact
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="بحث بالرمز أو العنوان أو المعيار..."
            totalResultsCount={filteredIndicators.length}
            onResetAll={clearAllFilters}
            filterSections={[
              {
                id: 'reason',
                label: 'سبب الاستكمال',
                mode: 'multi',
                selectedValues: selectedReasons,
                onChange: setSelectedReasons,
                options: [
                  { value: 'unscored', label: 'غير مرصود التقدير' },
                  { value: 'missing-evidence', label: 'شواهد ناقصة' },
                ],
              },
              {
                id: 'standard',
                label: 'المعيار الرئيسي',
                mode: 'multi',
                searchable: true,
                selectedValues: selectedStandards,
                onChange: setSelectedStandards,
                options: availableStandards.map((s) => ({ value: s, label: s })),
              },
            ]}
            sortKey={sortKey}
            sortDirection={sortDir}
            onSortChange={(key, dir) => {
              setSortKey(key as SortKey);
              setSortDir(dir);
            }}
            sortOptions={[
              { key: 'code', label: 'رمز المؤشر', defaultDirection: 'asc' },
              { key: 'missingGap', label: 'أولوية الاستكمال (النقص)', defaultDirection: 'desc' },
              { key: 'weight', label: 'الوزن النسبي', defaultDirection: 'desc' },
              { key: 'name', label: 'اسم المؤشر', defaultDirection: 'asc' },
              { key: 'standard', label: 'المعيار الرئيسي', defaultDirection: 'asc' },
              { key: 'score', label: 'التقدير', defaultDirection: 'desc' },
              { key: 'evidence', label: 'عدد الشواهد', defaultDirection: 'desc' },
            ]}
          />
        </div>
      )}

      {indicators.length === 0 ? (
        <div
          style={{
            padding: '36px 20px',
            textAlign: 'center',
            backgroundColor: '#F8FAFC',
            borderRadius: '10px',
            border: '1px dashed #CBD5E1',
          }}
        >
          <CheckCircle2 size={36} color="var(--brand-primary)" style={{ margin: '0 auto 8px' }} />
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
            كافة مؤشرات التقييم مستوفاة بالكامل
          </div>
          <div style={{ fontSize: '12px', color: '#64748B', marginTop: '4px' }}>
            تم رصد جميع التقديرات وإرفاق كافة الشواهد بنجاح، ملف التقييم جاهز للإقرار الداخلي والمراجعة.
          </div>
        </div>
      ) : filteredIndicators.length === 0 ? (
        <div
          style={{
            padding: '24px',
            textAlign: 'center',
            backgroundColor: '#F8FAFC',
            borderRadius: '10px',
            color: '#64748B',
            fontSize: '13px',
          }}
        >
          لا توجد عناصر تطابق معايير البحث أو التصفية المختارة.
        </div>
      ) : (
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', borderRadius: '8px', border: '1px solid #F1F5F9' }}>
          <table style={{ minWidth: '920px', width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #F1F5F9', backgroundColor: '#F8FAFC' }}>
                <th
                  onClick={() => handleHeaderSort('code')}
                  style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '105px', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب الرمز"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <span>رمز المؤشر</span>
                    {renderSortIcon('code')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('name')}
                  style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب العنوان"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <span>عنوان المؤشر المعياري</span>
                    {renderSortIcon('name')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('standard')}
                  style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '170px', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب المجال المعياري"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <span>المجال المعياري</span>
                    {renderSortIcon('standard')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('weight')}
                  style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '105px', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب الوزن النسبي للمؤشر"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <span>الوزن</span>
                    {renderSortIcon('weight')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('score')}
                  style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '160px', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب التقدير"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <span>إدخال التقدير</span>
                    {renderSortIcon('score')}
                  </div>
                </th>
                <th
                  onClick={() => handleHeaderSort('evidence')}
                  style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', width: '150px', cursor: 'pointer', userSelect: 'none' }}
                  title="انقر للفرز حسب عدد الشواهد"
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <span>الشواهد المرفقة</span>
                    {renderSortIcon('evidence')}
                  </div>
                </th>
                <th style={{ padding: '12px 14px', fontSize: '12px', fontWeight: 700, color: '#475569', textAlign: 'center', width: '110px' }}>
                  الإجراء
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredIndicators.map((item) => (
                <tr
                  key={item.indicatorId}
                  style={{
                    borderBottom: '1px solid #F1F5F9',
                    transition: 'background-color 0.15s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#F8FAFC')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <td style={{ padding: '12px 14px' }}>
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '4px',
                        backgroundColor: 'var(--brand-soft)',
                        color: 'var(--brand-primary)',
                        border: '1px solid var(--brand-border)',
                      }}
                    >
                      {item.code}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', fontSize: '13px', fontWeight: 600, color: '#1E293B', maxWidth: '320px' }}>
                    <div>{item.name}</div>
                    {item.subStandardName && (
                      <div style={{ fontSize: '11px', fontWeight: 500, color: '#64748B', marginTop: '2px' }}>
                        {item.subStandardName}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', fontSize: '12.5px', color: '#64748B' }}>
                    {item.standardName || 'المعايير الوطنية'}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    {(() => {
                      const w = item.weight ?? 1;
                      const isHeavy = w >= 2;
                      return (
                        <span
                          style={{
                            fontSize: '11.5px',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: '6px',
                            backgroundColor: isHeavy ? '#FFF7ED' : '#F8FAFC',
                            color: isHeavy ? '#C2410C' : '#475569',
                            border: `1px solid ${isHeavy ? '#FDBA74' : '#E2E8F0'}`,
                            display: 'inline-block',
                          }}
                        >
                          {Number.isInteger(w) ? w : w.toFixed(1)}
                        </span>
                      );
                    })()}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    {getScoreBadge(item)}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    {getEvidenceBadge(item)}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                    <button
                      type="button"
                      onClick={() => onOpenIndicator(item.indicatorId)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 14px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--brand-primary)',
                        color: '#FFFFFF',
                        fontSize: '12px',
                        fontWeight: 700,
                        border: 'none',
                        cursor: 'pointer',
                        transition: 'background-color 0.15s',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--brand-primary-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'var(--brand-primary)')}
                    >
                      <span>{isPrincipal ? 'استعراض' : 'استكمال'}</span>
                      <ArrowLeft size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
