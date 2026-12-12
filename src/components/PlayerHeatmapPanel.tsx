import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Clock,
  Crosshair,
  Flame,
  Info,
  Shield,
  Users,
} from 'lucide-react';
import {
  Club,
  Language,
  MatchPlayerRating,
  MatchRecord,
  PlayerHeatmapBucket,
  PlayerHeatmapPhase,
} from '../types/game';
import { ClubBadge } from './ClubBadge';

type AnalysisMode = 'HEATMAP' | 'AVERAGE_POSITIONS';
type TeamScope = 'ALL' | 'HOME' | 'AWAY';

export interface PlayerHeatmapPanelProps {
  match: MatchRecord;
  homeClub: Club;
  awayClub: Club;
  lang: Language;
  /** Optional controlled selected player ID from parent (e.g. Key Findings card) */
  initialPlayerId?: string;
  /** Optional compact mode when embedded inside Key Findings detail pane */
  compact?: boolean;
  /** Optional lookup for player shirt numbers when match record predates shirtNumber field */
  getPlayerShirtNumber?: (playerId: string) => number | undefined;
}

interface ResolvedGrid {
  cols: number;
  rows: number;
  grid: number[];
  samples: number;
  maxValue: number;
  isLegacy6x8: boolean;
}

interface AvgPosNode {
  player: MatchPlayerRating;
  isHome: boolean;
  avgX: number; // 0..100
  avgY: number; // 0..100
  samples: number;
}

const PHASE_OPTIONS: Array<{
  id: PlayerHeatmapPhase;
  labelId: string;
  labelEn: string;
}> = [
  { id: 'ALL', labelId: 'Seluruh Laga', labelEn: 'Full Match' },
  { id: 'FIRST_HALF', labelId: 'Babak 1', labelEn: '1st Half' },
  { id: 'SECOND_HALF', labelId: 'Babak 2', labelEn: '2nd Half' },
  { id: 'ATTACKING', labelId: 'Saat Menyerang', labelEn: 'In Possession' },
  { id: 'DEFENDING', labelId: 'Saat Bertahan', labelEn: 'Out of Poss.' },
];

function getBucketForPhase(
  player: MatchPlayerRating,
  phase: PlayerHeatmapPhase,
): PlayerHeatmapBucket | undefined {
  const tel = player.activityTelemetry;
  if (!tel) return undefined;
  switch (phase) {
    case 'FIRST_HALF':
      return tel.firstHalf;
    case 'SECOND_HALF':
      return tel.secondHalf;
    case 'ATTACKING':
      return tel.attacking;
    case 'DEFENDING':
      return tel.defending;
    case 'ALL':
    default:
      return tel.all;
  }
}

function hasLegacyHeatGrid(player: MatchPlayerRating): boolean {
  if (!player.heatGrid || player.heatGrid.length === 0) return false;
  for (let r = 0; r < player.heatGrid.length; r++) {
    const row = player.heatGrid[r];
    if (!row) continue;
    for (let c = 0; c < row.length; c++) {
      if (row[c] > 0) return true;
    }
  }
  return false;
}

/**
 * Football analytics color ramp:
 * Low = Blue -> Medium = Green -> High = Yellow -> Very High = Red
 */
function sampleHeatmapColor(t: number): [number, number, number, number] {
  const v = Math.max(0, Math.min(1, t));
  if (v < 0.08) return [0, 0, 0, 0];

  const stops: Array<{ p: number; r: number; g: number; b: number; a: number }> = [
    { p: 0.08, r: 29, g: 78, b: 216, a: 28 },   // Soft Blue
    { p: 0.28, r: 14, g: 165, b: 233, a: 135 }, // Blue / Cyan (low)
    { p: 0.50, r: 16, g: 185, b: 129, a: 182 }, // Green (medium)
    { p: 0.74, r: 250, g: 204, b: 21, a: 216 }, // Yellow (high)
    { p: 1.00, r: 239, g: 68, b: 68, a: 238 },  // Red (very high)
  ];

  let lo = stops[0];
  let hi = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (v >= stops[i].p && v <= stops[i + 1].p) {
      lo = stops[i];
      hi = stops[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, hi.p - lo.p);
  const f = (v - lo.p) / span;
  return [
    Math.round(lo.r + (hi.r - lo.r) * f),
    Math.round(lo.g + (hi.g - lo.g) * f),
    Math.round(lo.b + (hi.b - lo.b) * f),
    Math.round(lo.a + (hi.a - lo.a) * f),
  ];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getShortLastName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const last = parts[parts.length - 1] ?? name;
  return last.length > 10 ? `${last.slice(0, 9)}.` : last;
}

/**
 * Separable Gaussian smoothing on the low-res density grid before bilinear upscaling
 * produces silky-smooth, professional heat contours without blocky tiles or per-frame cost.
 */
function smoothGrid(grid: number[], cols: number, rows: number, sigma: number): Float32Array {
  const radius = Math.max(1, Math.ceil(sigma * 2.2));
  const kernel: number[] = [];
  let kSum = 0;
  for (let i = -radius; i <= radius; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel.push(w);
    kSum += w;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= kSum;

  const temp = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const rowOff = r * cols;
    for (let c = 0; c < cols; c++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sc = Math.max(0, Math.min(cols - 1, c + k));
        acc += grid[rowOff + sc] * kernel[k + radius];
      }
      temp[rowOff + c] = acc;
    }
  }

  const out = new Float32Array(cols * rows);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sr = Math.max(0, Math.min(rows - 1, r + k));
        acc += temp[sr * cols + c] * kernel[k + radius];
      }
      out[r * cols + c] = acc;
    }
  }
  return out;
}

const HeatmapCanvas: React.FC<{
  resolved: ResolvedGrid;
  className?: string;
}> = React.memo(({ resolved, className }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Render to a crisp 210x136 offscreen density buffer (exact 105:68 aspect ratio)
    const bufW = 210;
    const bufH = 136;
    canvas.width = bufW;
    canvas.height = bufH;

    const { cols, rows, grid, isLegacy6x8 } = resolved;
    const sigma = isLegacy6x8 ? 0.95 : 1.35;
    const smoothed = smoothGrid(grid, cols, rows, sigma);

    let maxSmoothed = 0;
    for (let i = 0; i < smoothed.length; i++) {
      if (smoothed[i] > maxSmoothed) maxSmoothed = smoothed[i];
    }

    ctx.clearRect(0, 0, bufW, bufH);
    if (maxSmoothed <= 0) return;

    const img = ctx.createImageData(bufW, bufH);
    const data = img.data;

    for (let y = 0; y < bufH; y++) {
      const fy = ((y + 0.5) / bufH) * rows - 0.5;
      const y0 = Math.max(0, Math.min(rows - 1, Math.floor(fy)));
      const y1 = Math.max(0, Math.min(rows - 1, y0 + 1));
      const ty = Math.max(0, Math.min(1, fy - y0));

      for (let x = 0; x < bufW; x++) {
        const fx = ((x + 0.5) / bufW) * cols - 0.5;
        const x0 = Math.max(0, Math.min(cols - 1, Math.floor(fx)));
        const x1 = Math.max(0, Math.min(cols - 1, x0 + 1));
        const tx = Math.max(0, Math.min(1, fx - x0));

        const v00 = smoothed[y0 * cols + x0];
        const v10 = smoothed[y0 * cols + x1];
        const v01 = smoothed[y1 * cols + x0];
        const v11 = smoothed[y1 * cols + x1];

        const top = v00 + (v10 - v00) * tx;
        const bot = v01 + (v11 - v01) * tx;
        const raw = top + (bot - top) * ty;

        // Mild gamma curve brings out subtle blue/green low-activity corridors cleanly
        const norm = Math.pow(Math.max(0, Math.min(1, raw / maxSmoothed)), 0.82);
        const [r, g, b, a] = sampleHeatmapColor(norm);
        const idx = (y * bufW + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [resolved]);

  return (
    <canvas
      ref={canvasRef}
      className={className ?? 'pointer-events-none absolute inset-0 h-full w-full'}
      style={{ imageRendering: 'auto' }}
    />
  );
});
HeatmapCanvas.displayName = 'HeatmapCanvas';

export const PlayerHeatmapPanel: React.FC<PlayerHeatmapPanelProps> = ({
  match,
  homeClub,
  awayClub,
  lang,
  initialPlayerId = '',
  compact = false,
  getPlayerShirtNumber,
}) => {
  const [mode, setMode] = useState<AnalysisMode>('HEATMAP');
  const [teamScope, setTeamScope] = useState<TeamScope>('HOME');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(initialPlayerId);
  const [phase, setPhase] = useState<PlayerHeatmapPhase>('ALL');

  useEffect(() => {
    if (initialPlayerId) {
      setSelectedPlayerId(initialPlayerId);
      const found = match.playerRatings.find((p) => p.playerId === initialPlayerId);
      if (found) {
        setTeamScope(found.clubId === match.homeClubId ? 'HOME' : 'AWAY');
      }
    }
  }, [initialPlayerId, match.playerRatings, match.homeClubId]);

  // Reset invalid player selection when switching match
  useEffect(() => {
    if (selectedPlayerId && !match.playerRatings.some((p) => p.playerId === selectedPlayerId)) {
      setSelectedPlayerId('');
    }
  }, [match.id, match.playerRatings, selectedPlayerId]);

  const phaseAvailability = useMemo(() => {
    const counts: Record<PlayerHeatmapPhase, boolean> = {
      ALL: false,
      FIRST_HALF: false,
      SECOND_HALF: false,
      ATTACKING: false,
      DEFENDING: false,
    };
    for (const pr of match.playerRatings) {
      if (pr.activityTelemetry?.all?.samples) counts.ALL = true;
      else if (hasLegacyHeatGrid(pr)) counts.ALL = true;
      if (pr.activityTelemetry?.firstHalf?.samples) counts.FIRST_HALF = true;
      if (pr.activityTelemetry?.secondHalf?.samples) counts.SECOND_HALF = true;
      if (pr.activityTelemetry?.attacking?.samples) counts.ATTACKING = true;
      if (pr.activityTelemetry?.defending?.samples) counts.DEFENDING = true;
    }
    return counts;
  }, [match.playerRatings]);

  // If current phase has no real recorded data (e.g. legacy match save), fall back to ALL
  useEffect(() => {
    if (phase !== 'ALL' && !phaseAvailability[phase]) {
      setPhase('ALL');
    }
  }, [phase, phaseAvailability]);

  const scopedPlayers = useMemo(() => {
    const list = match.playerRatings.filter((pr) => {
      if (teamScope === 'HOME') return pr.clubId === match.homeClubId;
      if (teamScope === 'AWAY') return pr.clubId === match.awayClubId;
      return true;
    });
    return [...list].sort((a, b) => {
      if (a.clubId !== b.clubId) return a.clubId === match.homeClubId ? -1 : 1;
      const numA = a.shirtNumber ?? getPlayerShirtNumber?.(a.playerId) ?? 99;
      const numB = b.shirtNumber ?? getPlayerShirtNumber?.(b.playerId) ?? 99;
      if (numA !== numB) return numA - numB;
      return b.rating - a.rating;
    });
  }, [match.playerRatings, match.homeClubId, match.awayClubId, teamScope, getPlayerShirtNumber]);

  const activePlayer: MatchPlayerRating | undefined = useMemo(
    () => (selectedPlayerId ? match.playerRatings.find((p) => p.playerId === selectedPlayerId) : undefined),
    [match.playerRatings, selectedPlayerId],
  );

  // Build aggregated or individual heatmap grid strictly from real match data
  const resolvedHeatmap = useMemo((): ResolvedGrid | null => {
    const targets = activePlayer ? [activePlayer] : scopedPlayers;
    if (targets.length === 0) return null;

    // 1. Prefer high-resolution 18x12 phase-segmented telemetry
    const telemetryPlayers = targets.filter((p) => {
      const b = getBucketForPhase(p, phase);
      return Boolean(b && b.samples > 0 && b.grid.length > 0);
    });

    if (telemetryPlayers.length > 0) {
      const firstTel = telemetryPlayers[0].activityTelemetry!;
      const cols = firstTel.cols || 18;
      const rows = firstTel.rows || 12;
      const totalLen = cols * rows;
      const combined = new Array<number>(totalLen).fill(0);
      let totalSamples = 0;

      for (const p of telemetryPlayers) {
        const b = getBucketForPhase(p, phase);
        if (!b || b.grid.length !== totalLen) continue;
        totalSamples += b.samples;
        for (let i = 0; i < totalLen; i++) {
          combined[i] += b.grid[i];
        }
      }

      const maxValue = Math.max(0, ...combined);
      if (maxValue <= 0) return null;
      return {
        cols,
        rows,
        grid: combined,
        samples: totalSamples,
        maxValue,
        isLegacy6x8: false,
      };
    }

    // 2. Fallback to legacy 6x8 real heatGrid only when phase === 'ALL'
    if (phase === 'ALL') {
      const legacyPlayers = targets.filter(hasLegacyHeatGrid);
      if (legacyPlayers.length > 0) {
        const rows = legacyPlayers[0].heatGrid!.length;
        const cols = legacyPlayers[0].heatGrid![0].length;
        const combined = new Array<number>(rows * cols).fill(0);
        let maxValue = 0;
        let samples = 0;
        for (const p of legacyPlayers) {
          const hg = p.heatGrid!;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const v = hg[r]?.[c] ?? 0;
              combined[r * cols + c] += v;
              samples += v;
            }
          }
        }
        maxValue = Math.max(0, ...combined);
        if (maxValue <= 0) return null;
        return {
          cols,
          rows,
          grid: combined,
          samples,
          maxValue,
          isLegacy6x8: true,
        };
      }
    }

    return null;
  }, [activePlayer, scopedPlayers, phase]);

  // Real Average Player Positions (never fabricated from formation!)
  const avgPositionNodes = useMemo((): AvgPosNode[] => {
    const nodes: AvgPosNode[] = [];
    for (const p of scopedPlayers) {
      const bucket = getBucketForPhase(p, phase);
      let avgX: number | undefined;
      let avgY: number | undefined;
      let samples = 0;

      if (bucket && bucket.samples > 0) {
        avgX = bucket.avgX;
        avgY = bucket.avgY;
        samples = bucket.samples;
      } else if (phase === 'ALL' && p.avgPosX !== undefined && p.avgPosY !== undefined) {
        avgX = p.avgPosX;
        avgY = p.avgPosY;
        samples = p.posSamples ?? 0;
      } else if (phase === 'ALL' && hasLegacyHeatGrid(p)) {
        // Compute weighted centroid strictly from actual recorded heatGrid touches
        const hg = p.heatGrid!;
        const rows = hg.length;
        const cols = hg[0].length;
        let wSum = 0;
        let xSum = 0;
        let ySum = 0;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const v = hg[r]?.[c] ?? 0;
            if (v > 0) {
              wSum += v;
              xSum += v * ((c + 0.5) / cols) * 100;
              ySum += v * ((r + 0.5) / rows) * 100;
            }
          }
        }
        if (wSum > 0) {
          avgX = xSum / wSum;
          avgY = ySum / wSum;
          samples = wSum;
        }
      }

      if (avgX !== undefined && avgY !== undefined) {
        nodes.push({
          player: p,
          isHome: p.clubId === match.homeClubId,
          avgX: Math.max(4, Math.min(96, avgX)),
          avgY: Math.max(7, Math.min(93, avgY)),
          samples,
        });
      }
    }
    return nodes;
  }, [scopedPlayers, phase, match.homeClubId]);

  const activeNode = useMemo(
    () => (activePlayer ? avgPositionNodes.find((n) => n.player.playerId === activePlayer.playerId) : undefined),
    [activePlayer, avgPositionNodes],
  );

  const selectedClub = activePlayer
    ? activePlayer.clubId === match.homeClubId
      ? homeClub
      : awayClub
    : teamScope === 'AWAY'
    ? awayClub
    : homeClub;

  const hasAnyActualData = phaseAvailability.ALL;
  const activeShirtNo = activePlayer
    ? activePlayer.shirtNumber ?? getPlayerShirtNumber?.(activePlayer.playerId)
    : undefined;

  return (
    <div className={`flex w-full min-w-0 flex-col gap-3 ${compact ? '' : 'rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 sm:p-4'}`}>
      {/* Top Header + Mode A / Mode B Segmented Control */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {mode === 'HEATMAP' ? (
              <Flame className="h-4 w-4 shrink-0 text-amber-400" />
            ) : (
              <Crosshair className="h-4 w-4 shrink-0 text-[#38BDF8]" />
            )}
            <h3 className="truncate font-display text-sm font-bold text-white sm:text-base">
              {mode === 'HEATMAP'
                ? lang === 'id'
                  ? 'Peta Panas Aktivitas Pemain'
                  : 'Player Activity Heatmap'
                : lang === 'id'
                ? 'Posisi Rata-Rata Aktual'
                : 'Actual Average Positions'}
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {mode === 'HEATMAP'
              ? lang === 'id'
                ? 'Distribusi intensitas pergerakan & sentuhan aktual dari mesin pertandingan 2D.'
                : 'Smooth movement & touch intensity distribution sampled directly from the 2D match engine.'
              : lang === 'id'
              ? 'Titik rata-rata koordinat aktual pemain di lapangan selama periode terpilih.'
              : 'Mean pitch coordinates recorded from actual player movement across the selected phase.'}
          </p>
        </div>

        {/* MODE A vs MODE B Segmented Control */}
        <div
          role="tablist"
          aria-label={lang === 'id' ? 'Mode Analisis Taktik' : 'Tactical Analysis Mode'}
          className="inline-flex w-full shrink-0 rounded-lg border border-slate-700/80 bg-[#070D1A] p-1 sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'AVERAGE_POSITIONS'}
            onClick={() => setMode('AVERAGE_POSITIONS')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap sm:flex-initial ${
              mode === 'AVERAGE_POSITIONS'
                ? 'bg-[#1d63dc] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" />
            <span>{lang === 'id' ? 'Posisi Rata-Rata' : 'Avg Positions'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'HEATMAP'}
            onClick={() => setMode('HEATMAP')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap sm:flex-initial ${
              mode === 'HEATMAP'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="h-3.5 w-3.5 shrink-0" />
            <span>{lang === 'id' ? 'Heatmap Pemain' : 'Player Heatmap'}</span>
          </button>
        </div>
      </div>

      {/* Controls Row: Team Scope + Player Selector + Match Phase Filter */}
      <div className="flex flex-col gap-2 rounded-xl border border-slate-800/90 bg-[#070D1A] p-2.5">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          {/* Team Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setTeamScope('ALL');
                setSelectedPlayerId('');
              }}
              className={`flex h-8 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                teamScope === 'ALL'
                  ? 'border-slate-500 bg-slate-800 text-white'
                  : 'border-slate-800 bg-[#0B1426] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>{lang === 'id' ? 'Semua Pemain' : 'All Players'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTeamScope('HOME');
                if (activePlayer && activePlayer.clubId !== match.homeClubId) {
                  setSelectedPlayerId('');
                }
              }}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                teamScope === 'HOME'
                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-[#0B1426] text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                style={{ backgroundColor: homeClub.primaryColor }}
              />
              <span>{homeClub.shortName}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTeamScope('AWAY');
                if (activePlayer && activePlayer.clubId !== match.awayClubId) {
                  setSelectedPlayerId('');
                }
              }}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                teamScope === 'AWAY'
                  ? 'border-sky-500/70 bg-sky-500/15 text-sky-300'
                  : 'border-slate-800 bg-[#0B1426] text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                style={{ backgroundColor: awayClub.primaryColor }}
              />
              <span>{awayClub.shortName}</span>
            </button>
          </div>

          {/* Individual Player Dropdown */}
          <div className="flex min-w-0 items-center gap-2">
            <select
              aria-label={lang === 'id' ? 'Pilih Pemain' : 'Select Player'}
              value={selectedPlayerId}
              onChange={(e) => setSelectedPlayerId(e.target.value)}
              className="h-8 w-full min-w-0 rounded-lg border border-slate-700 bg-[#0B1426] px-2.5 text-xs text-white focus:border-[#1d63dc] focus:outline-none md:w-64"
            >
              <option value="">
                {teamScope === 'ALL'
                  ? lang === 'id'
                    ? '— Semua Pemain (Gabungan) —'
                    : '— All Players (Combined) —'
                  : lang === 'id'
                  ? `— Semua ${selectedClub.shortName} (Gabungan) —`
                  : `— All ${selectedClub.shortName} (Combined) —`}
              </option>
              {scopedPlayers.map((pr) => {
                const shirt = pr.shirtNumber ?? getPlayerShirtNumber?.(pr.playerId);
                return (
                  <option key={pr.playerId} value={pr.playerId}>
                    {shirt ? `#${shirt} ` : ''}
                    {pr.name} ({pr.position}) · {pr.rating.toFixed(1)}
                  </option>
                );
              })}
            </select>
            {selectedPlayerId && (
              <button
                type="button"
                onClick={() => setSelectedPlayerId('')}
                className="h-8 shrink-0 rounded-lg border border-slate-700 bg-[#0B1426] px-2.5 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white whitespace-nowrap"
              >
                {lang === 'id' ? 'Reset' : 'Clear'}
              </button>
            )}
          </div>
        </div>

        {/* Phase Filter Bar (Disabled truthfully if match save lacks phase-level telemetry) */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-800/80 pt-2 no-scrollbar">
          <Clock className="mr-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
          {PHASE_OPTIONS.map((opt) => {
            const available = phaseAvailability[opt.id];
            const active = phase === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!available}
                title={
                  available
                    ? undefined
                    : lang === 'id'
                    ? 'Data fase ini tidak tersedia pada rekaman pertandingan lama'
                    : 'Phase breakdown unavailable on legacy match saves'
                }
                onClick={() => setPhase(opt.id)}
                className={`h-7 shrink-0 rounded-md border px-2.5 text-[10.5px] font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'border-[#38BDF8]/70 bg-[#1d63dc]/25 text-sky-200'
                    : 'border-slate-800 bg-[#0B1426] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                }`}
              >
                {lang === 'id' ? opt.labelId : opt.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Top-Down Pitch Canvas Area */}
      {!hasAnyActualData ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#070D1A] p-6 text-center">
          <Info className="mb-2 h-8 w-8 text-slate-500" />
          <h4 className="font-display text-sm font-bold text-slate-200">
            {lang === 'id'
              ? 'Heatmap Belum Tersedia'
              : 'Heatmap Not Available Yet'}
          </h4>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            {lang === 'id'
              ? 'Data koordinat pergerakan aktual tidak terekam pada pertandingan ini (misalnya simulasi cepat atau arsip musim lama). Jalankan pertandingan langsung untuk merekam heatmap aktual.'
              : 'Actual movement coordinates were not recorded for this match (for example quick-sim or archived legacy saves). Play a live 2D match to capture real heatmap telemetry.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {/* Pitch Visualizer (lg:col-span-8) */}
          <div className="flex flex-col gap-2 lg:col-span-8">
            <div className="relative aspect-[105/68] w-full overflow-hidden rounded-xl border border-emerald-500/30 bg-[#0a3120] shadow-inner">
              {/* Subtle Mowed Pitch Grass Stripes & Crisp Markings SVG */}
              <svg
                viewBox="0 0 105 68"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                {Array.from({ length: 14 }, (_, i) => (
                  <rect
                    key={i}
                    x={i * 7.5}
                    y={0}
                    width={7.5}
                    height={68}
                    fill={i % 2 === 0 ? '#0c3b26' : '#092f1e'}
                  />
                ))}
              </svg>

              {/* MODE B: Smooth Gaussian Canvas Heatmap (static, zero animation loop) */}
              {mode === 'HEATMAP' && resolvedHeatmap && (
                <HeatmapCanvas resolved={resolvedHeatmap} />
              )}

              {/* Crisp Official Pitch Lines Overlay (rendered above heatmap for crystal clarity) */}
              <svg
                viewBox="0 0 105 68"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                <g stroke="rgba(255,255,255,0.48)" strokeWidth="0.38" fill="none">
                  {/* Outer touchline & goal lines */}
                  <rect x="2" y="2" width="101" height="64" rx="0.4" />
                  {/* Halfway line */}
                  <line x1="52.5" y1="2" x2="52.5" y2="66" />
                  {/* Center circle & spot */}
                  <circle cx="52.5" cy="34" r="9.15" />
                  <circle cx="52.5" cy="34" r="0.45" fill="rgba(255,255,255,0.75)" />
                  {/* Left Penalty & 6-yard Box */}
                  <rect x="2" y="13.84" width="16.5" height="40.32" />
                  <rect x="2" y="24.84" width="5.5" height="18.32" />
                  <circle cx="13" cy="34" r="0.4" fill="rgba(255,255,255,0.75)" />
                  <path d="M 18.5 26.7 A 9.15 9.15 0 0 1 18.5 41.3" />
                  {/* Right Penalty & 6-yard Box */}
                  <rect x="86.5" y="13.84" width="16.5" height="40.32" />
                  <rect x="99.5" y="24.84" width="5.5" height="18.32" />
                  <circle cx="92" cy="34" r="0.4" fill="rgba(255,255,255,0.75)" />
                  <path d="M 86.5 26.7 A 9.15 9.15 0 0 0 86.5 41.3" />
                  {/* Goals */}
                  <rect x="0.6" y="30.34" width="1.4" height="7.32" />
                  <rect x="103" y="30.34" width="1.4" height="7.32" />
                </g>
              </svg>

              {/* MODE B: Subtle Average Position Crosshair when inspecting a single player */}
              {mode === 'HEATMAP' && activeNode && (
                <div
                  style={{ left: `${activeNode.avgX}%`, top: `${activeNode.avgY}%` }}
                  title={`${activeNode.player.name} — ${lang === 'id' ? 'Posisi Rata-Rata' : 'Avg Position'}`}
                  className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#070D1A]/85 shadow-lg">
                    <span className="font-mono text-[9px] font-extrabold text-white">
                      {activeShirtNo ?? getInitials(activeNode.player.name)}
                    </span>
                  </div>
                </div>
              )}

              {/* MODE A: Interactive Average Player Position Markers (strictly static post-match data) */}
              {mode === 'AVERAGE_POSITIONS' && (
                <div className="absolute inset-0 z-20">
                  {avgPositionNodes.map((node) => {
                    const isSelected = activePlayer?.playerId === node.player.playerId;
                    const club = node.isHome ? homeClub : awayClub;
                    const shirt =
                      node.player.shirtNumber ?? getPlayerShirtNumber?.(node.player.playerId);
                    const ringSize = isSelected
                      ? 'h-8 w-8 sm:h-9 sm:w-9 ring-2 ring-amber-300 scale-110 z-30'
                      : 'h-6 w-6 sm:h-7 sm:w-7 hover:scale-110';
                    return (
                      <button
                        key={node.player.playerId}
                        type="button"
                        onClick={() => setSelectedPlayerId(node.player.playerId)}
                        style={{ left: `${node.avgX}%`, top: `${node.avgY}%` }}
                        className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none"
                      >
                        <div
                          className={`flex items-center justify-center rounded-full border-2 text-[9px] font-extrabold text-white shadow-md transition-transform sm:text-[10px] ${ringSize}`}
                          style={{
                            backgroundColor:
                              node.player.position === 'GK' ? '#F59E0B' : club.primaryColor,
                            borderColor: isSelected
                              ? '#FDE047'
                              : node.isHome
                              ? '#FFFFFF'
                              : '#BAE6FD',
                          }}
                        >
                          {shirt ?? getInitials(node.player.name)}
                        </div>
                        <span
                          className={`mt-0.5 max-w-[66px] truncate rounded px-1 py-0.5 text-[8.5px] font-semibold leading-none shadow whitespace-nowrap sm:text-[9px] ${
                            isSelected
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-[#070D1A]/85 text-slate-100'
                          }`}
                        >
                          {getShortLastName(node.player.name)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Empty state when specific filter yields zero samples */}
              {mode === 'HEATMAP' && !resolvedHeatmap && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#070D1A]/75 p-4 text-center">
                  <div className="max-w-xs text-xs text-slate-300">
                    {lang === 'id'
                      ? 'Belum ada data aktivitas aktual untuk kombinasi pemain & fase ini.'
                      : 'No actual activity samples recorded for this player and phase filter.'}
                  </div>
                </div>
              )}
              {mode === 'AVERAGE_POSITIONS' && avgPositionNodes.length === 0 && (
                <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#070D1A]/75 p-4 text-center">
                  <div className="max-w-xs text-xs text-slate-300">
                    {lang === 'id'
                      ? 'Belum ada data posisi rata-rata aktual untuk filter ini.'
                      : 'No actual average position coordinates recorded for this filter.'}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Pitch Meta Bar: Attacking Direction & Color Scale Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#070D1A] px-3 py-1.5 text-[10.5px] text-slate-300">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-emerald-300">{homeClub.shortName}</span>
                <ArrowRight className="h-3 w-3 text-slate-500" />
                <span className="text-slate-400">
                  {lang === 'id' ? 'Arah Serang' : 'Attack Dir.'}
                </span>
                <span className="text-slate-700">|</span>
                <span className="font-semibold text-sky-300">{awayClub.shortName}</span>
                <span className="text-slate-400">{lang === 'id' ? '←' : '←'}</span>
              </div>

              {mode === 'HEATMAP' ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-400">
                    {lang === 'id' ? 'Rendah' : 'Low'}
                  </span>
                  <div
                    className="h-2.5 w-24 rounded-full border border-white/15 sm:w-32"
                    style={{
                      background:
                        'linear-gradient(90deg, #1d4ed8 0%, #0ea5e9 25%, #10b981 50%, #facc15 76%, #ef4444 100%)',
                    }}
                  />
                  <span className="text-[10px] text-slate-400">
                    {lang === 'id' ? 'Sangat Tinggi' : 'Peak'}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white"
                      style={{ backgroundColor: homeClub.primaryColor }}
                    />
                    {homeClub.shortName}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-sky-200"
                      style={{ backgroundColor: awayClub.primaryColor }}
                    />
                    {awayClub.shortName}
                  </span>
                </div>
              )}
            </div>

            {/* Honest Legacy Resolution Notice if using old 6x8 grid */}
            {resolvedHeatmap?.isLegacy6x8 && mode === 'HEATMAP' && (
              <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] text-amber-200">
                <Info className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'id'
                    ? 'Pertandingan ini menggunakan rekaman grid 6×8 versi lama. Pertandingan baru akan merekam grid 18×12 beserta filter babak & fase.'
                    : 'This legacy match save stores a 6×8 grid. Newly played matches store 18×12 phase-segmented telemetry.'}
                </span>
              </div>
            )}
          </div>

          {/* Right Inspection Panel (lg:col-span-4): Selected Player Profile OR Team Quick Picker */}
          <div className="flex flex-col gap-2.5 lg:col-span-4">
            {activePlayer ? (
              <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#070D1A] p-3.5">
                <div className="flex items-center gap-3">
                  {/* Avatar Initials Badge in Club Colors */}
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 text-sm font-extrabold text-white shadow"
                    style={{
                      backgroundColor:
                        activePlayer.position === 'GK' ? '#F59E0B' : selectedClub.primaryColor,
                      borderColor: selectedClub.secondaryColor || '#FFFFFF',
                    }}
                  >
                    {getInitials(activePlayer.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {activeShirtNo !== undefined && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200 tabular-nums">
                          #{activeShirtNo}
                        </span>
                      )}
                      <span className="rounded bg-[#1d63dc]/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#38BDF8]">
                        {activePlayer.position}
                      </span>
                      <span className="truncate text-[10px] text-slate-400">
                        {selectedClub.shortName}
                      </span>
                    </div>
                    <h4 className="mt-1 truncate font-display text-sm font-bold text-white">
                      {activePlayer.name}
                    </h4>
                  </div>
                  <div className="shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-center">
                    <div className="text-[9px] uppercase text-emerald-300">RTG</div>
                    <div className="font-mono text-sm font-extrabold text-emerald-300 tabular-nums">
                      {activePlayer.rating.toFixed(1)}
                    </div>
                  </div>
                </div>

                {/* Key Match Numbers */}
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#0B1426] p-2">
                    <div className="text-[10px] text-slate-400">
                      {lang === 'id' ? 'Menit Bermain' : 'Minutes'}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                      {activePlayer.minutesPlayed}&apos;
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B1426] p-2">
                    <div className="text-[10px] text-slate-400">
                      {lang === 'id' ? 'Sampel Data' : 'Samples'}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                      {resolvedHeatmap?.samples ?? activeNode?.samples ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B1426] p-2">
                    <div className="text-[10px] text-slate-400">
                      {lang === 'id' ? 'Operan Sukses' : 'Passes'}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                      {activePlayer.passesCompleted}/{activePlayer.passesAttempted}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B1426] p-2">
                    <div className="text-[10px] text-slate-400">xG / xA</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                      {activePlayer.xG.toFixed(2)} / {(activePlayer.xA ?? 0).toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* Extra Tactical Summary */}
                <div className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#0B1426] px-3 py-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Shield className="h-3.5 w-3.5 text-sky-400" />
                    {lang === 'id' ? 'Tekel / Intersepsi' : 'Tackles / Int.'}
                  </span>
                  <span className="font-mono font-bold text-slate-100 tabular-nums">
                    {activePlayer.tacklesWon} / {activePlayer.interceptions ?? 0}
                  </span>
                </div>

                {activeNode && (
                  <div className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#0B1426] px-3 py-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Activity className="h-3.5 w-3.5 text-emerald-400" />
                      {lang === 'id' ? 'Posisi Rata-Rata' : 'Mean Coords'}
                    </span>
                    <span className="font-mono font-bold text-emerald-300 tabular-nums">
                      X {activeNode.avgX.toFixed(1)}% · Y {activeNode.avgY.toFixed(1)}%
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedPlayerId('')}
                  className="mt-0.5 h-8 rounded-lg border border-slate-700 bg-[#0E172A] text-[11px] font-semibold text-slate-200 hover:border-slate-500 hover:text-white"
                >
                  {lang === 'id' ? 'Kembali ke Daftar Tim' : 'Back to Team Overview'}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-[#070D1A] p-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <div className="flex items-center gap-2">
                    <ClubBadge
                      shortName={selectedClub.shortName}
                      primaryColor={selectedClub.primaryColor}
                      secondaryColor={selectedClub.secondaryColor}
                      size={22}
                    />
                    <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                      {teamScope === 'ALL'
                        ? lang === 'id'
                          ? 'Daftar Semua Pemain'
                          : 'All Match Players'
                        : selectedClub.name}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {scopedPlayers.length}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {lang === 'id'
                    ? 'Pilih pemain di bawah atau ketuk titik di mode Posisi Rata-Rata untuk melihat heatmap individual.'
                    : 'Tap a player below or click a node in Average Positions to isolate their individual heatmap.'}
                </p>
                <div className="max-h-[260px] space-y-1 overflow-y-auto pr-1">
                  {scopedPlayers.map((pr) => {
                    const isHome = pr.clubId === match.homeClubId;
                    const club = isHome ? homeClub : awayClub;
                    const shirt = pr.shirtNumber ?? getPlayerShirtNumber?.(pr.playerId);
                    return (
                      <button
                        key={pr.playerId}
                        type="button"
                        onClick={() => setSelectedPlayerId(pr.playerId)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0B1426] px-2.5 py-1.5 text-left transition-colors hover:border-[#38BDF8]/60"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[9.5px] font-bold text-white"
                            style={{ backgroundColor: club.primaryColor }}
                          >
                            {shirt ?? pr.position.slice(0, 2)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-100">
                              {pr.name}
                            </div>
                            <div className="font-mono text-[9.5px] text-slate-400">
                              {pr.position} · {pr.minutesPlayed}&apos;
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-bold text-emerald-300 tabular-nums">
                          {pr.rating.toFixed(1)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
