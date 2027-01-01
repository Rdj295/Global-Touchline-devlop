import {
  CareerState,
  Club,
  CupCompetitionId,
  CupMatch,
  CupRoundName,
  CupTableRow,
  CupTournament,
  Fixture,
  Language,
  MatchRecord,
  NationId,
  NewsArticle,
  Player,
  WorldCupNationTeam,
} from '../types/game';
import { getNationById } from '../data/globalLeagues';
import { eurToBase } from '../i18n/translations';
import { applyQuickSimInjuryEffects, applyQuickSimPhysicalEffects, simulateBackgroundMatch } from './match2DEngine';
import {
  buildLastPlayedMatchDateByClubMap,
  getRestDaysFromLastMatchMap,
  indexPlayersByClub,
  recordPlayedMatchDate,
} from './perfUtils';
import {
  finalizeCupTournamentAwards,
  recordBackgroundMatchForAwards,
  resolveAndApplyMatchMotm,
} from './awardsEngine';
import { safeNonNegMoney, safeSignedMoney, sanitizeClubFinances } from './clubSystemsEngine';
import {
  findNextNonFifaWeekdayISO,
  getFifaBreakForDate,
  getSeasonAnchorYear,
} from './fmEngine';

export const MIN_FIXTURE_GAP_DAYS = 3;

function isoToEpochDay(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return 0;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function epochDayToISO(day: number): string {
  const dt = new Date(day * 86_400_000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysLocal(aISO: string, bISO: string): number {
  return isoToEpochDay(aISO) - isoToEpochDay(bISO);
}

function hasDayConflict(days: number[] | undefined, candidateDay: number, minGapDays: number): boolean {
  if (!days || days.length === 0) return false;
  for (let i = 0; i < days.length; i++) {
    if (Math.abs(days[i] - candidateDay) < minGapDays) return true;
  }
  return false;
}

function addOccupiedDay(map: Map<string, number[]>, clubId: string, day: number): void {
  let arr = map.get(clubId);
  if (!arr) {
    arr = [];
    map.set(clubId, arr);
  }
  arr.push(day);
}

export function buildClubOccupiedDatesMap(
  fixtures: Fixture[],
  cups?: Partial<Record<CupCompetitionId, CupTournament>>,
  ignoreMatchIds?: Set<string>,
): Map<string, number[]> {
  const map = new Map<string, number[]>();
  for (let i = 0; i < fixtures.length; i++) {
    const f = fixtures[i];
    if (ignoreMatchIds?.has(f.id)) continue;
    const day = isoToEpochDay(f.date);
    addOccupiedDay(map, f.homeClubId, day);
    addOccupiedDay(map, f.awayClubId, day);
  }
  if (cups) {
    for (const cup of Object.values(cups)) {
      if (!cup || cup.isNationalTeams) continue;
      for (let i = 0; i < cup.matches.length; i++) {
        const m = cup.matches[i];
        if (ignoreMatchIds?.has(m.id)) continue;
        const day = isoToEpochDay(m.date);
        addOccupiedDay(map, m.homeClubId, day);
        addOccupiedDay(map, m.awayClubId, day);
      }
    }
  }
  return map;
}

export function findNextSpacedDateForMatch(
  preferredISO: string,
  homeClubId: string,
  awayClubId: string,
  occupiedByClub: Map<string, number[]>,
  minGapDays = MIN_FIXTURE_GAP_DAYS,
  minAllowedISO?: string,
): string {
  const baseDay = isoToEpochDay(preferredISO);
  const floorDay = minAllowedISO ? Math.max(isoToEpochDay(minAllowedISO), baseDay - 2) : baseDay - 2;
  const startDay = Math.max(baseDay, minAllowedISO ? isoToEpochDay(minAllowedISO) : baseDay);
  const homeDays = occupiedByClub.get(homeClubId);
  const awayDays = occupiedByClub.get(awayClubId);

  const isDayClean = (candidateDay: number): boolean => {
    const iso = epochDayToISO(candidateDay);
    if (getFifaBreakForDate(iso)) return false;
    return !hasDayConflict(homeDays, candidateDay, minGapDays) && !hasDayConflict(awayDays, candidateDay, minGapDays);
  };

  if (isDayClean(startDay)) {
    return epochDayToISO(startDay);
  }

  for (let offset = 1; offset <= 120; offset++) {
    const forward = startDay + offset;
    if (isDayClean(forward)) {
      return epochDayToISO(forward);
    }
    const backward = startDay - offset;
    if (backward >= floorDay && isDayClean(backward)) {
      return epochDayToISO(backward);
    }
  }
  return findNextNonFifaWeekdayISO(epochDayToISO(startDay + 3));
}

/**
 * Enforces a strict minimum gap (default 3 days) between any two matches for the same club
 * across domestic league fixtures and all club cup/continental/CWC competitions.
 */
export function enforceMinimumFixtureSpacing(
  fixtures: Fixture[],
  cups?: Partial<Record<CupCompetitionId, CupTournament>>,
  minGapDays = MIN_FIXTURE_GAP_DAYS,
): void {
  const occupiedByClub = new Map<string, number[]>();

  // 1. Seed already-played league & cup matches as immutable anchors
  for (let i = 0; i < fixtures.length; i++) {
    const f = fixtures[i];
    if (!f.played) continue;
    const day = isoToEpochDay(f.date);
    addOccupiedDay(occupiedByClub, f.homeClubId, day);
    addOccupiedDay(occupiedByClub, f.awayClubId, day);
  }
  if (cups) {
    for (const cup of Object.values(cups)) {
      if (!cup || cup.isNationalTeams) continue;
      for (let i = 0; i < cup.matches.length; i++) {
        const m = cup.matches[i];
        if (!m.played) continue;
        const day = isoToEpochDay(m.date);
        addOccupiedDay(occupiedByClub, m.homeClubId, day);
        addOccupiedDay(occupiedByClub, m.awayClubId, day);
      }
    }
  }

  // 2. Space unplayed domestic league fixtures chronologically
  const unplayedLeague = fixtures
    .filter((f) => !f.played)
    .sort((a, b) => a.date.localeCompare(b.date) || a.week - b.week);

  for (let i = 0; i < unplayedLeague.length; i++) {
    const f = unplayedLeague[i];
    const origDay = isoToEpochDay(f.date);
    const homeDays = occupiedByClub.get(f.homeClubId);
    const awayDays = occupiedByClub.get(f.awayClubId);
    let chosenDay = origDay;
    if (hasDayConflict(homeDays, chosenDay, minGapDays) || hasDayConflict(awayDays, chosenDay, minGapDays)) {
      chosenDay = isoToEpochDay(
        findNextSpacedDateForMatch(f.date, f.homeClubId, f.awayClubId, occupiedByClub, minGapDays, f.date),
      );
      f.date = epochDayToISO(chosenDay);
    }
    addOccupiedDay(occupiedByClub, f.homeClubId, chosenDay);
    addOccupiedDay(occupiedByClub, f.awayClubId, chosenDay);
  }

  // 3. Space unplayed club cup / continental / CWC matches around league & other cup commitments
  if (!cups) return;
  const roundRank: Record<CupRoundName, number> = {
    LEAGUE_PHASE: 1,
    GROUP_STAGE: 1,
    KNOCKOUT_PLAYOFF: 2,
    R32: 3,
    R16: 4,
    QF: 5,
    SF: 6,
    FINAL: 7,
  };

  const cupMatches: CupMatch[] = [];
  for (const cup of Object.values(cups)) {
    if (!cup || cup.isNationalTeams) continue;
    for (let i = 0; i < cup.matches.length; i++) {
      if (!cup.matches[i].played) cupMatches.push(cup.matches[i]);
    }
  }

  cupMatches.sort((a, b) => {
    const rDiff = (roundRank[a.round] ?? 0) - (roundRank[b.round] ?? 0);
    if (rDiff !== 0) return rDiff;
    const mdDiff = (a.matchday ?? 0) - (b.matchday ?? 0);
    if (mdDiff !== 0) return mdDiff;
    const legDiff = (a.leg ?? 1) - (b.leg ?? 1);
    if (legDiff !== 0) return legDiff;
    return a.date.localeCompare(b.date) || a.slotIndex - b.slotIndex;
  });

  const leg1DayByTie = new Map<string, number>();
  for (const cup of Object.values(cups)) {
    if (!cup || cup.isNationalTeams) continue;
    for (const m of cup.matches) {
      if (m.played && m.tieId && m.leg === 1) {
        leg1DayByTie.set(`${m.cupId}_${m.tieId}`, isoToEpochDay(m.date));
      }
    }
  }

  for (let i = 0; i < cupMatches.length; i++) {
    const m = cupMatches[i];
    let minAllowedISO = m.date;
    if (m.tieId && m.leg === 2) {
      const l1Day = leg1DayByTie.get(`${m.cupId}_${m.tieId}`);
      if (l1Day !== undefined) {
        const legFloorISO = epochDayToISO(l1Day + minGapDays);
        if (legFloorISO > minAllowedISO) minAllowedISO = legFloorISO;
      }
    }

    const spacedISO = findNextSpacedDateForMatch(
      m.date >= minAllowedISO ? m.date : minAllowedISO,
      m.homeClubId,
      m.awayClubId,
      occupiedByClub,
      minGapDays,
      minAllowedISO,
    );
    m.date = spacedISO;
    const chosenDay = isoToEpochDay(spacedISO);
    addOccupiedDay(occupiedByClub, m.homeClubId, chosenDay);
    addOccupiedDay(occupiedByClub, m.awayClubId, chosenDay);
    if (m.tieId && m.leg === 1) {
      leg1DayByTie.set(`${m.cupId}_${m.tieId}`, chosenDay);
    }
  }
}

export const PIALA_ROUND_ORDER: CupRoundName[] = ['R32', 'R16', 'QF', 'SF', 'FINAL'];
export const ASIA_ROUND_ORDER: CupRoundName[] = ['R16', 'QF', 'SF', 'FINAL'];
export const UCL_ROUND_ORDER: CupRoundName[] = ['LEAGUE_PHASE', 'KNOCKOUT_PLAYOFF', 'R16', 'QF', 'SF', 'FINAL'];
export const ACLE_ROUND_ORDER: CupRoundName[] = ['LEAGUE_PHASE', 'R16', 'QF', 'SF', 'FINAL'];
export const CWC_ROUND_ORDER: CupRoundName[] = ['GROUP_STAGE', 'R16', 'QF', 'SF', 'FINAL'];
export const WORLD_CUP_ROUND_ORDER: CupRoundName[] = ['GROUP_STAGE', 'R32', 'R16', 'QF', 'SF', 'FINAL'];

export const CUP_ROUND_LABELS: Record<CupRoundName, { id: string; en: string }> = {
  LEAGUE_PHASE: { id: 'Fase Liga', en: 'League Phase' },
  GROUP_STAGE: { id: 'Fase Grup', en: 'Group Stage' },
  KNOCKOUT_PLAYOFF: { id: 'Play-off Gugur', en: 'Knockout Play-off' },
  R32: { id: '32 Besar', en: 'Round of 32' },
  R16: { id: '16 Besar', en: 'Round of 16' },
  QF: { id: 'Perempat Final', en: 'Quarter-Final' },
  SF: { id: 'Semifinal', en: 'Semi-Final' },
  FINAL: { id: 'Final', en: 'Final' },
};

// 48 Authentic National Teams for the Official FIFA World Cup 48-Nation Format
export const FIFA_WORLD_CUP_48_TEAMS: WorldCupNationTeam[] = [
  // UEFA (16)
  { id: 'nt_esp', name: 'Spain', shortName: 'ESP', confederation: 'UEFA', rating: 92, primaryColor: '#C8102E', secondaryColor: '#F1BF00' },
  { id: 'nt_fra', name: 'France', shortName: 'FRA', confederation: 'UEFA', rating: 92, primaryColor: '#002395', secondaryColor: '#FFFFFF' },
  { id: 'nt_eng', name: 'England', shortName: 'ENG', confederation: 'UEFA', rating: 91, primaryColor: '#FFFFFF', secondaryColor: '#CE1124' },
  { id: 'nt_ger', name: 'Germany', shortName: 'GER', confederation: 'UEFA', rating: 89, primaryColor: '#FFFFFF', secondaryColor: '#111827' },
  { id: 'nt_por', name: 'Portugal', shortName: 'POR', confederation: 'UEFA', rating: 89, primaryColor: '#D71920', secondaryColor: '#006600' },
  { id: 'nt_ned', name: 'Netherlands', shortName: 'NED', confederation: 'UEFA', rating: 88, primaryColor: '#FF6600', secondaryColor: '#111827' },
  { id: 'nt_ita', name: 'Italy', shortName: 'ITA', confederation: 'UEFA', rating: 87, primaryColor: '#0066B2', secondaryColor: '#FFFFFF' },
  { id: 'nt_bel', name: 'Belgium', shortName: 'BEL', confederation: 'UEFA', rating: 86, primaryColor: '#C8102E', secondaryColor: '#FFD700' },
  { id: 'nt_cro', name: 'Croatia', shortName: 'CRO', confederation: 'UEFA', rating: 85, primaryColor: '#D71920', secondaryColor: '#FFFFFF' },
  { id: 'nt_sui', name: 'Switzerland', shortName: 'SUI', confederation: 'UEFA', rating: 83, primaryColor: '#D52B1E', secondaryColor: '#FFFFFF' },
  { id: 'nt_den', name: 'Denmark', shortName: 'DEN', confederation: 'UEFA', rating: 83, primaryColor: '#C60C30', secondaryColor: '#FFFFFF' },
  { id: 'nt_aut', name: 'Austria', shortName: 'AUT', confederation: 'UEFA', rating: 82, primaryColor: '#ED2939', secondaryColor: '#FFFFFF' },
  { id: 'nt_tur', name: 'Türkiye', shortName: 'TUR', confederation: 'UEFA', rating: 82, primaryColor: '#E30A17', secondaryColor: '#FFFFFF' },
  { id: 'nt_srb', name: 'Serbia', shortName: 'SRB', confederation: 'UEFA', rating: 80, primaryColor: '#C6363C', secondaryColor: '#FFFFFF' },
  { id: 'nt_pol', name: 'Poland', shortName: 'POL', confederation: 'UEFA', rating: 79, primaryColor: '#FFFFFF', secondaryColor: '#DC143C' },
  { id: 'nt_nor', name: 'Norway', shortName: 'NOR', confederation: 'UEFA', rating: 81, primaryColor: '#BA0C2F', secondaryColor: '#00205B' },
  // CONMEBOL (6)
  { id: 'nt_arg', name: 'Argentina', shortName: 'ARG', confederation: 'CONMEBOL', rating: 93, primaryColor: '#75AADB', secondaryColor: '#FFFFFF' },
  { id: 'nt_bra', name: 'Brazil', shortName: 'BRA', confederation: 'CONMEBOL', rating: 90, primaryColor: '#FFDF00', secondaryColor: '#009C3B' },
  { id: 'nt_uru', name: 'Uruguay', shortName: 'URU', confederation: 'CONMEBOL', rating: 86, primaryColor: '#5EB6E4', secondaryColor: '#111827' },
  { id: 'nt_col', name: 'Colombia', shortName: 'COL', confederation: 'CONMEBOL', rating: 85, primaryColor: '#FCD116', secondaryColor: '#003893' },
  { id: 'nt_ecu', name: 'Ecuador', shortName: 'ECU', confederation: 'CONMEBOL', rating: 81, primaryColor: '#FFD100', secondaryColor: '#034EA2' },
  { id: 'nt_par', name: 'Paraguay', shortName: 'PAR', confederation: 'CONMEBOL', rating: 78, primaryColor: '#D52B1E', secondaryColor: '#FFFFFF' },
  // CONCACAF (6)
  { id: 'nt_usa', name: 'United States', shortName: 'USA', confederation: 'CONCACAF', rating: 82, primaryColor: '#FFFFFF', secondaryColor: '#0A3161' },
  { id: 'nt_mex', name: 'Mexico', shortName: 'MEX', confederation: 'CONCACAF', rating: 81, primaryColor: '#006847', secondaryColor: '#CE1126' },
  { id: 'nt_can', name: 'Canada', shortName: 'CAN', confederation: 'CONCACAF', rating: 80, primaryColor: '#D80621', secondaryColor: '#FFFFFF' },
  { id: 'nt_pan', name: 'Panama', shortName: 'PAN', confederation: 'CONCACAF', rating: 74, primaryColor: '#DA121A', secondaryColor: '#FFFFFF' },
  { id: 'nt_crc', name: 'Costa Rica', shortName: 'CRC', confederation: 'CONCACAF', rating: 74, primaryColor: '#CE1126', secondaryColor: '#002B7F' },
  { id: 'nt_jam', name: 'Jamaica', shortName: 'JAM', confederation: 'CONCACAF', rating: 74, primaryColor: '#FED100', secondaryColor: '#009B3A' },
  // CAF (9)
  { id: 'nt_mar', name: 'Morocco', shortName: 'MAR', confederation: 'CAF', rating: 85, primaryColor: '#C1272D', secondaryColor: '#006233' },
  { id: 'nt_sen', name: 'Senegal', shortName: 'SEN', confederation: 'CAF', rating: 83, primaryColor: '#FFFFFF', secondaryColor: '#00853F' },
  { id: 'nt_nga', name: 'Nigeria', shortName: 'NGA', confederation: 'CAF', rating: 82, primaryColor: '#008751', secondaryColor: '#FFFFFF' },
  { id: 'nt_civ', name: 'Ivory Coast', shortName: 'CIV', confederation: 'CAF', rating: 81, primaryColor: '#F77F00', secondaryColor: '#009E60' },
  { id: 'nt_egy', name: 'Egypt', shortName: 'EGY', confederation: 'CAF', rating: 80, primaryColor: '#CE1126', secondaryColor: '#111827' },
  { id: 'nt_alg', name: 'Algeria', shortName: 'ALG', confederation: 'CAF', rating: 79, primaryColor: '#FFFFFF', secondaryColor: '#006233' },
  { id: 'nt_cmr', name: 'Cameroon', shortName: 'CMR', confederation: 'CAF', rating: 78, primaryColor: '#007A5E', secondaryColor: '#FCD116' },
  { id: 'nt_gha', name: 'Ghana', shortName: 'GHA', confederation: 'CAF', rating: 77, primaryColor: '#FFFFFF', secondaryColor: '#111827' },
  { id: 'nt_rsa', name: 'South Africa', shortName: 'RSA', confederation: 'CAF', rating: 75, primaryColor: '#FFB612', secondaryColor: '#007749' },
  // AFC (9)
  { id: 'nt_jpn', name: 'Japan', shortName: 'JPN', confederation: 'AFC', rating: 84, primaryColor: '#002395', secondaryColor: '#FFFFFF' },
  { id: 'nt_kor', name: 'South Korea', shortName: 'KOR', confederation: 'AFC', rating: 82, primaryColor: '#CD2E3A', secondaryColor: '#111827' },
  { id: 'nt_irn', name: 'Iran', shortName: 'IRN', confederation: 'AFC', rating: 80, primaryColor: '#FFFFFF', secondaryColor: '#239F40' },
  { id: 'nt_aus', name: 'Australia', shortName: 'AUS', confederation: 'AFC', rating: 79, primaryColor: '#FFCD00', secondaryColor: '#00843D' },
  { id: 'nt_ksa', name: 'Saudi Arabia', shortName: 'KSA', confederation: 'AFC', rating: 78, primaryColor: '#006C35', secondaryColor: '#FFFFFF' },
  { id: 'nt_qat', name: 'Qatar', shortName: 'QAT', confederation: 'AFC', rating: 76, primaryColor: '#8D1B3D', secondaryColor: '#FFFFFF' },
  { id: 'nt_uzb', name: 'Uzbekistan', shortName: 'UZB', confederation: 'AFC', rating: 76, primaryColor: '#0099B5', secondaryColor: '#FFFFFF' },
  { id: 'nt_irq', name: 'Iraq', shortName: 'IRQ', confederation: 'AFC', rating: 75, primaryColor: '#007A3D', secondaryColor: '#FFFFFF' },
  { id: 'nt_idn', name: 'Indonesia', shortName: 'IDN', confederation: 'AFC', rating: 74, primaryColor: '#CE1126', secondaryColor: '#FFFFFF' },
  // OFC + Inter-confed Play-off (2)
  { id: 'nt_nzl', name: 'New Zealand', shortName: 'NZL', confederation: 'OFC', rating: 73, primaryColor: '#FFFFFF', secondaryColor: '#111827' },
  { id: 'nt_chi', name: 'Chile', shortName: 'CHI', confederation: 'CONMEBOL', rating: 78, primaryColor: '#D52B1E', secondaryColor: '#0039A6' },
];

export function getCanonicalCupMeta(
  cupId: CupCompetitionId,
  career?: CareerState | null,
): { nameId: string; nameEn: string; shortId: string; shortEn: string } {
  const userClub = career?.clubs?.[career.userClubId];
  const nationId = career?.userNationId ?? userClub?.nationId;
  const nation = nationId ? getNationById(nationId) : undefined;

  switch (cupId) {
    case 'DOMESTIC_CUP': {
      const domId = nation?.domesticCupNameId ?? career?.cups?.DOMESTIC_CUP?.nameId ?? 'Piala Domestik';
      const domEn = nation?.domesticCupNameEn ?? career?.cups?.DOMESTIC_CUP?.nameEn ?? 'Domestic Cup';
      return { nameId: domId, nameEn: domEn, shortId: domId, shortEn: domEn };
    }
    case 'PIALA_INDONESIA':
      return {
        nameId: 'Piala Indonesia',
        nameEn: 'Piala Indonesia',
        shortId: 'Piala Indonesia',
        shortEn: 'Piala Indonesia',
      };
    case 'EURO_CHAMPIONS':
      return {
        nameId: 'UEFA Champions League',
        nameEn: 'UEFA Champions League',
        shortId: 'UCL',
        shortEn: 'UCL',
      };
    case 'EURO_CONTINENTAL':
      return {
        nameId: 'UEFA Europa League',
        nameEn: 'UEFA Europa League',
        shortId: 'UEL',
        shortEn: 'UEL',
      };
    case 'ACL_ELITE':
      return {
        nameId: 'AFC Champions League Elite',
        nameEn: 'AFC Champions League Elite',
        shortId: 'ACL Elite',
        shortEn: 'ACL Elite',
      };
    case 'ACL_TWO':
    case 'ASIA_CUP':
      return {
        nameId: 'AFC Champions League Two',
        nameEn: 'AFC Champions League Two',
        shortId: 'ACL Two',
        shortEn: 'ACL Two',
      };
    case 'CLUB_WORLD_CUP':
      return {
        nameId: 'Piala Dunia Antarklub FIFA',
        nameEn: 'FIFA Club World Cup',
        shortId: 'FIFA CWC',
        shortEn: 'FIFA CWC',
      };
    case 'FIFA_WORLD_CUP':
      return {
        nameId: 'Piala Dunia FIFA',
        nameEn: 'FIFA World Cup',
        shortId: 'World Cup',
        shortEn: 'World Cup',
      };
  }
}

export function getCupDisplayName(
  cupId: CupCompetitionId,
  lang: Language,
  career?: CareerState | null,
  short = false,
): string {
  const meta = getCanonicalCupMeta(cupId, career);
  if (short) return lang === 'id' ? meta.shortId : meta.shortEn;
  return lang === 'id' ? meta.nameId : meta.nameEn;
}

export function normalizeCareerCupNames(career: CareerState): boolean {
  let changed = false;
  if (career.cups) {
    for (const [key, cup] of Object.entries(career.cups)) {
      if (!cup) continue;
      const meta = getCanonicalCupMeta(key as CupCompetitionId, career);
      if (cup.nameId !== meta.nameId || cup.nameEn !== meta.nameEn) {
        cup.nameId = meta.nameId;
        cup.nameEn = meta.nameEn;
        changed = true;
      }
    }
  }

  const normalizeText = (text: string, isId: boolean): string =>
    text
      .replace(/European Champions Cup \(UCL\)/g, 'UEFA Champions League')
      .replace(/European Champions Cup/g, 'UEFA Champions League')
      .replace(/European Continental Cup \(UEL\)/g, 'UEFA Europa League')
      .replace(/European Continental Cup/g, 'UEFA Europa League')
      .replace(/FIFA-Style Club World Cup/g, isId ? 'Piala Dunia Antarklub FIFA' : 'FIFA Club World Cup')
      .replace(/Piala Dunia Antarklub \(Club World Cup\)/g, 'Piala Dunia Antarklub FIFA');

  if (career.newsFeed && career.newsFeed.length > 0) {
    for (const item of career.newsFeed) {
      const nextTId = normalizeText(item.titleId, true);
      const nextTEn = normalizeText(item.titleEn, false);
      const nextSId = normalizeText(item.summaryId, true);
      const nextSEn = normalizeText(item.summaryEn, false);
      if (
        nextTId !== item.titleId ||
        nextTEn !== item.titleEn ||
        nextSId !== item.summaryId ||
        nextSEn !== item.summaryEn
      ) {
        item.titleId = nextTId;
        item.titleEn = nextTEn;
        item.summaryId = nextSId;
        item.summaryEn = nextSEn;
        changed = true;
      }
    }
  }

  if (career.managerCareer?.trophies && career.managerCareer.trophies.length > 0) {
    for (const tr of career.managerCareer.trophies) {
      const nextTId = normalizeText(tr.titleId, true);
      const nextTEn = normalizeText(tr.titleEn, false);
      if (nextTId !== tr.titleId || nextTEn !== tr.titleEn) {
        tr.titleId = nextTId;
        tr.titleEn = nextTEn;
        changed = true;
      }
    }
  }

  return changed;
}

function addDaysLocal(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1));
  d.setUTCDate(d.getUTCDate() + days);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function getCupRoundOrder(cupId: CupCompetitionId): CupRoundName[] {
  if (cupId === 'EURO_CHAMPIONS') return UCL_ROUND_ORDER;
  if (cupId === 'ACL_ELITE') return ACLE_ROUND_ORDER;
  if (cupId === 'CLUB_WORLD_CUP') return CWC_ROUND_ORDER;
  if (cupId === 'FIFA_WORLD_CUP') return WORLD_CUP_ROUND_ORDER;
  if (cupId === 'PIALA_INDONESIA' || cupId === 'DOMESTIC_CUP') return PIALA_ROUND_ORDER;
  return ASIA_ROUND_ORDER;
}

function getNextRound(cup: CupTournament): CupRoundName | null {
  const order =
    cup.format === 'SWISS_36'
      ? UCL_ROUND_ORDER
      : cup.format === 'EAST_WEST_24'
      ? ACLE_ROUND_ORDER
      : cup.format === 'CWC_32'
      ? CWC_ROUND_ORDER
      : cup.format === 'WORLD_CUP_48'
      ? WORLD_CUP_ROUND_ORDER
      : getCupRoundOrder(cup.id);
  const idx = order.indexOf(cup.currentRound);
  if (idx < 0 || idx >= order.length - 1) return null;
  return order[idx + 1];
}

function getRoundDate(seasonStartISO: string, cupId: CupCompetitionId, round: CupRoundName): string {
  const anchorYear = getSeasonAnchorYear(seasonStartISO);
  const nextYear = anchorYear + 1;
  const iso = (y: number, m: number, d: number) =>
    `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  if (cupId === 'FIFA_WORLD_CUP') {
    const wcDates: Record<CupRoundName, string> = {
      LEAGUE_PHASE: iso(nextYear, 6, 11),
      GROUP_STAGE: iso(nextYear, 6, 13),
      KNOCKOUT_PLAYOFF: iso(nextYear, 6, 25),
      R32: iso(nextYear, 6, 28),
      R16: iso(nextYear, 7, 3),
      QF: iso(nextYear, 7, 8),
      SF: iso(nextYear, 7, 13),
      FINAL: iso(nextYear, 7, 18),
    };
    return wcDates[round];
  }
  if (cupId === 'CLUB_WORLD_CUP') {
    const cwcDates: Record<CupRoundName, string> = {
      LEAGUE_PHASE: iso(nextYear, 6, 1),
      GROUP_STAGE: iso(nextYear, 6, 2),
      KNOCKOUT_PLAYOFF: iso(nextYear, 6, 12),
      R32: iso(nextYear, 6, 14),
      R16: iso(nextYear, 6, 16),
      QF: iso(nextYear, 6, 21),
      SF: iso(nextYear, 6, 26),
      FINAL: iso(nextYear, 7, 1),
    };
    return cwcDates[round];
  }
  // Domestic Cups: Wednesday midweek strictly between UCL/ACLE weeks & outside FIFA breaks
  if (cupId === 'DOMESTIC_CUP' || cupId === 'PIALA_INDONESIA') {
    const domDates: Record<CupRoundName, string> = {
      LEAGUE_PHASE: iso(anchorYear, 9, 21),
      GROUP_STAGE: iso(anchorYear, 9, 21),
      KNOCKOUT_PLAYOFF: iso(anchorYear, 10, 26),
      R32: iso(anchorYear, 9, 21),
      R16: iso(anchorYear, 10, 26),
      QF: iso(anchorYear, 11, 30),
      SF: iso(nextYear, 2, 1),
      FINAL: iso(nextYear, 5, 10),
    };
    return findNextNonFifaWeekdayISO(domDates[round], 3); // Wednesday
  }
  // Secondary Continental (UEL / ACL Two): Wednesday midweek outside FIFA breaks
  if (cupId === 'EURO_CONTINENTAL' || cupId === 'ACL_TWO') {
    const secDates: Record<CupRoundName, string> = {
      LEAGUE_PHASE: iso(anchorYear, 9, 14),
      GROUP_STAGE: iso(anchorYear, 9, 14),
      KNOCKOUT_PLAYOFF: iso(nextYear, 2, 15),
      R32: iso(nextYear, 2, 22),
      R16: iso(nextYear, 3, 8),
      QF: iso(nextYear, 4, 5),
      SF: iso(nextYear, 4, 26),
      FINAL: iso(nextYear, 5, 17),
    };
    return findNextNonFifaWeekdayISO(secDates[round], 3); // Wednesday
  }
  // Primary Continental (UCL / ACL Elite): Tuesday midweek Sep-Jan (LP) & Feb-May (KO)
  const contDates: Record<CupRoundName, string> = {
    LEAGUE_PHASE: iso(anchorYear, 9, 13),
    GROUP_STAGE: iso(anchorYear, 9, 13),
    KNOCKOUT_PLAYOFF: iso(nextYear, 2, 14),
    R32: iso(nextYear, 2, 21),
    R16: iso(nextYear, 3, 7),
    QF: iso(nextYear, 4, 4),
    SF: iso(nextYear, 4, 25),
    FINAL: iso(nextYear, 5, 23),
  };
  return findNextNonFifaWeekdayISO(contDates[round], 2); // Tuesday
}

function buildBracketMatches(
  cupId: CupCompetitionId,
  season: number,
  round: CupRoundName,
  date: string,
  teamIds: string[],
): CupMatch[] {
  const matches: CupMatch[] = [];
  for (let i = 0; i + 1 < teamIds.length; i += 2) {
    matches.push({
      id: `cup_${cupId.toLowerCase()}_s${season}_${round}_${i / 2}`,
      cupId,
      season,
      round,
      slotIndex: i / 2,
      date,
      homeClubId: teamIds[i],
      awayClubId: teamIds[i + 1],
      played: false,
    });
  }
  return matches;
}

/**
 * Generates an exact 8-matchday Swiss League Phase schedule (4 Home, 4 Away, 8 distinct opponents)
 * for any even-sized pool (e.g. 36 clubs in UCL or 12 clubs per region in ACL Elite).
 */
function buildSwissLeaguePhaseFixtures(
  cupId: CupCompetitionId,
  season: number,
  teamIds: string[],
  seasonStartISO: string,
  matchdays: number,
  seed: number,
  regionKey?: 'EAST' | 'WEST',
): CupMatch[] {
  const ordered = seededShuffle(teamIds, seed);
  if (ordered.length % 2 === 1) ordered.pop();
  const n = ordered.length;
  if (n < 2) return [];
  const half = n / 2;
  const maxRounds = Math.min(matchdays, n - 1);
  const anchorYear = getSeasonAnchorYear(seasonStartISO);
  const nextYear = anchorYear + 1;
  const iso = (y: number, m: number, d: number) =>
    `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  // Real-world UCL / ACL Elite League Phase schedule: 8 Tuesday matchdays from Sep to Jan, all outside FIFA breaks
  const mdBaseDates = [
    iso(anchorYear, 9, 13),  // MD1: mid-Sep (after Sep 1-9 FIFA)
    iso(anchorYear, 9, 27),  // MD2: late Sep (before Oct 6-14 FIFA)
    iso(anchorYear, 10, 18), // MD3: mid-Oct (after Oct 6-14 FIFA)
    iso(anchorYear, 11, 1),  // MD4: early Nov (before Nov 10-18 FIFA)
    iso(anchorYear, 11, 22), // MD5: late Nov (after Nov 10-18 FIFA)
    iso(anchorYear, 12, 6),  // MD6: early Dec
    iso(nextYear, 1, 17),    // MD7: mid-Jan
    iso(nextYear, 1, 24),    // MD8: late Jan
  ];

  const arr = [...ordered];
  const matches: CupMatch[] = [];
  const homeCount = new Map<string, number>();
  ordered.forEach((id) => homeCount.set(id, 0));
  let slotCounter = 0;

  for (let r = 0; r < maxRounds; r++) {
    const md = r + 1;
    const rawMdDate = mdBaseDates[r] ?? addDaysLocal(mdBaseDates[mdBaseDates.length - 1], (r - mdBaseDates.length + 1) * 7);
    const matchDate = findNextNonFifaWeekdayISO(rawMdDate, 2); // Tuesday, strictly non-FIFA
    for (let i = 0; i < half; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      const ha = homeCount.get(a) ?? 0;
      const hb = homeCount.get(b) ?? 0;
      const flip = ha > hb ? true : hb > ha ? false : (r + i) % 2 === 1;
      const homeClubId = flip ? b : a;
      const awayClubId = flip ? a : b;
      homeCount.set(homeClubId, (homeCount.get(homeClubId) ?? 0) + 1);
      matches.push({
        id: `cup_${cupId.toLowerCase()}_s${season}_lp_${regionKey ?? 'all'}_md${md}_${i}`,
        cupId,
        season,
        round: 'LEAGUE_PHASE',
        slotIndex: slotCounter++,
        date: matchDate,
        homeClubId,
        awayClubId,
        played: false,
        matchday: md,
        regionKey,
        stageLabel: regionKey ? `${regionKey} MD ${md}` : `MD ${md}`,
      });
    }
    const last = arr.pop()!;
    arr.splice(1, 0, last);
  }

  // Exact Eulerian/augmenting-path home/away balancer: guarantees exact 4H / 4A for every club
  const targetHome = Math.floor(maxRounds / 2);
  for (let iter = 0; iter < n * 2; iter++) {
    const excessTeam = ordered.find((id) => (homeCount.get(id) ?? 0) > targetHome);
    if (!excessTeam) break;
    // BFS along directed edges (home -> away) from excessTeam to any deficitTeam (homeCount < targetHome)
    const visited = new Set<string>([excessTeam]);
    const parentMatch = new Map<string, { prevTeam: string; matchIdx: number }>();
    const queue: string[] = [excessTeam];
    let foundDeficit: string | null = null;

    let bfsIter = 0;
    const maxBfsIterations = Math.max(256, n * 4);
    while (queue.length > 0 && !foundDeficit && bfsIter < maxBfsIterations) {
      bfsIter++;
      const cur = queue.shift()!;
      for (let mIdx = 0; mIdx < matches.length; mIdx++) {
        const m = matches[mIdx];
        if (m.homeClubId !== cur || visited.has(m.awayClubId)) continue;
        visited.add(m.awayClubId);
        parentMatch.set(m.awayClubId, { prevTeam: cur, matchIdx: mIdx });
        if ((homeCount.get(m.awayClubId) ?? 0) < targetHome) {
          foundDeficit = m.awayClubId;
          break;
        }
        queue.push(m.awayClubId);
      }
    }

    if (!foundDeficit) break;
    let node = foundDeficit;
    let walkIter = 0;
    const maxWalkIterations = n + 4;
    while (node !== excessTeam && walkIter < maxWalkIterations) {
      walkIter++;
      const step = parentMatch.get(node);
      if (!step) break;
      const m = matches[step.matchIdx];
      const oldHome = m.homeClubId;
      const oldAway = m.awayClubId;
      m.homeClubId = oldAway;
      m.awayClubId = oldHome;
      homeCount.set(oldHome, (homeCount.get(oldHome) ?? 0) - 1);
      homeCount.set(oldAway, (homeCount.get(oldAway) ?? 0) + 1);
      node = step.prevTeam;
    }
  }

  return matches;
}

/**
 * Generates 4-team round-robin group stage matches (3 matchdays per group, 6 matches per group)
 */
function buildGroupStageFixtures(
  cupId: CupCompetitionId,
  season: number,
  groups: Array<{ key: string; teamIds: string[] }>,
  baseStartISO: string,
  dayGap = 4,
): CupMatch[] {
  const pairings: Array<[number, number, number]> = [
    // [matchday, idxA, idxB]
    [1, 0, 1],
    [1, 2, 3],
    [2, 0, 2],
    [2, 3, 1],
    [3, 3, 0],
    [3, 1, 2],
  ];
  const matches: CupMatch[] = [];
  let slotCounter = 0;

  for (const grp of groups) {
    if (grp.teamIds.length < 4) continue;
    for (const [md, ia, ib] of pairings) {
      const matchDate = addDaysLocal(baseStartISO, (md - 1) * dayGap);
      matches.push({
        id: `cup_${cupId.toLowerCase()}_s${season}_grp_${grp.key}_md${md}_${ia}_${ib}`,
        cupId,
        season,
        round: 'GROUP_STAGE',
        slotIndex: slotCounter++,
        date: matchDate,
        homeClubId: grp.teamIds[ia],
        awayClubId: grp.teamIds[ib],
        played: false,
        matchday: md,
        groupKey: grp.key,
        stageLabel: `Group ${grp.key} · MD ${md}`,
      });
    }
  }
  return matches;
}

function buildInitialTableRows(
  teamIds: string[],
  meta?: { groupKey?: string; regionKey?: 'EAST' | 'WEST' },
): CupTableRow[] {
  return teamIds.map((clubId) => ({
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    groupKey: meta?.groupKey,
    regionKey: meta?.regionKey,
  }));
}

export function sortCupTableRows(rows: CupTableRow[]): CupTableRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdDiff = (b.gf - b.ga) - (a.gf - a.ga);
    if (gdDiff !== 0) return gdDiff;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubId.localeCompare(b.clubId);
  });
}

function recomputeCupStandings(cup: CupTournament): CupTournament {
  if (cup.format === 'SWISS_36' || cup.format === 'EAST_WEST_24') {
    const baseRows = new Map<string, CupTableRow>();
    for (const r of cup.leaguePhaseStandings ?? []) {
      baseRows.set(r.clubId, {
        ...r,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        points: 0,
      });
    }
    for (const m of cup.matches) {
      if (m.round !== 'LEAGUE_PHASE' || !m.played) continue;
      const hg = m.homeGoals ?? 0;
      const ag = m.awayGoals ?? 0;
      const hr = baseRows.get(m.homeClubId);
      const ar = baseRows.get(m.awayClubId);
      if (hr) {
        hr.played += 1;
        hr.gf += hg;
        hr.ga += ag;
        if (hg > ag) {
          hr.won += 1;
          hr.points += 3;
        } else if (hg === ag) {
          hr.drawn += 1;
          hr.points += 1;
        } else {
          hr.lost += 1;
        }
      }
      if (ar) {
        ar.played += 1;
        ar.gf += ag;
        ar.ga += hg;
        if (ag > hg) {
          ar.won += 1;
          ar.points += 3;
        } else if (ag === hg) {
          ar.drawn += 1;
          ar.points += 1;
        } else {
          ar.lost += 1;
        }
      }
    }
    return {
      ...cup,
      leaguePhaseStandings: sortCupTableRows(Array.from(baseRows.values())),
    };
  }

  if (cup.format === 'CWC_32' || cup.format === 'WORLD_CUP_48') {
    const nextGroups: Record<string, CupTableRow[]> = {};
    for (const [gKey, rows] of Object.entries(cup.groupStandings ?? {})) {
      const map = new Map<string, CupTableRow>();
      for (const r of rows) {
        map.set(r.clubId, {
          ...r,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          gf: 0,
          ga: 0,
          points: 0,
        });
      }
      for (const m of cup.matches) {
        if (m.round !== 'GROUP_STAGE' || m.groupKey !== gKey || !m.played) continue;
        const hg = m.homeGoals ?? 0;
        const ag = m.awayGoals ?? 0;
        const hr = map.get(m.homeClubId);
        const ar = map.get(m.awayClubId);
        if (hr) {
          hr.played += 1;
          hr.gf += hg;
          hr.ga += ag;
          if (hg > ag) {
            hr.won += 1;
            hr.points += 3;
          } else if (hg === ag) {
            hr.drawn += 1;
            hr.points += 1;
          } else {
            hr.lost += 1;
          }
        }
        if (ar) {
          ar.played += 1;
          ar.gf += ag;
          ar.ga += hg;
          if (ag > hg) {
            ar.won += 1;
            ar.points += 3;
          } else if (ag === hg) {
            ar.drawn += 1;
            ar.points += 1;
          } else {
            ar.lost += 1;
          }
        }
      }
      nextGroups[gKey] = sortCupTableRows(Array.from(map.values()));
    }
    return {
      ...cup,
      groupStandings: nextGroups,
    };
  }

  return cup;
}

/**
 * Generates official 2026/2027 global competitions:
 * - DOMESTIC_CUP: User's nation domestic knockout cup (FA Cup, Copa del Rey, Piala Indonesia, etc.)
 * - EURO_CHAMPIONS (UCL): Official 36-club Swiss League Phase (8 MD, 4H/4A) + 2-Leg Play-off (9-24) + R16-Final
 * - EURO_CONTINENTAL (UEL): European secondary knockout cup
 * - ACL_ELITE (ACLE): Official 24-club East (12) & West (12) League Stage (8 MD each) + Top 8/region R16-Final
 * - ACL_TWO: AFC secondary knockout cup
 * - CLUB_WORLD_CUP: Official 32-club quadrennial format (8 groups of 4 + R16-Final)
 * - FIFA_WORLD_CUP: Official 48-nation tournament (12 groups of 4 + 24 top-2 + 8 best 3rd -> R32-Final)
 */
export function generateGlobalSeasonCups(
  clubs: Record<string, Club>,
  season: number,
  seasonStartISO: string,
  userClubId: string,
  leagueFixtures?: Fixture[],
): Partial<Record<CupCompetitionId, CupTournament>> {
  const allClubs = Object.values(clubs);
  const userClub = clubs[userClubId];
  const userNationId = userClub?.nationId ?? 'ENG';
  const userNation = getNationById(userNationId);

  const euroClubs = allClubs
    .filter((c) => (c.confederation === 'EUROPE' || c.region === 'EUROPE') && c.division === 1)
    .sort((a, b) => b.reputation - a.reputation);
  const westAsiaNations = new Set<NationId>(['KSA', 'QAT']);
  const asiaTier1 = allClubs
    .filter(
      (c) =>
        (c.confederation === 'ASIA' || c.region === 'ASIA' || c.region === 'INDONESIA') &&
        c.division === 1,
    )
    .sort((a, b) => b.reputation - a.reputation);
  const americasClubs = allClubs
    .filter((c) => c.confederation === 'SOUTH_AMERICA' || c.confederation === 'NORTH_AMERICA' || c.region === 'AMERICAS')
    .sort((a, b) => b.reputation - a.reputation);

  const cups: Partial<Record<CupCompetitionId, CupTournament>> = {};

  // 1. User Nation Domestic Cup
  const nationClubs = allClubs
    .filter((c) => c.nationId === userNationId)
    .sort((a, b) => b.reputation - a.reputation);
  const domSize = nationClubs.length >= 32 ? 32 : nationClubs.length >= 16 ? 16 : 8;
  const domPool: Club[] = [];
  if (userClub) domPool.push(userClub);
  for (const c of nationClubs) {
    if (domPool.length >= domSize) break;
    if (!domPool.some((x) => x.id === c.id)) domPool.push(c);
  }
  if (domPool.length < domSize) {
    for (const c of [...allClubs].sort((a, b) => b.reputation - a.reputation)) {
      if (domPool.length >= domSize) break;
      if (!domPool.some((x) => x.id === c.id)) domPool.push(c);
    }
  }
  const domStartRound: CupRoundName = domSize === 32 ? 'R32' : domSize === 16 ? 'R16' : 'QF';
  const domScale = Math.max(0.25, userNation.tier1.baseBudgetEur / 25_000_000);
  cups.DOMESTIC_CUP = {
    id: 'DOMESTIC_CUP',
    nameId: userNation.domesticCupNameId,
    nameEn: userNation.domesticCupNameEn,
    season,
    format: 'KNOCKOUT',
    currentRound: domStartRound,
    matches: buildBracketMatches(
      'DOMESTIC_CUP',
      season,
      domStartRound,
      getRoundDate(seasonStartISO, 'DOMESTIC_CUP', domStartRound),
      seededShuffle(domPool.slice(0, domSize).map((c) => c.id), season * 7919 + 31),
    ),
    prizeMoneyByRound: {
      R32: eurToBase(Math.round(180_000 * domScale)),
      R16: eurToBase(Math.round(400_000 * domScale)),
      QF: eurToBase(Math.round(900_000 * domScale)),
      SF: eurToBase(Math.round(2_000_000 * domScale)),
      FINAL: eurToBase(Math.round(5_000_000 * domScale)),
    },
  };

  // 2. UEFA Champions League — Official 36-Club Swiss League Phase (8 MD, 4H/4A)
  if (euroClubs.length >= 16) {
    const useSwiss36 = euroClubs.length >= 36;
    const uclSize = useSwiss36 ? 36 : 16;
    const uclPool = euroClubs.slice(0, uclSize);
    if (
      userClub &&
      userClub.confederation === 'EUROPE' &&
      userClub.division === 1 &&
      userClub.reputation >= 80 &&
      !uclPool.some((c) => c.id === userClub.id)
    ) {
      uclPool[uclPool.length - 1] = userClub;
    }
    const uclIds = uclPool.map((c) => c.id);
    if (useSwiss36) {
      cups.EURO_CHAMPIONS = {
        id: 'EURO_CHAMPIONS',
        nameId: 'UEFA Champions League',
        nameEn: 'UEFA Champions League',
        season,
        format: 'SWISS_36',
        currentRound: 'LEAGUE_PHASE',
        matches: buildSwissLeaguePhaseFixtures(
          'EURO_CHAMPIONS',
          season,
          uclIds,
          seasonStartISO,
          8,
          season * 4421 + 19,
        ),
        leaguePhaseStandings: buildInitialTableRows(uclIds),
        prizeMoneyByRound: {
          LEAGUE_PHASE: eurToBase(2_100_000),
          KNOCKOUT_PLAYOFF: eurToBase(3_500_000),
          R16: eurToBase(11_000_000),
          QF: eurToBase(12_500_000),
          SF: eurToBase(15_000_000),
          FINAL: eurToBase(25_000_000),
        },
      };
    } else {
      cups.EURO_CHAMPIONS = {
        id: 'EURO_CHAMPIONS',
        nameId: 'UEFA Champions League',
        nameEn: 'UEFA Champions League',
        season,
        format: 'KNOCKOUT',
        currentRound: 'R16',
        matches: buildBracketMatches(
          'EURO_CHAMPIONS',
          season,
          'R16',
          getRoundDate(seasonStartISO, 'EURO_CHAMPIONS', 'R16'),
          seededShuffle(uclIds, season * 4421 + 19),
        ),
        prizeMoneyByRound: {
          R16: eurToBase(11_000_000),
          QF: eurToBase(12_500_000),
          SF: eurToBase(15_000_000),
          FINAL: eurToBase(25_000_000),
        },
      };
    }

    // 3. UEFA Europa League (next 16 European clubs)
    const uelCandidates = euroClubs.filter((c) => !uclIds.includes(c.id));
    if (uelCandidates.length >= 8) {
      const uelSize = uelCandidates.length >= 16 ? 16 : 8;
      const uelPool = uelCandidates.slice(0, uelSize);
      if (
        userClub &&
        userClub.confederation === 'EUROPE' &&
        userClub.division === 1 &&
        !uclIds.includes(userClub.id) &&
        !uelPool.some((c) => c.id === userClub.id)
      ) {
        uelPool[uelPool.length - 1] = userClub;
      }
      const uelStart: CupRoundName = uelSize === 16 ? 'R16' : 'QF';
      cups.EURO_CONTINENTAL = {
        id: 'EURO_CONTINENTAL',
        nameId: 'UEFA Europa League',
        nameEn: 'UEFA Europa League',
        season,
        format: 'KNOCKOUT',
        currentRound: uelStart,
        matches: buildBracketMatches(
          'EURO_CONTINENTAL',
          season,
          uelStart,
          getRoundDate(seasonStartISO, 'EURO_CONTINENTAL', uelStart),
          seededShuffle(uelPool.map((c) => c.id), season * 5113 + 47),
        ),
        prizeMoneyByRound: {
          R16: eurToBase(2_200_000),
          QF: eurToBase(4_500_000),
          SF: eurToBase(7_500_000),
          FINAL: eurToBase(13_000_000),
        },
      };
    }
  }

  // 4. AFC Champions League Elite — Official 24-Club East (12) / West (12) League Stage (8 MD each)
  const westAsiaClubs = asiaTier1.filter((c) => c.nationId && westAsiaNations.has(c.nationId));
  const eastAsiaClubs = asiaTier1.filter((c) => !c.nationId || !westAsiaNations.has(c.nationId));
  if (westAsiaClubs.length >= 12 && eastAsiaClubs.length >= 12) {
    const west12 = westAsiaClubs.slice(0, 12);
    const east12 = eastAsiaClubs.slice(0, 12);
    if (userClub && userClub.confederation === 'ASIA' && userClub.division === 1) {
      const isUserWest = Boolean(userClub.nationId && westAsiaNations.has(userClub.nationId));
      const targetRegion = isUserWest ? west12 : east12;
      if (userClub.reputation >= 69 && !targetRegion.some((c) => c.id === userClub.id)) {
        targetRegion[targetRegion.length - 1] = userClub;
      }
    }
    const westIds = west12.map((c) => c.id);
    const eastIds = east12.map((c) => c.id);
    const acleIds = new Set([...westIds, ...eastIds]);

    const westMatches = buildSwissLeaguePhaseFixtures(
      'ACL_ELITE',
      season,
      westIds,
      seasonStartISO,
      8,
      season * 3571 + 97,
      'WEST',
    );
    const eastMatches = buildSwissLeaguePhaseFixtures(
      'ACL_ELITE',
      season,
      eastIds,
      seasonStartISO,
      8,
      season * 3571 + 193,
      'EAST',
    );
    const combinedMatches = [...eastMatches, ...westMatches].map((m, idx) => ({
      ...m,
      slotIndex: idx,
    }));

    cups.ACL_ELITE = {
      id: 'ACL_ELITE',
      nameId: 'AFC Champions League Elite',
      nameEn: 'AFC Champions League Elite',
      season,
      format: 'EAST_WEST_24',
      currentRound: 'LEAGUE_PHASE',
      matches: combinedMatches,
      leaguePhaseStandings: [
        ...buildInitialTableRows(eastIds, { regionKey: 'EAST' }),
        ...buildInitialTableRows(westIds, { regionKey: 'WEST' }),
      ],
      prizeMoneyByRound: {
        LEAGUE_PHASE: eurToBase(450_000),
        R16: eurToBase(900_000),
        QF: eurToBase(1_800_000),
        SF: eurToBase(3_500_000),
        FINAL: eurToBase(10_000_000),
      },
    };

    // 5. AFC Champions League Two (next 16 Asian clubs)
    const acl2Candidates = asiaTier1.filter((c) => !acleIds.has(c.id));
    if (acl2Candidates.length >= 8) {
      const acl2Size = acl2Candidates.length >= 16 ? 16 : 8;
      const acl2Pool = acl2Candidates.slice(0, acl2Size);
      if (
        userClub &&
        userClub.confederation === 'ASIA' &&
        userClub.division === 1 &&
        !acleIds.has(userClub.id) &&
        !acl2Pool.some((c) => c.id === userClub.id)
      ) {
        acl2Pool[acl2Pool.length - 1] = userClub;
      }
      const acl2Start: CupRoundName = acl2Size === 16 ? 'R16' : 'QF';
      cups.ACL_TWO = {
        id: 'ACL_TWO',
        nameId: 'AFC Champions League Two',
        nameEn: 'AFC Champions League Two',
        season,
        format: 'KNOCKOUT',
        currentRound: acl2Start,
        matches: buildBracketMatches(
          'ACL_TWO',
          season,
          acl2Start,
          getRoundDate(seasonStartISO, 'ACL_TWO', acl2Start),
          seededShuffle(acl2Pool.map((c) => c.id), season * 2999 + 61),
        ),
        prizeMoneyByRound: {
          R16: eurToBase(420_000),
          QF: eurToBase(850_000),
          SF: eurToBase(1_600_000),
          FINAL: eurToBase(3_200_000),
        },
      };
    }
  } else if (asiaTier1.length >= 8) {
    const acleSize = asiaTier1.length >= 16 ? 16 : 8;
    const acleStart: CupRoundName = acleSize === 16 ? 'R16' : 'QF';
    cups.ACL_ELITE = {
      id: 'ACL_ELITE',
      nameId: 'AFC Champions League Elite',
      nameEn: 'AFC Champions League Elite',
      season,
      format: 'KNOCKOUT',
      currentRound: acleStart,
      matches: buildBracketMatches(
        'ACL_ELITE',
        season,
        acleStart,
        getRoundDate(seasonStartISO, 'ACL_ELITE', acleStart),
        seededShuffle(asiaTier1.slice(0, acleSize).map((c) => c.id), season * 3571 + 97),
      ),
      prizeMoneyByRound: {
        R16: eurToBase(900_000),
        QF: eurToBase(1_800_000),
        SF: eurToBase(3_500_000),
        FINAL: eurToBase(10_000_000),
      },
    };
  }

  // 6. FIFA Club World Cup — Official 32-Club Quadrennial Format (8 Groups of 4 + R16..Final)
  const isCwcSeason = (season - 1) % 4 === 0;
  if (isCwcSeason && allClubs.length >= 32) {
    const cwcPicked: Club[] = [];
    const addUnique = (list: Club[], limit: number) => {
      let added = 0;
      for (const c of list) {
        if (added >= limit) break;
        if (!cwcPicked.some((x) => x.id === c.id)) {
          cwcPicked.push(c);
          added++;
        }
      }
    };
    const southAm = americasClubs.filter((c) => c.confederation === 'SOUTH_AMERICA');
    const northAm = americasClubs.filter((c) => c.confederation === 'NORTH_AMERICA');
    addUnique(euroClubs, 12);
    addUnique(southAm, 6);
    addUnique(asiaTier1, 4);
    addUnique(northAm, 4);
    addUnique([...allClubs].sort((a, b) => b.reputation - a.reputation), 32 - cwcPicked.length);

    if (userClub && userClub.division === 1 && userClub.reputation >= 78 && !cwcPicked.some((c) => c.id === userClub.id)) {
      cwcPicked[cwcPicked.length - 1] = userClub;
    }

    const shuffled32 = seededShuffle(cwcPicked.slice(0, 32), season * 6131 + 17);
    const groupLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const cwcGroups = groupLetters.map((key, idx) => ({
      key,
      teamIds: shuffled32.slice(idx * 4, idx * 4 + 4).map((c) => c.id),
    }));
    const cwcGroupStandings: Record<string, CupTableRow[]> = {};
    for (const g of cwcGroups) {
      cwcGroupStandings[g.key] = buildInitialTableRows(g.teamIds, { groupKey: g.key });
    }

    cups.CLUB_WORLD_CUP = {
      id: 'CLUB_WORLD_CUP',
      nameId: 'Piala Dunia Antarklub FIFA',
      nameEn: 'FIFA Club World Cup',
      season,
      format: 'CWC_32',
      quadrennialYear: 2025 + season,
      currentRound: 'GROUP_STAGE',
      matches: buildGroupStageFixtures(
        'CLUB_WORLD_CUP',
        season,
        cwcGroups,
        getRoundDate(seasonStartISO, 'CLUB_WORLD_CUP', 'GROUP_STAGE'),
        4,
      ),
      groupStandings: cwcGroupStandings,
      prizeMoneyByRound: {
        GROUP_STAGE: eurToBase(5_000_000),
        R16: eurToBase(8_500_000),
        QF: eurToBase(14_000_000),
        SF: eurToBase(22_000_000),
        FINAL: eurToBase(40_000_000),
      },
    };
  }

  // 7. FIFA World Cup — Official 48-Nation Format (12 Groups of 4 -> Top 2 + 8 Best 3rd -> R32..Final)
  const isWorldCupSeason = (season - 1) % 4 === 0;
  if (isWorldCupSeason) {
    const potSorted = [...FIFA_WORLD_CUP_48_TEAMS].sort((a, b) => b.rating - a.rating);
    const pot1 = seededShuffle(potSorted.slice(0, 12), season * 911 + 1);
    const pot2 = seededShuffle(potSorted.slice(12, 24), season * 911 + 2);
    const pot3 = seededShuffle(potSorted.slice(24, 36), season * 911 + 3);
    const pot4 = seededShuffle(potSorted.slice(36, 48), season * 911 + 4);
    const wcGroupKeys = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
    const wcGroups = wcGroupKeys.map((key, idx) => ({
      key,
      teamIds: [pot1[idx].id, pot2[idx].id, pot3[idx].id, pot4[idx].id],
    }));
    const wcGroupStandings: Record<string, CupTableRow[]> = {};
    for (const g of wcGroups) {
      wcGroupStandings[g.key] = buildInitialTableRows(g.teamIds, { groupKey: g.key });
    }
    const nationalTeams: Record<string, WorldCupNationTeam> = Object.fromEntries(
      FIFA_WORLD_CUP_48_TEAMS.map((t) => [t.id, t]),
    );

    cups.FIFA_WORLD_CUP = {
      id: 'FIFA_WORLD_CUP',
      nameId: 'Piala Dunia FIFA',
      nameEn: 'FIFA World Cup',
      season,
      format: 'WORLD_CUP_48',
      quadrennialYear: 2025 + season,
      isNationalTeams: true,
      nationalTeams,
      currentRound: 'GROUP_STAGE',
      matches: buildGroupStageFixtures(
        'FIFA_WORLD_CUP',
        season,
        wcGroups,
        getRoundDate(seasonStartISO, 'FIFA_WORLD_CUP', 'GROUP_STAGE'),
        4,
      ),
      groupStandings: wcGroupStandings,
      prizeMoneyByRound: {
        GROUP_STAGE: 0,
        R32: 0,
        R16: 0,
        QF: 0,
        SF: 0,
        FINAL: 0,
      },
    };
  }

  enforceMinimumFixtureSpacing(leagueFixtures ?? [], cups, MIN_FIXTURE_GAP_DAYS);
  return cups;
}

export function generateSeasonCups(
  clubs: Record<string, Club>,
  season: number,
  seasonStartISO: string,
  userClubId: string,
  leagueFixtures?: Fixture[],
): Record<CupCompetitionId, CupTournament> {
  return generateGlobalSeasonCups(clubs, season, seasonStartISO, userClubId, leagueFixtures) as Record<
    CupCompetitionId,
    CupTournament
  >;
}

export function resolvePenaltyShootout(
  homeClub: { id: string; reputation: number },
  awayClub: { id: string; reputation: number },
  seed: number,
): { penHome: number; penAway: number; winnerClubId: string } {
  const hBias = 0.5 + ((homeClub.reputation - awayClub.reputation) / 100) * 0.14;
  let penHome = 0;
  let penAway = 0;
  let s = seed >>> 0;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s & 0xffff) / 0xffff;
  };
  for (let kick = 0; kick < 5; kick++) {
    if (nextRand() < 0.72 + (hBias - 0.5) * 0.2) penHome++;
    if (nextRand() < 0.72 - (hBias - 0.5) * 0.2) penAway++;
  }
  let sdIter = 0;
  const maxSuddenDeathIterations = 24;
  while (penHome === penAway && sdIter < maxSuddenDeathIterations) {
    sdIter++;
    const hScore = nextRand() < 0.74;
    const aScore = nextRand() < 0.74;
    if (hScore) penHome++;
    if (aScore) penAway++;
  }
  if (penHome === penAway) {
    if (hBias >= 0.5) penHome++;
    else penAway++;
  }
  return {
    penHome,
    penAway,
    winnerClubId: penHome > penAway ? homeClub.id : awayClub.id,
  };
}

function simulateNationalTeamMatch(
  home: WorldCupNationTeam,
  away: WorldCupNationTeam,
  allowDraw: boolean,
  seed: number,
): { homeGoals: number; awayGoals: number; penHome?: number; penAway?: number; winnerClubId?: string } {
  let s = seed >>> 0;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return ((s >>> 8) & 0xffff) / 0xffff;
  };
  const diff = (home.rating - away.rating) / 14;
  const hExp = Math.max(0.25, 1.32 + diff * 0.65);
  const aExp = Math.max(0.25, 1.18 - diff * 0.65);
  const samplePoisson = (lambda: number) => {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= Math.max(1e-6, rng());
    } while (p > L && k < 7);
    return Math.max(0, k - 1);
  };
  const homeGoals = samplePoisson(hExp);
  const awayGoals = samplePoisson(aExp);

  if (homeGoals !== awayGoals) {
    return {
      homeGoals,
      awayGoals,
      winnerClubId: homeGoals > awayGoals ? home.id : away.id,
    };
  }
  if (allowDraw) {
    return { homeGoals, awayGoals };
  }
  const pen = resolvePenaltyShootout(
    { id: home.id, reputation: home.rating },
    { id: away.id, reputation: away.rating },
    seed + 313,
  );
  return {
    homeGoals,
    awayGoals,
    penHome: pen.penHome,
    penAway: pen.penAway,
    winnerClubId: pen.winnerClubId,
  };
}

export function cupMatchToFixture(match: CupMatch, homeClub: Club): Fixture {
  return {
    id: match.id,
    season: match.season,
    week: 0,
    date: match.date,
    tier: homeClub.tier,
    group: homeClub.group,
    worldLeagueId: homeClub.worldLeagueId,
    nationId: homeClub.nationId,
    homeClubId: match.homeClubId,
    awayClubId: match.awayClubId,
    played: match.played,
    homeGoals: match.homeGoals ?? 0,
    awayGoals: match.awayGoals ?? 0,
    matchRecordId: match.matchRecordId,
    cupId: match.cupId,
    cupRound: match.round,
    cupMatchId: match.id,
    penHome: match.penHome,
    penAway: match.penAway,
  };
}

export function getUserNextCupMatch(career: CareerState): CupMatch | null {
  if (!career.cups) return null;
  const upcoming: CupMatch[] = [];
  for (const cup of Object.values(career.cups)) {
    if (!cup || cup.isNationalTeams) continue;
    for (const m of cup.matches) {
      if (!m.played && (m.homeClubId === career.userClubId || m.awayClubId === career.userClubId)) {
        upcoming.push(m);
      }
    }
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  return upcoming[0] ?? null;
}

function isDrawAllowedForCupMatch(match: CupMatch): boolean {
  if (match.round === 'LEAGUE_PHASE' || match.round === 'GROUP_STAGE') return true;
  if (match.round === 'KNOCKOUT_PLAYOFF' && match.leg === 1) return true;
  return false;
}

/**
 * Resolves 2-legged KNOCKOUT_PLAYOFF winner on aggregate (with shootout if tied)
 */
function resolveTwoLeggedPlayoffWinners(
  cup: CupTournament,
  clubs: Record<string, Club>,
): string[] {
  const poMatches = cup.matches.filter((m) => m.round === 'KNOCKOUT_PLAYOFF');
  const byTie = new Map<string, CupMatch[]>();
  for (const m of poMatches) {
    const k = m.tieId ?? `slot_${m.slotIndex}`;
    const arr = byTie.get(k) ?? [];
    arr.push(m);
    byTie.set(k, arr);
  }
  const winners: string[] = [];
  const orderedTies = Array.from(byTie.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  for (const [, legs] of orderedTies) {
    const leg1 = legs.find((l) => l.leg === 1) ?? legs[0];
    const leg2 = legs.find((l) => l.leg === 2);
    if (!leg1 || !leg1.played) continue;
    if (!leg2) {
      if (leg1.winnerClubId) winners.push(leg1.winnerClubId);
      continue;
    }
    if (!leg2.played) continue;
    // Leg 1: A (home) vs B (away); Leg 2: B (home) vs A (away)
    const teamA = leg1.homeClubId;
    const teamB = leg1.awayClubId;
    const aggA = (leg1.homeGoals ?? 0) + (leg2.awayGoals ?? 0);
    const aggB = (leg1.awayGoals ?? 0) + (leg2.homeGoals ?? 0);
    if (aggA > aggB) {
      leg2.winnerClubId = teamA;
      winners.push(teamA);
    } else if (aggB > aggA) {
      leg2.winnerClubId = teamB;
      winners.push(teamB);
    } else if (leg2.winnerClubId) {
      winners.push(leg2.winnerClubId);
    } else {
      const cA = clubs[teamA] ?? { id: teamA, reputation: 75 };
      const cB = clubs[teamB] ?? { id: teamB, reputation: 75 };
      const pen = resolvePenaltyShootout(cB, cA, leg2.slotIndex * 113 + cup.season * 19);
      leg2.penHome = pen.penHome;
      leg2.penAway = pen.penAway;
      leg2.winnerClubId = pen.winnerClubId;
      winners.push(pen.winnerClubId);
    }
  }
  return winners;
}

function spaceNewlyGeneratedCupMatches(
  cup: CupTournament,
  newMatches: CupMatch[],
  minFloorISO: string,
  leagueFixtures?: Fixture[],
  allCups?: Partial<Record<CupCompetitionId, CupTournament>>,
): CupMatch[] {
  if (cup.isNationalTeams || newMatches.length === 0) return newMatches;
  const mergedCups: Partial<Record<CupCompetitionId, CupTournament>> = {
    ...(allCups ?? {}),
    [cup.id]: cup,
  };
  const occupied = buildClubOccupiedDatesMap(leagueFixtures ?? [], mergedCups);
  const leg1DayByTie = new Map<string, number>();

  const ordered = [...newMatches].sort(
    (a, b) => (a.leg ?? 1) - (b.leg ?? 1) || a.slotIndex - b.slotIndex,
  );

  for (const m of ordered) {
    let floorISO = minFloorISO;
    if (m.tieId && m.leg === 2) {
      const l1 = leg1DayByTie.get(m.tieId);
      if (l1 !== undefined) {
        const l2Floor = epochDayToISO(l1 + MIN_FIXTURE_GAP_DAYS);
        if (l2Floor > floorISO) floorISO = l2Floor;
      }
    }
    const preferred = m.date >= floorISO ? m.date : floorISO;
    const spaced = findNextSpacedDateForMatch(
      preferred,
      m.homeClubId,
      m.awayClubId,
      occupied,
      MIN_FIXTURE_GAP_DAYS,
      floorISO,
    );
    m.date = spaced;
    const chosenDay = isoToEpochDay(spaced);
    addOccupiedDay(occupied, m.homeClubId, chosenDay);
    addOccupiedDay(occupied, m.awayClubId, chosenDay);
    if (m.tieId && m.leg === 1) {
      leg1DayByTie.set(m.tieId, chosenDay);
    }
  }
  return newMatches;
}

function advanceCupRoundIfComplete(
  rawCup: CupTournament,
  clubs: Record<string, Club>,
  seasonStartISO: string,
  leagueFixtures?: Fixture[],
  allCups?: Partial<Record<CupCompetitionId, CupTournament>>,
): { updatedCup: CupTournament; championEvent?: { winnerId: string; runnerUpId: string } } {
  const cup = recomputeCupStandings(rawCup);
  const roundMatches = cup.matches
    .filter((m) => m.round === cup.currentRound)
    .sort((a, b) => a.slotIndex - b.slotIndex);

  if (roundMatches.length === 0 || roundMatches.some((m) => !m.played)) {
    return { updatedCup: cup };
  }

  // FINAL complete
  if (cup.currentRound === 'FINAL') {
    const fin = roundMatches[0];
    if (!fin.winnerClubId) return { updatedCup: cup };
    const winnerId = fin.winnerClubId;
    const runnerUpId = winnerId === fin.homeClubId ? fin.awayClubId : fin.homeClubId;
    return {
      updatedCup: {
        ...cup,
        championClubId: winnerId,
        runnerUpClubId: runnerUpId,
      },
      championEvent: { winnerId, runnerUpId },
    };
  }

  const nextRound = getNextRound(cup);
  if (!nextRound) return { updatedCup: cup };
  if (cup.matches.some((m) => m.round === nextRound)) return { updatedCup: cup };

  const lastPlayedDate = roundMatches.reduce(
    (latest, m) => (m.date > latest ? m.date : latest),
    roundMatches[0].date,
  );
  const minRoundFloorISO = addDaysLocal(lastPlayedDate, MIN_FIXTURE_GAP_DAYS);
  const rawNextDate = getRoundDate(seasonStartISO, cup.id, nextRound);
  const preferredWeekday =
    cup.id === 'FIFA_WORLD_CUP' || cup.id === 'CLUB_WORLD_CUP'
      ? undefined
      : cup.id === 'DOMESTIC_CUP' || cup.id === 'PIALA_INDONESIA' || cup.id === 'EURO_CONTINENTAL' || cup.id === 'ACL_TWO'
      ? 3
      : 2;
  const flooredDate = rawNextDate >= minRoundFloorISO ? rawNextDate : minRoundFloorISO;
  const nextDate =
    preferredWeekday !== undefined
      ? findNextNonFifaWeekdayISO(flooredDate, preferredWeekday)
      : flooredDate;

  // Format-specific progression transitions:
  // 1) UCL SWISS_36: LEAGUE_PHASE -> 2-legged KNOCKOUT_PLAYOFF (ranks 9..24)
  if (cup.format === 'SWISS_36' && cup.currentRound === 'LEAGUE_PHASE' && nextRound === 'KNOCKOUT_PLAYOFF') {
    const table = sortCupTableRows(cup.leaguePhaseStandings ?? []);
    const playoffTeams = table.slice(8, 24).map((r) => r.clubId); // 16 teams (ranks 9-24)
    if (playoffTeams.length < 16) return { updatedCup: cup };

    const leg1Date = nextDate;
    const leg2Date = addDaysLocal(nextDate, 7);
    const poMatches: CupMatch[] = [];
    for (let i = 0; i < 8; i++) {
      const seeded = playoffTeams[i]; // ranks 9..16 (home in Leg 2)
      const unseeded = playoffTeams[15 - i]; // ranks 24..17 (home in Leg 1)
      const tieId = `po_${i}`;
      poMatches.push({
        id: `cup_${cup.id.toLowerCase()}_s${cup.season}_po_${i}_l1`,
        cupId: cup.id,
        season: cup.season,
        round: 'KNOCKOUT_PLAYOFF',
        slotIndex: i * 2,
        date: leg1Date,
        homeClubId: unseeded,
        awayClubId: seeded,
        played: false,
        leg: 1,
        tieId,
        stageLabel: 'Play-off Leg 1',
      });
      poMatches.push({
        id: `cup_${cup.id.toLowerCase()}_s${cup.season}_po_${i}_l2`,
        cupId: cup.id,
        season: cup.season,
        round: 'KNOCKOUT_PLAYOFF',
        slotIndex: i * 2 + 1,
        date: leg2Date,
        homeClubId: seeded,
        awayClubId: unseeded,
        played: false,
        leg: 2,
        tieId,
        stageLabel: 'Play-off Leg 2',
      });
    }
    const spacedPo = spaceNewlyGeneratedCupMatches(cup, poMatches, minRoundFloorISO, leagueFixtures, allCups);
    return {
      updatedCup: {
        ...cup,
        currentRound: 'KNOCKOUT_PLAYOFF',
        matches: [...cup.matches, ...spacedPo],
      },
    };
  }

  // 2) UCL SWISS_36: KNOCKOUT_PLAYOFF -> R16 (Top 8 vs 8 Play-off Winners)
  if (cup.format === 'SWISS_36' && cup.currentRound === 'KNOCKOUT_PLAYOFF' && nextRound === 'R16') {
    const table = sortCupTableRows(cup.leaguePhaseStandings ?? []);
    const top8 = table.slice(0, 8).map((r) => r.clubId);
    const poWinners = resolveTwoLeggedPlayoffWinners(cup, clubs);
    if (top8.length < 8 || poWinners.length < 8) return { updatedCup: cup };
    const r16Teams: string[] = [];
    for (let i = 0; i < 8; i++) {
      r16Teams.push(top8[i], poWinners[7 - i]);
    }
    const nextMatches = spaceNewlyGeneratedCupMatches(
      cup,
      buildBracketMatches(cup.id, cup.season, 'R16', nextDate, r16Teams),
      minRoundFloorISO,
      leagueFixtures,
      allCups,
    );
    return {
      updatedCup: {
        ...cup,
        currentRound: 'R16',
        matches: [...cup.matches, ...nextMatches],
      },
    };
  }

  // 3) ACL_ELITE EAST_WEST_24: LEAGUE_PHASE -> R16 (Top 8 East & Top 8 West)
  if (cup.format === 'EAST_WEST_24' && cup.currentRound === 'LEAGUE_PHASE' && nextRound === 'R16') {
    const eastTop8 = sortCupTableRows(
      (cup.leaguePhaseStandings ?? []).filter((r) => r.regionKey === 'EAST'),
    )
      .slice(0, 8)
      .map((r) => r.clubId);
    const westTop8 = sortCupTableRows(
      (cup.leaguePhaseStandings ?? []).filter((r) => r.regionKey === 'WEST'),
    )
      .slice(0, 8)
      .map((r) => r.clubId);
    if (eastTop8.length < 8 || westTop8.length < 8) return { updatedCup: cup };

    // East bracket on left half (slots 0..3), West bracket on right half (slots 4..7) => East vs West Final!
    const r16Teams = [
      eastTop8[0], eastTop8[7],
      eastTop8[3], eastTop8[4],
      eastTop8[1], eastTop8[6],
      eastTop8[2], eastTop8[5],
      westTop8[0], westTop8[7],
      westTop8[3], westTop8[4],
      westTop8[1], westTop8[6],
      westTop8[2], westTop8[5],
    ];
    const nextMatches = spaceNewlyGeneratedCupMatches(
      cup,
      buildBracketMatches(cup.id, cup.season, 'R16', nextDate, r16Teams),
      minRoundFloorISO,
      leagueFixtures,
      allCups,
    );
    return {
      updatedCup: {
        ...cup,
        currentRound: 'R16',
        matches: [...cup.matches, ...nextMatches],
      },
    };
  }

  // 4) FIFA Club World Cup (CWC_32): GROUP_STAGE (8 groups) -> R16 (Top 2 per group)
  if (cup.format === 'CWC_32' && cup.currentRound === 'GROUP_STAGE' && nextRound === 'R16') {
    const gs = cup.groupStandings ?? {};
    const pairs: Array<[string, string]> = [
      ['A', 'B'],
      ['C', 'D'],
      ['E', 'F'],
      ['G', 'H'],
    ];
    const r16Teams: string[] = [];
    for (const [g1, g2] of pairs) {
      const t1 = sortCupTableRows(gs[g1] ?? []);
      const t2 = sortCupTableRows(gs[g2] ?? []);
      if (t1[0] && t2[1]) r16Teams.push(t1[0].clubId, t2[1].clubId);
    }
    for (const [g1, g2] of pairs) {
      const t1 = sortCupTableRows(gs[g1] ?? []);
      const t2 = sortCupTableRows(gs[g2] ?? []);
      if (t2[0] && t1[1]) r16Teams.push(t2[0].clubId, t1[1].clubId);
    }
    if (r16Teams.length < 16) return { updatedCup: cup };
    const nextMatches = spaceNewlyGeneratedCupMatches(
      cup,
      buildBracketMatches(cup.id, cup.season, 'R16', nextDate, r16Teams),
      minRoundFloorISO,
      leagueFixtures,
      allCups,
    );
    return {
      updatedCup: {
        ...cup,
        currentRound: 'R16',
        matches: [...cup.matches, ...nextMatches],
      },
    };
  }

  // 5) FIFA World Cup (WORLD_CUP_48): GROUP_STAGE (12 groups) -> R32 (Top 2 per group = 24 + 8 best 3rd)
  if (cup.format === 'WORLD_CUP_48' && cup.currentRound === 'GROUP_STAGE' && nextRound === 'R32') {
    const gs = cup.groupStandings ?? {};
    const groupKeys = Object.keys(gs).sort();
    const winners: string[] = [];
    const runnersUp: string[] = [];
    const thirdRows: CupTableRow[] = [];

    for (const gk of groupKeys) {
      const sorted = sortCupTableRows(gs[gk] ?? []);
      if (sorted[0]) winners.push(sorted[0].clubId);
      if (sorted[1]) runnersUp.push(sorted[1].clubId);
      if (sorted[2]) thirdRows.push(sorted[2]);
    }
    const best8Thirds = sortCupTableRows(thirdRows)
      .slice(0, 8)
      .map((r) => r.clubId);

    const r32Teams: string[] = [];
    // 8 group winners vs 8 best 3rd-place teams
    for (let i = 0; i < 8; i++) {
      if (winners[i] && best8Thirds[i]) {
        r32Teams.push(winners[i], best8Thirds[i]);
      }
    }
    // 4 remaining group winners vs 4 runners-up
    for (let i = 0; i < 4; i++) {
      if (winners[8 + i] && runnersUp[i]) {
        r32Teams.push(winners[8 + i], runnersUp[i]);
      }
    }
    // Remaining 8 runners-up pair off (4 matches)
    for (let i = 4; i + 1 < runnersUp.length; i += 2) {
      r32Teams.push(runnersUp[i], runnersUp[i + 1]);
    }
    if (r32Teams.length < 32) return { updatedCup: cup };
    const nextMatches = buildBracketMatches(cup.id, cup.season, 'R32', nextDate, r32Teams);
    return {
      updatedCup: {
        ...cup,
        currentRound: 'R32',
        matches: [...cup.matches, ...nextMatches],
      },
    };
  }

  // Standard single-elimination knockout progression (R32 -> R16 -> QF -> SF -> FINAL)
  if (roundMatches.some((m) => !m.winnerClubId)) {
    return { updatedCup: cup };
  }
  const nextTeamIds: string[] = [];
  for (let i = 0; i + 1 < roundMatches.length; i += 2) {
    const w1 = roundMatches[i].winnerClubId!;
    const w2 = roundMatches[i + 1].winnerClubId!;
    if (!cup.isNationalTeams && (!clubs[w1] || !clubs[w2])) continue;
    nextTeamIds.push(w1, w2);
  }
  if (nextTeamIds.length < 2) return { updatedCup: cup };

  const nextMatches = spaceNewlyGeneratedCupMatches(
    cup,
    buildBracketMatches(cup.id, cup.season, nextRound, nextDate, nextTeamIds),
    minRoundFloorISO,
    leagueFixtures,
    allCups,
  );
  return {
    updatedCup: {
      ...cup,
      currentRound: nextRound,
      matches: [...cup.matches, ...nextMatches],
    },
  };
}

export function processCupMatchesForDate(
  career: CareerState,
  dateISO: string,
): {
  cups: Record<CupCompetitionId, CupTournament>;
  clubs: Record<string, Club>;
  newsItems: NewsArticle[];
} {
  const seasonStartISO = `${2025 + career.season}-08-01`;
  if (!career.cups) {
    return {
      cups: generateSeasonCups(career.clubs, career.season, seasonStartISO, career.userClubId, career.fixtures),
      clubs: career.clubs,
      newsItems: [],
    };
  }

  const nextCups: Partial<Record<CupCompetitionId, CupTournament>> = {};
  for (const [k, v] of Object.entries(career.cups)) {
    if (v) {
      nextCups[k as CupCompetitionId] = { ...v, matches: [...v.matches] };
    }
  }
  const nextClubs: Record<string, Club> = { ...career.clubs };
  const newsItems: NewsArticle[] = [];
  const playersByClub = indexPlayersByClub(career.players);

  for (const cupId of Object.keys(nextCups) as CupCompetitionId[]) {
    const cup = nextCups[cupId];
    if (!cup) continue;
    let changed = false;

    if (cup.isNationalTeams && cup.nationalTeams) {
      const ntMap = cup.nationalTeams;
      cup.matches = cup.matches.map((m) => {
        if (m.played || m.date > dateISO) return m;
        const home = ntMap[m.homeClubId];
        const away = ntMap[m.awayClubId];
        if (!home || !away) return m;
        changed = true;
        const allowDraw = isDrawAllowedForCupMatch(m);
        const sim = simulateNationalTeamMatch(
          home,
          away,
          allowDraw,
          m.slotIndex * 131 + career.season * 977 + dateISO.length * 17,
        );
        return {
          ...m,
          played: true,
          homeGoals: sim.homeGoals,
          awayGoals: sim.awayGoals,
          penHome: sim.penHome,
          penAway: sim.penAway,
          winnerClubId: sim.winnerClubId,
        };
      });

      if (changed) {
        const { updatedCup, championEvent } = advanceCupRoundIfComplete(cup, nextClubs, seasonStartISO);
        nextCups[cupId] = updatedCup;
        if (championEvent) {
          const champ = ntMap[championEvent.winnerId];
          const runner = ntMap[championEvent.runnerUpId];
          if (champ) {
            newsItems.push({
              id: `news_cup_champ_${cupId}_${career.season}`,
              date: dateISO,
              category: 'BIG_MATCH',
              importance: 'major',
              titleId: `${champ.name} Juara Piala Dunia FIFA ${cup.quadrennialYear ?? 2026}!`,
              titleEn: `${champ.name} Crowned FIFA World Cup ${cup.quadrennialYear ?? 2026} Champions!`,
              summaryId: `${champ.name} menjuarai Piala Dunia FIFA 48 negara usai menaklukkan ${runner?.name ?? 'lawan'} di partai final.`,
              summaryEn: `${champ.name} lifted the 48-nation FIFA World Cup trophy after defeating ${runner?.name ?? 'their rivals'} in the final.`,
              relatedClubIds: [],
              relatedPlayerIds: [],
            });
          }
        }
      }
      continue;
    }

    cup.matches = cup.matches.map((m) => {
      if (m.played || m.date > dateISO) return m;
      if (m.homeClubId === career.userClubId || m.awayClubId === career.userClubId) return m;
      const home = nextClubs[m.homeClubId];
      const away = nextClubs[m.awayClubId];
      if (!home || !away) return m;

      changed = true;
      const cupLastMatchMap = buildLastPlayedMatchDateByClubMap(career, m.date || dateISO);
      const sim = simulateBackgroundMatch(cupMatchToFixture(m, home), home, away, career.players, playersByClub, {
        homeRestDays: getRestDaysFromLastMatchMap(cupLastMatchMap, home.id, m.date || dateISO, 7),
        awayRestDays: getRestDaysFromLastMatchMap(cupLastMatchMap, away.id, m.date || dateISO, 7),
      });
      recordPlayedMatchDate(cupLastMatchMap, home.id, away.id, m.date || dateISO);
      applyQuickSimPhysicalEffects(career.players, sim, m, {
        homeClubId: m.homeClubId,
        awayClubId: m.awayClubId,
        playersByClub,
      });
      applyQuickSimInjuryEffects(career.players, sim, m, {
        date: m.date || dateISO,
        season: career.season,
        fixtureId: m.id,
        userClubId: career.userClubId,
        inbox: career.inbox,
      });
      recordBackgroundMatchForAwards(
        career,
        cupId,
        career.currentWeek,
        dateISO,
        home.id,
        away.id,
        sim.homeGoals,
        sim.awayGoals,
        sim.participants,
        sim.scorers,
      );

      const allowDraw = isDrawAllowedForCupMatch(m);
      let winnerClubId: string | undefined =
        sim.homeGoals > sim.awayGoals ? home.id : sim.awayGoals > sim.homeGoals ? away.id : undefined;
      let penHome: number | undefined;
      let penAway: number | undefined;

      if (!allowDraw && m.round === 'KNOCKOUT_PLAYOFF' && m.leg === 2 && m.tieId) {
        const leg1 = cup.matches.find((x) => x.tieId === m.tieId && x.leg === 1);
        const aggHome = (leg1?.awayGoals ?? 0) + sim.homeGoals;
        const aggAway = (leg1?.homeGoals ?? 0) + sim.awayGoals;
        if (aggHome > aggAway) winnerClubId = home.id;
        else if (aggAway > aggHome) winnerClubId = away.id;
        else {
          const pen = resolvePenaltyShootout(home, away, m.slotIndex * 97 + dateISO.length * 13 + sim.homeGoals);
          penHome = pen.penHome;
          penAway = pen.penAway;
          winnerClubId = pen.winnerClubId;
        }
      } else if (!allowDraw && sim.homeGoals === sim.awayGoals) {
        const pen = resolvePenaltyShootout(home, away, m.slotIndex * 97 + dateISO.length * 13 + sim.homeGoals);
        penHome = pen.penHome;
        penAway = pen.penAway;
        winnerClubId = pen.winnerClubId;
      }

      return {
        ...m,
        played: true,
        homeGoals: sim.homeGoals,
        awayGoals: sim.awayGoals,
        penHome,
        penAway,
        winnerClubId,
      };
    });

    if (changed) {
      const { updatedCup, championEvent } = advanceCupRoundIfComplete(
        cup,
        nextClubs,
        seasonStartISO,
        career.fixtures,
        nextCups,
      );
      nextCups[cupId] = updatedCup;

      if (championEvent) {
        finalizeCupTournamentAwards(career, cupId, dateISO, championEvent.winnerId);
        const champ = nextClubs[championEvent.winnerId];
        const runner = nextClubs[championEvent.runnerUpId];
        if (champ) {
          newsItems.push({
            id: `news_cup_champ_${cupId}_${career.season}`,
            date: dateISO,
            category: 'BIG_MATCH',
            importance: 'major',
            titleId: `${champ.name} Juara ${cup.nameId} Musim ${career.season}!`,
            titleEn: `${champ.name} Crowned ${cup.nameEn} Champions!`,
            summaryId: `${champ.name} mengangkat trofi ${cup.nameId} setelah menumbangkan ${runner?.name ?? 'lawan'} di partai final.`,
            summaryEn: `${champ.name} lifted the ${cup.nameEn} trophy after overcoming ${runner?.name ?? 'their rivals'} in the final.`,
            relatedClubIds: [champ.id, ...(runner ? [runner.id] : [])],
            relatedPlayerIds: [],
          });
        }
      }
    }
  }

  return {
    cups: nextCups as Record<CupCompetitionId, CupTournament>,
    clubs: nextClubs,
    newsItems,
  };
}

export function applyUserCupMatchResult(
  career: CareerState,
  cupMatch: CupMatch,
  record: MatchRecord,
): CareerState {
  if (!career.cups) return career;
  const cup = career.cups[cupMatch.cupId];
  if (!cup) return career;

  const homeClub = career.clubs[cupMatch.homeClubId];
  const awayClub = career.clubs[cupMatch.awayClubId];
  if (!homeClub || !awayClub) return career;

  const allowDraw = isDrawAllowedForCupMatch(cupMatch);
  let winnerClubId: string | undefined =
    record.homeGoals > record.awayGoals
      ? homeClub.id
      : record.awayGoals > record.homeGoals
      ? awayClub.id
      : undefined;
  let penHome: number | undefined;
  let penAway: number | undefined;

  if (!allowDraw && cupMatch.round === 'KNOCKOUT_PLAYOFF' && cupMatch.leg === 2 && cupMatch.tieId) {
    const leg1 = cup.matches.find((x) => x.tieId === cupMatch.tieId && x.leg === 1);
    const aggHome = (leg1?.awayGoals ?? 0) + record.homeGoals;
    const aggAway = (leg1?.homeGoals ?? 0) + record.awayGoals;
    if (aggHome > aggAway) winnerClubId = homeClub.id;
    else if (aggAway > aggHome) winnerClubId = awayClub.id;
    else {
      const pen = resolvePenaltyShootout(homeClub, awayClub, Date.now() % 100000);
      penHome = pen.penHome;
      penAway = pen.penAway;
      winnerClubId = pen.winnerClubId;
    }
  } else if (!allowDraw && record.homeGoals === record.awayGoals) {
    const pen = resolvePenaltyShootout(homeClub, awayClub, Date.now() % 100000);
    penHome = pen.penHome;
    penAway = pen.penAway;
    winnerClubId = pen.winnerClubId;
  }

  const updatedMatches = cup.matches.map((m) =>
    m.id === cupMatch.id
      ? {
          ...m,
          played: true,
          homeGoals: record.homeGoals,
          awayGoals: record.awayGoals,
          penHome,
          penAway,
          winnerClubId,
          matchRecordId: record.id,
        }
      : m,
  );

  // Only simulate other matches from the SAME matchday/date (don't fast-forward future league phase matchdays!)
  const cupWithUser: CupTournament = { ...cup, matches: updatedMatches };
  const resolvedMatches = cupWithUser.matches.map((m) => {
    if (m.played || m.round !== cupMatch.round) return m;
    if (cupMatch.matchday !== undefined && m.matchday !== cupMatch.matchday) return m;
    if (cupMatch.leg !== undefined && m.leg !== cupMatch.leg) return m;
    if (m.date > cupMatch.date) return m;

    const h = career.clubs[m.homeClubId];
    const a = career.clubs[m.awayClubId];
    if (!h || !a) return m;
    const cupUserLastMap = buildLastPlayedMatchDateByClubMap(career, m.date || cupMatch.date);
    const cupUserPlayersByClub = indexPlayersByClub(career.players);
    const sim = simulateBackgroundMatch(cupMatchToFixture(m, h), h, a, career.players, cupUserPlayersByClub, {
      homeRestDays: getRestDaysFromLastMatchMap(cupUserLastMap, h.id, m.date || cupMatch.date, 7),
      awayRestDays: getRestDaysFromLastMatchMap(cupUserLastMap, a.id, m.date || cupMatch.date, 7),
    });
    const mAllowDraw = isDrawAllowedForCupMatch(m);
    let wId: string | undefined =
      sim.homeGoals > sim.awayGoals ? h.id : sim.awayGoals > sim.homeGoals ? a.id : undefined;
    let pH: number | undefined;
    let pA: number | undefined;

    if (!mAllowDraw && m.round === 'KNOCKOUT_PLAYOFF' && m.leg === 2 && m.tieId) {
      const leg1 = cupWithUser.matches.find((x) => x.tieId === m.tieId && x.leg === 1);
      const aggH = (leg1?.awayGoals ?? 0) + sim.homeGoals;
      const aggA = (leg1?.homeGoals ?? 0) + sim.awayGoals;
      if (aggH > aggA) wId = h.id;
      else if (aggA > aggH) wId = a.id;
      else {
        const pen = resolvePenaltyShootout(h, a, m.slotIndex * 31 + 17);
        pH = pen.penHome;
        pA = pen.penAway;
        wId = pen.winnerClubId;
      }
    } else if (!mAllowDraw && sim.homeGoals === sim.awayGoals) {
      const pen = resolvePenaltyShootout(h, a, m.slotIndex * 31 + 17);
      pH = pen.penHome;
      pA = pen.penAway;
      wId = pen.winnerClubId;
    }

    return {
      ...m,
      played: true,
      homeGoals: sim.homeGoals,
      awayGoals: sim.awayGoals,
      penHome: pH,
      penAway: pA,
      winnerClubId: wId,
    };
  });

  const seasonStartISO = `${2025 + career.season}-08-01`;
  const { updatedCup, championEvent } = advanceCupRoundIfComplete(
    { ...cupWithUser, matches: resolvedMatches },
    career.clubs,
    seasonStartISO,
    career.fixtures,
    career.cups,
  );

  const userWon = winnerClubId === career.userClubId;
  const userDraw = allowDraw && record.homeGoals === record.awayGoals;
  const roundPrize = safeNonNegMoney(cup.prizeMoneyByRound[cupMatch.round] ?? eurToBase(350_000));
  const prize = safeNonNegMoney(
    userWon
      ? roundPrize
      : userDraw
      ? Math.round(roundPrize * 0.45)
      : Math.round(roundPrize * 0.25),
  );

  const userClub = career.clubs[career.userClubId];
  const updatedUserClub: Club = {
    ...userClub,
    boardConfidence: Math.max(10, Math.min(100, userClub.boardConfidence + (userWon ? 4 : userDraw ? 1 : -2))),
    finances: {
      ...userClub.finances,
      balance: safeSignedMoney(userClub.finances.balance + prize),
      ledger: [
        {
          id: `led_cup_${cupMatch.id}`,
          date: career.currentDate,
          category: 'Prize' as const,
          descriptionId: `Hadiah ${cup.nameId} (${CUP_ROUND_LABELS[cupMatch.round].id})`,
          descriptionEn: `${cup.nameEn} Prize (${CUP_ROUND_LABELS[cupMatch.round].en})`,
          amount: prize,
        },
        ...userClub.finances.ledger,
      ].slice(0, 60),
    },
  };
  sanitizeClubFinances(updatedUserClub);

  const updatedPlayers: Record<string, Player> = { ...career.players };
  for (const pr of record.playerRatings) {
    const p = updatedPlayers[pr.playerId];
    if (!p) continue;
    const isHomePr = pr.clubId === record.homeClubId;
    const concededPr = isHomePr ? record.awayGoals : record.homeGoals;
    const addCleanSheet = concededPr === 0 && (p.position === 'GK' || p.position === 'CB') ? 1 : 0;
    const yellows = pr.yellowCards ?? 0;
    const reds = pr.redCards ?? 0;
    const redBanAdd = reds > 0 ? (yellows >= 2 ? 1 : 2) : 0;
    updatedPlayers[pr.playerId] = {
      ...p,
      fitness: Math.max(48, Math.round(p.fitness - 16)),
      sharpness: Math.min(100, Math.round(p.sharpness + 5)),
      suspendedMatches: (p.suspendedMatches ?? 0) + redBanAdd,
      seasonStats: {
        ...p.seasonStats,
        apps: p.seasonStats.apps + 1,
        goals: p.seasonStats.goals + pr.goals,
        assists: p.seasonStats.assists + pr.assists,
        xG: Number((p.seasonStats.xG + (pr.xG ?? 0)).toFixed(2)),
        xA: Number((p.seasonStats.xA + (pr.xA ?? 0)).toFixed(2)),
        passesCompleted: p.seasonStats.passesCompleted + (pr.passesCompleted ?? 0),
        passesAttempted: p.seasonStats.passesAttempted + (pr.passesAttempted ?? 0),
        tacklesWon: p.seasonStats.tacklesWon + (pr.tacklesWon ?? 0),
        cleanSheets: p.seasonStats.cleanSheets + addCleanSheet,
        yellowCards: p.seasonStats.yellowCards + yellows,
        redCards: p.seasonStats.redCards + reds,
        ratingSum: Number((p.seasonStats.ratingSum + pr.rating).toFixed(2)),
        ratingCount: p.seasonStats.ratingCount + 1,
      },
    };
  }

  const penSuffix = penHome !== undefined && penAway !== undefined ? ` (Pen ${penHome}-${penAway})` : '';
  const summaryNews: NewsArticle = {
    id: `news_user_cup_${cupMatch.id}`,
    date: career.currentDate,
    category: 'BIG_MATCH',
    importance: 'major',
    titleId: allowDraw
      ? `${userClub.name} ${userWon ? 'Raih 3 Poin' : userDraw ? 'Berbagi Poin' : 'Takluk'} di ${cup.nameId} (${record.homeGoals}-${record.awayGoals})`
      : userWon
      ? `${userClub.name} Melaju di ${cup.nameId}! (${record.homeGoals}-${record.awayGoals}${penSuffix})`
      : `${userClub.name} Tersingkir dari ${cup.nameId} (${record.homeGoals}-${record.awayGoals}${penSuffix})`,
    titleEn: allowDraw
      ? `${userClub.name} ${userWon ? 'Claim 3 Points' : userDraw ? 'Share Points' : 'Fall Short'} in ${cup.nameEn} (${record.homeGoals}-${record.awayGoals})`
      : userWon
      ? `${userClub.name} Advance in ${cup.nameEn}! (${record.homeGoals}-${record.awayGoals}${penSuffix})`
      : `${userClub.name} Exit ${cup.nameEn} (${record.homeGoals}-${record.awayGoals}${penSuffix})`,
    summaryId: allowDraw
      ? `Hasil ${CUP_ROUND_LABELS[cupMatch.round].id} memperbarui klasemen fase kompetisi ${cup.nameId}.`
      : userWon
      ? `Kemenangan penting di babak ${CUP_ROUND_LABELS[cupMatch.round].id} memastikan tiket babak berikutnya plus hadiah tunai untuk klub.`
      : `Langkah ${userClub.name} terhenti di babak ${CUP_ROUND_LABELS[cupMatch.round].id}.`,
    summaryEn: allowDraw
      ? `This ${CUP_ROUND_LABELS[cupMatch.round].en} result updates the ${cup.nameEn} standings table.`
      : userWon
      ? `A decisive ${CUP_ROUND_LABELS[cupMatch.round].en} victory books passage to the next round and unlocks cup prize money.`
      : `${userClub.name}'s cup campaign ends at the ${CUP_ROUND_LABELS[cupMatch.round].en} stage.`,
    relatedClubIds: [homeClub.id, awayClub.id],
    relatedPlayerIds: [],
  };

  let nextManagerCareer = career.managerCareer;
  if (nextManagerCareer) {
    const isHomeUser = cupMatch.homeClubId === career.userClubId;
    const uGf = isHomeUser ? record.homeGoals : record.awayGoals;
    const uGa = isHomeUser ? record.awayGoals : record.homeGoals;
    const isDraw90 = uGf === uGa;
    const trophies = [...nextManagerCareer.trophies];
    let repDelta = userWon ? 2 : userDraw ? 0 : -1;
    let wonTrophy = false;

    if (championEvent && championEvent.winnerId === career.userClubId) {
      wonTrophy = true;
      repDelta += cup.id === 'CLUB_WORLD_CUP' ? 12 : cup.id === 'EURO_CHAMPIONS' || cup.id === 'ACL_ELITE' ? 10 : 6;
      trophies.unshift({
        id: `trophy_${cup.id}_s${career.season}`,
        season: career.season,
        competitionId: cup.id,
        titleId: `Juara ${cup.nameId}`,
        titleEn: `${cup.nameEn} Champion`,
        clubId: userClub.id,
        clubName: userClub.name,
        date: career.currentDate,
      });
    }

    const stints = nextManagerCareer.stints.map((st, idx) =>
      idx === nextManagerCareer!.stints.length - 1
        ? {
            ...st,
            matches: st.matches + 1,
            wins: st.wins + (uGf > uGa ? 1 : 0),
            draws: st.draws + (isDraw90 ? 1 : 0),
            losses: st.losses + (uGf < uGa ? 1 : 0),
            trophies: st.trophies + (wonTrophy ? 1 : 0),
          }
        : st,
    );

    nextManagerCareer = {
      ...nextManagerCareer,
      reputation: Math.max(10, Math.min(100, nextManagerCareer.reputation + repDelta)),
      totalMatches: nextManagerCareer.totalMatches + 1,
      totalWins: nextManagerCareer.totalWins + (uGf > uGa ? 1 : 0),
      totalDraws: nextManagerCareer.totalDraws + (isDraw90 ? 1 : 0),
      totalLosses: nextManagerCareer.totalLosses + (uGf < uGa ? 1 : 0),
      goalsFor: nextManagerCareer.goalsFor + uGf,
      goalsAgainst: nextManagerCareer.goalsAgainst + uGa,
      trophies,
      stints,
    };
  }

  const nextCareer: CareerState = {
    ...career,
    clubs: {
      ...career.clubs,
      [userClub.id]: updatedUserClub,
    },
    players: updatedPlayers,
    cups: {
      ...career.cups,
      [cupMatch.cupId]: updatedCup,
    },
    matchRecords: [record, ...career.matchRecords].slice(0, 40),
    newsFeed: [summaryNews, ...(career.newsFeed ?? [])].slice(0, 30),
    managerCareer: nextManagerCareer,
  };

  resolveAndApplyMatchMotm(nextCareer, record, cupMatch.cupId);
  if (championEvent) {
    finalizeCupTournamentAwards(
      nextCareer,
      cupMatch.cupId,
      career.currentDate,
      championEvent.winnerId,
      record,
    );
  }

  return nextCareer;
}
