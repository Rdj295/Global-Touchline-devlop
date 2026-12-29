import {
  AcademyLoanReport,
  AcademyMentoringPair,
  AcademyProgressEntry,
  ActiveLoanAgreement,
  CareerState,
  Club,
  FormationId,
  GlobalYouthLeagueState,
  GlobalYouthStandingRow,
  NationId,
  Player,
  PlayerAttributes,
  PlayerRole,
  PlayerTrait,
  Position,
  TacticsConfig,
  YouthMatch,
} from '../types/game';
import { getLeagueMeta, getNationById } from '../data/globalLeagues';
import { generateProceduralNameForCountry } from '../data/globalNameBanks';
import { addDaysISO } from './fmEngine';
import {
  DEFAULT_PLAYER_INSTRUCTIONS,
  DEFAULT_TEAM_INSTRUCTIONS,
  FORMATIONS,
  getPositionCategory,
  getPositionSuitability,
  normalizeTactics,
} from '../data/formations';
import {
  assignUniqueShirtNumber,
  canExecutePlayerDeal,
  purgeCompetingOffersForPlayer,
  upsertActiveLoan,
} from './transferEngine';
import {
  generateCalibratedAttributesForPosition,
  syncAttributesToCaGain,
} from './playerAttributesEngine';
import { getClubScoutingStaffRatings } from './staffEngine';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function monthKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

function formatMonthLabel(isoDate: string): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const parts = isoDate.split('-').map(Number);
  if (parts.length < 2) return isoDate;
  return `${months[(parts[1] - 1 + 12) % 12]} ${parts[0]}`;
}

export const ROLE_TRAINING_ATTRS: Partial<Record<PlayerRole, Array<keyof PlayerAttributes>>> = {
  'Sweeper Keeper': ['passing', 'firstTouch', 'composure', 'positioning'],
  Goalkeeper: ['positioning', 'composure', 'decisions', 'strength'],
  'Ball-Playing Defender': ['passing', 'composure', 'firstTouch', 'positioning'],
  'Central Defender': ['tackling', 'positioning', 'strength', 'decisions'],
  'Wing-Back': ['stamina', 'pace', 'crossing', 'workRate'],
  'Inverted Wing-Back': ['passing', 'decisions', 'positioning', 'firstTouch'],
  'Deep-Lying Playmaker': ['passing', 'vision', 'firstTouch', 'composure'],
  'Ball-Winning Midfielder': ['tackling', 'workRate', 'stamina', 'strength'],
  'Box-to-Box Midfielder': ['stamina', 'workRate', 'passing', 'longShots'],
  Mezzala: ['dribbling', 'vision', 'acceleration', 'passing'],
  'Advanced Playmaker': ['vision', 'passing', 'firstTouch', 'dribbling'],
  'Inside Forward': ['dribbling', 'finishing', 'acceleration', 'pace'],
  Winger: ['crossing', 'pace', 'dribbling', 'acceleration'],
  'Inverted Winger': ['dribbling', 'passing', 'crossing', 'acceleration'],
  'Advanced Forward': ['finishing', 'pace', 'acceleration', 'composure'],
  'Complete Forward': ['finishing', 'strength', 'firstTouch', 'composure'],
  'Pressing Forward': ['workRate', 'stamina', 'acceleration', 'finishing'],
  'False Nine': ['vision', 'passing', 'firstTouch', 'dribbling'],
  Poacher: ['finishing', 'positioning', 'composure', 'acceleration'],
};

export function sortGlobalYouthStandings(rows: GlobalYouthStandingRow[]): GlobalYouthStandingRow[] {
  return [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      (b.gf - b.ga) - (a.gf - a.ga) ||
      b.gf - a.gf ||
      a.clubId.localeCompare(b.clubId),
  );
}

/**
 * Generates a full season U-19 Academy League for the user's active nation
 * (works equally for England, Spain, Italy, Germany, Japan, Saudi, Indonesia, etc.)
 */
export function generateGlobalYouthLeagueForSeason(
  clubs: Record<string, Club>,
  nationId: NationId,
  userClubId: string,
  season: number,
  seasonStartISO: string,
): GlobalYouthLeagueState {
  const nation = getNationById(nationId);
  const nationClubs = Object.values(clubs)
    .filter((c) => c.nationId === nationId)
    .sort((a, b) => b.reputation - a.reputation);

  // Pick up to 14 top clubs from the nation, always including userClub
  const chosen: Club[] = [];
  const userClub = clubs[userClubId];
  if (userClub) chosen.push(userClub);
  for (const c of nationClubs) {
    if (chosen.length >= 14) break;
    if (!chosen.some((x) => x.id === c.id)) chosen.push(c);
  }
  // Ensure even team count (min 6)
  if (chosen.length % 2 === 1 && chosen.length > 6) {
    // Drop the last non-user club to keep clean round-robin
    let dropIdx = -1;
    for (let i = chosen.length - 1; i >= 0; i--) {
      if (chosen[i].id !== userClubId) {
        dropIdx = i;
        break;
      }
    }
    if (dropIdx >= 0) chosen.splice(dropIdx, 1);
  }

  const clubIds = chosen.map((c) => c.id);
  const standings: GlobalYouthStandingRow[] = clubIds.map((id) => ({
    clubId: id,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  }));

  // Double round-robin schedule (Berger tables)
  const matches: YouthMatch[] = [];
  const n = clubIds.length;
  if (n >= 2) {
    const rotating = [...clubIds];
    const half = n / 2;
    const roundsPerHalf = n - 1;

    for (let leg = 0; leg < 2; leg++) {
      const arr = [...rotating];
      for (let r = 0; r < roundsPerHalf; r++) {
        const roundNum = leg * roundsPerHalf + r + 1;
        const matchDate = addDaysISO(seasonStartISO, 10 + (roundNum - 1) * 7);
        for (let i = 0; i < half; i++) {
          const homeId = leg === 0 ? arr[i] : arr[n - 1 - i];
          const awayId = leg === 0 ? arr[n - 1 - i] : arr[i];
          matches.push({
            id: `u19_${nationId}_s${season}_r${roundNum}_${i}`,
            competitionId: 'EPA_U20',
            season,
            roundLabel: `MD ${roundNum}`,
            stage: 'GROUP',
            date: matchDate,
            homeClubId: homeId,
            awayClubId: awayId,
            played: false,
            homeGoals: 0,
            awayGoals: 0,
            scorers: [],
          });
        }
        // Rotate all except index 0
        const last = arr.pop()!;
        arr.splice(1, 0, last);
      }
    }
  }

  return {
    season,
    nationId,
    nameId: nation.youthLeagueNameId,
    nameEn: nation.youthLeagueNameEn,
    clubIds,
    standings,
    matches,
  };
}

export function getNextGlobalYouthMatch(career: CareerState): YouthMatch | null {
  const yl = career.globalYouthLeague;
  if (!yl) return null;
  const upcoming = yl.matches
    .filter((m) => !m.played && (m.homeClubId === career.userClubId || m.awayClubId === career.userClubId))
    .sort((a, b) => a.date.localeCompare(b.date));
  return upcoming[0] ?? null;
}

function getClubYouthSquad(players: Record<string, Player>, clubId: string): Player[] {
  const allClubPlayers = Object.values(players).filter(
    (p) => p.clubId === clubId && p.injuryDays === 0,
  );
  const pureYouth = allClubPlayers
    .filter((p) => p.isAcademy || p.age <= 19)
    .sort((a, b) => (b.isAcademy ? 1 : 0) - (a.isAcademy ? 1 : 0) || b.ca - a.ca);

  if (pureYouth.length >= 11) return pureYouth.slice(0, 14);

  const usedIds = new Set(pureYouth.map((p) => p.id));
  const youngestReserves = allClubPlayers
    .filter((p) => !usedIds.has(p.id))
    .sort((a, b) => a.age - b.age || b.ca - a.ca)
    .slice(0, Math.max(0, 14 - pureYouth.length));

  return [...pureYouth, ...youngestReserves];
}

function applyStandingsRowUpdate(
  rows: GlobalYouthStandingRow[],
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
): GlobalYouthStandingRow[] {
  return rows.map((row) => {
    if (row.clubId !== homeClubId && row.clubId !== awayClubId) return row;
    const isHome = row.clubId === homeClubId;
    const gf = isHome ? homeGoals : awayGoals;
    const ga = isHome ? awayGoals : homeGoals;
    const res: 'W' | 'D' | 'L' = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
    return {
      ...row,
      played: row.played + 1,
      won: row.won + (res === 'W' ? 1 : 0),
      drawn: row.drawn + (res === 'D' ? 1 : 0),
      lost: row.lost + (res === 'L' ? 1 : 0),
      gf: row.gf + gf,
      ga: row.ga + ga,
      points: row.points + (res === 'W' ? 3 : res === 'D' ? 1 : 0),
      form: [...row.form, res].slice(-5),
    };
  });
}

function creditYouthMatchPlayers(
  players: Record<string, Player>,
  clubId: string,
  goalsFor: number,
  goalsAgainst: number,
  rng: () => number,
): {
  scorers: Array<{ minute: number; clubId: string; playerId?: string; playerName: string }>;
  motm?: { id: string; name: string; rating: number };
} {
  const squad = getClubYouthSquad(players, clubId);
  const scorers: Array<{ minute: number; clubId: string; playerId?: string; playerName: string }> = [];
  if (squad.length === 0) return { scorers };

  const attackers = squad.filter((p) => ['ST', 'LW', 'RW', 'AM', 'CM'].includes(p.position));
  const scorerPool = attackers.length > 0 ? attackers : squad;

  const goalCounts = new Map<string, number>();
  const assistCounts = new Map<string, number>();

  for (let g = 0; g < goalsFor; g++) {
    const scorer = scorerPool[Math.floor(rng() * scorerPool.length)];
    const assister = squad[Math.floor(rng() * squad.length)];
    goalCounts.set(scorer.id, (goalCounts.get(scorer.id) ?? 0) + 1);
    if (assister && assister.id !== scorer.id && rng() < 0.72) {
      assistCounts.set(assister.id, (assistCounts.get(assister.id) ?? 0) + 1);
    }
    scorers.push({
      minute: clamp(Math.floor(5 + rng() * 84), 1, 90),
      clubId,
      playerId: scorer.id,
      playerName: scorer.name,
    });
  }

  let best: { id: string; name: string; rating: number } | undefined;

  for (const p of squad.slice(0, 11)) {
    const g = goalCounts.get(p.id) ?? 0;
    const a = assistCounts.get(p.id) ?? 0;
    const baseRating =
      6.4 +
      (goalsFor > goalsAgainst ? 0.45 : goalsFor < goalsAgainst ? -0.35 : 0.05) +
      g * 0.75 +
      a * 0.4 +
      (rng() * 0.8 - 0.35);
    const rating = clamp(Number(baseRating.toFixed(1)), 5.4, 9.6);
    const prev = p.youthSeasonStats ?? {
      apps: 0,
      goals: 0,
      assists: 0,
      ratingSum: 0,
      ratingCount: 0,
      cleanSheets: 0,
    };
    const cs = p.position === 'GK' && goalsAgainst === 0 ? 1 : 0;

    // Standout U-19 match performances drive real CA/attribute development synchronized to focus
    const updatedPlayer: Player = {
      ...p,
      attributes: { ...p.attributes },
      sharpness: clamp(p.sharpness + 6, 40, 100),
      youthSeasonStats: {
        apps: prev.apps + 1,
        goals: prev.goals + g,
        assists: prev.assists + a,
        ratingSum: Number((prev.ratingSum + rating).toFixed(2)),
        ratingCount: prev.ratingCount + 1,
        cleanSheets: prev.cleanSheets + cs,
      },
    };
    if (rating >= 7.7 && updatedPlayer.ca < updatedPlayer.dynamicPa && rng() < 0.34) {
      updatedPlayer.ca = Math.min(updatedPlayer.dynamicPa, updatedPlayer.ca + 1);
      syncAttributesToCaGain(updatedPlayer, 1, rng);
    }

    players[p.id] = updatedPlayer;

    if (!best || rating > best.rating) {
      best = { id: p.id, name: p.name, rating };
    }
  }

  return { scorers, motm: best };
}

/**
 * Advances Global U-19 Academy League matches and Tier 2 Development Loans on a calendar date
 */
export function advanceLivingAcademyForDate(career: CareerState, targetDate: string): CareerState {
  let nextCareer = career;
  const yl = career.globalYouthLeague;

  if (yl && Array.isArray(yl.matches)) {
    const dueMatches = yl.matches.filter((m) => m && !m.played && m.date <= targetDate);
    if (dueMatches.length > 0) {
      const nextPlayers = { ...career.players };
      let nextStandings = [...yl.standings];
      const matchMap = new Map(yl.matches.map((m) => [m.id, m]));

      for (const m of dueMatches) {
        const homeClub = career.clubs[m.homeClubId];
        const awayClub = career.clubs[m.awayClubId];
        if (!homeClub || !awayClub) continue;

        let seed = 0;
        for (let i = 0; i < m.id.length; i++) seed = (seed * 31 + m.id.charCodeAt(i)) >>> 0;
        const rng = seededRng(seed + career.season * 997);

        const homeStrength = homeClub.reputation * 0.75 + 4;
        const awayStrength = awayClub.reputation * 0.75;
        const diff = (homeStrength - awayStrength) / 28;
        const homeGoals = clamp(Math.round(Math.max(0, 1.35 + diff + (rng() * 2.2 - 1.0))), 0, 6);
        const awayGoals = clamp(Math.round(Math.max(0, 1.15 - diff + (rng() * 2.2 - 1.0))), 0, 6);

        const hRes = creditYouthMatchPlayers(nextPlayers, m.homeClubId, homeGoals, awayGoals, rng);
        const aRes = creditYouthMatchPlayers(nextPlayers, m.awayClubId, awayGoals, homeGoals, rng);

        const motm =
          hRes.motm && aRes.motm
            ? hRes.motm.rating >= aRes.motm.rating
              ? hRes.motm
              : aRes.motm
            : hRes.motm ?? aRes.motm;

        matchMap.set(m.id, {
          ...m,
          played: true,
          homeGoals,
          awayGoals,
          winnerClubId: homeGoals > awayGoals ? m.homeClubId : awayGoals > homeGoals ? m.awayClubId : undefined,
          scorers: [...hRes.scorers, ...aRes.scorers].sort((a, b) => a.minute - b.minute),
          motmPlayerId: motm?.id,
          motmPlayerName: motm?.name,
          motmRating: motm?.rating,
        });

        nextStandings = applyStandingsRowUpdate(nextStandings, m.homeClubId, m.awayClubId, homeGoals, awayGoals);
      }

      const updatedMatches = yl.matches.map((m) => matchMap.get(m.id) ?? m);
      const allPlayed = updatedMatches.every((m) => m.played);
      const sorted = sortGlobalYouthStandings(nextStandings);

      // Compute top scorer among participating clubs
      const clubSet = new Set(yl.clubIds);
      const youthScorers = Object.values(nextPlayers)
        .filter((p) => p.clubId && clubSet.has(p.clubId) && (p.youthSeasonStats?.goals ?? 0) > 0)
        .sort((a, b) => (b.youthSeasonStats?.goals ?? 0) - (a.youthSeasonStats?.goals ?? 0));
      const topScorer = youthScorers[0];

      nextCareer = {
        ...nextCareer,
        players: nextPlayers,
        globalYouthLeague: {
          ...yl,
          matches: updatedMatches,
          standings: nextStandings,
          championClubId: allPlayed ? sorted[0]?.clubId : yl.championClubId,
          runnerUpClubId: allPlayed ? sorted[1]?.clubId : yl.runnerUpClubId,
          topScorerPlayerId: topScorer?.id,
          topScorerName: topScorer?.name,
          topScorerGoals: topScorer?.youthSeasonStats?.goals,
        },
      };
    }
  }

  // Simulate weekly Tier 2 Development Loan appearances on Sundays (day === 0)
  const dt = new Date(`${targetDate}T00:00:00Z`);
  if (!Number.isNaN(dt.getTime()) && dt.getUTCDay() === 0) {
    nextCareer = simulateDevelopmentLoansWeek(nextCareer, targetDate);
  }

  // Monthly Living Academy Evaluation (Mentoring + Role Training + Readiness + Monthly Report)
  const curMonth = monthKeyOf(targetDate);
  if (nextCareer.lastAcademyReportMonth !== curMonth && dt.getUTCDate() >= 25) {
    nextCareer = runMonthlyAcademyEvaluation(nextCareer, targetDate);
  }

  return nextCareer;
}

function simulateDevelopmentLoansWeek(career: CareerState, dateISO: string): CareerState {
  const userOutLoans = (career.activeLoans ?? []).filter(
    (l) => l.status === 'ACTIVE' && l.fromClubId === career.userClubId,
  );
  if (userOutLoans.length === 0) return career;

  const userClub = career.clubs[career.userClubId];
  const nextPlayers = { ...career.players };
  const newInbox = [...career.inbox];
  const curMonth = monthKeyOf(dateISO);
  const seed = career.currentWeek * 1337 + career.season * 97;
  const rng = seededRng(seed);

  for (const loan of userOutLoans) {
    const p = nextPlayers[loan.playerId];
    if (!p) continue;
    const destClub = career.clubs[loan.toClubId];
    const leagueLabel = destClub?.worldLeagueId
      ? getLeagueMeta(destClub.worldLeagueId).shortName
      : 'Div 2';

    const prev = p.loanSeasonStats ?? {
      clubName: destClub?.name ?? 'Loan Club',
      leagueLabel,
      apps: 0,
      goals: 0,
      assists: 0,
      avgRating: 6.7,
      caGain: 0,
    };

    const loanStartedWeek = p.loanStartedWeek ?? Math.max(1, career.currentWeek - prev.apps);
    const weeksOnLoan = Math.max(1, career.currentWeek - loanStartedWeek + 1);

    // Realistic play probability based on how ready the player's CA is for the loan club's level
    const destBaselineCa = (destClub?.reputation ?? 60) - 7;
    const caDiff = p.ca - destBaselineCa;
    const playProb = clamp(0.68 + caDiff * 0.035, 0.18, 0.92);
    const playedMatch = p.injuryDays === 0 && rng() < playProb;

    if (!playedMatch) {
      // Check if loaned wonderkid/youth is bench-warming (<35% games after 4+ weeks) -> stall growth & advise recall
      const playShare = prev.apps / weeksOnLoan;
      let nextAlertMonth = p.loanStallAlertMonth;
      if (weeksOnLoan >= 4 && playShare < 0.35 && nextAlertMonth !== curMonth) {
        nextAlertMonth = curMonth;
        newInbox.unshift({
          id: `loan_stall_${loan.id}_${curMonth}`,
          date: dateISO,
          category: 'Academy',
          titleId: `Peringatan Pinjaman: ${p.name} Jarang Dimainkan`,
          titleEn: `Loan Alert: ${p.name} Struggling for Minutes`,
          bodyId: `${p.name} hanya bermain ${prev.apps} dari ${weeksOnLoan} pekan di ${destClub?.name ?? prev.clubName} (${Math.round(playShare * 100)}%). Perkembangan CA terhambat — pertimbangkan untuk menarik kembali (Recall) agar menit bermainnya terjaga.`,
          bodyEn: `${p.name} has appeared in only ${prev.apps} of ${weeksOnLoan} weeks at ${destClub?.name ?? prev.clubName} (${Math.round(playShare * 100)}%). Development has stalled — consider recalling them to protect their progression.`,
          read: false,
        });
      }
      nextPlayers[p.id] = {
        ...p,
        loanStartedWeek,
        loanStallAlertMonth: nextAlertMonth,
        loanSeasonStats: prev,
      };
      continue;
    }

    const cat = getPositionCategory(p.position);
    const g = cat === 'FWD' ? (rng() < 0.36 ? 1 : 0) : cat === 'MID' ? (rng() < 0.16 ? 1 : 0) : rng() < 0.05 ? 1 : 0;
    const a = cat === 'MID' || cat === 'FWD' ? (rng() < 0.22 ? 1 : 0) : rng() < 0.08 ? 1 : 0;
    const matchRating = clamp(Number((6.5 + g * 0.7 + a * 0.45 + (rng() * 1.0 - 0.35)).toFixed(1)), 5.8, 9.2);
    const totalApps = prev.apps + 1;
    const avgRating = Number(((prev.avgRating * prev.apps + matchRating) / totalApps).toFixed(2));
    const playShare = totalApps / weeksOnLoan;

    // Competitive loan tier check: playing 60%+ at a competitive tier drives strong wonderkid growth
    const competitiveTier = !destClub || !userClub || destClub.reputation >= userClub.reputation - 20;
    const strongLoanGrowth = playShare >= 0.6 && competitiveTier;
    const remainingPotential = Math.max(0, p.dynamicPa - p.ca);
    const detFactor = clamp(0.75 + (p.attributes.determination / 20) * 0.45, 0.75, 1.2);

    const updatedLoanPlayer: Player = {
      ...p,
      loanStartedWeek,
      attributes: { ...p.attributes },
      sharpness: clamp(p.sharpness + 5, 60, 100),
    };

    let caGain = 0;
    const loanGrowthProb = strongLoanGrowth
      ? clamp((matchRating >= 7.0 ? 0.32 : 0.20) * detFactor * (remainingPotential >= 12 ? 1.25 : 0.9), 0.08, 0.42)
      : playShare >= 0.35
      ? 0.09 * detFactor
      : 0; // Bench-warming stalls growth

    if (updatedLoanPlayer.ca < updatedLoanPlayer.dynamicPa && rng() < loanGrowthProb) {
      updatedLoanPlayer.ca = Math.min(updatedLoanPlayer.dynamicPa, updatedLoanPlayer.ca + 1);
      caGain = 1;
      syncAttributesToCaGain(updatedLoanPlayer, 1, rng);
    }

    updatedLoanPlayer.loanSeasonStats = {
      clubName: destClub?.name ?? prev.clubName,
      leagueLabel,
      apps: totalApps,
      goals: prev.goals + g,
      assists: prev.assists + a,
      avgRating,
      caGain: prev.caGain + caGain,
    };

    if (caGain > 0) {
      updatedLoanPlayer.monthlyProgressLog = [
        ...(p.monthlyProgressLog ?? []).slice(-11),
        {
          date: dateISO,
          monthLabel: formatMonthLabel(dateISO),
          caBefore: p.ca,
          caAfter: updatedLoanPlayer.ca,
          deltaCa: caGain,
          highlightId: `Tampil reguler ${Math.round(playShare * 100)}% di ${destClub?.shortName ?? 'Pinjaman'} (${matchRating.toFixed(1)})`,
          highlightEn: `Regular starts (${Math.round(playShare * 100)}%) at ${destClub?.shortName ?? 'Loan'} (${matchRating.toFixed(1)} rtg)`,
          source: 'DIV2_LOAN',
        },
      ];
    }

    nextPlayers[p.id] = updatedLoanPlayer;
  }

  return {
    ...career,
    players: nextPlayers,
    inbox: newInbox.slice(0, 60),
  };
}

/**
 * Runs monthly evaluation for:
 * 1) Senior Mentoring pairs (mental boosts + trait inheritance at 100%)
 * 2) Academy Role Training & CA growth
 * 3) Readiness classification (READY_PROMOTE / LOAN_DIV2 / RAPID_GROWTH / DEVELOPING)
 * 4) Monthly Academy Director Inbox summary
 */
export function runMonthlyAcademyEvaluation(career: CareerState, dateISO: string): CareerState {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return career;

  const nextPlayers = { ...career.players };
  const seniorPlayers = Object.values(nextPlayers).filter(
    (p) => p.clubId === userClub.id && !p.isAcademy,
  );
  const seniorAvgCa =
    seniorPlayers.length > 0
      ? Math.round(seniorPlayers.reduce((s, p) => s + p.ca, 0) / seniorPlayers.length)
      : 68;

  const rng = seededRng(career.currentWeek * 4999 + career.season * 311 + dateISO.length);
  const monthLabel = formatMonthLabel(dateISO);

  // 1. Evaluate Senior-to-Youth Mentoring Groups (up to 3 groups, +1 to +2 mental growth per half-season)
  const nextPairs: AcademyMentoringPair[] = [];
  const mentoredBoostMap = new Map<string, { trait?: PlayerTrait; mentalNoteId: string; mentalNoteEn: string }>();

  for (const pair of career.academyMentoringPairs ?? []) {
    const mentor = nextPlayers[pair.mentorId];
    const mentee = nextPlayers[pair.menteeId];
    if (!mentor || !mentee || mentor.clubId !== userClub.id || mentee.clubId !== userClub.id || mentee.age > 21) {
      continue;
    }

    // Mentor quality driven by Determination & Composure (high mentors accelerate progress)
    const mentorMentalAvg = ((mentor.attributes?.determination ?? 10) + (mentor.attributes?.composure ?? 10)) / 2;
    const mentorStepBonus = mentorMentalAvg >= 15 ? 4 : mentorMentalAvg >= 13 ? 2 : 0;
    const step = 16 + mentorStepBonus + Math.floor(rng() * 5); // ~5-6 months to hit 100% (~half-season)
    const nextPct = Math.min(100, (pair.progressPct ?? 0) + step);
    const prevMilestone = Math.floor((pair.progressPct ?? 0) / 50);
    const nextMilestone = Math.floor(nextPct / 50);
    if (!mentee.attributes || !mentor.attributes) continue;
    const nextAttrs = { ...mentee.attributes };
    let mentalBoosted = false;
    let boostedLabel = '';

    // Transfer +1 to +2 mental attributes per half-season (at 50% and 100% milestones)
    if (nextMilestone > prevMilestone) {
      const mentalKeys: Array<'determination' | 'composure' | 'decisions' | 'workRate'> = [
        'determination',
        'composure',
        'decisions',
        'workRate',
      ];
      // Prioritize attributes where mentor exceeds mentee
      const sortedKeys = [...mentalKeys].sort(
        (a, b) => (mentor.attributes[b] - nextAttrs[b]) - (mentor.attributes[a] - nextAttrs[a]),
      );
      const targetKey = sortedKeys[0];
      const ceiling = Math.min(20, Math.max(nextAttrs[targetKey], mentor.attributes[targetKey]));
      if (nextAttrs[targetKey] < ceiling) {
        nextAttrs[targetKey] = clamp(nextAttrs[targetKey] + 1, 1, 20);
        mentalBoosted = true;
        boostedLabel =
          targetKey === 'determination'
            ? 'Determination'
            : targetKey === 'composure'
            ? 'Composure'
            : targetKey === 'decisions'
            ? 'Decisions'
            : 'Work Rate';
      } else if (nextAttrs.composure < 19 && rng() < 0.55) {
        nextAttrs.composure = clamp(nextAttrs.composure + 1, 1, 20);
        mentalBoosted = true;
        boostedLabel = 'Composure';
      }
    }

    let inheritedTrait = pair.completedTrait;
    let nextTraits = [...(mentee.traits ?? [])];
    if (nextPct >= 100 && !pair.completedTrait && pair.traitTarget && !nextTraits.includes(pair.traitTarget)) {
      nextTraits.push(pair.traitTarget);
      inheritedTrait = pair.traitTarget;
    }

    const nextCa =
      mentee.ca < mentee.dynamicPa && mentalBoosted && rng() < 0.55 ? mentee.ca + 1 : mentee.ca;
    nextPlayers[mentee.id] = {
      ...mentee,
      ca: nextCa,
      attributes: nextAttrs,
      traits: nextTraits,
      morale: clamp(mentee.morale + 3, 30, 100),
    };

    mentoredBoostMap.set(mentee.id, {
      trait: inheritedTrait && inheritedTrait !== pair.completedTrait ? inheritedTrait : undefined,
      mentalNoteId:
        inheritedTrait && inheritedTrait !== pair.completedTrait
          ? `Mewarisi trait ${inheritedTrait} dari mentor ${mentor.name}`
          : mentalBoosted
          ? `Mentoring ${mentor.name}: +1 ${boostedLabel} (${nextPct}%)`
          : `Mentoring aktif bersama ${mentor.name} (${nextPct}%)`,
      mentalNoteEn:
        inheritedTrait && inheritedTrait !== pair.completedTrait
          ? `Inherited ${inheritedTrait} trait from mentor ${mentor.name}`
          : mentalBoosted
          ? `Mentored by ${mentor.name}: +1 ${boostedLabel} (${nextPct}%)`
          : `Active mentoring with ${mentor.name} (${nextPct}%)`,
    });

    nextPairs.push({
      ...pair,
      progressPct: nextPct,
      completedTrait: inheritedTrait,
      mentalGainCount: (pair.mentalGainCount ?? 0) + (mentalBoosted ? 1 : 0),
    });
  }

  // 2. Evaluate all User Club Academy Players (Role Curriculum + Readiness + Progress Log)
  const academyPlayers = Object.values(nextPlayers).filter(
    (p) => p.clubId === userClub.id && p.isAcademy,
  );
  let standoutName = '';
  let standoutDelta = 0;

  const clubStaffRatings = getClubScoutingStaffRatings(userClub.id, career.staff ?? {});
  const hoydFactor = clamp(0.82 + (clubStaffRatings.hoydJudging / 20) * 0.36, 0.82, 1.18);
  const trainingFacilityFactor = clamp(
    0.7 + ((userClub.finances?.trainingFacilityLevel ?? 10) / 20) * 0.5,
    0.7,
    1.2,
  );

  for (const p of academyPlayers) {
    if (!p || !p.attributes) continue;
    const caBefore = p.ca;
    const updatedAcad: Player = {
      ...p,
      attributes: { ...p.attributes },
    };

    const yApps = p.youthSeasonStats?.apps ?? 0;
    const yAvg =
      p.youthSeasonStats && p.youthSeasonStats.ratingCount > 0
        ? p.youthSeasonStats.ratingSum / p.youthSeasonStats.ratingCount
        : 6.6;
    const remainingPotential = Math.max(0, (p.dynamicPa ?? p.ca) - p.ca);
    const detFactor = clamp(0.75 + ((p.attributes?.determination ?? 10) / 20) * 0.45, 0.75, 1.2);
    const rehabFactor = (p.severeRehabRemainingDays ?? 0) > 0 ? 0.65 : 1.0;

    const growthChance = clamp(
      (0.24 +
        (remainingPotential >= 14 ? 0.22 : remainingPotential >= 8 ? 0.12 : 0.04) +
        (yApps >= 2 && yAvg >= 7.0 ? 0.18 : 0) +
        (p.fastTrackSenior ? 0.1 : 0) +
        (p.mentorId ? 0.1 : 0)) *
        hoydFactor *
        trainingFacilityFactor *
        detFactor *
        rehabFactor,
      0.05,
      0.72,
    );

    if (updatedAcad.ca < updatedAcad.dynamicPa && updatedAcad.injuryDays === 0 && rng() < growthChance) {
      updatedAcad.ca = Math.min(updatedAcad.dynamicPa, updatedAcad.ca + 1);
      syncAttributesToCaGain(updatedAcad, 1, rng);
    }

    const caAfter = updatedAcad.ca;
    const nextAttrs = updatedAcad.attributes;

    const deltaCa = caAfter - caBefore;
    if (deltaCa > standoutDelta || (!standoutName && yAvg >= 7.2)) {
      standoutDelta = deltaCa;
      standoutName = p.name;
    }

    let readiness: Player['academyReadiness'] = 'DEVELOPING';
    if (caAfter >= seniorAvgCa - 7) {
      readiness = 'READY_PROMOTE';
    } else if (p.age >= 17 && caAfter >= seniorAvgCa - 15 && p.dynamicPa >= seniorAvgCa) {
      readiness = 'LOAN_DIV2';
    } else if (deltaCa >= 1 || yAvg >= 7.3) {
      readiness = 'RAPID_GROWTH';
    }

    const mentorNote = mentoredBoostMap.get(p.id);
    const highlightId = mentorNote
      ? mentorNote.mentalNoteId
      : p.roleTrainingTarget
      ? `Kurikulum peran ${p.roleTrainingTarget}${deltaCa > 0 ? ` (+${deltaCa} CA)` : ''}`
      : yApps > 0
      ? `Progres Liga U-19 (${yApps} laga, avg ${yAvg.toFixed(1)})`
      : 'Latihan dasar akademi bulanan';

    const highlightEn = mentorNote
      ? mentorNote.mentalNoteEn
      : p.roleTrainingTarget
      ? `${p.roleTrainingTarget} curriculum${deltaCa > 0 ? ` (+${deltaCa} CA)` : ''}`
      : yApps > 0
      ? `U-19 League progress (${yApps} apps, ${yAvg.toFixed(1)} avg)`
      : 'Monthly academy fundamentals';

    const entry: AcademyProgressEntry = {
      date: dateISO,
      monthLabel,
      caBefore,
      caAfter,
      deltaCa,
      highlightId,
      highlightEn,
      source: mentorNote ? 'MENTORING' : p.fastTrackSenior ? 'FAST_TRACK' : yApps > 0 ? 'U19_MATCH' : 'TRAINING',
    };

    nextPlayers[p.id] = {
      ...p,
      ca: caAfter,
      attributes: nextAttrs,
      academyReadiness: readiness,
      monthlyProgressLog: [...(p.monthlyProgressLog ?? []).slice(-11), entry],
    };
  }

  // 3. Generate Loan Reports for loaned-out academy / youth players
  const newLoanReports: AcademyLoanReport[] = [];
  for (const loan of (career.activeLoans ?? []).filter((l) => l.status === 'ACTIVE' && l.fromClubId === userClub.id)) {
    const lp = nextPlayers[loan.playerId];
    const dest = career.clubs[loan.toClubId];
    if (!lp || !dest || !lp.loanSeasonStats) continue;
    newLoanReports.push({
      id: `loan_rep_${loan.id}_${dateISO}`,
      date: dateISO,
      playerId: lp.id,
      playerName: lp.name,
      destinationClubId: dest.id,
      destinationClubName: dest.name,
      leagueLabel: lp.loanSeasonStats.leagueLabel,
      appsDelta: lp.loanSeasonStats.apps,
      goalsDelta: lp.loanSeasonStats.goals,
      assistsDelta: lp.loanSeasonStats.assists,
      avgRating: lp.loanSeasonStats.avgRating,
      caGain: lp.loanSeasonStats.caGain,
      summaryId: `${lp.name} mencatat ${lp.loanSeasonStats.apps} laga (${lp.loanSeasonStats.goals}G/${lp.loanSeasonStats.assists}A, avg ${lp.loanSeasonStats.avgRating.toFixed(2)}) di ${dest.name}.`,
      summaryEn: `${lp.name} logged ${lp.loanSeasonStats.apps} apps (${lp.loanSeasonStats.goals}G/${lp.loanSeasonStats.assists}A, ${lp.loanSeasonStats.avgRating.toFixed(2)} avg) at ${dest.name}.`,
      season: career.season,
    });
  }

  const readyCount = Object.values(nextPlayers).filter(
    (p) => p.clubId === userClub.id && p.isAcademy && p.academyReadiness === 'READY_PROMOTE',
  ).length;

  const inboxMsg = {
    id: `acad_report_${dateISO}`,
    date: dateISO,
    category: 'Academy' as const,
    titleId: `Laporan Akademi Bulanan (${monthLabel})`,
    titleEn: `Monthly Academy Report (${monthLabel})`,
    bodyId: `${academyPlayers.length} talenta akademi telah dievaluasi. ${
      standoutName ? `Prospek paling menonjol bulan ini: ${standoutName}. ` : ''
    }${readyCount > 0 ? `${readyCount} pemain dinilai Siap Promosi ke tim utama.` : 'Pertimbangkan Mentoring Senior atau Pinjaman Kasta 2 untuk mempercepat progres CA.'}`,
    bodyEn: `${academyPlayers.length} academy prospects evaluated. ${
      standoutName ? `Standout prospect this month: ${standoutName}. ` : ''
    }${readyCount > 0 ? `${readyCount} player(s) rated Ready for Senior Promotion.` : 'Consider Senior Mentoring or Tier 2 Development Loans to accelerate CA growth.'}`,
    read: false,
  };

  return {
    ...career,
    players: nextPlayers,
    academyMentoringPairs: nextPairs,
    academyLoanReports: [...newLoanReports, ...(career.academyLoanReports ?? [])].slice(0, 120),
    lastAcademyReportMonth: monthKeyOf(dateISO),
    inbox: [inboxMsg, ...career.inbox].slice(0, 60),
  };
}

// ============================================================================
// INTERACTIVE MANAGER ACTIONS FOR LIVING ACADEMY
// ============================================================================

export const MAX_MENTORING_GROUPS = 3;
export const MAX_MENTEES_PER_GROUP = 2;

export function assignAcademyMentor(
  career: CareerState,
  mentorId: string,
  menteeId: string,
): CareerState {
  const mentor = career.players[mentorId];
  const mentee = career.players[menteeId];
  if (!mentor || !mentee) return career;
  // Senior mentor must be age >= 27 (non-academy); youth mentee must be age <= 20
  if (mentor.isAcademy || mentor.age < 27) return career;
  if (mentee.age > 20 || mentor.id === mentee.id) return career;

  const existing = (career.academyMentoringPairs ?? []).filter((p) => p.menteeId !== menteeId);
  // Enforce max 3 distinct Mentoring Groups across the club
  const activeMentorGroups = new Set(existing.map((p) => p.mentorId));
  if (!activeMentorGroups.has(mentorId) && activeMentorGroups.size >= MAX_MENTORING_GROUPS) {
    return career;
  }
  // Limit each senior mentor group to 2 youth mentees max
  const mentorCurrentCount = existing.filter((p) => p.mentorId === mentorId).length;
  if (mentorCurrentCount >= MAX_MENTEES_PER_GROUP) return career;

  const menteeTraits = new Set(mentee.traits ?? []);
  const traitTarget = (mentor.traits ?? []).find((t) => !menteeTraits.has(t));

  const newPair: AcademyMentoringPair = {
    mentorId,
    menteeId,
    startedDate: career.currentDate,
    traitTarget,
    progressPct: 10,
    mentalGainCount: 0,
  };

  return {
    ...career,
    players: {
      ...career.players,
      [menteeId]: {
        ...mentee,
        mentorId,
      },
    },
    academyMentoringPairs: [...existing, newPair],
  };
}

export function removeAcademyMentor(career: CareerState, menteeId: string): CareerState {
  const mentee = career.players[menteeId];
  if (!mentee) return career;
  return {
    ...career,
    players: {
      ...career.players,
      [menteeId]: {
        ...mentee,
        mentorId: null,
      },
    },
    academyMentoringPairs: (career.academyMentoringPairs ?? []).filter((p) => p.menteeId !== menteeId),
  };
}

export function setAcademyRoleTarget(
  career: CareerState,
  playerId: string,
  role: PlayerRole | null,
): CareerState {
  const p = career.players[playerId];
  if (!p) return career;
  return {
    ...career,
    players: {
      ...career.players,
      [playerId]: {
        ...p,
        roleTrainingTarget: role,
      },
    },
  };
}

export function toggleFastTrackSenior(career: CareerState, playerId: string): CareerState {
  const p = career.players[playerId];
  if (!p || !p.isAcademy) return career;
  return {
    ...career,
    players: {
      ...career.players,
      [playerId]: {
        ...p,
        fastTrackSenior: !p.fastTrackSenior,
        availableForReserves: true,
      },
    },
  };
}

/**
 * One-click Development Loan Pipeline: sends an academy prospect (17-20) to an active Tier 2 club
 * with guaranteed regular starter minutes & emergency Recall option.
 */
export function sendAcademyPlayerToDiv2Loan(
  career: CareerState,
  playerId: string,
): { career: CareerState; destinationClubName: string | null; leagueLabel: string | null } {
  const p = career.players[playerId];
  const userClub = career.clubs[career.userClubId];
  if (!p || !userClub || !canExecutePlayerDeal(p, userClub.id, career)) {
    return { career, destinationClubName: null, leagueLabel: null };
  }

  // Prefer Tier 2 clubs in user's own nation first, then any active Tier 2 club
  const allClubs = Object.values(career.clubs).filter((c) => c.id !== userClub.id);
  const sameNationDiv2 = allClubs.filter(
    (c) => c.nationId === userClub.nationId && c.division === 2,
  );
  const anyDiv2 = allClubs.filter((c) => c.division === 2 || c.tier === 'LIGA_2');
  const pool = sameNationDiv2.length > 0 ? sameNationDiv2 : anyDiv2.length > 0 ? anyDiv2 : allClubs;
  if (pool.length === 0) {
    return { career, destinationClubName: null, leagueLabel: null };
  }

  // Pick club whose reputation fits the prospect nicely
  const sorted = [...pool].sort(
    (a, b) => Math.abs(a.reputation - (p.ca + 4)) - Math.abs(b.reputation - (p.ca + 4)),
  );
  const destClub = sorted[0];
  const leagueLabel = destClub.worldLeagueId
    ? getLeagueMeta(destClub.worldLeagueId).shortName
    : 'Division 2';

  const loanId = `devloan_${p.id}_s${career.season}_${Date.now().toString(36)}`;
  const loanRecord: ActiveLoanAgreement = {
    id: loanId,
    playerId: p.id,
    playerName: p.name,
    fromClubId: userClub.id,
    toClubId: destClub.id,
    startDate: career.currentDate,
    endSeason: career.season,
    monthlyLoanFee: 0,
    wageSplitPct: 50,
    optionToBuyFee: 0,
    isMandatoryBuy: false,
    mandatoryAppsThreshold: 0,
    appearancesOnLoan: 0,
    canRecall: true,
    baselineCa: p.ca,
    extensionCount: 0,
    status: 'ACTIVE',
  };

  const updatedPlayer: Player = {
    ...p,
    clubId: destClub.id,
    shirtNumber: assignUniqueShirtNumber(career.players, destClub.id, p.position, p.shirtNumber, p.id),
    isAcademy: false,
    loanedFromClubId: userClub.id,
    activeLoanId: loanId,
    isLoanedOut: true,
    transferLockedUntilWindowEnd: true,
    loanDecisionStatus: 'NONE',
    fastTrackSenior: false,
    loanSeasonStats: {
      clubName: destClub.name,
      leagueLabel,
      apps: 0,
      goals: 0,
      assists: 0,
      avgRating: 6.7,
      caGain: 0,
    },
  };

  const inboxMsg = {
    id: `inbox_devloan_${loanId}`,
    date: career.currentDate,
    category: 'Academy' as const,
    titleId: `Pinjaman Pengembangan Kasta 2: ${p.name}`,
    titleEn: `Tier 2 Development Loan: ${p.name}`,
    bodyId: `${p.name} resmi dipinjamkan ke ${destClub.name} (${leagueLabel}) untuk jam terbang reguler. Laporan performa akan dikirim rutin dan opsi Recall aktif kapan saja.`,
    bodyEn: `${p.name} joined ${destClub.name} (${leagueLabel}) on a development loan with guaranteed starter minutes. Regular reports will arrive and Recall is available anytime.`,
    read: false,
  };

  const nextCareer: CareerState = {
    ...career,
    incomingOffers: [...(career.incomingOffers ?? [])],
    deadlineDayOffers: [...(career.deadlineDayOffers ?? [])],
    players: {
      ...career.players,
      [p.id]: updatedPlayer,
    },
    activeLoans: upsertActiveLoan(career.activeLoans, loanRecord),
    inbox: [inboxMsg, ...career.inbox].slice(0, 60),
  };
  purgeCompetingOffersForPlayer(nextCareer, p.id);

  return {
    career: nextCareer,
    destinationClubName: destClub.name,
    leagueLabel,
  };
}

export function recallAcademyDevLoan(career: CareerState, playerId: string): CareerState {
  const p = career.players[playerId];
  if (!p || p.loanedFromClubId !== career.userClubId) return career;

  const nextLoans = (career.activeLoans ?? []).map((l) =>
    l.playerId === playerId && l.status === 'ACTIVE'
      ? { ...l, status: 'RECALLED' as const }
      : l,
  );

  const userClub = career.clubs[career.userClubId];
  const currentSeniors = Object.values(career.players).filter(
    (pl) => pl && pl.clubId === career.userClubId && !pl.isAcademy,
  );
  const top11Sorted = [...currentSeniors].sort((a, b) => b.ca - a.ca);
  const starterThreshold =
    top11Sorted.length > 0
      ? Math.round(
          top11Sorted.slice(0, Math.min(11, top11Sorted.length)).reduce((s, pl) => s + pl.ca, 0) /
            Math.min(11, top11Sorted.length),
        ) - 4
      : (userClub?.reputation ?? 65) - 6;
  const shouldRouteToU21 =
    p.age <= 20 &&
    (currentSeniors.length >= 23 && (p.ca < starterThreshold || currentSeniors.length >= 27));

  return {
    ...career,
    players: {
      ...career.players,
      [playerId]: {
        ...p,
        clubId: career.userClubId,
        shirtNumber: assignUniqueShirtNumber(career.players, career.userClubId, p.position, p.shirtNumber, playerId, {
          club: userClub,
          isAcademy: shouldRouteToU21,
          age: p.age,
        }),
        isAcademy: shouldRouteToU21,
        squadRole: shouldRouteToU21 ? 'Prospect' : p.squadRole,
        loanedFromClubId: null,
        activeLoanId: null,
        isLoanedOut: false,
        transferLockedUntilWindowEnd: false,
      },
    },
    activeLoans: nextLoans,
  };
}

export function applyGlobalYouthMatchResult(
  career: CareerState,
  matchId: string,
  homeGoals: number,
  awayGoals: number,
  scorers: Array<{ minute: number; clubId: string; playerId?: string; playerName: string }>,
  motm?: { playerId?: string; playerName?: string; rating?: number },
): CareerState {
  const yl = career.globalYouthLeague;
  if (!yl) return career;
  const target = yl.matches.find((m) => m.id === matchId);
  if (!target || target.played) return career;

  const nextPlayers = { ...career.players };
  const goalMap = new Map<string, number>();
  for (const sc of scorers) {
    if (sc.playerId) goalMap.set(sc.playerId, (goalMap.get(sc.playerId) ?? 0) + 1);
  }

  for (const cid of [target.homeClubId, target.awayClubId]) {
    const squad = getClubYouthSquad(nextPlayers, cid).slice(0, 11);
    const gf = cid === target.homeClubId ? homeGoals : awayGoals;
    const ga = cid === target.homeClubId ? awayGoals : homeGoals;
    for (const p of squad) {
      const g = goalMap.get(p.id) ?? 0;
      const prev = p.youthSeasonStats ?? { apps: 0, goals: 0, assists: 0, ratingSum: 0, ratingCount: 0, cleanSheets: 0 };
      const rtg = clamp(Number((6.7 + (gf > ga ? 0.5 : gf < ga ? -0.3 : 0.1) + g * 0.8).toFixed(1)), 5.8, 9.6);
      nextPlayers[p.id] = {
        ...p,
        ca: g > 0 && p.ca < p.dynamicPa ? p.ca + 1 : p.ca,
        sharpness: clamp(p.sharpness + 8, 50, 100),
        youthSeasonStats: {
          apps: prev.apps + 1,
          goals: prev.goals + g,
          assists: prev.assists,
          ratingSum: Number((prev.ratingSum + rtg).toFixed(2)),
          ratingCount: prev.ratingCount + 1,
          cleanSheets: prev.cleanSheets + (p.position === 'GK' && ga === 0 ? 1 : 0),
        },
      };
    }
  }

  const nextMatches = yl.matches.map((m) =>
    m.id === matchId
      ? {
          ...m,
          played: true,
          homeGoals,
          awayGoals,
          winnerClubId: homeGoals > awayGoals ? m.homeClubId : awayGoals > homeGoals ? m.awayClubId : undefined,
          scorers,
          motmPlayerId: motm?.playerId,
          motmPlayerName: motm?.playerName,
          motmRating: motm?.rating,
          userManaged: true,
        }
      : m,
  );
  const nextStandings = applyStandingsRowUpdate(yl.standings, target.homeClubId, target.awayClubId, homeGoals, awayGoals);
  const allPlayed = nextMatches.every((m) => m.played);
  const sorted = sortGlobalYouthStandings(nextStandings);
  const clubSet = new Set(yl.clubIds);
  const youthScorers = Object.values(nextPlayers)
    .filter((p) => p.clubId && clubSet.has(p.clubId) && (p.youthSeasonStats?.goals ?? 0) > 0)
    .sort((a, b) => (b.youthSeasonStats?.goals ?? 0) - (a.youthSeasonStats?.goals ?? 0));
  const topScorer = youthScorers[0];

  return {
    ...career,
    players: nextPlayers,
    globalYouthLeague: {
      ...yl,
      matches: nextMatches,
      standings: nextStandings,
      championClubId: allPlayed ? sorted[0]?.clubId : yl.championClubId,
      runnerUpClubId: allPlayed ? sorted[1]?.clubId : yl.runnerUpClubId,
      topScorerPlayerId: topScorer?.id ?? yl.topScorerPlayerId,
      topScorerName: topScorer?.name ?? yl.topScorerName,
      topScorerGoals: topScorer?.youthSeasonStats?.goals ?? yl.topScorerGoals,
    },
  };
}

// ============================================================================
// EMERGENCY ACADEMY CALL-UP SYSTEM FOR INJURY & SUSPENSION CRISES
// ============================================================================

export function isPlayerFitForMatchday(p: Player): boolean {
  return (
    p.injuryDays === 0 &&
    (p.concussionProtocolDays ?? 0) === 0 &&
    (p.suspendedMatches ?? 0) === 0 &&
    !p.onInternationalDuty &&
    !p.isLoanedOut
  );
}

function hashSeedString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSyntheticAcademyTrialist(
  club: Club,
  position: Position,
  allPlayers: Record<string, Player>,
  existingTrialists: Player[],
  index: number,
  seedHint: string,
): Player {
  const seed = hashSeedString(`grey_${club.id}_${position}_${index}_${seedHint}`);
  const rng = seededRng(seed);
  const nation = club.nationId ? getNationById(club.nationId) : undefined;
  const nationality = nation?.nameEn ?? 'Indonesia';

  const usedNames = new Set<string>();
  Object.values(allPlayers).forEach((p) => {
    if (p.clubId === club.id) usedNames.add(p.name.toLowerCase());
  });
  existingTrialists.forEach((p) => usedNames.add(p.name.toLowerCase()));

  const name = generateProceduralNameForCountry(nationality, rng, usedNames, club.city);
  const age = 16 + Math.floor(rng() * 3); // 16..18
  const ca = 45 + Math.floor(rng() * 10); // 45..54 OVR
  const dynamicPa = clamp(ca + 6 + Math.floor(rng() * 8), ca + 4, 66);
  const attributes = generateCalibratedAttributesForPosition(position, ca, rng, age);

  const combinedForNumbers: Record<string, Player> = { ...allPlayers };
  existingTrialists.forEach((t) => {
    combinedForNumbers[t.id] = t;
  });
  const id = `emg_trial_${club.id}_${position.toLowerCase()}_${seed.toString(36).slice(0, 6)}_${index}`;
  const shirtNumber = assignUniqueShirtNumber(
    combinedForNumbers,
    club.id,
    position,
    70 + ((index * 3 + Math.floor(rng() * 20)) % 28),
    id,
  );

  const secondaryMap: Record<Position, Position[]> = {
    GK: [],
    LB: ['CB'],
    CB: ['DM'],
    RB: ['CB'],
    DM: ['CM'],
    CM: ['DM', 'AM'],
    AM: ['CM'],
    LW: ['RW'],
    RW: ['LW'],
    ST: ['RW'],
  };

  return {
    id,
    clubId: club.id,
    name,
    nationality,
    isForeign: false,
    age,
    shirtNumber,
    preferredFoot: position === 'LB' || position === 'LW' ? 'Left' : 'Right',
    position,
    secondaryPositions: secondaryMap[position] ?? [],
    attributes,
    ca,
    dynamicPa,
    potentialTrend: 'Rising',
    morale: 76,
    fitness: 90 + Math.floor(rng() * 7), // 90..96%
    sharpness: 70 + Math.floor(rng() * 7), // 70..76%
    injuryDays: 0,
    wageWeekly: 0,
    contractYears: 1,
    releaseClause: 0,
    marketValue: 25_000_000,
    lastWeekValue: 25_000_000,
    transferListed: false,
    loanListed: false,
    isAcademy: true,
    isEmergencyCallUp: true,
    isGreyTrialist: true,
    trainingFocus: position === 'GK' ? 'Goalkeeping Reflexes' : 'Balanced',
    squadRole: 'Prospect',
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
    growthHistory: [],
  };
}

export interface EmergencyAcademyCallUpPlan {
  fitSeniorCount: number;
  fitAcademyCount: number;
  fitSeniorGkCount: number;
  hasSeniorShortage: boolean;
  needsStartingXICallUp: boolean;
  needsBenchCallUp: boolean;
  unavailableOrEmptyXISlots: number;
  calledUpPlayers: Player[];
  existingAcademyUsed: Player[];
  syntheticTrialists: Player[];
  mergedPlayers: Record<string, Player>;
}

/**
 * Inspects a club's fit senior squad before kickoff (or during auto-pick/auto-fix).
 * When fit seniors drop below 11 (Starting XI) or 16 (XI + minimum 5 subs) — or lack a fit GK —
 * pulls the best position-matched fit Academy prospects (`isEmergencyCallUp: true`, free youth
 * registration, exempt from senior foreign quota limits) and synthesizes temporary 45–54 OVR
 * Academy Trialists as a last resort so kickoff is never soft-locked.
 */
export function getEmergencyAcademyCallUps(
  club: Club,
  allPlayers: Record<string, Player>,
  options?: {
    formation?: FormationId;
    seedHint?: string;
  },
): EmergencyAcademyCallUpPlan {
  const formation = options?.formation ?? club.tactics.formation;
  const seedHint = options?.seedHint ?? 'matchday';
  const slotTemplates = FORMATIONS[formation] ?? FORMATIONS['4-2-3-1'];

  const clubPlayers = Object.values(allPlayers).filter(
    (p) => p.clubId === club.id && !(p.isLoanedOut && p.loanedFromClubId === club.id),
  );
  const fitSeniors = clubPlayers.filter(
    (p) => !p.isAcademy && !p.isGreyTrialist && isPlayerFitForMatchday(p),
  );
  const fitAcademyPool = clubPlayers
    .filter((p) => p.isAcademy && !p.isGreyTrialist && isPlayerFitForMatchday(p))
    .sort((a, b) => b.ca - a.ca || b.fitness - a.fitness);

  const fitSeniorGkCount = fitSeniors.filter((p) => p.position === 'GK').length;
  const unavailableOrEmptyXISlots = club.tactics.slots.filter((s) => {
    const pl = s.playerId ? allPlayers[s.playerId] : null;
    return !pl || !isPlayerFitForMatchday(pl);
  }).length;

  const missingGk = fitSeniorGkCount === 0;
  const xiShortageCount = Math.max(0, 11 - fitSeniors.length);
  const matchdayShortageCount = Math.max(0, 16 - fitSeniors.length);
  const needsStartingXICallUp = xiShortageCount > 0 || missingGk;
  const needsBenchCallUp = matchdayShortageCount > 0;
  const hasSeniorShortage = needsStartingXICallUp || needsBenchCallUp;

  // Determine exact positions needed to cover uncovered Starting XI slots + at least 5 fit subs
  const desiredPositions: Position[] = [];
  if (missingGk) {
    desiredPositions.push('GK');
  }

  // Find formation positions most underrepresented by fit seniors
  const seniorPosCounts = new Map<Position, number>();
  for (const sp of fitSeniors) {
    seniorPosCounts.set(sp.position, (seniorPosCounts.get(sp.position) ?? 0) + 1);
  }
  const slotNeeded: Position[] = [];
  const tempCounts = new Map(seniorPosCounts);
  for (const tpl of slotTemplates) {
    if (tpl.position === 'GK' && missingGk) continue;
    const avail = tempCounts.get(tpl.position) ?? 0;
    if (avail > 0) {
      tempCounts.set(tpl.position, avail - 1);
    } else {
      slotNeeded.push(tpl.position);
    }
  }

  const totalCallUpsNeeded = Math.max(
    matchdayShortageCount,
    missingGk ? 1 : 0,
    xiShortageCount,
  );

  for (const pos of slotNeeded) {
    if (desiredPositions.length >= totalCallUpsNeeded) break;
    desiredPositions.push(pos);
  }
  const benchFillCycle: Position[] = ['CB', 'CM', 'ST', 'LB', 'RW', 'DM', 'RB', 'LW', 'AM', 'GK'];
  let cycleIdx = 0;
  const maxDesiredIterations = 32;
  while (desiredPositions.length < totalCallUpsNeeded && cycleIdx < maxDesiredIterations) {
    desiredPositions.push(benchFillCycle[cycleIdx % benchFillCycle.length]);
    cycleIdx++;
  }

  const existingAcademyUsed: Player[] = [];
  const syntheticTrialists: Player[] = [];
  const usedAcademyIds = new Set<string>();

  for (let i = 0; i < desiredPositions.length; i++) {
    const targetPos = desiredPositions[i];
    // Pick best fit academy player matching targetPos (for GK, require natural/secondary GK if available)
    let bestAcad: Player | null = null;
    let bestScore = -1;
    for (const acad of fitAcademyPool) {
      if (usedAcademyIds.has(acad.id)) continue;
      const suit = getPositionSuitability(acad.position, acad.secondaryPositions, targetPos);
      if (targetPos === 'GK' && suit < 0.9) continue;
      const score = acad.ca * suit * (0.6 + (acad.fitness / 100) * 0.4);
      if (score > bestScore) {
        bestScore = score;
        bestAcad = acad;
      }
    }

    if (bestAcad) {
      usedAcademyIds.add(bestAcad.id);
      existingAcademyUsed.push({
        ...bestAcad,
        isEmergencyCallUp: true,
      });
    } else {
      // Reuse any existing fit grey trialist for this club/position first to avoid unnecessary duplicates
      const existingTrial = clubPlayers.find(
        (p) =>
          p.isGreyTrialist &&
          isPlayerFitForMatchday(p) &&
          !usedAcademyIds.has(p.id) &&
          (targetPos === 'GK' ? p.position === 'GK' : getPositionCategory(p.position) === getPositionCategory(targetPos)),
      );
      if (existingTrial) {
        usedAcademyIds.add(existingTrial.id);
        existingAcademyUsed.push({
          ...existingTrial,
          isEmergencyCallUp: true,
        });
      } else {
        const trialist = createSyntheticAcademyTrialist(
          club,
          targetPos,
          allPlayers,
          syntheticTrialists,
          i,
          seedHint,
        );
        usedAcademyIds.add(trialist.id);
        syntheticTrialists.push(trialist);
      }
    }
  }

  const calledUpPlayers = [...existingAcademyUsed, ...syntheticTrialists];
  const mergedPlayers: Record<string, Player> = { ...allPlayers };
  for (const cp of calledUpPlayers) {
    mergedPlayers[cp.id] = cp;
  }

  return {
    fitSeniorCount: fitSeniors.length,
    fitAcademyCount: fitAcademyPool.length,
    fitSeniorGkCount,
    hasSeniorShortage,
    needsStartingXICallUp,
    needsBenchCallUp,
    unavailableOrEmptyXISlots,
    calledUpPlayers,
    existingAcademyUsed,
    syntheticTrialists,
    mergedPlayers,
  };
}

export interface EmergencyAutoLineupResult {
  nextTactics: TacticsConfig;
  calledUpPlayers: Player[];
  newSyntheticTrialists: Player[];
  academyUsedCount: number;
  replacedSlotsCount: number;
  plan: EmergencyAcademyCallUpPlan;
}

/**
 * Builds a guaranteed-playable Starting XI (11 fit players) + minimum 5 fit bench subs
 * using fit seniors first, then position-matched Emergency Academy Call-Ups (`isEmergencyCallUp: true`,
 * exempt from senior foreign quota), and synthetic 45–54 OVR Academy Trialists if even the Academy is short.
 */
export function buildEmergencyAutoLineup(
  club: Club,
  allPlayers: Record<string, Player>,
  options?: {
    mode?: 'BEST_XI' | 'AUTO_FIX';
    formation?: FormationId;
    maxForeignXI?: number;
    seedHint?: string;
  },
): EmergencyAutoLineupResult {
  const mode = options?.mode ?? 'AUTO_FIX';
  const formation = options?.formation ?? club.tactics.formation;
  const safeCap = Math.max(0, Math.min(11, Math.floor(options?.maxForeignXI ?? 11)));
  const seedHint = options?.seedHint ?? 'matchday';

  const plan = getEmergencyAcademyCallUps(club, allPlayers, { formation, seedHint });
  const workingPlayers: Record<string, Player> = { ...plan.mergedPlayers };
  const extraTrialists: Player[] = [...plan.syntheticTrialists];
  const calledUpMap = new Map<string, Player>();
  plan.calledUpPlayers.forEach((p) => calledUpMap.set(p.id, p));

  const countsAsSeniorForeign = (p: Player | null | undefined) =>
    Boolean(p && p.isForeign && !p.isEmergencyCallUp && !p.isAcademy);

  const getSeniorCandidatePool = () =>
    Object.values(workingPlayers).filter(
      (p) =>
        p.clubId === club.id &&
        !(p.isLoanedOut && p.loanedFromClubId === club.id) &&
        isPlayerFitForMatchday(p) &&
        !p.isAcademy &&
        !p.isGreyTrialist,
    );

  const getCandidatePool = () =>
    Object.values(workingPlayers).filter(
      (p) =>
        p.clubId === club.id &&
        !(p.isLoanedOut && p.loanedFromClubId === club.id) &&
        isPlayerFitForMatchday(p) &&
        (!p.isAcademy || p.fastTrackSenior || p.isEmergencyCallUp),
    );

  // Also allow pulling ANY fit academy player on demand if a foreign quota or specific slot still needs one
  const getBackupAcademyPool = () =>
    Object.values(workingPlayers).filter(
      (p) =>
        p.clubId === club.id &&
        !(p.isLoanedOut && p.loanedFromClubId === club.id) &&
        p.isAcademy &&
        isPlayerFitForMatchday(p),
    );

  const scoreCandidate = (p: Player, slotPos: Position): number => {
    const suit = getPositionSuitability(p.position, p.secondaryPositions, slotPos);
    const fitTieBreaker = 0.88 + (Math.max(0, Math.min(100, p.fitness)) / 100) * 0.12;
    const naturalBonus = p.position === slotPos ? 1.04 : 1.0;
    const youthTieBreaker = p.isGreyTrialist ? 0.72 : p.isAcademy ? 0.82 : 1.0;
    return p.ca * suit * naturalBonus * fitTieBreaker * youthTieBreaker;
  };

  const slotTemplates = FORMATIONS[formation] ?? FORMATIONS['4-2-3-1'];
  let nextSlots =
    mode === 'BEST_XI'
      ? slotTemplates.map((tpl, idx) => ({
          slotIndex: idx,
          position: tpl.position,
          x: tpl.x,
          y: tpl.y,
          playerId: null as string | null,
          role: tpl.defaultRole,
          duty: tpl.defaultDuty,
          instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
        }))
      : club.tactics.slots.map((s) => ({ ...s }));

  const xiIds = new Set<string>();
  let replacedSlotsCount = 0;

  if (mode === 'AUTO_FIX') {
    // Keep currently valid & fit starters in place
    for (const s of nextSlots) {
      const p = s.playerId ? workingPlayers[s.playerId] : null;
      if (p && isPlayerFitForMatchday(p) && !xiIds.has(p.id)) {
        xiIds.add(p.id);
      } else {
        s.playerId = null;
      }
    }
  }

  const countForeignXI = () =>
    nextSlots.reduce((acc, s) => {
      const pl = s.playerId ? workingPlayers[s.playerId] : null;
      return acc + (countsAsSeniorForeign(pl) ? 1 : 0);
    }, 0);

  // Fill every empty slot (all 11 in BEST_XI, or missing/unavailable ones in AUTO_FIX)
  for (let idx = 0; idx < nextSlots.length; idx++) {
    const slot = nextSlots[idx];
    if (slot.playerId) continue;

    const currentForeign = countForeignXI();
    const seniorCandidates = getSeniorCandidatePool().filter((p) => {
      if (xiIds.has(p.id)) return false;
      if (countsAsSeniorForeign(p) && currentForeign + 1 > safeCap) return false;
      return true;
    });
    const primaryCandidates = getCandidatePool().filter((p) => {
      if (xiIds.has(p.id)) return false;
      if (countsAsSeniorForeign(p) && currentForeign + 1 > safeCap) return false;
      return true;
    });

    const pickBestFrom = (pool: Player[]) => {
      let best: Player | null = null;
      let bestScore = -1;
      for (const p of pool) {
        const sc = scoreCandidate(p, slot.position);
        if (sc > bestScore) {
          bestScore = sc;
          best = p;
        }
      }
      return best;
    };

    // Always prefer eligible senior players first before pulling any Academy player
    let chosen = pickBestFrom(seniorCandidates) ?? pickBestFrom(primaryCandidates);

    // If GK slot has no natural/secondary GK in primary pool, try backup academy GK before putting an outfielder in goal
    if (
      slot.position === 'GK' &&
      (!chosen || getPositionSuitability(chosen.position, chosen.secondaryPositions, 'GK') < 0.9)
    ) {
      const acadGks = getBackupAcademyPool().filter(
        (p) => !xiIds.has(p.id) && (p.position === 'GK' || p.secondaryPositions.includes('GK')),
      );
      const bestAcadGk = pickBestFrom(acadGks);
      if (bestAcadGk) {
        chosen = { ...bestAcadGk, isEmergencyCallUp: true };
        workingPlayers[chosen.id] = chosen;
        calledUpMap.set(chosen.id, chosen);
      } else if (!chosen || chosen.position !== 'GK') {
        const trialGk = createSyntheticAcademyTrialist(
          club,
          'GK',
          workingPlayers,
          extraTrialists,
          extraTrialists.length + idx,
          `${seedHint}_slot`,
        );
        extraTrialists.push(trialGk);
        workingPlayers[trialGk.id] = trialGk;
        calledUpMap.set(trialGk.id, trialGk);
        chosen = trialGk;
      }
    }

    // If still no candidate (e.g. foreign cap or empty senior pool), pull directly from full Academy pool
    if (!chosen) {
      const backupAcad = getBackupAcademyPool().filter((p) => !xiIds.has(p.id));
      const bestBackup = pickBestFrom(backupAcad);
      if (bestBackup) {
        chosen = { ...bestBackup, isEmergencyCallUp: true };
        workingPlayers[chosen.id] = chosen;
        calledUpMap.set(chosen.id, chosen);
      }
    }

    // Absolute last resort: generate a synthetic 45–54 OVR Academy Trialist for this exact position
    if (!chosen) {
      const trialist = createSyntheticAcademyTrialist(
        club,
        slot.position,
        workingPlayers,
        extraTrialists,
        extraTrialists.length + idx,
        `${seedHint}_xi`,
      );
      extraTrialists.push(trialist);
      workingPlayers[trialist.id] = trialist;
      calledUpMap.set(trialist.id, trialist);
      chosen = trialist;
    }

    if (chosen.isAcademy) {
      chosen = { ...chosen, isEmergencyCallUp: true };
      workingPlayers[chosen.id] = chosen;
      calledUpMap.set(chosen.id, chosen);
    }

    slot.playerId = chosen.id;
    xiIds.add(chosen.id);
    replacedSlotsCount += 1;
  }

  // Enforce foreign cap if AUTO_FIX inherited too many healthy foreign starters
  let foreignCapIterations = 0;
  const maxForeignCapIterations = 24;
  while (
    safeCap < 11 &&
    countForeignXI() > safeCap &&
    foreignCapIterations < maxForeignCapIterations
  ) {
    foreignCapIterations++;
    const foreignSlotIndices = nextSlots
      .map((s, idx) => (countsAsSeniorForeign(s.playerId ? workingPlayers[s.playerId] : null) ? idx : -1))
      .filter((i) => i >= 0);
    if (foreignSlotIndices.length === 0) break;

    let domesticPool = [
      ...getCandidatePool(),
      ...getBackupAcademyPool(),
    ].filter((p) => !xiIds.has(p.id) && !countsAsSeniorForeign(p));
    // Deduplicate
    const seenDom = new Set<string>();
    domesticPool = domesticPool.filter((p) => {
      if (seenDom.has(p.id)) return false;
      seenDom.add(p.id);
      return true;
    });

    let bestSlot = -1;
    let bestSub: Player | null = null;
    let smallestDrop = Infinity;

    for (const sIdx of foreignSlotIndices) {
      const cur = workingPlayers[nextSlots[sIdx].playerId!]!;
      const pos = nextSlots[sIdx].position;
      const curScore = scoreCandidate(cur, pos);
      for (const dom of domesticPool) {
        const drop = curScore - scoreCandidate(dom, pos);
        if (drop < smallestDrop) {
          smallestDrop = drop;
          bestSlot = sIdx;
          bestSub = dom;
        }
      }
    }

    if (bestSlot < 0 || !bestSub) {
      // Synthesize a domestic Academy Trialist so foreign cap is never unresolvable
      const targetIdx = foreignSlotIndices[foreignSlotIndices.length - 1];
      const trialist = createSyntheticAcademyTrialist(
        club,
        nextSlots[targetIdx].position,
        workingPlayers,
        extraTrialists,
        extraTrialists.length + targetIdx,
        `${seedHint}_cap`,
      );
      extraTrialists.push(trialist);
      workingPlayers[trialist.id] = trialist;
      calledUpMap.set(trialist.id, trialist);
      bestSlot = targetIdx;
      bestSub = trialist;
    }

    const oldId = nextSlots[bestSlot].playerId!;
    xiIds.delete(oldId);
    if (bestSub.isAcademy) {
      bestSub = { ...bestSub, isEmergencyCallUp: true };
      workingPlayers[bestSub.id] = bestSub;
      calledUpMap.set(bestSub.id, bestSub);
    }
    nextSlots[bestSlot].playerId = bestSub.id;
    xiIds.add(bestSub.id);
    replacedSlotsCount += 1;
  }

  // Build Matchday Bench: guarantee at least 5 fit substitutes (up to 9 total)
  const fitBenchCandidates = [
    ...getCandidatePool().filter((p) => !xiIds.has(p.id)),
  ].sort((a, b) => {
    const aYouth = a.isGreyTrialist ? 2 : a.isAcademy ? 1 : 0;
    const bYouth = b.isGreyTrialist ? 2 : b.isAcademy ? 1 : 0;
    if (aYouth !== bYouth) return aYouth - bYouth;
    return b.ca - a.ca || b.fitness - a.fitness;
  });

  const benchIds: string[] = [];
  const benchSet = new Set<string>();
  const addBenchPlayer = (p: Player) => {
    if (xiIds.has(p.id) || benchSet.has(p.id)) return;
    if (p.isAcademy) {
      const marked = { ...p, isEmergencyCallUp: true };
      workingPlayers[p.id] = marked;
      calledUpMap.set(p.id, marked);
    }
    benchSet.add(p.id);
    benchIds.push(p.id);
  };

  for (const p of fitBenchCandidates) {
    if (benchIds.length >= 9) break;
    addBenchPlayer(p);
  }

  // If still fewer than 5 fit bench players, pull more fit Academy prospects
  if (benchIds.length < 5) {
    const moreAcad = getBackupAcademyPool()
      .filter((p) => !xiIds.has(p.id) && !benchSet.has(p.id))
      .sort((a, b) => b.ca - a.ca || b.fitness - a.fitness);
    for (const p of moreAcad) {
      if (benchIds.length >= 5) break;
      addBenchPlayer(p);
    }
  }

  // If STILL fewer than 5 fit bench players, synthesize temporary Academy Trialists
  const benchFallbackPos: Position[] = ['GK', 'CB', 'CM', 'ST', 'RW'];
  let bIdx = 0;
  const maxBenchIterations = 12;
  while (benchIds.length < 5 && bIdx < maxBenchIterations) {
    const pos = benchFallbackPos[bIdx % benchFallbackPos.length];
    const trialist = createSyntheticAcademyTrialist(
      club,
      pos,
      workingPlayers,
      extraTrialists,
      extraTrialists.length + bIdx,
      `${seedHint}_bench`,
    );
    extraTrialists.push(trialist);
    workingPlayers[trialist.id] = trialist;
    calledUpMap.set(trialist.id, trialist);
    addBenchPlayer(trialist);
    bIdx++;
  }

  // Only return called-up players actually included in the resulting XI or Bench
  const activeMatchdayIds = new Set<string>([...xiIds, ...benchIds]);
  const finalCalledUp = Array.from(calledUpMap.values()).filter((p) =>
    activeMatchdayIds.has(p.id),
  );
  const finalSynthetic = extraTrialists.filter((p) => activeMatchdayIds.has(p.id));

  const nextTactics = normalizeTactics({
    ...club.tactics,
    formation,
    slots: nextSlots,
    benchIds,
    teamInstructions: club.tactics.teamInstructions ?? { ...DEFAULT_TEAM_INSTRUCTIONS },
  });

  return {
    nextTactics,
    calledUpPlayers: finalCalledUp,
    newSyntheticTrialists: finalSynthetic,
    academyUsedCount: finalCalledUp.length,
    replacedSlotsCount,
    plan,
  };
}

export const SAFE_DEFAULT_PLAYER_ATTRIBUTES: PlayerAttributes = {
  pace: 10,
  acceleration: 10,
  stamina: 11,
  strength: 10,
  agility: 10,
  passing: 10,
  dribbling: 10,
  finishing: 10,
  tackling: 10,
  crossing: 10,
  firstTouch: 10,
  longShots: 9,
  vision: 10,
  decisions: 10,
  positioning: 10,
  offTheBall: 10,
  composure: 10,
  workRate: 11,
  determination: 11,
  reflexes: 10,
  handling: 10,
  aerial: 10,
  distribution: 10,
};

function sanitizeMatchPlayer(p: Player, fallbackPosition: Position): Player {
  const rawAttrs = (p.attributes ?? {}) as Partial<PlayerAttributes>;
  const safeNum = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, 1, 20) : fb;
  const attributes: PlayerAttributes = {
    pace: safeNum(rawAttrs.pace, SAFE_DEFAULT_PLAYER_ATTRIBUTES.pace),
    acceleration: safeNum(rawAttrs.acceleration, SAFE_DEFAULT_PLAYER_ATTRIBUTES.acceleration),
    stamina: safeNum(rawAttrs.stamina, SAFE_DEFAULT_PLAYER_ATTRIBUTES.stamina),
    strength: safeNum(rawAttrs.strength, SAFE_DEFAULT_PLAYER_ATTRIBUTES.strength),
    agility: safeNum(rawAttrs.agility, SAFE_DEFAULT_PLAYER_ATTRIBUTES.agility),
    passing: safeNum(rawAttrs.passing, SAFE_DEFAULT_PLAYER_ATTRIBUTES.passing),
    dribbling: safeNum(rawAttrs.dribbling, SAFE_DEFAULT_PLAYER_ATTRIBUTES.dribbling),
    finishing: safeNum(rawAttrs.finishing, SAFE_DEFAULT_PLAYER_ATTRIBUTES.finishing),
    tackling: safeNum(rawAttrs.tackling, SAFE_DEFAULT_PLAYER_ATTRIBUTES.tackling),
    crossing: safeNum(rawAttrs.crossing, SAFE_DEFAULT_PLAYER_ATTRIBUTES.crossing),
    firstTouch: safeNum(rawAttrs.firstTouch, SAFE_DEFAULT_PLAYER_ATTRIBUTES.firstTouch),
    longShots: safeNum(rawAttrs.longShots, SAFE_DEFAULT_PLAYER_ATTRIBUTES.longShots),
    vision: safeNum(rawAttrs.vision, SAFE_DEFAULT_PLAYER_ATTRIBUTES.vision),
    decisions: safeNum(rawAttrs.decisions, SAFE_DEFAULT_PLAYER_ATTRIBUTES.decisions),
    positioning: safeNum(rawAttrs.positioning, SAFE_DEFAULT_PLAYER_ATTRIBUTES.positioning),
    offTheBall: safeNum(rawAttrs.offTheBall, SAFE_DEFAULT_PLAYER_ATTRIBUTES.offTheBall),
    composure: safeNum(rawAttrs.composure, SAFE_DEFAULT_PLAYER_ATTRIBUTES.composure),
    workRate: safeNum(rawAttrs.workRate, SAFE_DEFAULT_PLAYER_ATTRIBUTES.workRate),
    determination: safeNum(rawAttrs.determination, SAFE_DEFAULT_PLAYER_ATTRIBUTES.determination),
    reflexes: safeNum(rawAttrs.reflexes, SAFE_DEFAULT_PLAYER_ATTRIBUTES.reflexes),
    handling: safeNum(rawAttrs.handling, SAFE_DEFAULT_PLAYER_ATTRIBUTES.handling),
    aerial: safeNum(rawAttrs.aerial, SAFE_DEFAULT_PLAYER_ATTRIBUTES.aerial),
    distribution: safeNum(rawAttrs.distribution, SAFE_DEFAULT_PLAYER_ATTRIBUTES.distribution),
  };

  return {
    ...p,
    position: p.position ?? fallbackPosition ?? 'CM',
    secondaryPositions: Array.isArray(p.secondaryPositions) ? p.secondaryPositions : [],
    traits: Array.isArray(p.traits) ? p.traits : [],
    ca: typeof p.ca === 'number' && Number.isFinite(p.ca) ? clamp(p.ca, 20, 99) : 50,
    dynamicPa:
      typeof p.dynamicPa === 'number' && Number.isFinite(p.dynamicPa) ? clamp(p.dynamicPa, 20, 99) : 60,
    fitness: typeof p.fitness === 'number' && Number.isFinite(p.fitness) ? clamp(p.fitness, 40, 100) : 100,
    morale: typeof p.morale === 'number' && Number.isFinite(p.morale) ? clamp(p.morale, 10, 100) : 72,
    injuryDays: typeof p.injuryDays === 'number' && Number.isFinite(p.injuryDays) ? Math.max(0, p.injuryDays) : 0,
    suspendedMatches:
      typeof p.suspendedMatches === 'number' && Number.isFinite(p.suspendedMatches)
        ? Math.max(0, p.suspendedMatches)
        : 0,
    attributes,
  };
}

export interface ValidatedMatchdayLineupResult {
  club: Club;
  startingXI: Player[];
  bench: Player[];
  playersMap: Record<string, Player>;
  extraPlayers: Player[];
  repaired: boolean;
}

/**
 * Guarantees a club has a 100% crash-proof matchday lineup before kickoff:
 * - Exactly 11 valid, non-null Player objects in startingXI with a valid GK at index 0
 * - 0..7 valid, non-null, deduplicated Player objects on the bench
 * - Automatic fallback via Emergency Academy Call-Ups and in-memory youth trialists
 *   if injuries, suspensions, loans, or legacy save corruption left any slot empty.
 */
export function ensureValidMatchdayLineup(
  club: Club,
  allPlayers: Record<string, Player>,
  options?: {
    maxForeignXI?: number;
    seedHint?: string;
  },
): ValidatedMatchdayLineupResult {
  const seedHint = options?.seedHint ?? 'kickoff';
  const workingPlayers: Record<string, Player> = { ...allPlayers };
  const extraPlayers: Player[] = [];
  let repaired = false;

  const fallbackEmptyTactics: TacticsConfig = {
    formation: '4-2-3-1',
    slots: FORMATIONS['4-2-3-1'].map((tpl, idx) => ({
      slotIndex: idx,
      position: tpl.position,
      x: tpl.x,
      y: tpl.y,
      role: tpl.defaultRole,
      duty: tpl.defaultDuty,
      playerId: null,
      instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
    })),
    benchIds: [],
    teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS },
    familiarity: 65,
  };
  const baseTactics = normalizeTactics(club?.tactics ?? fallbackEmptyTactics);
  const needsRepair =
    !baseTactics.slots ||
    baseTactics.slots.length !== 11 ||
    baseTactics.slots.some((slot, idx) => {
      if (!slot || !slot.playerId) return true;
      const p = workingPlayers[slot.playerId];
      if (!p) return true;
      if (
        (p.injuryDays ?? 0) > 0 ||
        (p.concussionProtocolDays ?? 0) > 0 ||
        (p.suspendedMatches ?? 0) > 0 ||
        Boolean(p.onInternationalDuty) ||
        p.clubId !== club.id ||
        Boolean(p.isLoanedOut && p.loanedFromClubId === club.id)
      ) {
        return true;
      }
      if (idx === 0 && p.position !== 'GK') return true;
      return false;
    }) ||
    new Set(baseTactics.slots.map((s) => s?.playerId).filter(Boolean)).size !== 11;

  let activeTactics = baseTactics;
  if (needsRepair) {
    repaired = true;
    const auto = buildEmergencyAutoLineup(
      { ...club, tactics: baseTactics },
      workingPlayers,
      {
        mode: 'AUTO_FIX',
        maxForeignXI: options?.maxForeignXI ?? 11,
        seedHint,
      },
    );
    activeTactics = normalizeTactics(auto.nextTactics);
    for (const p of [...auto.calledUpPlayers, ...auto.newSyntheticTrialists]) {
      workingPlayers[p.id] = p;
      extraPlayers.push(p);
    }
  }

  // Hard final validation pass: guarantee exactly 11 unique non-null players, GK at slot 0
  const template = FORMATIONS[activeTactics.formation] ?? FORMATIONS['4-2-3-1'];
  const usedXiIds = new Set<string>();
  const finalSlots: TacticsConfig['slots'] = [];
  const startingXI: Player[] = [];

  for (let i = 0; i < 11; i++) {
    const rawSlot = activeTactics.slots[i];
    const tpl = template[i] ?? template[template.length - 1];
    const slotPos: Position = i === 0 ? 'GK' : rawSlot?.position ?? tpl.position ?? 'CM';
    const rawId = rawSlot?.playerId ?? null;
    let chosen = rawId && !usedXiIds.has(rawId) ? workingPlayers[rawId] : undefined;

    if (!chosen || (i === 0 && chosen.position !== 'GK')) {
      // Try finding any unused fit player from this club (or academy) first
      const clubCandidates = Object.values(workingPlayers).filter(
        (p) =>
          p &&
          p.clubId === club.id &&
          !usedXiIds.has(p.id) &&
          !(p.isLoanedOut && p.loanedFromClubId === club.id) &&
          (p.injuryDays ?? 0) === 0 &&
          (p.concussionProtocolDays ?? 0) === 0 &&
          (p.suspendedMatches ?? 0) === 0 &&
          !p.onInternationalDuty &&
          (i !== 0 || p.position === 'GK'),
      );
      if (clubCandidates.length > 0) {
        clubCandidates.sort((a, b) => (b.ca ?? 50) - (a.ca ?? 50));
        chosen = clubCandidates[0];
        repaired = true;
      } else {
        // Last-resort safe in-memory fallback youth trialist (ca: 50, dynamicPa: 60, fitness: 100)
        const synthetic = createSyntheticAcademyTrialist(
          club,
          slotPos,
          workingPlayers,
          extraPlayers,
          extraPlayers.length + i,
          `${seedHint}_fallback`,
        );
        const safeFallback: Player = {
          ...synthetic,
          ca: 50,
          dynamicPa: Math.max(60, synthetic.dynamicPa ?? 60),
          fitness: 100,
        };
        chosen = safeFallback;
        extraPlayers.push(safeFallback);
        repaired = true;
      }
    }

    const sanitized = sanitizeMatchPlayer(chosen, slotPos);
    workingPlayers[sanitized.id] = sanitized;
    usedXiIds.add(sanitized.id);
    startingXI.push(sanitized);

    finalSlots.push({
      slotIndex: i,
      position: slotPos,
      x: rawSlot?.x ?? tpl.x,
      y: rawSlot?.y ?? tpl.y,
      role: rawSlot?.role ?? tpl.defaultRole,
      duty: rawSlot?.duty ?? tpl.defaultDuty,
      playerId: sanitized.id,
      instructions: {
        ...DEFAULT_PLAYER_INSTRUCTIONS,
        ...(rawSlot?.instructions ?? {}),
      },
    });
  }

  // Validate Bench (0..7 valid unique non-null players, never overlapping Starting XI)
  const bench: Player[] = [];
  const benchIds: string[] = [];
  const usedBenchIds = new Set<string>();
  for (const id of activeTactics.benchIds ?? []) {
    if (benchIds.length >= 7) break;
    if (!id || usedXiIds.has(id) || usedBenchIds.has(id)) continue;
    const pl = workingPlayers[id];
    if (!pl || pl.clubId !== club.id || (pl.isLoanedOut && pl.loanedFromClubId === club.id)) continue;
    const sanitized = sanitizeMatchPlayer(pl, pl.position ?? 'CM');
    workingPlayers[sanitized.id] = sanitized;
    usedBenchIds.add(sanitized.id);
    benchIds.push(sanitized.id);
    bench.push(sanitized);
  }

  const finalTactics = normalizeTactics({
    ...activeTactics,
    slots: finalSlots,
    benchIds,
    teamInstructions: {
      ...DEFAULT_TEAM_INSTRUCTIONS,
      ...(activeTactics.teamInstructions ?? {}),
    },
  });

  // Deduplicate extraPlayers by id
  const seenExtra = new Set<string>();
  const dedupExtra = extraPlayers
    .map((p) => workingPlayers[p.id] ?? p)
    .filter((p) => {
      if (seenExtra.has(p.id)) return false;
      seenExtra.add(p.id);
      return true;
    });

  return {
    club: {
      ...club,
      tactics: finalTactics,
    },
    startingXI,
    bench,
    playersMap: workingPlayers,
    extraPlayers: dedupExtra,
    repaired,
  };
}

