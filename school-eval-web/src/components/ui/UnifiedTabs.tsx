import React from 'react';

export interface UnifiedTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  badgeVariant?: 'default' | 'danger' | 'warning' | 'success';
  disabled?: boolean;
}

interface UnifiedTabsProps<T extends string = string> {
  items: Array<UnifiedTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  variant?: 'underline' | 'pill' | 'solid';
}

/**
 * مكوّن التبويبات الموحد عبر جميع البوابات الخمس.
 * النمط القياسي الافتراضي: Underline Tabs واضحة ومتميزة بصرياً عن شريط الرحلة.
 */
export function UnifiedTabs<T extends string = string>({
  items,
  activeId,
  onChange,
  size = 'md',
  fullWidth = false,
  variant = 'underline',
}: UnifiedTabsProps<T>) {
  const isSm = size === 'sm';
  const isUnderline = variant === 'underline';

  const getBadgeColors = (badgeVariant: UnifiedTabItem['badgeVariant'], isActive: boolean) => {
    if (badgeVariant === 'danger') {
      return {
        bg: isActive && variant === 'solid' ? 'rgba(255, 255, 255, 0.22)' : 'var(--sem-danger-bg)',
        color: isActive && variant === 'solid' ? '#FFFFFF' : 'var(--sem-danger-text)',
      };
    }
    if (badgeVariant === 'warning') {
      return {
        bg: isActive && variant === 'solid' ? 'rgba(255, 255, 255, 0.22)' : 'var(--sem-warning-bg)',
        color: isActive && variant === 'solid' ? '#FFFFFF' : 'var(--sem-warning-text)',
      };
    }
    if (badgeVariant === 'success') {
      return {
        bg: isActive && variant === 'solid' ? 'rgba(255, 255, 255, 0.22)' : 'var(--sem-success-bg)',
        color: isActive && variant === 'solid' ? '#FFFFFF' : 'var(--sem-success-text)',
      };
    }
    if (isActive) {
      return variant === 'solid'
        ? { bg: 'rgba(255, 255, 255, 0.22)', color: '#FFFFFF' }
        : { bg: 'var(--brand-soft-hover)', color: 'var(--brand-text)' };
    }
    return { bg: 'var(--surface-border-light)', color: 'var(--text-secondary)' };
  };

  return (
    <div
      className="hide-scrollbar"
      role="tablist"
      style={
        isUnderline
          ? {
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              borderBottom: '2px solid var(--surface-border-light)',
              overflowX: 'auto',
              overflowY: 'hidden',
              WebkitOverflowScrolling: 'touch',
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box',
              backgroundColor: 'transparent',
            }
          : {
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: isSm ? '4px' : '5px',
              backgroundColor: 'var(--surface-muted)',
              border: '1px solid var(--surface-border-light)',
              borderRadius: '9999px',
              overflowX: 'auto',
              overflowY: 'hidden',
              WebkitOverflowScrolling: 'touch',
              width: fullWidth ? '100%' : 'fit-content',
              maxWidth: '100%',
              boxSizing: 'border-box',
            }
      }
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        const badgeStyle = item.badge !== undefined ? getBadgeColors(item.badgeVariant, isActive) : null;

        const activeBg = variant === 'solid' ? 'var(--brand-primary)' : isUnderline ? 'transparent' : 'var(--surface-card)';
        const activeColor = variant === 'solid' ? '#FFFFFF' : 'var(--brand-text)';
        const activeBorder = variant === 'solid' ? '1px solid var(--brand-primary)' : '1px solid var(--brand-border)';
        const activeShadow = variant === 'solid' ? 'var(--brand-glow)' : isUnderline ? 'none' : '0 2px 6px rgba(15, 23, 42, 0.08)';

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={item.disabled}
            onClick={() => !item.disabled && onChange(item.id)}
            style={
              isUnderline
                ? {
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: isSm ? '5px' : '7px',
                    padding: isSm ? '8px 14px' : '10px 18px',
                    borderTop: 'none',
                    borderLeft: 'none',
                    borderRight: 'none',
                    borderBottom: isActive ? '2.5px solid var(--brand-primary)' : '2.5px solid transparent',
                    marginBottom: '-2px',
                    backgroundColor: 'transparent',
                    color: isActive ? 'var(--brand-text)' : 'var(--text-muted)',
                    fontSize: isSm ? '12.5px' : '13px',
                    fontWeight: isActive ? 800 : 600,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    flex: fullWidth ? '1 0 auto' : undefined,
                    cursor: item.disabled ? 'not-allowed' : 'pointer',
                    opacity: item.disabled ? 0.5 : 1,
                    transition: 'all 0.15s ease',
                  }
                : {
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: isSm ? '5px' : '6px',
                    padding: isSm ? '6px 12px' : '8px 14px',
                    borderRadius: '9999px',
                    border: isActive ? activeBorder : '1px solid transparent',
                    backgroundColor: isActive ? activeBg : 'transparent',
                    color: isActive ? activeColor : 'var(--text-muted)',
                    fontSize: isSm ? '12px' : '12.5px',
                    fontWeight: isActive ? 800 : 600,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    flex: fullWidth ? '1 0 auto' : undefined,
                    cursor: item.disabled ? 'not-allowed' : 'pointer',
                    opacity: item.disabled ? 0.5 : 1,
                    boxShadow: isActive ? activeShadow : 'none',
                    transition: 'all 0.16s ease',
                  }
            }
          >
            {item.icon && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  color: isActive
                    ? variant === 'solid'
                      ? '#FFFFFF'
                      : 'var(--brand-primary)'
                    : '#64748B',
                }}
              >
                {item.icon}
              </span>
            )}
            <span>{item.label}</span>
            {item.badge !== undefined && badgeStyle && (
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '1px 7px',
                  borderRadius: '9999px',
                  backgroundColor: badgeStyle.bg,
                  color: badgeStyle.color,
                  lineHeight: 1.4,
                }}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
