import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type LayoutCategory =
  | 'SMALL_PORTRAIT'
  | 'STANDARD_PORTRAIT'
  | 'LARGE_PORTRAIT'
  | 'TABLET_PORTRAIT'
  | 'COMPACT_LANDSCAPE'
  | 'STANDARD_LANDSCAPE'
  | 'WIDE_LANDSCAPE'
  | 'TABLET_LANDSCAPE';

export type ScreenOrientationMode = 'portrait' | 'landscape';
export type OrientationPreference = 'auto' | 'portrait' | 'landscape';
export type DensityPreference = 'compact' | 'balanced' | 'comfortable';

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface DisplayPreferences {
  enabled: boolean;
  orientationPreference: OrientationPreference;
  density: DensityPreference;
}

export interface ViewportMetrics {
  viewportWidth: number;
  viewportHeight: number;
  physicalWidth: number;
  physicalHeight: number;
  devicePixelRatio: number;
  orientation: ScreenOrientationMode;
  aspectRatio: number;
  layoutCategory: LayoutCategory;
  safeAreaInsets: SafeAreaInsets;
  availableContentWidth: number;
  availableContentHeight: number;
  isCompactViewport: boolean;
  isLandscapeMobile: boolean;
  isTablet: boolean;
  supportsVisualViewport: boolean;
  supportsOrientationLock: boolean;
}

export interface AdaptiveDisplayContextValue extends ViewportMetrics {
  preferences: DisplayPreferences;
  effectiveDensity: DensityPreference;
  setEnabled: (enabled: boolean) => void;
  setOrientationPreference: (pref: OrientationPreference) => void;
  setDensity: (density: DensityPreference) => void;
  resetPreferences: () => void;
  orientationLockStatus: 'idle' | 'applied' | 'unsupported' | 'denied';
}

const STORAGE_KEY = 'gt_display_preferences_v2';
const LEGACY_STORAGE_KEY = 'gt_display_preferences_v1';

const DEFAULT_PREFERENCES: DisplayPreferences = {
  enabled: true,
  orientationPreference: 'auto',
  density: 'balanced',
};

function loadPreferences(): DisplayPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const storedPreferences = window.localStorage.getItem(STORAGE_KEY);
    const raw = storedPreferences ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<DisplayPreferences>;
    const storedOrientation = parsed.orientationPreference;
    const orientationPreference: OrientationPreference = !storedPreferences
      ? 'auto'
      : storedOrientation === 'portrait' ||
          storedOrientation === 'landscape' ||
          storedOrientation === 'auto'
        ? storedOrientation
        : DEFAULT_PREFERENCES.orientationPreference;
    const density: DensityPreference =
      parsed.density === 'compact' ||
      parsed.density === 'balanced' ||
      parsed.density === 'comfortable'
        ? parsed.density
        : DEFAULT_PREFERENCES.density;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_PREFERENCES.enabled,
      orientationPreference,
      density,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function savePreferences(prefs: DisplayPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function measureSafeAreaInsets(): SafeAreaInsets {
  if (typeof document === 'undefined') {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.top = '0';
  probe.style.left = '0';
  probe.style.width = '0';
  probe.style.height = '0';
  probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
  probe.style.paddingRight = 'env(safe-area-inset-right, 0px)';
  probe.style.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
  probe.style.paddingLeft = 'env(safe-area-inset-left, 0px)';
  document.body.appendChild(probe);
  const computed = window.getComputedStyle(probe);
  const parse = (value: string) => {
    const n = parseFloat(value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
  };
  const insets: SafeAreaInsets = {
    top: parse(computed.paddingTop),
    right: parse(computed.paddingRight),
    bottom: parse(computed.paddingBottom),
    left: parse(computed.paddingLeft),
  };
  document.body.removeChild(probe);
  return insets;
}

function classifyLayout(
  width: number,
  height: number,
  orientation: ScreenOrientationMode
): LayoutCategory {
  if (orientation === 'portrait') {
    if (width >= 768) return 'TABLET_PORTRAIT';
    if (width < 360) return 'SMALL_PORTRAIT';
    if (width < 430) return 'STANDARD_PORTRAIT';
    return 'LARGE_PORTRAIT';
  }
  // Landscape
  if (height >= 700 && width >= 1024) return 'TABLET_LANDSCAPE';
  if (height < 420 || width < 680) return 'COMPACT_LANDSCAPE';
  if (width >= 1024) return 'WIDE_LANDSCAPE';
  return 'STANDARD_LANDSCAPE';
}

function detectOrientation(width: number, height: number): ScreenOrientationMode {
  if (typeof window !== 'undefined' && window.screen?.orientation?.type) {
    if (window.screen.orientation.type.startsWith('portrait') && height >= width) {
      return 'portrait';
    }
    if (window.screen.orientation.type.startsWith('landscape') && width >= height) {
      return 'landscape';
    }
  }
  return width >= height ? 'landscape' : 'portrait';
}

function readViewportMetrics(safeAreaInsets: SafeAreaInsets): ViewportMetrics {
  if (typeof window === 'undefined') {
    return {
      viewportWidth: 1280,
      viewportHeight: 720,
      physicalWidth: 1280,
      physicalHeight: 720,
      devicePixelRatio: 1,
      orientation: 'landscape',
      aspectRatio: 1.78,
      layoutCategory: 'WIDE_LANDSCAPE',
      safeAreaInsets,
      availableContentWidth: 1280,
      availableContentHeight: 720,
      isCompactViewport: false,
      isLandscapeMobile: false,
      isTablet: false,
      supportsVisualViewport: false,
      supportsOrientationLock: false,
    };
  }

  const vv = window.visualViewport;
  const supportsVisualViewport = Boolean(vv && vv.width > 0 && vv.height > 0);
  const rawWidth = supportsVisualViewport ? vv!.width : window.innerWidth;
  const rawHeight = supportsVisualViewport ? vv!.height : window.innerHeight;
  const viewportWidth = Math.max(1, Math.round(rawWidth));
  const viewportHeight = Math.max(1, Math.round(rawHeight));
  const physicalWidth = Math.round(window.screen?.width ?? viewportWidth);
  const physicalHeight = Math.round(window.screen?.height ?? viewportHeight);
  const devicePixelRatio = Number((window.devicePixelRatio || 1).toFixed(2));
  const orientation = detectOrientation(viewportWidth, viewportHeight);
  const aspectRatio = Number((viewportWidth / viewportHeight).toFixed(2));
  const layoutCategory = classifyLayout(viewportWidth, viewportHeight, orientation);

  const availableContentWidth = Math.max(
    1,
    viewportWidth - safeAreaInsets.left - safeAreaInsets.right
  );
  const availableContentHeight = Math.max(
    1,
    viewportHeight - safeAreaInsets.top - safeAreaInsets.bottom
  );

  const isCompactViewport =
    layoutCategory === 'SMALL_PORTRAIT' || layoutCategory === 'COMPACT_LANDSCAPE';
  const isLandscapeMobile = orientation === 'landscape' && viewportHeight < 520;
  const isTablet =
    layoutCategory === 'TABLET_PORTRAIT' || layoutCategory === 'TABLET_LANDSCAPE';

  const orientationApi = window.screen?.orientation as
    | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
    | undefined;
  const supportsOrientationLock = typeof orientationApi?.lock === 'function';

  return {
    viewportWidth,
    viewportHeight,
    physicalWidth,
    physicalHeight,
    devicePixelRatio,
    orientation,
    aspectRatio,
    layoutCategory,
    safeAreaInsets,
    availableContentWidth,
    availableContentHeight,
    isCompactViewport,
    isLandscapeMobile,
    isTablet,
    supportsVisualViewport,
    supportsOrientationLock,
  };
}

const AdaptiveDisplayContext = createContext<AdaptiveDisplayContextValue | null>(null);

export const AdaptiveDisplayProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [preferences, setPreferences] = useState<DisplayPreferences>(loadPreferences);
  const [safeAreaInsets, setSafeAreaInsets] = useState<SafeAreaInsets>(() => ({
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  }));
  const [metrics, setMetrics] = useState<ViewportMetrics>(() =>
    readViewportMetrics({ top: 0, right: 0, bottom: 0, left: 0 })
  );
  const [orientationLockStatus, setOrientationLockStatus] = useState<
    'idle' | 'applied' | 'unsupported' | 'denied'
  >('idle');
  const rafRef = useRef<number | null>(null);

  const updateMeasurements = useCallback((remeasureSafeArea = false) => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      setSafeAreaInsets((prev) => {
        const nextInsets = remeasureSafeArea ? measureSafeAreaInsets() : prev;
        const nextMetrics = readViewportMetrics(nextInsets);
        setMetrics(nextMetrics);
        if (
          nextInsets.top === prev.top &&
          nextInsets.right === prev.right &&
          nextInsets.bottom === prev.bottom &&
          nextInsets.left === prev.left
        ) {
          return prev;
        }
        return nextInsets;
      });
    });
  }, []);

  useEffect(() => {
    updateMeasurements(true);

    const handleResize = () => updateMeasurements(false);
    const handleOrientation = () => {
      updateMeasurements(true);
      // Re-sample shortly after orientation animation settles on mobile browsers
      window.setTimeout(() => updateMeasurements(true), 180);
    };

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('orientationchange', handleOrientation, { passive: true });

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', handleResize, { passive: true });
    }

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientation);
      if (vv) {
        vv.removeEventListener('resize', handleResize);
      }
    };
  }, [updateMeasurements]);

  // Persist user preferences to localStorage
  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  // Effective density respects user choice, with auto-compaction on compact & landscape-mobile viewports
  const effectiveDensity: DensityPreference = useMemo(() => {
    if (!preferences.enabled) return 'balanced';
    if (preferences.density === 'balanced' && (metrics.isCompactViewport || metrics.isLandscapeMobile)) {
      return 'compact';
    }
    return preferences.density;
  }, [preferences.enabled, preferences.density, metrics.isCompactViewport, metrics.isLandscapeMobile]);

  // Sync CSS custom properties and data attributes on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.adaptiveDisplay = preferences.enabled ? 'on' : 'off';
    root.dataset.layout = metrics.layoutCategory;
    root.dataset.orientation = metrics.orientation;
    root.dataset.density = effectiveDensity;
    root.style.setProperty('--gt-vw', `${metrics.viewportWidth}px`);
    root.style.setProperty('--gt-vh', `${metrics.viewportHeight}px`);
    root.style.setProperty('--gt-available-w', `${metrics.availableContentWidth}px`);
    root.style.setProperty('--gt-available-h', `${metrics.availableContentHeight}px`);
    root.style.setProperty('--gt-safe-top', `${safeAreaInsets.top}px`);
    root.style.setProperty('--gt-safe-right', `${safeAreaInsets.right}px`);
    root.style.setProperty('--gt-safe-bottom', `${safeAreaInsets.bottom}px`);
    root.style.setProperty('--gt-safe-left', `${safeAreaInsets.left}px`);
  }, [preferences.enabled, metrics, effectiveDensity, safeAreaInsets]);

  // Best-effort screen orientation lock when user explicitly chooses portrait/landscape
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const orientationApi = window.screen?.orientation as
      | (ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>;
          unlock?: () => void;
        })
      | undefined;

    if (!orientationApi) {
      setOrientationLockStatus('unsupported');
      return;
    }

    if (preferences.orientationPreference === 'auto') {
      try {
        orientationApi.unlock?.();
      } catch {
        // Ignore unlock errors on unsupported browsers
      }
      setOrientationLockStatus('idle');
      return;
    }

    if (typeof orientationApi.lock !== 'function') {
      setOrientationLockStatus('unsupported');
      return;
    }

    let cancelled = false;
    orientationApi
      .lock(preferences.orientationPreference)
      .then(() => {
        if (!cancelled) setOrientationLockStatus('applied');
      })
      .catch(() => {
        // Most mobile browsers outside fullscreen/PWA reject orientation.lock()
        if (!cancelled) setOrientationLockStatus('denied');
      });

    return () => {
      cancelled = true;
    };
  }, [preferences.orientationPreference]);

  const setEnabled = useCallback((enabled: boolean) => {
    setPreferences((prev) => ({ ...prev, enabled }));
  }, []);

  const setOrientationPreference = useCallback(
    (orientationPreference: OrientationPreference) => {
      setPreferences((prev) => ({ ...prev, orientationPreference }));
    },
    []
  );

  const setDensity = useCallback((density: DensityPreference) => {
    setPreferences((prev) => ({ ...prev, density }));
  }, []);

  const resetPreferences = useCallback(() => {
    setPreferences(DEFAULT_PREFERENCES);
  }, []);

  const value = useMemo<AdaptiveDisplayContextValue>(
    () => ({
      ...metrics,
      preferences,
      effectiveDensity,
      setEnabled,
      setOrientationPreference,
      setDensity,
      resetPreferences,
      orientationLockStatus,
    }),
    [
      metrics,
      preferences,
      effectiveDensity,
      setEnabled,
      setOrientationPreference,
      setDensity,
      resetPreferences,
      orientationLockStatus,
    ]
  );

  return (
    <AdaptiveDisplayContext.Provider value={value}>
      {children}
    </AdaptiveDisplayContext.Provider>
  );
};

export function useAdaptiveDisplay(): AdaptiveDisplayContextValue {
  const ctx = useContext(AdaptiveDisplayContext);
  if (!ctx) {
    throw new Error('useAdaptiveDisplay must be used inside AdaptiveDisplayProvider');
  }
  return ctx;
}
