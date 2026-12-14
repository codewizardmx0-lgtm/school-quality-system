import { useState, useEffect, useCallback, useRef } from 'react';
import { getSavedPortalScreen, savePortalScreen } from './portalScreenStorage';
import { getPortalPath, syncBrowserPath, type PortalKind } from './portalRouting';

interface UsePortalScreenOptions<T extends string> {
  portal: PortalKind;
  storageKey: string;
  initialScreen: T;
  routeScreen?: T;
  allowedScreens?: readonly T[];
}

/**
 * مزامنة ثنائية بين حالة الشاشة النشطة ومسار المتصفح (History API).
 * - يدعم تحديث الرابط عند التنقل الداخلي (pushState).
 * - يستجيب لأزرار الرجوع والتقدم في المتصفح (routeScreen / popstate) دون دفع سجلات مكررة.
 */
export function usePortalScreen<T extends string>({
  portal,
  storageKey,
  initialScreen,
  routeScreen,
  allowedScreens,
}: UsePortalScreenOptions<T>): [T, (nextScreen: T) => void] {
  const skipNextPushRef = useRef<boolean>(false);

  const [activeScreen, setActiveScreenState] = useState<T>(() => {
    if (routeScreen && (!allowedScreens || allowedScreens.includes(routeScreen))) {
      return routeScreen;
    }
    return getSavedPortalScreen<T>(storageKey, initialScreen, allowedScreens);
  });

  // عند تغير routeScreen من popstate أو حارس الصلاحيات في AppContent
  useEffect(() => {
    if (!routeScreen) return;
    if (allowedScreens && !allowedScreens.includes(routeScreen)) return;
    setActiveScreenState((prev) => {
      if (prev === routeScreen) return prev;
      skipNextPushRef.current = true;
      return routeScreen;
    });
  }, [routeScreen, allowedScreens]);

  // حفظ الشاشة في sessionStorage ومزامنة المسار إن لزم
  useEffect(() => {
    savePortalScreen(storageKey, activeScreen);
    const targetPath = getPortalPath(portal, activeScreen);
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      syncBrowserPath(targetPath, 'replace');
      return;
    }
    syncBrowserPath(targetPath, 'replace');
  }, [portal, storageKey, activeScreen]);

  const navigateScreen = useCallback(
    (nextScreen: T) => {
      if (allowedScreens && !allowedScreens.includes(nextScreen)) {
        return;
      }
      const targetPath = getPortalPath(portal, nextScreen);
      setActiveScreenState(nextScreen);
      syncBrowserPath(targetPath, 'push');
    },
    [portal, allowedScreens]
  );

  return [activeScreen, navigateScreen];
}
