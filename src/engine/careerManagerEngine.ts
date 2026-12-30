import {
  CareerState,
  Club,
  JobVacancy,
  ManagerCareerRecord,
  NewsArticle,
  Player,
  PreContractAgreement,
  ProactiveJobOffer,
  WorldManagerTacticalStyle,
} from '../types/game';
import { normalizeGlobalNameKey } from '../data/globalNameBanks';
import { ASIAN_LEAGUE_LABELS, TIER_LABELS } from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';
import {
  buildPhilosophyBlueprintInboxMessage,
  computeClubDynamics30,
} from './clubSystemsEngine';
import {
  assignUniqueShirtNumber,
  evaluatePlayerWillingness,
  isBosmanSixMonthEligible,
  isPlayerForeignForClub,
} from './transferEngine';
import {
  generateAllTierFixtures,
  generateClubManager,
  hydrateClubFullSquadIfNeeded,
} from './worldGenerator';
import { generateGlobalYouthLeagueForSeason } from './livingAcademyEngine';

function getClubLeagueLabel(club: Club): string {
  if (club.worldLeagueId) {
    return getLeagueMeta(club.worldLeagueId).name;
  }
  if (club.region === 'ASIA' && club.asianLeagueId) {
    return ASIAN_LEAGUE_LABELS[club.asianLeagueId]?.short ?? club.asianLeagueId;
  }
  return TIER_LABELS[club.tier]?.short ?? club.tier;
}

export function buildInitialManagerCareer(
  userClub: Club,
  season: number,
  startDate: string,
  allClubs: Record<string, Club>,
): ManagerCareerRecord {
  const initialRep = Math.max(38, Math.min(78, Math.round(userClub.reputation * 0.85)));
  const vacancies = generateJobVacancies(allClubs, userClub.id, initialRep, startDate);

  return {
    reputation: initialRep,
    totalMatches: 0,
    totalWins: 0,
    totalDraws: 0,
    totalLosses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    trophies: [],
    stints: [
      {
        clubId: userClub.id,
        clubName: userClub.name,
        leagueLabel: getClubLeagueLabel(userClub),
        startSeason: season,
        startDate,
        matches: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        trophies: 0,
      },
    ],
    jobVacancies: vacancies,
  };
}

export function generateJobVacancies(
  clubs: Record<string, Club>,
  currentClubId: string,
  managerRep: number,
  dateISO: string,
): JobVacancy[] {
  const currentClub = clubs[currentClubId];
  const candidates = Object.values(clubs).filter((c) => c.id !== currentClubId);
  const sameNation = candidates
    .filter((c) => currentClub?.nationId ? c.nationId === currentClub.nationId : c.region !== 'ASIA')
    .sort((a, b) => Math.abs(a.reputation - managerRep) - Math.abs(b.reputation - managerRep));
  const international = candidates
    .filter((c) => currentClub?.nationId ? c.nationId !== currentClub.nationId : c.region === 'ASIA')
    .sort((a, b) => Math.abs(a.reputation - (managerRep + 4)) - Math.abs(b.reputation - (managerRep + 4)));

  const seed = dateISO.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const picked: Club[] = [];
  for (let i = 0; i < 3 && sameNation.length > 0; i++) {
    const idx = (seed + i * 5) % sameNation.length;
    const c = sameNation[idx];
    if (c && !picked.some((x) => x.id === c.id)) picked.push(c);
  }
  for (let i = 0; i < 4 && international.length > 0; i++) {
    const idx = (seed + i * 3) % international.length;
    const c = international[idx];
    if (c && !picked.some((x) => x.id === c.id)) picked.push(c);
  }

  return picked.map((club) => ({
    id: `job_${club.id}_${dateISO}`,
    clubId: club.id,
    clubName: club.name,
    leagueLabel: getClubLeagueLabel(club),
    region: club.region ?? 'INDONESIA',
    requiredReputation: Math.max(30, Math.min(94, Math.round(club.reputation * 0.86))),
    transferBudget: club.finances.transferBudget,
    expectationId: club.boardExpectationId,
    expectationEn: club.boardExpectationEn,
    postedDate: dateISO,
    applied: false,
    offerPending: false,
  }));
}

export function updateManagerCareerAfterLeagueMatch(
  career: CareerState,
  userGf: number,
  userGa: number,
): ManagerCareerRecord {
  const userClub = career.clubs[career.userClubId];
  const base =
    career.managerCareer ??
    buildInitialManagerCareer(userClub, career.season, career.currentDate, career.clubs);

  const win = userGf > userGa ? 1 : 0;
  const draw = userGf === userGa ? 1 : 0;
  const loss = userGf < userGa ? 1 : 0;
  const repDelta = win ? 1 : loss ? -1 : 0;
  const nextRep = Math.max(15, Math.min(100, base.reputation + repDelta));

  const stints = base.stints.map((st, idx) =>
    idx === base.stints.length - 1
      ? {
          ...st,
          matches: st.matches + 1,
          wins: st.wins + win,
          draws: st.draws + draw,
          losses: st.losses + loss,
        }
      : st,
  );

  // Refresh job vacancies periodically every 4 matches
  const nextMatchesTotal = base.totalMatches + 1;
  const jobVacancies =
    nextMatchesTotal % 4 === 0
      ? generateJobVacancies(career.clubs, career.userClubId, nextRep, career.currentDate)
      : base.jobVacancies;

  return {
    ...base,
    reputation: nextRep,
    totalMatches: nextMatchesTotal,
    totalWins: base.totalWins + win,
    totalDraws: base.totalDraws + draw,
    totalLosses: base.totalLosses + loss,
    goalsFor: base.goalsFor + userGf,
    goalsAgainst: base.goalsAgainst + userGa,
    stints,
    jobVacancies,
  };
}

export function applyForJobVacancy(
  career: CareerState,
  vacancyId: string,
): {
  career: CareerState;
  accepted: boolean;
  messageId: string;
  messageEn: string;
} {
  const userClub = career.clubs[career.userClubId];
  const mc =
    career.managerCareer ??
    buildInitialManagerCareer(userClub, career.season, career.currentDate, career.clubs);
  const vacancy = mc.jobVacancies.find((v) => v.id === vacancyId);
  if (!vacancy) {
    return {
      career,
      accepted: false,
      messageId: 'Lowongan tidak lagi tersedia.',
      messageEn: 'This vacancy is no longer available.',
    };
  }

  const qualified = mc.reputation + 8 >= vacancy.requiredReputation;
  const updatedVacancies = mc.jobVacancies.map((v) =>
    v.id === vacancyId ? { ...v, applied: true, offerPending: qualified } : v,
  );

  const nextCareer: CareerState = {
    ...career,
    managerCareer: {
      ...mc,
      jobVacancies: updatedVacancies,
      incomingJobOfferClubId: qualified ? vacancy.clubId : mc.incomingJobOfferClubId,
    },
  };

  if (qualified) {
    return {
      career: nextCareer,
      accepted: true,
      messageId: `${vacancy.clubName} terkesan dengan reputasi Anda dan langsung mengirimkan tawaran kontrak resmi!`,
      messageEn: `${vacancy.clubName} were impressed with your profile and have offered you the manager job!`,
    };
  }

  return {
    career: nextCareer,
    accepted: false,
    messageId: `${vacancy.clubName} menilai reputasi Anda (${mc.reputation}) masih di bawah standar mereka (${vacancy.requiredReputation}).`,
    messageEn: `${vacancy.clubName} feel your reputation (${mc.reputation}) is below their requirement (${vacancy.requiredReputation}).`,
  };
}

export function switchUserToClub(career: CareerState, newClubId: string): CareerState {
  const newClub = career.clubs[newClubId];
  const oldClub = career.clubs[career.userClubId];
  if (!newClub || !oldClub || newClubId === career.userClubId) return career;

  const mc =
    career.managerCareer ??
    buildInitialManagerCareer(oldClub, career.season, career.currentDate, career.clubs);

  const updatedStints = mc.stints.map((st, idx) =>
    idx === mc.stints.length - 1 && !st.endDate ? { ...st, endDate: career.currentDate } : st,
  );
  updatedStints.push({
    clubId: newClub.id,
    clubName: newClub.name,
    leagueLabel: getClubLeagueLabel(newClub),
    startSeason: career.season,
    startDate: career.currentDate,
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    trophies: 0,
  });

  const nextRep = Math.min(100, Math.max(mc.reputation, Math.round(newClub.reputation * 0.85)));
  const refreshedVacancies = generateJobVacancies(career.clubs, newClub.id, nextRep, career.currentDate);

  const headline: NewsArticle = {
    id: `news_move_${newClub.id}_${Date.now()}`,
    date: career.currentDate,
    category: 'LEAGUE_HEADLINE',
    importance: 'major',
    titleId: `RESMI: ${career.managerName} Ditunjuk Menjadi Pelatih Baru ${newClub.name}!`,
    titleEn: `OFFICIAL: ${career.managerName} Appointed New Head Coach of ${newClub.name}!`,
    summaryId: `Setelah meninggalkan ${oldClub.name}, ${career.managerName} resmi memulai babak baru karier kepelatihannya bersama ${newClub.name}.`,
    summaryEn: `Following a spell at ${oldClub.name}, ${career.managerName} officially takes the helm at ${newClub.name}.`,
    relatedClubIds: [oldClub.id, newClub.id],
    relatedPlayerIds: [],
  };

  // Hydrate full squad + academy if jumping to another global club
  const hydratedState = hydrateClubFullSquadIfNeeded(career, newClub.id);
  const nextClubs = { ...hydratedState.clubs };
  const nextPlayers = { ...hydratedState.players };

  const hydratedNewClub = nextClubs[newClub.id] ?? newClub;
  const switchedLeague =
    Boolean(career.isGlobalWorld && hydratedNewClub.worldLeagueId && hydratedNewClub.worldLeagueId !== career.userLeagueId);

  const nextFixtures = switchedLeague && hydratedNewClub.worldLeagueId
    ? generateAllTierFixtures(nextClubs, career.season, career.currentDate, hydratedNewClub.worldLeagueId)
    : career.fixtures;

  const nextGlobalYouthLeague =
    hydratedNewClub.nationId && hydratedNewClub.nationId !== career.userNationId
      ? generateGlobalYouthLeagueForSeason(
          nextClubs,
          hydratedNewClub.nationId,
          hydratedNewClub.id,
          career.season,
          career.currentDate,
        )
      : career.globalYouthLeague;

  const nextActiveNations =
    career.activeNations && hydratedNewClub.nationId && !career.activeNations.includes(hydratedNewClub.nationId)
      ? [...career.activeNations, hydratedNewClub.nationId]
      : career.activeNations;

  // Synchronize AI World Managers when user switches clubs
  const nextWorldManagers = { ...(career.worldManagers ?? {}) };
  const nextFreeAgentManagers = [...(career.freeAgentManagers ?? [])];
  const outgoingNewClubCoach =
    (hydratedNewClub.headCoachId ? nextWorldManagers[hydratedNewClub.headCoachId] : undefined) ??
    hydratedNewClub.headCoach;
  if (outgoingNewClubCoach) {
    delete nextWorldManagers[outgoingNewClubCoach.id];
    nextFreeAgentManagers.unshift({
      ...outgoingNewClubCoach,
      clubId: null,
      clubName: undefined,
      lastClubName: hydratedNewClub.name,
    });
  }
  const updatedOldClub = nextClubs[oldClub.id] ? { ...nextClubs[oldClub.id] } : undefined;
  if (updatedOldClub) {
    let replacement = nextFreeAgentManagers.find((m) => Math.abs(m.reputation - updatedOldClub.reputation) <= 14);
    if (replacement) {
      const idx = nextFreeAgentManagers.indexOf(replacement);
      if (idx >= 0) nextFreeAgentManagers.splice(idx, 1);
      replacement = {
        ...replacement,
        clubId: updatedOldClub.id,
        clubName: updatedOldClub.name,
      };
    } else {
      replacement = generateClubManager(updatedOldClub, career.season + 11);
    }
    nextWorldManagers[replacement.id] = replacement;
    updatedOldClub.headCoachId = replacement.id;
    updatedOldClub.headCoach = replacement;
    nextClubs[updatedOldClub.id] = updatedOldClub;
  }

  const nextCareerState: CareerState = {
    ...career,
    userClubId: hydratedNewClub.id,
    userNationId: hydratedNewClub.nationId ?? career.userNationId,
    userLeagueId: hydratedNewClub.worldLeagueId ?? career.userLeagueId,
    activeNations: nextActiveNations,
    worldManagers: nextWorldManagers,
    freeAgentManagers: nextFreeAgentManagers,
    clubs: {
      ...nextClubs,
      [hydratedNewClub.id]: {
        ...hydratedNewClub,
        headCoachId: undefined,
        headCoach: undefined,
        boardConfidence: Math.max(65, hydratedNewClub.boardConfidence),
      },
    },
    players: nextPlayers,
    fixtures: nextFixtures,
    globalYouthLeague: nextGlobalYouthLeague,
    clubDynamics: computeClubDynamics30(hydratedNewClub, nextPlayers),
    managerCareer: {
      ...mc,
      reputation: nextRep,
      stints: updatedStints,
      jobVacancies: refreshedVacancies,
      incomingJobOfferClubId: undefined,
      proactiveJobOffers: (mc.proactiveJobOffers ?? []).filter((o) => o.clubId !== hydratedNewClub.id),
    },
    newsFeed: [headline, ...(career.newsFeed ?? [])].slice(0, 30),
    inbox: [
      {
        id: `inb_welcome_${hydratedNewClub.id}_${Date.now()}`,
        date: career.currentDate,
        senderName: `${hydratedNewClub.name} Board`,
        titleId: `Selamat Datang di ${hydratedNewClub.name}!`,
        titleEn: `Welcome to ${hydratedNewClub.name}!`,
        bodyId: `Direksi ${hydratedNewClub.name} menyambut hangat kedatangan Anda. Target utama musim ini: ${hydratedNewClub.boardExpectationId}.`,
        bodyEn: `The ${hydratedNewClub.name} board welcomes you to the club. Primary objective: ${hydratedNewClub.boardExpectationEn}.`,
        category: 'Board' as const,
        read: false,
      },
      ...career.inbox,
    ].slice(0, 45),
  };

  // Assistant Manager proposes a Philosophy-Aligned Initial Tactical Blueprint on club takeover
  const philosophyProposal = buildPhilosophyBlueprintInboxMessage(nextCareerState, 'CLUB_TAKEOVER');
  return {
    ...nextCareerState,
    inbox: [philosophyProposal, ...nextCareerState.inbox].slice(0, 45),
  };
}

/**
 * Bosman Rule: Players with contractYears <= 1 at another club can sign a FREE pre-contract
 * to join the user's club at the start of next season!
 */
export function signBosmanPreContract(
  career: CareerState,
  playerId: string,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const player = career.players[playerId];
  const userClub = career.clubs[career.userClubId];
  if (!player || !userClub || !player.clubId || player.clubId === userClub.id) {
    return {
      career,
      ok: false,
      messageId: 'Pemain tidak memenuhi syarat pra-kontrak Bosman.',
      messageEn: 'Player is not eligible for a Bosman pre-contract.',
    };
  }
  if (!isBosmanSixMonthEligible(player, career)) {
    return {
      career,
      ok: false,
      messageId: 'Aturan Bosman hanya berlaku saat sisa kontrak ≤ 6 bulan (mulai bursa Januari pada tahun terakhir kontrak).',
      messageEn: 'Bosman pre-contracts only unlock with ≤ 6 months remaining (January window onward in the final contract year).',
    };
  }
  if (player.isLoanedOut || Boolean(player.activeLoanId) || Boolean(player.loanedFromClubId)) {
    return {
      career,
      ok: false,
      messageId: `${player.name} sedang dalam status pinjaman aktif dan tidak bisa dinegosiasi Bosman.`,
      messageEn: `${player.name} is currently under an active loan deal and cannot sign a Bosman pre-contract yet.`,
    };
  }
  const existing = career.preContracts ?? [];
  if (existing.some((pc) => pc.playerId === playerId)) {
    return {
      career,
      ok: false,
      messageId: `${player.name} sudah menandatangani kesepakatan pra-kontrak.`,
      messageEn: `${player.name} has already agreed to a pre-contract.`,
    };
  }

  const willingness = evaluatePlayerWillingness(player, userClub, career, 'PERMANENT');
  if (willingness.level === 'REJECTED') {
    return {
      career,
      ok: false,
      messageId: willingness.reasonId,
      messageEn: willingness.reasonEn,
    };
  }

  const agreedWage = Math.round(player.wageWeekly * Math.max(1.12, willingness.wageMultiplier));
  const currentWages = Object.values(career.players)
    .filter((p) => p.clubId === userClub.id && !p.isTrialist)
    .reduce((sum, p) => sum + p.wageWeekly, 0);
  const committedBosmanWages = existing
    .filter((pc) => pc.toClubId === userClub.id)
    .reduce((sum, pc) => sum + pc.wageWeekly, 0);
  const remainingWageRoom = userClub.finances.wageBudgetWeekly - currentWages - committedBosmanWages;
  if (agreedWage > Math.max(remainingWageRoom, userClub.finances.wageBudgetWeekly * 0.12)) {
    return {
      career,
      ok: false,
      messageId: `Anggaran gaji tidak cukup untuk komitmen Bosman ${player.name} (perlu ruang gaji lebih besar).`,
      messageEn: `Insufficient wage room for ${player.name}'s Bosman pre-contract (free up weekly wages first).`,
    };
  }
  const newAgreement: PreContractAgreement = {
    id: `bosman_${player.id}_s${career.season + 1}`,
    playerId: player.id,
    playerName: player.name,
    fromClubId: player.clubId,
    toClubId: userClub.id,
    wageWeekly: agreedWage,
    contractYears: 3,
    effectiveSeason: career.season + 1,
    agreedDate: career.currentDate,
  };

  const fromClubName = career.clubs[player.clubId]?.name ?? 'Klub Asal';
  const news: NewsArticle = {
    id: `news_bosman_${player.id}_${Date.now()}`,
    date: career.currentDate,
    category: 'TRANSFER_RUMOR',
    importance: 'major',
    titleId: `PRA-KONTRAK BOSMAN: ${userClub.name} Amankan ${player.name} Gratis Musim Depan!`,
    titleEn: `BOSMAN PRE-CONTRACT: ${userClub.name} Agree Free Deal for ${player.name}!`,
    summaryId: `${player.name} menyetujui pra-kontrak 3 tahun dengan ${userClub.name} dan akan bergabung gratis dari ${fromClubName} pada awal Musim ${career.season + 1}.`,
    summaryEn: `${player.name} has signed a 3-year Bosman pre-contract to join ${userClub.name} on a free transfer from ${fromClubName} at the start of Season ${career.season + 1}.`,
    relatedClubIds: [userClub.id, player.clubId],
    relatedPlayerIds: [player.id],
  };

  return {
    ok: true,
    messageId: `Pra-kontrak Bosman disepakati! ${player.name} akan bergabung gratis pada awal Musim ${career.season + 1}.`,
    messageEn: `Bosman pre-contract agreed! ${player.name} will join for free at the start of Season ${career.season + 1}.`,
    career: {
      ...career,
      preContracts: [newAgreement, ...existing],
      newsFeed: [news, ...(career.newsFeed ?? [])].slice(0, 30),
    },
  };
}

/**
 * Release Clause Instant Buyout: Pays player.releaseClause directly to trigger automatic club acceptance!
 */
export function triggerReleaseClauseTransfer(
  career: CareerState,
  playerId: string,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const player = career.players[playerId];
  const userClub = career.clubs[career.userClubId];
  if (!player || !userClub || player.clubId === userClub.id) {
    return {
      career,
      ok: false,
      messageId: 'Pemain tidak tersedia untuk ditebus.',
      messageEn: 'Player is not available for buyout.',
    };
  }
  const clause = Math.max(player.releaseClause || 0, Math.round(player.marketValue * 1.45));
  if (userClub.finances.transferBudget < clause) {
    return {
      career,
      ok: false,
      messageId: 'Anggaran transfer klub belum mencukupi untuk menebus klausul pelepasan.',
      messageEn: 'Transfer budget is insufficient to trigger this release clause.',
    };
  }

  const willingness = evaluatePlayerWillingness(player, userClub, career, 'PERMANENT');
  if (willingness.level === 'REJECTED') {
    return {
      career,
      ok: false,
      messageId: `Klausul pelepasan ditolak pemain — ${willingness.reasonId}`,
      messageEn: `Player rejected buyout talks — ${willingness.reasonEn}`,
    };
  }

  const sellerClub = player.clubId ? career.clubs[player.clubId] : null;
  const updatedUserClub: Club = {
    ...userClub,
    finances: {
      ...userClub.finances,
      transferBudget: userClub.finances.transferBudget - clause,
      balance: userClub.finances.balance - clause,
      ledger: [
        {
          id: `led_rc_${player.id}_${Date.now()}`,
          date: career.currentDate,
          category: 'TransferOut' as const,
          descriptionId: `Tebus Klausul Pelepasan ${player.name}`,
          descriptionEn: `Release Clause Buyout: ${player.name}`,
          amount: -clause,
        },
        ...userClub.finances.ledger,
      ].slice(0, 60),
    },
  };

  const nextClubs: Record<string, Club> = {
    ...career.clubs,
    [userClub.id]: updatedUserClub,
  };
  if (sellerClub) {
    nextClubs[sellerClub.id] = {
      ...sellerClub,
      finances: {
        ...sellerClub.finances,
        transferBudget: sellerClub.finances.transferBudget + Math.round(clause * 0.7),
        balance: sellerClub.finances.balance + clause,
      },
    };
  }

  const updatedPlayer: Player = {
    ...player,
    clubId: userClub.id,
    shirtNumber: assignUniqueShirtNumber(career.players, userClub.id, player.position, player.shirtNumber, player.id),
    isForeign: isPlayerForeignForClub(player, userClub),
    isAcademy: false,
    contractYears: 4,
    wageWeekly: Math.round(player.wageWeekly * Math.max(1.15, willingness.wageMultiplier)),
    releaseClause: Math.round(clause * 1.35),
    morale: Math.min(100, player.morale + 10),
    transferListed: false,
  };

  return {
    ok: true,
    messageId: `Klausul pelepasan ditebus! ${player.name} resmi bergabung ke ${userClub.name}.`,
    messageEn: `Release clause triggered! ${player.name} has officially joined ${userClub.name}.`,
    career: {
      ...career,
      clubs: nextClubs,
      players: {
        ...career.players,
        [player.id]: updatedPlayer,
      },
      transferFeed: [
        {
          id: `tf_rc_${player.id}_${Date.now()}`,
          date: career.currentDate,
          type: 'Completed' as const,
          playerId: player.id,
          playerName: player.name,
          playerPosition: player.position,
          fromClubName: sellerClub?.name ?? 'Free Agent',
          toClubName: userClub.name,
          fee: clause,
          noteId: 'Tebus Klausul Pelepasan',
          noteEn: 'Release Clause Activated',
        },
        ...career.transferFeed,
      ].slice(0, 40),
    },
  };
}

// ============================================================================
// GARUDA TOUCHLINE 3.0 — PROACTIVE HEADHUNTING CLUB OFFERS & HALL OF FAME
// ============================================================================

export function maybeGenerateProactiveJobOffer(career: CareerState): void {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return;
  if (!career.managerCareer) {
    career.managerCareer = buildInitialManagerCareer(userClub, career.season, career.currentDate, career.clubs);
  }
  const mc = career.managerCareer;
  const existing = (mc.proactiveJobOffers ?? []).filter(
    (o) => o.status === 'PENDING' && o.expiresDate >= career.currentDate,
  );
  // Expire outdated offers silently
  mc.proactiveJobOffers = (mc.proactiveJobOffers ?? []).map((o) =>
    o.status === 'PENDING' && o.expiresDate < career.currentDate ? { ...o, status: 'DECLINED' as const } : o,
  );

  // Trigger proactive headhunting when manager performs well (min 5 matches or strong win rate/reputation)
  if (existing.length >= 2) return;
  const winRate = mc.totalMatches >= 5 ? mc.totalWins / mc.totalMatches : 0;
  if (mc.totalMatches < 5 && mc.reputation < 62) return;
  const triggerChance = winRate >= 0.62 ? 0.045 : mc.reputation >= 72 ? 0.035 : 0.018;
  if (Math.random() > triggerChance) return;

  const alreadyOfferedIds = new Set((mc.proactiveJobOffers ?? []).map((o) => o.clubId));
  const candidates = Object.values(career.clubs)
    .filter(
      (c) =>
        c.id !== career.userClubId &&
        !alreadyOfferedIds.has(c.id) &&
        c.reputation >= Math.max(54, userClub.reputation - 3) &&
        c.reputation <= mc.reputation + 16,
    )
    .sort((a, b) => b.reputation - a.reputation);

  if (candidates.length === 0) return;
  const suitor = candidates[Math.floor(Math.random() * Math.min(8, candidates.length))];
  if (!suitor) return;

  // Compute expiration date (+14 days)
  const dt = new Date(`${career.currentDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 14);
  const expiresDate = dt.toISOString().slice(0, 10);

  const isAsianStepUp = suitor.region === 'ASIA';
  const offeredBudget = Math.max(2_500_000_000, Math.round(suitor.finances.transferBudget * 1.12));
  const offeredWageWeekly = Math.max(35_000_000, Math.round(suitor.reputation * 1_150_000));
  const offer: ProactiveJobOffer = {
    id: `poff_${suitor.id}_${career.currentDate}`,
    clubId: suitor.id,
    clubName: suitor.name,
    leagueLabel: getClubLeagueLabel(suitor),
    region: isAsianStepUp ? 'ASIA' : 'INDONESIA',
    offeredWageWeekly,
    transferBudget: offeredBudget,
    expectationId: suitor.boardExpectationId,
    expectationEn: suitor.boardExpectationEn,
    reasonId: isAsianStepUp
      ? `Manajemen ${suitor.name} memantau rekor impresif Anda (${mc.totalWins} menang dari ${mc.totalMatches} laga) dan menawarkan proyek ambisius di ${getClubLeagueLabel(suitor)}.`
      : `Direksi ${suitor.name} ingin membajak Anda sebagai pelatih kepala utama dengan dukungan dana transfer penuh untuk mengejar gelar.`,
    reasonEn: isAsianStepUp
      ? `${suitor.name}'s board have been impressed by your record (${mc.totalWins} wins in ${mc.totalMatches} games) and want you to lead their ${getClubLeagueLabel(suitor)} project.`
      : `${suitor.name}'s board are actively headhunting you to become head coach with substantial transfer backing.`,
    createdDate: career.currentDate,
    expiresDate,
    status: 'PENDING',
  };

  mc.proactiveJobOffers = [offer, ...(mc.proactiveJobOffers ?? [])].slice(0, 8);
  career.inbox.unshift({
    id: `msg_headhunt_${offer.id}`,
    date: career.currentDate,
    read: false,
    category: 'Board',
    titleId: `Tawaran Karier Masuk: ${suitor.name} Ingin Membajak Anda!`,
    titleEn: `Headhunting Approach: ${suitor.name} Want You as Manager!`,
    bodyId: `${offer.reasonId} Buka menu Direksi → Karier & Hall of Fame untuk menerima, menegosiasikan anggaran (+15%), atau menolak demi loyalitas klub.`,
    bodyEn: `${offer.reasonEn} Open Board → Career & Hall of Fame to accept, negotiate a +15% transfer budget boost, or decline to boost board loyalty.`,
  });
}

export function negotiateProactiveJobOfferBudget(
  career: CareerState,
  offerId: string,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const mc = career.managerCareer;
  if (!mc) {
    return { career, ok: false, messageId: 'Data karier tidak ditemukan.', messageEn: 'Career data unavailable.' };
  }
  const offer = (mc.proactiveJobOffers ?? []).find((o) => o.id === offerId && o.status === 'PENDING');
  if (!offer) {
    return { career, ok: false, messageId: 'Tawaran sudah tidak aktif.', messageEn: 'Offer is no longer active.' };
  }
  if (offer.negotiatedBudgetBoosted) {
    return {
      career,
      ok: false,
      messageId: 'Anggaran transfer sudah dinegosiasikan sebelumnya.',
      messageEn: 'Transfer budget has already been negotiated.',
    };
  }
  const clubRep = career.clubs[offer.clubId]?.reputation ?? 68;
  const success = mc.reputation + 8 >= clubRep;
  const nextOffers = (mc.proactiveJobOffers ?? []).map((o) =>
    o.id === offerId
      ? {
          ...o,
          negotiatedBudgetBoosted: true,
          transferBudget: success ? Math.round(o.transferBudget * 1.15) : o.transferBudget,
        }
      : o,
  );
  return {
    ok: success,
    messageId: success
      ? `Negosiasi berhasil! ${offer.clubName} menaikkan janji anggaran transfer sebesar +15%.`
      : `${offer.clubName} menolak menaikkan anggaran, namun tawaran kontrak awal tetap terbuka.`,
    messageEn: success
      ? `Negotiation succeeded! ${offer.clubName} raised their promised transfer budget by +15%.`
      : `${offer.clubName} refused to increase the budget, though the initial offer still stands.`,
    career: {
      ...career,
      managerCareer: { ...mc, proactiveJobOffers: nextOffers },
    },
  };
}

export function declineProactiveJobOffer(
  career: CareerState,
  offerId: string,
): { career: CareerState; messageId: string; messageEn: string } {
  const mc = career.managerCareer;
  const userClub = career.clubs[career.userClubId];
  if (!mc || !userClub) {
    return { career, messageId: 'Tawaran ditolak.', messageEn: 'Offer declined.' };
  }
  const target = (mc.proactiveJobOffers ?? []).find((o) => o.id === offerId);
  const nextOffers = (mc.proactiveJobOffers ?? []).map((o) =>
    o.id === offerId ? { ...o, status: 'DECLINED' as const } : o,
  );
  const nextConf = Math.min(99, userClub.boardConfidence + 6);
  return {
    messageId: `Anda menolak tawaran ${target?.clubName ?? 'klub lain'}. Direksi ${userClub.name} mengapresiasi loyalitas Anda (+6 Kepercayaan Direksi).`,
    messageEn: `You turned down ${target?.clubName ?? 'the rival approach'}. ${userClub.name}'s board appreciate your loyalty (+6 Board Confidence).`,
    career: {
      ...career,
      clubs: {
        ...career.clubs,
        [userClub.id]: { ...userClub, boardConfidence: nextConf },
      },
      managerCareer: { ...mc, proactiveJobOffers: nextOffers },
    },
  };
}

export function acceptProactiveJobOffer(
  career: CareerState,
  offerId: string,
): CareerState {
  const mc = career.managerCareer;
  const offer = mc?.proactiveJobOffers?.find((o) => o.id === offerId && o.status === 'PENDING');
  if (!offer) return career;

  const switched = switchUserToClub(career, offer.clubId);
  const targetClub = switched.clubs[offer.clubId];
  if (!targetClub) return switched;

  return {
    ...switched,
    clubs: {
      ...switched.clubs,
      [offer.clubId]: {
        ...targetClub,
        finances: {
          ...targetClub.finances,
          transferBudget: Math.max(targetClub.finances.transferBudget, offer.transferBudget),
        },
      },
    },
    managerCareer: switched.managerCareer
      ? {
          ...switched.managerCareer,
          proactiveJobOffers: (switched.managerCareer.proactiveJobOffers ?? []).map((o) =>
            o.id === offerId ? { ...o, status: 'ACCEPTED' as const } : o,
          ),
        }
      : switched.managerCareer,
  };
}

export interface ManagerHallOfFameEntry {
  id: string;
  rank: number;
  name: string;
  nationality: string;
  age?: number;
  clubLabel: string;
  tacticalStyle?: WorldManagerTacticalStyle;
  trophies: number;
  wins: number;
  winRatePct: number;
  reputation: number;
  points: number;
  isUser?: boolean;
  status?: 'USER' | 'ACTIVE' | 'FREE_AGENT' | 'RETIRED';
  isRegenFromPlayer?: boolean;
}

export function buildManagerHallOfFame(career: CareerState): ManagerHallOfFameEntry[] {
  const userClub = career.clubs[career.userClubId];
  const mc = career.managerCareer;
  const userTrophies = mc?.trophies.length ?? 0;
  const userWins = mc?.totalWins ?? 0;
  const userMatches = mc?.totalMatches ?? 0;
  const userWinRate = userMatches > 0 ? Math.round((userWins / userMatches) * 100) : 0;
  const userRep = mc?.reputation ?? 55;
  const userPoints = userTrophies * 260 + userWins * 12 + userRep * 8;

  const seenNames = new Set<string>();
  const entries: Omit<ManagerHallOfFameEntry, 'rank'>[] = [];

  // Always include the user manager first in registry so they never get duplicated
  seenNames.add(normalizeGlobalNameKey(career.managerName));
  entries.push({
    id: 'hof_user',
    name: career.managerName,
    nationality: career.managerProfile?.nationality ?? 'Indonesia',
    clubLabel: userClub?.name ?? 'Klub Anda',
    trophies: userTrophies,
    wins: userWins,
    winRatePct: userWinRate,
    reputation: userRep,
    points: userPoints,
    isUser: true,
    status: 'USER',
  });

  const pushWorldManager = (
    m: NonNullable<CareerState['retiredManagers']>[number],
    status: 'ACTIVE' | 'FREE_AGENT' | 'RETIRED',
  ) => {
    const key = normalizeGlobalNameKey(m.name);
    if (!key || seenNames.has(key)) return;
    seenNames.add(key);
    const clubName =
      status === 'ACTIVE'
        ? (m.clubId ? career.clubs[m.clubId]?.name : undefined) ?? m.clubName ?? 'Active Club'
        : status === 'RETIRED'
        ? m.lastClubName ?? m.clubName ?? 'Retired Legend'
        : m.lastClubName && m.lastClubName !== 'Unattached'
        ? `${m.lastClubName} (Free)`
        : 'Free Agent';
    const wins = Math.max(0, Math.round(m.careerWins ?? 0));
    const matches = Math.max(0, Math.round(m.careerMatches ?? 0));
    const winRatePct = matches > 0 ? Math.round((wins / matches) * 100) : 0;
    const points =
      m.hallOfFamePoints && m.hallOfFamePoints > 0
        ? m.hallOfFamePoints
        : m.trophies * 260 + wins * 12 + m.reputation * 8;

    entries.push({
      id: m.id,
      name: m.name,
      nationality: m.nationality,
      age: m.age,
      clubLabel: clubName,
      tacticalStyle: m.tacticalStyle,
      trophies: m.trophies,
      wins,
      winRatePct,
      reputation: m.reputation,
      points,
      status,
      isRegenFromPlayer: m.isRegenFromPlayer,
    });
  };

  for (const m of Object.values(career.worldManagers ?? {})) {
    if (!m || m.isRetired) continue;
    pushWorldManager(m, 'ACTIVE');
  }
  for (const m of career.freeAgentManagers ?? []) {
    if (!m || m.isRetired) continue;
    pushWorldManager(m, 'FREE_AGENT');
  }
  for (const m of career.retiredManagers ?? []) {
    if (!m) continue;
    pushWorldManager(m, 'RETIRED');
  }

  // Legacy fallback only if worldManagers has not been hydrated yet
  if (entries.length <= 1) {
    const legends: Omit<ManagerHallOfFameEntry, 'points' | 'rank'>[] = [
      { id: 'hof_1', name: 'Pep Guardiola', nationality: 'Spain', clubLabel: 'Manchester City / Barcelona', trophies: 14, wins: 312, winRatePct: 73, reputation: 96, status: 'ACTIVE' },
      { id: 'hof_2', name: 'Carlo Ancelotti', nationality: 'Italy', clubLabel: 'Real Madrid / AC Milan', trophies: 12, wins: 298, winRatePct: 68, reputation: 95, status: 'ACTIVE' },
      { id: 'hof_3', name: 'Jürgen Klopp', nationality: 'Germany', clubLabel: 'Liverpool / B. Dortmund', trophies: 8, wins: 254, winRatePct: 64, reputation: 92, status: 'FREE_AGENT' },
      { id: 'hof_4', name: 'José Mourinho', nationality: 'Portugal', clubLabel: 'Porto / Inter / Chelsea', trophies: 10, wins: 268, winRatePct: 63, reputation: 91, status: 'FREE_AGENT' },
      { id: 'hof_5', name: 'Luis Enrique', nationality: 'Spain', clubLabel: 'PSG / Barcelona', trophies: 7, wins: 205, winRatePct: 66, reputation: 89, status: 'ACTIVE' },
      { id: 'hof_6', name: 'Hajime Moriyasu', nationality: 'Japan', clubLabel: 'Sanfrecce / Japan', trophies: 5, wins: 174, winRatePct: 63, reputation: 86, status: 'FREE_AGENT' },
      { id: 'hof_7', name: 'Ange Postecoglou', nationality: 'Australia', clubLabel: 'Yokohama FM / Celtic', trophies: 5, wins: 166, winRatePct: 61, reputation: 85, status: 'ACTIVE' },
      { id: 'hof_8', name: 'Shin Tae-yong', nationality: 'South Korea', clubLabel: 'Seongnam / Korea', trophies: 4, wins: 148, winRatePct: 58, reputation: 84, status: 'FREE_AGENT' },
      { id: 'hof_9', name: 'Bojan Hodak', nationality: 'Croatia', clubLabel: 'Persib / Kuala Lumpur', trophies: 5, wins: 138, winRatePct: 64, reputation: 82, status: 'ACTIVE' },
    ];
    for (const l of legends) {
      entries.push({
        ...l,
        points: l.trophies * 260 + l.wins * 12 + l.reputation * 8,
      });
    }
  }

  return entries
    .sort((a, b) => b.points - a.points)
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

export interface GlobalHallOfFameSlotInput {
  id: string;
  managerName: string;
  clubName: string;
  leagueName?: string;
  managerReputation?: number;
  managerTrophies?: number;
  managerWins?: number;
  managerMatches?: number;
  season?: number;
  week?: number;
}

const WORLD_HALL_OF_FAME_LEGENDS: Omit<ManagerHallOfFameEntry, 'points' | 'rank'>[] = [
  { id: 'ghof_1', name: 'Pep Guardiola', nationality: 'Spain', clubLabel: 'Manchester City', tacticalStyle: 'Tiki-Taka', trophies: 38, wins: 668, winRatePct: 74, reputation: 98, status: 'ACTIVE' },
  { id: 'ghof_2', name: 'Carlo Ancelotti', nationality: 'Italy', clubLabel: 'Real Madrid', tacticalStyle: 'Balanced', trophies: 30, wins: 782, winRatePct: 63, reputation: 97, status: 'ACTIVE' },
  { id: 'ghof_3', name: 'José Mourinho', nationality: 'Portugal', clubLabel: 'Fenerbahçe / Porto', tacticalStyle: 'Low-Block Counter', trophies: 26, wins: 724, winRatePct: 62, reputation: 93, status: 'ACTIVE' },
  { id: 'ghof_4', name: 'Jürgen Klopp', nationality: 'Germany', clubLabel: 'Liverpool / B. Dortmund', tacticalStyle: 'Gegenpress', trophies: 13, wins: 586, winRatePct: 59, reputation: 94, status: 'FREE_AGENT' },
  { id: 'ghof_5', name: 'Diego Simeone', nationality: 'Argentina', clubLabel: 'Atlético Madrid', tacticalStyle: 'Low-Block Counter', trophies: 10, wins: 492, winRatePct: 58, reputation: 92, status: 'ACTIVE' },
  { id: 'ghof_6', name: 'Luis Enrique', nationality: 'Spain', clubLabel: 'Paris Saint-Germain', tacticalStyle: 'Vertical Possession', trophies: 16, wins: 348, winRatePct: 65, reputation: 91, status: 'ACTIVE' },
  { id: 'ghof_7', name: 'Massimiliano Allegri', nationality: 'Italy', clubLabel: 'Juventus / AC Milan', tacticalStyle: 'Catenaccio', trophies: 14, wins: 432, winRatePct: 59, reputation: 89, status: 'FREE_AGENT' },
  { id: 'ghof_8', name: 'Antonio Conte', nationality: 'Italy', clubLabel: 'Napoli / Inter Milan', tacticalStyle: 'Wing Play', trophies: 10, wins: 398, winRatePct: 63, reputation: 90, status: 'ACTIVE' },
  { id: 'ghof_9', name: 'Hansi Flick', nationality: 'Germany', clubLabel: 'FC Barcelona', tacticalStyle: 'Gegenpress', trophies: 9, wins: 194, winRatePct: 72, reputation: 91, status: 'ACTIVE' },
  { id: 'ghof_10', name: 'Unai Emery', nationality: 'Spain', clubLabel: 'Aston Villa / Sevilla', tacticalStyle: 'Direct Counter', trophies: 11, wins: 518, winRatePct: 55, reputation: 89, status: 'ACTIVE' },
  { id: 'ghof_11', name: 'Thomas Tuchel', nationality: 'Germany', clubLabel: 'Chelsea / Bayern', tacticalStyle: 'Vertical Possession', trophies: 11, wins: 356, winRatePct: 61, reputation: 90, status: 'ACTIVE' },
  { id: 'ghof_12', name: 'Simone Inzaghi', nationality: 'Italy', clubLabel: 'Inter Milan', tacticalStyle: 'Wing Play', trophies: 9, wins: 298, winRatePct: 64, reputation: 91, status: 'ACTIVE' },
  { id: 'ghof_13', name: 'Xabi Alonso', nationality: 'Spain', clubLabel: 'Bayer Leverkusen', tacticalStyle: 'Vertical Possession', trophies: 4, wins: 112, winRatePct: 71, reputation: 91, status: 'ACTIVE' },
  { id: 'ghof_14', name: 'Mikel Arteta', nationality: 'Spain', clubLabel: 'Arsenal', tacticalStyle: 'Vertical Possession', trophies: 3, wins: 168, winRatePct: 62, reputation: 90, status: 'ACTIVE' },
  { id: 'ghof_15', name: 'Arne Slot', nationality: 'Netherlands', clubLabel: 'Liverpool / Feyenoord', tacticalStyle: 'Gegenpress', trophies: 4, wins: 184, winRatePct: 66, reputation: 89, status: 'ACTIVE' },
  { id: 'ghof_16', name: 'Gian Piero Gasperini', nationality: 'Italy', clubLabel: 'Atalanta', tacticalStyle: 'Gegenpress', trophies: 2, wins: 342, winRatePct: 52, reputation: 87, status: 'ACTIVE' },
  { id: 'ghof_17', name: 'Marcelo Gallardo', nationality: 'Argentina', clubLabel: 'River Plate', tacticalStyle: 'Gegenpress', trophies: 15, wins: 268, winRatePct: 57, reputation: 87, status: 'ACTIVE' },
  { id: 'ghof_18', name: 'Abel Ferreira', nationality: 'Portugal', clubLabel: 'Palmeiras', tacticalStyle: 'Direct Counter', trophies: 10, wins: 214, winRatePct: 61, reputation: 86, status: 'ACTIVE' },
  { id: 'ghof_19', name: 'Ruben Amorim', nationality: 'Portugal', clubLabel: 'Sporting CP / Man Utd', tacticalStyle: 'Wing Play', trophies: 5, wins: 176, winRatePct: 69, reputation: 87, status: 'ACTIVE' },
  { id: 'ghof_20', name: 'Roberto De Zerbi', nationality: 'Italy', clubLabel: 'Marseille / Brighton', tacticalStyle: 'Tiki-Taka', trophies: 1, wins: 162, winRatePct: 48, reputation: 85, status: 'ACTIVE' },
  { id: 'ghof_21', name: 'Hajime Moriyasu', nationality: 'Japan', clubLabel: 'Sanfrecce / Japan', tacticalStyle: 'Direct Counter', trophies: 5, wins: 204, winRatePct: 61, reputation: 86, status: 'ACTIVE' },
  { id: 'ghof_22', name: 'Ange Postecoglou', nationality: 'Australia', clubLabel: 'Tottenham / Yokohama FM', tacticalStyle: 'Gegenpress', trophies: 8, wins: 274, winRatePct: 56, reputation: 85, status: 'ACTIVE' },
  { id: 'ghof_23', name: 'Shin Tae-yong', nationality: 'South Korea', clubLabel: 'Seongnam / Indonesia', tacticalStyle: 'Direct Counter', trophies: 4, wins: 162, winRatePct: 56, reputation: 84, status: 'FREE_AGENT' },
  { id: 'ghof_24', name: 'Bojan Hodak', nationality: 'Croatia', clubLabel: 'Persib Bandung', tacticalStyle: 'Low-Block Counter', trophies: 6, wins: 158, winRatePct: 63, reputation: 83, status: 'ACTIVE' },
  { id: 'ghof_25', name: 'Stefano Cugurra', nationality: 'Brazil', clubLabel: 'Bali United / Persija', tacticalStyle: 'Wing Play', trophies: 4, wins: 174, winRatePct: 58, reputation: 81, status: 'ACTIVE' },
];

export function getGlobalTop25HallOfFame(
  savedCareers: GlobalHallOfFameSlotInput[] = [],
): ManagerHallOfFameEntry[] {
  const entries: Omit<ManagerHallOfFameEntry, 'rank'>[] = WORLD_HALL_OF_FAME_LEGENDS.map((l) => ({
    ...l,
    points: l.trophies * 260 + l.wins * 12 + l.reputation * 8,
  }));

  const seenUserNames = new Set<string>();
  for (const slot of savedCareers) {
    const key = normalizeGlobalNameKey(slot.managerName);
    if (!key || seenUserNames.has(key)) continue;
    seenUserNames.add(key);
    const trophies = slot.managerTrophies ?? 0;
    const wins =
      slot.managerWins ??
      Math.max(0, ((slot.season ?? 1) - 1) * 18 + Math.floor((slot.week ?? 1) * 0.6));
    const matches =
      slot.managerMatches ?? Math.max(wins, ((slot.season ?? 1) - 1) * 34 + (slot.week ?? 1));
    const winRatePct = matches > 0 ? Math.round((wins / matches) * 100) : 0;
    const rep = slot.managerReputation ?? 60;
    const points = trophies * 260 + wins * 12 + rep * 8;
    entries.push({
      id: `user_${slot.id}`,
      name: slot.managerName,
      nationality: 'Manager',
      clubLabel: slot.clubName,
      trophies,
      wins,
      winRatePct,
      reputation: rep,
      points,
      isUser: true,
      status: 'USER',
    });
  }

  return entries
    .sort((a, b) => b.points - a.points)
    .slice(0, 25)
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}


