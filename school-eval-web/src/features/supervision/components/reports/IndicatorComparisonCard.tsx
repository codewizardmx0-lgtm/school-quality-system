/**
 * Component: IndicatorComparisonCard
 * بطاقة مقارنة تفصيلية لمؤشر واحد بين الدورة السابقة والدورة الحالية:
 * الواصف المعياري، مبرر المقيم، الشواهد المرفقة، أدوات التحقق، وتغطية خطط التحسين.
 */

import React from 'react';
import {
  FileText,
  Paperclip,
  Wrench,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Layers,
} from 'lucide-react';
import type { HistoricalIndicatorDelta } from '../../api/supervisionTypes';

interface IndicatorComparisonCardProps {
  indicator: HistoricalIndicatorDelta;
  baseCycleLabel: string;
  comparedCycleLabel: string;
  compact?: boolean;
  onOpenImprovementPlan?: () => void;
  onOpenRubric?: () => void;
}

const getScorePalette = (score: number) => {
  if (score >= 3) {
    return { bg: '#DCFCE7', text: '#166534', border: '#86EFAC' };
  }
  if (score === 2) {
    return { bg: '#DBEAFE', text: '#1E40AF', border: '#93C5FD' };
  }
  if (score === 1) {
    return { bg: '#FEF3C7', text: '#92400E', border: '#FDE68A' };
  }
  return { bg: '#FEE2E2', text: '#991B1B', border: '#FCA5A5' };
};

export const IndicatorComparisonCard: React.FC<IndicatorComparisonCardProps> = ({
  indicator,
  baseCycleLabel,
  comparedCycleLabel,
  compact = false,
  onOpenImprovementPlan,
  onOpenRubric,
}) => {
  const prevPalette = getScorePalette(indicator.previousScore);
  const currPalette = getScorePalette(indicator.currentScore);
  const prevDocs = indicator.previousEvidenceDocs ?? [];
  const currDocs = indicator.currentEvidenceDocs ?? [];
  const tools = indicator.verificationTools ?? [];

  return (
    <div
      style={{
        backgroundColor: '#F8FAFC',
        border: '1px solid #E2E8F0',
        borderRadius: '10px',
        padding: compact ? '12px 14px' : '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      {/* شريط الميتاداتا والأوسمة المعيارية */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {indicator.standardName && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 600,
                color: '#475569',
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                padding: '3px 8px',
                borderRadius: '6px',
              }}
            >
              <Layers size={12} />
              <span>
                {indicator.standardName}
                {indicator.subStandardName ? ` ← ${indicator.subStandardName}` : ''}
              </span>
            </span>
          )}

          {typeof indicator.weight === 'number' && indicator.weight > 0 && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#334155',
                backgroundColor: '#E2E8F0',
                padding: '3px 8px',
                borderRadius: '6px',
              }}
            >
              الوزن: {indicator.weight}%
            </span>
          )}

          {indicator.hasImprovementAction && indicator.improvementPlanInfo ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#065F46',
                backgroundColor: '#D1FAE5',
                border: '1px solid #6EE7B7',
                padding: '3px 8px',
                borderRadius: '6px',
              }}
            >
              <CheckCircle2 size={12} />
              <span>
                مغطى بخطة التحسين ({indicator.improvementPlanInfo.completedActionsCount}/
                {indicator.improvementPlanInfo.actionsCount} إجراء)
              </span>
            </span>
          ) : indicator.currentScore <= 1 ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#92400E',
                backgroundColor: '#FEF3C7',
                border: '1px solid #FDE68A',
                padding: '3px 8px',
                borderRadius: '6px',
              }}
            >
              <AlertTriangle size={12} />
              <span>فجوة غير مغطاة بإجراء تحسين</span>
            </span>
          ) : null}

          {indicator.isIndicatorTextChanged && indicator.previousIndicatorName && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#1E40AF',
                backgroundColor: '#DBEAFE',
                border: '1px solid #93C5FD',
                padding: '3px 8px',
                borderRadius: '6px',
              }}
            >
              <Sparkles size={12} />
              <span>صياغة سابقة: {indicator.previousIndicatorName}</span>
            </span>
          )}
        </div>

        {(onOpenImprovementPlan || onOpenRubric) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {onOpenRubric && (
              <button
                type="button"
                onClick={onOpenRubric}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#334155',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <ExternalLink size={12} />
                <span>الاستمارة</span>
              </button>
            )}
            {onOpenImprovementPlan && (
              <button
                type="button"
                onClick={onOpenImprovementPlan}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--brand-border)',
                  backgroundColor: 'var(--brand-soft)',
                  color: 'var(--brand-primary)',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <ExternalLink size={12} />
                <span>خطة التحسين</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* مقارنة كيف كان في الدورة السابقة ← كيف أصبح في الدورة الحالية */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '12px',
        }}
      >
        {/* عمود الدورة السابقة */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748B' }}>
              كيف كان — {comparedCycleLabel}
            </span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: '999px',
                backgroundColor: indicator.trend === 'new' ? '#F1F5F9' : prevPalette.bg,
                color: indicator.trend === 'new' ? '#475569' : prevPalette.text,
                border: `1px solid ${indicator.trend === 'new' ? '#CBD5E1' : prevPalette.border}`,
              }}
            >
              {indicator.trend === 'new'
                ? 'مستحدث — غير مقيم سابقاً'
                : `${indicator.previousScore}/3${indicator.previousScoreLabel ? ` — ${indicator.previousScoreLabel}` : ''}`}
            </span>
          </div>

          {indicator.trend !== 'new' && (
            <>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569', marginBottom: '2px' }}>
                  الواصف المعياري المختار:
                </div>
                <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.55 }}>
                  {indicator.previousDescriptor || 'لم يُسجّل نص واصف تفصيلي لهذه الدرجة.'}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569', marginBottom: '2px' }}>
                  مبرر المقيم والملاحظات:
                </div>
                <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.55 }}>
                  {indicator.previousJustification || 'لا توجد ملاحظة نصية مسجلة في الدورة السابقة.'}
                </div>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#475569',
                    marginBottom: '4px',
                  }}
                >
                  <Paperclip size={12} />
                  <span>الشواهد المرتبطة ({indicator.previousEvidenceCount ?? prevDocs.length}):</span>
                </div>
                {prevDocs.length > 0 ? (
                  <ul style={{ margin: 0, paddingRight: '16px', fontSize: '11px', color: '#475569' }}>
                    {prevDocs.map((doc, idx) => (
                      <li key={idx} style={{ marginBottom: '2px' }}>
                        <span style={{ fontWeight: 600 }}>{doc.title}</span>
                        {doc.documentType ? ` (${doc.documentType})` : ''}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span style={{ fontSize: '11px', color: '#94A3B8' }}>لا توجد شواهد مرفقة مسجلة.</span>
                )}
              </div>
            </>
          )}
        </div>

        {/* عمود الدورة الحالية */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid var(--brand-border)',
            borderRadius: '8px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--brand-primary)' }}>
              كيف أصبح — {baseCycleLabel}
            </span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: '999px',
                backgroundColor: currPalette.bg,
                color: currPalette.text,
                border: `1px solid ${currPalette.border}`,
              }}
            >
              {indicator.currentScore}/3
              {indicator.currentScoreLabel ? ` — ${indicator.currentScoreLabel}` : ''}
            </span>
          </div>

          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#334155', marginBottom: '2px' }}>
              الواصف المعياري المختار:
            </div>
            <div style={{ fontSize: '12px', color: '#0F172A', lineHeight: 1.55 }}>
              {indicator.currentDescriptor || 'لم يُسجّل نص واصف تفصيلي لهذه الدرجة.'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#334155', marginBottom: '2px' }}>
              مبرر المقيم والملاحظات:
            </div>
            <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.55 }}>
              {indicator.currentJustification || 'لا توجد ملاحظة نصية مسجلة في الدورة الحالية.'}
            </div>
          </div>

          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 700,
                color: '#334155',
                marginBottom: '4px',
              }}
            >
              <Paperclip size={12} />
              <span>
                الشواهد المرتبطة ({indicator.currentEvidenceCount ?? currDocs.length}
                {typeof indicator.requiredEvidenceCount === 'number' && indicator.requiredEvidenceCount > 0
                  ? ` / المطلوب إلزامياً: ${indicator.requiredEvidenceCount}`
                  : ''}
                ):
              </span>
            </div>
            {currDocs.length > 0 ? (
              <ul style={{ margin: 0, paddingRight: '16px', fontSize: '11px', color: '#334155' }}>
                {currDocs.map((doc, idx) => (
                  <li key={idx} style={{ marginBottom: '2px' }}>
                    <span style={{ fontWeight: 600 }}>{doc.title}</span>
                    {doc.documentType ? ` (${doc.documentType})` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <span style={{ fontSize: '11px', color: '#94A3B8' }}>لا توجد شواهد مرفقة مسجلة.</span>
            )}
          </div>
        </div>
      </div>

      {/* أدوات التحقق المعتمدة */}
      {tools.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexWrap: 'wrap',
            paddingTop: '4px',
            borderTop: '1px dashed #E2E8F0',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 700,
              color: '#475569',
            }}
          >
            <Wrench size={12} />
            <span>أدوات التحقق المعتمدة:</span>
          </span>
          {tools.map((tool, idx) => (
            <span
              key={idx}
              style={{
                fontSize: '11px',
                fontWeight: 600,
                color: '#334155',
                backgroundColor: '#FFFFFF',
                border: '1px solid #CBD5E1',
                padding: '2px 8px',
                borderRadius: '999px',
              }}
            >
              <FileText size={10} style={{ display: 'inline', marginLeft: '4px', verticalAlign: 'middle' }} />
              {tool}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
