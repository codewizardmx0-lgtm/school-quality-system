import React, { useState } from 'react';
import { useAuth } from '../../../auth/AuthContext';
import type { PendingIndicatorItem } from '../../api/evaluationTypes';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Search,
  Filter,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
  RotateCcw,
} from 'lucide-react';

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
  const [filterType, setFilterType] = useState<'all' | 'unscored' | 'missing-evidence'>('all');
  type SortKey = 'code' | 'name' | 'standard' | 'score' | 'evidence';
  type SortDirection = 'asc' | 'desc';
  const [sortKey, setSortKey] = useState<SortKey>('code');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const handleHeaderSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'score' || key === 'evidence' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown size={12} color="#94A3B8" />;
    }
    return sortDir === 'asc' ? <ArrowUp size={12} color="var(--brand-primary)" /> : <ArrowDown size={12} color="var(--brand-primary)" />;
  };

  const hasActiveFilters = Boolean(searchQuery.trim() || filterType !== 'all');

  const clearAllFilters = () => {
    setSearchQuery('');
    setFilterType('all');
    setSortKey('code');
    setSortDir('asc');
  };

  const filteredIndicators = indicators
    .filter((item) => {
      const matchesSearch =
        item.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.standardName.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (filterType === 'unscored') {
        return item.scoreStatus === 'unscored' || item.score === null || item.score === undefined;
      }
      if (filterType === 'missing-evidence') {
        return (item.evidenceCount ?? 0) === 0 || item.evidenceStatus === 'missing';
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
            </div>
            <p style={{ fontSize: '12px', color: '#64748B', margin: '4px 0 0 0' }}>
              المؤشرات التي تتطلب استيفاء التقديرات أو إرفاق الشواهد والأدلة قبل الرفع والإقرار الداخلي
            </p>
          </div>
        </div>

        {/* Search & Filter Controls */}
        {indicators.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: '#F8FAFC',
                border: '1px solid #CBD5E1',
                borderRadius: '8px',
                padding: '6px 12px',
              }}
            >
              <Search size={14} color="#64748B" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالرمز أو العنوان..."
                style={{
                  border: 'none',
                  backgroundColor: 'transparent',
                  outline: 'none',
                  fontSize: '12px',
                  color: '#0F172A',
                  width: '150px',
                  fontFamily: 'inherit',
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={14} color="#64748B" />
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as 'all' | 'unscored' | 'missing-evidence')}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#334155',
                  outline: 'none',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <option value="all">عرض الكل ({indicators.length})</option>
                <option value="unscored">غير مقيم فقط</option>
                <option value="missing-evidence">شواهد ناقصة فقط</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Active Filter Chips Bar */}
      {hasActiveFilters && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            padding: '8px 14px',
            backgroundColor: '#F8FAFC',
            borderRadius: '8px',
            border: '1px solid #E2E8F0',
            marginBottom: '14px',
          }}
        >
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Filter size={12} />
            الفلاتر النشطة:
          </span>

          {searchQuery.trim() && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '2px 8px',
                borderRadius: '6px',
                backgroundColor: 'var(--brand-soft)',
                border: '1px solid var(--brand-border)',
                color: 'var(--brand-text)',
                fontSize: '11px',
                fontWeight: 600,
              }}
            >
              <span>البحث: &quot;{searchQuery}&quot;</span>
              <X size={11} style={{ cursor: 'pointer' }} onClick={() => setSearchQuery('')} />
            </span>
          )}

          {filterType !== 'all' && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '2px 8px',
                borderRadius: '6px',
                backgroundColor: '#FFFBEB',
                border: '1px solid #FDE68A',
                color: '#92400E',
                fontSize: '11px',
                fontWeight: 600,
              }}
            >
              <span>{filterType === 'unscored' ? 'غير مقيم فقط' : 'شواهد ناقصة فقط'}</span>
              <X size={11} style={{ cursor: 'pointer' }} onClick={() => setFilterType('all')} />
            </span>
          )}

          <button
            type="button"
            onClick={clearAllFilters}
            style={{
              padding: '2px 8px',
              borderRadius: '6px',
              backgroundColor: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#DC2626',
              fontSize: '10.5px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              marginRight: 'auto',
            }}
          >
            <RotateCcw size={10} />
            <span>مسح الفلاتر</span>
          </button>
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
                    {item.name}
                  </td>
                  <td style={{ padding: '12px 14px', fontSize: '12.5px', color: '#64748B' }}>
                    {item.standardName}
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
                        borderRadius: '6px',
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
