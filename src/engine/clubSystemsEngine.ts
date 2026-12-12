import {
  BoardCulturePillar,
  BoardEvaluationRecord,
  BoardRequestArgument,
  BoardRequestCategory,
  BoardRequestRecord,
  BoardVision,
  CareerState,
  Club,
  ClubDynamicsState,
  ClubStaffBonuses,
  ClubUnitTrainingPlan,
  Fixture,
  InboxMessage,
  InteractionTone,
  LeagueTier,
  MatchKeyFinding,
  MatchRecord,
  Mentality,
  NationId,
  NewsArticle,
  Player,
  PlayerConcern,
  PlayerPromise,
  PlayerPromiseType,
  Position,
  PressingIntensity,
  RecruitmentFocus,
  ReportGrade,
  ScoutRegionKey,
  ScoutingPackageTier,
  SeasonBroadcastStats,
  SponsorDeal,
  SponsorOffer,
  SponsorPrestigeTier,
  SponsorSlotType,
  SponsorTargetKey,
  SquadHierarchyPyramid,
  SquadSocialGroup,
  StaffAdviceCardPayload,
  StaffDelegationConfig,
  StaffRole,
  TeamMeetingRecord,
  TeamTrainingSchedule,
  TrainingPeriodizationTemplateId,
  TrainingSessionKind,
  UnitTrainingDrillId,
  WeeklyTrainingDayPlan,
  WorldLeagueId,
} from '../types/game';
import { getLeagueMeta, getNationById } from '../data/globalLeagues';
import { eurToBase, formatMoney, TIER_LABELS } from '../i18n/translations';
import { addDaysISO, computeClubDynamics, diffDaysISO } from './fmEngine';
import { fastCloneCareer } from './perfUtils';
import { getPositionCategory, getPositionSuitability } from '../data/formations';
import { getPhilosophyById, TACTICAL_PHILOSOPHIES } from '../data/philosophies';
import { buildPhilosophyTacticalBlueprint } from './tacticsEngine';
import { derivePlayerPersonality } from './staffEngine';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

/**
 * Hard numeric guard for non-negative club financial amounts (budgets, payouts, fees).
 * Prevents NaN, Infinity, or negative locks across all finance & transfer paths.
 */
export function safeNonNegMoney(val: number, fallback = 0): number {
  const fb = Number.isFinite(fallback) ? Math.max(0, Math.round(fallback)) : 0;
  if (!Number.isFinite(val)) return fb;
  return Math.max(0, Math.round(val));
}

/**
 * Hard numeric guard for signed club financial amounts (cash balance, ledger entries).
 */
export function safeSignedMoney(val: number, fallback = 0): number {
  const fb = Number.isFinite(fallback) ? Math.round(fallback) : 0;
  if (!Number.isFinite(val)) return fb;
  return Math.round(val);
}

/**
 * Sanitizes a club's finances in-place to eliminate NaN/Infinity or negative budget locks.
 */
export function sanitizeClubFinances(club: Club | undefined): void {
  if (!club?.finances) return;
  club.finances.balance = safeSignedMoney(club.finances.balance, 0);
  club.finances.transferBudget = safeNonNegMoney(club.finances.transferBudget, 0);
  club.finances.wageBudgetWeekly = safeNonNegMoney(club.finances.wageBudgetWeekly, 0);
  club.finances.ticketPrice = Math.max(1, safeNonNegMoney(club.finances.ticketPrice, 50_000));
}

/**
 * Safe Board Budget Slider reallocation (Transfer Budget <-> Annual Wage Budget).
 * Guarantees zero NaN and prevents negative remaining wage budget locks.
 */
export function reallocateClubBudgetsSafe(
  club: Club,
  squadWagesWeekly: number,
  targetTransferPct: number,
): { transferBudget: number; wageBudgetWeekly: number } {
  const curTransfer = safeNonNegMoney(club.finances.transferBudget, 0);
  const curWageWeekly = safeNonNegMoney(club.finances.wageBudgetWeekly, 0);
  const safeSquadWeekly = safeNonNegMoney(squadWagesWeekly, 0);

  const totalBudgetPool = safeNonNegMoney(curTransfer + curWageWeekly * 52, 0);
  if (totalBudgetPool <= 0) {
    return { transferBudget: 0, wageBudgetWeekly: curWageWeekly };
  }

  const pct = clamp(Number.isFinite(targetTransferPct) ? targetTransferPct : 25, 0, 100);
  // Protect existing committed weekly payroll (at least 100% of current weekly wages if pool allows)
  const minAnnualWageCommitment = Math.min(totalBudgetPool, safeSquadWeekly * 52);
  const maxTransferAllowed = Math.max(0, totalBudgetPool - minAnnualWageCommitment);

  const desiredTransfer = Math.round((totalBudgetPool * (pct / 100)) / 50_000_000) * 50_000_000;
  const clampedTransfer = clamp(safeNonNegMoney(desiredTransfer, 0), 0, maxTransferAllowed);
  const remainingAnnualWage = Math.max(minAnnualWageCommitment, totalBudgetPool - clampedTransfer);
  const nextWageWeekly = safeNonNegMoney(Math.round(remainingAnnualWage / 52 / 1_000_000) * 1_000_000, curWageWeekly);

  // Re-anchor transfer budget strictly to non-negative remainder after rounding
  const finalTransfer = safeNonNegMoney(totalBudgetPool - nextWageWeekly * 52, 0);
  const finalWageWeekly = Math.max(
    safeNonNegMoney(Math.min(Math.floor(totalBudgetPool / 52), safeSquadWeekly), 0),
    nextWageWeekly,
  );

  return {
    transferBudget: safeNonNegMoney(finalTransfer, 0),
    wageBudgetWeekly: safeNonNegMoney(finalWageWeekly, 0),
  };
}

// ============================================================================
// Consolidated from financeRealismEngine.ts
// ============================================================================

export interface TvBroadcasterMeta {
  tier: LeagueTier;
  leagueNameId: string;
  leagueNameEn: string;
  partnersId: string;
  partnersEn: string;
  equalShareMonthly: number; // internal base units / month (paid 12x/year)
  liveFacilityFeeBase: number; // internal base units / featured live match
  liveFacilityFeeMax: number;
  meritPoolTop: number; // internal base units end-of-season merit TV for 1st place
  meritPoolBottom: number; // internal base units end-of-season merit TV for last place
  avgExpectedLiveMatchesSeason: number;
}

export const TV_BROADCASTER_META: Record<LeagueTier, TvBroadcasterMeta> = {
  LIGA_1: {
    tier: 'LIGA_1',
    leagueNameId: 'Liga 1 (Divisi Utama)',
    leagueNameEn: 'Division 1 League',
    partnersId: 'Emtek Sports · Vidio · Global Broadcast Pool',
    partnersEn: 'Emtek Sports · Vidio · Global Broadcast Pool',
    equalShareMonthly: 650_000_000,
    liveFacilityFeeBase: 95_000_000,
    liveFacilityFeeMax: 240_000_000,
    meritPoolTop: 4_500_000_000,
    meritPoolBottom: 600_000_000,
    avgExpectedLiveMatchesSeason: 18,
  },
  LIGA_2: {
    tier: 'LIGA_2',
    leagueNameId: 'Divisi 2',
    leagueNameEn: 'Division 2 League',
    partnersId: 'Vidio · Regional Sports Network',
    partnersEn: 'Vidio · Regional Sports Network',
    equalShareMonthly: 175_000_000,
    liveFacilityFeeBase: 35_000_000,
    liveFacilityFeeMax: 85_000_000,
    meritPoolTop: 1_450_000_000,
    meritPoolBottom: 220_000_000,
    avgExpectedLiveMatchesSeason: 8,
  },
  LIGA_NUSANTARA: {
    tier: 'LIGA_NUSANTARA',
    leagueNameId: 'Divisi 3',
    leagueNameEn: 'Division 3 League',
    partnersId: 'Official League Streaming Network',
    partnersEn: 'Official League Streaming Network',
    equalShareMonthly: 55_000_000,
    liveFacilityFeeBase: 14_000_000,
    liveFacilityFeeMax: 32_000_000,
    meritPoolTop: 480_000_000,
    meritPoolBottom: 90_000_000,
    avgExpectedLiveMatchesSeason: 4,
  },
};

const NATION_BROADCASTER_PARTNERS: Record<NationId, { d1: string; d2: string }> = {
  ENG: { d1: 'Sky Sports · TNT Sports · Amazon Prime', d2: 'Sky Sports EFL · CBS Sports' },
  ESP: { d1: 'DAZN LaLiga · Movistar Plus+ · ESPN', d2: 'LaLiga TV Hypermotion · DAZN' },
  ITA: { d1: 'DAZN Serie A · Sky Sport Italia', d2: 'DAZN Italia · Amazon Prime Channels' },
  GER: { d1: 'Sky Sport Bundesliga · DAZN · Sat.1', d2: 'Sky Sport 2. Bundesliga · Sport1' },
  FRA: { d1: 'DAZN Ligue 1 · beIN SPORTS France', d2: 'beIN SPORTS France · Ligue 2 TV' },
  NED: { d1: 'ESPN Netherlands · NOS Studio Sport', d2: 'ESPN Netherlands · KKD Live' },
  POR: { d1: 'Sport TV Portugal · BTV · GolTV', d2: 'Sport TV+ · Canal 11' },
  JPN: { d1: 'DAZN Japan · NHK Sports', d2: 'DAZN Japan · J.League TV' },
  KOR: { d1: 'Coupang Play · SkySports Korea · JTBC', d2: 'Coupang Play · K League TV' },
  KSA: { d1: 'SSC Sports · Shahid · DAZN Global', d2: 'KSA Sports · Yelo League TV' },
  CHN: { d1: 'Migu Video · CCTV-5 Sports', d2: 'Migu Sports · Regional TV' },
  QAT: { d1: 'Alkass Sports · beIN SPORTS MENA', d2: 'Alkass Sports Channels' },
  AUS: { d1: 'Paramount+ Australia · Network 10', d2: 'Football Australia TV · YouTube Live' },
  THA: { d1: 'TrueVisions · AIS Play · PPTV', d2: 'AIS Play · Thai League TV' },
  MAS: { d1: 'Astro Arena · RTM Sports', d2: 'Astro Arena · MFL Streaming' },
  VIE: { d1: 'FPT Play · VTV5 · TV360', d2: 'FPT Play · VPF Live' },
  SGP: { d1: 'Mediacorp meWATCH · StarHub Sports', d2: 'FAS Official Streaming' },
  IDN: { d1: 'Emtek Sports · Indosiar · Vidio', d2: 'Vidio · Regional Broadcast Network' },
  BRA: { d1: 'Globo · SporTV · Premiere · CazéTV', d2: 'SporTV · Band · Canal GOAT' },
  USA: { d1: 'Apple TV MLS Season Pass · FOX Sports', d2: 'CBS Sports Golazo · ESPN+' },
};

/**
 * Returns the economic multiplier for a club relative to baseline Liga 1 Indonesia (~€1.6M annual wage baseline).
 * Used across broadcast, sponsorships, ticket pricing, facility upkeep, and matchday ops so
 * Premier League / La Liga / J1 / Saudi Pro / Liga 2 all have balanced, realistic cashflows.
 */
export function getClubEconomicScale(club: Club): number {
  if (club.worldLeagueId) {
    const meta = getLeagueMeta(club.worldLeagueId);
    // Reference: IDN_1 has baseWageAnnualEur ~1.6M–2.5M; ENG_1 has 95M (~45x)
    const leagueBase = Math.max(0.45, meta.baseWageAnnualEur / 2_100_000);
    // Modest reputation factor within the league so top giants scale smoothly with their higher wages
    const midRep = (meta.reputationFloor + meta.reputationCeiling) / 2;
    const repAdj = clamp(1 + (club.reputation - midRep) * 0.025, 0.72, 1.55);
    return Number((leagueBase * repAdj).toFixed(3));
  }
  if (club.tier === 'LIGA_1') return 1.0;
  if (club.tier === 'LIGA_2') return 0.35;
  return 0.14;
}

export function getTicketPriceRangeForClub(club: Club): {
  min: number;
  max: number;
  step: number;
  defaultPrice: number;
} {
  if (club.worldLeagueId) {
    const meta = getLeagueMeta(club.worldLeagueId);
    if (meta.confederation === 'EUROPE') {
      if (meta.division === 1) {
        const isTop5 = ['ENG_1', 'ESP_1', 'ITA_1', 'GER_1', 'FRA_1'].includes(meta.id);
        return isTop5
          ? { min: eurToBase(22), max: eurToBase(115), step: eurToBase(2), defaultPrice: eurToBase(52) }
          : { min: eurToBase(14), max: eurToBase(68), step: eurToBase(2), defaultPrice: eurToBase(32) };
      }
      return { min: eurToBase(10), max: eurToBase(52), step: eurToBase(1), defaultPrice: eurToBase(24) };
    }
    if (meta.confederation === 'NORTH_AMERICA') {
      return meta.division === 1
        ? { min: eurToBase(18), max: eurToBase(85), step: eurToBase(2), defaultPrice: eurToBase(42) }
        : { min: eurToBase(10), max: eurToBase(40), step: eurToBase(1), defaultPrice: eurToBase(18) };
    }
    if (meta.confederation === 'SOUTH_AMERICA') {
      return meta.division === 1
        ? { min: eurToBase(8), max: eurToBase(42), step: eurToBase(1), defaultPrice: eurToBase(18) }
        : { min: eurToBase(4), max: eurToBase(22), step: eurToBase(1), defaultPrice: eurToBase(10) };
    }
    // Asia leagues calibrated in EUR
    if (['JPN_1', 'KOR_1', 'KSA_1', 'AUS_1', 'QAT_1', 'CHN_1'].includes(meta.id)) {
      return { min: eurToBase(8), max: eurToBase(48), step: eurToBase(1), defaultPrice: eurToBase(20) };
    }
    if (meta.division === 1) {
      return { min: eurToBase(3), max: eurToBase(20), step: eurToBase(1), defaultPrice: eurToBase(8) };
    }
    return { min: eurToBase(2), max: eurToBase(12), step: eurToBase(1), defaultPrice: eurToBase(5) };
  }

  return club.tier === 'LIGA_1'
    ? { min: 35_000, max: 220_000, step: 5_000, defaultPrice: 85_000 }
    : club.tier === 'LIGA_2'
    ? { min: 20_000, max: 110_000, step: 5_000, defaultPrice: 45_000 }
    : { min: 15_000, max: 65_000, step: 5_000, defaultPrice: 25_000 };
}

export function getBroadcasterMetaForClub(club: Club): TvBroadcasterMeta {
  if (!club.worldLeagueId) {
    return TV_BROADCASTER_META[club.tier];
  }

  const meta = getLeagueMeta(club.worldLeagueId);
  const nation = getNationById(meta.nationId);
  const partnerInfo = NATION_BROADCASTER_PARTNERS[meta.nationId];
  const partners = meta.division === 1 ? partnerInfo.d1 : partnerInfo.d2;

  // Annual TV broadcast baseline calibrated to league wage scale so clubs remain financially realistic
  // e.g., ENG_1: ~€68M/yr equal share + live + merit (~€105M-€150M total); IDN_1: ~€550K/yr equal share
  const annualWageEur = meta.baseWageAnnualEur;
  const equalAnnualEur =
    meta.confederation === 'EUROPE'
      ? meta.division === 1
        ? annualWageEur * 0.62
        : annualWageEur * 0.42
      : meta.division === 1
      ? annualWageEur * 0.48
      : annualWageEur * 0.34;

  const equalShareMonthly = eurToBase(Math.max(25_000, Math.round(equalAnnualEur / 12)));
  const liveFacilityFeeBase = eurToBase(Math.max(4_000, Math.round((equalAnnualEur * 0.012))));
  const liveFacilityFeeMax = eurToBase(Math.max(10_000, Math.round((equalAnnualEur * 0.032))));
  const meritPoolTop = eurToBase(Math.max(180_000, Math.round(equalAnnualEur * 0.58)));
  const meritPoolBottom = eurToBase(Math.max(30_000, Math.round(equalAnnualEur * 0.12)));

  return {
    tier: club.tier,
    leagueNameId: `${meta.name} (${nation.nameId})`,
    leagueNameEn: `${meta.name} (${nation.nameEn})`,
    partnersId: partners,
    partnersEn: partners,
    equalShareMonthly,
    liveFacilityFeeBase,
    liveFacilityFeeMax,
    meritPoolTop,
    meritPoolBottom,
    avgExpectedLiveMatchesSeason: meta.division === 1 ? 18 : 10,
  };
}

export interface ClubTvBroadcastProfile {
  meta: TvBroadcasterMeta;
  equalShareMonthly: number;
  equalShareAnnual: number;
  tvAppealScore: number;
  estimatedLiveMatchesPerSeason: number;
  estimatedLiveFeePerMatch: number;
  projectedLiveTvAnnual: number;
  currentRank: number;
  leagueSize: number;
  projectedMeritTvAnnual: number;
  participatingInAsia: boolean;
  projectedContinentalTvAnnual: number;
  totalProjectedAnnualBroadcast: number;
  seasonStats: SeasonBroadcastStats;
}

export interface MatchFinancialSettlement {
  isHome: boolean;
  grossGateRevenue: number;
  matchdayOpsCost: number;
  awayTravelCost: number;
  isLiveBroadcast: boolean;
  broadcasterLabelId: string;
  broadcasterLabelEn: string;
  liveTvFacilityFee: number;
  winBonusCost: number;
  netMatchImpact: number;
}

export type FinancialHealthStatus = 'HEALTHY' | 'CAUTION' | 'DEFICIT';

export interface ClubMonthlyFinanceBreakdown {
  sponsorMonthly: number;
  broadcastEqualMonthly: number;
  broadcastLiveMonthlyEst: number;
  matchdayNetMonthlyEst: number;
  merchandiseMonthly: number;
  totalMonthlyIncome: number;

  playerWagesMonthly: number;
  staffWagesMonthly: number;
  facilityUpkeepMonthly: number;
  travelAndBonusMonthlyEst: number;
  taxMonthly: number;
  totalMonthlyExpenses: number;

  netMonthlyCashflow: number;
  wageToRevenuePct: number;
  healthStatus: FinancialHealthStatus;
  avgOccupancyPct: number;
}



export function getClubCurrentLeagueRank(club: Club, career?: CareerState): { rank: number; size: number } {
  if (!career) {
    const defaultSize = club.worldLeagueId ? getLeagueMeta(club.worldLeagueId).teamCount : club.tier === 'LIGA_1' ? 18 : 12;
    return { rank: club.targetPosition || Math.ceil(defaultSize / 2), size: defaultSize };
  }

  // Global world mode: strictly evaluate within the club's exact worldLeagueId (and group if grouped)
  if (career.isGlobalWorld && club.worldLeagueId) {
    const meta = getLeagueMeta(club.worldLeagueId);
    const isUserLeague = club.worldLeagueId === career.userLeagueId;
    const worldRows = career.worldStandings?.[club.worldLeagueId];

    if (!isUserLeague && worldRows && worldRows.length > 0) {
      const filteredRows = meta.hasGroups
        ? worldRows.filter((r) => career.clubs[r.clubId]?.group === club.group)
        : worldRows;
      const sortedRows = [...filteredRows].sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        const gdDiff = (b.gf - b.ga) - (a.gf - a.ga);
        if (gdDiff !== 0) return gdDiff;
        return b.gf - a.gf;
      });
      const idx = sortedRows.findIndex((r) => r.clubId === club.id);
      return { rank: idx >= 0 ? idx + 1 : Math.ceil(sortedRows.length / 2), size: sortedRows.length };
    }

    const peers = Object.values(career.clubs).filter(
      (c) => c.worldLeagueId === club.worldLeagueId && (!meta.hasGroups || c.group === club.group),
    );
    if (peers.length > 0) {
      const sorted = [...peers].sort((a, b) => {
        const sa = career.standings[a.id];
        const sb = career.standings[b.id];
        const pDiff = (sb?.points ?? 0) - (sa?.points ?? 0);
        if (pDiff !== 0) return pDiff;
        const gdDiff = ((sb?.gf ?? 0) - (sb?.ga ?? 0)) - ((sa?.gf ?? 0) - (sa?.ga ?? 0));
        if (gdDiff !== 0) return gdDiff;
        return (sb?.gf ?? 0) - (sa?.gf ?? 0);
      });
      const idx = sorted.findIndex((c) => c.id === club.id);
      return { rank: idx >= 0 ? idx + 1 : Math.ceil(sorted.length / 2), size: sorted.length };
    }
  }

  const peers = Object.values(career.clubs).filter(
    (c) =>
      c.region !== 'ASIA' &&
      c.region !== 'EUROPE' &&
      c.tier === club.tier &&
      (club.tier === 'LIGA_1' || c.group === club.group),
  );
  if (peers.length === 0) {
    return { rank: club.targetPosition || 8, size: club.tier === 'LIGA_1' ? 18 : 12 };
  }
  const sorted = [...peers].sort((a, b) => {
    const sa = career.standings[a.id];
    const sb = career.standings[b.id];
    const pDiff = (sb?.points ?? 0) - (sa?.points ?? 0);
    if (pDiff !== 0) return pDiff;
    const gdDiff = ((sb?.gf ?? 0) - (sb?.ga ?? 0)) - ((sa?.gf ?? 0) - (sa?.ga ?? 0));
    if (gdDiff !== 0) return gdDiff;
    return (sb?.gf ?? 0) - (sa?.gf ?? 0);
  });
  const idx = sorted.findIndex((c) => c.id === club.id);
  return { rank: idx >= 0 ? idx + 1 : Math.ceil(sorted.length / 2), size: sorted.length };
}

export function isClubInAsianCompetition(club: Club, career?: CareerState): boolean {
  if (!career?.cups) return false;
  const continentalKeys: Array<keyof NonNullable<CareerState['cups']>> = [
    'EURO_CHAMPIONS',
    'EURO_CONTINENTAL',
    'ACL_ELITE',
    'ACL_TWO',
    'CLUB_WORLD_CUP',
    'ASIA_CUP',
  ];
  return continentalKeys.some((key) => {
    const cup = career.cups?.[key];
    if (!cup) return false;
    if (cup.championClubId === club.id) return true;
    return (cup.matches ?? []).some((m) => m.homeClubId === club.id || m.awayClubId === club.id);
  });
}

export const isClubInContinentalCompetition = isClubInAsianCompetition;

export function computeEndOfSeasonMeritTvPayout(
  tier: LeagueTier,
  finalRank: number,
  leagueSize: number,
  participatedContinental = false,
  club?: Club,
): { meritPayout: number; continentalPayout: number; total: number } {
  const meta = club ? getBroadcasterMetaForClub(club) : TV_BROADCASTER_META[tier];
  const safeSize = Math.max(2, leagueSize);
  const clampedRank = clamp(finalRank, 1, safeSize);
  const rankFactor = (safeSize - clampedRank) / (safeSize - 1);
  const curved = Math.pow(rankFactor, 1.35);
  const rawMerit = meta.meritPoolBottom + (meta.meritPoolTop - meta.meritPoolBottom) * curved;
  const meritPayout = Math.round(rawMerit / 25_000_000) * 25_000_000;

  let continentalPayout = 0;
  if (participatedContinental) {
    if (club?.confederation === 'EUROPE') {
      continentalPayout = eurToBase(club.reputation >= 82 ? 28_000_000 : 12_500_000);
    } else if (club?.worldLeagueId) {
      const leagueMeta = getLeagueMeta(club.worldLeagueId);
      continentalPayout = eurToBase(Math.max(450_000, Math.round(leagueMeta.baseWageAnnualEur * 0.25)));
    } else {
      continentalPayout = tier === 'LIGA_1' ? 2_250_000_000 : 750_000_000;
    }
  }

  return {
    meritPayout,
    continentalPayout,
    total: meritPayout + continentalPayout,
  };
}

export function ensureSeasonBroadcastStats(club: Club, season: number): SeasonBroadcastStats {
  const existing = club.finances.seasonBroadcastStats;
  if (existing && existing.season === season) {
    return existing;
  }
  return {
    season,
    equalShareReceived: 0,
    liveTvMatches: 0,
    liveTvRevenue: 0,
    meritTvProjected: 0,
    meritTvReceived: 0,
    continentalTvRevenue: 0,
  };
}

export function computeClubTvBroadcastProfile(club: Club, career?: CareerState): ClubTvBroadcastProfile {
  const meta = getBroadcasterMetaForClub(club);
  const { rank, size } = getClubCurrentLeagueRank(club, career);
  const participatingInAsia = isClubInContinentalCompetition(club, career);

  const capScore = clamp((club.finances.stadiumCapacity / 55_000) * 22, 4, 22);
  const rankScore = clamp(((size - rank + 1) / Math.max(1, size)) * 24, 3, 24);
  const repScore = clamp((club.reputation / 96) * 54, 15, 54);
  const tvAppealScore = clamp(Math.round(repScore + capScore + rankScore), 22, 98);

  const leagueMeta = club.worldLeagueId ? getLeagueMeta(club.worldLeagueId) : null;
  const totalLeagueMatches = leagueMeta
    ? leagueMeta.hasGroups
      ? (Math.floor(leagueMeta.teamCount / 2) - 1) * 2
      : (leagueMeta.teamCount - 1) * 2
    : club.tier === 'LIGA_1'
    ? 34
    : club.tier === 'LIGA_2'
    ? 22
    : 18;

  const estimatedLiveMatchesPerSeason = clamp(
    Math.round(meta.avgExpectedLiveMatchesSeason * (0.65 + (tvAppealScore / 100) * 0.75)),
    2,
    Math.max(4, totalLeagueMatches),
  );
  const estimatedLiveFeePerMatch =
    Math.round(
      (meta.liveFacilityFeeBase +
        (meta.liveFacilityFeeMax - meta.liveFacilityFeeBase) * (tvAppealScore / 100)) /
        5_000_000,
    ) * 5_000_000;

  const projectedLiveTvAnnual = estimatedLiveMatchesPerSeason * estimatedLiveFeePerMatch;
  const meritEval = computeEndOfSeasonMeritTvPayout(club.tier, rank, size, participatingInAsia, club);
  const equalShareAnnual = meta.equalShareMonthly * 12;
  const stats = ensureSeasonBroadcastStats(club, career?.season ?? 1);

  return {
    meta,
    equalShareMonthly: meta.equalShareMonthly,
    equalShareAnnual,
    tvAppealScore,
    estimatedLiveMatchesPerSeason,
    estimatedLiveFeePerMatch,
    projectedLiveTvAnnual,
    currentRank: rank,
    leagueSize: size,
    projectedMeritTvAnnual: meritEval.meritPayout,
    participatingInAsia,
    projectedContinentalTvAnnual: meritEval.continentalPayout,
    totalProjectedAnnualBroadcast:
      equalShareAnnual + projectedLiveTvAnnual + meritEval.meritPayout + meritEval.continentalPayout,
    seasonStats: {
      ...stats,
      meritTvProjected: meritEval.meritPayout,
    },
  };
}

export function evaluateMatchBroadcastAndOps(
  matchRecord: MatchRecord,
  userClub: Club,
  opponentClub: Club | undefined,
  career: CareerState,
): MatchFinancialSettlement {
  const isHome = matchRecord.homeClubId === userClub.id;
  const userGoals = isHome ? matchRecord.homeGoals : matchRecord.awayGoals;
  const oppGoals = isHome ? matchRecord.awayGoals : matchRecord.homeGoals;
  const userWon = userGoals > oppGoals;
  const meta = getBroadcasterMetaForClub(userClub);
  const econScale = getClubEconomicScale(userClub);

  // 1. Gate revenue & Stadium Matchday Ops (Home only)
  let grossGateRevenue = 0;
  let matchdayOpsCost = 0;
  if (isHome) {
    grossGateRevenue = Math.round(matchRecord.attendance * userClub.finances.ticketPrice);
    const fixedOpsBase = Math.round(115_000_000 * Math.min(24, Math.pow(econScale, 0.72)));
    const variableOps = Math.round(grossGateRevenue * 0.22);
    matchdayOpsCost = Math.min(Math.round(grossGateRevenue * 0.78), fixedOpsBase + variableOps);
  }

  // 2. Away Travel, Flights & Hotel Accommodation (Away only)
  let awayTravelCost = 0;
  if (!isHome) {
    const sameCity =
      opponentClub &&
      opponentClub.city.trim().toLowerCase() === userClub.city.trim().toLowerCase();
    const baseTravel = Math.round(180_000_000 * Math.min(18, Math.pow(econScale, 0.65)));
    awayTravelCost = sameCity ? Math.round(baseTravel * 0.28) : baseTravel;
  }

  // 3. Live TV Prime-Time Selection & Facility Fee
  const oppRep = opponentClub?.reputation ?? Math.max(50, userClub.reputation - 5);
  const combinedRep = (userClub.reputation + oppRep) / 2;
  const leagueMeta = userClub.worldLeagueId ? getLeagueMeta(userClub.worldLeagueId) : null;
  const bigMatchThreshold = leagueMeta
    ? (leagueMeta.reputationFloor + leagueMeta.reputationCeiling) / 2 + 2
    : userClub.tier === 'LIGA_1'
    ? 68
    : 56;
  const isBigMatch = combinedRep >= bigMatchThreshold;
  const sameCityDerby =
    opponentClub && opponentClub.city.toLowerCase() === userClub.city.toLowerCase();
  const occupancy =
    userClub.finances.stadiumCapacity > 0
      ? matchRecord.attendance / userClub.finances.stadiumCapacity
      : 0.6;

  const hashSeed = (matchRecord.week * 31 + userClub.reputation * 7 + oppRep * 13) % 100;
  const liveChance = clamp(
    (userClub.division === 1 || userClub.tier === 'LIGA_1' ? 52 : 30) +
      (isBigMatch ? 26 : 0) +
      (sameCityDerby ? 20 : 0) +
      (occupancy >= 0.72 ? 12 : 0),
    18,
    96,
  );
  const isLiveBroadcast = hashSeed < liveChance;

  let liveTvFacilityFee = 0;
  const primaryPartner = meta.partnersEn.split('·')[0].trim();
  let broadcasterLabelId = meta.partnersId;
  let broadcasterLabelEn = meta.partnersEn;
  if (isLiveBroadcast) {
    const appealFactor = clamp(
      (combinedRep - 45) / 50 + (sameCityDerby ? 0.22 : 0) + (occupancy > 0.7 ? 0.14 : 0),
      0.12,
      1.0,
    );
    liveTvFacilityFee =
      Math.round(
        (meta.liveFacilityFeeBase +
          (meta.liveFacilityFeeMax - meta.liveFacilityFeeBase) * appealFactor) /
          5_000_000,
      ) * 5_000_000;

    broadcasterLabelId = isBigMatch || sameCityDerby ? `${primaryPartner} Prime-Time Live` : `${meta.partnersId} Live`;
    broadcasterLabelEn = isBigMatch || sameCityDerby ? `${primaryPartner} Prime-Time Live` : `${meta.partnersEn} Live`;
  }

  // 4. Match Win Bonus for Squad (if user won)
  let winBonusCost = 0;
  if (userWon) {
    const squadPlayers = Object.values(career.players).filter((p) => p.clubId === userClub.id && !p.isAcademy);
    const weeklyPayroll = squadPlayers.reduce((sum, p) => sum + p.wageWeekly, 0);
    const dynamicCap = Math.max(40_000_000, Math.round(weeklyPayroll * 0.18));
    winBonusCost = Math.min(dynamicCap, Math.max(12_000_000, Math.round((weeklyPayroll * 0.1) / 2_000_000) * 2_000_000));
  }

  const netMatchImpact =
    grossGateRevenue + liveTvFacilityFee - matchdayOpsCost - awayTravelCost - winBonusCost;

  return {
    isHome,
    grossGateRevenue,
    matchdayOpsCost,
    awayTravelCost,
    isLiveBroadcast,
    broadcasterLabelId,
    broadcasterLabelEn,
    liveTvFacilityFee,
    winBonusCost,
    netMatchImpact,
  };
}

export function computeClubMonthlyFinanceBreakdown(
  club: Club,
  career: CareerState,
): ClubMonthlyFinanceBreakdown {
  const clubPlayers = Object.values(career.players).filter((p) => p.clubId === club.id);
  const clubStaff = Object.values(career.staff ?? {}).filter((s) => s.clubId === club.id);
  const econScale = getClubEconomicScale(club);

  // 1. Exact 1/12 Sponsor Monthly Installment
  const annualSponsors = (club.finances.sponsors ?? []).reduce((s, sp) => s + sp.annualValue, 0);
  const sponsorMonthly = Math.round(annualSponsors / 12);

  // 2. Broadcast TV Rights (globally scaled per worldLeagueId)
  const tvProfile = computeClubTvBroadcastProfile(club, career);
  const broadcastEqualMonthly = tvProfile.equalShareMonthly;
  const broadcastLiveMonthlyEst = Math.round(tvProfile.projectedLiveTvAnnual / 10);

  // 3. Estimated Home Matchday Net Gate (avg 1.9 home matches / month)
  const repOccupancy = clamp(
    0.45 + ((club.reputation - 50) / 100) * 0.56 + (club.boardConfidence - 60) * 0.0025,
    0.32,
    0.95,
  );
  const avgAttendance = Math.round(club.finances.stadiumCapacity * repOccupancy);
  const grossSingleHome = avgAttendance * club.finances.ticketPrice;
  const fixedOpsBase = Math.round(115_000_000 * Math.min(24, Math.pow(econScale, 0.72)));
  const netSingleHome = Math.max(
    0,
    grossSingleHome - Math.min(grossSingleHome * 0.78, fixedOpsBase + grossSingleHome * 0.22),
  );
  const matchdayNetMonthlyEst = Math.round(netSingleHome * 1.9);

  // 4. Merchandise & Apparel Royalties (scaled to global club prestige & fanbase)
  const hasApparelPartner = (club.finances.sponsors ?? []).some((s) => s.slot === 'KIT_APPAREL');
  const baseMerch =
    65_000_000 +
    Math.max(0, club.reputation - 45) * 5_500_000 +
    (club.finances.stadiumCapacity / 1000) * 2_800_000;
  const merchandiseMonthly = Math.round(
    baseMerch * Math.pow(econScale, 0.88) * (hasApparelPartner ? 1.18 : 0.88),
  );

  const totalMonthlyIncome =
    sponsorMonthly +
    broadcastEqualMonthly +
    broadcastLiveMonthlyEst +
    matchdayNetMonthlyEst +
    merchandiseMonthly;

  // 5. Expenses
  const weeklyPlayerWages = clubPlayers.reduce((sum, p) => sum + p.wageWeekly, 0);
  const weeklyStaffWages = clubStaff.reduce((sum, s) => sum + s.wageWeekly, 0);
  const playerWagesMonthly = Math.round(weeklyPlayerWages * 4.33);
  const staffWagesMonthly = Math.round(weeklyStaffWages * 4.33);

  const medLvl = club.finances.medicalFacilityLevel ?? 10;
  const rawFacilityUpkeep = Math.round(
    (club.finances.trainingFacilityLevel * 16_000_000 +
      club.finances.academyLevel * 12_500_000 +
      medLvl * 8_500_000 +
      (club.finances.stadiumCapacity / 1000) * 2_600_000) *
      Math.min(24, Math.pow(econScale, 0.7)),
  );
  // Multi-season stability guard: cap facility upkeep at 22% of monthly revenue so mid/lower clubs stay solvent over 5+ seasons
  const facilityUpkeepMonthly = Math.min(
    rawFacilityUpkeep,
    Math.max(85_000_000, Math.round(totalMonthlyIncome * 0.22)),
  );

  const singleAwayEst = Math.round(145_000_000 * Math.min(16, Math.pow(econScale, 0.62)));
  const singleBonusEst = Math.round(weeklyPlayerWages * 0.08);
  const travelAndBonusMonthlyEst = Math.round(singleAwayEst * 1.6 + singleBonusEst * 1.2);

  // Progressive Commercial Tax: 6% small clubs, 8% standard, 10% elite commercial revenues
  const taxBase = sponsorMonthly + broadcastEqualMonthly + merchandiseMonthly;
  const taxRate = econScale >= 12 ? 0.1 : econScale >= 3 ? 0.08 : 0.06;
  const taxMonthly = Math.round(taxBase * taxRate);

  const totalMonthlyExpenses =
    playerWagesMonthly +
    staffWagesMonthly +
    facilityUpkeepMonthly +
    travelAndBonusMonthlyEst +
    taxMonthly;

  const netMonthlyCashflow = totalMonthlyIncome - totalMonthlyExpenses;
  const totalWagesMonthly = playerWagesMonthly + staffWagesMonthly;
  const wageToRevenuePct =
    totalMonthlyIncome > 0 ? Math.round((totalWagesMonthly / totalMonthlyIncome) * 100) : 100;

  const deficitThreshold = -Math.max(450_000_000, Math.round(totalMonthlyIncome * 0.14));
  let healthStatus: FinancialHealthStatus = 'HEALTHY';
  if (
    club.finances.balance < 0 ||
    (netMonthlyCashflow < deficitThreshold && wageToRevenuePct > 80) ||
    wageToRevenuePct > 88
  ) {
    healthStatus = 'DEFICIT';
  } else if (netMonthlyCashflow < 0 || wageToRevenuePct > 68) {
    healthStatus = 'CAUTION';
  }

  return {
    sponsorMonthly,
    broadcastEqualMonthly,
    broadcastLiveMonthlyEst,
    matchdayNetMonthlyEst,
    merchandiseMonthly,
    totalMonthlyIncome,
    playerWagesMonthly,
    staffWagesMonthly,
    facilityUpkeepMonthly,
    travelAndBonusMonthlyEst,
    taxMonthly,
    totalMonthlyExpenses,
    netMonthlyCashflow,
    wageToRevenuePct,
    healthStatus,
    avgOccupancyPct: Math.round(repOccupancy * 100),
  };
}

// ============================================================================
// Consolidated from dynamics30Engine.ts
// ============================================================================

export interface CaptainLeadershipProfile {
  captain: Player | null;
  leadership: number; // 1..20 derived from Determination, Composure, Decisions, experience & traits
  teamwork: number; // 1..20 derived from Work Rate, Decisions & Positioning
  isHighLeadership: boolean; // leadership >= 15
  cohesionBonus: number; // -2 .. +7 boost to Team Cohesion
  lossMoraleBuffer: number; // 0 .. 2 points softened on defeat morale drop
  dailyMoraleRecoveryBonus: number; // 0 .. 2 extra daily morale recovery for unsettled players
}

/**
 * Evaluates the active club captain's Leadership & Teamwork profile for dressing-room stability,
 * daily morale recovery, post-loss resilience, and Team Cohesion.
 */
export function getCaptainLeadershipProfile(
  club: Club | undefined,
  players: Record<string, Player>,
): CaptainLeadershipProfile {
  if (!club) {
    return {
      captain: null,
      leadership: 11,
      teamwork: 11,
      isHighLeadership: false,
      cohesionBonus: 0,
      lossMoraleBuffer: 0,
      dailyMoraleRecoveryBonus: 0,
    };
  }
  const squad = Object.values(players ?? {}).filter((p) => p && p.clubId === club.id && !p.isAcademy);
  const captainId = club.captainOrder?.[0] ?? club.setPieceTakers?.captainId;
  const captain =
    (captainId && players[captainId]?.clubId === club.id ? players[captainId] : null) ??
    [...squad].sort(
      (a, b) =>
        (b.attributes?.determination ?? 10) +
        (b.attributes?.composure ?? 10) +
        Math.min(12, Math.max(0, (b.age ?? 24) - 20)) -
        ((a.attributes?.determination ?? 10) +
          (a.attributes?.composure ?? 10) +
          Math.min(12, Math.max(0, (a.age ?? 24) - 20))),
    )[0] ??
    null;

  if (!captain) {
    return {
      captain: null,
      leadership: 10,
      teamwork: 10,
      isHighLeadership: false,
      cohesionBonus: -1,
      lossMoraleBuffer: 0,
      dailyMoraleRecoveryBonus: 0,
    };
  }

  const attrs = captain.attributes;
  const expFactor = clamp((captain.age ?? 24) - 14, 6, 18);
  const traitBonus = (captain.traits ?? []).some((t) =>
    /leader|captain|fighter|model|professional/i.test(String(t)),
  )
    ? 2
    : 0;
  const leadership = clamp(
    Math.round(
      (attrs?.determination ?? 10) * 0.44 +
        (attrs?.composure ?? 10) * 0.28 +
        (attrs?.decisions ?? 10) * 0.16 +
        expFactor * 0.12 +
        traitBonus,
    ),
    1,
    20,
  );
  const teamwork = clamp(
    Math.round(attrs.workRate * 0.5 + attrs.decisions * 0.25 + attrs.positioning * 0.25),
    1,
    20,
  );
  const isHighLeadership = leadership >= 15;
  const cohesionBonus =
    (leadership >= 17 ? 5 : leadership >= 15 ? 4 : leadership >= 13 ? 2 : leadership <= 9 ? -2 : 0) +
    (teamwork >= 15 ? 2 : teamwork >= 13 ? 1 : 0);
  const lossMoraleBuffer = leadership >= 17 && teamwork >= 14 ? 2 : leadership >= 15 ? 1 : 0;
  const dailyMoraleRecoveryBonus = leadership >= 15 && teamwork >= 13 ? 2 : leadership >= 13 ? 1 : 0;

  return {
    captain,
    leadership,
    teamwork,
    isHighLeadership,
    cohesionBonus,
    lossMoraleBuffer,
    dailyMoraleRecoveryBonus,
  };
}

function addDaysIsoLocal(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Triggers a 14-day -8% Team Cohesion penalty and an Inbox locker-room reaction alert
 * whenever a club sells, loans out, or drops an established Team Leader.
 */
export function applyTeamLeaderDeparturePenalty(
  career: CareerState,
  player: Player,
  reason: 'SOLD' | 'LOANED' | 'DROPPED',
): boolean {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return false;
  const leaderIds = new Set<string>(career.clubDynamics?.teamLeaderIds ?? []);
  if (userClub.setPieceTakers?.captainId) leaderIds.add(userClub.setPieceTakers.captainId);
  if (userClub.captainOrder?.[0]) leaderIds.add(userClub.captainOrder[0]);
  if (!leaderIds.has(player.id)) return false;

  const penaltyUntil = addDaysIsoLocal(career.currentDate, 14);
  const actionId =
    reason === 'SOLD' ? 'menjual' : reason === 'LOANED' ? 'meminjamkan' : 'menyingkirkan dari skuad inti';
  const actionEn =
    reason === 'SOLD' ? 'selling' : reason === 'LOANED' ? 'loaning out' : 'dropping from the core squad';

  const prevDyn = career.clubDynamics ?? computeClubDynamics30(userClub, career.players);
  const nextCohesion = clamp((prevDyn.cohesion ?? 72) - 8, 20, 99);
  career.clubDynamics = {
    ...prevDyn,
    cohesion: nextCohesion,
    cohesionPenaltyPct: -8,
    cohesionPenaltyUntilDate: penaltyUntil,
    cohesionPenaltyReasonId: `Ruang ganti terguncang usai ${actionId} Team Leader ${player.name} (-8% Kohesi selama 14 hari).`,
    cohesionPenaltyReasonEn: `Dressing room unsettled after ${actionEn} Team Leader ${player.name} (-8% Cohesion for 14 days).`,
  };

  // Subtle morale shock across senior teammates who respected the Team Leader
  Object.values(career.players).forEach((sq) => {
    if (sq.clubId === userClub.id && !sq.isAcademy && sq.id !== player.id) {
      sq.morale = clamp(sq.morale - 3, 20, 100);
    }
  });

  const alertId = `msg_leader_cohesion_${player.id}_${career.currentDate}`;
  if (!career.inbox.some((m) => m.id === alertId)) {
    career.inbox.unshift({
      id: alertId,
      date: career.currentDate,
      read: false,
      category: 'Staff',
      senderName: 'Assistant Manager',
      senderRoleId: 'Asisten Manajer · Dinamika Ruang Ganti',
      senderRoleEn: 'Assistant Manager · Dressing Room Dynamics',
      titleId: `Reaksi Ruang Ganti: ${player.name} (Team Leader) Dilepas`,
      titleEn: `Dressing Room Reaction: Team Leader ${player.name} Departed`,
      bodyId: `Keputusan Anda ${actionId} sosok panutan ruang ganti ${player.name} memicu kegelisahan di kalangan pemain senior. Kohesi Tim turun sementara sebesar -8% selama 2 pekan (hingga ${penaltyUntil}) sembari struktur kepemimpinan baru beradaptasi.`,
      bodyEn: `Your decision to move on from dressing-room leader ${player.name} (${actionEn}) has unsettled several senior teammates. Team Cohesion drops by -8% for the next 2 weeks (until ${penaltyUntil}) while the leadership group stabilizes.`,
      relatedPlayerId: player.id,
      relatedClubId: userClub.id,
    });
  }
  return true;
}

export interface ClubDynamicsContext {
  recentForm?: Array<'W' | 'D' | 'L'>;
  managerPhilosophyId?: string;
  clubMatchesPlayed?: number;
}

/**
 * Menghitung Piramida Hierarki 4 Lapis (Team Leaders -> Highly Influential -> Influential -> Others)
 * dan 3 Kelompok Sosial Ruang Ganti (Inti Lokal, Geng Muda U-23, Legiun Asing & Bintang).
 * Weights morale and Team Cohesion by Dressing Room Hierarchy, Personality, playing-time
 * expectations, contract status, philosophy alignment, and win/loss streaks.
 */
export function computeClubDynamics30(
  club: Club,
  players: Record<string, Player>,
  prevDynamics?: ClubDynamicsState,
  currentDate?: string,
  context?: ClubDynamicsContext,
): ClubDynamicsState {
  const squad = club
    ? Object.values(players ?? {}).filter((p) => p && p.clubId === club.id && !p.isAcademy)
    : [];

  const scored = squad
    .map((p) => {
      const captainBonus =
        club.setPieceTakers?.captainId === p.id || club.captainOrder?.[0] === p.id
          ? 28
          : club.setPieceTakers?.viceCaptainId === p.id || club.captainOrder?.[1] === p.id
          ? 18
          : 0;
      const roleBonus =
        p.squadRole === 'StarPlayer'
          ? 16
          : p.squadRole === 'ImportantPlayer'
          ? 10
          : p.squadRole === 'RegularStarter'
          ? 5
          : 0;
      const personality = derivePlayerPersonality(p);
      const personalityLeadBonus =
        personality === 'Model Professional'
          ? 6
          : personality === 'Driven'
          ? 4
          : personality === 'Diva'
          ? -3
          : personality === 'Temperamental'
          ? -2
          : 0;
      const influenceScore =
        captainBonus +
        roleBonus +
        personalityLeadBonus +
        (p.attributes?.determination ?? 10) * 1.4 +
        (p.ca ?? 60) * 0.45 +
        Math.min(14, Math.max(0, (p.age ?? 24) - 20)) * 1.1;
      return { player: p, score: influenceScore };
    })
    .sort((a, b) => b.score - a.score);

  const teamLeaderIds = scored.slice(0, 3).map((s) => s.player.id);
  const highlyInfluentialIds = scored.slice(3, 8).map((s) => s.player.id);
  const influentialIds = scored.slice(8, 15).map((s) => s.player.id);
  const otherPlayerIds = scored.slice(15).map((s) => s.player.id);

  const leaderSet = new Set(teamLeaderIds);
  const keyPlayerSet = new Set(highlyInfluentialIds);
  const regularSet = new Set(influentialIds);

  const hierarchy: SquadHierarchyPyramid = {
    teamLeaderIds,
    highlyInfluentialIds,
    influentialIds,
    otherPlayerIds,
  };

  // Partition into 3 realistic dressing room social groups
  const coreDomestic: Player[] = [];
  const youthClique: Player[] = [];
  const foreignSenior: Player[] = [];

  for (const p of squad) {
    if (p.isForeign) {
      foreignSenior.push(p);
    } else if (p.age <= 22) {
      youthClique.push(p);
    } else {
      coreDomestic.push(p);
    }
  }

  const buildGroup = (
    id: SquadSocialGroup['id'],
    nameId: string,
    nameEn: string,
    descId: string,
    descEn: string,
    members: Player[],
  ): SquadSocialGroup => {
    const avgMorale = members.length
      ? Math.round(members.reduce((s, p) => s + (p.morale ?? 72), 0) / members.length)
      : 72;
    const avgTrust = members.length
      ? Math.round(members.reduce((s, p) => s + (p.managerTrust ?? 72), 0) / members.length)
      : 72;
    const leader = [...members].sort((a, b) => b.ca + b.age - (a.ca + a.age))[0];
    return {
      id,
      nameId,
      nameEn,
      descId,
      descEn,
      harmony: clamp(avgMorale, 20, 99),
      managerAlignment: clamp(avgTrust, 20, 99),
      memberIds: members.map((m) => m.id),
      leaderId: leader?.id,
    };
  };

  const socialGroups: SquadSocialGroup[] = [
    buildGroup(
      'CORE_DOMESTIC',
      'Inti Lokal',
      'Core Domestic Group',
      'Tulang punggung pemain lokal senior yang menjaga identitas & disiplin ruang ganti.',
      'Established domestic core setting standards and dressing-room culture.',
      coreDomestic,
    ),
    buildGroup(
      'YOUTH_CLIQUE',
      'Geng Muda U-23',
      'Youth & U-23 Clique',
      'Pemain muda & lulusan akademi yang haus menit bermain dan pembuktian.',
      'Energetic U-23 prospects and academy graduates pushing for minutes.',
      youthClique,
    ),
    buildGroup(
      'FOREIGN_SENIOR',
      'Legiun Asing & Bintang',
      'Foreign Legion & Marquee',
      'Pemain asing & bintang ekspatriat yang menuntut ambisi gelar dan standar profesional.',
      'Foreign signings and marquee veterans expecting ambition and clarity.',
      foreignSenior,
    ),
  ];

  // Hierarchy-weighted morale, personality stability, playing-time expectations & contract status
  const matchesPlayed = Math.max(0, context?.clubMatchesPlayed ?? 0);
  let weightedMoraleSum = 0;
  let weightedTrustSum = 0;
  let totalWeight = 0;
  let personalityCohesionDelta = 0;

  for (const p of squad) {
    const hierarchyWeight = leaderSet.has(p.id)
      ? 2.0
      : keyPlayerSet.has(p.id)
      ? 1.5
      : regularSet.has(p.id)
      ? 1.0
      : 0.65;
    const personality = derivePlayerPersonality(p);
    let effectiveMorale = p.morale ?? 72;

    // Playing-time expectation impact (when >= 4 competitive matches played)
    if (matchesPlayed >= 4 && (p.injuryDays ?? 0) === 0) {
      const appRatio = (p.seasonStats?.apps ?? 0) / matchesPlayed;
      const expectedRatio =
        p.squadRole === 'StarPlayer'
          ? 0.72
          : p.squadRole === 'ImportantPlayer'
          ? 0.55
          : p.squadRole === 'RegularStarter'
          ? 0.38
          : 0.15;
      if (appRatio < expectedRatio - 0.18) {
        const frictionScale =
          personality === 'Diva'
            ? 1.5
            : personality === 'Temperamental'
            ? 1.35
            : personality === 'Model Professional'
            ? 0.55
            : personality === 'Driven'
            ? 0.85
            : 1.0;
        effectiveMorale -= Math.round(6 * frictionScale);
      }
    }

    // Expiring contract uncertainty (< 12 months)
    if ((p.contractYears ?? 2) <= 1 && !p.loanedFromClubId && (p.squadRole === 'StarPlayer' || p.squadRole === 'ImportantPlayer')) {
      effectiveMorale -= personality === 'Diva' ? 5 : personality === 'Model Professional' ? 1 : 3;
    }

    // Personality cohesion influence (Leaders amplify culture)
    const leaderScale = leaderSet.has(p.id) ? 1.5 : keyPlayerSet.has(p.id) ? 1.0 : 0.4;
    if (personality === 'Model Professional') personalityCohesionDelta += 1.4 * leaderScale;
    else if (personality === 'Driven') personalityCohesionDelta += 0.8 * leaderScale;
    else if (personality === 'Temperamental' && effectiveMorale < 65) personalityCohesionDelta -= 1.3 * leaderScale;
    else if (personality === 'Diva' && effectiveMorale < 68) personalityCohesionDelta -= 1.6 * leaderScale;

    weightedMoraleSum += clamp(effectiveMorale, 15, 99) * hierarchyWeight;
    weightedTrustSum += clamp(p.managerTrust ?? 72, 15, 99) * hierarchyWeight;
    totalWeight += hierarchyWeight;
  }

  const avgMorale = totalWeight > 0
    ? Math.round(weightedMoraleSum / totalWeight)
    : prevDynamics?.atmosphere ?? 72;
  const avgTrust = totalWeight > 0
    ? Math.round(weightedTrustSum / totalWeight)
    : prevDynamics?.managerSupport ?? 72;

  // Philosophy alignment bonus (Manager's philosophy matches active club tactics)
  const philosophyAligned =
    Boolean(context?.managerPhilosophyId) &&
    Boolean(club?.tactics?.activePhilosophyId) &&
    context!.managerPhilosophyId === club.tactics.activePhilosophyId;
  const philosophyBonus = philosophyAligned ? 4 : 0;

  // Win / loss streak momentum from recent form (last 5 matches)
  const form = (context?.recentForm ?? []).slice(-5);
  let streakDelta = 0;
  if (form.length > 0) {
    const wins = form.filter((r) => r === 'W').length;
    const losses = form.filter((r) => r === 'L').length;
    streakDelta = clamp((wins - losses) * 2, -6, 6);
  }

  const captainProfile = getCaptainLeadershipProfile(club, players);
  const penaltyStillActive =
    typeof prevDynamics?.cohesionPenaltyPct === 'number' &&
    prevDynamics.cohesionPenaltyPct < 0 &&
    (!currentDate ||
      !prevDynamics.cohesionPenaltyUntilDate ||
      currentDate <= prevDynamics.cohesionPenaltyUntilDate);
  const activePenalty = penaltyStillActive ? prevDynamics!.cohesionPenaltyPct! : 0;

  const cohesionBase = Math.round(
    (club?.tactics?.familiarity ?? 70) * 0.42 +
      avgMorale * 0.34 +
      avgTrust * 0.20 +
      captainProfile.cohesionBonus +
      clamp(Math.round(personalityCohesionDelta), -6, 6) +
      philosophyBonus +
      streakDelta +
      activePenalty,
  );

  return {
    atmosphere: clamp(avgMorale, 15, 99),
    cohesion: clamp(Number.isFinite(cohesionBase) ? cohesionBase : 70, 20, 99),
    managerSupport: clamp(avgTrust, 15, 99),
    teamLeaderIds,
    influentialIds: [...highlyInfluentialIds, ...influentialIds],
    lastMeetingDate: prevDynamics?.lastMeetingDate,
    socialGroups,
    hierarchy,
    ...(penaltyStillActive
      ? {
          cohesionPenaltyPct: prevDynamics?.cohesionPenaltyPct,
          cohesionPenaltyUntilDate: prevDynamics?.cohesionPenaltyUntilDate,
          cohesionPenaltyReasonId: prevDynamics?.cohesionPenaltyReasonId,
          cohesionPenaltyReasonEn: prevDynamics?.cohesionPenaltyReasonEn,
        }
      : {}),
  };
}

export interface PromisePreset30 {
  type: PlayerPromiseType;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  targetCount: number;
  durationDays: number;
}

export const PLAYER_PROMISE_PRESETS_30: PromisePreset30[] = [
  {
    type: 'START_MATCHES',
    labelId: 'Beri 3x Starter Berturut-turut',
    labelEn: 'Give 3 League Starts',
    descId: 'Janji menurunkan pemain sebagai starter dalam 3 laga ke depan.',
    descEn: 'Promise to start this player in 3 upcoming fixtures.',
    targetCount: 3,
    durationDays: 35,
  },
  {
    type: 'NEW_CONTRACT',
    labelId: 'Ajukan Perpanjangan Kontrak',
    labelEn: 'Offer Improved Contract',
    descId: 'Berjanji memperbarui kontrak pemain dalam 45 hari ke depan.',
    descEn: 'Promise to renew the player’s contract within 45 days.',
    targetCount: 1,
    durationDays: 45,
  },
  {
    type: 'ALLOW_LOAN_MOVE',
    labelId: 'Izinkan Dipinjamkan untuk Jam Terbang',
    labelEn: 'Allow Loan Move for Minutes',
    descId: 'Janji meminjamkan pemain muda ke klub lain agar berkembang.',
    descEn: 'Promise to send the player on loan for regular football.',
    targetCount: 1,
    durationDays: 40,
  },
  {
    type: 'PROMOTE_TO_FIRST_TEAM',
    labelId: 'Promosikan ke Skuad Utama',
    labelEn: 'Promote to First Team',
    descId: 'Janji mengangkat pemain akademi ke tim senior dalam 30 hari.',
    descEn: 'Promise to promote this academy prospect to the senior squad.',
    targetCount: 1,
    durationDays: 30,
  },
  {
    type: 'STRENGTHEN_SQUAD',
    labelId: 'Rekrut Pemain Baru di Bursa',
    labelEn: 'Strengthen Squad in Market',
    descId: 'Menyakinkan pemain kunci bahwa klub akan mendatangkan amunisi baru.',
    descEn: 'Reassure a key player that new signings will arrive soon.',
    targetCount: 1,
    durationDays: 60,
  },
  {
    type: 'TOP_FOUR_FINISH',
    labelId: 'Tembus Zona Papan Atas (Top 4)',
    labelEn: 'Push Into Top 4 Zone',
    descId: 'Janji membawa klub bersaing di 4 besar klasemen dalam 60 hari.',
    descEn: 'Promise to guide the club into the league top 4 within 60 days.',
    targetCount: 1,
    durationDays: 60,
  },
];

export function createPlayerPromise30(
  career: CareerState,
  playerId: string,
  type: PlayerPromiseType,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const player = career.players[playerId];
  if (!player || player.clubId !== career.userClubId) {
    return { career, ok: false, messageId: 'Pemain tidak ada di klub Anda.', messageEn: 'Player is not in your club.' };
  }

  const existing = career.playerPromises ?? [];
  if (existing.some((p) => p.playerId === playerId && p.type === type && p.status === 'ACTIVE')) {
    return {
      career,
      ok: false,
      messageId: `Anda sudah memiliki janji aktif yang sama dengan ${player.name}.`,
      messageEn: `You already have this active promise with ${player.name}.`,
    };
  }

  const preset =
    PLAYER_PROMISE_PRESETS_30.find((pr) => pr.type === type) ?? PLAYER_PROMISE_PRESETS_30[0];

  const newPromise: PlayerPromise = {
    id: `prom30_${playerId}_${type}_${Date.now()}`,
    playerId,
    type,
    targetCount: preset.targetCount,
    currentCount: 0,
    createdDate: career.currentDate,
    deadlineDate: addDaysISO(career.currentDate, preset.durationDays),
    status: 'ACTIVE',
    labelId: preset.labelId,
    labelEn: preset.labelEn,
  };

  const nextPlayers = {
    ...career.players,
    [playerId]: {
      ...player,
      morale: clamp(player.morale + 7, 0, 100),
      managerTrust: clamp((player.managerTrust ?? 70) + 5, 0, 100),
    },
  };

  const club = career.clubs[career.userClubId];
  // Immediately clear resolved playing-time concerns when manager commits to rotation or loan move
  const nextConcerns =
    type === 'START_MATCHES' || type === 'ALLOW_LOAN_MOVE'
      ? (career.playerConcerns ?? []).map((c) =>
          c.playerId === playerId && c.category === 'PLAYING_TIME' && !c.resolved
            ? { ...c, resolved: true }
            : c,
        )
      : career.playerConcerns;

  return {
    ok: true,
    messageId: `Janji dibuat dengan ${player.name}: ${preset.labelId} (tenggat ${newPromise.deadlineDate}).`,
    messageEn: `Promise made to ${player.name}: ${preset.labelEn} (deadline ${newPromise.deadlineDate}).`,
    career: {
      ...career,
      players: nextPlayers,
      playerPromises: [newPromise, ...existing],
      playerConcerns: nextConcerns,
      clubDynamics: computeClubDynamics30(club, nextPlayers, career.clubDynamics),
    },
  };
}

/**
 * Evaluasi otomatis semua Janji Pemain pada setiap pergantian hari / usai laga:
 * - Mengirim peringatan 7 hari sebelum tenggat
 * - Mencatat status KEPT (+moral, +dukungan) atau BROKEN (-18 moral + efek domino Kelompok Sosial!)
 */
export function evaluatePromisesLifecycle30(career: CareerState, startedPlayerIds?: Set<string>): void {
  const promises = career.playerPromises;
  if (!promises || promises.length === 0) return;

  const userClub = career.clubs[career.userClubId];
  const dynamics = computeClubDynamics30(userClub, career.players, career.clubDynamics);

  for (const pr of promises) {
    if (pr.status !== 'ACTIVE') continue;
    const p = career.players[pr.playerId];
    if (!p) {
      pr.status = 'KEPT';
      continue;
    }

    // Check progress conditions
    if (pr.type === 'START_MATCHES' && startedPlayerIds?.has(p.id)) {
      pr.currentCount += 1;
    } else if (pr.type === 'PROMOTE_TO_FIRST_TEAM' && !p.isAcademy) {
      pr.currentCount = pr.targetCount;
    } else if (pr.type === 'ALLOW_LOAN_MOVE' && p.loanedFromClubId === userClub.id) {
      pr.currentCount = pr.targetCount;
    } else if (pr.type === 'NEW_CONTRACT' && p.contractYears >= 3) {
      pr.currentCount = pr.targetCount;
    } else if (pr.type === 'TOP_FOUR_FINISH') {
      const sameTier = Object.values(career.clubs)
        .filter((c) => c.region !== 'ASIA' && c.tier === userClub.tier && c.group === userClub.group)
        .sort((a, b) => (career.standings[b.id]?.points ?? 0) - (career.standings[a.id]?.points ?? 0));
      const rank = sameTier.findIndex((c) => c.id === userClub.id) + 1;
      if (rank > 0 && rank <= 4) {
        pr.currentCount = pr.targetCount;
      }
    }

    if (pr.currentCount >= pr.targetCount) {
      pr.status = 'KEPT';
      p.morale = clamp(p.morale + 12, 0, 100);
      p.managerTrust = clamp((p.managerTrust ?? 70) + 10, 0, 100);
      career.inbox.unshift({
        id: `inb_prom_kept_${pr.id}`,
        date: career.currentDate,
        read: false,
        category: 'Board',
        senderName: p.name,
        titleId: `Janji Terpenuhi: ${p.name} Puas dengan Kepemimpinan Anda`,
        titleEn: `Promise Kept: ${p.name} Delighted with Your Leadership`,
        bodyId: `${p.name} mengapresiasi komitmen Anda memenuhi janji "${pr.labelId}". Dukungan ruang ganti meningkat.`,
        bodyEn: `${p.name} praised your commitment in fulfilling "${pr.labelEn}". Dressing-room backing rises.`,
      });
      continue;
    }

    const daysLeft = diffDaysISO(career.currentDate, pr.deadlineDate);
    if (daysLeft <= 7 && daysLeft > 0 && !pr.warningSent) {
      pr.warningSent = true;
      career.inbox.unshift({
        id: `inb_prom_warn_${pr.id}`,
        date: career.currentDate,
        read: false,
        category: 'Board',
        senderName: 'Asisten Manajer',
        titleId: `Peringatan Janji (${daysLeft} Hari): ${p.name}`,
        titleEn: `Promise Deadline Warning (${daysLeft}d): ${p.name}`,
        bodyId: `Janji "${pr.labelId}" kepada ${p.name} akan jatuh tempo pada ${pr.deadlineDate} (progres ${pr.currentCount}/${pr.targetCount}).`,
        bodyEn: `Your promise "${pr.labelEn}" to ${p.name} expires on ${pr.deadlineDate} (${pr.currentCount}/${pr.targetCount}).`,
      });
    } else if (daysLeft < 0) {
      pr.status = 'BROKEN';
      p.morale = clamp(p.morale - 18, 10, 100);
      p.managerTrust = clamp((p.managerTrust ?? 70) - 16, 10, 100);

      // Social Group domino contagion!
      const playerGroup = dynamics.socialGroups?.find((g) => g.memberIds.includes(p.id));
      if (playerGroup) {
        for (const mateId of playerGroup.memberIds) {
          if (mateId === p.id) continue;
          const mate = career.players[mateId];
          if (mate) {
            mate.morale = clamp(mate.morale - 5, 15, 100);
            mate.managerTrust = clamp((mate.managerTrust ?? 70) - 4, 15, 100);
          }
        }
      }

      career.inbox.unshift({
        id: `inb_prom_broken_${pr.id}`,
        date: career.currentDate,
        read: false,
        category: 'Board',
        senderName: p.name,
        titleId: `Janji Dilanggar: ${p.name} Kecewa & Ruang Ganti Memanas`,
        titleEn: `Promise Broken: ${p.name} Unhappy & Dressing Room Reacts`,
        bodyId: `${p.name} merasa kecewa karena janji "${pr.labelId}" tidak ditepati hingga tenggat waktu. Rekan satu kelompok sosialnya turut kehilangan kepercayaan.`,
        bodyEn: `${p.name} is upset that "${pr.labelEn}" went unfulfilled by the deadline. Teammates in the same social group also lost trust.`,
      });
    }
  }

  career.clubDynamics = computeClubDynamics30(userClub, career.players, dynamics);
}

// ============================================================================
// Consolidated from sponsorshipEngine.ts
// ============================================================================

export const SPONSOR_SLOT_ORDER: SponsorSlotType[] = [
  'FRONT_OF_SHIRT',
  'KIT_APPAREL',
  'SLEEVE',
  'TRAINING_BACK',
  'STADIUM_PARTNER',
];

export const SPONSOR_SLOT_META: Record<
  SponsorSlotType,
  {
    labelId: string;
    labelEn: string;
    shortId: string;
    shortEn: string;
    dealType: SponsorDeal['type'];
    valueRatio: number;
    descId: string;
    descEn: string;
  }
> = {
  FRONT_OF_SHIRT: {
    labelId: 'Sponsor Utama Dada',
    labelEn: 'Front-of-Shirt Partner',
    shortId: 'Dada Jersey',
    shortEn: 'Front Shirt',
    dealType: 'Main Kit',
    valueRatio: 1.0,
    descId: 'Logo utama di bagian depan jersey kandang & tandang klub.',
    descEn: 'Primary brand placement across the chest of home & away kits.',
  },
  KIT_APPAREL: {
    labelId: 'Apparel Resmi Jersey',
    labelEn: 'Official Kit Apparel',
    shortId: 'Apparel',
    shortEn: 'Apparel',
    dealType: 'Apparel',
    valueRatio: 0.56,
    descId: 'Pemasok resmi jersey pertandingan, kit latihan, dan royalti merchandise.',
    descEn: 'Official matchwear, training range manufacturer, and retail royalties.',
  },
  SLEEVE: {
    labelId: 'Sponsor Lengan Jersey',
    labelEn: 'Sleeve Sponsor',
    shortId: 'Lengan',
    shortEn: 'Sleeve',
    dealType: 'Sleeve',
    valueRatio: 0.34,
    descId: 'Penempatan logo komersial eksklusif pada lengan kanan & kiri jersey.',
    descEn: 'High-visibility commercial patch on the matchday jersey sleeves.',
  },
  TRAINING_BACK: {
    labelId: 'Punggung & Kit Latihan',
    labelEn: 'Back-of-Shirt & Training',
    shortId: 'Latihan/Punggung',
    shortEn: 'Training/Back',
    dealType: 'Training Kit',
    valueRatio: 0.38,
    descId: 'Branding punggung jersey & seluruh perlengkapan sesi latihan harian.',
    descEn: 'Back-of-shirt placement and full daily training complex apparel.',
  },
  STADIUM_PARTNER: {
    labelId: 'Mitra Stadion & LED',
    labelEn: 'Stadium & LED Partner',
    shortId: 'Stadion',
    shortEn: 'Stadium',
    dealType: 'Stadium',
    valueRatio: 0.52,
    descId: 'Hak penamaan tribun, papan LED pinggir lapangan, dan aktivasi hari laga.',
    descEn: 'Perimeter LED boards, stand naming rights, and matchday activations.',
  },
};

export type SponsorMarketRegion = 'GLOBAL' | 'EUROPE' | 'ASIA' | 'IDN';

export interface RealSponsorBrandSeed {
  brandName: string;
  slots: SponsorSlotType[];
  sectorId: string;
  sectorEn: string;
  brandColor: string;
  accentColor: string;
  prestige: SponsorPrestigeTier;
  minReputation: number;
  valueMult: number;
  markets: SponsorMarketRegion[];
}

export const REAL_SPONSOR_BRANDS: RealSponsorBrandSeed[] = [
  // ==================== GLOBAL & EUROPEAN PARTNERS ====================
  {
    brandName: 'Fly Emirates',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Maskapai Global',
    sectorEn: 'Global Aviation',
    brandColor: '#D71921',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 72,
    valueMult: 1.56,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Etihad Airways',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Maskapai Global',
    sectorEn: 'Global Aviation',
    brandColor: '#8B6F4E',
    accentColor: '#FDE68A',
    prestige: 'Global',
    minReputation: 74,
    valueMult: 1.58,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Qatar Airways',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Maskapai Global',
    sectorEn: 'Global Aviation',
    brandColor: '#5C0632',
    accentColor: '#F59E0B',
    prestige: 'Global',
    minReputation: 70,
    valueMult: 1.5,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Standard Chartered',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Internasional',
    sectorEn: 'International Banking',
    brandColor: '#0072AA',
    accentColor: '#21AA47',
    prestige: 'Global',
    minReputation: 70,
    valueMult: 1.44,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Allianz',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'SLEEVE'],
    sectorId: 'Asuransi & Finansial',
    sectorEn: 'Global Insurance & Finance',
    brandColor: '#003781',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 68,
    valueMult: 1.42,
    markets: ['GLOBAL', 'EUROPE'],
  },
  {
    brandName: 'Spotify',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Streaming Audio Global',
    sectorEn: 'Global Audio Streaming',
    brandColor: '#1DB954',
    accentColor: '#111827',
    prestige: 'Global',
    minReputation: 72,
    valueMult: 1.48,
    markets: ['GLOBAL', 'EUROPE'],
  },
  {
    brandName: 'Deutsche Telekom',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Telekomunikasi Eropa',
    sectorEn: 'European Telecom',
    brandColor: '#E20074',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 66,
    valueMult: 1.38,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Santander',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'SLEEVE'],
    sectorId: 'Perbankan Eropa',
    sectorEn: 'European Banking',
    brandColor: '#EC0000',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 64,
    valueMult: 1.34,
    markets: ['EUROPE'],
  },
  {
    brandName: 'DHL Express',
    slots: ['TRAINING_BACK', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Logistik Global',
    sectorEn: 'Global Logistics',
    brandColor: '#FFCC00',
    accentColor: '#D40511',
    prestige: 'Global',
    minReputation: 58,
    valueMult: 1.26,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Heineken 0.0',
    slots: ['STADIUM_PARTNER', 'SLEEVE'],
    sectorId: 'Minuman Global',
    sectorEn: 'Global Beverage',
    brandColor: '#008200',
    accentColor: '#EF4444',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.28,
    markets: ['GLOBAL', 'EUROPE'],
  },
  {
    brandName: 'Red Bull',
    slots: ['FRONT_OF_SHIRT', 'TRAINING_BACK', 'STADIUM_PARTNER'],
    sectorId: 'Minuman Energi Global',
    sectorEn: 'Global Energy Drink',
    brandColor: '#0C1E42',
    accentColor: '#DB0A40',
    prestige: 'Global',
    minReputation: 62,
    valueMult: 1.36,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'SAP Cloud',
    slots: ['FRONT_OF_SHIRT', 'TRAINING_BACK', 'SLEEVE'],
    sectorId: 'Teknologi Enterprise',
    sectorEn: 'Enterprise Tech',
    brandColor: '#008FD3',
    accentColor: '#FACC15',
    prestige: 'Global',
    minReputation: 62,
    valueMult: 1.3,
    markets: ['EUROPE', 'GLOBAL'],
  },
  {
    brandName: 'Pirelli',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Otomotif & Ban Eropa',
    sectorEn: 'Automotive & Tires',
    brandColor: '#111827',
    accentColor: '#FACC15',
    prestige: 'Regional',
    minReputation: 58,
    valueMult: 1.24,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Volkswagen',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Otomotif Eropa',
    sectorEn: 'European Automotive',
    brandColor: '#001E50',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.3,
    markets: ['EUROPE'],
  },
  {
    brandName: 'AXA',
    slots: ['TRAINING_BACK', 'SLEEVE', 'FRONT_OF_SHIRT'],
    sectorId: 'Asuransi Eropa',
    sectorEn: 'European Insurance',
    brandColor: '#00008F',
    accentColor: '#EF4444',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.28,
    markets: ['EUROPE', 'GLOBAL'],
  },
  {
    brandName: 'Philips',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Elektronik Eropa',
    sectorEn: 'European Electronics',
    brandColor: '#0B5ED7',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 54,
    valueMult: 1.18,
    markets: ['EUROPE'],
  },
  {
    brandName: 'BNP Paribas',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Eropa',
    sectorEn: 'European Banking',
    brandColor: '#00915A',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 56,
    valueMult: 1.2,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Vodafone',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'TRAINING_BACK'],
    sectorId: 'Telekomunikasi Eropa',
    sectorEn: 'European Telecom',
    brandColor: '#E60000',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 52,
    valueMult: 1.16,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Booking.com',
    slots: ['SLEEVE', 'TRAINING_BACK', 'STADIUM_PARTNER'],
    sectorId: 'Travel Digital Global',
    sectorEn: 'Global Travel Tech',
    brandColor: '#003580',
    accentColor: '#009FE3',
    prestige: 'Global',
    minReputation: 54,
    valueMult: 1.22,
    markets: ['EUROPE', 'GLOBAL'],
  },
  {
    brandName: 'HP Enterprise',
    slots: ['SLEEVE', 'TRAINING_BACK', 'FRONT_OF_SHIRT'],
    sectorId: 'Teknologi Global',
    sectorEn: 'Global Technology',
    brandColor: '#0096D6',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.28,
    markets: ['EUROPE', 'GLOBAL'],
  },
  {
    brandName: 'AIA',
    slots: ['FRONT_OF_SHIRT', 'TRAINING_BACK'],
    sectorId: 'Asuransi Asia Pasifik',
    sectorEn: 'Asia-Pacific Insurance',
    brandColor: '#D31145',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 64,
    valueMult: 1.38,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },

  // ==================== ASIA & PACIFIC POWERHOUSES ====================
  {
    brandName: 'Toyota',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Otomotif Global',
    sectorEn: 'Global Automotive',
    brandColor: '#EB0A1E',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 58,
    valueMult: 1.34,
    markets: ['GLOBAL', 'ASIA'],
  },
  {
    brandName: 'Hyundai',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'SLEEVE'],
    sectorId: 'Otomotif & EV Global',
    sectorEn: 'Global Mobility & EV',
    brandColor: '#002C5F',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 58,
    valueMult: 1.34,
    markets: ['GLOBAL', 'ASIA', 'EUROPE'],
  },
  {
    brandName: 'Rakuten',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'TRAINING_BACK'],
    sectorId: 'E-Commerce & Fintech Asia',
    sectorEn: 'Asian E-Commerce & Tech',
    brandColor: '#BF0000',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.32,
    markets: ['ASIA', 'EUROPE'],
  },
  {
    brandName: 'Samsung',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Elektronik Global',
    sectorEn: 'Global Electronics',
    brandColor: '#1428A0',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 62,
    valueMult: 1.38,
    markets: ['GLOBAL', 'ASIA', 'EUROPE'],
  },
  {
    brandName: 'Sony',
    slots: ['SLEEVE', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Hiburan & Teknologi',
    sectorEn: 'Entertainment & Tech',
    brandColor: '#0F172A',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.32,
    markets: ['GLOBAL', 'ASIA', 'EUROPE'],
  },
  {
    brandName: 'Aramco',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Energi Global',
    sectorEn: 'Global Energy',
    brandColor: '#00733B',
    accentColor: '#00A3E0',
    prestige: 'Global',
    minReputation: 66,
    valueMult: 1.54,
    markets: ['ASIA', 'GLOBAL'],
  },
  {
    brandName: 'BYD Auto',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Kendaraan Listrik Asia',
    sectorEn: 'Electric Mobility',
    brandColor: '#1E293B',
    accentColor: '#EF4444',
    prestige: 'Regional',
    minReputation: 54,
    valueMult: 1.24,
    markets: ['ASIA', 'EUROPE'],
  },
  {
    brandName: 'Ping An',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Finansial Asia Timur',
    sectorEn: 'East Asian Finance',
    brandColor: '#FF6600',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 54,
    valueMult: 1.22,
    markets: ['ASIA'],
  },
  {
    brandName: 'Grab',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Mobilitas ASEAN',
    sectorEn: 'ASEAN Mobility',
    brandColor: '#00B14F',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 46,
    valueMult: 1.18,
    markets: ['ASIA', 'IDN'],
  },
  {
    brandName: 'AirAsia',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE'],
    sectorId: 'Penerbangan Regional',
    sectorEn: 'Regional Aviation',
    brandColor: '#E11D48',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 48,
    valueMult: 1.2,
    markets: ['ASIA', 'IDN'],
  },
  {
    brandName: 'Shopee',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'TRAINING_BACK'],
    sectorId: 'E-Commerce ASEAN',
    sectorEn: 'ASEAN E-Commerce',
    brandColor: '#EE4D2D',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 44,
    valueMult: 1.18,
    markets: ['ASIA', 'IDN'],
  },
  {
    brandName: 'Traveloka',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Perjalanan Digital',
    sectorEn: 'Travel Tech',
    brandColor: '#0194F3',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 44,
    valueMult: 1.14,
    markets: ['ASIA', 'IDN'],
  },
  {
    brandName: 'J&T Express',
    slots: ['SLEEVE', 'TRAINING_BACK'],
    sectorId: 'Logistik Cepat',
    sectorEn: 'Express Logistics',
    brandColor: '#DC2626',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 38,
    valueMult: 1.04,
    markets: ['ASIA', 'IDN'],
  },

  // ==================== INDONESIAN NATIONAL PARTNERS ====================
  {
    brandName: 'Indofood',
    slots: ['FRONT_OF_SHIRT', 'TRAINING_BACK'],
    sectorId: 'Makanan & Minuman',
    sectorEn: 'Food & Beverage',
    brandColor: '#004B93',
    accentColor: '#E31E24',
    prestige: 'National',
    minReputation: 50,
    valueMult: 1.18,
    markets: ['IDN'],
  },
  {
    brandName: 'Bank Mandiri',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Korporasi',
    sectorEn: 'Corporate Banking',
    brandColor: '#003D79',
    accentColor: '#FFB81C',
    prestige: 'National',
    minReputation: 54,
    valueMult: 1.24,
    markets: ['IDN'],
  },
  {
    brandName: 'Bank BCA',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Digital',
    sectorEn: 'Digital Banking',
    brandColor: '#0060AF',
    accentColor: '#FFFFFF',
    prestige: 'National',
    minReputation: 56,
    valueMult: 1.26,
    markets: ['IDN'],
  },
  {
    brandName: 'BRI',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Nasional',
    sectorEn: 'National Banking',
    brandColor: '#00529C',
    accentColor: '#F37021',
    prestige: 'National',
    minReputation: 52,
    valueMult: 1.22,
    markets: ['IDN'],
  },
  {
    brandName: 'Pertamina',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Energi Nasional',
    sectorEn: 'National Energy',
    brandColor: '#005EB8',
    accentColor: '#ED1C24',
    prestige: 'National',
    minReputation: 54,
    valueMult: 1.24,
    markets: ['IDN'],
  },
  {
    brandName: 'Telkomsel',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Telekomunikasi',
    sectorEn: 'Telecommunications',
    brandColor: '#E11D48',
    accentColor: '#1E293B',
    prestige: 'National',
    minReputation: 48,
    valueMult: 1.16,
    markets: ['IDN'],
  },
  {
    brandName: 'Gojek',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'TRAINING_BACK'],
    sectorId: 'Teknologi & Superapp',
    sectorEn: 'Tech & Superapp',
    brandColor: '#00AA13',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 48,
    valueMult: 1.18,
    markets: ['IDN', 'ASIA'],
  },
  {
    brandName: 'Le Minerale',
    slots: ['SLEEVE', 'TRAINING_BACK', 'STADIUM_PARTNER'],
    sectorId: 'Air Mineral & Hidrasi',
    sectorEn: 'Hydration Partner',
    brandColor: '#0284C7',
    accentColor: '#38BDF8',
    prestige: 'National',
    minReputation: 34,
    valueMult: 0.96,
    markets: ['IDN'],
  },

  // ==================== KIT APPAREL (GLOBAL, EUROPEAN, ASIAN) ====================
  {
    brandName: 'Adidas',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Global Elite',
    sectorEn: 'Elite Global Sportswear',
    brandColor: '#000000',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 64,
    valueMult: 1.48,
    markets: ['GLOBAL', 'EUROPE', 'ASIA', 'IDN'],
  },
  {
    brandName: 'Nike',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Global Elite',
    sectorEn: 'Elite Global Sportswear',
    brandColor: '#111827',
    accentColor: '#10B981',
    prestige: 'Global',
    minReputation: 64,
    valueMult: 1.48,
    markets: ['GLOBAL', 'EUROPE', 'ASIA', 'IDN'],
  },
  {
    brandName: 'Puma',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Global',
    sectorEn: 'Global Sportswear',
    brandColor: '#111827',
    accentColor: '#FACC15',
    prestige: 'Global',
    minReputation: 58,
    valueMult: 1.38,
    markets: ['GLOBAL', 'EUROPE', 'ASIA', 'IDN'],
  },
  {
    brandName: 'New Balance',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Global',
    sectorEn: 'Global Sportswear',
    brandColor: '#CF0A2C',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 56,
    valueMult: 1.32,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Castore',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Performa Eropa',
    sectorEn: 'European Performance Wear',
    brandColor: '#0F172A',
    accentColor: '#E2E8F0',
    prestige: 'Regional',
    minReputation: 52,
    valueMult: 1.24,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Macron',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Italia & Eropa',
    sectorEn: 'Italian & European Sportswear',
    brandColor: '#1E3A8A',
    accentColor: '#38BDF8',
    prestige: 'Regional',
    minReputation: 48,
    valueMult: 1.18,
    markets: ['EUROPE', 'ASIA'],
  },
  {
    brandName: 'Umbro',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Klasik Eropa',
    sectorEn: 'Heritage Sportswear',
    brandColor: '#0F172A',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 45,
    valueMult: 1.15,
    markets: ['EUROPE', 'ASIA'],
  },
  {
    brandName: 'Kappa',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Italia',
    sectorEn: 'Italian Sportswear',
    brandColor: '#111827',
    accentColor: '#EF4444',
    prestige: 'Regional',
    minReputation: 46,
    valueMult: 1.16,
    markets: ['EUROPE', 'ASIA'],
  },
  {
    brandName: 'Joma',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Spanyol',
    sectorEn: 'Spanish Sportswear',
    brandColor: '#1E293B',
    accentColor: '#38BDF8',
    prestige: 'Regional',
    minReputation: 44,
    valueMult: 1.12,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Mizuno',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Jepang',
    sectorEn: 'Japanese Sportswear',
    brandColor: '#00205B',
    accentColor: '#38BDF8',
    prestige: 'Regional',
    minReputation: 50,
    valueMult: 1.24,
    markets: ['ASIA', 'EUROPE', 'IDN'],
  },
  {
    brandName: 'ASICS',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Performa Asia',
    sectorEn: 'Asian Performance Wear',
    brandColor: '#001E62',
    accentColor: '#60A5FA',
    prestige: 'Regional',
    minReputation: 48,
    valueMult: 1.22,
    markets: ['ASIA', 'GLOBAL'],
  },
  {
    brandName: 'Kelme',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Eropa-Asia',
    sectorEn: 'International Sportswear',
    brandColor: '#1E40AF',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 42,
    valueMult: 1.14,
    markets: ['ASIA', 'EUROPE', 'IDN'],
  },
  {
    brandName: 'SPECS',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Nasional',
    sectorEn: 'National Sportswear',
    brandColor: '#0F172A',
    accentColor: '#38BDF8',
    prestige: 'National',
    minReputation: 34,
    valueMult: 1.04,
    markets: ['IDN'],
  },
  {
    brandName: 'Erspo',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Olahraga',
    sectorEn: 'Regional Sportswear',
    brandColor: '#111827',
    accentColor: '#EF4444',
    prestige: 'National',
    minReputation: 40,
    valueMult: 1.1,
    markets: ['IDN'],
  },
];

export const CLUB_AUTHENTIC_SPONSORS: Record<string, Partial<Record<SponsorSlotType, string>>> = {};

function findBrand(brandName: string): RealSponsorBrandSeed | undefined {
  return REAL_SPONSOR_BRANDS.find((b) => b.brandName.toLowerCase() === brandName.toLowerCase());
}

function getClubMarketRegion(club: Club): SponsorMarketRegion {
  if (club.nationId === 'IDN') return 'IDN';
  if (club.confederation === 'EUROPE' || club.region === 'EUROPE') return 'EUROPE';
  if (club.confederation === 'ASIA' || club.region === 'ASIA') return 'ASIA';
  return 'IDN';
}

function brandMatchesClubMarket(brand: RealSponsorBrandSeed, club: Club): boolean {
  const clubMarket = getClubMarketRegion(club);
  if (brand.markets.includes('GLOBAL')) return true;
  if (brand.markets.includes(clubMarket)) return true;
  if (clubMarket === 'IDN' && brand.markets.includes('ASIA')) return true;
  return false;
}

function getLeagueDisplayName(club: Club): string {
  if (club.worldLeagueId) return getLeagueMeta(club.worldLeagueId).name;
  return club.tier === 'LIGA_1' ? 'Division 1' : club.tier === 'LIGA_2' ? 'Division 2' : 'Division 3';
}

function getDomesticCupName(club: Club): { id: string; en: string } {
  if (club.nationId) {
    const n = getNationById(club.nationId);
    return { id: n.domesticCupNameId, en: n.domesticCupNameEn };
  }
  return { id: 'Piala Domestik', en: 'Domestic Cup' };
}

function getTargetForClub(
  club: Club,
  slot: SponsorSlotType,
): { targetKey: SponsorTargetKey; id: string; en: string } {
  const leagueName = getLeagueDisplayName(club);
  const cupName = getDomesticCupName(club);
  const isDiv1 = club.division === 1 || club.tier === 'LIGA_1';

  if (slot === 'STADIUM_PARTNER') {
    return {
      targetKey: 'ATTENDANCE_65',
      id: 'Jaga rata-rata kehadiran stadion di atas 65%',
      en: 'Maintain average stadium attendance above 65%',
    };
  }
  if (slot === 'SLEEVE') {
    return {
      targetKey: 'CUP_RUN',
      id: `Tembus minimal Perempat Final ${cupName.id}`,
      en: `Reach at least the Quarter-Finals of the ${cupName.en}`,
    };
  }
  if (isDiv1) {
    const meta = club.worldLeagueId ? getLeagueMeta(club.worldLeagueId) : null;
    const topThreshold = meta ? meta.reputationCeiling - 8 : 74;
    const upperThreshold = meta ? (meta.reputationFloor + meta.reputationCeiling) / 2 : 64;

    if (club.reputation >= topThreshold) {
      return {
        targetKey: 'TITLE_CHALLENGE',
        id: `Finis 3 besar ${leagueName} & bersaing di jalur juara`,
        en: `Finish Top 3 in ${leagueName} and mount a title challenge`,
      };
    }
    if (club.reputation >= upperThreshold) {
      return {
        targetKey: 'TOP_FIVE',
        id: `Finis 6 besar klasemen akhir ${leagueName}`,
        en: `Finish in the Top 6 of the ${leagueName} table`,
      };
    }
    return {
      targetKey: 'AVOID_RELEGATION',
      id: `Bertahan aman di kasta tertinggi ${leagueName}`,
      en: `Avoid relegation and retain ${leagueName} status`,
    };
  }

  return club.reputation >= 55
    ? {
        targetKey: 'PROMOTION',
        id: `Raih tiket promosi dari ${leagueName} atau finis 3 besar`,
        en: `Challenge for promotion from ${leagueName} or finish Top 3`,
      }
    : {
        targetKey: 'AVOID_RELEGATION',
        id: `Amankan posisi papan tengah yang stabil di ${leagueName}`,
        en: `Secure comfortable mid-table stability in ${leagueName}`,
      };
}

function clampTrust(v: number): number {
  return Math.max(15, Math.min(100, Math.round(v)));
}

export function getClubCommercialTrust(club: Club): number {
  return clampTrust(club.finances.commercialTrust ?? 76);
}

export function evaluateSponsorSelectionReasons(
  brand: RealSponsorBrandSeed,
  club: Club,
  slot: SponsorSlotType,
): {
  reasonsId: string[];
  reasonsEn: string[];
  matchScore: number;
  regionalAffinity: boolean;
} {
  const clubMarket = getClubMarketRegion(club);
  const regional = brand.markets.includes(clubMarket) && !brand.markets.includes('GLOBAL');
  const trust = getClubCommercialTrust(club);
  const cap = club.finances.stadiumCapacity;
  const slotMeta = SPONSOR_SLOT_META[slot];
  const leagueName = getLeagueDisplayName(club);
  const reasonsId: string[] = [];
  const reasonsEn: string[] = [];

  let score = 58;

  if (regional) {
    score += 16;
    reasonsId.push(
      `Kesesuaian pasar regional di ${club.city}: ${brand.brandName} membidik audiens utama ${club.shortName} di ${leagueName}.`,
    );
    reasonsEn.push(
      `Strong regional market fit in ${club.city}: ${brand.brandName} targets ${club.shortName}'s core audience in ${leagueName}.`,
    );
  } else if (brand.prestige === 'Global') {
    score += club.reputation >= 72 ? 16 : 8;
    reasonsId.push(
      `Eksposur siaran global & kontinental: reputasi ${club.name} (${club.reputation}/100) selaras dengan posisi brand global ${brand.brandName}.`,
    );
    reasonsEn.push(
      `Global & continental broadcast reach: ${club.name}'s reputation (${club.reputation}/100) aligns with ${brand.brandName}'s global positioning.`,
    );
  } else {
    score += 10;
    reasonsId.push(
      `Kesesuaian sektor ${brand.sectorId} untuk visibilitas ${slotMeta.shortId} pada siaran ${leagueName}.`,
    );
    reasonsEn.push(
      `${brand.sectorEn} category alignment for ${slotMeta.shortEn} visibility across ${leagueName} broadcasts.`,
    );
  }

  if (cap >= 35_000) {
    score += 12;
    reasonsId.push(
      `Kapasitas stadion besar (${cap.toLocaleString('id-ID')} kursi) di ${club.stadium} menjamin impresi LED & tribun tinggi setiap laga kandang.`,
    );
    reasonsEn.push(
      `Major stadium footprint (${cap.toLocaleString('en-US')} seats at ${club.stadium}) guarantees high matchday LED & crowd impressions.`,
    );
  } else if (cap >= 15_000) {
    score += 7;
    reasonsId.push(
      `Basis suporter loyal di ${club.stadium} (${cap.toLocaleString('id-ID')} kursi) memberi aktivasi hari laga yang stabil.`,
    );
    reasonsEn.push(
      `Loyal matchday audience at ${club.stadium} (${cap.toLocaleString('en-US')} capacity) offers reliable local activation.`,
    );
  } else {
    score += 3;
    reasonsId.push(
      `Kemitraan komunitas efisien di ${club.city} dengan biaya aktivasi terukur di segmen ${leagueName}.`,
    );
    reasonsEn.push(
      `Cost-efficient community sponsorship in ${club.city} tailored to ${leagueName} exposure.`,
    );
  }

  if (trust >= 78) {
    score += 10;
    reasonsId.push(
      `Rekam jejak komersial klub sangat terpercaya (Indeks Kepercayaan ${trust}/100) — brand berani menawarkan komitmen multi-musim.`,
    );
    reasonsEn.push(
      `High commercial reliability (Trust Index ${trust}/100) — brand is confident offering multi-season stability.`,
    );
  } else if (trust < 58) {
    score -= 12;
    reasonsId.push(
      `Catatan pemutusan kontrak dini menurunkan Indeks Kepercayaan (${trust}/100); nilai penawaran didiskon untuk mitigasi risiko.`,
    );
    reasonsEn.push(
      `Prior early contract termination lowered Trust Index (${trust}/100); offer valuation includes a risk discount.`,
    );
  } else {
    score += 6;
    reasonsId.push(
      `Stabilitas proyek olahraga ${club.shortName} (kepercayaan direksi ${club.boardConfidence}%) sesuai profil investasi ${brand.brandName}.`,
    );
    reasonsEn.push(
      `Sporting stability at ${club.shortName} (${club.boardConfidence}% board backing) matches ${brand.brandName}'s ROI profile.`,
    );
  }

  return {
    reasonsId,
    reasonsEn,
    matchScore: Math.max(35, Math.min(99, Math.round(score))),
    regionalAffinity: regional,
  };
}

export interface SponsorEarlyTerminationCalc {
  isLocked: boolean;
  existingBrandName: string;
  yearsRemaining: number;
  remainingContractValue: number;
  buyoutPenalty: number;
  trustPenalty: number;
  repPenalty: number;
  cooldownSeasons: number;
  netCashImpact: number;
  canAfford: boolean;
}

export function computeSponsorEarlyTermination(
  existingDeal: SponsorDeal | undefined,
  offer: SponsorOffer,
  clubBalance: number,
): SponsorEarlyTerminationCalc {
  const isRenewal =
    Boolean(offer.isLoyaltyRenewal) ||
    (existingDeal != null && existingDeal.brandName.toLowerCase() === offer.brandName.toLowerCase());

  if (!existingDeal || existingDeal.yearsRemaining <= 0 || isRenewal) {
    return {
      isLocked: false,
      existingBrandName: existingDeal?.brandName ?? '',
      yearsRemaining: 0,
      remainingContractValue: 0,
      buyoutPenalty: 0,
      trustPenalty: 0,
      repPenalty: 0,
      cooldownSeasons: 0,
      netCashImpact: offer.signingBonus,
      canAfford: true,
    };
  }

  const remainingContractValue = existingDeal.annualValue * existingDeal.yearsRemaining;
  const buyoutPenalty = Math.max(
    100_000_000,
    Math.round((remainingContractValue * 0.65) / 25_000_000) * 25_000_000,
  );
  const netCashImpact = offer.signingBonus - buyoutPenalty;
  const canAfford = clubBalance + netCashImpact >= 0 && clubBalance >= Math.round(buyoutPenalty * 0.5);

  return {
    isLocked: true,
    existingBrandName: existingDeal.brandName,
    yearsRemaining: existingDeal.yearsRemaining,
    remainingContractValue,
    buyoutPenalty,
    trustPenalty: 18,
    repPenalty: 2,
    cooldownSeasons: 2,
    netCashImpact,
    canAfford,
  };
}

function computeBaseAnnualValue(
  club: Club,
  slot: SponsorSlotType,
  valueMult: number,
  commercialBoostPct = 0,
  commercialTrust = 76,
  regionalAffinity = false,
): number {
  const econScale = getClubEconomicScale(club);
  const baseFront = (2_400_000_000 + Math.max(0, club.reputation - 45) * 115_000_000) * econScale;
  const slotRatio = SPONSOR_SLOT_META[slot].valueRatio;
  const boost = 1 + Math.max(0, commercialBoostPct) / 100;
  const trustMult = 0.78 + (clampTrust(commercialTrust) / 100) * 0.34;
  const stadiumMult = 0.92 + Math.min(0.22, (club.finances.stadiumCapacity / 55_000) * 0.2);
  const regionalMult = regionalAffinity ? 1.06 : 1.0;

  const raw = baseFront * slotRatio * valueMult * boost * trustMult * stadiumMult * regionalMult;
  const step = econScale >= 5 ? 100_000_000 : 25_000_000;
  const floor = Math.max(40_000_000, Math.round(180_000_000 * econScale));
  return Math.max(floor, Math.round(raw / step) * step);
}

export function ensureSponsorDealMetadata(deal: SponsorDeal, club: Club): SponsorDeal {
  const slot = deal.slot ?? 'FRONT_OF_SHIRT';
  const brand = findBrand(deal.brandName) ?? {
    brandName: deal.brandName,
    slots: [slot],
    sectorId: deal.sectorId ?? 'Mitra Komersial',
    sectorEn: deal.sectorEn ?? 'Commercial Partner',
    brandColor: deal.brandColor ?? '#1E293B',
    accentColor: deal.accentColor ?? '#38BDF8',
    prestige: deal.prestige ?? 'Regional',
    minReputation: 50,
    valueMult: 1.0,
    markets: ['GLOBAL'] as SponsorMarketRegion[],
  };
  const evalRes = evaluateSponsorSelectionReasons(brand, club, slot);
  return {
    ...deal,
    slot,
    totalYears: deal.totalYears ?? Math.max(deal.yearsRemaining, 2),
    selectionReasonsId:
      deal.selectionReasonsId && deal.selectionReasonsId.length > 0
        ? deal.selectionReasonsId
        : evalRes.reasonsId,
    selectionReasonsEn:
      deal.selectionReasonsEn && deal.selectionReasonsEn.length > 0
        ? deal.selectionReasonsEn
        : evalRes.reasonsEn,
    matchScore: deal.matchScore ?? evalRes.matchScore,
    regionalAffinity: deal.regionalAffinity ?? evalRes.regionalAffinity,
  };
}

export function buildInitialClubSponsors(
  clubId: string,
  tier: LeagueTier,
  reputation: number,
  rng: () => number,
  city = 'Global',
  stadium = 'Main Stadium',
  stadiumCapacity = 22_000,
  clubContext?: Partial<Club>,
): SponsorDeal[] {
  const usedBrands = new Set<string>();
  const deals: SponsorDeal[] = [];

  const pseudoClub = {
    id: clubId,
    name: clubContext?.name ?? clubId,
    shortName: clubContext?.shortName ?? clubId,
    city,
    stadium,
    tier,
    reputation,
    region: clubContext?.region,
    nationId: clubContext?.nationId,
    confederation: clubContext?.confederation,
    worldLeagueId: clubContext?.worldLeagueId,
    division: clubContext?.division ?? (tier === 'LIGA_1' ? 1 : 2),
    targetPosition: tier === 'LIGA_1' ? 8 : 4,
    boardConfidence: 70,
    finances: {
      stadiumCapacity,
      commercialTrust: 78,
    },
  } as unknown as Club;

  SPONSOR_SLOT_ORDER.forEach((slot, idx) => {
    const marketPool = REAL_SPONSOR_BRANDS.filter(
      (b) =>
        b.slots.includes(slot) &&
        !usedBrands.has(b.brandName) &&
        brandMatchesClubMarket(b, pseudoClub) &&
        b.minReputation <= Math.max(48, reputation + 10),
    );
    const fallbackPool = REAL_SPONSOR_BRANDS.filter(
      (b) => b.slots.includes(slot) && !usedBrands.has(b.brandName),
    );
    const pool = marketPool.length > 0 ? marketPool : fallbackPool;
    const brand = pool[Math.floor(rng() * pool.length)] ?? REAL_SPONSOR_BRANDS[0];
    usedBrands.add(brand.brandName);

    const evalRes = evaluateSponsorSelectionReasons(brand, pseudoClub, slot);
    const annualValue = computeBaseAnnualValue(
      pseudoClub,
      slot,
      brand.valueMult,
      0,
      78,
      evalRes.regionalAffinity,
    );
    const target = getTargetForClub(pseudoClub, slot);
    const yearsRemaining = slot === 'FRONT_OF_SHIRT' ? 2 : slot === 'KIT_APPAREL' ? 2 : 1;

    deals.push({
      id: `sp_${clubId}_${slot.toLowerCase()}_${idx + 1}`,
      brandName: brand.brandName,
      type: SPONSOR_SLOT_META[slot].dealType,
      slot,
      sectorId: brand.sectorId,
      sectorEn: brand.sectorEn,
      brandColor: brand.brandColor,
      accentColor: brand.accentColor,
      prestige: brand.prestige,
      annualValue,
      signingBonus: Math.round((annualValue * 0.1) / 10_000_000) * 10_000_000,
      targetBonus: Math.round((annualValue * 0.18) / 10_000_000) * 10_000_000,
      targetKey: target.targetKey,
      yearsRemaining,
      totalYears: yearsRemaining,
      signedSeason: 1,
      objectiveTextId: target.id,
      objectiveTextEn: target.en,
      selectionReasonsId: evalRes.reasonsId,
      selectionReasonsEn: evalRes.reasonsEn,
      matchScore: evalRes.matchScore,
      regionalAffinity: evalRes.regionalAffinity,
    });
  });

  return deals;
}

export function upgradeLegacySponsors(club: Club): SponsorDeal[] {
  const existing = club.finances.sponsors ?? [];
  const hasFullSlots = SPONSOR_SLOT_ORDER.every((slot) => existing.some((s) => s.slot === slot));
  if (hasFullSlots) {
    // Also detect severely under-scaled global clubs from older saves (e.g. European club with Liga 1 IDR sponsors)
    const expectedMin = computeBaseAnnualValue(club, 'FRONT_OF_SHIRT', 0.8) * 0.35;
    const frontDeal = existing.find((s) => s.slot === 'FRONT_OF_SHIRT');
    if (!club.worldLeagueId || (frontDeal && frontDeal.annualValue >= expectedMin)) {
      return existing.map((deal) => ensureSponsorDealMetadata(deal, club));
    }
  }

  let seed = 7711;
  for (let i = 0; i < club.id.length; i++) {
    seed = (seed * 31 + club.id.charCodeAt(i)) >>> 0;
  }
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return buildInitialClubSponsors(
    club.id,
    club.tier,
    club.reputation,
    rng,
    club.city,
    club.stadium,
    club.finances.stadiumCapacity,
    club,
  );
}

export function generateSponsorOffers(
  club: Club,
  season: number,
  currentDate: string,
  commercialBoostPct = 0,
): SponsorOffer[] {
  let seed = season * 9973 + club.reputation * 131 + Math.round(commercialBoostPct * 17);
  for (let i = 0; i < club.id.length; i++) {
    seed = (seed * 33 + club.id.charCodeAt(i)) >>> 0;
  }
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const activeBySlot = new Map<SponsorSlotType, SponsorDeal>();
  (club.finances.sponsors ?? []).forEach((sp) => {
    if (sp.slot) activeBySlot.set(sp.slot, sp);
  });

  const trust = getClubCommercialTrust(club);
  const cooldowns = club.finances.terminatedSponsorCooldowns ?? {};
  const offers: SponsorOffer[] = [];
  const expiresDate = addDaysISO(currentDate, 45);

  SPONSOR_SLOT_ORDER.forEach((slot) => {
    const existingDeal = activeBySlot.get(slot);
    const activeBrand = existingDeal?.brandName.toLowerCase();

    if (existingDeal && existingDeal.yearsRemaining <= 1 && trust >= 55) {
      const existingBrandDef = findBrand(existingDeal.brandName) ?? {
        brandName: existingDeal.brandName,
        slots: [slot],
        sectorId: existingDeal.sectorId ?? 'Mitra Komersial',
        sectorEn: existingDeal.sectorEn ?? 'Commercial Partner',
        brandColor: existingDeal.brandColor ?? '#1E293B',
        accentColor: existingDeal.accentColor ?? '#38BDF8',
        prestige: existingDeal.prestige ?? 'Regional',
        minReputation: 45,
        valueMult: 1.05,
        markets: ['GLOBAL'] as SponsorMarketRegion[],
      };
      const evalRes = evaluateSponsorSelectionReasons(existingBrandDef, club, slot);
      const renewedAnnual = Math.max(
        Math.round((existingDeal.annualValue * 1.08) / 25_000_000) * 25_000_000,
        computeBaseAnnualValue(
          club,
          slot,
          existingBrandDef.valueMult * 1.08,
          commercialBoostPct,
          trust,
          evalRes.regionalAffinity,
        ),
      );
      const target = getTargetForClub(club, slot);
      offers.push({
        id: `sp_renew_s${season}_${slot.toLowerCase()}_${existingDeal.brandName.replace(/\s+/g, '').toLowerCase()}`,
        slot,
        brandName: existingDeal.brandName,
        sectorId: existingBrandDef.sectorId,
        sectorEn: existingBrandDef.sectorEn,
        brandColor: existingBrandDef.brandColor,
        accentColor: existingBrandDef.accentColor,
        prestige: existingBrandDef.prestige,
        annualValue: renewedAnnual,
        signingBonus: Math.max(25_000_000, Math.round((renewedAnnual * 0.12) / 10_000_000) * 10_000_000),
        targetBonus: Math.max(35_000_000, Math.round((renewedAnnual * 0.2) / 10_000_000) * 10_000_000),
        targetKey: target.targetKey,
        durationYears: 2,
        objectiveTextId: target.id,
        objectiveTextEn: target.en,
        expiresDate,
        selectionReasonsId: [
          `Perpanjangan Loyalitas (+8% nilai): ${existingDeal.brandName} puas dengan performa kemitraan musim ini tanpa denda pemutusan.`,
          ...evalRes.reasonsId.slice(0, 2),
        ],
        selectionReasonsEn: [
          `Loyalty Renewal (+8% value): ${existingDeal.brandName} is satisfied with partnership ROI — zero buyout penalty.`,
          ...evalRes.reasonsEn.slice(0, 2),
        ],
        matchScore: Math.min(99, evalRes.matchScore + 6),
        regionalAffinity: evalRes.regionalAffinity,
        isLoyaltyRenewal: true,
      });
    }

    const isEligibleBrand = (b: RealSponsorBrandSeed) => {
      const lower = b.brandName.toLowerCase();
      if (!b.slots.includes(slot)) return false;
      if (lower === activeBrand) return false;
      if ((cooldowns[lower] ?? 0) > season) return false;
      return true;
    };

    const marketEligible = REAL_SPONSOR_BRANDS.filter(
      (b) =>
        isEligibleBrand(b) &&
        brandMatchesClubMarket(b, club) &&
        b.minReputation <= club.reputation + 14 + Math.round(commercialBoostPct * 0.35),
    );
    const pool =
      marketEligible.length >= 3
        ? marketEligible
        : REAL_SPONSOR_BRANDS.filter((b) => isEligibleBrand(b) && brandMatchesClubMarket(b, club));
    const finalPool = pool.length > 0 ? pool : REAL_SPONSOR_BRANDS.filter((b) => isEligibleBrand(b));

    const scoredPool = [...finalPool].sort((a, b) => {
      const scoreA = a.valueMult + (rng() - 0.5) * 0.4;
      const scoreB = b.valueMult + (rng() - 0.5) * 0.4;
      return scoreB - scoreA;
    });

    const pickCount = existingDeal && existingDeal.yearsRemaining <= 1 && trust >= 55 ? 2 : 3;
    const chosen = scoredPool.slice(0, pickCount);
    chosen.forEach((brand, idx) => {
      const variance = 0.94 + rng() * 0.18;
      const styleAnnualMult = idx === 0 ? 1.08 : idx === 1 ? 0.96 : 1.03;
      const styleSignMult = idx === 1 ? 0.14 : idx === 0 ? 0.1 : 0.08;
      const durationYears = idx === 2 ? 3 : idx === 0 ? 2 : 1;
      const evalRes = evaluateSponsorSelectionReasons(brand, club, slot);

      const annualValue = computeBaseAnnualValue(
        club,
        slot,
        brand.valueMult * variance * styleAnnualMult,
        commercialBoostPct,
        trust,
        evalRes.regionalAffinity,
      );
      const signingBonus = Math.max(
        20_000_000,
        Math.round((annualValue * styleSignMult) / 10_000_000) * 10_000_000,
      );
      const targetBonus = Math.max(
        30_000_000,
        Math.round((annualValue * (idx === 0 ? 0.22 : 0.16)) / 10_000_000) * 10_000_000,
      );
      const target = getTargetForClub(club, slot);

      offers.push({
        id: `sp_off_s${season}_${slot.toLowerCase()}_${idx + 1}_${brand.brandName.replace(/\s+/g, '').toLowerCase()}`,
        slot,
        brandName: brand.brandName,
        sectorId: brand.sectorId,
        sectorEn: brand.sectorEn,
        brandColor: brand.brandColor,
        accentColor: brand.accentColor,
        prestige: brand.prestige,
        annualValue,
        signingBonus,
        targetBonus,
        targetKey: target.targetKey,
        durationYears,
        objectiveTextId: target.id,
        objectiveTextEn: target.en,
        expiresDate,
        selectionReasonsId: evalRes.reasonsId,
        selectionReasonsEn: evalRes.reasonsEn,
        matchScore: evalRes.matchScore,
        regionalAffinity: evalRes.regionalAffinity,
        isLoyaltyRenewal: false,
      });
    });
  });

  return offers;
}

export interface SignSponsorResult {
  career: CareerState;
  ok: boolean;
  requiresConfirmation?: boolean;
  messageId: string;
  messageEn: string;
}

export function signSponsorOffer(
  career: CareerState,
  offerId: string,
  forceEarlyBreak = false,
): SignSponsorResult {
  const offer = (career.sponsorOffers ?? []).find((o) => o.id === offerId);
  if (!offer) {
    return {
      career,
      ok: false,
      messageId: 'Penawaran sponsor tidak ditemukan atau sudah kedaluwarsa.',
      messageEn: 'Sponsor offer not found or has expired.',
    };
  }

  const currentClub = career.clubs[career.userClubId];
  if (!currentClub) {
    return {
      career,
      ok: false,
      messageId: 'Klub tidak ditemukan.',
      messageEn: 'Club not found.',
    };
  }

  const existingDeal = (currentClub.finances.sponsors ?? []).find((s) => s.slot === offer.slot);
  const termination = computeSponsorEarlyTermination(existingDeal, offer, currentClub.finances.balance);

  if (termination.isLocked && !forceEarlyBreak) {
    return {
      career,
      ok: false,
      requiresConfirmation: true,
      messageId: `Kontrak ${termination.existingBrandName} masih terkunci (${termination.yearsRemaining} musim). Pemutusan dini dikenakan denda 65%.`,
      messageEn: `${termination.existingBrandName} contract is locked (${termination.yearsRemaining} season(s) left). Early termination incurs a 65% buyout penalty.`,
    };
  }

  if (termination.isLocked && !termination.canAfford) {
    return {
      career,
      ok: false,
      messageId: `Kas klub tidak mencukupi untuk membayar penalti pemutusan dini sebesar ${formatMoney(termination.buyoutPenalty, 'id')}.`,
      messageEn: `Club balance is insufficient to pay the ${formatMoney(termination.buyoutPenalty, 'en')} early termination buyout.`,
    };
  }

  const next: CareerState = fastCloneCareer(career);
  const club = next.clubs[next.userClubId];
  const slotMeta = SPONSOR_SLOT_META[offer.slot];
  const nowTs = Date.now();

  if (termination.isLocked && existingDeal) {
    club.finances.balance -= termination.buyoutPenalty;
    club.finances.commercialTrust = clampTrust(
      getClubCommercialTrust(club) - termination.trustPenalty,
    );
    club.reputation = Math.max(30, club.reputation - termination.repPenalty);
    club.finances.terminatedSponsorCooldowns = {
      ...(club.finances.terminatedSponsorCooldowns ?? {}),
      [existingDeal.brandName.toLowerCase()]: next.season + termination.cooldownSeasons,
    };

    club.finances.ledger.unshift({
      id: `led_sp_pen_${nowTs}`,
      date: next.currentDate,
      category: 'Penalty',
      descriptionId: `Denda pemutusan dini kontrak ${slotMeta.shortId}: ${existingDeal.brandName} (65% sisa kontrak)`,
      descriptionEn: `Early termination buyout (${slotMeta.shortEn}): ${existingDeal.brandName} (65% remaining value)`,
      amount: -termination.buyoutPenalty,
    });

    next.inbox.unshift({
      id: `msg_sp_breach_${nowTs}`,
      date: next.currentDate,
      read: false,
      category: 'Finance',
      titleId: `Penalti Komersial: Kontrak ${existingDeal.brandName} Diputus Dini`,
      titleEn: `Commercial Penalty: ${existingDeal.brandName} Deal Terminated Early`,
      bodyId: `Klub membayar denda buyout ${formatMoney(termination.buyoutPenalty, 'id')} kepada ${existingDeal.brandName}. Indeks Kepercayaan Komersial turun menjadi ${club.finances.commercialTrust}/100 dan ${existingDeal.brandName} membekukan negosiasi selama 2 musim.`,
      bodyEn: `The club paid a ${formatMoney(termination.buyoutPenalty, 'en')} buyout penalty to ${existingDeal.brandName}. Commercial Trust dropped to ${club.finances.commercialTrust}/100 and ${existingDeal.brandName} will not negotiate for 2 seasons.`,
    });
  } else if (offer.isLoyaltyRenewal) {
    club.finances.commercialTrust = clampTrust(getClubCommercialTrust(club) + 5);
  }

  const newDeal: SponsorDeal = {
    id: `sp_${club.id}_${offer.slot.toLowerCase()}_s${next.season}_${nowTs}`,
    brandName: offer.brandName,
    type: slotMeta.dealType,
    slot: offer.slot,
    sectorId: offer.sectorId,
    sectorEn: offer.sectorEn,
    brandColor: offer.brandColor,
    accentColor: offer.accentColor,
    prestige: offer.prestige,
    annualValue: offer.annualValue,
    signingBonus: offer.signingBonus,
    targetBonus: offer.targetBonus,
    targetKey: offer.targetKey,
    yearsRemaining: offer.durationYears,
    totalYears: offer.durationYears,
    signedSeason: next.season,
    objectiveTextId: offer.objectiveTextId,
    objectiveTextEn: offer.objectiveTextEn,
    selectionReasonsId: offer.selectionReasonsId,
    selectionReasonsEn: offer.selectionReasonsEn,
    matchScore: offer.matchScore,
    regionalAffinity: offer.regionalAffinity,
  };

  const others = (club.finances.sponsors ?? []).filter((s) => s.slot !== offer.slot);
  const combined = [...others, newDeal].sort(
    (a, b) =>
      SPONSOR_SLOT_ORDER.indexOf(a.slot ?? 'FRONT_OF_SHIRT') -
      SPONSOR_SLOT_ORDER.indexOf(b.slot ?? 'FRONT_OF_SHIRT'),
  );
  club.finances.sponsors = combined;

  const safeSigningBonus = safeNonNegMoney(offer.signingBonus, 0);
  const safeBuyoutPenalty = safeNonNegMoney(termination.buyoutPenalty, 0);
  const netSigningProceeds = safeNonNegMoney(safeSigningBonus - safeBuyoutPenalty, 0);
  const budgetBoost = safeNonNegMoney(Math.round(netSigningProceeds * 0.25), 0);
  club.finances.balance = safeSignedMoney(club.finances.balance, 0) + safeSigningBonus;
  club.finances.transferBudget = safeNonNegMoney(club.finances.transferBudget, 0) + budgetBoost;
  club.finances.ledger.unshift({
    id: `led_sp_sign_${nowTs}`,
    date: next.currentDate,
    category: 'Sponsor',
    descriptionId: `${offer.isLoyaltyRenewal ? 'Bonus perpanjangan loyalitas' : 'Signing bonus kontrak'} ${slotMeta.labelId}: ${offer.brandName}`,
    descriptionEn: `${offer.isLoyaltyRenewal ? 'Loyalty renewal bonus' : 'Signing bonus'} (${slotMeta.labelEn}): ${offer.brandName}`,
    amount: safeSigningBonus,
  });

  next.sponsorOffers = (next.sponsorOffers ?? []).filter((o) => o.id !== offerId && o.slot !== offer.slot);

  const newsItem: NewsArticle = {
    id: `news_sp_${offer.id}_${next.currentDate}`,
    date: next.currentDate,
    category: 'LEAGUE_HEADLINE',
    importance: offer.slot === 'FRONT_OF_SHIRT' || offer.slot === 'KIT_APPAREL' ? 'major' : 'standard',
    titleId: offer.isLoyaltyRenewal
      ? `${club.name} Perpanjang Kemitraan Loyal bersama ${offer.brandName}!`
      : `${club.name} Resmi Gandeng ${offer.brandName} sebagai ${slotMeta.labelId}!`,
    titleEn: offer.isLoyaltyRenewal
      ? `${club.name} Extend Commercial Partnership with ${offer.brandName}!`
      : `${club.name} Announce ${offer.brandName} as Official ${slotMeta.labelEn}!`,
    summaryId: termination.isLocked
      ? `Usai menebus klausul pemutusan dini sponsor sebelumnya, ${club.name} mengikat ${offer.brandName} selama ${offer.durationYears} musim.`
      : `Kesepakatan berdurasi ${offer.durationYears} musim ini memperkuat stabilitas komersial ${club.name} dengan cicilan bulanan & bonus target performa.`,
    summaryEn: termination.isLocked
      ? `After paying an early termination buyout on their previous partner, ${club.name} signed ${offer.brandName} for ${offer.durationYears} seasons.`
      : `The ${offer.durationYears}-season commercial partnership reinforces ${club.name}'s financial stability with monthly installments and performance incentives.`,
    relatedClubIds: [club.id],
    relatedPlayerIds: [],
    source: 'World Football Business',
    readMinutes: 2,
    tagLabelId: 'Sponsor Resmi',
    tagLabelEn: 'Commercial Deal',
  };
  next.newsFeed = [newsItem, ...(next.newsFeed ?? [])].slice(0, 30);

  const monthlyVal = Math.round(offer.annualValue / 12);
  next.inbox.unshift({
    id: `msg_sp_signed_${nowTs}`,
    date: next.currentDate,
    read: false,
    category: 'Finance',
    titleId: `Kontrak Komersial Resmi: ${offer.brandName} (${slotMeta.shortId})`,
    titleEn: `Commercial Deal Signed: ${offer.brandName} (${slotMeta.shortEn})`,
    bodyId: `${offer.brandName} resmi menempati slot ${slotMeta.labelId} selama ${offer.durationYears} musim (terkunci hingga kontrak selesai). Cicilan bulanan ${formatMoney(monthlyVal, 'id')}/bln mulai aktif.`,
    bodyEn: `${offer.brandName} has officially signed as ${slotMeta.labelEn} for ${offer.durationYears} seasons (locked until expiry). Monthly installments of ${formatMoney(monthlyVal, 'en')}/mo are now active.`,
  });

  return {
    career: next,
    ok: true,
    messageId: termination.isLocked
      ? `Kontrak ${offer.brandName} resmi diteken usai melunasi denda pemutusan dini.`
      : `Kontrak ${offer.brandName} resmi ditandatangani selama ${offer.durationYears} musim.`,
    messageEn: termination.isLocked
      ? `${offer.brandName} deal signed after paying the early termination penalty.`
      : `${offer.brandName} contract officially signed for ${offer.durationYears} season(s).`,
  };
}

export function evaluateEndOfSeasonSponsors(
  career: CareerState,
  userFinalRank: number,
  wonAnyCup: boolean,
  promoted: boolean,
): void {
  const club = career.clubs[career.userClubId];
  if (!club) return;

  let totalBonus = 0;
  let honoredCount = 0;
  const expiredBrands: string[] = [];
  const retained: SponsorDeal[] = [];

  for (const deal of club.finances.sponsors ?? []) {
    honoredCount += 1;
    let met = false;
    switch (deal.targetKey) {
      case 'TITLE_CHALLENGE':
        met = userFinalRank <= 3;
        break;
      case 'TOP_FIVE':
        met = userFinalRank <= 6;
        break;
      case 'AVOID_RELEGATION':
        met = userFinalRank <= 15;
        break;
      case 'CUP_RUN':
        met = wonAnyCup || userFinalRank <= 5;
        break;
      case 'ATTENDANCE_65':
        met = club.boardConfidence >= 55;
        break;
      case 'PROMOTION':
        met = promoted || userFinalRank <= 3;
        break;
      default:
        met = userFinalRank <= club.targetPosition + 2;
    }

    if (met && (deal.targetBonus ?? 0) > 0) {
      totalBonus += deal.targetBonus ?? 0;
    }

    const nextYears = deal.yearsRemaining - 1;
    if (nextYears > 0) {
      retained.push({ ...deal, yearsRemaining: nextYears });
    } else {
      expiredBrands.push(deal.brandName);
    }
  }

  club.finances.sponsors = retained;

  if (honoredCount > 0) {
    club.finances.commercialTrust = clampTrust(getClubCommercialTrust(club) + 4);
  }

  const safeTotalBonus = safeNonNegMoney(totalBonus, 0);
  if (safeTotalBonus > 0) {
    club.finances.balance = safeSignedMoney(club.finances.balance, 0) + safeTotalBonus;
    club.finances.transferBudget =
      safeNonNegMoney(club.finances.transferBudget, 0) + safeNonNegMoney(Math.round(safeTotalBonus * 0.3), 0);
    club.finances.ledger.unshift({
      id: `led_sp_bonus_s${career.season}`,
      date: career.currentDate,
      category: 'Sponsor',
      descriptionId: `Bonus target performa sponsor akhir musim ${career.season}`,
      descriptionEn: `End-of-season sponsor performance target bonuses (Season ${career.season})`,
      amount: safeTotalBonus,
    });
  }
  sanitizeClubFinances(club);

  if (expiredBrands.length > 0 || totalBonus > 0) {
    career.inbox.unshift({
      id: `msg_sp_eoy_s${career.season}`,
      date: career.currentDate,
      read: false,
      category: 'Finance',
      titleId: 'Evaluasi Sponsor Akhir Musim & Tawaran Baru Tersedia',
      titleEn: 'End-of-Season Sponsor Review & Fresh Offers Ready',
      bodyId: `${
        totalBonus > 0
          ? `Klub meraih bonus performa sponsor sebesar ${formatMoney(totalBonus, 'id')}. `
          : ''
      }${
        expiredBrands.length > 0
          ? `Kontrak bersama ${expiredBrands.join(', ')} telah berakhir secara resmi. `
          : ''
      }Indeks Kepercayaan Komersial kini ${getClubCommercialTrust(club)}/100. Buka Keuangan → Sponsor & Jersey untuk negosiasi.`,
      bodyEn: `${
        totalBonus > 0
          ? `Your club earned ${formatMoney(totalBonus, 'en')} in sponsor target bonuses. `
          : ''
      }${
        expiredBrands.length > 0
          ? `Deals with ${expiredBrands.join(', ')} have reached full term. `
          : ''
      }Commercial Trust is now ${getClubCommercialTrust(club)}/100. Visit Finances → Sponsors & Kit to negotiate.`,
    });
  }
}

export function getTotalAnnualSponsorValue(club: Club): number {
  return (club.finances.sponsors ?? []).reduce((sum, s) => sum + s.annualValue, 0);
}

// ============================================================================
// Consolidated from modernFootballEngine.ts
// ============================================================================

// ============================================================================
// 1. STRUCTURED PERIODIZATION TRAINING & UNIT DRILLS ENGINE
// ============================================================================

export interface TrainingSessionMeta {
  kind: TrainingSessionKind;
  labelId: string;
  labelEn: string;
  shortId: string;
  shortEn: string;
  category: 'RECOVERY' | 'TACTICAL' | 'ATTACK' | 'DEFENSE' | 'SET_PIECE' | 'INDIVIDUAL' | 'REST';
  fatigueDelta: number; // positive = adds load, negative = recovers
  growthPts: number;
  familiarityPts: number;
  sharpnessPts: number;
  setPiecePts: number;
}

export const TRAINING_SESSION_CATALOG: Record<TrainingSessionKind, TrainingSessionMeta> = {
  Rest: {
    kind: 'Rest',
    labelId: 'Istirahat Total',
    labelEn: 'Full Rest',
    shortId: 'Istirahat',
    shortEn: 'Rest',
    category: 'REST',
    fatigueDelta: -10,
    growthPts: 0,
    familiarityPts: 0,
    sharpnessPts: -2,
    setPiecePts: 0,
  },
  Recovery: {
    kind: 'Recovery',
    labelId: 'Pemulihan Aktif & Es',
    labelEn: 'Active Recovery',
    shortId: 'Pemulihan',
    shortEn: 'Recovery',
    category: 'RECOVERY',
    fatigueDelta: -7,
    growthPts: 2,
    familiarityPts: 1,
    sharpnessPts: 2,
    setPiecePts: 0,
  },
  IndividualDev: {
    kind: 'IndividualDev',
    labelId: 'Pengembangan Individu',
    labelEn: 'Individual Dev',
    shortId: 'Individu',
    shortEn: 'Individual',
    category: 'INDIVIDUAL',
    fatigueDelta: 4,
    growthPts: 10,
    familiarityPts: 2,
    sharpnessPts: 3,
    setPiecePts: 1,
  },
  InPossession: {
    kind: 'InPossession',
    labelId: 'Build-Up & Penguasaan',
    labelEn: 'In-Possession Build-Up',
    shortId: 'Build-Up',
    shortEn: 'Build-Up',
    category: 'TACTICAL',
    fatigueDelta: 6,
    growthPts: 7,
    familiarityPts: 8,
    sharpnessPts: 5,
    setPiecePts: 0,
  },
  OutOfPossession: {
    kind: 'OutOfPossession',
    labelId: 'Pressing & Bentuk Blok',
    labelEn: 'Pressing & Block Shape',
    shortId: 'Pressing',
    shortEn: 'Pressing',
    category: 'DEFENSE',
    fatigueDelta: 8,
    growthPts: 7,
    familiarityPts: 8,
    sharpnessPts: 5,
    setPiecePts: 1,
  },
  ChanceCreation: {
    kind: 'ChanceCreation',
    labelId: 'Penciptaan Peluang & Finish',
    labelEn: 'Chance Creation & Finish',
    shortId: 'Serangan',
    shortEn: 'Attacking',
    category: 'ATTACK',
    fatigueDelta: 7,
    growthPts: 8,
    familiarityPts: 5,
    sharpnessPts: 7,
    setPiecePts: 2,
  },
  SetPieces: {
    kind: 'SetPieces',
    labelId: 'Skema Bola Mati Modern',
    labelEn: 'Modern Set-Piece Routines',
    shortId: 'Bola Mati',
    shortEn: 'Set Pieces',
    category: 'SET_PIECE',
    fatigueDelta: 3,
    growthPts: 4,
    familiarityPts: 4,
    sharpnessPts: 3,
    setPiecePts: 12,
  },
  MatchPrep: {
    kind: 'MatchPrep',
    labelId: 'Persiapan Taktik Lawan',
    labelEn: 'Match Tactical Prep',
    shortId: 'Pra-Laga',
    shortEn: 'Match Prep',
    category: 'TACTICAL',
    fatigueDelta: 3,
    growthPts: 4,
    familiarityPts: 9,
    sharpnessPts: 6,
    setPiecePts: 4,
  },
};

export interface PeriodizationTemplateMeta {
  id: TrainingPeriodizationTemplateId;
  nameId: string;
  nameEn: string;
  rhythmId: string;
  rhythmEn: string;
  descId: string;
  descEn: string;
  days: Array<[TrainingSessionKind, TrainingSessionKind, TrainingSessionKind]>;
}

const DAY_HEADERS: Array<{ id: string; en: string }> = [
  { id: 'Sen', en: 'Mon' },
  { id: 'Sel', en: 'Tue' },
  { id: 'Rab', en: 'Wed' },
  { id: 'Kam', en: 'Thu' },
  { id: 'Jum', en: 'Fri' },
  { id: 'Sab', en: 'Sat' },
  { id: 'Min', en: 'Sun' },
];

export const PERIODIZATION_TEMPLATES: PeriodizationTemplateMeta[] = [
  {
    id: 'StandardMatchweek',
    nameId: 'Pekan Laga Modern (MD-4 → MD+1)',
    nameEn: 'Modern Matchweek (MD-4 → MD+1)',
    rhythmId: 'Pemulihan → Taktik → Intensitas → Bola Mati → Laga',
    rhythmEn: 'Recovery → Tactical → Intensity → Set Pieces → Match',
    descId: 'Pola periodisasi taktis klasik Eropa: puncak beban di Rabu–Kamis lalu tapering sebelum hari laga.',
    descEn: 'Classic tactical periodization: midweek peak load followed by smart tapering before matchday.',
    days: [
      ['Recovery', 'IndividualDev', 'Rest'],
      ['InPossession', 'OutOfPossession', 'IndividualDev'],
      ['OutOfPossession', 'ChanceCreation', 'SetPieces'],
      ['InPossession', 'ChanceCreation', 'Recovery'],
      ['MatchPrep', 'SetPieces', 'Rest'],
      ['MatchPrep', 'Recovery', 'Rest'],
      ['Recovery', 'Rest', 'Rest'],
    ],
  },
  {
    id: 'CongestedTwoMatch',
    nameId: 'Jadwal Padat (2 Laga / Pekan)',
    nameEn: 'Congested Fixture Week',
    rhythmId: 'Pemulihan Cepat · Beban Rendah · Tajam',
    rhythmEn: 'Rapid Recovery · Low Fatigue · High Sharpness',
    descId: 'Menjaga kebugaran inti dan menekan risiko cedera otot saat jadwal pertandingan rapat.',
    descEn: 'Protects starter fitness and slashes muscle injury risk during tight fixture runs.',
    days: [
      ['Recovery', 'Rest', 'Rest'],
      ['MatchPrep', 'SetPieces', 'Rest'],
      ['Recovery', 'IndividualDev', 'Rest'],
      ['InPossession', 'Recovery', 'Rest'],
      ['MatchPrep', 'SetPieces', 'Rest'],
      ['Recovery', 'Rest', 'Rest'],
      ['Recovery', 'Rest', 'Rest'],
    ],
  },
  {
    id: 'TacticalBuildUp',
    nameId: 'Fokus Filosofi & Build-Up',
    nameEn: 'Tactical Identity & Build-Up',
    rhythmId: 'Familiaritas Tinggi · Pola Umpan · Pressing',
    rhythmEn: 'Max Familiarity · Passing Patterns · Press Traps',
    descId: 'Mempercepat penguasaan formasi baru, pergerakan half-space, dan koordinasi jebakan pressing.',
    descEn: 'Accelerates tactical familiarity, half-space rotations, and coordinated pressing traps.',
    days: [
      ['InPossession', 'IndividualDev', 'Rest'],
      ['InPossession', 'OutOfPossession', 'MatchPrep'],
      ['OutOfPossession', 'InPossession', 'Recovery'],
      ['ChanceCreation', 'InPossession', 'SetPieces'],
      ['MatchPrep', 'SetPieces', 'Rest'],
      ['Recovery', 'Rest', 'Rest'],
      ['Rest', 'Rest', 'Rest'],
    ],
  },
  {
    id: 'PhysicalBlock',
    nameId: 'Blok Fisik & Pengembangan Muda',
    nameEn: 'High-Intensity Development Block',
    rhythmId: 'Pertumbuhan Atribut Maksimal · Beban Tinggi',
    rhythmEn: 'Peak Attribute Growth · Elevated Load',
    descId: 'Cocok saat jeda FIFA atau pekan lengang untuk menggenjot CA/PA pemain muda dan intensitas pressing.',
    descEn: 'Ideal during FIFA breaks or open weeks to drive rapid youth attribute growth and stamina.',
    days: [
      ['IndividualDev', 'OutOfPossession', 'Recovery'],
      ['ChanceCreation', 'IndividualDev', 'OutOfPossession'],
      ['InPossession', 'IndividualDev', 'SetPieces'],
      ['OutOfPossession', 'ChanceCreation', 'IndividualDev'],
      ['MatchPrep', 'Recovery', 'Rest'],
      ['Recovery', 'IndividualDev', 'Rest'],
      ['Rest', 'Rest', 'Rest'],
    ],
  },
  {
    id: 'ActiveRecovery',
    nameId: 'Pekan Pemulihan & Reset Mental',
    nameEn: 'Recovery & Freshness Reset',
    rhythmId: 'Kebugaran +100% · Risiko Cedera Minimal',
    rhythmEn: 'Max Fitness Rebound · Minimal Injury Risk',
    descId: 'Memulihkan skuad yang kelelahan berat tanpa kehilangan ketajaman bola mati dan persiapan laga.',
    descEn: 'Rebuilds heavily fatigued legs while keeping set-piece timing and match prep sharp.',
    days: [
      ['Recovery', 'Rest', 'Rest'],
      ['Recovery', 'SetPieces', 'Rest'],
      ['InPossession', 'Recovery', 'Rest'],
      ['Recovery', 'IndividualDev', 'Rest'],
      ['MatchPrep', 'SetPieces', 'Rest'],
      ['Recovery', 'Rest', 'Rest'],
      ['Rest', 'Rest', 'Rest'],
    ],
  },
];

export function buildPeriodizationWeek(
  templateId: TrainingPeriodizationTemplateId,
  baseDateISO: string,
): WeeklyTrainingDayPlan[] {
  const tpl =
    PERIODIZATION_TEMPLATES.find((t) => t.id === templateId) ?? PERIODIZATION_TEMPLATES[0];
  const baseDay = Number(baseDateISO.split('-')[2] ?? 1);
  return DAY_HEADERS.map((dh, idx) => {
    const [s1, s2, s3] = tpl.days[idx];
    return {
      dayLabelId: dh.id,
      dayLabelEn: dh.en,
      dayNum: ((baseDay + idx - 1) % 28) + 1,
      s1,
      s2,
      s3,
    };
  });
}

export interface UnitDrillMeta {
  id: UnitTrainingDrillId;
  unit: 'GK' | 'DEF' | 'MID' | 'ATT';
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
  attrsId: string;
  attrsEn: string;
  leadRole: StaffRole;
}

export const UNIT_DRILLS_CATALOG: UnitDrillMeta[] = [
  {
    id: 'GK_SWEEPER',
    unit: 'GK',
    titleId: 'Sweeper-Keeper & Distribusi Pendek',
    titleEn: 'Sweeper-Keeper & Build-Up Distribution',
    descId: 'Latih penempatan posisi keluar kotak penalti & umpan pendek saat ditekan.',
    descEn: 'Drills sweeping behind a high line and calm short distribution under pressure.',
    attrsId: 'Umpan · Visi · Ketenangan',
    attrsEn: 'Passing · Vision · Composure',
    leadRole: 'DefensiveGKCoach',
  },
  {
    id: 'GK_SHOT_STOP',
    unit: 'GK',
    titleId: 'Refleks Jarak Dekat & Klaim Umpan Silang',
    titleEn: 'Close-Range Reflexes & Cross Claiming',
    descId: 'Fokus reaksi 1v1, tepisan sudut sempit, dan komando kotak 6 yard.',
    descEn: 'Focuses on 1v1 shot-stopping, tight-angle saves, and aerial box command.',
    attrsId: 'Refleks · Penempatan · Duel Udara',
    attrsEn: 'Reflexes · Positioning · Aerial',
    leadRole: 'DefensiveGKCoach',
  },
  {
    id: 'DEF_OFFSIDE_LINE',
    unit: 'DEF',
    titleId: 'Kompaksi Garis Bek & Jebakan Offside',
    titleEn: 'Backline Compactness & Offside Trap',
    descId: 'Koordinasi langkah maju serempak dan menutup jalur umpan terobosan.',
    descEn: 'Synchronizes stepping up as a unit and cutting vertical through-ball lanes.',
    attrsId: 'Posisi · Tekel · Keputusan',
    attrsEn: 'Positioning · Tackling · Decisions',
    leadRole: 'DefensiveGKCoach',
  },
  {
    id: 'DEF_AERIAL_BOX',
    unit: 'DEF',
    titleId: 'Bertahan Kotak Penalti & Bola Mati',
    titleEn: 'Box Defending & Set-Piece Marking',
    descId: 'Duel udara, sapuan bersih, dan penjagaan zonal saat sepak pojok lawan.',
    descEn: 'Aerial dominance, clearances, and zonal marking against corners and free kicks.',
    attrsId: 'Tekel · Kekuatan · Antisipasi',
    attrsEn: 'Tackling · Strength · Positioning',
    leadRole: 'SetPieceCoach',
  },
  {
    id: 'MID_RONDO_PRESS',
    unit: 'MID',
    titleId: 'Rondo 6v2 & Counter-Press 5 Detik',
    titleEn: '6v2 Rondo & 5-Second Counter-Press',
    descId: 'Latihan sentuhan pertama cepat di ruang sempit dan reaksi tekan balik instan.',
    descEn: 'High-tempo first-touch combinations in tight zones and instant ball recovery.',
    attrsId: 'Umpan · Stamina · Etos Kerja',
    attrsEn: 'Passing · Stamina · Work Rate',
    leadRole: 'FitnessCoach',
  },
  {
    id: 'MID_LINE_BREAK',
    unit: 'MID',
    titleId: 'Umpan Pembelah Lini & Half-Space',
    titleEn: 'Line-Breaking Passes & Half-Spaces',
    descId: 'Mencari sudut umpan progresif keluar dari cover shadow gelandang lawan.',
    descEn: 'Trains body orientation out of cover shadows and progressive vertical passes.',
    attrsId: 'Visi · Umpan · Ketenangan',
    attrsEn: 'Vision · Passing · Composure',
    leadRole: 'AssistantManager',
  },
  {
    id: 'ATT_CUTBACK_FINISH',
    unit: 'ATT',
    titleId: 'Kombinasi Cutback & Penyelesaian 1 Sentuhan',
    titleEn: 'Cutback Patterns & 1-Touch Finishing',
    descId: 'Pola umpan tarik mendatar dari byline dan ketenangan eksekusi di kotak penalti.',
    descEn: 'Byline cutback choreography and clinical one-touch finishing inside the box.',
    attrsId: 'Finishing · Ketenangan · Dribel',
    attrsEn: 'Finishing · Composure · Dribbling',
    leadRole: 'AttackingCoach',
  },
  {
    id: 'ATT_CHANNEL_RUNS',
    unit: 'ATT',
    titleId: 'Lari Diagonal Channel & Duel 1v1',
    titleEn: 'Diagonal Channel Runs & 1v1 Take-Ons',
    descId: 'Timing lari di belakang bek lawan, gerak tipu bahu, dan akselerasi eksplosif.',
    descEn: 'Timed runs in behind the last defender, shoulder feints, and explosive acceleration.',
    attrsId: 'Kecepatan · Dribel · Pergerakan',
    attrsEn: 'Pace · Dribbling · Off-the-Ball',
    leadRole: 'AttackingCoach',
  },
];

export const DEFAULT_UNIT_TRAINING_PLAN: ClubUnitTrainingPlan = {
  gk: 'GK_SWEEPER',
  def: 'DEF_OFFSIDE_LINE',
  mid: 'MID_RONDO_PRESS',
  att: 'ATT_CUTBACK_FINISH',
};

export interface TrainingPlanImpact {
  growthScore: number; // 0..100
  familiarityScore: number; // 0..100
  sharpnessScore: number; // 0..100
  setPieceScore: number; // 0..100
  fatigueLoad: number; // 0..100 (higher = heavier)
  fatigueTier: 'LIGHT' | 'BALANCED' | 'HEAVY';
  weeklyGrowthMult: number; // 0.78..1.32
  weeklyFamiliarityDelta: number; // +1..+7
  weeklyFitnessDelta: number; // -6..+8
  setPieceMatchBonus: number; // 0..12
}

export function computeTrainingPlanImpact(
  slots: WeeklyTrainingDayPlan[] | undefined,
  unitPlan: ClubUnitTrainingPlan | undefined,
  bonuses: ClubStaffBonuses,
): TrainingPlanImpact {
  const days = slots && slots.length > 0 ? slots : buildPeriodizationWeek('StandardMatchweek', '2026-08-03');
  let rawGrowth = 0;
  let rawFam = 0;
  let rawSharp = 0;
  let rawSetPiece = 0;
  let rawFatigue = 0;

  for (const d of days) {
    for (const kind of [d.s1, d.s2, d.s3]) {
      const m = TRAINING_SESSION_CATALOG[kind] ?? TRAINING_SESSION_CATALOG.Rest;
      rawGrowth += m.growthPts;
      rawFam += m.familiarityPts;
      rawSharp += m.sharpnessPts;
      rawSetPiece += m.setPiecePts;
      rawFatigue += m.fatigueDelta;
    }
  }

  const spCoachBoost = bonuses.setPieceAttackBonus ?? 0;
  const unitSetPieceBonus = unitPlan?.def === 'DEF_AERIAL_BOX' ? 8 : 0;

  const growthScore = clamp(Math.round(rawGrowth * 0.92 * bonuses.trainingGrowthMult), 10, 100);
  const familiarityScore = clamp(Math.round(rawFam * 1.15 + bonuses.alignmentBonusPct * 0.8), 10, 100);
  const sharpnessScore = clamp(Math.round(rawSharp * 1.45), 15, 100);
  const setPieceScore = clamp(Math.round(rawSetPiece * 2.2 + spCoachBoost * 1.8 + unitSetPieceBonus), 10, 100);
  const fatigueLoad = clamp(Math.round(35 + rawFatigue * 0.95), 5, 100);
  const fatigueTier: TrainingPlanImpact['fatigueTier'] =
    fatigueLoad >= 70 ? 'HEAVY' : fatigueLoad >= 42 ? 'BALANCED' : 'LIGHT';

  return {
    growthScore,
    familiarityScore,
    sharpnessScore,
    setPieceScore,
    fatigueLoad,
    fatigueTier,
    weeklyGrowthMult: Number(clamp(0.78 + (growthScore / 100) * 0.52, 0.78, 1.32).toFixed(2)),
    weeklyFamiliarityDelta: clamp(Math.round(1 + (familiarityScore / 100) * 5.5), 1, 7),
    weeklyFitnessDelta: clamp(Math.round((50 - fatigueLoad) * 0.16), -6, 8),
    setPieceMatchBonus: clamp(Math.round(setPieceScore * 0.12), 0, 12),
  };
}

// ============================================================================
// 2. DRESSING ROOM MEETINGS, PLAYER OPINIONS & PROMISES ENGINE
// ============================================================================

export interface TeamMeetingTopicMeta {
  id: string;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  captainReplyId: (captainName: string, clubName: string) => string;
  captainReplyEn: (captainName: string, clubName: string) => string;
  bestTone: InteractionTone;
}

export const TEAM_MEETING_TOPICS: TeamMeetingTopicMeta[] = [
  {
    id: 'BIG_MATCH_RALLY',
    labelId: 'Motivasi Jelang Laga Penting',
    labelEn: 'Rally Squad Ahead of Key Fixtures',
    descId: 'Kobarkan mental bertanding dan fokus tim menghadapi jadwal pertandingan berikutnya.',
    descEn: 'Fire up mentality and concentration ahead of upcoming league clashes.',
    captainReplyId: (cap, club) =>
      `${cap}: "Coach, anak-anak sangat sadar betapa pentingnya laga berikutnya untuk ${club}. Kami siap memberi 110% jika arahannya jelas."`,
    captainReplyEn: (cap, club) =>
      `${cap}: "Boss, the dressing room knows how huge the next run is for ${club}. Give us the right spark and we’ll leave everything on the pitch."`,
    bestTone: 'Passionate',
  },
  {
    id: 'FORM_RESET',
    labelId: 'Evaluasi Performa & Bangkit Bersama',
    labelEn: 'Performance Review & Collective Reset',
    descId: 'Luruskan masalah konsistensi secara terbuka tanpa menyalahkan individu.',
    descEn: 'Address recent dips honestly while keeping accountability constructive.',
    captainReplyId: (cap) =>
      `${cap}: "Beberapa pemain memang merasa hasil kemarin belum sesuai standar kami. Kami butuh kejelasan dari Coach agar tidak panik."`,
    captainReplyEn: (cap) =>
      `${cap}: "A few lads know we’ve fallen below our standards lately. We need calm, firm leadership so nobody loses their head."`,
    bestTone: 'Assertive',
  },
  {
    id: 'PRAISE_RUN',
    labelId: 'Apresiasi Kerja Keras & Tren Positif',
    labelEn: 'Praise Recent Spirit & Work Ethic',
    descId: 'Beri penghargaan atas kekompakan latihan dan disiplin taktik skuad.',
    descEn: 'Reward dressing room unity, training intensity, and tactical execution.',
    captainReplyId: (cap) =>
      `${cap}: "Suasana latihan pekan ini luar biasa, Coach. Para pemain muda dan senior sangat kompak — pujian ini pasti mengangkat kepercayaan diri tim."`,
    captainReplyEn: (cap) =>
      `${cap}: "The vibe on the training pitch has been brilliant this week, Boss. Seniors and youngsters are clicking — recognition will lift everyone."`,
    bestTone: 'Calm',
  },
  {
    id: 'SEASON_TARGET',
    labelId: 'Penegasan Target Klasemen Musim Ini',
    labelEn: 'Reaffirm Season League Ambition',
    descId: 'Satukan visi ruang ganti dengan target resmi direksi untuk musim berjalan.',
    descEn: 'Align dressing room hunger with the board’s competitive season target.',
    captainReplyId: (cap, club) =>
      `${cap}: "Kami semua punya ambisi besar bersama ${club}. Selama rotasi dan komunikasi terjaga, skuad siap berjuang sampai pekan terakhir."`,
    captainReplyEn: (cap, club) =>
      `${cap}: "Everyone here shares big ambitions for ${club}. As long as communication stays honest, we’ll fight right to the final matchweek."`,
    bestTone: 'Passionate',
  },
];

export function evaluateInteractiveTeamMeeting(
  career: CareerState,
  topicId: string,
  tone: InteractionTone,
): { career: CareerState; record: TeamMeetingRecord } {
  const next: CareerState = fastCloneCareer(career);
  const club = next.clubs[next.userClubId];
  const topic = TEAM_MEETING_TOPICS.find((t) => t.id === topicId) ?? TEAM_MEETING_TOPICS[0];
  const captainId = club.captainOrder?.[0] ?? club.setPieceTakers?.captainId;
  const captain = captainId ? next.players[captainId] : null;
  const captainName = captain?.name ?? 'Kapten Tim';

  const isBestTone = tone === topic.bestTone;
  const baseDelta = isBestTone ? 7 : tone === 'Passionate' ? 5 : tone === 'Calm' ? 4 : 3;

  let positiveCount = 0;
  let neutralCount = 0;
  let negativeCount = 0;

  Object.values(next.players).forEach((p) => {
    if (p.clubId !== next.userClubId || p.isAcademy) return;
    const leaderBoost = (next.clubDynamics?.teamLeaderIds ?? []).includes(p.id) ? 1 : 0;
    const toneFit =
      isBestTone ||
      (tone === 'Passionate' && p.attributes.determination >= 13) ||
      (tone === 'Calm' && p.attributes.composure >= 12) ||
      (tone === 'Assertive' && p.attributes.workRate >= 13);

    if (toneFit) {
      positiveCount++;
      p.morale = clamp(p.morale + baseDelta + leaderBoost, 25, 100);
      p.managerTrust = clamp((p.managerTrust ?? 70) + 4, 20, 100);
    } else if (tone === 'Assertive' && p.morale < 52) {
      negativeCount++;
      p.morale = clamp(p.morale - 2, 25, 100);
    } else {
      neutralCount++;
      p.morale = clamp(p.morale + Math.max(1, Math.round(baseDelta * 0.45)), 25, 100);
      p.managerTrust = clamp((p.managerTrust ?? 70) + 2, 20, 100);
    }
  });

  if (next.clubDynamics) {
    next.clubDynamics.lastMeetingDate = next.currentDate;
    next.clubDynamics.cohesion = clamp(next.clubDynamics.cohesion + (isBestTone ? 5 : 3), 25, 100);
    next.clubDynamics.atmosphere = clamp(next.clubDynamics.atmosphere + (isBestTone ? 6 : 3), 25, 100);
    next.clubDynamics.managerSupport = clamp(next.clubDynamics.managerSupport + (isBestTone ? 4 : 2), 25, 100);
  }

  const record: TeamMeetingRecord = {
    id: `meet_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    date: next.currentDate,
    topicId: topic.id,
    topicLabelId: topic.labelId,
    topicLabelEn: topic.labelEn,
    captainName,
    captainQuoteId: topic.captainReplyId(captainName, club.name),
    captainQuoteEn: topic.captainReplyEn(captainName, club.name),
    tone,
    moraleDelta: baseDelta,
    positiveCount,
    neutralCount,
    negativeCount,
  };

  next.teamMeetingHistory = [record, ...(next.teamMeetingHistory ?? [])].slice(0, 10);
  return { career: next, record };
}

export function generateSquadPlayerConcerns(career: CareerState): PlayerConcern[] {
  const club = career.clubs[career.userClubId];
  const squad = Object.values(career.players).filter(
    (p) => p && p.clubId === club.id && !p.isAcademy,
  );
  const starterIds = new Set(club.tactics.slots.map((s) => s.playerId).filter(Boolean) as string[]);
  const registeredIds = new Set(club.registeredPlayerIds ?? []);
  const activePromisePlayerIds = new Set(
    (career.playerPromises ?? []).filter((pr) => pr.status === 'ACTIVE').map((pr) => pr.playerId),
  );
  const clubPlayed = career.standings?.[club.id]?.played ?? 0;

  // Auto-prune stale PLAYING_TIME concerns for happy (>=75%), loan-listed, U-21 reserve, injured, or promised players
  const existingOpen = (career.playerConcerns ?? []).filter((c) => {
    if (!c || c.resolved) return false;
    const pl = career.players[c.playerId];
    if (!pl || pl.clubId !== club.id || pl.isAcademy) return false;
    if (c.category === 'PLAYING_TIME') {
      if (
        pl.morale >= 75 ||
        pl.loanListed ||
        activePromisePlayerIds.has(pl.id) ||
        (pl.injuryDays ?? 0) > 0 ||
        (pl.age <= 20 && (pl.squadRole === 'Prospect' || pl.squadRole === 'ImpactSub'))
      ) {
        return false;
      }
    }
    return true;
  });
  const existingByPlayer = new Set(existingOpen.map((c) => c.playerId));

  const generated: PlayerConcern[] = [...existingOpen];

  // 1. Senior registered player genuinely unhappy (morale < 68) AND benched >= 4 matches while fit
  const benchedKey = squad
    .filter((p) => {
      if (
        starterIds.has(p.id) ||
        (p.injuryDays ?? 0) > 0 ||
        (p.suspendedMatches ?? 0) > 0 ||
        p.onInternationalDuty ||
        p.loanListed ||
        existingByPlayer.has(p.id) ||
        activePromisePlayerIds.has(p.id)
      ) {
        return false;
      }
      // Never flag U-21 reserves/prospects or players with morale >= 68 (especially >= 75%)
      if (p.age <= 20 && (p.squadRole === 'Prospect' || p.squadRole === 'ImpactSub')) return false;
      if (registeredIds.size > 0 && p.age > 21 && !registeredIds.has(p.id)) return false;
      if (p.morale >= 68) return false;
      if (p.squadRole !== 'StarPlayer' && p.squadRole !== 'ImportantPlayer' && p.squadRole !== 'RegularStarter') {
        return false;
      }

      const win = p.recentAppearanceWindow ?? [];
      const windowBenched = win.filter((v) => v === 0).length;
      const seasonApps = p.seasonStats?.apps ?? 0;
      const seasonBenched = Math.max(0, clubPlayed - seasonApps);
      const matchesBenched = Math.max(windowBenched, seasonBenched);
      if (matchesBenched < 4) return false;

      if (win.length >= 4) {
        const sharePct = Math.round((win.reduce((s, v) => s + v, 0) / win.length) * 100);
        const expected = p.squadRole === 'StarPlayer' ? 80 : 65;
        return sharePct < expected - 20;
      }
      if (clubPlayed < 4) return false;
      const seasonShare = Math.round((seasonApps / Math.max(1, clubPlayed)) * 100);
      const expected = p.squadRole === 'StarPlayer' ? 80 : 65;
      return seasonShare < expected - 20;
    })
    .sort((a, b) => a.morale - b.morale || b.ca - a.ca)[0];

  if (benchedKey && generated.length < 4) {
    generated.push({
      id: `conc_pt_${benchedKey.id}`,
      playerId: benchedKey.id,
      category: 'PLAYING_TIME',
      severity: benchedKey.squadRole === 'StarPlayer' ? 'HIGH' : 'MEDIUM',
      quoteId: `Coach, dalam beberapa laga terakhir saya jarang tampil sebagai starter. Boleh tahu rencana Anda untuk jam terbang saya?`,
      quoteEn: `Boss, I’ve barely featured over the last several matches despite being fully fit. Can we talk about my playing time?`,
      createdDate: career.currentDate,
    });
    existingByPlayer.add(benchedKey.id);
  }

  // 2. Heavy training / fatigue complaint
  const fatiguedPlayer = squad
    .filter(
      (p) =>
        !existingByPlayer.has(p.id) &&
        !activePromisePlayerIds.has(p.id) &&
        (p.fitness < 74 || p.individualIntensity === 'Double' || club.teamTraining === 'Physical Conditioning'),
    )
    .sort((a, b) => a.fitness - b.fitness)[0];

  if (fatiguedPlayer && generated.length < 4) {
    generated.push({
      id: `conc_tr_${fatiguedPlayer.id}`,
      playerId: fatiguedPlayer.id,
      category: 'TRAINING_LOAD',
      severity: fatiguedPlayer.fitness < 68 ? 'HIGH' : 'MEDIUM',
      quoteId: `Intensitas latihan pekan ini terasa cukup berat di kaki saya, Coach. Saya khawatir kebugaran saya tidak maksimal saat hari pertandingan.`,
      quoteEn: `Training workload feels pretty heavy on my legs right now, Boss. I’m worried I won’t feel 100% fresh on matchday.`,
      createdDate: career.currentDate,
    });
    existingByPlayer.add(fatiguedPlayer.id);
  }

  // 3. Contract expiring within 1 year
  const expiringPlayer = squad
    .filter(
      (p) =>
        !existingByPlayer.has(p.id) &&
        !activePromisePlayerIds.has(p.id) &&
        p.contractYears <= 1 &&
        p.ca >= 62,
    )
    .sort((a, b) => b.ca - a.ca)[0];

  if (expiringPlayer && generated.length < 4) {
    generated.push({
      id: `conc_ctr_${expiringPlayer.id}`,
      playerId: expiringPlayer.id,
      category: 'CONTRACT',
      severity: 'MEDIUM',
      quoteId: `Kontrak saya tinggal ${expiringPlayer.contractYears} tahun lagi, Coach. Saya nyaman di ${club.name} dan ingin segera tahu apakah saya masuk rencana jangka panjang.`,
      quoteEn: `My contract is down to ${expiringPlayer.contractYears} year, Boss. I love playing for ${club.name} and want clarity on my long-term future.`,
      createdDate: career.currentDate,
    });
    existingByPlayer.add(expiringPlayer.id);
  }

  // 4. Positive tactical/ambition voice if squad has few concerns
  if (generated.length < 2) {
    const vocalLeader = squad.find(
      (p) => !existingByPlayer.has(p.id) && (p.morale >= 60 || starterIds.has(p.id)),
    );
    if (vocalLeader) {
      generated.push({
        id: `conc_tac_${vocalLeader.id}`,
        playerId: vocalLeader.id,
        category: 'TACTICS',
        severity: 'LOW',
        quoteId: `Para pemain mulai nyaman dengan pola latihan terstruktur kita, Coach. Kalau kita perbanyak simulasi bola mati dan transisi, tim ini makin sulit dibendung.`,
        quoteEn: `The squad is really buying into our structured training patterns, Boss. Extra focus on transitions and set pieces could make us even sharper.`,
        createdDate: career.currentDate,
      });
    }
  }

  return generated.slice(0, 5);
}

export type ConcernResolutionAction = 'PROMISE' | 'REASSURE' | 'CAPTAIN_MEDIATE' | 'FIRM_STANCE';

export function resolvePlayerConcern(
  career: CareerState,
  concernId: string,
  action: ConcernResolutionAction,
): { career: CareerState; messageId: string; messageEn: string } {
  const next: CareerState = fastCloneCareer(career);
  const concern = (next.playerConcerns ?? []).find((c) => c.id === concernId);
  if (!concern) {
    return { career, messageId: 'Keluhan tidak ditemukan.', messageEn: 'Concern not found.' };
  }
  const player = next.players[concern.playerId];
  if (!player) {
    return { career, messageId: 'Pemain tidak ditemukan.', messageEn: 'Player not found.' };
  }

  concern.resolved = true;
  next.playerConcerns = (next.playerConcerns ?? []).filter((c) => c.id !== concernId);

  let messageId = '';
  let messageEn = '';

  if (action === 'PROMISE') {
    let promise: PlayerPromise;
    if (concern.category === 'PLAYING_TIME') {
      promise = {
        id: `prom_${player.id}_${Date.now()}`,
        playerId: player.id,
        type: 'START_MATCHES',
        targetCount: 2,
        currentCount: 0,
        createdDate: next.currentDate,
        deadlineDate: addDaysISO(next.currentDate, 24),
        status: 'ACTIVE',
        labelId: 'Beri 2 kali penampilan dalam 24 hari',
        labelEn: 'Give 2 match appearances within 24 days',
      };
    } else if (concern.category === 'TRAINING_LOAD') {
      player.individualIntensity = 'Half';
      player.restDaysRemaining = Math.max(player.restDaysRemaining ?? 0, 2);
      promise = {
        id: `prom_${player.id}_${Date.now()}`,
        playerId: player.id,
        type: 'REDUCE_TRAINING',
        targetCount: 1,
        currentCount: 1,
        createdDate: next.currentDate,
        deadlineDate: addDaysISO(next.currentDate, 10),
        status: 'KEPT',
        labelId: 'Turunkan beban latihan & beri istirahat 2 hari',
        labelEn: 'Lower training load & grant 2-day rest',
      };
    } else if (concern.category === 'CONTRACT') {
      player.contractYears = Math.max(2, player.contractYears + 2);
      promise = {
        id: `prom_${player.id}_${Date.now()}`,
        playerId: player.id,
        type: 'NEW_CONTRACT',
        targetCount: 1,
        currentCount: 1,
        createdDate: next.currentDate,
        deadlineDate: addDaysISO(next.currentDate, 14),
        status: 'KEPT',
        labelId: 'Perpanjang kontrak pemain (+2 tahun)',
        labelEn: 'Approve contract renewal (+2 years)',
      };
    } else {
      promise = {
        id: `prom_${player.id}_${Date.now()}`,
        playerId: player.id,
        type: 'IMPROVE_FORM',
        targetCount: 1,
        currentCount: 0,
        createdDate: next.currentDate,
        deadlineDate: addDaysISO(next.currentDate, 21),
        status: 'ACTIVE',
        labelId: 'Raih kemenangan dalam 3 pekan ke depan',
        labelEn: 'Secure a league victory within 3 weeks',
      };
    }
    next.playerPromises = [promise, ...(next.playerPromises ?? [])].slice(0, 12);
    player.morale = clamp(player.morale + 10, 25, 100);
    player.managerTrust = clamp((player.managerTrust ?? 70) + 8, 20, 100);
    messageId = `${player.name} sangat menghargai janji Anda! Moral & kepercayaannya meningkat drastis.`;
    messageEn = `${player.name} appreciated your promise! Morale and managerial trust surged.`;
  } else if (action === 'CAPTAIN_MEDIATE') {
    player.morale = clamp(player.morale + 6, 25, 100);
    player.managerTrust = clamp((player.managerTrust ?? 70) + 4, 20, 100);
    messageId = `Kapten tim berhasil berbicara dari hati ke hati dengan ${player.name}. Situasi ruang ganti kembali kondusif.`;
    messageEn = `Your club captain mediated constructively with ${player.name}, restoring calm in the dressing room.`;
  } else if (action === 'REASSURE') {
    player.morale = clamp(player.morale + 5, 25, 100);
    player.managerTrust = clamp((player.managerTrust ?? 70) + 3, 20, 100);
    messageId = `${player.name} memahami penjelasan Anda dan tetap berkomitmen mendukung tim.`;
    messageEn = `${player.name} accepted your explanation and remains fully committed to the squad.`;
  } else {
    // FIRM_STANCE
    const highDet = player.attributes.determination >= 14;
    player.morale = clamp(player.morale + (highDet ? 2 : -4), 25, 100);
    player.managerTrust = clamp((player.managerTrust ?? 70) + (highDet ? 2 : -3), 20, 100);
    messageId = highDet
      ? `${player.name} menerima ketegasan Anda sebagai tantangan untuk membuktikan diri di latihan.`
      : `${player.name} tampak kurang puas dengan jawaban tegas Anda, namun memilih tetap profesional.`;
    messageEn = highDet
      ? `${player.name} took your firm stance as motivation to prove himself in training.`
      : `${player.name} looked disappointed by your firm reply, though he stayed professional.`;
  }

  return { career: next, messageId, messageEn };
}

export function evaluateActivePromisesOnTick(
  career: CareerState,
  playedPlayerIds?: Set<string>,
  userWonMatch?: boolean,
): void {
  if (!career.playerPromises || career.playerPromises.length === 0) return;

  career.playerPromises.forEach((prom) => {
    if (prom.status !== 'ACTIVE') return;
    const p = career.players[prom.playerId];
    if (!p || p.clubId !== career.userClubId) {
      prom.status = 'KEPT';
      return;
    }

    if (prom.type === 'START_MATCHES' && playedPlayerIds?.has(p.id)) {
      prom.currentCount += 1;
    }
    if (prom.type === 'IMPROVE_FORM' && userWonMatch) {
      prom.currentCount += 1;
    }

    if (prom.currentCount >= prom.targetCount) {
      prom.status = 'KEPT';
      p.morale = clamp(p.morale + 8, 25, 100);
      p.managerTrust = clamp((p.managerTrust ?? 70) + 10, 20, 100);
      career.inbox.unshift({
        id: `msg_prom_kept_${prom.id}`,
        date: career.currentDate,
        read: false,
        category: 'Staff',
        titleId: `Janji Terpenuhi: ${p.name}`,
        titleEn: `Promise Kept: ${p.name}`,
        bodyId: `${p.name} senang karena Anda menepati janji ("${prom.labelId}"). Kepercayaan ruang ganti terhadap Anda semakin kokoh.`,
        bodyEn: `${p.name} is delighted you honored your promise ("${prom.labelEn}"). Dressing room trust in your leadership grows stronger.`,
      });
    } else if (career.currentDate > prom.deadlineDate) {
      prom.status = 'BROKEN';
      p.morale = clamp(p.morale - 12, 20, 100);
      p.managerTrust = clamp((p.managerTrust ?? 70) - 14, 15, 100);
      career.inbox.unshift({
        id: `msg_prom_brk_${prom.id}`,
        date: career.currentDate,
        read: false,
        category: 'Staff',
        titleId: `Janji Tidak Terpenuhi: ${p.name}`,
        titleEn: `Promise Broken: ${p.name}`,
        bodyId: `${p.name} kecewa karena janji ("${prom.labelId}") melewati tenggat waktu. Moralnya menurun.`,
        bodyEn: `${p.name} is disappointed your promise ("${prom.labelEn}") expired unmet. His morale has dipped.`,
      });
    }
  });
}

// ============================================================================
// 3. MODERN FOOTBALL BACKROOM STAFF (Opposition Report, Delegation, Briefing)
// ============================================================================

export const DEFAULT_STAFF_DELEGATION: StaffDelegationConfig = {
  weeklyTraining: 'MANAGER',
  oppositionReport: 'STAFF',
  matchdayAdvice: 'STAFF',
  scoutingFocus: 'MANAGER',
  pressConference: 'MANAGER',
};

export interface OppositionTacticalReport {
  opponentClubId: string;
  opponentName: string;
  fixtureDate: string;
  isHome: boolean;
  analystName: string;
  analysisQuality: number; // 55..98%
  expectedFormation: string;
  pressingStyleId: string;
  pressingStyleEn: string;
  dangerPlayer: Player | null;
  weakAreaId: string;
  weakAreaEn: string;
  recommendedMentality: Mentality;
  recommendedPressing: PressingIntensity;
  counterPlanId: string;
  counterPlanEn: string;
  setPieceEdgeId: string;
  setPieceEdgeEn: string;
}

export function buildOppositionTacticalReport(
  career: CareerState,
  nextFix: Fixture | null,
  bonuses: ClubStaffBonuses,
): OppositionTacticalReport | null {
  if (!nextFix) return null;
  const isHome = nextFix.homeClubId === career.userClubId;
  const oppId = isHome ? nextFix.awayClubId : nextFix.homeClubId;
  const oppClub = career.clubs[oppId];
  if (!oppClub) return null;

  const analyst = Object.values(career.staff).find(
    (s) => s.clubId === career.userClubId && s.role === 'PerformanceAnalyst',
  );
  const oppPlayers = Object.values(career.players)
    .filter((p) => p.clubId === oppId && !p.isAcademy && p.injuryDays === 0)
    .sort((a, b) => b.ca - a.ca);

  const dangerPlayer =
    oppPlayers.find((p) => getPositionCategory(p.position) === 'FWD' || getPositionCategory(p.position) === 'MID') ??
    oppPlayers[0] ??
    null;

  const oppDefenders = oppPlayers.filter((p) => getPositionCategory(p.position) === 'DEF').slice(0, 4);
  const oppDefAvg =
    oppDefenders.length > 0
      ? oppDefenders.reduce((s, p) => s + p.attributes.pace, 0) / oppDefenders.length
      : 12;

  const oppPress = oppClub.tactics.teamInstructions.pressing;
  const pressingStyleId =
    oppPress === 'Urgent' || oppPress === 'High'
      ? 'Pressing Tinggi & Agresif (PPDA Rendah)'
      : oppPress === 'Low'
      ? 'Blok Rendah Padat (Counter-Attack)'
      : 'Blok Tengah Terukur (Mid-Block)';
  const pressingStyleEn =
    oppPress === 'Urgent' || oppPress === 'High'
      ? 'Aggressive High Press (Low PPDA)'
      : oppPress === 'Low'
      ? 'Compact Low Block (Counter Threat)'
      : 'Structured Mid-Block';

  const slowDef = oppDefAvg < 12.5;
  const weakAreaId = slowDef
    ? 'Garis bek lawan cenderung lambat — rentan terhadap lari diagonal di belakang bek.'
    : oppClub.tactics.teamInstructions.defensiveLine === 'High'
    ? 'Ruang kosong di belakang garis pertahanan tinggi lawan bisa dieksploitasi umpan terobosan.'
    : 'Sisi half-space dan bola mati menjadi celah terbaik untuk membongkar blok lawan.';

  const weakAreaEn = slowDef
    ? 'Opponent center-backs lack recovery pace — vulnerable to diagonal channel runs.'
    : oppClub.tactics.teamInstructions.defensiveLine === 'High'
    ? 'Space behind their high defensive line can be punished with direct through-balls.'
    : 'Half-spaces and rehearsed set-piece routines offer the cleanest path through their block.';

  const userClub = career.clubs[career.userClubId];
  const activePhilId =
    userClub.tactics.activePhilosophyId ??
    career.managerProfile?.startingPhilosophyId ??
    'positional_modern';
  const phil = getPhilosophyById(activePhilId) ?? TACTICAL_PHILOSOPHIES[0];

  // Anchor tactical recommendations strictly to the Manager's active Coaching Philosophy
  const philBaseMentality = phil.instructions.mentality;
  const philBasePressing = phil.instructions.pressing;
  const recommendedMentality: Mentality =
    phil.category === 'Transition'
      ? isHome && userClub.reputation >= oppClub.reputation + 4
        ? 'Balanced'
        : philBaseMentality
      : phil.category === 'Possession'
      ? !isHome && oppClub.reputation >= userClub.reputation + 8
        ? 'Balanced'
        : philBaseMentality
      : isHome || userClub.reputation >= oppClub.reputation - 3
      ? philBaseMentality
      : 'Balanced';

  const recommendedPressing: PressingIntensity =
    phil.category === 'Pressing'
      ? philBasePressing
      : phil.category === 'Transition'
      ? oppPress === 'Low'
        ? 'Standard'
        : philBasePressing
      : oppPress === 'Low' || slowDef
      ? 'High'
      : philBasePressing;

  const counterPlanId =
    phil.category === 'Pressing'
      ? `Selaras filosofi ${phil.nameId}: pertahankan Pressing ${recommendedPressing} & garis ${phil.instructions.defensiveLine} untuk memaksa kesalahan ${oppClub.shortName} lalu transisi cepat.`
      : phil.category === 'Possession'
      ? `Selaras filosofi ${phil.nameId}: kontrol tempo dengan umpan ${phil.instructions.directness}, pressing ${recommendedPressing}, dan isolasi suplai ke ${dangerPlayer?.name ?? 'playmaker lawan'}.`
      : phil.category === 'Transition'
      ? `Selaras filosofi ${phil.nameId}: jaga blok ${phil.instructions.defensiveLine} rapat, serap tekanan ${oppClub.shortName}, lalu hukum ruang belakang lewat umpan vertikal cepat.`
      : `Selaras filosofi ${phil.nameId}: terapkan mentalitas ${recommendedMentality} dengan pressing ${recommendedPressing} dan eksploitasi half-space di sekitar ${dangerPlayer?.name ?? 'lini tengah lawan'}.`;

  const counterPlanEn =
    phil.category === 'Pressing'
      ? `Aligned with ${phil.nameEn}: keep ${recommendedPressing} pressing & ${phil.instructions.defensiveLine} line to force ${oppClub.shortName} turnovers and strike vertically.`
      : phil.category === 'Possession'
      ? `Aligned with ${phil.nameEn}: control rhythm via ${phil.instructions.directness} passing, ${recommendedPressing} press, and cut supply to ${dangerPlayer?.name ?? 'their playmaker'}.`
      : phil.category === 'Transition'
      ? `Aligned with ${phil.nameEn}: hold a compact ${phil.instructions.defensiveLine} block, absorb ${oppClub.shortName} pressure, and punish space behind on direct counters.`
      : `Aligned with ${phil.nameEn}: deploy ${recommendedMentality} mentality with ${recommendedPressing} pressing and exploit half-space pockets around ${dangerPlayer?.name ?? 'their midfield'}.`;

  const spBonus = bonuses.setPieceAttackBonus ?? 0;
  const setPieceEdgeId =
    spBonus >= 8
      ? `Pelatih Bola Mati Anda memberi keunggulan +${spBonus}% pada skema corner & tendangan bebas.`
      : `Tambah 1 sesi Bola Mati di jadwal latihan minggu ini untuk memaksimalkan peluang bola mati.`;
  const setPieceEdgeEn =
    spBonus >= 8
      ? `Your Set-Piece Coach provides a +${spBonus}% edge on attacking corners and free kicks.`
      : `Add a Set-Piece session to this week’s periodization to exploit dead-ball situations.`;

  return {
    opponentClubId: oppId,
    opponentName: oppClub.name,
    fixtureDate: nextFix.date,
    isHome,
    analystName: analyst?.name ?? 'Tim Analis Data Klub',
    analysisQuality: bonuses.oppositionAnalysisQuality ?? 74,
    expectedFormation: oppClub.tactics.formation,
    pressingStyleId,
    pressingStyleEn,
    dangerPlayer,
    weakAreaId,
    weakAreaEn,
    recommendedMentality,
    recommendedPressing,
    counterPlanId,
    counterPlanEn,
    setPieceEdgeId,
    setPieceEdgeEn,
  };
}

export interface StaffBriefingAction {
  id: string;
  staffRole: StaffRole;
  staffName: string;
  category?: 'PHILOSOPHY' | 'MEDICAL' | 'YOUTH' | 'RECRUITMENT' | 'CONTRACT' | 'TACTICS';
  severity?: 'HIGH' | 'MEDIUM' | 'INFO';
  titleId: string;
  titleEn: string;
  detailId: string;
  detailEn: string;
  actionType:
    | 'APPLY_COUNTER_TACTIC'
    | 'SWITCH_TRAINING_TEMPLATE'
    | 'REST_FATIGUED_STARTER'
    | 'BOOST_SET_PIECE_DRILL'
    | 'APPLY_PHILOSOPHY_PLAN'
    | 'SWAP_STARTER'
    | 'PROMOTE_YOUTH'
    | 'SHORTLIST_TARGETS'
    | 'INSPECT_CONTRACT';
  ctaId: string;
  ctaEn: string;
  payload?: {
    mentality?: Mentality;
    pressing?: PressingIntensity;
    templateId?: TrainingPeriodizationTemplateId;
    playerId?: string;
    swapOutPlayerId?: string;
    swapInPlayerId?: string;
    philosophyId?: string;
    shortlistPlayerIds?: string[];
  };
}

export function getDaysSinceClubLastMatch(career: CareerState, clubId: string): number {
  const curDate = career.currentDate;
  let minDiff = 7;
  for (let i = career.fixtures.length - 1; i >= 0; i--) {
    const f = career.fixtures[i];
    if (!f || !f.played) continue;
    if (f.homeClubId !== clubId && f.awayClubId !== clubId) continue;
    const diff = diffDaysISO(f.date, curDate);
    if (diff >= 0 && diff < minDiff) {
      minDiff = diff;
    }
  }
  return minDiff;
}

/**
 * Generates actionable Pre-Match & Backroom Staff Advisories strictly following
 * "Staff Advises, Manager Decides" (zero silent auto-overrides):
 * - Assistant Manager: Philosophy-aligned Tactical Plan / Injury-Crisis adaptation
 * - Head Physio & Fitness Coach: High-risk starter (<72% cond, recently recovered <84%, 33+ veteran overload)
 * - HoYD: U-21 promotion / development loan proposal
 * - Chief Scout & DoF: Long-term injury (>=30d) replacement shortlist & <12-month contract renewal alert
 */
export function buildPreMatchStaffAdvisories(
  career: CareerState,
  nextFix: Fixture | null,
  bonuses: ClubStaffBonuses,
): StaffBriefingAction[] {
  const club = career.clubs[career.userClubId];
  if (!club) return [];
  const clubStaff = Object.values(career.staff ?? {}).filter((s) => s && s.clubId === club.id);
  const byRole = (r: StaffRole) => clubStaff.find((s) => s.role === r);
  const dismissed = new Set(career.dismissedStaffAdviceIds ?? []);
  const items: StaffBriefingAction[] = [];

  const restDays = getDaysSinceClubLastMatch(career, club.id);
  const allClubPlayers = Object.values(career.players ?? {}).filter(
    (p) => p && p.clubId === club.id && !(p.isLoanedOut && p.loanedFromClubId === club.id),
  );
  const seniors = allClubPlayers.filter((p) => !p.isAcademy);
  const academy = allClubPlayers.filter((p) => p.isAcademy && (p.injuryDays ?? 0) <= 0);
  const xiIds = new Set(
    (club.tactics?.slots ?? [])
      .map((s) => s.playerId)
      .filter((id): id is string => Boolean(id)),
  );
  const xiPlayers = (club.tactics?.slots ?? [])
    .map((s) => ({ slot: s, player: s.playerId ? career.players[s.playerId] : null }))
    .filter((entry): entry is { slot: typeof club.tactics.slots[number]; player: Player } => Boolean(entry.player));

  // 1. Assistant Manager — Philosophy Alignment Blueprint (when formation/pressing/line drifts or crisis exists)
  const blueprint = buildPhilosophyTacticalBlueprint(career, club.id);
  const curTi = club.tactics.teamInstructions;
  const bpTi = blueprint.proposedTactics.teamInstructions;
  const philosophyDrifted =
    club.tactics.formation !== blueprint.formation ||
    curTi.pressing !== bpTi.pressing ||
    curTi.defensiveLine !== bpTi.defensiveLine ||
    curTi.width !== bpTi.width ||
    blueprint.isInjuryCrisisAdaptation;

  if (philosophyDrifted) {
    const asst = byRole('AssistantManager');
    items.push({
      id: `pm_phil_${club.id}_${blueprint.philosophyId}_${blueprint.formation}_${nextFix?.id ?? career.currentWeek}`,
      staffRole: 'AssistantManager',
      staffName: asst?.name ?? 'Assistant Manager',
      category: 'PHILOSOPHY',
      severity: blueprint.isInjuryCrisisAdaptation ? 'HIGH' : 'INFO',
      titleId: blueprint.isInjuryCrisisAdaptation
        ? `Adaptasi Krisis Filosofi: ${blueprint.formation} (${blueprint.philosophyNameId})`
        : `Penyelarasan Filosofi ${blueprint.philosophyNameId} (${blueprint.formation})`,
      titleEn: blueprint.isInjuryCrisisAdaptation
        ? `Crisis Philosophy Adaptation: ${blueprint.formation} (${blueprint.philosophyNameEn})`
        : `Philosophy Alignment: ${blueprint.philosophyNameEn} (${blueprint.formation})`,
      detailId: blueprint.summaryId,
      detailEn: blueprint.summaryEn,
      actionType: 'APPLY_PHILOSOPHY_PLAN',
      ctaId: 'Setujui Rencana Taktik',
      ctaEn: 'Approve Tactical Plan',
      payload: { philosophyId: blueprint.philosophyId },
    });
  }

  // 2. Head Physio & Fitness Coach — High Injury Risk Starters (<72% cond, recently recovered <84%, or 33+ veteran overload)
  const riskCandidates = xiPlayers
    .filter(({ player }) => (player.injuryDays ?? 0) <= 0 && (player.suspendedMatches ?? 0) <= 0)
    .map(({ slot, player }) => {
      const risk = computePlayerInjuryRisk(player, club, bonuses, { restDaysSinceLastMatch: restDays });
      const lowCond = (player.fitness ?? 100) < 72;
      const recentlyRecovered = (player.fitness ?? 100) < 84 && (player.sharpness ?? 100) < 80;
      const veteranOverload =
        player.age >= 33 && ((player.fitness ?? 100) < 82 || restDays <= 3);
      const flagged = lowCond || recentlyRecovered || veteranOverload;
      return { slot, player, risk, lowCond, recentlyRecovered, veteranOverload, flagged };
    })
    .filter((entry) => entry.flagged)
    .sort((a, b) => b.risk.score - a.risk.score || a.player.fitness - b.player.fitness);

  for (const flaggedStarter of riskCandidates.slice(0, 2)) {
    const { slot, player, lowCond, recentlyRecovered, veteranOverload } = flaggedStarter;
    const replacement = allClubPlayers
      .filter(
        (cand) =>
          !xiIds.has(cand.id) &&
          (cand.injuryDays ?? 0) <= 0 &&
          (cand.concussionProtocolDays ?? 0) <= 0 &&
          (cand.suspendedMatches ?? 0) <= 0 &&
          !cand.onInternationalDuty &&
          (cand.fitness ?? 80) >= Math.max(76, (player.fitness ?? 70) + 6) &&
          (!cand.isAcademy || cand.fastTrackSenior || cand.isEmergencyCallUp),
      )
      .sort((a, b) => {
        const fitA = getPositionSuitability(a.position, a.secondaryPositions ?? [], slot.position);
        const fitB = getPositionSuitability(b.position, b.secondaryPositions ?? [], slot.position);
        const senA = !a.isAcademy ? 1.15 : 0.78;
        const senB = !b.isAcademy ? 1.15 : 0.78;
        return b.ca * fitB * senB - a.ca * fitA * senA;
      })[0];

    const physio = byRole('HeadPhysio') ?? byRole('FitnessCoach');
    const reasonId = lowCond
      ? `kondisi kritis ${Math.round(player.fitness)}% (< 72%)`
      : veteranOverload
      ? `beban veteran usia ${player.age} thn (${Math.round(player.fitness)}%${restDays <= 3 ? ', jeda padat' : ''})`
      : `baru pulih cedera (${Math.round(player.fitness)}% / tajam ${Math.round(player.sharpness)}%)`;
    const reasonEn = lowCond
      ? `critical condition ${Math.round(player.fitness)}% (< 72%)`
      : veteranOverload
      ? `veteran age-${player.age} overload (${Math.round(player.fitness)}%${restDays <= 3 ? ', congested rest' : ''})`
      : `recently recovered (${Math.round(player.fitness)}% cond / ${Math.round(player.sharpness)}% sharp)`;

    if (replacement) {
      items.push({
        id: `pm_med_swap_${player.id}_${replacement.id}_${nextFix?.id ?? career.currentWeek}`,
        staffRole: lowCond ? 'HeadPhysio' : 'FitnessCoach',
        staffName: physio?.name ?? 'Head Physio',
        category: 'MEDICAL',
        severity: lowCond ? 'HIGH' : 'MEDIUM',
        titleId: `Peringatan Medis: ${player.name} (${Math.round(player.fitness)}%)`,
        titleEn: `Medical Warning: ${player.name} (${Math.round(player.fitness)}%)`,
        detailId: `${player.name} berisiko cedera otot karena ${reasonId}. Rekomendasi: turunkan ${replacement.name} (${replacement.position}, OVR ${replacement.ca}, ${Math.round(replacement.fitness)}%) sebagai starter.`,
        detailEn: `${player.name} carries elevated strain risk due to ${reasonEn}. Recommended fit replacement: ${replacement.name} (${replacement.position}, OVR ${replacement.ca}, ${Math.round(replacement.fitness)}%).`,
        actionType: 'SWAP_STARTER',
        ctaId: `Setujui: Ganti ke ${replacement.name}`,
        ctaEn: `Approve: Start ${replacement.name}`,
        payload: {
          swapOutPlayerId: player.id,
          swapInPlayerId: replacement.id,
          playerId: player.id,
        },
      });
    } else {
      items.push({
        id: `pm_med_rest_${player.id}_${nextFix?.id ?? career.currentWeek}`,
        staffRole: 'HeadPhysio',
        staffName: physio?.name ?? 'Head Physio',
        category: 'MEDICAL',
        severity: 'MEDIUM',
        titleId: `Pantauan Fisik: ${player.name} (${Math.round(player.fitness)}%)`,
        titleEn: `Fitness Caution: ${player.name} (${Math.round(player.fitness)}%)`,
        detailId: `${player.name} memiliki ${reasonId}. Pertimbangkan mengistirahatkan atau membatasi menit bermainnya.`,
        detailEn: `${player.name} has ${reasonEn}. Consider resting or limiting their match minutes.`,
        actionType: 'REST_FATIGUED_STARTER',
        ctaId: 'Setujui: Istirahatkan 2 Hari',
        ctaEn: 'Approve: Rest 2 Days',
        payload: { playerId: player.id },
      });
    }
  }

  // 3. Head of Youth Development (HoYD) — U-21 promotion recommendation
  const injuredSeniors = seniors.filter((p) => (p.injuryDays ?? 0) > 0);
  const topAcademyProspect = academy
    .filter((p) => !p.fastTrackSenior && p.age <= 21)
    .sort((a, b) => (b.dynamicPa + b.ca * 1.2) - (a.dynamicPa + a.ca * 1.2))[0];
  if (topAcademyProspect && (injuredSeniors.length >= 2 || topAcademyProspect.ca >= 58 || topAcademyProspect.dynamicPa >= 76)) {
    const hoyd = byRole('HeadOfYouth');
    items.push({
      id: `pm_hoyd_${topAcademyProspect.id}_${career.currentWeek}`,
      staffRole: 'HeadOfYouth',
      staffName: hoyd?.name ?? 'Head of Youth Development',
      category: 'YOUTH',
      severity: 'INFO',
      titleId: `Usulan Promosi U-21: ${topAcademyProspect.name} (${topAcademyProspect.position})`,
      titleEn: `U-21 Promotion Proposal: ${topAcademyProspect.name} (${topAcademyProspect.position})`,
      detailId:
        injuredSeniors.length >= 2
          ? `Skuad utama mengalami ${injuredSeniors.length} cedera. ${topAcademyProspect.name} (Usia ${topAcademyProspect.age}, OVR ${topAcademyProspect.ca}, PA ${topAcademyProspect.dynamicPa}) siap promosi ke skuad senior.`
          : `${topAcademyProspect.name} (Usia ${topAcademyProspect.age}, OVR ${topAcademyProspect.ca}, PA ${topAcademyProspect.dynamicPa}) menonjol di tim muda—layak dipromosikan atau dipinjamkan untuk jam terbang.`,
      detailEn:
        injuredSeniors.length >= 2
          ? `First team has ${injuredSeniors.length} injuries. ${topAcademyProspect.name} (Age ${topAcademyProspect.age}, OVR ${topAcademyProspect.ca}, PA ${topAcademyProspect.dynamicPa}) is ready for senior promotion.`
          : `${topAcademyProspect.name} (Age ${topAcademyProspect.age}, OVR ${topAcademyProspect.ca}, PA ${topAcademyProspect.dynamicPa}) is shining in the youth setup—ready for senior call-up or development loan.`,
      actionType: 'PROMOTE_YOUTH',
      ctaId: 'Setujui: Promosikan ke Senior',
      ctaEn: 'Approve: Promote to Senior',
      payload: { playerId: topAcademyProspect.id },
    });
  }

  // 4. Chief Scout & DoF — Replacement shortlist for long-term injuries (>= 30 days)
  const longTermInjured = seniors
    .filter((p) => (p.injuryDays ?? 0) >= 30)
    .sort((a, b) => b.ca - a.ca)[0];
  if (longTermInjured) {
    const targets = Object.values(career.players ?? {})
      .filter(
        (cand) =>
          cand &&
          cand.clubId !== club.id &&
          !cand.isAcademy &&
          (cand.injuryDays ?? 0) <= 0 &&
          (cand.position === longTermInjured.position ||
            cand.secondaryPositions?.includes(longTermInjured.position)) &&
          cand.ca >= Math.max(55, longTermInjured.ca - 8) &&
          cand.marketValue <= Math.max(club.finances.transferBudget * 1.4, 5_000_000_000),
      )
      .sort((a, b) => b.ca - a.ca)
      .slice(0, 3);
    if (targets.length > 0) {
      const scout = byRole('ChiefScout') ?? byRole('AssistantManager');
      const names = targets.map((t) => `${t.name} (${t.ca})`).join(', ');
      items.push({
        id: `pm_scout_cover_${longTermInjured.id}_${career.currentWeek}`,
        staffRole: 'ChiefScout',
        staffName: scout?.name ?? 'Chief Scout',
        category: 'RECRUITMENT',
        severity: 'MEDIUM',
        titleId: `Shortlist Pengganti Cedera Panjang: ${longTermInjured.position}`,
        titleEn: `Long-Term Injury Cover Shortlist: ${longTermInjured.position}`,
        detailId: `${longTermInjured.name} absen ${longTermInjured.injuryDays} hari. Chief Scout & DoF menyiapkan kandidat: ${names}.`,
        detailEn: `${longTermInjured.name} is sidelined for ${longTermInjured.injuryDays} days. Chief Scout & DoF prepared targets: ${names}.`,
        actionType: 'SHORTLIST_TARGETS',
        ctaId: `Setujui: Masuk Shortlist (${targets.length})`,
        ctaEn: `Approve: Add to Shortlist (${targets.length})`,
        payload: { shortlistPlayerIds: targets.map((t) => t.id) },
      });
    }
  }

  // 5. Director of Football (DoF) — Expiring key contracts (< 12 months / contractYears <= 1)
  const expiringKey = seniors
    .filter((p) => (p.contractYears ?? 2) <= 1 && !p.loanedFromClubId && (xiIds.has(p.id) || p.ca >= 68))
    .sort((a, b) => b.ca - a.ca)[0];
  if (expiringKey) {
    const dof = byRole('ChiefScout') ?? byRole('AssistantManager');
    items.push({
      id: `pm_dof_contract_${expiringKey.id}_${career.season}`,
      staffRole: 'ChiefScout',
      staffName: dof ? `${dof.name} (DoF)` : 'Director of Football',
      category: 'CONTRACT',
      severity: 'MEDIUM',
      titleId: `Kontrak < 12 Bulan: ${expiringKey.name} (OVR ${expiringKey.ca})`,
      titleEn: `Contract < 12 Months: ${expiringKey.name} (OVR ${expiringKey.ca})`,
      detailId: `Kontrak ${expiringKey.name} tersisa <= 1 tahun dan berisiko didekati klub lain (Bosman). Buka negosiasi perpanjangan sekarang.`,
      detailEn: `${expiringKey.name} has <= 1 year left and risks Bosman approaches. Open renewal talks promptly.`,
      actionType: 'INSPECT_CONTRACT',
      ctaId: 'Setujui: Tinjau Kontrak',
      ctaEn: 'Approve: Review Contract',
      payload: { playerId: expiringKey.id },
    });
  }

  return items.filter((item) => !dismissed.has(item.id));
}

export function buildWeeklyStaffBriefing(
  career: CareerState,
  nextFix: Fixture | null,
  bonuses: ClubStaffBonuses,
): StaffBriefingAction[] {
  const club = career.clubs[career.userClubId];
  const clubStaff = Object.values(career.staff).filter((s) => s.clubId === club.id);
  const byRole = (r: StaffRole) => clubStaff.find((s) => s.role === r);
  const dismissed = new Set(career.dismissedStaffAdviceIds ?? []);
  const items: StaffBriefingAction[] = [];

  // Include high-priority Pre-Match & Backroom advisories (Philosophy, Medical, HoYD, Scout/DoF)
  const preMatchAdvisories = buildPreMatchStaffAdvisories(career, nextFix, bonuses);
  items.push(...preMatchAdvisories);

  // 1. Performance Analyst philosophy-aligned counter-tactic suggestion
  const oppReport = buildOppositionTacticalReport(career, nextFix, bonuses);
  if (oppReport) {
    const analyst = byRole('PerformanceAnalyst') ?? byRole('AssistantManager');
    items.push({
      id: `brief_opp_${oppReport.opponentClubId}_${nextFix?.week ?? 1}`,
      staffRole: 'PerformanceAnalyst',
      staffName: analyst?.name ?? 'Performance Analyst',
      category: 'TACTICS',
      severity: 'INFO',
      titleId: `Penyesuaian Taktik vs ${oppReport.opponentName}`,
      titleEn: `Tactical Counter vs ${oppReport.opponentName}`,
      detailId: oppReport.counterPlanId,
      detailEn: oppReport.counterPlanEn,
      actionType: 'APPLY_COUNTER_TACTIC',
      ctaId: 'Setujui Taktik Balasan',
      ctaEn: 'Approve Counter Tactic',
      payload: {
        mentality: oppReport.recommendedMentality,
        pressing: oppReport.recommendedPressing,
      },
    });
  }

  // 2. Fitness Coach / Head Physio fatigue warning (if not already covered by medical swap card)
  const squad = Object.values(career.players).filter((p) => p.clubId === club.id && !p.isAcademy);
  const hasMedicalCard = items.some((i) => i.category === 'MEDICAL');
  const tiredStarter = squad
    .filter((p) => p.injuryDays === 0 && p.fitness < 74 && (p.restDaysRemaining ?? 0) === 0)
    .sort((a, b) => a.fitness - b.fitness)[0];
  if (tiredStarter && !hasMedicalCard) {
    const physio = byRole('HeadPhysio') ?? byRole('FitnessCoach');
    items.push({
      id: `brief_rest_${tiredStarter.id}_${career.currentWeek}`,
      staffRole: 'HeadPhysio',
      staffName: physio?.name ?? 'Head Physio',
      category: 'MEDICAL',
      severity: 'HIGH',
      titleId: `Risiko Kelelahan: ${tiredStarter.name} (${Math.round(tiredStarter.fitness)}%)`,
      titleEn: `Fatigue Alert: ${tiredStarter.name} (${Math.round(tiredStarter.fitness)}%)`,
      detailId: `Data sport science menunjukkan kelelahan akumulatif pada ${tiredStarter.name}. Beri istirahat 2 hari agar bugar saat hari laga.`,
      detailEn: `Sports science flags elevated muscle load on ${tiredStarter.name}. Grant 2 days rest to prevent a matchday pull.`,
      actionType: 'REST_FATIGUED_STARTER',
      ctaId: 'Setujui: Istirahatkan 2 Hari',
      ctaEn: 'Approve: Rest 2 Days',
      payload: { playerId: tiredStarter.id },
    });
  }

  // 3. Set-Piece Coach suggestion
  const spCoach = byRole('SetPieceCoach') ?? byRole('AttackingCoach');
  if (club.unitTrainingPlan?.def !== 'DEF_AERIAL_BOX') {
    items.push({
      id: `brief_sp_${career.currentWeek}`,
      staffRole: 'SetPieceCoach',
      staffName: spCoach?.name ?? 'Set-Piece Coach',
      category: 'TACTICS',
      severity: 'INFO',
      titleId: 'Optimalkan Skema Bola Mati Modern',
      titleEn: 'Sharpen Modern Set-Piece Routines',
      detailId:
        'Sekitar 30% gol liga modern tercipta dari bola mati. Aktifkan drill Bertahan & Bola Mati di unit Bek untuk memperkuat keunggulan udara.',
      detailEn:
        'Nearly 30% of modern league goals stem from dead balls. Switch DEF unit drill to Box Defending & Set-Piece Marking.',
      actionType: 'BOOST_SET_PIECE_DRILL',
      ctaId: 'Setujui Drill Bola Mati',
      ctaEn: 'Approve Set-Piece Drill',
    });
  }

  // 4. Assistant Manager periodization recommendation
  const avgFit = squad.reduce((s, p) => s + p.fitness, 0) / Math.max(1, squad.length);
  const targetTpl: TrainingPeriodizationTemplateId =
    avgFit < 78 ? 'ActiveRecovery' : club.tactics.familiarity < 76 ? 'TacticalBuildUp' : 'StandardMatchweek';
  if (club.trainingTemplateId !== targetTpl) {
    const asst = byRole('AssistantManager');
    items.push({
      id: `brief_tpl_${targetTpl}_${career.currentWeek}`,
      staffRole: 'AssistantManager',
      staffName: asst?.name ?? 'Assistant Manager',
      category: 'TACTICS',
      severity: 'INFO',
      titleId:
        targetTpl === 'ActiveRecovery'
          ? 'Pola Latihan: Beralih ke Pemulihan Aktif'
          : 'Pola Latihan: Fokus Identitas Taktik',
      titleEn:
        targetTpl === 'ActiveRecovery'
          ? 'Periodization: Switch to Active Recovery'
          : 'Periodization: Focus on Tactical Identity',
      detailId:
        targetTpl === 'ActiveRecovery'
          ? `Rata-rata kebugaran skuad (${Math.round(avgFit)}%) menurun. Terapkan mikro-siklus Pemulihan Aktif pekan ini.`
          : `Pemahaman taktik tim (${club.tactics.familiarity}%) masih bisa digenjot dengan mikro-siklus Build-Up & Pressing.`,
      detailEn:
        targetTpl === 'ActiveRecovery'
          ? `Average squad fitness (${Math.round(avgFit)}%) has dipped. Switch to Active Recovery microcycle this week.`
          : `Tactical familiarity (${club.tactics.familiarity}%) can be boosted rapidly with our Tactical Identity microcycle.`,
      actionType: 'SWITCH_TRAINING_TEMPLATE',
      ctaId: 'Setujui Pola Latihan',
      ctaEn: 'Approve Periodization',
      payload: { templateId: targetTpl },
    });
  }

  return items.filter((item) => !dismissed.has(item.id));
}

// ============================================================================
// Consolidated from clubSystemsEngine.ts
// ============================================================================

// ============================================================================
// 1. MEDICAL CENTER ENGINE (Risk Assessment, Rehab Protocols, Workload)
// ============================================================================

export type InjuryRiskTier = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export interface PlayerInjuryRiskProfile {
  score: number; // 0..100
  tier: InjuryRiskTier;
  workloadId: string;
  workloadEn: string;
  factorsId: string[];
  factorsEn: string[];
}

export type InjurySeverityTier = 'MINOR_KNOCK' | 'MUSCLE_STRAIN' | 'SPRAIN' | 'SEVERE_LIGAMENT';

export interface RolledInjuryProfile {
  tier: InjurySeverityTier;
  severity: 'KNOCK' | 'SEVERE';
  days: number;
  labelId: string;
  labelEn: string;
}

/**
 * Returns deterministic 1..20 injury proneness (uses saved player.injuryProneness if present,
 * otherwise hashes player.id cleanly so legacy saves stay 100% compatible).
 */
export function getPlayerInjuryProneness(player: Player): number {
  if (typeof player.injuryProneness === 'number' && Number.isFinite(player.injuryProneness)) {
    return clamp(Math.round(player.injuryProneness), 1, 20);
  }
  let h = 2166136261;
  for (let i = 0; i < player.id.length; i++) {
    h ^= player.id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const base = 5 + ((h >>> 0) % 12); // 5..16 centered ~10.5
  const ageShift = player.age >= 33 ? 2 : player.age >= 30 ? 1 : player.age <= 20 ? -1 : 0;
  const staminaShift = player.attributes.stamina >= 15 ? -1 : player.attributes.stamina <= 8 ? 1 : 0;
  return clamp(base + ageShift + staminaShift, 2, 19);
}

/**
 * Classifies an active injury into one of the 4 realistic medical tiers.
 */
export function classifyInjuryTierFromDays(
  days: number,
  explicitTier?: InjurySeverityTier,
): {
  tier: InjurySeverityTier;
  labelId: string;
  labelEn: string;
  rangeLabelId: string;
  rangeLabelEn: string;
} {
  const tier: InjurySeverityTier =
    explicitTier ??
    (days >= 45
      ? 'SEVERE_LIGAMENT'
      : days >= 18
      ? 'SPRAIN'
      : days >= 6
      ? 'MUSCLE_STRAIN'
      : 'MINOR_KNOCK');

  switch (tier) {
    case 'SEVERE_LIGAMENT':
      return {
        tier,
        labelId: 'Cedera Berat (ACL / Ligamen / Fraktur)',
        labelEn: 'Major Injury (ACL / Ligament / Fracture)',
        rangeLabelId: '45–150 hari',
        rangeLabelEn: '45–150 days',
      };
    case 'SPRAIN':
      return {
        tier,
        labelId: 'Cedera Menengah (Sprain Engkel/Lutut)',
        labelEn: 'Moderate Sprain (Ankle / Knee)',
        rangeLabelId: '10–24 hari',
        rangeLabelEn: '10–24 days',
      };
    case 'MUSCLE_STRAIN':
      return {
        tier,
        labelId: 'Cedera Menengah (Hamstring / Otot)',
        labelEn: 'Moderate Muscle Strain',
        rangeLabelId: '10–24 hari',
        rangeLabelEn: '10–24 days',
      };
    default:
      return {
        tier: 'MINOR_KNOCK',
        labelId: 'Cedera Ringan (Memar / Kram / Benturan)',
        labelEn: 'Minor Knock / Bruise / Cramp',
        rangeLabelId: '2–5 hari',
        rangeLabelEn: '2–5 days',
      };
  }
}

/**
 * Rolls a realistic tiered injury with exact recovery duration:
 * - Minor (MINOR_KNOCK): 2–5 days (memar / kram / benturan ringan)
 * - Moderate (MUSCLE_STRAIN / SPRAIN): 10–24 days (hamstring / groin / ankle sprain)
 * - Major (SEVERE_LIGAMENT): 45–150 days (ACL / ligament / fracture — rare)
 * Guard: light training with >85% condition NEVER produces Moderate/Major long-term injuries.
 */
export function rollTieredInjury(
  context: 'TACKLE' | 'FATIGUE' | 'TRAINING' | 'AGGRAVATION',
  forceSevere = false,
  options?: { isLightTrainingHighFit?: boolean },
): RolledInjuryProfile {
  const r = Math.random();
  let tier: InjurySeverityTier;
  if (options?.isLightTrainingHighFit && context === 'TRAINING' && !forceSevere) {
    tier = 'MINOR_KNOCK';
  } else if (forceSevere || context === 'AGGRAVATION') {
    if (r < 0.08) tier = 'SEVERE_LIGAMENT';
    else if (r < 0.42) tier = 'SPRAIN';
    else tier = 'MUSCLE_STRAIN';
  } else if (context === 'TACKLE') {
    if (r < 0.62) tier = 'MINOR_KNOCK';
    else if (r < 0.84) tier = 'MUSCLE_STRAIN';
    else if (r < 0.965) tier = 'SPRAIN';
    else tier = 'SEVERE_LIGAMENT';
  } else if (context === 'TRAINING') {
    if (r < 0.6) tier = 'MINOR_KNOCK';
    else if (r < 0.89) tier = 'MUSCLE_STRAIN';
    else if (r < 0.985) tier = 'SPRAIN';
    else tier = 'SEVERE_LIGAMENT';
  } else {
    // FATIGUE
    if (r < 0.5) tier = 'MINOR_KNOCK';
    else if (r < 0.88) tier = 'MUSCLE_STRAIN';
    else if (r < 0.98) tier = 'SPRAIN';
    else tier = 'SEVERE_LIGAMENT';
  }

  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  if (tier === 'MINOR_KNOCK') {
    const [labelId, labelEn] = pick([
      ['Benturan Pergelangan Ringan', 'Minor Ankle Knock'],
      ['Memar Tulang Kering', 'Shin Bruise'],
      ['Kram Otot Betis', 'Minor Calf Cramp'],
      ['Memar Paha (Dead Leg)', 'Dead Leg / Thigh Bruise'],
    ]);
    return {
      tier,
      severity: 'KNOCK',
      days: 2 + Math.floor(Math.random() * 4), // 2..5 days
      labelId,
      labelEn,
    };
  }

  if (tier === 'MUSCLE_STRAIN') {
    const [labelId, labelEn] = pick([
      ['Cedera Hamstring', 'Hamstring Strain'],
      ['Cedera Pangkal Paha (Groin)', 'Groin Strain'],
      ['Cedera Otot Betis', 'Calf Muscle Strain'],
      ['Cedera Otot Paha', 'Quadriceps Strain'],
    ]);
    return {
      tier,
      severity: 'SEVERE',
      days: 10 + Math.floor(Math.random() * 15), // 10..24 days
      labelId,
      labelEn,
    };
  }

  if (tier === 'SPRAIN') {
    const [labelId, labelEn] = pick([
      ['Keseleo Engkel (Ankle Sprain)', 'Ankle Ligament Sprain'],
      ['Keseleo Lutut Medial (MCL)', 'Medial Knee Sprain (MCL)'],
      ['Cedera Pergelangan Kaki', 'High Ankle Sprain'],
    ]);
    return {
      tier,
      severity: 'SEVERE',
      days: 14 + Math.floor(Math.random() * 11), // 14..24 days
      labelId,
      labelEn,
    };
  }

  const [labelId, labelEn] = pick([
    ['Robek Ligamen ACL Lutut', 'ACL Ligament Tear'],
    ['Robek Ligamen Lutut Berat', 'Major Knee Ligament Tear'],
    ['Fraktur Metatarsal / Pergelangan', 'Metatarsal / Ankle Fracture'],
    ['Robek Tendon Achilles', 'Achilles Tendon Rupture'],
  ]);
  return {
    tier: 'SEVERE_LIGAMENT',
    severity: 'SEVERE',
    days: 45 + Math.floor(Math.random() * 106), // 45..150 days
    labelId,
    labelEn,
  };
}

/**
 * Multi-factor injury probability multiplier shared by training & 2D match simulation:
 * Combines condition (<72% spike, <60% critical), Natural Fitness / Injury Proneness,
 * pressing/tempo intensity, fixture congestion (<=3 days rest), veteran age load
 * (Age >= 33 fatigued adds +20% strain risk), and Sports Science + Head Physio + Fitness Coach mitigation.
 */
export function computeMultiFactorInjuryMultiplier(params: {
  player: Player;
  conditionPct: number;
  pressing?: PressingIntensity;
  tempo?: string;
  restDaysSinceLastMatch?: number;
  sportsScienceLevel?: number; // 1..5
  medicalFacilityLevel?: number; // 1..20
  headPhysioSkill?: number; // 1..20
  fitnessCoachSkill?: number; // 1..20
}): {
  multiplier: number;
  veteranOverloadApplied: boolean;
  congestionApplied: boolean;
  mitigationFactor: number;
} {
  const {
    player,
    conditionPct,
    pressing = 'Standard',
    tempo = 'Standard',
    restDaysSinceLastMatch = 5,
    sportsScienceLevel = 1,
    medicalFacilityLevel = 10,
    headPhysioSkill = 10,
    fitnessCoachSkill = 10,
  } = params;

  // 1. Condition multiplier (sharp spike below 72%, critical danger below 60%)
  let condMult = 1.0;
  if (conditionPct < 60) condMult = 2.45;
  else if (conditionPct < 72) condMult = 1.65;
  else if (conditionPct < 80) condMult = 1.18;
  else if (conditionPct >= 90) condMult = 0.72;

  // 2. Natural Fitness & Injury Proneness
  const naturalFitness =
    (player as Player & { naturalFitness?: number }).naturalFitness ??
    player.attributes?.stamina ??
    12;
  const proneness = getPlayerInjuryProneness(player);
  const proneMult = clamp(proneness / 10, 0.55, 1.85);
  const natFitMult = clamp(1.18 - (naturalFitness / 20) * 0.36, 0.82, 1.16);

  // 3. Pressing / Tempo intensity load
  let intensityMult = 1.0;
  if (pressing === 'Urgent') intensityMult += 0.22;
  else if (pressing === 'High') intensityMult += 0.12;
  if (tempo === 'Much Higher') intensityMult += 0.16;
  else if (tempo === 'Higher') intensityMult += 0.08;

  // 4. Fixture congestion (<= 3 days rest)
  const congestionApplied = restDaysSinceLastMatch <= 3;
  const congestionMult = congestionApplied ? (restDaysSinceLastMatch <= 2 ? 1.38 : 1.24) : 1.0;

  // 5. Veteran Age Load (Age >= 33 starting fatigued adds +20% muscle-strain risk)
  const veteranOverloadApplied = player.age >= 33 && conditionPct < 84;
  const veteranMult = veteranOverloadApplied ? 1.2 : player.age >= 33 ? 1.08 : 1.0;

  // 6. Sports Science (Lv 1-5) + Medical Facility + Head Physio & Fitness Coach mitigation
  const ssNorm = clamp((sportsScienceLevel - 1) / 4, 0, 1); // 0..1
  const medNorm = clamp((medicalFacilityLevel - 4) / 16, 0, 1);
  const physioNorm = clamp((headPhysioSkill - 6) / 14, 0, 1);
  const fitnessNorm = clamp((fitnessCoachSkill - 6) / 14, 0, 1);
  const mitigationPct = clamp(ssNorm * 0.14 + medNorm * 0.1 + physioNorm * 0.12 + fitnessNorm * 0.08, 0, 0.4);
  const mitigationFactor = 1 - mitigationPct;

  const multiplier = clamp(
    condMult * proneMult * natFitMult * intensityMult * congestionMult * veteranMult * mitigationFactor,
    0.25,
    4.5,
  );
  return { multiplier, veteranOverloadApplied, congestionApplied, mitigationFactor };
}

/**
 * Computes realistic 10%–25% medical staff + facility rehab recovery acceleration percentage.
 */
export function computeMedicalRehabAccelerationPct(
  club: Club,
  staffRecord: CareerState['staff'],
): number {
  const clubStaff = Object.values(staffRecord ?? {}).filter((s) => s && s.clubId === club?.id);
  const headPhysio = clubStaff.find((s) => s.role === 'HeadPhysio');
  const fitnessCoach = clubStaff.find((s) => s.role === 'FitnessCoach');
  const physioSkill = headPhysio?.attributes?.physio ?? 9; // 1..20
  const fitnessSkill = fitnessCoach?.attributes?.fitness ?? 9; // 1..20
  const trainLvl = club?.finances?.trainingFacilityLevel ?? 10;
  const sportsSciLvl =
    (club as (Club & { facilities?: { sportsScienceLevel?: number } }) | undefined)?.facilities?.sportsScienceLevel ?? 1;
  const medLvl = club?.finances?.medicalFacilityLevel ?? Math.max(4, trainLvl - 1);
  // Weighted score 0..1 mapped cleanly into 10%..25%
  const normalized = clamp(
    ((physioSkill / 20) * 0.55 + (fitnessSkill / 20) * 0.2 + ((medLvl + Math.min(3, sportsSciLvl - 1)) / 20) * 0.25),
    0,
    1,
  );
  return Math.round(10 + normalized * 15); // 10..25%
}

export function computePlayerInjuryRisk(
  player: Player,
  club: Club,
  staffBonuses: ClubStaffBonuses,
  options?: { restDaysSinceLastMatch?: number },
): PlayerInjuryRiskProfile {
  if (player.injuryDays > 0 || (player.concussionProtocolDays ?? 0) > 0) {
    return {
      score: 96,
      tier: 'CRITICAL',
      workloadId: 'Dalam Perawatan',
      workloadEn: 'In Rehab',
      factorsId: [
        (player.concussionProtocolDays ?? 0) > 0
          ? 'Protokol Gegar Otak FIFA aktif'
          : `Cedera aktif (${player.injuryDays} hari tersisa)`,
      ],
      factorsEn: [
        (player.concussionProtocolDays ?? 0) > 0
          ? 'Mandatory FIFA Concussion Protocol active'
          : `Active injury (${player.injuryDays} days remaining)`,
      ],
    };
  }

  let score = 14;
  const factorsId: string[] = [];
  const factorsEn: string[] = [];

  // Fitness fatigue factor (< 72% sharp spike, < 60% critical danger)
  if (player.fitness < 60) {
    score += 44;
    factorsId.push(`Bahaya kritis (< 60%: ${Math.round(player.fitness)}%)`);
    factorsEn.push(`Critical danger (< 60%: ${Math.round(player.fitness)}%)`);
  } else if (player.fitness < 72) {
    score += 30;
    factorsId.push(`Kondisi < 72% — lonjakan risiko cedera (${Math.round(player.fitness)}%)`);
    factorsEn.push(`Condition < 72% — sharp injury risk spike (${Math.round(player.fitness)}%)`);
  } else if (player.fitness < 80) {
    score += 14;
    factorsId.push(`Kelelahan fisik (${Math.round(player.fitness)}%)`);
    factorsEn.push(`Elevated fatigue (${Math.round(player.fitness)}%)`);
  } else if (player.fitness < 90) {
    score += 5;
  } else {
    score -= 6;
  }

  // Player injury proneness (1..20) & Natural Fitness
  const proneness = getPlayerInjuryProneness(player);
  const naturalFitness =
    (player as Player & { naturalFitness?: number }).naturalFitness ??
    player.attributes?.stamina ??
    12;
  if (proneness >= 15) {
    score += 14;
    factorsId.push(`Riwayat rentan cedera (${proneness}/20)`);
    factorsEn.push(`High injury proneness (${proneness}/20)`);
  } else if (proneness >= 12) {
    score += 6;
  } else if (proneness <= 6) {
    score -= 5;
  }
  if (naturalFitness >= 16) {
    score -= 6;
  } else if (naturalFitness <= 9) {
    score += 6;
    factorsId.push(`Ketahanan fisik alami rendah (${naturalFitness}/20)`);
    factorsEn.push(`Low Natural Fitness (${naturalFitness}/20)`);
  }

  // Pressing & Tempo tactical intensity
  const ti = club.tactics?.teamInstructions;
  if (ti && (ti.pressing === 'Urgent' || ti.pressing === 'High' || ti.tempo === 'Much Higher')) {
    const tAdd = ti.pressing === 'Urgent' || ti.tempo === 'Much Higher' ? 9 : 5;
    score += tAdd;
    factorsId.push(`Intensitas taktik tinggi (${ti.pressing} Press / ${ti.tempo} Tempo)`);
    factorsEn.push(`High tactical intensity (${ti.pressing} Press / ${ti.tempo} Tempo)`);
  }

  // Fixture congestion (<= 3 days rest)
  const restDays = options?.restDaysSinceLastMatch ?? 5;
  if (restDays <= 3) {
    score += restDays <= 2 ? 15 : 10;
    factorsId.push(`Jadwal padat (istirahat ${restDays} hari)`);
    factorsEn.push(`Fixture congestion (${restDays}d rest)`);
  }

  // Sharpness under-conditioning (< 80% rehab/light-training caution)
  if (player.sharpness < 60) {
    score += 12;
    factorsId.push('Ketajaman laga sangat rendah (< 60%)');
    factorsEn.push('Very low match sharpness (< 60%)');
  } else if (player.sharpness < 80) {
    score += 6;
    factorsId.push(`Pemulihan bertahap (tajam ${Math.round(player.sharpness)}%)`);
    factorsEn.push(`Gradual return (sharpness ${Math.round(player.sharpness)}%)`);
  }

  // Team training schedule load
  const teamSchedule = club.teamTraining;
  if (teamSchedule === 'Physical Conditioning') {
    score += 12;
    factorsId.push('Program tim: Latihan Fisik Berat');
    factorsEn.push('Team schedule: Heavy Physical Conditioning');
  } else if (teamSchedule === 'Recovery & Rest') {
    score -= 10;
  }

  // Individual workload override
  const ind = player.individualIntensity ?? 'Normal';
  if (ind === 'Double') {
    score += 12;
    factorsId.push('Beban latihan individu Ganda');
    factorsEn.push('Double individual training workload');
  } else if (ind === 'Half') {
    score -= 9;
  } else if (ind === 'Rest') {
    score -= 16;
  }

  // Rest days granted
  if ((player.restDaysRemaining ?? 0) > 0) {
    score -= 14;
    factorsId.push(`Sedang diistirahatkan (${player.restDaysRemaining} hari)`);
    factorsEn.push(`Rested from training (${player.restDaysRemaining}d)`);
  }

  // Injection carry-over relapse risk
  if ((player.injectionRiskMatches ?? 0) > 0) {
    score += 24;
    factorsId.push('Efek suntikan pelindung (risiko kambuh tinggi)');
    factorsEn.push('Protective injection active (high relapse risk)');
  }

  // Age & Veteran overload (Age >= 33 fatigued adds +20% muscle strain risk)
  if (player.age >= 33) {
    const vetAdd = player.fitness < 84 ? 14 : 8;
    score += vetAdd;
    factorsId.push(
      player.fitness < 84
        ? `Beban veteran usia ${player.age} th (+20% risiko otot)`
        : `Faktor usia senior (${player.age} th)`,
    );
    factorsEn.push(
      player.fitness < 84
        ? `Fatigued veteran age ${player.age} (+20% strain risk)`
        : `Veteran load factor (age ${player.age})`,
    );
  } else if (player.age >= 30) {
    score += 5;
  }
  if (player.attributes.stamina <= 9) {
    score += 7;
    factorsId.push('Daya tahan stamina di bawah rata-rata');
    factorsEn.push('Below-average stamina resilience');
  }

  // Sports Science (Lv 1–5) + Medical facility + Head Physio / Fitness Coach mitigation
  const sportsSciLvl =
    (club as Club & { facilities?: { sportsScienceLevel?: number } }).facilities?.sportsScienceLevel ?? 1;
  const medLvl = club.finances.medicalFacilityLevel ?? Math.max(4, club.finances.trainingFacilityLevel - 1);
  score -= Math.round((medLvl - 5) * 0.55 + Math.max(0, sportsSciLvl - 1) * 2.2);
  score -= Math.round((staffBonuses.fitnessRecoveryBonus ?? 4) * 0.5 + (staffBonuses.injuryHealExtraDays ?? 0) * 1.4);

  score = clamp(Math.round(score), 5, 98);

  const tier: InjuryRiskTier =
    score >= 72 ? 'CRITICAL' : score >= 52 ? 'HIGH' : score >= 32 ? 'MODERATE' : 'LOW';

  const workloadId =
    ind === 'Rest' || (player.restDaysRemaining ?? 0) > 0
      ? 'Istirahat'
      : ind === 'Double' || teamSchedule === 'Physical Conditioning'
      ? 'Berat'
      : ind === 'Half' || teamSchedule === 'Recovery & Rest'
      ? 'Ringan'
      : 'Normal';

  const workloadEn =
    ind === 'Rest' || (player.restDaysRemaining ?? 0) > 0
      ? 'Resting'
      : ind === 'Double' || teamSchedule === 'Physical Conditioning'
      ? 'Heavy'
      : ind === 'Half' || teamSchedule === 'Recovery & Rest'
      ? 'Light'
      : 'Normal';

  if (factorsId.length === 0) {
    factorsId.push('Kondisi fisik stabil & beban kerja terkendali');
    factorsEn.push('Stable physical load & controlled workload');
  }

  return { score, tier, workloadId, workloadEn, factorsId, factorsEn };
}

export function getSpecialistTreatmentCost(player: Player, club: Club): number {
  const tierMult = club.tier === 'LIGA_1' ? 1 : club.tier === 'LIGA_2' ? 0.55 : 0.3;
  const base = 65_000_000 + Math.min(30, player.injuryDays) * 12_000_000;
  return Math.round((base * tierMult) / 5_000_000) * 5_000_000;
}

export function applyMedicalTreatment(
  career: CareerState,
  playerId: string,
  mode: 'Standard' | 'Specialist' | 'Injection',
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const player = career.players[playerId];
  const club = career.clubs[career.userClubId];
  if (!player || !club || player.clubId !== club.id) {
    return {
      career,
      ok: false,
      messageId: 'Pemain tidak ditemukan di skuad.',
      messageEn: 'Player not found in squad.',
    };
  }
  if ((player.concussionProtocolDays ?? 0) > 0) {
    return {
      career,
      ok: false,
      messageId: `${player.name} berada dalam Protokol Gegar Otak FIFA wajib dan tidak dapat dipercepat.`,
      messageEn: `${player.name} is under mandatory FIFA Concussion Protocol and cannot be rushed back.`,
    };
  }
  if (player.injuryDays <= 0) {
    return {
      career,
      ok: false,
      messageId: `${player.name} sudah tidak mengalami cedera aktif.`,
      messageEn: `${player.name} has no active injury.`,
    };
  }

  const next: CareerState = fastCloneCareer(career);
  const target = next.players[playerId];
  const nextClub = next.clubs[next.userClubId];

  if (mode === 'Standard') {
    target.treatmentMode = 'Standard';
    return {
      career: next,
      ok: true,
      messageId: `${target.name} mengikuti rehabilitasi standar bersama tim fisioterapis klub.`,
      messageEn: `${target.name} assigned to standard club physiotherapy rehab.`,
    };
  }

  if (mode === 'Specialist') {
    if (target.treatmentMode === 'Specialist') {
      return {
        career,
        ok: false,
        messageId: `${target.name} sudah menjalani terapi spesialis.`,
        messageEn: `${target.name} is already receiving specialist treatment.`,
      };
    }
    const cost = getSpecialistTreatmentCost(target, nextClub);
    if (nextClub.finances.balance < cost) {
      return {
        career,
        ok: false,
        messageId: 'Saldo kas klub tidak mencukupi untuk mengirim pemain ke dokter spesialis.',
        messageEn: 'Insufficient club balance to send player to a specialist.',
      };
    }
    const cutDays = Math.max(1, Math.round(target.injuryDays * 0.36));
    target.injuryDays = Math.max(1, target.injuryDays - cutDays);
    target.treatmentMode = 'Specialist';
    nextClub.finances.balance -= cost;
    nextClub.finances.ledger.unshift({
      id: `led_med_${target.id}_${next.currentDate}`,
      date: next.currentDate,
      category: 'Facility',
      descriptionId: `Terapi spesialis medis untuk ${target.name} (-${cutDays} hari pemulihan)`,
      descriptionEn: `Specialist medical rehab for ${target.name} (-${cutDays} recovery days)`,
      amount: -cost,
    });
    return {
      career: next,
      ok: true,
      messageId: `${target.name} dikirim ke spesialis! Estimasi pulih berkurang ${cutDays} hari.`,
      messageEn: `${target.name} sent to specialist! Recovery reduced by ${cutDays} days.`,
    };
  }

  // Injection mode (only minor injuries <= 5 days)
  if (target.injuryDays > 5) {
    return {
      career,
      ok: false,
      messageId: 'Suntikan pelindung hanya diizinkan untuk cedera ringan (maks. 5 hari).',
      messageEn: 'Protective injections are only permitted for minor knocks (max 5 days).',
    };
  }
  target.injuryDays = 0;
  target.treatmentMode = 'Injection';
  target.injectionRiskMatches = 2;
  target.fitness = clamp(target.fitness - 8, 56, 86);
  return {
    career: next,
    ok: true,
    messageId: `${target.name} mendapat suntikan pelindung dan siap dimainkan, namun risiko kambuh meningkat selama 2 laga.`,
    messageEn: `${target.name} received a protective injection and is cleared to play, with elevated relapse risk for 2 matches.`,
  };
}

// ============================================================================
// 2. SCOUT CENTER ENGINE (Packages, Regional Knowledge, Recruitment Focuses)
// ============================================================================

export interface ScoutingPackageMeta {
  id: ScoutingPackageTier;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
  weeklyCost: number;
  coveredRegions: ScoutRegionKey[];
  maxFocuses: number;
}

export const SCOUTING_PACKAGES: ScoutingPackageMeta[] = [
  {
    id: 'DomesticBasic',
    nameId: 'Domestik Dasar',
    nameEn: 'Domestic Basic',
    descId: 'Pemantauan dasar kompetisi domestik klub tanpa biaya tambahan mingguan.',
    descEn: 'Core domestic league coverage with no extra weekly scouting fee.',
    weeklyCost: 0,
    coveredRegions: ['LIGA_1', 'LIGA_2'],
    maxFocuses: 2,
  },
  {
    id: 'NusantaraFull',
    nameId: 'Piramida Nasional Lengkap',
    nameEn: 'Full National Pyramid',
    descId: 'Cakupan penuh Divisi 1 & Divisi 2 domestik beserta liga tetangga terdekat.',
    descEn: 'Complete domestic 2-tier coverage plus immediate regional scouting feeds.',
    weeklyCost: 22_000_000,
    coveredRegions: [
      'LIGA_1',
      'LIGA_2',
      'LIGA_NUSANTARA',
      'ENG_LEAGUES',
      'ESP_LEAGUES',
      'ITA_LEAGUES',
      'GER_LEAGUES',
      'FRA_LEAGUES',
      'NED_POR_LEAGUES',
    ],
    maxFocuses: 3,
  },
  {
    id: 'ASEAN_EastAsia',
    nameId: 'Jaringan Kontinental (Eropa / Asia)',
    nameEn: 'Continental Network (Europe / Asia)',
    descId: 'Membuka jaringan scout luas lintas liga utama Eropa Barat/Selatan atau Asia Timur & ASEAN.',
    descEn: 'Expands scout network across major European leagues or East Asia & ASEAN competitions.',
    weeklyCost: 60_000_000,
    coveredRegions: [
      'LIGA_1',
      'LIGA_2',
      'LIGA_NUSANTARA',
      'ENG_LEAGUES',
      'ESP_LEAGUES',
      'ITA_LEAGUES',
      'GER_LEAGUES',
      'FRA_LEAGUES',
      'NED_POR_LEAGUES',
      'THAI_LEAGUE_1',
      'MALAYSIA_SUPER',
      'V_LEAGUE_1',
      'SINGAPORE_PL',
      'J1_LEAGUE',
      'K_LEAGUE_1',
    ],
    maxFocuses: 4,
  },
  {
    id: 'AllAsia',
    nameId: 'Jaringan Elit Global (18 Negara)',
    nameEn: 'Global Elite Network (18 Nations)',
    descId: 'Akses penuh seluruh 36 liga aktif di 7 negara Eropa dan 11 negara Asia–Pasifik.',
    descEn: 'Full elite scouting access across all 36 leagues in 7 European and 11 Asia-Pacific nations.',
    weeklyCost: 115_000_000,
    coveredRegions: [
      'LIGA_1',
      'LIGA_2',
      'LIGA_NUSANTARA',
      'ENG_LEAGUES',
      'ESP_LEAGUES',
      'ITA_LEAGUES',
      'GER_LEAGUES',
      'FRA_LEAGUES',
      'NED_POR_LEAGUES',
      'THAI_LEAGUE_1',
      'MALAYSIA_SUPER',
      'V_LEAGUE_1',
      'SINGAPORE_PL',
      'J1_LEAGUE',
      'K_LEAGUE_1',
      'A_LEAGUE',
      'SAUDI_PRO',
      'CHINESE_SUPER',
      'QATAR_STARS',
    ],
    maxFocuses: 5,
  },
];

export function getScoutingPackageMeta(tier?: ScoutingPackageTier): ScoutingPackageMeta {
  return SCOUTING_PACKAGES.find((p) => p.id === tier) ?? SCOUTING_PACKAGES[1];
}

export interface ScoutRegionMeta {
  key: ScoutRegionKey;
  labelId: string;
  labelEn: string;
  zoneId: string;
  zoneEn: string;
  code: string;
  assignDays: number;
  assignCost: number;
}

export const SCOUT_REGIONS_META: ScoutRegionMeta[] = [
  {
    key: 'ENG_LEAGUES',
    labelId: 'Inggris (PL & Championship)',
    labelEn: 'England (PL & Championship)',
    zoneId: 'Eropa',
    zoneEn: 'Europe',
    code: 'ENG',
    assignDays: 8,
    assignCost: 75_000_000,
  },
  {
    key: 'ESP_LEAGUES',
    labelId: 'Spanyol (La Liga 1 & 2)',
    labelEn: 'Spain (La Liga 1 & 2)',
    zoneId: 'Eropa',
    zoneEn: 'Europe',
    code: 'ESP',
    assignDays: 8,
    assignCost: 70_000_000,
  },
  {
    key: 'ITA_LEAGUES',
    labelId: 'Italia (Serie A & B)',
    labelEn: 'Italy (Serie A & B)',
    zoneId: 'Eropa',
    zoneEn: 'Europe',
    code: 'ITA',
    assignDays: 8,
    assignCost: 68_000_000,
  },
  {
    key: 'GER_LEAGUES',
    labelId: 'Jerman (Bundesliga 1 & 2)',
    labelEn: 'Germany (Bundesliga 1 & 2)',
    zoneId: 'Eropa',
    zoneEn: 'Europe',
    code: 'GER',
    assignDays: 8,
    assignCost: 68_000_000,
  },
  {
    key: 'FRA_LEAGUES',
    labelId: 'Prancis (Ligue 1 & 2)',
    labelEn: 'France (Ligue 1 & 2)',
    zoneId: 'Eropa',
    zoneEn: 'Europe',
    code: 'FRA',
    assignDays: 8,
    assignCost: 62_000_000,
  },
  {
    key: 'NED_POR_LEAGUES',
    labelId: 'Belanda & Portugal (D1 & D2)',
    labelEn: 'Netherlands & Portugal (D1 & D2)',
    zoneId: 'Eropa',
    zoneEn: 'Europe',
    code: 'EU2',
    assignDays: 7,
    assignCost: 56_000_000,
  },
  {
    key: 'J1_LEAGUE',
    labelId: 'Jepang (J1 & J2 League)',
    labelEn: 'Japan (J1 & J2 League)',
    zoneId: 'Asia Timur',
    zoneEn: 'East Asia',
    code: 'JPN',
    assignDays: 9,
    assignCost: 48_000_000,
  },
  {
    key: 'K_LEAGUE_1',
    labelId: 'Korea Selatan (K League 1 & 2)',
    labelEn: 'South Korea (K League 1 & 2)',
    zoneId: 'Asia Timur',
    zoneEn: 'East Asia',
    code: 'KOR',
    assignDays: 9,
    assignCost: 45_000_000,
  },
  {
    key: 'SAUDI_PRO',
    labelId: 'Arab Saudi (Pro & First Div)',
    labelEn: 'Saudi Arabia (Pro & First Div)',
    zoneId: 'Asia Barat',
    zoneEn: 'West Asia',
    code: 'KSA',
    assignDays: 10,
    assignCost: 65_000_000,
  },
  {
    key: 'CHINESE_SUPER',
    labelId: 'Tiongkok (CSL & League One)',
    labelEn: 'China (CSL & League One)',
    zoneId: 'Asia Timur',
    zoneEn: 'East Asia',
    code: 'CHN',
    assignDays: 9,
    assignCost: 44_000_000,
  },
  {
    key: 'QATAR_STARS',
    labelId: 'Qatar (Stars & Second Div)',
    labelEn: 'Qatar (Stars & Second Div)',
    zoneId: 'Asia Barat',
    zoneEn: 'West Asia',
    code: 'QAT',
    assignDays: 9,
    assignCost: 46_000_000,
  },
  {
    key: 'A_LEAGUE',
    labelId: 'Australia (A-League & NPL)',
    labelEn: 'Australia (A-League & NPL)',
    zoneId: 'Asia–Pasifik',
    zoneEn: 'Asia–Pacific',
    code: 'AUS',
    assignDays: 8,
    assignCost: 42_000_000,
  },
  {
    key: 'LIGA_1',
    labelId: 'Indonesia Liga 1',
    labelEn: 'Indonesia Liga 1',
    zoneId: 'ASEAN',
    zoneEn: 'ASEAN',
    code: 'ID1',
    assignDays: 5,
    assignCost: 18_000_000,
  },
  {
    key: 'LIGA_2',
    labelId: 'Indonesia Liga 2',
    labelEn: 'Indonesia Liga 2',
    zoneId: 'ASEAN',
    zoneEn: 'ASEAN',
    code: 'ID2',
    assignDays: 6,
    assignCost: 14_000_000,
  },
  {
    key: 'THAI_LEAGUE_1',
    labelId: 'Thailand (T1 & T2)',
    labelEn: 'Thailand (T1 & T2)',
    zoneId: 'ASEAN',
    zoneEn: 'ASEAN',
    code: 'THA',
    assignDays: 7,
    assignCost: 30_000_000,
  },
  {
    key: 'MALAYSIA_SUPER',
    labelId: 'Malaysia (Super & A1)',
    labelEn: 'Malaysia (Super & A1)',
    zoneId: 'ASEAN',
    zoneEn: 'ASEAN',
    code: 'MAS',
    assignDays: 7,
    assignCost: 28_000_000,
  },
  {
    key: 'V_LEAGUE_1',
    labelId: 'Vietnam (V.League 1 & 2)',
    labelEn: 'Vietnam (V.League 1 & 2)',
    zoneId: 'ASEAN',
    zoneEn: 'ASEAN',
    code: 'VIE',
    assignDays: 6,
    assignCost: 24_000_000,
  },
  {
    key: 'SINGAPORE_PL',
    labelId: 'Singapura (SPL & NFL)',
    labelEn: 'Singapore (SPL & NFL)',
    zoneId: 'ASEAN',
    zoneEn: 'ASEAN',
    code: 'SGP',
    assignDays: 5,
    assignCost: 20_000_000,
  },
];

export function buildInitialRegionalKnowledge(club?: Club): Record<ScoutRegionKey, number> {
  const isEuro = club?.confederation === 'EUROPE' || club?.region === 'EUROPE';
  const nid = club?.nationId;
  return {
    ENG_LEAGUES: nid === 'ENG' ? 92 : isEuro ? 52 : 18,
    ESP_LEAGUES: nid === 'ESP' ? 92 : isEuro ? 50 : 16,
    ITA_LEAGUES: nid === 'ITA' ? 92 : isEuro ? 48 : 16,
    GER_LEAGUES: nid === 'GER' ? 92 : isEuro ? 48 : 16,
    FRA_LEAGUES: nid === 'FRA' ? 92 : isEuro ? 46 : 16,
    NED_POR_LEAGUES: nid === 'NED' || nid === 'POR' ? 90 : isEuro ? 48 : 16,
    LIGA_1: nid === 'IDN' ? 90 : !isEuro ? 44 : 14,
    LIGA_2: nid === 'IDN' ? 84 : !isEuro ? 30 : 10,
    LIGA_NUSANTARA: nid === 'IDN' ? 54 : 10,
    THAI_LEAGUE_1: nid === 'THA' ? 90 : !isEuro ? 40 : 12,
    MALAYSIA_SUPER: nid === 'MAS' ? 90 : !isEuro ? 42 : 12,
    V_LEAGUE_1: nid === 'VIE' ? 90 : !isEuro ? 36 : 12,
    SINGAPORE_PL: nid === 'SGP' ? 90 : !isEuro ? 38 : 12,
    J1_LEAGUE: nid === 'JPN' ? 92 : !isEuro ? 42 : 24,
    K_LEAGUE_1: nid === 'KOR' ? 92 : !isEuro ? 40 : 22,
    A_LEAGUE: nid === 'AUS' ? 90 : !isEuro ? 36 : 18,
    SAUDI_PRO: nid === 'KSA' ? 92 : !isEuro ? 34 : 24,
    CHINESE_SUPER: nid === 'CHN' ? 90 : !isEuro ? 34 : 16,
    QATAR_STARS: nid === 'QAT' ? 90 : !isEuro ? 32 : 16,
  };
}

export function getPlayerRegionKey(player: Player, clubs: Record<string, Club>): ScoutRegionKey | null {
  if (!player.clubId) return 'LIGA_2';
  const c = clubs[player.clubId];
  if (!c) return null;
  if (c.nationId) {
    switch (c.nationId) {
      case 'ENG': return 'ENG_LEAGUES';
      case 'ESP': return 'ESP_LEAGUES';
      case 'ITA': return 'ITA_LEAGUES';
      case 'GER': return 'GER_LEAGUES';
      case 'FRA': return 'FRA_LEAGUES';
      case 'NED':
      case 'POR': return 'NED_POR_LEAGUES';
      case 'JPN': return 'J1_LEAGUE';
      case 'KOR': return 'K_LEAGUE_1';
      case 'KSA': return 'SAUDI_PRO';
      case 'CHN': return 'CHINESE_SUPER';
      case 'QAT': return 'QATAR_STARS';
      case 'AUS': return 'A_LEAGUE';
      case 'THA': return 'THAI_LEAGUE_1';
      case 'MAS': return 'MALAYSIA_SUPER';
      case 'VIE': return 'V_LEAGUE_1';
      case 'SGP': return 'SINGAPORE_PL';
      case 'IDN': return c.division === 2 ? 'LIGA_2' : 'LIGA_1';
    }
  }
  if (c.region === 'ASIA' && c.asianLeagueId) return c.asianLeagueId;
  return c.tier;
}

const EUROPEAN_REGION_KEYS = new Set<ScoutRegionKey>([
  'ENG_LEAGUES',
  'ESP_LEAGUES',
  'ITA_LEAGUES',
  'GER_LEAGUES',
  'FRA_LEAGUES',
  'NED_POR_LEAGUES',
]);

export function scorePlayerForFocus(
  player: Player,
  focus: RecruitmentFocus,
  career: CareerState,
  precomputedAvgStarterCa?: number,
): number {
  let avgStarterCa = precomputedAvgStarterCa;
  if (avgStarterCa === undefined) {
    const userClub = career.clubs[career.userClubId];
    avgStarterCa = userClub
      ? Math.max(
          52,
          Object.values(career.players)
            .filter((p) => p.clubId === userClub.id && !p.isAcademy)
            .sort((a, b) => b.ca - a.ca)
            .slice(0, 11)
            .reduce((s, p) => s + p.ca, 0) / 11,
        )
      : 65;
  }

  const caFit = clamp((player.ca - (avgStarterCa - 10)) * 2.1, 0, 42);
  const paFit = clamp((player.dynamicPa - focus.minPotential + 8) * 1.8, 0, 32);
  const valueFit =
    focus.maxBudget > 0 ? clamp((1 - player.marketValue / (focus.maxBudget * 1.15)) * 18, 0, 18) : 10;
  const ageBonus = player.age <= 23 ? 8 : player.age <= 27 ? 5 : 2;
  const contractBonus = player.contractYears <= 1 ? 6 : 0;

  return clamp(Math.round(caFit + paFit + valueFit + ageBonus + contractBonus), 30, 99);
}

export function getScoutLetterGrade(score: number): 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D' {
  if (score >= 88) return 'A+';
  if (score >= 80) return 'A';
  if (score >= 73) return 'B+';
  if (score >= 66) return 'B';
  if (score >= 58) return 'C+';
  if (score >= 50) return 'C';
  return 'D';
}

export function evaluateRecruitmentFocus(focus: RecruitmentFocus, career: CareerState): string[] {
  const pkg = getScoutingPackageMeta(career.scoutingPackage);
  const covered = new Set<ScoutRegionKey>(pkg.coveredRegions);
  const allPlayers = Object.values(career.players);

  const ownSenior: Player[] = [];
  const candidates: Player[] = [];

  for (let i = 0; i < allPlayers.length; i++) {
    const p = allPlayers[i];
    if (p.isAcademy) continue;
    if (p.clubId === career.userClubId) {
      ownSenior.push(p);
      continue;
    }
    if (p.age < focus.minAge || p.age > focus.maxAge) continue;
    if (focus.posCategory !== 'ALL' && getPositionCategory(p.position) !== focus.posCategory) continue;
    if (p.dynamicPa < focus.minPotential) continue;
    if (focus.maxBudget > 0 && p.clubId && p.marketValue > focus.maxBudget) continue;

    const rKey = getPlayerRegionKey(p, career.clubs);
    if (!career.isGlobalWorld && rKey && !covered.has(rKey) && focus.region === 'ALL') continue;

    if (focus.region === 'EUROPE_ALL') {
      if (!rKey || !EUROPEAN_REGION_KEYS.has(rKey)) continue;
    } else if (focus.region === 'ID_ALL') {
      if (rKey !== 'LIGA_1' && rKey !== 'LIGA_2' && rKey !== 'LIGA_NUSANTARA') continue;
    } else if (focus.region === 'ASIA_ALL') {
      if (!rKey || EUROPEAN_REGION_KEYS.has(rKey)) continue;
    } else if (focus.region !== 'ALL') {
      if (rKey !== focus.region) continue;
    }
    candidates.push(p);
  }

  const avgStarterCa =
    ownSenior.length > 0
      ? Math.max(
          52,
          ownSenior
            .sort((a, b) => b.ca - a.ca)
            .slice(0, 11)
            .reduce((s, p) => s + p.ca, 0) / 11,
        )
      : 65;

  return candidates
    .map((p) => ({ id: p.id, score: scorePlayerForFocus(p, focus, career, avgStarterCa) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((item) => item.id);
}

export function buildDefaultRecruitmentFocuses(career: CareerState): RecruitmentFocus[] {
  const userClub = career.clubs[career.userClubId];
  const isEuro = userClub?.confederation === 'EUROPE' || userClub?.region === 'EUROPE';
  const budgetCap = Math.max(2_200_000_000, Math.round((userClub?.finances.transferBudget ?? 3_000_000_000) * 1.15));
  const minPaBase = Math.max(62, Math.min(84, (userClub?.reputation ?? 68) + 2));

  const f1: RecruitmentFocus = {
    id: 'focus_u23_wonderkids',
    name: isEuro ? 'U-23 European Wonderkids' : 'U-23 Regional Wonderkids',
    region: isEuro ? 'EUROPE_ALL' : 'ASIA_ALL',
    posCategory: 'ALL',
    minAge: 17,
    maxAge: 23,
    maxBudget: budgetCap,
    minPotential: minPaBase,
    priority: 'Top',
    active: true,
    createdDate: career.currentDate,
    matchedPlayerIds: [],
  };
  const f2: RecruitmentFocus = {
    id: 'focus_first_team_mid',
    name: 'First-Team Midfield Reinforcement',
    region: 'ALL',
    posCategory: 'MID',
    minAge: 20,
    maxAge: 29,
    maxBudget: budgetCap,
    minPotential: Math.max(60, minPaBase - 3),
    priority: 'Standard',
    active: true,
    createdDate: career.currentDate,
    matchedPlayerIds: [],
  };
  f1.matchedPlayerIds = evaluateRecruitmentFocus(f1, career);
  f2.matchedPlayerIds = evaluateRecruitmentFocus(f2, career);
  return [f1, f2];
}

export function refreshAllRecruitmentFocuses(career: CareerState): void {
  if (!career.recruitmentFocuses || career.recruitmentFocuses.length === 0) return;
  if (!career.scoutingKnowledge) career.scoutingKnowledge = {};

  career.recruitmentFocuses = career.recruitmentFocuses.map((focus) => {
    if (!focus.active) return focus;
    const matched = evaluateRecruitmentFocus(focus, career);
    // Gradually improve knowledge on top matched players
    matched.slice(0, 5).forEach((pid) => {
      const cur = career.scoutingKnowledge![pid] ?? 20;
      const gain = focus.priority === 'Top' ? 14 : 8;
      career.scoutingKnowledge![pid] = Math.min(92, cur + gain);
    });
    return { ...focus, matchedPlayerIds: matched };
  });
}

// ============================================================================
// 3. BOARD ROOM ENGINE (Club Vision, Confidence A-F, Monthly Review, Requests)
// ============================================================================

export function buildDefaultBoardVision(club: Club): BoardVision {
  const isLiga1 = club.tier === 'LIGA_1';
  const isLiga2 = club.tier === 'LIGA_2';

  const year2PlanId = isLiga1
    ? club.targetPosition <= 4
      ? 'Pertahankan tiket kompetisi Asia & perkuat kedalaman skuad'
      : 'Menembus 6 besar Liga 1 secara konsisten'
    : isLiga2
    ? 'Promosi ke Liga 1 & amankan stabilitas finansial klub'
    : 'Promosi ke Liga 2 Championship & bangun fondasi akademi';

  const year2PlanEn = isLiga1
    ? club.targetPosition <= 4
      ? 'Maintain Asian competition qualification & deepen squad quality'
      : 'Establish a consistent Liga 1 top-6 finish'
    : isLiga2
    ? 'Win promotion to Liga 1 & consolidate financial stability'
    : 'Win promotion to Liga 2 Championship & build academy foundations';

  const year3PlanId = isLiga1
    ? club.targetPosition <= 4
      ? 'Juara Liga 1 Indonesia & bersaing di fase gugur AFC'
      : 'Tantang zona papan atas & orbitkan lulusan akademi U-19'
    : isLiga2
    ? 'Bertahan solid di papan tengah Liga 1 Indonesia'
    : 'Bersaing di papan atas Liga 2 dengan skuad muda berkelanjutan';

  const year3PlanEn = isLiga1
    ? club.targetPosition <= 4
      ? 'Win Liga 1 title & compete in AFC knockout rounds'
      : 'Challenge for top-four finishes while promoting U-19 graduates'
    : isLiga2
    ? 'Consolidate as an established mid-table Liga 1 side'
    : 'Compete in the upper half of Liga 2 with sustainable youth talent';

  const culturePillars: BoardCulturePillar[] = [
    {
      id: 'pillar_youth',
      titleId: 'Orbitkan Talenta Muda U-23',
      titleEn: 'Develop U-23 Talent',
      descId: 'Beri menit bermain reguler kepada pemain muda di skuad utama.',
      descEn: 'Give regular squad involvement to U-23 prospects.',
      metricKey: 'YOUTH_MINUTES',
    },
    {
      id: 'pillar_wage',
      titleId: 'Disiplin Batas Gaji Klub',
      titleEn: 'Work Within Wage Budget',
      descId: 'Jaga pengeluaran gaji mingguan skuad tetap di bawah plafon direksi.',
      descEn: 'Keep weekly squad wages strictly within the board wage ceiling.',
      metricKey: 'WAGE_DISCIPLINE',
    },
    {
      id: 'pillar_style',
      titleId: 'Sepak Bola Progresif & Menghibur',
      titleEn: 'Play Progressive Attacking Football',
      descId: 'Pertahankan mentalitas positif dan produktivitas gol di liga.',
      descEn: 'Maintain proactive mentality and strong attacking output.',
      metricKey: 'ATTACKING_STYLE',
    },
    {
      id: 'pillar_harmony',
      titleId: 'Harmoni Ruang Ganti Stabil',
      titleEn: 'Maintain Dressing Room Harmony',
      descId: 'Jaga kekompakan skuad & dukungan pemain terhadap manajer.',
      descEn: 'Keep squad cohesion and managerial backing above 65%.',
      metricKey: 'SQUAD_HARMONY',
    },
  ];

  return {
    seasonObjectiveId: club.boardExpectationId,
    seasonObjectiveEn: club.boardExpectationEn,
    year2PlanId,
    year2PlanEn,
    year3PlanId,
    year3PlanEn,
    culturePillars,
  };
}

export interface PillarEvaluation {
  pillar: BoardCulturePillar;
  progress: number; // 0..100
  status: 'ACHIEVED' | 'ON_TRACK' | 'AT_RISK';
  detailId: string;
  detailEn: string;
}

export function evaluateBoardCulturePillars(career: CareerState): PillarEvaluation[] {
  const club = career.clubs[career.userClubId];
  const vision = career.boardVision ?? buildDefaultBoardVision(club);
  const squad = Object.values(career.players).filter((p) => p.clubId === club.id && !p.isAcademy);
  const standing = career.standings[club.id];
  const dynamics = career.clubDynamics;

  return vision.culturePillars.map((pillar) => {
    if (pillar.metricKey === 'YOUTH_MINUTES') {
      const u23Count = squad.filter((p) => p.age <= 23).length;
      const u23Starters = club.tactics.slots.filter((s) => {
        const p = s.playerId ? career.players[s.playerId] : null;
        return p && p.age <= 23;
      }).length;
      const progress = clamp(Math.round(u23Count * 8 + u23Starters * 16), 15, 100);
      return {
        pillar,
        progress,
        status: progress >= 75 ? 'ACHIEVED' : progress >= 50 ? 'ON_TRACK' : 'AT_RISK',
        detailId: `${u23Count} pemain U-23 di tim utama (${u23Starters} starter inti)`,
        detailEn: `${u23Count} U-23 players in senior squad (${u23Starters} starting XI)`,
      };
    }

    if (pillar.metricKey === 'WAGE_DISCIPLINE') {
      const wageUsed = squad.reduce((s, p) => s + p.wageWeekly, 0);
      const ratio = club.finances.wageBudgetWeekly > 0 ? wageUsed / club.finances.wageBudgetWeekly : 1;
      const progress = ratio <= 0.92 ? 96 : ratio <= 1.0 ? 80 : clamp(Math.round(115 - ratio * 65), 15, 58);
      return {
        pillar,
        progress,
        status: ratio <= 0.95 ? 'ACHIEVED' : ratio <= 1.05 ? 'ON_TRACK' : 'AT_RISK',
        detailId: `Pemakaian gaji ${Math.round(ratio * 100)}% dari batas mingguan`,
        detailEn: `Wage spend at ${Math.round(ratio * 100)}% of weekly budget`,
      };
    }

    if (pillar.metricKey === 'ATTACKING_STYLE') {
      const ment = club.tactics.teamInstructions.mentality;
      const mentBonus = ment === 'Attacking' ? 28 : ment === 'Positive' ? 22 : ment === 'Balanced' ? 12 : 0;
      const gpg = standing && standing.played > 0 ? standing.gf / standing.played : 1.4;
      const progress = clamp(Math.round(40 + mentBonus + gpg * 20), 20, 100);
      return {
        pillar,
        progress,
        status: progress >= 76 ? 'ACHIEVED' : progress >= 55 ? 'ON_TRACK' : 'AT_RISK',
        detailId: `Mentalitas ${ment} · rata-rata ${gpg.toFixed(1)} gol/laga`,
        detailEn: `${ment} mentality · ${gpg.toFixed(1)} goals/match avg`,
      };
    }

    // SQUAD_HARMONY
    const cohesion = dynamics?.cohesion ?? 72;
    const support = dynamics?.managerSupport ?? 72;
    const avg = Math.round((cohesion + support) / 2);
    return {
      pillar,
      progress: clamp(avg, 15, 100),
      status: avg >= 76 ? 'ACHIEVED' : avg >= 58 ? 'ON_TRACK' : 'AT_RISK',
      detailId: `Kohesi ${cohesion}% · Dukungan manajer ${support}%`,
      detailEn: `Cohesion ${cohesion}% · Manager support ${support}%`,
    };
  });
}

export interface BoardConfidenceBreakdown {
  overall: number;
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D' | 'F';
  jobSecurityId: string;
  jobSecurityEn: string;
  jobSecurityLevel: 'UNTOUCHABLE' | 'VERY_SECURE' | 'SECURE' | 'STABLE' | 'INSECURE' | 'UNDER_PRESSURE';
  fanConfidence: number;
  leaguePosition: number;
  pillars: {
    competition: number;
    finances: number;
    tacticsVision: number;
    dressingRoom: number;
  };
}

export function getBoardLetterGrade(score: number): BoardConfidenceBreakdown['grade'] {
  if (score >= 90) return 'A+';
  if (score >= 82) return 'A';
  if (score >= 74) return 'B+';
  if (score >= 66) return 'B';
  if (score >= 58) return 'C+';
  if (score >= 50) return 'C';
  if (score >= 38) return 'D';
  return 'F';
}

export function getUserLeaguePosition(career: CareerState): number {
  const club = career.clubs[career.userClubId];
  const groupClubs = Object.values(career.clubs).filter(
    (c) => c.region !== 'ASIA' && c.tier === club.tier && c.group === club.group,
  );
  const sorted = groupClubs
    .map((c) => {
      const s = career.standings[c.id];
      return {
        id: c.id,
        pts: s?.points ?? 0,
        gd: (s?.gf ?? 0) - (s?.ga ?? 0),
        gf: s?.gf ?? 0,
        name: c.name,
      };
    })
    .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name));
  const idx = sorted.findIndex((s) => s.id === club.id);
  return idx >= 0 ? idx + 1 : club.targetPosition;
}

export type ClubSeasonObjectiveTier =
  | 'TITLE_CHALLENGE'
  | 'CONTINENTAL_QUALIFICATION'
  | 'MID_TABLE'
  | 'AVOID_RELEGATION';

export interface ClubSeasonObjectiveProfile {
  tier: ClubSeasonObjectiveTier;
  labelId: string;
  labelEn: string;
  expectedWinRate: number;
  relegationZoneStart: number;
  leagueSize: number;
}

export function resolveClubSeasonObjective(
  club: Club,
  career: CareerState,
): ClubSeasonObjectiveProfile {
  const peerClubs = Object.values(career.clubs).filter(
    (c) =>
      (club.worldLeagueId && c.worldLeagueId === club.worldLeagueId) ||
      (!club.worldLeagueId && c.tier === club.tier && (club.tier === 'LIGA_1' || c.group === club.group)),
  );
  const leagueSize = Math.max(10, peerClubs.length || 18);
  const relegationZoneStart = Math.max(leagueSize - 2, Math.round(leagueSize * 0.83));
  const target = clamp(club.targetPosition || Math.round(leagueSize * 0.5), 1, leagueSize);

  if (target <= 2) {
    return {
      tier: 'TITLE_CHALLENGE',
      labelId: 'Perebutan Juara',
      labelEn: 'Title Challenge',
      expectedWinRate: 0.62,
      relegationZoneStart,
      leagueSize,
    };
  }
  if (target <= Math.max(4, Math.round(leagueSize * 0.28))) {
    return {
      tier: 'CONTINENTAL_QUALIFICATION',
      labelId: 'Zona Kontinental',
      labelEn: 'Continental Qualification',
      expectedWinRate: 0.48,
      relegationZoneStart,
      leagueSize,
    };
  }
  if (target <= Math.round(leagueSize * 0.65)) {
    return {
      tier: 'MID_TABLE',
      labelId: 'Papan Tengah',
      labelEn: 'Mid-Table',
      expectedWinRate: 0.36,
      relegationZoneStart,
      leagueSize,
    };
  }
  return {
    tier: 'AVOID_RELEGATION',
    labelId: 'Hindari Degradasi',
    labelEn: 'Avoid Relegation',
    expectedWinRate: 0.24,
    relegationZoneStart,
    leagueSize,
  };
}

export interface UserFormSlumpMetrics {
  winlessStreak: number;
  consecutiveHeavyDefeats: number;
  extraConfidencePenalty: number;
  isSlumpCrisis: boolean;
}

/**
 * Evaluates recent user club form for prolonged winless slumps (5+ matches without a win)
 * or back-to-back heavy defeats (losing by 3+ goals in 2+ consecutive matches),
 * applying sharper Board Confidence pressure when crisis thresholds are hit.
 */
export function computeUserFormSlumpMetrics(
  career: CareerState,
  pendingMatch?: { outcome: 'WIN' | 'DRAW' | 'LOSS'; goalDiff: number },
): UserFormSlumpMetrics {
  const userClubId = career.userClubId;
  const recentResults: Array<{ outcome: 'WIN' | 'DRAW' | 'LOSS'; goalDiff: number }> = [];

  if (pendingMatch) {
    recentResults.push(pendingMatch);
  }

  const records = Array.isArray(career.matchRecords) ? career.matchRecords : [];
  for (const rec of records) {
    if (rec.homeClubId !== userClubId && rec.awayClubId !== userClubId) continue;
    if (rec.fixtureId?.startsWith('pre_')) continue;
    const isHome = rec.homeClubId === userClubId;
    const gf = isHome ? rec.homeGoals : rec.awayGoals;
    const ga = isHome ? rec.awayGoals : rec.homeGoals;
    const diff = gf - ga;
    recentResults.push({
      outcome: diff > 0 ? 'WIN' : diff < 0 ? 'LOSS' : 'DRAW',
      goalDiff: diff,
    });
    if (recentResults.length >= 10) break;
  }

  let winlessStreak = 0;
  for (const r of recentResults) {
    if (r.outcome === 'WIN') break;
    winlessStreak++;
  }

  let consecutiveHeavyDefeats = 0;
  for (const r of recentResults) {
    if (r.goalDiff <= -3) consecutiveHeavyDefeats++;
    else break;
  }

  let extraConfidencePenalty = 0;
  if (winlessStreak >= 5) {
    extraConfidencePenalty -= 4 + Math.min(3, winlessStreak - 5);
  }
  if (consecutiveHeavyDefeats >= 2) {
    extraConfidencePenalty -= 6;
  }
  extraConfidencePenalty = clamp(extraConfidencePenalty, -14, 0);

  return {
    winlessStreak,
    consecutiveHeavyDefeats,
    extraConfidencePenalty,
    isSlumpCrisis: winlessStreak >= 5 || consecutiveHeavyDefeats >= 2,
  };
}

/**
 * Target-relative post-match Board Confidence delta so newly promoted / Avoid Relegation clubs
 * staying safely above the drop zone maintain healthy (65%-80%) board support rather than collapsing
 * on normal losses to stronger sides — while 5+ winless slumps or back-to-back heavy defeats
 * still trigger sharp Boardroom pressure.
 */
export function computeTargetRelativeMatchConfidenceDelta(
  club: Club,
  career: CareerState,
  outcome: 'WIN' | 'DRAW' | 'LOSS',
  goalDiff?: number,
): number {
  const obj = resolveClubSeasonObjective(club, career);
  const pos = getUserLeaguePosition(career);
  const safeAboveDrop = pos < obj.relegationZoneStart;

  const resolvedDiff =
    typeof goalDiff === 'number' && Number.isFinite(goalDiff)
      ? goalDiff
      : outcome === 'WIN'
      ? 1
      : outcome === 'LOSS'
      ? -1
      : 0;
  const slump = computeUserFormSlumpMetrics(career, { outcome, goalDiff: resolvedDiff });
  const slumpShock = outcome !== 'WIN' && slump.isSlumpCrisis ? slump.extraConfidencePenalty : 0;

  let baseDelta = 0;
  if (obj.tier === 'AVOID_RELEGATION') {
    if (outcome === 'WIN') baseDelta = 4;
    else if (outcome === 'DRAW') baseDelta = safeAboveDrop ? 1 : 0;
    else if (safeAboveDrop) baseDelta = club.boardConfidence > 78 ? -2 : club.boardConfidence > 68 ? -1 : 0;
    else baseDelta = -3;
  } else if (obj.tier === 'MID_TABLE') {
    if (outcome === 'WIN') baseDelta = 3;
    else if (outcome === 'DRAW') baseDelta = pos <= club.targetPosition ? 1 : 0;
    else baseDelta = pos <= club.targetPosition + 2 ? -2 : -3;
  } else if (obj.tier === 'CONTINENTAL_QUALIFICATION') {
    if (outcome === 'WIN') baseDelta = 3;
    else if (outcome === 'DRAW') baseDelta = pos <= club.targetPosition ? 0 : -1;
    else baseDelta = pos <= club.targetPosition ? -2 : -4;
  } else {
    // TITLE_CHALLENGE: high expectations
    if (outcome === 'WIN') baseDelta = 3;
    else if (outcome === 'DRAW') baseDelta = pos <= 2 ? -1 : -2;
    else baseDelta = pos <= 2 ? -3 : -5;
  }

  return baseDelta + slumpShock;
}

export function computeBoardConfidenceBreakdown(career: CareerState): BoardConfidenceBreakdown {
  const club = career.clubs[career.userClubId];
  const standing = career.standings[club.id];
  const pos = getUserLeaguePosition(career);
  const played = standing?.played ?? 0;
  const objective = resolveClubSeasonObjective(club, career);
  const slump = computeUserFormSlumpMetrics(career);

  // 1. Target-Relative Competition Score (evaluated vs. preseason objective, not raw table rank)
  let compScore = club.boardConfidence;
  if (played > 0) {
    const posDiff = club.targetPosition - pos; // positive = ahead of preseason target
    const winRate = standing.won / played;
    const winDelta = winRate - objective.expectedWinRate;

    if (objective.tier === 'AVOID_RELEGATION') {
      const marginAboveDrop = objective.relegationZoneStart - pos; // >= 1 means safely above drop zone
      if (marginAboveDrop >= 1) {
        // Safely above the relegation zone -> healthy 68%-84% board support
        compScore = clamp(
          Math.round(70 + Math.min(12, marginAboveDrop * 2.2) + winDelta * 22),
          66,
          92,
        );
      } else {
        // Inside the relegation zone -> pressure increases
        compScore = clamp(Math.round(52 + marginAboveDrop * 6 + winDelta * 25), 24, 62);
      }
    } else if (objective.tier === 'MID_TABLE') {
      compScore = clamp(Math.round(71 + posDiff * 3.8 + winDelta * 26), 28, 96);
    } else if (objective.tier === 'CONTINENTAL_QUALIFICATION') {
      compScore = clamp(Math.round(70 + posDiff * 4.4 + winDelta * 28), 24, 97);
    } else {
      // TITLE_CHALLENGE
      compScore = clamp(Math.round(72 + posDiff * 5.2 + winDelta * 32), 20, 98);
    }
  }
  if (slump.isSlumpCrisis) {
    compScore = clamp(compScore + slump.extraConfidencePenalty, 15, 98);
  }

  // 2. Finances score
  const squad = Object.values(career.players).filter((p) => p.clubId === club.id && !p.isAcademy);
  const wageUsed = squad.reduce((s, p) => s + p.wageWeekly, 0);
  const wageRatio = club.finances.wageBudgetWeekly > 0 ? wageUsed / club.finances.wageBudgetWeekly : 1;
  const balanceBonus = club.finances.balance > 0 ? 18 : -22;
  const finScore = clamp(Math.round(78 + balanceBonus - Math.max(0, wageRatio - 0.95) * 65), 25, 98);

  // 3. Tactics & Vision score
  const visionEvals = evaluateBoardCulturePillars(career);
  const visionAvg =
    visionEvals.reduce((s, e) => s + e.progress, 0) / Math.max(1, visionEvals.length);
  const tacticsVision = clamp(Math.round(visionAvg * 0.65 + (club.tactics.familiarity ?? 70) * 0.35), 30, 98);

  // 4. Dressing room score
  const dyn = career.clubDynamics;
  const dressingRoom = clamp(
    Math.round(((dyn?.atmosphere ?? 72) + (dyn?.managerSupport ?? 72) + (dyn?.cohesion ?? 72)) / 3),
    25,
    98,
  );

  const overall = clamp(
    Math.round(
      club.boardConfidence * 0.3 +
        compScore * 0.35 +
        finScore * 0.15 +
        tacticsVision * 0.1 +
        dressingRoom * 0.1,
    ),
    15,
    99,
  );

  const fanConfidence = clamp(
    Math.round(compScore * 0.55 + tacticsVision * 0.25 + dressingRoom * 0.2),
    18,
    99,
  );

  let jobSecurityLevel: BoardConfidenceBreakdown['jobSecurityLevel'] = 'STABLE';
  let jobSecurityId = 'Stabil';
  let jobSecurityEn = 'Stable';

  if (overall >= 88) {
    jobSecurityLevel = 'UNTOUCHABLE';
    jobSecurityId = 'Tak Tergoyahkan';
    jobSecurityEn = 'Untouchable';
  } else if (overall >= 76) {
    jobSecurityLevel = 'VERY_SECURE';
    jobSecurityId = 'Sangat Aman';
    jobSecurityEn = 'Very Secure';
  } else if (overall >= 64) {
    jobSecurityLevel = 'SECURE';
    jobSecurityId = 'Aman';
    jobSecurityEn = 'Secure';
  } else if (overall >= 52) {
    jobSecurityLevel = 'STABLE';
    jobSecurityId = 'Stabil';
    jobSecurityEn = 'Stable';
  } else if (overall >= 40) {
    jobSecurityLevel = 'INSECURE';
    jobSecurityId = 'Dalam Pantauan';
    jobSecurityEn = 'Insecure';
  } else {
    jobSecurityLevel = 'UNDER_PRESSURE';
    jobSecurityId = 'Terancam Dipecat';
    jobSecurityEn = 'Under Pressure';
  }

  return {
    overall,
    grade: getBoardLetterGrade(overall),
    jobSecurityId,
    jobSecurityEn,
    jobSecurityLevel,
    fanConfidence,
    leaguePosition: pos,
    pillars: {
      competition: compScore,
      finances: finScore,
      tacticsVision,
      dressingRoom,
    },
  };
}

const MONTHS_ID_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const MONTHS_EN_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function createBoardEvaluationRecord(career: CareerState): BoardEvaluationRecord {
  const club = career.clubs[career.userClubId];
  const standing = career.standings[club.id];
  const breakdown = computeBoardConfidenceBreakdown(career);
  const parts = career.currentDate.split('-').map(Number);
  const monthIdx = Math.max(0, Math.min(11, (parts[1] ?? 8) - 1));
  const year = parts[0] ?? 2026;

  const summaryId =
    breakdown.overall >= 76
      ? `Direksi sangat puas dengan posisi #${breakdown.leaguePosition} serta kendali keuangan dan ruang ganti.`
      : breakdown.overall >= 58
      ? `Kinerja klub berada di jalur yang diharapkan (posisi #${breakdown.leaguePosition}). Teruskan konsistensi poin.`
      : `Direksi menyoroti hasil terakhir di posisi #${breakdown.leaguePosition} dan meminta perbaikan segera.`;

  const summaryEn =
    breakdown.overall >= 76
      ? `The board is delighted with #${breakdown.leaguePosition} in the table alongside disciplined finances and unity.`
      : breakdown.overall >= 58
      ? `Club progress remains on track in #${breakdown.leaguePosition}. Maintain steady league momentum.`
      : `The board has flagged recent form at #${breakdown.leaguePosition} and expects an immediate response.`;

  return {
    id: `eval_${career.currentDate}_${standing?.played ?? 0}`,
    date: career.currentDate,
    monthLabelId: `${MONTHS_ID_FULL[monthIdx]} ${year}`,
    monthLabelEn: `${MONTHS_EN_FULL[monthIdx]} ${year}`,
    grade: breakdown.grade,
    confidence: breakdown.overall,
    played: standing?.played ?? 0,
    won: standing?.won ?? 0,
    drawn: standing?.drawn ?? 0,
    lost: standing?.lost ?? 0,
    leaguePosition: breakdown.leaguePosition,
    summaryId,
    summaryEn,
  };
}

// ============================================================================
// 4. INTERACTIVE BOARD REQUESTS & NEGOTIATION
// ============================================================================

export interface BoardRequestOption {
  category: BoardRequestCategory;
  group: 'FINANCE' | 'FACILITIES' | 'SCOUTING' | 'CAREER';
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
  effectLabelId: string;
  effectLabelEn: string;
  estimatedCost: number;
  eligible: boolean;
  ineligibleReasonId?: string;
  ineligibleReasonEn?: string;
}

export const BOARD_ARGUMENTS_META: Array<{
  id: BoardRequestArgument;
  labelId: string;
  labelEn: string;
  pitchId: string;
  pitchEn: string;
  synergyCategories: BoardRequestCategory[];
}> = [
  {
    id: 'TitlePush',
    labelId: 'Demi Meraih Target Prestasi',
    labelEn: 'Push For Our Competitive Target',
    pitchId: 'Dengan dukungan tambahan ini, kita bisa mengamankan target klasemen musim ini lebih cepat.',
    pitchEn: 'With this backing, we can lock in our league objective and compete with the top sides.',
    synergyCategories: ['TransferBudget', 'WageBudget', 'ContractExtension'],
  },
  {
    id: 'LongTermInvestment',
    labelId: 'Investasi Jangka Panjang Klub',
    labelEn: 'Long-Term Club Infrastructure',
    pitchId: 'Peningkatan ini akan menaikkan nilai aset klub dan menghasilkan pemain berkualitas selama bertahun-tahun.',
    pitchEn: 'This investment strengthens our club infrastructure and raises asset value for seasons ahead.',
    synergyCategories: ['TrainingFacility', 'AcademyFacility', 'StadiumExpansion', 'ScoutingPackage'],
  },
  {
    id: 'RivalsPullingAhead',
    labelId: 'Kompetitor Mulai Unggul',
    labelEn: 'Rivals Are Pulling Ahead',
    pitchId: 'Klub-klub pesaing terus berinvestasi; kita tidak boleh tertinggal dalam kualitas skuad & jaringan scout.',
    pitchEn: 'Our direct rivals are investing heavily — we cannot afford to fall behind in recruitment and quality.',
    synergyCategories: ['TransferBudget', 'ScoutingPackage', 'WageBudget'],
  },
  {
    id: 'SquadProtection',
    labelId: 'Lindungi Kebugaran & Skuad Inti',
    labelEn: 'Protect Key Players & Fitness',
    pitchId: 'Jadwal padat menuntut fasilitas medis serta dukungan kontrak yang menjaga fokus para pemain inti.',
    pitchEn: 'Fixture congestion demands top medical standards and stability to keep our key players available.',
    synergyCategories: ['MedicalFacility', 'TrainingFacility', 'ContractExtension'],
  },
];

export function getBoardRequestCatalog(career: CareerState): BoardRequestOption[] {
  const club = career.clubs[career.userClubId];
  const econScale = getClubEconomicScale(club);
  const medLvl = club.finances.medicalFacilityLevel ?? Math.max(4, club.finances.trainingFacilityLevel - 1);
  const curPkg = career.scoutingPackage ?? 'NusantaraFull';
  const pkgIdx = SCOUTING_PACKAGES.findIndex((p) => p.id === curPkg);
  const nextPkg = pkgIdx >= 0 && pkgIdx < SCOUTING_PACKAGES.length - 1 ? SCOUTING_PACKAGES[pkgIdx + 1] : null;

  const transferBoost = Math.round((2_500_000_000 * econScale) / 100_000_000) * 100_000_000;
  const wageBoost = Math.round((120_000_000 * econScale) / 5_000_000) * 5_000_000;
  const facScale = Math.min(24, Math.pow(econScale, 0.72));
  const trainingCost = Math.round((1_600_000_000 * (1 + club.finances.trainingFacilityLevel * 0.08) * facScale) / 50_000_000) * 50_000_000;
  const academyCost = Math.round((1_400_000_000 * (1 + club.finances.academyLevel * 0.08) * facScale) / 50_000_000) * 50_000_000;
  const medicalCost = Math.round((1_200_000_000 * (1 + medLvl * 0.08) * facScale) / 50_000_000) * 50_000_000;
  const stadiumCost = Math.round((3_800_000_000 * facScale) / 100_000_000) * 100_000_000;

  return [
    {
      category: 'TransferBudget',
      group: 'FINANCE',
      titleId: 'Tambah Anggaran Transfer',
      titleEn: 'Increase Transfer Budget',
      descId: 'Ajukan kucuran dana segar dari kas klub ke pos belanja pemain.',
      descEn: 'Request a fresh transfer fund injection from club reserves.',
      effectLabelId: `+${formatMoney(transferBoost, 'id')} Dana Transfer`,
      effectLabelEn: `+${formatMoney(transferBoost, 'en')} Transfer Budget`,
      estimatedCost: transferBoost,
      eligible: club.finances.balance >= transferBoost * 0.75,
      ineligibleReasonId: 'Kas klub terlalu tipis untuk alokasi dana transfer tambahan.',
      ineligibleReasonEn: 'Club cash reserves are too low for additional transfer funds.',
    },
    {
      category: 'WageBudget',
      group: 'FINANCE',
      titleId: 'Naikkan Plafon Gaji Tahunan',
      titleEn: 'Increase Annual Wage Budget',
      descId: 'Perluas ruang gaji tahunan agar bisa mendatangkan bintang baru atau memperpanjang kontrak.',
      descEn: 'Expand annual wage room for marquee signings and renewals.',
      effectLabelId: `+${formatMoney(wageBoost * 52, 'id')} / Tahun`,
      effectLabelEn: `+${formatMoney(wageBoost * 52, 'en')} / Year`,
      estimatedCost: wageBoost * 6,
      eligible: club.finances.balance > 0,
      ineligibleReasonId: 'Kas klub sedang defisit.',
      ineligibleReasonEn: 'Club balance is currently in deficit.',
    },
    {
      category: 'TrainingFacility',
      group: 'FACILITIES',
      titleId: 'Upgrade Fasilitas Latihan',
      titleEn: 'Upgrade Training Facilities',
      descId: `Naikkan fasilitas latihan dari Level ${club.finances.trainingFacilityLevel}/20 untuk mempercepat perkembangan atribut skuad.`,
      descEn: `Upgrade training ground from Level ${club.finances.trainingFacilityLevel}/20 for faster player growth.`,
      effectLabelId: `Latihan Lv.${club.finances.trainingFacilityLevel} → Lv.${Math.min(20, club.finances.trainingFacilityLevel + 1)}`,
      effectLabelEn: `Training Lv.${club.finances.trainingFacilityLevel} → Lv.${Math.min(20, club.finances.trainingFacilityLevel + 1)}`,
      estimatedCost: trainingCost,
      eligible: club.finances.trainingFacilityLevel < 20 && club.finances.balance >= trainingCost,
      ineligibleReasonId:
        club.finances.trainingFacilityLevel >= 20 ? 'Sudah mencapai level maksimal (20/20).' : 'Kas klub belum mencukupi biaya proyek.',
      ineligibleReasonEn:
        club.finances.trainingFacilityLevel >= 20 ? 'Already at maximum level (20/20).' : 'Insufficient club balance for project cost.',
    },
    {
      category: 'MedicalFacility',
      group: 'FACILITIES',
      titleId: 'Upgrade Pusat Medis & Sport Science',
      titleEn: 'Upgrade Medical & Sports Science Center',
      descId: `Tingkatkan fasilitas medis dari Level ${medLvl}/20 untuk menekan risiko cedera & mempercepat rehabilitasi.`,
      descEn: `Upgrade medical center from Level ${medLvl}/20 to lower injury risk & speed recovery.`,
      effectLabelId: `Medis Lv.${medLvl} → Lv.${Math.min(20, medLvl + 1)}`,
      effectLabelEn: `Medical Lv.${medLvl} → Lv.${Math.min(20, medLvl + 1)}`,
      estimatedCost: medicalCost,
      eligible: medLvl < 20 && club.finances.balance >= medicalCost,
      ineligibleReasonId: medLvl >= 20 ? 'Sudah mencapai level maksimal (20/20).' : 'Kas klub belum mencukupi biaya proyek.',
      ineligibleReasonEn: medLvl >= 20 ? 'Already at maximum level (20/20).' : 'Insufficient club balance for project cost.',
    },
    {
      category: 'AcademyFacility',
      group: 'FACILITIES',
      titleId: 'Upgrade Akademi Muda U-19',
      titleEn: 'Upgrade U-19 Youth Academy',
      descId: `Naikkan level akademi dari ${club.finances.academyLevel}/20 untuk kualitas wonderkid tahunan yang lebih tinggi.`,
      descEn: `Upgrade academy from ${club.finances.academyLevel}/20 for stronger annual youth intakes.`,
      effectLabelId: `Akademi Lv.${club.finances.academyLevel} → Lv.${Math.min(20, club.finances.academyLevel + 1)}`,
      effectLabelEn: `Academy Lv.${club.finances.academyLevel} → Lv.${Math.min(20, club.finances.academyLevel + 1)}`,
      estimatedCost: academyCost,
      eligible: club.finances.academyLevel < 20 && club.finances.balance >= academyCost,
      ineligibleReasonId:
        club.finances.academyLevel >= 20 ? 'Sudah mencapai level maksimal (20/20).' : 'Kas klub belum mencukupi biaya proyek.',
      ineligibleReasonEn:
        club.finances.academyLevel >= 20 ? 'Already at maximum level (20/20).' : 'Insufficient club balance for project cost.',
    },
    {
      category: 'StadiumExpansion',
      group: 'FACILITIES',
      titleId: 'Perluasan Kapasitas Stadion',
      titleEn: 'Expand Stadium Capacity',
      descId: `Tambah +3.500 kursi dari kapasitas saat ini (${club.finances.stadiumCapacity.toLocaleString()}) untuk menaikkan pendapatan tiket.`,
      descEn: `Add +3,500 seats to current capacity (${club.finances.stadiumCapacity.toLocaleString()}) to grow matchday revenue.`,
      effectLabelId: '+3.500 Kapasitas Kursi',
      effectLabelEn: '+3,500 Stadium Seats',
      estimatedCost: stadiumCost,
      eligible: club.finances.stadiumCapacity < 85000 && club.finances.balance >= stadiumCost,
      ineligibleReasonId:
        club.finances.stadiumCapacity >= 85000 ? 'Stadion sudah mencapai kapasitas maksimum.' : 'Kas klub belum mencukupi biaya ekspansi.',
      ineligibleReasonEn:
        club.finances.stadiumCapacity >= 85000 ? 'Stadium is at maximum capacity.' : 'Insufficient club balance for expansion.',
    },
    {
      category: 'ScoutingPackage',
      group: 'SCOUTING',
      titleId: 'Sponsori Upgrade Paket Scouting',
      titleEn: 'Fund Scouting Package Upgrade',
      descId: nextPkg
        ? `Minta direksi mensubsidi peningkatan jangkauan scout ke ${nextPkg.nameId}.`
        : 'Klub sudah memiliki jaringan scouting tertinggi (Global 18 Negara).',
      descEn: nextPkg
        ? `Ask the board to approve upgrading scouting reach to ${nextPkg.nameEn}.`
        : 'Your club already operates the top Global 18-Nation scouting network.',
      effectLabelId: nextPkg ? `Aktifkan ${nextPkg.nameId}` : 'Level Maksimal',
      effectLabelEn: nextPkg ? `Unlock ${nextPkg.nameEn}` : 'Max Tier Active',
      estimatedCost: nextPkg ? nextPkg.weeklyCost * 4 : 0,
      eligible: Boolean(nextPkg),
      ineligibleReasonId: 'Sudah berada di paket scouting tertinggi.',
      ineligibleReasonEn: 'Already on the highest scouting package.',
    },
    {
      category: 'ContractExtension',
      group: 'CAREER',
      titleId: 'Ajukan Perpanjangan Kontrak Manajer',
      titleEn: 'Request New Manager Contract',
      descId: `Perpanjang masa bakti Anda di ${club.name} (+2 tahun) dan kunci dukungan jangka panjang direksi.`,
      descEn: `Extend your tenure at ${club.name} (+2 years) and lock in long-term board backing.`,
      effectLabelId: `Kontrak ${club.managerContractYears ?? 2} th → ${(club.managerContractYears ?? 2) + 2} th`,
      effectLabelEn: `Contract ${club.managerContractYears ?? 2} yr → ${(club.managerContractYears ?? 2) + 2} yr`,
      estimatedCost: 0,
      eligible: (club.managerContractYears ?? 2) < 5,
      ineligibleReasonId: 'Kontrak manajer Anda masih panjang (5+ tahun).',
      ineligibleReasonEn: 'Your contract already has 5+ years remaining.',
    },
  ];
}

export function getBoardRequestCooldownDays(career: CareerState): number {
  if (!career.lastBoardRequestDate) return 0;
  const last = new Date(`${career.lastBoardRequestDate}T00:00:00Z`).getTime();
  const curr = new Date(`${career.currentDate}T00:00:00Z`).getTime();
  const diffDays = Math.floor((curr - last) / 86_400_000);
  return Math.max(0, 14 - diffDays);
}

export function evaluateAndApplyBoardRequest(
  career: CareerState,
  category: BoardRequestCategory,
  argument: BoardRequestArgument,
): { career: CareerState; record: BoardRequestRecord; approved: boolean } {
  const catalog = getBoardRequestCatalog(career);
  const opt = catalog.find((o) => o.category === category);
  const breakdown = computeBoardConfidenceBreakdown(career);
  const argMeta = BOARD_ARGUMENTS_META.find((a) => a.id === argument) ?? BOARD_ARGUMENTS_META[0];
  const hasSynergy = argMeta.synergyCategories.includes(category);

  // Deterministic yet dynamic approval score (0..100)
  let approvalScore = breakdown.overall * 0.72 + (hasSynergy ? 16 : 4);
  const club = career.clubs[career.userClubId];
  if (breakdown.leaguePosition <= club.targetPosition) approvalScore += 10;
  if (opt && opt.estimatedCost > 0 && club.finances.balance > opt.estimatedCost * 1.8) approvalScore += 8;
  if (category === 'ContractExtension' && breakdown.overall < 68) approvalScore -= 18;

  const threshold = category === 'StadiumExpansion' ? 76 : category === 'TransferBudget' ? 68 : 62;
  const approved = Boolean(opt?.eligible) && approvalScore >= threshold;

  const next: CareerState = fastCloneCareer(career);
  const nextClub = next.clubs[next.userClubId];
  next.lastBoardRequestDate = next.currentDate;

  let responseId = '';
  let responseEn = '';

  if (approved && opt) {
    switch (category) {
      case 'TransferBudget': {
        const safeGrant = safeNonNegMoney(opt.estimatedCost, 0);
        nextClub.finances.transferBudget = safeNonNegMoney(nextClub.finances.transferBudget, 0) + safeGrant;
        responseId = 'Direksi sepakat dengan argumen Anda dan menyetujui penambahan dana transfer segera.';
        responseEn = 'The board found your case compelling and approved the transfer budget boost immediately.';
        break;
      }
      case 'WageBudget': {
        const boost = safeNonNegMoney(Math.round(safeNonNegMoney(opt.estimatedCost, 0) / 6), 0);
        nextClub.finances.wageBudgetWeekly = safeNonNegMoney(nextClub.finances.wageBudgetWeekly, 0) + boost;
        responseId = 'Direksi menyetujui kenaikan plafon gaji tahunan guna menjaga daya saing skuad.';
        responseEn = 'The board approved raising the annual wage ceiling to keep the squad competitive.';
        break;
      }
      case 'TrainingFacility':
        nextClub.finances.balance -= opt.estimatedCost;
        nextClub.finances.trainingFacilityLevel = Math.min(20, nextClub.finances.trainingFacilityLevel + 1);
        nextClub.finances.ledger.unshift({
          id: `led_brd_tr_${next.currentDate}`,
          date: next.currentDate,
          category: 'Facility',
          descriptionId: `Proyek upgrade fasilitas latihan ke Level ${nextClub.finances.trainingFacilityLevel}`,
          descriptionEn: `Training facility upgrade to Level ${nextClub.finances.trainingFacilityLevel}`,
          amount: -opt.estimatedCost,
        });
        responseId = `Pembangunan fasilitas latihan disetujui! Kini berada di Level ${nextClub.finances.trainingFacilityLevel}/20.`;
        responseEn = `Training ground upgrade approved! Facilities now stand at Level ${nextClub.finances.trainingFacilityLevel}/20.`;
        break;
      case 'MedicalFacility': {
        const curMed = nextClub.finances.medicalFacilityLevel ?? Math.max(4, nextClub.finances.trainingFacilityLevel - 1);
        const newMed = Math.min(20, curMed + 1);
        nextClub.finances.balance -= opt.estimatedCost;
        nextClub.finances.medicalFacilityLevel = newMed;
        nextClub.finances.ledger.unshift({
          id: `led_brd_med_${next.currentDate}`,
          date: next.currentDate,
          category: 'Facility',
          descriptionId: `Modernisasi Pusat Medis & Sport Science ke Level ${newMed}`,
          descriptionEn: `Medical & Sports Science Center upgrade to Level ${newMed}`,
          amount: -opt.estimatedCost,
        });
        responseId = `Direksi menyetujui modernisasi Pusat Medis ke Level ${newMed}/20 untuk melindungi kebugaran skuad.`;
        responseEn = `The board approved upgrading the Medical Center to Level ${newMed}/20 to protect squad fitness.`;
        break;
      }
      case 'AcademyFacility':
        nextClub.finances.balance -= opt.estimatedCost;
        nextClub.finances.academyLevel = Math.min(20, nextClub.finances.academyLevel + 1);
        nextClub.finances.ledger.unshift({
          id: `led_brd_aca_${next.currentDate}`,
          date: next.currentDate,
          category: 'Facility',
          descriptionId: `Upgrade Akademi Muda U-19 ke Level ${nextClub.finances.academyLevel}`,
          descriptionEn: `U-19 Youth Academy upgrade to Level ${nextClub.finances.academyLevel}`,
          amount: -opt.estimatedCost,
        });
        responseId = `Investasi Akademi U-19 disetujui! Level akademi naik menjadi ${nextClub.finances.academyLevel}/20.`;
        responseEn = `Youth Academy investment approved! Academy facilities are now Level ${nextClub.finances.academyLevel}/20.`;
        break;
      case 'StadiumExpansion':
        nextClub.finances.balance -= opt.estimatedCost;
        nextClub.finances.stadiumCapacity += 3500;
        nextClub.finances.ledger.unshift({
          id: `led_brd_stad_${next.currentDate}`,
          date: next.currentDate,
          category: 'Facility',
          descriptionId: `Perluasan tribun stadion (+3.500 kursi)`,
          descriptionEn: `Stadium stand expansion (+3,500 seats)`,
          amount: -opt.estimatedCost,
        });
        responseId = `Proyek ekspansi stadion disetujui! Kapasitas baru menjadi ${nextClub.finances.stadiumCapacity.toLocaleString()} kursi.`;
        responseEn = `Stadium expansion approved! New capacity is ${nextClub.finances.stadiumCapacity.toLocaleString()} seats.`;
        break;
      case 'ScoutingPackage': {
        const curPkg = next.scoutingPackage ?? 'NusantaraFull';
        const idx = SCOUTING_PACKAGES.findIndex((p) => p.id === curPkg);
        const targetPkg = SCOUTING_PACKAGES[Math.min(SCOUTING_PACKAGES.length - 1, Math.max(0, idx + 1))];
        next.scoutingPackage = targetPkg.id;
        responseId = `Direksi menyetujui perluasan jaringan rekrutmen ke paket ${targetPkg.nameId}.`;
        responseEn = `The board approved expanding your scouting network to ${targetPkg.nameEn}.`;
        break;
      }
      case 'ContractExtension':
        nextClub.managerContractYears = (nextClub.managerContractYears ?? 2) + 2;
        nextClub.boardConfidence = clamp(nextClub.boardConfidence + 4, 0, 100);
        responseId = `Selamat! Direksi menandatangani perpanjangan kontrak baru berdurasi ${nextClub.managerContractYears} tahun.`;
        responseEn = `Congratulations! The board signed a new ${nextClub.managerContractYears}-year managerial contract extension.`;
        break;
    }
  } else {
    responseId =
      breakdown.overall < 60
        ? 'Direksi menolak permintaan untuk saat ini. Tingkatkan posisi klasemen dan kepercayaan direksi terlebih dahulu.'
        : 'Direksi menilai argumen tersebut belum cukup mendesak dibanding kondisi kas saat ini. Coba lagi beberapa pekan mendatang.';
    responseEn =
      breakdown.overall < 60
        ? 'The board declined your request for now. Improve league results and board confidence first.'
        : 'The board feels this request is not urgent enough given current reserves. Revisit in a few weeks.';
  }

  const record: BoardRequestRecord = {
    id: `breq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: next.currentDate,
    category,
    argument,
    status: approved ? 'Approved' : 'Rejected',
    cost: approved ? opt?.estimatedCost ?? 0 : 0,
    responseId,
    responseEn,
  };

  next.boardRequests = [record, ...(next.boardRequests ?? [])].slice(0, 20);
  next.inbox.unshift({
    id: `msg_${record.id}`,
    date: next.currentDate,
    read: false,
    category: 'Board',
    titleId: `Keputusan Direksi: ${opt?.titleId ?? category} (${approved ? 'Disetujui' : 'Ditolak'})`,
    titleEn: `Board Decision: ${opt?.titleEn ?? category} (${approved ? 'Approved' : 'Rejected'})`,
    bodyId: responseId,
    bodyEn: responseEn,
  });

  return { career: next, record, approved };
}

// ============================================================================
// Consolidated Match Reports, Weekly Training, Best XI & Captaincy Helpers
// ============================================================================

function scoreToGrade(score: number): ReportGrade {
  if (score >= 82) return 'A';
  if (score >= 66) return 'B';
  if (score >= 50) return 'C';
  return 'D';
}

export const TRAINING_SESSION_META: Record<
  TrainingSessionKind,
  { shortId: string; shortEn: string; intensity: number; tone: string }
> = {
  Recovery: { shortId: 'Pemulihan', shortEn: 'Recovery', intensity: 18, tone: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/12' },
  Rest: { shortId: 'Istirahat', shortEn: 'Rest', intensity: 5, tone: 'text-slate-400 border-slate-700 bg-slate-800/50' },
  IndividualDev: { shortId: 'Individu', shortEn: 'Individual Dev', intensity: 58, tone: 'text-rose-300 border-rose-500/40 bg-rose-500/12' },
  InPossession: { shortId: 'Penguasaan', shortEn: 'In Possession', intensity: 68, tone: 'text-sky-300 border-sky-500/40 bg-sky-500/12' },
  OutOfPossession: { shortId: 'Bertahan', shortEn: 'Out of Poss.', intensity: 74, tone: 'text-amber-300 border-amber-500/40 bg-amber-500/12' },
  ChanceCreation: { shortId: 'Peluang', shortEn: 'Chance Creation', intensity: 72, tone: 'text-[#10B981] border-[#10B981]/40 bg-[#10B981]/12' },
  SetPieces: { shortId: 'Bola Mati', shortEn: 'Set Pieces', intensity: 46, tone: 'text-indigo-300 border-indigo-500/40 bg-indigo-500/12' },
  MatchPrep: { shortId: 'Persiapan Laga', shortEn: 'Match Prep', intensity: 52, tone: 'text-cyan-300 border-cyan-500/40 bg-cyan-500/12' },
};

export function computeDayIntensity(day: WeeklyTrainingDayPlan): number {
  const avg =
    (TRAINING_SESSION_META[day.s1].intensity +
      TRAINING_SESSION_META[day.s2].intensity +
      TRAINING_SESSION_META[day.s3].intensity) /
    3;
  return Math.round(avg);
}

export function buildDefaultWeeklyTrainingDays(
  focus: TeamTrainingSchedule,
  currentDateISO: string,
): WeeklyTrainingDayPlan[] {
  const baseDate = new Date(currentDateISO + 'T12:00:00Z');
  const dayNamesId = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const dayNamesEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const presetMap: Record<
    TeamTrainingSchedule,
    Array<[TrainingSessionKind, TrainingSessionKind, TrainingSessionKind]>
  > = {
    Balanced: [
      ['Recovery', 'Rest', 'ChanceCreation'],
      ['IndividualDev', 'InPossession', 'Rest'],
      ['InPossession', 'OutOfPossession', 'IndividualDev'],
      ['Rest', 'SetPieces', 'MatchPrep'],
    ],
    'Tactical Cohesion': [
      ['InPossession', 'OutOfPossession', 'MatchPrep'],
      ['MatchPrep', 'IndividualDev', 'Rest'],
      ['InPossession', 'SetPieces', 'OutOfPossession'],
      ['Recovery', 'MatchPrep', 'Rest'],
    ],
    'Attacking Movement': [
      ['InPossession', 'ChanceCreation', 'IndividualDev'],
      ['ChanceCreation', 'InPossession', 'Rest'],
      ['IndividualDev', 'ChanceCreation', 'SetPieces'],
      ['Recovery', 'MatchPrep', 'Rest'],
    ],
    'Defensive Shape': [
      ['OutOfPossession', 'SetPieces', 'Rest'],
      ['OutOfPossession', 'IndividualDev', 'MatchPrep'],
      ['OutOfPossession', 'InPossession', 'SetPieces'],
      ['Recovery', 'Rest', 'MatchPrep'],
    ],
    'Physical Conditioning': [
      ['OutOfPossession', 'ChanceCreation', 'IndividualDev'],
      ['IndividualDev', 'OutOfPossession', 'InPossession'],
      ['Recovery', 'IndividualDev', 'Rest'],
      ['MatchPrep', 'SetPieces', 'Rest'],
    ],
    'Recovery & Rest': [
      ['Recovery', 'Rest', 'Rest'],
      ['Recovery', 'IndividualDev', 'Rest'],
      ['InPossession', 'Rest', 'SetPieces'],
      ['Recovery', 'Rest', 'MatchPrep'],
    ],
  };

  const slots = presetMap[focus] ?? presetMap.Balanced;
  return slots.map((triple, idx) => {
    const d = new Date(baseDate.getTime() + idx * 86400_000);
    return {
      dayLabelId: dayNamesId[d.getUTCDay()],
      dayLabelEn: dayNamesEn[d.getUTCDay()],
      dayNum: d.getUTCDate(),
      s1: triple[0],
      s2: triple[1],
      s3: triple[2],
    };
  });
}

export function buildMonthlyManagerReviewMessage(career: CareerState): InboxMessage {
  const club = career.clubs[career.userClubId];
  const standing = career.standings[club.id];
  const dynamics = career.clubDynamics ?? computeClubDynamics(club, career.players);
  const squad = Object.values(career.players).filter((p) => p.clubId === club.id && !p.isAcademy);
  const avgMorale = squad.length
    ? Math.round(squad.reduce((s, p) => s + p.morale, 0) / squad.length)
    : 70;
  const winRate =
    standing && standing.played > 0 ? Math.round(((standing.won + standing.drawn * 0.45) / standing.played) * 100) : 68;
  const financeHealthy = club.finances.balance > 0 && club.finances.transferBudget >= 0;

  const visionScore = clamp(Math.round(club.boardConfidence * 0.65 + (financeHealthy ? 28 : 10)), 35, 96);
  const matchScore = clamp(Math.round(winRate * 0.85 + 12), 38, 96);
  const recruitScore = clamp(
    Math.round(62 + (career.shortlistIds.length > 0 ? 8 : 0) + (club.finances.transferBudget > 500_000_000 ? 10 : 0)),
    44,
    92,
  );
  const tacticsScore = clamp(Math.round(club.tactics.familiarity * 0.82 + 12), 45, 96);
  const squadScore = clamp(Math.round(dynamics.atmosphere * 0.5 + avgMorale * 0.5), 40, 96);
  const overallScore = Math.round((visionScore + matchScore + recruitScore + tacticsScore + squadScore) / 5);
  const overallGrade = scoreToGrade(overallScore);

  const summaryId =
    overallGrade === 'A'
      ? `Dewan direksi ${club.name} sangat terkesan dengan kepemimpinan Anda di lapangan maupun ruang ganti bulan ini.`
      : overallGrade === 'B'
      ? `Secara keseluruhan, dewan direksi cukup puas dengan arah kepemimpinan Anda bersama ${club.name}.`
      : overallGrade === 'C'
      ? `Performa bulanan berada di jalur standar. Dewan berharap konsistensi hasil dan efektivitas taktik segera meningkat.`
      : `Dewan mulai menyoroti hasil terkini. Peningkatan performa laga dan kestabilan ruang ganti sangat dibutuhkan.`;

  const summaryEn =
    overallGrade === 'A'
      ? `The ${club.name} board are delighted with your leadership on the pitch and inside the dressing room this month.`
      : overallGrade === 'B'
      ? `To summarise, the board are pleased with your overall leadership and steady progress at ${club.name}.`
      : overallGrade === 'C'
      ? `Monthly progress is satisfactory, though the board expect sharper results and stronger tactical consistency.`
      : `The board have flagged recent dips in form and expect immediate improvements in results and squad morale.`;

  const loanedOutCount = Object.values(career.players).filter((p) => p.loanListed && p.clubId === club.id).length;

  return {
    id: `msg_monthly_${career.currentDate}_${Math.random().toString(36).slice(2, 6)}`,
    date: career.currentDate,
    read: false,
    category: 'Board',
    senderName: `${club.shortName} Boardroom`,
    senderRoleId: 'Direksi Klub',
    senderRoleEn: 'Club Chairman',
    kind: 'MONTHLY_REVIEW',
    titleId: `Evaluasi Performa Manajer Bulanan (${overallGrade})`,
    titleEn: `Monthly Manager Performance Review (${overallGrade})`,
    bodyId: summaryId,
    bodyEn: summaryEn,
    monthlyReview: {
      overallGrade,
      summaryId,
      summaryEn,
      breakdown: [
        { key: 'VISION', labelId: 'Visi Klub', labelEn: 'Club Vision', grade: scoreToGrade(visionScore), noteId: club.boardExpectationId, noteEn: club.boardExpectationEn },
        {
          key: 'MATCH',
          labelId: 'Performa Laga',
          labelEn: 'Match',
          grade: scoreToGrade(matchScore),
          noteId: standing && standing.played > 0 ? `${standing.won}M ${standing.drawn}S ${standing.lost}K (${standing.points} poin)` : 'Persiapan jadwal kompetitif',
          noteEn: standing && standing.played > 0 ? `${standing.won}W ${standing.drawn}D ${standing.lost}L (${standing.points} pts)` : 'Competitive schedule underway',
        },
        { key: 'RECRUITMENT', labelId: 'Rekrutmen', labelEn: 'Recruitment', grade: scoreToGrade(recruitScore), noteId: `${career.shortlistIds.length} target di Shortlist aktif`, noteEn: `${career.shortlistIds.length} targets tracked on Shortlist` },
        { key: 'TACTICS', labelId: 'Taktik', labelEn: 'Tactics', grade: scoreToGrade(tacticsScore), noteId: `Formasi ${club.tactics.formation} · Pemahaman ${club.tactics.familiarity}%`, noteEn: `${club.tactics.formation} shape · ${club.tactics.familiarity}% familiarity` },
        { key: 'SQUAD', labelId: 'Skuad', labelEn: 'Squad', grade: scoreToGrade(squadScore), noteId: `Atmosfer ${dynamics.atmosphere}% · Kohesi ${dynamics.cohesion}%`, noteEn: `Atmosphere ${dynamics.atmosphere}% · Cohesion ${dynamics.cohesion}%` },
      ],
      boardSummaryId: `Kepercayaan Dewan ${club.boardConfidence}% · Target finis #${club.targetPosition}.`,
      boardSummaryEn: `Board Confidence ${club.boardConfidence}% · Season target #${club.targetPosition}.`,
      fansSummaryId: `Suporter mengapresiasi identitas permainan ${club.tactics.formation} dan dukungan ruang ganti ${dynamics.managerSupport}%.`,
      fansSummaryEn: `Supporters back your ${club.tactics.formation} approach with ${dynamics.managerSupport}% dressing room support.`,
      financeSummaryId: financeHealthy ? 'Neraca kas klub sehat dengan kontrol anggaran gaji terkendali.' : 'Perlu pengawasan arus kas dan batas gaji bulanan.',
      financeSummaryEn: financeHealthy ? 'Club finances remain healthy with disciplined wage control.' : 'Cashflow and monthly wage spend require careful monitoring.',
      loanSummaryId: loanedOutCount > 0 ? `${loanedOutCount} pemain masuk daftar peminjaman untuk mendapatkan menit bermain reguler.` : 'Tidak ada pemain bermasalah dalam pemantauan pinjaman bulan ini.',
      loanSummaryEn: loanedOutCount > 0 ? `${loanedOutCount} player(s) listed for loan to secure regular first-team minutes.` : 'No loan watch issues flagged across the squad this month.',
    },
  };
}

const SAMPLE_INJURIES: Array<{ id: string; en: string; concussion?: boolean }> = [
  { id: 'Ketegangan hamstring ringan', en: 'Tight hamstring' },
  { id: 'Memar pergelangan kaki', en: 'A bruised ankle' },
  { id: 'Kelelahan otot betis', en: 'Calf muscle fatigue' },
  { id: 'Benturan kepala (Protokol Gegar)', en: 'Head knock (Concussion Protocol)', concussion: true },
  { id: 'Tegang otot leher', en: 'A neck strain' },
];

export function buildFitnessTestsMessage(career: CareerState, opponentName: string): InboxMessage {
  const club = career.clubs[career.userClubId];
  const squad = Object.values(career.players)
    .filter((p) => p.clubId === club.id && !p.isAcademy)
    .sort((a, b) => a.fitness - b.fitness);
  const physio = Object.values(career.staff).find((s) => s.clubId === club.id && s.role === 'HeadPhysio');

  const monitored = squad
    .filter((p) => p.injuryDays > 0 || p.fitness < 88 || (p.concussionProtocolDays ?? 0) > 0)
    .slice(0, 5);
  if (monitored.length < 3) {
    for (const p of squad) {
      if (!monitored.some((m) => m.id === p.id)) {
        monitored.push(p);
        if (monitored.length >= 4) break;
      }
    }
  }

  const rows = monitored.map((p, idx) => {
    const sample = SAMPLE_INJURIES[idx % SAMPLE_INJURIES.length];
    const isConcussion = (p.concussionProtocolDays ?? 0) > 0 || (p.injuryDays > 0 && idx === 3);
    const injuryId =
      p.recentInjuryNameId ??
      (p.injuryDays > 0
        ? isConcussion
          ? 'Protokol gegar otak ringan (FIFA)'
          : `Cedera otot (${p.injuryDays} hari tersisa)`
        : sample.id);
    const injuryEn =
      p.recentInjuryNameEn ??
      (p.injuryDays > 0
        ? isConcussion
          ? 'Mild concussion protocol (FIFA)'
          : `Muscle strain (${p.injuryDays} days left)`
        : sample.en);
    const status: 'PASSED' | 'FAILED' | 'NOT_REQUIRED' =
      p.injuryDays > 0 || isConcussion ? 'FAILED' : p.fitness < 82 ? 'PASSED' : 'NOT_REQUIRED';

    return { playerId: p.id, playerName: p.name, position: p.position, recentInjuryId: injuryId, recentInjuryEn: injuryEn, status, isConcussion };
  });

  const failedCount = rows.filter((r) => r.status === 'FAILED').length;
  return {
    id: `msg_fitness_${career.currentDate}_${Math.random().toString(36).slice(2, 5)}`,
    date: career.currentDate,
    read: false,
    category: 'Medical',
    senderName: physio?.name ?? 'dr. Hendra Wijaya',
    senderRoleId: 'Kepala Tim Medis',
    senderRoleEn: 'Head Physio',
    kind: 'FITNESS_TESTS',
    isTask: failedCount > 0,
    titleId: `Laporan Tes Kebugaran Pra-Laga vs ${opponentName}`,
    titleEn: `Late Fitness Tests Ahead of ${opponentName}`,
    bodyId: `Berikut laporan ringkas hasil tes kebugaran terakhir terhadap ${rows.length} pemain yang dipantau menjelang laga kontra ${opponentName}.`,
    bodyEn: `Here is a consolidated late fitness test report on ${rows.length} monitored players ahead of the fixture against ${opponentName}.`,
    fitnessTests: { opponentName, rows },
  };
}

export function buildTrainingScheduleInboxMessage(career: CareerState): InboxMessage {
  const club = career.clubs[career.userClubId];
  const asst = Object.values(career.staff).find((s) => s.clubId === club.id && s.role === 'AssistantManager');
  const days =
    club.weeklyTrainingSlots && club.weeklyTrainingSlots.length > 0
      ? club.weeklyTrainingSlots
      : buildDefaultWeeklyTrainingDays(club.teamTraining, career.currentDate);

  return {
    id: `msg_train_${career.currentDate}_${Math.random().toString(36).slice(2, 5)}`,
    date: career.currentDate,
    read: false,
    category: 'Training',
    senderName: asst?.name ?? 'Assistant Manager',
    senderRoleId: 'Asisten Pelatih',
    senderRoleEn: 'Assistant Manager',
    kind: 'TRAINING_SCHEDULE',
    isTask: true,
    titleId: `Jadwal Latihan Mingguan ${club.name}`,
    titleEn: `${club.name} Training Schedule for Coming Days`,
    bodyId: 'Tinjau program latihan pekan ini. Anda dapat menyesuaikan Fokus Taktik maupun slot S1/S2/S3 langsung dari pesan ini.',
    bodyEn: 'Review the training schedule prepared for the upcoming days. You can adjust the Tactical Focus and S1/S2/S3 slots directly here.',
    trainingScheduleData: { focus: club.teamTraining, days },
  };
}

export function buildPhilosophyBlueprintInboxMessage(
  career: CareerState,
  context: 'CAREER_START' | 'CLUB_TAKEOVER' | 'PRESEASON' = 'CAREER_START',
): InboxMessage {
  const club = career.clubs[career.userClubId];
  const asst = Object.values(career.staff ?? {}).find(
    (s) => s && s.clubId === club.id && s.role === 'AssistantManager',
  );
  const bp = buildPhilosophyTacticalBlueprint(career, club.id);
  const ti = bp.proposedTactics.teamInstructions;
  const ctxTitleId =
    context === 'CLUB_TAKEOVER'
      ? `Rencana Taktik Awal ${club.name}: ${bp.philosophyNameId}`
      : context === 'PRESEASON'
      ? `Blueprint Taktik Pramusim: ${bp.philosophyNameId}`
      : `Proposal Taktik Asisten (Hari Ke-1): ${bp.philosophyNameId}`;
  const ctxTitleEn =
    context === 'CLUB_TAKEOVER'
      ? `${club.name} Takeover Tactical Plan: ${bp.philosophyNameEn}`
      : context === 'PRESEASON'
      ? `Pre-Season Tactical Blueprint: ${bp.philosophyNameEn}`
      : `Day-One Assistant Tactical Plan: ${bp.philosophyNameEn}`;

  const cards: StaffAdviceCardPayload[] = [
    {
      id: `adv_phil_${club.id}_${context}_${career.currentDate}`,
      kind: 'TACTICS',
      titleId: `Terapkan Blueprint ${bp.philosophyNameId} (${bp.formation})`,
      titleEn: `Apply ${bp.philosophyNameEn} Blueprint (${bp.formation})`,
      bodyId: `${bp.summaryId} Peran kunci: ${bp.roleHighlightsId.join(' · ')}.`,
      bodyEn: `${bp.summaryEn} Key roles: ${bp.roleHighlightsEn.join(' · ')}.`,
      ctaId: 'Setujui Rencana Taktik',
      ctaEn: 'Approve Tactical Plan',
      actionType: 'APPLY_PHILOSOPHY_PLAN',
      philosophyId: bp.philosophyId,
      suggestedFormation: bp.formation,
      targetTab: 'tactics',
    },
  ];

  return {
    id: `msg_phil_plan_${club.id}_${context}_${career.currentDate}`,
    date: career.currentDate,
    read: false,
    category: 'Staff',
    senderName: asst?.name ?? 'Assistant Manager',
    senderRoleId: 'Asisten Pelatih · Filosofi Taktik',
    senderRoleEn: 'Assistant Manager · Tactical Blueprint',
    kind: 'STAFF_ADVICE',
    isTask: true,
    titleId: ctxTitleId,
    titleEn: ctxTitleEn,
    bodyId: `Saya telah menganalisis skuad ${club.name} berdasarkan filosofi kepelatihan Anda (${bp.philosophyNameId}). Rekomendasi awal: ${bp.formation}, Garis ${ti.defensiveLine}, Pressing ${ti.pressing}, Lebar ${ti.width}, Umpan ${ti.directness}. Keputusan akhir sepenuhnya di tangan Anda.`,
    bodyEn: `I have analyzed the ${club.name} squad around your coaching philosophy (${bp.philosophyNameEn}). Initial proposal: ${bp.formation}, ${ti.defensiveLine} line, ${ti.pressing} press, ${ti.width} width, ${ti.directness} passing. Final approval is entirely yours.`,
    staffAdviceCards: cards,
  };
}

export function buildStaffAdviceInboxMessage(career: CareerState): InboxMessage {
  const club = career.clubs[career.userClubId];
  const dynamics = career.clubDynamics ?? computeClubDynamics(club, career.players);
  const asst = Object.values(career.staff).find((s) => s.clubId === club.id && s.role === 'AssistantManager');
  const bp = buildPhilosophyTacticalBlueprint(career, club.id);
  const seniors = Object.values(career.players).filter((p) => p.clubId === club.id && !p.isAcademy);
  const longTermInj = seniors.find((p) => (p.injuryDays ?? 0) >= 30);
  const expiringKey = seniors
    .filter((p) => (p.contractYears ?? 2) <= 1 && !p.loanedFromClubId && p.ca >= 66)
    .sort((a, b) => b.ca - a.ca)[0];
  const externalCandidate = Object.values(career.players)
    .filter(
      (p) =>
        p.clubId !== club.id &&
        !p.isAcademy &&
        (p.injuryDays ?? 0) <= 0 &&
        (longTermInj ? p.position === longTermInj.position : p.age <= 25) &&
        p.ca >= 58 &&
        p.marketValue <= Math.max(club.finances.transferBudget * 1.25, 4_500_000_000),
    )
    .sort((a, b) => b.dynamicPa - a.dynamicPa)[0];

  const cards: StaffAdviceCardPayload[] = [
    {
      id: `adv_phil_sync_${career.currentDate}`,
      kind: 'TACTICS',
      titleId: `Blueprint Filosofi: ${bp.philosophyNameId} (${bp.formation})`,
      titleEn: `Philosophy Blueprint: ${bp.philosophyNameEn} (${bp.formation})`,
      bodyId: bp.summaryId,
      bodyEn: bp.summaryEn,
      ctaId: 'Setujui Rencana Taktik',
      ctaEn: 'Approve Tactical Plan',
      actionType: 'APPLY_PHILOSOPHY_PLAN',
      philosophyId: bp.philosophyId,
      suggestedFormation: bp.formation,
      targetTab: 'tactics',
    },
    {
      id: `adv_meeting_${career.currentDate}`,
      kind: 'STAFF_MEETING',
      titleId: 'Rapat Staf & Pemimpin Tim',
      titleEn: 'Staff Meeting',
      bodyId: dynamics.atmosphere >= 70 ? `Para pemimpin ruang ganti mendukung pendekatan Anda (${dynamics.managerSupport}%).` : `Atmosfer ruang ganti (${dynamics.atmosphere}%) butuh penyegaran.`,
      bodyEn: dynamics.atmosphere >= 70 ? `Team leaders support your current approach (${dynamics.managerSupport}%).` : `Dressing room atmosphere (${dynamics.atmosphere}%) could use a lift.`,
      ctaId: 'Setujui: Gelar Rapat (+Moral)',
      ctaEn: 'Approve: Hold Meeting (+Morale)',
      actionType: 'HOLD_MEETING',
      targetTab: 'squad',
    },
    {
      id: `adv_scout_${career.currentDate}`,
      kind: 'SCOUTING',
      titleId: longTermInj ? `Shortlist Pengganti ${longTermInj.name}` : 'Rekomendasi Scouting',
      titleEn: longTermInj ? `Cover Target for ${longTermInj.name}` : 'Scouting',
      bodyId: externalCandidate
        ? longTermInj
          ? `Chief Scout merekomendasikan ${externalCandidate.name} (${externalCandidate.position}, OVR ${externalCandidate.ca}) untuk menutup cedera ${longTermInj.name} (${longTermInj.injuryDays} hari).`
          : `Pemandu bakat menyoroti ${externalCandidate.name} (${externalCandidate.position}, ${externalCandidate.age} thn).`
        : 'Rekomendasi target baru tersedia untuk kedalaman skuad.',
      bodyEn: externalCandidate
        ? longTermInj
          ? `Chief Scout recommends ${externalCandidate.name} (${externalCandidate.position}, OVR ${externalCandidate.ca}) to cover ${longTermInj.name} (${longTermInj.injuryDays}d out).`
          : `Scouts highlight ${externalCandidate.name} (${externalCandidate.position}, age ${externalCandidate.age}).`
        : 'New recommendations are available for key positions.',
      ctaId: externalCandidate ? `Setujui: Inspeksi ${externalCandidate.name}` : 'Buka Pusat Scouting',
      ctaEn: externalCandidate ? `Approve: Inspect ${externalCandidate.name}` : 'Open Scouting Hub',
      actionType: externalCandidate ? 'INSPECT_PLAYER' : 'OPEN_TAB',
      targetPlayerId: externalCandidate?.id,
      targetTab: 'scouting',
    },
  ];

  if (expiringKey) {
    cards.push({
      id: `adv_contract_${expiringKey.id}_${career.currentDate}`,
      kind: 'CONTRACT',
      titleId: `Peringatan DoF: Kontrak ${expiringKey.name} (< 12 Bln)`,
      titleEn: `DoF Alert: ${expiringKey.name} Contract (< 12 Mos)`,
      bodyId: `Kontrak ${expiringKey.name} (OVR ${expiringKey.ca}) segera habis. Perpanjang kontrak sebelum klub rival masuk.`,
      bodyEn: `${expiringKey.name} (OVR ${expiringKey.ca}) has under 12 months left. Open renewal talks before rivals approach.`,
      ctaId: 'Setujui: Tinjau Kontrak',
      ctaEn: 'Approve: Review Contract',
      actionType: 'INSPECT_PLAYER',
      targetPlayerId: expiringKey.id,
      targetTab: 'squad',
    });
  } else {
    cards.push({
      id: `adv_transfer_${career.currentDate}`,
      kind: 'TRANSFER_GUIDANCE',
      titleId: 'Panduan Bursa Transfer',
      titleEn: 'Transfer Guidance',
      bodyId: career.transferWindowOpen ? 'Bursa transfer sedang terbuka—peluang bebas transfer & pinjaman teridentifikasi.' : 'Susun daftar incaran (Shortlist) agar negosiasi siap saat bursa dibuka.',
      bodyEn: career.transferWindowOpen ? 'Transfer window is open—free agents and loan targets have been identified.' : 'Build your Shortlist ahead of time so negotiations move swiftly when the window opens.',
      ctaId: 'Buka Bursa Transfer',
      ctaEn: 'Open Transfer Hub',
      actionType: 'OPEN_TAB',
      targetTab: 'transfers',
    });
  }

  return {
    id: `msg_advice_${career.currentDate}_${Math.random().toString(36).slice(2, 5)}`,
    date: career.currentDate,
    read: false,
    category: 'Staff',
    senderName: asst?.name ?? 'Coaching Staff',
    senderRoleId: 'Pembaruan Dinamika & Staf',
    senderRoleEn: 'Backroom Staff Briefing',
    kind: 'STAFF_ADVICE',
    isTask: true,
    titleId: 'Ringkasan Saran Staf & Dinamika Skuad',
    titleEn: 'Squad Dynamics & Staff Advice Update',
    bodyId: 'Berikut poin penting hasil diskusi tim pelatih dan pemandu bakat. Staf memberi rekomendasi, keputusan akhir tetap di tangan Anda.',
    bodyEn: 'Here are key recommendations from your backroom staff. Staff advise — you make the final call.',
    staffAdviceCards: cards,
  };
}

export function buildMatchKeyFindings(
  record: MatchRecord,
  homeClub: Club,
  awayClub: Club,
  userClubId: string,
): MatchKeyFinding[] {
  const userIsHome = record.homeClubId === userClubId;
  const uStats = userIsHome ? record.homeStats : record.awayStats;
  const oStats = userIsHome ? record.awayStats : record.homeStats;
  const uGoals = userIsHome ? record.homeGoals : record.awayGoals;
  const oGoals = userIsHome ? record.awayGoals : record.homeGoals;
  const oppClub = userIsHome ? awayClub : homeClub;

  const bins = record.momentumBins ?? [];
  const underPressureBins = bins.filter((b) => (userIsHome ? b.awayPressure > b.homePressure + 6 : b.homePressure > b.awayPressure + 6)).length;
  const dominantBins = bins.filter((b) => (userIsHome ? b.homePressure > b.awayPressure + 6 : b.awayPressure > b.homePressure + 6)).length;

  const momentumId =
    dominantBins >= underPressureBins + 3
      ? `Tim Anda mengontrol momentum permainan dalam ${dominantBins} dari ${Math.max(1, bins.length)} fase laga.`
      : underPressureBins >= dominantBins + 3
      ? `Tim Anda cukup lama berada di bawah tekanan ${oppClub.shortName} sepanjang laga.`
      : `Momentum pertandingan berjalan seimbang dengan saling balas tekanan dari kedua kubu.`;
  const momentumEn =
    dominantBins >= underPressureBins + 3
      ? `We dictated match momentum across ${dominantBins} of ${Math.max(1, bins.length)} phases.`
      : underPressureBins >= dominantBins + 3
      ? `We were under pressure for a large portion of the match against ${oppClub.shortName}.`
      : `Momentum swung evenly with both sides enjoying sustained spells of control.`;

  const uPassAcc = uStats.passesAttempted ? Math.round((uStats.passesCompleted / uStats.passesAttempted) * 100) : 0;
  const oPassAcc = oStats.passesAttempted ? Math.round((oStats.passesCompleted / oStats.passesAttempted) * 100) : 0;
  const passCompId =
    oStats.passesCompleted > uStats.passesCompleted + 40
      ? `${oppClub.shortName} menyelesaikan lebih banyak operan (${oStats.passesCompleted} vs ${uStats.passesCompleted}, akurasi ${oPassAcc}%).`
      : uStats.passesCompleted > oStats.passesCompleted + 40
      ? `Distribusi bola Anda unggul jauh (${uStats.passesCompleted} operan selesai, akurasi ${uPassAcc}%).`
      : `Volume operan kedua tim berimbang (${uStats.passesCompleted} vs ${oStats.passesCompleted} operan selesai).`;
  const passCompEn =
    oStats.passesCompleted > uStats.passesCompleted + 40
      ? `${oppClub.shortName} completed more passes (${oStats.passesCompleted} vs ${uStats.passesCompleted}, ${oPassAcc}% acc).`
      : uStats.passesCompleted > oStats.passesCompleted + 40
      ? `We out-passed ${oppClub.shortName} comfortably (${uStats.passesCompleted} completed, ${uPassAcc}% acc).`
      : `Both sides posted balanced pass totals (${uStats.passesCompleted} vs ${oStats.passesCompleted} completed).`;

  const xgDiff = Number((uStats.xG - oStats.xG).toFixed(2));
  const resultWordId = uGoals > oGoals ? 'menang' : uGoals < oGoals ? 'kalah' : 'imbang';
  const resultWordEn = uGoals > oGoals ? 'won' : uGoals < oGoals ? 'lost' : 'drew';
  const xgStoryId =
    xgDiff >= 0.35
      ? `Kita ${resultWordId} ${uGoals}-${oGoals} dan menciptakan peluang lebih tajam (xG ${uStats.xG.toFixed(2)} vs ${oStats.xG.toFixed(2)}).`
      : xgDiff <= -0.35
      ? `Kita ${resultWordId} ${uGoals}-${oGoals} namun kalah kualitas peluang dari lawan (xG ${uStats.xG.toFixed(2)} vs ${oStats.xG.toFixed(2)}).`
      : `Kita ${resultWordId} ${uGoals}-${oGoals} dengan penciptaan xG yang ketat (${uStats.xG.toFixed(2)} vs ${oStats.xG.toFixed(2)}).`;
  const xgStoryEn =
    xgDiff >= 0.35
      ? `We ${resultWordEn} ${uGoals}-${oGoals} and generated clearly superior chances (${uStats.xG.toFixed(2)} vs ${oStats.xG.toFixed(2)} xG).`
      : xgDiff <= -0.35
      ? `We ${resultWordEn} ${uGoals}-${oGoals} and created fewer quality chances (${uStats.xG.toFixed(2)} vs ${oStats.xG.toFixed(2)} xG).`
      : `We ${resultWordEn} ${uGoals}-${oGoals} in a tightly contested xG battle (${uStats.xG.toFixed(2)} vs ${oStats.xG.toFixed(2)} xG).`;

  const pd = uStats.passDistance;
  const passMapId = pd
    ? `Total ${uStats.passesCompleted} operan selesai — Pendek ${pd.shortCompleted}, Menengah ${pd.mediumCompleted}, Panjang ${pd.longCompleted}.`
    : `Tim menyelesaikan ${uStats.passesCompleted} operan sukses (${uPassAcc}%) sepanjang laga.`;
  const passMapEn = pd
    ? `${uStats.passesCompleted} completed passes — Short ${pd.shortCompleted}, Medium ${pd.mediumCompleted}, Long ${pd.longCompleted}.`
    : `We completed ${uStats.passesCompleted} passes (${uPassAcc}% accuracy) across the match.`;

  const starPlayer = [...record.playerRatings]
    .filter((pr) => pr.clubId === userClubId)
    .sort((a, b) => b.rating - a.rating)[0] ?? record.playerRatings[0];

  return [
    { id: `kf_mom_${record.id}`, kind: 'MATCH_MOMENTUM', titleId: 'Match Momentum', titleEn: 'Match Momentum', summaryId: momentumId, summaryEn: momentumEn },
    { id: `kf_pcomp_${record.id}`, kind: 'PASS_MAP_COMPARISON', titleId: 'Pass Map Comparison', titleEn: 'Pass Map Comparison', summaryId: passCompId, summaryEn: passCompEn },
    { id: `kf_xg_${record.id}`, kind: 'XG_MATCH_STORY', titleId: 'xG Match Story', titleEn: 'xG Match Story', summaryId: xgStoryId, summaryEn: xgStoryEn },
    { id: `kf_pmap_${record.id}`, kind: 'PASS_MAP', titleId: 'Pass Map (Short / Med / Long)', titleEn: 'Pass Map (Short / Med / Long)', summaryId: passMapId, summaryEn: passMapEn },
    {
      id: `kf_heat_${record.id}`,
      kind: 'PLAYER_HEATMAP',
      titleId: starPlayer ? `Heat Map – ${starPlayer.name}` : 'Player Heat Map',
      titleEn: starPlayer ? `Heat Map – ${starPlayer.name}` : 'Player Heat Map',
      summaryId: starPlayer ? `${starPlayer.name} tampil menonjol (Rating ${starPlayer.rating.toFixed(1)}).` : 'Peta panas keterlibatan pemain tersedia di Data Hub.',
      summaryEn: starPlayer ? `${starPlayer.name} stood out with a ${starPlayer.rating.toFixed(1)} rating.` : 'Individual touch heat maps are ready in Data Hub.',
      highlightPlayerId: starPlayer?.playerId,
    },
  ];
}

export function buildKeyFindingsInboxMessage(career: CareerState, record: MatchRecord): InboxMessage {
  const homeClub = career.clubs[record.homeClubId];
  const awayClub = career.clubs[record.awayClubId];
  const findings =
    record.keyFindings && record.keyFindings.length > 0
      ? record.keyFindings
      : buildMatchKeyFindings(record, homeClub, awayClub, career.userClubId);
  const matchLabel = `${homeClub.shortName} ${record.homeGoals}-${record.awayGoals} ${awayClub.shortName}`;

  return {
    id: `msg_kf_${record.id}`,
    date: career.currentDate,
    read: false,
    category: 'Match',
    senderName: 'Data Hub Analyst',
    senderRoleId: 'Analis Performa Klub',
    senderRoleEn: 'Club Performance Analyst',
    kind: 'KEY_FINDINGS',
    titleId: `${TIER_LABELS[record.tier].short}: ${matchLabel} — Key Findings`,
    titleEn: `${TIER_LABELS[record.tier].short}: ${matchLabel} — Key Findings`,
    bodyId: `Berikut laporan analisis Data Hub untuk performa tim melawan ${record.homeClubId === career.userClubId ? awayClub.name : homeClub.name} (${matchLabel}).`,
    bodyEn: `Here is an analysis report of the team's recent performance against ${record.homeClubId === career.userClubId ? awayClub.name : homeClub.name} (${matchLabel}).`,
    keyFindingsData: { matchId: record.id, matchLabel, competitionLabel: TIER_LABELS[record.tier].short, findings },
  };
}

export interface BestXISlotAssignment {
  slotIndex: number;
  position: Position;
  x: number;
  y: number;
  player: Player | null;
  score: number;
}

export function computeBestXI(club: Club, players: Record<string, Player>): BestXISlotAssignment[] {
  const squad = Object.values(players).filter(
    (p) =>
      p.clubId === club.id &&
      !p.isAcademy &&
      (p.injuryDays ?? 0) <= 0 &&
      (p.concussionProtocolDays ?? 0) <= 0 &&
      (p.suspendedMatches ?? 0) <= 0 &&
      !p.onInternationalDuty,
  );
  const used = new Set<string>();
  return club.tactics.slots.map((slot) => {
    let best: Player | null = null;
    let bestScore = -1;
    for (const p of squad) {
      if (used.has(p.id)) continue;
      const suit = getPositionSuitability(p.position, p.secondaryPositions, slot.position);
      const avgRat = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.7;
      const condFactor = 0.8 + (clamp(p.fitness ?? 85, 35, 100) / 100) * 0.2;
      const score = (p.ca * 0.9 + avgRat * 3.8) * suit * condFactor;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) used.add(best.id);
    return { slotIndex: slot.slotIndex, position: slot.position, x: slot.x, y: slot.y, player: best, score: Math.round(Math.max(0, bestScore)) };
  });
}

export function buildDefaultCaptainOrder(club: Club, players: Record<string, Player>): string[] {
  const squad = Object.values(players)
    .filter((p) => p.clubId === club.id && !p.isAcademy)
    .sort((a, b) => {
      const scoreA = a.attributes.determination * 2.2 + a.attributes.composure * 1.4 + a.age * 1.25 + a.ca * 0.45 + (a.leadershipTraining ? 12 : 0);
      const scoreB = b.attributes.determination * 2.2 + b.attributes.composure * 1.4 + b.age * 1.25 + b.ca * 0.45 + (b.leadershipTraining ? 12 : 0);
      return scoreB - scoreA;
    });

  const existingOrder = (club.captainOrder ?? []).filter((id) => squad.some((p) => p.id === id));
  const result = [...existingOrder];
  if (club.setPieceTakers?.captainId && !result.includes(club.setPieceTakers.captainId)) {
    result.unshift(club.setPieceTakers.captainId);
  }
  if (club.setPieceTakers?.viceCaptainId && !result.includes(club.setPieceTakers.viceCaptainId)) {
    result.splice(1, 0, club.setPieceTakers.viceCaptainId);
  }
  for (const p of squad) {
    if (!result.includes(p.id) && result.length < 6) {
      result.push(p.id);
    }
  }
  return result.slice(0, 6);
}

export function seedInitialFM27Inbox(career: CareerState): InboxMessage[] {
  const hasStructured = career.inbox.some(
    (m) => m.kind === 'MONTHLY_REVIEW' || m.kind === 'FITNESS_TESTS' || m.kind === 'TRAINING_SCHEDULE' || m.kind === 'STAFF_ADVICE',
  );
  if (hasStructured) return career.inbox;

  const nextFix = career.fixtures
    .filter((f) => !f.played && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const oppClub = nextFix
    ? career.clubs[nextFix.homeClubId === career.userClubId ? nextFix.awayClubId : nextFix.homeClubId]
    : null;

  const seeded: InboxMessage[] = [
    buildPhilosophyBlueprintInboxMessage(career, 'CAREER_START'),
    buildMonthlyManagerReviewMessage(career),
    buildFitnessTestsMessage(career, oppClub?.name ?? 'Next Opponent'),
    buildTrainingScheduleInboxMessage(career),
    buildStaffAdviceInboxMessage(career),
  ];
  return [...seeded, ...career.inbox].slice(0, 50);
}
