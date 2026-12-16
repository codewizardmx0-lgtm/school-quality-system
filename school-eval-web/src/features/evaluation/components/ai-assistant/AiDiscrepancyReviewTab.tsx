import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  FileX,
  FileCheck2,
  RefreshCw,
  ExternalLink,
  Layers,
  Info,
} from 'lucide-react';
import { evaluatorApi } from '../../api/evaluatorApi';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';
import type { DiscrepancyAuditResponse, DiscrepancyCase } from '../../api/evaluationTypes';

interface AiDiscrepancyReviewTabProps {
  readOnly?: boolean;
  onNavigateToIndicator?: (standardId?: number, indicatorId?: number) => void;
  onToast: (type: 'success' | 'error', msg: string) => void;
}

export const AiDiscrepancyReviewTab: React.FC<AiDiscrepancyReviewTabProps> = ({
  readOnly = false,
  onNavigateToIndicator,
  onToast,
}) => {
  const [auditData, setAuditData] = useState<DiscrepancyAuditResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedCaseId, setSelectedCaseId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchAudit = async () => {
    setIsLoading(true);
    try {
      const data = await evaluatorApi.getDiscrepanciesAudit();
      setAuditData(data);
    } catch (err: unknown) {
      console.error('Failed to run discrepancy audit:', err);
      onToast('error', 'تعذر تشغيل التدقيق المنطقي لإدخالات التقييم.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => fetchAudit());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const summary = auditData?.summary;
  const cases = auditData?.cases || [];

  const filteredCases = (selectedCaseId === 'all'
    ? cases
    : cases.filter((c) => c.caseId === selectedCaseId)
  ).filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      c.title.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.items.some((item) => Object.values(item).some((v) => String(v ?? '').toLowerCase().includes(q)))
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* 1. Header Banner */}
      <div
        style={{
          background: 'var(--brand-hero-gradient)',
          borderRadius: 'var(--radius-card)',
          padding: '24px 30px',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: 'var(--brand-glow)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '14px',
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(8px)',
            }}
          >
            <ShieldAlert size={28} color="#A5B4FC" />
          </div>
          <div>
            <h2 style={{ fontSize: '19px', fontWeight: 800, margin: 0 }}>
              محرك التدقيق المنطقي الحتمي للمفارقات (Deterministic Logic Auditor)
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--brand-border)', margin: '4px 0 0 0' }}>
              كشف استباقي فوري لـ 6 حالات تناقض بين التقديرات والشواهد وفحص الذكاء الاصطناعي قبل الإغلاق النهائي
            </p>
          </div>
        </div>

        <button
          onClick={fetchAudit}
          disabled={isLoading}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '11px 22px',
            borderRadius: '10px',
            backgroundColor: '#FFFFFF',
            color: 'var(--brand-text)',
            fontWeight: 800,
            fontSize: '13.5px',
            border: 'none',
            cursor: isLoading ? 'not-allowed' : 'pointer',
            boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
          }}
        >
          <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
          <span>{isLoading ? 'جاري الفحص المنهجي...' : 'إعادة التدقيق الآن'}</span>
        </button>
      </div>

      {/* 2. KPI Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
        }}
      >
        {/* Total Discrepancies */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            padding: '18px 20px',
            border: '1px solid #E2E8F0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#64748B' }}>
              إجمالي المفارقات المرصودة
            </span>
            <Layers size={18} color="var(--brand-primary)" />
          </div>
          <div style={{ fontSize: '26px', fontWeight: 900, color: '#0F172A', marginTop: '8px' }}>
            {summary?.totalDiscrepancies ?? 0}
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '3px' }}>
            من أصل {summary?.evaluatedIndicatorsCount ?? 0} مؤشراً مقيماً
          </div>
        </div>

        {/* Critical Discrepancies */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            padding: '18px 20px',
            border: '1px solid #FECACA',
            boxShadow: '0 1px 3px rgba(220,38,38,0.05)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#991B1B' }}>
              مفارقات حرجة (P0)
            </span>
            <AlertTriangle size={18} color="#DC2626" />
          </div>
          <div style={{ fontSize: '26px', fontWeight: 900, color: '#DC2626', marginTop: '8px' }}>
            {summary?.criticalCount ?? 0}
          </div>
          <div style={{ fontSize: '11.5px', color: '#B91C1C', marginTop: '3px', fontWeight: 600 }}>
            درجة بلا شواهد أو درجة 3 بنقص
          </div>
        </div>

        {/* Medium Discrepancies */}
        <div
          style={{
            backgroundColor: 'var(--surface-card)',
            borderRadius: '12px',
            padding: '18px 20px',
            border: '1px solid var(--sem-warning-border)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--sem-warning-text)' }}>
              ملاحظات منهجية (متوسطة)
            </span>
            <FileX size={18} color="var(--sem-warning-icon)" />
          </div>
          <div style={{ fontSize: '26px', fontWeight: 900, color: 'var(--sem-warning-icon)', marginTop: '8px' }}>
            {summary?.mediumCount ?? 0}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--sem-warning-text)', marginTop: '3px', fontWeight: 600 }}>
            نقص مبرر نصي أو تناقض أدوات
          </div>
        </div>

        {/* Warnings / Repetitions */}
        <div
          style={{
            backgroundColor: 'var(--surface-card)',
            borderRadius: '12px',
            padding: '18px 20px',
            border: '1px solid var(--brand-border)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--brand-text)' }}>
              تنبيهات تكرار الشواهد
            </span>
            <FileCheck2 size={18} color="var(--brand-primary)" />
          </div>
          <div style={{ fontSize: '26px', fontWeight: 900, color: 'var(--brand-primary)', marginTop: '8px' }}>
            {summary?.warningCount ?? 0}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--brand-primary-hover)', marginTop: '3px', fontWeight: 600 }}>
            وثيقة مكررة في 10+ مؤشرات
          </div>
        </div>

        {/* Overall Status */}
        <div
          style={{
            backgroundColor: summary?.auditPassed ? 'var(--sem-success-bg)' : 'var(--sem-danger-bg)',
            borderRadius: '12px',
            padding: '18px 20px',
            border: summary?.auditPassed ? '1px solid var(--sem-success-border)' : '1px solid var(--sem-danger-border)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {summary?.auditPassed ? (
              <ShieldCheck size={22} color="var(--brand-primary)" />
            ) : (
              <ShieldAlert size={22} color="var(--sem-danger-icon)" />
            )}
            <span
              style={{
                fontSize: '14px',
                fontWeight: 800,
                color: summary?.auditPassed ? 'var(--sem-success-text)' : 'var(--sem-danger-text)',
              }}
            >
              {summary?.auditPassed ? 'سجل التقييم مطابق تماماً' : 'يتطلب معالجة المفارقات'}
            </span>
          </div>
          <p
            style={{
              fontSize: '11.5px',
              color: summary?.auditPassed ? 'var(--sem-success-text)' : 'var(--sem-danger-text)',
              margin: '4px 0 0 0',
              lineHeight: 1.4,
            }}
          >
            {summary?.auditPassed
              ? 'كافة التقديرات مدعومة بشواهد وتبريرات متناسقة مع متطلبات الجودة.'
              : 'ينصح بمعالجة المفارقات الحرجة قبل الانتقال للإغلاق النهائي.'}
          </p>
        </div>
      </div>

      {/* 3. Unified Filter Bar */}
      <UnifiedFilterSortBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="بحث في حالات المفارقة أو رمز المؤشر..."
        filterSections={[
          {
            id: 'caseType',
            label: 'تصنيف المفارقة',
            mode: 'single',
            selectedValues: selectedCaseId === 'all' ? [] : [selectedCaseId],
            onChange: (vals) => setSelectedCaseId(vals[0] ?? 'all'),
            options: cases.map((c) => ({
              value: c.caseId,
              label: c.title,
              count: c.count,
            })),
          },
        ]}
        totalResultsCount={filteredCases.length}
        onResetAll={() => {
          setSearchQuery('');
          setSelectedCaseId('all');
        }}
      />

      {/* 4. Discrepancy Cases List */}
      {summary?.auditPassed ? (
        <div
          style={{
            padding: '48px 24px',
            textAlign: 'center',
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid var(--brand-border)',
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            <ShieldCheck size={36} />
          </div>
          <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--brand-text)', margin: 0 }}>
            تهانينا! لم يُسفر التدقيق المنطقي عن أي مفارقات أو تناقضات
          </h3>
          <p style={{ fontSize: '13.5px', color: 'var(--brand-primary-hover)', maxWidth: '520px', margin: '8px auto 0' }}>
            بيانات التقييم الذاتي للمدرسة مدعومة بشواهد كاملة ومبررات مستوفاة ومتطابقة تماماً مع متطلبات المعايير الوطنية.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {filteredCases.map((c: DiscrepancyCase) => {
            const isCrit = c.severity === 'critical';
            const isMed = c.severity === 'medium';
            const headerBorder = isCrit ? '#FECACA' : isMed ? '#FED7AA' : 'var(--brand-soft-hover)';
            const headerBg = isCrit ? '#FEF2F2' : isMed ? '#FFFBEB' : 'var(--brand-soft)';
            const headerTextColor = isCrit ? '#991B1B' : isMed ? '#9A3412' : 'var(--brand-text)';

            if (c.count === 0 && selectedCaseId === 'all') {
              return null;
            }

            return (
              <div
                key={c.caseId}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '14px',
                  border: `1px solid ${headerBorder}`,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  overflow: 'hidden',
                }}
              >
                {/* Case Header */}
                <div
                  style={{
                    padding: '16px 20px',
                    backgroundColor: headerBg,
                    borderBottom: `1px solid ${headerBorder}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {isCrit ? (
                      <AlertTriangle size={20} color="#DC2626" />
                    ) : (
                      <Info size={20} color={isMed ? '#D97706' : 'var(--brand-primary)'} />
                    )}
                    <div>
                      <h3 style={{ fontSize: '15px', fontWeight: 800, color: headerTextColor, margin: 0 }}>
                        {c.title} ({c.count})
                      </h3>
                      <p style={{ fontSize: '12px', color: headerTextColor, margin: '2px 0 0 0', opacity: 0.85 }}>
                        {c.description}
                      </p>
                    </div>
                  </div>

                  <span
                    style={{
                      fontSize: '11.5px',
                      fontWeight: 800,
                      padding: '3px 10px',
                      borderRadius: '12px',
                      backgroundColor: isCrit ? '#DC2626' : isMed ? '#D97706' : 'var(--brand-primary)',
                      color: '#FFFFFF',
                    }}
                  >
                    مستوى الخطورة: {c.severityLabel}
                  </span>
                </div>

                {/* Case Items */}
                {c.items.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                    لا توجد أي مفارقات مرصودة ضمن هذه الفئة.
                  </div>
                ) : (
                  <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {c.items.map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: '14px 16px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--surface-subtle)',
                          border: '1px solid var(--surface-border)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '14px',
                        }}
                      >
                        <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            {item.code && (
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: '5px',
                                  backgroundColor: 'var(--sem-info-bg)',
                                  color: 'var(--sem-info-text)',
                                  border: '1px solid var(--sem-info-border)',
                                }}
                              >
                                {item.code}
                              </span>
                            )}
                            <span style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)' }}>
                              {item.name || item.documentTitle}
                            </span>
                            {item.standardName && (
                              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                ({item.standardName})
                              </span>
                            )}
                          </div>

                          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', fontWeight: 600 }}>
                            ⚠️ {item.issue}
                          </div>

                          <div style={{ fontSize: '11.5px', color: 'var(--brand-primary)', fontWeight: 500 }}>
                            💡 <strong>التوجيه:</strong> {item.recommendation}
                          </div>
                        </div>

                        {/* Direct Navigation Button (hidden when readOnly) */}
                        {!readOnly && item.indicatorId && onNavigateToIndicator && (
                          <button
                            type="button"
                            onClick={() => onNavigateToIndicator(item.standardId, item.indicatorId)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '7px 14px',
                              borderRadius: '8px',
                              backgroundColor: 'var(--brand-soft)',
                              color: 'var(--brand-primary-hover)',
                              border: '1px solid var(--brand-border)',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <span>الانتقال للمؤشر بالاستمارة</span>
                            <ExternalLink size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
