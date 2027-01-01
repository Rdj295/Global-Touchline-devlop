import {
  ALL_NATION_IDS,
  CLUB_DNA_META,
  getAllGlobalClubSeeds,
  getClubsForLeague,
  getGlobalClubSeedById,
  getLeagueMeta,
  getNationById,
  GlobalClubSeed,
  WORLD_TO_ASIAN_LEAGUE,
} from '../data/globalLeagues';
import {
  applyClubDnaToAttributes,
  buildManagerTacticalInstructions,
  findRealWorldManagerPreset,
  generateLocalizedManagerName,
  generateProceduralNameForCountry,
  normalizeGlobalNameKey,
  pickForeignNationalityForNation,
} from '../data/globalNameBanks';
import {
  DEFAULT_AUTO_SUB_CONFIG,
  DEFAULT_PLAYER_INSTRUCTIONS,
  DEFAULT_TEAM_INSTRUCTIONS,
  FORMATIONS,
  getPositionCategory,
  getPositionSuitability,
  normalizeTactics,
} from '../data/formations';
import { applyPhilosophyRolesToSlots, getPhilosophyById, TACTICAL_PHILOSOPHIES } from '../data/philosophies';
import { getManagerBackgroundMeta } from '../data/visualAssets';
import { eurToBase, setActiveCurrency } from '../i18n/translations';
import { calculateCalibratedWeeklyWage, resolveInitialContractYears } from './contractEconomyEngine';
import { createDefaultManagerProfile, generateInitialStaffWorld } from './staffEngine';
import { generateGlobalSeasonCups, normalizeCareerCupNames } from './cupEngine';
import {
  buildBalancedBenchIds,
  ensureFamiliarityBreakdown,
  ensureTacticalHistory,
  ensureTacticalTrainingPlan,
  ensureTacticSlots,
} from './tacticsEngine';
import { buildInitialManagerCareer } from './careerManagerEngine';
import { buildInitialClubSponsors, generateSponsorOffers } from './clubSystemsEngine';
import { applyStrictPreSeasonSharpnessReset, generateSeasonPreSeason } from './preSeasonEngine';
import { generateGlobalYouthLeagueForSeason } from './livingAcademyEngine';
import {
  generateAnnualYouthIntakeClass,
  generateYouthCompetitionsForSeason,
} from './youthCompetitionsEngine';
import { computeClubDynamics30 } from './clubSystemsEngine';
import { generatePhysicalBio, seedPlayerCareerHistory } from './playerProfileEngine';
import {
  calibrateLegacyPlayerAttributes,
  computeClubTierCaPa,
  generateCalibratedAttributesForPosition,
} from './playerAttributesEngine';
import {
  addDaysISO,
  assignDefaultSetPieceTakers,
  assignDefaultSquadRole,
  assignDefaultTraits,
  buildInitialAsianStandings,
  computeClubDynamics,
  computeInitialScoutingKnowledge,
  generatePressConference,
  findNextNonFifaWeekdayISO,
  getFifaBreakForDate,
  snapToNextWeekdayISO,
  isTransferWindowDate,
} from './fmEngine';
import {
  assignAuthenticClubSquadNumbers,
  deduplicateActiveLoans,
  hydrateAllClubSquadNumbers,
} from './transferEngine';
import {
  CareerState,
  Club,
  ClubDnaId,
  DisplayCurrency,
  Fixture,
  FormationId,
  LeagueGroup,
  LeagueTier,
  ManagerProfile,
  NationId,
  NewsArticle,
  Player,
  PlayerAttributes,
  Position,
  SponsorDeal,
  StandingEntry,
  TacticsConfig,
  TrainingFocus,
  TransferActivity,
  WorldLeagueId,
  WorldManagerProfile,
  WorldManagerTacticalStyle,
} from '../types/game';

export const CURRENT_DATABASE_VERSION = 5;

export function normalizePlayerNameKey(name: string): string {
  return normalizeGlobalNameKey(name);
}

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function safeNum(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, safeNum(v, min)));
}

let globalPlayerIdSeq = 0;
function nextPlayerSeq(): number {
  globalPlayerIdSeq += 1;
  return globalPlayerIdSeq;
}

// Balanced 23-player senior squad: 3 GK, 8 DEF (2 LB, 4 CB, 2 RB), 7 MID (2 DM, 3 CM, 2 AM), 5 FWD (2 LW, 1 RW, 2 ST)
const FULL_SQUAD_POSITIONS: Position[] = [
  'GK', 'GK', 'GK',
  'LB', 'LB',
  'CB', 'CB', 'CB', 'CB',
  'RB', 'RB',
  'DM', 'DM',
  'CM', 'CM', 'CM',
  'AM', 'AM',
  'LW', 'LW',
  'RW',
  'ST', 'ST',
];

const COMPACT_SQUAD_POSITIONS: Position[] = [
  'GK', 'GK',
  'LB', 'CB', 'CB', 'CB', 'RB',
  'DM', 'CM', 'CM', 'CM', 'AM',
  'LW', 'RW', 'ST', 'ST',
  'CB', 'CM',
];

const ACADEMY_POSITIONS: Position[] = ['GK', 'CB', 'LB', 'CM', 'AM', 'LW', 'ST'];

const SECONDARY_MAP: Record<Position, Position[]> = {
  GK: [],
  LB: ['RB', 'LW'],
  CB: ['DM', 'RB'],
  RB: ['LB', 'RW'],
  DM: ['CM', 'CB'],
  CM: ['DM', 'AM'],
  AM: ['CM', 'LW', 'RW'],
  LW: ['RW', 'AM', 'ST'],
  RW: ['LW', 'AM', 'ST'],
  ST: ['LW', 'RW', 'AM'],
};

const GLOBAL_SPONSORS = [
  { brand: 'Aetheris Global Airways', type: 'Main Kit' as const },
  { brand: 'Vanguard Financial Group', type: 'Main Kit' as const },
  { brand: 'Helios Clean Energy', type: 'Main Kit' as const },
  { brand: 'NordicPulse Tech', type: 'Main Kit' as const },
  { brand: 'Apex Mobility Motors', type: 'Main Kit' as const },
  { brand: 'Meridian Telecom', type: 'Stadium' as const },
  { brand: 'Stratos Cloud Arena', type: 'Stadium' as const },
  { brand: 'Crown Broadcast Media', type: 'Broadcast Bonus' as const },
];

/**
 * Globally calibrated Transfermarkt-modern Market Value (stored in base internal units, 1 EUR = 17,000 units)
 * - World-Class Peak Superstar (CA 91–95, age 22–26): €110M–€175M (Hard ceiling €180M)
 * - Elite Top-5 Star (CA 85–89, age 24): €52M–€95M
 * - Top-5 League Starter (CA 78–84, age 24): €16M–€46M
 * - Championship / Eredivisie / Top Asian Star (CA 70–77): €3.2M–€14.5M
 * - Mid-Tier / Asian League Starter (CA 62–69): €550K–€3.0M
 * - Lower Tier / Youth (CA 48–61): €75K–€520K
 */
export const MAX_REALISTIC_PLAYER_VALUE_EUR = 180_000_000;

export function calculateMarketValue(
  ca: number,
  dynamicPa: number,
  age: number,
  _tier: LeagueTier | null,
  contractYears = 3,
): number {
  const safeCa = clamp(safeNum(ca, 60), 30, 99);
  const safePa = clamp(safeNum(dynamicPa, safeCa), safeCa, 99);
  const safeAge = clamp(safeNum(age, 24), 15, 45);
  const safeYears = clamp(safeNum(contractYears, 3), 0, 6);

  const effectiveRating = safeCa * 0.78 + Math.max(safeCa, safePa) * 0.22;
  let eurVal = 70_000;
  if (effectiveRating >= 90) {
    eurVal = 92_000_000 + (effectiveRating - 90) * 13_500_000;
  } else if (effectiveRating >= 85) {
    eurVal = 48_000_000 + (effectiveRating - 85) * 8_800_000;
  } else if (effectiveRating >= 78) {
    eurVal = 15_000_000 + (effectiveRating - 78) * 4_700_000;
  } else if (effectiveRating >= 70) {
    eurVal = 3_200_000 + (effectiveRating - 70) * 1_475_000;
  } else if (effectiveRating >= 62) {
    eurVal = 550_000 + (effectiveRating - 62) * 330_000;
  } else {
    eurVal = 70_000 + Math.max(0, effectiveRating - 44) * 26_500;
  }

  let ageMult = 1.0;
  if (safeAge <= 19) ageMult = 1.15;
  else if (safeAge <= 23) ageMult = 1.14;
  else if (safeAge <= 26) ageMult = 1.05;
  else if (safeAge <= 28) ageMult = 0.94;
  else if (safeAge <= 30) ageMult = 0.78;
  else if (safeAge <= 32) ageMult = 0.58;
  else if (safeAge === 33) ageMult = 0.45;
  else if (safeAge === 34) ageMult = 0.36;
  else ageMult = 0.22;

  // World-class veterans retain stronger commercial & sporting market value
  if (safeAge >= 31 && safeCa >= 84) {
    ageMult = Math.min(0.75, ageMult + 0.12);
  }

  // Contract-length value decay: <= 1 yr reduces valuation cleanly by 35%
  const contractMult =
    safeYears <= 1 ? 0.65 : safeYears === 2 ? 0.88 : safeYears === 3 ? 1.0 : 1.08;

  const finalEur = clamp(Math.round(eurVal * ageMult * contractMult), 45_000, MAX_REALISTIC_PLAYER_VALUE_EUR);
  return Math.max(1, eurToBase(finalEur));
}

export function calculateWeeklyWage(ca: number, _tier: LeagueTier | null): number {
  const safeCa = clamp(safeNum(ca, 60), 30, 99);
  let eurWeekly = 500;
  if (safeCa >= 88) {
    eurWeekly = 175_000 + (safeCa - 88) * 24_000;
  } else if (safeCa >= 80) {
    eurWeekly = 72_000 + (safeCa - 80) * 12_800;
  } else if (safeCa >= 72) {
    eurWeekly = 19_000 + (safeCa - 72) * 6_600;
  } else if (safeCa >= 64) {
    eurWeekly = 4_200 + (safeCa - 64) * 1_850;
  } else {
    eurWeekly = 450 + Math.max(0, safeCa - 44) * 185;
  }
  return Math.max(1, eurToBase(clamp(Math.round(eurWeekly), 350, 420_000)));
}

function generateAttributesForPosition(
  pos: Position,
  targetCa: number,
  rng: () => number,
  age?: number,
): PlayerAttributes {
  return generateCalibratedAttributesForPosition(pos, targetCa, rng, age);
}

export function getInitialClubMaxForeignXI(club: Club | undefined): number {
  if (!club) return 11;
  const lid = club.worldLeagueId;
  const nid = club.nationId;
  if (
    club.region === 'EUROPE' ||
    nid === 'ENG' ||
    nid === 'ESP' ||
    nid === 'ITA' ||
    nid === 'GER' ||
    nid === 'FRA' ||
    nid === 'NED' ||
    nid === 'POR' ||
    nid === 'BRA' ||
    nid === 'USA' ||
    (lid && /^(ENG|ESP|ITA|GER|FRA|NED|POR|BRA|USA)_/.test(lid))
  ) {
    return 11;
  }
  if (lid === 'IDN_2' || (!lid && club.tier === 'LIGA_2')) return 3;
  if (!lid && club.tier === 'LIGA_NUSANTARA') return 0;
  return 6;
}

export function isPlayerUnavailableForMatch(p: Player): boolean {
  return (
    p.injuryDays > 0 ||
    (p.concussionProtocolDays ?? 0) > 0 ||
    (p.suspendedMatches ?? 0) > 0 ||
    Boolean(p.onInternationalDuty)
  );
}

export function buildAutoTactics(
  formation: FormationId,
  clubPlayers: Player[],
  maxForeignXI = 11,
): TacticsConfig {
  const slotTemplates = FORMATIONS[formation] ?? FORMATIONS['4-2-3-1'];
  const isSeniorPlayer = (p: Player) => !p.isAcademy && !p.isGreyTrialist;
  const isSelectable = (p: Player) => isSeniorPlayer(p) || Boolean(p.fastTrackSenior) || Boolean(p.isEmergencyCallUp);

  // Strictly separate eligible senior players from academy players so low-rated Academy youth
  // are NEVER picked ahead of higher-rated eligible senior starters.
  const eligibleSeniors = clubPlayers
    .filter((p) => isSeniorPlayer(p) && !isPlayerUnavailableForMatch(p))
    .sort((a, b) => b.ca - a.ca || b.fitness - a.fitness);

  const eligibleAcademy = clubPlayers
    .filter((p) => !isSeniorPlayer(p) && isSelectable(p) && !isPlayerUnavailableForMatch(p))
    .sort((a, b) => b.ca - a.ca || b.fitness - a.fitness);

  const unavailablePool = clubPlayers
    .filter((p) => isSelectable(p) && isPlayerUnavailableForMatch(p))
    .sort((a, b) => Number(!isSeniorPlayer(a)) - Number(!isSeniorPlayer(b)) || b.ca - a.ca);

  // Score prioritizes OVR (ca) × positional fit × condition + seniority priority so eligible
  // senior starters ALWAYS rank ahead of low-rated Academy youth while still respecting condition drops (< 72%).
  const scoreForSlot = (p: Player, slotPos: Position): number => {
    const suit = getPositionSuitability(p.position, p.secondaryPositions, slotPos);
    const unavailPen = isPlayerUnavailableForMatch(p) ? 0.0 : 1.0;
    const cond = Math.max(0, Math.min(100, p.fitness ?? 85));
    const condFactor = cond < 60 ? 0.72 : cond < 72 ? 0.84 : 0.9 + (cond / 100) * 0.1;
    const naturalBonus = p.position === slotPos ? 1.05 : 1.0;
    const seniorityBonus = isSeniorPlayer(p) ? 12 : 0;
    return (p.ca * suit * naturalBonus * condFactor + seniorityBonus) * unavailPen;
  };

  // Fill slots in scarcity order: GK first, then rarer positions before central roles so natural specialists land cleanly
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
  const pickedPlayers: Array<Player | null> = slotTemplates.map(() => null);

  const pickBestFromPool = (pool: Player[], slotPos: Position): Player | null => {
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      const sc = scoreForSlot(p, slotPos);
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
      // Natural senior GK first -> any fit academy GK -> any eligible senior -> unavailable fallback
      const naturalSeniorGks = eligibleSeniors.filter((p) => !used.has(p.id) && p.position === 'GK');
      chosen = pickBestFromPool(naturalSeniorGks, 'GK');
      if (!chosen) {
        const naturalAcademyGks = eligibleAcademy.filter((p) => !used.has(p.id) && p.position === 'GK');
        chosen = pickBestFromPool(naturalAcademyGks, 'GK');
      }
    }

    if (!chosen) {
      // Strictly pick highest-OVR eligible senior player by positional fit first
      chosen = pickBestFromPool(eligibleSeniors, pos);
    }
    if (!chosen) {
      // Only fall back to Academy players if fewer than 11 eligible seniors exist
      chosen = pickBestFromPool(eligibleAcademy, pos);
    }
    // Hard Eligibility Guard: NEVER auto-select injured (injuryDays > 0) or suspended players into Starting XI

    if (chosen) {
      used.add(chosen.id);
      pickedPlayers[idx] = chosen;
    }
  }

  const countsAsSeniorForeign = (p: Player | null | undefined) =>
    Boolean(p && p.isForeign && !p.isEmergencyCallUp && !p.isAcademy);

  // Step 2: Enforce league Starting XI foreign player cap via min-regret domestic senior swaps first
  const safeCap = Math.max(0, Math.min(11, Math.floor(maxForeignXI)));
  if (safeCap < 11) {
    let foreignIndices = pickedPlayers
      .map((p, idx) => (countsAsSeniorForeign(p) ? idx : -1))
      .filter((idx) => idx >= 0);

    let foreignSwapIter = 0;
    const maxForeignSwapIterations = 24;
    while (foreignIndices.length > safeCap && foreignSwapIter < maxForeignSwapIterations) {
      foreignSwapIter++;
      const domesticSeniors = eligibleSeniors.filter((p) => !used.has(p.id) && !countsAsSeniorForeign(p));
      const domesticAcademy = eligibleAcademy.filter((p) => !used.has(p.id) && !countsAsSeniorForeign(p));
      const availableDomestic = domesticSeniors.length > 0 ? domesticSeniors : domesticAcademy;
      if (availableDomestic.length === 0) break;

      let bestSwapSlot = -1;
      let bestDomesticReplacement: Player | null = null;
      let smallestScoreDrop = Infinity;

      for (const slotIdx of foreignIndices) {
        const currentForeign = pickedPlayers[slotIdx]!;
        const slotPos = slotTemplates[slotIdx].position;
        const currentScore = scoreForSlot(currentForeign, slotPos);

        let topDom: Player | null = null;
        let topDomScore = -1;
        for (const dom of availableDomestic) {
          const domScore = scoreForSlot(dom, slotPos);
          if (domScore > topDomScore) {
            topDomScore = domScore;
            topDom = dom;
          }
        }
        if (topDom) {
          const scoreDrop = currentScore - topDomScore;
          if (scoreDrop < smallestScoreDrop) {
            smallestScoreDrop = scoreDrop;
            bestSwapSlot = slotIdx;
            bestDomesticReplacement = topDom;
          }
        }
      }

      if (bestSwapSlot < 0 || !bestDomesticReplacement) break;
      const removedForeign = pickedPlayers[bestSwapSlot]!;
      used.delete(removedForeign.id);
      used.add(bestDomesticReplacement.id);
      pickedPlayers[bestSwapSlot] = bestDomesticReplacement;

      foreignIndices = pickedPlayers
        .map((p, idx) => (countsAsSeniorForeign(p) ? idx : -1))
        .filter((idx) => idx >= 0);
    }
  }

  const slots = slotTemplates.map((slot, idx) => ({
    slotIndex: idx,
    position: slot.position,
    x: slot.x,
    y: slot.y,
    playerId: pickedPlayers[idx] ? pickedPlayers[idx]!.id : null,
    role: slot.defaultRole,
    duty: slot.defaultDuty,
    instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
  }));

  // Balanced Positional Auto-Bench (S1=1 GK, S2-S3=2 DEF, S4-S6=3 MID, S7-S9=3 FWD),
  // strictly excluding injured/suspended/unavailable players with OVR fallback.
  const benchIds = buildBalancedBenchIds([...eligibleSeniors, ...eligibleAcademy], used, 9);

  return {
    formation,
    slots,
    benchIds,
    teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS },
    familiarity: 70,
  };
}

export interface AutoFixXIReplacement {
  slotIndex: number;
  slotPosition: Position;
  outPlayer: Player;
  inPlayer: Player;
  reason: 'INJURED' | 'SUSPENDED' | 'INTL';
}

export function buildAutoFixUnavailableXI(
  club: Club,
  allPlayers: Record<string, Player>,
  maxForeignXI?: number,
): {
  nextTactics: TacticsConfig;
  replacements: AutoFixXIReplacement[];
  unavailableStarters: Player[];
} {
  const safeCap = Math.max(
    0,
    Math.min(11, Math.floor(maxForeignXI ?? getInitialClubMaxForeignXI(club))),
  );
  const nextSlots = club.tactics.slots.map((s) => ({ ...s }));
  const xiIds = new Set<string>(
    nextSlots.map((s) => s.playerId).filter((id): id is string => Boolean(id)),
  );
  const squad = Object.values(allPlayers).filter(
    (p) =>
      p.clubId === club.id &&
      !(p.isLoanedOut && p.loanedFromClubId === club.id) &&
      (!p.isAcademy || p.fastTrackSenior || p.isEmergencyCallUp),
  );

  const unavailableStarters: Player[] = [];
  const replacements: AutoFixXIReplacement[] = [];

  const countsAsSeniorForeign = (pl: Player | null | undefined) =>
    Boolean(pl && pl.isForeign && !pl.isEmergencyCallUp && !pl.isAcademy);

  const countCurrentForeignXI = () =>
    nextSlots.reduce((acc, s) => {
      const pl = s.playerId ? allPlayers[s.playerId] : null;
      return acc + (countsAsSeniorForeign(pl) ? 1 : 0);
    }, 0);

  for (let idx = 0; idx < nextSlots.length; idx++) {
    const slot = nextSlots[idx];
    const starter = slot.playerId ? allPlayers[slot.playerId] : null;
    if (!starter || !isPlayerUnavailableForMatch(starter)) continue;

    unavailableStarters.push(starter);
    const reason: 'INJURED' | 'SUSPENDED' | 'INTL' =
      starter.injuryDays > 0 || (starter.concussionProtocolDays ?? 0) > 0
        ? 'INJURED'
        : (starter.suspendedMatches ?? 0) > 0
        ? 'SUSPENDED'
        : 'INTL';

    const foreignWithoutStarter = countCurrentForeignXI() - (countsAsSeniorForeign(starter) ? 1 : 0);
    const candidates = squad.filter((p) => {
      if (xiIds.has(p.id)) return false;
      if (isPlayerUnavailableForMatch(p)) return false;
      if (countsAsSeniorForeign(p) && foreignWithoutStarter + 1 > safeCap) return false;
      return true;
    });

    let best: Player | null = null;
    let bestScore = -1;
    for (const c of candidates) {
      const suit = getPositionSuitability(c.position, c.secondaryPositions, slot.position);
      const cond = Math.max(0, Math.min(100, c.fitness ?? 85));
      const fitMult = cond < 60 ? 0.55 : cond < 72 ? 0.78 : 0.9 + (cond / 100) * 0.1;
      const seniorPriority = !c.isAcademy ? 14 : 0;
      const score = c.ca * suit * fitMult + seniorPriority;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    if (best) {
      xiIds.delete(starter.id);
      xiIds.add(best.id);
      slot.playerId = best.id;
      replacements.push({
        slotIndex: idx,
        slotPosition: slot.position,
        outPlayer: starter,
        inPlayer: best,
        reason,
      });
    }
  }

  const dedupedBench = buildBalancedBenchIds(squad, xiIds, 9);

  return {
    nextTactics: normalizeTactics({
      ...club.tactics,
      slots: nextSlots,
      benchIds: dedupedBench,
    }),
    replacements,
    unavailableStarters,
  };
}

/**
 * Generates clean double round-robin fixtures (Berger tables) for ANY set of clubs (even or odd count)
 */
export function generateLeagueFixturesForClubSet(
  clubs: Club[],
  season: number,
  startDateStr: string,
  tier: LeagueTier,
  group: LeagueGroup,
  worldLeagueId?: WorldLeagueId,
  nationId?: NationId,
): Fixture[] {
  if (clubs.length < 2) return [];
  const ids: Array<string | null> = clubs.map((c) => c.id);
  if (ids.length % 2 === 1) ids.push(null); // bye slot for odd league sizes (e.g. 9 or 13 teams)

  const n = ids.length;
  const half = n / 2;
  const roundsPerHalf = n - 1;
  const fixtures: Fixture[] = [];

  let cursorDate = findNextNonFifaWeekdayISO(startDateStr, 6); // Saturday anchor, FIFA-free
  for (let leg = 0; leg < 2; leg++) {
    const arr = [...ids];
    for (let r = 0; r < roundsPerHalf; r++) {
      const week = leg * roundsPerHalf + r + 1;
      const matchDate = findNextNonFifaWeekdayISO(cursorDate, 6);
      cursorDate = addDaysISO(matchDate, 7);
      for (let i = 0; i < half; i++) {
        const a = arr[i];
        const b = arr[n - 1 - i];
        if (!a || !b) continue;
        const flip = (r + i) % 2 === 1;
        const homeClubId = (leg === 0 ? !flip : flip) ? a : b;
        const awayClubId = homeClubId === a ? b : a;
        fixtures.push({
          id: `fix_s${season}_${worldLeagueId ?? tier}_${group}_w${week}_${i}`,
          season,
          week,
          date: matchDate,
          tier,
          group,
          worldLeagueId,
          nationId,
          homeClubId,
          awayClubId,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
        });
      }
      const last = arr.pop()!;
      arr.splice(1, 0, last);
    }
  }
  return fixtures;
}

/**
 * Generates fixtures for either a Global World career (user's active league) or legacy Indonesian 3-tier career
 */
export function generateAllTierFixtures(
  clubs: Record<string, Club>,
  season: number,
  startDateStr: string,
  focusLeagueId?: WorldLeagueId,
): Fixture[] {
  const allClubs = Object.values(clubs);

  if (focusLeagueId) {
    const leagueMeta = getLeagueMeta(focusLeagueId);
    const leagueClubs = allClubs.filter((c) => c.worldLeagueId === focusLeagueId);
    const tier: LeagueTier = leagueMeta.division === 1 ? 'LIGA_1' : 'LIGA_2';

    if (leagueMeta.hasGroups) {
      const west = leagueClubs.filter((c) => c.group === 'WEST');
      const east = leagueClubs.filter((c) => c.group === 'EAST');
      return [
        ...generateLeagueFixturesForClubSet(west, season, startDateStr, tier, 'WEST', focusLeagueId, leagueMeta.nationId),
        ...generateLeagueFixturesForClubSet(east, season, startDateStr, tier, 'EAST', focusLeagueId, leagueMeta.nationId),
      ];
    }
    return generateLeagueFixturesForClubSet(
      leagueClubs,
      season,
      startDateStr,
      tier,
      'NATIONAL',
      focusLeagueId,
      leagueMeta.nationId,
    );
  }

  // Legacy fallback (Indonesia 3-tier saves)
  const fixtures: Fixture[] = [];
  const liga1 = allClubs.filter((c) => c.region !== 'ASIA' && c.region !== 'EUROPE' && c.tier === 'LIGA_1');
  const l2West = allClubs.filter((c) => c.region !== 'ASIA' && c.region !== 'EUROPE' && c.tier === 'LIGA_2' && c.group === 'WEST');
  const l2East = allClubs.filter((c) => c.region !== 'ASIA' && c.region !== 'EUROPE' && c.tier === 'LIGA_2' && c.group === 'EAST');
  const l3West = allClubs.filter((c) => c.region !== 'ASIA' && c.region !== 'EUROPE' && c.tier === 'LIGA_NUSANTARA' && c.group === 'WEST');
  const l3East = allClubs.filter((c) => c.region !== 'ASIA' && c.region !== 'EUROPE' && c.tier === 'LIGA_NUSANTARA' && c.group === 'EAST');

  fixtures.push(...generateLeagueFixturesForClubSet(liga1, season, startDateStr, 'LIGA_1', 'NATIONAL'));
  fixtures.push(...generateLeagueFixturesForClubSet(l2West, season, startDateStr, 'LIGA_2', 'WEST'));
  fixtures.push(...generateLeagueFixturesForClubSet(l2East, season, startDateStr, 'LIGA_2', 'EAST'));
  fixtures.push(...generateLeagueFixturesForClubSet(l3West, season, startDateStr, 'LIGA_NUSANTARA', 'WEST'));
  fixtures.push(...generateLeagueFixturesForClubSet(l3East, season, startDateStr, 'LIGA_NUSANTARA', 'EAST'));
  return fixtures;
}

export function createYouthProspect(
  club: Club,
  seedOffset: number,
  existingNames?: Set<string>,
): Player {
  const rng = mulberry32(seedOffset * 7919 + club.reputation * 131 + 19);
  const used = existingNames ?? new Set<string>();
  const nationId: NationId = club.nationId ?? 'IDN';
  const nation = getNationById(nationId);
  const dna: ClubDnaId = club.clubDna ?? 'BALANCED_AMBITION';

  // 88% domestic youth, 12% international academy gem
  const isForeign = rng() < 0.12;
  const nationality = isForeign ? pickForeignNationalityForNation(nationId, rng) : nation.nationalityLabel;
  const name = generateProceduralNameForCountry(nationality, rng, used, club.city);
  const pos = ACADEMY_POSITIONS[Math.floor(rng() * ACADEMY_POSITIONS.length)];
  const age = 16 + Math.floor(rng() * 3); // 16..18

  const { ca: baseCa, dynamicPa: pa } = computeClubTierCaPa(club.reputation, 'YOUTH', age, {
    isForeign,
    academyLevel: club.finances.academyLevel,
    clubDna: dna,
    rng,
  });

  const rawAttrs = generateAttributesForPosition(pos, baseCa, rng, age);
  const attributes = applyClubDnaToAttributes(rawAttrs, dna, nationId, pos, rng);
  const marketValue = calculateMarketValue(baseCa, pa, age, club.tier);
  const wageWeekly = Math.max(1, Math.round(calculateWeeklyWage(baseCa, club.tier) * 0.45));

  const player: Player = {
    id: `yth_${club.id}_${seedOffset}_${nextPlayerSeq()}`,
    clubId: club.id,
    name,
    nationality,
    isForeign,
    age,
    shirtNumber: 32 + Math.floor(rng() * 68),
    preferredFoot: rng() < 0.24 ? 'Left' : rng() < 0.08 ? 'Either' : 'Right',
    position: pos,
    secondaryPositions: (SECONDARY_MAP[pos] ?? []).slice(0, 1),
    attributes,
    ca: baseCa,
    dynamicPa: pa,
    potentialTrend: 'Rising',
    morale: 76 + Math.floor(rng() * 16),
    fitness: 92 + Math.floor(rng() * 8),
    sharpness: 68 + Math.floor(rng() * 16),
    injuryDays: 0,
    wageWeekly,
    contractYears: 3,
    releaseClause: Math.round(marketValue * 2.2),
    marketValue,
    lastWeekValue: marketValue,
    transferListed: false,
    loanListed: false,
    isAcademy: true,
    trainingFocus: 'Balanced',
    seasonStats: {
      apps: 0,
      goals: 0,
      assists: 0,
      xG: 0,
      xA: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      tacklesWon: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
      ratingCount: 0,
      motmCount: 0,
      potwCount: 0,
    },
    youthSeasonStats: {
      apps: 0,
      goals: 0,
      assists: 0,
      ratingSum: 0,
      ratingCount: 0,
      cleanSheets: 0,
    },
    growthHistory: [{ week: 1, ca: baseCa, dynamicPa: pa, marketValue }],
    availableForReserves: true,
    academyReadiness: 'DEVELOPING',
    monthlyProgressLog: [],
  };

  player.traits = assignDefaultTraits(player);
  player.squadRole = 'Prospect';
  player.managerTrust = 65;
  return player;
}

function generateProceduralPlayerForClub(
  club: Club,
  seedClub: GlobalClubSeed,
  pos: Position,
  slotIdx: number,
  isStarterTier: boolean,
  isForeign: boolean,
  rng: () => number,
  usedNames: Set<string>,
  leagueUsedNames?: Set<string>,
): Player {
  const nation = getNationById(seedClub.nationId);
  const nationality = isForeign ? pickForeignNationalityForNation(seedClub.nationId, rng) : nation.nationalityLabel;
  const name = generateProceduralNameForCountry(nationality, rng, usedNames, seedClub.city, leagueUsedNames);

  // Realistic squad age pyramid: Veterans (31-35), Prime Starters (24-29), Rotation/Emerging (20-23), Youth (17-20)
  let age = 24;
  const ageRoll = rng();
  if (pos === 'GK' && isStarterTier) {
    age = 24 + Math.floor(rng() * 10); // 24..33
  } else if (isStarterTier) {
    if (ageRoll < 0.22) age = 31 + Math.floor(rng() * 4); // Veteran leader 31..34
    else if (ageRoll < 0.74) age = 24 + Math.floor(rng() * 6); // Prime 24..29
    else age = 20 + Math.floor(rng() * 4); // Emerging starter 20..23
  } else {
    if (ageRoll < 0.16) age = 31 + Math.floor(rng() * 5); // Veteran 31..35
    else if (ageRoll < 0.45) age = 24 + Math.floor(rng() * 5); // Prime backup
    else if (ageRoll < 0.78) age = 20 + Math.floor(rng() * 4);
    else age = 17 + Math.floor(rng() * 3); // Youth wonderkid 17..19
  }

  // Strictly anchor CA & PA to Club Reputation band (1-100) + Squad Role + ~5% Wonderkid rarity
  const squadTierRole = isStarterTier ? 'STARTER' : age <= 19 ? 'YOUTH' : 'ROTATION';
  const isMarqueeImport =
    isForeign &&
    isStarterTier &&
    slotIdx < 3 &&
    seedClub.reputation >= 40 &&
    seedClub.reputation <= 54 &&
    rng() < 0.35;
  const { ca, dynamicPa } = computeClubTierCaPa(seedClub.reputation, squadTierRole, age, {
    isForeign,
    isMarqueeImport,
    academyLevel: club.finances.academyLevel,
    clubDna: seedClub.clubDna,
    rng,
  });

  const rawAttrs = generateAttributesForPosition(pos, ca, rng, age);
  const attributes = applyClubDnaToAttributes(rawAttrs, seedClub.clubDna, seedClub.nationId, pos, rng);

  const contractYears = resolveInitialContractYears({
    name,
    clubId: club.id,
    position: pos,
    age,
    ca,
    clubReputation: seedClub.reputation,
  });
  const marketValue = calculateMarketValue(ca, dynamicPa, age, club.tier, contractYears);
  const wageWeekly = calculateCalibratedWeeklyWage(ca, club, age);

  const preferredFoot: 'Right' | 'Left' | 'Either' =
    pos === 'LB' || pos === 'LW'
      ? rng() < 0.72
        ? 'Left'
        : 'Right'
      : rng() < 0.20
      ? 'Left'
      : rng() < 0.08
      ? 'Either'
      : 'Right';

  const secondary = (SECONDARY_MAP[pos] ?? []).filter(() => rng() < 0.55).slice(0, 2);

  const player: Player = {
    id: `pl_${club.id}_${slotIdx}_${nextPlayerSeq()}`,
    clubId: club.id,
    name,
    nationality,
    isForeign,
    age,
    shirtNumber: slotIdx + 1,
    preferredFoot,
    position: pos,
    secondaryPositions: secondary,
    attributes,
    ca,
    dynamicPa,
    potentialTrend: age <= 22 ? 'Rising' : age <= 29 ? 'Stable' : age <= 32 ? 'Peaking' : 'Declining',
    morale: 72 + Math.floor(rng() * 20),
    fitness: 90 + Math.floor(rng() * 10),
    sharpness: 76 + Math.floor(rng() * 18),
    injuryDays: 0,
    wageWeekly,
    contractYears,
    releaseClause: Math.min(eurToBase(280_000_000), Math.round(marketValue * (1.55 + rng() * 0.55))),
    marketValue,
    lastWeekValue: marketValue,
    transferListed: false,
    loanListed: false,
    isAcademy: false,
    trainingFocus: 'Balanced' as TrainingFocus,
    seasonStats: {
      apps: 0,
      goals: 0,
      assists: 0,
      xG: 0,
      xA: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      tacklesWon: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      ratingSum: 0,
      ratingCount: 0,
      motmCount: 0,
      potwCount: 0,
    },
    growthHistory: [{ week: 1, ca, dynamicPa, marketValue }],
    internationalCaps:
      ca >= 82 ? 15 + Math.floor(rng() * 55) : ca >= 73 ? 2 + Math.floor(rng() * 20) : rng() < 0.25 ? Math.floor(rng() * 6) : 0,
  };

  player.traits = assignDefaultTraits(player);
  player.squadRole = isStarterTier ? (slotIdx < 3 ? 'ImportantPlayer' : 'RegularStarter') : 'SquadPlayer';
  player.managerTrust = 64 + Math.floor(rng() * 18);
  return player;
}

function buildClubObjectFromSeed(seedClub: GlobalClubSeed, rng: () => number): Club {
  const nation = getNationById(seedClub.nationId);
  const leagueMeta = getLeagueMeta(seedClub.worldLeagueId);
  const dnaMeta = CLUB_DNA_META[seedClub.clubDna];

  // Scale budgets around league baseline based on club reputation relative to league range
  const repRange = Math.max(1, leagueMeta.reputationCeiling - leagueMeta.reputationFloor);
  const repNorm = clamp((seedClub.reputation - leagueMeta.reputationFloor) / repRange, 0, 1);
  const repScale = 0.45 + Math.pow(repNorm, 1.55) * 2.15;

  const transferBudgetEur = Math.round(leagueMeta.baseBudgetEur * repScale);
  const annualWageEur = Math.round(leagueMeta.baseWageAnnualEur * repScale);
  const balanceEur = Math.round(transferBudgetEur * 2.2 + annualWageEur * 0.4);

  const transferBudget = eurToBase(transferBudgetEur);
  const wageBudgetWeekly = eurToBase(Math.round(annualWageEur / 52));
  const balance = eurToBase(balanceEur);

  // Target position & board expectations based on division & reputation
  const teamCount = leagueMeta.hasGroups ? Math.round(leagueMeta.teamCount / 2) : leagueMeta.teamCount;
  let targetPosition = Math.max(1, Math.round(teamCount * (1 - repNorm * 0.85)));
  let boardExpectationId = 'Selesaikan di Papan Tengah';
  let boardExpectationEn = 'Finish Comfortably Mid-Table';

  if (seedClub.division === 1) {
    if (repNorm >= 0.80) {
      targetPosition = Math.min(2, teamCount);
      boardExpectationId = `Bersaing Juara ${leagueMeta.shortName}`;
      boardExpectationEn = `Challenge for ${leagueMeta.shortName} Title`;
    } else if (repNorm >= 0.55) {
      targetPosition = Math.max(3, leagueMeta.continentalTopSpots || 4);
      boardExpectationId =
        seedClub.confederation === 'EUROPE' ? 'Lolos Zona Kompetisi Eropa' : 'Lolos Zona Kompetisi Asia';
      boardExpectationEn =
        seedClub.confederation === 'EUROPE' ? 'Qualify for European Competition' : 'Qualify for Asian Competition';
    } else if (repNorm >= 0.25) {
      targetPosition = Math.round(teamCount * 0.55);
      boardExpectationId = 'Papan Tengah Aman';
      boardExpectationEn = 'Safe Mid-Table Finish';
    } else {
      targetPosition = Math.max(1, teamCount - leagueMeta.directRelegation);
      boardExpectationId = `Bertahan di ${leagueMeta.shortName}`;
      boardExpectationEn = `Avoid Relegation from ${leagueMeta.shortName}`;
    }
  } else {
    if (repNorm >= 0.72) {
      targetPosition = Math.max(1, leagueMeta.directPromotion);
      boardExpectationId = `Promosi Otomatis ke ${nation.tier1.shortName}`;
      boardExpectationEn = `Win Promotion to ${nation.tier1.shortName}`;
    } else if (repNorm >= 0.42) {
      targetPosition = Math.min(6, Math.max(3, leagueMeta.directPromotion + 3));
      boardExpectationId = 'Bersaing di Zona Play-Off Promosi';
      boardExpectationEn = 'Push for Promotion Play-Offs';
    } else {
      targetPosition = Math.round(teamCount * 0.65);
      boardExpectationId = `Mantapkan Posisi di ${leagueMeta.shortName}`;
      boardExpectationEn = `Consolidate in ${leagueMeta.shortName}`;
    }
  }

  const sp = GLOBAL_SPONSORS[Math.floor(rng() * GLOBAL_SPONSORS.length)];
  const sponsors: SponsorDeal[] = [
    {
      id: `sp_${seedClub.id}_1`,
      brandName: sp.brand,
      type: sp.type,
      annualValue: eurToBase(Math.round(annualWageEur * 0.28)),
      yearsRemaining: 2 + Math.floor(rng() * 2),
      objectiveTextId: boardExpectationId,
      objectiveTextEn: boardExpectationEn,
    },
  ];

  const club: Club = {
    id: seedClub.id,
    name: seedClub.name,
    shortName: seedClub.shortName,
    city: seedClub.city,
    stadium: seedClub.stadium,
    tier: seedClub.division === 1 ? 'LIGA_1' : 'LIGA_2',
    group: seedClub.group,
    primaryColor: seedClub.primaryColor,
    secondaryColor: seedClub.secondaryColor,
    reputation: seedClub.reputation,
    boardExpectationId,
    boardExpectationEn,
    targetPosition,
    boardConfidence: 70,
    region:
      seedClub.confederation === 'EUROPE'
        ? 'EUROPE'
        : seedClub.confederation === 'ASIA'
        ? 'ASIA'
        : 'AMERICAS',
    confederation: seedClub.confederation,
    nationId: seedClub.nationId,
    worldLeagueId: seedClub.worldLeagueId,
    division: seedClub.division,
    clubDna: seedClub.clubDna,
    asianLeagueId: WORLD_TO_ASIAN_LEAGUE[seedClub.worldLeagueId],
    country: nation.nationalityLabel,
    finances: {
      balance,
      transferBudget,
      wageBudgetWeekly,
      ticketPrice: eurToBase(Math.max(5, Math.round(12 + repNorm * 58 * (seedClub.confederation === 'EUROPE' ? 1 : 0.45)))),
      stadiumCapacity: Math.max(5_000, seedClub.stadiumCapacity || (12_000 + Math.round(Math.pow(repNorm, 1.3) * 58_000))),
      trainingFacilityLevel: clamp(Math.round(2 + repNorm * 14), 1, 20),
      academyLevel: clamp(Math.round(2 + repNorm * 13 + (seedClub.clubDna === 'YOUTH_FACTORY' ? 3 : 0)), 1, 20),
      sponsors,
      ledger: [],
    },
    tactics: {
      formation: dnaMeta.preferredFormation,
      slots: [],
      benchIds: [],
      teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS },
      familiarity: 72,
    },
    teamTraining: 'Balanced',
    autoSub: { ...DEFAULT_AUTO_SUB_CONFIG },
    managerContractYears: 2,
  };

  club.finances.sponsors = buildInitialClubSponsors(
    club.id,
    club.tier,
    club.reputation,
    rng,
    club.city,
    club.stadium,
    club.finances.stadiumCapacity,
    club,
  );
  return club;
}

/**
 * Populates a club's procedural roster (full 24+7 for user/active primary nation, or compact 18+2 for background leagues)
 */
function populateClubProceduralSquad(
  club: Club,
  seedClub: GlobalClubSeed,
  fullDepth: boolean,
  academyCount: number,
  rng: () => number,
  usedNames: Set<string>,
  playersOut: Record<string, Player>,
  leagueUsedNames?: Set<string>,
): void {
  const leagueMeta = getLeagueMeta(seedClub.worldLeagueId);
  const positions = fullDepth ? FULL_SQUAD_POSITIONS : COMPACT_SQUAD_POSITIONS;
  const targetForeignCount = Math.round(positions.length * leagueMeta.foreignQuotaRatio);

  // Pick which indices are foreign
  const foreignIndices = new Set<number>();
  for (let i = 0; i < positions.length && foreignIndices.size < targetForeignCount; i++) {
    if (rng() < leagueMeta.foreignQuotaRatio * 1.25) foreignIndices.add(i);
  }
  let foreignPickIter = 0;
  const maxForeignPickIterations = Math.max(64, positions.length * 4);
  while (
    foreignIndices.size < Math.min(targetForeignCount, positions.length) &&
    foreignPickIter < maxForeignPickIterations
  ) {
    foreignPickIter++;
    foreignIndices.add(Math.floor(rng() * positions.length));
  }

  const clubPlayers: Player[] = [];
  for (let i = 0; i < positions.length; i++) {
    const pos = positions[i];
    const isStarter = i < 12;
    const isForeign = foreignIndices.has(i);
    const p = generateProceduralPlayerForClub(
      club,
      seedClub,
      pos,
      i,
      isStarter,
      isForeign,
      rng,
      usedNames,
      leagueUsedNames,
    );
    playersOut[p.id] = p;
    clubPlayers.push(p);
  }

  // Generate authentic academy prospects
  for (let y = 0; y < academyCount; y++) {
    const prospect = createYouthProspect(club, (y + 1) * 37 + club.reputation * 11, usedNames);
    playersOut[prospect.id] = prospect;
    clubPlayers.push(prospect);
  }

  // Route U-21 players (age <= 20) below senior starter threshold into U-21/Academy pool & cap senior squad at 27
  const generatedSeniors = clubPlayers.filter((p) => !p.isAcademy);
  const top11Sorted = [...generatedSeniors].sort((a, b) => b.ca - a.ca);
  const starterThreshold =
    top11Sorted.length > 0
      ? Math.round(
          top11Sorted.slice(0, Math.min(11, top11Sorted.length)).reduce((s, pl) => s + pl.ca, 0) /
            Math.min(11, top11Sorted.length),
        ) - 4
      : Math.max(52, club.reputation - 6);
  let activeSeniorCount = generatedSeniors.length;
  let seniorGkCount = generatedSeniors.filter((p) => p.position === 'GK').length;
  const u21DemoteCandidates = [...generatedSeniors]
    .filter((p) => p.age <= 20 && p.ca < starterThreshold)
    .sort((a, b) => a.ca - b.ca);
  for (const p of u21DemoteCandidates) {
    if (activeSeniorCount <= 23) break;
    if (p.position === 'GK' && seniorGkCount <= 2) continue;
    p.isAcademy = true;
    p.squadRole = 'Prospect';
    activeSeniorCount -= 1;
    if (p.position === 'GK') seniorGkCount -= 1;
  }

  // Hard senior cap (max 27) at career start so senior lists never bloat beyond 25-28
  if (activeSeniorCount > 27) {
    const excessSeniors = clubPlayers
      .filter((p) => !p.isAcademy)
      .sort((a, b) => Number(a.age > 21) - Number(b.age > 21) || a.ca - b.ca);
    for (const p of excessSeniors) {
      if (activeSeniorCount <= 27) break;
      if (p.position === 'GK' && seniorGkCount <= 2) continue;
      if (p.age <= 21) {
        p.isAcademy = true;
        p.squadRole = 'Prospect';
        activeSeniorCount -= 1;
        if (p.position === 'GK') seniorGkCount -= 1;
      }
    }
  }

  // Build optimal starting XI + roles matching Club DNA & league foreign quota
  const preferredFormation = CLUB_DNA_META[seedClub.clubDna]?.preferredFormation ?? '4-2-3-1';
  club.tactics = buildAutoTactics(preferredFormation, clubPlayers, getInitialClubMaxForeignXI(club));
  const dnaPhilosophyMap: Record<ClubDnaId, string> = {
    POSSESSION_LAB: 'tiki_taka',
    HIGH_PRESS: 'gegenpress',
    CATENACCIO_CRAFT: 'catenaccio',
    WING_FLAIR: 'wing_play',
    YOUTH_FACTORY: 'vertical_tiki_taka',
    PHYSICAL_DIRECT: 'direct_counter',
    BALANCED_AMBITION: 'control_possession',
  };
  let squadWeeklyWage = 0;
  for (const p of clubPlayers) {
    squadWeeklyWage += p.wageWeekly;
    if (!p.isAcademy) {
      p.squadRole = assignDefaultSquadRole(p, clubPlayers);
    }
  }
  if (squadWeeklyWage > 0 && club.finances.wageBudgetWeekly < squadWeeklyWage * 1.18) {
    club.finances.wageBudgetWeekly = Math.round(squadWeeklyWage * 1.24);
  }
  const phil = getPhilosophyById(dnaPhilosophyMap[seedClub.clubDna]) ?? TACTICAL_PHILOSOPHIES[0];
  club.tactics.slots = applyPhilosophyRolesToSlots(club.tactics.slots, phil);
  assignAuthenticClubSquadNumbers(club, clubPlayers, { forceReassignAll: true });
  club.setPieceTakers = assignDefaultSetPieceTakers(club, playersOut);
}

/**
 * Ensures a club has full senior (22+) and academy (6+) depth — called automatically when manager switches clubs!
 */
export function hydrateClubFullSquadIfNeeded(career: CareerState, clubId: string): CareerState {
  const club = career.clubs[clubId];
  if (!club) return career;
  const seedClub = getGlobalClubSeedById(clubId);
  if (!seedClub) return career;

  const existingPlayers = Object.values(career.players).filter((p) => p.clubId === clubId);
  const existingSeniors = existingPlayers.filter((p) => !p.isAcademy);
  let seniorCount = existingSeniors.length;
  const academyCount = existingPlayers.filter((p) => p.isAcademy).length;
  if (seniorCount >= 22 && seniorCount <= 28 && academyCount >= 6) return career;

  const usedNames = new Set(Object.values(career.players).map((p) => normalizeGlobalNameKey(p.name)));
  const rng = mulberry32(Date.now() % 1000000 + club.reputation * 73);
  const nextPlayers = { ...career.players };
  const leagueMeta = getLeagueMeta(seedClub.worldLeagueId);

  // If existing senior squad is bloated (> 27), cleanly route non-starter U-21 prospects to U-21 pool
  if (seniorCount > 27) {
    const starterSet = new Set(club.tactics.slots.map((s) => s.playerId).filter(Boolean) as string[]);
    const sorted = [...existingSeniors].sort((a, b) => b.ca - a.ca);
    const starterAvg =
      sorted.length > 0
        ? Math.round(sorted.slice(0, Math.min(11, sorted.length)).reduce((s, pl) => s + pl.ca, 0) / Math.min(11, sorted.length))
        : club.reputation;
    let gkCount = existingSeniors.filter((p) => p.position === 'GK').length;
    const demoteList = existingSeniors
      .filter((p) => !starterSet.has(p.id) && p.age <= 20 && p.ca < starterAvg - 2)
      .sort((a, b) => a.ca - b.ca);
    for (const p of demoteList) {
      if (seniorCount <= 25) break;
      if (p.position === 'GK' && gkCount <= 2) continue;
      nextPlayers[p.id] = { ...p, isAcademy: true, squadRole: 'Prospect' };
      seniorCount -= 1;
      if (p.position === 'GK') gkCount -= 1;
    }
  }

  const extraPositions: Position[] = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'LW', 'RW', 'ST'];
  for (let i = seniorCount; i < 23; i++) {
    const pos = extraPositions[i % extraPositions.length];
    const isForeign = rng() < leagueMeta.foreignQuotaRatio;
    const p = generateProceduralPlayerForClub(club, seedClub, pos, i + 25, false, isForeign, rng, usedNames);
    nextPlayers[p.id] = p;
  }
  for (let y = academyCount; y < 7; y++) {
    const prospect = createYouthProspect(club, (y + 1) * 53 + career.season * 19, usedNames);
    nextPlayers[prospect.id] = prospect;
  }

  const hydratedClubPlayers = Object.values(nextPlayers).filter((p) => p.clubId === clubId);
  assignAuthenticClubSquadNumbers(club, hydratedClubPlayers, { forceReassignAll: false });

  return {
    ...career,
    players: nextPlayers,
  };
}

function buildInitialWorldStandings(
  clubs: Record<string, Club>,
  activeNations: NationId[],
): Partial<Record<WorldLeagueId, StandingEntry[]>> {
  const out: Partial<Record<WorldLeagueId, StandingEntry[]>> = {};
  for (const nid of activeNations) {
    const nation = getNationById(nid);
    for (const lid of [nation.tier1.id, nation.tier2.id] as WorldLeagueId[]) {
      const leagueClubs = Object.values(clubs).filter((c) => c.worldLeagueId === lid);
      out[lid] = leagueClubs.map((c) => ({
        clubId: c.id,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        points: 0,
        form: [],
      }));
    }
  }
  return out;
}

function generateGlobalOpeningHeadlines(
  userClub: Club,
  activeNations: NationId[],
  seasonStartISO: string,
): NewsArticle[] {
  const nation = userClub.nationId ? getNationById(userClub.nationId) : getNationById('ENG');
  const leagueMeta = userClub.worldLeagueId ? getLeagueMeta(userClub.worldLeagueId) : nation.tier1;
  return [
    {
      id: `news_global_open_1_${Date.now()}`,
      date: seasonStartISO,
      category: 'BIG_MATCH',
      importance: 'major',
      titleId: `Musim Baru ${leagueMeta.name} Dimulai — ${userClub.name} Siap Tempur`,
      titleEn: `New ${leagueMeta.name} Campaign Begins — ${userClub.name} Ready for Kickoff`,
      summaryId: `${userClub.name} memulai kampanye baru di ${leagueMeta.name} (${nation.nameId}) bersama ${activeNations.length} negara aktif di ekosistem sepak bola global.`,
      summaryEn: `${userClub.name} kick off their new campaign in ${leagueMeta.name} (${nation.nameEn}) across ${activeNations.length} active nations in the global football pyramid.`,
      relatedClubIds: [userClub.id],
      relatedPlayerIds: [],
    },
    {
      id: `news_global_open_2_${Date.now()}`,
      date: seasonStartISO,
      category: 'TRANSFER_RUMOR',
      importance: 'standard',
      titleId: 'Bursa Transfer Global & Liga Akademi U-19 Resmi Dibuka',
      titleEn: 'Global Transfer Window & National U-19 Academy Leagues Officially Open',
      summaryId: `Klub-klub di ${activeNations.length * 2} liga Eropa & Asia mulai berburu pemain baru, sementara ${nation.youthLeagueNameId} siap menjadi panggung prospek akademi.`,
      summaryEn: `Clubs across ${activeNations.length * 2} European & Asian divisions are active in the market while ${nation.youthLeagueNameEn} prepares to showcase academy talent.`,
      relatedClubIds: [userClub.id],
      relatedPlayerIds: [],
    },
    {
      id: `news_global_open_3_${Date.now()}`,
      date: seasonStartISO,
      category: 'BIG_MATCH',
      importance: 'standard',
      titleId: 'Piala Kontinental & Piala Dunia Antarklub FIFA Menanti Klub Terbaik',
      titleEn: 'Continental Cups & FIFA Club World Cup Await the World’s Best Clubs',
      summaryId: 'Perburuan gelar UEFA Champions League, AFC Champions League Elite, dan puncak Piala Dunia Antarklub FIFA mempertemukan raksasa Eropa melawan Asia musim ini.',
      summaryEn: 'The race for the UEFA Champions League, AFC Champions League Elite, and the FIFA Club World Cup will pit Europe’s finest against Asia’s best this season.',
      relatedClubIds: [userClub.id],
      relatedPlayerIds: [],
    },
  ];
}

export interface CreateGlobalCareerOptions {
  activeNations?: NationId[];
  currency?: DisplayCurrency;
}

/**
 * Primary World Generator — 100% Procedural Global 2-Tier Football Universe (ZERO 2027 static player DB!)
 */
export function createNewCareer(
  userClubId: string,
  managerName: string,
  seedInput = Date.now(),
  managerProfileInput?: ManagerProfile,
  options?: CreateGlobalCareerOptions,
): CareerState {
  const rng = mulberry32(seedInput);
  const currency: DisplayCurrency = options?.currency ?? 'EUR';
  setActiveCurrency(currency);

  // Resolve target user club from global directory (fallback cleanly to Arsenal if invalid)
  const targetSeed = getGlobalClubSeedById(userClubId) ?? getGlobalClubSeedById('eng_ars') ?? getAllGlobalClubSeeds()[0];
  const userNationId = targetSeed.nationId;
  const userLeagueId = targetSeed.worldLeagueId;

  // Ensure user's nation is always included in activeNations
  const requestedNations = options?.activeNations && options.activeNations.length > 0
    ? options.activeNations
    : (['ENG', 'ESP', 'ITA', 'GER', 'JPN', 'KSA'] as NationId[]);
  const activeNations: NationId[] = Array.from(new Set([userNationId, ...requestedNations]));
  const activeSet = new Set<NationId>(activeNations);

  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const usedNames = new Set<string>();
  const leagueNameSets = new Map<WorldLeagueId, Set<string>>();
  const getLeagueNames = (lid: WorldLeagueId) => {
    let s = leagueNameSets.get(lid);
    if (!s) {
      s = new Set<string>();
      leagueNameSets.set(lid, s);
    }
    return s;
  };

  // 1. Instantiate all Tier 1 & Tier 2 clubs for every ACTIVE nation
  for (const nid of activeNations) {
    const nation = getNationById(nid);
    const isUserNation = nid === userNationId;
    for (const lid of [nation.tier1.id, nation.tier2.id] as WorldLeagueId[]) {
      const seeds = getClubsForLeague(lid);
      const leagueUsed = getLeagueNames(lid);
      for (const seedClub of seeds) {
        const club = buildClubObjectFromSeed(seedClub, rng);
        clubs[club.id] = club;
        const isUserClub = club.id === targetSeed.id;
        const fullDepth = isUserClub || (isUserNation && seedClub.worldLeagueId === userLeagueId);
        const acadCount = isUserClub ? 8 : isUserNation ? 4 : 2;
        populateClubProceduralSquad(club, seedClub, fullDepth, acadCount, rng, usedNames, players, leagueUsed);
      }
    }
  }

  // 2. Seed lightweight continental representatives so UCL (36 Swiss), ACLE (24 East/West),
  // and FIFA Club World Cup (32 clubs) ALWAYS fill cleanly regardless of active nation selection!
  const addRepresentativeClub = (seedClub: GlobalClubSeed) => {
    if (clubs[seedClub.id]) return;
    const club = buildClubObjectFromSeed(seedClub, rng);
    clubs[club.id] = club;
    populateClubProceduralSquad(
      club,
      seedClub,
      false,
      0,
      rng,
      usedNames,
      players,
      getLeagueNames(seedClub.worldLeagueId),
    );
  };

  for (const nid of ALL_NATION_IDS) {
    if (activeSet.has(nid)) continue;
    const nation = getNationById(nid);
    const repCount =
      nid === 'BRA' ? 6 : nid === 'USA' ? 4 : nid === 'KSA' || nid === 'QAT' ? 6 : nation.confederation === 'EUROPE' ? 5 : 3;
    const topSeeds = getClubsForLeague(nation.tier1.id).slice(0, repCount);
    for (const seedClub of topSeeds) {
      addRepresentativeClub(seedClub);
    }
  }

  // Guarantee at least 36 European Tier 1 clubs & 24 Asian Tier 1 clubs (12 East + 12 West) exist
  const euroTier1Seeds = getAllGlobalClubSeeds()
    .filter((c) => c.confederation === 'EUROPE' && c.division === 1)
    .sort((a, b) => b.reputation - a.reputation);
  let euroTier1Count = Object.values(clubs).filter((c) => c.confederation === 'EUROPE' && c.division === 1).length;
  for (const sc of euroTier1Seeds) {
    if (euroTier1Count >= 36) break;
    if (!clubs[sc.id]) {
      addRepresentativeClub(sc);
      euroTier1Count++;
    }
  }

  const westAsiaNations = new Set<NationId>(['KSA', 'QAT']);
  let westAsiaCount = Object.values(clubs).filter(
    (c) => c.confederation === 'ASIA' && c.division === 1 && c.nationId && westAsiaNations.has(c.nationId),
  ).length;
  for (const sc of getAllGlobalClubSeeds()
    .filter((c) => c.confederation === 'ASIA' && c.division === 1 && westAsiaNations.has(c.nationId))
    .sort((a, b) => b.reputation - a.reputation)) {
    if (westAsiaCount >= 12) break;
    if (!clubs[sc.id]) {
      addRepresentativeClub(sc);
      westAsiaCount++;
    }
  }
  let eastAsiaCount = Object.values(clubs).filter(
    (c) => c.confederation === 'ASIA' && c.division === 1 && c.nationId && !westAsiaNations.has(c.nationId),
  ).length;
  for (const sc of getAllGlobalClubSeeds()
    .filter((c) => c.confederation === 'ASIA' && c.division === 1 && !westAsiaNations.has(c.nationId))
    .sort((a, b) => b.reputation - a.reputation)) {
    if (eastAsiaCount >= 12) break;
    if (!clubs[sc.id]) {
      addRepresentativeClub(sc);
      eastAsiaCount++;
    }
  }

  // 3. Generate strictly realistic Global Free Agents pool (46 players: veterans, released fringe pros, max 3 notable stars)
  const freeAgentPositions: Position[] = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];
  const allWorldClubList = Object.values(clubs);
  const FREE_AGENT_POOL_SIZE = 46;
  for (let f = 0; f < FREE_AGENT_POOL_SIZE; f++) {
    const nid = activeNations[f % activeNations.length];
    const nation = getNationById(nid);
    const isExport = rng() < 0.3;
    const nat = isExport ? pickForeignNationalityForNation(nid, rng) : nation.nationalityLabel;
    const name = generateProceduralNameForCountry(nat, rng, usedNames);
    const pos = freeAgentPositions[f % freeAgentPositions.length];

    let age: number;
    let ca: number;
    let dynamicPa: number;
    if (f < 3) {
      age = 27 + Math.floor(rng() * 6);
      ca = 74 + Math.floor(rng() * 4);
      dynamicPa = clamp(ca + (age <= 28 ? 1 : 0), ca, 78);
    } else if (f < 28) {
      age = 28 + Math.floor(rng() * 8);
      const natBase = clamp(nation.tier1.reputationFloor - 4, 56, 70);
      ca = clamp(natBase + Math.floor(rng() * 7) - 2, 58, 73);
      dynamicPa = clamp(ca + (age <= 29 ? 1 : 0), ca, 74);
    } else {
      age = 20 + Math.floor(rng() * 8);
      const natBase = clamp(nation.tier2.reputationFloor - 2, 48, 60);
      ca = clamp(natBase + Math.floor(rng() * 7) - 1, 49, 64);
      dynamicPa = clamp(ca + (age <= 22 ? 3 + Math.floor(rng() * 5) : Math.floor(rng() * 3)), ca, 70);
    }

    const attributes = generateAttributesForPosition(pos, ca, rng, age);
    const marketValue = calculateMarketValue(ca, dynamicPa, age, null, 0);
    const wageWeekly = Math.max(1, Math.round(calculateWeeklyWage(ca, null) * 0.85));
    const faId = `fa_global_${f}_${nextPlayerSeq()}`;
    const bio = generatePhysicalBio(faId, pos, age);

    const fa: Player = {
      id: faId,
      clubId: null,
      name,
      nationality: nat,
      isForeign: false,
      age,
      heightCm: bio.heightCm,
      weightKg: bio.weightKg,
      shirtNumber: 0,
      preferredFoot: rng() < 0.25 ? 'Left' : 'Right',
      position: pos,
      secondaryPositions: (SECONDARY_MAP[pos] ?? []).slice(0, 1),
      attributes,
      ca,
      dynamicPa,
      potentialTrend: age <= 22 ? 'Rising' : age <= 28 ? 'Stable' : 'Declining',
      morale: 68,
      fitness: 80,
      sharpness: 55,
      injuryDays: 0,
      wageWeekly,
      contractYears: 0,
      releaseClause: 0,
      marketValue,
      lastWeekValue: marketValue,
      transferListed: false,
      loanListed: false,
      isAcademy: false,
      trainingFocus: 'Balanced',
      seasonStats: {
        apps: 0, goals: 0, assists: 0, xG: 0, xA: 0, passesCompleted: 0, passesAttempted: 0, tacklesWon: 0, cleanSheets: 0, yellowCards: 0, redCards: 0, ratingSum: 0, ratingCount: 0, motmCount: 0, potwCount: 0,
      },
      growthHistory: [{ week: 1, ca, dynamicPa, marketValue }],
      injuryHistory: [],
    };
    fa.traits = assignDefaultTraits(fa);
    fa.careerHistory = seedPlayerCareerHistory(fa, null, 1, allWorldClubList);
    players[fa.id] = fa;
  }

  // 4. Calendar, Fixtures, Standings, Staff, Cups, Pre-Season & Living Academy
  const seasonStartISO = '2026-07-01';
  const leagueKickoffISO = snapToNextWeekdayISO('2026-08-08', 6);
  const userClub = clubs[targetSeed.id];

  // Apply chosen manager tactical philosophy to user club
  const managerProfile =
    managerProfileInput ??
    createDefaultManagerProfile(
      managerName.trim() || 'Alex Mercer',
      'gegenpress',
      getNationById(userNationId).nationalityLabel,
    );
  const bgMeta = getManagerBackgroundMeta(managerProfile.background);
  if (bgMeta) {
    userClub.boardConfidence = clamp(userClub.boardConfidence + Math.round((bgMeta.moraleStartBonus ?? 0) * 1.5), 45, 95);
  }
  const chosenPhil = getPhilosophyById(managerProfile.startingPhilosophyId);
  if (chosenPhil) {
    const userPlayers = Object.values(players).filter((p) => p.clubId === userClub.id);
    userClub.tactics = buildAutoTactics(
      chosenPhil.recommendedFormation,
      userPlayers,
      getInitialClubMaxForeignXI(userClub),
    );
    userClub.tactics.slots = applyPhilosophyRolesToSlots(userClub.tactics.slots, chosenPhil);
    userClub.tactics.teamInstructions = { ...chosenPhil.instructions };
    userClub.tactics.activePhilosophyId = chosenPhil.id;
    userClub.tactics.familiarity = clamp(72 + (bgMeta?.familiarityStartBonus ?? 0), 60, 95);
  }

  const fixtures = generateAllTierFixtures(clubs, 1, leagueKickoffISO, userLeagueId);

  const standings: Record<string, StandingEntry> = {};
  for (const club of Object.values(clubs)) {
    standings[club.id] = {
      clubId: club.id,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      points: 0,
      form: [],
    };
  }

  const worldStandings = buildInitialWorldStandings(clubs, activeNations);
  const asianStandings = buildInitialAsianStandings(clubs);
  const staff = generateInitialStaffWorld(clubs, userClub.id, rng, managerProfile.startingPhilosophyId);
  const cups = generateGlobalSeasonCups(clubs, 1, leagueKickoffISO, userClub.id, fixtures) as CareerState['cups'];
  const globalYouthLeague = generateGlobalYouthLeagueForSeason(
    clubs,
    userNationId,
    userClub.id,
    1,
    leagueKickoffISO,
  );
  const youthCompetitions =
    userNationId === 'IDN'
      ? generateYouthCompetitionsForSeason(1, clubs, userClub.id, leagueKickoffISO)
      : undefined;
  const youthIntake = generateAnnualYouthIntakeClass({
    id: `tmp`,
    managerName,
    userClubId: userClub.id,
    season: 1,
    currentDate: seasonStartISO,
    currentWeek: 1,
    transferWindowOpen: true,
    clubs,
    players,
    staff,
    fixtures,
    standings,
    matchRecords: [],
    transferFeed: [],
    shortlistIds: [],
    inbox: [],
    savedAt: new Date().toISOString(),
  });

  const nationDef = getNationById(userNationId);
  const leagueMeta = getLeagueMeta(userLeagueId);

  const openingInbox = [
    {
      id: 'inbox_welcome_global',
      date: seasonStartISO,
      category: 'Board' as const,
      titleId: `Selamat Datang di ${userClub.name} (${leagueMeta.name})`,
      titleEn: `Welcome to ${userClub.name} (${leagueMeta.name})`,
      bodyId: `Direksi menunjuk Anda menukangi ${userClub.name} di ${leagueMeta.name} (${nationDef.nameId}). Target musim ini: ${userClub.boardExpectationId}. Akademi ${nationDef.youthLeagueNameId} juga aktif sepenuhnya dan siap Anda kelola lewat Mentoring Senior, Latihan Peran, Fast-Track, serta Pinjaman Kasta 2.`,
      bodyEn: `The board welcomes you as manager of ${userClub.name} in ${leagueMeta.name} (${nationDef.nameEn}). Season objective: ${userClub.boardExpectationEn}. Your ${nationDef.youthLeagueNameEn} academy squad is fully active for Senior Mentoring, Role Training, Fast-Track call-ups, and Tier 2 Development Loans.`,
      read: false,
    },
  ];

  const career: CareerState = {
    id: `career_global_${Date.now().toString(36)}`,
    managerName: managerProfile.name,
    managerProfile,
    userClubId: userClub.id,
    season: 1,
    currentDate: seasonStartISO,
    currentWeek: 1,
    transferWindowOpen: isTransferWindowDate(seasonStartISO),
    clubs,
    players,
    staff,
    fixtures,
    standings,
    matchRecords: [],
    transferFeed: [] as TransferActivity[],
    shortlistIds: [],
    inbox: openingInbox,
    savedAt: new Date().toISOString(),
    scoutingKnowledge: Object.fromEntries(
      Object.values(players).map((p) => [p.id, computeInitialScoutingKnowledge(p, userClub.id, clubs)]),
    ),
    scoutAssignments: [],
    newsFeed: generateGlobalOpeningHeadlines(userClub, activeNations, seasonStartISO),
    incomingOffers: [],
    transferInstallments: [],
    activePressConference: null,
    clubDynamics: computeClubDynamics(userClub, players),
    deadlineDayActive: false,
    deadlineDayHour: 10,
    fifaBreakActive: Boolean(getFifaBreakForDate(seasonStartISO)),
    fifaBreakLabel: getFifaBreakForDate(seasonStartISO)?.labelEn,
    asianStandings,
    worldStandings,
    schemaVersion: 3,
    databaseVersion: CURRENT_DATABASE_VERSION,
    isGlobalWorld: true,
    activeNations,
    currency,
    userNationId,
    userLeagueId,
    cups,
    managerCareer: buildInitialManagerCareer(userClub, 1, seasonStartISO, clubs),
    preContracts: [],
    oppositionInstructions: {},
    preSeason: generateSeasonPreSeason(clubs, 1, seasonStartISO, leagueKickoffISO, userClub.id),
    sponsorOffers: generateSponsorOffers(userClub, 1, seasonStartISO),
    activeLoans: [],
    activeTransferClauses: [],
    deadlineDayOffers: [],
    globalYouthLeague,
    youthCompetitions,
    youthIntake,
    youthTacticsMode: 'MIRROR_SENIOR',
    academyMentoringPairs: [],
    academyLoanReports: [],
    v3Hydrated: true,
    economyCalibrationVersion: 5,
  };

  // Hydrate 3 Tactical Slots & Strict Pre-Season 45-55% Match Sharpness on new career
  const slotInit = ensureTacticSlots(userClub);
  userClub.tacticSlots = slotInit.tacticSlots;
  userClub.activeTacticSlot = slotInit.activeTacticSlot;
  applyStrictPreSeasonSharpnessReset(career);

  career.clubDynamics = computeClubDynamics30(userClub, players);
  career.activePressConference = generatePressConference(career, 'PRE_MATCH', undefined);
  ensureWorldManagersPopulated(career);
  return career;
}

// Legacy compatibility stubs (keeps old saves loading safely without rosters2027)
export function seedAsianClubsAndPlayers(
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  _rngOrSeed?: unknown,
  _date?: string,
): { clubs: Record<string, Club>; players: Record<string, Player> } {
  return { clubs, players };
}

export function syncExpandedWorldDatabase(career: CareerState): CareerState {
  return career;
}

export function hydrateCareerToV3(career: CareerState): CareerState {
  const userClub = career.clubs[career.userClubId];
  let next = career;
  if (!next.globalYouthLeague && userClub) {
    const nationId: NationId = userClub.nationId ?? 'IDN';
    const seasonStart = `${2025 + next.season}-08-08`;
    next = {
      ...next,
      globalYouthLeague: generateGlobalYouthLeagueForSeason(
        next.clubs,
        nationId,
        userClub.id,
        next.season,
        seasonStart,
      ),
    };
  }
  if (!next.academyMentoringPairs) {
    next = { ...next, academyMentoringPairs: [] };
  }
  if (!next.academyLoanReports) {
    next = { ...next, academyLoanReports: [] };
  }
  // Gentle idempotent attribute hygiene for legacy saves (fixes GK/outfield anomalies & runaway 19-20 inflation)
  if (next.players) {
    let anyChanged = false;
    const calibratedPlayers: Record<string, Player> = { ...next.players };
    for (const [pid, pl] of Object.entries(next.players)) {
      const cal = calibrateLegacyPlayerAttributes(pl);
      if (cal && cal !== pl.attributes) {
        let diff = false;
        for (const k of Object.keys(cal) as Array<keyof PlayerAttributes>) {
          if (cal[k] !== pl.attributes[k]) {
            diff = true;
            break;
          }
        }
        if (diff) {
          calibratedPlayers[pid] = { ...pl, attributes: cal };
          anyChanged = true;
        }
      }
    }
    if (anyChanged) {
      next = { ...next, players: calibratedPlayers };
    }
  }
  // Synchronize authentic cup & competition names (UCL, UEL, FIFA Club World Cup, Nation Domestic Cup)
  if (next.cups) {
    const cupClone: CareerState = {
      ...next,
      cups: Object.fromEntries(
        Object.entries(next.cups).map(([k, v]) => [k, v ? { ...v } : v]),
      ) as CareerState['cups'],
      newsFeed: next.newsFeed ? next.newsFeed.map((n) => ({ ...n })) : next.newsFeed,
      managerCareer: next.managerCareer
        ? {
            ...next.managerCareer,
            trophies: next.managerCareer.trophies.map((t) => ({ ...t })),
          }
        : next.managerCareer,
    };
    if (normalizeCareerCupNames(cupClone)) {
      next = cupClone;
    }
  }
  // Deduplicate inbox messages & match records by id so legacy/double-submitted saves never cause duplicate React keys
  if (Array.isArray(next.inbox) && next.inbox.length > 1) {
    const seenInbox = new Map<string, number>();
    const dedupedInbox: typeof next.inbox = [];
    for (const msg of next.inbox) {
      if (!msg || !msg.id) continue;
      const existingIdx = seenInbox.get(msg.id);
      if (existingIdx === undefined) {
        seenInbox.set(msg.id, dedupedInbox.length);
        dedupedInbox.push(msg);
      } else if (msg.read && !dedupedInbox[existingIdx].read) {
        dedupedInbox[existingIdx] = { ...dedupedInbox[existingIdx], read: true };
      }
    }
    if (dedupedInbox.length !== next.inbox.length) {
      next = { ...next, inbox: dedupedInbox };
    }
  }
  if (Array.isArray(next.matchRecords) && next.matchRecords.length > 1) {
    const seenRecs = new Set<string>();
    const dedupedRecs = next.matchRecords.filter((rec) => {
      if (!rec || !rec.id || seenRecs.has(rec.id)) return false;
      seenRecs.add(rec.id);
      return true;
    });
    if (dedupedRecs.length !== next.matchRecords.length) {
      next = { ...next, matchRecords: dedupedRecs };
    }
  }
  // One-time cleanup on load: deduplicate activeLoans by playerId & drop stale ghost entries
  if (Array.isArray(next.activeLoans) && next.activeLoans.length > 0) {
    const dedupedLoans = deduplicateActiveLoans(next.activeLoans, next.players);
    if (dedupedLoans.length !== next.activeLoans.length) {
      next = { ...next, activeLoans: dedupedLoans };
    }
  }
  // Automatic save-load migration: hydrate missing, retired, out-of-range (>49), or duplicate squad numbers
  if (next.clubs && next.players) {
    const clonedPlayers: Record<string, Player> = {};
    for (const [pid, pl] of Object.entries(next.players)) {
      clonedPlayers[pid] = { ...pl };
    }
    const numCheckCareer: CareerState = { ...next, players: clonedPlayers };
    if (hydrateAllClubSquadNumbers(numCheckCareer)) {
      next = { ...next, players: clonedPlayers };
    }
  }
  // Hydrate Tactical Intelligence & Analysis fields cleanly for legacy saves
  const hydratedUserClub = next.clubs?.[next.userClubId];
  if (hydratedUserClub) {
    const needsTacticalHydration =
      !hydratedUserClub.tacticalFamiliarityBreakdown ||
      !hydratedUserClub.tacticalTrainingPlan ||
      !hydratedUserClub.tactics.teamInstructions?.buildUpStructure;
    if (needsTacticalHydration) {
      next = {
        ...next,
        clubs: {
          ...next.clubs,
          [hydratedUserClub.id]: {
            ...hydratedUserClub,
            tactics: normalizeTactics(hydratedUserClub.tactics),
            tacticalFamiliarityBreakdown: ensureFamiliarityBreakdown(hydratedUserClub),
            tacticalTrainingPlan: ensureTacticalTrainingPlan(hydratedUserClub),
            customTacticalProfiles: hydratedUserClub.customTacticalProfiles ?? [],
          },
        },
      };
    }
  }
  if (!next.tacticalHistory) {
    next = {
      ...next,
      tacticalHistory: ensureTacticalHistory(next),
    };
  }
  if (!next.worldManagers || !next.freeAgentManagers || !next.retiredManagers) {
    const mgrClone: CareerState = {
      ...next,
      clubs: Object.fromEntries(
        Object.entries(next.clubs).map(([cid, c]) => [cid, { ...c, tactics: { ...c.tactics, teamInstructions: { ...c.tactics.teamInstructions } } }]),
      ),
      worldManagers: next.worldManagers ? { ...next.worldManagers } : undefined,
      freeAgentManagers: next.freeAgentManagers ? [...next.freeAgentManagers] : undefined,
      retiredManagers: next.retiredManagers ? [...next.retiredManagers] : undefined,
    };
    if (ensureWorldManagersPopulated(mgrClone)) {
      next = mgrClone;
    }
  }
  if (!next.v3Hydrated) {
    next = { ...next, v3Hydrated: true };
  }
  return next;
}

// ============================================================================
// Procedural World Manager Generator & Coach Regens
// ============================================================================

export { buildManagerTacticalInstructions };

const MANAGER_STYLES_ALL: WorldManagerTacticalStyle[] = [
  'Gegenpress',
  'Tiki-Taka',
  'Vertical Possession',
  'Wing Play',
  'Low-Block Counter',
  'Catenaccio',
  'Direct Counter',
  'Balanced',
];

const MANAGER_FORMATIONS_BY_STYLE: Record<WorldManagerTacticalStyle, FormationId[]> = {
  Gegenpress: ['4-2-3-1', '4-3-3', '3-4-2-1', '4-2-2-2', '4-1-3-2', '3-3-3-1'],
  'Tiki-Taka': ['4-3-3', '3-2-4-1', '4-2-3-1', '4-3-1-2', '3-1-4-2'],
  'Vertical Possession': ['4-2-3-1', '4-3-3', '3-4-2-1', '4-1-4-1', '3-4-1-2', '4-2-4'],
  'Wing Play': ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '3-4-3', '4-4-1-1'],
  'Low-Block Counter': ['3-5-2', '5-3-2', '4-4-2', '4-1-4-1', '5-4-1', '5-2-3'],
  Catenaccio: ['5-3-2', '3-5-2', '4-1-4-1', '4-4-2', '5-4-1', '4-5-1'],
  'Direct Counter': ['3-5-2', '4-4-2', '4-2-3-1', '4-3-3', '4-1-2-1-2 Narrow', '5-2-3'],
  Balanced: ['4-2-3-1', '4-3-3', '4-4-2', '4-1-4-1', '4-4-1-1', '4-3-1-2'],
};

function hashStringSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function computeWorldManagerHofPoints(
  mgr: Pick<WorldManagerProfile, 'trophies' | 'reputation' | 'careerWins'>,
): number {
  const trophies = Math.max(0, Math.round(mgr.trophies ?? 0));
  const wins = Math.max(0, Math.round(mgr.careerWins ?? 0));
  const rep = clamp(Math.round(mgr.reputation ?? 60), 30, 100);
  return trophies * 260 + wins * 12 + rep * 8;
}

function pickStyleForClub(club: Club, rng: () => number): WorldManagerTacticalStyle {
  const country = (club.country ?? '').toLowerCase();
  const dna = club.clubDna;
  if (dna === 'POSSESSION_LAB') return rng() < 0.7 ? 'Tiki-Taka' : 'Vertical Possession';
  if (dna === 'HIGH_PRESS') return rng() < 0.72 ? 'Gegenpress' : 'Vertical Possession';
  if (dna === 'CATENACCIO_CRAFT') return rng() < 0.65 ? 'Catenaccio' : 'Low-Block Counter';
  if (dna === 'WING_FLAIR') return rng() < 0.7 ? 'Wing Play' : 'Direct Counter';
  if (dna === 'PHYSICAL_DIRECT') return rng() < 0.65 ? 'Direct Counter' : 'Low-Block Counter';
  if (dna === 'YOUTH_FACTORY') return rng() < 0.55 ? 'Vertical Possession' : 'Gegenpress';

  if (country.includes('italy')) {
    const pool: WorldManagerTacticalStyle[] = ['Catenaccio', 'Low-Block Counter', 'Vertical Possession', 'Direct Counter', 'Gegenpress'];
    return pool[Math.floor(rng() * pool.length)];
  }
  if (country.includes('spain') || country.includes('netherlands')) {
    const pool: WorldManagerTacticalStyle[] = ['Tiki-Taka', 'Vertical Possession', 'Wing Play', 'Gegenpress', 'Balanced'];
    return pool[Math.floor(rng() * pool.length)];
  }
  if (country.includes('germany')) {
    const pool: WorldManagerTacticalStyle[] = ['Gegenpress', 'Direct Counter', 'Vertical Possession', 'Wing Play'];
    return pool[Math.floor(rng() * pool.length)];
  }
  if (club.reputation <= 58) {
    const pool: WorldManagerTacticalStyle[] = ['Low-Block Counter', 'Direct Counter', 'Balanced', 'Wing Play', 'Catenaccio'];
    return pool[Math.floor(rng() * pool.length)];
  }
  return MANAGER_STYLES_ALL[Math.floor(rng() * MANAGER_STYLES_ALL.length)];
}

function styleBaseTendencies(style: WorldManagerTacticalStyle, rng: () => number): { attacking: number; pressing: number } {
  const jitter = () => Math.round((rng() - 0.5) * 14);
  switch (style) {
    case 'Gegenpress':
      return { attacking: clamp(80 + jitter(), 66, 94), pressing: clamp(86 + jitter(), 76, 96) };
    case 'Tiki-Taka':
      return { attacking: clamp(78 + jitter(), 66, 92), pressing: clamp(78 + jitter(), 65, 90) };
    case 'Vertical Possession':
      return { attacking: clamp(76 + jitter(), 64, 88), pressing: clamp(76 + jitter(), 64, 88) };
    case 'Wing Play':
      return { attacking: clamp(74 + jitter(), 60, 86), pressing: clamp(70 + jitter(), 56, 84) };
    case 'Low-Block Counter':
      return { attacking: clamp(46 + jitter(), 32, 62), pressing: clamp(54 + jitter(), 40, 72) };
    case 'Catenaccio':
      return { attacking: clamp(38 + jitter(), 25, 54), pressing: clamp(42 + jitter(), 28, 60) };
    case 'Direct Counter':
      return { attacking: clamp(64 + jitter(), 50, 78), pressing: clamp(62 + jitter(), 48, 76) };
    case 'Balanced':
    default:
      return { attacking: clamp(64 + jitter(), 52, 78), pressing: clamp(64 + jitter(), 50, 78) };
  }
}

export function generateClubManager(
  club: Club,
  seedOffset = 0,
  usedNames?: Set<string>,
): WorldManagerProfile {
  const rng = mulberry32(hashStringSeed(`${club.id}_mgr_${seedOffset}`) ^ 0x51a7f32d);
  const nameRegistry = usedNames ?? new Set<string>();

  const preset = findRealWorldManagerPreset(club.name, club.shortName);
  if (preset && !nameRegistry.has(normalizeGlobalNameKey(preset.name))) {
    nameRegistry.add(normalizeGlobalNameKey(preset.name));
    const mgr: WorldManagerProfile = {
      id: `wmgr_${club.id}_${seedOffset}`,
      name: preset.name,
      nationality: preset.nationality,
      age: preset.age,
      preferredFormation: preset.preferredFormation,
      tacticalStyle: preset.tacticalStyle,
      attackingTendency: preset.attackingTendency,
      pressingIntensity: preset.pressingIntensity,
      reputation: preset.reputation,
      trophies: preset.trophies,
      hallOfFamePoints: 0,
      clubId: club.id,
      clubName: club.name,
      careerWins: preset.careerWins,
      careerMatches: preset.careerMatches,
      isRetired: false,
      isRegenFromPlayer: false,
    };
    mgr.hallOfFamePoints = computeWorldManagerHofPoints(mgr);
    return mgr;
  }

  const natCountry =
    club.country ??
    (club.nationId ? getNationById(club.nationId).nationalityLabel : 'England');
  // 82% local coach, 18% foreign international coach
  const coachCountry =
    rng() < 0.82
      ? natCountry
      : club.nationId
      ? pickForeignNationalityForNation(club.nationId, rng)
      : 'Spain';

  const generated = generateLocalizedManagerName(
    coachCountry,
    rng,
    nameRegistry,
    club.city,
    club.name,
  );
  const age = 36 + Math.floor(rng() * 33); // 36..68
  const tacticalStyle = pickStyleForClub(club, rng);
  const formationPool = MANAGER_FORMATIONS_BY_STYLE[tacticalStyle];
  const preferredFormation = formationPool[Math.floor(rng() * formationPool.length)];
  const tendencies = styleBaseTendencies(tacticalStyle, rng);
  const expYears = Math.max(1, age - 34);
  const reputation = clamp(
    Math.round(club.reputation * 0.88 + (rng() - 0.35) * 14 + Math.min(8, expYears * 0.25)),
    44,
    92,
  );
  const careerMatches = Math.max(24, Math.round(expYears * (24 + rng() * 14)));
  const winRate = clamp(0.32 + ((reputation - 45) / 100) * 0.45 + (rng() - 0.5) * 0.08, 0.28, 0.68);
  const careerWins = Math.round(careerMatches * winRate);
  const trophies =
    reputation >= 84
      ? Math.max(1, Math.floor((expYears / 4) * (0.45 + rng() * 0.75)))
      : reputation >= 72
      ? Math.floor((expYears / 6) * (0.3 + rng() * 0.7))
      : rng() < 0.28
      ? 1 + Math.floor(rng() * 2)
      : 0;

  const mgr: WorldManagerProfile = {
    id: `wmgr_${club.id}_${seedOffset}_${Math.floor(rng() * 9999)}`,
    name: generated.name,
    nationality: generated.nationality,
    age,
    preferredFormation,
    tacticalStyle,
    attackingTendency: tendencies.attacking,
    pressingIntensity: tendencies.pressing,
    reputation,
    trophies,
    hallOfFamePoints: 0,
    clubId: club.id,
    clubName: club.name,
    careerWins,
    careerMatches,
    isRetired: false,
    isRegenFromPlayer: false,
  };
  mgr.hallOfFamePoints = computeWorldManagerHofPoints(mgr);
  return mgr;
}

export function applyWorldManagerToClubTactics(
  club: Club,
  manager: WorldManagerProfile,
  clubPlayers?: Player[],
): void {
  club.headCoachId = manager.id;
  club.headCoach = manager;
  const styleInstructions = buildManagerTacticalInstructions(
    manager.tacticalStyle,
    manager.attackingTendency,
    manager.pressingIntensity,
  );
  if (clubPlayers && clubPlayers.length >= 11 && club.tactics.formation !== manager.preferredFormation) {
    const rebuilt = buildAutoTactics(
      manager.preferredFormation,
      clubPlayers,
      getInitialClubMaxForeignXI(club),
    );
    club.tactics = {
      ...rebuilt,
      teamInstructions: {
        ...rebuilt.teamInstructions,
        ...styleInstructions,
      },
      familiarity: Math.max(68, club.tactics.familiarity ?? 74),
    };
  } else {
    club.tactics = normalizeTactics({
      ...club.tactics,
      formation: club.tactics.formation,
      teamInstructions: {
        ...club.tactics.teamInstructions,
        ...styleInstructions,
      },
    });
  }
}

export function generateCoachRegenFromPlayer(
  player: Player,
  season: number,
  lastClubName?: string,
  seedOffset = 0,
): WorldManagerProfile {
  const rng = mulberry32(hashStringSeed(`regen_coach_${player.id}_${season}_${seedOffset}`));
  let stylePool: WorldManagerTacticalStyle[];
  if (player.position === 'DM' || player.position === 'CM' || player.position === 'AM') {
    stylePool = ['Vertical Possession', 'Tiki-Taka', 'Gegenpress', 'Balanced'];
  } else if (player.position === 'CB' || player.position === 'GK') {
    stylePool = ['Low-Block Counter', 'Catenaccio', 'Balanced', 'Direct Counter'];
  } else if (player.position === 'LW' || player.position === 'RW' || player.position === 'LB' || player.position === 'RB') {
    stylePool = ['Wing Play', 'Gegenpress', 'Vertical Possession'];
  } else {
    stylePool = ['Direct Counter', 'Gegenpress', 'Wing Play', 'Balanced'];
  }
  const tacticalStyle = stylePool[Math.floor(rng() * stylePool.length)];
  const formations = MANAGER_FORMATIONS_BY_STYLE[tacticalStyle];
  const preferredFormation = formations[Math.floor(rng() * formations.length)];
  const tendencies = styleBaseTendencies(tacticalStyle, rng);
  const age = clamp(player.age, 35, 42);
  const reputation = clamp(
    Math.round(player.ca * 0.78 + (player.attributes.determination + player.attributes.composure) * 0.45),
    54,
    78,
  );

  const mgr: WorldManagerProfile = {
    id: `wmgr_regen_${player.id}_s${season}`,
    name: player.name,
    nationality: player.nationality,
    age,
    preferredFormation,
    tacticalStyle,
    attackingTendency: tendencies.attacking,
    pressingIntensity: tendencies.pressing,
    reputation,
    trophies: 0,
    hallOfFamePoints: 0,
    clubId: null,
    lastClubName: lastClubName ?? 'Retired Player',
    careerWins: 0,
    careerMatches: 0,
    isRetired: false,
    isRegenFromPlayer: true,
    formerPlayerId: player.id,
    formerPlayerPosition: player.position,
  };
  mgr.hallOfFamePoints = computeWorldManagerHofPoints(mgr);
  return mgr;
}

const ICONIC_FREE_AGENT_COACHES: Array<Omit<RealWorldManagerPreset, 'clubKeys'>> = [
  {
    name: 'Jürgen Klopp',
    nationality: 'Germany',
    age: 59,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 88,
    pressingIntensity: 94,
    reputation: 94,
    trophies: 8,
    careerWins: 268,
    careerMatches: 418,
  },
  {
    name: 'José Mourinho',
    nationality: 'Portugal',
    age: 63,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Low-Block Counter',
    attackingTendency: 60,
    pressingIntensity: 68,
    reputation: 91,
    trophies: 10,
    careerWins: 284,
    careerMatches: 446,
  },
  {
    name: 'Zinedine Zidane',
    nationality: 'France',
    age: 54,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Balanced',
    attackingTendency: 80,
    pressingIntensity: 74,
    reputation: 93,
    trophies: 11,
    careerWins: 184,
    careerMatches: 263,
  },
  {
    name: 'Massimiliano Allegri',
    nationality: 'Italy',
    age: 59,
    preferredFormation: '3-5-2',
    tacticalStyle: 'Catenaccio',
    attackingTendency: 54,
    pressingIntensity: 56,
    reputation: 88,
    trophies: 12,
    careerWins: 292,
    careerMatches: 486,
  },
  {
    name: 'Shin Tae-yong',
    nationality: 'South Korea',
    age: 56,
    preferredFormation: '3-4-2-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 73,
    pressingIntensity: 84,
    reputation: 84,
    trophies: 4,
    careerWins: 154,
    careerMatches: 262,
  },
  {
    name: 'Hajime Moriyasu',
    nationality: 'Japan',
    age: 58,
    preferredFormation: '3-4-2-1',
    tacticalStyle: 'Direct Counter',
    attackingTendency: 75,
    pressingIntensity: 82,
    reputation: 86,
    trophies: 5,
    careerWins: 178,
    careerMatches: 280,
  },
];

type RealWorldManagerPreset = {
  clubKeys: string[];
  name: string;
  nationality: string;
  age: number;
  preferredFormation: FormationId;
  tacticalStyle: WorldManagerTacticalStyle;
  attackingTendency: number;
  pressingIntensity: number;
  reputation: number;
  trophies: number;
  careerWins: number;
  careerMatches: number;
};

export function generateFreeAgentManagers(
  count: number,
  season: number,
  usedNames?: Set<string>,
  nations?: NationId[],
): WorldManagerProfile[] {
  const registry = usedNames ?? new Set<string>();
  const rng = mulberry32(hashStringSeed(`free_agent_managers_s${season}_${count}`));
  const results: WorldManagerProfile[] = [];

  if (season === 1) {
    for (let i = 0; i < ICONIC_FREE_AGENT_COACHES.length && results.length < count; i++) {
      const iconic = ICONIC_FREE_AGENT_COACHES[i];
      const key = normalizeGlobalNameKey(iconic.name);
      if (registry.has(key)) continue;
      registry.add(key);
      const mgr: WorldManagerProfile = {
        id: `wmgr_fa_iconic_${i}_s1`,
        name: iconic.name,
        nationality: iconic.nationality,
        age: iconic.age,
        preferredFormation: iconic.preferredFormation,
        tacticalStyle: iconic.tacticalStyle,
        attackingTendency: iconic.attackingTendency,
        pressingIntensity: iconic.pressingIntensity,
        reputation: iconic.reputation,
        trophies: iconic.trophies,
        hallOfFamePoints: 0,
        clubId: null,
        lastClubName: 'Unattached',
        careerWins: iconic.careerWins,
        careerMatches: iconic.careerMatches,
        isRetired: false,
        isRegenFromPlayer: false,
      };
      mgr.hallOfFamePoints = computeWorldManagerHofPoints(mgr);
      results.push(mgr);
    }
  }

  const nationPool = nations && nations.length > 0 ? nations : ALL_NATION_IDS;
  let genMgrIter = 0;
  const maxGenMgrIterations = Math.max(120, count * 3);
  while (results.length < count && genMgrIter < maxGenMgrIterations) {
    genMgrIter++;
    const nid = nationPool[Math.floor(rng() * nationPool.length)];
    const country = getNationById(nid).nationalityLabel;
    const generated = generateLocalizedManagerName(country, rng, registry);
    const age = 37 + Math.floor(rng() * 28); // 37..64
    const tacticalStyle = MANAGER_STYLES_ALL[Math.floor(rng() * MANAGER_STYLES_ALL.length)];
    const formations = MANAGER_FORMATIONS_BY_STYLE[tacticalStyle];
    const preferredFormation = formations[Math.floor(rng() * formations.length)];
    const tendencies = styleBaseTendencies(tacticalStyle, rng);
    const reputation = clamp(Math.round(52 + rng() * 34), 48, 86);
    const expYears = Math.max(2, age - 35);
    const careerMatches = Math.round(expYears * (20 + rng() * 14));
    const careerWins = Math.round(careerMatches * clamp(0.34 + ((reputation - 48) / 100) * 0.4, 0.3, 0.62));
    const trophies = reputation >= 78 ? Math.floor(rng() * 4) : rng() < 0.25 ? 1 : 0;

    const mgr: WorldManagerProfile = {
      id: `wmgr_fa_s${season}_${results.length}_${Math.floor(rng() * 99999)}`,
      name: generated.name,
      nationality: generated.nationality,
      age,
      preferredFormation,
      tacticalStyle,
      attackingTendency: tendencies.attacking,
      pressingIntensity: tendencies.pressing,
      reputation,
      trophies,
      hallOfFamePoints: 0,
      clubId: null,
      lastClubName: 'Unattached',
      careerWins,
      careerMatches,
      isRetired: false,
      isRegenFromPlayer: false,
    };
    mgr.hallOfFamePoints = computeWorldManagerHofPoints(mgr);
    results.push(mgr);
  }

  return results;
}

export function ensureWorldManagersPopulated(career: CareerState): boolean {
  let changed = false;
  if (!career.worldManagers) {
    career.worldManagers = {};
    changed = true;
  }
  if (!career.retiredManagers) {
    career.retiredManagers = [];
    changed = true;
  }

  const usedNames = new Set<string>();
  usedNames.add(normalizeGlobalNameKey(career.managerName));
  for (const m of Object.values(career.worldManagers)) {
    usedNames.add(normalizeGlobalNameKey(m.name));
  }
  for (const m of career.freeAgentManagers ?? []) {
    usedNames.add(normalizeGlobalNameKey(m.name));
  }
  for (const m of career.retiredManagers ?? []) {
    usedNames.add(normalizeGlobalNameKey(m.name));
  }

  const playersByClub = new Map<string, Player[]>();
  for (const p of Object.values(career.players)) {
    if (!p.clubId) continue;
    const list = playersByClub.get(p.clubId);
    if (list) list.push(p);
    else playersByClub.set(p.clubId, [p]);
  }

  for (const club of Object.values(career.clubs)) {
    if (club.id === career.userClubId) continue;
    const existing =
      (club.headCoachId ? career.worldManagers[club.headCoachId] : undefined) ?? club.headCoach;
    if (existing && !existing.isRetired) {
      if (!club.headCoach || club.headCoachId !== existing.id) {
        club.headCoachId = existing.id;
        club.headCoach = existing;
        changed = true;
      }
      if (!career.worldManagers[existing.id]) {
        career.worldManagers[existing.id] = existing;
        changed = true;
      }
      continue;
    }

    const mgr = generateClubManager(club, career.season, usedNames);
    career.worldManagers[mgr.id] = mgr;
    applyWorldManagerToClubTactics(club, mgr, playersByClub.get(club.id));
    changed = true;
  }

  if (!career.freeAgentManagers || career.freeAgentManagers.length < 12) {
    const existingPool = career.freeAgentManagers ?? [];
    const needed = Math.max(0, 20 - existingPool.length);
    const additions = generateFreeAgentManagers(
      needed,
      career.season,
      usedNames,
      career.activeNations,
    );
    career.freeAgentManagers = [...existingPool, ...additions];
    changed = true;
  }

  return changed;
}

