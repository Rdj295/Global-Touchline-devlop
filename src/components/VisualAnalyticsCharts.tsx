import React, { useId, useState } from 'react';
import { Language, MatchMomentumBin, MatchPlayerRating, MatchShot, Player } from '../types/game';
import { getPositionCategory } from '../data/formations';

export interface ChartTacticalShiftMarker {
  minute: number;
  side: 'home' | 'away';
  label: string;
}

/* ============================================================================
 * 1. LUMINOUS xG RACE CURVE (LIVE & POST-MATCH) WITH CROSSHAIR & SCRUB SYNC
 * ========================================================================== */
interface XgRaceProps {
  shots: MatchShot[];
  homeClubId: string;
  homeShort: string;
  awayShort: string;
  currentMinute?: number;
  scrubMinute?: number;
  onScrubMinute?: (minute: number) => void;
  tacticalShifts?: ChartTacticalShiftMarker[];
  lang: Language;
  compact?: boolean;
}

export const LuminousXgRaceChart: React.FC<XgRaceProps> = ({
  shots,
  homeClubId,
  homeShort,
  awayShort,
  currentMinute = 90,
  scrubMinute,
  onScrubMinute,
  tacticalShifts = [],
  lang,
  compact = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoverMin, setHoverMin] = useState<number | null>(null);

  const maxMin = Math.max(15, Math.min(95, Math.max(currentMinute, 90)));
  const sorted = [...shots].sort((a, b) => a.minute - b.minute);

  let hCum = 0;
  let aCum = 0;
  const hPts: Array<{ min: number; xg: number; goal?: boolean; player?: string }> = [{ min: 0, xg: 0 }];
  const aPts: Array<{ min: number; xg: number; goal?: boolean; player?: string }> = [{ min: 0, xg: 0 }];

  sorted.forEach((s) => {
    const m = Math.min(maxMin, Math.max(1, s.minute));
    if (s.clubId === homeClubId) {
      hPts.push({ min: m, xg: hCum });
      hCum = Number((hCum + s.xG).toFixed(2));
      hPts.push({ min: m, xg: hCum, goal: s.outcome === 'Goal', player: s.playerName });
    } else {
      aPts.push({ min: m, xg: aCum });
      aCum = Number((aCum + s.xG).toFixed(2));
      aPts.push({ min: m, xg: aCum, goal: s.outcome === 'Goal', player: s.playerName });
    }
  });

  const endMin = Math.max(1, Math.min(maxMin, currentMinute));
  hPts.push({ min: endMin, xg: hCum });
  aPts.push({ min: endMin, xg: aCum });

  const maxXg = Math.max(1.2, hCum + 0.35, aCum + 0.35);
  const W = 420;
  const H = compact ? 148 : 186;
  const padL = 30;
  const padR = 12;
  const padT = 14;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (m: number) => padL + (m / maxMin) * plotW;
  const toY = (v: number) => padT + plotH - (v / maxXg) * plotH;

  const buildPath = (pts: typeof hPts) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.min).toFixed(1)} ${toY(p.xg).toFixed(1)}`).join(' ');

  const buildArea = (pts: typeof hPts) => {
    if (pts.length === 0) return '';
    const line = buildPath(pts);
    const lastX = toX(pts[pts.length - 1].min).toFixed(1);
    const firstX = toX(pts[0].min).toFixed(1);
    const baseY = (padT + plotH).toFixed(1);
    return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const valueAtMin = (pts: typeof hPts, m: number) => {
    let val = 0;
    for (const p of pts) {
      if (p.min <= m) val = p.xg;
    }
    return val;
  };

  const activeInspectMin = hoverMin ?? (scrubMinute !== undefined ? scrubMinute : null);
  const displayHomeXg = activeInspectMin !== null ? valueAtMin(hPts, activeInspectMin) : hCum;
  const displayAwayXg = activeInspectMin !== null ? valueAtMin(aPts, activeInspectMin) : aCum;
  const scrubHomeXg = scrubMinute !== undefined ? valueAtMin(hPts, scrubMinute) : hCum;
  const scrubAwayXg = scrubMinute !== undefined ? valueAtMin(aPts, scrubMinute) : aCum;
  const yTicks = [0, Number((maxXg / 2).toFixed(1)), Number(maxXg.toFixed(1))];

  const resolveMinuteFromPointer = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
    return Math.max(0, Math.min(endMin, Math.round(((relX - padL) / plotW) * maxMin)));
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold text-slate-100">
            {lang === 'id' ? 'Kurva Balapan xG' : 'Cumulative xG Race'}
          </h4>
          <p className="text-[10px] text-slate-400">
            {activeInspectMin !== null
              ? `${lang === 'id' ? 'Menit' : 'Minute'} ${activeInspectMin}'${onScrubMinute ? (lang === 'id' ? ' · Klik grafik untuk lompat' : ' · Click chart to seek') : ''}`
              : onScrubMinute
              ? lang === 'id'
                ? 'Klik atau arahkan kursor untuk membaca & lompat menit'
                : 'Click or hover curve to inspect & seek minute'
              : lang === 'id'
              ? 'Arahkan kursor untuk membaca detail menit'
              : 'Hover curve to inspect any minute'}
          </p>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] font-bold tabular-nums">
          <span className="text-[#10B981]">
            {homeShort} {displayHomeXg.toFixed(2)}
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-[#38BDF8]">
            {awayShort} {displayAwayXg.toFixed(2)}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full select-none overflow-visible ${onScrubMinute ? 'cursor-pointer' : ''}`}
        onMouseLeave={() => setHoverMin(null)}
        onMouseMove={(e) => setHoverMin(resolveMinuteFromPointer(e))}
        onClick={(e) => {
          if (onScrubMinute) {
            onScrubMinute(resolveMinuteFromPointer(e));
          }
        }}
      >
        <defs>
          <linearGradient id={`xgH_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id={`xgA_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.30" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.01" />
          </linearGradient>
          <filter id={`glow_${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Horizontal gridlines + Y labels */}
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="#1E293B"
                strokeWidth="1"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 5}
                y={y + 3}
                textAnchor="end"
                fill="#64748B"
                fontSize="9"
                className="font-mono tabular-nums"
              >
                {tick.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* HT marker at 45' */}
        <line
          x1={toX(45)}
          y1={padT}
          x2={toX(45)}
          y2={padT + plotH}
          stroke="#334155"
          strokeWidth="1"
          strokeDasharray="2 3"
        />

        {/* X Axis Minute ticks */}
        {[0, 15, 30, 45, 60, 75, 90].map((m) => (
          <text
            key={m}
            x={toX(m)}
            y={H - 5}
            textAnchor="middle"
            fill="#64748B"
            fontSize="9"
            className="font-mono tabular-nums"
          >
            {m}&apos;
          </text>
        ))}

        {/* Luminous gradient fills */}
        <path d={buildArea(hPts)} fill={`url(#xgH_${uid})`} />
        <path d={buildArea(aPts)} fill={`url(#xgA_${uid})`} />

        {/* Glowing stepped lines */}
        <path
          d={buildPath(hPts)}
          fill="none"
          stroke="#10B981"
          strokeWidth="2.3"
          filter={`url(#glow_${uid})`}
          className="animate-gt-draw"
        />
        <path
          d={buildPath(aPts)}
          fill="none"
          stroke="#38BDF8"
          strokeWidth="2.3"
          filter={`url(#glow_${uid})`}
          className="animate-gt-draw"
        />

        {/* Goal Star Nodes */}
        {hPts
          .filter((p) => p.goal)
          .map((p, idx) => (
            <g key={`hg_${idx}`}>
              <circle cx={toX(p.min)} cy={toY(p.xg)} r="6" fill="#10B981" opacity="0.28" />
              <circle cx={toX(p.min)} cy={toY(p.xg)} r="3.4" fill="#10B981" stroke="#070D1A" strokeWidth="1.3" />
            </g>
          ))}
        {aPts
          .filter((p) => p.goal)
          .map((p, idx) => (
            <g key={`ag_${idx}`}>
              <circle cx={toX(p.min)} cy={toY(p.xg)} r="6" fill="#38BDF8" opacity="0.28" />
              <circle cx={toX(p.min)} cy={toY(p.xg)} r="3.4" fill="#38BDF8" stroke="#070D1A" strokeWidth="1.3" />
            </g>
          ))}

        {/* Tactical Shift Diamond Markers along top edge */}
        {tacticalShifts.map((ts, idx) => {
          const sx = toX(Math.min(maxMin, Math.max(0, ts.minute)));
          const color = ts.side === 'home' ? '#F59E0B' : '#FB923C';
          return (
            <g key={`ts_${ts.minute}_${idx}`}>
              <line
                x1={sx}
                y1={padT + 4}
                x2={sx}
                y2={padT + plotH}
                stroke={color}
                strokeOpacity="0.28"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <polygon
                points={`${sx},${padT - 3} ${sx + 3.5},${padT + 1} ${sx},${padT + 5} ${sx - 3.5},${padT + 1}`}
                fill={color}
                stroke="#070D1A"
                strokeWidth="0.9"
              >
                <title>{`${ts.minute}' — ${ts.label}`}</title>
              </polygon>
            </g>
          );
        })}

        {/* Dimmed future region when scrubbed before FT */}
        {scrubMinute !== undefined && scrubMinute < maxMin && (
          <rect
            x={toX(scrubMinute)}
            y={padT}
            width={Math.max(0, W - padR - toX(scrubMinute))}
            height={plotH}
            fill="#070D1A"
            fillOpacity="0.58"
            className="pointer-events-none"
          />
        )}

        {/* Active Scrub Playhead */}
        {scrubMinute !== undefined && (
          <g className="pointer-events-none">
            <line
              x1={toX(scrubMinute)}
              y1={padT}
              x2={toX(scrubMinute)}
              y2={padT + plotH}
              stroke="#F59E0B"
              strokeWidth="1.5"
            />
            <circle cx={toX(scrubMinute)} cy={toY(scrubHomeXg)} r="3.6" fill="#10B981" stroke="#F8FAFC" strokeWidth="1.3" />
            <circle cx={toX(scrubMinute)} cy={toY(scrubAwayXg)} r="3.6" fill="#38BDF8" stroke="#F8FAFC" strokeWidth="1.3" />
          </g>
        )}

        {/* Interactive Hover Crosshair */}
        {hoverMin !== null && hoverMin !== scrubMinute && (
          <g className="pointer-events-none">
            <line
              x1={toX(hoverMin)}
              y1={padT}
              x2={toX(hoverMin)}
              y2={padT + plotH}
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            <circle cx={toX(hoverMin)} cy={toY(displayHomeXg)} r="3.5" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.2" />
            <circle cx={toX(hoverMin)} cy={toY(displayAwayXg)} r="3.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
          </g>
        )}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 2. SYMMETRICAL LUMINOUS MOMENTUM WAVE CHART (5-MIN INTERVALS + SCRUB SYNC)
 * ========================================================================== */
interface MomentumWaveProps {
  bins: MatchMomentumBin[];
  homeShort: string;
  awayShort: string;
  currentMinute?: number;
  scrubMinute?: number;
  onScrubMinute?: (minute: number) => void;
  tacticalShifts?: ChartTacticalShiftMarker[];
  lang: Language;
  compact?: boolean;
}

export const MomentumWaveChart: React.FC<MomentumWaveProps> = ({
  bins,
  homeShort,
  awayShort,
  currentMinute = 90,
  scrubMinute,
  onScrubMinute,
  tacticalShifts = [],
  lang,
  compact = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safeBins: MatchMomentumBin[] =
    bins.length > 0
      ? bins
      : Array.from({ length: 18 }, (_, i) => ({
          minute: (i + 1) * 5,
          homePressure: 50,
          awayPressure: 50,
        }));

  const effectiveCutoff = scrubMinute !== undefined ? scrubMinute : currentMinute;
  const W = 420;
  const H = compact ? 116 : 138;
  const midY = H / 2 - 4;
  const maxBarH = midY - 14;
  const padX = 12;
  const plotW = W - padX * 2;
  const step = plotW / safeBins.length;
  const scrubbedIdx =
    scrubMinute !== undefined
      ? safeBins.findIndex((b) => scrubMinute >= b.minute - 5 && scrubMinute <= b.minute)
      : -1;
  const activeBin =
    hoveredIdx !== null ? safeBins[hoveredIdx] : scrubbedIdx >= 0 ? safeBins[scrubbedIdx] : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold text-slate-100">
            {lang === 'id' ? 'Gelombang Momentum Laga' : 'Match Momentum Wave'}
          </h4>
          <p className="font-mono text-[10px] text-slate-400 tabular-nums">
            {activeBin
              ? `${activeBin.minute - 5}'–${activeBin.minute}': ${homeShort} ${activeBin.homePressure} vs ${awayShort} ${activeBin.awayPressure}`
              : lang === 'id'
              ? `Atas: ${homeShort} · Bawah: ${awayShort}`
              : `Up: ${homeShort} · Down: ${awayShort}`}
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold">
          <span className="text-[#10B981]">{homeShort}</span>
          <span className="text-slate-600">/</span>
          <span className="text-[#38BDF8]">{awayShort}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full select-none"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <defs>
          <linearGradient id={`momH_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id={`momA_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.95" />
          </linearGradient>
        </defs>

        {/* Center equilibrium line + HT divider */}
        <line x1={padX} y1={midY} x2={W - padX} y2={midY} stroke="#334155" strokeWidth="1" />
        <line
          x1={padX + step * 9}
          y1={8}
          x2={padX + step * 9}
          y2={H - 16}
          stroke="#1E293B"
          strokeDasharray="2 3"
        />

        {safeBins.map((b, idx) => {
          const isFuture = b.minute - 5 > effectiveCutoff;
          const diff = b.homePressure - b.awayPressure;
          const magnitude = Math.min(1, Math.abs(diff) / 42);
          const barH = Math.max(4, magnitude * maxBarH);
          const x = padX + idx * step + 2.5;
          const barW = Math.max(4, step - 5);
          const isHomeDom = diff >= 0;
          const isHovered = hoveredIdx === idx;
          const isScrubbedBin = scrubbedIdx === idx;
          const y = isHomeDom ? midY - barH : midY;

          return (
            <g
              key={b.minute}
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={() => onScrubMinute?.(b.minute)}
              className="cursor-pointer"
            >
              <rect
                x={padX + idx * step}
                y={6}
                width={step}
                height={H - 22}
                fill={
                  isScrubbedBin
                    ? 'rgba(245,158,11,0.12)'
                    : isHovered
                    ? 'rgba(148,163,184,0.08)'
                    : 'transparent'
                }
                rx="3"
              />
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx="2.5"
                fill={isHomeDom ? `url(#momH_${uid})` : `url(#momA_${uid})`}
                opacity={isFuture ? 0.22 : isHovered || isScrubbedBin ? 1 : 0.88}
              />
            </g>
          );
        })}

        {/* Tactical Shift Ticks */}
        {tacticalShifts.map((ts, idx) => {
          const tx = padX + (Math.min(90, Math.max(0, ts.minute)) / 90) * plotW;
          return (
            <polygon
              key={`mts_${ts.minute}_${idx}`}
              points={`${tx},4 ${tx + 3},8 ${tx},12 ${tx - 3},8`}
              fill={ts.side === 'home' ? '#F59E0B' : '#FB923C'}
              stroke="#070D1A"
              strokeWidth="0.8"
            >
              <title>{`${ts.minute}' — ${ts.label}`}</title>
            </polygon>
          );
        })}

        {/* Scrub Playhead Line */}
        {scrubMinute !== undefined && (
          <line
            x1={padX + (Math.min(90, Math.max(0, scrubMinute)) / 90) * plotW}
            y1={6}
            x2={padX + (Math.min(90, Math.max(0, scrubMinute)) / 90) * plotW}
            y2={H - 16}
            stroke="#F59E0B"
            strokeWidth="1.5"
            className="pointer-events-none"
          />
        )}

        {[0, 15, 30, 45, 60, 75, 90].map((m) => {
          const x = padX + (m / 90) * plotW;
          return (
            <text
              key={m}
              x={x}
              y={H - 3}
              textAnchor="middle"
              fill="#64748B"
              fontSize="8.5"
              className="font-mono tabular-nums"
            >
              {m}&apos;
            </text>
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 3. TERRITORIAL TILT 3-ZONE PITCH DOMINANCE STRIP
 * ========================================================================== */
interface TerritorialTiltProps {
  leftPct: number;
  midPct: number;
  rightPct: number;
  homeShort: string;
  awayShort: string;
  lang: Language;
}

export const TerritorialTiltBar: React.FC<TerritorialTiltProps> = ({
  leftPct,
  midPct,
  rightPct,
  homeShort,
  awayShort,
  lang,
}) => {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3">
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <h4 className="font-display text-xs font-bold text-slate-100">
          {lang === 'id' ? 'Peta Dominasi 3 Zona Lapangan' : '3-Zone Pitch Dominance'}
        </h4>
        <span className="font-mono text-[10px] text-slate-400">
          {homeShort} → {awayShort}
        </span>
      </div>

      {/* Mini SVG pitch backdrop with luminous 3-zone fill */}
      <div className="relative overflow-hidden rounded-lg border border-emerald-900/50 bg-[#071D18] p-1">
        <div className="grid grid-cols-3 gap-1 font-mono tabular-nums">
          <div className="relative overflow-hidden rounded bg-[#0E172A]/85 px-2 py-2 text-center">
            <div
              className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#38BDF8]/30 to-[#38BDF8]/10 transition-all duration-300"
              style={{ width: `${Math.min(100, leftPct * 1.4)}%` }}
            />
            <div className="relative z-10 text-sm font-extrabold text-[#38BDF8]">{leftPct}%</div>
            <div className="relative z-10 text-[9px] text-slate-400">
              {lang === 'id' ? `Area ${homeShort}` : `${homeShort} Third`}
            </div>
          </div>

          <div className="relative overflow-hidden rounded bg-[#0E172A]/85 px-2 py-2 text-center">
            <div
              className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-amber-400/25 to-amber-400/10 transition-all duration-300"
              style={{ width: `${Math.min(100, midPct * 1.4)}%` }}
            />
            <div className="relative z-10 text-sm font-extrabold text-amber-300">{midPct}%</div>
            <div className="relative z-10 text-[9px] text-slate-400">
              {lang === 'id' ? 'Zona Tengah' : 'Middle Third'}
            </div>
          </div>

          <div className="relative overflow-hidden rounded bg-[#0E172A]/85 px-2 py-2 text-center">
            <div
              className="pointer-events-none absolute inset-y-0 right-0 bg-gradient-to-l from-[#10B981]/35 to-[#10B981]/10 transition-all duration-300"
              style={{ width: `${Math.min(100, rightPct * 1.4)}%` }}
            />
            <div className="relative z-10 text-sm font-extrabold text-[#10B981]">{rightPct}%</div>
            <div className="relative z-10 text-[9px] text-slate-400">
              {lang === 'id' ? `Area ${awayShort}` : `${awayShort} Third`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. LIVE STAMINA & AUTO-SUB THRESHOLD VISUAL BAR CHART
 * ========================================================================== */
interface StaminaChartPlayer {
  id: string;
  name: string;
  position: string;
  stamina: number;
  rating: number;
  age?: number;
  yellowCard?: boolean;
  injured?: boolean;
}

interface LiveStaminaThresholdProps {
  players: StaminaChartPlayer[];
  fatigueThreshold: number;
  autoSubEnabled: boolean;
  youthMaxAge?: number;
  lang: Language;
  onSelectPlayer?: (playerId: string) => void;
}

export const LiveStaminaThresholdChart: React.FC<LiveStaminaThresholdProps> = ({
  players,
  fatigueThreshold,
  autoSubEnabled,
  youthMaxAge = 21,
  lang,
  onSelectPlayer,
}) => {
  const sorted = [...players].sort((a, b) => a.stamina - b.stamina);
  const belowCount = sorted.filter((p) => p.position !== 'GK' && p.stamina < fatigueThreshold).length;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold text-slate-100">
            {lang === 'id' ? 'Stamina XI & Batas Auto-Sub' : 'XI Stamina & Auto-Sub Line'}
          </h4>
          <p className="font-mono text-[10px] text-slate-400 tabular-nums">
            {lang === 'id'
              ? `Ambang ${fatigueThreshold}% · ${belowCount} pemain di bawah batas`
              : `Threshold ${fatigueThreshold}% · ${belowCount} below line`}
          </p>
        </div>
        <span
          className={`font-mono text-[10px] font-bold ${
            autoSubEnabled ? 'text-[#10B981]' : 'text-slate-500'
          }`}
        >
          {autoSubEnabled ? 'AUTO ON' : 'MANUAL'}
        </span>
      </div>

      <div className="relative space-y-1.5">
        {sorted.map((p) => {
          const pct = Math.max(4, Math.min(100, Math.round(p.stamina)));
          const isLow = p.position !== 'GK' && pct < fatigueThreshold;
          const isYouth = (p.age ?? 25) <= youthMaxAge;
          const barGrad =
            pct >= 72
              ? 'from-[#059669] to-[#10B981]'
              : pct >= fatigueThreshold
              ? 'from-amber-600 to-amber-400'
              : 'from-red-600 to-rose-400';

          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPlayer?.(p.id)}
              className={`group flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors ${
                isLow ? 'bg-red-500/10 hover:bg-red-500/15' : 'hover:bg-[#152238]/60'
              }`}
            >
              <span className="w-7 shrink-0 font-mono text-[10px] font-semibold text-slate-400">
                {p.position}
              </span>
              <span className="w-24 shrink-0 truncate text-[11px] font-medium text-slate-200">
                {p.name.split(' ').slice(-1)[0]}
                {isYouth && <span className="ml-1 font-mono text-[9px] text-[#38BDF8]">U{youthMaxAge}</span>}
              </span>

              {/* Visual Bar Track with Vertical Threshold Line */}
              <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-[#070D1A]">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${barGrad} transition-all duration-300`}
                  style={{ width: `${pct}%` }}
                />
                <div
                  className="pointer-events-none absolute inset-y-0 border-r border-dashed border-amber-300/90"
                  style={{ left: `${fatigueThreshold}%` }}
                />
              </div>

              <span
                className={`w-9 shrink-0 text-right font-mono text-[10px] font-bold tabular-nums ${
                  isLow ? 'text-red-400' : pct >= 72 ? 'text-[#10B981]' : 'text-amber-300'
                }`}
              >
                {pct}%
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. LUMINOUS 6-AXIS TACTICAL / SQUAD RADAR CHART (SPIDER GRAPHIC)
 * ========================================================================== */
export interface RadarAxisItem {
  label: string;
  primary: number; // 0..100
  secondary?: number; // 0..100 (optional for 2-team comparison)
  rawPrimary?: string;
  rawSecondary?: string;
}

interface TacticalRadarProps {
  title: string;
  subtitle?: string;
  axes: RadarAxisItem[];
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: number;
}

export const TacticalRadarChart: React.FC<TacticalRadarProps> = ({
  title,
  subtitle,
  axes,
  primaryLabel,
  secondaryLabel,
  primaryColor = '#10B981',
  secondaryColor = '#38BDF8',
  size = 240,
}) => {
  const uid = useId().replace(/:/g, '');
  const [activeAxis, setActiveAxis] = useState<number | null>(null);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;
  const n = Math.max(3, axes.length);

  const pointAt = (index: number, pct: number) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / n;
    const r = (Math.max(5, Math.min(100, pct)) / 100) * radius;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const polygonPoints = (vals: number[]) =>
    vals
      .map((v, i) => {
        const pt = pointAt(i, v);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  const hasSecondary = axes.some((a) => a.secondary !== undefined);
  const focused = activeAxis !== null ? axes[activeAxis] : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold text-slate-100">{title}</h4>
          {subtitle && <p className="text-[10px] text-slate-400">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold">
          <span style={{ color: primaryColor }}>{primaryLabel}</span>
          {hasSecondary && secondaryLabel && (
            <>
              <span className="text-slate-600">vs</span>
              <span style={{ color: secondaryColor }}>{secondaryLabel}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col items-center">
        <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[260px] select-none overflow-visible">
          <defs>
            <radialGradient id={`radP_${uid}`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor={primaryColor} stopOpacity="0.45" />
              <stop offset="100%" stopColor={primaryColor} stopOpacity="0.12" />
            </radialGradient>
            <radialGradient id={`radS_${uid}`} cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor={secondaryColor} stopOpacity="0.38" />
              <stop offset="100%" stopColor={secondaryColor} stopOpacity="0.08" />
            </radialGradient>
            <filter id={`radGlow_${uid}`} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="2.4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Concentric spider rings */}
          {[25, 50, 75, 100].map((ring) => (
            <polygon
              key={ring}
              points={polygonPoints(axes.map(() => ring))}
              fill="none"
              stroke={ring === 100 ? '#334155' : '#1E293B'}
              strokeWidth={ring === 100 ? '1.2' : '0.9'}
              strokeDasharray={ring === 50 ? '2 2' : undefined}
            />
          ))}

          {/* Axis spokes + labels */}
          {axes.map((a, idx) => {
            const edge = pointAt(idx, 100);
            const lbl = pointAt(idx, 122);
            const isActive = activeAxis === idx;
            return (
              <g
                key={a.label}
                onMouseEnter={() => setActiveAxis(idx)}
                onMouseLeave={() => setActiveAxis(null)}
                className="cursor-pointer"
              >
                <line
                  x1={cx}
                  y1={cy}
                  x2={edge.x}
                  y2={edge.y}
                  stroke={isActive ? '#64748B' : '#1E293B'}
                  strokeWidth={isActive ? '1.5' : '1'}
                />
                <text
                  x={lbl.x}
                  y={lbl.y + 3}
                  textAnchor="middle"
                  fill={isActive ? '#FFFFFF' : '#94A3B8'}
                  fontSize="9.5"
                  fontWeight={isActive ? '700' : '600'}
                >
                  {a.label}
                </text>
              </g>
            );
          })}

          {/* Secondary Team Polygon */}
          {hasSecondary && (
            <polygon
              points={polygonPoints(axes.map((a) => a.secondary ?? 0))}
              fill={`url(#radS_${uid})`}
              stroke={secondaryColor}
              strokeWidth="2"
              filter={`url(#radGlow_${uid})`}
            />
          )}

          {/* Primary Team Polygon */}
          <polygon
            points={polygonPoints(axes.map((a) => a.primary))}
            fill={`url(#radP_${uid})`}
            stroke={primaryColor}
            strokeWidth="2.2"
            filter={`url(#radGlow_${uid})`}
          />

          {/* Glowing Vertex Dots */}
          {axes.map((a, idx) => {
            const ptP = pointAt(idx, a.primary);
            const isActive = activeAxis === idx;
            return (
              <g key={`dots_${idx}`} onMouseEnter={() => setActiveAxis(idx)} onMouseLeave={() => setActiveAxis(null)}>
                {hasSecondary && a.secondary !== undefined && (
                  <circle
                    cx={pointAt(idx, a.secondary).x}
                    cy={pointAt(idx, a.secondary).y}
                    r={isActive ? 4.4 : 2.8}
                    fill={secondaryColor}
                    stroke="#070D1A"
                    strokeWidth="1.2"
                  />
                )}
                <circle
                  cx={ptP.x}
                  cy={ptP.y}
                  r={isActive ? 4.8 : 3.2}
                  fill={primaryColor}
                  stroke="#070D1A"
                  strokeWidth="1.2"
                />
              </g>
            );
          })}
        </svg>

        {/* Interactive Axis Comparison Readout */}
        <div className="mt-1 flex min-h-[26px] w-full items-center justify-between rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-1 font-mono text-[11px] tabular-nums">
          {focused ? (
            <>
              <span className="text-slate-300">{focused.label}</span>
              <span className="flex items-center gap-2 font-bold">
                <span style={{ color: primaryColor }}>{focused.rawPrimary ?? Math.round(focused.primary)}</span>
                {hasSecondary && (
                  <>
                    <span className="text-slate-600">vs</span>
                    <span style={{ color: secondaryColor }}>
                      {focused.rawSecondary ?? Math.round(focused.secondary ?? 0)}
                    </span>
                  </>
                )}
              </span>
            </>
          ) : (
            <span className="w-full text-center text-[10px] text-slate-500">
              Hover axis to compare exact values
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. MATCH PLAYER RATING DISTRIBUTION HORIZONTAL BAR CHART
 * ========================================================================== */
interface MatchRatingBarProps {
  ratings: MatchPlayerRating[];
  homeClubId: string;
  homeShort: string;
  awayShort: string;
  playersMap: Record<string, Player>;
  lang: Language;
}

export const MatchRatingBarChart: React.FC<MatchRatingBarProps> = ({
  ratings,
  homeClubId,
  homeShort,
  awayShort,
  playersMap,
  lang,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const topRows = [...ratings].sort((a, b) => b.rating - a.rating).slice(0, 12);
  const focused = topRows.find((r) => r.playerId === hoveredId) ?? topRows[0];

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold text-slate-100">
            {lang === 'id' ? 'Distribusi Rating Pemain Terbaik' : 'Top Match Rating Distribution'}
          </h4>
          {focused && (
            <p className="font-mono text-[10px] text-slate-400 tabular-nums">
              {focused.name} · {focused.goals}G {focused.assists}A · xG {focused.xG.toFixed(2)} ·{' '}
              {focused.passesCompleted}/{focused.passesAttempted} pass
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold">
          <span className="text-[#10B981]">{homeShort}</span>
          <span className="text-slate-600">·</span>
          <span className="text-[#38BDF8]">{awayShort}</span>
        </div>
      </div>

      <div className="space-y-1.5">
        {topRows.map((r, idx) => {
          const isHome = r.clubId === homeClubId;
          const pct = Math.max(10, Math.min(100, ((r.rating - 4.5) / 5.5) * 100));
          const age = playersMap[r.playerId]?.age;
          const isYouth = age !== undefined && age <= 21;
          const isHigh = r.rating >= 7.5;
          return (
            <div
              key={r.playerId}
              onMouseEnter={() => setHoveredId(r.playerId)}
              className={`flex items-center gap-2 rounded-md px-1.5 py-1 transition-colors ${
                hoveredId === r.playerId ? 'bg-[#152238]/80' : ''
              }`}
            >
              <span className="w-4 shrink-0 font-mono text-[10px] text-slate-500 tabular-nums">
                {idx + 1}
              </span>
              <span className="w-28 shrink-0 truncate text-[11px] font-medium text-slate-200">
                {r.name.split(' ').slice(-1)[0]}
                {isYouth && <span className="ml-1 font-mono text-[9px] text-amber-300">U21</span>}
              </span>
              <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-[#070D1A]">
                <div
                  className={`animate-gt-bar-x h-full rounded-full bg-gradient-to-r ${
                    isHome ? 'from-[#059669] to-[#34D399]' : 'from-[#0284C7] to-[#38BDF8]'
                  }`}
                  style={{ width: `${pct}%`, animationDelay: `${idx * 25}ms` }}
                />
                {/* 6.0 Warning & 7.5 Elite Benchmark Lines */}
                <div
                  className="pointer-events-none absolute inset-y-0 border-r border-dashed border-rose-400/55"
                  style={{ left: `${((6.0 - 4.5) / 5.5) * 100}%` }}
                />
                <div
                  className="pointer-events-none absolute inset-y-0 border-r border-dashed border-amber-400/75"
                  style={{ left: `${((7.5 - 4.5) / 5.5) * 100}%` }}
                />
              </div>
              <span
                className={`w-8 shrink-0 text-right font-mono text-[11px] font-bold tabular-nums ${
                  isHigh ? 'text-amber-300' : isHome ? 'text-[#10B981]' : 'text-[#38BDF8]'
                }`}
              >
                {r.rating.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. SQUAD AGE vs CA / POTENTIAL SCATTER PLOT (CLICKABLE INTERACTIVE)
 * ========================================================================== */
interface AgePotentialScatterProps {
  players: Player[];
  lang: Language;
  onInspectPlayer: (player: Player) => void;
}

export const SquadAgePotentialScatter: React.FC<AgePotentialScatterProps> = ({
  players,
  lang,
  onInspectPlayer,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hovered, setHovered] = useState<Player | null>(null);

  const W = 520;
  const H = 250;
  const padL = 36;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const minAge = 16;
  const maxAge = 38;
  const minVal = 35;
  const maxVal = 95;

  const toX = (age: number) => padL + ((Math.max(minAge, Math.min(maxAge, age)) - minAge) / (maxAge - minAge)) * plotW;
  const toY = (val: number) => padT + plotH - ((Math.max(minVal, Math.min(maxVal, val)) - minVal) / (maxVal - minVal)) * plotH;

  const posColors: Record<string, string> = {
    GK: '#F59E0B',
    DEF: '#38BDF8',
    MID: '#10B981',
    FWD: '#F43F5E',
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold text-slate-100">
            {lang === 'id' ? 'Peta Sebaran Usia vs CA & Potensi Skuad' : 'Squad Age vs Current Ability & Potential'}
          </h4>
          <p className="text-[10px] text-slate-400">
            {hovered
              ? `${hovered.name} (${hovered.position}) · ${hovered.age} th · CA ${hovered.ca} → PA ${hovered.dynamicPa} (+${Math.max(0, hovered.dynamicPa - hovered.ca)})`
              : lang === 'id'
              ? 'Garis vertikal menunjukkan ruang potensi PA · Klik titik untuk profil pemain'
              : 'Vertical whiskers show PA headroom · Click any node to inspect player'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 font-mono text-[10px] font-semibold">
          <span className="text-[#F59E0B]">GK</span>
          <span className="text-[#38BDF8]">DEF</span>
          <span className="text-[#10B981]">MID</span>
          <span className="text-[#F43F5E]">FWD</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none overflow-visible">
        <defs>
          <linearGradient id={`youthZone_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`peakZone_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Youth Core Zone (16-21) & Peak Years Zone (24-29) */}
        <rect
          x={toX(16)}
          y={padT}
          width={toX(21.5) - toX(16)}
          height={plotH}
          fill={`url(#youthZone_${uid})`}
          rx="4"
        />
        <text x={toX(18.7)} y={padT + 12} textAnchor="middle" fill="#10B981" fontSize="8.5" fontWeight="700">
          {lang === 'id' ? 'INTI MUDA ≤21' : 'YOUTH ≤21'}
        </text>

        <rect
          x={toX(24)}
          y={padT}
          width={toX(29.5) - toX(24)}
          height={plotH}
          fill={`url(#peakZone_${uid})`}
          rx="4"
        />
        <text x={toX(26.7)} y={padT + 12} textAnchor="middle" fill="#38BDF8" fontSize="8.5" fontWeight="700">
          {lang === 'id' ? 'USIA EMAS 24–29' : 'PEAK 24–29'}
        </text>

        {/* Horizontal CA gridlines */}
        {[40, 55, 70, 85].map((v) => (
          <g key={v}>
            <line x1={padL} y1={toY(v)} x2={W - padR} y2={toY(v)} stroke="#1E293B" strokeDasharray="3 3" />
            <text x={padL - 6} y={toY(v) + 3} textAnchor="end" fill="#64748B" fontSize="9" className="font-mono">
              {v}
            </text>
          </g>
        ))}

        {/* Age X ticks */}
        {[17, 21, 25, 29, 33, 37].map((age) => (
          <text key={age} x={toX(age)} y={H - 8} textAnchor="middle" fill="#64748B" fontSize="9" className="font-mono">
            {age}
          </text>
        ))}

        {/* Player Nodes + PA Whiskers */}
        {players.map((p) => {
          const cat = getPositionCategory(p.position);
          const color = posColors[cat] ?? '#38BDF8';
          const cx = toX(p.age);
          const cy = toY(p.ca);
          const paY = toY(p.dynamicPa);
          const isHov = hovered?.id === p.id;
          const hasRoom = p.dynamicPa > p.ca + 2;

          return (
            <g
              key={p.id}
              onMouseEnter={() => setHovered(p)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onInspectPlayer(p)}
              className="cursor-pointer"
            >
              {hasRoom && (
                <>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={cx}
                    y2={paY}
                    stroke={color}
                    strokeWidth={isHov ? '2' : '1.1'}
                    strokeDasharray="2 2"
                    opacity={isHov ? 0.95 : 0.45}
                  />
                  <circle cx={cx} cy={paY} r={isHov ? 2.8 : 1.8} fill={color} opacity={isHov ? 1 : 0.55} />
                </>
              )}
              {isHov && <circle cx={cx} cy={cy} r="9" fill={color} opacity="0.24" />}
              <circle
                cx={cx}
                cy={cy}
                r={isHov ? 5.6 : p.isAcademy ? 3.5 : 4.2}
                fill={color}
                stroke={isHov ? '#FFFFFF' : '#070D1A'}
                strokeWidth={isHov ? '1.8' : '1.2'}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 8. LUMINOUS RADIAL GAUGE (CLUB HUB TELEMETRY)
 * ========================================================================== */
interface ClubRadialGaugeProps {
  label: string;
  value: number; // 0..100
  displayValue?: string;
  accentHex: string;
  sublabel?: string;
}

export const ClubRadialGauge: React.FC<ClubRadialGaugeProps> = ({
  label,
  value,
  displayValue,
  accentHex,
  sublabel,
}) => {
  const uid = useId().replace(/:/g, '');
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const r = 28;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);

  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-800 bg-[#0A1222] px-2.5 py-3 text-center">
      <div className="relative flex h-[70px] w-[70px] items-center justify-center">
        <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90">
          <defs>
            <filter id={`gGlow_${uid}`} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <circle cx="36" cy="36" r={r} fill="none" stroke="#152238" strokeWidth="6" />
          <circle
            cx="36"
            cy="36"
            r={r}
            fill="none"
            stroke={accentHex}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            filter={`url(#gGlow_${uid})`}
            className="transition-[stroke-dashoffset] duration-500"
          />
        </svg>
        <span className="absolute font-mono text-sm font-extrabold text-white tabular-nums">
          {displayValue ?? `${clamped}%`}
        </span>
      </div>
      <div className="mt-1.5 font-display text-[11px] font-bold text-slate-200">{label}</div>
      {sublabel && <div className="mt-0.5 text-[10px] text-slate-400">{sublabel}</div>}
    </div>
  );
};

/* ============================================================================
 * 9. SEASON POINTS CURVE & GOALS FOR / AGAINST DUAL CHART (CLUB HUB)
 * ========================================================================== */
export interface SeasonMatchPoint {
  week: number;
  opponentShort: string;
  gf: number;
  ga: number;
  cumPoints: number;
  result: 'W' | 'D' | 'L';
}

interface SeasonTrendProps {
  points: SeasonMatchPoint[];
  lang: Language;
}

export const SeasonTrendChart: React.FC<SeasonTrendProps> = ({ points, lang }) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4 text-center">
        <div className="font-display text-xs font-bold text-slate-200">
          {lang === 'id' ? 'Tren Poin & Gol Musim Ini' : 'Season Points & Goals Trend'}
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          {lang === 'id'
            ? 'Kurva akumulasi poin & produktivitas gol akan muncul otomatis setelah laga pertama dimainkan.'
            : 'Cumulative points curve and goals chart will populate automatically after your first match.'}
        </p>
      </div>
    );
  }

  const W = 440;
  const H = 165;
  const padL = 28;
  const padR = 12;
  const padT = 16;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxPts = Math.max(9, points[points.length - 1].cumPoints + 3);
  const maxGoals = Math.max(4, ...points.map((p) => Math.max(p.gf, p.ga)));

  const toX = (i: number) =>
    points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
  const toYPts = (v: number) => padT + plotH - (v / maxPts) * plotH;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toYPts(p.cumPoints).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${toX(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${toX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const focused = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold text-slate-100">
            {lang === 'id' ? 'Tren Poin & Produktivitas Gol' : 'Season Points & Goals Trend'}
          </h4>
          {focused && (
            <p className="font-mono text-[10px] text-slate-400 tabular-nums">
              W{focused.week} vs {focused.opponentShort} ({focused.gf}-{focused.ga} · {focused.result}) ·{' '}
              <span className="text-[#10B981]">{focused.cumPoints} pts</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span className="text-[#10B981]">{lang === 'id' ? 'Poin / GF' : 'Pts / GF'}</span>
          <span className="text-slate-600">·</span>
          <span className="text-rose-400">GA</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" onMouseLeave={() => setHoveredIdx(null)}>
        <defs>
          <linearGradient id={`ptsArea_${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, Math.round(maxPts / 2), maxPts].map((v) => (
          <g key={v}>
            <line x1={padL} y1={toYPts(v)} x2={W - padR} y2={toYPts(v)} stroke="#1E293B" strokeDasharray="3 3" />
            <text x={padL - 5} y={toYPts(v) + 3} textAnchor="end" fill="#64748B" fontSize="8.5" className="font-mono">
              {v}
            </text>
          </g>
        ))}

        {/* Goals For & Against subtle vertical bars behind curve */}
        {points.map((p, i) => {
          const cx = toX(i);
          const gfH = (p.gf / maxGoals) * (plotH * 0.48);
          const gaH = (p.ga / maxGoals) * (plotH * 0.48);
          const barW = Math.max(3, Math.min(8, plotW / Math.max(6, points.length * 3)));
          return (
            <g key={`bar_${p.week}_${i}`} onMouseEnter={() => setHoveredIdx(i)} className="cursor-pointer">
              <rect
                x={cx - barW - 1}
                y={padT + plotH - gfH}
                width={barW}
                height={gfH}
                rx="1.5"
                fill="#10B981"
                opacity={hoveredIdx === i ? 0.85 : 0.32}
              />
              <rect
                x={cx + 1}
                y={padT + plotH - gaH}
                width={barW}
                height={gaH}
                rx="1.5"
                fill="#F43F5E"
                opacity={hoveredIdx === i ? 0.85 : 0.34}
              />
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#ptsArea_${uid})`} />
        <path d={linePath} fill="none" stroke="#10B981" strokeWidth="2.3" className="animate-gt-draw" />

        {points.map((p, i) => {
          const cx = toX(i);
          const cy = toYPts(p.cumPoints);
          const isHov = hoveredIdx === i;
          const dotColor = p.result === 'W' ? '#10B981' : p.result === 'D' ? '#F59E0B' : '#F43F5E';
          return (
            <g key={`dot_${p.week}_${i}`} onMouseEnter={() => setHoveredIdx(i)} className="cursor-pointer">
              {isHov && <circle cx={cx} cy={cy} r="7" fill={dotColor} opacity="0.25" />}
              <circle cx={cx} cy={cy} r={isHov ? 4 : 2.8} fill={dotColor} stroke="#070D1A" strokeWidth="1.2" />
              {(points.length <= 10 || i % Math.ceil(points.length / 8) === 0 || i === points.length - 1) && (
                <text x={cx} y={H - 5} textAnchor="middle" fill="#64748B" fontSize="8" className="font-mono">
                  W{p.week}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 10. FINANCIAL CASHFLOW GRADIENT BAR CHART (CLUB HUB)
 * ========================================================================== */
export interface CashflowBarItem {
  label: string;
  amount: number; // positive = income, negative = expense
}

interface CashflowChartProps {
  items: CashflowBarItem[];
  formatMoney: (val: number) => string;
  lang: Language;
}

export const CashflowVisualChart: React.FC<CashflowChartProps> = ({ items, formatMoney, lang }) => {
  const maxAbs = Math.max(1, ...items.map((i) => Math.abs(i.amount)));
  const net = items.reduce((sum, i) => sum + i.amount, 0);

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h4 className="font-display text-xs font-bold text-slate-100">
          {lang === 'id' ? 'Visual Arus Kas Klub' : 'Club Cashflow Breakdown'}
        </h4>
        <span
          className={`font-mono text-[11px] font-bold tabular-nums ${
            net >= 0 ? 'text-[#10B981]' : 'text-rose-400'
          }`}
        >
          {net >= 0 ? '+' : ''}
          {formatMoney(net)}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="py-3 text-center text-[11px] text-slate-500">
          {lang === 'id' ? 'Belum ada transaksi buku besar.' : 'No ledger transactions recorded yet.'}
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item, idx) => {
            const isPos = item.amount >= 0;
            const pct = Math.max(6, Math.round((Math.abs(item.amount) / maxAbs) * 100));
            return (
              <div key={item.label}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">{item.label}</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      isPos ? 'text-[#10B981]' : 'text-rose-400'
                    }`}
                  >
                    {isPos ? '+' : ''}
                    {formatMoney(item.amount)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#070D1A]">
                  <div
                    className={`animate-gt-bar-x h-full rounded-full bg-gradient-to-r ${
                      isPos ? 'from-[#059669] to-[#34D399]' : 'from-rose-600 to-rose-400'
                    }`}
                    style={{ width: `${pct}%`, animationDelay: `${idx * 35}ms` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 11. LUMINOUS SHOT EFFICIENCY & CONVERSION DONUT RING (HOME vs AWAY)
 * ========================================================================== */
interface ShotDonutTeamData {
  shortName: string;
  goals: number;
  shotsOnTarget: number;
  totalShots: number;
  xG: number;
  accentHex: string;
}

interface ShotConversionDonutProps {
  home: ShotDonutTeamData;
  away: ShotDonutTeamData;
  lang: Language;
}

export const ShotConversionDonutChart: React.FC<ShotConversionDonutProps> = ({
  home,
  away,
  lang,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const renderRing = (team: ShotDonutTeamData, sideKey: 'H' | 'A') => {
    const total = Math.max(0, team.totalShots);
    const goals = Math.min(total, Math.max(0, team.goals));
    const saved = Math.max(0, Math.min(total - goals, team.shotsOnTarget - goals));
    const offTarget = Math.max(0, total - goals - saved);
    const convPct = total > 0 ? Math.round((goals / total) * 100) : 0;

    const r = 34;
    const circ = 2 * Math.PI * r;
    const denom = Math.max(1, total);
    const segs = [
      {
        id: `${sideKey}_goal`,
        label: lang === 'id' ? 'Gol' : 'Goals',
        count: goals,
        color: '#10B981',
      },
      {
        id: `${sideKey}_saved`,
        label: lang === 'id' ? 'Tepat (Ditepis)' : 'On Target (Saved)',
        count: saved,
        color: '#38BDF8',
      },
      {
        id: `${sideKey}_off`,
        label: lang === 'id' ? 'Melenceng / Blok' : 'Off Target / Blocked',
        count: offTarget,
        color: '#475569',
      },
    ];

    let accRatio = 0;
    const activeSeg = segs.find((s) => s.id === hoveredKey);

    return (
      <div className="flex flex-col items-center rounded-lg border border-slate-800/80 bg-[#070D1A] p-2.5">
        <div className="mb-1 flex w-full items-center justify-between text-[11px]">
          <span className="font-display font-bold" style={{ color: team.accentHex }}>
            {team.shortName}
          </span>
          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
            xG {team.xG.toFixed(2)}
          </span>
        </div>

        <div className="relative flex h-[86px] w-[86px] items-center justify-center">
          <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90">
            <defs>
              <filter id={`shGlow_${uid}_${sideKey}`} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="1.8" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <circle cx="44" cy="44" r={r} fill="none" stroke="#152238" strokeWidth="8" />
            {total > 0 &&
              segs.map((seg) => {
                if (seg.count <= 0) return null;
                const ratio = seg.count / denom;
                const dashLen = Math.max(2, ratio * circ - 1.5);
                const dashOffset = -accRatio * circ;
                accRatio += ratio;
                const isHov = hoveredKey === seg.id;
                return (
                  <circle
                    key={seg.id}
                    cx="44"
                    cy="44"
                    r={r}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHov ? '10' : '8'}
                    strokeDasharray={`${dashLen} ${circ}`}
                    strokeDashoffset={dashOffset}
                    filter={seg.id.endsWith('_goal') ? `url(#shGlow_${uid}_${sideKey})` : undefined}
                    onMouseEnter={() => setHoveredKey(seg.id)}
                    onMouseLeave={() => setHoveredKey(null)}
                    className="cursor-pointer transition-all duration-200"
                  />
                );
              })}
          </svg>
          <div className="pointer-events-none absolute text-center">
            <div className="font-mono text-sm font-extrabold text-white tabular-nums">{convPct}%</div>
            <div className="font-mono text-[9px] text-slate-400 tabular-nums">
              {goals}/{total}
            </div>
          </div>
        </div>

        <div className="mt-1.5 min-h-[16px] text-center font-mono text-[10px] text-slate-300 tabular-nums">
          {activeSeg
            ? `${activeSeg.label}: ${activeSeg.count}`
            : `${goals}G · ${saved} OT · ${offTarget} Off`}
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-xs font-bold text-slate-100">
            {lang === 'id' ? 'Ring Efisiensi & Konversi Tembakan' : 'Shot Efficiency & Conversion Rings'}
          </h4>
          <p className="text-[10px] text-slate-400">
            {lang === 'id'
              ? 'Proporsi Gol, Tepat Sasaran & Melenceng · Arahkan ke segmen'
              : 'Goals, On-Target Saved & Off-Target breakdown · Hover segments'}
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-[9.5px] font-semibold">
          <span className="text-[#10B981]">{lang === 'id' ? 'Gol' : 'Goal'}</span>
          <span className="text-[#38BDF8]">OT</span>
          <span className="text-slate-400">Off</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {renderRing(home, 'H')}
        {renderRing(away, 'A')}
      </div>
    </div>
  );
};

