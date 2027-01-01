import React, { useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Handshake,
  Lock,
  Unlock,
  Wand2,
  PhoneCall,
  Flame,
  ShieldAlert,
  ArrowRight,
  Ban,
} from 'lucide-react';
import { AgentInquiryReport, CareerState, Language, Player, SquadRole } from '../types/game';
import { formatIDR } from '../i18n/translations';
import { getPlayerScoutView } from '../engine/fmEngine';
import {
  computeDynamicAskingPrice,
  computeRealisticLoanFee,
  evaluateLoanClubProposal,
  evaluatePlayerWillingness,
  evaluateRivalBiddingWar,
  evaluateSwapPlayerCredit,
  generateAgentInquiry,
  getClubForeignQuota,
  getStarSigningNumberRequest,
  isBosmanSixMonthEligible,
  isPlayerForeignForClub,
  LoanMode,
  RivalBiddingWarState,
} from '../engine/transferEngine';
import {
  ClubNegotiationLockField,
  ContractNegotiationLockField,
  getLoanModeLabel,
  getPatienceMood,
  suggestAssistantClubOffer,
  suggestAssistantContractOffer,
} from '../engine/recruitmentOverhaulEngine';
import { ViewportModalPortal } from './FMWidgets';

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

const SQUAD_ROLE_OPTIONS: Array<{ value: SquadRole; id: string; en: string }> = [
  { value: 'StarPlayer', id: 'Pemain Bintang', en: 'Star Player' },
  { value: 'ImportantPlayer', id: 'Pemain Penting', en: 'Important Player' },
  { value: 'RegularStarter', id: 'Starter Reguler', en: 'Regular Starter' },
  { value: 'SquadPlayer', id: 'Rotasi Skuad', en: 'Squad Player' },
  { value: 'ImpactSub', id: 'Pelapis / Super Sub', en: 'Impact Sub' },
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
  const isId = lang === 'id';
  const userClub = career.clubs[career.userClubId];
  const sellerClub = player.clubId && !player.isTrialist ? career.clubs[player.clubId] : null;
  const isFreeAgent = !sellerClub;
  const scout = getPlayerScoutView(player, career);
  const canApproachBosman = Boolean(onSignBosman) && isBosmanSixMonthEligible(player, career);

  const [step, setStep] = useState<'CLUB' | 'LOAN_CONFIRM' | 'CONTRACT' | 'DONE' | 'COLLAPSED'>(
    isFreeAgent ? 'CONTRACT' : 'CLUB',
  );
  const [dealType, setDealType] = useState<'PERMANENT' | 'LOAN'>(
    isFreeAgent ? 'PERMANENT' : initialDealType,
  );
  const [round, setRound] = useState<number>(1);
  const [bosmanFeedback, setBosmanFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [starNumberResolved, setStarNumberResolved] = useState<string | null>(null);

  const willingness = useMemo(
    () => evaluatePlayerWillingness(player, userClub, career, dealType),
    [player, userClub, career, dealType],
  );
  const isBlockedByPlayer = willingness.level === 'REJECTED';

  const dynamicPrice = useMemo(
    () => computeDynamicAskingPrice(player, userClub, career),
    [player, userClub, career],
  );
  const askingPrice = dynamicPrice.askingPrice;

  const [agentInquiry, setAgentInquiry] = useState<AgentInquiryReport | null>(
    career.agentInquiries?.[player.id] ?? null,
  );

  // Swap player
  const swappablePlayers = useMemo(() => {
    if (!sellerClub) return [];
    return Object.values(career.players)
      .filter((p) => p.clubId === userClub.id && !p.isAcademy && p.injuryDays === 0 && !p.isTrialist)
      .sort((a, b) => Number(b.transferListed) - Number(a.transferListed) || b.marketValue - a.marketValue)
      .slice(0, 16);
  }, [career.players, userClub.id, sellerClub]);
  const [swapPlayerId, setSwapPlayerId] = useState('');
  const swapPlayer = swapPlayerId ? career.players[swapPlayerId] ?? null : null;
  const swapEval = useMemo(
    () => (swapPlayer && sellerClub ? evaluateSwapPlayerCredit(swapPlayer, sellerClub, career) : null),
    [swapPlayer, sellerClub, career],
  );
  const effectiveSwapCredit = swapEval?.accepted ? swapEval.creditValue : 0;

  // Foreign quota check
  const foreignQuota = useMemo(() => getClubForeignQuota(userClub), [userClub]);
  const isTargetForeign = useMemo(() => isPlayerForeignForClub(player, userClub), [player, userClub]);
  const currentForeignCount = useMemo(
    () =>
      Object.values(career.players).filter(
        (p) => p.clubId === userClub.id && !p.isAcademy && isPlayerForeignForClub(p, userClub),
      ).length,
    [career.players, userClub],
  );
  const projectedForeignCount =
    currentForeignCount +
    (isTargetForeign ? 1 : 0) -
    (swapPlayer && isPlayerForeignForClub(swapPlayer, userClub) && swapEval?.accepted ? 1 : 0);
  const exceedsForeignQuota = isTargetForeign && projectedForeignCount > foreignQuota.maxForeign;

  // Rival bidding war
  const [biddingWar, setBiddingWar] = useState<RivalBiddingWarState | null>(null);
  const [biddingWarTriggered, setBiddingWarTriggered] = useState(false);

  // Stage 1: Club terms
  const [upfrontFee, setUpfrontFee] = useState<number>(
    Math.max(25_000_000, Math.round((askingPrice * 0.7) / 25_000_000) * 25_000_000),
  );
  const [installmentTotal, setInstallmentTotal] = useState<number>(
    Math.round((askingPrice * 0.25) / 25_000_000) * 25_000_000,
  );
  const [installmentMonths, setInstallmentMonths] = useState<number>(12);
  const [perfAddOn, setPerfAddOn] = useState<number>(
    Math.round((askingPrice * 0.08) / 25_000_000) * 25_000_000,
  );
  const [sellOnPct, setSellOnPct] = useState<number>(10);
  const [clubLocked, setClubLocked] = useState<Record<ClubNegotiationLockField, boolean>>({
    upfront: false,
    installments: false,
    addOn: false,
    sellOn: false,
  });
  const [clubPatience, setClubPatience] = useState<number>(100);
  const [clubLog, setClubLog] = useState<string[]>([]);
  const [agreedUpfront, setAgreedUpfront] = useState<number>(0);
  const [agreedInstallment, setAgreedInstallment] = useState<number>(0);

  // Loan terms
  const [loanMode, setLoanMode] = useState<LoanMode>('PURE_LOAN');
  const [wageSplitPct, setWageSplitPct] = useState<number>(70);
  const [offeredLoanFee, setOfferedLoanFee] = useState<number>(() =>
    computeRealisticLoanFee({ player, wageSplitPct: 70, loanMode: 'PURE_LOAN' }),
  );
  const [loanOptionBuy, setLoanOptionBuy] = useState<number>(
    Math.max(50_000_000, Math.round(askingPrice / 25_000_000) * 25_000_000),
  );
  const [canRecall, setCanRecall] = useState<boolean>(true);

  // Stage 2: Contract terms
  const baseWeeklyWage =
    player.wageWeekly > 0
      ? player.wageWeekly
      : Math.max(18_000_000, Math.round(player.marketValue * 0.0022));
  const expectedWage = Math.round(
    baseWeeklyWage * (isFreeAgent ? 1.04 : 1.1) * willingness.wageMultiplier,
  );
  const [squadRole, setSquadRole] = useState<SquadRole>(
    willingness.level === 'HESITANT' || willingness.level === 'UNLIKELY'
      ? willingness.minRoleRequired
      : player.ca >= 68
      ? 'ImportantPlayer'
      : 'RegularStarter',
  );
  const [offerWage, setOfferWage] = useState<number>(expectedWage);
  const [contractYears, setContractYears] = useState<number>(3);
  const [signingBonus, setSigningBonus] = useState<number>(Math.round(expectedWage * 5));
  const [agentFee, setAgentFee] = useState<number>(Math.round(expectedWage * 2.5));
  const [includeReleaseClause, setIncludeReleaseClause] = useState<boolean>(true);
  const [releaseClause, setReleaseClause] = useState<number>(
    Math.max(50_000_000, Math.round((player.marketValue * 2.2) / 25_000_000) * 25_000_000),
  );
  const [goalBonus, setGoalBonus] = useState<number>(
    player.position === 'ST' || player.position === 'LW' || player.position === 'RW' || player.position === 'AM'
      ? Math.max(2_000_000, Math.round((expectedWage * 0.1) / 500_000) * 500_000)
      : 0,
  );
  const [cleanSheetBonus, setCleanSheetBonus] = useState<number>(
    player.position === 'GK' || player.position === 'CB' || player.position === 'LB' || player.position === 'RB'
      ? Math.max(2_000_000, Math.round((expectedWage * 0.08) / 500_000) * 500_000)
      : 0,
  );
  const [appearanceFee, setAppearanceFee] = useState<number>(
    Math.max(1_000_000, Math.round((expectedWage * 0.06) / 500_000) * 500_000),
  );
  const [contractLocked, setContractLocked] = useState<Record<ContractNegotiationLockField, boolean>>({
    wage: false,
    years: false,
    role: false,
    signingBonus: false,
    releaseClause: false,
  });
  const [agentPatience, setAgentPatience] = useState<number>(100);
  const [agentLog, setAgentLog] = useState<string[]>([]);

  const currentWeeklyWages = useMemo(
    () =>
      Object.values(career.players)
        .filter((p) => p.clubId === userClub.id && !p.isTrialist)
        .reduce((sum, p) => sum + p.wageWeekly, 0),
    [career.players, userClub.id],
  );
  const wageRoom = userClub.finances.wageBudgetWeekly - currentWeeklyWages;
  const loanWeeklyWageShare = Math.round((baseWeeklyWage * wageSplitPct) / 100);
  const activePatience = step === 'CONTRACT' ? agentPatience : clubPatience;
  const mood = getPatienceMood(activePatience, lang);

  const weightedOffer =
    upfrontFee +
    (installmentMonths > 0 ? installmentTotal * 0.88 : 0) +
    perfAddOn * 0.68 +
    effectiveSwapCredit * 0.95;
  const baseTarget = biddingWar ? Math.max(askingPrice, biddingWar.rivalBid) : askingPrice;
  const effectiveTarget = baseTarget * (1 - sellOnPct * 0.006);
  const totalPackage =
    dealType === 'LOAN'
      ? offeredLoanFee
      : upfrontFee + (installmentMonths > 0 ? installmentTotal : 0) + perfAddOn + effectiveSwapCredit;

  const projectedWageImpact = dealType === 'LOAN' ? loanWeeklyWageShare : offerWage;
  const overTransferBudget =
    (dealType === 'LOAN' ? offeredLoanFee : upfrontFee) > userClub.finances.transferBudget;
  const overWageBudget = projectedWageImpact > wageRoom;

  const latestSignedPlayer = career.players[player.id] ?? player;
  const starNumberRequest = useMemo(() => {
    if (step !== 'DONE') return null;
    return getStarSigningNumberRequest(latestSignedPlayer, userClub, career.players);
  }, [step, latestSignedPlayer, userClub, career.players]);

  const toggleClubLock = (k: ClubNegotiationLockField) =>
    setClubLocked((prev) => ({ ...prev, [k]: !prev[k] }));
  const toggleContractLock = (k: ContractNegotiationLockField) =>
    setContractLocked((prev) => ({ ...prev, [k]: !prev[k] }));

  const handleAskAgent = () => {
    const report = generateAgentInquiry(player, career);
    setAgentInquiry(report);
    onRecordAgentInquiry?.(report);
  };

  const handleAssistantClubSuggest = () => {
    const sug = suggestAssistantClubOffer({
      askingPrice: baseTarget,
      swapCredit: effectiveSwapCredit,
      currentUpfront: upfrontFee,
      currentInstallments: installmentTotal,
      currentAddOn: perfAddOn,
      currentSellOn: sellOnPct,
      locked: clubLocked,
      availableBudget: userClub.finances.transferBudget,
    });
    setUpfrontFee(sug.upfrontFee);
    setInstallmentTotal(sug.installmentTotal);
    setInstallmentMonths(sug.installmentMonths);
    setPerfAddOn(sug.perfAddOn);
    setSellOnPct(sug.sellOnPct);
  };

  const handleAssistantContractSuggest = () => {
    const sug = suggestAssistantContractOffer({
      expectedWage,
      minRoleRequired: willingness.minRoleRequired,
      marketValue: player.marketValue,
      currentWage: offerWage,
      currentYears: contractYears,
      currentRole: squadRole,
      currentSigningBonus: signingBonus,
      currentReleaseClause: releaseClause,
      locked: contractLocked,
      wageRoom,
    });
    setOfferWage(sug.offerWage);
    setContractYears(sug.contractYears);
    setSquadRole(sug.squadRole);
    setSigningBonus(sug.signingBonus);
    setReleaseClause(sug.releaseClause);
  };

  const handleSubmitClubOffer = () => {
    if (isBlockedByPlayer) {
      setClubLog((prev) => [isId ? willingness.reasonId : willingness.reasonEn, ...prev]);
      return;
    }
    if (!career.transferWindowOpen && !isFreeAgent) {
      setClubLog((prev) => [
        isId
          ? 'Bursa transfer sedang tutup. Tunggu jendela berikutnya atau dekati agen bebas.'
          : 'Transfer window is closed. Wait for the next registration window.',
        ...prev,
      ]);
      return;
    }
    if (overTransferBudget) {
      setClubLog((prev) => [
        isId
          ? `Dana tunai tidak cukup (tersedia ${formatIDR(userClub.finances.transferBudget, lang)}). Kurangi biaya dimuka atau geser ke cicilan.`
          : `Insufficient upfront budget (${formatIDR(userClub.finances.transferBudget, lang)} available). Shift more into installments.`,
        ...prev,
      ]);
      return;
    }

    if (dealType === 'LOAN') {
      const loanEval = evaluateLoanClubProposal({
        player,
        sellerClubName: sellerClub?.name ?? (isId ? 'Klub Asal' : 'Parent Club'),
        askingPrice,
        loanMode,
        wageSplitPct,
        offeredLoanFee,
        futureFee: loanMode === 'PURE_LOAN' ? 0 : loanOptionBuy,
      });
      if (loanEval.accepted) {
        setAgreedUpfront(offeredLoanFee);
        setAgreedInstallment(0);
        setStep('LOAN_CONFIRM');
      } else {
        const nextPat = Math.max(0, clubPatience - 28);
        setClubPatience(nextPat);
        setRound((r) => r + 1);
        setClubLog((prev) => [isId ? loanEval.reasonId : loanEval.reasonEn, ...prev]);
        if (nextPat <= 0) setStep('COLLAPSED');
      }
      return;
    }

    // Rival bidding war check once
    if (!biddingWarTriggered && weightedOffer >= askingPrice * 0.82) {
      setBiddingWarTriggered(true);
      const war = evaluateRivalBiddingWar(player, Math.round(weightedOffer), userClub, career);
      if (war && war.rivalBid > weightedOffer * 0.96) {
        setBiddingWar(war);
        setRound((r) => r + 1);
        setClubLog((prev) => [isId ? war.messageId : war.messageEn, ...prev]);
        return;
      }
    }

    if (
      weightedOffer >= effectiveTarget * 0.95 ||
      (player.releaseClause > 0 && upfrontFee >= player.releaseClause)
    ) {
      setAgreedUpfront(upfrontFee);
      setAgreedInstallment(installmentMonths > 0 ? installmentTotal : 0);
      setRound(1);
      setStep('CONTRACT');
      return;
    }

    if (weightedOffer >= effectiveTarget * 0.74) {
      const nextPat = Math.max(0, clubPatience - 26);
      setClubPatience(nextPat);
      setRound((r) => r + 1);
      if (nextPat <= 0) {
        setStep('COLLAPSED');
        return;
      }
      const rem = Math.max(50_000_000, effectiveTarget - effectiveSwapCredit * 0.95);
      if (!clubLocked.upfront) {
        setUpfrontFee(Math.round((rem * 0.7) / 25_000_000) * 25_000_000);
      }
      if (!clubLocked.installments) {
        setInstallmentTotal(Math.round((rem * 0.28) / 25_000_000) * 25_000_000);
        if (installmentMonths === 0) setInstallmentMonths(12);
      }
      setClubLog((prev) => [
        isId
          ? `${sellerClub?.name} memberi kontra-tawaran mendekati ${formatIDR(baseTarget, lang)} (syarat yang dikunci tetap dipertahankan).`
          : `${sellerClub?.name} countered closer to ${formatIDR(baseTarget, lang)} (locked terms preserved).`,
        ...prev,
      ]);
    } else {
      const nextPat = Math.max(0, clubPatience - 38);
      setClubPatience(nextPat);
      setRound((r) => r + 1);
      setClubLog((prev) => [
        isId
          ? `${sellerClub?.name} menilai tawaran masih terlalu jauh dari valuasi ${formatIDR(baseTarget, lang)}.`
          : `${sellerClub?.name} consider the bid too far below their ${formatIDR(baseTarget, lang)} valuation.`,
        ...prev,
      ]);
      if (nextPat <= 0) setStep('COLLAPSED');
    }
  };

  const handleConfirmLoan = () => {
    onCompleteTransfer({
      playerId: player.id,
      fee: offeredLoanFee,
      upfrontFee: offeredLoanFee,
      installmentTotal: 0,
      installmentMonths: 0,
      wageWeekly: loanWeeklyWageShare,
      contractYears: 1,
      isLoan: true,
      squadRole: 'SquadPlayer',
      signingBonus: 0,
      agentFee: 0,
      releaseClause: 0,
      wageSplitPct,
      loanOptionBuy: loanMode === 'PURE_LOAN' ? 0 : loanOptionBuy,
      isMandatoryBuy: loanMode === 'MANDATORY_BUY',
      mandatoryAppsThreshold: loanMode === 'MANDATORY_BUY' ? 15 : 0,
      canRecall,
    });
    setStep('DONE');
  };

  const handleSubmitContract = () => {
    const roleDiscount =
      squadRole === 'StarPlayer' ? 0.92 : squadRole === 'ImportantPlayer' ? 0.96 : squadRole === 'ImpactSub' ? 1.08 : 1.0;
    const needed = expectedWage * roleDiscount;
    // Cap match-bonus substitution at 18% so inflated bonuses cannot replace guaranteed weekly wages
    const rawBonusCredit = (goalBonus + cleanSheetBonus + appearanceFee) * 0.35;
    const cappedBonusCredit = Math.min(rawBonusCredit, needed * 0.18);
    const signingCredit = (signingBonus + agentFee) / (Math.max(1, contractYears) * 32);
    const totalValueScore = offerWage + signingCredit + cappedBonusCredit;

    const upfrontContractCost = signingBonus + agentFee;
    const availableFunds = Math.max(0, userClub.finances.balance) + Math.max(0, userClub.finances.transferBudget - agreedUpfront);
    if (upfrontContractCost > 0 && upfrontContractCost > availableFunds) {
      setAgentLog((prev) => [
        isId
          ? `Dana klub tidak cukup untuk bonus tanda tangan + fee agen (${formatIDR(upfrontContractCost, lang)}).`
          : `Insufficient club funds for signing bonus + agent fee (${formatIDR(upfrontContractCost, lang)}).`,
        ...prev,
      ]);
      return;
    }

    if (totalValueScore >= needed * 0.95) {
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
        releaseClause: includeReleaseClause ? releaseClause : 0,
        sellOnPct,
        perfAddOn,
        swapPlayerId: swapEval?.accepted ? swapPlayerId : undefined,
        goalBonus,
        cleanSheetBonus,
        appearanceFee,
      });
      setStep('DONE');
      return;
    }

    const nextPat = Math.max(0, agentPatience - 28);
    setAgentPatience(nextPat);
    setRound((r) => r + 1);
    if (!contractLocked.wage) {
      setOfferWage(Math.round((needed * 1.02) / 500_000) * 500_000);
    }
    setAgentLog((prev) => [
      isId
        ? `Agen meminta gaji pokok lebih dekat ke ${formatIDR(Math.round(needed), lang)}/mgg (bonus laga dibatasi maks. 18% dari nilai gaji).`
        : `Agent wants base wage closer to ${formatIDR(Math.round(needed), lang)}/wk (match bonuses capped at 18% of wage value).`,
      ...prev,
    ]);
    if (nextPat <= 0) setStep('COLLAPSED');
  };

  const bidStatus = (yours: number, target: number): { cls: string; label: string } => {
    const ratio = target > 0 ? yours / target : 1;
    if (ratio >= 0.95) return { cls: 'text-emerald-300', label: isId ? 'Cocok' : 'Match' };
    if (ratio >= 0.78) return { cls: 'text-amber-300', label: isId ? 'Dekat' : 'Close' };
    return { cls: 'text-rose-400', label: isId ? 'Jauh' : 'Gap' };
  };

  const clubBidStatus = bidStatus(weightedOffer, effectiveTarget);
  const wageStatus = bidStatus(offerWage, expectedWage);

  return (
    <ViewportModalPortal>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
        <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-slate-700/80 bg-[#0B1222] shadow-2xl sm:rounded-2xl">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 bg-[#0E172A] px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Handshake className="h-4.5 w-4.5 text-sky-400" />
                <h2 className="font-display truncate text-sm font-extrabold uppercase tracking-wide text-white sm:text-base">
                  {player.name}
                </h2>
                <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                  {player.position}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {player.age}{isId ? 'th' : 'yo'} • CA {scout.caText} / PA {scout.paText}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span>
                  {sellerClub ? sellerClub.name : isId ? 'Agen Bebas' : 'Free Agent'}
                </span>
                <span>→</span>
                <span className="font-semibold text-white">{userClub.name}</span>
                {step !== 'DONE' && step !== 'COLLAPSED' && (
                  <>
                    <span>•</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                      {isId ? `Babak ${round}` : `Round ${round}`}
                    </span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Stepper + Patience Bar */}
          {step !== 'DONE' && step !== 'COLLAPSED' && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0A1222] px-4 py-2.5 sm:px-5">
              <div className="flex items-center gap-2 text-[11px] font-bold">
                {!isFreeAgent && (
                  <>
                    <span
                      className={`rounded-md px-2 py-0.5 ${
                        step === 'CLUB' || step === 'LOAN_CONFIRM'
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      1. {dealType === 'LOAN' ? (isId ? 'Kesepakatan Loan' : 'Loan Terms') : isId ? 'Kesepakatan Klub' : 'Club Fee'}
                    </span>
                    {dealType === 'PERMANENT' && <ArrowRight className="h-3 w-3 text-slate-600" />}
                  </>
                )}
                {dealType === 'PERMANENT' && (
                  <span
                    className={`rounded-md px-2 py-0.5 ${
                      step === 'CONTRACT'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {isFreeAgent ? '1.' : '2.'} {isId ? 'Kontrak Pribadi' : 'Personal Terms'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10.5px] font-semibold text-slate-400">
                  {isId ? 'Kesabaran:' : 'Patience:'}
                </span>
                <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${mood.barClass}`}
                    style={{ width: `${activePatience}%` }}
                  />
                </div>
                <span className={`text-[10.5px] font-bold ${mood.textClass}`}>{mood.label}</span>
              </div>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 space-y-3">
            {/* Warnings strip */}
            {(isBlockedByPlayer || exceedsForeignQuota || biddingWar) && step !== 'DONE' && step !== 'COLLAPSED' && (
              <div className="space-y-2">
                {isBlockedByPlayer && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-500/45 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>{isId ? willingness.reasonId : willingness.reasonEn}</span>
                  </div>
                )}
                {exceedsForeignQuota && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-xs text-amber-200">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      {isId
                        ? `Peringatan kuota asing: menjadi ${projectedForeignCount}/${foreignQuota.maxForeign}.`
                        : `Foreign quota warning: would reach ${projectedForeignCount}/${foreignQuota.maxForeign}.`}
                    </span>
                  </div>
                )}
                {biddingWar && (
                  <div className="flex items-center gap-2 rounded-lg border border-orange-500/45 bg-orange-500/12 px-3 py-2 text-xs text-orange-200">
                    <Flame className="h-4 w-4 shrink-0" />
                    <span>{isId ? biddingWar.messageId : biddingWar.messageEn}</span>
                  </div>
                )}
              </div>
            )}

            {/* Pre-bid Actions (Ask Agent & Bosman) */}
            {step === 'CLUB' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(['PERMANENT', 'LOAN'] as const).map((dt) => (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => setDealType(dt)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                        dealType === dt
                          ? 'border-sky-500/60 bg-sky-500/20 text-sky-200'
                          : 'border-slate-700 bg-[#0E172A] text-slate-400 hover:text-white'
                      }`}
                    >
                      {dt === 'PERMANENT'
                        ? isId
                          ? 'Transfer Permanen'
                          : 'Permanent Transfer'
                        : isId
                        ? 'Pinjaman (Loan)'
                        : 'Loan Deal'}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAskAgent}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0E172A] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-sky-500/50"
                  >
                    <PhoneCall className="h-3.5 w-3.5 text-sky-400" />
                    {isId ? 'Tanya Agen' : 'Ask Agent'}
                  </button>
                  {canApproachBosman && onSignBosman && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = onSignBosman(player.id);
                        setBosmanFeedback({ ok: res.ok, text: isId ? res.messageId : res.messageEn });
                      }}
                      className="rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      {isId ? 'Pra-Kontrak Bosman' : 'Bosman Pre-Contract'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {bosmanFeedback && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  bosmanFeedback.ok
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-500/12 text-rose-200'
                }`}
              >
                {bosmanFeedback.text}
              </div>
            )}

            {agentInquiry && step !== 'DONE' && step !== 'COLLAPSED' && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/8 px-3 py-2 text-[11px] text-sky-100">
                <strong>{isId ? 'Info Agen:' : 'Agent Intel:'}</strong>{' '}
                {isId ? agentInquiry.agentMoodId : agentInquiry.agentMoodEn} •{' '}
                {isId ? 'Kisaran biaya:' : 'Fee range:'}{' '}
                {formatIDR(agentInquiry.askingMin, lang)}–{formatIDR(agentInquiry.askingMax, lang)} •{' '}
                {isId ? 'Gaji:' : 'Wage:'}{' '}
                {formatIDR(agentInquiry.wageMin, lang)}–{formatIDR(agentInquiry.wageMax, lang)}/
                {isId ? 'mgg' : 'wk'}
              </div>
            )}

            {/* STAGE 1: CLUB TRANSFER (Side-by-Side) */}
            {step === 'CLUB' && dealType === 'PERMANENT' && (
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                      {isId ? 'Rincian Tawaran Kamu' : 'Your Offer Structure'}
                    </h3>
                    <button
                      type="button"
                      onClick={handleAssistantClubSuggest}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/20"
                    >
                      <Wand2 className="h-3 w-3" />
                      {isId ? 'Saran Asisten' : 'Assistant Suggest'}
                    </button>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {/* Upfront Fee */}
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-slate-300">
                          {isId ? 'Biaya Dimuka (Tunai)' : 'Upfront Fee (Cash)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleClubLock('upfront')}
                          className={`rounded p-0.5 ${clubLocked.upfront ? 'text-amber-300' : 'text-slate-500 hover:text-white'}`}
                          title={isId ? 'Kunci syarat' : 'Lock clause'}
                        >
                          {clubLocked.upfront ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <input
                        type="number"
                        step={25_000_000}
                        min={0}
                        value={upfrontFee}
                        onChange={(e) => setUpfrontFee(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-white"
                      />
                    </div>

                    {/* Installments */}
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-slate-300">
                          {isId ? 'Cicilan (Installments)' : 'Installments'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleClubLock('installments')}
                          className={`rounded p-0.5 ${clubLocked.installments ? 'text-amber-300' : 'text-slate-500 hover:text-white'}`}
                        >
                          {clubLocked.installments ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          step={25_000_000}
                          min={0}
                          value={installmentTotal}
                          onChange={(e) => setInstallmentTotal(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-white"
                        />
                        <select
                          value={installmentMonths}
                          onChange={(e) => setInstallmentMonths(Number(e.target.value))}
                          className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 font-mono text-[10.5px] text-white"
                        >
                          <option value={0}>0m</option>
                          <option value={12}>12m</option>
                          <option value={18}>18m</option>
                          <option value={24}>24m</option>
                        </select>
                      </div>
                    </div>

                    {/* Performance Add-ons */}
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-slate-300">
                          {isId ? 'Bonus Performa' : 'Performance Add-ons'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleClubLock('addOn')}
                          className={`rounded p-0.5 ${clubLocked.addOn ? 'text-amber-300' : 'text-slate-500 hover:text-white'}`}
                        >
                          {clubLocked.addOn ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <input
                        type="number"
                        step={25_000_000}
                        min={0}
                        value={perfAddOn}
                        onChange={(e) => setPerfAddOn(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-white"
                      />
                    </div>

                    {/* Sell-On Clause */}
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-slate-300">
                          {isId ? `Persentase Jual Ulang (${sellOnPct}%)` : `Sell-On Clause (${sellOnPct}%)`}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleClubLock('sellOn')}
                          className={`rounded p-0.5 ${clubLocked.sellOn ? 'text-amber-300' : 'text-slate-500 hover:text-white'}`}
                        >
                          {clubLocked.sellOn ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={30}
                        step={5}
                        value={sellOnPct}
                        onChange={(e) => setSellOnPct(Number(e.target.value))}
                        className="mt-1.5 w-full accent-sky-500"
                      />
                    </div>
                  </div>

                  {/* Player Swap Option */}
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                    <span className="mb-1 block text-[10.5px] font-semibold text-slate-300">
                      {isId ? 'Tukar Tambah Pemain (Opsional)' : 'Include Swap Player (Optional)'}
                    </span>
                    <select
                      value={swapPlayerId}
                      onChange={(e) => setSwapPlayerId(e.target.value)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                    >
                      <option value="">{isId ? 'Tanpa tukar pemain' : 'No swap player'}</option>
                      {swappablePlayers.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.name} ({sp.position}, {formatIDR(sp.marketValue, lang)})
                        </option>
                      ))}
                    </select>
                    {swapEval && (
                      <div className={`mt-1 text-[10.5px] ${swapEval.accepted ? 'text-emerald-300' : 'text-rose-400'}`}>
                        {swapEval.accepted
                          ? `${isId ? 'Kredit tukar:' : 'Swap credit:'} ${formatIDR(swapEval.creditValue, lang)}`
                          : isId
                          ? swapEval.reasonId
                          : swapEval.reasonEn}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Pane: Side-by-Side Comparison */}
                <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    {isId ? 'Kamu vs Klub Asal' : 'You vs Parent Club'}
                  </h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">{isId ? 'Total Paket:' : 'Total Package:'}</span>
                      <span className="font-mono font-bold text-white tabular-nums">
                        {formatIDR(totalPackage, lang)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">{isId ? 'Valuasi Klub:' : 'Asking Value:'}</span>
                      <span className="font-mono font-bold text-amber-200 tabular-nums">
                        {formatIDR(baseTarget, lang)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                      <span className="text-slate-400">{isId ? 'Bobot Tawaran:' : 'Weighted Bid:'}</span>
                      <span className={`font-mono font-extrabold ${clubBidStatus.cls}`}>
                        {formatIDR(Math.round(weightedOffer), lang)} ({clubBidStatus.label})
                      </span>
                    </div>
                    {player.releaseClause > 0 && (
                      <div className="rounded border border-amber-500/30 bg-amber-500/8 px-2 py-1 text-[10.5px] text-amber-200">
                        {isId ? 'Klausul Rilis:' : 'Release Clause:'}{' '}
                        <strong className="font-mono">{formatIDR(player.releaseClause, lang)}</strong>
                      </div>
                    )}
                    {clubPatience < 45 && (
                      <div className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[10.5px] font-semibold text-rose-200">
                        {isId
                          ? 'Risiko batal tinggi! Naikkan porsi tunai atau samakan valuasi klub.'
                          : 'High walk-away risk! Raise upfront cash or match club valuation.'}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const targetUpfront = Math.max(
                            0,
                            Math.round((baseTarget - installmentTotal - perfAddOn) / 25_000_000) * 25_000_000,
                          );
                          const mid = Math.round(((upfrontFee + targetUpfront) / 2) / 25_000_000) * 25_000_000;
                          if (!clubLocked.upfront) setUpfrontFee(Math.max(25_000_000, mid));
                        }}
                        className="min-h-[38px] flex-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20"
                      >
                        {isId ? 'Tarik Tengah' : 'Close Gap'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const matchUpfront = Math.max(
                            25_000_000,
                            Math.round((baseTarget - installmentTotal * 0.85) / 25_000_000) * 25_000_000,
                          );
                          if (!clubLocked.upfront) setUpfrontFee(matchUpfront);
                        }}
                        className="min-h-[38px] flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/20"
                      >
                        {isId ? 'Samakan Valuasi' : 'Match Asking'}
                      </button>
                    </div>
                  </div>

                  {clubLog.length > 0 && (
                    <div className="mt-2 space-y-1.5 border-t border-slate-800 pt-2.5">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        {isId ? 'Catatan Babak' : 'Round Log'}
                      </div>
                      {clubLog.slice(0, 3).map((msg, i) => (
                        <p key={i} className="rounded bg-[#0E172A] px-2 py-1.5 text-[11px] text-slate-300">
                          {msg}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STAGE 1: LOAN TERMS */}
            {step === 'CLUB' && dealType === 'LOAN' && (
              <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="flex flex-wrap gap-1.5">
                  {(['PURE_LOAN', 'OPTIONAL_BUY', 'MANDATORY_BUY'] as LoanMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setLoanMode(m);
                        setOfferedLoanFee(computeRealisticLoanFee({ player, wageSplitPct, loanMode: m }));
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                        loanMode === m
                          ? 'border-sky-500/55 bg-sky-500/20 text-sky-200'
                          : 'border-slate-700 bg-[#0A1222] text-slate-400 hover:text-white'
                      }`}
                    >
                      {getLoanModeLabel(m, lang)}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-slate-300">
                    <span className="mb-1 block font-semibold">
                      {isId ? `Tanggungan Gaji: ${wageSplitPct}%` : `Wage Split: ${wageSplitPct}%`} (
                      {formatIDR(loanWeeklyWageShare, lang)}/{isId ? 'mgg' : 'wk'})
                    </span>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      step={5}
                      value={wageSplitPct}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        setWageSplitPct(pct);
                        setOfferedLoanFee(computeRealisticLoanFee({ player, wageSplitPct: pct, loanMode }));
                      }}
                      className="w-full accent-sky-500"
                    />
                  </label>

                  <label className="text-xs text-slate-300">
                    <span className="mb-1 block font-semibold">
                      {isId ? 'Biaya Pinjam (Tunai)' : 'Upfront Loan Fee'}
                    </span>
                    <input
                      type="number"
                      step={10_000_000}
                      min={0}
                      value={offeredLoanFee}
                      onChange={(e) => setOfferedLoanFee(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 font-mono text-xs font-bold text-white"
                    />
                  </label>

                  {loanMode !== 'PURE_LOAN' && (
                    <label className="text-xs text-slate-300">
                      <span className="mb-1 block font-semibold">
                        {loanMode === 'MANDATORY_BUY'
                          ? isId
                            ? 'Nominal Wajib Beli'
                            : 'Mandatory Buy Fee'
                          : isId
                          ? 'Nominal Opsi Beli'
                          : 'Option to Buy Fee'}
                      </span>
                      <input
                        type="number"
                        step={25_000_000}
                        min={0}
                        value={loanOptionBuy}
                        onChange={(e) => setLoanOptionBuy(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 font-mono text-xs font-bold text-white"
                      />
                    </label>
                  )}

                  <label className="inline-flex cursor-pointer items-center gap-2 pt-5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={canRecall}
                      onChange={(e) => setCanRecall(e.target.checked)}
                      className="rounded border-slate-600 bg-slate-900"
                    />
                    {isId ? 'Izinkan klausul panggil balik (Recall)' : 'Allow recall clause'}
                  </label>
                </div>

                {clubLog.length > 0 && (
                  <p className="rounded-lg bg-[#0A1222] px-3 py-2 text-xs text-amber-200">
                    {clubLog[0]}
                  </p>
                )}
              </div>
            )}

            {/* LOAN CONFIRM */}
            {step === 'LOAN_CONFIRM' && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-center space-y-2">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
                <h3 className="text-base font-extrabold text-white">
                  {isId ? 'Klub Asal Menyetujui Pinjaman!' : 'Parent Club Accepted the Loan!'}
                </h3>
                <p className="text-xs text-slate-300">
                  {getLoanModeLabel(loanMode, lang)} • {isId ? 'Biaya' : 'Fee'}{' '}
                  {formatIDR(offeredLoanFee, lang)} • {isId ? 'Gaji' : 'Wage'} {wageSplitPct}%
                </p>
                <button
                  type="button"
                  onClick={handleConfirmLoan}
                  className="mt-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                >
                  {isId ? 'Resmikan Pinjaman' : 'Confirm Loan Signing'}
                </button>
              </div>
            )}

            {/* STAGE 2: PERSONAL TERMS & CONTRACT */}
            {step === 'CONTRACT' && (
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                      {isId ? 'Syarat Kontrak & Bonus Pemain' : 'Contract Terms & Bonuses'}
                    </h3>
                    <button
                      type="button"
                      onClick={handleAssistantContractSuggest}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/20"
                    >
                      <Wand2 className="h-3 w-3" />
                      {isId ? 'Saran Asisten' : 'Assistant Suggest'}
                    </button>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-slate-300">
                          {isId ? 'Gaji Mingguan' : 'Weekly Wage'}
                        </span>
                        <button type="button" onClick={() => toggleContractLock('wage')} className={contractLocked.wage ? 'text-amber-300' : 'text-slate-500'}>
                          {contractLocked.wage ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <input
                        type="number"
                        step={500_000}
                        value={offerWage}
                        onChange={(e) => setOfferWage(Math.max(1_000_000, Number(e.target.value) || 0))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-white"
                      />
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-slate-300">
                          {isId ? 'Durasi Kontrak' : 'Contract Length'}
                        </span>
                        <button type="button" onClick={() => toggleContractLock('years')} className={contractLocked.years ? 'text-amber-300' : 'text-slate-500'}>
                          {contractLocked.years ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <select
                        value={contractYears}
                        onChange={(e) => setContractYears(Number(e.target.value))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-bold text-white"
                      >
                        {[1, 2, 3, 4, 5].map((y) => (
                          <option key={y} value={y}>
                            {y} {isId ? 'Tahun' : y === 1 ? 'Year' : 'Years'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-slate-300">
                          {isId ? 'Peran Skuad' : 'Squad Role'}
                        </span>
                        <button type="button" onClick={() => toggleContractLock('role')} className={contractLocked.role ? 'text-amber-300' : 'text-slate-500'}>
                          {contractLocked.role ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <select
                        value={squadRole}
                        onChange={(e) => setSquadRole(e.target.value as SquadRole)}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-bold text-white"
                      >
                        {SQUAD_ROLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {isId ? opt.id : opt.en}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-slate-300">
                          {isId ? 'Bonus Tanda Tangan' : 'Signing-On Fee'}
                        </span>
                        <button type="button" onClick={() => toggleContractLock('signingBonus')} className={contractLocked.signingBonus ? 'text-amber-300' : 'text-slate-500'}>
                          {contractLocked.signingBonus ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <input
                        type="number"
                        step={5_000_000}
                        min={0}
                        value={signingBonus}
                        onChange={(e) => setSigningBonus(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-white"
                      />
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <span className="mb-1 block text-[10.5px] font-semibold text-slate-300">
                        {isId ? 'Komisi Agen' : 'Agent Fee'}
                      </span>
                      <input
                        type="number"
                        step={5_000_000}
                        min={0}
                        value={agentFee}
                        onChange={(e) => setAgentFee(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-white"
                      />
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="mb-1 flex items-center justify-between text-[10.5px]">
                        <label className="inline-flex items-center gap-1 font-semibold text-slate-300">
                          <input
                            type="checkbox"
                            checked={includeReleaseClause}
                            onChange={(e) => setIncludeReleaseClause(e.target.checked)}
                            className="rounded border-slate-600"
                          />
                          {isId ? 'Klausul Rilis' : 'Release Clause'}
                        </label>
                        <button type="button" onClick={() => toggleContractLock('releaseClause')} className={contractLocked.releaseClause ? 'text-amber-300' : 'text-slate-500'}>
                          {contractLocked.releaseClause ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      <input
                        type="number"
                        disabled={!includeReleaseClause}
                        step={25_000_000}
                        value={releaseClause}
                        onChange={(e) => setReleaseClause(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-white disabled:opacity-40"
                      />
                    </div>
                  </div>

                  {/* Performance Bonuses */}
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                    <label className="text-[10px] text-slate-400">
                      <span className="block font-semibold">{isId ? 'Bonus Gol' : 'Goal Bonus'}</span>
                      <input
                        type="number"
                        step={500_000}
                        min={0}
                        value={goalBonus}
                        onChange={(e) => setGoalBonus(Math.max(0, Number(e.target.value) || 0))}
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-1 font-mono text-[11px] text-white"
                      />
                    </label>
                    <label className="text-[10px] text-slate-400">
                      <span className="block font-semibold">{isId ? 'Bonus CS' : 'Clean Sheet'}</span>
                      <input
                        type="number"
                        step={500_000}
                        min={0}
                        value={cleanSheetBonus}
                        onChange={(e) => setCleanSheetBonus(Math.max(0, Number(e.target.value) || 0))}
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-1 font-mono text-[11px] text-white"
                      />
                    </label>
                    <label className="text-[10px] text-slate-400">
                      <span className="block font-semibold">{isId ? 'Bonus Laga' : 'App Fee'}</span>
                      <input
                        type="number"
                        step={500_000}
                        min={0}
                        value={appearanceFee}
                        onChange={(e) => setAppearanceFee(Math.max(0, Number(e.target.value) || 0))}
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-1 font-mono text-[11px] text-white"
                      />
                    </label>
                  </div>
                </div>

                {/* Agent Comparison */}
                <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 text-xs">
                  <h3 className="font-extrabold uppercase tracking-wider text-slate-300">
                    {isId ? 'Kamu vs Agen' : 'You vs Agent'}
                  </h3>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{isId ? 'Tawaran Gaji:' : 'Offered Wage:'}</span>
                    <span className={`font-mono font-bold ${wageStatus.cls}`}>
                      {formatIDR(offerWage, lang)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{isId ? 'Ekspektasi:' : 'Expected:'}</span>
                    <span className="font-mono font-bold text-amber-200">
                      {formatIDR(expectedWage, lang)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-800 pt-2">
                    <span className="text-slate-400">{isId ? 'Status:' : 'Gap:'}</span>
                    <span className={`font-bold ${wageStatus.cls}`}>{wageStatus.label}</span>
                  </div>
                  {agentPatience < 45 && (
                    <div className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[10.5px] font-semibold text-rose-200">
                      {isId
                        ? 'Agen hampir menolak negosiasi! Dekati ekspektasi gaji atau naikkan fee agen.'
                        : 'Agent close to walking away! Move closer to wage expectation or agent fee.'}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOfferWage(Math.round(expectedWage));
                        setAgentFee(Math.max(agentFee, Math.round(expectedWage * 2.5)));
                      }}
                      className="min-h-[38px] flex-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/20"
                    >
                      {isId ? 'Samakan Gaji' : 'Match Wage'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const splitWage = Math.round((offerWage + expectedWage) / 2);
                        setOfferWage(splitWage);
                        setSigningBonus(Math.max(signingBonus, Math.round(expectedWage * 5)));
                      }}
                      className="min-h-[38px] flex-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20"
                    >
                      {isId ? 'Tawar Tengah + Bonus' : 'Split + Bonus'}
                    </button>
                  </div>
                  {agentLog.slice(0, 3).map((msg, i) => (
                    <p key={i} className="rounded bg-[#0E172A] px-2 py-1.5 text-[11px] text-slate-300">
                      {msg}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* DONE */}
            {step === 'DONE' && (
              <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                <h3 className="font-display text-lg font-extrabold text-white">
                  {isId ? `Resmi Bergabung: ${player.name}!` : `Official Signing: ${player.name}!`}
                </h3>
                <p className="text-xs text-slate-300">
                  {dealType === 'LOAN'
                    ? isId
                      ? 'Kesepakatan pinjaman telah dicatat dan pemain siap dimainkan.'
                      : 'Loan agreement finalized and player added to your squad.'
                    : isId
                    ? 'Transfer dan kontrak baru telah ditandatangani.'
                    : 'Transfer and personal contract finalized.'}
                </p>

                {starNumberRequest && onResolveStarNumberRequest && !starNumberResolved && (
                  <div className="mx-auto max-w-md rounded-xl border border-amber-500/40 bg-[#0B1222] p-3 text-left text-xs">
                    <p className="font-bold text-amber-200">
                      {isId
                        ? `${starNumberRequest.playerName} meminta nomor punggung #${starNumberRequest.requestedNumber}${
                            starNumberRequest.currentHolderName
                              ? ` (saat ini dipakai ${starNumberRequest.currentHolderName})`
                              : ''
                          }.`
                        : `${starNumberRequest.playerName} requested shirt #${starNumberRequest.requestedNumber}${
                            starNumberRequest.currentHolderName
                              ? ` (currently worn by ${starNumberRequest.currentHolderName})`
                              : ''
                          }.`}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const res = onResolveStarNumberRequest(player.id, starNumberRequest.requestedNumber, true);
                          setStarNumberResolved(isId ? res.messageId : res.messageEn);
                        }}
                        className="flex-1 rounded bg-emerald-600 py-1.5 font-bold text-white"
                      >
                        {isId ? `Berikan #${starNumberRequest.requestedNumber}` : `Grant #${starNumberRequest.requestedNumber}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = onResolveStarNumberRequest(player.id, starNumberRequest.requestedNumber, false);
                          setStarNumberResolved(isId ? res.messageId : res.messageEn);
                        }}
                        className="rounded border border-slate-700 px-3 py-1.5 text-slate-300"
                      >
                        {isId ? 'Tolak' : 'Decline'}
                      </button>
                    </div>
                  </div>
                )}
                {starNumberResolved && (
                  <p className="text-xs font-semibold text-emerald-300">{starNumberResolved}</p>
                )}
              </div>
            )}

            {/* COLLAPSED */}
            {step === 'COLLAPSED' && (
              <div className="space-y-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
                <Ban className="mx-auto h-10 w-10 text-rose-400" />
                <h3 className="font-display text-lg font-extrabold text-white">
                  {isId ? 'Negosiasi Gagal / Ditutup' : 'Negotiations Collapsed'}
                </h3>
                <p className="text-xs text-slate-300">
                  {isId
                    ? 'Kesabaran lawan habis. Coba dekati lagi di lain waktu dengan tawaran lebih realistis.'
                    : 'The other party ran out of patience. Re-approach later with a stronger offer.'}
                </p>
              </div>
            )}
          </div>

          {/* Live Financial Footer */}
          <div className="border-t border-slate-800 bg-[#0E172A] px-4 py-3 sm:px-5">
            {step === 'DONE' || step === 'COLLAPSED' ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-sky-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-sky-500"
                >
                  {isId ? 'Tutup' : 'Close'}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                  <span className="text-slate-400">
                    {isId ? 'Sisa Budget:' : 'Budget Left:'}{' '}
                    <strong
                      className={`font-mono tabular-nums ${
                        overTransferBudget ? 'text-rose-400' : 'text-emerald-300'
                      }`}
                    >
                      {formatIDR(
                        userClub.finances.transferBudget - (dealType === 'LOAN' ? offeredLoanFee : upfrontFee),
                        lang,
                      )}
                    </strong>
                  </span>
                  <span className="text-slate-400">
                    {isId ? 'Ruang Gaji:' : 'Wage Room:'}{' '}
                    <strong
                      className={`font-mono tabular-nums ${
                        overWageBudget ? 'text-rose-400' : 'text-sky-300'
                      }`}
                    >
                      {formatIDR(wageRoom - projectedWageImpact, lang)}/{isId ? 'mgg' : 'wk'}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white"
                  >
                    {isId ? 'Mundur' : 'Walk Away'}
                  </button>
                  {step === 'CLUB' && (
                    <button
                      type="button"
                      onClick={handleSubmitClubOffer}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                    >
                      {dealType === 'LOAN'
                        ? isId
                          ? 'Kirim Tawaran Loan'
                          : 'Submit Loan Offer'
                        : isId
                        ? 'Kirim Tawaran Klub'
                        : 'Submit Club Offer'}
                    </button>
                  )}
                  {step === 'CONTRACT' && (
                    <button
                      type="button"
                      onClick={handleSubmitContract}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                    >
                      {isId ? 'Tawarkan Kontrak' : 'Submit Contract Offer'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ViewportModalPortal>
  );
};
