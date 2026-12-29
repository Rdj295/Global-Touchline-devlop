import {
  ActiveLoanAgreement,
  CareerState,
  Club,
  Language,
  Player,
  SquadRole,
} from '../types/game';
import { getLeagueMeta } from '../data/globalLeagues';
import { getPlayerScoutView } from './fmEngine';
import {
  buildPlayerScoutDossier,
  computeDynamicAskingPrice,
  evaluatePlayerWillingness,
  getLoanRecallEligibility,
  isBosmanSixMonthEligible,
  LoanMode,
} from './transferEngine';
import {
  calculateContractRenewalExpectation,
  ContractRenewalProposal,
} from './playerProfileEngine';
import { upsertActiveLoan } from './transferEngine';

// ============================================================================
// 1. SCOUT CONFIDENCE CARD & BUY VERDICT
// ============================================================================

export type ScoutBuyVerdict = 'MUST_BUY' | 'GOOD_FIT' | 'MONITOR' | 'OVERPRICED' | 'AVOID';

export interface CompactScoutCardData {
  confidencePct: number;
  confidenceLabelId: string;
  confidenceLabelEn: string;
  confidenceBarClass: string;
  caDisplay: string;
  paDisplay: string;
  verdict: ScoutBuyVerdict;
  verdictLabelId: string;
  verdictLabelEn: string;
  verdictBadgeClass: string;
  recommendationScore: number; // 0..100
  reasonsId: string[];
  reasonsEn: string[];
  prosId: string[];
  prosEn: string[];
  consId: string[];
  consEn: string[];
  tacticalFitPct: number;
  estimatedFee: number;
  estimatedWageWeekly: number;
  recommendedAction: 'BUY' | 'LOAN' | 'SCOUT_MORE' | 'MONITOR' | 'SKIP';
  recommendedActionLabelId: string;
  recommendedActionLabelEn: string;
}

export function buildCompactScoutCard(
  player: Player,
  career: CareerState,
): CompactScoutCardData {
  const userClub = career.clubs[career.userClubId];
  const scoutView = getPlayerScoutView(player, career);
  const knowledge = Math.max(
    15,
    Math.min(100, Math.round((scoutView.knowledge ?? 40))),
  );
  const dossier = buildPlayerScoutDossier(player, career);
  const willingness = evaluatePlayerWillingness(player, userClub, career, 'PERMANENT');
  const dynamicPrice = computeDynamicAskingPrice(player, userClub, career);
  const askingPrice = player.clubId ? dynamicPrice.askingPrice : 0;
  const mv = Math.max(1, player.marketValue);
  const priceRatio = player.clubId ? askingPrice / mv : 0;

  // Narrowing ability range derived from scout view fog-of-war
  const caDisplay = scoutView.caText;
  const paDisplay = scoutView.paText;

  const confidenceLabel =
    knowledge >= 88
      ? { id: 'Penuh', en: 'Full', bar: 'bg-emerald-500' }
      : knowledge >= 65
      ? { id: 'Tinggi', en: 'High', bar: 'bg-sky-400' }
      : knowledge >= 40
      ? { id: 'Sedang', en: 'Medium', bar: 'bg-amber-400' }
      : { id: 'Rendah', en: 'Low', bar: 'bg-rose-400' };

  const tacticalFitPct = Math.max(
    35,
    Math.min(99, Math.round(dossier.tacticalFitPct ?? (60 + (player.ca - 55) * 0.7))),
  );

  const avgTeamCa = (() => {
    const squad = Object.values(career.players).filter(
      (p) => p.clubId === userClub.id && !p.isAcademy && !p.isTrialist,
    );
    if (!squad.length) return 65;
    return squad.reduce((s, p) => s + p.ca, 0) / squad.length;
  })();

  const budget = userClub.finances.transferBudget;
  const affordable = !player.clubId || askingPrice <= budget * 1.05;
  const isFreeAgent = !player.clubId;
  const isYoungTalent = player.age <= 22 && player.dynamicPa - player.ca >= 8;
  const isStarterUpgrade = player.ca >= avgTeamCa + 2;

  let score = 50;
  if (isStarterUpgrade) score += 16;
  else if (player.ca >= avgTeamCa - 2) score += 8;
  else if (player.ca < avgTeamCa - 7) score -= 14;

  if (isYoungTalent) score += 12;
  if (tacticalFitPct >= 80) score += 12;
  else if (tacticalFitPct >= 68) score += 6;
  else if (tacticalFitPct < 55) score -= 10;

  if (isFreeAgent) score += 14;
  else if (priceRatio <= 0.95) score += 10;
  else if (priceRatio >= 1.45) score -= 16;
  else if (priceRatio >= 1.25) score -= 8;

  if (willingness.level === 'REJECTED') score -= 30;
  else if (willingness.level === 'UNLIKELY') score -= 14;
  else if (willingness.level === 'EAGER') score += 8;

  if (player.contractYears <= 1 && player.clubId) score += 6;
  if (player.age >= 32 && player.ca < avgTeamCa + 3) score -= 10;
  if (knowledge < 35) score = Math.min(score, 74);

  score = Math.max(8, Math.min(98, Math.round(score)));

  let verdict: ScoutBuyVerdict;
  if (willingness.level === 'REJECTED' || (player.ca < avgTeamCa - 8 && !isYoungTalent)) {
    verdict = 'AVOID';
  } else if (!isFreeAgent && priceRatio >= 1.38 && score < 76) {
    verdict = 'OVERPRICED';
  } else if (score >= 80 && knowledge >= 55) {
    verdict = 'MUST_BUY';
  } else if (score >= 66) {
    verdict = 'GOOD_FIT';
  } else {
    verdict = 'MONITOR';
  }

  const verdictMeta: Record<
    ScoutBuyVerdict,
    { id: string; en: string; cls: string }
  > = {
    MUST_BUY: {
      id: 'Sangat Disarankan',
      en: 'Strong Buy',
      cls: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300',
    },
    GOOD_FIT: {
      id: 'Layak & Cocok',
      en: 'Good Fit',
      cls: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    },
    MONITOR: {
      id: 'Pantau Dulu',
      en: 'Monitor',
      cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    },
    OVERPRICED: {
      id: 'Terlalu Mahal',
      en: 'Overpriced',
      cls: 'border-orange-500/45 bg-orange-500/15 text-orange-300',
    },
    AVOID: {
      id: 'Kurang Cocok',
      en: 'Avoid',
      cls: 'border-rose-500/45 bg-rose-500/15 text-rose-300',
    },
  };

  const reasonsId: string[] = [];
  const reasonsEn: string[] = [];
  if (isFreeAgent) {
    reasonsId.push('Agen bebas — tanpa biaya transfer');
    reasonsEn.push('Free agent — zero transfer fee');
  } else if (priceRatio <= 0.98) {
    reasonsId.push('Harga minta bersaing dibanding nilai pasar');
    reasonsEn.push('Asking price is fair vs market value');
  } else if (priceRatio >= 1.32) {
    reasonsId.push('Valuasi klub asal tergolong tinggi');
    reasonsEn.push('Parent club valuation is steep');
  }
  if (isStarterUpgrade) {
    reasonsId.push('Langsung meningkatkan kualitas XI utama');
    reasonsEn.push('Immediate upgrade for the starting XI');
  } else if (isYoungTalent) {
    reasonsId.push('Potensi perkembangan jangka panjang tinggi');
    reasonsEn.push('High long-term development ceiling');
  }
  if (tacticalFitPct >= 76) {
    reasonsId.push(`Kecocokan taktik sangat baik (${tacticalFitPct}%)`);
    reasonsEn.push(`Strong tactical fit (${tacticalFitPct}%)`);
  }
  if (willingness.level === 'EAGER' || willingness.level === 'INTERESTED') {
    reasonsId.push('Pemain terbuka bergabung ke klub');
    reasonsEn.push('Player is open to joining the club');
  } else if (willingness.level === 'REJECTED') {
    reasonsId.push('Pemain saat ini menolak bergabung');
    reasonsEn.push('Player is currently unwilling to join');
  }

  const prosId: string[] = [...(dossier.prosId ?? [])].slice(0, 3);
  const prosEn: string[] = [...(dossier.prosEn ?? [])].slice(0, 3);
  if (prosId.length < 2) {
    if (player.age <= 23) {
      prosId.push('Usia muda, nilai jual bisa naik');
      prosEn.push('Young age with resale upside');
    }
    if (player.contractYears <= 1 && player.clubId) {
      prosId.push('Sisa kontrak tipis, posisi tawar kuat');
      prosEn.push('Short contract gives leverage');
    }
    if (player.attributes.pace >= 75 || player.attributes.stamina >= 76) {
      prosId.push('Atribut fisik menonjol');
      prosEn.push('Strong physical profile');
    }
    if (isFreeAgent) {
      prosId.push('Bebas biaya transfer');
      prosEn.push('No transfer fee required');
    }
  }

  const consId: string[] = [...(dossier.consId ?? [])].slice(0, 2);
  const consEn: string[] = [...(dossier.consEn ?? [])].slice(0, 2);
  if (consId.length === 0) {
    if (knowledge < 60) {
      consId.push('Laporan scout belum sepenuhnya matang');
      consEn.push('Scouting knowledge still incomplete');
    }
    if (!affordable && player.clubId) {
      consId.push('Melebihi sisa budget tunai saat ini');
      consEn.push('Exceeds current upfront budget');
    }
    if (player.age >= 31) {
      consId.push('Usia senior, nilai jual cenderung turun');
      consEn.push('Veteran age reduces resale value');
    }
  }

  const estWage =
    player.wageWeekly > 0
      ? Math.round(player.wageWeekly * willingness.wageMultiplier)
      : Math.max(15_000_000, Math.round(mv * 0.002));

  let recommendedAction: CompactScoutCardData['recommendedAction'] = 'MONITOR';
  if (verdict === 'AVOID') recommendedAction = 'SKIP';
  else if (knowledge < 45) recommendedAction = 'SCOUT_MORE';
  else if (isFreeAgent || (verdict === 'MUST_BUY' && affordable)) recommendedAction = 'BUY';
  else if (!affordable && player.clubId && player.age <= 26) recommendedAction = 'LOAN';
  else if (verdict === 'GOOD_FIT' && affordable) recommendedAction = 'BUY';

  const actionMeta = {
    BUY: { id: 'Ajukan Tawaran', en: 'Make Bid' },
    LOAN: { id: 'Coba Pinjam', en: 'Try Loan' },
    SCOUT_MORE: { id: 'Tugaskan Scout', en: 'Scout Deeper' },
    MONITOR: { id: 'Simpan Pantauan', en: 'Shortlist' },
    SKIP: { id: 'Lewati', en: 'Skip' },
  }[recommendedAction];

  return {
    confidencePct: knowledge,
    confidenceLabelId: confidenceLabel.id,
    confidenceLabelEn: confidenceLabel.en,
    confidenceBarClass: confidenceLabel.bar,
    caDisplay,
    paDisplay,
    verdict,
    verdictLabelId: verdictMeta[verdict].id,
    verdictLabelEn: verdictMeta[verdict].en,
    verdictBadgeClass: verdictMeta[verdict].cls,
    recommendationScore: score,
    reasonsId: reasonsId.slice(0, 3),
    reasonsEn: reasonsEn.slice(0, 3),
    prosId: prosId.slice(0, 3),
    prosEn: prosEn.slice(0, 3),
    consId: consId.slice(0, 2),
    consEn: consEn.slice(0, 2),
    tacticalFitPct,
    estimatedFee: askingPrice,
    estimatedWageWeekly: estWage,
    recommendedAction,
    recommendedActionLabelId: actionMeta.id,
    recommendedActionLabelEn: actionMeta.en,
  };
}

// ============================================================================
// 2. FM-STYLE NEGOTIATION HELPERS (LOCK, PATIENCE MOOD, ASSISTANT SUGGEST)
// ============================================================================

export type ClubNegotiationLockField = 'upfront' | 'installments' | 'addOn' | 'sellOn';
export type ContractNegotiationLockField =
  | 'wage'
  | 'years'
  | 'role'
  | 'signingBonus'
  | 'releaseClause';

export function getPatienceMood(patience: number, lang: Language): {
  label: string;
  barClass: string;
  textClass: string;
} {
  if (patience >= 75) {
    return {
      label: lang === 'id' ? 'Tenang & Terbuka' : 'Calm & Open',
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-300',
    };
  }
  if (patience >= 45) {
    return {
      label: lang === 'id' ? 'Cukup Waspada' : 'Cautious',
      barClass: 'bg-amber-400',
      textClass: 'text-amber-300',
    };
  }
  if (patience >= 20) {
    return {
      label: lang === 'id' ? 'Mulai Geram' : 'Impatient',
      barClass: 'bg-orange-500',
      textClass: 'text-orange-300',
    };
  }
  return {
    label: lang === 'id' ? 'Hampir Batal!' : 'On the Brink!',
    barClass: 'bg-rose-500',
    textClass: 'text-rose-300',
  };
}

export function suggestAssistantClubOffer(params: {
  askingPrice: number;
  swapCredit: number;
  currentUpfront: number;
  currentInstallments: number;
  currentAddOn: number;
  currentSellOn: number;
  locked: Record<ClubNegotiationLockField, boolean>;
  availableBudget: number;
}): {
  upfrontFee: number;
  installmentTotal: number;
  installmentMonths: number;
  perfAddOn: number;
  sellOnPct: number;
} {
  const step = 25_000_000;
  const roundStep = (v: number) => Math.max(0, Math.round(v / step) * step);
  const sellOn = params.locked.sellOn ? params.currentSellOn : Math.max(params.currentSellOn, 10);
  const targetNet = Math.max(step, params.askingPrice * (1 - sellOn * 0.006) - params.swapCredit * 0.95);

  let upfront = params.locked.upfront
    ? params.currentUpfront
    : Math.min(roundStep(targetNet * 0.68), Math.max(step, roundStep(params.availableBudget * 0.9)));
  let addOn = params.locked.addOn ? params.currentAddOn : roundStep(targetNet * 0.12);
  let remaining = Math.max(0, targetNet - upfront - addOn * 0.68);
  let installments = params.locked.installments
    ? params.currentInstallments
    : roundStep(remaining / 0.88);

  // If installments locked too low, push difference to upfront if unlocked
  if (params.locked.installments && !params.locked.upfront) {
    upfront = roundStep(Math.max(step, targetNet - installments * 0.88 - addOn * 0.68));
  }

  return {
    upfrontFee: upfront,
    installmentTotal: installments,
    installmentMonths: installments > 0 ? 18 : 0,
    perfAddOn: addOn,
    sellOnPct: sellOn,
  };
}

export function suggestAssistantContractOffer(params: {
  expectedWage: number;
  minRoleRequired: SquadRole;
  marketValue: number;
  currentWage: number;
  currentYears: number;
  currentRole: SquadRole;
  currentSigningBonus: number;
  currentReleaseClause: number;
  locked: Record<ContractNegotiationLockField, boolean>;
  wageRoom: number;
}): {
  offerWage: number;
  contractYears: number;
  squadRole: SquadRole;
  signingBonus: number;
  releaseClause: number;
} {
  const wageStep = 500_000;
  const roundWage = (v: number) => Math.max(5_000_000, Math.round(v / wageStep) * wageStep);
  const fairWage = roundWage(params.expectedWage * 1.02);
  const maxSafeWage = params.wageRoom > 0 ? roundWage(Math.min(fairWage, params.wageRoom * 0.96)) : fairWage;

  return {
    offerWage: params.locked.wage ? params.currentWage : Math.max(roundWage(params.expectedWage * 0.92), maxSafeWage),
    contractYears: params.locked.years ? params.currentYears : 3,
    squadRole: params.locked.role ? params.currentRole : params.minRoleRequired,
    signingBonus: params.locked.signingBonus ? params.currentSigningBonus : roundWage(params.expectedWage * 5),
    releaseClause: params.locked.releaseClause
      ? params.currentReleaseClause
      : Math.max(50_000_000, Math.round((params.marketValue * 2.2) / 50_000_000) * 50_000_000),
  };
}

// ============================================================================
// 3. EXPIRING CONTRACTS & BATCH RENEWAL
// ============================================================================

export type ExpiringUrgency = 'BOSMAN_RISK' | 'FINAL_YEAR';

export interface ExpiringContractEntry {
  player: Player;
  urgency: ExpiringUrgency;
  yearsLeft: number;
  isLoanedOut: boolean;
  expectedWage: number;
  recommendedRole: SquadRole;
}

export type RenewalPosture = 'CONSERVATIVE' | 'FAIR' | 'GENEROUS';

export function getExpiringContractPlayers(
  career: CareerState,
  clubId: string,
): ExpiringContractEntry[] {
  const club = career.clubs[clubId];
  if (!club) return [];
  return Object.values(career.players)
    .filter(
      (p) =>
        p.clubId === clubId &&
        !p.isTrialist &&
        !p.isAcademy &&
        !p.loanedFromClubId &&
        p.contractYears <= 1,
    )
    .map((player) => {
      const bosman = player.contractYears <= 0 || isBosmanSixMonthEligible(player, career);
      const exp = calculateContractRenewalExpectation(player, club, career);
      return {
        player,
        urgency: (bosman ? 'BOSMAN_RISK' : 'FINAL_YEAR') as ExpiringUrgency,
        yearsLeft: Math.max(0, player.contractYears),
        isLoanedOut: Boolean(player.isLoanedOut),
        expectedWage: exp.expectedWageWeekly,
        recommendedRole: exp.desiredRole,
      };
    })
    .sort((a, b) => {
      if (a.urgency !== b.urgency) return a.urgency === 'BOSMAN_RISK' ? -1 : 1;
      return b.player.ca - a.player.ca || b.player.marketValue - a.player.marketValue;
    });
}

export function buildBatchRenewalDraft(
  player: Player,
  club: Club,
  career: CareerState,
  posture: RenewalPosture,
  targetYears: number,
): ContractRenewalProposal {
  const exp = calculateContractRenewalExpectation(player, club, career);
  const mult = posture === 'CONSERVATIVE' ? 0.94 : posture === 'GENEROUS' ? 1.08 : 1.0;
  const wageStep = exp.expectedWageWeekly >= 50_000_000 ? 1_000_000 : 250_000;
  const wageWeekly = Math.max(
    5_000_000,
    Math.round((exp.expectedWageWeekly * mult) / wageStep) * wageStep,
  );
  const contractYears = Math.max(1, Math.min(5, targetYears));
  const releaseClause = Math.max(
    50_000_000,
    Math.round((Math.max(player.marketValue, 50_000_000) * (posture === 'GENEROUS' ? 2.5 : 2.1)) / 25_000_000) *
      25_000_000,
  );
  return {
    wageWeekly,
    contractYears,
    squadRole: exp.desiredRole,
    releaseClause,
  };
}

// ============================================================================
// 4. WONDERKID TIERS & UNIFIED LOAN TRACKER
// ============================================================================

export type WonderkidTier = 'GENERATIONAL' | 'TOP_PROSPECT' | 'DEVELOPING' | 'NONE';

export interface WonderkidTierMeta {
  tier: WonderkidTier;
  labelId: string;
  labelEn: string;
  badgeClass: string;
}

export function getWonderkidTier(player: Player): WonderkidTierMeta {
  if (player.age > 23 && !player.isAcademy) {
    return { tier: 'NONE', labelId: '', labelEn: '', badgeClass: '' };
  }
  const headroom = player.dynamicPa - player.ca;
  const recentForm =
    player.seasonStats.ratingCount > 0
      ? player.seasonStats.ratingSum / player.seasonStats.ratingCount
      : 6.5;

  if (
    (player.age <= 21 && player.dynamicPa >= 85) ||
    (player.age <= 19 && player.dynamicPa >= 82 && headroom >= 14) ||
    (player.age <= 21 && player.ca >= 75 && player.dynamicPa >= 84)
  ) {
    return {
      tier: 'GENERATIONAL',
      labelId: 'Generational',
      labelEn: 'Generational',
      badgeClass: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
    };
  }
  if (
    (player.age <= 22 && player.dynamicPa >= 78) ||
    (player.isAcademy && player.dynamicPa >= 74 && headroom >= 12) ||
    (player.age <= 21 && headroom >= 12 && recentForm >= 6.8)
  ) {
    return {
      tier: 'TOP_PROSPECT',
      labelId: 'Top Prospect',
      labelEn: 'Top Prospect',
      badgeClass: 'border-sky-400/45 bg-sky-500/18 text-sky-200',
    };
  }
  if (player.isAcademy || (player.age <= 21 && headroom >= 7)) {
    return {
      tier: 'DEVELOPING',
      labelId: 'Berkembang',
      labelEn: 'Developing',
      badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
    };
  }
  return { tier: 'NONE', labelId: '', labelEn: '', badgeClass: '' };
}

export type LoanDevelopmentVerdict = 'THRIVING' | 'STEADY' | 'NEEDS_MINUTES';

export interface UnifiedLoanEntry {
  loan: ActiveLoanAgreement;
  direction: 'OUTGOING' | 'INCOMING';
  player: Player;
  counterpartyClub: Club | null;
  leagueLabel: string;
  apps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  avgRating: number;
  caGain: number;
  verdict: LoanDevelopmentVerdict;
  verdictLabelId: string;
  verdictLabelEn: string;
  verdictClass: string;
  canRecall: boolean;
  recallBlockedReasonId?: string;
  recallBlockedReasonEn?: string;
  canExtend: boolean;
  canBuyOption: boolean;
}

export function getUnifiedLoanTrackerEntries(
  career: CareerState,
  clubId: string,
): UnifiedLoanEntry[] {
  const active = (career.activeLoans ?? []).filter(
    (l) => l.status === 'ACTIVE' && (l.fromClubId === clubId || l.toClubId === clubId),
  );
  const seenPlayers = new Set<string>();
  const entries: UnifiedLoanEntry[] = [];

  for (const loan of active) {
    const player = career.players[loan.playerId];
    if (!player || seenPlayers.has(player.id)) continue;
    seenPlayers.add(player.id);

    const direction: 'OUTGOING' | 'INCOMING' = loan.fromClubId === clubId ? 'OUTGOING' : 'INCOMING';
    const counterpartyId = direction === 'OUTGOING' ? loan.toClubId : loan.fromClubId;
    const counterpartyClub = career.clubs[counterpartyId] ?? null;
    const leagueLabel =
      player.loanSeasonStats?.leagueLabel ??
      (counterpartyClub?.worldLeagueId
        ? getLeagueMeta(counterpartyClub.worldLeagueId).shortName
        : counterpartyClub?.tier ?? 'League');

    const apps = player.loanSeasonStats?.apps ?? loan.appearancesOnLoan ?? player.seasonStats?.apps ?? 0;
    const goals = player.loanSeasonStats?.goals ?? player.seasonStats?.goals ?? 0;
    const assists = player.loanSeasonStats?.assists ?? player.seasonStats?.assists ?? 0;
    const cleanSheets = player.seasonStats?.cleanSheets ?? 0;
    const avgRating =
      player.loanSeasonStats?.avgRating ??
      (player.seasonStats.ratingCount > 0
        ? player.seasonStats.ratingSum / player.seasonStats.ratingCount
        : 6.6);
    const caGain =
      player.loanSeasonStats?.caGain ??
      (typeof loan.baselineCa === 'number' ? player.ca - loan.baselineCa : 0);

    let verdict: LoanDevelopmentVerdict = 'STEADY';
    if (apps >= 8 && (avgRating >= 7.0 || caGain >= 2)) verdict = 'THRIVING';
    else if (apps < 4 || avgRating < 6.45) verdict = 'NEEDS_MINUTES';

    const verdictMeta = {
      THRIVING: {
        id: 'Berkembang Pesat',
        en: 'Thriving',
        cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
      },
      STEADY: {
        id: 'Stabil',
        en: 'Steady',
        cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      },
      NEEDS_MINUTES: {
        id: 'Kurang Menit',
        en: 'Needs Minutes',
        cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
      },
    }[verdict];

    const recallInfo = direction === 'OUTGOING' ? getLoanRecallEligibility(career, player) : null;
    const canExtend =
      direction === 'OUTGOING' &&
      !loan.isMandatoryBuy &&
      (loan.extensionCount ?? 0) < 2 &&
      player.contractYears >= 2;
    const canBuyOption =
      direction === 'INCOMING' && loan.optionToBuyFee > 0 && !loan.isMandatoryBuy;

    entries.push({
      loan,
      direction,
      player,
      counterpartyClub,
      leagueLabel,
      apps,
      goals,
      assists,
      cleanSheets,
      avgRating,
      caGain,
      verdict,
      verdictLabelId: verdictMeta.id,
      verdictLabelEn: verdictMeta.en,
      verdictClass: verdictMeta.cls,
      canRecall: Boolean(recallInfo?.allowed),
      recallBlockedReasonId: recallInfo?.reasonId,
      recallBlockedReasonEn: recallInfo?.reasonEn,
      canExtend,
      canBuyOption,
    });
  }

  return entries.sort((a, b) => {
    if (a.direction !== b.direction) return a.direction === 'OUTGOING' ? -1 : 1;
    return b.player.dynamicPa - a.player.dynamicPa;
  });
}

export function extendActiveLoanAgreement(
  career: CareerState,
  loanId: string,
): { ok: boolean; career: CareerState; messageId: string; messageEn: string } {
  const loan = (career.activeLoans ?? []).find((l) => l.id === loanId && l.status === 'ACTIVE');
  if (!loan) {
    return {
      ok: false,
      career,
      messageId: 'Kesepakatan pinjaman aktif tidak ditemukan.',
      messageEn: 'Active loan agreement not found.',
    };
  }
  const player = career.players[loan.playerId];
  const dest = career.clubs[loan.toClubId];
  if (!player) {
    return {
      ok: false,
      career,
      messageId: 'Data pemain tidak ditemukan.',
      messageEn: 'Player record not found.',
    };
  }
  if (loan.isMandatoryBuy) {
    return {
      ok: false,
      career,
      messageId: 'Pinjaman wajib beli tidak bisa diperpanjang.',
      messageEn: 'Mandatory-buy loans cannot be extended.',
    };
  }
  if ((loan.extensionCount ?? 0) >= 2) {
    return {
      ok: false,
      career,
      messageId: 'Batas maksimal perpanjangan pinjaman (2x) sudah tercapai.',
      messageEn: 'Maximum loan extension limit (2x) reached.',
    };
  }
  if (player.contractYears < 2) {
    return {
      ok: false,
      career,
      messageId: `Perpanjang kontrak ${player.name} terlebih dahulu sebelum memperpanjang loan.`,
      messageEn: `Extend ${player.name}'s contract before extending the loan.`,
    };
  }

  const updatedLoan: ActiveLoanAgreement = {
    ...loan,
    endSeason: loan.endSeason + 1,
    extensionCount: (loan.extensionCount ?? 0) + 1,
  };
  const msgId = `Masa pinjaman ${player.name} di ${dest?.name ?? 'klub peminjam'} diperpanjang hingga akhir Musim ${updatedLoan.endSeason}.`;
  const msgEn = `${player.name}'s loan at ${dest?.name ?? 'borrowing club'} extended through the end of Season ${updatedLoan.endSeason}.`;

  const nextCareer: CareerState = {
    ...career,
    activeLoans: upsertActiveLoan(career.activeLoans, updatedLoan),
    inbox: [
      {
        id: `inbox_loan_ext_${loan.id}_${Date.now().toString(36)}`,
        date: career.currentDate,
        category: 'Transfer' as const,
        titleId: `Pinjaman Diperpanjang: ${player.name}`,
        titleEn: `Loan Extended: ${player.name}`,
        bodyId: msgId,
        bodyEn: msgEn,
        read: false,
      },
      ...career.inbox,
    ].slice(0, 60),
  };

  return { ok: true, career: nextCareer, messageId: msgId, messageEn: msgEn };
}

export function getLoanModeLabel(mode: LoanMode, lang: Language): string {
  if (mode === 'OPTIONAL_BUY') return lang === 'id' ? 'Opsi Beli' : 'Option to Buy';
  if (mode === 'MANDATORY_BUY') return lang === 'id' ? 'Wajib Beli' : 'Obligation to Buy';
  return lang === 'id' ? 'Pinjam Murni' : 'Pure Loan';
}
