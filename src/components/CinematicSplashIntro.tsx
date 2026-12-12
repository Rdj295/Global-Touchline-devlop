import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Language } from '../types/game';

/**
 * Metallic emerald Global Touchline shield crest SVG used across Splash Stage 1
 * and the Main Menu broadcast header.
 */
export const GlobalTouchlineCrest: React.FC<{
  size?: number;
  className?: string;
}> = ({ size = 44, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 80 88"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="gtShieldMetal" x1="10" y1="4" x2="70" y2="82" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#6EE7B7" />
        <stop offset="35%" stopColor="#10B981" />
        <stop offset="72%" stopColor="#047857" />
        <stop offset="100%" stopColor="#38BDF8" />
      </linearGradient>
      <linearGradient id="gtShieldInner" x1="40" y1="8" x2="40" y2="80" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#13223A" />
        <stop offset="100%" stopColor="#060B14" />
      </linearGradient>
      <linearGradient id="gtAccentGold" x1="20" y1="16" x2="60" y2="66" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F8FAFC" />
        <stop offset="50%" stopColor="#A7F3D0" />
        <stop offset="100%" stopColor="#10B981" />
      </linearGradient>
    </defs>

    {/* Outer metallic bevel shield */}
    <path
      d="M40 3L72 15.5V43.5C72 63.2 57.9 77.6 40 84.5C22.1 77.6 8 63.2 8 43.5V15.5L40 3Z"
      fill="url(#gtShieldInner)"
      stroke="url(#gtShieldMetal)"
      strokeWidth="3.2"
    />
    {/* Inner tactical frame */}
    <path
      d="M40 9.5L66 19.6V43C66 59.4 54.4 71.5 40 77.4C25.6 71.5 14 59.4 14 43V19.6L40 9.5Z"
      fill="none"
      stroke="#34D399"
      strokeOpacity="0.28"
      strokeWidth="1.2"
    />
    {/* Subtle pitch center line & circle */}
    <line x1="16" y1="43" x2="64" y2="43" stroke="#10B981" strokeOpacity="0.28" strokeWidth="1.2" />
    <circle cx="40" cy="43" r="10.5" stroke="#10B981" strokeOpacity="0.34" strokeWidth="1.2" />

    {/* Kinetic GT monogram / tactical diamond spear */}
    <path
      d="M40 20L55 34.5L40 64L25 34.5L40 20Z"
      fill="url(#gtShieldMetal)"
      fillOpacity="0.18"
      stroke="url(#gtAccentGold)"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M31 35H49M40 27V54"
      stroke="#ECFDF5"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    {/* Crown star at apex */}
    <polygon
      points="40,12.2 41.7,15.8 45.6,16.2 42.6,18.7 43.4,22.4 40,20.4 36.6,22.4 37.4,18.7 34.4,16.2 38.3,15.8"
      fill="#34D399"
    />
  </svg>
);

export type CompetitionBadgeId =
  | 'fifa_cwc'
  | 'fifa_engine'
  | 'champions_cup'
  | 'europa_cup'
  | 'premier_league'
  | 'serie_a'
  | 'laliga'
  | 'bundesliga'
  | 'ligue_1'
  | 'afc_elite'
  | 'bri_liga_1'
  | 'j1_league'
  | 'k_league_1';

export interface OfficialCompetitionLockup {
  id: CompetitionBadgeId;
  name: string;
  shortLabel: string;
  region: 'FIFA' | 'CONTINENTAL' | 'EUROPE' | 'ASIA';
  accent: string;
}

export const OFFICIAL_COMPETITIONS: OfficialCompetitionLockup[] = [
  { id: 'fifa_cwc', name: 'FIFA Club World Cup™', shortLabel: 'FIFA Club World Cup', region: 'FIFA', accent: '#F59E0B' },
  { id: 'fifa_engine', name: 'FIFA International Match Engine', shortLabel: 'FIFA Match Engine', region: 'FIFA', accent: '#10B981' },
  { id: 'champions_cup', name: 'Champions Cup', shortLabel: 'Champions Cup', region: 'CONTINENTAL', accent: '#38BDF8' },
  { id: 'europa_cup', name: 'Europa Cup', shortLabel: 'Europa Cup', region: 'CONTINENTAL', accent: '#FB923C' },
  { id: 'premier_league', name: 'Premier League', shortLabel: 'Premier League', region: 'EUROPE', accent: '#A855F7' },
  { id: 'serie_a', name: 'Serie A', shortLabel: 'Serie A', region: 'EUROPE', accent: '#3B82F6' },
  { id: 'laliga', name: 'LaLiga', shortLabel: 'LaLiga', region: 'EUROPE', accent: '#F43F5E' },
  { id: 'bundesliga', name: 'Bundesliga', shortLabel: 'Bundesliga', region: 'EUROPE', accent: '#EF4444' },
  { id: 'ligue_1', name: 'Ligue 1', shortLabel: 'Ligue 1', region: 'EUROPE', accent: '#06B6D4' },
  { id: 'afc_elite', name: 'AFC Champions League', shortLabel: 'AFC Elite', region: 'ASIA', accent: '#EAB308' },
  { id: 'bri_liga_1', name: 'BRI Liga 1', shortLabel: 'BRI Liga 1', region: 'ASIA', accent: '#10B981' },
  { id: 'j1_league', name: 'J1 League', shortLabel: 'J1 League', region: 'ASIA', accent: '#F43F5E' },
  { id: 'k_league_1', name: 'K League 1', shortLabel: 'K League 1', region: 'ASIA', accent: '#38BDF8' },
];

export const MARQUEE_COMPETITIONS: OfficialCompetitionLockup[] = OFFICIAL_COMPETITIONS.filter(
  (c) => c.id !== 'fifa_engine' && c.id !== 'europa_cup',
);

export const CompetitionEmblemSvg: React.FC<{
  id: CompetitionBadgeId;
  size?: number;
}> = ({ id, size = 24 }) => {
  switch (id) {
    case 'fifa_cwc':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="14" r="9.5" stroke="#F59E0B" strokeWidth="2" />
          <ellipse cx="16" cy="14" rx="4.5" ry="9.5" stroke="#FCD34D" strokeWidth="1.4" />
          <line x1="7" y1="14" x2="25" y2="14" stroke="#F59E0B" strokeWidth="1.3" />
          <path d="M11 26.5H21M13 23.5H19" stroke="#FCD34D" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'fifa_engine':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="4" y="6" width="24" height="20" rx="4" stroke="#10B981" strokeWidth="1.8" />
          <line x1="16" y1="6" x2="16" y2="26" stroke="#34D399" strokeOpacity="0.6" strokeWidth="1.2" />
          <circle cx="16" cy="16" r="4" stroke="#6EE7B7" strokeWidth="1.6" />
          <circle cx="10" cy="12" r="1.4" fill="#38BDF8" />
          <circle cx="22" cy="20" r="1.4" fill="#34D399" />
        </svg>
      );
    case 'champions_cup':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="10.5" stroke="#38BDF8" strokeWidth="1.8" />
          <polygon points="16,7.5 18.2,13 24,13.4 19.5,17.2 21,22.8 16,19.6 11,22.8 12.5,17.2 8,13.4 13.8,13" fill="#38BDF8" fillOpacity="0.28" stroke="#BAE6FD" strokeWidth="1.3" />
        </svg>
      );
    case 'europa_cup':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M9 7H23V14C23 18.2 19.9 21.5 16 21.5C12.1 21.5 9 18.2 9 14V7Z" stroke="#FB923C" strokeWidth="1.8" fill="#FB923C" fillOpacity="0.16" />
          <path d="M12 25.5H20M16 21.5V25.5" stroke="#FDBA74" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'premier_league':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M7 12L11 8L16 12.5L21 8L25 12L23 23H9L7 12Z" fill="#A855F7" fillOpacity="0.22" stroke="#C084FC" strokeWidth="1.8" strokeLinejoin="round" />
          <line x1="10" y1="26" x2="22" y2="26" stroke="#E9D5FF" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'serie_a':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <polygon points="16,4 27,16 16,28 5,16" fill="#3B82F6" fillOpacity="0.2" stroke="#60A5FA" strokeWidth="1.8" />
          <path d="M12 21L16 10L20 21M13.5 17.5H18.5" stroke="#DBEAFE" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'laliga':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="5" y="5" width="22" height="22" rx="5" fill="#F43F5E" fillOpacity="0.18" stroke="#FB7185" strokeWidth="1.8" />
          <path d="M11 10V21H16.5M18 10V21H22.5" stroke="#FFE4E6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bundesliga':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M6 6H26V21L16 27L6 21V6Z" fill="#EF4444" fillOpacity="0.2" stroke="#F87171" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="19" cy="11.5" r="2.2" fill="#FEE2E2" />
          <path d="M11 20L16 14.5L21 19" stroke="#FEE2E2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'ligue_1':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <polygon points="16,4 26,10 26,22 16,28 6,22 6,10" fill="#06B6D4" fillOpacity="0.18" stroke="#22D3EE" strokeWidth="1.8" />
          <path d="M14 12L17 10V22M13.5 22H20" stroke="#CFFAFE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'afc_elite':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 4L26 9V17.5C26 22.8 21.7 26.6 16 28.5C10.3 26.6 6 22.8 6 17.5V9L16 4Z" fill="#EAB308" fillOpacity="0.18" stroke="#FACC15" strokeWidth="1.8" />
          <path d="M11.5 18L16 11L20.5 18" stroke="#FEF08A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bri_liga_1':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 4L26 10V18.5C26 23.2 21.8 26.8 16 28.5C10.2 26.8 6 23.2 6 18.5V10L16 4Z" fill="#10B981" fillOpacity="0.2" stroke="#34D399" strokeWidth="1.8" />
          <path d="M10.5 13.5L16 17L21.5 13.5M12 18.5L16 21L20 18.5" stroke="#ECFDF5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'j1_league':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="10.5" fill="#F43F5E" fillOpacity="0.18" stroke="#FB7185" strokeWidth="1.8" />
          <path d="M15.5 10V19C15.5 21 14 22 12 21.5M20 10V21" stroke="#FFE4E6" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'k_league_1':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="6" y="6" width="20" height="20" rx="10" fill="#38BDF8" fillOpacity="0.16" stroke="#38BDF8" strokeWidth="1.8" />
          <path d="M12.5 10.5V21.5M19.5 11L13.5 16L20 21.5" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

/**
 * Sleek horizontal auto-scrolling Official League & FIFA License Strip Footer.
 */
export const OfficialLicenseStrip: React.FC<{ lang: Language }> = ({ lang }) => {
  const trackItems = [...MARQUEE_COMPETITIONS, ...MARQUEE_COMPETITIONS];
  return (
    <footer className="relative z-20 shrink-0 border-t border-slate-800/80 bg-[#060B14]/92 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-3 py-2 sm:px-6">
        <span className="hidden shrink-0 border-r border-slate-800 pr-3 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400 sm:inline">
          {lang === 'id' ? 'Lisensi Resmi' : 'Official Licenses'}
        </span>
        <div
          className="gt-marquee-wrapper relative flex-1 overflow-hidden"
          style={{
            maskImage:
              'linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)',
          }}
        >
          <div className="gt-marquee-track items-center gap-5 sm:gap-7">
            {trackItems.map((comp, idx) => (
              <div
                key={`${comp.id}_${idx}`}
                className="flex shrink-0 items-center gap-2 text-slate-300/90"
              >
                <CompetitionEmblemSvg id={comp.id} size={18} />
                <span className="whitespace-nowrap text-[11px] font-semibold tracking-wide text-slate-200">
                  {comp.shortLabel}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};

interface CinematicSplashIntroProps {
  lang: Language;
  onComplete: () => void;
}

/**
 * Two-Stage Broadcast Splash Intro (~2.4s total) with instant tap/key-to-skip:
 *  - Stage 1 (0.0s–1.2s): Stadium floodlight & glowing Global Touchline crest reveal
 *  - Stage 2 (1.2s–2.4s): Official Competitions & FIFA Partner Lockup showcase + progress bar
 */
export const CinematicSplashIntro: React.FC<CinematicSplashIntroProps> = ({
  lang,
  onComplete,
}) => {
  const [stage, setStage] = useState<1 | 2>(1);
  const [fadingOut, setFadingOut] = useState(false);
  const finishedRef = useRef(false);

  const triggerExit = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => {
      onComplete();
    }, 300);
  }, [onComplete]);

  useEffect(() => {
    const stage2Timer = window.setTimeout(() => {
      setStage(2);
    }, 1200);

    const exitTimer = window.setTimeout(() => {
      triggerExit();
    }, 2400);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        triggerExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(stage2Timer);
      window.clearTimeout(exitTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [triggerExit]);

  const fifaLockups = OFFICIAL_COMPETITIONS.filter((c) => c.region === 'FIFA');
  const partnerLeagues = OFFICIAL_COMPETITIONS.filter((c) => c.region !== 'FIFA');

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={lang === 'id' ? 'Lewati intro' : 'Skip intro'}
      onClick={triggerExit}
      className={`fixed inset-0 z-[100] flex cursor-pointer select-none flex-col items-center justify-center overflow-hidden bg-[#060B14] px-4 text-slate-100 transition-opacity duration-300 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Stadium Floodlight Beams & Faint Glowing Tactical Pitch Lines (Pure Inline SVG) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="animate-gt-floodlight absolute -top-24 left-1/2 h-[380px] w-[760px] -translate-x-1/2 rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(16,185,129,0.22) 0%, rgba(56,189,248,0.12) 45%, rgba(6,11,20,0) 75%)',
          }}
        />
        <svg
          className="absolute inset-0 h-full w-full opacity-25"
          viewBox="0 0 1200 800"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
          aria-hidden="true"
        >
          {/* Twin stadium floodlight cone beams */}
          <defs>
            <linearGradient id="splashBeamL" x1="120" y1="0" x2="540" y2="620" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="splashBeamR" x1="1080" y1="0" x2="660" y2="620" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points="0,0 260,0 640,780 180,780" fill="url(#splashBeamL)" />
          <polygon points="1200,0 940,0 560,780 1020,780" fill="url(#splashBeamR)" />

          {/* Perspective tactical pitch lines */}
          <g stroke="#10B981" strokeOpacity="0.32" strokeWidth="1.2">
            <rect x="110" y="90" width="980" height="620" rx="4" />
            <line x1="600" y1="90" x2="600" y2="710" />
            <circle cx="600" cy="400" r="105" />
            <circle cx="600" cy="400" r="4" fill="#10B981" />
            <rect x="110" y="255" width="145" height="290" />
            <rect x="945" y="255" width="145" height="290" />
          </g>
        </svg>
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, transparent 20%, rgba(6,11,20,0.92) 92%)',
          }}
        />
      </div>

      {/* Top-Right Instant Tap-to-Skip Hint */}
      <div className="pointer-events-none absolute right-4 top-4 z-20 flex items-center gap-2 rounded-lg border border-slate-700/70 bg-slate-900/75 px-3 py-1.5 text-[11px] font-medium text-slate-300 backdrop-blur-md">
        <span>{lang === 'id' ? 'Ketuk untuk lewati' : 'Tap anywhere to skip'}</span>
      </div>

      {/* STAGE 1 (0.0s–1.2s): Broadcast Studio & Crest Reveal */}
      {stage === 1 ? (
        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="animate-gt-crest-reveal relative mb-5 flex items-center justify-center">
            <div
              className="absolute h-36 w-36 rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(16,185,129,0.42) 0%, rgba(56,189,248,0.16) 55%, transparent 75%)',
              }}
            />
            <GlobalTouchlineCrest size={92} className="relative drop-shadow-[0_0_24px_rgba(16,185,129,0.45)]" />
          </div>

          <h1 className="animate-gt-kinetic-title font-display text-2xl font-extrabold uppercase tracking-[0.16em] text-white sm:text-4xl">
            GLOBAL TOUCHLINE
          </h1>
          <div className="mt-2.5 flex items-center gap-3">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-emerald-400/80" />
            <span className="text-[11px] font-bold uppercase tracking-[0.28em] text-emerald-400 sm:text-xs">
              MANAGER EDITION
            </span>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-emerald-400/80" />
          </div>
        </div>
      ) : (
        /* STAGE 2 (1.2s–2.4s): Official Competitions & FIFA Partner Lockup Screen */
        <div className="animate-gt-enter relative z-10 flex w-full max-w-3xl flex-col items-center px-2">
          <div className="mb-3 flex items-center gap-2 text-center">
            <GlobalTouchlineCrest size={26} />
            <span className="font-display text-xs font-bold uppercase tracking-[0.22em] text-slate-300">
              {lang === 'id'
                ? 'KOMPETISI RESMI & MITRA FIFA'
                : 'OFFICIAL COMPETITIONS & FIFA PARTNERS'}
            </span>
          </div>

          {/* Primary FIFA Lockups */}
          <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
            {fifaLockups.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-slate-900/80 px-4 py-3 backdrop-blur-md"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#070D1A]">
                  <CompetitionEmblemSvg id={item.id} size={26} />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-400">
                    FIFA OFFICIAL LICENSE
                  </div>
                  <div className="truncate font-display text-sm font-bold text-white">
                    {item.name}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Continental, European & Asian Official Leagues Grid */}
          <div className="mt-3 grid w-full grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {partnerLeagues.map((comp) => (
              <div
                key={comp.id}
                className="flex items-center gap-2.5 rounded-lg border border-slate-800/90 bg-slate-900/65 px-3 py-2 backdrop-blur-sm"
              >
                <CompetitionEmblemSvg id={comp.id} size={20} />
                <span className="truncate text-[11px] font-semibold text-slate-200">
                  {comp.shortLabel}
                </span>
              </div>
            ))}
          </div>

          {/* Animated Loading Bar + Legal Simulation Disclaimer */}
          <div className="mt-6 w-full max-w-md">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-300">
              <span className="truncate font-medium">
                {lang === 'id'
                  ? 'Memuat Lisensi 18 Liga Dunia & Database FIFA...'
                  : 'Loading 18 World League Licenses & FIFA Database...'}
              </span>
              <span className="font-mono text-[10px] font-semibold text-emerald-400">2026/27</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
              <div className="animate-gt-splash-progress h-full w-full rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-sky-400" />
            </div>
            <p className="mt-2.5 text-center text-[10px] tracking-wide text-slate-500">
              Official Partner Simulation Engine • Global Touchline Manager Edition
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
