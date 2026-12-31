import type { MatchWeather30 } from '../../types/game';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

// ============================================================================
// Consolidated from matchMotionEngine.ts
// ============================================================================

/**
 * Garuda Touchline — Modular 2D Pro Match Motion Engine
 *
 * Decoupled kinematic, biomechanical, pose-state, and plugin-extensible motion
 * layer sitting cleanly between tactical AI (Match2DEngine) and the 2D Classic
 * HD pitch renderer (Pitch2DRenderer).
 *
 * Future extensions can register custom MotionPlugin modules via
 * `motionEngine.registerPlugin(plugin)` without altering tactical match logic.
 */


export type MotionPreset = 'PRO' | 'CLASSIC';

export type MotionPoseId =
  | 'IDLE_BREATHE'
  | 'JOG_SCAN'
  | 'SPRINT_LEAN'
  | 'DRIBBLE_FEINT'
  | 'PASS_STRIKE'
  | 'SHOT_SWING'
  | 'SLIDE_TACKLE'
  | 'HEADER_LEAP'
  | 'BLOCK_BRACE'
  | 'GK_SET_STANCE'
  | 'GK_DIVE_REACH'
  | 'GK_PARRY_PUSH'
  | 'CELEBRATE_SLIDE';

export type MotionPosePhase = 'WIND_UP' | 'CONTACT' | 'FOLLOW_THROUGH' | 'RECOVERY';

export interface PlayerMotionInput {
  id: string;
  side: 'home' | 'away';
  isGK: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hasBall: boolean;
  stamina: number;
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
  intent: string;
}

export interface BallMotionInput {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  curveX: number;
  curveY: number;
  spinAngle: number;
  shotInFlight: boolean;
  shotFlavor?: string;
  passType?: string;
  ownerId: string | null;
}

export interface MotionStepInput {
  dt: number;
  clock: number;
  weather: MatchWeather30;
  players: PlayerMotionInput[];
  ball: BallMotionInput;
  homeDefLineX: number;
  awayDefLineX: number;
}

export interface PlayerMotionState {
  id: string;
  side: 'home' | 'away';
  isGK: boolean;
  pose: MotionPoseId;
  phase: MotionPosePhase;
  poseTimer: number;
  poseDuration: number;
  // Kinematic channels
  speed: number;
  accel: number;
  prevVx: number;
  prevVy: number;
  prevFacing: number;
  angularVel: number;
  // Biomechanical visual parameters consumed by Pitch2DRenderer
  stridePhase: number; // 0..2PI continuous gait cycle
  strideAmplitude: number; // 0..1 normalized stride spread
  bodyLean: number; // 0..1 forward sprint lean
  turnBank: number; // -1..+1 banking angle on sharp turns
  shoulderYaw: number; // radians — subtly leads/lags facing during scans/feints
  liftZ: number; // meters above turf (headers / celebrations / GK dives)
  reachExt: number; // 0..1 GK arm/body stretch or tackle lunge extension
  diveAngle: number; // radians for GK dive orientation
  gkReadyBias: number; // 0..1 GK low set-stance tension when ball approaches box
  microPulse: number; // 0..1 role scan / feint / step-up cue
  footprintCooldown: number;
}

export interface TurfMark {
  kind: 'FOOTPRINT' | 'SKID' | 'BOUNCE_RING' | 'PARRY_WAVE' | 'STEP_UP';
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  scale: number;
  color: string;
}

export interface BallAerodynamicState {
  speed: number;
  magnusMagnitude: number; // lateral curve intensity
  magnusNormalX: number;
  magnusNormalY: number;
  spinRate: number; // rad/s
  prevZ: number;
  groundSkidBoost: number; // >1 on wet pitch
  aeroTrail: Array<{ x: number; y: number; z: number; speed: number; curve: number }>;
}

export interface MotionEngineSnapshot {
  preset: MotionPreset;
  clock: number;
  players: Record<string, PlayerMotionState>;
  ball: BallAerodynamicState;
  turfMarks: TurfMark[];
  activePluginIds: string[];
}

export interface MotionPluginInfo {
  id: string;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
  enabled: boolean;
}

export interface MotionPluginContext {
  dt: number;
  clock: number;
  weather: MotionStepInput['weather'];
  players: Record<string, PlayerMotionState>;
  playerInputs: Map<string, PlayerMotionInput>;
  ball: BallAerodynamicState;
  ballInput: BallMotionInput;
  homeDefLineX: number;
  awayDefLineX: number;
  pushTurfMark: (mark: TurfMark) => void;
}

export interface MotionPlugin {
  id: string;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
  enabled: boolean;
  update(ctx: MotionPluginContext): void;
}



function finiteOr(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

function angleDiff(target: number, current: number): number {
  const safeTarget = finiteOr(target, 0);
  const safeCurrent = finiteOr(current, 0);
  let d = safeTarget - safeCurrent;
  if (!Number.isFinite(d)) return 0;
  const twoPi = Math.PI * 2;
  d = ((d + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  let iter = 0;
  const maxIterations = 8;
  while (d > Math.PI && iter < maxIterations) {
    d -= twoPi;
    iter++;
  }
  iter = 0;
  while (d < -Math.PI && iter < maxIterations) {
    d += twoPi;
    iter++;
  }
  return d;
}

// ============================================================================
// BUILT-IN 5 PRODUCTION MOTION PLUGINS
// ============================================================================

function createLocomotionPlugin(): MotionPlugin {
  return {
    id: 'locomotion',
    nameId: 'Lokomosi & Langkah',
    nameEn: 'Locomotion & Stride',
    descId: 'Kemiringan sprint, sudut belok (banking), ritme langkah & jejak rumput.',
    descEn: 'Sprint forward lean, turn banking, gait stride phase & turf footprints.',
    enabled: true,
    update(ctx) {
      const { dt, players, playerInputs, weather, pushTurfMark } = ctx;
      const wetFactor = weather === 'TROPICAL_RAIN' ? 1.35 : 1.0;

      for (const id of Object.keys(players)) {
        const st = players[id];
        const inp = playerInputs.get(id);
        if (!inp) continue;

        const speedNorm = clamp(st.speed / 8.6, 0, 1.25);
        // Stride gait oscillator proportional to speed
        const gaitFreq = 2.6 + speedNorm * 8.4;
        st.stridePhase = (st.stridePhase + dt * gaitFreq) % (Math.PI * 2);
        st.strideAmplitude = clamp(speedNorm * 0.95, 0, 1);

        // Smooth forward sprint lean + turn banking from angular velocity
        const targetLean = clamp((st.speed - 2.2) / 6.5, 0, 1);
        st.bodyLean = st.bodyLean + (targetLean - st.bodyLean) * clamp(dt * 9, 0, 1);

        const targetBank = clamp((st.angularVel * st.speed) / 26, -1, 1);
        st.turnBank = st.turnBank + (targetBank - st.turnBank) * clamp(dt * 8, 0, 1);

        // Subtle turf footprints on high sprint or sharp cuts
        st.footprintCooldown = Math.max(0, st.footprintCooldown - dt);
        if (st.footprintCooldown <= 0 && st.speed > 5.8 && st.liftZ < 0.05 && inp.slideTimer <= 0) {
          st.footprintCooldown = weather === 'TROPICAL_RAIN' ? 0.22 : 0.34;
          const isSharpCut = Math.abs(st.turnBank) > 0.42;
          pushTurfMark({
            kind: isSharpCut ? 'SKID' : 'FOOTPRINT',
            x: inp.x,
            y: inp.y,
            angle: inp.facing,
            life: isSharpCut ? 0.85 * wetFactor : 0.55,
            maxLife: isSharpCut ? 0.85 * wetFactor : 0.55,
            scale: isSharpCut ? 1.15 : 0.72,
            color: weather === 'TROPICAL_RAIN' ? 'rgba(186, 230, 253, 0.28)' : 'rgba(20, 48, 28, 0.36)',
          });
        }
      }
    },
  };
}

function createBallAerodynamicsPlugin(): MotionPlugin {
  return {
    id: 'ball_aerodynamics',
    nameId: 'Aerodinamika & Spin Bola',
    nameEn: 'Ball Spin & Aerodynamics',
    descId: 'Efek lengkung Magnus, jejak spin tembakan & riak pantulan rumput 3D.',
    descEn: 'Magnus curve arcs, spin-tinted flight trails & 3D turf bounce ripples.',
    enabled: true,
    update(ctx) {
      const { ball, ballInput, weather, pushTurfMark } = ctx;
      const speed = Math.hypot(ballInput.vx, ballInput.vy);
      const curveMag = Math.hypot(ballInput.curveX, ballInput.curveY);

      ball.speed = finiteOr(speed, 0);
      ball.magnusMagnitude = finiteOr(curveMag, 0);
      if (speed > 0.4) {
        // Lateral normal to velocity
        ball.magnusNormalX = -ballInput.vy / speed;
        ball.magnusNormalY = ballInput.vx / speed;
      } else {
        ball.magnusNormalX = 0;
        ball.magnusNormalY = 0;
      }

      ball.groundSkidBoost = weather === 'TROPICAL_RAIN' ? 1.16 : 1.0;
      ball.spinRate = finiteOr(speed * 1.45 + curveMag * 3.8, 0);

      // Detect ground bounce impact (previous frame airborne, now touching turf)
      if (ball.prevZ > 0.26 && ballInput.z <= 0.08 && !ballInput.ownerId) {
        pushTurfMark({
          kind: 'BOUNCE_RING',
          x: ballInput.x,
          y: ballInput.y,
          angle: 0,
          life: 0.48,
          maxLife: 0.48,
          scale: clamp(0.75 + speed / 24, 0.75, 1.55),
          color: weather === 'TROPICAL_RAIN' ? 'rgba(125, 211, 252, 0.55)' : 'rgba(226, 232, 240, 0.38)',
        });
      }
      ball.prevZ = finiteOr(ballInput.z, 0);

      // Maintain aerodynamic trail points when ball moves rapidly
      if (!ballInput.ownerId && speed > 4.2) {
        const last = ball.aeroTrail[ball.aeroTrail.length - 1];
        if (!last || Math.hypot(ballInput.x - last.x, ballInput.y - last.y) > 0.55) {
          ball.aeroTrail.push({
            x: ballInput.x,
            y: ballInput.y,
            z: ballInput.z,
            speed,
            curve: curveMag,
          });
          if (ball.aeroTrail.length > 18) ball.aeroTrail.shift();
        }
      } else if (ball.aeroTrail.length > 0) {
        ball.aeroTrail.shift();
      }
    },
  };
}

function createContactAerialPlugin(): MotionPlugin {
  return {
    id: 'contact_aerial',
    nameId: 'Duel, Tekel & Udara',
    nameEn: 'Contact, Tackle & Aerial',
    descId: 'Luncuran tekel berserat, kurva elevasi sundulan & kuda-kuda blok.',
    descEn: 'Sliding tackle skid trails, header leap elevation curve & block recoil.',
    enabled: true,
    update(ctx) {
      const { dt, players, playerInputs, weather, pushTurfMark } = ctx;
      for (const id of Object.keys(players)) {
        const st = players[id];
        const inp = playerInputs.get(id);
        if (!inp) continue;

        // Header aerial parabolic lift
        if (inp.jumpTimer > 0) {
          const norm = clamp(inp.jumpTimer / 0.52, 0, 1);
          st.liftZ = Math.sin(norm * Math.PI) * 1.15;
        } else if (inp.diveTimer <= 0) {
          st.liftZ = Math.max(0, st.liftZ - dt * 5.2);
        }

        // Slide tackle skid trail & extension
        if (inp.slideTimer > 0) {
          st.reachExt = clamp(Math.sin(clamp(inp.slideTimer / 0.45, 0, 1) * Math.PI), 0.2, 1);
          if (st.footprintCooldown <= 0) {
            st.footprintCooldown = 0.08;
            pushTurfMark({
              kind: 'SKID',
              x: inp.x,
              y: inp.y,
              angle: Math.atan2(inp.slideDirY || inp.vy, inp.slideDirX || inp.vx),
              life: 1.05,
              maxLife: 1.05,
              scale: 1.4,
              color: weather === 'TROPICAL_RAIN' ? 'rgba(148, 163, 184, 0.42)' : 'rgba(133, 94, 52, 0.42)',
            });
          }
        } else if (!inp.isGK) {
          st.reachExt = Math.max(0, st.reachExt - dt * 4.5);
        }
      }
    },
  };
}

function createGoalkeeperBiomechanicsPlugin(): MotionPlugin {
  return {
    id: 'gk_biomechanics',
    nameId: 'Biomekanik Kiper',
    nameEn: 'Goalkeeper Biomechanics',
    descId: 'Kuda-kuda baca arah tembakan, rentangan terbang penuh & gelombang tepisan.',
    descEn: 'Threat-tracking set stance, full lateral dive reach & parry impact waves.',
    enabled: true,
    update(ctx) {
      const { dt, players, playerInputs, ballInput, pushTurfMark } = ctx;
      for (const id of Object.keys(players)) {
        const st = players[id];
        const inp = playerInputs.get(id);
        if (!inp || !inp.isGK) continue;

        const distBall = Math.hypot(ballInput.x - inp.x, ballInput.y - inp.y);
        const threat = clamp(1 - (distBall - 6) / 28, 0, 1);
        const targetBias = ballInput.shotInFlight ? 1 : threat;
        st.gkReadyBias = st.gkReadyBias + (targetBias - st.gkReadyBias) * clamp(dt * 7, 0, 1);

        if (inp.diveTimer > 0) {
          const diveArc = Math.sin(clamp(inp.diveTimer / 0.65, 0, 1) * Math.PI);
          st.reachExt = clamp(Math.max(inp.diveReach, diveArc), 0.25, 1);
          st.liftZ = diveArc * 0.65;
          st.diveAngle = inp.diveDirY >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          if (st.footprintCooldown <= 0 && inp.diveTimer > 0.42) {
            st.footprintCooldown = 0.35;
            pushTurfMark({
              kind: 'PARRY_WAVE',
              x: inp.x,
              y: inp.y + inp.diveDirY * 1.1,
              angle: st.diveAngle,
              life: 0.45,
              maxLife: 0.45,
              scale: 1.0,
              color: 'rgba(56, 189, 248, 0.42)',
            });
          }
        } else {
          st.reachExt = Math.max(0, st.reachExt - dt * 5);
          // Track ball orientation smoothly while in set stance
          const angleToBall = Math.atan2(ballInput.y - inp.y, ballInput.x - inp.x);
          st.shoulderYaw = angleToBall;
        }
      }
    },
  };
}

function createTacticalMicroMotionPlugin(): MotionPlugin {
  return {
    id: 'tactical_micro_motion',
    nameId: 'Mikro-Gerak Role & Taktik',
    nameEn: 'Tactical Role Micro-Motion',
    descId: 'Goyang bahu feint winger, pindai playmaker & gerak serempak jebakan offside.',
    descEn: 'Winger feint sway, playmaker vision scan & synchronized offside step-up cues.',
    enabled: true,
    update(ctx) {
      const { dt, clock, players, playerInputs } = ctx;
      for (const id of Object.keys(players)) {
        const st = players[id];
        const inp = playerInputs.get(id);
        if (!inp || inp.isGK) continue;

        let targetMicro = 0;
        let yawOffset = 0;

        if (inp.feintTimer > 0) {
          // Rapid hip/shoulder drop feint oscillation
          yawOffset = Math.sin(clock * 28) * 0.48;
          targetMicro = 1.0;
        } else if (inp.visionPulseTimer > 0) {
          // Playmaker shoulder-check scan before release
          yawOffset = Math.sin(clock * 14) * 0.34;
          targetMicro = 0.85;
        } else if (inp.intent === 'RUN_IN_BEHIND' || inp.intent === 'OVERLAP' || inp.intent === 'BOX_CRASH') {
          yawOffset = Math.sin(st.stridePhase) * 0.14;
          targetMicro = 0.45;
        } else if (inp.intent === 'PRESS_BALL') {
          yawOffset = Math.sin(clock * 18) * 0.18;
          targetMicro = 0.6;
        } else if (st.speed < 1.8) {
          // Off-ball shoulder scan while holding shape
          yawOffset = Math.sin(clock * 3.1 + id.charCodeAt(id.length - 1)) * 0.22;
        }

        st.shoulderYaw = inp.facing + yawOffset;
        st.microPulse = st.microPulse + (targetMicro - st.microPulse) * clamp(dt * 10, 0, 1);
      }
    },
  };
}

// ============================================================================
// CORE MODULAR MATCH MOTION ENGINE
// ============================================================================

export class MatchMotionEngine {
  private preset: MotionPreset = 'PRO';
  private clock = 0;
  private players: Record<string, PlayerMotionState> = {};
  private turfMarks: TurfMark[] = [];
  private plugins: MotionPlugin[] = [];
  private ball: BallAerodynamicState = {
    speed: 0,
    magnusMagnitude: 0,
    magnusNormalX: 0,
    magnusNormalY: 0,
    spinRate: 0,
    prevZ: 0,
    groundSkidBoost: 1,
    aeroTrail: [],
  };

  constructor(initialPreset: MotionPreset = 'PRO') {
    this.preset = initialPreset;
    // Register the 5 built-in production plugins
    this.registerPlugin(createLocomotionPlugin());
    this.registerPlugin(createBallAerodynamicsPlugin());
    this.registerPlugin(createContactAerialPlugin());
    this.registerPlugin(createGoalkeeperBiomechanicsPlugin());
    this.registerPlugin(createTacticalMicroMotionPlugin());
  }

  public registerPlugin(plugin: MotionPlugin): void {
    const idx = this.plugins.findIndex((p) => p.id === plugin.id);
    if (idx >= 0) {
      this.plugins[idx] = plugin;
    } else {
      this.plugins.push(plugin);
    }
  }

  public unregisterPlugin(pluginId: string): void {
    this.plugins = this.plugins.filter((p) => p.id !== pluginId);
  }

  public setPluginEnabled(pluginId: string, enabled: boolean): void {
    const p = this.plugins.find((pl) => pl.id === pluginId);
    if (p) p.enabled = enabled;
  }

  public getPlugins(): MotionPluginInfo[] {
    return this.plugins.map((p) => ({
      id: p.id,
      nameId: p.nameId,
      nameEn: p.nameEn,
      descId: p.descId,
      descEn: p.descEn,
      enabled: p.enabled,
    }));
  }

  public getPreset(): MotionPreset {
    return this.preset;
  }

  public applyPreset(preset: MotionPreset): void {
    this.preset = preset;
    if (preset === 'PRO') {
      this.plugins.forEach((p) => {
        p.enabled = true;
      });
    } else {
      // CLASSIC minimal: keep core locomotion & GK biomechanics, disable extra turf/aero clutter
      this.plugins.forEach((p) => {
        p.enabled = p.id === 'locomotion' || p.id === 'gk_biomechanics';
      });
      this.turfMarks = [];
      this.ball.aeroTrail = [];
    }
  }

  public reset(): void {
    this.clock = 0;
    this.players = {};
    this.turfMarks = [];
    this.ball = {
      speed: 0,
      magnusMagnitude: 0,
      magnusNormalX: 0,
      magnusNormalY: 0,
      spinRate: 0,
      prevZ: 0,
      groundSkidBoost: 1,
      aeroTrail: [],
    };
  }

  private resolvePose(inp: PlayerMotionInput, speed: number): { pose: MotionPoseId; duration: number } {
    if (inp.celebrating) return { pose: 'CELEBRATE_SLIDE', duration: 0.9 };
    if (inp.isGK) {
      if (inp.diveTimer > 0) return { pose: 'GK_DIVE_REACH', duration: 0.65 };
      if (inp.kickPulse > 0.25) return { pose: 'GK_PARRY_PUSH', duration: 0.35 };
      return { pose: 'GK_SET_STANCE', duration: 0.5 };
    }
    if (inp.slideTimer > 0) return { pose: 'SLIDE_TACKLE', duration: 0.45 };
    if (inp.jumpTimer > 0) return { pose: 'HEADER_LEAP', duration: 0.52 };
    if (inp.blockTimer > 0) return { pose: 'BLOCK_BRACE', duration: 0.4 };
    if (inp.kickPulse > 0.55) return { pose: 'SHOT_SWING', duration: 0.32 };
    if (inp.kickPulse > 0.12) return { pose: 'PASS_STRIKE', duration: 0.28 };
    if (inp.feintTimer > 0) return { pose: 'DRIBBLE_FEINT', duration: 0.45 };
    if (speed > 5.4) return { pose: 'SPRINT_LEAN', duration: 0.4 };
    if (speed > 1.2) return { pose: 'JOG_SCAN', duration: 0.6 };
    return { pose: 'IDLE_BREATHE', duration: 1.0 };
  }

  private resolvePhase(poseTimer: number, poseDuration: number): MotionPosePhase {
    const ratio = poseDuration > 0 ? clamp(poseTimer / poseDuration, 0, 1) : 0;
    if (ratio < 0.2) return 'WIND_UP';
    if (ratio < 0.55) return 'CONTACT';
    if (ratio < 0.82) return 'FOLLOW_THROUGH';
    return 'RECOVERY';
  }

  public step(input: MotionStepInput): void {
    const dt = clamp(finiteOr(input.dt, 0.016), 0.001, 0.12);
    this.clock = finiteOr(input.clock, this.clock + dt);

    const playerInputMap = new Map<string, PlayerMotionInput>();
    const activeIds = new Set<string>();

    // 1. Core kinematic derivation & Action Pose State Machine
    for (const inp of input.players) {
      activeIds.add(inp.id);
      playerInputMap.set(inp.id, inp);

      const speed = finiteOr(Math.hypot(inp.vx, inp.vy), 0);
      let st = this.players[inp.id];
      if (!st) {
        st = {
          id: inp.id,
          side: inp.side,
          isGK: inp.isGK,
          pose: inp.isGK ? 'GK_SET_STANCE' : 'IDLE_BREATHE',
          phase: 'RECOVERY',
          poseTimer: 0,
          poseDuration: 0.6,
          speed,
          accel: 0,
          prevVx: inp.vx,
          prevVy: inp.vy,
          prevFacing: inp.facing,
          angularVel: 0,
          stridePhase: (inp.id.charCodeAt(inp.id.length - 1) % 7) * 0.9,
          strideAmplitude: 0,
          bodyLean: 0,
          turnBank: 0,
          shoulderYaw: inp.facing,
          liftZ: 0,
          reachExt: 0,
          diveAngle: 0,
          gkReadyBias: 0,
          microPulse: 0,
          footprintCooldown: 0,
        };
        this.players[inp.id] = st;
      }

      const prevSpeed = Math.hypot(st.prevVx, st.prevVy);
      st.accel = finiteOr((speed - prevSpeed) / dt, 0);
      st.angularVel = finiteOr(angleDiff(inp.facing, st.prevFacing) / dt, 0);
      st.speed = speed;
      st.prevVx = finiteOr(inp.vx, 0);
      st.prevVy = finiteOr(inp.vy, 0);
      st.prevFacing = finiteOr(inp.facing, 0);
      st.shoulderYaw = inp.facing;

      const resolved = this.resolvePose(inp, speed);
      if (resolved.pose !== st.pose) {
        st.pose = resolved.pose;
        st.poseTimer = 0;
        st.poseDuration = resolved.duration;
      } else {
        st.poseTimer = Math.min(st.poseDuration, st.poseTimer + dt);
      }
      st.phase = this.resolvePhase(st.poseTimer, st.poseDuration);
    }

    // Prune substituted players cleanly
    for (const existingId of Object.keys(this.players)) {
      if (!activeIds.has(existingId)) {
        delete this.players[existingId];
      }
    }

    // 2. Decay transient turf marks
    for (let i = this.turfMarks.length - 1; i >= 0; i--) {
      this.turfMarks[i].life -= dt;
      if (this.turfMarks[i].life <= 0) {
        this.turfMarks.splice(i, 1);
      }
    }

    // 3. Execute enabled motion plugins in deterministic registration order
    const pushTurfMark = (mark: TurfMark) => {
      this.turfMarks.push(mark);
      if (this.turfMarks.length > 90) {
        this.turfMarks.shift();
      }
    };

    const pluginCtx: MotionPluginContext = {
      dt,
      clock: this.clock,
      weather: input.weather,
      players: this.players,
      playerInputs: playerInputMap,
      ball: this.ball,
      ballInput: input.ball,
      homeDefLineX: input.homeDefLineX,
      awayDefLineX: input.awayDefLineX,
      pushTurfMark,
    };

    for (const plugin of this.plugins) {
      if (plugin.enabled) {
        plugin.update(pluginCtx);
      }
    }
  }

  public getSnapshot(): MotionEngineSnapshot {
    return {
      preset: this.preset,
      clock: this.clock,
      players: this.players,
      ball: this.ball,
      turfMarks: this.turfMarks,
      activePluginIds: this.plugins.filter((p) => p.enabled).map((p) => p.id),
    };
  }
}
