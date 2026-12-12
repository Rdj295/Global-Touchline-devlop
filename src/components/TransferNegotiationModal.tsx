import React, { useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Briefcase,
  Handshake,
  PhoneCall,
  ArrowLeftRight,
  Flame,
  ShieldAlert,
} from 'lucide-react';
import { AgentInquiryReport, CareerState, Language, Player, SquadRole } from '../types/game';
import { formatAnnualWage, formatIDR } from '../i18n/translations';
import { FM_ATMOSPHERE_BANNERS, SQUAD_ROLE_META } from '../data/visualAssets';
import { getPlayerScoutView } from '../engine/fmEngine';
import {
  evaluatePlayerWillingness,
  getClubForeignQuota,
  isPlayerForeignForClub,
  TransferInterestLevel,
} from '../engine/transferEngine';
import {
  computeDynamicAskingPrice,
  computeRealisticLoanFee,
  evaluateLoanClubProposal,
  evaluateRivalBiddingWar,
  evaluateSwapPlayerCredit,
  generateAgentInquiry,
  getStarSigningNumberRequest,
  isBosmanSixMonthEligible,
  isYouthOrRotationLoanCandidate,
  LoanMode,
  RivalBiddingWarState,
} from '../engine/transferEngine';
import { motion } from 'motion/react';
import { FMStarRating } from './FMWidgets';
import { MOTION_TIMING, SMOOTH_EASE, SubTabPanel, ViewportModalPortal } from './FMWidgets';

interface TransferNegotiationModalProps {
  player: Player;
  career: CareerState;
  lang: Language;
  initialDealType?: 'PERMANENT' | 'LOAN';
  onClose: () => void;
  onRecordAgentInquiry?: (report: AgentInquiryReport) => void;
  onSignBosman?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onCompleteTransfer: (payload: {
    playerId: string;
    fee: number;
    upfrontFee: number;
    installmentTotal: number;
    installmentMonths: number;
    wageWeekly: number;
    contractYears: number;
    isLoan: boolean;
    squadRole: SquadRole;
    signingBonus: number;
    agentFee: number;
    releaseClause: number;
    wageSplitPct?: number;
    loanOptionBuy?: number;
    isMandatoryBuy?: boolean;
    mandatoryAppsThreshold?: number;
    canRecall?: boolean;
    sellOnPct?: number;
    perfAddOn?: number;
    swapPlayerId?: string;
    goalBonus?: number;
    cleanSheetBonus?: number;
    appearanceFee?: number;
  }) => void;
  onResolveStarNumberRequest?: (
    playerId: string,
    requestedNumber: number,
    grantToStar: boolean,
  ) => { assignedNumber: number; messageId: string; messageEn: string };
}

const SQUAD_ROLES: SquadRole[] = [
  'StarPlayer',
  'ImportantPlayer',
  'RegularStarter',
  'SquadPlayer',
  'ImpactSub',
];

export const TransferNegotiationModal: React.FC<TransferNegotiationModalProps> = ({
  player,
  career,
  lang,
  initialDealType = 'PERMANENT',
  onClose,
  onRecordAgentInquiry,
  onSignBosman,
  onCompleteTransfer,
  onResolveStarNumberRequest,
}) => {
  const userClub = career.clubs[career.userClubId];
  const sellerClub = player.clubId && !player.isTrialist ? career.clubs[player.clubId] : null;
  const isFreeAgent = !sellerClub;
  const scout = getPlayerScoutView(player, career);
  const canApproachBosman = Boolean(onSignBosman) && isBosmanSixMonthEligible(player, career);

  const [bannerError, setBannerError] = useState(false);
  const [bosmanFeedback, setBosmanFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [completedAsBosman, setCompletedAsBosman] = useState(false);
  const [starNumberResolved, setStarNumberResolved] = useState<{
    assignedNumber: number;
    messageId: string;
    messageEn: string;
  } | null>(null);
  const [step, setStep] = useState<'CLUB' | 'LOAN_CONFIRM' | 'CONTRACT' | 'DONE' | 'COLLAPSED'>(
    isFreeAgent ? 'CONTRACT' : 'CLUB',
  );
  const [dealType, setDealType] = useState<'PERMANENT' | 'LOAN'>(
    isFreeAgent ? 'PERMANENT' : initialDealType,
  );

  const latestSignedPlayer = career.players[player.id] ?? player;
  const starNumberRequest = useMemo(() => {
    if (step !== 'DONE' || completedAsBosman) return null;
    return getStarSigningNumberRequest(latestSignedPlayer, userClub, career.players);
  }, [step, completedAsBosman, latestSignedPlayer, userClub, career.players]);

  const willingness = evaluatePlayerWillingness(player, userClub, career, dealType);
  const loanWillingness = !isFreeAgent
    ? evaluatePlayerWillingness(player, userClub, career, 'LOAN')
    : null;
  const isBlockedByPlayer = willingness.level === 'REJECTED';

  // Dynamic market price valuation (form, contract length, wonderkid curve, rivalry tax)
  const dynamicPrice = useMemo(
    () => computeDynamicAskingPrice(player, userClub, career),
    [player, userClub, career],
  );
  const askingPrice = dynamicPrice.askingPrice;
  const isYouthOrRotationLoan = useMemo(() => isYouthOrRotationLoanCandidate(player), [player]);

  // Ask Agent pre-bid intelligence
  const [agentInquiry, setAgentInquiry] = useState<AgentInquiryReport | null>(
    career.agentInquiries?.[player.id] ?? null,
  );
  const handleAskAgent = () => {
    const report = generateAgentInquiry(player, career);
    setAgentInquiry(report);
    onRecordAgentInquiry?.(report);
  };

  // Foreign Quota Compliance Guardrail
  const foreignQuota = useMemo(() => getClubForeignQuota(userClub), [userClub]);
  const isTargetForeign = useMemo(
    () => isPlayerForeignForClub(player, userClub),
    [player, userClub],
  );
  const currentForeignCount = useMemo(
    () =>
      Object.values(career.players).filter(
        (pl) => pl.clubId === userClub.id && !pl.isAcademy && isPlayerForeignForClub(pl, userClub),
      ).length,
    [career.players, userClub],
  );

  // Eligible squad players for Cash + Player Swap deals
  const swappableSquadPlayers = useMemo(() => {
    if (!sellerClub) return [];
    return Object.values(career.players)
      .filter(
        (pl) =>
          pl.clubId === userClub.id &&
          !pl.isAcademy &&
          pl.injuryDays === 0 &&
          !pl.isTrialist,
      )
      .sort((a, b) => Number(b.transferListed) - Number(a.transferListed) || b.marketValue - a.marketValue)
      .slice(0, 18);
  }, [career.players, userClub.id, sellerClub]);

  const [swapPlayerId, setSwapPlayerId] = useState<string>('');
  const swapPlayer = swapPlayerId ? career.players[swapPlayerId] ?? null : null;
  const swapEval = useMemo(() => {
    if (!swapPlayer || !sellerClub) return null;
    return evaluateSwapPlayerCredit(swapPlayer, sellerClub, career);
  }, [swapPlayer, sellerClub, career]);
  const effectiveSwapCredit = swapEval?.accepted ? swapEval.creditValue : 0;

  // If swapping out a foreign player, net foreign count stays neutral!
  const swappingOutForeign = Boolean(swapPlayer && isPlayerForeignForClub(swapPlayer, userClub));
  const projectedForeignCount =
    currentForeignCount + (isTargetForeign ? 1 : 0) - (swappingOutForeign && swapEval?.accepted ? 1 : 0);
  const exceedsForeignQuota = isTargetForeign && projectedForeignCount > foreignQuota.maxForeign;

  // Live Rival Bidding War state
  const [biddingWar, setBiddingWar] = useState<RivalBiddingWarState | null>(null);
  const [biddingWarTriggered, setBiddingWarTriggered] = useState(false);

  const willingnessMeta: Record<
    TransferInterestLevel,
    { labelId: string; labelEn: string; textClass: string; borderClass: string }
  > = {
    EAGER: {
      labelId: 'Sangat Tertarik',
      labelEn: 'Very Keen',
      textClass: 'text-[#10B981]',
      borderClass: 'border-[#10B981]/35 bg-[#081C17]',
    },
    INTERESTED: {
      labelId: 'Terbuka Negosiasi',
      labelEn: 'Open to Talks',
      textClass: 'text-[#38BDF8]',
      borderClass: 'border-[#38BDF8]/30 bg-[#0A1829]',
    },
    HESITANT: {
      labelId: 'Ragu-Ragu',
      labelEn: 'Hesitant',
      textClass: 'text-amber-300',
      borderClass: 'border-amber-500/35 bg-[#1B1408]',
    },
    UNLIKELY: {
      labelId: 'Sulit Dibujuk',
      labelEn: 'Unlikely',
      textClass: 'text-orange-400',
      borderClass: 'border-orange-500/35 bg-[#1E120A]',
    },
    REJECTED: {
      labelId: 'Menolak Bergabung',
      labelEn: 'Unwilling to Join',
      textClass: 'text-red-400',
      borderClass: 'border-red-500/40 bg-[#1F0D12]',
    },
  };
  const currentWillingMeta = willingnessMeta[willingness.level];

  // Stage 1: Club-to-Club Negotiation (Cash + Installments + Performance Add-ons + Sell-On + Player Swap)
  const [upfrontFee, setUpfrontFee] = useState<number>(
    Math.max(25_000_000, Math.round((askingPrice * 0.72) / 25_000_000) * 25_000_000),
  );
  const [installmentTotal, setInstallmentTotal] = useState<number>(
    Math.round((askingPrice * 0.24) / 25_000_000) * 25_000_000,
  );
  const [installmentMonths, setInstallmentMonths] = useState<number>(12);
  const [perfAddOn, setPerfAddOn] = useState<number>(
    Math.round((askingPrice * 0.08) / 25_000_000) * 25_000_000,
  );
  const [sellOnPct, setSellOnPct] = useState<number>(10);
  const [loanMode, setLoanMode] = useState<LoanMode>('PURE_LOAN');
  const [loanOptionBuy, setLoanOptionBuy] = useState<number>(
    Math.round((askingPrice * 1.0) / 25_000_000) * 25_000_000,
  );
  const [wageSplitPct, setWageSplitPct] = useState<number>(70);
  const [offeredLoanFee, setOfferedLoanFee] = useState<number>(() =>
    computeRealisticLoanFee({ player, wageSplitPct: 70, loanMode: 'PURE_LOAN' }),
  );
  const [canRecall, setCanRecall] = useState<boolean>(true);
  const [loanConfirmError, setLoanConfirmError] = useState<string | null>(null);
  const [clubPatience, setClubPatience] = useState<number>(100);
  const [clubLog, setClubLog] = useState<string[]>([]);
  const [agreedUpfront, setAgreedUpfront] = useState<number>(0);
  const [agreedInstallment, setAgreedInstallment] = useState<number>(0);

  const recommendedLoanFee = useMemo(
    () => computeRealisticLoanFee({ player, wageSplitPct, loanMode }),
    [player, wageSplitPct, loanMode],
  );
  const loanFeeStep = player.marketValue >= 1_000_000_000 ? 25_000_000 : 10_000_000;
  const maxLoanFee = Math.max(
    loanFeeStep * 2,
    Math.round((player.marketValue * 0.1) / loanFeeStep) * loanFeeStep,
  );
  const offeredLoanFeePct =
    player.marketValue > 0
      ? Math.min(10, Math.round((offeredLoanFee / player.marketValue) * 1000) / 10)
      : 0;
  const effectiveLoanFutureFee = loanMode === 'PURE_LOAN' ? 0 : loanOptionBuy;

  const handleSelectLoanMode = (nextMode: LoanMode) => {
    setLoanMode(nextMode);
    setOfferedLoanFee(computeRealisticLoanFee({ player, wageSplitPct, loanMode: nextMode }));
  };

  const handleWageSplitChange = (nextPct: number) => {
    setWageSplitPct(nextPct);
    setOfferedLoanFee(computeRealisticLoanFee({ player, wageSplitPct: nextPct, loanMode }));
  };

  // Stage 2: Agent & Contract Negotiation (scaled by player willingness)
  const baseWeeklyWage =
    player.wageWeekly > 0
      ? player.wageWeekly
      : Math.max(18_000_000, Math.round(player.marketValue * 0.0022));
  const expectedWage = Math.round(
    baseWeeklyWage * (isFreeAgent ? 1.05 : 1.12) * willingness.wageMultiplier,
  );
  const [squadRole, setSquadRole] = useState<SquadRole>(
    willingness.level === 'HESITANT' || willingness.level === 'UNLIKELY'
      ? willingness.minRoleRequired
      : player.ca >= 66
      ? 'ImportantPlayer'
      : 'RegularStarter',
  );
  const [offerWage, setOfferWage] = useState<number>(expectedWage);
  const [contractYears, setContractYears] = useState<number>(3);
  const [signingBonus, setSigningBonus] = useState<number>(Math.round(expectedWage * 6));
  const [agentFee, setAgentFee] = useState<number>(Math.round(expectedWage * 3));
  const [includeReleaseClause, setIncludeReleaseClause] = useState<boolean>(true);
  const [releaseClause, setReleaseClause] = useState<number>(Math.round(player.marketValue * 2.2));
  const [includeGoalBonus, setIncludeGoalBonus] = useState<boolean>(
    player.position === 'ST' || player.position === 'LW' || player.position === 'RW' || player.position === 'AM',
  );
  const [goalBonus, setGoalBonus] = useState<number>(
    Math.max(2_500_000, Math.round((expectedWage * 0.12) / 500_000) * 500_000),
  );
  const [includeCleanSheetBonus, setIncludeCleanSheetBonus] = useState<boolean>(
    player.position === 'GK' || player.position === 'CB' || player.position === 'LB' || player.position === 'RB',
  );
  const [cleanSheetBonus, setCleanSheetBonus] = useState<number>(
    Math.max(2_500_000, Math.round((expectedWage * 0.1) / 500_000) * 500_000),
  );
  const [includeAppearanceFee, setIncludeAppearanceFee] = useState<boolean>(true);
  const [appearanceFee, setAppearanceFee] = useState<number>(
    Math.max(1_500_000, Math.round((expectedWage * 0.08) / 500_000) * 500_000),
  );
  const [agentPatience, setAgentPatience] = useState<number>(100);
  const [agentLog, setAgentLog] = useState<string[]>([]);

  const currentWeeklyWages = Object.values(career.players)
    .filter((p) => p.clubId === userClub.id)
    .reduce((sum, p) => sum + p.wageWeekly, 0);
  const wageRoom = userClub.finances.wageBudgetWeekly - currentWeeklyWages;

  const loanWeeklyWageShare = Math.round((baseWeeklyWage * wageSplitPct) / 100);

  const totalPackage =
    dealType === 'LOAN'
      ? offeredLoanFee
      : upfrontFee + (installmentMonths > 0 ? installmentTotal : 0) + perfAddOn + effectiveSwapCredit;

  const handleSubmitClubOffer = () => {
    if (isBlockedByPlayer) {
      setClubLog((prev) => [
        lang === 'id' ? willingness.reasonId : willingness.reasonEn,
        ...prev,
      ]);
      return;
    }

    if (!career.transferWindowOpen && !isFreeAgent) {
      setClubLog((prev) => [
        lang === 'id'
          ? 'Bursa transfer sedang ditutup. Tunggu jendela transfer dibuka (Jul–Agt / Jan).'
          : 'Transfer window is closed. Wait until the next registration window opens.',
        ...prev,
      ]);
      return;
    }

    const cashNeeded = dealType === 'LOAN' ? offeredLoanFee : upfrontFee;
    if (cashNeeded > userClub.finances.transferBudget) {
      setClubLog((prev) => [
        lang === 'id'
          ? `Dana tunai tidak cukup (tersedia ${formatIDR(userClub.finances.transferBudget, lang)}). ${dealType === 'LOAN' ? 'Naikkan tanggungan gaji atau kurangi biaya pinjaman.' : 'Gunakan cicilan atau kurangi uang muka.'}`
          : `Insufficient upfront budget (${formatIDR(userClub.finances.transferBudget, lang)} available). ${dealType === 'LOAN' ? 'Increase wage coverage or lower the upfront loan fee.' : 'Shift more into installments.'}`,
        ...prev,
      ]);
      return;
    }

    if (dealType === 'LOAN') {
      const loanEval = evaluateLoanClubProposal({
        player,
        sellerClubName: sellerClub?.name ?? (lang === 'id' ? 'Klub Asal' : 'Parent Club'),
        askingPrice,
        loanMode,
        wageSplitPct,
        offeredLoanFee,
        futureFee: effectiveLoanFutureFee,
      });

      if (loanEval.accepted) {
        setAgreedUpfront(offeredLoanFee);
        setAgreedInstallment(0);
        setLoanConfirmError(null);
        setStep('LOAN_CONFIRM');
      } else {
        const nextPat = Math.max(0, clubPatience - 30);
        setClubPatience(nextPat);
        if (nextPat <= 0) {
          setStep('COLLAPSED');
        } else {
          setClubLog((prev) => [
            lang === 'id' ? loanEval.reasonId : loanEval.reasonEn,
            ...prev,
          ]);
        }
      }
      return;
    }

    // Weighted FM valuation (cash = 100%, installments = 88%, add-ons = 68%, swap credit = 95%, sell-on = 0.6%/pct)
    const weightedOffer =
      upfrontFee +
      (installmentMonths > 0 ? installmentTotal * 0.88 : 0) +
      perfAddOn * 0.68 +
      effectiveSwapCredit * 0.95;

    // Rival Bidding War hijack check on first strong club bid!
    if (!biddingWarTriggered && weightedOffer >= askingPrice * 0.82) {
      setBiddingWarTriggered(true);
      const war = evaluateRivalBiddingWar(player, Math.round(weightedOffer), userClub, career);
      if (war && war.rivalBid > weightedOffer * 0.96) {
        setBiddingWar(war);
        setClubLog((prev) => [lang === 'id' ? war.messageId : war.messageEn, ...prev]);
        return;
      }
    }

    const baseTarget = biddingWar ? Math.max(askingPrice, biddingWar.rivalBid) : askingPrice;
    const effectiveTarget = baseTarget * (1 - sellOnPct * 0.006);

    if (
      weightedOffer >= effectiveTarget * 0.95 ||
      (player.releaseClause > 0 && upfrontFee >= player.releaseClause)
    ) {
      setAgreedUpfront(upfrontFee);
      setAgreedInstallment(installmentMonths > 0 ? installmentTotal : 0);
      setStep('CONTRACT');
    } else if (weightedOffer >= effectiveTarget * 0.76) {
      const nextPat = Math.max(0, clubPatience - 28);
      setClubPatience(nextPat);
      if (nextPat <= 0) {
        setStep('COLLAPSED');
        return;
      }
      const remainingAfterSwap = Math.max(50_000_000, effectiveTarget - effectiveSwapCredit * 0.95);
      const counterUpfront = Math.round((remainingAfterSwap * 0.72) / 25_000_000) * 25_000_000;
      const counterInst = Math.round((remainingAfterSwap * 0.3) / 25_000_000) * 25_000_000;
      setUpfrontFee(counterUpfront);
      setInstallmentTotal(counterInst);
      if (installmentMonths === 0) setInstallmentMonths(12);
      setClubLog((prev) => [
        lang === 'id'
          ? `Kontra-Tawaran ${sellerClub?.name}: Mereka meminta tunai ${formatIDR(counterUpfront, lang)} + cicilan ${formatIDR(counterInst, lang)}${effectiveSwapCredit > 0 && swapPlayer ? ` + ${swapPlayer.name}` : ''} (Sell-on ${sellOnPct}%).`
          : `Counter-Offer from ${sellerClub?.name}: Asking ${formatIDR(counterUpfront, lang)} upfront + ${formatIDR(counterInst, lang)} in installments${effectiveSwapCredit > 0 && swapPlayer ? ` + ${swapPlayer.name}` : ''} (${sellOnPct}% sell-on).`,
        ...prev,
      ]);
    } else {
      const nextPat = Math.max(0, clubPatience - 40);
      setClubPatience(nextPat);
      if (nextPat <= 0) {
        setStep('COLLAPSED');
        return;
      }
      setClubLog((prev) => [
        lang === 'id'
          ? `${sellerClub?.name} menganggap tawaran terlalu rendah (valuasi ~${formatIDR(baseTarget, lang)}). Kesabaran mereka menipis!`
          : `${sellerClub?.name} view that bid as far below their valuation (~${formatIDR(baseTarget, lang)}). Their patience is dropping!`,
        ...prev,
      ]);
    }
  };

  const handleSubmitContract = () => {
    if (isBlockedByPlayer) {
      setAgentLog((prev) => [
        lang === 'id' ? willingness.reasonId : willingness.reasonEn,
        ...prev,
      ]);
      return;
    }

    const upfrontBonuses = signingBonus + agentFee;
    if (upfrontBonuses > userClub.finances.balance * 0.45) {
      setAgentLog((prev) => [
        lang === 'id'
          ? 'Dewan klub menahan bonus penandatanganan & komisi agen yang terlalu besar terhadap kas klub.'
          : 'Board flagged the signing bonus & agent fee as too high relative to club cash.',
        ...prev,
      ]);
      return;
    }
    if (offerWage > wageRoom + userClub.finances.wageBudgetWeekly * 0.2) {
      setAgentLog((prev) => [
        lang === 'id'
          ? `Dewan klub memblokir gaji karena melampaui batas anggaran gaji mingguan (sisa ${formatIDR(Math.max(0, wageRoom), lang)}).`
          : `Board blocked wage offer exceeding weekly budget cap (${formatIDR(Math.max(0, wageRoom), lang)} left).`,
        ...prev,
      ]);
      return;
    }

    // Hesitant/Unlikely players require at least their minimum requested squad role
    const roleRank: Record<SquadRole, number> = {
      StarPlayer: 5,
      ImportantPlayer: 4,
      RegularStarter: 3,
      SquadPlayer: 2,
      ImpactSub: 1,
      Prospect: 0,
    };
    if (
      (willingness.level === 'HESITANT' || willingness.level === 'UNLIKELY') &&
      roleRank[squadRole] < roleRank[willingness.minRoleRequired]
    ) {
      const nextPat = Math.max(0, agentPatience - 25);
      setAgentPatience(nextPat);
      if (nextPat <= 0) {
        setStep('COLLAPSED');
        return;
      }
      setSquadRole(willingness.minRoleRequired);
      setAgentLog((prev) => [
        lang === 'id'
          ? `Agen ${player.name} menolak peran ${SQUAD_ROLE_META[squadRole].id} — mereka menuntut minimal status ${SQUAD_ROLE_META[willingness.minRoleRequired].id} agar bersedia pindah.`
          : `${player.name}'s agent rejected ${SQUAD_ROLE_META[squadRole].en} — demanding at least ${SQUAD_ROLE_META[willingness.minRoleRequired].en} status to consider the move.`,
        ...prev,
      ]);
      return;
    }

    const roleFactor =
      squadRole === 'StarPlayer'
        ? 0.92
        : squadRole === 'ImportantPlayer'
        ? 0.96
        : squadRole === 'RegularStarter'
        ? 1.0
        : 1.08;
    const activeGoalBonus = includeGoalBonus ? goalBonus : 0;
    const activeCleanSheetBonus = includeCleanSheetBonus ? cleanSheetBonus : 0;
    const activeAppearanceFee = includeAppearanceFee ? appearanceFee : 0;
    const activeReleaseClause = includeReleaseClause ? releaseClause : 0;
    const perfBonusSweetener = Math.min(
      0.08,
      (activeGoalBonus * 0.35 + activeCleanSheetBonus * 0.3 + activeAppearanceFee * 0.65) /
        Math.max(1, expectedWage * 3.5),
    );
    const bonusSweetener =
      Math.min(0.1, (signingBonus + agentFee) / Math.max(1, expectedWage * 80)) + perfBonusSweetener;
    const rivalWagePush = biddingWar ? 1.08 : 1.0;
    const minWage = Math.round(expectedWage * roleFactor * rivalWagePush * (1 - bonusSweetener));

    if (offerWage >= minWage) {
      onCompleteTransfer({
        playerId: player.id,
        fee: agreedUpfront + agreedInstallment,
        upfrontFee: agreedUpfront,
        installmentTotal: agreedInstallment,
        installmentMonths: agreedInstallment > 0 ? installmentMonths : 0,
        wageWeekly: offerWage,
        contractYears,
        isLoan: false,
        squadRole,
        signingBonus,
        agentFee,
        releaseClause: activeReleaseClause,
        wageSplitPct: 100,
        loanOptionBuy: 0,
        isMandatoryBuy: false,
        mandatoryAppsThreshold: 0,
        canRecall: false,
        sellOnPct,
        perfAddOn,
        swapPlayerId:
          swapEval?.accepted && swapPlayer ? swapPlayer.id : undefined,
        goalBonus: activeGoalBonus,
        cleanSheetBonus: activeCleanSheetBonus,
        appearanceFee: activeAppearanceFee,
      });
      setStep('DONE');
    } else {
      const nextPat = Math.max(0, agentPatience - 34);
      setAgentPatience(nextPat);
      if (nextPat <= 0) {
        setStep('COLLAPSED');
        return;
      }
      setOfferWage(minWage);
      setAgentLog((prev) => [
        lang === 'id'
          ? `Agen ${player.name} melakukan counter-offer: Minta gaji minimal ${formatAnnualWage(minWage, lang)} dengan status ${SQUAD_ROLE_META[squadRole].id}.`
          : `${player.name}'s agent counters: Demanding at least ${formatAnnualWage(minWage, lang)} for a ${SQUAD_ROLE_META[squadRole].en} role.`,
        ...prev,
      ]);
    }
  };

  const handleFinalizeLoan = () => {
    if (isBlockedByPlayer) {
      setLoanConfirmError(lang === 'id' ? willingness.reasonId : willingness.reasonEn);
      return;
    }

    if (agreedUpfront > userClub.finances.transferBudget) {
      setLoanConfirmError(
        lang === 'id'
          ? `Kas transfer tidak cukup untuk biaya pinjaman (${formatIDR(userClub.finances.transferBudget, lang)} tersedia).`
          : `Transfer budget is insufficient for the loan fee (${formatIDR(userClub.finances.transferBudget, lang)} available).`,
      );
      return;
    }

    if (loanWeeklyWageShare > wageRoom + userClub.finances.wageBudgetWeekly * 0.2) {
      setLoanConfirmError(
        lang === 'id'
          ? `Dewan klub memblokir peminjaman karena tanggungan gaji (${formatAnnualWage(loanWeeklyWageShare, lang)}) melebihi ruang anggaran gaji (sisa ${formatAnnualWage(Math.max(0, wageRoom), lang)}).`
          : `Board blocked the loan because your wage share (${formatAnnualWage(loanWeeklyWageShare, lang)}) exceeds wage budget room (${formatAnnualWage(Math.max(0, wageRoom), lang)} left).`,
      );
      return;
    }

    setLoanConfirmError(null);
    onCompleteTransfer({
      playerId: player.id,
      fee: agreedUpfront,
      upfrontFee: agreedUpfront,
      installmentTotal: 0,
      installmentMonths: 0,
      wageWeekly: baseWeeklyWage,
      contractYears: 1,
      isLoan: true,
      squadRole,
      signingBonus: 0,
      agentFee: 0,
      releaseClause: 0,
      wageSplitPct,
      loanOptionBuy: loanMode === 'PURE_LOAN' ? 0 : loanOptionBuy,
      isMandatoryBuy: loanMode === 'MANDATORY_BUY',
      mandatoryAppsThreshold: loanMode === 'MANDATORY_BUY' ? 15 : 0,
      canRecall,
      sellOnPct: 0,
      perfAddOn: 0,
      goalBonus: 0,
      cleanSheetBonus: 0,
      appearanceFee: 0,
    });
    setStep('DONE');
  };

  return (
    <ViewportModalPortal
      onClose={onClose}
      zIndexClass="z-[72]"
      alignClass="items-end justify-center p-0 sm:items-center sm:p-4"
      backdropClassName="bg-black/80 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 10 }}
        transition={{ duration: MOTION_TIMING.modalEnter, ease: SMOOTH_EASE }}
        className="flex h-[94dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-slate-700/80 bg-[#0E172A] shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-xl sm:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Sticky Title + Close Bar (Always accessible, minimal vertical footprint) */}
        <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#0E172A]/95 px-3 py-2 backdrop-blur-md sm:px-5 sm:py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Handshake className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
            <span className="truncate font-display text-sm font-bold text-white">{player.name}</span>
            <span className="hidden text-[11px] font-medium text-slate-400 sm:inline">
              · {lang === 'id' ? 'Ruang Negosiasi Transfer' : 'Transfer Negotiation Room'}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="gt-pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#070D1A]/85 text-slate-300 hover:border-slate-500 hover:text-white sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Single Unified Scroll Container */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* Boardroom Visual Header — Scrolls smoothly with content */}
        <div className="relative flex w-full flex-col justify-between gap-1.5 overflow-hidden border-b border-slate-800 bg-gradient-to-r from-[#071526] via-[#0F243D] to-[#081524] px-3 py-2.5 sm:px-5 sm:py-3">
          {!bannerError && (
            <img
              src={FM_ATMOSPHERE_BANNERS.transferBoardroom}
              alt="Transfer Negotiation Room"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E172A] via-[#0E172A]/70 to-[#070D1A]/30" />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-200">
              <span className="font-mono font-semibold text-[#38BDF8]">{player.position}</span>
              <span className="text-slate-500">·</span>
              <FMStarRating stars={scout.caStars} size="xs" />
              <span className="font-mono text-[11px] tabular-nums">{scout.caText}</span>
              <span className="text-slate-500">·</span>
              <span className="truncate text-slate-300">
                {sellerClub ? sellerClub.name : lang === 'id' ? 'Bebas Transfer' : 'Free Agent'}
              </span>
            </div>
          </div>
        </div>

        {/* 2-Stage Progress Indicator when negotiating club fee + contract/loan confirmation */}
        {!isFreeAgent && (step === 'CLUB' || step === 'CONTRACT' || step === 'LOAN_CONFIRM') && (
          <div className="grid grid-cols-2 border-b border-slate-800 bg-[#0A1222] text-[11px] font-semibold">
            <div
              className={`flex items-center justify-center gap-1.5 border-b-2 px-3 py-2 transition-colors ${
                step === 'CLUB'
                  ? 'border-[#10B981] text-[#10B981]'
                  : 'border-[#10B981]/30 text-slate-300'
              }`}
            >
              <span className="font-mono">1.</span>
              <span>
                {dealType === 'LOAN'
                  ? lang === 'id'
                    ? 'Negosiasi Antar Klub'
                    : 'Club Loan Proposal'
                  : lang === 'id'
                  ? 'Negosiasi Klub'
                  : 'Club Fee'}
              </span>
            </div>
            <div
              className={`flex items-center justify-center gap-1.5 border-b-2 px-3 py-2 transition-colors ${
                step === 'CONTRACT' || step === 'LOAN_CONFIRM'
                  ? 'border-[#38BDF8] text-[#38BDF8]'
                  : 'border-transparent text-slate-400'
              }`}
            >
              <span className="font-mono">2.</span>
              <span>
                {dealType === 'LOAN'
                  ? lang === 'id'
                    ? 'Konfirmasi Pinjaman'
                    : 'Loan Confirmation'
                  : lang === 'id'
                  ? 'Kontrak & Agen'
                  : 'Contract & Agent'}
              </span>
            </div>
          </div>
        )}

        <div className="p-2.5 pb-8 sm:p-5">
          {/* Live Compliance & Ask Agent Pre-Bid Intelligence Strip */}
          {(step === 'CLUB' || step === 'CONTRACT' || step === 'LOAN_CONFIRM') && (
            <div className="mb-4 space-y-2.5">
              {/* Compliance Guardrail Row (Budget · Wage Room · Foreign Quota) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2 text-[11px] font-mono tabular-nums">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-300">
                  <span>
                    {lang === 'id' ? 'Budget' : 'Budget'}{' '}
                    <strong className="text-[#10B981]">
                      {formatIDR(userClub.finances.transferBudget, lang)}
                    </strong>
                  </span>
                  <span className="text-slate-600">·</span>
                  <span>
                    {lang === 'id' ? 'Ruang Gaji' : 'Wage Room'}{' '}
                    <strong className={wageRoom >= 0 ? 'text-[#38BDF8]' : 'text-red-400'}>
                      {formatAnnualWage(wageRoom, lang)}
                    </strong>
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className={exceedsForeignQuota ? 'text-red-400 font-semibold' : 'text-slate-300'}>
                    {lang === 'id' ? 'Kuota Asing' : 'Foreign Quota'}{' '}
                    <strong>
                      {currentForeignCount}
                      {isTargetForeign ? `→${projectedForeignCount}` : ''}/{foreignQuota.maxForeign}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAskAgent}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#38BDF8]/45 bg-[#38BDF8]/12 px-2.5 py-1 font-sans text-[11px] font-semibold text-[#38BDF8] transition-colors hover:bg-[#38BDF8]/22 whitespace-nowrap"
                >
                  <PhoneCall className="h-3 w-3 shrink-0" />
                  {agentInquiry
                    ? lang === 'id'
                      ? 'Perbarui Info Agen'
                      : 'Refresh Agent Info'
                    : lang === 'id'
                    ? 'Tanya Agen'
                    : 'Ask Agent'}
                </button>
              </div>

              {exceedsForeignQuota && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/45 bg-red-950/35 px-3 py-2 text-[11px] text-red-200">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                  <span>
                    {lang === 'id'
                      ? `Peringatan Kuota Asing: Perekrutan ini membuat jumlah pemain asing menjadi ${projectedForeignCount}/${foreignQuota.maxForeign}. Tukar/jual 1 pemain asing agar bisa didaftarkan.`
                      : `Foreign Quota Alert: Signing this player pushes foreign count to ${projectedForeignCount}/${foreignQuota.maxForeign}. Swap or sell a foreign player to stay compliant.`}
                  </span>
                </div>
              )}

              {/* Agent Inquiry Result Card */}
              {agentInquiry && (
                <div className="rounded-lg border border-[#38BDF8]/35 bg-[#091829] px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#38BDF8]">
                      {lang === 'id' ? 'Intelijen Agen Resmi' : 'Agent Availability Report'}
                    </span>
                    <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                      {agentInquiry.askingMax > 0
                        ? `${formatIDR(agentInquiry.askingMin, lang)} – ${formatIDR(agentInquiry.askingMax, lang)}`
                        : lang === 'id'
                        ? 'Gratis (Bebas Transfer)'
                        : 'Free Transfer'}{' '}
                      · {formatAnnualWage(agentInquiry.wageMin, lang)}–{formatAnnualWage(agentInquiry.wageMax, lang)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-200">
                    {lang === 'id' ? agentInquiry.agentMoodId : agentInquiry.agentMoodEn}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                    <span>
                      {lang === 'id' ? 'Peran Min:' : 'Min Role:'}{' '}
                      <strong className="text-slate-200">
                        {SQUAD_ROLE_META[agentInquiry.minSquadRole][lang]}
                      </strong>
                    </span>
                    {agentInquiry.rivalClubs.length > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-amber-300">
                          {lang === 'id' ? 'Rival Memantau:' : 'Rivals Circling:'}{' '}
                          {agentInquiry.rivalClubs.map((r) => r.clubName).join(', ')}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Live Rival Bidding War Banner */}
              {biddingWar && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/60 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-100">
                  <Flame className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-amber-300">
                      {lang === 'id'
                        ? `Perang Penawaran · ${biddingWar.rivalClubName}`
                        : `Bidding War · ${biddingWar.rivalClubName}`}
                      {biddingWar.rivalBid > 0 && (
                        <span className="ml-2 font-mono text-white tabular-nums">
                          ({formatIDR(biddingWar.rivalBid, lang)})
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/90">
                      {lang === 'id' ? biddingWar.messageId : biddingWar.messageEn}
                    </p>
                  </div>
                </div>
              )}

              {/* Player Willingness Assessment Strip (Realism Transparency) */}
              <div className={`rounded-lg border px-3.5 py-2.5 text-xs ${currentWillingMeta.borderClass}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-300">
                      {lang === 'id' ? 'Minat Pemain' : 'Player Interest'}:
                    </span>
                    <strong className={`font-semibold ${currentWillingMeta.textClass}`}>
                      {lang === 'id' ? currentWillingMeta.labelId : currentWillingMeta.labelEn}
                    </strong>
                  </div>
                  {willingness.level === 'REJECTED' &&
                    dealType === 'PERMANENT' &&
                    loanWillingness &&
                    loanWillingness.level !== 'REJECTED' && (
                      <button
                        type="button"
                        onClick={() => setDealType('LOAN')}
                        className="text-[11px] font-semibold text-[#38BDF8] hover:underline whitespace-nowrap"
                      >
                        {lang === 'id' ? 'Coba Opsi Pinjaman →' : 'Try Loan Option →'}
                      </button>
                    )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                  {lang === 'id' ? willingness.reasonId : willingness.reasonEn}
                </p>
              </div>
            </div>
          )}

          <SubTabPanel panelKey={step}>
          {step === 'CLUB' && sellerClub && (
            <div className="space-y-4">
              {/* Patience & Budget Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-200">
                  {lang === 'id' ? 'Tahap 1/2 · Negosiasi Antar Klub' : 'Stage 1/2 · Club-to-Club Fee'}
                </span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="text-slate-300">
                    {lang === 'id' ? 'Kesabaran Klub' : 'Club Patience'}:{' '}
                    <strong className={`font-mono tabular-nums ${clubPatience >= 50 ? 'text-[#10B981]' : 'text-amber-400'}`}>
                      {clubPatience}%
                    </strong>
                  </span>
                  <span className="font-mono font-medium text-[#10B981] tabular-nums">
                    {lang === 'id' ? 'Kas Transfer' : 'Budget'}: {formatIDR(userClub.finances.transferBudget, lang)}
                  </span>
                </div>
              </div>

              {/* Deal Type */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setDealType('PERMANENT')}
                  className={`gt-pressable min-h-[40px] rounded-lg border px-2 py-2 text-xs font-semibold ${
                    dealType === 'PERMANENT'
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                      : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {lang === 'id' ? 'Transfer Permanen' : 'Permanent Transfer'}
                </button>
                <button
                  onClick={() => setDealType('LOAN')}
                  className={`gt-pressable min-h-[40px] rounded-lg border px-2 py-2 text-xs font-semibold ${
                    dealType === 'LOAN'
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                      : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {offeredLoanFee === 0
                    ? lang === 'id'
                      ? 'Pinjaman (Gratis)'
                      : 'Loan Deal (Free)'
                    : lang === 'id'
                    ? `Pinjaman (${formatIDR(offeredLoanFee, lang)})`
                    : `Loan Deal (${formatIDR(offeredLoanFee, lang)})`}
                </button>
              </div>

              {canApproachBosman && (
                <div className="rounded-lg border border-amber-400/50 bg-amber-500/10 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-300">
                        {lang === 'id'
                          ? 'Aturan Bosman Aktif (Sisa Kontrak ≤ 6 Bulan)'
                          : 'Bosman Rule Unlocked (≤ 6 Months Remaining)'}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-300">
                        {lang === 'id'
                          ? 'Negosiasi langsung tanpa biaya transfer — pemain bergabung gratis pada akhir musim.'
                          : 'Negotiate directly with zero transfer fee — player joins for free at the end of the season.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBlockedByPlayer}
                      onClick={() => {
                        if (!onSignBosman) return;
                        const res = onSignBosman(player.id);
                        setBosmanFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                        if (res.ok) {
                          setCompletedAsBosman(true);
                          setStep('DONE');
                        }
                      }}
                      className="gt-pressable min-h-[38px] shrink-0 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-bold text-[#090D16] hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      {lang === 'id'
                        ? 'Pra-Kontrak Gratis (Akhir Musim)'
                        : 'Approach to Sign (Free — End of Season)'}
                    </button>
                  </div>
                  {bosmanFeedback && !bosmanFeedback.ok && (
                    <div className="mt-2 text-[11px] font-medium text-rose-300">{bosmanFeedback.text}</div>
                  )}
                </div>
              )}

              {dealType === 'PERMANENT' ? (
                <div className="space-y-3.5">
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3 text-xs space-y-2">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {lang === 'id' ? 'Estimasi Permintaan' : 'Dynamic Asking Est.'}
                        </div>
                        <div className="mt-0.5 font-mono font-semibold text-slate-200 tabular-nums">
                          {formatIDR(askingPrice, lang)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Klausul Rilis' : 'Release Clause'}</div>
                        <div className="mt-0.5 font-mono font-semibold text-slate-300 tabular-nums">
                          {formatIDR(player.releaseClause, lang)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Total Paket Anda' : 'Your Package'}</div>
                        <div className="mt-0.5 font-mono font-bold text-[#10B981] tabular-nums">
                          {formatIDR(totalPackage, lang)}
                        </div>
                      </div>
                    </div>
                    {dynamicPrice.factors.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                        {dynamicPrice.factors.map((f, idx) => (
                          <React.Fragment key={idx}>
                            {idx > 0 && <span className="text-slate-600">·</span>}
                            <span
                              className={
                                f.pctDelta < 0
                                  ? 'text-[#10B981]'
                                  : f.pctDelta > 0
                                  ? 'text-amber-300'
                                  : 'text-slate-300'
                              }
                            >
                              {lang === 'id' ? f.labelId : f.labelEn}
                              {f.pctDelta !== 0 ? ` (${f.pctDelta > 0 ? '+' : ''}${f.pctDelta}%)` : ''}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Upfront Cash */}
                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">{lang === 'id' ? 'Uang Muka (Tunai)' : 'Upfront Cash Fee'}</span>
                      <span className="font-mono font-bold text-[#10B981] tabular-nums">{formatIDR(upfrontFee, lang)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(Math.round(askingPrice * 1.8), player.releaseClause, 500_000_000)}
                      step={25_000_000}
                      value={upfrontFee}
                      onChange={(e) => setUpfrontFee(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#10B981]"
                    />
                  </div>

                  {/* Cash + Player Swap Exchange (Tukar Tambah Pemain) */}
                  {swappableSquadPlayers.length > 0 && (
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                          <ArrowLeftRight className="h-3.5 w-3.5 text-[#38BDF8]" />
                          {lang === 'id' ? 'Tukar Tambah Pemain (Opsional)' : 'Include Player Exchange (Optional)'}
                        </span>
                        {effectiveSwapCredit > 0 && (
                          <span className="font-mono text-[11px] font-bold text-[#10B981] tabular-nums">
                            +{formatIDR(effectiveSwapCredit, lang)} {lang === 'id' ? 'kredit' : 'credit'}
                          </span>
                        )}
                      </div>
                      <select
                        value={swapPlayerId}
                        onChange={(e) => setSwapPlayerId(e.target.value)}
                        className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                      >
                        <option value="">
                          {lang === 'id' ? '— Tanpa Tukar Pemain (Tunai/Cicilan Saja) —' : '— No Player Exchange (Cash Only) —'}
                        </option>
                        {swappableSquadPlayers.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name} ({sp.position}, {sp.age} th · CA {sp.ca} · {formatIDR(sp.marketValue, lang)})
                            {sp.transferListed ? (lang === 'id' ? ' [Daftar Jual]' : ' [Listed]') : ''}
                          </option>
                        ))}
                      </select>
                      {swapEval && (
                        <p
                          className={`text-[11px] ${
                            swapEval.accepted ? 'text-[#10B981]' : 'text-amber-300'
                          }`}
                        >
                          {lang === 'id' ? swapEval.reasonId : swapEval.reasonEn}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Installments */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300">{lang === 'id' ? 'Cicilan Berkala' : 'Installments'}</span>
                        <span className="font-mono font-semibold text-[#38BDF8] tabular-nums">
                          {installmentMonths > 0 ? formatIDR(installmentTotal, lang) : formatIDR(0, lang)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(Math.round(askingPrice * 1.1), 250_000_000)}
                        step={25_000_000}
                        value={installmentTotal}
                        onChange={(e) => setInstallmentTotal(Number(e.target.value))}
                        className="mt-1.5 w-full accent-[#38BDF8]"
                      />
                    </div>
                    <div>
                      <div className="mb-1.5 text-xs text-slate-300">
                        {lang === 'id' ? 'Tenor Cicilan' : 'Installment Term'}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[0, 12, 24].map((m) => (
                          <button
                            key={m}
                            onClick={() => setInstallmentMonths(m)}
                            className={`min-h-[38px] rounded-lg border py-1.5 font-mono text-xs font-semibold ${
                              installmentMonths === m
                                ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                                : 'border-slate-800 bg-[#0A1222] text-slate-400'
                            }`}
                          >
                            {m === 0 ? (lang === 'id' ? 'Tunai' : 'None') : `${m}m`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Performance Add-ons & Sell-on */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300">
                          {lang === 'id' ? 'Bonus Performa (20 Laga)' : 'Add-on (20 Apps)'}
                        </span>
                        <span className="font-mono text-slate-200 tabular-nums">{formatIDR(perfAddOn, lang)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(Math.round(askingPrice * 0.45), 100_000_000)}
                        step={25_000_000}
                        value={perfAddOn}
                        onChange={(e) => setPerfAddOn(Number(e.target.value))}
                        className="mt-1.5 w-full accent-amber-400"
                      />
                    </div>
                    <div>
                      <div className="mb-1.5 text-xs text-slate-300">
                        {lang === 'id' ? 'Klausul Sell-On Berikutnya' : 'Next Sale Sell-On %'}
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[0, 10, 15, 20].map((pct) => (
                          <button
                            key={pct}
                            onClick={() => setSellOnPct(pct)}
                            className={`min-h-[38px] rounded-lg border py-1.5 font-mono text-xs font-semibold ${
                              sellOnPct === pct
                                ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                                : 'border-slate-800 bg-[#0A1222] text-slate-400'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5 rounded-lg border border-slate-800 bg-[#0A1222] p-3.5">
                  {/* 3-Option Loan Mode Selector */}
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-200">
                      {lang === 'id' ? 'Skema Peminjaman (1 Musim)' : 'Loan Structure (1 Season)'}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => handleSelectLoanMode('PURE_LOAN')}
                        className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          loanMode === 'PURE_LOAN'
                            ? 'border-[#10B981] bg-[#10B981]/15 text-white'
                            : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">
                          {lang === 'id' ? 'Pinjaman Murni' : 'Pure Loan'}
                        </div>
                        <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                          {lang === 'id' ? 'Tanpa Opsi Beli' : 'No Buy Option'}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectLoanMode('OPTIONAL_BUY')}
                        className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          loanMode === 'OPTIONAL_BUY'
                            ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
                            : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">
                          {lang === 'id' ? 'Opsi Beli Sukarela' : 'Optional Buy'}
                        </div>
                        <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                          {lang === 'id' ? 'Optional Future Fee' : 'Zero Obligation'}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectLoanMode('MANDATORY_BUY')}
                        className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          loanMode === 'MANDATORY_BUY'
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">
                          {lang === 'id' ? 'Wajib Beli' : 'Mandatory Buy'}
                        </div>
                        <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                          {lang === 'id' ? 'Aktif Setelah 15 Laga' : 'After 15 Apps'}
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Wage Contribution Slider */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="text-slate-300">
                        {lang === 'id' ? 'Tanggungan Gaji Klub Anda' : 'Wage Coverage Paid by Your Club'}
                      </span>
                      <span className="font-mono font-semibold text-[#10B981] tabular-nums">
                        {wageSplitPct}% ({formatAnnualWage(loanWeeklyWageShare, lang)})
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      step={10}
                      value={wageSplitPct}
                      onChange={(e) => handleWageSplitChange(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#10B981]"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      {isYouthOrRotationLoan
                        ? lang === 'id'
                          ? 'Menanggung 100% gaji menurunkan biaya pinjaman di muka menjadi 0 untuk pemain muda/rotasi.'
                          : 'Covering 100% of wages reduces the upfront loan fee to 0 for youth/rotation loans.'
                        : lang === 'id'
                        ? 'Tanggungan gaji ≥ 50–70% mempermudah klub asal menyetujui pinjaman 1 musim.'
                        : 'Covering 50–70%+ of wages helps parent clubs accept a 1-season loan.'}
                    </p>
                  </div>

                  {/* Upfront Loan Fee Slider (0%–10% Market Value) */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="text-slate-300">
                        {lang === 'id' ? 'Biaya Pinjaman di Muka (0%–10%)' : 'Upfront Loan Fee (0%–10%)'}
                      </span>
                      <span className="font-mono font-semibold text-[#38BDF8] tabular-nums">
                        {offeredLoanFee === 0
                          ? lang === 'id'
                            ? 'Gratis (0%)'
                            : 'Free (0%)'
                          : `${formatIDR(offeredLoanFee, lang)} (${offeredLoanFeePct}%)`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={maxLoanFee}
                      step={loanFeeStep}
                      value={Math.min(offeredLoanFee, maxLoanFee)}
                      onChange={(e) => setOfferedLoanFee(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#38BDF8]"
                    />
                    {offeredLoanFee !== recommendedLoanFee && (
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          {lang === 'id' ? 'Estimasi wajar:' : 'Fair estimate:'}{' '}
                          <strong className="font-mono text-slate-200">
                            {recommendedLoanFee === 0
                              ? lang === 'id'
                                ? 'Gratis'
                                : 'Free'
                              : formatIDR(recommendedLoanFee, lang)}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setOfferedLoanFee(recommendedLoanFee)}
                          className="font-semibold text-[#38BDF8] hover:underline"
                        >
                          {lang === 'id' ? 'Gunakan Estimasi' : 'Use Fair Fee'}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Conditional Future Buy Fee (Hidden for PURE_LOAN) */}
                  {loanMode === 'PURE_LOAN' ? (
                    <div className="rounded-lg border border-[#10B981]/30 bg-[#081C17] px-3 py-2 text-[11px] text-emerald-200">
                      {lang === 'id'
                        ? 'Pinjaman Murni: Future Fee Rp 0 tanpa kewajiban beli. Pemain otomatis kembali ke klub asal setelah 1 musim.'
                        : 'Pure Loan: Future Fee is 0 with zero buy obligation. The player returns to their parent club after 1 season.'}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span className="font-medium text-slate-200">
                          {loanMode === 'MANDATORY_BUY'
                            ? lang === 'id'
                              ? 'Biaya Wajib Beli (Aktif Setelah 15 Laga)'
                              : 'Mandatory Buy Fee (After 15 Apps)'
                            : lang === 'id'
                            ? 'Opsi Beli Sukarela (Tanpa Kewajiban)'
                            : 'Optional Future Fee (No Obligation)'}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            loanMode === 'MANDATORY_BUY' ? 'text-amber-300' : 'text-[#38BDF8]'
                          }`}
                        >
                          {formatIDR(loanOptionBuy, lang)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={Math.max(25_000_000, Math.round((player.marketValue * 0.7) / 25_000_000) * 25_000_000)}
                        max={Math.max(100_000_000, Math.round((player.marketValue * 1.6) / 25_000_000) * 25_000_000)}
                        step={25_000_000}
                        value={loanOptionBuy}
                        onChange={(e) => setLoanOptionBuy(Number(e.target.value))}
                        className={`mt-1.5 w-full ${
                          loanMode === 'MANDATORY_BUY' ? 'accent-amber-400' : 'accent-[#38BDF8]'
                        }`}
                      />
                      <p className="mt-1 text-[11px] text-slate-400">
                        {loanMode === 'MANDATORY_BUY'
                          ? lang === 'id'
                            ? 'Menurunkan biaya pinjaman di muka sebagai imbalan transfer permanen otomatis setelah 15 penampilan.'
                            : 'Lowers the upfront loan fee in exchange for a guaranteed permanent transfer after 15 appearances.'
                          : lang === 'id'
                          ? 'Anda bebas memilih untuk mengaktifkan atau melewati opsi beli ini saat masa pinjaman berakhir.'
                          : 'You choose whether to trigger or decline this buyout at the end of the loan — zero obligation.'}
                      </p>
                    </div>
                  )}

                  {/* Recall Clause Toggle */}
                  <button
                    type="button"
                    onClick={() => setCanRecall(!canRecall)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      canRecall
                        ? 'border-[#38BDF8]/60 bg-[#38BDF8]/12 text-[#38BDF8]'
                        : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>{lang === 'id' ? 'Klausul Tarik Kembali (Recall Clause)' : 'Recall Clause'}</span>
                    <span className="font-mono">{canRecall ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              )}

              {clubLog.length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {clubLog.slice(0, 2).map((msg, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{msg}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={onClose}
                  className="gt-pressable min-h-[40px] rounded-lg border border-slate-700 bg-[#0A1222] px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
                >
                  {lang === 'id' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  onClick={handleSubmitClubOffer}
                  disabled={isBlockedByPlayer}
                  className="gt-pressable min-h-[40px] rounded-lg bg-[#10B981] px-5 py-2 font-display text-xs font-bold text-[#04120D] hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {isBlockedByPlayer
                    ? lang === 'id'
                      ? 'Pemain Menolak Negosiasi'
                      : 'Player Declined Talks'
                    : lang === 'id'
                    ? 'Kirim Proposal ke Klub'
                    : 'Submit Club Proposal'}
                </button>
              </div>
            </div>
          )}

          {step === 'LOAN_CONFIRM' && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-[#10B981]/40 bg-[#081C17] px-3.5 py-3 text-xs">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                <div className="min-w-0">
                  <div className="font-display font-bold text-[#10B981]">
                    {lang === 'id'
                      ? `${sellerClub?.name ?? 'Klub Asal'} Menyetujui Proposal Pinjaman!`
                      : `${sellerClub?.name ?? 'Parent Club'} Accepted the Loan Proposal!`}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-200">
                    {lang === 'id'
                      ? `${player.name} bersedia bergabung dengan status pinjaman 1 musim tanpa negosiasi kontrak permanen. Periksa ringkasan di bawah untuk menyelesaikan peminjaman.`
                      : `${player.name} is ready to join on a 1-season loan with no permanent contract talks required. Review the summary below to finalize the loan.`}
                  </p>
                </div>
              </div>

              {/* Clean Loan Confirmation Summary Card */}
              <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'id' ? 'Ringkasan Kesepakatan Pinjaman' : 'Loan Confirmation Summary'}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">
                      {lang === 'id' ? 'Durasi Peminjaman' : 'Loan Duration'}
                    </div>
                    <div className="mt-0.5 font-display text-sm font-bold text-white">
                      {lang === 'id' ? '1 Musim' : '1 Season'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">
                      {lang === 'id' ? 'Tanggungan Gaji Klub Anda' : 'Your Club Wage Share'}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-[#10B981] tabular-nums">
                      {wageSplitPct}% · {formatAnnualWage(loanWeeklyWageShare, lang)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">
                      {lang === 'id' ? 'Biaya Pinjaman' : 'Upfront Loan Fee'}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                      {agreedUpfront === 0
                        ? lang === 'id'
                          ? 'Gratis (0%)'
                          : 'Free (0%)'
                        : formatIDR(agreedUpfront, lang)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">
                      {lang === 'id' ? 'Opsi / Wajib Beli' : 'Buy Option / Obligation'}
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-slate-100">
                      {loanMode === 'PURE_LOAN'
                        ? lang === 'id'
                          ? 'Pinjaman Murni (Tanpa Opsi Beli)'
                          : 'Pure Loan (No Buy Option)'
                        : loanMode === 'OPTIONAL_BUY'
                        ? `${lang === 'id' ? 'Opsi Beli Sukarela' : 'Optional Buy'} · ${formatIDR(loanOptionBuy, lang)}`
                        : `${lang === 'id' ? 'Wajib Beli (15 Laga)' : 'Mandatory Buy (15 Apps)'} · ${formatIDR(loanOptionBuy, lang)}`}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-300">
                  <span>
                    {lang === 'id' ? 'Klub Asal:' : 'Parent Club:'}{' '}
                    <strong className="text-white">{sellerClub?.name ?? '-'}</strong>
                  </span>
                  <span>
                    {lang === 'id' ? 'Klausul Tarik Kembali:' : 'Recall Clause:'}{' '}
                    <strong className={canRecall ? 'text-[#38BDF8]' : 'text-slate-400'}>
                      {canRecall
                        ? lang === 'id'
                          ? 'Aktif'
                          : 'Enabled'
                        : lang === 'id'
                        ? 'Nonaktif'
                        : 'Disabled'}
                    </strong>
                  </span>
                </div>
              </div>

              {loanConfirmError && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/45 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{loanConfirmError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setLoanConfirmError(null);
                    setStep('CLUB');
                  }}
                  className="gt-pressable min-h-[40px] rounded-lg border border-slate-700 bg-[#0A1222] px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
                >
                  {lang === 'id' ? 'Ubah Proposal' : 'Edit Proposal'}
                </button>
                <button
                  type="button"
                  onClick={handleFinalizeLoan}
                  disabled={isBlockedByPlayer}
                  className="gt-pressable min-h-[40px] rounded-lg bg-[#10B981] px-5 py-2 font-display text-xs font-bold text-[#04120D] hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {lang === 'id' ? 'Selesaikan Peminjaman' : 'Finalize Loan'}
                </button>
              </div>
            </div>
          )}

          {step === 'CONTRACT' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#10B981]">
                  <Briefcase className="h-3.5 w-3.5" />
                  {isFreeAgent
                    ? lang === 'id'
                      ? 'Negosiasi Agen · Bebas Transfer'
                      : 'Agent Talks · Free Agent'
                    : lang === 'id'
                    ? `Biaya Disepakati (${formatIDR(agreedUpfront + agreedInstallment, lang)}) · Tahap 2/2: Kontrak`
                    : `Fee Agreed (${formatIDR(agreedUpfront + agreedInstallment, lang)}) · Stage 2/2: Contract`}
                </span>
                <span className="text-slate-400">
                  {lang === 'id' ? 'Kesabaran Agen' : 'Agent Patience'}:{' '}
                  <strong className={`font-mono tabular-nums ${agentPatience >= 50 ? 'text-[#10B981]' : 'text-amber-400'}`}>
                    {agentPatience}%
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-[#0A1222] p-3 text-xs">
                <div>
                  <div className="text-[11px] text-slate-400">
                    {lang === 'id' ? 'Ruang Gaji / Tahun' : 'Annual Wage Room'}
                  </div>
                  <div className={`mt-0.5 font-mono font-semibold tabular-nums ${wageRoom >= 0 ? 'text-[#10B981]' : 'text-red-400'}`}>
                    {formatAnnualWage(wageRoom, lang)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Ekspektasi Agen' : 'Agent Expectation'}</div>
                  <div className="mt-0.5 font-mono font-semibold text-slate-200 tabular-nums">
                    {formatAnnualWage(expectedWage, lang)}
                  </div>
                </div>
              </div>

              {/* Squad Role Selector */}
              <div>
                <div className="mb-1.5 text-xs font-medium text-slate-300">
                  {lang === 'id' ? 'Janji Peran di Skuad (Squad Status)' : 'Agreed Playing Time (Squad Role)'}
                </div>
                <div className="flex w-full max-w-full flex-wrap gap-1.5">
                  {SQUAD_ROLES.map((role) => (
                    <button
                      key={role}
                      onClick={() => setSquadRole(role)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        squadRole === role
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                          : 'border-slate-800 bg-[#0A1222] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {SQUAD_ROLE_META[role][lang]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Annual Wage */}
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">{lang === 'id' ? 'Gaji Tahunan' : 'Annual Wage'}</span>
                  <span className="font-mono font-bold text-[#38BDF8] tabular-nums">
                    {formatAnnualWage(offerWage, lang)}
                  </span>
                </div>
                <input
                  type="range"
                  min={Math.max(2_000_000, Math.round(expectedWage * 0.65))}
                  max={Math.round(expectedWage * 1.7)}
                  step={500_000}
                  value={offerWage}
                  onChange={(e) => setOfferWage(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#38BDF8]"
                />
              </div>

              {/* Signing Bonus, Agent Fee, Release Clause */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">{lang === 'id' ? 'Bonus Tanda Tangan' : 'Signing Bonus'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">{formatIDR(signingBonus, lang)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.round(expectedWage * 20)}
                    step={5_000_000}
                    value={signingBonus}
                    onChange={(e) => setSigningBonus(Number(e.target.value))}
                    className="mt-1 w-full accent-[#10B981]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-400">{lang === 'id' ? 'Komisi Agen' : 'Agent Fee'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">{formatIDR(agentFee, lang)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.round(expectedWage * 12)}
                    step={5_000_000}
                    value={agentFee}
                    onChange={(e) => setAgentFee(Number(e.target.value))}
                    className="mt-1 w-full accent-amber-400"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px]">
                    <button
                      type="button"
                      onClick={() => setIncludeReleaseClause((v) => !v)}
                      className={`font-semibold transition-colors ${
                        includeReleaseClause ? 'text-[#38BDF8]' : 'text-slate-500'
                      }`}
                    >
                      {includeReleaseClause ? '☑' : '☐'} {lang === 'id' ? 'Klausul Rilis' : 'Release Clause'}
                    </button>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {includeReleaseClause ? formatIDR(releaseClause, lang) : lang === 'id' ? 'Nonaktif' : 'Off'}
                    </span>
                  </div>
                  <input
                    type="range"
                    disabled={!includeReleaseClause}
                    min={Math.round(player.marketValue * 1.2)}
                    max={Math.round(player.marketValue * 4)}
                    step={50_000_000}
                    value={releaseClause}
                    onChange={(e) => setReleaseClause(Number(e.target.value))}
                    className="mt-1 w-full accent-[#38BDF8] disabled:opacity-35"
                  />
                </div>
              </div>

              {/* Toggleable Performance Bonuses (Goal, Clean Sheet, Appearance) */}
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-200">
                    {lang === 'id' ? 'Bonus Performa (Menurunkan Tuntutan Gaji)' : 'Performance Bonuses (Lowers Wage Demand)'}
                  </span>
                  <span className="font-mono text-[10px] text-[#10B981]">
                    {lang === 'id' ? 'Opsional' : 'Toggleable'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setIncludeGoalBonus((v) => !v)}
                    className={`flex flex-col rounded-lg border px-2.5 py-2 text-left text-[11px] transition-colors ${
                      includeGoalBonus
                        ? 'border-[#10B981]/50 bg-[#10B981]/12 text-white'
                        : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold">{lang === 'id' ? 'Bonus Gol' : 'Goal Bonus'}</span>
                      <span className="font-mono text-[10px] font-bold">{includeGoalBonus ? 'ON' : 'OFF'}</span>
                    </div>
                    <span className="mt-0.5 font-mono text-[10px] text-[#10B981] tabular-nums">
                      {formatIDR(goalBonus, lang)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIncludeCleanSheetBonus((v) => !v)}
                    className={`flex flex-col rounded-lg border px-2.5 py-2 text-left text-[11px] transition-colors ${
                      includeCleanSheetBonus
                        ? 'border-[#38BDF8]/50 bg-[#38BDF8]/12 text-white'
                        : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold">{lang === 'id' ? 'Clean Sheet' : 'Clean Sheet'}</span>
                      <span className="font-mono text-[10px] font-bold">{includeCleanSheetBonus ? 'ON' : 'OFF'}</span>
                    </div>
                    <span className="mt-0.5 font-mono text-[10px] text-[#38BDF8] tabular-nums">
                      {formatIDR(cleanSheetBonus, lang)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIncludeAppearanceFee((v) => !v)}
                    className={`flex flex-col rounded-lg border px-2.5 py-2 text-left text-[11px] transition-colors ${
                      includeAppearanceFee
                        ? 'border-amber-400/50 bg-amber-500/12 text-white'
                        : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold">{lang === 'id' ? 'Biaya Tampil' : 'Appearance'}</span>
                      <span className="font-mono text-[10px] font-bold">{includeAppearanceFee ? 'ON' : 'OFF'}</span>
                    </div>
                    <span className="mt-0.5 font-mono text-[10px] text-amber-300 tabular-nums">
                      {formatIDR(appearanceFee, lang)}
                    </span>
                  </button>
                </div>
              </div>

              {/* Contract Length */}
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((yrs) => (
                  <button
                    key={yrs}
                    onClick={() => setContractYears(yrs)}
                    className={`rounded-lg border py-1.5 font-mono text-xs font-semibold ${
                      contractYears === yrs
                        ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                        : 'border-slate-800 bg-[#0A1222] text-slate-400'
                    }`}
                  >
                    {yrs} {lang === 'id' ? 'Thn' : 'Yr'}
                  </button>
                ))}
              </div>

              {agentLog.length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {agentLog.slice(0, 2).map((msg, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{msg}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={onClose}
                  className="gt-pressable min-h-[40px] rounded-lg border border-slate-700 bg-[#0A1222] px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
                >
                  {lang === 'id' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  onClick={handleSubmitContract}
                  disabled={isBlockedByPlayer}
                  className="gt-pressable min-h-[40px] rounded-lg bg-[#10B981] px-5 py-2 font-display text-xs font-bold text-[#04120D] hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {isBlockedByPlayer
                    ? lang === 'id'
                      ? 'Pemain Menolak Kontrak'
                      : 'Player Declined Contract'
                    : lang === 'id'
                    ? 'Ajukan & Tanda Tangani Kontrak'
                    : 'Submit & Sign Contract'}
                </button>
              </div>
            </div>
          )}

          {step === 'COLLAPSED' && (
            <div className="py-6 text-center">
              <AlertCircle className="mx-auto h-10 w-10 text-red-400" />
              <h4 className="mt-3 font-display text-lg font-bold text-white">
                {lang === 'id' ? 'Negosiasi Runtuh!' : 'Negotiations Collapsed!'}
              </h4>
              <p className="mt-1 text-xs text-slate-400">
                {lang === 'id'
                  ? 'Kesabaran pihak lawan habis dan mereka meninggalkan meja perundingan. Anda bisa mencoba lagi nanti.'
                  : 'The other party ran out of patience and walked away from the table. You can return with a stronger offer later.'}
              </p>
              <button
                onClick={onClose}
                className="mt-5 min-h-[40px] rounded-lg border border-slate-700 bg-[#152238] px-5 py-2 text-xs font-semibold text-white"
              >
                {lang === 'id' ? 'Tutup' : 'Close'}
              </button>
            </div>
          )}

          {step === 'DONE' && (
            <div className="py-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#10B981]" />
              <h4 className="mt-3 font-display text-lg font-bold text-white">
                {completedAsBosman
                  ? lang === 'id'
                    ? `Pra-Kontrak Bosman Disepakati!`
                    : `Bosman Pre-Contract Agreed!`
                  : dealType === 'LOAN'
                  ? lang === 'id'
                    ? `Resmi Dipinjam oleh ${userClub.name}!`
                    : `Loan Deal Completed for ${userClub.name}!`
                  : lang === 'id'
                  ? `Resmi Bergabung ke ${userClub.name}!`
                  : `Official Signing for ${userClub.name}!`}
              </h4>
              <p className="mt-1 text-xs text-slate-400">
                {completedAsBosman
                  ? bosmanFeedback?.text ??
                    (lang === 'id'
                      ? `${player.name} (${player.position}) akan bergabung gratis ke ${userClub.name} pada akhir musim.`
                      : `${player.name} (${player.position}) will join ${userClub.name} for free at the end of the season.`)
                  : dealType === 'LOAN'
                  ? `${player.name} (${player.position}) · ${lang === 'id' ? 'Pinjaman 1 Musim' : '1-Season Loan'} · ${lang === 'id' ? 'Gaji' : 'Wages'} ${wageSplitPct}% (${formatAnnualWage(loanWeeklyWageShare, lang)})${
                      loanMode === 'PURE_LOAN'
                        ? lang === 'id'
                          ? ' · Tanpa Opsi Beli'
                          : ' · No Buy Option'
                        : loanMode === 'OPTIONAL_BUY'
                        ? ` · ${lang === 'id' ? 'Opsi Beli' : 'Optional Buy'} ${formatIDR(loanOptionBuy, lang)}`
                        : ` · ${lang === 'id' ? 'Wajib Beli (15 Laga)' : 'Mandatory Buy (15 Apps)'} ${formatIDR(loanOptionBuy, lang)}`
                    }`
                  : `${player.name} (${player.position}) · ${SQUAD_ROLE_META[squadRole][lang]} · ${formatIDR(
                      agreedUpfront + agreedInstallment,
                      lang,
                    )} · ${formatAnnualWage(offerWage, lang)}`}
              </p>

              {/* Assigned Squad Number & Star Signing Iconic Number Request (CA >= 78) */}
              {!completedAsBosman && (
                <div className="mx-auto mt-4 max-w-md text-left">
                  {starNumberResolved ? (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-3.5 text-center">
                      <div className="font-mono text-xs font-bold text-emerald-300">
                        {lang === 'id'
                          ? `Nomor Punggung Ditetapkan: #${starNumberResolved.assignedNumber}`
                          : `Squad Number Confirmed: #${starNumberResolved.assignedNumber}`}
                      </div>
                      <p className="mt-1 text-xs text-slate-200">
                        {lang === 'id' ? starNumberResolved.messageId : starNumberResolved.messageEn}
                      </p>
                    </div>
                  ) : starNumberRequest &&
                    starNumberRequest.currentHolderId &&
                    latestSignedPlayer.shirtNumber !== starNumberRequest.requestedNumber &&
                    onResolveStarNumberRequest ? (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          {lang === 'id'
                            ? `Permintaan Nomor Bintang (#${starNumberRequest.requestedNumber})`
                            : `Star Signing Number Request (#${starNumberRequest.requestedNumber})`}
                        </span>
                        <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
                          CA {latestSignedPlayer.ca}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-200">
                        {lang === 'id'
                          ? `${latestSignedPlayer.name} meminta nomor ikonik #${starNumberRequest.requestedNumber}, yang saat ini dikenakan oleh ${starNumberRequest.currentHolderName}${
                              starNumberRequest.isHolderCaptain ? ' (Kapten Klub)' : ''
                            }.`
                          : `${latestSignedPlayer.name} has requested iconic #${starNumberRequest.requestedNumber}, currently worn by ${starNumberRequest.currentHolderName}${
                              starNumberRequest.isHolderCaptain ? ' (Club Captain)' : ''
                            }.`}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2 text-[11px] text-slate-300">
                        <span className="rounded bg-[#0A1222] px-2 py-1 font-mono">
                          {lang === 'id' ? 'Jika diberikan:' : 'If granted:'}{' '}
                          <span className="text-emerald-400">
                            {latestSignedPlayer.name.split(' ').slice(-1)[0]} +{starNumberRequest.starMoraleDeltaIfGranted}
                          </span>
                          {' / '}
                          <span className="text-rose-400">
                            {starNumberRequest.currentHolderName?.split(' ').slice(-1)[0]}{' '}
                            {starNumberRequest.holderMoraleDeltaIfTaken}
                          </span>
                        </span>
                        <span className="rounded bg-[#0A1222] px-2 py-1 font-mono">
                          {lang === 'id' ? 'Jika dipertahankan:' : 'If kept:'}{' '}
                          <span className="text-emerald-400">
                            {starNumberRequest.currentHolderName?.split(' ').slice(-1)[0]} +{starNumberRequest.holderMoraleDeltaIfKept}
                          </span>
                          {' / '}
                          <span className="text-amber-300">
                            {latestSignedPlayer.name.split(' ').slice(-1)[0]} {starNumberRequest.starMoraleDeltaIfDenied}
                          </span>
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => {
                            const res = onResolveStarNumberRequest(
                              latestSignedPlayer.id,
                              starNumberRequest.requestedNumber,
                              true,
                            );
                            setStarNumberResolved(res);
                          }}
                          className="min-h-[38px] rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
                        >
                          {lang === 'id'
                            ? `Berikan #${starNumberRequest.requestedNumber} ke ${latestSignedPlayer.name.split(' ').slice(-1)[0]}`
                            : `Give #${starNumberRequest.requestedNumber} to ${latestSignedPlayer.name.split(' ').slice(-1)[0]}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = onResolveStarNumberRequest(
                              latestSignedPlayer.id,
                              starNumberRequest.requestedNumber,
                              false,
                            );
                            setStarNumberResolved(res);
                          }}
                          className="min-h-[38px] rounded-lg border border-slate-700 bg-[#0E172A] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                        >
                          {lang === 'id'
                            ? `Pertahankan di ${starNumberRequest.currentHolderName?.split(' ').slice(-1)[0]}`
                            : `Keep with ${starNumberRequest.currentHolderName?.split(' ').slice(-1)[0]}`}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3.5 py-2.5 text-center text-xs text-slate-300">
                      {lang === 'id' ? 'Nomor Punggung Resmi:' : 'Assigned Squad Number:'}{' '}
                      <span className="font-mono font-bold text-[#10B981]">
                        #{latestSignedPlayer.shirtNumber}
                      </span>
                      {starNumberRequest &&
                        latestSignedPlayer.shirtNumber === starNumberRequest.requestedNumber && (
                          <span className="ml-1.5 text-amber-300">
                            · {lang === 'id' ? 'Nomor Ikonik Diklaim!' : 'Iconic Number Claimed!'}
                          </span>
                        )}
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={onClose}
                className="mt-5 min-h-[42px] rounded-lg bg-[#10B981] px-6 py-2 text-xs font-bold text-[#04120D]"
              >
                {lang === 'id' ? 'Selesai' : 'Done'}
              </button>
            </div>
          )}
          </SubTabPanel>
          </div>
        </div>
      </motion.div>
    </ViewportModalPortal>
  );
};
