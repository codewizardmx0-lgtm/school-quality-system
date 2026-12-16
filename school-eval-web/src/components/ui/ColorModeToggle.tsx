import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useColorMode } from '../../contexts/ThemeContext';

interface ColorModeToggleProps {
  compact?: boolean;
}

/**
 * زر سريع لتبديل وضع السطوع (فاتح / داكن) متزامن مع ThemeContext و ProfileModal.
 */
export const ColorModeToggle: React.FC<ColorModeToggleProps> = ({ compact = false }) => {
  const { colorMode, toggleColorMode } = useColorMode();
  const isDark = colorMode === 'dark';

  return (
    <button
      type="button"
      onClick={toggleColorMode}
      aria-label={isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
      aria-pressed={isDark}
      title={isDark ? 'الوضع الفاتح (Light Mode)' : 'الوضع الداكن (Dark Mode)'}
      style={{
        width: compact ? '34px' : '38px',
        height: compact ? '34px' : '38px',
        borderRadius: '10px',
        backgroundColor: 'var(--surface-subtle)',
        border: '1px solid var(--surface-border-light)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        color: isDark ? '#FBBF24' : 'var(--text-muted)',
        transition: 'all 0.15s ease',
        flexShrink: 0,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = 'var(--brand-soft)';
        e.currentTarget.style.color = isDark ? '#FDE68A' : 'var(--brand-primary)';
        e.currentTarget.style.borderColor = 'var(--brand-border)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = 'var(--surface-subtle)';
        e.currentTarget.style.color = isDark ? '#FBBF24' : 'var(--text-muted)';
        e.currentTarget.style.borderColor = 'var(--surface-border-light)';
      }}
    >
      {isDark ? <Sun size={compact ? 16 : 18} /> : <Moon size={compact ? 16 : 18} />}
    </button>
  );
};
