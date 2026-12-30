import {
  applyWorldManagerToClubTactics,
  buildAutoTactics,
  calculateMarketValue,
  calculateWeeklyWage,
  computeWorldManagerHofPoints,
  createYouthProspect,
  ensureWorldManagersPopulated,
  generateAllTierFixtures,
  generateCoachRegenFromPlayer,
  generateFreeAgentManagers,
  MAX_REALISTIC_PLAYER_VALUE_EUR,
  normalizePlayerNameKey,
} from './worldGenerator';
import {
  applySeasonEndAgingCurve,
  evaluateWeeklyPlayerDevelopment,
  recordPlayerInjuryEvent,
} from './playerProfileEngine';
import {
  buildLastPlayedMatchDateByClubMap,
  fastCloneCareer,
  getRestDaysFromLastMatchMap,
  indexPlayersByClub,
  recordPlayedMatchDate,
} from './perfUtils';
import {
  analyzeClubSquadNeeds,
  assignUniqueShirtNumber,
  calculateClubAwareWeeklyWage,
  canExecutePlayerDeal,
  deduplicateActiveLoans,
  getClubPrestigeLevel,
  getPhilosophyRoleFitScore,
  getPositionCategory as getTransferPosCategory,
  getSquadPositionBucket,
  hasWageBudgetHeadroom,
  isAIPositionCapReached,
  isClubTeamLeader,
  isPlayerForeignForClub,
  isRealisticAITransferTarget,
  pickWeightedTransferCandidate,
  purgeCompetingOffersForPlayer,
  scoreAITransferTarget,
  settleActiveSellOnClauses,
} from './transferEngine';
import { applyQuickSimInjuryEffects, applyQuickSimPhysicalEffects, quickSimMatch } from './match2DEngine';
import {
  computeClubStaffBonuses,
  derivePlayerPersonality,
  getClubScoutingStaffRatings,
  normalizeCareerState,
} from './staffEngine';
import {
  addDaysISO,
  buildInitialAsianStandings,
  computeClubDynamics,
  generateIncomingAIOffer,
  generateMatchdayDynamicNews,
  generatePressConference,
  getClubForeignQuota,
  getFifaBreakForDate,
  getPlayerScoutView,
  isDeadlineDayDate,
  isTransferWindowDate,
  parseISODate,
  simulateAsianMatchweek,
} from './fmEngine';
import {
  getRoleAttributeProfile,
  syncAttributesToCaGain,
} from './playerAttributesEngine';
import {
  appendCappedNews,
  generateDailyContextualNews,
  isBigMatchForPress,
  isDerbyMatchup,
  pruneNewsAndMediaHistory,
  pushMediaStoryToInbox,
} from './pressNewsEngine';
import {
  generateMatchSocialPosts,
  generateTransferSocialPosts,
} from './socialMediaEngine';
import {
  DOMESTIC_LEAGUE_IDS,
  evaluateMonthlyAwardsForAllLeagues,
  finalizeSeasonAwardsForAllLeagues,
  finalizeWeeklyPotwForLeague,
  recordBackgroundMatchForAwards,
  resolveAndApplyMatchMotm,
  WeekPerformanceInput,
} from './awardsEngine';
import {
  buildFitnessTestsMessage,
  buildKeyFindingsInboxMessage,
  buildMonthlyManagerReviewMessage,
  buildStaffAdviceInboxMessage,
  buildTrainingScheduleInboxMessage,
} from './clubSystemsEngine';
import {
  buildInitialRegionalKnowledge,
  createBoardEvaluationRecord,
  getPlayerRegionKey,
  getScoutingPackageMeta,
  refreshAllRecruitmentFocuses,
  SCOUT_REGIONS_META,
} from './clubSystemsEngine';
import {
  buildPeriodizationWeek,
  buildPhilosophyBlueprintInboxMessage,
  classifyInjuryTierFromDays,
  computeMedicalRehabAccelerationPct,
  computeMultiFactorInjuryMultiplier,
  computeTrainingPlanImpact,
  generateSquadPlayerConcerns,
  getDaysSinceClubLastMatch,
  getPlayerInjuryProneness,
  rollTieredInjury,
} from './clubSystemsEngine';
import { getPositionCategory } from '../data/formations';
import {
  applyUserCupMatchResult,
  cupMatchToFixture,
  enforceMinimumFixtureSpacing,
  generateSeasonCups,
  getUserNextCupMatch,
  processCupMatchesForDate,
} from './cupEngine';
import {
  maybeGenerateProactiveJobOffer,
  updateManagerCareerAfterLeagueMatch,
} from './careerManagerEngine';
import {
  advanceYouthCompetitionsForDate,
  generateAnnualYouthIntakeClass,
  generateYouthCompetitionsForSeason,
} from './youthCompetitionsEngine';
import {
  evaluateActiveClausesAndLoansAfterMatch,
  evaluateBreakoutAgentContractDemands,
  generateDeadlineDayPanicOffers,
  settleEndOfSeasonLoans,
} from './transferEngine';
import {
  computeClubDynamics30,
  evaluatePromisesLifecycle30,
  getCaptainLeadershipProfile,
} from './clubSystemsEngine';
import {
  applyStrictPreSeasonSharpnessReset,
  applyUserPreSeasonMatchResult,
  generateSeasonPreSeason,
  getUserNextPreSeasonFixture,
  processPreSeasonDay,
} from './preSeasonEngine';
import { evaluateEndOfSeasonSponsors, generateSponsorOffers } from './clubSystemsEngine';
import {
  computeClubMonthlyFinanceBreakdown,
  computeEndOfSeasonMeritTvPayout,
  computeTargetRelativeMatchConfidenceDelta,
  ensureSeasonBroadcastStats,
  evaluateMatchBroadcastAndOps,
  isClubInAsianCompetition,
  safeNonNegMoney,
  safeSignedMoney,
  sanitizeClubFinances,
} from './clubSystemsEngine';
import {
  advanceLivingAcademyForDate,
  generateGlobalYouthLeagueForSeason,
} from './livingAcademyEngine';
import { recordMatchIntoRivalryHistory } from './rivalryEngine';
import {
  applyWeeklyTacticalTrainingTick,
  getPlayerProfessionalism,
  recordMatchIntoTacticalHistory,
} from './tacticsEngine';
import { getLeagueMeta, getNationById } from '../data/globalLeagues';
import { eurToBase } from '../i18n/translations';
import {
  AwardCompetitionId,
  CareerState,
  Club,
  CupTournamentAwardEntry,
  InboxMessage,
  LeagueGroup,
  LeagueTier,
  MatchRecord,
  NationId,
  NewsArticle,
  Player,
  SeasonAwardEntry,
  SquadRole,
  StandingEntry,
  TransferActivity,
  WorldLeagueId,
  WorldManagerProfile,
} from '../types/game';
import {
  CareerSlotMeta,
  deleteCareerFromIndexedDB,
  listCachedCareerSlots,
  listSavedCareersAsync,
  loadCareerFromIndexedDB,
  LocalSaveResult,
  saveCareerToIndexedDB,
} from '../services/localSaveDb';

export type { CareerSlotMeta, LocalSaveResult };
export {
  deleteCareerFromIndexedDB,
  listSavedCareersAsync,
  loadCareerFromIndexedDB,
  saveCareerToIndexedDB,
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function safeNonNegInt(v: number, fallback = 0): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.round(v));
}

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

export const MAX_SQUAD_REGISTRATION = 25;

export function getLeagueForeignQuota(club: Club | undefined): number {
  return getClubForeignQuota(club).maxRegistered;
}

export function getMatchdayForeignLimit(club: Club | undefined): number {
  return getClubForeignQuota(club).maxInXI;
}

export interface SquadRegistrationStatus {
  maxSquad: number;
  maxForeign: number;
  registeredIds: string[];
  registeredCount: number;
  foreignRegisteredCount: number;
  u21ExemptCount: number;
  valid: boolean;
}

function buildDefaultRegisteredIds(
  club: Club,
  players: Record<string, Player>,
  precomputedClubPlayers?: Player[],
): string[] {
  const maxForeign = getLeagueForeignQuota(club);
  const startingSet = new Set((club.tactics?.slots ?? []).map((s) => s.playerId).filter(Boolean) as string[]);
  const source = precomputedClubPlayers ?? Object.values(players ?? {});
  const senior = source
    .filter((p) => p && p.clubId === club.id && !p.isAcademy && p.age > 21)
    .sort((a, b) => {
      const aStart = startingSet.has(a.id) ? 1 : 0;
      const bStart = startingSet.has(b.id) ? 1 : 0;
      if (bStart !== aStart) return bStart - aStart;
      return b.ca - a.ca;
    });

  const picked: string[] = [];
  let foreignCount = 0;
  for (const p of senior) {
    if (picked.length >= MAX_SQUAD_REGISTRATION) break;
    if (p.isForeign) {
      if (foreignCount >= maxForeign) continue;
      foreignCount++;
    }
    picked.push(p.id);
  }
  return picked;
}

export function getSquadRegistrationStatus(career: CareerState, clubId: string): SquadRegistrationStatus {
  const club = career.clubs[clubId];
  const maxForeign = getLeagueForeignQuota(club);
  if (!club) {
    return {
      maxSquad: MAX_SQUAD_REGISTRATION,
      maxForeign,
      registeredIds: [],
      registeredCount: 0,
      foreignRegisteredCount: 0,
      u21ExemptCount: 0,
      valid: true,
    };
  }
  const seniorOver21 = Object.values(career.players).filter(
    (p) => p.clubId === clubId && !p.isAcademy && p.age > 21,
  );
  const u21ExemptCount = Object.values(career.players).filter(
    (p) => p.clubId === clubId && !p.isAcademy && p.age <= 21,
  ).length;
  const validIds = new Set(seniorOver21.map((p) => p.id));
  const raw = club.registeredPlayerIds
    ? club.registeredPlayerIds.filter((id) => validIds.has(id))
    : buildDefaultRegisteredIds(club, career.players);
  const foreignRegisteredCount = raw.filter((id) => career.players[id]?.isForeign).length;

  return {
    maxSquad: MAX_SQUAD_REGISTRATION,
    maxForeign,
    registeredIds: raw,
    registeredCount: raw.length,
    foreignRegisteredCount,
    u21ExemptCount,
    valid: raw.length <= MAX_SQUAD_REGISTRATION && foreignRegisteredCount <= maxForeign,
  };
}

export function autoRegisterSquad(career: CareerState, clubId: string): CareerState {
  const club = career.clubs[clubId];
  if (!club) return career;
  const picked = buildDefaultRegisteredIds(club, career.players);
  return {
    ...career,
    clubs: {
      ...career.clubs,
      [clubId]: {
        ...club,
        registeredPlayerIds: picked,
      },
    },
  };
}

export function togglePlayerRegistration(
  career: CareerState,
  clubId: string,
  playerId: string,
): { ok: boolean; career: CareerState; messageId: string; messageEn: string } {
  const club = career.clubs[clubId];
  const player = career.players[playerId];
  if (!club || !player || player.clubId !== clubId || player.isAcademy) {
    return { ok: false, career, messageId: 'Pemain tidak valid.', messageEn: 'Invalid player.' };
  }
  if (player.age <= 21) {
    return {
      ok: true,
      career,
      messageId: `${player.name} (U-21) otomatis terdaftar tanpa memakan kuota 25 pemain.`,
      messageEn: `${player.name} (U-21) is automatically eligible without using a 25-man squad slot.`,
    };
  }
  const status = getSquadRegistrationStatus(career, clubId);
  const currentSet = new Set(status.registeredIds);
  if (currentSet.has(playerId)) {
    currentSet.delete(playerId);
    const updated: CareerState = {
      ...career,
      clubs: {
        ...career.clubs,
        [clubId]: { ...club, registeredPlayerIds: Array.from(currentSet) },
      },
    };
    return {
      ok: true,
      career: updated,
      messageId: `${player.name} dikeluarkan dari daftar skuad 25 pemain.`,
      messageEn: `${player.name} removed from the 25-player registered squad.`,
    };
  }
  if (currentSet.size >= MAX_SQUAD_REGISTRATION) {
    return {
      ok: false,
      career,
      messageId: `Kuota pendaftaran skuad penuh (${MAX_SQUAD_REGISTRATION}/${MAX_SQUAD_REGISTRATION}). Keluarkan pemain lain terlebih dahulu.`,
      messageEn: `Squad registration limit reached (${MAX_SQUAD_REGISTRATION}/${MAX_SQUAD_REGISTRATION}). Unregister another player first.`,
    };
  }
  if (player.isForeign && status.foreignRegisteredCount >= status.maxForeign) {
    return {
      ok: false,
      career,
      messageId: `Kuota pemain asing liga penuh (${status.foreignRegisteredCount}/${status.maxForeign}).`,
      messageEn: `League foreign player quota reached (${status.foreignRegisteredCount}/${status.maxForeign}).`,
    };
  }
  currentSet.add(playerId);
  const updated: CareerState = {
    ...career,
    clubs: {
      ...career.clubs,
      [clubId]: { ...club, registeredPlayerIds: Array.from(currentSet) },
    },
  };
  return {
    ok: true,
    career: updated,
    messageId: `${player.name} resmi didaftarkan ke skuad liga (${currentSet.size}/${MAX_SQUAD_REGISTRATION}).`,
    messageEn: `${player.name} registered to the league squad (${currentSet.size}/${MAX_SQUAD_REGISTRATION}).`,
  };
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

// FIFA Official Tiebreaker: Points -> Head-to-Head Points -> Head-to-Head Goal Diff -> Overall GD -> GF
function compareHeadToHead(career: CareerState, clubA: string, clubB: string): number {
  let ptsA = 0;
  let ptsB = 0;
  let gdA = 0;
  let gdB = 0;
  let played = 0;

  for (const f of career.fixtures) {
    if (!f.played) continue;
    if (f.homeClubId === clubA && f.awayClubId === clubB) {
      played++;
      gdA += f.homeGoals - f.awayGoals;
      gdB += f.awayGoals - f.homeGoals;
      if (f.homeGoals > f.awayGoals) ptsA += 3;
      else if (f.homeGoals < f.awayGoals) ptsB += 3;
      else {
        ptsA += 1;
        ptsB += 1;
      }
    } else if (f.homeClubId === clubB && f.awayClubId === clubA) {
      played++;
      gdB += f.homeGoals - f.awayGoals;
      gdA += f.awayGoals - f.homeGoals;
      if (f.homeGoals > f.awayGoals) ptsB += 3;
      else if (f.homeGoals < f.awayGoals) ptsA += 3;
      else {
        ptsA += 1;
        ptsB += 1;
      }
    }
  }
  if (played === 0) return 0;
  if (ptsB !== ptsA) return ptsB - ptsA;
  if (gdB !== gdA) return gdB - gdA;
  return 0;
}

export function getSortedWorldLeagueStandings(
  career: CareerState,
  leagueId: WorldLeagueId,
  group?: LeagueGroup,
): Array<StandingEntry & { club: Club }> {
  const isUserActiveLeague = career.userLeagueId === leagueId;
  const leagueClubs = Object.values(career.clubs).filter(
    (c) => c.worldLeagueId === leagueId && (!group || group === 'NATIONAL' || c.group === group),
  );

  // If this is the user's active fixture league, read directly from career.standings
  if (isUserActiveLeague) {
    return leagueClubs
      .map((club) => ({
        ...(career.standings[club.id] ?? {
          clubId: club.id,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          gf: 0,
          ga: 0,
          points: 0,
          form: [],
        }),
        club,
      }))
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        const h2h = compareHeadToHead(career, a.clubId, b.clubId);
        if (h2h !== 0) return h2h;
        const gdA = a.gf - a.ga;
        const gdB = b.gf - b.ga;
        if (gdB !== gdA) return gdB - gdA;
        if (b.gf !== a.gf) return b.gf - a.gf;
        return a.club.name.localeCompare(b.club.name);
      });
  }

  // Otherwise read from worldStandings (simulated weekly)
  const raw = career.worldStandings?.[leagueId] ?? [];
  const byId = new Map(raw.map((r) => [r.clubId, r]));
  return leagueClubs
    .map((club) => ({
      ...(byId.get(club.id) ?? {
        clubId: club.id,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        points: 0,
        form: [],
      }),
      club,
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const gdA = a.gf - a.ga;
      const gdB = b.gf - b.ga;
      if (gdB !== gdA) return gdB - gdA;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.club.name.localeCompare(b.club.name);
    });
}

export function getSortedStandings(
  career: CareerState,
  tier: LeagueTier,
  group: LeagueGroup = 'NATIONAL',
): Array<StandingEntry & { club: Club }> {
  const userClub = career.clubs[career.userClubId];
  if (career.isGlobalWorld && userClub?.worldLeagueId) {
    // When viewing the user's own league tier in legacy callers (DashboardHub, BoardView, etc.),
    // return the user's active global league table!
    if (tier === userClub.tier) {
      return getSortedWorldLeagueStandings(
        career,
        userClub.worldLeagueId,
        userClub.group !== 'NATIONAL' ? group : undefined,
      );
    }
    const nation = userClub.nationId ? getNationById(userClub.nationId) : null;
    if (nation) {
      const targetLeagueId = tier === 'LIGA_1' ? nation.tier1.id : nation.tier2.id;
      return getSortedWorldLeagueStandings(career, targetLeagueId, group !== 'NATIONAL' ? group : undefined);
    }
  }

  return Object.values(career.clubs)
    .filter((c) => c.region !== 'ASIA' && c.region !== 'EUROPE' && c.tier === tier && c.group === group)
    .map((club) => ({
      ...(career.standings[club.id] ?? {
        clubId: club.id,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        points: 0,
        form: [],
      }),
      club,
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const h2h = compareHeadToHead(career, a.clubId, b.clubId);
      if (h2h !== 0) return h2h;
      const gdA = a.gf - a.ga;
      const gdB = b.gf - b.ga;
      if (gdB !== gdA) return gdB - gdA;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.club.name.localeCompare(b.club.name);
    });
}

export function getUserNextFixture(career: CareerState) {
  const candidates = [];
  const fixtures = Array.isArray(career?.fixtures) ? career.fixtures : [];

  const nextLeague =
    fixtures
      .filter((f) => f && !f.played && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId))
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.week ?? 0) - (b.week ?? 0))[0] ?? null;
  if (nextLeague) candidates.push(nextLeague);

  const nextCup = getUserNextCupMatch(career);
  if (nextCup) {
    const homeClub = career.clubs?.[nextCup.homeClubId] ?? career.clubs?.[career.userClubId];
    if (homeClub) candidates.push(cupMatchToFixture(nextCup, homeClub));
  }

  const nextPreSeason = getUserNextPreSeasonFixture(career);
  if (nextPreSeason) {
    candidates.push(nextPreSeason);
  }

  candidates.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  return candidates[0] ?? null;
}

export function isSeasonComplete(career: CareerState): boolean {
  const userClub = career?.clubs?.[career.userClubId];
  const fixtures = Array.isArray(career?.fixtures) ? career.fixtures : [];
  if (!userClub || fixtures.length === 0) return false;
  if (career.isGlobalWorld && userClub?.worldLeagueId) {
    return !fixtures.some(
      (f) => f && !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
    );
  }
  const remainingUser = fixtures.some(
    (f) => f && !f.played && f.tier === userClub.tier && f.group === userClub.group,
  );
  return !remainingUser;
}

function simulateGroupBucketMatchweek(
  career: CareerState,
  bucket: StandingEntry[],
  maxMatches: number,
): void {
  if (bucket.length < 2) return;
  const eligible = bucket.filter((r) => r.played < maxMatches);
  if (eligible.length < 2) return;

  // Sort least-played first so odd-team leagues stay evenly balanced across all clubs
  const ordered = [...eligible].sort(
    (a, b) => a.played - b.played || (Math.random() - 0.5),
  );
  // Light shuffle within same played count
  for (let i = ordered.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    if (ordered[i].played === ordered[j].played) {
      [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
    }
  }

  for (let k = 0; k + 1 < ordered.length; k += 2) {
    const rA = ordered[k];
    const rB = ordered[k + 1];
    if (rA.played >= maxMatches || rB.played >= maxMatches) continue;
    const cA = career.clubs[rA.clubId];
    const cB = career.clubs[rB.clubId];
    if (!cA || !cB) continue;

    const diff = (cA.reputation - cB.reputation + 2.5) / 24;
    const gA = clamp(Math.round(Math.max(0, 1.3 + diff + (Math.random() * 2.2 - 1.0))), 0, 5);
    const gB = clamp(Math.round(Math.max(0, 1.1 - diff + (Math.random() * 2.2 - 1.0))), 0, 5);

    rA.played++;
    rB.played++;
    rA.gf += gA;
    rA.ga += gB;
    rB.gf += gB;
    rB.ga += gA;
    if (gA > gB) {
      rA.won++;
      rA.points += 3;
      rA.form = [...rA.form, 'W' as const].slice(-5);
      rB.lost++;
      rB.form = [...rB.form, 'L' as const].slice(-5);
    } else if (gA < gB) {
      rB.won++;
      rB.points += 3;
      rB.form = [...rB.form, 'W' as const].slice(-5);
      rA.lost++;
      rA.form = [...rA.form, 'L' as const].slice(-5);
    } else {
      rA.drawn++;
      rB.drawn++;
      rA.points += 1;
      rB.points += 1;
      rA.form = [...rA.form, 'D' as const].slice(-5);
      rB.form = [...rB.form, 'D' as const].slice(-5);
    }
  }
}

function simulateWorldStandingsMatchweek(career: CareerState): void {
  if (!career.isGlobalWorld || !career.worldStandings) return;
  for (const [leagueIdRaw, rows] of Object.entries(career.worldStandings)) {
    const leagueId = leagueIdRaw as WorldLeagueId;
    if (!rows || rows.length < 2) continue;
    // Skip user's active fixture league (it's driven by real career.fixtures!)
    if (leagueId === career.userLeagueId) continue;

    const meta = getLeagueMeta(leagueId);
    if (meta.hasGroups) {
      const westRows = rows.filter((r) => career.clubs[r.clubId]?.group === 'WEST');
      const eastRows = rows.filter((r) => career.clubs[r.clubId]?.group === 'EAST');
      const westMax = Math.max(2, (westRows.length - 1) * 2);
      const eastMax = Math.max(2, (eastRows.length - 1) * 2);
      if (westRows.some((r) => r.played < westMax)) {
        simulateGroupBucketMatchweek(career, westRows, westMax);
      }
      if (eastRows.some((r) => r.played < eastMax)) {
        simulateGroupBucketMatchweek(career, eastRows, eastMax);
      }
    } else {
      const maxMatches = Math.max(2, (rows.length - 1) * 2);
      if (rows.every((r) => r.played >= maxMatches)) continue;
      simulateGroupBucketMatchweek(career, rows, maxMatches);
    }
  }
}

function updateStandingPair(
  standings: Record<string, StandingEntry>,
  homeId: string,
  awayId: string,
  hg: number,
  ag: number,
) {
  if (!standings[homeId] || !standings[awayId]) return;
  const safeHg = safeNonNegInt(hg, 0);
  const safeAg = safeNonNegInt(ag, 0);

  const h = {
    ...standings[homeId],
    played: safeNonNegInt(standings[homeId].played),
    won: safeNonNegInt(standings[homeId].won),
    drawn: safeNonNegInt(standings[homeId].drawn),
    lost: safeNonNegInt(standings[homeId].lost),
    gf: safeNonNegInt(standings[homeId].gf),
    ga: safeNonNegInt(standings[homeId].ga),
    points: safeNonNegInt(standings[homeId].points),
    form: [...(standings[homeId].form ?? [])],
  };
  const a = {
    ...standings[awayId],
    played: safeNonNegInt(standings[awayId].played),
    won: safeNonNegInt(standings[awayId].won),
    drawn: safeNonNegInt(standings[awayId].drawn),
    lost: safeNonNegInt(standings[awayId].lost),
    gf: safeNonNegInt(standings[awayId].gf),
    ga: safeNonNegInt(standings[awayId].ga),
    points: safeNonNegInt(standings[awayId].points),
    form: [...(standings[awayId].form ?? [])],
  };

  h.played++;
  a.played++;
  h.gf += safeHg;
  h.ga += safeAg;
  a.gf += safeAg;
  a.ga += safeHg;

  if (safeHg > safeAg) {
    h.won++;
    h.points += 3;
    h.form.push('W');
    a.lost++;
    a.form.push('L');
  } else if (safeHg < safeAg) {
    a.won++;
    a.points += 3;
    a.form.push('W');
    h.lost++;
    h.form.push('L');
  } else {
    h.drawn++;
    a.drawn++;
    h.points += 1;
    a.points += 1;
    h.form.push('D');
    a.form.push('D');
  }

  if (h.form.length > 5) h.form.shift();
  if (a.form.length > 5) a.form.shift();

  standings[homeId] = h;
  standings[awayId] = a;
}

// Apply user's played 2D match + enforce FIFA suspensions + generate dynamic news + advance 1 day cleanly
export function applyMatchAndAdvanceWeek(career: CareerState, matchRecord: MatchRecord): CareerState {
  // Idempotency guard: prevent double-applying the same match (e.g. double-click on Finish/Analytics)
  if (career.matchRecords.some((r) => r.id === matchRecord.id)) {
    return career;
  }
  const alreadyPlayedLeague = career.fixtures.some((f) => f.id === matchRecord.fixtureId && f.played);
  const alreadyPlayedPreSeason = Boolean(
    career.preSeason &&
      (career.preSeason.pialaPresiden.matches.some((m) => m.id === matchRecord.fixtureId && m.played) ||
        career.preSeason.friendlies.some((f) => f.id === matchRecord.fixtureId && f.played)),
  );
  const alreadyPlayedCup = Boolean(
    career.cups &&
      Object.values(career.cups).some((cup) =>
        cup.matches.some((m) => m.id === matchRecord.fixtureId && m.played),
      ),
  );
  if (alreadyPlayedLeague || alreadyPlayedPreSeason || alreadyPlayedCup) {
    return career;
  }

  const syncMatchInjuriesAndFitnessToCareer = (
    target: CareerState,
    record: MatchRecord,
    syncEndingStamina: boolean,
  ) => {
    if (syncEndingStamina) {
      (record.playerRatings ?? []).forEach((pr) => {
        const pl = target.players[pr.playerId];
        if (!pl) return;
        if (typeof pr.endingStamina === 'number' && Number.isFinite(pr.endingStamina)) {
          pl.fitness = clamp(Math.round(pr.endingStamina), 56, 99);
        } else {
          const staminaDrainFallback = Math.round(22 - (pl.attributes?.stamina ?? 11) * 0.45);
          pl.fitness = clamp((pl.fitness ?? 85) - staminaDrainFallback, 58, 98);
        }
      });
    }

    (record.matchInjuries ?? []).forEach((mi) => {
      const p = target.players[mi.playerId];
      if (!p || mi.recoveryDays <= 0) return;
      p.injuryDays = Math.max(p.injuryDays ?? 0, mi.recoveryDays);
      p.injured = p.injuryDays > 0;
      p.injuryInitialDays = Math.max(p.injuryInitialDays ?? 0, mi.recoveryDays);
      const tierInfo = classifyInjuryTierFromDays(p.injuryDays, mi.tier);
      p.injuryTier = tierInfo.tier;
      p.recentInjuryNameId = mi.labelId;
      p.recentInjuryNameEn = mi.labelEn;
      recordPlayerInjuryEvent(
        p,
        target.currentDate,
        target.season,
        mi.labelId,
        mi.labelEn,
        mi.recoveryDays,
        mi.severity,
      );
      p.fitness = clamp((p.fitness ?? 80) - (mi.severity === 'SEVERE' ? 12 : 5), 42, 95);
      if (p.clubId === target.userClubId) {
        const msgId = `msg_inj_match_${p.id}_${record.id}_${mi.recoveryDays}`;
        if (!target.inbox.some((m) => m.id === msgId)) {
          target.inbox.unshift({
            id: msgId,
            date: target.currentDate,
            read: false,
            category: 'Staff',
            titleId: `Laporan Medis Pasca-Laga: ${p.name} (${mi.recoveryDays} Hari)`,
            titleEn: `Post-Match Medical Report: ${p.name} (${mi.recoveryDays} Days)`,
            bodyId: `${p.name} mengalami ${mi.labelId.toLowerCase()} (${tierInfo.labelId}) saat pertandingan dan membutuhkan pemulihan sekitar ${mi.recoveryDays} hari.`,
            bodyEn: `${p.name} sustained a ${mi.labelEn.toLowerCase()} (${tierInfo.labelEn}) during the match and is expected to recover in around ${mi.recoveryDays} days.`,
          });
        }
      }
    });
  };

  // 0. Check if this played match is a Pre-Season fixture (Piala Presiden or Friendly)
  const afterPreSeason = applyUserPreSeasonMatchResult(career, matchRecord);
  if (afterPreSeason) {
    syncMatchInjuriesAndFitnessToCareer(afterPreSeason, matchRecord, true);
    recordMatchIntoRivalryHistory(afterPreSeason, matchRecord);
    recordMatchIntoTacticalHistory(afterPreSeason, matchRecord);
    return advanceCalendarDay(afterPreSeason, true);
  }

  // Check if this played match is a Cup Knockout fixture (Piala Indonesia / AFC Cup)
  if (career.cups) {
    for (const cup of Object.values(career.cups)) {
      const cupMatch = cup.matches.find((m) => !m.played && m.id === matchRecord.fixtureId);
      if (cupMatch) {
        const afterCup = applyUserCupMatchResult(career, cupMatch, matchRecord);
        syncMatchInjuriesAndFitnessToCareer(afterCup, matchRecord, true);
        recordMatchIntoRivalryHistory(afterCup, matchRecord);
        recordMatchIntoTacticalHistory(afterCup, matchRecord);
        const aligned =
          afterCup.currentDate < cupMatch.date ? { ...afterCup, currentDate: cupMatch.date } : afterCup;
        return advanceCalendarDay(aligned, true);
      }
    }
  }

  const next: CareerState = fastCloneCareer(career);
  const playedWeek = matchRecord.week;

  // 1. Mark user's fixture played and record stats
  const userFixture = next.fixtures.find((f) => f.id === matchRecord.fixtureId);
  if (userFixture && !userFixture.played) {
    userFixture.played = true;
    userFixture.homeGoals = matchRecord.homeGoals;
    userFixture.awayGoals = matchRecord.awayGoals;
    userFixture.matchRecordId = matchRecord.id;
    updateStandingPair(next.standings, userFixture.homeClubId, userFixture.awayClubId, matchRecord.homeGoals, matchRecord.awayGoals);
  }

  // Ensure calendar is at least on the fixture date
  if (userFixture && next.currentDate < userFixture.date) {
    next.currentDate = userFixture.date;
  }

  // Decrement existing bans for club players who served their suspension during this match
  const participantIds = new Set(matchRecord.playerRatings.map((pr) => pr.playerId));
  Object.values(next.players).forEach((p) => {
    if (
      (p.clubId === matchRecord.homeClubId || p.clubId === matchRecord.awayClubId) &&
      (p.suspendedMatches ?? 0) > 0 &&
      !participantIds.has(p.id)
    ) {
      p.suspendedMatches = Math.max(0, (p.suspendedMatches ?? 0) - 1);
    }
  });

  // Update player season stats, chemistry & FIFA disciplinary tracking from user match
  matchRecord.playerRatings.forEach((pr) => {
    const p = next.players[pr.playerId];
    if (!p) return;
    p.seasonStats.apps += 1;
    p.seasonStats.goals += pr.goals;
    p.seasonStats.assists += pr.assists;
    p.seasonStats.xG = Number((p.seasonStats.xG + pr.xG).toFixed(2));
    p.seasonStats.passesCompleted += pr.passesCompleted;
    p.seasonStats.passesAttempted += pr.passesAttempted;
    p.seasonStats.tacklesWon += pr.tacklesWon;
    p.seasonStats.ratingSum = Number((p.seasonStats.ratingSum + pr.rating).toFixed(2));
    p.seasonStats.ratingCount += 1;
    p.chemistryMatches = (p.chemistryMatches ?? 0) + 1;

    if ((p.injectionRiskMatches ?? 0) > 0) {
      p.injectionRiskMatches = Math.max(0, (p.injectionRiskMatches ?? 0) - 1);
      p.fitness = clamp(p.fitness - 6, 40, 100);
      if (p.clubId === next.userClubId && p.injuryDays === 0 && Math.random() < 0.25) {
        p.injuryDays = 5;
        p.injured = true;
        p.injuryInitialDays = 5;
        p.injuryTier = 'MINOR_KNOCK';
        p.recentInjuryNameId = 'Kambuh Otot Pasca Suntikan';
        p.recentInjuryNameEn = 'Post-Injection Muscle Relapse';
        p.treatmentMode = 'Standard';
        recordPlayerInjuryEvent(p, next.currentDate, next.season, p.recentInjuryNameId, p.recentInjuryNameEn, 5, 'NIGGLE');
      }
    }

    const yellows = pr.yellowCards ?? 0;
    const reds = pr.redCards ?? 0;
    if (yellows > 0) {
      p.seasonStats.yellowCards += yellows;
      p.yellowCardsLeague = (p.yellowCardsLeague ?? 0) + yellows;
      if (p.yellowCardsLeague >= 5 && reds === 0) {
        p.yellowCardsLeague = 0;
        p.suspendedMatches = (p.suspendedMatches ?? 0) + 1;
        if (p.clubId === next.userClubId) {
          next.inbox.unshift({
            id: `msg_ban_yc_${p.id}_${playedWeek}`,
            date: next.currentDate,
            read: false,
            category: 'FIFA',
            titleId: `Skorsing Akumulasi 5 Kartu Kuning: ${p.name}`,
            titleEn: `5-Yellow Card Suspension: ${p.name}`,
            bodyId: `${p.name} mencapai batas 5 kartu kuning liga dan otomatis terkena larangan bermain 1 pertandingan sesuai regulasi FIFA/IFAB.`,
            bodyEn: `${p.name} reached 5 league yellow cards and receives an automatic 1-match suspension under FIFA/IFAB disciplinary rules.`,
          });
        }
      }
    }
    if (reds > 0) {
      p.seasonStats.redCards += reds;
      const banLen = yellows >= 2 ? 1 : 2;
      p.suspendedMatches = (p.suspendedMatches ?? 0) + banLen;
      if (p.clubId === next.userClubId) {
        next.inbox.unshift({
          id: `msg_ban_rc_${p.id}_${playedWeek}`,
          date: next.currentDate,
          read: false,
          category: 'FIFA',
          titleId: `Skorsing Kartu Merah (${banLen} Laga): ${p.name}`,
          titleEn: `Red Card Ban (${banLen} Matches): ${p.name}`,
          bodyId: `Komisi Disiplin mengonfirmasi skorsing ${banLen} pertandingan untuk ${p.name} akibat kartu merah.`,
          bodyEn: `The Disciplinary Committee confirmed a ${banLen}-match suspension for ${p.name} following his red card.`,
        });
      }
    }

    const isHome = pr.clubId === matchRecord.homeClubId;
    const conceded = isHome ? matchRecord.awayGoals : matchRecord.homeGoals;
    const isDefensiveRole =
      p.position === 'GK' ||
      p.position === 'CB' ||
      p.position === 'LB' ||
      p.position === 'RB' ||
      p.position === 'DM';
    if (conceded === 0 && (p.position === 'GK' || p.position === 'CB') && (pr.minutesPlayed ?? 90) >= 45) {
      p.seasonStats.cleanSheets += 1;
    }
    // Use real calibrated 2D match ending stamina when available
    if (typeof pr.endingStamina === 'number' && Number.isFinite(pr.endingStamina)) {
      p.fitness = clamp(Math.round(pr.endingStamina), 56, 99);
    } else {
      const staminaDrainFallback = Math.round(22 - p.attributes.stamina * 0.45);
      p.fitness = clamp(p.fitness - staminaDrainFallback, 58, 98);
    }
    p.sharpness = clamp(p.sharpness + 6, 52, 100);
    const won = isHome ? matchRecord.homeGoals > matchRecord.awayGoals : matchRecord.awayGoals > matchRecord.homeGoals;
    const lost = isHome ? matchRecord.homeGoals < matchRecord.awayGoals : matchRecord.awayGoals < matchRecord.homeGoals;
    const cleanSheetBoost = conceded === 0 && isDefensiveRole ? 3 : 0;
    const contribBoost = Math.min(6, pr.goals * 3) + Math.min(4, pr.assists * 2);
    const ratingBoost = pr.rating >= 8.2 ? 4 : pr.rating >= 7.5 ? 2 : pr.rating <= 5.7 ? -2 : 0;
    // Single consolidated post-match morale calculation (result + personality + captain buffer + individual impact)
    const personality = derivePlayerPersonality(p);
    const clubForCaptain = p.clubId ? next.clubs[p.clubId] : undefined;
    const capProfile = getCaptainLeadershipProfile(clubForCaptain, next.players);
    const lossDrop = Math.max(1, 4 - capProfile.lossMoraleBuffer);
    const personalityResultMod = won
      ? personality === 'Driven' || personality === 'Diva'
        ? 1
        : 0
      : lost
      ? personality === 'Model Professional'
        ? 1
        : personality === 'Temperamental' || personality === 'Diva'
        ? -2
        : 0
      : 0;
    const resultBoost = (won ? 5 : lost ? -lossDrop : 1) + personalityResultMod;
    const rawTotalDelta = clamp(resultBoost + cleanSheetBoost + contribBoost + ratingBoost, -7, 10);
    p.morale = clamp(p.morale + rawTotalDelta, 15, 100);

    // Accelerated youth growth when Academy / Emergency Call-Up prospects earn real senior minutes
    if ((p.isAcademy || p.isEmergencyCallUp) && !p.isGreyTrialist && p.age <= 21) {
      const isStandout = pr.rating >= 7.6 || pr.goals > 0 || pr.assists > 0;
      const isSolid = pr.rating >= 6.6;
      const caGain = p.ca < p.dynamicPa ? (isStandout ? Math.min(2, p.dynamicPa - p.ca) : isSolid ? 1 : 0) : 0;
      if (caGain > 0) {
        p.ca = clamp(p.ca + caGain, 35, p.dynamicPa);
        syncAttributesToCaGain(p, caGain);
      }
      p.sharpness = clamp(p.sharpness + 5, 55, 100);
      p.morale = clamp(p.morale + (isStandout ? 3 : 1), 25, 100);
      if (p.clubId === next.userClubId && (caGain > 0 || p.seasonStats.apps === 1)) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const dParts = next.currentDate.split('-').map(Number);
        const monthLabel =
          dParts.length >= 2
            ? `${months[(dParts[1] - 1 + 12) % 12]} ${dParts[0]}`
            : next.currentDate.slice(0, 7);
        const entry = {
          date: next.currentDate,
          monthLabel,
          caBefore: p.ca - caGain,
          caAfter: p.ca,
          deltaCa: caGain,
          highlightId:
            p.seasonStats.apps === 1
              ? `Debut senior bersama tim utama (Nilai ${pr.rating.toFixed(1)})${caGain > 0 ? ` — lompatan +${caGain} CA!` : '.'}`
              : `Pengalaman laga senior (Nilai ${pr.rating.toFixed(1)}) mempercepat perkembangan (+${caGain} CA).`,
          highlightEn:
            p.seasonStats.apps === 1
              ? `Senior first-team debut (Rating ${pr.rating.toFixed(1)})${caGain > 0 ? ` — accelerated +${caGain} CA boost!` : '.'}`
              : `Senior match experience (Rating ${pr.rating.toFixed(1)}) accelerated growth (+${caGain} CA).`,
          source: 'FAST_TRACK' as const,
        };
        p.monthlyProgressLog = [entry, ...(p.monthlyProgressLog ?? [])].slice(0, 12);
      }
    }
  });

  // Update rolling 5-match appearance window & gradual playing-time morale (exempting injured/suspended players)
  const participatingClubIds = new Set([matchRecord.homeClubId, matchRecord.awayClubId]);
  const clubMatchOutcome: Record<string, 'WIN' | 'DRAW' | 'LOSS'> = {
    [matchRecord.homeClubId]:
      matchRecord.homeGoals > matchRecord.awayGoals
        ? 'WIN'
        : matchRecord.homeGoals < matchRecord.awayGoals
        ? 'LOSS'
        : 'DRAW',
    [matchRecord.awayClubId]:
      matchRecord.awayGoals > matchRecord.homeGoals
        ? 'WIN'
        : matchRecord.awayGoals < matchRecord.homeGoals
        ? 'LOSS'
        : 'DRAW',
  };
  Object.values(next.players).forEach((p) => {
    if (!p.clubId || !participatingClubIds.has(p.clubId) || p.isAcademy) return;
    const unavailable = p.injuryDays > 0 || (p.suspendedMatches ?? 0) > 0 || Boolean(p.onInternationalDuty);
    if (unavailable) return;

    const played = participantIds.has(p.id);
    const prevWin = Array.isArray(p.recentAppearanceWindow) ? p.recentAppearanceWindow : [];
    const nextWin = [...prevWin, played ? 1 : 0].slice(-5);
    p.recentAppearanceWindow = nextWin;

    if (!played) {
      // Unused squadmates still get a mild dressing-room lift from a team win
      if (clubMatchOutcome[p.clubId] === 'WIN') {
        p.morale = clamp(p.morale + 2, 15, 100);
      }
      // Only drift playing-time morale gradually once at least 3 fit-available matches exist in the window
      if (nextWin.length >= 3) {
        const role: SquadRole = p.squadRole ?? 'SquadPlayer';
        const expectedPct = ROLE_EXPECTED_SHARE[role] ?? 25;
        const recentApps = nextWin.reduce((acc, v) => acc + (v > 0 ? 1 : 0), 0);
        const actualPct = Math.round((recentApps / nextWin.length) * 100);
        const deficit = expectedPct - actualPct;
        if (deficit >= 35) {
          p.morale = clamp(p.morale - 3, 15, 100);
        } else if (deficit >= 18) {
          p.morale = clamp(p.morale - 1, 15, 100);
        }
      }
    }
  });

  // Carry over tiered in-match injuries into squad medical state & Head Physio inbox
  syncMatchInjuriesAndFitnessToCareer(next, matchRecord, false);

  // Realistic Matchday Financial Settlement: Gate + Home Panpel Ops, Away Travel, Live TV Facility Fee & Win Bonus
  const userClub = next.clubs[next.userClubId];
  const oppClubId =
    matchRecord.homeClubId === next.userClubId ? matchRecord.awayClubId : matchRecord.homeClubId;
  const oppClub = next.clubs[oppClubId];
  const matchFinance = evaluateMatchBroadcastAndOps(matchRecord, userClub, oppClub, next);
  const bStats = ensureSeasonBroadcastStats(userClub, next.season);

  if (matchFinance.isHome && matchFinance.grossGateRevenue > 0) {
    userClub.finances.balance += matchFinance.grossGateRevenue - matchFinance.matchdayOpsCost;
    userClub.finances.ledger.unshift(
      {
        id: `led_ops_${matchRecord.id}`,
        date: matchRecord.date,
        category: 'MatchdayOps',
        descriptionId: `Biaya Panpel, sewa stadion, keamanan & pajak hiburan vs ${oppClub?.shortName ?? 'Lawan'}`,
        descriptionEn: `Home Panpel, stadium rental, security & entertainment tax vs ${oppClub?.shortName ?? 'Opponent'}`,
        amount: -matchFinance.matchdayOpsCost,
      },
      {
        id: `led_tick_${matchRecord.id}`,
        date: matchRecord.date,
        category: 'Ticket',
        descriptionId: `Tiket kandang bruto (${matchRecord.attendance.toLocaleString('id-ID')} penonton)`,
        descriptionEn: `Gross home ticket receipts (${matchRecord.attendance.toLocaleString('en-US')} attendance)`,
        amount: matchFinance.grossGateRevenue,
      },
    );
  } else if (!matchFinance.isHome && matchFinance.awayTravelCost > 0) {
    userClub.finances.balance -= matchFinance.awayTravelCost;
    userClub.finances.ledger.unshift({
      id: `led_trv_${matchRecord.id}`,
      date: matchRecord.date,
      category: 'Travel',
      descriptionId: `Biaya perjalanan, penerbangan & hotel tandang ke ${oppClub?.city ?? 'markas lawan'}`,
      descriptionEn: `Away travel, flights & hotel camp to ${oppClub?.city ?? 'opponent venue'}`,
      amount: -matchFinance.awayTravelCost,
    });
  }

  if (matchFinance.isLiveBroadcast && matchFinance.liveTvFacilityFee > 0) {
    userClub.finances.balance += matchFinance.liveTvFacilityFee;
    bStats.liveTvMatches += 1;
    bStats.liveTvRevenue += matchFinance.liveTvFacilityFee;
    userClub.finances.ledger.unshift({
      id: `led_tvlive_${matchRecord.id}`,
      date: matchRecord.date,
      category: 'Broadcast',
      descriptionId: `Fee Siaran Langsung TV (${matchFinance.broadcasterLabelId}) vs ${oppClub?.shortName ?? 'Lawan'}`,
      descriptionEn: `Live TV Facility Fee (${matchFinance.broadcasterLabelEn}) vs ${oppClub?.shortName ?? 'Opponent'}`,
      amount: matchFinance.liveTvFacilityFee,
    });
  }

  if (matchFinance.winBonusCost > 0) {
    userClub.finances.balance -= matchFinance.winBonusCost;
    userClub.finances.ledger.unshift({
      id: `led_wbon_${matchRecord.id}`,
      date: matchRecord.date,
      category: 'Bonus',
      descriptionId: `Bonus kemenangan skuad vs ${oppClub?.shortName ?? 'Lawan'}`,
      descriptionEn: `Squad win bonus vs ${oppClub?.shortName ?? 'Opponent'}`,
      amount: -matchFinance.winBonusCost,
    });
  }
  sanitizeClubFinances(userClub);
  userClub.finances.seasonBroadcastStats = bStats;

  // Board confidence & tactical familiarity adjustment
  const userIsHome = matchRecord.homeClubId === next.userClubId;
  const userWon = userIsHome ? matchRecord.homeGoals > matchRecord.awayGoals : matchRecord.awayGoals > matchRecord.homeGoals;
  const userLost = userIsHome ? matchRecord.homeGoals < matchRecord.awayGoals : matchRecord.awayGoals < matchRecord.homeGoals;
  const userStaffBonuses = computeClubStaffBonuses(
    next.userClubId,
    next.staff,
    next.managerProfile,
    userClub.tactics.activePhilosophyId,
  );
  const famGain = userStaffBonuses.assistantTacticalRating >= 78 ? 3 : 2;
  const userGf = userIsHome ? matchRecord.homeGoals : matchRecord.awayGoals;
  const userGa = userIsHome ? matchRecord.awayGoals : matchRecord.homeGoals;
  const matchOutcome: 'WIN' | 'DRAW' | 'LOSS' = userWon ? 'WIN' : userLost ? 'LOSS' : 'DRAW';
  const boardDelta = computeTargetRelativeMatchConfidenceDelta(userClub, next, matchOutcome, userGf - userGa);
  userClub.boardConfidence = clamp(userClub.boardConfidence + boardDelta, 15, 99);
  userClub.tactics.familiarity = clamp(userClub.tactics.familiarity + famGain, 45, 100);
  next.managerCareer = updateManagerCareerAfterLeagueMatch(next, userGf, userGa);

  const userTierComp = userFixture?.tier ?? userClub.tier;
  const userMotmRec = resolveAndApplyMatchMotm(next, matchRecord, userTierComp);

  next.matchRecords.unshift(matchRecord);
  recordMatchIntoRivalryHistory(next, matchRecord);
  const thLeague = recordMatchIntoTacticalHistory(next, matchRecord);
  next.tacticalHistory = thLeague.tacticalHistory;
  next.players = thLeague.updatedPlayers;
  if (thLeague.updatedClub) next.clubs[next.userClubId] = thLeague.updatedClub;
  next.inbox.unshift(buildKeyFindingsInboxMessage(next, matchRecord));

  // 2. Simulate all other fixtures of the same week across Indonesian tiers & track POTW
  const weekPerfsByTier: Record<LeagueTier, WeekPerformanceInput[]> = {
    LIGA_1: [],
    LIGA_2: [],
    LIGA_NUSANTARA: [],
  };
  matchRecord.playerRatings.forEach((pr) => {
    const isH = pr.clubId === matchRecord.homeClubId;
    const cs =
      (pr.position === 'GK' || pr.position === 'CB' || pr.position === 'LB' || pr.position === 'RB') &&
      (isH ? matchRecord.awayGoals === 0 : matchRecord.homeGoals === 0);
    weekPerfsByTier[userTierComp].push({
      playerId: pr.playerId,
      clubId: pr.clubId,
      rating: pr.rating,
      goals: pr.goals,
      assists: pr.assists,
      cleanSheet: cs,
      isMotm: Boolean(userMotmRec && userMotmRec.playerId === pr.playerId),
    });
  });

  const weekResults: Array<{ homeClubId: string; awayClubId: string; homeGoals: number; awayGoals: number }> = [];
  const weekFixToSim = next.fixtures.filter((f) => !f.played && f.week === playedWeek);
  const weekPlayersByClub = weekFixToSim.length > 0 ? indexPlayersByClub(next.players) : undefined;
  const weekLastMatchByClub = weekFixToSim.length > 0 ? buildLastPlayedMatchDateByClubMap(next, next.currentDate) : undefined;
  weekFixToSim.forEach((f) => {
    const hc = next.clubs[f.homeClubId];
    const ac = next.clubs[f.awayClubId];
    if (!hc || !ac) return;
    const res = quickSimMatch(f, hc, ac, next.players, weekPlayersByClub, weekLastMatchByClub ? {
      homeRestDays: getRestDaysFromLastMatchMap(weekLastMatchByClub, f.homeClubId, f.date || next.currentDate, 7),
      awayRestDays: getRestDaysFromLastMatchMap(weekLastMatchByClub, f.awayClubId, f.date || next.currentDate, 7),
    } : undefined);
    f.played = true;
    f.homeGoals = res.homeGoals;
    f.awayGoals = res.awayGoals;
    if (weekLastMatchByClub) recordPlayedMatchDate(weekLastMatchByClub, f.homeClubId, f.awayClubId, f.date || next.currentDate);
    applyQuickSimPhysicalEffects(next.players, res, f, {
      homeClubId: f.homeClubId,
      awayClubId: f.awayClubId,
      playersByClub: weekPlayersByClub,
    });
    applyQuickSimInjuryEffects(next.players, res, f, {
      date: f.date || next.currentDate,
      season: next.season,
      fixtureId: f.id,
      userClubId: next.userClubId,
      inbox: next.inbox,
    });
      weekResults.push({
        homeClubId: f.homeClubId,
        awayClubId: f.awayClubId,
        homeGoals: res.homeGoals,
        awayGoals: res.awayGoals,
      });
      updateStandingPair(next.standings, f.homeClubId, f.awayClubId, res.homeGoals, res.awayGoals);

      res.scorers.forEach((sc) => {
        const sp = next.players[sc.playerId];
        if (sp) sp.seasonStats.goals += 1;
        if (sc.assistId && next.players[sc.assistId]) {
          next.players[sc.assistId].seasonStats.assists += 1;
        }
      });
      res.participants.forEach((pt) => {
        const pp = next.players[pt.playerId];
        if (!pp) return;
        pp.seasonStats.apps += 1;
        pp.seasonStats.ratingSum = Number((pp.seasonStats.ratingSum + pt.rating).toFixed(2));
        pp.seasonStats.ratingCount += 1;
        if (pt.cleanSheet) pp.seasonStats.cleanSheets += 1;
      });

      const bgPerfs = recordBackgroundMatchForAwards(
        next,
        f.tier,
        playedWeek,
        next.currentDate,
        f.homeClubId,
        f.awayClubId,
        res.homeGoals,
        res.awayGoals,
        res.participants,
        res.scorers,
      );
      weekPerfsByTier[f.tier].push(...bgPerfs);
    });

  // Finalize Player of the Week (POTW) for every domestic league tier that played this week
  for (const tierKey of DOMESTIC_LEAGUE_IDS) {
    if (weekPerfsByTier[tierKey].length > 0) {
      finalizeWeeklyPotwForLeague(next, tierKey, playedWeek, next.currentDate, weekPerfsByTier[tierKey]);
    }
  }

  // 3. Simulate Asian Matchweek only in legacy Asian mode (outside FIFA break) + Dynamic Matchday News
  if (!next.isGlobalWorld && !next.fifaBreakActive) {
    simulateAsianMatchweek(next);
  }
  const newArticles = generateMatchdayDynamicNews(next, matchRecord);
  appendCappedNews(next, newArticles);

  // Personality-weighted post-match reaction for NON-PLAYING senior squadmates only
  // (playing squadmates already received their single consolidated calculation above)
  const userPlayedIds = new Set(
    (matchRecord.playerRatings ?? [])
      .filter((pr) => pr.clubId === next.userClubId)
      .map((pr) => pr.playerId),
  );
  for (const pl of Object.values(next.players)) {
    if (!pl || pl.clubId !== next.userClubId || pl.isAcademy || userPlayedIds.has(pl.id)) continue;
    const personality = derivePlayerPersonality(pl);
    let moraleShift = 0;
    if (userWon) {
      moraleShift = personality === 'Diva' ? -2 : personality === 'Driven' || personality === 'Temperamental' ? 2 : 1;
    } else if (userLost) {
      moraleShift =
        personality === 'Model Professional'
          ? -1
          : personality === 'Driven'
          ? -2
          : personality === 'Temperamental' || personality === 'Diva'
          ? -4
          : -2;
    } else if ((pl.squadRole === 'StarPlayer' || pl.squadRole === 'ImportantPlayer') && (pl.injuryDays ?? 0) === 0) {
      moraleShift = personality === 'Diva' ? -3 : personality === 'Temperamental' ? -2 : -1;
    }
    if (moraleShift !== 0) {
      pl.morale = clamp((pl.morale ?? 72) + moraleShift, 15, 99);
    }
  }
  // Note: clubDynamics is refreshed once at the end of advanceCalendarDay(next, true) to avoid duplicate calls.
  next.socialMedia = generateMatchSocialPosts(next, matchRecord);

  // Event-driven Inbox Media Story ONLY for major matches (big wins/losses, upsets, or derbies)
  const homeClubM = next.clubs[matchRecord.homeClubId];
  const awayClubM = next.clubs[matchRecord.awayClubId];
  const userClubM = next.clubs[next.userClubId];
  const oppIdPost =
    matchRecord.homeClubId === next.userClubId ? matchRecord.awayClubId : matchRecord.homeClubId;
  const oppClubM = next.clubs[oppIdPost];
  if (homeClubM && awayClubM && userClubM && oppClubM) {
    const isHomeUser = matchRecord.homeClubId === next.userClubId;
    const uG = isHomeUser ? matchRecord.homeGoals : matchRecord.awayGoals;
    const oG = isHomeUser ? matchRecord.awayGoals : matchRecord.homeGoals;
    const margin = uG - oG;
    const derby = isDerbyMatchup(homeClubM, awayClubM);
    const bigResult = Math.abs(margin) >= 3;
    const majorUpset = margin > 0 && oppClubM.reputation - userClubM.reputation >= 5;
    const shockLoss = margin < 0 && userClubM.reputation - oppClubM.reputation >= 6;

    if (derby || bigResult || majorUpset || shockLoss) {
      const scoreText = `${homeClubM.shortName} ${matchRecord.homeGoals}-${matchRecord.awayGoals} ${awayClubM.shortName}`;
      const headlineId = derby
        ? `Derby Membara: ${scoreText}`
        : majorUpset
        ? `Kejutan Besar! ${userClubM.name} Tumbangkan ${oppClubM.name} (${scoreText})`
        : margin >= 3
        ? `Pesta Gol ${userClubM.name}! Hajar ${oppClubM.name} (${scoreText})`
        : `Tekanan Meningkat: ${userClubM.name} Tumbang dari ${oppClubM.name} (${scoreText})`;
      const headlineEn = derby
        ? `Derby Clash: ${scoreText}`
        : majorUpset
        ? `Major Upset! ${userClubM.name} Stun ${oppClubM.name} (${scoreText})`
        : margin >= 3
        ? `Statement Win! ${userClubM.name} Thrash ${oppClubM.name} (${scoreText})`
        : `Pressure Mounts: ${userClubM.name} Fall to ${oppClubM.name} (${scoreText})`;
      const fanQuoteId =
        margin > 0
          ? `"Permainan luar biasa malam ini! Kalau konsisten seperti ini, ${userClubM.shortName} bisa bersaing memperebutkan gelar."`
          : margin === 0
          ? `"Derby yang penuh tensi dari menit pertama sampai akhir — satu poin yang wajib disyukuri."`
          : `"Hasil yang menyakitkan untuk suporter. Harus segera ada evaluasi taktik di ruang ganti!"`;
      const fanQuoteEn =
        margin > 0
          ? `"What a statement performance tonight! Keep playing with this intensity and ${userClubM.shortName} can challenge anyone."`
          : margin === 0
          ? `"Fierce derby intensity from start to finish — a hard-earned point."`
          : `"Painful result for the fans tonight. We need an immediate tactical response next match!"`;

      pushMediaStoryToInbox(next, {
        id: `media_match_${matchRecord.id}`,
        date: next.currentDate,
        titleId: headlineId,
        titleEn: headlineEn,
        bodyId: `${newArticles[0]?.summaryId ?? `Hasil akhir ${scoreText}.`}`,
        bodyEn: `${newArticles[0]?.summaryEn ?? `Full-time score ${scoreText}.`}`,
        relatedClubId: oppClubM.id,
        mediaStory: {
          storyType: derby ? 'HEADLINE' : margin > 0 ? 'FAN_REACTION' : 'HEADLINE',
          outlet: derby ? 'Sky Sports News' : 'Kompas Bola',
          sentiment: margin > 0 ? 'POSITIVE' : margin < 0 ? 'CRITICAL' : 'NEUTRAL',
          fanQuoteId,
          fanQuoteEn,
        },
      });
    }
  }

  evaluatePromisesLifecycle30(next, participantIds, {
    userWonMatch: userWon,
    skipDynamicsRefresh: true,
  });
  evaluateActiveClausesAndLoansAfterMatch(next);
  if (next.staffDelegation?.pressConference === 'STAFF') {
    next.activePressConference = undefined;
    next.inbox.unshift({
      id: `msg_press_auto_post_${matchRecord.id}`,
      date: next.currentDate,
      read: false,
      category: 'Press',
      titleId: 'Asisten Manajer Menangani Konferensi Pers Pasca-Laga',
      titleEn: 'Assistant Manager Handled Post-Match Press Conference',
      bodyId: 'Sesuai delegasi staf Anda, Asisten Manajer memberikan pernyataan profesional kepada media sehingga stabilitas moral skuad terjaga.',
      bodyEn: 'Per your staff delegation settings, your Assistant Manager handled the post-match media duties calmly and kept squad morale steady.',
    });
  } else {
    next.activePressConference = generatePressConference(
      next,
      'POST_MATCH',
      oppIdPost,
      undefined,
      matchRecord,
    );
  }
  next.currentWeek = Math.max(next.currentWeek, playedWeek + 1);

  // Advance 1 calendar day after matchday (preserving realistic day-by-day calendar!)
  const afterDay = advanceCalendarDay(next, true);
  // If that was the final match of the season, immediately finalize End-of-Season Domestic & Global Awards into Inbox
  if (isSeasonComplete(afterDay)) {
    return prepareEndOfSeasonGala(afterDay).finalizedCareer;
  }
  return afterDay;
}

export interface ClubMedicalContext {
  clubId: string;
  headPhysioSkill: number;
  fitnessCoachSkill: number;
  trainFacilityLvl: number;
  medFacilityLvl: number;
  sportsScienceLvl: number;
  rehabAccelPct: number;
  rehabInterval: number;
  staffFitBonus: number;
  facilityFitBonus: number;
  baseRestDayGain: number;
}

/**
 * Precomputes medical, rehab, and recovery parameters for all clubs in a single O(C + S) pass.
 * Reuses the exact same 10%..25% rehab acceleration weighting as computeMedicalRehabAccelerationPct().
 */
export function buildClubMedicalContextMap(
  clubs: CareerState['clubs'],
  staffRecord: CareerState['staff'],
): Map<string, ClubMedicalContext> {
  const headPhysioByClub = new Map<string, number>();
  const fitnessCoachByClub = new Map<string, number>();

  for (const s of Object.values(staffRecord ?? {})) {
    if (!s || !s.clubId) continue;
    if (s.role === 'HeadPhysio') {
      const skill = clamp(s.attributes?.physio ?? 9, 1, 20);
      if (skill > (headPhysioByClub.get(s.clubId) ?? 0)) {
        headPhysioByClub.set(s.clubId, skill);
      }
    } else if (s.role === 'FitnessCoach') {
      const skill = clamp(s.attributes?.fitness ?? 9, 1, 20);
      if (skill > (fitnessCoachByClub.get(s.clubId) ?? 0)) {
        fitnessCoachByClub.set(s.clubId, skill);
      }
    }
  }

  const map = new Map<string, ClubMedicalContext>();
  for (const club of Object.values(clubs ?? {})) {
    if (!club || !club.id) continue;
    const headPhysioSkill = headPhysioByClub.get(club.id) ?? 9;
    const fitnessCoachSkill = fitnessCoachByClub.get(club.id) ?? 9;
    const trainFacilityLvl = club.finances?.trainingFacilityLevel ?? 10;
    const sportsScienceLvl =
      (club as Club & { facilities?: { sportsScienceLevel?: number } }).facilities
        ?.sportsScienceLevel ?? 1;
    const medFacilityLvl =
      club.finances?.medicalFacilityLevel ?? Math.max(4, trainFacilityLvl - 1);

    const normalizedRehab = clamp(
      (headPhysioSkill / 20) * 0.55 +
        (fitnessCoachSkill / 20) * 0.2 +
        ((medFacilityLvl + Math.min(3, sportsScienceLvl - 1)) / 20) * 0.25,
      0,
      1,
    );
    const rehabAccelPct = Math.round(10 + normalizedRehab * 15); // 10..25%
    const rehabInterval = Math.max(4, Math.round(100 / Math.max(10, rehabAccelPct)));
    const staffFitBonus = clamp(
      Math.round((fitnessCoachSkill - 6) / 6) + (sportsScienceLvl >= 4 ? 1 : 0),
      0,
      3,
    );
    const facilityFitBonus = trainFacilityLvl >= 14 ? 2 : trainFacilityLvl >= 8 ? 1 : 0;
    const baseRestDayGain = clamp(9 + Math.round((staffFitBonus + facilityFitBonus) * 0.6), 9, 12);

    map.set(club.id, {
      clubId: club.id,
      headPhysioSkill,
      fitnessCoachSkill,
      trainFacilityLvl,
      medFacilityLvl,
      sportsScienceLvl,
      rehabAccelPct,
      rehabInterval,
      staffFitBonus,
      facilityFitBonus,
      baseRestDayGain,
    });
  }
  return map;
}

/**
 * Computes daily fitness recovery gain for an AI player factoring in club facilities/staff,
 * age, naturalFitness, rest days since last match, and post-match cooldown state.
 */
export function computeAIDailyFitnessRecovery(
  player: Player,
  ctx?: ClubMedicalContext,
  options?: { fromPostMatch?: boolean; restDaysSinceLastMatch?: number },
): number {
  const curFitness = clamp(Number.isFinite(player.fitness) ? player.fitness : 85, 0, 100);
  if (curFitness >= 100) return 0;

  const fromPostMatch = Boolean(options?.fromPostMatch);
  const restDays = options?.restDaysSinceLastMatch ?? 5;
  const staffFitBonus = ctx?.staffFitBonus ?? 1;
  const baseGain = fromPostMatch
    ? 4 + (staffFitBonus >= 2 ? 1 : 0) + (staffFitBonus >= 3 ? 1 : 0)
    : (ctx?.baseRestDayGain ?? 10);

  const naturalFitness =
    (player as Player & { naturalFitness?: number }).naturalFitness ??
    player.attributes?.stamina ??
    12;
  const age = Number.isFinite(player.age) ? player.age : 25;

  let gain = baseGain;
  if (!fromPostMatch) {
    if (age >= 33) gain -= 1;
    else if (age <= 23 && curFitness < 80) gain += 1;

    if (restDays <= 2) gain -= 1;
    if (naturalFitness <= 7) gain -= 1;
  }

  if (naturalFitness >= 16) {
    gain = Math.round(gain * 1.15);
  }

  const maxGain = fromPostMatch ? 6 : 12;
  const minGain = fromPostMatch ? 4 : 6;
  const bounded = clamp(gain, minGain, maxGain);
  return Math.min(bounded, Math.max(0, 100 - curFitness));
}

/**
 * Computes weekly Monday conditioning fitness & sharpness deltas for an AI player
 * factoring in club tactical/training intensity, fixture count, age, and staff quality.
 */
export function computeAIWeeklyConditioningDelta(
  player: Player,
  club: Club,
  ctx?: ClubMedicalContext,
  matchesThisWeek = 1,
): { fitnessDelta: number; sharpnessDelta: number } {
  const age = Number.isFinite(player.age) ? player.age : 25;
  const curFitness = clamp(Number.isFinite(player.fitness) ? player.fitness : 85, 0, 100);
  const pressing = club?.tactics?.teamInstructions?.pressing ?? 'Standard';
  const tempo = club?.tactics?.teamInstructions?.tempo ?? 'Standard';
  const teamTraining = club?.teamTraining;

  let load = 0;
  if (teamTraining === 'Physical Conditioning') load += 2;
  else if (teamTraining === 'Recovery & Rest') load -= 2;
  else {
    if (pressing === 'Urgent') load += 1;
    if (tempo === 'Much Higher') load += 1;
  }

  if (matchesThisWeek >= 2) load += 2;
  else if (matchesThisWeek === 0) load -= 1;

  if (age >= 33 && load > 0) load += 1;
  if ((ctx?.fitnessCoachSkill ?? 9) >= 15 && load > 1) load -= 1;
  if (curFitness < 68 && load > 0) load -= 1;

  const fitnessDelta = clamp(-load, -4, 3);
  const sharpnessDelta = matchesThisWeek >= 2 ? 2 : matchesThisWeek === 1 ? 1 : -1;
  return { fitnessDelta, sharpnessDelta };
}

// Step forward exactly 1 calendar day (FM PC realistic Year-Month-Day loop)
export function advanceCalendarDay(career: CareerState, fromPostMatch = false): CareerState {
  const next: CareerState = fastCloneCareer(career);
  const prevDate =
    typeof next.currentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(next.currentDate)
      ? next.currentDate
      : '2026-07-01';
  const newDate = addDaysISO(prevDate, 1);
  next.currentDate = newDate;

  // Null-safe hydration for legacy IndexedDB saves so daily tick never throws on missing containers
  if (!Array.isArray(next.inbox)) next.inbox = [];
  if (!Array.isArray(next.fixtures)) next.fixtures = [];
  if (!Array.isArray(next.shortlistIds)) next.shortlistIds = [];
  if (!Array.isArray(next.transferFeed)) next.transferFeed = [];
  if (!Array.isArray(next.incomingOffers)) next.incomingOffers = [];
  if (!Array.isArray(next.activeLoans)) next.activeLoans = [];
  if (!next.standings) next.standings = {};
  if (!next.staff) next.staff = {};
  if (!next.clubs) next.clubs = {};
  if (!next.players) next.players = {};

  const dObj = parseISODate(newDate);
  const dayOfWeek = dObj.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const dayOfMonth = dObj.getUTCDate();

  // Keep activeLoans idempotent & free of duplicate player entries on every daily tick
  if (next.activeLoans.length > 0) {
    next.activeLoans = deduplicateActiveLoans(next.activeLoans, next.players);
  }

  const safeRunStep = (label: string, fn: () => void) => {
    try {
      fn();
    } catch (err) {
      console.error(`[advanceCalendarDay:${label}]`, err);
    }
  };

  // 1. Transfer window & Transfer Deadline Day status
  const prevWindow = Boolean(next.transferWindowOpen);
  next.transferWindowOpen = isTransferWindowDate(newDate);
  if (isDeadlineDayDate(newDate)) {
    next.deadlineDayActive = true;
    next.deadlineDayHour = 10;
    next.deadlineDayOffers = generateDeadlineDayPanicOffers(next, 10);
    const dlNews: NewsArticle = {
      id: `news_dl_${newDate}`,
      date: newDate,
      category: 'TRANSFER_RUMOR',
      titleId: 'TRANSFER DEADLINE DAY! Bursa Ditutup Pukul 23:00 WIB Malam Ini',
      titleEn: 'TRANSFER DEADLINE DAY! Market Closes Tonight at 23:00 WIB',
      summaryId:
        'Klub-klub Liga 1 hingga 8 Liga Asia berlomba menuntaskan kesepakatan menit akhir. Pantau tawaran panik agen dan konsol Deadline Day jam per jam!',
      summaryEn:
        'Liga 1 and Asian clubs race to finalize late deals. Monitor last-minute agent panic offers and the hourly Deadline Day console!',
      relatedClubIds: [next.userClubId],
      relatedPlayerIds: [],
      importance: 'major',
    };
    appendCappedNews(next, [dlNews]);
  } else {
    next.deadlineDayActive = false;
    next.deadlineDayOffers = [];
  }
  if (prevWindow && !next.transferWindowOpen) {
    // Release per-window transfer locks now that this window has closed
    for (const pl of Object.values(next.players)) {
      if (pl.transferLockedUntilWindowEnd) {
        pl.transferLockedUntilWindowEnd = false;
      }
    }
    // Auto-lock compliant 25-man squads respecting league foreign player quotas (O(N) single-pass index)
    const playersByClubClose = indexPlayersByClub(next.players);
    for (const club of Object.values(next.clubs)) {
      if (!club) continue;
      const clubPlayers = playersByClubClose.get(club.id) ?? [];
      const seniorOver21Ids = new Set(
        clubPlayers.filter((p) => p && !p.isAcademy && p.age > 21).map((p) => p.id),
      );
      const existingReg = Array.isArray(club.registeredPlayerIds)
        ? club.registeredPlayerIds.filter((id) => seniorOver21Ids.has(id))
        : [];
      const maxForeign = getLeagueForeignQuota(club);
      const foreignCount = existingReg.filter((id) => next.players[id]?.isForeign).length;
      const isValid =
        existingReg.length > 0 &&
        existingReg.length <= MAX_SQUAD_REGISTRATION &&
        foreignCount <= maxForeign;
      if (!club.registeredPlayerIds || !isValid) {
        club.registeredPlayerIds = buildDefaultRegisteredIds(club, next.players, clubPlayers);
      }
    }
    const userReg = getSquadRegistrationStatus(next, next.userClubId);
    next.inbox.unshift({
      id: `msg_win_close_${newDate}`,
      date: newDate,
      read: false,
      category: 'Transfer',
      titleId: 'Bursa Transfer Ditutup · Daftar Skuad 25 Pemain Dikunci',
      titleEn: 'Transfer Window Closed · 25-Man Squad Registration Locked',
      bodyId: `Pendaftaran skuad liga telah dikunci (${userReg.registeredCount}/${userReg.maxSquad} pemain terdaftar · ${userReg.foreignRegisteredCount}/${userReg.maxForeign} kuota asing · ${userReg.u21ExemptCount} U-21 bebas kuota).`,
      bodyEn: `League squad registration is now locked (${userReg.registeredCount}/${userReg.maxSquad} registered · ${userReg.foreignRegisteredCount}/${userReg.maxForeign} foreign quota · ${userReg.u21ExemptCount} U-21 exempt).`,
    });
  }

  // 2. FIFA Matchday International Break Handling
  const prevFifa = Boolean(next.fifaBreakActive);
  const fifaBreak = getFifaBreakForDate(newDate);
  next.fifaBreakActive = Boolean(fifaBreak);

  if (fifaBreak && !prevFifa) {
    // Call up top international stars across Indonesia & Asia
    const calledUserNames: string[] = [];
    Object.values(next.players).forEach((p) => {
      if (p.isAcademy || p.injuryDays > 0) return;
      const isUserNat = p.clubId === next.userClubId && !p.isForeign && p.ca >= 64;
      const isTopAsianOrForeign = p.ca >= 72 && Math.random() < 0.45;
      if ((isUserNat && Math.random() < 0.72) || isTopAsianOrForeign) {
        p.onInternationalDuty = true;
        if (p.clubId === next.userClubId) calledUserNames.push(p.name);
      }
    });
    const breakStartLabel = `${String(fifaBreak.startDay).padStart(2, '0')}/${String(fifaBreak.month).padStart(2, '0')}`;
    const breakEndLabel = `${String(fifaBreak.endDay).padStart(2, '0')}/${String(fifaBreak.month).padStart(2, '0')}`;
    const fifaArticle: NewsArticle = {
      id: `news_fifa_${newDate}`,
      date: newDate,
      category: 'FIFA_BREAK',
      titleId: `${fifaBreak.labelId}: Pemain Dipanggil Memperkuat Timnas`,
      titleEn: `${fifaBreak.labelEn}: Stars Called Up for National Duty`,
      summaryId:
        calledUserNames.length > 0
          ? `${calledUserNames.slice(0, 4).join(', ')} resmi memenuhi panggilan Timnas Indonesia selama jeda FIFA Matchday (${breakStartLabel} s/d ${breakEndLabel}).`
          : `Kalender kompetisi diliburkan sementara untuk agenda FIFA Matchday (${breakStartLabel} s/d ${breakEndLabel}).`,
      summaryEn:
        calledUserNames.length > 0
          ? `${calledUserNames.slice(0, 4).join(', ')} have joined international camp for the FIFA Matchday break (${breakStartLabel} to ${breakEndLabel}).`
          : `Domestic league play pauses for the official FIFA Matchday window (${breakStartLabel} to ${breakEndLabel}).`,
      relatedClubIds: [next.userClubId],
      relatedPlayerIds: [],
      importance: 'major',
    };
    appendCappedNews(next, [fifaArticle]);
    next.inbox.unshift({
      id: `msg_fifa_${newDate}`,
      date: newDate,
      read: false,
      category: 'FIFA',
      titleId: `Jeda Internasional: ${fifaBreak.labelId}`,
      titleEn: `International Break: ${fifaBreak.labelEn}`,
      bodyId:
        calledUserNames.length > 0
          ? `${calledUserNames.length} pemain Anda (${calledUserNames.join(', ')}) berangkat ke pemusatan latihan Timnas hingga ${breakEndLabel}.`
          : `Agenda FIFA Matchday berlangsung hingga ${breakEndLabel}. Manfaatkan jeda ini untuk pemulihan fisik dan scouting.`,
      bodyEn:
        calledUserNames.length > 0
          ? `${calledUserNames.length} of your players (${calledUserNames.join(', ')}) have joined national team camp until ${breakEndLabel}.`
          : `The FIFA Matchday window runs until ${breakEndLabel}. Use this break for recovery and scouting.`,
    });
  } else if (!fifaBreak && prevFifa) {
    // Return players from international duty with caps & sharpness!
    Object.values(next.players).forEach((p) => {
      if (p.onInternationalDuty) {
        p.onInternationalDuty = false;
        p.internationalCaps = (p.internationalCaps ?? 0) + 1;
        p.sharpness = clamp(p.sharpness + 5, 50, 100);
        p.morale = clamp(p.morale + 3, 25, 100);
      }
    });
  }

  // 3. Daily Injury Recovery (10-25% Medical Staff Acceleration) & +10-15% Between-Match Fitness Rebound
  const userClub = next.clubs[next.userClubId];
  if (!userClub) {
    next.savedAt = new Date().toISOString();
    return next;
  }
  if (!userClub.finances) {
    userClub.finances = {
      balance: 0,
      transferBudget: 0,
      wageBudgetWeekly: 0,
      ticketPrice: 100_000,
      trainingFacilityLevel: 10,
      academyLevel: 10,
      medicalFacilityLevel: 9,
      transferRevenuePct: 75,
      stadiumCapacity: 20_000,
      ledger: [],
      sponsors: [],
    };
  }
  if (!Array.isArray(userClub.finances.ledger)) {
    userClub.finances.ledger = [];
  }
  const userStaffBonuses = computeClubStaffBonuses(
    next.userClubId,
    next.staff,
    next.managerProfile,
    userClub.tactics?.activePhilosophyId,
  );
  const userRehabAccelPct = computeMedicalRehabAccelerationPct(userClub, next.staff);
  const userRehabInterval = Math.max(4, Math.round(100 / Math.max(10, userRehabAccelPct)));
  const daySerial = Math.floor(dObj.getTime() / 86_400_000);
  const trainFacilityLvl = userClub.finances?.trainingFacilityLevel ?? 10;
  const sportsScienceLvl =
    (userClub as Club & { facilities?: { sportsScienceLevel?: number } }).facilities?.sportsScienceLevel ?? 1;
  const staffFitBonus = clamp(
    Math.round((userStaffBonuses.fitnessRecoveryBonus ?? 4) / 3) + (sportsScienceLvl >= 4 ? 1 : 0),
    0,
    3,
  );
  const facilityFitBonus = trainFacilityLvl >= 14 ? 2 : trainFacilityLvl >= 8 ? 1 : 0;
  // Realistic rest day recovers +9% to +12% (post-match +4% to +6%) so 3-4 day rest reaches match sharpness
  const userRestDayGain = clamp(9 + Math.round((staffFitBonus + facilityFitBonus) * 0.6), 9, 12);

  const userCaptainProfile = getCaptainLeadershipProfile(userClub, next.players);

  const userHeadPhysioDaily = Object.values(next.staff ?? {}).find(
    (s) => s.clubId === next.userClubId && s.role === 'HeadPhysio',
  );
  const userFitnessCoachDaily = Object.values(next.staff ?? {}).find(
    (s) => s.clubId === next.userClubId && s.role === 'FitnessCoach',
  );
  const dailyRestDaysSinceMatch = getDaysSinceClubLastMatch(next, userClub.id);
  const dailyMedFacLvl =
    userClub.finances?.medicalFacilityLevel ?? Math.max(4, trainFacilityLvl - 1);
  const isHeavyTeamSchedule = userClub.teamTraining === 'Physical Conditioning';
  const isLightTeamSchedule = userClub.teamTraining === 'Recovery & Rest';
  let activeDailyUserInjuredCount = Object.values(next.players).filter(
    (pl) => pl && pl.clubId === next.userClubId && !pl.isAcademy && (pl.injuryDays ?? 0) > 0,
  ).length;
  // Precompute AI club medical/recovery contexts & cross-competition last-match dates ONCE per day in O(C + S + F)
  const aiClubMedCtxMap = buildClubMedicalContextMap(next.clubs, next.staff);
  const lastMatchDateByClub = buildLastPlayedMatchDateByClubMap(next, newDate);

  Object.values(next.players).forEach((p) => {
    if (!p) return;
    const isUser = p.clubId === next.userClubId;
    const curInjuryDays = Number.isFinite(p.injuryDays) ? p.injuryDays : 0;
    const curFitness = Number.isFinite(p.fitness) ? p.fitness : 85;
    const curSharpness = Number.isFinite(p.sharpness) ? p.sharpness : 75;
    const curMorale = Number.isFinite(p.morale) ? p.morale : 70;
    p.injuryDays = curInjuryDays;
    p.injured = curInjuryDays > 0;
    p.fitness = curFitness;
    p.sharpness = curSharpness;
    p.morale = curMorale;

    if ((p.concussionProtocolDays ?? 0) > 0) {
      p.concussionProtocolDays = Math.max(0, (p.concussionProtocolDays ?? 0) - 1);
    }
    const naturalFitness =
      (p as Player & { naturalFitness?: number }).naturalFitness ?? p.attributes?.stamina ?? 12;
    let recoveredToday = false;
    if (p.injuryDays > 0) {
      let healTick = 1;
      if (isUser) {
        if (daySerial % userRehabInterval === 0) healTick += 1;
        if (p.treatmentMode === 'Specialist' && daySerial % 5 === 0) healTick += 1;
      } else {
        const aiCtx = p.clubId ? aiClubMedCtxMap.get(p.clubId) : undefined;
        const aiRehabInterval = aiCtx?.rehabInterval ?? 8;
        if (daySerial % aiRehabInterval === 0) healTick += 1;
      }
      p.injuryDays = Math.max(0, p.injuryDays - healTick);
      p.injured = p.injuryDays > 0;
      if (p.injuryDays === 0) {
        recoveredToday = true;
        // Severe long-term injuries (45+ days) enter a rehab window
        if ((p.injuryInitialDays ?? 0) >= 45) {
          p.severeRehabRemainingDays = Math.max(p.severeRehabRemainingDays ?? 0, 45);
        }
        p.treatmentMode = 'Standard';
        p.injuryTier = undefined;
        p.injuryInitialDays = undefined;
        // Gradual return from injury: 78–85% condition & reduced match sharpness (needs 1-2 sub apps to hit 100%)
        p.fitness = clamp(Math.round(78 + (naturalFitness / 20) * 7), 78, 85);
        p.sharpness = Math.min(p.sharpness, 66);
      } else {
        // While still injured, condition stays in rehab range (never magically 100%)
        p.fitness = Math.min(p.fitness, 76);
        p.sharpness = Math.max(40, p.sharpness - 1);
      }
    } else if ((p.severeRehabRemainingDays ?? 0) > 0) {
      p.severeRehabRemainingDays = Math.max(0, (p.severeRehabRemainingDays ?? 0) - 1);
    }

    if (p.injuryDays <= 0 && !recoveredToday) {
      // Realistic daily heavy-training & low-condition (< 72%) injury check (not on rest days or post-match cooldown)
      const isResting = (p.restDaysRemaining ?? 0) > 0 || p.individualIntensity === 'Rest';
      const isDoubleLoad = p.individualIntensity === 'Double';
      const preRecoveryCondition = p.fitness;
      // On Mondays, runMondayWeeklyCycle performs the single weekly training-plan injury evaluation
      // so no player gets evaluated twice for training exposure on the same calendar day.
      if (
        isUser &&
        !fromPostMatch &&
        dayOfWeek !== 1 &&
        !p.isAcademy &&
        !isResting &&
        activeDailyUserInjuredCount < 3 &&
        (preRecoveryCondition < 72 || isDoubleLoad || isHeavyTeamSchedule)
      ) {
        const isLightHighFit =
          (isLightTeamSchedule || p.individualIntensity === 'Half') && preRecoveryCondition > 85;
        const dailyRisk = computeMultiFactorInjuryMultiplier({
          player: p,
          conditionPct: preRecoveryCondition,
          pressing: userClub.tactics?.teamInstructions?.pressing ?? 'Standard',
          tempo: userClub.tactics?.teamInstructions?.tempo ?? 'Standard',
          restDaysSinceLastMatch: dailyRestDaysSinceMatch,
          sportsScienceLevel: sportsScienceLvl,
          medicalFacilityLevel: dailyMedFacLvl,
          headPhysioSkill: userHeadPhysioDaily?.attributes?.physio ?? 10,
          fitnessCoachSkill: userFitnessCoachDaily?.attributes?.fitness ?? 10,
        });
        const lowCondBase = preRecoveryCondition < 60 ? 0.014 : preRecoveryCondition < 72 ? 0.0065 : 0.0018;
        const loadBonus = (isDoubleLoad ? 0.0045 : 0) + (isHeavyTeamSchedule ? 0.0022 : 0);
        const dailyTrainChance = clamp((lowCondBase + loadBonus) * dailyRisk.multiplier, 0.001, 0.032);
        if (Math.random() < dailyTrainChance) {
          activeDailyUserInjuredCount += 1;
          const rolled = rollTieredInjury('TRAINING', false, { isLightTrainingHighFit: isLightHighFit });
          const rolledMeta = classifyInjuryTierFromDays(rolled.days, rolled.tier);
          p.injuryDays = rolled.days;
          p.injured = true;
          p.injuryInitialDays = rolled.days;
          p.injuryTier = rolled.tier;
          p.recentInjuryNameId = rolled.labelId;
          p.recentInjuryNameEn = rolled.labelEn;
          p.fitness = Math.min(p.fitness ?? 78, 72);
          recordPlayerInjuryEvent(
            p,
            newDate,
            next.season,
            rolled.labelId,
            rolled.labelEn,
            rolled.days,
            rolled.tier === 'MINOR_KNOCK' ? 'KNOCK' : 'SEVERE',
          );
          next.inbox.unshift({
            id: `msg_inj_daily_${p.id}_${newDate}`,
            date: newDate,
            read: false,
            category: 'Staff',
            titleId: `Cedera Latihan: ${p.name} (${rolled.days} Hari)`,
            titleEn: `Training Injury: ${p.name} (${rolled.days} Days)`,
            bodyId: `${p.name} mengalami ${rolled.labelId.toLowerCase()} (${rolledMeta.labelId}) saat sesi latihan intensif dan diperkirakan absen ${rolled.days} hari.`,
            bodyEn: `${p.name} suffered a ${rolled.labelEn.toLowerCase()} (${rolledMeta.labelEn}) during training and is expected out for ${rolled.days} days.`,
          });
        }
      }
    }

    if (p.injuryDays <= 0 && !recoveredToday) {
      let dailyFitGain: number;
      if (isUser) {
        dailyFitGain = fromPostMatch
          ? 4 + (staffFitBonus >= 2 ? 1 : 0) + (staffFitBonus >= 3 ? 1 : 0)
          : userRestDayGain;
        if (!fromPostMatch) {
          if ((p.restDaysRemaining ?? 0) > 0) {
            p.restDaysRemaining = Math.max(0, (p.restDaysRemaining ?? 0) - 1);
            dailyFitGain += 3;
          }
          if (p.individualIntensity === 'Rest') dailyFitGain += 2;
          else if (p.individualIntensity === 'Half') dailyFitGain += 1;
          else if (p.individualIntensity === 'Double') dailyFitGain = Math.max(4, dailyFitGain - 2);
        }
        // High Natural Fitness, Professionalism & Determination (15+) accelerates physical recovery
        const personality = (p as Player & { personality?: string }).personality ?? 'Balanced';
        const profScore = getPlayerProfessionalism(p);
        const detScore = p.attributes?.determination ?? 10;
        if ((profScore + detScore) / 2 >= 15 || naturalFitness >= 16 || /professional|model|driven/i.test(personality)) {
          dailyFitGain = Math.round(dailyFitGain * 1.15);
        }
      } else {
        const aiCtx = p.clubId ? aiClubMedCtxMap.get(p.clubId) : undefined;
        const lastDate = p.clubId ? lastMatchDateByClub.get(p.clubId) : undefined;
        const aiRestDays = lastDate
          ? Math.max(0, Math.floor((dObj.getTime() - new Date(lastDate).getTime()) / 86_400_000))
          : 5;
        dailyFitGain = computeAIDailyFitnessRecovery(p, aiCtx, {
          fromPostMatch,
          restDaysSinceLastMatch: aiRestDays,
        });
      }
      p.fitness = clamp(p.fitness + dailyFitGain, 45, 100);
    }

    // High-leadership Captain (15+) & Teamwork gently lift unsettled dressing-room morale during daily recovery
    if (isUser && !p.isAcademy && p.morale < 68 && userCaptainProfile.dailyMoraleRecoveryBonus > 0) {
      if (daySerial % 2 === 0) {
        p.morale = clamp(p.morale + userCaptainProfile.dailyMoraleRecoveryBonus, 20, 74);
      }
    }
  });

  // 4. Daily Scouting Assignment Progression (Individual + Regional)
  if (next.scoutAssignments && next.scoutAssignments.length > 0) {
    const remaining = [];
    for (const sa of next.scoutAssignments) {
      const updatedDays = sa.daysRemaining - 1;
      const targetPlayer = next.players[sa.playerId];
      if (!targetPlayer) continue;
      if (updatedDays <= 0) {
        if (!next.scoutingKnowledge) next.scoutingKnowledge = {};
        next.scoutingKnowledge[sa.playerId] = Math.max(next.scoutingKnowledge[sa.playerId] ?? 0, sa.targetKnowledge);
        const scoutView = getPlayerScoutView(targetPlayer, next);
        const wkTagId = scoutView.isWonderkidRevealed ? ' ★ WONDERKID TERKONFIRMASI!' : '';
        const wkTagEn = scoutView.isWonderkidRevealed ? ' ★ WONDERKID CONFIRMED!' : '';
        next.inbox.unshift({
          id: `msg_scout_done_${sa.playerId}_${newDate}`,
          date: newDate,
          read: false,
          category: 'Scout',
          titleId:
            sa.focusType === 'POTENTIAL'
              ? `Laporan Potensi Selesai: ${targetPlayer.name}${scoutView.isWonderkidRevealed ? ' ★' : ''}`
              : `Laporan Scout Selesai: ${targetPlayer.name}`,
          titleEn:
            sa.focusType === 'POTENTIAL'
              ? `Potential Report Complete: ${targetPlayer.name}${scoutView.isWonderkidRevealed ? ' ★' : ''}`
              : `Scout Report Complete: ${targetPlayer.name}`,
          bodyId: `Tim pemandu bakat (Judging Potensi ${scoutView.scoutJudgingRating}/20) telah menyelesaikan laporan ${targetPlayer.name} (${targetPlayer.position}, ${targetPlayer.age} th). CA: ${scoutView.caText} • Estimasi Potensi: ${scoutView.paText}.${wkTagId}`,
          bodyEn: `Your scouting team (Judging Potential ${scoutView.scoutJudgingRating}/20) completed the report on ${targetPlayer.name} (${targetPlayer.position}, age ${targetPlayer.age}). CA: ${scoutView.caText} • Projected PA: ${scoutView.paText}.${wkTagEn}`,
        });
      } else {
        if (!next.scoutingKnowledge) next.scoutingKnowledge = {};
        const stepGain = Math.round((sa.targetKnowledge - (next.scoutingKnowledge[sa.playerId] ?? 20)) / (updatedDays + 1));
        const inProgressCap = sa.focusType === 'POTENTIAL' ? 54 : 58;
        next.scoutingKnowledge[sa.playerId] = Math.min(
          inProgressCap,
          (next.scoutingKnowledge[sa.playerId] ?? 20) + Math.max(4, stepGain),
        );
        remaining.push({ ...sa, daysRemaining: updatedDays });
      }
    }
    next.scoutAssignments = remaining;
  }

  if (next.regionalScoutAssignments && next.regionalScoutAssignments.length > 0) {
    const remainingRegional = [];
    const regKnowledge =
      next.regionalKnowledge ??
      (next.regionalKnowledge = buildInitialRegionalKnowledge(next.clubs[next.userClubId]));
    if (!next.scoutingKnowledge) next.scoutingKnowledge = {};

    for (const ra of next.regionalScoutAssignments) {
      const updatedDays = ra.daysRemaining - 1;
      if (updatedDays <= 0) {
        const curKnow = regKnowledge[ra.regionKey] ?? 20;
        const newKnow = clamp(curKnow + ra.knowledgeGain, 0, 100);
        regKnowledge[ra.regionKey] = newKnow;
        // Boost scouting knowledge on top regional targets
        const regionPlayers = Object.values(next.players)
          .filter((p) => p.clubId !== next.userClubId && !p.isAcademy && getPlayerRegionKey(p, next.clubs) === ra.regionKey)
          .sort((a, b) => b.dynamicPa - a.dynamicPa)
          .slice(0, 8);
        regionPlayers.forEach((rp) => {
          next.scoutingKnowledge![rp.id] = Math.min(100, (next.scoutingKnowledge![rp.id] ?? 25) + 32);
        });
        const meta = SCOUT_REGIONS_META.find((m) => m.key === ra.regionKey);
        next.inbox.unshift({
          id: `msg_rscout_${ra.id}_${newDate}`,
          date: newDate,
          read: false,
          category: 'Scout',
          titleId: `Misi Scout Regional Selesai: ${meta?.labelId ?? ra.regionKey}`,
          titleEn: `Regional Scout Mission Complete: ${meta?.labelEn ?? ra.regionKey}`,
          bodyId: `${ra.scoutName} menyelesaikan ekspedisi di ${meta?.labelId ?? ra.regionKey}. Pengetahuan wilayah meningkat menjadi ${newKnow}% dan ${regionPlayers.length} laporan prospek utama telah diperbarui.`,
          bodyEn: `${ra.scoutName} completed scouting in ${meta?.labelEn ?? ra.regionKey}. Regional knowledge rose to ${newKnow}% with ${regionPlayers.length} top prospect dossiers updated.`,
        });
      } else {
        remainingRegional.push({ ...ra, daysRemaining: updatedDays });
      }
    }
    next.regionalScoutAssignments = remainingRegional;
  }

  // 5. Monthly Transfer Installments & Monthly Sponsor/Broadcast/Facility Cashflow (1st of month)
  if (dayOfMonth === 1) {
    if (next.transferInstallments && next.transferInstallments.length > 0) {
      const activeInst = [];
      for (const inst of next.transferInstallments) {
        if (inst.monthsRemaining > 0) {
          const delta = inst.direction === 'INCOMING' ? inst.monthlyAmount : -inst.monthlyAmount;
          userClub.finances.balance += delta;
          userClub.finances.ledger.unshift({
            id: `led_inst_${inst.id}_${newDate}`,
            date: newDate,
            category: inst.direction === 'INCOMING' ? 'TransferIn' : 'TransferOut',
            descriptionId: `Cicilan transfer ${inst.playerName} (${inst.direction === 'INCOMING' ? 'masuk' : 'keluar'})`,
            descriptionEn: `Transfer installment for ${inst.playerName} (${inst.direction === 'INCOMING' ? 'incoming' : 'outgoing'})`,
            amount: delta,
          });
          if (inst.monthsRemaining - 1 > 0) {
            activeInst.push({ ...inst, monthsRemaining: inst.monthsRemaining - 1 });
          }
        }
      }
      next.transferInstallments = activeInst;
    }

    const monthlyFin = computeClubMonthlyFinanceBreakdown(userClub, next);
    const bStatsMonth = ensureSeasonBroadcastStats(userClub, next.season);
    bStatsMonth.equalShareReceived += monthlyFin.broadcastEqualMonthly;
    userClub.finances.seasonBroadcastStats = bStatsMonth;

    userClub.finances.balance +=
      monthlyFin.sponsorMonthly +
      monthlyFin.broadcastEqualMonthly +
      monthlyFin.merchandiseMonthly -
      monthlyFin.facilityUpkeepMonthly -
      monthlyFin.taxMonthly;

    userClub.finances.ledger.unshift(
      {
        id: `led_sp_${newDate}`,
        date: newDate,
        category: 'Sponsor',
        descriptionId: 'Cicilan bulanan sponsor klub (1/12 kontrak tahunan)',
        descriptionEn: 'Monthly club sponsor installment (1/12 annual contract)',
        amount: monthlyFin.sponsorMonthly,
      },
      {
        id: `led_tv_${newDate}`,
        date: newDate,
        category: 'Broadcast',
        descriptionId: `Distribusi hak siar rata ${userClub.worldLeagueId ? getLeagueMeta(userClub.worldLeagueId).shortName : 'Liga'} (Equal Share bulanan)`,
        descriptionEn: `Monthly ${userClub.worldLeagueId ? getLeagueMeta(userClub.worldLeagueId).shortName : 'League'} equal-share broadcast distribution`,
        amount: monthlyFin.broadcastEqualMonthly,
      },
      {
        id: `led_mrc_${newDate}`,
        date: newDate,
        category: 'Merchandise',
        descriptionId: 'Royalti jersey resmi & penjualan merchandise klub',
        descriptionEn: 'Official kit royalties & club merchandise sales',
        amount: monthlyFin.merchandiseMonthly,
      },
      {
        id: `led_fac_${newDate}`,
        date: newDate,
        category: 'Facility',
        descriptionId: 'Biaya operasional fasilitas latihan, akademi, medis & stadion',
        descriptionEn: 'Training ground, academy, medical & stadium upkeep',
        amount: -monthlyFin.facilityUpkeepMonthly,
      },
      {
        id: `led_tax_${newDate}`,
        date: newDate,
        category: 'Tax',
        descriptionId: 'Pajak komersial & administrasi liga bulanan',
        descriptionEn: 'Monthly commercial & league administration tax',
        amount: -monthlyFin.taxMonthly,
      },
    );
    next.inbox.unshift(buildMonthlyManagerReviewMessage(next));
    const evalRec = createBoardEvaluationRecord(next);
    next.boardEvaluationHistory = [
      evalRec,
      ...(next.boardEvaluationHistory ?? []).filter((e) => e.id !== evalRec.id),
    ].slice(0, 12);

    // Multi-season AI club financial stability: monthly revenue vs. wages + capped upkeep/tax
    const aiWeeklyWageBill = new Map<string, number>();
    for (const pl of Object.values(next.players)) {
      if (pl.clubId && !pl.isAcademy && pl.clubId !== next.userClubId) {
        aiWeeklyWageBill.set(pl.clubId, (aiWeeklyWageBill.get(pl.clubId) ?? 0) + (pl.wageWeekly ?? 0));
      }
    }
    for (const aiClub of Object.values(next.clubs)) {
      if (aiClub.id === next.userClubId) continue;
      const aiFin = computeClubMonthlyFinanceBreakdown(aiClub, next);
      const clubWeeklyWages = aiWeeklyWageBill.get(aiClub.id) ?? aiClub.finances.wageBudgetWeekly * 0.78;
      const aiGateEstimate = Math.round(aiFin.broadcastEqualMonthly * 0.34 + aiFin.merchandiseMonthly * 0.65);
      const aiMonthlyIncome =
        aiFin.sponsorMonthly + aiFin.broadcastEqualMonthly + aiFin.merchandiseMonthly + aiGateEstimate;
      const aiMonthlyOutgoings =
        Math.round(clubWeeklyWages * 4.33) + aiFin.facilityUpkeepMonthly + aiFin.taxMonthly;
      const netDelta = aiMonthlyIncome - aiMonthlyOutgoings;

      // Soft solvency floor & runaway cash ceiling so AI clubs remain competitive across 5+ seasons
      const minFloor = -Math.max(eurToBase(300_000), Math.round(clubWeeklyWages * 8));
      const maxBalanceCap = Math.max(eurToBase(12_000_000), Math.round(aiMonthlyIncome * 42));
      aiClub.finances.balance = clamp(aiClub.finances.balance + netDelta, minFloor, maxBalanceCap);

      // Keep AI transfer budget aligned with actual solvency (25%–42% of positive cash reserves)
      if (aiClub.finances.balance > 0) {
        const targetBudget = Math.round(aiClub.finances.balance * (aiClub.tier === 'LIGA_1' ? 0.36 : 0.28));
        aiClub.finances.transferBudget = Math.round(aiClub.finances.transferBudget * 0.7 + targetBudget * 0.3);
      } else {
        aiClub.finances.transferBudget = Math.round(aiClub.finances.transferBudget * 0.65);
      }
      sanitizeClubFinances(aiClub);
    }

    evaluateMonthlyAwardsForAllLeagues(next, newDate);
  }

  // 6. Simulate any non-user domestic fixtures scheduled on/before today
  safeRunStep('aiFixtures', () => {
    const dailyAiFix = next.fixtures.filter(
      (f) =>
        f &&
        !f.played &&
        f.date <= newDate &&
        f.homeClubId !== next.userClubId &&
        f.awayClubId !== next.userClubId,
    );
    const dailyPlayersByClub = dailyAiFix.length > 0 ? indexPlayersByClub(next.players) : undefined;
    dailyAiFix.forEach((f) => {
      const hc = next.clubs[f.homeClubId];
      const ac = next.clubs[f.awayClubId];
      if (!hc || !ac) return;
      const res = quickSimMatch(f, hc, ac, next.players, dailyPlayersByClub, {
        homeRestDays: getRestDaysFromLastMatchMap(lastMatchDateByClub, f.homeClubId, f.date || newDate, 7),
        awayRestDays: getRestDaysFromLastMatchMap(lastMatchDateByClub, f.awayClubId, f.date || newDate, 7),
      });
      f.played = true;
      f.homeGoals = res.homeGoals;
      f.awayGoals = res.awayGoals;
      recordPlayedMatchDate(lastMatchDateByClub, f.homeClubId, f.awayClubId, f.date || newDate);
      applyQuickSimPhysicalEffects(next.players, res, f, {
        homeClubId: f.homeClubId,
        awayClubId: f.awayClubId,
        playersByClub: dailyPlayersByClub,
      });
      applyQuickSimInjuryEffects(next.players, res, f, {
        date: f.date || newDate,
        season: next.season,
        fixtureId: f.id,
        userClubId: next.userClubId,
        inbox: next.inbox,
      });
        updateStandingPair(next.standings, f.homeClubId, f.awayClubId, res.homeGoals, res.awayGoals);
        res.scorers.forEach((sc) => {
          const sp = next.players[sc.playerId];
          if (sp) {
            if (!sp.seasonStats) {
              sp.seasonStats = { apps: 0, goals: 0, assists: 0, xG: 0, xA: 0, passesCompleted: 0, passesAttempted: 0, tacklesWon: 0, ratingSum: 0, ratingCount: 0, yellowCards: 0, redCards: 0, cleanSheets: 0 };
            }
            sp.seasonStats.goals = (sp.seasonStats.goals ?? 0) + 1;
          }
          if (sc.assistId && next.players[sc.assistId]) {
            const ap = next.players[sc.assistId];
            if (!ap.seasonStats) {
              ap.seasonStats = { apps: 0, goals: 0, assists: 0, xG: 0, xA: 0, passesCompleted: 0, passesAttempted: 0, tacklesWon: 0, ratingSum: 0, ratingCount: 0, yellowCards: 0, redCards: 0, cleanSheets: 0 };
            }
            ap.seasonStats.assists = (ap.seasonStats.assists ?? 0) + 1;
          }
        });
        res.participants.forEach((pt) => {
          const pp = next.players[pt.playerId];
          if (!pp) return;
          if (!pp.seasonStats) {
            pp.seasonStats = { apps: 0, goals: 0, assists: 0, xG: 0, xA: 0, passesCompleted: 0, passesAttempted: 0, tacklesWon: 0, ratingSum: 0, ratingCount: 0, yellowCards: 0, redCards: 0, cleanSheets: 0 };
          }
          pp.seasonStats.apps = (pp.seasonStats.apps ?? 0) + 1;
          pp.seasonStats.ratingSum = Number(((pp.seasonStats.ratingSum ?? 0) + pt.rating).toFixed(2));
          pp.seasonStats.ratingCount = (pp.seasonStats.ratingCount ?? 0) + 1;
          if (pt.cleanSheet) pp.seasonStats.cleanSheets = (pp.seasonStats.cleanSheets ?? 0) + 1;
        });
        recordBackgroundMatchForAwards(
          next,
          f.tier,
          f.week,
          newDate,
          f.homeClubId,
          f.awayClubId,
          res.homeGoals,
          res.awayGoals,
          res.participants,
          res.scorers,
        );
      });
  });

  // 6b. Process Cup Knockout Matches (Piala Indonesia & AFC Champions League Two)
  safeRunStep('cups', () => {
    const cupRes = processCupMatchesForDate(next, newDate);
    next.cups = cupRes.cups;
    next.clubs = cupRes.clubs;
    if (cupRes.newsItems.length > 0) {
      appendCappedNews(next, cupRes.newsItems);
    }
  });

  // 6c. Process Pre-Season Daily Training Camp & Piala Presiden AI matches
  safeRunStep('preSeason', () => {
    processPreSeasonDay(next);
  });

  // 6d. Auto-simulate Indonesia EPA (if active) + Global Living Academy (U-19 League, Dev Loans, Monthly Mentoring)
  safeRunStep('youthCompetitions', () => {
    if (next.youthCompetitions) {
      advanceYouthCompetitionsForDate(next);
    }
  });
  safeRunStep('livingAcademy', () => {
    const academyUpdated = advanceLivingAcademyForDate(next, newDate);
    next.players = academyUpdated.players;
    next.globalYouthLeague = academyUpdated.globalYouthLeague;
    next.academyMentoringPairs = academyUpdated.academyMentoringPairs;
    next.academyLoanReports = academyUpdated.academyLoanReports;
    next.lastAcademyReportMonth = academyUpdated.lastAcademyReportMonth;
    next.inbox = academyUpdated.inbox;
  });

  // 7. Weekly Cycle on Mondays (Payroll, Dynamic PA/CA Growth, AI Transfers, Incoming AI Offers)
  if (dayOfWeek === 1) {
    safeRunStep('mondayWeeklyCycle', () => {
      runMondayWeeklyCycle(next);
    });
  }

  // 8. Global & Asian Matchweek on Sundays
  if (dayOfWeek === 0 && !fromPostMatch && !next.fifaBreakActive) {
    safeRunStep('worldMatchweek', () => {
      if (next.isGlobalWorld) {
        simulateWorldStandingsMatchweek(next);
      } else {
        simulateAsianMatchweek(next);
      }
    });
  }

  // 9. Expire old incoming offers & generate fresh AI offer during open window
  if (next.incomingOffers && next.incomingOffers.length > 0) {
    next.incomingOffers = next.incomingOffers.map((o) =>
      o.status === 'PENDING' && o.expiresDate < newDate ? { ...o, status: 'REJECTED' } : o,
    );
  }
  if (next.transferWindowOpen && Math.random() < (next.deadlineDayActive ? 0.65 : 0.16)) {
    const newOffer = generateIncomingAIOffer(next);
    if (newOffer) {
      next.incomingOffers = [newOffer, ...(next.incomingOffers ?? [])].slice(0, 14);
      const p = next.players[newOffer.playerId];
      const buyer = next.clubs[newOffer.buyingClubId];
      if (p && buyer) {
        next.inbox.unshift({
          id: `msg_offer_${newOffer.id}`,
          date: newDate,
          read: false,
          category: 'Transfer',
          titleId: `Tawaran Masuk: ${buyer.name} Incar ${p.name}`,
          titleEn: `Incoming Bid: ${buyer.name} Bid for ${p.name}`,
          bodyId: `${buyer.name} (${buyer.country ?? 'Indonesia'}) mengajukan tawaran resmi untuk ${p.name}. Buka Bursa Transfer untuk menerima, menolak, atau melakukan counter-offer.`,
          bodyEn: `${buyer.name} (${buyer.country ?? 'Indonesia'}) submitted an official offer for ${p.name}. Open Transfer Hub to accept, reject, or counter-offer.`,
        });
        const incArticle: NewsArticle = {
          id: `news_inc_${newOffer.id}`,
          date: newDate,
          category: buyer.region === 'ASIA' ? 'ASIAN_MARKET' : 'TRANSFER_RUMOR',
          titleId: `${buyer.name} Resmi Ajukan Tawaran untuk ${p.name}!`,
          titleEn: `${buyer.name} Lodge Official Bid for ${p.name}!`,
          summaryId: `Bursa transfer memanas setelah ${buyer.name} melayangkan proposal resmi kepada ${userClub.name} untuk memboyong ${p.name}.`,
          summaryEn: `Transfer talks heat up as ${buyer.name} submit a formal proposal to ${userClub.name} for ${p.name}.`,
          relatedClubIds: [buyer.id, next.userClubId],
          relatedPlayerIds: [p.id],
          importance: 'major',
          source: buyer.confederation === 'EUROPE' ? 'Fabrizio Romano' : buyer.region === 'ASIA' ? 'AFC Hub' : 'ESPN FC',
          readMinutes: 2,
          tagLabelId: buyer.nationId !== userClub.nationId ? 'Minat Klub Internasional' : 'Tawaran Resmi',
          tagLabelEn: buyer.nationId !== userClub.nationId ? 'International Bid' : 'Official Bid',
        };
        appendCappedNews(next, [incArticle]);
        next.socialMedia = generateTransferSocialPosts(next, {
          kind: 'INCOMING_OFFER',
          player: p,
          otherClub: buyer,
          fee: newOffer.feeUpfront + newOffer.installments,
        });
        if (p.ca >= 65 || newOffer.feeUpfront + newOffer.installments >= 5_000_000_000) {
          pushMediaStoryToInbox(next, {
            id: `media_bid_${newOffer.id}`,
            date: newDate,
            titleId: `Rumor Bursa: ${buyer.name} Ajukan Tawaran untuk ${p.name}`,
            titleEn: `Transfer Rumor: ${buyer.name} Table Official Bid for ${p.name}`,
            bodyId: incArticle.summaryId,
            bodyEn: incArticle.summaryEn,
            relatedClubId: buyer.id,
            relatedPlayerId: p.id,
            mediaStory: {
              storyType: 'RUMOR',
              outlet: incArticle.source ?? 'Global Mercato Wire',
              sentiment: 'NEUTRAL',
              fanQuoteId: `"Jangan sampai lepas ${p.name} kecuali harganya benar-benar tidak masuk akal!"`,
              fanQuoteEn: `"We shouldn't let ${p.name} leave unless the offer is too good to turn down!"`,
            },
          });
        }
        if (!next.activePressConference || next.activePressConference.completed) {
          next.activePressConference = generatePressConference(next, 'TRANSFER_SAGA', buyer.id, p.id);
        }
      }
    }
  }

  // 9b. Lightweight contextual newsroom story (capped at 30 items, no generic social pulse spam)
  if (!fromPostMatch) {
    const dailyStory = generateDailyContextualNews(next);
    if (dailyStory) {
      appendCappedNews(next, [dailyStory]);
    }
  }

  // 10. Schedule Pre-Match Press Conference 1 day before BIG matches only
  const nextUserFix = getUserNextFixture(next);
  if (
    nextUserFix &&
    addDaysISO(newDate, 1) === nextUserFix.date &&
    (!next.activePressConference || next.activePressConference.completed || next.activePressConference.context === 'POST_MATCH')
  ) {
    const oppId = nextUserFix.homeClubId === next.userClubId ? nextUserFix.awayClubId : nextUserFix.homeClubId;
    const oppClub = next.clubs[oppId];
    next.inbox.unshift(buildFitnessTestsMessage(next, oppClub?.name ?? 'Lawan'));
    if (isBigMatchForPress(next, nextUserFix)) {
      if (next.staffDelegation?.pressConference === 'STAFF') {
        next.inbox.unshift({
          id: `msg_press_auto_pre_${nextUserFix.id}`,
          date: newDate,
          read: false,
          category: 'Press',
          titleId: `Asisten Manajer Hadiri Pers Pra-Laga vs ${oppClub?.name ?? 'Lawan'}`,
          titleEn: `Assistant Attended Pre-Match Press vs ${oppClub?.name ?? 'Opponent'}`,
          bodyId: 'Sesuai delegasi staf Anda, Asisten Manajer mewakili klub di konferensi pers pra-laga tanpa mengganggu fokus persiapan latihan Anda.',
          bodyEn: 'Under your delegation rules, your Assistant Manager handled the pre-match press briefing so you can stay focused on match preparation.',
        });
      } else {
        next.activePressConference = generatePressConference(next, 'PRE_MATCH', oppId);
        next.inbox.unshift({
          id: `msg_press_${nextUserFix.id}`,
          date: newDate,
          read: false,
          category: 'Press',
          titleId: `Undangan ${next.activePressConference.titleId}`,
          titleEn: `Invite: ${next.activePressConference.titleEn}`,
          bodyId: 'Jurnalis menunggu pernyataan resmi Anda menjelang laga besar besok. Jawaban Anda memengaruhi moral skuad dan tekanan lawan.',
          bodyEn: 'Journalists await your briefing ahead of tomorrow’s big clash. Your answers directly affect squad morale and opponent pressure.',
        });
      }
    }
  }

  safeRunStep('promisesAndOffers', () => {
    evaluatePromisesLifecycle30(next, undefined, { skipDynamicsRefresh: true });
    maybeGenerateProactiveJobOffer(next);
    if (dObj.getUTCDay() === 1) {
      evaluateBreakoutAgentContractDemands(next);
    }
  });

  if (Array.isArray(userClub.finances?.ledger) && userClub.finances.ledger.length > 60) {
    userClub.finances.ledger.length = 60;
  }
  next.inbox = dedupeInboxMessages(next.inbox ?? [], 50);

  safeRunStep('clubDynamics', () => {
    const activeClub = next.clubs[next.userClubId];
    if (activeClub) {
      const recentForm: Array<'W' | 'D' | 'L'> = (next.matchRecords ?? [])
        .filter((m) => m.homeClubId === activeClub.id || m.awayClubId === activeClub.id)
        .slice(0, 5)
        .reverse()
        .map((m) => {
          const h = m.homeClubId === activeClub.id;
          const gf = h ? m.homeGoals : m.awayGoals;
          const ga = h ? m.awayGoals : m.homeGoals;
          return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
        });
      const matchesPlayed = (next.fixtures ?? []).filter(
        (f) => f.played && (f.homeClubId === activeClub.id || f.awayClubId === activeClub.id),
      ).length;
      next.clubDynamics = computeClubDynamics30(
        activeClub,
        next.players,
        next.clubDynamics,
        next.currentDate,
        {
          recentForm,
          managerPhilosophyId: next.managerProfile?.startingPhilosophyId,
          clubMatchesPlayed: matchesPlayed,
        },
      );
    }
  });
  next.savedAt = new Date().toISOString();
  return next;
}

export interface ContinueStopResult {
  career: CareerState;
  daysAdvanced: number;
  stopReason: 'MATCHDAY' | 'DEADLINE_DAY' | 'INCOMING_OFFER' | 'PRESS_CONFERENCE' | 'FIFA_BREAK' | 'SEASON_END' | 'CALENDAR_STEP';
}

// FM PC "Continue Day / Lanjutkan Hari" smart stepper
export function continueToNextStop(career: CareerState, maxDays = 7): ContinueStopResult {
  let state = career;
  let days = 0;

  for (let i = 0; i < maxDays; i++) {
    if (isSeasonComplete(state)) {
      const finalized = prepareEndOfSeasonGala(state).finalizedCareer;
      return { career: finalized, daysAdvanced: days, stopReason: 'SEASON_END' };
    }
    const existingPendingOffers = (state.incomingOffers ?? []).filter((o) => o.status === 'PENDING').length;
    const hadPress = Boolean(state.activePressConference && !state.activePressConference.completed);
    const hadFifa = Boolean(state.fifaBreakActive);

    state = advanceCalendarDay(state, false);
    days++;

    const nextFix = getUserNextFixture(state);
    if (nextFix && nextFix.date <= state.currentDate) {
      return { career: state, daysAdvanced: days, stopReason: 'MATCHDAY' };
    }
    if (state.deadlineDayActive) {
      return { career: state, daysAdvanced: days, stopReason: 'DEADLINE_DAY' };
    }
    const nowPendingOffers = (state.incomingOffers ?? []).filter((o) => o.status === 'PENDING').length;
    if (nowPendingOffers > existingPendingOffers) {
      return { career: state, daysAdvanced: days, stopReason: 'INCOMING_OFFER' };
    }
    if (!hadPress && state.activePressConference && !state.activePressConference.completed) {
      return { career: state, daysAdvanced: days, stopReason: 'PRESS_CONFERENCE' };
    }
    if (!hadFifa && state.fifaBreakActive) {
      return { career: state, daysAdvanced: days, stopReason: 'FIFA_BREAK' };
    }
  }

  return { career: state, daysAdvanced: days, stopReason: 'CALENDAR_STEP' };
}

function runMondayWeeklyCycle(next: CareerState): void {
  const userClub = next.clubs[next.userClubId];
  const userStaffBonuses = computeClubStaffBonuses(
    next.userClubId,
    next.staff,
    next.managerProfile,
    userClub.tactics.activePhilosophyId,
  );

  const userPlayers = Object.values(next.players).filter((p) => p.clubId === next.userClubId);
  const weeklyWageTotal = userPlayers.reduce((sum, p) => sum + Math.max(0, Number.isFinite(p.wageWeekly) ? p.wageWeekly : 0), 0);
  userClub.finances.balance -= weeklyWageTotal;
  sanitizeClubFinances(userClub);
  userClub.finances.ledger.unshift({
    id: `led_wage_${next.currentDate}`,
    date: next.currentDate,
    category: 'Wages',
    descriptionId: `Pembayaran gaji mingguan skuad (${userPlayers.length} pemain)`,
    descriptionEn: `Weekly squad wage payroll (${userPlayers.length} players)`,
    amount: -weeklyWageTotal,
  });

  // Weekly Scouting Package upkeep & Recruitment Focuses refresh
  const pkgMeta = getScoutingPackageMeta(next.scoutingPackage);
  if (pkgMeta.weeklyCost > 0) {
    userClub.finances.balance -= pkgMeta.weeklyCost;
    userClub.finances.ledger.unshift({
      id: `led_scoutpkg_${next.currentDate}`,
      date: next.currentDate,
      category: 'Scouting',
      descriptionId: `Paket jaringan scout mingguan (${pkgMeta.nameId})`,
      descriptionEn: `Weekly scouting network package (${pkgMeta.nameEn})`,
      amount: -pkgMeta.weeklyCost,
    });
  }
  refreshAllRecruitmentFocuses(next);

  if (userStaffBonuses.weeklyStaffWages > 0) {
    userClub.finances.balance -= userStaffBonuses.weeklyStaffWages;
    userClub.finances.ledger.unshift({
      id: `led_staff_${next.currentDate}`,
      date: next.currentDate,
      category: 'Staff',
      descriptionId: 'Pembayaran gaji mingguan tim staf pelatih & medis',
      descriptionEn: 'Weekly coaching & medical staff payroll',
      amount: -userStaffBonuses.weeklyStaffWages,
    });
  }

  // Structured Periodization Training Execution (staff delegation + live impact + unit drills)
  const seniorUserPlayers = userPlayers.filter((p) => !p.isAcademy);
  const avgSquadFit =
    seniorUserPlayers.reduce((sum, p) => sum + p.fitness, 0) / Math.max(1, seniorUserPlayers.length);

  if (next.staffDelegation?.weeklyTraining === 'STAFF') {
    const autoTpl =
      avgSquadFit < 78
        ? 'ActiveRecovery'
        : userClub.tactics.familiarity < 76
        ? 'TacticalBuildUp'
        : 'StandardMatchweek';
    userClub.trainingTemplateId = autoTpl;
    userClub.weeklyTrainingSlots = buildPeriodizationWeek(autoTpl, next.currentDate);
  }

  const trainingImpact = computeTrainingPlanImpact(
    userClub.weeklyTrainingSlots,
    userClub.unitTrainingPlan,
    userStaffBonuses,
  );

  // Tactical Intelligence Weekly Familiarity & Role Transition Progression (single source of truth for tactics.familiarity)
  const tacTick = applyWeeklyTacticalTrainingTick(next);
  if (tacTick.updatedClub) {
    next.clubs[next.userClubId] = tacTick.updatedClub;
    next.players = tacTick.updatedPlayers;
  }

  // Precompute user injured count & per-club HoYD rating ONCE in O(N) instead of O(N^2) inside the 11k player loop!
  let activeUserInjuredCount = userPlayers.filter(
    (pl) => pl && !pl.isAcademy && (pl.injuryDays ?? 0) > 0,
  ).length;
  const hoydByClub = new Map<string, number>();
  for (const st of Object.values(next.staff ?? {})) {
    if (!st || !st.clubId || st.role !== 'HeadOfYouth') continue;
    const prevVal = hoydByClub.get(st.clubId) ?? 0;
    const rating = clamp(st.attributes?.judging ?? 12, 1, 20);
    if (rating > prevVal) hoydByClub.set(st.clubId, rating);
  }
  const shortlistSet = new Set(next.shortlistIds ?? []);

  // Precompute user-club medical staff & schedule context ONCE outside the global player loop
  const userHeadPhysio = Object.values(next.staff ?? {}).find(
    (s) => s && s.clubId === userClub.id && s.role === 'HeadPhysio',
  );
  const userFitnessCoach = Object.values(next.staff ?? {}).find(
    (s) => s && s.clubId === userClub.id && s.role === 'FitnessCoach',
  );
  const restDaysSinceMatch = getDaysSinceClubLastMatch(next, userClub.id);
  const userSportsSciLvl =
    (userClub as Club & { facilities?: { sportsScienceLevel?: number } }).facilities?.sportsScienceLevel ?? 1;
  const userMedFacLvl =
    userClub.finances?.medicalFacilityLevel ?? Math.max(4, (userClub.finances?.trainingFacilityLevel ?? 10) - 1);
  const userHeadPhysioSkill = userHeadPhysio?.attributes?.physio ?? 10;
  const userFitnessCoachSkill = userFitnessCoach?.attributes?.fitness ?? 10;
  const userPressingInstr = userClub.tactics?.teamInstructions?.pressing ?? 'Standard';
  const userTempoInstr = userClub.tactics?.teamInstructions?.tempo ?? 'Standard';
  const isTeamLightSession =
    userClub.teamTraining === 'Recovery & Rest' || trainingImpact.fatigueTier === 'LIGHT';
  // Precompute AI club conditioning contexts & matches-this-week map ONCE outside the global player loop
  const weeklyClubMedCtxMap = buildClubMedicalContextMap(next.clubs, next.staff);
  const weeklyMatchesByClub = new Map<string, number>();
  for (const fx of next.fixtures ?? []) {
    if (!fx || fx.week !== next.currentWeek) continue;
    weeklyMatchesByClub.set(fx.homeClubId, (weeklyMatchesByClub.get(fx.homeClubId) ?? 0) + 1);
    weeklyMatchesByClub.set(fx.awayClubId, (weeklyMatchesByClub.get(fx.awayClubId) ?? 0) + 1);
  }

  Object.values(next.players).forEach((p) => {
    if (!p) return;
    const club = p.clubId ? next.clubs[p.clubId] : null;
    const isUserPlayer = p.clubId === next.userClubId;
    const staffHealDays = isUserPlayer ? userStaffBonuses.injuryHealExtraDays : 0;
    const planGrowthMult = isUserPlayer ? trainingImpact.weeklyGrowthMult : 1.0;
    const staffTrainMult = isUserPlayer ? userStaffBonuses.trainingGrowthMult * planGrowthMult : 1.0;

    if (isUserPlayer && (p.injuryDays ?? 0) === 0) {
      const safeWeeklyFitDelta =
        (p.fitness ?? 85) < 72 && p.individualIntensity !== 'Double'
          ? Math.max(0, trainingImpact.weeklyFitnessDelta)
          : trainingImpact.weeklyFitnessDelta;
      p.fitness = clamp((p.fitness ?? 85) + safeWeeklyFitDelta, 55, 100);
      p.sharpness = clamp(
        (p.sharpness ?? 75) + (trainingImpact.sharpnessScore >= 65 ? 3 : trainingImpact.sharpnessScore >= 40 ? 1 : -1),
        48,
        100,
      );
    } else if (!isUserPlayer && club && (p.injuryDays ?? 0) === 0) {
      const aiCtx = weeklyClubMedCtxMap.get(club.id);
      const clubWeekMatches = weeklyMatchesByClub.get(club.id) ?? 0;
      const aiDelta = computeAIWeeklyConditioningDelta(p, club, aiCtx, clubWeekMatches);
      p.fitness = clamp((p.fitness ?? 85) + aiDelta.fitnessDelta, 50, 100);
      p.sharpness = clamp((p.sharpness ?? 75) + aiDelta.sharpnessDelta, 48, 100);
    }

    if (
      (p.injuryDays ?? 0) === 0 &&
      isUserPlayer &&
      !p.isAcademy &&
      activeUserInjuredCount < 3
    ) {
      const isLightTrainingSession =
        isTeamLightSession ||
        p.individualIntensity === 'Rest' ||
        p.individualIntensity === 'Half' ||
        (p.restDaysRemaining ?? 0) > 0;
      const isLightTrainingHighFit = isLightTrainingSession && (p.fitness ?? 85) > 85;
      const multiRisk = computeMultiFactorInjuryMultiplier({
        player: p,
        conditionPct: p.fitness ?? 85,
        pressing: userPressingInstr,
        tempo: userTempoInstr,
        restDaysSinceLastMatch: restDaysSinceMatch,
        sportsScienceLevel: userSportsSciLvl,
        medicalFacilityLevel: userMedFacLvl,
        headPhysioSkill: userHeadPhysioSkill,
        fitnessCoachSkill: userFitnessCoachSkill,
      });
      const heavyLoadBonus =
        trainingImpact.fatigueTier === 'HEAVY' || p.individualIntensity === 'Double' ? 0.0035 : 0;
      const baseTrainProb = isLightTrainingHighFit ? 0.001 : 0.004 + heavyLoadBonus;
      const trainInjuryChance = clamp(baseTrainProb * multiRisk.multiplier - staffHealDays * 0.0008, 0.0008, 0.045);

      if (Math.random() < trainInjuryChance) {
        activeUserInjuredCount += 1;
        // Guard: light training when condition > 85% NEVER produces long-term Moderate/Major injuries
        const rolled = rollTieredInjury('TRAINING', false, { isLightTrainingHighFit });
        const rolledMeta = classifyInjuryTierFromDays(rolled.days, rolled.tier);
        p.injuryDays = rolled.days;
        p.injured = true;
        p.injuryInitialDays = rolled.days;
        p.injuryTier = rolled.tier;
        p.recentInjuryNameId = rolled.labelId;
        p.recentInjuryNameEn = rolled.labelEn;
        p.fitness = Math.min(p.fitness ?? 80, 74);
        recordPlayerInjuryEvent(
          p,
          next.currentDate,
          next.season,
          rolled.labelId,
          rolled.labelEn,
          rolled.days,
          rolled.tier === 'MINOR_KNOCK' ? 'KNOCK' : 'SEVERE',
        );
        next.inbox.unshift({
          id: `msg_inj_${p.id}_${next.currentDate}`,
          date: next.currentDate,
          read: false,
          category: 'Staff',
          titleId: `Cedera Latihan: ${p.name} (${rolled.days} Hari)`,
          titleEn: `Training Injury: ${p.name} (${rolled.days} Days)`,
          bodyId: `${p.name} mengalami ${rolled.labelId.toLowerCase()} saat sesi latihan (${rolledMeta.labelId}) dan diperkirakan menepi selama ${rolled.days} hari.`,
          bodyEn: `${p.name} picked up a ${rolled.labelEn.toLowerCase()} in training (${rolledMeta.labelEn}) and is expected out for ${rolled.days} days.`,
        });
      }
    }
    // Note: concussionProtocolDays is decremented strictly 1 day per calendar tick in advanceCalendarDay.

    // FM27 4 New Player Status Flags real weekly effects
    if (isUserPlayer) {
      if (p.languageCourse) {
        p.chemistryMatches = Math.min(25, (p.chemistryMatches ?? 0) + 1);
        p.morale = clamp((p.morale ?? 70) + 1, 20, 100);
      }
      if (p.availableForReserves && (p.injuryDays ?? 0) === 0) {
        p.sharpness = clamp((p.sharpness ?? 75) + 5, 50, 98);
      }
      if (p.leadershipTraining && !p.freezeAttributes && p.attributes && Math.random() < 0.22) {
        p.attributes.determination = Math.min(20, (p.attributes.determination ?? 10) + 1);
        p.managerTrust = clamp((p.managerTrust ?? 70) + 2, 20, 100);
      }
      if (p.coachingBadge && !p.freezeAttributes && p.attributes && Math.random() < 0.18) {
        p.attributes.vision = Math.min(20, (p.attributes.vision ?? 10) + 1);
        p.attributes.positioning = Math.min(20, (p.attributes.positioning ?? 10) + 1);
      }
      // Unit-Specific Modern Drills weekly attribute reinforcement
      if (!p.freezeAttributes && (p.injuryDays ?? 0) === 0 && userClub.unitTrainingPlan && p.attributes && Math.random() < 0.14 * planGrowthMult) {
        applyUnitDrillBoost(p, userClub.unitTrainingPlan);
      }
    }

    const pStats = p.seasonStats ?? {
      apps: 0,
      goals: 0,
      assists: 0,
      xG: 0,
      xA: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      tacklesWon: 0,
      ratingSum: 0,
      ratingCount: 0,
      yellowCards: 0,
      redCards: 0,
      cleanSheets: 0,
    };
    if (!p.seasonStats) p.seasonStats = pStats;
    const avgRating = pStats.ratingCount > 0 ? pStats.ratingSum / pStats.ratingCount : 6.6;
    const clubHoydJudging = club ? hoydByClub.get(club.id) ?? 11 : 11;
    evaluateWeeklyPlayerDevelopment(
      p,
      club,
      staffTrainMult,
      next.currentWeek,
      applyAttributeFocusBoost,
      clubHoydJudging,
    );

    // First-Team Breakthrough Development Surge: 15+ senior apps with >= 7.00 avg rating for U-21s
    if (
      !p.freezeAttributes &&
      !p.isAcademy &&
      p.age <= 21 &&
      pStats.apps >= 15 &&
      avgRating >= 7.0 &&
      p.breakthroughSurgeSeason !== next.season
    ) {
      p.breakthroughSurgeSeason = next.season;
      const targetRole = p.roleTrainingTarget;
      const roleKeyAttrs = targetRole ? getRoleAttributeProfile(targetRole).key : [];
      const surgeAttrs = roleKeyAttrs.length > 0 ? roleKeyAttrs.slice(0, 2) : [];
      if (surgeAttrs.length > 0 && p.attributes) {
        for (const keyAttr of surgeAttrs) {
          p.attributes[keyAttr] = clamp((p.attributes[keyAttr] ?? 10) + 2, 1, 20);
        }
      } else {
        syncAttributesToCaGain(p, 2);
      }
      if (p.ca < p.dynamicPa) {
        p.ca = Math.min(p.dynamicPa, p.ca + 1);
      }
      p.potentialTrend = 'Rising';
      if (isUserPlayer) {
        next.inbox.unshift({
          id: `msg_breakthrough_${p.id}_s${next.season}`,
          date: next.currentDate,
          read: false,
          category: 'Academy',
          titleId: `Lonjakan Terobosan Tim Utama: ${p.name}!`,
          titleEn: `Breakthrough Development Surge: ${p.name}!`,
          bodyId: `Setelah mencatatkan ${pStats.apps} penampilan senior dengan rata-rata rating ${avgRating.toFixed(2)}, ${p.name} (${p.age} th) mengalami Breakthrough Development Surge (+2 atribut kunci peran & percepatan CA menuju potensinya).`,
          bodyEn: `After logging ${pStats.apps} senior appearances at a ${avgRating.toFixed(2)} average rating, ${p.name} (age ${p.age}) triggered a Breakthrough Development Surge (+2 key role attributes & accelerated CA growth).`,
        });
      }
    }

    p.lastWeekValue = p.marketValue;
    const baseVal = calculateMarketValue(p.ca, p.dynamicPa, p.age, club?.tier ?? null, p.contractYears);
    const formMultiplier = pStats.ratingCount >= 2 ? clamp(1 + (avgRating - 6.75) * 0.14, 0.88, 1.15) : 1;
    const goalBuzz = Math.min(0.12, (pStats.goals ?? 0) * 0.012);
    const marketNoise = 0.98 + Math.random() * 0.04;
    const rawUpdated = Math.round((baseVal * formMultiplier * (1 + goalBuzz) * marketNoise) / 25_000_000) * 25_000_000;
    p.marketValue = clamp(rawUpdated, eurToBase(45_000), eurToBase(MAX_REALISTIC_PLAYER_VALUE_EUR));

    if (p.clubId === next.userClubId || shortlistSet.has(p.id)) {
      if (!Array.isArray(p.growthHistory)) p.growthHistory = [];
      p.growthHistory.push({
        week: next.currentWeek,
        ca: p.ca,
        dynamicPa: p.dynamicPa,
        marketValue: p.marketValue,
      });
      if (p.growthHistory.length > 24) p.growthHistory.shift();
    }
  });

  // Preserve custom weekly periodization slots & simply advance their day numbers cleanly
  if (userClub.weeklyTrainingSlots && userClub.weeklyTrainingSlots.length === 7) {
    const baseDay = Number(next.currentDate.split('-')[2] ?? 1);
    userClub.weeklyTrainingSlots = userClub.weeklyTrainingSlots.map((slot, idx) => ({
      ...slot,
      dayNum: ((baseDay + idx - 1) % 28) + 1,
    }));
  } else {
    userClub.weeklyTrainingSlots = buildPeriodizationWeek(
      userClub.trainingTemplateId ?? 'StandardMatchweek',
      next.currentDate,
    );
  }

  // Refresh player opinions/concerns weekly so dressing room stays alive
  next.playerConcerns = generateSquadPlayerConcerns(next);

  next.inbox.unshift(buildTrainingScheduleInboxMessage(next));
  if (next.currentWeek % 2 === 0) {
    next.inbox.unshift(buildStaffAdviceInboxMessage(next));
  }

  simulateAITransferActivity(next);
}

function applyUnitDrillBoost(p: Player, plan: NonNullable<Club['unitTrainingPlan']>) {
  const bump = (k: keyof Player['attributes']) => {
    p.attributes[k] = clamp(p.attributes[k] + 1, 1, 20);
  };
  const cat = getPositionCategory(p.position);
  if (cat === 'GK') {
    if (plan.gk === 'GK_SWEEPER') bump(Math.random() < 0.5 ? 'passing' : 'composure');
    else bump(Math.random() < 0.5 ? 'reflexes' : 'handling');
  } else if (cat === 'DEF') {
    if (plan.def === 'DEF_OFFSIDE_LINE') bump(Math.random() < 0.5 ? 'positioning' : 'decisions');
    else bump(Math.random() < 0.5 ? 'tackling' : 'strength');
  } else if (cat === 'MID') {
    if (plan.mid === 'MID_RONDO_PRESS') bump(Math.random() < 0.5 ? 'stamina' : 'workRate');
    else bump(Math.random() < 0.5 ? 'vision' : 'passing');
  } else {
    if (plan.att === 'ATT_CUTBACK_FINISH') bump(Math.random() < 0.5 ? 'finishing' : 'composure');
    else bump(Math.random() < 0.5 ? 'offTheBall' : 'dribbling');
  }
}

// Legacy helper kept for compatibility: advances 7 calendar days cleanly
export function runWeeklyWorldSimulation(career: CareerState): CareerState {
  let next = career;
  for (let i = 0; i < 7; i++) {
    next = advanceCalendarDay(next, false);
  }
  return next;
}

function applyAttributeFocusBoost(p: Player) {
  // Synchronize 2-3 position- and focus-relevant attributes per +1 CA gain (capped at 20, CA <= PA)
  syncAttributesToCaGain(p, 1);
}

export function computeAIBuyerUrgencyScore(
  club: Club,
  needs: ReturnType<typeof analyzeClubSquadNeeds>,
  seniorPlayers: Player[],
): number {
  const seniorCount = seniorPlayers.length;
  if (seniorCount >= 27) return 0;

  let urgency = 0;

  // 1. Granular position deficits & long-term injury gaps
  let totalDeficit = 0;
  let totalLongTermInj = 0;
  let weakestStarterGap = 0;
  for (const bucket of Object.values(needs.byBucket ?? {})) {
    if (!bucket) continue;
    totalDeficit += Math.max(0, bucket.deficit ?? 0);
    totalLongTermInj += Math.max(0, bucket.longTermInjuredCount ?? 0);
    if (Number.isFinite(bucket.weakestStarterCa)) {
      const gap = Math.max(0, needs.top11AvgCa - bucket.weakestStarterCa);
      if (gap > weakestStarterGap) weakestStarterGap = gap;
    }
  }
  urgency += Math.min(48, totalDeficit * 12);
  urgency += Math.min(32, totalLongTermInj * 14);
  if ((needs.rbHealthyCount ?? 2) < 2) urgency += 10;
  if ((needs.lbHealthyCount ?? 2) < 2) urgency += 10;

  // 2. Thin senior squad depth
  if (seniorCount < 18) urgency += 32;
  else if (seniorCount < 21) urgency += 20;
  else if (seniorCount < 23) urgency += 10;

  // 3. Weakest starter quality gap relative to own squad core
  urgency += Math.min(18, weakestStarterGap * 1.6);

  // 4. Modest readiness modifier (never favors rich/high-rep clubs just for wealth)
  const hasTransferBudget = safeNonNegMoney(club.finances?.transferBudget) >= 25_000_000;
  if (!hasTransferBudget) urgency = Math.round(urgency * 0.65);

  return Math.max(0, Math.round(urgency));
}

export function simulateAITransferActivity(career: CareerState) {
  const aiClubs = Object.values(career.clubs).filter((c) => c.id !== career.userClubId);
  if (aiClubs.length === 0) return;

  const playersByClub = indexPlayersByClub(career.players);

  // Precompute squad & need profiles ONCE per cycle for eligible AI clubs
  const seniorByClub = new Map<string, Player[]>();
  const needsByClub = new Map<string, ReturnType<typeof analyzeClubSquadNeeds>>();
  const clubUrgencyList: Array<{ item: Club; score: number }> = [];
  for (let i = 0; i < aiClubs.length; i++) {
    const c = aiClubs[i];
    const senior = (playersByClub.get(c.id) ?? []).filter((pl) => pl && !pl.isAcademy);
    seniorByClub.set(c.id, senior);
    if (senior.length >= 27) continue;
    const needs = analyzeClubSquadNeeds(c, career.players, senior);
    needsByClub.set(c.id, needs);
    const urgency = computeAIBuyerUrgencyScore(c, needs, senior);
    if (urgency >= 12) {
      clubUrgencyList.push({ item: c, score: urgency });
    }
  }
  clubUrgencyList.sort((a, b) => b.score - a.score);

  // 1. Proactive AI Free Agent Signing Sweep (scaled proportionally to world size)
  const freeAgents = (playersByClub.get(null) ?? [])
    .filter((p) => !p.isAcademy && p.ca >= 60 && !p.transferLockedUntilWindowEnd)
    .sort((a, b) => b.ca - a.ca || b.dynamicPa - a.dynamicPa);

  if (freeAgents.length > 0 && (career.transferWindowOpen || freeAgents[0].ca >= 72)) {
    const maxFreeSignings = career.transferWindowOpen
      ? clamp(Math.round(aiClubs.length / 36), 2, 8)
      : clamp(Math.round(aiClubs.length / 120), 1, 3);
    const scanLimit = career.transferWindowOpen
      ? Math.min(freeAgents.length, 32)
      : Math.min(freeAgents.length, 12);
    let signedFree = 0;

    for (let f = 0; f < scanLimit && signedFree < maxFreeSignings; f++) {
      const fa = freeAgents[f];
      const signChance = career.transferWindowOpen
        ? fa.ca >= 72
          ? 0.94
          : fa.ca >= 66
          ? 0.82
          : 0.65
        : fa.ca >= 74
        ? 0.78
        : 0.5;
      if (Math.random() > signChance) continue;

      const natLower = (fa.nationality || '').toLowerCase();
      const faCat = getTransferPosCategory(fa.position);
      const faBucket = getSquadPositionBucket(fa.position);
      let bestBuyer: Club | null = null;
      let bestScore = -1e9;

      // Evaluate highest-need clubs first + strided sample across remaining clubs
      const candidateBuyers: Club[] = [];
      const seenBuyerIds = new Set<string>();
      const topNeedCount = Math.min(36, clubUrgencyList.length);
      for (let k = 0; k < topNeedCount; k++) {
        const c = clubUrgencyList[k].item;
        candidateBuyers.push(c);
        seenBuyerIds.add(c.id);
      }
      const step = Math.max(1, Math.floor(aiClubs.length / 48));
      const offset = Math.floor(Math.random() * step);
      for (let idx = offset; idx < aiClubs.length; idx += step) {
        const c = aiClubs[idx];
        if (!seenBuyerIds.has(c.id)) candidateBuyers.push(c);
      }

      for (const c of candidateBuyers) {
        const squad = playersByClub.get(c.id) ?? [];
        const seniorSquad = seniorByClub.get(c.id) ?? squad.filter((pl) => !pl.isAcademy);
        const seniorCount = seniorSquad.length;
        if (seniorCount >= 26) continue;
        // Enforce strict AI Squad Position Cap (max 3 GK, 5 CB, 4 FB, 6 CM/DM, 4 Wingers, 4 ST)
        if (isAIPositionCapReached(c, fa.position, squad)) continue;
        const repDiff = Math.abs(c.reputation - fa.ca);
        if (repDiff > 16) continue;
        const wageOffer = calculateClubAwareWeeklyWage(fa.ca, c);
        const safeWageBudget = safeNonNegMoney(c.finances.wageBudgetWeekly);
        if (safeWageBudget > 0 && wageOffer > safeWageBudget * 0.24) continue;

        const cNeeds = needsByClub.get(c.id) ?? analyzeClubSquadNeeds(c, career.players, seniorSquad);
        if (!hasWageBudgetHeadroom(c, wageOffer, cNeeds)) continue;

        const sameNat =
          (c.country || '').toLowerCase() === natLower ||
          (natLower === 'indonesia' && c.nationId === 'IDN');
        const bucketNeed = cNeeds.byBucket[faBucket];
        const catNeed = cNeeds.byCategory[faCat];
        const posCount = seniorSquad.filter((pl) => pl.position === fa.position).length;
        const posNeedBonus =
          bucketNeed && bucketNeed.deficit > 0
            ? 24 + Math.min(12, bucketNeed.deficit * 6)
            : posCount === 0
            ? 24
            : posCount === 1
            ? 16
            : posCount === 2
            ? 6
            : -8;
        const injGapBonus = (bucketNeed?.longTermInjuredCount ?? 0) > 0 ? 14 : 0;
        const weakestStarter = Math.min(
          catNeed?.weakestStarterCa ?? c.reputation,
          bucketNeed?.weakestStarterCa ?? c.reputation,
        );
        const caUpgrade = fa.ca - weakestStarter;
        const upgradeBonus = caUpgrade > 0 ? Math.min(20, caUpgrade * 3.2) : Math.max(-8, caUpgrade * 1.2);
        const thinSquadBonus = seniorCount < 20 ? 16 : seniorCount < 22 ? 9 : seniorCount < 24 ? 3 : 0;
        const philBonus = getPhilosophyRoleFitScore(c, fa);

        // Minimal randomness (0..1.5) so football need, fit, and finances drive the move
        const score =
          (sameNat ? 16 : 0) +
          (14 - repDiff * 0.9) +
          posNeedBonus +
          injGapBonus +
          upgradeBonus +
          thinSquadBonus +
          philBonus +
          Math.random() * 1.5;

        if (score > bestScore) {
          bestScore = score;
          bestBuyer = c;
        }
      }

      if (!bestBuyer) continue;

      const buyerBucket = playersByClub.get(bestBuyer.id) ?? [];
      fa.clubId = bestBuyer.id;
      fa.shirtNumber = assignUniqueShirtNumber(buyerBucket, bestBuyer.id, fa.position, fa.shirtNumber, fa.id);
      fa.isForeign = isPlayerForeignForClub(fa, bestBuyer);
      fa.transferListed = false;
      fa.loanListed = false;
      fa.isLoanedOut = false;
      fa.loanedFromClubId = null;
      fa.activeLoanId = null;
      fa.transferLockedUntilWindowEnd = true;
      fa.contractYears = fa.age >= 32 ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);
      fa.wageWeekly = calculateClubAwareWeeklyWage(fa.ca, bestBuyer);
      fa.marketValue = calculateMarketValue(fa.ca, fa.dynamicPa, fa.age, bestBuyer.tier, fa.contractYears);
      fa.lastWeekValue = fa.marketValue;

      buyerBucket.push(fa);
      playersByClub.set(bestBuyer.id, buyerBucket);
      const updatedBuyerSenior = buyerBucket.filter((pl) => !pl.isAcademy);
      seniorByClub.set(bestBuyer.id, updatedBuyerSenior);
      needsByClub.delete(bestBuyer.id);
      bestBuyer.tactics = buildAutoTactics(
        bestBuyer.tactics.formation,
        buyerBucket,
        getMatchdayForeignLimit(bestBuyer),
      );
      signedFree += 1;

      const faItem: TransferActivity = {
        id: `tf_fa_${Date.now()}_${f}_${Math.random().toString(36).slice(2, 5)}`,
        date: career.currentDate,
        type: 'FreeTransfer',
        playerId: fa.id,
        playerName: fa.name,
        playerPosition: fa.position,
        fromClubName: 'Free Agent',
        toClubName: bestBuyer.name,
        fee: 0,
        noteId: `${bestBuyer.name} bergerak cepat merekrut ${fa.name} bebas transfer (${fa.position}).`,
        noteEn: `${bestBuyer.name} moved quickly to sign free agent ${fa.name} (${fa.position}).`,
      };
      career.transferFeed.unshift(faItem);
    }
  }

  // 2. Club-to-club AI transfers (need-prioritized buyers, world-size proportional caps, smart candidate pool)
  const allClubPlayers: Player[] = [];
  const priorityPool: Player[] = [];
  for (const [cid, list] of playersByClub.entries()) {
    if (cid === null || cid === career.userClubId) continue;
    for (let j = 0; j < list.length; j++) {
      const pl = list[j];
      if (!pl || pl.isAcademy) continue;
      allClubPlayers.push(pl);
      if (pl.transferListed || pl.loanListed || (pl.contractYears ?? 3) <= 1) {
        priorityPool.push(pl);
      }
    }
  }

  const eventsToCreate = career.transferWindowOpen
    ? clamp(Math.round(aiClubs.length / 28), 2, 10)
    : clamp(Math.round(aiClubs.length / 110), 1, 3);
  const sampleStride = Math.max(1, Math.floor(allClubPlayers.length / 450));
  const usedBuyersThisCycle = new Set<string>();

  for (let i = 0; i < eventsToCreate; i++) {
    const remainingPool = clubUrgencyList.filter((entry) => !usedBuyersThisCycle.has(entry.item.id));
    if (remainingPool.length === 0) break;

    const buyer = pickWeightedTransferCandidate(remainingPool, Math.min(20, remainingPool.length));
    if (!buyer) continue;
    usedBuyersThisCycle.add(buyer.id);

    const buyerSenior = (playersByClub.get(buyer.id) ?? []).filter((pl) => pl && !pl.isAcademy);
    if (buyerSenior.length >= 27) continue;
    const buyerNeeds = needsByClub.get(buyer.id) ?? analyzeClubSquadNeeds(buyer, career.players, buyerSenior);
    const scoredCandidates: Array<{ item: Player; score: number }> = [];
    const seenCandidateIds = new Set<string>();
    const maxCandidateChecks = 600;
    let checked = 0;

    // Scan priority pool (transfer-listed, loan-listed, expiring contract) first
    const prioStart = priorityPool.length > 0 ? Math.floor(Math.random() * priorityPool.length) : 0;
    const prioLimit = Math.min(priorityPool.length, 260);
    for (let k = 0; k < prioLimit && checked < maxCandidateChecks; k++) {
      const p = priorityPool[(prioStart + k) % priorityPool.length];
      if (!p || seenCandidateIds.has(p.id)) continue;
      seenCandidateIds.add(p.id);
      checked++;
      if (!isRealisticAITransferTarget(buyer, p, career, buyerNeeds)) continue;
      scoredCandidates.push({
        item: p,
        score: scoreAITransferTarget(buyer, p, career, buyerNeeds),
      });
    }

    // Complement with strided scan across general club players
    const startOffset = Math.floor(Math.random() * sampleStride);
    for (let idx = startOffset; idx < allClubPlayers.length && checked < maxCandidateChecks; idx += sampleStride) {
      const p = allClubPlayers[idx];
      if (!p || seenCandidateIds.has(p.id)) continue;
      seenCandidateIds.add(p.id);
      checked++;
      if (!isRealisticAITransferTarget(buyer, p, career, buyerNeeds)) continue;
      scoredCandidates.push({
        item: p,
        score: scoreAITransferTarget(buyer, p, career, buyerNeeds),
      });
    }

    const target = pickWeightedTransferCandidate(scoredCandidates, 12);
    if (!target) continue;

    const sellerClubObj = target.clubId ? career.clubs[target.clubId] ?? null : null;
    const sellerName = sellerClubObj?.name ?? 'Free Agent';
    const sellerSenior = target.clubId
      ? (playersByClub.get(target.clubId) ?? []).filter((pl) => pl && !pl.isAcademy)
      : [];
    const sellerTop11Avg =
      sellerSenior.length > 0
        ? Math.round(
            [...sellerSenior]
              .sort((a, b) => b.ca - a.ca)
              .slice(0, Math.min(11, sellerSenior.length))
              .reduce((s, p) => s + p.ca, 0) / Math.min(11, sellerSenior.length),
          )
        : buyerNeeds.top11AvgCa;

    // Protect AI Team Leaders and high-upside young core prospects unless a premium bid arrives
    const isSellerLeader = isClubTeamLeader(target, sellerClubObj, sellerSenior);
    const isSellerProspect =
      Boolean(sellerClubObj) &&
      target.age <= 22 &&
      target.dynamicPa >= sellerTop11Avg + 4 &&
      !target.transferListed;
    const isYouthLoanCandidate =
      Boolean(sellerClubObj) &&
      target.age >= 17 &&
      target.age <= 21 &&
      target.ca < sellerTop11Avg - 3 &&
      !isSellerLeader &&
      (getClubPrestigeLevel(buyer) <= getClubPrestigeLevel(sellerClubObj!) || target.loanListed);

    const isAiLoanDeal = isYouthLoanCandidate && Math.random() < 0.65;

    const feeMult = isSellerLeader
      ? 1.4 + Math.random() * 0.4 // 1.4x - 1.8x Team Leader protection multiplier
      : isSellerProspect
      ? 1.3 + Math.random() * 0.3 // 1.3x - 1.6x Wonderkid/young core protection multiplier
      : buyer.region === 'ASIA'
      ? 1.0 + Math.random() * 0.22
      : 0.92 + Math.random() * 0.2;
    const fee = !target.clubId
      ? 0
      : isAiLoanDeal
      ? safeNonNegMoney(Math.round((safeNonNegMoney(target.marketValue) * 0.12) / 25_000_000) * 25_000_000)
      : safeNonNegMoney(Math.round((safeNonNegMoney(target.marketValue) * feeMult) / 25_000_000) * 25_000_000);
    const buyerTransferBudget = safeNonNegMoney(buyer.finances.transferBudget);
    const projectedWage = isAiLoanDeal
      ? Math.round(calculateClubAwareWeeklyWage(target.ca, buyer) * 0.55)
      : calculateClubAwareWeeklyWage(target.ca, buyer);
    const canAffordWage = hasWageBudgetHeadroom(buyer, projectedWage, buyerNeeds);

    if (
      career.transferWindowOpen &&
      Math.random() < 0.45 &&
      buyerTransferBudget >= fee &&
      canAffordWage &&
      canExecutePlayerDeal(target, target.clubId, career)
    ) {
      const prevClubId = target.clubId;
      if (prevClubId && career.clubs[prevClubId]) {
        const sellerClub = career.clubs[prevClubId];
        sellerClub.finances.balance = safeSignedMoney(sellerClub.finances.balance + fee);
        sellerClub.finances.transferBudget = safeNonNegMoney(
          sellerClub.finances.transferBudget + Math.round(fee * 0.6),
        );
        sanitizeClubFinances(sellerClub);
        if (fee > 0 && !isAiLoanDeal) {
          settleActiveSellOnClauses(career, target.id, fee, prevClubId);
        }
      }
      buyer.finances.balance = safeSignedMoney(buyer.finances.balance - fee);
      buyer.finances.transferBudget = safeNonNegMoney(buyerTransferBudget - fee);
      sanitizeClubFinances(buyer);
      const buyerPlayers = playersByClub.get(buyer.id) ?? [];
      target.clubId = buyer.id;
      target.shirtNumber = assignUniqueShirtNumber(
        buyerPlayers,
        buyer.id,
        target.position,
        target.shirtNumber,
        target.id,
        {
          club: buyer,
          isAcademy: false,
          age: target.age,
          preferStarterCore: target.ca >= buyerNeeds.top11AvgCa - 2,
        },
      );
      target.isForeign = isPlayerForeignForClub(target, buyer);
      target.transferListed = false;
      target.loanListed = false;
      target.transferLockedUntilWindowEnd = true;
      target.loanDecisionStatus = 'NONE';
      if (isAiLoanDeal && prevClubId) {
        target.isLoanedOut = true;
        target.loanedFromClubId = prevClubId;
        target.wageWeekly = projectedWage;
        if (!career.activeLoans) career.activeLoans = [];
        career.activeLoans.push({
          id: `ai_loan_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
          playerId: target.id,
          playerName: target.name,
          fromClubId: prevClubId,
          toClubId: buyer.id,
          startDate: career.currentDate,
          endSeason: career.season,
          monthlyLoanFee: Math.round(fee / 10),
          wageSplitPct: 55,
          optionToBuyFee: 0,
          isMandatoryBuy: false,
          mandatoryAppsThreshold: 0,
          appearancesOnLoan: 0,
          canRecall: true,
          status: 'ACTIVE',
        });
        career.activeLoans = deduplicateActiveLoans(career.activeLoans, career.players);
      } else {
        target.isLoanedOut = false;
        target.loanedFromClubId = undefined;
        target.contractYears =
          target.age >= 32
            ? 1 + Math.floor(Math.random() * 2)
            : target.age <= 24
            ? 3 + Math.floor(Math.random() * 2)
            : 2 + Math.floor(Math.random() * 2);
        target.wageWeekly = calculateClubAwareWeeklyWage(target.ca, buyer);
      }
      purgeCompetingOffersForPlayer(career, target.id);

      // Update indexed buckets & refresh tactics without re-scanning all 11,000+ players
      buyerPlayers.push(target);
      playersByClub.set(buyer.id, buyerPlayers);
      buyer.tactics = buildAutoTactics(
        buyer.tactics.formation,
        buyerPlayers,
        getMatchdayForeignLimit(buyer),
      );

      if (prevClubId && career.clubs[prevClubId]) {
        const sellerPlayers = (playersByClub.get(prevClubId) ?? []).filter((pl) => pl.id !== target.id);
        playersByClub.set(prevClubId, sellerPlayers);
        career.clubs[prevClubId].tactics = buildAutoTactics(
          career.clubs[prevClubId].tactics.formation,
          sellerPlayers,
          getMatchdayForeignLimit(career.clubs[prevClubId]),
        );
      }

      const posCat = getTransferPosCategory(target.position);
      const posLabelId =
        posCat === 'GK' ? 'kiper' : posCat === 'DEF' ? 'lini belakang' : posCat === 'MID' ? 'lini tengah' : 'lini serang';
      const posLabelEn =
        posCat === 'GK' ? 'goalkeeper' : posCat === 'DEF' ? 'defense' : posCat === 'MID' ? 'midfield' : 'attack';

      const item: TransferActivity = {
        id: `tf_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        date: career.currentDate,
        type: fee === 0 ? 'FreeTransfer' : 'Completed',
        playerId: target.id,
        playerName: target.name,
        playerPosition: target.position,
        fromClubName: sellerName,
        toClubName: buyer.name,
        fee,
        noteId:
          fee === 0
            ? `${buyer.name} resmi merekrut ${target.name} bebas transfer untuk memperkuat ${posLabelId}.`
            : `RESMI! ${buyer.name} menuntaskan transfer ${target.name} dari ${sellerName}.`,
        noteEn:
          fee === 0
            ? `${buyer.name} officially sign ${target.name} on a free transfer to bolster their ${posLabelEn}.`
            : `DONE DEAL! ${buyer.name} complete the signing of ${target.name} from ${sellerName}.`,
      };
      career.transferFeed.unshift(item);
      if (career.newsFeed) {
        const tfArticle: NewsArticle = {
          id: `news_tf_${item.id}`,
          date: career.currentDate,
          category: buyer.region === 'ASIA' ? 'ASIAN_MARKET' : 'TRANSFER_RUMOR',
          titleId: item.noteId,
          titleEn: item.noteEn,
          summaryId: `${target.name} (${target.position}) resmi bergabung dengan ${buyer.name} dari ${sellerName} demi menambal kebutuhan ${posLabelId}.`,
          summaryEn: `${target.name} (${target.position}) officially completes a switch from ${sellerName} to ${buyer.name} to strengthen their ${posLabelEn}.`,
          relatedClubIds: [buyer.id, ...(prevClubId ? [prevClubId] : [])],
          relatedPlayerIds: [target.id],
          importance: fee >= 4_000_000_000 ? 'major' : 'standard',
        };
        career.newsFeed.unshift(tfArticle);
        if (career.newsFeed.length > 30) career.newsFeed.length = 30;
      }
    } else {
      const isBid = career.transferWindowOpen && Math.random() < 0.55;
      career.transferFeed.unshift({
        id: `tf_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        date: career.currentDate,
        type: isBid ? 'Bid' : 'Rumor',
        playerId: target.id,
        playerName: target.name,
        playerPosition: target.position,
        fromClubName: sellerName,
        toClubName: buyer.name,
        fee,
        noteId: isBid
          ? `${buyer.name} melayangkan tawaran resmi untuk ${target.name} (${sellerName}).`
          : `Rumor bursa: ${buyer.name} memantau perkembangan ${target.name} secara intensif.`,
        noteEn: isBid
          ? `${buyer.name} lodge an official bid for ${target.name} (${sellerName}).`
          : `Market watch: ${buyer.name} closely scouting ${target.name}.`,
      });
    }
  }

  if (career.transferFeed.length > MAX_TRANSFER_FEED_ITEMS) {
    career.transferFeed.length = MAX_TRANSFER_FEED_ITEMS;
  }
}

// End-of-season Promotion, Relegation, Prize Money, Aging & New Schedule
export function startNextSeason(career: CareerState): CareerState {
  const next: CareerState = fastCloneCareer(career);

  // Finish any unplayed fixtures in other tiers first
  const remainingSeasonFix = next.fixtures.filter((f) => !f.played);
  const seasonEndPlayersByClub = remainingSeasonFix.length > 0 ? indexPlayersByClub(next.players) : undefined;
  const seasonEndLastMatchByClub = remainingSeasonFix.length > 0 ? buildLastPlayedMatchDateByClubMap(next, next.currentDate) : undefined;
  remainingSeasonFix.forEach((f) => {
    const hc = next.clubs[f.homeClubId];
    const ac = next.clubs[f.awayClubId];
    if (!hc || !ac) return;
    const res = quickSimMatch(f, hc, ac, next.players, seasonEndPlayersByClub, seasonEndLastMatchByClub ? {
      homeRestDays: getRestDaysFromLastMatchMap(seasonEndLastMatchByClub, f.homeClubId, f.date || next.currentDate, 7),
      awayRestDays: getRestDaysFromLastMatchMap(seasonEndLastMatchByClub, f.awayClubId, f.date || next.currentDate, 7),
    } : undefined);
    f.played = true;
    f.homeGoals = res.homeGoals;
    f.awayGoals = res.awayGoals;
    if (seasonEndLastMatchByClub) recordPlayedMatchDate(seasonEndLastMatchByClub, f.homeClubId, f.awayClubId, f.date || next.currentDate);
    applyQuickSimPhysicalEffects(next.players, res, f, {
      homeClubId: f.homeClubId,
      awayClubId: f.awayClubId,
      playersByClub: seasonEndPlayersByClub,
    });
    applyQuickSimInjuryEffects(next.players, res, f, {
      date: f.date || next.currentDate,
      season: next.season,
      fixtureId: f.id,
      userClubId: next.userClubId,
      inbox: next.inbox,
    });
    updateStandingPair(next.standings, f.homeClubId, f.awayClubId, res.homeGoals, res.awayGoals);
  });

  const userPrevClub = next.clubs[next.userClubId];
  const userPrevTier = userPrevClub.tier;
  const userPrevGroup = userPrevClub.group;
  const userPrevLeagueId = userPrevClub.worldLeagueId;
  let championHeadlineName = '';
  let userFinalRank = 1;
  let userTableLength = 18;
  let wasPromoted = false;
  let wasRelegated = false;
  const seasonChampionClubIds = new Set<string>();
  const seasonRelegatedClubIds = new Set<string>();

  if (next.isGlobalWorld && next.activeNations && next.activeNations.length > 0) {
    // Ensure background active leagues finish full season before computing final tables
    for (let roundPad = 0; roundPad < 46; roundPad++) {
      simulateWorldStandingsMatchweek(next);
    }

    // Snapshot user's final rank BEFORE promotion/relegation swaps
    if (userPrevLeagueId) {
      const userTable = getSortedWorldLeagueStandings(
        next,
        userPrevLeagueId,
        userPrevClub.group !== 'NATIONAL' ? userPrevClub.group : undefined,
      );
      userTableLength = Math.max(8, userTable.length);
      userFinalRank = Math.max(1, userTable.findIndex((r) => r.clubId === next.userClubId) + 1);
      championHeadlineName = userTable[0]?.club.name ?? userPrevClub.name;
    }

    // Universal 2-Tier Promotion & Relegation across EVERY active nation (Europe & Asia!)
    for (const nid of next.activeNations) {
      const nation = getNationById(nid);
      const t1Meta = nation.tier1;
      const t2Meta = nation.tier2;

      const t1Table = getSortedWorldLeagueStandings(next, t1Meta.id);
      if (t1Table[0]?.clubId) seasonChampionClubIds.add(t1Table[0].clubId);
      const swapCount = Math.max(1, t1Meta.directRelegation + (t1Meta.relegationPlayoff > 0 ? 1 : 0));

      const relegatedIds = t1Table.slice(-swapCount).map((r) => r.clubId);
      let promotedIds: string[] = [];

      if (t2Meta.hasGroups) {
        // Grouped Tier 2 (e.g. Indonesia Liga 2 West/East): both group winners + best runner-up
        const westTable = getSortedWorldLeagueStandings(next, t2Meta.id, 'WEST');
        const eastTable = getSortedWorldLeagueStandings(next, t2Meta.id, 'EAST');
        if (westTable[0]?.clubId) seasonChampionClubIds.add(westTable[0].clubId);
        if (eastTable[0]?.clubId) seasonChampionClubIds.add(eastTable[0].clubId);
        const bestRunnerUp =
          (westTable[1]?.points ?? 0) >= (eastTable[1]?.points ?? 0)
            ? westTable[1]?.clubId
            : eastTable[1]?.clubId;
        promotedIds = [westTable[0]?.clubId, eastTable[0]?.clubId, bestRunnerUp]
          .filter(Boolean)
          .slice(0, swapCount) as string[];
      } else {
        const t2Table = getSortedWorldLeagueStandings(next, t2Meta.id);
        if (t2Table[0]?.clubId) seasonChampionClubIds.add(t2Table[0].clubId);
        promotedIds = t2Table.slice(0, swapCount).map((r) => r.clubId);
      }

      relegatedIds.forEach((cid, idx) => {
        seasonRelegatedClubIds.add(cid);
        const c = next.clubs[cid];
        if (!c) return;
        c.worldLeagueId = t2Meta.id;
        c.division = 2;
        c.tier = 'LIGA_2';
        c.group = t2Meta.hasGroups ? (idx % 2 === 0 ? 'WEST' : 'EAST') : 'NATIONAL';
        c.reputation = Math.max(45, c.reputation - 3);

        // Parachute payment & gradual Tier 2 wage structure step-down
        const repScale = clamp(0.55 + ((c.reputation - 50) / 50) * 0.85, 0.5, 1.45);
        const parachute = eurToBase(
          Math.round(Math.min(t1Meta.baseBudgetEur * 0.22, t2Meta.baseBudgetEur * 1.15)),
        );
        c.finances.balance += parachute;
        c.finances.transferBudget += Math.round(parachute * 0.35);

        const t2AvgWeeklyWage = eurToBase(Math.round((t2Meta.baseWageAnnualEur / 52) / 22));
        let clubWeeklyPayroll = 0;
        Object.values(next.players).forEach((p) => {
          if (p.clubId !== cid || p.isAcademy) return;
          // Realistic 12% relegation wage-drop clause for senior earners above Tier 2 average
          if (p.age >= 21 && (p.wageWeekly ?? 0) > t2AvgWeeklyWage * 1.15) {
            p.wageWeekly = Math.max(
              Math.round(t2AvgWeeklyWage * 0.9),
              Math.round((p.wageWeekly ?? 0) * 0.88),
            );
          }
          clubWeeklyPayroll += p.wageWeekly ?? 0;
        });

        const t2TargetWeeklyBudget = eurToBase(Math.round((t2Meta.baseWageAnnualEur / 52) * repScale));
        c.finances.wageBudgetWeekly = Math.max(
          Math.round(clubWeeklyPayroll * 0.95),
          Math.round(c.finances.wageBudgetWeekly * 0.78),
          t2TargetWeeklyBudget,
        );
        sanitizeClubFinances(c);
        if (cid === next.userClubId) wasRelegated = true;
      });

      promotedIds.forEach((cid) => {
        const c = next.clubs[cid];
        if (!c) return;
        c.worldLeagueId = t1Meta.id;
        c.division = 1;
        c.tier = 'LIGA_1';
        c.group = 'NATIONAL';
        c.reputation = Math.min(94, c.reputation + 4);
        const repScale = clamp(0.55 + ((c.reputation - 50) / 50) * 0.85, 0.5, 1.5);
        const promoBonus = eurToBase(Math.round(t1Meta.baseBudgetEur * 0.45));
        c.finances.transferBudget += promoBonus;
        c.finances.balance += Math.round(promoBonus * 1.4);

        // Lift Tier 1 weekly wage budget so newly promoted clubs (incl. user) can compete & retain talent
        let clubWeeklyPayroll = 0;
        Object.values(next.players).forEach((p) => {
          if (p.clubId !== cid || p.isAcademy) return;
          clubWeeklyPayroll += p.wageWeekly ?? 0;
        });
        const t1FloorWeeklyBudget = eurToBase(
          Math.round((t1Meta.baseWageAnnualEur / 52) * repScale * 0.65),
        );
        c.finances.wageBudgetWeekly = Math.max(
          c.finances.wageBudgetWeekly,
          t1FloorWeeklyBudget,
          Math.round(clubWeeklyPayroll * 1.22),
        );
        sanitizeClubFinances(c);
        if (cid === next.userClubId) wasPromoted = true;
      });

      // Rebalance West/East groups if Tier 2 uses groups
      if (t2Meta.hasGroups) {
        const t2Clubs = Object.values(next.clubs).filter((c) => c.worldLeagueId === t2Meta.id);
        const half = Math.ceil(t2Clubs.length / 2);
        t2Clubs.forEach((c, idx) => {
          c.group = idx < half ? 'WEST' : 'EAST';
        });
      }
    }

    // Update userLeagueId to follow user club's new division after promotion/relegation!
    next.userLeagueId = next.clubs[next.userClubId].worldLeagueId;
  } else {
    // Legacy Indonesian 3-tier promotion & relegation
    const l1Table = getSortedStandings(next, 'LIGA_1', 'NATIONAL');
    const l2West = getSortedStandings(next, 'LIGA_2', 'WEST');
    const l2East = getSortedStandings(next, 'LIGA_2', 'EAST');
    const l3West = getSortedStandings(next, 'LIGA_NUSANTARA', 'WEST');
    const l3East = getSortedStandings(next, 'LIGA_NUSANTARA', 'EAST');
    championHeadlineName = l1Table[0]?.club.name ?? 'Liga 1 Champion';

    const l1Relegated = l1Table.slice(-3).map((e) => e.clubId);
    const l2RunnerUpPromo =
      (l2West[1]?.points ?? 0) >= (l2East[1]?.points ?? 0) ? l2West[1]?.clubId : l2East[1]?.clubId;
    const l2Promoted = [l2West[0]?.clubId, l2East[0]?.clubId, l2RunnerUpPromo].filter(Boolean) as string[];
    const l2Relegated = [
      l2West[l2West.length - 1]?.clubId,
      l2East[l2East.length - 1]?.clubId,
      (l2West[l2West.length - 2]?.points ?? 99) <= (l2East[l2East.length - 2]?.points ?? 99)
        ? l2West[l2West.length - 2]?.clubId
        : l2East[l2East.length - 2]?.clubId,
    ].filter(Boolean) as string[];
    const l3RunnerUpPromo =
      (l3West[1]?.points ?? 0) >= (l3East[1]?.points ?? 0) ? l3West[1]?.clubId : l3East[1]?.clubId;
    const l3Promoted = [l3West[0]?.clubId, l3East[0]?.clubId, l3RunnerUpPromo].filter(Boolean) as string[];

    l1Relegated.forEach((id, idx) => {
      const c = next.clubs[id];
      if (!c) return;
      c.tier = 'LIGA_2';
      c.group = idx % 2 === 0 ? 'WEST' : 'EAST';
      if (id === next.userClubId) wasRelegated = true;
    });
    l2Promoted.forEach((id) => {
      const c = next.clubs[id];
      if (!c) return;
      c.tier = 'LIGA_1';
      c.group = 'NATIONAL';
      c.reputation = Math.min(92, c.reputation + 5);
      c.finances.transferBudget += 3_200_000_000;
      c.finances.balance += 5_500_000_000;
    });
    l2Relegated.forEach((id, idx) => {
      const c = next.clubs[id];
      if (!c) return;
      c.tier = 'LIGA_NUSANTARA';
      c.group = idx % 2 === 0 ? 'WEST' : 'EAST';
      if (id === next.userClubId) wasRelegated = true;
    });
    l3Promoted.forEach((id, idx) => {
      const c = next.clubs[id];
      if (!c) return;
      c.tier = 'LIGA_2';
      c.group = idx % 2 === 0 ? 'WEST' : 'EAST';
      c.reputation = Math.min(80, c.reputation + 5);
      c.finances.transferBudget += 1_100_000_000;
      c.finances.balance += 2_000_000_000;
    });

    const userRankTable =
      userPrevTier === 'LIGA_1'
        ? l1Table
        : userPrevTier === 'LIGA_2'
        ? userPrevGroup === 'WEST'
          ? l2West
          : l2East
        : userPrevGroup === 'WEST'
        ? l3West
        : l3East;
    userTableLength = Math.max(10, userRankTable.length);
    userFinalRank = Math.max(1, userRankTable.findIndex((r) => r.clubId === next.userClubId) + 1);
    wasPromoted = l2Promoted.includes(next.userClubId) || l3Promoted.includes(next.userClubId);
  }

  const userClub = next.clubs[next.userClubId];

  // End-of-Season Merit TV Rights + League Position Prize Money (globally calibrated!)
  const leagueEconScale = userPrevLeagueId
    ? Math.max(0.45, getLeagueMeta(userPrevLeagueId).baseWageAnnualEur / 2_100_000)
    : 1;
  const participatedContinental = isClubInAsianCompetition(userClub, next);
  const tvMerit = computeEndOfSeasonMeritTvPayout(
    userPrevTier,
    userFinalRank,
    userTableLength,
    participatedContinental,
    userPrevClub,
  );
  const scaledTvTotal = tvMerit.total;
  const prizeBase = Math.round(
    (userPrevTier === 'LIGA_1'
      ? userFinalRank === 1
        ? 5_000_000_000
        : userFinalRank <= 4
        ? 2_800_000_000
        : 1_400_000_000
      : userFinalRank <= 3
      ? 1_500_000_000
      : 650_000_000) * leagueEconScale,
  );

  userClub.finances.balance += prizeBase + scaledTvTotal;
  userClub.finances.transferBudget += Math.round((prizeBase + scaledTvTotal * 0.5) * 0.35);
  userClub.finances.ledger.unshift(
    {
      id: `led_tvmerit_s${next.season}`,
      date: next.currentDate,
      category: 'Broadcast',
      descriptionId: `Hak siar Merit TV akhir musim ${next.season} (Peringkat #${userFinalRank})`,
      descriptionEn: `Season ${next.season} Merit TV payout (Rank #${userFinalRank})`,
      amount: scaledTvTotal,
    },
    {
      id: `led_prize_s${next.season}`,
      date: next.currentDate,
      category: 'Prize',
      descriptionId: `Hadiah posisi liga musim ${next.season} (Peringkat #${userFinalRank})`,
      descriptionEn: `Season ${next.season} league position prize money (Rank #${userFinalRank})`,
      amount: prizeBase,
    },
  );

  const wonAnyCup = Boolean(
    Object.values(next.cups ?? {}).some((c) => c?.championClubId === next.userClubId) ||
      next.preSeason?.pialaPresiden?.championClubId === next.userClubId,
  );
  evaluateEndOfSeasonSponsors(next, userFinalRank, wonAnyCup, wasPromoted);

  // Finalize End-of-Season Awards (POTY, Golden Boot, Playmaker, Manager of the Season) across all 11 leagues BEFORE stats reset
  finalizeSeasonAwardsForAllLeagues(next, career.season, next.currentDate);

  // Age players, reset season stats & suspensions, add new youth intake
  next.season += 1;
  userClub.finances.seasonBroadcastStats = {
    season: next.season,
    equalShareReceived: 0,
    liveTvMatches: 0,
    liveTvRevenue: 0,
    meritTvProjected: 0,
    meritTvReceived: 0,
    continentalTvRevenue: 0,
  };
  next.currentWeek = 1;
  const newStartDate = `${2025 + next.season}-07-06`;
  const newKickoffDate = `${2025 + next.season}-08-08`;
  next.currentDate = newStartDate;
  next.transferWindowOpen = true;
  next.deadlineDayActive = false;
  next.fifaBreakActive = false;

  // Settle end-of-season loan agreements (return loans & trigger mandatory buys)
  settleEndOfSeasonLoans(next);

  Object.values(next.players).forEach((p) => {
    // Archive completed season stats into careerHistory before resetting
    if (p.seasonStats.apps > 0) {
      const pClub = p.clubId ? next.clubs[p.clubId] : null;
      const finishedSeason = next.season - 1;
      const startYr = 2025 + finishedSeason;
      const leagueLabel = pClub?.worldLeagueId
        ? getLeagueMeta(pClub.worldLeagueId)?.shortName ?? pClub.tier
        : pClub?.tier === 'LIGA_1'
        ? 'Division 1'
        : 'Division 2';
      const avgRating =
        p.seasonStats.ratingCount > 0
          ? Number((p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2))
          : 6.7;
      if (!p.careerHistory) p.careerHistory = [];
      p.careerHistory.push({
        season: finishedSeason,
        seasonLabel: `${startYr}/${String((startYr + 1) % 100).padStart(2, '0')}`,
        clubName: pClub?.name ?? 'Free Agent',
        leagueLabel,
        apps: p.seasonStats.apps,
        goals: p.seasonStats.goals,
        assists: p.seasonStats.assists,
        avgRating,
        motmCount: p.seasonStats.motmCount,
      });
    }
    const prevSeasonApps = (p.seasonStats?.apps ?? 0) + (p.loanSeasonStats?.apps ?? 0);
    p.age += 1;
    applySeasonEndAgingCurve(p, prevSeasonApps);
    p.contractYears = Math.max(1, p.contractYears - 1);
    const valClub = p.clubId ? next.clubs[p.clubId] : undefined;
    // Realistic AI contract renewals so real clubs retain core starters and high-upside youth
    if (
      valClub &&
      valClub.id !== next.userClubId &&
      !p.isLoanedOut &&
      !p.transferListed &&
      p.contractYears <= 1
    ) {
      const clubRep = valClub.reputation || 65;
      const isCoreStarter = p.ca >= clubRep - 4;
      const isBrightYouth = p.age <= 24 && p.dynamicPa >= clubRep + 2;
      const isRealRetained = Boolean(p.isRealDatabasePlayer) && p.ca >= clubRep - 6;
      const agingFringe = p.age >= 33 && p.ca < clubRep - 2;
      if (!agingFringe && (isCoreStarter || isBrightYouth || isRealRetained)) {
        const seed =
          p.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) + next.season * 17;
        const roll = Math.abs(seed) % 100;
        const renewChance = p.age >= 33 ? 52 : isBrightYouth ? 84 : isCoreStarter ? 78 : 65;
        if (roll < renewChance) {
          p.contractYears =
            p.age <= 25
              ? roll % 2 === 0
                ? 4
                : 3
              : p.age <= 29
              ? roll % 2 === 0
                ? 3
                : 2
              : p.age <= 32
              ? 2
              : p.ca >= clubRep + 1
              ? 2
              : 1;
          const targetWage = calculateClubAwareWeeklyWage(p.ca, valClub);
          if (p.wageWeekly > 0) {
            p.wageWeekly = Math.round(
              clamp(targetWage, p.wageWeekly * 0.85, p.wageWeekly * 1.15),
            );
          } else {
            p.wageWeekly = targetWage;
          }
        }
      }
    }
    p.marketValue = calculateMarketValue(p.ca, p.dynamicPa, p.age, valClub?.tier ?? null, p.contractYears);
    p.fitness = 96;
    p.injuryDays = 0;
    p.yellowCardsLeague = 0;
    p.suspendedMatches = 0;
    p.onInternationalDuty = false;
    p.loanSeasonStats = undefined;
    p.youthSeasonStats = { apps: 0, goals: 0, assists: 0, ratingSum: 0, ratingCount: 0, cleanSheets: 0 };
    p.seasonStats = {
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
      motmCount: 0,
      potwCount: 0,
    };
  });

  // Fresh U-19 youth intake for user club
  const existingNames = new Set(Object.values(next.players).map((p) => p.name.toLowerCase().replace(/[^a-z0-9]/g, '')));
  for (let i = 0; i < 3; i++) {
    const prospect = createYouthProspect(userClub, i + 10 + next.season * 97, existingNames);
    next.players[prospect.id] = prospect;
  }

  // Award League Champion trophy to Manager Career if user finished #1
  if (next.managerCareer && userFinalRank === 1) {
    const leagueLabel = userPrevLeagueId
      ? getLeagueMeta(userPrevLeagueId).name
      : userPrevTier === 'LIGA_1'
      ? 'Division 1'
      : 'Division 2';
    next.managerCareer.trophies.unshift({
      id: `trophy_${userPrevLeagueId ?? userPrevTier}_s${next.season - 1}`,
      season: next.season - 1,
      competitionId: userPrevLeagueId ?? userPrevTier,
      titleId: `Juara ${leagueLabel}`,
      titleEn: `${leagueLabel} Champion`,
      clubId: userClub.id,
      clubName: userClub.name,
      date: newStartDate,
    });
    next.managerCareer.reputation = Math.min(100, next.managerCareer.reputation + 6);
    const lastStint = next.managerCareer.stints[next.managerCareer.stints.length - 1];
    if (lastStint) lastStint.trophies += 1;
  }

  // Complete Bosman Free Pre-Contract arrivals effective for this new season
  const remainingPreContracts = [];
  for (const pc of next.preContracts ?? []) {
    if (pc.effectiveSeason <= next.season) {
      const pl = next.players[pc.playerId];
      const toClub = next.clubs[pc.toClubId];
      if (pl && toClub) {
        const oldClubId = pl.clubId;
        const fromClub = oldClubId ? next.clubs[oldClubId] : undefined;
        const fromClubName = fromClub?.name ?? 'Free Agent';
        if (fromClub && oldClubId !== pc.toClubId) {
          fromClub.tactics.slots = fromClub.tactics.slots.map((sl) =>
            sl.playerId === pl.id ? { ...sl, playerId: null } : sl,
          );
          fromClub.tactics.benchIds = (fromClub.tactics.benchIds ?? []).filter((id) => id !== pl.id);
          if (Array.isArray(fromClub.registeredPlayerIds)) {
            fromClub.registeredPlayerIds = fromClub.registeredPlayerIds.filter((id) => id !== pl.id);
          }
        }
        pl.clubId = pc.toClubId;
        pl.shirtNumber = assignUniqueShirtNumber(next.players, pc.toClubId, pl.position, pl.shirtNumber, pl.id);
        pl.isForeign = isPlayerForeignForClub(pl, toClub);
        pl.contractYears = pc.contractYears;
        pl.wageWeekly = pc.wageWeekly;
        pl.transferListed = false;
        pl.loanListed = false;
        pl.isLoanedOut = false;
        pl.loanedFromClubId = null;
        pl.activeLoanId = null;
        pl.transferLockedUntilWindowEnd = true;
        pl.morale = Math.min(100, pl.morale + 10);
        purgeCompetingOffersForPlayer(next, pl.id);
        if (
          Array.isArray(toClub.registeredPlayerIds) &&
          !toClub.registeredPlayerIds.includes(pl.id) &&
          toClub.registeredPlayerIds.length < 25
        ) {
          toClub.registeredPlayerIds = [...toClub.registeredPlayerIds, pl.id];
        }
        if (pc.toClubId === next.userClubId) {
          next.shortlistIds = (next.shortlistIds ?? []).filter((id) => id !== pl.id);
        }
        next.transferFeed.unshift({
          id: `tf_bosman_arrive_${pc.id}`,
          date: newStartDate,
          type: 'FreeTransfer',
          playerId: pl.id,
          playerName: pl.name,
          playerPosition: pl.position,
          fromClubName,
          toClubName: toClub.name,
          fee: 0,
          noteId: `${pl.name} resmi bergabung GRATIS ke ${toClub.name} lewat Pra-Kontrak Bosman!`,
          noteEn: `${pl.name} officially joins ${toClub.name} on a FREE Bosman Pre-Contract!`,
        });
      }
    } else {
      remainingPreContracts.push(pc);
    }
  }
  next.preContracts = remainingPreContracts;

  // World Managers Annual Lifecycle: trophies, aging (+1), 67+ retirement, player->coach regens (2-3), & vacancy hiring
  processSeasonEndWorldManagers(next, newStartDate, seasonChampionClubIds, seasonRelegatedClubIds);

  // Reset standings across all leagues & generate new season fixtures + fresh Cups + Living Academy
  Object.keys(next.standings).forEach((clubId) => {
    next.standings[clubId] = {
      clubId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      points: 0,
      form: [],
    };
  });
  if (next.isGlobalWorld && next.activeNations) {
    const freshWorld: Partial<Record<WorldLeagueId, StandingEntry[]>> = {};
    for (const nid of next.activeNations) {
      const nat = getNationById(nid);
      for (const lid of [nat.tier1.id, nat.tier2.id] as WorldLeagueId[]) {
        freshWorld[lid] = Object.values(next.clubs)
          .filter((c) => c.worldLeagueId === lid)
          .map((c) => ({
            clubId: c.id,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            gf: 0,
            ga: 0,
            points: 0,
            form: [],
          }));
      }
    }
    next.worldStandings = freshWorld;
  }
  next.asianStandings = buildInitialAsianStandings(next.clubs);
  next.fixtures = generateAllTierFixtures(
    next.clubs,
    next.season,
    newKickoffDate,
    next.isGlobalWorld ? next.userLeagueId : undefined,
  );
  next.cups = generateSeasonCups(next.clubs, next.season, newKickoffDate, next.userClubId, next.fixtures);
  enforceMinimumFixtureSpacing(next.fixtures, next.cups, 3);
  next.preSeason = generateSeasonPreSeason(next.clubs, next.season, newStartDate, newKickoffDate, next.userClubId);
  applyStrictPreSeasonSharpnessReset(next);
  // Reset seasonal set-piece stats & stabilize multi-season AI club budgets
  const seasonalClubWages = new Map<string, number>();
  for (const pl of Object.values(next.players)) {
    if (pl.clubId && !pl.isAcademy) {
      seasonalClubWages.set(pl.clubId, (seasonalClubWages.get(pl.clubId) ?? 0) + (pl.wageWeekly ?? 0));
    }
  }
  Object.values(next.clubs).forEach((c) => {
    if (c.setPieceTakers) {
      c.setPieceTakers.seasonStats = {
        cornersTaken: 0,
        cornerGoals: 0,
        freeKicksTaken: 0,
        freeKickGoals: 0,
        penaltiesTaken: 0,
        penaltyGoals: 0,
        setPieceGoalsConceded: 0,
        setPieceXgFor: 0,
      };
    }
    if (c.id !== next.userClubId) {
      const mFin = computeClubMonthlyFinanceBreakdown(c, next);
      const seasonalMeritInjection = Math.round(mFin.broadcastEqualMonthly * 2.8 + mFin.sponsorMonthly * 1.5);
      c.finances.balance = Math.max(eurToBase(200_000), c.finances.balance + seasonalMeritInjection);
      const targetTransferBudget = Math.round(c.finances.balance * (c.tier === 'LIGA_1' ? 0.35 : 0.28));
      c.finances.transferBudget = Math.max(
        eurToBase(c.tier === 'LIGA_1' ? 250_000 : 80_000),
        Math.min(targetTransferBudget, Math.round(mFin.broadcastEqualMonthly * 18)),
      );
      const curWages = seasonalClubWages.get(c.id) ?? c.finances.wageBudgetWeekly * 0.8;
      c.finances.wageBudgetWeekly = Math.max(
        curWages,
        Math.round(((mFin.sponsorMonthly + mFin.broadcastEqualMonthly + mFin.merchandiseMonthly) / 4.33) * 0.72),
      );
      sanitizeClubFinances(c);
    }
  });
  if (next.userNationId) {
    next.globalYouthLeague = generateGlobalYouthLeagueForSeason(
      next.clubs,
      next.userNationId,
      next.userClubId,
      next.season,
      newKickoffDate,
    );
  }
  if (!next.isGlobalWorld || next.userNationId === 'IDN') {
    next.youthCompetitions = generateYouthCompetitionsForSeason(next.season, next.clubs, next.userClubId, newKickoffDate);
  }
  next.youthIntake = generateAnnualYouthIntakeClass(next);
  next.sponsorOffers = generateSponsorOffers(userClub, next.season, newStartDate, 0);

  const newLeagueName = userClub.worldLeagueId ? getLeagueMeta(userClub.worldLeagueId).name : userClub.tier;
  const promoNoteId = wasPromoted
    ? ` SELAMAT! ${userClub.name} resmi PROMOSI ke ${newLeagueName}!`
    : wasRelegated
    ? ` ${userClub.name} harus berjuang bangkit kembali dari ${newLeagueName} musim ini.`
    : '';
  const promoNoteEn = wasPromoted
    ? ` CONGRATULATIONS! ${userClub.name} won PROMOTION to ${newLeagueName}!`
    : wasRelegated
    ? ` ${userClub.name} will battle to bounce straight back from ${newLeagueName} this season.`
    : '';

  next.inbox.unshift({
    id: `msg_newseason_${next.season}`,
    date: newStartDate,
    read: false,
    category: 'Board',
    titleId: `Musim ${2025 + next.season}/${String(2026 + next.season).slice(-2)} Dimulai!`,
    titleEn: `Season ${2025 + next.season}/${String(2026 + next.season).slice(-2)} Begins!`,
    bodyId: `${championHeadlineName} menjuarai liga musim lalu. Promosi & degradasi 2 kasta di seluruh negara aktif telah ditetapkan.${promoNoteId} Tiga talenta muda baru bergabung ke Akademi U-19 ${userClub.name}!`,
    bodyEn: `${championHeadlineName} lifted the league title last season. 2-tier promotion & relegation across all active nations is complete.${promoNoteEn} Three fresh prospects have joined ${userClub.name}'s U-19 Academy!`,
  });

  // Deliver Assistant Manager's Pre-Season Philosophy Tactical Blueprint (requires explicit Manager approval)
  next.inbox.unshift(buildPhilosophyBlueprintInboxMessage(next, 'PRESEASON'));

  // Rolling history pruning on season rollover: cap news (30), transfers (100), archive 2D match logs
  pruneCareerHistoryOnRollover(next);

  next.savedAt = new Date().toISOString();
  return next;
}

export interface EndOfSeasonGalaPayload {
  season: number;
  seasonLabel: string;
  competitionId: AwardCompetitionId;
  userClubId: string;
  userClubName: string;
  championClubId: string | null;
  championClubName: string;
  userRank: number;
  userRecord: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    points: number;
  };
  biggestWin: {
    opponentName: string;
    scoreline: string;
    date: string;
    margin: number;
  } | null;
  userTopScorer: {
    playerId: string;
    name: string;
    goals: number;
    assists: number;
  } | null;
  seasonAward: SeasonAwardEntry | null;
  otherLeagueAwards: SeasonAwardEntry[];
  cupAwards: CupTournamentAwardEntry[];
  trophiesWonThisSeason: Array<{ titleId: string; titleEn: string }>;
  isReplay: boolean;
}

function buildSeasonLabel(season: number): string {
  const startYr = 2025 + season;
  return `${startYr}/${String(startYr + 1).slice(-2)}`;
}

/**
 * Prepares the End-of-Season Gala Ceremony payload & finalizes all 11 leagues' end-of-season awards
 * BEFORE `startNextSeason` resets player statistics and league standings.
 */
export function prepareEndOfSeasonGala(career: CareerState): {
  finalizedCareer: CareerState;
  payload: EndOfSeasonGalaPayload;
} {
  const next: CareerState = fastCloneCareer(career);
  const userClub = next.clubs[next.userClubId];

  // Finish any remaining non-user league matches so standings & Golden Boot are 100% final
  const galaRemainingFix = next.fixtures.filter((f) => !f.played);
  const galaPlayersByClub = galaRemainingFix.length > 0 ? indexPlayersByClub(next.players) : undefined;
  const galaLastMatchByClub = galaRemainingFix.length > 0 ? buildLastPlayedMatchDateByClubMap(next, next.currentDate) : undefined;
  galaRemainingFix.forEach((f) => {
    const hc = next.clubs[f.homeClubId];
    const ac = next.clubs[f.awayClubId];
    if (!hc || !ac) return;
    const res = quickSimMatch(f, hc, ac, next.players, galaPlayersByClub, galaLastMatchByClub ? {
      homeRestDays: getRestDaysFromLastMatchMap(galaLastMatchByClub, f.homeClubId, f.date || next.currentDate, 7),
      awayRestDays: getRestDaysFromLastMatchMap(galaLastMatchByClub, f.awayClubId, f.date || next.currentDate, 7),
    } : undefined);
    f.played = true;
    f.homeGoals = res.homeGoals;
    f.awayGoals = res.awayGoals;
    if (galaLastMatchByClub) recordPlayedMatchDate(galaLastMatchByClub, f.homeClubId, f.awayClubId, f.date || next.currentDate);
    applyQuickSimPhysicalEffects(next.players, res, f, {
      homeClubId: f.homeClubId,
      awayClubId: f.awayClubId,
      playersByClub: galaPlayersByClub,
    });
    applyQuickSimInjuryEffects(next.players, res, f, {
      date: f.date || next.currentDate,
      season: next.season,
      fixtureId: f.id,
      userClubId: next.userClubId,
      inbox: next.inbox,
    });
    updateStandingPair(next.standings, f.homeClubId, f.awayClubId, res.homeGoals, res.awayGoals);
      res.scorers.forEach((sc) => {
        const sp = next.players[sc.playerId];
        if (sp) sp.seasonStats.goals += 1;
        if (sc.assistId && next.players[sc.assistId]) {
          next.players[sc.assistId].seasonStats.assists += 1;
        }
      });
      res.participants.forEach((pt) => {
        const pp = next.players[pt.playerId];
        if (!pp) return;
        pp.seasonStats.apps += 1;
        pp.seasonStats.ratingSum = Number((pp.seasonStats.ratingSum + pt.rating).toFixed(2));
        pp.seasonStats.ratingCount += 1;
        if (pt.cleanSheet) pp.seasonStats.cleanSheets += 1;
      });
    });

  // Finalize season awards across all 11 leagues (idempotent by awardId)
  finalizeSeasonAwardsForAllLeagues(next, next.season, next.currentDate);

  const userTable = getSortedStandings(next, userClub.tier, userClub.tier === 'LIGA_1' ? 'NATIONAL' : userClub.group);
  const championEntry = userTable[0] ?? null;
  const userIdx = userTable.findIndex((r) => r.clubId === next.userClubId);
  const userRow = userIdx >= 0 ? userTable[userIdx] : null;

  // Biggest victory of the season for user's highlight reel
  let biggestWin: EndOfSeasonGalaPayload['biggestWin'] = null;
  for (const m of next.matchRecords) {
    const isHome = m.homeClubId === next.userClubId;
    const isAway = m.awayClubId === next.userClubId;
    if (!isHome && !isAway) continue;
    const gf = isHome ? m.homeGoals : m.awayGoals;
    const ga = isHome ? m.awayGoals : m.homeGoals;
    const margin = gf - ga;
    if (margin > 0 && (!biggestWin || margin > biggestWin.margin || (margin === biggestWin.margin && gf > 0))) {
      const oppId = isHome ? m.awayClubId : m.homeClubId;
      biggestWin = {
        opponentName: next.clubs[oppId]?.name ?? oppId,
        scoreline: isHome ? `${gf}-${ga}` : `${gf}-${ga} (A)`,
        date: m.date,
        margin,
      };
    }
  }

  const userSquadScorer = Object.values(next.players)
    .filter((p) => p.clubId === next.userClubId && !p.isAcademy)
    .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals || b.seasonStats.assists - a.seasonStats.assists)[0];

  const allSeasonAwards = (next.awards?.seasonAwards ?? []).filter((a) => a.season === next.season);
  const primaryAward = allSeasonAwards.find((a) => a.competitionId === userClub.tier) ?? allSeasonAwards[0] ?? null;
  const otherAwards = allSeasonAwards.filter((a) => a.id !== primaryAward?.id);
  const cupAwards = (next.awards?.cupAwards ?? []).filter((c) => c.season === next.season);

  const trophiesWonThisSeason: Array<{ titleId: string; titleEn: string }> = [];
  if (championEntry?.clubId === next.userClubId) {
    const leagueName = userClub.worldLeagueId
      ? getLeagueMeta(userClub.worldLeagueId)?.name
      : undefined;
    trophiesWonThisSeason.push({
      titleId: leagueName
        ? `Juara ${leagueName}`
        : userClub.tier === 'LIGA_1'
        ? 'Juara Divisi Utama'
        : userClub.tier === 'LIGA_2'
        ? 'Juara Divisi 2'
        : 'Juara Divisi 3',
      titleEn: leagueName
        ? `${leagueName} Champion`
        : userClub.tier === 'LIGA_1'
        ? 'Top Division Champion'
        : userClub.tier === 'LIGA_2'
        ? 'Second Division Champion'
        : 'Third Division Champion',
    });
  }
  for (const cup of Object.values(next.cups ?? {})) {
    if (cup && cup.championClubId === next.userClubId) {
      trophiesWonThisSeason.push({
        titleId: `Juara ${cup.nameId}`,
        titleEn: `${cup.nameEn} Champion`,
      });
    }
  }
  if (next.preSeason?.pialaPresiden?.championClubId === next.userClubId) {
    const pp = next.preSeason.pialaPresiden;
    trophiesWonThisSeason.push({
      titleId: `Juara ${pp.nameId || 'Piala Pramusim'}`,
      titleEn: `${pp.nameEn || 'Pre-Season Cup'} Champion`,
    });
  }

  return {
    finalizedCareer: next,
    payload: {
      season: next.season,
      seasonLabel: buildSeasonLabel(next.season),
      competitionId: userClub.tier,
      userClubId: userClub.id,
      userClubName: userClub.name,
      championClubId: championEntry?.clubId ?? null,
      championClubName: championEntry?.club.name ?? userClub.name,
      userRank: userIdx >= 0 ? userIdx + 1 : 1,
      userRecord: {
        played: userRow?.played ?? 0,
        won: userRow?.won ?? 0,
        drawn: userRow?.drawn ?? 0,
        lost: userRow?.lost ?? 0,
        gf: userRow?.gf ?? 0,
        ga: userRow?.ga ?? 0,
        points: userRow?.points ?? 0,
      },
      biggestWin,
      userTopScorer: userSquadScorer
        ? {
            playerId: userSquadScorer.id,
            name: userSquadScorer.name,
            goals: userSquadScorer.seasonStats.goals,
            assists: userSquadScorer.seasonStats.assists,
          }
        : null,
      seasonAward: primaryAward,
      otherLeagueAwards: otherAwards,
      cupAwards,
      trophiesWonThisSeason,
      isReplay: false,
    },
  };
}

/**
 * Reconstructs a Gala Ceremony payload from archived season awards so managers can
 * replay any completed season's ceremony from Competitions -> Awards.
 */
export function buildReplayGalaPayload(
  career: CareerState,
  seasonNumber: number,
  preferredCompetitionId?: AwardCompetitionId,
): EndOfSeasonGalaPayload | null {
  const allSeasonAwards = (career.awards?.seasonAwards ?? []).filter((a) => a.season === seasonNumber);
  if (allSeasonAwards.length === 0) return null;
  const userClub = career.clubs[career.userClubId];
  const compId = preferredCompetitionId ?? userClub.tier;
  const primaryAward =
    allSeasonAwards.find((a) => a.competitionId === compId) ??
    allSeasonAwards.find((a) => a.competitionId === userClub.tier) ??
    allSeasonAwards[0];
  const otherAwards = allSeasonAwards.filter((a) => a.id !== primaryAward.id);
  const cupAwards = (career.awards?.cupAwards ?? []).filter((c) => c.season === seasonNumber);
  const seasonTrophies = (career.managerCareer?.trophies ?? [])
    .filter((t) => t.season === seasonNumber)
    .map((t) => ({ titleId: t.titleId, titleEn: t.titleEn }));

  return {
    season: seasonNumber,
    seasonLabel: buildSeasonLabel(seasonNumber),
    competitionId: primaryAward.competitionId,
    userClubId: userClub.id,
    userClubName: userClub.name,
    championClubId: primaryAward.managerOfTheSeason.clubId,
    championClubName: primaryAward.managerOfTheSeason.clubName,
    userRank: 0,
    userRecord: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 },
    biggestWin: null,
    userTopScorer: null,
    seasonAward: primaryAward,
    otherLeagueAwards: otherAwards,
    cupAwards,
    trophiesWonThisSeason: seasonTrophies,
    isReplay: true,
  };
}

// Persistent local career storage (IndexedDB primary via localSaveDb + lightweight index cache)
export function listSavedCareers(): CareerSlotMeta[] {
  return listCachedCareerSlots();
}

export function saveCareerToStorage(career: CareerState): void {
  void saveCareerToIndexedDB(career);
}

export async function loadCareerFromStorageAsync(careerId: string): Promise<CareerState | null> {
  return loadCareerFromIndexedDB(careerId);
}

/**
 * Legacy synchronous localStorage loader retained only for backward compatibility.
 * Prefer `loadCareerFromStorageAsync` / `loadCareerFromIndexedDB` (primary IndexedDB store
 * with transparent legacy localStorage migration).
 */
export function loadCareerFromStorage(careerId: string): CareerState | null {
  try {
    const raw = localStorage.getItem(`garuda_career_${careerId}`);
    if (!raw) return null;
    const normalized = normalizeCareerState(JSON.parse(raw) as CareerState);
    if (normalized.activeLoans && normalized.activeLoans.length > 0) {
      normalized.activeLoans = deduplicateActiveLoans(normalized.activeLoans, normalized.players);
    }
    return normalized;
  } catch {
    return null;
  }
}

export function deleteCareerFromStorage(careerId: string): void {
  void deleteCareerFromIndexedDB(careerId);
}

// ============================================================================
// FM PC CORE LOOP: URGENT "MUST RESPOND" INBOX INTERRUPTS & PLAYING TIME TRACKER
// ============================================================================

export type UrgentItemKind =
  | 'INCOMING_OFFER'
  | 'SQUAD_REGISTRATION'
  | 'DEADLINE_DAY'
  | 'PRESS_CONFERENCE'
  | 'SEVERE_INJURY'
  | 'CONTRACT_EXPIRY'
  | 'MATCHDAY';

export interface UrgentManagerItem {
  id: string;
  kind: UrgentItemKind;
  blocking: boolean;
  priority: number; // lower = higher priority
  titleId: string;
  titleEn: string;
  subtitleId: string;
  subtitleEn: string;
  offerId?: string;
  playerId?: string;
  inboxMessageId?: string;
}

export function getUrgentManagerItems(career: CareerState): UrgentManagerItem[] {
  const items: UrgentManagerItem[] = [];
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return items;

  // 1. Pending Incoming Transfer / Loan Offers (only for players still owned & unlocked)
  const pendingOffers = (career.incomingOffers ?? []).filter((o) => {
    if (o.status !== 'PENDING') return false;
    const p = career.players[o.playerId];
    return canExecutePlayerDeal(p, userClub.id, career);
  });
  pendingOffers.forEach((offer) => {
    const p = career.players[offer.playerId];
    const buyer = career.clubs[offer.buyingClubId];
    if (!p || !buyer) return;
    items.push({
      id: `urg_offer_${offer.id}`,
      kind: 'INCOMING_OFFER',
      blocking: true,
      priority: 1,
      titleId: `Tawaran Masuk: ${p.name}`,
      titleEn: `Incoming Offer: ${p.name}`,
      subtitleId: `${buyer.name} mengajukan ${offer.dealType === 'LOAN' ? 'pinjaman' : 'transfer'} resmi — butuh keputusan Anda.`,
      subtitleEn: `${buyer.name} lodged an official ${offer.dealType === 'LOAN' ? 'loan' : 'transfer'} bid — decision required.`,
      offerId: offer.id,
      playerId: p.id,
    });
  });

  // 2. Squad Registration Deadline / Invalid 25-Man Squad during open window
  const regStatus = getSquadRegistrationStatus(career, career.userClubId);
  if (career.transferWindowOpen && !regStatus.valid) {
    items.push({
      id: 'urg_registration',
      kind: 'SQUAD_REGISTRATION',
      blocking: true,
      priority: 2,
      titleId: 'Registrasi Skuad 25 Pemain Belum Sah',
      titleEn: '25-Man Squad Registration Invalid',
      subtitleId: `${regStatus.registeredIds.length}/${regStatus.maxSquad} terdaftar (Asing ${regStatus.foreignRegisteredCount}/${regStatus.maxForeign}).`,
      subtitleEn: `${regStatus.registeredIds.length}/${regStatus.maxSquad} registered (Foreign ${regStatus.foreignRegisteredCount}/${regStatus.maxForeign}).`,
    });
  }

  // 3. Transfer Deadline Day unresolved agent offers
  const unresolvedDeadlineOffers = (career.deadlineDayOffers ?? []).filter((o) => !o.resolved);
  if (career.deadlineDayActive && unresolvedDeadlineOffers.length > 0) {
    const hrsLeft = Math.max(1, 23 - (career.deadlineDayHour ?? 10));
    items.push({
      id: 'urg_deadline_day',
      kind: 'DEADLINE_DAY',
      blocking: true,
      priority: 3,
      titleId: `Deadline Day — ${hrsLeft} Jam Tersisa`,
      titleEn: `Deadline Day — ${hrsLeft}h Remaining`,
      subtitleId: `${unresolvedDeadlineOffers.length} tawaran agen menit akhir menunggu tanggapan.`,
      subtitleEn: `${unresolvedDeadlineOffers.length} last-minute agent offer(s) awaiting response.`,
    });
  }

  // 4. Unread Severe Injury Report (informational / non-blocking so inbox alerts never freeze calendar)
  const inboxList = Array.isArray(career.inbox) ? career.inbox : [];
  const unreadSevereInjury = inboxList.find(
    (m) =>
      m &&
      !m.read &&
      m.category === 'Medical' &&
      ((m.titleEn ?? '').toLowerCase().includes('severe') ||
        (m.titleEn ?? '').toLowerCase().includes('injury') ||
        (m.titleId ?? '').toLowerCase().includes('cedera')),
  );
  if (unreadSevereInjury) {
    const severelyInjuredStarter = Object.values(career.players ?? {}).find(
      (p) => p && p.clubId === career.userClubId && !p.isAcademy && (p.injuryDays ?? 0) >= 14,
    );
    items.push({
      id: `urg_injury_${unreadSevereInjury.id}`,
      kind: 'SEVERE_INJURY',
      blocking: false,
      priority: 4,
      titleId: unreadSevereInjury.titleId,
      titleEn: unreadSevereInjury.titleEn,
      subtitleId: severelyInjuredStarter
        ? `${severelyInjuredStarter.name} absen ~${severelyInjuredStarter.injuryDays} hari. Tinjau medis & rotasi skuad.`
        : unreadSevereInjury.bodyId,
      subtitleEn: severelyInjuredStarter
        ? `${severelyInjuredStarter.name} sidelined ~${severelyInjuredStarter.injuryDays}d. Review medical report & lineup.`
        : unreadSevereInjury.bodyEn,
      playerId: severelyInjuredStarter?.id,
      inboxMessageId: unreadSevereInjury.id,
    });
  }

  // 5. Unread Contract Expiry Warning (advisory / non-blocking so routine contract mail never locks advancing)
  const unreadContractWarning = inboxList.find(
    (m) =>
      m &&
      !m.read &&
      ((m.titleEn ?? '').toLowerCase().includes('contract') ||
        (m.titleId ?? '').toLowerCase().includes('kontrak') ||
        (m.titleEn ?? '').toLowerCase().includes('expir')),
  );
  if (unreadContractWarning) {
    const expiringStar = Object.values(career.players ?? {})
      .filter((p) => p && p.clubId === career.userClubId && !p.isAcademy && (p.contractYears ?? 2) <= 1)
      .sort((a, b) => (b.ca ?? 0) - (a.ca ?? 0))[0];
    items.push({
      id: `urg_contract_${unreadContractWarning.id}`,
      kind: 'CONTRACT_EXPIRY',
      blocking: false,
      priority: 5,
      titleId: unreadContractWarning.titleId,
      titleEn: unreadContractWarning.titleEn,
      subtitleId: expiringStar
        ? `Kontrak ${expiringStar.name} tersisa ≤ 1 tahun — perpanjang sebelum klub lain mendekati (Bosman).`
        : unreadContractWarning.bodyId,
      subtitleEn: expiringStar
        ? `${expiringStar.name} has ≤ 1 year left — renew before rivals approach on a Bosman deal.`
        : unreadContractWarning.bodyEn,
      playerId: expiringStar?.id,
      inboxMessageId: unreadContractWarning.id,
    });
  }

  // 6. Pending Pre/Post-Match Press Conference
  if (career.activePressConference && !career.activePressConference.completed) {
    items.push({
      id: `urg_press_${career.activePressConference.id}`,
      kind: 'PRESS_CONFERENCE',
      blocking: false, // Press conference is optional / delegatable, highlighted in Inbox & Header
      priority: 6,
      titleId: 'Konferensi Pers Menunggu',
      titleEn: 'Press Conference Awaiting',
      subtitleId: 'Media menunggu tanggapan Anda untuk menjaga moral skuad dan kepercayaan dewan.',
      subtitleEn: 'Media await your remarks to influence squad morale and board confidence.',
    });
  }

  // 7. Matchday Today
  const nextFix = getUserNextFixture(career);
  if (nextFix && nextFix.date <= career.currentDate) {
    const oppId = nextFix.homeClubId === career.userClubId ? nextFix.awayClubId : nextFix.homeClubId;
    const opp = career.clubs[oppId];
    items.push({
      id: `urg_match_${nextFix.id}`,
      kind: 'MATCHDAY',
      blocking: false,
      priority: 7,
      titleId: `Hari Pertandingan vs ${opp?.name ?? 'Lawan'}`,
      titleEn: `Matchday vs ${opp?.name ?? 'Opponent'}`,
      subtitleId: nextFix.homeClubId === career.userClubId ? 'Laga Kandang · Siapkan Taktik & XI' : 'Laga Tandang · Siapkan Taktik & XI',
      subtitleEn: nextFix.homeClubId === career.userClubId ? 'Home Fixture · Confirm Tactics & XI' : 'Away Fixture · Confirm Tactics & XI',
    });
  }

  return items.sort((a, b) => a.priority - b.priority);
}

export interface PlayingTimeStatus {
  status: 'SATISFIED' | 'CONCERNED' | 'UNHAPPY';
  promisedRole: SquadRole;
  expectedSharePct: number;
  actualSharePct: number;
  labelId: string;
  labelEn: string;
  detailId: string;
  detailEn: string;
  transferRequestRisk: boolean;
}

const ROLE_EXPECTED_SHARE: Record<SquadRole, number> = {
  StarPlayer: 80,
  ImportantPlayer: 65,
  RegularStarter: 50,
  SquadPlayer: 25,
  ImpactSub: 15,
  Prospect: 5,
};

export function computePlayingTimeStatus(
  player: Player,
  club: Club,
  career: CareerState,
): PlayingTimeStatus {
  const promisedRole: SquadRole = player.squadRole ?? (player.isAcademy ? 'Prospect' : 'SquadPlayer');
  const expectedSharePct = ROLE_EXPECTED_SHARE[promisedRole] ?? 25;
  const clubPlayed = career.standings[club.id]?.played ?? 0;
  const inStartingXI = club.tactics.slots.some((s) => s.playerId === player.id);
  const onBench = club.tactics.benchIds.includes(player.id);

  // Exempt injured, suspended, or internationally absent players from playing-time dissatisfaction
  if (player.injuryDays > 0 || (player.concussionProtocolDays ?? 0) > 0) {
    return {
      status: 'SATISFIED',
      promisedRole,
      expectedSharePct,
      actualSharePct: expectedSharePct,
      labelId: 'Pemulihan Cedera',
      labelEn: 'Recovering (Exempt)',
      detailId: 'Dikecualikan dari evaluasi menit bermain selama masa pemulihan cedera.',
      detailEn: 'Exempt from playing-time dissatisfaction while recovering from injury.',
      transferRequestRisk: false,
    };
  }
  if ((player.suspendedMatches ?? 0) > 0) {
    return {
      status: 'SATISFIED',
      promisedRole,
      expectedSharePct,
      actualSharePct: expectedSharePct,
      labelId: 'Skorsing (Dikecualikan)',
      labelEn: 'Suspended (Exempt)',
      detailId: 'Dikecualikan dari evaluasi menit bermain saat menjalani skorsing.',
      detailEn: 'Exempt from playing-time dissatisfaction while serving suspension.',
      transferRequestRisk: false,
    };
  }
  if (player.onInternationalDuty || player.isAcademy) {
    return {
      status: 'SATISFIED',
      promisedRole,
      expectedSharePct,
      actualSharePct: inStartingXI ? 100 : onBench ? 50 : expectedSharePct,
      labelId: player.onInternationalDuty ? 'Tugas Timnas' : 'Puas',
      labelEn: player.onInternationalDuty ? 'International Duty' : 'Satisfied',
      detailId: player.onInternationalDuty
        ? 'Sedang membela tim nasional.'
        : 'Pemain akademi — puas berkembang bersama tim.',
      detailEn: player.onInternationalDuty
        ? 'Away on international duty.'
        : 'Academy prospect — content developing with the squad.',
      transferRequestRisk: false,
    };
  }

  // Rolling 5-match window evaluation (never penalize after missing just 1 match!)
  const rollingWindow = Array.isArray(player.recentAppearanceWindow)
    ? player.recentAppearanceWindow.slice(-5)
    : [];

  if (rollingWindow.length < 3 && clubPlayed < 4) {
    return {
      status: 'SATISFIED',
      promisedRole,
      expectedSharePct,
      actualSharePct: inStartingXI ? 100 : onBench ? 50 : Math.min(100, expectedSharePct),
      labelId: 'Puas',
      labelEn: 'Satisfied',
      detailId: inStartingXI
        ? 'Starter reguler di XI utama (evaluasi 5 laga berjalan).'
        : 'Evaluasi menit bermain dihitung adil dalam rentang 5 laga terakhir.',
      detailEn: inStartingXI
        ? 'Regularly selected in Starting XI (5-match rolling window).'
        : 'Playing time is evaluated fairly over a rolling 5-match window.',
      transferRequestRisk: false,
    };
  }

  const actualSharePct =
    rollingWindow.length >= 3
      ? Math.round(
          (rollingWindow.reduce((sum, v) => sum + (v > 0 ? 1 : 0), 0) / rollingWindow.length) * 100,
        )
      : Math.min(100, Math.round((player.seasonStats.apps / Math.max(1, clubPlayed)) * 100));
  const windowLabelId = rollingWindow.length >= 3 ? `${rollingWindow.length} laga terakhir` : 'musim ini';
  const windowLabelEn = rollingWindow.length >= 3 ? `last ${rollingWindow.length} fit matches` : 'this season';
  const gap = expectedSharePct - actualSharePct;

  if (gap >= 35 || (promisedRole === 'StarPlayer' && rollingWindow.length >= 4 && actualSharePct < 45 && !inStartingXI)) {
    return {
      status: 'UNHAPPY',
      promisedRole,
      expectedSharePct,
      actualSharePct,
      labelId: 'Tidak Puas',
      labelEn: 'Unhappy',
      detailId: `Tampil ${actualSharePct}% di ${windowLabelId} (janji ≥${expectedSharePct}%). Risiko minta transfer!`,
      detailEn: `Played ${actualSharePct}% of ${windowLabelEn} (promised ≥${expectedSharePct}%). Transfer request risk!`,
      transferRequestRisk: true,
    };
  }

  if (gap >= 18) {
    return {
      status: 'CONCERNED',
      promisedRole,
      expectedSharePct,
      actualSharePct,
      labelId: 'Khawatir Menit',
      labelEn: 'Concerned',
      detailId: `Tampil ${actualSharePct}% di ${windowLabelId} — di bawah ekspektasi peran (${expectedSharePct}%).`,
      detailEn: `Played ${actualSharePct}% of ${windowLabelEn} — below agreed role (${expectedSharePct}%).`,
      transferRequestRisk: false,
    };
  }

  return {
    status: 'SATISFIED',
    promisedRole,
    expectedSharePct,
    actualSharePct,
    labelId: 'Puas',
    labelEn: 'Satisfied',
    detailId: `Tampil ${actualSharePct}% di ${windowLabelId} — memenuhi ekspektasi peran.`,
    detailEn: `Played ${actualSharePct}% of ${windowLabelEn} — meeting agreed playing time.`,
    transferRequestRisk: false,
  };
}

/**
 * Annual World Manager & Coach Regen Lifecycle:
 * - Credits season wins/matches & league champion trophies to AI club managers
 * - Increments all active & free-agent manager ages by +1
 * - Retires AI managers aged 67+ into retiredManagers (preserving Hall of Fame legends)
 * - Converts 2-3 retiring veteran players with high Leadership (14+) into young regen managers (age 35-42)
 * - Maintains the freeAgentManagers pool & fills AI club vacancies with reputation-aligned coaches
 */
function processSeasonEndWorldManagers(
  next: CareerState,
  newStartDate: string,
  seasonChampionClubIds: Set<string>,
  seasonRelegatedClubIds: Set<string>,
): void {
  ensureWorldManagersPopulated(next);
  if (!next.worldManagers) next.worldManagers = {};
  if (!next.freeAgentManagers) next.freeAgentManagers = [];
  if (!next.retiredManagers) next.retiredManagers = [];

  const finishedSeason = Math.max(1, next.season - 1);

  // Build standing lookup across primary standings and worldStandings before reset
  const standingByClub = new Map<string, StandingEntry>();
  for (const [cid, st] of Object.entries(next.standings ?? {})) {
    if (st && st.played > 0) standingByClub.set(cid, st);
  }
  for (const table of Object.values(next.worldStandings ?? {})) {
    if (!Array.isArray(table)) continue;
    for (const st of table) {
      if (st && st.played > 0 && !standingByClub.has(st.clubId)) {
        standingByClub.set(st.clubId, st);
      }
    }
  }

  // Also credit cup winners if available
  for (const cup of Object.values(next.cups ?? {})) {
    if (cup?.championClubId) {
      seasonChampionClubIds.add(cup.championClubId);
    }
  }

  const retiredThisOffseason: WorldManagerProfile[] = [];
  const usedNames = new Set<string>();
  usedNames.add(normalizePlayerNameKey(next.managerName));

  // 1. Update season stats, trophies, age (+1), retirements (67+), & relegation dismissals for active club managers
  const vacantClubIds: string[] = [];
  for (const club of Object.values(next.clubs)) {
    if (club.id === next.userClubId) continue;
    const mgr =
      (club.headCoachId ? next.worldManagers[club.headCoachId] : undefined) ?? club.headCoach;
    if (!mgr) {
      vacantClubIds.push(club.id);
      continue;
    }

    const st = standingByClub.get(club.id);
    if (st) {
      mgr.careerMatches = (mgr.careerMatches ?? 0) + st.played;
      mgr.careerWins = (mgr.careerWins ?? 0) + st.won;
    }
    if (seasonChampionClubIds.has(club.id)) {
      mgr.trophies += 1;
      mgr.reputation = clamp(mgr.reputation + 3, 45, 99);
    } else if (seasonRelegatedClubIds.has(club.id)) {
      mgr.reputation = clamp(mgr.reputation - 3, 40, 99);
    }
    mgr.age += 1;
    mgr.hallOfFamePoints = computeWorldManagerHofPoints(mgr);
    usedNames.add(normalizePlayerNameKey(mgr.name));

    if (mgr.age >= 67) {
      mgr.isRetired = true;
      mgr.retiredSeason = finishedSeason;
      mgr.lastClubName = club.name;
      mgr.clubId = null;
      retiredThisOffseason.push({ ...mgr });
      delete next.worldManagers[mgr.id];
      club.headCoachId = undefined;
      club.headCoach = undefined;
      vacantClubIds.push(club.id);
    } else if (seasonRelegatedClubIds.has(club.id) && Math.random() < 0.65) {
      // Dismissed after relegation -> enters freeAgentManagers pool
      mgr.lastClubName = club.name;
      mgr.clubId = null;
      mgr.clubName = undefined;
      next.freeAgentManagers.push({ ...mgr });
      delete next.worldManagers[mgr.id];
      club.headCoachId = undefined;
      club.headCoach = undefined;
      vacantClubIds.push(club.id);
    } else {
      mgr.clubId = club.id;
      mgr.clubName = club.name;
      next.worldManagers[mgr.id] = mgr;
      club.headCoachId = mgr.id;
      club.headCoach = mgr;
    }
  }

  // 2. Age free-agent managers (+1) & retire those aged 67+
  const activeFreeAgents: WorldManagerProfile[] = [];
  for (const fa of next.freeAgentManagers) {
    fa.age += 1;
    usedNames.add(normalizePlayerNameKey(fa.name));
    if (fa.age >= 67) {
      fa.isRetired = true;
      fa.retiredSeason = finishedSeason;
      fa.clubId = null;
      retiredThisOffseason.push({ ...fa });
    } else {
      activeFreeAgents.push(fa);
    }
  }
  next.freeAgentManagers = activeFreeAgents;

  // Store retired managers in Hall of Fame archive (deduped by id, sorted by HoF points)
  const existingRetiredIds = new Set(next.retiredManagers.map((m) => m.id));
  for (const rm of retiredThisOffseason) {
    if (!existingRetiredIds.has(rm.id)) {
      next.retiredManagers.push(rm);
      existingRetiredIds.add(rm.id);
    }
  }
  next.retiredManagers.sort((a, b) => b.hallOfFamePoints - a.hallOfFamePoints);
  if (next.retiredManagers.length > 60) {
    next.retiredManagers = next.retiredManagers.slice(0, 60);
  }
  for (const rm of next.retiredManagers) {
    usedNames.add(normalizePlayerNameKey(rm.name));
  }

  // 3. Convert 2-3 retiring veteran players with high Leadership (14+) into young regen managers (age 35-42)
  const userXIIds = new Set(
    (next.clubs[next.userClubId]?.tactics.slots ?? [])
      .map((s) => s.playerId)
      .filter((id): id is string => Boolean(id)),
  );
  const derivedLeadership = (p: Player): number =>
    Math.round(
      p.attributes.determination * 0.45 +
        p.attributes.composure * 0.35 +
        p.attributes.decisions * 0.2,
    ) + (p.age >= 36 ? 1 : 0);

  const regenCandidates = Object.values(next.players)
    .filter((p) => {
      if (p.age < 35) return false;
      if (p.clubId === next.userClubId && (p.age < 37 || userXIIds.has(p.id))) return false;
      if (usedNames.has(normalizePlayerNameKey(p.name))) return false;
      return derivedLeadership(p) >= 14;
    })
    .sort((a, b) => {
      const scoreA = a.age * 3 + derivedLeadership(a) * 4 + a.ca * 0.6;
      const scoreB = b.age * 3 + derivedLeadership(b) * 4 + b.ca * 0.6;
      return scoreB - scoreA;
    });

  const targetRegenCount = Math.min(3, Math.max(2, regenCandidates.length >= 3 ? 3 : regenCandidates.length));
  const newRegenCoaches: WorldManagerProfile[] = [];
  for (let i = 0; i < targetRegenCount && i < regenCandidates.length; i++) {
    const vet = regenCandidates[i];
    const formerClub = vet.clubId ? next.clubs[vet.clubId] : undefined;
    const regenCoach = generateCoachRegenFromPlayer(vet, next.season, formerClub?.name, i + 1);
    usedNames.add(normalizePlayerNameKey(regenCoach.name));
    newRegenCoaches.push(regenCoach);
    next.freeAgentManagers.unshift(regenCoach);

    // Retire the veteran from active playing roster cleanly
    if (formerClub) {
      formerClub.tactics.slots = formerClub.tactics.slots.map((s) =>
        s.playerId === vet.id ? { ...s, playerId: null } : s,
      );
      formerClub.tactics.benchIds = formerClub.tactics.benchIds.filter((bid) => bid !== vet.id);
    }
    delete next.players[vet.id];
  }

  // 4. Keep free-agent manager pool stocked (~20 coaches)
  if (next.freeAgentManagers.length < 20) {
    const extra = generateFreeAgentManagers(
      20 - next.freeAgentManagers.length,
      next.season,
      usedNames,
      next.activeNations,
    );
    next.freeAgentManagers.push(...extra);
  }

  // 5. Fill all AI club vacancies from freeAgentManagers (best reputation & nationality match)
  const playersByClub = indexPlayersByClub(next.players);
  for (const cid of vacantClubIds) {
    const club = next.clubs[cid];
    if (!club || club.id === next.userClubId) continue;
    if (next.freeAgentManagers.length === 0) {
      next.freeAgentManagers.push(
        ...generateFreeAgentManagers(6, next.season, usedNames, next.activeNations),
      );
    }
    const clubCountry = (
      club.country ?? (club.nationId ? getNationById(club.nationId).nationalityLabel : '')
    ).toLowerCase();

    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < next.freeAgentManagers.length; i++) {
      const cand = next.freeAgentManagers[i];
      const repGap = Math.abs(cand.reputation - club.reputation);
      const natBonus = clubCountry && cand.nationality.toLowerCase() === clubCountry ? 10 : 0;
      const regenBoost = cand.isRegenFromPlayer && club.reputation <= 76 ? 8 : 0;
      const score = 100 - repGap * 1.4 + natBonus + regenBoost;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const [hired] = next.freeAgentManagers.splice(bestIdx, 1);
    if (hired) {
      hired.clubId = club.id;
      hired.clubName = club.name;
      hired.isRetired = false;
      next.worldManagers[hired.id] = hired;
      applyWorldManagerToClubTactics(club, hired, playersByClub.get(club.id));
    }
  }

  // 6. Announce notable coaching retirements & new ex-player coach regens in Inbox + News
  if (newRegenCoaches.length > 0 || retiredThisOffseason.some((m) => m.reputation >= 82)) {
    const regenListText = newRegenCoaches
      .map((c) => `${c.name} (${c.age}, ${c.tacticalStyle})`)
      .join(', ');
    const notableRetired = retiredThisOffseason
      .filter((m) => m.reputation >= 80)
      .slice(0, 3)
      .map((m) => `${m.name} (${m.age}, ${m.trophies} trofi)`)
      .join(', ');

    const bodyIdParts: string[] = [];
    const bodyEnParts: string[] = [];
    if (newRegenCoaches.length > 0) {
      bodyIdParts.push(
        `Pemain veteran berjiwa pemimpin resmi pensiun dan lulus lisensi kepelatihan Pro: ${regenListText}. Mereka kini siap menukangi klub di bursa pelatih.`,
      );
      bodyEnParts.push(
        `Veteran leaders have hung up their boots and earned their Pro coaching badges: ${regenListText}. They are now available in the managerial market.`,
      );
    }
    if (notableRetired) {
      bodyIdParts.push(`Legenda pelatih yang pensiun musim ini dan masuk Hall of Fame: ${notableRetired}.`);
      bodyEnParts.push(`Managerial legends retiring into the Hall of Fame this offseason: ${notableRetired}.`);
    }

    next.inbox.unshift({
      id: `inbox_coach_carousel_s${next.season}`,
      date: newStartDate,
      category: 'Press',
      titleId: `Bursa Pelatih Musim ${next.season}: Regen Eks-Pemain & Pensiun`,
      titleEn: `Season ${next.season} Coaching Carousel: Ex-Player Regens & Retirements`,
      bodyId: bodyIdParts.join(' '),
      bodyEn: bodyEnParts.join(' '),
      read: false,
    });
  }
}


