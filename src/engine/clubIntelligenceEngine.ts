import {
  ActiveNavTab,
  CareerState,
  Club,
  FinanceLedgerEntry,
  Fixture,
  IncomingTransferOffer,
  Language,
  MatchRecord,
  Player,
  Position,
  StaffMember,
} from '../types/game';
import { diffDaysISO } from './fmEngine';
import {
  getSortedStandings,
  getSquadRegistrationStatus,
  getUrgentManagerItems,
  getUserNextFixture,
} from './seasonEngine';

export type ActionPriority = 'CRITICAL' | 'IMPORTANT' | 'INFO';
export type PositionBand = 'GK' | 'DEF' | 'MID' | 'ATT';

export interface ManagerActionItem {
  id: string;
  priority: ActionPriority;
  entity: string;
  titleId: string;
  titleEn: string;
  descriptionId: string;
  descriptionEn: string;
  statusId: string;
  statusEn: string;
  actionLabelId: string;
  actionLabelEn: string;
  destination:
    | { type: 'TAB'; tab: ActiveNavTab; focusTarget?: string }
    | { type: 'INBOX_VIEW'; messageId?: string }
    | { type: 'PLAYER'; player: Player }
    | { type: 'MATCH_PREP' }
    | { type: 'PRESS_CONFERENCE' };
}

export interface SquadDepthRow {
  band: PositionBand;
  count: number;
  available: number;
  minRecommended: number;
  status: 'SHORT' | 'THIN' | 'ADEQUATE';
}

export interface SquadIntelligenceSummary {
  total: number;
  registeredCount: number;
  maxRegistered: number;
  available: number;
  injured: Player[];
  suspended: Player[];
  lowCondition: Player[];
  expiringContracts: Player[];
  avgMorale: number | null;
  avgCondition: number | null;
  depth: SquadDepthRow[];
}

export interface ValidPerformer {
  player: Player;
  apps: number;
  goals: number;
  assists: number;
  avgRating: number;
}

export interface PlayerPerformanceIntelligence {
  hasMatchData: boolean;
  totalAppsTracked: number;
  topPerformers: ValidPerformer[];
  highestAbilityPlayer: Player | null;
}

export interface MatchPreparationIntelligence {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  opponent: Club;
  isHome: boolean;
  daysUntil: number;
  availableCount: number;
  injuredPlayers: Player[];
  suspendedPlayers: Player[];
  lowConditionPlayers: Player[];
  tacticalFamiliarity: number | null;
  opponentForm: Array<'W' | 'D' | 'L'>;
  opponentRank: number | null;
  opponentAnalysisReady: boolean;
  opponentAnalysisNoteId: string;
  opponentAnalysisNoteEn: string;
}

export interface TacticalIntelligenceSummary {
  formation: string;
  mentality: string;
  playingStyleLabelId: string;
  playingStyleLabelEn: string;
  tempo: string;
  pressing: string;
  defensiveLine: string;
  familiarity: number | null;
  strengthsId: string[];
  strengthsEn: string[];
  weaknessesId: string[];
  weaknessesEn: string[];
  hasMatchTrendData: boolean;
  recentGoalsFor: number;
  recentGoalsAgainst: number;
  recentSampleSize: number;
  trendNoteId: string;
  trendNoteEn: string;
}

export interface RecentMatchResultItem {
  fixtureId: string;
  matchId?: string;
  date: string;
  opponent: Club | null;
  opponentId: string;
  isHome: boolean;
  goalsFor: number;
  goalsAgainst: number;
  outcome: 'W' | 'D' | 'L';
}

export interface RecentFormIntelligence {
  results: RecentMatchResultItem[];
  sequence: Array<'W' | 'D' | 'L'>;
  goalsFor: number;
  goalsAgainst: number;
  upcomingFixtures: Array<{
    fixture: Fixture;
    opponent: Club | null;
    isHome: boolean;
    daysAway: number;
  }>;
  leagueRank: number | null;
  leagueTotal: number;
  points: number;
  goalDifference: number;
  played: number;
  gapToLeader: number | null;
  targetPosition: number;
}

export interface TransferOfferIntelItem {
  offer: IncomingTransferOffer;
  player: Player;
  buyingClub: Club;
  totalValue: number;
  isUrgent: boolean;
}

export interface FinancialOverviewIntelligence {
  balance: number;
  transferBudget: number;
  wageBudgetWeekly: number;
  currentWeeklyWages: number;
  wageUtilizationPct: number | null;
  recentEntries: FinanceLedgerEntry[];
  concernsId: string[];
  concernsEn: string[];
}

export interface AssistantCoachInsightData {
  staff: StaffMember;
  roleLabelId: string;
  roleLabelEn: string;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  confidenceScore: number;
  observationId: string;
  observationEn: string;
  evidenceId: string;
  evidenceEn: string;
  recommendationId: string;
  recommendationEn: string;
  riskId: string;
  riskEn: string;
  destination: ActiveNavTab;
}

export function getPositionBand(pos: Position): PositionBand {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'DM' || pos === 'CM' || pos === 'AM') return 'MID';
  return 'ATT';
}

function isPlayerInjured(p: Player): boolean {
  return (p.injuryDays ?? 0) > 0 || Boolean(p.injured) || (p.concussionProtocolDays ?? 0) > 0;
}

function isPlayerSuspended(p: Player): boolean {
  return (p.suspendedMatches ?? 0) > 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function staffRoleLabel(role: StaffMember['role'], lang: Language): string {
  const map: Record<StaffMember['role'], { id: string; en: string }> = {
    AssistantManager: { id: 'Asisten Manajer', en: 'Assistant Manager' },
    AttackingCoach: { id: 'Pelatih Serangan', en: 'Attacking Coach' },
    DefensiveGKCoach: { id: 'Pelatih Bertahan & Kiper', en: 'Defensive / GK Coach' },
    FitnessCoach: { id: 'Pelatih Fisik', en: 'Fitness Coach' },
    HeadOfYouth: { id: 'Kepala Akademi', en: 'Head of Youth' },
    ChiefScout: { id: 'Kepala Pemandu Bakat', en: 'Chief Scout' },
    HeadPhysio: { id: 'Kepala Medis', en: 'Head Physio' },
    SetPieceCoach: { id: 'Pelatih Bola Mati', en: 'Set-Piece Coach' },
    PerformanceAnalyst: { id: 'Analis Performa', en: 'Performance Analyst' },
  };
  return map[role]?.[lang] ?? role;
}

export function getActiveClubSquad(career: CareerState, clubId: string): Player[] {
  return Object.values(career.players).filter(
    (p) =>
      p.clubId === clubId &&
      !p.isAcademy &&
      !(p.isLoanedOut && p.loanedFromClubId === clubId),
  );
}

export function buildSquadIntelligence(
  career: CareerState,
  clubId: string,
  precomputedSquad?: Player[],
): SquadIntelligenceSummary {
  const squad = precomputedSquad ?? getActiveClubSquad(career, clubId);
  const reg = getSquadRegistrationStatus(career, clubId);

  const injured = squad.filter(isPlayerInjured);
  const suspended = squad.filter(isPlayerSuspended);
  const available = squad.filter((p) => !isPlayerInjured(p) && !isPlayerSuspended(p) && !p.onInternationalDuty);
  const lowCondition = squad.filter((p) => !isPlayerInjured(p) && p.fitness < 75);
  const expiringContracts = squad.filter((p) => (p.contractYears ?? 0) <= 1);

  const avgMorale =
    squad.length > 0
      ? Math.round(squad.reduce((sum, p) => sum + (p.morale ?? 0), 0) / squad.length)
      : null;
  const avgCondition =
    squad.length > 0
      ? Math.round(squad.reduce((sum, p) => sum + (p.fitness ?? 0), 0) / squad.length)
      : null;

  const recommended: Record<PositionBand, number> = {
    GK: 2,
    DEF: 6,
    MID: 5,
    ATT: 4,
  };

  const depth: SquadDepthRow[] = (['GK', 'DEF', 'MID', 'ATT'] as PositionBand[]).map((band) => {
    const group = squad.filter((p) => getPositionBand(p.position) === band);
    const avail = group.filter((p) => !isPlayerInjured(p) && !isPlayerSuspended(p)).length;
    const minRecommended = recommended[band];
    const status: SquadDepthRow['status'] =
      avail < minRecommended - 1 ? 'SHORT' : avail < minRecommended ? 'THIN' : 'ADEQUATE';
    return {
      band,
      count: group.length,
      available: avail,
      minRecommended,
      status,
    };
  });

  return {
    total: squad.length,
    registeredCount: reg.registeredIds.length,
    maxRegistered: reg.maxSquad,
    available: available.length,
    injured,
    suspended,
    lowCondition,
    expiringContracts,
    avgMorale,
    avgCondition,
    depth,
  };
}

export function buildPlayerPerformanceIntelligence(squad: Player[]): PlayerPerformanceIntelligence {
  const validPerformers: ValidPerformer[] = squad
    .filter((p) => (p.seasonStats?.apps ?? 0) > 0 && (p.seasonStats?.ratingCount ?? 0) > 0)
    .map((p) => ({
      player: p,
      apps: p.seasonStats.apps,
      goals: p.seasonStats.goals,
      assists: p.seasonStats.assists,
      avgRating: p.seasonStats.ratingSum / p.seasonStats.ratingCount,
    }))
    .sort((a, b) => {
      if (Math.abs(b.avgRating - a.avgRating) > 0.01) return b.avgRating - a.avgRating;
      if (b.apps !== a.apps) return b.apps - a.apps;
      return b.goals + b.assists - (a.goals + a.assists);
    });

  const highestAbilityPlayer =
    squad.length > 0 ? [...squad].sort((a, b) => b.ca - a.ca)[0] : null;

  return {
    hasMatchData: validPerformers.length > 0,
    totalAppsTracked: validPerformers.reduce((sum, p) => sum + p.apps, 0),
    topPerformers: validPerformers.slice(0, 3),
    highestAbilityPlayer,
  };
}

export function buildRecentFormIntelligence(
  career: CareerState,
  userClub: Club,
  precomputedStandings?: ReturnType<typeof getSortedStandings>,
): RecentFormIntelligence {
  const playedFixtures = career.fixtures
    .filter(
      (f) =>
        f.played &&
        (f.homeClubId === userClub.id || f.awayClubId === userClub.id) &&
        typeof f.homeGoals === 'number' &&
        typeof f.awayGoals === 'number',
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const recentRecords = (career.matchRecords ?? []) as MatchRecord[];
  const latestFive: RecentMatchResultItem[] = playedFixtures.slice(0, 5).map((f) => {
    const isHome = f.homeClubId === userClub.id;
    const opponentId = isHome ? f.awayClubId : f.homeClubId;
    const goalsFor = isHome ? f.homeGoals! : f.awayGoals!;
    const goalsAgainst = isHome ? f.awayGoals! : f.homeGoals!;
    const outcome: 'W' | 'D' | 'L' =
      goalsFor > goalsAgainst ? 'W' : goalsFor < goalsAgainst ? 'L' : 'D';
    const matchingRecord = recentRecords.find((r) => r.fixtureId === f.id);
    return {
      fixtureId: f.id,
      matchId: matchingRecord?.id,
      date: f.date,
      opponent: career.clubs[opponentId] ?? null,
      opponentId,
      isHome,
      goalsFor,
      goalsAgainst,
      outcome,
    };
  });

  const sequence = [...latestFive].reverse().map((m) => m.outcome);
  const goalsFor = latestFive.reduce((sum, m) => sum + m.goalsFor, 0);
  const goalsAgainst = latestFive.reduce((sum, m) => sum + m.goalsAgainst, 0);

  const upcomingFixtures = career.fixtures
    .filter(
      (f) =>
        !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3)
    .map((f) => {
      const isHome = f.homeClubId === userClub.id;
      const oppId = isHome ? f.awayClubId : f.homeClubId;
      return {
        fixture: f,
        opponent: career.clubs[oppId] ?? null,
        isHome,
        daysAway: Math.max(0, diffDaysISO(career.currentDate, f.date)),
      };
    });

  const standings = precomputedStandings ?? getSortedStandings(career, userClub.tier, userClub.group);
  const idx = standings.findIndex((s) => s.clubId === userClub.id);
  const entry = idx >= 0 ? standings[idx] : null;
  const leaderPts = standings[0]?.points ?? 0;

  return {
    results: latestFive,
    sequence,
    goalsFor,
    goalsAgainst,
    upcomingFixtures,
    leagueRank: idx >= 0 ? idx + 1 : null,
    leagueTotal: standings.length,
    points: entry?.points ?? 0,
    goalDifference: entry ? entry.gf - entry.ga : 0,
    played: entry?.played ?? 0,
    gapToLeader: idx >= 0 ? leaderPts - (entry?.points ?? 0) : null,
    targetPosition: userClub.targetPosition,
  };
}

export function buildMatchPreparationIntelligence(
  career: CareerState,
  userClub: Club,
  squadIntel: SquadIntelligenceSummary,
  precomputedUserStandings?: ReturnType<typeof getSortedStandings>,
): MatchPreparationIntelligence | null {
  const fixture = getUserNextFixture(career);
  if (!fixture) return null;
  const homeClub = career.clubs[fixture.homeClubId];
  const awayClub = career.clubs[fixture.awayClubId];
  if (!homeClub || !awayClub) return null;

  const isHome = fixture.homeClubId === userClub.id;
  const opponent = isHome ? awayClub : homeClub;
  const daysUntil = Math.max(0, diffDaysISO(career.currentDate, fixture.date));

  const oppStandings =
    precomputedUserStandings &&
    opponent.tier === userClub.tier &&
    opponent.group === userClub.group
      ? precomputedUserStandings
      : getSortedStandings(career, opponent.tier, opponent.group);
  const oppIdx = oppStandings.findIndex((s) => s.clubId === opponent.id);
  const oppEntry = oppIdx >= 0 ? oppStandings[oppIdx] : null;

  const oppRecentFromFixtures: Array<'W' | 'D' | 'L'> = career.fixtures
    .filter(
      (f) =>
        f.played &&
        (f.homeClubId === opponent.id || f.awayClubId === opponent.id) &&
        typeof f.homeGoals === 'number' &&
        typeof f.awayGoals === 'number',
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)
    .reverse()
    .map((f) => {
      const gf = f.homeClubId === opponent.id ? f.homeGoals! : f.awayGoals!;
      const ga = f.homeClubId === opponent.id ? f.awayGoals! : f.homeGoals!;
      return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
    });

  const opponentForm =
    oppEntry && oppEntry.form.length > 0 ? oppEntry.form.slice(-5) : oppRecentFromFixtures;

  const hasAnalyst = Object.values(career.staff ?? {}).some(
    (s) => s.clubId === userClub.id && (s.role === 'PerformanceAnalyst' || s.role === 'ChiefScout'),
  );
  const hasPlayedOpponent = career.fixtures.some(
    (f) =>
      f.played &&
      ((f.homeClubId === userClub.id && f.awayClubId === opponent.id) ||
        (f.awayClubId === userClub.id && f.homeClubId === opponent.id)),
  );
  const opponentAnalysisReady = hasAnalyst || hasPlayedOpponent || opponentForm.length > 0;

  return {
    fixture,
    homeClub,
    awayClub,
    opponent,
    isHome,
    daysUntil,
    availableCount: squadIntel.available,
    injuredPlayers: squadIntel.injured,
    suspendedPlayers: squadIntel.suspended,
    lowConditionPlayers: squadIntel.lowCondition,
    tacticalFamiliarity:
      typeof userClub.tactics.familiarity === 'number'
        ? Math.round(userClub.tactics.familiarity)
        : null,
    opponentForm,
    opponentRank: oppIdx >= 0 ? oppIdx + 1 : null,
    opponentAnalysisReady,
    opponentAnalysisNoteId: hasAnalyst
      ? 'Analis performa memantau bentuk lawan.'
      : hasPlayedOpponent
      ? 'Catatan pertemuan sebelumnya tersedia.'
      : opponentForm.length > 0
      ? 'Berdasarkan hasil terbaru di database.'
      : 'Belum ada data laga lawan musim ini.',
    opponentAnalysisNoteEn: hasAnalyst
      ? 'Performance analyst monitoring opponent form.'
      : hasPlayedOpponent
      ? 'Previous head-to-head record available.'
      : opponentForm.length > 0
      ? 'Derived from latest recorded results.'
      : 'No recorded match data for opponent yet.',
  };
}

export function buildTacticalIntelligence(
  userClub: Club,
  squad: Player[],
  squadIntel: SquadIntelligenceSummary,
  recentForm: RecentFormIntelligence,
): TacticalIntelligenceSummary {
  const ti = userClub.tactics.teamInstructions;
  let playingStyleLabelId = 'Seimbang';
  let playingStyleLabelEn = 'Balanced';

  if (ti.counterPress && (ti.pressing === 'High' || ti.pressing === 'Urgent')) {
    playingStyleLabelId = 'Pressing Tinggi & Transisi Cepat';
    playingStyleLabelEn = 'High Press & Counter-Press';
  } else if (ti.playOutFromBack && ti.tempo === 'Lower') {
    playingStyleLabelId = 'Penguasaan Bola Terkontrol';
    playingStyleLabelEn = 'Controlled Possession';
  } else if (ti.counterAttack && ti.directness === 'More Direct') {
    playingStyleLabelId = 'Serangan Balik Langsung';
    playingStyleLabelEn = 'Direct Counter-Attack';
  } else if (ti.mentality === 'Attacking' || ti.mentality === 'Positive') {
    playingStyleLabelId = 'Menyerang Proaktif';
    playingStyleLabelEn = 'Proactive Attacking';
  } else if (ti.mentality === 'Defensive' || ti.mentality === 'Very Defensive') {
    playingStyleLabelId = 'Blok Rendah & Disiplin';
    playingStyleLabelEn = 'Compact Low Block';
  }

  const strengthsId: string[] = [];
  const strengthsEn: string[] = [];
  const weaknessesId: string[] = [];
  const weaknessesEn: string[] = [];

  if (squad.length > 0) {
    const avg = (fn: (p: Player) => number) =>
      squad.reduce((s, p) => s + fn(p), 0) / squad.length;
    const avgPace = avg((p) => p.attributes.pace);
    const avgPassing = avg((p) => p.attributes.passing);
    const avgTackling = avg((p) => p.attributes.tackling);
    const avgStamina = avg((p) => p.attributes.stamina);

    if (avgPassing >= 64) {
      strengthsId.push(`Umpan tim kuat (rata-rata ${Math.round(avgPassing)})`);
      strengthsEn.push(`Strong passing base (avg ${Math.round(avgPassing)})`);
    }
    if (avgPace >= 66) {
      strengthsId.push(`Kecepatan skuad baik (rata-rata ${Math.round(avgPace)})`);
      strengthsEn.push(`Good squad pace (avg ${Math.round(avgPace)})`);
    }
    if (avgTackling >= 64) {
      strengthsId.push(`Soliditas bertahan (tekel ${Math.round(avgTackling)})`);
      strengthsEn.push(`Defensive solidity (tackling ${Math.round(avgTackling)})`);
    }
    if (avgStamina < 60 && (ti.pressing === 'High' || ti.pressing === 'Urgent')) {
      weaknessesId.push(`Stamina (${Math.round(avgStamina)}) terbatas untuk pressing tinggi`);
      weaknessesEn.push(`Limited stamina (${Math.round(avgStamina)}) for high pressing`);
    }
  }

  const shortBands = squadIntel.depth.filter((d) => d.status === 'SHORT');
  if (shortBands.length > 0) {
    const names = shortBands.map((b) => b.band).join(', ');
    weaknessesId.push(`Kedalaman tipis di lini: ${names}`);
    weaknessesEn.push(`Short depth in: ${names}`);
  }
  if (squadIntel.lowCondition.length >= 3) {
    weaknessesId.push(`${squadIntel.lowCondition.length} pemain kondisi < 75%`);
    weaknessesEn.push(`${squadIntel.lowCondition.length} players below 75% condition`);
  }
  if ((userClub.tactics.familiarity ?? 100) < 65) {
    weaknessesId.push(`Pemahaman taktik masih ${Math.round(userClub.tactics.familiarity)}%`);
    weaknessesEn.push(`Tactical familiarity still at ${Math.round(userClub.tactics.familiarity)}%`);
  }

  const sample = recentForm.results.length;
  const hasMatchTrendData = sample > 0;
  let trendNoteId = 'Belum ada data laga untuk menilai efektivitas taktik.';
  let trendNoteEn = 'No match data yet to evaluate tactical effectiveness.';
  if (hasMatchTrendData) {
    const wins = recentForm.results.filter((r) => r.outcome === 'W').length;
    const losses = recentForm.results.filter((r) => r.outcome === 'L').length;
    trendNoteId = `${sample} laga terakhir: ${wins}M, ${sample - wins - losses}S, ${losses}K · ${recentForm.goalsFor} gol cetak / ${recentForm.goalsAgainst} kebobolan.`;
    trendNoteEn = `Last ${sample} matches: ${wins}W ${sample - wins - losses}D ${losses}L · ${recentForm.goalsFor} GF / ${recentForm.goalsAgainst} GA.`;
  }

  return {
    formation: userClub.tactics.formation,
    mentality: ti.mentality,
    playingStyleLabelId,
    playingStyleLabelEn,
    tempo: ti.tempo,
    pressing: ti.pressing,
    defensiveLine: ti.defensiveLine,
    familiarity:
      typeof userClub.tactics.familiarity === 'number'
        ? Math.round(userClub.tactics.familiarity)
        : null,
    strengthsId,
    strengthsEn,
    weaknessesId,
    weaknessesEn,
    hasMatchTrendData,
    recentGoalsFor: recentForm.goalsFor,
    recentGoalsAgainst: recentForm.goalsAgainst,
    recentSampleSize: sample,
    trendNoteId,
    trendNoteEn,
  };
}

export function buildTransferIntelligence(
  career: CareerState,
  userClubId: string,
): TransferOfferIntelItem[] {
  return (career.incomingOffers ?? [])
    .filter((o) => o.status === 'PENDING' || o.status === 'COUNTERED')
    .map((offer) => {
      const player = career.players[offer.playerId];
      const buyingClub = career.clubs[offer.buyingClubId];
      if (!player || !buyingClub || player.clubId !== userClubId) return null;
      return {
        offer,
        player,
        buyingClub,
        totalValue: (offer.feeUpfront ?? 0) + (offer.installments ?? 0),
        isUrgent: offer.status === 'PENDING',
      };
    })
    .filter((x): x is TransferOfferIntelItem => x !== null)
    .sort((a, b) => Number(b.isUrgent) - Number(a.isUrgent) || b.totalValue - a.totalValue);
}

export function buildFinancialOverview(
  userClub: Club,
  squad: Player[],
): FinancialOverviewIntelligence {
  const fin = userClub.finances;
  const currentWeeklyWages = squad.reduce((sum, p) => sum + (p.wageWeekly ?? 0), 0);
  const wageUtilizationPct =
    fin.wageBudgetWeekly > 0 ? Math.round((currentWeeklyWages / fin.wageBudgetWeekly) * 100) : null;

  const recentEntries = [...(fin.ledger ?? [])]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);

  const concernsId: string[] = [];
  const concernsEn: string[] = [];
  if (fin.balance < 0) {
    concernsId.push('Saldo klub sedang negatif.');
    concernsEn.push('Club balance is currently negative.');
  }
  if (wageUtilizationPct !== null && wageUtilizationPct > 100) {
    concernsId.push(`Pengeluaran gaji melewati anggaran (${wageUtilizationPct}%).`);
    concernsEn.push(`Wage bill exceeds weekly budget (${wageUtilizationPct}%).`);
  } else if (wageUtilizationPct !== null && wageUtilizationPct >= 92) {
    concernsId.push(`Penggunaan anggaran gaji tinggi (${wageUtilizationPct}%).`);
    concernsEn.push(`Wage budget utilization is high (${wageUtilizationPct}%).`);
  }

  return {
    balance: fin.balance,
    transferBudget: fin.transferBudget,
    wageBudgetWeekly: fin.wageBudgetWeekly,
    currentWeeklyWages,
    wageUtilizationPct,
    recentEntries,
    concernsId,
    concernsEn,
  };
}

export function buildManagerActionCenter(
  career: CareerState,
  userClub: Club,
  squadIntel: SquadIntelligenceSummary,
  transfers: TransferOfferIntelItem[],
): ManagerActionItem[] {
  const items: ManagerActionItem[] = [];
  const urgent = getUrgentManagerItems(career);

  urgent.forEach((u) => {
    if (u.kind === 'INCOMING_OFFER') {
      items.push({
        id: u.id,
        priority: 'CRITICAL',
        entity: u.titleEn.replace('Incoming Offer: ', ''),
        titleId: u.titleId,
        titleEn: u.titleEn,
        descriptionId: u.subtitleId,
        descriptionEn: u.subtitleEn,
        statusId: 'Menunggu keputusan',
        statusEn: 'Decision required',
        actionLabelId: 'Tinjau',
        actionLabelEn: 'Review',
        destination: { type: 'TAB', tab: 'transfers' },
      });
      return;
    }
    if (u.kind === 'SQUAD_REGISTRATION' || u.kind === 'DEADLINE_DAY') {
      items.push({
        id: u.id,
        priority: 'CRITICAL',
        entity: userClub.shortName,
        titleId: u.titleId,
        titleEn: u.titleEn,
        descriptionId: u.subtitleId,
        descriptionEn: u.subtitleEn,
        statusId: 'Mendesak',
        statusEn: 'Urgent',
        actionLabelId: 'Selesaikan',
        actionLabelEn: 'Resolve',
        destination: { type: 'TAB', tab: u.kind === 'SQUAD_REGISTRATION' ? 'squad' : 'transfers' },
      });
      return;
    }
    if (u.kind === 'PRESS_CONFERENCE') {
      items.push({
        id: u.id,
        priority: 'CRITICAL',
        entity: 'Media',
        titleId: u.titleId,
        titleEn: u.titleEn,
        descriptionId: u.subtitleId,
        descriptionEn: u.subtitleEn,
        statusId: 'Menunggu respons',
        statusEn: 'Pending',
        actionLabelId: 'Hadiri',
        actionLabelEn: 'Attend',
        destination: { type: 'PRESS_CONFERENCE' },
      });
      return;
    }
    if (u.kind === 'MATCHDAY') {
      items.push({
        id: u.id,
        priority: 'CRITICAL',
        entity: 'Matchday',
        titleId: u.titleId,
        titleEn: u.titleEn,
        descriptionId: u.subtitleId,
        descriptionEn: u.subtitleEn,
        statusId: 'Hari ini',
        statusEn: 'Today',
        actionLabelId: 'Persiapan',
        actionLabelEn: 'Prepare',
        destination: { type: 'MATCH_PREP' },
      });
      return;
    }
    items.push({
      id: u.id,
      priority: 'IMPORTANT',
      entity: userClub.shortName,
      titleId: u.titleId,
      titleEn: u.titleEn,
      descriptionId: u.subtitleId,
      descriptionEn: u.subtitleEn,
      statusId: 'Perlu ditinjau',
      statusEn: 'Review',
      actionLabelId: 'Buka',
      actionLabelEn: 'Open',
      destination:
        u.playerId && career.players[u.playerId]
          ? { type: 'PLAYER', player: career.players[u.playerId] }
          : { type: 'INBOX_VIEW', messageId: u.inboxMessageId },
    });
  });

  // Ensure countered offers appear as IMPORTANT if not already listed
  transfers
    .filter((t) => t.offer.status === 'COUNTERED')
    .slice(0, 2)
    .forEach((t) => {
      items.push({
        id: `offer_ctr_${t.offer.id}`,
        priority: 'IMPORTANT',
        entity: t.buyingClub.shortName,
        titleId: `Negosiasi: ${t.player.name}`,
        titleEn: `Negotiation: ${t.player.name}`,
        descriptionId: `Tawaran balasan ke ${t.buyingClub.name} sedang berjalan.`,
        descriptionEn: `Counter-offer with ${t.buyingClub.name} in progress.`,
        statusId: 'Balasan',
        statusEn: 'Countered',
        actionLabelId: 'Transfer',
        actionLabelEn: 'Transfers',
        destination: { type: 'TAB', tab: 'transfers' },
      });
    });

  // Severe / active injuries (non-duplicate summary)
  if (squadIntel.injured.length > 0 && !items.some((i) => i.id.includes('injur'))) {
    const names = squadIntel.injured.slice(0, 2).map((p) => p.name).join(', ');
    items.push({
      id: 'intel_injuries',
      priority: squadIntel.injured.length >= 3 ? 'CRITICAL' : 'IMPORTANT',
      entity: 'Medis',
      titleId: `${squadIntel.injured.length} pemain cedera`,
      titleEn: `${squadIntel.injured.length} injured player(s)`,
      descriptionId: `${names}${squadIntel.injured.length > 2 ? ` +${squadIntel.injured.length - 2}` : ''}`,
      descriptionEn: `${names}${squadIntel.injured.length > 2 ? ` +${squadIntel.injured.length - 2}` : ''}`,
      statusId: 'Tidak tersedia',
      statusEn: 'Unavailable',
      actionLabelId: 'Medis',
      actionLabelEn: 'Medical',
      destination: { type: 'TAB', tab: 'medical' },
    });
  }

  // Expiring contracts
  if (squadIntel.expiringContracts.length > 0) {
    items.push({
      id: 'intel_contracts',
      priority: 'IMPORTANT',
      entity: 'Kontrak',
      titleId: `${squadIntel.expiringContracts.length} kontrak segera berakhir`,
      titleEn: `${squadIntel.expiringContracts.length} expiring contract(s)`,
      descriptionId: squadIntel.expiringContracts
        .slice(0, 2)
        .map((p) => p.name)
        .join(', '),
      descriptionEn: squadIntel.expiringContracts
        .slice(0, 2)
        .map((p) => p.name)
        .join(', '),
      statusId: '≤ 1 tahun',
      statusEn: '≤ 1 year',
      actionLabelId: 'Skuad',
      actionLabelEn: 'Squad',
      destination: { type: 'TAB', tab: 'squad' },
    });
  }

  // Unread inbox messages grouped cleanly
  const unreadInbox = (career.inbox ?? []).filter((m) => !m.read);
  if (unreadInbox.length > 0) {
    const top = unreadInbox[0];
    items.push({
      id: `inbox_unread_${top.id}`,
      priority: 'INFO',
      entity: top.senderName || 'Inbox',
      titleId: top.titleId,
      titleEn: top.titleEn,
      descriptionId:
        unreadInbox.length > 1
          ? `+${unreadInbox.length - 1} pesan lain belum dibaca.`
          : top.bodyId.slice(0, 88),
      descriptionEn:
        unreadInbox.length > 1
          ? `+${unreadInbox.length - 1} more unread message(s).`
          : top.bodyEn.slice(0, 88),
      statusId: `${unreadInbox.length} baru`,
      statusEn: `${unreadInbox.length} unread`,
      actionLabelId: 'Baca',
      actionLabelEn: 'Read',
      destination: { type: 'INBOX_VIEW', messageId: top.id },
    });
  }

  // Active scouting assignments
  const scoutCount =
    (career.scoutAssignments ?? []).length + (career.regionalScoutAssignments ?? []).length;
  if (scoutCount > 0) {
    items.push({
      id: 'intel_scouting',
      priority: 'INFO',
      entity: 'Scouting',
      titleId: `${scoutCount} penugasan scout aktif`,
      titleEn: `${scoutCount} active scout assignment(s)`,
      descriptionId: 'Pantau laporan pemandu bakat terbaru untuk target transfer.',
      descriptionEn: 'Check latest scout reports for transfer targets.',
      statusId: 'Berjalan',
      statusEn: 'Active',
      actionLabelId: 'Buka',
      actionLabelEn: 'Open',
      destination: { type: 'TAB', tab: 'scouting' },
    });
  }

  const order: Record<ActionPriority, number> = { CRITICAL: 0, IMPORTANT: 1, INFO: 2 };
  return items.sort((a, b) => order[a.priority] - order[b.priority]);
}

export function buildAssistantCoachInsight(
  career: CareerState,
  userClub: Club,
  squadIntel: SquadIntelligenceSummary,
  recentForm: RecentFormIntelligence,
  finIntel: FinancialOverviewIntelligence,
  lang: Language,
): AssistantCoachInsightData | null {
  const clubStaff = Object.values(career.staff ?? {}).filter((s) => s.clubId === userClub.id);
  if (clubStaff.length === 0) return null;

  const priorityOrder: StaffMember['role'][] = [
    'AssistantManager',
    'PerformanceAnalyst',
    'AttackingCoach',
    'DefensiveGKCoach',
    'FitnessCoach',
    'HeadPhysio',
    'ChiefScout',
  ];

  const picked =
    priorityOrder
      .map((role) => clubStaff.find((s) => s.role === role))
      .find((s): s is StaffMember => Boolean(s)) ?? clubStaff[0];

  const tacScore = clamp(Math.round((picked.attributes.tactical ?? 10) * 5), 25, 96);
  const fitScore = clamp(Math.round((picked.attributes.fitness ?? 10) * 5), 25, 96);
  const judgeScore = clamp(Math.round((picked.attributes.judging ?? 10) * 5), 25, 96);

  const toConfidence = (score: number): 'LOW' | 'MEDIUM' | 'HIGH' =>
    score >= 75 ? 'HIGH' : score >= 52 ? 'MEDIUM' : 'LOW';

  // Priority 1: Low condition / congestion fatigue
  if (squadIntel.lowCondition.length >= 3) {
    const score = Math.round((fitScore + tacScore) / 2);
    return {
      staff: picked,
      roleLabelId: staffRoleLabel(picked.role, 'id'),
      roleLabelEn: staffRoleLabel(picked.role, 'en'),
      confidence: toConfidence(score),
      confidenceScore: score,
      observationId: `${squadIntel.lowCondition.length} pemain memiliki kebugaran di bawah 75%.`,
      observationEn: `${squadIntel.lowCondition.length} players are below 75% match condition.`,
      evidenceId: `Rata-rata kondisi skuad ${squadIntel.avgCondition ?? '—'}%; cedera aktif ${squadIntel.injured.length}.`,
      evidenceEn: `Average squad condition ${squadIntel.avgCondition ?? '—'}%; active injuries ${squadIntel.injured.length}.`,
      recommendationId: 'Pertimbangkan rotasi ringan atau sesi pemulihan sebelum laga berikutnya.',
      recommendationEn: 'Consider light rotation or a recovery session before the next fixture.',
      riskId: 'Rotasi berlebihan dapat menurunkan kekompakan tim sementara.',
      riskEn: 'Heavy rotation may temporarily reduce team cohesion.',
      destination: 'medical',
    };
  }

  // Priority 2: Short positional depth
  const shortBand = squadIntel.depth.find((d) => d.status === 'SHORT');
  if (shortBand) {
    const score = Math.round((judgeScore + tacScore) / 2);
    return {
      staff: picked,
      roleLabelId: staffRoleLabel(picked.role, 'id'),
      roleLabelEn: staffRoleLabel(picked.role, 'en'),
      confidence: toConfidence(score),
      confidenceScore: score,
      observationId: `Kedalaman lini ${shortBand.band} berada di bawah batas aman.`,
      observationEn: `${shortBand.band} positional depth is below safe cover.`,
      evidenceId: `Tersedia ${shortBand.available} dari ideal ${shortBand.minRecommended} pemain siap main.`,
      evidenceEn: `${shortBand.available} available against a recommended minimum of ${shortBand.minRecommended}.`,
      recommendationId: 'Promosikan pemain akademi atau pantau opsi pinjaman/transfer.',
      recommendationEn: 'Consider youth promotion or scouting loan/transfer cover.',
      riskId: 'Keputusan tergesa-gesa di pasar transfer bisa membebani anggaran gaji.',
      riskEn: 'Rushed transfer signings may strain the wage budget.',
      destination: 'squad',
    };
  }

  // Priority 3: Recent poor form based strictly on recorded matches
  if (recentForm.results.length >= 3) {
    const losses = recentForm.results.filter((r) => r.outcome === 'L').length;
    if (losses >= 2) {
      return {
        staff: picked,
        roleLabelId: staffRoleLabel(picked.role, 'id'),
        roleLabelEn: staffRoleLabel(picked.role, 'en'),
        confidence: toConfidence(tacScore),
        confidenceScore: tacScore,
        observationId: `Tren hasil menurun dengan ${losses} kekalahan dari ${recentForm.results.length} laga terakhir.`,
        observationEn: `Results dipped with ${losses} losses in the last ${recentForm.results.length} matches.`,
        evidenceId: `Selisih gol periode ini: ${recentForm.goalsFor} mencetak, ${recentForm.goalsAgainst} kebobolan.`,
        evidenceEn: `Period goal balance: ${recentForm.goalsFor} scored, ${recentForm.goalsAgainst} conceded.`,
        recommendationId: 'Evaluasi keseimbangan transisi dan garis pertahanan di menu Taktik.',
        recommendationEn: 'Review transition balance and defensive line height in Tactics.',
        riskId: 'Perubahan formasi drastis saat pemahaman rendah dapat memperburuk konsistensi.',
        riskEn: 'Drastic formation shifts while familiarity is low can hurt consistency.',
        destination: 'tactics',
      };
    }
  }

  // Priority 4: Wage overrun warning
  if (finIntel.wageUtilizationPct !== null && finIntel.wageUtilizationPct > 100) {
    return {
      staff: picked,
      roleLabelId: staffRoleLabel(picked.role, 'id'),
      roleLabelEn: staffRoleLabel(picked.role, 'en'),
      confidence: toConfidence(judgeScore),
      confidenceScore: judgeScore,
      observationId: 'Beban gaji mingguan saat ini melampaui anggaran yang ditetapkan.',
      observationEn: 'Current weekly wage expenditure exceeds the set budget.',
      evidenceId: `Penggunaan anggaran gaji mencapai ${finIntel.wageUtilizationPct}%.`,
      evidenceEn: `Wage budget utilization has reached ${finIntel.wageUtilizationPct}%.`,
      recommendationId: 'Tinjau pemain cadangan berupah tinggi untuk dipinjamkan atau dilepas.',
      recommendationEn: 'Review high-wage fringe players for loan or transfer exits.',
      riskId: 'Melepas pemain berpengalaman terlalu cepat dapat mengurangi kedalaman skuad.',
      riskEn: 'Moving experienced squad players too quickly can thin depth.',
      destination: 'finances',
    };
  }

  // Priority 5: Low board confidence
  if (userClub.boardConfidence < 45) {
    const score = Math.round((tacScore + judgeScore) / 2);
    return {
      staff: picked,
      roleLabelId: staffRoleLabel(picked.role, 'id'),
      roleLabelEn: staffRoleLabel(picked.role, 'en'),
      confidence: toConfidence(score),
      confidenceScore: score,
      observationId: 'Kepercayaan dewan sedang berada di zona kritis.',
      observationEn: 'Board confidence is currently in a critical zone.',
      evidenceId: `Kepercayaan dewan tercatat ${Math.round(userClub.boardConfidence)}/100 (target posisi #${userClub.targetPosition}).`,
      evidenceEn: `Board confidence stands at ${Math.round(userClub.boardConfidence)}/100 (target rank #${userClub.targetPosition}).`,
      recommendationId: 'Fokus amankan poin di laga kandang dan jaga moral skuad tetap stabil.',
      recommendationEn: 'Prioritize home match points and keep squad morale steady.',
      riskId: 'Tekanan berlebihan pada pemain dapat menurunkan ketenangan saat laga.',
      riskEn: 'Excessive pressure on players can erode composure during matches.',
      destination: 'board',
    };
  }

  // Honest baseline insight grounded in current familiarity & readiness (no fluff)
  return {
    staff: picked,
    roleLabelId: staffRoleLabel(picked.role, lang),
    roleLabelEn: staffRoleLabel(picked.role, lang),
    confidence: toConfidence(tacScore),
    confidenceScore: tacScore,
    observationId:
      recentForm.results.length === 0
        ? 'Skuad berada di tahap awal tanpa catatan pertandingan resmi musim ini.'
        : 'Kondisi klub secara umum stabil tanpa peringatan mendesak.',
    observationEn:
      recentForm.results.length === 0
        ? 'The squad is in early preparation with no recorded matches yet this season.'
        : 'Overall club conditions appear stable with no urgent red flags.',
    evidenceId: `Moral rata-rata ${squadIntel.avgMorale ?? '—'}%, kondisi ${squadIntel.avgCondition ?? '—'}%, tersedia ${squadIntel.available}/${squadIntel.total} pemain.`,
    evidenceEn: `Avg morale ${squadIntel.avgMorale ?? '—'}%, condition ${squadIntel.avgCondition ?? '—'}%, ${squadIntel.available}/${squadIntel.total} available.`,
    recommendationId: 'Pantau kebugaran menjelang laga berikutnya dan periksa jadwal latihan.',
    recommendationEn: 'Monitor fitness ahead of the next fixture and review the training schedule.',
    riskId: 'Evaluasi ini bersifat awal hingga lebih banyak data laga tersedia.',
    riskEn: 'This assessment remains preliminary until more match data is recorded.',
    destination: 'tactics',
  };
}
