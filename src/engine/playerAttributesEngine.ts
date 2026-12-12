import {
  ClubDnaId,
  Language,
  Player,
  PlayerAttributes,
  PlayerRole,
  Position,
  PrimaryTrainingFocus,
} from '../types/game';
import { ROLE_BEHAVIOR, ROLES_BY_POSITION } from '../data/formations';

const safeNum = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback);
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, safeNum(v, min)));

export const ATTRIBUTE_LABELS: Record<keyof PlayerAttributes, { id: string; en: string }> = {
  finishing: { id: 'Finishing', en: 'Finishing' },
  passing: { id: 'Umpan', en: 'Passing' },
  dribbling: { id: 'Dribel', en: 'Dribbling' },
  tackling: { id: 'Tekel', en: 'Tackling' },
  crossing: { id: 'Umpan Silang', en: 'Crossing' },
  firstTouch: { id: 'Kontrol Bola', en: 'First Touch' },
  longShots: { id: 'Tembakan Jauh', en: 'Long Shots' },
  vision: { id: 'Visi', en: 'Vision' },
  decisions: { id: 'Keputusan', en: 'Decisions' },
  positioning: { id: 'Posisi', en: 'Positioning' },
  offTheBall: { id: 'Gerak Tanpa Bola', en: 'Off the Ball' },
  workRate: { id: 'Etos Kerja', en: 'Work Rate' },
  determination: { id: 'Determinasi', en: 'Determination' },
  composure: { id: 'Ketenangan', en: 'Composure' },
  pace: { id: 'Kecepatan', en: 'Pace' },
  acceleration: { id: 'Akselerasi', en: 'Acceleration' },
  stamina: { id: 'Stamina', en: 'Stamina' },
  strength: { id: 'Kekuatan', en: 'Strength' },
  agility: { id: 'Kelincahan', en: 'Agility' },
  reflexes: { id: 'Refleks', en: 'Reflexes' },
  handling: { id: 'Tangkapan', en: 'Handling' },
  aerial: { id: 'Duel Udara', en: 'Aerial' },
  distribution: { id: 'Distribusi', en: 'Distribution' },
};

/**
 * Secondary / Preferred attributes for every PlayerRole (complements ROLE_BEHAVIOR[role].keyAttributes).
 */
export const ROLE_PREFERRED_ATTRIBUTES: Record<PlayerRole, Array<keyof PlayerAttributes>> = {
  Goalkeeper: ['agility', 'composure', 'decisions', 'distribution'],
  'Sweeper Keeper': ['handling', 'positioning', 'agility', 'passing', 'firstTouch'],
  'Central Defender': ['aerial', 'composure', 'determination', 'pace'],
  'Ball-Playing Defender': ['firstTouch', 'decisions', 'positioning', 'aerial', 'strength'],
  Libero: ['composure', 'decisions', 'firstTouch', 'tackling', 'stamina'],
  'Wide Centre-Back': ['positioning', 'strength', 'passing', 'dribbling', 'decisions'],
  'No-Nonsense Centre-Back': ['aerial', 'decisions', 'workRate', 'pace'],
  'Full-Back': ['pace', 'acceleration', 'workRate', 'decisions', 'passing'],
  'Inverted Full-Back': ['decisions', 'composure', 'firstTouch', 'workRate', 'aerial'],
  'Wing-Back': ['acceleration', 'workRate', 'offTheBall', 'tackling', 'passing'],
  'Inverted Wing-Back': ['vision', 'firstTouch', 'composure', 'stamina', 'positioning'],
  'Complete Wing-Back': ['acceleration', 'offTheBall', 'workRate', 'agility', 'tackling'],
  'Anchor Man': ['composure', 'workRate', 'passing', 'aerial', 'determination'],
  'Deep-Lying Playmaker': ['decisions', 'positioning', 'tackling', 'workRate'],
  'Ball-Winning Midfielder': ['positioning', 'determination', 'pace', 'decisions', 'passing'],
  Regista: ['firstTouch', 'decisions', 'dribbling', 'agility', 'stamina'],
  'Segundo Volante': ['workRate', 'decisions', 'passing', 'strength', 'finishing'],
  'Half-Back': ['decisions', 'strength', 'aerial', 'workRate', 'firstTouch'],
  'Central Midfielder': ['stamina', 'vision', 'composure', 'tackling', 'positioning'],
  'Box-to-Box Midfielder': ['tackling', 'dribbling', 'decisions', 'strength', 'finishing'],
  Mezzala: ['vision', 'firstTouch', 'stamina', 'longShots', 'agility'],
  Carrilero: ['decisions', 'tackling', 'firstTouch', 'composure'],
  'Advanced Playmaker': ['dribbling', 'composure', 'offTheBall', 'agility'],
  'Shadow Striker': ['dribbling', 'firstTouch', 'decisions', 'workRate', 'agility'],
  Enganche: ['decisions', 'dribbling', 'longShots', 'offTheBall'],
  Trequartista: ['firstTouch', 'passing', 'finishing', 'composure', 'acceleration'],
  Winger: ['agility', 'firstTouch', 'offTheBall', 'stamina'],
  'Inside Forward': ['pace', 'agility', 'composure', 'firstTouch', 'longShots'],
  'Inverted Winger': ['acceleration', 'crossing', 'firstTouch', 'offTheBall', 'composure'],
  'Wide Playmaker': ['composure', 'dribbling', 'agility', 'offTheBall'],
  Raumdeuter: ['acceleration', 'firstTouch', 'workRate', 'determination'],
  'Wide Target Forward': ['aerial', 'composure', 'workRate', 'crossing'],
  'Advanced Forward': ['acceleration', 'dribbling', 'firstTouch', 'decisions'],
  'Pressing Forward': ['finishing', 'pace', 'strength', 'offTheBall', 'tackling'],
  'Deep-Lying Forward': ['vision', 'composure', 'finishing', 'offTheBall'],
  'Target Forward': ['aerial', 'offTheBall', 'determination', 'passing'],
  'Complete Forward': ['pace', 'firstTouch', 'composure', 'aerial', 'decisions'],
  'False Nine': ['offTheBall', 'decisions', 'composure', 'agility', 'finishing'],
  'Last Shoulder': ['decisions', 'composure', 'firstTouch', 'agility'],
  Poacher: ['firstTouch', 'decisions', 'pace', 'determination'],
};

export interface RoleAttributeProfile {
  key: Array<keyof PlayerAttributes>;
  preferred: Array<keyof PlayerAttributes>;
}

export function getRoleAttributeProfile(role: PlayerRole): RoleAttributeProfile {
  const key = ROLE_BEHAVIOR[role]?.keyAttributes ?? ['passing', 'decisions', 'workRate', 'firstTouch'];
  const rawPreferred = ROLE_PREFERRED_ATTRIBUTES[role] ?? ['composure', 'stamina', 'positioning'];
  const preferred = rawPreferred.filter((attr) => !key.includes(attr));
  return { key, preferred };
}

/**
 * Evaluates 0..100 role suitability strictly from Key (68%) and Preferred (32%) attributes.
 */
export function computeRoleSuitabilityScore(
  attrs: PlayerAttributes,
  role: PlayerRole,
): number {
  const { key, preferred } = getRoleAttributeProfile(role);
  const keyAvg =
    key.reduce((acc, k) => acc + (attrs[k] ?? 10), 0) / Math.max(1, key.length);
  const prefAvg =
    preferred.length > 0
      ? preferred.reduce((acc, k) => acc + (attrs[k] ?? 10), 0) / preferred.length
      : keyAvg;
  const weighted = keyAvg * 0.68 + prefAvg * 0.32;
  // Map 4..18.5 attribute average -> 28..99 suitability
  const score = Math.round(28 + ((weighted - 4) / 14.5) * 71);
  return clamp(score, 25, 99);
}

export function getAvailableRolesForPlayer(player: Player): PlayerRole[] {
  const seen = new Set<PlayerRole>();
  const ordered: PlayerRole[] = [];
  const addForPos = (pos: Position) => {
    for (const r of ROLES_BY_POSITION[pos] ?? []) {
      if (!seen.has(r)) {
        seen.add(r);
        ordered.push(r);
      }
    }
  };
  addForPos(player.position);
  for (const sec of player.secondaryPositions ?? []) {
    addForPos(sec);
  }
  return ordered;
}

export function getRankedRolesForPlayer(
  player: Player,
): Array<{ role: PlayerRole; score: number; isNaturalPos: boolean }> {
  const naturalSet = new Set(ROLES_BY_POSITION[player.position] ?? []);
  return getAvailableRolesForPlayer(player)
    .map((role) => ({
      role,
      score: computeRoleSuitabilityScore(player.attributes, role),
      isNaturalPos: naturalSet.has(role),
    }))
    .sort((a, b) => {
      const bonusA = a.isNaturalPos ? 3 : 0;
      const bonusB = b.isNaturalPos ? 3 : 0;
      return b.score + bonusB - (a.score + bonusA);
    });
}

export function getAttributeSummaryForRole(
  attrs: PlayerAttributes,
  role: PlayerRole,
  lang: Language,
): {
  score: number;
  strengths: Array<{ key: keyof PlayerAttributes; label: string; value: number }>;
  gaps: Array<{ key: keyof PlayerAttributes; label: string; value: number }>;
  verdict: string;
} {
  const { key, preferred } = getRoleAttributeProfile(role);
  const score = computeRoleSuitabilityScore(attrs, role);
  const keyItems = key.map((k) => ({
    key: k,
    label: ATTRIBUTE_LABELS[k][lang],
    value: attrs[k] ?? 10,
  }));
  const allItems = [...key, ...preferred].map((k) => ({
    key: k,
    label: ATTRIBUTE_LABELS[k][lang],
    value: attrs[k] ?? 10,
  }));

  const sortedDesc = [...allItems].sort((a, b) => b.value - a.value);
  const sortedAsc = [...keyItems].sort((a, b) => a.value - b.value);

  const strengths = sortedDesc.slice(0, 2);
  const gaps = sortedAsc.filter((i) => i.value <= 12).slice(0, 2);

  let verdict: string;
  if (score >= 84) {
    verdict = lang === 'id' ? 'Sangat Cocok (Alami)' : 'Elite Natural Fit';
  } else if (score >= 72) {
    verdict = lang === 'id' ? 'Cocok & Solid' : 'Strong Role Fit';
  } else if (score >= 58) {
    verdict = lang === 'id' ? 'Cukup Mampu' : 'Competent Fit';
  } else {
    verdict = lang === 'id' ? 'Kurang Optimal' : 'Sub-optimal Fit';
  }

  return { score, strengths, gaps, verdict };
}

type ArchetypeOffsets = Partial<Record<keyof PlayerAttributes, number>>;

const POSITION_ARCHETYPES: Record<Position, ArchetypeOffsets[]> = {
  GK: [
    // Shot-Stopper
    { reflexes: 2, handling: 1, agility: 1, distribution: -1, passing: -1 },
    // Sweeper Keeper
    { distribution: 2, passing: 2, firstTouch: 2, composure: 1, decisions: 1, pace: 2, acceleration: 2, handling: -1 },
    // Command / Aerial GK
    { aerial: 2, strength: 2, positioning: 1, handling: 1, agility: -1 },
  ],
  CB: [
    // Stopper
    { tackling: 2, strength: 2, aerial: 2, determination: 1, passing: -1, dribbling: -1 },
    // Ball-Playing Defender
    { passing: 3, vision: 2, firstTouch: 2, composure: 2, dribbling: 2, strength: -1, aerial: -1 },
    // Cover / Mobile CB
    { pace: 3, acceleration: 2, positioning: 2, decisions: 1, agility: 2, strength: -1 },
  ],
  LB: [
    // Attacking Wing-Back
    { pace: 2, acceleration: 2, crossing: 2, dribbling: 2, offTheBall: 2, tackling: -1, positioning: -1 },
    // Defensive Full-Back
    { tackling: 2, positioning: 2, strength: 2, aerial: 2, crossing: -1, dribbling: -1 },
    // Inverted Full-Back / Wing-Back
    { passing: 2, vision: 2, decisions: 2, firstTouch: 2, composure: 1, crossing: -1 },
  ],
  RB: [
    // Attacking Wing-Back
    { pace: 2, acceleration: 2, crossing: 2, dribbling: 2, offTheBall: 2, tackling: -1, positioning: -1 },
    // Defensive Full-Back
    { tackling: 2, positioning: 2, strength: 2, aerial: 2, crossing: -1, dribbling: -1 },
    // Inverted Full-Back / Wing-Back
    { passing: 2, vision: 2, decisions: 2, firstTouch: 2, composure: 1, crossing: -1 },
  ],
  DM: [
    // Anchor Man
    { positioning: 2, tackling: 2, strength: 2, aerial: 1, decisions: 1, dribbling: -1, longShots: -1 },
    // Deep-Lying Playmaker / Regista
    { passing: 3, vision: 3, firstTouch: 2, composure: 2, tackling: -1, strength: -1 },
    // Ball-Winning Midfielder / Destroyer
    { tackling: 2, workRate: 2, stamina: 2, determination: 2, pace: 1, vision: -1 },
  ],
  CM: [
    // Playmaker
    { passing: 2, vision: 2, firstTouch: 2, composure: 2, decisions: 1, tackling: -1, strength: -1 },
    // Box-to-Box
    { stamina: 2, workRate: 2, offTheBall: 2, strength: 1, pace: 1, tackling: 1, vision: -1 },
    // Mezzala / Dynamic 8
    { dribbling: 2, offTheBall: 2, acceleration: 2, agility: 2, longShots: 1, tackling: -2 },
    // Ball-Winner / Shuttler
    { tackling: 2, positioning: 2, workRate: 2, strength: 2, determination: 1, finishing: -2 },
  ],
  AM: [
    // Advanced Playmaker
    { vision: 2, passing: 2, firstTouch: 2, decisions: 2, composure: 1, finishing: -1 },
    // Shadow Striker
    { finishing: 2, offTheBall: 2, acceleration: 2, pace: 1, composure: 1, vision: -1, passing: -1 },
    // Trequartista / Flair 10
    { dribbling: 2, agility: 2, vision: 1, firstTouch: 2, workRate: -2, tackling: -2 },
  ],
  LW: [
    // Classic Winger
    { pace: 2, acceleration: 2, crossing: 2, dribbling: 1, finishing: -1 },
    // Inside Forward
    { finishing: 3, offTheBall: 2, composure: 2, longShots: 1, crossing: -2 },
    // Wide Playmaker / Inverted Creator
    { passing: 3, vision: 3, firstTouch: 2, decisions: 2, pace: -1, crossing: -1 },
  ],
  RW: [
    // Classic Winger
    { pace: 2, acceleration: 2, crossing: 2, dribbling: 1, finishing: -1 },
    // Inside Forward
    { finishing: 3, offTheBall: 2, composure: 2, longShots: 1, crossing: -2 },
    // Wide Playmaker / Inverted Creator
    { passing: 3, vision: 3, firstTouch: 2, decisions: 2, pace: -1, crossing: -1 },
  ],
  ST: [
    // Poacher / Advanced Forward
    { finishing: 2, offTheBall: 2, pace: 2, acceleration: 2, composure: 1, passing: -1 },
    // Target Forward
    { strength: 3, aerial: 3, finishing: 1, composure: 1, pace: -2, agility: -2 },
    // False Nine / Deep-Lying Forward
    { passing: 3, vision: 3, firstTouch: 2, dribbling: 2, decisions: 2, aerial: -2, strength: -1 },
    // Pressing Forward
    { workRate: 3, stamina: 3, determination: 2, acceleration: 2, tackling: 2, vision: -1 },
  ],
};

/**
 * Realistic CA (35..96) -> FM 1..20 base curve without mid-tier inflation:
 * CA 45 -> ~7.6 | CA 60 -> ~10.2 | CA 70 -> ~11.9 | CA 75 -> ~12.8 | CA 85 -> ~14.7 | CA 92 -> ~16.2
 * With positional specialization (+2..+3) and archetype (+1..+2):
 * - CA 65 starters sit around 11–14 in key stats
 * - CA 75 top league players sit around 13–16 in key stats (rare 17)
 * - CA 88–94 world-class icons genuinely hit 17–20 in signature stats
 */
export function computeCalibratedBaseFromCa(targetCa: number): number {
  const c = clamp(targetCa, 32, 98);
  const raw = 5.4 + (c - 32) * 0.175 + Math.max(0, c - 78) * 0.055;
  return clamp(raw, 5.2, 17.6);
}

/**
 * Applies realistic football age curves on top of positional FM 1..20 attributes:
 * - Youth (16–20): Lower Mental maturity (~45%–62% => 9–12) with preserved physical upside & high PA room
 * - Peak (24–29): Full calibrated CA realization
 * - Veterans (31+): Progressive Pace/Acceleration decline while retaining/elevating Mental & Leadership ratings
 */
export function applyAgeCurveToAttributes(
  attrs: PlayerAttributes,
  age: number,
  pos: Position,
  rng: () => number,
): PlayerAttributes {
  const safeAge = clamp(Math.round(safeNum(age, 24)), 15, 45);
  const next: PlayerAttributes = { ...attrs };

  if (safeAge <= 20) {
    // Youth (16-20): raw mental maturity (target ~9..12, i.e., 45-62% of 20) while keeping speed/agility lively
    const youthFactor = safeAge <= 17 ? 1.0 : safeAge <= 18 ? 0.85 : 0.65;
    const mentalCap = safeAge <= 17 ? 11 : safeAge <= 19 ? 12 : 13;
    const mentalKeys: Array<keyof PlayerAttributes> = [
      'decisions',
      'composure',
      'positioning',
      'vision',
      'offTheBall',
    ];
    for (const mk of mentalKeys) {
      const reduced = Math.round(next[mk] - (1.4 + rng() * 1.4) * youthFactor);
      next[mk] = clamp(Math.min(reduced, mentalCap), 6, 13);
    }
    if (pos !== 'GK') {
      next.strength = clamp(Math.round(next.strength - (1.2 + rng()) * youthFactor), 5, 16);
      next.acceleration = clamp(next.acceleration + (rng() < 0.45 ? 1 : 0), 1, 20);
      next.agility = clamp(next.agility + (rng() < 0.4 ? 1 : 0), 1, 20);
    }
  } else if (safeAge >= 31) {
    // Veterans (31+): Pace/Acceleration decline, Mental & Leadership sharpen
    const over30 = safeAge - 30; // 1..10
    const speedDrop = Math.min(5, Math.round(over30 * 0.72 + (rng() < 0.4 ? 1 : 0)));
    const staminaDrop = safeAge >= 33 ? Math.min(3, Math.round((safeAge - 32) * 0.65)) : 0;

    if (pos !== 'GK') {
      next.pace = clamp(next.pace - speedDrop, 4, 18);
      next.acceleration = clamp(next.acceleration - speedDrop, 4, 18);
      next.agility = clamp(next.agility - Math.max(0, speedDrop - 1), 5, 18);
      next.stamina = clamp(next.stamina - staminaDrop, 5, 19);
    } else {
      next.pace = clamp(next.pace - Math.max(1, Math.floor(speedDrop * 0.5)), 3, 15);
      next.acceleration = clamp(next.acceleration - Math.max(1, Math.floor(speedDrop * 0.5)), 3, 15);
    }

    const mentalBoost = safeAge >= 33 ? 2 : 1;
    next.decisions = clamp(next.decisions + mentalBoost, 1, 20);
    next.composure = clamp(next.composure + mentalBoost, 1, 20);
    next.positioning = clamp(next.positioning + mentalBoost, 1, 20);
    next.determination = clamp(next.determination + (rng() < 0.7 ? 1 : 0), 1, 20);
    next.vision = clamp(next.vision + (rng() < 0.55 ? 1 : 0), 1, 20);
  }

  return next;
}

export function generateCalibratedAttributesForPosition(
  pos: Position,
  targetCa: number,
  rng: () => number,
  age?: number,
  role?: PlayerRole,
): PlayerAttributes {
  const safeCa = clamp(safeNum(targetCa, 62), 32, 98);
  const base = computeCalibratedBaseFromCa(safeCa);
  // Soft cap based on CA so CA 70 players don't accidentally roll 20s
  const softCeiling = clamp(Math.round(base + 3.6 + (safeCa >= 84 ? 1.5 : 0)), 11, 20);
  const jitter = () => (rng() - 0.5) * 2.4;

  const archetypes = POSITION_ARCHETYPES[pos] ?? [{}];
  const arch = archetypes[Math.floor(rng() * archetypes.length) % archetypes.length] ?? {};
  const roleKeys = role ? new Set(getRoleAttributeProfile(role).key) : null;

  const val = (key: keyof PlayerAttributes, offset: number) => {
    const archBonus = arch[key] ?? 0;
    const roleBonus = roleKeys?.has(key) ? 1 : 0;
    const raw = Math.round(base + offset + archBonus + roleBonus + jitter());
    return clamp(raw, 2, softCeiling);
  };
  const lowGk = () => clamp(1 + Math.floor(rng() * 4), 1, 5);

  let generated: PlayerAttributes;

  if (pos === 'GK') {
    generated = {
      finishing: clamp(Math.round(base - 8 + jitter()), 1, 8),
      passing: val('passing', -2),
      dribbling: clamp(Math.round(base - 6 + jitter()), 1, 10),
      tackling: clamp(Math.round(base - 6 + jitter()), 1, 10),
      crossing: clamp(Math.round(base - 7 + jitter()), 1, 9),
      firstTouch: val('firstTouch', -2),
      longShots: clamp(Math.round(base - 8 + jitter()), 1, 8),
      vision: val('vision', -2),
      decisions: val('decisions', 1.5),
      positioning: val('positioning', 2.2),
      offTheBall: clamp(Math.round(base - 7 + jitter()), 1, 9),
      workRate: val('workRate', -0.5),
      determination: val('determination', 1.2),
      composure: val('composure', 1.5),
      pace: val('pace', -5),
      acceleration: val('acceleration', -4),
      stamina: val('stamina', -2.5),
      strength: val('strength', 0.8),
      agility: val('agility', 1.6),
      reflexes: val('reflexes', 2.6),
      handling: val('handling', 2.4),
      aerial: val('aerial', 1.8),
      distribution: val('distribution', 1.0),
    };
  } else if (pos === 'CB') {
    generated = {
      finishing: val('finishing', -5.5),
      passing: val('passing', -0.8),
      dribbling: val('dribbling', -3.2),
      tackling: val('tackling', 2.4),
      crossing: val('crossing', -4.5),
      firstTouch: val('firstTouch', -0.8),
      longShots: val('longShots', -4.5),
      vision: val('vision', -1.8),
      decisions: val('decisions', 1.6),
      positioning: val('positioning', 2.4),
      offTheBall: val('offTheBall', -3.5),
      workRate: val('workRate', 0.8),
      determination: val('determination', 1.6),
      composure: val('composure', 1.2),
      pace: val('pace', -0.8),
      acceleration: val('acceleration', -1.2),
      stamina: val('stamina', 0.8),
      strength: val('strength', 2.4),
      agility: val('agility', -1.0),
      reflexes: lowGk(),
      handling: lowGk(),
      aerial: val('aerial', 2.4),
      distribution: lowGk(),
    };
  } else if (pos === 'LB' || pos === 'RB') {
    generated = {
      finishing: val('finishing', -3.5),
      passing: val('passing', 0.6),
      dribbling: val('dribbling', 0.8),
      tackling: val('tackling', 1.6),
      crossing: val('crossing', 1.8),
      firstTouch: val('firstTouch', 0.6),
      longShots: val('longShots', -2.5),
      vision: val('vision', 0.0),
      decisions: val('decisions', 0.8),
      positioning: val('positioning', 1.0),
      offTheBall: val('offTheBall', 0.8),
      workRate: val('workRate', 2.0),
      determination: val('determination', 1.0),
      composure: val('composure', 0.2),
      pace: val('pace', 2.0),
      acceleration: val('acceleration', 1.8),
      stamina: val('stamina', 2.2),
      strength: val('strength', -0.6),
      agility: val('agility', 1.2),
      reflexes: lowGk(),
      handling: lowGk(),
      aerial: val('aerial', -0.8),
      distribution: lowGk(),
    };
  } else if (pos === 'DM') {
    generated = {
      finishing: val('finishing', -2.8),
      passing: val('passing', 1.4),
      dribbling: val('dribbling', 0.0),
      tackling: val('tackling', 2.2),
      crossing: val('crossing', -1.8),
      firstTouch: val('firstTouch', 1.0),
      longShots: val('longShots', 0.2),
      vision: val('vision', 1.2),
      decisions: val('decisions', 1.6),
      positioning: val('positioning', 2.2),
      offTheBall: val('offTheBall', 0.0),
      workRate: val('workRate', 2.0),
      determination: val('determination', 1.5),
      composure: val('composure', 1.4),
      pace: val('pace', -0.8),
      acceleration: val('acceleration', -0.8),
      stamina: val('stamina', 2.0),
      strength: val('strength', 1.6),
      agility: val('agility', 0.0),
      reflexes: lowGk(),
      handling: lowGk(),
      aerial: val('aerial', 0.8),
      distribution: lowGk(),
    };
  } else if (pos === 'CM') {
    generated = {
      finishing: val('finishing', -0.2),
      passing: val('passing', 2.0),
      dribbling: val('dribbling', 1.0),
      tackling: val('tackling', 0.8),
      crossing: val('crossing', 0.0),
      firstTouch: val('firstTouch', 1.6),
      longShots: val('longShots', 0.8),
      vision: val('vision', 1.8),
      decisions: val('decisions', 1.6),
      positioning: val('positioning', 0.8),
      offTheBall: val('offTheBall', 0.8),
      workRate: val('workRate', 1.8),
      determination: val('determination', 1.0),
      composure: val('composure', 1.4),
      pace: val('pace', 0.0),
      acceleration: val('acceleration', 0.2),
      stamina: val('stamina', 1.8),
      strength: val('strength', 0.0),
      agility: val('agility', 0.8),
      reflexes: lowGk(),
      handling: lowGk(),
      aerial: val('aerial', -0.2),
      distribution: lowGk(),
    };
  } else if (pos === 'AM') {
    generated = {
      finishing: val('finishing', 1.4),
      passing: val('passing', 2.2),
      dribbling: val('dribbling', 2.2),
      tackling: val('tackling', -2.8),
      crossing: val('crossing', 0.6),
      firstTouch: val('firstTouch', 2.2),
      longShots: val('longShots', 1.4),
      vision: val('vision', 2.5),
      decisions: val('decisions', 1.6),
      positioning: val('positioning', 0.2),
      offTheBall: val('offTheBall', 2.0),
      workRate: val('workRate', 0.6),
      determination: val('determination', 0.8),
      composure: val('composure', 1.6),
      pace: val('pace', 0.6),
      acceleration: val('acceleration', 1.4),
      stamina: val('stamina', 0.6),
      strength: val('strength', -1.5),
      agility: val('agility', 2.0),
      reflexes: lowGk(),
      handling: lowGk(),
      aerial: val('aerial', -1.8),
      distribution: lowGk(),
    };
  } else if (pos === 'LW' || pos === 'RW') {
    generated = {
      finishing: val('finishing', 0.8),
      passing: val('passing', 0.8),
      dribbling: val('dribbling', 2.2),
      tackling: val('tackling', -3.5),
      crossing: val('crossing', 2.0),
      firstTouch: val('firstTouch', 1.6),
      longShots: val('longShots', 0.6),
      vision: val('vision', 0.8),
      decisions: val('decisions', 0.8),
      positioning: val('positioning', 0.2),
      offTheBall: val('offTheBall', 1.6),
      workRate: val('workRate', 0.8),
      determination: val('determination', 0.8),
      composure: val('composure', 0.8),
      pace: val('pace', 2.6),
      acceleration: val('acceleration', 2.6),
      stamina: val('stamina', 1.2),
      strength: val('strength', -1.5),
      agility: val('agility', 2.2),
      reflexes: lowGk(),
      handling: lowGk(),
      aerial: val('aerial', -1.8),
      distribution: lowGk(),
    };
  } else {
    // ST
    generated = {
      finishing: val('finishing', 2.6),
      passing: val('passing', -0.6),
      dribbling: val('dribbling', 0.8),
      tackling: val('tackling', -5.2),
      crossing: val('crossing', -1.8),
      firstTouch: val('firstTouch', 1.4),
      longShots: val('longShots', 1.2),
      vision: val('vision', 0.0),
      decisions: val('decisions', 1.2),
      positioning: val('positioning', 0.8),
      offTheBall: val('offTheBall', 2.6),
      workRate: val('workRate', 0.6),
      determination: val('determination', 1.2),
      composure: val('composure', 2.0),
      pace: val('pace', 1.4),
      acceleration: val('acceleration', 1.4),
      stamina: val('stamina', 0.6),
      strength: val('strength', 1.2),
      agility: val('agility', 0.8),
      reflexes: lowGk(),
      handling: lowGk(),
      aerial: val('aerial', 1.2),
      distribution: lowGk(),
    };
  }

  return typeof age === 'number' ? applyAgeCurveToAttributes(generated, age, pos, rng) : generated;
}

/**
 * Gentle, idempotent calibration for legacy saved players:
 * - Fixes GK/outfield anomalies (e.g. outfield players with 15 handling, or GKs with 18 finishing)
 * - De-compresses unrealistic 19-20 stats on mid/low-CA players while preserving relative strengths
 */
export function calibrateLegacyPlayerAttributes(player: Player): PlayerAttributes {
  const src = player.attributes;
  if (!src) return src;
  const base = computeCalibratedBaseFromCa(player.ca);
  const maxAllowed = clamp(Math.round(base + 4.0 + (player.ca >= 84 ? 1.5 : 0)), 12, 20);
  const next: PlayerAttributes = { ...src };

  const keys = Object.keys(next) as Array<keyof PlayerAttributes>;
  for (const k of keys) {
    const v = next[k];
    if (typeof v !== 'number' || Number.isNaN(v)) {
      next[k] = clamp(Math.round(base), 5, 16);
      continue;
    }
    if (player.position !== 'GK' && (k === 'reflexes' || k === 'handling' || k === 'distribution')) {
      next[k] = clamp(Math.round(v), 1, 5);
      continue;
    }
    if (player.position === 'GK' && (k === 'finishing' || k === 'longShots' || k === 'crossing')) {
      next[k] = clamp(Math.round(v), 1, 9);
      continue;
    }
    if (v > maxAllowed) {
      next[k] = maxAllowed;
    } else {
      next[k] = clamp(Math.round(v), 1, 20);
    }
  }
  return next;
}

// ============================================================================
// CLUB-REPUTATION-ANCHORED CA & PA CALIBRATION (NEW CAREERS & YOUTH INTAKES)
// ============================================================================

export type SquadTierRole = 'STARTER' | 'ROTATION' | 'YOUTH';

export interface ClubTierCaPaResult {
  ca: number;
  dynamicPa: number;
  isWonderkid: boolean;
}

/**
 * Strictly anchors CA to Club Reputation (1–100) and Squad Role:
 * - World Elite (Rep 88–99): Starters 82–91, Rotation 77–83, Youth 64–73
 * - Top-Flight Contenders (Rep 78–87): Starters 76–84, Rotation 71–77, Youth 60–69
 * - Mid-Table / Newly Promoted Top-5 League (Rep 68–77): Starters 71–79, Rotation 66–72, Youth 56–65
 * - Second-Tier Europe / Mid-Tier Asian (Rep 55–67): Starters 63–72, Rotation 58–64, Youth 51–60
 * - Developing Domestic Leagues (Rep 40–54): Starters 55–66, Rotation 50–57, Youth 44–53 (rare marquee imports up to 68–71)
 *
 * Realistic PA & ~5% True Wonderkid rarity:
 * - Age 24+: PA = CA + 0..4
 * - Age 17–23 standard: PA = CA + 4..12
 * - ~5% of U-21s globally: Wonderkids with PA = CA + 15..24 scaled by youth academy rating
 */
export function computeClubTierCaPa(
  clubReputation: number,
  role: SquadTierRole,
  age: number,
  options: {
    isForeign?: boolean;
    isMarqueeImport?: boolean;
    academyLevel?: number;
    clubDna?: ClubDnaId;
    rng: () => number;
  },
): ClubTierCaPaResult {
  const { isForeign = false, isMarqueeImport = false, academyLevel = 10, clubDna, rng } = options;
  const rep = clamp(Math.round(clubReputation), 25, 99);

  let minCa: number;
  let maxCa: number;
  let bandLow: number;
  let bandHigh: number;

  if (rep >= 88) {
    bandLow = 88;
    bandHigh = 99;
    if (role === 'STARTER') {
      minCa = 82;
      maxCa = 91;
    } else if (role === 'ROTATION') {
      minCa = 77;
      maxCa = 83;
    } else {
      minCa = 64;
      maxCa = 73;
    }
  } else if (rep >= 78) {
    bandLow = 78;
    bandHigh = 87;
    if (role === 'STARTER') {
      minCa = 76;
      maxCa = 84;
    } else if (role === 'ROTATION') {
      minCa = 71;
      maxCa = 77;
    } else {
      minCa = 60;
      maxCa = 69;
    }
  } else if (rep >= 68) {
    bandLow = 68;
    bandHigh = 77;
    if (role === 'STARTER') {
      minCa = 71;
      maxCa = 79;
    } else if (role === 'ROTATION') {
      minCa = 66;
      maxCa = 72;
    } else {
      minCa = 56;
      maxCa = 65;
    }
  } else if (rep >= 55) {
    bandLow = 55;
    bandHigh = 67;
    if (role === 'STARTER') {
      minCa = 63;
      maxCa = 72;
    } else if (role === 'ROTATION') {
      minCa = 58;
      maxCa = 64;
    } else {
      minCa = 51;
      maxCa = 60;
    }
  } else if (rep >= 40) {
    bandLow = 40;
    bandHigh = 54;
    if (role === 'STARTER') {
      minCa = 55;
      maxCa = 66;
    } else if (role === 'ROTATION') {
      minCa = 50;
      maxCa = 57;
    } else {
      minCa = 44;
      maxCa = 53;
    }
  } else {
    bandLow = 25;
    bandHigh = 39;
    if (role === 'STARTER') {
      minCa = 46;
      maxCa = 56;
    } else if (role === 'ROTATION') {
      minCa = 42;
      maxCa = 50;
    } else {
      minCa = 38;
      maxCa = 47;
    }
  }

  const repNorm = clamp((rep - bandLow) / Math.max(1, bandHigh - bandLow), 0, 1);
  const span = maxCa - minCa;
  // Blend reputation position within band + organic triangular player spread
  const center = minCa + span * (0.25 + repNorm * 0.5);
  const spread = ((rng() + rng()) / 2 - 0.5) * span * 1.1;
  const foreignBump = isForeign && role === 'STARTER' && rep < 78 ? 1.2 : 0;
  let ca = clamp(Math.round(center + spread + foreignBump), minCa, maxCa);

  // Rare marquee imports in developing domestic leagues (Rep 40–54) can reach 68–71
  if (rep >= 40 && rep <= 54 && role === 'STARTER' && isForeign && isMarqueeImport) {
    ca = clamp(68 + Math.floor(rng() * 4), 68, 71);
  }

  // Potential Ability (PA) & ~5% True Wonderkid Rarity
  const safeAge = clamp(Math.round(age), 15, 42);
  let dynamicPa: number;
  let isWonderkid = false;

  if (safeAge >= 24) {
    const room = safeAge >= 29 ? Math.floor(rng() * 2) : Math.floor(rng() * 5); // 0..4
    dynamicPa = clamp(ca + room, ca, 96);
  } else {
    // U-21 true Wonderkid check (~5% globally, nudged slightly by academy rating & YOUTH_FACTORY DNA)
    const acadNorm = clamp(academyLevel / 20, 0.25, 1.0);
    const dnaBonus = clubDna === 'YOUTH_FACTORY' ? 0.015 : 0;
    const wonderkidChance = safeAge <= 21 ? clamp(0.035 + acadNorm * 0.025 + dnaBonus, 0.035, 0.075) : 0;

    if (safeAge <= 21 && rng() < wonderkidChance) {
      isWonderkid = true;
      // +15 to +24 above current CA, scaled to club youth academy rating
      const academyScale = 0.8 + acadNorm * 0.25;
      const rawSurge = (15 + Math.floor(rng() * 10)) * academyScale;
      const academyPaCap = clamp(Math.round(78 + acadNorm * 17), 82, 95);
      // Ensure top academies can produce 84-95 wonderkids while lower academies produce authentic regional gems
      const wkFloor = rep >= 68 ? Math.max(ca + 15, 84) : Math.max(ca + 15, 76);
      dynamicPa = clamp(Math.round(ca + rawSurge), Math.min(wkFloor, academyPaCap), academyPaCap);
    } else {
      // Standard age 16–23 player: PA = CA + random(4..12)
      const room = 4 + Math.floor(rng() * 9);
      const standardCap = rep >= 88 ? 93 : rep >= 78 ? 89 : rep >= 68 ? 85 : rep >= 55 ? 80 : 75;
      dynamicPa = clamp(ca + room, ca, Math.max(ca, standardCap));
    }
  }

  return { ca, dynamicPa, isWonderkid };
}

// ============================================================================
// PROPORTIONAL ATTRIBUTE-TO-CA SYNCHRONIZATION
// ============================================================================

const FOCUS_ATTR_POOLS: Record<
  PrimaryTrainingFocus,
  Record<'GK' | 'DEF' | 'MID' | 'ATT', Array<keyof PlayerAttributes>>
> = {
  Teknik: {
    GK: ['handling', 'distribution', 'firstTouch', 'passing', 'reflexes'],
    DEF: ['tackling', 'passing', 'firstTouch', 'crossing', 'dribbling'],
    MID: ['passing', 'firstTouch', 'dribbling', 'longShots', 'crossing'],
    ATT: ['finishing', 'firstTouch', 'dribbling', 'longShots', 'passing', 'crossing'],
  },
  Fisik: {
    GK: ['reflexes', 'agility', 'aerial', 'strength', 'stamina'],
    DEF: ['pace', 'acceleration', 'strength', 'stamina', 'aerial', 'agility'],
    MID: ['stamina', 'pace', 'acceleration', 'agility', 'strength'],
    ATT: ['pace', 'acceleration', 'agility', 'stamina', 'strength', 'aerial'],
  },
  'Taktik/Mental': {
    GK: ['positioning', 'decisions', 'composure', 'determination', 'workRate'],
    DEF: ['positioning', 'decisions', 'composure', 'determination', 'workRate', 'vision'],
    MID: ['vision', 'decisions', 'composure', 'offTheBall', 'workRate', 'positioning'],
    ATT: ['offTheBall', 'composure', 'decisions', 'vision', 'determination', 'workRate'],
  },
};

export function resolvePrimaryTrainingFocus(player: Player): PrimaryTrainingFocus {
  if (player.primaryTrainingFocus) return player.primaryTrainingFocus;
  switch (player.trainingFocus) {
    case 'Pace & Stamina':
      return 'Fisik';
    case 'Defensive Positioning':
    case 'Playmaking & Vision':
      return 'Taktik/Mental';
    case 'Finishing & Composure':
    case 'Ball Control & Dribbling':
    case 'Goalkeeping Reflexes':
      return 'Teknik';
    default:
      return player.position === 'CB' || player.position === 'DM'
        ? 'Taktik/Mental'
        : player.position === 'LB' || player.position === 'RB' || player.position === 'LW' || player.position === 'RW'
        ? 'Fisik'
        : 'Teknik';
  }
}

function positionToSyncGroup(pos: Position): 'GK' | 'DEF' | 'MID' | 'ATT' {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'DM' || pos === 'CM' || pos === 'AM') return 'MID';
  return 'ATT';
}

const PHYSICAL_ATTR_SET = new Set<keyof PlayerAttributes>([
  'pace',
  'acceleration',
  'stamina',
  'strength',
  'agility',
]);

/**
 * Synchronizes 2–3 position- and focus-relevant attributes whenever a player gains +1 CA.
 * - Strictly caps each attribute at 20 and clamps player.ca <= player.dynamicPa.
 * - Honors 50% physical training growth reduction during severe injury rehab (90+ days)
 *   without reducing dynamicPa.
 */
export function syncAttributesToCaGain(
  player: Player,
  caSteps = 1,
  rng: () => number = Math.random,
): Array<keyof PlayerAttributes> {
  if (player.freezeAttributes || caSteps <= 0) return [];
  player.ca = clamp(player.ca, 30, Math.max(30, player.dynamicPa));

  const focus = resolvePrimaryTrainingFocus(player);
  const group = positionToSyncGroup(player.position);
  const primaryPool = FOCUS_ATTR_POOLS[focus][group];
  const secondaryPool =
    focus === 'Teknik'
      ? FOCUS_ATTR_POOLS['Taktik/Mental'][group]
      : focus === 'Fisik'
      ? FOCUS_ATTR_POOLS.Teknik[group]
      : FOCUS_ATTR_POOLS.Teknik[group];

  const inSevereRehab =
    (player.severeRehabRemainingDays ?? 0) > 0 || (player.injuryInitialDays ?? 0) >= 90;

  const boosted: Array<keyof PlayerAttributes> = [];
  const totalAttrBumps = Math.max(1, caSteps) * (rng() < 0.55 ? 3 : 2);

  for (let i = 0; i < totalAttrBumps; i++) {
    const usePrimary = i < 2 || rng() < 0.65;
    const pool = usePrimary ? primaryPool : secondaryPool;
    // Prefer attributes that haven't hit 20 yet and haven't already been picked this step
    const candidates = pool.filter((k) => {
      const val = player.attributes[k] ?? 10;
      if (val >= 20) return false;
      if (inSevereRehab && PHYSICAL_ATTR_SET.has(k) && rng() < 0.5) return false;
      return true;
    });
    if (candidates.length === 0) continue;

    // Bias slightly toward lower attributes in the pool so growth feels organic and balanced
    const picked = candidates[Math.floor(rng() * candidates.length)];
    player.attributes[picked] = clamp((player.attributes[picked] ?? 10) + 1, 1, 20);
    boosted.push(picked);
  }

  return boosted;
}

