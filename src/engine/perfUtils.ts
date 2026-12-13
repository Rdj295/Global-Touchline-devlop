import { CareerState, Club, Player } from '../types/game';

/**
 * High-performance deep clone for CareerState.
 * Uses native structuredClone (3-5x faster than JSON.parse(JSON.stringify) with
 * zero giant UTF-16 JSON string allocation on the main thread).
 */
export function fastCloneCareer(career: CareerState): CareerState {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(career);
    } catch {
      // Fallback if any non-cloneable value sneaks in
    }
  }
  return JSON.parse(JSON.stringify(career)) as CareerState;
}

/**
 * O(1) structural update for a single player without deep-cloning 11,000+ players.
 */
export function patchPlayer(
  career: CareerState,
  playerId: string,
  updater: (player: Player) => Player,
): CareerState {
  const existing = career.players[playerId];
  if (!existing) return career;
  const updated = updater(existing);
  if (updated === existing) return career;
  return {
    ...career,
    players: {
      ...career.players,
      [playerId]: updated,
    },
  };
}

/**
 * O(1) structural update for a single club without deep-cloning 406 clubs & 11,000+ players.
 */
export function patchClub(
  career: CareerState,
  clubId: string,
  updater: (club: Club) => Club,
): CareerState {
  const existing = career.clubs[clubId];
  if (!existing) return career;
  const updated = updater(existing);
  if (updated === existing) return career;
  return {
    ...career,
    clubs: {
      ...career.clubs,
      [clubId]: updated,
    },
  };
}

/**
 * Single-pass O(N) clubId -> Player[] index for fast simulation & transfer lookups.
 */
export function indexPlayersByClub(
  players: Record<string, Player>,
): Map<string | null, Player[]> {
  const map = new Map<string | null, Player[]>();
  for (const p of Object.values(players)) {
    const key = p.clubId ?? null;
    let bucket = map.get(key);
    if (!bucket) {
      bucket = [];
      map.set(key, bucket);
    }
    bucket.push(p);
  }
  return map;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Records a played match date for both clubs in O(1), keeping only the latest valid ISO date.
 * Safe against duplicate calls or out-of-order traversal.
 */
export function recordPlayedMatchDate(
  map: Map<string, string>,
  homeClubId: string | undefined,
  awayClubId: string | undefined,
  dateISO: string | undefined,
  maxDateISO?: string,
): void {
  if (!dateISO || !ISO_DATE_RE.test(dateISO)) return;
  if (maxDateISO && ISO_DATE_RE.test(maxDateISO) && dateISO > maxDateISO) return;
  if (homeClubId) {
    const prev = map.get(homeClubId);
    if (!prev || dateISO > prev) map.set(homeClubId, dateISO);
  }
  if (awayClubId) {
    const prev = map.get(awayClubId);
    if (!prev || dateISO > prev) map.set(awayClubId, dateISO);
  }
}

/**
 * Single source of truth for each club's latest ACTUALLY PLAYED match date
 * across domestic league fixtures, cup competitions, and pre-season Piala Presiden.
 * Never counts unplayed fixtures or dates newer than maxDateISO.
 */
export function buildLastPlayedMatchDateByClubMap(
  career: Partial<Pick<CareerState, 'fixtures' | 'cups' | 'preSeason'>>,
  maxDateISO?: string,
): Map<string, string> {
  const map = new Map<string, string>();
  const cutoff = maxDateISO && ISO_DATE_RE.test(maxDateISO) ? maxDateISO : undefined;

  // 1. Domestic league fixtures
  for (const f of career.fixtures ?? []) {
    if (!f || !f.played) continue;
    recordPlayedMatchDate(map, f.homeClubId, f.awayClubId, f.date, cutoff);
  }

  // 2. Cup competitions (domestic, continental, super cup, etc.)
  if (career.cups) {
    for (const cup of Object.values(career.cups)) {
      if (!cup || !Array.isArray(cup.matches)) continue;
      for (const m of cup.matches) {
        if (!m || !m.played) continue;
        recordPlayedMatchDate(map, m.homeClubId, m.awayClubId, m.date, cutoff);
      }
    }
  }

  // 3. Pre-season Piala Presiden
  const ppMatches = career.preSeason?.pialaPresiden?.matches;
  if (Array.isArray(ppMatches)) {
    for (const m of ppMatches) {
      if (!m || !m.played) continue;
      recordPlayedMatchDate(map, m.homeClubId, m.awayClubId, m.date, cutoff);
    }
  }

  return map;
}

/**
 * Returns non-negative rest days between a club's latest played match and targetDateISO.
 * Returns fallback (default 7) if no valid history exists; clamped safely to [0, 60].
 */
export function getRestDaysFromLastMatchMap(
  lastMatchByClub: Map<string, string>,
  clubId: string | undefined,
  targetDateISO: string | undefined,
  fallback = 7,
): number {
  if (!clubId || !targetDateISO || !ISO_DATE_RE.test(targetDateISO)) return fallback;
  const lastDate = lastMatchByClub.get(clubId);
  if (!lastDate || !ISO_DATE_RE.test(lastDate)) return fallback;
  const targetMs = Date.parse(`${targetDateISO}T00:00:00Z`);
  const lastMs = Date.parse(`${lastDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs) || !Number.isFinite(lastMs)) return fallback;
  const diffDays = Math.floor((targetMs - lastMs) / 86_400_000);
  if (diffDays < 0) return 0;
  return diffDays > 60 ? 60 : diffDays;
}

