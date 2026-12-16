/**
 * Component: HistoricalVersionDiffTab
 * تبويب حوكمة الإصدارات المعيارية والفروقات الهيكلية (BR-GEN-05 & BR-SCH-07).
 */

import React, { useMemo } from 'react';
import { GitCompare, Scale, Sparkles, Archive, CheckCircle2 } from 'lucide-react';
import type { HistoricalComparisonData } from '../../api/supervisionTypes';

interface HistoricalVersionDiffTabProps {
  data: HistoricalComparisonData;
}

export const HistoricalVersionDiffTab: React.FC<HistoricalVersionDiffTabProps> = ({ data }) => {
  const reweightedStandards = useMemo(
    () => (data.standardsDeltas ?? []).filter((s) => typeof s.weightDelta === 'number' && Math.abs(s.weightDelta) > 0.001),
    [data.standardsDeltas]
  );

  const rewordedIndicators = useMemo(
    () => (data.allIndicatorsDeltas ?? []).filter((i) => i.isIndicatorTextChanged),
    [data.allIndicatorsDeltas]
  );

  const newIndicators = useMemo(
    () => (data.allIndicatorsDeltas ?? []).filter((i) => i.trend === 'new'),
    [data.allIndicatorsDeltas]
  );

  const deprecatedIndicators = data.deprecatedIndicators ?? [];
  const diff = data.versionDiffSummary;

  if (!data.isVersionMismatch && deprecatedIndicators.length === 0 && newIndicators.length === 0) {
    return (
      <div
        style={{
          backgroundColor: '#F0FDF4',
          border: '1px solid #BBF7D0',
          borderRadius: '12px',
          padding: '28px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
        }}
      >
        <CheckCircle2 size={26} color="#15803D" style={{ flexShrink: 0 }} />
        <div>
          <h3 style={{ margin: '0 0 4px 0', fontSize: '15px', fontWeight: 800, color: '#14532D' }}>
            تطابق كامل في الإصدار المعياري بين الدورتين ({data.baseCycle?.versionNo || 'المعتمد'})
          </h3>
          <p style={{ margin: 0, fontSize: '13px', color: '#166534' }}>
            كلتا الدورتين تعتمدان نفس شجرة المعايير والأوزان والمؤشرات الـ 109، لذا تُعد الفروقات مباشرة بنسبة 100% دون الحاجة لمواءمة إصدارات.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div
        style={{
          backgroundColor: '#EFF6FF',
          border: '1px solid #BFDBFE',
          borderRadius: '12px',
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px',
        }}
      >
        <GitCompare size={22} color="#1D4ED8" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <h3 style={{ margin: '0 0 4px 0', fontSize: '14.5px', fontWeight: 800, color: '#1E3A8A' }}>
            مواءمة الإصدارين وفق (BR-GEN-05 & BR-SCH-07): v{data.comparedCycle?.versionNo} ← v{data.baseCycle?.versionNo}
          </h3>
          <p style={{ margin: 0, fontSize: '13px', color: '#1E40AF', lineHeight: 1.6 }}>
            {data.versionNotice ||
              'تتم المقارنة بالمطابقة الثنائية لرموز المؤشرات المشتركة مع عزل المؤشرات المستحدثة أو الملغاة لمنع أي خصم وهمي على المدرسة.'}
          </p>
        </div>
      </div>

      {diff && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
          {[
            { label: 'مؤشرات مشتركة مطابقة', val: diff.sharedCount, color: '#0F172A' },
            { label: 'مؤشرات مستحدثة بالإصدار', val: diff.newInBaseCount, color: '#1D4ED8' },
            { label: 'مؤشرات ملغاة دون خصم', val: diff.deprecatedCount, color: '#B45309' },
            { label: 'مؤشرات معدّلة الصياغة', val: diff.rewordedCount, color: '#0369A1' },
            { label: 'معايير أعيد ضبط وزنها', val: diff.reweightedStandards, color: '#7C3AED' },
          ].map((c, idx) => (
            <div key={idx} style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', padding: '14px' }}>
              <div style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 700 }}>{c.label}</div>
              <div style={{ fontSize: '22px', fontWeight: 900, color: c.color, marginTop: '4px' }}>{c.val}</div>
            </div>
          ))}
        </div>
      )}

      {reweightedStandards.length > 0 && (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #E2E8F0', padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <Scale size={18} color="#7C3AED" />
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
              التغيرات في أوزان المعايير ({reweightedStandards.length})
            </h4>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {reweightedStandards.map((s) => (
              <div key={s.standardId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', padding: '8px 10px', backgroundColor: '#F8FAFC', borderRadius: '8px' }}>
                <span style={{ fontWeight: 700, color: '#0F172A' }}>{s.name}</span>
                <span style={{ fontWeight: 700, color: '#7C3AED' }}>
                  {s.previousWeight}% ← {s.weight}% ({(s.weightDelta ?? 0) > 0 ? `+${s.weightDelta}%` : `${s.weightDelta}%`})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {rewordedIndicators.length > 0 && (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #E2E8F0', padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <Sparkles size={18} color="#0284C7" />
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
              مؤشرات معدّلة الصياغة عبر الإصدارين ({rewordedIndicators.length})
            </h4>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {rewordedIndicators.map((ind) => (
              <div key={ind.indicatorId} style={{ padding: '10px 12px', backgroundColor: '#F8FAFC', borderRadius: '8px', fontSize: '12.5px' }}>
                <div style={{ fontWeight: 800, fontFamily: 'monospace', color: '#0369A1', marginBottom: '4px' }}>{ind.code}</div>
                <div style={{ color: '#64748B', marginBottom: '2px' }}>الصياغة السابقة: {ind.previousIndicatorName}</div>
                <div style={{ color: '#0F172A', fontWeight: 700 }}>الصياغة الحالية: {ind.name}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {deprecatedIndicators.length > 0 && (
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #FDE68A', padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <Archive size={18} color="#B45309" />
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: '#92400E' }}>
              مؤشرات مستبعدة / ملغاة في الإصدار الأحدث — معزولة وفق BR-SCH-07 ({deprecatedIndicators.length})
            </h4>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {deprecatedIndicators.map((ind) => (
              <div key={ind.code} style={{ padding: '8px 10px', backgroundColor: '#FFFBEB', borderRadius: '8px', fontSize: '12.5px', display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                <div>
                  <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#B45309', marginLeft: '6px' }}>{ind.code}</span>
                  <span style={{ fontWeight: 600, color: '#0F172A' }}>{ind.name}</span>
                </div>
                <span style={{ fontSize: '12px', color: '#78350F', whiteSpace: 'nowrap' }}>
                  تقدير السابقة: {ind.previousScore}/3 (معزول عن الخصم)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
