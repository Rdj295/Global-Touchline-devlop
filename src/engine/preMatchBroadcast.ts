import { CareerState, Club, Language, Player } from '../types/game';

export type DuelPreset = 'ST_VS_CB' | 'MID_VS_DM' | 'WING_VS_FB';

export interface H2HMeeting {
  id: string;
  seasonLabel: string;
  homeShort: string;
  awayShort: string;
  homeGoals: number;
  awayGoals: number;
  homeClubId: string;
  awayClubId: string;
  isLiveSeason: boolean;
}

export interface ClubH2HData {
  homeWins: number;
  draws: number;
  awayWins: number;
  homeGoalsTotal: number;
  awayGoalsTotal: number;
  meetings: H2HMeeting[];
}

export interface TeamLineRatings {
  overall: number;
  gk: number;
  def: number;
  mid: number;
  att: number;
  fitness: number;
}

function seededRand(seed: number): () => number {
  let s = Math.abs(seed) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashString(str: string): number {
  let hash = 1337;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % 10000000;
  }
  return hash;
}

export function getPlayerAvgRatingText(player: Player): string {
  return player.seasonStats.ratingCount > 0
    ? (player.seasonStats.ratingSum / player.seasonStats.ratingCount).toFixed(1)
    : '—';
}

export function getStartingXI(club: Club, players: Record<string, Player>): Player[] {
  return club.tactics.slots
    .map((s) => (s.playerId ? players[s.playerId] : undefined))
    .filter((p): p is Player => Boolean(p));
}

export function calcLineRatings(xi: Player[]): TeamLineRatings {
  const avg = (list: Player[], fallback: number) =>
    list.length > 0 ? Math.round(list.reduce((s, p) => s + p.ca, 0) / list.length) : fallback;
  const overall = avg(xi, 55);
  const gk = avg(
    xi.filter((p) => p.position === 'GK'),
    overall,
  );
  const def = avg(
    xi.filter((p) => ['CB', 'LB', 'RB'].includes(p.position)),
    overall,
  );
  const mid = avg(
    xi.filter((p) => ['DM', 'CM', 'AM'].includes(p.position)),
    overall,
  );
  const att = avg(
    xi.filter((p) => ['ST', 'LW', 'RW'].includes(p.position)),
    overall,
  );
  const fitness =
    xi.length > 0 ? Math.round(xi.reduce((s, p) => s + p.fitness, 0) / xi.length) : 88;
  return { overall, gk, def, mid, att, fitness };
}

export function buildClubH2H(
  career: CareerState,
  homeClub: Club,
  awayClub: Club,
): ClubH2HData {
  const meetings: H2HMeeting[] = [];

  const realFixtures = career.fixtures
    .filter(
      (f) =>
        f.played &&
        ((f.homeClubId === homeClub.id && f.awayClubId === awayClub.id) ||
          (f.homeClubId === awayClub.id && f.awayClubId === homeClub.id)),
    )
    .sort((a, b) => b.season * 100 + b.week - (a.season * 100 + a.week));

  for (const f of realFixtures) {
    const h = career.clubs[f.homeClubId];
    const a = career.clubs[f.awayClubId];
    meetings.push({
      id: f.id,
      seasonLabel: `S${f.season} · W${f.week}`,
      homeShort: h?.shortName ?? 'HOM',
      awayShort: a?.shortName ?? 'AWY',
      homeGoals: f.homeGoals,
      awayGoals: f.awayGoals,
      homeClubId: f.homeClubId,
      awayClubId: f.awayClubId,
      isLiveSeason: true,
    });
  }

  const pairKey = [homeClub.id, awayClub.id].sort().join('|');
  const rng = seededRand(hashString(pairKey));
  const needed = Math.max(0, 5 - meetings.length);
  const baseYear = 2024;
  for (let i = 0; i < needed; i++) {
    const flip = i % 2 === 1;
    const hClub = flip ? awayClub : homeClub;
    const aClub = flip ? homeClub : awayClub;
    const repDiff = (hClub.reputation - aClub.reputation) / 30;
    const hG = Math.max(0, Math.min(4, Math.floor(rng() * 3.1 + Math.max(0, repDiff * 0.7))));
    const aG = Math.max(0, Math.min(4, Math.floor(rng() * 2.7 + Math.max(0, -repDiff * 0.6))));
    const yr = baseYear - Math.floor(i / 2);
    meetings.push({
      id: `hist_${pairKey}_${i}`,
      seasonLabel: `${yr}/${String((yr + 1) % 100).padStart(2, '0')}`,
      homeShort: hClub.shortName,
      awayShort: aClub.shortName,
      homeGoals: hG,
      awayGoals: aG,
      homeClubId: hClub.id,
      awayClubId: aClub.id,
      isLiveSeason: false,
    });
  }

  const lastFive = meetings.slice(0, 5);
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;
  let homeGoalsTotal = 0;
  let awayGoalsTotal = 0;

  for (const m of lastFive) {
    const hScore = m.homeClubId === homeClub.id ? m.homeGoals : m.awayGoals;
    const aScore = m.homeClubId === homeClub.id ? m.awayGoals : m.homeGoals;
    homeGoalsTotal += hScore;
    awayGoalsTotal += aScore;
    if (hScore > aScore) homeWins++;
    else if (hScore < aScore) awayWins++;
    else draws++;
  }

  return {
    homeWins,
    draws,
    awayWins,
    homeGoalsTotal,
    awayGoalsTotal,
    meetings: lastFive,
  };
}

export function pickBestForPositions(xi: Player[], positions: string[]): Player | undefined {
  const matched = xi.filter((p) => positions.includes(p.position)).sort((a, b) => b.ca - a.ca);
  if (matched.length > 0) return matched[0];
  return xi.slice().sort((a, b) => b.ca - a.ca)[0];
}

export function getDuelMetrics(
  homePlayer: Player,
  awayPlayer: Player,
  preset: DuelPreset,
  lang: Language,
): Array<{ label: string; h: number; a: number }> {
  const ha = homePlayer.attributes;
  const aa = awayPlayer.attributes;
  if (preset === 'ST_VS_CB') {
    return [
      { label: lang === 'id' ? 'Finishing / Tekel' : 'Finishing / Tackling', h: ha.finishing, a: aa.tackling },
      { label: lang === 'id' ? 'Kecepatan (Pace)' : 'Pace', h: ha.pace, a: aa.pace },
      { label: lang === 'id' ? 'Dribel / Posisi' : 'Dribbling / Positioning', h: ha.dribbling, a: aa.positioning },
      { label: lang === 'id' ? 'Off-Ball / Kekuatan' : 'Off-Ball / Strength', h: ha.offTheBall, a: aa.strength },
      { label: lang === 'id' ? 'Ketenangan' : 'Composure', h: ha.composure, a: aa.composure },
      { label: lang === 'id' ? 'Stamina' : 'Stamina', h: ha.stamina, a: aa.stamina },
    ];
  }
  if (preset === 'MID_VS_DM') {
    return [
      { label: lang === 'id' ? 'Umpan (Passing)' : 'Passing', h: ha.passing, a: aa.passing },
      { label: lang === 'id' ? 'Visi Bermain' : 'Vision', h: ha.vision, a: aa.vision },
      { label: lang === 'id' ? 'Tekel (Tackling)' : 'Tackling', h: ha.tackling, a: aa.tackling },
      { label: lang === 'id' ? 'Kontrol Bola' : 'First Touch', h: ha.firstTouch, a: aa.firstTouch },
      { label: lang === 'id' ? 'Keputusan' : 'Decisions', h: ha.decisions, a: aa.decisions },
      { label: lang === 'id' ? 'Etos Kerja' : 'Work Rate', h: ha.workRate, a: aa.workRate },
    ];
  }
  return [
    { label: lang === 'id' ? 'Kecepatan (Pace)' : 'Pace', h: ha.pace, a: aa.pace },
    { label: lang === 'id' ? 'Akselerasi' : 'Acceleration', h: ha.acceleration, a: aa.acceleration },
    { label: lang === 'id' ? 'Dribel / Tekel' : 'Dribbling / Tackling', h: ha.dribbling, a: aa.tackling },
    { label: lang === 'id' ? 'Umpan Silang' : 'Crossing', h: ha.crossing, a: aa.crossing },
    { label: lang === 'id' ? 'Kelincahan' : 'Agility', h: ha.agility, a: aa.agility },
    { label: lang === 'id' ? 'Stamina' : 'Stamina', h: ha.stamina, a: aa.stamina },
  ];
}
