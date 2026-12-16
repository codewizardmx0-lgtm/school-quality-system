import React from 'react';
import { ArrowLeft } from 'lucide-react';

export interface InteractiveActionCardProps {
  title: string;
  value: React.ReactNode;
  suffix?: string;
  description?: string;
  icon: React.ReactNode;
  iconBgColor?: string;
  iconColor?: string;
  valueColor?: string;
  accentTextColor?: string;
  progressPercent?: number;
  progressColor?: string;
  actionLabel: string;
  onClick: () => void;
  ariaLabel?: string;
}

/**
 * بطاقة انتقال تفاعلية قياسية (Interactive Drill-down / Action Card).
 * - تميزها دلالة تفاعلية موحدة: مؤشر يد صريح، إطار وإبراز عند التحويم، وتذييل إجرائي بالسهم (←).
 */
export const InteractiveActionCard: React.FC<InteractiveActionCardProps> = ({
  title,
  value,
  suffix,
  description,
  icon,
  iconBgColor = 'var(--brand-soft)',
  iconColor = 'var(--brand-primary)',
  valueColor = '#0F172A',
  accentTextColor = 'var(--brand-primary)',
  progressPercent,
  progressColor = 'var(--brand-primary)',
  actionLabel,
  onClick,
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || `${title} — ${actionLabel}`}
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '14px',
        padding: '18px 20px',
        border: '1px solid #E2E8F0',
        borderBottom: '3px solid var(--brand-border)',
        cursor: 'pointer',
        transition: 'transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        textAlign: 'right',
        width: '100%',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.borderColor = 'var(--brand-primary)';
        e.currentTarget.style.boxShadow = '0 8px 20px rgba(15, 23, 42, 0.08)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.borderColor = '#E2E8F0';
        e.currentTarget.style.borderBottom = '3px solid var(--brand-border)';
        e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.05)';
      }}
    >
      <div style={{ width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>
            {title}
          </span>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: iconBgColor,
              color: iconColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {icon}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '30px', fontWeight: 900, color: valueColor, letterSpacing: '-0.5px', lineHeight: 1.1 }}>
            {value}
          </span>
          {suffix && (
            <span style={{ fontSize: '12.5px', color: accentTextColor, fontWeight: 700 }}>
              {suffix}
            </span>
          )}
        </div>

        {description && (
          <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '6px', lineHeight: 1.45 }}>
            {description}
          </div>
        )}

        {typeof progressPercent === 'number' && (
          <div
            style={{
              height: '6px',
              backgroundColor: '#F1F5F9',
              borderRadius: '4px',
              overflow: 'hidden',
              marginTop: '10px',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${Math.max(0, Math.min(100, progressPercent))}%`,
                backgroundColor: progressColor,
                borderRadius: '4px',
              }}
            />
          </div>
        )}
      </div>

      {/* Explicit Action Cue Footer */}
      <div
        style={{
          marginTop: '14px',
          paddingTop: '10px',
          borderTop: '1px dashed #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          fontSize: '12px',
          fontWeight: 800,
          color: 'var(--brand-primary)',
        }}
      >
        <span>{actionLabel}</span>
        <ArrowLeft size={14} />
      </div>
    </button>
  );
};
