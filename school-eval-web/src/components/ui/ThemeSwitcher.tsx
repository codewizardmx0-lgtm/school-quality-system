import React from 'react';
import { Check } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

interface ThemeSwitcherProps {
  compact?: boolean;
}

/**
 * مبدّل الثيم الثلاثي الموحد (الزمردي الحكومي، الأزرق الملكي، البني الترابي).
 * يظهر في الشريط العلوي لجميع البوابات الخمس بتنسيق كبسولة مرنة.
 */
export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ compact = false }) => {
  const { theme, setTheme, themes } = useTheme();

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
        backgroundColor: '#F8FAFC',
        border: '1px solid #E2E8F0',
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
};
