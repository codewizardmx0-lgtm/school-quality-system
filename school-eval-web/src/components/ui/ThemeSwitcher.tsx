import React from 'react';
import { Check } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

interface ThemeSwitcherProps {
  compact?: boolean;
  variant?: 'pills' | 'cards';
}

/**
 * مبدّل الثيم الثلاثي الموحد (الزمردي الحكومي، الأزرق الملكي، البني الترابي).
 * يُعرض داخل قسم «تفضيلات الواجهة» في نافذة الملف الشخصي (cards) مع دعم التحديث الفوري والحفظ في الباك إند.
 */
export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  compact = false,
  variant = 'cards',
}) => {
  const { theme, setTheme, themes, isSaving } = useTheme();

  if (variant === 'pills') {
    return (
      <div
        role="group"
        aria-label="تبديل المظهر اللوني للمنصة"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: compact ? '5px' : '6px',
          padding: compact ? '4px 7px' : '5px 9px',
          borderRadius: '9999px',
          backgroundColor: 'var(--surface-subtle)',
          border: '1px solid var(--surface-border-light)',
          boxShadow: 'inset 0 1px 2px rgba(15, 23, 42, 0.04)',
          flexShrink: 0,
        }}
      >
        {themes.map((item) => {
          const isActive = theme === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTheme(item.id)}
              aria-label={`اختيار مظهر ${item.label}`}
              aria-pressed={isActive}
              title={`المظهر: ${item.label}`}
              style={{
                width: compact ? '18px' : '20px',
                height: compact ? '18px' : '20px',
                borderRadius: '9999px',
                backgroundColor: item.swatch,
                border: isActive ? '2px solid #FFFFFF' : '2px solid transparent',
                outline: isActive ? `2px solid ${item.swatch}` : 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
                cursor: 'pointer',
                transform: isActive ? 'scale(1.08)' : 'scale(1)',
                transition: 'transform 0.16s ease, outline-color 0.16s ease, box-shadow 0.16s ease',
                boxShadow: isActive ? '0 2px 6px rgba(15, 23, 42, 0.22)' : '0 1px 2px rgba(15, 23, 42, 0.12)',
              }}
            >
              {isActive && <Check size={compact ? 10 : 11} color="#FFFFFF" strokeWidth={3} />}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="الهوية اللونية للمنصة"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        gap: '10px',
      }}
    >
      {themes.map((item) => {
        const isActive = theme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setTheme(item.id)}
            disabled={isSaving && isActive}
            style={{
              padding: '12px 10px',
              borderRadius: '12px',
              border: isActive ? `2px solid ${item.swatch}` : '1.5px solid var(--surface-border-light)',
              backgroundColor: isActive ? 'var(--brand-soft)' : 'var(--surface-card)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: 'pointer',
              transition: 'all 0.16s ease',
              boxShadow: isActive ? '0 4px 12px rgba(15, 23, 42, 0.08)' : 'none',
            }}
          >
            <span
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '9999px',
                backgroundColor: item.swatch,
                border: '2px solid #FFFFFF',
                outline: isActive ? `2px solid ${item.swatch}` : '1px solid rgba(15, 23, 42, 0.14)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.18)',
              }}
            >
              {isActive && <Check size={13} color="#FFFFFF" strokeWidth={3} />}
            </span>
            <span
              style={{
                fontSize: '12px',
                fontWeight: isActive ? 800 : 600,
                color: isActive ? 'var(--brand-text)' : '#475569',
                textAlign: 'center',
                lineHeight: 1.3,
              }}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
};
