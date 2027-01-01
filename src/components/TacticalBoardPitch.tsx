import React, { useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  GitBranch,
  Hand,
  Layers,
  Link2,
  Lock,
  Move,
  RotateCcw,
} from 'lucide-react';
import {
  analyzeTacticalShape,
  computePhasePositions,
  computeTacticalPassingLanes,
  TacticalPhaseView,
} from '../engine/tacticsEngine';
import { evaluatePlayerRoleIntelligence } from '../engine/tacticsEngine';
import { ROLE_SIMPLE_LABELS } from '../data/philosophies';
import { FORMATIONS, getPositionSuitability } from '../data/formations';
import { TacticalLinkCategory } from '../engine/fmEngine';
import {
  computeDualShapeSummary,
  computeOpponentGhostOverlay,
} from '../engine/tacticsIntelligenceEngine';
import {
  Club,
  Language,
  Player,
  PlayerTacticalSlot,
  TacticsConfig,
} from '../types/game';

type PhaseCoordKey = keyof NonNullable<PlayerTacticalSlot['phaseCoords']>;

interface TacticalBoardPitchProps {
  tactics: TacticsConfig;
  players: Record<string, Player>;
  lang: Language;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  pitchPhase: TacticalPhaseView;
  onChangePitchPhase: (phase: TacticalPhaseView) => void;
  selectedSlotIdx: number | null;
  swapSource: { type: 'SLOT'; idx: number } | { type: 'BENCH'; playerId: string } | null;
  onSlotClick: (slotIdx: number) => void;
  onUpdateSlotCoords: (
    slotIdx: number,
    phase: TacticalPhaseView,
    x: number,
    y: number,
  ) => void;
  onResetPhaseCoords: (phase: TacticalPhaseView) => void;
  showTacticalLinks: boolean;
  onToggleTacticalLinks: () => void;
  activeTacticalLinks: Array<{
    fromSlot: number;
    toSlot: number;
    strength: 'STRONG' | 'GOOD' | 'DEVELOPING';
    category: TacticalLinkCategory;
  }>;
  oppClub?: Club | null;
  oppThreatIds?: string[];
}

const PHASE_OPTIONS: Array<{
  id: TacticalPhaseView;
  coordKey?: PhaseCoordKey;
  labelId: string;
  labelEn: string;
  shortId: string;
  shortEn: string;
}> = [
  { id: 'BASE', labelId: 'Bentuk Dasar', labelEn: 'Base Shape', shortId: 'Dasar', shortEn: 'Base' },
  {
    id: 'IN_POSSESSION',
    coordKey: 'IN_POSSESSION',
    labelId: 'Saat Menguasai Bola',
    labelEn: 'In Possession',
    shortId: 'Penguasaan',
    shortEn: 'In Poss.',
  },
  {
    id: 'OUT_OF_POSSESSION',
    coordKey: 'OUT_OF_POSSESSION',
    labelId: 'Saat Bertahan',
    labelEn: 'Out of Possession',
    shortId: 'Bertahan',
    shortEn: 'Out Poss.',
  },
  {
    id: 'ATTACKING_TRANSITION',
    coordKey: 'ATTACKING_TRANSITION',
    labelId: 'Transisi Menyerang',
    labelEn: 'Attacking Transition',
    shortId: 'Trans. Serang',
    shortEn: 'Att. Trans.',
  },
  {
    id: 'DEFENSIVE_TRANSITION',
    coordKey: 'DEFENSIVE_TRANSITION',
    labelId: 'Transisi Bertahan',
    labelEn: 'Defensive Transition',
    shortId: 'Trans. Bertahan',
    shortEn: 'Def. Trans.',
  },
];

function getPhaseCoordKey(phase: TacticalPhaseView): PhaseCoordKey | null {
  switch (phase) {
    case 'IN_POSSESSION':
      return 'IN_POSSESSION';
    case 'OUT_OF_POSSESSION':
      return 'OUT_OF_POSSESSION';
    case 'ATTACKING_TRANSITION':
      return 'ATTACKING_TRANSITION';
    case 'DEFENSIVE_TRANSITION':
      return 'DEFENSIVE_TRANSITION';
    default:
      return null;
  }
}

function clampCoord(val: number, min: number, max: number): number {
  return Math.round(Math.max(min, Math.min(max, val)));
}

export const TacticalBoardPitch: React.FC<TacticalBoardPitchProps> = ({
  tactics,
  players,
  lang,
  clubPrimaryColor,
  clubSecondaryColor,
  pitchPhase,
  onChangePitchPhase,
  selectedSlotIdx,
  swapSource,
  onSlotClick,
  onUpdateSlotCoords,
  onResetPhaseCoords,
  showTacticalLinks,
  onToggleTacticalLinks,
  activeTacticalLinks,
  oppClub,
  oppThreatIds = [],
}) => {
  const pitchRef = useRef<HTMLDivElement | null>(null);

  // Default LOCKED so scrolling or tapping a player to swap/inspect NEVER accidentally shifts formation coordinates
  const [interactionMode, setInteractionMode] = useState<'LOCKED' | 'DRAG' | 'TAP_PLACE'>('LOCKED');
  const [showPassingLanes, setShowPassingLanes] = useState(true);
  const [showMovementZones, setShowMovementZones] = useState(true);
  const [showCorridors, setShowCorridors] = useState(false);
  const [compareDualShape, setCompareDualShape] = useState(false);
  const [showOppGhost, setShowOppGhost] = useState(false);

  const [draggingState, setDraggingState] = useState<{
    slotIdx: number;
    startClientX: number;
    startClientY: number;
    liveX: number;
    liveY: number;
    moved: boolean;
  } | null>(null);

  const phasePositions = useMemo(
    () => computePhasePositions(tactics, pitchPhase),
    [tactics, pitchPhase],
  );

  const passingLanes = useMemo(
    () => (showPassingLanes ? computeTacticalPassingLanes(tactics, pitchPhase) : []),
    [tactics, pitchPhase, showPassingLanes],
  );

  const shapeReport = useMemo(() => analyzeTacticalShape(tactics), [tactics]);
  const dualShape = useMemo(() => computeDualShapeSummary(tactics), [tactics]);
  const oppGhostNodes = useMemo(() => {
    if (!showOppGhost || !oppClub) return [];
    return computeOpponentGhostOverlay(oppClub, players, new Set(oppThreatIds));
  }, [showOppGhost, oppClub, players, oppThreatIds]);

  const activeCoordKey = getPhaseCoordKey(pitchPhase);
  const hasCustomCoordsInPhase = useMemo(() => {
    if (activeCoordKey) {
      return tactics.slots.some((s) => Boolean(s.phaseCoords?.[activeCoordKey]));
    }
    const blueprint = FORMATIONS[tactics.formation];
    if (!blueprint) return false;
    return tactics.slots.some((s, idx) => {
      const bp = blueprint[idx];
      return bp ? Math.hypot(s.x - bp.x, s.y - bp.y) > 2.5 : false;
    });
  }, [tactics.slots, tactics.formation, activeCoordKey]);

  const clientToPitchCoords = (clientX: number, clientY: number, isGK: boolean) => {
    const el = pitchRef.current;
    if (!el) return { x: 50, y: 50 };
    const rect = el.getBoundingClientRect();
    const rawX = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const rawY = 100 - ((clientY - rect.top) / Math.max(1, rect.height)) * 100;
    if (isGK) {
      return {
        x: clampCoord(rawX, 34, 66),
        y: clampCoord(rawY, 6, 22),
      };
    }
    return {
      x: clampCoord(rawX, 8, 92),
      y: clampCoord(rawY, 14, 92),
    };
  };

  const handlePitchBackgroundClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (interactionMode !== 'TAP_PLACE' || selectedSlotIdx === null) return;
    const slot = tactics.slots[selectedSlotIdx];
    if (!slot) return;
    const { x, y } = clientToPitchCoords(e.clientX, e.clientY, slot.position === 'GK');
    onUpdateSlotCoords(selectedSlotIdx, pitchPhase, x, y);
  };

  const handleTokenPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    slotIdx: number,
    curX: number,
    curY: number,
  ) => {
    if (interactionMode !== 'DRAG') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingState({
      slotIdx,
      startClientX: e.clientX,
      startClientY: e.clientY,
      liveX: curX,
      liveY: curY,
      moved: false,
    });
  };

  const handleTokenPointerMove = (e: React.PointerEvent<HTMLButtonElement>, isGK: boolean) => {
    if (interactionMode !== 'DRAG' || !draggingState) return;
    const dist = Math.hypot(
      e.clientX - draggingState.startClientX,
      e.clientY - draggingState.startClientY,
    );
    // Require deliberate 14px drag before unlocking coordinate shift
    if (!draggingState.moved && dist < 14) return;
    const { x, y } = clientToPitchCoords(e.clientX, e.clientY, isGK);
    setDraggingState((prev) => (prev ? { ...prev, liveX: x, liveY: y, moved: true } : null));
  };

  const handleTokenPointerUp = (e: React.PointerEvent<HTMLButtonElement>, slotIdx: number) => {
    if (interactionMode !== 'DRAG' || !draggingState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const { moved, liveX, liveY } = draggingState;
    setDraggingState(null);
    if (moved) {
      onUpdateSlotCoords(slotIdx, pitchPhase, liveX, liveY);
    } else {
      onSlotClick(slotIdx);
    }
  };

  const getDisplayPos = (idx: number) => {
    if (draggingState && draggingState.slotIdx === idx && draggingState.moved) {
      return {
        x: draggingState.liveX,
        y: draggingState.liveY,
        baseX: phasePositions[idx]?.baseX ?? tactics.slots[idx]?.x ?? 50,
        baseY: phasePositions[idx]?.baseY ?? tactics.slots[idx]?.y ?? 50,
      };
    }
    const p = phasePositions[idx];
    return {
      x: p?.x ?? tactics.slots[idx]?.x ?? 50,
      y: p?.y ?? tactics.slots[idx]?.y ?? 50,
      baseX: p?.baseX ?? tactics.slots[idx]?.x ?? 50,
      baseY: p?.baseY ?? tactics.slots[idx]?.y ?? 50,
    };
  };

  const activePhaseMeta = PHASE_OPTIONS.find((p) => p.id === pitchPhase) ?? PHASE_OPTIONS[0];

  return (
    <div className="space-y-3">
      {/* Prominent Dual-Shape Toggle: In Possession / Out of Possession / Compare Both */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid w-full grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#070D1A] p-1 sm:w-auto sm:min-w-[340px]">
          <button
            type="button"
            onClick={() => {
              setCompareDualShape(false);
              onChangePitchPhase('IN_POSSESSION');
            }}
            className={`min-h-[38px] rounded-md px-2 text-[11px] font-bold transition-colors whitespace-nowrap ${
              !compareDualShape && pitchPhase === 'IN_POSSESSION'
                ? 'border border-[#10B981]/50 bg-[#0E172A] text-[#10B981]'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {lang === 'id' ? 'Saat Menyerang' : 'In Poss.'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCompareDualShape(false);
              onChangePitchPhase('OUT_OF_POSSESSION');
            }}
            className={`min-h-[38px] rounded-md px-2 text-[11px] font-bold transition-colors whitespace-nowrap ${
              !compareDualShape && pitchPhase === 'OUT_OF_POSSESSION'
                ? 'border border-[#38BDF8]/50 bg-[#0E172A] text-[#38BDF8]'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {lang === 'id' ? 'Saat Bertahan' : 'Out Poss.'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCompareDualShape(true);
              onChangePitchPhase('IN_POSSESSION');
            }}
            className={`min-h-[38px] rounded-md px-2 text-[11px] font-bold transition-colors whitespace-nowrap ${
              compareDualShape
                ? 'border border-amber-400/50 bg-[#0E172A] text-amber-300'
                : 'border border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {lang === 'id' ? 'Bandingkan' : 'Compare'}
          </button>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
          <span className="text-[#10B981] font-semibold">{dualShape.inPossLabel}</span>
          <span className="text-slate-500">→</span>
          <span className="text-[#38BDF8] font-semibold">{dualShape.outPossLabel}</span>
          <span className="text-slate-600">·</span>
          <span className="text-slate-400">{tactics.formation}</span>
        </div>
      </div>

      {/* Phase Selector Strip (All 4 Tactical Phases + Base Shape) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
        <div className="flex w-full items-center gap-1 overflow-x-auto pb-0.5 sm:w-auto">
          {PHASE_OPTIONS.map((ph) => {
            const active = !compareDualShape && pitchPhase === ph.id;
            return (
              <button
                key={ph.id}
                type="button"
                onClick={() => {
                  setCompareDualShape(false);
                  onChangePitchPhase(ph.id);
                }}
                className={`min-h-[36px] shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#10B981]/70 bg-[#10B981]/14 text-[#10B981]'
                    : 'border-slate-800 bg-[#0A1222] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span className="hidden md:inline">{lang === 'id' ? ph.labelId : ph.labelEn}</span>
                <span className="md:hidden">{lang === 'id' ? ph.shortId : ph.shortEn}</span>
              </button>
            );
          })}
        </div>

        {/* Interaction Mode & Overlay Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setDraggingState(null);
              setInteractionMode((m) =>
                m === 'LOCKED' ? 'DRAG' : m === 'DRAG' ? 'TAP_PLACE' : 'LOCKED',
              );
            }}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              interactionMode === 'LOCKED'
                ? 'border-[#10B981]/60 bg-[#10B981]/14 text-[#10B981]'
                : interactionMode === 'DRAG'
                ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                : 'border-[#38BDF8]/70 bg-[#38BDF8]/14 text-[#38BDF8]'
            }`}
            title={
              lang === 'id'
                ? 'Terkunci (aman dari geser tak sengaja) -> Geser Posisi -> Ketuk Pindah'
                : 'Locked (prevents accidental drags) -> Drag Positions -> Tap-to-Place'
            }
          >
            {interactionMode === 'LOCKED' ? (
              <>
                <Lock className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Posisi Terkunci' : 'Locked'}</span>
              </>
            ) : interactionMode === 'DRAG' ? (
              <>
                <Move className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Geser Posisi' : 'Drag Mode'}</span>
              </>
            ) : (
              <>
                <Hand className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Ketuk Pindah' : 'Tap-to-Place'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowPassingLanes((v) => !v)}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
              showPassingLanes
                ? 'border-[#10B981]/50 bg-[#10B981]/10 text-[#10B981]'
                : 'border-slate-800 bg-[#0A1222] text-slate-500 hover:text-slate-300'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? 'Jalur Umpan' : 'Lanes'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMovementZones((v) => !v)}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
              showMovementZones
                ? 'border-amber-400/50 bg-amber-400/10 text-amber-300'
                : 'border-slate-800 bg-[#0A1222] text-slate-500 hover:text-slate-300'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? 'Zona Gerak' : 'Zones'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCorridors((v) => !v)}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
              showCorridors
                ? 'border-sky-400/50 bg-sky-400/10 text-sky-300'
                : 'border-slate-800 bg-[#0A1222] text-slate-500 hover:text-slate-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? '5 Koridor' : '5 Lanes'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTacticalLinks}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
              showTacticalLinks
                ? 'border-emerald-400/50 bg-emerald-400/10 text-emerald-300'
                : 'border-slate-800 bg-[#0A1222] text-slate-500 hover:text-slate-300'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? 'Tautan' : 'Links'}</span>
          </button>

          {oppClub && (
            <button
              type="button"
              onClick={() => setShowOppGhost((v) => !v)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                showOppGhost
                  ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                  : 'border-slate-800 bg-[#0A1222] text-slate-400 hover:text-rose-200'
              }`}
            >
              <span>vs {oppClub.shortName}</span>
            </button>
          )}

          {hasCustomCoordsInPhase && (
            <button
              type="button"
              onClick={() => onResetPhaseCoords(pitchPhase)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-700 bg-[#0A1222] px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-amber-400/60 hover:text-amber-200 whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{pitchPhase === 'BASE' ? (lang === 'id' ? 'Reset Formasi' : 'Reset Shape') : lang === 'id' ? 'Reset Fase' : 'Reset Phase'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Hint Banner (when unlocked for Drag or Tap-to-Place) */}
      {interactionMode !== 'LOCKED' && (() => {
        const selSlot = selectedSlotIdx !== null ? tactics.slots[selectedSlotIdx] : undefined;
        const selPlayer = selSlot?.playerId ? players[selSlot.playerId] : undefined;
        const selName = selPlayer?.name ?? selSlot?.position ?? '';
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-[#0A1222] px-3 py-2 text-xs text-slate-300">
            <span>
              {interactionMode === 'DRAG'
                ? lang === 'id'
                  ? `Mode Geser aktif — seret pemain untuk mengubah posisi (${activePhaseMeta.labelId}). Ketuk "Kunci" setelah selesai.`
                  : `Drag Mode active — drag tokens to adjust positions (${activePhaseMeta.labelEn}). Lock when done.`
                : selectedSlotIdx !== null
                ? lang === 'id'
                  ? `Ketuk titik mana pun di lapangan untuk memindahkan ${selName} pada fase ${activePhaseMeta.labelId}.`
                  : `Tap anywhere on the pitch to place ${selName} for ${activePhaseMeta.labelEn}.`
                : lang === 'id'
                ? 'Pilih salah satu pemain di lapangan terlebih dahulu, lalu ketuk posisi tujuan.'
                : 'Tap a player on the pitch first, then tap the target coordinate.'}
            </span>
            <button
              type="button"
              onClick={() => {
                setDraggingState(null);
                setInteractionMode('LOCKED');
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#10B981]/50 bg-[#10B981]/15 px-2.5 py-1 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981]/25 whitespace-nowrap"
            >
              <Lock className="h-3 w-3" />
              {lang === 'id' ? 'Kunci Kembali' : 'Lock Again'}
            </button>
          </div>
        );
      })()}

      {/* Interactive Tactical Pitch Surface */}
      <div
        ref={pitchRef}
        onClick={handlePitchBackgroundClick}
        className={`relative mx-auto aspect-[10/13] w-full max-w-[540px] select-none overflow-hidden rounded-xl border border-slate-800 bg-[#0B231D] shadow-inner ${
          interactionMode === 'DRAG' ? 'touch-none' : 'touch-pan-y'
        } ${interactionMode === 'TAP_PLACE' && selectedSlotIdx !== null ? 'cursor-crosshair' : ''}`}
      >
        {/* Pitch Turf Markings & Tactical Overlays SVG */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {/* Subtle grass mowing stripes */}
          {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((band, idx) => (
            <rect
              key={band}
              x="0"
              y={band}
              width="100"
              height="10"
              fill={idx % 2 === 0 ? 'rgba(16, 185, 129, 0.045)' : 'rgba(6, 20, 16, 0.08)'}
            />
          ))}

          {/* 5 Vertical Corridors / Half-Space Bands */}
          {showCorridors && (
            <g>
              <rect x="2" y="2" width="18" height="96" fill="rgba(56,189,248,0.04)" />
              <rect x="20" y="2" width="18" height="96" fill="rgba(245,158,11,0.06)" />
              <rect x="38" y="2" width="24" height="96" fill="rgba(16,185,129,0.04)" />
              <rect x="62" y="2" width="18" height="96" fill="rgba(245,158,11,0.06)" />
              <rect x="80" y="2" width="18" height="96" fill="rgba(56,189,248,0.04)" />
              {[20, 38, 62, 80].map((lx) => (
                <line
                  key={lx}
                  x1={lx}
                  y1="2"
                  x2={lx}
                  y2="98"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="0.3"
                  strokeDasharray="1.4 1.4"
                />
              ))}
              <text x="11" y="6" fill="rgba(203,213,225,0.5)" fontSize="2.2" textAnchor="middle">
                WL
              </text>
              <text x="29" y="6" fill="rgba(251,191,36,0.65)" fontSize="2.2" textAnchor="middle">
                LHS
              </text>
              <text x="50" y="6" fill="rgba(16,185,129,0.65)" fontSize="2.2" textAnchor="middle">
                CTR
              </text>
              <text x="71" y="6" fill="rgba(251,191,36,0.65)" fontSize="2.2" textAnchor="middle">
                RHS
              </text>
              <text x="89" y="6" fill="rgba(203,213,225,0.5)" fontSize="2.2" textAnchor="middle">
                WR
              </text>
            </g>
          )}

          {/* Standard Pitch Lines */}
          <g stroke="rgba(226,232,240,0.22)" strokeWidth="0.45" fill="none">
            <rect x="2" y="2" width="96" height="96" />
            <line x1="2" y1="50" x2="98" y2="50" />
            <circle cx="50" cy="50" r="9" />
            <circle cx="50" cy="50" r="0.6" fill="rgba(226,232,240,0.35)" />
            {/* Opponent Penalty Box (Top) */}
            <rect x="22" y="2" width="56" height="15" />
            <rect x="37" y="2" width="26" height="5.5" />
            {/* Own Penalty Box (Bottom) */}
            <rect x="22" y="83" width="56" height="15" />
            <rect x="37" y="92.5" width="26" height="5.5" />
          </g>

          {/* Arrowhead markers */}
          <defs>
            <marker
              id="tacMoveArrow"
              markerWidth="5"
              markerHeight="5"
              refX="3.5"
              refY="2.5"
              orient="auto"
            >
              <polygon points="0 0, 5 2.5, 0 5" fill="rgba(251,191,36,0.8)" />
            </marker>
            <marker
              id="tacLaneArrow"
              markerWidth="4.5"
              markerHeight="4.5"
              refX="3.2"
              refY="2.25"
              orient="auto"
            >
              <polygon points="0 0, 4.5 2.25, 0 4.5" fill="rgba(16,185,129,0.65)" />
            </marker>
          </defs>

          {/* Tactical Partnership Links */}
          {showTacticalLinks &&
            activeTacticalLinks.map((lnk) => {
              const pA = getDisplayPos(lnk.fromSlot);
              const pB = getDisplayPos(lnk.toSlot);
              const stroke =
                lnk.strength === 'STRONG'
                  ? 'rgba(16, 185, 129, 0.72)'
                  : lnk.strength === 'GOOD'
                  ? 'rgba(56, 189, 248, 0.55)'
                  : 'rgba(245, 158, 11, 0.42)';
              return (
                <line
                  key={`link_${lnk.fromSlot}_${lnk.toSlot}`}
                  x1={pA.x}
                  y1={100 - pA.y}
                  x2={pB.x}
                  y2={100 - pB.y}
                  stroke={stroke}
                  strokeWidth={lnk.strength === 'STRONG' ? '0.9' : '0.6'}
                  strokeDasharray={lnk.strength === 'DEVELOPING' ? '1.2 1.2' : undefined}
                />
              );
            })}

          {/* Progressive Passing Lanes */}
          {showPassingLanes &&
            passingLanes.map((lane) => {
              const pA = getDisplayPos(lane.fromSlot);
              const pB = getDisplayPos(lane.toSlot);
              return (
                <line
                  key={`lane_${lane.fromSlot}_${lane.toSlot}`}
                  x1={pA.x}
                  y1={100 - pA.y}
                  x2={pB.x}
                  y2={100 - pB.y}
                  stroke={
                    lane.strength === 'PRIMARY'
                      ? 'rgba(16, 185, 129, 0.46)'
                      : 'rgba(56, 189, 248, 0.24)'
                  }
                  strokeWidth={lane.strength === 'PRIMARY' ? '0.6' : '0.38'}
                  strokeDasharray={lane.strength === 'PRIMARY' ? undefined : '1.4 1.4'}
                  markerEnd={lane.strength === 'PRIMARY' ? 'url(#tacLaneArrow)' : undefined}
                />
              );
            })}

          {/* Movement Zones & Base -> Phase Vectors */}
          {showMovementZones &&
            tactics.slots.map((slot, idx) => {
              const pos = getDisplayPos(idx);
              const dx = pos.x - pos.baseX;
              const dy = pos.y - pos.baseY;
              const movedDist = Math.hypot(dx, dy);
              const isSelected = selectedSlotIdx === idx;
              return (
                <g key={`zone_${idx}`}>
                  {/* Player active movement zone aura */}
                  <ellipse
                    cx={pos.x}
                    cy={100 - pos.y}
                    rx={slot.position === 'GK' ? 6 : isSelected ? 10.5 : 8}
                    ry={slot.position === 'GK' ? 4.5 : isSelected ? 8.5 : 6.2}
                    fill={
                      isSelected
                        ? 'rgba(56, 189, 248, 0.16)'
                        : 'rgba(16, 185, 129, 0.08)'
                    }
                    stroke={
                      isSelected
                        ? 'rgba(56, 189, 248, 0.45)'
                        : 'rgba(16, 185, 129, 0.16)'
                    }
                    strokeWidth="0.3"
                  />
                  {/* Movement vector from Base position to active phase position */}
                  {pitchPhase !== 'BASE' && movedDist > 2.2 && (
                    <>
                      <circle
                        cx={pos.baseX}
                        cy={100 - pos.baseY}
                        r="1.15"
                        fill="rgba(251, 191, 36, 0.35)"
                        stroke="rgba(251, 191, 36, 0.7)"
                        strokeWidth="0.3"
                      />
                      <line
                        x1={pos.baseX}
                        y1={100 - pos.baseY}
                        x2={pos.x}
                        y2={100 - pos.y}
                        stroke="rgba(251, 191, 36, 0.72)"
                        strokeWidth="0.55"
                        strokeDasharray="1.4 1"
                        markerEnd="url(#tacMoveArrow)"
                      />
                    </>
                  )}
                </g>
              );
            })}
          {/* Dual-Shape Morph Vectors (Out-of-Possession Ghost -> In-Possession Active) */}
          {compareDualShape &&
            dualShape.vectors.map((vec) => {
              const showLine = vec.dist > 1.8;
              return (
                <g key={`dual_${vec.slotIdx}`}>
                  <circle
                    cx={vec.outX}
                    cy={100 - vec.outY}
                    r="2.1"
                    fill="rgba(56, 189, 248, 0.22)"
                    stroke="rgba(56, 189, 248, 0.85)"
                    strokeWidth="0.45"
                    strokeDasharray="0.9 0.7"
                  />
                  {showLine && (
                    <line
                      x1={vec.outX}
                      y1={100 - vec.outY}
                      x2={vec.inX}
                      y2={100 - vec.inY}
                      stroke="rgba(251, 191, 36, 0.85)"
                      strokeWidth="0.6"
                      strokeDasharray="1.5 1"
                      markerEnd="url(#tacMoveArrow)"
                    />
                  )}
                </g>
              );
            })}

          {/* Opponent Ghost Overlay Nodes */}
          {showOppGhost &&
            oppGhostNodes.map((node) => (
              <g key={`opp_ghost_${node.playerId}`}>
                <circle
                  cx={node.x}
                  cy={100 - node.y}
                  r={node.isThreat ? 3.2 : 2.3}
                  fill={node.isThreat ? 'rgba(244, 63, 94, 0.28)' : 'rgba(148, 163, 184, 0.16)'}
                  stroke={node.isThreat ? 'rgba(244, 63, 94, 0.9)' : 'rgba(244, 63, 94, 0.5)'}
                  strokeWidth={node.isThreat ? '0.6' : '0.4'}
                />
                <text
                  x={node.x}
                  y={100 - node.y + 0.9}
                  fill={node.isThreat ? '#FFE4E6' : 'rgba(254, 205, 211, 0.85)'}
                  fontSize="1.9"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  {node.position}
                </text>
              </g>
            ))}
        </svg>

        {/* Interactive Player Tokens */}
        {tactics.slots.map((slot, idx) => {
          const player = slot.playerId ? players[slot.playerId] : undefined;
          const pos = getDisplayPos(idx);
          const isSelected = selectedSlotIdx === idx;
          const isSwapSource = swapSource?.type === 'SLOT' && swapSource.idx === idx;
          const isDragging = draggingState?.slotIdx === idx && draggingState.moved;

          const roleEval = player
            ? evaluatePlayerRoleIntelligence(
                player,
                slot.role,
                slot.position,
                tactics.teamInstructions,
              )
            : null;
          const suitability = player
            ? getPositionSuitability(player.position, player.secondaryPositions, slot.position) * 100
            : 0;
          const fitScore = roleEval ? roleEval.overallSuitability : suitability;

          const ringColor =
            fitScore >= 76
              ? 'border-[#10B981]'
              : fitScore >= 58
              ? 'border-amber-400'
              : 'border-rose-400';

          const roleLabel = ROLE_SIMPLE_LABELS[slot.role]
            ? lang === 'id'
              ? ROLE_SIMPLE_LABELS[slot.role].id
              : ROLE_SIMPLE_LABELS[slot.role].en
            : slot.role;

          const shortName = player
            ? player.name.split(' ').slice(-1)[0]
            : slot.position;

          const hasCustomOverride = Boolean(
            activeCoordKey && slot.phaseCoords?.[activeCoordKey],
          );

          return (
            <button
              key={`token_${idx}_${slot.position}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (interactionMode !== 'DRAG') {
                  onSlotClick(idx);
                }
              }}
              onPointerDown={(e) => handleTokenPointerDown(e, idx, pos.x, pos.y)}
              onPointerMove={(e) => handleTokenPointerMove(e, slot.position === 'GK')}
              onPointerUp={(e) => handleTokenPointerUp(e, idx)}
              style={{
                left: `${pos.x}%`,
                top: `${100 - pos.y}%`,
              }}
              className={`group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center focus:outline-none transition-[left,top] duration-200 ${
                interactionMode === 'DRAG' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
              } ${
                isDragging ? 'z-30 scale-110 transition-none' : isSelected ? 'z-20' : 'z-10'
              }`}
            >
              <div
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 text-xs font-bold shadow-md transition-transform sm:h-11 sm:w-11 ${
                  isSelected
                    ? 'scale-110 border-[#38BDF8] ring-2 ring-[#38BDF8]/40'
                    : isSwapSource
                    ? 'scale-105 border-amber-400 ring-2 ring-amber-400/40'
                    : `${ringColor} group-hover:scale-105`
                }`}
                style={{
                  backgroundColor:
                    slot.position === 'GK' ? '#D97706' : clubPrimaryColor || '#10B981',
                  color: slot.position === 'GK' ? '#070D1A' : clubSecondaryColor || '#FFFFFF',
                }}
              >
                <span className="font-mono text-[11px] font-extrabold tabular-nums">
                  {player ? player.shirtNumber ?? slot.position : slot.position}
                </span>
                {/* Subtle custom phase coordinate pin */}
                {hasCustomOverride && (
                  <span
                    className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-[#070D1A] bg-[#38BDF8]"
                    title={lang === 'id' ? 'Posisi kustom fase ini' : 'Custom phase coordinate'}
                  />
                )}
              </div>

              <div className="mt-1 max-w-[82px] rounded bg-[#070D1A]/90 px-1.5 py-0.5 text-center leading-tight backdrop-blur-xs">
                <div className="truncate text-[10px] font-semibold text-white">
                  {shortName}
                </div>
                <div className="truncate font-mono text-[9px] text-slate-400 tabular-nums">
                  {slot.position} · {Math.round(fitScore)}
                </div>
              </div>

              {isSelected && (
                <div className="mt-0.5 max-w-[110px] truncate rounded bg-[#0F1B2E]/95 px-1.5 py-0.5 text-[9px] font-medium text-[#38BDF8]">
                  {roleLabel}
                </div>
              )}
            </button>
          );
        })}

        {/* Corner Phase Watermark */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 rounded bg-[#070D1A]/80 px-2 py-0.5 text-[10px] font-medium text-slate-300">
          {compareDualShape
            ? lang === 'id'
              ? `Perbandingan: ${dualShape.outPossLabel} Bertahan → ${dualShape.inPossLabel} Menyerang`
              : `Compare: ${dualShape.outPossLabel} Block → ${dualShape.inPossLabel} Attack`
            : lang === 'id'
            ? activePhaseMeta.labelId
            : activePhaseMeta.labelEn}
        </div>
        <div className="pointer-events-none absolute bottom-2.5 right-2.5 font-mono text-[10px] text-slate-400 tabular-nums">
          {tactics.formation}
        </div>
      </div>

      {/* Real-Time Structural Metrics Strip (Single-Elevation Hairline Bar) */}
      <div className="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2.5 sm:grid-cols-4">
        <div className="px-1">
          <div className="text-[11px] text-slate-500">
            {lang === 'id' ? 'Bentuk Menyerang' : 'In-Poss. Shape'}
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
            {shapeReport.inPossessionShapeLabel}
          </div>
        </div>
        <div className="px-1">
          <div className="text-[11px] text-slate-500">
            {lang === 'id' ? 'Skor Keseimbangan' : 'Balance Score'}
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
            {shapeReport.overallScore}/100
          </div>
        </div>
        <div className="px-1">
          <div className="text-[11px] text-slate-500">
            {lang === 'id' ? 'Rest Defense' : 'Rest Defense'}
          </div>
          <div
            className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
              shapeReport.restDefenseCount < 3
                ? 'text-rose-400'
                : shapeReport.restDefenseCount === 3
                ? 'text-amber-300'
                : 'text-[#10B981]'
            }`}
          >
            {shapeReport.restDefenseCount}{' '}
            <span className="text-[11px] font-normal text-slate-400">
              {lang === 'id' ? 'pemain' : 'players'}
            </span>
          </div>
        </div>
        <div className="px-1">
          <div className="text-[11px] text-slate-500">
            {lang === 'id' ? 'Kehadiran Kotak' : 'Box Presence'}
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-[#38BDF8] tabular-nums">
            {shapeReport.boxPresenceCount}{' '}
            <span className="text-[11px] font-normal text-slate-400">
              {lang === 'id' ? 'pemain' : 'players'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
