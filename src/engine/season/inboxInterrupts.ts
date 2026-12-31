import type {
  CareerState,
  Club,
  Player,
  SquadRole,
  StandingEntry,
  WorldManagerProfile,
} from '../../types/game';
import { getNationById } from '../../data/globalLeagues';
import {
  applyWorldManagerToClubTactics,
  computeWorldManagerHofPoints,
  ensureWorldManagersPopulated,
  generateCoachRegenFromPlayer,
  generateFreeAgentManagers,
  normalizePlayerNameKey,
} from '../worldGenerator';
import { indexPlayersByClub } from '../perfUtils';
import { canExecutePlayerDeal } from '../transferEngine';
import { cupMatchToFixture, getUserNextCupMatch } from '../cupEngine';
import { getUserNextPreSeasonFixture } from '../preSeasonEngine';
import { getSquadRegistrationStatus } from './squadRegistration';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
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

export const ROLE_EXPECTED_SHARE: Record<SquadRole, number> = {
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
export function processSeasonEndWorldManagers(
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
