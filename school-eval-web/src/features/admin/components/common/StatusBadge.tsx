import React from 'react';

type BadgeVariant = 'active' | 'disabled' | 'warning' | 'info' | 'school' | 'ministry' | 'system' | 'verified' | 'blocked' | 'normal' | 'sensitive' | 'breach' | 'completed' | 'failed' | 'in_progress' | 'linked' | 'unlinked';

interface StatusBadgeProps {
  variant: BadgeVariant;
  label: string;
  size?: 'sm' | 'md';
}

const VARIANT_STYLES: Record<BadgeVariant, { bg: string; text: string; border: string; dot?: string }> = {
  active:      { bg: 'var(--sem-success-bg)', text: 'var(--sem-success-text)', border: 'var(--sem-success-border)', dot: 'var(--sem-success-icon)' },
  disabled:    { bg: 'var(--sem-danger-bg)',  text: 'var(--sem-danger-text)',  border: 'var(--sem-danger-border)',  dot: 'var(--sem-danger-icon)' },
  warning:     { bg: 'var(--sem-warning-bg)', text: 'var(--sem-warning-text)', border: 'var(--sem-warning-border)', dot: 'var(--sem-warning-icon)' },
  info:        { bg: 'var(--sem-info-bg)',    text: 'var(--sem-info-text)',    border: 'var(--sem-info-border)',    dot: 'var(--sem-info-icon)' },
  school:      { bg: 'var(--brand-soft)',     text: 'var(--brand-text)',       border: 'var(--brand-border)' },
  ministry:    { bg: '#F1F5F9',               text: '#334155',                 border: '#CBD5E1' },
  system:      { bg: 'var(--sem-warning-bg)', text: 'var(--sem-warning-text)', border: 'var(--sem-warning-border)' },
  verified:    { bg: 'var(--sem-success-bg)', text: 'var(--sem-success-text)', border: 'var(--sem-success-border)' },
  blocked:     { bg: 'var(--sem-danger-bg)',  text: 'var(--sem-danger-text)',  border: 'var(--sem-danger-border)' },
  normal:      { bg: 'var(--sem-info-bg)',    text: 'var(--sem-info-text)',    border: 'var(--sem-info-border)' },
  sensitive:   { bg: 'var(--sem-warning-bg)', text: 'var(--sem-warning-text)', border: 'var(--sem-warning-border)' },
  breach:      { bg: 'var(--sem-danger-bg)',  text: 'var(--sem-danger-text)',  border: 'var(--sem-danger-border)' },
  completed:   { bg: 'var(--sem-success-bg)', text: 'var(--sem-success-text)', border: 'var(--sem-success-border)' },
  failed:      { bg: 'var(--sem-danger-bg)',  text: 'var(--sem-danger-text)',  border: 'var(--sem-danger-border)' },
  in_progress: { bg: 'var(--brand-soft)',     text: 'var(--brand-text)',       border: 'var(--brand-border)' },
  linked:      { bg: 'var(--sem-success-bg)', text: 'var(--sem-success-text)', border: 'var(--sem-success-border)' },
  unlinked:    { bg: 'var(--sem-danger-bg)',  text: 'var(--sem-danger-text)',  border: 'var(--sem-danger-border)' },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ variant, label, size = 'sm' }) => {
  const styles = VARIANT_STYLES[variant] || VARIANT_STYLES.info;
  const padding = size === 'sm' ? '2px 8px' : '4px 12px';
  const fontSize = size === 'sm' ? '0.7rem' : '0.75rem';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding,
        fontSize,
        fontWeight: 600,
        borderRadius: '9999px',
        backgroundColor: styles.bg,
        color: styles.text,
        border: `1px solid ${styles.border}`,
        whiteSpace: 'nowrap',
        letterSpacing: '0.01em',
      }}
    >
      {styles.dot && (
        <span
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            backgroundColor: styles.dot,
            flexShrink: 0,
          }}
        />
      )}
      {label}
    </span>
  );
};