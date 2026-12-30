import {
  DEFAULT_AUTO_SUB_CONFIG,
  DEFAULT_PLAYER_INSTRUCTIONS,
  DEFAULT_TEAM_INSTRUCTIONS,
  FORMATIONS,
  ROLE_BEHAVIOR,
  getPositionCategory,
  getPositionSuitability,
  normalizeTactics,
} from '../data/formations';
import { buildManagerTacticalInstructions } from '../data/globalNameBanks';
import {
  AssistantAdvice,
  AutoSubConfig,
  CareerState,
  Club,
  ClubStaffBonuses,
  CornerRoutine,
  Fixture,
  FormationId,
  KickoffRoutine,
  MatchEvent,
  MatchMomentumBin,
  MatchPlayerRating,
  MatchRecord,
  MatchShot,
  MatchTacticalShiftMeta,
  MatchTeamStats,
  MatchWeather30,
  MatchWeatherTelemetry,
  Mentality,
  OppositionInstruction,
  PassDistanceBreakdown,
  Player,
  PlayerActivityTelemetry,
  PlayerDuty,
  PlayerHeatmapBucket,
  PlayerInjurySeverity,
  PlayerInstructions,
  PlayerRole,
  PlayerTrait,
  Position,
  TacticsConfig,
  VARManagerReaction,
  VARReviewState,
} from '../types/game';
import {
  buildMatchKeyFindings,
  classifyInjuryTierFromDays,
  computeMultiFactorInjuryMultiplier,
  computeTrainingPlanImpact,
  getPlayerInjuryProneness,
  InjurySeverityTier,
  rollTieredInjury,
} from './clubSystemsEngine';
import { recordPlayerInjuryEvent } from './playerProfileEngine';
import { getPhilosophyById } from '../data/philosophies';
import {
  analyzeTacticalSynergiesAndRisks,
  clampTacticalBonus,
  evaluatePlayerRoleIntelligence,
  getPlayerAggression,
  getPlayerAnticipation,
  getPlayerSetPieceSpecialistScore,
  getPlayerTeamwork,
  getRoleStaminaDrainMultiplier,
  getSpecialistRoleSpatialProfile,
  TacticalMatchupProfile,
} from './tacticsEngine';
import {
  TacticalLinkSummary,
  computeTacticalLinkSummary,
  computeTacticalLinkSummaryFromTactics,
  getTacticalPairKey,
} from './fmEngine';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

// ============================================================================
// Consolidated from match2DEngine.ts
// ============================================================================

export const PITCH_W = 105;
export const PITCH_H = 68;

export type TeamTacticalPhase =
  | 'BUILD_UP'
  | 'PROGRESSION'
  | 'FINAL_THIRD'
  | 'COUNTER_ATTACK'
  | 'HIGH_PRESS'
  | 'MID_BLOCK'
  | 'LOW_BLOCK';

export type PositionalFamiliarityTier = 'NATURAL' | 'ACCOMPLISHED' | 'UNFAMILIAR';

/**
 * Evaluates live in-match positional familiarity for a player placed into `slotPos`:
 * - Natural (primary position): 100% (1.00)
 * - Accomplished (secondary position or >= 72% suitability): 92% (0.92)
 * - Unfamiliar (out of position): 78% (0.78)
 */
export function evaluatePositionalFamiliarity(
  player: Player | undefined,
  slotPos: Position,
): { tier: PositionalFamiliarityTier; scale: number } {
  if (!player) return { tier: 'NATURAL', scale: 1.0 };
  if (player.position === slotPos) {
    return { tier: 'NATURAL', scale: 1.0 };
  }
  if (
    player.secondaryPositions?.includes(slotPos) ||
    getPositionSuitability(player.position, player.secondaryPositions, slotPos) >= 0.72
  ) {
    return { tier: 'ACCOMPLISHED', scale: 0.92 };
  }
  return { tier: 'UNFAMILIAR', scale: 0.78 };
}

export type PlayerIntent =
  | 'CARRY'
  | 'SUPPORT_TRIANGLE'
  | 'RUN_IN_BEHIND'
  | 'OVERLAP'
  | 'CUT_INSIDE'
  | 'DROP_DEEP'
  | 'BOX_CRASH'
  | 'REST_DEFENSE'
  | 'PRESS_BALL'
  | 'COVER_SHADOW'
  | 'TRACK_RUNNER'
  | 'HOLD_SHAPE';

export type MatchWeather = MatchWeather30;

export function getMatchWeatherTelemetry(weather: MatchWeather): MatchWeatherTelemetry {
  switch (weather) {
    case 'TROPICAL_RAIN':
      return {
        weather,
        tempC: 25,
        humidityPct: 92,
        windKmh: 18,
        windDirLabel: 'SW',
        labelId: 'Hujan Tropis',
        labelEn: 'Tropical Rain',
        pitchConditionId: 'Basah & Licin',
        pitchConditionEn: 'Wet & Slick',
        tacticalTipId: 'Bola memantul cepat di rumput basah. Tembakan jarak jauh & umpan mendatar sangat efektif.',
        tacticalTipEn: 'Ball skids rapidly off wet turf. Low driven shots and crisp ground passes thrive.',
        staminaDrainMult: 1.08,
        aerialDriftFactor: 0.08,
        groundSkidBoost: 1.14,
      };
    case 'HUMID_DUSK':
      return {
        weather,
        tempC: 32,
        humidityPct: 86,
        windKmh: 8,
        windDirLabel: 'SE',
        labelId: 'Sore Lembap',
        labelEn: 'Humid Dusk',
        pitchConditionId: 'Lembap & Gerah',
        pitchConditionEn: 'Humid & Heavy',
        tacticalTipId: 'Kelembapan tinggi menguras stamina +22% lebih cepat. Rotasi pemain & jaga tempo di babak kedua.',
        tacticalTipEn: 'High tropical humidity drains stamina +22% faster. Manage tempo and use subs early.',
        staminaDrainMult: 1.22,
        aerialDriftFactor: 0.03,
        groundSkidBoost: 0.96,
      };
    case 'HEAVY_WIND':
      return {
        weather,
        tempC: 27,
        humidityPct: 72,
        windKmh: 34,
        windDirLabel: 'NW',
        labelId: 'Angin Kencang',
        labelEn: 'Heavy Wind',
        pitchConditionId: 'Kering · Angin Kencang',
        pitchConditionEn: 'Dry · Gusty Crosswind',
        tacticalTipId: 'Angin silang membelokkan umpan lambung & sepak pojok. Utamakan kombinasi operan pendek.',
        tacticalTipEn: 'Strong crosswinds bend lofted crosses & corners. Favor short passing combinations.',
        staminaDrainMult: 1.05,
        aerialDriftFactor: 0.24,
        groundSkidBoost: 1.0,
      };
    case 'CLEAR_DAY':
      return {
        weather,
        tempC: 30,
        humidityPct: 68,
        windKmh: 10,
        windDirLabel: 'E',
        labelId: 'Cerah Siang',
        labelEn: 'Clear Day',
        pitchConditionId: 'Cerah & Ideal',
        pitchConditionEn: 'Dry & Ideal',
        tacticalTipId: 'Kondisi lapangan prima untuk tempo cepat dan penguasaan bola presisi.',
        tacticalTipEn: 'Pristine dry turf suited for high tempo and crisp ball circulation.',
        staminaDrainMult: 1.04,
        aerialDriftFactor: 0.02,
        groundSkidBoost: 1.0,
      };
    case 'NIGHT_FLOODLIGHTS':
    default:
      return {
        weather: 'NIGHT_FLOODLIGHTS',
        tempC: 26,
        humidityPct: 76,
        windKmh: 9,
        windDirLabel: 'N',
        labelId: 'Malam Lampu Stadion',
        labelEn: 'Night Floodlights',
        pitchConditionId: 'Sejuk · Lampu Stadion',
        pitchConditionEn: 'Cool · Floodlit Pitch',
        tacticalTipId: 'Atmosfer malam Liga 1 ideal untuk pressing tinggi dan transisi cepat.',
        tacticalTipEn: 'Cool floodlit evening conditions ideal for high pressing and fast transitions.',
        staminaDrainMult: 0.98,
        aerialDriftFactor: 0.02,
        groundSkidBoost: 1.02,
      };
  }
}

export type MatchAudioEvent =
  | 'kickoff'
  | 'fulltime'
  | 'goal'
  | 'kick'
  | 'var'
  | 'penalty'
  | 'foul'
  | 'post'
  | 'bounce';

export type SetPiecePose =
  | 'NONE'
  | 'CARRY_BALL'
  | 'OVERHEAD_THROW'
  | 'CORNER_SIGNAL'
  | 'GK_PLACE_BALL'
  | 'GK_RUNUP';

export type ReplaySpeed = 0.5 | 0.75 | 1.0;

export interface MatchOfficialsState {
  referee: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: number;
    whistleTimer: number;
    pointAngle?: number;
    pointTimer?: number;
    pointReason?: 'THROW_IN' | 'CORNER' | 'GOAL_KICK' | 'FREE_KICK';
    cardPopup: {
      type: 'YELLOW' | 'RED';
      playerId: string;
      playerName: string;
      x: number;
      y: number;
      timer: number;
    } | null;
  };
  topAssistant: {
    x: number;
    y: number;
    flagTimer: number;
    reason?: 'OFFSIDE' | 'OUT';
  };
  bottomAssistant: {
    x: number;
    y: number;
    flagTimer: number;
    reason?: 'OFFSIDE' | 'OUT';
  };
}

export interface GoalCelebrationState {
  scorerId: string;
  scoringSide: 'home' | 'away';
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  targetCornerX: number;
  targetCornerY: number;
  huddleIds: string[];
  timer: number;
  maxTimer: number;
  slideTrail: Array<{ x: number; y: number }>;
}

export interface FreeKickState {
  attackingSide: 'home' | 'away';
  takerId: string;
  spotX: number;
  spotY: number;
  wallPlayerIds: string[];
  wallTargets: Array<{ id: string; x: number; y: number }>;
  timer: number;
  kicked: boolean;
}

export interface CornerKickState {
  attackingSide: 'home' | 'away';
  cornerSide: 'top' | 'bottom';
  routine: CornerRoutine;
  takerId: string;
  targetId: string | null;
  shortOptionId: string | null;
  spotX: number;
  spotY: number;
  outBallX: number;
  outBallY: number;
  runupX: number;
  runupY: number;
  stage: 'FETCH' | 'PLACE' | 'PREP';
  phaseTimer: number;
  deliveryX: number;
  deliveryY: number;
  timer: number;
  kicked: boolean;
  takerReady?: boolean;
  assignments: Record<string, { x: number; y: number }>;
  swingMode?: 'INSWINGER' | 'OUTSWINGER';
}

export interface KickoffRoutineState {
  kickoffSide: 'home' | 'away';
  routine: KickoffRoutine;
  takerId: string;
  pivotId: string | null;
  runnerId: string | null;
  timer: number;
  phase: 'READY' | 'TAPPED';
}

export interface RestartState {
  kind: 'THROW_IN' | 'GOAL_KICK';
  side: 'home' | 'away';
  takerId: string;
  spotX: number;
  spotY: number;
  outBallX: number;
  outBallY: number;
  runupX?: number;
  runupY?: number;
  stage: 'FETCH' | 'PLACE' | 'PREP';
  phaseTimer: number;
  timer: number;
  takerReady?: boolean;
  supportAssignments?: Record<string, { x: number; y: number }>;
  isIndirectFreekick?: boolean;
}

export interface GoalNetRippleState {
  side: 'left' | 'right';
  impactY: number;
  intensity: number;
  phase: number;
}

export interface ReplayPlayerFrame {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  kickPulse: number;
  slideTimer: number;
  slideDirX: number;
  slideDirY: number;
  diveTimer: number;
  diveDirY: number;
  diveReach: number;
  jumpTimer: number;
  feintTimer: number;
  blockTimer: number;
  celebrating: boolean;
  setPiecePose: SetPiecePose;
}

export interface ReplayFrame {
  t: number;
  ball: {
    x: number;
    y: number;
    z: number;
    spinAngle: number;
    ownerId: string | null;
    shotInFlight: boolean;
    shotFlavor?: ShotFlavor;
    gkInHands?: boolean;
    trail: Array<{ x: number; y: number; z: number }>;
  };
  players: ReplayPlayerFrame[];
  referee: {
    x: number;
    y: number;
    facing: number;
    whistleTimer: number;
    pointAngle?: number;
    pointTimer?: number;
  };
  topAssistant: { x: number; y: number; flagTimer: number; reason?: 'OFFSIDE' | 'OUT' };
  bottomAssistant: { x: number; y: number; flagTimer: number; reason?: 'OFFSIDE' | 'OUT' };
  netRipple: GoalNetRippleState | null;
  pitchEffects: PitchFxEffect[];
  slideTrail: Array<{ x: number; y: number }>;
  crowdEnergy: number;
}

export interface GoalReplayClip {
  id: string;
  minute: number;
  scoringSide: 'home' | 'away';
  clubName: string;
  clubShortName: string;
  scorerId: string;
  scorerName: string;
  assisterName?: string;
  xG: number;
  flavor?: ShotFlavor;
  scoreAfter: string;
  duration: number;
  goalOffsetSec: number;
  frames: ReplayFrame[];
}

export interface ActiveReplayView {
  clipId: string;
  minute: number;
  scoringSide: 'home' | 'away';
  clubName: string;
  clubShortName: string;
  scorerName: string;
  assisterName?: string;
  xG: number;
  scoreAfter: string;
  speed: ReplaySpeed;
  cursor: number;
  duration: number;
  progress: number;
  manual: boolean;
}

export interface GoalReplaySummary {
  id: string;
  minute: number;
  scoringSide: 'home' | 'away';
  clubShortName: string;
  scorerName: string;
  scoreAfter: string;
  xG: number;
}

export type ShotFlavor =
  | 'LOW_FINISH'
  | 'FINESSE_CURVE'
  | 'POWER_LONG'
  | 'HEADER'
  | 'CHIP_LOB'
  | 'REBOUND_TAPIN'
  | 'FREE_KICK'
  | 'PENALTY';

export interface ActiveOffsideCall {
  attackingSide: 'home' | 'away';
  attackerId: string;
  attackerName: string;
  attackerX: number;
  attackerY: number;
  defenderLineX: number;
  marginCm: number;
  trappedByOffsideTrap: boolean;
  timer: number;
  maxTimer: number;
  spotX: number;
  spotY: number;
}

export interface SubstitutionBoardEntry {
  id: string;
  side: 'home' | 'away';
  clubShortName: string;
  clubPrimaryColor: string;
  minute: number;
  outPlayerId: string;
  outName: string;
  outShirtNumber: number;
  outConditionPct: number;
  inPlayerId: string;
  inName: string;
  inShirtNumber: number;
  inPosition: Position;
  inRole: PlayerRole;
  isConcussionSub?: boolean;
  superSubActive?: boolean;
}

export interface SubstitutionBoardState {
  id: string;
  entries: SubstitutionBoardEntry[];
  timer: number;
  maxTimer: number;
}

export interface ActiveSubstitutionSwap {
  id: string;
  side: 'home' | 'away';
  outPlayerId: string;
  outName: string;
  outShirtNumber: number;
  outPosition: Position;
  outX: number;
  outY: number;
  outStartX: number;
  outStartY: number;
  outFacing: number;
  outVx: number;
  outVy: number;
  outStridePhase: number;
  inPlayerId: string;
  benchX: number;
  benchY: number;
  touchlineX: number;
  touchlineY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
}

export interface PitchFxEffect {
  kind:
    | 'BOUNCE'
    | 'TACKLE'
    | 'POST_SPARK'
    | 'SHOT_BLOCK'
    | 'HEADER_IMPACT'
    | 'GK_PARRY'
    | 'GK_CLAIM'
    | 'DRIBBLE_FEINT'
    | 'PRESS_WAVE'
    | 'VISION_PULSE'
    | 'OFFSIDE_TRAP'
    | 'TURF_DIVOT'
    | 'RAIN_SPLASH'
    | 'CAMERA_FLASH'
    | 'MEDICAL_ALERT';
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
  color?: string;
  angle?: number;
  dirX?: number;
  dirY?: number;
}

export interface SimPlayer {
  id: string;
  clubId: string;
  side: 'home' | 'away';
  name: string;
  shirtNumber: number;
  position: Position;
  slotIndex: number;
  baseX: number; // 0..100 tactical width
  baseY: number; // 0..100 tactical depth
  role: PlayerRole;
  duty: PlayerDuty;
  instructions: PlayerInstructions;
  suitability: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  intent: PlayerIntent;
  targetX: number;
  targetY: number;
  oneTwoTimer: number;
  // Organic FM 2D disc animation channels
  kickPulse: number; // 0..1 brief recoil on pass/shot
  slideTimer: number; // > 0 during sliding tackle lunge
  slideDirX: number;
  slideDirY: number;
  diveTimer: number; // > 0 when GK is diving laterally
  diveDirY: number; // -1 up, +1 down
  diveReach: number; // 0..1 normalized stretch
  jumpTimer: number; // > 0 during aerial header leap
  feintTimer: number; // > 0 during 1v1 dribble feint
  visionPulseTimer: number; // > 0 when playmaker scans/releases key pass
  blockTimer: number; // > 0 when defender blocks a shot
  roleTrail: Array<{ x: number; y: number }>; // short breadcrumb for dynamic role runs
  celebrating: boolean;
  setPiecePose: SetPiecePose;
  stamina: number; // 0..100
  injurySeverity: PlayerInjurySeverity;
  injuryHealth: number; // 0..100 (100 = healthy, <85 niggle, 42..68 knock, 12..35 severe)
  injuryLabelId?: string;
  injuryLabelEn?: string;
  injuryRecoveryDays: number;
  injuryCooldown: number;
  withdrawnInjured?: boolean;
  // Unified lightweight kinematics (single-engine, zero plugin desync)
  stridePhase: number;
  strideAmplitude: number;
  bodyLean: number;
  liftZ: number;
  gkReadyBias: number;
  pace: number;
  accel: number;
  passing: number;
  finishing: number;
  dribbling: number;
  tackling: number;
  vision: number;
  composure: number;
  positioning: number;
  basePositioning: number;
  offTheBall: number;
  workRate: number;
  reflexes: number;
  handling: number;
  longShots: number;
  crossing: number;
  // Full 23-attribute coverage
  firstTouch: number;
  decisions: number;
  baseDecisions: number;
  positionalFamiliarityTier: 'NATURAL' | 'ACCOMPLISHED' | 'UNFAMILIAR';
  positionalFamiliarityScale: number;
  determination: number;
  strength: number;
  agility: number;
  aerial: number;
  distribution: number;
  staminaAttr: number;
  ca: number;
  yellowCard: boolean;
  yellowCardsCount: number;
  redCard: boolean;
  traits: PlayerTrait[];
  // Match stats
  goals: number;
  assists: number;
  shots: number;
  passesCompleted: number;
  passesAttempted: number;
  tacklesWon: number;
  xG: number;
  xA: number;
  npxG: number;
  shotsOnTarget: number;
  dribblesCompleted: number;
  dribblesAttempted: number;
  chancesCreated: number;
  openPlayKeyPasses: number;
  keyTackles: number;
  interceptions: number;
  foulsCommitted: number;
  saves: number;
  penaltySaves: number;
  goalsConceded: number;
  missedBigChances: number;
  blocks: number;
  clearances: number;
  heatGrid: number[][]; // 6 rows x 8 cols (legacy fallback)
  /** High-resolution 18x12 phase-segmented accumulators (in-memory only, serialized once in buildMatchRecord) */
  hmAll: { grid: Uint16Array; samples: number; sumX: number; sumY: number };
  hmFirstHalf: { grid: Uint16Array; samples: number; sumX: number; sumY: number };
  hmSecondHalf: { grid: Uint16Array; samples: number; sumX: number; sumY: number };
  hmAttacking: { grid: Uint16Array; samples: number; sumX: number; sumY: number };
  hmDefending: { grid: Uint16Array; samples: number; sumX: number; sumY: number };
  rating: number;
  minutesPlayed: number;
  posSumX: number;
  posSumY: number;
  posSamples: number;
  actionCooldown: number;
  // Tactical Intelligence Role & Event Telemetry
  roleFitAtKickoff: number;
  roleEffectivenessMult: number;
  progressiveCarries: number;
  progressivePasses: number;
  pressRegains: number;
  turnoversLost: number;
  // Transient in-match tactical states (strictly in memory, never persisted to IndexedDB)
  superSubActive: boolean;
  firstHalfYellow: boolean;
  aggression: number;
  anticipation: number;
  teamwork: number;
  setPieceRating: number;
  balance: number;
  preferredFoot: 'Right' | 'Left' | 'Either';
}

export interface SimBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  curveX: number;
  curveY: number;
  spinAngle: number;
  dribblePhase: number;
  trail: Array<{ x: number; y: number; z: number }>;
  ownerId: string | null;
  lastTouchClubId: string | null;
  lastTouchPlayerId: string | null;
  prevTouchPlayerId: string | null;
  prevTouchClubId: string | null;
  shotInFlight: boolean;
  shotMeta?: {
    shotId?: string;
    shooterId: string;
    shooterName: string;
    clubId: string;
    xG: number;
    originX: number;
    originY: number;
    targetY: number;
    gkDived?: boolean;
    gkEvaluated?: boolean;
    outcomeRecorded?: boolean;
    isOwnGoal?: boolean;
    isNonShotCrossing?: boolean;
    isPenaltyShot?: boolean;
    flavor?: ShotFlavor;
    scenarioTagId?: string;
    scenarioTagEn?: string;
  };
  passTargetId: string | null;
  passFromId: string | null;
  passType?: 'SHORT' | 'THROUGH' | 'SWITCH' | 'CROSS';
  passDistanceBucket?: 'short' | 'medium' | 'long';
  passOffsideAtRelease?: {
    receiverId: string;
    offsidePlayerIds?: string[];
    attackerX: number;
    attackerY: number;
    defenderLineX: number;
    marginMeters: number;
    attackingRight: boolean;
    isOffside: boolean;
    exemptRestart: boolean;
    trappedByTrap: boolean;
  };
  recentReboundTimer?: number;
  turnoverProtectionTimer?: number;
  // FIFA Law 12 Goalkeeper Protected Hand-Possession & Clean Release State
  gkInHands?: boolean;
  gkHoldTimer?: number;
  gkProtectedReleaseTimer?: number;
  gkReleaseSide?: 'home' | 'away' | null;
}

export type MatchPhase = 'PRE_MATCH' | 'FIRST_HALF' | 'HALF_TIME' | 'SECOND_HALF' | 'FULL_TIME';
export type LivePlayPhase =
  | 'IN_PLAY'
  | 'THROW_IN'
  | 'GOAL_KICK'
  | 'CORNER_KICK'
  | 'FREE_KICK'
  | 'PENALTY'
  | 'KICKOFF'
  | 'VAR_CHECK'
  | 'CELEBRATION';
export type ShoutType = 'Encourage' | 'DemandMore' | 'Focus' | 'CalmDown' | 'PushForward';

export interface InjuryAlertBanner {
  playerId: string;
  playerName: string;
  position: Position;
  severity: 'KNOCK' | 'SEVERE';
  health: number;
  labelId: string;
  labelEn: string;
  recoveryDays: number;
  minute: number;
  timer: number;
}

export interface LiveMatchSnapshot {
  phase: MatchPhase;
  matchPhase: LivePlayPhase;
  eventRevision: number;
  minute: number;
  clockSeconds: number;
  homeGoals: number;
  awayGoals: number;
  homePhase: TeamTacticalPhase;
  awayPhase: TeamTacticalPhase;
  homeStats: MatchTeamStats;
  awayStats: MatchTeamStats;
  events: MatchEvent[];
  shots: MatchShot[];
  homeSubsUsed: number;
  awaySubsUsed: number;
  maxHomeSubs: number;
  maxAwaySubs: number;
  homeSubWindowsUsed: number;
  awaySubWindowsUsed: number;
  maxSubWindows: number;
  homeConcussionSubUsed: boolean;
  awayConcussionSubUsed: boolean;
  addedTimeMinutes: number;
  inAddedTime: boolean;
  advantageActive: boolean;
  advantageSide: 'home' | 'away' | null;
  homeShoutCooldown: number;
  players: SimPlayer[];
  ball: SimBall;
  weather: MatchWeather;
  goalBanner: { scorer: string; clubName: string; minute: number; timer: number } | null;
  recentInjuryAlert: InjuryAlertBanner | null;
  varReview: VARReviewState | null;
  isPenaltyActive: boolean;
  isFreeKickActive: boolean;
  isCornerKickActive: boolean;
  isKickoffActive: boolean;
  isCelebrating: boolean;
  activeOffsideCall: ActiveOffsideCall | null;
  isKeyHighlight: boolean;
  isExtendedHighlight: boolean;
  activeScenarioId: string;
  activeScenarioEn: string;
  assistantAdvice: AssistantAdvice[];
  autoSubConfig: AutoSubConfig;
  youthSubsUsed: number;
  momentumBins: MatchMomentumBin[];
  pitchThirds: { leftPct: number; midPct: number; rightPct: number };
  activeReplay: ActiveReplayView | null;
  goalReplays: GoalReplaySummary[];
  oppositionInstructions: Record<string, OppositionInstruction>;
  substitutionBoard: SubstitutionBoardState | null;
  isSubstitutionAnimating: boolean;
}



function safeFinite(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const safeCur = safeFinite(current, 0);
  const safeTarget = safeFinite(target, safeCur);
  const safeAlpha = safeFinite(alpha, 0);
  let diff = safeTarget - safeCur;
  if (!Number.isFinite(diff)) return safeCur;
  const twoPi = Math.PI * 2;
  diff = ((diff + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  let iter = 0;
  const maxIterations = 8;
  while (diff > Math.PI && iter < maxIterations) {
    diff -= twoPi;
    iter++;
  }
  iter = 0;
  while (diff < -Math.PI && iter < maxIterations) {
    diff += twoPi;
    iter++;
  }
  return safeCur + diff * safeAlpha;
}

// Distance from point P to segment A-B (for passing lane interception checks)
function pointToSegmentDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = wx * vx + wy * vy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const t = c1 / c2;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function emptyTeamStats(): MatchTeamStats {
  return {
    possession: 50,
    xG: 0,
    shots: 0,
    shotsOnTarget: 0,
    bigChances: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    tacklesWon: 0,
    interceptions: 0,
    progressivePasses: 0,
    finalThirdEntries: 0,
    corners: 0,
    fouls: 0,
    offsides: 0,
    ppda: 10.5,
    eventTelemetryVersion: 2,
    progressiveCarries: 0,
    turnoversHigh: 0,
    turnoversMid: 0,
    turnoversLow: 0,
    fieldTilt: 50,
    avgDefensiveLineY: 38,
    pressAttempts: 0,
    pressRegains: 0,
    transitionShots: 0,
    transitionXG: 0,
    setPieceShots: 0,
    setPieceXG: 0,
    possessionZones: { def: 33, mid: 34, att: 33 },
  };
}

export class Match2DEngine {
  public fixture: Fixture;
  public homeClub: Club;
  public awayClub: Club;
  public homeTactics: TacticsConfig;
  public awayTactics: TacticsConfig;
  public allPlayers: Record<string, Player>;
  public homeLinkSummary: TacticalLinkSummary;
  public awayLinkSummary: TacticalLinkSummary;

  public phase: MatchPhase = 'PRE_MATCH';
  public homeTacticalPhase: TeamTacticalPhase = 'BUILD_UP';
  public awayTacticalPhase: TeamTacticalPhase = 'MID_BLOCK';
  public matchSeconds = 0;
  public readonly SIM_TIME_SCALE = 22;

  public simPlayers: SimPlayer[] = [];
  public ball: SimBall;
  public homeGoals = 0;
  public awayGoals = 0;
  public homeStats: MatchTeamStats = emptyTeamStats();
  public awayStats: MatchTeamStats = emptyTeamStats();
  public events: MatchEvent[] = [];
  public eventRevision = 0;
  public shots: MatchShot[] = [];

  public homeSubsUsed = 0;
  public awaySubsUsed = 0;
  public homeSubWindowsUsed = 0;
  public awaySubWindowsUsed = 0;
  public homeConcussionSubUsed = false;
  public awayConcussionSubUsed = false;
  private homeExtraSubGranted = false;
  private awayExtraSubGranted = false;
  private homeLastSubWindowMinute = -99;
  private awayLastSubWindowMinute = -99;
  public homeBenchIds: string[];
  public awayBenchIds: string[];

  // FIFA Injury Time, Advantage Rule & GK Backpass state
  private firstHalfAddedMins = 2;
  private secondHalfAddedMins = 4;
  private firstHalfAddedAnnounced = false;
  private secondHalfAddedAnnounced = false;
  private advantageState: {
    side: 'home' | 'away';
    timer: number;
    spotX: number;
    spotY: number;
    offenderId: string;
    pendingYellow: boolean;
  } | null = null;
  private lastPassWasDeliberateFoot = false;

  public homeShoutBoost = 1;
  public homeShoutTimer = 0;
  public homeShoutCooldown = 0;
  public awayShoutBoost = 1;
  public awayShoutTimer = 0;
  public goalBanner: { scorer: string; clubName: string; minute: number; timer: number } | null = null;
  public activeVarReview: VARReviewState | null = null;
  public pendingPenalty: {
    attackingSide: 'home' | 'away';
    takerId: string;
    gkId: string;
    timer: number;
    kicked: boolean;
  } | null = null;
  public activeCornerKick: CornerKickState | null = null;
  public activeKickoff: KickoffRoutineState | null = null;
  public activeRestart: RestartState | null = null;
  public setPieceTakerId: string | null = null;
  private frozenClockSeconds: number | null = null;
  public activeOffsideCall: ActiveOffsideCall | null = null;
  public activeSubSwaps: ActiveSubstitutionSwap[] = [];
  public substitutionBoard: SubstitutionBoardState | null = null;
  private subPauseTimer = 0;
  private pendingSubSwapTrigger = false;
  private subBoardSeq = 0;
  private currentStepSpeed = 1;
  private currentStepFastTrack = false;
  private currentStepSkipAnims = false;
  public gkClaimingSide: 'home' | 'away' | null = null;
  private backpassHysteresisTimer = 0;
  public activeScenarioId = 'Fase Terbuka';
  public activeScenarioEn = 'Open Play';
  public highlightHoldTimer = 0;
  public extendedHoldTimer = 0;
  private offsideTrapFlashCooldown = { home: 0, away: 0 };

  public primaryPresserId: { home: string | null; away: string | null } = { home: null, away: null };
  public coverDefenderId: { home: string | null; away: string | null } = { home: null, away: null };

  private lastPossessingSide: 'home' | 'away' | null = null;
  private transitionTimer = 0; // real seconds since last possession turnover
  private lastAiTacticalCheckMin = 48;
  private aiManagerMode: 'BASE' | 'CHASE' | 'PROTECT' = 'BASE';

  // Track pass release offside snapshot for realistic Semi-Automated Offside VAR checks
  private lastPassOffsideSnapshot: {
    receiverId: string;
    attackerX: number;
    attackerY: number;
    defenderX: number;
    defenderY: number;
    marginMeters: number; // > 0 means attacker ahead of last defender
    attackingRight: boolean;
    matchTime: number;
  } | null = null;

  private pendingVarGoalContext: {
    attackingRight: boolean;
    meta: NonNullable<SimBall['shotMeta']>;
    assisterId?: string;
  } | null = null;

  private pendingVarFoulContext: {
    incidentType: 'PENALTY' | 'RED_CARD';
    attackingSide: 'home' | 'away';
    offenderId: string;
    victimId: string;
    awarded: boolean;
    spotX?: number;
    spotY?: number;
    isOutsideBox?: boolean;
    isDogso?: boolean;
  } | null = null;

  // Anti-stuck transient watchdogs (strictly in memory, never saved to IndexedDB)
  private freeBallStallTimer = 0;
  private setPieceWatchdogTimer = 0;
  private lastSetPieceKey: string | null = null;
  private passMissedByIds = new Set<string>();

  private varChecksCount = 0;
  private varRedCardUsed = false;
  public varLog: NonNullable<MatchRecord['varLog']> = [];

  private homePossTicks = 1;
  private awayPossTicks = 1;
  private homeDefActions = 1;
  private awayDefActions = 1;
  private homeOppPassesInDef = 10;
  private awayOppPassesInDef = 10;
  // Tactical Intelligence v2 Event-Tracked Telemetry Accumulators
  private homeFinalThirdPasses = 0;
  private awayFinalThirdPasses = 0;
  private homeDefLineYSum = 0;
  private homeDefLineSamples = 0;
  private awayDefLineYSum = 0;
  private awayDefLineSamples = 0;
  private homePossZoneTicks = { def: 1, mid: 1, att: 1 };
  private awayPossZoneTicks = { def: 1, mid: 1, att: 1 };
  private homePressAttempts = 0;
  private awayPressAttempts = 0;
  private homePressRegains = 0;
  private awayPressRegains = 0;
  private homeTurnovers = { high: 0, mid: 0, low: 0 };
  private awayTurnovers = { high: 0, mid: 0, low: 0 };
  private homeProgressiveCarries = 0;
  private awayProgressiveCarries = 0;
  private homeTransitionShots = 0;
  private awayTransitionShots = 0;
  private homeTransitionXG = 0;
  private awayTransitionXG = 0;
  private homeSetPieceShots = 0;
  private awaySetPieceShots = 0;
  private homeSetPieceXG = 0;
  private awaySetPieceXG = 0;

  private restartTimer = 0;
  private restartSide: 'home' | 'away' = 'home';
  private sampleAccum = 0;
  private zoneGrid: number[][] = Array.from({ length: 8 }, () => Array(12).fill(0));
  private passLinksMap: Record<string, number> = {};
  private homePassDist: PassDistanceBreakdown = {
    shortAttempted: 0,
    shortCompleted: 0,
    mediumAttempted: 0,
    mediumCompleted: 0,
    longAttempted: 0,
    longCompleted: 0,
  };
  private awayPassDist: PassDistanceBreakdown = {
    shortAttempted: 0,
    shortCompleted: 0,
    mediumAttempted: 0,
    mediumCompleted: 0,
    longAttempted: 0,
    longCompleted: 0,
  };
  private homeClearances = 0;
  private awayClearances = 0;
  private momentumBinsAccum: Array<{ homeSum: number; awaySum: number; samples: number }> = Array.from(
    { length: 18 },
    () => ({ homeSum: 0, awaySum: 0, samples: 0 }),
  );
  private onAudio?: (event: MatchAudioEvent) => void;
  private userSide: 'home' | 'away' = 'home';
  private homeStaminaDrainMult = 1.0;
  private awayStaminaDrainMult = 1.0;
  private homeSetPieceBonus = 0; // 0..28 combined Set-Piece Coach + Weekly Periodization bonus
  private awaySetPieceBonus = 0;
  private homeSetPieceDefBonus = 0; // 0..14 defensive set-piece bonus
  private awaySetPieceDefBonus = 0;
  private assistantTacticalRating = 72;
  public autoSubConfig: AutoSubConfig = { ...DEFAULT_AUTO_SUB_CONFIG };
  public assistantAdvice: AssistantAdvice[] = [];
  private dismissedAdviceKeys = new Set<string>();
  private lastAssistantEvalMinute = 0;
  private userYouthSubsMade = 0;

  // Modern FM PC Engine State: Unique Marking Registry, Adaptive Match Flow & Normalized Ratings
  public defensiveMarks: Record<
    'home' | 'away',
    Record<string, { targetId: string; role: 'MARK' | 'COVER' | 'REST_DEFENCE' }>
  > = { home: {}, away: {} };
  private markingRefreshAccum = 0;
  private ratingSyncAccum = 0;
  private lastAdaptiveFlowMinute = 0;
  public matchTempoFactor = 1.0;

  // Live 2D Realism & Atmosphere State
  public weather: MatchWeather = 'NIGHT_FLOODLIGHTS';
  public officials: MatchOfficialsState;
  public activeCelebration: GoalCelebrationState | null = null;
  public activeFreeKick: FreeKickState | null = null;
  public netRipple: GoalNetRippleState | null = null;
  public pitchEffects: PitchFxEffect[] = [];
  public recentInjuryAlert: InjuryAlertBanner | null = null;
  private homeDynamicInjuries = 0;
  private awayDynamicInjuries = 0;
  private lastInjuryCheckMinute = 0;
  private fatigueInjuryCountBySide: { home: number; away: number } = { home: 0, away: 0 };
  private matchInjuriesLog = new Map<
    string,
    {
      playerId: string;
      playerName: string;
      clubId: string;
      severity: 'KNOCK' | 'SEVERE';
      tier?: InjurySeverityTier;
      recoveryDays: number;
      labelId: string;
      labelEn: string;
    }
  >();
  public crowdEnergy = 0; // 0..1 surge during goals & near misses
  public visualClock = 0; // continuous seconds for canvas animations
  private trailSampleAccum = 0;

  // Broadcast Goal Replay Ring Buffer & Playback State
  private replayBuffer: ReplayFrame[] = [];
  private replaySampleAccum = 0;
  private readonly REPLAY_SAMPLE_STEP = 0.04; // 25 fps keyframe ring buffer
  private readonly REPLAY_MAX_BUFFER_FRAMES = 195; // ~7.8s rolling history
  public goalReplays: GoalReplayClip[] = [];
  public autoReplayEnabled = true;
  public activeReplay: {
    clip: GoalReplayClip;
    cursor: number;
    speed: ReplaySpeed;
    manual: boolean;
    pendingKickoffOnExit: boolean;
  } | null = null;
  private pendingReplayGoal: {
    id: string;
    minute: number;
    scoringSide: 'home' | 'away';
    clubName: string;
    clubShortName: string;
    scorerId: string;
    scorerName: string;
    assisterName?: string;
    xG: number;
    flavor?: ShotFlavor;
    scoreAfter: string;
    preFrames: ReplayFrame[];
    tailFrames: ReplayFrame[];
    tailRemaining: number;
  } | null = null;
  private cameraFlashTimer = 0;

  // Unified Pressing Stickiness, Single Loose-Ball Chaser & Highlight Sequence Lock
  private presserLockTimer: { home: number; away: number } = { home: 0, away: 0 };
  private looseBallChaserId: { home: string | null; away: string | null } = { home: null, away: null };
  private highlightAttackingSide: 'home' | 'away' | null = null;

  // Home Crowd Big-Match Atmosphere (+4% composure/pressing edge) & Continental Travel Fatigue
  private hasBigMatchHomeAtmosphere = false;
  private isContinentalAwayTravel = false;

  // Legacy-compatible reference instantiated lazily only if explicitly requested
  private _motionEngine: MatchMotionEngine | null = null;
  public get motionEngine(): MatchMotionEngine {
    if (!this._motionEngine) {
      this._motionEngine = new MatchMotionEngine('CLASSIC');
    }
    return this._motionEngine;
  }
  public oppositionInstructions: Record<string, OppositionInstruction> = {};

  // Transient in-match tactical synergy profiles & 10-man counter resilience (never persisted)
  private homeSynergy!: TacticalMatchupProfile;
  private awaySynergy!: TacticalMatchupProfile;
  private homeCounterResilience = 0;
  private awayCounterResilience = 0;
  private homeRestDays = 5;
  private awayRestDays = 5;
  private homeMedicalMitigationSkill = 10;
  private awayMedicalMitigationSkill = 10;
  private homeTeamCohesion = 72;
  private awayTeamCohesion = 72;

  constructor(
    fixture: Fixture,
    homeClub: Club,
    awayClub: Club,
    allPlayers: Record<string, Player>,
    onAudio?: (event: MatchAudioEvent) => void,
    options?: {
      userSide?: 'home' | 'away';
      userAutoSub?: AutoSubConfig;
      homeStaffBonuses?: ClubStaffBonuses;
      awayStaffBonuses?: ClubStaffBonuses;
      oppositionInstructions?: Record<string, OppositionInstruction>;
      homeRestDays?: number;
      awayRestDays?: number;
      homeTeamCohesion?: number;
      awayTeamCohesion?: number;
    },
  ) {
    this.fixture = fixture;
    this.homeClub = homeClub;
    this.awayClub = awayClub;
    const safeCloneTactics = (raw: TacticsConfig | undefined | null): TacticsConfig => {
      const fallbackTactics: TacticsConfig = {
        formation: '4-2-3-1',
        slots: FORMATIONS['4-2-3-1'].map((tpl, idx) => ({
          slotIndex: idx,
          position: tpl.position,
          x: tpl.x,
          y: tpl.y,
          role: tpl.defaultRole,
          duty: tpl.defaultDuty,
          playerId: null,
          instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
        })),
        benchIds: [],
        teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS },
        familiarity: 65,
      };
      if (!raw) return normalizeTactics(fallbackTactics);
      try {
        return normalizeTactics(JSON.parse(JSON.stringify(raw)));
      } catch {
        return normalizeTactics(raw);
      }
    };
    this.homeTactics = safeCloneTactics(homeClub?.tactics);
    this.awayTactics = safeCloneTactics(awayClub?.tactics);
    this.allPlayers = allPlayers ?? {};
    this.homeBenchIds = Array.isArray(this.homeTactics.benchIds) ? [...this.homeTactics.benchIds] : [];
    this.awayBenchIds = Array.isArray(this.awayTactics.benchIds) ? [...this.awayTactics.benchIds] : [];
    this.onAudio = undefined;

    // Deterministic 5-condition Indonesian atmospheric weather per fixture
    let wHash = fixture.week * 31 + fixture.season * 17;
    for (let i = 0; i < fixture.id.length; i++) {
      wHash = (wHash * 33 + fixture.id.charCodeAt(i)) % 997;
    }
    const wRoll = wHash % 10;
    this.weather =
      wRoll < 3
        ? 'NIGHT_FLOODLIGHTS'
        : wRoll < 5
        ? 'CLEAR_DAY'
        : wRoll < 7
        ? 'TROPICAL_RAIN'
        : wRoll < 9
        ? 'HUMID_DUSK'
        : 'HEAVY_WIND';

    this.officials = {
      referee: {
        x: PITCH_W * 0.46,
        y: PITCH_H * 0.42,
        vx: 0,
        vy: 0,
        facing: 0,
        whistleTimer: 0,
        pointAngle: 0,
        pointTimer: 0,
        pointReason: undefined,
        cardPopup: null,
      },
      topAssistant: { x: PITCH_W * 0.72, y: -1.5, flagTimer: 0 },
      bottomAssistant: { x: PITCH_W * 0.28, y: PITCH_H + 1.5, flagTimer: 0 },
    };

    if (options?.userSide) this.userSide = options.userSide;

    // Feed AI World Manager's tacticalStyle & tendencies into opposing AI match setup
    // plus subtle opponent-strength adaptation that preserves manager identity.
    const estimateMatchSideStrength = (club: Club, tactics: TacticsConfig, isHome: boolean): number => {
      const slotPlayers = (tactics?.slots ?? [])
        .map((s) => (s.playerId ? allPlayers[s.playerId] : undefined))
        .filter((p): p is Player => Boolean(p));
      const baseCa =
        slotPlayers.length > 0
          ? slotPlayers.reduce((sum, p) => sum + safeFinite(p.ca, 60), 0) / slotPlayers.length
          : clamp(safeFinite(club?.reputation, 50) * 0.7, 20, 95);
      const avgMorale =
        slotPlayers.length > 0
          ? slotPlayers.reduce((sum, p) => sum + safeFinite(p.morale, 70), 0) / slotPlayers.length
          : 70;
      const fam = safeFinite(tactics?.familiarity, 70);
      const homeAdv = isHome && fixture?.cupRound !== 'FINAL' ? 3.4 : 0;
      return clamp(baseCa * 0.85 + avgMorale * 0.12 + fam * 0.05 + homeAdv, 20, 120);
    };

    const shiftMentality = (m: Mentality, delta: -1 | 0 | 1): Mentality => {
      const ladder: Mentality[] = ['Very Defensive', 'Defensive', 'Balanced', 'Positive', 'Attacking'];
      const idx = ladder.indexOf(m);
      if (idx === -1) return m;
      return ladder[clamp(idx + delta, 0, ladder.length - 1)];
    };
    const shiftLine = (
      line: 'Low' | 'Standard' | 'High',
      delta: -1 | 0 | 1,
    ): 'Low' | 'Standard' | 'High' => {
      const ladder: Array<'Low' | 'Standard' | 'High'> = ['Low', 'Standard', 'High'];
      const idx = ladder.indexOf(line);
      if (idx === -1) return line;
      return ladder[clamp(idx + delta, 0, ladder.length - 1)];
    };
    const shiftPress = (
      p: 'Low' | 'Standard' | 'High' | 'Urgent',
      delta: -1 | 0 | 1,
    ): 'Low' | 'Standard' | 'High' | 'Urgent' => {
      const ladder: Array<'Low' | 'Standard' | 'High' | 'Urgent'> = ['Low', 'Standard', 'High', 'Urgent'];
      const idx = ladder.indexOf(p);
      if (idx === -1) return p;
      return ladder[clamp(idx + delta, 0, ladder.length - 1)];
    };

    const homeEstStr = estimateMatchSideStrength(homeClub, this.homeTactics, true);
    const awayEstStr = estimateMatchSideStrength(awayClub, this.awayTactics, false);

    const applyAiManagerIdentity = (side: 'home' | 'away') => {
      if (options?.userSide && options.userSide === side) return;
      const club = side === 'home' ? homeClub : awayClub;
      const coach = club.headCoach;
      if (!coach) return;
      const targetTactics = side === 'home' ? this.homeTactics : this.awayTactics;
      const styleOverrides = buildManagerTacticalInstructions(
        coach.tacticalStyle,
        coach.attackingTendency,
        coach.pressingIntensity,
      );
      const nextTi = {
        ...targetTactics.teamInstructions,
        ...styleOverrides,
      };
      const adapt = computeOpponentTacticalAdaptation(
        side === 'home' ? homeEstStr : awayEstStr,
        side === 'home' ? awayEstStr : homeEstStr,
        side === 'home',
        coach.tacticalStyle,
      );
      if (adapt.role !== 'EVEN') {
        if (adapt.mentalityShift !== 0) {
          nextTi.mentality = shiftMentality(nextTi.mentality, adapt.mentalityShift);
        }
        if (adapt.lineShift !== 0) {
          nextTi.defensiveLine = shiftLine(nextTi.defensiveLine, adapt.lineShift);
        }
        if (adapt.pressShift !== 0) {
          nextTi.pressing = shiftPress(nextTi.pressing, adapt.pressShift);
        }
        if (adapt.preferCounter) {
          nextTi.counterAttack = true;
        }
        if (adapt.preferPossession) {
          nextTi.regroup = false;
        }
      }
      targetTactics.teamInstructions = nextTi;
    };
    applyAiManagerIdentity('home');
    applyAiManagerIdentity('away');

    if (options?.userAutoSub) {
      this.autoSubConfig = { ...DEFAULT_AUTO_SUB_CONFIG, ...options.userAutoSub };
    } else {
      const userClub = this.userSide === 'home' ? homeClub : awayClub;
      this.autoSubConfig = { ...DEFAULT_AUTO_SUB_CONFIG, ...(userClub.autoSub ?? {}) };
    }
    if (options?.homeStaffBonuses) {
      this.homeStaminaDrainMult = options.homeStaffBonuses.matchStaminaDrainMult;
      const homeTrainImpact = computeTrainingPlanImpact(
        homeClub.weeklyTrainingSlots,
        homeClub.unitTrainingPlan,
        options.homeStaffBonuses,
      );
      this.homeSetPieceBonus =
        (options.homeStaffBonuses.setPieceAttackBonus ?? 0) + homeTrainImpact.setPieceMatchBonus;
      this.homeSetPieceDefBonus = options.homeStaffBonuses.setPieceDefenseBonus ?? 0;
    }
    if (options?.awayStaffBonuses) {
      this.awayStaminaDrainMult = options.awayStaffBonuses.matchStaminaDrainMult;
      const awayTrainImpact = computeTrainingPlanImpact(
        awayClub.weeklyTrainingSlots,
        awayClub.unitTrainingPlan,
        options.awayStaffBonuses,
      );
      this.awaySetPieceBonus =
        (options.awayStaffBonuses.setPieceAttackBonus ?? 0) + awayTrainImpact.setPieceMatchBonus;
      this.awaySetPieceDefBonus = options.awayStaffBonuses.setPieceDefenseBonus ?? 0;
    }
    if (options?.oppositionInstructions) {
      this.oppositionInstructions = { ...options.oppositionInstructions };
    }
    const userBonuses = this.userSide === 'home' ? options?.homeStaffBonuses : options?.awayStaffBonuses;
    if (userBonuses) {
      this.assistantTacticalRating = userBonuses.assistantTacticalRating;
    }
    this.homeRestDays = options?.homeRestDays ?? 5;
    this.awayRestDays = options?.awayRestDays ?? 5;
    this.homeMedicalMitigationSkill = clamp(
      Math.round(
        10 +
          (options?.homeStaffBonuses?.injuryHealExtraDays ?? 1) * 1.2 +
          (options?.homeStaffBonuses?.fitnessRecoveryBonus ?? 3) * 0.3,
      ),
      8,
      20,
    );
    this.awayMedicalMitigationSkill = clamp(
      Math.round(
        10 +
          (options?.awayStaffBonuses?.injuryHealExtraDays ?? 1) * 1.2 +
          (options?.awayStaffBonuses?.fitnessRecoveryBonus ?? 3) * 0.3,
      ),
      8,
      20,
    );
    const calcSlotAvgMorale = (slots: Array<{ playerId: string | null }>): number => {
      let sum = 0;
      let count = 0;
      for (const sl of slots) {
        if (!sl.playerId) continue;
        const pl = allPlayers[sl.playerId];
        if (pl) {
          sum += pl.morale ?? 72;
          count++;
        }
      }
      return count > 0 ? sum / count : 72;
    };
    const homeAvgMorale = calcSlotAvgMorale(this.homeTactics.slots);
    const awayAvgMorale = calcSlotAvgMorale(this.awayTactics.slots);
    this.homeTeamCohesion = clamp(
      Math.round(
        options?.homeTeamCohesion ??
          (this.homeTactics.familiarity ?? 70) * 0.55 + homeAvgMorale * 0.45,
      ),
      25,
      99,
    );
    this.awayTeamCohesion = clamp(
      Math.round(
        options?.awayTeamCohesion ??
          (this.awayTactics.familiarity ?? 70) * 0.55 + awayAvgMorale * 0.45,
      ),
      25,
      99,
    );

    // Home Crowd & Big-Match Pressure + Continental Travel Fatigue calibration
    const isContinentalCup = Boolean(
      fixture.cupId &&
        (fixture.cupId === 'EURO_CHAMPIONS' ||
          fixture.cupId === 'EURO_CONTINENTAL' ||
          fixture.cupId === 'ACL_ELITE' ||
          fixture.cupId === 'ACL_TWO' ||
          fixture.cupId === 'CLUB_WORLD_CUP' ||
          fixture.cupId === 'ASIA_CUP' ||
          fixture.cupId === 'FIFA_WORLD_CUP'),
    );
    const isKnockoutRound = Boolean(
      fixture.cupRound &&
        (fixture.cupRound === 'KNOCKOUT_PLAYOFF' ||
          fixture.cupRound === 'R32' ||
          fixture.cupRound === 'R16' ||
          fixture.cupRound === 'QF' ||
          fixture.cupRound === 'SF' ||
          fixture.cupRound === 'FINAL'),
    );
    const homeCap = homeClub?.finances?.stadiumCapacity ?? 20000;
    const homeRep = safeFinite(homeClub?.reputation, 50);
    const awayRep = safeFinite(awayClub?.reputation, 50);
    const isPackedStadium = homeCap >= 25000 || homeRep >= 68;
    const isBigDomesticClash = homeCap >= 32000 && Math.abs(homeRep - awayRep) <= 12;
    this.hasBigMatchHomeAtmosphere =
      (isContinentalCup && (isKnockoutRound || isPackedStadium)) || isBigDomesticClash;
    this.isContinentalAwayTravel = Boolean(
      isContinentalCup &&
        homeClub.nationId &&
        awayClub.nationId &&
        homeClub.nationId !== awayClub.nationId,
    );
    if (this.isContinentalAwayTravel) {
      // Long-haul continental away travel adds subtle +6% stamina drain
      this.awayStaminaDrainMult = Number((this.awayStaminaDrainMult * 1.06).toFixed(3));
    }

    this.ball = {
      x: PITCH_W / 2,
      y: PITCH_H / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      curveX: 0,
      curveY: 0,
      spinAngle: 0,
      dribblePhase: 0,
      trail: [],
      ownerId: null,
      lastTouchClubId: null,
      lastTouchPlayerId: null,
      prevTouchPlayerId: null,
      prevTouchClubId: null,
      shotInFlight: false,
      passTargetId: null,
      passFromId: null,
      gkInHands: false,
      gkHoldTimer: 0,
      gkProtectedReleaseTimer: 0,
      gkReleaseSide: null,
    };

    this.homeLinkSummary = computeTacticalLinkSummaryFromTactics(this.homeTactics, this.allPlayers);
    this.awayLinkSummary = computeTacticalLinkSummaryFromTactics(this.awayTactics, this.allPlayers);
    this.spawnPlayers();
    this.refreshTacticalSynergies();
    this.resetKickoffPositions('home');
  }

  private refreshTacticalSynergies() {
    this.homeSynergy = analyzeTacticalSynergiesAndRisks(
      this.homeTactics,
      this.allPlayers,
      this.homeClub,
      this.awayClub,
      this.awayTactics,
    );
    this.awaySynergy = analyzeTacticalSynergiesAndRisks(
      this.awayTactics,
      this.allPlayers,
      this.awayClub,
      this.homeClub,
      this.homeTactics,
    );

    const computeCounterResilience = (side: 'home' | 'away'): number => {
      const activeOutfield = this.simPlayers.filter(
        (p) => p.side === side && !p.redCard && p.position !== 'GK',
      );
      // 10-man resilience activates when reduced to 9 outfield players (10 men total) with defensive/counter shape
      if (activeOutfield.length !== 9) return 0;
      const ti = (side === 'home' ? this.homeTactics : this.awayTactics).teamInstructions;
      const defensiveOrCounter =
        ti.mentality === 'Defensive' ||
        ti.mentality === 'Very Defensive' ||
        ti.defensiveLine === 'Low' ||
        Boolean(ti.counterAttack);
      if (!defensiveOrCounter) return 0;
      const defenders = activeOutfield.filter(
        (p) => p.position === 'CB' || p.position === 'LB' || p.position === 'RB' || p.position === 'DM',
      );
      const avgDet =
        defenders.length > 0
          ? defenders.reduce((s, d) => s + d.determination, 0) / defenders.length
          : 10;
      const hasFastOutlet = activeOutfield.some(
        (p) => (p.position === 'ST' || p.position === 'LW' || p.position === 'RW') && p.pace >= 15,
      );
      const detBonus = avgDet >= 14 ? 0.14 : avgDet >= 12 ? 0.08 : 0.04;
      return clamp(detBonus + (hasFastOutlet ? 0.08 : 0), 0, 0.22);
    };

    this.homeCounterResilience = computeCounterResilience('home');
    this.awayCounterResilience = computeCounterResilience('away');
  }

  private refreshTacticalLinks(side: 'home' | 'away') {
    const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const summary = computeTacticalLinkSummaryFromTactics(tactics, this.allPlayers);
    if (side === 'home') this.homeLinkSummary = summary;
    else this.awayLinkSummary = summary;
    this.refreshTacticalSynergies();
  }

  private getPairLinkStrength(side: 'home' | 'away', idA: string, idB: string) {
    const summary = side === 'home' ? this.homeLinkSummary : this.awayLinkSummary;
    return summary.pairMap[getTacticalPairKey(idA, idB)] ?? null;
  }

  private createSimPlayer(
    playerId: string | null,
    club: Club,
    side: 'home' | 'away',
    slot: TacticsConfig['slots'][number],
  ): SimPlayer {
    const p = playerId ? this.allPlayers[playerId] : undefined;
    const fallbackName = `${club?.shortName ?? 'CLB'} #${(slot?.slotIndex ?? 0) + 1}`;
    const attrs = p?.attributes;
    const safeAttr = (val: unknown, fb = 11): number =>
      typeof val === 'number' && Number.isFinite(val) ? clamp(val, 1, 20) : fb;
    const safePos = p?.position ?? slot?.position ?? 'CM';
    const safeSecondary = Array.isArray(p?.secondaryPositions) ? p.secondaryPositions : [];
    const safeFitness =
      p && typeof p.fitness === 'number' && Number.isFinite(p.fitness) ? p.fitness : 95;
    const safeInjuryDays =
      p && typeof p.injuryDays === 'number' && Number.isFinite(p.injuryDays) ? Math.max(0, p.injuryDays) : 0;
    const sideTactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const roleIntel = p && attrs
      ? evaluatePlayerRoleIntelligence(
          { ...p, position: safePos, secondaryPositions: safeSecondary },
          slot.role,
          slot.position,
          sideTactics.teamInstructions,
        )
      : null;
    const baseSuit = p ? getPositionSuitability(safePos, safeSecondary, slot.position) : 0.7;
    // Blend strict role intelligence into live simulation suitability (poor role fit has real impact!)
    const suit = roleIntel
      ? clamp(baseSuit * 0.55 + (roleIntel.overallSuitability / 100) * 0.45, 0.35, 1.05)
      : baseSuit;

    // Seed pre-match niggles / unresolved knocks for low-fitness or recently injured players
    let injurySeverity: PlayerInjurySeverity = 'NONE';
    let injuryHealth = 100;
    let injuryLabelId: string | undefined;
    let injuryLabelEn: string | undefined;
    let injuryRecoveryDays = 0;
    if (p) {
      if (safeInjuryDays > 0) {
        injurySeverity = 'KNOCK';
        injuryHealth = clamp(Math.round(54 - Math.min(12, safeInjuryDays)), 42, 60);
        injuryLabelId = p.recentInjuryNameId ?? 'Cedera Belum Pulih';
        injuryLabelEn = p.recentInjuryNameEn ?? 'Unresolved Knock';
        injuryRecoveryDays = safeInjuryDays;
      } else if (safeFitness < 72 || Boolean(p.recentInjuryNameEn)) {
        injurySeverity = 'NIGGLE';
        injuryHealth = clamp(Math.round(safeFitness + 5), 66, 82);
        injuryLabelId = p.recentInjuryNameId ?? 'Ketegangan Otot Ringan';
        injuryLabelEn = p.recentInjuryNameEn ?? 'Pre-Match Niggle';
      }
    }

    const rawPositioning = safeAttr(attrs?.positioning, 11);
    const rawDecisions = safeAttr(attrs?.decisions, 11);
    const familiarity = evaluatePositionalFamiliarity(
      p ? { ...p, position: safePos, secondaryPositions: safeSecondary } : undefined,
      slot.position,
    );
    const scaledPositioning = clamp(Number((rawPositioning * familiarity.scale).toFixed(2)), 1, 20);
    const scaledDecisions = clamp(Number((rawDecisions * familiarity.scale).toFixed(2)), 1, 20);

    return {
      id: p ? p.id : `ghost_${side}_${slot.slotIndex}`,
      clubId: club.id,
      side,
      name: p?.name ? p.name : fallbackName,
      shirtNumber:
        p &&
        typeof p.shirtNumber === 'number' &&
        Number.isFinite(p.shirtNumber) &&
        Math.trunc(p.shirtNumber) >= 1 &&
        Math.trunc(p.shirtNumber) <= 99
          ? Math.trunc(p.shirtNumber)
          : slot.slotIndex + 1,
      position: slot.position,
      slotIndex: slot.slotIndex,
      baseX: safeFinite(slot.x, 50),
      baseY: safeFinite(slot.y, 50),
      role: slot.role,
      duty: slot.duty,
      instructions: { ...(slot.instructions ?? {
        shootMore: false,
        dribbleMore: false,
        passDirect: false,
        pressMore: false,
        stayWider: false,
        cutInside: false,
        markTighter: false,
        holdPosition: false,
        roamFromPosition: false,
      }) },
      suitability: suit,
      x: PITCH_W / 2,
      y: PITCH_H / 2,
      vx: 0,
      vy: 0,
      facing: side === 'home' ? 0 : Math.PI,
      intent: 'HOLD_SHAPE',
      targetX: PITCH_W / 2,
      targetY: PITCH_H / 2,
      oneTwoTimer: 0,
      kickPulse: 0,
      slideTimer: 0,
      slideDirX: 0,
      slideDirY: 0,
      diveTimer: 0,
      diveDirY: 0,
      diveReach: 0,
      jumpTimer: 0,
      feintTimer: 0,
      visionPulseTimer: 0,
      blockTimer: 0,
      roleTrail: [],
      celebrating: false,
      setPiecePose: 'NONE',
      stamina: p
        ? clamp(safeFitness - (side === 'away' && this.isContinentalAwayTravel ? 2 : 0), 63, 100)
        : 85,
      injurySeverity,
      injuryHealth,
      injuryLabelId,
      injuryLabelEn,
      injuryRecoveryDays,
      injuryCooldown: 0,
      stridePhase: 0,
      strideAmplitude: 0,
      bodyLean: 0,
      liftZ: 0,
      gkReadyBias: 0,
      pace: safeAttr(attrs?.pace, 11),
      accel: safeAttr(attrs?.acceleration, 11),
      passing: safeAttr(attrs?.passing, 11),
      finishing: safeAttr(attrs?.finishing, 10),
      dribbling: safeAttr(attrs?.dribbling, 11),
      tackling: safeAttr(attrs?.tackling, 11),
      vision: safeAttr(attrs?.vision, 11),
      composure: safeAttr(attrs?.composure, 11),
      positioning: scaledPositioning,
      basePositioning: rawPositioning,
      offTheBall: safeAttr(attrs?.offTheBall, 11),
      workRate: safeAttr(attrs?.workRate, 11),
      reflexes: safeAttr(attrs?.reflexes, 11),
      handling: safeAttr(attrs?.handling, 11),
      longShots: safeAttr(attrs?.longShots, 10),
      crossing: safeAttr(attrs?.crossing, 10),
      firstTouch: safeAttr(attrs?.firstTouch, 11),
      decisions: scaledDecisions,
      baseDecisions: rawDecisions,
      positionalFamiliarityTier: familiarity.tier,
      positionalFamiliarityScale: familiarity.scale,
      determination: safeAttr(attrs?.determination, 11),
      strength: safeAttr(attrs?.strength, 11),
      agility: safeAttr(attrs?.agility, 11),
      aerial: safeAttr(attrs?.aerial, 10),
      distribution: safeAttr(attrs?.distribution, 10),
      staminaAttr: safeAttr(attrs?.stamina, 11),
      ca: p && typeof p.ca === 'number' && Number.isFinite(p.ca) ? clamp(p.ca, 20, 99) : 52,
      yellowCard: false,
      yellowCardsCount: 0,
      redCard: false,
      traits: Array.isArray(p?.traits) ? [...p.traits] : [],
      goals: 0,
      assists: 0,
      shots: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      tacklesWon: 0,
      xG: 0,
      xA: 0,
      npxG: 0,
      shotsOnTarget: 0,
      dribblesCompleted: 0,
      dribblesAttempted: 0,
      chancesCreated: 0,
      openPlayKeyPasses: 0,
      keyTackles: 0,
      interceptions: 0,
      foulsCommitted: 0,
      saves: 0,
      penaltySaves: 0,
      goalsConceded: 0,
      missedBigChances: 0,
      blocks: 0,
      clearances: 0,
      heatGrid: Array.from({ length: 6 }, () => Array(8).fill(0)),
      hmAll: { grid: new Uint16Array(216), samples: 0, sumX: 0, sumY: 0 },
      hmFirstHalf: { grid: new Uint16Array(216), samples: 0, sumX: 0, sumY: 0 },
      hmSecondHalf: { grid: new Uint16Array(216), samples: 0, sumX: 0, sumY: 0 },
      hmAttacking: { grid: new Uint16Array(216), samples: 0, sumX: 0, sumY: 0 },
      hmDefending: { grid: new Uint16Array(216), samples: 0, sumX: 0, sumY: 0 },
      rating: 6.5,
      minutesPlayed: 0,
      posSumX: 0,
      posSumY: 0,
      posSamples: 0,
      actionCooldown: 0,
      roleFitAtKickoff: roleIntel ? roleIntel.overallSuitability : 68,
      roleEffectivenessMult: roleIntel ? roleIntel.matchEffectivenessMultiplier : 0.96,
      progressiveCarries: 0,
      progressivePasses: 0,
      pressRegains: 0,
      turnoversLost: 0,
      superSubActive: false,
      firstHalfYellow: false,
      aggression: getPlayerAggression(p),
      anticipation: getPlayerAnticipation(p),
      teamwork: getPlayerTeamwork(p),
      setPieceRating: getPlayerSetPieceSpecialistScore(p),
      balance: clamp(
        Math.round(safeAttr(attrs?.agility, 11) * 0.55 + safeAttr(attrs?.strength, 11) * 0.45),
        1,
        20,
      ),
      preferredFoot: p?.preferredFoot ?? 'Right',
    };
  }

  private spawnPlayers() {
    this.simPlayers = [];
    this.homeTactics.slots.forEach((slot) => {
      this.simPlayers.push(this.createSimPlayer(slot.playerId, this.homeClub, 'home', slot));
    });
    this.awayTactics.slots.forEach((slot) => {
      this.simPlayers.push(this.createSimPlayer(slot.playerId, this.awayClub, 'away', slot));
    });
  }

  private getKickoffAnchor(p: SimPlayer): { x: number; y: number } {
    if (p.side === 'home') {
      return {
        x: (p.baseY / 100) * (PITCH_W * 0.48) + 2,
        y: (p.baseX / 100) * PITCH_H,
      };
    }
    return {
      x: PITCH_W - ((p.baseY / 100) * (PITCH_W * 0.48) + 2),
      y: ((100 - p.baseX) / 100) * PITCH_H,
    };
  }

  private resetKickoffPositions(kickoffSide: 'home' | 'away') {
    this.setPieceTakerId = null;
    if (this.frozenClockSeconds !== null) {
      this.matchSeconds = this.frozenClockSeconds;
      this.frozenClockSeconds = null;
    }
    const centerX = PITCH_W / 2;
    const centerY = PITCH_H / 2;

    this.simPlayers.forEach((p) => {
      const a = this.getKickoffAnchor(p);
      let x = a.x;
      let y = a.y;

      // Enforce FIFA kickoff rules: every non-taker stays on own half, and opponents strictly outside 9.15m circle
      if (p.side === 'home') {
        x = Math.min(x, centerX - 1.8);
      } else {
        x = Math.max(x, centerX + 1.8);
      }

      const dCenter = dist(x, y, centerX, centerY);
      const minCircleClearance = p.side === kickoffSide ? 5.2 : 10.2;
      if (dCenter < minCircleClearance) {
        const ang = Math.atan2(y - centerY, x - centerX);
        const safeCos = p.side === 'home' ? -Math.abs(Math.cos(ang) || 0.7) : Math.abs(Math.cos(ang) || 0.7);
        x = clamp(centerX + safeCos * minCircleClearance, 3, PITCH_W - 3);
        y = clamp(centerY + Math.sin(ang) * minCircleClearance, 5, PITCH_H - 5);
      }

      p.x = x;
      p.y = y;
      p.targetX = x;
      p.targetY = y;
      p.vx = 0;
      p.vy = 0;
      p.facing = p.side === 'home' ? 0 : Math.PI;
      p.intent = 'HOLD_SHAPE';
      p.oneTwoTimer = 0;
      p.kickPulse = 0;
      p.slideTimer = 0;
      p.diveTimer = 0;
      p.diveReach = 0;
      p.celebrating = false;
      p.setPiecePose = 'NONE';
      p.stridePhase = 0;
      p.strideAmplitude = 0;
      p.bodyLean = 0;
      p.liftZ = 0;
      p.gkReadyBias = 0;
      p.actionCooldown = 0.2;
    });

    this.activeCelebration = null;
    this.activeFreeKick = null;
    this.activeCornerKick = null;
    this.activeRestart = null;
    this.gkClaimingSide = null;
    this.presserLockTimer = { home: 0, away: 0 };
    this.looseBallChaserId = { home: null, away: null };
    this.highlightAttackingSide = null;
    this.ball.gkInHands = false;
    this.ball.gkHoldTimer = 0;
    this.ball.gkProtectedReleaseTimer = 0;
    this.ball.gkReleaseSide = null;
    this.ball.turnoverProtectionTimer = 0;
    this.officials.referee.x = PITCH_W * 0.46;
    this.officials.referee.y = PITCH_H * 0.42;
    this.officials.referee.vx = 0;
    this.officials.referee.vy = 0;

    // FIFA 1-Player Kickoff: Only 1 striker stands at the center spot!
    const taker =
      this.simPlayers.find((p) => p.side === kickoffSide && !p.redCard && p.position === 'ST') ??
      this.simPlayers.find((p) => p.side === kickoffSide && !p.redCard && p.position !== 'GK');

    const kickDir = kickoffSide === 'home' ? 1 : -1;
    const club = kickoffSide === 'home' ? this.homeClub : this.awayClub;
    const routine: KickoffRoutine = club.setPieceTakers?.kickoffRoutine ?? 'SHORT_BUILDUP';

    // Pivot receiver behind the center circle (DM or CM)
    const pivot =
      this.simPlayers
        .filter((p) => p.side === kickoffSide && !p.redCard && p.id !== taker?.id && (p.position === 'DM' || p.position === 'CM'))
        .sort((a, b) => dist(a.x, a.y, centerX - kickDir * 9, centerY) - dist(b.x, b.y, centerX - kickDir * 9, centerY))[0] ??
      this.simPlayers.find((p) => p.side === kickoffSide && !p.redCard && p.id !== taker?.id && p.position !== 'GK') ??
      null;

    // Wide or forward runner for DIRECT_LONG or WING_OVERLOAD kickoff scripts
    const runner =
      this.simPlayers
        .filter(
          (p) =>
            p.side === kickoffSide &&
            !p.redCard &&
            p.id !== taker?.id &&
            p.id !== pivot?.id &&
            (p.position === 'LW' || p.position === 'RW' || p.position === 'ST' || p.position === 'LB' || p.position === 'RB'),
        )
        .sort((a, b) => b.pace - a.pace)[0] ?? null;

    if (pivot) {
      pivot.x = centerX - kickDir * 9.5;
      pivot.y = centerY + (Math.random() < 0.5 ? -3.2 : 3.2);
      pivot.targetX = pivot.x;
      pivot.targetY = pivot.y;
    }

    if (taker) {
      taker.x = centerX - kickDir * 0.9;
      taker.y = centerY;
      taker.targetX = taker.x;
      taker.targetY = taker.y;
      taker.facing = kickoffSide === 'home' ? 0 : Math.PI;
      this.ball.ownerId = taker.id;
      this.ball.lastTouchClubId = taker.clubId;
      this.ball.lastTouchPlayerId = taker.id;
      this.activeKickoff = {
        kickoffSide,
        routine,
        takerId: taker.id,
        pivotId: pivot?.id ?? null,
        runnerId: runner?.id ?? null,
        timer: 0.55,
        phase: 'READY',
      };
    } else {
      this.ball.ownerId = null;
      this.activeKickoff = null;
    }

    this.ball.x = centerX;
    this.ball.y = centerY;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.curveX = 0;
    this.ball.curveY = 0;
    this.ball.trail = [];
    this.ball.shotInFlight = false;
    this.ball.shotMeta = undefined;
    this.ball.passTargetId = null;
    this.ball.passFromId = null;
    this.lastPossessingSide = kickoffSide;
    this.transitionTimer = 99;
  }

  public startMatch() {
    if (this.phase !== 'PRE_MATCH') return;
    this.phase = 'FIRST_HALF';
    this.onAudio?.('kickoff');
    this.pushEvent({
      type: 'KickOff',
      textId: `Kick-off! ${this.homeClub.name} menjamu ${this.awayClub.name} di ${this.homeClub.stadium}.`,
      textEn: `Kick-off! ${this.homeClub.name} host ${this.awayClub.name} at ${this.homeClub.stadium}.`,
    });
  }

  public startSecondHalf() {
    if (this.phase !== 'HALF_TIME') return;
    this.activeReplay = null;
    this.activeVarReview = null;
    this.activeOffsideCall = null;
    this.goalBanner = null;
    this.activeSubSwaps = [];
    this.substitutionBoard = null;
    this.subPauseTimer = 0;
    this.pendingSubSwapTrigger = false;
    this.matchSeconds = 2700;
    this.phase = 'SECOND_HALF';
    this.resetKickoffPositions('away');
    this.onAudio?.('kickoff');
    this.pushEvent({
      type: 'KickOff',
      textId: 'Babak kedua dimulai!',
      textEn: 'Second half is underway!',
    });
  }

  private applyLivePositionalScaling(sim: SimPlayer, slotPos: Position) {
    const rawPlayer = this.allPlayers[sim.id];
    const { tier, scale } = evaluatePositionalFamiliarity(rawPlayer, slotPos);
    sim.positionalFamiliarityTier = tier;
    sim.positionalFamiliarityScale = scale;
    sim.positioning = clamp(Number((sim.basePositioning * scale).toFixed(2)), 1, 20);
    sim.decisions = clamp(Number((sim.baseDecisions * scale).toFixed(2)), 1, 20);
  }

  public swapOnPitchPlayers(side: 'home' | 'away', playerAId: string, playerBId: string): boolean {
    if (playerAId === playerBId) return false;
    const pA = this.simPlayers.find((p) => p.side === side && p.id === playerAId && !p.redCard);
    const pB = this.simPlayers.find((p) => p.side === side && p.id === playerBId && !p.redCard);
    if (!pA || !pB) return false;

    const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const slotA = tactics.slots[pA.slotIndex];
    const slotB = tactics.slots[pB.slotIndex];
    if (!slotA || !slotB) return false;

    slotA.playerId = pB.id;
    slotB.playerId = pA.id;

    const prevSlotAIdx = pA.slotIndex;
    const prevSlotBIdx = pB.slotIndex;
    pA.slotIndex = prevSlotBIdx;
    pB.slotIndex = prevSlotAIdx;

    const syncPlayerToSlot = (sim: SimPlayer, slot: typeof slotA) => {
      sim.baseX = slot.x;
      sim.baseY = slot.y;
      sim.position = slot.position;
      sim.role = slot.role;
      sim.duty = slot.duty;
      sim.instructions = { ...slot.instructions };
      this.applyLivePositionalScaling(sim, slot.position);
      const raw = this.allPlayers[sim.id];
      if (raw) {
        const reval = evaluatePlayerRoleIntelligence(
          raw,
          slot.role,
          slot.position,
          tactics.teamInstructions,
          sim.stamina,
        );
        sim.roleFitAtKickoff = reval.overallSuitability;
        sim.roleEffectivenessMult = reval.matchEffectivenessMultiplier;
        sim.suitability = clamp(
          getPositionSuitability(raw.position, raw.secondaryPositions, slot.position) * 0.55 +
            (reval.overallSuitability / 100) * 0.45,
          0.35,
          1.05,
        );
      }
    };

    syncPlayerToSlot(pA, slotB);
    syncPlayerToSlot(pB, slotA);
    this.refreshTacticalLinks(side);

    const club = side === 'home' ? this.homeClub : this.awayClub;
    this.pushEvent({
      type: 'Tactic',
      clubId: club.id,
      textId: `Tukar Posisi ${club.shortName}: ${pA.name} (${pA.position}) ↔ ${pB.name} (${pB.position}).`,
      textEn: `${club.shortName} Position Swap: ${pA.name} (${pA.position}) ↔ ${pB.name} (${pB.position}).`,
    });
    return true;
  }

  public updateSideTactics(side: 'home' | 'away', newTactics: TacticsConfig) {
    const prevTactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const prevFormation = prevTactics.formation;
    const prevMentality = prevTactics.teamInstructions.mentality;
    const normalized = normalizeTactics(JSON.parse(JSON.stringify(newTactics)));
    if (side === 'home') {
      this.homeTactics = normalized;
    } else {
      this.awayTactics = normalized;
    }
    const slots = side === 'home' ? this.homeTactics.slots : this.awayTactics.slots;
    this.simPlayers
      .filter((p) => p.side === side)
      .forEach((p) => {
        const slot = slots.find((s) => s.playerId === p.id) ?? slots[p.slotIndex];
        if (slot) {
          p.slotIndex = slot.slotIndex;
          p.baseX = slot.x;
          p.baseY = slot.y;
          p.position = slot.position;
          p.role = slot.role;
          p.duty = slot.duty;
          p.instructions = { ...slot.instructions };
          this.applyLivePositionalScaling(p, slot.position);
          const rawPlayer = this.allPlayers[p.id];
          if (rawPlayer) {
            const reval = evaluatePlayerRoleIntelligence(
              rawPlayer,
              slot.role,
              slot.position,
              normalized.teamInstructions,
              p.stamina,
            );
            p.roleFitAtKickoff = reval.overallSuitability;
            p.roleEffectivenessMult = reval.matchEffectivenessMultiplier;
            p.suitability = clamp(
              getPositionSuitability(rawPlayer.position, rawPlayer.secondaryPositions, slot.position) * 0.55 +
                (reval.overallSuitability / 100) * 0.45,
              0.35,
              1.05,
            );
          }
        }
      });
    this.refreshTacticalLinks(side);

    const club = side === 'home' ? this.homeClub : this.awayClub;
    const nextFormation = normalized.formation;
    const nextMentality = normalized.teamInstructions.mentality;
    const formChanged = prevFormation !== nextFormation;
    this.pushEvent({
      type: 'Tactic',
      clubId: club.id,
      textId: `${club.name} mengubah pendekatan taktik (${formChanged ? `${prevFormation} → ${nextFormation}, ` : ''}${nextMentality}).`,
      textEn: `${club.name} adjust tactical approach (${formChanged ? `${prevFormation} → ${nextFormation}, ` : ''}${nextMentality}).`,
      tacticalShift: {
        source: 'USER_TACTICS',
        clubId: club.id,
        side,
        mode:
          nextMentality === 'Attacking' || nextMentality === 'Positive'
            ? 'CHASE'
            : nextMentality === 'Very Defensive' || nextMentality === 'Defensive'
            ? 'PROTECT'
            : 'CUSTOM',
        fromFormation: prevFormation,
        toFormation: nextFormation,
        fromMentality: prevMentality,
        toMentality: nextMentality,
        triggerId: formChanged
          ? `Perubahan formasi ${prevFormation} → ${nextFormation} & mentalitas ${nextMentality}`
          : `Instruksi manajer: mentalitas ${prevMentality} → ${nextMentality}`,
        triggerEn: formChanged
          ? `Formation switch ${prevFormation} → ${nextFormation} & ${nextMentality} mentality`
          : `Manager adjustment: ${prevMentality} → ${nextMentality} mentality`,
        rationaleId: `${club.shortName} menyesuaikan struktur taktik di lapangan dengan pressing ${normalized.teamInstructions.pressing} dan garis pertahanan ${normalized.teamInstructions.defensiveLine}.`,
        rationaleEn: `${club.shortName} reconfigured tactical shape with ${normalized.teamInstructions.pressing} pressing and a ${normalized.teamInstructions.defensiveLine} defensive line.`,
      },
    });
  }

  public applyShout(side: 'home' | 'away', shout: ShoutType) {
    if (side === 'home' && this.homeShoutCooldown > 0) return;
    if (side === 'home') {
      this.homeShoutBoost = shout === 'DemandMore' || shout === 'PushForward' ? 1.07 : 1.04;
      this.homeShoutTimer = 180;
      this.homeShoutCooldown = 480;
      const labels: Record<ShoutType, { id: string; en: string }> = {
        Encourage: { id: 'Semangati Tim', en: 'Encourage' },
        DemandMore: { id: 'Tuntut Lebih', en: 'Demand More' },
        Focus: { id: 'Jaga Fokus', en: 'Focus' },
        CalmDown: { id: 'Tenangkan Tempo', en: 'Calm Down' },
        PushForward: { id: 'Tekan ke Depan', en: 'Push Forward' },
      };
      this.pushEvent({
        type: 'Tactic',
        clubId: this.homeClub.id,
        textId: `Instruksi pinggir lapangan: "${labels[shout].id}"! Skuad merespons positif.`,
        textEn: `Touchline shout: "${labels[shout].en}"! The squad responds positively.`,
        tacticalShift: {
          source: 'SHOUT',
          clubId: this.homeClub.id,
          side: 'home',
          mode: shout === 'PushForward' || shout === 'DemandMore' ? 'CHASE' : shout === 'CalmDown' ? 'PROTECT' : 'CUSTOM',
          fromFormation: this.homeTactics.formation,
          toFormation: this.homeTactics.formation,
          fromMentality: this.homeTactics.teamInstructions.mentality,
          toMentality: this.homeTactics.teamInstructions.mentality,
          triggerId: `Teriakan pinggir lapangan: "${labels[shout].id}"`,
          triggerEn: `Touchline shout: "${labels[shout].en}"`,
          rationaleId: `Manajer ${this.homeClub.shortName} memberi dorongan intensitas langsung kepada pemain di atas lapangan.`,
          rationaleEn: `${this.homeClub.shortName} manager issued a live touchline instruction to lift intensity and focus.`,
        },
      });
    }
  }

  // Pre-Match & Half-Time Team Talk live morale/focus boost
  public applyTeamTalk(
    side: 'home' | 'away',
    moraleDelta: number,
    focusDelta: number,
    summaryId: string,
    summaryEn: string,
  ): void {
    const club = side === 'home' ? this.homeClub : this.awayClub;
    const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
    this.simPlayers.forEach((p) => {
      if (p.side !== side || p.redCard) return;
      p.composure = clamp(p.composure + Math.round(focusDelta * 0.45), 3, 20);
      p.workRate = clamp(p.workRate + Math.round(moraleDelta * 0.35), 3, 20);
      if (moraleDelta > 0) {
        p.stamina = clamp(p.stamina + Math.min(6, moraleDelta), 40, 100);
      }
    });
    if (side === 'home') {
      this.homeShoutBoost = clamp(1 + (moraleDelta + focusDelta) * 0.014, 0.92, 1.15);
      this.homeShoutTimer = 900;
    } else {
      this.awayShoutBoost = clamp(1 + (moraleDelta + focusDelta) * 0.014, 0.92, 1.15);
      this.awayShoutTimer = 900;
    }
    this.pushEvent({
      type: 'Tactic',
      clubId: club.id,
      textId: `Team Talk (${club.shortName}): ${summaryId}`,
      textEn: `Team Talk (${club.shortName}): ${summaryEn}`,
      tacticalShift: {
        source: 'TEAM_TALK',
        clubId: club.id,
        side,
        mode: 'CUSTOM',
        fromFormation: tactics.formation,
        toFormation: tactics.formation,
        fromMentality: tactics.teamInstructions.mentality,
        toMentality: tactics.teamInstructions.mentality,
        triggerId: 'Arahan Ruang Ganti (Team Talk)',
        triggerEn: 'Dressing Room Team Talk',
        rationaleId: summaryId,
        rationaleEn: summaryEn,
      },
    });
  }

  // Regional Derby Match Atmosphere: boosts home morale, work rate, composure & crowd lift during high-heat derbies
  public applyDerbyAtmosphereBonus(
    homeMoraleBonus: number,
    derbyNameId: string,
    derbyNameEn: string,
    atmosphereScore: number,
    isHighHeat: boolean,
  ): void {
    if (homeMoraleBonus <= 0) return;
    this.hasBigMatchHomeAtmosphere = true;
    const composureGain = Math.max(1, Math.round(homeMoraleBonus * 0.25));
    const workRateGain = Math.max(1, Math.round(homeMoraleBonus * 0.32));
    const staminaGain = Math.min(6, Math.max(1, Math.round(homeMoraleBonus * 0.6)));
    this.simPlayers.forEach((p) => {
      if (p.side !== 'home' || p.redCard) return;
      p.composure = clamp(p.composure + composureGain, 3, 20);
      p.workRate = clamp(p.workRate + workRateGain, 3, 20);
      p.stamina = clamp(p.stamina + staminaGain, 40, 100);
    });
    const boostAdd = homeMoraleBonus * (isHighHeat ? 0.013 : 0.008);
    this.homeShoutBoost = clamp((this.homeShoutBoost || 1) + boostAdd, 1.0, 1.18);
    this.homeShoutTimer = Math.max(this.homeShoutTimer, isHighHeat ? 1800 : 1100);
    this.pushEvent({
      type: 'Tactic',
      clubId: this.homeClub.id,
      textId: `Atmosfer ${derbyNameId} (${atmosphereScore}/100): Dukungan publik ${this.homeClub.stadium} memberi bonus moral kandang +${homeMoraleBonus} bagi ${this.homeClub.shortName}!`,
      textEn: `${derbyNameEn} Atmosphere (${atmosphereScore}/100): A roaring ${this.homeClub.stadium} crowd fuels ${this.homeClub.shortName} with a +${homeMoraleBonus} home morale bonus!`,
    });
  }

  public get matchPhase(): LivePlayPhase {
    if (this.activeVarReview) return 'VAR_CHECK';
    if (this.activeCelebration) return 'CELEBRATION';
    if (this.pendingPenalty && !this.pendingPenalty.kicked) return 'PENALTY';
    if (this.activeCornerKick && !this.activeCornerKick.kicked) return 'CORNER_KICK';
    if (this.activeFreeKick && !this.activeFreeKick.kicked) return 'FREE_KICK';
    if (this.activeKickoff && this.activeKickoff.phase === 'READY') return 'KICKOFF';
    if (this.activeRestart) {
      return this.activeRestart.kind === 'GOAL_KICK' ? 'GOAL_KICK' : 'THROW_IN';
    }
    return 'IN_PLAY';
  }

  public getMaxSubs(side?: 'home' | 'away'): number {
    const base = this.fixture.isPreSeason ? 7 : 5;
    const extraTimeBonus = this.fixture.cupId && this.matchSeconds > 5400 && this.homeGoals === this.awayGoals ? 1 : 0;
    const concussionCompensation =
      side === 'home'
        ? this.homeExtraSubGranted
          ? 1
          : 0
        : side === 'away'
        ? this.awayExtraSubGranted
          ? 1
          : 0
        : 0;
    return base + extraTimeBonus + concussionCompensation;
  }

  public getMaxSubWindows(): number {
    return this.fixture.isPreSeason ? 4 : 3;
  }

  public canMakeConcussionSub(side: 'home' | 'away', outPlayerId?: string): boolean {
    const used = side === 'home' ? this.homeConcussionSubUsed : this.awayConcussionSubUsed;
    if (used) return false;
    if (outPlayerId) {
      const p = this.simPlayers.find((sp) => sp.side === side && sp.id === outPlayerId && !sp.redCard);
      return Boolean(p && p.injurySeverity === 'SEVERE');
    }
    return this.simPlayers.some((sp) => sp.side === side && !sp.redCard && sp.injurySeverity === 'SEVERE');
  }

  public makeSubstitution(
    side: 'home' | 'away',
    outPlayerId: string,
    inPlayerId: string,
    useConcussionProtocol = false,
  ): boolean {
    const idx = this.simPlayers.findIndex((p) => p.side === side && p.id === outPlayerId && !p.redCard);
    if (idx === -1) return false;
    const outgoing = this.simPlayers[idx];
    const bench = side === 'home' ? this.homeBenchIds : this.awayBenchIds;
    const benchIdx = bench.indexOf(inPlayerId);
    if (benchIdx === -1) return false;

    const subsUsed = side === 'home' ? this.homeSubsUsed : this.awaySubsUsed;
    const maxSubs = this.getMaxSubs(side);
    const isInPlay = this.phase === 'FIRST_HALF' || this.phase === 'SECOND_HALF';
    const curMin = this.getMinute();
    const windowsUsed = side === 'home' ? this.homeSubWindowsUsed : this.awaySubWindowsUsed;
    const lastWinMin = side === 'home' ? this.homeLastSubWindowMinute : this.awayLastSubWindowMinute;
    const sameWindow = Math.abs(curMin - lastWinMin) <= 1;
    const maxWindows = this.getMaxSubWindows();

    // IFAB Permanent Concussion Substitute Protocol: 1 emergency sub that bypasses the 5-sub / 3-window cap
    // and automatically grants the opponent +1 extra substitution.
    const concussionEligible =
      outgoing.injurySeverity === 'SEVERE' &&
      !(side === 'home' ? this.homeConcussionSubUsed : this.awayConcussionSubUsed);
    const isConcussionSub =
      concussionEligible &&
      (useConcussionProtocol || subsUsed >= maxSubs || (isInPlay && !sameWindow && windowsUsed >= maxWindows));

    if (!isConcussionSub) {
      if (subsUsed >= maxSubs) return false;
      if (isInPlay && !sameWindow && windowsUsed >= maxWindows) {
        return false;
      }
    }

    const club = side === 'home' ? this.homeClub : this.awayClub;
    const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const slot = tactics.slots[outgoing.slotIndex];
    slot.playerId = inPlayerId;

    const incoming = this.createSimPlayer(inPlayerId, club, side, slot);
    const outConditionPct = Math.round(clamp(outgoing.stamina, 0, 100));
    const tacticalAnchor = this.getKickoffAnchor(incoming);
    const zoneX =
      incoming.position === 'GK'
        ? side === 'home'
          ? 5.5
          : PITCH_W - 5.5
        : clamp(tacticalAnchor.x + (this.ball.x - PITCH_W / 2) * 0.25, 6, PITCH_W - 6);
    const zoneY =
      incoming.position === 'GK' ? PITCH_H / 2 : clamp(tacticalAnchor.y, 4, PITCH_H - 4);

    const shouldAnimateSwap =
      isInPlay &&
      !this.currentStepSkipAnims &&
      !this.currentStepFastTrack &&
      this.currentStepSpeed < 4;

    if (shouldAnimateSwap) {
      const sameSideParallel = this.activeSubSwaps.filter((s) => s.side === side).length;
      const sideOffset = side === 'home' ? -3.0 : 3.0;
      const parallelSpread = (sameSideParallel % 3) * (side === 'home' ? -2.2 : 2.2);
      const touchlineX = clamp(PITCH_W / 2 + sideOffset + parallelSpread, 34, PITCH_W - 34);
      const touchlineY = PITCH_H + 1.4;
      const benchX = clamp(touchlineX + (side === 'home' ? -1.8 : 1.8), 32, PITCH_W - 32);
      const benchY = PITCH_H + 1.85;

      incoming.x = benchX;
      incoming.y = benchY;
      incoming.vx = 0;
      incoming.vy = 0;
      incoming.targetX = zoneX;
      incoming.targetY = zoneY;
      incoming.facing = Math.atan2(zoneY - benchY, zoneX - benchX);

      // Keep the ball stationary on the pitch during the touchline swap rather than pulling it to the bench
      if (this.ball.ownerId === outgoing.id) {
        this.ball.ownerId = null;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.vz = 0;
      }

      this.activeSubSwaps.push({
        id: `subswap_${++this.subBoardSeq}_${incoming.id}`,
        side,
        outPlayerId: outgoing.id,
        outName: outgoing.name,
        outShirtNumber: outgoing.shirtNumber,
        outPosition: outgoing.position,
        outX: outgoing.x,
        outY: outgoing.y,
        outStartX: outgoing.x,
        outStartY: outgoing.y,
        outFacing: Math.atan2(touchlineY - outgoing.y, touchlineX - outgoing.x),
        outVx: 0,
        outVy: 0,
        outStridePhase: outgoing.stridePhase,
        inPlayerId: incoming.id,
        benchX,
        benchY,
        touchlineX,
        touchlineY,
        targetX: zoneX,
        targetY: zoneY,
        progress: 0,
        duration: 1.2,
      });

      if (this.ball.shotInFlight) {
        this.pendingSubSwapTrigger = true;
      } else {
        this.subPauseTimer = Math.max(this.subPauseTimer, 1.2);
        this.officials.referee.whistleTimer = Math.max(this.officials.referee.whistleTimer, 0.55);
      }
    } else {
      incoming.x = zoneX;
      incoming.y = zoneY;
      incoming.targetX = zoneX;
      incoming.targetY = zoneY;
      if (this.ball.ownerId === outgoing.id) {
        this.ball.ownerId = incoming.id;
      }
    }

    incoming.stamina = Math.min(100, (this.allPlayers[inPlayerId]?.fitness ?? 95) + 4);
    incoming.rating = 6.5;

    // "Super-Sub" Trigger: elite fresh attacker/midfielder (CA >= 78, Fitness >= 82%) introduced after 55' when trailing or tied
    const sideTrailingOrTied =
      side === 'home' ? this.homeGoals <= this.awayGoals : this.awayGoals <= this.homeGoals;
    const rawInFitness = this.allPlayers[inPlayerId]?.fitness ?? 95;
    if (curMin >= 55 && incoming.ca >= 78 && rawInFitness >= 82 && sideTrailingOrTied) {
      incoming.superSubActive = true;
    }

    this.simPlayers[idx] = incoming;
    bench.splice(benchIdx, 1);

    // Populate Fourth Official digital substitution board overlay (2.2s broadcast window, skipped on Instant Result)
    if (isInPlay && !this.currentStepSkipAnims && !this.currentStepFastTrack) {
      const boardEntry: SubstitutionBoardEntry = {
        id: `subentry_${++this.subBoardSeq}_${incoming.id}`,
        side,
        clubShortName: club.shortName,
        clubPrimaryColor: club.primaryColor,
        minute: curMin,
        outPlayerId: outgoing.id,
        outName: outgoing.name,
        outShirtNumber: outgoing.shirtNumber,
        outConditionPct,
        inPlayerId: incoming.id,
        inName: incoming.name,
        inShirtNumber: incoming.shirtNumber,
        inPosition: incoming.position,
        inRole: incoming.role,
        isConcussionSub,
        superSubActive: incoming.superSubActive,
      };
      if (this.substitutionBoard && this.substitutionBoard.timer > 0.3) {
        const merged = [
          ...this.substitutionBoard.entries.filter((e) => e.inPlayerId !== incoming.id),
          boardEntry,
        ].slice(-4);
        this.substitutionBoard = {
          id: `subboard_${++this.subBoardSeq}`,
          entries: merged,
          timer: 2.2,
          maxTimer: 2.2,
        };
      } else {
        this.substitutionBoard = {
          id: `subboard_${++this.subBoardSeq}`,
          entries: [boardEntry],
          timer: 2.2,
          maxTimer: 2.2,
        };
      }
    }

    if (isConcussionSub) {
      if (side === 'home') {
        this.homeConcussionSubUsed = true;
        this.awayExtraSubGranted = true;
      } else {
        this.awayConcussionSubUsed = true;
        this.homeExtraSubGranted = true;
      }
    } else if (side === 'home') {
      this.homeSubsUsed++;
      if (isInPlay && !sameWindow) {
        this.homeSubWindowsUsed++;
        this.homeLastSubWindowMinute = curMin;
      }
    } else {
      this.awaySubsUsed++;
      if (isInPlay && !sameWindow) {
        this.awaySubWindowsUsed++;
        this.awayLastSubWindowMinute = curMin;
      }
    }

    const superSubTag = incoming.superSubActive ? ' [SUPER-SUB ⚡]' : '';
    const winLabel = isConcussionSub
      ? ' [CONCUSSION SUB]'
      : isInPlay
      ? ` [${side === 'home' ? this.homeSubWindowsUsed : this.awaySubWindowsUsed}/${maxWindows}]`
      : ' [HT]';
    this.pushEvent({
      type: 'Sub',
      clubId: club.id,
      playerId: incoming.id,
      textId: isConcussionSub
        ? `Pergantian Darurat Gegar Otak ${club.shortName}${winLabel}: ${incoming.name} menggantikan ${outgoing.name}.`
        : `Pergantian ${club.shortName}${winLabel}${superSubTag}: ${incoming.name} masuk menggantikan ${outgoing.name}.`,
      textEn: isConcussionSub
        ? `Emergency Concussion Sub ${club.shortName}${winLabel}: ${incoming.name} replaces ${outgoing.name}.`
        : `${club.shortName} sub${winLabel}${superSubTag}: ${incoming.name} replaces ${outgoing.name}.`,
    });
    this.assistantAdvice = this.assistantAdvice.filter(
      (a) => a.outPlayerId !== outPlayerId && a.inPlayerId !== inPlayerId,
    );
    if (this.recentInjuryAlert?.playerId === outPlayerId) {
      this.recentInjuryAlert = null;
    }
    const sideTactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const subSlot = sideTactics.slots.find((s) => s.playerId === outPlayerId);
    if (subSlot) {
      subSlot.playerId = inPlayerId;
    }
    this.refreshTacticalLinks(side);
    return true;
  }

  public dismissInjuryAlert(): void {
    this.recentInjuryAlert = null;
  }

  public updateAutoSubConfig(cfg: AutoSubConfig) {
    this.autoSubConfig = { ...DEFAULT_AUTO_SUB_CONFIG, ...cfg };
  }

  public updateOppositionInstructions(oi: Record<string, OppositionInstruction>) {
    this.oppositionInstructions = { ...oi };
  }

  public dismissAssistantAdvice(adviceId: string) {
    const item = this.assistantAdvice.find((a) => a.id === adviceId);
    if (item) {
      this.dismissedAdviceKeys.add(`${item.trigger}:${item.outPlayerId ?? 'team'}`);
    }
    this.assistantAdvice = this.assistantAdvice.filter((a) => a.id !== adviceId);
  }

  public applyAssistantAdvice(adviceId: string): boolean {
    const item = this.assistantAdvice.find((a) => a.id === adviceId);
    if (!item) return false;
    let applied = false;
    if (item.outPlayerId && item.inPlayerId) {
      applied = this.makeSubstitution(this.userSide, item.outPlayerId, item.inPlayerId);
    }
    if (item.suggestedMentality) {
      const tactics = this.userSide === 'home' ? this.homeTactics : this.awayTactics;
      tactics.teamInstructions.mentality = item.suggestedMentality;
      this.updateSideTactics(this.userSide, tactics);
      applied = true;
    }
    this.dismissedAdviceKeys.add(`${item.trigger}:${item.outPlayerId ?? 'team'}`);
    this.assistantAdvice = this.assistantAdvice.filter((a) => a.id !== adviceId);
    return applied;
  }

  private pickBestBenchReplacement(
    side: 'home' | 'away',
    targetPosition: Position,
    preferCategory?: 'DEF' | 'MID' | 'FWD',
    allowGk = false,
    opts?: {
      preferYouthMaxAge?: number;
      requireYouthMaxAge?: number;
      preferAttackingImpact?: boolean;
      preferDefensiveSolidity?: boolean;
    },
  ): Player | null {
    const benchIds = side === 'home' ? this.homeBenchIds : this.awayBenchIds;
    let best: Player | null = null;
    let bestScore = -1;
    for (const id of benchIds) {
      const p = this.allPlayers[id];
      if (!p) continue;
      if (!allowGk && p.position === 'GK') continue;
      if (opts?.requireYouthMaxAge && p.age > opts.requireYouthMaxAge) continue;
      if (targetPosition === 'GK' && p.position !== 'GK' && best?.position === 'GK') continue;
      const suit = getPositionSuitability(p.position, p.secondaryPositions, targetPosition);
      const catBonus = preferCategory && getPositionCategory(p.position) === preferCategory ? 0.28 : 0;
      const injuryPenalty = p.injuryDays > 0 ? 0.35 : 1.0;
      const youthBoost =
        opts?.preferYouthMaxAge && p.age <= opts.preferYouthMaxAge
          ? 1.28 + Math.max(0, (p.dynamicPa - p.ca) * 0.008)
          : 1.0;
      const attackBoost = opts?.preferAttackingImpact
        ? 1 + ((p.attributes.pace + p.attributes.finishing + p.attributes.dribbling) / 60) * 0.35
        : 1.0;
      const defBoost = opts?.preferDefensiveSolidity
        ? 1 + ((p.attributes.tackling + p.attributes.positioning + p.attributes.strength) / 60) * 0.35
        : 1.0;
      const score =
        (suit + catBonus) *
        (0.62 + (p.ca / 100) * 0.38) *
        (0.7 + (p.fitness / 100) * 0.3) *
        injuryPenalty *
        youthBoost *
        attackBoost *
        defBoost;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  public getBestBenchSubForInjured(
    side: 'home' | 'away',
    injuredPlayerId: string,
  ): { player: Player; suitability: number } | null {
    const injured = this.simPlayers.find((sp) => sp.side === side && sp.id === injuredPlayerId && !sp.redCard);
    const targetPos: Position = injured?.position ?? this.allPlayers[injuredPlayerId]?.position ?? 'CM';
    const best = this.pickBestBenchReplacement(side, targetPos, undefined, targetPos === 'GK');
    if (!best) return null;
    return {
      player: best,
      suitability: getPositionSuitability(best.position, best.secondaryPositions, targetPos),
    };
  }

  public withdrawInjuredPlayer(side: 'home' | 'away', playerId: string): boolean {
    const idx = this.simPlayers.findIndex((p) => p.side === side && p.id === playerId && !p.redCard);
    if (idx === -1) return false;
    const sp = this.simPlayers[idx];
    sp.withdrawnInjured = true;
    sp.redCard = true;
    sp.vx = 0;
    sp.vy = 0;
    if (this.ball.ownerId === sp.id) {
      this.ball.ownerId = null;
    }
    if (this.recentInjuryAlert?.playerId === sp.id) {
      this.recentInjuryAlert = null;
    }
    const club = side === 'home' ? this.homeClub : this.awayClub;
    const remainingMen = this.simPlayers.filter((p) => p.side === side && !p.redCard).length;
    this.pushEvent({
      type: 'Injury',
      clubId: club.id,
      playerId: sp.id,
      textId: `${sp.name} (${club.shortName}) ditarik keluar karena cedera berat tanpa sisa pergantian — tim melanjutkan laga dengan ${remainingMen} pemain.`,
      textEn: `${sp.name} (${club.shortName}) is withdrawn due to injury with no subs remaining — team continues with ${remainingMen} men.`,
    });
    return true;
  }

  public runAutoSubPass(options?: { forceEnableForSkip?: boolean; isHalfTime?: boolean }): number {
    return this.evaluateAssistantAndAutoSub(true, options);
  }

  private evaluateAssistantAndAutoSub(
    forceMedicalCheck = false,
    options?: { forceEnableForSkip?: boolean; isHalfTime?: boolean },
  ): number {
    const isHalfTime = Boolean(options?.isHalfTime || this.phase === 'HALF_TIME');
    const forceEnableForSkip = Boolean(options?.forceEnableForSkip);
    const min = this.getMinute();
    const side = this.userSide;
    const benchIds = side === 'home' ? this.homeBenchIds : this.awayBenchIds;
    const maxSubs = this.getMaxSubs(side);
    const maxWindows = this.getMaxSubWindows();
    if (benchIds.length === 0) return 0;

    const cfg: AutoSubConfig = { ...DEFAULT_AUTO_SUB_CONFIG, ...this.autoSubConfig };
    const effectiveEnabled = cfg.enabled || forceEnableForSkip;
    const allTeamPlayersInit = this.simPlayers.filter((p) => p.side === side && !p.redCard);
    const hasActiveInjury = allTeamPlayersInit.some(
      (p) => p.injurySeverity === 'SEVERE' || p.injurySeverity === 'KNOCK',
    );
    if (
      !forceMedicalCheck &&
      !isHalfTime &&
      !hasActiveInjury &&
      (min < 25 || min - this.lastAssistantEvalMinute < 2)
    ) {
      return 0;
    }
    if (!forceMedicalCheck && !isHalfTime && min >= 25 && min - this.lastAssistantEvalMinute >= 2) {
      this.lastAssistantEvalMinute = min;
    }

    const attemptedOutIds = new Set<string>();
    const attemptedAdviceKeys = new Set<string>();
    let madeCount = 0;

    // Batch up to 3 eligible auto-subs in one window pass so auto-sub can use all 5 subs within 3 FIFA windows!
    const maxBatch = effectiveEnabled ? 3 : 1;
    for (let batchIdx = 0; batchIdx < maxBatch; batchIdx++) {
      const subsUsed = side === 'home' ? this.homeSubsUsed : this.awaySubsUsed;
      const windowsUsed = side === 'home' ? this.homeSubWindowsUsed : this.awaySubWindowsUsed;
      const lastWinMin = side === 'home' ? this.homeLastSubWindowMinute : this.awayLastSubWindowMinute;
      const isInPlay = this.phase === 'FIRST_HALF' || this.phase === 'SECOND_HALF';
      const sameWindow = Math.abs(min - lastWinMin) <= 1;
      const hasRegularWindow = !isInPlay || sameWindow || windowsUsed < maxWindows;
      const canConcussionNow = this.canMakeConcussionSub(side);

      if ((subsUsed >= maxSubs || !hasRegularWindow) && !canConcussionNow) break;
      const curBenchIds = side === 'home' ? this.homeBenchIds : this.awayBenchIds;
      if (curBenchIds.length === 0) break;

      const allTeamPlayers = this.simPlayers.filter((p) => p.side === side && !p.redCard);
      const teamPlayers = allTeamPlayers.filter((p) => p.position !== 'GK' && !attemptedOutIds.has(p.id));
      const maxAllowedSubs = Math.min(
        maxSubs,
        this.fixture.isPreSeason ? Math.max(cfg.maxAutoSubs, 6) : cfg.maxAutoSubs,
      );
      const canAutoSubRegular = effectiveEnabled && subsUsed < maxAllowedSubs && hasRegularWindow;
      const reserveSlotActive =
        Boolean(cfg.preserveSubWindowForLate) && !isHalfTime && min < 75 && maxAllowedSubs >= 2;
      const canAutoSubNonUrgent = canAutoSubRegular && (!reserveSlotActive || subsUsed < maxAllowedSubs - 1);

      const userGoals = side === 'home' ? this.homeGoals : this.awayGoals;
      const oppGoals = side === 'home' ? this.awayGoals : this.homeGoals;
      const scoreDiff = userGoals - oppGoals;
      const youthMaxAge = cfg.youthMaxAge ?? 21;

      const handleRecommendation = (
        triggerKey: string,
        trigger: AssistantAdvice['trigger'],
        priority: 'high' | 'medium',
        outP: SimPlayer,
        inP: Player,
        headlineId: string,
        headlineEn: string,
        detailId: string,
        detailEn: string,
        ruleEnabled: boolean,
        suggestedMentality?: Mentality,
        isUrgentEmergency = false,
      ): 'SUBBED' | 'ADVICED' | 'SKIP' => {
        if (this.dismissedAdviceKeys.has(triggerKey) || attemptedAdviceKeys.has(triggerKey)) return 'SKIP';

        const concussionAllowed =
          outP.injurySeverity === 'SEVERE' && this.canMakeConcussionSub(side, outP.id);
        const allowAutoNow =
          (isUrgentEmergency ? canAutoSubRegular || (effectiveEnabled && concussionAllowed) : canAutoSubNonUrgent) &&
          ruleEnabled;

        if (allowAutoNow) {
          attemptedOutIds.add(outP.id);
          attemptedAdviceKeys.add(triggerKey);
          const ok = this.makeSubstitution(side, outP.id, inP.id, concussionAllowed);
          if (ok) {
            madeCount += 1;
            if (inP.age <= youthMaxAge) {
              this.userYouthSubsMade += 1;
            }
            if (suggestedMentality) {
              const t = side === 'home' ? this.homeTactics : this.awayTactics;
              t.teamInstructions.mentality = suggestedMentality;
              this.updateSideTactics(side, t);
            }
            this.dismissedAdviceKeys.add(triggerKey);
            this.pushEvent({
              type: 'Tactic',
              clubId: side === 'home' ? this.homeClub.id : this.awayClub.id,
              textId: `Auto-Sub Asisten (${headlineId}): ${inP.name} masuk menggantikan ${outP.name}.`,
              textEn: `Assistant Auto-Sub (${headlineEn}): ${inP.name} replaces ${outP.name}.`,
            });
            return 'SUBBED';
          }
          // MakeSubstitution failed (e.g., no window left); continue checking others instead of stalling
          return 'SKIP';
        }

        // Only push advice card when we didn't already show one for this exact trigger & player
        if (
          !this.assistantAdvice.some((a) => a.trigger === trigger && a.outPlayerId === outP.id)
        ) {
          this.assistantAdvice.unshift({
            id: `adv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            minute: min,
            trigger,
            priority,
            headlineId,
            headlineEn,
            detailId,
            detailEn,
            outPlayerId: outP.id,
            inPlayerId: inP.id,
            suggestedMentality,
          });
          if (this.assistantAdvice.length > 3) this.assistantAdvice.length = 3;
        }
        attemptedAdviceKeys.add(triggerKey);
        return 'ADVICED';
      };

      let stepResult: 'SUBBED' | 'ADVICED' | 'SKIP' = 'SKIP';

      // 0. PRIORITY #1 — Urgent Medical / Injury Trigger (active from minute 1, bypasses slot reserve)
      const injuredPlayer = [...allTeamPlayers]
        .filter(
          (p) =>
            !attemptedOutIds.has(p.id) &&
            (p.injurySeverity === 'SEVERE' || p.injurySeverity === 'KNOCK'),
        )
        .sort((a, b) => {
          const sevA = a.injurySeverity === 'SEVERE' ? 0 : 1;
          const sevB = b.injurySeverity === 'SEVERE' ? 0 : 1;
          if (sevA !== sevB) return sevA - sevB;
          return a.injuryHealth - b.injuryHealth;
        })[0];

      if (injuredPlayer) {
        const replacement = this.pickBestBenchReplacement(
          side,
          injuredPlayer.position,
          undefined,
          injuredPlayer.position === 'GK',
        );
        if (replacement) {
          const isSevere = injuredPlayer.injurySeverity === 'SEVERE';
          const lblId = injuredPlayer.injuryLabelId ?? (isSevere ? 'Cedera Serius' : 'Benturan');
          const lblEn = injuredPlayer.injuryLabelEn ?? (isSevere ? 'Severe Injury' : 'Knock');
          const key = `INJURY:${injuredPlayer.id}:${injuredPlayer.injurySeverity}`;
          const autoEligible =
            (cfg.subOnInjury ?? true) && (isSevere || isHalfTime || injuredPlayer.injuryHealth < 52);
          stepResult = handleRecommendation(
            key,
            'INJURY',
            'high',
            injuredPlayer,
            replacement,
            isSevere
              ? `Darurat Medis · ${lblId} (${Math.round(injuredPlayer.injuryHealth)}%)`
              : `Cedera Ringan · ${lblId} (${Math.round(injuredPlayer.injuryHealth)}%)`,
            isSevere
              ? `Urgent Injury · ${lblEn} (${Math.round(injuredPlayer.injuryHealth)}%)`
              : `Knock Alert · ${lblEn} (${Math.round(injuredPlayer.injuryHealth)}%)`,
            isSevere
              ? `${injuredPlayer.name} mengalami ${lblId.toLowerCase()} (kecepatan -30%). Segera ganti dengan ${replacement.name}.`
              : `${injuredPlayer.name} menahan ${lblId.toLowerCase()} (kondisi ${Math.round(injuredPlayer.injuryHealth)}%). Pertimbangkan ganti dengan ${replacement.name}.`,
            isSevere
              ? `${injuredPlayer.name} picked up a ${lblEn.toLowerCase()} (-30% pace). Substitute immediately with ${replacement.name}.`
              : `${injuredPlayer.name} is carrying a ${lblEn.toLowerCase()} (${Math.round(injuredPlayer.injuryHealth)}% health). Consider bringing on ${replacement.name}.`,
            autoEligible,
            undefined,
            true,
          );
          if (stepResult === 'SUBBED') continue;
          if (!effectiveEnabled && stepResult === 'ADVICED') return madeCount;
        }
      }

      if (!isHalfTime && min < 25) break;

      // 1. Red Card Risk: Yellow carded defender/DM or tackleHarder player
      const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
      const activePhil = getPhilosophyById(tactics.activePhilosophyId ?? 'positional_modern');
      const philTagId = activePhil ? ` (${activePhil.nameId})` : '';
      const philTagEn = activePhil ? ` (${activePhil.nameEn})` : '';

      const yellowMin = cfg.preset === 'PROTECT_LEAD' ? 40 : 45;
      const yellowRisk = teamPlayers.find(
        (p) =>
          p.yellowCard &&
          (p.instructions.tackleHarder ||
            tactics.teamInstructions.getStuckIn ||
            p.position === 'CB' ||
            p.position === 'DM' ||
            cfg.preset === 'PROTECT_LEAD') &&
          (isHalfTime || min >= yellowMin),
      );
      if (yellowRisk) {
        const replacement = this.pickBestBenchReplacement(side, yellowRisk.position, undefined, false, {
          preferDefensiveSolidity: cfg.preset === 'PROTECT_LEAD',
        });
        if (replacement) {
          stepResult = handleRecommendation(
            `YELLOW_CARD:${yellowRisk.id}`,
            'YELLOW_CARD',
            'high',
            yellowRisk,
            replacement,
            'Risiko Kartu Merah',
            'Red Card Risk',
            `${yellowRisk.name} sudah mengantongi kartu kuning dan rawan kartu kedua${philTagId}. Ganti dengan ${replacement.name}?`,
            `${yellowRisk.name} is on a yellow card and risks a dismissal${philTagEn}. Replace with ${replacement.name}?`,
            cfg.protectYellowCard,
            undefined,
            true,
          );
          if (stepResult === 'SUBBED') continue;
          if (!effectiveEnabled && stepResult === 'ADVICED') return madeCount;
        }
      }

      // 2. Fatigue Trigger: respect configured fatigueThreshold (gentle +2 urgency for Pressing from min 65+, +4 at free HT)
      const philPressFatigueBonus = activePhil?.category === 'Pressing' && min >= 65 ? 2 : 0;
      const htFatigueGrace = isHalfTime ? 4 : 0;
      const tiredThreshold = Math.min(76, cfg.fatigueThreshold + philPressFatigueBonus + htFatigueGrace);
      const tiredPlayer = [...teamPlayers]
        .filter((p) => p.stamina < tiredThreshold)
        .sort((a, b) => a.stamina - b.stamina)[0];
      if (tiredPlayer) {
        const preferYouthHere = Boolean(cfg.preferYouthOnFatigue) && scoreDiff >= 0;
        const replacement = this.pickBestBenchReplacement(side, tiredPlayer.position, undefined, false, {
          preferYouthMaxAge: preferYouthHere ? youthMaxAge : undefined,
        });
        if (replacement) {
          const youthTag = replacement.age <= youthMaxAge ? ` (U-${youthMaxAge})` : '';
          const philReasonId =
            activePhil?.category === 'Pressing'
              ? 'agar intensitas pressing tetap terjaga'
              : activePhil?.category === 'Possession'
              ? 'agar sirkulasi umpan tetap tajam'
              : 'untuk mencegah risiko cedera otot';
          const philReasonEn =
            activePhil?.category === 'Pressing'
              ? 'to sustain high-press intensity'
              : activePhil?.category === 'Possession'
              ? 'to keep passing circulation crisp'
              : 'to prevent muscle strain risk';
          stepResult = handleRecommendation(
            `FATIGUE:${tiredPlayer.id}`,
            'FATIGUE',
            tiredPlayer.stamina < tiredThreshold - 8 ? 'high' : 'medium',
            tiredPlayer,
            replacement,
            `Kelelahan (${Math.round(tiredPlayer.stamina)}%)`,
            `Fatigue Alert (${Math.round(tiredPlayer.stamina)}%)`,
            `Stamina ${tiredPlayer.name} turun ke ${Math.round(tiredPlayer.stamina)}%. Masukkan ${replacement.name}${youthTag} ${philReasonId}.`,
            `${tiredPlayer.name}'s stamina is down to ${Math.round(tiredPlayer.stamina)}%. Bring on ${replacement.name}${youthTag} ${philReasonEn}.`,
            cfg.subOnFatigue,
          );
          if (stepResult === 'SUBBED') continue;
          if (!effectiveEnabled && stepResult === 'ADVICED') return madeCount;
        }
      }

      // 3. Scoreline Adaptation (anchored to Manager's Coaching Philosophy)
      const chaseMin = cfg.chaseGoalMinute ?? 65;
      const lockMin = cfg.lockLeadMinute ?? 76;
      const shouldChase =
        !isHalfTime &&
        ((min >= chaseMin && scoreDiff < 0) ||
          (cfg.preset === 'CHASE_GOALS' && scoreDiff === 0 && min >= Math.min(78, chaseMin + 10)));

      if (shouldChase && !this.dismissedAdviceKeys.has('SCORELINE:chase')) {
        const subOut = [...teamPlayers]
          .filter((p) => p.position === 'DM' || p.position === 'CM' || p.position === 'LB' || p.position === 'RB')
          .sort((a, b) => a.stamina - b.stamina)[0];
        const attackerIn = this.pickBestBenchReplacement(side, 'ST', 'FWD', false, {
          preferAttackingImpact: true,
        });
        if (subOut && attackerIn) {
          const nextMentality: Mentality | undefined =
            activePhil?.category === 'Transition'
              ? tactics.teamInstructions.mentality !== 'Positive'
                ? 'Positive'
                : undefined
              : tactics.teamInstructions.mentality !== 'Attacking'
              ? 'Attacking'
              : undefined;
          stepResult = handleRecommendation(
            'SCORELINE:chase',
            'SCORELINE',
            'high',
            subOut,
            attackerIn,
            `Kejar Gol${philTagId}`,
            `Chase Goal${philTagEn}`,
            `Butuh gol di menit ${min}'${philTagId}. Masukkan ${attackerIn.name} ganti ${subOut.name}${nextMentality ? ` & naikkan mentalitas ${nextMentality}` : ''}.`,
            `Chasing a goal at ${min}'${philTagEn}. Bring on ${attackerIn.name} for ${subOut.name}${nextMentality ? ` & switch to ${nextMentality}` : ''}.`,
            cfg.adaptToScoreline,
            nextMentality,
            true,
          );
          if (stepResult === 'SUBBED') continue;
          if (!effectiveEnabled && stepResult === 'ADVICED') return madeCount;
        }
      } else if (!isHalfTime && min >= lockMin && scoreDiff === 1 && !this.dismissedAdviceKeys.has('SCORELINE:protect')) {
        const subOut = [...teamPlayers]
          .filter((p) => p.position === 'AM' || p.position === 'LW' || p.position === 'RW' || p.position === 'ST')
          .sort((a, b) => a.stamina - b.stamina)[0];
        const defIn = this.pickBestBenchReplacement(side, 'DM', 'DEF', false, {
          preferDefensiveSolidity: true,
        });
        if (subOut && defIn) {
          const nextMentality: Mentality | undefined =
            activePhil?.category === 'Possession'
              ? tactics.teamInstructions.mentality !== 'Balanced'
                ? 'Balanced'
                : undefined
              : tactics.teamInstructions.mentality !== 'Defensive' &&
                tactics.teamInstructions.mentality !== 'Very Defensive'
              ? 'Defensive'
              : undefined;
          stepResult = handleRecommendation(
            'SCORELINE:protect',
            'SCORELINE',
            'medium',
            subOut,
            defIn,
            `Amankan Keunggulan${philTagId}`,
            `Protect Lead${philTagEn}`,
            `Unggul tipis di menit ${min}'${philTagId}. Masukkan ${defIn.name} ganti ${subOut.name} untuk jaga struktur tim.`,
            `Protecting a slim lead at ${min}'${philTagEn}. Bring on ${defIn.name} for ${subOut.name} to keep structural control.`,
            cfg.adaptToScoreline,
            nextMentality,
            true,
          );
          if (stepResult === 'SUBBED') continue;
          if (!effectiveEnabled && stepResult === 'ADVICED') return madeCount;
        }
      }

      // 4. Youth Development Policy (Give match minutes to U-21 / U-23 bench prospects)
      const youthPolicy = cfg.youthPolicy ?? 'OFF';
      const youthMinTarget = cfg.youthTriggerMinute ?? 70;
      const youthQuota = cfg.youthMinSubs ?? 1;
      const youthWindowMet =
        !isHalfTime &&
        (youthPolicy === 'COMFORTABLE_LEAD'
          ? min >= youthMinTarget && scoreDiff >= 2
          : youthPolicy === 'ALWAYS_AFTER_MIN'
          ? (min >= youthMinTarget && scoreDiff >= 1) ||
            (min >= Math.min(82, youthMinTarget + 8) && scoreDiff >= 0)
          : false);

      if (youthWindowMet && this.userYouthSubsMade < youthQuota) {
        const youthBench = curBenchIds
          .map((id) => this.allPlayers[id])
          .filter((p): p is Player => Boolean(p) && p.position !== 'GK' && p.age <= youthMaxAge && p.injuryDays === 0)
          .sort((a, b) => b.dynamicPa + b.ca * 0.4 - (a.dynamicPa + a.ca * 0.4));

        const prospect = youthBench[0];
        if (prospect) {
          const candidatesOut = [...teamPlayers]
            .filter((sp) => {
              const meta = this.allPlayers[sp.id];
              return !meta || meta.age > youthMaxAge;
            })
            .sort((a, b) => {
              const suitA = getPositionSuitability(prospect.position, prospect.secondaryPositions, a.position);
              const suitB = getPositionSuitability(prospect.position, prospect.secondaryPositions, b.position);
              const scoreA = suitA * 55 + (100 - a.stamina) * 0.7;
              const scoreB = suitB * 55 + (100 - b.stamina) * 0.7;
              return scoreB - scoreA;
            });
          const outTarget = candidatesOut[0];
          if (outTarget) {
            stepResult = handleRecommendation(
              `YOUTH_DEV:${prospect.id}`,
              'YOUTH_DEV',
              'medium',
              outTarget,
              prospect,
              `Menit Pemain Muda (U-${youthMaxAge})`,
              `Youth Minutes (U-${youthMaxAge})`,
              `Beri jam terbang untuk talenta muda ${prospect.name} (${prospect.age} th · PA ${prospect.dynamicPa}) menggantikan ${outTarget.name}.`,
              `Give match experience to ${prospect.name} (age ${prospect.age} · PA ${prospect.dynamicPa}) in place of ${outTarget.name}.`,
              true,
            );
            if (stepResult === 'SUBBED') continue;
            if (!effectiveEnabled && stepResult === 'ADVICED') return madeCount;
          }
        }
      }

      // 5. Rest Key Star / Veteran Players when comfortably ahead (>= 2 goals)
      const restStarMin = cfg.preset === 'HEAVY_ROTATION' ? 62 : 66;
      if (!isHalfTime && cfg.protectStarPlayers && scoreDiff >= 2 && min >= restStarMin) {
        const starToRest = [...teamPlayers]
          .filter((sp) => {
            const meta = this.allPlayers[sp.id];
            if (!meta) return false;
            return sp.stamina < 82 && (meta.ca >= 68 || meta.age >= 30);
          })
          .sort((a, b) => {
            const caA = this.allPlayers[a.id]?.ca ?? 60;
            const caB = this.allPlayers[b.id]?.ca ?? 60;
            return caB + (100 - b.stamina) * 0.5 - (caA + (100 - a.stamina) * 0.5);
          })[0];

        if (starToRest) {
          const replacement = this.pickBestBenchReplacement(side, starToRest.position, undefined, false, {
            preferYouthMaxAge: cfg.preferYouthOnFatigue ? youthMaxAge : undefined,
          });
          if (replacement) {
            stepResult = handleRecommendation(
              `REST_STAR:${starToRest.id}`,
              'REST_STAR',
              'medium',
              starToRest,
              replacement,
              'Istirahatkan Pemain Inti',
              'Rest Key Player',
              `Tim unggul nyaman (+${scoreDiff}). Istirahatkan ${starToRest.name} (${Math.round(starToRest.stamina)}% stamina) dan masukkan ${replacement.name}.`,
              `Comfortable +${scoreDiff} lead. Rest ${starToRest.name} (${Math.round(starToRest.stamina)}% stamina) and bring on ${replacement.name}.`,
              true,
            );
            if (stepResult === 'SUBBED') continue;
            if (!effectiveEnabled && stepResult === 'ADVICED') return madeCount;
          }
        }
      }

      // 6. Poor Performance Trigger (HT if awful <5.8, otherwise Minute >= 55 or 50 under CHASE_GOALS)
      const poorMin = cfg.preset === 'CHASE_GOALS' ? 50 : 55;
      const ratingCut = isHalfTime ? 5.8 : this.assistantTacticalRating >= 75 ? 6.1 : 5.9;
      if (isHalfTime || min >= poorMin) {
        const struggling = [...teamPlayers]
          .filter((p) => p.rating < ratingCut && p.minutesPlayed >= (isHalfTime ? 30 : 35))
          .sort((a, b) => a.rating - b.rating)[0];
        if (struggling) {
          const replacement = this.pickBestBenchReplacement(side, struggling.position, undefined, false, {
            preferAttackingImpact: cfg.preset === 'CHASE_GOALS',
          });
          if (replacement) {
            stepResult = handleRecommendation(
              `POOR_RATING:${struggling.id}`,
              'POOR_RATING',
              'medium',
              struggling,
              replacement,
              `Performa Menurun (${struggling.rating.toFixed(1)})`,
              `Underperforming (${struggling.rating.toFixed(1)})`,
              `${struggling.name} tampil di bawah standar (rating ${struggling.rating.toFixed(1)}). Pertimbangkan ${replacement.name}.`,
              `${struggling.name} is struggling (rating ${struggling.rating.toFixed(1)}). Consider bringing on ${replacement.name}.`,
              cfg.subPoorPerformance,
            );
            if (stepResult === 'SUBBED') continue;
          }
        }
      }

      // Nothing else eligible in this pass
      break;
    }

    return madeCount;
  }

  private getMinute(): number {
    if (this.activeReplay) return this.activeReplay.clip.minute;
    if (this.activeVarReview) return this.activeVarReview.minute;
    const effectiveSec = this.frozenClockSeconds !== null ? this.frozenClockSeconds : this.matchSeconds;
    return Math.min(90, Math.floor(effectiveSec / 60) + (this.phase === 'PRE_MATCH' ? 0 : 1));
  }

  private getDefendingGoalkeeper(defSide: 'home' | 'away'): SimPlayer | undefined {
    const defClubId = defSide === 'home' ? this.homeClub.id : this.awayClub.id;
    return (
      this.simPlayers.find((p) => p.side === defSide && p.clubId === defClubId && !p.redCard && p.position === 'GK') ??
      this.simPlayers.find((p) => p.side === defSide && p.clubId === defClubId && !p.redCard && p.slotIndex === 0)
    );
  }

  private buildThrowInRestart(throwSide: 'home' | 'away', spotX: number, isTopOut: boolean): void {
    const clampedSpotX = clamp(spotX, 2.5, PITCH_W - 2.5);
    const boundaryY = isTopOut ? 0 : PITCH_H;
    const standOffY = isTopOut ? -1.5 : PITCH_H + 1.5;

    this.ball.x = clampedSpotX;
    this.ball.y = boundaryY;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.z = 0;
    this.ball.curveX = 0;
    this.ball.curveY = 0;
    this.ball.trail = [];
    this.ball.shotInFlight = false;
    this.ball.shotMeta = undefined;
    this.ball.ownerId = null;
    this.ball.gkInHands = false;
    this.ball.gkHoldTimer = 0;
    this.ball.passFromId = null;
    this.ball.passTargetId = null;

    this.setRefereePoint(throwSide === 'home' ? 0 : Math.PI, 'THROW_IN', 1.2);
    const taker = this.findNearestOutfield(throwSide, clampedSpotX, boundaryY);
    if (!taker) return;

    this.setPieceTakerId = taker.id;
    taker.setPiecePose = 'OVERHEAD_THROW';

    const dir = throwSide === 'home' ? 1 : -1;
    const inwardY = isTopOut ? 1 : -1;
    const ensureClearance = (tx: number, ty: number): { x: number; y: number } => {
      let cx = clamp(tx, 4, PITCH_W - 4);
      let cy = clamp(ty, 4, PITCH_H - 4);
      const d = dist(cx, cy, clampedSpotX, boundaryY);
      if (d < 8.4) {
        const dx = cx - clampedSpotX;
        const dy = cy - boundaryY;
        const len = Math.hypot(dx, dy);
        if (len > 0.25) {
          cx = clamp(clampedSpotX + (dx / len) * 8.6, 4, PITCH_W - 4);
          cy = clamp(boundaryY + (dy / len) * 8.6, 4, PITCH_H - 4);
        }
        // If corner clamp still keeps player within 8.0 units, push cleanly inward along Y
        if (dist(cx, cy, clampedSpotX, boundaryY) < 8.2) {
          cy = clamp(boundaryY + inwardY * 8.8, 4, PITCH_H - 4);
        }
      }
      return { x: cx, y: cy };
    };

    const supportSlots = [
      ensureClearance(clampedSpotX + dir * 9.5, boundaryY + inwardY * 6.0),
      ensureClearance(clampedSpotX + dir * 15.0, boundaryY + inwardY * 3.8),
      ensureClearance(clampedSpotX - dir * 8.0, boundaryY + inwardY * 7.2),
    ];

    const supportAssignments: Record<string, { x: number; y: number }> = {};
    const nearestMates = this.simPlayers
      .filter((p) => p.side === throwSide && !p.redCard && p.id !== taker.id && p.position !== 'GK')
      .sort((a, b) => dist(a.x, a.y, clampedSpotX, boundaryY) - dist(b.x, b.y, clampedSpotX, boundaryY));

    const assignedSupportIds = new Set<string>();
    nearestMates.slice(0, 3).forEach((m, idx) => {
      assignedSupportIds.add(m.id);
      supportAssignments[m.id] = supportSlots[idx];
    });

    for (const pl of this.simPlayers) {
      if (pl.redCard || pl.id === taker.id || assignedSupportIds.has(pl.id)) continue;
      if (pl.position === 'GK') {
        supportAssignments[pl.id] = { x: pl.x, y: pl.y };
        continue;
      }
      const dSpot = dist(pl.x, pl.y, clampedSpotX, boundaryY);
      if (dSpot < 8.4) {
        supportAssignments[pl.id] = ensureClearance(pl.x, pl.y);
      } else {
        supportAssignments[pl.id] = { x: clamp(pl.x, 3, PITCH_W - 3), y: clamp(pl.y, 3, PITCH_H - 3) };
      }
    }

    const takerAlreadyReady = dist(taker.x, taker.y, clampedSpotX, standOffY) <= 1.5;
    if (takerAlreadyReady) {
      taker.x = clampedSpotX;
      taker.y = standOffY;
      taker.vx = 0;
      taker.vy = 0;
    }

    this.activeRestart = {
      kind: 'THROW_IN',
      side: throwSide,
      takerId: taker.id,
      spotX: clampedSpotX,
      spotY: standOffY,
      outBallX: clampedSpotX,
      outBallY: boundaryY,
      stage: takerAlreadyReady ? 'PREP' : 'FETCH',
      phaseTimer: takerAlreadyReady ? 0.36 : 0,
      timer: 1.2,
      takerReady: takerAlreadyReady,
      supportAssignments,
    };
  }

  private pushEvent(e: Omit<MatchEvent, 'id' | 'minute'>) {
    this.eventRevision += 1;
    this.events.unshift({
      ...e,
      id: `ev_${this.eventRevision}_${Math.random().toString(36).slice(2, 6)}`,
      minute: this.getMinute(),
    });
    if (this.events.length > 90) this.events.length = 90;
  }

  private isPlayingPhase(): boolean {
    return this.phase === 'FIRST_HALF' || this.phase === 'SECOND_HALF';
  }

  public getMotionSnapshot(): MotionEngineSnapshot {
    return this.motionEngine.getSnapshot();
  }

  public getMotionPlugins(): MotionPluginInfo[] {
    return this.motionEngine.getPlugins();
  }

  public setMotionPluginEnabled(pluginId: string, enabled: boolean): void {
    this.motionEngine.setPluginEnabled(pluginId, enabled);
  }

  public setMotionPreset(preset: MotionPreset): void {
    this.motionEngine.applyPreset(preset);
  }

  public registerMotionPlugin(plugin: MotionPlugin): void {
    this.motionEngine.registerPlugin(plugin);
  }

  private finalizeSubstitutionSwaps(): void {
    if (this.activeSubSwaps.length > 0) {
      for (const swap of this.activeSubSwaps) {
        const incoming = this.simPlayers.find((p) => p.id === swap.inPlayerId && !p.redCard);
        if (incoming) {
          incoming.x = swap.targetX;
          incoming.y = swap.targetY;
          incoming.vx = 0;
          incoming.vy = 0;
          incoming.targetX = swap.targetX;
          incoming.targetY = swap.targetY;
          incoming.strideAmplitude = 0;
        }
      }
      this.activeSubSwaps = [];
    }
    this.subPauseTimer = 0;
    this.pendingSubSwapTrigger = false;
  }

  private updateSubstitutionSwaps(realDt: number, animDt: number): void {
    this.visualClock += realDt;
    this.updateVisualTimersAndOfficials(realDt);

    // Pause ball movement smoothly at the stoppage spot during the touchline swap
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.z = Math.max(0, this.ball.z * (1 - Math.min(1, animDt * 12)));

    let allDone = true;
    for (const swap of this.activeSubSwaps) {
      swap.progress = clamp(swap.progress + animDt / Math.max(0.25, swap.duration), 0, 1);
      if (swap.progress < 1) allDone = false;

      // Smooth cubic ease-in-out for organic 60fps jogging motion
      const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

      // 1. Outgoing player dot jogs smoothly toward the central touchline (0.0 -> 0.88)
      const outT = easeInOut(clamp(swap.progress / 0.88, 0, 1));
      const nextOutX = swap.outStartX + (swap.touchlineX - swap.outStartX) * outT;
      const nextOutY = swap.outStartY + (swap.touchlineY - swap.outStartY) * outT;
      swap.outVx = (nextOutX - swap.outX) / Math.max(0.008, animDt);
      swap.outVy = (nextOutY - swap.outY) / Math.max(0.008, animDt);
      if (Math.hypot(swap.outVx, swap.outVy) > 0.25) {
        swap.outFacing = Math.atan2(swap.outVy, swap.outVx);
        swap.outStridePhase = (swap.outStridePhase + animDt * 10.5) % (Math.PI * 2);
      }
      swap.outX = nextOutX;
      swap.outY = nextOutY;

      // 2. Incoming substitute dot jogs from the bench into their assigned tactical zone (0.14 -> 1.0)
      const incoming = this.simPlayers.find((p) => p.id === swap.inPlayerId && !p.redCard);
      if (incoming) {
        const inT = easeInOut(clamp((swap.progress - 0.14) / 0.86, 0, 1));
        const nextInX = swap.benchX + (swap.targetX - swap.benchX) * inT;
        const nextInY = swap.benchY + (swap.targetY - swap.benchY) * inT;
        incoming.vx = (nextInX - incoming.x) / Math.max(0.008, animDt);
        incoming.vy = (nextInY - incoming.y) / Math.max(0.008, animDt);
        const spd = Math.hypot(incoming.vx, incoming.vy);
        if (spd > 0.25) {
          incoming.facing = Math.atan2(incoming.vy, incoming.vx);
          incoming.stridePhase = (incoming.stridePhase + animDt * 11.2) % (Math.PI * 2);
          incoming.strideAmplitude = clamp(spd / 7.5, 0.2, 0.95);
        } else {
          incoming.strideAmplitude *= 0.85;
        }
        incoming.x = nextInX;
        incoming.y = nextInY;
        incoming.targetX = swap.targetX;
        incoming.targetY = swap.targetY;
      }
    }

    this.subPauseTimer = Math.max(0, this.subPauseTimer - animDt);
    if (allDone || this.subPauseTimer <= 0) {
      this.finalizeSubstitutionSwaps();
    }
  }

  public step(dt: number, speedMultiplier = 1, skipAnimations = false, fastTrack = false) {
    this.currentStepSpeed = speedMultiplier;
    this.currentStepFastTrack = fastTrack;
    this.currentStepSkipAnims = skipAnimations;

    if (!this.isPlayingPhase()) return;

    // Tick Fourth Official broadcast board timer (2.2s real time at 1x, compressed at 2x/4x, skipped on Instant Result)
    if (this.substitutionBoard) {
      if (skipAnimations || fastTrack) {
        this.substitutionBoard = null;
      } else {
        const boardRate = speedMultiplier >= 4 ? 2.4 : speedMultiplier >= 2 ? 1.45 : 1.0;
        this.substitutionBoard.timer -= dt * boardRate;
        if (this.substitutionBoard.timer <= 0) {
          this.substitutionBoard = null;
        }
      }
    }

    if (this.activeReplay && !skipAnimations) {
      this.stepReplay(dt);
      return;
    }
    if (this.activeReplay && skipAnimations) {
      this.skipReplay();
    }

    // Trigger queued mid-shot substitution swap right when the shot resolves at the next stoppage
    if (this.pendingSubSwapTrigger && !this.ball.shotInFlight) {
      this.pendingSubSwapTrigger = false;
      if (skipAnimations || fastTrack || speedMultiplier >= 4) {
        this.finalizeSubstitutionSwaps();
      } else if (this.activeSubSwaps.length > 0) {
        this.subPauseTimer = Math.max(this.subPauseTimer, 1.2);
        this.officials.referee.whistleTimer = Math.max(this.officials.referee.whistleTimer, 0.55);
      }
    }

    // Handle active 2D touchline substitution swap animation (~1.2s at 1x, compressed at 2x, skipped at 4x / Instant Result)
    if (this.activeSubSwaps.length > 0 && !this.pendingSubSwapTrigger) {
      if (skipAnimations || fastTrack || speedMultiplier >= 4) {
        this.finalizeSubstitutionSwaps();
      } else if (this.subPauseTimer > 0 && !this.activeVarReview && !this.activeCelebration) {
        const animDt = speedMultiplier >= 2 ? dt * 3.0 : dt;
        this.updateSubstitutionSwaps(dt, animDt);
        return;
      }
    }

    const subSteps = Math.max(1, Math.min(8, Math.round(speedMultiplier)));
    const stepDt = dt * (speedMultiplier / subSteps);

    for (let s = 0; s < subSteps; s++) {
      this.fixedTick(stepDt, skipAnimations, fastTrack);
      if (
        !this.isPlayingPhase() ||
        (this.activeReplay && !skipAnimations) ||
        (this.subPauseTimer > 0 && !skipAnimations && !fastTrack && speedMultiplier < 4)
      ) {
        break;
      }
    }

    // Unified kinematics are updated directly on SimPlayer inside fixedTick when !fastTrack
    // (no separate 5-plugin motion engine pass, preventing fastTrack velocity spikes & double trails)
  }

  public setAutoReplayEnabled(enabled: boolean): void {
    this.autoReplayEnabled = enabled;
  }

  public startReplay(clipId?: string, manual = true): boolean {
    if (this.goalReplays.length === 0) return false;
    const clip = clipId
      ? this.goalReplays.find((c) => c.id === clipId)
      : this.goalReplays[this.goalReplays.length - 1];
    if (!clip || clip.frames.length < 2) return false;
    const preservePendingKickoff = !manual ? true : Boolean(this.activeReplay?.pendingKickoffOnExit);
    this.activeReplay = {
      clip,
      cursor: 0,
      speed: 0.75,
      manual,
      pendingKickoffOnExit: preservePendingKickoff,
    };
    return true;
  }

  public skipReplay(): void {
    if (!this.activeReplay) return;
    const shouldKickoff = this.activeReplay.pendingKickoffOnExit;
    this.activeReplay = null;
    if (shouldKickoff) {
      this.resetKickoffPositions(this.restartSide);
    } else if (this.frozenClockSeconds !== null) {
      this.matchSeconds = this.frozenClockSeconds;
      this.frozenClockSeconds = null;
    }
  }

  public rewatchReplay(): void {
    if (this.activeReplay) {
      this.activeReplay.cursor = 0;
    } else if (this.goalReplays.length > 0) {
      this.startReplay(undefined, true);
    }
  }

  public setReplaySpeed(speed: ReplaySpeed): void {
    if (!this.activeReplay) return;
    this.activeReplay.speed = speed;
  }

  public seekReplay(progress01: number): void {
    if (!this.activeReplay) return;
    const p = clamp(progress01, 0, 1);
    this.activeReplay.cursor = p * this.activeReplay.clip.duration;
  }

  public stepReplay(dt: number): void {
    const ar = this.activeReplay;
    if (!ar) return;
    const delta = Math.min(0.06, Math.max(0, dt)) * ar.speed;
    ar.cursor += delta;
    this.visualClock += delta;
    // Brief 0.42s hold on final celebration frame before smoothly exiting replay
    if (ar.cursor >= ar.clip.duration + 0.42) {
      const shouldKickoff = ar.pendingKickoffOnExit;
      this.activeReplay = null;
      if (shouldKickoff) {
        this.resetKickoffPositions(this.restartSide);
      } else if (this.frozenClockSeconds !== null) {
        this.matchSeconds = this.frozenClockSeconds;
        this.frozenClockSeconds = null;
      }
    }
  }

  public getInterpolatedReplayFrame(): ReplayFrame | null {
    const ar = this.activeReplay;
    if (!ar) return null;
    const frames = ar.clip.frames;
    if (frames.length === 0) return null;
    if (frames.length === 1) return frames[0];

    const tClamped = clamp(ar.cursor, 0, ar.clip.duration);
    // Find surrounding keyframes (hard iteration cap prevents any freeze)
    let lo = 0;
    let hi = frames.length - 1;
    let searchIter = 0;
    const maxSearchIterations = 64;
    while (lo + 1 < hi && searchIter < maxSearchIterations) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].t <= tClamped) lo = mid;
      else hi = mid;
      searchIter++;
    }
    const f0 = frames[lo];
    const f1 = frames[hi];
    const span = Math.max(0.0001, f1.t - f0.t);
    const alpha = clamp((tClamped - f0.t) / span, 0, 1);

    const p1Map = new Map<string, ReplayPlayerFrame>();
    for (const p of f1.players) p1Map.set(p.id, p);

    const players: ReplayPlayerFrame[] = f0.players.map((p0) => {
      const p1 = p1Map.get(p0.id);
      if (!p1) return p0;
      return {
        id: p0.id,
        x: p0.x + (p1.x - p0.x) * alpha,
        y: p0.y + (p1.y - p0.y) * alpha,
        vx: p0.vx + (p1.vx - p0.vx) * alpha,
        vy: p0.vy + (p1.vy - p0.vy) * alpha,
        facing: lerpAngle(p0.facing, p1.facing, alpha),
        kickPulse: p0.kickPulse + (p1.kickPulse - p0.kickPulse) * alpha,
        slideTimer: p0.slideTimer + (p1.slideTimer - p0.slideTimer) * alpha,
        slideDirX: p0.slideDirX + (p1.slideDirX - p0.slideDirX) * alpha,
        slideDirY: p0.slideDirY + (p1.slideDirY - p0.slideDirY) * alpha,
        diveTimer: p0.diveTimer + (p1.diveTimer - p0.diveTimer) * alpha,
        diveDirY: alpha < 0.5 ? p0.diveDirY : p1.diveDirY,
        diveReach: p0.diveReach + (p1.diveReach - p0.diveReach) * alpha,
        jumpTimer: p0.jumpTimer + (p1.jumpTimer - p0.jumpTimer) * alpha,
        feintTimer: p0.feintTimer + (p1.feintTimer - p0.feintTimer) * alpha,
        blockTimer: p0.blockTimer + (p1.blockTimer - p0.blockTimer) * alpha,
        celebrating: alpha < 0.5 ? p0.celebrating : p1.celebrating,
        setPiecePose: alpha < 0.5 ? p0.setPiecePose : p1.setPiecePose,
      };
    });

    const useF1 = alpha >= 0.5;
    return {
      t: tClamped,
      ball: {
        x: f0.ball.x + (f1.ball.x - f0.ball.x) * alpha,
        y: f0.ball.y + (f1.ball.y - f0.ball.y) * alpha,
        z: f0.ball.z + (f1.ball.z - f0.ball.z) * alpha,
        spinAngle: f0.ball.spinAngle + (f1.ball.spinAngle - f0.ball.spinAngle) * alpha,
        ownerId: useF1 ? f1.ball.ownerId : f0.ball.ownerId,
        shotInFlight: useF1 ? f1.ball.shotInFlight : f0.ball.shotInFlight,
        shotFlavor: useF1 ? f1.ball.shotFlavor : f0.ball.shotFlavor,
        gkInHands: useF1 ? f1.ball.gkInHands : f0.ball.gkInHands,
        trail: useF1 ? f1.ball.trail : f0.ball.trail,
      },
      players,
      referee: {
        x: f0.referee.x + (f1.referee.x - f0.referee.x) * alpha,
        y: f0.referee.y + (f1.referee.y - f0.referee.y) * alpha,
        facing: lerpAngle(f0.referee.facing, f1.referee.facing, alpha),
        whistleTimer: f0.referee.whistleTimer + (f1.referee.whistleTimer - f0.referee.whistleTimer) * alpha,
        pointAngle: useF1 ? f1.referee.pointAngle : f0.referee.pointAngle,
        pointTimer:
          (f0.referee.pointTimer ?? 0) + ((f1.referee.pointTimer ?? 0) - (f0.referee.pointTimer ?? 0)) * alpha,
      },
      topAssistant: {
        x: f0.topAssistant.x + (f1.topAssistant.x - f0.topAssistant.x) * alpha,
        y: f0.topAssistant.y + (f1.topAssistant.y - f0.topAssistant.y) * alpha,
        flagTimer: f0.topAssistant.flagTimer + (f1.topAssistant.flagTimer - f0.topAssistant.flagTimer) * alpha,
        reason: useF1 ? f1.topAssistant.reason : f0.topAssistant.reason,
      },
      bottomAssistant: {
        x: f0.bottomAssistant.x + (f1.bottomAssistant.x - f0.bottomAssistant.x) * alpha,
        y: f0.bottomAssistant.y + (f1.bottomAssistant.y - f0.bottomAssistant.y) * alpha,
        flagTimer: f0.bottomAssistant.flagTimer + (f1.bottomAssistant.flagTimer - f0.bottomAssistant.flagTimer) * alpha,
        reason: useF1 ? f1.bottomAssistant.reason : f0.bottomAssistant.reason,
      },
      netRipple:
        f0.netRipple && f1.netRipple && f0.netRipple.side === f1.netRipple.side
          ? {
              side: f0.netRipple.side,
              impactY: f0.netRipple.impactY + (f1.netRipple.impactY - f0.netRipple.impactY) * alpha,
              intensity: f0.netRipple.intensity + (f1.netRipple.intensity - f0.netRipple.intensity) * alpha,
              phase: f0.netRipple.phase + (f1.netRipple.phase - f0.netRipple.phase) * alpha,
            }
          : useF1
          ? f1.netRipple
          : f0.netRipple,
      pitchEffects: useF1 ? f1.pitchEffects : f0.pitchEffects,
      slideTrail: useF1 ? f1.slideTrail : f0.slideTrail,
      crowdEnergy: f0.crowdEnergy + (f1.crowdEnergy - f0.crowdEnergy) * alpha,
    };
  }

  private captureReplayFrame(): ReplayFrame {
    return {
      t: this.visualClock,
      ball: {
        x: this.ball.x,
        y: this.ball.y,
        z: this.ball.z,
        spinAngle: this.ball.spinAngle,
        ownerId: this.ball.ownerId,
        shotInFlight: this.ball.shotInFlight,
        shotFlavor: this.ball.shotMeta?.flavor,
        gkInHands: this.ball.gkInHands,
        trail: this.ball.trail.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
      },
      players: this.simPlayers
        .filter((p) => !p.redCard)
        .map((p) => ({
          id: p.id,
          x: p.x,
          y: p.y,
          vx: p.vx,
          vy: p.vy,
          facing: p.facing,
          kickPulse: p.kickPulse,
          slideTimer: p.slideTimer,
          slideDirX: p.slideDirX,
          slideDirY: p.slideDirY,
          diveTimer: p.diveTimer,
          diveDirY: p.diveDirY,
          diveReach: p.diveReach,
          jumpTimer: p.jumpTimer,
          feintTimer: p.feintTimer,
          blockTimer: p.blockTimer,
          celebrating: p.celebrating,
          setPiecePose: p.setPiecePose,
        })),
      referee: {
        x: this.officials.referee.x,
        y: this.officials.referee.y,
        facing: this.officials.referee.facing,
        whistleTimer: this.officials.referee.whistleTimer,
        pointAngle: this.officials.referee.pointAngle,
        pointTimer: this.officials.referee.pointTimer,
      },
      topAssistant: { ...this.officials.topAssistant },
      bottomAssistant: { ...this.officials.bottomAssistant },
      netRipple: this.netRipple ? { ...this.netRipple } : null,
      pitchEffects: this.pitchEffects.slice(-24).map((fx) => ({ ...fx })),
      slideTrail: this.activeCelebration ? this.activeCelebration.slideTrail.map((pt) => ({ ...pt })) : [],
      crowdEnergy: this.crowdEnergy,
    };
  }

  private recordReplaySample(dt: number): void {
    this.replaySampleAccum += dt;
    if (this.replaySampleAccum < this.REPLAY_SAMPLE_STEP) return;
    this.replaySampleAccum = 0;

    const frame = this.captureReplayFrame();
    this.replayBuffer.push(frame);
    if (this.replayBuffer.length > this.REPLAY_MAX_BUFFER_FRAMES) {
      this.replayBuffer.shift();
    }

    if (this.pendingReplayGoal) {
      this.pendingReplayGoal.tailFrames.push(frame);
      this.pendingReplayGoal.tailRemaining -= this.REPLAY_SAMPLE_STEP;
      if (this.pendingReplayGoal.tailRemaining <= 0) {
        this.finalizePendingReplayClip();
      }
    }
  }

  private finalizePendingReplayClip(): void {
    const pg = this.pendingReplayGoal;
    if (!pg) return;
    this.pendingReplayGoal = null;

    const raw = [...pg.preFrames, ...pg.tailFrames];
    if (raw.length < 2) return;
    const t0 = raw[0].t;
    const normalized: ReplayFrame[] = raw.map((f, idx) => ({
      ...f,
      t: Math.max(idx * 0.01, f.t - t0),
    }));
    const duration = normalized[normalized.length - 1].t;
    const goalIdx = Math.max(0, pg.preFrames.length - 1);
    const goalOffsetSec = normalized[Math.min(goalIdx, normalized.length - 1)].t;

    const clip: GoalReplayClip = {
      id: pg.id,
      minute: pg.minute,
      scoringSide: pg.scoringSide,
      clubName: pg.clubName,
      clubShortName: pg.clubShortName,
      scorerId: pg.scorerId,
      scorerName: pg.scorerName,
      assisterName: pg.assisterName,
      xG: pg.xG,
      flavor: pg.flavor,
      scoreAfter: pg.scoreAfter,
      duration: Math.max(0.8, duration),
      goalOffsetSec,
      frames: normalized,
    };
    this.goalReplays.push(clip);
    if (this.goalReplays.length > 14) {
      this.goalReplays.shift();
    }
  }

  private setRefereePoint(
    angle: number,
    reason: 'THROW_IN' | 'CORNER' | 'GOAL_KICK' | 'FREE_KICK',
    duration = 1.45,
  ): void {
    this.officials.referee.pointAngle = angle;
    this.officials.referee.pointTimer = duration;
    this.officials.referee.pointReason = reason;
  }

  private spawnTurfAndRainFx(x: number, y: number, angle: number, includeDivot = true): void {
    if (includeDivot) {
      this.pitchEffects.push({
        kind: 'TURF_DIVOT',
        x,
        y,
        angle,
        timer: 0.44,
        maxTimer: 0.44,
      });
    }
    if (this.weather === 'TROPICAL_RAIN') {
      this.pitchEffects.push({
        kind: 'RAIN_SPLASH',
        x,
        y,
        angle,
        timer: 0.36,
        maxTimer: 0.36,
      });
    }
  }

  private spawnCameraFlashBurst(count = 7): void {
    for (let i = 0; i < count; i++) {
      const topStand = Math.random() < 0.5;
      const fx = 6 + Math.random() * (PITCH_W - 12);
      const fy = topStand ? -2.2 - Math.random() * 1.4 : PITCH_H + 2.2 + Math.random() * 1.4;
      const dur = 0.22 + Math.random() * 0.26;
      this.pitchEffects.push({
        kind: 'CAMERA_FLASH',
        x: fx,
        y: fy,
        timer: dur,
        maxTimer: dur,
        angle: Math.random() * Math.PI,
      });
    }
  }

  private countClubPreMatchInjured(clubId: string): number {
    let count = 0;
    for (const pl of Object.values(this.allPlayers)) {
      if (pl.clubId === clubId && !pl.isAcademy && pl.injuryDays > 0) count++;
    }
    return count;
  }

  private inflictMatchInjury(
    victim: SimPlayer,
    cause: 'TACKLE' | 'FATIGUE' | 'AGGRAVATION',
    forceSevere = false,
  ): void {
    if (victim.redCard || (cause !== 'AGGRAVATION' && victim.injuryCooldown > 0)) return;
    const teamInjCount = victim.side === 'home' ? this.homeDynamicInjuries : this.awayDynamicInjuries;
    const preMatchInjured = this.countClubPreMatchInjured(victim.clubId);
    // Keep active squad injuries realistic (1-3 players at a time, never half the squad)
    if (
      cause !== 'AGGRAVATION' &&
      (victim.injurySeverity === 'NONE' || victim.injurySeverity === 'NIGGLE') &&
      (teamInjCount >= 2 || preMatchInjured + teamInjCount >= 3)
    ) {
      return;
    }

    const escalate = forceSevere || victim.injurySeverity === 'KNOCK' || cause === 'AGGRAVATION';
    const rolled = rollTieredInjury(cause, escalate);
    const nextSeverity: 'KNOCK' | 'SEVERE' =
      escalate || rolled.tier !== 'MINOR_KNOCK' ? 'SEVERE' : 'KNOCK';

    const labelId =
      cause === 'AGGRAVATION' && victim.injuryLabelId
        ? `${victim.injuryLabelId} (Parah)`
        : rolled.labelId;
    const labelEn =
      cause === 'AGGRAVATION' && victim.injuryLabelEn
        ? `${victim.injuryLabelEn} (Worsened)`
        : rolled.labelEn;

    if (victim.injurySeverity === 'NONE' || victim.injurySeverity === 'NIGGLE') {
      if (victim.side === 'home') this.homeDynamicInjuries++;
      else this.awayDynamicInjuries++;
    }

    victim.injurySeverity = nextSeverity;
    victim.injuryHealth =
      nextSeverity === 'SEVERE'
        ? Math.round(14 + Math.random() * 19)
        : Math.round(48 + Math.random() * 20);
    victim.injuryLabelId = labelId;
    victim.injuryLabelEn = labelEn;
    victim.injuryRecoveryDays = rolled.days;
    victim.injuryCooldown = 18;
    // Minor knock reduces stamina by 18% immediately; severe injury takes an even deeper physical toll
    victim.stamina = Math.max(
      30,
      nextSeverity === 'SEVERE' ? victim.stamina * 0.72 : victim.stamina * 0.82,
    );

    this.matchInjuriesLog.set(victim.id, {
      playerId: victim.id,
      playerName: victim.name,
      clubId: victim.clubId,
      severity: nextSeverity,
      tier: rolled.tier,
      recoveryDays: victim.injuryRecoveryDays,
      labelId,
      labelEn,
    });

    this.pitchEffects.push({
      kind: 'MEDICAL_ALERT',
      x: victim.x,
      y: victim.y,
      timer: 1.45,
      maxTimer: 1.45,
      color: nextSeverity === 'SEVERE' ? '#EF4444' : '#F97316',
    });

    this.highlightHoldTimer = Math.max(this.highlightHoldTimer, nextSeverity === 'SEVERE' ? 2.4 : 1.6);
    const club = victim.side === 'home' ? this.homeClub : this.awayClub;
    this.pushEvent({
      type: 'Injury',
      clubId: club.id,
      playerId: victim.id,
      textId:
        nextSeverity === 'SEVERE'
          ? `CEDERA SERIUS! ${victim.name} (${club.shortName}) mengalami ${labelId.toLowerCase()} (~${rolled.days} hari) dan tidak dapat melanjutkan laga!`
          : `Benturan Ringan! ${victim.name} (${club.shortName}) mengalami ${labelId.toLowerCase()} (-18% Kecepatan & Stamina, ~${rolled.days} hari).`,
      textEn:
        nextSeverity === 'SEVERE'
          ? `FORCED INJURY! ${victim.name} (${club.shortName}) suffers a ${labelEn.toLowerCase()} (~${rolled.days}d) and cannot continue!`
          : `Minor Knock! ${victim.name} (${club.shortName}) picks up a ${labelEn.toLowerCase()} (-18% Pace & Stamina, ~${rolled.days}d).`,
    });

    if (victim.side === this.userSide) {
      this.recentInjuryAlert = {
        playerId: victim.id,
        playerName: victim.name,
        position: victim.position,
        severity: nextSeverity,
        health: victim.injuryHealth,
        labelId,
        labelEn,
        recoveryDays: victim.injuryRecoveryDays,
        minute: this.getMinute(),
        timer: nextSeverity === 'SEVERE' ? 30 : 12,
      };
      this.highlightHoldTimer = Math.max(this.highlightHoldTimer, 2.4);
      // In fast-track / instant-result mode OR when user Auto-Sub Injury Protection is ON,
      // substitute severely injured players immediately (fallback to 10-man withdrawal only in fast-track).
      const autoSubSevereAllowed =
        victim.side !== this.userSide
          ? this.currentStepFastTrack
          : this.currentStepFastTrack ||
            (this.autoSubConfig.enabled && (this.autoSubConfig.subOnInjury ?? true));
      if (nextSeverity === 'SEVERE' && autoSubSevereAllowed) {
        const rep = this.pickBestBenchReplacement(
          victim.side,
          victim.position,
          undefined,
          victim.position === 'GK',
        );
        const useConc = this.canMakeConcussionSub(victim.side, victim.id);
        const subOk = rep ? this.makeSubstitution(victim.side, victim.id, rep.id, useConc) : false;
        if (!subOk && this.currentStepFastTrack) {
          this.withdrawInjuredPlayer(victim.side, victim.id);
        }
      } else if (nextSeverity !== 'SEVERE') {
        this.evaluateAssistantAndAutoSub(true);
      }
    }
  }

  private evaluateInMatchFatigueAndAggravationInjuries(): void {
    const min = this.getMinute();
    if (min - this.lastInjuryCheckMinute < 2) return;
    this.lastInjuryCheckMinute = min;

    for (const p of this.simPlayers) {
      if (p.redCard) continue;
      if (p.injuryCooldown > 0) p.injuryCooldown = Math.max(0, p.injuryCooldown - 2);

      const rawPlayer = this.allPlayers[p.id];
      const proneness = rawPlayer ? getPlayerInjuryProneness(rawPlayer) : 9;
      const proneMult = clamp(proneness / 10, 0.45, 2.0);

      // Existing knocks gradually deteriorate if player is forced to continue playing
      if (p.injurySeverity === 'KNOCK') {
        const drop = 0.6 + Math.random() * 0.6 + (p.stamina < 58 ? 0.5 : 0);
        p.injuryHealth = clamp(p.injuryHealth - drop, 15, 100);
        if (p.injuryHealth < 34) {
          this.inflictMatchInjury(p, 'AGGRAVATION', true);
          continue;
        }
      } else if (p.injurySeverity === 'NIGGLE') {
        p.injuryHealth = clamp(p.injuryHealth - (0.35 + (p.stamina < 60 ? 0.35 : 0)), 42, 100);
        if (
          this.fatigueInjuryCountBySide[p.side] < 2 &&
          p.injuryHealth < 58 &&
          Math.random() < 0.06 * proneMult
        ) {
          this.fatigueInjuryCountBySide[p.side]++;
          this.inflictMatchInjury(p, 'FATIGUE', false);
          continue;
        }
      } else if (p.injurySeverity === 'SEVERE') {
        p.injuryHealth = clamp(p.injuryHealth - 0.8, 10, 36);
      }

      // Multi-factor fatigue strain: condition (<72% sharp spike, <60% critical), Natural Fitness / Proneness,
      // pressing & tempo intensity, fixture congestion (<=3d), veteran age >= 33 fatigued (+20%), mitigated by Sports Science & Physio
      const sideClub = p.side === 'home' ? this.homeClub : this.awayClub;
      const sideTi = (p.side === 'home' ? this.homeTactics : this.awayTactics).teamInstructions;
      const isHighTempoCounter =
        (sideTi.tempo === 'Higher' || sideTi.tempo === 'Much Higher') &&
        (Boolean(sideTi.counterAttack) || sideTi.transitionBehavior === 'FastCounter');
      const strainThreshold = isHighTempoCounter ? 78 : 72;
      const minThreshold = isHighTempoCounter ? 28 : 36;
      if (
        this.fatigueInjuryCountBySide[p.side] < 2 &&
        p.injurySeverity === 'NONE' &&
        p.position !== 'GK' &&
        p.stamina < strainThreshold &&
        min >= minThreshold &&
        Math.hypot(p.vx, p.vy) > 3.2
      ) {
        const ssLvl =
          (sideClub as Club & { facilities?: { sportsScienceLevel?: number } }).facilities?.sportsScienceLevel ?? 1;
        const medLvl =
          sideClub.finances?.medicalFacilityLevel ?? Math.max(4, (sideClub.finances?.trainingFacilityLevel ?? 10) - 1);
        const staffSkill = p.side === 'home' ? this.homeMedicalMitigationSkill : this.awayMedicalMitigationSkill;
        const multiRisk = rawPlayer
          ? computeMultiFactorInjuryMultiplier({
              player: rawPlayer,
              conditionPct: p.stamina,
              pressing: sideTi.pressing,
              tempo: sideTi.tempo,
              restDaysSinceLastMatch: p.side === 'home' ? this.homeRestDays : this.awayRestDays,
              sportsScienceLevel: ssLvl,
              medicalFacilityLevel: medLvl,
              headPhysioSkill: staffSkill,
              fitnessCoachSkill: staffSkill,
            })
          : { multiplier: proneMult, veteranOverloadApplied: false, congestionApplied: false, mitigationFactor: 1 };
        const clampedRiskMult = clamp(multiRisk.multiplier, 0.45, 2.8);
        const fatigueDepth = clamp((strainThreshold - p.stamina) / 30, 0.10, 1.05);
        const counterStrainMult = isHighTempoCounter ? 1.22 : 1.0;
        const pressingLoadMult =
          sideTi.pressing === 'Urgent' ? 1.30 : sideTi.pressing === 'High' ? 1.15 : 1.0;
        const chance =
          0.0012 * (0.45 + fatigueDepth * 1.35) * clampedRiskMult * counterStrainMult * pressingLoadMult;
        if (Math.random() < chance) {
          this.fatigueInjuryCountBySide[p.side]++;
          this.inflictMatchInjury(p, 'FATIGUE', false);
        }
      }
    }
  }

  private evaluateTeamPhases(possessingSide: 'home' | 'away' | null) {
    const evalSide = (side: 'home' | 'away'): TeamTacticalPhase => {
      const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
      const ballProg = side === 'home' ? this.ball.x / PITCH_W : (PITCH_W - this.ball.x) / PITCH_W;
      const inPoss = possessingSide === side;

      if (inPoss) {
        const fastTrans =
          tactics.teamInstructions.counterAttack ||
          tactics.teamInstructions.transitionBehavior === 'FastCounter';
        if (this.transitionTimer < 4.5 && (fastTrans || ballProg > 0.34)) {
          return 'COUNTER_ATTACK';
        }
        if (ballProg < 0.35) return 'BUILD_UP';
        if (ballProg < 0.68) return 'PROGRESSION';
        return 'FINAL_THIRD';
      }

      // Out of possession defensive phase (Modern 6-second Gegenpress Counter-Press Window)
      const ti = tactics.teamInstructions;
      const wantsCounterPress =
        ti.transitionBehavior === 'CounterPressHold' || (ti.counterPress && !ti.regroup);
      const wantsImmediateRegroup =
        ti.transitionBehavior === 'ImmediateRegroup' || (ti.regroup && !ti.counterPress);
      if (this.transitionTimer < 6.0 && wantsCounterPress && ballProg > 0.34) {
        return 'HIGH_PRESS';
      }
      if (this.transitionTimer < 4.6 && wantsImmediateRegroup) {
        return ti.defensiveLine === 'Low' ? 'LOW_BLOCK' : 'MID_BLOCK';
      }
      const engageThreshold = ti.lineOfEngagement === 'High' ? 0.50 : ti.lineOfEngagement === 'Low' ? 0.78 : 0.62;
      if (ballProg > engageThreshold && (ti.pressing === 'Urgent' || ti.pressing === 'High' || ti.lineOfEngagement === 'High')) {
        return 'HIGH_PRESS';
      }
      if (ballProg < 0.34 || ti.defensiveLine === 'Low' || ti.mentality === 'Very Defensive') {
        return 'LOW_BLOCK';
      }
      return 'MID_BLOCK';
    };

    this.homeTacticalPhase = evalSide('home');
    this.awayTacticalPhase = evalSide('away');
  }

  /**
   * Modern FM24/FM26 Coordinated Unique Marking Engine (runs every 0.35s with hysteresis)
   * Assigns distinct 1-to-1 + zonal CB/FB/DM pairs so defenders NEVER double-chase one striker
   * or leave box attackers unmarked, plus automatic partner cover-stagger.
   */
  private updateDefensiveAssignments(): void {
    (['home', 'away'] as const).forEach((defSide) => {
      const attSide: 'home' | 'away' = defSide === 'home' ? 'away' : 'home';
      const ownGoalX = defSide === 'home' ? 0 : PITCH_W;
      const prevMap = this.defensiveMarks[defSide];
      const nextMap: Record<string, { targetId: string; role: 'MARK' | 'COVER' | 'REST_DEFENCE' }> = {};

      const defenders = this.simPlayers.filter(
        (p) =>
          p.side === defSide &&
          !p.redCard &&
          (p.position === 'CB' || p.position === 'LB' || p.position === 'RB' || p.position === 'DM'),
      );
      const threats = this.simPlayers
        .filter((o) => {
          if (o.side !== attSide || o.redCard || o.position === 'GK') return false;
          const distToOurGoal = Math.abs(o.x - ownGoalX);
          const isAttacker = o.position === 'ST' || o.position === 'LW' || o.position === 'RW' || o.position === 'AM';
          return isAttacker || distToOurGoal < 44;
        })
        .sort((a, b) => {
          // Prioritize threats closest to our goal & central scoring corridor
          const scoreA =
            Math.abs(a.x - ownGoalX) +
            Math.abs(a.y - PITCH_H / 2) * 0.45 -
            (a.position === 'ST' ? 8 : a.position === 'AM' ? 4 : 0);
          const scoreB =
            Math.abs(b.x - ownGoalX) +
            Math.abs(b.y - PITCH_H / 2) * 0.45 -
            (b.position === 'ST' ? 8 : b.position === 'AM' ? 4 : 0);
          return scoreA - scoreB;
        });

      const assignedDefenders = new Set<string>();
      const primaryPresser = this.primaryPresserId[defSide];

      for (const threat of threats) {
        const threatInCentralCorridor = Math.abs(threat.y - PITCH_H / 2) < 22;
        const threatOnTopFlank = threat.y < PITCH_H * 0.46;
        let bestDef: SimPlayer | null = null;
        let bestCost = Infinity;

        for (const def of defenders) {
          if (assignedDefenders.has(def.id)) continue;
          if (def.id === primaryPresser && dist(def.x, def.y, this.ball.x, this.ball.y) < 9.5) continue;

          const d = dist(def.x, def.y, threat.x, threat.y);
          let cost = d;

          // Role-corridor discipline: CBs stay central, FBs handle flanks, DMs guard Zone 14 / AMCs
          if (def.position === 'CB') {
            if (!threatInCentralCorridor && Math.abs(threat.x - ownGoalX) > 22) cost += 18;
            if (threat.position === 'ST') cost -= 5.5;
            if (Math.abs(threat.x - ownGoalX) > 46) cost += 14;
          } else if (def.position === 'LB' || def.position === 'RB') {
            const rawSideX = defSide === 'home' ? def.baseX : 100 - def.baseX;
            const isLeftDef = rawSideX < 50;
            const sameFlank = (isLeftDef && threatOnTopFlank) || (!isLeftDef && !threatOnTopFlank);
            cost += sameFlank ? -5.0 : 15.0;
          } else if (def.position === 'DM') {
            if (threat.position === 'AM' || threat.position === 'CM') cost -= 4.5;
            if (Math.abs(threat.x - ownGoalX) < 12) cost += 8;
          }

          // Stage 5: Attribute & stamina-aware marking suitability (positioning, anticipation, stamina, runner pace match)
          const defReadQuality = clamp(
            (def.positioning * 0.42 + def.anticipation * 0.34 + def.decisions * 0.24) / 20,
            0.25,
            1.0,
          );
          cost -= (defReadQuality - 0.55) * 3.2;
          if (def.stamina < 48) {
            cost += (48 - def.stamina) * 0.12;
          }
          if (threat.intent === 'RUN_IN_BEHIND' || threat.intent === 'BOX_CRASH') {
            const paceDiff = threat.pace - def.pace;
            if (paceDiff > 2) cost += Math.min(4.0, (paceDiff - 2) * 0.55);
          }

          // Hysteresis lock bonus: stick with current mark unless a dramatically better match emerges
          if (prevMap[def.id]?.targetId === threat.id) {
            cost -= 3.6;
          }

          // Tight marking / opposition instruction boost
          if (def.instructions.markTighter || this.oppositionInstructions[threat.id]?.tightMarking) {
            cost -= 2.2;
          }

          if (cost < bestCost && d < 28) {
            bestCost = cost;
            bestDef = def;
          }
        }

        if (bestDef) {
          assignedDefenders.add(bestDef.id);
          nextMap[bestDef.id] = { targetId: threat.id, role: 'MARK' };
        }
      }

      // Any spare CB not holding a tight 1-to-1 mark becomes the automatic Cover-Stagger sweeper!
      const freeCbs = defenders.filter((d) => d.position === 'CB' && !assignedDefenders.has(d.id));
      for (const cb of freeCbs) {
        const nearestThreat = threats[0];
        if (nearestThreat) {
          nextMap[cb.id] = { targetId: nearestThreat.id, role: 'COVER' };
        }
      }

      this.defensiveMarks[defSide] = nextMap;
    });
  }

  /**
   * Real-Life SofaScore / Football Manager Match Rating Calibration
   * Typical starters land in 6.5 - 7.4; standout match winners 7.6 - 8.4; 8.5+ genuinely rare & earned.
   */
  private recomputeNormalizedRatings(): void {
    const mins = Math.max(1, this.getMinute());
    const lateMatchWeight = clamp(mins / 65, 0.25, 1.0);

    for (const p of this.simPlayers) {
      const teamGoals = p.side === 'home' ? this.homeGoals : this.awayGoals;
      const oppGoals = p.side === 'home' ? this.awayGoals : this.homeGoals;
      const goalDiff = teamGoals - oppGoals;

      let r = 6.5;

      // 1. Goals with diminishing marginal returns (prevents 1-goal tap-in from jumping straight to 8.5)
      if (p.goals >= 1) r += 0.92;
      if (p.goals >= 2) r += 0.64;
      if (p.goals >= 3) r += 0.48;
      if (p.goals >= 4) r += (p.goals - 3) * 0.32;

      // 2. Assists & creative threat
      if (p.assists >= 1) r += 0.56;
      if (p.assists >= 2) r += 0.38;
      if (p.assists >= 3) r += (p.assists - 2) * 0.26;
      r += Math.min(0.45, p.chancesCreated * 0.14 + p.openPlayKeyPasses * 0.08);

      // 3. Shot quality & missed big chance accountability
      const nonGoalSot = Math.max(0, p.shotsOnTarget - p.goals);
      r += Math.min(0.26, nonGoalSot * 0.08);
      r += Math.min(0.28, p.dribblesCompleted * 0.07);
      r -= Math.min(0.72, p.missedBigChances * 0.24);

      // 4. Passing efficiency (bounded quality modifier, NEVER uncapped per-pass inflation)
      if (p.passesAttempted >= 5) {
        const passPct = p.passesCompleted / Math.max(1, p.passesAttempted);
        const expectedPct = p.position === 'GK' ? 0.64 : p.position === 'ST' ? 0.72 : 0.80;
        const pctDelta = clamp((passPct - expectedPct) * 1.15, -0.28, 0.26);
        const volumeBonus = Math.min(0.16, (p.passesCompleted / 55) * 0.16);
        r += pctDelta + volumeBonus;
      }

      // 5. Defensive contributions
      const defContrib =
        p.tacklesWon * 0.10 +
        p.keyTackles * 0.16 +
        p.interceptions * 0.09 +
        p.blocks * 0.11 +
        p.clearances * 0.05;
      const defCap = p.position === 'CB' || p.position === 'DM' || p.position === 'LB' || p.position === 'RB' ? 0.78 : 0.45;
      r += Math.min(defCap, defContrib);

      // 6. Goalkeeper saves & shot-stopping impact
      if (p.position === 'GK') {
        r += Math.min(1.35, p.saves * 0.22 + p.penaltySaves * 0.55);
      }

      // 7. Defensive accountability (conceded goals & clean sheet reward)
      const isDefUnit = p.position === 'GK' || p.position === 'CB' || p.position === 'LB' || p.position === 'RB';
      if (p.goalsConceded > 0) {
        const perGoalPenalty = isDefUnit ? 0.28 : p.position === 'DM' ? 0.16 : 0.09;
        r -= Math.min(1.25, p.goalsConceded * perGoalPenalty);
      } else if (oppGoals === 0 && mins >= 55 && p.minutesPlayed >= 35) {
        r += isDefUnit ? 0.36 * lateMatchWeight : p.position === 'DM' ? 0.18 * lateMatchWeight : 0.06;
      }

      // 8. Discipline & fouls
      if (p.yellowCard) r -= 0.22;
      if (p.redCard) r -= 1.25;
      r -= Math.min(0.32, p.foulsCommitted * 0.06);

      // 9. Subtle match result context
      if (goalDiff > 0) r += Math.min(0.18, goalDiff * 0.08) * lateMatchWeight;
      else if (goalDiff < 0) r -= Math.min(0.22, Math.abs(goalDiff) * 0.09) * lateMatchWeight;

      // 10. Soft real-life compression above 7.8 so 8.5+ is genuinely special & 9.0+ is historic
      if (r > 7.8) {
        r = 7.8 + (r - 7.8) * 0.56;
      } else if (r < 5.6) {
        r = 5.6 - (5.6 - r) * 0.65;
      }

      p.rating = Number(clamp(r, 4.5, 9.8).toFixed(2));
    }
  }

  /**
   * Dynamic Adaptive Match Flow & Intelligent AI Manager Counter-Tactics (runs every 5 match minutes)
   * Gives matches authentic football rhythm (opening feel-out -> midfield battle -> HT shift -> late drama)
   * and ensures opponent AI proactively counters scoreline, xG dominance, and fatigue.
   */
  private evaluateAdaptiveMatchFlow(): void {
    const min = this.getMinute();
    if (min < 5 || min - this.lastAdaptiveFlowMinute < 5) return;
    this.lastAdaptiveFlowMinute = min;

    // 1. Natural Match Tempo Curve (feels alive rather than flat 90-minute monotony)
    const scoreDiffAbs = Math.abs(this.homeGoals - this.awayGoals);
    if (min <= 12) {
      this.matchTempoFactor = 1.04; // Opening intensity
    } else if (min <= 35) {
      this.matchTempoFactor = 0.96; // Tactical probing & build-up chess
    } else if (min <= 46) {
      this.matchTempoFactor = 1.05; // Pre-halftime push
    } else if (min <= 64) {
      this.matchTempoFactor = 1.02; // Post-halftime tactical battle
    } else if (min <= 78) {
      this.matchTempoFactor = scoreDiffAbs <= 1 ? 1.07 : 0.94;
    } else {
      this.matchTempoFactor = scoreDiffAbs <= 1 ? 1.14 : 0.90; // Late drama vs game management
    }

    // 2. Intelligent AI Counter-Tactics on non-user side
    const aiSide: 'home' | 'away' = this.userSide === 'home' ? 'away' : 'home';
    const aiTactics = aiSide === 'home' ? this.homeTactics : this.awayTactics;
    const aiClub = aiSide === 'home' ? this.homeClub : this.awayClub;
    const aiStats = aiSide === 'home' ? this.homeStats : this.awayStats;
    const oppStats = aiSide === 'home' ? this.awayStats : this.homeStats;
    const aiGoalDiff = aiSide === 'home' ? this.homeGoals - this.awayGoals : this.awayGoals - this.homeGoals;
    const prevMentality = aiTactics.teamInstructions.mentality;

    const aiCoach = aiClub.headCoach;
    const aiCoachRep = clamp(safeFinite(aiCoach?.reputation ?? 60, 60), 30, 99);
    const aiIsExperiencedCoach = aiCoachRep >= 72;
    const aiIsNoviceCoach = aiCoachRep < 55;
    const aiAttackingTrait = aiCoach?.attackingTendency ?? 65;
    const aiPressingTrait = aiCoach?.pressingIntensity ?? 65;
    const aiIsDefensiveCoach =
      aiCoach?.tacticalStyle === 'Low-Block Counter' ||
      aiCoach?.tacticalStyle === 'Catenaccio' ||
      aiAttackingTrait <= 52;
    const aiIsHighPressCoach =
      aiCoach?.tacticalStyle === 'Gegenpress' || aiPressingTrait >= 80;

    // Live AI outfield stamina so tired squads avoid suicidal urgent pressing late on
    const aiOutfield = this.simPlayers.filter((p) => p.side === aiSide && !p.redCard && p.position !== 'GK');
    const aiAvgStamina =
      aiOutfield.length > 0
        ? aiOutfield.reduce((sum, p) => sum + safeFinite(p.stamina, 80), 0) / aiOutfield.length
        : 80;
    const aiSquadTired = aiAvgStamina < 62;
    const oppUnderPressure = oppStats.xG - aiStats.xG;

    // Manager quality shifts reaction timing subtly (experienced coaches adapt earlier; novices react later)
    const repMinuteOffset = aiIsExperiencedCoach ? -3 : aiIsNoviceCoach ? 4 : 0;
    const chaseMinute = clamp((aiAttackingTrait >= 78 ? 66 : 70) + repMinuteOffset, 60, 76);
    const protectMinute = clamp((aiIsDefensiveCoach ? 74 : 80) + repMinuteOffset, 68, 85);

    if (min >= chaseMinute && aiGoalDiff < 0) {
      // Trailing late: push defensive line up with Attacking / High Press (respecting extreme fatigue)
      const chasingClose = aiGoalDiff >= -2;
      aiTactics.teamInstructions.mentality = 'Attacking';
      const wantsUrgent = min >= 78 || !chasingClose || aiIsHighPressCoach;
      aiTactics.teamInstructions.pressing =
        aiSquadTired && !aiIsNoviceCoach
          ? 'High'
          : wantsUrgent
          ? 'Urgent'
          : 'High';
      aiTactics.teamInstructions.defensiveLine = 'High';
      aiTactics.teamInstructions.lineOfEngagement = 'High';
      aiTactics.teamInstructions.tempo = min >= 78 || aiGoalDiff <= -2 ? 'Much Higher' : 'Higher';
      aiTactics.teamInstructions.counterPress = !aiSquadTired || min >= 83;
      aiTactics.teamInstructions.regroup = false;
    } else if (min >= protectMinute && aiGoalDiff === 1) {
      // Protecting a 1-goal lead (or defending heavy opponent xG threat): shift to compact low/mid block
      const underHeavyFire = oppUnderPressure > 0.55;
      aiTactics.teamInstructions.mentality =
        (aiIsDefensiveCoach && min >= 84) || (aiIsExperiencedCoach && underHeavyFire && min >= 82)
          ? 'Very Defensive'
          : 'Defensive';
      aiTactics.teamInstructions.defensiveLine = 'Low';
      aiTactics.teamInstructions.lineOfEngagement = 'Low';
      aiTactics.teamInstructions.pressing = 'Low';
      aiTactics.teamInstructions.tempo = 'Lower';
      aiTactics.teamInstructions.regroup = true;
      aiTactics.teamInstructions.counterPress = false;
      aiTactics.teamInstructions.counterAttack = true;
      aiTactics.teamInstructions.defensiveCompactness = 'Compact';
    } else if (min >= 76 && aiGoalDiff >= 2) {
      // Comfortable 2+ goal cushion: controlled game management conserving stamina
      aiTactics.teamInstructions.mentality = aiIsHighPressCoach && !aiSquadTired ? 'Positive' : 'Balanced';
      aiTactics.teamInstructions.defensiveLine = 'Standard';
      aiTactics.teamInstructions.pressing = aiIsHighPressCoach && !aiSquadTired ? 'High' : 'Standard';
      aiTactics.teamInstructions.regroup = !aiIsHighPressCoach || aiSquadTired;
      aiTactics.teamInstructions.counterAttack = true;
    } else if (min >= 50 && min < chaseMinute) {
      if (aiGoalDiff < 0 || (oppUnderPressure > (aiIsExperiencedCoach ? 0.55 : 0.78) && aiGoalDiff === 0)) {
        if (aiGoalDiff < 0) {
          aiTactics.teamInstructions.mentality = 'Positive';
          aiTactics.teamInstructions.lineOfEngagement = aiSquadTired ? 'Standard' : 'High';
          aiTactics.teamInstructions.tempo = 'Higher';
        } else {
          aiTactics.teamInstructions.defensiveLine = 'Standard';
          aiTactics.teamInstructions.pressing = aiSquadTired ? 'Low' : 'Standard';
          aiTactics.teamInstructions.regroup = true;
          aiTactics.teamInstructions.counterAttack = true;
        }
      } else if (aiSquadTired && aiTactics.teamInstructions.pressing === 'Urgent' && aiIsExperiencedCoach) {
        // Experienced manager moderates pressing when squad energy dips below 62%
        aiTactics.teamInstructions.pressing = 'High';
      }
    }

    if (aiTactics.teamInstructions.mentality !== prevMentality) {
      const shiftLabelEn =
        aiTactics.teamInstructions.mentality === 'Defensive' && aiTactics.teamInstructions.defensiveLine === 'Low'
          ? 'Cautious / Low Block'
          : aiTactics.teamInstructions.mentality === 'Attacking' && aiTactics.teamInstructions.defensiveLine === 'High'
          ? 'Attacking / High Press'
          : aiTactics.teamInstructions.mentality;
      const shiftLabelId =
        aiTactics.teamInstructions.mentality === 'Defensive' && aiTactics.teamInstructions.defensiveLine === 'Low'
          ? 'Hati-hati / Blok Rendah'
          : aiTactics.teamInstructions.mentality === 'Attacking' && aiTactics.teamInstructions.defensiveLine === 'High'
          ? 'Menyerang / Pressing Tinggi'
          : aiTactics.teamInstructions.mentality;
      this.pushEvent({
        type: 'Tactic',
        clubId: aiClub.id,
        textId: `Adaptasi taktik ${aiClub.shortName}: pelatih beralih ke ${shiftLabelId} di menit ${min}'.`,
        textEn: `${aiClub.shortName} tactical shift: manager switches to ${shiftLabelEn} (${min}').`,
      });
    }
  }

  private getPhilosophyTacticalProfile(philId?: string): {
    defLineOffset: number;
    pressRadiusMod: number;
    blockCompactMod: number;
    widthScale: number;
    tempoMod: number;
    directMod: number;
  } {
    switch (philId) {
      case 'tiki_taka':
        return { defLineOffset: 0.035, pressRadiusMod: 2.0, blockCompactMod: -0.02, widthScale: 0.86, tempoMod: 0.86, directMod: -0.18 };
      case 'positional_play':
      case 'positional_modern':
      case 'filanesia':
        return { defLineOffset: 0.03, pressRadiusMod: 2.5, blockCompactMod: 0.0, widthScale: 1.0, tempoMod: 0.94, directMod: -0.10 };
      case 'total_football':
        return { defLineOffset: 0.045, pressRadiusMod: 3.5, blockCompactMod: 0.04, widthScale: 1.06, tempoMod: 1.08, directMod: 0.0 };
      case 'gegenpress':
      case 'bielsaball':
        return { defLineOffset: 0.055, pressRadiusMod: 5.5, blockCompactMod: 0.07, widthScale: 1.02, tempoMod: 1.18, directMod: 0.14 };
      case 'wing_play':
      case 'inverted_wing_overload':
      case 'nusantara_wings':
        return { defLineOffset: 0.01, pressRadiusMod: 1.0, blockCompactMod: 0.0, widthScale: 1.15, tempoMod: 1.06, directMod: 0.08 };
      case 'vertical_counter':
      case 'box_transition_3421':
      case 'garuda_counter':
        return { defLineOffset: -0.035, pressRadiusMod: -2.0, blockCompactMod: -0.06, widthScale: 0.94, tempoMod: 1.22, directMod: 0.24 };
      case 'route_one':
        return { defLineOffset: -0.04, pressRadiusMod: -3.0, blockCompactMod: -0.05, widthScale: 1.04, tempoMod: 1.14, directMod: 0.34 };
      case 'low_block':
        return { defLineOffset: -0.065, pressRadiusMod: -5.5, blockCompactMod: -0.10, widthScale: 0.82, tempoMod: 0.92, directMod: 0.22 };
      default:
        return { defLineOffset: 0, pressRadiusMod: 0, blockCompactMod: 0, widthScale: 1.0, tempoMod: 1.0, directMod: 0 };
    }
  }

  private computeSynchronizedDefLine(side: 'home' | 'away', phase: TeamTacticalPhase): number {
    const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const ti = tactics.teamInstructions;
    const philProf = this.getPhilosophyTacticalProfile(tactics.activePhilosophyId);
    const ballProg = side === 'home' ? this.ball.x / PITCH_W : (PITCH_W - this.ball.x) / PITCH_W;

    const baseLine =
      (ti.defensiveLine === 'High' ? 0.34 : ti.defensiveLine === 'Low' ? 0.15 : 0.24) + philProf.defLineOffset;
    const offsideTrapStep = ti.offsideTrap && (phase === 'HIGH_PRESS' || phase === 'MID_BLOCK') ? 0.035 : 0;
    const phaseMod =
      phase === 'HIGH_PRESS'
        ? 0.08
        : phase === 'LOW_BLOCK'
        ? -0.075
        : phase === 'FINAL_THIRD'
        ? 0.24
        : phase === 'PROGRESSION'
        ? 0.15
        : phase === 'BUILD_UP'
        ? -0.04
        : 0.0;

    // Never push defensive line past halfway when defending unless pressing urgently
    const rawPct = clamp(
      baseLine + offsideTrapStep + phaseMod + (ballProg - 0.5) * 0.34,
      0.10,
      phase === 'FINAL_THIRD' ? 0.59 : 0.50,
    );
    return side === 'home' ? rawPct * PITCH_W : PITCH_W - rawPct * PITCH_W;
  }

  private updateVisualTimersAndOfficials(dt: number) {
    this.visualClock += dt;
    this.crowdEnergy = Math.max(0, this.crowdEnergy - dt * 0.28);

    // Decay goal net ripple
    if (this.netRipple) {
      this.netRipple.phase += dt * 19;
      this.netRipple.intensity = Math.max(0, this.netRipple.intensity - dt * 0.85);
      if (this.netRipple.intensity <= 0.02) this.netRipple = null;
    }

    // Decay transient pitch effects (bounces, tackles, post sparks)
    for (let i = this.pitchEffects.length - 1; i >= 0; i--) {
      this.pitchEffects[i].timer -= dt;
      if (this.pitchEffects[i].timer <= 0) {
        this.pitchEffects.splice(i, 1);
      }
    }

    // Decay player micro-animation channels (kick recoil, slide lunge, GK dive, aerial jump, feint, vision, block)
    this.offsideTrapFlashCooldown.home = Math.max(0, this.offsideTrapFlashCooldown.home - dt);
    this.offsideTrapFlashCooldown.away = Math.max(0, this.offsideTrapFlashCooldown.away - dt);
    this.presserLockTimer.home = Math.max(0, this.presserLockTimer.home - dt);
    this.presserLockTimer.away = Math.max(0, this.presserLockTimer.away - dt);
    if (this.ball.recentReboundTimer && this.ball.recentReboundTimer > 0) {
      this.ball.recentReboundTimer = Math.max(0, this.ball.recentReboundTimer - dt);
    }
    if (this.ball.turnoverProtectionTimer && this.ball.turnoverProtectionTimer > 0) {
      this.ball.turnoverProtectionTimer = Math.max(0, this.ball.turnoverProtectionTimer - dt);
    }
    this.highlightHoldTimer = Math.max(0, this.highlightHoldTimer - dt);
    this.extendedHoldTimer = Math.max(0, this.extendedHoldTimer - dt);
    if (this.highlightHoldTimer <= 0 && !this.ball.shotInFlight) {
      this.highlightAttackingSide = null;
    }

    for (const p of this.simPlayers) {
      if (p.kickPulse > 0) p.kickPulse = Math.max(0, p.kickPulse - dt * 4.5);
      if (p.slideTimer > 0) p.slideTimer = Math.max(0, p.slideTimer - dt);
      if (p.jumpTimer > 0) p.jumpTimer = Math.max(0, p.jumpTimer - dt);
      if (p.feintTimer > 0) p.feintTimer = Math.max(0, p.feintTimer - dt);
      if (p.visionPulseTimer > 0) p.visionPulseTimer = Math.max(0, p.visionPulseTimer - dt);
      if (p.blockTimer > 0) p.blockTimer = Math.max(0, p.blockTimer - dt);
      if (p.diveTimer > 0) {
        p.diveTimer = Math.max(0, p.diveTimer - dt);
        p.diveReach = Math.sin(clamp(p.diveTimer / 0.65, 0, 1) * Math.PI);
        if (p.diveTimer <= 0) {
          p.diveReach = 0;
        }
      }
      // Sample lightweight 5-point role movement trail during dynamic tactical runs
      const dynamicRun =
        !p.redCard &&
        Math.hypot(p.vx, p.vy) > 3.8 &&
        (p.intent === 'OVERLAP' ||
          p.intent === 'CUT_INSIDE' ||
          p.intent === 'RUN_IN_BEHIND' ||
          p.intent === 'BOX_CRASH' ||
          p.intent === 'PRESS_BALL');
      if (dynamicRun) {
        const last = p.roleTrail[p.roleTrail.length - 1];
        if (!last || dist(last.x, last.y, p.x, p.y) > 1.35) {
          p.roleTrail.push({ x: p.x, y: p.y });
          if (p.roleTrail.length > 6) p.roleTrail.shift();
        }
      } else if (p.roleTrail.length > 0) {
        p.roleTrail.shift();
      }
    }

    if (this.recentInjuryAlert) {
      this.recentInjuryAlert.timer -= dt;
      if (this.recentInjuryAlert.timer <= 0) {
        this.recentInjuryAlert = null;
      }
    }

    // Update Referee & 2 Assistant Referees
    const ref = this.officials.referee;
    if (ref.whistleTimer > 0) ref.whistleTimer = Math.max(0, ref.whistleTimer - dt);
    if (ref.pointTimer && ref.pointTimer > 0) {
      ref.pointTimer = Math.max(0, ref.pointTimer - dt);
      if (ref.pointTimer <= 0) {
        ref.pointReason = undefined;
      }
    }
    if (ref.cardPopup) {
      ref.cardPopup.timer -= dt;
      const targetP = this.simPlayers.find((p) => p.id === ref.cardPopup?.playerId);
      if (targetP) {
        ref.cardPopup.x = targetP.x;
        ref.cardPopup.y = targetP.y;
      }
      if (ref.cardPopup.timer <= 0) ref.cardPopup = null;
    }

    // Classic diagonal referee positioning: stay ~11-15m offset from ball without blocking central lane
    let refTargetX = clamp(this.ball.x * 0.82 + PITCH_W * 0.09, 12, PITCH_W - 12);
    let refTargetY = clamp(
      this.ball.y > PITCH_H * 0.5 ? this.ball.y - 12.5 : this.ball.y + 12.5,
      8,
      PITCH_H - 8,
    );
    if (ref.cardPopup) {
      refTargetX = clamp(ref.cardPopup.x - 3.2, 6, PITCH_W - 6);
      refTargetY = clamp(ref.cardPopup.y - 2.4, 6, PITCH_H - 6);
    } else if (this.activeFreeKick) {
      refTargetX = clamp(this.activeFreeKick.spotX + (this.activeFreeKick.attackingSide === 'home' ? -4 : 4), 8, PITCH_W - 8);
      refTargetY = clamp(this.activeFreeKick.spotY + (this.activeFreeKick.spotY > PITCH_H / 2 ? -8 : 8), 8, PITCH_H - 8);
    }

    const rdx = refTargetX - ref.x;
    const rdy = refTargetY - ref.y;
    const rd = Math.hypot(rdx, rdy);
    const refDesSpeed = rd > 0.4 ? Math.min(6.4, rd * 2.2) : 0;
    const rdvx = rd > 0.05 ? (rdx / rd) * refDesSpeed : 0;
    const rdvy = rd > 0.05 ? (rdy / rd) * refDesSpeed : 0;
    const refBlend = Math.min(1, 5.2 * dt);
    ref.vx += (rdvx - ref.vx) * refBlend;
    ref.vy += (rdvy - ref.vy) * refBlend;
    ref.x = clamp(ref.x + ref.vx * dt, 4, PITCH_W - 4);
    ref.y = clamp(ref.y + ref.vy * dt, 4, PITCH_H - 4);
    ref.facing = lerpAngle(ref.facing, Math.atan2(this.ball.y - ref.y, this.ball.x - ref.x), Math.min(1, 8 * dt));

    // Top Assistant Referee (Right attacking half, tracks away's last defender or ball)
    const awayDefXs = this.simPlayers
      .filter((p) => p.side === 'away' && !p.redCard && p.position !== 'GK')
      .map((p) => p.x)
      .sort((a, b) => b - a);
    const homeDefXs = this.simPlayers
      .filter((p) => p.side === 'home' && !p.redCard && p.position !== 'GK')
      .map((p) => p.x)
      .sort((a, b) => a - b);

    const topTargetX = clamp(Math.max(PITCH_W / 2, awayDefXs[0] ?? PITCH_W * 0.72, this.ball.x), PITCH_W / 2, PITCH_W - 1);
    const botTargetX = clamp(Math.min(PITCH_W / 2, homeDefXs[0] ?? PITCH_W * 0.28, this.ball.x), 1, PITCH_W / 2);

    this.officials.topAssistant.x += (topTargetX - this.officials.topAssistant.x) * Math.min(1, 7.5 * dt);
    this.officials.bottomAssistant.x += (botTargetX - this.officials.bottomAssistant.x) * Math.min(1, 7.5 * dt);
    if (this.officials.topAssistant.flagTimer > 0) {
      this.officials.topAssistant.flagTimer = Math.max(0, this.officials.topAssistant.flagTimer - dt);
    }
    if (this.officials.bottomAssistant.flagTimer > 0) {
      this.officials.bottomAssistant.flagTimer = Math.max(0, this.officials.bottomAssistant.flagTimer - dt);
    }
  }

  private updateGoalCelebration(dt: number) {
    const cel = this.activeCelebration;
    if (!cel) return;
    cel.timer -= dt;
    this.crowdEnergy = Math.max(this.crowdEnergy, 0.85);
    this.cameraFlashTimer -= dt;
    if (this.cameraFlashTimer <= 0) {
      this.cameraFlashTimer = 0.24;
      this.spawnCameraFlashBurst(3);
    }

    const scorer = this.simPlayers.find((p) => p.id === cel.scorerId);
    if (scorer) {
      const dx = cel.targetCornerX - scorer.x;
      const dy = cel.targetCornerY - scorer.y;
      const d = Math.hypot(dx, dy);
      const speed = d > 1.4 ? Math.min(7.8, d * 2.9) : 0.4;
      const vx = d > 0.2 ? (dx / d) * speed : 0;
      const vy = d > 0.2 ? (dy / d) * speed : 0;
      scorer.vx += (vx - scorer.vx) * Math.min(1, 7 * dt);
      scorer.vy += (vy - scorer.vy) * Math.min(1, 7 * dt);
      scorer.x = clamp(scorer.x + scorer.vx * dt, 1.5, PITCH_W - 1.5);
      scorer.y = clamp(scorer.y + scorer.vy * dt, 1.5, PITCH_H - 1.5);
      if (Math.hypot(scorer.vx, scorer.vy) > 0.5) {
        scorer.facing = lerpAngle(scorer.facing, Math.atan2(scorer.vy, scorer.vx), Math.min(1, 10 * dt));
      }
      // Leave crisp knee-slide trail & subtle turf divots near the corner flag
      if (d < 10.5 && d > 1.1 && cel.slideTrail.length < 22) {
        cel.slideTrail.push({ x: scorer.x, y: scorer.y });
        if (cel.slideTrail.length % 5 === 0) {
          this.spawnTurfAndRainFx(scorer.x, scorer.y, scorer.facing + Math.PI, true);
        }
      }
    }

    // Teammates rush into a lively FM 2D team huddle around the scorer!
    cel.huddleIds.forEach((id, idx) => {
      const tm = this.simPlayers.find((p) => p.id === id);
      if (!tm || !scorer) return;
      const angle = (idx / Math.max(1, cel.huddleIds.length)) * Math.PI * 2 + this.visualClock * 0.7;
      const tx = clamp(scorer.x + Math.cos(angle) * 2.5, 2, PITCH_W - 2);
      const ty = clamp(scorer.y + Math.sin(angle) * 2.5, 2, PITCH_H - 2);
      const dx = tx - tm.x;
      const dy = ty - tm.y;
      const d = Math.hypot(dx, dy);
      const sp = d > 0.5 ? Math.min(7.2, d * 2.6) : 0;
      tm.vx += ((d > 0.1 ? (dx / d) * sp : 0) - tm.vx) * Math.min(1, 6.5 * dt);
      tm.vy += ((d > 0.1 ? (dy / d) * sp : 0) - tm.vy) * Math.min(1, 6.5 * dt);
      tm.x = clamp(tm.x + tm.vx * dt, 1.5, PITCH_W - 1.5);
      tm.y = clamp(tm.y + tm.vy * dt, 1.5, PITCH_H - 1.5);
      tm.facing = lerpAngle(tm.facing, Math.atan2(scorer.y - tm.y, scorer.x - tm.x), Math.min(1, 9 * dt));
    });

    // Conceding side jogs back toward their half disappointed
    for (const p of this.simPlayers) {
      if (p.redCard || p.side === cel.scoringSide || p.position === 'GK') continue;
      const a = this.getKickoffAnchor(p);
      const dx = a.x - p.x;
      const dy = a.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 1.2) {
        p.x = clamp(p.x + (dx / d) * 2.8 * dt, 2, PITCH_W - 2);
        p.y = clamp(p.y + (dy / d) * 2.8 * dt, 2, PITCH_H - 2);
        p.facing = lerpAngle(p.facing, Math.atan2(dy, dx), Math.min(1, 6 * dt));
      }
    }

    // Settle ball inside the net
    this.ball.vx *= Math.pow(0.08, dt);
    this.ball.vy *= Math.pow(0.08, dt);
    this.ball.z = Math.max(0, this.ball.z - 6 * dt);

    if (cel.timer <= 0) {
      this.activeCelebration = null;
      if (this.pendingReplayGoal) {
        this.finalizePendingReplayClip();
      }
      if (this.autoReplayEnabled && this.goalReplays.length > 0) {
        this.startReplay(this.goalReplays[this.goalReplays.length - 1].id, false);
      } else {
        this.resetKickoffPositions(this.restartSide);
      }
    }
  }

  private setupDirectFreeKick(attackingSide: 'home' | 'away', spotX: number, spotY: number) {
    const defSide = attackingSide === 'home' ? 'away' : 'home';
    const goalX = attackingSide === 'home' ? PITCH_W : 0;
    const goalY = PITCH_H / 2;

    const club = attackingSide === 'home' ? this.homeClub : this.awayClub;
    const takers = this.simPlayers.filter((p) => p.side === attackingSide && !p.redCard && p.position !== 'GK');
    const fkQueue = club.setPieceTakers?.freeKickPriority ?? [];
    const designatedFk =
      fkQueue.map((id) => takers.find((p) => p.id === id)).find(Boolean) ??
      (club.setPieceTakers?.freeKickTakerId
        ? takers.find((p) => p.id === club.setPieceTakers?.freeKickTakerId)
        : undefined);
    const bestOnPitchSpecialist = [...takers].sort(
      (a, b) =>
        b.setPieceRating - a.setPieceRating ||
        b.passing + b.longShots + b.finishing - (a.passing + a.longShots + a.finishing),
    )[0];
    const taker =
      designatedFk && (designatedFk.setPieceRating >= 13 || (bestOnPitchSpecialist?.setPieceRating ?? 0) < 15)
        ? designatedFk
        : bestOnPitchSpecialist ?? takers[0];
    if (!taker) return;

    const dx = goalX - spotX;
    const dy = goalY - spotY;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const perpX = -uy;
    const perpY = ux;

    // Pick 3-4 nearest outfield defenders to assemble the 9.15m wall
    const wallCount = d < 24 ? 4 : 3;
    const defenders = this.simPlayers
      .filter((p) => p.side === defSide && !p.redCard && p.position !== 'GK')
      .sort((a, b) => dist(a.x, a.y, spotX, spotY) - dist(b.x, b.y, spotX, spotY))
      .slice(0, wallCount);

    const wallCenterX = clamp(spotX + ux * 9.15, 4, PITCH_W - 4);
    const wallCenterY = clamp(spotY + uy * 9.15, 4, PITCH_H - 4);
    const wallTargets = defenders.map((def, idx) => {
      const offset = (idx - (wallCount - 1) / 2) * 1.45;
      return {
        id: def.id,
        x: clamp(wallCenterX + perpX * offset, 3, PITCH_W - 3),
        y: clamp(wallCenterY + perpY * offset, 3, PITCH_H - 3),
      };
    });

    // Position taker 3.2m behind the ball ready for run-up
    taker.x = clamp(spotX - ux * 3.2, 3, PITCH_W - 3);
    taker.y = clamp(spotY - uy * 3.2, 3, PITCH_H - 3);
    taker.vx = 0;
    taker.vy = 0;
    taker.facing = Math.atan2(dy, dx);

    this.ball.ownerId = null;
    this.ball.x = spotX;
    this.ball.y = spotY;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.curveX = 0;
    this.ball.curveY = 0;
    this.ball.trail = [];
    this.ball.shotInFlight = false;
    this.ball.passTargetId = null;
    this.ball.passFromId = null;

    this.setPieceTakerId = taker.id;
    this.activeFreeKick = {
      attackingSide,
      takerId: taker.id,
      spotX,
      spotY,
      wallPlayerIds: defenders.map((p) => p.id),
      wallTargets,
      timer: 1.2,
      kicked: false,
    };
    this.setRefereePoint(attackingSide === 'home' ? 0 : Math.PI, 'FREE_KICK', 1.45);

    this.pushEvent({
      type: 'Chance',
      clubId: club.id,
      playerId: taker.id,
      textId: `Tendangan bebas berbahaya (${Math.round(d)}m)! Pagar betis ${wallCount} pemain terbentuk, ${taker.name} mengambil ancang-ancang.`,
      textEn: `Dangerous direct free-kick (${Math.round(d)}m)! A ${wallCount}-man wall lines up as ${taker.name} stands over the ball.`,
    });
  }

  private updateFreeKickSetup(dt: number) {
    const fk = this.activeFreeKick;
    if (!fk) return;

    fk.timer -= dt;
    const goalX = fk.attackingSide === 'home' ? PITCH_W : 0;
    const defSide = fk.attackingSide === 'home' ? 'away' : 'home';

    // Smoothly slide wall players into crisp formation
    const wallIdSet = new Set(fk.wallPlayerIds);
    for (const wt of fk.wallTargets) {
      const def = this.simPlayers.find((p) => p.id === wt.id);
      if (!def) continue;
      def.x += (wt.x - def.x) * Math.min(1, 8.5 * dt);
      def.y += (wt.y - def.y) * Math.min(1, 8.5 * dt);
      def.vx = 0;
      def.vy = 0;
      def.facing = Math.atan2(fk.spotY - def.y, fk.spotX - def.x);
    }

    // FIFA Law 13: Keep all non-wall defenders strictly >= 9.5m away & organize defensive box line;
    // position attacking teammates for rebounds and far-post runs
    const fkDir = fk.attackingSide === 'home' ? 1 : -1;
    const defLineX = fk.attackingSide === 'home' ? Math.max(PITCH_W - 16.5, fk.spotX + 8.0) : Math.min(16.5, fk.spotX - 8.0);
    let defSlot = 0;
    let attSlot = 0;
    for (const p of this.simPlayers) {
      if (p.redCard || p.position === 'GK' || p.id === fk.takerId || wallIdSet.has(p.id)) continue;
      if (p.side === defSide) {
        const slotY = PITCH_H * 0.24 + ((defSlot * 9.5) % (PITCH_H * 0.52));
        defSlot++;
        let tx = defLineX;
        let ty = clamp(slotY, 12, PITCH_H - 12);
        const dFromSpot = dist(tx, ty, fk.spotX, fk.spotY);
        if (dFromSpot < 9.8) {
          tx = clamp(fk.spotX + fkDir * 10.2, 5, PITCH_W - 5);
        }
        p.x += (tx - p.x) * Math.min(1, 6.2 * dt);
        p.y += (ty - p.y) * Math.min(1, 6.2 * dt);
        p.vx = 0;
        p.vy = 0;
        p.facing = Math.atan2(fk.spotY - p.y, fk.spotX - p.x);
      } else {
        const isRest = p.position === 'CB' || p.position === 'DM';
        const tx = isRest
          ? clamp(fk.spotX - fkDir * 16, 10, PITCH_W - 10)
          : clamp(defLineX - fkDir * 1.4, 8, PITCH_W - 8);
        const ty = isRest
          ? PITCH_H * 0.35 + ((attSlot % 2) * PITCH_H * 0.3)
          : PITCH_H * 0.28 + ((attSlot * 8.8) % (PITCH_H * 0.44));
        attSlot++;
        p.x += (tx - p.x) * Math.min(1, 5.5 * dt);
        p.y += (ty - p.y) * Math.min(1, 5.5 * dt);
        p.vx = 0;
        p.vy = 0;
        p.facing = Math.atan2(PITCH_H / 2 - p.y, goalX - p.x);
      }
    }

    // GK shifts slightly to cover far post opposite the wall
    const gk = this.getDefendingGoalkeeper(defSide);
    if (gk) {
      const gkTargetX = fk.attackingSide === 'home' ? PITCH_W - 1.8 : 1.8;
      const gkTargetY = PITCH_H / 2 + (fk.spotY < PITCH_H / 2 ? 1.8 : -1.8);
      gk.x += (gkTargetX - gk.x) * Math.min(1, 6 * dt);
      gk.y += (gkTargetY - gk.y) * Math.min(1, 6 * dt);
      gk.facing = Math.atan2(fk.spotY - gk.y, fk.spotX - gk.x);
    }

    // Taker watchdog: if primary taker was red-carded or substituted mid-setup, auto-reassign so FK never deadlocks!
    let taker = this.simPlayers.find((p) => p.id === fk.takerId && !p.redCard);
    if (!taker) {
      taker = this.simPlayers
        .filter((p) => p.side === fk.attackingSide && !p.redCard && p.position !== 'GK')
        .sort((a, b) => dist(a.x, a.y, fk.spotX, fk.spotY) - dist(b.x, b.y, fk.spotX, fk.spotY))[0];
      if (!taker) {
        this.activeFreeKick = null;
        this.setPieceTakerId = null;
        return;
      }
      fk.takerId = taker.id;
      this.setPieceTakerId = taker.id;
    }

    // Taker runs up toward the ball during the final 0.38s
    if (fk.timer < 0.38) {
      taker.x += (fk.spotX - taker.x) * Math.min(1, 11 * dt);
      taker.y += (fk.spotY - taker.y) * Math.min(1, 11 * dt);
    }

    if (fk.timer <= 0) {
      const attClub = fk.attackingSide === 'home' ? this.homeClub : this.awayClub;
      const fkRoutine = attClub.setPieceTakers?.freeKickRoutine ?? 'CURLED_WALL';
      const d = dist(fk.spotX, fk.spotY, goalX, PITCH_H / 2);
      this.ball.x = fk.spotX;
      this.ball.y = fk.spotY;
      this.ball.lastTouchPlayerId = taker.id;
      this.ball.lastTouchClubId = taker.clubId;
      this.ball.prevTouchPlayerId = null;
      this.ball.prevTouchClubId = null;
      this.activeFreeKick = null;
      this.setPieceTakerId = null;

      if (fkRoutine === 'BACK_POST_CHIP' && d >= 22) {
        // Loft a back-post aerial delivery toward the club's designated far-post/corner target
        const attMates = this.simPlayers.filter(
          (p) => p.side === fk.attackingSide && !p.redCard && p.id !== taker.id && p.position !== 'GK',
        );
        const farTarget =
          attMates.find((p) => p.id === attClub.setPieceTakers?.farPostPlayerId) ??
          attMates.find((p) => p.id === attClub.setPieceTakers?.cornerTargetId) ??
          [...attMates].sort((a, b) => b.ca - a.ca)[0];
        if (farTarget) {
          const dx = farTarget.x - fk.spotX;
          const dy = farTarget.y - fk.spotY;
          const distT = Math.hypot(dx, dy) || 1;
          const spd = clamp(17 + (taker.crossing - 10) * 0.4, 15, 22);
          this.ball.ownerId = null;
          this.ball.vx = (dx / distT) * spd;
          this.ball.vy = (dy / distT) * spd;
          this.ball.vz = clamp(distT * 0.24, 4.8, 7.6);
          this.ball.passType = 'CROSS';
          this.ball.passFromId = taker.id;
          this.ball.passTargetId = farTarget.id;
          this.onAudio?.('kick');
          return;
        }
      } else if (fkRoutine === 'LAYOFF_BLAST') {
        const edgeShooter = this.simPlayers.find(
          (p) =>
            p.side === fk.attackingSide &&
            !p.redCard &&
            p.id !== taker.id &&
            p.position !== 'GK' &&
            (p.id === attClub.setPieceTakers?.edgeBoxPlayerId || dist(p.x, p.y, fk.spotX, fk.spotY) < 11),
        );
        if (edgeShooter && dist(edgeShooter.x, edgeShooter.y, goalX, PITCH_H / 2) < 28) {
          // Authentic short layoff touch to edge-of-box shooter before unleashing a driven strike!
          const attStats = fk.attackingSide === 'home' ? this.homeStats : this.awayStats;
          taker.passesAttempted++;
          taker.passesCompleted++;
          attStats.passesAttempted++;
          attStats.passesCompleted++;
          taker.kickPulse = 0.7;
          const layX = clamp(fk.spotX + (fk.spotY < PITCH_H / 2 ? 0.6 : -0.6), 4, PITCH_W - 4);
          const layY = clamp(fk.spotY + (fk.spotY < PITCH_H / 2 ? 2.6 : -2.6), 6, PITCH_H - 6);
          edgeShooter.x = layX;
          edgeShooter.y = layY;
          this.ball.x = layX;
          this.ball.y = layY;
          this.ball.prevTouchPlayerId = taker.id;
          this.ball.prevTouchClubId = taker.clubId;
          this.ball.lastTouchPlayerId = edgeShooter.id;
          this.ball.lastTouchClubId = edgeShooter.clubId;
          this.executeShot(
            edgeShooter,
            dist(edgeShooter.x, edgeShooter.y, goalX, PITCH_H / 2),
            8.8,
            false,
            true,
            'POWER_LONG',
          );
          return;
        }
      }

      // DIRECT_POWER or CURLED_WALL direct attempt
      const wallFactor = fkRoutine === 'DIRECT_POWER' ? 8.4 : 9.15;
      this.executeShot(taker, d, wallFactor, false, true);
    }
  }

  private fixedTick(dt: number, skipAnimations = false, fastTrack = false) {
    this.updateVisualTimersAndOfficials(dt);

    if (this.goalBanner) {
      this.goalBanner.timer -= dt;
      if (this.goalBanner.timer <= 0) this.goalBanner = null;
    }

    // Active VAR / Goal-Line Tech State Machine (~1.5s total at 1x, instant in 2x/4x/Instant Result)
    if (this.activeVarReview) {
      const instantVar = skipAnimations || fastTrack || this.currentStepSpeed >= 2;
      if (instantVar) {
        if (this.activeVarReview.stage === 'CHECKING') {
          this.activeVarReview.stage = 'DECISION';
          this.applyVarDecisionAnnouncement();
        }
        this.finalizeVarOutcome();
        return;
      }
      this.activeVarReview.timer -= dt;
      if (this.activeVarReview.timer <= 0) {
        if (this.activeVarReview.stage === 'CHECKING') {
          this.activeVarReview.stage = 'DECISION';
          this.activeVarReview.timer = 0.55;
          this.applyVarDecisionAnnouncement();
        } else {
          this.finalizeVarOutcome();
        }
      }
      return;
    }

    // Active Goal Celebration Routine (Corner Flag Sprint + Team Huddle + Replay Tail Capture)
    if (this.activeCelebration) {
      if (skipAnimations) {
        this.activeCelebration = null;
        if (this.pendingReplayGoal) {
          this.finalizePendingReplayClip();
        }
        this.resetKickoffPositions(this.restartSide);
      } else {
        this.updateGoalCelebration(dt);
        this.recordReplaySample(dt);
      }
      return;
    }

    // Record live rolling replay frames (~25fps) during active play & set pieces
    if (!skipAnimations) {
      this.recordReplaySample(dt);
    }

    // Hard Set-Piece Timeout Guard: guarantees every FIFA stoppage executes within <= 1.5s (scaled by 1x/2x/4x)
    const activeSpKey =
      this.activeFreeKick && !this.activeFreeKick.kicked
        ? `FK_${this.activeFreeKick.takerId}`
        : this.activeCornerKick && !this.activeCornerKick.kicked
        ? `CK_${this.activeCornerKick.takerId}`
        : this.activeKickoff && this.activeKickoff.phase === 'READY'
        ? `KO_${this.activeKickoff.takerId}`
        : this.activeOffsideCall
        ? `OFF_${this.activeOffsideCall.spotX.toFixed(1)}`
        : this.activeRestart
        ? `RS_${this.activeRestart.kind}_${this.activeRestart.takerId}`
        : this.pendingPenalty && !this.pendingPenalty.kicked
        ? `PEN_${this.pendingPenalty.takerId}`
        : null;

    if (activeSpKey) {
      if (activeSpKey !== this.lastSetPieceKey) {
        this.lastSetPieceKey = activeSpKey;
        this.setPieceWatchdogTimer = 0;
      } else {
        this.setPieceWatchdogTimer += dt;
      }
    } else {
      this.lastSetPieceKey = null;
      this.setPieceWatchdogTimer = 0;
    }
    const forceExecuteSetPiece = skipAnimations || this.setPieceWatchdogTimer >= 1.48;

    // Active Direct Free-Kick Wall Setup Routine
    if (this.activeFreeKick && !this.activeFreeKick.kicked) {
      if (forceExecuteSetPiece) {
        this.activeFreeKick.timer = 0;
      }
      this.updateFreeKickSetup(dt);
      return;
    }

    // Active Corner Kick Autonomous Retrieval & Choreography State Machine
    if (this.activeCornerKick && !this.activeCornerKick.kicked) {
      if (forceExecuteSetPiece) {
        this.activeCornerKick.stage = 'PREP';
        this.activeCornerKick.takerReady = true;
        this.activeCornerKick.phaseTimer = 0;
        this.activeCornerKick.timer = 0;
      }
      this.updateCornerKickSetup(dt, fastTrack);
      return;
    }

    // Active FIFA 1-Player Kickoff Sequence
    if (this.activeKickoff) {
      if (forceExecuteSetPiece) {
        this.activeKickoff.timer = 0;
      }
      this.updateKickoffRoutine(dt, skipAnimations);
      if (this.activeKickoff && this.activeKickoff.phase === 'READY') {
        return;
      }
    }

    // Active Live FIFA Offside Whistle Freeze -> Indirect Free Kick to Defending Side
    if (this.activeOffsideCall) {
      this.activeOffsideCall.timer -= forceExecuteSetPiece ? 10 : dt;
      if (this.activeOffsideCall.timer <= 0) {
        const call = this.activeOffsideCall;
        this.activeOffsideCall = null;
        const defSide: 'home' | 'away' = call.attackingSide === 'home' ? 'away' : 'home';
        const spotX = clamp(call.spotX, 8, PITCH_W - 8);
        const spotY = clamp(call.spotY, 6, PITCH_H - 6);
        this.ball.x = spotX;
        this.ball.y = spotY;
        this.ball.z = 0;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.vz = 0;
        this.ball.curveX = 0;
        this.ball.curveY = 0;
        this.ball.trail = [];
        this.ball.shotInFlight = false;
        this.ball.shotMeta = undefined;
        this.ball.passFromId = null;
        this.ball.passTargetId = null;
        this.ball.passOffsideAtRelease = undefined;
        this.setRefereePoint(defSide === 'home' ? 0 : Math.PI, 'FREE_KICK', 1.35);
        const taker =
          this.simPlayers
            .filter((p) => p.side === defSide && !p.redCard && (p.position === 'CB' || p.position === 'GK'))
            .sort((a, b) => dist(a.x, a.y, spotX, spotY) - dist(b.x, b.y, spotX, spotY))[0] ??
          this.findNearestOutfield(defSide, spotX, spotY);
        if (taker) {
          this.activeRestart = {
            kind: 'THROW_IN',
            side: defSide,
            takerId: taker.id,
            spotX,
            spotY,
            outBallX: spotX,
            outBallY: spotY,
            stage: 'PREP',
            phaseTimer: 0.42,
            timer: 0.55,
            isIndirectFreekick: true,
          };
        }
      }
      return;
    }

    // Active Autonomous Throw-In / Goal-Kick Ball Retrieval & Restart Sequence
    if (this.activeRestart) {
      if (forceExecuteSetPiece) {
        this.activeRestart.stage = 'PREP';
        this.activeRestart.takerReady = true;
        this.activeRestart.phaseTimer = 0;
        this.activeRestart.timer = 0;
      }
      this.updateSmoothRestart(dt, fastTrack);
      return;
    }

    // Active Live 11m Penalty Kick Routine with smooth organic run-up & GK line poise (no teleport!)
    if (this.pendingPenalty && !this.pendingPenalty.kicked) {
      const pen = this.pendingPenalty;
      pen.timer -= forceExecuteSetPiece ? 10 : dt;
      const spotX = pen.attackingSide === 'home' ? PITCH_W - 11 : 11;
      const goalX = pen.attackingSide === 'home' ? PITCH_W : 0;
      const penTaker = this.simPlayers.find((p) => p.id === pen.takerId && !p.redCard);
      const penGk = this.simPlayers.find((p) => p.id === pen.gkId && !p.redCard);
      if (penTaker && !skipAnimations) {
        penTaker.facing = Math.atan2(PITCH_H / 2 - penTaker.y, goalX - penTaker.x);
        if (pen.timer < 0.42) {
          const runBlend = Math.min(1, 9.5 * dt);
          const nextX = penTaker.x + (spotX - penTaker.x) * runBlend;
          const nextY = penTaker.y + (PITCH_H / 2 - penTaker.y) * runBlend;
          penTaker.vx = (nextX - penTaker.x) / Math.max(0.008, dt);
          penTaker.vy = (nextY - penTaker.y) / Math.max(0.008, dt);
          penTaker.x = nextX;
          penTaker.y = nextY;
        }
      }
      if (penGk && !skipAnimations) {
        // Subtle goalkeeper line bounce reading the striker's body language
        penGk.facing = Math.atan2(PITCH_H / 2 - penGk.y, spotX - penGk.x);
        penGk.y = PITCH_H / 2 + Math.sin(this.visualClock * 7.5) * 0.42;
      }
      if (pen.timer <= 0) {
        this.executePenaltyKickShot();
      }
      return;
    }

    if (this.restartTimer > 0) {
      this.restartTimer -= skipAnimations ? 10 : dt;
      if (this.restartTimer <= 0) {
        this.resetKickoffPositions(this.restartSide);
      }
      return;
    }

    const matchDt = dt * this.SIM_TIME_SCALE;
    this.matchSeconds += matchDt;
    this.transitionTimer += dt;
    if (this.backpassHysteresisTimer > 0) {
      this.backpassHysteresisTimer = Math.max(0, this.backpassHysteresisTimer - dt);
    }
    if ((this.ball.gkProtectedReleaseTimer ?? 0) > 0) {
      this.ball.gkProtectedReleaseTimer = Math.max(0, (this.ball.gkProtectedReleaseTimer ?? 0) - dt);
      if (this.ball.gkProtectedReleaseTimer <= 0) {
        this.ball.gkReleaseSide = null;
      }
    }

    if (this.homeShoutTimer > 0) this.homeShoutTimer = Math.max(0, this.homeShoutTimer - matchDt);
    else this.homeShoutBoost = 1;
    if (this.awayShoutTimer > 0) this.awayShoutTimer = Math.max(0, this.awayShoutTimer - matchDt);
    else this.awayShoutBoost = 1;
    if (this.homeShoutCooldown > 0) this.homeShoutCooldown = Math.max(0, this.homeShoutCooldown - matchDt);

    const minDelta = matchDt / 60;
    for (const p of this.simPlayers) {
      if (!p.redCard) {
        p.minutesPlayed += minDelta;
        if (p.oneTwoTimer > 0) p.oneTwoTimer = Math.max(0, p.oneTwoTimer - dt);
      }
    }

    // FIFA Advantage Rule timer evaluation
    if (this.advantageState) {
      this.advantageState.timer -= dt;
      const advOwner = this.ball.ownerId ? this.simPlayers.find((p) => p.id === this.ball.ownerId) : null;
      if (advOwner && advOwner.side !== this.advantageState.side) {
        // Advantage lost immediately -> referee blows whistle & pulls play back!
        const adv = this.advantageState;
        this.advantageState = null;
        this.officials.referee.whistleTimer = 0.85;
        this.onAudio?.('foul');
        if (adv.pendingYellow) {
          const offender = this.simPlayers.find((p) => p.id === adv.offenderId);
          if (offender && !offender.redCard) {
            this.issueYellowCard(offender);
          }
        }
        this.setupDirectFreeKick(adv.side, adv.spotX, adv.spotY);
        return;
      }
      if (this.advantageState.timer <= 0) {
        // Advantage played successfully; apply delayed yellow if warranted
        if (this.advantageState.pendingYellow) {
          const offender = this.simPlayers.find((p) => p.id === this.advantageState!.offenderId);
          if (offender && !offender.redCard) {
            this.issueYellowCard(offender);
          }
        }
        this.advantageState = null;
      }
    }

    // Dynamic FIFA Injury Time (+1 to +8 mins based on goals, VAR checks, injuries & subs)
    if (this.phase === 'FIRST_HALF') {
      if (this.matchSeconds >= 2700 && !this.firstHalfAddedAnnounced) {
        this.firstHalfAddedAnnounced = true;
        const injuryMins = Math.min(2, this.homeDynamicInjuries + this.awayDynamicInjuries);
        const subMins = Math.floor((this.homeSubsUsed + this.awaySubsUsed) * 0.5);
        this.firstHalfAddedMins = clamp(
          1 + Math.round((this.homeGoals + this.awayGoals) * 0.5) + this.varChecksCount * 1 + injuryMins + subMins,
          1,
          6,
        );
        this.pushEvent({
          type: 'Tactic',
          textId: `Ofisial keempat mengangkat papan tambahan waktu babak pertama: +${this.firstHalfAddedMins} menit.`,
          textEn: `Fourth official signals +${this.firstHalfAddedMins} minutes of first-half added time.`,
        });
      }
      if (this.matchSeconds >= 2700 + this.firstHalfAddedMins * 60 && !this.ball.shotInFlight) {
        this.matchSeconds = 2700;
        this.phase = 'HALF_TIME';
        this.advantageState = null;
        this.onAudio?.('kickoff');
        this.pushEvent({
          type: 'HalfTime',
          textId: `Turun minum (45+${this.firstHalfAddedMins}')! Skor sementara ${this.homeClub.shortName} ${this.homeGoals} - ${this.awayGoals} ${this.awayClub.shortName}.`,
          textEn: `Half-time (45+${this.firstHalfAddedMins}')! Score stands at ${this.homeClub.shortName} ${this.homeGoals} - ${this.awayGoals} ${this.awayClub.shortName}.`,
        });
        return;
      }
    }

    if (this.phase === 'SECOND_HALF') {
      if (this.matchSeconds >= 5400 && !this.secondHalfAddedAnnounced) {
        this.secondHalfAddedAnnounced = true;
        const totalSubs = this.homeSubsUsed + this.awaySubsUsed + (this.homeConcussionSubUsed ? 1 : 0) + (this.awayConcussionSubUsed ? 1 : 0);
        const injuryMins = Math.min(3, this.homeDynamicInjuries + this.awayDynamicInjuries);
        this.secondHalfAddedMins = clamp(
          1 +
            Math.floor(totalSubs / 2) +
            Math.min(3, this.varChecksCount) +
            injuryMins +
            Math.floor((this.homeGoals + this.awayGoals) / 2),
          1,
          8,
        );
        this.pushEvent({
          type: 'Tactic',
          textId: `Tambahan waktu babak kedua (Injury Time): +${this.secondHalfAddedMins} menit!`,
          textEn: `Second-half added time signaled: +${this.secondHalfAddedMins} minutes!`,
        });
      }
      if (this.matchSeconds >= 5400 + this.secondHalfAddedMins * 60 && !this.ball.shotInFlight) {
        this.matchSeconds = 5400 + this.secondHalfAddedMins * 60;
        this.phase = 'FULL_TIME';
        this.advantageState = null;
        this.onAudio?.('fulltime');
        this.pushEvent({
          type: 'FullTime',
          textId: `Peluit panjang berbunyi (90+${this.secondHalfAddedMins}')! Hasil akhir ${this.homeClub.name} ${this.homeGoals} - ${this.awayGoals} ${this.awayClub.name}.`,
          textEn: `Full-time whistle (90+${this.secondHalfAddedMins}')! Final score: ${this.homeClub.name} ${this.homeGoals} - ${this.awayGoals} ${this.awayClub.name}.`,
        });
        return;
      }
    }

    // Smart Adaptive Opponent Manager AI (tactical shifts + intelligent fatigue/card/scoreline subs)
    const min = this.getMinute();
    const aiSide: 'home' | 'away' = this.userSide === 'home' ? 'away' : 'home';
    const aiSubsUsed = aiSide === 'home' ? this.homeSubsUsed : this.awaySubsUsed;
    const aiBench = aiSide === 'home' ? this.homeBenchIds : this.awayBenchIds;
    const aiMaxSubs = this.getMaxSubs();
    const aiTactics = aiSide === 'home' ? this.homeTactics : this.awayTactics;
    const aiClub = aiSide === 'home' ? this.homeClub : this.awayClub;
    const aiScoreDiff = aiSide === 'home' ? this.homeGoals - this.awayGoals : this.awayGoals - this.homeGoals;

    // 1. Mandatory immediate reaction to SEVERE injuries: sub immediately, or withdraw down a player if 0 subs/windows remain
    const aiSevere = this.simPlayers.find(
      (p) => p.side === aiSide && !p.redCard && p.injurySeverity === 'SEVERE',
    );
    if (aiSevere) {
      let replaced = false;
      if (aiBench.length > 0) {
        const rep = this.pickBestBenchReplacement(
          aiSide,
          aiSevere.position,
          undefined,
          aiSevere.position === 'GK',
        );
        if (rep) {
          replaced = this.makeSubstitution(aiSide, aiSevere.id, rep.id);
        }
      }
      if (!replaced) {
        this.withdrawInjuredPlayer(aiSide, aiSevere.id);
      }
    }

    // 2. Periodic 2nd-half tactical adaptation & smart substitutions (scoreline, fatigue, yellow-card risk)
    if (this.phase === 'SECOND_HALF' && min >= this.lastAiTacticalCheckMin + 5) {
      this.lastAiTacticalCheckMin = min;

      // Dynamic Mentality, Pressing & Line Height Shifts (70'+ Trailing -> Attacking/High Press; 80'+ 1-goal Lead -> Cautious/Low Block)
      if (aiScoreDiff < 0 && min >= 58) {
        const isLateChase = min >= 70;
        const wantAttackMode = isLateChase ? 'Attacking' : 'Positive';
        if (
          this.aiManagerMode !== 'CHASE' ||
          (isLateChase &&
            (aiTactics.teamInstructions.mentality !== 'Attacking' ||
              aiTactics.teamInstructions.defensiveLine !== 'High'))
        ) {
          const prevMent = aiTactics.teamInstructions.mentality;
          this.aiManagerMode = 'CHASE';
          aiTactics.teamInstructions.mentality = wantAttackMode;
          aiTactics.teamInstructions.pressing = min >= 78 ? 'Urgent' : 'High';
          aiTactics.teamInstructions.defensiveLine = 'High';
          aiTactics.teamInstructions.lineOfEngagement = 'High';
          aiTactics.teamInstructions.tempo = min >= 78 ? 'Much Higher' : 'Higher';
          aiTactics.teamInstructions.directness = min >= 78 ? 'More Direct' : 'Standard';
          aiTactics.teamInstructions.counterPress = true;
          aiTactics.teamInstructions.regroup = false;
          aiTactics.teamInstructions.counterAttack = true;
          aiTactics.teamInstructions.transitionBehavior = 'FastCounter';
          aiTactics.teamInstructions.pressingTrigger = 'CenterBacks';
          aiTactics.teamInstructions.defensiveCompactness = 'Wide';
          aiTactics.teamInstructions.width = 'Wide';
          this.pushEvent({
            type: 'Tactic',
            clubId: aiClub.id,
            textId: `Taktik ${aiClub.shortName} (${min}'): Pelatih beralih ke Menyerang / Pressing Tinggi & menaikkan garis pertahanan demi mengejar ketertinggalan!`,
            textEn: `${aiClub.shortName} Tactical Shift (${min}'): Opponent switches to Attacking / High Press and pushes the defensive line up chasing a goal!`,
            tacticalShift: {
              source: 'AI_MANAGER',
              clubId: aiClub.id,
              side: aiSide,
              mode: 'CHASE',
              fromFormation: aiTactics.formation,
              toFormation: aiTactics.formation,
              fromMentality: prevMent,
              toMentality: wantAttackMode,
              triggerId: `Tertinggal ${Math.abs(aiScoreDiff)} gol di menit ${min}' — Menyerang / Pressing Tinggi`,
              triggerEn: `Trailing by ${Math.abs(aiScoreDiff)} at ${min}' — Attacking / High Press`,
              rationaleId: `AI ${aiClub.shortName} beralih ke ${wantAttackMode} dengan pressing ${aiTactics.teamInstructions.pressing}, garis pertahanan tinggi, dan tempo ${aiTactics.teamInstructions.tempo}.`,
              rationaleEn: `${aiClub.shortName} AI switched to ${wantAttackMode} with ${aiTactics.teamInstructions.pressing} pressing, High defensive line, and ${aiTactics.teamInstructions.tempo} tempo.`,
            },
          });
        }
      } else if (aiScoreDiff === 1 && min >= 80) {
        if (
          this.aiManagerMode !== 'PROTECT' ||
          aiTactics.teamInstructions.mentality !== 'Defensive' ||
          aiTactics.teamInstructions.defensiveLine !== 'Low'
        ) {
          const prevMent = aiTactics.teamInstructions.mentality;
          this.aiManagerMode = 'PROTECT';
          aiTactics.teamInstructions.mentality = 'Defensive';
          aiTactics.teamInstructions.defensiveLine = 'Low';
          aiTactics.teamInstructions.lineOfEngagement = 'Low';
          aiTactics.teamInstructions.pressing = 'Low';
          aiTactics.teamInstructions.tempo = 'Lower';
          aiTactics.teamInstructions.regroup = true;
          aiTactics.teamInstructions.counterPress = false;
          aiTactics.teamInstructions.transitionBehavior = 'ImmediateRegroup';
          aiTactics.teamInstructions.defensiveCompactness = 'Compact';
          aiTactics.teamInstructions.workBallIntoBox = true;
          this.pushEvent({
            type: 'Tactic',
            clubId: aiClub.id,
            textId: `Taktik ${aiClub.shortName} (${min}'): Unggul 1 gol — lawan beralih ke Hati-hati / Blok Rendah (Low Block) untuk mengunci kemenangan.`,
            textEn: `${aiClub.shortName} Tactical Shift (${min}'): Protecting a 1-goal lead — opponent drops into Cautious / Low Block to close out the match.`,
            tacticalShift: {
              source: 'AI_MANAGER',
              clubId: aiClub.id,
              side: aiSide,
              mode: 'PROTECT',
              fromFormation: aiTactics.formation,
              toFormation: aiTactics.formation,
              fromMentality: prevMent,
              toMentality: 'Defensive',
              triggerId: `Unggul 1 gol di menit ${min}' — Hati-hati / Blok Rendah`,
              triggerEn: `Protecting 1-goal lead at ${min}' — Cautious / Low Block`,
              rationaleId: `AI ${aiClub.shortName} menurunkan garis pertahanan ke Low Block, memperlambat tempo, dan mengaktifkan Regroup untuk menutup ruang.`,
              rationaleEn: `${aiClub.shortName} AI dropped into a Cautious Low Block, slowed tempo, and toggled Regroup to see out the game.`,
            },
          });
        }
      } else if (aiScoreDiff === 0 && min >= 70 && this.aiManagerMode !== 'BASE') {
        const prevMent = aiTactics.teamInstructions.mentality;
        this.aiManagerMode = 'BASE';
        aiTactics.teamInstructions.mentality = 'Balanced';
        aiTactics.teamInstructions.pressing = 'Standard';
        aiTactics.teamInstructions.defensiveLine = 'Standard';
        aiTactics.teamInstructions.lineOfEngagement = 'Standard';
        aiTactics.teamInstructions.defensiveCompactness = 'Standard';
        aiTactics.teamInstructions.transitionBehavior = 'ControlledBuild';
        this.pushEvent({
          type: 'Tactic',
          clubId: aiClub.id,
          textId: `Taktik ${aiClub.shortName}: Skor kembali imbang, pelatih menstabilkan bentuk ke mode Seimbang.`,
          textEn: `${aiClub.shortName} Tactical Shift: Scores level — manager resets shape back to Balanced control.`,
          tacticalShift: {
            source: 'AI_MANAGER',
            clubId: aiClub.id,
            side: aiSide,
            mode: 'BASE',
            fromFormation: aiTactics.formation,
            toFormation: aiTactics.formation,
            fromMentality: prevMent,
            toMentality: 'Balanced',
            triggerId: `Skor imbang di menit ${min}' — stabilisasi taktik`,
            triggerEn: `Level scoreline at ${min}' — tactical reset`,
            rationaleId: `AI ${aiClub.shortName} menarik kembali risiko berlebih dan menstabilkan garis pertahanan ke standar.`,
            rationaleEn: `${aiClub.shortName} AI dialed back excess risk and restored standard pressing and defensive height.`,
          },
        });
      }

      // Smart 5-scenario AI substitutions (min 55–88): batch up to 2 subs inside the same FIFA window!
      if (aiBench.length > 0 && min >= 55 && min <= 88) {
        for (let aiBatch = 0; aiBatch < 2; aiBatch++) {
          const currentAiSubs = aiSide === 'home' ? this.homeSubsUsed : this.awaySubsUsed;
          if (currentAiSubs >= aiMaxSubs || aiBench.length === 0) break;
          const onPitchOutfield = this.simPlayers.filter(
            (p) => p.side === aiSide && !p.redCard && p.position !== 'GK',
          );
          const aiPhil = getPhilosophyById(aiTactics.activePhilosophyId ?? 'positional_modern');
          // Scenario 1: In-Match Injury / Knock
          const injuredAi = onPitchOutfield.find(
            (p) => p.injurySeverity === 'SEVERE' || p.injurySeverity === 'KNOCK',
          );
          // Scenario 3: Yellow-Card Red-Risk Prevention (booked defender/DM/aggressive player)
          const bookedRisk =
            min >= 56
              ? onPitchOutfield.find(
                  (p) =>
                    p.yellowCard &&
                    (p.instructions.tackleHarder ||
                      aiTactics.teamInstructions.getStuckIn ||
                      p.position === 'CB' ||
                      p.position === 'DM' ||
                      p.position === 'LB' ||
                      p.position === 'RB') &&
                    p.stamina < 80,
                )
              : undefined;
          // Scenario 2: Fatigue < 65% (min 58+, slightly earlier for Pressing philosophies)
          const aiFatigueCut = aiPhil?.category === 'Pressing' ? 68 : 65;
          const tired = [...onPitchOutfield].sort((a, b) => a.stamina - b.stamina)[0];
          const fatigueTarget =
            min >= 58 && tired && tired.stamina < aiFatigueCut ? tired : undefined;
          // Scenario 4: Poor Match Rating < 5.9 (min 60+)
          const poorRatingTarget =
            min >= 60
              ? [...onPitchOutfield]
                  .filter((p) => p.rating < 5.9 && p.minutesPlayed >= 35)
                  .sort((a, b) => a.rating - b.rating)[0]
              : undefined;
          // Scenario 5: Scoreline & Philosophy Tactical Shifts (min 65–82)
          const chasingTarget =
            aiScoreDiff < 0 && min >= 65 && min <= 82
              ? [...onPitchOutfield]
                  .filter((p) => p.stamina < 76 || p.position === 'DM' || p.position === 'CM')
                  .sort((a, b) => a.stamina - b.stamina)[0]
              : undefined;
          const protectingTarget =
            aiScoreDiff >= 1 && min >= 68 && min <= 84
              ? [...onPitchOutfield]
                  .filter((p) => p.stamina < 74 || p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'AM')
                  .sort((a, b) => a.stamina - b.stamina)[0]
              : undefined;
          const lateFreshLegs =
            tired && min >= 68 && tired.stamina < 75 ? tired : undefined;

          const subOut =
            injuredAi ??
            bookedRisk ??
            fatigueTarget ??
            poorRatingTarget ??
            chasingTarget ??
            protectingTarget ??
            lateFreshLegs;

          if (!subOut) break;
          const desiredPos =
            aiScoreDiff < 0 && min >= 65 && (subOut.position === 'DM' || subOut.position === 'CM')
              ? aiPhil?.category === 'Transition'
                ? 'LW'
                : 'AM'
              : aiScoreDiff >= 1 && min >= 68 && (subOut.position === 'AM' || subOut.position === 'LW' || subOut.position === 'RW')
              ? aiPhil?.category === 'Possession'
                ? 'CM'
                : 'DM'
              : subOut.position;
          const rep =
            this.pickBestBenchReplacement(aiSide, desiredPos, undefined, false, {
              preferAttackingImpact: aiScoreDiff < 0 && min >= 65,
              preferDefensiveSolidity: aiScoreDiff >= 1 && min >= 68,
            }) ?? this.pickBestBenchReplacement(aiSide, subOut.position);
          if (!rep) break;
          const ok = this.makeSubstitution(aiSide, subOut.id, rep.id);
          if (!ok) break;
        }
      }
    }
    this.evaluateInMatchFatigueAndAggravationInjuries();
    this.evaluateAssistantAndAutoSub();

    const owner = this.ball.ownerId ? this.simPlayers.find((p) => p.id === this.ball.ownerId) ?? null : null;
    const possessingSide: 'home' | 'away' | null = owner
      ? owner.side
      : this.ball.lastTouchClubId === this.homeClub.id
      ? 'home'
      : this.ball.lastTouchClubId === this.awayClub.id
      ? 'away'
      : null;

    if (possessingSide && possessingSide !== this.lastPossessingSide) {
      this.lastPossessingSide = possessingSide;
      this.transitionTimer = 0;
    }

    if (possessingSide === 'home') {
      this.homePossTicks++;
      const bxNormH = this.ball.x / PITCH_W;
      if (bxNormH < 0.34) this.homePossZoneTicks.def++;
      else if (bxNormH < 0.67) this.homePossZoneTicks.mid++;
      else this.homePossZoneTicks.att++;
    } else if (possessingSide === 'away') {
      this.awayPossTicks++;
      const bxNormA = (PITCH_W - this.ball.x) / PITCH_W;
      if (bxNormA < 0.34) this.awayPossZoneTicks.def++;
      else if (bxNormA < 0.67) this.awayPossZoneTicks.mid++;
      else this.awayPossZoneTicks.att++;
    }

    this.evaluateTeamPhases(possessingSide);
    this.evaluateAdaptiveMatchFlow();

    this.markingRefreshAccum += dt;
    if (this.markingRefreshAccum >= 0.35) {
      this.markingRefreshAccum = 0;
      this.updateDefensiveAssignments();
    }

    this.ratingSyncAccum += dt;
    if (this.ratingSyncAccum >= 1.2) {
      this.ratingSyncAccum = 0;
      this.recomputeNormalizedRatings();
    }

    // Sample analytics zone grid, player heat maps, defensive line height & 5-min momentum bins
    this.sampleAccum += dt;
    if (this.sampleAccum >= 0.35) {
      this.sampleAccum = 0;
      const gx = clamp(Math.floor((this.ball.x / PITCH_W) * 12), 0, 11);
      const gy = clamp(Math.floor((this.ball.y / PITCH_H) * 8), 0, 7);
      this.zoneGrid[gy][gx] += 1;
      const minBin = clamp(Math.floor(this.getMinute() / 5), 0, 17);
      const bxNorm = this.ball.x / PITCH_W; // 0..1 (1 = away goal, 0 = home goal)
      const homeTerr = bxNorm * 65 + (possessingSide === 'home' ? 35 : possessingSide === 'away' ? 5 : 18);
      const awayTerr = (1 - bxNorm) * 65 + (possessingSide === 'away' ? 35 : possessingSide === 'home' ? 5 : 18);
      this.momentumBinsAccum[minBin].homeSum += homeTerr;
      this.momentumBinsAccum[minBin].awaySum += awayTerr;
      this.momentumBinsAccum[minBin].samples += 1;

      // Track real average defensive line height (out of possession CB/FB mean depth 0..100)
      if (possessingSide === 'away') {
        const homeDefs = this.simPlayers.filter(
          (pl) => pl.side === 'home' && !pl.redCard && (pl.position === 'CB' || pl.position === 'LB' || pl.position === 'RB'),
        );
        if (homeDefs.length > 0) {
          const avgX = homeDefs.reduce((s, pl) => s + (pl.x / PITCH_W) * 100, 0) / homeDefs.length;
          this.homeDefLineYSum += avgX;
          this.homeDefLineSamples += 1;
        }
      } else if (possessingSide === 'home') {
        const awayDefs = this.simPlayers.filter(
          (pl) => pl.side === 'away' && !pl.redCard && (pl.position === 'CB' || pl.position === 'LB' || pl.position === 'RB'),
        );
        if (awayDefs.length > 0) {
          const avgX = awayDefs.reduce((s, pl) => s + ((PITCH_W - pl.x) / PITCH_W) * 100, 0) / awayDefs.length;
          this.awayDefLineYSum += avgX;
          this.awayDefLineSamples += 1;
        }
      }

      const isFirstHalfPhase = this.phase === 'FIRST_HALF';
      const isSecondHalfPhase = this.phase === 'SECOND_HALF';
      for (const p of this.simPlayers) {
        if (!p.redCard) {
          p.posSumX += p.x;
          p.posSumY += p.y;
          p.posSamples += 1;
          const weight = p.id === this.ball.ownerId ? 3 : 1;
          const hx = clamp(Math.floor((p.x / PITCH_W) * 8), 0, 7);
          const hy = clamp(Math.floor((p.y / PITCH_H) * 6), 0, 5);
          p.heatGrid[hy][hx] += weight;

          // High-resolution 18x12 phase-segmented heatmap sampling (zero heap allocations)
          const hmx = clamp(Math.floor((p.x / PITCH_W) * 18), 0, 17);
          const hmy = clamp(Math.floor((p.y / PITCH_H) * 12), 0, 11);
          const hmIdx = hmy * 18 + hmx;
          const px = p.x;
          const py = p.y;

          p.hmAll.grid[hmIdx] = Math.min(65535, p.hmAll.grid[hmIdx] + weight);
          p.hmAll.samples += 1;
          p.hmAll.sumX += px;
          p.hmAll.sumY += py;

          if (isFirstHalfPhase) {
            p.hmFirstHalf.grid[hmIdx] = Math.min(65535, p.hmFirstHalf.grid[hmIdx] + weight);
            p.hmFirstHalf.samples += 1;
            p.hmFirstHalf.sumX += px;
            p.hmFirstHalf.sumY += py;
          } else if (isSecondHalfPhase) {
            p.hmSecondHalf.grid[hmIdx] = Math.min(65535, p.hmSecondHalf.grid[hmIdx] + weight);
            p.hmSecondHalf.samples += 1;
            p.hmSecondHalf.sumX += px;
            p.hmSecondHalf.sumY += py;
          }

          if (possessingSide === p.side) {
            p.hmAttacking.grid[hmIdx] = Math.min(65535, p.hmAttacking.grid[hmIdx] + weight);
            p.hmAttacking.samples += 1;
            p.hmAttacking.sumX += px;
            p.hmAttacking.sumY += py;
          } else if (possessingSide !== null) {
            p.hmDefending.grid[hmIdx] = Math.min(65535, p.hmDefending.grid[hmIdx] + weight);
            p.hmDefending.samples += 1;
            p.hmDefending.sumX += px;
            p.hmDefending.sumY += py;
          }
        }
      }
      this.syncDerivedStats();
    }

    // Determine STRICT 1 Primary Presser + 1 Cover Defender with ZONAL PRIORITY & STICKINESS (HYSTERESIS)
    // Eliminates ball-swarming & flickering presser handoffs, while respecting FIFA Law 12 GK box protection!
    const ownerInGkHands = this.isGkHoldingInHands(owner);
    (['home', 'away'] as const).forEach((side) => {
      // FIFA Law 12: Never send a presser to crowd a GK holding ball in hands inside own box
      if (ownerInGkHands && owner && owner.side !== side) {
        this.primaryPresserId[side] = null;
        this.coverDefenderId[side] = null;
        this.looseBallChaserId[side] = null;
        return;
      }

      const ownGoalX = side === 'home' ? 0 : PITCH_W;
      const ballDistFromOwnGoal = Math.abs(this.ball.x - ownGoalX);
      const ballInDefThird = ballDistFromOwnGoal < 35;
      const ballOnFlank = Math.abs(this.ball.y - PITCH_H / 2) > 16;

      const pressCost = (p: SimPlayer): number => {
        const d = dist(p.x, p.y, this.ball.x, this.ball.y);
        let penalty = 0;
        if (p.position === 'CB') {
          // CBs hold their central defensive zone unless ball enters defensive third & central channel!
          if (!ballInDefThird) penalty += 24;
          else if (ballOnFlank && d > 11) penalty += 14;
          if (p.instructions.holdPosition) penalty += 6;
        } else if (p.position === 'LB' || p.position === 'RB') {
          const rawSideX = side === 'home' ? p.baseX : 100 - p.baseX;
          const myFlank = (rawSideX < 50 && this.ball.y < PITCH_H * 0.52) || (rawSideX > 50 && this.ball.y > PITCH_H * 0.48);
          if (!myFlank && ballDistFromOwnGoal > 26) penalty += 16;
        } else if (p.role === 'Anchor Man' || p.role === 'Half-Back') {
          if (d > 14) penalty += 7;
        } else if (p.role === 'Pressing Forward' || p.role === 'Ball-Winning Midfielder') {
          penalty -= 4.5;
        }
        // Tactical mental attributes: high workRate & determination press more willingly
        penalty -= (p.workRate - 11) * 0.25 + (p.determination - 11) * 0.14;
        if (p.instructions.pressMore) penalty -= 3.5;
        return d + penalty;
      };

      const candidates = this.simPlayers.filter((p) => p.side === side && !p.redCard && p.position !== 'GK');
      const sorted = candidates.sort((a, b) => pressCost(a) - pressCost(b));

      // Presser Stickiness (Hysteresis): prevent erratic tick-by-tick presser flicker between two defenders
      const prevPrimary = this.primaryPresserId[side]
        ? candidates.find((p) => p.id === this.primaryPresserId[side]) ?? null
        : null;
      const bestCandidate = sorted[0] ?? null;
      let primary = bestCandidate;
      if (prevPrimary && bestCandidate && prevPrimary.id !== bestCandidate.id) {
        const prevDist = dist(prevPrimary.x, prevPrimary.y, this.ball.x, this.ball.y);
        const prevCost = pressCost(prevPrimary);
        const bestCost = pressCost(bestCandidate);
        const stillInPressRange = prevDist < 16.5;
        // Keep current presser unless hysteresis lock expired OR challenger is decisively closer (> 2.8m better)
        if (stillInPressRange && (this.presserLockTimer[side] > 0 || prevCost - bestCost < 2.8)) {
          primary = prevPrimary;
        } else {
          this.presserLockTimer[side] = 1.15;
        }
      } else if (primary && !prevPrimary) {
        this.presserLockTimer[side] = 1.15;
      }

      this.primaryPresserId[side] = primary?.id ?? null;

      // Never pull BOTH center-backs out simultaneously; pick a midfielder or FB for cover if primary is CB
      const cover =
        sorted.find(
          (p) =>
            p.id !== primary?.id &&
            !(primary?.position === 'CB' && p.position === 'CB'),
        ) ?? sorted[1] ?? null;
      this.coverDefenderId[side] = cover?.id ?? null;

      // Strict SINGLE Loose-Ball Chaser per team when ball is free (kills chaotic multi-player swarming!)
      if (!owner && !this.ball.shotInFlight) {
        const projX = clamp(this.ball.x + this.ball.vx * 0.22, 2.5, PITCH_W - 2.5);
        const projY = clamp(this.ball.y + this.ball.vy * 0.22, 2.5, PITCH_H - 2.5);
        const designatedTarget = this.ball.passTargetId
          ? candidates.find((p) => p.id === this.ball.passTargetId) ?? null
          : null;
        if (designatedTarget) {
          this.looseBallChaserId[side] = designatedTarget.id;
        } else {
          let bestChaser: SimPlayer | null = null;
          let bestChaserDist = Infinity;
          for (const c of candidates) {
            const cd = dist(c.x, c.y, projX, projY);
            if (cd < bestChaserDist) {
              bestChaserDist = cd;
              bestChaser = c;
            }
          }
          this.looseBallChaserId[side] = bestChaser?.id ?? null;
        }
      } else {
        this.looseBallChaserId[side] = null;
      }
    });

    // Update live FM PC Highlight & Philosophy Scenario context
    this.updateHighlightAndScenarioState(possessingSide, owner);

    // Identify 2 closest support-triangle teammates around ball carrier
    const triangleSupportIds = new Set<string>();
    if (owner) {
      const mates = this.simPlayers
        .filter((p) => p.side === owner.side && p.id !== owner.id && !p.redCard && p.position !== 'GK')
        .sort((a, b) => dist(a.x, a.y, owner.x, owner.y) - dist(b.x, b.y, owner.x, owner.y))
        .slice(0, 2);
      mates.forEach((m) => triangleSupportIds.add(m.id));
    }

    // Keeper's Ball Claim Priority: prevents CBs from sprinting into their own rushing GK
    this.gkClaimingSide = null;
    if (!owner && !this.ball.shotInFlight) {
      for (const side of ['home', 'away'] as const) {
        const gk = this.simPlayers.find((p) => p.side === side && !p.redCard && p.position === 'GK');
        if (!gk) continue;
        const ownGoalX = side === 'home' ? 0 : PITCH_W;
        const isSweeper = gk.role === 'Sweeper Keeper';
        const distBallGoal = Math.abs(this.ball.x - ownGoalX);
        const distGkBall = dist(gk.x, gk.y, this.ball.x, this.ball.y);
        if (
          distBallGoal < (isSweeper ? 21 : 15) &&
          Math.abs(this.ball.y - PITCH_H / 2) < 22 &&
          distGkBall < (isSweeper ? 16 : 11.5)
        ) {
          this.gkClaimingSide = side;
          break;
        }
      }
    }

    const defLines = {
      home: this.computeSynchronizedDefLine('home', this.homeTacticalPhase),
      away: this.computeSynchronizedDefLine('away', this.awayTacticalPhase),
    };
    const secondLastDefLines = {
      home: this.computeSecondLastDefenderX('home'),
      away: this.computeSecondLastDefenderX('away'),
    };

    // Update all 22 players with deep phase & role-aware steering
    for (const p of this.simPlayers) {
      if (p.redCard) continue;
      if (p.actionCooldown > 0) p.actionCooldown = Math.max(0, p.actionCooldown - dt);

      const isOwner = owner?.id === p.id;
      const teamTactics = p.side === 'home' ? this.homeTactics : this.awayTactics;
      const teamPhase = p.side === 'home' ? this.homeTacticalPhase : this.awayTacticalPhase;
      const inPossession = possessingSide === p.side;
      const oppDefLineX = p.side === 'home' ? defLines.away : defLines.home;
      const oppSecondLastDefX = p.side === 'home' ? secondLastDefLines.away : secondLastDefLines.home;
      const ownDefLineX = defLines[p.side];

      const plan = this.computePlayerTacticalPlan(
        p,
        teamTactics,
        teamPhase,
        inPossession,
        isOwner,
        owner,
        this.primaryPresserId[p.side] === p.id,
        this.coverDefenderId[p.side] === p.id,
        triangleSupportIds.has(p.id),
        ownDefLineX,
        oppDefLineX,
        oppSecondLastDefX,
      );

      p.intent = plan.intent;
      p.targetX = plan.x;
      p.targetY = plan.y;

      const dx = plan.x - p.x;
      const dy = plan.y - p.y;
      const d = Math.hypot(dx, dy);

      const lateOrTrailing =
        this.getMinute() >= 65 ||
        (p.side === 'home' ? this.homeGoals < this.awayGoals : this.awayGoals < this.homeGoals);
      const determinationBoost = lateOrTrailing ? (p.determination - 10) * 0.0055 : 0;
      const staminaFactor = clamp(0.86 + (p.stamina / 100) * 0.14 + determinationBoost, 0.83, 1.05);
      // SEVERE injuries immediately prevent normal sprinting (player halts/limps until substituted or withdrawn)
      const injurySpeedMult =
        p.injurySeverity === 'SEVERE'
          ? 0.22
          : p.injurySeverity === 'KNOCK'
          ? 0.82
          : p.injurySeverity === 'NIGGLE'
          ? 0.94
          : 1.0;
      const shoutMult = p.side === 'home' ? this.homeShoutBoost : this.awayShoutBoost;
      const isSprintIntent =
        plan.intent === 'RUN_IN_BEHIND' ||
        plan.intent === 'OVERLAP' ||
        plan.intent === 'BOX_CRASH' ||
        plan.intent === 'PRESS_BALL' ||
        plan.intent === 'TRACK_RUNNER';
      const ownerOi = owner && p.side === this.userSide ? this.oppositionInstructions[owner.id] : undefined;
      const oiPressBoost =
        ownerOi &&
        (ownerOi.triggerPress || ownerOi.tightMarking) &&
        (this.primaryPresserId[p.side] === p.id || this.coverDefenderId[p.side] === p.id)
          ? 1.07
          : 1.0;
      const homeAtmospherePressBoost =
        this.hasBigMatchHomeAtmosphere &&
        p.side === 'home' &&
        (plan.intent === 'PRESS_BALL' ||
          plan.intent === 'TRACK_RUNNER' ||
          this.primaryPresserId.home === p.id)
          ? 1.04
          : 1.0;
      const superSubSpeedMult = p.superSubActive ? 1.15 : 1.0;
      const maxSpeed =
        (5.1 + (p.pace / 20) * 3.45) *
        staminaFactor *
        injurySpeedMult *
        shoutMult *
        oiPressBoost *
        homeAtmospherePressBoost *
        superSubSpeedMult *
        (isOwner ? 0.89 : isSprintIntent ? 1.06 : 0.94);

      // Arrival damping (<= 1.2 units): eliminates micro-overshoot & back-and-forth vibrating
      const arrivalRadius = isOwner ? 0.6 : 1.2;
      const desiredSpeed = d > arrivalRadius ? Math.min(maxSpeed, d * 2.35) : 0;

      let dvx = d > arrivalRadius ? (dx / d) * desiredSpeed : 0;
      let dvy = d > arrivalRadius ? (dy / d) * desiredSpeed : 0;

      // Soft Circle Collision with Tangential Separation scaled by Strength & Balance
      // Enables legal shoulder-to-shoulder shielding/jostling without clumping or box deadlocks
      const pOwnGoalX = p.side === 'home' ? 0 : PITCH_W;
      const pInAnyBox =
        (p.x < 17.5 || p.x > PITCH_W - 17.5) && Math.abs(p.y - PITCH_H / 2) < 21;
      const pIsGkInOwnBox =
        p.position === 'GK' && Math.abs(p.x - pOwnGoalX) < 18 && Math.abs(p.y - PITCH_H / 2) < 22;

      let hasCloseNeighbor = false;
      if (!pIsGkInOwnBox && p.id !== this.setPieceTakerId) {
        let sepX = 0;
        let sepY = 0;
        const myPhys = p.strength * 0.58 + p.balance * 0.42;
        const myRoleProf = getSpecialistRoleSpatialProfile(p.role, p.duty, p.instructions, teamTactics.teamInstructions);
        const myShieldingBonus = isOwner && myRoleProf.shieldsUnderContact ? 2.4 : 0;

        for (const other of this.simPlayers) {
          if (other.id === p.id || other.redCard) continue;
          if (other.side === p.side && other.position === 'GK' && Math.abs(other.x - pOwnGoalX) < 18) {
            continue;
          }
          const ox = p.x - other.x;
          const oy = p.y - other.y;
          const od = Math.hypot(ox, oy);
          const sameSide = other.side === p.side;
          const minSep = sameSide ? (pInAnyBox ? 2.05 : 2.95) : 1.95;
          if (od < minSep) {
            hasCloseNeighbor = true;
            const safeDist = Math.max(0.08, od);
            const ratio = (minSep - od) / minSep;
            const nx = od > 0.05 ? ox / safeDist : p.id > other.id ? 1 : -1;
            const ny = od > 0.05 ? oy / safeDist : p.slotIndex % 2 === 0 ? 1 : -1;

            // Scale physical push by Strength & Balance during opponent shoulder duels
            let physYield = 1.0;
            if (!sameSide) {
              const otherPhys = other.strength * 0.58 + other.balance * 0.42;
              physYield = clamp(0.82 + (otherPhys - (myPhys + myShieldingBonus)) * 0.032, 0.42, 1.28);
            }

            const radialPush = Math.min(2.05, ratio * 2.05 * physYield);
            // Gentle tangential slide prevents head-on box deadlocks & lets players glide around each other
            const tangentSign = p.id > other.id ? 1 : -1;
            const tangentStrength = pInAnyBox || !sameSide ? 0.52 : 0.28;
            const tangentPush = Math.min(1.15, ratio * 1.35 * tangentStrength);
            const tx = -ny * tangentSign;
            const ty = nx * tangentSign;

            sepX += nx * radialPush + tx * tangentPush;
            sepY += ny * radialPush + ty * tangentPush;
          }
        }
        // Damp separation near pitch borders so players never bounce off the touchline/byline clamp
        if ((p.x < 2.6 && sepX < 0) || (p.x > PITCH_W - 2.6 && sepX > 0)) sepX = 0;
        if ((p.y < 2.6 && sepY < 0) || (p.y > PITCH_H - 2.6 && sepY > 0)) sepY = 0;
        const sepMag = Math.hypot(sepX, sepY);
        if (sepMag > 2.5) {
          sepX = (sepX / sepMag) * 2.5;
          sepY = (sepY / sepMag) * 2.5;
        }
        dvx += sepX;
        dvy += sepY;
      }

      // Smooth dt-based arrival deceleration & settle (replaces hard 1.2m snap to eliminate micro-teleport & jitter)
      if (d <= arrivalRadius && !hasCloseNeighbor && !isOwner) {
        const currSpeed = Math.hypot(p.vx, p.vy);
        if (d <= 0.06 && currSpeed < 0.28) {
          p.x = clamp(plan.x, 1.4, PITCH_W - 1.4);
          p.y = clamp(plan.y, 1.4, PITCH_H - 1.4);
          p.vx = 0;
          p.vy = 0;
        } else {
          const brakeBlend = Math.min(1, 10.5 * dt);
          p.vx -= p.vx * brakeBlend;
          p.vy -= p.vy * brakeBlend;
          const settleBlend = Math.min(1, 12.0 * dt);
          const nextX = p.x + p.vx * dt + (plan.x - p.x) * settleBlend;
          const nextY = p.y + p.vy * dt + (plan.y - p.y) * settleBlend;
          p.x = clamp(nextX, 1.4, PITCH_W - 1.4);
          p.y = clamp(nextY, 1.4, PITCH_H - 1.4);
          if (Math.hypot(plan.x - p.x, plan.y - p.y) <= 0.06 && Math.hypot(p.vx, p.vy) < 0.28) {
            p.x = clamp(plan.x, 1.4, PITCH_W - 1.4);
            p.y = clamp(plan.y, 1.4, PITCH_H - 1.4);
            p.vx = 0;
            p.vy = 0;
          }
        }
      } else {
        // True Agility-Scaled Turn-Braking & Realistic Momentum
        const currSpeed = Math.hypot(p.vx, p.vy);
        const desSpeedMag = Math.hypot(dvx, dvy);
        const agilityNorm = clamp((p.agility * 0.72 + p.accel * 0.28) / 20, 0.28, 1.0);
        let turnBrake = 1.0;
        if (currSpeed > 2.0 && desSpeedMag > 2.0) {
          const dot = (p.vx * dvx + p.vy * dvy) / (currSpeed * desSpeedMag);
          if (dot < 0.42) {
            turnBrake = 0.56 + agilityNorm * 0.24 + Math.max(-1, dot) * 0.2;
          }
        }

        const accelRate = (d <= arrivalRadius ? 9.2 : 3.8 + (p.accel / 20) * 3.6 + agilityNorm * 0.75) * turnBrake;
        const blend = Math.min(1, accelRate * dt);
        p.vx += (dvx - p.vx) * blend;
        p.vy += (dvy - p.vy) * blend;

        if (d <= arrivalRadius && Math.hypot(p.vx, p.vy) < 0.35) {
          p.vx = 0;
          p.vy = 0;
        }

        p.x = clamp(p.x + p.vx * dt, 1.4, PITCH_W - 1.4);
        p.y = clamp(p.y + p.vy * dt, 1.4, PITCH_H - 1.4);
      }

      const agilityNorm = clamp((p.agility * 0.72 + p.accel * 0.28) / 20, 0.28, 1.0);
      const speedNow = Math.hypot(p.vx, p.vy);
      // Open-body reception orientation: stationary teammates receiving a pass open hips slightly toward attack
      let targetFacing: number;
      if (speedNow > 0.6) {
        targetFacing = Math.atan2(p.vy, p.vx);
      } else if (inPossession && !isOwner && this.ball.passTargetId === p.id) {
        const toBall = Math.atan2(this.ball.y - p.y, this.ball.x - p.x);
        const attackAngle = p.side === 'home' ? 0 : Math.PI;
        targetFacing = lerpAngle(toBall, attackAngle, 0.32);
      } else {
        targetFacing = Math.atan2(this.ball.y - p.y, this.ball.x - p.x);
      }
      const turnRate = 7.4 + agilityNorm * 5.6;
      p.facing = lerpAngle(p.facing, targetFacing, Math.min(1, turnRate * dt));

      // Unified lightweight kinematics directly on SimPlayer (skipped during fastTrack to guarantee zero glitch!)
      if (!fastTrack) {
        if (speedNow > 0.45) {
          p.stridePhase = (p.stridePhase + dt * (5.2 + speedNow * 1.35)) % (Math.PI * 2);
          p.strideAmplitude += (clamp(speedNow / 7.5, 0, 1) - p.strideAmplitude) * Math.min(1, 10 * dt);
          p.bodyLean += (clamp(speedNow / 8.5, 0, 0.95) - p.bodyLean) * Math.min(1, 8 * dt);
        } else {
          p.strideAmplitude *= Math.max(0, 1 - 9 * dt);
          p.bodyLean *= Math.max(0, 1 - 9 * dt);
        }
        p.liftZ = p.jumpTimer > 0 ? Math.sin(clamp(p.jumpTimer / 0.52, 0, 1) * Math.PI) * 1.1 : 0;
        if (p.position === 'GK') {
          const distBallGoal = Math.abs(this.ball.x - pOwnGoalX);
          const readyTarget = !inPossession && distBallGoal < 28 ? clamp(1 - distBallGoal / 30, 0.25, 0.95) : 0;
          p.gkReadyBias += (readyTarget - p.gkReadyBias) * Math.min(1, 7 * dt);
        } else {
          p.gkReadyBias = 0;
        }
      } else {
        p.strideAmplitude = 0;
        p.bodyLean = 0;
        p.liftZ = 0;
        p.gkReadyBias = 0;
      }

      // Calibrated 90-minute stamina drain:
      // Fit player (95-100%) finishes 90' around 68-78% under normal pressing or 60-70% under Gegenpress.
      const staffDrainMult = p.side === 'home' ? this.homeStaminaDrainMult : this.awayStaminaDrainMult;
      const ti = teamTactics.teamInstructions;
      const isGegenpress =
        ti.pressing === 'Urgent' ||
        (ti.pressing === 'High' && ti.counterPress) ||
        teamTactics.activePhilosophyId === 'gegenpress';
      const teamPressMult = isGegenpress
        ? 1.32
        : ti.pressing === 'High'
        ? 1.15
        : ti.pressing === 'Low'
        ? 0.86
        : 1.0;
      const pressEffortMult = p.instructions.pressMore ? 1.07 : 1.0;
      const roleMult = clamp(getRoleStaminaDrainMultiplier(p.role, p.duty), 0.88, 1.10);
      const gkMult = p.position === 'GK' ? 0.42 : 1.0;
      const injuryDrainMult =
        p.injurySeverity === 'SEVERE'
          ? 1.35
          : p.injurySeverity === 'KNOCK'
          ? 1.18
          : p.injurySeverity === 'NIGGLE'
          ? 1.06
          : 1.0;
      const weatherStaminaMult =
        this.weather === 'HUMID_DUSK'
          ? 1.10
          : this.weather === 'TROPICAL_RAIN'
          ? 1.04
          : this.weather === 'HEAVY_WIND'
          ? 1.03
          : 1.0;
      const staminaResist = clamp(1.24 - p.staminaAttr * 0.022, 0.78, 1.18);
      const workRateMult = clamp(1.04 - (p.workRate - 10) * 0.004, 0.96, 1.08);
      const speedNorm = clamp(speedNow / 9.5, 0, 1);
      // Calibrated so a fit 90-minute starter ends around 68–82% (high-press 60–74%) matching quick-sim balance
      const baseDrainPerMatchSec = 0.0024 + speedNorm * 0.0026;
      const sideSynergy = p.side === 'home' ? this.homeSynergy : this.awaySynergy;
      const shadowStrikerSave =
        p.role === 'Shadow Striker' && sideSynergy ? sideSynergy.shadowStrikerStaminaSaveMult : 1.0;
      const deepAmMisfitDrain =
        sideSynergy?.deepAmMisfitPlayerIds.includes(p.id) ? 1.16 : 1.0;
      const drainRate =
        baseDrainPerMatchSec *
        staminaResist *
        workRateMult *
        teamPressMult *
        roleMult *
        gkMult *
        staffDrainMult *
        pressEffortMult *
        injuryDrainMult *
        weatherStaminaMult *
        shadowStrikerSave *
        deepAmMisfitDrain;
      const staminaFloor = p.injurySeverity === 'SEVERE' ? 35 : 52;
      p.stamina = clamp(p.stamina - drainRate * matchDt, staminaFloor, 100);
    }

    if (owner) {
      this.updateBallCarrierLogic(owner, dt);
    } else {
      this.updateFreeBallLogic(dt);
    }
  }

  private findNearestOutfield(side: 'home' | 'away', bx: number, by: number): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bestD = Infinity;
    for (const p of this.simPlayers) {
      if (p.side !== side || p.redCard || p.position === 'GK') continue;
      const d = dist(p.x, p.y, bx, by);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private isInsideOwnPenaltyBox(side: 'home' | 'away', x: number, y: number, margin = 0): boolean {
    const withinX = side === 'home' ? x <= 16.5 + margin : x >= PITCH_W - (16.5 + margin);
    const withinY = Math.abs(y - PITCH_H / 2) <= 20.15 + margin;
    return withinX && withinY;
  }

  public isGkHoldingInHands(player?: SimPlayer | null): boolean {
    if (!player || player.position !== 'GK') return false;
    if (this.ball.ownerId !== player.id || !this.ball.gkInHands) return false;
    return this.isInsideOwnPenaltyBox(player.side, player.x, player.y, 0.5);
  }

  private notifyGkHandsCatch(gkSide: 'home' | 'away'): void {
    const oppSide: 'home' | 'away' = gkSide === 'home' ? 'away' : 'home';
    this.primaryPresserId[oppSide] = null;
    this.coverDefenderId[oppSide] = null;
    const safeX = gkSide === 'home' ? 20.5 : PITCH_W - 20.5;
    for (const opp of this.simPlayers) {
      if (opp.side !== oppSide || opp.redCard) continue;
      if (gkSide === 'home' ? opp.targetX < safeX : opp.targetX > safeX) {
        opp.targetX = safeX;
      }
    }
  }

  private computePlayerTacticalPlan(
    p: SimPlayer,
    tactics: TacticsConfig,
    phase: TeamTacticalPhase,
    inPossession: boolean,
    isOwner: boolean,
    carrier: SimPlayer | null,
    isPrimaryPresser: boolean,
    isCoverDefender: boolean,
    isTriangleSupport: boolean,
    ownDefLineX: number,
    oppDefLineX: number,
    oppSecondLastDefX?: number,
  ): { x: number; y: number; intent: PlayerIntent } {
    const dir = p.side === 'home' ? 1 : -1;
    const attackGoalX = p.side === 'home' ? PITCH_W : 0;
    const ownGoalX = p.side === 'home' ? 0 : PITCH_W;
    const oppSide = p.side === 'home' ? 'away' : 'home';

    // 1. Goalkeeper Role-Aware Logic
    if (p.position === 'GK') {
      const isSweeper = p.role === 'Sweeper Keeper';
      const distFromOwnGoal = Math.abs(this.ball.x - ownGoalX);

      // GK holding ball securely in hands: step calmly to top of 6-12m distribution zone inside own box
      if (isOwner && this.isGkHoldingInHands(p)) {
        return {
          x: ownGoalX + dir * 10.8,
          y: clamp(p.y * 0.55 + (PITCH_H / 2) * 0.45, PITCH_H / 2 - 7.5, PITCH_H / 2 + 7.5),
          intent: 'HOLD_SHAPE',
        };
      }

      // Sweeper Keeper rushes loose through-balls inside or just outside the box
      if (
        !this.ball.ownerId &&
        !this.ball.shotInFlight &&
        dist(p.x, p.y, this.ball.x, this.ball.y) < (isSweeper ? 18 : 12) &&
        distFromOwnGoal < (isSweeper ? 23 : 15)
      ) {
        return { x: this.ball.x, y: this.ball.y, intent: 'PRESS_BALL' };
      }

      // Build-up passing outlet for Sweeper Keeper
      if (inPossession && phase === 'BUILD_UP' && isSweeper) {
        return {
          x: ownGoalX + dir * 11.5,
          y: clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * 0.25, 24, 44),
          intent: 'SUPPORT_TRIANGLE',
        };
      }

      // 1v1 Angle Narrowing: when an opposing attacker breaks cleanly inside 21m with no defender goal-side,
      // step smoothly along the goal-to-ball bisector to cut down the shooting angle!
      if (!inPossession && carrier && carrier.side === oppSide && distFromOwnGoal < 21.5 && Math.abs(carrier.y - PITCH_H / 2) < 16) {
        const hasGoalSideDefender = this.simPlayers.some(
          (tm) =>
            tm.side === p.side &&
            !tm.redCard &&
            tm.position !== 'GK' &&
            Math.abs(tm.x - ownGoalX) < Math.abs(carrier.x - ownGoalX) + 1.2 &&
            Math.abs(tm.y - carrier.y) < 5.5,
        );
        if (!hasGoalSideDefender) {
          const rushDist = clamp(distFromOwnGoal * (isSweeper ? 0.38 : 0.30), 3.4, isSweeper ? 8.2 : 6.4);
          const bisectorY = clamp(PITCH_H / 2 + (carrier.y - PITCH_H / 2) * 0.42, PITCH_H / 2 - 4.2, PITCH_H / 2 + 4.2);
          return {
            x: ownGoalX + dir * rushDist,
            y: bisectorY,
            intent: 'PRESS_BALL',
          };
        }
      }

      // Cross Claim Intelligence: step decisively into 6-yard box when a high cross is lofted into GK territory
      if (
        !this.ball.ownerId &&
        !this.ball.shotInFlight &&
        this.ball.passType === 'CROSS' &&
        distFromOwnGoal < 10.5 &&
        Math.abs(this.ball.y - PITCH_H / 2) < 11.5
      ) {
        return {
          x: clamp(this.ball.x + this.ball.vx * 0.16, ownGoalX + dir * 1.5, ownGoalX + dir * 8.5),
          y: clamp(this.ball.y + this.ball.vy * 0.16, PITCH_H / 2 - 8, PITCH_H / 2 + 8),
          intent: 'PRESS_BALL',
        };
      }

      const gkDepth = isSweeper
        ? clamp(3.6 + distFromOwnGoal * 0.15, 3.0, 17)
        : clamp(2.4 + distFromOwnGoal * 0.055, 2.2, 8.8);
      // True Goal-Angle Bisector Positioning: tracks lateral angle tightly when ball enters final third
      // so near post is sealed without abandoning the far post!
      const lateralFactor = distFromOwnGoal < 24 ? 0.34 : 0.26;
      const maxLatOffset = distFromOwnGoal < 20 ? 3.55 : 4.35;
      return {
        x: ownGoalX + dir * gkDepth,
        y: clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * lateralFactor, PITCH_H / 2 - maxLatOffset, PITCH_H / 2 + maxLatOffset),
        intent: 'HOLD_SHAPE',
      };
    }

    // 2. Ball Carrier Evasive Dribbling Logic (Drive decisively toward shooting corridor in final third!)
    if (isOwner) {
      const goalDx = attackGoalX - p.x;
      const goalDy = PITCH_H / 2 - p.y;
      const gDist = Math.hypot(goalDx, goalDy) || 1;
      let tx = p.x + (goalDx / gDist) * 7.8;
      let ty = p.y + (goalDy / gDist) * 4.8;

      const inFinalThirdStrikeZone = gDist < 28 && Math.abs(p.y - PITCH_H / 2) < 20;
      const oppGoalLineDist = (oppPlayer: SimPlayer) => Math.abs(oppPlayer.x - attackGoalX);
      const myGoalLineDist = Math.abs(p.x - attackGoalX);
      const defendersAheadInLane =
        inFinalThirdStrikeZone && (p.position === 'ST' || p.position === 'AM' || p.position === 'LW' || p.position === 'RW')
          ? this.simPlayers.filter(
              (o) =>
                o.side === oppSide &&
                !o.redCard &&
                o.position !== 'GK' &&
                oppGoalLineDist(o) <= myGoalLineDist + 0.8 &&
                pointToSegmentDist(o.x, o.y, p.x, p.y, attackGoalX, PITCH_H / 2) < 6.5,
            ).length
          : 99;
      const isCleanBreakaway = defendersAheadInLane === 0 && gDist < 32 && Math.abs(p.y - PITCH_H / 2) < 18;
      if (isCleanBreakaway) {
        // Clean 1v1 vs GK: sprint directly toward the goal mouth instead of veering wide
        tx = p.x + (goalDx / gDist) * 9.5;
        ty = p.y + (goalDy / gDist) * 9.5;
      } else if (inFinalThirdStrikeZone && (p.position === 'ST' || p.position === 'AM' || p.position === 'LW' || p.position === 'RW')) {
        // Attackers near/inside the box ALWAYS drive directly toward the open shooting lane on goal
        tx = p.x + (goalDx / gDist) * 8.5;
        ty = p.y + (PITCH_H / 2 - p.y) * 0.42;
      } else if ((p.role === 'Winger' || p.instructions.stayWider) && Math.abs(p.x - attackGoalX) > 14) {
        // Carry down the outside touchline
        ty = p.y < PITCH_H / 2 ? clamp(p.y - 2.6, 4.5, 16) : clamp(p.y + 2.6, PITCH_H - 16, PITCH_H - 4.5);
      } else if (
        (p.role === 'Inside Forward' || p.role === 'Inverted Winger' || p.role === 'Raumdeuter' || p.instructions.cutInside) &&
        Math.abs(p.x - attackGoalX) < 38
      ) {
        // Cut diagonally inside toward shooting lane
        ty += (PITCH_H / 2 - p.y) * 0.55;
      } else if (p.role === 'Libero' && Math.abs(p.x - ownGoalX) < 52) {
        // Libero steps bravely forward through central channel
        tx += dir * 4;
      }

      // Evade nearest approaching defender smoothly — skip evading when defender is already beaten behind us in a breakaway!
      const opp = this.findNearestOutfield(oppSide, p.x, p.y);
      const oppIsGoalSide = opp ? oppGoalLineDist(opp) <= myGoalLineDist + 1.0 : false;
      if (!isCleanBreakaway && opp && dist(p.x, p.y, opp.x, opp.y) < 7.5 && oppIsGoalSide) {
        if (inFinalThirdStrikeZone) {
          const towardCenterSign = p.y < PITCH_H / 2 ? 1 : -1;
          ty += towardCenterSign * 2.2;
        } else {
          const nearTopTouchline = p.y < 10.5;
          const nearBottomTouchline = p.y > PITCH_H - 10.5;
          const evadeY = nearTopTouchline
            ? 3.4
            : nearBottomTouchline
            ? -3.4
            : p.y >= opp.y
            ? 3.1
            : -3.1;
          ty += evadeY;
        }
      }

      // If carrier reaches byline wide, curve inward to open cutback angle instead of running out
      if (Math.abs(p.x - attackGoalX) < 10 && Math.abs(p.y - PITCH_H / 2) > 13) {
        tx = attackGoalX - dir * 7.5;
        ty += (PITCH_H / 2 - p.y) * 0.45;
      }

      return { x: clamp(tx, 4.5, PITCH_W - 4.5), y: clamp(ty, 4.5, PITCH_H - 4.5), intent: 'CARRY' };
    }

    // 3. Loose Ball Interception / Pass Reception (STRICTLY ONE chaser per team + "Keeper's Ball!" Claim Priority)
    const isDesignatedLooseChaser = this.looseBallChaserId[p.side] === p.id;
    if (!this.ball.ownerId && !this.ball.shotInFlight && isDesignatedLooseChaser) {
      if (this.gkClaimingSide === p.side) {
        // Defender hears "Keeper's Ball!" -> shield the nearest opposing striker instead of colliding with own GK
        const threat = this.findNearestOutfield(oppSide, this.ball.x, this.ball.y);
        if (threat) {
          return {
            x: clamp((this.ball.x + threat.x) * 0.5 + dir * 2.5, 4, PITCH_W - 4),
            y: clamp((this.ball.y + threat.y) * 0.5, 5, PITCH_H - 5),
            intent: 'TRACK_RUNNER',
          };
        }
        return {
          x: clamp(ownGoalX + dir * 13.5, 5, PITCH_W - 5),
          y: clamp(p.y < PITCH_H / 2 ? PITCH_H / 2 - 9 : PITCH_H / 2 + 9, 6, PITCH_H - 6),
          intent: 'HOLD_SHAPE',
        };
      }
      return {
        x: clamp(this.ball.x + this.ball.vx * 0.22, 2.5, PITCH_W - 2.5),
        y: clamp(this.ball.y + this.ball.vy * 0.22, 2.5, PITCH_H - 2.5),
        intent: this.ball.passTargetId === p.id ? 'SUPPORT_TRIANGLE' : 'PRESS_BALL',
      };
    }

    const ti = tactics.teamInstructions;
    const philProf = this.getPhilosophyTacticalProfile(tactics.activePhilosophyId);
    const rb = ROLE_BEHAVIOR[p.role];
    const ballProg = p.side === 'home' ? this.ball.x / PITCH_W : (PITCH_W - this.ball.x) / PITCH_W;
    const rawSideX = p.side === 'home' ? p.baseX : 100 - p.baseX; // 0 = left touchline, 100 = right touchline
    const isLeftFlank = rawSideX < 38;
    const isRightFlank = rawSideX > 62;
    const isBallOnMyFlank =
      (isLeftFlank && this.ball.y < PITCH_H * 0.5) || (isRightFlank && this.ball.y > PITCH_H * 0.5);

    // =========================================================================
    // 4. OUT-OF-POSSESSION: COHESIVE LINKED BACKLINE, ZONAL LEASH & COVER STAGGER
    // =========================================================================
    if (!inPossession) {
      // FIFA Law 12 / 16: When opposing GK holds ball in hands (or prepares Goal Kick),
      // strikers & attackers MUST vacate the penalty box and screen passing lanes to opposing defenders!
      const oppGkHands = Boolean(carrier && carrier.side === oppSide && this.isGkHoldingInHands(carrier));
      const oppGoalKick = this.activeRestart?.kind === 'GOAL_KICK' && this.activeRestart.side === oppSide;
      if (oppGkHands || oppGoalKick) {
        const oppBoxSafeX = oppSide === 'home' ? 20.5 : PITCH_W - 20.5;
        const clampOutsideOppBoxX = (targetX: number): number =>
          oppSide === 'home' ? Math.max(oppBoxSafeX, targetX) : Math.min(oppBoxSafeX, targetX);

        if (p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'AM') {
          // Peel back outside the 18-yard arc and mark/screen opponent CB / FB / DM short passing outlets!
          const oppOutlets = this.simPlayers
            .filter(
              (o) =>
                o.side === oppSide &&
                !o.redCard &&
                (o.position === 'CB' || o.position === 'LB' || o.position === 'RB' || o.position === 'DM'),
            )
            .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y));
          const screenTarget = oppOutlets[0];
          if (screenTarget) {
            const screenX = clampOutsideOppBoxX(screenTarget.x - dir * 3.5);
            const screenY = clamp(
              screenTarget.y + (PITCH_H / 2 - screenTarget.y) * 0.14,
              7,
              PITCH_H - 7,
            );
            return { x: clamp(screenX, 6, PITCH_W - 6), y: screenY, intent: 'COVER_SHADOW' };
          }
          const retreatX = oppSide === 'home' ? 24.5 : PITCH_W - 24.5;
          const retreatY = clamp(
            p.position === 'LW' ? PITCH_H * 0.28 : p.position === 'RW' ? PITCH_H * 0.72 : PITCH_H * 0.5,
            10,
            PITCH_H - 10,
          );
          return { x: retreatX, y: retreatY, intent: 'COVER_SHADOW' };
        }

        // All other opposing players hold compact defensive block strictly outside the opponent's penalty box
        const compactBaseX = oppSide === 'home'
          ? clamp(34 + (100 - p.baseY) * 0.45, 23, PITCH_W - 12)
          : clamp(PITCH_W - 34 - (100 - p.baseY) * 0.45, 12, PITCH_W - 23);
        const compactY = clamp((rawSideX / 100) * PITCH_H, 8, PITCH_H - 8);
        return {
          x: clampOutsideOppBoxX(compactBaseX),
          y: compactY,
          intent: 'HOLD_SHAPE',
        };
      }

      const ballDistOwnGoal = Math.abs(this.ball.x - ownGoalX);
      const isBackline = p.position === 'CB' || p.position === 'LB' || p.position === 'RB';
      const defRoleSpatial = getSpecialistRoleSpatialProfile(p.role, p.duty, p.instructions, ti);
      const pressRadiusBase =
        (phase === 'HIGH_PRESS'
          ? 26
          : ti.pressing === 'Urgent'
          ? 24
          : ti.pressing === 'High'
          ? 20
          : ti.pressing === 'Standard'
          ? 15.5
          : 11.5) + philProf.pressRadiusMod;
      // Specialist role press radius: Destroyer/Stopper close down aggressively; Anchor/Cover protect depth
      // Stage 5: Stamina & Work Rate smoothly modulate pressing radius so tired defenders protect shape
      const defStaminaFactor = clamp(0.82 + (p.stamina / 100) * 0.18, 0.82, 1.0);
      const defWorkRateFactor = clamp(0.88 + (p.workRate - 10) * 0.015, 0.80, 1.08);
      const rawPressRadius = clamp(
        (pressRadiusBase +
          (p.instructions.pressMore ? 5 : 0) +
          rb.pressBonus * 7 +
          defRoleSpatial.pressRadiusMod) *
          defStaminaFactor *
          defWorkRateFactor,
        7.5,
        33,
      );
      const isStopperCb = defRoleSpatial.archetype === 'DEFENSIVE_STRUCTURE' && defRoleSpatial.shoulderDuelAggression >= 0.14;
      const isCoverDepthRole = defRoleSpatial.archetype === 'DEFENSIVE_STRUCTURE' && defRoleSpatial.depthCoverPriority >= 0.85;
      const pressRadius =
        p.position === 'CB'
          ? ballDistOwnGoal < (isStopperCb ? 35 : 30) && Math.abs(this.ball.y - PITCH_H / 2) < 21
            ? Math.min(isStopperCb ? 16.5 : isCoverDepthRole ? 10.5 : 13.5, rawPressRadius)
            : isStopperCb
            ? 10.5
            : 7.5
          : p.position === 'LB' || p.position === 'RB'
          ? isBallOnMyFlank
            ? Math.min(17.5, rawPressRadius)
            : 9.0
          : isCoverDepthRole
          ? Math.min(13.0, rawPressRadius)
          : rawPressRadius;

      // Prevent Short GK Distribution: strikers & wingers push aggressively onto opponent CBs/GK (when ball is at feet!)
      const oppPhase = p.side === 'home' ? this.awayTacticalPhase : this.homeTacticalPhase;
      if (ti.preventShortGk && oppPhase === 'BUILD_UP' && (p.position === 'ST' || p.position === 'LW' || p.position === 'RW')) {
        const oppBuildTarget = this.findNearestOutfield(oppSide, attackGoalX - dir * 16, p.y);
        if (oppBuildTarget && dist(p.x, p.y, oppBuildTarget.x, oppBuildTarget.y) < 24) {
          return {
            x: clamp(oppBuildTarget.x - dir * 2.5, 6, PITCH_W - 6),
            y: clamp(oppBuildTarget.y, 6, PITCH_H - 6),
            intent: 'PRESS_BALL',
          };
        }
      }

      // Primary Presser closes ball carrier with Cover Shadow angle driven by defensiveTrap!
      if (isPrimaryPresser && dist(p.x, p.y, this.ball.x, this.ball.y) < pressRadius) {
        // Trigger visible pressing wave during Gegenpress / High Press
        if (
          (phase === 'HIGH_PRESS' || ti.pressing === 'Urgent') &&
          dist(p.x, p.y, this.ball.x, this.ball.y) < 8.5 &&
          Math.random() < 0.035
        ) {
          this.pitchEffects.push({
            kind: 'PRESS_WAVE',
            x: p.x,
            y: p.y,
            timer: 0.45,
            maxTimer: 0.45,
            dirX: Math.cos(p.facing),
            dirY: Math.sin(p.facing),
            color: p.side === 'home' ? '#10B981' : '#38BDF8',
          });
        }
        // Curved inside-out pressing run + Opposition Instruction `showOntoFoot` & `EaseOff` jockey spacing!
        const carrierOi = carrier && p.side === this.userSide ? this.oppositionInstructions[carrier.id] : undefined;
        let trapSign =
          ti.defensiveTrap === 'ForceOutside'
            ? 0.22
            : ti.defensiveTrap === 'ForceInside'
            ? -0.2
            : 0.12;
        if (carrierOi?.showOntoFoot && carrierOi.showOntoFoot !== 'None') {
          // Shift approach shoulder to force carrier onto target foot / corridor
          const forceToTop =
            carrierOi.showOntoFoot === 'Left'
              ? p.side === 'home'
              : carrierOi.showOntoFoot === 'Right'
              ? p.side === 'away'
              : (carrier?.y ?? PITCH_H / 2) >= PITCH_H / 2;
          trapSign = forceToTop ? 0.32 : -0.32;
        }
        const distToBallNow = dist(p.x, p.y, this.ball.x, this.ball.y);
        const curveStrength = distToBallNow > 4.2 ? 1.65 : 0.7;
        const shadowOffsetY = clamp((PITCH_H / 2 - this.ball.y) * trapSign * curveStrength, -5.2, 5.2);
        const jockeyHoldDist = carrierOi?.tackling === 'EaseOff' ? 2.45 : distToBallNow > 5 ? 1.8 : 1.25;
        return {
          x: clamp(this.ball.x - dir * jockeyHoldDist, 3, PITCH_W - 3),
          y: clamp(this.ball.y + shadowOffsetY, 3, PITCH_H - 3),
          intent: 'PRESS_BALL',
        };
      }

      // Secondary Cover Defender sits behind primary presser cutting central passing lanes (tighter with high familiarity!)
      if (
        isCoverDefender &&
        p.position !== 'CB' &&
        dist(p.x, p.y, this.ball.x, this.ball.y) < pressRadius + 6
      ) {
        const defSummary = p.side === 'home' ? this.homeLinkSummary : this.awayLinkSummary;
        const linkCoverBoost = clamp(defSummary.defensiveCoverBonusPct / 18, 0, 0.35);
        const defReadIq = p.positioning * 0.5 + p.anticipation * 0.3 + p.decisions * 0.2;
        const posCoverAdjust = clamp((defReadIq - 11) * 0.16, -1.25, 1.25);
        const famCompact = clamp((tactics.familiarity - 55) / 45 + linkCoverBoost, 0, 1.25);
        const coverDepth = 7.2 - famCompact * 1.4 - posCoverAdjust * 0.55;
        const coverX = this.ball.x - dir * coverDepth;
        const coverY = this.ball.y + (PITCH_H / 2 - this.ball.y) * (0.24 + famCompact * 0.1);
        return {
          x: clamp(coverX, 5, PITCH_W - 5),
          y: clamp(coverY, 6, PITCH_H - 6),
          intent: 'COVER_SHADOW',
        };
      }

      // Modern FM PC Coordinated Unique Marking Engine (1-to-1 + Zonal + Partner Cover-Stagger)
      // Fixes "bek bingung menjaga siapa": every defender tracks their uniquely assigned attacker
      // from goal-side inside-shoulder angle, whether the attacker is stationary, drifting, or sprinting!
      if (p.position === 'CB' || p.position === 'LB' || p.position === 'RB' || p.position === 'DM') {
        const assignment = this.defensiveMarks[p.side]?.[p.id];
        const markTarget = assignment
          ? this.simPlayers.find((o) => o.id === assignment.targetId && !o.redCard)
          : undefined;

        if (markTarget && assignment) {
          const targetDistOurGoal = Math.abs(markTarget.x - ownGoalX);
          const springTrap =
            ti.offsideTrap &&
            p.position === 'CB' &&
            targetDistOurGoal > 21 &&
            ballDistOwnGoal > 25 &&
            (markTarget.intent === 'RUN_IN_BEHIND' || markTarget.intent === 'BOX_CRASH');

          if (springTrap) {
            if (this.offsideTrapFlashCooldown[p.side] <= 0) {
              this.offsideTrapFlashCooldown[p.side] = 3.2;
              this.pitchEffects.push({
                kind: 'OFFSIDE_TRAP',
                x: ownDefLineX + dir * 2.2,
                y: PITCH_H / 2,
                timer: 0.75,
                maxTimer: 0.75,
                color: p.side === 'home' ? '#38BDF8' : '#F59E0B',
              });
            }
          } else if (assignment.role === 'COVER' && p.position === 'CB') {
            // Cover CB drops 3.6m deeper than the defensive line and leans toward goal-center to sweep through-balls
            const coverX = clamp(
              p.side === 'home'
                ? Math.min(ownDefLineX - 3.4, markTarget.x - 3.8)
                : Math.max(ownDefLineX + 3.4, markTarget.x + 3.8),
              6.5,
              PITCH_W - 6.5,
            );
            const coverY = clamp(
              PITCH_H / 2 + (markTarget.y - PITCH_H / 2) * 0.42 + (this.ball.y - PITCH_H / 2) * 0.18,
              15,
              PITCH_H - 15,
            );
            return { x: coverX, y: coverY, intent: 'COVER_SHADOW' };
          } else if (
            targetDistOurGoal < (p.position === 'CB' ? 40 : 48) ||
            markTarget.intent === 'RUN_IN_BEHIND' ||
            markTarget.intent === 'BOX_CRASH'
          ) {
            // Goal-side inside-shoulder positioning: stay tight between attacker and our goal!
            // Scaled live positioning rating (e.g., 78% Unfamiliar) directly loosens marking tightness.
            const baseTightMargin =
              targetDistOurGoal < 20 || p.instructions.markTighter || this.oppositionInstructions[markTarget.id]?.tightMarking
                ? 1.15
                : 1.95;
            const defTrackIq = p.positioning * 0.52 + p.anticipation * 0.30 + p.decisions * 0.18;
            const posGapPenalty = clamp((12 - defTrackIq) * 0.14, -0.4, 1.35);
            const tightMargin = clamp(baseTightMargin + posGapPenalty, 0.85, 3.2);
            const leadTime = clamp(0.11 + (p.anticipation / 20) * 0.15, 0.11, 0.26);
            const leadX = markTarget.vx * leadTime;
            const leadY = markTarget.vy * leadTime;
            const rawMarkX = markTarget.x + leadX - dir * tightMargin;
            // False Nine Pull: when a CB tracks a False Nine dropping between lines, CB gets pulled 3.5-5.5m out of line!
            const pulledByFalseNine =
              p.position === 'CB' &&
              markTarget.role === 'False Nine' &&
              markTarget.intent === 'DROP_DEEP' &&
              !isCoverDepthRole;
            const cbLeashExtra = pulledByFalseNine ? 9.5 : isStopperCb ? 6.5 : 4.5;
            // Respect own defensive line leash when ball is far upfield
            const markX =
              ballDistOwnGoal > 42 && p.position === 'CB'
                ? p.side === 'home'
                  ? Math.min(rawMarkX, ownDefLineX + cbLeashExtra)
                  : Math.max(rawMarkX, ownDefLineX - cbLeashExtra)
                : rawMarkX;
            const goalCenterPull = (PITCH_H / 2 - markTarget.y) * (p.position === 'CB' ? 0.14 : 0.1);
            const markY =
              p.position === 'CB'
                ? clamp(markTarget.y + leadY + goalCenterPull, 12.5, PITCH_H - 12.5)
                : clamp(markTarget.y + leadY + goalCenterPull, 4.5, PITCH_H - 4.5);
            return {
              x: clamp(markX, 5, PITCH_W - 5),
              y: markY,
              intent: 'TRACK_RUNNER',
            };
          }
        }
      }

      // Defensive Transition Recovery Sprint: displaced fullbacks & midfielders caught ahead of the ball
      // sprint immediately back goal-side during the 5.2s turnover window!
      const caughtAheadOfBall =
        this.transitionTimer < 5.2 &&
        !isPrimaryPresser &&
        (p.position === 'LB' || p.position === 'RB' || p.position === 'DM' || p.position === 'CM') &&
        (p.x - this.ball.x) * dir > 5.5;
      if (caughtAheadOfBall) {
        const recX = clamp(this.ball.x - dir * (p.position === 'LB' || p.position === 'RB' ? 12 : 8.5), 7, PITCH_W - 7);
        const recY =
          p.position === 'LB' || p.position === 'RB'
            ? isLeftFlank
              ? PITCH_H * 0.24
              : PITCH_H * 0.76
            : clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * 0.35, 16, PITCH_H - 16);
        return { x: recX, y: recY, intent: 'TRACK_RUNNER' };
      }

      // Cutback & Zone 14 Protection: when opponent attacks wide near our penalty box, DM (or deepest CM)
      // strictly drops onto the penalty spot / edge-of-box cutback pocket, while CBs split near-post vs striker mark!
      const oppWideNearBox = ballDistOwnGoal < 25 && Math.abs(this.ball.y - PITCH_H / 2) > 14.5;
      if (oppWideNearBox && !isPrimaryPresser) {
        if (p.position === 'DM') {
          return {
            x: clamp(ownGoalX + dir * 13.8, 6, PITCH_W - 6),
            y: clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * 0.12, PITCH_H / 2 - 5, PITCH_H / 2 + 5),
            intent: 'COVER_SHADOW',
          };
        }
        if (p.position === 'CB') {
          const ownCbs = this.simPlayers
            .filter((tm) => tm.side === p.side && !tm.redCard && tm.position === 'CB')
            .sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
          const isNearBallCb = ownCbs[0]?.id === p.id;
          if (isNearBallCb) {
            // Near-side CB guards near post / 6-yard cut-off line
            return {
              x: clamp(ownGoalX + dir * 7.8, 5, PITCH_W - 5),
              y: clamp(PITCH_H / 2 + (this.ball.y < PITCH_H / 2 ? -4.2 : 4.2), 16, PITCH_H - 16),
              intent: 'TRACK_RUNNER',
            };
          } else {
            // Far-side CB tightly marks the most central opposing striker inside the box
            const centralThreat = this.simPlayers
              .filter((o) => o.side === oppSide && !o.redCard && (o.position === 'ST' || o.position === 'AM' || o.position === 'LW' || o.position === 'RW'))
              .sort((a, b) => Math.abs(a.x - ownGoalX) - Math.abs(b.x - ownGoalX))[0];
            if (centralThreat && Math.abs(centralThreat.x - ownGoalX) < 24) {
              return {
                x: clamp(centralThreat.x - dir * 1.2, 5.5, PITCH_W - 5.5),
                y: clamp(centralThreat.y + (PITCH_H / 2 - centralThreat.y) * 0.15, 16, PITCH_H - 16),
                intent: 'TRACK_RUNNER',
              };
            }
          }
        }
      }

      // Synchronized Linked Defensive Chain (Back-4 / Back-5) with Dynamic Cover-Stagger & Role Structure
      const defCompactMult =
        ti.defensiveCompactness === 'Compact' ? 0.84 : ti.defensiveCompactness === 'Wide' ? 1.12 : 1.0;
      let targetX: number;
      let targetY: number;
      if (isBackline) {
        const primaryP = this.primaryPresserId[p.side]
          ? this.simPlayers.find((pl) => pl.id === this.primaryPresserId[p.side])
          : null;
        // If partner defender stepped forward to engage, drop 3.5m to provide cover-stagger!
        const partnerEngaged =
          primaryP &&
          primaryP.id !== p.id &&
          (primaryP.position === 'CB' || primaryP.position === 'LB' || primaryP.position === 'RB') &&
          dist(primaryP.x, primaryP.y, this.ball.x, this.ball.y) < 10;

        const fbStep =
          (p.position === 'LB' || p.position === 'RB') && isBallOnMyFlank && ballDistOwnGoal < 58
            ? dir * 3.0
            : 0;
        const stopperStep = isStopperCb && ballDistOwnGoal < 44 ? dir * 2.2 : 0;
        const coverDrop =
          p.position === 'CB' && (partnerEngaged || isCoverDepthRole)
            ? -dir * (isCoverDepthRole ? 3.8 : 3.4)
            : 0;
        const trapStep =
          ti.offsideTrap && ballDistOwnGoal > 26 && ballDistOwnGoal < 66 ? dir * 1.8 : 0;

        // Backline dynamically compresses toward goal as ball approaches own box, never lagging behind ball
        const ballGuardX =
          p.side === 'home'
            ? Math.min(ownDefLineX + fbStep + stopperStep + coverDrop + trapStep, Math.max(8, this.ball.x - 4.5))
            : Math.max(ownDefLineX + fbStep + stopperStep + coverDrop + trapStep, Math.min(PITCH_W - 8, this.ball.x + 4.5));
        targetX = ballGuardX;

        // Compact horizontal backline chain shifting cleanly toward ball side
        const chainScale = (phase === 'LOW_BLOCK' ? 0.56 : 0.66) * defCompactMult;
        let widthOffset = (rawSideX - 50) * chainScale;
        if (p.role === 'Inverted Full-Back' || p.role === 'Inverted Wing-Back') {
          // Dynamically shifts between central overload protection & flank coverage based on compactness/ball lane
          const oppInCenter = Math.abs(this.ball.y - PITCH_H / 2) < 16;
          widthOffset *= oppInCenter || ti.defensiveCompactness === 'Compact' ? 0.62 : 0.86;
        } else if (!isBallOnMyFlank && (p.position === 'LB' || p.position === 'RB')) {
          // Weak-side fullback tucks inside to seal the back post & central channel
          widthOffset *= 0.68;
        }
        const ballShiftWeight = p.position === 'CB' ? 0.34 : 0.44;
        const rawTargetY = PITCH_H / 2 + (widthOffset / 100) * PITCH_H + (this.ball.y - PITCH_H / 2) * ballShiftWeight;
        // Strict corridor leash: CBs NEVER wander outside penalty-box width unless ball is in box
        targetY =
          p.position === 'CB'
            ? clamp(rawTargetY, 13.5, PITCH_H - 13.5)
            : clamp(rawTargetY, 5.5, PITCH_H - 5.5);
      } else {
        const engageMod = ti.lineOfEngagement === 'High' ? 9 : ti.lineOfEngagement === 'Low' ? -7 : 0;
        const blockCompaction = clamp(
          (phase === 'LOW_BLOCK' ? 0.54 : phase === 'MID_BLOCK' ? 0.66 : 0.80) + philProf.blockCompactMod,
          0.44,
          0.88,
        );
        const depthFromDefLine = Math.max(
          isCoverDepthRole ? 6.5 : 8,
          (p.baseY - 22) * blockCompaction + engageMod - (isCoverDepthRole ? 4.5 : 0),
        );
        const pfPressBonus = p.role === 'Pressing Forward' && phase === 'HIGH_PRESS' ? 10 : 0;
        const lazyRoleMod = p.role === 'Trequartista' || p.role === 'Enganche' || p.role === 'Poacher' ? 8 : 0;
        targetX = ownDefLineX + dir * (depthFromDefLine + pfPressBonus + lazyRoleMod);

        let widthOffset = (rawSideX - 50) * clamp(0.70 * (0.5 + philProf.widthScale * 0.5) * defCompactMult, 0.48, 0.86);
        // Carrilero & Mezzala dynamically shuttle to cover flank overloads or tuck into central zones
        if (p.role === 'Carrilero') {
          const wideShift = defRoleSpatial.flankVsCentralBias * 14;
          widthOffset += (rawSideX < 50 ? -1 : 1) * wideShift;
        } else if (p.role === 'Mezzala') {
          const halfSpaceShift = defRoleSpatial.flankVsCentralBias * 9;
          widthOffset += (rawSideX < 50 ? -1 : 1) * halfSpaceShift;
        } else if (p.role === 'Anchor Man' || p.role === 'Half-Back') {
          // Anchor Man strictly protects central Zone 14 depth in front of CBs
          widthOffset *= 0.45;
        } else if (!isBallOnMyFlank && (isLeftFlank || isRightFlank)) {
          widthOffset *= 0.72;
        }
        const ballYShift = (this.ball.y - PITCH_H / 2) * (p.role === 'Anchor Man' ? 0.28 : 0.46);
        targetY = PITCH_H / 2 + (widthOffset / 100) * PITCH_H + ballYShift;
      }

      return {
        x: clamp(targetX, 5.5, PITCH_W - 5.5),
        y: clamp(targetY, 5, PITCH_H - 5),
        intent: isCoverDepthRole ? 'COVER_SHADOW' : 'HOLD_SHAPE',
      };
    }

    // Helper: Smart FIFA Onside Shoulder X (attackers bend runs just onside unless pass is already flying,
    // with occasional realistic mistimed runs based on offTheBall vs opponent's Offside Trap!)
    const realOppSecondDefX = oppSecondLastDefX ?? this.computeSecondLastDefenderX(oppSide);
    const oppTactics = oppSide === 'home' ? this.homeTactics : this.awayTactics;
    const passInFlightToMe = !this.ball.ownerId && this.ball.passTargetId === p.id;
    // Stage 4: Attribute-driven run timing (Off the Ball, Anticipation, Decisions, Pace/Accel, Stamina)
    const runTimingQuality = clamp(
      (p.offTheBall * 0.42 + p.anticipation * 0.28 + p.decisions * 0.20 + (p.pace + p.accel) * 0.05) / 20,
      0.25,
      1.0,
    );
    const staminaFreshness = clamp(0.62 + (p.stamina / 100) * 0.38, 0.62, 1.0);
    const mistimeThreshold =
      (oppTactics.teamInstructions.offsideTrap ? 0.72 : 0.84) + (runTimingQuality - 0.55) * 0.22;
    const timingWave = Math.sin(this.matchSeconds * 0.12 + p.slotIndex * 1.9);
    const mistimeMargin =
      timingWave > mistimeThreshold && runTimingQuality < 0.78 ? 1.1 : -0.95;
    const safeShoulderOffset = passInFlightToMe ? 3.8 : mistimeMargin;
    const shoulderX =
      p.side === 'home'
        ? clamp(Math.max(this.ball.x, realOppSecondDefX) + safeShoulderOffset, 52, PITCH_W - 7)
        : clamp(Math.min(this.ball.x, realOppSecondDefX) - safeShoulderOffset, 7, PITCH_W - 52);

    // =========================================================================
    // 5. IN-POSSESSION: PHASE-BASED & ROLE-SPECIFIC DYNAMIC ATTACKING AI
    // =========================================================================

    // Active One-Two (Give-and-Go) sprint forward after passing!
    if (p.oneTwoTimer > 0 && p.position !== 'CB' && p.role !== 'Anchor Man') {
      const rawSprintX = clamp(p.x + dir * 13, 8, PITCH_W - 7);
      const sprintX = p.side === 'home' ? Math.min(rawSprintX, shoulderX) : Math.max(rawSprintX, shoulderX);
      const sprintY = clamp(p.y + (PITCH_H / 2 - p.y) * 0.18, 6, PITCH_H - 6);
      return { x: sprintX, y: sprintY, intent: 'RUN_IN_BEHIND' };
    }

    // COUNTER-ATTACK PHASE: Explosive vertical sprints timing the offside shoulder!
    if (phase === 'COUNTER_ATTACK') {
      if (p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.role === 'Shadow Striker') {
        // Fresh, high-anticipation attackers burst directly onto the shoulder; fatigued/lower-IQ runners stagger slightly deeper
        const staggerBack = (1 - staminaFreshness) * 4.5 + (1 - runTimingQuality) * 2.5;
        const counterX =
          p.side === 'home'
            ? clamp(shoulderX - staggerBack, 36, PITCH_W - 7)
            : clamp(shoulderX + staggerBack, 7, PITCH_W - 36);
        const laneY =
          p.position === 'ST'
            ? PITCH_H / 2 + (p.slotIndex % 2 === 0 ? -6 : 6)
            : isLeftFlank
            ? 15
            : isRightFlank
            ? PITCH_H - 15
            : PITCH_H / 2;
        return { x: counterX, y: laneY, intent: 'RUN_IN_BEHIND' };
      }
    }

    // BUILD-UP PHASE: Split CBs, Half-Back dropping into back-3, Libero stepping into DM, Inverting Fullbacks
    if (phase === 'BUILD_UP') {
      if (p.role === 'Half-Back') {
        // Half-Back drops squarely between the two split CBs forming a Back-3!
        return {
          x: clamp(ownGoalX + dir * 18, 8, PITCH_W - 8),
          y: PITCH_H / 2,
          intent: 'DROP_DEEP',
        };
      }
      if (p.role === 'Libero') {
        // Libero steps bravely ahead into defensive midfield zone!
        return {
          x: clamp(ownGoalX + dir * 31, 12, PITCH_W - 12),
          y: PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * 0.25,
          intent: 'SUPPORT_TRIANGLE',
        };
      }
      if (p.position === 'CB') {
        const splitY =
          p.role === 'Wide Centre-Back'
            ? rawSideX < 50
              ? 13
              : PITCH_H - 13
            : rawSideX < 50
            ? 21
            : rawSideX > 50
            ? PITCH_H - 21
            : PITCH_H / 2;
        const depth =
          p.role === 'No-Nonsense Centre-Back' ? 14 : p.role === 'Ball-Playing Defender' || p.role === 'Wide Centre-Back' ? 23 : 17;
        return {
          x: clamp(ownGoalX + dir * depth, 8, PITCH_W - 8),
          y: splitY,
          intent: 'SUPPORT_TRIANGLE',
        };
      }
      if (p.role === 'Inverted Full-Back') {
        // Modern Inverted Full-Back tucks strictly inside as the 3rd central defender in a 3-2 build-up chain!
        return {
          x: clamp(ownGoalX + dir * 20.5, 9, PITCH_W - 9),
          y: isLeftFlank ? PITCH_H * 0.31 : PITCH_H * 0.69,
          intent: 'REST_DEFENSE',
        };
      }
      if (p.role === 'Inverted Wing-Back') {
        return {
          x: clamp(ownGoalX + dir * 32, 12, PITCH_W - 12),
          y: isLeftFlank ? PITCH_H * 0.37 : PITCH_H * 0.63,
          intent: 'CUT_INSIDE',
        };
      }
      if (p.role === 'Anchor Man' || p.role === 'Deep-Lying Playmaker' || p.role === 'Regista') {
        return {
          x: clamp(ownGoalX + dir * (p.role === 'Regista' ? 30 : 26), 10, PITCH_W - 10),
          y: clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * (p.role === 'Regista' ? 0.5 : 0.35), 20, 48),
          intent: 'DROP_DEEP',
        };
      }
      // Modern FM24/FM26 3-2 Build-Up Shape: Defend-duty Full-Back tucks into Back-3 while opposite pushes high!
      if ((p.position === 'LB' || p.position === 'RB') && p.duty === 'Defend') {
        return {
          x: clamp(ownGoalX + dir * 22, 10, PITCH_W - 10),
          y: isLeftFlank ? PITCH_H * 0.28 : PITCH_H * 0.72,
          intent: 'REST_DEFENSE',
        };
      }
      if (p.role === 'Wing-Back' || p.role === 'Complete Wing-Back' || p.role === 'Full-Back') {
        return {
          x: clamp(ownGoalX + dir * (p.role === 'Full-Back' ? 35 : 44), 12, PITCH_W - 12),
          y: isLeftFlank ? 7 : PITCH_H - 7,
          intent: 'SUPPORT_TRIANGLE',
        };
      }
    }

    // ROLE-SPECIFIC PATTERNS IN PROGRESSION & FINAL THIRD (Modern FM 3-2-5 Positional Play + 3+2 Rest Defence)
    // A. 3+2 Rest Defense (Anchor Man, Half-Back, Inverted Full-Back, Defend Full-Back, Central Defender, No-Nonsense CB)
    if (
      p.role === 'Anchor Man' ||
      p.role === 'Half-Back' ||
      p.role === 'Inverted Full-Back' ||
      ((p.position === 'LB' || p.position === 'RB') && p.duty === 'Defend' && ballProg > 0.52) ||
      (p.position === 'CB' && (p.role === 'Central Defender' || p.role === 'No-Nonsense Centre-Back'))
    ) {
      const restX =
        p.position === 'CB'
          ? clamp(ownDefLineX + dir * (p.role === 'No-Nonsense Centre-Back' ? 0 : 3.5), 14, PITCH_W - 14)
          : p.role === 'Inverted Full-Back'
          ? clamp(ownDefLineX + dir * 3.8, 15, PITCH_W - 15)
          : p.position === 'LB' || p.position === 'RB'
          ? clamp(ownDefLineX + dir * 5.5, 16, PITCH_W - 16)
          : clamp(this.ball.x - dir * (p.role === 'Half-Back' ? 20 : 17), 20, PITCH_W - 20);
      const restY =
        p.role === 'Inverted Full-Back'
          ? isLeftFlank
            ? PITCH_H * 0.30
            : PITCH_H * 0.70
          : p.position === 'LB' || p.position === 'RB'
          ? isLeftFlank
            ? PITCH_H * 0.27
            : PITCH_H * 0.73
          : PITCH_H / 2 + ((rawSideX - 50) / 100) * PITCH_H * 0.68 + (this.ball.y - PITCH_H / 2) * 0.2;
      return { x: restX, y: clamp(restY, 10, PITCH_H - 10), intent: 'REST_DEFENSE' };
    }

    // Modern FM 5-Vertical-Lane Half-Space Occupancy for Attacking CMs / AMs in Progression & Final Third
    if ((p.position === 'CM' || p.position === 'AM') && p.duty !== 'Defend' && (phase === 'PROGRESSION' || phase === 'FINAL_THIRD') && p.role !== 'Carrilero' && p.role !== 'Regista' && p.role !== 'Enganche' && p.role !== 'Trequartista') {
      const targetLaneY =
        p.position === 'AM'
          ? this.ball.y < PITCH_H / 2
            ? PITCH_H * 0.66
            : PITCH_H * 0.34 // Occupy opposite half-space pocket for third-man pass!
          : rawSideX < 50
          ? PITCH_H * 0.31 // Left half-space
          : PITCH_H * 0.69; // Right half-space
      const laneX =
        phase === 'FINAL_THIRD' && p.position === 'AM'
          ? p.side === 'home'
            ? clamp(Math.min(shoulderX, Math.max(oppDefLineX + 1.0, this.ball.x + 9.5)), 48, PITCH_W - 10.5)
            : clamp(Math.max(shoulderX, Math.min(oppDefLineX - 1.0, this.ball.x - 9.5)), 10.5, PITCH_W - 48)
          : phase === 'FINAL_THIRD'
          ? p.side === 'home'
            ? clamp(Math.min(oppDefLineX - 1.5, this.ball.x + 8.5), 45, PITCH_W - 13.5)
            : clamp(Math.max(oppDefLineX + 1.5, this.ball.x - 8.5), 13.5, PITCH_W - 45)
          : p.side === 'home'
          ? clamp(Math.min(oppDefLineX - 4.0, this.ball.x + 11.5), 42, PITCH_W - 15)
          : clamp(Math.max(oppDefLineX + 4.0, this.ball.x - 11.5), 15, PITCH_W - 42);
      return { x: laneX, y: targetLaneY, intent: phase === 'FINAL_THIRD' && p.position === 'AM' ? 'BOX_CRASH' : phase === 'FINAL_THIRD' ? 'SUPPORT_TRIANGLE' : 'OVERLAP' };
    }

    // A2. Libero stepping into midfield & Wide Centre-Back pushing wide into support
    if (p.role === 'Libero') {
      const libX = clamp(this.ball.x - dir * 10, 26, PITCH_W - 26);
      return { x: libX, y: clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * 0.3, 20, 48), intent: 'SUPPORT_TRIANGLE' };
    }
    if (p.role === 'Wide Centre-Back' && ballProg > 0.42) {
      const wcbX = clamp(this.ball.x - dir * 13, 22, PITCH_W - 22);
      const wcbY = rawSideX < 50 ? 11 : PITCH_H - 11;
      return { x: wcbX, y: wcbY, intent: isBallOnMyFlank ? 'OVERLAP' : 'REST_DEFENSE' };
    }

    // B. Inverted Wing-Back or Underlapping Full-Back stepping into central midfield half-space
    if (
      p.role === 'Inverted Wing-Back' ||
      ((p.position === 'LB' || p.position === 'RB') && (ti.underlapFlanks || p.instructions.cutInside) && ballProg > 0.45)
    ) {
      const iwbX = clamp(this.ball.x + (ti.underlapFlanks ? dir * 4 : -dir * 8), 26, PITCH_W - 18);
      const iwbY = isLeftFlank ? PITCH_H * 0.32 : PITCH_H * 0.68;
      return { x: iwbX, y: iwbY, intent: 'CUT_INSIDE' };
    }

    // C. Wing-Back / Complete Wing-Back / Team OverlapFlanks Aggressive Overlap to Byline
    if (
      (p.role === 'Wing-Back' ||
        p.role === 'Complete Wing-Back' ||
        ((p.position === 'LB' || p.position === 'RB') && ti.overlapFlanks)) &&
      (p.duty === 'Attack' || isBallOnMyFlank || p.role === 'Complete Wing-Back' || ti.overlapFlanks) &&
      ballProg > 0.42
    ) {
      const cwbCut = p.role === 'Complete Wing-Back' && phase === 'FINAL_THIRD' && !isBallOnMyFlank;
      // Winger & stamina-aware overlap/underlap coordination:
      // If same-flank winger holds the touchline and team allows underlap (or FB lacks overlap mandate), slip inside to half-space!
      const sameFlankWinger = this.simPlayers.find(
        (tm) =>
          tm.side === p.side &&
          !tm.redCard &&
          tm.id !== p.id &&
          (isLeftFlank
            ? tm.position === 'LW' && tm.y < PITCH_H * 0.48
            : tm.position === 'RW' && tm.y > PITCH_H * 0.52),
      );
      const wingerHoldingTouchline =
        Boolean(sameFlankWinger) &&
        (isLeftFlank ? (sameFlankWinger?.y ?? 34) < 13 : (sameFlankWinger?.y ?? 34) > PITCH_H - 13);
      const smartUnderlap =
        !cwbCut &&
        wingerHoldingTouchline &&
        !ti.overlapFlanks &&
        (ti.underlapFlanks || (p.decisions >= 12 && p.offTheBall >= 11));
      const fbStaminaFreshness = clamp((p.stamina - 35) / 20, 0, 1);
      const pushDist = ti.overlapFlanks ? 15 : 7 + 8 * fbStaminaFreshness;
      const fatiguedFb = !ti.overlapFlanks && p.stamina < 44;
      const finalX =
        p.side === 'home'
          ? clamp(this.ball.x + pushDist, 45, PITCH_W - 7)
          : clamp(this.ball.x - pushDist, 7, PITCH_W - 45);
      return {
        x: finalX,
        y: cwbCut || smartUnderlap ? (isLeftFlank ? PITCH_H * 0.3 : PITCH_H * 0.7) : isLeftFlank ? 5.5 : PITCH_H - 5.5,
        intent: fatiguedFb ? 'SUPPORT_TRIANGLE' : cwbCut ? 'BOX_CRASH' : smartUnderlap ? 'CUT_INSIDE' : 'OVERLAP',
      };
    }

    // D. Wide Playmaker, Inside Forward / Inverted Winger / Raumdeuter / False Nine synergy!
    if (p.role === 'Wide Playmaker' && ballProg > 0.32) {
      // Drifts gracefully off the touchline into the creative half-space pocket to orchestrate passes & diagonal through-balls
      const wpX =
        p.side === 'home'
          ? clamp(Math.min(oppDefLineX - 6.5, this.ball.x + (isBallOnMyFlank ? 6.5 : 10)), 38, PITCH_W - 17)
          : clamp(Math.max(oppDefLineX + 6.5, this.ball.x - (isBallOnMyFlank ? 6.5 : 10)), 17, PITCH_W - 38);
      const wpY = isLeftFlank ? PITCH_H * 0.28 : PITCH_H * 0.72;
      return { x: wpX, y: wpY, intent: isBallOnMyFlank ? 'SUPPORT_TRIANGLE' : 'CUT_INSIDE' };
    }
    const needFalseNineCheck =
      p.role === 'Inside Forward' ||
      p.role === 'Inverted Winger' ||
      ((p.position === 'LW' || p.position === 'RW') && p.instructions.cutInside);
    const teamHasFalseNine = needFalseNineCheck
      ? this.simPlayers.some((tm) => tm.side === p.side && !tm.redCard && tm.role === 'False Nine')
      : false;
    // Blind-spot pocket finder for Raumdeuter & Ghost Poacher: steers away from defender collision radii!
    const findBlindSpotPocket = (baseTargetX: number, preferredYs: number[]): { x: number; y: number } => {
      const oppDefs = this.simPlayers.filter((o) => o.side === oppSide && !o.redCard && o.position !== 'GK');
      let bestPocket = { x: baseTargetX, y: preferredYs[0] ?? PITCH_H / 2 };
      let bestClearance = -1;
      for (const cy of preferredYs) {
        const clampedY = clamp(cy, 11, PITCH_H - 11);
        let minDefDist = 99;
        for (const d of oppDefs) {
          const dd = dist(baseTargetX, clampedY, d.x, d.y);
          if (dd < minDefDist) minDefDist = dd;
        }
        if (minDefDist > bestClearance) {
          bestClearance = minDefDist;
          bestPocket = { x: baseTargetX, y: clampedY };
        }
      }
      return bestPocket;
    };

    if (p.role === 'Raumdeuter' && ballProg > 0.38) {
      // Raumdeuter actively steers into blind-spot spaces away from defender collision radii while staying onside
      const farPostY = this.ball.y < PITCH_H / 2 ? PITCH_H * 0.68 : PITCH_H * 0.32;
      const pocket = findBlindSpotPocket(shoulderX, [
        farPostY,
        PITCH_H / 2 + (this.ball.y < PITCH_H / 2 ? 12 : -12),
        PITCH_H / 2 + (this.ball.y < PITCH_H / 2 ? 6 : -6),
        PITCH_H / 2,
      ]);
      return { x: pocket.x, y: pocket.y, intent: 'BOX_CRASH' };
    }
    if (
      (p.role === 'Inside Forward' || p.role === 'Inverted Winger' || ((p.position === 'LW' || p.position === 'RW') && p.instructions.cutInside)) &&
      ballProg > 0.4
    ) {
      const boxCrash = p.role === 'Inside Forward' && (phase === 'FINAL_THIRD' || !isBallOnMyFlank || teamHasFalseNine);
      const rawCutX = p.side === 'home' ? clamp(oppDefLineX - 1.5, 55, PITCH_W - 8.5) : clamp(oppDefLineX + 1.5, 8.5, PITCH_W - 55);
      const cutX = boxCrash ? shoulderX : rawCutX;
      // Stronger-foot diagonal cut: right-footed LW or left-footed RW cuts sharply onto strong foot for curled shots!
      const isInvertedStrongFoot =
        p.preferredFoot === 'Either' ||
        (isLeftFlank && p.preferredFoot === 'Right') ||
        (isRightFlank && p.preferredFoot === 'Left');
      const inwardRatio = isInvertedStrongFoot
        ? teamHasFalseNine
          ? 0.44
          : 0.38
        : teamHasFalseNine
        ? 0.38
        : 0.31;
      const cutY = isLeftFlank ? PITCH_H * inwardRatio : PITCH_H * (1 - inwardRatio);
      return { x: cutX, y: cutY, intent: boxCrash ? 'BOX_CRASH' : 'CUT_INSIDE' };
    }

    // E. Classic Winger / Wide Target Forward Stretching Touchline
    if ((p.role === 'Winger' || p.role === 'Wide Target Forward' || p.instructions.stayWider) && ballProg > 0.38) {
      const wingX = p.side === 'home' ? clamp(this.ball.x + 12, 52, PITCH_W - 8) : clamp(this.ball.x - 12, 8, PITCH_W - 52);
      const wtfBox = p.role === 'Wide Target Forward' && phase === 'FINAL_THIRD' && !isBallOnMyFlank;
      return {
        x: wtfBox ? (p.side === 'home' ? PITCH_W - 12 : 12) : wingX,
        y: wtfBox ? (isLeftFlank ? 22 : PITCH_H - 22) : isLeftFlank ? 6 : PITCH_H - 6,
        intent: wtfBox ? 'BOX_CRASH' : isBallOnMyFlank ? 'SUPPORT_TRIANGLE' : 'OVERLAP',
      };
    }

    // F. Midfield Specialists: Mezzala, Carrilero, Segundo Volante, Regista, Enganche, Trequartista
    if (p.role === 'Carrilero') {
      // Shuttles laterally into flank channel to cover overlapping FB/WB
      const carY = rawSideX < 50 ? PITCH_H * 0.22 : PITCH_H * 0.78;
      const carX = clamp(this.ball.x - dir * 5, 24, PITCH_W - 24);
      return { x: carX, y: carY, intent: 'SUPPORT_TRIANGLE' };
    }
    if (p.role === 'Regista') {
      // Constantly gravitates near the ball in midfield demanding possession to spray passes
      const regX = clamp(this.ball.x - dir * 9, 26, PITCH_W - 26);
      const regY = clamp(this.ball.y + (PITCH_H / 2 - this.ball.y) * 0.38, 16, PITCH_H - 16);
      return { x: regX, y: regY, intent: 'SUPPORT_TRIANGLE' };
    }
    if (p.role === 'Segundo Volante' && ballProg > 0.5) {
      // Late explosive surge from DM into the penalty box!
      const svX = p.side === 'home' ? clamp(this.ball.x + 12, 54, PITCH_W - 14) : clamp(this.ball.x - 12, 14, PITCH_W - 54);
      const svY = PITCH_H / 2 + (rawSideX < 50 ? -7 : 7);
      return { x: svX, y: svY, intent: phase === 'FINAL_THIRD' ? 'BOX_CRASH' : 'RUN_IN_BEHIND' };
    }
    if (p.role === 'Mezzala' && ballProg > 0.42) {
      const halfSpaceY = rawSideX < 50 ? PITCH_H * 0.27 : PITCH_H * 0.73;
      const mezX = p.side === 'home' ? clamp(this.ball.x + 10, 48, PITCH_W - 13) : clamp(this.ball.x - 10, 13, PITCH_W - 48);
      return {
        x: mezX,
        y: halfSpaceY,
        intent: phase === 'FINAL_THIRD' ? 'BOX_CRASH' : 'OVERLAP',
      };
    }
    if (p.role === 'Enganche') {
      // Stationary creative hook sitting in Zone 14 right outside the opponent box
      const engX = p.side === 'home' ? PITCH_W - 24 : 24;
      return { x: engX, y: clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * 0.25, 22, 46), intent: 'SUPPORT_TRIANGLE' };
    }
    if (p.role === 'Trequartista') {
      // Free roaming into open half-space pockets
      const treqX = p.side === 'home' ? clamp(oppDefLineX - 6, 52, PITCH_W - 15) : clamp(oppDefLineX + 6, 15, PITCH_W - 52);
      const treqY = clamp(PITCH_H / 2 + Math.sin(this.matchSeconds * 0.04 + p.slotIndex) * 18, 14, PITCH_H - 14);
      return { x: treqX, y: treqY, intent: 'SUPPORT_TRIANGLE' };
    }

    // G. Shadow Striker / Box-to-Box Late Box Crash & False Nine Late CM Box Arrival
    const mySynergy = p.side === 'home' ? this.homeSynergy : this.awaySynergy;
    const myCounterResilience = p.side === 'home' ? this.homeCounterResilience : this.awayCounterResilience;
    if (
      (p.role === 'Shadow Striker' ||
        (p.role === 'Box-to-Box Midfielder' && p.duty !== 'Defend') ||
        (p.position === 'CM' && p.duty !== 'Defend' && (mySynergy?.falseNineBoxArrivalBonus ?? 0) > 0)) &&
      phase === 'FINAL_THIRD'
    ) {
      const crashX = p.side === 'home' ? PITCH_W - 14 : 14;
      const crashY = PITCH_H / 2 + (rawSideX < 50 ? -6.5 : 6.5);
      return { x: crashX, y: crashY, intent: 'BOX_CRASH' };
    }

    // 10-Man Counter Resilience: keep fastest forward high as breakaway counter-attack outlet
    if (
      myCounterResilience > 0 &&
      (p.position === 'ST' || p.position === 'LW' || p.position === 'RW') &&
      p.pace >= 15 &&
      phase === 'COUNTER_ATTACK'
    ) {
      const outletY =
        p.position === 'ST'
          ? PITCH_H / 2
          : isLeftFlank
          ? 16
          : PITCH_H - 16;
      return { x: shoulderX, y: outletY, intent: 'RUN_IN_BEHIND' };
    }

    // Coordinated Final-Third Wide Crossing / Cutback Box Choreography:
    // When a teammate carries the ball wide near the opponent's box, ST attacks the 6-yard near/center channel,
    // far-side winger crashes the back post, and AM/CM arrives late at the penalty spot for a lethal cutback!
    const teammateWideInFinalThird =
      Boolean(carrier && carrier.side === p.side && carrier.id !== p.id) &&
      Math.abs(this.ball.x - attackGoalX) < 26 &&
      Math.abs(this.ball.y - PITCH_H / 2) > 15;
    if (teammateWideInFinalThird) {
      const ballOnTop = this.ball.y < PITCH_H / 2;
      if (p.position === 'ST') {
        const stX = p.side === 'home' ? Math.min(PITCH_W - 7.2, shoulderX) : Math.max(7.2, shoulderX);
        const stY = PITCH_H / 2 + (ballOnTop ? -2.4 : 2.4);
        return { x: stX, y: stY, intent: 'BOX_CRASH' };
      }
      if ((p.position === 'LW' || p.position === 'RW') && !isBallOnMyFlank) {
        // Far-side winger crashes the back post cleanly onside!
        const bpX = p.side === 'home' ? Math.min(PITCH_W - 8.5, shoulderX) : Math.max(8.5, shoulderX);
        const bpY = PITCH_H / 2 + (ballOnTop ? 5.6 : -5.6);
        return { x: bpX, y: bpY, intent: 'BOX_CRASH' };
      }
      if (p.position === 'AM' || (p.position === 'CM' && p.duty !== 'Defend')) {
        // Late cutback arrival at the penalty spot (12.5m central)
        const cbX = p.side === 'home' ? PITCH_W - 12.8 : 12.8;
        const cbY = PITCH_H / 2 + (ballOnTop ? 1.8 : -1.8);
        return { x: cbX, y: cbY, intent: 'BOX_CRASH' };
      }
    }

    // H. Striker Role Differentiation (Last Shoulder, False Nine, Ghost Poacher, Complete Forward, AF, PF, DLF, Target Forward)
    if (p.position === 'ST') {
      if (p.role === 'Last Shoulder') {
        // Times runs cleanly along the second-last defender's offside line; surges when carrier faces forward
        const oppCbs = this.simPlayers
          .filter((o) => o.side === oppSide && !o.redCard && o.position === 'CB')
          .sort((a, b) => a.y - b.y);
        const channelY =
          oppCbs.length >= 2
            ? (oppCbs[0].y + oppCbs[1].y) * 0.5 + Math.sin(this.matchSeconds * 0.05 + p.slotIndex) * 5.2
            : PITCH_H / 2 + Math.sin(this.matchSeconds * 0.05 + p.slotIndex) * 7.5;
        const lowBlockSqueeze = (mySynergy?.lastShoulderSpaceModifier ?? 0) < 0 ? -dir * 3.0 : 0;
        const carrierReadyToThread = Boolean(
          carrier &&
            carrier.side === p.side &&
            Math.cos(carrier.facing) * dir > 0.45 &&
            carrier.vision >= 11,
        );
        const timingOffset = passInFlightToMe ? dir * 3.6 : carrierReadyToThread ? -dir * 0.45 : -dir * 1.1;
        const lsLineX =
          p.side === 'home'
            ? clamp(Math.max(this.ball.x, realOppSecondDefX) + timingOffset + lowBlockSqueeze, 50, PITCH_W - 7.5)
            : clamp(Math.min(this.ball.x, realOppSecondDefX) + timingOffset + lowBlockSqueeze, 7.5, PITCH_W - 50);
        return {
          x: lsLineX,
          y: clamp(channelY, 18, PITCH_H - 18),
          intent: 'RUN_IN_BEHIND',
        };
      }
      if (p.role === 'False Nine') {
        // Drops deep precisely between opponent defensive and midfield lines to pull CBs out of position!
        const oppMids = this.simPlayers.filter(
          (o) => o.side === oppSide && !o.redCard && (o.position === 'DM' || o.position === 'CM'),
        );
        const oppMidLineX =
          oppMids.length > 0
            ? oppMids.reduce((sum, m) => sum + m.x, 0) / oppMids.length
            : realOppSecondDefX - dir * 14;
        const betweenLinesX = (realOppSecondDefX + oppMidLineX) * 0.5;
        const f9X =
          p.side === 'home'
            ? clamp(Math.min(betweenLinesX, PITCH_W - 22), 44, PITCH_W - 22)
            : clamp(Math.max(betweenLinesX, 22), 22, PITCH_W - 44);
        const f9Y = clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * 0.38, 19, PITCH_H - 19);
        return { x: f9X, y: f9Y, intent: 'DROP_DEEP' };
      }
      if (p.role === 'Deep-Lying Forward' && phase !== 'FINAL_THIRD') {
        const dropX = p.side === 'home' ? clamp(this.ball.x + 14, 46, PITCH_W - 22) : clamp(this.ball.x - 14, 22, PITCH_W - 46);
        const dropY = clamp(PITCH_H / 2 + (this.ball.y - PITCH_H / 2) * 0.35, 22, 46);
        return { x: dropX, y: dropY, intent: 'DROP_DEEP' };
      }
      if (p.role === 'Poacher') {
        // Ghost Poacher steers into low-density blind-spot pockets away from CB collision radii while staying onside!
        const pocket = findBlindSpotPocket(shoulderX, [
          PITCH_H / 2 - 7.5,
          PITCH_H / 2 - 3.0,
          PITCH_H / 2,
          PITCH_H / 2 + 3.0,
          PITCH_H / 2 + 7.5,
        ]);
        return { x: pocket.x, y: clamp(pocket.y, 20, PITCH_H - 20), intent: 'BOX_CRASH' };
      }
      if (p.role === 'Advanced Forward' || p.role === 'Pressing Forward' || p.role === 'Complete Forward') {
        // Seek the gap between opposing CBs rather than drifting aimlessly wide!
        const oppCbs = this.simPlayers
          .filter((o) => o.side === oppSide && !o.redCard && o.position === 'CB')
          .sort((a, b) => a.y - b.y);
        const gapY =
          oppCbs.length >= 2
            ? (oppCbs[0].y + oppCbs[1].y) * 0.5 + Math.sin(this.matchSeconds * 0.045 + p.slotIndex) * 4.5
            : PITCH_H / 2 + Math.sin(this.matchSeconds * 0.045 + p.slotIndex) * 7.5;
        return {
          x: shoulderX,
          y: clamp(gapY, 20, PITCH_H - 20),
          intent: 'RUN_IN_BEHIND',
        };
      }
      if (p.role === 'Target Forward') {
        const tfX = p.side === 'home' ? clamp(realOppSecondDefX - 1.8, 54, PITCH_W - 12) : clamp(realOppSecondDefX + 1.8, 12, PITCH_W - 54);
        return { x: tfX, y: PITCH_H / 2 + (rawSideX - 50) * 0.25, intent: 'BOX_CRASH' };
      }
    }

    // I. Active Passing Triangle Support + Intelligent Cover-Shadow Escape for nearest 2 teammates
    if (isTriangleSupport && carrier && !p.instructions.holdPosition) {
      const idealDist = ti.directness === 'Shorter' ? 11.5 : ti.directness === 'More Direct' ? 19 : 15;
      const angleBase = Math.atan2(p.y - carrier.y, p.x - carrier.x);
      const forwardGoalAngle = p.side === 'home' ? 0 : Math.PI;
      const mixedAngle = angleBase * 0.68 + forwardGoalAngle * 0.32;
      let triX = clamp(carrier.x + Math.cos(mixedAngle) * idealDist, 7, PITCH_W - 7);
      let triY = clamp(carrier.y + Math.sin(mixedAngle) * idealDist, 6, PITCH_H - 6);

      // Detect if an opposing defender screens the passing lane (cover shadow) and peel laterally into open space!
      const laneBlocked = this.simPlayers.find(
        (opp) =>
          opp.side === oppSide &&
          !opp.redCard &&
          pointToSegmentDist(opp.x, opp.y, carrier.x, carrier.y, triX, triY) < 2.4 &&
          dist(opp.x, opp.y, carrier.x, carrier.y) < idealDist - 1.2,
      );
      if (laneBlocked) {
        const ldx = triX - carrier.x;
        const ldy = triY - carrier.y;
        const len = Math.hypot(ldx, ldy) || 1;
        // Shift perpendicular away from the screening opponent toward the freer side of the pitch
        const perpX = -ldy / len;
        const perpY = ldx / len;
        const cross = (laneBlocked.x - carrier.x) * ldy - (laneBlocked.y - carrier.y) * ldx;
        const escapeSign = cross >= 0 ? 1 : -1;
        const escapeShift = 3.8 + ((p.offTheBall * 0.65 + p.vision * 0.35) / 20) * 1.6;
        triX = clamp(triX + perpX * escapeSign * escapeShift, 6, PITCH_W - 6);
        triY = clamp(triY + perpY * escapeSign * escapeShift, 5.5, PITCH_H - 5.5);
      }

      // Multi-player weighted anti-clustering (zero array allocation, divide-by-zero safe, max 4.2m shift)
      let repX = 0;
      let repY = 0;
      for (const other of this.simPlayers) {
        if (other.redCard || other.id === p.id || other.id === carrier.id) continue;
        const dxO = triX - other.x;
        const dyO = triY - other.y;
        const dO = Math.hypot(dxO, dyO);
        if (other.side === p.side && dO < 7.5) {
          const w = 1 - dO / 7.5;
          if (dO < 0.001) {
            const fallbackAng = p.slotIndex * 2.3;
            repX += Math.cos(fallbackAng) * w;
            repY += Math.sin(fallbackAng) * w;
          } else {
            repX += (dxO / dO) * w;
            repY += (dyO / dO) * w;
          }
        } else if (other.side === oppSide && dO < 4.5) {
          const wOpp = (1 - dO / 4.5) * 0.45;
          if (dO >= 0.001) {
            repX += (dxO / dO) * wOpp;
            repY += (dyO / dO) * wOpp;
          }
        }
      }
      const repMag = Math.hypot(repX, repY);
      if (repMag > 0.001) {
        const shift = Math.min(4.2, repMag * 4.2);
        triX = clamp(triX + (repX / repMag) * shift, 6, PITCH_W - 6);
        triY = clamp(triY + (repY / repMag) * shift, 5.5, PITCH_H - 5.5);
      }

      return { x: triX, y: triY, intent: 'SUPPORT_TRIANGLE' };
    }

    // J. Default Fluid Positional Anchor with Mentality, Width, Duty & All 13 Micro-Instructions
    const mentalityShift =
      ti.mentality === 'Attacking'
        ? 10
        : ti.mentality === 'Positive'
        ? 5
        : ti.mentality === 'Defensive'
        ? -6
        : ti.mentality === 'Very Defensive'
        ? -11
        : 0;
    const dutyShift = p.duty === 'Attack' ? 8 : p.duty === 'Defend' ? -6 : 1;
    const holdMod = p.instructions.holdPosition ? -6 : 0;
    const furtherMod = p.instructions.getFurtherForward ? 8 : 0;
    const expressiveRoam = ti.beMoreExpressive || p.instructions.roamFromPosition;
    const roamX = expressiveRoam ? Math.sin(this.matchSeconds * 0.035 + p.slotIndex) * (p.instructions.roamFromPosition ? 8 : 4.5) : 0;
    const roamY = expressiveRoam ? Math.cos(this.matchSeconds * 0.028 + p.slotIndex) * (p.instructions.roamFromPosition ? 9 : 5) : 0;

    let depthPct = p.baseY + rb.attackYShift * 0.62 + mentalityShift + dutyShift + holdMod + furtherMod + (ballProg - 0.5) * 32;
    depthPct = clamp(depthPct, 12, 92);
    const targetX = p.side === 'home' ? (depthPct / 100) * PITCH_W : PITCH_W - (depthPct / 100) * PITCH_W;

    const widthScale = ti.width === 'Wide' ? 1.14 : ti.width === 'Narrow' ? 0.84 : 1.0;
    let widthOffset = (rawSideX - 50) * widthScale;
    const sign = widthOffset >= 0 ? 1 : -1;
    const instrWidthMod = p.instructions.stayWider ? -10 : p.instructions.cutInside ? 12 : 0;
    widthOffset -= sign * (rb.attackXInward * 0.42 + instrWidthMod);

    const targetY = PITCH_H / 2 + (widthOffset / 100) * PITCH_H + (this.ball.y - PITCH_H / 2) * 0.24 + roamY;
    let finalX = clamp(targetX + roamX, 5, PITCH_W - 5);

    // Keep off-the-ball attackers naturally aware of the opponent's 2nd-last defender offside line (reuse hoisted value)
    if (p.side === 'home' && finalX > PITCH_W * 0.505) {
      finalX = Math.min(finalX, Math.max(PITCH_W * 0.5, realOppSecondDefX - 0.85));
    } else if (p.side === 'away' && finalX < PITCH_W * 0.495) {
      finalX = Math.max(finalX, Math.min(PITCH_W * 0.5, realOppSecondDefX + 0.85));
    }

    return {
      x: finalX,
      y: clamp(targetY, 5, PITCH_H - 5),
      intent: p.instructions.getFurtherForward && phase === 'FINAL_THIRD' ? 'BOX_CRASH' : 'HOLD_SHAPE',
    };
  }

  private computePassingLaneRisk(ax: number, ay: number, bx: number, by: number, oppSide: 'home' | 'away'): number {
    let risk = 0;
    for (const opp of this.simPlayers) {
      if (opp.side !== oppSide || opp.redCard) continue;
      const d = pointToSegmentDist(opp.x, opp.y, ax, ay, bx, by);
      if (d < 2.4) risk += 18;
      else if (d < 4.5) risk += 7;
    }
    return risk;
  }

  private computeSecondLastDefenderX(defSide: 'home' | 'away'): number {
    const defenders = this.simPlayers
      .filter((p) => p.side === defSide && !p.redCard)
      .sort((a, b) => (defSide === 'home' ? a.x - b.x : b.x - a.x));
    if (defenders.length >= 2) return defenders[1].x;
    if (defenders.length === 1) return defenders[0].x;
    return defSide === 'home' ? 16 : PITCH_W - 16;
  }

  private triggerLiveOffsideCall(
    receiver: SimPlayer,
    snap: NonNullable<SimBall['passOffsideAtRelease']>,
  ) {
    const attackingSide = receiver.side;
    const attStats = attackingSide === 'home' ? this.homeStats : this.awayStats;
    attStats.offsides = (attStats.offsides ?? 0) + 1;

    const marginCm = Math.max(8, Math.round(snap.marginMeters * 100));
    const club = attackingSide === 'home' ? this.homeClub : this.awayClub;

    // Assistant Referee sprints to offside line & raises flag immediately!
    if (attackingSide === 'home') {
      this.officials.topAssistant.x = clamp(snap.defenderLineX, PITCH_W * 0.5, PITCH_W - 2);
      this.officials.topAssistant.flagTimer = 2.6;
      this.officials.topAssistant.reason = 'OFFSIDE';
    } else {
      this.officials.bottomAssistant.x = clamp(snap.defenderLineX, 2, PITCH_W * 0.5);
      this.officials.bottomAssistant.flagTimer = 2.6;
      this.officials.bottomAssistant.reason = 'OFFSIDE';
    }

    this.officials.referee.whistleTimer = 0.95;
    this.onAudio?.('foul');
    this.highlightHoldTimer = Math.max(this.highlightHoldTimer, 2.2);
    this.extendedHoldTimer = Math.max(this.extendedHoldTimer, 2.8);
    this.activeScenarioId = snap.trappedByTrap ? 'Jebakan Offside Sukses' : 'Pelanggaran Offside';
    this.activeScenarioEn = snap.trappedByTrap ? 'Offside Trap Sprung' : 'Offside Flag Raised';

    this.activeOffsideCall = {
      attackingSide,
      attackerId: receiver.id,
      attackerName: receiver.name,
      attackerX: snap.attackerX,
      attackerY: snap.attackerY,
      defenderLineX: snap.defenderLineX,
      marginCm,
      trappedByOffsideTrap: snap.trappedByTrap,
      timer: 1.55,
      maxTimer: 1.55,
      spotX: clamp(receiver.x, 8, PITCH_W - 8),
      spotY: clamp(receiver.y, 6, PITCH_H - 6),
    };

    // Freeze ball cleanly at reception spot
    this.ball.ownerId = null;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.z = 0;
    this.ball.passFromId = null;
    this.ball.passTargetId = null;
    this.ball.passOffsideAtRelease = undefined;

    this.pushEvent({
      type: 'Offside',
      clubId: club.id,
      playerId: receiver.id,
      textId: snap.trappedByTrap
        ? `OFFSIDE! Jebakan offside lini pertahanan berjalan sempurna — ${receiver.name} terjebak offside.`
        : `OFFSIDE! Bendera hakim garis terangkat untuk ${receiver.name} (${club.shortName}). Tendangan bebas tidak langsung.`,
      textEn: snap.trappedByTrap
        ? `OFFSIDE! Textbook offside trap catches ${receiver.name} offside.`
        : `OFFSIDE! Assistant referee raises the flag against ${receiver.name} (${club.shortName}). Indirect free kick.`,
    });
  }

  private updateHighlightAndScenarioState(
    possessingSide: 'home' | 'away' | null,
    owner: SimPlayer | null,
  ) {
    // Immediate Key Highlight triggers (set pieces, VAR, shots, offside, goals)
    const setPieceOrSpecial =
      Boolean(this.activeCelebration) ||
      Boolean(this.activeVarReview) ||
      Boolean(this.pendingPenalty) ||
      Boolean(this.activeFreeKick) ||
      Boolean(this.activeCornerKick) ||
      Boolean(this.activeOffsideCall) ||
      Boolean(this.ball.shotInFlight) ||
      Boolean(this.goalBanner);

    // Sequence-aware Highlight Director: captures smooth build-up into final third through finish without mid-attack cutoffs!
    const homeAttackingDepth = PITCH_W - this.ball.x;
    const awayAttackingDepth = this.ball.x;
    const activeAttackDepth =
      possessingSide === 'home'
        ? homeAttackingDepth
        : possessingSide === 'away'
        ? awayAttackingDepth
        : Math.min(homeAttackingDepth, awayAttackingDepth);

    // True FM-style Key Highlights Director: fast-forward neutral midfield possession;
    // trigger normal-speed 2D pitch ONLY for dangerous attacks, shots, goals, set-pieces, VAR, or cards.
    const ballInDangerZone =
      (possessingSide === 'home' && homeAttackingDepth < 19.5 && Math.abs(this.ball.y - PITCH_H / 2) < 20.5) ||
      (possessingSide === 'away' && awayAttackingDepth < 19.5 && Math.abs(this.ball.y - PITCH_H / 2) < 20.5);

    const ballInAttackBuildUp =
      (possessingSide === 'home' && homeAttackingDepth < 30) ||
      (possessingSide === 'away' && awayAttackingDepth < 30);

    const activePhase =
      possessingSide === 'home'
        ? this.homeTacticalPhase
        : possessingSide === 'away'
        ? this.awayTacticalPhase
        : null;
    const oppPhase =
      possessingSide === 'home'
        ? this.awayTacticalPhase
        : possessingSide === 'away'
        ? this.homeTacticalPhase
        : null;
    const activeTactics =
      possessingSide === 'home'
        ? this.homeTactics
        : possessingSide === 'away'
        ? this.awayTactics
        : null;
    const philId = activeTactics?.activePhilosophyId;

    const isIncisiveDelivery =
      (this.ball.passType === 'THROUGH' || this.ball.passType === 'CROSS') && activeAttackDepth < 26;

    if (setPieceOrSpecial || ballInDangerZone || isIncisiveDelivery) {
      if (possessingSide) this.highlightAttackingSide = possessingSide;
      this.highlightHoldTimer = Math.max(this.highlightHoldTimer, setPieceOrSpecial ? 2.6 : 2.1);
      this.extendedHoldTimer = Math.max(this.extendedHoldTimer, 3.6);
    } else if (
      this.highlightAttackingSide &&
      this.highlightHoldTimer > 0
    ) {
      // Release highlight cleanly once danger is cleared past 30m or GK catches calmly
      const lockDepth = this.highlightAttackingSide === 'home' ? homeAttackingDepth : awayAttackingDepth;
      const gkCalmHold = Boolean(
        owner &&
          owner.side !== this.highlightAttackingSide &&
          this.isGkHoldingInHands(owner) &&
          (this.ball.gkHoldTimer ?? 0) > 0.7,
      );
      if (gkCalmHold || lockDepth > 30) {
        this.highlightHoldTimer = Math.min(this.highlightHoldTimer, 0.35);
        this.highlightAttackingSide = null;
      } else {
        this.highlightHoldTimer = Math.max(this.highlightHoldTimer, 1.15);
      }
    }

    // Extended Highlights also capture mid-field progression, diagonal switches & high-press sequences
    if (
      ballInAttackBuildUp ||
      this.ball.passType === 'SWITCH' ||
      (oppPhase === 'HIGH_PRESS' && this.transitionTimer < 4.5)
    ) {
      this.extendedHoldTimer = Math.max(this.extendedHoldTimer, 3.0);
    }

    // Dynamic Philosophy & Gameplay Scenario Context Tag
    if (this.activeVarReview) {
      this.activeScenarioId = 'Tinjauan VAR';
      this.activeScenarioEn = 'VAR Review';
    } else if (this.activeOffsideCall) {
      this.activeScenarioId = this.activeOffsideCall.trappedByOffsideTrap
        ? 'Jebakan Offside'
        : 'Offside';
      this.activeScenarioEn = this.activeOffsideCall.trappedByOffsideTrap
        ? 'Offside Trap'
        : 'Offside';
    } else if (this.pendingPenalty) {
      this.activeScenarioId = 'Tendangan Penalti';
      this.activeScenarioEn = 'Penalty Kick';
    } else if (this.activeCornerKick) {
      this.activeScenarioId = 'Skema Sepak Pojok';
      this.activeScenarioEn = 'Corner Kick Routine';
    } else if (this.activeFreeKick) {
      this.activeScenarioId = 'Tendangan Bebas Berbahaya';
      this.activeScenarioEn = 'Dangerous Free Kick';
    } else if (this.activeCelebration || this.goalBanner) {
      this.activeScenarioId = 'Selebrasi Gol';
      this.activeScenarioEn = 'Goal Celebration';
    } else if (this.ball.shotInFlight && this.ball.shotMeta?.scenarioTagId) {
      this.activeScenarioId = this.ball.shotMeta.scenarioTagId;
      this.activeScenarioEn = this.ball.shotMeta.scenarioTagEn ?? 'Goal Attempt';
    } else if (activePhase === 'COUNTER_ATTACK') {
      this.activeScenarioId =
        philId === 'box_transition_3421' || philId === 'garuda_counter'
          ? 'Transisi Kilat 3-4-2-1'
          : 'Serangan Balik Vertikal';
      this.activeScenarioEn =
        philId === 'box_transition_3421' || philId === 'garuda_counter'
          ? '3-4-2-1 Rapid Transition'
          : 'Vertical Counter-Attack';
    } else if (oppPhase === 'HIGH_PRESS' && this.transitionTimer < 6.0) {
      this.activeScenarioId = 'Tekanan Gegenpress 6 Detik';
      this.activeScenarioEn = '6s Gegenpress Swarm';
    } else if (this.ball.passType === 'CROSS') {
      this.activeScenarioId = 'Umpan Silang Sayap';
      this.activeScenarioEn = 'Flank Delivery';
    } else if (this.ball.passType === 'SWITCH') {
      this.activeScenarioId = 'Pindah Sisi Diagonal';
      this.activeScenarioEn = 'Diagonal Switch of Play';
    } else if (this.ball.passType === 'THROUGH') {
      this.activeScenarioId = 'Umpan Terobosan';
      this.activeScenarioEn = 'Killer Through Ball';
    } else if (ballInDangerZone && owner) {
      if (philId === 'tiki_taka' || philId === 'positional_modern' || philId === 'filanesia') {
        this.activeScenarioId = 'Kombinasi Pendek Kotak Penalti';
        this.activeScenarioEn = 'Short-Pass Box Combination';
      } else if (philId === 'wing_play') {
        this.activeScenarioId = 'Serangan Lebar & Overlap';
        this.activeScenarioEn = 'Wide Overlap Attack';
      } else if (philId === 'route_one') {
        this.activeScenarioId = 'Bola Langsung Target Man';
        this.activeScenarioEn = 'Direct Route One Threat';
      } else if (philId === 'inverted_wing_overload' || philId === 'nusantara_wings') {
        this.activeScenarioId = 'Tusukan Inverted Wing';
        this.activeScenarioEn = 'Inverted Wing Penetration';
      } else if (philId === 'positional_play' || philId === 'total_football') {
        this.activeScenarioId = 'Overload Half-Space';
        this.activeScenarioEn = 'Half-Space Overload';
      } else {
        this.activeScenarioId = 'Peluang Sepertiga Akhir';
        this.activeScenarioEn = 'Final-Third Threat';
      }
    } else if (oppPhase === 'LOW_BLOCK') {
      this.activeScenarioId = 'Membongkar Blok Rendah';
      this.activeScenarioEn = 'Breaking the Low Block';
    } else if (activePhase === 'BUILD_UP') {
      this.activeScenarioId = 'Bangun Serangan dari Bawah';
      this.activeScenarioEn = 'Build-Up from the Back';
    } else {
      this.activeScenarioId = 'Duel Lini Tengah';
      this.activeScenarioEn = 'Midfield Battle';
    }
  }

  public isKeyHighlightActive(): boolean {
    return (
      this.highlightHoldTimer > 0 ||
      Boolean(this.activeReplay) ||
      Boolean(this.activeCelebration) ||
      Boolean(this.activeVarReview) ||
      Boolean(this.pendingPenalty) ||
      Boolean(this.activeFreeKick) ||
      Boolean(this.activeCornerKick) ||
      Boolean(this.activeOffsideCall) ||
      Boolean(this.ball.shotInFlight) ||
      (!this.currentStepFastTrack && this.currentStepSpeed < 2 && this.activeSubSwaps.length > 0)
    );
  }

  public isExtendedHighlightActive(): boolean {
    return this.isKeyHighlightActive() || this.extendedHoldTimer > 0;
  }

  private updateBallCarrierLogic(carrier: SimPlayer, dt: number) {
    this.freeBallStallTimer = 0;
    // If GK steps outside own penalty box, FIFA rules forbid handling with hands!
    if (carrier.position === 'GK' && this.ball.gkInHands && !this.isInsideOwnPenaltyBox(carrier.side, carrier.x, carrier.y, 0.25)) {
      this.ball.gkInHands = false;
      this.ball.gkHoldTimer = 0;
    }
    const gkHandsNow = this.isGkHoldingInHands(carrier);
    const carrierTacticsNow = carrier.side === 'home' ? this.homeTactics : this.awayTactics;
    const carrierRoleSpatial = getSpecialistRoleSpatialProfile(
      carrier.role,
      carrier.duty,
      carrier.instructions,
      carrierTacticsNow.teamInstructions,
    );

    if (gkHandsNow) {
      // Ball cradled cleanly in GK's gloves at chest height (no ground dribble sway!)
      this.ball.gkHoldTimer = (this.ball.gkHoldTimer ?? 0) + dt;
      const handX = carrier.x + Math.cos(carrier.facing) * 0.62;
      const handY = carrier.y + Math.sin(carrier.facing) * 0.62;
      this.ball.x += (handX - this.ball.x) * Math.min(1, 22 * dt);
      this.ball.y += (handY - this.ball.y) * Math.min(1, 22 * dt);
      this.ball.z = 1.05;
      this.ball.vx = carrier.vx;
      this.ball.vy = carrier.vy;
      this.ball.vz = 0;
      this.ball.curveX = 0;
      this.ball.curveY = 0;
      if (this.ball.trail.length > 0) this.ball.trail.length = 0;
    } else {
      // Organic rhythmic dribble touch: scale tightness by role + real Dribbling/First Touch/Composure attributes
      const carrierSpeed = Math.hypot(carrier.vx, carrier.vy);
      const isMicroTouch = carrierRoleSpatial.microTouchDribble;
      const controlSkill = clamp(
        (carrier.dribbling * 0.55 + carrier.firstTouch * 0.25 + carrier.composure * 0.2) / 20,
        0.25,
        1.0,
      );
      const looseTouchFactor = 1.18 - controlSkill * 0.34; // elite: ~0.84x tighter, weak: ~1.10x looser
      const speedRamp = clamp((carrierSpeed - 1.2) / 1.0, 0, 1);
      const activeLooseFactor = 1.0 + (looseTouchFactor - 1.0) * speedRamp;
      this.ball.dribblePhase += dt * ((isMicroTouch ? 5.6 : 4.2) + carrierSpeed * (isMicroTouch ? 0.72 : 0.95));
      const touchWave = Math.abs(Math.sin(this.ball.dribblePhase));
      const dribbleReach =
        (isMicroTouch
          ? carrierSpeed > 1.2
            ? 0.88 + touchWave * 0.34
            : 0.86
          : carrierSpeed > 1.2
          ? 1.05 + touchWave * 0.65
          : 1.05) * activeLooseFactor;
      const lateralSway =
        speedRamp > 0
          ? Math.cos(this.ball.dribblePhase) * (isMicroTouch ? 0.14 : 0.22) * looseTouchFactor * speedRamp
          : 0;
      const perpX = -Math.sin(carrier.facing);
      const perpY = Math.cos(carrier.facing);

      const footX = clamp(
        carrier.x + Math.cos(carrier.facing) * dribbleReach + perpX * lateralSway,
        0.35,
        PITCH_W - 0.35,
      );
      const footY = clamp(
        carrier.y + Math.sin(carrier.facing) * dribbleReach + perpY * lateralSway,
        0.35,
        PITCH_H - 0.35,
      );
      this.ball.x += (footX - this.ball.x) * Math.min(1, 16 * dt);
      this.ball.y += (footY - this.ball.y) * Math.min(1, 16 * dt);
      this.ball.z = 0;
      this.ball.vx = carrier.vx;
      this.ball.vy = carrier.vy;
      this.ball.vz = 0;
      this.ball.curveX = 0;
      this.ball.curveY = 0;
      this.ball.spinAngle += carrierSpeed * dt * 2.2;
      if (this.ball.trail.length > 0) this.ball.trail.length = 0;

      // Instant Dead-Ball Clamp if ball carrier runs the ball across the touchline or goal line
      if (this.ball.y <= 0 || this.ball.y >= PITCH_H) {
        const isTopOut = this.ball.y <= 0;
        const throwSide: 'home' | 'away' = carrier.side === 'home' ? 'away' : 'home';
        this.buildThrowInRestart(throwSide, this.ball.x, isTopOut);
        return;
      }
      if (this.ball.x <= 0 || this.ball.x >= PITCH_W) {
        const rightEnd = this.ball.x >= PITCH_W;
        const defSide: 'home' | 'away' = rightEnd ? 'away' : 'home';
        const attSide: 'home' | 'away' = rightEnd ? 'home' : 'away';
        this.ball.x = rightEnd ? PITCH_W : 0;
        this.ball.y = clamp(this.ball.y, 0, PITCH_H);
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.ownerId = null;
        if (carrier.side === defSide) {
          this.setupCornerKick(attSide, this.ball.y < PITCH_H / 2 ? 'top' : 'bottom');
        } else {
          this.giveGoalKick(defSide);
        }
        return;
      }
    }

    const attackGoalX = carrier.side === 'home' ? PITCH_W : 0;
    const distToGoal = dist(carrier.x, carrier.y, attackGoalX, PITCH_H / 2);
    const oppSide = carrier.side === 'home' ? 'away' : 'home';
    const tactics = carrier.side === 'home' ? this.homeTactics : this.awayTactics;
    const stats = carrier.side === 'home' ? this.homeStats : this.awayStats;

    // Defensive Tackle Check:
    // FIFA Law 12: GK holding the ball in hands inside own penalty box is 100% PROTECTED (zero tackles/steals)!
    // When GK controls the ball with FEET (backpass / sweeper build-up), opponents MAY press & tackle realistically.
    const nearestDef = this.findNearestOutfield(oppSide, carrier.x, carrier.y);
    const inOppPenaltyBox =
      carrier.position !== 'GK' &&
      Math.abs(carrier.x - attackGoalX) < 16.5 &&
      Math.abs(carrier.y - PITCH_H / 2) < 20.15;

    if (
      !gkHandsNow &&
      (this.ball.turnoverProtectionTimer ?? 0) <= 0 &&
      nearestDef &&
      carrier.actionCooldown <= 0 &&
      nearestDef.actionCooldown <= 0
    ) {
      const d = dist(carrier.x, carrier.y, nearestDef.x, nearestDef.y);
      const carrierOi = oppSide === this.userSide ? this.oppositionInstructions[carrier.id] : undefined;
      const tackleRange = carrierOi?.tightMarking ? 2.65 : 2.2;
      if (d < tackleRange) {
        const defTeamTi = (oppSide === 'home' ? this.homeTactics : this.awayTactics).teamInstructions;
        const carrierSynergy = carrier.side === 'home' ? this.homeSynergy : this.awaySynergy;
        const defSynergy = oppSide === 'home' ? this.homeSynergy : this.awaySynergy;
        const defCounterResilience = oppSide === 'home' ? this.homeCounterResilience : this.awayCounterResilience;
        const carrierInOwnDefThird =
          carrier.side === 'home' ? carrier.x < PITCH_W * 0.36 : carrier.x > PITCH_W * 0.64;
        // Sweeper Keeper Ball-Playing +15% press resistance in defensive build-up against Gegenpress
        const sweeperResistMult =
          carrierInOwnDefThird &&
          (carrier.position === 'GK' || carrier.position === 'CB' || carrier.position === 'DM') &&
          (carrierSynergy?.sweeperPressResistanceBonus ?? 0) > 0 &&
          carrierSynergy?.opponentIsGegenpress
            ? 1 - carrierSynergy.sweeperPressResistanceBonus
            : 1.0;
        // Collective Gegenpress effectiveness scaled by frontline Work Rate & Teamwork
        const gegenpressScaleMult = 1 + (defSynergy?.gegenpressWorkRateBonus ?? 0);
        // Inverted Fullback +10% central control resists central dispossessions; exposed flanks ease wide transitions
        const inCentralChannel = Math.abs(carrier.y - PITCH_H / 2) < 16;
        const invertedFbMult =
          inCentralChannel && (carrierSynergy?.invertedFbCentralControlBonus ?? 0) > 0
            ? 1 - carrierSynergy.invertedFbCentralControlBonus
            : !inCentralChannel && defSynergy?.invertedFbFlankExposed
            ? 0.88
            : 1.0;
        // 10-Man Counter Resilience boosts high-determination defenders' tackling/blocking discipline
        const tenManDefMult =
          defCounterResilience > 0 && nearestDef.determination >= 14 ? 1.12 : 1.0;
        // "The Destroyer" (BWM with Aggression >= 15) hunts possession aggressively
        const destroyerHuntBonus =
          nearestDef.role === 'Ball-Winning Midfielder' && nearestDef.aggression >= 15 ? 0.04 : 0;

        const gkFootCautionMult =
          carrier.position === 'GK'
            ? this.isInsideOwnPenaltyBox(carrier.side, carrier.x, carrier.y)
              ? 0.54
              : 0.88
            : 1.0;
        const boxCautionMult = (inOppPenaltyBox ? 0.68 : 1.0) * gkFootCautionMult;
        const oiEaseOff = carrierOi?.tackling === 'EaseOff';
        const oiHardTackle = carrierOi?.tackling === 'Hard' || Boolean(carrierOi?.tackleHarder);
        const oiTackleBonus =
          (carrierOi?.tightMarking ? 0.04 : 0) +
          (carrierOi?.triggerPress ? 0.035 : 0) +
          (oiHardTackle ? 0.075 : oiEaseOff ? -0.055 : 0);
        // Physical Strength & Balance shielding + Target Forward hold-up & Destroyer/Stopper legal shoulder duels
        const defRoleSpatial = getSpecialistRoleSpatialProfile(
          nearestDef.role,
          nearestDef.duty,
          nearestDef.instructions,
          defTeamTi,
        );
        const carrierPhys = carrier.strength * 0.58 + carrier.balance * 0.42;
        const defPhys = nearestDef.strength * 0.58 + nearestDef.balance * 0.42;
        const strengthDuelDelta = (defPhys - carrierPhys) * 0.0085;
        const agilityEvadeBonus = (carrier.agility - 10) * 0.0065;
        const targetShieldMult =
          carrierRoleSpatial.shieldsUnderContact && carrier.strength >= 12
            ? clamp(1 - carrierRoleSpatial.shieldingTackleResistBonus, 0.75, 1.0)
            : 1.0;
        const defRoleDuelBonus = clampTacticalBonus(defRoleSpatial.shoulderDuelAggression * 0.22, -0.05, 0.06);
        const defRoleBehavior = ROLE_BEHAVIOR[nearestDef.role] ?? ROLE_BEHAVIOR['Central Midfielder'];
        const tackleChance =
          Math.max(
            0.03,
            0.13 +
              (nearestDef.tackling - carrier.dribbling) * 0.014 +
              strengthDuelDelta -
              agilityEvadeBonus +
              (nearestDef.instructions.tackleHarder ? 0.065 : 0) +
              (defTeamTi.getStuckIn ? 0.045 : 0) +
              oiTackleBonus +
              destroyerHuntBonus +
              defRoleDuelBonus +
              defRoleBehavior.pressBonus * 0.05,
          ) *
          boxCautionMult *
          sweeperResistMult *
          gegenpressScaleMult *
          invertedFbMult *
          tenManDefMult *
          targetShieldMult *
          dt *
          5.0;

        if (Math.random() < tackleChance) {
          if (oppSide === 'home') this.homeDefActions++;
          else this.awayDefActions++;

          // Trigger visual FM 2D slide-tackle lunge + grass burst
          const tdx = carrier.x - nearestDef.x;
          const tdy = carrier.y - nearestDef.y;
          const tdLen = Math.hypot(tdx, tdy) || 1;
          nearestDef.slideTimer = 0.38;
          nearestDef.slideDirX = tdx / tdLen;
          nearestDef.slideDirY = tdy / tdLen;
          this.pitchEffects.push({
            kind: 'TACKLE',
            x: (carrier.x + nearestDef.x) / 2,
            y: (carrier.y + nearestDef.y) / 2,
            timer: 0.45,
            maxTimer: 0.45,
          });
          this.spawnTurfAndRainFx(
            (carrier.x + nearestDef.x) / 2,
            (carrier.y + nearestDef.y) / 2,
            Math.atan2(tdy, tdx),
            true,
          );

          const aggressiveHardTackle =
            nearestDef.aggression >= 15 &&
            (Boolean(nearestDef.instructions.tackleHarder) || Boolean(defTeamTi.getStuckIn));
          const foulProb = Math.max(
            0.04,
            (nearestDef.instructions.tackleHarder ? 0.15 : 0.085) +
              (oiHardTackle ? 0.04 : oiEaseOff ? -0.03 : 0) +
              (defTeamTi.getStuckIn ? 0.03 : 0) +
              (aggressiveHardTackle ? 0.04 : 0),
          );
          if (Math.random() < foulProb) {
            const defStats = oppSide === 'home' ? this.homeStats : this.awayStats;
            defStats.fouls++;
            nearestDef.foulsCommitted++;
            nearestDef.actionCooldown = 1.1;
            carrier.actionCooldown = 0.45;
            this.officials.referee.whistleTimer = 0.75;
            this.onAudio?.('foul');

            // Multi-factor dynamic knock / injury roll on foul collision
            const carrierRaw = this.allPlayers[carrier.id];
            const carrierClub = carrier.side === 'home' ? this.homeClub : this.awayClub;
            const carrierTi = (carrier.side === 'home' ? this.homeTactics : this.awayTactics).teamInstructions;
            const carrierSs =
              (carrierClub as Club & { facilities?: { sportsScienceLevel?: number } }).facilities?.sportsScienceLevel ?? 1;
            const carrierMed =
              carrierClub.finances?.medicalFacilityLevel ??
              Math.max(4, (carrierClub.finances?.trainingFacilityLevel ?? 10) - 1);
            const carrierStaffSkill =
              carrier.side === 'home' ? this.homeMedicalMitigationSkill : this.awayMedicalMitigationSkill;
            const foulRisk = carrierRaw
              ? computeMultiFactorInjuryMultiplier({
                  player: carrierRaw,
                  conditionPct: carrier.stamina,
                  pressing: carrierTi.pressing,
                  tempo: carrierTi.tempo,
                  restDaysSinceLastMatch: carrier.side === 'home' ? this.homeRestDays : this.awayRestDays,
                  sportsScienceLevel: carrierSs,
                  medicalFacilityLevel: carrierMed,
                  headPhysioSkill: carrierStaffSkill,
                  fitnessCoachSkill: carrierStaffSkill,
                }).multiplier
              : 1.0;
            const gkBoxProtection =
              carrier.position === 'GK' && this.isInsideOwnPenaltyBox(carrier.side, carrier.x, carrier.y)
                ? 0.45
                : 1.0;
            const baseFoulInj =
              (0.022 +
                (nearestDef.instructions.tackleHarder ? 0.016 : 0) +
                (defTeamTi.getStuckIn ? 0.010 : 0) +
                (carrier.injurySeverity === 'NIGGLE' || carrier.injurySeverity === 'KNOCK' ? 0.025 : 0)) *
              gkBoxProtection;
            const foulInjChance = clamp(baseFoulInj * clamp(foulRisk, 0.55, 1.65), 0.008, 0.095);
            if (Math.random() < foulInjChance) {
              const heavyHit =
                (nearestDef.instructions.tackleHarder || Math.hypot(nearestDef.vx, nearestDef.vy) > 5.2) &&
                Math.random() < 0.14;
              this.inflictMatchInjury(carrier, 'TACKLE', heavyHit);
            }

            // VAR Protocol 1: Inside 18-yard-box or marginal box-line penalty review (exact 2D coordinates!)
            const distCarrierToGoalLine = Math.abs(carrier.x - attackGoalX);
            const marginalEdgeOfBox =
              carrier.position !== 'GK' &&
              distCarrierToGoalLine >= 15.2 &&
              distCarrierToGoalLine <= 17.6 &&
              Math.abs(carrier.y - PITCH_H / 2) <= 21.0;
            if ((inOppPenaltyBox || marginalEdgeOfBox) && this.varChecksCount < 4 && Math.random() < (inOppPenaltyBox ? 0.65 : 0.45)) {
              this.triggerPenaltyVarReview(carrier, nearestDef);
              return;
            }
            // Direct penalty if clearly inside box when VAR quota already used or clear-cut trip
            if (inOppPenaltyBox) {
              if (!nearestDef.yellowCard && Math.random() < 0.55) {
                this.issueYellowCard(nearestDef, carrier.name);
              }
              this.setupLivePenaltyKick(carrier.side);
              return;
            }

            // VAR Protocol 2: DOGSO (Denial of an Obvious Goal-Scoring Opportunity) or Serious Foul Play Red Card Review
            const coveringDefendersAhead = this.simPlayers.filter(
              (o) =>
                o.side === oppSide &&
                !o.redCard &&
                o.position !== 'GK' &&
                o.id !== nearestDef.id &&
                Math.abs(o.x - attackGoalX) < distCarrierToGoalLine - 1.2 &&
                Math.abs(o.y - carrier.y) < 12.5,
            ).length;
            const isDogso =
              carrier.position !== 'GK' &&
              distToGoal < 29 &&
              Math.abs(carrier.y - PITCH_H / 2) < 16 &&
              coveringDefendersAhead === 0;
            const recklessChallenge =
              !inOppPenaltyBox &&
              (nearestDef.instructions.tackleHarder || Math.hypot(nearestDef.vx, nearestDef.vy) > 5.2 || aggressiveHardTackle);

            if ((isDogso || (recklessChallenge && Math.random() < 0.14)) && !this.varRedCardUsed && this.varChecksCount < 4) {
              this.triggerRedCardVarReview(carrier, nearestDef, isDogso);
              return;
            }
            if (isDogso && !nearestDef.redCard) {
              nearestDef.redCard = true;
              nearestDef.rating = Math.max(4.5, nearestDef.rating - 1.3);
              this.pushEvent({
                type: 'RedCard',
                clubId: nearestDef.clubId,
                playerId: nearestDef.id,
                textId: `KARTU MERAH (DOGSO)! ${nearestDef.name} menjatuhkan ${carrier.name} sebagai orang terakhir menuju gawang!`,
                textEn: `STRAIGHT RED CARD (DOGSO)! ${nearestDef.name} denies ${carrier.name} an obvious goal-scoring opportunity!`,
              });
              this.handlePlayerSentOff(nearestDef);
              this.setupDirectFreeKick(carrier.side, carrier.x, carrier.y);
              return;
            }

            // FIFA Advantage Rule: If fouled in attacking half outside penalty box and teammate nearby, play advantage!
            const inAttackingHalf = carrier.side === 'home' ? carrier.x > PITCH_W * 0.48 : carrier.x < PITCH_W * 0.52;
            if (!inOppPenaltyBox && inAttackingHalf && !this.advantageState && Math.random() < 0.34) {
              const wantsYellow = Math.random() < 0.25;
              this.advantageState = {
                side: carrier.side,
                timer: 2.3,
                spotX: carrier.x,
                spotY: carrier.y,
                offenderId: nearestDef.id,
                pendingYellow: wantsYellow,
              };
              carrier.actionCooldown = 0.15;
              this.pushEvent({
                type: 'Tactic',
                clubId: carrier.clubId,
                textId: `Advantage! Wasit memberi sinyal permainan berlanjut setelah pelanggaran ${nearestDef.name} terhadap ${carrier.name}.`,
                textEn: `Play on! Referee plays FIFA advantage after ${nearestDef.name}'s challenge on ${carrier.name}.`,
              });
              return;
            }

            // Second-half red-card escalation for high-aggression players already booked in 1st half on Tackle Harder / Get Stuck In
            const secondHalfEscalation =
              this.getMinute() > 45 && nearestDef.firstHalfYellow && aggressiveHardTackle ? 0.24 : 0;
            const yellowProb = 0.26 + (aggressiveHardTackle ? 0.08 : 0) + secondHalfEscalation;
            if (Math.random() < yellowProb) {
              this.issueYellowCard(nearestDef, carrier.name);
            }

            // Direct Free-Kick + Wall setup if foul is in dangerous shooting range (17..31m from goal)
            if (!inOppPenaltyBox && distToGoal >= 17 && distToGoal <= 31 && Math.random() < 0.48) {
              this.setupDirectFreeKick(carrier.side, carrier.x, carrier.y);
            }
            return;
          }

          nearestDef.tacklesWon++;
          nearestDef.pressRegains++;
          carrier.turnoversLost++;
          if (distToGoal < 26) {
            nearestDef.keyTackles++;
          }
          nearestDef.rating = Math.min(9.9, nearestDef.rating + 0.16);
          const defStats = oppSide === 'home' ? this.homeStats : this.awayStats;
          defStats.tacklesWon++;
          // Event-tracked Pressing Regains & Turnovers by zone
          const carrierProg = carrier.side === 'home' ? carrier.x / PITCH_W : (PITCH_W - carrier.x) / PITCH_W;
          const turnBucket = carrier.side === 'home' ? this.homeTurnovers : this.awayTurnovers;
          if (carrierProg < 0.34) turnBucket.low++;
          else if (carrierProg < 0.67) turnBucket.mid++;
          else turnBucket.high++;
          if (oppSide === 'home') {
            this.homePressAttempts++;
            this.homePressRegains++;
          } else {
            this.awayPressAttempts++;
            this.awayPressRegains++;
          }
          if (distToGoal < 23 && Math.random() < 0.42) {
            this.highlightHoldTimer = Math.max(this.highlightHoldTimer, 2.2);
            this.pushEvent({
              type: 'Tactic',
              clubId: nearestDef.clubId,
              playerId: nearestDef.id,
              textId: `TEKEL PENYELAMATAN! ${nearestDef.name} membaca gerakan ${carrier.name} dan menyapu bola bersih di depan kotak penalti!`,
              textEn: `LAST-DITCH TACKLE! ${nearestDef.name} times a crisp sliding challenge on ${carrier.name} right on the edge of the danger zone!`,
            });
          }
          this.ball.prevTouchPlayerId = this.ball.lastTouchPlayerId;
          this.ball.prevTouchClubId = this.ball.lastTouchClubId;
          this.ball.ownerId = nearestDef.id;
          this.ball.lastTouchPlayerId = nearestDef.id;
          this.ball.lastTouchClubId = nearestDef.clubId;
          // Anti-ping-pong turnover protection: winner gets clean control window, dispossessed carrier pauses briefly
          this.ball.turnoverProtectionTimer = 0.55;
          nearestDef.actionCooldown = 0.24;
          carrier.actionCooldown = 0.95;
          // Heavy tackle knock weighted by low condition (< 72%), hard pressing/tackling, existing niggles, and injury proneness
          const carrierRaw = this.allPlayers[carrier.id];
          const carrierProne = carrierRaw ? getPlayerInjuryProneness(carrierRaw) : 9;
          const defTactics = nearestDef.side === 'home' ? this.homeTactics : this.awayTactics;
          const isHardTackleContext =
            defTactics.teamInstructions.pressing === 'Urgent' ||
            defTactics.teamInstructions.pressing === 'High' ||
            nearestDef.instructions.tackleHarder;
          const tackleRiskActive =
            carrier.stamina < 72 ||
            carrier.injurySeverity === 'NIGGLE' ||
            carrier.injurySeverity === 'KNOCK' ||
            carrierProne >= 12 ||
            isHardTackleContext;
          const gkTackleProt =
            carrier.position === 'GK' && this.isInsideOwnPenaltyBox(carrier.side, carrier.x, carrier.y)
              ? 0.45
              : 1.0;
          const staminaTackleRiskMult = clamp(0.88 + Math.max(0, 75 - carrier.stamina) * 0.012, 0.88, 1.42);
          if (tackleRiskActive) {
            const tackleChance =
              0.011 *
              clamp(carrierProne / 10, 0.55, 1.75) *
              staminaTackleRiskMult *
              (isHardTackleContext ? 1.2 : 1.0) *
              gkTackleProt;
            if (Math.random() < tackleChance) {
              this.inflictMatchInjury(carrier, 'TACKLE', false);
            }
          }
          return;
        }
      }
    }

    if (carrier.actionCooldown > 0) return;

    // Instant rebound tap-in reaction when picking up a loose GK parry / post rebound inside the box!
    if (
      carrier.position !== 'GK' &&
      (this.ball.recentReboundTimer ?? 0) > 0 &&
      distToGoal < 14.5 &&
      Math.abs(carrier.y - PITCH_H / 2) < 15
    ) {
      this.executeShot(
        carrier,
        distToGoal,
        nearestDef ? dist(carrier.x, carrier.y, nearestDef.x, nearestDef.y) : 6,
        false,
        false,
        'REBOUND_TAPIN',
      );
      return;
    }

    const philId = tactics.activePhilosophyId ?? 'positional_modern';
    const philProf = this.getPhilosophyTacticalProfile(philId);
    const tempoMult =
      (tactics.teamInstructions.tempo === 'Much Higher'
        ? 1.5
        : tactics.teamInstructions.tempo === 'Higher'
        ? 1.25
        : tactics.teamInstructions.tempo === 'Lower'
        ? 0.96
        : tactics.teamInstructions.tempo === 'Much Lower'
        ? 0.84
        : 1.0) * philProf.tempoMod;

    // Fluid, decisive pro-tempo cycle — attackers inside the box & pressed GKs react rapidly!
    // High Decisions speeds up calm release under pressure
    const decisionsTempoBoost = 1 + (carrier.decisions - 10) * 0.018;
    const nearestDefDist = nearestDef ? dist(carrier.x, carrier.y, nearestDef.x, nearestDef.y) : 99;
    const underPressure = nearestDefDist < 5.5;
    const gkFootPressed = carrier.position === 'GK' && !gkHandsNow && nearestDefDist < 7.2;
    const gkMustRelease = gkHandsNow && (this.ball.gkHoldTimer ?? 0) >= 2.4;
    if (gkHandsNow && (this.ball.gkHoldTimer ?? 0) < 0.85) return; // Calmly hold while strikers vacate box
    const inStrikeBox = carrier.position !== 'GK' && distToGoal < 16.5 && Math.abs(carrier.y - PITCH_H / 2) < 16.5;
    const inDangerZone = carrier.position !== 'GK' && distToGoal < 20.5;
    const baseRate = gkFootPressed
      ? 8.5
      : gkHandsNow
      ? 2.2
      : carrier.position === 'GK'
      ? 3.2
      : inStrikeBox
      ? 6.5
      : inDangerZone
      ? 4.6
      : underPressure
      ? 3.0
      : 2.35;
    const decisionTick = baseRate * tempoMult * decisionsTempoBoost * dt;
    if (!gkMustRelease && !gkFootPressed && Math.random() > decisionTick) return;

    // 1. Evaluate Shooting Opportunity (Clinical Box Striker Override + Open-Net Square Pass Check)
    const rb = ROLE_BEHAVIOR[carrier.role];
    const hasLongShotsTrait = carrier.traits.includes('LongRangeShots');
    const isWorkIntoBoxPhil =
      tactics.teamInstructions.workBallIntoBox ||
      philId === 'tiki_taka' ||
      philId === 'positional_modern' ||
      philId === 'filanesia';
    const maxShotRange =
      carrier.instructions.shootMore || hasLongShotsTrait
        ? 30.5
        : philId === 'route_one' || philId === 'box_transition_3421' || philId === 'garuda_counter' || philId === 'vertical_counter'
        ? 27.5
        : isWorkIntoBoxPhil
        ? 20.5
        : 26.0;
    const tightBylineAngle =
      Math.abs(carrier.x - attackGoalX) < 8.0 && Math.abs(carrier.y - PITCH_H / 2) > 13.0;
    const isAttackerPos =
      carrier.position === 'ST' ||
      carrier.position === 'AM' ||
      carrier.position === 'LW' ||
      carrier.position === 'RW' ||
      carrier.role === 'Inside Forward' ||
      carrier.role === 'Shadow Striker' ||
      carrier.role === 'Raumdeuter';
    const carrierGoalLineDist = Math.abs(carrier.x - attackGoalX);
    const defendersBetweenAndGoal =
      carrier.position !== 'GK' && distToGoal < 33 && !tightBylineAngle
        ? this.simPlayers.filter((o) => {
            if (o.side !== oppSide || o.redCard || o.position === 'GK') return false;
            const oGoalLineDist = Math.abs(o.x - attackGoalX);
            if (oGoalLineDist > carrierGoalLineDist + 0.8) return false;
            return pointToSegmentDist(o.x, o.y, carrier.x, carrier.y, attackGoalX, PITCH_H / 2) < 6.5;
          }).length
        : 99;
    const isClean1v1VsGk =
      isAttackerPos &&
      !tightBylineAngle &&
      distToGoal < 32 &&
      Math.abs(carrier.y - PITCH_H / 2) < 18 &&
      defendersBetweenAndGoal === 0;
    const is1v1VsLastDef =
      isAttackerPos &&
      !tightBylineAngle &&
      distToGoal < 28 &&
      Math.abs(carrier.y - PITCH_H / 2) < 17 &&
      defendersBetweenAndGoal <= 1;

    // Clean 1v1 breakaway outside finishing distance: ALWAYS drive forward straight at the keeper
    // instead of shooting wildly from far out or recycling backward/sideways!
    if (isClean1v1VsGk && distToGoal >= 16.0) {
      const oppGkNow = this.getDefendingGoalkeeper(oppSide);
      const gkRushingOut = oppGkNow ? Math.abs(oppGkNow.x - attackGoalX) > 7.5 : false;
      const chasingClose = nearestDefDist < 2.9;
      if ((gkRushingOut && distToGoal < 21.5) || (chasingClose && distToGoal < 19.5)) {
        this.executeShot(carrier, distToGoal, nearestDefDist);
        return;
      }
      carrier.actionCooldown = 0.16;
      return;
    }

    if (carrier.position !== 'GK' && (distToGoal < maxShotRange || isClean1v1VsGk) && !tightBylineAngle) {
      const oppGkNow = this.getDefendingGoalkeeper(oppSide);
      const gkLateralOffset = oppGkNow ? Math.abs(oppGkNow.y - PITCH_H / 2) : 4.5;
      const gkOffLine = oppGkNow ? Math.abs(oppGkNow.x - attackGoalX) > 6.5 : true;
      const isOpenGoal = distToGoal < 18.5 && (gkLateralOffset > 3.6 || (gkOffLine && distToGoal < 15.5));
      const isClear1v1OrUnmarked =
        (isClean1v1VsGk && distToGoal < 16.5) ||
        (distToGoal < 15.5 && Math.abs(carrier.y - PITCH_H / 2) < 13.5 && (nearestDefDist >= 2.3 || defendersBetweenAndGoal === 0));

      // Only pass across instead of shooting from a wide box angle to a clearly unmarked teammate closer to the open net!
      let squareTapIn: SimPlayer | null = null;
      if (!isOpenGoal && !isClean1v1VsGk && distToGoal > 8.5 && Math.abs(carrier.y - PITCH_H / 2) > 7.0) {
        const boxMates = this.simPlayers.filter(
          (tm) =>
            tm.side === carrier.side &&
            tm.id !== carrier.id &&
            !tm.redCard &&
            tm.position !== 'GK' &&
            Math.abs(tm.x - attackGoalX) < 10.5 &&
            Math.abs(tm.y - PITCH_H / 2) < 6.0 &&
            dist(carrier.x, carrier.y, tm.x, tm.y) > 4.5 &&
            dist(carrier.x, carrier.y, tm.x, tm.y) < 15,
        );
        for (const bm of boxMates) {
          const bmOpp = this.findNearestOutfield(oppSide, bm.x, bm.y);
          const bmSpace = bmOpp ? dist(bm.x, bm.y, bmOpp.x, bmOpp.y) : 10;
          const laneR = this.computePassingLaneRisk(carrier.x, carrier.y, bm.x, bm.y, oppSide);
          if (bmSpace > 3.8 && laneR < 2.0 && dist(bm.x, bm.y, attackGoalX, PITCH_H / 2) < distToGoal - 2.5) {
            squareTapIn = bm;
            break;
          }
        }
      }

      if (squareTapIn && Math.random() < 0.28) {
        this.executePass(carrier, squareTapIn, stats, 'SHORT');
        return;
      }

      // Clinical Box Striker Override: NEVER pass away a clear open goal or 1v1 inside the box!
      if (isOpenGoal || (isClear1v1OrUnmarked && distToGoal < 16.5)) {
        this.executeShot(carrier, distToGoal, nearestDefDist);
        return;
      }

      const anglePenalty = Math.abs(carrier.y - PITCH_H / 2) / 38;
      const philShotMod =
        philId === 'tiki_taka' && distToGoal > 17
          ? -0.06
          : (philId === 'vertical_counter' || philId === 'box_transition_3421' || philId === 'garuda_counter' || philId === 'gegenpress') && distToGoal < 22
          ? 0.10
          : 0;
      const strikerInstinct =
        carrier.position === 'ST' || carrier.role === 'Inside Forward' || carrier.role === 'Shadow Striker'
          ? 0.18
          : 0;
      const shootPropensity =
        (distToGoal < 15.5 ? 0.94 : distToGoal < 19.5 ? 0.74 : 0.22) +
        strikerInstinct +
        (isClear1v1OrUnmarked ? 0.22 : 0) +
        (is1v1VsLastDef && distToGoal < 18.5 ? 0.16 : 0) +
        (carrier.instructions.shootMore ? 0.16 : 0) +
        (hasLongShotsTrait ? 0.14 : 0) +
        rb.shootBonus * 0.22 +
        philShotMod -
        anglePenalty * 0.26;

      if (Math.random() < clamp(shootPropensity, 0.08, 0.98)) {
        this.executeShot(carrier, distToGoal, nearestDefDist);
        return;
      }
    }

    // 2. Continue Dribble / Context-Aware 1v1 Feint (Attributes, Pace, Crowding, Space, Position & Match Risk)
    const dribbleTraitBonus = carrier.traits.includes('RunsWithBallOften')
      ? 0.14
      : carrier.traits.includes('CutsInside')
      ? 0.08
      : 0;
    const philDribbleBonus =
      philId === 'inverted_wing_overload' || philId === 'nusantara_wings' || philId === 'total_football' || philId === 'wing_play'
        ? 0.10
        : philId === 'bielsaball'
        ? 0.06
        : 0;
    const posDribbleBias =
      carrier.position === 'LW' || carrier.position === 'RW'
        ? 0.08
        : carrier.position === 'AM' || carrier.position === 'ST'
        ? 0.04
        : carrier.position === 'CB' || carrier.position === 'DM'
        ? -0.07
        : 0;
    const inOwnDefThird = carrier.side === 'home' ? carrier.x < PITCH_W * 0.34 : carrier.x > PITCH_W * 0.66;
    const closeOppsForDribble = this.simPlayers.filter(
      (o) => o.side === oppSide && !o.redCard && dist(carrier.x, carrier.y, o.x, o.y) < 7.5,
    ).length;
    const crowdPenalty = closeOppsForDribble >= 3 ? -0.14 : closeOppsForDribble === 2 ? -0.06 : 0;
    const spaceBonus = nearestDefDist > 8.0 ? 0.06 : nearestDefDist > 4.5 ? 0.02 : -0.02;
    const dribbleChance = clamp(
      (carrier.instructions.dribbleMore ? 0.34 : 0.15) +
        dribbleTraitBonus +
        philDribbleBonus +
        posDribbleBias +
        (carrier.dribbling - 10) * 0.012 +
        (carrier.agility - 10) * 0.008 +
        (carrier.pace - 10) * 0.006 +
        crowdPenalty +
        spaceBonus -
        (inOwnDefThird ? 0.08 : 0),
      0.04,
      0.58,
    );
    // Allow 1v1 attackers even inside 20.5m to take on the last defender or carry toward goal instead of passing backward!
    const effectiveDribbleChance = is1v1VsLastDef ? Math.max(dribbleChance, 0.68) : dribbleChance;
    if (carrier.position !== 'GK' && (!inDangerZone || is1v1VsLastDef) && Math.random() < effectiveDribbleChance) {
      if (nearestDef && nearestDefDist < 6.2) {
        carrier.dribblesAttempted++;
        const atkDuel = carrier.dribbling * 0.48 + carrier.agility * 0.28 + carrier.pace * 0.24;
        const defDuel = nearestDef.tackling * 0.44 + nearestDef.agility * 0.28 + nearestDef.pace * 0.28;
        const crowdSuccessPen = closeOppsForDribble >= 3 ? 0.18 : closeOppsForDribble === 2 ? 0.08 : 0;
        const spaceSuccessBonus = clamp((nearestDefDist - 2.0) * 0.04, 0, 0.14);
        const dribbleSuccessProb = clamp(
          0.46 + (atkDuel - defDuel) * 0.032 + spaceSuccessBonus - crowdSuccessPen,
          0.14,
          0.84,
        );
        if (Math.random() < dribbleSuccessProb) {
          carrier.feintTimer = 0.45;
          carrier.dribblesCompleted++;
          const carryProg = carrier.side === 'home' ? carrier.x / PITCH_W : (PITCH_W - carrier.x) / PITCH_W;
          if (carryProg >= 0.30) {
            carrier.progressiveCarries++;
            if (carrier.side === 'home') this.homeProgressiveCarries++;
            else this.awayProgressiveCarries++;
          }
          if (nearestDef.side === 'home') this.homePressAttempts++;
          else this.awayPressAttempts++;
          this.pitchEffects.push({
            kind: 'DRIBBLE_FEINT',
            x: carrier.x,
            y: carrier.y,
            angle: carrier.facing,
            timer: 0.45,
            maxTimer: 0.45,
            color: carrier.side === 'home' ? '#10B981' : '#38BDF8',
          });
        } else if (nearestDefDist < 3.4 && nearestDef.actionCooldown <= 0 && Math.random() < 0.22) {
          // Failed tight-quarters take-on results in a real dispossession
          const defStats = oppSide === 'home' ? this.homeStats : this.awayStats;
          nearestDef.tacklesWon++;
          defStats.tacklesWon++;
          carrier.turnoversLost++;
          this.ball.prevTouchPlayerId = this.ball.lastTouchPlayerId;
          this.ball.prevTouchClubId = this.ball.lastTouchClubId;
          this.ball.ownerId = nearestDef.id;
          this.ball.lastTouchPlayerId = nearestDef.id;
          this.ball.lastTouchClubId = nearestDef.clubId;
          this.ball.turnoverProtectionTimer = 0.45;
          nearestDef.actionCooldown = 0.24;
          carrier.actionCooldown = 0.65;
          return;
        }
      }
      if (!underPressure || carrier.feintTimer > 0 || is1v1VsLastDef) {
        carrier.actionCooldown = is1v1VsLastDef ? 0.22 : 0.26;
        return;
      }
    }

    // 3. Intelligent Multi-Type Pass Evaluation (3-Phase Attack Focus, GK Distribution, Role Risk, Crosses)
    const teammates = this.simPlayers.filter((t) => t.side === carrier.side && t.id !== carrier.id && !t.redCard);
    const ti = tactics.teamInstructions;
    const directness = ti.directness;
    const dir = carrier.side === 'home' ? 1 : -1;
    const carrierNearByline = Math.abs(carrier.x - attackGoalX) < 18 && Math.abs(carrier.y - PITCH_H / 2) > 16;
    const carrierInCrossChannel = Math.abs(carrier.x - attackGoalX) < 34 && Math.abs(carrier.y - PITCH_H / 2) > 17;

    // Count defenders crowding carrier's flank (triggers Switch of Play)
    const nearbyOpps = this.simPlayers.filter(
      (o) => o.side === oppSide && !o.redCard && dist(carrier.x, carrier.y, o.x, o.y) < 15,
    ).length;

    const visionNorm = clamp((carrier.vision - 10) / 10, -0.6, 1.0);
    const decisionsNorm = clamp((carrier.decisions - 10) / 10, -0.6, 1.0);
    const composureNorm = clamp((carrier.composure - 10) / 10, -0.6, 1.0);
    // Controlled evaluation variance inversely proportional to Decisions + Composure (non-robotic, still skill-faithful)
    const evalNoiseSpread = clamp(
      (1.85 - (decisionsNorm * 0.55 + composureNorm * 0.45) * 1.15) * (underPressure ? 1.25 : 1.0),
      0.35,
      3.1,
    );
    // Role-aware tendency & defensive line hoisted once per pass evaluation
    const inOwnHalf = carrier.side === 'home' ? carrier.x < PITCH_W * 0.5 : carrier.x > PITCH_W * 0.5;
    const securityBias =
      (carrier.position === 'CB' || carrier.position === 'DM' || inOwnHalf ? 0.28 : 0) +
      decisionsNorm * 0.35 -
      (underPressure && composureNorm < 0 ? 0.25 : 0);
    const progressiveWeight =
      (directness === 'More Direct' || carrier.role === 'No-Nonsense Centre-Back' ? 0.80 : 0.54) +
      visionNorm * 0.14;
    const oppLineForPass = this.computeSecondLastDefenderX(oppSide);

    let bestTarget: SimPlayer | null = null;
    let bestPassType: 'SHORT' | 'THROUGH' | 'SWITCH' | 'CROSS' = 'SHORT';
    let bestScore = -999;

    for (const tm of teammates) {
      const d = dist(carrier.x, carrier.y, tm.x, tm.y);
      const isLongGk = carrier.position === 'GK' && ti.gkDistribution === 'LongToTarget';
      const maxRange =
        isLongGk
          ? 74
          : carrier.role === 'No-Nonsense Centre-Back'
          ? 64
          : directness === 'More Direct'
          ? 58
          : directness === 'Shorter'
          ? 32
          : 46;
      if (d < 4 || d > maxRange) continue;
      if (carrier.position === 'GK' && ti.gkDistribution === 'ShortToDefenders' && d > 34) continue;
      if (carrier.position === 'GK' && ti.playOutFromBack && ti.gkDistribution !== 'LongToTarget' && d > 38) continue;

      const forwardGain = (tm.x - carrier.x) * dir;
      const lateralSpan = Math.abs(tm.y - carrier.y);
      const nearestOppToTarget = this.findNearestOutfield(oppSide, tm.x, tm.y);
      const targetSpace = nearestOppToTarget ? Math.min(16, dist(tm.x, tm.y, nearestOppToTarget.x, nearestOppToTarget.y)) : 14;
      const laneRisk = this.computePassingLaneRisk(carrier.x, carrier.y, tm.x, tm.y, oppSide);
      const riskTolerance = (carrier.instructions.takeMoreRisks ? 0.45 : 0) + (ti.beMoreExpressive ? 0.25 : 0);

      const passEvalVariance = (Math.random() - 0.5) * 2 * evalNoiseSpread;

      let passType: 'SHORT' | 'THROUGH' | 'SWITCH' | 'CROSS' = 'SHORT';
      let score =
        targetSpace * (1.42 + visionNorm * 0.16) -
        laneRisk * Math.max(0.42, 1.0 + securityBias - riskTolerance * 0.5) +
        forwardGain * progressiveWeight +
        passEvalVariance;

      // Phase 2: Adaptive Goalkeeper Distribution Reasoning (never pass short into pressing strikers!)
      if (carrier.position === 'GK') {
        score -= laneRisk * 1.35;
        if (d < 28 && nearestOppToTarget && dist(tm.x, tm.y, nearestOppToTarget.x, nearestOppToTarget.y) < 6.8) {
          score -= 26;
        }
        const highPressNearBox = this.simPlayers.filter(
          (o) => o.side === oppSide && !o.redCard && Math.abs(o.x - carrier.x) < 25,
        ).length;
        if (ti.gkDistribution === 'LongToTarget' && (tm.position === 'ST' || tm.role === 'Target Forward' || tm.role === 'Wide Target Forward' || d > 36)) {
          score += 26;
          passType = 'SWITCH';
        } else if (highPressNearBox >= 3 && d < 26) {
          // Adaptive safety: heavy press -> avoid short box passes, prefer lofted clearance upfield!
          score -= 20;
        } else if (ti.gkDistribution === 'ShortToDefenders' && (tm.position === 'CB' || tm.position === 'DM') && targetSpace >= 6.5) {
          score += 15;
        } else if (ti.gkDistribution === 'RollToFlanks' && (tm.position === 'LB' || tm.position === 'RB') && targetSpace >= 6.5) {
          score += 18;
        } else if (d > 30 && (gkHandsNow || gkFootPressed || highPressNearBox >= 2)) {
          // Clean lofted drop-kick / punt over the pressing line when short lanes are screened
          score += 16;
          passType = 'SWITCH';
        }
      }

      // Modern Progressive Ball Circulation & Counter-Attack Acceleration
      if (carrier.position !== 'GK') {
        // Anti-Ping-Pong: penalize mindless return pass straight back to the player who just passed to us when unpressed
        if (this.ball.prevTouchPlayerId === tm.id && !underPressure && forwardGain < 2) {
          score -= 13;
        }
        // Inside final third: strongly discourage backward/sideways resets for strikers & 1v1 attackers
        if (is1v1VsLastDef && !carrierNearByline) {
          if (forwardGain < -1.5) score -= 55;
          else if (forwardGain < 2.0) score -= 36;
        } else if (isAttackerPos && distToGoal < 25 && !carrierNearByline) {
          if (forwardGain < -2.0) score -= 28;
          else if (forwardGain < 1.5 && lateralSpan > 6) score -= 12;
        } else if (distToGoal < 19 && forwardGain < -3.5 && nearbyOpps < 2) {
          score -= 18;
        }
        // Progressive line-breaking pass bonus when passing cleanly forward through midfield space
        if (forwardGain >= 8 && forwardGain <= 26 && laneRisk < 3.5 && targetSpace >= 4.5) {
          score += 7.5;
        }
        // Explosive Counter-Attack Transition window (first 5.2s after winning possession!)
        if (this.transitionTimer < 5.2 && forwardGain > 10 && (tm.position === 'ST' || tm.position === 'LW' || tm.position === 'RW' || tm.intent === 'RUN_IN_BEHIND')) {
          score += 13;
          passType = 'THROUGH';
        }
      }

      // Phase 1: Attack Focus Corridor Weighting (Left / Right / BothFlanks / Center)
      const tmIsLeft = carrier.side === 'home' ? tm.y < PITCH_H * 0.34 : tm.y > PITCH_H * 0.66;
      const tmIsRight = carrier.side === 'home' ? tm.y > PITCH_H * 0.66 : tm.y < PITCH_H * 0.34;
      const tmIsCenter = Math.abs(tm.y - PITCH_H / 2) < PITCH_H * 0.24;
      if (ti.attackFocus === 'Left' && tmIsLeft) score += 9;
      else if (ti.attackFocus === 'Right' && tmIsRight) score += 9;
      else if (ti.attackFocus === 'BothFlanks' && (tmIsLeft || tmIsRight)) score += 8.5;
      else if (ti.attackFocus === 'Center' && tmIsCenter) score += 8.5;

      // Philosophy-integrated passing patterns across all 12 tactical systems
      if (philId === 'tiki_taka' || philId === 'positional_modern' || philId === 'filanesia') {
        if (d < 19) score += 7.5;
        if (tm.intent === 'SUPPORT_TRIANGLE') score += 6.0;
      } else if (philId === 'positional_play') {
        if (Math.abs(tm.y - PITCH_H / 2) >= 9 && Math.abs(tm.y - PITCH_H / 2) <= 21) score += 6.5;
      } else if (philId === 'route_one' || philId === 'low_block') {
        if ((tm.position === 'ST' || tm.role === 'Target Forward' || tm.role === 'Wide Target Forward') && forwardGain > 14) {
          score += 15;
          passType = 'SWITCH';
        }
      } else if (philId === 'vertical_counter' || philId === 'box_transition_3421' || philId === 'garuda_counter') {
        if (forwardGain > 10 && (tm.intent === 'RUN_IN_BEHIND' || tm.position === 'ST' || tm.position === 'LW' || tm.position === 'RW')) {
          score += 12;
          passType = 'THROUGH';
        }
      } else if (philId === 'wing_play' || philId === 'inverted_wing_overload' || philId === 'nusantara_wings') {
        if (Math.abs(tm.y - PITCH_H / 2) > 19) score += 7.5;
      }

      // Modern Byline Cut-Back to Penalty Spot / Late Runners or Curled Early Cross!
      const tmInCutbackZone =
        Math.abs(tm.x - attackGoalX) >= 7.5 &&
        Math.abs(tm.x - attackGoalX) <= 17.5 &&
        Math.abs(tm.y - PITCH_H / 2) < 12;
      const allowCross =
        (carrierNearByline && !carrier.instructions.crossEarly) ||
        (carrier.instructions.crossFromByline && carrierNearByline) ||
        (carrier.instructions.crossEarly && carrierInCrossChannel) ||
        ((philId === 'wing_play' || philId === 'inverted_wing_overload' || philId === 'nusantara_wings') && carrierInCrossChannel);
      if (carrierNearByline && tmInCutbackZone) {
        passType = 'SHORT';
        const lateRunnerBonus =
          tm.traits.includes('ArrivesLateInBox') ||
          tm.role === 'Shadow Striker' ||
          tm.role === 'Mezzala' ||
          tm.position === 'ST' ||
          tm.position === 'AM'
            ? 10
            : 4;
        score += 26 + lateRunnerBonus + (carrier.vision - 10) * 0.6;
      } else if (allowCross && Math.abs(tm.x - attackGoalX) < 20 && Math.abs(tm.y - PITCH_H / 2) < 16) {
        passType = 'CROSS';
        const aerialBonus =
          (tm.role === 'Target Forward' || tm.role === 'Wide Target Forward' || tm.position === 'ST' ? 7 : 0) +
          (philId === 'wing_play' || philId === 'inverted_wing_overload' || philId === 'nusantara_wings' ? 6 : 0);
        score += 20 + aerialBonus + (carrier.crossing - 10) * 0.7;
      }
      // Wall-Pass / One-Two Return Combination: strongly reward teammates actively sprinting off a give-and-go!
      if (tm.oneTwoTimer > 0 && forwardGain > 2.5 && laneRisk < 7.5 && d < 24) {
        passType = forwardGain > 7 ? 'THROUGH' : 'SHORT';
        score += 18 + (carrier.vision - 10) * 0.7;
      }
      // Patient Build-Up Recycling: disabled for attackers in 1v1 or inside 26m so strikers stay direct & aggressive!
      if (
        !is1v1VsLastDef &&
        !(isAttackerPos && distToGoal < 26) &&
        (directness === 'Shorter' || philId === 'tiki_taka' || philId === 'positional_modern' || philId === 'positional_play' || philId === 'filanesia') &&
        laneRisk < 1.8 &&
        targetSpace >= 6.0 &&
        d >= 6 &&
        d <= 22 &&
        tm.position !== 'GK'
      ) {
        score += 10.5;
      }
      // Leading Through-Ball to runner sprinting in behind / overlapping (boosted by Take More Risks, Playmakers & Tactical Matchups)!
      else if (
        (tm.intent === 'RUN_IN_BEHIND' || tm.intent === 'OVERLAP' || tm.intent === 'BOX_CRASH') &&
        forwardGain > 6 &&
        carrier.vision >= 9
      ) {
        const passSynergy = carrier.side === 'home' ? this.homeSynergy : this.awaySynergy;
        const defTeamSynergy = oppSide === 'home' ? this.homeSynergy : this.awaySynergy;
        const slowCbExploitScore = (defTeamSynergy?.slowCbHighLineRiskBonus ?? 0) > 0 && tm.pace >= 15 ? 8.5 : 0;
        const counterSpineScore = (passSynergy?.counterSpineThroughBallBonus ?? 0) > 0 ? 5.5 : 0;
        const lastShoulderLowBlockPenalty =
          tm.role === 'Last Shoulder' && (passSynergy?.lastShoulderSpaceModifier ?? 0) < 0 ? -7.0 : 0;
        passType = 'THROUGH';
        const laneVisionGrace =
          Math.max(0, carrier.vision - 10) * 0.6 +
          (carrier.traits.includes('KillerThroughBalls') ? 3 : 0);
        const throughLaneFactor = clamp(1 - Math.max(0, laneRisk - laneVisionGrace) / 22, 0.18, 1.0);
        const rawThroughBonus =
          17 +
          (carrier.vision - 10) * 0.9 +
          rb.passRiskBonus * 11 +
          (carrier.role === 'Wide Playmaker' ? 8 : 0) +
          (carrier.traits.includes('KillerThroughBalls') ? 10 : 0) +
          (carrier.instructions.takeMoreRisks ? 8 : 0) +
          (ti.beMoreExpressive ? 5 : 0) +
          slowCbExploitScore +
          counterSpineScore +
          lastShoulderLowBlockPenalty +
          (philId === 'vertical_counter' || philId === 'box_transition_3421' || philId === 'garuda_counter' || philId === 'positional_play' ? 6 : 0);
        score += rawThroughBonus * throughLaneFactor;
      }
      // Switch of Play to open weak-side winger/wing-back when pressed!
      else if (nearbyOpps >= 2 && lateralSpan > 26 && targetSpace > 8.5 && carrier.passing >= 10) {
        passType = 'SWITCH';
        score +=
          16 +
          (carrier.passing - 10) * 0.7 +
          (carrier.role === 'Wide Playmaker' ? 5 : 0) +
          (carrier.traits.includes('DictatesTempo') ? 5 : 0) +
          (philId === 'positional_play' || philId === 'wing_play' ? 5 : 0);
      }
      // Support Triangle preference for short/build-up circulation (suppressed when striker is in 1v1 or attacking the box)
      else if (
        !is1v1VsLastDef &&
        !(isAttackerPos && distToGoal < 24) &&
        (tm.intent === 'SUPPORT_TRIANGLE' || tm.intent === 'DROP_DEEP')
      ) {
        score +=
          (directness === 'Shorter' || philId === 'tiki_taka' || philId === 'positional_modern' || philId === 'filanesia' ? 9 : 4) +
          (carrier.traits.includes('DictatesTempo') ? 4 : 0);
      }

      // Tactical Partnership Link Bonus: linked teammates actively seek each other in build-up & attacking combinations
      const activePairLink = this.getPairLinkStrength(carrier.side, carrier.id, tm.id);
      if (activePairLink) {
        score +=
          activePairLink.strength === 'STRONG'
            ? 7.5
            : activePairLink.strength === 'GOOD'
            ? 4.5
            : 1.8;
        if (
          passType === 'THROUGH' &&
          (activePairLink.category === 'ATTACKING' ||
            activePairLink.category === 'FLANK' ||
            activePairLink.category === 'MIDFIELD')
        ) {
          score += activePairLink.strength === 'STRONG' ? 4.5 : activePairLink.strength === 'GOOD' ? 2.5 : 1.0;
        }
      }

      // Realistic offside-line awareness: passers strongly avoid teammates standing clearly offside
      const tmInAttHalf = carrier.side === 'home' ? tm.x > PITCH_W * 0.505 : tm.x < PITCH_W * 0.495;
      const tmAheadOfBall = (tm.x - carrier.x) * dir > 0.25;
      const tmOffMargin = carrier.side === 'home' ? tm.x - oppLineForPass : oppLineForPass - tm.x;
      if (tmInAttHalf && tmAheadOfBall && tmOffMargin > 0.35) {
        score -= 34 + Math.max(0, carrier.vision - 8) * 1.8;
      }

      // Anti-ping-pong GK backpass hysteresis: prevent endless CB <-> GK loop under light pressure
      if (tm.position === 'GK') {
        score -= this.backpassHysteresisTimer > 0 && !underPressure ? 48 : 24;
      }
      // Single passing evaluation noise source (passEvalVariance) already applied above.

      if (score > bestScore) {
        bestScore = score;
        bestTarget = tm;
        bestPassType = passType;
      }
    }

    // Safety Fallback for GK: if all short outlets are screened by opposing forwards, launch a clean lofted punt upfield!
    if (carrier.position === 'GK' && (!bestTarget || bestScore < 4)) {
      const longOutlet = [...teammates]
        .filter((tm) => dist(carrier.x, carrier.y, tm.x, tm.y) >= 26)
        .sort((a, b) => (b.x - carrier.x) * dir - (a.x - carrier.x) * dir)[0];
      if (longOutlet) {
        bestTarget = longOutlet;
        bestPassType = 'SWITCH';
      }
    }

    if (bestTarget) {
      // Final hard guard: never let a striker in a 1v1 dump the ball backward or sideways unless crossing from the byline!
      const bestForwardGain = (bestTarget.x - carrier.x) * dir;
      if (
        is1v1VsLastDef &&
        !carrierNearByline &&
        bestPassType !== 'CROSS' &&
        bestForwardGain < 2.0
      ) {
        if (distToGoal < 19.5) {
          this.executeShot(carrier, distToGoal, nearestDefDist);
        } else {
          carrier.actionCooldown = 0.2;
        }
        return;
      }
      if (carrier.position === 'GK') {
        this.backpassHysteresisTimer = 3.2;
      }
      this.executePass(carrier, bestTarget, stats, bestPassType);
    } else {
      carrier.actionCooldown = 0.38;
    }
  }

  private issueYellowCard(offender: SimPlayer, victimName?: string) {
    offender.yellowCardsCount += 1;
    offender.yellowCard = true;
    if (this.getMinute() <= 45) {
      offender.firstHalfYellow = true;
    }
    this.highlightHoldTimer = Math.max(this.highlightHoldTimer, offender.yellowCardsCount >= 2 ? 2.6 : 1.9);
    if (offender.yellowCardsCount >= 2) {
      offender.redCard = true;
      offender.rating = Math.max(4.0, offender.rating - 1.1);
      this.officials.referee.cardPopup = {
        type: 'RED',
        playerId: offender.id,
        playerName: offender.name.split(' ').slice(-1)[0],
        x: offender.x,
        y: offender.y,
        timer: 1.85,
      };
      this.pushEvent({
        type: 'RedCard',
        clubId: offender.clubId,
        playerId: offender.id,
        textId: `KARTU MERAH (Kuning ke-2)! ${offender.name} harus meninggalkan lapangan lebih cepat.`,
        textEn: `SECOND YELLOW & RED CARD! ${offender.name} is sent off!`,
      });
      this.handlePlayerSentOff(offender);
    } else {
      offender.rating = Math.max(4.5, offender.rating - 0.3);
      this.officials.referee.cardPopup = {
        type: 'YELLOW',
        playerId: offender.id,
        playerName: offender.name.split(' ').slice(-1)[0],
        x: offender.x,
        y: offender.y,
        timer: 1.55,
      };
      this.pushEvent({
        type: 'YellowCard',
        clubId: offender.clubId,
        playerId: offender.id,
        textId: victimName
          ? `Kartu kuning untuk ${offender.name} akibat tekel keras terhadap ${victimName}.`
          : `Kartu kuning susulan untuk ${offender.name} usai advantage selesai.`,
        textEn: victimName
          ? `Yellow card for ${offender.name} after a late challenge on ${victimName}.`
          : `Delayed yellow card shown to ${offender.name} after advantage played.`,
      });
    }
  }

  /**
   * Immediately purges a red-carded player from ball ownership, pressing/set-piece duties,
   * moves them off-pitch, and triggers AI tactical rebalancing if an AI player was sent off.
   */
  private handlePlayerSentOff(offender: SimPlayer): void {
    if (this.ball.ownerId === offender.id) {
      this.ball.ownerId = null;
      this.ball.gkInHands = false;
      this.ball.gkHoldTimer = 0;
    }
    if (this.ball.passTargetId === offender.id) {
      this.ball.passTargetId = null;
    }
    if (this.setPieceTakerId === offender.id) {
      this.setPieceTakerId = null;
    }
    if (this.primaryPresserId[offender.side] === offender.id) {
      this.primaryPresserId[offender.side] = null;
    }
    if (this.coverDefenderId[offender.side] === offender.id) {
      this.coverDefenderId[offender.side] = null;
    }
    offender.vx = 0;
    offender.vy = 0;
    offender.y = -6;
    offender.targetY = -6;

    if (offender.side !== this.userSide) {
      this.rebalanceAiAfterRedCard(offender.side, offender);
    }

    this.refreshTacticalLinks(offender.side);
    this.updateDefensiveAssignments();
  }

  private pickAttackingSacrificeForRedCard(side: 'home' | 'away', excludePos?: Position): SimPlayer | null {
    const active = this.simPlayers.filter(
      (p) => p.side === side && !p.redCard && p.position !== 'GK' && p.position !== excludePos,
    );
    if (active.length === 0) return null;

    const priority: Position[][] = [['AM'], ['LW', 'RW'], ['ST'], ['CM'], ['DM'], ['LB', 'RB'], ['CB']];
    for (const group of priority) {
      const matches = active.filter((p) => group.includes(p.position));
      if (matches.length > 0) {
        // Sacrifice the most attack-minded / lowest-tackling player in the highest priority group
        matches.sort((a, b) => a.tackling - b.tackling || a.stamina - b.stamina);
        return matches[0];
      }
    }
    return active[0];
  }

  /**
   * Automatically rebalances an AI team after a red card:
   * - If GK is sent off: sacrifices an attacking midfielder/winger (AM/LW/RW, fallback ST/CM) to bring on a reserve GK,
   *   or converts that player into an emergency GK if no bench GK / sub window is available.
   * - If CB is sent off (or < 2 active CBs remain): sacrifices an AM/winger to bring on a bench CB or drops them into the vacated CB anchor.
   * - Tightens team instructions for 10-man compactness.
   */
  private rebalanceAiAfterRedCard(side: 'home' | 'away', sentOff: SimPlayer): void {
    const club = side === 'home' ? this.homeClub : this.awayClub;
    const tactics = side === 'home' ? this.homeTactics : this.awayTactics;
    const bench = side === 'home' ? this.homeBenchIds : this.awayBenchIds;
    const activeTeam = this.simPlayers.filter((p) => p.side === side && !p.redCard);

    const assignRoleInPlace = (
      pl: SimPlayer,
      pos: 'GK' | 'CB',
      role: PlayerRole,
      baseX: number,
      baseY: number,
    ) => {
      pl.position = pos;
      pl.role = role;
      pl.duty = 'Defend';
      pl.baseX = baseX;
      pl.baseY = baseY;
      this.applyLivePositionalScaling(pl, pos);
      const slot = tactics.slots[pl.slotIndex];
      if (slot) {
        slot.position = pos;
        slot.role = role;
        slot.duty = 'Defend';
        slot.x = baseX;
        slot.y = baseY;
      }
    };

    const hasActiveGk = activeTeam.some((p) => p.position === 'GK');
    if (sentOff.position === 'GK' || !hasActiveGk) {
      const sacrifice = this.pickAttackingSacrificeForRedCard(side);
      if (sacrifice) {
        const benchGkId = bench.find((id) => this.allPlayers[id]?.position === 'GK');
        let subbedGk = false;
        if (benchGkId) {
          const slot = tactics.slots[sacrifice.slotIndex];
          const prevSlot = slot ? { ...slot } : null;
          if (slot) {
            slot.position = 'GK';
            slot.role = 'Goalkeeper';
            slot.duty = 'Defend';
            slot.x = 50;
            slot.y = 6;
          }
          subbedGk = this.makeSubstitution(side, sacrifice.id, benchGkId);
          if (subbedGk) {
            const newGk = this.simPlayers.find((p) => p.side === side && p.id === benchGkId);
            if (newGk) {
              newGk.x = side === 'home' ? 5.5 : PITCH_W - 5.5;
              newGk.y = PITCH_H / 2;
              newGk.targetX = newGk.x;
              newGk.targetY = newGk.y;
            }
            this.pushEvent({
              type: 'Tactic',
              clubId: club.id,
              textId: `Penyesuaian 10 Pemain ${club.shortName}: ${sacrifice.name} ditarik keluar agar kiper cadangan mengisi gawang.`,
              textEn: `${club.shortName} 10-man reshape: ${sacrifice.name} sacrificed to bring on a reserve goalkeeper.`,
            });
          } else if (slot && prevSlot) {
            Object.assign(slot, prevSlot);
          }
        }
        if (!subbedGk) {
          assignRoleInPlace(sacrifice, 'GK', 'Goalkeeper', 50, 6);
          sacrifice.targetX = side === 'home' ? 5.5 : PITCH_W - 5.5;
          sacrifice.targetY = PITCH_H / 2;
          this.pushEvent({
            type: 'Tactic',
            clubId: club.id,
            textId: `Darurat Kiper ${club.shortName}: ${sacrifice.name} mengenakan sarung tangan menjaga gawang!`,
            textEn: `${club.shortName} emergency GK: ${sacrifice.name} goes in goal after the red card!`,
          });
        }
      }
    } else {
      const activeCbs = activeTeam.filter((p) => p.position === 'CB');
      if (sentOff.position === 'CB' || activeCbs.length < 2) {
        const sacrifice = this.pickAttackingSacrificeForRedCard(side, 'CB');
        if (sacrifice) {
          const targetBaseX = sentOff.position === 'CB' ? sentOff.baseX : activeCbs.length === 1 && activeCbs[0].baseX > 50 ? 37 : 63;
          const targetBaseY = sentOff.position === 'CB' ? sentOff.baseY : 20;
          const benchCbId = bench.find((id) => this.allPlayers[id]?.position === 'CB');
          let subbedCb = false;

          if (benchCbId) {
            const slot = tactics.slots[sacrifice.slotIndex];
            const prevSlot = slot ? { ...slot } : null;
            if (slot) {
              slot.position = 'CB';
              slot.role = 'Central Defender';
              slot.duty = 'Defend';
              slot.x = targetBaseX;
              slot.y = targetBaseY;
            }
            subbedCb = this.makeSubstitution(side, sacrifice.id, benchCbId);
            if (subbedCb) {
              this.pushEvent({
                type: 'Tactic',
                clubId: club.id,
                textId: `Penyesuaian 10 Pemain ${club.shortName}: ${sacrifice.name} dikorbankan untuk memasukkan bek tengah baru.`,
                textEn: `${club.shortName} 10-man reshape: ${sacrifice.name} sacrificed to bring on a fresh center-back.`,
              });
            } else if (slot && prevSlot) {
              Object.assign(slot, prevSlot);
            }
          }

          if (!subbedCb) {
            assignRoleInPlace(sacrifice, 'CB', 'Central Defender', targetBaseX, targetBaseY);
            this.pushEvent({
              type: 'Tactic',
              clubId: club.id,
              textId: `Penyesuaian 10 Pemain ${club.shortName}: ${sacrifice.name} turun mengisi pos bek tengah yang kosong.`,
              textEn: `${club.shortName} 10-man reshape: ${sacrifice.name} drops back to cover the vacated center-back slot.`,
            });
          }
        }
      }
    }

    // Tighten AI defensive shape for 10-man survival
    const ti = tactics.teamInstructions;
    if (ti.mentality === 'Attacking' || ti.mentality === 'Positive') {
      ti.mentality = 'Balanced';
    } else if (ti.mentality === 'Balanced') {
      ti.mentality = 'Defensive';
    }
    if (ti.defensiveLine === 'High') {
      ti.defensiveLine = 'Standard';
    } else {
      ti.defensiveLine = 'Low';
    }
    ti.pressing = 'Low';
    ti.defensiveCompactness = 'Compact';
    ti.regroup = true;
    ti.counterPress = false;
    ti.transitionBehavior = 'ImmediateRegroup';
  }

  private executePass(
    carrier: SimPlayer,
    target: SimPlayer,
    stats: MatchTeamStats,
    passType: 'SHORT' | 'THROUGH' | 'SWITCH' | 'CROSS',
  ) {
    const fromGkHands = this.isGkHoldingInHands(carrier);
    const fromGkFoot = carrier.position === 'GK' && !fromGkHands;
    this.ball.gkInHands = false;
    this.ball.gkHoldTimer = 0;

    // Track deliberate foot backpass to GK for FIFA Backpass Rule
    this.lastPassWasDeliberateFoot = carrier.position !== 'GK' && target.position === 'GK';
    const dir = carrier.side === 'home' ? 1 : -1;
    const forwardGain = (target.x - carrier.x) * dir;

    carrier.passesAttempted++;
    stats.passesAttempted++;

    const inOppZone = carrier.side === 'home' ? carrier.x < PITCH_W * 0.6 : carrier.x > PITCH_W * 0.4;
    if (inOppZone) {
      if (carrier.side === 'home') this.awayOppPassesInDef++;
      else this.homeOppPassesInDef++;
    }

    if (forwardGain >= 10) {
      stats.progressivePasses++;
      carrier.progressivePasses++;
    }
    const targetInAttThird =
      (carrier.side === 'home' && target.x >= PITCH_W * 0.66) ||
      (carrier.side === 'away' && target.x <= PITCH_W * 0.34);
    if (targetInAttThird) {
      if (carrier.side === 'home') this.homeFinalThirdPasses++;
      else this.awayFinalThirdPasses++;
    }
    const enteredFinalThird =
      (carrier.side === 'home' && carrier.x < PITCH_W * 0.66 && target.x >= PITCH_W * 0.66) ||
      (carrier.side === 'away' && carrier.x > PITCH_W * 0.34 && target.x <= PITCH_W * 0.34);
    if (enteredFinalThird) stats.finalThirdEntries++;

    // Trigger One-Two (Give-and-Go) sprint on passer when passing forward in progression!
    const carrierTactics = carrier.side === 'home' ? this.homeTactics : this.awayTactics;
    const carrierPhil = carrierTactics.activePhilosophyId ?? 'positional_modern';
    const pairLinkForPass = this.getPairLinkStrength(carrier.side, carrier.id, target.id);
    const linkOneTwoBoost =
      pairLinkForPass?.strength === 'STRONG'
        ? 0.14
        : pairLinkForPass?.strength === 'GOOD'
        ? 0.08
        : 0;
    const oneTwoProb =
      (carrierPhil === 'tiki_taka' ||
      carrierPhil === 'positional_modern' ||
      carrierPhil === 'filanesia' ||
      carrierPhil === 'inverted_wing_overload' ||
      carrierPhil === 'nusantara_wings' ||
      carrierPhil === 'total_football'
        ? 0.54
        : 0.34) + linkOneTwoBoost;
    if (
      passType === 'SHORT' &&
      forwardGain > 3 &&
      carrier.position !== 'GK' &&
      carrier.position !== 'CB' &&
      !carrier.instructions.holdPosition &&
      Math.random() < oneTwoProb
    ) {
      carrier.oneTwoTimer = 2.4;
    }

    // Playmaker Vision Scan Pulse animation on incisive Through-Balls & Switches of Play!
    const isPlaymakerRole =
      carrier.role === 'Deep-Lying Playmaker' ||
      carrier.role === 'Regista' ||
      carrier.role === 'Advanced Playmaker' ||
      carrier.role === 'Wide Playmaker' ||
      carrier.role === 'Enganche' ||
      carrier.vision >= 14;
    if ((passType === 'THROUGH' || passType === 'SWITCH') && isPlaymakerRole) {
      carrier.visionPulseTimer = 0.58;
      this.pitchEffects.push({
        kind: 'VISION_PULSE',
        x: carrier.x,
        y: carrier.y,
        angle: Math.atan2(target.y - carrier.y, target.x - carrier.x),
        timer: 0.58,
        maxTimer: 0.58,
        color: passType === 'THROUGH' ? '#10B981' : '#38BDF8',
      });
    }

    const d = dist(carrier.x, carrier.y, target.x, target.y);
    const passBucket: 'short' | 'medium' | 'long' = d < 14 ? 'short' : d <= 30 ? 'medium' : 'long';
    const passDistTracker = carrier.side === 'home' ? this.homePassDist : this.awayPassDist;
    if (passBucket === 'short') passDistTracker.shortAttempted++;
    else if (passBucket === 'medium') passDistTracker.mediumAttempted++;
    else passDistTracker.longAttempted++;
    const passSpeed =
      passType === 'THROUGH'
        ? clamp(20 + d * 0.42, 20, 34)
        : passType === 'SWITCH'
        ? clamp(24 + d * 0.32, 25, 36)
        : clamp(16.5 + d * 0.36, 17, 31);

    const flightTime = d / passSpeed;
    const teamLinkSummary = carrier.side === 'home' ? this.homeLinkSummary : this.awayLinkSummary;
    const pairPrecisionMult =
      pairLinkForPass?.strength === 'STRONG'
        ? 0.8
        : pairLinkForPass?.strength === 'GOOD'
        ? 0.88
        : pairLinkForPass?.strength === 'DEVELOPING'
        ? 0.95
        : 1.0;
    const famScore = clamp(carrierTactics.familiarity ?? 70, 20, 100);
    const teamCohesion = carrier.side === 'home' ? this.homeTeamCohesion : this.awayTeamCohesion;
    const roleFitScore = clamp(carrier.roleFitAtKickoff ?? 70, 35, 100);
    // Lightweight, strictly bounded Tactical Familiarity + Role Fit + Team Cohesion composite (0.90..1.12)
    // Cohesive systems gain crisper passing & composure without destabilizing 2D movement physics
    const systemComposite = famScore * 0.38 + teamCohesion * 0.37 + roleFitScore * 0.25;
    const systemErrorMult = clamp(1.0 - ((systemComposite - 70) / 30) * 0.11, 0.89, 1.12);
    // High tactical familiarity (90%+) tightens pass precision; low familiarity (<50%) increases misplaced passes
    const familiarityPassMult = clamp(1.22 - (famScore / 100) * 0.34, 0.88, 1.20) * systemErrorMult;
    const teamPrecisionMult = (1 - clamp(teamLinkSummary.passAccuracyBonusPct / 100, 0, 0.08)) * familiarityPassMult;
    // Goalkeepers use their Distribution attribute; outfielders use Passing + Decisions composure
    const rawPassSkill =
      carrier.position === 'GK'
        ? carrier.distribution * 0.65 + carrier.passing * 0.35
        : carrier.passing * 0.82 + carrier.decisions * 0.18;
    // +4% home composure edge in packed rival / continental knockout stadiums
    const homeAtmosphereComposureMult =
      this.hasBigMatchHomeAtmosphere && carrier.side === 'home' ? 1.04 : 1.0;
    const effectivePassSkill = Math.min(20, rawPassSkill * homeAtmosphereComposureMult);
    // Away players with low Composure (< 11) suffer minor early-match passing variance during first 15 mins
    const awayEarlyNervesMult =
      this.hasBigMatchHomeAtmosphere &&
      carrier.side === 'away' &&
      this.getMinute() < 15 &&
      carrier.composure < 11
        ? clamp(1 + (11 - carrier.composure) * 0.055, 1.08, 1.3)
        : 1.0;
    // Unified tactical synergy pass-accuracy modifier (strictly clamped to <= +25%!)
    const passOppSide: 'home' | 'away' = carrier.side === 'home' ? 'away' : 'home';
    const passTeamSynergy = carrier.side === 'home' ? this.homeSynergy : this.awaySynergy;
    const passOppSynergy = passOppSide === 'home' ? this.homeSynergy : this.awaySynergy;
    const passCounterResilience =
      carrier.side === 'home' ? this.homeCounterResilience : this.awayCounterResilience;
    let rawTacticalPassBonus = 0;
    if (
      (carrier.role === 'Deep-Lying Playmaker' || carrier.role === 'Regista') &&
      (passTeamSynergy?.destroyerPlaymakerBonus ?? 0) > 0
    ) {
      rawTacticalPassBonus += passTeamSynergy.destroyerPlaymakerBonus; // +15%
    }
    if (passType === 'THROUGH' && (passTeamSynergy?.counterSpineThroughBallBonus ?? 0) > 0) {
      rawTacticalPassBonus += passTeamSynergy.counterSpineThroughBallBonus; // +12%
    }
    if (carrier.role === 'Wide Playmaker' && (passTeamSynergy?.widePlaymakerHalfSpaceBonus ?? 0) > 0) {
      rawTacticalPassBonus += passTeamSynergy.widePlaymakerHalfSpaceBonus; // +12%
    }
    if (Math.abs(carrier.y - PITCH_H / 2) < 16 && (passTeamSynergy?.invertedFbCentralControlBonus ?? 0) > 0) {
      rawTacticalPassBonus += passTeamSynergy.invertedFbCentralControlBonus * 0.7;
    }
    if (
      passType === 'THROUGH' &&
      target.pace >= 15 &&
      (passOppSynergy?.slowCbHighLineRiskBonus ?? 0) > 0
    ) {
      // Opponent Slow CB + High Line vulnerability (+25% breakthrough risk)
      rawTacticalPassBonus += passOppSynergy.slowCbHighLineRiskBonus;
    }
    if (passCounterResilience > 0 && this.transitionTimer < 6.5 && target.pace >= 15) {
      rawTacticalPassBonus += 0.10;
    }
    if (passTeamSynergy?.deepAmMisfitPlayerIds.includes(carrier.id)) {
      rawTacticalPassBonus -= 0.16;
    }
    const clampedPassBonus = clampTacticalBonus(rawTacticalPassBonus, -0.25, 0.25);
    const tacticalPassErrorMult = clamp(1 - clampedPassBonus, 0.75, 1.25);

    const errorScale = Math.max(
      0.16,
      (22 - effectivePassSkill) *
        0.08 *
        pairPrecisionMult *
        teamPrecisionMult *
        awayEarlyNervesMult *
        tacticalPassErrorMult,
    );
    // Velocity-Vector Leading Through-Balls: Playmakers (Regista, Enganche, Wide Playmaker, BPD)
    // calculate a 2-pass kinematic intercept point from teammate velocity vectors (vx, vy)!
    const carrierPassRoleProf = getSpecialistRoleSpatialProfile(
      carrier.role,
      carrier.duty,
      carrier.instructions,
      carrierTactics.teamInstructions,
    );
    const leadMult =
      passType === 'THROUGH'
        ? carrierPassRoleProf.throughBallLeadFactor
        : passType === 'CROSS'
        ? 0.65
        : carrierPassRoleProf.microTouchDribble
        ? 0.54
        : 0.44;
    const extraThroughX = passType === 'THROUGH' ? dir * (carrierPassRoleProf.microTouchDribble ? 5.2 : 4.5) : 0;

    // 2-pass iterative intercept refinement for moving runners
    const pred1X = target.x + target.vx * flightTime * leadMult;
    const pred1Y = target.y + target.vy * flightTime * leadMult;
    const refinedFlightTime =
      passType === 'THROUGH'
        ? clamp(dist(this.ball.x, this.ball.y, pred1X, pred1Y) / Math.max(12, passSpeed), 0.12, 2.2)
        : flightTime;

    const aimX = clamp(
      target.x + target.vx * refinedFlightTime * leadMult + extraThroughX + (Math.random() - 0.5) * errorScale * 2.8,
      2.5,
      PITCH_W - 2.5,
    );
    const aimY = clamp(
      target.y + target.vy * refinedFlightTime * leadMult + (Math.random() - 0.5) * errorScale * 2.8,
      2.5,
      PITCH_H - 2.5,
    );

    const dx = aimX - this.ball.x;
    const dy = aimY - this.ball.y;
    const len = Math.hypot(dx, dy) || 1;

    // Strict FIFA Law 11 Open-Play Offside Evaluation at Exact Moment of Pass Release!
    // Captures EVERY attacking outfield teammate standing in an offside position at the exact release frame.
    const oppSide = carrier.side === 'home' ? 'away' : 'home';
    const inAttackingHalf = carrier.side === 'home' ? target.x > PITCH_W * 0.505 : target.x < PITCH_W * 0.495;
    const aheadOfBall = (target.x - this.ball.x) * dir > 0.25;
    const isExemptRestart = Boolean(
      this.activeCornerKick ||
        (this.activeRestart && (this.activeRestart.kind === 'THROW_IN' || this.activeRestart.kind === 'GOAL_KICK')),
    );
    const secondLastDefX = this.computeSecondLastDefenderX(oppSide);
    const marginMeters = carrier.side === 'home' ? target.x - secondLastDefX : secondLastDefX - target.x;

    const oppTacticsForOffside = oppSide === 'home' ? this.homeTactics : this.awayTactics;
    // Last Shoulder offside timing is sharpened by Off The Ball + Anticipation
    const offsideThreshold =
      target.role === 'Last Shoulder'
        ? clamp(0.42 + (target.offTheBall + target.anticipation - 22) * 0.022, 0.28, 0.68)
        : 0.42;

    if (!isExemptRestart) {
      const offsidePlayerIds: string[] = [];
      for (const tm of this.simPlayers) {
        if (tm.side !== carrier.side || tm.id === carrier.id || tm.redCard || tm.position === 'GK') continue;
        const tmAttHalf = carrier.side === 'home' ? tm.x > PITCH_W * 0.505 : tm.x < PITCH_W * 0.495;
        const tmAheadBall = (tm.x - this.ball.x) * dir > 0.25;
        const tmMargin = carrier.side === 'home' ? tm.x - secondLastDefX : secondLastDefX - tm.x;
        const tmThresh =
          tm.role === 'Last Shoulder'
            ? clamp(0.42 + (tm.offTheBall + tm.anticipation - 22) * 0.022, 0.28, 0.68)
            : 0.42;
        if (tmAttHalf && tmAheadBall && tmMargin > tmThresh) {
          offsidePlayerIds.push(tm.id);
        }
      }
      if ((inAttackingHalf && aheadOfBall && target.position !== 'GK') || offsidePlayerIds.length > 0) {
        this.ball.passOffsideAtRelease = {
          receiverId: target.id,
          offsidePlayerIds,
          attackerX: target.x,
          attackerY: target.y,
          defenderLineX: secondLastDefX,
          marginMeters,
          attackingRight: carrier.side === 'home',
          isOffside: inAttackingHalf && aheadOfBall && target.position !== 'GK' && marginMeters > offsideThreshold,
          exemptRestart: false,
          trappedByTrap: Boolean(oppTacticsForOffside.teamInstructions.offsideTrap),
        };
      } else {
        this.ball.passOffsideAtRelease = undefined;
      }
    } else {
      this.ball.passOffsideAtRelease = undefined;
    }

    // Also update Semi-Automated VAR Offside Snapshot for goal checks using exact same 2nd-last defender line
    if (forwardGain > 3 && inAttackingHalf && !isExemptRestart) {
      const oppOutfield = this.simPlayers.filter((o) => o.side === oppSide && !o.redCard && o.position !== 'GK');
      const refDef =
        oppOutfield.length > 0
          ? oppOutfield.reduce((best, o) =>
              Math.abs(o.x - secondLastDefX) < Math.abs(best.x - secondLastDefX) ? o : best,
            )
          : null;
      this.lastPassOffsideSnapshot = {
        receiverId: target.id,
        attackerX: target.x,
        attackerY: target.y,
        defenderX: secondLastDefX,
        defenderY: refDef ? refDef.y : PITCH_H / 2,
        marginMeters,
        attackingRight: carrier.side === 'home',
        matchTime: this.matchSeconds,
      };
    }

    const carrierTi = (carrier.side === 'home' ? this.homeTactics : this.awayTactics).teamInstructions;
    let crossVz = 6.4;
    let crossSpeedMult = 1.0;
    let curveStrength = 0;
    if (passType === 'CROSS') {
      if (carrierTi.crossingStyle === 'Low') {
        crossVz = 1.6;
        crossSpeedMult = 1.14;
        curveStrength = 2.4;
      } else if (carrierTi.crossingStyle === 'Whipped') {
        crossVz = 5.1;
        crossSpeedMult = 1.16;
        curveStrength = 6.2; // Strong visible inswinging/outswinging whip!
      } else if (carrierTi.crossingStyle === 'Floated') {
        crossVz = 8.4; // High floating lob clearly visible via detached shadow!
        crossSpeedMult = 0.9;
        curveStrength = 2.8;
      } else {
        crossVz = 6.2;
        curveStrength = 3.8;
      }
    } else if (passType === 'SWITCH') {
      curveStrength = 3.4;
    } else if (passType === 'THROUGH' && d > 16) {
      curveStrength = 2.6;
    }

    // Perpendicular vector for Magnus curve bending symmetrically inward for BOTH home (+x) & away (-x) directions!
    const ux = dx / len;
    const uy = dy / len;
    const passDirSign = ux >= 0 ? 1 : -1;
    const curveSign = (carrier.y < PITCH_H / 2 ? 1 : -1) * passDirSign;
    const perpX = -uy * curveSign;
    const perpY = ux * curveSign;

    this.ball.ownerId = null;
    this.ball.prevTouchPlayerId = this.ball.lastTouchPlayerId;
    this.ball.prevTouchClubId = this.ball.lastTouchClubId;
    this.ball.lastTouchPlayerId = carrier.id;
    this.ball.lastTouchClubId = carrier.clubId;
    this.ball.passFromId = carrier.id;
    this.ball.passTargetId = target.id;
    this.ball.passType = passType;
    this.ball.passDistanceBucket = passBucket;
    this.ball.shotInFlight = false;
    this.passMissedByIds.clear();
    if (fromGkHands) {
      // FIFA Law 12: Opponents cannot obstruct a GK releasing the ball from their hands!
      this.ball.gkProtectedReleaseTimer = 0.44;
      this.ball.gkReleaseSide = carrier.side;
      this.ball.z = 1.15;
    } else if (fromGkFoot && this.isInsideOwnPenaltyBox(carrier.side, carrier.x, carrier.y)) {
      this.ball.gkProtectedReleaseTimer = 0.16;
      this.ball.gkReleaseSide = carrier.side;
    }
    this.ball.vx = ux * passSpeed * crossSpeedMult;
    this.ball.vy = uy * passSpeed * crossSpeedMult;
    this.ball.vz = fromGkHands
      ? d > 24 || passType === 'SWITCH'
        ? clamp(8.8 + d * 0.045, 8.8, 11.4) // Clean high drop-kick / punt sailing over strikers
        : clamp(2.4 + d * 0.08, 2.4, 4.4) // Clean overarm throw to open full-back / CB
      : fromGkFoot && (d > 20 || passType === 'SWITCH')
      ? clamp(8.0 + d * 0.05, 8.0, 10.6)
      : passType === 'SWITCH'
      ? clamp(6.6 + d * 0.055, 6.8, 9.4)
      : passType === 'CROSS'
      ? crossVz
      : carrier.position === 'GK' && d > 22
      ? 8.2
      : d > 25
      ? clamp(4.8 + (d - 24) * 0.14, 4.8, 7.8)
      : d > 16 && passType === 'THROUGH'
      ? 2.8
      : 0.45;
    this.ball.curveX = perpX * curveStrength;
    this.ball.curveY = perpY * curveStrength;
    this.ball.trail = [{ x: this.ball.x, y: this.ball.y, z: this.ball.z }];

    carrier.kickPulse = 1;
    carrier.facing = Math.atan2(dy, dx);
    carrier.actionCooldown = 0.34;
    this.onAudio?.('kick');
  }

  private executeShot(
    shooter: SimPlayer,
    distToGoal: number,
    defDist: number,
    isPenalty = false,
    isFreeKick = false,
    forcedFlavor?: ShotFlavor,
  ) {
    const attackGoalX = shooter.side === 'home' ? PITCH_W : 0;
    const oppSide: 'home' | 'away' = shooter.side === 'home' ? 'away' : 'home';
    const oppGk = this.getDefendingGoalkeeper(oppSide);
    const stats = shooter.side === 'home' ? this.homeStats : this.awayStats;

    // Determine authentic Shot Flavor based on context, philosophy, role, & GK positioning
    const gkOffGoalLineDist = oppGk ? Math.abs(oppGk.x - attackGoalX) : 12;
    const gkLateralFromCenter = oppGk ? Math.abs(oppGk.y - PITCH_H / 2) : 5;
    const isOpenGoal = !isPenalty && !isFreeKick && distToGoal < 19 && (gkLateralFromCenter > 3.6 || (gkOffGoalLineDist > 7.5 && distToGoal < 15.5));
    const isUnmarkedBoxChance = !isPenalty && !isFreeKick && distToGoal < 16.0 && defDist >= 2.6;

    let flavor: ShotFlavor = forcedFlavor ?? 'LOW_FINISH';
    if (isPenalty) {
      flavor = 'PENALTY';
    } else if (isFreeKick) {
      flavor = 'FREE_KICK';
    } else if (!forcedFlavor) {
      if ((this.ball.recentReboundTimer ?? 0) > 0 && distToGoal < 14.5) {
        flavor = 'REBOUND_TAPIN';
      } else if (
        oppGk &&
        !isOpenGoal &&
        gkOffGoalLineDist > 6.5 &&
        dist(oppGk.x, oppGk.y, shooter.x, shooter.y) < 9.5 &&
        distToGoal > 10.5 &&
        distToGoal < 20 &&
        shooter.composure >= 14 &&
        shooter.finishing >= 13 &&
        Math.random() < 0.24
      ) {
        flavor = 'CHIP_LOB';
      } else if (distToGoal >= 20.5) {
        flavor = 'POWER_LONG';
      } else if (
        distToGoal >= 13.0 &&
        !isOpenGoal &&
        (shooter.traits.includes('CurlsBall') ||
          shooter.role === 'Inside Forward' ||
          shooter.role === 'Inverted Winger' ||
          shooter.role === 'Wide Playmaker' ||
          Math.random() < 0.34)
      ) {
        flavor = 'FINESSE_CURVE';
      } else {
        flavor = 'LOW_FINISH';
      }
    }

    const shooterSynergy = shooter.side === 'home' ? this.homeSynergy : this.awaySynergy;
    const shooterCounterResilience =
      shooter.side === 'home' ? this.homeCounterResilience : this.awayCounterResilience;

    let xG: number;
    if (isPenalty) {
      xG = 0.78;
    } else if (isFreeKick) {
      const fkSpecBoost = shooter.setPieceRating >= 15 ? 0.04 : 0;
      xG = clamp(
        Number((0.18 - Math.max(0, distToGoal - 18) * 0.008 + (shooter.passing / 20) * 0.06 + fkSpecBoost).toFixed(2)),
        0.05,
        0.26,
      );
    } else {
      const distScore = clamp(1 - distToGoal / 32, 0.05, 0.95);
      const angleScore = clamp(1 - Math.abs(shooter.y - PITCH_H / 2) / 28, 0.25, 1.0);
      const pressureMod = defDist < 2.0 ? 0.72 : defDist < 4.0 ? 0.92 : 1.12;
      const shooterTactics = shooter.side === 'home' ? this.homeTactics : this.awayTactics;
      const shooterCohesion = shooter.side === 'home' ? this.homeTeamCohesion : this.awayTeamCohesion;
      const shooterSystemComposite =
        clamp(shooterTactics.familiarity ?? 70, 20, 100) * 0.38 +
        clamp(shooterCohesion, 25, 99) * 0.37 +
        clamp(shooter.roleFitAtKickoff ?? 70, 35, 100) * 0.25;
      // Bounded [-7%, +9%] system synergy composure multiplier on shot quality
      const shooterSystemMult = clamp(1 + ((shooterSystemComposite - 70) / 30) * 0.08, 0.93, 1.09);
      const homeShotComposureEdge =
        this.hasBigMatchHomeAtmosphere && shooter.side === 'home' ? 1.04 : 1.0;
      const skillMod =
        (0.78 + ((shooter.finishing + Math.min(20, shooter.composure * homeShotComposureEdge)) / 40) * 0.48) *
        shooterSystemMult;
      const openGoalBonus = isOpenGoal ? 0.22 : 0;
      const flavorBonus = flavor === 'REBOUND_TAPIN' ? 0.14 : flavor === 'HEADER' ? 0.04 : 0;
      let rawXg = Math.pow(distScore, 2.0) * angleScore * pressureMod * skillMod * 0.35 + flavorBonus + openGoalBonus;

      // Clinical Counter vs Sterile Possession xG Calibration:
      // 1) Crowded or long-range shots vs disciplined Low Block -> realistic 0.04-0.07 low-xG band
      const isCrowdedVsLowBlock =
        Boolean(shooterSynergy?.opponentIsLowBlock) &&
        !isOpenGoal &&
        flavor !== 'HEADER' &&
        flavor !== 'REBOUND_TAPIN' &&
        (defDist < 2.8 || distToGoal >= 18);
      if (isCrowdedVsLowBlock) {
        rawXg = clamp(rawXg * 0.58, 0.04, 0.07);
      }
      // 2) Clean transition breakaway (open space inside 19m within 6.5s of turnover) -> 0.25-0.45 clinical band
      const isCleanBreakaway =
        this.transitionTimer < 6.5 &&
        defDist >= 2.6 &&
        distToGoal < 19 &&
        Math.abs(shooter.y - PITCH_H / 2) < 14;
      if (isCleanBreakaway) {
        rawXg = clamp(Math.max(rawXg * 1.18, 0.25), 0.25, 0.45);
      }

      // Combined tactical xG synergy bonuses (STRICTLY capped at <= +25%!)
      let rawTacticalXgBonus = 0;
      if (shooter.role === 'Shadow Striker' && (shooterSynergy?.shadowStrikerDoublePivotGoalBonus ?? 0) > 0) {
        rawTacticalXgBonus += shooterSynergy.shadowStrikerDoublePivotGoalBonus; // +20%
      }
      if (shooter.position === 'CM' && (shooterSynergy?.falseNineBoxArrivalBonus ?? 0) > 0) {
        rawTacticalXgBonus += shooterSynergy.falseNineBoxArrivalBonus; // +8%..+14%
      }
      if (flavor === 'HEADER' && (shooterSynergy?.setPieceLowBlockAerialBonus ?? 0) > 0) {
        rawTacticalXgBonus += shooterSynergy.setPieceLowBlockAerialBonus; // +15% vs Low Block
      }
      if (shooter.superSubActive) {
        rawTacticalXgBonus += 0.15; // Super-Sub +15% finishing burst
      }
      if (shooterCounterResilience > 0 && this.transitionTimer < 7 && shooter.pace >= 15) {
        rawTacticalXgBonus += 0.12; // 10-man counter breakaway
      }
      if (shooter.role === 'Wide Playmaker' && flavor === 'FINESSE_CURVE' && (shooterSynergy?.widePlaymakerHalfSpaceBonus ?? 0) > 0) {
        rawTacticalXgBonus += 0.10;
      }
      if (shooterSynergy?.deepAmMisfitPlayerIds.includes(shooter.id)) {
        rawTacticalXgBonus -= 0.16;
      }
      const clampedXgMult = 1 + clampTacticalBonus(rawTacticalXgBonus, -0.25, 0.25);

      xG = clamp(Number((rawXg * clampedXgMult).toFixed(2)), 0.02, 0.82);
    }

    // Trigger Key Highlight hold whenever a shot is fired!
    this.highlightHoldTimer = Math.max(this.highlightHoldTimer, 3.4);
    this.ball.recentReboundTimer = 0;

    shooter.shots++;
    shooter.xG = Number((shooter.xG + xG).toFixed(2));
    if (!isPenalty) {
      shooter.npxG = Number((shooter.npxG + xG).toFixed(2));
    }
    stats.shots++;
    stats.xG = Number((stats.xG + xG).toFixed(2));
    if (xG >= 0.18) stats.bigChances++;
    // Event-tracked Transition & Set-Piece Shot/xG attribution
    if (isPenalty || isFreeKick || forcedFlavor === 'HEADER') {
      if (shooter.side === 'home') {
        this.homeSetPieceShots++;
        this.homeSetPieceXG = Number((this.homeSetPieceXG + xG).toFixed(2));
      } else {
        this.awaySetPieceShots++;
        this.awaySetPieceXG = Number((this.awaySetPieceXG + xG).toFixed(2));
      }
    } else if (this.transitionTimer < 6.5) {
      if (shooter.side === 'home') {
        this.homeTransitionShots++;
        this.homeTransitionXG = Number((this.homeTransitionXG + xG).toFixed(2));
      } else {
        this.awayTransitionShots++;
        this.awayTransitionXG = Number((this.awayTransitionXG + xG).toFixed(2));
      }
    }

    // Credit Expected Assists (xA), Chances Created & Open-Play Key Passes to the pass provider
    if (
      !isPenalty &&
      !isFreeKick &&
      this.ball.prevTouchClubId === shooter.clubId &&
      this.ball.prevTouchPlayerId &&
      this.ball.prevTouchPlayerId !== shooter.id
    ) {
      const creator = this.simPlayers.find((pl) => pl.id === this.ball.prevTouchPlayerId);
      if (creator) {
        creator.xA = Number((creator.xA + xG).toFixed(2));
        creator.chancesCreated++;
        creator.openPlayKeyPasses++;
      }
    }

    // Clinical & realistic shot aiming:
    // On open goals & unmarked box chances, strikers aim firmly INSIDE the open side of the goal frame away from the GK!
    const shooterLinkSummary = shooter.side === 'home' ? this.homeLinkSummary : this.awayLinkSummary;
    const assistPairLink =
      !isPenalty &&
      !isFreeKick &&
      this.ball.prevTouchClubId === shooter.clubId &&
      this.ball.prevTouchPlayerId &&
      this.ball.prevTouchPlayerId !== shooter.id
        ? this.getPairLinkStrength(shooter.side, this.ball.prevTouchPlayerId, shooter.id)
        : null;
    const comboFinishBoost =
      (assistPairLink?.strength === 'STRONG'
        ? 1.45
        : assistPairLink?.strength === 'GOOD'
        ? 0.85
        : assistPairLink?.strength === 'DEVELOPING'
        ? 0.3
        : 0) +
      shooterLinkSummary.attackComboBonusPct * 0.09;
    const finishSkill = Math.min(
      20,
      flavor === 'HEADER'
        ? shooter.aerial * 0.46 + shooter.finishing * 0.34 + shooter.composure * 0.20 + comboFinishBoost
        : shooter.finishing * 0.62 + shooter.composure * 0.38 + comboFinishBoost,
    );
    const shooterOi = oppSide === this.userSide ? this.oppositionInstructions[shooter.id] : undefined;
    const showOntoFootSpreadAdd =
      !isPenalty &&
      !isFreeKick &&
      defDist < 5.2 &&
      shooterOi?.showOntoFoot &&
      shooterOi.showOntoFoot !== 'None'
        ? 0.42
        : 0;
    const pressureSpreadAdd = (defDist < 1.9 ? 1.15 : defDist < 3.4 ? 0.45 : 0) + showOntoFootSpreadAdd;
    const spread = isPenalty
      ? 0.48
      : isFreeKick
      ? 1.35
      : isOpenGoal
      ? clamp((20 - finishSkill) * 0.055 + distToGoal * 0.015, 0.32, 0.85)
      : flavor === 'REBOUND_TAPIN'
      ? 0.72
      : isUnmarkedBoxChance
      ? clamp((20 - finishSkill) * 0.15 + distToGoal * 0.038, 0.85, 2.05)
      : flavor === 'FINESSE_CURVE'
      ? clamp((20 - finishSkill) * 0.22 + distToGoal * 0.058 + pressureSpreadAdd, 1.35, 3.35)
      : clamp((21 - finishSkill) * 0.25 + distToGoal * 0.068 + pressureSpreadAdd, 1.45, 3.85);

    // Choose the open side of the goal AWAY from GK's current position!
    const openSideSign = oppGk
      ? oppGk.y > PITCH_H / 2 + 0.35
        ? -1
        : oppGk.y < PITCH_H / 2 - 0.35
        ? 1
        : shooter.y < PITCH_H / 2
        ? 1
        : -1
      : Math.random() < 0.5
      ? -1
      : 1;

    const cornerBias = isPenalty
      ? openSideSign * 2.65
      : isOpenGoal
      ? openSideSign * 1.15
      : flavor === 'REBOUND_TAPIN'
      ? openSideSign * 1.35
      : flavor === 'FINESSE_CURVE'
      ? (shooter.y < PITCH_H / 2 ? 1 : -1) * 2.65
      : isUnmarkedBoxChance
      ? openSideSign * 2.35
      : openSideSign * 2.45;

    let rawTargetY = PITCH_H / 2 + cornerBias + (Math.random() - 0.5) * spread * 2.4;
    // Clinical finishing on open goals; unmarked box chances remain realistic with occasional wide misses
    if (isOpenGoal && distToGoal < 14 && Math.random() < 0.80) {
      rawTargetY = clamp(rawTargetY, PITCH_H / 2 - 3.05, PITCH_H / 2 + 3.05);
    } else if (isUnmarkedBoxChance && distToGoal < 13 && Math.random() < 0.56) {
      rawTargetY = clamp(rawTargetY, PITCH_H / 2 - 3.45, PITCH_H / 2 + 3.45);
    }
    const targetY = rawTargetY;

    const dx = attackGoalX - this.ball.x;
    const dy = targetY - this.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    if (flavor === 'POWER_LONG' || flavor === 'FREE_KICK' || flavor === 'PENALTY' || distToGoal > 14) {
      this.spawnTurfAndRainFx(shooter.x, shooter.y, Math.atan2(uy, ux), true);
    }

    // Crisp, realistic low-driven flight inside the box (no accidental sky-high lobs on open chances!)
    let shotSpeed = 32 + (shooter.finishing * 0.45 + shooter.longShots * 0.55) / 20 * 7.5;
    let vz = distToGoal < 15 ? 0.85 + Math.random() * 0.95 : 1.85 + Math.random() * 1.35;
    const curlBoost = shooter.traits.includes('CurlsBall') ? 1.35 : 1.0;
    let swerveMag = (distToGoal > 17 ? 3.4 : 1.1) * curlBoost;

    if (flavor === 'PENALTY') {
      shotSpeed = 36;
      vz = 1.6;
      swerveMag = 0.8;
    } else if (flavor === 'FREE_KICK') {
      shotSpeed = 30 + (shooter.longShots / 20) * 6;
      vz = 5.4;
      swerveMag = 6.8 * curlBoost;
    } else if (flavor === 'HEADER') {
      shotSpeed = 24 + (shooter.aerial * 0.55 + shooter.strength * 0.25 + shooter.finishing * 0.20) / 20 * 8.0;
      vz = 1.25;
      swerveMag = 0.6;
      shooter.jumpTimer = 0.52;
      this.pitchEffects.push({
        kind: 'HEADER_IMPACT',
        x: shooter.x,
        y: shooter.y,
        timer: 0.48,
        maxTimer: 0.48,
      });
    } else if (flavor === 'CHIP_LOB') {
      shotSpeed = 21 + (shooter.composure / 20) * 4.5;
      vz = 7.2;
      swerveMag = 0.9;
    } else if (flavor === 'FINESSE_CURVE') {
      shotSpeed = 30 + (shooter.finishing / 20) * 5.5;
      vz = 2.4;
      swerveMag = 5.6 * curlBoost;
    } else if (flavor === 'POWER_LONG') {
      shotSpeed = 36 + (shooter.longShots / 20) * 7.5;
      vz = 2.8;
      swerveMag = 2.6;
    } else if (flavor === 'REBOUND_TAPIN') {
      shotSpeed = 30;
      vz = 0.75;
      swerveMag = 0.4;
    }

    // Symmetric Inward Magnus curve toward the goal frame for BOTH Home (ux > 0) & Away (ux < 0)!
    const shotDirSign = ux >= 0 ? 1 : -1;
    const swerveSign = (targetY < PITCH_H / 2 ? 1 : -1) * shotDirSign;
    const perpX = -uy * swerveSign;
    const perpY = ux * swerveSign;

    this.ball.ownerId = null;
    this.ball.shotInFlight = true;
    this.ball.passTargetId = null;
    this.ball.passFromId = null;
    this.ball.passOffsideAtRelease = undefined;
    this.ball.vx = ux * shotSpeed - perpX * (swerveMag * 0.22);
    this.ball.vy = uy * shotSpeed - perpY * (swerveMag * 0.22);
    this.ball.vz = vz;
    this.ball.curveX = perpX * swerveMag;
    this.ball.curveY = perpY * swerveMag;
    this.ball.trail = [{ x: this.ball.x, y: this.ball.y, z: this.ball.z }];
    this.ball.shotMeta = {
      shotId: `sh_${this.fixture.id}_${this.shots.length + 1}_${Math.round(this.matchSeconds)}_${Math.random().toString(36).slice(2, 5)}`,
      shooterId: shooter.id,
      shooterName: shooter.name,
      clubId: shooter.clubId,
      xG,
      originX: shooter.side === 'home' ? (shooter.x / PITCH_W) * 100 : ((PITCH_W - shooter.x) / PITCH_W) * 100,
      originY: (shooter.y / PITCH_H) * 100,
      targetY,
      gkDived: false,
      outcomeRecorded: false,
      isPenaltyShot: isPenalty,
      flavor,
      scenarioTagId: this.activeScenarioId ?? undefined,
      scenarioTagEn: this.activeScenarioEn ?? undefined,
    };

    shooter.kickPulse = 1;
    shooter.facing = Math.atan2(dy, dx);
    shooter.actionCooldown = 0.65;
    this.onAudio?.('kick');
  }

  private updateFreeBallLogic(dt: number) {
    // Anti-NaN & strict speed-cap guard so ball physics can NEVER explode or escape the pitch
    if (!Number.isFinite(this.ball.x) || !Number.isFinite(this.ball.y)) {
      this.ball.x = PITCH_W / 2;
      this.ball.y = PITCH_H / 2;
      this.ball.z = 0;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.vz = 0;
    }
    if (!Number.isFinite(this.ball.vx)) this.ball.vx = 0;
    if (!Number.isFinite(this.ball.vy)) this.ball.vy = 0;
    if (!Number.isFinite(this.ball.vz)) this.ball.vz = 0;
    if (!Number.isFinite(this.ball.z)) this.ball.z = 0;

    const MAX_BALL_HORIZ_SPEED = 37.5;
    const MAX_BALL_VERT_SPEED = 16.0;
    const preSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    if (preSpeed > MAX_BALL_HORIZ_SPEED) {
      const scale = MAX_BALL_HORIZ_SPEED / preSpeed;
      this.ball.vx *= scale;
      this.ball.vy *= scale;
    }
    this.ball.vz = clamp(this.ball.vz, -MAX_BALL_VERT_SPEED, MAX_BALL_VERT_SPEED);

    const prevBallX = this.ball.x;
    const prevBallY = this.ball.y;

    // Apply Magnus lateral curve while ball is airborne or spinning hard
    if (this.ball.z > 0.08 || this.ball.shotInFlight) {
      this.ball.vx += this.ball.curveX * dt;
      this.ball.vy += this.ball.curveY * dt;
      this.ball.curveX *= Math.pow(0.45, dt);
      this.ball.curveY *= Math.pow(0.45, dt);
    }

    // Re-enforce speed cap after curve acceleration
    const curHoriz = Math.hypot(this.ball.vx, this.ball.vy);
    if (curHoriz > MAX_BALL_HORIZ_SPEED) {
      const s = MAX_BALL_HORIZ_SPEED / curHoriz;
      this.ball.vx *= s;
      this.ball.vy *= s;
    }

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.z += this.ball.vz * dt;

    const ballHorizSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    this.ball.spinAngle += ballHorizSpeed * dt * 2.4;

    // Sample smooth motion trail for shots & aerial passes
    this.trailSampleAccum += dt;
    if (this.trailSampleAccum >= 0.025 && (ballHorizSpeed > 12 || this.ball.z > 0.6)) {
      this.trailSampleAccum = 0;
      this.ball.trail.push({ x: this.ball.x, y: this.ball.y, z: this.ball.z });
      if (this.ball.trail.length > 14) this.ball.trail.shift();
    } else if (ballHorizSpeed < 5 && this.ball.trail.length > 0) {
      this.ball.trail.shift();
    }

    const isWetPitch = this.weather === 'TROPICAL_RAIN';
    const isHeavyWind = this.weather === 'HEAVY_WIND';

    if (this.ball.z > 0) {
      const topspinDip = this.ball.shotInFlight && ballHorizSpeed > 18 ? 1.85 : 0;
      this.ball.vz -= (17.5 + topspinDip) * dt;
      const airDrag = Math.pow(isWetPitch ? 0.84 : isHeavyWind ? 0.82 : 0.87, dt);
      this.ball.vx *= airDrag;
      this.ball.vy *= airDrag;
      // Crosswind drift on lofted passes, corners & crosses during HEAVY_WIND
      if (isHeavyWind && this.ball.z > 0.35) {
        this.ball.vy += 2.35 * dt;
        this.ball.vx += 0.65 * dt;
      }
    } else {
      this.ball.z = 0;
      if (Math.abs(this.ball.vz) > 1.45) {
        const restitution = isWetPitch ? 0.56 : 0.49;
        this.ball.vz = -this.ball.vz * restitution;
        if (Math.abs(this.ball.vz) > 1.6) {
          this.pitchEffects.push({
            kind: 'BOUNCE',
            x: this.ball.x,
            y: this.ball.y,
            timer: 0.36,
            maxTimer: 0.36,
          });
          if (isWetPitch) {
            this.spawnTurfAndRainFx(this.ball.x, this.ball.y, Math.atan2(this.ball.vy, this.ball.vx), false);
          }
          if (Math.abs(this.ball.vz) > 2.4) this.onAudio?.('bounce');
        }
        if (isWetPitch) {
          this.ball.vx *= 1.03;
          this.ball.vy *= 1.03;
        }
      } else {
        this.ball.vz = 0;
      }
      const groundFriction = Math.pow(isWetPitch ? 0.40 : 0.29, dt);
      this.ball.vx *= groundFriction;
      this.ball.vy *= groundFriction;
      this.ball.curveX *= Math.pow(0.15, dt);
      this.ball.curveY *= Math.pow(0.15, dt);
    }

    const GOAL_HALF_WIDTH = 3.72; // FIFA 7.32m goal width (±3.66m) + ball radius tolerance
    const CROSSBAR_HEIGHT = 2.52;

    // 1. Trigger expressive GK diving animation as a dangerous shot approaches goal
    if (this.ball.shotInFlight && this.ball.shotMeta && !this.ball.shotMeta.gkDived) {
      const meta = this.ball.shotMeta;
      const attackingRight = meta.clubId === this.homeClub.id;
      const distToGoalLine = attackingRight ? PITCH_W - this.ball.x : this.ball.x;
      if (distToGoalLine < 14.5) {
        const defSide = attackingRight ? 'away' : 'home';
        const gk = this.getDefendingGoalkeeper(defSide);
        if (gk) {
          meta.gkDived = true;
          const diveDelta = clamp(meta.targetY, PITCH_H / 2 - 4.0, PITCH_H / 2 + 4.0) - gk.y;
          gk.diveTimer = 0.65;
          gk.diveDirY = diveDelta >= 0 ? 1 : -1;
          gk.diveReach = 0.42;
          gk.vy = clamp(diveDelta * 4.0, -9.8, 9.8);
        }
      }
    }

    // 1b. Swept-Segment 1v1 Sweeper Keeper Smother: when a GK rushes out (> 3.8m from goal line)
    // to narrow the angle on a 1v1, evaluate close-range smother right at the GK's real body position!
    if (this.ball.shotInFlight && this.ball.shotMeta && !this.ball.shotMeta.gkEvaluated && this.ball.z <= 2.05) {
      const meta = this.ball.shotMeta;
      const attackingRight = meta.clubId === this.homeClub.id;
      const defSide = attackingRight ? 'away' : 'home';
      const goalLineX = attackingRight ? PITCH_W : 0;
      const gk = this.getDefendingGoalkeeper(defSide);
      if (gk && Math.abs(gk.x - goalLineX) > 3.8 && meta.flavor !== 'CHIP_LOB') {
        const sweptDistGk = pointToSegmentDist(gk.x, gk.y, prevBallX, prevBallY, this.ball.x, this.ball.y);
        if (sweptDistGk <= 1.48) {
          const shooterForSmother = this.simPlayers.find((p) => p.id === meta.shooterId);
          const gk1v1Rating =
            (gk.reflexes * 0.4 + gk.handling * 0.25 + gk.decisions * 0.2 + gk.agility * 0.15) / 20;
          const shooterComposurePen = shooterForSmother
            ? ((shooterForSmother.composure * 0.6 + shooterForSmother.finishing * 0.4 - 10) / 20) * 0.12
            : 0;
          const smotherProb = clamp(
            0.33 + gk1v1Rating * 0.30 - shooterComposurePen - meta.xG * 0.3,
            0.16,
            0.64,
          );
          if (!meta.outcomeRecorded && Math.random() < smotherProb) {
            meta.gkEvaluated = true;
            const attStats = attackingRight ? this.homeStats : this.awayStats;
            const shooter = shooterForSmother;
            attStats.shotsOnTarget++;
            if (shooter) {
              shooter.shotsOnTarget++;
              if (meta.xG >= 0.28) shooter.missedBigChances++;
            }
            gk.saves++;
            gk.diveTimer = 0.56;
            gk.diveDirY = this.ball.y >= gk.y ? 1 : -1;
            gk.diveReach = 0.95;
            this.crowdEnergy = Math.max(this.crowdEnergy, 0.52);
            this.pitchEffects.push({
              kind: 'GK_PARRY',
              x: gk.x,
              y: gk.y,
              angle: attackingRight ? Math.PI : 0,
              timer: 0.48,
              maxTimer: 0.48,
            });
            meta.outcomeRecorded = true;
            this.shots.push({
              id: meta.shotId ?? `sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              minute: this.getMinute(),
              clubId: meta.clubId,
              playerId: meta.shooterId,
              playerName: meta.shooterName,
              x: meta.originX,
              y: meta.originY,
              xG: meta.xG,
              outcome: 'Saved',
            });
            this.pushEvent({
              type: 'Save',
              clubId: defSide === 'home' ? this.homeClub.id : this.awayClub.id,
              playerId: gk.id,
              textId: `BLOK 1v1 BERANI! ${gk.name} maju menutup sudut dan mementahkan tembakan ${meta.shooterName}!`,
              textEn: `BRAVE 1v1 SMOTHER! ${gk.name} rushes off the line to deny ${meta.shooterName} at point-blank range!`,
            });
            const wideSign = this.ball.y >= gk.y ? 1 : -1;
            this.ball.x = clamp(gk.x + (attackingRight ? -1.4 : 1.4), 2.5, PITCH_W - 2.5);
            this.ball.y = clamp(gk.y + wideSign * 1.6, 5, PITCH_H - 5);
            this.ball.vx = (attackingRight ? -1 : 1) * (6.2 + Math.random() * 2.8);
            this.ball.vy = wideSign * (5.6 + Math.random() * 3.0);
            this.ball.vz = 1.6;
            this.ball.curveX = 0;
            this.ball.curveY = 0;
            this.ball.shotInFlight = false;
            this.ball.shotMeta = undefined;
            this.ball.recentReboundTimer = 2.2;
            this.ball.lastTouchClubId = gk.clubId;
            this.ball.lastTouchPlayerId = gk.id;
            return;
          }
        }
      }
    }

    // 2. PRE-LINE GOALKEEPER INTERCEPT PLANE (1.0m - 3.8m IN FRONT OF GOAL LINE!)
    // Saves/parries happen visibly BEFORE the ball reaches the goal line — NEVER after entering the net!
    if (this.ball.shotInFlight && this.ball.shotMeta && !this.ball.shotMeta.gkEvaluated) {
      const meta = this.ball.shotMeta;
      const attackingRight = meta.clubId === this.homeClub.id;
      const distToGoalLine = attackingRight ? PITCH_W - this.ball.x : this.ball.x;
      const prevDistToLine = attackingRight ? PITCH_W - prevBallX : prevBallX;
      const enteredGkPlane =
        (distToGoalLine <= 3.6 && distToGoalLine >= 0.4) ||
        (prevDistToLine > 3.6 && distToGoalLine < 0.4);

      if (enteredGkPlane) {
        // Project crossing Y at the goal line so we only evaluate GK saves for shots headed on target!
        const denomX = this.ball.x - prevBallX;
        const goalLineX = attackingRight ? PITCH_W : 0;
        const tProj = Math.abs(denomX) > 0.001 ? clamp((goalLineX - prevBallX) / denomX, 0, 3) : 1;
        const projectedY = prevBallY + (this.ball.y - prevBallY) * tProj;
        const projOffset = Math.abs(projectedY - PITCH_H / 2);

        if (projOffset <= GOAL_HALF_WIDTH && this.ball.z <= CROSSBAR_HEIGHT) {
          meta.gkEvaluated = true;
          const defSide = attackingRight ? 'away' : 'home';
          const gk = this.getDefendingGoalkeeper(defSide);
          const attStats = attackingRight ? this.homeStats : this.awayStats;
          const shooter = this.simPlayers.find((p) => p.id === meta.shooterId);
          const wasPenaltyShot = Boolean(this.pendingPenalty?.kicked);

          const gkStaminaMod = gk ? clamp(0.94 + (safeFinite(gk.stamina, 90) / 100) * 0.06, 0.94, 1.0) : 1.0;
          const gkQuality = gk
            ? ((gk.reflexes * 0.46 + gk.handling * 0.26 + gk.positioning * 0.16 + gk.decisions * 0.12) / 20) * gkStaminaMod
            : 0.55;
          const gkReachPenalty = gk ? clamp(Math.abs(gk.y - projectedY) / 5.4, 0, 0.54) : 0.42;
          const gkStrandedBonus =
            gk && (Math.abs(gk.y - projectedY) > 3.7 || Math.abs(gk.x - goalLineX) > 7.5) ? 0.28 : 0;
          const goalProb = wasPenaltyShot
            ? clamp(0.84 - gkQuality * 0.14 + (shooter ? (shooter.composure - 10) * 0.008 : 0), 0.72, 0.90)
            : clamp(0.34 + meta.xG * 1.25 + gkReachPenalty * 0.28 + gkStrandedBonus - gkQuality * 0.24, 0.22, 0.92);

          if (Math.random() >= goalProb) {
            // GOALKEEPER MAKES THE SAVE IN FRONT OF THE LINE!
            if (wasPenaltyShot) this.pendingPenalty = null;
            if (!meta.outcomeRecorded) {
              attStats.shotsOnTarget++;
              if (shooter) shooter.shotsOnTarget++;
            }
            if (shooter && meta.xG >= 0.28) shooter.missedBigChances++;

            const saveX = attackingRight ? PITCH_W - 2.3 : 2.3;
            const saveY = clamp(this.ball.y, PITCH_H / 2 - 3.6, PITCH_H / 2 + 3.6);
            if (gk) {
              gk.saves++;
              if (wasPenaltyShot) gk.penaltySaves++;
              gk.diveTimer = 0.62;
              gk.diveDirY = saveY >= gk.y ? 1 : -1;
              gk.diveReach = 1.0;
              this.pitchEffects.push({
                kind: 'GK_PARRY',
                x: saveX,
                y: saveY,
                angle: attackingRight ? Math.PI : 0,
                timer: 0.52,
                maxTimer: 0.52,
              });
            }
            this.crowdEnergy = Math.max(this.crowdEnergy, 0.55);
            if (!meta.outcomeRecorded) {
              meta.outcomeRecorded = true;
              this.shots.push({
                id: meta.shotId ?? `sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                minute: this.getMinute(),
                clubId: meta.clubId,
                playerId: meta.shooterId,
                playerName: meta.shooterName,
                x: meta.originX,
                y: meta.originY,
                xG: meta.xG,
                outcome: 'Saved',
              });
            }
            this.pushEvent({
              type: 'Save',
              clubId: defSide === 'home' ? this.homeClub.id : this.awayClub.id,
              playerId: gk?.id,
              textId: wasPenaltyShot
                ? `PENALTI DIGAGALKAN! ${gk?.name ?? 'Kiper'} terbang membaca arah tembakan ${meta.shooterName}!`
                : `Penyelamatan terbang ${gk?.name ?? 'kiper'} menepis tembakan ${meta.shooterName}!`,
              textEn: wasPenaltyShot
                ? `PENALTY SAVED! ${gk?.name ?? 'The keeper'} dives brilliantly to deny ${meta.shooterName}!`
                : `Diving save by ${gk?.name ?? 'the keeper'} parries ${meta.shooterName}'s strike!`,
            });

            // 34% tip behind: physically deflect the ball over the goal line off the GK's gloves
            // so the real ball-out check awards the corner kick based on last touch!
            if (!wasPenaltyShot && Math.random() < 0.34) {
              const tipSign = saveY < PITCH_H / 2 ? -1 : 1;
              this.ball.x = attackingRight ? PITCH_W - 1.4 : 1.4;
              this.ball.y = PITCH_H / 2 + tipSign * (GOAL_HALF_WIDTH + 1.15);
              this.ball.z = Math.max(0.8, this.ball.z);
              this.ball.vx = (attackingRight ? 1 : -1) * 14.5;
              this.ball.vy = tipSign * 10.5;
              this.ball.vz = 2.4;
              this.ball.curveX = 0;
              this.ball.curveY = 0;
              this.ball.ownerId = null;
              this.ball.shotInFlight = false;
              this.ball.shotMeta = undefined;
              this.ball.passFromId = null;
              this.ball.passTargetId = null;
              if (gk) {
                this.ball.prevTouchPlayerId = this.ball.lastTouchPlayerId;
                this.ball.prevTouchClubId = this.ball.lastTouchClubId;
                this.ball.lastTouchClubId = gk.clubId;
                this.ball.lastTouchPlayerId = gk.id;
                gk.actionCooldown = 0.65;
              }
              return;
            }
            // 18% parry wide into live play (creates authentic FM rebound tap-in chances!)
            if (!wasPenaltyShot && Math.random() < 0.18) {
              const wideSign = saveY >= PITCH_H / 2 ? 1 : -1;
              this.ball.x = attackingRight ? PITCH_W - 4.6 : 4.6;
              this.ball.y = clamp(saveY + wideSign * 2.2, 6, PITCH_H - 6);
              this.ball.vx = (attackingRight ? -1 : 1) * (5.2 + Math.random() * 2.6);
              this.ball.vy = wideSign * (6.2 + Math.random() * 3.4);
              this.ball.vz = 1.4;
              this.ball.curveX = 0;
              this.ball.curveY = 0;
              this.ball.shotInFlight = false;
              this.ball.shotMeta = undefined;
              this.ball.recentReboundTimer = 2.4;
              if (gk) {
                this.ball.lastTouchClubId = gk.clubId;
                this.ball.lastTouchPlayerId = gk.id;
              }
              return;
            }
            // Clean catch in hands inside own box
            if (gk && !wasPenaltyShot) {
              const safeCatchX = defSide === 'home' ? clamp(gk.x, 2.8, 10.5) : clamp(gk.x, PITCH_W - 10.5, PITCH_W - 2.8);
              const safeCatchY = clamp(saveY, PITCH_H / 2 - 8, PITCH_H / 2 + 8);
              gk.x = safeCatchX;
              gk.y = safeCatchY;
              gk.vx = 0;
              gk.vy = 0;
              gk.facing = defSide === 'home' ? 0 : Math.PI;
              this.ball.x = safeCatchX + (defSide === 'home' ? 0.6 : -0.6);
              this.ball.y = safeCatchY;
              this.ball.z = 1.05;
              this.ball.vx = 0;
              this.ball.vy = 0;
              this.ball.vz = 0;
              this.ball.curveX = 0;
              this.ball.curveY = 0;
              this.ball.trail = [];
              this.ball.shotInFlight = false;
              this.ball.shotMeta = undefined;
              this.ball.passFromId = null;
              this.ball.passTargetId = null;
              this.ball.ownerId = gk.id;
              this.ball.lastTouchClubId = gk.clubId;
              this.ball.lastTouchPlayerId = gk.id;
              this.ball.gkInHands = true;
              this.ball.gkHoldTimer = 0;
              gk.actionCooldown = 0.85;
              this.notifyGkHandsCatch(gk.side);
              this.pitchEffects.push({
                kind: 'GK_CLAIM',
                x: gk.x,
                y: gk.y,
                timer: 0.65,
                maxTimer: 0.65,
              });
              return;
            }
            this.giveGoalKick(defSide);
            return;
          }
        }
      }
    }

    // 3. UNCONDITIONAL SWEPT-SEGMENT GOAL-LINE CHECK (BEFORE ANY OUT-OF-BOUNDS CHECK!)
    // Permanently fixes ghost goals: ANY ball crossing between the posts under the crossbar is ALWAYS a Goal!
    const crossedRightGoalLine = this.ball.x >= PITCH_W - 0.15;
    const crossedLeftGoalLine = this.ball.x <= 0.15;

    if (crossedRightGoalLine || crossedLeftGoalLine) {
      const attackingRight = crossedRightGoalLine;
      const goalLineX = attackingRight ? PITCH_W : 0;
      const dxSeg = this.ball.x - prevBallX;
      const segT = Math.abs(dxSeg) > 0.0001 ? clamp((goalLineX - prevBallX) / dxSeg, 0, 1) : 1;
      const crossY = prevBallY + (this.ball.y - prevBallY) * segT;
      const offsetFromCenter = Math.abs(crossY - PITCH_H / 2);
      const defSide: 'home' | 'away' = attackingRight ? 'away' : 'home';
      const attSide: 'home' | 'away' = attackingRight ? 'home' : 'away';
      const attClubId = attackingRight ? this.homeClub.id : this.awayClub.id;
      const defClubId = attackingRight ? this.awayClub.id : this.homeClub.id;
      const meta = this.ball.shotInFlight ? this.ball.shotMeta : undefined;
      const wasPenaltyShot = Boolean(this.pendingPenalty?.kicked);

      // Geometric Goalpost & Crossbar Deflection Physics (true normal reflection with restitution!)
      const hitPost =
        Boolean(meta) &&
        !wasPenaltyShot &&
        ballHorizSpeed > 8.5 &&
        offsetFromCenter > GOAL_HALF_WIDTH - 0.22 &&
        offsetFromCenter <= GOAL_HALF_WIDTH + 0.34 &&
        this.ball.z <= CROSSBAR_HEIGHT + 0.16;
      const hitCrossbar =
        Boolean(meta) &&
        !wasPenaltyShot &&
        ballHorizSpeed > 8.5 &&
        offsetFromCenter <= GOAL_HALF_WIDTH &&
        this.ball.z >= CROSSBAR_HEIGHT - 0.24 &&
        this.ball.z <= CROSSBAR_HEIGHT + 0.24;

      if ((hitPost || hitCrossbar) && meta && Math.random() < 0.72) {
        const shooter = this.simPlayers.find((p) => p.id === meta.shooterId);
        if (shooter && meta.xG >= 0.28) shooter.missedBigChances++;
        if (!meta.outcomeRecorded) {
          meta.outcomeRecorded = true;
          this.shots.push({
            id: meta.shotId ?? `sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            minute: this.getMinute(),
            clubId: meta.clubId,
            playerId: meta.shooterId,
            playerName: meta.shooterName,
            x: meta.originX,
            y: meta.originY,
            xG: meta.xG,
            outcome: 'OffTarget',
          });
        }
        this.onAudio?.('post');
        this.crowdEnergy = Math.max(this.crowdEnergy, 0.72);
        const postX = attackingRight ? PITCH_W - 0.35 : 0.35;
        const postY = hitCrossbar
          ? clamp(crossY, PITCH_H / 2 - GOAL_HALF_WIDTH + 0.4, PITCH_H / 2 + GOAL_HALF_WIDTH - 0.4)
          : PITCH_H / 2 + (crossY >= PITCH_H / 2 ? GOAL_HALF_WIDTH : -GOAL_HALF_WIDTH);
        this.pitchEffects.push({
          kind: 'POST_SPARK',
          x: postX,
          y: postY,
          timer: 0.65,
          maxTimer: 0.65,
        });
        this.pushEvent({
          type: 'Chance',
          clubId: meta.clubId,
          playerId: meta.shooterId,
          textId: hitCrossbar
            ? `MISTAR GAWANG! Tembakan keras ${meta.shooterName} menghantam mistar dan memantul kembali ke lapangan!`
            : `TIANG GAWANG! Tembakan keras ${meta.shooterName} membentur tiang dan memantul kembali ke lapangan!`,
          textEn: hitCrossbar
            ? `OFF THE CROSSBAR! ${meta.shooterName}'s fierce strike rattles the bar and bounces back into play!`
            : `OFF THE POST! ${meta.shooterName}'s fierce strike clangs off the upright and rebounds back into play!`,
        });
        // True geometric reflection off the post cylinder / crossbar with 0.66 restitution
        const restitution = 0.66;
        const reboundSpeed = clamp(ballHorizSpeed * restitution, 7.5, 19.5);
        this.ball.x = attackingRight ? PITCH_W - 1.25 : 1.25;
        if (hitCrossbar) {
          this.ball.vx = (attackingRight ? -1 : 1) * reboundSpeed * 0.78;
          this.ball.vy = clamp(this.ball.vy * 0.65 + (Math.random() - 0.5) * 3.5, -10, 10);
          this.ball.vz = clamp(Math.abs(this.ball.vz) * 0.55 + 2.8, 2.5, 7.5);
        } else {
          const nx = attackingRight ? -0.82 : 0.82;
          const ny = crossY >= PITCH_H / 2 ? -0.57 : 0.57;
          const dot = this.ball.vx * nx + this.ball.vy * ny;
          const rvx = (this.ball.vx - 2 * dot * nx) * restitution;
          const rvy = (this.ball.vy - 2 * dot * ny) * restitution;
          const rMag = Math.hypot(rvx, rvy) || 1;
          this.ball.vx = (rvx / rMag) * reboundSpeed;
          this.ball.vy = (rvy / rMag) * reboundSpeed;
          if ((attackingRight && this.ball.vx > -4.5) || (!attackingRight && this.ball.vx < 4.5)) {
            this.ball.vx = (attackingRight ? -1 : 1) * Math.max(7.5, reboundSpeed * 0.72);
          }
          this.ball.vz = clamp(2.6 + Math.random() * 2.2, 2.2, 6.2);
        }
        this.ball.curveX = 0;
        this.ball.curveY = 0;
        this.ball.shotInFlight = false;
        this.ball.shotMeta = undefined;
        this.ball.recentReboundTimer = 2.4;
        return;
      }

      // INSIDE THE GOAL FRAME -> GUARANTEED GOAL! (Covers shots, rebounds, parries, crosses, & own goals!)
      if (offsetFromCenter <= GOAL_HALF_WIDTH && this.ball.z <= CROSSBAR_HEIGHT) {
        if (wasPenaltyShot) this.pendingPenalty = null;

        let resolvedMeta: NonNullable<SimBall['shotMeta']>;
        let assisterId: string | undefined;

        if (meta && meta.clubId === attClubId) {
          resolvedMeta = meta;
          if (
            !wasPenaltyShot &&
            this.ball.prevTouchClubId === meta.clubId &&
            this.ball.prevTouchPlayerId &&
            this.ball.prevTouchPlayerId !== meta.shooterId
          ) {
            assisterId = this.ball.prevTouchPlayerId;
          }
        } else {
          // Non-shot crossing (rebound, deflection, cross rolling in, or Own Goal!)
          const lastTouchPlayer = this.ball.lastTouchPlayerId
            ? this.simPlayers.find((p) => p.id === this.ball.lastTouchPlayerId)
            : undefined;
          const isOwnGoal = Boolean(lastTouchPlayer && lastTouchPlayer.clubId === defClubId);
          const scorerCandidate = isOwnGoal
            ? lastTouchPlayer
            : lastTouchPlayer && lastTouchPlayer.clubId === attClubId
            ? lastTouchPlayer
            : this.simPlayers
                .filter((p) => p.side === attSide && !p.redCard && p.position !== 'GK')
                .sort((a, b) => dist(a.x, a.y, goalLineX, crossY) - dist(b.x, b.y, goalLineX, crossY))[0];

          resolvedMeta = {
            shotId: `sh_${this.fixture.id}_${this.shots.length + 1}_${Math.round(this.matchSeconds)}_${Math.random().toString(36).slice(2, 5)}`,
            shooterId: scorerCandidate?.id ?? '',
            shooterName: scorerCandidate?.name ?? (isOwnGoal ? 'Bek Lawan' : 'Penyerang'),
            clubId: attClubId,
            xG: isOwnGoal ? 0 : 0.35,
            originX: attackingRight ? 92 : 8,
            originY: (crossY / PITCH_H) * 100,
            targetY: crossY,
            flavor: 'REBOUND_TAPIN',
            isOwnGoal,
            isNonShotCrossing: true,
          };
        }

        // Goal-Line Technology (GLT) check on tight line scrambles / post-adjacent goals (~9% of tight finishes)
        const tightGoalLineSituation =
          !wasPenaltyShot &&
          this.varChecksCount < 4 &&
          (resolvedMeta.flavor === 'REBOUND_TAPIN' || offsetFromCenter > GOAL_HALF_WIDTH - 1.25 || this.ball.z > CROSSBAR_HEIGHT - 0.55) &&
          Math.random() < 0.11;
        if (tightGoalLineSituation) {
          this.triggerGoalLineTechReview(attackingRight, resolvedMeta, assisterId, clamp(crossY, PITCH_H / 2 - 3.3, PITCH_H / 2 + 3.3));
          return;
        }

        // VAR Semi-Automated Offside Check wired directly to exact 2D marginal tolerance coordinates!
        const snap = this.lastPassOffsideSnapshot;
        const recentPassToShooter =
          !wasPenaltyShot &&
          !resolvedMeta.isOwnGoal &&
          snap &&
          snap.receiverId === resolvedMeta.shooterId &&
          this.matchSeconds - snap.matchTime < 140;
        const tightOffsideSituation =
          recentPassToShooter && snap && snap.marginMeters >= -0.75 && snap.marginMeters <= 1.25;
        const triggerVarGoalCheck =
          !wasPenaltyShot &&
          !resolvedMeta.isOwnGoal &&
          this.varChecksCount < 4 &&
          (tightOffsideSituation ? Math.random() < 0.72 : Boolean(recentPassToShooter && Math.random() < 0.08));

        if (triggerVarGoalCheck) {
          if (attackingRight) {
            this.officials.topAssistant.flagTimer = 2.4;
            this.officials.topAssistant.reason = 'OFFSIDE';
          } else {
            this.officials.bottomAssistant.flagTimer = 2.4;
            this.officials.bottomAssistant.reason = 'OFFSIDE';
          }
          this.triggerGoalOffsideVarReview(attackingRight, resolvedMeta, assisterId, snap);
          return;
        }

        this.ball.y = clamp(crossY, PITCH_H / 2 - 3.3, PITCH_H / 2 + 3.3);
        this.commitConfirmedGoal(attackingRight, resolvedMeta, assisterId, wasPenaltyShot);
        return;
      }

      // OUTSIDE THE GOAL FRAME (Wide or Over the Crossbar) -> Clamp to goal line & instant dead-ball!
      this.ball.x = attackingRight ? PITCH_W : 0;
      this.ball.y = clamp(crossY, 0, PITCH_H);
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.vz = 0;
      this.ball.z = 0;

      if (meta) {
        const shooter = this.simPlayers.find((p) => p.id === meta.shooterId);
        if (shooter && meta.xG >= 0.28) shooter.missedBigChances++;
        if (wasPenaltyShot) this.pendingPenalty = null;
        if (!meta.outcomeRecorded) {
          meta.outcomeRecorded = true;
          this.shots.push({
            id: meta.shotId ?? `sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            minute: this.getMinute(),
            clubId: meta.clubId,
            playerId: meta.shooterId,
            playerName: meta.shooterName,
            x: meta.originX,
            y: meta.originY,
            xG: meta.xG,
            outcome: 'OffTarget',
          });
        }
        if (meta.xG >= 0.18) {
          const overBar = this.ball.z > CROSSBAR_HEIGHT && offsetFromCenter <= GOAL_HALF_WIDTH;
          this.pushEvent({
            type: 'Chance',
            clubId: meta.clubId,
            playerId: meta.shooterId,
            textId: overBar
              ? `Peluang emas ${meta.shooterName} (xG ${meta.xG.toFixed(2)}) melambung tipis di atas mistar!`
              : `Peluang emas ${meta.shooterName} (xG ${meta.xG.toFixed(2)}) melenceng tipis dari gawang!`,
            textEn: overBar
              ? `Big chance for ${meta.shooterName} (xG ${meta.xG.toFixed(2)}) sails just over the crossbar!`
              : `Big chance for ${meta.shooterName} (xG ${meta.xG.toFixed(2)}) whistles just wide!`,
          });
        }
        this.giveGoalKick(defSide);
        return;
      }

      const cornerSide: 'top' | 'bottom' = crossY < PITCH_H / 2 ? 'top' : 'bottom';
      if (this.ball.lastTouchClubId === defClubId) {
        this.setupCornerKick(attSide, cornerSide);
      } else {
        this.giveGoalKick(defSide);
      }
      return;
    }

    // Instant Dead-Ball Touchline Detection: exact frame ball crosses y < 0 or y > PITCH_H, clamp to boundary!
    if (this.ball.y <= 0 || this.ball.y >= PITCH_H) {
      const isTopOut = this.ball.y <= 0;
      if (isTopOut) {
        this.officials.topAssistant.flagTimer = 1.4;
        this.officials.topAssistant.reason = 'OUT';
      } else {
        this.officials.bottomAssistant.flagTimer = 1.4;
        this.officials.bottomAssistant.reason = 'OUT';
      }
      const throwSide: 'home' | 'away' = this.ball.lastTouchClubId === this.homeClub.id ? 'away' : 'home';
      this.buildThrowInRestart(throwSide, this.ball.x, isTopOut);
      return;
    }

    // CRITICAL FIX: While a shot is in flight, NEVER let the goalkeeper silently swallow it before
    // goal-line evaluation! Only close-range outfield defenders can realistically block low shots.
    if (this.ball.shotInFlight && this.ball.shotMeta) {
      const meta = this.ball.shotMeta;
      for (const p of this.simPlayers) {
        if (p.redCard || p.position === 'GK' || p.clubId === meta.clubId) continue;
        if (this.ball.z > 1.85) continue;
        // Swept-segment shot block test prevents fast 35+ m/s drives from tunneling straight through defenders!
        const d = pointToSegmentDist(p.x, p.y, prevBallX, prevBallY, this.ball.x, this.ball.y);
        const defTactics = p.side === 'home' ? this.homeTactics : this.awayTactics;
        const defLinkSummary = p.side === 'home' ? this.homeLinkSummary : this.awayLinkSummary;
        const hasDefPartner = Boolean(defLinkSummary.playerStrongLinks[p.id]?.some((c) => c === 'DEFENSIVE' || c === 'MIDFIELD'));
        const blockProb =
          0.28 +
          (defTactics.activePhilosophyId === 'low_block' ? 0.1 : 0) +
          (p.role === 'Central Defender' || p.role === 'No-Nonsense Centre-Back' ? 0.08 : 0) +
          defLinkSummary.defensiveCoverBonusPct * 0.009 +
          (hasDefPartner ? 0.04 : 0);
        if (d <= 1.25 && Math.random() < blockProb) {
          if (!meta.outcomeRecorded) {
            meta.outcomeRecorded = true;
            this.shots.push({
              id: meta.shotId ?? `sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              minute: this.getMinute(),
              clubId: meta.clubId,
              playerId: meta.shooterId,
              playerName: meta.shooterName,
              x: meta.originX,
              y: meta.originY,
              xG: meta.xG,
              outcome: 'Blocked',
            });
          }
          p.blocks++;
          p.clearances++;
          p.blockTimer = 0.5;
          p.keyTackles++;
          if (p.side === 'home') this.homeClearances++;
          else this.awayClearances++;
          this.pitchEffects.push({
            kind: 'SHOT_BLOCK',
            x: p.x,
            y: p.y,
            angle: Math.atan2(-this.ball.vy, -this.ball.vx),
            timer: 0.48,
            maxTimer: 0.48,
          });
          if (Math.random() < 0.48) {
            this.pushEvent({
              type: 'Tactic',
              clubId: p.clubId,
              playerId: p.id,
              textId: `BLOK KRUSIAL! ${p.name} menjatuhkan badan memblokir tembakan keras ${meta.shooterName}!`,
              textEn: `CRUCIAL BLOCK! ${p.name} throws himself in the path of ${meta.shooterName}'s fierce strike!`,
            });
          }
          this.ball.shotInFlight = false;
          this.ball.shotMeta = undefined;
          this.ball.prevTouchPlayerId = this.ball.lastTouchPlayerId;
          this.ball.prevTouchClubId = this.ball.lastTouchClubId;
          this.ball.lastTouchPlayerId = p.id;
          this.ball.lastTouchClubId = p.clubId;
          // Physical deflection off the blocker: keep the ball live with realistic rebound momentum.
          // If the deflected ball crosses the goal line outside the frame, lastTouchClubId === defClubId naturally awards a corner!
          const attSideFromBlock: 'home' | 'away' = meta.clubId === this.homeClub.id ? 'home' : 'away';
          const blockDistGoalLine = attSideFromBlock === 'home' ? PITCH_W - p.x : p.x;
          if (blockDistGoalLine < 20 && Math.abs(this.ball.vy) > 1.5 && Math.random() < 0.42) {
            const defSign = p.y < PITCH_H / 2 ? -1 : 1;
            const forwardSpeed = clamp(Math.hypot(this.ball.vx, this.ball.vy) * 0.45, 7.5, 15.0);
            this.ball.ownerId = null;
            this.ball.passFromId = null;
            this.ball.passTargetId = null;
            this.ball.vx = (attSideFromBlock === 'home' ? 1 : -1) * forwardSpeed * 0.72;
            this.ball.vy = defSign * forwardSpeed * 0.85;
            this.ball.vz = 1.8 + Math.random() * 1.4;
            this.ball.curveX = 0;
            this.ball.curveY = 0;
            this.ball.recentReboundTimer = 1.6;
            p.actionCooldown = 0.55;
            break;
          }
          this.ball.ownerId = p.id;
          p.actionCooldown = 0.25;
          break;
        }
      }
      return;
    }

    // Prioritize intended receiver slightly ahead of defenders when both are simultaneously in reach
    const passCheckPlayers = this.ball.passTargetId
      ? [...this.simPlayers].sort((a, b) =>
          a.id === this.ball.passTargetId ? -1 : b.id === this.ball.passTargetId ? 1 : 0,
        )
      : this.simPlayers;

    for (const p of passCheckPlayers) {
      if (p.redCard || p.actionCooldown > 0) continue;
      // FIFA Law 12: Opponents cannot illegally obstruct/block a goalkeeper's protected hand release!
      if (
        (this.ball.gkProtectedReleaseTimer ?? 0) > 0 &&
        this.ball.gkReleaseSide &&
        p.side !== this.ball.gkReleaseSide
      ) {
        continue;
      }
      if (this.ball.z > 2.5 && p.position !== 'GK') continue;
      const isDefendingPass = Boolean(this.ball.lastTouchClubId && this.ball.lastTouchClubId !== p.clubId);
      const interceptLinkSummary = p.side === 'home' ? this.homeLinkSummary : this.awayLinkSummary;
      const defInterceptBonus =
        isDefendingPass && p.position !== 'GK'
          ? interceptLinkSummary.defensiveCoverBonusPct * 0.018 +
            (interceptLinkSummary.playerStrongLinks[p.id]?.some((c) => c === 'DEFENSIVE' || c === 'MIDFIELD')
              ? 0.05
              : 0)
          : 0;
      const reach =
        p.position === 'GK'
          ? 2.25
          : isDefendingPass
          ? 1.52 + defInterceptBonus
          : 1.72;
      // Swept-segment pass reception & interception prevents fast ground passes tunneling through players
      const segDist = pointToSegmentDist(p.x, p.y, prevBallX, prevBallY, this.ball.x, this.ball.y);
      if (segDist <= reach) {
        // Probabilistic single-attempt interception check for defending outfielders
        // Prevents an artificial 100%-capture wall around every defender while rewarding anticipation, agility & tight marking
        if (isDefendingPass && p.position !== 'GK' && this.ball.passFromId) {
          if (this.passMissedByIds.has(p.id)) continue;
          const distFactor = segDist <= 0.58 ? 1.0 : clamp(1.0 - (segDist - 0.58) / Math.max(0.25, reach - 0.58), 0.18, 1.0);
          const speedPenalty = clamp((ballHorizSpeed - 12) / 30, 0, 0.38);
          const heightPenalty = clamp((this.ball.z - 0.35) / 2.2, 0, 0.44);
          const defReadSkill = (p.anticipation * 0.42 + p.decisions * 0.28 + p.agility * 0.18 + p.positioning * 0.12) / 20;
          const interceptProb = clamp(
            (0.25 + defReadSkill * 0.54) * (0.42 + distFactor * 0.58) - speedPenalty * 0.24 - heightPenalty * 0.22,
            0.08,
            0.90,
          );
          if (Math.random() > interceptProb) {
            this.passMissedByIds.add(p.id);
            continue;
          }
        }
        let wasTeammateFootBackpass = false;
        if (this.ball.passFromId && this.ball.lastTouchClubId === p.clubId && this.ball.passFromId !== p.id) {
          // STRICT FIFA LAW 11 OPEN-PLAY OFFSIDE ENFORCEMENT ON RECEPTION!
          // Checks whether the ACTUAL receiving player `p` was offside at the exact pass-release frame.
          const releaseOffside = this.ball.passOffsideAtRelease;
          const receiverWasOffsideAtRelease = Boolean(
            releaseOffside &&
              !releaseOffside.exemptRestart &&
              (releaseOffside.attackingRight ? 'home' : 'away') === p.side &&
              (releaseOffside.offsidePlayerIds
                ? releaseOffside.offsidePlayerIds.includes(p.id)
                : releaseOffside.isOffside && releaseOffside.receiverId === p.id),
          );
          if (receiverWasOffsideAtRelease && releaseOffside) {
            this.triggerLiveOffsideCall(p, {
              ...releaseOffside,
              attackerX: p.x,
              attackerY: p.y,
            });
            return;
          }

          const passer = this.simPlayers.find((pl) => pl.id === this.ball.passFromId);
          if (passer) {
            passer.passesCompleted++;
            const st = p.side === 'home' ? this.homeStats : this.awayStats;
            st.passesCompleted++;
            const pdTracker = p.side === 'home' ? this.homePassDist : this.awayPassDist;
            if (this.ball.passDistanceBucket === 'short') pdTracker.shortCompleted++;
            else if (this.ball.passDistanceBucket === 'medium') pdTracker.mediumCompleted++;
            else if (this.ball.passDistanceBucket === 'long') pdTracker.longCompleted++;
            else pdTracker.shortCompleted++;

            // Credit chance creation on incisive entry pass into opponent penalty box
            const receiverInOppBox =
              (p.side === 'home' && p.x > PITCH_W - 18 && Math.abs(p.y - PITCH_H / 2) < 18) ||
              (p.side === 'away' && p.x < 18 && Math.abs(p.y - PITCH_H / 2) < 18);
            if (receiverInOppBox && (this.ball.passType === 'THROUGH' || this.ball.passType === 'CROSS')) {
              passer.chancesCreated++;
              if (this.ball.passType === 'THROUGH') passer.openPlayKeyPasses++;
            }

            const linkKey = `${p.side}|${passer.id}|${p.id}`;
            this.passLinksMap[linkKey] = (this.passLinksMap[linkKey] ?? 0) + 1;
            // FIFA Law 12 Back-Pass Rule: GK cannot handle deliberate foot backpass!
            if (p.position === 'GK' && (this.lastPassWasDeliberateFoot || this.ball.passType !== 'CROSS')) {
              wasTeammateFootBackpass = true;
              this.lastPassWasDeliberateFoot = false;
              // Rare realistic panic blunder by low-composure GK under intense press -> Indirect Free Kick!
              const oppSideBp: 'home' | 'away' = p.side === 'home' ? 'away' : 'home';
              const presserBp = this.findNearestOutfield(oppSideBp, p.x, p.y);
              const underHeavyPressBp = presserBp ? dist(p.x, p.y, presserBp.x, presserBp.y) < 4.5 : false;
              if (
                underHeavyPressBp &&
                p.composure < 10 &&
                this.isInsideOwnPenaltyBox(p.side, p.x, p.y) &&
                Math.random() < 0.015
              ) {
                const ifkSpotX = p.side === 'home' ? Math.max(6.2, p.x) : Math.min(PITCH_W - 6.2, p.x);
                const ifkSpotY = clamp(p.y, 14, PITCH_H - 14);
                const takerBp = this.findNearestOutfield(oppSideBp, ifkSpotX, ifkSpotY);
                if (takerBp) {
                  this.ball.ownerId = null;
                  this.ball.vx = 0;
                  this.ball.vy = 0;
                  this.ball.vz = 0;
                  this.ball.z = 0;
                  this.ball.x = ifkSpotX;
                  this.ball.y = ifkSpotY;
                  this.ball.passFromId = null;
                  this.ball.passTargetId = null;
                  this.ball.passOffsideAtRelease = undefined;
                  this.officials.referee.whistleTimer = 0.85;
                  this.onAudio?.('foul');
                  this.pushEvent({
                    type: 'Tactic',
                    clubId: takerBp.clubId,
                    playerId: p.id,
                    textId: `PELANGGARAN BACK-PASS! ${p.name} menangkap umpan balik kaki rekan setim — tendangan bebas tidak langsung!`,
                    textEn: `BACK-PASS VIOLATION! ${p.name} handles a deliberate foot back-pass — indirect free-kick awarded!`,
                  });
                  this.activeRestart = {
                    kind: 'THROW_IN',
                    side: oppSideBp,
                    takerId: takerBp.id,
                    spotX: ifkSpotX,
                    spotY: ifkSpotY,
                    outBallX: ifkSpotX,
                    outBallY: ifkSpotY,
                    stage: 'PREP',
                    phaseTimer: 0.45,
                    timer: 0.65,
                    isIndirectFreekick: true,
                  };
                  return;
                }
              }
            }
          }

          // First-time Aerial Header on incoming Crosses inside the penalty box (powered by Aerial + Strength duel!)
          const attackGoalX = p.side === 'home' ? PITCH_W : 0;
          const distToGoal = dist(p.x, p.y, attackGoalX, PITCH_H / 2);
          if (
            p.position !== 'GK' &&
            this.ball.passType === 'CROSS' &&
            this.ball.z >= 0.45 &&
            distToGoal < 16.5 &&
            Math.abs(p.y - PITCH_H / 2) < 14
          ) {
            const oppSide: 'home' | 'away' = p.side === 'home' ? 'away' : 'home';
            const nearestDef = this.findNearestOutfield(oppSide, p.x, p.y);
            const defContest = nearestDef && dist(p.x, p.y, nearestDef.x, nearestDef.y) < 3.4 ? nearestDef : null;
            const aerialEdge = defContest
              ? (p.aerial - defContest.aerial) * 0.032 + (p.strength - defContest.strength) * 0.015
              : (p.aerial - 10) * 0.025;
            const headerProb = clamp(
              (p.role === 'Target Forward' || p.role === 'Poacher' || p.role === 'Complete Forward' ? 0.74 : 0.54) +
                aerialEdge,
              0.24,
              0.92,
            );
            if (Math.random() < headerProb) {
              this.ball.prevTouchPlayerId = this.ball.lastTouchPlayerId;
              this.ball.prevTouchClubId = this.ball.lastTouchClubId;
              this.ball.lastTouchPlayerId = p.id;
              this.ball.lastTouchClubId = p.clubId;
              this.ball.passOffsideAtRelease = undefined;
              this.executeShot(
                p,
                distToGoal,
                nearestDef ? dist(p.x, p.y, nearestDef.x, nearestDef.y) : 5,
                false,
                false,
                'HEADER',
              );
              return;
            }
          }
        } else if (this.ball.lastTouchClubId && this.ball.lastTouchClubId !== p.clubId) {
          const st = p.side === 'home' ? this.homeStats : this.awayStats;
          st.interceptions++;
          p.interceptions++;
          p.pressRegains++;
          const passerPrev = this.ball.lastTouchPlayerId
            ? this.simPlayers.find((pl) => pl.id === this.ball.lastTouchPlayerId)
            : undefined;
          if (passerPrev && passerPrev.side !== p.side) {
            passerPrev.turnoversLost++;
            const lossProg = passerPrev.side === 'home' ? p.x / PITCH_W : (PITCH_W - p.x) / PITCH_W;
            const tBucket = passerPrev.side === 'home' ? this.homeTurnovers : this.awayTurnovers;
            if (lossProg < 0.34) tBucket.low++;
            else if (lossProg < 0.67) tBucket.mid++;
            else tBucket.high++;
          }
          if (p.side === 'home') {
            this.homePressAttempts++;
            this.homePressRegains++;
          } else {
            this.awayPressAttempts++;
            this.awayPressRegains++;
          }
          const inOwnBox =
            (p.side === 'home' && p.x < 19) || (p.side === 'away' && p.x > PITCH_W - 19);
          if (inOwnBox) {
            if (p.side === 'home') this.homeClearances++;
            else this.awayClearances++;
          }
          if (p.side === 'home') this.homeDefActions++;
          else this.awayDefActions++;
          p.rating = Math.min(9.9, p.rating + 0.14);
          // Clean turnover protection on interception prevents immediate ping-pong re-steal
          this.ball.turnoverProtectionTimer = 0.5;

          // GK clean aerial/loose-ball claim animation inside own penalty area
          if (p.position === 'GK' && (this.ball.z > 0.6 || this.ball.passType === 'CROSS')) {
            this.pitchEffects.push({
              kind: 'GK_CLAIM',
              x: p.x,
              y: p.y,
              timer: 0.65,
              maxTimer: 0.65,
            });
          }
        }

        const gkCanCatch =
          p.position === 'GK' &&
          this.isInsideOwnPenaltyBox(p.side, p.x, p.y) &&
          !wasTeammateFootBackpass;

        this.freeBallStallTimer = 0;
        this.ball.ownerId = p.id;
        this.ball.prevTouchPlayerId = this.ball.lastTouchPlayerId;
        this.ball.prevTouchClubId = this.ball.lastTouchClubId;
        this.ball.lastTouchPlayerId = p.id;
        this.ball.lastTouchClubId = p.clubId;
        this.ball.passFromId = null;
        this.ball.passTargetId = null;
        this.ball.passOffsideAtRelease = undefined;
        this.ball.shotInFlight = false;
        this.ball.shotMeta = undefined;
        this.ball.gkInHands = gkCanCatch;
        this.ball.gkHoldTimer = 0;
        if (gkCanCatch) {
          this.ball.z = 1.05;
          p.actionCooldown = 0.72;
          this.notifyGkHandsCatch(p.side);
        } else {
          // Stage 3 Ball Control Intelligence: evaluate incoming velocity, height, pressure, speed & attributes
          const oppSideForTouch: 'home' | 'away' = p.side === 'home' ? 'away' : 'home';
          const presserOnTouch = this.findNearestOutfield(oppSideForTouch, p.x, p.y);
          const presserDist = presserOnTouch ? dist(p.x, p.y, presserOnTouch.x, presserOnTouch.y) : 12;
          const underTightPress = presserDist < 4.4;
          const isOneTouchLinkRole = p.role === 'Target Forward' || p.role === 'False Nine';

          const incomingSpeed = Math.hypot(this.ball.vx, this.ball.vy);
          const receiverSpeed = Math.hypot(p.vx, p.vy);
          const incomingHeight = this.ball.z;
          const difficulty =
            clamp(incomingSpeed / 26, 0, 1.0) * 0.42 +
            clamp(incomingHeight / 2.6, 0, 1.0) * 0.28 +
            clamp(receiverSpeed / 8.5, 0, 1.0) * 0.16 +
            (underTightPress ? 0.26 : presserDist < 7.0 ? 0.1 : 0);
          const touchSkill = clamp(
            (p.firstTouch * 0.52 + p.composure * 0.24 + p.balance * 0.24) / 20,
            0.2,
            1.0,
          );
          const controlScore = clamp(touchSkill - difficulty * 0.48, 0.05, 1.0);

          // Heavy touch pop when difficulty overwhelms skill (never unfair ping-pong)
          const miscontrolChance =
            !wasTeammateFootBackpass && difficulty > 0.35
              ? clamp((0.62 - controlScore) * 0.28, 0, 0.16)
              : 0;
          if (Math.random() < miscontrolChance) {
            const dirAngle =
              receiverSpeed > 1.2
                ? Math.atan2(p.vy, p.vx)
                : Math.atan2(this.ball.vy || Math.sin(p.facing), this.ball.vx || Math.cos(p.facing));
            const popDist = clamp((1.0 - controlScore) * 1.45, 0.55, 1.45);
            this.ball.x = clamp(p.x + Math.cos(dirAngle) * popDist, 1.0, PITCH_W - 1.0);
            this.ball.y = clamp(p.y + Math.sin(dirAngle) * popDist, 1.0, PITCH_H - 1.0);
            // If extreme heavy touch under tight press, release briefly as a contestable loose ball
            if (underTightPress && controlScore < 0.34 && Math.random() < 0.32) {
              this.ball.ownerId = null;
              this.ball.vx = Math.cos(dirAngle) * clamp(3.6 + (1 - controlScore) * 3.0, 3.6, 6.2);
              this.ball.vy = Math.sin(dirAngle) * clamp(3.6 + (1 - controlScore) * 3.0, 3.6, 6.2);
              this.ball.z = Math.min(0.45, incomingHeight * 0.35);
              this.ball.vz = incomingHeight > 0.6 ? 1.8 : 0.6;
              this.ball.turnoverProtectionTimer = Math.max(this.ball.turnoverProtectionTimer ?? 0, 0.22);
            }
          }

          const touchDelay = clamp(
            0.20 - (touchSkill - 0.5) * 0.18 + difficulty * 0.14,
            0.05,
            0.32,
          );
          p.actionCooldown = wasTeammateFootBackpass
            ? 0.08
            : isOneTouchLinkRole && underTightPress && controlScore >= 0.42
            ? Math.min(0.09, touchDelay)
            : touchDelay;
        }
        break;
      }
    }

    // Anti-Stuck Free-Ball Watchdog: if loose ball stops rolling without an owner for > 1.8s,
    // cleanly recover possession to nearest eligible player so gameplay can NEVER freeze!
    if (!this.ball.ownerId && !this.ball.shotInFlight) {
      if (ballHorizSpeed < 0.45 && this.ball.z <= 0.15) {
        this.freeBallStallTimer += dt;
        if (this.freeBallStallTimer >= 1.8) {
          this.freeBallStallTimer = 0;
          const nearestAny = this.simPlayers
            .filter((pl) => !pl.redCard)
            .sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y))[0];
          if (nearestAny) {
            this.ball.x = clamp(this.ball.x, 1.8, PITCH_W - 1.8);
            this.ball.y = clamp(this.ball.y, 1.8, PITCH_H - 1.8);
            this.ball.ownerId = nearestAny.id;
            this.ball.lastTouchPlayerId = nearestAny.id;
            this.ball.lastTouchClubId = nearestAny.clubId;
            this.ball.passFromId = null;
            this.ball.passTargetId = null;
            this.ball.passOffsideAtRelease = undefined;
            nearestAny.actionCooldown = 0.05;
          }
        }
      } else {
        this.freeBallStallTimer = 0;
      }
    }
  }

  private commitConfirmedGoal(
    attackingRight: boolean,
    meta: NonNullable<SimBall['shotMeta']>,
    assisterId?: string,
    isPenalty = false,
  ) {
    const defSide = attackingRight ? 'away' : 'home';
    const shooter = this.simPlayers.find((p) => p.id === meta.shooterId);
    if (attackingRight) this.homeGoals++;
    else this.awayGoals++;

    // Record conceded goal on all on-pitch defenders & GK for real-life rating accountability
    for (const dp of this.simPlayers) {
      if (dp.side === defSide && !dp.redCard) {
        dp.goalsConceded++;
      }
    }

    if (shooter && !meta.isOwnGoal) {
      shooter.goals++;
    }

    const assister = assisterId ? this.simPlayers.find((p) => p.id === assisterId) : undefined;
    if (assister && !meta.isOwnGoal) {
      assister.assists++;
    }
    this.recomputeNormalizedRatings();

    if (!meta.isOwnGoal) {
      const attStats = attackingRight ? this.homeStats : this.awayStats;
      if (meta.isNonShotCrossing) {
        attStats.shots++;
        attStats.xG = Number((attStats.xG + meta.xG).toFixed(2));
        if (shooter) {
          shooter.shots++;
          shooter.xG = Number((shooter.xG + meta.xG).toFixed(2));
        }
      }
      if (!meta.outcomeRecorded) {
        attStats.shotsOnTarget++;
        if (shooter) shooter.shotsOnTarget++;
      }
    }

    if (!meta.isOwnGoal && !meta.outcomeRecorded) {
      meta.outcomeRecorded = true;
      this.shots.push({
        id: meta.shotId ?? `sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        minute: this.getMinute(),
        clubId: meta.clubId,
        playerId: meta.shooterId,
        playerName: meta.shooterName,
        x: meta.originX,
        y: meta.originY,
        xG: meta.xG,
        outcome: 'Goal',
      });
    }

    const club = attackingRight ? this.homeClub : this.awayClub;
    const scoreStr = `(${this.homeGoals}-${this.awayGoals})`;
    const fl = meta.flavor ?? (isPenalty ? 'PENALTY' : 'LOW_FINISH');
    const scenarioPrefixId = meta.scenarioTagId ? `[${meta.scenarioTagId}] ` : '';
    const scenarioPrefixEn = meta.scenarioTagEn ? `[${meta.scenarioTagEn}] ` : '';
    let goalTextId: string;
    let goalTextEn: string;
    if (meta.isOwnGoal) {
      goalTextId = `GOL BUNUH DIRI! Sentuhan tak sengaja ${meta.shooterName} membuat bola masuk ke gawang sendiri untuk keunggulan ${club.name}! ${scoreStr}`;
      goalTextEn = `OWN GOAL! Unfortunate deflection off ${meta.shooterName} rolls across the line to gift ${club.name} a goal! ${scoreStr}`;
    } else if (fl === 'PENALTY' || isPenalty) {
      goalTextId = `GOL PENALTI! ${meta.shooterName} mengeksekusi penalti dengan tenang untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `PENALTY GOAL! ${meta.shooterName} buries it from the spot for ${club.name}! ${scoreStr}`;
    } else if (fl === 'FREE_KICK') {
      goalTextId = `GOL TENDANGAN BEBAS! Sepakan melengkung ${meta.shooterName} melewati pagar hidup untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `FREE-KICK GOLAZO! ${meta.shooterName} whips it over the wall into the corner for ${club.name}! ${scoreStr}`;
    } else if (fl === 'HEADER') {
      goalTextId = `${scenarioPrefixId}GOL SUNDULAN! ${meta.shooterName} melompat tinggi menyambut umpan ${assister?.name ?? 'silang'} untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `${scenarioPrefixEn}BULLET HEADER! ${meta.shooterName} rises highest to power home ${assister ? `${assister.name}'s cross` : 'the delivery'} for ${club.name}! ${scoreStr}`;
    } else if (fl === 'FINESSE_CURVE') {
      goalTextId = `${scenarioPrefixId}GOL FINESSE MELENGKUNG! ${meta.shooterName} melepaskan bola plessing indah ke sudut jauh untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `${scenarioPrefixEn}CURLING FINESSE! ${meta.shooterName} bends a sublime effort into the far corner for ${club.name}! ${scoreStr}`;
    } else if (fl === 'POWER_LONG') {
      goalTextId = `${scenarioPrefixId}ROKET JARAK JAUH! Tembakan keras ${meta.shooterName} dari luar kotak tak terbendung untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `${scenarioPrefixEn}LONG-RANGE THUNDERBOLT! ${meta.shooterName} unleashes an unstoppable strike from distance for ${club.name}! ${scoreStr}`;
    } else if (fl === 'CHIP_LOB') {
      goalTextId = `${scenarioPrefixId}GOL CHIP CERDIK! ${meta.shooterName} mencungkil bola melewati kiper yang maju untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `${scenarioPrefixEn}SUBLIME CHIP! ${meta.shooterName} delicately lobs the rushing keeper for ${club.name}! ${scoreStr}`;
    } else if (fl === 'REBOUND_TAPIN') {
      goalTextId = `GOL REBOUND! ${meta.shooterName} sigap menyambar bola muntah di muka gawang untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `POACHER'S REBOUND! ${meta.shooterName} reacts quickest to bury the loose rebound for ${club.name}! ${scoreStr}`;
    } else if (assister) {
      goalTextId = `${scenarioPrefixId}GOL! ${meta.shooterName} menuntaskan umpan terukur ${assister.name} dengan penyelesaian mendatar untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `${scenarioPrefixEn}GOAL! ${meta.shooterName} finishes a crisp assist from ${assister.name} with a low drive for ${club.name}! ${scoreStr}`;
    } else {
      goalTextId = `${scenarioPrefixId}GOL! Tembakan klinis ${meta.shooterName} menggetarkan jala lawan untuk ${club.name}! ${scoreStr}`;
      goalTextEn = `${scenarioPrefixEn}GOAL! Clinical strike by ${meta.shooterName} puts ${club.name} on the scoresheet! ${scoreStr}`;
    }

    this.pushEvent({
      type: 'Goal',
      clubId: club.id,
      playerId: meta.shooterId,
      assistPlayerId: assister?.id,
      textId: goalTextId,
      textEn: goalTextEn,
    });

    if (this.frozenClockSeconds === null) {
      this.frozenClockSeconds = this.matchSeconds;
    }
    this.setPieceTakerId = null;
    this.goalBanner = {
      scorer: meta.shooterName,
      clubName: club.name,
      minute: this.getMinute(),
      timer: 2.6,
    };
    this.onAudio?.('goal');
    this.crowdEnergy = 1.0;
    this.officials.referee.whistleTimer = 0.85;
    this.netRipple = {
      side: attackingRight ? 'right' : 'left',
      impactY: clamp(this.ball.y, PITCH_H / 2 - 3.6, PITCH_H / 2 + 3.6),
      intensity: 1.0,
      phase: 0,
    };

    // Launch live corner-flag & team-huddle celebration on the 2D pitch!
    const scoringSide: 'home' | 'away' = attackingRight ? 'home' : 'away';
    const cornerX = attackingRight ? PITCH_W - 3.2 : 3.2;
    const cornerY = (shooter?.y ?? PITCH_H / 2) < PITCH_H / 2 ? 3.5 : PITCH_H - 3.5;
    const huddleMates = this.simPlayers
      .filter((p) => p.side === scoringSide && !p.redCard && p.position !== 'GK' && p.id !== meta.shooterId)
      .sort((a, b) => dist(a.x, a.y, shooter?.x ?? cornerX, shooter?.y ?? cornerY) - dist(b.x, b.y, shooter?.x ?? cornerX, shooter?.y ?? cornerY))
      .slice(0, 4);

    if (shooter) shooter.celebrating = true;
    huddleMates.forEach((m) => {
      m.celebrating = true;
    });

    this.activeCelebration = {
      scorerId: meta.shooterId,
      scoringSide,
      clubPrimaryColor: club.primaryColor,
      clubSecondaryColor: club.secondaryColor,
      targetCornerX: cornerX,
      targetCornerY: cornerY,
      huddleIds: huddleMates.map((m) => m.id),
      timer: 1.95,
      maxTimer: 1.95,
      slideTrail: [],
    };
    this.cameraFlashTimer = 0.22;
    this.spawnCameraFlashBurst(9);

    this.activeCornerKick = null;
    this.activeKickoff = null;
    this.activeRestart = null;
    this.ball.shotInFlight = false;
    this.ball.shotMeta = undefined;
    this.ball.ownerId = null;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.z = 0.15;
    this.ball.x = attackingRight ? PITCH_W + 1.35 : -1.35;
    this.ball.y = clamp(this.ball.y, PITCH_H / 2 - 3.3, PITCH_H / 2 + 3.3);
    this.restartSide = defSide;
    this.restartTimer = 0;

    // Snapshot pre-goal build-up & strike frames and record ~1.15s celebration tail for Goal Replay
    if (this.pendingReplayGoal) {
      this.finalizePendingReplayClip();
    }
    const goalFrame = this.captureReplayFrame();
    this.replayBuffer.push(goalFrame);
    if (this.replayBuffer.length > this.REPLAY_MAX_BUFFER_FRAMES) {
      this.replayBuffer.shift();
    }
    const preFrames = this.replayBuffer.slice(-150);
    this.pendingReplayGoal = {
      id: `rep_${this.fixture.id}_${this.goalReplays.length + 1}_${this.getMinute()}`,
      minute: this.getMinute(),
      scoringSide,
      clubName: club.name,
      clubShortName: club.shortName,
      scorerId: meta.shooterId,
      scorerName: meta.shooterName,
      assisterName: assister?.name,
      xG: meta.xG,
      flavor: fl,
      scoreAfter: `${this.homeGoals}-${this.awayGoals}`,
      preFrames,
      tailFrames: [],
      tailRemaining: 1.12,
    };
  }

  private triggerGoalOffsideVarReview(
    attackingRight: boolean,
    meta: NonNullable<SimBall['shotMeta']>,
    assisterId: string | undefined,
    snap: Match2DEngine['lastPassOffsideSnapshot'],
  ) {
    if (this.frozenClockSeconds === null) {
      this.frozenClockSeconds = this.matchSeconds;
    }
    this.varChecksCount++;
    const club = attackingRight ? this.homeClub : this.awayClub;
    const defSide: 'home' | 'away' = attackingRight ? 'away' : 'home';

    // Wired strictly to actual 2D pass-release coordinates (marginal tolerance threshold: 0.08m)
    const isOffside = snap ? snap.marginMeters > 0.08 : Math.random() < 0.28;
    const marginCm = snap
      ? Math.round(clamp(snap.marginMeters * 100, -95, 95))
      : isOffside
      ? Math.round(8 + Math.random() * 24)
      : -Math.round(6 + Math.random() * 22);

    // Strictly align virtual offside line with the defending team's actual second-last defender!
    const defendersSorted = this.simPlayers
      .filter((p) => p.side === defSide && !p.redCard)
      .sort((a, b) => (defSide === 'home' ? a.x - b.x : b.x - a.x));
    const secondLastDef = defendersSorted[1] ?? defendersSorted[0];
    const liveDefX = this.computeSecondLastDefenderX(defSide);
    const defX = clamp(snap ? snap.defenderX : liveDefX, 6, PITCH_W - 6);
    const visualOffset = (isOffside ? 1 : -1) * clamp(Math.abs(marginCm) / 14, 0.65, 2.2);
    const attX = clamp(
      snap ? snap.attackerX : defX + (attackingRight ? visualOffset : -visualOffset),
      6,
      PITCH_W - 6,
    );
    const attY = snap ? clamp(snap.attackerY, 10, PITCH_H - 10) : clamp(meta.targetY, 14, PITCH_H - 14);
    const defY = snap
      ? clamp(snap.defenderY, 10, PITCH_H - 10)
      : secondLastDef
      ? clamp(secondLastDef.y, 10, PITCH_H - 10)
      : clamp(attY + (attY > PITCH_H / 2 ? -5 : 5), 14, PITCH_H - 14);

    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.shotInFlight = false;
    this.ball.shotMeta = undefined;
    this.ball.x = attackingRight ? PITCH_W + 0.6 : -0.6;

    this.pendingVarGoalContext = { attackingRight, meta, assisterId };
    this.pendingVarFoulContext = null;

    this.activeVarReview = {
      id: `var_${Date.now()}`,
      incidentType: 'GOAL_OFFSIDE',
      stage: 'CHECKING',
      timer: 0.95,
      minute: this.getMinute(),
      clubId: club.id,
      clubName: club.name,
      playerId: meta.shooterId,
      playerName: meta.shooterName,
      decisionOverturned: isOffside,
      headlineId: 'VAR CHECK · POSSIBLE OFFSIDE',
      headlineEn: 'VAR CHECK · POSSIBLE OFFSIDE',
      detailId: `Menganalisis garis offside virtual untuk gol ${meta.shooterName}...`,
      detailEn: `Calibrating virtual offside line for ${meta.shooterName}'s goal...`,
      offsideData: {
        attackerX: attX,
        attackerY: attY,
        defenderX: defX,
        defenderY: defY,
        marginCm,
        isOffside,
        attackingRight,
      },
    };
    this.onAudio?.('var');
    this.pushEvent({
      type: 'VAR',
      clubId: club.id,
      playerId: meta.shooterId,
      textId: `VAR CHECK: Memeriksa potensi offside pada gol ${meta.shooterName} (${club.shortName})...`,
      textEn: `VAR CHECK: Reviewing possible offside on ${meta.shooterName}'s goal (${club.shortName})...`,
    });
  }

  private triggerGoalLineTechReview(
    attackingRight: boolean,
    meta: NonNullable<SimBall['shotMeta']>,
    assisterId: string | undefined,
    crossY: number,
  ) {
    if (this.frozenClockSeconds === null) {
      this.frozenClockSeconds = this.matchSeconds;
    }
    this.varChecksCount++;
    const club = attackingRight ? this.homeClub : this.awayClub;
    const isGoal = Math.random() < 0.72;
    const crossingMm = isGoal
      ? Math.round(8 + Math.random() * 44)
      : -Math.round(4 + Math.random() * 26);

    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.shotInFlight = false;
    this.ball.shotMeta = undefined;
    this.ball.x = attackingRight ? PITCH_W : 0;
    this.ball.y = crossY;

    this.pendingVarGoalContext = { attackingRight, meta, assisterId };
    this.pendingVarFoulContext = null;

    this.activeVarReview = {
      id: `glt_${Date.now()}`,
      incidentType: 'GOAL_LINE_TECH',
      stage: 'CHECKING',
      timer: 0.95,
      minute: this.getMinute(),
      clubId: club.id,
      clubName: club.name,
      playerId: meta.shooterId,
      playerName: meta.shooterName,
      decisionOverturned: isGoal,
      headlineId: 'GOAL-LINE TECHNOLOGY · CHECKING',
      headlineEn: 'GOAL-LINE TECHNOLOGY · CHECKING',
      detailId: `Memverifikasi apakah bola ${meta.shooterName} melewati garis gawang sepenuhnya...`,
      detailEn: `Verifying whether ${meta.shooterName}'s effort crossed the goal line...`,
      goalLineData: {
        crossingMm,
        isGoal,
        attackingRight,
        ballY: crossY,
      },
    };
    this.onAudio?.('var');
    this.pushEvent({
      type: 'VAR',
      clubId: club.id,
      playerId: meta.shooterId,
      textId: `GOAL-LINE TECHNOLOGY: Memeriksa garis gawang atas peluang ${meta.shooterName}!`,
      textEn: `GOAL-LINE TECHNOLOGY: Checking the line on ${meta.shooterName}'s effort!`,
    });
  }

  private triggerPenaltyVarReview(victim: SimPlayer, offender: SimPlayer) {
    if (this.frozenClockSeconds === null) {
      this.frozenClockSeconds = this.matchSeconds;
    }
    this.varChecksCount++;
    const attackingClub = victim.side === 'home' ? this.homeClub : this.awayClub;
    const attackGoalX = victim.side === 'home' ? PITCH_W : 0;
    // Wired directly to exact 2D 18-yard-box coordinates!
    const strictlyInsideBox =
      Math.abs(victim.x - attackGoalX) <= 16.5 && Math.abs(victim.y - PITCH_H / 2) <= 20.15;
    const awarded = strictlyInsideBox && Math.random() < 0.78;
    const isOutsideBox = !strictlyInsideBox;

    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.ownerId = null;

    this.pendingVarGoalContext = null;
    this.pendingVarFoulContext = {
      incidentType: 'PENALTY',
      attackingSide: victim.side,
      offenderId: offender.id,
      victimId: victim.id,
      awarded,
      spotX: victim.x,
      spotY: victim.y,
      isOutsideBox,
    };

    this.activeVarReview = {
      id: `var_${Date.now()}`,
      incidentType: 'PENALTY',
      stage: 'CHECKING',
      timer: 0.95,
      minute: this.getMinute(),
      clubId: attackingClub.id,
      clubName: attackingClub.name,
      playerId: victim.id,
      playerName: victim.name,
      decisionOverturned: awarded,
      headlineId: isOutsideBox ? 'VAR · CEK GARIS KOTAK 16M' : 'VAR · TINJAUAN PENALTI',
      headlineEn: isOutsideBox ? 'VAR · PENALTY AREA LINE CHECK' : 'VAR · POSSIBLE PENALTY REVIEW',
      detailId: `Meninjau posisi kontak tekel ${offender.name} terhadap ${victim.name} di area kotak 16m...`,
      detailEn: `Reviewing exact 18-yard-box coordinates of ${offender.name}'s challenge on ${victim.name}...`,
      spotX: victim.x,
      spotY: victim.y,
    };
    this.onAudio?.('var');
    this.pushEvent({
      type: 'VAR',
      clubId: attackingClub.id,
      playerId: victim.id,
      textId: `VAR memeriksa potensi PENALTI setelah ${victim.name} dijatuhkan ${offender.name} di area kotak penalti!`,
      textEn: `VAR reviewing a possible PENALTY after ${offender.name} brings down ${victim.name} near the 18-yard box!`,
    });
  }

  private triggerRedCardVarReview(victim: SimPlayer, offender: SimPlayer, isDogso = false) {
    if (this.frozenClockSeconds === null) {
      this.frozenClockSeconds = this.matchSeconds;
    }
    this.varChecksCount++;
    this.varRedCardUsed = true;
    const defClub = offender.side === 'home' ? this.homeClub : this.awayClub;
    const redGiven = isDogso ? Math.random() < 0.78 : Math.random() < 0.52;

    this.ball.vx = 0;
    this.ball.vy = 0;

    this.pendingVarGoalContext = null;
    this.pendingVarFoulContext = {
      incidentType: 'RED_CARD',
      attackingSide: victim.side,
      offenderId: offender.id,
      victimId: victim.id,
      awarded: redGiven,
      spotX: victim.x,
      spotY: victim.y,
      isDogso,
    };

    this.activeVarReview = {
      id: `var_${Date.now()}`,
      incidentType: 'RED_CARD',
      stage: 'CHECKING',
      timer: 0.95,
      minute: this.getMinute(),
      clubId: defClub.id,
      clubName: defClub.name,
      playerId: offender.id,
      playerName: offender.name,
      decisionOverturned: redGiven,
      headlineId: isDogso ? 'VAR · TINJAUAN DOGSO / KARTU MERAH' : 'VAR · TINJAUAN KARTU MERAH',
      headlineEn: isDogso ? 'VAR · DOGSO / RED CARD REVIEW' : 'VAR · POSSIBLE RED CARD REVIEW',
      detailId: isDogso
        ? `Memeriksa pelanggaran orang terakhir (DOGSO) oleh ${offender.name} terhadap ${victim.name}...`
        : `Memeriksa pelanggaran keras (Serious Foul Play) oleh ${offender.name}...`,
      detailEn: isDogso
        ? `Reviewing last-man DOGSO foul by ${offender.name} on ${victim.name}...`
        : `Reviewing reckless challenge (Serious Foul Play) by ${offender.name}...`,
      spotX: offender.x,
      spotY: offender.y,
    };
    this.onAudio?.('var');
    this.pushEvent({
      type: 'VAR',
      clubId: defClub.id,
      playerId: offender.id,
      textId: isDogso
        ? `Wasit meninjau layar VAR untuk potensi KARTU MERAH (DOGSO) terhadap ${offender.name}!`
        : `Wasit meninjau layar VAR untuk potensi KARTU MERAH terhadap ${offender.name}!`,
      textEn: isDogso
        ? `Referee reviewing VAR monitor for a possible DOGSO RED CARD on ${offender.name}!`
        : `Referee reviewing pitchside VAR monitor for a possible RED CARD on ${offender.name}!`,
    });
  }

  private applyVarDecisionAnnouncement() {
    const varState = this.activeVarReview;
    if (!varState) return;

    if (varState.incidentType === 'GOAL_LINE_TECH' && varState.goalLineData) {
      if (varState.goalLineData.isGoal) {
        varState.headlineId = 'GOAL-LINE TECH · GOAL CONFIRMED';
        varState.headlineEn = 'GOAL-LINE TECH · GOAL CONFIRMED';
        varState.detailId = `Bola melewati garis gawang sepenuhnya (+${Math.abs(varState.goalLineData.crossingMm)}mm). Gol disahkan!`;
        varState.detailEn = `Whole ball crossed the line (+${Math.abs(varState.goalLineData.crossingMm)}mm). Goal confirmed!`;
      } else {
        varState.headlineId = 'GOAL-LINE TECH · NO GOAL';
        varState.headlineEn = 'GOAL-LINE TECH · NO GOAL';
        varState.detailId = `Bola belum melewati garis gawang (-${Math.abs(varState.goalLineData.crossingMm)}mm). Tidak ada gol!`;
        varState.detailEn = `Ball did not cross the line (-${Math.abs(varState.goalLineData.crossingMm)}mm). No goal!`;
      }
    } else if (varState.incidentType === 'GOAL_OFFSIDE' && varState.offsideData) {
      if (varState.decisionOverturned) {
        varState.headlineId = 'NO GOAL - OFFSIDE';
        varState.headlineEn = 'NO GOAL - OFFSIDE';
        varState.detailId = `${varState.playerName} berada dalam posisi offside di depan bek terakhir.`;
        varState.detailEn = `${varState.playerName} detected in an offside position ahead of the last defender.`;
      } else {
        varState.headlineId = 'GOAL CONFIRMED';
        varState.headlineEn = 'GOAL CONFIRMED';
        varState.detailId = `${varState.playerName} dinyatakan onside. Gol disahkan!`;
        varState.detailEn = `${varState.playerName} confirmed onside. Goal stands!`;
      }
    } else if (varState.incidentType === 'PENALTY') {
      if (varState.decisionOverturned) {
        varState.headlineId = 'PENALTY AWARDED';
        varState.headlineEn = 'PENALTY AWARDED';
        varState.detailId = `Pelanggaran terkonfirmasi di kotak penalti untuk ${varState.clubName}.`;
        varState.detailEn = `Foul confirmed inside the area. Penalty kick to ${varState.clubName}!`;
        this.onAudio?.('penalty');
      } else {
        varState.headlineId = 'NO PENALTY';
        varState.headlineEn = 'NO PENALTY';
        varState.detailId = 'Kontak dinilai bersih oleh wasit VAR. Permainan dilanjutkan.';
        varState.detailEn = 'Minimal contact confirmed by VAR. Play resumes.';
      }
    } else if (varState.incidentType === 'RED_CARD') {
      if (varState.decisionOverturned) {
        varState.headlineId = 'CARD UPGRADED TO RED';
        varState.headlineEn = 'CARD UPGRADED TO RED';
        varState.detailId = `${varState.playerName} diusir keluar lapangan! Tim bermain dengan 10 pemain.`;
        varState.detailEn = `${varState.playerName} is sent off! Team reduced to 10 men.`;
        this.onAudio?.('penalty');
      } else {
        varState.headlineId = 'YELLOW CARD ONLY';
        varState.headlineEn = 'YELLOW CARD ONLY';
        varState.detailId = `Tidak cukup unsur kartu merah. ${varState.playerName} diberi kartu kuning.`;
        varState.detailEn = `Threshold for red card not met. Yellow card shown to ${varState.playerName}.`;
      }
    }
  }

  public applyVarManagerReaction(reaction: VARManagerReaction): void {
    const vr = this.activeVarReview;
    if (!vr || vr.managerReaction) return;
    vr.managerReaction = reaction;

    const userClub = this.userSide === 'home' ? this.homeClub : this.awayClub;
    if (reaction === 'PROTEST_REF') {
      // Fires up squad determination/tempo slightly, small chance of touchline caution
      this.crowdEnergy = Math.min(1, this.crowdEnergy + 0.35);
      if (this.userSide === 'home') {
        this.homeShoutBoost = Math.max(this.homeShoutBoost, 1.05);
        this.homeShoutTimer = Math.max(this.homeShoutTimer, 110);
      }
      this.pushEvent({
        type: 'VAR',
        clubId: userClub.id,
        textId: `Manajer ${userClub.shortName} melancarkan protes keras ke ofisial keempat terkait tinjauan VAR! Stadion bergemuruh.`,
        textEn: `${userClub.shortName} manager passionately protests the VAR check to the fourth official! The crowd erupts.`,
      });
    } else {
      // Keeps squad composed and focused defensively
      this.simPlayers
        .filter((p) => p.side === this.userSide && !p.redCard)
        .forEach((p) => {
          p.stamina = clamp(p.stamina + 1.5, 22, 100);
        });
      this.pushEvent({
        type: 'VAR',
        clubId: userClub.id,
        textId: `Manajer ${userClub.shortName} menenangkan pemain di pinggir lapangan agar tetap fokus apa pun keputusan VAR.`,
        textEn: `${userClub.shortName} manager calms the players from the touchline to maintain focus regardless of the VAR call.`,
      });
    }
  }

  private finalizeVarOutcome() {
    const varState = this.activeVarReview;
    const goalCtx = this.pendingVarGoalContext;
    const foulCtx = this.pendingVarFoulContext;

    this.activeVarReview = null;
    this.pendingVarGoalContext = null;
    this.pendingVarFoulContext = null;

    if (!varState) return;

    this.varLog.push({
      minute: varState.minute,
      incidentType: varState.incidentType,
      clubId: varState.clubId,
      playerName: varState.playerName,
      decisionOverturned: varState.decisionOverturned,
      headlineId: varState.headlineId,
      headlineEn: varState.headlineEn,
      managerReaction: varState.managerReaction,
    });

    const unfreezeClock = () => {
      if (this.frozenClockSeconds !== null) {
        this.matchSeconds = this.frozenClockSeconds;
        this.frozenClockSeconds = null;
      }
    };

    if (varState.incidentType === 'GOAL_LINE_TECH' && goalCtx) {
      if (varState.goalLineData?.isGoal) {
        this.pushEvent({
          type: 'VAR',
          clubId: goalCtx.meta.clubId,
          playerId: goalCtx.meta.shooterId,
          textId: `GOAL-LINE TECH: GOAL CONFIRMED! Bola ${goalCtx.meta.shooterName} melewati garis.`,
          textEn: `GOAL-LINE TECH: GOAL CONFIRMED! ${goalCtx.meta.shooterName}'s effort crossed the line.`,
        });
        this.commitConfirmedGoal(goalCtx.attackingRight, goalCtx.meta, goalCtx.assisterId, false);
      } else {
        unfreezeClock();
        const defSide = goalCtx.attackingRight ? 'away' : 'home';
        if (!goalCtx.meta.isOwnGoal && !goalCtx.meta.isNonShotCrossing && !goalCtx.meta.outcomeRecorded) {
          goalCtx.meta.outcomeRecorded = true;
          this.shots.push({
            id: goalCtx.meta.shotId ?? `sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            minute: this.getMinute(),
            clubId: goalCtx.meta.clubId,
            playerId: goalCtx.meta.shooterId,
            playerName: goalCtx.meta.shooterName,
            x: goalCtx.meta.originX,
            y: goalCtx.meta.originY,
            xG: goalCtx.meta.xG,
            outcome: 'Blocked',
          });
        }
        this.pushEvent({
          type: 'VAR',
          clubId: goalCtx.meta.clubId,
          playerId: goalCtx.meta.shooterId,
          textId: `GOAL-LINE TECH: NO GOAL! Bola disapu tepat di garis gawang.`,
          textEn: `GOAL-LINE TECH: NO GOAL! Cleared agonizingly off the goal line.`,
        });
        this.giveGoalKick(defSide);
      }
      return;
    }

    if (varState.incidentType === 'GOAL_OFFSIDE' && goalCtx) {
      if (varState.decisionOverturned) {
        unfreezeClock();
        const defSide = goalCtx.attackingRight ? 'away' : 'home';
        if (!goalCtx.meta.isOwnGoal && !goalCtx.meta.isNonShotCrossing) {
          const attStats = goalCtx.attackingRight ? this.homeStats : this.awayStats;
          const shooter = this.simPlayers.find((p) => p.id === goalCtx.meta.shooterId);
          attStats.shots = Math.max(0, attStats.shots - 1);
          attStats.xG = Math.max(0, Number((attStats.xG - goalCtx.meta.xG).toFixed(2)));
          if (goalCtx.meta.xG >= 0.18) {
            attStats.bigChances = Math.max(0, attStats.bigChances - 1);
          }
          if (shooter) {
            shooter.shots = Math.max(0, shooter.shots - 1);
            shooter.xG = Math.max(0, Number((shooter.xG - goalCtx.meta.xG).toFixed(2)));
            if (!goalCtx.meta.isPenaltyShot) {
              shooter.npxG = Math.max(0, Number((shooter.npxG - goalCtx.meta.xG).toFixed(2)));
            }
          }
        }
        this.pushEvent({
          type: 'VAR',
          clubId: goalCtx.meta.clubId,
          playerId: goalCtx.meta.shooterId,
          textId: `VAR: NO GOAL - OFFSIDE! Gol ${goalCtx.meta.shooterName} dianulir.`,
          textEn: `VAR: NO GOAL - OFFSIDE! ${goalCtx.meta.shooterName}'s goal disallowed.`,
        });
        this.giveGoalKick(defSide);
      } else {
        this.commitConfirmedGoal(goalCtx.attackingRight, goalCtx.meta, goalCtx.assisterId, false);
      }
      return;
    }

    unfreezeClock();

    if (varState.incidentType === 'PENALTY' && foulCtx) {
      const offender = this.simPlayers.find((p) => p.id === foulCtx.offenderId);
      if (foulCtx.awarded) {
        if (offender && !offender.yellowCard) {
          this.issueYellowCard(offender);
        }
        this.setupLivePenaltyKick(foulCtx.attackingSide);
      } else if (foulCtx.isOutsideBox) {
        // Authentic FIFA VAR protocol: foul occurred just outside the 18-yard box -> Direct Free Kick at edge of area!
        const fkX =
          foulCtx.attackingSide === 'home'
            ? clamp(Math.min(PITCH_W - 17.4, foulCtx.spotX ?? PITCH_W - 17.5), 18, PITCH_W - 17.4)
            : clamp(Math.max(17.4, foulCtx.spotX ?? 17.5), 17.4, PITCH_W - 18);
        const fkY = clamp(foulCtx.spotY ?? PITCH_H / 2, 10, PITCH_H - 10);
        this.pushEvent({
          type: 'VAR',
          clubId: varState.clubId,
          textId: 'VAR: Pelanggaran terjadi tepat di luar kotak penalti! Tendangan bebas langsung diberikan.',
          textEn: 'VAR: Foul confirmed just outside the 18-yard box! Direct free-kick awarded on the edge of the area.',
        });
        this.setupDirectFreeKick(foulCtx.attackingSide, fkX, fkY);
      } else {
        const defSide = foulCtx.attackingSide === 'home' ? 'away' : 'home';
        this.pushEvent({
          type: 'VAR',
          clubId: varState.clubId,
          textId: 'VAR: Bukan penalti. Permainan dilanjutkan dari lini pertahanan.',
          textEn: 'VAR: No penalty awarded. Defending side resumes possession.',
        });
        this.giveGoalKick(defSide);
      }
      return;
    }

    if (varState.incidentType === 'RED_CARD' && foulCtx) {
      const offender = this.simPlayers.find((p) => p.id === foulCtx.offenderId);
      const victim = this.simPlayers.find((p) => p.id === foulCtx.victimId);
      if (offender) {
        if (foulCtx.awarded) {
          offender.redCard = true;
          offender.rating = Math.max(4.5, offender.rating - 1.4);
          this.officials.referee.whistleTimer = 0.9;
          this.officials.referee.cardPopup = {
            type: 'RED',
            playerId: offender.id,
            playerName: offender.name.split(' ').slice(-1)[0],
            x: offender.x,
            y: offender.y,
            timer: 1.9,
          };
          this.pushEvent({
            type: 'RedCard',
            clubId: offender.clubId,
            playerId: offender.id,
            textId: foulCtx.isDogso
              ? `KARTU MERAH (VAR · DOGSO)! ${offender.name} diusir keluar lapangan karena pelanggaran orang terakhir!`
              : `KARTU MERAH (VAR)! ${offender.name} diusir keluar lapangan usai tekel berbahaya!`,
            textEn: foulCtx.isDogso
              ? `RED CARD (VAR · DOGSO)! ${offender.name} is sent off for denying an obvious goal-scoring opportunity!`
              : `RED CARD (VAR)! ${offender.name} is sent off for serious foul play!`,
          });
          this.handlePlayerSentOff(offender);
        } else if (!offender.yellowCard) {
          offender.yellowCardsCount += 1;
          offender.yellowCard = true;
          if (this.getMinute() <= 45) {
            offender.firstHalfYellow = true;
          }
          offender.rating = Math.max(4.5, offender.rating - 0.3);
          this.officials.referee.cardPopup = {
            type: 'YELLOW',
            playerId: offender.id,
            playerName: offender.name.split(' ').slice(-1)[0],
            x: offender.x,
            y: offender.y,
            timer: 1.5,
          };
          this.pushEvent({
            type: 'YellowCard',
            clubId: offender.clubId,
            playerId: offender.id,
            textId: `VAR: Kartu kuning untuk ${offender.name}. Selamat dari hukuman kartu merah.`,
            textEn: `VAR: Yellow card for ${offender.name}. Escapes a direct red card.`,
          });
        }
      }
      const fkSpotX = foulCtx.spotX ?? victim?.x ?? PITCH_W / 2;
      const fkSpotY = foulCtx.spotY ?? victim?.y ?? PITCH_H / 2;
      const attGoalX = foulCtx.attackingSide === 'home' ? PITCH_W : 0;
      if (dist(fkSpotX, fkSpotY, attGoalX, PITCH_H / 2) <= 32) {
        this.setupDirectFreeKick(foulCtx.attackingSide, fkSpotX, fkSpotY);
      } else if (victim && !victim.redCard) {
        this.ball.ownerId = victim.id;
        this.ball.lastTouchPlayerId = victim.id;
        this.ball.lastTouchClubId = victim.clubId;
        victim.actionCooldown = 0.25;
      }
    }
  }

  private setupLivePenaltyKick(attackingSide: 'home' | 'away') {
    const defSide = attackingSide === 'home' ? 'away' : 'home';
    const spotX = attackingSide === 'home' ? PITCH_W - 11 : 11;
    const gkX = attackingSide === 'home' ? PITCH_W - 1.2 : 1.2;
    const edgeBoxX = attackingSide === 'home' ? PITCH_W - 19.5 : 19.5;

    // Pick club's designated Penalty Taker (or best finishing + composure)
    const club = attackingSide === 'home' ? this.homeClub : this.awayClub;
    const candidates = this.simPlayers.filter((p) => p.side === attackingSide && !p.redCard && p.position !== 'GK');
    const penQueue = club.setPieceTakers?.penaltyPriority ?? [];
    const designatedPen =
      penQueue.map((id) => candidates.find((p) => p.id === id)).find(Boolean) ??
      (club.setPieceTakers?.penaltyTakerId
        ? candidates.find((p) => p.id === club.setPieceTakers?.penaltyTakerId)
        : undefined);
    const taker =
      designatedPen ??
      candidates.sort(
        (a, b) =>
          (b.finishing + b.composure + (b.position === 'ST' ? 4 : 0)) -
          (a.finishing + a.composure + (a.position === 'ST' ? 4 : 0)),
      )[0] ??
      candidates[0];
    const gk = this.getDefendingGoalkeeper(defSide);

    if (!taker || !gk) {
      this.giveGoalKick(defSide);
      return;
    }

    // Position all players cleanly around the edge of the penalty arc
    let idx = 0;
    for (const p of this.simPlayers) {
      if (p.redCard) continue;
      p.vx = 0;
      p.vy = 0;
      if (p.id === taker.id) {
        p.x = attackingSide === 'home' ? spotX - 2.6 : spotX + 2.6;
        p.y = PITCH_H / 2;
      } else if (p.id === gk.id) {
        p.x = gkX;
        p.y = PITCH_H / 2;
      } else if (p.position === 'GK') {
        p.x = attackingSide === 'home' ? 5 : PITCH_W - 5;
        p.y = PITCH_H / 2;
      } else {
        // FIFA Law 14: ALL other players strictly outside the 16.5m penalty box AND 9.15m penalty arc!
        const spreadY = 12 + ((idx * 5.2) % 44);
        let px = attackingSide === 'home'
          ? edgeBoxX - (p.side === attackingSide ? 3.0 : 1.4)
          : edgeBoxX + (p.side === attackingSide ? 3.0 : 1.4);
        const py = clamp(spreadY, 10, PITCH_H - 10);
        // Push clear of the 9.15m penalty arc centered on the 11m penalty spot
        const arcDist = dist(px, py, spotX, PITCH_H / 2);
        if (arcDist < 9.8) {
          px = attackingSide === 'home' ? Math.min(px, spotX - 10.2) : Math.max(px, spotX + 10.2);
        }
        p.x = clamp(px, 8, PITCH_W - 8);
        p.y = py;
        p.facing = Math.atan2(PITCH_H / 2 - p.y, spotX - p.x);
        idx++;
      }
    }

    this.ball.x = spotX;
    this.ball.y = PITCH_H / 2;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.ownerId = null;
    this.ball.shotInFlight = false;
    this.ball.passFromId = null;
    this.ball.passTargetId = null;

    this.pendingPenalty = {
      attackingSide,
      takerId: taker.id,
      gkId: gk.id,
      timer: 0.85,
      kicked: false,
    };

    this.pushEvent({
      type: 'Penalty',
      clubId: club.id,
      playerId: taker.id,
      textId: `PENALTI untuk ${club.name}! ${taker.name} bersiap menghadapi ${gk.name} dari titik putih.`,
      textEn: `PENALTY for ${club.name}! ${taker.name} steps up from 11 meters against ${gk.name}.`,
    });
  }

  private executePenaltyKickShot() {
    if (!this.pendingPenalty) return;
    const pen = this.pendingPenalty;
    let taker = this.simPlayers.find((p) => p.id === pen.takerId && !p.redCard);
    if (!taker) {
      taker = this.simPlayers.find((p) => p.side === pen.attackingSide && !p.redCard && p.position !== 'GK');
    }
    const gk = this.simPlayers.find((p) => p.id === pen.gkId && !p.redCard);
    if (!taker) {
      this.pendingPenalty = null;
      return;
    }

    const spotX = pen.attackingSide === 'home' ? PITCH_W - 11 : 11;
    taker.x = spotX;
    taker.y = PITCH_H / 2;
    taker.vx = 0;
    taker.vy = 0;
    this.ball.x = spotX;
    this.ball.y = PITCH_H / 2;
    this.ball.lastTouchPlayerId = taker.id;
    this.ball.lastTouchClubId = taker.clubId;
    this.ball.prevTouchPlayerId = null;
    this.ball.prevTouchClubId = null;

    // Reactive goalkeeper penalty guess dive (smooth animation & velocity — zero teleport!)
    if (gk) {
      const guessDir = Math.random() < 0.5 ? -1 : 1;
      gk.diveTimer = 0.68;
      gk.diveDirY = guessDir;
      gk.diveReach = 0.72;
      gk.vy = guessDir * 7.8;
    }

    pen.kicked = true;
    this.executeShot(taker, 11, 10, true);
  }

  private setupCornerKick(attackingSide: 'home' | 'away', cornerSide: 'top' | 'bottom') {
    const defSide: 'home' | 'away' = attackingSide === 'home' ? 'away' : 'home';
    const attClub = attackingSide === 'home' ? this.homeClub : this.awayClub;
    const attStats = attackingSide === 'home' ? this.homeStats : this.awayStats;
    attStats.corners++;

    const attackingRight = attackingSide === 'home';
    const spotX = attackingRight ? PITCH_W - 1.2 : 1.2;
    const spotY = cornerSide === 'top' ? 1.4 : PITCH_H - 1.4;
    const goalX = attackingRight ? PITCH_W : 0;
    const dir = attackingRight ? 1 : -1;

    // Determine whether this is the club's Left or Right corner from the attacker's perspective
    const isLeftCorner = attackingRight ? cornerSide === 'top' : cornerSide === 'bottom';
    const cornerQueue = isLeftCorner
      ? attClub.setPieceTakers?.cornerLeftPriority ?? []
      : attClub.setPieceTakers?.cornerRightPriority ?? [];
    const preferredTakerId = isLeftCorner
      ? attClub.setPieceTakers?.cornerLeftId
      : attClub.setPieceTakers?.cornerRightId;

    const attOutfield = this.simPlayers.filter(
      (p) => p.side === attackingSide && !p.redCard && p.position !== 'GK',
    );
    const designatedCorner =
      cornerQueue.map((id) => attOutfield.find((p) => p.id === id)).find(Boolean) ??
      attOutfield.find((p) => p.id === preferredTakerId);
    const bestCornerSpecialist = [...attOutfield].sort(
      (a, b) =>
        b.setPieceRating - a.setPieceRating ||
        b.crossing * 1.4 + b.passing - (a.crossing * 1.4 + a.passing),
    )[0];
    const taker =
      designatedCorner &&
      (designatedCorner.setPieceRating >= 13 || (bestCornerSpecialist?.setPieceRating ?? 0) < 15)
        ? designatedCorner
        : bestCornerSpecialist;

    if (!taker) {
      this.giveGoalKick(defSide);
      return;
    }

    const swingPref = isLeftCorner
      ? attClub.setPieceTakers?.cornerLeftSwing ?? 'INSWINGER'
      : attClub.setPieceTakers?.cornerRightSwing ?? 'INSWINGER';
    const swingMode: 'INSWINGER' | 'OUTSWINGER' =
      swingPref === 'OUTSWINGER'
        ? 'OUTSWINGER'
        : swingPref === 'MIXED'
        ? (Math.random() < 0.5 ? 'INSWINGER' : 'OUTSWINGER')
        : 'INSWINGER';

    const routine: CornerRoutine = attClub.setPieceTakers?.cornerRoutine ?? 'NEAR_POST';
    const boxCandidates = attOutfield.filter((p) => p.id !== taker.id);
    const targetPlayer =
      boxCandidates.find((p) => p.id === attClub.setPieceTakers?.cornerTargetId) ??
      [...boxCandidates].sort((a, b) => (b.position === 'CB' || b.position === 'ST' ? 10 : 0) + b.ca - ((a.position === 'CB' || a.position === 'ST' ? 10 : 0) + a.ca))[0] ??
      null;

    // Select short corner option if SHORT_CORNER routine is active (honoring specialist assignment)
    const shortOption =
      routine === 'SHORT_CORNER'
        ? boxCandidates.find((p) => p.id === attClub.setPieceTakers?.shortOptionPlayerId && p.id !== targetPlayer?.id) ??
          boxCandidates.find((p) => p.id !== targetPlayer?.id && (p.position === 'CM' || p.position === 'AM' || p.position === 'LW' || p.position === 'RW')) ??
          boxCandidates.find((p) => p.id !== targetPlayer?.id) ??
          null
        : null;

    // Compute routine delivery target coordinates inside the penalty area
    const nearY = cornerSide === 'top' ? PITCH_H / 2 - 4.4 : PITCH_H / 2 + 4.4;
    const farY = cornerSide === 'top' ? PITCH_H / 2 + 4.8 : PITCH_H / 2 - 4.8;
    const deliveryX =
      routine === 'SHORT_CORNER'
        ? goalX - dir * 9.5
        : routine === 'NEAR_POST'
        ? goalX - dir * 7.2
        : routine === 'FAR_POST'
        ? goalX - dir * 9.8
        : goalX - dir * 10.6;
    const deliveryY =
      routine === 'SHORT_CORNER'
        ? cornerSide === 'top'
          ? 9.5
          : PITCH_H - 9.5
        : routine === 'NEAR_POST'
        ? nearY
        : routine === 'FAR_POST'
        ? farY
        : PITCH_H / 2;

    const assignments: Record<string, { x: number; y: number }> = {};
    assignments[taker.id] = { x: spotX, y: spotY };

    // Attacking choreography: 2 rest defenders stay near halfway, 1 edge-of-box shooter, others attack box slots
    const restDefenders = [...boxCandidates]
      .filter((p) => p.id !== targetPlayer?.id && p.id !== shortOption?.id)
      .sort((a, b) => (a.position === 'LB' || a.position === 'RB' || a.position === 'DM' ? -10 : 0) - (b.position === 'LB' || b.position === 'RB' || b.position === 'DM' ? -10 : 0))
      .slice(0, 2);
    const restIds = new Set(restDefenders.map((p) => p.id));

    if (targetPlayer) {
      assignments[targetPlayer.id] = {
        x: clamp(deliveryX - dir * 1.4, 5, PITCH_W - 5),
        y: clamp(deliveryY, 14, PITCH_H - 14),
      };
    }
    if (shortOption) {
      assignments[shortOption.id] = {
        x: clamp(goalX - dir * 8.5, 5, PITCH_W - 5),
        y: cornerSide === 'top' ? 9.5 : PITCH_H - 9.5,
      };
    }

    const boxSlots = [
      { x: goalX - dir * 6.8, y: nearY },
      { x: goalX - dir * 10.5, y: PITCH_H / 2 },
      { x: goalX - dir * 9.2, y: farY },
      { x: goalX - dir * 13.5, y: PITCH_H / 2 - 5.5 },
      { x: goalX - dir * 18.0, y: PITCH_H / 2 + 2.5 },
    ];
    // Respect Set-Piece Studio 3.0 specialist role assignments when players are on the pitch
    const nearPostSpec = attClub.setPieceTakers?.nearPostPlayerId;
    const farPostSpec = attClub.setPieceTakers?.farPostPlayerId;
    const edgeBoxSpec = attClub.setPieceTakers?.edgeBoxPlayerId;
    const stayBackSpec = attClub.setPieceTakers?.stayBackPlayerId;

    let slotCursor = 0;
    for (const p of boxCandidates) {
      if (p.id === targetPlayer?.id || p.id === shortOption?.id) continue;
      if (p.id === stayBackSpec || restIds.has(p.id)) {
        const idx = Math.max(0, restDefenders.findIndex((r) => r.id === p.id));
        assignments[p.id] = {
          x: attackingRight ? 46 : PITCH_W - 46,
          y: idx === 0 ? PITCH_H * 0.36 : PITCH_H * 0.64,
        };
      } else if (p.id === nearPostSpec) {
        assignments[p.id] = { x: clamp(goalX - dir * 6.5, 5, PITCH_W - 5), y: clamp(nearY, 12, PITCH_H - 12) };
      } else if (p.id === farPostSpec) {
        assignments[p.id] = { x: clamp(goalX - dir * 8.8, 5, PITCH_W - 5), y: clamp(farY, 12, PITCH_H - 12) };
      } else if (p.id === edgeBoxSpec) {
        assignments[p.id] = { x: clamp(goalX - dir * 18.2, 5, PITCH_W - 5), y: PITCH_H / 2 };
      } else {
        const slot = boxSlots[slotCursor % boxSlots.length];
        slotCursor++;
        assignments[p.id] = {
          x: clamp(slot.x, 5, PITCH_W - 5),
          y: clamp(slot.y, 12, PITCH_H - 12),
        };
      }
    }

    // Defending choreography: respects Set-Piece Studio 3.0 Corner Defense Routine
    const defClub = defSide === 'home' ? this.homeClub : this.awayClub;
    const cornerDefense = defClub.setPieceTakers?.cornerDefense ?? 'MAN_MARK_HYBRID';
    const defPlayers = this.simPlayers.filter((p) => p.side === defSide && !p.redCard);
    const defGk = this.getDefendingGoalkeeper(defSide);
    if (defGk) {
      assignments[defGk.id] = {
        x: goalX - dir * 2.8,
        y: PITCH_H / 2 + (cornerSide === 'top' ? -1.4 : 1.4),
      };
    }
    const zonalPreferred = new Set(defClub.setPieceTakers?.zonalSixYardPlayerIds ?? []);
    const counterOutletId = defClub.setPieceTakers?.counterOutletPlayerId;
    const defOutfield = defPlayers
      .filter((p) => p.position !== 'GK')
      .sort((a, b) => {
        if (a.id === counterOutletId) return 1;
        if (b.id === counterOutletId) return -1;
        const az = zonalPreferred.has(a.id) ? -2 : 0;
        const bz = zonalPreferred.has(b.id) ? -2 : 0;
        const score = (pl: SimPlayer) =>
          pl.position === 'CB' ? 0 : pl.position === 'DM' ? 1 : pl.position === 'LB' || pl.position === 'RB' ? 2 : pl.position === 'CM' ? 3 : 4;
        return (score(a) + az) - (score(b) + bz);
      });
    const defZones =
      cornerDefense === 'ZONAL_SIX_YARD'
        ? [
            { x: goalX - dir * 5.2, y: nearY - 1.5 },
            { x: goalX - dir * 5.5, y: nearY + 1.8 },
            { x: goalX - dir * 5.6, y: PITCH_H / 2 },
            { x: goalX - dir * 5.5, y: farY - 1.5 },
            { x: goalX - dir * 5.2, y: farY + 1.8 },
            { x: goalX - dir * 10.6, y: nearY },
            { x: goalX - dir * 11.2, y: PITCH_H / 2 },
            { x: goalX - dir * 10.6, y: farY },
            { x: goalX - dir * 16.5, y: PITCH_H / 2 },
            { x: goalX - dir * 29.0, y: PITCH_H * 0.5 },
          ]
        : cornerDefense === 'COUNTER_READY_2_UP'
        ? [
            { x: goalX - dir * 5.8, y: nearY },
            { x: goalX - dir * 6.4, y: PITCH_H / 2 },
            { x: goalX - dir * 6.0, y: farY },
            { x: goalX - dir * 10.2, y: nearY + (cornerSide === 'top' ? 2.6 : -2.6) },
            { x: goalX - dir * 11.2, y: PITCH_H / 2 },
            { x: goalX - dir * 10.2, y: farY + (cornerSide === 'top' ? -2.6 : 2.6) },
            { x: goalX - dir * 15.8, y: PITCH_H / 2 },
            { x: goalX - dir * 32.0, y: PITCH_H * 0.28 },
            { x: goalX - dir * 42.0, y: PITCH_H * 0.5 },
            { x: goalX - dir * 42.0, y: PITCH_H * 0.72 },
          ]
        : [
            { x: goalX - dir * 5.8, y: nearY },
            { x: goalX - dir * 6.4, y: PITCH_H / 2 },
            { x: goalX - dir * 6.0, y: farY },
            { x: goalX - dir * 10.2, y: nearY + (cornerSide === 'top' ? 2.6 : -2.6) },
            { x: goalX - dir * 11.4, y: PITCH_H / 2 },
            { x: goalX - dir * 10.2, y: farY + (cornerSide === 'top' ? -2.6 : 2.6) },
            { x: goalX - dir * 15.2, y: PITCH_H / 2 - 4.8 },
            { x: goalX - dir * 15.2, y: PITCH_H / 2 + 4.8 },
            { x: goalX - dir * 27.0, y: PITCH_H * 0.4 },
            { x: goalX - dir * 33.0, y: PITCH_H * 0.6 },
          ];
    defOutfield.forEach((p, idx) => {
      const z = defZones[idx % defZones.length];
      assignments[p.id] = {
        x: clamp(z.x, 4, PITCH_W - 4),
        y: clamp(z.y, 10, PITCH_H - 10),
      };
    });

    // Enforce >= 8.0 unit clearance from corner spot for all non-taker assignments
    for (const [pid, pos] of Object.entries(assignments)) {
      if (pid === taker.id) continue;
      const dCorner = dist(pos.x, pos.y, spotX, spotY);
      if (dCorner < 8.4) {
        const dxC = pos.x - spotX;
        const dyC = pos.y - spotY;
        const lenC = Math.hypot(dxC, dyC) || 1;
        assignments[pid] = {
          x: clamp(spotX + (dxC / lenC) * 8.8, 4, PITCH_W - 4),
          y: clamp(spotY + (dyC / lenC) * 8.8, 4, PITCH_H - 4),
        };
      }
    }

    const outBallX = attackingRight ? PITCH_W : 0;
    const outBallY = cornerSide === 'top' ? 0 : PITCH_H;
    const runupX = clamp(spotX + (attackingRight ? 0.6 : -0.6), 0.5, PITCH_W - 0.5);
    const runupY = clamp(cornerSide === 'top' ? spotY - 0.6 : spotY + 0.6, 0.5, PITCH_H - 0.5);

    this.ball.x = spotX;
    this.ball.y = spotY;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.curveX = 0;
    this.ball.curveY = 0;
    this.ball.trail = [];
    this.ball.ownerId = null;
    this.ball.shotInFlight = false;
    this.ball.shotMeta = undefined;
    this.ball.passFromId = null;
    this.ball.passTargetId = null;
    this.ball.gkInHands = false;
    this.ball.gkHoldTimer = 0;
    this.activeRestart = null;

    const ref = this.officials.referee;
    this.setRefereePoint(Math.atan2(spotY - ref.y, spotX - ref.x), 'CORNER', 1.2);
    taker.setPiecePose = 'CORNER_SIGNAL';
    this.setPieceTakerId = taker.id;

    const takerAlreadyReady = dist(taker.x, taker.y, spotX, spotY) <= 1.5;
    if (takerAlreadyReady) {
      taker.x = spotX;
      taker.y = spotY;
      taker.vx = 0;
      taker.vy = 0;
    }

    // Max 1.2s auto-execute set-piece window; only the designated taker approaches the ball
    this.activeCornerKick = {
      attackingSide,
      cornerSide,
      routine,
      takerId: taker.id,
      targetId: targetPlayer?.id ?? null,
      shortOptionId: shortOption?.id ?? null,
      spotX,
      spotY,
      outBallX,
      outBallY,
      runupX,
      runupY,
      stage: takerAlreadyReady ? 'PREP' : 'PLACE',
      phaseTimer: takerAlreadyReady ? 0.36 : 0,
      deliveryX,
      deliveryY,
      timer: 1.2,
      kicked: false,
      takerReady: takerAlreadyReady,
      assignments,
      swingMode,
    };

    const routineLabelId =
      routine === 'NEAR_POST'
        ? 'Tiang Dekat'
        : routine === 'FAR_POST'
        ? 'Tiang Jauh'
        : routine === 'SHORT_CORNER'
        ? 'Pojok Pendek'
        : 'Tengah Kotak';
    const routineLabelEn =
      routine === 'NEAR_POST'
        ? 'Near Post'
        : routine === 'FAR_POST'
        ? 'Far Post'
        : routine === 'SHORT_CORNER'
        ? 'Short Corner'
        : 'Central Mix';

    this.pushEvent({
      type: 'Chance',
      clubId: attClub.id,
      playerId: taker.id,
      textId: `Tendangan Pojok (${routineLabelId}) untuk ${attClub.name} — diambil oleh ${taker.name}.`,
      textEn: `Corner Kick (${routineLabelEn}) for ${attClub.name} — ${taker.name} steps up.`,
    });
  }

  private updateCornerKickSetup(dt: number, fastTrack = false) {
    const ck = this.activeCornerKick;
    if (!ck) return;

    const animDt = fastTrack ? dt * 3.5 : dt;
    let taker = this.simPlayers.find((p) => p.id === ck.takerId && !p.redCard);
    if (!taker) {
      taker = this.simPlayers.find((p) => p.side === ck.attackingSide && !p.redCard && p.position !== 'GK');
      if (!taker) {
        this.activeCornerKick = null;
        this.setPieceTakerId = null;
        return;
      }
      ck.takerId = taker.id;
      this.setPieceTakerId = taker.id;
    }

    // Move all other 21 players smoothly into structured set-piece slots (hard snap at <= 1.5u, zero jitter)
    for (const p of this.simPlayers) {
      if (p.redCard || p.id === ck.takerId) continue;
      const dest = ck.assignments[p.id];
      if (!dest) {
        p.vx = 0;
        p.vy = 0;
        continue;
      }
      const d = dist(p.x, p.y, dest.x, dest.y);
      if (d <= 1.5) {
        p.x = dest.x;
        p.y = dest.y;
        p.vx = 0;
        p.vy = 0;
      } else {
        const blend = Math.min(1, 6.2 * animDt);
        p.x += (dest.x - p.x) * blend;
        p.y += (dest.y - p.y) * blend;
        p.vx = 0;
        p.vy = 0;
      }
      p.facing = Math.atan2(ck.deliveryY - p.y, ck.deliveryX - p.x);
    }

    ck.timer -= animDt;
    ck.phaseTimer += animDt;
    this.ball.x = ck.spotX;
    this.ball.y = ck.spotY;
    this.ball.z = 0;

    // Single designated taker moves cleanly to corner spot, hard-snaps at <= 1.5u, then holds stationary until release
    if (!ck.takerReady) {
      const dx = ck.spotX - taker.x;
      const dy = ck.spotY - taker.y;
      const d = Math.hypot(dx, dy);
      if (d <= 1.5 || ck.timer <= 0.35) {
        taker.x = ck.spotX;
        taker.y = ck.spotY;
        taker.vx = 0;
        taker.vy = 0;
        taker.facing = Math.atan2(ck.deliveryY - taker.y, ck.deliveryX - taker.x);
        taker.setPiecePose = 'CORNER_SIGNAL';
        ck.takerReady = true;
        ck.stage = 'PREP';
        ck.phaseTimer = Math.min(0.35, Math.max(0.15, ck.timer));
      } else {
        const speed = Math.min(7.8, Math.max(4.8, d * 3.0));
        const vx = (dx / d) * speed;
        const vy = (dy / d) * speed;
        taker.x = clamp(taker.x + vx * animDt, -1.5, PITCH_W + 1.5);
        taker.y = clamp(taker.y + vy * animDt, -1.5, PITCH_H + 1.5);
        taker.vx = vx;
        taker.vy = vy;
        taker.facing = lerpAngle(taker.facing, Math.atan2(dy, dx), Math.min(1, 10 * animDt));
        return;
      }
    } else {
      // Locked stationary at spot — skip all velocity updates so taker never vibrates!
      taker.x = ck.spotX;
      taker.y = ck.spotY;
      taker.vx = 0;
      taker.vy = 0;
      taker.facing = Math.atan2(ck.deliveryY - taker.y, ck.deliveryX - taker.x);
      taker.setPiecePose = 'CORNER_SIGNAL';
    }

    if (ck.timer > 0) return;

    // Execute the Corner Kick delivery!
    taker.setPiecePose = 'NONE';
    taker.x = ck.spotX;
    taker.y = ck.spotY;
    taker.vx = 0;
    taker.vy = 0;
    taker.kickPulse = 1.0;
    taker.actionCooldown = 0.45;
    taker.passesAttempted++;
    const attStats = ck.attackingSide === 'home' ? this.homeStats : this.awayStats;
    attStats.passesAttempted++;
    this.onAudio?.('kick');
    this.spawnTurfAndRainFx(ck.spotX, ck.spotY, Math.atan2(ck.deliveryY - ck.spotY, ck.deliveryX - ck.spotX), true);

    this.ball.ownerId = null;
    this.ball.prevTouchPlayerId = this.ball.lastTouchPlayerId;
    this.ball.prevTouchClubId = this.ball.lastTouchClubId;
    this.ball.lastTouchPlayerId = taker.id;
    this.ball.lastTouchClubId = taker.clubId;
    this.ball.passFromId = taker.id;

    if (ck.routine === 'SHORT_CORNER' && ck.shortOptionId) {
      const opt = this.simPlayers.find((p) => p.id === ck.shortOptionId);
      const tx = opt ? opt.x : ck.deliveryX;
      const ty = opt ? opt.y : ck.deliveryY;
      const dx = tx - ck.spotX;
      const dy = ty - ck.spotY;
      const d = Math.hypot(dx, dy) || 1;
      const spd = 16.5;
      this.ball.vx = (dx / d) * spd;
      this.ball.vy = (dy / d) * spd;
      this.ball.vz = 0.6;
      this.ball.curveX = 0;
      this.ball.curveY = 0;
      this.ball.passType = 'SHORT';
      this.ball.passTargetId = ck.shortOptionId;
    } else {
      // Modern Set-Piece Coach + Weekly Periodization bonus tightens delivery precision & whip!
      const attSpBonus = ck.attackingSide === 'home' ? this.homeSetPieceBonus : this.awaySetPieceBonus;
      const defSpBonus = ck.attackingSide === 'home' ? this.awaySetPieceDefBonus : this.homeSetPieceDefBonus;
      const netSpEdge = clamp((attSpBonus - defSpBonus * 0.5) / 28, -0.25, 1.0);
      const precisionScale = clamp(1 - netSpEdge * 0.42, 0.55, 1.15);

      const jitterX = (Math.random() - 0.5) * 2.2 * precisionScale;
      const jitterY = (Math.random() - 0.5) * 2.4 * precisionScale;
      const tx = clamp(ck.deliveryX + jitterX, 3.5, PITCH_W - 3.5);
      const ty = clamp(ck.deliveryY + jitterY, 10, PITCH_H - 10);
      const dx = tx - ck.spotX;
      const dy = ty - ck.spotY;
      const d = Math.hypot(dx, dy) || 1;
      const spd = clamp(18.5 + (taker.crossing - 10) * 0.35 + netSpEdge * 1.4, 16.5, 24.5);
      const flightTime = d / spd;
      this.ball.vx = (dx / d) * spd;
      this.ball.vy = (dy / d) * spd;
      this.ball.vz = clamp(flightTime * 5.1, 4.2, 7.6);
      const goalCurveDir = ck.attackingSide === 'home' ? 1 : -1;
      const swingSign = ck.swingMode === 'OUTSWINGER' ? -1 : 1;
      this.ball.curveX = goalCurveDir * swingSign * (4.1 + Math.max(0, netSpEdge) * 1.4);
      this.ball.curveY = ck.cornerSide === 'top' ? -2.2 : 2.2;
      this.ball.passType = 'CROSS';
      this.ball.passTargetId = ck.targetId;
    }

    // Corner kicks are strictly exempt from FIFA Law 11 offside!
    this.ball.passOffsideAtRelease = undefined;
    ck.kicked = true;
    this.activeCornerKick = null;
    this.setPieceTakerId = null;
  }

  private updateKickoffRoutine(dt: number, skipAnimations: boolean) {
    const ko = this.activeKickoff;
    if (!ko) return;

    const taker = this.simPlayers.find((p) => p.id === ko.takerId);
    const pivot = ko.pivotId ? this.simPlayers.find((p) => p.id === ko.pivotId) : null;
    if (!taker || !pivot) {
      this.activeKickoff = null;
      return;
    }

    if (ko.phase === 'READY') {
      ko.timer -= dt;
      if (ko.timer > 0) return;

      // Execute FIFA 1-Player backward tap to midfield pivot!
      const attStats = ko.kickoffSide === 'home' ? this.homeStats : this.awayStats;
      this.executePass(taker, pivot, attStats, 'SHORT');
      taker.actionCooldown = 0.45;
      ko.phase = 'TAPPED';
      ko.timer = ko.routine === 'SHORT_BUILDUP' ? 0 : 1.35;

      if (ko.routine === 'SHORT_BUILDUP' || skipAnimations) {
        this.activeKickoff = null;
      }
      return;
    }

    // Phase TAPPED: For DIRECT_LONG / WING_OVERLOAD, sprint the target runner and launch progression ball when pivot controls it
    ko.timer -= dt;
    const runner = ko.runnerId ? this.simPlayers.find((p) => p.id === ko.runnerId) : null;
    if (runner) {
      const dir = ko.kickoffSide === 'home' ? 1 : -1;
      runner.targetX = clamp(runner.x + dir * 24, 6, PITCH_W - 6);
      runner.intent = ko.routine === 'WING_OVERLOAD' ? 'OVERLAP' : 'RUN_IN_BEHIND';
    }

    if (this.ball.ownerId === pivot.id && runner) {
      const attStats = ko.kickoffSide === 'home' ? this.homeStats : this.awayStats;
      this.executePass(pivot, runner, attStats, ko.routine === 'DIRECT_LONG' ? 'THROUGH' : 'SWITCH');
      this.activeKickoff = null;
      return;
    }

    if (ko.timer <= 0) {
      this.activeKickoff = null;
    }
  }

  private updateSmoothRestart(dt: number, fastTrack = false) {
    const rs = this.activeRestart;
    if (!rs) return;

    const animDt = fastTrack ? dt * 3.5 : dt;
    let taker = this.simPlayers.find((p) => p.id === rs.takerId && !p.redCard);
    if (!taker) {
      taker =
        rs.kind === 'GOAL_KICK'
          ? this.getDefendingGoalkeeper(rs.side)
          : this.findNearestOutfield(rs.side, rs.spotX, rs.spotY) ?? undefined;
      if (!taker) {
        this.activeRestart = null;
        this.setPieceTakerId = null;
        return;
      }
      rs.takerId = taker.id;
      this.setPieceTakerId = taker.id;
    }

    const blend = Math.min(1, 6.2 * animDt);

    // =========================================================================
    // FULL 22-PLAYER SET-PIECE CHOREOGRAPHY (GOAL KICK, THROW-IN, INDIRECT FK)
    // =========================================================================
    if (rs.kind === 'GOAL_KICK') {
      const goalX = rs.side === 'home' ? 0 : PITCH_W;
      const dir = rs.side === 'home' ? 1 : -1;
      const ownMates = this.simPlayers.filter((p) => p.side === rs.side && !p.redCard && p.id !== taker.id);
      const cbs = ownMates.filter((p) => p.position === 'CB');
      const fbs = ownMates.filter((p) => p.position === 'LB' || p.position === 'RB');
      const dms = ownMates.filter((p) => p.position === 'DM');
      const cms = ownMates.filter((p) => p.position === 'CM' || p.position === 'AM');
      const wings = ownMates.filter((p) => p.position === 'LW' || p.position === 'RW');
      const sts = ownMates.filter((p) => p.position === 'ST');
      const gkBlend = fastTrack ? 1.0 : Math.min(1, 5.2 * animDt);

      const moveToSpot = (pl: SimPlayer, destX: number, destY: number) => {
        const cx = clamp(destX, 4, PITCH_W - 4);
        const cy = clamp(destY, 4, PITCH_H - 4);
        if (dist(pl.x, pl.y, cx, cy) <= 1.5) {
          pl.x = cx;
          pl.y = cy;
        } else {
          pl.x += (cx - pl.x) * gkBlend;
          pl.y += (cy - pl.y) * gkBlend;
        }
        pl.vx = 0;
        pl.vy = 0;
        pl.facing = Math.atan2(rs.spotY - pl.y, rs.spotX - pl.x);
      };

      cbs.forEach((cb, idx) => {
        const destY = cbs.length === 1 ? PITCH_H * 0.5 : idx === 0 ? PITCH_H * 0.25 : PITCH_H * 0.75;
        moveToSpot(cb, goalX + dir * 13.5, destY);
      });
      fbs.forEach((fb) => {
        const isTop = fb.position === 'LB' ? rs.side === 'home' : rs.side === 'away';
        moveToSpot(fb, goalX + dir * 24.5, isTop ? PITCH_H * 0.11 : PITCH_H * 0.89);
      });
      dms.forEach((dm, idx) => {
        const destY = dms.length === 1 ? PITCH_H * 0.5 : idx === 0 ? PITCH_H * 0.40 : PITCH_H * 0.60;
        moveToSpot(dm, goalX + dir * 21.5, destY);
      });
      cms.forEach((cm, idx) => {
        const destY = PITCH_H * 0.30 + ((idx * PITCH_H * 0.20) % (PITCH_H * 0.45));
        moveToSpot(cm, goalX + dir * (37 + (idx % 2) * 5), destY);
      });
      wings.forEach((w) => {
        const isTop = w.position === 'LW' ? rs.side === 'home' : rs.side === 'away';
        moveToSpot(w, goalX + dir * 50, isTop ? PITCH_H * 0.16 : PITCH_H * 0.84);
      });
      sts.forEach((st, idx) => {
        const destY = sts.length === 1 ? PITCH_H * 0.5 : idx === 0 ? PITCH_H * 0.38 : PITCH_H * 0.62;
        moveToSpot(st, goalX + dir * 56, destY);
      });

      const oppBoxSafeX = rs.side === 'home' ? 21.5 : PITCH_W - 21.5;
      const oppOutfield = this.simPlayers.filter((o) => o.side !== rs.side && !o.redCard && o.position !== 'GK');
      oppOutfield.forEach((opp, idx) => {
        const oppIsForward = opp.position === 'ST' || opp.position === 'LW' || opp.position === 'RW' || opp.position === 'AM';
        const desiredMinDistFromGoal = oppIsForward ? 23.0 : opp.position === 'CM' || opp.position === 'DM' ? 35.0 : 54.0;
        const targetOppX =
          rs.side === 'home'
            ? Math.max(oppBoxSafeX + 1.2, Math.max(opp.x, desiredMinDistFromGoal))
            : Math.min(oppBoxSafeX - 1.2, Math.min(opp.x, PITCH_W - desiredMinDistFromGoal));
        const inForbiddenZone =
          rs.side === 'home' ? opp.x < oppBoxSafeX : opp.x > oppBoxSafeX;
        if (inForbiddenZone || fastTrack || rs.timer < 0.35) {
          const pushBlend = fastTrack || rs.timer < 0.35 ? 1.0 : Math.min(1, 8.5 * animDt);
          const destX = clamp(targetOppX, 6, PITCH_W - 6);
          if (Math.abs(destX - opp.x) <= 1.5) opp.x = destX;
          else opp.x += (destX - opp.x) * pushBlend;
          if (Math.abs(opp.y - rs.spotY) < 6 && oppIsForward) {
            const spreadY = PITCH_H * 0.28 + ((idx * 11) % (PITCH_H * 0.44));
            opp.y += (spreadY - opp.y) * pushBlend;
          }
          opp.vx = 0;
          opp.vy = 0;
          opp.facing = Math.atan2(rs.spotY - opp.y, rs.spotX - opp.x);
        } else {
          opp.vx = 0;
          opp.vy = 0;
        }
      });
    } else if (rs.kind === 'THROW_IN' && !rs.isIndirectFreekick) {
      // Pre-locked static assignments (>= 8.0 units away from ball) — ZERO per-frame re-sorting or oscillation!
      const lockedSlots = rs.supportAssignments;
      for (const pl of this.simPlayers) {
        if (pl.redCard || pl.id === taker.id) continue;
        const dest = lockedSlots?.[pl.id];
        if (dest) {
          const d = dist(pl.x, pl.y, dest.x, dest.y);
          if (d <= 1.5) {
            pl.x = dest.x;
            pl.y = dest.y;
          } else {
            pl.x += (dest.x - pl.x) * (blend * 0.72);
            pl.y += (dest.y - pl.y) * (blend * 0.72);
          }
        }
        pl.vx = 0;
        pl.vy = 0;
        pl.facing = Math.atan2(rs.outBallY - pl.y, rs.outBallX - pl.x);
      }
    }

    rs.timer -= animDt;

    // Indirect free kick (from Offside call): crisp short foot restart + FIFA 9.15m opponent clearance!
    if (rs.isIndirectFreekick) {
      taker.setPiecePose = 'NONE';
      if (dist(taker.x, taker.y, rs.spotX, rs.spotY) <= 1.5) {
        taker.x = rs.spotX;
        taker.y = rs.spotY;
      } else {
        taker.x += (rs.spotX - taker.x) * blend;
        taker.y += (rs.spotY - taker.y) * blend;
      }
      taker.vx = 0;
      taker.vy = 0;
      taker.facing = rs.side === 'home' ? 0 : Math.PI;
      for (const opp of this.simPlayers) {
        if (opp.side === rs.side || opp.redCard || opp.position === 'GK') continue;
        const dOpp = dist(opp.x, opp.y, rs.spotX, rs.spotY);
        if (dOpp < 9.5) {
          const awayDir = rs.side === 'home' ? 1 : -1;
          opp.x = clamp(rs.spotX + awayDir * 9.8, 4, PITCH_W - 4);
          opp.vx = 0;
          opp.vy = 0;
        }
      }
      this.ball.x = rs.spotX;
      this.ball.y = rs.spotY;
      this.ball.z = 0;
      rs.phaseTimer -= animDt;
      if (rs.phaseTimer > 0 && rs.timer > 0) return;
      taker.x = rs.spotX;
      taker.y = rs.spotY;
      this.ball.ownerId = taker.id;
      this.ball.lastTouchClubId = taker.clubId;
      this.ball.lastTouchPlayerId = taker.id;
      this.ball.gkInHands = false;
      this.ball.gkHoldTimer = 0;
      taker.actionCooldown = 0.22;
      this.activeRestart = null;
      this.setPieceTakerId = null;
      return;
    }

    // SINGLE DESIGNATED TAKER APPROACH -> HARD SNAP AT <= 1.5u -> TAKER_READY (ZERO VELOCITY JITTER)
    if (rs.kind === 'THROW_IN') {
      const attClub = rs.side === 'home' ? this.homeClub : this.awayClub;
      const attackingThird = rs.side === 'home' ? rs.spotX >= PITCH_W - 26 : rs.spotX <= 26;
      const useLongThrow =
        attClub.setPieceTakers?.throwInRoutine === 'LONG_BOX_BOMB' && attackingThird;
      const boxTarget = useLongThrow
        ? this.simPlayers.find(
            (p) =>
              p.side === rs.side &&
              !p.redCard &&
              p.id !== taker.id &&
              (p.id === attClub.setPieceTakers?.cornerTargetId || p.position === 'ST' || p.position === 'CB'),
          ) ?? null
        : null;
      const target = boxTarget ?? this.findThrowInReceiver(taker, rs.spotX, rs.outBallY);
      const aimX = useLongThrow
        ? rs.side === 'home'
          ? PITCH_W - 10.5
          : 10.5
        : target
        ? target.x
        : clamp(rs.spotX + (rs.side === 'home' ? 9 : -9), 8, PITCH_W - 8);
      const aimY = useLongThrow ? PITCH_H / 2 : target ? target.y : PITCH_H / 2;

      if (!rs.takerReady) {
        const dx = rs.spotX - taker.x;
        const dy = rs.spotY - taker.y;
        const d = Math.hypot(dx, dy);
        if (d <= 1.5 || rs.timer <= 0.35) {
          taker.x = rs.spotX;
          taker.y = rs.spotY;
          taker.vx = 0;
          taker.vy = 0;
          taker.facing = Math.atan2(aimY - taker.y, aimX - taker.x);
          taker.setPiecePose = 'OVERHEAD_THROW';
          rs.takerReady = true;
          rs.stage = 'PREP';
        } else {
          const jogSpeed = Math.min(8.2, Math.max(5.0, d * 3.0));
          const vx = (dx / d) * jogSpeed;
          const vy = (dy / d) * jogSpeed;
          taker.x = clamp(taker.x + vx * animDt, -2.0, PITCH_W + 2.0);
          taker.y = clamp(taker.y + vy * animDt, -2.0, PITCH_H + 2.0);
          taker.vx = vx;
          taker.vy = vy;
          taker.facing = lerpAngle(taker.facing, Math.atan2(dy, dx), Math.min(1, 10 * animDt));
          this.ball.x = rs.outBallX;
          this.ball.y = rs.outBallY;
          this.ball.z = 0;
          this.ball.gkInHands = false;
          return;
        }
      } else {
        // Locked stationary outside the touchline — skip all velocity updates until throw release!
        taker.x = rs.spotX;
        taker.y = rs.spotY;
        taker.vx = 0;
        taker.vy = 0;
        taker.facing = Math.atan2(aimY - taker.y, aimX - taker.x);
        taker.setPiecePose = 'OVERHEAD_THROW';
      }

      // Hold ball visibly overhead before releasing
      const cockBack = rs.timer > 0.14 ? -0.18 : 0.32;
      this.ball.x = taker.x + Math.cos(taker.facing) * cockBack;
      this.ball.y = taker.y + Math.sin(taker.facing) * cockBack;
      this.ball.z = 1.72;
      this.ball.gkInHands = false;

      if (rs.timer > 0) return;

      // Deliver authentic two-hand overhead throw-in (launch strictly inside pitch boundary!)
      taker.setPiecePose = 'NONE';
      taker.kickPulse = 0.85;
      taker.actionCooldown = 0.4;
      const attStats = rs.side === 'home' ? this.homeStats : this.awayStats;
      taker.passesAttempted++;
      attStats.passesAttempted++;

      const launchY = rs.outBallY <= 0 ? 0.9 : PITCH_H - 0.9;
      const dx = aimX - rs.spotX;
      const dy = aimY - launchY;
      const d = Math.hypot(dx, dy) || 1;
      const spd = useLongThrow
        ? clamp(16.5 + d * 0.24, 17, 23)
        : clamp(10.5 + d * 0.28, 10.5, 16.5);
      this.ball.ownerId = null;
      this.ball.x = clamp(rs.spotX + (dx / d) * 0.7, 1.5, PITCH_W - 1.5);
      this.ball.y = clamp(launchY + (dy / d) * 0.7, 1.0, PITCH_H - 1.0);
      this.ball.z = 1.55;
      this.ball.vx = (dx / d) * spd;
      this.ball.vy = (dy / d) * spd;
      this.ball.vz = useLongThrow
        ? clamp(5.2 + d * 0.08, 5.2, 7.6)
        : clamp(2.6 + d * 0.085, 2.8, 4.4);
      this.ball.curveX = 0;
      this.ball.curveY = 0;
      this.ball.passFromId = taker.id;
      this.ball.passTargetId = target?.id ?? null;
      this.ball.passType = useLongThrow ? 'CROSS' : 'SHORT';
      this.ball.lastTouchClubId = taker.clubId;
      this.ball.lastTouchPlayerId = taker.id;
      this.ball.gkInHands = false;
      this.ball.gkHoldTimer = 0;
      // Throw-ins are exempt from FIFA Law 11 offside!
      this.ball.passOffsideAtRelease = undefined;
      if (useLongThrow) {
        this.pushEvent({
          type: 'Chance',
          clubId: attClub.id,
          playerId: taker.id,
          textId: `Lemparan ke dalam jarak jauh mematikan oleh ${taker.name} langsung mengarah ke kotak penalti!`,
          textEn: `Launching long throw-in bomb by ${taker.name} straight into the penalty area!`,
        });
      }
      // Step taker slightly back onto the touchline edge after release
      taker.y = rs.outBallY <= 0 ? 1.2 : PITCH_H - 1.2;
      this.activeRestart = null;
      this.setPieceTakerId = null;
      return;
    }

    // GOAL_KICK: GK moves cleanly to run-up spot, hard-snaps at <= 1.5u, holds still, then strikes!
    this.ball.x = rs.spotX;
    this.ball.y = rs.spotY;
    this.ball.z = 0;
    this.ball.gkInHands = false;
    const runX = rs.runupX ?? (rs.side === 'home' ? rs.spotX - 2.2 : rs.spotX + 2.2);
    const runY = rs.runupY ?? rs.spotY;
    const attackDir = rs.side === 'home' ? 0 : Math.PI;

    if (!rs.takerReady) {
      const dx = runX - taker.x;
      const dy = runY - taker.y;
      const d = Math.hypot(dx, dy);
      if (d <= 1.5 || rs.timer <= 0.35) {
        taker.x = runX;
        taker.y = runY;
        taker.vx = 0;
        taker.vy = 0;
        taker.facing = attackDir;
        taker.setPiecePose = 'GK_RUNUP';
        rs.takerReady = true;
      } else {
        const jogSpeed = Math.min(7.4, Math.max(4.6, d * 2.8));
        taker.vx = (dx / d) * jogSpeed;
        taker.vy = (dy / d) * jogSpeed;
        taker.x = clamp(taker.x + taker.vx * animDt, 1.0, PITCH_W - 1.0);
        taker.y = clamp(taker.y + taker.vy * animDt, 2.0, PITCH_H - 2.0);
        taker.facing = lerpAngle(taker.facing, Math.atan2(dy, dx), Math.min(1, 10 * animDt));
        return;
      }
    } else {
      taker.x = runX;
      taker.y = runY;
      taker.vx = 0;
      taker.vy = 0;
      taker.facing = attackDir;
      taker.setPiecePose = 'GK_RUNUP';
    }

    if (rs.timer > 0) return;

    // Final hard-clamp FIFA Law 16 check before kicking: guarantee ZERO opponents inside penalty box!
    const oppSideGk: 'home' | 'away' = rs.side === 'home' ? 'away' : 'home';
    const hardOppLineX = rs.side === 'home' ? 21.5 : PITCH_W - 21.5;
    for (const opp of this.simPlayers) {
      if (opp.side === oppSideGk && !opp.redCard && opp.position !== 'GK') {
        if ((rs.side === 'home' && opp.x < hardOppLineX) || (rs.side === 'away' && opp.x > hardOppLineX)) {
          opp.x = hardOppLineX;
          opp.vx = 0;
          opp.vy = 0;
        }
      }
    }

    // Execute Adaptive Goal Kick cleanly!
    taker.setPiecePose = 'NONE';
    taker.x = rs.spotX;
    taker.y = rs.spotY;
    taker.vx = 0;
    taker.vy = 0;
    taker.kickPulse = 1.0;
    taker.actionCooldown = 0.42;
    this.backpassHysteresisTimer = 3.5;
    this.onAudio?.('kick');
    this.spawnTurfAndRainFx(rs.spotX, rs.spotY, attackDir, true);

    const tactics = rs.side === 'home' ? this.homeTactics : this.awayTactics;
    const ti = tactics.teamInstructions;
    const attStats = rs.side === 'home' ? this.homeStats : this.awayStats;
    const mates = this.simPlayers.filter((p) => p.side === rs.side && !p.redCard && p.id !== taker.id);

    // Adaptive Goal Kick Evaluator:
    // Inspect real-time opponent pressure and passing lane safety for every short defender!
    const highPressers = this.simPlayers.filter(
      (o) =>
        o.side === oppSideGk &&
        !o.redCard &&
        o.position !== 'GK' &&
        Math.abs(o.x - (rs.side === 'home' ? 0 : PITCH_W)) < 28.5,
    ).length;

    const shortCandidates = mates
      .filter((p) => p.position === 'CB' || p.position === 'LB' || p.position === 'RB' || p.position === 'DM')
      .map((tm) => {
        const nearestOpp = this.findNearestOutfield(oppSideGk, tm.x, tm.y);
        const space = nearestOpp ? dist(tm.x, tm.y, nearestOpp.x, nearestOpp.y) : 16;
        const laneRisk = this.computePassingLaneRisk(rs.spotX, rs.spotY, tm.x, tm.y, oppSideGk);
        const roleBonus =
          ti.gkDistribution === 'RollToFlanks' && (tm.position === 'LB' || tm.position === 'RB')
            ? 4.0
            : ti.gkDistribution === 'ShortToDefenders' && (tm.position === 'CB' || tm.position === 'DM')
            ? 3.5
            : 0;
        return { tm, space, laneRisk, score: space * 1.4 - laneRisk * 2.4 + roleBonus };
      })
      .filter((c) => c.space >= 6.8 && c.laneRisk < 4.2)
      .sort((a, b) => b.score - a.score);

    const bestFreeShort = shortCandidates[0] ?? null;

    // Choose long kick candidates (ST / Target Man / Wingers / CMs at 38–64m upfield!)
    const longCandidates = mates
      .filter((p) => {
        const dMate = dist(p.x, p.y, rs.spotX, rs.spotY);
        return dMate >= 32 && (p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'CM' || p.position === 'AM');
      })
      .map((tm) => {
        const nearestOpp = this.findNearestOutfield(oppSideGk, tm.x, tm.y);
        const space = nearestOpp ? dist(tm.x, tm.y, nearestOpp.x, nearestOpp.y) : 12;
        const aerialPref = tm.position === 'ST' || tm.role === 'Target Forward' || tm.role === 'Wide Target Forward' ? 8 : 2;
        const dMate = dist(tm.x, tm.y, rs.spotX, rs.spotY);
        return { tm, score: space * 1.2 + aerialPref + (dMate >= 40 && dMate <= 60 ? 5 : 0) };
      })
      .sort((a, b) => b.score - a.score);

    const bestLong =
      longCandidates[0]?.tm ??
      mates.sort((a, b) => (rs.side === 'home' ? b.x - a.x : a.x - b.x))[0];

    const preferShortByTactics =
      ti.gkDistribution !== 'LongToTarget' &&
      (ti.playOutFromBack || ti.gkDistribution === 'ShortToDefenders' || ti.gkDistribution === 'RollToFlanks');

    // Adaptive rule: ONLY go short when a defender is genuinely FREE and NOT swarmed by a high press!
    const useShortPass =
      Boolean(bestFreeShort) &&
      ti.gkDistribution !== 'LongToTarget' &&
      ((preferShortByTactics && highPressers <= 3 && bestFreeShort!.space >= 7.2) ||
        (!preferShortByTactics && highPressers <= 1 && bestFreeShort!.space >= 9.0 && Math.random() < 0.34));

    const chosen = useShortPass && bestFreeShort ? bestFreeShort.tm : bestLong ?? bestFreeShort?.tm;

    if (chosen) {
      taker.passesAttempted++;
      attStats.passesAttempted++;
      const dx = chosen.x - rs.spotX;
      const dy = chosen.y - rs.spotY;
      const d = Math.hypot(dx, dy) || 1;
      const isLong = !useShortPass || d > 28;
      const spd = isLong ? clamp(24.5 + d * 0.14, 25, 31.5) : clamp(16.5 + d * 0.20, 16.5, 22.5);
      this.ball.ownerId = null;
      this.ball.vx = (dx / d) * spd;
      this.ball.vy = (dy / d) * spd;
      this.ball.vz = isLong ? clamp(d * 0.165, 5.8, 9.0) : 0.9;
      this.ball.curveX = 0;
      this.ball.curveY = 0;
      this.ball.passFromId = taker.id;
      this.ball.passTargetId = chosen.id;
      this.ball.passType = isLong ? 'SWITCH' : 'SHORT';
      this.ball.lastTouchClubId = taker.clubId;
      this.ball.lastTouchPlayerId = taker.id;
      this.ball.gkInHands = false;
      this.ball.gkHoldTimer = 0;
      this.ball.gkProtectedReleaseTimer = 0.65;
      this.ball.gkReleaseSide = rs.side;
      // Goal kicks are exempt from FIFA Law 11 offside!
      this.ball.passOffsideAtRelease = undefined;
    } else {
      this.ball.ownerId = taker.id;
      this.ball.lastTouchClubId = taker.clubId;
      this.ball.lastTouchPlayerId = taker.id;
    }
    this.activeRestart = null;
    this.setPieceTakerId = null;
  }

  private findThrowInReceiver(taker: SimPlayer, spotX: number, spotY: number): SimPlayer | null {
    const dir = taker.side === 'home' ? 1 : -1;
    const candidates = this.simPlayers.filter(
      (p) =>
        p.side === taker.side &&
        !p.redCard &&
        p.id !== taker.id &&
        p.position !== 'GK' &&
        dist(p.x, p.y, spotX, spotY) >= 4.5 &&
        dist(p.x, p.y, spotX, spotY) <= 24,
    );
    if (candidates.length === 0) {
      return (
        this.simPlayers
          .filter((p) => p.side === taker.side && !p.redCard && p.id !== taker.id && p.position !== 'GK')
          .sort((a, b) => dist(a.x, a.y, spotX, spotY) - dist(b.x, b.y, spotX, spotY))[0] ?? null
      );
    }
    const oppSide: 'home' | 'away' = taker.side === 'home' ? 'away' : 'home';
    return [...candidates].sort((a, b) => {
      const aOpp = this.findNearestOutfield(oppSide, a.x, a.y);
      const bOpp = this.findNearestOutfield(oppSide, b.x, b.y);
      const aSpace = aOpp ? dist(a.x, a.y, aOpp.x, aOpp.y) : 8;
      const bSpace = bOpp ? dist(b.x, b.y, bOpp.x, bOpp.y) : 8;
      const aScore = aSpace * 1.4 + (a.x - spotX) * dir * 0.25 - dist(a.x, a.y, spotX, spotY) * 0.18;
      const bScore = bSpace * 1.4 + (b.x - spotX) * dir * 0.25 - dist(b.x, b.y, spotX, spotY) * 0.18;
      return bScore - aScore;
    })[0];
  }

  private giveGoalKick(defSide: 'home' | 'away') {
    const gk = this.getDefendingGoalkeeper(defSide);
    const prevBallY = this.ball.y;
    this.ball.shotInFlight = false;
    this.ball.shotMeta = undefined;
    this.ball.passFromId = null;
    this.ball.passTargetId = null;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.z = 0;
    this.ball.curveX = 0;
    this.ball.curveY = 0;
    this.ball.trail = [];
    this.ball.ownerId = null;
    this.ball.gkInHands = false;
    this.ball.gkHoldTimer = 0;
    this.ball.gkProtectedReleaseTimer = 0;
    this.ball.gkReleaseSide = null;

    const gx = defSide === 'home' ? 5.5 : PITCH_W - 5.5;
    const gy = prevBallY < PITCH_H / 2 ? PITCH_H / 2 - 4.8 : PITCH_H / 2 + 4.8;
    const runupX = defSide === 'home' ? gx - 2.2 : gx + 2.2;

    this.ball.x = gx;
    this.ball.y = gy;

    const ref = this.officials.referee;
    this.setRefereePoint(Math.atan2(gy - ref.y, gx - ref.x), 'GOAL_KICK', 1.2);

    if (gk) {
      this.setPieceTakerId = gk.id;
      gk.setPiecePose = 'GK_RUNUP';
      const gkReady = dist(gk.x, gk.y, runupX, gy) <= 1.5;
      if (gkReady) {
        gk.x = runupX;
        gk.y = gy;
        gk.vx = 0;
        gk.vy = 0;
      }
      this.activeRestart = {
        kind: 'GOAL_KICK',
        side: defSide,
        takerId: gk.id,
        spotX: gx,
        spotY: gy,
        outBallX: gx,
        outBallY: gy,
        runupX,
        runupY: gy,
        stage: 'PREP',
        phaseTimer: 0.4,
        timer: 1.2,
        takerReady: gkReady,
      };
    }
  }

  private syncDerivedStats() {
    const cleanDec = (v: number): number => (Number.isFinite(v) ? Number(Math.max(0, v).toFixed(2)) : 0);
    const totalPoss = this.homePossTicks + this.awayPossTicks;
    this.homeStats.possession =
      totalPoss > 0 ? Math.round((this.homePossTicks / totalPoss) * 100) : 50;
    this.awayStats.possession = 100 - this.homeStats.possession;
    this.homeStats.ppda = Number(clamp(this.homeOppPassesInDef / Math.max(1, this.homeDefActions), 4.5, 22).toFixed(1));
    this.awayStats.ppda = Number(clamp(this.awayOppPassesInDef / Math.max(1, this.awayDefActions), 4.5, 22).toFixed(1));
    this.homeStats.clearances = this.homeClearances;
    this.awayStats.clearances = this.awayClearances;
    this.homeStats.outOfPossessionDefActions =
      this.homeStats.tacklesWon + this.homeStats.interceptions + this.homeClearances + this.homeStats.fouls;
    this.awayStats.outOfPossessionDefActions =
      this.awayStats.tacklesWon + this.awayStats.interceptions + this.awayClearances + this.awayStats.fouls;
    this.homeStats.passDistance = { ...this.homePassDist };
    this.awayStats.passDistance = { ...this.awayPassDist };
    // Sync stat invariants (shots >= shotsOnTarget >= non-OG goals, passesCompleted <= passesAttempted)
    const homeShotGoals = this.shots.reduce(
      (acc, s) => (s.clubId === this.homeClub.id && s.outcome === 'Goal' ? acc + 1 : acc),
      0,
    );
    const awayShotGoals = this.shots.reduce(
      (acc, s) => (s.clubId === this.awayClub.id && s.outcome === 'Goal' ? acc + 1 : acc),
      0,
    );
    this.homeStats.passesAttempted = Math.max(0, this.homeStats.passesAttempted);
    this.homeStats.passesCompleted = Math.min(Math.max(0, this.homeStats.passesCompleted), this.homeStats.passesAttempted);
    this.awayStats.passesAttempted = Math.max(0, this.awayStats.passesAttempted);
    this.awayStats.passesCompleted = Math.min(Math.max(0, this.awayStats.passesCompleted), this.awayStats.passesAttempted);
    this.homeStats.shotsOnTarget = Math.max(homeShotGoals, Math.max(0, this.homeStats.shotsOnTarget));
    this.homeStats.shots = Math.max(this.homeStats.shotsOnTarget, Math.max(0, this.homeStats.shots));
    this.awayStats.shotsOnTarget = Math.max(awayShotGoals, Math.max(0, this.awayStats.shotsOnTarget));
    this.awayStats.shots = Math.max(this.awayStats.shotsOnTarget, Math.max(0, this.awayStats.shots));
    this.homeStats.xG = cleanDec(this.homeStats.xG);
    this.awayStats.xG = cleanDec(this.awayStats.xG);
    // Sync Tactical Intelligence v2 Event-Tracked Metrics
    this.homeStats.eventTelemetryVersion = 2;
    this.awayStats.eventTelemetryVersion = 2;
    const totalFinalThird = this.homeFinalThirdPasses + this.awayFinalThirdPasses;
    this.homeStats.fieldTilt =
      totalFinalThird > 0 ? Math.round((this.homeFinalThirdPasses / totalFinalThird) * 100) : 50;
    this.awayStats.fieldTilt = 100 - this.homeStats.fieldTilt;
    this.homeStats.progressiveCarries = this.homeProgressiveCarries;
    this.awayStats.progressiveCarries = this.awayProgressiveCarries;
    this.homeStats.turnoversHigh = this.homeTurnovers.high;
    this.homeStats.turnoversMid = this.homeTurnovers.mid;
    this.homeStats.turnoversLow = this.homeTurnovers.low;
    this.awayStats.turnoversHigh = this.awayTurnovers.high;
    this.awayStats.turnoversMid = this.awayTurnovers.mid;
    this.awayStats.turnoversLow = this.awayTurnovers.low;
    this.homeStats.avgDefensiveLineY =
      this.homeDefLineSamples > 0 ? Math.round(this.homeDefLineYSum / this.homeDefLineSamples) : 38;
    this.awayStats.avgDefensiveLineY =
      this.awayDefLineSamples > 0 ? Math.round(this.awayDefLineYSum / this.awayDefLineSamples) : 38;
    this.homeStats.pressAttempts = this.homePressAttempts;
    this.homeStats.pressRegains = this.homePressRegains;
    this.awayStats.pressAttempts = this.awayPressAttempts;
    this.awayStats.pressRegains = this.awayPressRegains;
    this.homeStats.transitionShots = this.homeTransitionShots;
    this.homeStats.transitionXG = cleanDec(this.homeTransitionXG);
    this.awayStats.transitionShots = this.awayTransitionShots;
    this.awayStats.transitionXG = cleanDec(this.awayTransitionXG);
    this.homeStats.setPieceShots = this.homeSetPieceShots;
    this.homeStats.setPieceXG = cleanDec(this.homeSetPieceXG);
    this.awayStats.setPieceShots = this.awaySetPieceShots;
    this.awayStats.setPieceXG = cleanDec(this.awaySetPieceXG);
    const hZoneSum = this.homePossZoneTicks.def + this.homePossZoneTicks.mid + this.homePossZoneTicks.att;
    if (hZoneSum > 0) {
      const hDefPct = Math.round((this.homePossZoneTicks.def / hZoneSum) * 100);
      const hMidPct = Math.round((this.homePossZoneTicks.mid / hZoneSum) * 100);
      this.homeStats.possessionZones = { def: hDefPct, mid: hMidPct, att: Math.max(0, 100 - hDefPct - hMidPct) };
    } else {
      this.homeStats.possessionZones = { def: 33, mid: 34, att: 33 };
    }
    const aZoneSum = this.awayPossZoneTicks.def + this.awayPossZoneTicks.mid + this.awayPossZoneTicks.att;
    if (aZoneSum > 0) {
      const aDefPct = Math.round((this.awayPossZoneTicks.def / aZoneSum) * 100);
      const aMidPct = Math.round((this.awayPossZoneTicks.mid / aZoneSum) * 100);
      this.awayStats.possessionZones = { def: aDefPct, mid: aMidPct, att: Math.max(0, 100 - aDefPct - aMidPct) };
    } else {
      this.awayStats.possessionZones = { def: 33, mid: 34, att: 33 };
    }
  }

  /** Lightweight direct getter for live 2D heatmap overlay (zero MatchRecord allocation per frame). */
  public getZoneGrid(): number[][] {
    return this.zoneGrid;
  }

  public getSnapshot(): LiveMatchSnapshot {
    this.syncDerivedStats();
    const ar = this.activeReplay;
    const activeReplayView: ActiveReplayView | null = ar
      ? {
          clipId: ar.clip.id,
          minute: ar.clip.minute,
          scoringSide: ar.clip.scoringSide,
          clubName: ar.clip.clubName,
          clubShortName: ar.clip.clubShortName,
          scorerName: ar.clip.scorerName,
          assisterName: ar.clip.assisterName,
          xG: ar.clip.xG,
          scoreAfter: ar.clip.scoreAfter,
          speed: ar.speed,
          cursor: Math.min(ar.cursor, ar.clip.duration),
          duration: ar.clip.duration,
          progress: clamp(ar.cursor / Math.max(0.01, ar.clip.duration), 0, 1),
          manual: ar.manual,
        }
      : null;
    return {
      phase: this.phase,
      matchPhase: this.matchPhase,
      eventRevision: this.eventRevision,
      minute: this.getMinute(),
      clockSeconds: Math.floor(
        safeFinite(
          this.activeReplay
            ? this.activeReplay.clip.minute * 60
            : this.frozenClockSeconds !== null
            ? this.frozenClockSeconds
            : this.matchSeconds,
          0,
        ),
      ),
      homeGoals: Math.max(0, Math.round(safeFinite(this.homeGoals, 0))),
      awayGoals: Math.max(0, Math.round(safeFinite(this.awayGoals, 0))),
      homePhase: this.homeTacticalPhase,
      awayPhase: this.awayTacticalPhase,
      homeStats: {
        ...this.homeStats,
        possession: clamp(Math.round(safeFinite(this.homeStats.possession, 50)), 0, 100),
        xG: Math.max(0, Number(safeFinite(this.homeStats.xG, 0).toFixed(2))),
      },
      awayStats: {
        ...this.awayStats,
        possession: clamp(Math.round(safeFinite(this.awayStats.possession, 50)), 0, 100),
        xG: Math.max(0, Number(safeFinite(this.awayStats.xG, 0).toFixed(2))),
      },
      events: [...this.events],
      shots: [...this.shots],
      homeSubsUsed: this.homeSubsUsed,
      awaySubsUsed: this.awaySubsUsed,
      maxHomeSubs: this.getMaxSubs('home'),
      maxAwaySubs: this.getMaxSubs('away'),
      homeSubWindowsUsed: this.homeSubWindowsUsed,
      awaySubWindowsUsed: this.awaySubWindowsUsed,
      maxSubWindows: this.getMaxSubWindows(),
      homeConcussionSubUsed: this.homeConcussionSubUsed,
      awayConcussionSubUsed: this.awayConcussionSubUsed,
      addedTimeMinutes: this.phase === 'FIRST_HALF' ? this.firstHalfAddedMins : this.secondHalfAddedMins,
      inAddedTime:
        (this.phase === 'FIRST_HALF' && this.matchSeconds >= 2700) ||
        (this.phase === 'SECOND_HALF' && this.matchSeconds >= 5400),
      advantageActive: Boolean(this.advantageState),
      advantageSide: this.advantageState?.side ?? null,
      homeShoutCooldown: Math.ceil(Math.max(0, safeFinite(this.homeShoutCooldown, 0)) / 60),
      players: this.simPlayers.map((p) => ({
        ...p,
        stamina: clamp(safeFinite(p.stamina, 50), 0, 100),
        rating: clamp(safeFinite(p.rating, 6.5), 4.0, 10.0),
      })),
      ball: { ...this.ball },
      weather: this.weather,
      goalBanner: this.goalBanner ? { ...this.goalBanner } : null,
      recentInjuryAlert: this.recentInjuryAlert ? { ...this.recentInjuryAlert } : null,
      varReview: this.activeVarReview ? { ...this.activeVarReview } : null,
      activeOffsideCall: this.activeOffsideCall ? { ...this.activeOffsideCall } : null,
      isKeyHighlight: this.isKeyHighlightActive(),
      isExtendedHighlight: this.isExtendedHighlightActive(),
      activeScenarioId: this.activeScenarioId,
      activeScenarioEn: this.activeScenarioEn,
      isPenaltyActive: Boolean(this.pendingPenalty),
      isFreeKickActive: Boolean(this.activeFreeKick),
      isCornerKickActive: Boolean(this.activeCornerKick),
      isKickoffActive: Boolean(this.activeKickoff),
      isCelebrating: Boolean(this.activeCelebration),
      assistantAdvice: [...this.assistantAdvice],
      autoSubConfig: { ...DEFAULT_AUTO_SUB_CONFIG, ...this.autoSubConfig },
      youthSubsUsed: this.userYouthSubsMade,
      momentumBins: this.momentumBinsAccum.map((b, idx) => ({
        minute: (idx + 1) * 5,
        homePressure: b.samples > 0 ? Math.round(b.homeSum / b.samples) : 50,
        awayPressure: b.samples > 0 ? Math.round(b.awaySum / b.samples) : 50,
      })),
      pitchThirds: (() => {
        let left = 0;
        let mid = 0;
        let right = 0;
        for (let r = 0; r < this.zoneGrid.length; r++) {
          for (let c = 0; c < this.zoneGrid[r].length; c++) {
            const v = this.zoneGrid[r][c];
            if (c < 4) left += v;
            else if (c < 8) mid += v;
            else right += v;
          }
        }
        const tot = left + mid + right;
        if (tot <= 0) return { leftPct: 33, midPct: 34, rightPct: 33 };
        const leftPct = Math.round((left / tot) * 100);
        const rightPct = Math.round((right / tot) * 100);
        const midPct = Math.max(0, 100 - leftPct - rightPct);
        return { leftPct, midPct, rightPct };
      })(),
      activeReplay: activeReplayView,
      goalReplays: this.goalReplays.map((c) => ({
        id: c.id,
        minute: c.minute,
        scoringSide: c.scoringSide,
        clubShortName: c.clubShortName,
        scorerName: c.scorerName,
        scoreAfter: c.scoreAfter,
        xG: c.xG,
      })),
      oppositionInstructions: { ...this.oppositionInstructions },
      substitutionBoard: this.substitutionBoard
        ? {
            ...this.substitutionBoard,
            entries: this.substitutionBoard.entries.map((e) => ({ ...e })),
          }
        : null,
      isSubstitutionAnimating: this.activeSubSwaps.length > 0,
    };
  }

  public buildMatchRecord(): MatchRecord {
    this.recomputeNormalizedRatings();
    this.syncDerivedStats();

    const avgPos: Record<string, { x: number; y: number; name: string }> = {};
    this.simPlayers.forEach((p) => {
      const samples = Math.max(1, p.posSamples);
      avgPos[p.id] = {
        x: (p.posSumX / samples / PITCH_W) * 100,
        y: (p.posSumY / samples / PITCH_H) * 100,
        name: p.name.split(' ').slice(-1)[0],
      };
    });

    const homePassLinks: MatchRecord['homePassLinks'] = [];
    const awayPassLinks: MatchRecord['awayPassLinks'] = [];
    Object.entries(this.passLinksMap).forEach(([key, count]) => {
      if (count < 2) return;
      const [side, fromId, toId] = key.split('|');
      const f = avgPos[fromId];
      const t = avgPos[toId];
      if (!f || !t) return;
      const item = { from: f.name, to: t.name, count, fromX: f.x, fromY: f.y, toX: t.x, toY: t.y };
      if (side === 'home') homePassLinks.push(item);
      else awayPassLinks.push(item);
    });

    const serializeBucket = (acc: {
      grid: Uint16Array;
      samples: number;
      sumX: number;
      sumY: number;
    }): PlayerHeatmapBucket | undefined => {
      if (acc.samples <= 0) return undefined;
      return {
        grid: Array.from(acc.grid),
        samples: acc.samples,
        avgX: Number(clamp((acc.sumX / acc.samples / PITCH_W) * 100, 0, 100).toFixed(1)),
        avgY: Number(clamp((acc.sumY / acc.samples / PITCH_H) * 100, 0, 100).toFixed(1)),
      };
    };

    const playerRatings: MatchPlayerRating[] = this.simPlayers.map((p) => {
      const allBucket = serializeBucket(p.hmAll);
      const activityTelemetry: PlayerActivityTelemetry | undefined = allBucket
        ? {
            cols: 18,
            rows: 12,
            version: 1,
            all: allBucket,
            firstHalf: serializeBucket(p.hmFirstHalf),
            secondHalf: serializeBucket(p.hmSecondHalf),
            attacking: serializeBucket(p.hmAttacking),
            defending: serializeBucket(p.hmDefending),
          }
        : undefined;
      const actualSamples = p.posSamples;
      const safeGoals = Math.max(0, p.goals);
      const safePassesAttempted = Math.max(0, p.passesAttempted);
      const safePassesCompleted = Math.min(Math.max(0, p.passesCompleted), safePassesAttempted);
      const safeDribblesAttempted = Math.max(0, p.dribblesAttempted);
      const safeDribblesCompleted = Math.min(Math.max(0, p.dribblesCompleted), safeDribblesAttempted);
      const safeShotsOnTarget = Math.max(safeGoals, Math.max(0, p.shotsOnTarget));
      const safeShots = Math.max(safeShotsOnTarget, Math.max(0, p.shots));
      const safeXG = Number.isFinite(p.xG) ? Number(Math.max(0, p.xG).toFixed(2)) : 0;
      const safeXA = Number.isFinite(p.xA) ? Number(Math.max(0, p.xA).toFixed(2)) : 0;
      const safeNpxG = Number.isFinite(p.npxG)
        ? Number(Math.min(safeXG, Math.max(0, p.npxG)).toFixed(2))
        : 0;
      return {
        playerId: p.id,
        clubId: p.clubId,
        name: p.name,
        position: p.position,
        shirtNumber: p.shirtNumber,
        rating: Number(clamp(p.rating, 4.5, 10.0).toFixed(1)),
        goals: safeGoals,
        assists: Math.max(0, p.assists),
        shots: safeShots,
        passesCompleted: safePassesCompleted,
        passesAttempted: safePassesAttempted,
        tacklesWon: Math.max(0, p.tacklesWon),
        xG: safeXG,
        xA: safeXA,
        npxG: safeNpxG,
        shotsOnTarget: safeShotsOnTarget,
        dribblesCompleted: safeDribblesCompleted,
        dribblesAttempted: safeDribblesAttempted,
        chancesCreated: Math.max(0, p.chancesCreated),
        openPlayKeyPasses: Math.max(0, p.openPlayKeyPasses),
        keyTackles: Math.max(0, p.keyTackles),
        interceptions: p.interceptions,
        foulsCommitted: p.foulsCommitted,
        heatGrid: p.heatGrid.map((row) => [...row]),
        avgPosX:
          actualSamples > 0
            ? Number(clamp((p.posSumX / actualSamples / PITCH_W) * 100, 0, 100).toFixed(1))
            : undefined,
        avgPosY:
          actualSamples > 0
            ? Number(clamp((p.posSumY / actualSamples / PITCH_H) * 100, 0, 100).toFixed(1))
            : undefined,
        posSamples: actualSamples > 0 ? actualSamples : undefined,
        activityTelemetry,
        minutesPlayed: Math.round(p.minutesPlayed),
        yellowCards: p.yellowCardsCount,
        redCards: p.redCard && !p.withdrawnInjured ? 1 : 0,
        roleUsed: p.role,
        dutyUsed: p.duty,
        roleFitAtKickoff: p.roleFitAtKickoff,
      rolePerformanceScore: clamp(
        Math.round(
          (clamp(p.rating, 4.5, 10.0) - 4.5) * 14 +
            p.roleFitAtKickoff * 0.22 +
            p.progressivePasses * 1.4 +
            p.progressiveCarries * 1.8 +
            p.pressRegains * 1.5 -
            p.turnoversLost * 1.2,
        ),
        25,
        99,
      ),
      progressiveCarries: p.progressiveCarries,
      progressivePasses: p.progressivePasses,
      pressRegains: p.pressRegains,
      turnoversLost: p.turnoversLost,
      endingStamina: Math.round(clamp(p.stamina, 35, 100)),
      };
    });

    const momentumBins: MatchMomentumBin[] = this.momentumBinsAccum.map((b, idx) => ({
      minute: (idx + 1) * 5,
      homePressure: b.samples > 0 ? Math.round(clamp(b.homeSum / b.samples, 10, 95)) : 50,
      awayPressure: b.samples > 0 ? Math.round(clamp(b.awaySum / b.samples, 10, 95)) : 50,
    }));

    const cap = safeFinite(this.homeClub?.finances?.stadiumCapacity, 20000);
    const ticketPrice = Math.max(1000, safeFinite(this.homeClub?.finances?.ticketPrice, 65000));
    const priceRatio =
      ticketPrice /
      (this.homeClub?.tier === 'LIGA_1' ? 85_000 : this.homeClub?.tier === 'LIGA_2' ? 45_000 : 25_000);
    const fillRate = clamp(
      (0.68 + safeFinite(this.homeClub?.reputation, 55) / 280) / Math.pow(Math.max(0.2, priceRatio), 0.45),
      0.32,
      0.98,
    );
    const attendance = Math.round(cap * fillRate);

    const record: MatchRecord = {
      id: `mrec_${this.fixture.id}`,
      fixtureId: this.fixture.id,
      date: this.fixture.date,
      week: this.fixture.week,
      tier: this.fixture.tier,
      homeClubId: this.homeClub.id,
      awayClubId: this.awayClub.id,
      homeGoals: this.homeGoals,
      awayGoals: this.awayGoals,
      homeFormation: this.homeTactics.formation,
      awayFormation: this.awayTactics.formation,
      homeStats: {
        ...this.homeStats,
        passDistance: this.homeStats.passDistance ? { ...this.homeStats.passDistance } : undefined,
        possessionZones: this.homeStats.possessionZones ? { ...this.homeStats.possessionZones } : undefined,
      },
      awayStats: {
        ...this.awayStats,
        passDistance: this.awayStats.passDistance ? { ...this.awayStats.passDistance } : undefined,
        possessionZones: this.awayStats.possessionZones ? { ...this.awayStats.possessionZones } : undefined,
      },
      shots: [...this.shots],
      events: [...this.events],
      playerRatings,
      zoneGrid: this.zoneGrid.map((row) => [...row]),
      homePassLinks: homePassLinks.sort((a, b) => b.count - a.count).slice(0, 18),
      awayPassLinks: awayPassLinks.sort((a, b) => b.count - a.count).slice(0, 18),
      momentumBins,
      // Ensure any simPlayer carrying a KNOCK/SEVERE match injury with recoveryDays > 0 is guaranteed persisted
      matchInjuries: (() => {
        const merged = new Map(this.matchInjuriesLog);
        for (const sp of this.simPlayers) {
          if (
            (sp.injurySeverity === 'KNOCK' || sp.injurySeverity === 'SEVERE') &&
            sp.injuryRecoveryDays > 0 &&
            !merged.has(sp.id)
          ) {
            merged.set(sp.id, {
              playerId: sp.id,
              playerName: sp.name,
              clubId: sp.clubId,
              severity: sp.injurySeverity,
              recoveryDays: sp.injuryRecoveryDays,
              labelId: sp.injuryLabelId ?? (sp.injurySeverity === 'SEVERE' ? 'Cedera Otot' : 'Benturan Ringan'),
              labelEn: sp.injuryLabelEn ?? (sp.injurySeverity === 'SEVERE' ? 'Muscle Strain' : 'Minor Knock'),
            });
          }
        }
        return Array.from(merged.values());
      })(),
      attendance,
      weather: this.weather,
      varLog: [...this.varLog],
      homeTacticsSnapshot: {
        formation: this.homeTactics.formation,
        mentality: this.homeTactics.teamInstructions.mentality,
        pressing: this.homeTactics.teamInstructions.pressing,
        defensiveLine: this.homeTactics.teamInstructions.defensiveLine,
        tempo: this.homeTactics.teamInstructions.tempo,
        buildUpStructure: this.homeTactics.teamInstructions.buildUpStructure,
        transitionBehavior: this.homeTactics.teamInstructions.transitionBehavior,
        familiarity: this.homeTactics.familiarity,
        activePhilosophyId: this.homeTactics.activePhilosophyId,
      },
      awayTacticsSnapshot: {
        formation: this.awayTactics.formation,
        mentality: this.awayTactics.teamInstructions.mentality,
        pressing: this.awayTactics.teamInstructions.pressing,
        defensiveLine: this.awayTactics.teamInstructions.defensiveLine,
        tempo: this.awayTactics.teamInstructions.tempo,
        buildUpStructure: this.awayTactics.teamInstructions.buildUpStructure,
        transitionBehavior: this.awayTactics.teamInstructions.transitionBehavior,
        familiarity: this.awayTactics.familiarity,
        activePhilosophyId: this.awayTactics.activePhilosophyId,
      },
    };

    const userClubId = this.userSide === 'home' ? this.homeClub.id : this.awayClub.id;
    record.keyFindings = buildMatchKeyFindings(record, this.homeClub, this.awayClub, userClubId);
    return record;
  }
}

export interface AvailableMatchXIResult {
  starters: Player[];
  bench: Player[];
  unavailableIds: string[];
  availableCount: number;
  usedFallback: boolean;
  selectedFormation?: FormationId;
  formationSwitched?: boolean;
  outOfPositionCount?: number;
}

export interface OpponentTacticalAdaptation {
  role: 'UNDERDOG' | 'FAVORITE' | 'EVEN';
  strengthGap: number;
  attackDelta: number;
  defDelta: number;
  mentalityShift: -1 | 0 | 1;
  lineShift: -1 | 0 | 1;
  pressShift: -1 | 0 | 1;
  preferCounter: boolean;
  preferPossession: boolean;
}

const AI_STYLE_FORMATION_PREFERENCES: Record<string, FormationId[]> = {
  Gegenpress: ['4-2-3-1', '4-3-3', '3-4-2-1', '4-2-2-2'],
  'Tiki-Taka': ['4-3-3', '3-2-4-1', '4-2-3-1'],
  'Vertical Possession': ['4-2-3-1', '4-3-3', '3-4-2-1', '4-1-4-1'],
  'Wing Play': ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2'],
  'Low-Block Counter': ['3-5-2', '5-3-2', '4-4-2', '4-1-4-1'],
  Catenaccio: ['5-3-2', '3-5-2', '4-1-4-1', '4-4-2'],
  'Direct Counter': ['3-5-2', '4-4-2', '4-2-3-1', '4-3-3'],
  Balanced: ['4-2-3-1', '4-3-3', '4-4-2', '4-1-4-1'],
};

const AI_FALLBACK_CANDIDATE_FORMATIONS: FormationId[] = [
  '4-2-3-1',
  '4-3-3',
  '4-4-2',
  '3-5-2',
  '5-3-2',
  '3-4-2-1',
  '4-1-4-1',
  '4-2-2-2',
  '4-4-2 Diamond',
];

/**
 * Shared opponent-strength tactical adaptation helper used by both Match2D and QuickSim.
 * Produces bounded, style-preserving adjustments without erasing manager identity.
 */
export function computeOpponentTacticalAdaptation(
  selfStrength: number,
  oppStrength: number,
  isHome: boolean,
  tacticalStyle?: string,
): OpponentTacticalAdaptation {
  const strengthGap = selfStrength - oppStrength;
  const st = tacticalStyle ?? 'Balanced';
  const isProactiveStyle =
    st === 'Gegenpress' || st === 'Tiki-Taka' || st === 'Vertical Possession' || st === 'Wing Play';
  const isCautiousStyle = st === 'Catenaccio' || st === 'Low-Block Counter';

  // Evenly matched sides keep their coach's exact tactical profile
  if (Math.abs(strengthGap) < 5.5) {
    return {
      role: 'EVEN',
      strengthGap,
      attackDelta: 0,
      defDelta: 0,
      mentalityShift: 0,
      lineShift: 0,
      pressShift: 0,
      preferCounter: false,
      preferPossession: false,
    };
  }

  if (strengthGap <= -5.5) {
    const severity = clamp((-strengthGap - 5.5) / 14, 0.25, 1.0);
    const venueFactor = isHome ? 0.82 : 1.0;
    const scale = severity * venueFactor;
    // Proactive coaches dial back risk slightly rather than turning into pure Catenaccio
    const attackDelta = isCautiousStyle
      ? -0.04 * scale
      : isProactiveStyle
      ? -0.08 * scale
      : -0.06 * scale;
    const defDelta = isCautiousStyle
      ? -0.14 * scale
      : isProactiveStyle
      ? -0.09 * scale
      : -0.11 * scale;
    return {
      role: 'UNDERDOG',
      strengthGap,
      attackDelta: Number(attackDelta.toFixed(4)),
      defDelta: Number(defDelta.toFixed(4)),
      mentalityShift: -1,
      lineShift: -1,
      pressShift: isProactiveStyle && severity < 0.7 ? 0 : -1,
      preferCounter: true,
      preferPossession: false,
    };
  }

  // Favorite (strengthGap >= 5.5)
  const severity = clamp((strengthGap - 5.5) / 14, 0.25, 1.0);
  const venueFactor = isHome ? 1.0 : 0.85;
  const scale = severity * venueFactor;
  const attackDelta = isCautiousStyle
    ? 0.06 * scale
    : isProactiveStyle
    ? 0.12 * scale
    : 0.09 * scale;
  const defDelta = isCautiousStyle
    ? 0.01 * scale
    : isProactiveStyle
    ? 0.04 * scale
    : 0.025 * scale;
  return {
    role: 'FAVORITE',
    strengthGap,
    attackDelta: Number(attackDelta.toFixed(4)),
    defDelta: Number(defDelta.toFixed(4)),
    mentalityShift: 1,
    lineShift: isCautiousStyle && severity < 0.65 ? 0 : 1,
    pressShift: isCautiousStyle ? 0 : 1,
    preferCounter: false,
    preferPossession: true,
  };
}

export interface SquadAwareFormationResult {
  formation: FormationId;
  slots: Club['tactics']['slots'];
  switched: boolean;
  currentOutOfPosition: number;
  selectedOutOfPosition: number;
}

/**
 * Evaluates whether an AI club's current formation suffers a genuine structural deficit
 * among healthy available players and selects a stable, style-aligned alternative only when
 * it meaningfully reduces out-of-position assignments or improves squad quality fit.
 */
export function selectSquadAwareAIFormation(
  club: Club,
  available: Player[],
  conditionFactorFn?: (p: Player) => number,
): SquadAwareFormationResult {
  const currentFormation: FormationId = (club?.tactics?.formation ?? '4-2-3-1') as FormationId;
  const currentSlots = Array.isArray(club?.tactics?.slots) ? club.tactics.slots.slice(0, 11) : [];
  const baseResult: SquadAwareFormationResult = {
    formation: currentFormation,
    slots: currentSlots,
    switched: false,
    currentOutOfPosition: 0,
    selectedOutOfPosition: 0,
  };

  if (available.length < 11) return baseResult;

  const evalSlots = (slotDefs: Array<{ position: Position }>): {
    totalScore: number;
    outOfPosition: number;
    missingKeySlots: number;
  } => {
    const ordered = slotDefs
      .map((s, idx) => ({ pos: s.position, idx }))
      .sort((a, b) => {
        const aGk = a.pos === 'GK' ? 0 : 1;
        const bGk = b.pos === 'GK' ? 0 : 1;
        return aGk - bGk || a.idx - b.idx;
      });
    const used = new Set<string>();
    let totalScore = 0;
    let outOfPosition = 0;
    let missingKeySlots = 0;

    for (const { pos } of ordered) {
      let best: Player | null = null;
      let bestScore = -Infinity;
      let bestSuit = 0;
      for (const p of available) {
        if (used.has(p.id)) continue;
        const sec = Array.isArray(p.secondaryPositions) ? p.secondaryPositions : [];
        const suit = getPositionSuitability(p.position, sec, pos);
        const cond = conditionFactorFn ? conditionFactorFn(p) : 1.0;
        const s = safeFinite(p.ca, 60) * suit * cond;
        if (s > bestScore) {
          best = p;
          bestScore = s;
          bestSuit = suit;
        }
      }
      if (best) {
        used.add(best.id);
        totalScore += bestScore;
        if (bestSuit < 0.72) outOfPosition += 1;
        if (
          bestSuit < 0.6 &&
          (pos === 'GK' || pos === 'ST' || pos === 'CB' || pos === 'LW' || pos === 'RW')
        ) {
          missingKeySlots += 1;
        }
      }
    }
    return { totalScore, outOfPosition, missingKeySlots };
  };

  const currentTemplate = currentSlots.length === 11 ? currentSlots : FORMATIONS[currentFormation] ?? FORMATIONS['4-2-3-1'];
  const currentEval = evalSlots(currentTemplate);
  baseResult.currentOutOfPosition = currentEval.outOfPosition;
  baseResult.selectedOutOfPosition = currentEval.outOfPosition;

  // Hysteresis: do not touch formation unless there is a real positional deficit
  if (currentEval.outOfPosition < 2 && currentEval.missingKeySlots < 1) {
    return baseResult;
  }

  const stylePrefs = AI_STYLE_FORMATION_PREFERENCES[club?.headCoach?.tacticalStyle ?? ''] ?? [];
  const candidateSet = new Set<FormationId>([...stylePrefs, ...AI_FALLBACK_CANDIDATE_FORMATIONS]);
  candidateSet.delete(currentFormation);

  let bestFormation: FormationId | null = null;
  let bestAdjustedScore = currentEval.totalScore;
  let bestOutOfPos = currentEval.outOfPosition;
  let bestMissingKey = currentEval.missingKeySlots;
  let bestRawScore = currentEval.totalScore;

  for (const form of candidateSet) {
    const tpl = FORMATIONS[form];
    if (!tpl || tpl.length < 11) continue;
    const ev = evalSlots(tpl);
    const styleBonus = stylePrefs.includes(form) ? 18 : 0;
    const adjustedScore = ev.totalScore + styleBonus;

    const reducesMismatch =
      ev.outOfPosition < currentEval.outOfPosition || ev.missingKeySlots < currentEval.missingKeySlots;
    if (!reducesMismatch) continue;

    // Require clear improvement (avoid flapping between nearly identical shapes)
    const meaningfullyBetter =
      ev.outOfPosition <= currentEval.outOfPosition - 2 ||
      (ev.missingKeySlots < currentEval.missingKeySlots && ev.totalScore >= currentEval.totalScore - 4) ||
      adjustedScore >= currentEval.totalScore + 18;

    if (
      meaningfullyBetter &&
      (ev.outOfPosition < bestOutOfPos ||
        (ev.outOfPosition === bestOutOfPos && adjustedScore > bestAdjustedScore))
    ) {
      bestFormation = form;
      bestAdjustedScore = adjustedScore;
      bestOutOfPos = ev.outOfPosition;
      bestMissingKey = ev.missingKeySlots;
      bestRawScore = ev.totalScore;
    }
  }

  if (!bestFormation) return baseResult;

  // Guard against picking an option that drops total quality drastically without fixing a key gap
  if (bestMissingKey >= currentEval.missingKeySlots && bestRawScore < currentEval.totalScore - 10) {
    return baseResult;
  }

  const nextTemplates = FORMATIONS[bestFormation];
  const nextSlots = nextTemplates.map((tpl, idx) => ({
    slotIndex: idx,
    position: tpl.position,
    x: tpl.x,
    y: tpl.y,
    role: tpl.defaultRole,
    duty: tpl.defaultDuty,
    playerId: null as string | null,
    instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
  }));

  return {
    formation: bestFormation,
    slots: nextSlots,
    switched: true,
    currentOutOfPosition: currentEval.outOfPosition,
    selectedOutOfPosition: bestOutOfPos,
  };
}

/**
 * Deterministically selects an eligible starting XI (up to 11) and bench (up to 5)
 * for a club from its registered players, strictly excluding injured, concussion-protocol,
 * suspended, and international-duty players. Never creates fictional players.
 */
export function resolveAvailableMatchXI(
  club: Club,
  playersByClub: Player[],
  options?: {
    restDaysSinceLastMatch?: number;
    consecutiveStartsByPlayer?: Record<string, number>;
    allowFormationFallback?: boolean;
  },
): AvailableMatchXIResult {
  const seenIds = new Set<string>();
  const available: Player[] = [];
  const unavailableIds: string[] = [];

  for (const p of playersByClub) {
    if (!p || !p.id || p.clubId !== club?.id || seenIds.has(p.id)) continue;
    seenIds.add(p.id);
    const isInjured = (p.injuryDays ?? 0) > 0 || Boolean(p.injured);
    const isConcussion = (p.concussionProtocolDays ?? 0) > 0;
    const isSuspended = (p.suspendedMatches ?? 0) > 0;
    const isIntl = Boolean(p.onInternationalDuty);
    if (isInjured || isConcussion || isSuspended || isIntl) {
      unavailableIds.push(p.id);
      continue;
    }
    available.push(p);
  }

  const restDays = options?.restDaysSinceLastMatch ?? 5;
  const consecMap = options?.consecutiveStartsByPlayer;

  const computeConditionFactor = (p: Player): number => {
    const fitness = clamp(safeFinite(p.fitness, 85), 0, 100);
    const sharpness = clamp(safeFinite(p.sharpness, 75), 0, 100);
    const base = 0.72 + (fitness / 100) * 0.22 + (sharpness / 100) * 0.1;

    // Graduated fatigue rotation factor: gently prefers fit, position-suitable backups
    // without forcing rotation when a backup is much weaker.
    let fatigueRotFactor =
      fitness < 62
        ? 0.76
        : fitness < 72
        ? 0.85
        : fitness < 78
        ? 0.9
        : fitness < 82
        ? 0.94
        : 1.0;

    if (restDays <= 3 && fitness < 88) {
      fatigueRotFactor *= 0.96;
    }

    const consecStarts = consecMap
      ? (consecMap[p.id] ?? p.consecutiveStarts ?? 0)
      : (p.consecutiveStarts ?? 0);
    if (consecStarts >= 6) {
      fatigueRotFactor *= 0.95;
    } else if (consecStarts >= 4) {
      fatigueRotFactor *= 0.97;
    }

    return base * fatigueRotFactor;
  };

  // Optional squad-aware formation fallback (AI clubs only; never mutates club.tactics)
  let selectedFormation: FormationId = (club?.tactics?.formation ?? '4-2-3-1') as FormationId;
  let formationSwitched = false;
  let slots = Array.isArray(club?.tactics?.slots) ? club.tactics.slots.slice(0, 11) : [];
  if (options?.allowFormationFallback) {
    const formCheck = selectSquadAwareAIFormation(club, available, computeConditionFactor);
    if (formCheck.switched) {
      selectedFormation = formCheck.formation;
      slots = formCheck.slots;
      formationSwitched = true;
    }
  }

  // Gentle U-21 wonderkid tiebreaker using dynamicPa without overriding much better seniors
  const getWonderkidTiebreaker = (p: Player, suitability: number, condFactor: number): number => {
    const age = safeFinite(p.age, 25);
    if (age > 21 || suitability < 0.85 || condFactor < 0.85) return 0;
    const ca = safeFinite(p.ca, 60);
    const pot = safeFinite(p.dynamicPa, ca);
    const upside = pot - ca;
    if (upside < 10) return 0;
    const ageWeight = age <= 19 ? 1.15 : 1.0;
    return clamp((upside - 6) * 0.17 * ageWeight, 0.5, 2.8);
  };

  const scoreForSlot = (
    p: Player,
    slotPos: Position,
    slotRole?: PlayerRole,
    preferredPlayerId?: string | null,
  ): number => {
    const secondary = Array.isArray(p.secondaryPositions) ? p.secondaryPositions : [];
    const suitability = getPositionSuitability(p.position, secondary, slotPos);
    const ca = safeFinite(p.ca, 60);
    const condFactor = computeConditionFactor(p);

    // Integrate non-duplicated core components of evaluatePlayerRoleIntelligence()
    // (attributeFit, roleFamiliarity, tacticalSynergy) so positionFit and fitness are NOT double-counted.
    let roleMod = 1.0;
    if (slotRole && p.attributes && suitability >= 0.45) {
      const roleEval = evaluatePlayerRoleIntelligence(
        p,
        slotRole,
        slotPos,
        club?.tactics?.teamInstructions,
      );
      const roleCoreFit =
        roleEval.attributeFit * 0.62 +
        roleEval.roleFamiliarity * 0.24 +
        roleEval.tacticalSynergy * 0.14;
      roleMod = clamp(1.0 + (roleCoreFit - 65) * 0.0028, 0.89, 1.09);
    }

    const slotBonus = preferredPlayerId && p.id === preferredPlayerId ? 2.5 : 0;
    const youthTiebreaker = getWonderkidTiebreaker(p, suitability, condFactor);
    return ca * suitability * condFactor * roleMod + slotBonus + youthTiebreaker;
  };

  const compareGeneral = (a: Player, b: Player): number => {
    const sa = safeFinite(a.ca, 60) * computeConditionFactor(a);
    const sb = safeFinite(b.ca, 60) * computeConditionFactor(b);
    if (sb !== sa) return sb - sa;
    if (safeFinite(b.ca, 60) !== safeFinite(a.ca, 60)) return safeFinite(b.ca, 60) - safeFinite(a.ca, 60);
    if (safeFinite(b.fitness, 85) !== safeFinite(a.fitness, 85)) return safeFinite(b.fitness, 85) - safeFinite(a.fitness, 85);
    return a.id.localeCompare(b.id);
  };

  // Prioritize GK slots first so outfield slots never steal the goalkeeper
  const orderedSlotEntries = slots
    .map((slot, index) => ({ slot, index }))
    .sort((a, b) => {
      const aGk = a.slot?.position === 'GK' ? 0 : 1;
      const bGk = b.slot?.position === 'GK' ? 0 : 1;
      return aGk - bGk || a.index - b.index;
    });

  const usedIds = new Set<string>();
  const startersBySlotIndex = new Map<number, Player>();
  let outOfPositionCount = 0;

  for (const { slot, index } of orderedSlotEntries) {
    if (!slot?.position) continue;
    let best: Player | null = null;
    let bestScore = -Infinity;

    for (const p of available) {
      if (usedIds.has(p.id)) continue;
      const s = scoreForSlot(p, slot.position, slot.role, slot.playerId);
      if (
        s > bestScore ||
        (s === bestScore && best && (
          safeFinite(p.ca, 60) > safeFinite(best.ca, 60) ||
          (safeFinite(p.ca, 60) === safeFinite(best.ca, 60) && p.id.localeCompare(best.id) < 0)
        ))
      ) {
        best = p;
        bestScore = s;
      }
    }

    if (best) {
      usedIds.add(best.id);
      startersBySlotIndex.set(index, best);
      const bestSec = Array.isArray(best.secondaryPositions) ? best.secondaryPositions : [];
      if (getPositionSuitability(best.position, bestSec, slot.position) < 0.72) {
        outOfPositionCount += 1;
      }
    }
  }

  const starters: Player[] = [];
  for (let i = 0; i < slots.length; i++) {
    const picked = startersBySlotIndex.get(i);
    if (picked) starters.push(picked);
  }

  // Top up if club had fewer than 11 tactical slots defined
  if (starters.length < 11) {
    const remaining = available.filter((p) => !usedIds.has(p.id)).sort(compareGeneral);
    for (const p of remaining) {
      if (starters.length >= 11) break;
      usedIds.add(p.id);
      starters.push(p);
    }
  }

  // Select up to 5 available bench players (reserve 1 GK slot on bench if available)
  const benchPool = available.filter((p) => !usedIds.has(p.id)).sort(compareGeneral);
  const bench: Player[] = [];
  const benchGk = benchPool.find((p) => p.position === 'GK');
  if (benchGk) {
    bench.push(benchGk);
    usedIds.add(benchGk.id);
  }
  for (const p of benchPool) {
    if (bench.length >= 5) break;
    if (usedIds.has(p.id)) continue;
    bench.push(p);
    usedIds.add(p.id);
  }

  return {
    starters,
    bench,
    unavailableIds,
    availableCount: available.length,
    usedFallback: starters.length < 11,
    selectedFormation,
    formationSwitched,
    outOfPositionCount,
  };
}

export interface QuickSimParticipant {
  playerId: string;
  rating: number;
  cleanSheet: boolean;
  minutesPlayed?: number;
  isSubstitute?: boolean;
}

export interface QuickSimPhysicalDelta {
  playerId: string;
  minutesPlayed: number;
  isSubstitute: boolean;
  fitnessDelta: number;
  sharpnessDelta: number;
}

export const AI_MATCH_INJURY_BASE_PROB_PER_90 = 0.016;
export const AI_MATCH_MAX_NEW_INJURIES_PER_CLUB = 2;
export const AI_MATCH_MAX_TOTAL_INJURED_PER_CLUB = 3;

export interface QuickSimInjuryEvent {
  playerId: string;
  playerName: string;
  clubId: string;
  minutesPlayed: number;
  exposureProb: number;
  cause: 'TACKLE' | 'FATIGUE';
  severity: 'KNOCK' | 'SEVERE';
  tier: InjurySeverityTier;
  recoveryDays: number;
  labelId: string;
  labelEn: string;
}

export interface QuickSimMatchResult {
  homeGoals: number;
  awayGoals: number;
  scorers: Array<{ playerId: string; assistId?: string }>;
  participants: QuickSimParticipant[];
  physicalDeltas: QuickSimPhysicalDelta[];
  injuryEvents?: QuickSimInjuryEvent[];
}

function hashQuickSimSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(input: string): () => number {
  let state = hashQuickSimSeed(input) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface AIMatchInjuryExposureResult {
  probability: number;
  multiplier: number;
  mitigationFactor: number;
  congestionApplied: boolean;
  veteranOverloadApplied: boolean;
}

/**
 * Computes Stage 3C injury exposure probability for an AI match appearance using the
 * shared computeMultiFactorInjuryMultiplier() system scaled strictly by minutesPlayed.
 * Unavailable players and 0-minute players always return probability 0.
 */
export function computeAIMatchInjuryExposure(
  player: Player,
  club: Club,
  minutesPlayed: number,
  preMatchFitness?: number,
  options?: {
    restDaysSinceLastMatch?: number;
    headPhysioSkill?: number;
    fitnessCoachSkill?: number;
  },
): AIMatchInjuryExposureResult {
  const mins = clamp(Math.round(safeFinite(minutesPlayed, 0)), 0, 90);
  const unavailable =
    (player.injuryDays ?? 0) > 0 ||
    Boolean(player.injured) ||
    (player.concussionProtocolDays ?? 0) > 0 ||
    (player.suspendedMatches ?? 0) > 0 ||
    Boolean(player.onInternationalDuty);
  if (mins <= 0 || unavailable) {
    return {
      probability: 0,
      multiplier: 0,
      mitigationFactor: 1,
      congestionApplied: false,
      veteranOverloadApplied: false,
    };
  }

  const condPct = clamp(safeFinite(preMatchFitness ?? player.fitness, 85), 0, 100);
  const pressing = club?.tactics?.teamInstructions?.pressing ?? 'Standard';
  const tempo = club?.tactics?.teamInstructions?.tempo ?? 'Standard';
  const ssLvl =
    (club as (Club & { facilities?: { sportsScienceLevel?: number } }) | undefined)?.facilities
      ?.sportsScienceLevel ?? 1;
  const medLvl =
    club?.finances?.medicalFacilityLevel ??
    Math.max(4, (club?.finances?.trainingFacilityLevel ?? 10) - 1);

  const multi = computeMultiFactorInjuryMultiplier({
    player,
    conditionPct: condPct,
    pressing,
    tempo,
    restDaysSinceLastMatch: options?.restDaysSinceLastMatch ?? 5,
    sportsScienceLevel: ssLvl,
    medicalFacilityLevel: medLvl,
    headPhysioSkill: options?.headPhysioSkill ?? 10,
    fitnessCoachSkill: options?.fitnessCoachSkill ?? 10,
  });

  const posFactor = player.position === 'GK' ? 0.35 : 1.0;
  const probability = clamp(
    AI_MATCH_INJURY_BASE_PROB_PER_90 * (mins / 90) * posFactor * multi.multiplier,
    0,
    0.35,
  );

  return {
    probability,
    multiplier: multi.multiplier,
    mitigationFactor: multi.mitigationFactor,
    congestionApplied: multi.congestionApplied,
    veteranOverloadApplied: multi.veteranOverloadApplied,
  };
}

/**
 * Computes physical fitness drain and sharpness gain for a single AI match appearance
 * scaled by minutesPlayed, stamina, age, team pressing/tempo, position, and pre-match fitness.
 * Unused players (minutesPlayed <= 0) always receive 0/0.
 */
export function computeAIMatchPhysicalDelta(
  player: Player,
  club: Club,
  minutesPlayed: number,
  isSubstitute = false,
): QuickSimPhysicalDelta {
  const mins = clamp(Math.round(safeFinite(minutesPlayed, 0)), 0, 90);
  if (mins <= 0) {
    return {
      playerId: player.id,
      minutesPlayed: 0,
      isSubstitute,
      fitnessDelta: 0,
      sharpnessDelta: 0,
    };
  }

  const minutesRatio = mins / 90;
  const stamina = clamp(safeFinite(player.attributes?.stamina, 12), 1, 20);
  const age = safeFinite(player.age, 25);
  const curFitness = clamp(safeFinite(player.fitness, 85), 0, 100);
  const pressing = club?.tactics?.teamInstructions?.pressing ?? 'Standard';
  const tempo = club?.tactics?.teamInstructions?.tempo ?? 'Standard';

  const base90Drain = 24 - stamina * 0.48;
  const ageMult = age >= 33 ? 1.16 : age >= 30 ? 1.07 : age <= 21 ? 0.96 : 1.0;
  const pressMult =
    pressing === 'Urgent' ? 1.16 : pressing === 'High' ? 1.08 : pressing === 'Low' ? 0.92 : 1.0;
  const tempoMult =
    tempo === 'Much Higher' ? 1.12 : tempo === 'Higher' ? 1.05 : tempo === 'Lower' ? 0.94 : 1.0;
  const posMult =
    player.position === 'GK'
      ? 0.38
      : player.position === 'CB'
      ? 0.88
      : player.position === 'CM' ||
        player.position === 'DM' ||
        player.position === 'LB' ||
        player.position === 'RB' ||
        player.position === 'LW' ||
        player.position === 'RW'
      ? 1.05
      : 0.96;
  const fatigueStateMult = curFitness < 72 ? 1.12 : 1.0;

  const rawDrain =
    base90Drain * minutesRatio * ageMult * pressMult * tempoMult * posMult * fatigueStateMult;
  const fitnessDelta = -clamp(Math.round(rawDrain), 1, 28);
  const sharpnessDelta = mins >= 60 ? 5 : mins >= 30 ? 3 : mins >= 10 ? 2 : 1;

  return {
    playerId: player.id,
    minutesPlayed: mins,
    isSubstitute,
    fitnessDelta,
    sharpnessDelta,
  };
}

interface QuickSimAppearance {
  player: Player;
  minutesPlayed: number;
  isSubstitute: boolean;
}

/**
 * Deterministic minute & substitution estimator for background quickSim matches.
 * Respects the game's actual substitution cap (5 competitive, up to 7 pre-season),
 * never assigns minutes to unused bench players, and keeps total team minutes balanced.
 */
function estimateQuickSimAppearances(
  fixture: Fixture,
  club: Club,
  starters: Player[],
  bench: Player[],
): QuickSimAppearance[] {
  const appearances: QuickSimAppearance[] = starters.map((p) => ({
    player: p,
    minutesPlayed: 90,
    isSubstitute: false,
  }));

  const maxRuleSubs = fixture?.isPreSeason ? 7 : 5;
  const targetSubCount = fixture?.isPreSeason ? 5 : 3;
  const outfieldBench = bench.filter((p) => p.position !== 'GK');
  const outfieldStarterIndices = starters
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.position !== 'GK')
    .sort((a, b) => {
      // Replace most fatigued/oldest outfielders first deterministically
      const fa = safeFinite(a.p.fitness, 85);
      const fb = safeFinite(b.p.fitness, 85);
      if (fa !== fb) return fa - fb;
      const aa = safeFinite(a.p.age, 25);
      const ab = safeFinite(b.p.age, 25);
      if (ab !== aa) return ab - aa;
      return a.p.id.localeCompare(b.p.id);
    });

  const subCount = Math.min(maxRuleSubs, targetSubCount, outfieldBench.length, outfieldStarterIndices.length);
  const seed = hashQuickSimSeed(`${fixture?.id ?? 'fix'}_${club?.id ?? 'club'}`);
  const baseSubMinutes = [60, 68, 74, 80, 84];

  for (let i = 0; i < subCount; i++) {
    const starterEntry = outfieldStarterIndices[i];
    const subPlayer = outfieldBench[i];
    if (!starterEntry || !subPlayer) continue;
    const offset = ((seed >> (i * 2)) & 3); // 0..3 deterministic offset
    const subMinute = clamp((baseSubMinutes[i] ?? 75) + offset, 55, 86);
    appearances[starterEntry.idx].minutesPlayed = subMinute;
    appearances.push({
      player: subPlayer,
      minutesPlayed: 90 - subMinute,
      isSubstitute: true,
    });
  }

  return appearances;
}

/**
 * Applies Stage 3B quickSim physical effects (fitness drain & sharpness gain)
 * exactly once per match target using a save-safe `physicalEffectsApplied` guard.
 * Never mutates stats, morale, injuries, or inbox.
 */
export function applyQuickSimPhysicalEffects(
  allPlayers: Record<string, Player>,
  result: QuickSimMatchResult,
  target?: { physicalEffectsApplied?: boolean },
  clubContext?: {
    homeClubId?: string;
    awayClubId?: string;
    playersByClub?: Map<string | null, Player[]>;
  },
): boolean {
  if (target?.physicalEffectsApplied) {
    return false;
  }
  const deltas = result?.physicalDeltas ?? [];
  const starterIds = new Set<string>();
  for (const d of deltas) {
    if (!d || d.minutesPlayed <= 0) continue;
    const p = allPlayers[d.playerId];
    if (!p) continue;
    const unavailable =
      (p.injuryDays ?? 0) > 0 ||
      Boolean(p.injured) ||
      (p.concussionProtocolDays ?? 0) > 0 ||
      (p.suspendedMatches ?? 0) > 0 ||
      Boolean(p.onInternationalDuty);
    if (unavailable) continue;

    p.fitness = clamp(Math.round(safeFinite(p.fitness, 85) + d.fitnessDelta), 42, 99);
    p.sharpness = clamp(Math.round(safeFinite(p.sharpness, 75) + d.sharpnessDelta), 40, 100);

    // Track true consecutive starts (distinguishing starters from substitutes)
    if (!d.isSubstitute) {
      starterIds.add(p.id);
      p.consecutiveStarts = Math.min(99, (p.consecutiveStarts ?? 0) + 1);
    } else {
      p.consecutiveStarts = 0;
    }
  }

  // Reset consecutiveStarts for unused squad members of participating clubs in O(squad)
  if (clubContext?.playersByClub) {
    const clubIds = [clubContext.homeClubId, clubContext.awayClubId];
    for (const cid of clubIds) {
      if (!cid) continue;
      const squad = clubContext.playersByClub.get(cid);
      if (!squad) continue;
      for (const pl of squad) {
        if (!pl || starterIds.has(pl.id)) continue;
        if ((pl.consecutiveStarts ?? 0) !== 0) {
          pl.consecutiveStarts = 0;
        }
      }
    }
  }

  if (target) {
    target.physicalEffectsApplied = true;
  }
  return true;
}

/**
 * Applies Stage 3C quickSim injury events exactly once per match target using
 * a save-safe `injuryEffectsApplied` guard. Uses recordPlayerInjuryEvent() to
 * avoid duplicate injuryHistory rows and only emits inbox alerts for the user's club.
 */
export function applyQuickSimInjuryEffects(
  allPlayers: Record<string, Player>,
  result: QuickSimMatchResult,
  target: { injuryEffectsApplied?: boolean } | undefined,
  context: {
    date: string;
    season: number;
    fixtureId?: string;
    userClubId?: string;
    inbox?: CareerState['inbox'];
  },
): number {
  if (target?.injuryEffectsApplied) {
    return 0;
  }
  const events = result?.injuryEvents ?? [];
  const appliedByClub = new Map<string, number>();
  let appliedCount = 0;

  for (const ev of events) {
    if (!ev || ev.minutesPlayed <= 0 || ev.recoveryDays <= 0) continue;
    const p = allPlayers[ev.playerId];
    if (!p) continue;
    const unavailable =
      (p.injuryDays ?? 0) > 0 ||
      Boolean(p.injured) ||
      (p.concussionProtocolDays ?? 0) > 0 ||
      (p.suspendedMatches ?? 0) > 0 ||
      Boolean(p.onInternationalDuty);
    if (unavailable) continue;

    const clubKey = ev.clubId || p.clubId || '';
    const clubApplied = appliedByClub.get(clubKey) ?? 0;
    if (clubApplied >= AI_MATCH_MAX_NEW_INJURIES_PER_CLUB) continue;

    p.injuryDays = Math.max(p.injuryDays ?? 0, ev.recoveryDays);
    p.injured = p.injuryDays > 0;
    p.injuryInitialDays = Math.max(p.injuryInitialDays ?? 0, ev.recoveryDays);
    const tierInfo = classifyInjuryTierFromDays(p.injuryDays, ev.tier);
    p.injuryTier = tierInfo.tier;
    p.recentInjuryNameId = ev.labelId;
    p.recentInjuryNameEn = ev.labelEn;

    recordPlayerInjuryEvent(
      p,
      context.date,
      context.season,
      ev.labelId,
      ev.labelEn,
      ev.recoveryDays,
      ev.severity,
    );

    if (
      context.userClubId &&
      p.clubId === context.userClubId &&
      Array.isArray(context.inbox)
    ) {
      const msgId = `msg_inj_match_${p.id}_${context.fixtureId ?? 'qsim'}_${ev.recoveryDays}`;
      if (!context.inbox.some((m) => m.id === msgId)) {
        context.inbox.unshift({
          id: msgId,
          date: context.date,
          read: false,
          category: 'Staff',
          titleId: `Laporan Medis Pasca-Laga: ${p.name} (${ev.recoveryDays} Hari)`,
          titleEn: `Post-Match Medical Report: ${p.name} (${ev.recoveryDays} Days)`,
          bodyId: `${p.name} mengalami ${ev.labelId.toLowerCase()} (${tierInfo.labelId}) saat pertandingan dan membutuhkan pemulihan sekitar ${ev.recoveryDays} hari.`,
          bodyEn: `${p.name} sustained a ${ev.labelEn.toLowerCase()} (${tierInfo.labelEn}) during the match and is expected to recover in around ${ev.recoveryDays} days.`,
        });
      }
    }

    appliedByClub.set(clubKey, clubApplied + 1);
    appliedCount += 1;
  }

  if (target) {
    target.injuryEffectsApplied = true;
  }
  return appliedCount;
}

export interface QuickSimRotationContext {
  homeRestDays?: number;
  awayRestDays?: number;
  consecutiveStartsByPlayer?: Record<string, number>;
}

export function quickSimMatch(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  allPlayers: Record<string, Player>,
  preIndexedPlayersByClub?: Map<string | null, Player[]>,
  rotationContext?: QuickSimRotationContext,
): QuickSimMatchResult {
  let homePlayers: Player[];
  let awayPlayers: Player[];
  if (preIndexedPlayersByClub) {
    homePlayers = preIndexedPlayersByClub.get(homeClub?.id) ?? [];
    awayPlayers = preIndexedPlayersByClub.get(awayClub?.id) ?? [];
  } else {
    homePlayers = [];
    awayPlayers = [];
    for (const p of Object.values(allPlayers)) {
      if (!p) continue;
      if (p.clubId === homeClub?.id) homePlayers.push(p);
      else if (p.clubId === awayClub?.id) awayPlayers.push(p);
    }
  }
  const homeResolved = resolveAvailableMatchXI(homeClub, homePlayers, {
    restDaysSinceLastMatch: rotationContext?.homeRestDays,
    consecutiveStartsByPlayer: rotationContext?.consecutiveStartsByPlayer,
    allowFormationFallback: true,
  });
  const awayResolved = resolveAvailableMatchXI(awayClub, awayPlayers, {
    restDaysSinceLastMatch: rotationContext?.awayRestDays,
    consecutiveStartsByPlayer: rotationContext?.consecutiveStartsByPlayer,
    allowFormationFallback: true,
  });
  const homeXI = homeResolved.starters;
  const awayXI = awayResolved.starters;

  const computeConditionStrengthMod = (xi: Player[]): number => {
    const avgFit = clamp(
      xi.reduce((sum, p) => sum + safeFinite(p.fitness, 85), 0) / xi.length,
      0,
      100,
    );
    const avgSharp = clamp(
      xi.reduce((sum, p) => sum + safeFinite(p.sharpness, 75), 0) / xi.length,
      0,
      100,
    );

    // Gradual fitness modifier centered at 90 (peak +1.0, meaningful fatigue penalty below 80/70, clamped -8.0..+1.0)
    const fitMod =
      avgFit >= 90
        ? clamp((avgFit - 90) * 0.1, 0, 1.0)
        : avgFit >= 80
        ? (avgFit - 90) * 0.14
        : avgFit >= 70
        ? -1.4 + (avgFit - 80) * 0.22
        : clamp(-3.6 + (avgFit - 70) * 0.28, -8.0, -3.6);

    // Smaller sharpness modifier centered at 75 (clamped -3.0..+1.5) so sharpness matters less than fitness
    const sharpMod =
      avgSharp >= 75
        ? clamp((avgSharp - 75) * 0.06, 0, 1.5)
        : clamp((avgSharp - 75) * 0.09, -3.0, 0);

    return fitMod + sharpMod;
  };

  const getTeamStrength = (club: Club, xi: Player[]) => {
    if (xi.length === 0) return clamp(safeFinite(club?.reputation, 50) * 0.7, 20, 95);
    const avgCa = xi.reduce((sum, p) => sum + safeFinite(p.ca, 60), 0) / xi.length;
    const avgMorale = xi.reduce((sum, p) => sum + safeFinite(p.morale, 70), 0) / xi.length;
    const linkSummary = computeTacticalLinkSummary(club, allPlayers);
    const synergyBoost =
      (safeFinite(linkSummary.passAccuracyBonusPct, 0) +
        safeFinite(linkSummary.attackComboBonusPct, 0) +
        safeFinite(linkSummary.defensiveCoverBonusPct, 0)) *
      0.16;
    const fam = safeFinite(club?.tactics?.familiarity, 70);
    const conditionMod = computeConditionStrengthMod(xi);
    return clamp(avgCa * 0.85 + avgMorale * 0.12 + fam * 0.05 + synergyBoost + conditionMod, 20, 120);
  };

  const homeStr = getTeamStrength(homeClub, homeXI) + (fixture.cupRound === 'FINAL' ? 0 : 3.4);
  const awayStr = getTeamStrength(awayClub, awayXI);
  const diff = (homeStr - awayStr) / 22;

  // Manager tactical style modifiers + shared opponent-strength adaptation for background simulation realism
  const styleGoalMod = (
    club: Club,
    selfStr: number,
    oppStr: number,
    isHome: boolean,
  ): { att: number; def: number } => {
    const st = club?.headCoach?.tacticalStyle;
    let att = 0;
    let def = 0;
    if (st === 'Gegenpress') {
      att = 0.16;
      def = 0.08;
    } else if (st === 'Tiki-Taka' || st === 'Vertical Possession') {
      att = 0.11;
      def = -0.05;
    } else if (st === 'Wing Play') {
      att = 0.1;
      def = 0.04;
    } else if (st === 'Catenaccio') {
      att = -0.18;
      def = -0.22;
    } else if (st === 'Low-Block Counter') {
      att = -0.1;
      def = -0.16;
    } else if (st === 'Direct Counter') {
      att = 0.05;
      def = -0.04;
    }
    const adapt = computeOpponentTacticalAdaptation(selfStr, oppStr, isHome, st);
    return {
      att: att + adapt.attackDelta,
      def: def + adapt.defDelta,
    };
  };
  const hMod = styleGoalMod(homeClub, homeStr, awayStr, true);
  const aMod = styleGoalMod(awayClub, awayStr, homeStr, false);

  const homeLambda = clamp(1.32 + diff * 0.65 + hMod.att + aMod.def, 0.35, 3.5);
  const awayLambda = clamp(1.05 - diff * 0.55 + aMod.att + hMod.def, 0.3, 3.1);

  const poisson = (lambda: number) => {
    const L = Math.exp(-clamp(lambda, 0.1, 6));
    let k = 0;
    let p = 1;
    const maxIterations = 7;
    do {
      k++;
      p *= Math.random();
    } while (p > L && k < maxIterations);
    return Math.max(0, k - 1);
  };

  const homeGoals = poisson(homeLambda);
  const awayGoals = poisson(awayLambda);

  const scorers: Array<{ playerId: string; assistId?: string }> = [];
  const participants: QuickSimParticipant[] = [];
  const physicalDeltas: QuickSimPhysicalDelta[] = [];

  const assignGoals = (
    club: Club,
    xi: Player[],
    bench: Player[],
    goals: number,
    conceded: number,
  ): QuickSimInjuryEvent[] => {
    if (xi.length === 0) return [];

    const weights = xi.map((p) =>
      p.position === 'ST'
        ? 8
        : p.position === 'LW' || p.position === 'RW' || p.position === 'AM'
        ? 4.5
        : p.position === 'CM'
        ? 2
        : p.position === 'GK'
        ? 0.01
        : 0.6,
    );
    const totalW = Math.max(0.01, weights.reduce((a, b) => a + b, 0));

    for (let g = 0; g < goals; g++) {
      let r = Math.random() * totalW;
      let chosen = xi[xi.length - 1];
      for (let i = 0; i < xi.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          chosen = xi[i];
          break;
        }
      }
      const assisterPool = xi.filter((p) => p.id !== chosen.id && p.position !== 'GK');
      const assister =
        assisterPool.length > 0 && Math.random() < 0.72
          ? assisterPool[Math.floor(Math.random() * assisterPool.length)]
          : undefined;
      scorers.push({ playerId: chosen.id, assistId: assister?.id });
    }

    const goalsById = new Map<string, number>();
    const assistsById = new Map<string, number>();
    for (const s of scorers) {
      goalsById.set(s.playerId, (goalsById.get(s.playerId) ?? 0) + 1);
      if (s.assistId) assistsById.set(s.assistId, (assistsById.get(s.assistId) ?? 0) + 1);
    }

    const appearances = estimateQuickSimAppearances(fixture, club, xi, bench);
    const resultMod = goals > conceded ? 0.24 : goals === conceded ? 0.02 : -0.24;

    const injuryEvents: QuickSimInjuryEvent[] = [];
    const clubSquad = club.id === homeClub.id ? homePlayers : awayPlayers;
    const preMatchInjured = clubSquad.filter(
      (pl) => (pl.injuryDays ?? 0) > 0 || Boolean(pl.injured) || (pl.concussionProtocolDays ?? 0) > 0,
    ).length;
    let clubNewInjuries = 0;

    appearances.forEach(({ player: p, minutesPlayed, isSubstitute }) => {
      const pGoals = goalsById.get(p.id) ?? 0;
      const pAssists = assistsById.get(p.id) ?? 0;
      const isDef = p.position === 'GK' || p.position === 'CB' || p.position === 'LB' || p.position === 'RB';
      const csBonus = conceded === 0 && isDef ? 0.34 : 0;
      const concededPen = isDef ? Math.min(1.0, conceded * 0.25) : Math.min(0.4, conceded * 0.08);
      const goalBoost = (pGoals >= 1 ? 0.85 : 0) + (pGoals >= 2 ? 0.58 : 0) + (pGoals >= 3 ? 0.42 : 0);
      const assistBoost = (pAssists >= 1 ? 0.52 : 0) + (pAssists >= 2 ? 0.34 : 0);
      const raw = 6.55 + resultMod + csBonus - concededPen + goalBoost + assistBoost + (Math.random() - 0.5) * 0.62;
      const calibrated = raw > 7.8 ? 7.8 + (raw - 7.8) * 0.55 : raw;
      participants.push({
        playerId: p.id,
        rating: Number(clamp(calibrated, 4.9, 9.5).toFixed(1)),
        cleanSheet: conceded === 0 && isDef,
        minutesPlayed,
        isSubstitute,
      });
      physicalDeltas.push(computeAIMatchPhysicalDelta(p, club, minutesPlayed, isSubstitute));

      if (
        minutesPlayed > 0 &&
        clubNewInjuries < AI_MATCH_MAX_NEW_INJURIES_PER_CLUB &&
        preMatchInjured + clubNewInjuries < AI_MATCH_MAX_TOTAL_INJURED_PER_CLUB
      ) {
        const preFit = clamp(safeFinite(p.fitness, 85), 0, 100);
        const exposure = computeAIMatchInjuryExposure(p, club, minutesPlayed, preFit);
        if (exposure.probability > 0) {
          const rng = createSeededRng(`${fixture?.id ?? 'fix'}|${club?.id ?? 'club'}|${p.id}|inj`);
          if (rng() < exposure.probability) {
            const cause: 'TACKLE' | 'FATIGUE' =
              preFit < 72 || minutesPlayed >= 70 ? 'FATIGUE' : 'TACKLE';
            const rolled = rollTieredInjury(cause, false, { rng });
            injuryEvents.push({
              playerId: p.id,
              playerName: p.name,
              clubId: club.id,
              minutesPlayed,
              exposureProb: Number(exposure.probability.toFixed(5)),
              cause,
              severity: rolled.tier === 'MINOR_KNOCK' ? 'KNOCK' : 'SEVERE',
              tier: rolled.tier,
              recoveryDays: rolled.days,
              labelId: rolled.labelId,
              labelEn: rolled.labelEn,
            });
            clubNewInjuries += 1;
          }
        }
      }
    });

    return injuryEvents;
  };

  const homeInjuries = assignGoals(homeClub, homeXI, homeResolved.bench, homeGoals, awayGoals);
  const awayInjuries = assignGoals(awayClub, awayXI, awayResolved.bench, awayGoals, homeGoals);

  return {
    homeGoals,
    awayGoals,
    scorers,
    participants,
    physicalDeltas,
    injuryEvents: [...homeInjuries, ...awayInjuries],
  };
}

export const simulateBackgroundMatch = quickSimMatch;

/**
 * Crash-proof emergency MatchRecord generator used by the Matchday Error Boundary
 * ("Pulihkan & Simulasikan Cepat") so a match can always be recovered and completed cleanly.
 */
export function buildEmergencyQuickSimMatchRecord(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  allPlayers: Record<string, Player>,
): MatchRecord {
  const sim = quickSimMatch(fixture, homeClub, awayClub, allPlayers);
  const homeTactics = normalizeTactics(homeClub?.tactics);
  const awayTactics = normalizeTactics(awayClub?.tactics);

  const goalsByPlayer = new Map<string, number>();
  const assistsByPlayer = new Map<string, number>();
  const events: MatchEvent[] = [
    {
      id: `ev_em_ko_${fixture.id}`,
      minute: 1,
      type: 'KickOff',
      textId: 'Kick-off! Pertandingan disimulasikan dalam mode pemulihan cepat.',
      textEn: 'Kick-off! Match simulated in fast recovery mode.',
    },
  ];

  sim.scorers.forEach((sc, idx) => {
    goalsByPlayer.set(sc.playerId, (goalsByPlayer.get(sc.playerId) ?? 0) + 1);
    if (sc.assistId) {
      assistsByPlayer.set(sc.assistId, (assistsByPlayer.get(sc.assistId) ?? 0) + 1);
    }
    const scorer = allPlayers[sc.playerId];
    const assister = sc.assistId ? allPlayers[sc.assistId] : undefined;
    const min = clamp(Math.round(((idx + 1) / Math.max(1, sim.scorers.length + 1)) * 86) + 2, 2, 90);
    events.push({
      id: `ev_em_goal_${fixture.id}_${idx}`,
      minute: min,
      type: 'Goal',
      clubId: scorer?.clubId ?? undefined,
      playerId: scorer?.id,
      assistPlayerId: assister?.id,
      textId: `GOL! ${scorer?.name ?? 'Pemain'} mencetak gol${assister ? ` (assist ${assister.name})` : ''}.`,
      textEn: `GOAL! ${scorer?.name ?? 'Player'} scores${assister ? ` (assist ${assister.name})` : ''}.`,
    });
  });

  events.push({
    id: `ev_em_ft_${fixture.id}`,
    minute: 90,
    type: 'FullTime',
    textId: `Penuh waktu! ${homeClub.shortName} ${sim.homeGoals} - ${sim.awayGoals} ${awayClub.shortName}.`,
    textEn: `Full-time! ${homeClub.shortName} ${sim.homeGoals} - ${sim.awayGoals} ${awayClub.shortName}.`,
  });

  const playerRatings: MatchPlayerRating[] = sim.participants.map((pt) => {
    const p = allPlayers[pt.playerId];
    return {
      playerId: pt.playerId,
      clubId: p?.clubId ?? homeClub.id,
      name: p?.name ?? 'Player',
      position: p?.position ?? 'CM',
      rating: pt.rating,
      goals: goalsByPlayer.get(pt.playerId) ?? 0,
      assists: assistsByPlayer.get(pt.playerId) ?? 0,
      shots: goalsByPlayer.get(pt.playerId) ?? 0,
      passesCompleted: 28,
      passesAttempted: 35,
      tacklesWon: 1,
      xG: Number(((goalsByPlayer.get(pt.playerId) ?? 0) * 0.42).toFixed(2)),
      xA: Number(((assistsByPlayer.get(pt.playerId) ?? 0) * 0.3).toFixed(2)),
      npxG: Number(((goalsByPlayer.get(pt.playerId) ?? 0) * 0.42).toFixed(2)),
      shotsOnTarget: goalsByPlayer.get(pt.playerId) ?? 0,
      dribblesCompleted: 1,
      chancesCreated: assistsByPlayer.get(pt.playerId) ?? 0,
      openPlayKeyPasses: assistsByPlayer.get(pt.playerId) ?? 0,
      keyTackles: 0,
      interceptions: 1,
      foulsCommitted: 1,
      heatGrid: Array.from({ length: 6 }, () => Array(8).fill(0)),
      minutesPlayed: 90,
      yellowCards: 0,
      redCards: 0,
      endingStamina: 74,
    };
  });

  const homeShots = Math.max(sim.homeGoals + 3, 6);
  const awayShots = Math.max(sim.awayGoals + 2, 5);
  const homeStats: MatchTeamStats = {
    possession: 51,
    shots: homeShots,
    shotsOnTarget: Math.max(sim.homeGoals, Math.round(homeShots * 0.45)),
    bigChances: Math.max(sim.homeGoals, 1),
    xG: Number(Math.max(0.4, sim.homeGoals * 0.72 + 0.35).toFixed(2)),
    passesCompleted: 360,
    passesAttempted: 430,
    tacklesWon: 14,
    interceptions: 11,
    progressivePasses: 38,
    finalThirdEntries: 28,
    fouls: 11,
    corners: 5,
    ppda: 10.5,
  };
  const awayStats: MatchTeamStats = {
    possession: 49,
    shots: awayShots,
    shotsOnTarget: Math.max(sim.awayGoals, Math.round(awayShots * 0.42)),
    bigChances: Math.max(sim.awayGoals, 1),
    xG: Number(Math.max(0.35, sim.awayGoals * 0.72 + 0.3).toFixed(2)),
    passesCompleted: 342,
    passesAttempted: 418,
    tacklesWon: 13,
    interceptions: 10,
    progressivePasses: 34,
    finalThirdEntries: 24,
    fouls: 12,
    corners: 4,
    ppda: 11.2,
  };

  return {
    id: `mrec_${fixture.id}`,
    fixtureId: fixture.id,
    date: fixture.date,
    week: fixture.week,
    tier: fixture.tier,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeGoals: sim.homeGoals,
    awayGoals: sim.awayGoals,
    homeFormation: homeTactics.formation,
    awayFormation: awayTactics.formation,
    homeStats,
    awayStats,
    shots: [],
    events,
    playerRatings,
    zoneGrid: Array.from({ length: 6 }, () => Array(8).fill(1)),
    homePassLinks: [],
    awayPassLinks: [],
    momentumBins: Array.from({ length: 18 }, (_, idx) => ({
      minute: (idx + 1) * 5,
      homePressure: 52,
      awayPressure: 48,
    })),
    matchInjuries: [],
    attendance: Math.round(safeFinite(homeClub?.finances?.stadiumCapacity, 20000) * 0.78),
    weather: 'CLEAR_DAY',
    varLog: [],
  };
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

// ============================================================================
// Consolidated from matchTimelineEngine.ts
// ============================================================================

export type TimelineCategory = 'GOAL' | 'CARD' | 'SUB' | 'TACTIC' | 'VAR_PEN' | 'INJURY' | 'PHASE' | 'CHANCE';

export interface TacticalImpactDelta {
  preMomentum: number; // average pressure for shifting side in [m-10..m]
  postMomentum: number; // average pressure for shifting side in [m..m+10]
  momentumDelta: number; // post - pre
  preXg: number; // xG created in [m-10..m]
  postXg: number; // xG created in [m..m+10]
  xgDelta: number; // post - pre
  postOpponentXg: number; // opponent xG conceded in [m..m+10]
}

export interface ChronologicalTimelineItem {
  id: string;
  minute: number;
  category: TimelineCategory;
  rawType: MatchEvent['type'];
  side: 'home' | 'away' | 'neutral';
  clubId?: string;
  playerId?: string;
  playerName?: string;
  assistPlayerName?: string;
  titleId: string;
  titleEn: string;
  detailId: string;
  detailEn: string;
  scoreAfterHome: number;
  scoreAfterAway: number;
  isKeyEvent: boolean;
  tacticalShift?: MatchTacticalShiftMeta;
  impactDelta?: TacticalImpactDelta;
}

export interface ClubTacticalPosture {
  formation: FormationId;
  mentality: Mentality;
  mode: 'BASE' | 'CHASE' | 'PROTECT' | 'CUSTOM';
  lastShiftMinute: number;
  lastShiftLabelId: string;
  lastShiftLabelEn: string;
}

export interface TimelineStateAtMinute {
  minute: number;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  homeShots: number;
  awayShots: number;
  homeOnTarget: number;
  awayOnTarget: number;
  homeMomentum: number;
  awayMomentum: number;
  homePosture: ClubTacticalPosture;
  awayPosture: ClubTacticalPosture;
  activeEvent: ChronologicalTimelineItem | null;
  latestTacticalShift: ChronologicalTimelineItem | null;
  eventsUpToMinute: ChronologicalTimelineItem[];
}



function detectLegacyTacticalShift(ev: MatchEvent): {
  isShift: boolean;
  mode: 'CHASE' | 'PROTECT' | 'BASE' | 'CUSTOM';
  source: MatchTacticalShiftMeta['source'];
} {
  if (ev.tacticalShift) {
    return {
      isShift: true,
      mode: ev.tacticalShift.mode ?? 'CUSTOM',
      source: ev.tacticalShift.source,
    };
  }
  const combined = `${ev.textId} ${ev.textEn}`.toLowerCase();
  if (ev.type === 'Tactic') {
    if (combined.includes('all-out') || combined.includes('menyerang') || combined.includes('attacking') || combined.includes('mengejar')) {
      return { isShift: true, mode: 'CHASE', source: 'AI_MANAGER' };
    }
    if (combined.includes('parkir') || combined.includes('cautious') || combined.includes('bertahan') || combined.includes('mengunci')) {
      return { isShift: true, mode: 'PROTECT', source: 'AI_MANAGER' };
    }
    if (combined.includes('instruksi') || combined.includes('touchline') || combined.includes('shout')) {
      return { isShift: true, mode: 'CUSTOM', source: 'SHOUT' };
    }
    if (combined.includes('ruang ganti') || combined.includes('team talk')) {
      return { isShift: true, mode: 'CUSTOM', source: 'TEAM_TALK' };
    }
    return { isShift: true, mode: 'CUSTOM', source: 'USER_TACTICS' };
  }
  // Legacy match2DEngine logged AI tactical shifts as type === 'Sub'
  if (
    ev.type === 'Sub' &&
    (combined.includes('perubahan taktik') ||
      combined.includes('tactical shift') ||
      combined.includes('all-out attack') ||
      combined.includes('menyerang total') ||
      combined.includes('parkir bus') ||
      combined.includes('mengunci kemenangan') ||
      combined.includes('protect the lead'))
  ) {
    const mode =
      combined.includes('all-out') || combined.includes('menyerang') || combined.includes('mengejar')
        ? 'CHASE'
        : combined.includes('parkir') || combined.includes('mengunci') || combined.includes('protect')
        ? 'PROTECT'
        : 'CUSTOM';
    return { isShift: true, mode, source: 'AI_MANAGER' };
  }
  return { isShift: false, mode: 'BASE', source: 'AI_MANAGER' };
}

function classifyEventCategory(ev: MatchEvent, isLegacyShift: boolean): TimelineCategory {
  if (isLegacyShift || ev.type === 'Tactic') return 'TACTIC';
  switch (ev.type) {
    case 'Goal':
      return 'GOAL';
    case 'YellowCard':
    case 'RedCard':
      return 'CARD';
    case 'Sub':
      return 'SUB';
    case 'VAR':
    case 'Penalty':
      return 'VAR_PEN';
    case 'Injury':
      return 'INJURY';
    case 'KickOff':
    case 'HalfTime':
    case 'FullTime':
      return 'PHASE';
    default:
      return 'CHANCE';
  }
}

function getMomentumBins(match: MatchRecord): MatchMomentumBin[] {
  if (match.momentumBins && match.momentumBins.length > 0) {
    return match.momentumBins;
  }
  // Synthesize 18 five-minute bins from shots & events if missing
  const bins: MatchMomentumBin[] = [];
  for (let m = 5; m <= 90; m += 5) {
    const start = m - 5;
    let homeP = 42 + Math.round((match.homeStats.possession - 50) * 0.45);
    let awayP = 42 + Math.round((match.awayStats.possession - 50) * 0.45);
    match.shots
      .filter((s) => s.minute > start && s.minute <= m)
      .forEach((s) => {
        const boost = s.outcome === 'Goal' ? 28 : s.outcome === 'Saved' ? 16 : 10;
        if (s.clubId === match.homeClubId) homeP += boost;
        else awayP += boost;
      });
    match.events
      .filter((e) => e.minute > start && e.minute <= m)
      .forEach((e) => {
        if (e.type === 'Goal') {
          if (e.clubId === match.homeClubId) homeP += 18;
          else if (e.clubId === match.awayClubId) awayP += 18;
        } else if (e.type === 'RedCard') {
          if (e.clubId === match.homeClubId) awayP += 16;
          else if (e.clubId === match.awayClubId) homeP += 16;
        }
      });
    bins.push({
      minute: m,
      homePressure: clamp(Math.round(homeP), 15, 96),
      awayPressure: clamp(Math.round(awayP), 15, 96),
    });
  }
  return bins;
}

export function computeTacticalImpactDelta(
  minute: number,
  side: 'home' | 'away',
  match: MatchRecord,
): TacticalImpactDelta {
  const bins = getMomentumBins(match);
  const preBins = bins.filter((b) => b.minute >= Math.max(5, minute - 10) && b.minute <= Math.max(5, minute));
  const postBins = bins.filter((b) => b.minute > minute && b.minute <= Math.min(95, minute + 15));

  const avgSide = (arr: MatchMomentumBin[]) => {
    if (arr.length === 0) return 45;
    const sum = arr.reduce((acc, b) => acc + (side === 'home' ? b.homePressure : b.awayPressure), 0);
    return Math.round(sum / arr.length);
  };

  const preMomentum = avgSide(preBins);
  const postMomentum = avgSide(postBins.length > 0 ? postBins : preBins);

  const sideClubId = side === 'home' ? match.homeClubId : match.awayClubId;
  const oppClubId = side === 'home' ? match.awayClubId : match.homeClubId;

  const preXg = match.shots
    .filter((s) => s.clubId === sideClubId && s.minute >= Math.max(0, minute - 10) && s.minute <= minute)
    .reduce((acc, s) => acc + s.xG, 0);
  const postXg = match.shots
    .filter((s) => s.clubId === sideClubId && s.minute > minute && s.minute <= Math.min(98, minute + 15))
    .reduce((acc, s) => acc + s.xG, 0);
  const postOpponentXg = match.shots
    .filter((s) => s.clubId === oppClubId && s.minute > minute && s.minute <= Math.min(98, minute + 15))
    .reduce((acc, s) => acc + s.xG, 0);

  return {
    preMomentum,
    postMomentum,
    momentumDelta: postMomentum - preMomentum,
    preXg: Number(preXg.toFixed(2)),
    postXg: Number(postXg.toFixed(2)),
    xgDelta: Number((postXg - preXg).toFixed(2)),
    postOpponentXg: Number(postOpponentXg.toFixed(2)),
  };
}

function inferMentalityFromMode(mode: 'BASE' | 'CHASE' | 'PROTECT' | 'CUSTOM', club?: Club): Mentality {
  if (mode === 'CHASE') return 'Attacking';
  if (mode === 'PROTECT') return 'Defensive';
  return club?.tactics.teamInstructions.mentality ?? 'Balanced';
}

export function buildChronologicalMatchTimeline(
  match: MatchRecord,
  homeClub?: Club,
  awayClub?: Club,
  players?: Record<string, Player>,
): ChronologicalTimelineItem[] {
  const homeName = homeClub?.shortName ?? homeClub?.name ?? 'Home';
  const awayName = awayClub?.shortName ?? awayClub?.name ?? 'Away';

  const ratingNameMap = new Map<string, string>();
  match.playerRatings.forEach((r) => ratingNameMap.set(r.playerId, r.name));
  const resolvePlayerName = (pid?: string) => {
    if (!pid) return undefined;
    return players?.[pid]?.name ?? ratingNameMap.get(pid);
  };

  // Deduplicate and sort base events chronologically
  const rawEvents = [...(match.events ?? [])].sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    const rank = (t: MatchEvent['type']) =>
      t === 'KickOff' ? 0 : t === 'HalfTime' ? 1 : t === 'FullTime' ? 99 : t === 'Goal' ? 2 : t === 'Tactic' ? 3 : 4;
    return rank(a.type) - rank(b.type);
  });

  // Ensure KickOff, HalfTime, FullTime anchor milestones exist
  const hasKO = rawEvents.some((e) => e.type === 'KickOff');
  const hasHT = rawEvents.some((e) => e.type === 'HalfTime');
  const hasFT = rawEvents.some((e) => e.type === 'FullTime');

  const workingEvents: MatchEvent[] = [...rawEvents];
  if (!hasKO) {
    workingEvents.unshift({
      id: `tl_ko_${match.id}`,
      minute: 0,
      type: 'KickOff',
      textId: `Kick-off: ${homeName} (${match.homeFormation}) vs ${awayName} (${match.awayFormation})`,
      textEn: `Kick-off: ${homeName} (${match.homeFormation}) vs ${awayName} (${match.awayFormation})`,
    });
  }
  if (!hasHT) {
    workingEvents.push({
      id: `tl_ht_${match.id}`,
      minute: 45,
      type: 'HalfTime',
      textId: 'Turun minum — jeda evaluasi taktik kedua pelatih.',
      textEn: 'Half-time — both coaching benches review first-half metrics.',
    });
  }
  if (!hasFT) {
    workingEvents.push({
      id: `tl_ft_${match.id}`,
      minute: 90,
      type: 'FullTime',
      textId: `Peluit akhir: ${homeName} ${match.homeGoals} - ${match.awayGoals} ${awayName}.`,
      textEn: `Full-time whistle: ${homeName} ${match.homeGoals} - ${match.awayGoals} ${awayName}.`,
    });
  }

  // Re-sort after adding phase anchors
  workingEvents.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    const order = (t: MatchEvent['type']) =>
      t === 'KickOff' ? 0 : t === 'HalfTime' ? 50 : t === 'FullTime' ? 99 : 20;
    return order(a.type) - order(b.type);
  });

  // Convert raw events into normalized timeline items with running score
  let runningHome = 0;
  let runningAway = 0;
  const items: ChronologicalTimelineItem[] = [];

  for (const ev of workingEvents) {
    const side: 'home' | 'away' | 'neutral' =
      ev.clubId === match.homeClubId ? 'home' : ev.clubId === match.awayClubId ? 'away' : 'neutral';

    if (ev.type === 'Goal') {
      if (side === 'home') runningHome += 1;
      else if (side === 'away') runningAway += 1;
    }

    const legacyShift = detectLegacyTacticalShift(ev);
    const category = classifyEventCategory(ev, legacyShift.isShift);

    // Filter noisy non-key chances if timeline is very dense (keep saves/chances only if notable, or always keep key categories)
    if (category === 'CHANCE' && ev.type !== 'Save' && workingEvents.length > 32) {
      continue;
    }

    let tacticalShift = ev.tacticalShift;
    if (category === 'TACTIC' && !tacticalShift && side !== 'neutral') {
      const club = side === 'home' ? homeClub : awayClub;
      const clubLabel = side === 'home' ? homeName : awayName;
      const baseFormation = side === 'home' ? match.homeFormation : match.awayFormation;
      const toMentality = inferMentalityFromMode(legacyShift.mode, club);
      const triggerId =
        legacyShift.mode === 'CHASE'
          ? `Tertinggal di menit ${ev.minute}' — menaikkan garis tekan`
          : legacyShift.mode === 'PROTECT'
          ? `Unggul di menit ${ev.minute}' — merapatkan blok pertahanan`
          : `Penyesuaian ritme & struktur taktik di menit ${ev.minute}'`;
      const triggerEn =
        legacyShift.mode === 'CHASE'
          ? `Trailing at ${ev.minute}' — pushing defensive line & tempo higher`
          : legacyShift.mode === 'PROTECT'
          ? `Leading at ${ev.minute}' — compressing defensive block to protect lead`
          : `Mid-match tactical & tempo adjustment at ${ev.minute}'`;

      const rationaleId =
        legacyShift.mode === 'CHASE'
          ? `${clubLabel} beralih ke mentalitas Menyerang untuk membanjiri kotak penalti lawan dan merebut bola lebih tinggi.`
          : legacyShift.mode === 'PROTECT'
          ? `${clubLabel} menurunkan garis pertahanan dan memperlambat tempo agar ruang antar lini tertutup rapat.`
          : `${clubLabel} mengubah instruksi pinggir lapangan guna merespons pola penguasaan bola lawan.`;
      const rationaleEn =
        legacyShift.mode === 'CHASE'
          ? `${clubLabel} switched to Attacking mentality to overload the final third and press higher up the pitch.`
          : legacyShift.mode === 'PROTECT'
          ? `${clubLabel} dropped into a compact Cautious block to starve central lanes and manage transitions.`
          : `${clubLabel} applied touchline tactical adjustments to counter the opponent's midfield buildup.`;

      tacticalShift = {
        source: legacyShift.source,
        clubId: ev.clubId ?? (side === 'home' ? match.homeClubId : match.awayClubId),
        side,
        mode: legacyShift.mode,
        fromFormation: baseFormation,
        toFormation: baseFormation,
        fromMentality: club?.tactics.teamInstructions.mentality ?? 'Balanced',
        toMentality,
        triggerId,
        triggerEn,
        rationaleId,
        rationaleEn,
      };
    }

    const playerName = resolvePlayerName(ev.playerId);
    const assistPlayerName = resolvePlayerName(ev.assistPlayerId);
    const clubLabel = side === 'home' ? homeName : side === 'away' ? awayName : '';

    let titleId = ev.textId;
    let titleEn = ev.textEn;
    if (category === 'GOAL') {
      titleId = `GOL! ${playerName ?? clubLabel} (${runningHome}-${runningAway})`;
      titleEn = `GOAL! ${playerName ?? clubLabel} (${runningHome}-${runningAway})`;
    } else if (category === 'CARD') {
      titleId = `${ev.type === 'RedCard' ? 'Kartu Merah' : 'Kartu Kuning'} — ${playerName ?? clubLabel}`;
      titleEn = `${ev.type === 'RedCard' ? 'Red Card' : 'Yellow Card'} — ${playerName ?? clubLabel}`;
    } else if (category === 'SUB') {
      titleId = `Pergantian Pemain · ${clubLabel}`;
      titleEn = `Substitution · ${clubLabel}`;
    } else if (category === 'TACTIC') {
      titleId = `Pergeseran Taktik · ${clubLabel}`;
      titleEn = `Tactical Shift · ${clubLabel}`;
    } else if (category === 'VAR_PEN') {
      titleId = ev.type === 'VAR' ? `Tinjauan VAR · ${clubLabel || 'Laga'}` : `Penalti · ${clubLabel}`;
      titleEn = ev.type === 'VAR' ? `VAR Review · ${clubLabel || 'Match'}` : `Penalty · ${clubLabel}`;
    } else if (category === 'INJURY') {
      titleId = `Cedera · ${playerName ?? clubLabel}`;
      titleEn = `Injury · ${playerName ?? clubLabel}`;
    } else if (category === 'PHASE') {
      titleId = ev.type === 'KickOff' ? 'Kick-Off Babak 1' : ev.type === 'HalfTime' ? 'Turun Minum (HT)' : 'Peluit Akhir (FT)';
      titleEn = ev.type === 'KickOff' ? 'Kick-Off 1st Half' : ev.type === 'HalfTime' ? 'Half-Time (HT)' : 'Full-Time (FT)';
    }

    const impactDelta =
      category === 'TACTIC' && side !== 'neutral'
        ? computeTacticalImpactDelta(ev.minute, side, match)
        : undefined;

    items.push({
      id: ev.id,
      minute: clamp(ev.minute, 0, 96),
      category,
      rawType: ev.type,
      side,
      clubId: ev.clubId,
      playerId: ev.playerId,
      playerName,
      assistPlayerName,
      titleId,
      titleEn,
      detailId: ev.textId,
      detailEn: ev.textEn,
      scoreAfterHome: runningHome,
      scoreAfterAway: runningAway,
      isKeyEvent: category !== 'CHANCE',
      tacticalShift,
      impactDelta,
    });
  }

  // Synthesize deterministic AI tactical shift turning points for legacy matches that have < 2 tactical shifts
  const existingTactics = items.filter((it) => it.category === 'TACTIC');
  if (existingTactics.length < 2) {
    const synthesized: ChronologicalTimelineItem[] = [];
    const bins = getMomentumBins(match);

    // 1. Check for major momentum swing (>22 pt shift between consecutive 5-min windows) or 2nd-half game-state shift
    let peakSwingBin: { minute: number; side: 'home' | 'away'; swing: number } | null = null;
    for (let i = 1; i < bins.length; i++) {
      const prevNet = bins[i - 1].homePressure - bins[i - 1].awayPressure;
      const curNet = bins[i].homePressure - bins[i].awayPressure;
      const diff = curNet - prevNet;
      if (Math.abs(diff) >= 20 && (!peakSwingBin || Math.abs(diff) > peakSwingBin.swing)) {
        peakSwingBin = {
          minute: bins[i].minute,
          side: diff > 0 ? 'home' : 'away',
          swing: Math.abs(diff),
        };
      }
    }

    const scoreAtMinute = (m: number) => {
      let h = 0;
      let a = 0;
      items.forEach((it) => {
        if (it.minute <= m && it.category === 'GOAL') {
          h = it.scoreAfterHome;
          a = it.scoreAfterAway;
        }
      });
      return { h, a };
    };

    // Synthesize 65' tactical inflection based on game state if no tactic event near 60-78'
    const hasLateTactic = existingTactics.some((t) => t.minute >= 58 && t.minute <= 82);
    if (!hasLateTactic) {
      const targetMin = 66;
      const sc = scoreAtMinute(targetMin);
      const trailingSide: 'home' | 'away' =
        sc.h < sc.a ? 'home' : sc.a < sc.h ? 'away' : match.awayStats.possession < 48 ? 'away' : 'home';
      const isTrailing = (trailingSide === 'home' && sc.h < sc.a) || (trailingSide === 'away' && sc.a < sc.h);
      const mode: 'CHASE' | 'PROTECT' | 'CUSTOM' = isTrailing ? 'CHASE' : sc.h !== sc.a ? 'PROTECT' : 'CUSTOM';
      const sideClubId = trailingSide === 'home' ? match.homeClubId : match.awayClubId;
      const sideName = trailingSide === 'home' ? homeName : awayName;
      const form = trailingSide === 'home' ? match.homeFormation : match.awayFormation;

      const meta: MatchTacticalShiftMeta = {
        source: 'SYNTHESIZED',
        clubId: sideClubId,
        side: trailingSide,
        mode,
        fromFormation: form,
        toFormation: form,
        fromMentality: 'Balanced',
        toMentality: mode === 'CHASE' ? 'Attacking' : mode === 'PROTECT' ? 'Defensive' : 'Positive',
        triggerId: isTrailing
          ? `Tertinggal ${sc.h}-${sc.a} memasuki fase akhir babak kedua`
          : `Evaluasi momentum AI pada menit ${targetMin}' (skor ${sc.h}-${sc.a})`,
        triggerEn: isTrailing
          ? `Trailing ${sc.h}-${sc.a} entering the final third of the second half`
          : `AI momentum phase inflection at ${targetMin}' (score ${sc.h}-${sc.a})`,
        rationaleId: isTrailing
          ? `${sideName} menaikkan tempo umpan vertikal dan mendorong full-back lebih tinggi untuk memecah blok lawan.`
          : `${sideName} menyesuaikan tinggi garis pressing guna mengamankan transisi di lini tengah.`,
        rationaleEn: isTrailing
          ? `${sideName} increased vertical passing tempo and pushed full-backs higher to overload the box.`
          : `${sideName} recalibrated pressing height to stabilize central transitions and control space.`,
      };

      synthesized.push({
        id: `tl_syn_late_${match.id}`,
        minute: targetMin,
        category: 'TACTIC',
        rawType: 'Tactic',
        side: trailingSide,
        clubId: sideClubId,
        titleId: `Adaptasi Taktik AI · ${sideName}`,
        titleEn: `AI Tactical Adaptation · ${sideName}`,
        detailId: meta.rationaleId,
        detailEn: meta.rationaleEn,
        scoreAfterHome: sc.h,
        scoreAfterAway: sc.a,
        isKeyEvent: true,
        tacticalShift: meta,
        impactDelta: computeTacticalImpactDelta(targetMin, trailingSide, match),
      });
    }

    if (peakSwingBin && !existingTactics.some((t) => Math.abs(t.minute - peakSwingBin!.minute) <= 8)) {
      const m = clamp(peakSwingBin.minute - 3, 15, 84);
      const sc = scoreAtMinute(m);
      const side = peakSwingBin.side;
      const sideClubId = side === 'home' ? match.homeClubId : match.awayClubId;
      const sideName = side === 'home' ? homeName : awayName;
      const form = side === 'home' ? match.homeFormation : match.awayFormation;

      const meta: MatchTacticalShiftMeta = {
        source: 'SYNTHESIZED',
        clubId: sideClubId,
        side,
        mode: 'CUSTOM',
        fromFormation: form,
        toFormation: form,
        fromMentality: 'Balanced',
        toMentality: 'Positive',
        triggerId: `Lonjakan momentum +${peakSwingBin.swing} poin terdeteksi mesin AI`,
        triggerEn: `AI engine detected a +${peakSwingBin.swing} pt momentum surge`,
        rationaleId: `${sideName} memperketat counter-press di sepertiga tengah sehingga memaksa turnover cepat dan dominasi wilayah.`,
        rationaleEn: `${sideName} tightened middle-third counter-pressing, forcing rapid turnovers and territorial control.`,
      };

      synthesized.push({
        id: `tl_syn_swing_${match.id}_${m}`,
        minute: m,
        category: 'TACTIC',
        rawType: 'Tactic',
        side,
        clubId: sideClubId,
        titleId: `Titik Balik Momentum · ${sideName}`,
        titleEn: `Momentum Inflection · ${sideName}`,
        detailId: meta.rationaleId,
        detailEn: meta.rationaleEn,
        scoreAfterHome: sc.h,
        scoreAfterAway: sc.a,
        isKeyEvent: true,
        tacticalShift: meta,
        impactDelta: computeTacticalImpactDelta(m, side, match),
      });
    }

    items.push(...synthesized);
    items.sort((a, b) => a.minute - b.minute);
  }

  return items;
}

export function computeTimelineStateAtMinute(
  minute: number,
  timeline: ChronologicalTimelineItem[],
  match: MatchRecord,
  homeClub?: Club,
  awayClub?: Club,
): TimelineStateAtMinute {
  const m = clamp(minute, 0, 95);
  const eventsUpToMinute = timeline.filter((it) => it.minute <= m);

  // Score up to minute m
  let homeGoals = 0;
  let awayGoals = 0;
  eventsUpToMinute.forEach((it) => {
    if (it.category === 'GOAL') {
      homeGoals = it.scoreAfterHome;
      awayGoals = it.scoreAfterAway;
    }
  });
  // At FT (>= 90), align strictly with final matchRecord goals in case of missing goal events
  if (m >= 90) {
    homeGoals = match.homeGoals;
    awayGoals = match.awayGoals;
  }

  // Shots & xG up to minute m
  const homeShotsArr = match.shots.filter((s) => s.clubId === match.homeClubId && s.minute <= m);
  const awayShotsArr = match.shots.filter((s) => s.clubId === match.awayClubId && s.minute <= m);
  const homeXg = Number(homeShotsArr.reduce((acc, s) => acc + s.xG, 0).toFixed(2));
  const awayXg = Number(awayShotsArr.reduce((acc, s) => acc + s.xG, 0).toFixed(2));
  const homeOnTarget = homeShotsArr.filter((s) => s.outcome === 'Goal' || s.outcome === 'Saved').length;
  const awayOnTarget = awayShotsArr.filter((s) => s.outcome === 'Goal' || s.outcome === 'Saved').length;

  // Momentum at minute m
  const bins = getMomentumBins(match);
  const activeBin = bins.find((b) => m <= b.minute) ?? bins[bins.length - 1];
  const homeMomentum = activeBin?.homePressure ?? 50;
  const awayMomentum = activeBin?.awayPressure ?? 50;

  // Track Home & Away tactical postures up to minute m
  const homePosture: ClubTacticalPosture = {
    formation: match.homeFormation,
    mentality: homeClub?.tactics.teamInstructions.mentality ?? 'Balanced',
    mode: 'BASE',
    lastShiftMinute: 0,
    lastShiftLabelId: 'Rencana awal kick-off',
    lastShiftLabelEn: 'Initial kick-off gameplan',
  };
  const awayPosture: ClubTacticalPosture = {
    formation: match.awayFormation,
    mentality: awayClub?.tactics.teamInstructions.mentality ?? 'Balanced',
    mode: 'BASE',
    lastShiftMinute: 0,
    lastShiftLabelId: 'Rencana awal kick-off',
    lastShiftLabelEn: 'Initial kick-off gameplan',
  };

  let latestTacticalShift: ChronologicalTimelineItem | null = null;
  eventsUpToMinute.forEach((it) => {
    if (it.category === 'TACTIC' && it.tacticalShift) {
      latestTacticalShift = it;
      const target = it.tacticalShift.side === 'home' ? homePosture : awayPosture;
      if (it.tacticalShift.toFormation) target.formation = it.tacticalShift.toFormation;
      if (it.tacticalShift.toMentality) target.mentality = it.tacticalShift.toMentality;
      if (it.tacticalShift.mode) target.mode = it.tacticalShift.mode;
      target.lastShiftMinute = it.minute;
      target.lastShiftLabelId = it.tacticalShift.triggerId;
      target.lastShiftLabelEn = it.tacticalShift.triggerEn;
    }
  });

  // Active event is the latest key event at or before minute m
  const keyUpTo = eventsUpToMinute.filter((it) => it.isKeyEvent);
  const activeEvent = keyUpTo.length > 0 ? keyUpTo[keyUpTo.length - 1] : eventsUpToMinute[eventsUpToMinute.length - 1] ?? null;

  return {
    minute: m,
    homeGoals,
    awayGoals,
    homeXg,
    awayXg,
    homeShots: homeShotsArr.length,
    awayShots: awayShotsArr.length,
    homeOnTarget,
    awayOnTarget,
    homeMomentum,
    awayMomentum,
    homePosture,
    awayPosture,
    activeEvent,
    latestTacticalShift,
    eventsUpToMinute,
  };
}
