export type Language = 'id' | 'en';
export type DisplayCurrency = 'EUR' | 'GBP' | 'USD' | 'IDR';

export type LeagueTier = 'LIGA_1' | 'LIGA_2' | 'LIGA_NUSANTARA';
export type LeagueGroup = 'NATIONAL' | 'WEST' | 'EAST';
export type ClubRegion = 'EUROPE' | 'ASIA' | 'INDONESIA' | 'AMERICAS';
export type Confederation = 'EUROPE' | 'ASIA' | 'SOUTH_AMERICA' | 'NORTH_AMERICA';

export type NationId =
  // Europe (7)
  | 'ENG'
  | 'ESP'
  | 'ITA'
  | 'GER'
  | 'FRA'
  | 'NED'
  | 'POR'
  // Asia (11)
  | 'JPN'
  | 'KOR'
  | 'KSA'
  | 'CHN'
  | 'QAT'
  | 'AUS'
  | 'THA'
  | 'MAS'
  | 'VIE'
  | 'SGP'
  | 'IDN'
  // Americas (2)
  | 'BRA'
  | 'USA';

export type WorldLeagueId =
  // Europe Tier 1 & Tier 2
  | 'ENG_1' | 'ENG_2'
  | 'ESP_1' | 'ESP_2'
  | 'ITA_1' | 'ITA_2'
  | 'GER_1' | 'GER_2'
  | 'FRA_1' | 'FRA_2'
  | 'NED_1' | 'NED_2'
  | 'POR_1' | 'POR_2'
  // Asia Tier 1 & Tier 2
  | 'JPN_1' | 'JPN_2'
  | 'KOR_1' | 'KOR_2'
  | 'KSA_1' | 'KSA_2'
  | 'CHN_1' | 'CHN_2'
  | 'QAT_1' | 'QAT_2'
  | 'AUS_1' | 'AUS_2'
  | 'THA_1' | 'THA_2'
  | 'MAS_1' | 'MAS_2'
  | 'VIE_1' | 'VIE_2'
  | 'SGP_1' | 'SGP_2'
  | 'IDN_1' | 'IDN_2'
  // Americas Tier 1 & Tier 2
  | 'BRA_1' | 'BRA_2'
  | 'USA_1' | 'USA_2';

export type ClubDnaId =
  | 'POSSESSION_LAB'
  | 'HIGH_PRESS'
  | 'CATENACCIO_CRAFT'
  | 'WING_FLAIR'
  | 'YOUTH_FACTORY'
  | 'PHYSICAL_DIRECT'
  | 'BALANCED_AMBITION';

export type AsianLeagueId =
  | 'J1_LEAGUE'
  | 'K_LEAGUE_1'
  | 'THAI_LEAGUE_1'
  | 'MALAYSIA_SUPER'
  | 'SAUDI_PRO'
  | 'A_LEAGUE'
  | 'V_LEAGUE_1'
  | 'SINGAPORE_PL'
  | 'CHINESE_SUPER'
  | 'QATAR_STARS';

export type Position = 'GK' | 'LB' | 'CB' | 'RB' | 'DM' | 'CM' | 'AM' | 'LW' | 'RW' | 'ST';
export type PositionCategory = 'GK' | 'DEF' | 'MID' | 'FWD';

export type PlayerDuty = 'Defend' | 'Support' | 'Attack';

export type PlayerTrait =
  | 'CutsInside'
  | 'KillerThroughBalls'
  | 'CurlsBall'
  | 'DictatesTempo'
  | 'LongRangeShots'
  | 'RunsWithBallOften'
  | 'MarksTightly'
  | 'ArrivesLateInBox';

export type SquadRole =
  | 'StarPlayer'
  | 'ImportantPlayer'
  | 'RegularStarter'
  | 'SquadPlayer'
  | 'ImpactSub'
  | 'Prospect';

export type InteractionTone = 'Calm' | 'Assertive' | 'Passionate' | 'Cautious';

export type PlayerTalkTopic =
  | 'PRAISE_FORM'
  | 'CRITICIZE_FORM'
  | 'PRAISE_TRAINING'
  | 'DISCUSS_PLAYTIME'
  | 'DISCUSS_TRANSFER'
  | 'WARN_CONDUCT';

export type PlayerRole =
  | 'Goalkeeper'
  | 'Sweeper Keeper'
  | 'Central Defender'
  | 'Ball-Playing Defender'
  | 'Libero'
  | 'Wide Centre-Back'
  | 'No-Nonsense Centre-Back'
  | 'Full-Back'
  | 'Inverted Full-Back'
  | 'Wing-Back'
  | 'Inverted Wing-Back'
  | 'Complete Wing-Back'
  | 'Anchor Man'
  | 'Deep-Lying Playmaker'
  | 'Ball-Winning Midfielder'
  | 'Regista'
  | 'Segundo Volante'
  | 'Half-Back'
  | 'Central Midfielder'
  | 'Box-to-Box Midfielder'
  | 'Mezzala'
  | 'Carrilero'
  | 'Advanced Playmaker'
  | 'Shadow Striker'
  | 'Enganche'
  | 'Trequartista'
  | 'Winger'
  | 'Inside Forward'
  | 'Inverted Winger'
  | 'Wide Playmaker'
  | 'Raumdeuter'
  | 'Wide Target Forward'
  | 'Advanced Forward'
  | 'Pressing Forward'
  | 'Deep-Lying Forward'
  | 'Target Forward'
  | 'Complete Forward'
  | 'False Nine'
  | 'Last Shoulder'
  | 'Poacher';

export interface PlayerInstructions {
  // Ball & Distribution
  shootMore: boolean;
  dribbleMore: boolean;
  takeMoreRisks: boolean;
  crossEarly: boolean;
  crossFromByline: boolean;
  // Movement
  getFurtherForward: boolean;
  holdPosition: boolean;
  roamFromPosition: boolean;
  stayWider: boolean;
  cutInside: boolean;
  // Defending
  pressMore: boolean;
  tackleHarder: boolean;
  markTighter: boolean;
}

export type TacticalPhaseKey =
  | 'IN_POSSESSION'
  | 'OUT_OF_POSSESSION'
  | 'ATTACKING_TRANSITION'
  | 'DEFENSIVE_TRANSITION';

export interface PlayerTacticalSlot {
  slotIndex: number;
  position: Position;
  x: number; // 0..100 (left-to-right width on pitch)
  y: number; // 0..100 (0 = own goal, 100 = opponent goal)
  playerId: string | null;
  role: PlayerRole;
  duty: PlayerDuty;
  instructions: PlayerInstructions;
  /** Optional custom manager-dragged coordinates per tactical phase (free positioning beyond presets) */
  phaseCoords?: Partial<Record<TacticalPhaseKey, { x: number; y: number }>>;
}

export type Mentality = 'Very Defensive' | 'Defensive' | 'Balanced' | 'Positive' | 'Attacking';
export type TempoLevel = 'Much Lower' | 'Lower' | 'Standard' | 'Higher' | 'Much Higher';
export type DirectnessLevel = 'Shorter' | 'Standard' | 'More Direct';
export type WidthLevel = 'Narrow' | 'Balanced' | 'Wide';
export type LineHeight = 'Low' | 'Standard' | 'High';
export type PressingIntensity = 'Low' | 'Standard' | 'High' | 'Urgent';
export type AttackFocus = 'Mixed' | 'Left' | 'Right' | 'BothFlanks' | 'Center';
export type CrossingStyle = 'Mixed' | 'Low' | 'Whipped' | 'Floated';
export type GKDistribution = 'Mixed' | 'ShortToDefenders' | 'RollToFlanks' | 'LongToTarget';
export type DefensiveTrap = 'Balanced' | 'ForceOutside' | 'ForceInside';
export type BuildUpStructure = 'BackTwoPivot' | 'BackThree' | 'DirectSkip';
export type PressingTrigger = 'Balanced' | 'CenterBacks' | 'Fullbacks' | 'MidfieldTurn' | 'TouchlineTrap';
export type PossessionRetention = 'Low' | 'Balanced' | 'High';
export type DefensiveCompactness = 'Compact' | 'Standard' | 'Wide';
export type TransitionBehavior = 'FastCounter' | 'ControlledBuild' | 'CounterPressHold' | 'ImmediateRegroup';

export interface TeamInstructions {
  // Core & Phase 1: In Possession
  mentality: Mentality;
  tempo: TempoLevel;
  directness: DirectnessLevel;
  width: WidthLevel;
  playOutFromBack: boolean;
  workBallIntoBox: boolean;
  attackFocus: AttackFocus;
  crossingStyle: CrossingStyle;
  overlapFlanks: boolean;
  underlapFlanks: boolean;
  beMoreExpressive: boolean;
  buildUpStructure?: BuildUpStructure;
  possessionRetention?: PossessionRetention;
  // Phase 2: In Transition
  counterPress: boolean;
  regroup: boolean;
  counterAttack: boolean;
  gkDistribution: GKDistribution;
  transitionBehavior?: TransitionBehavior;
  // Phase 3: Out of Possession
  defensiveLine: LineHeight;
  lineOfEngagement: LineHeight;
  pressing: PressingIntensity;
  pressingTrigger?: PressingTrigger;
  defensiveCompactness?: DefensiveCompactness;
  preventShortGk: boolean;
  offsideTrap: boolean;
  defensiveTrap: DefensiveTrap;
  getStuckIn: boolean;
}

export type PlayerInjurySeverity = 'NONE' | 'NIGGLE' | 'KNOCK' | 'SEVERE';

export type AutoSubPresetId =
  | 'BALANCED'
  | 'YOUTH_DEV'
  | 'PROTECT_LEAD'
  | 'CHASE_GOALS'
  | 'HEAVY_ROTATION'
  | 'CUSTOM';

export type YouthSubPolicy = 'OFF' | 'COMFORTABLE_LEAD' | 'ALWAYS_AFTER_MIN';

export interface AutoSubConfig {
  enabled: boolean;
  preset?: AutoSubPresetId;
  maxAutoSubs: number; // 1..5
  fatigueThreshold: number; // 55 | 60 | 65 | 68
  subOnFatigue: boolean;
  subOnInjury?: boolean;
  protectYellowCard: boolean;
  adaptToScoreline: boolean;
  subPoorPerformance: boolean;
  // Multi-scenario team needs & youth development
  youthPolicy?: YouthSubPolicy;
  youthMaxAge?: 21 | 23;
  youthTriggerMinute?: number; // 60 | 65 | 70 | 75
  youthMinSubs?: number; // 1 | 2
  preferYouthOnFatigue?: boolean;
  protectStarPlayers?: boolean;
  preserveSubWindowForLate?: boolean;
  chaseGoalMinute?: number; // 58 | 65 | 72
  lockLeadMinute?: number; // 70 | 76 | 82
}

export type AssistantAdviceTrigger =
  | 'INJURY'
  | 'FATIGUE'
  | 'YELLOW_CARD'
  | 'SCORELINE'
  | 'POOR_RATING'
  | 'YOUTH_DEV'
  | 'REST_STAR';

export interface AssistantAdvice {
  id: string;
  minute: number;
  trigger: AssistantAdviceTrigger;
  priority: 'high' | 'medium';
  headlineId: string;
  headlineEn: string;
  detailId: string;
  detailEn: string;
  outPlayerId?: string;
  inPlayerId?: string;
  suggestedMentality?: Mentality;
  autoApplied?: boolean;
}

export type StaffRole =
  | 'AssistantManager'
  | 'AttackingCoach'
  | 'DefensiveGKCoach'
  | 'FitnessCoach'
  | 'HeadOfYouth'
  | 'ChiefScout'
  | 'HeadPhysio'
  | 'SetPieceCoach'
  | 'PerformanceAnalyst';

export interface StaffAttributes {
  tactical: number; // 1..20
  coaching: number; // 1..20
  fitness: number; // 1..20
  judging: number; // 1..20
  manManagement: number; // 1..20
  physio: number; // 1..20
}

export type PhilosophyCategory = 'Possession' | 'Pressing' | 'Transition' | 'Modern';

export type CoachPortraitId = 'tactician' | 'legend' | 'youth' | 'veteran';

export type ManagerBackgroundId =
  | 'NationalLegend'
  | 'TacticalAnalyst'
  | 'YouthDeveloper'
  | 'FitnessDisciplinarian';

export type ManagerLeadershipStyle = 'Motivator' | 'Tactician' | 'Developer' | 'Pragmatist';

export interface ManagerProfile {
  name: string;
  nationality: string;
  portraitId: CoachPortraitId;
  background: ManagerBackgroundId;
  startingPhilosophyId: string;
  leadershipStyle: ManagerLeadershipStyle;
}

export type WorldManagerTacticalStyle =
  | 'Gegenpress'
  | 'Tiki-Taka'
  | 'Vertical Possession'
  | 'Wing Play'
  | 'Low-Block Counter'
  | 'Catenaccio'
  | 'Direct Counter'
  | 'Balanced';

export interface WorldManagerProfile {
  id: string;
  name: string;
  nationality: string;
  age: number; // 35..72
  preferredFormation: FormationId;
  tacticalStyle: WorldManagerTacticalStyle;
  attackingTendency: number; // 1..100
  pressingIntensity: number; // 1..100
  reputation: number; // 1..100
  trophies: number;
  hallOfFamePoints: number;
  clubId: string | null; // null = Free Agent or Retired
  clubName?: string;
  lastClubName?: string;
  careerWins?: number;
  careerMatches?: number;
  isRetired?: boolean;
  retiredSeason?: number;
  isRegenFromPlayer?: boolean;
  formerPlayerId?: string;
  formerPlayerPosition?: Position;
}

export interface StaffMember {
  id: string;
  clubId: string | null; // null = Free agent in Staff Hiring Market
  role: StaffRole;
  name: string;
  nationality: string;
  age: number;
  license: 'AFC Pro' | 'AFC A' | 'UEFA Pro' | 'UEFA A' | 'Sports Science' | 'FIFA Medical';
  preferredStyle: string;
  preferredPhilosophyId?: string;
  portraitId?: CoachPortraitId;
  specialFocus?: string;
  attributes: StaffAttributes;
  wageWeekly: number; // IDR
  reputation: number; // 1..100
  contractYears: number;
}

export interface ClubStaffBonuses {
  trainingGrowthMult: number; // e.g. 0.85..1.45
  fitnessRecoveryBonus: number; // +0..+12 weekly fitness
  matchStaminaDrainMult: number; // 0.72..1.05 in-match drain multiplier
  injuryHealExtraDays: number; // +0..+5 extra recovery days/week
  youthPaBonus: number; // +0..+9 PA bonus on new U-19 intake
  scoutingAccuracy: number; // 65..98 %
  assistantTacticalRating: number; // 50..99
  weeklyStaffWages: number; // IDR
  alignmentCount: number; // 0..9 staff aligned with manager philosophy
  alignmentBonusPct: number; // +0..+16% cohesion & training boost
  setPieceAttackBonus?: number; // +0..+16% set-piece conversion
  setPieceDefenseBonus?: number; // +0..+14% set-piece defensive solidity
  oppositionAnalysisQuality?: number; // 55..98% analyst briefing accuracy
}

export type FormationId =
  | '4-3-3'
  | '4-2-3-1'
  | '4-4-2'
  | '3-5-2'
  | '3-4-2-1'
  | '4-1-4-1'
  | '5-3-2'
  | '3-2-4-1'
  | '4-2-2-2'
  | '4-3-2-1'
  | '4-4-2 Diamond'
  | '4-2-4'
  | '3-4-3'
  | '3-1-4-2'
  | '5-2-3'
  | '5-4-1'
  | '4-1-2-1-2 Narrow'
  | '4-3-1-2'
  | '4-5-1'
  | '3-4-1-2'
  | '4-1-3-2'
  | '3-3-3-1'
  | '4-4-1-1';

export interface TacticsConfig {
  formation: FormationId;
  slots: PlayerTacticalSlot[];
  benchIds: string[];
  teamInstructions: TeamInstructions;
  familiarity: number; // 0..100
  activePhilosophyId?: string;
}

export interface TacticSlotConfig {
  slotId: 0 | 1 | 2;
  labelId: string;
  labelEn: string;
  formation: FormationId;
  teamInstructions: TeamInstructions;
  roleBlueprint: Array<{
    position: Position;
    role: PlayerRole;
    duty: PlayerDuty;
    instructions: PlayerInstructions;
  }>;
  familiarity: number; // 0..100
  activePhilosophyId?: string;
}

export type OppositionTackleLevel = 'Normal' | 'Hard' | 'EaseOff';
export type OppositionFootForce = 'None' | 'WeakerFoot' | 'Left' | 'Right';

export interface OppositionInstructionRule {
  tightMarking: boolean;
  triggerPress: boolean;
  tackling: OppositionTackleLevel;
  showOntoFoot: OppositionFootForce;
}

export type OppositionInstructionsMap = Record<string, OppositionInstructionRule>;

export type CornerRoutine = 'NEAR_POST' | 'FAR_POST' | 'CENTRAL_MIX' | 'SHORT_CORNER';
export type CornerDefenseRoutine = 'ZONAL_SIX_YARD' | 'MAN_MARK_HYBRID' | 'COUNTER_READY_2_UP';
export type FreeKickRoutine = 'DIRECT_POWER' | 'CURLED_WALL' | 'BACK_POST_CHIP' | 'LAYOFF_BLAST';
export type ThrowInRoutine = 'SHORT_RECYCLE' | 'LONG_BOX_BOMB';
export type KickoffRoutine = 'SHORT_BUILDUP' | 'DIRECT_LONG' | 'WING_OVERLOAD';
export type CornerSwingPreference = 'INSWINGER' | 'OUTSWINGER' | 'MIXED';

export interface ClubSetPieceStats {
  cornersTaken: number;
  cornerGoals: number;
  freeKicksTaken: number;
  freeKickGoals: number;
  penaltiesTaken: number;
  penaltyGoals: number;
  setPieceGoalsConceded: number;
  setPieceXgFor: number;
}

export interface ClubSetPieceTakers {
  captainId: string | null;
  viceCaptainId: string | null;
  penaltyTakerId: string | null;
  freeKickTakerId: string | null;
  cornerLeftId: string | null;
  cornerRightId: string | null;
  // 1st-2nd-3rd Priority Queues (auto-fallback if #1 is subbed off or injured)
  penaltyPriority?: string[];
  freeKickPriority?: string[];
  cornerLeftPriority?: string[];
  cornerRightPriority?: string[];
  cornerLeftSwing?: CornerSwingPreference;
  cornerRightSwing?: CornerSwingPreference;
  cornerRoutine?: CornerRoutine;
  cornerDefense?: CornerDefenseRoutine;
  freeKickRoutine?: FreeKickRoutine;
  throwInRoutine?: ThrowInRoutine;
  cornerTargetId?: string | null;
  nearPostPlayerId?: string | null;
  farPostPlayerId?: string | null;
  edgeBoxPlayerId?: string | null;
  shortOptionPlayerId?: string | null;
  stayBackPlayerId?: string | null;
  counterOutletPlayerId?: string | null;
  zonalSixYardPlayerIds?: string[];
  longThrowTakerId?: string | null;
  kickoffRoutine?: KickoffRoutine;
  seasonStats?: ClubSetPieceStats;
}

export interface PlayerAttributes {
  // Technical (1-20)
  finishing: number;
  passing: number;
  dribbling: number;
  tackling: number;
  crossing: number;
  firstTouch: number;
  longShots: number;
  // Mental (1-20)
  vision: number;
  decisions: number;
  positioning: number;
  offTheBall: number;
  workRate: number;
  determination: number;
  composure: number;
  // Physical (1-20)
  pace: number;
  acceleration: number;
  stamina: number;
  strength: number;
  agility: number;
  // Goalkeeping (1-20)
  reflexes: number;
  handling: number;
  aerial: number;
  distribution: number;
}

export type TrainingFocus =
  | 'Balanced'
  | 'Finishing & Composure'
  | 'Playmaking & Vision'
  | 'Defensive Positioning'
  | 'Pace & Stamina'
  | 'Ball Control & Dribbling'
  | 'Goalkeeping Reflexes';

export type PrimaryTrainingFocus = 'Teknik' | 'Fisik' | 'Taktik/Mental';

export type TeamTrainingSchedule =
  | 'Balanced'
  | 'Tactical Cohesion'
  | 'Attacking Movement'
  | 'Defensive Shape'
  | 'Physical Conditioning'
  | 'Recovery & Rest';

export interface PlayerSeasonStats {
  apps: number;
  goals: number;
  assists: number;
  xG: number;
  xA: number;
  passesCompleted: number;
  passesAttempted: number;
  tacklesWon: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  ratingSum: number;
  ratingCount: number;
  motmCount?: number;
  potwCount?: number;
}

export interface PlayerGrowthPoint {
  week: number;
  ca: number;
  dynamicPa: number;
  marketValue: number;
}

export interface PlayerCareerHistoryEntry {
  season: number;
  seasonLabel: string;
  clubName: string;
  leagueLabel: string;
  apps: number;
  goals: number;
  assists: number;
  avgRating: number;
  motmCount?: number;
}

export interface PlayerInjuryRecord {
  date: string;
  season: number;
  nameId: string;
  nameEn: string;
  daysOut: number;
  severity: PlayerInjurySeverity;
}


export interface Player {
  id: string;
  clubId: string | null; // null = Free Agent
  name: string;
  nationality: string;
  isForeign: boolean;
  age: number;
  shirtNumber: number;
  preferredFoot: 'Right' | 'Left' | 'Either';
  position: Position;
  secondaryPositions: Position[];
  attributes: PlayerAttributes;
  ca: number; // Current Ability 1..100
  dynamicPa: number; // Dynamic Potential Ceiling 1..100
  potentialTrend: 'Rising' | 'Stable' | 'Peaking' | 'Declining';
  morale: number; // 0..100
  fitness: number; // 0..100
  sharpness: number; // 0..100
  injuryDays: number;
  injured?: boolean; // Live synced alias (injuryDays > 0), optional for IndexedDB backward compatibility
  wageWeekly: number; // IDR
  contractYears: number;
  releaseClause: number; // IDR
  marketValue: number; // IDR
  lastWeekValue: number; // IDR
  transferListed: boolean;
  loanListed: boolean;
  isAcademy: boolean;
  trainingFocus: TrainingFocus;
  seasonStats: PlayerSeasonStats;
  growthHistory: PlayerGrowthPoint[];
  // FM PC & FIFA Extensions (Optional for seamless legacy save compatibility)
  traits?: PlayerTrait[];
  squadRole?: SquadRole;
  managerTrust?: number; // 0..100
  lastTalkDate?: string; // YYYY-MM-DD cooldown
  careerMotmCount?: number;
  careerPotwCount?: number;
  careerHonors?: PlayerAwardRecord[];
  yellowCardsLeague?: number; // cumulative towards 4-card ban
  suspendedMatches?: number; // FIFA suspension count
  onInternationalDuty?: boolean; // FIFA Matchday call-up
  internationalCaps?: number;
  chemistryMatches?: number; // matches played in club tactics for Tactical Links
  interestedClubIds?: string[]; // Clubs scouting/interested (Wnt indicator)
  // FM27 In-Game Editor & New Status Flags
  freezeAttributes?: boolean;
  languageCourse?: boolean;
  coachingBadge?: boolean;
  leadershipTraining?: boolean;
  availableForReserves?: boolean;
  recentInjuryNameId?: string;
  recentInjuryNameEn?: string;
  concussionProtocolDays?: number;
  // Medical Center Workload & Rehab Extensions
  individualIntensity?: 'Rest' | 'Half' | 'Normal' | 'Double';
  // Unified Wonderkid Progression, Attribute Sync & Rehab Extensions (optional for save compatibility)
  primaryTrainingFocus?: PrimaryTrainingFocus;
  breakthroughSurgeSeason?: number;
  severeRehabRemainingDays?: number;
  loanStallAlertMonth?: string;
  loanStartedWeek?: number;
  restDaysRemaining?: number;
  treatmentMode?: 'Standard' | 'Specialist' | 'Injection';
  injectionRiskMatches?: number;
  injuryProneness?: number; // 1..20 deterministic fallback if absent
  injuryTier?: 'MINOR_KNOCK' | 'MUSCLE_STRAIN' | 'SPRAIN' | 'SEVERE_LIGAMENT';
  injuryInitialDays?: number;
  recentAppearanceWindow?: number[]; // Rolling last-5 fit-available matches (1 = played, 0 = unused)
  consecutiveStarts?: number; // Save-safe consecutive starter appearances (subs/unused reset to 0)
  lastPraiseDate?: string; // YYYY-MM-DD 14-day cooldown for quick praise/encourage
  // Garuda Touchline 3.0 Youth Leagues & Loan Metadata
  youthSeasonStats?: PlayerYouthSeasonStats;
  loanedFromClubId?: string | null;
  activeLoanId?: string | null;
  isLoanedOut?: boolean;
  transferLockedUntilWindowEnd?: boolean;
  loanDecisionStatus?: 'NONE' | 'AWAITING_PLAYER_CHOICE';
  // Global Living Academy Extensions
  mentorId?: string | null;
  roleTrainingTarget?: PlayerRole | null;
  fastTrackSenior?: boolean;
  academyReadiness?: 'READY_PROMOTE' | 'LOAN_DIV2' | 'RAPID_GROWTH' | 'DEVELOPING';
  monthlyProgressLog?: AcademyProgressEntry[];
  loanSeasonStats?: {
    clubName: string;
    leagueLabel: string;
    apps: number;
    goals: number;
    assists: number;
    avgRating: number;
    caGain: number;
  };
  // Full Player Profile Extensions (Bio, History, Medical Log, Contract)
  heightCm?: number;
  weightKg?: number;
  careerHistory?: PlayerCareerHistoryEntry[];
  profileVerified?: 'full' | 'bio_only' | 'estimated';
  isRealDatabasePlayer?: boolean;
  injuryHistory?: PlayerInjuryRecord[];
  lastContractRenewalSeason?: number;
  lastAgentDemandDate?: string;
  // Pre-Season Free Agent Trialist & Emergency Academy Call-Up Extensions
  isTrialist?: boolean;
  trialExpiresDate?: string;
  isEmergencyCallUp?: boolean;
  isGreyTrialist?: boolean;
  // Tactical Intelligence & Player Role Familiarity Extensions
  roleFamiliarity?: Partial<Record<PlayerRole, number>>; // 0..100 familiarity per role
  tacticalAdaptability?: number; // 1..20 adaptability to tactical changes
  roleTransitionTarget?: {
    targetRole: PlayerRole;
    progress: number; // 0..100
    startedWeek: number;
  } | null;
  // FM PC Contract Clauses (Optional for full backward compatibility)
  goalBonus?: number; // IDR per goal
  cleanSheetBonus?: number; // IDR per clean sheet
  appearanceFee?: number; // IDR per appearance
  sellOnPct?: number; // 0..40 % of next sale retained by selling club
  // Phase 1 Safe Engine Extensions (optional for 100% IndexedDB backward compatibility)
  personality?: PlayerPersonality;
  naturalFitness?: number; // 1..20 stamina/injury resilience
}

export type PlayerPersonality =
  | 'Model Professional'
  | 'Driven'
  | 'Balanced'
  | 'Temperamental'
  | 'Diva';

export interface FinanceLedgerEntry {
  id: string;
  date: string;
  category:
    | 'Ticket'
    | 'Broadcast'
    | 'Sponsor'
    | 'TransferIn'
    | 'TransferOut'
    | 'Wages'
    | 'Staff'
    | 'Facility'
    | 'Prize'
    | 'Scouting'
    | 'MatchdayOps'
    | 'Travel'
    | 'Bonus'
    | 'Merchandise'
    | 'Tax'
    | 'Penalty';
  descriptionId: string;
  descriptionEn: string;
  amount: number; // positive = income, negative = expense
}

export type SponsorSlotType =
  | 'FRONT_OF_SHIRT'
  | 'KIT_APPAREL'
  | 'SLEEVE'
  | 'TRAINING_BACK'
  | 'STADIUM_PARTNER';

export type SponsorPrestigeTier = 'Local' | 'National' | 'Regional' | 'Global';

export type SponsorTargetKey =
  | 'TITLE_CHALLENGE'
  | 'TOP_FIVE'
  | 'AVOID_RELEGATION'
  | 'CUP_RUN'
  | 'ATTENDANCE_65'
  | 'PROMOTION';

export interface SponsorDeal {
  id: string;
  brandName: string;
  type: 'Main Kit' | 'Stadium' | 'Broadcast Bonus' | 'Apparel' | 'Sleeve' | 'Training Kit';
  slot?: SponsorSlotType;
  sectorId?: string;
  sectorEn?: string;
  brandColor?: string;
  accentColor?: string;
  prestige?: SponsorPrestigeTier;
  annualValue: number; // IDR
  signingBonus?: number; // IDR upfront upon signing
  targetBonus?: number; // IDR end-of-season performance bonus
  targetKey?: SponsorTargetKey;
  yearsRemaining: number;
  totalYears?: number;
  signedSeason?: number;
  objectiveTextId: string;
  objectiveTextEn: string;
  selectionReasonsId?: string[];
  selectionReasonsEn?: string[];
  matchScore?: number; // 0..100 fit score
  regionalAffinity?: boolean;
}

export interface SponsorOffer {
  id: string;
  slot: SponsorSlotType;
  brandName: string;
  sectorId: string;
  sectorEn: string;
  brandColor: string;
  accentColor: string;
  prestige: SponsorPrestigeTier;
  annualValue: number;
  signingBonus: number;
  targetBonus: number;
  targetKey: SponsorTargetKey;
  durationYears: number;
  objectiveTextId: string;
  objectiveTextEn: string;
  expiresDate: string;
  selectionReasonsId?: string[];
  selectionReasonsEn?: string[];
  matchScore?: number; // 0..100 fit score
  regionalAffinity?: boolean;
  isLoyaltyRenewal?: boolean;
}

export interface SeasonBroadcastStats {
  season: number;
  equalShareReceived: number;
  liveTvMatches: number;
  liveTvRevenue: number;
  meritTvProjected: number;
  meritTvReceived: number;
  continentalTvRevenue: number;
}

export interface ClubFinances {
  balance: number; // IDR
  transferBudget: number; // IDR
  wageBudgetWeekly: number; // IDR
  ticketPrice: number; // IDR
  trainingFacilityLevel: number; // 1..20
  academyLevel: number; // 1..20
  academyFacilities?: {
    pitch: number; // 1..10
    residence: number; // 1..10
    gym: number; // 1..10
    recruitment: number; // 1..10
  };
  medicalFacilityLevel?: number; // 1..20
  transferRevenuePct?: number; // 50..100
  stadiumCapacity: number;
  sponsors: SponsorDeal[];
  ledger: FinanceLedgerEntry[];
  commercialTrust?: number; // 0..100, sponsor reputation & contract reliability
  terminatedSponsorCooldowns?: Record<string, number>; // brandName.toLowerCase() -> earliest season eligible again
  seasonBroadcastStats?: SeasonBroadcastStats;
}

export interface StandingEntry {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  form: Array<'W' | 'D' | 'L'>;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  tier: LeagueTier;
  group: LeagueGroup;
  primaryColor: string;
  secondaryColor: string;
  reputation: number; // 1..100
  boardExpectationId: string;
  boardExpectationEn: string;
  targetPosition: number;
  boardConfidence: number; // 0..100
  finances: ClubFinances;
  tactics: TacticsConfig;
  teamTraining: TeamTrainingSchedule;
  autoSub: AutoSubConfig;
  // Global 2-Tier World Extensions
  region?: ClubRegion;
  confederation?: Confederation;
  nationId?: NationId;
  worldLeagueId?: WorldLeagueId;
  division?: 1 | 2;
  clubDna?: ClubDnaId;
  asianLeagueId?: AsianLeagueId;
  country?: string;
  setPieceTakers?: ClubSetPieceTakers;
  // FM27 Weekly S1-S3 Schedule & Drag-and-Drop Captain Order
  captainOrder?: string[];
  weeklyTrainingSlots?: WeeklyTrainingDayPlan[];
  trainingTemplateId?: TrainingPeriodizationTemplateId;
  unitTrainingPlan?: ClubUnitTrainingPlan;
  managerContractYears?: number;
  // Modern Tactics Overhaul: 3 Tactical Slots & Opposition Instructions
  tacticSlots?: TacticSlotConfig[];
  activeTacticSlot?: 0 | 1 | 2;
  oppositionInstructions?: OppositionInstructionsMap;
  // Tactical Intelligence System Extensions
  customTacticalProfiles?: CustomTacticalProfile[];
  tacticalFamiliarityBreakdown?: TacticalFamiliarityBreakdown;
  tacticalTrainingPlan?: TacticalTrainingPlan;
  // FIFA / League 25-Player Squad Registration (optional for save backward compatibility)
  registeredPlayerIds?: string[];
  // World Manager Generator (optional for save backward compatibility)
  headCoachId?: string;
  headCoach?: WorldManagerProfile;
}

export type TrainingSessionKind =
  | 'Recovery'
  | 'Rest'
  | 'IndividualDev'
  | 'InPossession'
  | 'OutOfPossession'
  | 'ChanceCreation'
  | 'SetPieces'
  | 'MatchPrep';

export interface WeeklyTrainingDayPlan {
  dayLabelId: string;
  dayLabelEn: string;
  dayNum: number;
  s1: TrainingSessionKind;
  s2: TrainingSessionKind;
  s3: TrainingSessionKind;
}

export interface Fixture {
  id: string;
  season: number;
  week: number;
  date: string;
  tier: LeagueTier;
  group: LeagueGroup;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  physicalEffectsApplied?: boolean;
  injuryEffectsApplied?: boolean;
  matchRecordId?: string;
  cupId?: CupCompetitionId;
  cupRound?: CupRoundName;
  cupMatchId?: string;
  penHome?: number;
  penAway?: number;
  isPreSeason?: boolean;
  preSeasonKind?: 'PIALA_PRESIDEN' | 'FRIENDLY';
  preSeasonStage?: 'GROUP_A' | 'GROUP_B' | 'SF' | 'THIRD_PLACE' | 'FINAL';
  preSeasonMatchId?: string;
  worldLeagueId?: WorldLeagueId;
  nationId?: NationId;
}

export interface MatchShot {
  id: string;
  minute: number;
  clubId: string;
  playerId: string;
  playerName: string;
  x: number; // 0..100 pitch length (attacking right = 100)
  y: number; // 0..100 pitch width
  xG: number;
  outcome: 'Goal' | 'Saved' | 'Blocked' | 'OffTarget';
}

export type MatchWeather30 =
  | 'CLEAR_DAY'
  | 'NIGHT_FLOODLIGHTS'
  | 'TROPICAL_RAIN'
  | 'HUMID_DUSK'
  | 'HEAVY_WIND';

export interface MatchWeatherTelemetry {
  weather: MatchWeather30;
  tempC: number;
  humidityPct: number;
  windKmh: number;
  windDirLabel: string;
  pitchConditionId: string;
  pitchConditionEn: string;
  labelId: string;
  labelEn: string;
  tacticalTipId: string;
  tacticalTipEn: string;
  staminaDrainMult: number;
  aerialDriftFactor: number;
  groundSkidBoost: number;
}

export type VARManagerReaction = 'PROTEST_REF' | 'KEEP_CALM';

export type VARIncidentType = 'GOAL_OFFSIDE' | 'PENALTY' | 'RED_CARD' | 'GOAL_LINE_TECH';

export interface VARReviewState {
  id: string;
  incidentType: VARIncidentType;
  stage: 'CHECKING' | 'DECISION';
  timer: number;
  minute: number;
  clubId: string;
  clubName: string;
  playerId: string;
  playerName: string;
  decisionOverturned: boolean; // true = Goal Disallowed / Penalty Awarded / Red Card Given / GLT Goal Confirmed
  headlineId: string;
  headlineEn: string;
  detailId: string;
  detailEn: string;
  managerReaction?: VARManagerReaction;
  reactionOutcomeId?: string;
  reactionOutcomeEn?: string;
  offsideData?: {
    attackerX: number;
    attackerY: number;
    defenderX: number;
    defenderY: number;
    marginCm: number; // positive = offside, negative = onside
    isOffside: boolean;
    attackingRight: boolean;
  };
  goalLineData?: {
    crossingMm: number; // positive = crossed fully (GOAL), negative = short of line (NO GOAL)
    isGoal: boolean;
    attackingRight: boolean;
    ballY: number;
  };
  spotX?: number;
  spotY?: number;
}

export interface MatchTacticalShiftMeta {
  source: 'AI_MANAGER' | 'USER_TACTICS' | 'SHOUT' | 'TEAM_TALK' | 'SYNTHESIZED';
  clubId: string;
  side: 'home' | 'away';
  mode?: 'CHASE' | 'PROTECT' | 'BASE' | 'CUSTOM';
  fromFormation?: FormationId;
  toFormation?: FormationId;
  fromMentality?: Mentality;
  toMentality?: Mentality;
  triggerId: string;
  triggerEn: string;
  rationaleId: string;
  rationaleEn: string;
}

export interface MatchAiTimelineNote {
  minute: number;
  side: 'home' | 'away' | 'both';
  title: string;
  tacticalEffect: string;
  counterIdea: string;
}

export interface MatchEvent {
  id: string;
  minute: number;
  type:
    | 'KickOff'
    | 'Goal'
    | 'Save'
    | 'Chance'
    | 'YellowCard'
    | 'RedCard'
    | 'Sub'
    | 'HalfTime'
    | 'FullTime'
    | 'Tactic'
    | 'VAR'
    | 'Penalty'
    | 'Offside'
    | 'Injury';
  clubId?: string;
  playerId?: string;
  assistPlayerId?: string;
  textId: string;
  textEn: string;
  tacticalShift?: MatchTacticalShiftMeta;
}

export type HighlightMode = 'KEY' | 'EXTENDED' | 'FULL' | 'COMMENTARY';

export interface PassDistanceBreakdown {
  shortAttempted: number;
  shortCompleted: number;
  mediumAttempted: number;
  mediumCompleted: number;
  longAttempted: number;
  longCompleted: number;
}

export interface MatchMomentumBin {
  minute: number; // 5, 10, ..., 90
  homePressure: number; // 0..100
  awayPressure: number; // 0..100
}

export type MatchKeyFindingKind =
  | 'MATCH_MOMENTUM'
  | 'PASS_MAP_COMPARISON'
  | 'XG_MATCH_STORY'
  | 'PASS_MAP'
  | 'PLAYER_HEATMAP';

export interface MatchKeyFinding {
  id: string;
  kind: MatchKeyFindingKind;
  titleId: string;
  titleEn: string;
  summaryId: string;
  summaryEn: string;
  highlightPlayerId?: string;
}

export interface MatchTeamStats {
  possession: number;
  xG: number;
  shots: number;
  shotsOnTarget: number;
  bigChances: number;
  passesAttempted: number;
  passesCompleted: number;
  tacklesWon: number;
  interceptions: number;
  progressivePasses: number;
  finalThirdEntries: number;
  corners: number;
  fouls: number;
  offsides?: number;
  ppda: number;
  // FM27 Data Hub Pro Extensions
  clearances?: number;
  outOfPossessionDefActions?: number; // tackles + interceptions + clearances + fouls
  passDistance?: PassDistanceBreakdown;
  // Tactical Intelligence Event-Tracked Telemetry (v2 — never fabricated for legacy matches)
  eventTelemetryVersion?: number;
  progressiveCarries?: number;
  turnoversHigh?: number;
  turnoversMid?: number;
  turnoversLow?: number;
  fieldTilt?: number; // 0..100 final-third share of passes
  avgDefensiveLineY?: number; // 0..100 own-goal-to-opp-goal scale
  pressAttempts?: number;
  pressRegains?: number;
  transitionShots?: number;
  transitionXG?: number;
  setPieceShots?: number;
  setPieceXG?: number;
  possessionZones?: { def: number; mid: number; att: number };
}

export type PlayerHeatmapPhase = 'ALL' | 'FIRST_HALF' | 'SECOND_HALF' | 'ATTACKING' | 'DEFENDING';

export interface PlayerHeatmapBucket {
  /** Flat row-major grid of length rows * cols recording actual match coordinate intensity */
  grid: number[];
  samples: number;
  /** Normalized 0..100 actual average X coordinate (0 = home goal, 100 = away goal) */
  avgX: number;
  /** Normalized 0..100 actual average Y coordinate (0 = top touchline, 100 = bottom touchline) */
  avgY: number;
}

export interface PlayerActivityTelemetry {
  cols: number;
  rows: number;
  version: number;
  all: PlayerHeatmapBucket;
  firstHalf?: PlayerHeatmapBucket;
  secondHalf?: PlayerHeatmapBucket;
  attacking?: PlayerHeatmapBucket;
  defending?: PlayerHeatmapBucket;
}

export interface MatchPlayerRating {
  playerId: string;
  clubId: string;
  name: string;
  position: Position;
  shirtNumber?: number;
  rating: number;
  goals: number;
  assists: number;
  shots: number;
  passesCompleted: number;
  passesAttempted: number;
  tacklesWon: number;
  xG: number;
  minutesPlayed: number;
  yellowCards?: number;
  redCards?: number;
  // FM27 Per-90 Granular Telemetry & Individual Heatmap
  xA?: number;
  npxG?: number;
  shotsOnTarget?: number;
  dribblesCompleted?: number;
  dribblesAttempted?: number;
  chancesCreated?: number;
  openPlayKeyPasses?: number;
  keyTackles?: number;
  interceptions?: number;
  foulsCommitted?: number;
  heatGrid?: number[][]; // 6 rows x 8 cols player touch density (legacy fallback)
  /** Actual normalized 0..100 average pitch position from LiveMatchEngine */
  avgPosX?: number;
  avgPosY?: number;
  posSamples?: number;
  /** High-resolution phase-segmented heatmap & average position telemetry */
  activityTelemetry?: PlayerActivityTelemetry;
  // Tactical Intelligence Role Performance Telemetry
  roleUsed?: PlayerRole;
  dutyUsed?: PlayerDuty;
  roleFitAtKickoff?: number; // 0..100
  rolePerformanceScore?: number; // 0..100
  progressiveCarries?: number;
  progressivePasses?: number;
  pressRegains?: number;
  turnoversLost?: number;
  endingStamina?: number; // 0..100 actual full-time condition from 2D engine
}

export interface MatchRecord {
  id: string;
  fixtureId: string;
  date: string;
  week: number;
  tier: LeagueTier;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  homeFormation: FormationId;
  awayFormation: FormationId;
  homeStats: MatchTeamStats;
  awayStats: MatchTeamStats;
  shots: MatchShot[];
  events: MatchEvent[];
  playerRatings: MatchPlayerRating[];
  zoneGrid: number[][]; // 8 rows x 12 cols ball presence
  homePassLinks: Array<{ from: string; to: string; count: number; fromX: number; fromY: number; toX: number; toY: number }>;
  awayPassLinks: Array<{ from: string; to: string; count: number; fromX: number; fromY: number; toX: number; toY: number }>;
  attendance: number;
  // FM27 Data Hub Pro Extensions
  momentumBins?: MatchMomentumBin[];
  keyFindings?: MatchKeyFinding[];
  matchInjuries?: Array<{
    playerId: string;
    playerName: string;
    clubId: string;
    severity: 'KNOCK' | 'SEVERE';
    tier?: 'MINOR_KNOCK' | 'MUSCLE_STRAIN' | 'SPRAIN' | 'SEVERE_LIGAMENT';
    recoveryDays: number;
    labelId: string;
    labelEn: string;
  }>;
  aiReview?: {
    headline: string;
    tacticalSummary: string;
    whatWorked: string[];
    areasToFix: string[];
    manOfTheMatchNote: string;
    nextMatchAdvice: string;
  };
  aiTimelineNotes?: MatchAiTimelineNote[];
  // All-Competitions MOTM & Competition Attribution
  competitionId?: AwardCompetitionId;
  motmPlayerId?: string;
  motmPlayerName?: string;
  motmClubId?: string;
  motmRating?: number;
  // Garuda Touchline 3.0 Weather & VAR Log
  weather?: MatchWeather30;
  varLog?: Array<{
    minute: number;
    incidentType: VARIncidentType;
    clubId: string;
    playerName: string;
    decisionOverturned: boolean;
    headlineId: string;
    headlineEn: string;
    managerReaction?: VARManagerReaction;
  }>;
  // Tactical Intelligence Snapshot for Post-Match & History Analysis
  homeTacticsSnapshot?: {
    formation: FormationId;
    mentality: Mentality;
    pressing: PressingIntensity;
    defensiveLine: LineHeight;
    tempo: TempoLevel;
    buildUpStructure?: BuildUpStructure;
    transitionBehavior?: TransitionBehavior;
    familiarity: number;
    activePhilosophyId?: string;
  };
  awayTacticsSnapshot?: {
    formation: FormationId;
    mentality: Mentality;
    pressing: PressingIntensity;
    defensiveLine: LineHeight;
    tempo: TempoLevel;
    buildUpStructure?: BuildUpStructure;
    transitionBehavior?: TransitionBehavior;
    familiarity: number;
    activePhilosophyId?: string;
  };
  /** True when detailed match logs were compacted into a lightweight summary on season rollover */
  archivedSummary?: boolean;
  summaryScorers?: Array<{ minute: number; clubId: string; playerName: string }>;
  summaryCards?: Array<{ minute: number; clubId: string; playerName: string; type: 'YellowCard' | 'RedCard' }>;
}

export interface TransferActivity {
  id: string;
  date: string;
  type: 'Completed' | 'Bid' | 'Rumor' | 'Loan' | 'FreeTransfer';
  playerId: string;
  playerName: string;
  playerPosition: Position;
  fromClubName: string;
  toClubName: string;
  fee: number; // IDR
  noteId: string;
  noteEn: string;
}

export type NewsCategory =
  | 'MATCH_TACTICS'
  | 'GARUDA_2026'
  | 'TRANSFER_RUMOR'
  | 'BIG_MATCH'
  | 'LEAGUE_HEADLINE'
  | 'PRESS_QUOTE'
  | 'ASIAN_MARKET'
  | 'FIFA_BREAK'
  | 'DISCIPLINE';

export interface NewsArticle {
  id: string;
  date: string;
  category: NewsCategory;
  importance: 'major' | 'standard';
  titleId: string;
  titleEn: string;
  summaryId: string;
  summaryEn: string;
  relatedClubIds: string[];
  relatedPlayerIds: string[];
  // Editorial Newsroom 2026 Extensions
  source?: string;
  readMinutes?: number;
  bodyId?: string;
  bodyEn?: string;
  punditQuoteId?: string;
  punditQuoteEn?: string;
  punditName?: string;
  tagLabelId?: string;
  tagLabelEn?: string;
}

export interface ScoutAssignment {
  playerId: string;
  startedDate: string;
  daysRemaining: number;
  targetKnowledge: number;
  focusType?: 'GENERAL' | 'POTENTIAL';
}

export interface IncomingTransferOffer {
  id: string;
  date: string;
  expiresDate: string;
  playerId: string;
  buyingClubId: string;
  dealType: 'PERMANENT' | 'LOAN';
  feeUpfront: number;
  installments: number;
  sellOnPct: number;
  status: 'PENDING' | 'COUNTERED' | 'ACCEPTED' | 'REJECTED';
  noteId: string;
  noteEn: string;
  dofValuationVerdict?: 'BELOW_VALUE' | 'FAIR_VALUE' | 'ABOVE_VALUE';
  dofValuationNoteId?: string;
  dofValuationNoteEn?: string;
  buyerReasonId?: string;
  buyerReasonEn?: string;
}

export interface TransferInstallment {
  id: string;
  playerName: string;
  counterpartyClubName: string;
  direction: 'INCOMING' | 'OUTGOING';
  monthlyAmount: number;
  monthsRemaining: number;
  nextDueDate: string;
}

export type PressTone =
  | InteractionTone
  | 'MindGames'
  | 'PlayerSpotlight'
  | 'NoComment';

export type PressContext =
  | 'PRE_MATCH'
  | 'POST_MATCH'
  | 'DERBY'
  | 'CRISIS_OR_STREAK'
  | 'TRANSFER_SAGA';

export interface PressFollowUpQuestion {
  journalist: string;
  outlet: string;
  isTrap?: boolean;
  questionId: string;
  questionEn: string;
  options: PressAnswerOption[];
}

export interface PressAnswerOption {
  id: string;
  tone: PressTone;
  textId: string;
  textEn: string;
  moraleDelta: number;
  boardDelta: number;
  quoteId: string;
  quoteEn: string;
  // Enhanced reactive dressing room & media consequences
  playerMoraleDelta?: number;
  playerTrustDelta?: number;
  rivalPressureDelta?: number; // positive = unsettles rival, negative = fires them up
  mediaHeatDelta?: number; // -15..+25
  reactionSpeakerId?: string;
  reactionSpeakerEn?: string;
  reactionId?: string;
  reactionEn?: string;
  followUp?: PressFollowUpQuestion;
}

export interface PressQuestion {
  id: string;
  topicKey?: string;
  journalist: string;
  outlet: string;
  isTrap?: boolean;
  focusPlayerId?: string;
  questionId: string;
  questionEn: string;
  options: PressAnswerOption[];
}

export interface PressConferenceSession {
  id: string;
  date: string;
  context: PressContext;
  titleId: string;
  titleEn: string;
  subtitleId?: string;
  subtitleEn?: string;
  relatedClubId?: string;
  relatedPlayerId?: string;
  matchRecordId?: string;
  initialMediaHeat?: number; // 0..100
  questions: PressQuestion[];
  completed: boolean;
  delegatedToAssistant?: boolean;
  walkedOut?: boolean;
}

export type SquadSocialGroupId = 'CORE_DOMESTIC' | 'YOUTH_CLIQUE' | 'FOREIGN_SENIOR';

export interface SquadSocialGroup {
  id: SquadSocialGroupId;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
  harmony: number; // 0..100
  managerAlignment: number; // 0..100
  memberIds: string[];
  leaderId?: string;
}

export interface SquadHierarchyPyramid {
  teamLeaderIds: string[];
  highlyInfluentialIds: string[];
  influentialIds: string[];
  otherPlayerIds: string[];
}

export interface ClubDynamicsState {
  atmosphere: number; // 0..100
  cohesion: number; // 0..100
  managerSupport: number; // 0..100
  teamLeaderIds: string[];
  influentialIds: string[];
  lastMeetingDate?: string;
  socialGroups?: SquadSocialGroup[];
  hierarchy?: SquadHierarchyPyramid;
  cohesionPenaltyPct?: number; // temporary penalty e.g. -8 when selling/dropping a Team Leader
  cohesionPenaltyUntilDate?: string; // ISO date when temporary penalty expires
  cohesionPenaltyReasonId?: string;
  cohesionPenaltyReasonEn?: string;
}

export type ReportGrade = 'A' | 'B' | 'C' | 'D';

export interface MonthlyReviewPayload {
  overallGrade: ReportGrade;
  summaryId: string;
  summaryEn: string;
  breakdown: Array<{
    key: 'VISION' | 'MATCH' | 'RECRUITMENT' | 'TACTICS' | 'SQUAD';
    labelId: string;
    labelEn: string;
    grade: ReportGrade;
    noteId: string;
    noteEn: string;
  }>;
  boardSummaryId: string;
  boardSummaryEn: string;
  fansSummaryId: string;
  fansSummaryEn: string;
  financeSummaryId: string;
  financeSummaryEn: string;
  loanSummaryId: string;
  loanSummaryEn: string;
}

export interface FitnessTestsPayload {
  opponentName: string;
  rows: Array<{
    playerId: string;
    playerName: string;
    position: Position;
    recentInjuryId: string;
    recentInjuryEn: string;
    status: 'PASSED' | 'FAILED' | 'NOT_REQUIRED';
    isConcussion?: boolean;
  }>;
}

export interface StaffAdviceCardPayload {
  id: string;
  kind: 'STAFF_MEETING' | 'SCOUTING' | 'TRANSFER_GUIDANCE' | 'TACTICS' | 'MEDICAL' | 'YOUTH' | 'CONTRACT';
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
  ctaId: string;
  ctaEn: string;
  targetTab?: ActiveNavTab;
  targetPlayerId?: string;
  actionType:
    | 'HOLD_MEETING'
    | 'INSPECT_PLAYER'
    | 'OPEN_TAB'
    | 'APPLY_TRAINING'
    | 'APPLY_PHILOSOPHY_PLAN'
    | 'SWAP_STARTER'
    | 'PROMOTE_YOUTH'
    | 'SHORTLIST_TARGETS';
  suggestedTraining?: TeamTrainingSchedule;
  philosophyId?: string;
  suggestedFormation?: FormationId;
  swapOutPlayerId?: string;
  swapInPlayerId?: string;
  shortlistPlayerIds?: string[];
  applied?: boolean;
  dismissed?: boolean;
}

export interface InboxAwardTopEntry {
  rank: 1 | 2 | 3;
  name: string;
  clubName: string;
  playerId?: string;
  clubId?: string;
  position?: Position;
  statSummaryId: string;
  statSummaryEn: string;
  isUserClub?: boolean;
}

export interface InboxAwardCategoryBlock {
  id: string;
  titleId: string;
  titleEn: string;
  top3: InboxAwardTopEntry[];
}

export interface InboxAwardSummaryPayload {
  season: number;
  seasonLabel: string;
  canStartNextSeason?: boolean;
  categories: InboxAwardCategoryBlock[];
  teamOfTheSeason?: Array<{
    position: Position;
    playerId: string;
    name: string;
    clubName: string;
    avgRating: number;
  }>;
}

export interface InboxMediaStoryPayload {
  storyType: 'HEADLINE' | 'RUMOR' | 'FAN_REACTION';
  outlet: string;
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'CRITICAL';
  fanQuoteId?: string;
  fanQuoteEn?: string;
}

export interface InboxMessage {
  id: string;
  date: string;
  read: boolean;
  category: 'Board' | 'Transfer' | 'Match' | 'Academy' | 'Finance' | 'Scout' | 'Press' | 'FIFA' | 'Training' | 'Medical' | 'Staff';
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
  relatedClubId?: string;
  relatedPlayerId?: string;
  // FM27 Actionable Structured Inbox Extensions
  senderName?: string;
  senderRoleId?: string;
  senderRoleEn?: string;
  isTask?: boolean;
  taskDone?: boolean;
  kind?:
    | 'STANDARD'
    | 'MONTHLY_REVIEW'
    | 'FITNESS_TESTS'
    | 'TRAINING_SCHEDULE'
    | 'STAFF_ADVICE'
    | 'KEY_FINDINGS'
    | 'AWARD_SUMMARY'
    | 'MEDIA_STORY';
  monthlyReview?: MonthlyReviewPayload;
  fitnessTests?: FitnessTestsPayload;
  trainingScheduleData?: {
    focus: TeamTrainingSchedule;
    days: WeeklyTrainingDayPlan[];
  };
  staffAdviceCards?: StaffAdviceCardPayload[];
  keyFindingsData?: {
    matchId: string;
    matchLabel: string;
    competitionLabel: string;
    findings: MatchKeyFinding[];
  };
  awardSummary?: InboxAwardSummaryPayload;
  mediaStory?: InboxMediaStoryPayload;
}

export interface AIScoutRecommendation {
  playerId: string;
  tacticalFitScore: number;
  hiddenGemScore: number;
  recommendedRole: string;
  recommendedBidIdr: number;
  verdictTag: string;
  summary: string;
  strengths: string[];
  risks: string[];
}

export interface AIScoutSearchResult {
  query: string;
  scoutHeadline: string;
  marketOverview: string;
  recommendations: AIScoutRecommendation[];
}

export interface AIScoutDossier {
  playerId: string;
  verdict: string;
  tacticalFitScore: number;
  bestRole: string;
  bestDuty: string;
  projectionSummary: string;
  strengths: string[];
  weaknesses: string[];
  negotiationAdvice: string;
  estimatedFairValueIdr: number;
}

export type ActiveNavTab =
  | 'hub'
  | 'inbox'
  | 'social'
  | 'calendar'
  | 'board'
  | 'squad'
  | 'tactics'
  | 'medical'
  | 'matchday'
  | 'staff'
  | 'analytics'
  | 'scouting'
  | 'transfers'
  | 'development'
  | 'finances'
  | 'competitions';

export type SocialPostPersona = 'FAN' | 'PUNDIT' | 'INSIDER' | 'OFFICIAL';
export type SocialPostSentiment = 'POSITIVE' | 'NEUTRAL' | 'CRITICAL';

export interface SocialPost {
  id: string;
  date: string;
  timeLabel: string;
  persona: SocialPostPersona;
  authorName: string;
  handle: string;
  verified?: boolean;
  sentiment: SocialPostSentiment;
  category: 'MATCH' | 'TRANSFER' | 'PRESS' | 'TACTICS' | 'SQUAD' | 'LEAGUE';
  textId: string;
  textEn: string;
  tags: string[];
  likes: number;
  reposts: number;
  replies: number;
  liked?: boolean;
  bookmarked?: boolean;
  relatedPlayerId?: string;
  relatedClubId?: string;
}

export interface SocialMediaState {
  posts: SocialPost[];
  followers: number;
  followerDelta: number;
  sentimentScore: number; // 0..100
  unreadCount: number;
  lastGeneratedDate?: string;
}

export type ScoutingPackageTier =
  | 'DomesticBasic'
  | 'NusantaraFull'
  | 'ASEAN_EastAsia'
  | 'AllAsia';

export type ScoutRegionKey =
  | 'LIGA_1'
  | 'LIGA_2'
  | 'LIGA_NUSANTARA'
  | 'ENG_LEAGUES'
  | 'ESP_LEAGUES'
  | 'ITA_LEAGUES'
  | 'GER_LEAGUES'
  | 'FRA_LEAGUES'
  | 'NED_POR_LEAGUES'
  | 'J1_LEAGUE'
  | 'K_LEAGUE_1'
  | 'THAI_LEAGUE_1'
  | 'MALAYSIA_SUPER'
  | 'SAUDI_PRO'
  | 'A_LEAGUE'
  | 'V_LEAGUE_1'
  | 'SINGAPORE_PL'
  | 'CHINESE_SUPER'
  | 'QATAR_STARS';

export interface RecruitmentFocus {
  id: string;
  name: string;
  region: 'ALL' | 'EUROPE_ALL' | 'ID_ALL' | 'ASIA_ALL' | ScoutRegionKey;
  posCategory: 'ALL' | PositionCategory;
  minAge: number;
  maxAge: number;
  maxBudget: number;
  minPotential: number; // 55..95
  priority: 'Standard' | 'Top';
  active: boolean;
  createdDate: string;
  matchedPlayerIds: string[];
}

export interface RegionalScoutAssignment {
  id: string;
  regionKey: ScoutRegionKey;
  scoutName: string;
  daysRemaining: number;
  totalDays: number;
  knowledgeGain: number;
}

export type ShortlistPriority = 'Primary' | 'Watch' | 'Backup';

export interface ShortlistMetaEntry {
  priority: ShortlistPriority;
  addedDate: string;
  note?: string;
}

export interface BoardCulturePillar {
  id: string;
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
  metricKey: 'YOUTH_MINUTES' | 'ATTACKING_STYLE' | 'WAGE_DISCIPLINE' | 'HOME_FORTRESS' | 'SQUAD_HARMONY';
}

export interface BoardVision {
  seasonObjectiveId: string;
  seasonObjectiveEn: string;
  year2PlanId: string;
  year2PlanEn: string;
  year3PlanId: string;
  year3PlanEn: string;
  culturePillars: BoardCulturePillar[];
}

export interface BoardEvaluationRecord {
  id: string;
  date: string;
  monthLabelId: string;
  monthLabelEn: string;
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D' | 'F';
  confidence: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  leaguePosition: number;
  summaryId: string;
  summaryEn: string;
}

export type BoardRequestCategory =
  | 'TransferBudget'
  | 'WageBudget'
  | 'TrainingFacility'
  | 'AcademyFacility'
  | 'MedicalFacility'
  | 'StadiumExpansion'
  | 'ScoutingPackage'
  | 'ContractExtension';

export type BoardRequestArgument =
  | 'TitlePush'
  | 'LongTermInvestment'
  | 'RivalsPullingAhead'
  | 'SquadProtection';

export interface BoardRequestRecord {
  id: string;
  date: string;
  category: BoardRequestCategory;
  argument: BoardRequestArgument;
  status: 'Approved' | 'Rejected';
  cost: number;
  responseId: string;
  responseEn: string;
}

export type TrainingPeriodizationTemplateId =
  | 'StandardMatchweek'
  | 'CongestedTwoMatch'
  | 'TacticalBuildUp'
  | 'PhysicalBlock'
  | 'ActiveRecovery';

export type UnitTrainingDrillId =
  | 'GK_SWEEPER'
  | 'GK_SHOT_STOP'
  | 'DEF_OFFSIDE_LINE'
  | 'DEF_AERIAL_BOX'
  | 'MID_RONDO_PRESS'
  | 'MID_LINE_BREAK'
  | 'ATT_CUTBACK_FINISH'
  | 'ATT_CHANNEL_RUNS';

export interface ClubUnitTrainingPlan {
  gk: UnitTrainingDrillId;
  def: UnitTrainingDrillId;
  mid: UnitTrainingDrillId;
  att: UnitTrainingDrillId;
}

export interface StaffDelegationConfig {
  weeklyTraining: 'MANAGER' | 'STAFF';
  oppositionReport: 'MANAGER' | 'STAFF';
  matchdayAdvice: 'MANAGER' | 'STAFF';
  scoutingFocus: 'MANAGER' | 'STAFF';
  pressConference: 'MANAGER' | 'STAFF';
}

export type PlayerConcernCategory =
  | 'PLAYING_TIME'
  | 'TRAINING_LOAD'
  | 'CONTRACT'
  | 'TACTICS'
  | 'MORALE_SLUMP';

export interface PlayerConcern {
  id: string;
  playerId: string;
  category: PlayerConcernCategory;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  quoteId: string;
  quoteEn: string;
  createdDate: string;
  resolved?: boolean;
}

export type PlayerPromiseType =
  | 'START_MATCHES'
  | 'REDUCE_TRAINING'
  | 'NEW_CONTRACT'
  | 'IMPROVE_FORM'
  | 'PROMOTE_TO_FIRST_TEAM'
  | 'ALLOW_LOAN_MOVE'
  | 'TOP_FOUR_FINISH'
  | 'STRENGTHEN_SQUAD';

export interface PlayerPromise {
  id: string;
  playerId: string;
  type: PlayerPromiseType;
  targetCount: number;
  currentCount: number;
  createdDate: string;
  deadlineDate: string;
  status: 'ACTIVE' | 'KEPT' | 'BROKEN';
  labelId: string;
  labelEn: string;
  warningSent?: boolean;
}

export interface TeamMeetingRecord {
  id: string;
  date: string;
  topicId: string;
  topicLabelId: string;
  topicLabelEn: string;
  captainName: string;
  captainQuoteId: string;
  captainQuoteEn: string;
  tone: InteractionTone;
  moraleDelta: number;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
}

export interface CareerState {
  id: string;
  managerName: string;
  managerProfile?: ManagerProfile;
  userClubId: string;
  season: number;
  currentDate: string; // YYYY-MM-DD
  currentWeek: number;
  transferWindowOpen: boolean;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  staff: Record<string, StaffMember>;
  fixtures: Fixture[];
  standings: Record<string, StandingEntry>; // keyed by clubId
  matchRecords: MatchRecord[];
  transferFeed: TransferActivity[];
  shortlistIds: string[];
  inbox: InboxMessage[];
  savedAt: string;
  // FM PC, Daily Calendar, Asian Leagues & FIFA Extensions
  scoutingKnowledge?: Record<string, number>; // playerId -> 0..100
  scoutAssignments?: ScoutAssignment[];
  newsFeed?: NewsArticle[];
  socialMedia?: SocialMediaState;
  awards?: AwardsState;
  incomingOffers?: IncomingTransferOffer[];
  transferInstallments?: TransferInstallment[];
  activePressConference?: PressConferenceSession | null;
  clubDynamics?: ClubDynamicsState;
  deadlineDayActive?: boolean;
  deadlineDayHour?: number; // 10..23
  fifaBreakActive?: boolean;
  fifaBreakLabel?: string;
  asianStandings?: Record<AsianLeagueId, StandingEntry[]>;
  lastDaySummaryId?: string;
  lastDaySummaryEn?: string;
  recentPressTopicKeys?: string[];
  rivalMindGameEffect?: Record<string, number>; // clubId -> morale shift for next match
  inGameEditorEnabled?: boolean; // Optional FM27 In-Game Editor header toggle
  // Upgraded Scout Center, Medical & Board Room State
  scoutingPackage?: ScoutingPackageTier;
  regionalKnowledge?: Record<ScoutRegionKey, number>;
  regionalScoutAssignments?: RegionalScoutAssignment[];
  recruitmentFocuses?: RecruitmentFocus[];
  shortlistMeta?: Record<string, ShortlistMetaEntry>;
  boardVision?: BoardVision;
  boardEvaluationHistory?: BoardEvaluationRecord[];
  boardRequests?: BoardRequestRecord[];
  lastBoardRequestDate?: string;
  // Modern Staff, Structured Training & Dressing Room Voices State
  staffDelegation?: StaffDelegationConfig;
  playerConcerns?: PlayerConcern[];
  playerPromises?: PlayerPromise[];
  teamMeetingHistory?: TeamMeetingRecord[];
  dismissedStaffAdviceIds?: string[];
  // Garuda Touchline 2.0 / 2.1 Extensions
  schemaVersion?: number; // 2 for v2.0+ clean schema
  databaseVersion?: number; // 3 for 155-club expanded & deduplicated 2026/27 world
  lastBuiltInDbVersion?: string; // Tracks last reconciled built-in real-player pack version (e.g. '2027.01.01')
  cups?: Record<CupCompetitionId, CupTournament>;
  managerCareer?: ManagerCareerRecord;
  preContracts?: PreContractAgreement[];
  oppositionInstructions?: Record<string, OppositionInstruction>;
  preSeason?: PreSeasonState;
  sponsorOffers?: SponsorOffer[];
  // Garuda Touchline 3.0 Extensions (Loans, Clauses, Deadline Day, EPA/Soeratin, Youth Intake)
  activeLoans?: ActiveLoanAgreement[];
  activeTransferClauses?: ActiveTransferClause[];
  deadlineDayOffers?: DeadlineDayOffer[];
  youthCompetitions?: YouthCompetitionsState;
  youthIntake?: YouthIntakeClass;
  youthTacticsMode?: 'MIRROR_SENIOR' | 'ATTACKING_433' | 'BALANCED_4231';
  v3Hydrated?: boolean;
  // Global 2-Tier World & Living Academy Extensions
  isGlobalWorld?: boolean;
  activeNations?: NationId[];
  currency?: DisplayCurrency;
  userNationId?: NationId;
  userLeagueId?: WorldLeagueId;
  worldStandings?: Partial<Record<WorldLeagueId, StandingEntry[]>>;
  globalYouthLeague?: GlobalYouthLeagueState;
  academyMentoringPairs?: AcademyMentoringPair[];
  academyLoanReports?: AcademyLoanReport[];
  lastAcademyReportMonth?: string;
  economyCalibrationVersion?: number;
  // Recruitment & Transfer Hub Overhaul
  agentInquiries?: Record<string, AgentInquiryReport>;
  // Competitions Rivalry Tracker
  rivalryHistory?: Record<string, RivalryMatchLogEntry[]>;
  // Tactical Intelligence & Club Tactical History
  tacticalHistory?: TacticalHistoryState;
  // World Manager Generator & Coach Regens (optional for save backward compatibility)
  worldManagers?: Record<string, WorldManagerProfile>;
  freeAgentManagers?: WorldManagerProfile[];
  retiredManagers?: WorldManagerProfile[];
}

export type RivalryTier = 'CITY_DERBY' | 'REGIONAL_RIVAL' | 'HISTORIC_RIVAL';

export type RivalryHeatLevel = 'SIMMERING' | 'HEATED' | 'FIERCE' | 'BOILING';

export type RivalryAtmosphereLevel = 'LIVELY' | 'CHARGED' | 'ELECTRIC' | 'CAULDRON';

export interface RivalryMatchLogEntry {
  id: string;
  matchRecordId?: string;
  season: number;
  date: string;
  competitionLabelId: string;
  competitionLabelEn: string;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  heatDelta: number;
  controversialRedCard: boolean;
  redCardCount: number;
  redCardMinute?: number;
  redCardPlayerName?: string;
  redCardViaVar?: boolean;
  lateEqualizer: boolean;
  lateEqualizerMinute?: number;
  lateEqualizerClubId?: string;
  lateWinner: boolean;
  lateWinnerMinute?: number;
  varControversy: boolean;
  dramaSummaryId: string;
  dramaSummaryEn: string;
  isPreCareerArchive?: boolean;
}

export interface RivalryProfile {
  rivalClubId: string;
  derbyNameId: string;
  derbyNameEn: string;
  regionLabelId: string;
  regionLabelEn: string;
  tier: RivalryTier;
  baseHeat: number;
  heatScore: number; // 0..100
  heatLevel: RivalryHeatLevel;
  atmosphereScore: number; // 0..100 (factors Heat Score + historical rivalry count)
  atmosphereLevel: RivalryAtmosphereLevel;
  historyAtmosphereBonus: number;
  homeMoraleBonus: number; // +1..+10 home morale boost in derby matches
  isHighHeatDerby: boolean;
  lastMatchHeatDelta: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  careerMatchesCount: number;
  controversialRedCardsTotal: number;
  lateEqualizersTotal: number;
  varControversiesTotal: number;
  nextMeeting?: {
    date: string;
    isHome: boolean;
    competitionLabelId: string;
    competitionLabelEn: string;
  };
  matches: RivalryMatchLogEntry[];
}

export interface AgentInquiryReport {
  playerId: string;
  date: string;
  askingMin: number;
  askingMax: number;
  wageMin: number;
  wageMax: number;
  minSquadRole: SquadRole;
  willingnessLevel: 'EAGER' | 'INTERESTED' | 'HESITANT' | 'UNLIKELY' | 'REJECTED';
  rivalClubs: Array<{ clubId: string; clubName: string; urgency: 'HIGH' | 'MEDIUM' }>;
  agentMoodId: string;
  agentMoodEn: string;
  notesId: string[];
  notesEn: string[];
}

// ============================================================================
// GARUDA TOUCHLINE 2.0 TYPES (MATCHDAY GEN-2, CUPS, MANAGER CAREER, BOSMAN)
// ============================================================================

export type MatchCameraMode = 'DYNAMIC' | 'TACTICAL_WIDE' | 'DIRECTOR_ZOOM';

export interface OppositionInstruction {
  playerId: string;
  tightMarking: boolean;
  triggerPress: boolean;
  tackleHarder: boolean;
  tackling?: OppositionTackleLevel;
  showOntoFoot?: OppositionFootForce;
}

export type CupCompetitionId =
  | 'PIALA_INDONESIA'
  | 'ASIA_CUP'
  | 'DOMESTIC_CUP'
  | 'EURO_CHAMPIONS'
  | 'EURO_CONTINENTAL'
  | 'ACL_ELITE'
  | 'ACL_TWO'
  | 'CLUB_WORLD_CUP'
  | 'FIFA_WORLD_CUP';

export type CupRoundName =
  | 'LEAGUE_PHASE'
  | 'GROUP_STAGE'
  | 'KNOCKOUT_PLAYOFF'
  | 'R32'
  | 'R16'
  | 'QF'
  | 'SF'
  | 'FINAL';

export type CupTournamentFormat =
  | 'KNOCKOUT'
  | 'SWISS_36'
  | 'EAST_WEST_24'
  | 'CWC_32'
  | 'WORLD_CUP_48';

export interface CupTableRow {
  clubId: string;
  groupKey?: string;
  regionKey?: 'EAST' | 'WEST';
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  form?: Array<'W' | 'D' | 'L'>;
}

export interface WorldCupNationTeam {
  id: string;
  name: string;
  shortName: string;
  confederation: string;
  rating: number;
  primaryColor: string;
  secondaryColor: string;
}

export interface CupMatch {
  id: string;
  cupId: CupCompetitionId;
  season: number;
  round: CupRoundName;
  slotIndex: number; // bracket position within round
  date: string; // YYYY-MM-DD
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penHome?: number;
  penAway?: number;
  winnerClubId?: string;
  physicalEffectsApplied?: boolean;
  injuryEffectsApplied?: boolean;
  matchRecordId?: string;
  matchday?: number;
  groupKey?: string;
  regionKey?: 'EAST' | 'WEST';
  leg?: 1 | 2;
  tieId?: string;
  stageLabel?: string;
}

export interface CupTournament {
  id: CupCompetitionId;
  nameId: string;
  nameEn: string;
  season: number;
  format?: CupTournamentFormat;
  currentRound: CupRoundName;
  championClubId?: string;
  runnerUpClubId?: string;
  matches: CupMatch[];
  prizeMoneyByRound: Partial<Record<CupRoundName, number>>;
  leaguePhaseStandings?: CupTableRow[];
  groupStandings?: Record<string, CupTableRow[]>;
  isNationalTeams?: boolean;
  nationalTeams?: Record<string, WorldCupNationTeam>;
  quadrennialYear?: number;
}

export interface ManagerTrophy {
  id: string;
  season: number;
  competitionId: string;
  titleId: string;
  titleEn: string;
  clubId: string;
  clubName: string;
  date: string;
}

export interface ManagerClubStint {
  clubId: string;
  clubName: string;
  leagueLabel: string;
  startSeason: number;
  startDate: string;
  endDate?: string;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  trophies: number;
}

export interface JobVacancy {
  id: string;
  clubId: string;
  clubName: string;
  leagueLabel: string;
  region: ClubRegion;
  requiredReputation: number;
  transferBudget: number;
  expectationId: string;
  expectationEn: string;
  postedDate: string;
  applied?: boolean;
  offerPending?: boolean;
}

export interface ProactiveJobOffer {
  id: string;
  clubId: string;
  clubName: string;
  leagueLabel: string;
  region: ClubRegion;
  offeredWageWeekly: number;
  transferBudget: number;
  negotiatedBudgetBoosted?: boolean;
  expectationId: string;
  expectationEn: string;
  reasonId: string;
  reasonEn: string;
  createdDate: string;
  expiresDate: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
}

export interface ManagerCareerRecord {
  reputation: number; // 1..100
  totalMatches: number;
  totalWins: number;
  totalDraws: number;
  totalLosses: number;
  goalsFor: number;
  goalsAgainst: number;
  trophies: ManagerTrophy[];
  stints: ManagerClubStint[];
  jobVacancies: JobVacancy[];
  incomingJobOfferClubId?: string;
  monthlyAwardsCount?: number;
  proactiveJobOffers?: ProactiveJobOffer[];
}

export interface PreContractAgreement {
  id: string;
  playerId: string;
  playerName: string;
  fromClubId: string;
  toClubId: string;
  wageWeekly: number;
  contractYears: number;
  effectiveSeason: number;
  agreedDate: string;
}

// ============================================================================
// GARUDA TOUCHLINE 2.1 TYPES (PRE-SEASON, PIALA PRESIDEN, TRAINING CAMPS)
// ============================================================================

export type TrainingCampTier = 'LOCAL_CAMP' | 'HIGH_ALTITUDE' | 'ASEAN_TOUR' | 'EAST_ASIA_TOUR' | 'EUROPE_TOUR';

export interface TrainingCampPackage {
  id: TrainingCampTier;
  nameId: string;
  nameEn: string;
  locationId: string;
  locationEn: string;
  durationDays: number;
  cost: number; // IDR
  sharpnessGain: number;
  familiarityGain: number;
  moraleGain: number;
  commercialBoostPct: number; // boosts seasonal sponsor offers
  minReputation: number;
  descId: string;
  descEn: string;
}

export interface ActiveTrainingCamp {
  packageId: TrainingCampTier;
  nameId: string;
  nameEn: string;
  locationId: string;
  locationEn: string;
  startDate: string;
  endDate: string;
  daysCompleted: number;
  totalDays: number;
  commercialBoostPct: number;
  completed: boolean;
}

export interface PialaPresidenGroupRow {
  clubId: string;
  group: 'A' | 'B';
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface PialaPresidenMatch {
  id: string;
  season: number;
  stage: 'GROUP_A' | 'GROUP_B' | 'SF' | 'THIRD_PLACE' | 'FINAL';
  matchDayLabel: string;
  date: string;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  physicalEffectsApplied?: boolean;
  injuryEffectsApplied?: boolean;
  penHome?: number;
  penAway?: number;
  winnerClubId?: string;
  matchRecordId?: string;
}

export interface PialaPresidenTournament {
  season: number;
  nameId: string;
  nameEn: string;
  hostVenueId: string;
  hostVenueEn: string;
  userParticipating: boolean;
  groups: {
    A: string[];
    B: string[];
  };
  standings: PialaPresidenGroupRow[];
  matches: PialaPresidenMatch[];
  knockoutGenerated: boolean;
  finalGenerated: boolean;
  championClubId?: string;
  runnerUpClubId?: string;
  thirdPlaceClubId?: string;
  fourthPlaceClubId?: string;
  prizes: {
    champion: number;
    runnerUp: number;
    third: number;
    fourth: number;
  };
  prizesAwarded?: boolean;
}

export interface FriendlyMatch {
  id: string;
  season: number;
  date: string;
  homeClubId: string;
  awayClubId: string;
  isUserHome: boolean;
  estimatedRevenue: number;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  matchRecordId?: string;
}

export type PreSeasonFocus =
  | 'PHYSICAL_ENDURANCE'
  | 'TACTICAL_COHESION'
  | 'MATCH_SHARPNESS'
  | 'BALANCED_PREP';

export type PreSeasonInvitationTier = 'PRESTIGE' | 'CONTINENTAL' | 'DOMESTIC';

export interface PreSeasonInvitation {
  id: string;
  tier: PreSeasonInvitationTier;
  nameId: string;
  nameEn: string;
  hostVenueId: string;
  hostVenueEn: string;
  appearanceFee: number; // Base IDR currency
  championPrize: number;
  commercialBoostPct: number;
  minReputation: number;
  participantIds: string[];
  descId: string;
  descEn: string;
}

export interface PreSeasonTrialist {
  playerId: string;
  startDate: string;
  endDate: string;
  matchesPlayed: number;
  daysObserved: number;
  avgRating: number;
  scoutUnlocked: number; // 0..100
}

export interface PreSeasonState {
  season: number;
  startDate: string;
  leagueKickoffDate: string;
  trainingCamp?: ActiveTrainingCamp;
  pialaPresiden: PialaPresidenTournament;
  friendlies: FriendlyMatch[];
  commercialBoostPct: number;
  // Realistic Global Pre-Season v4 Extensions
  focus?: PreSeasonFocus;
  invitations?: PreSeasonInvitation[];
  invitationStatus?: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  selectedInvitationId?: string;
  trialists?: PreSeasonTrialist[];
  academyCallUpIds?: string[];
  playerMinutes?: Record<string, number>;
  sharpnessInitialized?: boolean;
}

// ============================================================================
// ALL-COMPETITIONS AWARDS SYSTEM (MOTM, POTW, POTM, MANAGER OF THE MONTH, POTY)
// ============================================================================

export type AwardCompetitionId = LeagueTier | AsianLeagueId | CupCompetitionId | WorldLeagueId | 'PIALA_PRESIDEN';

export type PlayerAwardKind =
  | 'MOTM'
  | 'POTW'
  | 'POTM'
  | 'POTY'
  | 'YOUNG_PLAYER'
  | 'GOLDEN_BOOT'
  | 'GOLDEN_GLOVE'
  | 'PLAYMAKER'
  | 'CUP_MVP'
  | 'CUP_TOP_SCORER'
  | 'TEAM_OF_THE_SEASON'
  | 'GOLDEN_BOY'
  | 'YASHIN_TROPHY'
  | 'FIFA_THE_BEST'
  | 'BALLON_DOR'
  | 'GERD_MULLER'
  | 'JOHAN_CRUYFF'
  | 'EUROPEAN_GOLDEN_SHOE'
  | 'KOPA_TROPHY'
  | 'GOLDEN_BOY_TUTTOSPORT'
  | 'FIFPRO_WORLD_XI'
  | 'UCL_POTY'
  | 'PUSKAS_AWARD'
  | 'UEFA_BEST_PLAYER'
  | 'AFC_BEST_PLAYER'
  | 'CONMEBOL_BEST_PLAYER';

export interface PlayerAwardRecord {
  id: string;
  kind: PlayerAwardKind;
  competitionId: AwardCompetitionId;
  season: number;
  periodLabelId: string;
  periodLabelEn: string;
  date: string;
  clubId: string;
  clubName: string;
  statSummaryId: string;
  statSummaryEn: string;
  customTitleId?: string;
  customTitleEn?: string;
}

export interface AwardNomineeEntry {
  entityId: string; // playerId or clubId
  name: string;
  clubId: string;
  clubName: string;
  position?: Position;
  score: number;
  avgRating?: number;
  goals?: number;
  assists?: number;
  motmCount?: number;
  cleanSheets?: number;
  wins?: number;
  draws?: number;
  losses?: number;
  points?: number;
  statSummaryId: string;
  statSummaryEn: string;
  goldenShoeMultiplier?: number;
  goldenShoePoints?: number;
  votingBreakdown?: {
    journalistsPts: number;
    coachesPts: number;
    captainsPts: number;
    totalPts: number;
    voteSharePct: number;
    individualComponent: number;
    trophyComponent: number;
    bigMatchComponent: number;
    consistencyComponent: number;
  };
}

export interface MotmAwardRecord {
  id: string;
  matchRecordId?: string;
  competitionId: AwardCompetitionId;
  season: number;
  week: number;
  date: string;
  playerId: string;
  playerName: string;
  position: Position;
  clubId: string;
  clubName: string;
  opponentName: string;
  scoreline: string;
  rating: number;
  goals: number;
  assists: number;
}

export interface WeeklyPotwAward {
  id: string;
  competitionId: AwardCompetitionId;
  season: number;
  week: number;
  date: string;
  winner: AwardNomineeEntry;
  nominees: AwardNomineeEntry[]; // top 3 including winner
}

export interface MonthlyAwardEntry {
  id: string;
  competitionId: AwardCompetitionId;
  season: number;
  monthKey: string; // YYYY-MM
  monthLabelId: string;
  monthLabelEn: string;
  date: string;
  potm: AwardNomineeEntry;
  potmNominees: AwardNomineeEntry[]; // top 3
  managerOfTheMonth: AwardNomineeEntry;
  managerNominees: AwardNomineeEntry[]; // top 3
  userWonManager?: boolean;
}

export interface SeasonAwardEntry {
  id: string;
  competitionId: AwardCompetitionId;
  season: number;
  date: string;
  poty: AwardNomineeEntry;
  potyNominees: AwardNomineeEntry[]; // top 3
  youngPlayer?: AwardNomineeEntry;
  goldenBoot: AwardNomineeEntry;
  goldenGlove?: AwardNomineeEntry;
  playmaker?: AwardNomineeEntry;
  managerOfTheSeason: AwardNomineeEntry;
  userWonManager?: boolean;
  titleLabels?: {
    potyId: string;
    potyEn: string;
    youngId: string;
    youngEn: string;
    bootId: string;
    bootEn: string;
    gloveId: string;
    gloveEn: string;
    managerId: string;
    managerEn: string;
  };
}

export interface CupTournamentAwardEntry {
  id: string;
  competitionId: CupCompetitionId | 'PIALA_PRESIDEN';
  season: number;
  date: string;
  championClubId: string;
  championClubName: string;
  mvp: AwardNomineeEntry;
  topScorer: AwardNomineeEntry;
  bestManager: AwardNomineeEntry;
  finalMotm?: AwardNomineeEntry;
  userWonManager?: boolean;
}

export interface MonthlyPlayerAccumulator {
  playerId: string;
  clubId: string;
  apps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  ratingSum: number;
  motmCount: number;
}

export interface MonthlyClubAccumulator {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface CupPlayerAccumulator {
  playerId: string;
  clubId: string;
  apps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  ratingSum: number;
  motmCount: number;
}

export interface PuskasGoalCandidate {
  playerId: string;
  playerName: string;
  clubId: string;
  clubName: string;
  opponentName: string;
  minute: number;
  xG: number;
  distanceYards: number;
  date: string;
  season: number;
}

export interface GlobalSeasonHonorsEntry {
  id: string;
  season: number;
  date: string;
  ballonDorTop3: AwardNomineeEntry[];
  fifaTheBestTop3: AwardNomineeEntry[];
  yashinTrophyTop3: AwardNomineeEntry[];
  goldenBoyTop3: AwardNomineeEntry[];
  continentalCoachTop3: AwardNomineeEntry[];
  johanCruyffTrophyTop3: AwardNomineeEntry[];
  puskasAward?: PuskasGoalCandidate;
  uefaBestPlayerTop3?: AwardNomineeEntry[];
  afcBestPlayerTop3?: AwardNomineeEntry[];
  conmebolBestPlayerTop3?: AwardNomineeEntry[];
  uefaBestCoachTop3?: AwardNomineeEntry[];
  afcBestCoachTop3?: AwardNomineeEntry[];
  conmebolBestCoachTop3?: AwardNomineeEntry[];
  teamOfTheSeason: Array<{
    position: Position;
    playerId: string;
    name: string;
    clubId: string;
    clubName: string;
    avgRating: number;
  }>;
}

export interface AwardsState {
  motmLog: MotmAwardRecord[];
  weeklyPotw: WeeklyPotwAward[];
  monthlyAwards: MonthlyAwardEntry[];
  seasonAwards: SeasonAwardEntry[];
  cupAwards: CupTournamentAwardEntry[];
  globalSeasonHonors?: GlobalSeasonHonorsEntry[];
  seasonBestGoal?: PuskasGoalCandidate;
  activeMonthKey: string; // YYYY-MM currently being tracked
  monthlyPlayerTrackers: Record<string, Record<string, MonthlyPlayerAccumulator>>; // compId -> playerId -> acc
  monthlyClubTrackers: Record<string, Record<string, MonthlyClubAccumulator>>; // compId -> clubId -> acc
  cupPlayerTrackers: Record<string, Record<string, CupPlayerAccumulator>>; // cupCompId -> playerId -> acc
}

// ============================================================================
// GLOBAL TOUCHLINE 3.0 TYPES (LOANS, CLAUSES, DEADLINE DAY, EPA & SOERATIN, YOUTH INTAKE)
// ============================================================================

export interface ActiveLoanAgreement {
  id: string;
  playerId: string;
  playerName: string;
  fromClubId: string; // Parent club
  toClubId: string; // Borrowing club
  startDate: string;
  endSeason: number;
  monthlyLoanFee: number;
  wageSplitPct: number; // % of weekly wage paid by borrowing club (0..100)
  optionToBuyFee: number; // 0 if none
  isMandatoryBuy: boolean;
  mandatoryAppsThreshold: number; // e.g., 15 appearances
  appearancesOnLoan: number;
  canRecall: boolean;
  baselineCa?: number;
  extensionCount?: number;
  status: 'ACTIVE' | 'BOUGHT' | 'RECALLED' | 'COMPLETED';
}

export type TransferClauseKind = 'SELL_ON_PCT' | 'APPEARANCE_BONUS' | 'GOAL_BONUS';

export interface ActiveTransferClause {
  id: string;
  playerId: string;
  playerName: string;
  beneficiaryClubId: string; // Club that receives money (usually seller)
  payingClubId: string; // Club that pays money (usually buyer)
  kind: TransferClauseKind;
  percentage?: number; // For SELL_ON_PCT (e.g. 15%)
  payoutAmount?: number; // For APPEARANCE_BONUS / GOAL_BONUS
  thresholdCount?: number; // e.g. 20 apps or 10 goals
  progressCount: number;
  createdDate: string;
  status: 'ACTIVE' | 'PAID' | 'EXPIRED';
}

export interface DeadlineDayOffer {
  id: string;
  hourPosted: number;
  playerId: string;
  playerName: string;
  playerPosition: Position;
  clubId: string;
  clubName: string;
  kind: 'DISCOUNT_TRANSFER' | 'EMERGENCY_LOAN';
  fee: number;
  discountPct: number;
  optionToBuyFee?: number;
  wageSplitPct?: number;
  pitchId: string;
  pitchEn: string;
  resolved?: 'ACCEPTED' | 'DISMISSED';
}

export interface PlayerYouthSeasonStats {
  apps: number;
  goals: number;
  assists: number;
  ratingSum: number;
  ratingCount: number;
  cleanSheets: number;
}

export type YouthCompetitionId = 'EPA_U20' | 'EPA_U18' | 'SOERATIN_U17';
export type YouthLeagueGroupKey = 'A' | 'B' | 'C';
export type YouthKnockoutStage = 'GROUP' | 'QF' | 'SF' | 'FINAL';

export interface YouthStandingRow {
  clubId: string;
  group: YouthLeagueGroupKey;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  form: Array<'W' | 'D' | 'L'>;
}

export interface YouthMatch {
  id: string;
  competitionId: YouthCompetitionId;
  season: number;
  roundLabel: string;
  stage: YouthKnockoutStage | 'R32' | 'R16';
  group?: YouthLeagueGroupKey;
  date: string;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  penHome?: number;
  penAway?: number;
  winnerClubId?: string;
  scorers: Array<{
    minute: number;
    clubId: string;
    playerId?: string;
    playerName: string;
  }>;
  motmPlayerId?: string;
  motmPlayerName?: string;
  motmRating?: number;
  userManaged?: boolean;
}

export interface YouthLeagueState {
  id: 'EPA_U20' | 'EPA_U18';
  season: number;
  nameId: string;
  nameEn: string;
  groups: Record<YouthLeagueGroupKey, string[]>;
  standings: YouthStandingRow[];
  matches: YouthMatch[];
  knockoutGenerated: boolean;
  semisGenerated: boolean;
  finalGenerated: boolean;
  championClubId?: string;
  runnerUpClubId?: string;
  topScorerPlayerId?: string;
  topScorerName?: string;
  topScorerGoals?: number;
  bestPlayerId?: string;
  bestPlayerName?: string;
}

export interface SoeratinCupState {
  id: 'SOERATIN_U17';
  season: number;
  nameId: string;
  nameEn: string;
  currentRound: 'R32' | 'R16' | 'QF' | 'SF' | 'FINAL';
  matches: YouthMatch[];
  championClubId?: string;
  runnerUpClubId?: string;
  mvpPlayerId?: string;
  mvpPlayerName?: string;
}

export interface YouthCompetitionsState {
  season: number;
  epaU20: YouthLeagueState;
  epaU18: YouthLeagueState;
  soeratinU17: SoeratinCupState;
}

export interface YouthIntakeTrialist {
  id: string;
  name: string;
  regionLabelId: string;
  regionLabelEn: string;
  nationality: string;
  age: number;
  position: Position;
  secondaryPositions: Position[];
  preferredFoot: 'Right' | 'Left' | 'Either';
  ca: number;
  dynamicPa: number;
  attributes: PlayerAttributes;
  personalityId: string;
  personalityEn: string;
  archetypeId: string;
  archetypeEn: string;
  recommended: boolean;
  trialMatchRating?: number;
  trialMatchGoals?: number;
  status: 'PENDING' | 'SIGNED' | 'RELEASED';
}

export interface YouthIntakeClass {
  season: number;
  generatedDate: string;
  grade: 'GOLDEN_GENERATION' | 'STRONG' | 'AVERAGE';
  summaryId: string;
  summaryEn: string;
  trialMatchPlayed: boolean;
  trialMatchScore?: string;
  trialMatchMvpId?: string;
  trialists: YouthIntakeTrialist[];
}

// ============================================================================
// GLOBAL LIVING ACADEMY TYPES (ALL 18 NATIONS)
// ============================================================================

export interface AcademyProgressEntry {
  date: string;
  monthLabel: string;
  caBefore: number;
  caAfter: number;
  deltaCa: number;
  highlightId: string;
  highlightEn: string;
  source: 'U19_MATCH' | 'MENTORING' | 'DIV2_LOAN' | 'TRAINING' | 'FAST_TRACK';
}

export interface AcademyMentoringPair {
  mentorId: string;
  menteeId: string;
  startedDate: string;
  traitTarget?: PlayerTrait;
  progressPct: number; // 0..100 -> transfers trait & mental boost at 100
  completedTrait?: PlayerTrait;
  mentalGainCount?: number; // tracks gradual +1..+2 mental boosts per half-season
}

export interface AcademyLoanReport {
  id: string;
  date: string;
  playerId: string;
  playerName: string;
  destinationClubId: string;
  destinationClubName: string;
  leagueLabel: string;
  appsDelta: number;
  goalsDelta: number;
  assistsDelta: number;
  avgRating: number;
  caGain: number;
  summaryId: string;
  summaryEn: string;
  season?: number;
}

export interface GlobalYouthStandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  form: Array<'W' | 'D' | 'L'>;
}

export interface GlobalYouthLeagueState {
  season: number;
  nationId: NationId;
  nameId: string;
  nameEn: string;
  clubIds: string[];
  standings: GlobalYouthStandingRow[];
  matches: YouthMatch[];
  championClubId?: string;
  runnerUpClubId?: string;
  topScorerPlayerId?: string;
  topScorerName?: string;
  topScorerGoals?: number;
}

// ============================================================================
// TACTICAL INTELLIGENCE & FOOTBALL ANALYSIS SYSTEM TYPES
// ============================================================================

export type TacticalProfileCategory = 'PRIMARY' | 'ALTERNATIVE' | 'SITUATIONAL';

export interface CustomTacticalProfile {
  id: string;
  name: string;
  category: TacticalProfileCategory;
  notes: string;
  createdDate: string;
  formation: FormationId;
  teamInstructions: TeamInstructions;
  slotsBlueprint: Array<{
    slotIndex: number;
    position: Position;
    x: number;
    y: number;
    role: PlayerRole;
    duty: PlayerDuty;
    instructions: PlayerInstructions;
    phaseCoords?: Partial<Record<TacticalPhaseKey, { x: number; y: number }>>;
  }>;
  activePhilosophyId?: string;
}

export interface TacticalFamiliarityBreakdown {
  overall: number; // 0..100
  formation: number; // 0..100
  mentality: number; // 0..100
  passingTempo: number; // 0..100
  pressingStructure: number; // 0..100
  transitions: number; // 0..100
  teamCohesion: number; // 0..100
  lastUpdatedWeek?: number;
}

export type TacticalDrillFocusId =
  | 'BUILD_UP_PROGRESSION'
  | 'HIGH_PRESS_TRAPS'
  | 'COMPACT_BLOCK_DEFENSE'
  | 'TRANSITION_REACTIONS'
  | 'POSITIONAL_ROTATIONS'
  | 'ROLE_SPECIALIZATION'
  | 'SET_PIECE_EXECUTION';

export interface TacticalTrainingPlan {
  primaryFocus: TacticalDrillFocusId;
  secondaryFocus: TacticalDrillFocusId;
  intensity: 'Light' | 'Moderate' | 'Intense';
  sessionsCompleted: number;
  weeklyFatigueLoad: number; // 0..100 estimated tactical drill fatigue impact
  lastProcessedWeek?: number;
}

export interface TacticalHistoryChangeLog {
  id: string;
  date: string;
  week: number;
  season: number;
  kind: 'PRESET_SAVED' | 'SYSTEM_CHANGE' | 'MATCH_EVALUATION' | 'TRAINING_MILESTONE';
  formation: FormationId;
  mentality: Mentality;
  pressing: PressingIntensity;
  familiarity: number;
  summaryId: string;
  summaryEn: string;
  matchRecordId?: string;
  result?: 'W' | 'D' | 'L';
  scoreline?: string;
  xGFor?: number;
  xGAgainst?: number;
  rolesUsed?: PlayerRole[];
  weaknessTags?: string[];
}

export interface TacticalHistoryState {
  entries: TacticalHistoryChangeLog[];
  familiarityTrend: Array<{
    week: number;
    season: number;
    date: string;
    familiarity: number;
    cohesion: number;
    formation: FormationId;
  }>;
}






