import type {
  Player,
  PlayerAttributes,
  PlayerDuty,
  PlayerRole,
  Position,
  TeamInstructions,
} from '../../types/game';
import {
  DEFAULT_TEAM_INSTRUCTIONS,
  ROLES_BY_POSITION,
  ROLE_BEHAVIOR,
  getPositionSuitability,
} from '../../data/formations';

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
