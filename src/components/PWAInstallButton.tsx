import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { Language } from '../types/game';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang?: Language;
  compact?: boolean;
  showGuideFallback?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang = 'id',
  compact = false,
  showGuideFallback = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android / Desktop 1-tap PWA install flow
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={`gt-pressable inline-flex items-center justify-center gap-1.5 rounded border border-emerald-500/60 bg-emerald-500/15 font-display font-bold text-emerald-300 transition-colors hover:bg-emerald-500/25 hover:text-white whitespace-nowrap ${
          compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'
        } ${className}`}
      >
        <Download className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
        <span>{lang === 'id' ? 'Instal App' : 'Install App'}</span>
      </button>
    );
  }

  // iOS Safari or explicit fallback guide (e.g., inside iframe preview / Android Chrome menu)
  if (isIOS || showGuideFallback) {
    return (
      <>
        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className={`gt-pressable inline-flex items-center justify-center gap-1.5 rounded border border-[#38BDF8]/45 bg-[#1d63dc]/15 font-display font-bold text-[#38BDF8] transition-colors hover:bg-[#1d63dc]/30 hover:text-white whitespace-nowrap ${
            compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'
          } ${className}`}
        >
          <Smartphone className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
          <span>
            {isIOS
              ? lang === 'id'
                ? 'Instal iOS'
                : 'Install iOS'
              : lang === 'id'
              ? 'Instal HP / APK'
              : 'Install Mobile'}
          </span>
        </button>

        {guideOpen && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-[#040812]/80 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            onClick={() => setGuideOpen(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl border border-slate-700/90 bg-[#0D172A] p-4 text-left shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <img
                    src="/pwa-192x192.png"
                    alt="Global Touchline"
                    className="h-8 w-8 rounded-lg border border-slate-700"
                  />
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? 'Pasang Global Touchline' : 'Install Global Touchline'}
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      {lang === 'id' ? 'Mode Layar Penuh Landscape + Offline' : 'Fullscreen Landscape + Offline Mode'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isIOS ? (
                <div className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                  <p>
                    1. {lang === 'id' ? 'Ketuk tombol ' : 'Tap the '}
                    <strong className="text-white">{lang === 'id' ? 'Bagikan (Share)' : 'Share'}</strong>
                    {lang === 'id' ? ' di toolbar Safari.' : ' button in the Safari toolbar.'}
                  </p>
                  <p>
                    2. {lang === 'id' ? 'Gulir ke bawah lalu pilih ' : 'Scroll down and tap '}
                    <strong className="text-white">
                      {lang === 'id' ? 'Tambahkan ke Layar Utama' : 'Add to Home Screen'}
                    </strong>
                    .
                  </p>
                </div>
              ) : (
                <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-300">
                  <div className="rounded-lg border border-slate-800 bg-[#08101E] p-2.5">
                    <div className="font-display text-[11px] font-bold text-emerald-400">
                      {lang === 'id' ? 'Cara 1 — Instal Langsung di Android (Chrome)' : 'Option 1 — Direct Android Install (Chrome)'}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-300">
                      {lang === 'id'
                        ? 'Buka tautan aplikasi di Google Chrome Android, ketuk menu titik tiga (⋮) di kanan atas, lalu pilih "Instal aplikasi" atau "Tambahkan ke layar utama". Game akan berjalan layar penuh seperti APK.'
                        : 'Open the app URL in Android Chrome, tap the menu (⋮), and choose "Install app" or "Add to Home screen" to run fullscreen like a native app.'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#08101E] p-2.5">
                    <div className="font-display text-[11px] font-bold text-[#38BDF8]">
                      {lang === 'id' ? 'Cara 2 — Kemas Jadi File .APK (PWABuilder)' : 'Option 2 — Package as .APK (PWABuilder)'}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-300">
                      {lang === 'id'
                        ? 'Manifest PWA, Service Worker, dan ikon 512px sudah siap. Masukkan URL aplikasi publik ke pwabuilder.com lalu klik Package for Android untuk mengunduh file .apk.'
                        : 'PWA Manifest, Service Worker, and 512px icons are ready. Paste your deployed URL into pwabuilder.com and click Package for Android to download an .apk.'}
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="mt-3.5 w-full rounded-lg bg-[#1d63dc] py-2 text-xs font-bold text-white transition-colors hover:bg-[#256ee8]"
              >
                {lang === 'id' ? 'Mengerti' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ lang?: Language }> = ({ lang = 'id' }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-12 left-3 z-[75] flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/95 px-2.5 py-1 text-[11px] font-bold text-slate-950 shadow-lg">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {lang === 'id'
          ? 'Mode Offline — Menyimpan lokal aktif'
          : 'Offline Mode — Local save active'}
      </span>
    </div>
  );
};
