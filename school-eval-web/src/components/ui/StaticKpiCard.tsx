import React from 'react';

export interface StaticKpiCardProps {
  title: string;
  value: React.ReactNode;
  suffix?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  accentColor?: string;
  iconBgColor?: string;
  iconColor?: string;
  valueColor?: string;
  badge?: React.ReactNode;
  progressPercent?: number;
  progressColor?: string;
  borderAccentRight?: boolean;
}

/**
 * بطاقة إحصاء رقمية ساكنة بالكامل (Static KPI Card).
 * - تلتزم بقاعدة الفصل الصارم عن الأزرار والفلاتر:
 *   لا تقبل onClick، ولا تعرض مؤشر يد (cursor: default)، ولا تحوي تأثير رفع (hover lift).
 */
export const StaticKpiCard: React.FC<StaticKpiCardProps> = ({
  title,
  value,
  suffix,
  subtitle,
  icon,
  accentColor,
  iconBgColor = 'var(--brand-soft)',
  iconColor = 'var(--brand-primary)',
  valueColor = '#0F172A',
  badge,
  progressPercent,
  progressColor = 'var(--brand-primary)',
  borderAccentRight = false,
}) => {
  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '12px',
        padding: '18px 20px',
        border: '1px solid #E2E8F0',
        borderRight: borderAccentRight && accentColor ? `4px solid ${accentColor}` : '1px solid #E2E8F0',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        cursor: 'default',
        userSelect: 'text',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#64748B' }}>
          {title}
        </span>
        {icon && (
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '9px',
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
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '26px', fontWeight: 900, color: valueColor, lineHeight: 1.15 }}>
          {value}
        </span>
        {suffix && (
          <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#64748B' }}>
            {suffix}
          </span>
        )}
        {badge}
      </div>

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

      {subtitle && (
        <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '6px', lineHeight: 1.45 }}>
          {subtitle}
        </div>
      )}
    </div>
  );
};
