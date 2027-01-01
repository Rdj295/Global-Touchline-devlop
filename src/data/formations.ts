import {
  AutoSubConfig,
  FormationId,
  Player,
  PlayerAttributes,
  PlayerDuty,
  PlayerInstructions,
  PlayerRole,
  Position,
  TacticsConfig,
  TeamInstructions,
} from '../types/game';

export interface FormationSlotTemplate {
  position: Position;
  x: number; // 0..100 width
  y: number; // 0..100 length (0 = own goal, 100 = opponent goal)
  defaultRole: PlayerRole;
  defaultDuty: PlayerDuty;
}

export const DEFAULT_PLAYER_INSTRUCTIONS: PlayerInstructions = {
  // Ball & Distribution
  shootMore: false,
  dribbleMore: false,
  takeMoreRisks: false,
  crossEarly: false,
  crossFromByline: false,
  // Movement
  getFurtherForward: false,
  holdPosition: false,
  roamFromPosition: false,
  stayWider: false,
  cutInside: false,
  // Defending
  pressMore: false,
  tackleHarder: false,
  markTighter: false,
};

export const DEFAULT_TEAM_INSTRUCTIONS: TeamInstructions = {
  mentality: 'Balanced',
  tempo: 'Standard',
  directness: 'Standard',
  width: 'Balanced',
  playOutFromBack: true,
  workBallIntoBox: false,
  attackFocus: 'Mixed',
  crossingStyle: 'Mixed',
  overlapFlanks: false,
  underlapFlanks: false,
  beMoreExpressive: false,
  buildUpStructure: 'BackTwoPivot',
  possessionRetention: 'Balanced',
  counterPress: true,
  regroup: false,
  counterAttack: false,
  gkDistribution: 'ShortToDefenders',
  transitionBehavior: 'ControlledBuild',
  defensiveLine: 'Standard',
  lineOfEngagement: 'Standard',
  pressing: 'Standard',
  pressingTrigger: 'Balanced',
  defensiveCompactness: 'Standard',
  preventShortGk: false,
  offsideTrap: false,
  defensiveTrap: 'Balanced',
  getStuckIn: false,
};

export const DEFAULT_AUTO_SUB_CONFIG: AutoSubConfig = {
  enabled: false,
  preset: 'BALANCED',
  maxAutoSubs: 5,
  fatigueThreshold: 60,
  subOnFatigue: true,
  subOnInjury: true,
  protectYellowCard: true,
  adaptToScoreline: true,
  subPoorPerformance: true,
  youthPolicy: 'COMFORTABLE_LEAD',
  youthMaxAge: 21,
  youthTriggerMinute: 70,
  youthMinSubs: 1,
  preferYouthOnFatigue: false,
  protectStarPlayers: true,
  preserveSubWindowForLate: true,
  chaseGoalMinute: 65,
  lockLeadMinute: 76,
};

export interface AutoSubPresetMeta {
  id: Exclude<NonNullable<AutoSubConfig['preset']>, 'CUSTOM'>;
  nameId: string;
  nameEn: string;
  shortId: string;
  shortEn: string;
  descId: string;
  descEn: string;
  accentHex: string;
  config: Omit<AutoSubConfig, 'enabled'>;
}

export const AUTO_SUB_PRESETS: AutoSubPresetMeta[] = [
  {
    id: 'BALANCED',
    nameId: 'Seimbang Modern',
    nameEn: 'Modern Balanced',
    shortId: 'Seimbang',
    shortEn: 'Balanced',
    descId: 'Menjaga kebugaran (<60%), lindungi cedera/kartu kuning, adaptasi skor akhir, dan beri menit pemain muda saat unggul nyaman.',
    descEn: 'Balanced stamina (<60%), injury & booking safety, late scoreline adaptation, and youth minutes when comfortably ahead.',
    accentHex: '#38BDF8',
    config: {
      preset: 'BALANCED',
      maxAutoSubs: 5,
      fatigueThreshold: 60,
      subOnFatigue: true,
      subOnInjury: true,
      protectYellowCard: true,
      adaptToScoreline: true,
      subPoorPerformance: true,
      youthPolicy: 'COMFORTABLE_LEAD',
      youthMaxAge: 21,
      youthTriggerMinute: 70,
      youthMinSubs: 1,
      preferYouthOnFatigue: false,
      protectStarPlayers: true,
      preserveSubWindowForLate: true,
      chaseGoalMinute: 65,
      lockLeadMinute: 76,
    },
  },
  {
    id: 'YOUTH_DEV',
    nameId: 'Pengembangan Pemain Muda',
    nameEn: 'Youth Development',
    shortId: 'Pemain Muda',
    shortEn: 'Youth Dev',
    descId: 'Prioritaskan talenta U-21/U-23 di bangku cadangan: wajib mainkan 2 pemain muda mulai menit 60–65 dan utamakan muda saat rotasi lelah.',
    descEn: 'Prioritizes U-21/U-23 prospects: introduces up to 2 youth subs from 60–65\' and favors youth legs for fatigue swaps.',
    accentHex: '#10B981',
    config: {
      preset: 'YOUTH_DEV',
      maxAutoSubs: 5,
      fatigueThreshold: 62,
      subOnFatigue: true,
      subOnInjury: true,
      protectYellowCard: true,
      adaptToScoreline: true,
      subPoorPerformance: false,
      youthPolicy: 'ALWAYS_AFTER_MIN',
      youthMaxAge: 21,
      youthTriggerMinute: 60,
      youthMinSubs: 2,
      preferYouthOnFatigue: true,
      protectStarPlayers: true,
      preserveSubWindowForLate: true,
      chaseGoalMinute: 68,
      lockLeadMinute: 78,
    },
  },
  {
    id: 'PROTECT_LEAD',
    nameId: 'Kunci Kemenangan',
    nameEn: 'Lock Down Lead',
    shortId: 'Kunci Skor',
    shortEn: 'Lock Lead',
    descId: 'Mengunci keunggulan tipis lebih awal (70\'+), masukkan gelandang bertahan/bek segar, dan proteksi ketat pemain berkartu kuning.',
    descEn: 'Shuts down slim leads early (70\'+), brings on fresh DM/defenders, and aggressively protects booked players.',
    accentHex: '#F59E0B',
    config: {
      preset: 'PROTECT_LEAD',
      maxAutoSubs: 5,
      fatigueThreshold: 60,
      subOnFatigue: true,
      subOnInjury: true,
      protectYellowCard: true,
      adaptToScoreline: true,
      subPoorPerformance: true,
      youthPolicy: 'COMFORTABLE_LEAD',
      youthMaxAge: 23,
      youthTriggerMinute: 75,
      youthMinSubs: 1,
      preferYouthOnFatigue: false,
      protectStarPlayers: true,
      preserveSubWindowForLate: true,
      chaseGoalMinute: 65,
      lockLeadMinute: 70,
    },
  },
  {
    id: 'CHASE_GOALS',
    nameId: 'Kejar Gol Total',
    nameEn: 'All-Out Attack',
    shortId: 'Kejar Gol',
    shortEn: 'Chase Goals',
    descId: 'Memasukkan penyerang/sayap eksplosif sejak menit 58 saat tertinggal atau imbang, serta cepat mengganti pemain berating rendah.',
    descEn: 'Deploys high-impact forwards/wingers from 58\' when chasing or level, and replaces underperformers rapidly.',
    accentHex: '#EF4444',
    config: {
      preset: 'CHASE_GOALS',
      maxAutoSubs: 5,
      fatigueThreshold: 55,
      subOnFatigue: true,
      subOnInjury: true,
      protectYellowCard: false,
      adaptToScoreline: true,
      subPoorPerformance: true,
      youthPolicy: 'OFF',
      youthMaxAge: 21,
      youthTriggerMinute: 75,
      youthMinSubs: 1,
      preferYouthOnFatigue: false,
      protectStarPlayers: false,
      preserveSubWindowForLate: false,
      chaseGoalMinute: 58,
      lockLeadMinute: 82,
    },
  },
  {
    id: 'HEAVY_ROTATION',
    nameId: 'Rotasi Jadwal Padat',
    nameEn: 'Heavy Rotation',
    shortId: 'Rotasi',
    shortEn: 'Rotation',
    descId: 'Batas stamina tinggi (68%), cepat istirahatkan pemain bintang/senior saat unggul nyaman, dan maksimalkan 5 pergantian.',
    descEn: 'Protective 68% stamina threshold, rests star & senior legs once comfortable, and maximizes all 5 subs.',
    accentHex: '#A78BFA',
    config: {
      preset: 'HEAVY_ROTATION',
      maxAutoSubs: 5,
      fatigueThreshold: 68,
      subOnFatigue: true,
      subOnInjury: true,
      protectYellowCard: true,
      adaptToScoreline: true,
      subPoorPerformance: true,
      youthPolicy: 'COMFORTABLE_LEAD',
      youthMaxAge: 23,
      youthTriggerMinute: 65,
      youthMinSubs: 2,
      preferYouthOnFatigue: true,
      protectStarPlayers: true,
      preserveSubWindowForLate: false,
      chaseGoalMinute: 65,
      lockLeadMinute: 76,
    },
  },
];

export function normalizeAutoSubConfig(cfg?: Partial<AutoSubConfig> | null): AutoSubConfig {
  return {
    ...DEFAULT_AUTO_SUB_CONFIG,
    ...(cfg ?? {}),
  };
}

export interface TacticalPreset {
  id: string;
  nameId: string;
  nameEn: string;
  taglineId: string;
  taglineEn: string;
  instructions: TeamInstructions;
}

export const TACTICAL_PRESETS: TacticalPreset[] = [
  {
    id: 'gegenpress',
    nameId: 'Gegenpress Modern',
    nameEn: 'Modern Gegenpress',
    taglineId: 'Tekanan tinggi konstan, rebut bola cepat di area lawan, transisi kilat.',
    taglineEn: 'Relentless high press, instant counter-press, vertical transitions.',
    instructions: {
      mentality: 'Positive',
      tempo: 'Higher',
      directness: 'Standard',
      width: 'Balanced',
      playOutFromBack: true,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Whipped',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'RollToFlanks',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'Urgent',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: true,
    },
  },
  {
    id: 'control_possession',
    nameId: 'Tiki-Taka / Kontrol Bola',
    nameEn: 'Control Possession',
    taglineId: 'Sirkulasi umpan pendek sabar, masuk kotak penalti terukur, garis tinggi.',
    taglineEn: 'Patient short circulation, work ball into box, structured build-up.',
    instructions: {
      mentality: 'Positive',
      tempo: 'Lower',
      directness: 'Shorter',
      width: 'Narrow',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'Center',
      crossingStyle: 'Low',
      overlapFlanks: false,
      underlapFlanks: true,
      beMoreExpressive: true,
      counterPress: true,
      regroup: false,
      counterAttack: false,
      gkDistribution: 'ShortToDefenders',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'High',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
  },
  {
    id: 'wing_play',
    nameId: 'Serangan Sayap (Wing Play)',
    nameEn: 'Wing Play',
    taglineId: 'Maksimalkan lebar lapangan, overlap bek sayap, dan umpan silang deras.',
    taglineEn: 'Stretch the pitch, aggressive overlapping full-backs, relentless crosses.',
    instructions: {
      mentality: 'Positive',
      tempo: 'Higher',
      directness: 'More Direct',
      width: 'Wide',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'BothFlanks',
      crossingStyle: 'Whipped',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'RollToFlanks',
      defensiveLine: 'Standard',
      lineOfEngagement: 'Standard',
      pressing: 'Standard',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
  },
  {
    id: 'vertical_counter',
    nameId: 'Serangan Balik Vertikal',
    nameEn: 'Vertical Counter',
    taglineId: 'Blok menengah rapi, pancing lawan naik, lalu kirim bola langsung ke striker.',
    taglineEn: 'Compact mid-block absorbing pressure, launching rapid direct counters.',
    instructions: {
      mentality: 'Balanced',
      tempo: 'Much Higher',
      directness: 'More Direct',
      width: 'Balanced',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Low',
      overlapFlanks: false,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'LongToTarget',
      defensiveLine: 'Low',
      lineOfEngagement: 'Standard',
      pressing: 'Standard',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceInside',
      getStuckIn: true,
    },
  },
  {
    id: 'low_block',
    nameId: 'Blok Rendah (Catenaccio)',
    nameEn: 'Low Block / Catenaccio',
    taglineId: 'Pertahanan rapat ultra-disiplin menutup ruang tengah, aman menjaga keunggulan.',
    taglineEn: 'Ultra-disciplined low block shutting down central lanes to protect leads.',
    instructions: {
      mentality: 'Defensive',
      tempo: 'Lower',
      directness: 'More Direct',
      width: 'Narrow',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Floated',
      overlapFlanks: false,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'LongToTarget',
      defensiveLine: 'Low',
      lineOfEngagement: 'Low',
      pressing: 'Low',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
  },
];

export const FORMATIONS: Record<FormationId, FormationSlotTemplate[]> = {
  '4-3-3': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 28, defaultRole: 'Wing-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 34, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 66, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 28, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'DM', x: 50, y: 41, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'CM', x: 29, y: 57, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'CM', x: 71, y: 57, defaultRole: 'Mezzala', defaultDuty: 'Attack' },
    { position: 'LW', x: 14, y: 77, defaultRole: 'Inside Forward', defaultDuty: 'Attack' },
    { position: 'RW', x: 86, y: 77, defaultRole: 'Winger', defaultDuty: 'Support' },
    { position: 'ST', x: 50, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '4-2-3-1': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 27, defaultRole: 'Wing-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 34, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 66, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'DM', x: 35, y: 43, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'DM', x: 65, y: 43, defaultRole: 'Segundo Volante', defaultDuty: 'Support' },
    { position: 'LW', x: 14, y: 67, defaultRole: 'Inside Forward', defaultDuty: 'Attack' },
    { position: 'AM', x: 50, y: 65, defaultRole: 'Advanced Playmaker', defaultDuty: 'Support' },
    { position: 'RW', x: 86, y: 67, defaultRole: 'Inverted Winger', defaultDuty: 'Support' },
    { position: 'ST', x: 50, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '4-4-2': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Goalkeeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 34, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 66, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'LW', x: 12, y: 57, defaultRole: 'Winger', defaultDuty: 'Support' },
    { position: 'CM', x: 36, y: 51, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'CM', x: 64, y: 51, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'RW', x: 88, y: 57, defaultRole: 'Winger', defaultDuty: 'Attack' },
    { position: 'ST', x: 35, y: 85, defaultRole: 'Deep-Lying Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 65, y: 85, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '3-5-2': [
    { position: 'GK', x: 50, y: 6, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'CB', x: 21, y: 26, defaultRole: 'Wide Centre-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 50, y: 26, defaultRole: 'Libero', defaultDuty: 'Support' },
    { position: 'CB', x: 79, y: 26, defaultRole: 'Wide Centre-Back', defaultDuty: 'Support' },
    { position: 'LB', x: 10, y: 52, defaultRole: 'Complete Wing-Back', defaultDuty: 'Attack' },
    { position: 'DM', x: 50, y: 46, defaultRole: 'Anchor Man', defaultDuty: 'Defend' },
    { position: 'CM', x: 30, y: 65, defaultRole: 'Mezzala', defaultDuty: 'Support' },
    { position: 'CM', x: 70, y: 65, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'RB', x: 90, y: 52, defaultRole: 'Complete Wing-Back', defaultDuty: 'Attack' },
    { position: 'ST', x: 35, y: 88, defaultRole: 'Pressing Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 65, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '3-4-2-1': [
    { position: 'GK', x: 50, y: 6, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'CB', x: 21, y: 26, defaultRole: 'Wide Centre-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 50, y: 26, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 79, y: 26, defaultRole: 'Wide Centre-Back', defaultDuty: 'Support' },
    { position: 'LB', x: 10, y: 51, defaultRole: 'Wing-Back', defaultDuty: 'Support' },
    { position: 'CM', x: 36, y: 48, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'CM', x: 64, y: 48, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'RB', x: 90, y: 51, defaultRole: 'Wing-Back', defaultDuty: 'Support' },
    { position: 'AM', x: 31, y: 70, defaultRole: 'Shadow Striker', defaultDuty: 'Attack' },
    { position: 'AM', x: 69, y: 70, defaultRole: 'Advanced Playmaker', defaultDuty: 'Support' },
    { position: 'ST', x: 50, y: 89, defaultRole: 'Complete Forward', defaultDuty: 'Attack' },
  ],
  '4-1-4-1': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Goalkeeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 26, defaultRole: 'Full-Back', defaultDuty: 'Defend' },
    { position: 'CB', x: 34, y: 20, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 66, y: 20, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 26, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'DM', x: 50, y: 39, defaultRole: 'Half-Back', defaultDuty: 'Defend' },
    { position: 'LW', x: 12, y: 61, defaultRole: 'Inverted Winger', defaultDuty: 'Support' },
    { position: 'CM', x: 36, y: 58, defaultRole: 'Carrilero', defaultDuty: 'Support' },
    { position: 'CM', x: 64, y: 58, defaultRole: 'Mezzala', defaultDuty: 'Attack' },
    { position: 'RW', x: 88, y: 61, defaultRole: 'Winger', defaultDuty: 'Attack' },
    { position: 'ST', x: 50, y: 87, defaultRole: 'Pressing Forward', defaultDuty: 'Attack' },
  ],
  '5-3-2': [
    { position: 'GK', x: 50, y: 5, defaultRole: 'Goalkeeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 10, y: 41, defaultRole: 'Wing-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 26, y: 26, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 50, y: 25, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 74, y: 26, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 90, y: 41, defaultRole: 'Wing-Back', defaultDuty: 'Support' },
    { position: 'CM', x: 29, y: 62, defaultRole: 'Ball-Winning Midfielder', defaultDuty: 'Defend' },
    { position: 'CM', x: 50, y: 49, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Support' },
    { position: 'CM', x: 71, y: 62, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'ST', x: 35, y: 88, defaultRole: 'Target Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 65, y: 88, defaultRole: 'Poacher', defaultDuty: 'Attack' },
  ],
  '3-2-4-1': [
    { position: 'GK', x: 50, y: 6, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'CB', x: 22, y: 23, defaultRole: 'Wide Centre-Back', defaultDuty: 'Defend' },
    { position: 'CB', x: 50, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 78, y: 23, defaultRole: 'Wide Centre-Back', defaultDuty: 'Defend' },
    { position: 'DM', x: 36, y: 40, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Support' },
    { position: 'DM', x: 64, y: 40, defaultRole: 'Anchor Man', defaultDuty: 'Defend' },
    { position: 'LW', x: 11, y: 65, defaultRole: 'Winger', defaultDuty: 'Attack' },
    { position: 'AM', x: 35, y: 64, defaultRole: 'Advanced Playmaker', defaultDuty: 'Support' },
    { position: 'AM', x: 65, y: 64, defaultRole: 'Shadow Striker', defaultDuty: 'Attack' },
    { position: 'RW', x: 89, y: 65, defaultRole: 'Winger', defaultDuty: 'Attack' },
    { position: 'ST', x: 50, y: 89, defaultRole: 'Complete Forward', defaultDuty: 'Attack' },
  ],
  '4-2-2-2': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 27, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 27, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'DM', x: 36, y: 43, defaultRole: 'Ball-Winning Midfielder', defaultDuty: 'Defend' },
    { position: 'DM', x: 64, y: 43, defaultRole: 'Segundo Volante', defaultDuty: 'Support' },
    { position: 'AM', x: 26, y: 65, defaultRole: 'Advanced Playmaker', defaultDuty: 'Support' },
    { position: 'AM', x: 74, y: 65, defaultRole: 'Shadow Striker', defaultDuty: 'Attack' },
    { position: 'ST', x: 36, y: 87, defaultRole: 'Pressing Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 64, y: 87, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '4-3-2-1': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 28, defaultRole: 'Complete Wing-Back', defaultDuty: 'Attack' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 28, defaultRole: 'Inverted Full-Back', defaultDuty: 'Defend' },
    { position: 'CM', x: 26, y: 48, defaultRole: 'Carrilero', defaultDuty: 'Support' },
    { position: 'DM', x: 50, y: 42, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'CM', x: 74, y: 48, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'AM', x: 32, y: 69, defaultRole: 'Advanced Playmaker', defaultDuty: 'Support' },
    { position: 'AM', x: 68, y: 69, defaultRole: 'Shadow Striker', defaultDuty: 'Attack' },
    { position: 'ST', x: 50, y: 89, defaultRole: 'Complete Forward', defaultDuty: 'Attack' },
  ],
  '4-4-2 Diamond': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 29, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 29, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'DM', x: 50, y: 39, defaultRole: 'Anchor Man', defaultDuty: 'Defend' },
    { position: 'CM', x: 27, y: 54, defaultRole: 'Mezzala', defaultDuty: 'Support' },
    { position: 'CM', x: 73, y: 54, defaultRole: 'Carrilero', defaultDuty: 'Support' },
    { position: 'AM', x: 50, y: 68, defaultRole: 'Advanced Playmaker', defaultDuty: 'Attack' },
    { position: 'ST', x: 36, y: 88, defaultRole: 'Deep-Lying Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 64, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '4-2-4': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'CM', x: 36, y: 47, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'CM', x: 64, y: 47, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'LW', x: 12, y: 76, defaultRole: 'Winger', defaultDuty: 'Attack' },
    { position: 'ST', x: 36, y: 88, defaultRole: 'Pressing Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 64, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
    { position: 'RW', x: 88, y: 76, defaultRole: 'Inside Forward', defaultDuty: 'Attack' },
  ],
  '3-4-3': [
    { position: 'GK', x: 50, y: 6, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'CB', x: 22, y: 25, defaultRole: 'Wide Centre-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 50, y: 23, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 78, y: 25, defaultRole: 'Wide Centre-Back', defaultDuty: 'Support' },
    { position: 'LB', x: 10, y: 50, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CM', x: 36, y: 48, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'CM', x: 64, y: 48, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'RB', x: 90, y: 50, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'LW', x: 17, y: 77, defaultRole: 'Inside Forward', defaultDuty: 'Attack' },
    { position: 'ST', x: 50, y: 89, defaultRole: 'Complete Forward', defaultDuty: 'Attack' },
    { position: 'RW', x: 83, y: 77, defaultRole: 'Inverted Winger', defaultDuty: 'Support' },
  ],
  '3-1-4-2': [
    { position: 'GK', x: 50, y: 6, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'CB', x: 22, y: 24, defaultRole: 'Wide Centre-Back', defaultDuty: 'Defend' },
    { position: 'CB', x: 50, y: 22, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 78, y: 24, defaultRole: 'Wide Centre-Back', defaultDuty: 'Defend' },
    { position: 'DM', x: 50, y: 39, defaultRole: 'Anchor Man', defaultDuty: 'Defend' },
    { position: 'LB', x: 10, y: 56, defaultRole: 'Complete Wing-Back', defaultDuty: 'Attack' },
    { position: 'CM', x: 33, y: 58, defaultRole: 'Mezzala', defaultDuty: 'Support' },
    { position: 'CM', x: 67, y: 58, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Attack' },
    { position: 'RB', x: 90, y: 56, defaultRole: 'Complete Wing-Back', defaultDuty: 'Attack' },
    { position: 'ST', x: 36, y: 88, defaultRole: 'Deep-Lying Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 64, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '5-2-3': [
    { position: 'GK', x: 50, y: 5, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 10, y: 42, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CB', x: 27, y: 25, defaultRole: 'Wide Centre-Back', defaultDuty: 'Defend' },
    { position: 'CB', x: 50, y: 22, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 73, y: 25, defaultRole: 'Wide Centre-Back', defaultDuty: 'Defend' },
    { position: 'RB', x: 90, y: 42, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CM', x: 36, y: 50, defaultRole: 'Ball-Winning Midfielder', defaultDuty: 'Defend' },
    { position: 'CM', x: 64, y: 50, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Support' },
    { position: 'LW', x: 18, y: 76, defaultRole: 'Inside Forward', defaultDuty: 'Attack' },
    { position: 'ST', x: 50, y: 89, defaultRole: 'Pressing Forward', defaultDuty: 'Attack' },
    { position: 'RW', x: 82, y: 76, defaultRole: 'Inside Forward', defaultDuty: 'Attack' },
  ],
  '5-4-1': [
    { position: 'GK', x: 50, y: 5, defaultRole: 'Goalkeeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 10, y: 39, defaultRole: 'Full-Back', defaultDuty: 'Defend' },
    { position: 'CB', x: 27, y: 24, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 50, y: 21, defaultRole: 'No-Nonsense Centre-Back', defaultDuty: 'Defend' },
    { position: 'CB', x: 73, y: 24, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 90, y: 39, defaultRole: 'Full-Back', defaultDuty: 'Defend' },
    { position: 'LW', x: 13, y: 59, defaultRole: 'Winger', defaultDuty: 'Support' },
    { position: 'CM', x: 37, y: 54, defaultRole: 'Ball-Winning Midfielder', defaultDuty: 'Defend' },
    { position: 'CM', x: 63, y: 54, defaultRole: 'Central Midfielder', defaultDuty: 'Support' },
    { position: 'RW', x: 87, y: 59, defaultRole: 'Winger', defaultDuty: 'Support' },
    { position: 'ST', x: 50, y: 86, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '4-1-2-1-2 Narrow': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 13, y: 31, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 87, y: 31, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'DM', x: 50, y: 38, defaultRole: 'Anchor Man', defaultDuty: 'Defend' },
    { position: 'CM', x: 31, y: 54, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'CM', x: 69, y: 54, defaultRole: 'Carrilero', defaultDuty: 'Support' },
    { position: 'AM', x: 50, y: 69, defaultRole: 'Advanced Playmaker', defaultDuty: 'Support' },
    { position: 'ST', x: 36, y: 88, defaultRole: 'Deep-Lying Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 64, y: 88, defaultRole: 'Poacher', defaultDuty: 'Attack' },
  ],
  '4-3-1-2': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 30, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 30, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CM', x: 26, y: 49, defaultRole: 'Mezzala', defaultDuty: 'Support' },
    { position: 'CM', x: 50, y: 45, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'CM', x: 74, y: 49, defaultRole: 'Carrilero', defaultDuty: 'Support' },
    { position: 'AM', x: 50, y: 68, defaultRole: 'Trequartista', defaultDuty: 'Attack' },
    { position: 'ST', x: 35, y: 88, defaultRole: 'Deep-Lying Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 65, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '4-5-1': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Goalkeeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Defend' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Defend' },
    { position: 'LW', x: 11, y: 55, defaultRole: 'Winger', defaultDuty: 'Support' },
    { position: 'CM', x: 30, y: 51, defaultRole: 'Ball-Winning Midfielder', defaultDuty: 'Defend' },
    { position: 'CM', x: 50, y: 47, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Defend' },
    { position: 'CM', x: 70, y: 51, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'RW', x: 89, y: 55, defaultRole: 'Winger', defaultDuty: 'Support' },
    { position: 'ST', x: 50, y: 86, defaultRole: 'Target Forward', defaultDuty: 'Support' },
  ],
  '3-4-1-2': [
    { position: 'GK', x: 50, y: 6, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'CB', x: 22, y: 25, defaultRole: 'Wide Centre-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 50, y: 23, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 78, y: 25, defaultRole: 'Wide Centre-Back', defaultDuty: 'Support' },
    { position: 'LB', x: 10, y: 50, defaultRole: 'Complete Wing-Back', defaultDuty: 'Attack' },
    { position: 'CM', x: 36, y: 46, defaultRole: 'Ball-Winning Midfielder', defaultDuty: 'Defend' },
    { position: 'CM', x: 64, y: 46, defaultRole: 'Deep-Lying Playmaker', defaultDuty: 'Support' },
    { position: 'RB', x: 90, y: 50, defaultRole: 'Complete Wing-Back', defaultDuty: 'Attack' },
    { position: 'AM', x: 50, y: 68, defaultRole: 'Advanced Playmaker', defaultDuty: 'Attack' },
    { position: 'ST', x: 35, y: 88, defaultRole: 'Pressing Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 65, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '4-1-3-2': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 28, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 28, defaultRole: 'Wing-Back', defaultDuty: 'Attack' },
    { position: 'DM', x: 50, y: 39, defaultRole: 'Ball-Winning Midfielder', defaultDuty: 'Defend' },
    { position: 'CM', x: 24, y: 62, defaultRole: 'Mezzala', defaultDuty: 'Attack' },
    { position: 'AM', x: 50, y: 65, defaultRole: 'Shadow Striker', defaultDuty: 'Attack' },
    { position: 'CM', x: 76, y: 62, defaultRole: 'Mezzala', defaultDuty: 'Attack' },
    { position: 'ST', x: 35, y: 88, defaultRole: 'Pressing Forward', defaultDuty: 'Support' },
    { position: 'ST', x: 65, y: 88, defaultRole: 'Advanced Forward', defaultDuty: 'Attack' },
  ],
  '3-3-3-1': [
    { position: 'GK', x: 50, y: 6, defaultRole: 'Sweeper Keeper', defaultDuty: 'Defend' },
    { position: 'CB', x: 22, y: 24, defaultRole: 'Wide Centre-Back', defaultDuty: 'Defend' },
    { position: 'CB', x: 50, y: 21, defaultRole: 'Ball-Playing Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 78, y: 24, defaultRole: 'Wide Centre-Back', defaultDuty: 'Defend' },
    { position: 'LB', x: 14, y: 45, defaultRole: 'Inverted Wing-Back', defaultDuty: 'Support' },
    { position: 'DM', x: 50, y: 41, defaultRole: 'Half-Back', defaultDuty: 'Defend' },
    { position: 'RB', x: 86, y: 45, defaultRole: 'Inverted Wing-Back', defaultDuty: 'Support' },
    { position: 'LW', x: 14, y: 68, defaultRole: 'Winger', defaultDuty: 'Attack' },
    { position: 'AM', x: 50, y: 67, defaultRole: 'Advanced Playmaker', defaultDuty: 'Attack' },
    { position: 'RW', x: 86, y: 68, defaultRole: 'Winger', defaultDuty: 'Attack' },
    { position: 'ST', x: 50, y: 89, defaultRole: 'Pressing Forward', defaultDuty: 'Attack' },
  ],
  '4-4-1-1': [
    { position: 'GK', x: 50, y: 7, defaultRole: 'Goalkeeper', defaultDuty: 'Defend' },
    { position: 'LB', x: 12, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'CB', x: 35, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'CB', x: 65, y: 21, defaultRole: 'Central Defender', defaultDuty: 'Defend' },
    { position: 'RB', x: 88, y: 27, defaultRole: 'Full-Back', defaultDuty: 'Support' },
    { position: 'LW', x: 12, y: 56, defaultRole: 'Winger', defaultDuty: 'Support' },
    { position: 'CM', x: 36, y: 49, defaultRole: 'Ball-Winning Midfielder', defaultDuty: 'Defend' },
    { position: 'CM', x: 64, y: 49, defaultRole: 'Box-to-Box Midfielder', defaultDuty: 'Support' },
    { position: 'RW', x: 88, y: 56, defaultRole: 'Winger', defaultDuty: 'Support' },
    { position: 'AM', x: 50, y: 70, defaultRole: 'Shadow Striker', defaultDuty: 'Attack' },
    { position: 'ST', x: 50, y: 88, defaultRole: 'Target Forward', defaultDuty: 'Support' },
  ],
};

export type FormationGroupKey = '4_BACK' | '3_BACK' | '5_BACK';

export const FORMATION_GROUPS: Array<{
  key: FormationGroupKey;
  labelId: string;
  labelEn: string;
  formations: FormationId[];
}> = [
  {
    key: '4_BACK',
    labelId: '4 Bek',
    labelEn: 'Back 4',
    formations: [
      '4-3-3',
      '4-2-3-1',
      '4-4-2',
      '4-1-4-1',
      '4-2-2-2',
      '4-3-2-1',
      '4-4-2 Diamond',
      '4-2-4',
      '4-1-2-1-2 Narrow',
      '4-3-1-2',
      '4-5-1',
      '4-1-3-2',
      '4-4-1-1',
    ],
  },
  {
    key: '3_BACK',
    labelId: '3 Bek',
    labelEn: 'Back 3',
    formations: ['3-5-2', '3-4-2-1', '3-2-4-1', '3-4-3', '3-1-4-2', '3-4-1-2', '3-3-3-1'],
  },
  {
    key: '5_BACK',
    labelId: '5 Bek',
    labelEn: 'Back 5',
    formations: ['5-3-2', '5-2-3', '5-4-1'],
  },
];

export const ALL_FORMATION_IDS: FormationId[] = FORMATION_GROUPS.flatMap((g) => g.formations);

export function getFormationGroupKey(formation: FormationId): FormationGroupKey {
  if (formation.startsWith('5-')) return '5_BACK';
  if (formation.startsWith('3-')) return '3_BACK';
  return '4_BACK';
}

export const ROLES_BY_POSITION: Record<Position, PlayerRole[]> = {
  GK: ['Goalkeeper', 'Sweeper Keeper'],
  LB: ['Full-Back', 'Inverted Full-Back', 'Wing-Back', 'Inverted Wing-Back', 'Complete Wing-Back'],
  RB: ['Full-Back', 'Inverted Full-Back', 'Wing-Back', 'Inverted Wing-Back', 'Complete Wing-Back'],
  CB: ['Central Defender', 'Ball-Playing Defender', 'Libero', 'Wide Centre-Back', 'No-Nonsense Centre-Back'],
  DM: ['Anchor Man', 'Deep-Lying Playmaker', 'Ball-Winning Midfielder', 'Regista', 'Segundo Volante', 'Half-Back'],
  CM: [
    'Central Midfielder',
    'Box-to-Box Midfielder',
    'Deep-Lying Playmaker',
    'Mezzala',
    'Ball-Winning Midfielder',
    'Carrilero',
    'Advanced Playmaker',
  ],
  AM: ['Advanced Playmaker', 'Shadow Striker', 'Enganche', 'Trequartista'],
  LW: ['Winger', 'Inside Forward', 'Inverted Winger', 'Wide Playmaker', 'Raumdeuter', 'Wide Target Forward'],
  RW: ['Winger', 'Inside Forward', 'Inverted Winger', 'Wide Playmaker', 'Raumdeuter', 'Wide Target Forward'],
  ST: [
    'Advanced Forward',
    'Last Shoulder',
    'Pressing Forward',
    'Deep-Lying Forward',
    'Target Forward',
    'Complete Forward',
    'False Nine',
    'Poacher',
  ],
};

export interface RoleBehaviorMeta {
  attackYShift: number;
  attackXInward: number; // positive = tuck inside, negative = stay wide
  defendYShift: number;
  pressBonus: number;
  shootBonus: number;
  passRiskBonus: number;
  keyAttributes: Array<keyof PlayerAttributes>;
  descId: string;
  descEn: string;
}

export const ROLE_BEHAVIOR: Record<PlayerRole, RoleBehaviorMeta> = {
  Goalkeeper: {
    attackYShift: 2,
    attackXInward: 0,
    defendYShift: 0,
    pressBonus: -0.5,
    shootBonus: -1,
    passRiskBonus: -0.2,
    keyAttributes: ['reflexes', 'handling', 'aerial', 'positioning'],
    descId: 'Menjaga garis gawang dengan distribusi bola aman dan fokus penyelamatan.',
    descEn: 'Holds the goal line with safe distribution and shot-stopping focus.',
  },
  'Sweeper Keeper': {
    attackYShift: 9,
    attackXInward: 0,
    defendYShift: 4,
    pressBonus: 0.1,
    shootBonus: -1,
    passRiskBonus: 0.25,
    keyAttributes: ['reflexes', 'distribution', 'composure', 'decisions'],
    descId: 'Aktif maju memotong umpan terobosan dan memulai build-up dari bawah.',
    descEn: 'Rushes out to sweep through-balls and initiate build-up from the back.',
  },
  'Central Defender': {
    attackYShift: 4,
    attackXInward: 0,
    defendYShift: -2,
    pressBonus: 0,
    shootBonus: -0.6,
    passRiskBonus: -0.25,
    keyAttributes: ['tackling', 'positioning', 'strength', 'decisions'],
    descId: 'Fokus menjaga kedalaman pertahanan, duel udara, dan menutup ruang tembak.',
    descEn: 'Prioritizes defensive solidity, aerial duels, and blocking lanes.',
  },
  'Ball-Playing Defender': {
    attackYShift: 9,
    attackXInward: 2,
    defendYShift: -1,
    pressBonus: 0.05,
    shootBonus: -0.5,
    passRiskBonus: 0.35,
    keyAttributes: ['passing', 'composure', 'tackling', 'vision'],
    descId: 'Membawa bola ke lini tengah dan melepas umpan progresif membelah garis.',
    descEn: 'Steps into midfield and plays line-breaking progressive passes.',
  },
  Libero: {
    attackYShift: 18,
    attackXInward: 0,
    defendYShift: -3,
    pressBonus: 0.1,
    shootBonus: 0.05,
    passRiskBonus: 0.45,
    keyAttributes: ['passing', 'vision', 'dribbling', 'positioning'],
    descId: 'Bek tengah modern yang maju ke lini gelandang bertahan saat menguasai bola menciptakan overload.',
    descEn: 'Modern center-back stepping into midfield in possession to create numerical overloads.',
  },
  'Wide Centre-Back': {
    attackYShift: 13,
    attackXInward: -10,
    defendYShift: -1,
    pressBonus: 0.12,
    shootBonus: -0.2,
    passRiskBonus: 0.2,
    keyAttributes: ['pace', 'tackling', 'crossing', 'stamina'],
    descId: 'Bek tengah sisi luar yang bergerak melebar membantu serangan dan mengirim umpan silang awal.',
    descEn: 'Outer center-back drifting wide in possession to support flanks and deliver early crosses.',
  },
  'No-Nonsense Centre-Back': {
    attackYShift: 1,
    attackXInward: 0,
    defendYShift: -5,
    pressBonus: 0.15,
    shootBonus: -0.8,
    passRiskBonus: -0.45,
    keyAttributes: ['tackling', 'strength', 'positioning', 'determination'],
    descId: 'Menghindari risiko build-up; menyapu bola jauh langsung saat tertekan.',
    descEn: 'Eliminates build-up risk; clears danger directly and dominates physical duels.',
  },
  'Full-Back': {
    attackYShift: 10,
    attackXInward: 0,
    defendYShift: -2,
    pressBonus: 0.1,
    shootBonus: -0.3,
    passRiskBonus: 0.05,
    keyAttributes: ['tackling', 'positioning', 'stamina', 'crossing'],
    descId: 'Seimbang membantu bertahan dan mendukung serangan sayap secara selektif.',
    descEn: 'Balanced wide defender supporting attacks selectively while protecting the flank.',
  },
  'Inverted Full-Back': {
    attackYShift: 2,
    attackXInward: 14,
    defendYShift: -3,
    pressBonus: 0.12,
    shootBonus: -0.5,
    passRiskBonus: 0.18,
    keyAttributes: ['positioning', 'tackling', 'passing', 'strength'],
    descId: 'Merapat ke dalam membentuk 3 bek sejajar saat build-up untuk mengamankan serangan balik (ala Pep/Arteta).',
    descEn: 'Tucks inside to form a back three in build-up, providing rest-defense cover while the opposite flank pushes high.',
  },
  'Wing-Back': {
    attackYShift: 22,
    attackXInward: -6,
    defendYShift: 0,
    pressBonus: 0.2,
    shootBonus: 0,
    passRiskBonus: 0.2,
    keyAttributes: ['pace', 'stamina', 'crossing', 'dribbling'],
    descId: 'Melakukan overlap tinggi hingga garis akhir untuk melepas umpan silang berbahaya.',
    descEn: 'Overlaps aggressively to the byline to deliver incisive crosses.',
  },
  'Inverted Wing-Back': {
    attackYShift: 15,
    attackXInward: 18,
    defendYShift: 0,
    pressBonus: 0.15,
    shootBonus: 0.05,
    passRiskBonus: 0.3,
    keyAttributes: ['passing', 'decisions', 'tackling', 'workRate'],
    descId: 'Masuk ke ruang gelandang tengah saat menguasai bola membentuk poros tambahan.',
    descEn: 'Tucks into central midfield in possession to create an extra central pivot.',
  },
  'Complete Wing-Back': {
    attackYShift: 25,
    attackXInward: -4,
    defendYShift: 1,
    pressBonus: 0.25,
    shootBonus: 0.18,
    passRiskBonus: 0.35,
    keyAttributes: ['stamina', 'pace', 'dribbling', 'crossing'],
    descId: 'Kebebasan penuh di sisi lapangan: bisa overlap melebar atau menusuk ke half-space.',
    descEn: 'Full flank autonomy: surges outside to cross or cuts into half-spaces to shoot.',
  },
  'Anchor Man': {
    attackYShift: 2,
    attackXInward: 0,
    defendYShift: -6,
    pressBonus: 0.1,
    shootBonus: -0.4,
    passRiskBonus: -0.2,
    keyAttributes: ['positioning', 'tackling', 'strength', 'decisions'],
    descId: 'Menjaga ruang di depan bek tengah dan memutus serangan balik lawan secara disiplin.',
    descEn: 'Shields the backline and breaks up counter-attacks with strict positional discipline.',
  },
  'Deep-Lying Playmaker': {
    attackYShift: 6,
    attackXInward: 0,
    defendYShift: -3,
    pressBonus: 0.05,
    shootBonus: -0.1,
    passRiskBonus: 0.45,
    keyAttributes: ['passing', 'vision', 'composure', 'firstTouch'],
    descId: 'Mengatur tempo permainan dan mengalirkan umpan diagonal presisi dari kedalaman.',
    descEn: 'Dictates tempo and sprays progressive diagonal passes from deep.',
  },
  'Ball-Winning Midfielder': {
    attackYShift: 7,
    attackXInward: 0,
    defendYShift: -2,
    pressBonus: 0.48,
    shootBonus: -0.2,
    passRiskBonus: -0.1,
    keyAttributes: ['tackling', 'workRate', 'stamina', 'strength'],
    descId: 'Agresif mengejar pembawa bola dan merebut penguasaan di seluruh lini tengah.',
    descEn: 'Aggressively hunts the ball carrier and wins midfield duels.',
  },
  Regista: {
    attackYShift: 11,
    attackXInward: 2,
    defendYShift: 0,
    pressBonus: 0.08,
    shootBonus: 0.05,
    passRiskBonus: 0.6,
    keyAttributes: ['vision', 'passing', 'composure', 'offTheBall'],
    descId: 'Playmaker dinamis berisiko tinggi yang terus bergerak mencari bola dan mengirim umpan pembelah garis.',
    descEn: 'Dynamic high-risk deep playmaker constantly demanding the ball to thread killer passes.',
  },
  'Segundo Volante': {
    attackYShift: 21,
    attackXInward: 3,
    defendYShift: -4,
    pressBonus: 0.3,
    shootBonus: 0.35,
    passRiskBonus: 0.2,
    keyAttributes: ['stamina', 'offTheBall', 'longShots', 'tackling'],
    descId: 'Gelandang bertahan ofensif yang tiba-tiba menusuk terlambat dari lini kedua ke kotak penalti.',
    descEn: 'Aggressive DM making explosive late runs into the penalty box from deep.',
  },
  'Half-Back': {
    attackYShift: -3,
    attackXInward: 0,
    defendYShift: -9,
    pressBonus: 0.08,
    shootBonus: -0.5,
    passRiskBonus: -0.1,
    keyAttributes: ['positioning', 'tackling', 'passing', 'composure'],
    descId: 'Turun di antara kedua bek tengah membentuk 3 bek saat build-up agar bek sayap bebas naik.',
    descEn: 'Drops between the two center-backs during build-up forming a back three.',
  },
  'Central Midfielder': {
    attackYShift: 11,
    attackXInward: 0,
    defendYShift: -2,
    pressBonus: 0.15,
    shootBonus: 0.05,
    passRiskBonus: 0.15,
    keyAttributes: ['passing', 'decisions', 'workRate', 'firstTouch'],
    descId: 'Penghubung serba bisa antara lini pertahanan dan lini depan.',
    descEn: 'Versatile connector linking defense and attack.',
  },
  'Box-to-Box Midfielder': {
    attackYShift: 18,
    attackXInward: 0,
    defendYShift: -5,
    pressBonus: 0.3,
    shootBonus: 0.2,
    passRiskBonus: 0.15,
    keyAttributes: ['stamina', 'workRate', 'passing', 'offTheBall'],
    descId: 'Menjelajah kedua kotak penalti dengan stamina dan etos kerja tanpa lelah.',
    descEn: 'Covers both penalty boxes with relentless energy.',
  },
  Mezzala: {
    attackYShift: 19,
    attackXInward: -11,
    defendYShift: 1,
    pressBonus: 0.2,
    shootBonus: 0.25,
    passRiskBonus: 0.3,
    keyAttributes: ['offTheBall', 'dribbling', 'passing', 'acceleration'],
    descId: 'Bergerak ke half-space melebar untuk membongkar blok pertahanan rapat lawan.',
    descEn: 'Drifts into wide half-spaces to overload and unlock compact defenses.',
  },
  Carrilero: {
    attackYShift: 9,
    attackXInward: -9,
    defendYShift: -3,
    pressBonus: 0.25,
    shootBonus: -0.05,
    passRiskBonus: 0.1,
    keyAttributes: ['workRate', 'stamina', 'positioning', 'passing'],
    descId: 'Gelandang penutup sisi lateral yang mengamankan ruang saat bek sayap maju overlap.',
    descEn: 'Lateral shuttler covering flank channels behind overlapping full-backs.',
  },
  'Advanced Playmaker': {
    attackYShift: 14,
    attackXInward: 4,
    defendYShift: 4,
    pressBonus: 0.1,
    shootBonus: 0.15,
    passRiskBonus: 0.5,
    keyAttributes: ['vision', 'passing', 'firstTouch', 'decisions'],
    descId: 'Mencari celah antarlini untuk melepas umpan kunci mematikan ke penyerang.',
    descEn: 'Operates between the lines to thread killer passes into forwards.',
  },
  'Shadow Striker': {
    attackYShift: 22,
    attackXInward: 5,
    defendYShift: 3,
    pressBonus: 0.3,
    shootBonus: 0.45,
    passRiskBonus: 0.1,
    keyAttributes: ['offTheBall', 'finishing', 'acceleration', 'composure'],
    descId: 'Menusuk agresif ke kotak penalti memanfaatkan ruang di belakang striker utama.',
    descEn: 'Surges late into the penalty area to exploit space behind the striker.',
  },
  Enganche: {
    attackYShift: 8,
    attackXInward: 6,
    defendYShift: 6,
    pressBonus: -0.1,
    shootBonus: 0.1,
    passRiskBonus: 0.62,
    keyAttributes: ['vision', 'passing', 'firstTouch', 'composure'],
    descId: 'Playmaker statis sebagai poros kreativitas di depan kotak penalti, membagi bola ke semua pelari.',
    descEn: 'Stationary creative hook at the edge of the box feeding runners with pinpoint passes.',
  },
  Trequartista: {
    attackYShift: 16,
    attackXInward: 3,
    defendYShift: 8,
    pressBonus: -0.15,
    shootBonus: 0.35,
    passRiskBonus: 0.55,
    keyAttributes: ['dribbling', 'vision', 'offTheBall', 'agility'],
    descId: 'Bebas berkeliaran mencari ruang kosong tanpa beban bertahan, mengombinasi dribel dan umpan kunci.',
    descEn: 'Free-roaming creator with minimal defensive duty, drifting into pockets to create or finish.',
  },
  Winger: {
    attackYShift: 16,
    attackXInward: -8,
    defendYShift: -4,
    pressBonus: 0.15,
    shootBonus: 0.1,
    passRiskBonus: 0.2,
    keyAttributes: ['pace', 'crossing', 'dribbling', 'acceleration'],
    descId: 'Menjaga lebar lapangan, melewati bek sayap lawan, dan mengirim umpan silang.',
    descEn: 'Hugs the touchline, beats full-backs, and delivers crosses.',
  },
  'Inside Forward': {
    attackYShift: 18,
    attackXInward: 18,
    defendYShift: 2,
    pressBonus: 0.2,
    shootBonus: 0.45,
    passRiskBonus: 0.15,
    keyAttributes: ['finishing', 'dribbling', 'acceleration', 'offTheBall'],
    descId: 'Memotong diagonal ke dalam kotak penalti untuk menembak langsung ke gawang.',
    descEn: 'Cuts diagonally inside into high-value shooting lanes.',
  },
  'Inverted Winger': {
    attackYShift: 15,
    attackXInward: 14,
    defendYShift: -1,
    pressBonus: 0.2,
    shootBonus: 0.2,
    passRiskBonus: 0.35,
    keyAttributes: ['dribbling', 'passing', 'vision', 'agility'],
    descId: 'Masuk ke half-space untuk mencipta peluang dan membuka koridor overlap bek sayap.',
    descEn: 'Cuts into half-spaces to create chances and open space for overlapping wing-backs.',
  },
  'Wide Playmaker': {
    attackYShift: 12,
    attackXInward: 16,
    defendYShift: 0,
    pressBonus: 0.1,
    shootBonus: 0.12,
    passRiskBonus: 0.55,
    keyAttributes: ['vision', 'passing', 'firstTouch', 'decisions'],
    descId: 'Pemain sayap pengatur ritme yang masuk ke kantong half-space untuk mendikte tempo dan melepas umpan terobosan.',
    descEn: 'Wide tempo-setter drifting into central half-spaces to dictate possession and thread killer passes.',
  },
  Raumdeuter: {
    attackYShift: 23,
    attackXInward: 16,
    defendYShift: 4,
    pressBonus: 0.1,
    shootBonus: 0.5,
    passRiskBonus: 0.1,
    keyAttributes: ['offTheBall', 'decisions', 'finishing', 'composure'],
    descId: 'Penafsir ruang yang menghilang dari pengawalan lalu muncul tiba-tiba di tiang jauh.',
    descEn: 'Space interpreter ghosting off markers to crash the far post for clinical finishes.',
  },
  'Wide Target Forward': {
    attackYShift: 14,
    attackXInward: -4,
    defendYShift: -1,
    pressBonus: 0.1,
    shootBonus: 0.3,
    passRiskBonus: 0.15,
    keyAttributes: ['strength', 'finishing', 'offTheBall', 'firstTouch'],
    descId: 'Penyerang sayap berfisik kuat yang mengungguli bek sayap lawan dalam duel udara tiang jauh.',
    descEn: 'Physical wide forward bullying smaller full-backs in aerial duels and knock-downs.',
  },
  'Advanced Forward': {
    attackYShift: 14,
    attackXInward: 0,
    defendYShift: 8,
    pressBonus: 0.2,
    shootBonus: 0.5,
    passRiskBonus: 0.05,
    keyAttributes: ['finishing', 'pace', 'offTheBall', 'composure'],
    descId: 'Memimpin lini depan, mengejar umpan terobosan, dan menjadi eksekutor utama.',
    descEn: 'Spearheads the line, attacks channels, and finishes chances.',
  },
  'Pressing Forward': {
    attackYShift: 12,
    attackXInward: 0,
    defendYShift: 2,
    pressBonus: 0.55,
    shootBonus: 0.35,
    passRiskBonus: 0.05,
    keyAttributes: ['workRate', 'stamina', 'acceleration', 'determination'],
    descId: 'Menekan bek tengah dan kiper lawan tanpa henti untuk memaksa kesalahan build-up.',
    descEn: 'Relentlessly presses center-backs and goalkeeper to force turnovers.',
  },
  'Deep-Lying Forward': {
    attackYShift: 4,
    attackXInward: 0,
    defendYShift: 4,
    pressBonus: 0.15,
    shootBonus: 0.2,
    passRiskBonus: 0.35,
    keyAttributes: ['passing', 'firstTouch', 'decisions', 'strength'],
    descId: 'Turun menjemput bola, menahan bek lawan, dan menghubungkan gelandang ke penyerang sayap.',
    descEn: 'Drops deep to link play and bring wide runners into attack.',
  },
  'Target Forward': {
    attackYShift: 9,
    attackXInward: 0,
    defendYShift: 7,
    pressBonus: 0.05,
    shootBonus: 0.4,
    passRiskBonus: 0.1,
    keyAttributes: ['strength', 'finishing', 'firstTouch', 'composure'],
    descId: 'Menjadi titik pantul duel udara dan menahan umpan panjang di sepertiga akhir.',
    descEn: 'Acts as aerial focal point and holds up direct balls in the final third.',
  },
  'Complete Forward': {
    attackYShift: 14,
    attackXInward: 0,
    defendYShift: 5,
    pressBonus: 0.25,
    shootBonus: 0.48,
    passRiskBonus: 0.3,
    keyAttributes: ['finishing', 'dribbling', 'strength', 'offTheBall'],
    descId: 'Penyerang serba bisa: mampu menjemput bola, melewati bek, membuka ruang, sekaligus menuntaskan peluang.',
    descEn: 'All-action striker combining link-up play, dribbling, aerial threat, and lethal finishing.',
  },
  'False Nine': {
    attackYShift: -3,
    attackXInward: 0,
    defendYShift: 3,
    pressBonus: 0.15,
    shootBonus: 0.2,
    passRiskBonus: 0.5,
    keyAttributes: ['passing', 'vision', 'dribbling', 'firstTouch'],
    descId: 'Turun jauh ke zona gelandang serang memancing bek tengah keluar, membuka ruang tusukan gelandang & sayap.',
    descEn: 'Drops deep into midfield pulling CBs out of shape so CMs & Inside Forwards surge into space.',
  },
  'Last Shoulder': {
    attackYShift: 20,
    attackXInward: 0,
    defendYShift: 12,
    pressBonus: 0.08,
    shootBonus: 0.56,
    passRiskBonus: -0.05,
    keyAttributes: ['pace', 'offTheBall', 'acceleration', 'finishing'],
    descId: 'Menempel bahu bek terakhir untuk menusuk ruang di belakang garis pertahanan tinggi dengan kecepatan.',
    descEn: 'Pins the last defender to burst behind high defensive lines with off-ball timing and pace.',
  },
  Poacher: {
    attackYShift: 18,
    attackXInward: 0,
    defendYShift: 11,
    pressBonus: -0.05,
    shootBonus: 0.62,
    passRiskBonus: -0.2,
    keyAttributes: ['finishing', 'offTheBall', 'composure', 'acceleration'],
    descId: 'Menempel bahu bek terakhir di batas offside, fokus penuh menyambar bola di dalam kotak penalti.',
    descEn: 'Plays strictly on the shoulder of the last defender, living for clinical box finishes.',
  },
};

export function getPositionCategory(pos: Position): 'GK' | 'DEF' | 'MID' | 'FWD' {
  if (pos === 'GK') return 'GK';
  if (pos === 'LB' || pos === 'CB' || pos === 'RB') return 'DEF';
  if (pos === 'DM' || pos === 'CM' || pos === 'AM') return 'MID';
  return 'FWD';
}

export function getPositionSuitability(playerPos: Position, secondary: Position[], slotPos: Position): number {
  if (playerPos === slotPos) return 1.0;
  if (secondary.includes(slotPos)) return 0.9;
  if (getPositionCategory(playerPos) === getPositionCategory(slotPos)) return 0.78;
  if (slotPos === 'GK' || playerPos === 'GK') return 0.25;
  return 0.55;
}

export function calculateRoleFit(
  player: Player,
  role: PlayerRole,
  slotPos: Position,
): {
  score: number; // 0..100
  keyAttrs: Array<{ key: keyof PlayerAttributes; value: number }>;
} {
  const meta = ROLE_BEHAVIOR[role] ?? ROLE_BEHAVIOR['Central Midfielder'];
  const keyAttrs = meta.keyAttributes.map((key) => ({
    key,
    value: player.attributes[key] ?? 10,
  }));
  const avgAttr = keyAttrs.reduce((acc, item) => acc + item.value, 0) / Math.max(1, keyAttrs.length);
  const posSuit = getPositionSuitability(player.position, player.secondaryPositions, slotPos);
  // Map 1..20 average attribute (typical Liga 1 range 9..17) onto realistic 40..99 suitability score
  const attrNorm = Math.max(0.25, Math.min(1, (avgAttr - 4) / 14.5));
  const rawScore = Math.round((attrNorm * 0.72 + posSuit * 0.28) * 100);
  return {
    score: Math.max(25, Math.min(99, rawScore)),
    keyAttrs,
  };
}

export function normalizeTactics(tactics: TacticsConfig): TacticsConfig {
  return {
    ...tactics,
    teamInstructions: {
      ...DEFAULT_TEAM_INSTRUCTIONS,
      ...(tactics.teamInstructions ?? {}),
    },
    slots: (tactics.slots ?? []).map((slot) => ({
      ...slot,
      instructions: {
        ...DEFAULT_PLAYER_INSTRUCTIONS,
        ...(slot.instructions ?? {}),
      },
      phaseCoords: slot.phaseCoords ? { ...slot.phaseCoords } : undefined,
    })),
  };
}

export interface TacticalFormationMarkerPoint {
  leftPct: number;
  topPct: number;
  depthFromOwnGoalPct: number;
  widthPct: number;
}

/**
 * Projects tactical slot coordinates (slot.x: 0..100 width, slot.y: 0=own goal .. 100=attack)
 * onto a full-pitch Matchday formation diagram (home vs away) without Y-axis inversion,
 * preserving formation line structure and preventing marker/label overlap.
 */
export function resolveTacticalFormationLayout(
  slots: ReadonlyArray<{ position: Position; x: number; y: number }>,
  side: 'home' | 'away',
  orientation: 'horizontal' | 'vertical' = 'horizontal',
): TacticalFormationMarkerPoint[] {
  const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const isHome = side === 'home';

  const points: TacticalFormationMarkerPoint[] = slots.map((slot) => {
    const safeY = Number.isFinite(slot.y) ? clampNum(slot.y, 0, 100) : 50;
    const safeX = Number.isFinite(slot.x) ? clampNum(slot.x, 0, 100) : 50;

    // Preserve exact GK box placement; map outfield tactical depth (18..92) cleanly
    // into the team's own half (13.5% .. 45% of full pitch length).
    const depthRatio = clampNum((safeY - 18) / (92 - 18), 0, 1);
    const depthFromOwnGoalPct =
      slot.position === 'GK' ? 5.8 : 13.5 + depthRatio * 31.5;

    // Keep markers comfortably inside touchlines (10% .. 90%) and mirror away team flanks.
    const rawWidthPct = 10 + (safeX / 100) * 80;
    const widthPct = isHome ? rawWidthPct : 100 - rawWidthPct;

    if (orientation === 'vertical') {
      return {
        leftPct: widthPct,
        topPct: isHome ? 100 - depthFromOwnGoalPct : depthFromOwnGoalPct,
        depthFromOwnGoalPct,
        widthPct,
      };
    }

    return {
      leftPct: isHome ? depthFromOwnGoalPct : 100 - depthFromOwnGoalPct,
      topPct: widthPct,
      depthFromOwnGoalPct,
      widthPct,
    };
  });

  // Deterministic lightweight pairwise separation to prevent overlapping shirts/badges/names
  // while keeping every player strictly inside their own half and touchlines.
  const minHorizGap = orientation === 'horizontal' ? 7.6 : 15.0;
  const minVertGap = orientation === 'horizontal' ? 14.5 : 8.2;

  for (let iter = 0; iter < 5; iter++) {
    for (let i = 0; i < points.length; i++) {
      if (slots[i]?.position === 'GK') continue;
      for (let j = i + 1; j < points.length; j++) {
        if (slots[j]?.position === 'GK') continue;
        const a = points[i];
        const b = points[j];
        const dx = b.leftPct - a.leftPct;
        const dy = b.topPct - a.topPct;
        const nx = dx / minHorizGap;
        const ny = dy / minVertGap;
        const ellDist = Math.hypot(nx, ny);
        if (ellDist < 1.0) {
          const pushScale = (1.0 - ellDist) * 0.52;
          const pushX = (Math.abs(dx) < 0.01 ? 0.2 : Math.sign(dx)) * minHorizGap * pushScale * (Math.abs(nx) >= Math.abs(ny) ? 0.85 : 0.35);
          const pushY = (Math.abs(dy) < 0.01 ? 0.2 : Math.sign(dy)) * minVertGap * pushScale * (Math.abs(ny) >= Math.abs(nx) ? 0.85 : 0.35);
          a.leftPct -= pushX;
          b.leftPct += pushX;
          a.topPct -= pushY;
          b.topPct += pushY;
        }
      }
    }

    // Re-clamp strictly inside own half & safe margins
    for (let i = 0; i < points.length; i++) {
      if (slots[i]?.position === 'GK') continue;
      if (orientation === 'vertical') {
        points[i].leftPct = clampNum(points[i].leftPct, 9.5, 90.5);
        points[i].topPct = isHome
          ? clampNum(points[i].topPct, 54.5, 89.0)
          : clampNum(points[i].topPct, 11.0, 45.5);
      } else {
        points[i].topPct = clampNum(points[i].topPct, 9.5, 90.5);
        points[i].leftPct = isHome
          ? clampNum(points[i].leftPct, 11.0, 45.5)
          : clampNum(points[i].leftPct, 54.5, 89.0);
      }
    }
  }

  return points;
}

