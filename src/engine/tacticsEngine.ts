import {
  CareerState,
  Club,
  ClubDnaId,
  ClubSetPieceTakers,
  CornerSwingPreference,
  CustomTacticalProfile,
  FormationId,
  MatchPlayerRating,
  MatchRecord,
  MatchTeamStats,
  OppositionInstructionRule,
  OppositionInstructionsMap,
  Player,
  PlayerAttributes,
  PlayerDuty,
  PlayerRole,
  PlayerTacticalSlot,
  Position,
  TacticSlotConfig,
  TacticalDrillFocusId,
  TacticalFamiliarityBreakdown,
  TacticalHistoryChangeLog,
  TacticalHistoryState,
  TacticalPhaseKey,
  TacticalProfileCategory,
  TacticalTrainingPlan,
  TacticsConfig,
  TeamInstructions,
} from '../types/game';
import {
  DEFAULT_PLAYER_INSTRUCTIONS,
  DEFAULT_TEAM_INSTRUCTIONS,
  FORMATIONS,
  ROLES_BY_POSITION,
  ROLE_BEHAVIOR,
  TACTICAL_PRESETS,
  getPositionSuitability,
  normalizeTactics,
} from '../data/formations';
import { computeClubStaffBonuses } from './staffEngine';
import {
  applyPhilosophyRolesToSlots,
  getPhilosophyById,
  TACTICAL_PHILOSOPHIES,
  TacticalPhilosophy,
} from '../data/philosophies';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

// ============================================================================
// Consolidated from playerRoleIntelligence.ts
// ============================================================================

export type RoleRiskLevel = 'LOW' | 'MODERATE' | 'HIGH';
export type RoleStaminaDemand = 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTREME';

export interface RoleIntelligenceProfile {
  role: PlayerRole;
  category: 'GK' | 'CB' | 'FB_WB' | 'DM' | 'CM' | 'AM' | 'WINGER' | 'ST';
  primaryAttributes: Array<{ key: keyof PlayerAttributes; weight: number }>;
  secondaryAttributes: Array<{ key: keyof PlayerAttributes; weight: number }>;
  movementId: string;
  movementEn: string;
  responsibilitiesId: string[];
  responsibilitiesEn: string[];
  risksId: string;
  risksEn: string;
  riskLevel: RoleRiskLevel;
  staminaDemand: RoleStaminaDemand;
  situationalBehavior: {
    whenLeadingId: string;
    whenLeadingEn: string;
    whenTrailingId: string;
    whenTrailingEn: string;
    whenFatiguedId: string;
    whenFatiguedEn: string;
  };
  idealTeamStyle: {
    prefersHighLine?: boolean;
    prefersPlayOutFromBack?: boolean;
    prefersHighPress?: boolean;
    prefersDirect?: boolean;
    prefersWide?: boolean;
    prefersNarrow?: boolean;
  };
}

export interface PlayerRoleEvaluation {
  role: PlayerRole;
  overallSuitability: number; // 0..100 strict composite score
  attributeFit: number; // 0..100
  positionFit: number; // 0..100
  roleFamiliarity: number; // 0..100
  tacticalSynergy: number; // 0..100 compatibility with current TeamInstructions
  staminaSustainability: number; // 0..100 sustainability given player stamina & fitness
  tacticalIQ: number; // 0..100
  verdict: 'NATURAL_ELITE' | 'STRONG_FIT' | 'WORKABLE' | 'RISKY_MISMATCH' | 'UNSUITED';
  verdictLabelId: string;
  verdictLabelEn: string;
  keyGaps: Array<{ attr: keyof PlayerAttributes; value: number; required: number }>;
  warningsId: string[];
  warningsEn: string[];
  synergiesId: string[];
  synergiesEn: string[];
  matchEffectivenessMultiplier: number; // 0.68..1.14 actual Match Engine impact
}



function inferCategory(role: PlayerRole): RoleIntelligenceProfile['category'] {
  if (role === 'Goalkeeper' || role === 'Sweeper Keeper') return 'GK';
  if (
    role === 'Central Defender' ||
    role === 'Ball-Playing Defender' ||
    role === 'Libero' ||
    role === 'Wide Centre-Back' ||
    role === 'No-Nonsense Centre-Back'
  ) {
    return 'CB';
  }
  if (
    role === 'Full-Back' ||
    role === 'Inverted Full-Back' ||
    role === 'Wing-Back' ||
    role === 'Inverted Wing-Back' ||
    role === 'Complete Wing-Back'
  ) {
    return 'FB_WB';
  }
  if (
    role === 'Anchor Man' ||
    role === 'Deep-Lying Playmaker' ||
    role === 'Ball-Winning Midfielder' ||
    role === 'Regista' ||
    role === 'Segundo Volante' ||
    role === 'Half-Back'
  ) {
    return 'DM';
  }
  if (
    role === 'Central Midfielder' ||
    role === 'Box-to-Box Midfielder' ||
    role === 'Mezzala' ||
    role === 'Carrilero'
  ) {
    return 'CM';
  }
  if (
    role === 'Advanced Playmaker' ||
    role === 'Shadow Striker' ||
    role === 'Enganche' ||
    role === 'Trequartista'
  ) {
    return 'AM';
  }
  if (
    role === 'Winger' ||
    role === 'Inside Forward' ||
    role === 'Inverted Winger' ||
    role === 'Wide Playmaker' ||
    role === 'Raumdeuter' ||
    role === 'Wide Target Forward'
  ) {
    return 'WINGER';
  }
  return 'ST';
}

const ROLE_OVERRIDES: Partial<
  Record<
    PlayerRole,
    Partial<
      Pick<
        RoleIntelligenceProfile,
        | 'riskLevel'
        | 'staminaDemand'
        | 'risksId'
        | 'risksEn'
        | 'movementId'
        | 'movementEn'
        | 'responsibilitiesId'
        | 'responsibilitiesEn'
        | 'idealTeamStyle'
      >
    >
  >
> = {
  'Sweeper Keeper': {
    riskLevel: 'HIGH',
    staminaDemand: 'LOW',
    movementId: 'Berdiri tinggi di tepi kotak penalti untuk menyapu umpan terobosan & jadi opsi +1 saat build-up.',
    movementEn: 'Holds a high starting position to sweep balls in behind and act as the +1 option in build-up.',
    risksId: 'Kesalahan umpan pendek atau timing keluar gawang berisiko gol langsung ke gawang kosong.',
    risksEn: 'Misplaced short passes or mistimed rushes leave an open goal on turnovers.',
    idealTeamStyle: { prefersHighLine: true, prefersPlayOutFromBack: true },
  },
  'Last Shoulder': {
    riskLevel: 'MODERATE',
    staminaDemand: 'HIGH',
    movementId: 'Menempel bahu bek terakhir untuk menusuk ruang di belakang garis pertahanan tinggi.',
    movementEn: 'Stays pinned on the last defender to attack space behind high defensive lines.',
    risksId: 'Ruang gerak menyempit (-20%) saat menghadapi Low Block rapat; risiko offside bergantung pada Off the Ball & Anticipation.',
    risksEn: 'Space shrinks (-20%) against deep Low Blocks; offside timing relies on Off the Ball & Anticipation.',
    idealTeamStyle: { prefersDirect: true },
  },
  'Ball-Playing Defender': {
    riskLevel: 'MODERATE',
    staminaDemand: 'MEDIUM',
    movementId: 'Melangkah membawa bola melewati garis tekan pertama lalu melepas umpan vertikal pemecah blok.',
    movementEn: 'Steps out with the ball past the first press line to thread line-breaking vertical passes.',
    risksId: 'Jika composure/passing lemah, pressing lawan mudah memaksa turnover berbahaya di zona merah.',
    risksEn: 'Weak composure or passing invites deadly high turnovers when pressed.',
    idealTeamStyle: { prefersPlayOutFromBack: true, prefersHighLine: true },
  },
  Libero: {
    riskLevel: 'HIGH',
    staminaDemand: 'HIGH',
    movementId: 'Naik dari jantung 3 bek menjadi gelandang bertahan tambahan saat menguasai bola.',
    movementEn: 'Steps out of a back three into central midfield in possession to create central overloads.',
    risksId: 'Meninggalkan celah besar di jantung pertahanan jika tim kehilangan bola saat transisi cepat.',
    risksEn: 'Leaves the central defensive corridor exposed if possession is lost in transition.',
    idealTeamStyle: { prefersPlayOutFromBack: true, prefersHighLine: true },
  },
  'Inverted Full-Back': {
    riskLevel: 'LOW',
    staminaDemand: 'MEDIUM',
    movementId: 'Merapat ke dalam membentuk struktur 3 bek saat build-up untuk mengamankan rest-defense.',
    movementEn: 'Tucks inside to build a back-three rest-defense platform while the opposite flank pushes up.',
    risksId: 'Minim dukungan lebar di sisi sayapnya jika winger tidak menahan garis tepi.',
    risksEn: 'Offers minimal attacking width if the winger on the same flank also cuts inside.',
    idealTeamStyle: { prefersPlayOutFromBack: true },
  },
  'Inverted Wing-Back': {
    riskLevel: 'MODERATE',
    staminaDemand: 'HIGH',
    movementId: 'Masuk ke ruang gelandang tengah membentuk double-pivot saat menyerang, kembali melebar saat bertahan.',
    movementEn: 'Inverts into central midfield as a second pivot in possession, recovering wide out of possession.',
    risksId: 'Sisi sayap belakangnya rentan dieksploitasi winger cepat lawan saat transisi bertahan.',
    risksEn: 'Wide flank behind is vulnerable to quick switches and counter-attacks during defensive transitions.',
    idealTeamStyle: { prefersPlayOutFromBack: true, prefersHighPress: true },
  },
  'Complete Wing-Back': {
    riskLevel: 'HIGH',
    staminaDemand: 'EXTREME',
    movementId: 'Menguasai seluruh koridor sayap dari kotak ke kotak, bisa overlap atau menusuk half-space.',
    movementEn: 'Owns the entire touchline box-to-box, overlapping to the byline or underlapping into half-spaces.',
    risksId: 'Beban stamina ekstrem; performa bertahan turun drastis setelah menit 70 bila stamina tidak elite.',
    risksEn: 'Extreme stamina load; defensive recovery collapses after 70 minutes without elite conditioning.',
    idealTeamStyle: { prefersWide: true, prefersHighPress: true },
  },
  'Half-Back': {
    riskLevel: 'LOW',
    staminaDemand: 'MEDIUM',
    movementId: 'Turun di antara kedua bek tengah saat build-up agar bek sayap dapat mendorong jauh ke depan.',
    movementEn: 'Drops between center-backs in build-up (salida lavolpiana), freeing both full-backs high.',
    risksId: 'Mengurangi satu badan di lini tengah atas bila gelandang tengah tidak aktif menjemput bola.',
    risksEn: 'Removes a body from central midfield if #8s fail to show between the lines.',
    idealTeamStyle: { prefersPlayOutFromBack: true },
  },
  Regista: {
    riskLevel: 'HIGH',
    staminaDemand: 'MEDIUM',
    movementId: 'Bergerak dinamis di kedalaman meminta bola terus-menerus dan mengarahkan tempo secara vertikal.',
    movementEn: 'Roams deep zones constantly demanding possession to launch vertical progressive passes.',
    risksId: 'Bukan perisai defensif murni; membutuhkan pendamping gelandang pekerja keras untuk menutup ruang.',
    risksEn: 'Not a pure defensive shield; requires high work-rate midfield partners to cover counter lanes.',
    idealTeamStyle: { prefersPlayOutFromBack: true, prefersHighPress: true },
  },
  'Segundo Volante': {
    riskLevel: 'MODERATE',
    staminaDemand: 'EXTREME',
    movementId: 'Bertahan di poros ganda namun meledak melakukan tusukan terlambat ke kotak penalti lawan.',
    movementEn: 'Defends inside a double pivot yet explodes with late blind-side runs into the penalty box.',
    risksId: 'Sering terlambat kembali jika serangan patah di sepertiga akhir; menguras stamina cepat.',
    risksEn: 'Can be caught high up on turnovers; drains stamina rapidly in high-tempo matches.',
    idealTeamStyle: { prefersHighPress: true },
  },
  'Box-to-Box Midfielder': {
    riskLevel: 'MODERATE',
    staminaDemand: 'EXTREME',
    movementId: 'Menghubungkan fase build-up, pressing lini tengah, hingga hadir sebagai pelari kedua di kotak penalti.',
    movementEn: 'Connects deep build-up, midfield pressing, and late box arrivals across both halves.',
    risksId: 'Jika etos kerja & stamina sedang, efektivitas turun tajam di babak kedua.',
    risksEn: 'Without elite stamina and work rate, output drops sharply in the second half.',
    idealTeamStyle: { prefersHighPress: true },
  },
  Mezzala: {
    riskLevel: 'MODERATE',
    staminaDemand: 'HIGH',
    movementId: 'Bergerak melebar ke koridor half-space untuk menciptakan overload segitiga bersama winger & bek sayap.',
    movementEn: 'Drifts into wide half-spaces to form passing triangles and overloads with wide players.',
    risksId: 'Meninggalkan ruang tengah lebih tipis saat tim kehilangan penguasaan bola.',
    risksEn: 'Leaves the central midfield spine thinner upon defensive transition.',
    idealTeamStyle: { prefersPlayOutFromBack: true },
  },
  'Shadow Striker': {
    riskLevel: 'MODERATE',
    staminaDemand: 'HIGH',
    movementId: 'Menyusup agresif melewati striker utama untuk menyerang ruang belakang bek tengah.',
    movementEn: 'Surges aggressively beyond the striker to attack gaps behind center-backs.',
    risksId: 'Kurang terlibat dalam sirkulasi awal; bisa terisolasi jika tim kesulitan progresi dari belakang.',
    risksEn: 'Limited build-up involvement; can become isolated when progression stalls.',
    idealTeamStyle: { prefersHighPress: true },
  },
  'Inside Forward': {
    riskLevel: 'MODERATE',
    staminaDemand: 'HIGH',
    movementId: 'Memotong diagonal dari sayap ke half-space & kotak penalti untuk menembak dengan kaki dominan.',
    movementEn: 'Cuts diagonally from the touchline into half-spaces and high-xG shooting zones.',
    risksId: 'Menyempitkan lebar serangan jika tidak dipasangkan dengan bek sayap yang melakukan overlap.',
    risksEn: 'Narrows attacking width unless paired with an overlapping full-back or wing-back.',
    idealTeamStyle: { prefersHighPress: true },
  },
  Raumdeuter: {
    riskLevel: 'HIGH',
    staminaDemand: 'MEDIUM',
    movementId: 'Lepas dari penjagaan zona lalu muncul tiba-tiba di tiang jauh atau kantong kosong kotak penalti.',
    movementEn: 'Ghosts off markers to arrive unmarked at the far post or blind-side pockets.',
    risksId: 'Kontribusi bertahan sangat minim dan tak efektif jika atribut offTheBall & decisions rendah.',
    risksEn: 'Minimal defensive tracking and ineffective without high off-the-ball intelligence.',
    idealTeamStyle: {},
  },
  'False Nine': {
    riskLevel: 'HIGH',
    staminaDemand: 'HIGH',
    movementId: 'Turun jauh ke lini tengah untuk menciptakan keunggulan jumlah dan menarik bek tengah lawan keluar.',
    movementEn: 'Drops deep into midfield to create central overloads and drag center-backs out of position.',
    risksId: 'Kotak penalti bisa kosong jika winger/AM tidak agresif menusuk menggantikan posisi ujung tombak.',
    risksEn: 'Penalty box empties out unless wide forwards or attacking midfielders attack the vacated space.',
    idealTeamStyle: { prefersPlayOutFromBack: true, prefersNarrow: true },
  },
  'Pressing Forward': {
    riskLevel: 'MODERATE',
    staminaDemand: 'EXTREME',
    movementId: 'Memimpin perangkap pressing ke bek tengah dan kiper lawan serta mengejar setiap bola kedua.',
    movementEn: 'Leads the pressing trap onto center-backs and goalkeeper while contesting every loose ball.',
    risksId: 'Kelelahan tinggi dapat menurunkan ketajaman penyelesaian akhir di menit-menit krusial.',
    risksEn: 'Heavy pressing fatigue erodes late-game finishing composure.',
    idealTeamStyle: { prefersHighPress: true, prefersHighLine: true },
  },
  Poacher: {
    riskLevel: 'MODERATE',
    staminaDemand: 'LOW',
    movementId: 'Berdiri di bahu bek terakhir siap memotong umpan silang atau terobosan di kotak penalti.',
    movementEn: 'Plays on the last defender shoulder waiting for cutbacks, crosses, or through-balls.',
    risksId: 'Nyaris tidak membantu build-up maupun pressing; rawan terisolasi dalam blok rendah.',
    risksEn: 'Minimal build-up or pressing contribution; easily isolated when service dries up.',
    idealTeamStyle: { prefersDirect: true },
  },
};

export function getRoleIntelligenceProfile(role: PlayerRole): RoleIntelligenceProfile {
  const base = ROLE_BEHAVIOR[role] ?? ROLE_BEHAVIOR['Central Midfielder'];
  const cat = inferCategory(role);
  const ov = ROLE_OVERRIDES[role] ?? {};

  const primaryAttributes = base.keyAttributes.map((key, idx) => ({
    key,
    weight: idx === 0 ? 0.32 : idx === 1 ? 0.27 : idx === 2 ? 0.23 : 0.18,
  }));

  const secondaryMap: Record<RoleIntelligenceProfile['category'], Array<keyof PlayerAttributes>> = {
    GK: ['composure', 'decisions', 'positioning'],
    CB: ['composure', 'decisions', 'acceleration'],
    FB_WB: ['decisions', 'workRate', 'positioning'],
    DM: ['decisions', 'composure', 'stamina'],
    CM: ['decisions', 'firstTouch', 'composure'],
    AM: ['composure', 'offTheBall', 'acceleration'],
    WINGER: ['stamina', 'decisions', 'firstTouch'],
    ST: ['decisions', 'firstTouch', 'acceleration'],
  };

  const secondaryAttributes = secondaryMap[cat]
    .filter((k) => !base.keyAttributes.includes(k))
    .slice(0, 3)
    .map((key) => ({ key, weight: 0.34 }));

  const defaultStamina: RoleStaminaDemand =
    base.pressBonus >= 0.35 || base.attackYShift >= 20
      ? 'HIGH'
      : base.attackYShift <= 5 && cat === 'GK'
      ? 'LOW'
      : 'MEDIUM';

  const defaultRisk: RoleRiskLevel =
    base.passRiskBonus >= 0.4 || base.attackYShift >= 20
      ? 'HIGH'
      : base.passRiskBonus >= 0.18
      ? 'MODERATE'
      : 'LOW';

  const responsibilitiesId = ov.responsibilitiesId ?? [
    base.descId,
    base.pressBonus >= 0.25
      ? 'Memicu tekanan aktif begitu bola memasuki zona pemicu.'
      : 'Menjaga kerapatan posisi & menutup jalur umpan lawan.',
    base.passRiskBonus >= 0.3
      ? 'Memecah garis pertahanan lewat umpan progresif berisiko terukur.'
      : 'Menjaga sirkulasi aman dan keseimbangan struktur tim.',
  ];

  const responsibilitiesEn = ov.responsibilitiesEn ?? [
    base.descEn,
    base.pressBonus >= 0.25
      ? 'Triggers active pressing as soon as the ball enters pressing traps.'
      : 'Maintains positional discipline and screens opposition passing lanes.',
    base.passRiskBonus >= 0.3
      ? 'Breaks defensive lines via progressive, higher-risk distribution.'
      : 'Preserves safe circulation and structural balance.',
  ];

  return {
    role,
    category: cat,
    primaryAttributes,
    secondaryAttributes,
    movementId: ov.movementId ?? base.descId,
    movementEn: ov.movementEn ?? base.descEn,
    responsibilitiesId,
    responsibilitiesEn,
    risksId:
      ov.risksId ??
      (defaultRisk === 'HIGH'
        ? 'Membutuhkan disiplin atribut tinggi; kesalahan keputusan berdampak langsung pada struktur ruang tim.'
        : 'Risiko struktural terukur bila selaras dengan instruksi tim dan stamina terjaga.'),
    risksEn:
      ov.risksEn ??
      (defaultRisk === 'HIGH'
        ? 'Demands strong key attributes; poor decisions directly expose structural space.'
        : 'Managed structural risk when aligned with team instructions and fitness.'),
    riskLevel: ov.riskLevel ?? defaultRisk,
    staminaDemand: ov.staminaDemand ?? defaultStamina,
    situationalBehavior: {
      whenLeadingId:
        cat === 'GK' || cat === 'CB' || cat === 'DM'
          ? 'Lebih konservatif menjaga kedalaman & memprioritaskan keamanan ruang.'
          : 'Menahan tempo progresi dan memilih umpan aman daripada spekulasi.',
      whenLeadingEn:
        cat === 'GK' || cat === 'CB' || cat === 'DM'
          ? 'Holds deeper defensive shape and prioritizes spatial security.'
          : 'Manages tempo and favors secure ball retention over risky vertical passes.',
      whenTrailingId:
        cat === 'GK'
          ? 'Mempercepat distribusi langsung ke transisi serangan.'
          : 'Mendorong posisi lebih vertikal untuk menambah kepadatan di sepertiga akhir.',
      whenTrailingEn:
        cat === 'GK'
          ? 'Accelerates distribution into quick attacking transitions.'
          : 'Pushes higher vertically to increase final-third presence and overload.',
      whenFatiguedId:
        (ov.staminaDemand ?? defaultStamina) === 'EXTREME' || (ov.staminaDemand ?? defaultStamina) === 'HIGH'
          ? 'Kecepatan pemulihan posisi & intensitas pressing menurun nyata saat kondisi < 65%.'
          : 'Menghemat sprint eksplosif dan mengandalkan antisipasi posisi.',
      whenFatiguedEn:
        (ov.staminaDemand ?? defaultStamina) === 'EXTREME' || (ov.staminaDemand ?? defaultStamina) === 'HIGH'
          ? 'Recovery speed and pressing intensity drop noticeably below 65% condition.'
          : 'Conserves explosive sprints and relies on positional anticipation.',
    },
    idealTeamStyle: ov.idealTeamStyle ?? {},
  };
}

/**
 * Computes a player's tactical intelligence (0..100) from mental attributes.
 */
export function computePlayerTacticalIQ(player: Player): number {
  const a = player?.attributes;
  if (!a) return 60;
  const weighted =
    (a.decisions ?? 10) * 0.28 +
    (a.positioning ?? 10) * 0.24 +
    (a.vision ?? 10) * 0.2 +
    (a.offTheBall ?? 10) * 0.14 +
    (a.composure ?? 10) * 0.14;
  return clamp(Math.round(((weighted - 3) / 16) * 100), 22, 99);
}

/**
 * Computes baseline or learned role familiarity (0..100) for a player in a specific role.
 * Never makes players automatically master every role!
 */
export function getPlayerRoleFamiliarity(player: Player, role: PlayerRole): number {
  const stored = player.roleFamiliarity?.[role];
  if (typeof stored === 'number' && !Number.isNaN(stored)) {
    return clamp(Math.round(stored), 10, 100);
  }
  const natRoles = ROLES_BY_POSITION[player.position] ?? [];
  const secRoles = player.secondaryPositions.flatMap((pos) => ROLES_BY_POSITION[pos] ?? []);
  const profile = getRoleIntelligenceProfile(role);

  const primaryAvg =
    profile.primaryAttributes.reduce((sum, item) => sum + (player.attributes[item.key] ?? 10) * item.weight, 0);

  let base = 28;
  if (natRoles.includes(role)) {
    // Primary position roles start between 52 and 84 depending on natural attribute alignment
    base = 50 + Math.round((primaryAvg - 8) * 3.1);
  } else if (secRoles.includes(role)) {
    base = 38 + Math.round((primaryAvg - 8) * 2.4);
  } else {
    // Out-of-position roles start genuinely low (15..42)
    base = 18 + Math.round((primaryAvg - 9) * 1.8);
  }

  // Experience & chemistry modestly boost natural roles
  const chemBonus = natRoles.includes(role) ? Math.min(10, Math.floor((player.chemistryMatches ?? 0) * 0.6)) : 0;
  return clamp(base + chemBonus, 14, 92);
}

/**
 * Deep Player Role Intelligence evaluation incorporating attributes, strict position fit,
 * role familiarity, tactical instruction synergy, stamina sustainability, and real risks.
 */
export function evaluatePlayerRoleIntelligence(
  player: Player,
  role: PlayerRole,
  slotPos: Position,
  teamInstructions?: Partial<TeamInstructions>,
  liveStaminaPct?: number,
): PlayerRoleEvaluation {
  const ti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...(teamInstructions ?? {}) };
  const profile = getRoleIntelligenceProfile(role);
  const tacticalIQ = computePlayerTacticalIQ(player);

  // 1. Strict Position Suitability (0..100)
  const rawPosSuit = getPositionSuitability(player.position, player.secondaryPositions, slotPos);
  const positionFit = Math.round(rawPosSuit * 100);

  // 2. Weighted Primary + Secondary Attribute Fit (with strict gap penalties!)
  const primaryWeighted = profile.primaryAttributes.reduce(
    (sum, item) => sum + (player.attributes[item.key] ?? 8) * item.weight,
    0,
  );
  const secondaryWeighted =
    profile.secondaryAttributes.length > 0
      ? profile.secondaryAttributes.reduce((sum, item) => sum + (player.attributes[item.key] ?? 8), 0) /
        profile.secondaryAttributes.length
      : primaryWeighted;

  const combinedAttr = primaryWeighted * 0.78 + secondaryWeighted * 0.22;
  // Realistic 1..20 scale mapping: 16 => ~92, 12 => ~64, 8 => ~36, 5 => ~16
  let attributeFit = clamp(Math.round(((combinedAttr - 3.2) / 14.2) * 100), 12, 99);

  // Identify critical attribute gaps (players cannot cheat specialized roles)
  const keyGaps: Array<{ attr: keyof PlayerAttributes; value: number; required: number }> = [];
  const minThreshold = profile.riskLevel === 'HIGH' ? 12 : 10;
  for (const item of profile.primaryAttributes) {
    const val = player.attributes[item.key] ?? 8;
    if (val < minThreshold) {
      keyGaps.push({ attr: item.key, value: val, required: minThreshold });
      attributeFit -= (minThreshold - val) * 3;
    }
  }
  attributeFit = clamp(attributeFit, 10, 99);

  // 3. Role Familiarity (0..100)
  const roleFamiliarity = getPlayerRoleFamiliarity(player, role);

  // 4. Tactical Instruction Compatibility / Synergy (0..100)
  let tacticalSynergy = 76;
  const warningsId: string[] = [];
  const warningsEn: string[] = [];
  const synergiesId: string[] = [];
  const synergiesEn: string[] = [];

  if (profile.idealTeamStyle.prefersPlayOutFromBack) {
    if (ti.playOutFromBack || ti.buildUpStructure !== 'DirectSkip') {
      tacticalSynergy += 10;
      synergiesId.push('Selaras dengan instruksi build-up terstruktur dari belakang.');
      synergiesEn.push('Aligned with structured build-up from the back.');
    } else {
      tacticalSynergy -= 14;
      warningsId.push('Peran build-up ini kurang terpakai karena tim bermain bola panjang langsung.');
      warningsEn.push('This build-up role is under-utilized under direct/skip build-up instructions.');
    }
  }

  if (profile.idealTeamStyle.prefersHighLine) {
    if (ti.defensiveLine === 'High') {
      tacticalSynergy += 9;
      synergiesId.push('Optimal menopang garis pertahanan tinggi.');
      synergiesEn.push('Optimal support for a high defensive line.');
    } else if (ti.defensiveLine === 'Low') {
      tacticalSynergy -= 10;
      warningsId.push('Garis rendah membatasi fungsi proaktif peran ini.');
      warningsEn.push('Low defensive line restricts the proactive strengths of this role.');
    }
  }

  if (profile.idealTeamStyle.prefersHighPress) {
    if (ti.pressing === 'High' || ti.pressing === 'Urgent' || ti.counterPress) {
      tacticalSynergy += 8;
      synergiesId.push('Cocok dengan intensitas pressing & counter-press tim.');
      synergiesEn.push('Strong fit for aggressive pressing and counter-pressing.');
    } else if (ti.pressing === 'Low') {
      tacticalSynergy -= 8;
    }
  }

  if (role === 'Inside Forward' && ti.width === 'Narrow' && !ti.overlapFlanks) {
    tacticalSynergy -= 12;
    warningsId.push('Inside Forward dalam formasi sempit tanpa overlap berisiko membuat ruang tengah padat.');
    warningsEn.push('Inside Forward in a narrow shape without overlaps crowds the central lanes.');
  }

  if (role === 'Target Forward' && ti.directness === 'Shorter' && ti.workBallIntoBox) {
    tacticalSynergy -= 11;
    warningsId.push('Target Forward kurang optimal jika tim menghindari umpan silang & bola langsung.');
    warningsEn.push('Target Forward loses aerial value when team insists on short passes into the box.');
  }

  if ((role === 'False Nine' || role === 'Deep-Lying Forward') && ti.directness === 'Shorter') {
    tacticalSynergy += 9;
    synergiesId.push('Ideal sebagai penghubung kombinasi umpan pendek & pelari lini kedua.');
    synergiesEn.push('Ideal link-up hub for short combinations and second-line runners.');
  }

  if (role === 'Ball-Playing Defender' || role === 'Libero' || role === 'Sweeper Keeper') {
    if (player.attributes.composure <= 10 || player.attributes.passing <= 10) {
      warningsId.push('Risiko turnover fatal: ketenangan/umpan pemain di bawah standar peran build-up.');
      warningsEn.push('High turnover risk: player composure/passing is below build-up role standards.');
    }
  }

  tacticalSynergy = clamp(tacticalSynergy, 35, 99);

  // 5. Stamina & Condition Sustainability (0..100)
  const effectiveCondition = liveStaminaPct ?? player.fitness;
  const demandPenalty =
    profile.staminaDemand === 'EXTREME'
      ? 24
      : profile.staminaDemand === 'HIGH'
      ? 14
      : profile.staminaDemand === 'MEDIUM'
      ? 6
      : 0;
  const pressExtraLoad = ti.pressing === 'Urgent' ? 10 : ti.pressing === 'High' ? 5 : 0;
  const staminaBase = Math.round(((player.attributes.stamina + player.attributes.workRate * 0.6) / 32) * 100);
  const staminaSustainability = clamp(
    Math.round(staminaBase * 0.55 + effectiveCondition * 0.55 - demandPenalty - pressExtraLoad),
    20,
    99,
  );

  if (staminaSustainability < 52) {
    warningsId.push('Beban stamina peran tinggi; performa berisiko anjlok setelah menit 65.');
    warningsEn.push('Heavy role stamina load; output likely drops sharply after 65 minutes.');
  }

  if (positionFit < 65) {
    warningsId.push(`Bermain di luar posisi alami (${player.position} → ${slotPos}) mengurangi konsistensi posisi.`);
    warningsEn.push(`Playing out of natural position (${player.position} → ${slotPos}) hurts positioning reliability.`);
  }

  if (roleFamiliarity < 45) {
    warningsId.push(`Familiaritas peran rendah (${roleFamiliarity}%) — butuh latihan taktik & menit bermain.`);
    warningsEn.push(`Low role familiarity (${roleFamiliarity}%) — requires tactical drills and match minutes.`);
  }

  // Strict Composite Suitability: Position gate + Attributes + Role Familiarity + Synergy + Stamina
  let overallSuitability = Math.round(
    attributeFit * 0.42 +
      positionFit * 0.24 +
      roleFamiliarity * 0.16 +
      tacticalSynergy * 0.1 +
      staminaSustainability * 0.08,
  );

  // Hard cap when playing severely out of position (e.g., outfield at GK or ST at CB)
  if (rawPosSuit <= 0.3) overallSuitability = Math.min(overallSuitability, 34);
  else if (rawPosSuit <= 0.58) overallSuitability = Math.min(overallSuitability, 62);

  overallSuitability = clamp(overallSuitability, 15, 99);

  let verdict: PlayerRoleEvaluation['verdict'] = 'WORKABLE';
  let verdictLabelId = 'Cukup Cocok';
  let verdictLabelEn = 'Workable Fit';

  if (overallSuitability >= 82) {
    verdict = 'NATURAL_ELITE';
    verdictLabelId = 'Sangat Ideal';
    verdictLabelEn = 'Natural Elite';
  } else if (overallSuitability >= 70) {
    verdict = 'STRONG_FIT';
    verdictLabelId = 'Cocok Kuat';
    verdictLabelEn = 'Strong Fit';
  } else if (overallSuitability >= 56) {
    verdict = 'WORKABLE';
    verdictLabelId = 'Dapat Dijalankan';
    verdictLabelEn = 'Workable';
  } else if (overallSuitability >= 42) {
    verdict = 'RISKY_MISMATCH';
    verdictLabelId = 'Berisiko (Mismatch)';
    verdictLabelEn = 'Risky Mismatch';
  } else {
    verdict = 'UNSUITED';
    verdictLabelId = 'Tidak Cocok';
    verdictLabelEn = 'Unsuited';
  }

  // Match Engine Effectiveness Multiplier (real in-match consequence!)
  const matchEffectivenessMultiplier = clamp(
    0.7 + (overallSuitability / 100) * 0.42 + (tacticalIQ - 60) * 0.0008,
    0.68,
    1.14,
  );

  return {
    role,
    overallSuitability,
    attributeFit,
    positionFit,
    roleFamiliarity,
    tacticalSynergy,
    staminaSustainability,
    tacticalIQ,
    verdict,
    verdictLabelId,
    verdictLabelEn,
    keyGaps,
    warningsId: warningsId.slice(0, 4),
    warningsEn: warningsEn.slice(0, 4),
    synergiesId: synergiesId.slice(0, 3),
    synergiesEn: synergiesEn.slice(0, 3),
    matchEffectivenessMultiplier,
  };
}

/**
 * Recommends the top 3 best-fitting roles for a player in a given slot position & team instruction set.
 */
export function rankBestRolesForPlayer(
  player: Player,
  slotPos: Position,
  teamInstructions?: Partial<TeamInstructions>,
): PlayerRoleEvaluation[] {
  const candidates = ROLES_BY_POSITION[slotPos] ?? ['Central Midfielder'];
  return candidates
    .map((role) => evaluatePlayerRoleIntelligence(player, role, slotPos, teamInstructions))
    .sort((a, b) => b.overallSuitability - a.overallSuitability);
}

/**
 * Returns stamina drain factor per role for the Match Engine.
 */
export function getRoleStaminaDrainMultiplier(role: PlayerRole, duty: PlayerDuty): number {
  const profile = getRoleIntelligenceProfile(role);
  const base =
    profile.staminaDemand === 'EXTREME'
      ? 1.18
      : profile.staminaDemand === 'HIGH'
      ? 1.1
      : profile.staminaDemand === 'MEDIUM'
      ? 1.0
      : 0.88;
  const dutyMod = duty === 'Attack' ? 1.05 : duty === 'Defend' ? 0.96 : 1.0;
  return base * dutyMod;
}

// ============================================================================
// Consolidated from tacticsOverhaulEngine.ts
// ============================================================================

// ============================================================================
// 1. 3-SLOT TACTICAL SYSTEM (UTAMA / RENCANA B / SITUASIONAL)
// ============================================================================

export function buildBlueprintFromSlots(slots: PlayerTacticalSlot[]): TacticSlotConfig['roleBlueprint'] {
  return slots.map((s) => ({
    position: s.position,
    role: s.role,
    duty: s.duty,
    instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS, ...(s.instructions ?? {}) },
  }));
}

export function buildBlueprintFromFormation(formation: FormationId): TacticSlotConfig['roleBlueprint'] {
  const tmpl = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  return tmpl.map((s) => ({
    position: s.position,
    role: s.defaultRole,
    duty: s.defaultDuty,
    instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
  }));
}

export function ensureTacticSlots(club: Club): {
  tacticSlots: TacticSlotConfig[];
  activeTacticSlot: 0 | 1 | 2;
} {
  const existing = club.tacticSlots;
  const activeIdx: 0 | 1 | 2 =
    club.activeTacticSlot === 1 || club.activeTacticSlot === 2 ? club.activeTacticSlot : 0;

  if (existing && existing.length === 3) {
    return {
      tacticSlots: existing,
      activeTacticSlot: activeIdx,
    };
  }

  const baseTactics = club.tactics;
  const slot0: TacticSlotConfig = {
    slotId: 0,
    labelId: 'Utama',
    labelEn: 'Primary',
    formation: baseTactics.formation,
    teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS, ...baseTactics.teamInstructions },
    roleBlueprint: buildBlueprintFromSlots(baseTactics.slots),
    familiarity: Math.max(40, Math.min(100, baseTactics.familiarity ?? 76)),
    activePhilosophyId: baseTactics.activePhilosophyId,
  };

  // Complementary Plan B: compact counter / defensive lock
  const planBFormation: FormationId =
    baseTactics.formation === '5-3-2' ? '4-2-3-1' : '5-3-2';
  const lowBlockPreset = TACTICAL_PRESETS.find((p) => p.id === 'vertical_counter') ?? TACTICAL_PRESETS[0];
  const slot1: TacticSlotConfig = {
    slotId: 1,
    labelId: 'Rencana B',
    labelEn: 'Plan B',
    formation: planBFormation,
    teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS, ...lowBlockPreset.instructions },
    roleBlueprint: buildBlueprintFromFormation(planBFormation),
    familiarity: Math.max(35, Math.min(82, Math.round((baseTactics.familiarity ?? 72) * 0.78))),
  };

  // Complementary Plan C: aggressive chase-goal / modern overload
  const planCFormation: FormationId =
    baseTactics.formation === '3-2-4-1' ? '4-2-2-2' : '3-2-4-1';
  const pressPreset = TACTICAL_PRESETS.find((p) => p.id === 'gegenpress') ?? TACTICAL_PRESETS[0];
  const slot2: TacticSlotConfig = {
    slotId: 2,
    labelId: 'Situasional',
    labelEn: 'Situational',
    formation: planCFormation,
    teamInstructions: {
      ...DEFAULT_TEAM_INSTRUCTIONS,
      ...pressPreset.instructions,
      mentality: 'Attacking',
    },
    roleBlueprint: buildBlueprintFromFormation(planCFormation),
    familiarity: Math.max(30, Math.min(76, Math.round((baseTactics.familiarity ?? 70) * 0.68))),
  };

  return {
    tacticSlots: [slot0, slot1, slot2],
    activeTacticSlot: 0,
  };
}

/**
 * Syncs edits made to club.tactics back into the currently active slot (0, 1, or 2).
 */
export function syncActiveTacticsToSlots(
  club: Club,
  updatedTactics: TacticsConfig,
): {
  tacticSlots: TacticSlotConfig[];
  activeTacticSlot: 0 | 1 | 2;
} {
  const { tacticSlots, activeTacticSlot } = ensureTacticSlots(club);
  const nextSlots = tacticSlots.map((slot, idx) => {
    if (idx !== activeTacticSlot) return slot;
    return {
      ...slot,
      formation: updatedTactics.formation,
      teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS, ...updatedTactics.teamInstructions },
      roleBlueprint: buildBlueprintFromSlots(updatedTactics.slots),
      familiarity: updatedTactics.familiarity,
      activePhilosophyId: updatedTactics.activePhilosophyId,
    };
  });
  return { tacticSlots: nextSlots, activeTacticSlot };
}

/**
 * Switches active tactical slot while intelligently preserving the CURRENT 11 players on the pitch
 * (crucial for live Matchday Plan B/C switches without losing active substitutions!).
 */
export function applyTacticSlotToLineup(
  currentTactics: TacticsConfig,
  targetSlot: TacticSlotConfig,
  players: Record<string, Player>,
): TacticsConfig {
  const templates = FORMATIONS[targetSlot.formation] ?? FORMATIONS['4-3-3'];
  const currentPlayerIds = currentTactics.slots
    .map((s) => s.playerId)
    .filter((id): id is string => Boolean(id && players[id]));

  const remaining = [...currentPlayerIds];
  const assignedIds: Array<string | null> = new Array(templates.length).fill(null);

  // Assign GK first
  const gkIdx = templates.findIndex((t) => t.position === 'GK');
  if (gkIdx >= 0) {
    const gkPlayerIdx = remaining.findIndex((id) => players[id]?.position === 'GK');
    if (gkPlayerIdx >= 0) {
      assignedIds[gkIdx] = remaining.splice(gkPlayerIdx, 1)[0];
    }
  }

  // Greedily assign best positional fit for remaining 10 outfield slots
  for (let i = 0; i < templates.length; i++) {
    if (assignedIds[i]) continue;
    const pos = templates[i].position;
    let bestIdx = -1;
    let bestScore = -1;
    for (let j = 0; j < remaining.length; j++) {
      const p = players[remaining[j]];
      if (!p) continue;
      const suit = getPositionSuitability(p.position, p.secondaryPositions, pos);
      const score = suit * 100 + p.ca * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0) {
      assignedIds[i] = remaining.splice(bestIdx, 1)[0];
    }
  }

  const nextSlots: PlayerTacticalSlot[] = templates.map((tmpl, idx) => {
    const bp = targetSlot.roleBlueprint[idx];
    return {
      slotIndex: idx,
      position: tmpl.position,
      x: tmpl.x,
      y: tmpl.y,
      playerId: assignedIds[idx] ?? null,
      role: bp?.role ?? tmpl.defaultRole,
      duty: bp?.duty ?? tmpl.defaultDuty,
      instructions: {
        ...DEFAULT_PLAYER_INSTRUCTIONS,
        ...(bp?.instructions ?? {}),
      },
    };
  });

  return {
    formation: targetSlot.formation,
    slots: nextSlots,
    benchIds: [...currentTactics.benchIds],
    teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS, ...targetSlot.teamInstructions },
    familiarity: targetSlot.familiarity,
    activePhilosophyId: targetSlot.activePhilosophyId,
  };
}

// ============================================================================
// 2. IN-POSSESSION / OUT-OF-POSSESSION SHAPE SOLVER & TACTICAL ANALYZER
// ============================================================================

export type TacticalPhaseView =
  | 'BASE'
  | 'IN_POSSESSION'
  | 'OUT_OF_POSSESSION'
  | 'ATTACKING_TRANSITION'
  | 'DEFENSIVE_TRANSITION';

export interface PhaseSlotPosition {
  slotIndex: number;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  dx: number;
  dy: number;
  isCustomOverride?: boolean;
}



export function computePhasePositions(
  tactics: TacticsConfig,
  phase: TacticalPhaseView,
): PhaseSlotPosition[] {
  const ti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...tactics.teamInstructions };

  return tactics.slots.map((slot) => {
    const baseX = slot.x;
    const baseY = slot.y;
    if (phase === 'BASE') {
      return { slotIndex: slot.slotIndex, x: baseX, y: baseY, baseX, baseY, dx: 0, dy: 0 };
    }

    // Honor custom manager free-dragged coordinates for the selected phase!
    const customOverride = slot.phaseCoords?.[phase as TacticalPhaseKey];
    if (customOverride) {
      const cx = clamp(Math.round(customOverride.x), 6, 94);
      const cy = clamp(Math.round(customOverride.y), 5, 95);
      return {
        slotIndex: slot.slotIndex,
        x: cx,
        y: cy,
        baseX,
        baseY,
        dx: cx - baseX,
        dy: cy - baseY,
        isCustomOverride: true,
      };
    }

    const meta = ROLE_BEHAVIOR[slot.role] ?? ROLE_BEHAVIOR['Central Midfielder'];
    const sideSign = baseX < 46 ? 1 : baseX > 54 ? -1 : 0; // +1 = left side moving right(inward)
    const dutyOffsetY =
      slot.duty === 'Attack' ? 6 : slot.duty === 'Defend' ? -5 : 1;

    if (phase === 'IN_POSSESSION') {
      if (slot.position === 'GK') {
        const gkY = slot.role === 'Sweeper Keeper' ? baseY + 7 : baseY + 2;
        return { slotIndex: slot.slotIndex, x: baseX, y: clamp(gkY, 5, 22), baseX, baseY, dx: 0, dy: gkY - baseY };
      }

      const widthMult = ti.width === 'Wide' ? 1.18 : ti.width === 'Narrow' ? 0.82 : 1.0;
      const mentalityY =
        ti.mentality === 'Attacking'
          ? 7
          : ti.mentality === 'Positive'
          ? 4
          : ti.mentality === 'Defensive'
          ? -4
          : ti.mentality === 'Very Defensive'
          ? -7
          : 0;

      let xShift = sideSign * (meta.attackXInward * 0.72);
      let yShift = meta.attackYShift * 0.62 + dutyOffsetY + mentalityY;

      // Build-Up Structure transformation
      if (ti.buildUpStructure === 'BackThree') {
        if (slot.position === 'DM' && slot.role !== 'Segundo Volante') {
          yShift -= 10;
        } else if ((slot.position === 'LB' || slot.position === 'RB') && slot.duty === 'Defend') {
          xShift += sideSign * 14;
          yShift -= 4;
        } else if (slot.position === 'CB') {
          xShift -= sideSign * 4;
        }
      } else if (ti.buildUpStructure === 'DirectSkip') {
        if (slot.position === 'ST' || slot.position === 'LW' || slot.position === 'RW') {
          yShift += 6;
        }
      }

      if (slot.role === 'Inverted Full-Back') {
        xShift = sideSign * 16;
        yShift = -3;
      } else if (slot.role === 'Half-Back') {
        yShift = -14;
      } else if (slot.role === 'Libero') {
        yShift = 18;
      } else if (slot.role === 'Inverted Wing-Back') {
        xShift = sideSign * 22;
        yShift = 16;
      } else if (slot.role === 'False Nine') {
        yShift = -12;
      }

      if (slot.instructions?.stayWider) xShift -= sideSign * 8;
      if (slot.instructions?.cutInside) xShift += sideSign * 10;
      if (slot.instructions?.getFurtherForward) yShift += 6;
      if (slot.instructions?.holdPosition) yShift -= 6;
      if (ti.overlapFlanks && (slot.position === 'LB' || slot.position === 'RB')) {
        yShift += 8;
        xShift -= sideSign * 4;
      }
      if (ti.underlapFlanks && (slot.position === 'CM' || slot.position === 'AM')) {
        yShift += 5;
      }

      const rawX = 50 + (baseX - 50) * widthMult + xShift;
      const nextX = clamp(Math.round(rawX), 8, 92);
      const nextY = clamp(Math.round(baseY + yShift), 14, 94);
      return {
        slotIndex: slot.slotIndex,
        x: nextX,
        y: nextY,
        baseX,
        baseY,
        dx: nextX - baseX,
        dy: nextY - baseY,
      };
    }

    if (phase === 'ATTACKING_TRANSITION') {
      if (slot.position === 'GK') {
        const gkY = ti.gkDistribution === 'LongToTarget' ? baseY + 5 : baseY + 2;
        return { slotIndex: slot.slotIndex, x: baseX, y: clamp(gkY, 5, 18), baseX, baseY, dx: 0, dy: gkY - baseY };
      }
      const isFast = ti.transitionBehavior === 'FastCounter' || ti.counterAttack;
      const isFront = slot.position === 'ST' || slot.position === 'LW' || slot.position === 'RW' || slot.position === 'AM';
      const isMid = slot.position === 'CM' || slot.position === 'DM';
      let yShift = isFront ? (isFast ? 14 : 7) : isMid ? (isFast ? 9 : 4) : 2;
      let xShift = isFront ? sideSign * 4 : 0;
      if (slot.duty === 'Defend') yShift -= 5;
      if (slot.duty === 'Attack') yShift += 4;
      const nextX = clamp(Math.round(baseX + xShift), 8, 92);
      const nextY = clamp(Math.round(baseY + yShift), 14, 95);
      return { slotIndex: slot.slotIndex, x: nextX, y: nextY, baseX, baseY, dx: nextX - baseX, dy: nextY - baseY };
    }

    if (phase === 'DEFENSIVE_TRANSITION') {
      if (slot.position === 'GK') {
        return { slotIndex: slot.slotIndex, x: baseX, y: clamp(baseY + 1, 5, 14), baseX, baseY, dx: 0, dy: 1 };
      }
      const isCounterPress = ti.transitionBehavior === 'CounterPressHold' || (ti.counterPress && !ti.regroup);
      const isFront = slot.position === 'ST' || slot.position === 'LW' || slot.position === 'RW' || slot.position === 'AM';
      const compactPull = isCounterPress ? 0.88 : 0.76;
      const yShift = isCounterPress
        ? isFront
          ? 4
          : 2
        : isFront
        ? -10
        : -9;
      const nextX = clamp(Math.round(50 + (baseX - 50) * compactPull), 12, 88);
      const nextY = clamp(Math.round(baseY + yShift), 14, 88);
      return { slotIndex: slot.slotIndex, x: nextX, y: nextY, baseX, baseY, dx: nextX - baseX, dy: nextY - baseY };
    }

    // OUT_OF_POSSESSION
    if (slot.position === 'GK') {
      const gkY = ti.defensiveLine === 'High' && slot.role === 'Sweeper Keeper' ? baseY + 4 : baseY;
      return { slotIndex: slot.slotIndex, x: baseX, y: clamp(gkY, 5, 16), baseX, baseY, dx: 0, dy: gkY - baseY };
    }

    const defLineShift = ti.defensiveLine === 'High' ? 9 : ti.defensiveLine === 'Low' ? -8 : 0;
    const engageShift = ti.lineOfEngagement === 'High' ? 9 : ti.lineOfEngagement === 'Low' ? -9 : 0;
    const isFront = slot.position === 'ST' || slot.position === 'LW' || slot.position === 'RW' || slot.position === 'AM';
    const isBack = slot.position === 'CB' || slot.position === 'LB' || slot.position === 'RB' || slot.position === 'DM';

    let compactFactor = ti.defensiveTrap === 'ForceOutside' ? 0.78 : ti.defensiveTrap === 'ForceInside' ? 0.96 : 0.85;
    if (ti.defensiveCompactness === 'Compact') compactFactor *= 0.88;
    else if (ti.defensiveCompactness === 'Wide') compactFactor *= 1.08;

    let yShift = meta.defendYShift * 0.85 + (isBack ? defLineShift : isFront ? engageShift : (defLineShift + engageShift) * 0.5);
    if (slot.duty === 'Defend') yShift -= 4;
    if (slot.duty === 'Attack') yShift += 3;
    if (ti.regroup) yShift -= 5;
    if (ti.pressing === 'Urgent') yShift += 5;

    const nextX = clamp(Math.round(50 + (baseX - 50) * compactFactor), 12, 88);
    const nextY = clamp(Math.round(baseY + yShift), 15, 86);
    return {
      slotIndex: slot.slotIndex,
      x: nextX,
      y: nextY,
      baseX,
      baseY,
      dx: nextX - baseX,
      dy: nextY - baseY,
    };
  });
}

export interface TacticalAnalysisReport {
  overallScore: number; // 0..100
  attackRating: number;
  midfieldRating: number;
  defenseRating: number;
  restDefenseCount: number; // players staying back in possession
  boxPresenceCount: number; // players attacking box/final third in possession
  corridors: Array<{
    id: 'LEFT_FLANK' | 'LEFT_HALF' | 'CENTER' | 'RIGHT_HALF' | 'RIGHT_FLANK';
    labelId: string;
    labelEn: string;
    inPossessionCount: number;
    status: 'STRONG' | 'BALANCED' | 'WEAK';
  }>;
  strengths: Array<{ id: string; en: string }>;
  weaknesses: Array<{ id: string; en: string }>;
  inPossessionShapeLabel: string;
}

export function analyzeTacticalShape(tactics: TacticsConfig): TacticalAnalysisReport {
  const inPos = computePhasePositions(tactics, 'IN_POSSESSION');
  const outPos = computePhasePositions(tactics, 'OUT_OF_POSSESSION');
  const ti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...tactics.teamInstructions };

  const outfieldIn = inPos.filter((_, i) => tactics.slots[i]?.position !== 'GK');
  const outfieldOut = outPos.filter((_, i) => tactics.slots[i]?.position !== 'GK');

  // 5 Vertical Corridors (0-20, 20-40, 40-60, 60-80, 80-100)
  const corridorDefs: Array<{
    id: 'LEFT_FLANK' | 'LEFT_HALF' | 'CENTER' | 'RIGHT_HALF' | 'RIGHT_FLANK';
    labelId: string;
    labelEn: string;
    min: number;
    max: number;
  }> = [
    { id: 'LEFT_FLANK', labelId: 'Sayap Kiri', labelEn: 'Left Flank', min: 0, max: 21 },
    { id: 'LEFT_HALF', labelId: 'Half-Space Kiri', labelEn: 'Left Half-Space', min: 21, max: 40 },
    { id: 'CENTER', labelId: 'Poros Tengah', labelEn: 'Central Zone', min: 40, max: 60 },
    { id: 'RIGHT_HALF', labelId: 'Half-Space Kanan', labelEn: 'Right Half-Space', min: 60, max: 79 },
    { id: 'RIGHT_FLANK', labelId: 'Sayap Kanan', labelEn: 'Right Flank', min: 79, max: 101 },
  ];

  const corridors = corridorDefs.map((c) => {
    const cnt = outfieldIn.filter((p) => p.x >= c.min && p.x < c.max).length;
    const status: 'STRONG' | 'BALANCED' | 'WEAK' = cnt >= 2 ? 'STRONG' : cnt === 1 ? 'BALANCED' : 'WEAK';
    return {
      id: c.id,
      labelId: c.labelId,
      labelEn: c.labelEn,
      inPossessionCount: cnt,
      status,
    };
  });

  const restDefenseCount = outfieldIn.filter((p) => p.y <= 38).length;
  const midBuildCount = outfieldIn.filter((p) => p.y > 38 && p.y <= 66).length;
  const boxPresenceCount = outfieldIn.filter((p) => p.y > 66).length;

  const inPossessionShapeLabel = `${Math.max(2, restDefenseCount)}-${Math.max(1, midBuildCount)}-${Math.max(1, boxPresenceCount)}`;

  const strengths: Array<{ id: string; en: string }> = [];
  const weaknesses: Array<{ id: string; en: string }> = [];

  // Rest defense & counter-attack vulnerability
  if (restDefenseCount >= 3 && restDefenseCount <= 4) {
    strengths.push({
      id: `Rest-defense solid (${restDefenseCount} pemain berjaga saat menyerang)`,
      en: `Solid rest-defense (${restDefenseCount} players holding back in possession)`,
    });
  } else if (restDefenseCount <= 2) {
    weaknesses.push({
      id: `Rentan serangan balik: hanya ${restDefenseCount} pemain menjaga kedalaman saat menyerang`,
      en: `Counter-attack risk: only ${restDefenseCount} players protecting rest-defense`,
    });
  }

  // Box presence & final-third overload
  if (boxPresenceCount >= 4) {
    strengths.push({
      id: `Ancaman kotak penalti tinggi (${boxPresenceCount} pelari aktif di sepertiga akhir)`,
      en: `High box presence (${boxPresenceCount} active runners in the final third)`,
    });
  } else if (boxPresenceCount <= 2) {
    weaknesses.push({
      id: 'Minim dukungan di kotak penalti — striker berisiko terisolasi',
      en: 'Low box presence — striker risks being isolated in the final third',
    });
  }

  // Half-space & flank coverage
  const weakFlanks = corridors.filter((c) => (c.id === 'LEFT_FLANK' || c.id === 'RIGHT_FLANK') && c.inPossessionCount === 0);
  const strongHalfSpaces = corridors.filter((c) => (c.id === 'LEFT_HALF' || c.id === 'RIGHT_HALF') && c.inPossessionCount >= 2);
  if (strongHalfSpaces.length >= 1) {
    strengths.push({
      id: 'Dominasi half-space modern untuk kombinasi umpan segitiga',
      en: 'Strong half-space occupation for modern passing triangles',
    });
  }
  if (weakFlanks.length > 0) {
    const namesId = weakFlanks.map((f) => f.labelId).join(' & ');
    const namesEn = weakFlanks.map((f) => f.labelEn).join(' & ');
    weaknesses.push({
      id: `Lebar serangan kosong di ${namesId} saat menguasai bola`,
      en: `Lack of width on ${namesEn} during possession`,
    });
  }

  // Line compactness out of possession
  const outYs = outfieldOut.map((p) => p.y);
  const verticalSpread = outYs.length ? Math.max(...outYs) - Math.min(...outYs) : 45;
  if (verticalSpread <= 48) {
    strengths.push({
      id: 'Blok pertahanan kompak — celah antarlini rapat dan sulit ditembus',
      en: 'Compact defensive block — tight gaps between lines out of possession',
    });
  } else if (verticalSpread >= 60) {
    weaknesses.push({
      id: 'Jarak antarlini terlalu renggang saat bertahan (rawan umpan di antara garis)',
      en: 'Stretched vertical gaps out of possession (vulnerable between the lines)',
    });
  }

  // High line vs pressing coherence
  if (ti.defensiveLine === 'High' && (ti.pressing === 'High' || ti.pressing === 'Urgent')) {
    strengths.push({
      id: 'Kohesi garis tinggi & pressing agresif efektif mencekik build-up lawan',
      en: 'Cohesive high line & aggressive press suffocates opponent build-up',
    });
  } else if (ti.defensiveLine === 'High' && ti.pressing === 'Low') {
    weaknesses.push({
      id: 'Garis pertahanan tinggi tanpa tekanan pada pembawa bola rawan umpan lambung',
      en: 'High defensive line without ball pressure invites balls in behind',
    });
  }

  // Central pivot check
  const centerHold = outfieldIn.filter((p) => p.x >= 35 && p.x <= 65 && p.y >= 32 && p.y <= 58).length;
  if (centerHold >= 2) {
    strengths.push({
      id: 'Kontrol poros tengah stabil dengan minimal 2 pengatur ritme',
      en: 'Stable central pivot with 2+ midfielders controlling build-up',
    });
  } else if (centerHold === 0) {
    weaknesses.push({
      id: 'Poros tengah kosong saat transisi — sulit progresi lewat tengah',
      en: 'Empty central pivot in build-up — vulnerable to central turnovers',
    });
  }

  const attackRating = clamp(
    Math.round(58 + boxPresenceCount * 7 + (strongHalfSpaces.length * 5) - weakFlanks.length * 6),
    42,
    98,
  );
  const midfieldRating = clamp(
    Math.round(60 + centerHold * 9 + midBuildCount * 4 - (verticalSpread > 58 ? 8 : 0)),
    42,
    98,
  );
  const defenseRating = clamp(
    Math.round(62 + (restDefenseCount >= 3 ? 12 : -10) + (verticalSpread <= 48 ? 10 : -6) + (ti.defensiveLine === 'High' && ti.pressing === 'Low' ? -10 : 4)),
    40,
    98,
  );
  const overallScore = Math.round((attackRating + midfieldRating + defenseRating) / 3);

  return {
    overallScore,
    attackRating,
    midfieldRating,
    defenseRating,
    restDefenseCount,
    boxPresenceCount,
    corridors,
    strengths: strengths.slice(0, 4),
    weaknesses: weaknesses.slice(0, 4),
    inPossessionShapeLabel,
  };
}

// ============================================================================
// 3. OPPOSITION INSTRUCTIONS (ASSISTANT AUTO-RECOMMENDER)
// ============================================================================

export const DEFAULT_OPP_RULE: OppositionInstructionRule = {
  tightMarking: false,
  triggerPress: false,
  tackling: 'Normal',
  showOntoFoot: 'None',
};

export function generateAssistantOppositionInstructions(
  opponentClub: Club | null,
  players: Record<string, Player>,
): OppositionInstructionsMap {
  const result: OppositionInstructionsMap = {};
  if (!opponentClub) {
    // Generic smart template by position
    result['ST'] = { tightMarking: true, triggerPress: false, tackling: 'Normal', showOntoFoot: 'WeakerFoot' };
    result['AM'] = { tightMarking: true, triggerPress: true, tackling: 'Hard', showOntoFoot: 'WeakerFoot' };
    result['LW'] = { tightMarking: false, triggerPress: true, tackling: 'Normal', showOntoFoot: 'WeakerFoot' };
    result['RW'] = { tightMarking: false, triggerPress: true, tackling: 'Normal', showOntoFoot: 'WeakerFoot' };
    result['DM'] = { tightMarking: false, triggerPress: true, tackling: 'Normal', showOntoFoot: 'None' };
    return result;
  }

  for (const slot of opponentClub.tactics.slots) {
    if (slot.position === 'GK' || !slot.playerId) continue;
    const p = players[slot.playerId];
    if (!p) continue;
    const rule: OppositionInstructionRule = { ...DEFAULT_OPP_RULE };

    // Star playmakers / wingers / strikers get targeted rules
    const isCreativeThreat = p.attributes.vision >= 14 || p.attributes.passing >= 14 || slot.position === 'AM';
    const isGoalThreat = p.attributes.finishing >= 14 || slot.position === 'ST';
    const isDribbler = p.attributes.dribbling >= 14 && (slot.position === 'LW' || slot.position === 'RW');
    const lowComposure = p.attributes.composure <= 11 || p.attributes.firstTouch <= 11;
    const oneFooted = p.preferredFoot !== 'Either';

    if (isGoalThreat && p.ca >= 68) {
      rule.tightMarking = true;
      if (oneFooted) rule.showOntoFoot = 'WeakerFoot';
    }
    if (isCreativeThreat && p.ca >= 66) {
      rule.triggerPress = true;
      rule.tightMarking = slot.position === 'AM';
      if (p.attributes.strength <= 11) rule.tackling = 'Hard';
    }
    if (isDribbler && p.ca >= 66) {
      rule.triggerPress = true;
      if (oneFooted) rule.showOntoFoot = 'WeakerFoot';
      if (p.attributes.agility >= 15) rule.tackling = 'EaseOff'; // avoid giving away cheap free kicks/penalties
    }
    if (lowComposure && (slot.position === 'CB' || slot.position === 'DM' || slot.position === 'LB' || slot.position === 'RB')) {
      rule.triggerPress = true; // press weak ball-playing defenders to force turnovers
    }

    if (rule.tightMarking || rule.triggerPress || rule.tackling !== 'Normal' || rule.showOntoFoot !== 'None') {
      result[p.id] = rule;
    }
  }
  return result;
}

// ============================================================================
// 4. MODERN SET-PIECE ENGINE (1-2-3 PRIORITY QUEUES, SWING & COACH OPTIMIZER)
// ============================================================================

export function getSetPieceScore(
  p: Player,
  kind: 'CORNER' | 'FREE_KICK' | 'PENALTY' | 'AERIAL' | 'EDGE_BOX' | 'STAY_BACK' | 'THROW_IN',
): number {
  const a = p.attributes;
  switch (kind) {
    case 'CORNER':
      return Math.round(((a.crossing * 1.6 + a.passing * 1.1 + a.vision * 0.7 + a.composure * 0.4) / 3.8) * 5);
    case 'FREE_KICK':
      return Math.round(((a.longShots * 1.5 + a.crossing * 1.1 + a.passing * 1.0 + a.composure * 0.8) / 4.4) * 5);
    case 'PENALTY':
      return Math.round(((a.composure * 1.5 + a.finishing * 1.3 + a.decisions * 0.7 + a.determination * 0.5) / 4.0) * 5);
    case 'AERIAL':
      return Math.round(
        ((a.strength * 1.4 + a.positioning * 1.0 + a.offTheBall * 0.8 + a.finishing * 0.6) / 3.8) * 5 +
          ((p.heightCm ?? 179) >= 186 ? 9 : (p.heightCm ?? 179) >= 181 ? 4 : -2) +
          (p.position === 'CB' || p.position === 'ST' ? 6 : 0),
      );
    case 'EDGE_BOX':
      return Math.round(((a.longShots * 1.6 + a.firstTouch * 1.0 + a.decisions * 0.9 + a.composure * 0.7) / 4.2) * 5);
    case 'STAY_BACK':
      return Math.round(((a.pace * 1.4 + a.tackling * 1.2 + a.positioning * 1.2 + a.acceleration * 0.8) / 4.6) * 5);
    case 'THROW_IN':
      return Math.round(((a.strength * 1.5 + a.stamina * 0.8 + a.crossing * 0.9 + a.decisions * 0.5) / 3.7) * 5);
  }
}

/**
 * Checks whether a player's dominant foot creates an In-Swinger or Out-Swinger from a given corner side.
 */
export function getPlayerCornerSwing(
  player: Player | undefined | null,
  side: 'LEFT' | 'RIGHT',
): 'INSWINGER' | 'OUTSWINGER' | 'EITHER' {
  if (!player) return 'EITHER';
  if (player.preferredFoot === 'Either') return 'EITHER';
  if (side === 'LEFT') {
    return player.preferredFoot === 'Right' ? 'INSWINGER' : 'OUTSWINGER';
  }
  return player.preferredFoot === 'Left' ? 'INSWINGER' : 'OUTSWINGER';
}

/**
 * Picks the highest-priority available taker from a 1-2-3 queue who is currently on the pitch.
 */
export function resolveOnPitchTaker(
  priorityQueue: string[] | undefined,
  legacyPrimaryId: string | null | undefined,
  onPitchPlayers: Player[],
  fallbackKind: 'CORNER' | 'FREE_KICK' | 'PENALTY',
): Player | undefined {
  const candidates = onPitchPlayers.filter((p) => p.position !== 'GK');
  const byId = new Map(candidates.map((p) => [p.id, p]));

  if (priorityQueue && priorityQueue.length > 0) {
    for (const id of priorityQueue) {
      const found = byId.get(id);
      if (found) return found;
    }
  }
  if (legacyPrimaryId && byId.has(legacyPrimaryId)) {
    return byId.get(legacyPrimaryId);
  }
  return [...candidates].sort((a, b) => getSetPieceScore(b, fallbackKind) - getSetPieceScore(a, fallbackKind))[0];
}

/**
 * Automatically optimizes all set-piece priority queues, corner swings, and pitch zone assignments
 * using the club's current squad & Set-Piece Coach rating.
 */
export function optimizeSetPiecesByCoach(
  club: Club,
  players: Record<string, Player>,
): ClubSetPieceTakers {
  const starterIds = new Set(
    club.tactics.slots.map((s) => s.playerId).filter((id): id is string => Boolean(id)),
  );
  const squad = Object.values(players).filter(
    (p) => p.clubId === club.id && !p.isAcademy && p.position !== 'GK',
  );
  const prioritizeStarters = (a: Player, b: Player, kind: Parameters<typeof getSetPieceScore>[1]) => {
    const sa = getSetPieceScore(a, kind) + (starterIds.has(a.id) ? 14 : 0);
    const sb = getSetPieceScore(b, kind) + (starterIds.has(b.id) ? 14 : 0);
    return sb - sa;
  };

  const cur = club.setPieceTakers;
  const leftSwing: CornerSwingPreference = cur?.cornerLeftSwing ?? 'INSWINGER';
  const rightSwing: CornerSwingPreference = cur?.cornerRightSwing ?? 'INSWINGER';

  const sortCornerForSide = (side: 'LEFT' | 'RIGHT', pref: CornerSwingPreference) =>
    [...squad].sort((a, b) => {
      const swingBonus = (p: Player) => {
        if (pref === 'MIXED') return 0;
        const actual = getPlayerCornerSwing(p, side);
        if (actual === 'EITHER' || actual === pref) return 9;
        return -4;
      };
      const sa = getSetPieceScore(a, 'CORNER') + (starterIds.has(a.id) ? 14 : 0) + swingBonus(a);
      const sb = getSetPieceScore(b, 'CORNER') + (starterIds.has(b.id) ? 14 : 0) + swingBonus(b);
      return sb - sa;
    });

  const cornerLeftRanked = sortCornerForSide('LEFT', leftSwing);
  const cornerRightRanked = sortCornerForSide('RIGHT', rightSwing);
  const fkRanked = [...squad].sort((a, b) => prioritizeStarters(a, b, 'FREE_KICK'));
  const penRanked = [...squad].sort((a, b) => prioritizeStarters(a, b, 'PENALTY'));
  const aerialRanked = [...squad].sort((a, b) => prioritizeStarters(a, b, 'AERIAL'));
  const edgeRanked = [...squad].sort((a, b) => prioritizeStarters(a, b, 'EDGE_BOX'));
  const stayBackRanked = [...squad].sort((a, b) => prioritizeStarters(a, b, 'STAY_BACK'));
  const throwRanked = [...squad].sort((a, b) => prioritizeStarters(a, b, 'THROW_IN'));

  const usedInBox = new Set<string>();
  const pickUnique = (list: Player[]) => {
    const found = list.find((p) => !usedInBox.has(p.id)) ?? list[0];
    if (found) usedInBox.add(found.id);
    return found?.id ?? null;
  };

  const cornerTargetId = pickUnique(aerialRanked);
  const nearPostPlayerId = pickUnique(aerialRanked);
  const farPostPlayerId = pickUnique(aerialRanked);
  const edgeBoxPlayerId = pickUnique(edgeRanked);
  const stayBackPlayerId = pickUnique(stayBackRanked);

  const paceOutlets = [...squad].sort(
    (a, b) =>
      b.attributes.pace + b.attributes.acceleration + (starterIds.has(b.id) ? 8 : 0) -
      (a.attributes.pace + a.attributes.acceleration + (starterIds.has(a.id) ? 8 : 0)),
  );
  const counterOutletPlayerId = paceOutlets[0]?.id ?? null;
  const shortOptionPlayerId =
    edgeRanked.find((p) => p.id !== cornerLeftRanked[0]?.id && p.id !== edgeBoxPlayerId)?.id ??
    edgeRanked[0]?.id ??
    null;

  const zonalSixYardPlayerIds = aerialRanked.slice(0, 3).map((p) => p.id);

  // Recommend routine based on squad aerial strength
  const avgTopAerial =
    aerialRanked.slice(0, 3).reduce((acc, p) => acc + getSetPieceScore(p, 'AERIAL'), 0) /
    Math.max(1, Math.min(3, aerialRanked.length));
  const bestRoutine =
    avgTopAerial >= 74
      ? 'NEAR_POST'
      : avgTopAerial >= 66
      ? 'FAR_POST'
      : 'SHORT_CORNER';

  return {
    captainId: cur?.captainId ?? null,
    viceCaptainId: cur?.viceCaptainId ?? null,
    penaltyTakerId: penRanked[0]?.id ?? null,
    freeKickTakerId: fkRanked[0]?.id ?? null,
    cornerLeftId: cornerLeftRanked[0]?.id ?? null,
    cornerRightId: cornerRightRanked[0]?.id ?? null,
    penaltyPriority: penRanked.slice(0, 3).map((p) => p.id),
    freeKickPriority: fkRanked.slice(0, 3).map((p) => p.id),
    cornerLeftPriority: cornerLeftRanked.slice(0, 3).map((p) => p.id),
    cornerRightPriority: cornerRightRanked.slice(0, 3).map((p) => p.id),
    cornerLeftSwing: leftSwing,
    cornerRightSwing: rightSwing,
    cornerRoutine: bestRoutine,
    cornerDefense: cur?.cornerDefense ?? 'MAN_MARK_HYBRID',
    freeKickRoutine: cur?.freeKickRoutine ?? 'CURLED_WALL',
    throwInRoutine:
      (throwRanked[0] && getSetPieceScore(throwRanked[0], 'THROW_IN') >= 76)
        ? 'LONG_BOX_BOMB'
        : 'SHORT_RECYCLE',
    cornerTargetId,
    nearPostPlayerId,
    farPostPlayerId,
    edgeBoxPlayerId,
    shortOptionPlayerId,
    stayBackPlayerId,
    counterOutletPlayerId,
    zonalSixYardPlayerIds,
    longThrowTakerId: throwRanked[0]?.id ?? null,
    kickoffRoutine: cur?.kickoffRoutine ?? 'SHORT_BUILDUP',
    seasonStats: cur?.seasonStats ?? {
      cornersTaken: 0,
      cornerGoals: 0,
      freeKicksTaken: 0,
      freeKickGoals: 0,
      penaltiesTaken: 0,
      penaltyGoals: 0,
      setPieceGoalsConceded: 0,
      setPieceXgFor: 0,
    },
  };
}

export interface SetPieceThreatSummary {
  deliveryRating: number; // 0..100
  aerialThreatRating: number; // 0..100
  defensiveSecurityRating: number; // 0..100
  overallRating: number; // 0..100
  swingMatchLeft: boolean;
  swingMatchRight: boolean;
  notesId: string[];
  notesEn: string[];
}

export function evaluateSetPieceThreat(
  takers: ClubSetPieceTakers,
  players: Record<string, Player>,
  coachAttackBonus = 0,
  coachDefBonus = 0,
): SetPieceThreatSummary {
  const leftP = players[takers.cornerLeftPriority?.[0] ?? takers.cornerLeftId ?? ''];
  const rightP = players[takers.cornerRightPriority?.[0] ?? takers.cornerRightId ?? ''];
  const fkP = players[takers.freeKickPriority?.[0] ?? takers.freeKickTakerId ?? ''];

  const targetP = players[takers.cornerTargetId ?? ''];
  const nearP = players[takers.nearPostPlayerId ?? ''];
  const farP = players[takers.farPostPlayerId ?? ''];
  const stayP = players[takers.stayBackPlayerId ?? ''];

  const leftPref = takers.cornerLeftSwing ?? 'INSWINGER';
  const rightPref = takers.cornerRightSwing ?? 'INSWINGER';
  const swingMatchLeft =
    leftPref === 'MIXED' || !leftP || getPlayerCornerSwing(leftP, 'LEFT') === 'EITHER' || getPlayerCornerSwing(leftP, 'LEFT') === leftPref;
  const swingMatchRight =
    rightPref === 'MIXED' || !rightP || getPlayerCornerSwing(rightP, 'RIGHT') === 'EITHER' || getPlayerCornerSwing(rightP, 'RIGHT') === rightPref;

  const delScores = [
    leftP ? getSetPieceScore(leftP, 'CORNER') : 55,
    rightP ? getSetPieceScore(rightP, 'CORNER') : 55,
    fkP ? getSetPieceScore(fkP, 'FREE_KICK') : 55,
  ];
  const deliveryRating = clamp(
    Math.round(
      delScores.reduce((a, b) => a + b, 0) / delScores.length +
        (swingMatchLeft ? 3 : -4) +
        (swingMatchRight ? 3 : -4) +
        coachAttackBonus * 0.45,
    ),
    35,
    99,
  );

  const aerScores = [targetP, nearP, farP]
    .filter((p): p is Player => Boolean(p))
    .map((p) => getSetPieceScore(p, 'AERIAL'));
  const aerialThreatRating = clamp(
    Math.round(
      (aerScores.length ? aerScores.reduce((a, b) => a + b, 0) / aerScores.length : 55) +
        coachAttackBonus * 0.55,
    ),
    35,
    99,
  );

  const defBase =
    (stayP ? getSetPieceScore(stayP, 'STAY_BACK') : 58) +
    (takers.cornerDefense === 'ZONAL_SIX_YARD' ? 6 : takers.cornerDefense === 'MAN_MARK_HYBRID' ? 4 : -3) +
    coachDefBonus * 0.65;
  const defensiveSecurityRating = clamp(Math.round(defBase), 38, 99);

  const notesId: string[] = [];
  const notesEn: string[] = [];
  if (!swingMatchLeft) {
    notesId.push('Penendang sudut kiri #1 tidak cocok dengan preferensi kurva (kaki dominan berlawanan).');
    notesEn.push('Left corner #1 taker does not match the selected swing preference.');
  }
  if (!swingMatchRight) {
    notesId.push('Penendang sudut kanan #1 tidak cocok dengan preferensi kurva (kaki dominan berlawanan).');
    notesEn.push('Right corner #1 taker does not match the selected swing preference.');
  }
  if (takers.cornerRoutine === 'NEAR_POST' && (leftPref === 'INSWINGER' || rightPref === 'INSWINGER')) {
    notesId.push('Sinergi kuat: Kurva In-Swinger ke Tiang Dekat memberi ancaman sundulan flick-on tinggi.');
    notesEn.push('Strong synergy: In-Swinger delivery to the Near Post maximizes flick-on goal threat.');
  }
  if (takers.cornerDefense === 'COUNTER_READY_2_UP') {
    notesId.push('Bertahan sudut agresif: 2 pemain siap serangan balik cepat, namun pengawalan kotak penalti lebih tipis.');
    notesEn.push('Aggressive corner defense: 2 outlets ready to counter, slightly thinner box marking.');
  }

  return {
    deliveryRating,
    aerialThreatRating,
    defensiveSecurityRating,
    overallRating: Math.round((deliveryRating + aerialThreatRating + defensiveSecurityRating) / 3),
    swingMatchLeft,
    swingMatchRight,
    notesId,
    notesEn,
  };
}

// ============================================================================
// 5. PASSING LANES, MOVEMENT ZONES, TRADE-OFF MATRIX & CUSTOM PROFILES
// ============================================================================

export interface TacticalPassingLane {
  fromSlot: number;
  toSlot: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  strength: 'PRIMARY' | 'SECONDARY';
}

/**
 * Computes progressive passing lanes for the active tactical phase on the Tactical Board.
 */
export function computeTacticalPassingLanes(
  tactics: TacticsConfig,
  phase: TacticalPhaseView,
): TacticalPassingLane[] {
  const positions = computePhasePositions(tactics, phase);
  const ti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...tactics.teamInstructions };
  const lanes: TacticalPassingLane[] = [];
  const maxDist = ti.directness === 'More Direct' ? 46 : ti.directness === 'Shorter' ? 30 : 37;

  for (let i = 0; i < positions.length; i++) {
    const a = positions[i];
    const slotA = tactics.slots[i];
    if (!slotA) continue;
    // Pick up to 2 best progressive forward/diagonal connections per player
    const candidates: Array<{ j: number; dist: number; dy: number }> = [];
    for (let j = 0; j < positions.length; j++) {
      if (i === j) continue;
      const b = positions[j];
      const dy = b.y - a.y;
      if (dy < 4 || dy > 44) continue; // progressive forward lanes only
      const dist = Math.hypot(b.x - a.x, dy);
      if (dist <= maxDist) {
        candidates.push({ j, dist, dy });
      }
    }
    candidates.sort((p, q) => p.dist - q.dist);
    candidates.slice(0, 2).forEach((c, idx) => {
      const b = positions[c.j];
      lanes.push({
        fromSlot: a.slotIndex,
        toSlot: b.slotIndex,
        fromX: a.x,
        fromY: a.y,
        toX: b.x,
        toY: b.y,
        strength: idx === 0 ? 'PRIMARY' : 'SECONDARY',
      });
    });
  }
  return lanes;
}

export interface InstructionTradeOffItem {
  id: string;
  kind: 'SYNERGY' | 'TRADEOFF' | 'CONFLICT';
  titleId: string;
  titleEn: string;
  detailId: string;
  detailEn: string;
}

export interface TeamInstructionTradeOffReport {
  staminaLoadIndex: number; // 0..100
  counterVulnerabilityIndex: number; // 0..100
  progressionControlIndex: number; // 0..100
  pressingCoherenceIndex: number; // 0..100
  items: InstructionTradeOffItem[];
}

/**
 * Evaluates real system interactions, trade-offs, and conflicts across all 18+ team instructions.
 */
export function evaluateTeamInstructionTradeOffs(tactics: TacticsConfig): TeamInstructionTradeOffReport {
  const ti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...tactics.teamInstructions };
  const items: InstructionTradeOffItem[] = [];

  // Stamina Load
  let staminaLoad = 46;
  if (ti.pressing === 'Urgent') staminaLoad += 24;
  else if (ti.pressing === 'High') staminaLoad += 14;
  else if (ti.pressing === 'Low') staminaLoad -= 12;
  if (ti.tempo === 'Much Higher') staminaLoad += 14;
  else if (ti.tempo === 'Higher') staminaLoad += 8;
  else if (ti.tempo === 'Much Lower' || ti.tempo === 'Lower') staminaLoad -= 8;
  if (ti.counterPress) staminaLoad += 10;
  if (ti.getStuckIn) staminaLoad += 6;
  if (ti.overlapFlanks) staminaLoad += 5;

  // Counter Vulnerability
  let counterVuln = 36;
  if (ti.defensiveLine === 'High') counterVuln += 18;
  else if (ti.defensiveLine === 'Low') counterVuln -= 16;
  if (ti.mentality === 'Attacking') counterVuln += 16;
  else if (ti.mentality === 'Positive') counterVuln += 8;
  else if (ti.mentality === 'Defensive' || ti.mentality === 'Very Defensive') counterVuln -= 12;
  if (ti.defensiveCompactness === 'Wide') counterVuln += 14;
  else if (ti.defensiveCompactness === 'Compact') counterVuln -= 10;
  if (ti.buildUpStructure === 'BackThree') counterVuln -= 8;
  if (ti.overlapFlanks && ti.underlapFlanks) counterVuln += 12;

  // Progression Control
  let progression = 58;
  if (ti.playOutFromBack) progression += 10;
  if (ti.possessionRetention === 'High') progression += 12;
  else if (ti.possessionRetention === 'Low') progression -= 10;
  if (ti.directness === 'Shorter') progression += 8;
  if (ti.buildUpStructure === 'BackThree') progression += 7;
  if (ti.buildUpStructure === 'DirectSkip') progression -= 8;

  // Pressing Coherence
  let pressCoherence = 72;
  if (ti.defensiveLine === 'High' && (ti.pressing === 'High' || ti.pressing === 'Urgent')) {
    pressCoherence += 18;
    items.push({
      id: 'syn_high_press',
      kind: 'SYNERGY',
      titleId: 'Kohesi Garis Tinggi & Pressing Agresif',
      titleEn: 'Cohesive High Line & Aggressive Press',
      detailId: 'Jarak lini belakang dan penyerang tetap rapat sehingga jebakan pressing lebih efektif merebut bola tinggi.',
      detailEn: 'Tight vertical spacing between backline and forwards boosts high-turnover regains.',
    });
  }
  if (ti.defensiveLine === 'High' && ti.pressing === 'Low') {
    pressCoherence -= 28;
    counterVuln += 16;
    items.push({
      id: 'conf_high_line_low_press',
      kind: 'CONFLICT',
      titleId: 'Konflik: Garis Tinggi Tanpa Tekanan Bola',
      titleEn: 'Conflict: High Line Without Ball Pressure',
      detailId: 'Lawan bebas melepas umpan terobosan lambung ke belakang bek karena pembawa bola tidak ditekan.',
      detailEn: 'Unpressured passers easily play balls in behind your high defensive line.',
    });
  }
  if (ti.defensiveLine === 'Low' && ti.lineOfEngagement === 'High') {
    pressCoherence -= 22;
    counterVuln += 12;
    items.push({
      id: 'conf_split_lines',
      kind: 'CONFLICT',
      titleId: 'Konflik: Tim Terbelah Antarlini',
      titleEn: 'Conflict: Vertically Stretched Lines',
      detailId: 'Penyerang menekan tinggi sementara bek mundur rendah — membuka ruang raksasa bagi gelandang lawan.',
      detailEn: 'Front line engages high while backline drops deep, exposing huge pockets between the lines.',
    });
  }
  if (ti.playOutFromBack && ti.directness === 'More Direct') {
    items.push({
      id: 'trade_build_direct',
      kind: 'TRADEOFF',
      titleId: 'Trade-Off: Build-Up Pendek lalu Vertikal Cepat',
      titleEn: 'Trade-Off: Short Build-Up into Direct Balls',
      detailId: 'Memancing pressing lawan naik lalu langsung melepas umpan vertikal; efektif jika bek punya visi tinggi, tapi berisiko hilang bola.',
      detailEn: 'Baits the press then goes direct; deadly with skilled ball-playing defenders, risky if composure is low.',
    });
  }
  if (ti.possessionRetention === 'High' && (ti.tempo === 'Much Higher' || ti.directness === 'More Direct')) {
    items.push({
      id: 'conf_retention_tempo',
      kind: 'CONFLICT',
      titleId: 'Konflik: Retensi Bola Tinggi vs Tempo/Umpan Langsung',
      titleEn: 'Conflict: High Possession Retention vs Direct High Tempo',
      detailId: 'Meminta pemain menjaga bola sabar sekaligus memaksa umpan cepat vertikal menurunkan akurasi keputusan.',
      detailEn: 'Asking for patient retention while forcing direct high-tempo passes degrades pass accuracy.',
    });
  }
  if (ti.counterPress && ti.regroup) {
    items.push({
      id: 'conf_press_regroup',
      kind: 'CONFLICT',
      titleId: 'Konflik Transisi: Counter-Press & Regroup Aktif Bersamaan',
      titleEn: 'Transition Conflict: Counter-Press & Regroup Both Active',
      detailId: 'Sebagian pemain mengejar bola saat sebagian mundur — pilih satu prioritas transisi bertahan.',
      detailEn: 'Half the team hunts the ball while others drop off — commit to one defensive transition rule.',
    });
  }
  if (staminaLoad >= 78) {
    items.push({
      id: 'trade_stamina',
      kind: 'TRADEOFF',
      titleId: 'Beban Stamina Tinggi (Menit 68+)',
      titleEn: 'High Stamina Load (68+ Mins)',
      detailId: 'Kombinasi tempo dan pressing berat akan menguras kebugaran skuad cepat — siapkan rotasi bangku cadangan.',
      detailEn: 'Heavy tempo and pressing drains squad fitness rapidly — prepare energetic bench substitutions.',
    });
  }
  if (ti.buildUpStructure === 'BackThree' && (ti.overlapFlanks || ti.width === 'Wide')) {
    items.push({
      id: 'syn_back3_width',
      kind: 'SYNERGY',
      titleId: 'Sinergi: Build-Up 3 Bek + Lebar Sayap',
      titleEn: 'Synergy: Back-Three Build-Up + Wide Outlets',
      detailId: 'Tiga pemain menjaga rest-defense di belakang sehingga bek sayap dan winger bebas menekan di koridor luar.',
      detailEn: 'Three deeper defenders secure rest-defense, freeing wide outlets to stretch the opponent.',
    });
  }
  if (ti.pressingTrigger && ti.pressingTrigger !== 'Balanced' && ti.defensiveCompactness === 'Compact') {
    items.push({
      id: 'syn_trap_compact',
      kind: 'SYNERGY',
      titleId: 'Sinergi: Jebakan Pressing Terfokus + Blok Kompak',
      titleEn: 'Synergy: Focused Pressing Trigger + Compact Block',
      detailId: 'Kerapatan horizontal mempersingkat jarak penutupan saat pemicu pressing aktif.',
      detailEn: 'Tight horizontal compactness shortens closing distances when your pressing trigger fires.',
    });
  }

  return {
    staminaLoadIndex: clamp(Math.round(staminaLoad), 15, 99),
    counterVulnerabilityIndex: clamp(Math.round(counterVuln), 10, 99),
    progressionControlIndex: clamp(Math.round(progression), 20, 99),
    pressingCoherenceIndex: clamp(Math.round(pressCoherence), 20, 99),
    items: items.slice(0, 6),
  };
}

/**
 * Creates a reusable Custom Tactical Profile snapshot from current club tactics.
 */
export function createCustomTacticalProfile(
  tactics: TacticsConfig,
  name: string,
  category: TacticalProfileCategory,
  notes: string,
  createdDate: string,
): CustomTacticalProfile {
  return {
    id: `tprof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || `${tactics.formation} Custom`,
    category,
    notes: notes.trim(),
    createdDate,
    formation: tactics.formation,
    teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS, ...tactics.teamInstructions },
    slotsBlueprint: tactics.slots.map((s) => ({
      slotIndex: s.slotIndex,
      position: s.position,
      x: s.x,
      y: s.y,
      role: s.role,
      duty: s.duty,
      instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS, ...(s.instructions ?? {}) },
      phaseCoords: s.phaseCoords ? { ...s.phaseCoords } : undefined,
    })),
    activePhilosophyId: tactics.activePhilosophyId,
  };
}

/**
 * Applies a saved Custom Tactical Profile onto the active lineup while preserving the 11 on-pitch players.
 */
export function applyCustomProfileToLineup(
  currentTactics: TacticsConfig,
  profile: CustomTacticalProfile,
  players: Record<string, Player>,
): TacticsConfig {
  const currentPlayerIds = currentTactics.slots
    .map((s) => s.playerId)
    .filter((id): id is string => Boolean(id && players[id]));
  const remaining = [...currentPlayerIds];
  const assignedIds: Array<string | null> = new Array(profile.slotsBlueprint.length).fill(null);

  const gkIdx = profile.slotsBlueprint.findIndex((s) => s.position === 'GK');
  if (gkIdx >= 0) {
    const gkPlayerIdx = remaining.findIndex((id) => players[id]?.position === 'GK');
    if (gkPlayerIdx >= 0) assignedIds[gkIdx] = remaining.splice(gkPlayerIdx, 1)[0];
  }

  for (let i = 0; i < profile.slotsBlueprint.length; i++) {
    if (assignedIds[i]) continue;
    const pos = profile.slotsBlueprint[i].position;
    let bestIdx = -1;
    let bestScore = -1;
    for (let j = 0; j < remaining.length; j++) {
      const p = players[remaining[j]];
      if (!p) continue;
      const score = getPositionSuitability(p.position, p.secondaryPositions, pos) * 100 + p.ca * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = j;
      }
    }
    if (bestIdx >= 0) assignedIds[i] = remaining.splice(bestIdx, 1)[0];
  }

  const nextSlots: PlayerTacticalSlot[] = profile.slotsBlueprint.map((bp, idx) => ({
    slotIndex: idx,
    position: bp.position,
    x: bp.x,
    y: bp.y,
    playerId: assignedIds[idx] ?? null,
    role: bp.role,
    duty: bp.duty,
    instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS, ...(bp.instructions ?? {}) },
    phaseCoords: bp.phaseCoords ? { ...bp.phaseCoords } : undefined,
  }));

  // Small realistic familiarity penalty when loading a different formation
  const formationChanged = profile.formation !== currentTactics.formation;
  const nextFamiliarity = clamp(
    Math.round(currentTactics.familiarity - (formationChanged ? 9 : 3)),
    32,
    100,
  );

  return {
    formation: profile.formation,
    slots: nextSlots,
    benchIds: [...currentTactics.benchIds],
    teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS, ...profile.teamInstructions },
    familiarity: nextFamiliarity,
    activePhilosophyId: profile.activePhilosophyId,
  };
}

// ============================================================================
// Consolidated from tacticalAnalysisEngine.ts
// ============================================================================

// ============================================================================
// 1. TACTICAL DIAGNOSIS ENGINE (STRICTLY EVIDENCE-BASED, ZERO GENERIC GUESSES)
// ============================================================================

export type DiagnosisConfidence = 'HIGH' | 'MEDIUM' | 'LOW';
export type DiagnosisSeverity = 'CRITICAL' | 'WARNING' | 'STRENGTH';

export interface TacticalDiagnosisItem {
  id: string;
  severity: DiagnosisSeverity;
  category:
    | 'BUILD_UP'
    | 'PRESSING'
    | 'DEFENSE'
    | 'TRANSITION'
    | 'ATTACK'
    | 'ROLE_FIT'
    | 'STRUCTURE';
  problemId: string;
  problemEn: string;
  evidenceId: string;
  evidenceEn: string;
  causeId: string;
  causeEn: string;
  confidence: DiagnosisConfidence;
  recommendationId: string;
  recommendationEn: string;
  riskId: string;
  riskEn: string;
  relatedTopicId?: string;
}

export interface MatchTacticalAnalysisReport {
  matchId: string;
  isUserHome: boolean;
  userClubId: string;
  oppClubId: string;
  userClubName: string;
  oppClubName: string;
  scoreline: string;
  result: 'W' | 'D' | 'L';
  hasFullEventTelemetry: boolean;
  userFormation: FormationId;
  oppFormation: FormationId;
  userStats: MatchTeamStats;
  oppStats: MatchTeamStats;
  userXA: number;
  oppXA: number;
  passAccuracyPct: number;
  oppPassAccuracyPct: number;
  pressingEfficiencyPct: number | null; // null if legacy match without pressAttempts
  fieldTiltPct: number | null;
  progressiveCarries: number | null;
  avgDefensiveLineY: number | null;
  turnovers: { high: number; mid: number; low: number } | null;
  transitionStats: { shots: number; xG: number } | null;
  setPieceStats: { shots: number; xG: number } | null;
  possessionZones: { def: number; mid: number; att: number } | null;
  userPlayerPerformances: MatchPlayerRating[];
  diagnoses: TacticalDiagnosisItem[];
}

export function extractMatchTacticalAnalysis(
  match: MatchRecord,
  userClubId: string,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
): MatchTacticalAnalysisReport {
  const isUserHome = match.homeClubId === userClubId;
  const userStats = isUserHome ? match.homeStats : match.awayStats;
  const oppStats = isUserHome ? match.awayStats : match.homeStats;
  const userGoals = isUserHome ? match.homeGoals : match.awayGoals;
  const oppGoals = isUserHome ? match.awayGoals : match.homeGoals;
  const oppClubId = isUserHome ? match.awayClubId : match.homeClubId;
  const userClub = clubs[userClubId];
  const oppClub = clubs[oppClubId];

  const userPlayers = match.playerRatings
    .filter((r) => r.clubId === userClubId)
    .sort((a, b) => b.rating - a.rating);
  const oppPlayers = match.playerRatings.filter((r) => r.clubId === oppClubId);

  const userXA = Number(userPlayers.reduce((sum, p) => sum + (p.xA ?? 0), 0).toFixed(2));
  const oppXA = Number(oppPlayers.reduce((sum, p) => sum + (p.xA ?? 0), 0).toFixed(2));

  const passAccuracyPct =
    userStats.passesAttempted > 0
      ? Math.round((userStats.passesCompleted / userStats.passesAttempted) * 100)
      : 0;
  const oppPassAccuracyPct =
    oppStats.passesAttempted > 0
      ? Math.round((oppStats.passesCompleted / oppStats.passesAttempted) * 100)
      : 0;

  const hasFullEventTelemetry = (userStats.eventTelemetryVersion ?? 0) >= 2;
  const pressingEfficiencyPct =
    hasFullEventTelemetry && typeof userStats.pressAttempts === 'number' && userStats.pressAttempts > 0
      ? Math.round(((userStats.pressRegains ?? 0) / userStats.pressAttempts) * 100)
      : null;

  const fieldTiltPct =
    hasFullEventTelemetry && typeof userStats.fieldTilt === 'number' ? Math.round(userStats.fieldTilt) : null;
  const progressiveCarries =
    hasFullEventTelemetry && typeof userStats.progressiveCarries === 'number'
      ? userStats.progressiveCarries
      : null;
  const avgDefensiveLineY =
    hasFullEventTelemetry && typeof userStats.avgDefensiveLineY === 'number'
      ? Math.round(userStats.avgDefensiveLineY)
      : null;
  const turnovers =
    hasFullEventTelemetry && typeof userStats.turnoversHigh === 'number'
      ? {
          high: userStats.turnoversHigh,
          mid: userStats.turnoversMid ?? 0,
          low: userStats.turnoversLow ?? 0,
        }
      : null;
  const transitionStats =
    hasFullEventTelemetry && typeof userStats.transitionShots === 'number'
      ? {
          shots: userStats.transitionShots,
          xG: Number((userStats.transitionXG ?? 0).toFixed(2)),
        }
      : null;
  const setPieceStats =
    hasFullEventTelemetry && typeof userStats.setPieceShots === 'number'
      ? {
          shots: userStats.setPieceShots,
          xG: Number((userStats.setPieceXG ?? 0).toFixed(2)),
        }
      : null;
  const possessionZones =
    hasFullEventTelemetry && userStats.possessionZones ? userStats.possessionZones : null;

  const diagnoses = diagnoseMatchTactics({
    match,
    isUserHome,
    userStats,
    oppStats,
    userGoals,
    oppGoals,
    passAccuracyPct,
    pressingEfficiencyPct,
    fieldTiltPct,
    turnovers,
    userPlayers,
    userClub,
    players,
  });

  return {
    matchId: match.id,
    isUserHome,
    userClubId,
    oppClubId,
    userClubName: userClub?.name ?? userClubId,
    oppClubName: oppClub?.name ?? oppClubId,
    scoreline: `${userGoals} - ${oppGoals}`,
    result: userGoals > oppGoals ? 'W' : userGoals < oppGoals ? 'L' : 'D',
    hasFullEventTelemetry,
    userFormation: isUserHome ? match.homeFormation : match.awayFormation,
    oppFormation: isUserHome ? match.awayFormation : match.homeFormation,
    userStats,
    oppStats,
    userXA,
    oppXA,
    passAccuracyPct,
    oppPassAccuracyPct,
    pressingEfficiencyPct,
    fieldTiltPct,
    progressiveCarries,
    avgDefensiveLineY,
    turnovers,
    transitionStats,
    setPieceStats,
    possessionZones,
    userPlayerPerformances: userPlayers,
    diagnoses,
  };
}

function diagnoseMatchTactics(ctx: {
  match: MatchRecord;
  isUserHome: boolean;
  userStats: MatchTeamStats;
  oppStats: MatchTeamStats;
  userGoals: number;
  oppGoals: number;
  passAccuracyPct: number;
  pressingEfficiencyPct: number | null;
  fieldTiltPct: number | null;
  turnovers: { high: number; mid: number; low: number } | null;
  userPlayers: MatchPlayerRating[];
  userClub?: Club;
  players: Record<string, Player>;
}): TacticalDiagnosisItem[] {
  const {
    match,
    isUserHome,
    userStats,
    oppStats,
    userGoals,
    oppGoals,
    passAccuracyPct,
    pressingEfficiencyPct,
    fieldTiltPct,
    turnovers,
    userPlayers,
    userClub,
  } = ctx;

  const items: TacticalDiagnosisItem[] = [];
  const snap = isUserHome ? match.homeTacticsSnapshot : match.awayTacticsSnapshot;

  // 1. Build-up inefficiency (low pass accuracy or high low-zone turnovers)
  if ((turnovers && turnovers.low >= 7) || (passAccuracyPct < 74 && userStats.progressivePasses < 22)) {
    const lowTurnText = turnovers ? `${turnovers.low} low-zone turnovers` : `akurasi umpan ${passAccuracyPct}%`;
    items.push({
      id: 'diag_buildup',
      severity: 'CRITICAL',
      category: 'BUILD_UP',
      problemId: 'Inefisiensi Build-Up di Area Pertahanan Sendiri',
      problemEn: 'Build-Up Inefficiency in Defensive Third',
      evidenceId: `Tercatat ${lowTurnText}, akurasi umpan ${passAccuracyPct}%, dan hanya ${userStats.progressivePasses} umpan progresif.`,
      evidenceEn: `Recorded ${lowTurnText}, ${passAccuracyPct}% pass accuracy, and only ${userStats.progressivePasses} progressive passes.`,
      causeId: 'Struktur build-up kalah jumlah dari pressing lawan atau bek/kiper kurang tenang bermain pendek.',
      causeEn: 'Build-up base was outnumbered by opposition pressing or defenders lacked composure under pressure.',
      confidence: turnovers ? 'HIGH' : 'MEDIUM',
      recommendationId: 'Ubah Build-Up Structure ke BackThree (atau pakai Half-Back) agar unggul +1, atau arahkan GK Distribution lebih panjang.',
      recommendationEn: 'Switch Build-Up Structure to BackThree (or deploy a Half-Back) for a +1 base, or use longer GK distribution.',
      riskId: 'Menurunkan satu gelandang ke belakang mengurangi jumlah pemain di sepertiga akhir.',
      riskEn: 'Dropping a midfielder deeper reduces one body in the final third.',
      relatedTopicId: 'build_up',
    });
  }

  // 2. Pressing failure / ineffective press
  if (
    (pressingEfficiencyPct !== null && pressingEfficiencyPct < 24 && userStats.ppda > 13.5) ||
    (userStats.ppda > 16 && oppStats.possession >= 58)
  ) {
    items.push({
      id: 'diag_press_fail',
      severity: 'WARNING',
      category: 'PRESSING',
      problemId: 'Tekanan Pressing Mudah Dilewati Lawan',
      problemEn: 'Pressing Structure Frequently Bypassed',
      evidenceId: `PPDA tim mencapai ${userStats.ppda.toFixed(1)} dengan penguasaan lawan ${oppStats.possession}%${
        pressingEfficiencyPct !== null ? ` dan efisiensi pressing hanya ${pressingEfficiencyPct}%` : ''
      }.`,
      evidenceEn: `Team PPDA reached ${userStats.ppda.toFixed(1)} with ${oppStats.possession}% opponent possession${
        pressingEfficiencyPct !== null ? ` and only ${pressingEfficiencyPct}% pressing efficiency` : ''
      }.`,
      causeId: 'Jarak antarlini terlalu renggang atau pemicu pressing (Pressing Trigger) tidak sinkron dengan garis pertahanan.',
      causeEn: 'Vertical gaps between lines were too wide or pressing triggers fired out of sync with the backline.',
      confidence: pressingEfficiencyPct !== null ? 'HIGH' : 'MEDIUM',
      recommendationId: 'Rapatkan Defensive Compactness ke Compact dan pilih pemicu terarah seperti TouchlineTrap atau turunkan blok ke Mid Block.',
      recommendationEn: 'Tighten Defensive Compactness to Compact with a focused TouchlineTrap trigger, or drop into a Mid Block.',
      riskId: 'Blok lebih kompak mempersempit jarak namun memberi lawan waktu lebih di sisi luar.',
      riskEn: 'Dropping into a compact mid block concedes harmless wide circulation.',
      relatedTopicId: 'pressing',
    });
  }

  // 3. Defensive vulnerability / high xG conceded
  if (oppStats.xG >= 1.85 || oppStats.bigChances >= 3) {
    const oppTransXG = oppStats.transitionXG ?? 0;
    const isTransitionIssue = oppTransXG >= 0.55;
    items.push({
      id: 'diag_def_vuln',
      severity: 'CRITICAL',
      category: isTransitionIssue ? 'TRANSITION' : 'DEFENSE',
      problemId: isTransitionIssue
        ? 'Kerentanan Serangan Balik & Transisi Bertahan'
        : 'Kerentanan Pertahanan Membiarkan Peluang Berkualitas Tinggi',
      problemEn: isTransitionIssue
        ? 'Defensive Transition & Counter-Attack Vulnerability'
        : 'Defensive Vulnerability Conceding High-Quality Chances',
      evidenceId: `Lawan menciptakan ${oppStats.xG.toFixed(2)} xG dari ${oppStats.shots} tembakan (${oppStats.bigChances} peluang emas)${
        isTransitionIssue ? `, termasuk ${oppTransXG.toFixed(2)} xG langsung dari transisi cepat` : ''
      }.`,
      evidenceEn: `Opponent generated ${oppStats.xG.toFixed(2)} xG from ${oppStats.shots} shots (${oppStats.bigChances} big chances)${
        isTransitionIssue ? `, including ${oppTransXG.toFixed(2)} xG directly on transitions` : ''
      }.`,
      causeId: isTransitionIssue
        ? 'Rest-defense terlalu tipis (≤2 pemain menjaga belakang) saat bek sayap naik bersamaan.'
        : 'Ruang di kotak penalti dan half-space kurang terlindungi oleh gelandang jangkar & bek tengah.',
      causeEn: isTransitionIssue
        ? 'Thin rest-defense left fewer than 3 players behind the ball when both flanks advanced.'
        : 'Central box and half-space lanes were inadequately screened by the pivot and center-backs.',
      confidence: 'HIGH',
      recommendationId: isTransitionIssue
        ? 'Aktifkan Transition Behavior: ImmediateRegroup, tugaskan 1 bek sayap sebagai Inverted Full-Back, atau gunakan Anchor Man.'
        : 'Turunkan Defensive Line satu tingkat, aktifkan Defensive Compactness: Compact, dan terapkan Opposition Instructions pada kreator lawan.',
      recommendationEn: isTransitionIssue
        ? 'Switch Transition Behavior to ImmediateRegroup, assign one Inverted Full-Back, or deploy an Anchor Man.'
        : 'Drop Defensive Line one notch, tighten Defensive Compactness, and apply Opposition Instructions on key creators.',
      riskId: 'Menahan satu bek lebih dalam sedikit mengurangi jumlah pelari overlap di sepertiga akhir.',
      riskEn: 'Holding an extra defender slightly trims wide overlap volume.',
      relatedTopicId: isTransitionIssue ? 'rest_defense' : 'low_block',
    });
  }

  // 4. Ineffective attacking patterns (high possession / low xG per shot or few final third entries)
  const xgPerShot = userStats.shots > 0 ? userStats.xG / userStats.shots : 0;
  if (
    (userStats.possession >= 54 && userStats.xG < 0.95) ||
    (userStats.shots >= 10 && xgPerShot < 0.08)
  ) {
    items.push({
      id: 'diag_att_sterile',
      severity: 'WARNING',
      category: 'ATTACK',
      problemId: 'Penguasaan Bola Steril / Kualitas Peluang Rendah',
      problemEn: 'Sterile Possession / Low-Quality Shot Selection',
      evidenceId: `Tim mencatat ${userStats.possession}% penguasaan bola dan ${userStats.shots} tembakan, namun hanya ${userStats.xG.toFixed(2)} xG (rata-rata ${xgPerShot.toFixed(2)} xG/tembakan).`,
      evidenceEn: `Team held ${userStats.possession}% possession and took ${userStats.shots} shots, yielding only ${userStats.xG.toFixed(2)} xG (${xgPerShot.toFixed(2)} xG/shot).`,
      causeId: 'Pemain terlalu cepat menembak dari jarak jauh atau minim pergerakan penetrasi ke half-space dan kotak penalti.',
      causeEn: 'Players settled for low-percentage range shots or lacked vertical runners attacking the penalty box.',
      confidence: 'HIGH',
      recommendationId: 'Aktifkan Work Ball Into Box + Underlap Flanks, dan tambahkan peran pelari kotak (Shadow Striker / Mezzala Attack / Inside Forward).',
      recommendationEn: 'Enable Work Ball Into Box + Underlap Flanks, and add box-crashing roles (Shadow Striker / Mezzala Attack / Inside Forward).',
      riskId: 'Memasukkan lebih banyak pelari ke kotak berisiko membuka serangan balik jika umpan terpotong.',
      riskEn: 'Committing more runners into the box increases counter-attack exposure on turnovers.',
      relatedTopicId: 'half_space',
    });
  }

  // 5. Poor player-role fit detected from actual match ratings & role metadata
  const strugglingRolePlayers = userPlayers.filter(
    (p) => (p.roleFitAtKickoff !== undefined && p.roleFitAtKickoff < 58) || (p.minutesPlayed >= 45 && p.rating < 6.1),
  );
  if (strugglingRolePlayers.length > 0) {
    const worst = strugglingRolePlayers.sort((a, b) => a.rating - b.rating)[0];
    items.push({
      id: 'diag_role_fit',
      severity: 'WARNING',
      category: 'ROLE_FIT',
      problemId: `Ketidakcocokan Peran Pemain: ${worst.name}`,
      problemEn: `Player-Role Mismatch: ${worst.name}`,
      evidenceId: `${worst.name} (${worst.roleUsed ?? worst.position}) hanya meraih rating ${worst.rating.toFixed(1)}${
        worst.roleFitAtKickoff !== undefined ? ` dengan kecocokan peran awal ${worst.roleFitAtKickoff}%` : ''
      }.`,
      evidenceEn: `${worst.name} (${worst.roleUsed ?? worst.position}) posted a ${worst.rating.toFixed(1)} rating${
        worst.roleFitAtKickoff !== undefined ? ` with ${worst.roleFitAtKickoff}% kickoff role fit` : ''
      }.`,
      causeId: 'Tuntutan atribut atau zona pergerakan peran tidak sesuai dengan profil natural pemain tersebut.',
      causeEn: 'The role’s attribute and movement demands misaligned with the player’s natural profile.',
      confidence: worst.roleFitAtKickoff !== undefined ? 'HIGH' : 'MEDIUM',
      recommendationId: `Buka tab Player Roles untuk memilih peran dengan kecocokan tertinggi bagi ${worst.name}, atau jadwalkan Role Transition Training.`,
      recommendationEn: `Open Player Roles to assign a higher-fit role for ${worst.name}, or schedule Role Transition Training.`,
      riskId: 'Mengubah peran individu sedikit mengubah keseimbangan koridor serangan — cek ulang Tactical Board.',
      riskEn: 'Adjusting a player role shifts corridor balance — verify on the Tactical Board.',
      relatedTopicId: 'tactical_roles',
    });
  }

  // 6. Low familiarity penalty impact
  if (snap && snap.familiarity < 58) {
    items.push({
      id: 'diag_low_fam',
      severity: 'WARNING',
      category: 'STRUCTURE',
      problemId: 'Eksekusi Taktik Belum Matang (Familiarity Rendah)',
      problemEn: 'Immature Tactical Execution (Low Familiarity)',
      evidenceId: `Tactical Familiarity saat kick-off hanya ${snap.familiarity}% pada formasi ${snap.formation}.`,
      evidenceEn: `Kickoff Tactical Familiarity was only ${snap.familiarity}% in ${snap.formation}.`,
      causeId: 'Perubahan formasi atau instruksi mendadak tanpa kontinuitas sesi Tactical Training.',
      causeEn: 'Recent formation or instruction changes without sufficient Tactical Training continuity.',
      confidence: 'HIGH',
      recommendationId: 'Pertahankan kerangka inti selama 3–4 pekan dan fokuskan Tactical Training pada Positional Rotations / Build-Up.',
      recommendationEn: 'Maintain core structure for 3–4 weeks and prioritize Tactical Training sessions.',
      riskId: 'Menahan perubahan ekstrem menuntut penyesuaian mikro alih-alih rombak total.',
      riskEn: 'Keeping continuity requires targeted tweaks rather than sweeping formation resets.',
      relatedTopicId: 'tactical_systems',
    });
  }

  // 7. Verified Tactical Strengths (always grounded in real stats)
  if (userStats.xG - oppStats.xG >= 0.7 && (fieldTiltPct === null || fieldTiltPct >= 55)) {
    items.push({
      id: 'diag_str_dom',
      severity: 'STRENGTH',
      category: 'ATTACK',
      problemId: 'Dominasi Peluang & Kontrol Teritorial Solid',
      problemEn: 'Strong Chance Creation & Territorial Control',
      evidenceId: `Unggul xG ${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)} dengan ${userStats.finalThirdEntries} entri sepertiga akhir${
        fieldTiltPct !== null ? ` dan Field Tilt ${fieldTiltPct}%` : ''
      }.`,
      evidenceEn: `Outcreated opponent ${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)} xG with ${userStats.finalThirdEntries} final-third entries${
        fieldTiltPct !== null ? ` and ${fieldTiltPct}% Field Tilt` : ''
      }.`,
      causeId: 'Sinergi formasi, peran pemain, dan progresi bola bekerja mulus sesuai rencana.',
      causeEn: 'Formation spacing, player roles, and ball progression worked harmoniously.',
      confidence: 'HIGH',
      recommendationId: 'Simpan konfigurasi ini sebagai preset utama di Tactical Profiles untuk membangun Familiarity menuju 90%+.',
      recommendationEn: 'Save this configuration in Tactical Profiles to compound familiarity toward 90%+.',
      riskId: 'Lawan di laga berikutnya dapat beradaptasi dengan blok lebih dalam — siapkan Plan B.',
      riskEn: 'Future opponents may drop deeper against this system — keep a Plan B ready.',
      relatedTopicId: 'positional_play',
    });
  } else if (oppGoals === 0 && oppStats.xG <= 0.75) {
    items.push({
      id: 'diag_str_def',
      severity: 'STRENGTH',
      category: 'DEFENSE',
      problemId: 'Struktur Pertahanan Sangat Disiplin (Clean Sheet Solid)',
      problemEn: 'Disciplined Defensive Structure',
      evidenceId: `Meredam lawan hingga hanya ${oppStats.xG.toFixed(2)} xG dan ${oppStats.shotsOnTarget} tembakan tepat sasaran.`,
      evidenceEn: `Restricted opponent to just ${oppStats.xG.toFixed(2)} xG and ${oppStats.shotsOnTarget} shots on target.`,
      causeId: 'Kerapatan antarlini dan disiplin penjagaan zona menutup koridor tembak utama lawan.',
      causeEn: 'Tight inter-line compactness and zonal discipline sealed prime shooting lanes.',
      confidence: 'HIGH',
      recommendationId: 'Pertahankan kerangka fase Out-of-Possession ini untuk laga tandang dan duel melawan tim kuat.',
      recommendationEn: 'Retain this out-of-possession shape for away fixtures and top-table clashes.',
      riskId: 'Pastikan transisi menyerang tetap tajam agar tim tidak terlalu pasif saat tertinggal.',
      riskEn: 'Ensure attacking transition outlets remain sharp when chasing goals.',
      relatedTopicId: 'mid_block',
    });
  }

  // Fallback if match was tightly balanced with no red flags triggered
  if (items.length === 0) {
    items.push({
      id: 'diag_balanced',
      severity: 'STRENGTH',
      category: 'STRUCTURE',
      problemId: 'Pertandingan Seimbang Tanpa Kebocoran Struktural Mayor',
      problemEn: 'Balanced Tactical Contest Without Major Structural Leaks',
      evidenceId: `Skor ${userGoals}-${oppGoals} dengan xG ${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)}, PPDA ${userStats.ppda.toFixed(1)}, dan akurasi umpan ${passAccuracyPct}%.`,
      evidenceEn: `Score ${userGoals}-${oppGoals} with ${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)} xG, ${userStats.ppda.toFixed(1)} PPDA, and ${passAccuracyPct}% pass accuracy.`,
      causeId: 'Keseimbangan fase serang dan bertahan berjalan proporsional terhadap kekuatan lawan.',
      causeEn: 'Attacking and defensive phases stayed proportionate to the opposition.',
      confidence: 'MEDIUM',
      recommendationId: 'Cari keunggulan tipis lewat penyesuaian peran individu, set pieces, atau pemicu pressing spesifik lawan.',
      recommendationEn: 'Seek marginal gains via targeted role tweaks, set pieces, or opposition-specific pressing traps.',
      riskId: 'Menambah risiko serangan berpotensi membuka ruang transisi lawan.',
      riskEn: 'Pushing attacking risk higher may slightly raise transition exposure.',
      relatedTopicId: 'tactical_problem_solving',
    });
  }

  // Include active pre-match instruction conflicts if club exists
  if (userClub) {
    const trade = evaluateTeamInstructionTradeOffs(normalizeTactics(userClub.tactics));
    const conflict = trade.items.find((t) => t.kind === 'CONFLICT');
    if (conflict && !items.some((x) => x.id === 'diag_inst_conflict')) {
      items.push({
        id: 'diag_inst_conflict',
        severity: 'WARNING',
        category: 'STRUCTURE',
        problemId: conflict.titleId,
        problemEn: conflict.titleEn,
        evidenceId: conflict.detailId,
        evidenceEn: conflict.detailEn,
        causeId: 'Kombinasi instruksi tim aktif saat ini saling bertolak belakang.',
        causeEn: 'Current team instruction sliders contradict one another.',
        confidence: 'HIGH',
        recommendationId: 'Selaraskan instruksi di tab Tactical Instructions agar garis pertahanan, pressing, dan transisi konsisten.',
        recommendationEn: 'Align defensive line, pressing, and transition settings in Tactical Instructions.',
        riskId: 'Menyelaraskan instruksi dapat sedikit menurunkan familiarity sementara selama 1–2 pekan.',
        riskEn: 'Re-aligning instructions can cause a minor temporary familiarity dip for 1–2 weeks.',
        relatedTopicId: 'tactical_principles',
      });
    }
  }

  return items;
}

/**
 * Diagnoses the club's current tactical setup BEFORE a match using live squad attributes,
 * 4-phase shape geometry, instruction trade-offs, and recent match data (if available).
 */
export function diagnoseCurrentClubTactics(career: CareerState): TacticalDiagnosisItem[] {
  const club = career.clubs[career.userClubId];
  if (!club) return [];
  const tactics = normalizeTactics(club.tactics);
  const shape = analyzeTacticalShape(tactics);
  const trade = evaluateTeamInstructionTradeOffs(tactics);
  const items: TacticalDiagnosisItem[] = [];

  for (const item of trade.items) {
    if (item.kind === 'CONFLICT') {
      items.push({
        id: `setup_${item.id}`,
        severity: 'CRITICAL',
        category: 'STRUCTURE',
        problemId: item.titleId,
        problemEn: item.titleEn,
        evidenceId: item.detailId,
        evidenceEn: item.detailEn,
        causeId: 'Konfigurasi instruksi tim saat ini memiliki kontradiksi taktik.',
        causeEn: 'Active team instructions contain a structural contradiction.',
        confidence: 'HIGH',
        recommendationId: 'Perbaiki pasangan instruksi yang bertentangan di tab Tactical Instructions.',
        recommendationEn: 'Resolve the contradicting instruction pair in Tactical Instructions.',
        riskId: 'Perlu penyesuaian tempo atau garis pertahanan terhadap filosofi awal.',
        riskEn: 'May slightly alter your preferred tempo or defensive line height.',
        relatedTopicId: 'tactical_principles',
      });
    }
  }

  if (shape.restDefenseCount <= 2) {
    items.push({
      id: 'setup_rest_def',
      severity: 'WARNING',
      category: 'TRANSITION',
      problemId: 'Rest-Defense Terlalu Tipis Saat Menguasai Bola',
      problemEn: 'Under-Protected Rest Defense In Possession',
      evidenceId: `Hanya ${shape.restDefenseCount} pemain berada di zona jaga belakang (bentuk serang ${shape.inPossessionShapeLabel}).`,
      evidenceEn: `Only ${shape.restDefenseCount} players stay behind the ball in possession (${shape.inPossessionShapeLabel} shape).`,
      causeId: 'Terlalu banyak bek sayap atau gelandang bertahan diberi tugas menyerang bersamaan.',
      causeEn: 'Too many full-backs or defensive midfielders hold Attack duties simultaneously.',
      confidence: 'HIGH',
      recommendationId: 'Aktifkan Build-Up BackThree atau ubah 1 bek sayap menjadi Inverted Full-Back / tugas Defend.',
      recommendationEn: 'Use BackThree build-up or assign one full-back to Inverted Full-Back / Defend duty.',
      riskId: 'Mengurangi satu pelari sayap saat menyerang kotak penalti.',
      riskEn: 'Reduces one overlapping runner in the final third.',
      relatedTopicId: 'rest_defense',
    });
  }

  // Check starting XI role mismatches
  const badFits = tactics.slots
    .map((slot) => {
      const p = slot.playerId ? career.players[slot.playerId] : null;
      if (!p) return null;
      const ev = evaluatePlayerRoleIntelligence(p, slot.role, slot.position, tactics.teamInstructions);
      return { slot, player: p, ev };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x && x.ev.overallSuitability < 55))
    .sort((a, b) => a.ev.overallSuitability - b.ev.overallSuitability);

  if (badFits.length > 0) {
    const worst = badFits[0];
    items.push({
      id: `setup_role_${worst.player.id}`,
      severity: 'WARNING',
      category: 'ROLE_FIT',
      problemId: `${badFits.length} Pemain Starting XI Kurang Cocok dengan Perannya`,
      problemEn: `${badFits.length} Starting XI Player(s) Poorly Suited to Assigned Role`,
      evidenceId: `Terendah: ${worst.player.name} sebagai ${worst.slot.role} (${worst.ev.overallSuitability}% — ${worst.ev.verdictLabelId}).`,
      evidenceEn: `Lowest: ${worst.player.name} as ${worst.slot.role} (${worst.ev.overallSuitability}% — ${worst.ev.verdictLabelEn}).`,
      causeId: 'Atribut utama, posisi alami, atau familiaritas peran pemain belum mendukung fungsi tersebut.',
      causeEn: 'Key attributes, natural position, or role familiarity do not yet support this function.',
      confidence: 'HIGH',
      recommendationId: `Ganti peran ${worst.player.name} ke peran yang lebih cocok di tab Player Roles atau latih Role Transition.`,
      recommendationEn: `Switch ${worst.player.name} to a better-fitting role in Player Roles or start Role Transition training.`,
      riskId: 'Mengganti peran dapat mengubah pergerakan fase serang di sisi tersebut.',
      riskEn: 'Switching roles shifts attacking movement on that flank/zone.',
      relatedTopicId: 'tactical_roles',
    });
  }

  return items;
}

// ============================================================================
// 2. OPPOSITION ANALYSIS & PRE-MATCH SCOUTING REPORT
// ============================================================================

export interface OppositionScoutingReport {
  opponentClubId: string;
  opponentName: string;
  opponentShortName: string;
  fixtureDate?: string;
  isHomeForUser?: boolean;
  scoutingCoveragePct: number; // 0..100 based on analyst quality + observed matches
  observedMatchesCount: number;
  scoutingLimitationsId: string[];
  scoutingLimitationsEn: string[];
  primaryFormation: FormationId;
  alternativeFormations: FormationId[];
  managerPhilosophyId: string;
  managerPhilosophyEn: string;
  buildUpPatternId: string;
  buildUpPatternEn: string;
  attackingPatternId: string;
  attackingPatternEn: string;
  pressingBehaviorId: string;
  pressingBehaviorEn: string;
  transitionPatternId: string;
  transitionPatternEn: string;
  setPieceThreatId: string;
  setPieceThreatEn: string;
  defensiveWeaknessesId: string[];
  defensiveWeaknessesEn: string[];
  tacticalTendenciesId: string[];
  tacticalTendenciesEn: string[];
  behaviorWhenLeadingId: string;
  behaviorWhenLeadingEn: string;
  behaviorWhenTrailingId: string;
  behaviorWhenTrailingEn: string;
  behaviorWhenDrawingId: string;
  behaviorWhenDrawingEn: string;
  keyPlayers: Array<{
    playerId: string;
    name: string;
    position: string;
    role: PlayerRole;
    ca: number;
    threatNoteId: string;
    threatNoteEn: string;
  }>;
  recentMetrics: {
    matchesAnalyzed: number;
    avgPossession: number;
    avgXgFor: number;
    avgXgAgainst: number;
    avgPpda: number;
    goalsFor: number;
    goalsAgainst: number;
  } | null;
}

const DNA_LABELS: Record<ClubDnaId, { id: string; en: string }> = {
  POSSESSION_LAB: { id: 'Dominasi Penguasaan Bola & Positional Play', en: 'Possession Domination & Positional Play' },
  HIGH_PRESS: { id: 'Gegenpressing Agresif & Transisi Cepat', en: 'Aggressive High Press & Rapid Transitions' },
  CATENACCIO_CRAFT: { id: 'Blok Bertahan Disiplin & Serangan Balik Klinis', en: 'Disciplined Low/Mid Block & Clinical Counters' },
  WING_FLAIR: { id: 'Eksploitasi Sayap, Overlap & Umpan Silang', en: 'Flank Overload, Overlapping & Crossing Flair' },
  YOUTH_FACTORY: { id: 'Sepak Bola Progresif Enerjik Berbasis Akademi', en: 'Energetic Progressive Youth-Driven Football' },
  PHYSICAL_DIRECT: { id: 'Permainan Fisik Vertikal & Bola Kedua', en: 'Physical Direct Play & Second-Ball Battles' },
  BALANCED_AMBITION: { id: 'Taktik Seimbang Adaptif & Pragmatis', en: 'Balanced Adaptive & Pragmatic Tactics' },
};

export function findNextOpponentFixture(career: CareerState) {
  return career.fixtures
    .filter(
      (f) =>
        !f.played &&
        (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId),
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

export function generateOppositionScoutingReport(
  career: CareerState,
  targetOpponentId?: string,
): OppositionScoutingReport | null {
  const nextFix = findNextOpponentFixture(career);
  const oppId =
    targetOpponentId ??
    (nextFix
      ? nextFix.homeClubId === career.userClubId
        ? nextFix.awayClubId
        : nextFix.homeClubId
      : Object.keys(career.clubs).find((id) => id !== career.userClubId));

  if (!oppId) return null;
  const opp = career.clubs[oppId];
  if (!opp) return null;

  const userClub = career.clubs[career.userClubId];
  const staffBonuses = computeClubStaffBonuses(
    career.userClubId,
    career.staff,
    career.managerProfile,
    userClub?.tactics.activePhilosophyId,
  );
  const analystQuality = staffBonuses.oppositionAnalysisQuality ?? 68;

  // Find actual recorded matches involving this opponent
  const oppMatches = career.matchRecords.filter(
    (m) => m.homeClubId === oppId || m.awayClubId === oppId,
  );
  const observedMatchesCount = oppMatches.length;

  // Coverage depends genuinely on analyst quality + real observed match samples
  const scoutingCoveragePct = clamp(
    Math.round(analystQuality * 0.55 + Math.min(5, observedMatchesCount) * 9),
    35,
    98,
  );

  const scoutingLimitationsId: string[] = [];
  const scoutingLimitationsEn: string[] = [];

  if (observedMatchesCount === 0) {
    scoutingLimitationsId.push(
      'Belum ada rekaman pertandingan kompetitif lawan di database musim ini — laporan didasarkan pada profil klub, skuad, dan pengamatan latihan.',
    );
    scoutingLimitationsEn.push(
      'No competitive match recordings exist for this opponent yet — report is based on club tactical DNA, squad profile, and baseline observation.',
    );
  } else if (observedMatchesCount < 3) {
    scoutingLimitationsId.push(
      `Baru ${observedMatchesCount} pertandingan lawan yang terekam — tren bola mati & adaptasi menit akhir masih bersifat indikatif.`,
    );
    scoutingLimitationsEn.push(
      `Only ${observedMatchesCount} opponent match(es) recorded so far — late-game adaptation and set-piece tendencies remain indicative.`,
    );
  }
  if (analystQuality < 70) {
    scoutingLimitationsId.push(
      `Kualitas Performance Analyst saat ini ${analystQuality}% — rekrut analis berperingkat lebih tinggi untuk memperdalam akurasi laporan lawan.`,
    );
    scoutingLimitationsEn.push(
      `Current Performance Analyst quality is ${analystQuality}% — hiring stronger analytical staff deepens opposition dossier precision.`,
    );
  }

  const oppTactics = normalizeTactics(opp.tactics);
  const ti = oppTactics.teamInstructions;
  const dna = opp.clubDna ?? 'BALANCED_AMBITION';

  // Observed formations from actual match records + alternative tactical slots
  const formCounts = new Map<FormationId, number>();
  formCounts.set(oppTactics.formation, 2);
  oppMatches.forEach((m) => {
    const f = m.homeClubId === oppId ? m.homeFormation : m.awayFormation;
    formCounts.set(f, (formCounts.get(f) ?? 0) + 1);
  });
  (opp.tacticSlots ?? []).forEach((s) => {
    if (!formCounts.has(s.formation)) formCounts.set(s.formation, 1);
  });
  const sortedForms = [...formCounts.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  const primaryFormation = sortedForms[0] ?? oppTactics.formation;
  const alternativeFormations = sortedForms.filter((f) => f !== primaryFormation).slice(0, 2);

  // Recent actual match metrics (strictly null if 0 observed matches)
  let recentMetrics: OppositionScoutingReport['recentMetrics'] = null;
  if (observedMatchesCount > 0) {
    let possSum = 0;
    let xgFor = 0;
    let xgAg = 0;
    let ppdaSum = 0;
    let gf = 0;
    let ga = 0;
    oppMatches.forEach((m) => {
      const isH = m.homeClubId === oppId;
      const st = isH ? m.homeStats : m.awayStats;
      const ost = isH ? m.awayStats : m.homeStats;
      possSum += st.possession;
      xgFor += st.xG;
      xgAg += ost.xG;
      ppdaSum += st.ppda;
      gf += isH ? m.homeGoals : m.awayGoals;
      ga += isH ? m.awayGoals : m.homeGoals;
    });
    recentMetrics = {
      matchesAnalyzed: observedMatchesCount,
      avgPossession: Math.round(possSum / observedMatchesCount),
      avgXgFor: Number((xgFor / observedMatchesCount).toFixed(2)),
      avgXgAgainst: Number((xgAg / observedMatchesCount).toFixed(2)),
      avgPpda: Number((ppdaSum / observedMatchesCount).toFixed(1)),
      goalsFor: gf,
      goalsAgainst: ga,
    };
  }

  // Real squad inspection for opponent weaknesses & key threats
  const oppStarters = oppTactics.slots
    .map((slot) => {
      const p = slot.playerId ? career.players[slot.playerId] : null;
      return p ? { slot, player: p } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const keyPlayers = [...oppStarters]
    .filter((x) => x.slot.position !== 'GK')
    .sort((a, b) => b.player.ca - a.player.ca)
    .slice(0, 4)
    .map(({ slot, player }) => {
      const a = player.attributes;
      let threatNoteId = `Penggerak utama di posisi ${slot.position} (${slot.role})`;
      let threatNoteEn = `Primary threat at ${slot.position} (${slot.role})`;
      if (a.finishing >= 14 && (slot.position === 'ST' || slot.position === 'LW' || slot.position === 'RW')) {
        threatNoteId = `Eksekutor tajam (Finishing ${a.finishing}, Off The Ball ${a.offTheBall}) — kawal ketat di kotak penalti.`;
        threatNoteEn = `Clinical finisher (Finishing ${a.finishing}, Off The Ball ${a.offTheBall}) — tight marking advised.`;
      } else if (a.vision >= 14 || a.passing >= 14) {
        threatNoteId = `Otak kreasi umpan (Vision ${a.vision}, Passing ${a.passing}) — picu pressing sebelum sempat memutar badan.`;
        threatNoteEn = `Primary playmaker (Vision ${a.vision}, Passing ${a.passing}) — trigger press before they turn.`;
      } else if (a.pace >= 15 || a.dribbling >= 14) {
        threatNoteId = `Ancaman dribel & transisi cepat (Pace ${a.pace}, Dribbling ${a.dribbling}) — arahkan ke kaki lemah.`;
        threatNoteEn = `Explosive carrier (Pace ${a.pace}, Dribbling ${a.dribbling}) — show onto weaker foot.`;
      }
      return {
        playerId: player.id,
        name: player.name,
        position: slot.position,
        role: slot.role,
        ca: player.ca,
        threatNoteId,
        threatNoteEn,
      };
    });

  // Derive genuine defensive weaknesses from opponent squad attributes + tactical shape
  const defensiveWeaknessesId: string[] = [];
  const defensiveWeaknessesEn: string[] = [];

  const oppCBs = oppStarters.filter((x) => x.slot.position === 'CB');
  const avgCbPace =
    oppCBs.length > 0
      ? oppCBs.reduce((s, x) => s + x.player.attributes.pace, 0) / oppCBs.length
      : 12;
  const avgCbComposure =
    oppCBs.length > 0
      ? oppCBs.reduce((s, x) => s + x.player.attributes.composure, 0) / oppCBs.length
      : 12;

  if (ti.defensiveLine === 'High' && avgCbPace <= 12.5) {
    defensiveWeaknessesId.push(
      `Garis pertahanan tinggi namun rata-rata kecepatan bek tengah hanya ${avgCbPace.toFixed(1)} — sangat rentan umpan terobosan ke belakang bek.`,
    );
    defensiveWeaknessesEn.push(
      `High defensive line paired with modest CB pace (${avgCbPace.toFixed(1)} avg) — highly vulnerable to balls in behind.`,
    );
  }
  if (ti.playOutFromBack && avgCbComposure <= 12) {
    defensiveWeaknessesId.push(
      `Membangun dari belakang dengan ketenangan bek rata-rata ${avgCbComposure.toFixed(1)} — pressing tinggi ke bek tengah berpeluang memaksa blunder.`,
    );
    defensiveWeaknessesEn.push(
      `Plays out from the back despite ${avgCbComposure.toFixed(1)} avg CB composure — pressing traps on CBs can force turnovers.`,
    );
  }
  const oppShape = analyzeTacticalShape(oppTactics);
  if (oppShape.restDefenseCount <= 2) {
    defensiveWeaknessesId.push(
      'Bek sayap lawan sangat agresif naik — ruang belakang sayap terbuka lebar saat transisi serangan balik.',
    );
    defensiveWeaknessesEn.push(
      'Aggressive advancing full-backs leave wide channels exposed on fast counter-attacks.',
    );
  }
  if (recentMetrics && recentMetrics.avgXgAgainst >= 1.5) {
    defensiveWeaknessesId.push(
      `Catatan aktual ${recentMetrics.matchesAnalyzed} laga: kebobolan rata-rata ${recentMetrics.avgXgAgainst} xG/laga.`,
    );
    defensiveWeaknessesEn.push(
      `Across ${recentMetrics.matchesAnalyzed} observed match(es): conceding ${recentMetrics.avgXgAgainst} xG/match.`,
    );
  }
  if (defensiveWeaknessesId.length === 0) {
    defensiveWeaknessesId.push(
      'Pertahanan relatif seimbang; pancing geseran blok lewat overload sayap dan bola mati terukur.',
    );
    defensiveWeaknessesEn.push(
      'Structurally balanced defense; stretch their block via flank overloads and engineered set pieces.',
    );
  }

  const oppAerialAvg =
    oppStarters.length > 0
      ? oppStarters.reduce((s, x) => s + x.player.attributes.strength, 0) / oppStarters.length
      : 12;

  return {
    opponentClubId: opp.id,
    opponentName: opp.name,
    opponentShortName: opp.shortName,
    fixtureDate: nextFix?.date,
    isHomeForUser: nextFix ? nextFix.homeClubId === career.userClubId : undefined,
    scoutingCoveragePct,
    observedMatchesCount,
    scoutingLimitationsId,
    scoutingLimitationsEn,
    primaryFormation,
    alternativeFormations,
    managerPhilosophyId: DNA_LABELS[dna].id,
    managerPhilosophyEn: DNA_LABELS[dna].en,
    buildUpPatternId: ti.playOutFromBack
      ? `Build-up pendek terstruktur (${ti.buildUpStructure ?? 'BackTwoPivot'}) dengan distribusi kiper ${ti.gkDistribution}.`
      : `Cenderung melewati pressing awal dengan distribusi langsung (${ti.directness}, ${ti.gkDistribution}).`,
    buildUpPatternEn: ti.playOutFromBack
      ? `Structured short build-up (${ti.buildUpStructure ?? 'BackTwoPivot'}) via ${ti.gkDistribution} keeper distribution.`
      : `Bypasses initial press via direct distribution (${ti.directness}, ${ti.gkDistribution}).`,
    attackingPatternId: `Fokus serangan ${ti.attackFocus}, lebar ${ti.width}, tempo ${ti.tempo}${
      ti.overlapFlanks ? ' dengan overlap bek sayap' : ''
    }${ti.underlapFlanks ? ' dan tusukan underlap half-space' : ''}.`,
    attackingPatternEn: `Attack focus ${ti.attackFocus}, ${ti.width} width, ${ti.tempo} tempo${
      ti.overlapFlanks ? ' with full-back overlaps' : ''
    }${ti.underlapFlanks ? ' and half-space underlaps' : ''}.`,
    pressingBehaviorId: `Intensitas pressing ${ti.pressing} dengan garis engagement ${ti.lineOfEngagement} & garis pertahanan ${ti.defensiveLine} (${
      ti.counterPress ? 'aktif counter-press' : 'memilih regroup'
    }).`,
    pressingBehaviorEn: `${ti.pressing} pressing intensity, ${ti.lineOfEngagement} engagement & ${ti.defensiveLine} line (${
      ti.counterPress ? 'active counter-press' : 'drops into regroup'
    }).`,
    transitionPatternId: ti.counterAttack
      ? 'Transisi menyerang vertikal cepat memanfaatkan ruang belakang bek sesaat setelah merebut bola.'
      : 'Transisi terkendali mengamankan umpan pertama untuk membangun penguasaan bola kembali.',
    transitionPatternEn: ti.counterAttack
      ? 'Rapid vertical attacking transitions targeting space behind defenders immediately upon regain.'
      : 'Measured transition securing pass one to re-establish possession control.',
    setPieceThreatId:
      oppAerialAvg >= 13
        ? `Ancaman bola mati fisik tinggi (rata-rata Strength starter ${oppAerialAvg.toFixed(1)}) — waspadai duel udara kotak 6 yard.`
        : `Kekuatan duel fisik standar (${oppAerialAvg.toFixed(1)} avg) — rentan terhadap skema sudut near-post & in-swinger.`,
    setPieceThreatEn:
      oppAerialAvg >= 13
        ? `High aerial set-piece threat (${oppAerialAvg.toFixed(1)} avg starter strength) — reinforce six-yard marking.`
        : `Moderate aerial strength (${oppAerialAvg.toFixed(1)} avg) — vulnerable to near-post in-swinging corners.`,
    defensiveWeaknessesId,
    defensiveWeaknessesEn,
    tacticalTendenciesId: [
      `Mentalitas dasar: ${ti.mentality} | Umpan: ${ti.directness}`,
      ti.preventShortGk ? 'Cenderung mengganggu build-up pendek dari kiper.' : 'Memberi ruang pada sentuhan pertama kiper lawan.',
      ti.getStuckIn ? 'Bermain keras dalam duel tekel (rawan pelanggaran & kartu).' : 'Duel tekel terkontrol menjaga disiplin posisi.',
    ],
    tacticalTendenciesEn: [
      `Base mentality: ${ti.mentality} | Directness: ${ti.directness}`,
      ti.preventShortGk ? 'Presses short goalkeeper build-up aggressively.' : 'Allows initial goalkeeper short distribution.',
      ti.getStuckIn ? 'Aggressive tackling posture (prone to fouls & bookings).' : 'Controlled tackling preserving shape.',
    ],
    behaviorWhenLeadingId:
      'Saat unggul di atas menit 65–70, AI lawan cenderung menurunkan garis pertahanan (Low/Standard), beralih ke Regroup, dan memperlambat tempo untuk mengunci skor.',
    behaviorWhenLeadingEn:
      'When leading past 65–70 mins, opponent AI drops its defensive line, triggers Regroup, and slows tempo to protect the lead.',
    behaviorWhenTrailingId:
      'Saat tertinggal di babak kedua, AI lawan menaikkan mentalitas ke Attacking, menekan Urgent dengan garis tinggi, dan mempercepat umpan vertikal.',
    behaviorWhenTrailingEn:
      'When trailing in the second half, opponent AI escalates to Attacking mentality, Urgent high press, and faster vertical passing.',
    behaviorWhenDrawingId:
      'Saat skor imbang, AI lawan mempertahankan filosofi dasar hingga menit 70 lalu menyesuaikan agresivitas sesuai status kandang/tandang dan xG.',
    behaviorWhenDrawingEn:
      'While level, opponent AI holds base identity until ~70 mins before adjusting risk based on home/away status and live xG.',
    keyPlayers,
    recentMetrics,
  };
}

// ============================================================================
// 3. TACTICAL TRAINING, FAMILIARITY BREAKDOWN & ROLE TRANSITION ENGINE
// ============================================================================

export interface TacticalDrillDefinition {
  id: TacticalDrillFocusId;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
  boosts: Partial<Record<keyof Omit<TacticalFamiliarityBreakdown, 'overall' | 'lastUpdatedWeek'>, number>>;
  roleFamGain: number;
  fatigueCost: number; // 0..15 weekly fatigue added
}

export const TACTICAL_DRILL_CATALOG: TacticalDrillDefinition[] = [
  {
    id: 'BUILD_UP_PROGRESSION',
    nameId: 'Build-Up & Progresi Umpan',
    nameEn: 'Build-Up & Ball Progression',
    descId: 'Melatih pola 3+2 / 2+2 dari kiper, sudut umpan diagonal, dan ketenangan melewati garis tekan pertama.',
    descEn: 'Drills structured 3+2 / 2+2 progression from keeper, diagonal passing angles, and composure under pressure.',
    boosts: { passingTempo: 4.5, formation: 2.5, teamCohesion: 1.8 },
    roleFamGain: 2,
    fatigueCost: 6,
  },
  {
    id: 'HIGH_PRESS_TRAPS',
    nameId: 'Jebakan Pressing & Cover Shadow',
    nameEn: 'Pressing Traps & Cover Shadows',
    descId: 'Sinkronisasi pemicu pressing (trigger), jarak antarlini garis tinggi, dan koordinasi 1–2 presser.',
    descEn: 'Synchronizes pressing triggers, high-line spacing, and disciplined 1–2 presser trapping.',
    boosts: { pressingStructure: 5.0, mentality: 2.0, transitions: 2.0 },
    roleFamGain: 2,
    fatigueCost: 11,
  },
  {
    id: 'COMPACT_BLOCK_DEFENSE',
    nameId: 'Kerapatan Blok & Rest Defense',
    nameEn: 'Compact Block & Rest Defense',
    descId: 'Mengasah pergeseran horizontal blok rendah/menengah serta perlindungan ruang anti-serangan balik.',
    descEn: 'Sharpens horizontal low/mid-block shifting and counter-attack rest-defense protection.',
    boosts: { pressingStructure: 3.5, formation: 3.5, teamCohesion: 2.2 },
    roleFamGain: 2,
    fatigueCost: 7,
  },
  {
    id: 'TRANSITION_REACTIONS',
    nameId: 'Reaksi Transisi 5 Detik',
    nameEn: '5-Second Transition Reactions',
    descId: 'Latihan intensif counter-pressing segera setelah kehilangan bola dan serangan balik vertikal 3 umpan.',
    descEn: 'High-tempo drills for instant counter-pressing upon loss and 3-pass vertical counters on regain.',
    boosts: { transitions: 5.2, mentality: 2.4, passingTempo: 1.8 },
    roleFamGain: 2,
    fatigueCost: 10,
  },
  {
    id: 'POSITIONAL_ROTATIONS',
    nameId: 'Rotasi Posisi & 5 Koridor',
    nameEn: 'Positional Rotations & 5 Channels',
    descId: 'Meningkatkan kecerdasan kolektif pengisian half-space, overlap/underlap, dan kohesi formasi.',
    descEn: 'Elevates collective half-space occupation, overlap/underlap timing, and squad tactical cohesion.',
    boosts: { formation: 4.5, teamCohesion: 3.6, passingTempo: 2.0 },
    roleFamGain: 3,
    fatigueCost: 7,
  },
  {
    id: 'ROLE_SPECIALIZATION',
    nameId: 'Spesialisasi & Adaptasi Peran',
    nameEn: 'Role Specialization & Adaptation',
    descId: 'Mempercepat penguasaan peran individu pemain (Role Familiarity) dan transisi ke peran taktik baru.',
    descEn: 'Accelerates individual Role Familiarity and smooths role-transition adaptation across the XI.',
    boosts: { formation: 2.2, mentality: 2.0, teamCohesion: 2.0 },
    roleFamGain: 6,
    fatigueCost: 6,
  },
  {
    id: 'SET_PIECE_EXECUTION',
    nameId: 'Eksekusi & Pertahanan Bola Mati',
    nameEn: 'Set-Piece Routines & Marking',
    descId: 'Latihan taktis tendangan sudut, tendangan bebas, dan penjagaan zonal tanpa membebani fisik berat.',
    descEn: 'Low-fatigue tactical walkthroughs for corners, free kicks, and defensive box marking.',
    boosts: { teamCohesion: 2.8, mentality: 2.0, pressingStructure: 1.5 },
    roleFamGain: 1,
    fatigueCost: 3,
  },
];

export function ensureFamiliarityBreakdown(club: Club): TacticalFamiliarityBreakdown {
  const base = clamp(Math.round(club?.tactics?.familiarity ?? 68), 25, 100);
  const existing = club?.tacticalFamiliarityBreakdown;
  if (existing) {
    return {
      overall: Number.isFinite(existing.overall) ? existing.overall : base,
      formation: Number.isFinite(existing.formation) ? existing.formation : clamp(base + 3, 25, 100),
      mentality: Number.isFinite(existing.mentality) ? existing.mentality : base,
      passingTempo: Number.isFinite(existing.passingTempo) ? existing.passingTempo : clamp(base - 2, 25, 100),
      pressingStructure: Number.isFinite(existing.pressingStructure) ? existing.pressingStructure : clamp(base - 4, 25, 100),
      transitions: Number.isFinite(existing.transitions) ? existing.transitions : clamp(base - 5, 25, 100),
      teamCohesion: Number.isFinite(existing.teamCohesion) ? existing.teamCohesion : 70,
      lastUpdatedWeek: existing.lastUpdatedWeek,
    };
  }
  return {
    overall: base,
    formation: clamp(base + 3, 25, 100),
    mentality: clamp(base, 25, 100),
    passingTempo: clamp(base - 2, 25, 100),
    pressingStructure: clamp(base - 4, 25, 100),
    transitions: clamp(base - 5, 25, 100),
    teamCohesion: clamp(base - 1, 30, 100),
  };
}

export function ensureTacticalTrainingPlan(club: Club): TacticalTrainingPlan {
  if (club?.tacticalTrainingPlan) return club.tacticalTrainingPlan;
  return {
    primaryFocus: 'POSITIONAL_ROTATIONS',
    secondaryFocus: 'BUILD_UP_PROGRESSION',
    intensity: 'Moderate',
    sessionsCompleted: 0,
    weeklyFatigueLoad: 38,
  };
}

/**
 * Recomputes familiarity realistically when tactics are edited (changes do NOT become 100% instant!).
 */
export function computeFamiliarityAfterTacticalChange(
  prevTactics: TacticsConfig,
  nextTactics: TacticsConfig,
  prevBreakdown: TacticalFamiliarityBreakdown,
  squadPlayers: Player[],
): TacticalFamiliarityBreakdown {
  const avgAdapt =
    squadPlayers.length > 0
      ? squadPlayers.reduce(
          (s, p) =>
            s +
            (p?.tacticalAdaptability ??
              Math.round(((p?.attributes?.decisions ?? 10) + (p?.attributes?.workRate ?? 10)) / 2)),
          0,
        ) / squadPlayers.length
      : 12;
  const adaptMitigation = clamp(1 - (avgAdapt - 10) * 0.03, 0.72, 1.15);

  let form = prevBreakdown.formation ?? 68;
  let ment = prevBreakdown.mentality ?? 68;
  let pass = prevBreakdown.passingTempo ?? 66;
  let press = prevBreakdown.pressingStructure ?? 64;
  let trans = prevBreakdown.transitions ?? 63;
  const coh = prevBreakdown.teamCohesion ?? 70;

  if (prevTactics.formation !== nextTactics.formation) {
    form = clamp(Math.round(form - 13 * adaptMitigation), 28, 100);
  }
  const pti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...prevTactics.teamInstructions };
  const nti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...nextTactics.teamInstructions };

  if (pti.mentality !== nti.mentality) ment = clamp(Math.round(ment - 5 * adaptMitigation), 30, 100);
  if (pti.tempo !== nti.tempo || pti.directness !== nti.directness || pti.buildUpStructure !== nti.buildUpStructure) {
    pass = clamp(Math.round(pass - 6 * adaptMitigation), 30, 100);
  }
  if (
    pti.pressing !== nti.pressing ||
    pti.defensiveLine !== nti.defensiveLine ||
    pti.pressingTrigger !== nti.pressingTrigger ||
    pti.defensiveCompactness !== nti.defensiveCompactness
  ) {
    press = clamp(Math.round(press - 6 * adaptMitigation), 30, 100);
  }
  if (
    pti.counterPress !== nti.counterPress ||
    pti.counterAttack !== nti.counterAttack ||
    pti.transitionBehavior !== nti.transitionBehavior
  ) {
    trans = clamp(Math.round(trans - 6 * adaptMitigation), 30, 100);
  }

  const overall = Math.round((form * 0.25 + ment * 0.15 + pass * 0.2 + press * 0.2 + trans * 0.2));
  return {
    ...prevBreakdown,
    overall: clamp(overall, 28, 100),
    formation: form,
    mentality: ment,
    passingTempo: pass,
    pressingStructure: press,
    transitions: trans,
    teamCohesion: coh,
  };
}

/**
 * Weekly tactical training & familiarity progression tick integrated into seasonEngine.ts.
 * Returns updated club and players map (immutably).
 */
export function applyWeeklyTacticalTrainingTick(
  career: CareerState,
): { updatedClub: Club; updatedPlayers: Record<string, Player> } {
  const club = career.clubs[career.userClubId];
  if (!club) return { updatedClub: club, updatedPlayers: career.players };

  const plan = ensureTacticalTrainingPlan(club);
  if (plan.lastProcessedWeek === career.currentWeek) {
    return { updatedClub: club, updatedPlayers: career.players };
  }

  const breakdown = ensureFamiliarityBreakdown(club);
  const staffBonuses = computeClubStaffBonuses(
    club.id,
    career.staff,
    career.managerProfile,
    club.tactics.activePhilosophyId,
  );
  const coachMult = clamp((staffBonuses.assistantTacticalRating / 75) * (1 + (staffBonuses.alignmentBonusPct ?? 0) / 140), 0.82, 1.38);
  const intensityMult = plan.intensity === 'Intense' ? 1.28 : plan.intensity === 'Light' ? 0.72 : 1.0;

  const primaryDrill =
    TACTICAL_DRILL_CATALOG.find((d) => d.id === plan.primaryFocus) ?? TACTICAL_DRILL_CATALOG[0];
  const secondaryDrill =
    TACTICAL_DRILL_CATALOG.find((d) => d.id === plan.secondaryFocus) ?? TACTICAL_DRILL_CATALOG[1];

  const squad = Object.values(career.players).filter((p) => p.clubId === club.id && !p.isAcademy);
  const avgIQ =
    squad.length > 0
      ? squad.reduce((s, p) => s + computePlayerTacticalIQ(p), 0) / squad.length
      : 65;
  const iqMult = clamp(0.82 + (avgIQ - 50) * 0.008, 0.78, 1.25);
  const totalMult = coachMult * intensityMult * iqMult;

  const addPillar = (
    cur: number,
    key: keyof Omit<TacticalFamiliarityBreakdown, 'overall' | 'lastUpdatedWeek'>,
  ) => {
    const baseGain = (primaryDrill.boosts[key] ?? 1.0) * 0.68 + (secondaryDrill.boosts[key] ?? 0.6) * 0.42;
    // Diminishing returns above 85% for realism
    const dim = cur >= 88 ? 0.45 : cur >= 75 ? 0.72 : 1.0;
    return clamp(Math.round(cur + baseGain * totalMult * dim), 25, 100);
  };

  const nextBreakdown: TacticalFamiliarityBreakdown = {
    formation: addPillar(breakdown.formation, 'formation'),
    mentality: addPillar(breakdown.mentality, 'mentality'),
    passingTempo: addPillar(breakdown.passingTempo, 'passingTempo'),
    pressingStructure: addPillar(breakdown.pressingStructure, 'pressingStructure'),
    transitions: addPillar(breakdown.transitions, 'transitions'),
    teamCohesion: addPillar(breakdown.teamCohesion, 'teamCohesion'),
    overall: 0,
    lastUpdatedWeek: career.currentWeek,
  };
  nextBreakdown.overall = clamp(
    Math.round(
      nextBreakdown.formation * 0.25 +
        nextBreakdown.mentality * 0.15 +
        nextBreakdown.passingTempo * 0.2 +
        nextBreakdown.pressingStructure * 0.2 +
        nextBreakdown.transitions * 0.2,
    ),
    25,
    100,
  );

  // Fatigue impact from tactical drills
  const rawFatigue = Math.round((primaryDrill.fatigueCost * 0.65 + secondaryDrill.fatigueCost * 0.45) * intensityMult);
  const weeklyFatigueLoad = clamp(rawFatigue * 5, 15, 92);
  const playerFitnessDelta = plan.intensity === 'Intense' ? -2 : plan.intensity === 'Light' ? 1 : 0;

  // Progress individual player role familiarity & role transition adaptation
  const slotByPlayerId = new Map<string, PlayerRole>();
  club.tactics.slots.forEach((s) => {
    if (s.playerId) slotByPlayerId.set(s.playerId, s.role);
  });

  const updatedPlayers: Record<string, Player> = { ...career.players };
  const baseRoleGain = (primaryDrill.roleFamGain * 0.7 + secondaryDrill.roleFamGain * 0.35) * intensityMult;

  for (const p of squad) {
    const iqFactor = clamp(0.75 + (computePlayerTacticalIQ(p) - 50) * 0.01, 0.72, 1.32);
    const nextRoleFam = { ...(p.roleFamiliarity ?? {}) };
    const assignedRole = slotByPlayerId.get(p.id);
    if (assignedRole) {
      const curRoleVal = getPlayerRoleFamiliarity(p, assignedRole);
      nextRoleFam[assignedRole] = clamp(Math.round(curRoleVal + baseRoleGain * iqFactor), 15, 100);
    }

    let nextTransition = p.roleTransitionTarget ?? null;
    if (nextTransition) {
      const tGain = Math.round((baseRoleGain * 2.2 + 4) * iqFactor);
      const nextProg = clamp(nextTransition.progress + tGain, 0, 100);
      const curTargetFam = getPlayerRoleFamiliarity(p, nextTransition.targetRole);
      nextRoleFam[nextTransition.targetRole] = clamp(
        Math.round(curTargetFam + Math.max(3, tGain * 0.48)),
        20,
        100,
      );
      nextTransition = nextProg >= 100 ? null : { ...nextTransition, progress: nextProg };
    }

    updatedPlayers[p.id] = {
      ...p,
      fitness: clamp(p.fitness + playerFitnessDelta, 35, 100),
      roleFamiliarity: nextRoleFam,
      roleTransitionTarget: nextTransition,
    };
  }

  const updatedClub: Club = {
    ...club,
    tactics: {
      ...club.tactics,
      familiarity: nextBreakdown.overall,
    },
    tacticalFamiliarityBreakdown: nextBreakdown,
    tacticalTrainingPlan: {
      ...plan,
      sessionsCompleted: plan.sessionsCompleted + 1,
      weeklyFatigueLoad,
      lastProcessedWeek: career.currentWeek,
    },
  };

  return { updatedClub, updatedPlayers };
}

// ============================================================================
// 4. TACTICAL HISTORY TRACKER & AGGREGATOR
// ============================================================================

export function ensureTacticalHistory(career: CareerState): TacticalHistoryState {
  if (career.tacticalHistory) return career.tacticalHistory;
  const club = career.clubs[career.userClubId];
  const entries: TacticalHistoryChangeLog[] = [];
  const familiarityTrend: TacticalHistoryState['familiarityTrend'] = [];

  if (club) {
    // Hydrate baseline from existing recorded user matches without inventing data
    const userMatches = career.matchRecords
      .filter((m) => m.homeClubId === club.id || m.awayClubId === club.id)
      .slice(-20);
    userMatches.forEach((m) => {
      const isH = m.homeClubId === club.id;
      const ug = isH ? m.homeGoals : m.awayGoals;
      const og = isH ? m.awayGoals : m.homeGoals;
      const form = isH ? m.homeFormation : m.awayFormation;
      const snap = isH ? m.homeTacticsSnapshot : m.awayTacticsSnapshot;
      const ust = isH ? m.homeStats : m.awayStats;
      const ost = isH ? m.awayStats : m.homeStats;
      const oppName = career.clubs[isH ? m.awayClubId : m.homeClubId]?.shortName ?? 'OPP';
      const res: 'W' | 'D' | 'L' = ug > og ? 'W' : ug < og ? 'L' : 'D';
      entries.push({
        id: `thist_m_${m.id}`,
        date: m.date,
        week: m.week,
        season: career.season,
        kind: 'MATCH_EVALUATION',
        formation: form,
        mentality: snap?.mentality ?? club.tactics.teamInstructions.mentality,
        pressing: snap?.pressing ?? club.tactics.teamInstructions.pressing,
        familiarity: snap?.familiarity ?? club.tactics.familiarity,
        summaryId: `vs ${oppName} (${ug}-${og}) — ${form} | xG ${ust.xG.toFixed(2)} - ${ost.xG.toFixed(2)}`,
        summaryEn: `vs ${oppName} (${ug}-${og}) — ${form} | xG ${ust.xG.toFixed(2)} - ${ost.xG.toFixed(2)}`,
        matchRecordId: m.id,
        result: res,
        scoreline: `${ug}-${og}`,
        xGFor: ust.xG,
        xGAgainst: ost.xG,
      });
      familiarityTrend.push({
        week: m.week,
        season: career.season,
        date: m.date,
        familiarity: snap?.familiarity ?? club.tactics.familiarity,
        cohesion: club.tacticalFamiliarityBreakdown?.teamCohesion ?? club.tactics.familiarity,
        formation: form,
      });
    });
  }

  return { entries: entries.reverse(), familiarityTrend };
}

export function recordMatchIntoTacticalHistory(
  career: CareerState,
  match: MatchRecord,
): { tacticalHistory: TacticalHistoryState; updatedPlayers: Record<string, Player>; updatedClub: Club } {
  const club = career.clubs[career.userClubId];
  const prevHistory = ensureTacticalHistory(career);
  if (!club || (match.homeClubId !== club.id && match.awayClubId !== club.id)) {
    return { tacticalHistory: prevHistory, updatedPlayers: career.players, updatedClub: club };
  }

  // Idempotency guard so the same match is never logged twice
  if (prevHistory.entries.some((e) => e.matchRecordId === match.id)) {
    return { tacticalHistory: prevHistory, updatedPlayers: career.players, updatedClub: club };
  }

  const analysis = extractMatchTacticalAnalysis(match, club.id, career.clubs, career.players);
  const snap = analysis.isUserHome ? match.homeTacticsSnapshot : match.awayTacticsSnapshot;
  const oppShort = career.clubs[analysis.oppClubId]?.shortName ?? 'OPP';

  const rolesUsed = analysis.userPlayerPerformances
    .map((p) => p.roleUsed)
    .filter((r): r is PlayerRole => Boolean(r));
  const weaknessTags = analysis.diagnoses
    .filter((d) => d.severity !== 'STRENGTH')
    .map((d) => d.category);

  // Match experience genuinely boosts tactical familiarity & role familiarity for players who played
  const prevBreakdown = ensureFamiliarityBreakdown(club);
  const matchGain = analysis.result === 'W' ? 2 : analysis.result === 'D' ? 1 : 1;
  const nextBreakdown: TacticalFamiliarityBreakdown = {
    ...prevBreakdown,
    formation: clamp(prevBreakdown.formation + matchGain, 25, 100),
    mentality: clamp(prevBreakdown.mentality + 1, 25, 100),
    passingTempo: clamp(prevBreakdown.passingTempo + (analysis.passAccuracyPct >= 80 ? 2 : 1), 25, 100),
    pressingStructure: clamp(prevBreakdown.pressingStructure + 1, 25, 100),
    transitions: clamp(prevBreakdown.transitions + 1, 25, 100),
    teamCohesion: clamp(prevBreakdown.teamCohesion + (analysis.result === 'W' ? 2 : 1), 25, 100),
    overall: 0,
  };
  nextBreakdown.overall = clamp(
    Math.round(
      nextBreakdown.formation * 0.25 +
        nextBreakdown.mentality * 0.15 +
        nextBreakdown.passingTempo * 0.2 +
        nextBreakdown.pressingStructure * 0.2 +
        nextBreakdown.transitions * 0.2,
    ),
    25,
    100,
  );

  const updatedPlayers: Record<string, Player> = { ...career.players };
  for (const pr of analysis.userPlayerPerformances) {
    const pl = updatedPlayers[pr.playerId];
    if (!pl || !pr.roleUsed || pr.minutesPlayed < 20) continue;
    const curFam = getPlayerRoleFamiliarity(pl, pr.roleUsed);
    const gain = pr.rating >= 7.2 ? 3 : pr.rating >= 6.4 ? 2 : 1;
    updatedPlayers[pr.playerId] = {
      ...pl,
      roleFamiliarity: {
        ...(pl.roleFamiliarity ?? {}),
        [pr.roleUsed]: clamp(curFam + gain, 15, 100),
      },
    };
  }

  const newEntry: TacticalHistoryChangeLog = {
    id: `thist_m_${match.id}`,
    date: match.date,
    week: match.week,
    season: career.season,
    kind: 'MATCH_EVALUATION',
    formation: analysis.userFormation,
    mentality: snap?.mentality ?? club.tactics.teamInstructions.mentality,
    pressing: snap?.pressing ?? club.tactics.teamInstructions.pressing,
    familiarity: nextBreakdown.overall,
    summaryId: `vs ${oppShort} (${analysis.scoreline}) · ${analysis.userFormation} · xG ${analysis.userStats.xG.toFixed(2)} - ${analysis.oppStats.xG.toFixed(2)}`,
    summaryEn: `vs ${oppShort} (${analysis.scoreline}) · ${analysis.userFormation} · xG ${analysis.userStats.xG.toFixed(2)} - ${analysis.oppStats.xG.toFixed(2)}`,
    matchRecordId: match.id,
    result: analysis.result,
    scoreline: analysis.scoreline,
    xGFor: analysis.userStats.xG,
    xGAgainst: analysis.oppStats.xG,
    rolesUsed,
    weaknessTags,
  };

  const nextTrend = [
    ...prevHistory.familiarityTrend,
    {
      week: match.week,
      season: career.season,
      date: match.date,
      familiarity: nextBreakdown.overall,
      cohesion: nextBreakdown.teamCohesion,
      formation: analysis.userFormation,
    },
  ].slice(-40);

  const updatedClub: Club = {
    ...club,
    tactics: {
      ...club.tactics,
      familiarity: nextBreakdown.overall,
    },
    tacticalFamiliarityBreakdown: nextBreakdown,
  };

  return {
    tacticalHistory: {
      entries: [newEntry, ...prevHistory.entries].slice(0, 80),
      familiarityTrend: nextTrend,
    },
    updatedPlayers,
    updatedClub,
  };
}

export interface TacticalHistorySummary {
  formationPerformance: Array<{
    formation: FormationId;
    matches: number;
    wins: number;
    draws: number;
    losses: number;
    winRatePct: number;
    avgXgFor: number;
    avgXgAgainst: number;
  }>;
  topRolesUsed: Array<{ role: PlayerRole; count: number }>;
  recurringWeaknesses: Array<{ category: string; count: number }>;
  bestCombinationLabel: string | null;
}

export function summarizeTacticalHistory(history: TacticalHistoryState): TacticalHistorySummary {
  const matchEntries = history.entries.filter((e) => e.kind === 'MATCH_EVALUATION');
  const byForm = new Map<
    FormationId,
    { matches: number; wins: number; draws: number; losses: number; xgF: number; xgA: number }
  >();
  const roleCount = new Map<PlayerRole, number>();
  const weakCount = new Map<string, number>();
  const comboMap = new Map<string, { pts: number; matches: number }>();

  matchEntries.forEach((e) => {
    const cur = byForm.get(e.formation) ?? { matches: 0, wins: 0, draws: 0, losses: 0, xgF: 0, xgA: 0 };
    cur.matches += 1;
    if (e.result === 'W') cur.wins += 1;
    else if (e.result === 'D') cur.draws += 1;
    else cur.losses += 1;
    cur.xgF += e.xGFor ?? 0;
    cur.xgA += e.xGAgainst ?? 0;
    byForm.set(e.formation, cur);

    (e.rolesUsed ?? []).forEach((r) => roleCount.set(r, (roleCount.get(r) ?? 0) + 1));
    (e.weaknessTags ?? []).forEach((w) => weakCount.set(w, (weakCount.get(w) ?? 0) + 1));

    const comboKey = `${e.formation} · ${e.mentality} · ${e.pressing} Press`;
    const c = comboMap.get(comboKey) ?? { pts: 0, matches: 0 };
    c.matches += 1;
    c.pts += e.result === 'W' ? 3 : e.result === 'D' ? 1 : 0;
    comboMap.set(comboKey, c);
  });

  const formationPerformance = [...byForm.entries()]
    .map(([formation, d]) => ({
      formation,
      matches: d.matches,
      wins: d.wins,
      draws: d.draws,
      losses: d.losses,
      winRatePct: Math.round((d.wins / Math.max(1, d.matches)) * 100),
      avgXgFor: Number((d.xgF / Math.max(1, d.matches)).toFixed(2)),
      avgXgAgainst: Number((d.xgA / Math.max(1, d.matches)).toFixed(2)),
    }))
    .sort((a, b) => b.matches - a.matches);

  const topRolesUsed = [...roleCount.entries()]
    .map(([role, count]) => ({ role, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const recurringWeaknesses = [...weakCount.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const bestCombo = [...comboMap.entries()]
    .filter(([, v]) => v.matches >= 1)
    .sort((a, b) => b[1].pts / b[1].matches - a[1].pts / a[1].matches)[0];

  return {
    formationPerformance,
    topRolesUsed,
    recurringWeaknesses,
    bestCombinationLabel: bestCombo
      ? `${bestCombo[0]} (${(bestCombo[1].pts / bestCombo[1].matches).toFixed(2)} PPG / ${bestCombo[1].matches} laga)`
      : null,
  };
}

// ============================================================================
// 5. TACTICAL AI ADVISOR GROUNDED CONTEXT & LOCAL DETERMINISTIC ENGINE
// ============================================================================

export interface TacticalAdvisorStructuredResponse {
  source: 'GEMINI_AI' | 'LOCAL_ENGINE';
  diagnosis: string;
  supportingEvidence: string[];
  recommendation: string;
  tradeOffs: string[];
  alternatives: string[];
  dataSufficiencyNote?: string;
}

export function buildGroundedTacticalAdvisorPayload(career: CareerState) {
  const club = career.clubs[career.userClubId];
  if (!club) return null;
  const tactics = normalizeTactics(club.tactics);
  const shape = analyzeTacticalShape(tactics);
  const tradeOffs = evaluateTeamInstructionTradeOffs(tactics);
  const fam = ensureFamiliarityBreakdown(club);
  const setupDiagnoses = diagnoseCurrentClubTactics(career);

  const startingXI = tactics.slots.map((slot) => {
    const p = slot.playerId ? career.players[slot.playerId] : null;
    if (!p) return { slot: slot.position, role: slot.role, player: null };
    const roleEval = evaluatePlayerRoleIntelligence(p, slot.role, slot.position, tactics.teamInstructions);
    return {
      name: p.name,
      age: p.age,
      naturalPosition: p.position,
      assignedPosition: slot.position,
      role: slot.role,
      duty: slot.duty,
      ca: p.ca,
      fitness: p.fitness,
      morale: p.morale,
      roleSuitabilityPct: roleEval.overallSuitability,
      roleFamiliarityPct: roleEval.roleFamiliarity,
      tacticalIQ: roleEval.tacticalIQ,
      keyAttributes: {
        finishing: p.attributes.finishing,
        passing: p.attributes.passing,
        dribbling: p.attributes.dribbling,
        tackling: p.attributes.tackling,
        vision: p.attributes.vision,
        decisions: p.attributes.decisions,
        positioning: p.attributes.positioning,
        offTheBall: p.attributes.offTheBall,
        composure: p.attributes.composure,
        pace: p.attributes.pace,
        stamina: p.attributes.stamina,
        workRate: p.attributes.workRate,
      },
      warnings: roleEval.warningsEn,
    };
  });

  const recentMatches = career.matchRecords
    .filter((m) => m.homeClubId === club.id || m.awayClubId === club.id)
    .slice(-5)
    .map((m) => {
      const a = extractMatchTacticalAnalysis(m, club.id, career.clubs, career.players);
      return {
        date: m.date,
        opponent: a.oppClubName,
        result: a.result,
        scoreline: a.scoreline,
        userFormation: a.userFormation,
        oppFormation: a.oppFormation,
        possession: a.userStats.possession,
        xGFor: a.userStats.xG,
        xGAgainst: a.oppStats.xG,
        xAFor: a.userXA,
        shotsFor: a.userStats.shots,
        shotsAgainst: a.oppStats.shots,
        passAccuracyPct: a.passAccuracyPct,
        progressivePasses: a.userStats.progressivePasses,
        progressiveCarries: a.progressiveCarries,
        ppda: a.userStats.ppda,
        fieldTiltPct: a.fieldTiltPct,
        pressingEfficiencyPct: a.pressingEfficiencyPct,
        turnovers: a.turnovers,
        transitionStats: a.transitionStats,
        setPieceStats: a.setPieceStats,
        topDiagnoses: a.diagnoses.map((d) => ({
          severity: d.severity,
          problem: d.problemEn,
          evidence: d.evidenceEn,
        })),
      };
    });

  const nextOpponent = generateOppositionScoutingReport(career);

  return {
    club: {
      name: club.name,
      season: career.season,
      week: career.currentWeek,
      date: career.currentDate,
    },
    activeTactics: {
      formation: tactics.formation,
      teamInstructions: tactics.teamInstructions,
      familiarityBreakdown: fam,
      inPossessionShape: shape.inPossessionShapeLabel,
      restDefenseCount: shape.restDefenseCount,
      boxPresenceCount: shape.boxPresenceCount,
      staminaLoadIndex: tradeOffs.staminaLoadIndex,
      counterVulnerabilityIndex: tradeOffs.counterVulnerabilityIndex,
      instructionConflicts: tradeOffs.items.filter((i) => i.kind === 'CONFLICT').map((i) => i.titleEn),
    },
    startingXI,
    setupDiagnoses: setupDiagnoses.map((d) => ({
      severity: d.severity,
      problem: d.problemEn,
      evidence: d.evidenceEn,
      recommendation: d.recommendationEn,
    })),
    recentMatchesCount: recentMatches.length,
    recentMatches,
    nextOpponent: nextOpponent
      ? {
          name: nextOpponent.opponentName,
          primaryFormation: nextOpponent.primaryFormation,
          observedMatchesCount: nextOpponent.observedMatchesCount,
          scoutingCoveragePct: nextOpponent.scoutingCoveragePct,
          scoutingLimitations: nextOpponent.scoutingLimitationsEn,
          philosophy: nextOpponent.managerPhilosophyEn,
          pressingBehavior: nextOpponent.pressingBehaviorEn,
          buildUpPattern: nextOpponent.buildUpPatternEn,
          defensiveWeaknesses: nextOpponent.defensiveWeaknessesEn,
          keyPlayers: nextOpponent.keyPlayers.map((kp) => `${kp.name} (${kp.position}/${kp.role}, CA ${kp.ca})`),
          recentMetrics: nextOpponent.recentMetrics,
        }
      : null,
  };
}

/**
 * Instant deterministic local advisor response strictly grounded in actual CareerState data.
 */
export function generateLocalAdvisorResponse(
  career: CareerState,
  lang: 'id' | 'en',
): TacticalAdvisorStructuredResponse {
  const club = career.clubs[career.userClubId];
  if (!club) {
    return {
      source: 'LOCAL_ENGINE',
      diagnosis: lang === 'id' ? 'Data klub tidak ditemukan.' : 'Club data unavailable.',
      supportingEvidence: [],
      recommendation: '',
      tradeOffs: [],
      alternatives: [],
      dataSufficiencyNote: lang === 'id' ? 'Data belum mencukupi.' : 'Insufficient data.',
    };
  }

  const userMatches = career.matchRecords.filter(
    (m) => m.homeClubId === club.id || m.awayClubId === club.id,
  );
  const latestMatch = userMatches[userMatches.length - 1];
  const setupDiags = diagnoseCurrentClubTactics(career);

  if (!latestMatch) {
    const primary = setupDiags[0];
    return {
      source: 'LOCAL_ENGINE',
      diagnosis: primary
        ? lang === 'id'
          ? primary.problemId
          : primary.problemEn
        : lang === 'id'
        ? `Struktur dasar ${club.tactics.formation} siap diuji — belum ada data laga kompetitif.`
        : `Base ${club.tactics.formation} structure ready — no competitive match data recorded yet.`,
      supportingEvidence: [
        ...(primary ? [lang === 'id' ? primary.evidenceId : primary.evidenceEn] : []),
        lang === 'id'
          ? `Tactical Familiarity saat ini ${club.tactics.familiarity}% pada formasi ${club.tactics.formation}.`
          : `Current Tactical Familiarity is ${club.tactics.familiarity}% in ${club.tactics.formation}.`,
      ],
      recommendation: primary
        ? lang === 'id'
          ? primary.recommendationId
          : primary.recommendationEn
        : lang === 'id'
        ? 'Mainkan minimal 1–2 pertandingan agar mesin analisis dapat mengevaluasi xG, PPDA, turnovers, dan peran aktual.'
        : 'Play at least 1–2 matches so the engine can evaluate actual xG, PPDA, turnovers, and role outputs.',
      tradeOffs: primary ? [lang === 'id' ? primary.riskId : primary.riskEn] : [],
      alternatives: [
        lang === 'id'
          ? 'Gunakan Tactical Training untuk menaikkan Familiarity sebelum laga kompetitif pertama.'
          : 'Run Tactical Training sessions to lift familiarity ahead of your first competitive match.',
      ],
      dataSufficiencyNote:
        lang === 'id'
          ? 'Belum ada rekaman pertandingan musim ini; analisis hanya berdasarkan struktur papan taktik & atribut skuad saat ini.'
          : 'No match recordings exist yet this season; assessment is strictly limited to current squad attributes and tactical shape.',
    };
  }

  const analysis = extractMatchTacticalAnalysis(latestMatch, club.id, career.clubs, career.players);
  const topDiag = analysis.diagnoses[0];

  return {
    source: 'LOCAL_ENGINE',
    diagnosis: lang === 'id' ? topDiag.problemId : topDiag.problemEn,
    supportingEvidence: [
      lang === 'id' ? topDiag.evidenceId : topDiag.evidenceEn,
      lang === 'id'
        ? `Laga terakhir vs ${analysis.oppClubName} (${analysis.scoreline}): xG ${analysis.userStats.xG.toFixed(2)} - ${analysis.oppStats.xG.toFixed(2)}, Penguasaan ${analysis.userStats.possession}%, PPDA ${analysis.userStats.ppda.toFixed(1)}.`
        : `Last match vs ${analysis.oppClubName} (${analysis.scoreline}): xG ${analysis.userStats.xG.toFixed(2)} - ${analysis.oppStats.xG.toFixed(2)}, Possession ${analysis.userStats.possession}%, PPDA ${analysis.userStats.ppda.toFixed(1)}.`,
    ],
    recommendation: lang === 'id' ? topDiag.recommendationId : topDiag.recommendationEn,
    tradeOffs: [lang === 'id' ? topDiag.riskId : topDiag.riskEn],
    alternatives: analysis.diagnoses
      .slice(1, 3)
      .map((d) => (lang === 'id' ? `${d.problemId}: ${d.recommendationId}` : `${d.problemEn}: ${d.recommendationEn}`)),
    dataSufficiencyNote: !analysis.hasFullEventTelemetry
      ? lang === 'id'
        ? 'Laga terakhir menggunakan format telemetry lama (tanpa data carries/turnovers v2); laga berikutnya akan merekam telemetry penuh.'
        : 'Latest match uses legacy telemetry format (missing v2 carries/turnovers); upcoming matches record full telemetry.'
      : undefined,
  };
}

// ============================================================================
// VERIFIED UNIFIED TACTICAL SYNERGY, VULNERABILITY & ATTRIBUTE ENGINE
// (100% Save-Compatible with Safe Fallbacks & Strict <= +25% Modifier Cap)
// ============================================================================

export const MAX_TACTICAL_BONUS_CAP = 0.25; // Hard +25% ceiling on combined xG & pass accuracy bonuses

export function clampTacticalBonus(bonus: number, min = -0.25, max = MAX_TACTICAL_BONUS_CAP): number {
  if (!Number.isFinite(bonus)) return 0;
  return Math.max(min, Math.min(max, bonus));
}

export function getPlayerAggression(p?: Player | null): number {
  const a = p?.attributes;
  if (!a) return 10;
  const base =
    (a.tackling ?? 10) * 0.32 +
    (a.workRate ?? 10) * 0.28 +
    (a.determination ?? 10) * 0.22 +
    (a.strength ?? 10) * 0.18;
  const traitAdd = p?.traits?.includes('MarksTightly') ? 1.4 : 0;
  return clamp(Math.round(base + traitAdd), 1, 20);
}

export function getPlayerAnticipation(p?: Player | null): number {
  const a = p?.attributes;
  if (!a) return 10;
  return clamp(
    Math.round(
      (a.positioning ?? 10) * 0.30 +
        (a.decisions ?? 10) * 0.30 +
        (a.offTheBall ?? 10) * 0.25 +
        (a.vision ?? 10) * 0.15,
    ),
    1,
    20,
  );
}

export function getPlayerTeamwork(p?: Player | null): number {
  const a = p?.attributes;
  if (!a) return 10;
  const base =
    (a.workRate ?? 10) * 0.38 +
    (a.decisions ?? 10) * 0.24 +
    (a.passing ?? 10) * 0.20 +
    (a.positioning ?? 10) * 0.18;
  const leaderBonus =
    (p?.leadershipTraining ? 1.2 : 0) +
    (p?.traits?.includes('DictatesTempo') ? 0.8 : 0);
  return clamp(Math.round(base + leaderBonus), 1, 20);
}

export function getPlayerProfessionalism(p?: Player | null): number {
  const a = p?.attributes;
  if (!a) return 10;
  const base =
    (a.determination ?? 10) * 0.34 +
    (a.workRate ?? 10) * 0.28 +
    (a.composure ?? 10) * 0.20 +
    (a.decisions ?? 10) * 0.18;
  const extra =
    (p?.leadershipTraining ? 1.2 : 0) +
    ((p?.tacticalAdaptability ?? 11) >= 15 ? 0.8 : 0);
  return clamp(Math.round(base + extra), 1, 20);
}

export function getPlayerSetPieceSpecialistScore(p?: Player | null): number {
  const a = p?.attributes;
  if (!a) return 10;
  const base =
    (a.crossing ?? 10) * 0.34 +
    (a.passing ?? 10) * 0.26 +
    (a.longShots ?? 10) * 0.18 +
    (a.composure ?? 10) * 0.12 +
    (a.vision ?? 10) * 0.10;
  const deadBallBonus =
    (p?.traits?.includes('CurlsBall') ? 1.8 : 0) +
    (p?.traits?.includes('LongRangeShots') ? 0.7 : 0);
  return clamp(Math.round(base + deadBallBonus), 1, 20);
}

export interface TacticalSynergySignal {
  id: string;
  kind: 'SYNERGY' | 'WARNING';
  severity: 'HIGH' | 'MEDIUM' | 'POSITIVE';
  titleId: string;
  titleEn: string;
  detailId: string;
  detailEn: string;
  badgeText: string;
}

export interface TacticalMatchupProfile {
  signals: TacticalSynergySignal[];
  // Clamped in-match modifiers (combined bonuses strictly <= +25%)
  sweeperPressResistanceBonus: number; // 0..0.15
  destroyerPlaymakerBonus: number; // 0..0.15
  counterSpineThroughBallBonus: number; // 0..0.12
  lastShoulderSpaceModifier: number; // -0.20..+0.12
  falseNineBoxArrivalBonus: number; // 0..0.14
  widePlaymakerHalfSpaceBonus: number; // 0..0.12
  shadowStrikerDoublePivotGoalBonus: number; // 0..0.20
  shadowStrikerStaminaSaveMult: number; // 0.82..1.0
  deepAmMisfitPlayerIds: string[];
  slowCbHighLineRiskBonus: number; // 0..0.25 (opponent breakthrough boost)
  slowCbAvgPace: number | null;
  oppFastForwardMaxPace: number | null;
  invertedFbCentralControlBonus: number; // 0..0.10
  invertedFbFlankExposed: boolean;
  gegenpressWorkRateBonus: number; // -0.14..+0.15
  setPieceSpecialistId: string | null;
  setPieceSpecialistName: string | null;
  setPieceSpecialistRating: number;
  setPieceLowBlockAerialBonus: number; // 0..0.15
  opponentIsLowBlock: boolean;
  opponentIsBackThree: boolean;
  opponentIsGegenpress: boolean;
  opponentUsesManMarking: boolean;
  // Clamped aggregate ceilings (<= +25%)
  clampedTeamPassAccuracyBonus: number;
  clampedTeamShotXgBonus: number;
}

const BACK_THREE_FORMATIONS = new Set<FormationId>([
  '3-5-2',
  '3-4-2-1',
  '5-3-2',
  '3-2-4-1',
]);

export function analyzeTacticalSynergiesAndRisks(
  tacticsInput: TacticsConfig | undefined | null,
  players: Record<string, Player> | undefined | null,
  club?: Club | null,
  opponentClub?: Club | null,
  opponentTacticsInput?: TacticsConfig | null,
): TacticalMatchupProfile {
  const fallbackTactics: TacticsConfig = {
    formation: '4-2-3-1',
    slots: [],
    benchIds: [],
    teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS },
    familiarity: 65,
  };
  const tactics = normalizeTactics(tacticsInput ?? fallbackTactics);
  const ti = tactics.teamInstructions ?? DEFAULT_TEAM_INSTRUCTIONS;
  const slots = Array.isArray(tactics.slots) ? tactics.slots : [];
  const playersMap = players ?? {};

  const oppTactics = opponentTacticsInput
    ? normalizeTactics(opponentTacticsInput)
    : opponentClub?.tactics
    ? normalizeTactics(opponentClub.tactics)
    : null;
  const oppTi = oppTactics?.teamInstructions ?? null;
  const oppSlots = Array.isArray(oppTactics?.slots) ? oppTactics!.slots : [];

  const signals: TacticalSynergySignal[] = [];

  const resolvedSlots = slots.map((slot) => ({
    slot,
    player: slot.playerId ? playersMap[slot.playerId] ?? null : null,
  }));

  const oppResolvedSlots = oppSlots.map((slot) => ({
    slot,
    player: slot.playerId ? playersMap[slot.playerId] ?? null : null,
  }));

  const repGap =
    club && opponentClub ? (club.reputation ?? 60) - (opponentClub.reputation ?? 60) : 0;

  const opponentIsLowBlock = Boolean(
    oppTi &&
      (oppTi.defensiveLine === 'Low' ||
        oppTi.mentality === 'Very Defensive' ||
        oppTi.mentality === 'Defensive' ||
        (repGap >= 12 && oppTi.defensiveLine !== 'High')),
  );
  const opponentIsBackThree = Boolean(
    oppTactics && BACK_THREE_FORMATIONS.has(oppTactics.formation),
  );
  const opponentIsGegenpress = Boolean(
    oppTi &&
      (oppTi.pressing === 'Urgent' ||
        (oppTi.pressing === 'High' && oppTi.counterPress) ||
        oppTactics?.activePhilosophyId === 'gegenpress'),
  );
  const opponentUsesManMarking = oppSlots.some((s) => Boolean(s.instructions?.markTighter));

  // 1. Sweeper Keeper (Ball-Playing) +15% press resistance against Gegenpress
  let sweeperPressResistanceBonus = 0;
  const gkEntry = resolvedSlots.find((e) => e.slot.position === 'GK');
  if (gkEntry?.player && gkEntry.slot.role === 'Sweeper Keeper' && ti.playOutFromBack) {
    const gka = gkEntry.player.attributes;
    const skAvg = ((gka?.passing ?? 10) + (gka?.vision ?? 10) + (gka?.composure ?? 10)) / 3;
    const gkDistAvg = ((gka?.distribution ?? 10) + (gka?.composure ?? 10) + (gka?.passing ?? 10)) / 3;
    if (skAvg >= 14 || gkDistAvg >= 14.5) {
      sweeperPressResistanceBonus = 0.15;
      signals.push({
        id: 'sweeper_keeper_press_resist',
        kind: 'SYNERGY',
        severity: 'POSITIVE',
        titleId: 'Sweeper Keeper Tahan Pressing',
        titleEn: 'Ball-Playing Sweeper Keeper',
        detailId: `${gkEntry.player.name} memberi +15% ketahanan pressing saat bangun serangan dari belakang${opponentIsGegenpress ? ' menghadapi Gegenpress lawan' : ''}.`,
        detailEn: `${gkEntry.player.name} grants +15% press resistance when playing out from the back${opponentIsGegenpress ? ' vs opponent Gegenpress' : ''}.`,
        badgeText: '+15% Press Resist',
      });
    }
  }

  // 2. "The Destroyer" (BWM) + Deep-Lying Playmaker / Regista Shield
  let destroyerPlaymakerBonus = 0;
  const bwmEntry = resolvedSlots.find(
    (e) =>
      e.player &&
      e.slot.role === 'Ball-Winning Midfielder' &&
      (e.player.attributes?.tackling ?? 10) >= 15 &&
      (e.player.attributes?.workRate ?? 10) >= 15,
  );
  const deepPlaymakerEntry = resolvedSlots.find(
    (e) =>
      e.player &&
      (e.slot.role === 'Deep-Lying Playmaker' || e.slot.role === 'Regista') &&
      (e.player.attributes?.vision ?? 10) >= 15 &&
      (e.player.attributes?.passing ?? 10) >= 15,
  );
  if (bwmEntry?.player && deepPlaymakerEntry?.player) {
    destroyerPlaymakerBonus = 0.15;
    signals.push({
      id: 'destroyer_playmaker_shield',
      kind: 'SYNERGY',
      severity: 'POSITIVE',
      titleId: 'Perisai Destroyer + Regista/DLP',
      titleEn: 'Destroyer + Regista/DLP Shield',
      detailId: `${bwmEntry.player.name} melindungi ${deepPlaymakerEntry.player.name}, memberi +15% kebebasan umpan kunci & build-up.`,
      detailEn: `${bwmEntry.player.name} shields ${deepPlaymakerEntry.player.name}, granting +15% key-pass & build-up freedom.`,
      badgeText: '+15% Key Pass',
    });
  }

  // High-aggression Destroyer card warning if Get Stuck In / Tackle Harder is active
  const aggressiveBwm = resolvedSlots.find(
    (e) =>
      e.player &&
      e.slot.role === 'Ball-Winning Midfielder' &&
      getPlayerAggression(e.player) >= 15 &&
      (Boolean(e.slot.instructions?.tackleHarder) || Boolean(ti.getStuckIn)),
  );
  if (aggressiveBwm?.player) {
    signals.push({
      id: 'destroyer_card_risk',
      kind: 'WARNING',
      severity: 'MEDIUM',
      titleId: 'Risiko Kartu Destroyer Agresif',
      titleEn: 'Aggressive Destroyer Card Risk',
      detailId: `${aggressiveBwm.player.name} (Agresivitas ${getPlayerAggression(aggressiveBwm.player)}) memakai Tekel Keras — waspadai kartu kuning/merah di babak kedua.`,
      detailEn: `${aggressiveBwm.player.name} (Aggression ${getPlayerAggression(aggressiveBwm.player)}) on Hard Tackling — high 2nd-half booking/red-card risk.`,
      badgeText: 'Card Risk',
    });
  }

  // 3. Striker Off-Ball Roles: Last Shoulder vs False Nine & Counter Spine
  let counterSpineThroughBallBonus = 0;
  let lastShoulderSpaceModifier = 0;
  let falseNineBoxArrivalBonus = 0;

  const lastShoulderEntry = resolvedSlots.find(
    (e) =>
      e.player &&
      (e.slot.role === 'Last Shoulder' ||
        ((e.slot.role === 'Advanced Forward' || e.slot.role === 'Poacher') &&
          (e.player.attributes?.pace ?? 10) >= 15 &&
          (e.player.attributes?.offTheBall ?? 10) >= 14)),
  );
  const anyPlaymakerEntry = resolvedSlots.find(
    (e) =>
      e.player &&
      (e.slot.role === 'Deep-Lying Playmaker' ||
        e.slot.role === 'Regista' ||
        e.slot.role === 'Advanced Playmaker' ||
        e.slot.role === 'Wide Playmaker'),
  );
  const anyBwmEntry = resolvedSlots.find(
    (e) => e.player && e.slot.role === 'Ball-Winning Midfielder',
  );

  if (lastShoulderEntry?.player) {
    if (opponentIsLowBlock) {
      lastShoulderSpaceModifier = -0.2;
      signals.push({
        id: 'last_shoulder_low_block_squeeze',
        kind: 'WARNING',
        severity: 'MEDIUM',
        titleId: 'Ruang Last Shoulder Menyempit vs Low Block',
        titleEn: 'Last Shoulder Squeezed vs Low Block',
        detailId: `Lawan bertahan dalam (Low Block) sehingga ruang lari ${lastShoulderEntry.player.name} menyusut -20%. Pertimbangkan Target Forward, Poacher, atau False Nine.`,
        detailEn: `Opponent Low Block shrinks ${lastShoulderEntry.player.name}'s space behind by -20%. Consider Target Forward, Poacher, or False Nine.`,
        badgeText: '-20% Space',
      });
    } else if (oppTi?.defensiveLine === 'High') {
      lastShoulderSpaceModifier = 0.12;
      signals.push({
        id: 'last_shoulder_vs_high_line',
        kind: 'SYNERGY',
        severity: 'POSITIVE',
        titleId: 'Last Shoulder Eksploitasi Garis Tinggi',
        titleEn: 'Last Shoulder Exploits High Line',
        detailId: `${lastShoulderEntry.player.name} siap menyerang ruang di belakang garis pertahanan tinggi lawan.`,
        detailEn: `${lastShoulderEntry.player.name} is poised to burst behind the opponent's High Defensive Line.`,
        badgeText: '+12% Breakaway',
      });
    }

    if (anyBwmEntry?.player && anyPlaymakerEntry?.player && !opponentIsLowBlock) {
      counterSpineThroughBallBonus = 0.12;
      signals.push({
        id: 'counter_spine_trio',
        kind: 'SYNERGY',
        severity: 'POSITIVE',
        titleId: 'Poros Transisi: BWM + Playmaker + Last Shoulder',
        titleEn: 'Counter Spine: BWM + Playmaker + Last Shoulder',
        detailId: `Kombinasi ${anyBwmEntry.player.name}, ${anyPlaymakerEntry.player.name}, dan ${lastShoulderEntry.player.name} meningkatkan akurasi umpan terobosan serangan balik.`,
        detailEn: `${anyBwmEntry.player.name}, ${anyPlaymakerEntry.player.name}, and ${lastShoulderEntry.player.name} boost through-ball counter accuracy.`,
        badgeText: '+12% Through-Ball',
      });
    }
  }

  const falseNineEntry = resolvedSlots.find((e) => e.player && e.slot.role === 'False Nine');
  const hasLateArrivingCm = resolvedSlots.some(
    (e) => e.player && (e.slot.position === 'CM' || e.slot.position === 'AM'),
  );
  if (falseNineEntry?.player && hasLateArrivingCm) {
    const extraVsShape = opponentIsBackThree || opponentUsesManMarking;
    falseNineBoxArrivalBonus = extraVsShape ? 0.14 : 0.08;
    signals.push({
      id: 'false_nine_box_arrival',
      kind: 'SYNERGY',
      severity: 'POSITIVE',
      titleId: extraVsShape
        ? 'False 9 Bongkar 3 Bek / Man-Marking'
        : 'False 9 Buka Ruang Tusukan Gelandang',
      titleEn: extraVsShape
        ? 'False 9 Unlocks Back-3 / Man-Marking'
        : 'False 9 Creates CM Box-Arrival Space',
      detailId: `${falseNineEntry.player.name} menarik CB keluar posisi agar CM dapat menusuk terlambat ke kotak penalti.`,
      detailEn: `${falseNineEntry.player.name} drags CBs out of shape, creating late box-arrival lanes for CMs.`,
      badgeText: extraVsShape ? '+14% Late Runs' : '+8% Late Runs',
    });
  }

  // 4. Wide Playmaker (LW / RW) half-space creativity
  let widePlaymakerHalfSpaceBonus = 0;
  const widePlaymakerEntry = resolvedSlots.find(
    (e) =>
      e.player &&
      (e.slot.position === 'LW' || e.slot.position === 'RW') &&
      e.slot.role === 'Wide Playmaker',
  );
  if (widePlaymakerEntry?.player) {
    const wa = widePlaymakerEntry.player.attributes;
    const wpBrain =
      ((wa?.vision ?? 10) +
        (wa?.passing ?? 10) +
        (wa?.decisions ?? 10) +
        (wa?.composure ?? 10)) /
      4;
    if (wpBrain >= 13) {
      widePlaymakerHalfSpaceBonus = 0.12;
      signals.push({
        id: 'wide_playmaker_halfspace',
        kind: 'SYNERGY',
        severity: 'POSITIVE',
        titleId: 'Wide Playmaker Pengendali Half-Space',
        titleEn: 'Half-Space Wide Playmaker',
        detailId: `${widePlaymakerEntry.player.name} menusuk half-space untuk melepas umpan terobosan & tembakan melengkung meski kecepatan moderat.`,
        detailEn: `${widePlaymakerEntry.player.name} drifts into the half-space to unlock defenses with through-balls & curling shots.`,
        badgeText: '+12% Half-Space',
      });
    }
  }

  // 5. Shadow Striker (AM) + Double Pivot (2 DM) Synergy & Goal-Scoring AM Misfit at DM
  let shadowStrikerDoublePivotGoalBonus = 0;
  let shadowStrikerStaminaSaveMult = 1.0;
  const dmSlots = resolvedSlots.filter((e) => e.slot.position === 'DM' && e.player);
  const shadowStrikerEntry = resolvedSlots.find(
    (e) => e.player && e.slot.position === 'AM' && e.slot.role === 'Shadow Striker',
  );
  if (shadowStrikerEntry?.player && dmSlots.length >= 2) {
    shadowStrikerDoublePivotGoalBonus = 0.2;
    shadowStrikerStaminaSaveMult = 0.82;
    signals.push({
      id: 'shadow_striker_double_pivot',
      kind: 'SYNERGY',
      severity: 'POSITIVE',
      titleId: 'Sinergi Shadow Striker + Double Pivot',
      titleEn: 'Shadow Striker + Double Pivot',
      detailId: `Dua DM melindungi ${shadowStrikerEntry.player.name}: hemat stamina bertahan & +20% peluang gol tusukan terlambat.`,
      detailEn: `Double DM pivot shields ${shadowStrikerEntry.player.name}: lower defensive fatigue & +20% late box-crashing goal threat.`,
      badgeText: '+20% Box Threat',
    });
  }

  const deepAmMisfitPlayerIds: string[] = [];
  for (const dm of dmSlots) {
    if (!dm.player) continue;
    const isNaturalAm = dm.player.position === 'AM';
    const avgScoring =
      ((dm.player.attributes?.finishing ?? 10) + (dm.player.attributes?.offTheBall ?? 10)) / 2;
    if (isNaturalAm && avgScoring >= 14) {
      deepAmMisfitPlayerIds.push(dm.player.id);
      signals.push({
        id: `deep_am_misfit_${dm.player.id}`,
        kind: 'WARNING',
        severity: 'MEDIUM',
        titleId: `AM Produktif Dipaksa Bermain di DM`,
        titleEn: `Goal-Scoring AM Forced into DM`,
        detailId: `${dm.player.name} (Fin/OTB ${avgScoring.toFixed(1)}) kehilangan daya serang & lebih cepat lelah jika ditaruh di posisi DM.`,
        detailEn: `${dm.player.name} (Fin/OTB ${avgScoring.toFixed(1)}) loses attacking output and fatigues faster in a deep DM slot.`,
        badgeText: 'Out of Role',
      });
    }
  }

  // 6. Slow CB + High Defensive Line Warning & +25% Breakthrough Risk
  let slowCbHighLineRiskBonus = 0;
  const cbPlayers = resolvedSlots
    .filter((e) => e.slot.position === 'CB' && e.player)
    .map((e) => e.player!);
  const slowCbAvgPace =
    cbPlayers.length > 0
      ? Number(
          (
            cbPlayers.reduce((sum, cb) => sum + (cb.attributes?.pace ?? 10), 0) /
            cbPlayers.length
          ).toFixed(1),
        )
      : null;

  const oppForwardPlayers = oppResolvedSlots
    .filter(
      (e) =>
        e.player &&
        (e.slot.position === 'ST' || e.slot.position === 'LW' || e.slot.position === 'RW'),
    )
    .map((e) => e.player!);
  const oppFastForwardMaxPace =
    oppForwardPlayers.length > 0
      ? Math.max(...oppForwardPlayers.map((p) => p.attributes?.pace ?? 10))
      : null;

  if (ti.defensiveLine === 'High' && slowCbAvgPace !== null && slowCbAvgPace <= 11) {
    const oppHasFastThreat = oppFastForwardMaxPace === null || oppFastForwardMaxPace >= 15;
    if (oppHasFastThreat) {
      slowCbHighLineRiskBonus = 0.25;
      signals.push({
        id: 'slow_cb_high_line_warning',
        kind: 'WARNING',
        severity: 'HIGH',
        titleId: 'Bahaya Garis Tinggi dengan CB Lambat!',
        titleEn: 'Slow CB + High Defensive Line Warning!',
        detailId:
          oppFastForwardMaxPace !== null
            ? `Rata-rata Pace CB Anda ${slowCbAvgPace} vs penyerang cepat lawan (Pace ${oppFastForwardMaxPace}). Risiko terobosan lawan +25% — turunkan garis pertahanan!`
            : `Rata-rata Pace CB Anda ${slowCbAvgPace} terlalu lambat untuk Garis Tinggi. Risiko terobosan serangan balik +25%.`,
        detailEn:
          oppFastForwardMaxPace !== null
            ? `Your CB avg Pace (${slowCbAvgPace}) faces fast forwards (Pace ${oppFastForwardMaxPace}). Opponent through-ball risk +25% — drop the defensive line!`
            : `Your CB avg Pace (${slowCbAvgPace}) is vulnerable in a High Line (+25% through-ball breakthrough risk).`,
        badgeText: '+25% Counter Risk',
      });
    }
  }

  // 7. Inverted Fullback Central Control (+10%) vs Flank Exposure Trade-off
  let invertedFbCentralControlBonus = 0;
  let invertedFbFlankExposed = false;
  const hasInvertedFb = resolvedSlots.some(
    (e) =>
      e.player &&
      (e.slot.role === 'Inverted Full-Back' || e.slot.role === 'Inverted Wing-Back'),
  );
  if (hasInvertedFb) {
    invertedFbCentralControlBonus = 0.1;
    const hasHoldingDm = resolvedSlots.some(
      (e) =>
        e.player && (e.slot.role === 'Anchor Man' || e.slot.role === 'Half-Back'),
    );
    const hasTrackingWinger = resolvedSlots.some(
      (e) =>
        e.player &&
        (e.slot.position === 'LW' || e.slot.position === 'RW') &&
        ((e.player.attributes?.workRate ?? 10) >= 13 ||
          Boolean(e.slot.instructions?.pressMore) ||
          Boolean(e.slot.instructions?.holdPosition)),
    );
    if (!hasHoldingDm && !hasTrackingWinger) {
      invertedFbFlankExposed = true;
      signals.push({
        id: 'inverted_fb_flank_exposed',
        kind: 'WARNING',
        severity: 'MEDIUM',
        titleId: 'Sisi Sayap Terbuka (Inverted FB)',
        titleEn: 'Exposed Flanks (Inverted Full-Back)',
        detailId:
          'Inverted FB memberi +10% kontrol tengah, tetapi sayap rawan serangan balik tanpa DM jangkar (Anchor/Half-Back) atau winger yang turun bertahan.',
        detailEn:
          'Inverted FB adds +10% central control, but leaves flanks exposed on turnovers without an Anchor/Half-Back DM or tracking winger.',
        badgeText: 'Flanks Exposed',
      });
    } else {
      signals.push({
        id: 'inverted_fb_central_control',
        kind: 'SYNERGY',
        severity: 'POSITIVE',
        titleId: 'Kontrol Tengah Inverted Full-Back',
        titleEn: 'Inverted Full-Back Central Control',
        detailId:
          'Inverted FB menambah +10% dominasi lini tengah dengan perlindungan sayap yang aman dari DM / winger.',
        detailEn:
          'Inverted FB adds +10% midfield control with secure flank coverage from your holding DM / winger.',
        badgeText: '+10% Mid Control',
      });
    }
  }

  // 8. Collective Gegenpress Work Rate & Teamwork Scaling
  let gegenpressWorkRateBonus = 0;
  const isGegenpress =
    ti.pressing === 'Urgent' ||
    (ti.pressing === 'High' && Boolean(ti.counterPress)) ||
    tactics.activePhilosophyId === 'gegenpress';
  if (isGegenpress) {
    const attackers = resolvedSlots
      .filter(
        (e) =>
          e.player &&
          (e.slot.position === 'ST' ||
            e.slot.position === 'LW' ||
            e.slot.position === 'RW' ||
            e.slot.position === 'AM'),
      )
      .map((e) => e.player!);
    if (attackers.length > 0) {
      const avgWr =
        attackers.reduce((s, p) => s + (p.attributes?.workRate ?? 10), 0) / attackers.length;
      const avgTw =
        attackers.reduce((s, p) => s + getPlayerTeamwork(p), 0) / attackers.length;
      if (avgWr >= 14 && avgTw >= 14) {
        gegenpressWorkRateBonus = 0.15;
        signals.push({
          id: 'gegenpress_elite_workrate',
          kind: 'SYNERGY',
          severity: 'POSITIVE',
          titleId: 'Gegenpress Kolektif Sangat Efektif',
          titleEn: 'Elite Collective Gegenpress',
          detailId: `Work Rate (${avgWr.toFixed(1)}) & Teamwork (${avgTw.toFixed(1)}) lini depan memberi +15% efektivitas pressing.`,
          detailEn: `Frontline Work Rate (${avgWr.toFixed(1)}) & Teamwork (${avgTw.toFixed(1)}) grant +15% pressing effectiveness.`,
          badgeText: '+15% Pressing',
        });
      } else if (avgWr <= 9) {
        gegenpressWorkRateBonus = -0.14;
        signals.push({
          id: 'gegenpress_weak_workrate',
          kind: 'WARNING',
          severity: 'MEDIUM',
          titleId: 'Gegenpress Lemah (Work Rate Rendah)',
          titleEn: 'Weak Gegenpress (Low Work Rate)',
          detailId: `Rata-rata Work Rate penyerang (${avgWr.toFixed(1)}) terlalu rendah untuk Gegenpress — celah antarlini mudah ditembus.`,
          detailEn: `Attacker avg Work Rate (${avgWr.toFixed(1)}) is too low for Gegenpressing — press easily bypassed.`,
          badgeText: 'Weak Press',
        });
      }
    }
  }

  // 9. Best On-Pitch Set-Piece Specialist (>= 15 boosts aerial conversion vs Low Block)
  const outfieldStarters = resolvedSlots
    .filter((e) => e.player && e.slot.position !== 'GK')
    .map((e) => ({
      player: e.player!,
      rating: getPlayerSetPieceSpecialistScore(e.player!),
    }))
    .sort((a, b) => b.rating - a.rating);
  const topSetPiece = outfieldStarters[0] ?? null;
  const setPieceSpecialistRating = topSetPiece?.rating ?? 10;
  const setPieceLowBlockAerialBonus =
    setPieceSpecialistRating >= 15 ? (opponentIsLowBlock ? 0.15 : 0.08) : 0;

  if (topSetPiece && setPieceSpecialistRating >= 15 && opponentIsLowBlock) {
    signals.push({
      id: 'set_piece_specialist_low_block',
      kind: 'SYNERGY',
      severity: 'POSITIVE',
      titleId: 'Spesialis Bola Mati Pemecah Low Block',
      titleEn: 'Set-Piece Specialist vs Low Block',
      detailId: `${topSetPiece.player.name} (Rating Bola Mati ${setPieceSpecialistRating}) otomatis memimpin korner/tendangan bebas (+15% ancaman udara).`,
      detailEn: `${topSetPiece.player.name} (Set-Piece ${setPieceSpecialistRating}) auto-leads corners/FKs (+15% aerial conversion vs Low Block).`,
      badgeText: '+15% Set-Pieces',
    });
  }

  // Hard <= +25% ceiling on combined team pass accuracy & shot xG bonuses
  const clampedTeamPassAccuracyBonus = clampTacticalBonus(
    destroyerPlaymakerBonus * 0.65 +
      counterSpineThroughBallBonus * 0.6 +
      widePlaymakerHalfSpaceBonus * 0.5 +
      invertedFbCentralControlBonus * 0.5,
  );
  const clampedTeamShotXgBonus = clampTacticalBonus(
    shadowStrikerDoublePivotGoalBonus * 0.5 +
      falseNineBoxArrivalBonus * 0.6 +
      Math.max(0, lastShoulderSpaceModifier) * 0.6 +
      setPieceLowBlockAerialBonus * 0.4,
  );

  return {
    signals,
    sweeperPressResistanceBonus,
    destroyerPlaymakerBonus,
    counterSpineThroughBallBonus,
    lastShoulderSpaceModifier,
    falseNineBoxArrivalBonus,
    widePlaymakerHalfSpaceBonus,
    shadowStrikerDoublePivotGoalBonus,
    shadowStrikerStaminaSaveMult,
    deepAmMisfitPlayerIds,
    slowCbHighLineRiskBonus,
    slowCbAvgPace,
    oppFastForwardMaxPace,
    invertedFbCentralControlBonus,
    invertedFbFlankExposed,
    gegenpressWorkRateBonus,
    setPieceSpecialistId: topSetPiece?.player.id ?? null,
    setPieceSpecialistName: topSetPiece?.player.name ?? null,
    setPieceSpecialistRating,
    setPieceLowBlockAerialBonus,
    opponentIsLowBlock,
    opponentIsBackThree,
    opponentIsGegenpress,
    opponentUsesManMarking,
    clampedTeamPassAccuracyBonus,
    clampedTeamShotXgBonus,
  };
}

// ============================================================================
// 20-SPECIALIST-ROLE SPATIAL & TACTICAL BEHAVIOR RESOLVER
// (Pure, Save-Safe with ?? fallbacks, Strict <= +25% combined modifier cap)
// ============================================================================

export type SpecialistRoleArchetype =
  | 'PLAYMAKER'
  | 'OFF_BALL_RUNNER'
  | 'HOLD_UP_LINK'
  | 'DEFENSIVE_STRUCTURE'
  | 'BALANCED';

export interface SpecialistRoleSpatialProfile {
  archetype: SpecialistRoleArchetype;
  // Playmaker micro-touch dribble & velocity-vector leading through-balls
  microTouchDribble: boolean;
  throughBallLeadFactor: number; // 0.85..1.18 kinematic velocity projection scale
  laneScanPatience: number; // 0..0.25 bonus patience/lane-risk weighting
  // Off-ball runners (Last Shoulder, Inside Forward, Raumdeuter, Ghost Poacher, Shadow Striker)
  hugsOffsideLine: boolean;
  cutsOntoStrongFoot: boolean;
  seeksBlindSpotPocket: boolean;
  lateBoxSurge: boolean;
  // Hold-up & Link (Target Forward, False Nine)
  shieldsUnderContact: boolean;
  oneTouchWallPass: boolean;
  dropsBetweenLines: boolean;
  dragsCenterBack: boolean;
  // Defensive structure (Anchor Man, Destroyer, Carrilero, Mezzala, Stopper, Cover Defender, Inverted FB)
  shoulderDuelAggression: number; // -0.15..+0.25 legal physical duel closing modifier
  depthCoverPriority: number; // 0..1.0 depth-protection priority
  flankVsCentralBias: number; // -1 (tuck central overload) .. +1 (cover wide flank)
  pressRadiusMod: number; // -4..+6 meters
  // Clamped <= +25% tactical bonuses
  shieldingTackleResistBonus: number; // 0..0.25
  rolePassAccuracyBonus: number; // 0..0.25
}

export function getSpecialistRoleSpatialProfile(
  role: PlayerRole | undefined | null,
  duty: PlayerDuty | undefined | null,
  instructions?: Partial<{
    tackleHarder: boolean;
    pressMore: boolean;
    holdPosition: boolean;
    cutInside: boolean;
    stayWider: boolean;
  }> | null,
  teamInstructions?: Partial<TeamInstructions> | null,
): SpecialistRoleSpatialProfile {
  const safeRole: PlayerRole = role ?? 'Central Midfielder';
  const safeDuty: PlayerDuty = duty ?? 'Support';
  const ti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...(teamInstructions ?? {}) };
  const compactness = ti.defensiveCompactness ?? 'Standard';
  const width = ti.width ?? 'Balanced';
  const defLine = ti.defensiveLine ?? 'Standard';

  const compactCentralShift =
    compactness === 'Compact' ? -0.35 : compactness === 'Wide' ? 0.35 : 0;
  const widthFlankShift = width === 'Wide' ? 0.25 : width === 'Narrow' ? -0.25 : 0;
  const highLinePressShift = defLine === 'High' ? 2.5 : defLine === 'Low' ? -2.5 : 0;

  const base: SpecialistRoleSpatialProfile = {
    archetype: 'BALANCED',
    microTouchDribble: false,
    throughBallLeadFactor: 0.92,
    laneScanPatience: 0,
    hugsOffsideLine: false,
    cutsOntoStrongFoot: false,
    seeksBlindSpotPocket: false,
    lateBoxSurge: false,
    shieldsUnderContact: false,
    oneTouchWallPass: false,
    dropsBetweenLines: false,
    dragsCenterBack: false,
    shoulderDuelAggression: 0,
    depthCoverPriority: 0.2,
    flankVsCentralBias: clamp(compactCentralShift + widthFlankShift, -1, 1),
    pressRadiusMod: highLinePressShift,
    shieldingTackleResistBonus: 0,
    rolePassAccuracyBonus: 0,
  };

  // 1. PLAYMAKERS (Regista, Enganche, Wide Playmaker, BPD, DLP, AP)
  if (
    safeRole === 'Regista' ||
    safeRole === 'Enganche' ||
    safeRole === 'Wide Playmaker' ||
    safeRole === 'Ball-Playing Defender' ||
    safeRole === 'Deep-Lying Playmaker' ||
    safeRole === 'Advanced Playmaker'
  ) {
    return {
      ...base,
      archetype: 'PLAYMAKER',
      microTouchDribble: true,
      throughBallLeadFactor:
        safeRole === 'Regista' || safeRole === 'Enganche' || safeRole === 'Advanced Playmaker'
          ? 1.16
          : safeRole === 'Wide Playmaker'
          ? 1.12
          : 1.06,
      laneScanPatience: safeRole === 'Enganche' || safeRole === 'Regista' ? 0.22 : 0.16,
      depthCoverPriority: safeRole === 'Ball-Playing Defender' || safeRole === 'Deep-Lying Playmaker' ? 0.55 : 0.15,
      rolePassAccuracyBonus: clampTacticalBonus(
        safeRole === 'Regista' || safeRole === 'Enganche' ? 0.14 : 0.10,
        0,
        MAX_TACTICAL_BONUS_CAP,
      ),
    };
  }

  // 2. OFF-BALL RUNNERS (Last Shoulder, Inside Forward, Raumdeuter, Ghost Poacher, Shadow Striker)
  if (
    safeRole === 'Last Shoulder' ||
    safeRole === 'Inside Forward' ||
    safeRole === 'Inverted Winger' ||
    safeRole === 'Raumdeuter' ||
    safeRole === 'Poacher' ||
    safeRole === 'Shadow Striker'
  ) {
    return {
      ...base,
      archetype: 'OFF_BALL_RUNNER',
      hugsOffsideLine: safeRole === 'Last Shoulder' || safeRole === 'Poacher',
      cutsOntoStrongFoot:
        safeRole === 'Inside Forward' ||
        safeRole === 'Inverted Winger' ||
        Boolean(instructions?.cutInside),
      seeksBlindSpotPocket: safeRole === 'Raumdeuter' || safeRole === 'Poacher',
      lateBoxSurge: safeRole === 'Shadow Striker' || safeRole === 'Raumdeuter',
      depthCoverPriority: 0.05,
    };
  }

  // 3. HOLD-UP & LINK (Target Forward, False Nine, Deep-Lying Forward, Wide Target Forward)
  if (
    safeRole === 'Target Forward' ||
    safeRole === 'Wide Target Forward' ||
    safeRole === 'False Nine' ||
    safeRole === 'Deep-Lying Forward'
  ) {
    const isTarget = safeRole === 'Target Forward' || safeRole === 'Wide Target Forward';
    const isFalseNine = safeRole === 'False Nine' || safeRole === 'Deep-Lying Forward';
    return {
      ...base,
      archetype: 'HOLD_UP_LINK',
      shieldsUnderContact: isTarget,
      oneTouchWallPass: isTarget || safeRole === 'False Nine',
      dropsBetweenLines: isFalseNine,
      dragsCenterBack: safeRole === 'False Nine',
      shieldingTackleResistBonus: isTarget
        ? clampTacticalBonus(0.18, 0, MAX_TACTICAL_BONUS_CAP)
        : clampTacticalBonus(0.08, 0, MAX_TACTICAL_BONUS_CAP),
      rolePassAccuracyBonus: clampTacticalBonus(isFalseNine ? 0.10 : 0.06, 0, MAX_TACTICAL_BONUS_CAP),
    };
  }

  // 4. DEFENSIVE STRUCTURE (Anchor Man, Destroyer/BWM, Carrilero, Mezzala, Stopper, Cover Defender, Inverted FB)
  const isStopperCb =
    safeRole === 'No-Nonsense Centre-Back' ||
    (safeRole === 'Central Defender' &&
      (Boolean(instructions?.tackleHarder) || Boolean(instructions?.pressMore) || safeDuty === 'Attack'));
  const isCoverCb =
    safeRole === 'Central Defender' && !isStopperCb && (safeDuty === 'Defend' || Boolean(instructions?.holdPosition));

  if (
    safeRole === 'Anchor Man' ||
    safeRole === 'Half-Back' ||
    safeRole === 'Ball-Winning Midfielder' ||
    safeRole === 'Carrilero' ||
    safeRole === 'Mezzala' ||
    safeRole === 'Inverted Full-Back' ||
    safeRole === 'Inverted Wing-Back' ||
    isStopperCb ||
    isCoverCb
  ) {
    const isDestroyerOrStopper = safeRole === 'Ball-Winning Midfielder' || isStopperCb;
    const isAnchorOrCover = safeRole === 'Anchor Man' || safeRole === 'Half-Back' || isCoverCb;
    const isFlankCentralShifter =
      safeRole === 'Carrilero' ||
      safeRole === 'Mezzala' ||
      safeRole === 'Inverted Full-Back' ||
      safeRole === 'Inverted Wing-Back';

    let flankVsCentralBias = compactCentralShift + widthFlankShift;
    if (safeRole === 'Carrilero') {
      // Shuttles outward to cover wide flanks unless team is set Compact
      flankVsCentralBias = clamp(0.55 + compactCentralShift + widthFlankShift * 0.6, -0.4, 1.0);
    } else if (safeRole === 'Inverted Full-Back' || safeRole === 'Inverted Wing-Back') {
      // Tucks inside to overload central zones, widening slightly if team plays Wide
      flankVsCentralBias = clamp(-0.6 + compactCentralShift * 0.5 + widthFlankShift * 0.6, -1.0, 0.25);
    } else if (safeRole === 'Mezzala') {
      flankVsCentralBias = clamp(0.32 + widthFlankShift * 0.5, -0.5, 0.85);
    }

    return {
      ...base,
      archetype: 'DEFENSIVE_STRUCTURE',
      shoulderDuelAggression: isDestroyerOrStopper
        ? clampTacticalBonus(0.18, -0.15, MAX_TACTICAL_BONUS_CAP)
        : isAnchorOrCover
        ? -0.05
        : 0.06,
      depthCoverPriority: isAnchorOrCover ? 0.92 : isFlankCentralShifter ? 0.58 : 0.42,
      flankVsCentralBias,
      pressRadiusMod: isDestroyerOrStopper
        ? 4.5 + highLinePressShift
        : isAnchorOrCover
        ? -3.0 + highLinePressShift * 0.5
        : 1.5 + highLinePressShift,
    };
  }

  return base;
}

// ============================================================================
// PHILOSOPHY-ALIGNED ASSISTANT MANAGER BLUEPRINT GENERATOR
// ============================================================================

export interface PhilosophyTacticalBlueprint {
  philosophyId: string;
  philosophyNameId: string;
  philosophyNameEn: string;
  formation: FormationId;
  isInjuryCrisisAdaptation: boolean;
  proposedTactics: TacticsConfig;
  summaryId: string;
  summaryEn: string;
  roleHighlightsId: string[];
  roleHighlightsEn: string[];
}

/**
 * Generates an Assistant Manager tactical blueprint strictly aligned with the Manager's
 * chosen Coaching Philosophy and current eligible squad (never auto-mutates club.tactics).
 */
export function buildPhilosophyTacticalBlueprint(
  career: CareerState,
  clubId = career.userClubId,
): PhilosophyTacticalBlueprint {
  const club = career.clubs[clubId] ?? career.clubs[career.userClubId];
  const rawPhilId =
    career.managerProfile?.startingPhilosophyId ??
    club?.tactics?.activePhilosophyId ??
    'positional_modern';
  const phil: TacticalPhilosophy =
    getPhilosophyById(rawPhilId) ?? TACTICAL_PHILOSOPHIES[0];

  const allClubPlayers = Object.values(career.players).filter(
    (p) =>
      p.clubId === club.id &&
      !(p.isLoanedOut && p.loanedFromClubId === club.id) &&
      (!p.isAcademy || p.fastTrackSenior || p.isEmergencyCallUp),
  );
  const eligibleSeniors = allClubPlayers.filter(
    (p) =>
      !p.isAcademy &&
      (p.injuryDays ?? 0) <= 0 &&
      (p.concussionProtocolDays ?? 0) <= 0 &&
      (p.suspendedMatches ?? 0) <= 0 &&
      !p.onInternationalDuty,
  );
  const eligibleAll = allClubPlayers.filter(
    (p) =>
      (p.injuryDays ?? 0) <= 0 &&
      (p.concussionProtocolDays ?? 0) <= 0 &&
      (p.suspendedMatches ?? 0) <= 0 &&
      !p.onInternationalDuty,
  );
  const pool = eligibleSeniors.length >= 11 ? eligibleSeniors : eligibleAll;

  const fitCbs = pool.filter((p) => p.position === 'CB' || p.secondaryPositions?.includes('CB')).length;
  const fitWingers = pool.filter(
    (p) =>
      p.position === 'LW' ||
      p.position === 'RW' ||
      p.secondaryPositions?.includes('LW') ||
      p.secondaryPositions?.includes('RW'),
  ).length;
  const fitStrikers = pool.filter((p) => p.position === 'ST' || p.secondaryPositions?.includes('ST')).length;

  let formation: FormationId = phil.recommendedFormation;
  let isInjuryCrisisAdaptation = false;

  // Adapt formation only when genuine positional crisis makes the default shape unplayable
  if ((formation === '3-4-2-1' || formation === '3-5-2' || formation === '5-3-2') && fitCbs < 3) {
    formation = phil.category === 'Transition' ? '4-4-2' : '4-2-3-1';
    isInjuryCrisisAdaptation = true;
  } else if ((formation === '4-3-3' || formation === '4-2-3-1') && fitWingers < 2 && fitStrikers >= 2) {
    formation = '4-4-2';
    isInjuryCrisisAdaptation = true;
  }

  const slotTemplates = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const used = new Set<string>();
  const pickedIds: Array<string | null> = slotTemplates.map(() => null);

  const slotOrder = slotTemplates
    .map((tpl, idx) => ({
      idx,
      pos: tpl.position,
      natCount: pool.filter((p) => p.position === tpl.position).length,
    }))
    .sort((a, b) => {
      if (a.pos === 'GK' && b.pos !== 'GK') return -1;
      if (b.pos === 'GK' && a.pos !== 'GK') return 1;
      return a.natCount - b.natCount || a.idx - b.idx;
    });

  for (const { idx, pos } of slotOrder) {
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      const suit = getPositionSuitability(p.position, p.secondaryPositions ?? [], pos);
      const fitFactor = 0.8 + (clamp(p.fitness ?? 85, 35, 100) / 100) * 0.2;
      const seniorPriority = !p.isAcademy ? 1.15 : 0.72;
      const score = p.ca * suit * fitFactor * seniorPriority * (p.position === pos ? 1.05 : 1.0);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      used.add(best.id);
      pickedIds[idx] = best.id;
    }
  }

  const baseSlots: PlayerTacticalSlot[] = slotTemplates.map((tpl, idx) => ({
    slotIndex: idx,
    position: tpl.position,
    x: tpl.x,
    y: tpl.y,
    playerId: pickedIds[idx],
    role: tpl.defaultRole,
    duty: tpl.defaultDuty,
    instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
  }));

  const styledSlots =
    formation === phil.recommendedFormation
      ? applyPhilosophyRolesToSlots(baseSlots, phil)
      : baseSlots.map((slot) => {
          // Preserve philosophy DNA roles when adapting formation during an injury crisis
          const availableRoles = ROLES_BY_POSITION[slot.position] ?? [slot.role];
          let preferredRole = slot.role;
          if (phil.category === 'Possession') {
            if (slot.position === 'GK' && availableRoles.includes('Sweeper Keeper')) preferredRole = 'Sweeper Keeper';
            if (slot.position === 'CB' && availableRoles.includes('Ball-Playing Defender')) preferredRole = 'Ball-Playing Defender';
            if (slot.position === 'DM' && availableRoles.includes('Deep-Lying Playmaker')) preferredRole = 'Deep-Lying Playmaker';
          } else if (phil.category === 'Pressing') {
            if (slot.position === 'ST' && availableRoles.includes('Pressing Forward')) preferredRole = 'Pressing Forward';
            if ((slot.position === 'DM' || slot.position === 'CM') && availableRoles.includes('Ball-Winning Midfielder')) {
              preferredRole = 'Ball-Winning Midfielder';
            }
          } else if (phil.category === 'Transition') {
            if (slot.position === 'DM' && availableRoles.includes('Anchor Man')) preferredRole = 'Anchor Man';
            if (slot.position === 'ST' && availableRoles.includes('Advanced Forward')) preferredRole = 'Advanced Forward';
          }
          return { ...slot, role: preferredRole };
        });

  const benchIds = buildBalancedBenchIds(pool, used);

  const proposedTactics: TacticsConfig = normalizeTactics({
    ...club.tactics,
    formation,
    slots: styledSlots,
    benchIds,
    activePhilosophyId: phil.id,
    teamInstructions: {
      ...DEFAULT_TEAM_INSTRUCTIONS,
      ...phil.instructions,
    },
  });

  const ti = proposedTactics.teamInstructions;
  const keyRoles = styledSlots
    .filter((s) => s.position !== 'GK')
    .slice(0, 4)
    .map((s) => `${s.position}: ${s.role}`);

  const summaryId = isInjuryCrisisAdaptation
    ? `Asisten menyesuaikan filosofi ${phil.nameId} ke formasi ${formation} (adaptasi ketersediaan skuad): Garis ${ti.defensiveLine}, Pressing ${ti.pressing}, Lebar ${ti.width}, Umpan ${ti.directness}.`
    : `Rencana Taktik Awal selaras filosofi ${phil.nameId} (${formation}): Garis ${ti.defensiveLine}, Pressing ${ti.pressing}, Lebar ${ti.width}, Umpan ${ti.directness}.`;
  const summaryEn = isInjuryCrisisAdaptation
    ? `Assistant adapted ${phil.nameEn} into ${formation} (squad availability cover): ${ti.defensiveLine} line, ${ti.pressing} press, ${ti.width} width, ${ti.directness} passing.`
    : `Initial Tactical Blueprint aligned with ${phil.nameEn} (${formation}): ${ti.defensiveLine} line, ${ti.pressing} press, ${ti.width} width, ${ti.directness} passing.`;

  return {
    philosophyId: phil.id,
    philosophyNameId: phil.nameId,
    philosophyNameEn: phil.nameEn,
    formation,
    isInjuryCrisisAdaptation,
    proposedTactics,
    summaryId,
    summaryEn,
    roleHighlightsId: keyRoles,
    roleHighlightsEn: keyRoles,
  };
}

/**
 * Strict "Pilih XI Terbaik" selector:
 * - Hard-excludes injured (injuryDays > 0), concussion-protocol, suspended (suspendedMatches > 0),
 *   and international-duty players from both Starting XI and Bench.
 * - Ranks eligible players by OVR × positionalFit × roleFit × conditionFactor + seniorityPriority
 *   (so senior starters NEVER sit behind low-rated Academy players).
 * - Preserves configured specialist roles/duties per slot and sorts bench strictly by descending OVR.
 */
export function pickBestXIWithRoleFit(
  formation: FormationId,
  currentSlots: PlayerTacticalSlot[],
  squadPlayers: Player[],
  teamInstructions: TeamInstructions,
  maxForeignXI = 11,
): { slots: PlayerTacticalSlot[]; benchIds: string[] } {
  const slotTemplates = FORMATIONS[formation] ?? FORMATIONS['4-2-3-1'];
  const isUnavailable = (p: Player) =>
    (p.injuryDays ?? 0) > 0 ||
    (p.concussionProtocolDays ?? 0) > 0 ||
    (p.suspendedMatches ?? 0) > 0 ||
    Boolean(p.onInternationalDuty);
  const isSenior = (p: Player) => !p.isAcademy && !p.isGreyTrialist;
  const isSelectable = (p: Player) =>
    isSenior(p) || Boolean(p.fastTrackSenior) || Boolean(p.isEmergencyCallUp);

  const eligibleSeniors = squadPlayers
    .filter((p) => isSenior(p) && !isUnavailable(p))
    .sort((a, b) => b.ca - a.ca || (b.fitness ?? 85) - (a.fitness ?? 85));
  const eligibleAcademy = squadPlayers
    .filter((p) => !isSenior(p) && isSelectable(p) && !isUnavailable(p))
    .sort((a, b) => b.ca - a.ca || (b.fitness ?? 85) - (a.fitness ?? 85));

  const targetRoles: PlayerRole[] = slotTemplates.map((tpl, idx) => {
    const existing = currentSlots[idx];
    if (existing && existing.position === tpl.position && existing.role) {
      return existing.role;
    }
    return tpl.defaultRole;
  });

  const scorePlayerForSlot = (p: Player, slotIdx: number): number => {
    if (isUnavailable(p)) return 0;
    const tpl = slotTemplates[slotIdx];
    const role = targetRoles[slotIdx];
    const posFit = getPositionSuitability(p.position, p.secondaryPositions, tpl.position);
    const roleEval = evaluatePlayerRoleIntelligence(p, role, tpl.position, teamInstructions);
    const roleFitFactor = clamp(0.82 + (roleEval.overallSuitability / 100) * 0.24, 0.80, 1.06);
    const cond = clamp(p.fitness ?? 85, 0, 100);
    const condFactor = cond < 60 ? 0.70 : cond < 72 ? 0.84 : 0.90 + (cond / 100) * 0.10;
    const naturalBonus = p.position === tpl.position ? 1.05 : 1.0;
    const seniorityBonus = isSenior(p) ? 14 : 0;
    return p.ca * posFit * roleFitFactor * naturalBonus * condFactor + seniorityBonus;
  };

  const slotFillOrder = slotTemplates
    .map((tpl, idx) => ({
      idx,
      pos: tpl.position,
      naturalCount: eligibleSeniors.filter((p) => p.position === tpl.position).length,
    }))
    .sort((a, b) => {
      if (a.pos === 'GK' && b.pos !== 'GK') return -1;
      if (b.pos === 'GK' && a.pos !== 'GK') return 1;
      return a.naturalCount - b.naturalCount || a.idx - b.idx;
    });

  const used = new Set<string>();
  const picked: Array<Player | null> = slotTemplates.map(() => null);

  const pickBest = (pool: Player[], slotIdx: number): Player | null => {
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      const sc = scorePlayerForSlot(p, slotIdx);
      if (sc > bestScore) {
        bestScore = sc;
        best = p;
      }
    }
    return best;
  };

  for (const { idx, pos } of slotFillOrder) {
    let chosen: Player | null = null;
    if (pos === 'GK') {
      chosen =
        pickBest(eligibleSeniors.filter((p) => p.position === 'GK'), idx) ??
        pickBest(eligibleAcademy.filter((p) => p.position === 'GK'), idx);
    }
    if (!chosen) chosen = pickBest(eligibleSeniors, idx);
    if (!chosen) chosen = pickBest(eligibleAcademy, idx);
    if (chosen) {
      used.add(chosen.id);
      picked[idx] = chosen;
    }
  }

  // Enforce league Starting XI foreign player cap cleanly
  const safeCap = Math.max(0, Math.min(11, Math.floor(maxForeignXI)));
  const countsAsSeniorForeign = (p: Player | null | undefined) =>
    Boolean(p && p.isForeign && !p.isEmergencyCallUp && !p.isAcademy);

  if (safeCap < 11) {
    let foreignIndices = picked
      .map((p, idx) => (countsAsSeniorForeign(p) ? idx : -1))
      .filter((idx) => idx >= 0);
    let guard = 0;
    while (foreignIndices.length > safeCap && guard < 24) {
      guard++;
      const domSeniors = eligibleSeniors.filter((p) => !used.has(p.id) && !countsAsSeniorForeign(p));
      const domAcad = eligibleAcademy.filter((p) => !used.has(p.id) && !countsAsSeniorForeign(p));
      const domPool = domSeniors.length > 0 ? domSeniors : domAcad;
      if (domPool.length === 0) break;

      let bestSlot = -1;
      let bestRep: Player | null = null;
      let smallestDrop = Infinity;
      for (const sIdx of foreignIndices) {
        const curScore = scorePlayerForSlot(picked[sIdx]!, sIdx);
        const topDom = pickBest(domPool, sIdx);
        if (!topDom) continue;
        const drop = curScore - scorePlayerForSlot(topDom, sIdx);
        if (drop < smallestDrop) {
          smallestDrop = drop;
          bestSlot = sIdx;
          bestRep = topDom;
        }
      }
      if (bestSlot < 0 || !bestRep) break;
      used.delete(picked[bestSlot]!.id);
      used.add(bestRep.id);
      picked[bestSlot] = bestRep;
      foreignIndices = picked
        .map((p, idx) => (countsAsSeniorForeign(p) ? idx : -1))
        .filter((idx) => idx >= 0);
    }
  }

  const nextSlots: PlayerTacticalSlot[] = slotTemplates.map((tpl, idx) => {
    const existing = currentSlots[idx];
    const preserveExistingMeta = Boolean(existing && existing.position === tpl.position);
    return {
      slotIndex: idx,
      position: tpl.position,
      x: tpl.x,
      y: tpl.y,
      role: preserveExistingMeta ? existing!.role : tpl.defaultRole,
      duty: preserveExistingMeta ? existing!.duty : tpl.defaultDuty,
      playerId: picked[idx]?.id ?? null,
      instructions: preserveExistingMeta
        ? existing!.instructions
        : { ...DEFAULT_PLAYER_INSTRUCTIONS },
    };
  });

  // Balanced S1-S9 positional bench: 1 GK (max 1), 2 DEF (CB + FB), 3 MID (DM/CM + AM), 3 FWD (ST + LW/RW)
  const benchIds = buildBalancedBenchIds([...eligibleSeniors, ...eligibleAcademy], used);
  return { slots: nextSlots, benchIds };
}

/**
 * Balanced Positional Quota for Auto-Bench (S1–S9):
 * - S1: 1 GK (strict max 1 GK unless outfield reserves are completely exhausted)
 * - S2–S3: 2 Defenders (1 CB + 1 RB/LB)
 * - S4–S6: 3 Midfielders (DM/CM + AM)
 * - S7–S9: 3 Forwards (ST + LW/RW)
 * Excludes injured/suspended/unavailable players; prefers fit seniors over academy and sorts remaining reserves by descending OVR.
 */
export function buildBalancedBenchIds(
  squadPlayers: Player[],
  excludeIds: Set<string>,
  maxSlots = 9,
): string[] {
  const isUnavailable = (p: Player) =>
    (p.injuryDays ?? 0) > 0 ||
    (p.concussionProtocolDays ?? 0) > 0 ||
    (p.suspendedMatches ?? 0) > 0 ||
    Boolean(p.onInternationalDuty) ||
    Boolean(p.isLoanedOut);

  const isSenior = (p: Player) => !p.isAcademy && !p.isGreyTrialist;
  const isSelectable = (p: Player) =>
    isSenior(p) || Boolean(p.fastTrackSenior) || Boolean(p.isEmergencyCallUp);

  const pool = squadPlayers
    .filter((p) => p && !excludeIds.has(p.id) && isSelectable(p) && !isUnavailable(p))
    .sort(
      (a, b) =>
        Number(Boolean(a.isAcademy)) - Number(Boolean(b.isAcademy)) ||
        b.ca - a.ca ||
        (b.fitness ?? 85) - (a.fitness ?? 85),
    );

  const chosen: Player[] = [];
  const pickedIds = new Set<string>();

  const pickBestMatching = (predicates: Array<(p: Player) => boolean>): Player | null => {
    for (const pred of predicates) {
      const found = pool.find((p) => !pickedIds.has(p.id) && pred(p));
      if (found) {
        pickedIds.add(found.id);
        chosen.push(found);
        return found;
      }
    }
    return null;
  };

  const hasSecondary = (p: Player, positions: Position[]) =>
    (p.secondaryPositions ?? []).some((sp) => positions.includes(sp));

  // S1: 1 GK (max 1 GK on bench)
  pickBestMatching([(p) => p.position === 'GK']);

  // S2–S3: 2 Defenders (1 CB + 1 RB/LB)
  pickBestMatching([
    (p) => p.position === 'CB',
    (p) => hasSecondary(p, ['CB']),
    (p) => p.position === 'RB' || p.position === 'LB',
  ]);
  pickBestMatching([
    (p) => p.position === 'RB' || p.position === 'LB',
    (p) => hasSecondary(p, ['RB', 'LB']),
    (p) => p.position === 'CB',
  ]);

  // S4–S6: 3 Midfielders (DM/CM + AM + 3rd MID)
  pickBestMatching([
    (p) => p.position === 'DM' || p.position === 'CM',
    (p) => hasSecondary(p, ['DM', 'CM']),
    (p) => p.position === 'AM',
  ]);
  pickBestMatching([
    (p) => p.position === 'AM',
    (p) => hasSecondary(p, ['AM']),
    (p) => p.position === 'CM' || p.position === 'DM',
  ]);
  pickBestMatching([
    (p) => p.position === 'CM' || p.position === 'DM' || p.position === 'AM',
    (p) => hasSecondary(p, ['CM', 'DM', 'AM']),
  ]);

  // S7–S9: 3 Forwards (ST + LW/RW + 3rd FWD)
  pickBestMatching([
    (p) => p.position === 'ST',
    (p) => hasSecondary(p, ['ST']),
    (p) => p.position === 'LW' || p.position === 'RW',
  ]);
  const firstWinger = pickBestMatching([
    (p) => p.position === 'LW' || p.position === 'RW',
    (p) => hasSecondary(p, ['LW', 'RW']),
    (p) => p.position === 'ST',
  ]);
  const oppositeWing: Position | null =
    firstWinger?.position === 'LW' ? 'RW' : firstWinger?.position === 'RW' ? 'LW' : null;
  pickBestMatching([
    ...(oppositeWing ? [(p: Player) => p.position === oppositeWing] : []),
    (p) => p.position === 'LW' || p.position === 'RW' || p.position === 'ST',
    (p) => hasSecondary(p, ['LW', 'RW', 'ST']),
  ]);

  // Fill any remaining slots up to maxSlots with highest-OVR outfield reserves (strictly max 1 GK)
  for (const p of pool) {
    if (chosen.length >= maxSlots) break;
    if (pickedIds.has(p.id) || p.position === 'GK') continue;
    pickedIds.add(p.id);
    chosen.push(p);
  }

  // Absolute last resort only if squad has fewer than maxSlots outfielders
  if (chosen.length < maxSlots) {
    for (const p of pool) {
      if (chosen.length >= maxSlots) break;
      if (pickedIds.has(p.id)) continue;
      pickedIds.add(p.id);
      chosen.push(p);
    }
  }

  return chosen.slice(0, maxSlots).map((p) => p.id);
}




