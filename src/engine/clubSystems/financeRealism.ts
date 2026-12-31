import type {
  CareerState,
  Club,
  LeagueTier,
  MatchRecord,
  NationId,
  SeasonBroadcastStats,
} from '../../types/game';
import { getLeagueMeta, getNationById } from '../../data/globalLeagues';
import { eurToBase } from '../../i18n/translations';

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
