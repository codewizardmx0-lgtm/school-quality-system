/**
 * Component: HistoricalAnalyticsTab
 * تبويب تحليلات النمو التراكمي، مسار الدورات المتعددة، مقارنة المعايير البصرية، وأبرز التحسنات والفجوات.
 */

import React, { useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  BarChart3,
  Lightbulb,
  Target,
  Paperclip,
  Calendar,
  Award,
  AlertTriangle,
} from 'lucide-react';
import type { HistoricalComparisonData } from '../../api/supervisionTypes';

interface HistoricalAnalyticsTabProps {
  data: HistoricalComparisonData;
}

export const HistoricalAnalyticsTab: React.FC<HistoricalAnalyticsTabProps> = ({ data }) => {
  const standards = data.standardsDeltas ?? [];
  const indicators = data.allIndicatorsDeltas ?? [];
  const timeline = data.cyclesTimeline ?? [];
  const stats = data.evidenceAndPlanStats;

  const topImproved = useMemo(
    () =>
      [...indicators]
        .filter((i) => i.delta > 0)
        .sort((a, b) => b.delta - a.delta || b.currentScore - a.currentScore)
        .slice(0, 6),
    [indicators]
  );

  const priorityRegressedOrGaps = useMemo(
    () =>
      [...indicators]
        .filter((i) => i.delta < 0 || i.currentScore <= 1)
        .sort((a, b) => a.delta - b.delta || a.currentScore - b.currentScore)
        .slice(0, 6),
    [indicators]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. السجل الزمني المتسلسل لجميع الدورات (Multi-Cycle Timeline) */}
      {timeline.length > 0 && (
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '14px 18px',
              borderBottom: '1px solid #E2E8F0',
              backgroundColor: '#F8FAFC',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <Calendar size={18} color="var(--brand-primary)" />
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
              المسار الزمني المتراكم عبر جميع الدورات التقييمية ({timeline.length} دورات)
            </h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '13px' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569' }}>
                  <th style={{ padding: '10px 14px' }}>الدورة التقييمية</th>
                  <th style={{ padding: '10px 14px' }}>الإصدار المعياري</th>
                  <th style={{ padding: '10px 14px' }}>حالة الملف</th>
                  <th style={{ padding: '10px 14px' }}>المعدل (من 3.0)</th>
                  <th style={{ padding: '10px 14px' }}>المعدل المئوي</th>
                  <th style={{ padding: '10px 14px' }}>الشواهد المربوطة</th>
                  <th style={{ padding: '10px 14px' }}>إجراءات التحسين</th>
                  <th style={{ padding: '10px 14px' }}>طلبات الاستكمال</th>
                </tr>
              </thead>
              <tbody>
                {timeline.map((row) => (
                  <tr key={row.evaluationId} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px 14px', fontWeight: 700, color: '#0F172A' }}>
                      {row.name} ({row.academicYear})
                    </td>
                    <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: '#475569' }}>
                      v{row.versionNo ?? '—'}
                    </td>
                    <td style={{ padding: '10px 14px' }}>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '999px',
                          backgroundColor: row.evaluationStatus === 'Completed' ? '#DCFCE7' : '#FEF3C7',
                          color: row.evaluationStatus === 'Completed' ? '#166534' : '#92400E',
                        }}
                      >
                        {row.evaluationStatus || row.status}
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', fontWeight: 800, color: 'var(--brand-primary)' }}>
                      {row.overallScore.toFixed(2)} / 3.00
                    </td>
                    <td style={{ padding: '10px 14px', fontWeight: 700, color: '#334155' }}>
                      {row.overallPercentage.toFixed(1)}%
                    </td>
                    <td style={{ padding: '10px 14px', color: '#334155' }}>{row.evidenceLinksCount} شاهد</td>
                    <td style={{ padding: '10px 14px', color: '#334155' }}>{row.improvementActionsCount} إجراء</td>
                    <td style={{ padding: '10px 14px', color: '#334155' }}>{row.completionRequestsCount} طلب</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. مقارنة الأداء البصرية للمعايير السبعة */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          padding: '18px 20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BarChart3 size={18} color="var(--brand-primary)" />
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
              المقارنة البصرية للمعايير السبعة ({data.comparedCycle?.academicYear} مقابل {data.baseCycle?.academicYear})
            </h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '12px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#64748B' }}>
              <span style={{ width: '12px', height: '8px', borderRadius: '3px', backgroundColor: '#94A3B8', display: 'inline-block' }} />
              الدورة السابقة
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--brand-primary)', fontWeight: 700 }}>
              <span style={{ width: '12px', height: '8px', borderRadius: '3px', backgroundColor: 'var(--brand-primary)', display: 'inline-block' }} />
              الدورة الحالية
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {standards.map((std) => {
            const prevPct = std.previousPercentage ?? Number(((std.previousScore / 3.0) * 100).toFixed(1));
            const currPct = std.currentPercentage ?? Number(((std.currentScore / 3.0) * 100).toFixed(1));
            return (
              <div key={std.standardId} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12.5px' }}>
                  <span style={{ fontWeight: 700, color: '#0F172A' }}>{std.name}</span>
                  <span style={{ fontWeight: 700, color: std.delta >= 0 ? '#15803D' : '#B91C1C' }}>
                    {std.previousScore.toFixed(2)} ← {std.currentScore.toFixed(2)} ({std.delta >= 0 ? `+${std.delta.toFixed(2)}` : std.delta.toFixed(2)})
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <div style={{ width: '100%', height: '8px', backgroundColor: '#F1F5F9', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, prevPct)}%`, height: '100%', backgroundColor: '#94A3B8' }} />
                  </div>
                  <div style={{ width: '100%', height: '8px', backgroundColor: '#F1F5F9', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, currPct)}%`, height: '100%', backgroundColor: 'var(--brand-primary)' }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. أبرز المؤشرات المتحسنة مقابل أبرز الفجوات والتراجعات */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '16px',
        }}
      >
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #BBF7D0', padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <Award size={18} color="#15803D" />
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: '#14532D' }}>
              أبرز القفزات ونقاط التحسن النوعي ({topImproved.length})
            </h4>
          </div>
          {topImproved.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>لا توجد مؤشرات مسجلة بتحسن رقمي موجب في هذه المقارنة.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {topImproved.map((ind) => (
                <div
                  key={ind.indicatorId}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: '#F0FDF4',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    fontSize: '12px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>
                      <span style={{ fontFamily: 'monospace', color: '#15803D', marginLeft: '6px' }}>{ind.code}</span>
                      {ind.name}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>{ind.standardName}</div>
                  </div>
                  <span style={{ fontWeight: 800, color: '#15803D', whiteSpace: 'nowrap' }}>
                    {ind.previousScore} ← {ind.currentScore} (+{ind.delta})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', border: '1px solid #FECACA', padding: '16px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <AlertTriangle size={18} color="#B91C1C" />
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: '#7F1D1D' }}>
              المؤشرات ذات الأولوية للتحسين أو المتراجعة ({priorityRegressedOrGaps.length})
            </h4>
          </div>
          {priorityRegressedOrGaps.length === 0 ? (
            <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>أداء متقدم: لا توجد مؤشرات متراجعة أو متدنية حرجة.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {priorityRegressedOrGaps.map((ind) => (
                <div
                  key={ind.indicatorId}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    backgroundColor: '#FEF2F2',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    fontSize: '12px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: '#0F172A' }}>
                      <span style={{ fontFamily: 'monospace', color: '#B91C1C', marginLeft: '6px' }}>{ind.code}</span>
                      {ind.name}
                    </div>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>
                      {ind.hasImprovementAction ? 'مغطى بخطة تحسين' : 'فجوة بحاجة لإدراج بالخطة'}
                    </div>
                  </div>
                  <span style={{ fontWeight: 800, color: '#B91C1C', whiteSpace: 'nowrap' }}>
                    {ind.previousScore} ← {ind.currentScore} ({ind.delta >= 0 ? `+${ind.delta}` : ind.delta})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4. مؤشرات الأثر والتوثيق + التوصيات الإجرائية */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px',
        }}
      >
        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#64748B' }}>
            <Target size={15} color="var(--brand-primary)" />
            <span>نسبة إنجاز خطط التحسين / الفجوات</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 900, color: '#0F172A', marginTop: '6px' }}>
            {(data.impactMetrics?.planGapsClosedPercentage ?? 0).toFixed(1)}%
          </div>
          {stats && (
            <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>
              {stats.planActionsDone} من {stats.planActionsTotal} إجراء مكتمل ({stats.indicatorsCoveredByPlans} مؤشر مغطى)
            </div>
          )}
        </div>

        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#64748B' }}>
            <Paperclip size={15} color="var(--brand-primary)" />
            <span>كثافة الشواهد الإثباتية</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 900, color: '#0F172A', marginTop: '6px' }}>
            {stats ? `${stats.previousEvidenceTotal} ← ${stats.currentEvidenceTotal}` : `${data.impactMetrics?.evidenceQualityGrowthPercentage ?? 0}%`}
          </div>
          {stats && (
            <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>
              مؤشرات موثقة بشواهد: {stats.previousIndicatorsWithEvidence} ← {stats.currentIndicatorsWithEvidence}
            </div>
          )}
        </div>

        <div style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', border: '1px solid #E2E8F0', padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#64748B' }}>
            {(data.impactMetrics?.completionRequestsReductionPercentage ?? 0) >= 0 ? (
              <TrendingUp size={15} color="#15803D" />
            ) : (
              <TrendingDown size={15} color="#B91C1C" />
            )}
            <span>أثر تقليص طلبات الاستكمال</span>
          </div>
          <div style={{ fontSize: '22px', fontWeight: 900, color: '#0F172A', marginTop: '6px' }}>
            {(data.impactMetrics?.completionRequestsReductionPercentage ?? 0).toFixed(1)}%
          </div>
          {stats && (
            <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>
              طلبات الاستكمال: {stats.previousCompletionRequests} ← {stats.currentCompletionRequests}
            </div>
          )}
        </div>
      </div>

      {data.recommendations && data.recommendations.length > 0 && (
        <div
          style={{
            backgroundColor: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderRadius: '12px',
            padding: '16px 20px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <Lightbulb size={18} color="#B45309" />
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: '#92400E' }}>
              التوصيات التشخيصية المستخلصة من المقارنة
            </h4>
          </div>
          <ul style={{ margin: 0, paddingRight: '20px', color: '#78350F', fontSize: '13px', lineHeight: 1.7 }}>
            {data.recommendations.map((rec, idx) => (
              <li key={idx}>{rec}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
