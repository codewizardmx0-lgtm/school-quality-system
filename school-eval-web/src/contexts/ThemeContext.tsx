import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../features/auth/AuthContext';
import type { BrandThemeId, User, ApiResponse } from '../features/auth/types';
import { usersApi } from '../features/admin/api/usersApi';

export type { BrandThemeId };
export type ColorMode = 'light' | 'dark';

export interface ThemeMeta {
  id: BrandThemeId;
  label: string;
  swatch: string;
  accent: string;
}

export const BRAND_THEMES: ThemeMeta[] = [
  { id: 'emerald', label: 'الزمردي الحكومي', swatch: '#0F5C4D', accent: '#34D399' },
  { id: 'royal', label: 'الأزرق الملكي', swatch: '#163A6B', accent: '#60A5FA' },
  { id: 'amber-brown', label: 'البني الترابي الدافئ', swatch: '#6B4423', accent: '#F59E0B' },
];

const GLOBAL_THEME_STORAGE_KEY = 'app_brand_theme';
const USER_THEME_PREFIX = 'app_brand_theme_user_';
const COLOR_MODE_STORAGE_KEY = 'app_theme';

export function isValidColorMode(value: unknown): value is ColorMode {
  return value === 'light' || value === 'dark';
}

export function isValidBrandTheme(value: unknown): value is BrandThemeId {
  return value === 'emerald' || value === 'royal' || value === 'amber-brown';
}

export function getSmartDefaultTheme(user: User | null): BrandThemeId {
  if (!user) return 'emerald';

  const roleNames = (user.roles || []).map((r) => r.roleName);
  if (roleNames.includes('ministry_standards_manager')) {
    return 'amber-brown';
  }
  if (roleNames.includes('ministry_supervisor')) {
    return 'royal';
  }
  if (
    roleNames.includes('school_evaluator') ||
    roleNames.includes('school_principal') ||
    user.userType === 'school'
  ) {
    return 'emerald';
  }
  return 'emerald';
}

function applyThemeToDom(themeId: BrandThemeId) {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-brand-theme', themeId);
  }
}

function applyColorModeToDom(mode: ColorMode) {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', mode);
    document.documentElement.style.colorScheme = mode;
  }
}

interface ThemeContextValue {
  theme: BrandThemeId;
  setTheme: (themeId: BrandThemeId) => void;
  themes: ThemeMeta[];
  isSaving: boolean;
  colorMode: ColorMode;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const manualSelectionInFlight = useRef(false);

  const [theme, setThemeState] = useState<BrandThemeId>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(GLOBAL_THEME_STORAGE_KEY);
      if (isValidBrandTheme(saved)) {
        applyThemeToDom(saved);
        return saved;
      }
    }
    applyThemeToDom('emerald');
    return 'emerald';
  });

  const [colorMode, setColorModeState] = useState<ColorMode>(() => {
    if (typeof window !== 'undefined') {
      const savedMode = localStorage.getItem(COLOR_MODE_STORAGE_KEY);
      if (isValidColorMode(savedMode)) {
        applyColorModeToDom(savedMode);
        return savedMode;
      }
    }
    applyColorModeToDom('light');
    return 'light';
  });

  // تطبيق فوري على عنصر الجذر عند أي تغيير
  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    applyColorModeToDom(colorMode);
  }, [colorMode]);

  const setColorMode = useCallback((nextMode: ColorMode) => {
    if (!isValidColorMode(nextMode)) return;
    setColorModeState(nextMode);
    applyColorModeToDom(nextMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(COLOR_MODE_STORAGE_KEY, nextMode);
    }
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorMode(colorMode === 'dark' ? 'light' : 'dark');
  }, [colorMode, setColorMode]);

  // مزامنة الثيم عند تحميل بيانات المستخدم أو تبديله
  useEffect(() => {
    if (!user || manualSelectionInFlight.current) return;

    const userKey = `${USER_THEME_PREFIX}${user.userId}`;
    let resolved: BrandThemeId;

    if (isValidBrandTheme(user.preferredTheme)) {
      resolved = user.preferredTheme;
    } else {
      const localUserTheme = typeof window !== 'undefined' ? localStorage.getItem(userKey) : null;
      resolved = isValidBrandTheme(localUserTheme)
        ? localUserTheme
        : getSmartDefaultTheme(user);
    }

    setThemeState(resolved);
    applyThemeToDom(resolved);
    if (typeof window !== 'undefined') {
      localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, resolved);
      localStorage.setItem(userKey, resolved);
    }
  }, [user?.userId, user?.preferredTheme]);

  const setTheme = useCallback(
    (nextTheme: BrandThemeId) => {
      if (!isValidBrandTheme(nextTheme)) return;

      manualSelectionInFlight.current = true;
      setThemeState(nextTheme);
      applyThemeToDom(nextTheme);

      if (typeof window !== 'undefined') {
        localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, nextTheme);
        if (user?.userId) {
          localStorage.setItem(`${USER_THEME_PREFIX}${user.userId}`, nextTheme);
        }
      }

      if (isAuthenticated && user) {
        setIsSaving(true);
        usersApi
          .updateTheme(nextTheme)
          .then((res) => {
            if (res?.data) {
              queryClient.setQueriesData<ApiResponse<User>>(
                { queryKey: ['auth', 'me'] },
                (old) =>
                  old
                    ? {
                        ...old,
                        data: old.data ? { ...old.data, preferredTheme: nextTheme } : old.data,
                      }
                    : old
              );
            }
          })
          .catch(() => {
            // نُبقي التفضيل محلياً حتى لو تعذر الاتصال بالخادم مؤقتاً
          })
          .finally(() => {
            setIsSaving(false);
            manualSelectionInFlight.current = false;
          });
      } else {
        manualSelectionInFlight.current = false;
      }
    },
    [isAuthenticated, user, queryClient]
  );

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        themes: BRAND_THEMES,
        isSaving,
        colorMode,
        setColorMode,
        toggleColorMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}

export function useColorMode(): {
  colorMode: ColorMode;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
} {
  const ctx = useContext(ThemeContext);
  const [fallbackMode, setFallbackMode] = useState<ColorMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(COLOR_MODE_STORAGE_KEY);
      if (isValidColorMode(saved)) return saved;
    }
    return 'light';
  });

  if (ctx) {
    return {
      colorMode: ctx.colorMode,
      setColorMode: ctx.setColorMode,
      toggleColorMode: ctx.toggleColorMode,
    };
  }

  const updateFallback = (mode: ColorMode) => {
    setFallbackMode(mode);
    applyColorModeToDom(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem(COLOR_MODE_STORAGE_KEY, mode);
    }
  };

  return {
    colorMode: fallbackMode,
    setColorMode: updateFallback,
    toggleColorMode: () => updateFallback(fallbackMode === 'dark' ? 'light' : 'dark'),
  };
}
