import type {
  CareerState,
  InboxMessage,
  MatchRecord,
  Player,
} from '../../types/game';
import { pruneNewsAndMediaHistory } from '../pressNewsEngine';
import { sanitizeClubFinances } from '../clubSystems/financeRealism';

export const MAX_TRANSFER_FEED_ITEMS = 100;
export const MAX_ARCHIVED_MATCH_RECORDS = 120;

/**
 * Compacts a detailed 2D MatchRecord into a lightweight summary scoreline
 * (preserving score, scorers, cards, and top-line stats while stripping heavy shot/zone/rating arrays)
 * so IndexedDB save payloads remain fast and compact across 10+ seasons.
 */
export function archiveMatchRecordToSummary(
  rec: MatchRecord,
  players: Record<string, Player>,
): MatchRecord {
  if (rec.archivedSummary) return rec;

  const summaryScorers: NonNullable<MatchRecord['summaryScorers']> = [];
  const summaryCards: NonNullable<MatchRecord['summaryCards']> = [];
  const compactEvents = [];

  for (let i = 0; i < rec.events.length; i++) {
    const ev = rec.events[i];
    if (ev.type === 'Goal') {
      const playerName =
        (ev.playerId && players[ev.playerId]?.name) ||
        ev.textEn ||
        ev.textId ||
        'Goal';
      summaryScorers.push({
        minute: ev.minute,
        clubId: ev.clubId ?? '',
        playerName,
      });
      compactEvents.push(ev);
    } else if (ev.type === 'YellowCard' || ev.type === 'RedCard') {
      const playerName =
        (ev.playerId && players[ev.playerId]?.name) ||
        ev.textEn ||
        ev.textId ||
        'Card';
      summaryCards.push({
        minute: ev.minute,
        clubId: ev.clubId ?? '',
        playerName,
        type: ev.type,
      });
      compactEvents.push(ev);
    }
  }

  return {
    id: rec.id,
    fixtureId: rec.fixtureId,
    date: rec.date,
    week: rec.week,
    tier: rec.tier,
    homeClubId: rec.homeClubId,
    awayClubId: rec.awayClubId,
    homeGoals: rec.homeGoals,
    awayGoals: rec.awayGoals,
    homeFormation: rec.homeFormation,
    awayFormation: rec.awayFormation,
    homeStats: rec.homeStats,
    awayStats: rec.awayStats,
    attendance: rec.attendance,
    events: compactEvents,
    shots: [],
    playerRatings: [],
    zoneGrid: [],
    homePassLinks: [],
    awayPassLinks: [],
    motmPlayerId: rec.motmPlayerId,
    motmRating: rec.motmRating,
    archivedSummary: true,
    summaryScorers,
    summaryCards,
  };
}

/**
 * Rolling History Pruning executed on season rollover:
 * - Caps stored news/media items to latest 30
 * - Caps transfer history logs to latest 100 deals
 * - Archives detailed 2D match records into lightweight summary scorelines
 * - Trims club financial ledgers and sanitizes club budgets
 */
export function pruneCareerHistoryOnRollover(career: CareerState): void {
  pruneNewsAndMediaHistory(career);

  if (career.transferFeed && career.transferFeed.length > MAX_TRANSFER_FEED_ITEMS) {
    career.transferFeed = career.transferFeed.slice(0, MAX_TRANSFER_FEED_ITEMS);
  }

  if (career.matchRecords && career.matchRecords.length > 0) {
    career.matchRecords = career.matchRecords
      .slice(0, MAX_ARCHIVED_MATCH_RECORDS)
      .map((rec) => archiveMatchRecordToSummary(rec, career.players));
  }

  if (career.inbox) {
    career.inbox = dedupeInboxMessages(career.inbox, 50);
  }

  if (career.socialMedia && career.socialMedia.posts && career.socialMedia.posts.length > 30) {
    career.socialMedia = {
      ...career.socialMedia,
      posts: career.socialMedia.posts.slice(0, 30),
    };
  }

  for (const club of Object.values(career.clubs)) {
    if (club.finances?.ledger && club.finances.ledger.length > 60) {
      club.finances.ledger = club.finances.ledger.slice(0, 60);
    }
    sanitizeClubFinances(club);
  }
}


export function dedupeInboxMessages(inbox: InboxMessage[], maxLen = 50): InboxMessage[] {
  const indexById = new Map<string, number>();
  const out: InboxMessage[] = [];
  for (const msg of inbox) {
    if (!msg || !msg.id) continue;
    const existingIdx = indexById.get(msg.id);
    if (existingIdx === undefined) {
      indexById.set(msg.id, out.length);
      out.push(msg);
    } else if (msg.read && !out[existingIdx].read) {
      out[existingIdx] = { ...out[existingIdx], read: true };
    }
  }
  return maxLen > 0 && out.length > maxLen ? out.slice(0, maxLen) : out;
}
