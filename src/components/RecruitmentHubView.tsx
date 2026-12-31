import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Star,
  Flame,
  Inbox,
  Check,
  X,
  ArrowLeftRight,
  Clock,
  Scale,
  Send,
  Crosshair,
  Globe2,
  Plus,
  Pause,
  Play,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Handshake,
  FileSignature,
  ShoppingBag,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  AgentInquiryReport,
  CareerState,
  Language,
  LeagueTier,
  Player,
  PositionCategory,
  RecruitmentFocus,
  ScoutingPackageTier,
  ScoutRegionKey,
  ShortlistPriority,
  WorldLeagueId,
} from '../types/game';
import { getPositionCategory } from '../data/formations';
import { ALL_WORLD_LEAGUES } from '../data/globalLeagues';
import { formatIDR } from '../i18n/translations';
import { getPlayerScoutView } from '../engine/fmEngine';
import {
  buildInitialRegionalKnowledge,
  evaluateRecruitmentFocus,
  SCOUT_REGIONS_META,
  SCOUTING_PACKAGES,
} from '../engine/clubSystemsEngine';
import {
  analyzeClubSquadNeeds,
  analyzeRecruitmentSquadGaps,
  buildSquadRecruitmentAdvisory,
  evaluateDofIncomingBidValuation,
  evaluatePlayerWillingness,
  getClubForeignQuota,
  getShortlistMarketAlerts,
  isBosmanSixMonthEligible,
  isPlayerForeignForClub,
} from '../engine/transferEngine';
import {
  ContractRenewalProposal,
  ContractRenewalResult,
  OfferToClubsResult,
} from '../engine/playerProfileEngine';
import {
  getExpiringContractPlayers,
  getUnifiedLoanTrackerEntries,
  getWonderkidTier,
} from '../engine/recruitmentOverhaulEngine';
import { ClubBadge } from './ClubBadge';
import { SubTabPanel } from './FMWidgets';
import { ScoutReportCard } from './recruitment/ScoutReportCard';
import { LoanTrackerPanel } from './recruitment/LoanTrackerPanel';
import { BatchRenewalDrawer } from './recruitment/BatchRenewalDrawer';
import { useFocusTarget } from '../hooks/useFocusTarget';

export type RecruitmentHubTab = 'MARKET' | 'SCOUT' | 'NEGOTIATIONS' | 'LOAN';

type MarketSegment = 'ALL_CLUBS' | 'FREE_AGENTS' | 'BOSMAN' | 'WONDERKID';
type MarketSortKey = 'VALUE' | 'CA' | 'AGE' | 'CONTRACT';

export interface RecruitmentHubViewProps {
  career: CareerState;
  lang: Language;
  initialTab?: RecruitmentHubTab;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onStartNegotiation: (player: Player, preferredDealType?: 'PERMANENT' | 'LOAN') => void;
  onToggleShortlist: (playerId: string) => void;
  onToggleTransferList?: (playerId: string) => void;
  onToggleLoanList?: (playerId: string) => void;
  onScoutPlayer?: (playerId: string, instant?: boolean, focusType?: 'GENERAL' | 'POTENTIAL') => void;
  onRecordAgentInquiry?: (report: AgentInquiryReport) => void;
  onCreateFocus: (focus: Omit<RecruitmentFocus, 'id' | 'createdDate' | 'matchedPlayerIds'>) => void;
  onToggleFocusActive: (focusId: string) => void;
  onDeleteFocus: (focusId: string) => void;
  onChangeScoutingPackage: (tier: ScoutingPackageTier) => void;
  onAssignRegionalScout: (regionKey: ScoutRegionKey) => void;
  onSetShortlistPriority: (playerId: string, priority: ShortlistPriority) => void;
  onRespondIncomingOffer?: (offerId: string, action: 'ACCEPT' | 'COUNTER' | 'REJECT') => void;
  onOfferToClubs?: (
    playerId: string,
    askingPrice: number,
    dealType: 'PERMANENT' | 'LOAN',
  ) => OfferToClubsResult;
  onDeadlineDayStep?: (stepHours?: 1 | 2) => void;
  onAcceptDeadlineOffer?: (offerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onDismissDeadlineOffer?: (offerId: string) => void;
  onActivateLoanBuyOption?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onRecallLoanPlayer?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onExtendLoanPlayer?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onSendPlayerOutOnLoan?: (
    playerId: string,
    destClubId: string,
    wageSplitPct: number,
    optionBuyFee: number,
  ) => { ok: boolean; messageId: string; messageEn: string };
  onSignBosman?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onTriggerReleaseClause?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onRenewContract?: (playerId: string, offer: ContractRenewalProposal) => ContractRenewalResult;
  compareIds?: string[];
  onToggleCompare?: (playerId: string) => void;
  onOpenCompareModal?: () => void;
  onClearCompare?: () => void;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
}

export const RecruitmentHubView: React.FC<RecruitmentHubViewProps> = ({
  career,
  lang,
  initialTab = 'MARKET',
  onInspectPlayer,
  onStartNegotiation,
  onToggleShortlist,
  onScoutPlayer,
  onCreateFocus,
  onToggleFocusActive,
  onDeleteFocus,
  onChangeScoutingPackage,
  onAssignRegionalScout,
  onSetShortlistPriority,
  onRespondIncomingOffer,
  onOfferToClubs,
  onDeadlineDayStep,
  onAcceptDeadlineOffer,
  onDismissDeadlineOffer,
  onActivateLoanBuyOption,
  onRecallLoanPlayer,
  onExtendLoanPlayer,
  onSendPlayerOutOnLoan,
  onSignBosman,
  onRenewContract,
  compareIds = [],
  onToggleCompare,
  onOpenCompareModal,
  onClearCompare,
  focusTarget,
  onClearFocusTarget,
}) => {
  const isId = lang === 'id';
  const userClub = career.clubs[career.userClubId];

  const [hubTab, setHubTab] = useState<RecruitmentHubTab>(() => {
    if (focusTarget === 'incoming-offers-section' || focusTarget === 'deadline-day-section') {
      return 'NEGOTIATIONS';
    }
    if (focusTarget === 'scouting-focuses-section') return 'SCOUT';
    return initialTab;
  });

  useEffect(() => {
    if (focusTarget === 'incoming-offers-section' || focusTarget === 'deadline-day-section') {
      setHubTab('NEGOTIATIONS');
    } else if (focusTarget === 'scouting-focuses-section') {
      setHubTab('SCOUT');
    } else {
      setHubTab(initialTab);
    }
  }, [initialTab, focusTarget]);

  const { getFocusHighlightClass } = useFocusTarget(focusTarget, onClearFocusTarget);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [batchModalOpen, setBatchModalOpen] = useState(false);

  // Market filters
  const [marketSegment, setMarketSegment] = useState<MarketSegment>('ALL_CLUBS');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [leagueFilter, setLeagueFilter] = useState<'ALL' | WorldLeagueId | LeagueTier>('ALL');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionCategory>('ALL');
  const [maxAge, setMaxAge] = useState<number>(36);
  const [onlyListed, setOnlyListed] = useState(false);
  const [onlyRealistic, setOnlyRealistic] = useState(false);
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [onlyExpiring1Y, setOnlyExpiring1Y] = useState(false);
  const [onlyU21, setOnlyU21] = useState(false);
  const [sortBy, setSortBy] = useState<MarketSortKey>('VALUE');
  const [visibleLimit, setVisibleLimit] = useState(32);

  useEffect(() => {
    setVisibleLimit(32);
  }, [
    marketSegment,
    deferredSearch,
    leagueFilter,
    posFilter,
    maxAge,
    onlyListed,
    onlyRealistic,
    onlyAffordable,
    onlyExpiring1Y,
    onlyU21,
    sortBy,
  ]);

  // Scout sub-view
  const [scoutSubTab, setScoutSubTab] = useState<'REPORTS' | 'SHORTLIST' | 'FOCUSES' | 'NETWORK'>(
    () => (focusTarget === 'scouting-focuses-section' ? 'FOCUSES' : 'REPORTS'),
  );
  const [shortlistFilter, setShortlistFilter] = useState<'ALL' | ShortlistPriority | 'ALERT'>('ALL');
  const [createFocusOpen, setCreateFocusOpen] = useState(false);
  const [newFocusName, setNewFocusName] = useState('');
  const [newFocusRegion, setNewFocusRegion] = useState<RecruitmentFocus['region']>('ALL');
  const [newFocusPos, setNewFocusPos] = useState<'ALL' | PositionCategory>('ALL');
  const [newFocusMinAge, setNewFocusMinAge] = useState(17);
  const [newFocusMaxAge, setNewFocusMaxAge] = useState(25);
  const [newFocusMinPa, setNewFocusMinPa] = useState(72);

  // Negotiations: Offer to clubs
  const [offerOutPlayerId, setOfferOutPlayerId] = useState('');
  const [offerOutPct, setOfferOutPct] = useState(100);

  // Loan sub-view
  const [loanSubTab, setLoanSubTab] = useState<'TRACKER' | 'LOAN_IN' | 'LOAN_OUT'>('TRACKER');
  const [loanOutPlayerId, setLoanOutPlayerId] = useState('');
  const [loanOutDestClubId, setLoanOutDestClubId] = useState('');
  const [loanOutWageSplit, setLoanOutWageSplit] = useState(60);
  const [loanOutBuyOpt, setLoanOutBuyOpt] = useState(0);

  // Derived squad & economy metrics
  const {
    ownSeniorSquad,
    wageRoom,
    foreignCount,
    maxForeign,
    clubAvgCa,
    userNeeds,
    squadGaps,
  } = useMemo(() => {
    const squad = Object.values(career.players).filter(
      (p) => p.clubId === userClub.id && !p.isAcademy && !p.isTrialist,
    );
    const totalWages = squad.reduce((s, p) => s + p.wageWeekly, 0);
    const quota = getClubForeignQuota(userClub);
    const fCount = squad.filter((p) => isPlayerForeignForClub(p, userClub)).length;
    const avg = squad.length > 0 ? squad.reduce((s, p) => s + p.ca, 0) / squad.length : 65;
    const needs = analyzeClubSquadNeeds(userClub, career.players);
    const gaps = analyzeRecruitmentSquadGaps(career, squad, avg);
    return {
      ownSeniorSquad: squad,
      wageRoom: userClub.finances.wageBudgetWeekly - totalWages,
      foreignCount: fCount,
      maxForeign: quota.maxForeign,
      clubAvgCa: avg,
      userNeeds: needs,
      squadGaps: gaps,
    };
  }, [career, userClub]);

  const expiringEntries = useMemo(
    () => getExpiringContractPlayers(career, userClub.id),
    [career, userClub.id],
  );
  const bosmanRiskCount = expiringEntries.filter((e) => e.urgency === 'BOSMAN_RISK').length;

  const incomingOffers = useMemo(
    () => (career.incomingOffers ?? []).filter((o) => o.status === 'PENDING' || o.status === 'COUNTERED'),
    [career.incomingOffers],
  );

  const activeLoansCount = useMemo(
    () => getUnifiedLoanTrackerEntries(career, userClub.id).length,
    [career, userClub.id],
  );

  const shortlistAlerts = useMemo(() => getShortlistMarketAlerts(career), [career]);
  const shortlistIds = career.shortlistIds ?? [];
  const shortlistSet = useMemo(() => new Set(shortlistIds), [shortlistIds]);

  const advisory = useMemo(() => {
    if (hubTab !== 'SCOUT' && hubTab !== 'LOAN') {
      return { freeTargets: [], loanInTargets: [], offSchemePlayers: [] };
    }
    return buildSquadRecruitmentAdvisory(career, userNeeds, ownSeniorSquad, squadGaps);
  }, [career, hubTab, userNeeds, ownSeniorSquad, squadGaps]);

  // Tab 1: Market pool
  const marketRows = useMemo(() => {
    if (hubTab !== 'MARKET') return [];
    const q = deferredSearch.trim().toLowerCase();
    const list: Player[] = [];
    for (const p of Object.values(career.players)) {
      if (p.clubId === userClub.id || p.isTrialist) continue;
      if (marketSegment === 'FREE_AGENTS' && p.clubId !== null) continue;
      if (marketSegment === 'ALL_CLUBS' && p.clubId === null) continue;
      if (marketSegment === 'BOSMAN' && !isBosmanSixMonthEligible(p, career)) continue;
      if (marketSegment === 'WONDERKID' && (p.age > 21 || p.dynamicPa < Math.max(76, clubAvgCa + 5))) {
        continue;
      }
      if (posFilter !== 'ALL' && getPositionCategory(p.position) !== posFilter) continue;
      if (p.age > maxAge) continue;
      if (onlyListed && !p.transferListed && !p.loanListed) continue;
      if (onlyAffordable && p.clubId && p.marketValue > Math.max(0, userClub.finances.transferBudget)) {
        continue;
      }
      if (onlyExpiring1Y && (p.contractYears ?? 0) > 1) continue;
      if (onlyU21 && p.age > 21) continue;
      if (leagueFilter !== 'ALL') {
        const club = p.clubId ? career.clubs[p.clubId] : null;
        if (!club) continue;
        if (club.worldLeagueId !== leagueFilter && club.tier !== leagueFilter) continue;
      }
      if (q) {
        const clubName = p.clubId ? career.clubs[p.clubId]?.name.toLowerCase() ?? '' : 'free agent';
        if (!p.name.toLowerCase().includes(q) && !clubName.includes(q)) continue;
      }
      if (onlyRealistic) {
        const w = evaluatePlayerWillingness(p, userClub, career, 'PERMANENT');
        if (w.level === 'REJECTED' || w.level === 'UNLIKELY') continue;
      }
      list.push(p);
    }

    list.sort((a, b) => {
      if (sortBy === 'CA') return b.ca - a.ca;
      if (sortBy === 'AGE') return a.age - b.age || b.dynamicPa - a.dynamicPa;
      if (sortBy === 'CONTRACT') return a.contractYears - b.contractYears || b.ca - a.ca;
      return b.marketValue - a.marketValue || b.ca - a.ca;
    });
    return list;
  }, [
    hubTab,
    career,
    userClub,
    marketSegment,
    posFilter,
    maxAge,
    onlyListed,
    onlyRealistic,
    onlyAffordable,
    onlyExpiring1Y,
    onlyU21,
    leagueFilter,
    deferredSearch,
    sortBy,
    clubAvgCa,
  ]);

  // Tab 2: Scout recommendations (curated compact cards)
  const scoutRecommendations = useMemo(() => {
    if (hubTab !== 'SCOUT' || scoutSubTab !== 'REPORTS') return [];
    const seen = new Set<string>();
    const pool: Player[] = [];
    // Prioritize shortlisted, focus matches, free targets, and top CA players near club level
    for (const pid of shortlistIds) {
      const p = career.players[pid];
      if (p && p.clubId !== userClub.id && !seen.has(p.id)) {
        seen.add(p.id);
        pool.push(p);
      }
    }
    for (const f of career.recruitmentFocuses ?? []) {
      for (const pid of f.matchedPlayerIds ?? []) {
        const p = career.players[pid];
        if (p && p.clubId !== userClub.id && !seen.has(p.id)) {
          seen.add(p.id);
          pool.push(p);
          if (pool.length >= 24) break;
        }
      }
    }
    for (const item of advisory.freeTargets) {
      if (!seen.has(item.player.id) && item.player.clubId !== userClub.id) {
        seen.add(item.player.id);
        pool.push(item.player);
        if (pool.length >= 28) break;
      }
    }
    if (pool.length < 18) {
      const extras = Object.values(career.players)
        .filter(
          (p) =>
            p.clubId !== userClub.id &&
            !p.isTrialist &&
            !seen.has(p.id) &&
            p.ca >= clubAvgCa - 5 &&
            p.ca <= clubAvgCa + 12,
        )
        .sort((a, b) => b.dynamicPa - a.dynamicPa || b.ca - a.ca)
        .slice(0, 18 - pool.length);
      pool.push(...extras);
    }
    return pool.slice(0, 18);
  }, [hubTab, scoutSubTab, shortlistIds, career, userClub.id, advisory.freeTargets, clubAvgCa]);

  const shortlistPlayers = useMemo(() => {
    const alertMap = new Map(shortlistAlerts.map((a) => [a.playerId, a]));
    return shortlistIds
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p && p.clubId !== userClub.id))
      .filter((p) => {
        if (shortlistFilter === 'ALL') return true;
        if (shortlistFilter === 'ALERT') return alertMap.has(p.id);
        return (career.shortlistMeta?.[p.id]?.priority ?? 'Watch') === shortlistFilter;
      });
  }, [shortlistIds, career, userClub.id, shortlistAlerts, shortlistFilter]);

  const loanOutEligiblePlayers = useMemo(
    () =>
      Object.values(career.players)
        .filter((p) => p.clubId === userClub.id && !p.isTrialist && !p.isLoanedOut)
        .sort((a, b) => a.age - b.age || b.dynamicPa - a.dynamicPa),
    [career.players, userClub.id],
  );

  const loanDestClubs = useMemo(
    () =>
      Object.values(career.clubs)
        .filter((c) => c.id !== userClub.id)
        .sort((a, b) => Math.abs(a.reputation - (userClub.reputation - 10)) - Math.abs(b.reputation - (userClub.reputation - 10)))
        .slice(0, 60),
    [career.clubs, userClub.id, userClub.reputation],
  );

  const regionalKnowledge = career.regionalKnowledge ?? buildInitialRegionalKnowledge(userClub);
  const focuses = career.recruitmentFocuses ?? [];

  const handleCreateNewFocus = () => {
    const title = newFocusName.trim() || `${newFocusPos === 'ALL' ? 'Global' : newFocusPos} ${newFocusMinAge}-${newFocusMaxAge}`;
    onCreateFocus({
      name: title,
      region: newFocusRegion,
      posCategory: newFocusPos,
      minAge: newFocusMinAge,
      maxAge: newFocusMaxAge,
      minPotential: newFocusMinPa,
      maxBudget: Math.max(500_000_000, userClub.finances.transferBudget),
      priority: 'Top',
      active: true,
    });
    setNewFocusName('');
    setCreateFocusOpen(false);
    setFeedback({
      ok: true,
      text: isId ? `Penugasan scout "${title}" dibuat.` : `Scout focus "${title}" created.`,
    });
  };

  return (
    <div className="space-y-4">
      {/* Compact Command Header */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1222] p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-display text-lg font-extrabold uppercase tracking-wide text-white sm:text-xl">
              {isId ? 'Rekrutmen & Transfer' : 'Recruitment & Transfers'}
            </h1>
            <p className="text-xs text-slate-400">
              {career.transferWindowOpen
                ? isId
                  ? 'Bursa transfer aktif — ajukan tawaran transfer, kontrak, atau pinjaman.'
                  : 'Transfer window open — negotiate deals, contracts, and loans.'
                : isId
                ? 'Bursa tutup — fokus scouting, agen bebas, atau pra-kontrak Bosman.'
                : 'Window closed — focus on scouting, free agents, or Bosman deals.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {isId ? 'Budget Transfer' : 'Transfer Budget'}
              </div>
              <div className="font-mono text-xs font-extrabold text-emerald-300 tabular-nums sm:text-sm">
                {formatIDR(userClub.finances.transferBudget, lang)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {isId ? 'Ruang Gaji/mgg' : 'Wage Headroom'}
              </div>
              <div
                className={`font-mono text-xs font-extrabold tabular-nums sm:text-sm ${
                  wageRoom >= 0 ? 'text-sky-300' : 'text-rose-400'
                }`}
              >
                {formatIDR(wageRoom, lang)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {isId ? 'Kuota Asing' : 'Foreign Quota'}
              </div>
              <div className="font-mono text-xs font-extrabold text-white tabular-nums sm:text-sm">
                {foreignCount} / {maxForeign}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (expiringEntries.length > 0 && onRenewContract) {
                  setBatchModalOpen(true);
                } else {
                  setHubTab('NEGOTIATIONS');
                }
              }}
              className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                bosmanRiskCount > 0
                  ? 'border-rose-500/45 bg-rose-500/12 hover:bg-rose-500/20'
                  : 'border-slate-800 bg-[#0E172A] hover:border-slate-600'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {isId ? 'Kontrak ≤1 Thn' : 'Expiring ≤1y'}
              </div>
              <div
                className={`font-mono text-xs font-extrabold tabular-nums sm:text-sm ${
                  bosmanRiskCount > 0
                    ? 'text-rose-300'
                    : expiringEntries.length > 0
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }`}
              >
                {expiringEntries.length}{' '}
                {bosmanRiskCount > 0 && (
                  <span className="text-[10px] font-bold">({bosmanRiskCount} Bosman)</span>
                )}
              </div>
            </button>
          </div>
        </div>

        {/* 4 Clean Non-Overlapping Primary Tabs */}
        <div className="mt-3.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {(
            [
              {
                id: 'MARKET' as const,
                label: isId ? 'Pasar' : 'Market',
                desc: isId ? 'Cari & Agen Bebas' : 'Search & Free',
                icon: ShoppingBag,
                badge: squadGaps.filter((g) => g.severity === 'CRITICAL').length || undefined,
              },
              {
                id: 'SCOUT' as const,
                label: 'Scout',
                desc: isId ? 'Laporan & Pantauan' : 'Reports & List',
                icon: Crosshair,
                badge: shortlistAlerts.length || undefined,
              },
              {
                id: 'NEGOTIATIONS' as const,
                label: isId ? 'Negosiasi' : 'Negotiations',
                desc: isId ? 'Tawaran & Kontrak' : 'Bids & Renewals',
                icon: Handshake,
                badge: incomingOffers.length + (career.deadlineDayActive ? 1 : 0) || undefined,
              },
              {
                id: 'LOAN' as const,
                label: 'Loan',
                desc: isId ? 'Masuk & Pelacak' : 'In & Tracker',
                icon: ArrowLeftRight,
                badge: activeLoansCount || undefined,
              },
            ]
          ).map(({ id, label, desc, icon: Icon, badge }) => {
            const active = hubTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setHubTab(id)}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                  active
                    ? 'border-sky-500/60 bg-sky-500/15 text-white shadow-sm shadow-sky-900/40'
                    : 'border-slate-800 bg-[#0E172A] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-500'}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-extrabold uppercase tracking-wide">
                      {label}
                    </span>
                    {badge !== undefined && badge > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-mono text-[9.5px] font-bold leading-none ${
                          active ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-200'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[10px] text-slate-400">{desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Compare Floating Bar */}
        {compareIds.length > 0 && onOpenCompareModal && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-500/35 bg-violet-500/10 px-3 py-2 text-xs">
            <span className="font-semibold text-violet-200">
              {compareIds.length} {isId ? 'pemain dipilih untuk dibanding' : 'players selected to compare'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenCompareModal}
                className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-violet-500"
              >
                <Scale className="h-3.5 w-3.5" />
                {isId ? 'Bandingkan Sekarang' : 'Compare Now'}
              </button>
              {onClearCompare && (
                <button
                  type="button"
                  onClick={onClearCompare}
                  className="text-[11px] font-semibold text-slate-400 hover:text-white"
                >
                  {isId ? 'Bersihkan' : 'Clear'}
                </button>
              )}
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`mt-3 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
              feedback.ok
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button type="button" onClick={() => setFeedback(null)} className="text-slate-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <SubTabPanel panelKey={hubTab}>
        {/* ================================================================ */}
        {/* TAB 1: MARKET (Transfer, Free Agents, Bosman, Wonderkid)          */}
        {/* ================================================================ */}
        {hubTab === 'MARKET' && (
          <div className="space-y-3">
            {/* Compact Squad Gaps Quick-Filter Banner */}
            {squadGaps.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-300">
                    {isId ? 'Celah Skuad Prioritas (Klik untuk Saring)' : 'Priority Squad Gaps (Click to Filter)'}
                  </span>
                  {posFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setPosFilter('ALL')}
                      className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                    >
                      {isId ? 'Reset Posisi' : 'Reset Position'}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {squadGaps.slice(0, 4).map((gap) => (
                    <button
                      key={gap.id}
                      type="button"
                      onClick={() => setPosFilter(gap.posCategory)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        gap.severity === 'CRITICAL'
                          ? 'border-rose-500/40 bg-rose-500/12 text-rose-200 hover:bg-rose-500/20'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/18'
                      }`}
                    >
                      <span className="font-mono font-extrabold">{gap.position}</span>
                      <span>{isId ? gap.titleId : gap.titleEn}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Segments & Filters */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['ALL_CLUBS', isId ? 'Semua Klub' : 'All Clubs'],
                    ['FREE_AGENTS', isId ? 'Agen Bebas' : 'Free Agents'],
                    ['BOSMAN', isId ? 'Habis Kontrak (Bosman)' : 'Bosman (<6m)'],
                    ['WONDERKID', 'Wonderkid'],
                  ] as Array<[MarketSegment, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMarketSegment(key)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                      marketSegment === key
                        ? 'border-emerald-500/50 bg-emerald-500/18 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <div className="relative lg:col-span-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={isId ? 'Cari nama pemain atau klub...' : 'Search player or club...'}
                    className="w-full rounded-lg border border-slate-700 bg-[#0A1222] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <select
                  value={leagueFilter}
                  onChange={(e) => setLeagueFilter(e.target.value as 'ALL' | WorldLeagueId | LeagueTier)}
                  className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                >
                  <option value="ALL">{isId ? 'Semua Liga (28)' : 'All Leagues (28)'}</option>
                  {ALL_WORLD_LEAGUES.map((lg) => (
                    <option key={lg.id} value={lg.id}>
                      {lg.name}
                    </option>
                  ))}
                </select>

                <select
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value as 'ALL' | PositionCategory)}
                  className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                >
                  <option value="ALL">{isId ? 'Semua Posisi' : 'All Positions'}</option>
                  <option value="GK">GK</option>
                  <option value="DEF">DEF</option>
                  <option value="MID">MID</option>
                  <option value="FWD">FWD</option>
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as MarketSortKey)}
                  className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                >
                  <option value="VALUE">{isId ? 'Urut: Nilai Pasar' : 'Sort: Market Value'}</option>
                  <option value="CA">{isId ? 'Urut: Kemampuan (CA)' : 'Sort: Ability (CA)'}</option>
                  <option value="AGE">{isId ? 'Urut: Termuda' : 'Sort: Youngest'}</option>
                  <option value="CONTRACT">{isId ? 'Urut: Kontrak Terpendek' : 'Sort: Shortest Contract'}</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={onlyListed}
                    onChange={(e) => setOnlyListed(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900"
                  />
                  {isId ? 'Hanya Daftar Jual/Pinjam' : 'Listed Only'}
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={onlyRealistic}
                    onChange={(e) => setOnlyRealistic(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900"
                  />
                  {isId ? 'Hanya Target Realistis' : 'Realistic Targets'}
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span>{isId ? 'Usia Maks:' : 'Max Age:'}</span>
                  <input
                    type="number"
                    min={16}
                    max={42}
                    value={maxAge}
                    onChange={(e) => setMaxAge(Math.max(16, Math.min(42, Number(e.target.value) || 36)))}
                    className="w-14 rounded border border-slate-700 bg-[#0A1222] px-1.5 py-0.5 font-mono text-xs text-white"
                  />
                </label>
                <span className="ml-auto font-mono text-[10.5px] text-slate-400 tabular-nums">
                  {marketRows.length} {isId ? 'pemain' : 'players'}
                </span>
              </div>

              {/* Mobile-First One-Tap Quick Filter Chips */}
              <div className="flex snap-x snap-mandatory items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setOnlyAffordable((v) => !v)}
                  className={`min-h-[34px] shrink-0 snap-start rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    onlyAffordable
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-700 bg-[#0A1222] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {isId ? 'Sesuai Budget' : 'Affordable'}
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyExpiring1Y((v) => !v)}
                  className={`min-h-[34px] shrink-0 snap-start rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    onlyExpiring1Y
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                      : 'border-slate-700 bg-[#0A1222] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {isId ? 'Kontrak ≤ 1 Thn' : 'Contract ≤ 1Y'}
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyU21((v) => !v)}
                  className={`min-h-[34px] shrink-0 snap-start rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    onlyU21
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                      : 'border-slate-700 bg-[#0A1222] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {isId ? 'Prospek U-21' : 'U-21 Talent'}
                </button>
                {(onlyAffordable || onlyExpiring1Y || onlyU21 || onlyListed || onlyRealistic) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyAffordable(false);
                      setOnlyExpiring1Y(false);
                      setOnlyU21(false);
                      setOnlyListed(false);
                      setOnlyRealistic(false);
                    }}
                    className="min-h-[34px] shrink-0 snap-start rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 text-[11px] font-medium text-slate-400 hover:text-white whitespace-nowrap"
                  >
                    {isId ? 'Reset Filter' : 'Reset'}
                  </button>
                )}
              </div>
            </div>

            {/* Results Table (Desktop) / Cards (Mobile) */}
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
              <div className="hidden overflow-x-auto overscroll-x-contain md:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-[#0A1222] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="sticky left-0 z-10 bg-[#0A1222] px-3 py-2.5">{isId ? 'Pemain' : 'Player'}</th>
                      <th className="px-2.5 py-2.5">{isId ? 'Klub' : 'Club'}</th>
                      <th className="px-2 py-2.5 text-center">Pos</th>
                      <th className="px-2 py-2.5 text-center">{isId ? 'Usia' : 'Age'}</th>
                      <th className="px-2 py-2.5 text-center">CA / PA</th>
                      <th className="px-2.5 py-2.5 text-right">{isId ? 'Nilai' : 'Value'}</th>
                      <th className="px-2 py-2.5 text-center">{isId ? 'Kontrak' : 'Contract'}</th>
                      <th className="px-3 py-2.5 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {marketRows.slice(0, visibleLimit).map((p) => {
                      const club = p.clubId ? career.clubs[p.clubId] : null;
                      const scout = getPlayerScoutView(p, career);
                      const wk = getWonderkidTier(p);
                      const isShort = shortlistSet.has(p.id);
                      return (
                        <tr key={p.id} className="group transition-colors hover:bg-[#132038]">
                          <td className="sticky left-0 z-10 bg-[#0E172A] px-3 py-2 group-hover:bg-[#132038]">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(p)}
                                className="truncate font-bold text-white hover:text-sky-300"
                              >
                                {p.name}
                              </button>
                              {wk.tier !== 'NONE' && (
                                <span className={`rounded border px-1 py-0.5 text-[9px] font-bold ${wk.badgeClass}`}>
                                  {wk.tier === 'GENERATIONAL' ? 'GEN' : wk.tier === 'TOP_PROSPECT' ? 'PROS' : 'DEV'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2.5 py-2">
                            {club ? (
                              <div className="flex items-center gap-1.5 text-slate-300">
                                <ClubBadge
                                  shortName={club.shortName}
                                  primaryColor={club.primaryColor}
                                  secondaryColor={club.secondaryColor}
                                  clubId={club.id}
                                  clubName={club.name}
                                  size={16}
                                />
                                <span className="max-w-[140px] truncate">{club.name}</span>
                              </div>
                            ) : (
                              <span className="font-semibold text-emerald-300">
                                {isId ? 'Agen Bebas' : 'Free Agent'}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200">
                              {p.position}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-center font-mono text-slate-300 tabular-nums">
                            {p.age}
                          </td>
                          <td className="px-2 py-2 text-center font-mono text-[11px] font-bold text-white tabular-nums">
                            {scout.caText} <span className="text-slate-500">/</span>{' '}
                            <span className="text-sky-300">{scout.paText}</span>
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-bold text-amber-200 tabular-nums">
                            {p.clubId ? formatIDR(p.marketValue, lang) : isId ? 'Gratis' : 'Free'}
                          </td>
                          <td className="px-2 py-2 text-center font-mono text-[11px] text-slate-300 tabular-nums">
                            {p.clubId ? `${p.contractYears}${isId ? 'th' : 'y'}` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onStartNegotiation(p, 'PERMANENT')}
                                className="rounded bg-emerald-600 px-2 py-1 text-[10.5px] font-bold text-white hover:bg-emerald-500"
                              >
                                {p.clubId ? (isId ? 'Tawar' : 'Bid') : isId ? 'Rekrut' : 'Sign'}
                              </button>
                              {p.clubId && (
                                <button
                                  type="button"
                                  onClick={() => onStartNegotiation(p, 'LOAN')}
                                  className="rounded border border-sky-500/40 bg-sky-500/12 px-2 py-1 text-[10.5px] font-semibold text-sky-200 hover:bg-sky-500/20"
                                >
                                  {isId ? 'Pinjam' : 'Loan'}
                                </button>
                              )}
                              {onSignBosman && isBosmanSixMonthEligible(p, career) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onSignBosman(p.id);
                                    setFeedback({ ok: res.ok, text: isId ? res.messageId : res.messageEn });
                                  }}
                                  className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/25"
                                >
                                  Bosman
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onToggleShortlist(p.id)}
                                className={`rounded border p-1 ${
                                  isShort
                                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                                    : 'border-slate-700 text-slate-400 hover:text-white'
                                }`}
                                title={isId ? 'Pantau' : 'Shortlist'}
                              >
                                <Star className={`h-3.5 w-3.5 ${isShort ? 'fill-amber-400' : ''}`} />
                              </button>
                              {onToggleCompare && (
                                <button
                                  type="button"
                                  onClick={() => onToggleCompare(p.id)}
                                  className={`rounded border p-1 ${
                                    compareIds.includes(p.id)
                                      ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                                      : 'border-slate-700 text-slate-400 hover:text-white'
                                  }`}
                                  title={isId ? 'Bandingkan' : 'Compare'}
                                >
                                  <Scale className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card Stack */}
              <div className="divide-y divide-slate-800/80 md:hidden">
                {marketRows.slice(0, visibleLimit).map((p) => {
                  const club = p.clubId ? career.clubs[p.clubId] : null;
                  const scout = getPlayerScoutView(p, career);
                  const isShort = shortlistSet.has(p.id);
                  const discountMult = p.transferListed ? 0.78 : (p.contractYears ?? 3) <= 1 ? 0.72 : 1;
                  const estLow = Math.max(0, Math.round(p.marketValue * 0.88 * discountMult));
                  const estHigh = Math.max(estLow, Math.round(p.marketValue * 1.18 * discountMult));
                  return (
                    <div key={p.id} className="space-y-2.5 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onInspectPlayer(p)}
                            className="truncate text-left text-sm font-bold text-white"
                          >
                            {p.name}
                          </button>
                          <div className="text-[11px] text-slate-400">
                            {club ? club.name : isId ? 'Agen Bebas' : 'Free Agent'} • {p.position} • {p.age}th
                            {p.clubId && (p.contractYears ?? 0) <= 1 ? (
                              <span className="ml-1.5 font-semibold text-amber-300">
                                {isId ? 'Sisa ≤1th' : '≤1Y'}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono">
                          <div className="text-xs font-bold text-amber-200 tabular-nums">
                            {p.clubId ? formatIDR(p.marketValue, lang) : isId ? 'Gratis' : 'Free'}
                          </div>
                          <div className="text-[10px] text-sky-300 tabular-nums">
                            {scout.caText}/{scout.paText}
                          </div>
                        </div>
                      </div>
                      {p.clubId && (
                        <div className="flex items-center justify-between rounded-md border border-slate-800/80 bg-[#0A1222] px-2.5 py-1 text-[10.5px]">
                          <span className="text-slate-400">
                            {isId ? 'Estimasi Tebus' : 'Est. Fee'}
                          </span>
                          <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                            {formatIDR(estLow, lang)} – {formatIDR(estHigh, lang)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onStartNegotiation(p, 'PERMANENT')}
                          className="min-h-[40px] flex-1 rounded-lg bg-emerald-600 text-xs font-bold text-white active:bg-emerald-500"
                        >
                          {p.clubId ? (isId ? 'Tawar' : 'Bid') : isId ? 'Rekrut' : 'Sign'}
                        </button>
                        {p.clubId && (
                          <button
                            type="button"
                            onClick={() => onStartNegotiation(p, 'LOAN')}
                            className="min-h-[40px] rounded-lg border border-sky-500/40 bg-sky-500/12 px-3.5 text-xs font-semibold text-sky-200 active:bg-sky-500/20"
                          >
                            {isId ? 'Pinjam' : 'Loan'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleShortlist(p.id)}
                          aria-label={isShort ? 'Remove from shortlist' : 'Add to shortlist'}
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                            isShort ? 'border-amber-500/50 text-amber-300' : 'border-slate-700 text-slate-400'
                          }`}
                        >
                          <Star className={`h-4 w-4 ${isShort ? 'fill-amber-400' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {marketRows.length > visibleLimit && (
                <div className="border-t border-slate-800 p-2.5 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((v) => v + 32)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-1.5 text-xs font-bold text-slate-200 hover:border-sky-500/50 hover:text-white"
                  >
                    {isId ? 'Muat Lebih Banyak' : 'Load More'} ({marketRows.length - visibleLimit})
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: SCOUT (Compact Confidence Cards, Shortlist, Focuses, Net)  */}
        {/* ================================================================ */}
        {hubTab === 'SCOUT' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['REPORTS', isId ? 'Laporan Rekomendasi' : 'Scout Reports'],
                  ['SHORTLIST', `${isId ? 'Pantauan' : 'Shortlist'} (${shortlistIds.length})`],
                  ['FOCUSES', `${isId ? 'Penugasan' : 'Assignments'} (${focuses.length})`],
                  ['NETWORK', isId ? 'Jaringan Regional' : 'Network'],
                ] as Array<['REPORTS' | 'SHORTLIST' | 'FOCUSES' | 'NETWORK', string]>
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setScoutSubTab(k)}
                  className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    scoutSubTab === k
                      ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                      : 'border-slate-800 bg-[#0E172A] text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {scoutSubTab === 'REPORTS' && (
              <div className="grid gap-3 xl:grid-cols-2">
                {scoutRecommendations.map((p) => (
                  <ScoutReportCard
                    key={p.id}
                    player={p}
                    career={career}
                    lang={lang}
                    isShortlisted={shortlistSet.has(p.id)}
                    isCompared={compareIds.includes(p.id)}
                    onInspect={onInspectPlayer}
                    onToggleShortlist={onToggleShortlist}
                    onToggleCompare={onToggleCompare}
                    onScoutDeeper={
                      onScoutPlayer
                        ? (pid) => {
                            onScoutPlayer(pid, false, 'POTENTIAL');
                            setFeedback({
                              ok: true,
                              text: isId
                                ? 'Scout ditugaskan memperdalam laporan pemain.'
                                : 'Scout assigned to deepen this report.',
                            });
                          }
                        : undefined
                    }
                    onStartNegotiation={onStartNegotiation}
                  />
                ))}
              </div>
            )}

            {scoutSubTab === 'SHORTLIST' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['ALL', 'ALERT', 'Primary', 'Watch', 'Backup'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setShortlistFilter(f)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-bold ${
                        shortlistFilter === f
                          ? 'border-amber-500/50 bg-amber-500/18 text-amber-200'
                          : 'border-slate-800 bg-[#0E172A] text-slate-400 hover:text-white'
                      }`}
                    >
                      {f === 'ALL'
                        ? isId
                          ? 'Semua'
                          : 'All'
                        : f === 'ALERT'
                        ? `${isId ? 'Ada Peringatan' : 'Alerts'} (${shortlistAlerts.length})`
                        : f}
                    </button>
                  ))}
                </div>

                {shortlistPlayers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-[#0E172A]/70 p-8 text-center text-xs text-slate-400">
                    {isId
                      ? 'Belum ada pemain di daftar pantauan. Tekan bintang di tab Pasar untuk memantau target.'
                      : 'No shortlisted players yet. Tap the star icon in Market to track targets.'}
                  </div>
                ) : (
                  <div className="grid gap-3 xl:grid-cols-2">
                    {shortlistPlayers.map((p) => {
                      const pr = career.shortlistMeta?.[p.id]?.priority ?? 'Watch';
                      const alert = shortlistAlerts.find((a) => a.playerId === p.id);
                      return (
                        <div key={p.id} className="space-y-1.5">
                          <div className="flex items-center justify-between px-1 text-[10.5px]">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-400">{isId ? 'Prioritas:' : 'Priority:'}</span>
                              {(['Primary', 'Watch', 'Backup'] as ShortlistPriority[]).map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() => onSetShortlistPriority(p.id, lvl)}
                                  className={`rounded px-1.5 py-0.5 font-bold ${
                                    pr === lvl ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {lvl}
                                </button>
                              ))}
                            </div>
                            {alert && (
                              <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-bold text-amber-200">
                                {isId ? alert.labelId : alert.labelEn}
                              </span>
                            )}
                          </div>
                          <ScoutReportCard
                            player={p}
                            career={career}
                            lang={lang}
                            isShortlisted
                            isCompared={compareIds.includes(p.id)}
                            onInspect={onInspectPlayer}
                            onToggleShortlist={onToggleShortlist}
                            onToggleCompare={onToggleCompare}
                            onScoutDeeper={
                              onScoutPlayer
                                ? (pid) => onScoutPlayer(pid, false, 'POTENTIAL')
                                : undefined
                            }
                            onStartNegotiation={onStartNegotiation}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {scoutSubTab === 'FOCUSES' && (
              <div className={`space-y-3 ${getFocusHighlightClass('scouting-focuses-section')}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    {isId ? 'Penugasan Scout Aktif' : 'Active Scout Assignments'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCreateFocusOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isId ? 'Penugasan Baru' : 'New Assignment'}
                  </button>
                </div>

                {createFocusOpen && (
                  <div className="grid gap-2.5 rounded-xl border border-sky-500/35 bg-[#0E172A] p-3.5 sm:grid-cols-3">
                    <input
                      value={newFocusName}
                      onChange={(e) => setNewFocusName(e.target.value)}
                      placeholder={isId ? 'Nama tugas (mis. ST Muda ASEAN)' : 'Focus name'}
                      className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-xs text-white sm:col-span-2"
                    />
                    <select
                      value={newFocusPos}
                      onChange={(e) => setNewFocusPos(e.target.value as 'ALL' | PositionCategory)}
                      className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="ALL">{isId ? 'Semua Posisi' : 'Any Position'}</option>
                      <option value="GK">GK</option>
                      <option value="DEF">DEF</option>
                      <option value="MID">MID</option>
                      <option value="FWD">FWD</option>
                    </select>
                    <select
                      value={newFocusRegion}
                      onChange={(e) => setNewFocusRegion(e.target.value as RecruitmentFocus['region'])}
                      className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="ALL">{isId ? 'Semua Region' : 'All Regions'}</option>
                      <option value="INDONESIA">Indonesia</option>
                      <option value="ASEAN">ASEAN</option>
                      <option value="ASIA">Asia</option>
                      <option value="EUROPE">Europe</option>
                      <option value="SOUTH_AMERICA">South America</option>
                    </select>
                    <div className="flex items-center gap-1.5 text-xs text-slate-300">
                      <input
                        type="number"
                        value={newFocusMinAge}
                        onChange={(e) => setNewFocusMinAge(Number(e.target.value) || 16)}
                        className="w-14 rounded border border-slate-700 bg-[#0A1222] px-1.5 py-1 font-mono"
                      />
                      <span>–</span>
                      <input
                        type="number"
                        value={newFocusMaxAge}
                        onChange={(e) => setNewFocusMaxAge(Number(e.target.value) || 25)}
                        className="w-14 rounded border border-slate-700 bg-[#0A1222] px-1.5 py-1 font-mono"
                      />
                      <span className="ml-auto text-[10px] text-slate-400">PA≥</span>
                      <input
                        type="number"
                        value={newFocusMinPa}
                        onChange={(e) => setNewFocusMinPa(Number(e.target.value) || 70)}
                        className="w-14 rounded border border-slate-700 bg-[#0A1222] px-1.5 py-1 font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateNewFocus}
                      className="rounded-lg bg-emerald-600 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                    >
                      {isId ? 'Simpan Tugas' : 'Create Focus'}
                    </button>
                  </div>
                )}

                <div className="grid gap-2.5 md:grid-cols-2">
                  {focuses.map((f) => {
                    const matchedIds = evaluateRecruitmentFocus(f, career);
                    return (
                      <div key={f.id} className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-white">{f.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {f.region} • {f.posCategory} • {f.minAge}–{f.maxAge}th • PA ≥ {f.minPotential}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleFocusActive(f.id)}
                              className="rounded border border-slate-700 p-1.5 text-slate-300 hover:text-white"
                            >
                              {f.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFocus(f.id)}
                              className="rounded border border-slate-700 p-1.5 text-rose-400 hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 font-mono text-[11px] text-sky-300">
                          {matchedIds.length} {isId ? 'kandidat cocok ditemukan' : 'matching targets found'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {scoutSubTab === 'NETWORK' && (
              <div className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  {SCOUTING_PACKAGES.map((pkg) => {
                    const active = career.scoutingPackage === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => onChangeScoutingPackage(pkg.id)}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-sky-500/60 bg-sky-500/15'
                            : 'border-slate-800 bg-[#0E172A] hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-white">
                            {isId ? pkg.nameId : pkg.nameEn}
                          </span>
                          {active && <Check className="h-4 w-4 text-sky-300" />}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {isId ? pkg.descId : pkg.descEn}
                        </p>
                        <div className="mt-2 font-mono text-[11px] font-bold text-amber-200 tabular-nums">
                          {pkg.weeklyCost > 0
                            ? `${formatIDR(pkg.weeklyCost, lang)}/${isId ? 'mgg' : 'wk'}`
                            : isId
                            ? 'Gratis'
                            : 'Included'}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {SCOUT_REGIONS_META.map((reg) => {
                    const pct = Math.round(regionalKnowledge[reg.key] ?? 0);
                    return (
                      <div key={reg.key} className="rounded-xl border border-slate-800 bg-[#0E172A] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                            <Globe2 className="h-3.5 w-3.5 text-sky-400" />
                            <span>{isId ? reg.labelId : reg.labelEn}</span>
                          </div>
                          <span className="font-mono text-xs font-bold text-sky-300 tabular-nums">
                            {pct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div className="h-full rounded-full bg-sky-500" style={{ width: `${pct}%` }} />
                        </div>
                        <button
                          type="button"
                          onClick={() => onAssignRegionalScout(reg.key)}
                          className="mt-2.5 w-full rounded-lg border border-slate-700 bg-slate-900 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-500/50 hover:text-white"
                        >
                          {isId ? 'Kirim Scout Region' : 'Assign Regional Scout'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: NEGOTIATIONS (Expiring Batch, Deadline, Incoming, Sell)    */}
        {/* ================================================================ */}
        {hubTab === 'NEGOTIATIONS' && (
          <div className="space-y-3">
            {/* Expiring Contracts Alert Banner */}
            {expiringEntries.length > 0 && (
              <div
                className={`flex flex-col gap-2.5 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                  bosmanRiskCount > 0
                    ? 'border-rose-500/45 bg-rose-500/10'
                    : 'border-amber-500/40 bg-amber-500/10'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <FileSignature
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      bosmanRiskCount > 0 ? 'text-rose-400' : 'text-amber-300'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wide text-white">
                      {expiringEntries.length}{' '}
                      {isId ? 'Pemain Memasuki Akhir Kontrak' : 'Players With Expiring Contracts'}
                      {bosmanRiskCount > 0 && (
                        <span className="ml-2 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] text-rose-200">
                          {bosmanRiskCount} BOSMAN
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      {isId
                        ? 'Perpanjang sekaligus dalam satu sesi agar tidak kehilangan pemain secara gratis.'
                        : 'Renew multiple deals in one batch session to avoid losing players for free.'}
                    </p>
                  </div>
                </div>
                {onRenewContract && (
                  <button
                    type="button"
                    onClick={() => setBatchModalOpen(true)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isId ? 'Perpanjang Massal' : 'Batch Renew'}
                  </button>
                )}
              </div>
            )}

            {/* Deadline Day Panel */}
            {career.deadlineDayActive && (
              <div
                className={`rounded-xl border border-amber-500/45 bg-amber-500/10 p-3.5 ${getFocusHighlightClass(
                  'deadline-day-section',
                )}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4.5 w-4.5 text-amber-400" />
                    <span className="font-display text-sm font-extrabold uppercase tracking-wide text-white">
                      Deadline Day • {career.deadlineDayHour ?? 12}h {isId ? 'tersisa' : 'left'}
                    </span>
                  </div>
                  {onDeadlineDayStep && (
                    <button
                      type="button"
                      onClick={() => onDeadlineDayStep(2)}
                      className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                    >
                      <Clock className="mr-1 inline h-3.5 w-3.5" />
                      {isId ? 'Lanjut +2 Jam' : 'Advance +2 Hours'}
                    </button>
                  )}
                </div>

                {(career.deadlineDayOffers ?? []).length > 0 && (
                  <div className="mt-2.5 grid gap-2 md:grid-cols-2">
                    {(career.deadlineDayOffers ?? []).map((offer) => (
                      <div key={offer.id} className="rounded-lg border border-amber-500/30 bg-[#0B1222] p-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white">
                            {offer.playerName} ({offer.playerPosition})
                          </span>
                          <span className="font-mono font-bold text-amber-300">
                            {formatIDR(offer.fee, lang)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{offer.clubName}</div>
                        <div className="mt-2 flex gap-1.5">
                          {onAcceptDeadlineOffer && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = onAcceptDeadlineOffer(offer.id);
                                setFeedback({ ok: res.ok, text: isId ? res.messageId : res.messageEn });
                              }}
                              className="flex-1 rounded bg-emerald-600 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                            >
                              {isId ? 'Ambil' : 'Accept'}
                            </button>
                          )}
                          {onDismissDeadlineOffer && (
                            <button
                              type="button"
                              onClick={() => onDismissDeadlineOffer(offer.id)}
                              className="rounded border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300"
                            >
                              {isId ? 'Tolak' : 'Dismiss'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Incoming Bids */}
            <div
              className={`rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 ${getFocusHighlightClass(
                'incoming-offers-section',
              )}`}
            >
              <div className="mb-2.5 flex items-center gap-2">
                <Inbox className="h-4 w-4 text-sky-400" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                  {isId ? `Tawaran Masuk (${incomingOffers.length})` : `Incoming Offers (${incomingOffers.length})`}
                </h3>
              </div>

              {incomingOffers.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-800 py-6 text-center text-xs text-slate-500">
                  {isId
                    ? 'Belum ada tawaran masuk dari klub lain saat ini.'
                    : 'No incoming bids at the moment.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {incomingOffers.map((offer) => {
                    const pl = career.players[offer.playerId];
                    const buyer = career.clubs[offer.buyingClubId];
                    const dof = pl
                      ? evaluateDofIncomingBidValuation(
                          offer.feeUpfront + offer.installments,
                          pl.marketValue,
                          offer.dealType === 'LOAN',
                        )
                      : null;
                    if (!pl) return null;
                    return (
                      <div
                        key={offer.id}
                        className="flex flex-col gap-2.5 rounded-xl border border-slate-800 bg-[#0A1222] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-extrabold text-white">{pl.name}</span>
                            <span className="rounded border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                              {offer.dealType === 'LOAN' ? 'LOAN' : 'TRANSFER'}
                            </span>
                            {dof && (
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                  dof.verdict === 'ABOVE_VALUE'
                                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                    : dof.verdict === 'FAIR_VALUE'
                                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                    : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                }`}
                              >
                                {isId ? dof.noteId : dof.noteEn}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            {buyer?.name ?? 'Club'} •{' '}
                            <strong className="font-mono text-amber-200">
                              {formatIDR(offer.feeUpfront + offer.installments, lang)}
                            </strong>
                            {offer.sellOnPct > 0 && ` • Sell-on ${offer.sellOnPct}%`}
                          </div>
                        </div>

                        {onRespondIncomingOffer && (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onRespondIncomingOffer(offer.id, 'ACCEPT')}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                            >
                              {isId ? 'Terima' : 'Accept'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRespondIncomingOffer(offer.id, 'COUNTER')}
                              className="rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/20"
                            >
                              {isId ? 'Negosiasi' : 'Counter'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRespondIncomingOffer(offer.id, 'REJECT')}
                              className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-rose-300"
                            >
                              {isId ? 'Tolak' : 'Reject'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Offer Own Player to Clubs */}
            {onOfferToClubs && (
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                <div className="mb-2.5 flex items-center gap-2">
                  <Send className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                    {isId ? 'Tawarkan Pemain Sendiri ke Klub Lain' : 'Offer Own Player to Clubs'}
                  </h3>
                </div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <select
                    value={offerOutPlayerId}
                    onChange={(e) => setOfferOutPlayerId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-2 text-xs text-white sm:col-span-2"
                  >
                    <option value="">{isId ? 'Pilih pemain skuad...' : 'Select squad player...'}</option>
                    {ownSeniorSquad
                      .filter((p) => !p.isLoanedOut)
                      .sort((a, b) => Number(b.transferListed) - Number(a.transferListed) || b.marketValue - a.marketValue)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.position}) — {formatIDR(p.marketValue, lang)}
                        </option>
                      ))}
                  </select>

                  <select
                    value={offerOutPct}
                    onChange={(e) => setOfferOutPct(Number(e.target.value))}
                    className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-2 text-xs text-white"
                  >
                    <option value={80}>{isId ? 'Harga Cepat (80%)' : 'Quick Sale (80%)'}</option>
                    <option value={100}>{isId ? 'Nilai Pasar (100%)' : 'Market Value (100%)'}</option>
                    <option value={125}>{isId ? 'Harga Tinggi (125%)' : 'Premium (125%)'}</option>
                  </select>

                  <button
                    type="button"
                    disabled={!offerOutPlayerId}
                    onClick={() => {
                      const pl = career.players[offerOutPlayerId];
                      if (!pl) return;
                      const res = onOfferToClubs(
                        pl.id,
                        Math.round((pl.marketValue * offerOutPct) / 100),
                        'PERMANENT',
                      );
                      setFeedback({ ok: res.ok, text: isId ? res.messageId : res.messageEn });
                    }}
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-45"
                  >
                    {isId ? 'Kirim Tawaran' : 'Offer Player'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: LOAN (Unified Tracker, Loan-In Targets, Send Out on Loan)  */}
        {/* ================================================================ */}
        {hubTab === 'LOAN' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['TRACKER', `${isId ? 'Pelacak Loan Aktif' : 'Active Loan Tracker'} (${activeLoansCount})`],
                  ['LOAN_IN', isId ? 'Pinjam Masuk' : 'Loan-In Targets'],
                  ['LOAN_OUT', isId ? 'Pinjamkan Pemain' : 'Send Out on Loan'],
                ] as Array<['TRACKER' | 'LOAN_IN' | 'LOAN_OUT', string]>
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setLoanSubTab(k)}
                  className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    loanSubTab === k
                      ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                      : 'border-slate-800 bg-[#0E172A] text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {loanSubTab === 'TRACKER' && (
              <LoanTrackerPanel
                career={career}
                lang={lang}
                onInspectPlayer={onInspectPlayer}
                onRecallLoanPlayer={onRecallLoanPlayer}
                onExtendLoanPlayer={onExtendLoanPlayer}
                onActivateLoanBuyOption={onActivateLoanBuyOption}
                onJumpToLoanCandidates={() => setLoanSubTab('LOAN_IN')}
              />
            )}

            {loanSubTab === 'LOAN_IN' && (
              <div className="grid gap-2.5 md:grid-cols-2">
                {advisory.loanInTargets.length === 0 ? (
                  <div className="col-span-full rounded-xl border border-dashed border-slate-800 bg-[#0E172A]/70 p-8 text-center text-xs text-slate-400">
                    {isId
                      ? 'Belum ada rekomendasi pinjaman masuk khusus. Cek tab Pasar untuk meminjam pemain lain.'
                      : 'No curated incoming loan targets right now. Browse Market to loan any club player.'}
                  </div>
                ) : (
                  advisory.loanInTargets.map((item) => (
                    <div key={item.player.id} className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => onInspectPlayer(item.player)}
                            className="text-sm font-extrabold text-white hover:text-sky-300"
                          >
                            {item.player.name}
                          </button>
                          <div className="text-[11px] text-slate-400">
                            {item.clubName} • {item.player.position} • {item.player.age}th
                          </div>
                        </div>
                        <span className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-sky-300">
                          {item.tacticalFitPct}% Fit
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-slate-300">
                        {isId ? item.reasonId : item.reasonEn}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
                        <span className="font-mono text-[11px] text-amber-200 tabular-nums">
                          {isId ? 'Est. Biaya:' : 'Est. Fee:'} {formatIDR(item.estimatedLoanFee, lang)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onStartNegotiation(item.player, 'LOAN')}
                          className="rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-500"
                        >
                          {isId ? 'Negosiasi Pinjam' : 'Loan Offer'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {loanSubTab === 'LOAN_OUT' && onSendPlayerOutOnLoan && (
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                    {isId ? 'Kirim Pemain Skuad / Akademi untuk Dipinjamkan' : 'Send Squad / Academy Player on Loan'}
                  </h3>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <select
                    value={loanOutPlayerId}
                    onChange={(e) => setLoanOutPlayerId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="">{isId ? 'Pilih pemain...' : 'Select player...'}</option>
                    {loanOutEligiblePlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.position}, {p.age}th, CA {p.ca})
                      </option>
                    ))}
                  </select>

                  <select
                    value={loanOutDestClubId}
                    onChange={(e) => setLoanOutDestClubId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="">{isId ? 'Pilih klub tujuan...' : 'Select host club...'}</option>
                    {loanDestClubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.tier})
                      </option>
                    ))}
                  </select>

                  <label className="text-[10.5px] text-slate-400">
                    {isId ? `Tanggungan Gaji Lawan: ${loanOutWageSplit}%` : `Host Wage Split: ${loanOutWageSplit}%`}
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={10}
                      value={loanOutWageSplit}
                      onChange={(e) => setLoanOutWageSplit(Number(e.target.value))}
                      className="mt-1 w-full accent-sky-500"
                    />
                  </label>

                  <label className="text-[10.5px] text-slate-400">
                    {isId ? 'Opsi Beli (Opsional)' : 'Buy Option (Optional)'}
                    <input
                      type="number"
                      min={0}
                      step={25_000_000}
                      value={loanOutBuyOpt}
                      onChange={(e) => setLoanOutBuyOpt(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0A1222] px-2 py-1 font-mono text-xs text-white"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={!loanOutPlayerId || !loanOutDestClubId}
                  onClick={() => {
                    const res = onSendPlayerOutOnLoan(
                      loanOutPlayerId,
                      loanOutDestClubId,
                      loanOutWageSplit,
                      loanOutBuyOpt,
                    );
                    setFeedback({ ok: res.ok, text: isId ? res.messageId : res.messageEn });
                    if (res.ok) {
                      setLoanOutPlayerId('');
                      setLoanSubTab('TRACKER');
                    }
                  }}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-45"
                >
                  {isId ? 'Konfirmasi Pinjaman Keluar' : 'Confirm Outgoing Loan'}
                </button>
              </div>
            )}
          </div>
        )}
      </SubTabPanel>

      {/* Batch Renewal Modal */}
      {batchModalOpen && onRenewContract && (
        <BatchRenewalDrawer
          players={expiringEntries.map((e) => e.player)}
          career={career}
          lang={lang}
          onClose={() => setBatchModalOpen(false)}
          onRenewContract={onRenewContract}
        />
      )}
    </div>
  );
};
