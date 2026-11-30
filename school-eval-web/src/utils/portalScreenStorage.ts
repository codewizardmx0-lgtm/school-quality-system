export const PORTAL_SCREEN_KEYS = {
  evaluator: 'portal_screen_evaluator',
  supervision: 'portal_screen_supervision',
  standards: 'portal_screen_standards',
  admin: 'portal_screen_admin',
} as const;

export function getSavedPortalScreen<T extends string>(
  storageKey: string,
  fallback: T,
  allowedScreens?: readonly T[]
): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (!saved) return fallback;
    if (allowedScreens && !allowedScreens.includes(saved as T)) {
      return fallback;
    }
    return saved as T;
  } catch {
    return fallback;
  }
}

export function savePortalScreen(storageKey: string, screen: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(storageKey, screen);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function clearAllPortalScreens(): void {
  if (typeof window === 'undefined') return;
  try {
    Object.values(PORTAL_SCREEN_KEYS).forEach((key) => {
      sessionStorage.removeItem(key);
    });
    sessionStorage.removeItem('active_archive_evaluation_id');
  } catch {
    // Ignore storage errors
  }
}
