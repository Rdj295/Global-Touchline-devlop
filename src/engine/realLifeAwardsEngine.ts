import type {
  AwardNomineeEntry,
  CareerState,
  Club,
  Player,
  Position,
  WorldLeagueId,
} from '../types/game';

/**
 * European Sports Media (ESM) Golden Shoe league coefficient multiplier.
 * Top 5 European leagues = 2.0x, competitive secondary leagues = 1.5x, rest = 1.0x.
 */
export function getEuropeanGoldenShoeMultiplier(worldLeagueId?: WorldLeagueId | string): number {
  const id = (worldLeagueId ?? '').toUpperCase();
  if (['ENG_1', 'ESP_1', 'ITA_1', 'GER_1', 'FRA_1'].includes(id)) return 2.0;
  if (
    ['POR_1', 'NED_1', 'BEL_1', 'TUR_1', 'SCO_1', 'AUT_1', 'SUI_1', 'GRE_1', 'DEN_1', 'CZE_1'].includes(
      id,
    )
  ) {
    return 1.5;
  }
  return 1.0;
}

function getLeagueStrengthBonus(club?: Club): number {
  const mult = getEuropeanGoldenShoeMultiplier(club?.worldLeagueId);
  if (mult >= 2.0) return 1.0;
  if (mult >= 1.5) return 0.86;
  if (club?.confederation === 'EUROPE') return 0.78;
  return 0.72;
}

function getPlayerAvgRating(p: Player): number {
  const s = p.seasonStats;
  if (s.ratingCount > 0) return s.ratingSum / s.ratingCount;
  return 6.3 + Math.min(1.1, Math.max(0, (p.ca - 65) * 0.025));
}

function getClubStandingScore(career: CareerState, clubId: string): number {
  const club = career.clubs[clubId];
  if (!club) return 0;
  const st = career.standings?.[clubId];
  const pts = st?.points ?? 0;
  const played = Math.max(1, st?.played ?? 1);
  const ppg = pts / played;
  const repFactor = Math.min(1, club.reputation / 100);
  // Trophy/title tilt: high PPG + strong reputation mirrors real Ballon d'Or voting weight
  return Math.min(100, ppg * 28 + repFactor * 36);
}

/**
 * Deterministic jury voting breakdown converting raw composite scores across the Top 10
 * into Journalists, National Coaches, and National Captains votes (Ballon d'Or / The Best style).
 */
export function applyWeightedJuryVoting(
  candidates: Array<{
    entry: Omit<AwardNomineeEntry, 'votingBreakdown' | 'score'>;
    individual: number;
    trophies: number;
    bigMatch: number;
    consistency: number;
  }>,
  seedOffset = 0,
): AwardNomineeEntry[] {
  const scored = candidates
    .map((c) => {
      // Weighted composite: 50% Individual, 25% Trophies/Team, 15% Big-Match, 10% Consistency
      const composite =
        c.individual * 0.5 + c.trophies * 0.25 + c.bigMatch * 0.15 + c.consistency * 0.1;
      return { ...c, composite };
    })
    .sort((a, b) => b.composite - a.composite)
    .slice(0, 10);

  if (scored.length === 0) return [];

  // Exponential softmax sharpness gives realistic #1 vs #10 Ballon d'Or spread
  const maxComp = scored[0].composite;
  const weights = scored.map((c) => Math.exp((c.composite - maxComp) / 11));
  const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;

  // Jury voter pools (inspired by 100 journalists + 210 coaches + 210 captains scaled cleanly)
  const poolJournalists = 600;
  const poolCoaches = 420;
  const poolCaptains = 420;
  const totalPool = poolJournalists + poolCoaches + poolCaptains;

  return scored.map((c, idx) => {
    const share = weights[idx] / totalWeight;
    const tilt = ((idx + seedOffset) % 3) - 1; // deterministic subtle electorate preference
    const jPts = Math.max(1, Math.round(share * poolJournalists * (1 + tilt * 0.04)));
    const coPts = Math.max(1, Math.round(share * poolCoaches * (1 - tilt * 0.03)));
    const caPts = Math.max(1, Math.round(share * poolCaptains * (1 + (tilt === 0 ? 0.02 : -0.01))));
    const tot = jPts + coPts + caPts;
    const pct = Math.round((tot / totalPool) * 1000) / 10;

    return {
      ...c.entry,
      score: Math.round(c.composite * 10) / 10,
      points: tot,
      votingBreakdown: {
        journalistsPts: jPts,
        coachesPts: coPts,
        captainsPts: caPts,
        totalPts: tot,
        voteSharePct: pct,
        individualComponent: Math.round(c.individual * 10) / 10,
        trophyComponent: Math.round(c.trophies * 10) / 10,
        bigMatchComponent: Math.round(c.bigMatch * 10) / 10,
        consistencyComponent: Math.round(c.consistency * 10) / 10,
      },
    };
  });
}

export interface RealLifeAwardRaces {
  ballonDor: AwardNomineeEntry[];
  fifaTheBest: AwardNomineeEntry[];
  gerdMuller: AwardNomineeEntry[];
  yashin: AwardNomineeEntry[];
  kopa: AwardNomineeEntry[];
  goldenBoy: AwardNomineeEntry[];
  europeanGoldenShoe: AwardNomineeEntry[];
  johanCruyff: AwardNomineeEntry[];
  fifproWorldXI: Array<{ slot: string; position: Position; player: Player; clubName: string; rating: number }>;
}

const FIFPRO_SLOTS: Array<{ slot: string; posGroup: Position[] }> = [
  { slot: 'GK', posGroup: ['GK'] },
  { slot: 'LB', posGroup: ['LB'] },
  { slot: 'CB1', posGroup: ['CB'] },
  { slot: 'CB2', posGroup: ['CB'] },
  { slot: 'RB', posGroup: ['RB'] },
  { slot: 'CM1', posGroup: ['CM', 'DM'] },
  { slot: 'CM2', posGroup: ['CM', 'AM'] },
  { slot: 'CM3', posGroup: ['AM', 'CM', 'DM'] },
  { slot: 'LW', posGroup: ['LW'] },
  { slot: 'ST', posGroup: ['ST'] },
  { slot: 'RW', posGroup: ['RW'] },
];

export function computeRealLifeGlobalRaces(career: CareerState): RealLifeAwardRaces {
  const players = Object.values(career.players).filter(
    (p) => p && p.clubId && career.clubs[p.clubId] && !p.isTrialist && !p.isAcademy,
  );

  const buildPlayerCandidate = (p: Player) => {
    const club = career.clubs[p.clubId!];
    const s = p.seasonStats;
    const motm = s.motmCount ?? 0;
    const avgRat = getPlayerAvgRating(p);
    const leagueStr = getLeagueStrengthBonus(club);
    const individual = Math.min(
      100,
      ((avgRat - 6.0) * 32 + s.goals * 1.4 + s.assists * 1.1 + motm * 3.5) * leagueStr +
        p.ca * 0.25,
    );
    const trophies = getClubStandingScore(career, club.id);
    const bigMatch = Math.min(100, (p.ca * 0.65 + motm * 8) * leagueStr);
    const consistency = Math.min(
      100,
      (s.apps > 0 ? Math.min(1, s.apps / 25) * 55 : 25) +
        Math.max(0, 45 - s.redCards * 12 - s.yellowCards * 1.5),
    );
    return {
      entry: {
        entityId: p.id,
        name: p.name,
        clubId: club.id,
        clubName: club.name,
        position: p.position,
        avgRating: Math.round(avgRat * 100) / 100,
        goals: s.goals,
        assists: s.assists,
        motmCount: s.motmCount,
        cleanSheets: s.cleanSheets,
        statSummaryId: `${s.goals}G · ${s.assists}A · Rat ${avgRat.toFixed(2)}`,
        statSummaryEn: `${s.goals}G · ${s.assists}A · Rat ${avgRat.toFixed(2)}`,
      },
      individual,
      trophies,
      bigMatch,
      consistency,
      player: p,
      club,
    };
  };

  // Pre-filter top pool by CA/goals/apps so scoring stays ultra-fast even with 6,000+ players
  const elitePool = [...players]
    .sort(
      (a, b) =>
        b.seasonStats.goals * 2 +
        b.seasonStats.assists * 1.5 +
        b.ca -
        (a.seasonStats.goals * 2 + a.seasonStats.assists * 1.5 + a.ca),
    )
    .slice(0, 60)
    .map(buildPlayerCandidate);

  const ballonDor = applyWeightedJuryVoting(elitePool, 1);
  const fifaTheBest = applyWeightedJuryVoting(
    elitePool.map((c) => ({
      ...c,
      // FIFA The Best slightly tilts captains/coaches toward star reputation & consistency
      trophies: c.trophies * 1.05,
      bigMatch: c.bigMatch * 0.96,
    })),
    2,
  );

  // Gerd Müller: pure top goalscorer across club competitions
  const gerdMuller = [...players]
    .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.ca - a.ca)
    .slice(0, 10)
    .map((p) => {
      const club = career.clubs[p.clubId!];
      const s = p.seasonStats;
      return {
        entityId: p.id,
        name: p.name,
        clubId: club.id,
        clubName: club.name,
        position: p.position,
        goals: s.goals,
        assists: s.assists,
        avgRating: Math.round(getPlayerAvgRating(p) * 100) / 100,
        score: s.goals,
        points: s.goals,
        statSummaryId: `${s.goals} gol · ${s.assists} assist`,
        statSummaryEn: `${s.goals} goals · ${s.assists} assists`,
      };
    });

  // European Golden Shoe: ESM weighted league goal points (2.0x / 1.5x / 1.0x)
  const europeanGoldenShoe = players
    .filter((p) => career.clubs[p.clubId!]?.confederation === 'EUROPE')
    .map((p) => {
      const club = career.clubs[p.clubId!];
      const mult = getEuropeanGoldenShoeMultiplier(club.worldLeagueId);
      const pts = Math.round(p.seasonStats.goals * mult * 10) / 10;
      return { p, club, mult, pts };
    })
    .sort((a, b) => b.pts - a.pts || b.p.seasonStats.goals - a.p.seasonStats.goals || b.p.ca - a.p.ca)
    .slice(0, 10)
    .map(({ p, club, mult, pts }) => ({
      entityId: p.id,
      name: p.name,
      clubId: club.id,
      clubName: club.name,
      position: p.position,
      goals: p.seasonStats.goals,
      points: pts,
      score: pts,
      goldenShoeMultiplier: mult,
      goldenShoePoints: pts,
      statSummaryId: `${p.seasonStats.goals} gol × ${mult.toFixed(1)} = ${pts.toFixed(1)} pts`,
      statSummaryEn: `${p.seasonStats.goals} goals × ${mult.toFixed(1)} = ${pts.toFixed(1)} pts`,
    }));

  // Yashin Trophy (Goalkeepers)
  const gkPool = players
    .filter((p) => p.position === 'GK')
    .sort((a, b) => b.seasonStats.cleanSheets * 3 + b.ca - (a.seasonStats.cleanSheets * 3 + a.ca))
    .slice(0, 20)
    .map(buildPlayerCandidate);
  const yashin = applyWeightedJuryVoting(gkPool, 3);

  // Kopa Trophy (U-21 Global)
  const u21Pool = players
    .filter((p) => p.age <= 21)
    .sort(
      (a, b) =>
        b.seasonStats.goals * 2 + b.dynamicPa * 0.6 + b.ca -
        (a.seasonStats.goals * 2 + a.dynamicPa * 0.6 + a.ca),
    )
    .slice(0, 25)
    .map(buildPlayerCandidate);
  const kopa = applyWeightedJuryVoting(u21Pool, 4);

  // Golden Boy (Tuttosport U-21 Europe)
  const euU21Pool = u21Pool.filter((c) => c.club.confederation === 'EUROPE');
  const goldenBoy = applyWeightedJuryVoting(euU21Pool.length > 0 ? euU21Pool : u21Pool, 5);

  // Johan Cruyff Trophy (Coach of the Year)
  const coachCandidates = Object.values(career.clubs)
    .filter((c) => c && c.id)
    .map((club) => {
      const st = career.standings?.[club.id];
      const wins = st?.won ?? 0;
      const draws = st?.drawn ?? 0;
      const losses = st?.lost ?? 0;
      const pts = st?.points ?? 0;
      const played = Math.max(1, st?.played ?? 1);
      const ppg = pts / played;
      const coachName =
        club.id === career.userClubId
          ? career.managerProfile?.name || career.managerName
          : club.name.replace(/ FC| CF| SC| AC/gi, '').trim() + ' Boss';
      return {
        entry: {
          entityId: club.id,
          name: coachName,
          clubId: club.id,
          clubName: club.name,
          wins,
          draws,
          losses,
          statSummaryId: `${wins}M · ${draws}S · ${losses}K (${pts} pts)`,
          statSummaryEn: `${wins}W · ${draws}D · ${losses}L (${pts} pts)`,
        },
        individual: Math.min(100, ppg * 32 + (club.reputation ?? 60) * 0.3),
        trophies: getClubStandingScore(career, club.id),
        bigMatch: Math.min(100, (club.reputation ?? 60) * 0.9),
        consistency: Math.min(100, 50 + (wins - losses) * 3),
      };
    });
  const johanCruyff = applyWeightedJuryVoting(coachCandidates, 6);

  // FIFPRO World XI (4-3-3)
  const usedIds = new Set<string>();
  const fifproWorldXI = FIFPRO_SLOTS.map(({ slot, posGroup }) => {
    const pick =
      players
        .filter((p) => !usedIds.has(p.id) && posGroup.includes(p.position))
        .sort(
          (a, b) =>
            getPlayerAvgRating(b) * 14 + b.ca + b.seasonStats.goals * 0.4 -
            (getPlayerAvgRating(a) * 14 + a.ca + a.seasonStats.goals * 0.4),
        )[0] ?? players.find((p) => !usedIds.has(p.id));
    if (!pick) return null;
    usedIds.add(pick.id);
    return {
      slot,
      position: pick.position,
      player: pick,
      clubName: career.clubs[pick.clubId!]?.name ?? 'Club',
      rating: Math.round(getPlayerAvgRating(pick) * 100) / 100,
    };
  }).filter((item): item is NonNullable<typeof item> => Boolean(item));

  return {
    ballonDor,
    fifaTheBest,
    gerdMuller,
    yashin,
    kopa,
    goldenBoy,
    europeanGoldenShoe,
    johanCruyff,
    fifproWorldXI,
  };
}
