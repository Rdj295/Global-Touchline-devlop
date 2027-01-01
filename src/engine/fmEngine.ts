import { ASIAN_LEAGUE_ORDER } from '../data/globalLeagues';
import { ASIAN_LEAGUE_LABELS, formatIDR, TIER_LABELS } from '../i18n/translations';
import {
  AsianLeagueId,
  CareerState,
  Club,
  ClubDynamicsState,
  ClubSetPieceTakers,
  IncomingTransferOffer,
  InteractionTone,
  Language,
  LeagueTier,
  MatchRecord,
  NewsArticle,
  Player,
  PlayerTalkTopic,
  PlayerTrait,
  PressConferenceSession,
  PressContext,
  SquadRole,
  StandingEntry,
  TacticsConfig,
} from '../types/game';
import {
  buildDynamicPressConference,
  generateOpening2026News,
  generateReactiveMatchdayNews,
} from './pressNewsEngine';
import {
  finalizeWeeklyPotwForLeague,
  recordBackgroundMatchForAwards,
  WeekPerformanceInput,
} from './awardsEngine';
import {
  analyzeClubSquadNeeds,
  calculateClubAwareWeeklyWage,
  deduplicateActiveLoans,
  evaluateDofIncomingBidValuation,
  generateDeadlineDayPanicOffers,
  getClubPrestigeLevel,
  getPhilosophyRoleFitScore,
  getPositionCategory as getTransferPosCategory,
  getSquadPositionBucket,
  hasWageBudgetHeadroom,
  isPlayerTransferOrLoanLocked,
  isRealisticAITransferTarget,
  pickWeightedTransferCandidate,
  scoreAITransferTarget,
} from './transferEngine';
import { indexPlayersByClub } from './perfUtils';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function seededHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

// ============================================================================
// 1. REALISTIC CALENDAR & FIFA INTERNATIONAL BREAK ENGINE
// ============================================================================

export function parseISODate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function getWeekdayUTC(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}

export interface FifaBreakWindow {
  month: number; // 1..12
  startDay: number;
  endDay: number;
  labelId: string;
  labelEn: string;
}

export const FIFA_BREAK_WINDOWS: FifaBreakWindow[] = [
  { month: 9, startDay: 1, endDay: 9, labelId: 'FIFA Matchday September', labelEn: 'September FIFA Matchday' },
  { month: 10, startDay: 6, endDay: 14, labelId: 'FIFA Matchday Oktober', labelEn: 'October FIFA Matchday' },
  { month: 11, startDay: 10, endDay: 18, labelId: 'FIFA Matchday November', labelEn: 'November FIFA Matchday' },
  { month: 3, startDay: 22, endDay: 30, labelId: 'FIFA Matchday Maret', labelEn: 'March FIFA Matchday' },
];

export function getFifaBreakForDate(isoDate: string): FifaBreakWindow | null {
  const [, m, d] = isoDate.split('-').map(Number);
  return FIFA_BREAK_WINDOWS.find((w) => w.month === m && d >= w.startDay && d <= w.endDay) ?? null;
}

/**
 * Returns the nearest ISO date on or after `isoDate` matching `targetWeekday` (0=Sun..6=Sat).
 */
export function snapToNextWeekdayISO(isoDate: string, targetWeekday: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const curDow = dt.getUTCDay();
  const delta = (targetWeekday - curDow + 7) % 7;
  if (delta > 0) dt.setUTCDate(dt.getUTCDate() + delta);
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const rd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

/**
 * Finds the nearest ISO date on or after `isoDate` matching `targetWeekday` (optional)
 * that does NOT fall inside any FIFA_BREAK_WINDOWS window.
 */
export function findNextNonFifaWeekdayISO(isoDate: string, targetWeekday?: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  if (targetWeekday !== undefined) {
    const delta = (targetWeekday - dt.getUTCDay() + 7) % 7;
    if (delta > 0) dt.setUTCDate(dt.getUTCDate() + delta);
  }
  const step = targetWeekday !== undefined ? 7 : 1;
  for (let i = 0; i < 60; i++) {
    const ry = dt.getUTCFullYear();
    const rm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const rd = String(dt.getUTCDate()).padStart(2, '0');
    const candidate = `${ry}-${rm}-${rd}`;
    if (!getFifaBreakForDate(candidate)) return candidate;
    dt.setUTCDate(dt.getUTCDate() + step);
  }
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const rd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

/**
 * Returns the starting calendar year of a football season (e.g. '2026-08-08' -> 2026, '2027-02-10' -> 2026).
 */
export function getSeasonAnchorYear(seasonStartISO: string): number {
  const [y, m] = seasonStartISO.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return 2026;
  return m >= 6 ? y : y - 1;
}

export function isTransferWindowDate(isoDate: string): boolean {
  const [, m, d] = isoDate.split('-').map(Number);
  // Pre-season window: Jul 1 – Aug 31 | Mid-season window: Jan 1 – Jan 31
  if (m === 7 || m === 8) return true;
  if (m === 1 && d <= 31) return true;
  return false;
}

export function isDeadlineDayDate(isoDate: string): boolean {
  const [, m, d] = isoDate.split('-').map(Number);
  return (m === 8 && d === 31) || (m === 1 && d === 31);
}

export function getMonthCalendarCells(year: number, monthIndex0: number): Array<{ iso: string; inMonth: boolean; day: number }> {
  const firstDay = new Date(Date.UTC(year, monthIndex0, 1));
  // Monday-first grid (0=Mon..6=Sun)
  const startOffset = (firstDay.getUTCDay() + 6) % 7;
  const cells: Array<{ iso: string; inMonth: boolean; day: number }> = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(Date.UTC(year, monthIndex0, 1 - startOffset + i));
    cells.push({
      iso: dt.toISOString().slice(0, 10),
      inMonth: dt.getUTCMonth() === monthIndex0,
      day: dt.getUTCDate(),
    });
  }
  return cells;
}

// ============================================================================
// 2. SCOUTING FOG-OF-WAR ENGINE (FM PC RELATIVE STARS & CA/PA MASKING)
// ============================================================================

export interface PlayerScoutView {
  knowledge: number; // 0..100
  isExact: boolean; // >= 85% reveals exact CA (and PA for age 22+ or elite scout)
  caStars: number; // 0.5..5.0
  paStars: number; // 0.5..5.0
  caText: string; // e.g. "76" or "62–72"
  paText: string; // e.g. "85–88", "64–91", "Perlu Pemantauan", or "84"
  caMin: number;
  caMax: number;
  paMin: number;
  paMax: number;
  maskAttribute: (val: number, attrKey: string) => string;
  tierLabelId: string;
  tierLabelEn: string;
  // Unified Fog of War for Potential Ability & Wonderkids
  isWonderkidRevealed: boolean;
  paNeedsScouting: boolean;
  isOwnedUncertainty: boolean;
  scoutJudgingRating: number;
  paRangeLabelId: string;
  paRangeLabelEn: string;
}

export function computeInitialScoutingKnowledge(
  player: Player,
  userClubId: string,
  clubs: Record<string, Club>,
  regionalKnowledge?: Record<string, number>,
  scoutingPackage?: string,
): number {
  if (player.clubId === userClubId) return 100;
  const club = player.clubId ? clubs[player.clubId] : null;
  const userClub = clubs[userClubId];

  // Famous international / high-profile media stars are widely known
  if (player.ca >= 80) return 100;
  if (player.ca >= 75 && club && club.reputation >= 74) return 90;

  const pkgBonus =
    scoutingPackage === 'WORLD'
      ? 22
      : scoutingPackage === 'CONTINENTAL'
      ? 16
      : scoutingPackage === 'REGIONAL'
      ? 10
      : scoutingPackage === 'NATIONAL'
      ? 6
      : 2;

  // Regional familiarity lift when club already knows the player's league/nation
  let regScore = 25;
  if (regionalKnowledge && club) {
    const key =
      club.nationId === 'ENG'
        ? 'ENG_LEAGUES'
        : club.nationId === 'ESP'
        ? 'ESP_LEAGUES'
        : club.nationId === 'ITA'
        ? 'ITA_LEAGUES'
        : club.nationId === 'GER'
        ? 'GER_LEAGUES'
        : club.nationId === 'FRA'
        ? 'FRA_LEAGUES'
        : club.nationId === 'NED' || club.nationId === 'POR'
        ? 'NED_POR_LEAGUES'
        : club.nationId === 'JPN'
        ? 'J1_LEAGUE'
        : club.nationId === 'KOR'
        ? 'K_LEAGUE_1'
        : club.nationId === 'KSA'
        ? 'SAUDI_PRO'
        : club.nationId === 'CHN'
        ? 'CHINESE_SUPER'
        : club.nationId === 'QAT'
        ? 'QATAR_STARS'
        : club.nationId === 'AUS'
        ? 'A_LEAGUE'
        : club.nationId === 'THA'
        ? 'THAI_LEAGUE_1'
        : club.nationId === 'MAS'
        ? 'MALAYSIA_SUPER'
        : club.nationId === 'VIE'
        ? 'V_LEAGUE_1'
        : club.nationId === 'SGP'
        ? 'SINGAPORE_PL'
        : club.tier;
    if (key && typeof regionalKnowledge[key] === 'number') {
      regScore = regionalKnowledge[key];
    }
  }

  const sameNation =
    Boolean(club && userClub) &&
    (club!.nationId && userClub!.nationId
      ? club!.nationId === userClub!.nationId
      : club!.region === userClub!.region);
  const sameTier = Boolean(club && userClub && club.tier === userClub.tier && sameNation);

  const h = seededHash(player.id);
  // External U-21 players always start unscouted (< 55% knowledge) so their true PA & Wonderkid status stay hidden in Fog of War
  const youthCap = player.age <= 21 ? 52 : 76;
  if (!club) {
    return clamp(Math.round(22 + pkgBonus * 0.5 + h * 18), 18, Math.min(54, youthCap));
  }
  if (sameTier) {
    return clamp(Math.round(34 + regScore * 0.22 + pkgBonus * 0.32 + h * 12), 28, youthCap);
  }
  if (sameNation) {
    return clamp(Math.round(24 + regScore * 0.2 + pkgBonus * 0.35 + h * 12), 22, Math.min(56, youthCap));
  }
  return clamp(Math.round(14 + regScore * 0.24 + pkgBonus * 0.4 + h * 12), 14, Math.min(52, youthCap));
}

export function getUserClubAvgCa(career: CareerState): number {
  const squad = Object.values(career.players).filter(
    (p) => p.clubId === career.userClubId && !p.isAcademy,
  );
  if (squad.length === 0) return 65;
  const sorted = [...squad].sort((a, b) => b.ca - a.ca).slice(0, 14);
  return sorted.reduce((s, p) => s + p.ca, 0) / sorted.length;
}

function ratingToStars(ability: number, clubAvgCa: number): number {
  // FM-style relative star rating: clubAvgCa == 3.0 stars
  const diff = ability - clubAvgCa;
  const raw = 3.0 + diff / 5.5;
  const halfStep = Math.round(raw * 2) / 2;
  return clamp(halfStep, 0.5, 5.0);
}

export function getPlayerScoutView(
  player: Player,
  career: CareerState,
  precomputedClubAvgCa?: number,
): PlayerScoutView {
  const isOwned = player.clubId === career.userClubId;
  const baseline = computeInitialScoutingKnowledge(
    player,
    career.userClubId,
    career.clubs,
    career.regionalKnowledge as Record<string, number> | undefined,
    career.scoutingPackage,
  );
  const knowledge = isOwned
    ? 100
    : Math.max(baseline, career.scoutingKnowledge?.[player.id] ?? 0);

  // Pull user club staff judging ratings (Chief Scout / Head of Youth / Assistant Manager)
  const clubStaff = career.staff
    ? Object.values(career.staff).filter((s) => s.clubId === career.userClubId)
    : [];
  const chiefScout = clubStaff.find((s) => s.role === 'ChiefScout');
  const hoyd = clubStaff.find((s) => s.role === 'HeadOfYouth');
  const asst = clubStaff.find((s) => s.role === 'AssistantManager');

  const chiefScoutJudging = clamp(chiefScout?.attributes.judging ?? 12, 1, 20);
  const internalJudging = clamp(
    Math.round(((hoyd?.attributes.judging ?? 12) + (asst?.attributes.judging ?? 12)) / 2),
    1,
    20,
  );
  const scoutJudgingRating = isOwned ? internalJudging : chiefScoutJudging;

  const clubAvgCa = precomputedClubAvgCa ?? getUserClubAvgCa(career);
  const isExact = isOwned || knowledge >= 80;
  const isPotentialScouted = isOwned || knowledge >= 60;
  const paNeedsScouting = !isOwned && knowledge < 60;

  // Current Ability (CA) masking
  const caSpread = isExact ? 0 : knowledge >= 60 ? 2 : knowledge >= 40 ? 5 : 8;
  const caJitter = (seededHash(player.id + '_ca_scout') - 0.5) * caSpread * 0.5;
  const estCaCenter = clamp(Math.round(player.ca + caJitter), 30, 95);
  const caMin = isExact ? player.ca : clamp(estCaCenter - Math.ceil(caSpread / 2), 30, 95);
  const caMax = isExact ? player.ca : clamp(estCaCenter + Math.floor(caSpread / 2), caMin, 96);
  const caText = isExact ? String(player.ca) : `${caMin}–${caMax}`;

  // Potential Ability (PA) Fog of War
  const paBiasHash = seededHash(player.id + '_pa_fog'); // 0..1 deterministic per player
  let paMin: number;
  let paMax: number;
  let paText: string;
  let paRangeLabelId: string;
  let paRangeLabelEn: string;
  let isOwnedUncertainty = false;

  if (isOwned) {
    if (player.age < 22) {
      // Own club U-22 players: Assistant/HoYD gives realistic ±3 uncertainty range until age 22
      isOwnedUncertainty = true;
      const halfErr = 3;
      paMin = clamp(player.dynamicPa - halfErr, player.ca, 96);
      paMax = clamp(player.dynamicPa + halfErr, paMin, 99);
      paText = `${paMin}–${paMax}`;
      paRangeLabelId = `${paMin}–${paMax} (±3 Staf)`;
      paRangeLabelEn = `${paMin}–${paMax} (±3 Staff Est.)`;
    } else {
      paMin = player.dynamicPa;
      paMax = player.dynamicPa;
      paText = String(player.dynamicPa);
      paRangeLabelId = `${player.dynamicPa} Potensi`;
      paRangeLabelEn = `${player.dynamicPa} Potential`;
    }
  } else if (!isPotentialScouted) {
    // Unscouted External Players (knowledge < 60%): NEVER reveal exact PA or Wonderkid badge
    if (knowledge < 25) {
      const wideSpan = 28;
      const lowOffset = Math.round(paBiasHash * (wideSpan - 6)) + 3;
      paMin = clamp(player.dynamicPa - lowOffset, Math.max(40, caMin), 84);
      paMax = clamp(paMin + wideSpan, Math.max(paMin + 14, player.dynamicPa), 96);
      paText = 'Perlu Pemantauan';
      paRangeLabelId = 'Perlu Pemantauan';
      paRangeLabelEn = 'Needs Scouting';
    } else {
      // Wide estimated potential range (e.g. 64–91 Potensi)
      const wideSpan = knowledge >= 45 ? 22 : 26;
      const lowOffset = Math.round(paBiasHash * (wideSpan - 6)) + 3;
      paMin = clamp(player.dynamicPa - lowOffset, Math.max(40, caMin), 85);
      paMax = clamp(paMin + wideSpan, Math.max(paMin + 12, player.dynamicPa), 97);
      paText = `${paMin}–${paMax}`;
      paRangeLabelId = `${paMin}–${paMax} Potensi`;
      paRangeLabelEn = `${paMin}–${paMax} Potential`;
    }
  } else {
    // Scouted External Players (knowledge >= 60%): narrow strictly by Chief Scout's Judging Player Potential
    // 18+ scout -> width 3 (e.g., 85–88); 15-17 -> width 6; 12-14 -> width 9; <=11 (e.g. 10) -> width 12 (e.g., 80–92)
    const baseWidth =
      chiefScoutJudging >= 18
        ? 3
        : chiefScoutJudging >= 15
        ? 6
        : chiefScoutJudging >= 12
        ? 9
        : 12;
    const knowledgeTighten = knowledge >= 90 ? 0 : knowledge >= 75 ? 1 : 2;
    const totalWidth = baseWidth + knowledgeTighten;
    const leftShare = Math.round(paBiasHash * totalWidth);
    paMin = clamp(player.dynamicPa - leftShare, caMin, 96);
    paMax = clamp(paMin + totalWidth, Math.max(paMin, player.dynamicPa), 98);
    // Re-clamp paMin if paMax hit 98 ceiling
    if (paMax - paMin < totalWidth) {
      paMin = clamp(paMax - totalWidth, caMin, paMax);
    }
    paText = paMin === paMax ? String(paMin) : `${paMin}–${paMax}`;
    paRangeLabelId = `${paText} (Scout ${chiefScoutJudging}/20)`;
    paRangeLabelEn = `${paText} (Scout ${chiefScoutJudging}/20)`;
  }

  // Unlock "Wonderkid" badge ONLY when owned OR scouted knowledge >= 60% confirms PA >= 84 for U-21
  const isWonderkidRevealed =
    isPotentialScouted && player.age <= 21 && player.dynamicPa >= 84;

  const estPaMidForStars = isOwned
    ? player.dynamicPa
    : isPotentialScouted
    ? Math.round((paMin + paMax) / 2)
    : clamp(Math.round((paMin + paMax) / 2), caMin, 82); // Unscouted external stars cannot spoil elite 5★ wonderkid!

  const caStars = ratingToStars(isExact ? player.ca : estCaCenter, clubAvgCa);
  const paStars = Math.max(caStars, ratingToStars(estPaMidForStars, clubAvgCa));

  const maskAttribute = (val: number, attrKey: string): string => {
    if (isExact) return String(val);
    const attrSpread = knowledge >= 60 ? 2 : knowledge >= 35 ? 3 : 5;
    const h = seededHash(player.id + attrKey);
    const low = clamp(Math.round(val - attrSpread * h), 1, 20);
    const high = clamp(Math.max(low + 1, low + attrSpread), 1, 20);
    return `${low}–${high}`;
  };

  const tierLabelId = isOwned
    ? 'Laporan Staf Klub'
    : knowledge >= 80
    ? 'Terpantau Penuh'
    : knowledge >= 60
    ? 'Potensi Terpantau'
    : knowledge >= 25
    ? 'Rentang Estimasi'
    : 'Perlu Pemantauan';
  const tierLabelEn = isOwned
    ? 'Club Staff Report'
    : knowledge >= 80
    ? 'Full Knowledge'
    : knowledge >= 60
    ? 'Potential Scouted'
    : knowledge >= 25
    ? 'Wide Estimate'
    : 'Needs Scouting';

  return {
    knowledge,
    isExact,
    caStars,
    paStars,
    caText,
    paText,
    caMin,
    caMax,
    paMin,
    paMax,
    maskAttribute,
    tierLabelId,
    tierLabelEn,
    isWonderkidRevealed,
    paNeedsScouting,
    isOwnedUncertainty,
    scoutJudgingRating,
    paRangeLabelId,
    paRangeLabelEn,
  };
}

// ============================================================================
// 3. FIFA & PSSI RULES VALIDATOR + TRAITS + SET PIECES + TACTICAL LINKS
// ============================================================================

export function getTierForeignQuota(tier: LeagueTier): { maxRegistered: number; maxInXI: number; requireU22: number } {
  if (tier === 'LIGA_1') return { maxRegistered: 8, maxInXI: 6, requireU22: 1 };
  if (tier === 'LIGA_2') return { maxRegistered: 3, maxInXI: 3, requireU22: 1 };
  return { maxRegistered: 0, maxInXI: 0, requireU22: 2 };
}

/**
 * League-aware foreign player quota (registered squad & matchday Starting XI) across European, Americas & Asian leagues.
 * - European Top Leagues (Italy, England, Spain, Germany, France, Netherlands, Portugal): unrestricted Starting XI (11).
 * - Asian & Domestic Quota Leagues (Indonesia, Japan, South Korea, Thailand, Malaysia, Saudi Arabia, China, etc.): 6 in Starting XI.
 */
export function getClubForeignQuota(club: Club | undefined): {
  maxRegistered: number;
  maxInXI: number;
  requireU22: number;
  leagueLabel: string;
} {
  if (!club) return { maxRegistered: 8, maxInXI: 6, requireU22: 1, leagueLabel: 'League' };
  const lid = club.worldLeagueId;
  const nid = club.nationId;

  // European Top Leagues & Americas: unrestricted matchday Starting XI (11)
  const isEuropeanLeague =
    club.region === 'EUROPE' ||
    nid === 'ENG' ||
    nid === 'ESP' ||
    nid === 'ITA' ||
    nid === 'GER' ||
    nid === 'FRA' ||
    nid === 'NED' ||
    nid === 'POR' ||
    lid === 'ENG_1' ||
    lid === 'ENG_2' ||
    lid === 'ESP_1' ||
    lid === 'ESP_2' ||
    lid === 'ITA_1' ||
    lid === 'ITA_2' ||
    lid === 'GER_1' ||
    lid === 'GER_2' ||
    lid === 'FRA_1' ||
    lid === 'FRA_2' ||
    lid === 'NED_1' ||
    lid === 'NED_2' ||
    lid === 'POR_1' ||
    lid === 'POR_2';

  if (isEuropeanLeague) {
    const labelMap: Record<string, string> = {
      ITA_1: 'Serie A',
      ITA_2: 'Serie B',
      ESP_1: 'LaLiga',
      ESP_2: 'LaLiga 2',
      ENG_1: 'Premier League',
      ENG_2: 'Championship',
      GER_1: 'Bundesliga',
      GER_2: '2. Bundesliga',
      FRA_1: 'Ligue 1',
      FRA_2: 'Ligue 2',
      NED_1: 'Eredivisie',
      NED_2: 'Eerste Divisie',
      POR_1: 'Primeira Liga',
      POR_2: 'Liga Portugal 2',
    };
    return {
      maxRegistered: 17,
      maxInXI: 11,
      requireU22: 0,
      leagueLabel: (lid && labelMap[lid]) || lid || 'European League',
    };
  }

  if (
    lid === 'BRA_1' ||
    lid === 'BRA_2' ||
    lid === 'USA_1' ||
    lid === 'USA_2' ||
    nid === 'BRA' ||
    nid === 'USA'
  ) {
    return { maxRegistered: 17, maxInXI: 11, requireU22: 0, leagueLabel: lid ?? 'League' };
  }

  // Indonesian Lower Tiers
  if (lid === 'IDN_2' || (!lid && club.tier === 'LIGA_2')) {
    return { maxRegistered: 3, maxInXI: 3, requireU22: 1, leagueLabel: 'Liga 2' };
  }
  if (!lid && club.tier === 'LIGA_NUSANTARA') {
    return { maxRegistered: 0, maxInXI: 0, requireU22: 2, leagueLabel: 'Liga 3' };
  }

  // Asian & Domestic Quota Leagues (Indonesia Liga 1, Japan, South Korea, Thailand, Malaysia, Saudi Arabia, China, etc.) -> 6 Foreign XI cap
  if (lid === 'IDN_1' || (!lid && club.tier === 'LIGA_1')) {
    return { maxRegistered: 8, maxInXI: 6, requireU22: 1, leagueLabel: 'Liga 1' };
  }
  const asianLabelMap: Record<string, string> = {
    JPN_1: 'J1 League',
    JPN_2: 'J2 League',
    KOR_1: 'K League 1',
    KOR_2: 'K League 2',
    KSA_1: 'Saudi Pro League',
    KSA_2: 'Saudi Div 1',
    THA_1: 'Thai League 1',
    THA_2: 'Thai League 2',
    MAS_1: 'Malaysia Super League',
    MAS_2: 'Malaysia A1',
    CHN_1: 'Chinese Super League',
    CHN_2: 'China League One',
    QAT_1: 'Qatar Stars League',
    AUS_1: 'A-League Men',
    VIE_1: 'V.League 1',
    SGP_1: 'Singapore Premier League',
  };
  return {
    maxRegistered: 8,
    maxInXI: 6,
    requireU22: 0,
    leagueLabel: (lid && asianLabelMap[lid]) || lid || 'Asian League',
  };
}

export interface FifaLineupValidation {
  foreignInXI: number;
  maxForeignInXI: number;
  foreignRegistered: number;
  maxForeignRegistered: number;
  u22InXI: number;
  requireU22: number;
  emptySlotsInXI: number;
  suspendedInXI: Player[];
  internationalDutyInXI: Player[];
  injuredInXI: Player[];
  isValid: boolean;
  warningsId: string[];
  warningsEn: string[];
}

export function validateClubLineupFIFA(
  club: Club,
  players: Record<string, Player>,
): FifaLineupValidation {
  const quota = getClubForeignQuota(club);
  const clubPlayers = Object.values(players).filter(
    (p) => p.clubId === club.id && !p.isAcademy && !p.isEmergencyCallUp,
  );
  const xiPlayers = club.tactics.slots
    .map((s) => (s.playerId ? players[s.playerId] : null))
    .filter((p): p is Player => Boolean(p));
  const emptySlotsInXI = Math.max(0, 11 - xiPlayers.length);

  const foreignRegistered = clubPlayers.filter((p) => p.isForeign).length;
  // Emergency Academy / U-19 call-ups are exempt from senior foreign quota caps
  const foreignInXI = xiPlayers.filter(
    (p) => p.isForeign && !p.isEmergencyCallUp && !p.isAcademy,
  ).length;
  const u22InXI = xiPlayers.filter((p) => p.age <= 22 && !p.isForeign).length;
  const suspendedInXI = xiPlayers.filter((p) => (p.suspendedMatches ?? 0) > 0);
  const internationalDutyInXI = xiPlayers.filter((p) => Boolean(p.onInternationalDuty));
  const injuredInXI = xiPlayers.filter((p) => p.injuryDays > 0 || (p.concussionProtocolDays ?? 0) > 0);

  const warningsId: string[] = [];
  const warningsEn: string[] = [];

  if (emptySlotsInXI > 0) {
    warningsId.push(
      `Starting XI belum lengkap (${11 - emptySlotsInXI}/11 pemain). Gunakan panggilan darurat Akademi untuk mengisi ${emptySlotsInXI} slot kosong.`,
    );
    warningsEn.push(
      `Starting XI is incomplete (${11 - emptySlotsInXI}/11 players). Use Emergency Academy Call-Ups to fill ${emptySlotsInXI} empty slot(s).`,
    );
  }
  if (injuredInXI.length > 0) {
    warningsId.push(
      `Pemain tidak bisa bermain di Starting XI: ${injuredInXI
        .map((p) => `${p.name} (Cedera ${Math.max(p.injuryDays, p.concussionProtocolDays ?? 0)} hari)`)
        .join(', ')}.`,
    );
    warningsEn.push(
      `Unavailable player in Starting XI: ${injuredInXI
        .map((p) => `${p.name} (Injured ${Math.max(p.injuryDays, p.concussionProtocolDays ?? 0)} days)`)
        .join(', ')}.`,
    );
  }
  if (suspendedInXI.length > 0) {
    warningsId.push(
      `Pemain tidak bisa bermain di Starting XI: ${suspendedInXI
        .map((p) => `${p.name} (Skorsing ${p.suspendedMatches ?? 1} laga)`)
        .join(', ')}.`,
    );
    warningsEn.push(
      `Unavailable player in Starting XI: ${suspendedInXI
        .map((p) => `${p.name} (Suspended ${p.suspendedMatches ?? 1} match)`)
        .join(', ')}.`,
    );
  }
  if (foreignInXI > quota.maxInXI) {
    warningsId.push(
      `Regulasi Kuota Asing (${quota.leagueLabel}): ${foreignInXI}/${quota.maxInXI} pemain asing di Starting XI (maks. ${quota.maxInXI}).`,
    );
    warningsEn.push(
      `Foreign Player Cap (${quota.leagueLabel}): ${foreignInXI}/${quota.maxInXI} foreign players in Starting XI (max ${quota.maxInXI}).`,
    );
  }
  if (internationalDutyInXI.length > 0) {
    warningsId.push(
      `FIFA Matchday: ${internationalDutyInXI.map((p) => p.name).join(', ')} sedang membela Timnas.`,
    );
    warningsEn.push(
      `FIFA Matchday: ${internationalDutyInXI.map((p) => p.name).join(', ')} away on international duty.`,
    );
  }
  if (u22InXI < quota.requireU22) {
    warningsId.push(
      `Regulasi Pemain Muda: Disarankan minimal ${quota.requireU22} pemain lokal U-22 di Starting XI.`,
    );
    warningsEn.push(
      `Youth Regulation: Recommended at least ${quota.requireU22} domestic U-22 starter in XI.`,
    );
  }

  return {
    foreignInXI,
    maxForeignInXI: quota.maxInXI,
    foreignRegistered,
    maxForeignRegistered: quota.maxRegistered,
    u22InXI,
    requireU22: quota.requireU22,
    emptySlotsInXI,
    suspendedInXI,
    internationalDutyInXI,
    injuredInXI,
    isValid:
      emptySlotsInXI === 0 &&
      foreignInXI <= quota.maxInXI &&
      injuredInXI.length === 0 &&
      suspendedInXI.length === 0 &&
      internationalDutyInXI.length === 0,
    warningsId,
    warningsEn,
  };
}

export function assignDefaultTraits(player: Player): PlayerTrait[] {
  if (player.traits && player.traits.length > 0) return player.traits;
  const traits: PlayerTrait[] = [];
  const a = player.attributes;
  if (player.position === 'GK') return [];

  if ((player.position === 'LW' || player.position === 'RW') && a.dribbling >= 12) {
    traits.push(a.finishing >= 11 ? 'CutsInside' : 'RunsWithBallOften');
  }
  if ((player.position === 'CM' || player.position === 'AM' || player.position === 'DM') && a.vision >= 12) {
    traits.push(a.passing >= 13 ? 'KillerThroughBalls' : 'DictatesTempo');
  }
  if (player.position === 'ST' && a.finishing >= 13) {
    traits.push(a.longShots >= 12 ? 'CurlsBall' : 'RunsWithBallOften');
  }
  if ((player.position === 'CB' || player.position === 'DM' || player.position === 'RB' || player.position === 'LB') && a.tackling >= 12) {
    traits.push('MarksTightly');
  }
  if (a.longShots >= 14 && traits.length < 2) {
    traits.push('LongRangeShots');
  }
  if ((player.position === 'CM' || player.position === 'AM') && a.offTheBall >= 13 && traits.length < 2) {
    traits.push('ArrivesLateInBox');
  }
  if (traits.length === 0) {
    traits.push(player.position === 'CB' ? 'MarksTightly' : 'DictatesTempo');
  }
  return Array.from(new Set(traits)).slice(0, 2);
}

export function assignDefaultSquadRole(player: Player, clubPlayers: Player[]): SquadRole {
  if (player.squadRole) return player.squadRole;
  const sorted = [...clubPlayers].sort((a, b) => b.ca - a.ca);
  const rank = sorted.findIndex((p) => p.id === player.id);
  if (player.age <= 20 && rank > 12) return 'Prospect';
  if (rank <= 1) return 'StarPlayer';
  if (rank <= 5) return 'ImportantPlayer';
  if (rank <= 11) return 'RegularStarter';
  if (rank <= 16) return 'SquadPlayer';
  return 'ImpactSub';
}

export function assignDefaultSetPieceTakers(
  club: Club,
  players: Record<string, Player>,
): ClubSetPieceTakers {
  const squad = Object.values(players).filter((p) => p.clubId === club.id && !p.isAcademy);
  if (squad.length === 0) {
    return {
      captainId: null,
      viceCaptainId: null,
      penaltyTakerId: null,
      freeKickTakerId: null,
      cornerLeftId: null,
      cornerRightId: null,
      cornerRoutine: 'NEAR_POST',
      cornerTargetId: null,
      kickoffRoutine: 'SHORT_BUILDUP',
    };
  }
  const byLeadership = [...squad].sort(
    (a, b) =>
      b.attributes.determination * 1.4 + b.age * 0.8 + b.ca * 0.4 -
      (a.attributes.determination * 1.4 + a.age * 0.8 + a.ca * 0.4),
  );
  const outfield = squad.filter((p) => p.position !== 'GK');
  const byPen = [...outfield].sort(
    (a, b) =>
      b.attributes.finishing + b.attributes.composure * 1.3 -
      (a.attributes.finishing + a.attributes.composure * 1.3),
  );
  const byFk = [...outfield].sort(
    (a, b) =>
      b.attributes.longShots + b.attributes.passing + b.attributes.crossing -
      (a.attributes.longShots + a.attributes.passing + a.attributes.crossing),
  );
  const byCorner = [...outfield].sort(
    (a, b) =>
      b.attributes.crossing * 1.5 + b.attributes.passing -
      (a.attributes.crossing * 1.5 + a.attributes.passing),
  );
  const byAerial = [...outfield].sort(
    (a, b) =>
      b.attributes.strength * 1.5 +
      b.attributes.positioning * 0.9 +
      b.attributes.offTheBall * 0.7 +
      (b.position === 'CB' || b.position === 'ST' ? 8 : 0) -
      (a.attributes.strength * 1.5 +
        a.attributes.positioning * 0.9 +
        a.attributes.offTheBall * 0.7 +
        (a.position === 'CB' || a.position === 'ST' ? 8 : 0)),
  );

  const byEdge = [...outfield].sort(
    (a, b) =>
      b.attributes.longShots * 1.4 + b.attributes.composure -
      (a.attributes.longShots * 1.4 + a.attributes.composure),
  );
  const byStayBack = [...outfield].sort(
    (a, b) =>
      b.attributes.pace * 1.3 + b.attributes.tackling * 1.2 + b.attributes.positioning -
      (a.attributes.pace * 1.3 + a.attributes.tackling * 1.2 + a.attributes.positioning),
  );
  const byThrow = [...outfield].sort(
    (a, b) =>
      b.attributes.strength * 1.4 + b.attributes.crossing -
      (a.attributes.strength * 1.4 + a.attributes.crossing),
  );

  const valid = (id?: string | null) => (id && players[id]?.clubId === club.id ? id : null);
  const validQueue = (arr: string[] | undefined, fallback: Player[]) => {
    const clean = (arr ?? []).filter((id) => Boolean(valid(id)));
    if (clean.length > 0) return clean.slice(0, 3);
    return fallback.slice(0, 3).map((p) => p.id);
  };

  const penQueue = validQueue(club.setPieceTakers?.penaltyPriority, byPen);
  const fkQueue = validQueue(club.setPieceTakers?.freeKickPriority, byFk);
  const clQueue = validQueue(club.setPieceTakers?.cornerLeftPriority, byCorner);
  const crQueue = validQueue(
    club.setPieceTakers?.cornerRightPriority,
    byCorner.length > 1 ? [byCorner[1], byCorner[0], ...byCorner.slice(2)] : byCorner,
  );

  return {
    captainId: valid(club.setPieceTakers?.captainId) ?? byLeadership[0]?.id ?? null,
    viceCaptainId: valid(club.setPieceTakers?.viceCaptainId) ?? byLeadership[1]?.id ?? byLeadership[0]?.id ?? null,
    penaltyTakerId: valid(club.setPieceTakers?.penaltyTakerId) ?? penQueue[0] ?? null,
    freeKickTakerId: valid(club.setPieceTakers?.freeKickTakerId) ?? fkQueue[0] ?? null,
    cornerLeftId: valid(club.setPieceTakers?.cornerLeftId) ?? clQueue[0] ?? null,
    cornerRightId: valid(club.setPieceTakers?.cornerRightId) ?? crQueue[0] ?? null,
    penaltyPriority: penQueue,
    freeKickPriority: fkQueue,
    cornerLeftPriority: clQueue,
    cornerRightPriority: crQueue,
    cornerLeftSwing: club.setPieceTakers?.cornerLeftSwing ?? 'INSWINGER',
    cornerRightSwing: club.setPieceTakers?.cornerRightSwing ?? 'INSWINGER',
    cornerRoutine: club.setPieceTakers?.cornerRoutine ?? 'NEAR_POST',
    cornerDefense: club.setPieceTakers?.cornerDefense ?? 'MAN_MARK_HYBRID',
    freeKickRoutine: club.setPieceTakers?.freeKickRoutine ?? 'CURLED_WALL',
    throwInRoutine: club.setPieceTakers?.throwInRoutine ?? 'SHORT_RECYCLE',
    cornerTargetId: valid(club.setPieceTakers?.cornerTargetId) ?? byAerial[0]?.id ?? null,
    nearPostPlayerId: valid(club.setPieceTakers?.nearPostPlayerId) ?? byAerial[1]?.id ?? byAerial[0]?.id ?? null,
    farPostPlayerId: valid(club.setPieceTakers?.farPostPlayerId) ?? byAerial[2]?.id ?? byAerial[0]?.id ?? null,
    edgeBoxPlayerId: valid(club.setPieceTakers?.edgeBoxPlayerId) ?? byEdge[0]?.id ?? null,
    shortOptionPlayerId: valid(club.setPieceTakers?.shortOptionPlayerId) ?? byEdge[1]?.id ?? byCorner[0]?.id ?? null,
    stayBackPlayerId: valid(club.setPieceTakers?.stayBackPlayerId) ?? byStayBack[0]?.id ?? null,
    counterOutletPlayerId: valid(club.setPieceTakers?.counterOutletPlayerId) ?? byStayBack[1]?.id ?? byPen[0]?.id ?? null,
    zonalSixYardPlayerIds:
      club.setPieceTakers?.zonalSixYardPlayerIds?.filter((id) => Boolean(valid(id))) ??
      byAerial.slice(0, 3).map((p) => p.id),
    longThrowTakerId: valid(club.setPieceTakers?.longThrowTakerId) ?? byThrow[0]?.id ?? null,
    kickoffRoutine: club.setPieceTakers?.kickoffRoutine ?? 'SHORT_BUILDUP',
    seasonStats: club.setPieceTakers?.seasonStats ?? {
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

export type TacticalLinkCategory = 'DEFENSIVE' | 'MIDFIELD' | 'FLANK' | 'ATTACKING';

export interface TacticalLink {
  id: string;
  fromSlot: number;
  toSlot: number;
  playerAId: string;
  playerBId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distance: number;
  score: number;
  strength: 'STRONG' | 'GOOD' | 'DEVELOPING';
  category: TacticalLinkCategory;
  factors: {
    sharedMatches: number;
    chemistryPts: number;
    avgMorale: number;
    moralePts: number;
    sameNationality: boolean;
    nationalityPts: number;
    familiarity: number;
    familiarityPts: number;
  };
  effectSummaryId: string;
  effectSummaryEn: string;
  tipId: string;
  tipEn: string;
}

export interface TacticalLinkSummary {
  links: TacticalLink[];
  strongCount: number;
  goodCount: number;
  developingCount: number;
  passAccuracyBonusPct: number;
  attackComboBonusPct: number;
  defensiveCoverBonusPct: number;
  overallSynergyScore: number;
  pairMap: Record<string, TacticalLink>;
  playerStrongLinks: Record<string, TacticalLinkCategory[]>;
}

export function getTacticalPairKey(playerAId: string, playerBId: string): string {
  return playerAId < playerBId ? `${playerAId}|${playerBId}` : `${playerBId}|${playerAId}`;
}

function classifyTacticalLinkCategory(posA: string, posB: string, x1: number, x2: number): TacticalLinkCategory {
  const pair = [posA, posB];
  const hasDef = pair.some((p) => p === 'CB' || p === 'LB' || p === 'RB');
  const hasAtt = pair.some((p) => p === 'ST' || p === 'LW' || p === 'RW' || p === 'AM');
  const hasWide = pair.some((p) => p === 'LB' || p === 'RB' || p === 'LW' || p === 'RW');
  const bothWideSide = (x1 <= 32 && x2 <= 32) || (x1 >= 68 && x2 >= 68);

  if (bothWideSide && hasWide && pair.some((p) => p === 'LW' || p === 'RW' || p === 'CM' || p === 'AM' || p === 'ST')) {
    return 'FLANK';
  }
  if (pair.every((p) => p === 'CB' || p === 'LB' || p === 'RB' || p === 'DM')) {
    return 'DEFENSIVE';
  }
  if (pair.every((p) => p === 'ST' || p === 'LW' || p === 'RW' || p === 'AM')) {
    return 'ATTACKING';
  }
  if (hasAtt && !hasDef) {
    return 'ATTACKING';
  }
  if (hasDef && pair.includes('DM')) {
    return 'DEFENSIVE';
  }
  return 'MIDFIELD';
}

function buildLinkEffectCopy(
  category: TacticalLinkCategory,
  strength: TacticalLink['strength'],
  sharedMatches: number,
  avgMorale: number,
  familiarity: number,
): { effectSummaryId: string; effectSummaryEn: string; tipId: string; tipEn: string } {
  const tierId = strength === 'STRONG' ? 'maksimal' : strength === 'GOOD' ? 'solid' : 'awal';
  const tierEn = strength === 'STRONG' ? 'peak' : strength === 'GOOD' ? 'solid' : 'early';

  const effectMap: Record<TacticalLinkCategory, { id: string; en: string }> = {
    DEFENSIVE: {
      id: `Sinergi bertahan ${tierId}: memperketat cover shadow, memblokir tembakan, dan memperluas jangkauan intersepsi antar pemain belakang.`,
      en: `${tierEn[0].toUpperCase() + tierEn.slice(1)} defensive synergy: tighter cover shadow spacing, better shot blocking, and wider lane interceptions.`,
    },
    MIDFIELD: {
      id: `Sinergi lini tengah ${tierId}: mempercepat sirkulasi umpan pendek & satu-dua, mengurangi kesalahan operan, serta memperkuat pemotongan jalur umpan.`,
      en: `${tierEn[0].toUpperCase() + tierEn.slice(1)} midfield synergy: sharper passing tempo & one-twos, lower pass scatter, and stronger passing-lane interceptions.`,
    },
    FLANK: {
      id: `Sinergi sayap ${tierId}: memperhalus kombinasi overlap & umpan terobosan sisi lapangan serta meningkatkan akurasi suplai ke kotak penalti.`,
      en: `${tierEn[0].toUpperCase() + tierEn.slice(1)} flank synergy: smoother overlap combinations, cleaner wing through-balls, and sharper delivery into the box.`,
    },
    ATTACKING: {
      id: `Sinergi serangan ${tierId}: meningkatkan prioritas umpan terobosan antar penyerang serta ketenangan penyelesaian akhir dari assist duet.`,
      en: `${tierEn[0].toUpperCase() + tierEn.slice(1)} attacking synergy: higher through-ball connection priority and calmer finishing accuracy off linked assists.`,
    },
  };

  let tipId = 'Pertahankan duet ini di Starting XI agar bonus sinergi tetap berada di level puncak.';
  let tipEn = 'Keep this pairing in your Starting XI to preserve peak matchday synergy bonuses.';

  if (strength !== 'STRONG') {
    if (sharedMatches < 10) {
      tipId = `Mainkan keduanya bersama lebih sering (saat ini rata-rata ${sharedMatches.toFixed(0)} laga) untuk mendorong garis menuju Duet Kuat.`;
      tipEn = `Start both players together more often (currently avg ${sharedMatches.toFixed(0)} matches) to push this link to Strong.`;
    } else if (avgMorale < 75) {
      tipId = `Naikkan moral kedua pemain (saat ini ${Math.round(avgMorale)}%) lewat Team Talk atau pujian agar sinergi meningkat.`;
      tipEn = `Raise both players' morale (currently ${Math.round(avgMorale)}%) via Team Talks or praise to boost link strength.`;
    } else if (familiarity < 80) {
      tipId = `Tingkatkan familiaritas taktik (saat ini ${familiarity}%) melalui sesi latihan taktik untuk memperkuat koneksi.`;
      tipEn = `Improve tactical familiarity (currently ${familiarity}%) via tactical training sessions to strengthen this partnership.`;
    } else {
      tipId = 'Tambahkan beberapa laga bersama lagi dan jaga konsistensi formasi untuk mencapai tier Duet Kuat.';
      tipEn = 'A few more matches together in this formation will upgrade this partnership to Strong.';
    }
  }

  return {
    effectSummaryId: effectMap[category].id,
    effectSummaryEn: effectMap[category].en,
    tipId,
    tipEn,
  };
}

export function computeTacticalLinksFromTactics(
  tactics: TacticsConfig,
  players: Record<string, Player>,
): TacticalLink[] {
  const slots = tactics.slots.filter((s) => s.position !== 'GK' && s.playerId);
  const candidates: Array<{ link: TacticalLink; priority: number }> = [];

  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      const distVal = Math.hypot(a.x - b.x, a.y - b.y);
      if (distVal > 34) continue;
      const pA = a.playerId ? players[a.playerId] : null;
      const pB = b.playerId ? players[b.playerId] : null;
      if (!pA || !pB) continue;

      const sharedMatches = ((pA.chemistryMatches ?? 4) + (pB.chemistryMatches ?? 4)) / 2;
      const avgMorale = (pA.morale + pB.morale) / 2;
      const sameNationality = pA.nationality === pB.nationality;
      const familiarity = tactics.familiarity ?? 70;

      const chemistryPts = Math.min(44, Math.round(sharedMatches * 4));
      const moralePts = Math.round(avgMorale * 0.45);
      const nationalityPts = sameNationality ? 12 : 0;
      const familiarityPts = Math.round(familiarity * 0.25);

      const rawScore = sharedMatches * 4 + avgMorale * 0.55 + nationalityPts + familiarity * 0.25;
      const score = clamp(Math.round(rawScore), 25, 100);
      const strength: TacticalLink['strength'] =
        score >= 82 ? 'STRONG' : score >= 68 ? 'GOOD' : 'DEVELOPING';
      const category = classifyTacticalLinkCategory(a.position, b.position, a.x, b.x);
      const copy = buildLinkEffectCopy(category, strength, sharedMatches, avgMorale, familiarity);

      const link: TacticalLink = {
        id: getTacticalPairKey(pA.id, pB.id),
        fromSlot: a.slotIndex,
        toSlot: b.slotIndex,
        playerAId: pA.id,
        playerBId: pB.id,
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        distance: Math.round(distVal),
        score,
        strength,
        category,
        factors: {
          sharedMatches: Number(sharedMatches.toFixed(1)),
          chemistryPts,
          avgMorale: Math.round(avgMorale),
          moralePts,
          sameNationality,
          nationalityPts,
          familiarity,
          familiarityPts,
        },
        ...copy,
      };

      // Balance synergy score + spatial proximity so key partnerships across all lines appear
      const priority = score - distVal * 0.45;
      candidates.push({ link, priority });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);

  // Pick up to 7 links while ensuring no single player hogs more than 3 visual lines
  const chosen: TacticalLink[] = [];
  const slotDegree: Record<number, number> = {};
  for (const item of candidates) {
    if (chosen.length >= 7) break;
    const degA = slotDegree[item.link.fromSlot] ?? 0;
    const degB = slotDegree[item.link.toSlot] ?? 0;
    if (degA >= 3 || degB >= 3) continue;
    chosen.push(item.link);
    slotDegree[item.link.fromSlot] = degA + 1;
    slotDegree[item.link.toSlot] = degB + 1;
  }

  return chosen;
}

export function computeTacticalLinks(club: Club, players: Record<string, Player>): TacticalLink[] {
  return computeTacticalLinksFromTactics(club.tactics, players);
}

export function computeTacticalLinkSummaryFromTactics(
  tactics: TacticsConfig,
  players: Record<string, Player>,
): TacticalLinkSummary {
  const links = computeTacticalLinksFromTactics(tactics, players);
  let strongCount = 0;
  let goodCount = 0;
  let developingCount = 0;

  let passAcc = 0;
  let attackCombo = 0;
  let defCover = 0;

  const pairMap: Record<string, TacticalLink> = {};
  const playerStrongLinks: Record<string, TacticalLinkCategory[]> = {};

  for (const lnk of links) {
    pairMap[lnk.id] = lnk;
    const tierWeight = lnk.strength === 'STRONG' ? 1.0 : lnk.strength === 'GOOD' ? 0.62 : 0.25;
    if (lnk.strength === 'STRONG') strongCount++;
    else if (lnk.strength === 'GOOD') goodCount++;
    else developingCount++;

    // Every tactical partnership improves passing circulation; specialized zones amplify attack or defense
    passAcc += (lnk.category === 'MIDFIELD' ? 1.45 : 1.05) * tierWeight;
    if (lnk.category === 'ATTACKING') {
      attackCombo += 2.25 * tierWeight;
    } else if (lnk.category === 'FLANK') {
      attackCombo += 1.65 * tierWeight;
      defCover += 0.7 * tierWeight;
    } else if (lnk.category === 'MIDFIELD') {
      attackCombo += 0.85 * tierWeight;
      defCover += 0.95 * tierWeight;
    } else if (lnk.category === 'DEFENSIVE') {
      defCover += 2.3 * tierWeight;
    }

    if (lnk.strength !== 'DEVELOPING') {
      if (!playerStrongLinks[lnk.playerAId]) playerStrongLinks[lnk.playerAId] = [];
      if (!playerStrongLinks[lnk.playerBId]) playerStrongLinks[lnk.playerBId] = [];
      playerStrongLinks[lnk.playerAId].push(lnk.category);
      playerStrongLinks[lnk.playerBId].push(lnk.category);
    }
  }

  const passAccuracyBonusPct = Number(clamp(passAcc, 0, 7.5).toFixed(1));
  const attackComboBonusPct = Number(clamp(attackCombo, 0, 7.0).toFixed(1));
  const defensiveCoverBonusPct = Number(clamp(defCover, 0, 7.0).toFixed(1));
  const overallSynergyScore =
    links.length > 0
      ? clamp(
          Math.round(
            links.reduce((s, l) => s + l.score, 0) / links.length +
              Math.min(10, strongCount * 2.5 + goodCount * 1.1),
          ),
          25,
          100,
        )
      : 0;

  return {
    links,
    strongCount,
    goodCount,
    developingCount,
    passAccuracyBonusPct,
    attackComboBonusPct,
    defensiveCoverBonusPct,
    overallSynergyScore,
    pairMap,
    playerStrongLinks,
  };
}

export function computeTacticalLinkSummary(
  club: Club,
  players: Record<string, Player>,
): TacticalLinkSummary {
  return computeTacticalLinkSummaryFromTactics(club.tactics, players);
}

// ============================================================================
// 4. DYNAMICS, PLAYER TALKS & TEAM TALKS ENGINE
// ============================================================================

export function computeClubDynamics(
  club: Club,
  players: Record<string, Player>,
  prev?: ClubDynamicsState,
): ClubDynamicsState {
  const squad = Object.values(players).filter((p) => p.clubId === club.id && !p.isAcademy);
  if (squad.length === 0) {
    return { atmosphere: 75, cohesion: 72, managerSupport: 75, teamLeaderIds: [], influentialIds: [] };
  }
  const avgMorale = squad.reduce((s, p) => s + p.morale, 0) / squad.length;
  const avgTrust = squad.reduce((s, p) => s + (p.managerTrust ?? 72), 0) / squad.length;
  const avgChem = squad.reduce((s, p) => s + Math.min(20, p.chemistryMatches ?? 6), 0) / squad.length;

  const byInfluence = [...squad].sort((a, b) => {
    const capA = club.setPieceTakers?.captainId === a.id ? 25 : club.setPieceTakers?.viceCaptainId === a.id ? 14 : 0;
    const capB = club.setPieceTakers?.captainId === b.id ? 25 : club.setPieceTakers?.viceCaptainId === b.id ? 14 : 0;
    const scoreA = capA + a.ca * 0.55 + a.age * 0.9 + a.attributes.determination * 1.1;
    const scoreB = capB + b.ca * 0.55 + b.age * 0.9 + b.attributes.determination * 1.1;
    return scoreB - scoreA;
  });

  const atmosphere = clamp(Math.round(avgMorale * 0.85 + club.boardConfidence * 0.15), 20, 99);
  const cohesion = clamp(Math.round(club.tactics.familiarity * 0.55 + avgChem * 2.1 + 10), 25, 99);
  const managerSupport = clamp(Math.round(avgTrust * 0.72 + club.boardConfidence * 0.28), 20, 99);

  return {
    atmosphere,
    cohesion,
    managerSupport,
    teamLeaderIds: byInfluence.slice(0, 3).map((p) => p.id),
    influentialIds: byInfluence.slice(3, 8).map((p) => p.id),
    lastMeetingDate: prev?.lastMeetingDate,
  };
}

export function evaluatePlayerTalk(
  player: Player,
  topic: PlayerTalkTopic,
  tone: InteractionTone,
  lang: Language,
): { moraleDelta: number; trustDelta: number; responseText: string; positive: boolean } {
  const highDet = player.attributes.determination >= 13;
  const avgRating =
    player.seasonStats.ratingCount > 0
      ? player.seasonStats.ratingSum / player.seasonStats.ratingCount
      : 6.8;

  let moraleDelta = 4;
  let trustDelta = 3;
  let positive = true;
  let resId = 'Terima kasih Coach, saya akan terus bekerja keras untuk tim.';
  let resEn = 'Thank you Boss, I will keep giving everything for the squad.';

  if (topic === 'PRAISE_FORM') {
    if (avgRating >= 6.9 || player.seasonStats.ratingCount === 0) {
      moraleDelta = tone === 'Passionate' ? 8 : 6;
      trustDelta = 5;
      resId = 'Senang sekali kerja keras saya dihargai, Coach! Saya makin termotivasi menghadapi laga berikutnya.';
      resEn = 'Really glad my hard work is appreciated, Boss! I feel fired up for the next fixture.';
    } else {
      moraleDelta = 2;
      trustDelta = 1;
      resId = 'Terima kasih Coach, walau saya merasa masih bisa tampil lebih tajam lagi.';
      resEn = 'Thanks Boss, though I feel I still have another gear to reach.';
    }
  } else if (topic === 'CRITICIZE_FORM') {
    if (highDet || tone === 'Calm' || tone === 'Assertive') {
      moraleDelta = highDet ? 3 : -2;
      trustDelta = highDet ? 4 : 1;
      resId = 'Saya terima kritik itu, Coach. Saya janji akan memperbaiki performa di latihan dan laga depan.';
      resEn = 'Fair criticism, Boss. I promise to respond on the training pitch and next match.';
    } else {
      positive = false;
      moraleDelta = -8;
      trustDelta = -6;
      resId = 'Saya rasa itu terlalu keras, Coach. Saya sudah berusaha maksimal di lapangan.';
      resEn = 'I think that is way too harsh, Boss. I have been giving my best out there.';
    }
  } else if (topic === 'PRAISE_TRAINING') {
    moraleDelta = 6;
    trustDelta = 4;
    resId = 'Program latihan pekan ini sangat cocok dengan gaya saya, Coach. Siap kapan saja dimainkan!';
    resEn = 'This week’s training program suits my game really well, Boss. Ready whenever called upon!';
  } else if (topic === 'DISCUSS_PLAYTIME') {
    moraleDelta = tone === 'Assertive' ? 5 : 4;
    trustDelta = 4;
    resId = 'Saya menghargai keterbukaan Coach soal peran saya di skuad. Saya akan membuktikan kualitas saya.';
    resEn = 'I appreciate your honesty about my role in the squad, Boss. I will prove my worth.';
  } else if (topic === 'DISCUSS_TRANSFER') {
    if (tone === 'Passionate' || tone === 'Calm') {
      moraleDelta = 5;
      trustDelta = 5;
      resId = 'Fokus saya tetap 100% di klub ini, Coach. Mari kita raih target musim ini bersama.';
      resEn = 'My focus remains 100% on this club, Boss. Let’s achieve our targets together.';
    } else {
      positive = false;
      moraleDelta = -4;
      trustDelta = -2;
      resId = 'Baik Coach, tapi saya juga harus memikirkan masa depan karier saya jika tawaran besar datang.';
      resEn = 'Understood Boss, though I also have to think about my career if a major club comes calling.';
    }
  } else if (topic === 'WARN_CONDUCT') {
    if (tone === 'Assertive' || highDet) {
      moraleDelta = 1;
      trustDelta = 3;
      resId = 'Siap Coach, saya akan lebih disiplin menjaga emosi dan menghindari kartu tidak perlu.';
      resEn = 'Understood Boss, I will stay more disciplined and avoid needless bookings.';
    } else {
      positive = false;
      moraleDelta = -6;
      trustDelta = -4;
      resId = 'Saya hanya bermain penuh determinasi, Coach. Tidak perlu berlebihan.';
      resEn = 'I was only playing with passion, Boss. No need to make a scene.';
    }
  }

  return {
    moraleDelta,
    trustDelta,
    positive,
    responseText: lang === 'id' ? resId : resEn,
  };
}

export interface TeamTalkChoice {
  id: string;
  tone: InteractionTone;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  moraleDelta: number;
  focusDelta: number;
}

export function getTeamTalkChoices(
  phase: 'PRE_MATCH' | 'HALF_TIME',
  scoreDiff: number, // positive = leading, 0 = draw, negative = trailing
): TeamTalkChoice[] {
  if (phase === 'PRE_MATCH') {
    return [
      {
        id: 'pre_believe',
        tone: 'Passionate',
        labelId: 'Bakar Semangat: "Tunjukkan Siapa Kita!"',
        labelEn: 'Fire Them Up: "Go Out & Show Our Quality!"',
        descId: 'Dorong agresivitas & moral tinggi sejak menit pertama.',
        descEn: 'Boosts aggression and starting morale from kickoff.',
        moraleDelta: 6,
        focusDelta: 4,
      },
      {
        id: 'pre_tactical',
        tone: 'Calm',
        labelId: 'Tenang & Disiplin: "Ikuti Rencana Taktik"',
        labelEn: 'Calm Focus: "Stick To The Tactical Plan"',
        descId: 'Menjaga ketenangan umpan & fokus garis pertahanan.',
        descEn: 'Raises passing composure and defensive concentration.',
        moraleDelta: 3,
        focusDelta: 7,
      },
      {
        id: 'pre_expect',
        tone: 'Assertive',
        labelId: 'Tuntut Kemenangan: "Hanya 3 Poin Hari Ini"',
        labelEn: 'Demand Victory: "Nothing Less Than 3 Points"',
        descId: 'Efektif untuk skuad bereputasi tinggi & determinasi kuat.',
        descEn: 'Highly effective for determined, high-reputation squads.',
        moraleDelta: 5,
        focusDelta: 6,
      },
      {
        id: 'pre_nopressure',
        tone: 'Cautious',
        labelId: 'Lepas Beban: "Main Lepas Tanpa Tekanan"',
        labelEn: 'No Pressure: "Enjoy Your Football Today"',
        descId: 'Cocok saat menghadapi lawan tangguh agar tidak gugup.',
        descEn: 'Removes nerves against stronger opponents.',
        moraleDelta: 5,
        focusDelta: 3,
      },
    ];
  }

  if (scoreDiff > 0) {
    return [
      {
        id: 'ht_keepgoing',
        tone: 'Calm',
        labelId: 'Puji & Ingatkan: "Bagus, Jangan Lengah!"',
        labelEn: 'Praise & Warn: "Great Half, Stay Sharp!"',
        descId: 'Mencegah rasa puas diri di babak kedua.',
        descEn: 'Prevents second-half complacency.',
        moraleDelta: 5,
        focusDelta: 6,
      },
      {
        id: 'ht_killgame',
        tone: 'Passionate',
        labelId: 'Tuntaskan Laga: "Tambah Gol Lagi!"',
        labelEn: 'Finish Them: "Push For More Goals!"',
        descId: 'Meningkatkan naluri menyerang & transisi cepat.',
        descEn: 'Boosts attacking urgency and transitions.',
        moraleDelta: 6,
        focusDelta: 4,
      },
      {
        id: 'ht_protect',
        tone: 'Cautious',
        labelId: 'Kontrol Tempo: "Jaga Keunggulan Rapi"',
        labelEn: 'Control Tempo: "Keep It Tight At The Back"',
        descId: 'Fokus disiplin bertahan & hemat stamina.',
        descEn: 'Reinforces defensive shape and stamina discipline.',
        moraleDelta: 3,
        focusDelta: 7,
      },
    ];
  }

  if (scoreDiff < 0) {
    return [
      {
        id: 'ht_hairdryer',
        tone: 'Assertive',
        labelId: 'Tegas: "Ini Tidak Cukup Bagus, Bangkit!"',
        labelEn: 'Assertive: "Not Good Enough — Show Me Character!"',
        descId: 'Memicu reaksi keras pemain berdeterminasi tinggi.',
        descEn: 'Sparks strong fightback in determined players.',
        moraleDelta: 4,
        focusDelta: 8,
      },
      {
        id: 'ht_encourage',
        tone: 'Passionate',
        labelId: 'Dukungan Penuh: "Kita Bisa Balikkan Keadaan!"',
        labelEn: 'Encourage: "We Can Still Turn This Around!"',
        descId: 'Menaikkan kepercayaan diri tim tanpa menekan mental.',
        descEn: 'Lifts confidence without overwhelming nervous players.',
        moraleDelta: 7,
        focusDelta: 5,
      },
      {
        id: 'ht_calm_adjust',
        tone: 'Calm',
        labelId: 'Evaluasi Tenang: "Perbaiki Umpan & Ruang"',
        labelEn: 'Calm Review: "Fix Our Spacing & Passing"',
        descId: 'Meningkatkan akurasi dan ketenangan di babak kedua.',
        descEn: 'Stabilizes composure and tactical structure.',
        moraleDelta: 4,
        focusDelta: 6,
      },
    ];
  }

  return [
    {
      id: 'ht_push_win',
      tone: 'Passionate',
      labelId: 'Dorong Menang: "Laga Ini Milik Kita!"',
      labelEn: 'Push For Win: "Go Out And Win This Match!"',
      descId: 'Memompa motivasi untuk memecah kebuntuan.',
      descEn: 'Lifts motivation to break the deadlock.',
      moraleDelta: 6,
      focusDelta: 5,
    },
    {
      id: 'ht_patient',
      tone: 'Calm',
      labelId: 'Sabar & Fokus: "Peluang Pasti Datang"',
      labelEn: 'Stay Patient: "Chances Will Come"',
      descId: 'Menjaga fokus penuh & minim kesalahan.',
      descEn: 'Maintains high concentration and reduces errors.',
      moraleDelta: 4,
      focusDelta: 7,
    },
    {
      id: 'ht_demand_more',
      tone: 'Assertive',
      labelId: 'Tuntut Intensitas: "Naikkan Tempo!"',
      labelEn: 'Demand More: "Step Up The Intensity!"',
      descId: 'Memacu pressing dan kerja keras lini tengah.',
      descEn: 'Drives higher pressing and midfield work rate.',
      moraleDelta: 4,
      focusDelta: 6,
    },
  ];
}

// ============================================================================
// 5. DYNAMIC LEAGUE NEWS & PRESS CONFERENCE GENERATOR
// ============================================================================

export function generateOpeningNews(career: CareerState): NewsArticle[] {
  return generateOpening2026News(career);
}

export function generateMatchdayDynamicNews(
  career: CareerState,
  userMatch?: MatchRecord,
): NewsArticle[] {
  return generateReactiveMatchdayNews(career, userMatch);
}

export function generatePressConference(
  career: CareerState,
  context: PressContext,
  relatedClubId?: string,
  relatedPlayerId?: string,
  matchRecord?: MatchRecord,
): PressConferenceSession {
  return buildDynamicPressConference(career, context, {
    relatedClubId,
    relatedPlayerId,
    matchRecord,
  });
}

// ============================================================================
// 6. ASIAN LEAGUES LIGHTWEIGHT STANDINGS & INCOMING AI OFFERS + DEADLINE DAY
// ============================================================================

export function buildInitialAsianStandings(clubs: Record<string, Club>): Record<AsianLeagueId, StandingEntry[]> {
  const result = {} as Record<AsianLeagueId, StandingEntry[]>;
  for (const leagueId of ASIAN_LEAGUE_ORDER) {
    result[leagueId] = Object.values(clubs)
      .filter((c) => c.region === 'ASIA' && c.asianLeagueId === leagueId)
      .sort((a, b) => b.reputation - a.reputation)
      .map((c) => ({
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
  return result;
}

export function simulateAsianMatchweek(career: CareerState): void {
  if (!career.asianStandings) {
    career.asianStandings = buildInitialAsianStandings(career.clubs);
  }
  const playersByClub = new Map<string, Player[]>();
  Object.values(career.players).forEach((p) => {
    if (!p.clubId || p.isAcademy || p.injuryDays > 0) return;
    const arr = playersByClub.get(p.clubId);
    if (arr) arr.push(p);
    else playersByClub.set(p.clubId, [p]);
  });

  for (const leagueId of ASIAN_LEAGUE_ORDER) {
    const table = career.asianStandings[leagueId];
    if (!table || table.length < 2) continue;
    const shuffled = [...table].sort(() => Math.random() - 0.5);
    const leagueWeekPerfs: WeekPerformanceInput[] = [];
    const approxWeek = Math.max(1, (table[0]?.played ?? 0) + 1);

    for (let i = 0; i < shuffled.length - 1; i += 2) {
      const h = shuffled[i];
      const a = shuffled[i + 1];
      const hc = career.clubs[h.clubId];
      const ac = career.clubs[a.clubId];
      if (!hc || !ac) continue;
      const diff = (hc.reputation - ac.reputation) / 25;
      const hg = clamp(Math.round(Math.random() * 2.4 + Math.max(0, diff * 0.7)), 0, 5);
      const ag = clamp(Math.round(Math.random() * 2.1 + Math.max(0, -diff * 0.7)), 0, 5);
      h.played++;
      a.played++;
      h.gf += hg;
      h.ga += ag;
      a.gf += ag;
      a.ga += hg;
      if (hg > ag) {
        h.won++;
        h.points += 3;
        h.form = [...h.form.slice(-4), 'W'];
        a.lost++;
        a.form = [...a.form.slice(-4), 'L'];
      } else if (ag > hg) {
        a.won++;
        a.points += 3;
        a.form = [...a.form.slice(-4), 'W'];
        h.lost++;
        h.form = [...h.form.slice(-4), 'L'];
      } else {
        h.drawn++;
        a.drawn++;
        h.points++;
        a.points++;
        h.form = [...h.form.slice(-4), 'D'];
        a.form = [...a.form.slice(-4), 'D'];
      }

      // Generate authentic match stats, scorers, ratings & awards trackers for Asian clubs
      const homeXI = [...(playersByClub.get(hc.id) ?? [])].sort((x, y) => y.ca - x.ca).slice(0, 11);
      const awayXI = [...(playersByClub.get(ac.id) ?? [])].sort((x, y) => y.ca - x.ca).slice(0, 11);
      const scorers: Array<{ playerId: string; assistId?: string }> = [];
      const participants: Array<{ playerId: string; rating: number; cleanSheet: boolean }> = [];

      const assignSide = (xi: Player[], goals: number, conceded: number, won: boolean, lost: boolean) => {
        if (xi.length === 0) return;
        const attackers = xi.filter((p) => p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'AM');
        const creators = xi.filter((p) => p.position !== 'GK');
        const gCount = new Map<string, number>();
        const aCount = new Map<string, number>();

        for (let g = 0; g < goals; g++) {
          const pool = attackers.length > 0 && Math.random() < 0.78 ? attackers : creators;
          const scorer = pool[Math.floor(Math.random() * pool.length)];
          if (!scorer) continue;
          scorer.seasonStats.goals += 1;
          gCount.set(scorer.id, (gCount.get(scorer.id) ?? 0) + 1);
          const assistPool = creators.filter((p) => p.id !== scorer.id);
          const assister = assistPool.length > 0 && Math.random() < 0.72
            ? assistPool[Math.floor(Math.random() * assistPool.length)]
            : undefined;
          if (assister) {
            assister.seasonStats.assists += 1;
            aCount.set(assister.id, (aCount.get(assister.id) ?? 0) + 1);
          }
          scorers.push({ playerId: scorer.id, assistId: assister?.id });
        }

        for (const p of xi) {
          const pg = gCount.get(p.id) ?? 0;
          const pa = aCount.get(p.id) ?? 0;
          const isDef = p.position === 'GK' || p.position === 'CB' || p.position === 'LB' || p.position === 'RB';
          const cs = conceded === 0 && isDef;
          const base = 6.3 + (won ? 0.45 : lost ? -0.35 : 0.05) + (Math.random() - 0.4) * 0.9;
          const rating = Number(
            clamp(base + pg * 0.85 + pa * 0.45 + (cs ? 0.4 : 0), 5.4, 9.6).toFixed(1),
          );
          p.seasonStats.apps += 1;
          p.seasonStats.ratingSum = Number((p.seasonStats.ratingSum + rating).toFixed(2));
          p.seasonStats.ratingCount += 1;
          if (cs && (p.position === 'GK' || p.position === 'CB')) {
            p.seasonStats.cleanSheets += 1;
          }
          participants.push({ playerId: p.id, rating, cleanSheet: cs });
        }
      };

      assignSide(homeXI, hg, ag, hg > ag, hg < ag);
      assignSide(awayXI, ag, hg, ag > hg, ag < hg);

      if (participants.length > 0) {
        const perfs = recordBackgroundMatchForAwards(
          career,
          leagueId,
          approxWeek,
          career.currentDate,
          hc.id,
          ac.id,
          hg,
          ag,
          participants,
          scorers,
        );
        leagueWeekPerfs.push(...perfs);
      }
    }

    if (leagueWeekPerfs.length > 0) {
      finalizeWeeklyPotwForLeague(career, leagueId, approxWeek, career.currentDate, leagueWeekPerfs);
    }
    table.sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
  }
}

export function generateIncomingAIOffer(career: CareerState): IncomingTransferOffer | null {
  if (!career?.transferWindowOpen) return null;
  const userClub = career.clubs?.[career.userClubId];
  if (!userClub) return null;
  const existingPending = (career.incomingOffers ?? []).filter((o) => o && o.status === 'PENDING');
  if (existingPending.length >= 3) return null;

  const playersByClub = indexPlayersByClub(career.players ?? {});
  const userClubPlayers = playersByClub.get(userClub.id) ?? [];
  const userAvgCa = getUserClubAvgCa(career);
  const userLevel = getClubPrestigeLevel(userClub);
  const userXiIds = new Set(
    (userClub.tactics?.slots ?? [])
      .map((s) => s.playerId)
      .filter((id): id is string => Boolean(id)),
  );

  const candidates = userClubPlayers.filter(
    (p) =>
      p &&
      !p.isAcademy &&
      !isPlayerTransferOrLoanLocked(p, career) &&
      !existingPending.some((o) => o.playerId === p.id) &&
      (p.transferListed || p.loanListed || p.ca >= userAvgCa + 1 || (p.age >= 17 && p.age <= 21)),
  );
  if (candidates.length === 0) return null;

  const shuffledCandidates = [...candidates].sort(() => Math.random() - 0.5).slice(0, 5);
  const allOtherClubs = Object.values(career.clubs ?? {}).filter((c) => c && c.id !== userClub.id);
  if (allOtherClubs.length === 0) return null;

  let selectedTarget: Player | null = null;
  let selectedBuyer: Club | null = null;
  let selectedIsLoan = false;
  let selectedReasonId = '';
  let selectedReasonEn = '';

  const maxClubsToScan = 64;
  const clubStride = Math.max(1, Math.floor(allOtherClubs.length / maxClubsToScan));
  const needsCache = new Map<string, ReturnType<typeof analyzeClubSquadNeeds>>();

  for (const target of shuffledCandidates) {
    const isYoungProspect = target.age >= 17 && target.age <= 21 && !userXiIds.has(target.id);
    const scoredBuyers: Array<{
      item: { club: Club; isLoan: boolean; reasonId: string; reasonEn: string };
      score: number;
    }> = [];
    const offset = Math.floor(Math.random() * clubStride);
    let scanned = 0;

    for (let idx = offset; idx < allOtherClubs.length && scanned < maxClubsToScan; idx += clubStride) {
      scanned++;
      const club = allOtherClubs[idx];
      if (!club) continue;

      const buyerLevel = getClubPrestigeLevel(club);
      // Lower-tier AI clubs submit Loan offers for 17-21 prospects instead of unrealistic permanent bids for stars
      const isLowerTierBuyer = buyerLevel < userLevel;
      let isLoan = false;
      if (target.loanListed) {
        isLoan = isLowerTierBuyer ? true : Math.random() < 0.7;
      } else if (isLowerTierBuyer) {
        if (isYoungProspect && target.age >= 17 && target.age <= 21) {
          isLoan = true;
        } else if (!target.transferListed) {
          continue; // Never submit unrealistic permanent bids from lower-tier clubs for unlisted stars
        }
      }

      const marketVal = Math.max(50_000_000, target.marketValue ?? 50_000_000);
      const isShortOrListed = Boolean(target.transferListed) || (target.contractYears ?? 2) <= 1;
      const minExpectedFee = isLoan
        ? Math.round(marketVal * 0.1)
        : Math.round(marketVal * (isShortOrListed ? 0.65 : 0.95));

      if ((club.finances?.transferBudget ?? 0) < minExpectedFee) continue;

      let buyerNeeds = needsCache.get(club.id);
      if (!buyerNeeds) {
        const clubSenior = (playersByClub.get(club.id) ?? []).filter((pl) => pl && !pl.isAcademy);
        buyerNeeds = analyzeClubSquadNeeds(club, career.players, clubSenior);
        needsCache.set(club.id, buyerNeeds);
      }

      // Verify wage budget headroom
      const expectedWage = isLoan
        ? Math.round(calculateClubAwareWeeklyWage(target.ca, club) * 0.55)
        : calculateClubAwareWeeklyWage(target.ca, club);
      if (!hasWageBudgetHeadroom(club, expectedWage, buyerNeeds)) continue;

      if (!isRealisticAITransferTarget(club, target, career, buyerNeeds, { isLoan })) {
        continue;
      }

      const posCat = getTransferPosCategory(target.position);
      const bucket = getSquadPositionBucket(target.position);
      const bucketStat = buyerNeeds.byBucket[bucket];
      const hasDepthGap =
        bucketStat.deficit > 0 ||
        buyerNeeds.byCategory[posCat].deficit > 0 ||
        (target.position === 'RB' && (buyerNeeds.rbHealthyCount ?? 2) < 2) ||
        (target.position === 'LB' && (buyerNeeds.lbHealthyCount ?? 2) < 2);
      const hasLongTermInjury = (bucketStat.longTermInjuredCount ?? 0) > 0;
      const philFit = getPhilosophyRoleFitScore(club, target);
      const isClearUpgrade =
        target.ca >= Math.min(bucketStat.weakestStarterCa, buyerNeeds.byCategory[posCat].weakestStarterCa) + (philFit >= 6 ? 1 : 2);

      // Strict logical trigger: AI clubs only bid if lacking depth, covering a >=30d injury, or clear OVR/philosophy upgrade
      if (!hasDepthGap && !hasLongTermInjury && !isClearUpgrade && !target.transferListed && !(isLoan && target.loanListed)) {
        continue;
      }

      const reasonId = hasLongTermInjury
        ? `menggantikan pemain ${target.position} yang cedera jangka panjang`
        : hasDepthGap
        ? `menambal kekurangan kedalaman posisi ${target.position}`
        : isLoan && isYoungProspect
        ? `memberi menit bermain tim utama untuk prospek U-${target.age}`
        : `upgrade langsung untuk gaya main ${club.headCoach?.tacticalStyle ?? 'pelatih mereka'}`;
      const reasonEn = hasLongTermInjury
        ? `covering a long-term injury at ${target.position}`
        : hasDepthGap
        ? `addressing a positional depth gap at ${target.position}`
        : isLoan && isYoungProspect
        ? `offering first-team minutes to a ${target.age}-year-old prospect`
        : `a clear tactical upgrade for their ${club.headCoach?.tacticalStyle ?? 'managerial'} system`;

      scoredBuyers.push({
        item: { club, isLoan, reasonId, reasonEn },
        score: scoreAITransferTarget(club, target, career, buyerNeeds) + (hasLongTermInjury ? 14 : 0),
      });
    }

    const picked = pickWeightedTransferCandidate(scoredBuyers, 8);
    if (picked) {
      selectedTarget = target;
      selectedBuyer = picked.club;
      selectedIsLoan = picked.isLoan;
      selectedReasonId = picked.reasonId;
      selectedReasonEn = picked.reasonEn;
      break;
    }
  }

  if (!selectedTarget || !selectedBuyer) return null;

  const target = selectedTarget;
  const buyer = selectedBuyer;
  const isLoan = selectedIsLoan;
  const marketVal = Math.max(50_000_000, target.marketValue ?? 50_000_000);
  const isDiscountContext = Boolean(target.transferListed) || (target.contractYears ?? 2) <= 1;
  const isUnlistedStarter =
    !isDiscountContext &&
    (userXiIds.has(target.id) || target.squadRole === 'StarPlayer' || target.squadRole === 'ImportantPlayer' || target.squadRole === 'RegularStarter');

  // Unlisted starters (>24m contract): 95%-125% of market value; Listed or <=12m contract: 65%-90%
  const permMult = isDiscountContext
    ? 0.65 + Math.random() * 0.25
    : isUnlistedStarter
    ? 0.95 + Math.random() * 0.30
    : 0.88 + Math.random() * 0.24;

  const rawTotalFee = isLoan
    ? Math.max(25_000_000, Math.round((marketVal * (0.10 + Math.random() * 0.08)) / 25_000_000) * 25_000_000)
    : Math.max(100_000_000, Math.round((marketVal * permMult) / 25_000_000) * 25_000_000);

  // Strictly cap total bid to what the buying AI club genuinely has in transferBudget
  const maxAffordable = Math.max(
    isLoan ? 25_000_000 : 100_000_000,
    Math.floor((buyer.finances?.transferBudget ?? rawTotalFee) / 25_000_000) * 25_000_000,
  );
  const totalFee = Math.min(rawTotalFee, maxAffordable);
  const feeUpfront = isLoan ? totalFee : Math.round((totalFee * 0.72) / 25_000_000) * 25_000_000;
  const installments = isLoan ? 0 : Math.max(0, totalFee - feeUpfront);
  const sellOnPct = isLoan ? 0 : [10, 15][Math.floor(Math.random() * 2)];
  const leagueTag =
    buyer.region === 'ASIA' && buyer.asianLeagueId
      ? ASIAN_LEAGUE_LABELS[buyer.asianLeagueId].short
      : TIER_LABELS[buyer.tier].short;

  const dofVal = evaluateDofIncomingBidValuation(totalFee, marketVal, isLoan);

  // Mark club interest on player (Wnt cue)
  target.interestedClubIds = Array.from(new Set([...(target.interestedClubIds ?? []), buyer.id])).slice(0, 3);

  return {
    id: `in_offer_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    date: career.currentDate,
    expiresDate: addDaysISO(career.currentDate, 5),
    playerId: target.id,
    buyingClubId: buyer.id,
    dealType: isLoan ? 'LOAN' : 'PERMANENT',
    feeUpfront,
    installments,
    sellOnPct,
    status: 'PENDING',
    noteId: `${buyer.name} (${leagueTag}) mengajukan penawaran resmi ${isLoan ? 'pinjaman' : 'permanen'} untuk ${target.name} — ${selectedReasonId}.`,
    noteEn: `${buyer.name} (${leagueTag}) submitted an official ${isLoan ? 'loan' : 'permanent'} bid for ${target.name} — ${selectedReasonEn}.`,
    dofValuationVerdict: dofVal.verdict,
    dofValuationNoteId: dofVal.noteId,
    dofValuationNoteEn: dofVal.noteEn,
    buyerReasonId: selectedReasonId,
    buyerReasonEn: selectedReasonEn,
  };
}

export function advanceDeadlineDayHour(
  career: CareerState,
  stepHours: 1 | 2 = 2,
): {
  headlineId: string;
  headlineEn: string;
  newOffer?: IncomingTransferOffer | null;
} {
  const nextHour = Math.min(24, (career.deadlineDayHour ?? 10) + stepHours);
  career.deadlineDayHour = nextHour;

  // Enforce idempotent loan tracking across every +1/+2 hour Deadline Day step
  if (career.activeLoans && career.activeLoans.length > 0) {
    career.activeLoans = deduplicateActiveLoans(career.activeLoans, career.players);
  }

  if (nextHour >= 24) {
    career.deadlineDayActive = false;
    career.transferWindowOpen = false;
    career.deadlineDayOffers = [];
    return {
      headlineId: 'Bursa Transfer Resmi Ditutup (23:59 WIB)! Seluruh pendaftaran skuad liga kini dikunci.',
      headlineEn: 'Transfer Window Officially Closed (23:59)! All league squad registrations are now locked.',
    };
  }

  career.deadlineDayOffers = generateDeadlineDayPanicOffers(career, nextHour);

  let newOffer: IncomingTransferOffer | null = null;
  if (Math.random() < 0.58) {
    newOffer = generateIncomingAIOffer(career);
    if (newOffer) {
      career.incomingOffers = [newOffer, ...(career.incomingOffers ?? [])];
      const buyer = career.clubs[newOffer.buyingClubId];
      const pl = career.players[newOffer.playerId];
      const dlArticle: NewsArticle = {
        id: `news_dl_${Date.now()}`,
        date: career.currentDate,
        category: buyer?.region === 'ASIA' ? 'ASIAN_MARKET' : 'TRANSFER_RUMOR',
        importance: 'major',
        titleId: `DEADLINE DAY ${nextHour}:00 · ${buyer?.name} Kejar ${pl?.name}!`,
        titleEn: `DEADLINE DAY ${nextHour}:00 · ${buyer?.name} Bid For ${pl?.name}!`,
        summaryId: `Tawaran mendadak senilai ${formatIDR(newOffer.feeUpfront + newOffer.installments, 'id')} masuk ke meja negosiasi menjelang tutup bursa.`,
        summaryEn: `An urgent ${formatIDR(newOffer.feeUpfront + newOffer.installments, 'en')} bid landed on the table before the deadline.`,
        relatedClubIds: [career.userClubId, newOffer.buyingClubId],
        relatedPlayerIds: [newOffer.playerId],
      };
      career.newsFeed = [dlArticle, ...(career.newsFeed ?? [])].slice(0, 30);
    }
  }

  return {
    headlineId: newOffer
      ? `Pukul ${nextHour}:00 WIB — Tawaran mendadak masuk dari ${career.clubs[newOffer.buyingClubId]?.name} & ${career.deadlineDayOffers.length} tawaran agen kilat!`
      : `Pukul ${nextHour}:00 WIB — ${career.deadlineDayOffers.length} penawaran kilat agen tersedia sebelum 23:00 WIB.`,
    headlineEn: newOffer
      ? `${nextHour}:00 — Urgent bid from ${career.clubs[newOffer.buyingClubId]?.name} & ${career.deadlineDayOffers.length} agent panic deals!`
      : `${nextHour}:00 — ${career.deadlineDayOffers.length} last-minute agent offers active before 23:00 WIB.`,
    newOffer,
  };
}
