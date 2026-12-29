import React, { useEffect, useMemo, useState } from 'react';
import { useFocusTarget } from '../hooks/useFocusTarget';
import {
  Wallet,
  Building2,
  Ticket,
  Handshake,
  ArrowUpCircle,
  Receipt,
  Sparkles,
  CheckCircle2,
  Tv,
  Lock,
  AlertTriangle,
  ShieldCheck,
  Radio,
  Trophy,
  Globe2,
  XCircle,
} from 'lucide-react';
import { CareerState, FinanceLedgerEntry, Language, SponsorOffer, SponsorSlotType } from '../types/game';
import { formatAnnualWage, formatIDR, toAnnualWage } from '../i18n/translations';
import {
  computeSponsorEarlyTermination,
  ensureSponsorDealMetadata,
  getClubCommercialTrust,
  SPONSOR_SLOT_META,
  SPONSOR_SLOT_ORDER,
} from '../engine/clubSystemsEngine';
import {
  computeClubMonthlyFinanceBreakdown,
  computeClubTvBroadcastProfile,
  getClubEconomicScale,
  getTicketPriceRangeForClub,
  reallocateClubBudgetsSafe,
  safeNonNegMoney,
} from '../engine/clubSystemsEngine';
import { CommercialJerseyPreview } from './CommercialJerseyPreview';
import { AnimatedNumber, SlidingActivePill, StaggerGrid, StaggerItem, SubTabPanel } from './FMWidgets';

export interface SponsorSignFeedback {
  ok: boolean;
  requiresConfirmation?: boolean;
  messageId: string;
  messageEn: string;
}

interface FinancesViewProps {
  career: CareerState;
  lang: Language;
  onAdjustBudgets: (transferBudget: number, wageBudgetWeekly: number) => void;
  onUpdateTicketPrice: (price: number) => void;
  onUpgradeFacility: (type: 'training' | 'academy' | 'stadium', cost: number) => void;
  onSignSponsorOffer?: (offerId: string, forceEarlyBreak?: boolean) => SponsorSignFeedback | void;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
}

type FinanceSubTab = 'OVERVIEW' | 'SPONSORS' | 'BROADCAST' | 'INFRA' | 'LEDGER';
type LedgerFilter = 'ALL' | 'INCOME' | 'EXPENSE' | 'BROADCAST' | 'SPONSOR' | 'MATCHDAY';

function getLedgerCategoryLabel(cat: FinanceLedgerEntry['category'], lang: Language): string {
  const map: Record<FinanceLedgerEntry['category'], { id: string; en: string }> = {
    Ticket: { id: 'Tiket Kandang', en: 'Home Gate' },
    MatchdayOps: { id: 'Panpel & Stadion', en: 'Matchday Ops' },
    Travel: { id: 'Perjalanan Tandang', en: 'Away Travel' },
    Broadcast: { id: 'Hak Siar TV', en: 'TV Broadcast' },
    Sponsor: { id: 'Sponsor', en: 'Sponsorship' },
    Merchandise: { id: 'Merchandise', en: 'Merchandise' },
    Bonus: { id: 'Bonus Laga', en: 'Match Bonus' },
    Tax: { id: 'Pajak & Admin', en: 'Tax & Admin' },
    Penalty: { id: 'Denda Kontrak', en: 'Buyout Penalty' },
    TransferIn: { id: 'Transfer Masuk', en: 'Transfer In' },
    TransferOut: { id: 'Transfer Keluar', en: 'Transfer Out' },
    Wages: { id: 'Gaji Skuad', en: 'Squad Wages' },
    Staff: { id: 'Gaji Staf', en: 'Staff Wages' },
    Facility: { id: 'Operasional Fasilitas', en: 'Facility Upkeep' },
    Prize: { id: 'Hadiah Kompetisi', en: 'Prize Money' },
    Scouting: { id: 'Scouting', en: 'Scouting' },
  };
  return lang === 'id' ? map[cat].id : map[cat].en;
}

export const FinancesView: React.FC<FinancesViewProps> = ({
  career,
  lang,
  onAdjustBudgets,
  onUpdateTicketPrice,
  onUpgradeFacility,
  onSignSponsorOffer,
  focusTarget,
  onClearFocusTarget,
}) => {
  const [subTab, setSubTab] = useState<FinanceSubTab>(() =>
    focusTarget === 'sponsors-section' ? 'SPONSORS' : 'OVERVIEW',
  );
  useEffect(() => {
    if (focusTarget === 'sponsors-section') setSubTab('SPONSORS');
  }, [focusTarget]);

  const { getFocusHighlightClass } = useFocusTarget(focusTarget, onClearFocusTarget);
  const [slotFilter, setSlotFilter] = useState<'ALL' | SponsorSlotType>('ALL');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('ALL');
  const [confirmBreakOffer, setConfirmBreakOffer] = useState<SponsorOffer | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const club = career.clubs[career.userClubId];
  const fin = club.finances;

  const squadWagesWeekly = useMemo(
    () =>
      Object.values(career.players)
        .filter((p) => p.clubId === club.id)
        .reduce((sum, p) => sum + p.wageWeekly, 0),
    [career.players, club.id],
  );

  const monthly = useMemo(() => computeClubMonthlyFinanceBreakdown(club, career), [club, career]);
  const tvProfile = useMemo(() => computeClubTvBroadcastProfile(club, career), [club, career]);
  const commercialTrust = getClubCommercialTrust(club);

  const enrichedSponsors = useMemo(
    () => (fin.sponsors ?? []).map((deal) => ensureSponsorDealMetadata(deal, club)),
    [fin.sponsors, club],
  );
  const annualSponsors = enrichedSponsors.reduce((s, sp) => s + sp.annualValue, 0);

  const econScale = getClubEconomicScale(club);
  const ticketRange = getTicketPriceRangeForClub(club);

  // Ticket preview matched to realism engine
  const estAttendance = Math.round(fin.stadiumCapacity * (monthly.avgOccupancyPct / 100));
  const grossSingleHome = estAttendance * fin.ticketPrice;
  const fixedPanpel = Math.round(145_000_000 * econScale);
  const estPanpelSingle = Math.min(Math.round(grossSingleHome * 0.85), fixedPanpel + Math.round(grossSingleHome * 0.24));
  const estNetSingleHome = Math.max(0, grossSingleHome - estPanpelSingle);

  // 12-month cashflow projection with accurate positive/negative zero baseline
  const projection = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    balance: fin.balance + monthly.netMonthlyCashflow * (idx + 1),
  }));
  const maxProj = Math.max(fin.balance, ...projection.map((p) => p.balance), 500_000_000);
  const minProj = Math.min(0, fin.balance, ...projection.map((p) => p.balance));
  const projSpan = Math.max(1, maxProj - minProj);
  const zeroY = 18 + (maxProj / projSpan) * 106;

  const safeTransferBudget = safeNonNegMoney(fin.transferBudget);
  const safeWageBudgetWeekly = safeNonNegMoney(fin.wageBudgetWeekly);
  const totalBudgetPool = safeNonNegMoney(safeTransferBudget + safeWageBudgetWeekly * 52);
  const transferSharePct =
    totalBudgetPool > 0
      ? Math.max(0, Math.min(100, Math.round((safeTransferBudget / totalBudgetPool) * 100)))
      : 0;

  const handleSliderShift = (pct: number) => {
    const nextBudgets = reallocateClubBudgetsSafe(club, squadWagesWeekly, pct);
    onAdjustBudgets(nextBudgets.transferBudget, nextBudgets.wageBudgetWeekly);
  };

  const infraScale = Math.max(0.25, Math.min(10, econScale));
  const trainCost = Math.round(((1_200_000_000 + fin.trainingFacilityLevel * 450_000_000) * infraScale) / 50_000_000) * 50_000_000;
  const acadCost = Math.round(((1_000_000_000 + fin.academyLevel * 400_000_000) * infraScale) / 50_000_000) * 50_000_000;
  const stadCost = Math.round((4_500_000_000 * infraScale) / 50_000_000) * 50_000_000;

  const handleAttemptSignOffer = (offer: SponsorOffer, forceEarlyBreak = false) => {
    const existing = enrichedSponsors.find((s) => s.slot === offer.slot);
    const term = computeSponsorEarlyTermination(existing, offer, fin.balance);

    if (term.isLocked && !forceEarlyBreak) {
      setConfirmBreakOffer(offer);
      return;
    }

    const res = onSignSponsorOffer?.(offer.id, forceEarlyBreak);
    setConfirmBreakOffer(null);
    if (res) {
      setNotice({
        kind: res.ok ? 'success' : 'error',
        text: lang === 'id' ? res.messageId : res.messageEn,
      });
    } else {
      setNotice({
        kind: 'success',
        text:
          lang === 'id'
            ? `${offer.brandName} resmi menandatangani kontrak.`
            : `${offer.brandName} deal officially signed.`,
      });
    }
  };

  const filteredLedger = useMemo(() => {
    return fin.ledger.filter((entry) => {
      if (ledgerFilter === 'ALL') return true;
      if (ledgerFilter === 'INCOME') return entry.amount > 0;
      if (ledgerFilter === 'EXPENSE') return entry.amount < 0;
      if (ledgerFilter === 'BROADCAST') return entry.category === 'Broadcast';
      if (ledgerFilter === 'SPONSOR') return entry.category === 'Sponsor' || entry.category === 'Penalty';
      if (ledgerFilter === 'MATCHDAY') {
        return (
          entry.category === 'Ticket' ||
          entry.category === 'MatchdayOps' ||
          entry.category === 'Travel' ||
          entry.category === 'Bonus'
        );
      }
      return true;
    });
  }, [fin.ledger, ledgerFilter]);

  const broadcastLedger = useMemo(
    () => fin.ledger.filter((e) => e.category === 'Broadcast').slice(0, 12),
    [fin.ledger],
  );

  const healthLabel =
    monthly.healthStatus === 'HEALTHY'
      ? lang === 'id'
        ? 'SEHAT'
        : 'HEALTHY'
      : monthly.healthStatus === 'CAUTION'
      ? lang === 'id'
        ? 'WASPADA'
        : 'CAUTION'
      : lang === 'id'
      ? 'DEFISIT'
      : 'DEFICIT';

  const healthColor =
    monthly.healthStatus === 'HEALTHY'
      ? 'text-[#10B981]'
      : monthly.healthStatus === 'CAUTION'
      ? 'text-amber-300'
      : 'text-red-400';

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Top 4 Financial KPIs — Single Source of Truth */}
      <StaggerGrid className="grid shrink-0 grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
        <StaggerItem className="min-w-0 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="truncate text-[10px] text-slate-400">{lang === 'id' ? 'Saldo Kas Klub' : 'Club Cash Balance'}</div>
          <div
            className={`mt-0.5 font-mono text-base font-bold tabular-nums sm:text-lg ${
              fin.balance >= 0 ? 'text-white' : 'text-red-400'
            }`}
          >
            <AnimatedNumber value={fin.balance} formatter={(v) => formatIDR(Math.round(v), lang)} />
          </div>
          <div
            className={`truncate font-mono text-[10px] tabular-nums ${
              monthly.netMonthlyCashflow >= 0 ? 'text-[#10B981]' : 'text-red-400'
            }`}
          >
            {monthly.netMonthlyCashflow >= 0 ? '+' : ''}
            {formatIDR(monthly.netMonthlyCashflow, lang)} / {lang === 'id' ? 'bln' : 'mo'}
          </div>
        </StaggerItem>

        <StaggerItem className="min-w-0 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-1.5 text-[10px] text-slate-400">
            <span className="truncate">{lang === 'id' ? 'Rasio Gaji / Pendapatan' : 'Wage-to-Revenue Ratio'}</span>
            <span className={`shrink-0 font-mono text-[9.5px] font-bold ${healthColor}`}>{healthLabel}</span>
          </div>
          <div className={`mt-0.5 font-mono text-base font-bold tabular-nums sm:text-lg ${healthColor}`}>
            {monthly.wageToRevenuePct}%
          </div>
          <div className="truncate font-mono text-[10px] text-slate-400 tabular-nums">
            {lang === 'id' ? 'Gaji/Th' : 'Annual'}: {formatIDR(toAnnualWage(squadWagesWeekly), lang)} ·{' '}
            {lang === 'id' ? 'Batas' : 'Cap'} {formatAnnualWage(fin.wageBudgetWeekly, lang)}
          </div>
        </StaggerItem>

        <StaggerItem className="min-w-0 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="truncate text-[10px] text-slate-400">{lang === 'id' ? 'Anggaran Transfer' : 'Transfer Budget'}</div>
          <div className="mt-0.5 font-mono text-base font-bold text-[#10B981] tabular-nums sm:text-lg">
            <AnimatedNumber value={fin.transferBudget} formatter={(v) => formatIDR(Math.round(v), lang)} />
          </div>
          <div className="truncate font-mono text-[10px] text-slate-400 tabular-nums">
            {lang === 'id' ? 'Kepercayaan Sponsor' : 'Commercial Trust'}:{' '}
            <span className={commercialTrust >= 70 ? 'text-[#10B981]' : commercialTrust >= 55 ? 'text-amber-300' : 'text-red-400'}>
              {commercialTrust}/100
            </span>
          </div>
        </StaggerItem>

        <StaggerItem className="min-w-0 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="truncate text-[10px] text-slate-400">
            {lang === 'id' ? 'Hak Siar TV + Sponsor / Th' : 'TV Rights + Sponsors / Yr'}
          </div>
          <div className="mt-0.5 font-mono text-base font-bold text-[#38BDF8] tabular-nums sm:text-lg">
            <AnimatedNumber
              value={annualSponsors + tvProfile.totalProjectedAnnualBroadcast}
              formatter={(v) => formatIDR(Math.round(v), lang)}
            />
          </div>
          <div className="truncate font-mono text-[10px] text-slate-400 tabular-nums">
            TV {formatIDR(tvProfile.totalProjectedAnnualBroadcast, lang)} · Sp {formatIDR(annualSponsors, lang)}
          </div>
        </StaggerItem>
      </StaggerGrid>

      {/* 5 Sub-Tab Switcher */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-2.5 py-1.5 min-w-0 overflow-hidden">
        <div className="flex w-full max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain rounded-lg bg-[#070D1A] p-1 no-scrollbar sm:w-auto">
          <button
            onClick={() => setSubTab('OVERVIEW')}
            className={`gt-pressable relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === 'OVERVIEW' ? 'text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'OVERVIEW' && (
              <SlidingActivePill layoutId="finances-subtab-pill" className="absolute inset-0 rounded-md bg-[#152238]" />
            )}
            <Wallet className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Arus Kas & Anggaran' : 'Cashflow & Budgets'}</span>
          </button>

          <button
            onClick={() => setSubTab('SPONSORS')}
            className={`gt-pressable relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === 'SPONSORS' ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'SPONSORS' && (
              <SlidingActivePill layoutId="finances-subtab-pill" className="absolute inset-0 rounded-md bg-[#152238]" />
            )}
            <Handshake className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Sponsor & Jersey' : 'Sponsors & Kit'}</span>
            {(career.sponsorOffers?.length ?? 0) > 0 && (
              <span className="relative z-10 font-mono text-[10px] text-[#10B981]">({career.sponsorOffers?.length})</span>
            )}
          </button>

          <button
            onClick={() => setSubTab('BROADCAST')}
            className={`gt-pressable relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === 'BROADCAST' ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'BROADCAST' && (
              <SlidingActivePill layoutId="finances-subtab-pill" className="absolute inset-0 rounded-md bg-[#152238]" />
            )}
            <Tv className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Hak Siar TV' : 'TV Broadcast'}</span>
          </button>

          <button
            onClick={() => setSubTab('INFRA')}
            className={`gt-pressable relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === 'INFRA' ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'INFRA' && (
              <SlidingActivePill layoutId="finances-subtab-pill" className="absolute inset-0 rounded-md bg-[#152238]" />
            )}
            <Building2 className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Infrastruktur' : 'Facilities'}</span>
          </button>

          <button
            onClick={() => setSubTab('LEDGER')}
            className={`gt-pressable relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === 'LEDGER' ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'LEDGER' && (
              <SlidingActivePill layoutId="finances-subtab-pill" className="absolute inset-0 rounded-md bg-[#152238]" />
            )}
            <Receipt className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">
              {lang === 'id' ? 'Buku Besar' : 'Ledger'} ({fin.ledger.length})
            </span>
          </button>
        </div>

        <span className="hidden text-xs text-slate-400 sm:inline">
          {club.stadium} · {fin.stadiumCapacity.toLocaleString()} {lang === 'id' ? 'kursi' : 'seats'}
        </span>
      </div>

      <SubTabPanel panelKey={subTab} className="flex min-w-0 flex-col gap-4">
        {/* SUB-TAB 1: OVERVIEW — REALISTIC MONTHLY P&L & 12-MO PROJECTION */}
        {subTab === 'OVERVIEW' && (
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-5 lg:gap-4 lg:p-4">
              <div>
                <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                  <Wallet className="h-4 w-4 text-[#10B981]" />
                  {lang === 'id' ? 'Penggeser Alokasi Transfer ↔ Gaji' : 'Transfer ↔ Wage Budget Slider'}
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Sesuaikan proporsi dana belanja bursa dan batas gaji tahunan sesuai kesehatan arus kas.'
                    : 'Rebalance transfer funds against your annual wage cap while watching monthly solvency.'}
                </p>
                <input
                  type="range"
                  min={5}
                  max={65}
                  value={Math.min(65, Math.max(5, transferSharePct))}
                  onChange={(e) => handleSliderShift(Number(e.target.value))}
                  className="mt-3 w-full accent-[#10B981]"
                />
                <div className="mt-1 flex justify-between font-mono text-xs tabular-nums">
                  <span className="text-[#10B981]">Transfer: {formatIDR(fin.transferBudget, lang)}</span>
                  <span className="text-[#38BDF8]">
                    {lang === 'id' ? 'Batas Gaji' : 'Wage Cap'}: {formatAnnualWage(fin.wageBudgetWeekly, lang)}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4">
                <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                  <Ticket className="h-4 w-4 text-[#38BDF8]" />
                  {lang === 'id' ? 'Strategi Tiket & Operasional Hari Laga' : 'Ticket Pricing & Matchday Ops'}
                </h3>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-slate-400">{club.stadium}</span>
                  <span className="font-mono font-bold text-white tabular-nums">{formatIDR(fin.ticketPrice, lang)}</span>
                </div>
                <input
                  type="range"
                  min={ticketRange.min}
                  max={ticketRange.max}
                  step={ticketRange.step}
                  value={Math.min(ticketRange.max, Math.max(ticketRange.min, fin.ticketPrice))}
                  onChange={(e) => onUpdateTicketPrice(Number(e.target.value))}
                  className="mt-2 w-full accent-[#38BDF8]"
                />
                <div className="mt-2 space-y-1 rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 font-mono text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-400">
                      {lang === 'id' ? 'Est. Penonton' : 'Est. Crowd'} ({monthly.avgOccupancyPct}%)
                    </span>
                    <span className="text-slate-200">{estAttendance.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Tiket Bruto / Laga' : 'Gross Gate / Match'}</span>
                    <span className="text-[#10B981]">+{formatIDR(grossSingleHome, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Operasional Stadion & Pajak (~28%)' : 'Matchday Ops, Security & Tax (~28%)'}</span>
                    <span className="text-red-400">-{formatIDR(estPanpelSingle, lang)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-800 pt-1 font-bold">
                    <span className="text-slate-300">{lang === 'id' ? 'Bersih / Laga Kandang' : 'Net / Home Match'}</span>
                    <span className="text-[#38BDF8]">+{formatIDR(estNetSingleHome, lang)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-7 lg:p-4">
              <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    {lang === 'id' ? 'Proyeksi Arus Kas 12 Bulan & Neraca Bulanan' : '12-Month Cashflow Projection & Monthly P&L'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Perhitungan identik dengan buku besar otomatis tiap bulan (cicilan sponsor 1/12, hak siar liga, gaji 4.33x, pajak & tandang).'
                      : '1:1 synced with monthly engine settlement (1/12 sponsor, league TV share, 4.33x wages, tax & away travel).'}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-mono text-xs font-bold tabular-nums ${
                    projection[11].balance >= 0 ? 'text-[#10B981]' : 'text-red-400'
                  }`}
                >
                  M12: {formatIDR(projection[11].balance, lang)}
                </span>
              </div>

              {/* Accurate Positive/Negative 12-Month Bar Chart */}
              <svg viewBox="0 0 360 148" className="h-36 w-full shrink-0 rounded-lg border border-slate-800 bg-[#070D1A]">
                <line x1="12" y1={zeroY} x2="348" y2={zeroY} stroke="#334155" strokeWidth="1" strokeDasharray="3 2" />
                {projection.map((pt, idx) => {
                  const x = 22 + idx * 28;
                  const valY = 18 + ((maxProj - pt.balance) / projSpan) * 106;
                  const topY = Math.min(zeroY, valY);
                  const barH = Math.max(3, Math.abs(zeroY - valY));
                  return (
                    <g key={pt.month}>
                      <rect
                        x={x}
                        y={topY}
                        width="18"
                        height={barH}
                        rx="2"
                        fill={pt.balance >= 0 ? '#10B981' : '#EF4444'}
                        fillOpacity="0.85"
                      />
                      <text
                        x={x + 9}
                        y="141"
                        textAnchor="middle"
                        fill="#64748B"
                        fontSize="8"
                        fontFamily="JetBrains Mono"
                      >
                        M{pt.month}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Itemized Monthly Income vs Expenses */}
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-800 pt-3 text-xs sm:grid-cols-2">
                <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                  <div className="mb-1 flex items-center justify-between border-b border-slate-800 pb-1.5">
                    <span className="font-display text-xs font-bold text-[#10B981]">
                      {lang === 'id' ? 'Pemasukan / Bulan' : 'Monthly Income'}
                    </span>
                    <span className="font-mono font-bold text-[#10B981] tabular-nums">
                      +{formatIDR(monthly.totalMonthlyIncome, lang)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Sponsor (1/12 Kontrak)' : 'Sponsors (1/12 Annual)'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">+{formatIDR(monthly.sponsorMonthly, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Hak Siar Liga (Merata)' : 'League TV Equal Share'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">+{formatIDR(monthly.broadcastEqualMonthly, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Est. Fee Siaran Live TV' : 'Est. Live TV Fees'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">+{formatIDR(monthly.broadcastLiveMonthlyEst, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Tiket Kandang Bersih' : 'Net Home Gate'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">+{formatIDR(monthly.matchdayNetMonthlyEst, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Merchandise & Royalti Kit' : 'Merch & Kit Royalties'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">+{formatIDR(monthly.merchandiseMonthly, lang)}</span>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                  <div className="mb-1 flex items-center justify-between border-b border-slate-800 pb-1.5">
                    <span className="font-display text-xs font-bold text-red-400">
                      {lang === 'id' ? 'Pengeluaran / Bulan' : 'Monthly Expenses'}
                    </span>
                    <span className="font-mono font-bold text-red-400 tabular-nums">
                      -{formatIDR(monthly.totalMonthlyExpenses, lang)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Gaji Pemain (4.33 mgg)' : 'Player Wages (4.33 wk)'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">-{formatIDR(monthly.playerWagesMonthly, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Gaji Staf Pelatih' : 'Coaching & Staff Wages'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">-{formatIDR(monthly.staffWagesMonthly, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Fasilitas, Medis & Stadion' : 'Facilities & Stadium Ops'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">-{formatIDR(monthly.facilityUpkeepMonthly, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Est. Tandang & Bonus Menang' : 'Est. Away Travel & Win Bonus'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">-{formatIDR(monthly.travelAndBonusMonthlyEst, lang)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{lang === 'id' ? 'Pajak Komersial (8%)' : 'Commercial Tax (8%)'}</span>
                    <span className="font-mono text-slate-200 tabular-nums">-{formatIDR(monthly.taxMonthly, lang)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUB-TAB 2: SPONSORS & CONTRACT LOCK-IN + SELECTION RATIONALE */}
        {subTab === 'SPONSORS' && (
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-12">
            {/* Left 5 cols: Jersey + Active Locked Deals with Rationale */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-5 lg:p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? 'Portofolio Sponsor Aktif (5 Slot)' : 'Active Commercial Portfolio (5 Slots)'}
                  </h3>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {lang === 'id' ? 'Nilai Tahunan:' : 'Annual Value:'}{' '}
                    <strong className="font-mono text-[#10B981] tabular-nums">{formatIDR(annualSponsors, lang)}</strong>{' '}
                    ·{' '}
                    <span className="font-mono text-slate-300 tabular-nums">
                      {formatIDR(Math.round(annualSponsors / 12), lang)}/{lang === 'id' ? 'bln' : 'mo'}
                    </span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Kepercayaan Brand' : 'Brand Trust'}</div>
                  <div
                    className={`font-mono text-xs font-bold tabular-nums ${
                      commercialTrust >= 70 ? 'text-[#10B981]' : commercialTrust >= 55 ? 'text-amber-300' : 'text-red-400'
                    }`}
                  >
                    {commercialTrust}/100
                  </div>
                </div>
              </div>

              <div className="flex justify-center py-1">
                <CommercialJerseyPreview club={club} lang={lang} />
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-3">
                {SPONSOR_SLOT_ORDER.map((slotKey) => {
                  const deal = enrichedSponsors.find((s) => s.slot === slotKey);
                  const meta = SPONSOR_SLOT_META[slotKey];
                  const isLocked = Boolean(deal && deal.yearsRemaining > 0);
                  const reasons = lang === 'id' ? deal?.selectionReasonsId ?? [] : deal?.selectionReasonsEn ?? [];

                  return (
                    <div
                      key={slotKey}
                      className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            <span>{lang === 'id' ? meta.labelId : meta.labelEn}</span>
                            {isLocked && (
                              <span className="inline-flex items-center gap-0.5 font-mono text-amber-300 normal-case">
                                · <Lock className="h-2.5 w-2.5" />{' '}
                                {lang === 'id'
                                  ? `Terkunci (${deal?.yearsRemaining} msm)`
                                  : `Locked (${deal?.yearsRemaining} yr)`}
                              </span>
                            )}
                          </div>
                          {deal ? (
                            <div className="mt-1 flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                                style={{ backgroundColor: deal.brandColor ?? '#10B981' }}
                              />
                              <span className="truncate font-display text-xs font-bold text-white">
                                {deal.brandName}
                              </span>
                              {deal.matchScore && (
                                <span className="font-mono text-[10px] text-[#38BDF8] tabular-nums">
                                  · Fit {deal.matchScore}%
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="mt-0.5 text-xs font-semibold text-amber-300">
                              {lang === 'id' ? 'Slot Terbuka — Bebas tanda tangan tanpa denda' : 'Open Slot — Sign penalty-free'}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <div className="text-xs font-bold text-[#10B981]">
                            {deal ? `${formatIDR(deal.annualValue, lang)}/th` : '—'}
                          </div>
                          {deal?.targetBonus ? (
                            <div className="text-[10px] text-[#38BDF8]">
                              +{formatIDR(deal.targetBonus, lang)} {lang === 'id' ? 'bonus' : 'bonus'}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {deal && reasons.length > 0 && (
                        <div className="mt-2 border-t border-slate-800/80 pt-1.5 text-[11px] text-slate-400">
                          <span className="font-semibold text-slate-300">
                            {lang === 'id' ? 'Alasan memilih klub: ' : 'Why they sponsor us: '}
                          </span>
                          {reasons[0]}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right 7 cols: Marketplace with Rationale & Early Termination Confirmation */}
            <div
              id="sponsors-section"
              className={`flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-7 lg:p-4 ${getFocusHighlightClass(
                'sponsors-section',
              )}`}
            >
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                    <Sparkles className="h-4 w-4 text-amber-300" />
                    {lang === 'id'
                      ? `Bursa Penawaran Sponsor Musim ${career.season}`
                      : `Season ${career.season} Commercial Offers`}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Kontrak aktif terkunci hingga habis. Memutus kontrak lebih awal dikenakan denda buyout 65% & menurunkan Kepercayaan Brand.'
                      : 'Active deals are locked until expiry. Breaking early incurs a 65% buyout penalty and reduces Brand Trust.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#070D1A] p-1">
                  <button
                    onClick={() => setSlotFilter('ALL')}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                      slotFilter === 'ALL' ? 'bg-[#152238] text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lang === 'id' ? 'Semua' : 'All'}
                  </button>
                  {SPONSOR_SLOT_ORDER.map((sk) => (
                    <button
                      key={sk}
                      onClick={() => setSlotFilter(sk)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                        slotFilter === sk ? 'bg-[#152238] text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'id' ? SPONSOR_SLOT_META[sk].shortId : SPONSOR_SLOT_META[sk].shortEn}
                    </button>
                  ))}
                </div>
              </div>

              {notice && (
                <div
                  className={`mt-2.5 flex shrink-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    notice.kind === 'success'
                      ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                      : 'border-red-500/40 bg-red-500/10 text-red-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {notice.kind === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{notice.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotice(null)}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    {lang === 'id' ? 'Tutup' : 'Dismiss'}
                  </button>
                </div>
              )}

              {/* Inline Early Termination Confirmation Box */}
              {confirmBreakOffer && (() => {
                const existing = enrichedSponsors.find((s) => s.slot === confirmBreakOffer.slot);
                const calc = computeSponsorEarlyTermination(existing, confirmBreakOffer, fin.balance);
                return (
                  <div className="mt-2.5 shrink-0 rounded-xl border border-amber-500/50 bg-[#141118] p-3.5 text-xs">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-sm font-bold text-amber-300">
                          {lang === 'id'
                            ? `Konfirmasi Pemutusan Dini Kontrak ${calc.existingBrandName}`
                            : `Confirm Early Termination of ${calc.existingBrandName}`}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300">
                          {lang === 'id'
                            ? `Kontrak ${calc.existingBrandName} masih tersisa ${calc.yearsRemaining} musim (nilai sisa ${formatIDR(calc.remainingContractValue, lang)}). Memutus sekarang untuk pindah ke ${confirmBreakOffer.brandName} memicu penalti berikut:`
                            : `${calc.existingBrandName} still has ${calc.yearsRemaining} season(s) remaining (${formatIDR(calc.remainingContractValue, lang)}). Breaking early for ${confirmBreakOffer.brandName} triggers:`}
                        </p>
                        <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 font-mono text-[11px] tabular-nums sm:grid-cols-4">
                          <div>
                            <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Denda Buyout (65%)' : 'Buyout Penalty (65%)'}</div>
                            <div className="font-bold text-red-400">-{formatIDR(calc.buyoutPenalty, lang)}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Signing Bonus Baru' : 'New Signing Bonus'}</div>
                            <div className="font-bold text-[#10B981]">+{formatIDR(confirmBreakOffer.signingBonus, lang)}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Dampak Kas Bersih' : 'Net Cash Impact'}</div>
                            <div className={`font-bold ${calc.netCashImpact >= 0 ? 'text-[#10B981]' : 'text-red-400'}`}>
                              {calc.netCashImpact >= 0 ? '+' : ''}
                              {formatIDR(calc.netCashImpact, lang)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Sanksi Reputasi' : 'Trust & Rep Hit'}</div>
                            <div className="font-bold text-amber-300">
                              -{calc.trustPenalty} Trust · -{calc.repPenalty} Rep
                            </div>
                          </div>
                        </div>
                        {!calc.canAfford && (
                          <div className="mt-2 text-[11px] font-semibold text-red-400">
                            {lang === 'id'
                              ? 'Kas klub tidak mencukupi untuk menebus denda pemutusan kontrak dini ini.'
                              : 'Club balance is insufficient to cover this early termination buyout.'}
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmBreakOffer(null)}
                            className="rounded-lg border border-slate-700 bg-[#0A1222] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                          >
                            {lang === 'id' ? 'Batal & Pertahankan Kontrak' : 'Cancel & Keep Deal'}
                          </button>
                          <button
                            type="button"
                            disabled={!calc.canAfford}
                            onClick={() => handleAttemptSignOffer(confirmBreakOffer, true)}
                            className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-red-500 disabled:opacity-40"
                          >
                            {lang === 'id' ? 'Bayar Denda & Ganti Sponsor' : 'Pay Penalty & Switch Sponsor'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="mt-3 space-y-2.5">
                {(career.sponsorOffers ?? [])
                  .filter((o) => slotFilter === 'ALL' || o.slot === slotFilter)
                  .map((offer) => {
                    const slotMeta = SPONSOR_SLOT_META[offer.slot];
                    const currentDeal = enrichedSponsors.find((s) => s.slot === offer.slot);
                    const annualDelta = offer.annualValue - (currentDeal?.annualValue ?? 0);
                    const termination = computeSponsorEarlyTermination(currentDeal, offer, fin.balance);
                    const reasons = lang === 'id' ? offer.selectionReasonsId ?? [] : offer.selectionReasonsEn ?? [];

                    return (
                      <div
                        key={offer.id}
                        className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5"
                      >
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-extrabold text-white"
                                style={{ backgroundColor: offer.brandColor }}
                              >
                                {offer.brandName.slice(0, 2).toUpperCase()}
                              </span>
                              <span className="font-display text-sm font-bold text-white">{offer.brandName}</span>
                              <span className="font-mono text-[10px] text-[#38BDF8]">
                                {lang === 'id' ? slotMeta.shortId : slotMeta.shortEn} · {offer.prestige}
                              </span>
                              {offer.matchScore && (
                                <span className="font-mono text-[10px] font-semibold text-[#10B981] tabular-nums">
                                  · Fit {offer.matchScore}/100
                                </span>
                              )}
                              {offer.isLoyaltyRenewal && (
                                <span className="font-mono text-[10px] font-bold text-amber-300">
                                  · {lang === 'id' ? 'Perpanjangan Loyalitas' : 'Loyalty Renewal'}
                                </span>
                              )}
                            </div>

                            <div className="mt-1 text-[11px] text-slate-400">
                              {lang === 'id' ? offer.sectorId : offer.sectorEn} · {offer.durationYears}{' '}
                              {lang === 'id' ? 'Musim' : 'Seasons'} ·{' '}
                              {lang === 'id' ? offer.objectiveTextId : offer.objectiveTextEn}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums">
                              <span>
                                <span className="text-slate-500">{lang === 'id' ? 'Nilai/Th:' : 'Annual:'} </span>
                                <strong className="text-[#10B981]">{formatIDR(offer.annualValue, lang)}</strong>
                                {annualDelta !== 0 && (
                                  <span className={`ml-1 ${annualDelta > 0 ? 'text-[#10B981]' : 'text-red-400'}`}>
                                    ({annualDelta > 0 ? '+' : ''}
                                    {formatIDR(annualDelta, lang)})
                                  </span>
                                )}
                              </span>
                              <span>
                                <span className="text-slate-500">Signing: </span>
                                <strong className="text-amber-300">+{formatIDR(offer.signingBonus, lang)}</strong>
                              </span>
                              <span>
                                <span className="text-slate-500">Target: </span>
                                <strong className="text-[#38BDF8]">+{formatIDR(offer.targetBonus, lang)}</strong>
                              </span>
                            </div>

                            {/* Brand Selection Rationale */}
                            {reasons.length > 0 && (
                              <div className="mt-2.5 space-y-1 rounded-lg border border-slate-800/80 bg-[#070D1A] px-2.5 py-2 text-[11px] text-slate-300">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                  {lang === 'id' ? 'Alasan Brand Memilih Tim Anda' : 'Why This Brand Selected Your Club'}
                                </div>
                                {reasons.slice(0, 2).map((r, idx) => (
                                  <div key={idx} className="flex items-start gap-1.5 text-slate-300">
                                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                                    <span>{r}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-col items-stretch gap-1.5 sm:items-end">
                            {termination.isLocked ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleAttemptSignOffer(offer, false)}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  {lang === 'id' ? 'Putus Kontrak & Pindah' : 'Break Deal & Switch'}
                                </button>
                                <span className="text-right font-mono text-[10px] text-red-400 tabular-nums">
                                  {lang === 'id' ? 'Denda 65%:' : 'Buyout:'} {formatIDR(termination.buyoutPenalty, lang)}
                                </span>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAttemptSignOffer(offer, false)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] whitespace-nowrap"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                {offer.isLoyaltyRenewal
                                  ? lang === 'id'
                                    ? 'Perpanjang Kontrak'
                                    : 'Renew Partnership'
                                  : lang === 'id'
                                  ? 'Tandatangani Kontrak'
                                  : 'Sign Contract'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                {(career.sponsorOffers ?? []).filter((o) => slotFilter === 'ALL' || o.slot === slotFilter).length === 0 && (
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-6 text-center text-xs text-slate-400">
                    {lang === 'id'
                      ? 'Seluruh tawaran untuk slot ini sudah ditandatangani pada siklus musim berjalan. Tawaran baru akan masuk di pramusim berikutnya atau setelah memilih Tur Pramusim.'
                      : 'Offers for this slot have been signed for the current cycle. Fresh offers arrive next pre-season or after booking a Pre-Season Tour.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SUB-TAB 3: MULTI-PILLAR TV BROADCAST RIGHTS (HAK SIAR TV) */}
        {subTab === 'BROADCAST' && (
          <div className="flex flex-col gap-4">
            {/* Tier Broadcaster Identity Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0E172A] px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]">
                  <Tv className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                    {lang === 'id' ? tvProfile.meta.leagueNameId : tvProfile.meta.leagueNameEn}
                  </div>
                  <div className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? tvProfile.meta.partnersId : tvProfile.meta.partnersEn}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Daya Tarik TV' : 'TV Appeal'}</div>
                  <div className="font-bold text-amber-300">{tvProfile.tvAppealScore}/100</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Peringkat Klasemen' : 'Current Rank'}</div>
                  <div className="font-bold text-white">
                    #{tvProfile.currentRank}/{tvProfile.leagueSize}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Proyeksi Total TV / Musim' : 'Projected TV / Season'}</div>
                  <div className="font-bold text-[#10B981]">
                    {formatIDR(tvProfile.totalProjectedAnnualBroadcast, lang)}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Pillars of TV Broadcast Revenue */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{lang === 'id' ? '1. Kontribusi Rata Liga' : '1. League Equal Share'}</span>
                  <Radio className="h-4 w-4 text-[#38BDF8]" />
                </div>
                <div className="mt-2 font-mono text-lg font-bold text-white tabular-nums">
                  {formatIDR(tvProfile.equalShareMonthly, lang)}
                  <span className="text-xs font-normal text-slate-400">/{lang === 'id' ? 'bln' : 'mo'}</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#10B981] tabular-nums">
                  {formatIDR(tvProfile.equalShareAnnual, lang)} / {lang === 'id' ? 'musim (12x)' : 'season (12x)'}
                </div>
                <p className="mt-2 border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                  {lang === 'id'
                    ? `Cair musim ini: ${formatIDR(tvProfile.seasonStats.equalShareReceived, lang)}. Dibagi merata untuk seluruh klub di divisi ini.`
                    : `Received this season: ${formatIDR(tvProfile.seasonStats.equalShareReceived, lang)}. Distributed equally across all tier clubs.`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{lang === 'id' ? '2. Fee Siaran Langsung TV' : '2. Live TV Facility Fees'}</span>
                  <Tv className="h-4 w-4 text-amber-300" />
                </div>
                <div className="mt-2 font-mono text-lg font-bold text-amber-300 tabular-nums">
                  {formatIDR(tvProfile.projectedLiveTvAnnual, lang)}
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-300 tabular-nums">
                  ~{tvProfile.estimatedLiveMatchesPerSeason} {lang === 'id' ? 'laga' : 'picks'} ×{' '}
                  {formatIDR(tvProfile.estimatedLiveFeePerMatch, lang)}
                </div>
                <p className="mt-2 border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                  {lang === 'id'
                    ? `Realisasi musim ini: ${tvProfile.seasonStats.liveTvMatches} laga tayang (${formatIDR(tvProfile.seasonStats.liveTvRevenue, lang)}). Dipicu laga besar & derby.`
                    : `Season actuals: ${tvProfile.seasonStats.liveTvMatches} live picks (${formatIDR(tvProfile.seasonStats.liveTvRevenue, lang)}). Driven by derbies & big matches.`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{lang === 'id' ? '3. Merit TV Peringkat' : '3. Merit TV Pool'}</span>
                  <Trophy className="h-4 w-4 text-[#10B981]" />
                </div>
                <div className="mt-2 font-mono text-lg font-bold text-[#10B981] tabular-nums">
                  {formatIDR(tvProfile.projectedMeritTvAnnual, lang)}
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-300 tabular-nums">
                  {lang === 'id' ? `Estimasi Posisi #${tvProfile.currentRank}` : `Projected at Rank #${tvProfile.currentRank}`}
                </div>
                <p className="mt-2 border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                  {lang === 'id'
                    ? `Rentang divisi: #1 (${formatIDR(tvProfile.meta.meritPoolTop, lang)}) hingga papan bawah (${formatIDR(tvProfile.meta.meritPoolBottom, lang)}). Cair akhir musim.`
                    : `Tier range: #1 (${formatIDR(tvProfile.meta.meritPoolTop, lang)}) to bottom (${formatIDR(tvProfile.meta.meritPoolBottom, lang)}). Paid at season end.`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {club.confederation === 'EUROPE'
                      ? lang === 'id'
                        ? '4. Hak Siar Kompetisi Eropa'
                        : '4. European TV Share'
                      : lang === 'id'
                      ? '4. Hak Siar Kontinental'
                      : '4. Continental TV Share'}
                  </span>
                  <Globe2 className="h-4 w-4 text-[#38BDF8]" />
                </div>
                <div className="mt-2 font-mono text-lg font-bold text-white tabular-nums">
                  {tvProfile.participatingInAsia
                    ? formatIDR(tvProfile.projectedContinentalTvAnnual, lang)
                    : lang === 'id'
                    ? 'Belum Lolos'
                    : 'Not Qualified'}
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-400">
                  {tvProfile.participatingInAsia
                    ? club.confederation === 'EUROPE'
                      ? lang === 'id'
                        ? 'Aktif di UCL / UEL / CWC'
                        : 'Active in UCL / UEL / CWC'
                      : lang === 'id'
                      ? 'Aktif di ACL Elite / Two / CWC'
                      : 'Active in ACL Elite / Two / CWC'
                    : lang === 'id'
                    ? `Finis Papan Atas ${tvProfile.meta.leagueNameId}`
                    : `Finish Top of ${tvProfile.meta.leagueNameEn}`}
                </div>
                <p className="mt-2 border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                  {club.confederation === 'EUROPE'
                    ? lang === 'id'
                      ? 'Distribusi hak siar kontinental UEFA & Club World Cup bagi klub yang berlaga di kancah Eropa.'
                      : 'Continental UEFA & Club World Cup broadcast distribution awarded to qualifying European clubs.'
                    : lang === 'id'
                    ? 'Distribusi hak siar kontinental AFC & Club World Cup bagi klub yang berlaga di kompetisi antarklub Asia.'
                    : 'Continental AFC & Club World Cup broadcast distribution awarded to qualifying Asian clubs.'}
                </p>
              </div>
            </div>

            {/* Broadcast Ledger History */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Riwayat Pencairan Hak Siar TV' : 'Recent Broadcast Payouts'}
                </h3>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {broadcastLedger.length} {lang === 'id' ? 'transaksi terbaru' : 'recent entries'}
                </span>
              </div>
              {broadcastLedger.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-5 text-center text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Belum ada transaksi hak siar yang tercatat. Distribusi rata liga cair setiap awal bulan dan Fee Live TV cair usai laga yang disiarkan langsung.'
                    : 'No broadcast payouts logged yet. League Equal Share arrives monthly and Live TV Facility Fees settle after televised fixtures.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0A1222]">
                  {broadcastLedger.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-200">
                          {lang === 'id' ? entry.descriptionId : entry.descriptionEn}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 tabular-nums">{entry.date}</div>
                      </div>
                      <span className="shrink-0 font-mono font-bold text-[#10B981] tabular-nums">
                        +{formatIDR(entry.amount, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUB-TAB 4: INFRASTRUCTURE UPGRADES */}
        {subTab === 'INFRA' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-7 lg:p-4">
              <h3 className="mb-3 flex shrink-0 items-center gap-2 font-display text-sm font-semibold text-white">
                <Building2 className="h-4 w-4 text-[#38BDF8]" />
                {lang === 'id' ? 'Investasi Infrastruktur Klub' : 'Club Infrastructure Investments'}
              </h3>

              <div className="space-y-3">
                {[
                  {
                    key: 'training' as const,
                    title: lang === 'id' ? 'Pusat Latihan Tim Utama' : 'First-Team Training Ground',
                    level: `Lv ${fin.trainingFacilityLevel}/20`,
                    desc: lang === 'id' ? 'Mempercepat pertumbuhan CA & Potensi Dinamis pemain' : 'Accelerates CA & Dynamic PA growth',
                    cost: trainCost,
                    disabled: fin.trainingFacilityLevel >= 20 || fin.balance < trainCost,
                  },
                  {
                    key: 'academy' as const,
                    title: lang === 'id' ? 'Akademi Muda U-19' : 'U-19 Youth Academy',
                    level: `Lv ${fin.academyLevel}/20`,
                    desc: lang === 'id' ? 'Meningkatkan plafon PA wonderkid lokal tiap musim' : 'Raises annual youth intake PA ceiling',
                    cost: acadCost,
                    disabled: fin.academyLevel >= 20 || fin.balance < acadCost,
                  },
                  {
                    key: 'stadium' as const,
                    title: lang === 'id' ? 'Ekspansi Stadion (+2.500 Kursi)' : 'Stadium Expansion (+2,500 Seats)',
                    level: `${fin.stadiumCapacity.toLocaleString()}`,
                    desc:
                      lang === 'id'
                        ? 'Meningkatkan kapasitas penonton, daya tarik TV & nilai sponsor stadion'
                        : 'Increases gate capacity, TV appeal & stadium sponsorship value',
                    cost: stadCost,
                    disabled: fin.stadiumCapacity >= 85000 || fin.balance < stadCost,
                  },
                ].map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0A1222] p-3.5"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-100">
                        {item.title} <span className="ml-1.5 font-mono text-[#38BDF8]">{item.level}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{item.desc}</div>
                    </div>
                    <button
                      disabled={item.disabled}
                      onClick={() => onUpgradeFacility(item.key, item.cost)}
                      className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#152238] px-3 py-2 font-mono text-xs font-semibold text-[#10B981] transition-colors hover:bg-[#1E314F] disabled:opacity-40"
                    >
                      <ArrowUpCircle className="h-3.5 w-3.5" />
                      {formatIDR(item.cost, lang)}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-5 lg:p-4">
              <h3 className="mb-3 flex shrink-0 items-center gap-2 font-display text-sm font-semibold text-white">
                <Handshake className="h-4 w-4 text-[#10B981]" />
                {lang === 'id' ? 'Ringkasan Kontrak Sponsor' : 'Active Sponsor Summary'}
              </h3>
              <div className="space-y-2 text-xs">
                {enrichedSponsors.map((sp) => (
                  <div
                    key={sp.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0A1222] px-3.5 py-3"
                  >
                    <div>
                      <div className="font-semibold text-slate-200">{sp.brandName}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {sp.type} · {sp.yearsRemaining} {lang === 'id' ? 'musim tersisa' : 'season(s) left'}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#10B981] tabular-nums">
                      {formatIDR(sp.annualValue, lang)}/th
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SUB-TAB 5: FULL-HEIGHT FINANCIAL LEDGER WITH CATEGORY FILTER */}
        {subTab === 'LEDGER' && (
          <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0A1222] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#070D1A] p-1">
                {(
                  [
                    { key: 'ALL', id: 'Semua', en: 'All' },
                    { key: 'INCOME', id: 'Pemasukan', en: 'Income' },
                    { key: 'EXPENSE', id: 'Pengeluaran', en: 'Expenses' },
                    { key: 'BROADCAST', id: 'Hak Siar TV', en: 'TV Rights' },
                    { key: 'SPONSOR', id: 'Sponsor', en: 'Sponsors' },
                    { key: 'MATCHDAY', id: 'Hari Laga', en: 'Matchday' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setLedgerFilter(f.key)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                      ledgerFilter === f.key ? 'bg-[#152238] text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lang === 'id' ? f.id : f.en}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {filteredLedger.length} / {fin.ledger.length} {lang === 'id' ? 'baris' : 'entries'}
              </span>
            </div>

            <div className="w-full overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[580px] text-xs">
                <thead className="sticky top-0 z-20 bg-[#0A1120]">
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="sticky left-0 z-20 bg-[#0A1120] px-3 py-2.5 text-left font-medium sm:px-4">{lang === 'id' ? 'Tanggal' : 'Date'}</th>
                    <th className="px-3 py-2.5 text-left font-medium">{lang === 'id' ? 'Kategori' : 'Category'}</th>
                    <th className="px-3 py-2.5 text-left font-medium">{lang === 'id' ? 'Keterangan' : 'Description'}</th>
                    <th className="px-3 py-2.5 text-right font-medium sm:px-4">{lang === 'id' ? 'Nominal' : 'Amount'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredLedger.map((entry) => (
                    <tr key={entry.id} className="h-[38px]">
                      <td className="sticky left-0 z-10 bg-[#0E172A] px-3 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap sm:px-4">
                        {entry.date}
                      </td>
                      <td className="px-3 font-medium text-slate-300 whitespace-nowrap">
                        {getLedgerCategoryLabel(entry.category, lang)}
                      </td>
                      <td className="px-3 text-slate-400">
                        {lang === 'id' ? entry.descriptionId : entry.descriptionEn}
                      </td>
                      <td
                        className={`px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          entry.amount >= 0 ? 'text-[#10B981]' : 'text-red-400'
                        }`}
                      >
                        {entry.amount >= 0 ? '+' : ''}
                        {formatIDR(entry.amount, lang)}
                      </td>
                    </tr>
                  ))}
                  {filteredLedger.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                        {lang === 'id' ? 'Tidak ada transaksi pada kategori ini.' : 'No transactions in this category.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </SubTabPanel>
    </div>
  );
};
