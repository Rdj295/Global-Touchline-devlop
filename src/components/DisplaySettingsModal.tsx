import React from 'react';
import {
  MonitorSmartphone,
  RotateCcw,
  Smartphone,
  Tablet,
  Monitor,
  X,
  Check,
  Info,
} from 'lucide-react';
import { Language } from '../types/game';
import {
  DensityPreference,
  LayoutCategory,
  OrientationPreference,
  useAdaptiveDisplay,
} from '../context/AdaptiveDisplayContext';

interface DisplaySettingsModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
}

const LAYOUT_LABELS: Record<LayoutCategory, { id: string; en: string }> = {
  SMALL_PORTRAIT: { id: 'Ponsel Kecil (Potret)', en: 'Small Phone (Portrait)' },
  STANDARD_PORTRAIT: { id: 'Ponsel Standar (Potret)', en: 'Standard Phone (Portrait)' },
  LARGE_PORTRAIT: { id: 'Ponsel Besar (Potret)', en: 'Large Phone (Portrait)' },
  TABLET_PORTRAIT: { id: 'Tablet (Potret)', en: 'Tablet (Portrait)' },
  COMPACT_LANDSCAPE: { id: 'Lanskap Ringkas', en: 'Compact Landscape' },
  STANDARD_LANDSCAPE: { id: 'Lanskap Standar', en: 'Standard Landscape' },
  WIDE_LANDSCAPE: { id: 'Layar Lebar (Desktop/TV)', en: 'Wide Landscape' },
  TABLET_LANDSCAPE: { id: 'Tablet (Lanskap)', en: 'Tablet (Landscape)' },
};

export const DisplaySettingsModal: React.FC<DisplaySettingsModalProps> = ({
  open,
  onClose,
  lang,
}) => {
  const {
    viewportWidth,
    viewportHeight,
    orientation,
    aspectRatio,
    layoutCategory,
    safeAreaInsets,
    availableContentWidth,
    availableContentHeight,
    isTablet,
    supportsVisualViewport,
    supportsOrientationLock,
    preferences,
    effectiveDensity,
    setEnabled,
    setOrientationPreference,
    setDensity,
    resetPreferences,
    orientationLockStatus,
  } = useAdaptiveDisplay();

  if (!open) return null;

  const isId = lang === 'id';

  const orientationOptions: Array<{
    value: OrientationPreference;
    label: string;
    desc: string;
  }> = [
    {
      value: 'auto',
      label: isId ? 'Otomatis' : 'Auto',
      desc: isId ? 'Ikuti rotasi perangkat' : 'Follow device rotation',
    },
    {
      value: 'portrait',
      label: isId ? 'Potret' : 'Portrait',
      desc: isId ? 'Preferensi vertikal' : 'Vertical preference',
    },
    {
      value: 'landscape',
      label: isId ? 'Lanskap' : 'Landscape',
      desc: isId ? 'Preferensi horizontal' : 'Horizontal preference',
    },
  ];

  const densityOptions: Array<{
    value: DensityPreference;
    label: string;
    desc: string;
  }> = [
    {
      value: 'compact',
      label: isId ? 'Ringkas' : 'Compact',
      desc: isId ? 'Lebih banyak info' : 'More data per screen',
    },
    {
      value: 'balanced',
      label: isId ? 'Seimbang' : 'Balanced',
      desc: isId ? 'Adaptif otomatis' : 'Auto-adaptive default',
    },
    {
      value: 'comfortable',
      label: isId ? 'Lega' : 'Comfortable',
      desc: isId ? 'Jarak lebih luas' : 'Extra breathing room',
    },
  ];

  const CategoryIcon = isTablet
    ? Tablet
    : layoutCategory === 'WIDE_LANDSCAPE'
    ? Monitor
    : Smartphone;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="display-settings-title"
      onClick={onClose}
    >
      <div
        className="gt-safe-bottom flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#0B1426] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-400">
              <MonitorSmartphone className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="display-settings-title"
                className="truncate font-display text-sm font-bold text-white sm:text-base"
              >
                {isId ? 'Pengaturan Tampilan' : 'Display Settings'}
              </h2>
              <p className="truncate text-[11px] text-slate-400">
                {isId
                  ? 'Adaptive Display Engine — Deteksi Viewport Otomatis'
                  : 'Adaptive Display Engine — Automatic Viewport Detection'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isId ? 'Tutup' : 'Close'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0E172A] text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Enable Adaptive Display */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0E172A] p-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white sm:text-sm">
                {isId ? 'Mode Tampilan Adaptif' : 'Adaptive Display Mode'}
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                {isId
                  ? 'Sesuaikan kepadatan tata letak dan proporsi lapangan secara otomatis mengikuti ukuran layar aktif.'
                  : 'Automatically adapt layout density and pitch framing to match your active viewport.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.enabled}
              onClick={() => setEnabled(!preferences.enabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                preferences.enabled
                  ? 'border-emerald-400/50 bg-emerald-600'
                  : 'border-slate-700 bg-slate-800'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  preferences.enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Interface Density */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-300">
                {isId ? 'Kepadatan Antarmuka' : 'Interface Density'}
              </label>
              <span className="font-mono text-[10px] text-sky-400">
                {isId ? 'Aktif:' : 'Active:'} {effectiveDensity}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {densityOptions.map((opt) => {
                const active = preferences.density === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDensity(opt.value)}
                    disabled={!preferences.enabled}
                    className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors disabled:opacity-50 ${
                      active
                        ? 'border-sky-400/70 bg-sky-500/15 text-white'
                        : 'border-slate-800 bg-[#0E172A] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-xs font-semibold">{opt.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-sky-400" />}
                    </div>
                    <span className="mt-0.5 text-[10px] leading-tight text-slate-400">
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Orientation Preference */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-300">
              {isId ? 'Preferensi Orientasi' : 'Orientation Preference'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {orientationOptions.map((opt) => {
                const active = preferences.orientationPreference === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setOrientationPreference(opt.value)}
                    className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-[#0E172A] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="text-xs font-semibold">{opt.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                    </div>
                    <span className="mt-0.5 text-[10px] leading-tight text-slate-400">
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
            {(orientationLockStatus === 'denied' ||
              orientationLockStatus === 'unsupported' ||
              !supportsOrientationLock) && (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-snug text-amber-200/90">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  {isId
                    ? 'Penguncian rotasi layar otomatis hanya berlaku jika didukung browser (biasanya saat mode layar penuh/PWA). Tata letak tetap otomatis menyesuaikan rotasi perangkat.'
                    : 'Hardware orientation locking depends on browser support (usually fullscreen/PWA). Layouts still adapt automatically whenever you rotate.'}
                </span>
              </div>
            )}
          </div>

          {/* Live Readout (strictly inside settings modal) */}
          <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <CategoryIcon className="h-3.5 w-3.5 text-sky-400" />
              <span>{isId ? 'Deteksi Layar Saat Ini' : 'Current Viewport Detection'}</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] sm:grid-cols-3">
              <div>
                <div className="text-slate-500">Viewport</div>
                <div className="font-mono font-semibold text-slate-100">
                  {viewportWidth} × {viewportHeight}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{isId ? 'Area Aman' : 'Usable Area'}</div>
                <div className="font-mono font-semibold text-slate-100">
                  {availableContentWidth} × {availableContentHeight}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{isId ? 'Orientasi' : 'Orientation'}</div>
                <div className="font-mono font-semibold capitalize text-slate-100">
                  {orientation} ({aspectRatio}:1)
                </div>
              </div>
              <div className="col-span-2 sm:col-span-2">
                <div className="text-slate-500">{isId ? 'Kategori Tata Letak' : 'Layout Category'}</div>
                <div className="font-semibold text-sky-300">
                  {LAYOUT_LABELS[layoutCategory][isId ? 'id' : 'en']}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Safe Area</div>
                <div className="font-mono text-[10px] text-slate-300">
                  {safeAreaInsets.top}/{safeAreaInsets.right}/{safeAreaInsets.bottom}/
                  {safeAreaInsets.left}
                </div>
              </div>
            </div>
            <div className="mt-2 border-t border-slate-800/80 pt-1.5 text-[10px] text-slate-500">
              visualViewport:{' '}
              <span className="font-mono text-slate-400">
                {supportsVisualViewport ? 'active' : 'fallback (innerWidth/Height)'}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-[#070D1A]/80 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={resetPreferences}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E172A] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isId ? 'Reset Default' : 'Reset Default'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[36px] items-center justify-center rounded-lg bg-[#1d63dc] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#256ee8]"
          >
            {isId ? 'Selesai' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
