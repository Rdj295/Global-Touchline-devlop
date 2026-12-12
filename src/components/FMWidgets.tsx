import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { Language, Player, Position } from '../types/game';

interface FMStarRatingProps {
  stars: number; // 0.5 .. 5.0
  tone?: 'gold' | 'sky' | 'silver';
  size?: 'xs' | 'sm' | 'md';
  showNumeric?: boolean;
}

export const FMStarRating: React.FC<FMStarRatingProps> = ({
  stars,
  tone = 'gold',
  size = 'sm',
  showNumeric = false,
}) => {
  const clamped = Math.max(0.5, Math.min(5, Math.round(stars * 2) / 2));
  const px = size === 'xs' ? 11 : size === 'md' ? 15 : 13;
  const fillCol =
    tone === 'sky' ? '#38BDF8' : tone === 'silver' ? '#94A3B8' : '#F59E0B';
  const emptyCol = '#334155';

  return (
    <span className="inline-flex items-center gap-0.5 align-middle">
      {[1, 2, 3, 4, 5].map((i) => {
        const isFull = clamped >= i;
        const isHalf = !isFull && clamped >= i - 0.5;
        return (
          <svg
            key={i}
            width={px}
            height={px}
            viewBox="0 0 24 24"
            className="shrink-0"
            aria-hidden="true"
          >
            {isHalf ? (
              <>
                <path
                  d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"
                  fill={emptyCol}
                />
                <clipPath id={`half_star_${i}_${px}_${tone}`}>
                  <rect x="0" y="0" width="12" height="24" />
                </clipPath>
                <path
                  d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"
                  fill={fillCol}
                  clipPath={`url(#half_star_${i}_${px}_${tone})`}
                />
              </>
            ) : (
              <path
                d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z"
                fill={isFull ? fillCol : emptyCol}
              />
            )}
          </svg>
        );
      })}
      {showNumeric && (
        <span className="ml-1 font-mono text-[11px] text-slate-300 tabular-nums">
          {clamped.toFixed(1)}
        </span>
      )}
    </span>
  );
};

interface FMMoraleIndicatorProps {
  morale: number;
  lang: Language;
  compact?: boolean;
}

export const FMMoraleIndicator: React.FC<FMMoraleIndicatorProps> = ({
  morale,
  lang,
  compact = false,
}) => {
  const tier =
    morale >= 88
      ? {
          color: 'text-[#10B981]',
          Icon: TrendingUp,
          id: 'Sangat Tinggi',
          en: 'Superb',
        }
      : morale >= 76
      ? {
          color: 'text-emerald-400',
          Icon: TrendingUp,
          id: 'Sangat Baik',
          en: 'Very Good',
        }
      : morale >= 64
      ? {
          color: 'text-lime-400',
          Icon: ArrowUpRight,
          id: 'Baik',
          en: 'Good',
        }
      : morale >= 50
      ? {
          color: 'text-slate-300',
          Icon: ArrowRight,
          id: 'Cukup',
          en: 'Okay',
        }
      : morale >= 36
      ? {
          color: 'text-amber-400',
          Icon: ArrowDownRight,
          id: 'Menurun',
          en: 'Poor',
        }
      : {
          color: 'text-red-400',
          Icon: TrendingDown,
          id: 'Kritis',
          en: 'Abysmal',
        };

  const Icon = tier.Icon;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${tier.color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {!compact && <span>{lang === 'id' ? tier.id : tier.en}</span>}
    </span>
  );
};

const POS_COORDS: Record<Position, { x: number; y: number }> = {
  GK: { x: 16, y: 50 },
  LB: { x: 35, y: 18 },
  CB: { x: 32, y: 50 },
  RB: { x: 35, y: 82 },
  DM: { x: 50, y: 50 },
  CM: { x: 64, y: 50 },
  AM: { x: 77, y: 50 },
  LW: { x: 79, y: 18 },
  RW: { x: 79, y: 82 },
  ST: { x: 92, y: 50 },
};

interface PositionPitchMapProps {
  primary: Position;
  secondary: Position[];
  lang: Language;
}

export const PositionPitchMap: React.FC<PositionPitchMapProps> = ({
  primary,
  secondary,
  lang,
}) => {
  const allPos: Position[] = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];
  return (
    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-300">
          {lang === 'id' ? 'Peta Kemahiran Posisi' : 'Position Proficiency Map'}
        </span>
        <span className="text-slate-400">
          <span className="text-[#10B981]">●</span> {lang === 'id' ? 'Alami' : 'Natural'} ·{' '}
          <span className="text-amber-400">●</span> {lang === 'id' ? 'Mahir' : 'Accomplished'}
        </span>
      </div>
      <svg viewBox="0 0 110 100" className="h-32 w-full rounded bg-[#092018]">
        {/* Pitch markings */}
        <rect x="4" y="6" width="102" height="88" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1="55" y1="6" x2="55" y2="94" stroke="rgba(255,255,255,0.14)" strokeWidth="0.9" />
        <circle cx="55" cy="50" r="12" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="0.9" />
        <rect x="4" y="26" width="14" height="48" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.9" />
        <rect x="92" y="26" width="14" height="48" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="0.9" />

        {allPos.map((pos) => {
          const pt = POS_COORDS[pos];
          const isNatural = pos === primary;
          const isSec = secondary.includes(pos);
          const fill = isNatural ? '#10B981' : isSec ? '#F59E0B' : 'rgba(100,116,139,0.28)';
          const r = isNatural ? 7.2 : isSec ? 5.6 : 3.2;
          return (
            <g key={pos}>
              {isNatural && (
                <circle cx={pt.x} cy={pt.y} r={10} fill="rgba(16,185,129,0.22)" />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={r}
                fill={fill}
                stroke={isNatural || isSec ? '#070D1A' : 'none'}
                strokeWidth="1"
              />
              {(isNatural || isSec) && (
                <text
                  x={pt.x}
                  y={pt.y + 2.4}
                  textAnchor="middle"
                  fontSize="5.4"
                  fontWeight="700"
                  fill="#04120D"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pos}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface PlayerStatusCuesProps {
  player: Player;
  lang: Language;
  interestedClubCount?: number;
}

export const PlayerStatusCues: React.FC<PlayerStatusCuesProps> = ({
  player,
  lang,
  interestedClubCount = 0,
}) => {
  const flags: Array<{ code: string; title: string; cls: string }> = [];

  if ((player.suspendedMatches ?? 0) > 0) {
    flags.push({
      code: 'SUS',
      title: lang === 'id' ? `Skorsing ${player.suspendedMatches} laga` : `Suspended ${player.suspendedMatches}G`,
      cls: 'border-red-500/50 bg-red-500/20 text-red-300 font-bold',
    });
  }
  if (player.injuryDays > 0) {
    flags.push({
      code: 'Inj',
      title: lang === 'id' ? `Cedera (${player.injuryDays} hari)` : `Injured (${player.injuryDays}d)`,
      cls: 'border-red-500/45 bg-red-500/15 text-red-300',
    });
  }
  if (player.onInternationalDuty) {
    flags.push({
      code: 'Int',
      title: lang === 'id' ? 'Tugas Timnas' : 'International Duty',
      cls: 'border-[#38BDF8]/45 bg-[#38BDF8]/15 text-[#38BDF8]',
    });
  }
  if (interestedClubCount > 0) {
    flags.push({
      code: 'Wnt',
      title: lang === 'id' ? `Diminati ${interestedClubCount} klub` : `Wanted by ${interestedClubCount} club(s)`,
      cls: 'border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]',
    });
  }
  if (player.transferListed) {
    flags.push({
      code: 'Lst',
      title: lang === 'id' ? 'Daftar Jual' : 'Transfer Listed',
      cls: 'border-amber-500/45 bg-amber-500/15 text-amber-300',
    });
  }
  if (player.loanListed) {
    flags.push({
      code: 'Lon',
      title: lang === 'id' ? 'Daftar Pinjam' : 'Loan Listed',
      cls: 'border-sky-500/45 bg-sky-500/15 text-sky-300',
    });
  }
  if ((player.yellowCardsLeague ?? 0) === 4) {
    flags.push({
      code: '4YC',
      title: lang === 'id' ? '4 Kartu Kuning (1 kartu lagi skors)' : '4 Yellow Cards (1 away from ban)',
      cls: 'border-amber-400/45 bg-amber-400/15 text-amber-300',
    });
  }
  // FM27 4 New Development & Availability Flags
  if (player.languageCourse) {
    flags.push({
      code: 'Lng',
      title: lang === 'id' ? 'Kursus Bahasa Aktif (+Adaptasi)' : 'Language Course Active',
      cls: 'border-violet-500/45 bg-violet-500/15 text-violet-300',
    });
  }
  if (player.coachingBadge) {
    flags.push({
      code: 'Cch',
      title: lang === 'id' ? 'Mengambil Lisensi Kepelatihan' : 'Studying for Coaching Badge',
      cls: 'border-cyan-500/45 bg-cyan-500/15 text-cyan-300',
    });
  }
  if (player.leadershipTraining) {
    flags.push({
      code: 'Ldr',
      title: lang === 'id' ? 'Latihan Kepemimpinan' : 'Leadership Training',
      cls: 'border-fuchsia-500/45 bg-fuchsia-500/15 text-fuchsia-300',
    });
  }
  if (player.availableForReserves) {
    flags.push({
      code: 'Res',
      title: lang === 'id' ? 'Tersedia untuk Tim U-19 / Cadangan' : 'Available for Reserves / Youth',
      cls: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300',
    });
  }

  if (flags.length === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
        <Minus className="h-3 w-3 text-slate-500" />
        <span>{lang === 'id' ? 'Siap' : 'Ready'}</span>
      </span>
    );
  }

  const visible = flags.slice(0, 3);
  const extra = flags.length - visible.length;

  return (
    <span className="inline-flex items-center gap-1">
      {visible.map((f) => (
        <span
          key={f.code}
          title={f.title}
          className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${f.cls}`}
        >
          {f.code}
        </span>
      ))}
      {extra > 0 && (
        <span
          title={flags
            .slice(3)
            .map((f) => f.title)
            .join(' · ')}
          className="inline-flex items-center rounded border border-slate-700 bg-slate-800/80 px-1 py-0.5 font-mono text-[9px] font-bold leading-none text-slate-300"
        >
          +{extra}
        </span>
      )}
    </span>
  );
};

// ============================================================================
// Clean Monogram / Athletic Silhouette Player Badge (No Procedural Face SVG)
// ============================================================================

interface PlayerSilhouetteBadgeProps {
  name: string;
  shirtNumber?: number;
  position: Position;
  primaryColor?: string;
  secondaryColor?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const PlayerSilhouetteBadge: React.FC<PlayerSilhouetteBadgeProps> = ({
  name,
  shirtNumber,
  position,
  primaryColor = '#10B981',
  secondaryColor = '#F8FAFC',
  size = 'md',
  className = '',
}) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) ?? 'PL').toUpperCase();

  const dims =
    size === 'sm'
      ? 'h-10 w-10'
      : size === 'lg'
      ? 'h-16 w-16'
      : 'h-12 w-12';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-700/80 bg-[#0A1222] ${dims} ${className}`}
      style={{
        boxShadow: `inset 0 0 0 1px ${primaryColor}55`,
        background: `linear-gradient(155deg, ${primaryColor}38 0%, #0B1120 62%, ${secondaryColor}20 100%)`,
      }}
      aria-label={`${name} #${shirtNumber ?? '—'}`}
    >
      {/* Crisp Minimal Athletic Silhouette (Head & Shoulders — Zero Face Features) */}
      <svg
        viewBox="0 0 48 48"
        className="h-full w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="24" cy="15.5" r="6.8" fill={secondaryColor} fillOpacity="0.22" />
        <path
          d="M9 46C9.5 34.5 15.2 27.5 24 27.5C32.8 27.5 38.5 34.5 39 46H9Z"
          fill={primaryColor}
          fillOpacity="0.88"
          stroke={secondaryColor}
          strokeOpacity="0.55"
          strokeWidth="1.25"
        />
        <path
          d="M19.5 27.9Q24 32 28.5 27.9"
          stroke={secondaryColor}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <text
          x="24"
          y="40.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="800"
          fontSize={shirtNumber !== undefined ? '11.5' : '10'}
          style={{ paintOrder: 'stroke', stroke: 'rgba(7,13,26,0.85)', strokeWidth: '2.2px' }}
        >
          {shirtNumber !== undefined ? shirtNumber : initials}
        </text>
      </svg>
      <span
        className="pointer-events-none absolute right-0.5 top-0.5 rounded bg-[#070D1A]/85 px-1 font-mono text-[8px] font-bold leading-tight text-slate-200 tabular-nums"
      >
        {position}
      </span>
    </div>
  );
};

// ============================================================================
// Lightweight Zero-Dependency UI Transition & Portal Helpers (replaces MotionKit)
// ============================================================================

export const SMOOTH_EASE = [0.16, 1, 0.3, 1] as const;

export const MOTION_TIMING = {
  fast: 0.14,
  tabEnter: 0.18,
  tabExit: 0.1,
  subTabEnter: 0.16,
  subTabExit: 0.08,
  modalEnter: 0.18,
  modalExit: 0.12,
  backdrop: 0.14,
  staggerStep: 0.02,
} as const;

export const SubTabPanel: React.FC<{
  panelKey: string;
  className?: string;
  children: React.ReactNode;
}> = ({ panelKey, className = '', children }) => (
  <div key={panelKey} className={className}>
    {children}
  </div>
);

export const SlidingActivePill: React.FC<{
  layoutId: string;
  className?: string;
}> = ({ className = 'absolute inset-0 rounded-lg bg-[#152238] border border-slate-700/70' }) => (
  <span aria-hidden="true" className={className} />
);

export const StaggerGrid: React.FC<{
  className?: string;
  staggerKey?: string;
  children: React.ReactNode;
}> = ({ className = '', staggerKey, children }) => (
  <div key={staggerKey} className={className}>
    {children}
  </div>
);

export const StaggerItem: React.FC<{
  className?: string;
  children: React.ReactNode;
}> = ({ className = '', children }) => <div className={className}>{children}</div>;

export const DataRefreshBlock: React.FC<{
  refreshKey: string | number;
  className?: string;
  children: React.ReactNode;
}> = ({ refreshKey, className = '', children }) => (
  <div key={refreshKey} className={className}>
    {children}
  </div>
);

export const AnimatedNumber: React.FC<{
  value: number;
  durationMs?: number;
  formatter?: (val: number) => string;
  className?: string;
}> = ({
  value,
  durationMs = 260,
  formatter = (v) => Math.round(v).toLocaleString(),
  className = '',
}) => {
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (startVal === endVal || !Number.isFinite(endVal)) {
      prevRef.current = endVal;
      setDisplay(endVal);
      return;
    }
    let frameId = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + (endVal - startVal) * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
        setDisplay(endVal);
      }
    };
    frameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameId);
      prevRef.current = endVal;
    };
  }, [value, durationMs]);

  return <span className={`tabular-nums ${className}`}>{formatter(display)}</span>;
};

export const ShimmerBlock: React.FC<{ className?: string }> = ({
  className = 'h-4 w-full rounded',
}) => <div aria-hidden="true" className={`gt-shimmer ${className}`} />;

let activeModalLockCount = 0;
let savedBodyOverflow = '';
let savedHtmlOverflow = '';

export function useBodyScrollLock(locked = true) {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;
    if (activeModalLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      savedHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    }
    activeModalLockCount += 1;
    return () => {
      activeModalLockCount = Math.max(0, activeModalLockCount - 1);
      if (activeModalLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
        document.documentElement.style.overflow = savedHtmlOverflow;
      }
    };
  }, [locked]);
}

export interface ViewportModalPortalProps {
  onClose?: () => void;
  zIndexClass?: string;
  alignClass?: string;
  backdropClassName?: string;
  closeOnBackdropClick?: boolean;
  children: React.ReactNode;
}

export const ViewportModalPortal: React.FC<ViewportModalPortalProps> = ({
  onClose,
  zIndexClass = 'z-[70]',
  alignClass = 'items-center justify-center p-2.5 sm:p-4',
  backdropClassName = 'bg-black/80 backdrop-blur-[2px]',
  closeOnBackdropClick = true,
  children,
}) => {
  useBodyScrollLock(true);

  useEffect(() => {
    if (!onClose) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const overlay = (
    <div
      onClick={closeOnBackdropClick ? onClose : undefined}
      className={`fixed inset-0 ${zIndexClass} flex h-[100dvh] w-screen overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] ${alignClass} ${backdropClassName}`}
    >
      {children}
    </div>
  );

  if (typeof document === 'undefined') return overlay;
  return createPortal(overlay, document.body);
};

export const AnimatedModalOverlay: React.FC<{
  onClose?: () => void;
  zIndexClass?: string;
  alignClass?: string;
  children: React.ReactNode;
}> = ({
  onClose,
  zIndexClass = 'z-[70]',
  alignClass = 'items-center justify-center p-2.5 sm:p-4',
  children,
}) => (
  <ViewportModalPortal
    onClose={onClose}
    zIndexClass={zIndexClass}
    alignClass={alignClass}
    backdropClassName="bg-black/75 backdrop-blur-[2px]"
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex max-h-full w-full items-center justify-center"
    >
      {children}
    </div>
  </ViewportModalPortal>
);
