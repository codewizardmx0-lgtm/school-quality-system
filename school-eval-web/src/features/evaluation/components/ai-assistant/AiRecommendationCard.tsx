import React from 'react';
import type { AiInitiative, AiRecommendationStatus } from '../../api/evaluationTypes';
import {
  extractIndicatorCodesFromText,
  splitDescriptionAndImpactMetric,
} from '../../utils/aiRecommendationUtils';
import { Target, Edit3, EyeOff, ArrowLeft, MessageSquare } from 'lucide-react';

interface AiRecommendationCardProps {
  initiative: AiInitiative;
  onUpdateStatus: (id: number, status: AiRecommendationStatus) => Promise<void>;
  onOpenEditModal: (initiative: AiInitiative) => void;
  onOpenTransferModal: (initiative: AiInitiative) => void;
  readOnly?: boolean;
}

export const AiRecommendationCard: React.FC<AiRecommendationCardProps> = ({
  initiative,
  onUpdateStatus,
  onOpenEditModal,
  onOpenTransferModal,
  readOnly = false,
}) => {
  const isAccepted = initiative.status === 'Accepted';
  const isIgnored = initiative.status === 'Ignored';
  const { operationalDescription, impactMetric } = splitDescriptionAndImpactMetric(initiative.description);
  const indicatorCodes = extractIndicatorCodesFromText(`${initiative.title} ${initiative.description}`);

  return (
    <div
      style={{
        backgroundColor: 'var(--surface-card)',
        borderRadius: '14px',
        border: isAccepted
          ? '1.5px solid var(--brand-primary)'
          : isIgnored
            ? '1px dashed var(--surface-border-strong)'
            : '1px solid var(--surface-border)',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '14px',
        opacity: isIgnored ? 0.62 : 1,
        transition: 'all 0.2s',
        boxShadow: isAccepted ? 'var(--brand-glow)' : 'var(--shadow-card)',
      }}
    >
      <div>
        {/* Top Badges */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '6px',
            marginBottom: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '8px',
                backgroundColor: initiative.priority === 'High' ? 'var(--sem-danger-bg)' : 'var(--brand-soft)',
                color: initiative.priority === 'High' ? 'var(--sem-danger-text)' : 'var(--brand-text)',
                border: `1px solid ${initiative.priority === 'High' ? 'var(--sem-danger-border)' : 'var(--brand-border)'}`,
              }}
            >
              أولوية {initiative.priority === 'High' ? 'عالية' : initiative.priority === 'Low' ? 'منخفضة' : 'متوسطة'}
            </span>

            {indicatorCodes.map((code) => (
              <span
                key={code}
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  fontFamily: 'monospace',
                  padding: '2px 7px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--sem-info-bg)',
                  color: 'var(--sem-info-text)',
                  border: '1px solid var(--sem-info-border)',
                }}
              >
                <bdi dir="ltr">{code}</bdi>
              </span>
            ))}
          </div>

          <span
            style={{
              fontSize: '11.5px',
              fontWeight: 700,
              padding: '3px 10px',
              borderRadius: '12px',
              backgroundColor:
                initiative.status === 'Accepted' || initiative.status === 'Modified'
                  ? 'var(--brand-soft)'
                  : initiative.status === 'Ignored'
                    ? 'var(--surface-muted)'
                    : 'var(--sem-warning-bg)',
              color:
                initiative.status === 'Accepted' || initiative.status === 'Modified'
                  ? 'var(--brand-text)'
                  : initiative.status === 'Ignored'
                    ? 'var(--text-muted)'
                    : 'var(--sem-warning-text)',
            }}
          >
            {initiative.status === 'Accepted'
              ? 'مُدرجة بالخطة'
              : initiative.status === 'Modified'
                ? 'معدلة بشرياً'
                : initiative.status === 'Ignored'
                  ? 'مستبعدة'
                  : 'قيد المراجعة'}
          </span>
        </div>

        {/* Title & Operational Description */}
        <h4 style={{ fontSize: '14.5px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px 0', lineHeight: 1.45 }}>
          {initiative.title}
        </h4>
        <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
          {operationalDescription}
        </p>

        {/* Dedicated Impact Metric Highlight Box */}
        {impactMetric && (
          <div
            style={{
              marginTop: '10px',
              padding: '8px 11px',
              borderRadius: '9px',
              backgroundColor: 'var(--brand-soft)',
              border: '1px solid var(--brand-border)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '7px',
              fontSize: '12px',
              color: 'var(--brand-text)',
              lineHeight: 1.5,
            }}
          >
            <Target size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>مؤشر قياس الأثر: </strong>
              <span>{impactMetric}</span>
            </div>
          </div>
        )}

        {/* Human Modifications Note */}
        {initiative.humanModifications && (
          <div
            style={{
              marginTop: '8px',
              padding: '6px 10px',
              borderRadius: '8px',
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--surface-border)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11.5px',
              color: 'var(--text-muted)',
            }}
          >
            <MessageSquare size={12} style={{ flexShrink: 0 }} />
            <span>{initiative.humanModifications}</span>
          </div>
        )}
      </div>

      {/* Action Footer */}
      {!readOnly && (
        <div
          style={{
            paddingTop: '12px',
            borderTop: '1px solid var(--surface-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => onOpenEditModal(initiative)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--surface-border-strong)',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
              title="تعديل كافة عناصر المبادرة وتوثيق التعديل البشري"
            >
              <Edit3 size={13} />
              <span>تعديل المبادرة</span>
            </button>

            <button
              type="button"
              onClick={() => void onUpdateStatus(initiative.id, isIgnored ? 'PendingReview' : 'Ignored')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text-muted)',
                border: '1px solid var(--surface-border)',
                fontSize: '11.5px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
              title={isIgnored ? 'استعادة التوصية' : 'استبعاد التوصية من الخطة'}
            >
              <EyeOff size={13} />
              <span>{isIgnored ? 'استعادة' : 'استبعاد'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenTransferModal(initiative)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              backgroundColor: isAccepted ? 'var(--brand-soft)' : 'var(--brand-primary)',
              color: isAccepted ? 'var(--brand-text)' : '#FFFFFF',
              border: isAccepted ? '1px solid var(--brand-border)' : 'none',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: isAccepted ? 'none' : 'var(--brand-glow)',
            }}
            title="تبني المبادرة وتخصيصها كإجراء تنفيذي بالخطة"
          >
            <Target size={14} />
            <span>{isAccepted ? 'إعادة الإدراج بالخطة' : 'تبنّي وإدراج في الخطة'}</span>
            <ArrowLeft size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
