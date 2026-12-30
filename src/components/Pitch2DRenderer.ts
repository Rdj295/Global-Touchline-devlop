import {
  GoalNetRippleState,
  Match2DEngine,
  PITCH_H,
  PITCH_W,
  PitchFxEffect,
  ReplayFrame,
  SetPiecePose,
  ShotFlavor,
  SimPlayer,
} from '../engine/match2DEngine';
import { Language, MatchCameraMode, PlayerInjurySeverity } from '../types/game';
import { FM_MATCHDAY_ASSETS } from '../data/visualAssets';

export type OverlayMode = 'NONE' | 'TACTICAL_RUNS' | 'PASS_LANES' | 'OFFSIDE' | 'HEATMAP';

// Cached offscreen turf grass texture pattern (loaded once, zero per-frame allocation)
let cachedTurfImg: HTMLImageElement | null = null;
let cachedTurfLoaded = false;
let cachedTurfPattern: CanvasPattern | null = null;

function getTurfGrassPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedTurfPattern) return cachedTurfPattern;
  if (!cachedTurfImg && typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cachedTurfLoaded = true;
    };
    img.src = FM_MATCHDAY_ASSETS.turfGrassTexture;
    cachedTurfImg = img;
  }
  if (cachedTurfImg && cachedTurfLoaded) {
    try {
      const tile = document.createElement('canvas');
      tile.width = 192;
      tile.height = 192;
      const tctx = tile.getContext('2d');
      if (tctx) {
        tctx.drawImage(cachedTurfImg, 0, 0, 192, 192);
        cachedTurfPattern = ctx.createPattern(tile, 'repeat');
      }
    } catch {
      cachedTurfPattern = null;
    }
  }
  return cachedTurfPattern;
}

export interface CameraState {
  cx: number;
  cy: number;
  zoom: number;
}

export function createDefaultCameraState(): CameraState {
  return { cx: 0.5, cy: 0.5, zoom: 1 };
}

const LOGICAL_W = 1050;
const LOGICAL_H = 680;
// Proportional outer grass padding so inner pitch (960 x 622 -> 1.5434) matches true FIFA 105:68 (1.5441)
const PITCH_PAD_X = 45;
const PITCH_PAD_Y = 29;

// Offscreen static pitch surface cache (mowed stripes, turf grain, weather sheen, FIFA chalk lines)
// Regenerated ONLY when weather or turf texture load state changes -> massive 60fps speedup!
let staticPitchCanvas: HTMLCanvasElement | null = null;
let staticPitchKey = '';

// Pre-rendered player dome specular highlight sprites keyed by integer radius (eliminates 22 radial gradients/frame!)
const domeSpriteCache = new Map<number, HTMLCanvasElement>();

function getDomeHighlightSprite(radius: number): HTMLCanvasElement | null {
  const key = Math.round(radius * 2);
  const existing = domeSpriteCache.get(key);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;
  const r = key / 2;
  const size = Math.ceil(r * 2 + 4);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  const cx = size / 2;
  const cy = size / 2;
  const grad = g.createRadialGradient(cx - r * 0.32, cy - r * 0.36, r * 0.08, cx, cy, r);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
  grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.05)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.32)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  domeSpriteCache.set(key, c);
  return c;
}

function getColorLuminance(hex: string | undefined): number {
  if (!hex || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex.trim())) return 60;
  const raw = hex.trim().slice(1);
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function hitTestPitchPlayer(
  canvas: HTMLCanvasElement | null,
  clientX: number,
  clientY: number,
  engine: Match2DEngine,
  targetSide: 'home' | 'away',
  onlyInjured = true,
  cameraState?: CameraState,
): SimPlayer | null {
  if (!canvas || engine.activeReplay) return null;
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  // Map pointer into fixed logical coordinate space (1050x680) independent of DPR backing store!
  const rawX = ((clientX - rect.left) / rect.width) * LOGICAL_W;
  const rawY = ((clientY - rect.top) / rect.height) * LOGICAL_H;
  const zoom = cameraState ? Math.max(1, cameraState.zoom) : 1;
  const focusX = (cameraState?.cx ?? 0.5) * LOGICAL_W;
  const focusY = (cameraState?.cy ?? 0.5) * LOGICAL_H;
  const cx = (rawX - LOGICAL_W / 2) / zoom + focusX;
  const cy = (rawY - LOGICAL_H / 2) / zoom + focusY;

  const fieldW = LOGICAL_W - PITCH_PAD_X * 2;
  const fieldH = LOGICAL_H - PITCH_PAD_Y * 2;
  const toX = (mx: number) => PITCH_PAD_X + (mx / PITCH_W) * fieldW;
  const toY = (my: number) => PITCH_PAD_Y + (my / PITCH_H) * fieldH;

  let best: SimPlayer | null = null;
  let bestDist = 24 / zoom; // Generous logical-space tap radius scaled by zoom
  for (const p of engine.simPlayers) {
    if (p.redCard || p.side !== targetSide) continue;
    if (onlyInjured && p.injurySeverity === 'NONE') continue;
    const d = Math.hypot(toX(p.x) - cx, toY(p.y) - cy);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

interface RenderPlayer {
  id: string;
  side: 'home' | 'away';
  name: string;
  shirtNumber: number;
  position: SimPlayer['position'];
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  stamina: number;
  injurySeverity: PlayerInjurySeverity;
  injuryHealth: number;
  yellowCard: boolean;
  redCard: boolean;
  kickPulse: number;
  slideTimer: number;
  slideDirX: number;
  slideDirY: number;
  diveTimer: number;
  diveDirY: number;
  diveReach: number;
  jumpTimer: number;
  feintTimer: number;
  visionPulseTimer: number;
  blockTimer: number;
  celebrating: boolean;
  setPiecePose: SetPiecePose;
  intent?: SimPlayer['intent'];
  stridePhase?: number;
  strideAmplitude?: number;
  bodyLean?: number;
  liftZ?: number;
  gkReadyBias?: number;
}

interface RenderBall {
  x: number;
  y: number;
  z: number;
  spinAngle: number;
  ownerId: string | null;
  shotInFlight: boolean;
  shotFlavor?: ShotFlavor;
  gkInHands?: boolean;
  passTargetId: string | null;
  trail: Array<{ x: number; y: number; z: number }>;
}

interface RenderReferee {
  x: number;
  y: number;
  facing: number;
  whistleTimer: number;
  pointAngle?: number;
  pointTimer?: number;
  cardPopup: Match2DEngine['officials']['referee']['cardPopup'];
}

interface RenderView {
  isReplay: boolean;
  players: RenderPlayer[];
  ball: RenderBall;
  referee: RenderReferee;
  topAssistant: Match2DEngine['officials']['topAssistant'];
  bottomAssistant: Match2DEngine['officials']['bottomAssistant'];
  netRipple: GoalNetRippleState | null;
  pitchEffects: PitchFxEffect[];
  slideTrail: Array<{ x: number; y: number }>;
  crowdEnergy: number;
}

const GK_RENDER_PREFERRED_NUMS = [1, 13, 25, 31, 33] as const;

/**
 * Runtime pitch safety guard: ensures no two teammates ever render with the same shirt number (1–99),
 * even when loading legacy IndexedDB saves created prior to unique-number enforcement.
 */
function ensureUniquePitchShirtNumbers(players: RenderPlayer[]): RenderPlayer[] {
  const usedHome = new Set<number>();
  const usedAway = new Set<number>();
  let needsRemap = false;

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    const used = p.side === 'home' ? usedHome : usedAway;
    const n = Math.trunc(p.shirtNumber);
    if (n < 1 || n > 99 || used.has(n)) {
      needsRemap = true;
      break;
    }
    used.add(n);
  }

  if (!needsRemap) return players;

  usedHome.clear();
  usedAway.clear();
  return players.map((p) => {
    const used = p.side === 'home' ? usedHome : usedAway;
    const num = Math.trunc(p.shirtNumber);
    if (num >= 1 && num <= 99 && !used.has(num)) {
      used.add(num);
      return p;
    }
    let assigned = 99;
    if (p.position === 'GK') {
      const freeGk = GK_RENDER_PREFERRED_NUMS.find((g) => !used.has(g));
      if (freeGk !== undefined) {
        assigned = freeGk;
      } else {
        for (let k = 1; k <= 99; k++) {
          if (!used.has(k)) {
            assigned = k;
            break;
          }
        }
      }
    } else {
      for (let k = 2; k <= 99; k++) {
        if (!used.has(k)) {
          assigned = k;
          break;
        }
      }
      if (used.has(assigned) && !used.has(1)) assigned = 1;
    }
    used.add(assigned);
    return { ...p, shirtNumber: assigned };
  });
}

function buildRenderView(engine: Match2DEngine, replayFrame: ReplayFrame | null): RenderView {
  if (!replayFrame) {
    return {
      isReplay: false,
      players: ensureUniquePitchShirtNumbers(engine.simPlayers),
      ball: {
        x: engine.ball.x,
        y: engine.ball.y,
        z: engine.ball.z,
        spinAngle: engine.ball.spinAngle,
        ownerId: engine.ball.ownerId,
        shotInFlight: engine.ball.shotInFlight,
        shotFlavor: engine.ball.shotMeta?.flavor,
        gkInHands: engine.ball.gkInHands,
        passTargetId: engine.ball.passTargetId,
        trail: engine.ball.trail,
      },
      referee: engine.officials.referee,
      topAssistant: engine.officials.topAssistant,
      bottomAssistant: engine.officials.bottomAssistant,
      netRipple: engine.netRipple,
      pitchEffects: engine.pitchEffects,
      slideTrail: engine.activeCelebration?.slideTrail ?? [],
      crowdEnergy: engine.crowdEnergy,
    };
  }

  const metaById = new Map<string, SimPlayer>();
  for (const p of engine.simPlayers) metaById.set(p.id, p);

  const players: RenderPlayer[] = [];
  for (const rp of replayFrame.players) {
    const meta = metaById.get(rp.id);
    if (!meta) continue;
    players.push({
      id: rp.id,
      side: meta.side,
      name: meta.name,
      shirtNumber: meta.shirtNumber,
      position: meta.position,
      x: rp.x,
      y: rp.y,
      vx: rp.vx,
      vy: rp.vy,
      facing: rp.facing,
      stamina: meta.stamina,
      injurySeverity: meta.injurySeverity,
      injuryHealth: meta.injuryHealth,
      yellowCard: meta.yellowCard,
      redCard: false,
      kickPulse: rp.kickPulse,
      slideTimer: rp.slideTimer,
      slideDirX: rp.slideDirX,
      slideDirY: rp.slideDirY,
      diveTimer: rp.diveTimer,
      diveDirY: rp.diveDirY,
      diveReach: rp.diveReach,
      jumpTimer: rp.jumpTimer,
      feintTimer: rp.feintTimer,
      visionPulseTimer: 0,
      blockTimer: rp.blockTimer,
      celebrating: rp.celebrating,
      setPiecePose: rp.setPiecePose,
    });
  }

  return {
    isReplay: true,
    players: ensureUniquePitchShirtNumbers(players),
    ball: {
      x: replayFrame.ball.x,
      y: replayFrame.ball.y,
      z: replayFrame.ball.z,
      spinAngle: replayFrame.ball.spinAngle,
      ownerId: replayFrame.ball.ownerId,
      shotInFlight: replayFrame.ball.shotInFlight,
      shotFlavor: replayFrame.ball.shotFlavor,
      gkInHands: replayFrame.ball.gkInHands,
      passTargetId: null,
      trail: replayFrame.ball.trail,
    },
    referee: {
      x: replayFrame.referee.x,
      y: replayFrame.referee.y,
      facing: replayFrame.referee.facing,
      whistleTimer: replayFrame.referee.whistleTimer,
      pointAngle: replayFrame.referee.pointAngle,
      pointTimer: replayFrame.referee.pointTimer,
      cardPopup: null,
    },
    topAssistant: replayFrame.topAssistant,
    bottomAssistant: replayFrame.bottomAssistant,
    netRipple: replayFrame.netRipple,
    pitchEffects: replayFrame.pitchEffects,
    slideTrail: replayFrame.slideTrail,
    crowdEnergy: replayFrame.crowdEnergy,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Deterministic pseudo-random helper for confetti, stands, and rain streaks (zero heap churn per frame)
function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * High-DPI 60fps Football Manager 2D Classic ("Karambol") Full-Pitch Renderer
 * Static full-pitch tactical overview (zero dynamic zoom/pan) with rich on-pitch animations:
 * - Seamless Live + Interpolated Slow-Mo Goal Replay rendering
 * - Autonomous set-piece ball retrieval poses (Carry, Two-Hand Throw-In, Corner Signal, GK Place & Runup)
 * - Referee directional pointing arm, turf divots, rain splashes & stadium camera flashes
 */
export function drawPitchCanvas(
  canvas: HTMLCanvasElement | null,
  engine: Match2DEngine,
  overlay: OverlayMode,
  lang: Language,
  highlightedPlayerId?: string | null,
  cameraMode: MatchCameraMode = 'TACTICAL_WIDE',
  cameraState?: CameraState,
  frameDt = 1 / 60,
): void {
  if (!canvas || !canvas.isConnected) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (!engine || !engine.homeClub || !engine.awayClub || !engine.ball || !Array.isArray(engine.simPlayers)) {
    return;
  }

  // Automatic Retina/HiDPI backing store scaling (capped at 1.5x on narrow mobile screens to avoid GPU memory crashes)
  const rawDpr = typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 1) : 1;
  const maxDpr = rect.width < 640 ? 1.5 : 2;
  const dpr = Math.min(maxDpr, rawDpr);
  const targetBackingW = Math.round(LOGICAL_W * dpr);
  const targetBackingH = Math.round(LOGICAL_H * dpr);
  if (canvas.width !== targetBackingW || canvas.height !== targetBackingH) {
    canvas.width = targetBackingW;
    canvas.height = targetBackingH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const W = LOGICAL_W;
  const H = LOGICAL_H;
  const padX = PITCH_PAD_X;
  const padY = PITCH_PAD_Y;
  const fieldW = W - padX * 2;
  const fieldH = H - padY * 2;

  const toX = (mx: number) => padX + (mx / PITCH_W) * fieldW;
  const toY = (my: number) => padY + (my / PITCH_H) * fieldH;
  const pxPerMeterX = fieldW / PITCH_W;
  const pxPerMeterY = fieldH / PITCH_H;
  const tClock = engine.visualClock;
  const safeDt = clamp(frameDt, 0.004, 0.06);

  const replayFrame = engine.getInterpolatedReplayFrame();
  const view = buildRenderView(engine, replayFrame);

  // Base dark stadium background
  ctx.fillStyle = '#050C17';
  ctx.fillRect(0, 0, W, H);

  // Frame-rate independent Broadcast Camera Transform (silky damped motion + calm goal-kick transitions)
  const isGoalKick = engine.activeRestart?.kind === 'GOAL_KICK';
  const isThrowIn = engine.activeRestart?.kind === 'THROW_IN';
  const isSetPiece = Boolean(
    engine.pendingPenalty || engine.activeFreeKick || engine.activeCornerKick || view.ball.shotInFlight || view.isReplay,
  );
  const camPosAlpha = 1 - Math.exp(-(isGoalKick ? 3.2 : isThrowIn ? 3.8 : 4.6) * safeDt);
  const camZoomAlpha = 1 - Math.exp(-(isGoalKick ? 3.0 : 3.6) * safeDt);
  const camResetAlpha = 1 - Math.exp(-5.4 * safeDt);

  let activeZoom = 1;
  let focusNormX = 0.5;
  let focusNormY = 0.5;
  if (cameraMode !== 'TACTICAL_WIDE' && !engine.activeVarReview) {
    const ballVx = view.isReplay ? 0 : engine.ball.vx;
    const ballVy = view.isReplay ? 0 : engine.ball.vy;
    const ballSpeed = Math.hypot(ballVx, ballVy);
    // Subtle predictive look-ahead along ball flight; zeroed out on stationary dead balls to prevent wobble
    const leadScale = !isGoalKick && !isThrowIn && ballSpeed > 2.2 ? clamp((ballSpeed - 2.0) * 0.012, 0, 0.24) : 0;
    const goalKickLookAheadX = isGoalKick
      ? (engine.activeRestart?.side === 'home' ? 14 : -14)
      : 0;
    const aimWorldX = clamp(view.ball.x + ballVx * leadScale + goalKickLookAheadX, 4, PITCH_W - 4);
    const aimWorldY = isGoalKick
      ? lerp(view.ball.y, PITCH_H / 2, 0.35)
      : clamp(view.ball.y + ballVy * leadScale, 3, PITCH_H - 3);

    const bxNorm = clamp((padX + (aimWorldX / PITCH_W) * fieldW) / W, 0.08, 0.92);
    const byNorm = clamp((padY + (aimWorldY / PITCH_H) * fieldH) / H, 0.1, 0.9);
    const inFinalThird = view.ball.x < 28 || view.ball.x > PITCH_W - 28;
    const targetZoom = isGoalKick
      ? cameraMode === 'DIRECTOR_ZOOM'
        ? 1.14
        : 1.04
      : isThrowIn
      ? cameraMode === 'DIRECTOR_ZOOM'
        ? 1.18
        : 1.06
      : cameraMode === 'DIRECTOR_ZOOM'
      ? isSetPiece
        ? 1.38
        : 1.26
      : isSetPiece
      ? 1.22
      : inFinalThird
      ? 1.15
      : 1.05;

    const maxOffsetX = Math.max(0, 0.5 - 0.5 / targetZoom);
    const maxOffsetY = Math.max(0, 0.5 - 0.5 / targetZoom);
    const targetCx = clamp(bxNorm, 0.5 - maxOffsetX, 0.5 + maxOffsetX);
    const targetCy = clamp(byNorm, 0.5 - maxOffsetY, 0.5 + maxOffsetY);

    if (cameraState) {
      cameraState.zoom = lerp(cameraState.zoom, targetZoom, camZoomAlpha);
      const posDeadzone = isGoalKick ? 0.002 : 0.0012;
      if (Math.abs(targetCx - cameraState.cx) > posDeadzone) {
        cameraState.cx = lerp(cameraState.cx, targetCx, camPosAlpha);
      }
      if (Math.abs(targetCy - cameraState.cy) > posDeadzone) {
        cameraState.cy = lerp(cameraState.cy, targetCy, camPosAlpha);
      }
      const curMaxX = Math.max(0, 0.5 - 0.5 / cameraState.zoom);
      const curMaxY = Math.max(0, 0.5 - 0.5 / cameraState.zoom);
      cameraState.cx = clamp(cameraState.cx, 0.5 - curMaxX, 0.5 + curMaxX);
      cameraState.cy = clamp(cameraState.cy, 0.5 - curMaxY, 0.5 + curMaxY);
      activeZoom = cameraState.zoom;
      focusNormX = cameraState.cx;
      focusNormY = cameraState.cy;
    } else {
      activeZoom = targetZoom;
      focusNormX = targetCx;
      focusNormY = targetCy;
    }
  } else if (cameraState) {
    cameraState.zoom = lerp(cameraState.zoom, 1, camResetAlpha);
    cameraState.cx = lerp(cameraState.cx, 0.5, camResetAlpha);
    cameraState.cy = lerp(cameraState.cy, 0.5, camResetAlpha);
    if (Math.abs(cameraState.zoom - 1) < 0.001) cameraState.zoom = 1;
    activeZoom = cameraState.zoom;
    focusNormX = cameraState.cx;
    focusNormY = cameraState.cy;
  }

  ctx.save();
  if (activeZoom > 1.001) {
    ctx.translate(W / 2, H / 2);
    ctx.scale(activeZoom, activeZoom);
    ctx.translate(-focusNormX * W, -focusNormY * H);
  }

  // =========================================================================
  // 1. STADIUM PERIMETER (CROWD STANDS, DUGOUTS & REACTIVE LED AD BOARDS)
  // =========================================================================
  drawStadiumRim(ctx, engine, view, W, H, padX, padY, fieldW, fieldH, tClock, lang);

  // =========================================================================
  // 2. CACHED OFFSCREEN PITCH SURFACE, BROADCAST LIGHTING & FIFA MARKINGS
  // =========================================================================
  drawCachedPitchSurface(ctx, engine, W, H, padX, padY, fieldW, fieldH, toX, toY);

  // =========================================================================
  // 3. TACTICAL OVERLAYS (SUPPRESSED DURING GOAL REPLAY FOR BROADCAST CLARITY)
  // =========================================================================
  if (!view.isReplay) {
    drawTacticalOverlays(ctx, engine, overlay, padX, padY, fieldW, fieldH, toX, toY);
  }

  // =========================================================================
  // 4. ROLE TRAILS & ON-PITCH ACTION FX (TACKLES, DIVOTS, RAIN, FLASHES, BLOCKS)
  // =========================================================================
  drawGroundEffectsAndSetPieceGuides(
    ctx,
    engine,
    view,
    overlay,
    padY,
    fieldH,
    toX,
    toY,
    pxPerMeterX,
    pxPerMeterY,
    tClock,
  );

  // =========================================================================
  // 5. DYNAMIC RIPPLING GOAL NETS & CORNER FLAGS
  // =========================================================================
  drawGoalNets(ctx, view, padX, padY, fieldW, fieldH, toY);
  drawCornerFlags(ctx, engine, padX, padY, fieldW, fieldH, tClock);

  // =========================================================================
  // 6. MATCH OFFICIALS (2 TOUCHLINE ASSISTANTS + MAIN REFEREE)
  // =========================================================================
  drawAssistantReferees(ctx, view, toX, toY, tClock);

  // Active Pass Trajectory Preview Line (Live play only)
  if (!view.isReplay && !engine.ball.ownerId && engine.ball.passTargetId && !engine.activeCelebration) {
    const target = engine.simPlayers.find((p) => p.id === engine.ball.passTargetId);
    if (target) {
      ctx.save();
      ctx.strokeStyle =
        engine.ball.passType === 'THROUGH'
          ? 'rgba(16, 185, 129, 0.52)'
          : engine.ball.passType === 'SWITCH'
          ? 'rgba(56, 189, 248, 0.52)'
          : engine.ball.passType === 'CROSS'
          ? 'rgba(250, 204, 21, 0.48)'
          : 'rgba(255, 255, 255, 0.22)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(toX(engine.ball.x), toY(engine.ball.y));
      ctx.lineTo(toX(target.x), toY(target.y));
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // 7. 22 PLAYERS (AUTHENTIC FM 2D CLASSIC "KARAMBOL" DISCS + SET-PIECE POSES)
  // =========================================================================
  drawPlayersFM2D(ctx, engine, view, fieldW, toX, toY, tClock, highlightedPlayerId ?? null);

  // Main Referee (rendered at player layer with directional pointing arm, whistle rings & cards)
  drawMainReferee(ctx, view, toX, toY, tClock);

  // =========================================================================
  // 8. 3D-PROJECTED CLASSIC FOOTBALL (FLAVOR MOTION TRAIL, SHADOW, SPIN)
  // =========================================================================
  drawSoccerBall3D(ctx, engine, view, fieldW, toX, toY);

  // =========================================================================
  // 9. CELEBRATION CONFETTI & ATMOSPHERIC WEATHER / FLOODLIGHT OVERLAYS
  // =========================================================================
  if (!view.isReplay) {
    drawCelebrationConfetti(ctx, engine, toX, toY, tClock);
  }
  drawWeatherAndLighting(ctx, engine, W, H, padX, padY, fieldW, fieldH, tClock);

  // =========================================================================
  // 10. LIVE FIFA LAW 11 OFFSIDE CALL & VAR BROADCAST OVERLAYS
  // =========================================================================
  if (!view.isReplay) {
    drawLiveOffsideOverlay(ctx, engine, padX, padY, fieldW, fieldH, toX, toY, lang);
    drawVarPitchOverlay(ctx, engine, padX, padY, fieldW, fieldH, toX, toY);
  }

  // Restore camera transform before drawing screen-space broadcast border
  ctx.restore();

  // Subtle broadcast stadium floodlight vignette around canvas perimeter
  ctx.save();
  const stadiumVig = ctx.createRadialGradient(
    W / 2,
    H / 2,
    Math.min(W, H) * 0.42,
    W / 2,
    H / 2,
    Math.max(W, H) * 0.68,
  );
  stadiumVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  stadiumVig.addColorStop(1, 'rgba(6, 12, 24, 0.24)');
  ctx.fillStyle = stadiumVig;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Screen-space subtle broadcast border (Replay / VAR / Offside)
  if (view.isReplay) {
    ctx.save();
    // Subtle dark broadcast vignette at outer rim during slow-mo replay
    const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.66);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(5, 12, 23, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
    ctx.restore();
  } else if (engine.activeVarReview) {
    ctx.save();
    ctx.strokeStyle =
      engine.activeVarReview.stage === 'CHECKING'
        ? 'rgba(245, 158, 11, 0.78)'
        : 'rgba(56, 189, 248, 0.82)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);
    ctx.restore();
  } else if (engine.activeOffsideCall) {
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
    ctx.restore();
  }

  // Broadcast TV-Style Lower-Third Goal Banner: GOAL! 34' — Scorer (Assist)
  if (engine.goalBanner && engine.goalBanner.timer > 0) {
    drawBroadcastGoalLowerThird(ctx, engine, W, H, lang);
  }
}

function drawBroadcastGoalLowerThird(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  W: number,
  H: number,
  lang: Language,
): void {
  const gb = engine.goalBanner;
  if (!gb) return;
  const fadeAlpha = clamp(gb.timer / 0.55, 0, 1);
  const isHomeGoal = gb.clubName === engine.homeClub.name || gb.clubName === engine.homeClub.shortName;
  const clubColor = isHomeGoal ? engine.homeClub.primaryColor : engine.awayClub.primaryColor;
  const clubSecondary = isHomeGoal ? engine.homeClub.secondaryColor : engine.awayClub.secondaryColor;

  // Look up matching goal event to extract assist name if available
  const latestGoal = [...engine.events].reverse().find((ev) => ev.type === 'Goal');
  const assistName = latestGoal?.assistPlayerId
    ? engine.simPlayers.find((p) => p.id === latestGoal.assistPlayerId)?.name
    : undefined;
  const scorerLine = assistName ? `${gb.scorer} (${assistName})` : gb.scorer;
  const goalPrefix = lang === 'id' ? 'GOL!' : 'GOAL!';
  const headline = `${goalPrefix}  ${gb.minute}' — ${scorerLine}`;

  ctx.save();
  ctx.globalAlpha = fadeAlpha;
  ctx.font = '800 15px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const textW = ctx.measureText(headline).width;
  const subText = `${gb.clubName.toUpperCase()}  ·  ${engine.homeClub.shortName} ${engine.homeGoals} - ${engine.awayGoals} ${engine.awayClub.shortName}`;
  ctx.font = '700 11px "JetBrains Mono", monospace';
  const subW = ctx.measureText(subText).width;

  const maxBoxW = Math.max(220, W - 24);
  const boxW = clamp(Math.max(textW, subW) + 56, Math.min(280, maxBoxW), maxBoxW);
  const boxH = 54;
  const boxX = (W - boxW) / 2;
  const boxY = H - boxH - 18;

  // Broadcast dark-slate card
  ctx.fillStyle = 'rgba(7, 13, 26, 0.94)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 10);
  ctx.fill();

  // Subtle metallic hairline outline
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Club color vertical broadcast accent bar on left
  ctx.fillStyle = clubColor || '#10B981';
  ctx.beginPath();
  ctx.roundRect(boxX + 4, boxY + 4, 6, boxH - 8, 3);
  ctx.fill();

  // Secondary top-right club accent tick
  ctx.fillStyle = clubSecondary || '#38BDF8';
  ctx.fillRect(boxX + boxW - 26, boxY + 8, 16, 3);

  // Main Goal + Minute + Scorer (Assist) Line (unambiguous sans-serif so "GOL!" never looks like "GOLI")
  const textMaxW = Math.max(120, boxW - 44);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '800 15px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillStyle = '#10B981';
  const prefixText = `${goalPrefix}  ${gb.minute}'`;
  ctx.fillText(prefixText, boxX + 20, boxY + 20, Math.min(120, textMaxW * 0.42));
  const prefixW = Math.min(ctx.measureText(prefixText).width, textMaxW * 0.42);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 14.5px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(` — ${scorerLine}`, boxX + 20 + prefixW, boxY + 20, Math.max(80, textMaxW - prefixW));

  // Sub-line: Club & Live Scoreboard
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(subText, boxX + 20, boxY + 39, textMaxW);

  ctx.restore();
}

// ============================================================================
// SUB-RENDERERS
// ============================================================================

function drawStadiumRim(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  view: RenderView,
  W: number,
  H: number,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  tClock: number,
  lang: Language,
): void {
  // Concrete & dark turf apron surrounding the pitch
  ctx.fillStyle = '#071410';
  ctx.fillRect(0, 0, W, H);

  // Subtle stepped stadium stand tiers on top, bottom, left, right
  ctx.fillStyle = '#09111F';
  ctx.fillRect(0, 0, W, padY - 14);
  ctx.fillRect(0, H - (padY - 14), W, padY - 14);
  ctx.fillRect(0, 0, padX - 18, H);
  ctx.fillRect(W - (padX - 18), 0, padX - 18, H);

  // Minimalist supporter crowd dots along top & bottom stands (FM-inspired subtle energy)
  const energy = view.crowdEnergy;
  const homeCol = engine.homeClub.primaryColor;
  const homeSec = engine.homeClub.secondaryColor;
  const awayCol = engine.awayClub.primaryColor;
  const awaySec = engine.awayClub.secondaryColor;

  const dotStep = 14;
  for (let row = 0; row < 2; row++) {
    const topY = 7 + row * 8;
    const botY = H - 7 - row * 8;
    for (let x = 22; x < W - 22; x += dotStep) {
      const seed = x * 0.13 + row * 19.7;
      const isHomeSection = x < W * 0.64;
      const rPick = hash01(seed);
      const col = isHomeSection
        ? rPick > 0.62
          ? homeCol
          : rPick > 0.35
          ? homeSec
          : '#334155'
        : rPick > 0.58
        ? awayCol
        : rPick > 0.32
        ? awaySec
        : '#334155';

      // Subtle vertical wave during goals / big chances
      const wave = energy > 0.05 ? Math.sin(tClock * 11 + x * 0.07 + row) * energy * 2.4 : 0;
      const alpha = 0.28 + energy * 0.45 + (rPick > 0.85 ? 0.15 : 0);

      ctx.fillStyle = col;
      ctx.globalAlpha = Math.min(0.92, alpha);
      ctx.beginPath();
      ctx.arc(x, topY - wave, 2.2 + energy * 0.6, 0, Math.PI * 2);
      ctx.arc(x + 4, botY + wave, 2.2 + energy * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Reactive Sideline LED Ad Boards (Top & Bottom outside the touchlines)
  const isGoalFlash = Boolean(engine.activeCelebration || engine.goalBanner || view.isReplay);
  const pulse = 0.5 + 0.5 * Math.sin(tClock * 9);
  const ledTopY = padY - 11;
  const ledBotY = padY + fieldH + 4;
  const ledH = 7;

  ctx.fillStyle = isGoalFlash ? (pulse > 0.5 ? '#064E3B' : '#0B2938') : '#0B1324';
  ctx.fillRect(padX + 18, ledTopY, fieldW - 36, ledH);
  ctx.fillRect(padX + 18, ledBotY, fieldW - 36, ledH);

  ctx.strokeStyle = view.isReplay ? '#38BDF8' : isGoalFlash ? '#10B981' : 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(padX + 18, ledTopY, fieldW - 36, ledH);
  ctx.strokeRect(padX + 18, ledBotY, fieldW - 36, ledH);

  // LED board crisp micro-text segments
  const goalWord = view.isReplay
    ? lang === 'id'
      ? 'TAYANGAN ULANG · GOAL REPLAY'
      : 'BROADCAST REPLAY · GOAL'
    : lang === 'id'
    ? 'GOL! · GOL! · GOL!'
    : 'GOAL! · GOAL! · GOAL!';
  const segments = isGoalFlash
    ? [goalWord, engine.activeReplay?.clip.clubName.toUpperCase() || engine.goalBanner?.clubName.toUpperCase() || 'WORLD TOUCHLINE', goalWord]
    : [
        engine.homeClub.name.toUpperCase(),
        'WORLD TOUCHLINE · MATCHDAY LIVE',
        engine.awayClub.name.toUpperCase(),
      ];

  ctx.save();
  ctx.font = '700 6.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isGoalFlash ? (pulse > 0.5 ? '#34D399' : '#FDE047') : 'rgba(203, 213, 225, 0.52)';
  const segW = (fieldW - 36) / segments.length;
  for (let i = 0; i < segments.length; i++) {
    const cx = padX + 18 + segW * (i + 0.5);
    ctx.fillText(segments[i], cx, ledTopY + ledH / 2 + 0.4);
    ctx.fillText(segments[(i + 1) % segments.length], cx, ledBotY + ledH / 2 + 0.4);
  }
  // FM PC Home & Away Technical Areas + Dugout Benches along lower touchline
  const midX = padX + fieldW / 2;
  const techY = padY + fieldH + 12.5;
  const techW = 54;
  const techH = 12;
  const drawDugout = (cx: number, primary: string, secondary: string) => {
    ctx.save();
    // Dashed FIFA technical area box
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.36)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.strokeRect(cx - techW / 2, padY + fieldH + 11.5, techW, techH + 3);
    ctx.setLineDash([]);

    // Dugout roof & bench shelter
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(cx - techW / 2 + 4, techY + 3, techW - 8, 8.5);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(cx - techW / 2 + 4, techY + 3, techW - 8, 8.5);

    // Club accent stripe on dugout roof
    ctx.fillStyle = primary;
    ctx.fillRect(cx - techW / 2 + 4, techY + 3, techW - 8, 2);

    // Seated substitutes & manager dots
    for (let s = 0; s < 6; s++) {
      const sx = cx - techW / 2 + 10 + s * 6.4;
      ctx.fillStyle = s === 0 ? '#E2E8F0' : primary;
      ctx.beginPath();
      ctx.arc(sx, techY + 8, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = s === 0 ? '#0F172A' : secondary;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    ctx.restore();
  };
  drawDugout(midX - 58, engine.homeClub.primaryColor, engine.homeClub.secondaryColor);
  drawDugout(midX + 58, engine.awayClub.primaryColor, engine.awayClub.secondaryColor);

  ctx.restore();
}

function drawCachedPitchSurface(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  W: number,
  H: number,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  toX: (mx: number) => number,
  toY: (my: number) => number,
): void {
  // Ensure turf pattern texture kicks off async load if not yet ready
  getTurfGrassPattern(ctx);
  const cacheKey = `${W}x${H}|${engine.weather}|${cachedTurfLoaded ? 1 : 0}|v2`;
  if (!staticPitchCanvas || staticPitchKey !== cacheKey) {
    if (typeof document !== 'undefined') {
      const off = staticPitchCanvas ?? document.createElement('canvas');
      off.width = W;
      off.height = H;
      const octx = off.getContext('2d');
      if (octx) {
        octx.clearRect(0, 0, W, H);
        drawPitchSurfaceAndLines(octx, engine, padX, padY, fieldW, fieldH, toX, toY);
        // Broadcast floodlight focus vignette: bright central turf, crisp darkened touchline surround
        const lightGrad = octx.createRadialGradient(
          padX + fieldW * 0.5,
          padY + fieldH * 0.48,
          fieldH * 0.2,
          padX + fieldW * 0.5,
          padY + fieldH * 0.5,
          fieldW * 0.64,
        );
        lightGrad.addColorStop(0, 'rgba(255, 255, 255, 0.075)');
        lightGrad.addColorStop(0.58, 'rgba(255, 255, 255, 0.01)');
        lightGrad.addColorStop(1, 'rgba(2, 6, 23, 0.32)');
        octx.fillStyle = lightGrad;
        octx.fillRect(0, 0, W, H);
        staticPitchCanvas = off;
        staticPitchKey = cacheKey;
      }
    }
  }
  if (staticPitchCanvas) {
    ctx.drawImage(staticPitchCanvas, 0, 0, W, H);
  } else {
    drawPitchSurfaceAndLines(ctx, engine, padX, padY, fieldW, fieldH, toX, toY);
  }
}

function drawPitchSurfaceAndLines(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  toX: (mx: number) => number,
  toY: (my: number) => number,
): void {
  // Authentic Broadcast Classic mowed emerald grass stripes + sharper contrast & natural turf wear
  const stripes = 18;
  const stripeW = fieldW / stripes;
  let cLight = '#26753C';
  let cDark = '#1C5B2E';
  if (engine.weather === 'CLEAR_DAY') {
    cLight = '#328644';
    cDark = '#256B34';
  } else if (engine.weather === 'TROPICAL_RAIN') {
    cLight = '#1E5D32';
    cDark = '#154725';
  } else if (engine.weather === 'HUMID_DUSK') {
    cLight = '#2C7037';
    cDark = '#21562A';
  } else if (engine.weather === 'HEAVY_WIND') {
    cLight = '#286E3E';
    cDark = '#1D552F';
  }

  // Deep stadium turf surround outside chalk lines
  ctx.fillStyle = '#0d2b1a';
  ctx.fillRect(0, 0, padX * 2 + fieldW, padY * 2 + fieldH);

  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? cLight : cDark;
    ctx.fillRect(padX + i * stripeW, padY, stripeW + 0.6, fieldH);
  }

  // Subtle horizontal cross-mow sheen (classic broadcast lawn grid)
  const hBands = 10;
  const hBandH = fieldH / hBands;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.036)';
  for (let r = 0; r < hBands; r += 2) {
    ctx.fillRect(padX, padY + r * hBandH, fieldW, hBandH);
  }

  // Composite generated photorealistic stadium ryegrass micro-texture over stripes
  const turfPattern = getTurfGrassPattern(ctx);
  if (turfPattern) {
    ctx.save();
    ctx.globalAlpha = engine.weather === 'CLEAR_DAY' ? 0.25 : 0.2;
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = turfPattern;
    ctx.fillRect(padX, padY, fieldW, fieldH);
    ctx.restore();
  }

  // Subtle realistic goalkeeper 6-yard box, penalty spot & center-spot turf wear
  ctx.save();
  const wearAlpha = engine.weather === 'TROPICAL_RAIN' ? 0.16 : 0.09;
  ctx.fillStyle = `rgba(116, 92, 54, ${wearAlpha})`;
  ctx.beginPath();
  ctx.ellipse(toX(2.8), toY(PITCH_H / 2), 16, 26, 0, 0, Math.PI * 2);
  ctx.ellipse(toX(PITCH_W - 2.8), toY(PITCH_H / 2), 16, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(116, 92, 54, ${(wearAlpha * 0.55).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(toX(PITCH_W / 2), toY(PITCH_H / 2), 14, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle wet pitch sheen or sunlit center highlight
  if (engine.weather === 'TROPICAL_RAIN') {
    const wetGrad = ctx.createLinearGradient(padX, padY, padX + fieldW, padY + fieldH);
    wetGrad.addColorStop(0, 'rgba(56, 189, 248, 0.06)');
    wetGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.09)');
    wetGrad.addColorStop(1, 'rgba(56, 189, 248, 0.05)');
    ctx.fillStyle = wetGrad;
    ctx.fillRect(padX, padY, fieldW, fieldH);
  } else if (engine.weather === 'CLEAR_DAY') {
    const sunGrad = ctx.createLinearGradient(padX, padY, padX + fieldW, padY + fieldH);
    sunGrad.addColorStop(0, 'rgba(254, 243, 199, 0.09)');
    sunGrad.addColorStop(0.55, 'rgba(254, 243, 199, 0.01)');
    sunGrad.addColorStop(1, 'rgba(15, 23, 42, 0.04)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(padX, padY, fieldW, fieldH);

    // Subtle Daytime Stadium Roof Shadow along upper-left touchline
    ctx.save();
    const roofGrad = ctx.createLinearGradient(padX, padY, padX + fieldW * 0.32, padY + fieldH * 0.22);
    roofGrad.addColorStop(0, 'rgba(4, 12, 24, 0.22)');
    roofGrad.addColorStop(0.7, 'rgba(4, 12, 24, 0.09)');
    roofGrad.addColorStop(1, 'rgba(4, 12, 24, 0)');
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(padX, padY);
    ctx.lineTo(padX + fieldW * 0.22, padY);
    ctx.lineTo(padX + fieldW * 0.10, padY + fieldH);
    ctx.lineTo(padX, padY + fieldH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Crisp High-Contrast White FIFA Pitch Chalk Markings with subtle embedded grass border
  ctx.save();
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.24)';
  ctx.lineWidth = 3.2;
  ctx.strokeRect(padX, padY, fieldW, fieldH);
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2.0;
  ctx.strokeRect(padX, padY, fieldW, fieldH);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(toX(PITCH_W / 2), padY);
  ctx.lineTo(toX(PITCH_W / 2), padY + fieldH);
  ctx.stroke();

  // Center circle & spot
  const circleR = (9.15 / PITCH_W) * fieldW;
  ctx.beginPath();
  ctx.arc(toX(PITCH_W / 2), toY(PITCH_H / 2), circleR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(241, 245, 249, 0.8)';
  ctx.beginPath();
  ctx.arc(toX(PITCH_W / 2), toY(PITCH_H / 2), 3.2, 0, Math.PI * 2);
  ctx.fill();

  const penW = (16.5 / PITCH_W) * fieldW;
  const penH = (40.3 / PITCH_H) * fieldH;
  const sixW = (5.5 / PITCH_W) * fieldW;
  const sixH = (18.3 / PITCH_H) * fieldH;

  // Penalty boxes & 6-yard boxes
  ctx.strokeRect(padX, padY + (fieldH - penH) / 2, penW, penH);
  ctx.strokeRect(padX, padY + (fieldH - sixH) / 2, sixW, sixH);
  ctx.strokeRect(padX + fieldW - penW, padY + (fieldH - penH) / 2, penW, penH);
  ctx.strokeRect(padX + fieldW - sixW, padY + (fieldH - sixH) / 2, sixW, sixH);

  // Penalty spots
  const leftSpotX = toX(11);
  const rightSpotX = toX(PITCH_W - 11);
  const midY = toY(PITCH_H / 2);
  ctx.beginPath();
  ctx.arc(leftSpotX, midY, 2.6, 0, Math.PI * 2);
  ctx.arc(rightSpotX, midY, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Penalty D-arcs (cos(alpha) = (16.5 - 11) / 9.15 = 0.601 -> ~0.926 rad)
  ctx.beginPath();
  ctx.arc(leftSpotX, midY, circleR, -0.926, 0.926);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rightSpotX, midY, circleR, Math.PI - 0.926, Math.PI + 0.926);
  ctx.stroke();

  // Corner quarter arcs
  const cornerR = 9;
  ctx.beginPath();
  ctx.arc(padX, padY, cornerR, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + fieldW, padY, cornerR, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX, padY + fieldH, cornerR, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + fieldW, padY + fieldH, cornerR, Math.PI, Math.PI * 1.5);
  ctx.stroke();
}

function drawTacticalOverlays(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  overlay: OverlayMode,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  toX: (mx: number) => number,
  toY: (my: number) => number,
): void {
  if (overlay === 'HEATMAP') {
    // Zero-allocation direct read (fixes 60fps buildMatchRecord() bottleneck!) + smooth broadcast thermal colors
    const grid = engine.getZoneGrid();
    let maxV = 1;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c] > maxV) maxV = grid[r][c];
      }
    }
    const cw = fieldW / 12;
    const ch = fieldH / 8;
    ctx.save();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 12; c++) {
        const intensity = grid[r][c] / maxV;
        if (intensity <= 0.08) continue;
        const cx = padX + (c + 0.5) * cw;
        const cy = padY + (r + 0.5) * ch;
        const col =
          intensity > 0.72
            ? `rgba(239, 68, 68, ${(intensity * 0.42).toFixed(2)})`
            : intensity > 0.45
            ? `rgba(245, 158, 11, ${(intensity * 0.36).toFixed(2)})`
            : intensity > 0.24
            ? `rgba(16, 185, 129, ${(intensity * 0.32).toFixed(2)})`
            : `rgba(56, 189, 248, ${(intensity * 0.26).toFixed(2)})`;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw * 0.68, ch * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // Build O(1) player map once per overlay pass (eliminates nested .find() loops)
  const playerMap = new Map<string, SimPlayer>();
  for (const p of engine.simPlayers) playerMap.set(p.id, p);

  if (overlay === 'TACTICAL_RUNS' && !engine.activeCelebration) {
    for (const p of engine.simPlayers) {
      if (p.redCard || p.position === 'GK') continue;
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      if (Math.hypot(dx, dy) < 4.5) continue;

      let color = '';
      if (
        p.intent === 'RUN_IN_BEHIND' ||
        p.intent === 'OVERLAP' ||
        p.intent === 'CUT_INSIDE' ||
        p.intent === 'BOX_CRASH'
      ) {
        color = 'rgba(16, 185, 129, 0.65)';
      } else if (p.intent === 'SUPPORT_TRIANGLE' || p.intent === 'DROP_DEEP') {
        color = 'rgba(56, 189, 248, 0.45)';
      } else if (p.intent === 'PRESS_BALL' || p.intent === 'COVER_SHADOW') {
        color = 'rgba(245, 158, 11, 0.56)';
      } else {
        continue;
      }

      const sx = toX(p.x);
      const sy = toY(p.y);
      const ex = toX(p.targetX);
      const ey = toY(p.targetY);
      const ang = Math.atan2(ey - sy, ex - sx);

      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - 6.5 * Math.cos(ang - 0.45), ey - 6.5 * Math.sin(ang - 0.45));
      ctx.lineTo(ex - 6.5 * Math.cos(ang + 0.45), ey - 6.5 * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const defendingSide: 'home' | 'away' =
      engine.ball.lastTouchClubId === engine.homeClub.id ? 'away' : 'home';
    const presserId = engine.primaryPresserId[defendingSide];
    const coverId = engine.coverDefenderId[defendingSide];
    const presser = presserId ? playerMap.get(presserId) : undefined;
    const cover = coverId ? playerMap.get(coverId) : undefined;
    if (presser) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.30)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(toX(presser.x), toY(presser.y), 22, 0, Math.PI * 2);
      ctx.stroke();
      if (cover) {
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(toX(presser.x), toY(presser.y));
        ctx.lineTo(toX(cover.x), toY(cover.y));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw synchronized Linked Backline Chain for both teams (shows compact dynamic shifting!)
    const drawBacklineChain = (side: 'home' | 'away', strokeCol: string) => {
      const defs = engine.simPlayers
        .filter((p) => p.side === side && !p.redCard && (p.position === 'CB' || p.position === 'LB' || p.position === 'RB'))
        .sort((a, b) => a.y - b.y);
      if (defs.length < 2) return;
      ctx.save();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      defs.forEach((d, idx) => {
        if (idx === 0) ctx.moveTo(toX(d.x), toY(d.y));
        else ctx.lineTo(toX(d.x), toY(d.y));
      });
      ctx.stroke();
      ctx.restore();
    };
    drawBacklineChain('home', 'rgba(56, 189, 248, 0.45)');
    drawBacklineChain('away', 'rgba(245, 158, 11, 0.45)');

    // Draw Modern FM Unique Marking Assignments (O(1) map lookup!)
    const defMarks = engine.defensiveMarks?.[defendingSide];
    if (defMarks) {
      ctx.save();
      ctx.setLineDash([2.5, 3]);
      ctx.lineWidth = 1.25;
      for (const [defId, info] of Object.entries(defMarks)) {
        const defP = playerMap.get(defId);
        const attP = playerMap.get(info.targetId);
        if (!defP || defP.redCard || !attP || attP.redCard) continue;
        ctx.strokeStyle =
          info.role === 'COVER' ? 'rgba(56, 189, 248, 0.42)' : 'rgba(248, 113, 113, 0.52)';
        ctx.beginPath();
        ctx.moveTo(toX(defP.x), toY(defP.y));
        ctx.lineTo(toX(attP.x), toY(attP.y));
        ctx.stroke();
      }
      ctx.restore();
    }

    const drawPhaseTag = (text: string, x: number, align: 'left' | 'right', accent: string) => {
      ctx.save();
      ctx.font = '700 9.5px "JetBrains Mono", monospace';
      const tw = ctx.measureText(text).width + 14;
      const bx = align === 'left' ? x : x - tw;
      ctx.fillStyle = 'rgba(7, 13, 26, 0.8)';
      ctx.fillRect(bx, padY + 6, tw, 17);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, padY + 6, tw, 17);
      ctx.fillStyle = accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 7, padY + 15);
      ctx.restore();
    };
    drawPhaseTag(
      `${engine.homeClub.shortName} · ${engine.homeTacticalPhase.replace('_', ' ')}`,
      padX + 8,
      'left',
      '#38BDF8',
    );
    drawPhaseTag(
      `${engine.awayClub.shortName} · ${engine.awayTacticalPhase.replace('_', ' ')}`,
      padX + fieldW - 8,
      'right',
      '#F59E0B',
    );
    return;
  }

  if (overlay === 'OFFSIDE') {
    // Exact FIFA Law 11 2nd-last defender line (includes GK in sort!) + linked backline chain
    const homeActive = engine.simPlayers.filter((p) => p.side === 'home' && !p.redCard).map((p) => p.x).sort((a, b) => a - b);
    const awayActive = engine.simPlayers.filter((p) => p.side === 'away' && !p.redCard).map((p) => p.x).sort((a, b) => b - a);
    if (homeActive.length >= 2 && awayActive.length >= 2) {
      const homeLineX = Math.min(PITCH_W / 2, homeActive[1]);
      const awayLineX = Math.max(PITCH_W / 2, awayActive[1]);
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.beginPath();
      ctx.moveTo(toX(homeLineX), padY);
      ctx.lineTo(toX(homeLineX), padY + fieldH);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
      ctx.beginPath();
      ctx.moveTo(toX(awayLineX), padY);
      ctx.lineTo(toX(awayLineX), padY + fieldH);
      ctx.stroke();

      // Highlight backline chain links too
      for (const side of ['home', 'away'] as const) {
        const defs = engine.simPlayers
          .filter((p) => p.side === side && !p.redCard && (p.position === 'CB' || p.position === 'LB' || p.position === 'RB'))
          .sort((a, b) => a.y - b.y);
        if (defs.length >= 2) {
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = side === 'home' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(245, 158, 11, 0.45)';
          ctx.beginPath();
          defs.forEach((d, idx) => {
            if (idx === 0) ctx.moveTo(toX(d.x), toY(d.y));
            else ctx.lineTo(toX(d.x), toY(d.y));
          });
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    return;
  }

  if (overlay === 'PASS_LANES' && engine.ball.ownerId) {
    const carrier = engine.simPlayers.find((p) => p.id === engine.ball.ownerId);
    if (carrier) {
      const teammates = engine.simPlayers
        .filter((p) => p.side === carrier.side && p.id !== carrier.id && p.position !== 'GK' && !p.redCard)
        .sort((a, b) => Math.hypot(a.x - carrier.x, a.y - carrier.y) - Math.hypot(b.x - carrier.x, b.y - carrier.y))
        .slice(0, 4);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.48)';
      ctx.lineWidth = 1.6;
      for (const tm of teammates) {
        ctx.beginPath();
        ctx.moveTo(toX(carrier.x), toY(carrier.y));
        ctx.lineTo(toX(tm.x), toY(tm.y));
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function drawGroundEffectsAndSetPieceGuides(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  view: RenderView,
  overlay: OverlayMode,
  padY: number,
  fieldH: number,
  toX: (mx: number) => number,
  toY: (my: number) => number,
  pxPerMeterX: number,
  pxPerMeterY: number,
  tClock: number,
): void {
  // 0. Per-Player Dynamic Role Movement Trails (Live play only)
  if (!view.isReplay && !engine.activeCelebration) {
    const trailBoost = overlay === 'TACTICAL_RUNS' ? 1.0 : 0.62;
    for (const p of engine.simPlayers) {
      if (p.redCard || p.roleTrail.length < 2) continue;
      let rgb = '56, 189, 248';
      if (p.intent === 'CUT_INSIDE') rgb = '16, 185, 129';
      else if (p.intent === 'RUN_IN_BEHIND' || p.intent === 'BOX_CRASH') rgb = '250, 204, 21';
      else if (p.intent === 'PRESS_BALL') rgb = '244, 63, 94';
      else if (p.intent === 'OVERLAP') rgb = '56, 189, 248';

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < p.roleTrail.length; i++) {
        const a = p.roleTrail[i - 1];
        const b = p.roleTrail[i];
        const frac = i / p.roleTrail.length;
        ctx.strokeStyle = `rgba(${rgb}, ${(frac * 0.44 * trailBoost).toFixed(2)})`;
        ctx.lineWidth = 1.4 + frac * 2.2;
        ctx.beginPath();
        ctx.moveTo(toX(a.x), toY(a.y));
        ctx.lineTo(toX(b.x), toY(b.y));
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 1. Knee-slide twin grass streaks during celebration (both Live & Goal Replay!)
  if (view.slideTrail.length > 1) {
    const trail = view.slideTrail;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(187, 247, 208, 0.38)';
    ctx.lineWidth = 2.4;
    for (const offset of [-3, 3]) {
      ctx.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const px = toX(pt.x) + offset * 0.6;
        const py = toY(pt.y) + offset;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Pitch FX (Bounces, Tackles, Turf Divots, Rain Splash, Camera Flashes, Shot Blocks, Header, GK Parry/Claim, Feint, Press, Vision, Offside Trap)
  for (const fx of view.pitchEffects) {
    const prog = 1 - fx.timer / fx.maxTimer; // 0 -> 1
    const alpha = Math.max(0, 1 - prog);
    const px = toX(fx.x);
    const py = toY(fx.y);

    ctx.save();
    if (fx.kind === 'BOUNCE') {
      ctx.strokeStyle = `rgba(226, 232, 240, ${(alpha * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(px, py, 4 + prog * 12, 2.5 + prog * 7.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'TACKLE') {
      // Enhanced turf dust spray + skid crescent
      ctx.strokeStyle = `rgba(187, 247, 208, ${(alpha * 0.45).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, 5 + prog * 10, 0, Math.PI * 1.1);
      ctx.stroke();
      ctx.fillStyle = `rgba(167, 243, 208, ${(alpha * 0.44).toFixed(2)})`;
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2 + fx.x;
        const rad = 3 + prog * 14;
        ctx.beginPath();
        ctx.arc(px + Math.cos(ang) * rad, py + Math.sin(ang) * rad * 0.7, 2.0 * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (fx.kind === 'POST_SPARK') {
      ctx.strokeStyle = `rgba(253, 224, 71, ${(alpha * 0.9).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 4 + prog * 18, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(ang) * (4 + prog * 6), py + Math.sin(ang) * (4 + prog * 6));
        ctx.lineTo(px + Math.cos(ang) * (10 + prog * 14), py + Math.sin(ang) * (10 + prog * 14));
        ctx.stroke();
      }
    } else if (fx.kind === 'SHOT_BLOCK') {
      // Defender shield impact burst & radial sparks
      const ang = fx.angle ?? 0;
      ctx.strokeStyle = `rgba(248, 250, 252, ${(alpha * 0.85).toFixed(2)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(px, py, 12 + prog * 9, ang - 0.85, ang + 0.85);
      ctx.stroke();
      ctx.strokeStyle = `rgba(56, 189, 248, ${(alpha * 0.72).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      for (let k = -2; k <= 2; k++) {
        const a = ang + k * 0.34;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(a) * (10 + prog * 4), py + Math.sin(a) * (10 + prog * 4));
        ctx.lineTo(px + Math.cos(a) * (18 + prog * 12), py + Math.sin(a) * (18 + prog * 12));
        ctx.stroke();
      }
    } else if (fx.kind === 'HEADER_IMPACT') {
      // Golden aerial contact shockwave
      ctx.strokeStyle = `rgba(253, 224, 71, ${(alpha * 0.88).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py - 8, 6 + prog * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(px, py - 8, 3 + prog * 11, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'GK_PARRY') {
      // Bright cyan fingertip parry shockwave arc
      const ang = fx.angle ?? 0;
      ctx.strokeStyle = `rgba(56, 189, 248, ${(alpha * 0.9).toFixed(2)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, 10 + prog * 18, ang - 0.95, ang + 0.95);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.65).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, 6 + prog * 12, ang - 0.75, ang + 0.75);
      ctx.stroke();
    } else if (fx.kind === 'GK_CLAIM') {
      // Clean aerial claim ring + "KEEPER!" callout
      ctx.strokeStyle = `rgba(250, 204, 21, ${(alpha * 0.75).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 13 + prog * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KEEPER!', px, py - 18 - prog * 6);
    } else if (fx.kind === 'DRIBBLE_FEINT') {
      // Quick 1v1 shoulder-drop twin swirl wake
      const ang = fx.angle ?? 0;
      ctx.strokeStyle = fx.color ? `${fx.color}${Math.round(alpha * 190).toString(16).padStart(2, '0')}` : `rgba(16, 185, 129, ${(alpha * 0.75).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 12 + prog * 8, ang + 1.4, ang + 3.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, 15 + prog * 10, ang - 3.2, ang - 1.5);
      ctx.stroke();
    } else if (fx.kind === 'PRESS_WAVE') {
      // Gegenpress directional closing wave toward the ball
      const ang = fx.angle ?? 0;
      ctx.strokeStyle = `rgba(244, 63, 94, ${(alpha * 0.68).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 13 + prog * 16, ang - 0.65, ang + 0.65);
      ctx.stroke();
      ctx.strokeStyle = `rgba(251, 146, 60, ${(alpha * 0.45).toFixed(2)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(px, py, 18 + prog * 20, ang - 0.5, ang + 0.5);
      ctx.stroke();
    } else if (fx.kind === 'VISION_PULSE') {
      // Playmaker vision sonar ring + directional sight wedge
      const ang = fx.angle ?? 0;
      ctx.strokeStyle = `rgba(16, 185, 129, ${(alpha * 0.72).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 12 + prog * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(56, 189, 248, ${(alpha * 0.22).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 18 + prog * 26, ang - 0.34, ang + 0.34);
      ctx.closePath();
      ctx.fill();
    } else if (fx.kind === 'OFFSIDE_TRAP') {
      // Synchronized defensive line step-up vertical flash
      ctx.strokeStyle = `rgba(56, 189, 248, ${(alpha * 0.65).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(px, padY + 6);
      ctx.lineTo(px, padY + fieldH - 6);
      ctx.stroke();
    } else if (fx.kind === 'TURF_DIVOT') {
      // Small grass tufts & turf flecks kicking up on tackles, heavy shots & set-piece strikes
      const baseAng = fx.angle ?? 0;
      for (let k = 0; k < 5; k++) {
        const spread = (k - 2) * 0.34;
        const a = baseAng + Math.PI + spread;
        const distPx = 3 + prog * (11 + (k % 3) * 4);
        const lift = Math.sin(prog * Math.PI) * (4 + (k % 2) * 3);
        const tx = px + Math.cos(a) * distPx;
        const ty = py + Math.sin(a) * distPx - lift;
        ctx.fillStyle = k % 2 === 0
          ? `rgba(74, 222, 128, ${(alpha * 0.72).toFixed(2)})`
          : `rgba(120, 88, 52, ${(alpha * 0.68).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 2.2 * alpha + 0.6, 1.1 * alpha + 0.4, a, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (fx.kind === 'RAIN_SPLASH') {
      // Crisp icy water spray droplets on tropical rain pitches
      const baseAng = fx.angle ?? 0;
      ctx.strokeStyle = `rgba(186, 230, 253, ${(alpha * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(px, py, 3 + prog * 10, 2 + prog * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(224, 242, 254, ${(alpha * 0.8).toFixed(2)})`;
      for (let k = 0; k < 6; k++) {
        const a = baseAng + ((k / 6) * Math.PI * 2);
        const rad = 2.5 + prog * 13;
        const lift = Math.sin(prog * Math.PI) * 5;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * rad, py + Math.sin(a) * rad * 0.75 - lift, 1.2 * alpha + 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (fx.kind === 'CAMERA_FLASH') {
      // Sparkling 4-point stadium photographer camera flashes in the stands!
      const sparkle = Math.sin(prog * Math.PI);
      const r = 3.5 + sparkle * 7.5;
      const flashAlpha = clamp(sparkle * 1.1, 0, 1);
      ctx.fillStyle = `rgba(255, 255, 255, ${(flashAlpha * 0.92).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.8 + sparkle * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(240, 249, 255, ${(flashAlpha * 0.85).toFixed(2)})`;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(px - r, py);
      ctx.lineTo(px + r, py);
      ctx.moveTo(px, py - r);
      ctx.lineTo(px, py + r);
      ctx.stroke();
    } else if (fx.kind === 'MEDICAL_ALERT') {
      // Crisp expanding medical impact ring when a player picks up a knock or severe injury
      const ringColor = fx.color ?? '#EF4444';
      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = clamp(alpha * 0.85, 0, 1);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(px, py, 11 + prog * 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = clamp(alpha * 0.55, 0, 1);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 7 + prog * 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Skip live set-piece guides during replay playback
  if (view.isReplay) return;

  // 3. Direct Free-Kick 9.15m Vanishing Spray Line & Curved Target Arc
  if (engine.activeFreeKick && !engine.activeFreeKick.kicked) {
    const fk = engine.activeFreeKick;
    const goalX = fk.attackingSide === 'home' ? PITCH_W : 0;
    const goalY = PITCH_H / 2;
    const angleToGoal = Math.atan2(goalY - fk.spotY, goalX - fk.spotX);
    const sx = toX(fk.spotX);
    const sy = toY(fk.spotY);

    ctx.save();
    // Referee white vanishing spray arc 9.15m in front of ball
    const rMeters = 9.15;
    const sprayRx = rMeters * pxPerMeterX;
    const sprayRy = rMeters * pxPerMeterY;
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 3]);
    ctx.beginPath();
    ctx.ellipse(sx, sy, sprayRx, sprayRy, 0, angleToGoal - 0.36, angleToGoal + 0.36);
    ctx.stroke();

    // Subtle animated dotted curve hint toward far post
    const targetCornerY = fk.spotY < PITCH_H / 2 ? PITCH_H / 2 + 2.5 : PITCH_H / 2 - 2.5;
    const gx = toX(goalX);
    const gy = toY(targetCornerY);
    const ctrlX = (sx + gx) / 2;
    const ctrlY = (sy + gy) / 2 + (fk.spotY < PITCH_H / 2 ? -24 : 24);
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.3 + 0.15 * Math.sin(tClock * 6)).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ctrlX, ctrlY, gx, gy);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Corner Kick Delivery Arc & Target Zone Marker
  if (engine.activeCornerKick && !engine.activeCornerKick.kicked) {
    const ck = engine.activeCornerKick;
    const sx = toX(ck.spotX);
    const sy = toY(ck.spotY);
    const dx = toX(ck.deliveryX);
    const dy = toY(ck.deliveryY);
    const bendX = (sx + dx) / 2 + (ck.attackingSide === 'home' ? 14 : -14);
    const bendY = (sy + dy) / 2 + (ck.cornerSide === 'top' ? -10 : 10);

    ctx.save();
    // Target landing zone ring inside the box
    const ringAlpha = 0.28 + 0.14 * Math.sin(tClock * 5.5);
    ctx.strokeStyle = `rgba(16, 185, 129, ${ringAlpha.toFixed(2)})`;
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(dx, dy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dotted delivery trajectory curve from corner arc
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.42 + 0.18 * Math.sin(tClock * 6)).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(bendX, bendY, dx, dy);
    ctx.stroke();
    ctx.restore();
  }

  // 5. FIFA 1-Player Kickoff Center-Circle Highlight & Tap Guide
  if (engine.activeKickoff && engine.activeKickoff.phase === 'READY') {
    const ko = engine.activeKickoff;
    const cx = toX(PITCH_W / 2);
    const cy = toY(PITCH_H / 2);
    const pivot = ko.pivotId ? engine.simPlayers.find((p) => p.id === ko.pivotId) : null;

    ctx.save();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.34)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 9.15 * pxPerMeterX, 9.15 * pxPerMeterY, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (pivot) {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(toX(pivot.x), toY(pivot.y));
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawGoalNets(
  ctx: CanvasRenderingContext2D,
  view: RenderView,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  toY: (my: number) => number,
): void {
  const goalH = (7.32 / PITCH_H) * fieldH;
  const goalTop = padY + (fieldH - goalH) / 2;
  const goalBot = goalTop + goalH;
  const netDepth = 15;

  const drawSingleNet = (side: 'left' | 'right') => {
    const isLeft = side === 'left';
    const postX = isLeft ? padX : padX + fieldW;
    const dir = isLeft ? -1 : 1;
    const ripple = view.netRipple && view.netRipple.side === side ? view.netRipple : null;
    const impactPxY = ripple ? toY(ripple.impactY) : goalTop + goalH / 2;

    const backXAt = (py: number) => {
      let bulge = 0;
      if (ripple && ripple.intensity > 0.01) {
        const distNorm = Math.abs(py - impactPxY) / (goalH * 0.65);
        const bell = Math.exp(-distNorm * distNorm * 2.2);
        const osc = 0.65 + 0.35 * Math.sin(ripple.phase - distNorm * 3.5);
        bulge = ripple.intensity * 10.5 * bell * osc;
      }
      return postX + dir * (netDepth + bulge);
    };

    ctx.save();
    // Subtle ground net shadow for 3D broadcast depth
    ctx.fillStyle = 'rgba(2, 6, 23, 0.24)';
    ctx.fillRect(isLeft ? postX - netDepth - 2 : postX + 1, goalTop + 2, netDepth + 1, goalH);

    // Modern Broadcast 2D Transparent Goal Net Body with live goal ripple
    ctx.fillStyle = ripple && ripple.intensity > 0.1 ? 'rgba(226, 252, 240, 0.20)' : 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(postX, goalTop);
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const py = goalTop + (goalH * i) / steps;
      ctx.lineTo(backXAt(py), py);
    }
    ctx.lineTo(postX, goalBot);
    ctx.closePath();
    ctx.fill();

    // Fine cross-hatch broadcast net mesh
    ctx.strokeStyle = ripple && ripple.intensity > 0.15 ? 'rgba(248, 250, 252, 0.34)' : 'rgba(241, 245, 249, 0.22)';
    ctx.lineWidth = 0.75;
    for (let i = 1; i < 8; i++) {
      const py = goalTop + (goalH * i) / 8;
      ctx.beginPath();
      ctx.moveTo(postX, py);
      ctx.lineTo(backXAt(py), py);
      ctx.stroke();
    }
    for (let j = 1; j <= 3; j++) {
      const frac = j / 4;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const py = goalTop + (goalH * i) / steps;
        const vx = lerp(postX, backXAt(py), frac);
        if (i === 0) ctx.moveTo(vx, py);
        else ctx.lineTo(vx, py);
      }
      ctx.stroke();
    }

    // Outer net frame & stanchions + crisp crossbar sheen
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(postX, goalTop);
    for (let i = 0; i <= steps; i++) {
      const py = goalTop + (goalH * i) / steps;
      ctx.lineTo(backXAt(py), py);
    }
    ctx.lineTo(postX, goalBot);
    ctx.stroke();

    // Crisp front goal-line crossbar highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(postX, goalTop);
    ctx.lineTo(postX, goalBot);
    ctx.stroke();

    // Metallic post caps with dark core ring
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(postX, goalTop, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(postX, goalBot, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  drawSingleNet('left');
  drawSingleNet('right');
}

function drawCornerFlags(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  tClock: number,
): void {
  const windFreq =
    engine.weather === 'HEAVY_WIND' ? 14.5 : engine.weather === 'TROPICAL_RAIN' ? 9.5 : 4.2;
  const flutterAmp = engine.weather === 'HEAVY_WIND' ? 5.2 : 3.2;
  const corners = [
    { x: padX, y: padY, dx: -1, dy: -1 },
    { x: padX + fieldW, y: padY, dx: 1, dy: -1 },
    { x: padX, y: padY + fieldH, dx: -1, dy: 1 },
    { x: padX + fieldW, y: padY + fieldH, dx: 1, dy: 1 },
  ];

  ctx.save();
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i];
    const flutter = Math.sin(tClock * windFreq + i * 1.4) * flutterAmp;
    // Flag pole
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x + c.dx * 3, c.y - 10);
    ctx.stroke();

    // Fluttering pennant triangle
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(c.x + c.dx * 3, c.y - 10);
    ctx.lineTo(c.x + c.dx * 3 + 9, c.y - 8 + flutter);
    ctx.lineTo(c.x + c.dx * 3, c.y - 5.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawAssistantReferees(
  ctx: CanvasRenderingContext2D,
  view: RenderView,
  toX: (mx: number) => number,
  toY: (my: number) => number,
  tClock: number,
): void {
  const assistants = [
    { data: view.topAssistant, isTop: true },
    { data: view.bottomAssistant, isTop: false },
  ];

  for (const { data, isTop } of assistants) {
    const px = toX(data.x);
    const py = toY(data.y);

    ctx.save();
    // Subtle ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(px, py + 5.5, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Assistant FM 2D disc (smaller dark slate disc with yellow collar)
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(px, py, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Facing pip toward the pitch
    const faceAng = isTop ? Math.PI / 2 : -Math.PI / 2;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(px + Math.cos(faceAng) * 5.8, py + Math.sin(faceAng) * 5.8, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Small flag in hand (raised & waving brightly when flagTimer > 0)
    const raised = data.flagTimer > 0;
    const flagWave = raised ? Math.sin(tClock * 18) * 0.25 : 0;
    const poleAng = (isTop ? 0.6 : -0.6) + (raised ? (isTop ? 0.85 : -0.85) : 0) + flagWave;
    const poleLen = raised ? 15 : 8;
    const fx = px + Math.cos(poleAng) * poleLen;
    const fy = py + Math.sin(poleAng) * poleLen;

    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 3, py);
    ctx.lineTo(fx, fy);
    ctx.stroke();

    // Orange-yellow assistant flag pennant
    ctx.fillStyle = raised ? '#F97316' : '#FACC15';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + 6.5, fy - (isTop ? -3.5 : 3.5));
    ctx.lineTo(fx - 1, fy - (isTop ? -6 : 6));
    ctx.closePath();
    ctx.fill();

    if (raised && data.reason) {
      const tag = data.reason === 'OFFSIDE' ? 'OFFSIDE' : 'OUT';
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      const tw = ctx.measureText(tag).width + 10;
      const ty = isTop ? py + 15 : py - 24;
      ctx.fillStyle = 'rgba(7, 13, 26, 0.9)';
      ctx.fillRect(px - tw / 2, ty, tw, 13);
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 1;
      ctx.strokeRect(px - tw / 2, ty, tw, 13);
      ctx.fillStyle = '#FDBA74';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, px, ty + 6.8);
    }
    ctx.restore();
  }
}

function drawMainReferee(
  ctx: CanvasRenderingContext2D,
  view: RenderView,
  toX: (mx: number) => number,
  toY: (my: number) => number,
  tClock: number,
): void {
  const ref = view.referee;
  const rx = toX(ref.x);
  const ry = toY(ref.y);

  ctx.save();
  // Expanding whistle soundwave rings when referee blows the whistle
  if (ref.whistleTimer > 0) {
    const p = 1 - ref.whistleTimer / 0.9;
    const r1 = 10 + p * 26;
    const r2 = 10 + ((p + 0.45) % 1) * 26;
    ctx.strokeStyle = `rgba(250, 204, 21, ${(Math.max(0, 1 - p) * 0.72).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rx, ry, r1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 255, 255, ${(Math.max(0, 0.7 - p * 0.7)).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rx, ry, r2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Extended directional pointing arm when referee awards Throw-In, Corner, Goal Kick, or Free Kick!
  if ((ref.pointTimer ?? 0) > 0 && ref.pointAngle !== undefined) {
    const ptAlpha = clamp((ref.pointTimer ?? 0) / 0.35, 0.25, 1);
    const pa = ref.pointAngle;
    const armLen = 17.5;
    const ax = rx + Math.cos(pa) * armLen;
    const ay = ry + Math.sin(pa) * armLen;

    ctx.save();
    ctx.globalAlpha = ptAlpha;
    // Extended dark sleeve arm + bright yellow cuff + pointing tip
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rx + Math.cos(pa) * 6, ry + Math.sin(pa) * 6);
    ctx.lineTo(ax, ay);
    ctx.stroke();

    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(rx + Math.cos(pa) * 7, ry + Math.sin(pa) * 7);
    ctx.lineTo(ax, ay);
    ctx.stroke();

    // Subtle directional chevron ahead of pointing hand
    const tipX = rx + Math.cos(pa) * (armLen + 5.5);
    const tipY = ry + Math.sin(pa) * (armLen + 5.5);
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - 5 * Math.cos(pa - 0.55), tipY - 5 * Math.sin(pa - 0.55));
    ctx.lineTo(tipX - 5 * Math.cos(pa + 0.55), tipY - 5 * Math.sin(pa + 0.55));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(rx, ry + 6.5, 8.2, 4.0, 0, 0, Math.PI * 2);
  ctx.fill();

  // FM 2D Referee Disc (classic crisp black + neon yellow rim)
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(rx, ry, 8.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Subtle facing pip
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(rx + Math.cos(ref.facing) * 7.2, ry + Math.sin(ref.facing) * 7.2, 2.0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp 'R' mark
  ctx.fillStyle = '#FEF08A';
  ctx.font = '700 8px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('R', rx, ry + 0.5);

  // Floating Animated Yellow / Red Card Popup above booked player!
  if (ref.cardPopup && ref.cardPopup.timer > 0) {
    const cp = ref.cardPopup;
    const cx = toX(cp.x);
    const rise = (1 - Math.min(1, cp.timer / 2.6)) * 10;
    const bob = Math.sin(tClock * 10) * 1.4;
    const cy = toY(cp.y) - 26 - rise + bob;
    const alpha = Math.min(1, cp.timer / 0.5);
    const isRed = cp.type === 'RED';

    ctx.globalAlpha = alpha;
    // Card glow
    ctx.fillStyle = isRed ? 'rgba(239, 68, 68, 0.28)' : 'rgba(250, 204, 21, 0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();

    // Tilted card rectangle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.14);
    ctx.fillStyle = isRed ? '#EF4444' : '#FACC15';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-6, -8.5, 12, 17);
    ctx.strokeRect(-6, -8.5, 12, 17);
    ctx.restore();

    // Booked player surname micro-tag
    const surname = cp.playerName.split(' ').slice(-1)[0];
    ctx.font = '700 9px "DM Sans", sans-serif';
    const tw = ctx.measureText(surname).width + 10;
    ctx.fillStyle = 'rgba(7, 13, 26, 0.9)';
    ctx.fillRect(cx - tw / 2, cy - 22, tw, 13);
    ctx.fillStyle = isRed ? '#FCA5A5' : '#FDE047';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(surname, cx, cy - 15.2);
  }
  ctx.restore();
}

function formatCompactPitchName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const base = parts[parts.length - 1] || fullName;
  if (base.length <= 10) return base;
  return `${base.slice(0, 9)}…`;
}

function drawPlayersFM2D(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  view: RenderView,
  pitchWidth: number,
  toX: (mx: number) => number,
  toY: (my: number) => number,
  tClock: number,
  highlightedPlayerId: string | null,
): void {
  // Dynamic FIFA-calibrated player token radius scaled cleanly to pitch width
  const playerRadius = Math.max(7.5, Math.min(11.5, pitchWidth * 0.0145));

  // Draw non-carriers first, then ball carrier on top for crisp overlap clarity
  const ordered: RenderPlayer[] = [];
  let carrier: RenderPlayer | null = null;
  for (const p of view.players) {
    if (p.redCard) continue;
    if (view.ball.ownerId === p.id) carrier = p;
    else ordered.push(p);
  }
  if (carrier) ordered.push(carrier);

  // Subtle render-only visual separation nudge in tight duels so tokens & squad numbers never overlap
  const visualPos = new Map<string, { x: number; y: number }>();
  for (const p of ordered) {
    visualPos.set(p.id, { x: toX(p.x), y: toY(p.y) });
  }
  const minVisualDist = playerRadius * 2.12;
  const maxVisualNudge = playerRadius * 0.65;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < ordered.length; i++) {
      const a = ordered[i];
      const pa = visualPos.get(a.id)!;
      for (let j = i + 1; j < ordered.length; j++) {
        const b = ordered[j];
        const pb = visualPos.get(b.id)!;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const dist = Math.hypot(dx, dy);
        if (dist < minVisualDist) {
          const overlap = (minVisualDist - dist) * 0.5;
          const nx = dist > 0.01 ? dx / dist : (i % 2 === 0 ? 1 : -1);
          const ny = dist > 0.01 ? dy / dist : 0;
          const step = Math.min(overlap, maxVisualNudge * 0.5);
          pa.x -= nx * step;
          pa.y -= ny * step;
          pb.x += nx * step;
          pb.y += ny * step;
        }
      }
    }
  }
  // Clamp visual drift to maxVisualNudge around true physics coordinate
  for (const p of ordered) {
    const vp = visualPos.get(p.id)!;
    const rawX = toX(p.x);
    const rawY = toY(p.y);
    const d = Math.hypot(vp.x - rawX, vp.y - rawY);
    if (d > maxVisualNudge && d > 0.01) {
      vp.x = rawX + ((vp.x - rawX) / d) * maxVisualNudge;
      vp.y = rawY + ((vp.y - rawY) / d) * maxVisualNudge;
    }
  }

  for (const p of ordered) {
    const vp = visualPos.get(p.id)!;
    const px = vp.x;
    const py = vp.y;
    const isCarrier = view.ball.ownerId === p.id;
    const club = p.side === 'home' ? engine.homeClub : engine.awayClub;
    const fill = p.position === 'GK' ? (p.side === 'home' ? '#D97706' : '#0891B2') : club.primaryColor;
    const stroke = p.position === 'GK' ? '#FEF3C7' : club.secondaryColor;

    // 1. Slide-tackle motion speed lines (authentic FM 2D dynamic feedback)
    if (p.slideTimer > 0) {
      ctx.save();
      const sAlpha = Math.min(0.65, p.slideTimer * 1.4);
      ctx.strokeStyle = `rgba(226, 232, 240, ${sAlpha.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const sideOff of [-4, 0, 4]) {
        const perpX = -p.slideDirY * sideOff;
        const perpY = p.slideDirX * sideOff;
        ctx.beginPath();
        ctx.moveTo(px + perpX - p.slideDirX * 8, py + perpY - p.slideDirY * 8);
        ctx.lineTo(px + perpX - p.slideDirX * 22, py + perpY - p.slideDirY * 22);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Diving Goalkeeper: lateral elongated karambol glide + lifted shadow
    const isDivingGK = p.position === 'GK' && p.diveTimer > 0 && p.diveReach > 0.05;
    if (isDivingGK) {
      const reach = p.diveReach;
      const dirY = p.diveDirY || 1;
      ctx.save();

      // Lifted elongated shadow beneath airborne diving GK
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(px + 2, py + 11, 10, 14 + reach * 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle motion wake behind the dive
      ctx.fillStyle = 'rgba(254, 243, 199, 0.16)';
      ctx.beginPath();
      ctx.ellipse(px, py - dirY * reach * 7, 9, 13 + reach * 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stretched diving disc body (pill-capsule FM disc stretch along dive axis)
      ctx.translate(px, py);
      const rx = 10.5 - reach * 1.4;
      const ry = 12 + reach * 8.5;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Outstretched glove highlight tips at leading dive edge
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-3.5, dirY * (ry - 1.5), 2.8, 0, Math.PI * 2);
      ctx.arc(3.5, dirY * (ry - 1.5), 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Jersey number
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.shirtNumber), 0, 0.5);
      ctx.restore();
      continue;
    }

    // 3. Authentic Football Manager PC 2D Classic ("Subbuteo") Circular Kit Disc
    const baseR = playerRadius;
    const kickScale = 1 + p.kickPulse * 0.11;
    const celPulse = p.celebrating ? 1 + Math.sin(tClock * 12 + p.shirtNumber) * 0.06 : 1;
    const jumpArc =
      !view.isReplay && (p.liftZ ?? 0) > 0.02
        ? clamp((p.liftZ ?? 0) / 1.15, 0, 1)
        : p.jumpTimer > 0
        ? Math.sin(clamp(p.jumpTimer / 0.52, 0, 1) * Math.PI)
        : 0;
    const jumpLiftPx = jumpArc * 11.0;
    const feintShiftX = p.feintTimer > 0 ? Math.sin(tClock * 36) * 2.5 * (p.feintTimer / 0.45) : 0;
    const leanPx = !view.isReplay ? (p.bodyLean ?? 0) * 1.45 : 0;
    const strideAmp = !view.isReplay ? (p.strideAmplitude ?? 0) : 0;
    const strideSway = strideAmp > 0.2 ? Math.sin(p.stridePhase ?? 0) * strideAmp * 0.65 : 0;
    const headingAngle = p.facing;
    const perpFacingX = -Math.sin(p.facing);
    const perpFacingY = Math.cos(p.facing);

    const discR = baseR * kickScale * celPulse * (1 + jumpArc * 0.12);
    const drawPx = px + feintShiftX + Math.cos(p.facing) * leanPx + perpFacingX * strideSway;
    const drawPy = py - jumpLiftPx + Math.sin(p.facing) * leanPx + perpFacingY * strideSway;

    // Dual-layer grounded oval contact shadow (soft ambient + crisp core, scaled by jump height)
    const shadowScale = 1 - jumpArc * 0.34;
    const shadowAlpha = Math.max(0.14, 0.42 - jumpArc * 0.18);
    ctx.fillStyle = `rgba(2, 6, 23, ${(shadowAlpha * 0.55).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(px + 2.0, py + 7.1, discR * 1.12 * shadowScale, discR * 0.56 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(2, 6, 23, ${shadowAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(px + 1.4, py + 6.4, discR * 0.88 * shadowScale, discR * 0.42 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Opposition Instruction Target Reticle (subtle tactical marker ONLY on targeted rival stars)
    const activeOi = !view.isReplay ? engine.oppositionInstructions[p.id] : undefined;
    if (activeOi && (activeOi.tightMarking || activeOi.triggerPress || activeOi.tackleHarder)) {
      ctx.save();
      ctx.strokeStyle = activeOi.tackleHarder
        ? 'rgba(239, 68, 68, 0.85)'
        : activeOi.triggerPress
        ? 'rgba(245, 158, 11, 0.88)'
        : 'rgba(56, 189, 248, 0.82)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 2.5]);
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 4.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // GK Set-Stance Biomechanics Arc (unified directly from SimPlayer.gkReadyBias)
    const gkReady = !view.isReplay ? (p.gkReadyBias ?? 0) : 0;
    if (p.position === 'GK' && gkReady > 0.35) {
      ctx.save();
      ctx.strokeStyle = `rgba(254, 243, 199, ${(gkReady * 0.52).toFixed(2)})`;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 4.0, p.facing - 0.72, p.facing + 0.72);
      ctx.stroke();
      ctx.restore();
    }

    // Defender shot-block protective shield arc
    if (p.blockTimer > 0) {
      ctx.save();
      const bAlpha = clamp(p.blockTimer / 0.5, 0, 1);
      ctx.strokeStyle = `rgba(56, 189, 248, ${(bAlpha * 0.85).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 5.5, p.facing - 0.95, p.facing + 0.95);
      ctx.stroke();
      ctx.restore();
    }

    // Playmaker vision directional scan arc
    if (p.visionPulseTimer > 0) {
      ctx.save();
      const vAlpha = clamp(p.visionPulseTimer / 0.58, 0, 1);
      ctx.strokeStyle = `rgba(16, 185, 129, ${(vAlpha * 0.7).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 7 + (1 - vAlpha) * 10, p.facing - 0.7, p.facing + 0.7);
      ctx.stroke();
      ctx.restore();
    }

    // Kick recoil ripple arc in front of facing direction
    if (p.kickPulse > 0.15) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${(p.kickPulse * 0.55).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 4 + (1 - p.kickPulse) * 4, p.facing - 0.55, p.facing + 0.55);
      ctx.stroke();
      ctx.restore();
    }

    // Celebrating golden aura ring
    if (p.celebrating) {
      ctx.save();
      const glowAlpha = 0.45 + 0.35 * Math.sin(tClock * 11 + p.shirtNumber);
      ctx.strokeStyle = `rgba(250, 204, 21, ${glowAlpha.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ball carrier possession halo (distinct warm gold protected ring when GK cradles ball in hands!)
    const isGkHandsCarrier = isCarrier && p.position === 'GK' && Boolean(view.ball.gkInHands);
    if (isCarrier) {
      ctx.save();
      ctx.strokeStyle = isGkHandsCarrier ? '#FDE68A' : '#10B981';
      ctx.lineWidth = isGkHandsCarrier ? 2.6 : 2.4;
      if (isGkHandsCarrier) {
        ctx.setLineDash([4, 3]);
      }
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 4.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Set-piece & GK hands poses (Cradling ball, Two-Hand Overhead Throw-In, Corner Signal Arm, GK Runup)
    if (isGkHandsCarrier || p.setPiecePose === 'CARRY_BALL' || p.setPiecePose === 'GK_PLACE_BALL') {
      ctx.save();
      ctx.translate(drawPx, drawPy);
      ctx.rotate(headingAngle);
      ctx.fillStyle = p.position === 'GK' ? '#F8FAFC' : '#FDE68A';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(discR * 0.86, -3.9, 2.8, 2.0, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(discR * 0.86, 3.9, 2.8, 2.0, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (p.setPiecePose === 'OVERHEAD_THROW') {
      // Two arms raised gripping the ball overhead at the touchline!
      ctx.save();
      ctx.translate(drawPx, drawPy);
      ctx.rotate(headingAngle);
      ctx.strokeStyle = fill;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -discR * 0.72);
      ctx.lineTo(discR * 0.45, -4.5);
      ctx.moveTo(0, discR * 0.72);
      ctx.lineTo(discR * 0.45, 4.5);
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(discR * 0.48, -4.4, 2.1, 0, Math.PI * 2);
      ctx.arc(discR * 0.48, 4.4, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (p.setPiecePose === 'CORNER_SIGNAL') {
      // One raised arm signaling the corner routine with a subtle sky cue arc
      ctx.save();
      ctx.translate(drawPx, drawPy);
      ctx.rotate(headingAngle);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -discR * 0.65);
      ctx.lineTo(discR * 0.65, -discR * 1.15);
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(discR * 0.68, -discR * 1.18, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.55 + 0.3 * Math.sin(tClock * 10)).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(discR * 0.68, -discR * 1.18, 5.2, -2.2, 0.2);
      ctx.stroke();
      ctx.restore();
    } else if (p.setPiecePose === 'GK_RUNUP') {
      // Subtle braced run-up stance arc behind goal-kick spot
      ctx.save();
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 4.4, headingAngle - 0.7, headingAngle + 0.7);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle fatigue arc ONLY when player is visibly tiring (< 65% stamina) — zero clutter on fresh players!
    if (!view.isReplay && p.position !== 'GK' && p.stamina < 65) {
      const stamAngle = (p.stamina / 100) * Math.PI * 2;
      ctx.strokeStyle = p.stamina < 50 ? 'rgba(239, 68, 68, 0.9)' : 'rgba(245, 158, 11, 0.82)';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 2.3, -Math.PI / 2, -Math.PI / 2 + stamAngle);
      ctx.stroke();
    }

    // Modern Broadcast 2D Glossy Circular Kit Disc + Directional Shoulders & Cached Specular Dome
    ctx.save();
    ctx.translate(drawPx, drawPy);

    // Directional broadcast contact shadow under each player disc
    ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
    ctx.beginPath();
    ctx.ellipse(2.0, 2.8, discR * 1.06, discR * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(headingAngle);

    // Broadcast player shoulder pads + crisp leading orientation chevron
    ctx.fillStyle = fill;
    ctx.strokeStyle = 'rgba(7, 13, 26, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -discR * 0.82, discR * 0.48, discR * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, discR * 0.82, discR * 0.48, discR * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = stroke;
    ctx.beginPath();
    ctx.moveTo(discR + 3.4, 0);
    ctx.lineTo(discR - 0.6, -3.2);
    ctx.lineTo(discR - 0.6, 3.2);
    ctx.closePath();
    ctx.fill();

    // Main circular kit disc fill
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, discR, 0, Math.PI * 2);
    ctx.fill();

    // Cached offscreen 3D dome gloss sprite (zero per-frame radial gradient allocation!)
    const domeSprite = getDomeHighlightSprite(discR);
    if (domeSprite) {
      ctx.drawImage(domeSprite, -domeSprite.width / 2, -domeSprite.height / 2);
    }

    // Outer crisp dark border + inner club secondary collar ring + top specular arc (razor sharp on green turf!)
    ctx.strokeStyle = 'rgba(7, 13, 26, 0.9)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, discR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = stroke;
    ctx.lineWidth = p.position === 'GK' ? 2.0 : 1.75;
    ctx.beginPath();
    ctx.arc(0, 0, discR - 0.95, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle jersey collar V-notch behind facing arrow for dimensional kit look
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, discR - 2.3, -Math.PI * 0.68, Math.PI * 0.68);
    ctx.stroke();
    ctx.restore();

    // Subtle yellow card badge corner dot if booked (upper-right)
    if (p.yellowCard) {
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 0.9;
      ctx.fillRect(drawPx + discR * 0.55, drawPy - discR * 0.95, 4.5, 6.2);
      ctx.strokeRect(drawPx + discR * 0.55, drawPy - discR * 0.95, 4.5, 6.2);
    }

    // Interactive Tactical Hover/Selected Target Ring for clickable injured players
    const isInjured = p.injurySeverity !== 'NONE';
    const isSevereInjury = p.injurySeverity === 'SEVERE';
    if (!view.isReplay && highlightedPlayerId === p.id) {
      ctx.save();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.0;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(drawPx, drawPy, discR + 6.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // On-Pitch Medical Status Indicators: Severe Attention Halo + Upper-Left Orange/Red '+' Medical Shield + Health Bar
    if (isInjured) {
      const medColor = isSevereInjury ? '#EF4444' : '#F97316';
      const crossColor = '#FFFFFF';

      // Subtle rhythmic attention halo for severely injured players
      if (isSevereInjury) {
        const pulse = 0.45 + 0.35 * Math.sin(tClock * 7.2);
        ctx.save();
        ctx.strokeStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(drawPx, drawPy, discR + 4.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Upper-left crisp Medical Cross Shield (mirrors upper-right Yellow Card with zero overlap)
      const badgeSize = 9.4;
      const bx = drawPx - discR * 0.94 - badgeSize * 0.3;
      const by = drawPy - discR * 0.98;
      ctx.save();
      ctx.fillStyle = medColor;
      ctx.strokeStyle = '#070D1A';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(bx, by, badgeSize, badgeSize, 2.4);
      ctx.fill();
      ctx.stroke();

      // High-contrast white '+' medical cross inside orange/red shield
      const cx = bx + badgeSize / 2;
      const cy = by + badgeSize / 2;
      ctx.fillStyle = crossColor;
      ctx.fillRect(cx - 2.9, cy - 0.95, 5.8, 1.9);
      ctx.fillRect(cx - 0.95, cy - 2.9, 1.9, 5.8);
      ctx.restore();

      // Compact color-coded physical health bar directly beneath disc rim
      const barW = 24;
      const barH = 3.6;
      const barX = drawPx - barW / 2;
      const barY = drawPy + discR + 2.4;
      const healthFrac = clamp(p.injuryHealth / 100, 0.08, 1);
      ctx.save();
      ctx.fillStyle = 'rgba(7, 13, 26, 0.92)';
      ctx.strokeStyle = isSevereInjury ? 'rgba(239, 68, 68, 0.65)' : 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = 0.85;
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = medColor;
      ctx.fillRect(barX + 0.6, barY + 0.6, (barW - 1.2) * healthFrac, barH - 1.2);
      ctx.strokeRect(barX, barY, barW, barH);
      ctx.restore();
    }

    // Crisp Luminance-Aware Centered Jersey Number (always legible on white, yellow, or dark kits!)
    const isLightKit = getColorLuminance(fill) > 165;
    const numFontPx = Math.round(Math.max(8.5, Math.min(11, discR * 0.92)));
    ctx.font = `800 ${numFontPx}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = isLightKit ? 'rgba(255, 255, 255, 0.62)' : 'rgba(7, 13, 26, 0.86)';
    ctx.strokeText(String(p.shirtNumber), drawPx, drawPy + 0.5);
    ctx.fillStyle = isLightKit ? '#0F172A' : '#FFFFFF';
    ctx.fillText(String(p.shirtNumber), drawPx, drawPy + 0.5);

    // Compact Non-Overlapping Surname Tag (max 10 chars) for active, targeted, celebrating, set-piece taker, injured, or nearby players
    const nearBall = Math.hypot(p.x - view.ball.x, p.y - view.ball.y) < 13.5;
    if (
      isCarrier ||
      view.ball.passTargetId === p.id ||
      p.celebrating ||
      p.setPiecePose !== 'NONE' ||
      isInjured ||
      nearBall
    ) {
      const surname = formatCompactPitchName(p.name);
      const tagTopY = isInjured ? drawPy + discR + 7.2 : drawPy + discR + 3.2;
      ctx.save();
      ctx.font = isCarrier
        ? '700 9.4px "Plus Jakarta Sans", sans-serif'
        : '600 8.6px "Plus Jakarta Sans", sans-serif';
      const padH = isCarrier ? 10 : 7;
      const tagH = isCarrier ? 13.5 : 11.5;
      const tw = ctx.measureText(surname).width + padH;
      const tx = drawPx - tw / 2;
      if (isCarrier) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
        ctx.shadowBlur = 4.5;
        ctx.shadowOffsetY = 1.5;
      }
      ctx.fillStyle = isCarrier ? 'rgba(7, 13, 26, 0.94)' : 'rgba(7, 13, 26, 0.82)';
      ctx.beginPath();
      ctx.roundRect(tx, tagTopY, tw, tagH, 3.5);
      ctx.fill();
      if (isCarrier) {
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = p.side === 'home' ? '#38BDF8' : '#FBBF24';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.fillStyle = isSevereInjury
        ? '#FCA5A5'
        : isInjured
        ? '#FCD34D'
        : p.celebrating
        ? '#FDE047'
        : isCarrier
        ? '#FFFFFF'
        : '#E2E8F0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(surname, drawPx, tagTopY + tagH / 2 + 0.3);
      ctx.restore();
    }
  }

  // Smooth 60fps 2D Substitution Touchline Swap Visuals (outgoing dot jogging off + incoming dot cue)
  if (!view.isReplay && engine.activeSubSwaps && engine.activeSubSwaps.length > 0) {
    for (const swap of engine.activeSubSwaps) {
      const club = swap.side === 'home' ? engine.homeClub : engine.awayClub;
      const fill =
        swap.outPosition === 'GK'
          ? swap.side === 'home'
            ? '#D97706'
            : '#0891B2'
          : club.primaryColor;
      const stroke = swap.outPosition === 'GK' ? '#FEF3C7' : club.secondaryColor;

      // 1. Subtle dashed tactical entry path & emerald halo for the incoming substitute dot
      const incomingPlayer = view.players.find((pl) => pl.id === swap.inPlayerId);
      if (incomingPlayer) {
        const inPx = toX(incomingPlayer.x);
        const inPy = toY(incomingPlayer.y);
        const targetPx = toX(swap.targetX);
        const targetPy = toY(swap.targetY);
        const fadeIn = Math.min(1, Math.max(0.25, 1 - swap.progress * 0.7));

        ctx.save();
        ctx.strokeStyle = `rgba(16, 185, 129, ${(0.38 * fadeIn).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(inPx, inPy);
        ctx.lineTo(targetPx, targetPy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Emerald arrival halo + subtle upward IN indicator
        ctx.strokeStyle = `rgba(52, 211, 153, ${(0.82 * fadeIn).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(inPx, inPy, 11.8 + Math.sin(tClock * 10) * 1.1, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#34D399';
        ctx.font = '800 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('▲', inPx, inPy - 15.5);
        ctx.restore();
      }

      // 2. Outgoing player dot jogging smoothly toward the central touchline dugout
      const outAlpha = swap.progress > 0.78 ? Math.max(0, 1 - (swap.progress - 0.78) / 0.22) : 0.92;
      if (outAlpha > 0.03) {
        const outPx = toX(swap.outX);
        const outPy = toY(swap.outY);
        const bob = Math.sin(swap.outStridePhase) * 0.7;

        ctx.save();
        ctx.globalAlpha = outAlpha;

        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.ellipse(outPx + 1.4, outPy + 7.2, 7.6, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Red OUT ring
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(outPx, outPy + bob, 11.2, 0, Math.PI * 2);
        ctx.stroke();

        // Kit disc
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(outPx, outPy + bob, 8.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Jersey number
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(swap.outShirtNumber), outPx, outPy + bob + 0.4);

        // Downward OUT marker
        ctx.fillStyle = '#FB7185';
        ctx.font = '800 9px "JetBrains Mono", monospace';
        ctx.fillText('▼', outPx, outPy + bob - 14.5);

        // Compact surname tag
        const outSurname = swap.outName.split(' ').slice(-1)[0];
        ctx.font = '600 8.5px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(outSurname).width + 8;
        ctx.fillStyle = 'rgba(7, 13, 26, 0.84)';
        ctx.fillRect(outPx - tw / 2, outPy + 11.5, tw, 12);
        ctx.fillStyle = '#FDA4AF';
        ctx.fillText(outSurname, outPx, outPy + 17.6);
        ctx.restore();
      }
    }
  }
}

function drawSoccerBall3D(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  view: RenderView,
  pitchWidth: number,
  toX: (mx: number) => number,
  toY: (my: number) => number,
): void {
  const b = view.ball;

  // 1. Velocity- & Flavor-Styled Dual-Pass Tapered Comet Trail Ribbon when ball is travelling unowned
  if (b.trail.length > 2 && !b.ownerId) {
    const flavor = b.shotFlavor;
    const isShot = b.shotInFlight;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < b.trail.length; i++) {
      const p0 = b.trail[i - 1];
      const p1 = b.trail[i];
      const frac = i / b.trail.length;
      const eased = frac * frac;
      const lift0 = Math.min(28, p0.z * 3.8);
      const lift1 = Math.min(28, p1.z * 3.8);
      const x0 = toX(p0.x);
      const y0 = toY(p0.y) - lift0;
      const x1 = toX(p1.x);
      const y1 = toY(p1.y) - lift1;

      let outerRgb = '255, 255, 255';
      let outerAlpha = eased * 0.34;
      let outerW = frac * 4.2;
      if (isShot && flavor === 'FINESSE_CURVE') {
        outerRgb = '52, 211, 153';
        outerAlpha = eased * 0.58;
        outerW = frac * 6.0;
      } else if (isShot && flavor === 'POWER_LONG') {
        outerRgb = '251, 146, 60';
        outerAlpha = eased * 0.68;
        outerW = frac * 7.4;
      } else if (isShot && flavor === 'CHIP_LOB') {
        outerRgb = '125, 211, 252';
        outerAlpha = eased * 0.52;
        outerW = frac * 5.4;
      } else if (isShot && flavor === 'HEADER') {
        outerRgb = '253, 224, 71';
        outerAlpha = eased * 0.58;
        outerW = frac * 6.0;
      } else if (isShot) {
        outerRgb = '250, 204, 21';
        outerAlpha = eased * 0.54;
        outerW = frac * 6.2;
      } else if (p1.z > 1.2) {
        outerRgb = '186, 230, 253';
        outerAlpha = eased * 0.42;
        outerW = frac * 4.8;
      }

      // Outer tinted glow pass
      ctx.strokeStyle = `rgba(${outerRgb}, ${outerAlpha.toFixed(2)})`;
      ctx.lineWidth = Math.max(1.0, outerW);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Crisp bright inner core ribbon on leading half for razor-clean speed read
      if (frac > 0.38) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${(eased * (isShot ? 0.64 : 0.34)).toFixed(2)})`;
        ctx.lineWidth = Math.max(0.8, outerW * 0.38);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  const bx = toX(b.x);
  const by = toY(b.y);
  // FIFA-proportional ball radius dynamically calibrated to pitch width
  const baseBallR = Math.max(3.8, Math.min(5.5, pitchWidth * 0.0065));
  const isCradledInHands = Boolean(b.gkInHands && b.ownerId);
  const lift = isCradledInHands ? 2.6 : Math.min(30, b.z * 3.9);
  const ballR = isCradledInHands ? baseBallR * 0.92 : baseBallR + Math.min(2.4, b.z * 0.32);

  // 2. Dual-Layer Height-Reactive Contact Ground Shadow
  const heightFade = isCradledInHands ? 0.56 : clamp(1 - b.z * 0.085, 0.25, 0.95);
  const shadowRx = isCradledInHands ? baseBallR * 0.84 : Math.max(2.2, baseBallR * 1.12 - b.z * 0.2);
  const shadowRy = isCradledInHands ? baseBallR * 0.48 : Math.max(1.3, baseBallR * 0.66 - b.z * 0.12);
  const shadowOffsetX = isCradledInHands ? 1.2 : 1.7 + b.z * 0.88;
  const shadowOffsetY = isCradledInHands ? 3.2 : 2.4 + b.z * 0.45;

  ctx.fillStyle = `rgba(2, 6, 23, ${(0.34 * heightFade).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(bx + shadowOffsetX, by + shadowOffsetY, shadowRx * 1.32, shadowRy * 1.32, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(0, 0, 0, ${(0.62 * heightFade).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(bx + shadowOffsetX, by + shadowOffsetY, shadowRx * 0.88, shadowRy * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Classic Football Sphere with Spinning Seams
  const drawY = by - lift;
  ctx.save();
  ctx.translate(bx, drawY);

  // Crisp white base sphere
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, ballR, 0, Math.PI * 2);
  ctx.fill();

  // Clip rotating classic football pentagon pattern inside sphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, ballR - 0.4, 0, Math.PI * 2);
  ctx.clip();

  ctx.rotate(b.spinAngle);
  ctx.fillStyle = '#0F172A';
  // Central dark pentagon dot + 3 orbiting panel patches
  ctx.beginPath();
  ctx.arc(0, 0, ballR * 0.34, 0, Math.PI * 2);
  ctx.fill();

  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * ballR * 0.86, Math.sin(a) * ballR * 0.86, ballR * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle top specular highlight & crisp outline
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.arc(-ballR * 0.28, -ballR * 0.28, ballR * 0.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(0, 0, ballR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawCelebrationConfetti(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  toX: (mx: number) => number,
  toY: (my: number) => number,
  tClock: number,
): void {
  const cel = engine.activeCelebration;
  if (!cel) return;

  const progress = 1 - cel.timer / cel.maxTimer; // 0 -> 1
  const cx = toX(cel.targetCornerX);
  const cy = toY(cel.targetCornerY);
  const palette = [cel.clubPrimaryColor, cel.clubSecondaryColor, '#FACC15', '#FFFFFF', '#10B981'];

  ctx.save();
  // Soft stadium corner flare glow behind the celebrating corner
  const flareGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 88);
  flareGrad.addColorStop(0, `${cel.clubPrimaryColor}44`);
  flareGrad.addColorStop(0.6, 'rgba(250, 204, 21, 0.12)');
  flareGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = flareGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.fill();

  // 42 club-colored confetti pieces bursting & drifting gently
  for (let i = 0; i < 42; i++) {
    const ang = hash01(i * 3.17) * Math.PI * 2;
    const speed = 24 + hash01(i * 7.41) * 78;
    const lifeShift = (progress * 1.15 + hash01(i * 5.13) * 0.25) % 1;
    const driftX = Math.cos(ang) * speed * lifeShift + Math.sin(tClock * 5 + i) * 5;
    const driftY = Math.sin(ang) * speed * lifeShift + lifeShift * lifeShift * 22;
    const alpha = Math.max(0, 1 - lifeShift * 0.95);

    ctx.save();
    ctx.translate(cx + driftX, cy + driftY);
    ctx.rotate(tClock * 6 + i);
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = alpha * 0.88;
    ctx.fillRect(-2.6, -1.4, 5.2, 2.8);
    ctx.restore();
  }
  ctx.restore();
}

function drawWeatherAndLighting(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  W: number,
  H: number,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  tClock: number,
): void {
  if (engine.weather === 'NIGHT_FLOODLIGHTS') {
    ctx.save();
    // 4 subtle stadium corner floodlight beams
    const towers = [
      { x: 0, y: 0 },
      { x: W, y: 0 },
      { x: 0, y: H },
      { x: W, y: H },
    ];
    for (const tw of towers) {
      const g = ctx.createRadialGradient(tw.x, tw.y, 12, tw.x, tw.y, 260);
      g.addColorStop(0, 'rgba(224, 242, 254, 0.14)');
      g.addColorStop(0.45, 'rgba(186, 230, 253, 0.04)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  } else if (engine.weather === 'TROPICAL_RAIN') {
    ctx.save();
    // Crisp diagonal tropical rain streaks (lightweight deterministic pattern)
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    const dropCount = 95;
    for (let i = 0; i < dropCount; i++) {
      const seedX = hash01(i * 11.3) * W;
      const seedY = hash01(i * 23.7) * H;
      const fallSpeed = 420 + hash01(i * 5.9) * 180;
      const dx = -12;
      const dy = 22;
      const rx = (seedX + tClock * -190 + W * 20) % W;
      const ry = (seedY + tClock * fallSpeed) % H;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + dx, ry + dy);
    }
    ctx.stroke();

    // Subtle rain splash flecks on pitch
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.18)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 12; i++) {
      const phase = (tClock * 2.4 + hash01(i * 9.1)) % 1;
      const sx = padX + hash01(i * 31.7 + Math.floor(tClock * 2.4)) * fieldW;
      const sy = padY + hash01(i * 47.3 + Math.floor(tClock * 2.4)) * fieldH;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5 + phase * 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (engine.weather === 'HUMID_DUSK') {
    ctx.save();
    // Warm tropical dusk amber-gold wash across the pitch
    const duskGrad = ctx.createLinearGradient(0, 0, W, H);
    duskGrad.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
    duskGrad.addColorStop(0.55, 'rgba(234, 88, 12, 0.06)');
    duskGrad.addColorStop(1, 'rgba(30, 41, 59, 0.14)');
    ctx.fillStyle = duskGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  } else if (engine.weather === 'HEAVY_WIND') {
    ctx.save();
    // Sweeping translucent crosswind gust lines across the stadium
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const baseY = padY + hash01(i * 17.3) * fieldH;
      const speed = 340 + hash01(i * 7.1) * 190;
      const len = 34 + hash01(i * 13.9) * 44;
      const gx = ((hash01(i * 31.1) * W + tClock * speed) % (W + 120)) - 60;
      const gy = baseY + Math.sin(tClock * 3.2 + i) * 7;
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + len, gy + 5);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawLiveOffsideOverlay(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  toX: (mx: number) => number,
  toY: (my: number) => number,
  lang: Language,
): void {
  const oc = engine.activeOffsideCall;
  if (!oc) return;

  const defPx = clamp(toX(oc.defenderLineX), padX + 2, padX + fieldW - 2);
  const attPx = clamp(toX(oc.attackerX), padX + 2, padX + fieldW - 2);
  const attPy = clamp(toY(oc.attackerY), padY + 4, padY + fieldH - 4);

  ctx.save();
  // Translucent red offside margin ribbon between defender line & attacker
  ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
  ctx.fillRect(Math.min(defPx, attPx), padY, Math.max(2.5, Math.abs(attPx - defPx)), fieldH);

  // Solid Sky Blue 2nd-last defender line
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(defPx, padY);
  ctx.lineTo(defPx, padY + fieldH);
  ctx.stroke();

  // Dashed Red offside attacker line
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.moveTo(attPx, padY);
  ctx.lineTo(attPx, padY + fieldH);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp highlight reticle around offside player position at release
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(attPx, attPy, 17, 0, Math.PI * 2);
  ctx.stroke();

  // Clean Broadcast Offside Badge (no +cm clutter)
  const label = `OFFSIDE · ${oc.attackerName.split(' ').slice(-1)[0].toUpperCase()}`;
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width + 18;
  const tagX = clamp((defPx + attPx) / 2 - tw / 2, padX + 12, padX + fieldW - tw - 12);
  const tagY = padY + fieldH - 34;
  ctx.fillStyle = 'rgba(7, 13, 26, 0.92)';
  ctx.fillRect(tagX, tagY, tw, 22);
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(tagX, tagY, tw, 22);
  ctx.fillStyle = '#FCA5A5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, tagX + tw / 2, tagY + 11.5);
  ctx.restore();
}

function drawVarPitchOverlay(
  ctx: CanvasRenderingContext2D,
  engine: Match2DEngine,
  padX: number,
  padY: number,
  fieldW: number,
  fieldH: number,
  toX: (mx: number) => number,
  toY: (my: number) => number,
): void {
  if (!engine.activeVarReview) return;
  const vr = engine.activeVarReview;
  const penW = (16.5 / PITCH_W) * fieldW;
  const penH = (40.3 / PITCH_H) * fieldH;

  ctx.save();
  if (vr.incidentType === 'GOAL_OFFSIDE' && vr.offsideData) {
    const od = vr.offsideData;
    const defPx = clamp(toX(od.defenderX), padX + 2, padX + fieldW - 2);
    const attPx = clamp(toX(od.attackerX), padX + 2, padX + fieldW - 2);
    const defPy = clamp(toY(od.defenderY), padY + 4, padY + fieldH - 4);
    const attPy = clamp(toY(od.attackerY), padY + 4, padY + fieldH - 4);
    const attLineColor = od.isOffside ? '#EF4444' : '#10B981';

    ctx.fillStyle = od.isOffside ? 'rgba(239, 68, 68, 0.22)' : 'rgba(16, 185, 129, 0.22)';
    ctx.fillRect(Math.min(defPx, attPx), padY, Math.max(2, Math.abs(attPx - defPx)), fieldH);

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(defPx, padY);
    ctx.lineTo(defPx, padY + fieldH);
    ctx.stroke();

    ctx.strokeStyle = attLineColor;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(attPx, padY);
    ctx.lineTo(attPx, padY + fieldH);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(defPx, defPy, 18, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = attLineColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(attPx, attPy, 19, 0, Math.PI * 2);
    ctx.stroke();

    const cmTag = od.isOffside ? 'OFFSIDE' : 'ONSIDE';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    const tw = ctx.measureText(cmTag).width + 18;
    const tagX = Math.max(padX + 12, Math.min(padX + fieldW - tw - 12, (defPx + attPx) / 2 - tw / 2));
    const tagY = padY + fieldH - 36;
    ctx.fillStyle = 'rgba(7, 13, 26, 0.92)';
    ctx.fillRect(tagX, tagY, tw, 24);
    ctx.strokeStyle = attLineColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tagX, tagY, tw, 24);
    ctx.fillStyle = attLineColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cmTag, tagX + tw / 2, tagY + 12.5);
  } else if (vr.incidentType === 'GOAL_LINE_TECH' && vr.goalLineData) {
    const gl = vr.goalLineData;
    const linePx = toX(gl.attackingRight ? PITCH_W : 0);
    const ballPy = toY(gl.ballY);
    const goalAccent = gl.isGoal ? '#10B981' : '#EF4444';

    // Highlighted virtual goal line
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(linePx, padY + fieldH * 0.34);
    ctx.lineTo(linePx, padY + fieldH * 0.66);
    ctx.stroke();

    // Virtual ball ring relative to goal line
    const dir = gl.attackingRight ? 1 : -1;
    const offsetPx = gl.isGoal ? dir * 7 : -dir * 4;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(linePx + offsetPx, ballPy, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = goalAccent;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    const glTag =
      vr.stage === 'CHECKING'
        ? 'GOAL-LINE TECH · CHECKING'
        : gl.isGoal
        ? `GOAL-LINE · GOAL (+${Math.abs(gl.crossingMm)}mm)`
        : `GOAL-LINE · NO GOAL (-${Math.abs(gl.crossingMm)}mm)`;
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    const tw = ctx.measureText(glTag).width + 20;
    const tagX = clamp(linePx - tw / 2, padX + 12, padX + fieldW - tw - 12);
    const tagY = padY + fieldH - 36;
    ctx.fillStyle = 'rgba(7, 13, 26, 0.94)';
    ctx.fillRect(tagX, tagY, tw, 24);
    ctx.strokeStyle = goalAccent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tagX, tagY, tw, 24);
    ctx.fillStyle = goalAccent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glTag, tagX + tw / 2, tagY + 12.5);
  } else if (vr.spotX !== undefined && vr.spotY !== undefined) {
    const sx = toX(vr.spotX);
    const sy = toY(vr.spotY);
    const ringColor = vr.incidentType === 'RED_CARD' ? '#EF4444' : '#F59E0B';

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(sx, sy, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (vr.incidentType === 'PENALTY') {
      const rightBox = vr.spotX > PITCH_W / 2;
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
      ctx.lineWidth = 3;
      ctx.strokeRect(
        rightBox ? padX + fieldW - penW : padX,
        padY + (fieldH - penH) / 2,
        penW,
        penH,
      );
    }
  }
  ctx.restore();
}
