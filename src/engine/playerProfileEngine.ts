import {
  CareerState,
  Club,
  IncomingTransferOffer,
  Player,
  PlayerAttributes,
  PlayerCareerHistoryEntry,
  PlayerInjuryRecord,
  PlayerInjurySeverity,
  PlayerRole,
  Position,
  SquadRole,
} from '../types/game';
import { getLeagueMeta } from '../data/globalLeagues';
import { eurToBase, formatIDR } from '../i18n/translations';
import { addDaysISO } from './fmEngine';
import { calculateMarketValue, calculateWeeklyWage } from './worldGenerator';
import {
  AI_SQUAD_POSITION_CAPS,
  assignAuthenticClubSquadNumbers,
  assignUniqueShirtNumber,
  getSquadPositionBucket,
  isPlayerTransferOrLoanLocked,
  MAX_SQUAD_NUMBER,
  validateClubShirtNumberAssignment,
} from './transferEngine';
import { safeNonNegMoney } from './clubSystemsEngine';
import { syncAttributesToCaGain } from './playerAttributesEngine';

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function hashSeed(input: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
}

// ============================================================================
// 1. PHYSICAL BIOGRAPHY & DETERMINISTIC CAREER / INJURY HISTORY
// ============================================================================

export function generatePhysicalBio(
  playerId: string,
  position: Position,
  age: number,
): { heightCm: number; weightKg: number } {
  const rng = hashSeed(`bio_${playerId}_${position}`);
  const rangeByPos: Record<Position, [number, number]> = {
    GK: [185, 198],
    CB: [182, 195],
    ST: [176, 193],
    DM: [175, 189],
    CM: [172, 186],
    LB: [170, 184],
    RB: [170, 184],
    AM: [168, 183],
    LW: [167, 183],
    RW: [167, 183],
  };
  const [minH, maxH] = rangeByPos[position] ?? [173, 186];
  const youthAdj = age <= 17 ? -2 : age === 18 ? -1 : 0;
  const heightCm = clamp(Math.round(minH + rng() * (maxH - minH) + youthAdj), 165, 201);
  // Athletic football BMI ~21.8–24.2 (slightly leaner for wingers, sturdier for CB/GK/ST)
  const bmiBase =
    position === 'CB' || position === 'GK'
      ? 23.2
      : position === 'ST' || position === 'DM'
      ? 22.8
      : 22.1;
  const bmi = bmiBase + (rng() - 0.5) * 1.9 + (age <= 18 ? -0.8 : 0);
  const weightKg = clamp(Math.round(bmi * Math.pow(heightCm / 100, 2)), 58, 99);
  return { heightCm, weightKg };
}

function resolveClubLeagueLabel(club: Club): string {
  if (club.worldLeagueId) {
    const meta = getLeagueMeta(club.worldLeagueId);
    if (meta?.shortName) return meta.shortName;
    if (meta?.name) return meta.name;
  }
  if (club.country) return `${club.country} League`;
  return club.tier === 'LIGA_1' ? 'Top Division' : 'Second Division';
}

function pickRealisticClubsForPlayer(
  player: Player,
  excludeClubId: string | null,
  allClubs: Club[],
  rng: () => number,
  count: number,
): Club[] {
  if (allClubs.length === 0) return [];
  const natLower = (player.nationality || '').toLowerCase();
  const targetRep = clamp(player.ca, 48, 86);

  // Score candidate clubs by nationality match + realistic sporting level
  const scored: Array<{ club: Club; score: number }> = [];
  for (let i = 0; i < allClubs.length; i++) {
    const c = allClubs[i];
    if (excludeClubId && c.id === excludeClubId) continue;
    const countryLower = (c.country || '').toLowerCase();
    const natMatch =
      countryLower === natLower ||
      (natLower === 'england' && countryLower === 'united kingdom') ||
      (natLower === 'indonesia' && c.nationId === 'IDN');
    const repDiff = Math.abs(c.reputation - targetRep);
    if (repDiff > 24 && !natMatch) continue;
    const score =
      (natMatch ? 36 : 0) +
      Math.max(0, 26 - repDiff * 1.4) +
      rng() * 14;
    scored.push({ club: c, score });
  }

  if (scored.length === 0) {
    // Fallback to closest reputation club
    const fallback = allClubs
      .filter((c) => !excludeClubId || c.id !== excludeClubId)
      .sort((a, b) => Math.abs(a.reputation - targetRep) - Math.abs(b.reputation - targetRep))
      .slice(0, Math.max(count, 4));
    return fallback.slice(0, count);
  }

  scored.sort((a, b) => b.score - a.score);
  const topPool = scored.slice(0, Math.min(12, scored.length));
  const picked: Club[] = [];
  const usedIds = new Set<string>();
  for (let k = 0; k < count && topPool.length > 0; k++) {
    const idx = Math.floor(rng() * topPool.length);
    const cand = topPool.splice(idx, 1)[0].club;
    if (!usedIds.has(cand.id)) {
      usedIds.add(cand.id);
      picked.push(cand);
    }
  }
  return picked;
}

export function getPlayerLastClubInfo(
  player: Player,
): { clubName: string; leagueLabel: string; seasonLabel: string } | null {
  const hist = player.careerHistory;
  if (!hist || hist.length === 0) return null;
  for (let i = hist.length - 1; i >= 0; i--) {
    const row = hist[i];
    if (row.clubName && row.clubName.toLowerCase() !== 'free agent') {
      return {
        clubName: row.clubName,
        leagueLabel: row.leagueLabel,
        seasonLabel: row.seasonLabel,
      };
    }
  }
  return null;
}

export function seedPlayerCareerHistory(
  player: Player,
  club: Club | null | undefined,
  currentSeason: number,
  allClubs?: Record<string, Club> | Club[],
): PlayerCareerHistoryEntry[] {
  if (player.age <= 18) return [];
  const rng = hashSeed(`hist_v3_${player.id}_${player.nationality}`);
  const yearsPro = clamp(player.age - (player.ca >= 74 ? 18 : 19), 1, 6);
  const clubList: Club[] = !allClubs
    ? []
    : Array.isArray(allClubs)
    ? allClubs
    : Object.values(allClubs);

  // Pick realistic previous clubs from the active game world
  const isFreeAgent = !club;
  const pastClubsNeeded = isFreeAgent ? (yearsPro >= 3 ? 2 : 1) : yearsPro >= 3 && player.age >= 22 ? 1 : 0;
  const pastClubs =
    pastClubsNeeded > 0
      ? pickRealisticClubsForPlayer(player, club?.id ?? null, clubList, rng, pastClubsNeeded)
      : [];

  // Decide how many recent seasons were spent at the current club (if contracted)
  const seasonsAtCurrent = isFreeAgent
    ? 0
    : pastClubs.length > 0
    ? clamp(1 + Math.floor(rng() * Math.min(3, yearsPro - 1)), 1, yearsPro - 1)
    : yearsPro;

  const entries: PlayerCareerHistoryEntry[] = [];
  for (let i = yearsPro; i >= 1; i--) {
    const pastSeason = currentSeason - i;
    const startYr = 2025 + pastSeason;
    const seasonLabel = `${startYr}/${String((startYr + 1) % 100).padStart(2, '0')}`;
    const maturity = 1 - (i - 1) * 0.08;
    const baseApps = clamp(Math.round((16 + rng() * 19) * maturity), 6, 38);

    // Determine which club the player represented in this past season
    let seasonClub: Club | null = null;
    if (!isFreeAgent && i <= seasonsAtCurrent) {
      seasonClub = club ?? null;
    } else if (pastClubs.length > 0) {
      if (isFreeAgent && pastClubs.length >= 2) {
        // Most recent 1-2 seasons at pastClubs[0], earlier seasons at pastClubs[1]
        seasonClub = i <= Math.ceil(yearsPro / 2) ? pastClubs[0] : pastClubs[1];
      } else {
        seasonClub = pastClubs[0];
      }
    } else if (club) {
      seasonClub = club;
    }

    const clubName = seasonClub ? seasonClub.name : `${player.nationality} XI`;
    const leagueLabel = seasonClub
      ? resolveClubLeagueLabel(seasonClub)
      : `${player.nationality} League`;

    let goals = 0;
    let assists = 0;
    if (player.position === 'ST') {
      goals = Math.round(baseApps * (0.24 + (player.attributes.finishing / 20) * 0.34) * (0.75 + rng() * 0.5));
      assists = Math.round(baseApps * (0.06 + (player.attributes.passing / 20) * 0.14) * (0.7 + rng() * 0.6));
    } else if (player.position === 'LW' || player.position === 'RW' || player.position === 'AM') {
      goals = Math.round(baseApps * (0.14 + (player.attributes.finishing / 20) * 0.22) * (0.7 + rng() * 0.6));
      assists = Math.round(baseApps * (0.12 + (player.attributes.vision / 20) * 0.24) * (0.7 + rng() * 0.6));
    } else if (player.position === 'CM' || player.position === 'DM') {
      goals = Math.round(baseApps * (0.04 + (player.attributes.longShots / 20) * 0.12) * (0.6 + rng() * 0.7));
      assists = Math.round(baseApps * (0.08 + (player.attributes.passing / 20) * 0.18) * (0.7 + rng() * 0.6));
    } else if (player.position === 'LB' || player.position === 'RB') {
      goals = Math.round(baseApps * (0.02 + rng() * 0.05));
      assists = Math.round(baseApps * (0.07 + (player.attributes.crossing / 20) * 0.16) * (0.7 + rng() * 0.6));
    } else if (player.position === 'CB') {
      goals = Math.round(baseApps * (0.03 + (player.attributes.aerial / 20) * 0.06) * rng());
      assists = Math.round(baseApps * 0.03 * rng());
    }

    const ratingBase = 6.35 + ((player.ca - 52) / 42) * 0.95 + (rng() - 0.5) * 0.35;
    const avgRating = Number(clamp(ratingBase, 6.1, 7.95).toFixed(2));
    const motmCount = avgRating >= 7.25 ? Math.max(1, Math.round(baseApps * 0.14)) : Math.round(baseApps * 0.05 * rng());

    entries.push({
      season: pastSeason,
      seasonLabel,
      clubName,
      leagueLabel,
      apps: baseApps,
      goals: Math.max(0, goals),
      assists: Math.max(0, assists),
      avgRating,
      motmCount,
    });
  }
  return entries;
}

export function recordPlayerInjuryEvent(
  player: Player,
  date: string,
  season: number,
  nameId: string,
  nameEn: string,
  daysOut: number,
  severity: PlayerInjurySeverity = daysOut >= 21 ? 'SEVERE' : daysOut >= 8 ? 'KNOCK' : 'NIGGLE',
): void {
  if (!player.injuryHistory) player.injuryHistory = [];
  // Avoid duplicating an identical injury logged on the same day
  const duplicate = player.injuryHistory.some(
    (item) => item.date === date && item.nameEn === nameEn,
  );
  if (duplicate) return;
  player.injuryHistory.unshift({
    date,
    season,
    nameId,
    nameEn,
    daysOut,
    severity,
  });
  if (player.injuryHistory.length > 16) {
    player.injuryHistory = player.injuryHistory.slice(0, 16);
  }
}

// ============================================================================
// 2. TACTICAL ROLE SUITABILITY & STRENGTHS / WEAKNESSES SCOUT ANALYZER
// ============================================================================

interface RoleWeightSpec {
  role: PlayerRole;
  positions: Position[];
  labelId: string;
  labelEn: string;
  weights: Partial<Record<keyof PlayerAttributes, number>>;
}

const ROLE_WEIGHT_SPECS: RoleWeightSpec[] = [
  {
    role: 'Sweeper Keeper',
    positions: ['GK'],
    labelId: 'Sweeper Keeper',
    labelEn: 'Sweeper Keeper',
    weights: { reflexes: 0.22, distribution: 0.24, passing: 0.18, composure: 0.18, positioning: 0.18 },
  },
  {
    role: 'Goalkeeper',
    positions: ['GK'],
    labelId: 'Penjaga Gawang Klasik',
    labelEn: 'Traditional Goalkeeper',
    weights: { reflexes: 0.30, handling: 0.28, positioning: 0.22, aerial: 0.12, composure: 0.08 },
  },
  {
    role: 'Ball-Playing Defender',
    positions: ['CB'],
    labelId: 'Ball-Playing Defender',
    labelEn: 'Ball-Playing Defender',
    weights: { tackling: 0.22, positioning: 0.20, passing: 0.20, composure: 0.18, vision: 0.10, aerial: 0.10 },
  },
  {
    role: 'Central Defender',
    positions: ['CB'],
    labelId: 'Bek Tengah Murni',
    labelEn: 'Central Defender',
    weights: { tackling: 0.26, positioning: 0.24, strength: 0.20, aerial: 0.18, decisions: 0.12 },
  },
  {
    role: 'No-Nonsense Centre-Back',
    positions: ['CB'],
    labelId: 'Bek Stopper Fisik',
    labelEn: 'No-Nonsense Centre-Back',
    weights: { tackling: 0.28, strength: 0.26, aerial: 0.24, positioning: 0.14, determination: 0.08 },
  },
  {
    role: 'Wing-Back',
    positions: ['LB', 'RB'],
    labelId: 'Wing-Back Menyerang',
    labelEn: 'Attacking Wing-Back',
    weights: { pace: 0.20, stamina: 0.20, crossing: 0.20, dribbling: 0.14, tackling: 0.14, offTheBall: 0.12 },
  },
  {
    role: 'Inverted Wing-Back',
    positions: ['LB', 'RB'],
    labelId: 'Inverted Wing-Back',
    labelEn: 'Inverted Wing-Back',
    weights: { passing: 0.22, decisions: 0.20, composure: 0.16, vision: 0.16, tackling: 0.14, firstTouch: 0.12 },
  },
  {
    role: 'Full-Back',
    positions: ['LB', 'RB'],
    labelId: 'Full-Back Seimbang',
    labelEn: 'Balanced Full-Back',
    weights: { tackling: 0.22, positioning: 0.20, stamina: 0.18, crossing: 0.15, pace: 0.15, workRate: 0.10 },
  },
  {
    role: 'Deep-Lying Playmaker',
    positions: ['DM', 'CM'],
    labelId: 'Deep-Lying Playmaker',
    labelEn: 'Deep-Lying Playmaker',
    weights: { passing: 0.26, vision: 0.24, composure: 0.18, firstTouch: 0.16, decisions: 0.16 },
  },
  {
    role: 'Anchor Man',
    positions: ['DM'],
    labelId: 'Gelandang Jangkar',
    labelEn: 'Anchor Man',
    weights: { positioning: 0.26, tackling: 0.26, strength: 0.18, decisions: 0.18, composure: 0.12 },
  },
  {
    role: 'Ball-Winning Midfielder',
    positions: ['DM', 'CM'],
    labelId: 'Perebut Bola (BWM)',
    labelEn: 'Ball-Winning Midfielder',
    weights: { tackling: 0.26, workRate: 0.22, stamina: 0.20, strength: 0.16, determination: 0.16 },
  },
  {
    role: 'Box-to-Box Midfielder',
    positions: ['CM'],
    labelId: 'Box-to-Box Midfielder',
    labelEn: 'Box-to-Box Midfielder',
    weights: { stamina: 0.22, workRate: 0.20, passing: 0.16, tackling: 0.14, offTheBall: 0.14, longShots: 0.14 },
  },
  {
    role: 'Mezzala',
    positions: ['CM', 'AM'],
    labelId: 'Mezzala Half-Space',
    labelEn: 'Mezzala',
    weights: { dribbling: 0.20, offTheBall: 0.20, passing: 0.18, vision: 0.16, acceleration: 0.14, longShots: 0.12 },
  },
  {
    role: 'Advanced Playmaker',
    positions: ['AM', 'CM', 'LW', 'RW'],
    labelId: 'Playmaker Maju (No. 10)',
    labelEn: 'Advanced Playmaker',
    weights: { vision: 0.26, passing: 0.24, firstTouch: 0.18, dribbling: 0.16, composure: 0.16 },
  },
  {
    role: 'Shadow Striker',
    positions: ['AM'],
    labelId: 'Shadow Striker',
    labelEn: 'Shadow Striker',
    weights: { offTheBall: 0.24, finishing: 0.24, acceleration: 0.18, composure: 0.18, dribbling: 0.16 },
  },
  {
    role: 'Inside Forward',
    positions: ['LW', 'RW'],
    labelId: 'Inside Forward',
    labelEn: 'Inside Forward',
    weights: { finishing: 0.22, dribbling: 0.22, pace: 0.20, offTheBall: 0.18, acceleration: 0.18 },
  },
  {
    role: 'Inverted Winger',
    positions: ['LW', 'RW'],
    labelId: 'Inverted Winger',
    labelEn: 'Inverted Winger',
    weights: { dribbling: 0.22, passing: 0.20, vision: 0.18, crossing: 0.16, acceleration: 0.14, firstTouch: 0.10 },
  },
  {
    role: 'Winger',
    positions: ['LW', 'RW'],
    labelId: 'Sayap Klasik',
    labelEn: 'Touchline Winger',
    weights: { pace: 0.24, crossing: 0.24, dribbling: 0.22, acceleration: 0.18, stamina: 0.12 },
  },
  {
    role: 'Advanced Forward',
    positions: ['ST'],
    labelId: 'Advanced Forward',
    labelEn: 'Advanced Forward',
    weights: { finishing: 0.24, pace: 0.20, offTheBall: 0.20, acceleration: 0.18, composure: 0.18 },
  },
  {
    role: 'Complete Forward',
    positions: ['ST'],
    labelId: 'Penyerang Komplet',
    labelEn: 'Complete Forward',
    weights: { finishing: 0.20, firstTouch: 0.16, strength: 0.16, offTheBall: 0.16, dribbling: 0.16, aerial: 0.16 },
  },
  {
    role: 'Pressing Forward',
    positions: ['ST'],
    labelId: 'Pressing Forward',
    labelEn: 'Pressing Forward',
    weights: { workRate: 0.24, stamina: 0.20, determination: 0.18, finishing: 0.18, pace: 0.20 },
  },
  {
    role: 'Target Forward',
    positions: ['ST'],
    labelId: 'Target Man',
    labelEn: 'Target Forward',
    weights: { strength: 0.28, aerial: 0.28, finishing: 0.18, firstTouch: 0.14, composure: 0.12 },
  },
  {
    role: 'False Nine',
    positions: ['ST', 'AM'],
    labelId: 'False Nine',
    labelEn: 'False Nine',
    weights: { vision: 0.22, passing: 0.22, dribbling: 0.20, firstTouch: 0.18, offTheBall: 0.18 },
  },
  {
    role: 'Poacher',
    positions: ['ST'],
    labelId: 'Poacher Kotak Penalti',
    labelEn: 'Box Poacher',
    weights: { finishing: 0.30, offTheBall: 0.28, composure: 0.24, acceleration: 0.18 },
  },
];

export interface RoleSuitabilityScore {
  role: PlayerRole;
  labelId: string;
  labelEn: string;
  score: number; // 0..100
  isNaturalPosition: boolean;
}

export function evaluatePlayerRoleSuitability(player: Player): RoleSuitabilityScore[] {
  const playerPositions = new Set<Position>([player.position, ...player.secondaryPositions]);
  const a = player.attributes;

  return ROLE_WEIGHT_SPECS.filter((spec) => spec.positions.some((pos) => playerPositions.has(pos)))
    .map((spec) => {
      const isNaturalPosition = spec.positions.includes(player.position);
      let weightedSum = 0;
      let totalWeight = 0;
      for (const [k, w] of Object.entries(spec.weights)) {
        if (!w) continue;
        const val = a[k as keyof PlayerAttributes] ?? 10;
        weightedSum += val * w;
        totalWeight += w;
      }
      const rawAvg = totalWeight > 0 ? weightedSum / totalWeight : 10;
      // Convert FM 1..20 weighted average into intuitive 35..99% suitability score
      const posFactor = isNaturalPosition ? 1.0 : 0.91;
      const score = clamp(Math.round(((rawAvg / 20) * 102) * posFactor), 35, 99);
      return {
        role: spec.role,
        labelId: spec.labelId,
        labelEn: spec.labelEn,
        score,
        isNaturalPosition,
      };
    })
    .sort((a, b) => b.score - a.score);
}

export interface PlayerScoutBullets {
  strengths: Array<{ id: string; en: string }>;
  weaknesses: Array<{ id: string; en: string }>;
}

export function analyzePlayerStrengthsWeaknesses(player: Player): PlayerScoutBullets {
  const a = player.attributes;
  const strengths: Array<{ id: string; en: string }> = [];
  const weaknesses: Array<{ id: string; en: string }> = [];

  if (player.position === 'GK') {
    if (a.reflexes >= 15) strengths.push({ id: 'Refleks penyelamatan jarak dekat kelas atas', en: 'Elite close-range shot-stopping reflexes' });
    if (a.handling >= 15) strengths.push({ id: 'Tangkapan bola bersih dan minim muntah', en: 'Safe handling with minimal rebounds' });
    if (a.distribution >= 14 && a.passing >= 12) strengths.push({ id: 'Distribusi bola akurat untuk bangun serangan', en: 'Composed ball distribution from the back' });
    if (a.aerial >= 15) strengths.push({ id: 'Dominan memotong umpan silang udara', en: 'Commands the box on aerial crosses' });
    if (a.distribution <= 9) weaknesses.push({ id: 'Distribusi bola di bawah tekanan masih rawan', en: 'Distribution under high press is vulnerable' });
    if (a.aerial <= 10) weaknesses.push({ id: 'Kurang dominan mengantisipasi bola mati udara', en: 'Can struggle commanding high set-piece deliveries' });
  } else {
    if (a.pace >= 15 && a.acceleration >= 15) {
      strengths.push({ id: 'Kecepatan eksplosif mematikan di ruang terbuka', en: 'Explosive pace and acceleration in open space' });
    } else if (a.pace <= 9) {
      weaknesses.push({ id: 'Kecepatan lari terbatas saat transisi cepat', en: 'Lacks recovery pace during quick transitions' });
    }
    if (a.finishing >= 15 && a.composure >= 14) {
      strengths.push({ id: 'Penyelesaian akhir tenang dan klinis di depan gawang', en: 'Clinical and composed finisher inside the box' });
    }
    if (a.passing >= 15 && a.vision >= 14) {
      strengths.push({ id: 'Visi progresif dan akurasi umpan pemecah garis', en: 'Progressive vision and line-breaking passing range' });
    }
    if (a.dribbling >= 15 && a.firstTouch >= 14) {
      strengths.push({ id: 'Kontrol bola rapat dan dribel 1-lawan-1 merepotkan', en: 'Tight first touch and dangerous 1v1 ball carrying' });
    }
    if (a.tackling >= 15 && a.positioning >= 14) {
      strengths.push({ id: 'Disiplin membaca ruang dan kokoh dalam duel tekel', en: 'Intelligent defensive reading and strong tackling' });
    }
    if (a.stamina >= 15 && a.workRate >= 15) {
      strengths.push({ id: 'Daya jelajah tinggi sepanjang 90 menit pressing', en: 'Relentless 90-minute engine suited to high pressing' });
    } else if (a.stamina <= 10) {
      weaknesses.push({ id: 'Kebugaran cepat menurun di 25 menit terakhir', en: 'Stamina fades in the final quarter of matches' });
    }
    if (a.strength >= 15 && a.aerial >= 14) {
      strengths.push({ id: 'Kuat dalam duel fisik dan bola udara', en: 'Physically dominant in ground and aerial duels' });
    } else if (a.strength <= 9) {
      weaknesses.push({ id: 'Mudah tergeser dalam duel badan melawan bek fisik', en: 'Can be outmuscled in physical shoulder-to-shoulder duels' });
    }
    if (a.composure <= 10) {
      weaknesses.push({ id: 'Terkadang terburu-buru mengambil keputusan di momen genting', en: 'Can rush decisions under high-pressure moments' });
    }
    if (a.decisions <= 10) {
      weaknesses.push({ id: 'Konsistensi pemilihan keputusan masih perlu diasah', en: 'Inconsistent decision-making in key phases' });
    }
  }

  if (player.dynamicPa - player.ca >= 8 && player.age <= 22) {
    strengths.push({ id: 'Ruang berkembang masih sangat besar menuju potensi puncak', en: 'High development ceiling with major room to grow' });
  }
  if (player.preferredFoot === 'Either') {
    strengths.push({ id: 'Kedua kaki sama aktif, sulit ditebak lawan', en: 'Two-footed versatility makes him unpredictable' });
  }
  if (player.contractYears <= 1 && player.clubId) {
    weaknesses.push({ id: 'Sisa kontrak tinggal 1 tahun (rawan Bosman gratis)', en: 'Entering final year of contract (Bosman departure risk)' });
  }
  if ((player.injuryHistory?.length ?? 0) >= 3) {
    weaknesses.push({ id: 'Memiliki beberapa catatan cedera, butuh rotasi terukur', en: 'Recurring medical history requires careful load rotation' });
  }
  if (player.age >= 32) {
    weaknesses.push({ id: 'Atribut fisik mulai mengalami penurunan alami faktor usia', en: 'Natural physical decline expected due to age' });
  }

  if (strengths.length === 0) {
    strengths.push({ id: 'Profil atribut seimbang dan mudah beradaptasi dalam tim', en: 'Well-rounded attribute profile adaptable to team needs' });
  }
  if (weaknesses.length === 0) {
    weaknesses.push({ id: 'Tidak ada kelemahan mencolok untuk level kompetisinya saat ini', en: 'No glaring technical weaknesses at current competition level' });
  }

  return {
    strengths: strengths.slice(0, 4),
    weaknesses: weaknesses.slice(0, 4),
  };
}

// ============================================================================
// 3. DIRECT CONTRACT RENEWAL NEGOTIATION ENGINE
// ============================================================================

export interface ContractRenewalProposal {
  wageWeekly: number;
  contractYears: number;
  squadRole: SquadRole;
  releaseClause: number;
}

export interface ContractExpectation {
  expectedWageWeekly: number;
  minAcceptableWageWeekly: number;
  desiredYears: number;
  desiredRole: SquadRole;
  desiredClause: number;
  agentMood: 'EAGER' | 'OPEN' | 'CAUTIOUS';
}

const ROLE_WEIGHT: Record<SquadRole, number> = {
  StarPlayer: 5,
  ImportantPlayer: 4,
  RegularStarter: 3,
  SquadPlayer: 2,
  ImpactSub: 2,
  Prospect: 1,
};

export function calculateContractRenewalExpectation(
  player: Player,
  club: Club,
  career: CareerState,
): ContractExpectation {
  const baselineWage = calculateWeeklyWage(player.ca, club.tier);
  const currentWage = Math.max(player.wageWeekly, baselineWage * 0.85);
  const avgRating =
    player.seasonStats.ratingCount >= 3
      ? player.seasonStats.ratingSum / player.seasonStats.ratingCount
      : 6.8;

  const formBoost = avgRating >= 7.3 ? 1.15 : avgRating >= 7.0 ? 1.07 : 1.0;
  const ageFactor = player.age >= 33 ? 0.84 : player.age >= 31 ? 0.92 : player.age <= 22 && player.dynamicPa >= player.ca + 6 ? 1.12 : 1.04;
  const interestFactor = (player.interestedClubIds?.length ?? 0) > 0 ? 1.1 : 1.0;

  const expectedWageWeekly = Math.max(
    eurToBase(400),
    Math.round((Math.max(currentWage, baselineWage) * formBoost * ageFactor * interestFactor) / eurToBase(100)) *
      eurToBase(100),
  );
  const minAcceptableWageWeekly = Math.round(expectedWageWeekly * 0.88);

  const desiredYears = player.age >= 33 ? 2 : player.age >= 30 ? 3 : 4;

  const squad = Object.values(career.players)
    .filter((p) => p.clubId === club.id && !p.isAcademy)
    .sort((a, b) => b.ca - a.ca);
  const rankIdx = Math.max(0, squad.findIndex((p) => p.id === player.id));
  const desiredRole: SquadRole =
    rankIdx <= 2
      ? 'StarPlayer'
      : rankIdx <= 6
      ? 'ImportantPlayer'
      : rankIdx <= 12
      ? 'RegularStarter'
      : player.age <= 20
      ? 'Prospect'
      : 'SquadPlayer';

  const desiredClause = Math.min(
    eurToBase(280_000_000),
    Math.round((Math.max(player.marketValue, calculateMarketValue(player.ca, player.dynamicPa, player.age, club.tier, desiredYears)) * 1.75) / eurToBase(100_000)) *
      eurToBase(100_000),
  );

  const trust = player.managerTrust ?? 68;
  const agentMood: 'EAGER' | 'OPEN' | 'CAUTIOUS' =
    player.morale >= 75 && trust >= 70 ? 'EAGER' : player.morale >= 52 ? 'OPEN' : 'CAUTIOUS';

  return {
    expectedWageWeekly,
    minAcceptableWageWeekly,
    desiredYears,
    desiredRole,
    desiredClause,
    agentMood,
  };
}

export interface ContractRenewalResult {
  decision: 'ACCEPT' | 'COUNTER' | 'REJECT';
  messageId: string;
  messageEn: string;
  counterOffer?: ContractRenewalProposal;
}

export function evaluateContractRenewalOffer(
  player: Player,
  club: Club,
  career: CareerState,
  offer: ContractRenewalProposal,
): ContractRenewalResult {
  const exp = calculateContractRenewalExpectation(player, club, career);
  const wageRatio = offer.wageWeekly / Math.max(1, exp.expectedWageWeekly);
  const roleDiff = ROLE_WEIGHT[offer.squadRole] - ROLE_WEIGHT[exp.desiredRole];
  const yearsDiff = Math.abs(offer.contractYears - exp.desiredYears);
  const clausePenalty =
    offer.releaseClause > 0 && offer.releaseClause > exp.desiredClause * 1.6 ? -0.08 : 0;
  const loyaltyBonus = (player.morale >= 78 ? 0.06 : 0) + ((player.managerTrust ?? 65) >= 75 ? 0.05 : 0);

  // Check if club has wage space (allow small buffer up to 112% of wage budget)
  const currentClubWage = Object.values(career.players)
    .filter((p) => p.clubId === club.id)
    .reduce((sum, p) => sum + p.wageWeekly, 0);
  const projectedClubWage = currentClubWage - player.wageWeekly + offer.wageWeekly;
  if (projectedClubWage > club.finances.wageBudgetWeekly * 1.15) {
    return {
      decision: 'REJECT',
      messageId: `Dewan memblokir tawaran karena total beban gaji akan melampaui batas anggaran klub (${formatIDR(club.finances.wageBudgetWeekly, 'id')}/mgg).`,
      messageEn: `The board blocked this offer as projected payroll exceeds the club wage cap (${formatIDR(club.finances.wageBudgetWeekly, 'en')}/wk).`,
    };
  }

  const effectiveScore = wageRatio + roleDiff * 0.08 - yearsDiff * 0.03 + clausePenalty + loyaltyBonus;

  if (effectiveScore >= 0.96 && offer.wageWeekly >= exp.minAcceptableWageWeekly * 0.96) {
    return {
      decision: 'ACCEPT',
      messageId: `${player.name} dan agennya sepakat menandatangani kontrak baru ${offer.contractYears} tahun senilai ${formatIDR(offer.wageWeekly, 'id')}/mgg!`,
      messageEn: `${player.name} and his agent agreed to a new ${offer.contractYears}-year contract worth ${formatIDR(offer.wageWeekly, 'en')}/wk!`,
    };
  }

  if (effectiveScore >= 0.78) {
    const counterWage = Math.round(((offer.wageWeekly + exp.expectedWageWeekly * 1.03) / 2) / eurToBase(100)) * eurToBase(100);
    return {
      decision: 'COUNTER',
      messageId: `Agen ${player.name} tertarik bertahan, namun meminta sedikit penyesuaian ke ${formatIDR(counterWage, 'id')}/mgg untuk ${exp.desiredYears} tahun.`,
      messageEn: `${player.name}'s agent is keen to stay, but counters at ${formatIDR(counterWage, 'en')}/wk over ${exp.desiredYears} years.`,
      counterOffer: {
        wageWeekly: Math.max(exp.minAcceptableWageWeekly, counterWage),
        contractYears: exp.desiredYears,
        squadRole: roleDiff < 0 ? exp.desiredRole : offer.squadRole,
        releaseClause: exp.desiredClause,
      },
    };
  }

  return {
    decision: 'REJECT',
    messageId: `Agen ${player.name} menilai paket gaji & peran yang ditawarkan masih jauh di bawah ekspektasi (${formatIDR(exp.expectedWageWeekly, 'id')}/mgg).`,
    messageEn: `${player.name}'s agent feels the wage and squad role package falls well short of expectations (${formatIDR(exp.expectedWageWeekly, 'en')}/wk).`,
  };
}

// ============================================================================
// 4. OFFER TO CLUBS (OUTBOUND TRANSFER / LOAN MARKET ENGINE)
// ============================================================================

export interface OfferToClubsResult {
  ok: boolean;
  offersGenerated: number;
  buyingClubNames: string[];
  messageId: string;
  messageEn: string;
}

export function offerPlayerToClubs(
  career: CareerState,
  playerId: string,
  askingPrice: number,
  dealType: 'PERMANENT' | 'LOAN',
): OfferToClubsResult {
  const player = career.players[playerId];
  const userClub = career.clubs[career.userClubId];
  if (!player || !userClub || player.clubId !== userClub.id) {
    return {
      ok: false,
      offersGenerated: 0,
      buyingClubNames: [],
      messageId: 'Pemain bukan milik klub Anda saat ini.',
      messageEn: 'This player does not currently belong to your club.',
    };
  }
  if (isPlayerTransferOrLoanLocked(player, career)) {
    return {
      ok: false,
      offersGenerated: 0,
      buyingClubNames: [],
      messageId: 'Pemain sedang dipinjamkan atau sudah terkunci pada kesepakatan bursa transfer ini.',
      messageEn: 'This player is already loaned out or locked by a completed deal in this window.',
    };
  }

  if (dealType === 'LOAN') {
    player.loanListed = true;
  } else {
    player.transferListed = true;
  }

  const rng = hashSeed(`offer_${player.id}_${career.currentDate}_${askingPrice}_${dealType}`);
  const effectiveAsk = Math.max(eurToBase(40_000), safeNonNegMoney(askingPrice));
  const priceRatio = effectiveAsk / Math.max(1, safeNonNegMoney(player.marketValue));

  // Filter realistic AI suitors — single O(N) pre-aggregation across all clubs (zero UI lag)
  const existingPendingClubIds = new Set(
    (career.incomingOffers ?? [])
      .filter((o) => o.playerId === player.id && o.status === 'PENDING')
      .map((o) => o.buyingClubId),
  );

  const targetBucket = getSquadPositionBucket(player.position);
  const bucketCap = AI_SQUAD_POSITION_CAPS[targetBucket];
  const bucketCountByClub = new Map<string, number>();
  const weakestBucketCaByClub = new Map<string, number>();

  for (const p of Object.values(career.players)) {
    if (!p.clubId || p.isAcademy) continue;
    if (getSquadPositionBucket(p.position) !== targetBucket) continue;
    bucketCountByClub.set(p.clubId, (bucketCountByClub.get(p.clubId) ?? 0) + 1);
    const prevMin = weakestBucketCaByClub.get(p.clubId);
    if (prevMin === undefined || p.ca < prevMin) {
      weakestBucketCaByClub.set(p.clubId, p.ca);
    }
  }

  const playerWage = safeNonNegMoney(player.wageWeekly);

  const candidates = Object.values(career.clubs)
    .filter((c) => {
      if (c.id === userClub.id) return false;
      if (existingPendingClubIds.has(c.id)) return false;

      // Enforce AI squad position caps (allow clear upgrade at cap, strictly block hoarding above cap)
      const count = bucketCountByClub.get(c.id) ?? 0;
      const weakestCa = weakestBucketCaByClub.get(c.id) ?? 0;
      if (count > bucketCap) return false;
      if (count === bucketCap && player.ca < weakestCa + 3) return false;

      const clubTransferBudget = safeNonNegMoney(c.finances.transferBudget);
      const clubWageBudget = safeNonNegMoney(c.finances.wageBudgetWeekly);
      if (dealType === 'PERMANENT') {
        if (clubTransferBudget < effectiveAsk * 0.72) return false;
      } else {
        if (clubWageBudget < playerWage * 0.4) return false;
      }
      // Realistic sporting tier alignment
      const repDelta = c.reputation - userClub.reputation;
      if (dealType === 'LOAN' && repDelta > 8) return false; // Loan destinations are usually same/lower tier
      if (dealType === 'PERMANENT' && repDelta < -22 && player.ca >= 75) return false;
      return true;
    })
    .map((c) => {
      const sameConf = c.confederation === userClub.confederation ? 18 : 4;
      const sameNation = c.nationId === userClub.nationId ? 14 : 0;
      const count = bucketCountByClub.get(c.id) ?? 0;
      const needBonus = count < bucketCap ? 10 : -4;
      const budgetComfort =
        dealType === 'PERMANENT'
          ? clamp((safeNonNegMoney(c.finances.transferBudget) / Math.max(1, effectiveAsk)) * 12, 0, 22)
          : 14;
      const valueFit =
        dealType === 'LOAN'
          ? 16
          : priceRatio <= 0.9
          ? 22
          : priceRatio <= 1.1
          ? 12
          : priceRatio <= 1.3
          ? 2
          : -18;
      const ageFit =
        dealType === 'LOAN'
          ? player.age <= 22
            ? 14
            : 4
          : player.age <= 27
          ? 10
          : player.age <= 31
          ? 4
          : -4;
      return {
        club: c,
        score: sameConf + sameNation + needBonus + budgetComfort + valueFit + ageFit + rng() * 16,
      };
    })
    .filter((item) => item.score >= 22)
    .sort((a, b) => b.score - a.score);

  const maxOffers = dealType === 'LOAN' ? 3 : priceRatio <= 0.9 ? 3 : priceRatio <= 1.15 ? 2 : 1;
  const picked = candidates.slice(0, maxOffers);

  if (picked.length === 0) {
    return {
      ok: true,
      offersGenerated: 0,
      buyingClubNames: [],
      messageId:
        dealType === 'LOAN'
          ? `${player.name} telah masuk daftar pinjaman, namun belum ada klub yang mengirim tawaran hari ini.`
          : `${player.name} telah ditawarkan dengan harga ${formatIDR(effectiveAsk, 'id')}, namun klub peminat menilai harga masih terlalu tinggi.`,
      messageEn:
        dealType === 'LOAN'
          ? `${player.name} has been listed for loan, though no clubs submitted an immediate offer today.`
          : `${player.name} was offered at ${formatIDR(effectiveAsk, 'en')}, but interested clubs felt the asking price was too steep.`,
    };
  }

  if (!career.incomingOffers) career.incomingOffers = [];
  const buyingClubNames: string[] = [];

  picked.forEach(({ club }, idx) => {
    buyingClubNames.push(club.name);
    const bidRatio = dealType === 'LOAN' ? 0.1 : clamp(0.84 + rng() * 0.2, 0.8, 1.04);
    const totalFee = safeNonNegMoney(
      dealType === 'LOAN'
        ? Math.max(eurToBase(25_000), Math.round((safeNonNegMoney(player.marketValue) * 0.08) / eurToBase(25_000)) * eurToBase(25_000))
        : Math.min(
            Math.round(safeNonNegMoney(club.finances.transferBudget) * 0.92),
            Math.round((effectiveAsk * bidRatio) / eurToBase(50_000)) * eurToBase(50_000),
          ),
    );
    const upfrontPct = dealType === 'LOAN' ? 1 : 0.75;
    const feeUpfront = safeNonNegMoney(Math.round(totalFee * upfrontPct));
    const installments = safeNonNegMoney(totalFee - feeUpfront);

    const offer: IncomingTransferOffer = {
      id: `inc_otc_${player.id}_${club.id}_${Date.now()}_${idx}`,
      playerId: player.id,
      buyingClubId: club.id,
      feeUpfront,
      installments,
      sellOnPct: dealType === 'PERMANENT' && player.age <= 24 ? 10 : 0,
      dealType,
      date: career.currentDate,
      expiresDate: addDaysISO(career.currentDate, 7),
      status: 'PENDING',
      noteId:
        dealType === 'LOAN'
          ? `${club.name} merespons Offer to Clubs Anda dengan tawaran peminjaman penuh untuk ${player.name}.`
          : `${club.name} merespons Offer to Clubs Anda dengan tawaran permanen resmi untuk ${player.name}.`,
      noteEn:
        dealType === 'LOAN'
          ? `${club.name} responded to your Offer to Clubs with a formal loan bid for ${player.name}.`
          : `${club.name} responded to your Offer to Clubs with an official permanent bid for ${player.name}.`,
    };
    career.incomingOffers!.unshift(offer);
  });

  career.inbox.unshift({
    id: `msg_otc_${player.id}_${Date.now()}`,
    date: career.currentDate,
    read: false,
    category: 'Transfer',
    titleId: `Respons Offer to Clubs: ${picked.length} Tawaran untuk ${player.name}`,
    titleEn: `Offer to Clubs Response: ${picked.length} Bid(s) for ${player.name}`,
    bodyId: `${buyingClubNames.join(', ')} langsung merespons penawaran Anda dengan proposal ${dealType === 'LOAN' ? 'pinjaman' : 'transfer permanen'} resmi. Buka tab Bursa Transfer → Tawaran Masuk untuk meninjau atau negosiasi balik.`,
    bodyEn: `${buyingClubNames.join(', ')} responded immediately with official ${dealType === 'LOAN' ? 'loan' : 'permanent transfer'} bids. Open Transfer Hub → Incoming Offers to accept, counter, or reject.`,
  });

  return {
    ok: true,
    offersGenerated: picked.length,
    buyingClubNames,
    messageId: `${picked.length} klub (${buyingClubNames.join(', ')}) langsung mengirim tawaran resmi ke tab Tawaran Masuk!`,
    messageEn: `${picked.length} club(s) (${buyingClubNames.join(', ')}) immediately submitted official bids in Incoming Offers!`,
  };
}

// ============================================================================
// 5. SQUAD SHIRT NUMBERS & AUTO-ASSIGNMENT
// ============================================================================

export function updateClubShirtNumber(
  career: CareerState,
  clubId: string,
  playerId: string,
  rawNumber: number,
): { ok: boolean; swappedWithName?: string; reasonId?: string; reasonEn?: string } {
  const club = career.clubs[clubId];
  const targetPlayer = career.players[playerId];
  if (!targetPlayer || targetPlayer.clubId !== clubId) {
    return {
      ok: false,
      reasonId: 'Pemain tidak ditemukan di skuad klub.',
      reasonEn: 'Player not found in club squad.',
    };
  }

  const targetNum = clamp(Math.round(rawNumber), 1, MAX_SQUAD_NUMBER);
  const validation = validateClubShirtNumberAssignment(club, clubId, targetPlayer, targetNum);
  if (!validation.ok) {
    return {
      ok: false,
      reasonId: validation.reasonId,
      reasonEn: validation.reasonEn,
    };
  }

  const previousNum = targetPlayer.shirtNumber;
  if (previousNum === targetNum) return { ok: true };

  const existingHolder = Object.values(career.players).find(
    (p) => p.clubId === clubId && p.id !== playerId && p.shirtNumber === targetNum,
  );

  targetPlayer.shirtNumber = targetNum;
  if (existingHolder) {
    const canSwapBack =
      previousNum >= 1 &&
      previousNum <= MAX_SQUAD_NUMBER &&
      validateClubShirtNumberAssignment(club, clubId, existingHolder, previousNum).ok;
    existingHolder.shirtNumber = canSwapBack
      ? previousNum
      : assignUniqueShirtNumber(career.players, clubId, existingHolder.position, undefined, existingHolder.id, {
          club,
          isAcademy: existingHolder.isAcademy,
          age: existingHolder.age,
        });
    return { ok: true, swappedWithName: existingHolder.name };
  }
  return { ok: true };
}

export function autoAssignClubShirtNumbers(career: CareerState, clubId: string): void {
  const club = career.clubs[clubId];
  if (!club) return;

  const clubPlayers = Object.values(career.players).filter((p) => p.clubId === clubId);
  assignAuthenticClubSquadNumbers(club, clubPlayers, { forceReassignAll: true });
}

// ============================================================================
// 6. SAVE MIGRATION V3: REALISTIC FREE AGENT REBALANCING & HISTORY REPAIR
// ============================================================================

export function rebalanceUnrealisticFreeAgentsAndHistories(career: CareerState): void {
  const allClubs = Object.values(career.clubs);
  if (allClubs.length === 0) return;

  // Build single-pass club squad size & used shirt numbers map
  const clubSquadCounts = new Map<string, number>();
  const clubUsedNumbers = new Map<string, Set<number>>();
  for (const p of Object.values(career.players)) {
    if (!p.clubId) continue;
    if (!p.isAcademy) {
      clubSquadCounts.set(p.clubId, (clubSquadCounts.get(p.clubId) ?? 0) + 1);
    }
    if (p.shirtNumber > 0) {
      let set = clubUsedNumbers.get(p.clubId);
      if (!set) {
        set = new Set<number>();
        clubUsedNumbers.set(p.clubId, set);
      }
      set.add(p.shirtNumber);
    }
  }

  const aiClubs = allClubs.filter((c) => c.id !== career.userClubId);

  // 1. Identify unrealistic high-CA/PA free agents
  const freeAgents = Object.values(career.players)
    .filter((p) => p.clubId === null && !p.isAcademy)
    .sort((a, b) => b.ca - a.ca || b.dynamicPa - a.dynamicPa);

  let notableFreeKept = 0;

  for (const fa of freeAgents) {
    const isYoungWonderkid = fa.age <= 24 && (fa.ca >= 68 || fa.dynamicPa >= 75);
    const isHighStar = fa.ca >= 74 || fa.dynamicPa >= 79;

    if (!isYoungWonderkid && !isHighStar) continue;

    // Allow at most 2 realistic older notable out-of-contract pros (age >= 26, CA 74-77, PA <= 78)
    if (!isYoungWonderkid && fa.age >= 26 && fa.ca <= 77 && fa.dynamicPa <= 78 && notableFreeKept < 2) {
      notableFreeKept += 1;
      continue;
    }

    // Re-home unrealistic free agent into a fitting AI club
    const rng = hashSeed(`rehome_${fa.id}_${career.id}`);
    const natLower = (fa.nationality || '').toLowerCase();
    let bestClub: Club | null = null;
    let bestScore = -1e9;

    for (let i = 0; i < aiClubs.length; i++) {
      const c = aiClubs[i];
      const squadCount = clubSquadCounts.get(c.id) ?? 0;
      if (squadCount >= 31) continue;
      const repDiff = Math.abs(c.reputation - fa.ca);
      if (repDiff > 16) continue;
      const countryLower = (c.country || '').toLowerCase();
      const natMatch = countryLower === natLower || (natLower === 'indonesia' && c.nationId === 'IDN');
      const score = (natMatch ? 30 : 0) + (20 - repDiff * 1.3) + (squadCount < 25 ? 8 : 0) + rng() * 10;
      if (score > bestScore) {
        bestScore = score;
        bestClub = c;
      }
    }

    if (bestClub) {
      fa.clubId = bestClub.id;
      fa.isForeign = (bestClub.country || '').toLowerCase() !== natLower;
      fa.contractYears = fa.age >= 31 ? 2 : 3 + Math.floor(rng() * 2);
      fa.wageWeekly = calculateWeeklyWage(fa.ca, bestClub.tier);
      fa.marketValue = calculateMarketValue(fa.ca, fa.dynamicPa, fa.age, bestClub.tier, fa.contractYears);
      fa.lastWeekValue = fa.marketValue;
      fa.releaseClause = Math.min(eurToBase(280_000_000), Math.round(fa.marketValue * 1.75));
      fa.transferListed = false;
      fa.loanListed = false;

      // Assign an unused shirt number
      let used = clubUsedNumbers.get(bestClub.id);
      if (!used) {
        used = new Set<number>();
        clubUsedNumbers.set(bestClub.id, used);
      }
      let assignedNum = 12;
      for (let n = 12; n <= 99; n++) {
        if (!used.has(n)) {
          assignedNum = n;
          break;
        }
      }
      fa.shirtNumber = assignedNum;
      used.add(assignedNum);
      clubSquadCounts.set(bestClub.id, (clubSquadCounts.get(bestClub.id) ?? 0) + 1);
    } else {
      // Fallback: gently normalize remaining unplaced free agent into realistic out-of-contract band
      fa.ca = Math.min(fa.ca, fa.age <= 24 ? 63 : 72);
      fa.dynamicPa = Math.min(fa.dynamicPa, fa.age <= 24 ? Math.max(fa.ca, 69) : Math.max(fa.ca, 73));
      fa.marketValue = calculateMarketValue(fa.ca, fa.dynamicPa, fa.age, null, 0);
      fa.lastWeekValue = fa.marketValue;
      fa.wageWeekly = Math.round(calculateWeeklyWage(fa.ca, null) * 0.85);
    }
  }

  // 2. Repair career histories: eagerly seed user squad & Free Agents; for AI club players keep real played seasons (season >= 1) and prune redundant synthetic-only rows (PlayerModal generates them deterministically on demand in <0.1ms, saving ~5MB of save/clone overhead)
  for (const p of Object.values(career.players)) {
    if (p.age <= 18) continue;
    const pClub = p.clubId ? career.clubs[p.clubId] : null;
    const isPriority = p.clubId === career.userClubId || p.clubId === null;
    const hist = p.careerHistory;
    const recordedRealSeasons = (hist ?? []).filter(
      (h) =>
        h.season >= 1 &&
        h.clubName &&
        h.clubName !== 'Free Agent' &&
        h.leagueLabel !== 'Division 1' &&
        h.leagueLabel !== 'Division 2',
    );

    if (isPriority) {
      const needsRepair =
        !hist ||
        hist.length === 0 ||
        hist.some(
          (h) =>
            h.clubName === 'Free Agent' ||
            h.leagueLabel === 'Division 1' ||
            h.leagueLabel === 'Division 2' ||
            !h.clubName,
        );
      if (needsRepair) {
        const seeded = seedPlayerCareerHistory(p, pClub, career.season, allClubs);
        if (recordedRealSeasons.length > 0) {
          const recordedSeasonNums = new Set(recordedRealSeasons.map((r) => r.season));
          p.careerHistory = [
            ...seeded.filter((s) => !recordedSeasonNums.has(s.season)),
            ...recordedRealSeasons,
          ].sort((a, b) => a.season - b.season);
        } else {
          p.careerHistory = seeded;
        }
      }
    } else if (hist && hist.length > 0) {
      // Keep only real in-save played seasons on non-user AI players so state cloning & IndexedDB stay blazing fast
      p.careerHistory = recordedRealSeasons.length > 0 ? recordedRealSeasons : undefined;
    }
  }
}

// ============================================================================
// 8. MINUTES-DRIVEN YOUTH DEVELOPMENT (16-21) & GRADUAL VETERAN AGING CURVE (31+)
// ============================================================================

export interface WonderkidGrowthStatus {
  code: 'RAPID' | 'STEADY' | 'NEEDS_MINUTES';
  labelId: string;
  labelEn: string;
  toneClass: string;
}

/**
 * Evaluates a player's current monthly/seasonal development momentum for UI trackers:
 * - ▲ Pesat (Rapid): High remaining potential + regular competitive minutes + strong form/loan play
 * - ↗ Stabil (Steady): Consistent progression or solid academy/rotation minutes
 * - ▶ Butuh Menit Bermain (Needs Minutes): Youth/wonderkid lacking competitive minutes or bench-warming on loan
 */
export function getWonderkidGrowthStatus(
  player: Player,
  career: CareerState,
): WonderkidGrowthStatus {
  const seniorApps = player.seasonStats?.apps ?? 0;
  const loanApps = player.loanSeasonStats?.apps ?? 0;
  const youthApps = player.youthSeasonStats?.apps ?? 0;
  const effectiveApps = player.isAcademy
    ? seniorApps + loanApps + youthApps * 0.6
    : seniorApps + loanApps + youthApps * 0.25;
  const weeks = Math.max(4, Math.min(34, career.currentWeek));
  const minutesShare = clamp(effectiveApps / weeks, 0, 1.2);
  const remainingPotential = Math.max(0, player.dynamicPa - player.ca);
  const avgRating =
    player.seasonStats.ratingCount > 0
      ? player.seasonStats.ratingSum / player.seasonStats.ratingCount
      : player.loanSeasonStats?.avgRating ?? 6.6;

  const recentLogs = (player.monthlyProgressLog ?? []).slice(-2);
  const recentCaDelta = recentLogs.reduce((acc, log) => acc + Math.max(0, log.deltaCa), 0);
  const isLoaned = Boolean(
    (career.activeLoans ?? []).find((l) => l.status === 'ACTIVE' && l.playerId === player.id),
  );
  const loanWeeks = Math.max(1, career.currentWeek - (player.loanStartedWeek ?? 1) + 1);
  const loanBenchStall = isLoaned && loanWeeks >= 4 && loanApps / loanWeeks < 0.35;

  if (
    loanBenchStall ||
    (player.age <= 21 &&
      remainingPotential >= 4 &&
      career.currentWeek >= 5 &&
      minutesShare < 0.22 &&
      !player.isAcademy)
  ) {
    return {
      code: 'NEEDS_MINUTES',
      labelId: '▶ Butuh Menit Bermain',
      labelEn: '▶ Needs Minutes',
      toneClass: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
    };
  }

  if (
    remainingPotential >= 6 &&
    (recentCaDelta >= 1 ||
      (minutesShare >= 0.48 && avgRating >= 6.95) ||
      player.breakthroughSurgeSeason === career.season ||
      player.academyReadiness === 'RAPID_GROWTH')
  ) {
    return {
      code: 'RAPID',
      labelId: '▲ Pesat',
      labelEn: '▲ Rapid',
      toneClass: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35',
    };
  }

  if (player.age <= 21 && remainingPotential >= 4 && effectiveApps < 1 && career.currentWeek >= 6) {
    return {
      code: 'NEEDS_MINUTES',
      labelId: '▶ Butuh Menit Bermain',
      labelEn: '▶ Needs Minutes',
      toneClass: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
    };
  }

  return {
    code: 'STEADY',
    labelId: '↗ Stabil',
    labelEn: '↗ Steady',
    toneClass: 'text-sky-300 bg-sky-500/15 border-sky-500/35',
  };
}

/**
 * Evaluates weekly attribute & CA progression for a single player:
 * - Ages 16-21 (Wonderkids/Youth): Scaled by remainingPotential (PA - CA), Determination/WorkRate,
 *   Training Facility rating, Head of Youth rating, and actual competitive senior/loan minutes.
 *   Well-nurtured wonderkids (PA >= 84) gain roughly +3 to +6 CA per season without exceeding PA.
 * - Severe long-term injury rehab (90+ days): Physical training growth is halved during rehab
 *   without permanently reducing dynamicPa.
 * - Ages 22-24: Moderate match-driven refinement.
 * - Ages 25-30: Peak stability (slight mental/technical polish on strong form).
 * - Ages 31+: Preserves mental/technical attributes (Composure, Vision, Passing) through age 35;
 *   gradual physical decline (-1 to -2 pts/season) is handled cleanly at season rollover.
 */
export function evaluateWeeklyPlayerDevelopment(
  player: Player,
  club: Club | null,
  staffTrainMult: number,
  currentWeek: number,
  onAttributeFocusBoost: (p: Player) => void,
  hoydJudging = 12,
): void {
  if (!player || player.freezeAttributes) return;

  // Enforce hard ceiling: CA can never exceed dynamicPa
  if (player.ca > player.dynamicPa) {
    player.ca = player.dynamicPa;
  }

  const ratingCount = player.seasonStats?.ratingCount ?? 0;
  const ratingSum = player.seasonStats?.ratingSum ?? 0;
  const avgRating = ratingCount > 0 ? ratingSum / ratingCount : 6.6;
  const trainingFacilityLvl = club?.finances?.trainingFacilityLevel ?? 10;
  const sportsScienceLvl =
    (club as (Club & { facilities?: { sportsScienceLevel?: number } }) | null)?.facilities?.sportsScienceLevel ?? 1;
  const facilityFactor = clamp(0.55 + ((trainingFacilityLvl + Math.min(3, sportsScienceLvl - 1)) / 20) * 0.72, 0.55, 1.32);
  const professionalismProxy = ((player.attributes?.determination ?? 10) + (player.attributes?.workRate ?? 10)) / 2;
  const detFactor = clamp(0.68 + (professionalismProxy / 20) * 0.58, 0.68, 1.28);
  const hoydFactor = clamp(0.84 + (hoydJudging / 20) * 0.34, 0.84, 1.18);
  const remainingPotential = Math.max(0, (player.dynamicPa ?? player.ca) - player.ca);
  const headroomFactor = clamp(0.45 + (remainingPotential / 20) * 0.95, 0.45, 1.45);
  const rehabPenalty = (player.severeRehabRemainingDays ?? 0) > 0 ? 0.65 : 1.0;

  // Competitive appearances include both senior matches and active loan matches
  const seniorAndLoanApps =
    (player.seasonStats?.apps ?? 0) + (player.loanSeasonStats?.apps ?? 0);
  const youthApps = player.youthSeasonStats?.apps ?? 0;
  const effectiveApps = player.isAcademy
    ? seniorAndLoanApps + youthApps * 0.5
    : seniorAndLoanApps + youthApps * 0.25;
  const expectedMatchWindow = Math.max(4, Math.min(34, currentWeek));
  const minutesShare = clamp(effectiveApps / expectedMatchWindow, 0, 1.15);

  if (player.age >= 16 && player.age <= 21) {
    // Dynamic PA breakout strictly requires genuine competitive minutes & standout form
    if (
      seniorAndLoanApps >= 6 &&
      avgRating >= 7.25 &&
      player.dynamicPa < 94 &&
      Math.random() < 0.08 * detFactor * staffTrainMult * clamp(minutesShare, 0.4, 1.2)
    ) {
      player.dynamicPa = clamp(player.dynamicPa + 1, player.ca, 95);
      player.potentialTrend = 'Rising';
    }

    if (remainingPotential > 0 && player.injuryDays === 0) {
      const isBenchWarmer = effectiveApps < 1 && currentWeek >= 5;
      // Prevent bench-warmers from hitting peak PA passively: cap passive growth 6 CA below PA
      const passiveCeiling = Math.max(player.ca, player.dynamicPa - 6);
      if (isBenchWarmer && player.ca >= passiveCeiling) {
        player.potentialTrend = 'Stable';
        return;
      }

      // Minutes-driven scaling: regular competitive minutes (0.45+) unlock full growth (+3..+6 CA/season)
      const minutesMult = isBenchWarmer
        ? 0.12
        : clamp(0.32 + minutesShare * 0.95, 0.32, 1.32);
      const formBonus = avgRating >= 7.0 && seniorAndLoanApps >= 2 ? 1.15 : 1.0;
      const wonderkidBoost = player.dynamicPa >= 84 ? 1.12 : 1.0;

      // Calibrated over ~38 weeks: nurtured wonderkid (~0.13-0.17 weekly chance) => +3 to +6 CA/season
      const growthChance = clamp(
        0.095 *
          headroomFactor *
          minutesMult *
          facilityFactor *
          detFactor *
          hoydFactor *
          staffTrainMult *
          formBonus *
          wonderkidBoost *
          rehabPenalty,
        0.012,
        0.24,
      );

      if (Math.random() < growthChance) {
        const cap = isBenchWarmer ? passiveCeiling : player.dynamicPa;
        if (player.ca < cap) {
          player.ca = Math.min(cap, player.ca + 1);
          onAttributeFocusBoost(player);
          if (minutesShare >= 0.35) player.potentialTrend = 'Rising';
        }
      }
    }
    return;
  }

  if (player.age <= 24) {
    if (remainingPotential > 0 && player.injuryDays === 0) {
      const minutesMult =
        seniorAndLoanApps === 0 && currentWeek >= 6
          ? 0.14
          : clamp(0.28 + minutesShare * 0.8, 0.28, 1.12);
      const growthChance = clamp(
        0.085 * headroomFactor * minutesMult * facilityFactor * detFactor * staffTrainMult * rehabPenalty,
        0.01,
        0.18,
      );
      if (Math.random() < growthChance) {
        player.ca = Math.min(player.dynamicPa, player.ca + 1);
        onAttributeFocusBoost(player);
      }
    }
    return;
  }

  if (player.age <= 30) {
    player.potentialTrend = player.ca >= player.dynamicPa - 1 ? 'Peaking' : 'Stable';
    if (
      remainingPotential > 0 &&
      player.injuryDays === 0 &&
      seniorAndLoanApps >= 4 &&
      avgRating >= 7.25 &&
      Math.random() < 0.06 * facilityFactor * rehabPenalty
    ) {
      player.ca = Math.min(player.dynamicPa, player.ca + 1);
      syncAttributesToCaGain(player, 1);
    }
    return;
  }

  // Age 31+: Mark declining trend; preserve Composure, Vision, Passing up to age 35
  player.potentialTrend = 'Declining';
  if (player.age <= 35 && seniorAndLoanApps >= 6 && avgRating >= 7.1 && player.attributes && Math.random() < 0.03) {
    // Veteran tactical wisdom can polish composure/vision slightly while playing regularly
    const mentalPick: Array<'composure' | 'vision' | 'passing'> = ['composure', 'vision', 'passing'];
    const attr = mentalPick[Math.floor(Math.random() * mentalPick.length)];
    player.attributes[attr] = clamp((player.attributes[attr] ?? 10) + 1, 1, 20);
  }
}

/**
 * Applies the realistic end-of-season veteran aging curve on season rollover (after `player.age += 1`):
 * - For players aged 31+: declines physical attributes (`pace`, `acceleration`, `stamina`) gradually by
 *   1–2 points per season while preserving mental/technical attributes (`composure`, `vision`, `passing`)
 *   through age 35.
 */
export function applySeasonEndAgingCurve(player: Player, appsPlayedLastSeason: number): void {
  if (!player || player.freezeAttributes || player.age < 31 || !player.attributes) return;

  player.potentialTrend = 'Declining';
  const isGk = player.position === 'GK';
  const rng = hashSeed(`age_curve_${player.id}_${player.age}`);
  const naturalFitness =
    (player as Player & { naturalFitness?: number }).naturalFitness ?? player.attributes.stamina ?? 12;
  const personality = (player as Player & { personality?: string }).personality ?? 'Balanced';
  const longevityMitigation =
    naturalFitness >= 16 || /professional|model/i.test(personality) ? 0.55 : 1.0;

  if (player.age <= 35) {
    // Gradual 1-2 point physical decline per season on Pace, Acceleration, Stamina
    const physKeys: Array<'pace' | 'acceleration' | 'stamina'> = ['pace', 'acceleration', 'stamina'];
    if (isGk) {
      // Goalkeepers age more gracefully; lose 1 point on 1-2 physical stats per season
      const dropCount = player.age >= 34 ? 2 : 1;
      for (let i = 0; i < dropCount; i++) {
        const key = physKeys[Math.floor(rng() * physKeys.length)];
        player.attributes[key] = Math.max(4, (player.attributes[key] ?? 10) - 1);
      }
      const caDrop = player.age >= 34 ? 1 : rng() < 0.45 * longevityMitigation ? 1 : 0;
      player.ca = Math.max(35, player.ca - caDrop);
    } else {
      // Outfield 31-35: Pace, Acceleration, Stamina each decline by 1-2 pts/season
      for (const key of physKeys) {
        const drop =
          player.age >= 34
            ? rng() < 0.55 * longevityMitigation
              ? 2
              : 1
            : rng() < 0.25 * longevityMitigation
            ? 2
            : 1;
        player.attributes[key] = Math.max(4, (player.attributes[key] ?? 10) - drop);
      }
      // Mental & technical attributes (composure, vision, passing) are strictly preserved up to age 35!
      if (appsPlayedLastSeason >= 15 && rng() < 0.35) {
        const wisdomKey: 'composure' | 'vision' | 'passing' =
          rng() < 0.4 ? 'composure' : rng() < 0.7 ? 'vision' : 'passing';
        player.attributes[wisdomKey] = Math.min(20, (player.attributes[wisdomKey] ?? 10) + 1);
      }
      const caDrop = player.age >= 34 ? 2 : 1;
      player.ca = Math.max(35, player.ca - caDrop);
    }
    return;
  }

  // Age 36+: steeper physical decline (1-2 pts) and mild general technical softening
  const physKeys: Array<'pace' | 'acceleration' | 'stamina'> = ['pace', 'acceleration', 'stamina'];
  for (const key of physKeys) {
    const drop = isGk ? 1 : rng() < 0.65 * longevityMitigation ? 2 : 1;
    player.attributes[key] = Math.max(3, (player.attributes[key] ?? 10) - drop);
  }
  if (!isGk && rng() < 0.5) {
    player.attributes.dribbling = Math.max(4, player.attributes.dribbling - 1);
  }
  player.ca = Math.max(32, player.ca - (isGk ? 1 : 2));
}


