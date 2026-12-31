import {
  AsianLeagueId,
  AwardCompetitionId,
  AwardNomineeEntry,
  AwardsState,
  CareerState,
  Club,
  CupCompetitionId,
  CupTournamentAwardEntry,
  GlobalSeasonHonorsEntry,
  InboxAwardCategoryBlock,
  InboxAwardTopEntry,
  Language,
  LeagueTier,
  MatchRecord,
  MonthlyAwardEntry,
  MonthlyClubAccumulator,
  MonthlyPlayerAccumulator,
  MotmAwardRecord,
  NationId,
  NewsArticle,
  Player,
  PlayerAwardRecord,
  Position,
  PuskasGoalCandidate,
  SeasonAwardEntry,
  WeeklyPotwAward,
  WorldLeagueId,
} from '../types/game';
import { ASIAN_LEAGUE_ORDER, getLeagueMeta, getNationById } from '../data/globalLeagues';
import { ASIAN_LEAGUE_LABELS, TIER_LABELS } from '../i18n/translations';
import { generateAwardSocialPosts } from './socialMediaEngine';

export const DOMESTIC_LEAGUE_IDS: LeagueTier[] = ['LIGA_1', 'LIGA_2', 'LIGA_NUSANTARA'];
export const ALL_LEAGUE_COMPETITION_IDS: AwardCompetitionId[] = [
  ...DOMESTIC_LEAGUE_IDS,
  ...ASIAN_LEAGUE_ORDER,
];

const ID_MONTHS = [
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
const EN_MONTHS = [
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

const AI_COACH_POOL_ID = [
  'Bojan Hodak',
  'Stefano Cugurra',
  'Paul Munster',
  'Bernardo Tavares',
  'Carlos Pena',
  'Pieter Huistra',
  'Aji Santoso',
  'Rahmad Darmawan',
  'Widodo C. Putro',
  'Djadjang Nurdjaman',
  'Nil Maizar',
  'Jafri Sastra',
  'Seto Nurdiantoro',
  'Eduardo Almeida',
  'Thomas Doll',
  'Marcelo Rospide',
  'Jan Olde Riekerink',
  'Hendri Susilo',
];

const AI_COACH_POOL_ASIA = [
  'Toru Oniki',
  'Hong Myung-bo',
  'Masatada Ishii',
  'Kim Pan-gon',
  'Jorge Jesus',
  'Hector Bidoglio',
  'Kevin Muscat',
  'Alexandre Polking',
  'Kiatisuk Senamuang',
  'Takayuki Yoshida',
  'Arthur Papas',
  'Stefano Pioli',
  'Laurent Blanc',
  'Park Hang-seo',
];

const AI_COACH_POOL_EUROPE = [
  'Marco Bellini',
  'Lukas Lindner',
  'Henrik Solberg',
  'Antoine Delacroix',
  'Diego Morales',
  'Callum Fletcher',
  'Willem Vermeer',
  'Tiago Cardoso',
  'Matteo Ferretti',
  'Stefan Keller',
  'Oliver Brennan',
  'Javier Castano',
  'Remy Laurent',
  'Kieran Gallagher',
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getClubCoachName(career: CareerState, clubId: string): string {
  if (clubId === career.userClubId) {
    return career.managerProfile?.name || career.managerName;
  }
  const club = career.clubs[clubId];
  const pool =
    club?.confederation === 'EUROPE'
      ? AI_COACH_POOL_EUROPE
      : club?.region === 'ASIA' || (club?.nationId && club.nationId !== 'IDN')
      ? AI_COACH_POOL_ASIA
      : AI_COACH_POOL_ID;
  return pool[hashString(clubId) % pool.length];
}

export function getCompetitionLabel(
  compId: AwardCompetitionId | WorldLeagueId,
  lang: Language,
  short = false,
  career?: CareerState | null,
): string {
  // 1. Direct WorldLeagueId (e.g. ENG_1, ESP_1, IDN_1)
  const directWorldMeta = getLeagueMeta(compId as WorldLeagueId);
  if (directWorldMeta) {
    return short ? directWorldMeta.shortName : directWorldMeta.name;
  }

  // 2. Legacy LeagueTier -> resolve to user's authentic WorldLeague when career context is provided
  if (compId === 'LIGA_1' || compId === 'LIGA_2' || compId === 'LIGA_NUSANTARA') {
    if (career) {
      const userClub = career.clubs[career.userClubId];
      const nationId = career.userNationId ?? userClub?.nationId;
      if (nationId) {
        const nation = getNationById(nationId);
        if (nation) {
          if (compId === 'LIGA_1') return short ? nation.tier1.shortName : nation.tier1.name;
          if (compId === 'LIGA_2') return short ? nation.tier2.shortName : nation.tier2.name;
        }
      }
      if (userClub?.worldLeagueId) {
        const uMeta = getLeagueMeta(userClub.worldLeagueId);
        if (uMeta) return short ? uMeta.shortName : uMeta.name;
      }
    }
    const meta = TIER_LABELS[compId];
    return short ? meta.short : lang === 'id' ? meta.id : meta.en;
  }

  // 3. Pre-Season Tournament -> resolve actual invited tournament name if available
  if (compId === 'PIALA_PRESIDEN') {
    const pp = career?.preSeason?.pialaPresiden;
    if (pp && (pp.nameId || pp.nameEn)) {
      return lang === 'id' ? pp.nameId : pp.nameEn;
    }
    return lang === 'id' ? 'Piala Pramusim' : 'Pre-Season Cup';
  }

  // 4. Domestic & Continental Cups
  if (compId === 'PIALA_INDONESIA') {
    return 'Piala Indonesia';
  }
  if (compId === 'DOMESTIC_CUP') {
    const cup = career?.cups?.DOMESTIC_CUP;
    if (cup) return lang === 'id' ? cup.nameId : cup.nameEn;
    const nationId = career?.userNationId ?? career?.clubs?.[career?.userClubId ?? '']?.nationId;
    if (nationId) {
      const nation = getNationById(nationId);
      if (nation) return lang === 'id' ? nation.domesticCupNameId : nation.domesticCupNameEn;
    }
    return lang === 'id' ? 'Piala Domestik' : 'Domestic Cup';
  }
  if (compId === 'EURO_CHAMPIONS') {
    return short ? 'UCL' : 'UEFA Champions League';
  }
  if (compId === 'EURO_CONTINENTAL') {
    return short ? 'UEL' : 'UEFA Europa League';
  }
  if (compId === 'ACL_ELITE') {
    return short ? 'ACL Elite' : 'AFC Champions League Elite';
  }
  if (compId === 'ACL_TWO' || compId === 'ASIA_CUP') {
    return short ? 'ACL Two' : 'AFC Champions League Two';
  }
  if (compId === 'CLUB_WORLD_CUP') {
    return short ? 'FIFA CWC' : lang === 'id' ? 'Piala Dunia Antarklub FIFA' : 'FIFA Club World Cup';
  }
  if (compId === 'FIFA_WORLD_CUP') {
    return short ? 'World Cup' : lang === 'id' ? 'Piala Dunia FIFA' : 'FIFA World Cup';
  }

  const asiaMeta = ASIAN_LEAGUE_LABELS[compId as AsianLeagueId];
  if (asiaMeta) {
    return short ? asiaMeta.short : lang === 'id' ? asiaMeta.id : asiaMeta.en;
  }
  return compId;
}

export interface DomesticAwardTitles {
  potyId: string;
  potyEn: string;
  youngId: string;
  youngEn: string;
  bootId: string;
  bootEn: string;
  gloveId: string;
  gloveEn: string;
  gloveMode: 'CLEAN_SHEETS' | 'CONCEDED_RATIO';
  managerId: string;
  managerEn: string;
}

/**
 * Maps authentic real-world domestic league awards per nation for 2026/2027.
 */
export function getDomesticAwardTitles(nationId?: NationId | null): DomesticAwardTitles {
  switch (nationId) {
    case 'ENG':
      return {
        potyId: 'Premier League Player of the Season',
        potyEn: 'Premier League Player of the Season',
        youngId: 'Premier League Young Player of the Season',
        youngEn: 'Premier League Young Player of the Season',
        bootId: 'Premier League Golden Boot',
        bootEn: 'Premier League Golden Boot',
        gloveId: 'Premier League Golden Glove',
        gloveEn: 'Premier League Golden Glove',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'Premier League Manager of the Season',
        managerEn: 'Premier League Manager of the Season',
      };
    case 'ESP':
      return {
        potyId: 'La Liga Player of the Season',
        potyEn: 'La Liga Player of the Season',
        youngId: 'La Liga Best Under-23 Player',
        youngEn: 'La Liga Best Under-23 Player',
        bootId: 'Pichichi Trophy',
        bootEn: 'Pichichi Trophy',
        gloveId: 'Zamora Trophy',
        gloveEn: 'Zamora Trophy',
        gloveMode: 'CONCEDED_RATIO',
        managerId: 'Miguel Muñoz Trophy',
        managerEn: 'Miguel Muñoz Trophy',
      };
    case 'ITA':
      return {
        potyId: 'Serie A MVP',
        potyEn: 'Serie A MVP',
        youngId: 'Serie A Best Under-23',
        youngEn: 'Serie A Best Under-23',
        bootId: 'Capocannoniere',
        bootEn: 'Capocannoniere',
        gloveId: 'Serie A Best Goalkeeper',
        gloveEn: 'Serie A Best Goalkeeper',
        gloveMode: 'CLEAN_SHEETS',
        managerId: "Panchina d'Oro",
        managerEn: "Panchina d'Oro",
      };
    case 'GER':
      return {
        potyId: 'Bundesliga Player of the Season',
        potyEn: 'Bundesliga Player of the Season',
        youngId: 'Bundesliga Rookie of the Season',
        youngEn: 'Bundesliga Rookie of the Season',
        bootId: 'Torjägerkanone',
        bootEn: 'Torjägerkanone',
        gloveId: 'Bundesliga Best Goalkeeper',
        gloveEn: 'Bundesliga Best Goalkeeper',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'Bundesliga Manager of the Season',
        managerEn: 'Bundesliga Manager of the Season',
      };
    case 'FRA':
      return {
        potyId: 'UNFP Ligue 1 Player of the Year',
        potyEn: 'UNFP Ligue 1 Player of the Year',
        youngId: 'UNFP Ligue 1 Young Player of the Year',
        youngEn: 'UNFP Ligue 1 Young Player of the Year',
        bootId: 'Ligue 1 Top Scorer',
        bootEn: 'Ligue 1 Top Scorer',
        gloveId: 'UNFP Ligue 1 Goalkeeper of the Year',
        gloveEn: 'UNFP Ligue 1 Goalkeeper of the Year',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'UNFP Ligue 1 Manager of the Year',
        managerEn: 'UNFP Ligue 1 Manager of the Year',
      };
    case 'IDN':
      return {
        potyId: 'Pemain Terbaik Liga 1',
        potyEn: 'Liga 1 Best Player',
        youngId: 'Pemain Muda Terbaik Liga 1',
        youngEn: 'Liga 1 Best Young Player',
        bootId: 'Top Skor Liga 1',
        bootEn: 'Liga 1 Top Scorer',
        gloveId: 'Kiper Terbaik Liga 1',
        gloveEn: 'Liga 1 Best Goalkeeper',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'Pelatih Terbaik Liga 1',
        managerEn: 'Liga 1 Best Coach',
      };
    case 'BRA':
      return {
        potyId: 'Bola de Ouro (Brasileirão MVP)',
        potyEn: 'Bola de Ouro (Brasileirão MVP)',
        youngId: 'Revelação do Brasileirão',
        youngEn: 'Brasileirão Best Young Player',
        bootId: 'Artilheiro do Brasileirão',
        bootEn: 'Brasileirão Top Scorer',
        gloveId: 'Melhor Goleiro do Brasileirão',
        gloveEn: 'Brasileirão Best Goalkeeper',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'Melhor Técnico do Brasileirão',
        managerEn: 'Brasileirão Best Coach',
      };
    case 'USA':
      return {
        potyId: 'Landon Donovan MLS MVP',
        potyEn: 'Landon Donovan MLS MVP',
        youngId: 'MLS Young Player of the Year',
        youngEn: 'MLS Young Player of the Year',
        bootId: 'MLS Golden Boot',
        bootEn: 'MLS Golden Boot',
        gloveId: 'MLS Goalkeeper of the Year',
        gloveEn: 'MLS Goalkeeper of the Year',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'Sigi Schmid MLS Coach of the Year',
        managerEn: 'Sigi Schmid MLS Coach of the Year',
      };
    case 'JPN':
      return {
        potyId: 'J.League MVP',
        potyEn: 'J.League MVP',
        youngId: 'J.League Best Young Player',
        youngEn: 'J.League Best Young Player',
        bootId: 'J.League Top Scorer',
        bootEn: 'J.League Top Scorer',
        gloveId: 'J.League Best Goalkeeper',
        gloveEn: 'J.League Best Goalkeeper',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'J.League Manager of the Year',
        managerEn: 'J.League Manager of the Year',
      };
    case 'NED':
      return {
        potyId: 'Eredivisie Player of the Year',
        potyEn: 'Eredivisie Player of the Year',
        youngId: 'Johan Cruyff Talent of the Year',
        youngEn: 'Johan Cruyff Talent of the Year',
        bootId: 'Willy van der Kuijlen Trophy',
        bootEn: 'Willy van der Kuijlen Trophy',
        gloveId: 'Eredivisie Best Goalkeeper',
        gloveEn: 'Eredivisie Best Goalkeeper',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'Rinus Michels Award',
        managerEn: 'Rinus Michels Award',
      };
    case 'POR':
      return {
        potyId: 'Liga Portugal Player of the Season',
        potyEn: 'Liga Portugal Player of the Season',
        youngId: 'Liga Portugal Young Player of the Season',
        youngEn: 'Liga Portugal Young Player of the Season',
        bootId: 'Bola de Prata (Top Scorer)',
        bootEn: 'Bola de Prata (Top Scorer)',
        gloveId: 'Liga Portugal Best Goalkeeper',
        gloveEn: 'Liga Portugal Best Goalkeeper',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'Liga Portugal Manager of the Season',
        managerEn: 'Liga Portugal Manager of the Season',
      };
    default:
      return {
        potyId: 'Pemain Terbaik Musim Ini',
        potyEn: 'League Player of the Season',
        youngId: 'Pemain Muda Terbaik Musim Ini',
        youngEn: 'Young Player of the Season',
        bootId: 'Sepatu Emas',
        bootEn: 'Golden Boot',
        gloveId: 'Sarung Tangan Emas',
        gloveEn: 'Golden Glove',
        gloveMode: 'CLEAN_SHEETS',
        managerId: 'Pelatih Terbaik Musim Ini',
        managerEn: 'Manager of the Season',
      };
  }
}

export function resolveNationIdForCompetition(
  compId: AwardCompetitionId,
  career?: CareerState | null,
): NationId | null {
  const meta = getLeagueMeta(compId as WorldLeagueId);
  if (meta) return meta.nationId;
  if (compId === 'LIGA_1' || compId === 'LIGA_2' || compId === 'LIGA_NUSANTARA') {
    const uClub = career ? career.clubs[career.userClubId] : null;
    return career?.userNationId ?? uClub?.nationId ?? 'IDN';
  }
  const asiaMap: Partial<Record<string, NationId>> = {
    J1_LEAGUE: 'JPN',
    K_LEAGUE_1: 'KOR',
    SAUDI_PRO: 'KSA',
    A_LEAGUE: 'AUS',
    THAI_LEAGUE_1: 'THA',
    MALAYSIA_SUPER: 'MAS',
    V_LEAGUE_1: 'VIE',
    SINGAPORE_PREMIER: 'SGP',
  };
  return asiaMap[compId] ?? null;
}

export function getUserPrimaryCompetitionId(career: CareerState): AwardCompetitionId {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return 'LIGA_1';
  if (career.isGlobalWorld && userClub.worldLeagueId) {
    return userClub.worldLeagueId;
  }
  if (userClub.region === 'ASIA' && userClub.asianLeagueId) {
    return userClub.asianLeagueId;
  }
  return userClub.tier;
}

export function formatMonthKeyLabels(monthKey: string): { id: string; en: string } {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  return {
    id: `${ID_MONTHS[mIdx]} ${yStr}`,
    en: `${EN_MONTHS[mIdx]} ${yStr}`,
  };
}

function getPreviousMonthKey(isoDate: string): string {
  const [yStr, mStr] = isoDate.split('-');
  let y = Number(yStr) || 2026;
  let m = (Number(mStr) || 1) - 1;
  if (m < 1) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function ensureAwardsState(career: CareerState): AwardsState {
  if (career.awards) {
    career.awards.motmLog = career.awards.motmLog ?? [];
    career.awards.weeklyPotw = career.awards.weeklyPotw ?? [];
    career.awards.monthlyAwards = career.awards.monthlyAwards ?? [];
    career.awards.seasonAwards = career.awards.seasonAwards ?? [];
    career.awards.cupAwards = career.awards.cupAwards ?? [];
    career.awards.globalSeasonHonors = career.awards.globalSeasonHonors ?? [];
    career.awards.activeMonthKey = career.awards.activeMonthKey || career.currentDate.slice(0, 7);
    career.awards.monthlyPlayerTrackers = career.awards.monthlyPlayerTrackers ?? {};
    career.awards.monthlyClubTrackers = career.awards.monthlyClubTrackers ?? {};
    career.awards.cupPlayerTrackers = career.awards.cupPlayerTrackers ?? {};
    return career.awards;
  }
  const fresh: AwardsState = {
    motmLog: [],
    weeklyPotw: [],
    monthlyAwards: [],
    seasonAwards: [],
    cupAwards: [],
    globalSeasonHonors: [],
    activeMonthKey: career.currentDate.slice(0, 7),
    monthlyPlayerTrackers: {},
    monthlyClubTrackers: {},
    cupPlayerTrackers: {},
  };
  career.awards = fresh;
  return fresh;
}

function toTop3Entries(
  list: AwardNomineeEntry[],
  userClubId: string,
  isPlayer: boolean,
): InboxAwardTopEntry[] {
  return list.slice(0, 3).map((item, idx) => ({
    rank: (idx + 1) as 1 | 2 | 3,
    name: item.name,
    clubName: item.clubName,
    playerId: isPlayer ? item.entityId : undefined,
    clubId: item.clubId,
    position: item.position,
    statSummaryId: item.statSummaryId,
    statSummaryEn: item.statSummaryEn,
    isUserClub: item.clubId === userClubId,
  }));
}

function recordManagerTrophy(
  career: CareerState,
  season: number,
  date: string,
  titleId: string,
  titleEn: string,
  repBoost = 4,
): void {
  if (!career.managerCareer) return;
  const userClub = career.clubs[career.userClubId];
  const dup = (career.managerCareer.trophies ?? []).some(
    (t) => t.season === season && t.titleEn === titleEn,
  );
  if (!dup) {
    career.managerCareer.trophies = [
      {
        id: `mgr_trophy_${season}_${hashString(titleEn)}`,
        season,
        competitionId: 'GLOBAL_HONORS',
        clubId: career.userClubId,
        clubName: userClub?.name ?? 'Club',
        titleId,
        titleEn,
        date,
      },
      ...(career.managerCareer.trophies ?? []),
    ];
  }
  career.managerCareer.reputation = Math.min(100, (career.managerCareer.reputation ?? 60) + repBoost);
}

function bumpMarketValue(player: Player, pct: number): void {
  const cap = player.ca >= 78 ? 180_000_000_000 : player.ca >= 68 ? 65_000_000_000 : 28_000_000_000;
  const nextVal = Math.round((player.marketValue * (1 + pct)) / 25_000_000) * 25_000_000;
  player.marketValue = Math.min(cap, Math.max(player.marketValue, nextVal));
}

function pushPlayerHonor(player: Player, honor: PlayerAwardRecord): void {
  player.careerHonors = player.careerHonors ?? [];
  if (player.careerHonors.some((h) => h.id === honor.id)) return;
  player.careerHonors.unshift(honor);
  if (player.careerHonors.length > 40) {
    player.careerHonors.length = 40;
  }
}

export interface WeekPerformanceInput {
  playerId: string;
  clubId: string;
  rating: number;
  goals: number;
  assists: number;
  cleanSheet: boolean;
  isMotm: boolean;
}

function accumulateClubResult(
  awards: AwardsState,
  compId: AwardCompetitionId,
  clubId: string,
  gf: number,
  ga: number,
): void {
  if (!awards.monthlyClubTrackers[compId]) {
    awards.monthlyClubTrackers[compId] = {};
  }
  const map = awards.monthlyClubTrackers[compId];
  const cur: MonthlyClubAccumulator = map[clubId] ?? {
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
  };
  cur.played += 1;
  cur.gf += gf;
  cur.ga += ga;
  if (gf > ga) {
    cur.won += 1;
    cur.points += 3;
  } else if (gf === ga) {
    cur.drawn += 1;
    cur.points += 1;
  } else {
    cur.lost += 1;
  }
  map[clubId] = cur;
}

function accumulatePlayerPerformance(
  awards: AwardsState,
  compId: AwardCompetitionId,
  perf: WeekPerformanceInput,
  isCup: boolean,
): void {
  if (isCup) {
    if (!awards.cupPlayerTrackers[compId]) {
      awards.cupPlayerTrackers[compId] = {};
    }
    const cmap = awards.cupPlayerTrackers[compId];
    const cur = cmap[perf.playerId] ?? {
      playerId: perf.playerId,
      clubId: perf.clubId,
      apps: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      ratingSum: 0,
      motmCount: 0,
    };
    cur.clubId = perf.clubId;
    cur.apps += 1;
    cur.goals += perf.goals;
    cur.assists += perf.assists;
    if (perf.cleanSheet) cur.cleanSheets += 1;
    cur.ratingSum = Number((cur.ratingSum + perf.rating).toFixed(2));
    if (perf.isMotm) cur.motmCount += 1;
    cmap[perf.playerId] = cur;
    return;
  }

  if (!awards.monthlyPlayerTrackers[compId]) {
    awards.monthlyPlayerTrackers[compId] = {};
  }
  const map = awards.monthlyPlayerTrackers[compId];
  const cur: MonthlyPlayerAccumulator = map[perf.playerId] ?? {
    playerId: perf.playerId,
    clubId: perf.clubId,
    apps: 0,
    goals: 0,
    assists: 0,
    cleanSheets: 0,
    ratingSum: 0,
    motmCount: 0,
  };
  cur.clubId = perf.clubId;
  cur.apps += 1;
  cur.goals += perf.goals;
  cur.assists += perf.assists;
  if (perf.cleanSheet) cur.cleanSheets += 1;
  cur.ratingSum = Number((cur.ratingSum + perf.rating).toFixed(2));
  if (perf.isMotm) cur.motmCount += 1;
  map[perf.playerId] = cur;
}

export function isCupCompetition(compId: AwardCompetitionId): boolean {
  return (
    compId === 'PIALA_PRESIDEN' ||
    compId === 'PIALA_INDONESIA' ||
    compId === 'ASIA_CUP' ||
    compId === 'DOMESTIC_CUP' ||
    compId === 'EURO_CHAMPIONS' ||
    compId === 'EURO_CONTINENTAL' ||
    compId === 'ACL_ELITE' ||
    compId === 'ACL_TWO' ||
    compId === 'CLUB_WORLD_CUP' ||
    compId === 'FIFA_WORLD_CUP'
  );
}

/**
 * Scans goals in a MatchRecord for long-range / lowest-xG wonder strikes
 * and keeps the season's lowest-xG goal for the FIFA Puskas Award.
 */
export function recordMatchPuskasCandidate(career: CareerState, matchRecord: MatchRecord): void {
  const awards = ensureAwardsState(career);
  if (awards.seasonBestGoal && awards.seasonBestGoal.season !== career.season) {
    awards.seasonBestGoal = undefined;
  }
  const homeClub = career.clubs[matchRecord.homeClubId];
  const awayClub = career.clubs[matchRecord.awayClubId];
  if (!homeClub || !awayClub) return;

  for (const ev of matchRecord.events ?? []) {
    if (ev.type !== 'Goal' || !ev.playerId) continue;
    const p = career.players[ev.playerId];
    if (!p) continue;
    const text = `${ev.textEn ?? ''} ${ev.textId ?? ''}`.toLowerCase();
    const isLongRangeText = /long|screamer|rocket|volley|curler|free.?kick|outside|30|25|bicycle|overhead|roket|jarak jauh/.test(text);
    const seed = hashString(`${matchRecord.id}_${ev.minute}_${ev.playerId}`);
    const longShotAttr = p.attributes?.longShots ?? 11;
    const baseXg = isLongRangeText
      ? 0.03 + ((seed % 50) / 1000)
      : 0.07 + ((seed % 180) / 1000) - Math.max(0, longShotAttr - 14) * 0.004;
    const xG = Number(Math.max(0.02, Math.min(0.45, baseXg)).toFixed(3));
    const distanceYards = isLongRangeText
      ? 24 + (seed % 14)
      : xG <= 0.09
      ? 22 + (seed % 11)
      : 12 + (seed % 10);

    // Only track genuinely impressive low-xG / long-range strikes
    if (distanceYards < 20 && xG > 0.09) continue;

    const current = awards.seasonBestGoal;
    if (!current || xG < current.xG || (xG === current.xG && distanceYards > current.distanceYards)) {
      const scorerClub = ev.clubId === homeClub.id ? homeClub : awayClub;
      const oppClub = ev.clubId === homeClub.id ? awayClub : homeClub;
      awards.seasonBestGoal = {
        playerId: p.id,
        playerName: p.name,
        clubId: scorerClub.id,
        clubName: scorerClub.name,
        opponentName: oppClub.name,
        minute: ev.minute,
        xG,
        distanceYards,
        date: matchRecord.date || career.currentDate,
        season: career.season,
      };
    }
  }
}

/**
 * Resolves Match MOTM from a full MatchRecord (2D or instant match),
 * stamps MatchRecord metadata, applies calibrated buffs, and records
 * all participating players into monthly / cup trackers.
 */
export function resolveAndApplyMatchMotm(
  career: CareerState,
  matchRecord: MatchRecord,
  competitionId: AwardCompetitionId,
): MotmAwardRecord | null {
  const awards = ensureAwardsState(career);
  matchRecord.competitionId = competitionId;

  const homeClub = career.clubs[matchRecord.homeClubId];
  const awayClub = career.clubs[matchRecord.awayClubId];
  if (!homeClub || !awayClub || matchRecord.playerRatings.length === 0) return null;

  const winningClubId =
    matchRecord.homeGoals > matchRecord.awayGoals
      ? matchRecord.homeClubId
      : matchRecord.awayGoals > matchRecord.homeGoals
      ? matchRecord.awayClubId
      : null;

  const sorted = [...matchRecord.playerRatings].sort((a, b) => {
    const scoreA =
      a.rating +
      a.goals * 0.35 +
      a.assists * 0.2 +
      (winningClubId && a.clubId === winningClubId ? 0.15 : 0);
    const scoreB =
      b.rating +
      b.goals * 0.35 +
      b.assists * 0.2 +
      (winningClubId && b.clubId === winningClubId ? 0.15 : 0);
    return scoreB - scoreA || b.rating - a.rating;
  });

  const winner = sorted[0];
  if (!winner) return null;

  matchRecord.motmPlayerId = winner.playerId;
  matchRecord.motmPlayerName = winner.name;
  matchRecord.motmClubId = winner.clubId;
  matchRecord.motmRating = Number(winner.rating.toFixed(1));

  const player = career.players[winner.playerId];
  if (player) {
    player.seasonStats.motmCount = (player.seasonStats.motmCount ?? 0) + 1;
    player.careerMotmCount = (player.careerMotmCount ?? 0) + 1;
    player.morale = Math.min(100, player.morale + 4);
    player.managerTrust = Math.min(100, (player.managerTrust ?? 70) + 2);
    bumpMarketValue(player, 0.02);
  }

  const cupMode = isCupCompetition(competitionId);
  if (!cupMode) {
    accumulateClubResult(awards, competitionId, matchRecord.homeClubId, matchRecord.homeGoals, matchRecord.awayGoals);
    accumulateClubResult(awards, competitionId, matchRecord.awayClubId, matchRecord.awayGoals, matchRecord.homeGoals);
  }

  for (const r of matchRecord.playerRatings) {
    const isHome = r.clubId === matchRecord.homeClubId;
    const cleanSheet =
      (r.position === 'GK' || r.position === 'CB' || r.position === 'LB' || r.position === 'RB') &&
      (isHome ? matchRecord.awayGoals === 0 : matchRecord.homeGoals === 0);
    accumulatePlayerPerformance(
      awards,
      competitionId,
      {
        playerId: r.playerId,
        clubId: r.clubId,
        rating: r.rating,
        goals: r.goals,
        assists: r.assists,
        cleanSheet,
        isMotm: r.playerId === winner.playerId,
      },
      cupMode,
    );
  }

  const winnerClub = career.clubs[winner.clubId];
  const oppClub = winner.clubId === matchRecord.homeClubId ? awayClub : homeClub;
  const rec: MotmAwardRecord = {
    id: `motm_${matchRecord.id}`,
    matchRecordId: matchRecord.id,
    competitionId,
    season: career.season,
    week: matchRecord.week,
    date: matchRecord.date || career.currentDate,
    playerId: winner.playerId,
    playerName: winner.name,
    position: winner.position,
    clubId: winner.clubId,
    clubName: winnerClub?.name ?? '',
    opponentName: oppClub?.name ?? '',
    scoreline: `${homeClub.shortName} ${matchRecord.homeGoals}-${matchRecord.awayGoals} ${awayClub.shortName}`,
    rating: Number(winner.rating.toFixed(1)),
    goals: winner.goals,
    assists: winner.assists,
  };

  awards.motmLog = [rec, ...awards.motmLog.filter((m) => m.id !== rec.id)].slice(0, 120);
  recordMatchPuskasCandidate(career, matchRecord);
  return rec;
}

/**
 * Records a background AI match (domestic league, Asian league, or cup)
 * into awards trackers, crowns its MOTM, and returns performance records
 * for weekly POTW aggregation.
 */
export function recordBackgroundMatchForAwards(
  career: CareerState,
  competitionId: AwardCompetitionId,
  week: number,
  date: string,
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
  participants: Array<{ playerId: string; rating: number; cleanSheet: boolean }>,
  scorers: Array<{ playerId: string; assistId?: string }>,
): WeekPerformanceInput[] {
  const awards = ensureAwardsState(career);
  const cupMode = isCupCompetition(competitionId);

  if (!cupMode) {
    accumulateClubResult(awards, competitionId, homeClubId, homeGoals, awayGoals);
    accumulateClubResult(awards, competitionId, awayClubId, awayGoals, homeGoals);
  }

  const goalMap = new Map<string, number>();
  const assistMap = new Map<string, number>();
  for (const s of scorers) {
    goalMap.set(s.playerId, (goalMap.get(s.playerId) ?? 0) + 1);
    if (s.assistId) {
      assistMap.set(s.assistId, (assistMap.get(s.assistId) ?? 0) + 1);
    }
  }

  const winningClubId = homeGoals > awayGoals ? homeClubId : awayGoals > homeGoals ? awayClubId : null;
  const enriched: WeekPerformanceInput[] = [];

  for (const pt of participants) {
    const p = career.players[pt.playerId];
    if (!p || !p.clubId) continue;
    enriched.push({
      playerId: pt.playerId,
      clubId: p.clubId,
      rating: pt.rating,
      goals: goalMap.get(pt.playerId) ?? 0,
      assists: assistMap.get(pt.playerId) ?? 0,
      cleanSheet: pt.cleanSheet,
      isMotm: false,
    });
  }

  if (enriched.length === 0) return [];

  enriched.sort((a, b) => {
    const sa = a.rating + a.goals * 0.35 + a.assists * 0.2 + (winningClubId && a.clubId === winningClubId ? 0.15 : 0);
    const sb = b.rating + b.goals * 0.35 + b.assists * 0.2 + (winningClubId && b.clubId === winningClubId ? 0.15 : 0);
    return sb - sa;
  });

  const motm = enriched[0];
  motm.isMotm = true;
  const motmPlayer = career.players[motm.playerId];
  if (motmPlayer) {
    motmPlayer.seasonStats.motmCount = (motmPlayer.seasonStats.motmCount ?? 0) + 1;
    motmPlayer.careerMotmCount = (motmPlayer.careerMotmCount ?? 0) + 1;
    motmPlayer.morale = Math.min(100, motmPlayer.morale + 3);
    bumpMarketValue(motmPlayer, 0.015);
  }

  for (const perf of enriched) {
    accumulatePlayerPerformance(awards, competitionId, perf, cupMode);
  }

  // Record cup MOTM or user-league notable MOTM into motmLog (capped cleanly)
  if (motmPlayer && (cupMode || competitionId === getUserPrimaryCompetitionId(career))) {
    const hc = career.clubs[homeClubId];
    const ac = career.clubs[awayClubId];
    const mc = career.clubs[motm.clubId];
    const opp = motm.clubId === homeClubId ? ac : hc;
    const rec: MotmAwardRecord = {
      id: `motm_bg_${competitionId}_w${week}_${homeClubId}_${awayClubId}`,
      competitionId,
      season: career.season,
      week,
      date,
      playerId: motmPlayer.id,
      playerName: motmPlayer.name,
      position: motmPlayer.position,
      clubId: motm.clubId,
      clubName: mc?.name ?? '',
      opponentName: opp?.name ?? '',
      scoreline: `${hc?.shortName ?? 'HOM'} ${homeGoals}-${awayGoals} ${ac?.shortName ?? 'AWY'}`,
      rating: Number(motm.rating.toFixed(1)),
      goals: motm.goals,
      assists: motm.assists,
    };
    awards.motmLog = [rec, ...awards.motmLog.filter((m) => m.id !== rec.id)].slice(0, 120);
  }

  return enriched;
}

/**
 * Crowns Player of the Week (POTW) + Top 3 for a league competition
 * from all performances recorded during that matchweek.
 */
export function finalizeWeeklyPotwForLeague(
  career: CareerState,
  competitionId: AwardCompetitionId,
  week: number,
  date: string,
  weekPerfs: WeekPerformanceInput[],
): WeeklyPotwAward | null {
  if (weekPerfs.length === 0) return null;
  const awards = ensureAwardsState(career);
  const awardId = `potw_${competitionId}_s${career.season}_w${week}`;
  if (awards.weeklyPotw.some((w) => w.id === awardId)) return null;

  // Deduplicate by player keeping best performance in that week
  const bestByPlayer = new Map<string, WeekPerformanceInput & { score: number }>();
  for (const perf of weekPerfs) {
    const score = Number(
      (
        perf.rating * 10 +
        perf.goals * 8 +
        perf.assists * 5 +
        (perf.cleanSheet ? 3 : 0) +
        (perf.isMotm ? 4 : 0)
      ).toFixed(2),
    );
    const prev = bestByPlayer.get(perf.playerId);
    if (!prev || score > prev.score) {
      bestByPlayer.set(perf.playerId, { ...perf, score });
    }
  }

  const ranked = Array.from(bestByPlayer.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  if (ranked.length === 0) return null;

  const nominees: AwardNomineeEntry[] = ranked
    .map((r) => {
      const p = career.players[r.playerId];
      const c = career.clubs[r.clubId];
      if (!p || !c) return null;
      const partsId: string[] = [`Rating ${r.rating.toFixed(1)}`];
      const partsEn: string[] = [`Rating ${r.rating.toFixed(1)}`];
      if (r.goals > 0) {
        partsId.push(`${r.goals} Gol`);
        partsEn.push(`${r.goals}G`);
      }
      if (r.assists > 0) {
        partsId.push(`${r.assists} Assist`);
        partsEn.push(`${r.assists}A`);
      }
      if (r.cleanSheet && r.goals === 0) {
        partsId.push('Clean Sheet');
        partsEn.push('Clean Sheet');
      }
      return {
        entityId: p.id,
        name: p.name,
        clubId: c.id,
        clubName: c.name,
        position: p.position,
        score: r.score,
        avgRating: Number(r.rating.toFixed(1)),
        goals: r.goals,
        assists: r.assists,
        cleanSheets: r.cleanSheet ? 1 : 0,
        motmCount: r.isMotm ? 1 : 0,
        statSummaryId: partsId.join(' · '),
        statSummaryEn: partsEn.join(' · '),
      } as AwardNomineeEntry;
    })
    .filter((x): x is AwardNomineeEntry => Boolean(x));

  if (nominees.length === 0) return null;
  const winner = nominees[0];
  const winPlayer = career.players[winner.entityId];

  if (winPlayer) {
    winPlayer.seasonStats.potwCount = (winPlayer.seasonStats.potwCount ?? 0) + 1;
    winPlayer.careerPotwCount = (winPlayer.careerPotwCount ?? 0) + 1;
    winPlayer.morale = Math.min(100, winPlayer.morale + 5);
    winPlayer.managerTrust = Math.min(100, (winPlayer.managerTrust ?? 70) + 2);
    bumpMarketValue(winPlayer, 0.035);
    pushPlayerHonor(winPlayer, {
      id: awardId,
      kind: 'POTW',
      competitionId,
      season: career.season,
      periodLabelId: `Pekan ${week}`,
      periodLabelEn: `Matchweek ${week}`,
      date,
      clubId: winner.clubId,
      clubName: winner.clubName,
      statSummaryId: winner.statSummaryId,
      statSummaryEn: winner.statSummaryEn,
    });
  }

  const entry: WeeklyPotwAward = {
    id: awardId,
    competitionId,
    season: career.season,
    week,
    date,
    winner,
    nominees,
  };
  awards.weeklyPotw = [entry, ...awards.weeklyPotw].slice(0, 160);

  const userComp = getUserPrimaryCompetitionId(career);
  const userWon = winner.clubId === career.userClubId;
  const userNominated = nominees.some((n) => n.clubId === career.userClubId);

  if (competitionId === userComp || userWon) {
    const compLabelId = getCompetitionLabel(competitionId, 'id', false, career);
    const compLabelEn = getCompetitionLabel(competitionId, 'en', false, career);
    if (userWon || userNominated) {
      career.inbox.unshift({
        id: `msg_${awardId}`,
        date,
        read: false,
        category: 'Board',
        titleId: userWon
          ? `Player of the Week: ${winner.name} (${compLabelId})`
          : `Nominasi POTW Pekan ${week}: ${compLabelId}`,
        titleEn: userWon
          ? `Player of the Week: ${winner.name} (${compLabelEn})`
          : `POTW Nominee Week ${week}: ${compLabelEn}`,
        bodyId: userWon
          ? `Selamat! ${winner.name} terpilih sebagai Player of the Week Pekan ${week} ${compLabelId} (${winner.statSummaryId}). Moral & nilai pasarnya meningkat!`
          : `${winner.name} (${winner.clubName}) dinobatkan sebagai Player of the Week Pekan ${week} ${compLabelId}. Salah satu pemain Anda berhasil masuk 3 besar nominasi!`,
        bodyEn: userWon
          ? `Congratulations! ${winner.name} has won ${compLabelEn} Matchweek ${week} Player of the Week (${winner.statSummaryEn}). Morale and market value boosted!`
          : `${winner.name} (${winner.clubName}) claimed ${compLabelEn} Matchweek ${week} Player of the Week, with one of your players finishing in the top 3 nominees!`,
      });
    }
    if (userWon || competitionId === userComp) {
      career.socialMedia = generateAwardSocialPosts(career, {
        kind: 'POTW',
        competitionLabelId: compLabelId,
        competitionLabelEn: compLabelEn,
        winnerName: winner.name,
        winnerClubId: winner.clubId,
        winnerPlayerId: winner.entityId,
        periodLabelId: `Pekan ${week}`,
        periodLabelEn: `Week ${week}`,
        statSummaryId: winner.statSummaryId,
        statSummaryEn: winner.statSummaryEn,
        isUserWinner: userWon,
      });
    }
  }

  return entry;
}

/**
 * Evaluates Monthly Awards (POTM + Manager of the Month) on the 1st of a new month
 * across ALL 11 league competitions (3 Indonesian + 8 Asian), applies calibrated buffs,
 * posts user-relevant alerts, and resets monthly trackers.
 */
export function evaluateMonthlyAwardsForAllLeagues(
  career: CareerState,
  newDate: string,
): MonthlyAwardEntry[] {
  const awards = ensureAwardsState(career);
  const prevMonthKey = getPreviousMonthKey(newDate);
  const monthLabels = formatMonthKeyLabels(prevMonthKey);
  const created: MonthlyAwardEntry[] = [];
  const userComp = getUserPrimaryCompetitionId(career);
  const userClub = career.clubs[career.userClubId];

  for (const compId of ALL_LEAGUE_COMPETITION_IDS) {
    const awardId = `monthly_${compId}_${prevMonthKey}`;
    if (awards.monthlyAwards.some((m) => m.id === awardId)) continue;

    const playerMap = awards.monthlyPlayerTrackers[compId] ?? {};
    const clubMap = awards.monthlyClubTrackers[compId] ?? {};
    const playerRows = Object.values(playerMap).filter((a) => a.apps >= 2);
    const clubRows = Object.values(clubMap).filter((c) => c.played >= 2);

    if (playerRows.length === 0 || clubRows.length === 0) continue;

    // 1. Rank POTM nominees
    const potmRanked = playerRows
      .map((a) => {
        const avg = a.ratingSum / Math.max(1, a.apps);
        const score = Number(
          (avg * 12 + a.goals * 4.5 + a.assists * 3.2 + a.motmCount * 5.5 + a.cleanSheets * 2.2).toFixed(2),
        );
        return { acc: a, avg, score };
      })
      .sort((x, y) => y.score - x.score)
      .slice(0, 3);

    const potmNominees: AwardNomineeEntry[] = potmRanked
      .map(({ acc, avg, score }) => {
        const p = career.players[acc.playerId];
        const c = career.clubs[acc.clubId];
        if (!p || !c) return null;
        return {
          entityId: p.id,
          name: p.name,
          clubId: c.id,
          clubName: c.name,
          position: p.position,
          score,
          avgRating: Number(avg.toFixed(2)),
          goals: acc.goals,
          assists: acc.assists,
          motmCount: acc.motmCount,
          cleanSheets: acc.cleanSheets,
          statSummaryId: `${acc.apps} laga · Rating ${avg.toFixed(2)} · ${acc.goals}G ${acc.assists}A${acc.motmCount > 0 ? ` · ${acc.motmCount} MOTM` : ''}`,
          statSummaryEn: `${acc.apps} apps · ${avg.toFixed(2)} avg · ${acc.goals}G ${acc.assists}A${acc.motmCount > 0 ? ` · ${acc.motmCount} MOTM` : ''}`,
        } as AwardNomineeEntry;
      })
      .filter((x): x is AwardNomineeEntry => Boolean(x));

    // 2. Rank Manager of the Month nominees
    const mgrRanked = clubRows
      .map((c) => {
        const ppg = c.points / Math.max(1, c.played);
        const gd = c.gf - c.ga;
        const club = career.clubs[c.clubId];
        const underdogBonus = club ? Math.max(0, (70 - club.reputation) * 0.08) : 0;
        const score = Number((ppg * 30 + gd * 1.6 + c.won * 2 + underdogBonus).toFixed(2));
        return { acc: c, score };
      })
      .sort((x, y) => y.score - x.score)
      .slice(0, 3);

    const managerNominees: AwardNomineeEntry[] = mgrRanked
      .map(({ acc, score }) => {
        const club = career.clubs[acc.clubId];
        if (!club) return null;
        const coachName = getClubCoachName(career, club.id);
        return {
          entityId: club.id,
          name: coachName,
          clubId: club.id,
          clubName: club.name,
          score,
          wins: acc.won,
          draws: acc.drawn,
          losses: acc.lost,
          points: acc.points,
          statSummaryId: `${acc.won}M ${acc.drawn}S ${acc.lost}K · ${acc.points} poin · SG ${acc.gf - acc.ga >= 0 ? '+' : ''}${acc.gf - acc.ga}`,
          statSummaryEn: `${acc.won}W ${acc.drawn}D ${acc.lost}L · ${acc.points} pts · GD ${acc.gf - acc.ga >= 0 ? '+' : ''}${acc.gf - acc.ga}`,
        } as AwardNomineeEntry;
      })
      .filter((x): x is AwardNomineeEntry => Boolean(x));

    if (potmNominees.length === 0 || managerNominees.length === 0) continue;

    const potm = potmNominees[0];
    const mgrWinner = managerNominees[0];
    const userWonManager = mgrWinner.clubId === career.userClubId;
    const userWonPotm = potm.clubId === career.userClubId;

    // Apply gameplay buffs for POTM winner
    const potmPlayer = career.players[potm.entityId];
    if (potmPlayer) {
      potmPlayer.morale = Math.min(100, potmPlayer.morale + 7);
      potmPlayer.managerTrust = Math.min(100, (potmPlayer.managerTrust ?? 70) + 4);
      bumpMarketValue(potmPlayer, 0.06);
      pushPlayerHonor(potmPlayer, {
        id: `${awardId}_potm`,
        kind: 'POTM',
        competitionId: compId,
        season: career.season,
        periodLabelId: monthLabels.id,
        periodLabelEn: monthLabels.en,
        date: newDate,
        clubId: potm.clubId,
        clubName: potm.clubName,
        statSummaryId: potm.statSummaryId,
        statSummaryEn: potm.statSummaryEn,
      });
    }

    // Apply gameplay buffs if User won Manager of the Month
    if (userWonManager && userClub) {
      userClub.boardConfidence = Math.min(100, userClub.boardConfidence + 6);
      Object.values(career.players)
        .filter((p) => p.clubId === userClub.id && !p.isAcademy)
        .forEach((p) => {
          p.morale = Math.min(100, p.morale + 3);
        });
      if (career.managerCareer) {
        career.managerCareer.reputation = Math.min(100, career.managerCareer.reputation + 4);
        career.managerCareer.monthlyAwardsCount = (career.managerCareer.monthlyAwardsCount ?? 0) + 1;
      }
    }

    const entry: MonthlyAwardEntry = {
      id: awardId,
      competitionId: compId,
      season: career.season,
      monthKey: prevMonthKey,
      monthLabelId: monthLabels.id,
      monthLabelEn: monthLabels.en,
      date: newDate,
      potm,
      potmNominees,
      managerOfTheMonth: mgrWinner,
      managerNominees,
      userWonManager,
    };

    awards.monthlyAwards = [entry, ...awards.monthlyAwards].slice(0, 120);
    created.push(entry);

    // Notify Inbox, News, and Social Media for User's competition or User winners
    if (compId === userComp || userWonManager || userWonPotm) {
      const compIdLabel = getCompetitionLabel(compId, 'id', false, career);
      const compEnLabel = getCompetitionLabel(compId, 'en', false, career);

      career.inbox.unshift({
        id: `msg_${awardId}`,
        date: newDate,
        read: false,
        category: 'Board',
        kind: 'AWARD_SUMMARY',
        senderName: `${compEnLabel} Awards Committee`,
        senderRoleId: 'Komite Penghargaan Liga',
        senderRoleEn: 'League Awards Panel',
        titleId: userWonManager
          ? `Manager of the Month ${monthLabels.id}: Anda Menang! (${compIdLabel})`
          : userWonPotm
          ? `Player of the Month ${monthLabels.id}: ${potm.name}! (${compIdLabel})`
          : `Penghargaan Bulanan ${monthLabels.id} — ${compIdLabel}`,
        titleEn: userWonManager
          ? `${monthLabels.en} Manager of the Month: You Won! (${compEnLabel})`
          : userWonPotm
          ? `${monthLabels.en} Player of the Month: ${potm.name}! (${compEnLabel})`
          : `${monthLabels.en} Monthly Awards — ${compEnLabel}`,
        bodyId: `Penghargaan ${compIdLabel} bulan ${monthLabels.id} resmi diumumkan! Player of the Month: ${potm.name} (${potm.clubName} · ${potm.statSummaryId}). Manager of the Month: ${mgrWinner.name} (${mgrWinner.clubName} · ${mgrWinner.statSummaryId}).${
          userWonManager
            ? ' Reputasi pelatih (+4), kepercayaan dewan (+6), dan moral skuad (+3) ikut terdongkrak!'
            : ''
        }`,
        bodyEn: `${compEnLabel} ${monthLabels.en} awards are official! Player of the Month: ${potm.name} (${potm.clubName} · ${potm.statSummaryEn}). Manager of the Month: ${mgrWinner.name} (${mgrWinner.clubName} · ${mgrWinner.statSummaryEn}).${
          userWonManager
            ? ' Manager reputation (+4), board confidence (+6), and squad morale (+3) boosted!'
            : ''
        }`,
        awardSummary: {
          season: career.season,
          seasonLabel: monthLabels.en,
          canStartNextSeason: false,
          categories: [
            {
              id: `${awardId}_potm`,
              titleId: `Player of the Month (${monthLabels.id})`,
              titleEn: `Player of the Month (${monthLabels.en})`,
              top3: toTop3Entries(potmNominees, career.userClubId, true),
            },
            {
              id: `${awardId}_motm`,
              titleId: `Manager of the Month (${monthLabels.id})`,
              titleEn: `Manager of the Month (${monthLabels.en})`,
              top3: toTop3Entries(managerNominees, career.userClubId, false),
            },
          ],
        },
      });

      const newsItem: NewsArticle = {
        id: `news_${awardId}`,
        date: newDate,
        category: 'LEAGUE_HEADLINE',
        importance: 'major',
        source: 'Global Football Daily',
        readMinutes: 2,
        tagLabelId: `Penghargaan ${monthLabels.id}`,
        tagLabelEn: `${monthLabels.en} Awards`,
        titleId: `${potm.name} & ${mgrWinner.name} Sapu Penghargaan ${compIdLabel} Edisi ${monthLabels.id}`,
        titleEn: `${potm.name} & ${mgrWinner.name} Claim ${compEnLabel} ${monthLabels.en} Honors`,
        summaryId: `${potm.name} (${potm.clubName}) dinobatkan sebagai Player of the Month (${potm.statSummaryId}), sementara ${mgrWinner.name} (${mgrWinner.clubName}) meraih Manager of the Month (${mgrWinner.statSummaryId}).`,
        summaryEn: `${potm.name} (${potm.clubName}) won Player of the Month (${potm.statSummaryEn}) while ${mgrWinner.name} (${mgrWinner.clubName}) claimed Manager of the Month (${mgrWinner.statSummaryEn}).`,
        relatedClubIds: Array.from(new Set([potm.clubId, mgrWinner.clubId])),
        relatedPlayerIds: [potm.entityId],
      };
      career.newsFeed = [newsItem, ...(career.newsFeed ?? [])].slice(0, 30);

      career.socialMedia = generateAwardSocialPosts(career, {
        kind: 'POTM',
        competitionLabelId: compIdLabel,
        competitionLabelEn: compEnLabel,
        winnerName: potm.name,
        winnerClubId: potm.clubId,
        winnerPlayerId: potm.entityId,
        periodLabelId: monthLabels.id,
        periodLabelEn: monthLabels.en,
        statSummaryId: potm.statSummaryId,
        statSummaryEn: potm.statSummaryEn,
        isUserWinner: userWonPotm,
      });

      if (userWonManager || compId === userComp) {
        career.socialMedia = generateAwardSocialPosts(career, {
          kind: 'MANAGER_OF_THE_MONTH',
          competitionLabelId: compIdLabel,
          competitionLabelEn: compEnLabel,
          winnerName: mgrWinner.name,
          winnerClubId: mgrWinner.clubId,
          periodLabelId: monthLabels.id,
          periodLabelEn: monthLabels.en,
          statSummaryId: mgrWinner.statSummaryId,
          statSummaryEn: mgrWinner.statSummaryEn,
          isUserWinner: userWonManager,
        });
      }
    }
  }

  // Reset monthly trackers for the new month
  awards.activeMonthKey = newDate.slice(0, 7);
  awards.monthlyPlayerTrackers = {};
  awards.monthlyClubTrackers = {};

  return created;
}

/**
 * Crowns End-of-Season Awards with authentic country-specific titles
 * (Premier League Golden Boot/Glove, Pichichi/Zamora/Miguel Munoz, Serie A MVP/Capocannoniere/Panchina d'Oro,
 * Bundesliga Rookie/Torjagerkanone, UNFP Ligue 1, Liga 1 Best Player/Young/Scorer/Coach, etc.)
 * across all active leagues right before seasonStats reset.
 */
export function finalizeSeasonAwardsForAllLeagues(
  career: CareerState,
  completedSeason: number,
  date: string,
): SeasonAwardEntry[] {
  const awards = ensureAwardsState(career);
  const created: SeasonAwardEntry[] = [];
  const userComp = getUserPrimaryCompetitionId(career);
  const userClub = career.clubs[career.userClubId];

  // Determine active league competition IDs (WorldLeagueIds in Global mode; legacy tiers + Asian leagues otherwise)
  const targetCompIds: AwardCompetitionId[] =
    career.isGlobalWorld && career.worldStandings && Object.keys(career.worldStandings).length > 0
      ? (Object.keys(career.worldStandings) as WorldLeagueId[])
      : ALL_LEAGUE_COMPETITION_IDS;

  for (const compId of targetCompIds) {
    const awardId = `season_${compId}_s${completedSeason}`;
    if (awards.seasonAwards.some((s) => s.id === awardId)) continue;

    const worldMeta = getLeagueMeta(compId as WorldLeagueId);
    const isAsiaLegacy = !worldMeta && !DOMESTIC_LEAGUE_IDS.includes(compId as LeagueTier);

    const leagueClubs = Object.values(career.clubs).filter((c) => {
      if (worldMeta) return c.worldLeagueId === compId;
      if (isAsiaLegacy) return c.region === 'ASIA' && c.asianLeagueId === compId;
      return c.region !== 'ASIA' && c.tier === compId;
    });
    const leagueClubIds = new Set(leagueClubs.map((c) => c.id));
    if (leagueClubIds.size === 0) continue;

    const nationId = resolveNationIdForCompetition(compId, career);
    const titles = getDomesticAwardTitles(nationId);

    // Build league rank & goals-against map for team success bonus & Zamora Trophy
    const rankMap = new Map<
      string,
      { pos: number; played: number; points: number; won: number; drawn: number; lost: number; gf: number; ga: number; gd: number }
    >();
    const rawTable = worldMeta
      ? [...(career.worldStandings?.[compId as WorldLeagueId] ?? [])]
      : isAsiaLegacy
      ? [...(career.asianStandings?.[compId as AsianLeagueId] ?? [])]
      : Object.values(career.standings).filter((r) => leagueClubIds.has(r.clubId));

    rawTable
      .sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf)
      .forEach((row, idx) => {
        rankMap.set(row.clubId, {
          pos: idx + 1,
          played: Math.max(1, row.played),
          points: row.points,
          won: row.won,
          drawn: row.drawn,
          lost: row.lost,
          gf: row.gf,
          ga: row.ga,
          gd: row.gf - row.ga,
        });
      });

    const allLeaguePlayers = Object.values(career.players).filter(
      (p) => p.clubId && leagueClubIds.has(p.clubId) && !p.isAcademy,
    );
    const activeCandidates = allLeaguePlayers.filter((p) => p.seasonStats.apps >= 3);
    const candidates = activeCandidates.length > 0 ? activeCandidates : allLeaguePlayers;
    if (candidates.length === 0) continue;

    // 1. POTY Composite Score
    const potyRanked = candidates
      .map((p) => {
        const avg =
          p.seasonStats.ratingCount > 0
            ? p.seasonStats.ratingSum / p.seasonStats.ratingCount
            : 6.5 + (p.ca - 60) * 0.025;
        const clubPos = rankMap.get(p.clubId!)?.pos ?? 8;
        const teamBonus = Math.max(0, (10 - clubPos) * 1.1);
        const posContrib =
          p.position === 'GK' || p.position === 'CB'
            ? p.seasonStats.cleanSheets * 2.1 + p.seasonStats.goals * 2.5 + p.seasonStats.assists * 1.8
            : p.seasonStats.goals * 2.4 + p.seasonStats.assists * 1.9 + p.seasonStats.cleanSheets * 0.4;
        const awardBonus = (p.seasonStats.motmCount ?? 0) * 3.2 + (p.seasonStats.potwCount ?? 0) * 4.5;
        const score = Number((avg * 14 + posContrib + awardBonus + teamBonus + p.ca * 0.15).toFixed(2));
        return { p, avg, score };
      })
      .sort((a, b) => b.score - a.score);

    const potyNominees: AwardNomineeEntry[] = potyRanked.slice(0, 3).map(({ p, avg, score }) => {
      const c = career.clubs[p.clubId!];
      const motms = p.seasonStats.motmCount ?? 0;
      return {
        entityId: p.id,
        name: p.name,
        clubId: c?.id ?? '',
        clubName: c?.name ?? '',
        position: p.position,
        score,
        avgRating: Number(avg.toFixed(2)),
        goals: p.seasonStats.goals,
        assists: p.seasonStats.assists,
        motmCount: motms,
        cleanSheets: p.seasonStats.cleanSheets,
        statSummaryId: `${p.seasonStats.apps} laga · Rating ${avg.toFixed(2)} · ${p.seasonStats.goals}G ${p.seasonStats.assists}A · ${motms} MOTM`,
        statSummaryEn: `${p.seasonStats.apps} apps · ${avg.toFixed(2)} avg · ${p.seasonStats.goals}G ${p.seasonStats.assists}A · ${motms} MOTM`,
      };
    });

    // 2. Young Player / Rookie / Best Under-23 (age <= 23)
    const youngRanked = potyRanked.filter(({ p }) => p.age <= 23);
    const youngTop = youngRanked[0];
    const youngPlayerEntry: AwardNomineeEntry | undefined = youngTop
      ? {
          entityId: youngTop.p.id,
          name: youngTop.p.name,
          clubId: youngTop.p.clubId!,
          clubName: career.clubs[youngTop.p.clubId!]?.name ?? '',
          position: youngTop.p.position,
          score: youngTop.score,
          avgRating: Number(youngTop.avg.toFixed(2)),
          goals: youngTop.p.seasonStats.goals,
          assists: youngTop.p.seasonStats.assists,
          statSummaryId: `Usia ${youngTop.p.age} · Rating ${youngTop.avg.toFixed(2)} · ${youngTop.p.seasonStats.goals}G ${youngTop.p.seasonStats.assists}A`,
          statSummaryEn: `Age ${youngTop.p.age} · ${youngTop.avg.toFixed(2)} avg · ${youngTop.p.seasonStats.goals}G ${youngTop.p.seasonStats.assists}A`,
        }
      : undefined;

    // 3. Top Scorer (Golden Boot / Pichichi / Capocannoniere / Torjagerkanone)
    const topScorerP = [...candidates].sort(
      (a, b) =>
        b.seasonStats.goals - a.seasonStats.goals ||
        b.seasonStats.assists - a.seasonStats.assists ||
        b.ca - a.ca,
    )[0];
    const topAssistP = [...candidates].sort(
      (a, b) =>
        b.seasonStats.assists - a.seasonStats.assists ||
        b.seasonStats.goals - a.seasonStats.goals ||
        b.ca - a.ca,
    )[0];

    const goldenBoot: AwardNomineeEntry = {
      entityId: topScorerP.id,
      name: topScorerP.name,
      clubId: topScorerP.clubId!,
      clubName: career.clubs[topScorerP.clubId!]?.name ?? '',
      position: topScorerP.position,
      score: topScorerP.seasonStats.goals,
      goals: topScorerP.seasonStats.goals,
      assists: topScorerP.seasonStats.assists,
      statSummaryId: `${topScorerP.seasonStats.goals} Gol (${topScorerP.seasonStats.apps} laga)`,
      statSummaryEn: `${topScorerP.seasonStats.goals} Goals (${topScorerP.seasonStats.apps} apps)`,
    };

    // 4. Golden Glove / Zamora Trophy (Spain: lowest goals-conceded ratio; Others: most clean sheets)
    const gkCandidates = candidates.filter((p) => p.position === 'GK');
    let goldenGloveEntry: AwardNomineeEntry | undefined;
    let goldenGlovePlayer: Player | undefined;
    if (gkCandidates.length > 0) {
      if (titles.gloveMode === 'CONCEDED_RATIO') {
        const zamoraRanked = gkCandidates
          .map((gk) => {
            const st = rankMap.get(gk.clubId!);
            const apps = Math.max(1, gk.seasonStats.apps || st?.played || 1);
            const avg = gk.seasonStats.ratingCount > 0 ? gk.seasonStats.ratingSum / gk.seasonStats.ratingCount : 6.7;
            const teamGaPerMatch = st ? st.ga / st.played : 1.15;
            const ratio = Number(Math.max(0.35, teamGaPerMatch - (gk.seasonStats.cleanSheets / (apps * 8))).toFixed(2));
            return { gk, ratio, avg };
          })
          .sort((a, b) => a.ratio - b.ratio || b.gk.seasonStats.cleanSheets - a.gk.seasonStats.cleanSheets || b.avg - a.avg);
        const z = zamoraRanked[0];
        goldenGlovePlayer = z.gk;
        goldenGloveEntry = {
          entityId: z.gk.id,
          name: z.gk.name,
          clubId: z.gk.clubId!,
          clubName: career.clubs[z.gk.clubId!]?.name ?? '',
          position: 'GK',
          score: Number((3 - z.ratio).toFixed(2)),
          avgRating: Number(z.avg.toFixed(2)),
          cleanSheets: z.gk.seasonStats.cleanSheets,
          statSummaryId: `Rasio ${z.ratio.toFixed(2)} gol/laga · ${z.gk.seasonStats.cleanSheets} Clean Sheet`,
          statSummaryEn: `${z.ratio.toFixed(2)} GA/game ratio · ${z.gk.seasonStats.cleanSheets} Clean Sheets`,
        };
      } else {
        const gloveRanked = [...gkCandidates].sort((a, b) => {
          const avgA = a.seasonStats.ratingCount > 0 ? a.seasonStats.ratingSum / a.seasonStats.ratingCount : 6.7;
          const avgB = b.seasonStats.ratingCount > 0 ? b.seasonStats.ratingSum / b.seasonStats.ratingCount : 6.7;
          return b.seasonStats.cleanSheets - a.seasonStats.cleanSheets || avgB - avgA || b.ca - a.ca;
        });
        const g = gloveRanked[0];
        const avgG = g.seasonStats.ratingCount > 0 ? g.seasonStats.ratingSum / g.seasonStats.ratingCount : 6.8;
        goldenGlovePlayer = g;
        goldenGloveEntry = {
          entityId: g.id,
          name: g.name,
          clubId: g.clubId!,
          clubName: career.clubs[g.clubId!]?.name ?? '',
          position: 'GK',
          score: g.seasonStats.cleanSheets,
          avgRating: Number(avgG.toFixed(2)),
          cleanSheets: g.seasonStats.cleanSheets,
          statSummaryId: `${g.seasonStats.cleanSheets} Clean Sheet · Rating ${avgG.toFixed(2)}`,
          statSummaryEn: `${g.seasonStats.cleanSheets} Clean Sheets · ${avgG.toFixed(2)} avg`,
        };
      }
    }

    const playmaker: AwardNomineeEntry | undefined = topAssistP
      ? {
          entityId: topAssistP.id,
          name: topAssistP.name,
          clubId: topAssistP.clubId!,
          clubName: career.clubs[topAssistP.clubId!]?.name ?? '',
          position: topAssistP.position,
          score: topAssistP.seasonStats.assists,
          goals: topAssistP.seasonStats.goals,
          assists: topAssistP.seasonStats.assists,
          statSummaryId: `${topAssistP.seasonStats.assists} Assist (${topAssistP.seasonStats.apps} laga)`,
          statSummaryEn: `${topAssistP.seasonStats.assists} Assists (${topAssistP.seasonStats.apps} apps)`,
        }
      : undefined;

    // 5. Manager of the Season (Premier League Manager / Miguel Munoz / Panchina d'Oro / UNFP / Liga 1 Best Coach)
    const mgrBestClub = [...leagueClubs]
      .map((c) => {
        const st = rankMap.get(c.id);
        const pts = st?.points ?? 0;
        const pos = st?.pos ?? 12;
        const score = pts * 2 + (pos === 1 ? 18 : pos === 2 ? 9 : 0) + Math.max(0, (70 - c.reputation) * 0.25);
        return { club: c, st, score };
      })
      .sort((a, b) => b.score - a.score)[0];

    if (!mgrBestClub) continue;

    const mgrEntry: AwardNomineeEntry = {
      entityId: mgrBestClub.club.id,
      name: getClubCoachName(career, mgrBestClub.club.id),
      clubId: mgrBestClub.club.id,
      clubName: mgrBestClub.club.name,
      score: Number(mgrBestClub.score.toFixed(1)),
      wins: mgrBestClub.st?.won ?? 0,
      draws: mgrBestClub.st?.drawn ?? 0,
      losses: mgrBestClub.st?.lost ?? 0,
      points: mgrBestClub.st?.points ?? 0,
      statSummaryId: `Peringkat #${mgrBestClub.st?.pos ?? 1} · ${mgrBestClub.st?.points ?? 0} poin (${mgrBestClub.st?.won ?? 0}M ${mgrBestClub.st?.drawn ?? 0}S ${mgrBestClub.st?.lost ?? 0}K)`,
      statSummaryEn: `Rank #${mgrBestClub.st?.pos ?? 1} · ${mgrBestClub.st?.points ?? 0} pts (${mgrBestClub.st?.won ?? 0}W ${mgrBestClub.st?.drawn ?? 0}D ${mgrBestClub.st?.lost ?? 0}L)`,
    };

    const poty = potyNominees[0];
    const userWonManager = mgrEntry.clubId === career.userClubId;
    const userWonPoty = poty.clubId === career.userClubId;
    const isUserLeague =
      compId === userComp ||
      (userClub?.worldLeagueId && compId === userClub.worldLeagueId) ||
      (!career.isGlobalWorld && compId === userClub?.tier);

    // Apply gameplay impacts & record official authentic honors on players
    const potyPlayer = career.players[poty.entityId];
    if (potyPlayer) {
      potyPlayer.morale = Math.min(100, potyPlayer.morale + 10);
      potyPlayer.managerTrust = Math.min(100, (potyPlayer.managerTrust ?? 70) + 6);
      bumpMarketValue(potyPlayer, 0.12);
      pushPlayerHonor(potyPlayer, {
        id: `${awardId}_poty`,
        kind: 'POTY',
        competitionId: compId,
        season: completedSeason,
        periodLabelId: `Musim ${completedSeason}`,
        periodLabelEn: `Season ${completedSeason}`,
        date,
        clubId: poty.clubId,
        clubName: poty.clubName,
        statSummaryId: poty.statSummaryId,
        statSummaryEn: poty.statSummaryEn,
        customTitleId: titles.potyId,
        customTitleEn: titles.potyEn,
      });
    }

    if (youngTop && youngPlayerEntry) {
      youngTop.p.morale = Math.min(100, youngTop.p.morale + 8);
      bumpMarketValue(youngTop.p, 0.08);
      pushPlayerHonor(youngTop.p, {
        id: `${awardId}_young`,
        kind: 'YOUNG_PLAYER',
        competitionId: compId,
        season: completedSeason,
        periodLabelId: `Musim ${completedSeason}`,
        periodLabelEn: `Season ${completedSeason}`,
        date,
        clubId: youngPlayerEntry.clubId,
        clubName: youngPlayerEntry.clubName,
        statSummaryId: youngPlayerEntry.statSummaryId,
        statSummaryEn: youngPlayerEntry.statSummaryEn,
        customTitleId: titles.youngId,
        customTitleEn: titles.youngEn,
      });
    }

    if (topScorerP && topScorerP.seasonStats.goals > 0) {
      bumpMarketValue(topScorerP, 0.06);
      pushPlayerHonor(topScorerP, {
        id: `${awardId}_boot`,
        kind: 'GOLDEN_BOOT',
        competitionId: compId,
        season: completedSeason,
        periodLabelId: `Musim ${completedSeason}`,
        periodLabelEn: `Season ${completedSeason}`,
        date,
        clubId: goldenBoot.clubId,
        clubName: goldenBoot.clubName,
        statSummaryId: goldenBoot.statSummaryId,
        statSummaryEn: goldenBoot.statSummaryEn,
        customTitleId: titles.bootId,
        customTitleEn: titles.bootEn,
      });
    }

    if (goldenGlovePlayer && goldenGloveEntry) {
      bumpMarketValue(goldenGlovePlayer, 0.05);
      pushPlayerHonor(goldenGlovePlayer, {
        id: `${awardId}_glove`,
        kind: 'GOLDEN_GLOVE',
        competitionId: compId,
        season: completedSeason,
        periodLabelId: `Musim ${completedSeason}`,
        periodLabelEn: `Season ${completedSeason}`,
        date,
        clubId: goldenGloveEntry.clubId,
        clubName: goldenGloveEntry.clubName,
        statSummaryId: goldenGloveEntry.statSummaryId,
        statSummaryEn: goldenGloveEntry.statSummaryEn,
        customTitleId: titles.gloveId,
        customTitleEn: titles.gloveEn,
      });
    }

    if (userWonManager && userClub) {
      userClub.boardConfidence = Math.min(100, userClub.boardConfidence + 10);
      recordManagerTrophy(
        career,
        completedSeason,
        date,
        `${titles.managerId} (${getCompetitionLabel(compId, 'id', false, career)})`,
        `${titles.managerEn} (${getCompetitionLabel(compId, 'en', false, career)})`,
        6,
      );
    }

    const seasonEntry: SeasonAwardEntry = {
      id: awardId,
      competitionId: compId,
      season: completedSeason,
      date,
      poty,
      potyNominees,
      youngPlayer: youngPlayerEntry,
      goldenBoot,
      goldenGlove: goldenGloveEntry,
      playmaker,
      managerOfTheSeason: mgrEntry,
      userWonManager,
      titleLabels: {
        potyId: titles.potyId,
        potyEn: titles.potyEn,
        youngId: titles.youngId,
        youngEn: titles.youngEn,
        bootId: titles.bootId,
        bootEn: titles.bootEn,
        gloveId: titles.gloveId,
        gloveEn: titles.gloveEn,
        managerId: titles.managerId,
        managerEn: titles.managerEn,
      },
    };

    awards.seasonAwards = [seasonEntry, ...awards.seasonAwards].slice(0, 120);
    created.push(seasonEntry);

    if (isUserLeague || userWonManager || userWonPoty) {
      const compIdLabel = getCompetitionLabel(compId, 'id', false, career);
      const compEnLabel = getCompetitionLabel(compId, 'en', false, career);
      const startYr = 2025 + completedSeason;
      const seasonLabel = `${startYr}/${String(startYr + 1).slice(-2)}`;

      const categories: InboxAwardCategoryBlock[] = [
        {
          id: `${awardId}_poty`,
          titleId: titles.potyId,
          titleEn: titles.potyEn,
          top3: toTop3Entries(potyNominees, career.userClubId, true),
        },
        ...(youngPlayerEntry
          ? [
              {
                id: `${awardId}_young`,
                titleId: titles.youngId,
                titleEn: titles.youngEn,
                top3: toTop3Entries([youngPlayerEntry], career.userClubId, true),
              },
            ]
          : []),
        {
          id: `${awardId}_boot`,
          titleId: titles.bootId,
          titleEn: titles.bootEn,
          top3: toTop3Entries([goldenBoot], career.userClubId, true),
        },
        ...(goldenGloveEntry
          ? [
              {
                id: `${awardId}_glove`,
                titleId: titles.gloveId,
                titleEn: titles.gloveEn,
                top3: toTop3Entries([goldenGloveEntry], career.userClubId, true),
              },
            ]
          : []),
        {
          id: `${awardId}_mgr`,
          titleId: titles.managerId,
          titleEn: titles.managerEn,
          top3: toTop3Entries([mgrEntry], career.userClubId, false),
        },
      ];

      career.inbox.unshift({
        id: `msg_${awardId}`,
        date,
        read: false,
        category: 'Board',
        kind: 'AWARD_SUMMARY',
        senderName: `${compEnLabel} Awards`,
        senderRoleId: 'Penghargaan Akhir Musim',
        senderRoleEn: 'End-of-Season Honours',
        titleId: `Penghargaan Musim ${seasonLabel} — ${compIdLabel}`,
        titleEn: `Season ${seasonLabel} Awards — ${compEnLabel}`,
        bodyId: `${titles.potyId}: ${poty.name} (${poty.clubName}). ${titles.bootId}: ${goldenBoot.name} (${goldenBoot.statSummaryId}).${goldenGloveEntry ? ` ${titles.gloveId}: ${goldenGloveEntry.name}.` : ''} ${titles.managerId}: ${mgrEntry.name} (${mgrEntry.clubName}).`,
        bodyEn: `${titles.potyEn}: ${poty.name} (${poty.clubName}). ${titles.bootEn}: ${goldenBoot.name} (${goldenBoot.statSummaryEn}).${goldenGloveEntry ? ` ${titles.gloveEn}: ${goldenGloveEntry.name}.` : ''} ${titles.managerEn}: ${mgrEntry.name} (${mgrEntry.clubName}).`,
        awardSummary: {
          season: completedSeason,
          seasonLabel,
          canStartNextSeason: Boolean(isUserLeague),
          categories,
        },
      });
      career.socialMedia = generateAwardSocialPosts(career, {
        kind: 'POTY',
        competitionLabelId: compIdLabel,
        competitionLabelEn: compEnLabel,
        winnerName: poty.name,
        winnerClubId: poty.clubId,
        winnerPlayerId: poty.entityId,
        periodLabelId: `Musim ${completedSeason}`,
        periodLabelEn: `Season ${completedSeason}`,
        statSummaryId: poty.statSummaryId,
        statSummaryEn: poty.statSummaryEn,
        isUserWinner: userWonPoty,
      });
    }
  }

  // Finalize Global & Confederation End-of-Season Honours (Ballon d'Or, Kopa, Yashin, Cruyff, FIFA The Best, Puskas, UEFA/AFC/CONMEBOL)
  finalizeGlobalSeasonHonors(career, completedSeason, date);

  return created;
}

/**
 * Crowns Global & Confederation Annual Awards (lightweight FM style):
 * Ballon d'Or, Kopa Trophy (U-21), Yashin Trophy (Best GK), Johan Cruyff Trophy (Best Coach),
 * FIFA The Best, FIFA Puskas Award, Team of the Season, and UEFA / AFC / CONMEBOL Best Player & Coach.
 * Persists won honors on Player profiles + Manager Profile & delivers a clean Inbox Award card.
 */
export function finalizeGlobalSeasonHonors(
  career: CareerState,
  completedSeason: number,
  date: string,
): GlobalSeasonHonorsEntry | null {
  const awards = ensureAwardsState(career);
  const honorId = `global_honors_s${completedSeason}`;
  if ((awards.globalSeasonHonors ?? []).some((g) => g.id === honorId)) {
    return awards.globalSeasonHonors?.find((g) => g.id === honorId) ?? null;
  }

  const userClub = career.clubs[career.userClubId];
  const userComp = getUserPrimaryCompetitionId(career);
  const startYr = 2025 + completedSeason;
  const seasonLabel = `${startYr}/${String(startYr + 1).slice(-2)}`;

  const allSeniorPlayers = Object.values(career.players).filter(
    (p) => Boolean(p.clubId && career.clubs[p.clubId]) && !p.isAcademy,
  );
  if (allSeniorPlayers.length === 0) return null;

  const toPlayerNominee = (p: Player, score: number, noteId?: string, noteEn?: string): AwardNomineeEntry => {
    const club = career.clubs[p.clubId!];
    const avg =
      p.seasonStats.ratingCount > 0
        ? p.seasonStats.ratingSum / p.seasonStats.ratingCount
        : 6.7 + (p.ca - 65) * 0.03;
    return {
      entityId: p.id,
      name: p.name,
      clubId: club?.id ?? '',
      clubName: club?.name ?? '',
      position: p.position,
      score: Number(score.toFixed(1)),
      avgRating: Number(avg.toFixed(2)),
      goals: p.seasonStats.goals,
      assists: p.seasonStats.assists,
      motmCount: p.seasonStats.motmCount ?? 0,
      cleanSheets: p.seasonStats.cleanSheets,
      statSummaryId:
        noteId ??
        `${p.position} · Rating ${avg.toFixed(2)} · ${p.seasonStats.goals}G ${p.seasonStats.assists}A`,
      statSummaryEn:
        noteEn ??
        `${p.position} · ${avg.toFixed(2)} avg · ${p.seasonStats.goals}G ${p.seasonStats.assists}A`,
    };
  };

  const scoreGlobalPlayer = (p: Player) => {
    const avg =
      p.seasonStats.ratingCount > 0
        ? p.seasonStats.ratingSum / p.seasonStats.ratingCount
        : 6.6 + (p.ca - 60) * 0.025;
    const clubRep = career.clubs[p.clubId!]?.reputation ?? 60;
    return (
      p.ca * 0.9 +
      avg * 14 +
      p.seasonStats.goals * 2.2 +
      p.seasonStats.assists * 1.7 +
      (p.seasonStats.motmCount ?? 0) * 3 +
      clubRep * 0.35
    );
  };

  // 1. Ballon d'Or Top 3
  const ballonDorTop3 = [...allSeniorPlayers]
    .map((p) => ({ p, score: scoreGlobalPlayer(p) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ p, score }) => toPlayerNominee(p, score));

  // 2. FIFA The Best Top 3
  const fifaTheBestTop3 = [...allSeniorPlayers]
    .map((p) => {
      const avg =
        p.seasonStats.ratingCount > 0
          ? p.seasonStats.ratingSum / p.seasonStats.ratingCount
          : 6.6 + (p.ca - 60) * 0.024;
      const st = career.standings[p.clubId!];
      const ptsBonus = (st?.points ?? 45) * 0.28;
      const score =
        avg * 16 +
        p.seasonStats.goals * 2.5 +
        p.seasonStats.assists * 2.1 +
        (p.seasonStats.motmCount ?? 0) * 3.5 +
        p.ca * 0.65 +
        ptsBonus;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ p, score }) => toPlayerNominee(p, score));

  // 3. Yashin Trophy Top 3 (Best Goalkeepers)
  const yashinTrophyTop3 = allSeniorPlayers
    .filter((p) => p.position === 'GK')
    .map((p) => {
      const avg =
        p.seasonStats.ratingCount > 0
          ? p.seasonStats.ratingSum / p.seasonStats.ratingCount
          : 6.65 + (p.ca - 60) * 0.025;
      const score = p.ca * 0.85 + avg * 14 + p.seasonStats.cleanSheets * 3.6 + (p.seasonStats.motmCount ?? 0) * 4;
      return { p, score, cs: p.seasonStats.cleanSheets, avg };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ p, score, cs, avg }) =>
      toPlayerNominee(
        p,
        score,
        `GK · ${cs} Clean Sheet · Rating ${avg.toFixed(2)}`,
        `GK · ${cs} Clean Sheets · ${avg.toFixed(2)} avg`,
      ),
    );

  // 4. Kopa Trophy Top 3 (Best U-21 Players)
  const goldenBoyTop3 = allSeniorPlayers
    .filter((p) => p.age <= 21)
    .map((p) => {
      const avg =
        p.seasonStats.ratingCount > 0
          ? p.seasonStats.ratingSum / p.seasonStats.ratingCount
          : 6.5 + (p.ca - 55) * 0.03;
      const score =
        p.ca * 0.85 +
        p.dynamicPa * 0.35 +
        avg * 13 +
        p.seasonStats.goals * 2.4 +
        p.seasonStats.assists * 2.0 +
        (p.seasonStats.motmCount ?? 0) * 3;
      return { p, score, avg };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ p, score, avg }) =>
      toPlayerNominee(
        p,
        score,
        `${p.age} thn · ${p.position} · Rating ${avg.toFixed(2)} · ${p.seasonStats.goals}G ${p.seasonStats.assists}A`,
        `Age ${p.age} · ${p.position} · ${avg.toFixed(2)} avg · ${p.seasonStats.goals}G ${p.seasonStats.assists}A`,
      ),
    );

  // 5. FIFA Puskas Award (Lowest-xG long-range goal of the season)
  let puskasAward: PuskasGoalCandidate | undefined =
    awards.seasonBestGoal && awards.seasonBestGoal.season === completedSeason
      ? awards.seasonBestGoal
      : undefined;
  if (!puskasAward) {
    const fallbackShooter = [...allSeniorPlayers]
      .filter((p) => p.position !== 'GK')
      .sort(
        (a, b) =>
          (b.attributes?.longShots ?? 10) * 2 +
          b.seasonStats.goals * 1.5 -
          ((a.attributes?.longShots ?? 10) * 2 + a.seasonStats.goals * 1.5),
      )[0];
    if (fallbackShooter && fallbackShooter.clubId) {
      const c = career.clubs[fallbackShooter.clubId];
      const seed = hashString(`puskas_${completedSeason}_${fallbackShooter.id}`);
      puskasAward = {
        playerId: fallbackShooter.id,
        playerName: fallbackShooter.name,
        clubId: c?.id ?? '',
        clubName: c?.name ?? '',
        opponentName: 'League Rival',
        minute: 18 + (seed % 70),
        xG: Number((0.03 + (seed % 35) / 1000).toFixed(3)),
        distanceYards: 27 + (seed % 10),
        date,
        season: completedSeason,
      };
    }
  }

  // 6. Confederation Best Players (UEFA / AFC / CONMEBOL)
  const buildConfedPlayers = (confed: 'EUROPE' | 'ASIA' | 'SOUTH_AMERICA') =>
    allSeniorPlayers
      .filter((p) => career.clubs[p.clubId!]?.confederation === confed)
      .map((p) => ({ p, score: scoreGlobalPlayer(p) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ p, score }) => toPlayerNominee(p, score));

  const uefaBestPlayerTop3 = buildConfedPlayers('EUROPE');
  const afcBestPlayerTop3 = buildConfedPlayers('ASIA');
  const conmebolBestPlayerTop3 = buildConfedPlayers('SOUTH_AMERICA');

  // 7. Team of the Season (User's league Best XI)
  const userLeagueClubIds = new Set(
    Object.values(career.clubs)
      .filter((c) =>
        career.isGlobalWorld && userClub?.worldLeagueId
          ? c.worldLeagueId === userClub.worldLeagueId
          : c.tier === userClub?.tier && c.group === userClub?.group && c.region === userClub?.region,
      )
      .map((c) => c.id),
  );
  const totsPool = allSeniorPlayers.filter((p) => p.clubId && userLeagueClubIds.has(p.clubId));
  const scoreForTots = (p: Player) => {
    const avg = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.6;
    return (
      avg * 14 +
      p.seasonStats.goals * 2 +
      p.seasonStats.assists * 1.6 +
      p.seasonStats.cleanSheets * 1.2 +
      (p.seasonStats.motmCount ?? 0) * 2.5
    );
  };
  const pickPos = (positions: Position[], count: number, used: Set<string>) =>
    totsPool
      .filter((p) => positions.includes(p.position) && !used.has(p.id))
      .sort((a, b) => scoreForTots(b) - scoreForTots(a))
      .slice(0, count)
      .map((p) => {
        used.add(p.id);
        const avg = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 7.0;
        return {
          position: p.position,
          playerId: p.id,
          name: p.name,
          clubId: p.clubId!,
          clubName: career.clubs[p.clubId!]?.name ?? '',
          avgRating: Number(avg.toFixed(2)),
        };
      });

  const usedTots = new Set<string>();
  const teamOfTheSeason = [
    ...pickPos(['GK'], 1, usedTots),
    ...pickPos(['LB', 'CB', 'RB'], 4, usedTots),
    ...pickPos(['DM', 'CM', 'AM'], 3, usedTots),
    ...pickPos(['LW', 'RW', 'ST'], 3, usedTots),
  ];

  // 8. Confederation Coaches (UEFA / AFC / CONMEBOL) & Johan Cruyff Trophy (World Best Coach)
  const allClubs = Object.values(career.clubs);
  const rankClubManager = (c: Club): AwardNomineeEntry => {
    const st = career.standings[c.id];
    const played = Math.max(1, st?.played ?? 30);
    const won = st?.won ?? Math.round(played * (c.reputation / 120));
    const drawn = st?.drawn ?? Math.round(played * 0.22);
    const lost = st?.lost ?? Math.max(0, played - won - drawn);
    const points = st?.points ?? won * 3 + drawn;
    const ppg = points / played;
    const cupWinBonus = Object.values(career.cups ?? {}).some((cup) => cup?.championClubId === c.id) ? 18 : 0;
    const score = Number(
      (ppg * 36 + c.reputation * 0.35 + cupWinBonus + ((st?.gf ?? 40) - (st?.ga ?? 30)) * 0.35).toFixed(1),
    );
    return {
      entityId: c.id,
      name: getClubCoachName(career, c.id),
      clubId: c.id,
      clubName: c.name,
      score,
      wins: won,
      draws: drawn,
      losses: lost,
      points,
      statSummaryId: `${points} poin · ${won}M-${drawn}S-${lost}K${cupWinBonus > 0 ? ' · Juara Piala' : ''}`,
      statSummaryEn: `${points} pts · ${won}W-${drawn}D-${lost}L${cupWinBonus > 0 ? ' · Cup Winner' : ''}`,
    };
  };

  const buildConfedCoaches = (confed: 'EUROPE' | 'ASIA' | 'SOUTH_AMERICA') =>
    allClubs
      .filter((c) => c.confederation === confed)
      .map(rankClubManager)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

  const uefaBestCoachTop3 = buildConfedCoaches('EUROPE');
  const afcBestCoachTop3 = buildConfedCoaches('ASIA');
  const conmebolBestCoachTop3 = buildConfedCoaches('SOUTH_AMERICA');

  const userConfed = userClub?.confederation;
  const continentalCoachTop3 = allClubs
    .filter((c) => (userConfed ? c.confederation === userConfed : true))
    .map(rankClubManager)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const johanCruyffTrophyTop3 = allClubs
    .map(rankClubManager)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  // Persist won trophies directly to Player Honours tabs
  const recordSinglePlayerAward = (
    winner: AwardNomineeEntry | undefined,
    kind: PlayerAwardRecord['kind'],
    suffix: string,
    customTitleId?: string,
    customTitleEn?: string,
  ) => {
    if (!winner) return;
    const p = career.players[winner.entityId];
    if (!p) return;
    p.morale = Math.min(100, p.morale + 10);
    bumpMarketValue(p, 0.12);
    pushPlayerHonor(p, {
      id: `${honorId}_${suffix}`,
      kind,
      competitionId: userComp,
      season: completedSeason,
      periodLabelId: `Musim ${seasonLabel}`,
      periodLabelEn: `Season ${seasonLabel}`,
      date,
      clubId: winner.clubId,
      clubName: winner.clubName,
      statSummaryId: winner.statSummaryId,
      statSummaryEn: winner.statSummaryEn,
      customTitleId,
      customTitleEn,
    });
  };

  recordSinglePlayerAward(ballonDorTop3[0], 'BALLON_DOR', 'ballon', "Ballon d'Or", "Ballon d'Or");
  recordSinglePlayerAward(fifaTheBestTop3[0], 'FIFA_THE_BEST', 'fifabest', 'FIFA The Best', 'FIFA The Best');
  recordSinglePlayerAward(yashinTrophyTop3[0], 'YASHIN_TROPHY', 'yashin', 'Yashin Trophy', 'Yashin Trophy');
  recordSinglePlayerAward(goldenBoyTop3[0], 'GOLDEN_BOY', 'kopa', 'Kopa Trophy (U-21)', 'Kopa Trophy (U-21)');
  recordSinglePlayerAward(uefaBestPlayerTop3[0], 'UEFA_BEST_PLAYER', 'uefa_best', 'UEFA Best Player', 'UEFA Best Player');
  recordSinglePlayerAward(afcBestPlayerTop3[0], 'AFC_BEST_PLAYER', 'afc_best', 'AFC Best Player', 'AFC Best Player');
  recordSinglePlayerAward(
    conmebolBestPlayerTop3[0],
    'CONMEBOL_BEST_PLAYER',
    'conmebol_best',
    'CONMEBOL Best Player',
    'CONMEBOL Best Player',
  );

  if (puskasAward && career.players[puskasAward.playerId]) {
    const pp = career.players[puskasAward.playerId];
    pp.morale = Math.min(100, pp.morale + 8);
    bumpMarketValue(pp, 0.07);
    pushPlayerHonor(pp, {
      id: `${honorId}_puskas`,
      kind: 'PUSKAS_AWARD',
      competitionId: userComp,
      season: completedSeason,
      periodLabelId: `Musim ${seasonLabel}`,
      periodLabelEn: `Season ${seasonLabel}`,
      date,
      clubId: puskasAward.clubId,
      clubName: puskasAward.clubName,
      statSummaryId: `${puskasAward.distanceYards} yard (xG ${puskasAward.xG.toFixed(2)}) vs ${puskasAward.opponentName}`,
      statSummaryEn: `${puskasAward.distanceYards} yds (${puskasAward.xG.toFixed(2)} xG) vs ${puskasAward.opponentName}`,
      customTitleId: 'FIFA Puskás Award',
      customTitleEn: 'FIFA Puskás Award',
    });
  }

  teamOfTheSeason.forEach((slot) => {
    const p = career.players[slot.playerId];
    if (!p) return;
    pushPlayerHonor(p, {
      id: `${honorId}_tots_${p.id}`,
      kind: 'TEAM_OF_THE_SEASON',
      competitionId: userComp,
      season: completedSeason,
      periodLabelId: `Musim ${seasonLabel}`,
      periodLabelEn: `Season ${seasonLabel}`,
      date,
      clubId: slot.clubId,
      clubName: slot.clubName,
      statSummaryId: `Best XI (${slot.position}) · Rating ${slot.avgRating.toFixed(2)}`,
      statSummaryEn: `Best XI (${slot.position}) · ${slot.avgRating.toFixed(2)} avg`,
    });
  });

  // Record Manager honours if user wins
  if (uefaBestCoachTop3[0]?.clubId === career.userClubId) {
    recordManagerTrophy(career, completedSeason, date, 'UEFA Best Coach', 'UEFA Best Coach', 7);
  } else if (afcBestCoachTop3[0]?.clubId === career.userClubId) {
    recordManagerTrophy(career, completedSeason, date, 'AFC Best Coach', 'AFC Best Coach', 7);
  } else if (conmebolBestCoachTop3[0]?.clubId === career.userClubId) {
    recordManagerTrophy(career, completedSeason, date, 'CONMEBOL Best Coach', 'CONMEBOL Best Coach', 7);
  } else if (continentalCoachTop3[0]?.clubId === career.userClubId) {
    recordManagerTrophy(
      career,
      completedSeason,
      date,
      'Pelatih Kontinental Terbaik Tahun Ini',
      'Continental Coach of the Year',
      7,
    );
  }
  if (johanCruyffTrophyTop3[0]?.clubId === career.userClubId) {
    recordManagerTrophy(
      career,
      completedSeason,
      date,
      'Johan Cruyff Trophy (Best Coach)',
      'Johan Cruyff Trophy (Best Coach)',
      9,
    );
  }

  const entry: GlobalSeasonHonorsEntry = {
    id: honorId,
    season: completedSeason,
    date,
    ballonDorTop3,
    fifaTheBestTop3,
    yashinTrophyTop3,
    goldenBoyTop3,
    continentalCoachTop3,
    johanCruyffTrophyTop3,
    puskasAward,
    uefaBestPlayerTop3: uefaBestPlayerTop3.length > 0 ? uefaBestPlayerTop3 : undefined,
    afcBestPlayerTop3: afcBestPlayerTop3.length > 0 ? afcBestPlayerTop3 : undefined,
    conmebolBestPlayerTop3: conmebolBestPlayerTop3.length > 0 ? conmebolBestPlayerTop3 : undefined,
    uefaBestCoachTop3: uefaBestCoachTop3.length > 0 ? uefaBestCoachTop3 : undefined,
    afcBestCoachTop3: afcBestCoachTop3.length > 0 ? afcBestCoachTop3 : undefined,
    conmebolBestCoachTop3: conmebolBestCoachTop3.length > 0 ? conmebolBestCoachTop3 : undefined,
    teamOfTheSeason,
  };

  awards.globalSeasonHonors = [entry, ...(awards.globalSeasonHonors ?? [])].slice(0, 30);

  // Deliver concise Inbox News Card with Global & Confederation winners
  const categories: InboxAwardCategoryBlock[] = [
    {
      id: `${honorId}_ballon`,
      titleId: "Ballon d'Or",
      titleEn: "Ballon d'Or",
      top3: toTop3Entries(ballonDorTop3, career.userClubId, true),
    },
    {
      id: `${honorId}_kopa`,
      titleId: 'Kopa Trophy (U-21)',
      titleEn: 'Kopa Trophy (U-21)',
      top3: toTop3Entries(goldenBoyTop3, career.userClubId, true),
    },
    {
      id: `${honorId}_yashin`,
      titleId: 'Yashin Trophy (Kiper Terbaik)',
      titleEn: 'Yashin Trophy (Best GK)',
      top3: toTop3Entries(yashinTrophyTop3, career.userClubId, true),
    },
    {
      id: `${honorId}_cruyff`,
      titleId: 'Johan Cruyff Trophy (Pelatih Terbaik)',
      titleEn: 'Johan Cruyff Trophy (Best Coach)',
      top3: toTop3Entries(johanCruyffTrophyTop3, career.userClubId, false),
    },
    {
      id: `${honorId}_fifa`,
      titleId: 'FIFA The Best',
      titleEn: 'FIFA The Best',
      top3: toTop3Entries(fifaTheBestTop3, career.userClubId, true),
    },
    ...(puskasAward
      ? [
          {
            id: `${honorId}_puskas`,
            titleId: 'FIFA Puskás Award (Gol Terbaik)',
            titleEn: 'FIFA Puskás Award (Best Goal)',
            top3: [
              {
                rank: 1 as const,
                name: puskasAward.playerName,
                clubName: puskasAward.clubName,
                playerId: puskasAward.playerId,
                clubId: puskasAward.clubId,
                statSummaryId: `${puskasAward.distanceYards} yard (xG ${puskasAward.xG.toFixed(2)}) vs ${puskasAward.opponentName}`,
                statSummaryEn: `${puskasAward.distanceYards} yds (${puskasAward.xG.toFixed(2)} xG) vs ${puskasAward.opponentName}`,
                isUserClub: puskasAward.clubId === career.userClubId,
              },
            ],
          },
        ]
      : []),
    ...(uefaBestPlayerTop3.length > 0
      ? [
          {
            id: `${honorId}_uefa`,
            titleId: 'UEFA Best Player',
            titleEn: 'UEFA Best Player',
            top3: toTop3Entries(uefaBestPlayerTop3, career.userClubId, true),
          },
        ]
      : []),
    ...(afcBestPlayerTop3.length > 0
      ? [
          {
            id: `${honorId}_afc`,
            titleId: 'AFC Best Player',
            titleEn: 'AFC Best Player',
            top3: toTop3Entries(afcBestPlayerTop3, career.userClubId, true),
          },
        ]
      : []),
    ...(conmebolBestPlayerTop3.length > 0
      ? [
          {
            id: `${honorId}_conmebol`,
            titleId: 'CONMEBOL Best Player',
            titleEn: 'CONMEBOL Best Player',
            top3: toTop3Entries(conmebolBestPlayerTop3, career.userClubId, true),
          },
        ]
      : []),
  ];

  career.inbox.unshift({
    id: `msg_${honorId}`,
    date,
    read: false,
    category: 'FIFA',
    kind: 'AWARD_SUMMARY',
    isTask: true,
    senderName: 'Global Football Honours',
    senderRoleId: 'Penghargaan Global & Konfederasi',
    senderRoleEn: 'Annual World & Confederation Awards',
    titleId: `Penghargaan Global ${seasonLabel}: Ballon d'Or, Kopa, Yashin, Puskás & Cruyff Trophy`,
    titleEn: `${seasonLabel} Global Honours: Ballon d'Or, Kopa, Yashin, Puskás & Cruyff Trophy`,
    bodyId: `Ballon d'Or: ${ballonDorTop3[0]?.name ?? '—'}. Kopa Trophy: ${goldenBoyTop3[0]?.name ?? '—'}. Yashin Trophy: ${yashinTrophyTop3[0]?.name ?? '—'}. Johan Cruyff Trophy: ${johanCruyffTrophyTop3[0]?.name ?? '—'}. FIFA The Best: ${fifaTheBestTop3[0]?.name ?? '—'}.${puskasAward ? ` FIFA Puskás Award: ${puskasAward.playerName} (${puskasAward.distanceYards}y, xG ${puskasAward.xG.toFixed(2)}).` : ''}`,
    bodyEn: `Ballon d'Or: ${ballonDorTop3[0]?.name ?? '—'}. Kopa Trophy: ${goldenBoyTop3[0]?.name ?? '—'}. Yashin Trophy: ${yashinTrophyTop3[0]?.name ?? '—'}. Johan Cruyff Trophy: ${johanCruyffTrophyTop3[0]?.name ?? '—'}. FIFA The Best: ${fifaTheBestTop3[0]?.name ?? '—'}.${puskasAward ? ` FIFA Puskás Award: ${puskasAward.playerName} (${puskasAward.distanceYards}y, ${puskasAward.xG.toFixed(2)} xG).` : ''}`,
    awardSummary: {
      season: completedSeason,
      seasonLabel,
      canStartNextSeason: true,
      categories,
      teamOfTheSeason: teamOfTheSeason.map((s) => ({
        position: s.position,
        playerId: s.playerId,
        name: s.name,
        clubName: s.clubName,
        avgRating: s.avgRating,
      })),
    },
  });

  const globalNews: NewsArticle = {
    id: `news_${honorId}`,
    date,
    category: 'LEAGUE_HEADLINE',
    importance: 'major',
    source: 'Global Touchline Wire',
    readMinutes: 2,
    tagLabelId: 'Penghargaan Global',
    tagLabelEn: 'Global Honours',
    titleId: `${ballonDorTop3[0]?.name ?? 'Bintang Dunia'} Raih Ballon d'Or ${seasonLabel}!`,
    titleEn: `${ballonDorTop3[0]?.name ?? 'World Star'} Wins the ${seasonLabel} Ballon d'Or!`,
    summaryId: `Ballon d'Or: ${ballonDorTop3[0]?.name ?? '—'}, Kopa Trophy: ${goldenBoyTop3[0]?.name ?? '—'}, Yashin Trophy: ${yashinTrophyTop3[0]?.name ?? '—'}, FIFA Puskás: ${puskasAward?.playerName ?? '—'}, Johan Cruyff Trophy: ${johanCruyffTrophyTop3[0]?.name ?? '—'}.`,
    summaryEn: `${ballonDorTop3[0]?.name ?? '—'} claimed the Ballon d'Or, ${goldenBoyTop3[0]?.name ?? '—'} won the Kopa Trophy, ${yashinTrophyTop3[0]?.name ?? '—'} took the Yashin Trophy, ${puskasAward?.playerName ?? '—'} won the FIFA Puskás Award, and ${johanCruyffTrophyTop3[0]?.name ?? '—'} lifted the Johan Cruyff Trophy.`,
    relatedClubIds: [ballonDorTop3[0]?.clubId, johanCruyffTrophyTop3[0]?.clubId].filter(Boolean) as string[],
    relatedPlayerIds: [ballonDorTop3[0]?.entityId, puskasAward?.playerId].filter(Boolean) as string[],
  };
  career.newsFeed = [globalNews, ...(career.newsFeed ?? [])].slice(0, 30);

  return entry;
}

/**
 * Crowns Cup Tournament Awards (MVP, Top Scorer, Best Manager, Final MOTM)
 * when Piala Presiden, Piala Indonesia, or AFC Champions League Two concludes.
 */
export function finalizeCupTournamentAwards(
  career: CareerState,
  cupCompId: CupCompetitionId | 'PIALA_PRESIDEN',
  date: string,
  championClubId: string,
  finalMatchRecord?: MatchRecord,
): CupTournamentAwardEntry | null {
  const awards = ensureAwardsState(career);
  const awardId = `cup_award_${cupCompId}_s${career.season}`;
  if (awards.cupAwards.some((c) => c.id === awardId)) return null;

  const champClub = career.clubs[championClubId];
  if (!champClub) return null;

  const trackerMap = awards.cupPlayerTrackers[cupCompId] ?? {};
  const rows = Object.values(trackerMap);

  let mvpEntry: AwardNomineeEntry | null = null;
  let topScorerEntry: AwardNomineeEntry | null = null;

  if (rows.length > 0) {
    const mvpRanked = [...rows]
      .map((r) => {
        const avg = r.ratingSum / Math.max(1, r.apps);
        const champBonus = r.clubId === championClubId ? 5 : 0;
        const score = Number((avg * 10 + r.goals * 5 + r.assists * 3 + r.motmCount * 4 + champBonus).toFixed(2));
        return { r, avg, score };
      })
      .sort((a, b) => b.score - a.score)[0];

    if (mvpRanked) {
      const p = career.players[mvpRanked.r.playerId];
      const c = career.clubs[mvpRanked.r.clubId];
      if (p && c) {
        mvpEntry = {
          entityId: p.id,
          name: p.name,
          clubId: c.id,
          clubName: c.name,
          position: p.position,
          score: mvpRanked.score,
          avgRating: Number(mvpRanked.avg.toFixed(2)),
          goals: mvpRanked.r.goals,
          assists: mvpRanked.r.assists,
          motmCount: mvpRanked.r.motmCount,
          statSummaryId: `${mvpRanked.r.apps} laga · Rating ${mvpRanked.avg.toFixed(2)} · ${mvpRanked.r.goals}G ${mvpRanked.r.assists}A`,
          statSummaryEn: `${mvpRanked.r.apps} apps · ${mvpRanked.avg.toFixed(2)} avg · ${mvpRanked.r.goals}G ${mvpRanked.r.assists}A`,
        };
      }
    }

    const scorerRanked = [...rows].sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.ratingSum - a.ratingSum)[0];
    if (scorerRanked) {
      const p = career.players[scorerRanked.playerId];
      const c = career.clubs[scorerRanked.clubId];
      if (p && c) {
        topScorerEntry = {
          entityId: p.id,
          name: p.name,
          clubId: c.id,
          clubName: c.name,
          position: p.position,
          score: scorerRanked.goals,
          goals: scorerRanked.goals,
          assists: scorerRanked.assists,
          statSummaryId: `${scorerRanked.goals} Gol · ${scorerRanked.assists} Assist`,
          statSummaryEn: `${scorerRanked.goals} Goals · ${scorerRanked.assists} Assists`,
        };
      }
    }
  }

  // Fallback to champion's top player if tournament was fully fast-simulated without tracker entries
  if (!mvpEntry || !topScorerEntry) {
    const champSquad = Object.values(career.players)
      .filter((p) => p.clubId === championClubId && !p.isAcademy)
      .sort((a, b) => b.ca - a.ca);
    const star = champSquad[0];
    const striker = champSquad.find((p) => p.position === 'ST' || p.position === 'LW' || p.position === 'RW') ?? star;
    if (star && !mvpEntry) {
      mvpEntry = {
        entityId: star.id,
        name: star.name,
        clubId: champClub.id,
        clubName: champClub.name,
        position: star.position,
        score: 82,
        avgRating: 7.75,
        goals: 2,
        assists: 2,
        statSummaryId: `Rating 7.75 · Pemimpin Juara`,
        statSummaryEn: `7.75 avg · Title Catalyst`,
      };
    }
    if (striker && !topScorerEntry) {
      topScorerEntry = {
        entityId: striker.id,
        name: striker.name,
        clubId: champClub.id,
        clubName: champClub.name,
        position: striker.position,
        score: 4,
        goals: 4,
        assists: 1,
        statSummaryId: `4 Gol Turnamen`,
        statSummaryEn: `4 Tournament Goals`,
      };
    }
  }

  if (!mvpEntry || !topScorerEntry) return null;

  const userWonManager = championClubId === career.userClubId;
  const bestManager: AwardNomineeEntry = {
    entityId: champClub.id,
    name: getClubCoachName(career, champClub.id),
    clubId: champClub.id,
    clubName: champClub.name,
    score: 95,
    statSummaryId: `Juara ${getCompetitionLabel(cupCompId, 'id', false, career)}`,
    statSummaryEn: `${getCompetitionLabel(cupCompId, 'en', false, career)} Champion`,
  };

  let finalMotm: AwardNomineeEntry | undefined;
  if (finalMatchRecord?.motmPlayerId && career.players[finalMatchRecord.motmPlayerId]) {
    const fp = career.players[finalMatchRecord.motmPlayerId];
    const fc = fp.clubId ? career.clubs[fp.clubId] : undefined;
    finalMotm = {
      entityId: fp.id,
      name: fp.name,
      clubId: fc?.id ?? '',
      clubName: fc?.name ?? '',
      position: fp.position,
      score: finalMatchRecord.motmRating ?? 8.0,
      avgRating: finalMatchRecord.motmRating ?? 8.0,
      statSummaryId: `MOTM Final · Rating ${(finalMatchRecord.motmRating ?? 8.0).toFixed(1)}`,
      statSummaryEn: `Final MOTM · ${(finalMatchRecord.motmRating ?? 8.0).toFixed(1)} Rating`,
    };
  }

  // Apply real gameplay buffs
  const mvpPlayer = career.players[mvpEntry.entityId];
  if (mvpPlayer) {
    mvpPlayer.morale = Math.min(100, mvpPlayer.morale + 9);
    bumpMarketValue(mvpPlayer, 0.09);
    pushPlayerHonor(mvpPlayer, {
      id: `${awardId}_mvp`,
      kind: 'CUP_MVP',
      competitionId: cupCompId,
      season: career.season,
      periodLabelId: `Musim ${career.season}`,
      periodLabelEn: `Season ${career.season}`,
      date,
      clubId: mvpEntry.clubId,
      clubName: mvpEntry.clubName,
      statSummaryId: mvpEntry.statSummaryId,
      statSummaryEn: mvpEntry.statSummaryEn,
    });
  }
  const scorerPlayer = career.players[topScorerEntry.entityId];
  if (scorerPlayer) {
    bumpMarketValue(scorerPlayer, 0.05);
    pushPlayerHonor(scorerPlayer, {
      id: `${awardId}_scorer`,
      kind: 'CUP_TOP_SCORER',
      competitionId: cupCompId,
      season: career.season,
      periodLabelId: `Musim ${career.season}`,
      periodLabelEn: `Season ${career.season}`,
      date,
      clubId: topScorerEntry.clubId,
      clubName: topScorerEntry.clubName,
      statSummaryId: topScorerEntry.statSummaryId,
      statSummaryEn: topScorerEntry.statSummaryEn,
    });
  }
  if (userWonManager) {
    const userClub = career.clubs[career.userClubId];
    if (userClub) userClub.boardConfidence = Math.min(100, userClub.boardConfidence + 8);
    if (career.managerCareer) {
      career.managerCareer.reputation = Math.min(100, career.managerCareer.reputation + 5);
    }
  }

  const cupEntry: CupTournamentAwardEntry = {
    id: awardId,
    competitionId: cupCompId,
    season: career.season,
    date,
    championClubId: champClub.id,
    championClubName: champClub.name,
    mvp: mvpEntry,
    topScorer: topScorerEntry,
    bestManager,
    finalMotm,
    userWonManager,
  };

  awards.cupAwards = [cupEntry, ...awards.cupAwards].slice(0, 40);
  delete awards.cupPlayerTrackers[cupCompId];

  const compLabelId = getCompetitionLabel(cupCompId, 'id', false, career);
  const compLabelEn = getCompetitionLabel(cupCompId, 'en', false, career);
  career.inbox.unshift({
    id: `msg_${awardId}`,
    date,
    read: false,
    category: 'Board',
    titleId: `Penghargaan Turnamen ${compLabelId} (Musim ${career.season})`,
    titleEn: `${compLabelEn} Tournament Awards (Season ${career.season})`,
    bodyId: `MVP Turnamen: ${mvpEntry.name} (${mvpEntry.clubName} · ${mvpEntry.statSummaryId}). Top Skor: ${topScorerEntry.name} (${topScorerEntry.statSummaryId}). Pelatih Terbaik: ${bestManager.name} (${champClub.name}).`,
    bodyEn: `Tournament MVP: ${mvpEntry.name} (${mvpEntry.clubName} · ${mvpEntry.statSummaryEn}). Top Scorer: ${topScorerEntry.name} (${topScorerEntry.statSummaryEn}). Best Manager: ${bestManager.name} (${champClub.name}).`,
  });

  career.socialMedia = generateAwardSocialPosts(career, {
    kind: 'CUP_MVP',
    competitionLabelId: compLabelId,
    competitionLabelEn: compLabelEn,
    winnerName: mvpEntry.name,
    winnerClubId: mvpEntry.clubId,
    winnerPlayerId: mvpEntry.entityId,
    periodLabelId: `Musim ${career.season}`,
    periodLabelEn: `Season ${career.season}`,
    statSummaryId: mvpEntry.statSummaryId,
    statSummaryEn: mvpEntry.statSummaryEn,
    isUserWinner: mvpEntry.clubId === career.userClubId || userWonManager,
  });

  return cupEntry;
}

/**
 * Computes real-time contenders for the Competitions -> Awards view
 * so every single league (3 ID + 8 Asia) always shows live POTY, POTM, and Manager races.
 */
export function computeLiveLeagueRace(
  career: CareerState,
  competitionId: AwardCompetitionId,
): {
  livePoty: AwardNomineeEntry[];
  livePotm: AwardNomineeEntry[];
  liveManager: AwardNomineeEntry[];
} {
  const awards = ensureAwardsState(career);
  const worldMeta = getLeagueMeta(competitionId as WorldLeagueId);
  const isAsiaLegacy = !worldMeta && !DOMESTIC_LEAGUE_IDS.includes(competitionId as LeagueTier);
  const leagueClubs = Object.values(career.clubs).filter((c) => {
    if (worldMeta) return c.worldLeagueId === competitionId;
    if (isAsiaLegacy) return c.region === 'ASIA' && c.asianLeagueId === competitionId;
    return c.region !== 'ASIA' && c.tier === competitionId;
  });
  const clubIdSet = new Set(leagueClubs.map((c) => c.id));

  // Rank map
  const rankMap = new Map<string, number>();
  if (worldMeta) {
    [...(career.worldStandings?.[competitionId as WorldLeagueId] ?? [])]
      .sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga))
      .forEach((r, idx) => rankMap.set(r.clubId, idx + 1));
  } else if (isAsiaLegacy) {
    [...(career.asianStandings?.[competitionId as AsianLeagueId] ?? [])]
      .sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga))
      .forEach((r, idx) => rankMap.set(r.clubId, idx + 1));
  } else {
    Object.values(career.standings)
      .filter((r) => clubIdSet.has(r.clubId))
      .sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga))
      .forEach((r, idx) => rankMap.set(r.clubId, idx + 1));
  }

  // 1. Live POTY Race (top 5)
  const candidates = Object.values(career.players).filter(
    (p) => p.clubId && clubIdSet.has(p.clubId) && !p.isAcademy && p.seasonStats.apps > 0,
  );

  const livePoty: AwardNomineeEntry[] = candidates
    .map((p) => {
      const avg = p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 6.7;
      const pos = rankMap.get(p.clubId!) ?? 8;
      const teamBonus = Math.max(0, (10 - pos) * 1.0);
      const contrib =
        p.position === 'GK' || p.position === 'CB'
          ? p.seasonStats.cleanSheets * 2.1 + p.seasonStats.goals * 2.4 + p.seasonStats.assists * 1.8
          : p.seasonStats.goals * 2.4 + p.seasonStats.assists * 1.9 + p.seasonStats.cleanSheets * 0.4;
      const awardBonus = (p.seasonStats.motmCount ?? 0) * 3.0 + (p.seasonStats.potwCount ?? 0) * 4.0;
      const score = Number((avg * 14 + contrib + awardBonus + teamBonus).toFixed(1));
      const c = career.clubs[p.clubId!];
      return {
        entityId: p.id,
        name: p.name,
        clubId: c?.id ?? '',
        clubName: c?.name ?? '',
        position: p.position,
        score,
        avgRating: Number(avg.toFixed(2)),
        goals: p.seasonStats.goals,
        assists: p.seasonStats.assists,
        motmCount: p.seasonStats.motmCount ?? 0,
        cleanSheets: p.seasonStats.cleanSheets,
        statSummaryId: `${p.seasonStats.apps} laga · Rating ${avg.toFixed(2)} · ${p.seasonStats.goals}G ${p.seasonStats.assists}A · ${p.seasonStats.motmCount ?? 0} MOTM`,
        statSummaryEn: `${p.seasonStats.apps} apps · ${avg.toFixed(2)} avg · ${p.seasonStats.goals}G ${p.seasonStats.assists}A · ${p.seasonStats.motmCount ?? 0} MOTM`,
      } as AwardNomineeEntry;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  // 2. Live Monthly POTM Race (top 3)
  const userClub = career.clubs[career.userClubId];
  const fallbackKey =
    worldMeta && userClub?.worldLeagueId === competitionId ? userClub.tier : competitionId;
  const monthPlayerMap =
    awards.monthlyPlayerTrackers[competitionId] ?? awards.monthlyPlayerTrackers[fallbackKey] ?? {};
  const livePotm: AwardNomineeEntry[] = Object.values(monthPlayerMap)
    .map((acc) => {
      const p = career.players[acc.playerId];
      const c = career.clubs[acc.clubId];
      if (!p || !c) return null;
      const avg = acc.ratingSum / Math.max(1, acc.apps);
      const score = Number((avg * 12 + acc.goals * 4.5 + acc.assists * 3.2 + acc.motmCount * 5.5).toFixed(1));
      return {
        entityId: p.id,
        name: p.name,
        clubId: c.id,
        clubName: c.name,
        position: p.position,
        score,
        avgRating: Number(avg.toFixed(2)),
        goals: acc.goals,
        assists: acc.assists,
        motmCount: acc.motmCount,
        statSummaryId: `${acc.apps} laga · Rating ${avg.toFixed(2)} · ${acc.goals}G ${acc.assists}A`,
        statSummaryEn: `${acc.apps} apps · ${avg.toFixed(2)} avg · ${acc.goals}G ${acc.assists}A`,
      } as AwardNomineeEntry;
    })
    .filter((x): x is AwardNomineeEntry => Boolean(x))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  // 3. Live Monthly Manager Race (top 3)
  const monthClubMap =
    awards.monthlyClubTrackers[competitionId] ?? awards.monthlyClubTrackers[fallbackKey] ?? {};
  const liveManager: AwardNomineeEntry[] = Object.values(monthClubMap)
    .map((acc) => {
      const club = career.clubs[acc.clubId];
      if (!club) return null;
      const ppg = acc.points / Math.max(1, acc.played);
      const gd = acc.gf - acc.ga;
      const score = Number((ppg * 30 + gd * 1.6 + acc.won * 2).toFixed(1));
      return {
        entityId: club.id,
        name: getClubCoachName(career, club.id),
        clubId: club.id,
        clubName: club.name,
        score,
        wins: acc.won,
        draws: acc.drawn,
        losses: acc.lost,
        points: acc.points,
        statSummaryId: `${acc.won}M ${acc.drawn}S ${acc.lost}K · ${acc.points} poin`,
        statSummaryEn: `${acc.won}W ${acc.drawn}D ${acc.lost}L · ${acc.points} pts`,
      } as AwardNomineeEntry;
    })
    .filter((x): x is AwardNomineeEntry => Boolean(x))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return { livePoty, livePotm, liveManager };
}

export function computeLiveCupRace(
  career: CareerState,
  cupCompId: CupCompetitionId | 'PIALA_PRESIDEN',
): {
  liveMvp: AwardNomineeEntry[];
  liveScorers: AwardNomineeEntry[];
  recentMotms: MotmAwardRecord[];
} {
  const awards = ensureAwardsState(career);
  const tracker = Object.values(awards.cupPlayerTrackers[cupCompId] ?? {});

  const liveMvp: AwardNomineeEntry[] = tracker
    .map((r) => {
      const p = career.players[r.playerId];
      const c = career.clubs[r.clubId];
      if (!p || !c) return null;
      const avg = r.ratingSum / Math.max(1, r.apps);
      const score = Number((avg * 10 + r.goals * 5 + r.assists * 3 + r.motmCount * 4).toFixed(1));
      return {
        entityId: p.id,
        name: p.name,
        clubId: c.id,
        clubName: c.name,
        position: p.position,
        score,
        avgRating: Number(avg.toFixed(2)),
        goals: r.goals,
        assists: r.assists,
        motmCount: r.motmCount,
        statSummaryId: `${r.apps} laga · Rating ${avg.toFixed(2)} · ${r.goals}G ${r.assists}A`,
        statSummaryEn: `${r.apps} apps · ${avg.toFixed(2)} avg · ${r.goals}G ${r.assists}A`,
      } as AwardNomineeEntry;
    })
    .filter((x): x is AwardNomineeEntry => Boolean(x))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const liveScorers: AwardNomineeEntry[] = tracker
    .filter((r) => r.goals > 0)
    .map((r) => {
      const p = career.players[r.playerId];
      const c = career.clubs[r.clubId];
      if (!p || !c) return null;
      return {
        entityId: p.id,
        name: p.name,
        clubId: c.id,
        clubName: c.name,
        position: p.position,
        score: r.goals,
        goals: r.goals,
        assists: r.assists,
        statSummaryId: `${r.goals} Gol · ${r.assists} Assist`,
        statSummaryEn: `${r.goals} Goals · ${r.assists} Assists`,
      } as AwardNomineeEntry;
    })
    .filter((x): x is AwardNomineeEntry => Boolean(x))
    .sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0) || (b.assists ?? 0) - (a.assists ?? 0))
    .slice(0, 5);

  const recentMotms = awards.motmLog.filter((m) => m.competitionId === cupCompId).slice(0, 8);
  return { liveMvp, liveScorers, recentMotms };
}

export * from './realLifeAwardsEngine';
