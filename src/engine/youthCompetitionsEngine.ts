import {
  CareerState,
  Club,
  Player,
  PlayerAttributes,
  Position,
  SoeratinCupState,
  YouthCompetitionId,
  YouthCompetitionsState,
  YouthIntakeClass,
  YouthIntakeTrialist,
  YouthLeagueGroupKey,
  YouthLeagueState,
  YouthMatch,
  YouthStandingRow,
} from '../types/game';
import { getNationById } from '../data/globalLeagues';
import {
  generateAuthenticIndonesianName,
  generateProceduralNameForCountry,
  normalizeGlobalNameKey,
  normalizePlayerNameKey30,
  pickForeignNationalityForNation,
} from '../data/globalNameBanks';
import { addDaysISO } from './fmEngine';
import { computeClubStaffBonuses } from './staffEngine';
import { assignUniqueShirtNumber } from './transferEngine';
import { computeClubTierCaPa } from './playerAttributesEngine';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function seededRng(seedStr: string): () => number {
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SECONDARY_POS_MAP: Record<Position, Position[]> = {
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

const INTAKE_POSITIONS: Position[] = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];

const YOUTH_PERSONALITIES: Array<{ id: string; en: string; detBonus: number }> = [
  { id: 'Model Profesional', en: 'Model Professional', detBonus: 3 },
  { id: 'Sangat Ambisius', en: 'Highly Ambitious', detBonus: 2 },
  { id: 'Pekerja Keras', en: 'Resolute Worker', detBonus: 2 },
  { id: 'Kreatif & Berani', en: 'Flair & Driven', detBonus: 1 },
  { id: 'Pemimpin Muda', en: 'Born Leader', detBonus: 3 },
  { id: 'Tenang & Disiplin', en: 'Composed & Spirited', detBonus: 1 },
];

const ARCHETYPE_BY_POS: Record<Position, { id: string; en: string }> = {
  GK: { id: 'Sweeper Keeper Modern', en: 'Modern Sweeper Keeper' },
  CB: { id: 'Bek Tengah Ball-Playing', en: 'Ball-Playing Centre-Back' },
  LB: { id: 'Wing-Back Agresif', en: 'Attacking Wing-Back' },
  RB: { id: 'Full-Back Modern', en: 'Modern Full-Back' },
  DM: { id: 'Gelandang Jangkar Regista', en: 'Deep-Lying Anchor' },
  CM: { id: 'Box-to-Box Dinamis', en: 'Dynamic Box-to-Box' },
  AM: { id: 'Playmaker Nomor 10', en: 'Creative No. 10' },
  LW: { id: 'Inside Forward Cepat', en: 'Explosive Inside Forward' },
  RW: { id: 'Winger Pemotong Dalam', en: 'Inverted Touchline Winger' },
  ST: { id: 'Penyerang Tajam Lengkap', en: 'Clinical Complete Forward' },
};

function generateYouthAttrs(pos: Position, ca: number, rng: () => number, detBonus = 0): PlayerAttributes {
  const base = 3.2 + (ca / 100) * 14.2;
  const jitter = () => (rng() - 0.5) * 4.2;
  const val = (bonus = 0) => clamp(Math.round(base + bonus + jitter()), 3, 20);
  const isGK = pos === 'GK';
  const isCB = pos === 'CB';
  const isFB = pos === 'LB' || pos === 'RB';
  const isDM = pos === 'DM';
  const isCM = pos === 'CM';
  const isAM = pos === 'AM';
  const isW = pos === 'LW' || pos === 'RW';
  const isST = pos === 'ST';

  return {
    finishing: val(isST ? 3.2 : isW || isAM ? 1.6 : isGK ? -6 : -2),
    passing: val(isCM || isAM || isDM ? 2.4 : isFB || isW ? 1.0 : isGK ? -2 : 0),
    dribbling: val(isW || isAM ? 3.0 : isST || isCM ? 1.2 : isGK ? -6 : -1.5),
    tackling: val(isCB || isDM ? 3.1 : isFB ? 2.1 : isCM ? 0.8 : isGK ? -5 : -3.5),
    crossing: val(isFB || isW ? 2.7 : isCM || isAM ? 0.5 : isGK ? -6 : -2),
    firstTouch: val(isAM || isST || isCM ? 2.0 : isW ? 1.4 : isGK ? -3 : 0),
    longShots: val(isAM || isCM ? 1.6 : isST || isW ? 0.9 : isGK ? -6 : -1.5),
    vision: val(isAM || isCM ? 2.6 : isDM ? 1.5 : isW ? 1.0 : isGK ? -2 : -0.5),
    decisions: val(isDM || isCB || isCM ? 1.6 : 0.6),
    positioning: val(isCB || isDM || isGK ? 2.6 : isFB ? 1.4 : -1),
    offTheBall: val(isST || isW || isAM ? 2.7 : isCM ? 1.0 : isGK ? -6 : -1.5),
    workRate: val(isCM || isFB || isDM ? 2.0 : 0.6),
    determination: clamp(Math.round(10 + rng() * 7 + detBonus), 8, 20),
    composure: val(isST || isCB || isGK ? 1.5 : 0.5),
    pace: val(isW || isFB ? 2.9 : isST ? 1.9 : isGK ? -4 : 0.3),
    acceleration: val(isW || isFB ? 2.9 : isST || isAM ? 1.7 : isGK ? -3.5 : 0.3),
    stamina: val(isCM || isFB || isDM ? 2.2 : isW ? 1.3 : isGK ? -2 : 0.5),
    strength: val(isCB || isST || isDM ? 2.0 : isGK ? 0.8 : -0.8),
    agility: val(isW || isAM || isGK ? 2.3 : isFB ? 1.5 : 0.2),
    reflexes: val(isGK ? 4.2 : -8),
    handling: val(isGK ? 3.7 : -8),
    aerial: val(isGK ? 3.0 : isCB || isST ? 1.4 : -6),
    distribution: val(isGK ? 2.7 : -7),
  };
}

// ============================================================================
// 1. INDONESIAN YOUTH COMPETITIONS: EPA LIGA 1 (U-20 & U-18) + PIALA SOERATIN U-17
// ============================================================================

function buildRoundRobin6(
  competitionId: 'EPA_U20' | 'EPA_U18',
  season: number,
  group: YouthLeagueGroupKey,
  clubIds: string[],
  startDateISO: string,
  daySpacing: number,
): YouthMatch[] {
  const n = clubIds.length;
  if (n < 2) return [];
  const teams = [...clubIds];
  if (teams.length % 2 !== 0) teams.push('BYE');
  const half = teams.length / 2;
  const totalRounds = teams.length - 1;
  const matches: YouthMatch[] = [];

  for (let leg = 0; leg < 2; leg++) {
    const arr = [...teams];
    for (let r = 0; r < totalRounds; r++) {
      const roundNum = leg * totalRounds + r + 1;
      const date = addDaysISO(startDateISO, (roundNum - 1) * daySpacing);
      for (let i = 0; i < half; i++) {
        const a = arr[i];
        const b = arr[arr.length - 1 - i];
        if (a === 'BYE' || b === 'BYE') continue;
        const home = (r + leg) % 2 === 0 ? a : b;
        const away = home === a ? b : a;
        matches.push({
          id: `${competitionId.toLowerCase()}_s${season}_g${group}_r${roundNum}_${home}_${away}`,
          competitionId,
          season,
          roundLabel: `Grup ${group} · Pekan ${roundNum}`,
          stage: 'GROUP',
          group,
          date,
          homeClubId: home,
          awayClubId: away,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          scorers: [],
        });
      }
      const last = arr.pop()!;
      arr.splice(1, 0, last);
    }
  }

  return matches;
}

function buildEpaLeague(
  id: 'EPA_U20' | 'EPA_U18',
  season: number,
  liga1ClubIds: string[],
  startDateISO: string,
): YouthLeagueState {
  const rng = seededRng(`${id}_s${season}_${liga1ClubIds.join(',')}`);
  const shuffled = [...liga1ClubIds].sort(() => rng() - 0.5);
  const groups: Record<YouthLeagueGroupKey, string[]> = {
    A: shuffled.slice(0, 6),
    B: shuffled.slice(6, 12),
    C: shuffled.slice(12, 18),
  };

  const standings: YouthStandingRow[] = [];
  const matches: YouthMatch[] = [];
  const groupKeys: YouthLeagueGroupKey[] = ['A', 'B', 'C'];

  for (const g of groupKeys) {
    for (const cid of groups[g]) {
      standings.push({
        clubId: cid,
        group: g,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        points: 0,
        form: [],
      });
    }
    const offset = id === 'EPA_U20' ? 0 : 1;
    matches.push(...buildRoundRobin6(id, season, g, groups[g], addDaysISO(startDateISO, offset), 14));
  }

  return {
    id,
    season,
    nameId: id === 'EPA_U20' ? 'Elite Pro Academy (EPA) Liga 1 U-20' : 'Elite Pro Academy (EPA) Liga 1 U-18',
    nameEn: id === 'EPA_U20' ? 'EPA Liga 1 U-20 Academy League' : 'EPA Liga 1 U-18 Academy League',
    groups,
    standings,
    matches: matches.sort((a, b) => a.date.localeCompare(b.date)),
    knockoutGenerated: false,
    semisGenerated: false,
    finalGenerated: false,
  };
}

function buildSoeratinCup(
  season: number,
  clubs: Record<string, Club>,
  userClubId: string,
  startDateISO: string,
): SoeratinCupState {
  const indonesianClubs = Object.values(clubs).filter((c) => c.region !== 'ASIA');
  const rng = seededRng(`soeratin_u17_s${season}_${userClubId}`);

  // Always include user club if Indonesian + top Liga 1/2/Nusantara mix = 32 clubs
  const userClub = clubs[userClubId];
  const pool: Club[] = [];
  if (userClub && userClub.region !== 'ASIA') pool.push(userClub);

  const others = indonesianClubs
    .filter((c) => c.id !== userClubId)
    .sort((a, b) => (b.finances.academyLevel + rng() * 8) - (a.finances.academyLevel + rng() * 8));

  for (const c of others) {
    if (pool.length >= 32) break;
    pool.push(c);
  }

  const bracketTeams = [...pool].sort(() => rng() - 0.5).slice(0, 32);
  const r32Date = addDaysISO(startDateISO, 21);
  const matches: YouthMatch[] = [];

  for (let i = 0; i + 1 < bracketTeams.length; i += 2) {
    const home = bracketTeams[i];
    const away = bracketTeams[i + 1];
    matches.push({
      id: `soeratin_s${season}_r32_${i / 2}`,
      competitionId: 'SOERATIN_U17',
      season,
      roundLabel: '32 Besar',
      stage: 'R32',
      date: r32Date,
      homeClubId: home.id,
      awayClubId: away.id,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      scorers: [],
    });
  }

  return {
    id: 'SOERATIN_U17',
    season,
    nameId: 'Piala Soeratin U-17 Nasional',
    nameEn: 'Piala Soeratin U-17 National Cup',
    currentRound: 'R32',
    matches,
  };
}

export function generateYouthCompetitionsForSeason(
  season: number,
  clubs: Record<string, Club>,
  userClubId: string,
  seasonStartISO: string,
): YouthCompetitionsState {
  const liga1Clubs = Object.values(clubs)
    .filter((c) => c.region !== 'ASIA' && c.tier === 'LIGA_1')
    .sort((a, b) => b.reputation - a.reputation)
    .slice(0, 18)
    .map((c) => c.id);

  // Kick off EPA ~25 days after season opening (right as league starts)
  const youthStart = addDaysISO(seasonStartISO, 25);

  return {
    season,
    epaU20: buildEpaLeague('EPA_U20', season, liga1Clubs, youthStart),
    epaU18: buildEpaLeague('EPA_U18', season, liga1Clubs, youthStart),
    soeratinU17: buildSoeratinCup(season, clubs, userClubId, youthStart),
  };
}

export function sortYouthGroupStandings(
  standings: YouthStandingRow[],
  group: YouthLeagueGroupKey,
): YouthStandingRow[] {
  return standings
    .filter((r) => r.group === group)
    .sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
}

/**
 * Mengambil skuad muda eligible untuk klub pada kompetisi tertentu:
 * - EPA_U20: pemain akademi + pemain senior usia <= 20 (atau bertanda availableForReserves usia <= 21)
 * - EPA_U18 / SOERATIN_U17: pemain akademi + pemain usia <= 19
 */
export function getEligibleYouthSquadForClub(
  career: CareerState,
  clubId: string,
  compId: YouthCompetitionId,
): Player[] {
  const maxAge = compId === 'EPA_U20' ? 21 : 19;
  const all = Object.values(career.players).filter((p) => {
    if (p.clubId !== clubId || p.injuryDays > 0) return false;
    if (p.isAcademy) return true;
    if (compId === 'EPA_U20' && p.availableForReserves && p.age <= 22) return true;
    return p.age <= maxAge;
  });
  return all.sort((a, b) => b.ca - a.ca || b.dynamicPa - a.dynamicPa);
}

function getClubYouthStrength(career: CareerState, clubId: string, compId: YouthCompetitionId): number {
  const club = career.clubs[clubId];
  if (!club) return 50;
  const eligible = getEligibleYouthSquadForClub(career, clubId, compId);
  const topAvg =
    eligible.length > 0
      ? eligible.slice(0, 8).reduce((s, p) => s + p.ca, 0) / Math.min(8, eligible.length)
      : 48;
  const acadLvl = club.finances.academyLevel ?? 10;
  const staffBonus = computeClubStaffBonuses(clubId, career.staff).youthPaBonus;
  const tacticsMod =
    clubId === career.userClubId && career.youthTacticsMode === 'ATTACKING_433'
      ? 2.2
      : clubId === career.userClubId && career.youthTacticsMode === 'BALANCED_4231'
      ? 1.5
      : 0;
  return topAvg * 0.58 + acadLvl * 1.4 + staffBonus * 0.65 + tacticsMod;
}

export function applyYouthMatchResultToCareer(
  career: CareerState,
  match: YouthMatch,
  homeGoals: number,
  awayGoals: number,
  scorers: YouthMatch['scorers'],
  options?: { userManaged?: boolean; penHome?: number; penAway?: number },
): void {
  match.played = true;
  match.homeGoals = homeGoals;
  match.awayGoals = awayGoals;
  match.scorers = scorers;
  match.userManaged = options?.userManaged ?? false;

  if (match.stage !== 'GROUP' && homeGoals === awayGoals) {
    const rng = seededRng(`${match.id}_pen_${homeGoals}_${awayGoals}`);
    let pH = options?.penHome ?? 3 + Math.floor(rng() * 3);
    let pA = options?.penAway ?? 3 + Math.floor(rng() * 3);
    if (pH === pA) pH += 1;
    match.penHome = pH;
    match.penAway = pA;
    match.winnerClubId = pH > pA ? match.homeClubId : match.awayClubId;
  } else {
    match.winnerClubId =
      homeGoals > awayGoals
        ? match.homeClubId
        : awayGoals > homeGoals
        ? match.awayClubId
        : undefined;
  }

  // Update youth season stats, sharpness, and realistic CA/PA development for participating players
  const rng = seededRng(`stats_${match.id}_${homeGoals}_${awayGoals}`);
  let bestPlayer: { id: string; name: string; rating: number } | null = null;

  for (const sideClubId of [match.homeClubId, match.awayClubId]) {
    const isHome = sideClubId === match.homeClubId;
    const gf = isHome ? homeGoals : awayGoals;
    const ga = isHome ? awayGoals : homeGoals;
    const won = gf > ga;
    const drew = gf === ga;
    const squad = getEligibleYouthSquadForClub(career, sideClubId, match.competitionId).slice(0, 11);

    for (const p of squad) {
      if (!p.youthSeasonStats) {
        p.youthSeasonStats = { apps: 0, goals: 0, assists: 0, ratingSum: 0, ratingCount: 0, cleanSheets: 0 };
      }
      const pGoals = scorers.filter((s) => s.playerId === p.id).length;
      const pAssists = pGoals === 0 && gf > 0 && rng() < 0.18 ? 1 : 0;
      const rating = clamp(
        Number((6.3 + (won ? 0.45 : drew ? 0.1 : -0.25) + pGoals * 0.85 + pAssists * 0.45 + (rng() - 0.45) * 1.1).toFixed(1)),
        5.2,
        9.6,
      );

      p.youthSeasonStats.apps += 1;
      p.youthSeasonStats.goals += pGoals;
      p.youthSeasonStats.assists += pAssists;
      p.youthSeasonStats.ratingSum += rating;
      p.youthSeasonStats.ratingCount += 1;
      if (p.position === 'GK' && ga === 0) {
        p.youthSeasonStats.cleanSheets += 1;
      }

      // Playing competitive EPA/Soeratin boosts sharpness & accelerates youth CA growth!
      p.sharpness = clamp(p.sharpness + 6, 40, 100);
      if (p.ca < p.dynamicPa && rng() < (rating >= 7.4 ? 0.34 : 0.14)) {
        p.ca = Math.min(p.dynamicPa, p.ca + 1);
      }

      if (!bestPlayer || rating > bestPlayer.rating) {
        bestPlayer = { id: p.id, name: p.name, rating };
      }
    }
  }

  if (bestPlayer) {
    match.motmPlayerId = bestPlayer.id;
    match.motmPlayerName = bestPlayer.name;
    match.motmRating = bestPlayer.rating;
  }

  // Update group standings if EPA group stage
  if (match.stage === 'GROUP' && match.group && career.youthCompetitions) {
    const league =
      match.competitionId === 'EPA_U20'
        ? career.youthCompetitions.epaU20
        : match.competitionId === 'EPA_U18'
        ? career.youthCompetitions.epaU18
        : null;
    if (league) {
      const hRow = league.standings.find((r) => r.clubId === match.homeClubId);
      const aRow = league.standings.find((r) => r.clubId === match.awayClubId);
      if (hRow && aRow) {
        hRow.played += 1;
        aRow.played += 1;
        hRow.gf += homeGoals;
        hRow.ga += awayGoals;
        aRow.gf += awayGoals;
        aRow.ga += homeGoals;
        if (homeGoals > awayGoals) {
          hRow.won += 1;
          hRow.points += 3;
          aRow.lost += 1;
          hRow.form = [...hRow.form.slice(-4), 'W'];
          aRow.form = [...aRow.form.slice(-4), 'L'];
        } else if (awayGoals > homeGoals) {
          aRow.won += 1;
          aRow.points += 3;
          hRow.lost += 1;
          aRow.form = [...aRow.form.slice(-4), 'W'];
          hRow.form = [...hRow.form.slice(-4), 'L'];
        } else {
          hRow.drawn += 1;
          aRow.drawn += 1;
          hRow.points += 1;
          aRow.points += 1;
          hRow.form = [...hRow.form.slice(-4), 'D'];
          aRow.form = [...aRow.form.slice(-4), 'D'];
        }
      }
    }
  }
}

function autoSimulateSingleYouthMatch(career: CareerState, match: YouthMatch): void {
  const rng = seededRng(`auto_${match.id}_${career.currentDate}`);
  const hStr = getClubYouthStrength(career, match.homeClubId, match.competitionId) + 2.5;
  const aStr = getClubYouthStrength(career, match.awayClubId, match.competitionId);
  const diff = (hStr - aStr) / 14;

  const hExp = clamp(1.38 + diff * 0.55, 0.35, 3.6);
  const aExp = clamp(1.12 - diff * 0.48, 0.25, 3.2);

  const sampleGoals = (lambda: number) => {
    let g = 0;
    for (let i = 0; i < 6; i++) {
      if (rng() < lambda / 6) g++;
    }
    return g;
  };

  const homeGoals = sampleGoals(hExp);
  const awayGoals = sampleGoals(aExp);
  const scorers: YouthMatch['scorers'] = [];

  const pickScorer = (clubId: string): { playerId?: string; playerName: string } => {
    const eligible = getEligibleYouthSquadForClub(career, clubId, match.competitionId);
    const attackers = eligible.filter((p) => p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'AM');
    const pool = attackers.length > 0 ? attackers : eligible;
    if (pool.length > 0) {
      const p = pool[Math.floor(rng() * pool.length) % pool.length];
      return { playerId: p.id, playerName: p.name };
    }
    const clubName = career.clubs[clubId]?.shortName ?? 'U19';
    return { playerName: `Pemain Akademi ${clubName}` };
  };

  for (let i = 0; i < homeGoals; i++) {
    const s = pickScorer(match.homeClubId);
    scorers.push({ minute: 5 + Math.floor(rng() * 83), clubId: match.homeClubId, ...s });
  }
  for (let i = 0; i < awayGoals; i++) {
    const s = pickScorer(match.awayClubId);
    scorers.push({ minute: 5 + Math.floor(rng() * 83), clubId: match.awayClubId, ...s });
  }
  scorers.sort((a, b) => a.minute - b.minute);

  applyYouthMatchResultToCareer(career, match, homeGoals, awayGoals, scorers, { userManaged: false });
}

function advanceEpaKnockouts(career: CareerState, league: YouthLeagueState, currentDateISO: string): void {
  const groupMatches = league.matches.filter((m) => m.stage === 'GROUP');
  const allGroupsDone = groupMatches.length > 0 && groupMatches.every((m) => m.played);

  if (allGroupsDone && !league.knockoutGenerated) {
    // Top 2 from each group + 2 best 3rd-place clubs = 8 Besar (QF)
    const gA = sortYouthGroupStandings(league.standings, 'A');
    const gB = sortYouthGroupStandings(league.standings, 'B');
    const gC = sortYouthGroupStandings(league.standings, 'C');
    const thirds = [gA[2], gB[2], gC[2]]
      .filter(Boolean)
      .sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga));

    const qfPairs: Array<[string, string]> = [
      [gA[0]?.clubId, thirds[0]?.clubId],
      [gB[0]?.clubId, gC[1]?.clubId],
      [gC[0]?.clubId, thirds[1]?.clubId],
      [gA[1]?.clubId, gB[1]?.clubId],
    ].filter(([a, b]) => Boolean(a && b)) as Array<[string, string]>;

    const qfDate = addDaysISO(currentDateISO, 10);
    qfPairs.forEach(([h, a], idx) => {
      league.matches.push({
        id: `${league.id.toLowerCase()}_s${league.season}_qf_${idx}`,
        competitionId: league.id,
        season: league.season,
        roundLabel: '8 Besar Nasional',
        stage: 'QF',
        date: qfDate,
        homeClubId: h,
        awayClubId: a,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        scorers: [],
      });
    });
    league.knockoutGenerated = true;
  }

  const qfMatches = league.matches.filter((m) => m.stage === 'QF');
  if (league.knockoutGenerated && !league.semisGenerated && qfMatches.length === 4 && qfMatches.every((m) => m.played)) {
    const winners = qfMatches.map((m) => m.winnerClubId ?? m.homeClubId);
    const sfDate = addDaysISO(currentDateISO, 10);
    league.matches.push(
      {
        id: `${league.id.toLowerCase()}_s${league.season}_sf_0`,
        competitionId: league.id,
        season: league.season,
        roundLabel: 'Semifinal Nasional',
        stage: 'SF',
        date: sfDate,
        homeClubId: winners[0],
        awayClubId: winners[1],
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        scorers: [],
      },
      {
        id: `${league.id.toLowerCase()}_s${league.season}_sf_1`,
        competitionId: league.id,
        season: league.season,
        roundLabel: 'Semifinal Nasional',
        stage: 'SF',
        date: sfDate,
        homeClubId: winners[2],
        awayClubId: winners[3],
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        scorers: [],
      },
    );
    league.semisGenerated = true;
  }

  const sfMatches = league.matches.filter((m) => m.stage === 'SF');
  if (league.semisGenerated && !league.finalGenerated && sfMatches.length === 2 && sfMatches.every((m) => m.played)) {
    const fDate = addDaysISO(currentDateISO, 10);
    league.matches.push({
      id: `${league.id.toLowerCase()}_s${league.season}_final`,
      competitionId: league.id,
      season: league.season,
      roundLabel: 'Final Nasional',
      stage: 'FINAL',
      date: fDate,
      homeClubId: sfMatches[0].winnerClubId ?? sfMatches[0].homeClubId,
      awayClubId: sfMatches[1].winnerClubId ?? sfMatches[1].homeClubId,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      scorers: [],
    });
    league.finalGenerated = true;
  }

  const finalMatch = league.matches.find((m) => m.stage === 'FINAL' && m.played);
  if (finalMatch && !league.championClubId) {
    league.championClubId = finalMatch.winnerClubId ?? finalMatch.homeClubId;
    league.runnerUpClubId =
      league.championClubId === finalMatch.homeClubId ? finalMatch.awayClubId : finalMatch.homeClubId;

    // Award prize & inbox headline if user club won
    if (league.championClubId === career.userClubId) {
      const club = career.clubs[career.userClubId];
      const prize = league.id === 'EPA_U20' ? 450_000_000 : 300_000_000;
      club.finances.balance += prize;
      club.finances.ledger.unshift({
        id: `led_epa_${league.id}_s${league.season}`,
        date: currentDateISO,
        category: 'Prize',
        descriptionId: `Hadiah Juara ${league.nameId}`,
        descriptionEn: `${league.nameEn} Champions Prize`,
        amount: prize,
      });
      career.inbox.unshift({
        id: `inb_epa_champ_${league.id}_s${league.season}`,
        date: currentDateISO,
        read: false,
        category: 'Academy',
        senderName: 'Kepala Akademi',
        titleId: `JUARA! Akademi Kita Memenangkan ${league.nameId}!`,
        titleEn: `CHAMPIONS! Our Academy Won ${league.nameEn}!`,
        bodyId: `Tim muda kita menaklukkan ${career.clubs[league.runnerUpClubId]?.name ?? 'lawan'} di partai final nasional dan menerima dana pembinaan sebesar Rp ${(prize / 1_000_000).toFixed(0)} Juta.`,
        bodyEn: `Our youth side triumphed over ${career.clubs[league.runnerUpClubId]?.name ?? 'the finalists'} in the national final, earning IDR ${(prize / 1_000_000).toFixed(0)}M in academy development funds.`,
      });
    }
  }
}

function advanceSoeratinRounds(career: CareerState, cup: SoeratinCupState, currentDateISO: string): void {
  const roundOrder: Array<SoeratinCupState['currentRound']> = ['R32', 'R16', 'QF', 'SF', 'FINAL'];
  const roundLabels: Record<SoeratinCupState['currentRound'], string> = {
    R32: '32 Besar',
    R16: '16 Besar',
    QF: 'Perempat Final',
    SF: 'Semifinal',
    FINAL: 'Final Nasional',
  };

  const currentIdx = roundOrder.indexOf(cup.currentRound);
  const currentMatches = cup.matches.filter((m) => m.stage === cup.currentRound);
  if (currentMatches.length === 0 || !currentMatches.every((m) => m.played)) return;

  if (cup.currentRound === 'FINAL') {
    const fm = currentMatches[0];
    if (fm && !cup.championClubId) {
      cup.championClubId = fm.winnerClubId ?? fm.homeClubId;
      cup.runnerUpClubId = cup.championClubId === fm.homeClubId ? fm.awayClubId : fm.homeClubId;
      cup.mvpPlayerId = fm.motmPlayerId;
      cup.mvpPlayerName = fm.motmPlayerName;
      if (cup.championClubId === career.userClubId) {
        const club = career.clubs[career.userClubId];
        const prize = 250_000_000;
        club.finances.balance += prize;
        club.finances.ledger.unshift({
          id: `led_soeratin_s${cup.season}`,
          date: currentDateISO,
          category: 'Prize',
          descriptionId: 'Hadiah Juara Piala Soeratin U-17 Nasional',
          descriptionEn: 'Piala Soeratin U-17 Champions Prize',
          amount: prize,
        });
        career.inbox.unshift({
          id: `inb_soeratin_champ_s${cup.season}`,
          date: currentDateISO,
          read: false,
          category: 'Academy',
          senderName: 'Kepala Akademi',
          titleId: 'JUARA PIALA SOERATIN U-17 NASIONAL!',
          titleEn: 'PIALA SOERATIN U-17 NATIONAL CHAMPIONS!',
          bodyId: `Skuad U-17 akademi kita mengangkat trofi Piala Soeratin U-17 setelah menundukkan ${career.clubs[cup.runnerUpClubId]?.name ?? 'lawan'} di Final!`,
          bodyEn: `Our U-17 academy lifted the Piala Soeratin U-17 trophy after defeating ${career.clubs[cup.runnerUpClubId]?.name ?? 'their rivals'} in the Final!`,
        });
      }
    }
    return;
  }

  const nextRound = roundOrder[currentIdx + 1];
  if (!nextRound) return;
  const winners = currentMatches.map((m) => m.winnerClubId ?? m.homeClubId);
  const nextDate = addDaysISO(currentDateISO, 18);
  for (let i = 0; i + 1 < winners.length; i += 2) {
    cup.matches.push({
      id: `soeratin_s${cup.season}_${nextRound.toLowerCase()}_${i / 2}`,
      competitionId: 'SOERATIN_U17',
      season: cup.season,
      roundLabel: roundLabels[nextRound],
      stage: nextRound,
      date: nextDate,
      homeClubId: winners[i],
      awayClubId: winners[i + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      scorers: [],
    });
  }
  cup.currentRound = nextRound;
}

/**
 * Menjalankan simulasi otomatis harian Kepala Akademi untuk seluruh jadwal EPA U-20, EPA U-18,
 * dan Piala Soeratin U-17 yang jatuh pada tanggal <= currentDate.
 */
export function advanceYouthCompetitionsForDate(career: CareerState): void {
  if (!career.youthCompetitions) {
    career.youthCompetitions = generateYouthCompetitionsForSeason(
      career.season,
      career.clubs,
      career.userClubId,
      career.currentDate,
    );
  }

  const yc = career.youthCompetitions;
  const userMatchReports: string[] = [];

  const processList = (matches: YouthMatch[]) => {
    for (const m of matches) {
      if (!m.played && m.date <= career.currentDate) {
        autoSimulateSingleYouthMatch(career, m);
        if (m.homeClubId === career.userClubId || m.awayClubId === career.userClubId) {
          const hName = career.clubs[m.homeClubId]?.shortName ?? 'HOM';
          const aName = career.clubs[m.awayClubId]?.shortName ?? 'AWY';
          const compTag =
            m.competitionId === 'EPA_U20'
              ? 'EPA U-20'
              : m.competitionId === 'EPA_U18'
              ? 'EPA U-18'
              : 'Soeratin U-17';
          userMatchReports.push(`${compTag} (${m.roundLabel}): ${hName} ${m.homeGoals}-${m.awayGoals} ${aName}`);
        }
      }
    }
  };

  processList(yc.epaU20.matches);
  processList(yc.epaU18.matches);
  processList(yc.soeratinU17.matches);

  advanceEpaKnockouts(career, yc.epaU20, career.currentDate);
  advanceEpaKnockouts(career, yc.epaU18, career.currentDate);
  advanceSoeratinRounds(career, yc.soeratinU17, career.currentDate);

  if (userMatchReports.length > 0) {
    career.inbox.unshift({
      id: `inb_youth_rep_${career.currentDate}_${userMatchReports.length}`,
      date: career.currentDate,
      read: false,
      category: 'Academy',
      senderName: 'Kepala Akademi',
      titleId: `Laporan Akademi: ${userMatchReports[0]}`,
      titleEn: `Academy Report: ${userMatchReports[0]}`,
      bodyId: `Ringkasan hasil tim muda yang dipimpin Kepala Akademi hari ini:\n• ${userMatchReports.join('\n• ')}\nPemain yang tampil mendapat peningkatan ketajaman laga dan progres latihan.`,
      bodyEn: `Summary of youth academy matches overseen by the Head of Youth Development:\n• ${userMatchReports.join('\n• ')}\nParticipating prospects gained match sharpness and development progress.`,
    });
    if (career.inbox.length > 60) career.inbox = career.inbox.slice(0, 60);
  }
}

export function getNextUserYouthMatch(career: CareerState): YouthMatch | null {
  const yc = career.youthCompetitions;
  if (!yc) return null;
  const all = [...yc.epaU20.matches, ...yc.epaU18.matches, ...yc.soeratinU17.matches]
    .filter((m) => !m.played && (m.homeClubId === career.userClubId || m.awayClubId === career.userClubId))
    .sort((a, b) => a.date.localeCompare(b.date));
  return all[0] ?? null;
}

// ============================================================================
// 2. ANNUAL YOUTH INTAKE CLASS & U-18 TRIAL MATCH ENGINE
// ============================================================================

export function generateAnnualYouthIntakeClass(career: CareerState): YouthIntakeClass {
  const club = career.clubs[career.userClubId];
  const staffBonuses = computeClubStaffBonuses(club.id, career.staff, career.managerProfile);
  const acadLvl = club.finances.academyLevel ?? 10;
  const rng = seededRng(`intake_${career.id}_s${career.season}_${club.id}`);
  const nationId = club.nationId ?? 'ENG';
  const nation = getNationById(nationId);
  const isIndonesianClub = nationId === 'IDN';

  const usedNames = new Set<string>(
    Object.values(career.players).map((p) => normalizeGlobalNameKey(p.name)),
  );
  // Also index normalized legacy keys to prevent duplicates
  for (const p of Object.values(career.players)) {
    usedNames.add(normalizePlayerNameKey30(p.name));
  }

  const qualityRoll = acadLvl * 3.1 + staffBonuses.youthPaBonus * 2.2 + rng() * 30;
  const grade: YouthIntakeClass['grade'] =
    qualityRoll >= 68 ? 'GOLDEN_GENERATION' : qualityRoll >= 48 ? 'STRONG' : 'AVERAGE';

  const count = grade === 'GOLDEN_GENERATION' ? 8 : grade === 'STRONG' ? 7 : 6;
  const trialists: YouthIntakeTrialist[] = [];

  for (let i = 0; i < count; i++) {
    const pos = INTAKE_POSITIONS[(i + Math.floor(rng() * 3)) % INTAKE_POSITIONS.length];
    const age = rng() < 0.55 ? 17 : 16;
    const isStarGem = i === 0 || (grade === 'GOLDEN_GENERATION' && i === 1);

    // 86% domestic local youth matching club's nation, 14% realistic international academy recruit
    const isForeignGem = i > 0 && rng() < 0.14;
    const nationality = isForeignGem
      ? pickForeignNationalityForNation(nationId, rng)
      : nation.nationalityLabel;

    // Anchor youth intake strictly to club reputation band, academy rating, and ~5% wonderkid rarity
    const intakeBase = computeClubTierCaPa(club.reputation, 'YOUTH', age, {
      isForeign: isForeignGem,
      academyLevel: clamp(acadLvl + (grade === 'GOLDEN_GENERATION' ? 2 : 0), 1, 20),
      clubDna: club.clubDna,
      rng,
    });
    const ca = clamp(
      intakeBase.ca + (isStarGem ? 2 : 0) + (grade === 'GOLDEN_GENERATION' ? 1 : 0),
      38,
      73,
    );
    const hoydNudge = Math.round(staffBonuses.youthPaBonus * 0.35);
    const dynamicPa = clamp(
      intakeBase.dynamicPa + hoydNudge + (isStarGem && !intakeBase.isWonderkid ? 3 : 0),
      ca + 4,
      95,
    );

    let playerName: string;
    let regionLabelId: string;
    let regionLabelEn: string;
    if (isIndonesianClub && !isForeignGem) {
      const genName = generateAuthenticIndonesianName(rng, usedNames, {
        city: club.city,
        clubName: club.name,
        allowDiaspora: isStarGem && rng() < 0.22,
      });
      playerName = genName.name;
      regionLabelId = genName.regionLabelId;
      regionLabelEn = genName.regionLabelEn;
    } else {
      playerName = generateProceduralNameForCountry(nationality, rng, usedNames, club.city);
      regionLabelId = isForeignGem ? `Akademi Global · ${nationality}` : `Akademi ${club.city}`;
      regionLabelEn = isForeignGem ? `Global Youth · ${nationality}` : `${club.city} Academy`;
    }

    const personality = YOUTH_PERSONALITIES[Math.floor(rng() * YOUTH_PERSONALITIES.length)];
    const arch = ARCHETYPE_BY_POS[pos];

    trialists.push({
      id: `trial_s${career.season}_${club.id}_${i}`,
      name: playerName,
      regionLabelId,
      regionLabelEn,
      nationality,
      age,
      position: pos,
      secondaryPositions: SECONDARY_POS_MAP[pos].slice(0, 1),
      preferredFoot: rng() < 0.24 ? 'Left' : rng() < 0.92 ? 'Right' : 'Either',
      ca,
      dynamicPa,
      attributes: generateYouthAttrs(pos, ca, rng, personality.detBonus),
      personalityId: personality.id,
      personalityEn: personality.en,
      archetypeId: arch.id,
      archetypeEn: arch.en,
      recommended: dynamicPa >= (club.tier === 'LIGA_1' ? 74 : 68) || isStarGem,
      status: 'PENDING',
    });
  }

  trialists.sort((a, b) => b.dynamicPa - a.dynamicPa || b.ca - a.ca);

  const youthCompId = nation.youthLeagueNameId;
  const youthCompEn = nation.youthLeagueNameEn;

  const summaryId =
    grade === 'GOLDEN_GENERATION'
      ? `Angkatan Emas! Kepala Akademi menemukan ${trialists.filter((t) => t.recommended).length} prospek papan atas siap tampil di ${youthCompId}.`
      : grade === 'STRONG'
      ? `Angkatan solid dengan beberapa talenta lokal ${club.city} berpotensi menembus tim senior dalam 2–3 musim.`
      : `Angkatan standar musim ini — pilih 2–3 talenta terbaik untuk mengisi kedalaman skuad ${youthCompId}.`;

  const summaryEn =
    grade === 'GOLDEN_GENERATION'
      ? `Golden Generation! Your Head of Youth found ${trialists.filter((t) => t.recommended).length} elite prospects ready for ${youthCompEn}.`
      : grade === 'STRONG'
      ? `Strong local intake from ${club.city} with several prospects capable of reaching the first team within 2–3 seasons.`
      : `Steady youth intake this season — hand-pick the standout prospects for ${youthCompEn} depth.`;

  return {
    season: career.season,
    generatedDate: career.currentDate,
    grade,
    summaryId,
    summaryEn,
    trialMatchPlayed: false,
    trialists,
  };
}

export function simulateYouthIntakeTrialMatch(career: CareerState): CareerState {
  if (!career.youthIntake) return career;
  const rng = seededRng(`trialmatch_${career.id}_s${career.youthIntake.season}`);
  let mvpId = career.youthIntake.trialists[0]?.id;
  let bestRating = 0;
  let totalGoals = 0;

  const updatedTrialists = career.youthIntake.trialists.map((t) => {
    const goals =
      t.position === 'ST' || t.position === 'LW' || t.position === 'RW' || t.position === 'AM'
        ? rng() < 0.35
          ? 1 + (rng() < 0.25 ? 1 : 0)
          : 0
        : rng() < 0.1
        ? 1
        : 0;
    totalGoals += goals;
    const rating = clamp(
      Number((6.2 + (t.ca - 46) * 0.06 + (t.dynamicPa - 70) * 0.03 + goals * 0.8 + (rng() - 0.3) * 0.9).toFixed(1)),
      5.6,
      9.4,
    );
    if (rating > bestRating) {
      bestRating = rating;
      mvpId = t.id;
    }
    return { ...t, trialMatchRating: rating, trialMatchGoals: goals };
  });

  const intakeGoals = Math.max(1, Math.min(5, totalGoals));
  const u18Goals = Math.floor(rng() * 3) + 1;

  return {
    ...career,
    youthIntake: {
      ...career.youthIntake,
      trialMatchPlayed: true,
      trialMatchScore: `Trialists ${intakeGoals} - ${u18Goals} Akademi U-18`,
      trialMatchMvpId: mvpId,
      trialists: updatedTrialists,
    },
  };
}

export function signYouthIntakeTrialist(
  career: CareerState,
  trialistId: string,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const intake = career.youthIntake;
  if (!intake) {
    return { career, ok: false, messageId: 'Belum ada angkatan Youth Intake aktif.', messageEn: 'No active Youth Intake class.' };
  }
  const t = intake.trialists.find((x) => x.id === trialistId);
  if (!t || t.status !== 'PENDING') {
    return { career, ok: false, messageId: 'Trialist sudah diproses.', messageEn: 'Trialist already processed.' };
  }

  const club = career.clubs[career.userClubId];
  const nation = getNationById(club.nationId ?? 'ENG');
  const playerId = `youth_${club.id}_s${career.season}_${t.id}`;
  const newPlayer: Player = {
    id: playerId,
    clubId: club.id,
    name: t.name,
    nationality: t.nationality,
    isForeign: t.nationality !== nation.nationalityLabel,
    age: t.age,
    shirtNumber: assignUniqueShirtNumber(career.players, club.id, t.position, undefined, playerId, {
      club,
      isAcademy: true,
      age: t.age,
    }),
    preferredFoot: t.preferredFoot,
    position: t.position,
    secondaryPositions: t.secondaryPositions,
    attributes: t.attributes,
    ca: t.ca,
    dynamicPa: t.dynamicPa,
    potentialTrend: 'Rising',
    morale: 82,
    fitness: 94,
    sharpness: 70,
    injuryDays: 0,
    wageWeekly: 2_500_000,
    contractYears: 3,
    releaseClause: Math.max(400_000_000, Math.round(t.dynamicPa * 12_000_000)),
    marketValue: Math.max(150_000_000, Math.round((t.ca * 4 + t.dynamicPa * 6) * 1_000_000)),
    lastWeekValue: Math.max(150_000_000, Math.round((t.ca * 4 + t.dynamicPa * 6) * 1_000_000)),
    transferListed: false,
    loanListed: false,
    isAcademy: true,
    squadRole: 'Prospect',
    managerTrust: 78,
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
    },
    youthSeasonStats: {
      apps: 0,
      goals: 0,
      assists: 0,
      ratingSum: 0,
      ratingCount: 0,
      cleanSheets: 0,
    },
    growthHistory: [{ week: career.currentWeek, ca: t.ca, dynamicPa: t.dynamicPa, marketValue: 180_000_000 }],
  };

  return {
    ok: true,
    messageId: `${t.name} resmi dikontrak ke Akademi dan langsung terdaftar untuk ${nation.youthLeagueNameId}.`,
    messageEn: `${t.name} signed a youth contract and is eligible for ${nation.youthLeagueNameEn}.`,
    career: {
      ...career,
      players: {
        ...career.players,
        [playerId]: newPlayer,
      },
      youthIntake: {
        ...intake,
        trialists: intake.trialists.map((x) =>
          x.id === trialistId ? { ...x, status: 'SIGNED' as const } : x,
        ),
      },
    },
  };
}

export function releaseYouthIntakeTrialist(career: CareerState, trialistId: string): CareerState {
  if (!career.youthIntake) return career;
  return {
    ...career,
    youthIntake: {
      ...career.youthIntake,
      trialists: career.youthIntake.trialists.map((x) =>
        x.id === trialistId ? { ...x, status: 'RELEASED' as const } : x,
      ),
    },
  };
}
