import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Search,
  ArrowUpRight,
  Star,
  TrendingUp,
  TrendingDown,
  Eye,
  Flame,
  Inbox,
  Check,
  X,
  ArrowLeftRight,
  Clock,
  Scale,
  FileCheck2,
  RefreshCw,
  Send,
  Zap,
} from 'lucide-react';
import {
  AsianLeagueId,
  CareerState,
  Language,
  LeagueTier,
  Player,
  PositionCategory,
  WorldLeagueId,
} from '../types/game';
import { getPositionCategory } from '../data/formations';
import { ASIAN_LEAGUE_ORDER } from '../data/globalLeagues';
import { ALL_WORLD_LEAGUES, getLeagueMeta } from '../data/globalLeagues';
import { ASIAN_LEAGUE_LABELS, formatIDR, TIER_LABELS } from '../i18n/translations';
import { getPlayerScoutView } from '../engine/fmEngine';
import {
  canExecutePlayerDeal,
  deduplicateActiveLoans,
  evaluatePlayerWillingness,
  isBosmanSixMonthEligible,
  isPlayerEligibleForDirectLoan,
  TransferInterestLevel,
} from '../engine/transferEngine';
import { getPlayerLastClubInfo } from '../engine/playerProfileEngine';
import { ClubBadge } from './ClubBadge';
import { FMStarRating, PlayerStatusCues, AnimatedNumber, SlidingActivePill, SubTabPanel } from './FMWidgets';
import { FM_ATMOSPHERE_BANNERS, STUDIO_OVERLAY_GRADIENT } from '../data/visualAssets';

interface TransfersViewProps {
  career: CareerState;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onStartNegotiation: (player: Player) => void;
  onToggleShortlist: (playerId: string) => void;
  onScoutPlayer?: (playerId: string, instant?: boolean) => void;
  onRespondIncomingOffer?: (offerId: string, action: 'ACCEPT' | 'COUNTER' | 'REJECT') => void;
  onDeadlineDayStep?: (stepHours?: 1 | 2) => void;
  onAcceptDeadlineOffer?: (offerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onDismissDeadlineOffer?: (offerId: string) => void;
  onActivateLoanBuyOption?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onRecallLoanPlayer?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onSendPlayerOutOnLoan?: (
    playerId: string,
    destClubId: string,
    wageSplitPct: number,
    optionBuyFee: number,
  ) => { ok: boolean; messageId: string; messageEn: string };
  onSignBosman?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onTriggerReleaseClause?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  compareIds?: string[];
  onToggleCompare?: (playerId: string) => void;
}

type MarketLeagueFilter =
  | 'ALL'
  | 'EUROPE_ALL'
  | 'ASIA_ALL'
  | 'ID_ALL'
  | LeagueTier
  | AsianLeagueId
  | WorldLeagueId;

export const TransfersView: React.FC<TransfersViewProps> = ({
  career,
  lang,
  onInspectPlayer,
  onInspectClub,
  onStartNegotiation,
  onToggleShortlist,
  onScoutPlayer,
  onRespondIncomingOffer,
  onDeadlineDayStep,
  onAcceptDeadlineOffer,
  onDismissDeadlineOffer,
  onActivateLoanBuyOption,
  onRecallLoanPlayer,
  onSendPlayerOutOnLoan,
  onSignBosman,
  onTriggerReleaseClause,
  compareIds = [],
  onToggleCompare,
}) => {
  const resolvePlayer = (playerId?: string, playerName?: string): Player | null => {
    if (playerId && career.players[playerId]) return career.players[playerId];
    if (playerName) {
      const needle = playerName.trim().toLowerCase();
      const matched = Object.values(career.players).find((pl) => pl.name.toLowerCase() === needle);
      if (matched) return matched;
    }
    return null;
  };

  const pendingOffers = useMemo(
    () =>
      (career.incomingOffers ?? []).filter(
        (o) =>
          o.status === 'PENDING' &&
          canExecutePlayerDeal(career.players[o.playerId], career.userClubId, career),
      ),
    [career],
  );

  const uniqueActiveLoans = useMemo(() => {
    const deduped = deduplicateActiveLoans(career.activeLoans, career.players);
    const seen = new Set<string>();
    return deduped.filter((l) => {
      if (l.status !== 'ACTIVE') return false;
      if (l.fromClubId !== career.userClubId && l.toClubId !== career.userClubId) return false;
      if (seen.has(l.playerId)) return false;
      const p = career.players[l.playerId];
      if (!p || (!p.isLoanedOut && !p.loanedFromClubId)) return false;
      seen.add(l.playerId);
      return true;
    });
  }, [career.activeLoans, career.players, career.userClubId]);

  const [tab, setTab] = useState<'MARKET' | 'BOSMAN' | 'INCOMING' | 'LOANS_CLAUSES' | 'FREE_AGENTS' | 'SHORTLIST' | 'FEED'>('MARKET');
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [loanOutPlayerId, setLoanOutPlayerId] = useState<string>('');
  const [loanOutDestClubId, setLoanOutDestClubId] = useState<string>('');
  const [loanOutWageSplit, setLoanOutWageSplit] = useState<number>(60);
  const [loanOutBuyOpt, setLoanOutBuyOpt] = useState<number>(0);
  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState<MarketLeagueFilter>('ALL');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionCategory>('ALL');
  const [onlyListed, setOnlyListed] = useState(false);
  const [onlyRealistic, setOnlyRealistic] = useState(false);
  const [onlyRealFreeAgents, setOnlyRealFreeAgents] = useState(false);
  const [includeLoanListed, setIncludeLoanListed] = useState(false);
  const [onlyAsean, setOnlyAsean] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(40);
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    setVisibleLimit(40);
  }, [tab, deferredSearch, leagueFilter, posFilter, onlyListed, onlyRealistic, onlyRealFreeAgents, includeLoanListed, onlyAsean]);

  const userClub = career.clubs[career.userClubId];
  const { idClubCount, asiaClubCount } = useMemo(() => {
    const all = Object.values(career.clubs);
    const asia = all.filter((c) => c.region === 'ASIA').length;
    return { idClubCount: all.length - asia, asiaClubCount: asia };
  }, [career.clubs]);
  const shortlistSet = useMemo(() => new Set(career.shortlistIds), [career.shortlistIds]);
  const preContractIds = useMemo(
    () => new Set((career.preContracts ?? []).map((pc) => pc.playerId)),
    [career.preContracts],
  );
  const queuedScoutIds = useMemo(
    () => new Set((career.scoutAssignments ?? []).map((a) => a.playerId)),
    [career.scoutAssignments],
  );

  // Pre-index non-user senior players once per career.players reference for instant filtering
  const indexedPool = useMemo(() => {
    const entries: Array<{
      p: Player;
      posCat: PositionCategory;
      nameLower: string;
      clubNameLower: string;
      countryLower: string;
      lastClubLower: string;
    }> = [];
    for (const p of Object.values(career.players)) {
      if (p.clubId === career.userClubId || p.isAcademy) continue;
      const club = p.clubId ? career.clubs[p.clubId] : null;
      const lastClub = !club ? getPlayerLastClubInfo(p) : null;
      entries.push({
        p,
        posCat: getPositionCategory(p.position),
        nameLower: p.name.toLowerCase(),
        clubNameLower: club ? club.name.toLowerCase() : 'free agent',
        countryLower: (club?.country ?? p.nationality).toLowerCase(),
        lastClubLower: lastClub ? lastClub.clubName.toLowerCase() : '',
      });
    }
    return entries;
  }, [career.players, career.userClubId, career.clubs]);

  const marketPlayers = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const matched: Player[] = [];
    for (let i = 0; i < indexedPool.length; i++) {
      const entry = indexedPool[i];
      const { p } = entry;
      if (tab === 'BOSMAN' && (p.clubId === null || p.contractYears > 1)) continue;
      if (tab === 'FREE_AGENTS') {
        if (includeLoanListed) {
          if (p.clubId !== null && !p.loanListed) continue;
        } else if (p.clubId !== null) {
          continue;
        }
      }
      if (tab === 'SHORTLIST' && !shortlistSet.has(p.id)) continue;
      if (tab === 'MARKET' && p.clubId === null) continue;
      if (onlyRealFreeAgents && !(p.clubId === null && p.isRealDatabasePlayer)) continue;
      if (onlyAsean) {
        const nat = (p.nationality || '').toLowerCase();
        const isAsean =
          nat.includes('indonesia') ||
          nat.includes('thailand') ||
          nat.includes('malaysia') ||
          nat.includes('vietnam') ||
          nat.includes('singapore') ||
          nat.includes('philippines') ||
          nat.includes('myanmar') ||
          nat.includes('cambodia') ||
          nat.includes('brunei') ||
          nat.includes('laos') ||
          nat.includes('timor');
        if (!isAsean) continue;
      }
      if (tab !== 'FREE_AGENTS' && onlyListed && !p.transferListed && !p.loanListed) continue;
      if (posFilter !== 'ALL' && entry.posCat !== posFilter) continue;
      if (leagueFilter !== 'ALL' && tab === 'MARKET') {
        const c = p.clubId ? career.clubs[p.clubId] : null;
        if (!c) continue;
        if (leagueFilter === 'EUROPE_ALL') {
          if (c.confederation !== 'EUROPE' && c.region !== 'EUROPE') continue;
        } else if (leagueFilter === 'ASIA_ALL') {
          if (c.confederation !== 'ASIA' && c.region !== 'ASIA') continue;
        } else if (leagueFilter === 'ID_ALL') {
          if (c.nationId ? c.nationId !== 'IDN' : c.region === 'ASIA' || c.region === 'EUROPE') continue;
        } else if (
          leagueFilter === 'LIGA_1' ||
          leagueFilter === 'LIGA_2' ||
          leagueFilter === 'LIGA_NUSANTARA'
        ) {
          if (c.tier !== leagueFilter) continue;
        } else if (c.worldLeagueId && leagueFilter === c.worldLeagueId) {
          // direct worldLeagueId match
        } else if (c.asianLeagueId && leagueFilter === c.asianLeagueId) {
          // legacy AsianLeagueId match
        } else {
          continue;
        }
      }
      if (q) {
        if (
          !entry.nameLower.includes(q) &&
          !entry.clubNameLower.includes(q) &&
          !entry.countryLower.includes(q) &&
          (!entry.lastClubLower || !entry.lastClubLower.includes(q))
        ) {
          continue;
        }
      }
      if (onlyRealistic && userClub) {
        const w = evaluatePlayerWillingness(p, userClub, career, 'PERMANENT');
        if (w.level === 'REJECTED') continue;
      }
      matched.push(p);
    }
    if (tab === 'FREE_AGENTS') {
      matched.sort(
        (a, b) =>
          Number(Boolean(b.isRealDatabasePlayer)) - Number(Boolean(a.isRealDatabasePlayer)) ||
          b.ca - a.ca ||
          b.dynamicPa - a.dynamicPa,
      );
    } else {
      matched.sort((a, b) => b.marketValue - a.marketValue || b.ca - a.ca);
    }
    return matched.slice(0, 160);
  }, [
    indexedPool,
    shortlistSet,
    career,
    userClub,
    tab,
    deferredSearch,
    leagueFilter,
    posFilter,
    onlyListed,
    onlyRealistic,
    onlyRealFreeAgents,
    includeLoanListed,
    onlyAsean,
  ]);

  const realFreeAgentCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < indexedPool.length; i++) {
      const p = indexedPool[i].p;
      if (p.clubId === null && p.isRealDatabasePlayer) count++;
    }
    return count;
  }, [indexedPool]);

  const visibleMarketPlayers = useMemo(
    () => marketPlayers.slice(0, visibleLimit),
    [marketPlayers, visibleLimit],
  );

  const deadlineHour = career.deadlineDayHour ?? 10;
  const deadlineHoursLeft = Math.max(0, 23 - deadlineHour);

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* FM PC Dramatic Transfer Deadline Day Live Studio 3.0 */}
      {career.deadlineDayActive && (() => {
        const activeDeals = (career.deadlineDayOffers ?? []).filter((d) => !d.resolved);
        return (
          <div className="shrink-0 space-y-2.5 rounded-xl border border-amber-500/50 bg-[#1B1207] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
                  <Flame className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-display text-xs font-bold text-amber-300 sm:text-sm">
                    <span>{lang === 'id' ? 'DEADLINE DAY LIVE STUDIO 3.0' : 'DEADLINE DAY LIVE STUDIO 3.0'}</span>
                    <span className="font-mono text-white tabular-nums">
                      {String(deadlineHour).padStart(2, '0')}:00
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-100/80">
                    {lang === 'id'
                      ? `Tersisa ${deadlineHoursLeft} jam sebelum penutupan bursa transfer. Agen menebar tawaran diskon & pinjaman darurat menit akhir.`
                      : `${deadlineHoursLeft} hours left before window closes. Agents are circulating last-minute discount & loan panic deals.`}
                  </p>
                </div>
              </div>
              {onDeadlineDayStep && (
                <div className="flex shrink-0 items-center gap-2">
                  {deadlineHour < 23 && (
                    <button
                      type="button"
                      onClick={() => onDeadlineDayStep(1)}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/15 px-3 py-1.5 font-display text-xs font-bold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {lang === 'id' ? '+1 Jam' : '+1 Hr'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeadlineDayStep(2)}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-1.5 font-display text-xs font-bold text-[#070D1A] transition-colors hover:bg-amber-300 whitespace-nowrap"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    {deadlineHour >= 23
                      ? lang === 'id' ? 'Tutup Bursa Transfer' : 'Close Window'
                      : lang === 'id' ? '+2 Jam' : '+2 Hrs'}
                  </button>
                </div>
              )}
            </div>

            {activeDeals.length > 0 && (
              <div className="grid grid-cols-1 gap-2 border-t border-amber-500/25 pt-2.5 md:grid-cols-3">
                {activeDeals.slice(0, 3).map((deal) => {
                  const dealPlayer = resolvePlayer(deal.playerId, deal.playerName);
                  return (
                  <div key={deal.id} className="flex flex-col justify-between gap-2 rounded-lg border border-amber-500/30 bg-[#0E172A]/95 p-2.5 text-xs">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        {dealPlayer ? (
                          <button
                            type="button"
                            onClick={() => onInspectPlayer(dealPlayer)}
                            className="group inline-flex min-w-0 items-center gap-1 truncate text-left font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                          >
                            <span className="truncate">{deal.playerName}</span>
                            <span className="shrink-0 font-mono text-[10px] text-[#38BDF8]">{deal.playerPosition}</span>
                            <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                          </button>
                        ) : (
                          <span className="truncate font-bold text-white">
                            {deal.playerName} <span className="font-mono text-[10px] text-[#38BDF8]">{deal.playerPosition}</span>
                          </span>
                        )}
                        <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300">
                          {deal.kind === 'EMERGENCY_LOAN' ? 'LOAN' : `-${deal.discountPct}%`}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-slate-400">
                        {deal.clubName} · <strong className="font-mono text-[#10B981]">{formatIDR(deal.fee, lang)}</strong>
                      </div>
                      <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
                        {lang === 'id' ? deal.pitchId : deal.pitchEn}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onAcceptDeadlineOffer && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = onAcceptDeadlineOffer(deal.id);
                            setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                          }}
                          className="flex-1 rounded bg-[#10B981] px-2 py-1 text-[11px] font-bold text-[#05110B] hover:bg-[#34D399] whitespace-nowrap"
                        >
                          {lang === 'id' ? 'Ambil Deal' : 'Seal Deal'}
                        </button>
                      )}
                      {onDismissDeadlineOffer && (
                        <button
                          type="button"
                          onClick={() => onDismissDeadlineOffer(deal.id)}
                          className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                        >
                          {lang === 'id' ? 'Lewati' : 'Pass'}
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Compact Unified Top Control Bar with Boardroom Backdrop */}
      <div className="relative flex min-w-0 shrink-0 flex-col gap-2 overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] px-2.5 py-2 sm:px-3">
        <img
          src={FM_ATMOSPHERE_BANNERS.transferBoardroom}
          alt=""
          aria-hidden="true"
          loading="lazy"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: STUDIO_OVERLAY_GRADIENT }}
        />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[#070D1A] p-1 no-scrollbar sm:w-auto">
            {(
              [
                ['MARKET', lang === 'id' ? 'Pasar Global' : 'Global Market'],
                ['BOSMAN', lang === 'id' ? 'Habis Kontrak (Bosman)' : 'Bosman (≤1 Yr)'],
                [
                  'INCOMING',
                  lang === 'id'
                    ? `Tawaran Masuk${pendingOffers.length > 0 ? ` (${pendingOffers.length})` : ''}`
                    : `Incoming Bids${pendingOffers.length > 0 ? ` (${pendingOffers.length})` : ''}`,
                ],
                [
                  'LOANS_CLAUSES',
                  lang === 'id'
                    ? `Pinjaman & Klausul (${uniqueActiveLoans.length})`
                    : `Loans & Clauses (${uniqueActiveLoans.length})`,
                ],
                [
                  'FREE_AGENTS',
                  lang === 'id'
                    ? `Bebas Transfer${realFreeAgentCount > 0 ? ` (${realFreeAgentCount})` : ''}`
                    : `Free Agents${realFreeAgentCount > 0 ? ` (${realFreeAgentCount})` : ''}`,
                ],
                ['SHORTLIST', `Shortlist (${career.shortlistIds.length})`],
                ['FEED', lang === 'id' ? 'Aktivitas Live' : 'Live Feed'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  if (id !== 'FREE_AGENTS') {
                    setOnlyRealFreeAgents(false);
                    setIncludeLoanListed(false);
                  }
                }}
                className={`gt-pressable relative shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold ${
                  tab === id
                    ? id === 'INCOMING' && pendingOffers.length > 0
                      ? 'text-amber-300'
                      : 'text-[#10B981]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === id && (
                  <SlidingActivePill layoutId="transfers-tab-pill" className="absolute inset-0 rounded-md bg-[#152238]" />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span>
              {lang === 'id' ? 'Bursa' : 'Window'}:{' '}
              <strong className={career.transferWindowOpen ? 'text-[#10B981]' : 'text-amber-400'}>
                {career.transferWindowOpen ? (lang === 'id' ? 'Terbuka' : 'Open') : lang === 'id' ? 'Tutup' : 'Closed'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {lang === 'id' ? 'Dana' : 'Budget'}:{' '}
              <strong className="font-mono text-slate-100 tabular-nums">
                <AnimatedNumber
                  value={userClub.finances.transferBudget}
                  formatter={(v) => formatIDR(Math.round(v), lang)}
                />
              </strong>
            </span>
          </div>
        </div>

        {tab !== 'FEED' && tab !== 'INCOMING' && tab !== 'LOANS_CLAUSES' && (
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {tab === 'MARKET' && (
                <select
                  value={leagueFilter}
                  onChange={(e) => setLeagueFilter(e.target.value as MarketLeagueFilter)}
                  className="h-[36px] rounded-lg border border-slate-800 bg-[#070D1A] px-2.5 text-slate-100 transition-colors hover:border-slate-700"
                >
                  <option value="ALL">
                    {lang === 'id'
                      ? `Semua Liga Global (${Object.keys(career.clubs).length} Klub)`
                      : `All Global Leagues (${Object.keys(career.clubs).length} Clubs)`}
                  </option>
                  {career.isGlobalWorld ? (
                    <>
                      <optgroup label={lang === 'id' ? 'Konfederasi' : 'Confederations'}>
                        <option value="EUROPE_ALL">
                          {lang === 'id' ? 'Semua Liga Eropa' : 'All European Leagues'}
                        </option>
                        <option value="ASIA_ALL">
                          {lang === 'id' ? 'Semua Liga Asia' : 'All Asian Leagues'}
                        </option>
                      </optgroup>
                      <optgroup label={lang === 'id' ? 'Eropa (Divisi 1 & 2)' : 'Europe (Div 1 & 2)'}>
                        {ALL_WORLD_LEAGUES.filter(
                          (l) =>
                            l.confederation === 'EUROPE' &&
                            (!career.activeNations || career.activeNations.includes(l.nationId)),
                        ).map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={lang === 'id' ? 'Asia (Divisi 1 & 2)' : 'Asia (Div 1 & 2)'}>
                        {ALL_WORLD_LEAGUES.filter(
                          (l) =>
                            l.confederation === 'ASIA' &&
                            (!career.activeNations || career.activeNations.includes(l.nationId)),
                        ).map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </optgroup>
                    </>
                  ) : (
                    <>
                      <optgroup label={lang === 'id' ? 'Piramida Indonesia' : 'Indonesia Pyramid'}>
                        <option value="ID_ALL">
                          {lang === 'id'
                            ? `Semua Klub Indonesia (${idClubCount})`
                            : `All Indonesian Clubs (${idClubCount})`}
                        </option>
                        <option value="LIGA_1">BRI Super League (Liga 1)</option>
                        <option value="LIGA_2">Pegadaian Championship (Liga 2)</option>
                        <option value="LIGA_NUSANTARA">{lang === 'id' ? 'Divisi 3 (Liga 3)' : 'Tier 3 (Liga 3)'}</option>
                      </optgroup>
                      <optgroup label={lang === 'id' ? `${ASIAN_LEAGUE_ORDER.length} Liga Populer Asia` : `${ASIAN_LEAGUE_ORDER.length} Top Asian Leagues`}>
                        <option value="ASIA_ALL">
                          {lang === 'id'
                            ? `Semua ${ASIAN_LEAGUE_ORDER.length} Liga Asia (${asiaClubCount} Klub)`
                            : `All ${ASIAN_LEAGUE_ORDER.length} Asian Leagues (${asiaClubCount} Clubs)`}
                        </option>
                        {ASIAN_LEAGUE_ORDER.map((alId) => (
                          <option key={alId} value={alId}>
                            {ASIAN_LEAGUE_LABELS[alId][lang]}
                          </option>
                        ))}
                      </optgroup>
                    </>
                  )}
                </select>
              )}
              <select
                value={posFilter}
                onChange={(e) => setPosFilter(e.target.value as 'ALL' | PositionCategory)}
                className="h-[36px] rounded-lg border border-slate-800 bg-[#070D1A] px-2.5 text-slate-100 transition-colors hover:border-slate-700"
              >
                <option value="ALL">{lang === 'id' ? 'Semua Posisi' : 'All Positions'}</option>
                <option value="GK">GK</option>
                <option value="DEF">DEF</option>
                <option value="MID">MID</option>
                <option value="FWD">FWD</option>
              </select>
              {tab === 'FREE_AGENTS' && (
                <>
                  {realFreeAgentCount > 0 && (
                    <button
                      onClick={() => setOnlyRealFreeAgents((v) => !v)}
                      className={`gt-pressable h-[36px] whitespace-nowrap rounded-lg border px-3 font-medium ${
                        onlyRealFreeAgents
                          ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                          : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700 hover:text-white'
                      }`}
                    >
                      {lang === 'id'
                        ? `Bintang Bebas Asli (${realFreeAgentCount})`
                        : `Real Free Agents (${realFreeAgentCount})`}
                    </button>
                  )}
                  <button
                    onClick={() => setIncludeLoanListed((v) => !v)}
                    className={`gt-pressable h-[36px] whitespace-nowrap rounded-lg border px-3 font-medium ${
                      includeLoanListed
                        ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                        : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {lang === 'id' ? '+ Daftar Pinjam' : '+ Loan-Listed'}
                  </button>
                </>
              )}
              <button
                onClick={() => setOnlyAsean((v) => !v)}
                className={`gt-pressable h-[36px] whitespace-nowrap rounded-lg border px-3 font-medium ${
                  onlyAsean
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                ASEAN
              </button>
              {tab === 'MARKET' && (
                <button
                  onClick={() => setOnlyListed(!onlyListed)}
                  className={`gt-pressable h-[36px] whitespace-nowrap rounded-lg border px-3 font-medium ${
                    onlyListed
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                      : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {lang === 'id' ? 'Hanya Daftar Jual' : 'Transfer Listed'}
                </button>
              )}
              <button
                onClick={() => setOnlyRealistic(!onlyRealistic)}
                className={`gt-pressable h-[36px] whitespace-nowrap rounded-lg border px-3 font-medium ${
                  onlyRealistic
                    ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                    : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {lang === 'id' ? 'Target Realistis' : 'Realistic Targets'}
              </button>
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'id' ? 'Cari pemain, klub, negara...' : 'Search player, club, country...'}
                className="h-[36px] w-full rounded-lg border border-slate-800 bg-[#070D1A] pr-8 pl-8 text-xs text-slate-100 placeholder:text-slate-400 transition-colors hover:border-slate-700"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label={lang === 'id' ? 'Hapus pencarian' : 'Clear search'}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <SubTabPanel panelKey={`${tab}-${leagueFilter}-${posFilter}`} className="flex flex-col gap-4">
      {/* INCOMING AI OFFERS TAB */}
      {tab === 'INCOMING' && (
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 sm:px-4">
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
              <Inbox className="h-4 w-4 text-amber-400" />
              {lang === 'id' ? 'Tawaran Transfer Masuk dari Klub AI' : 'Incoming Transfer Offers from AI Clubs'}
            </h3>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {pendingOffers.length} {lang === 'id' ? 'menunggu keputusan' : 'pending'}
            </span>
          </div>

          <div className="divide-y divide-slate-800/70 px-3 sm:px-4">
            {(career.incomingOffers ?? []).length > 0 ? (
              (career.incomingOffers ?? []).map((offer) => {
                const player = career.players[offer.playerId];
                const buyer = career.clubs[offer.buyingClubId];
                if (!player || !buyer) return null;
                const isPending =
                  offer.status === 'PENDING' &&
                  canExecutePlayerDeal(player, career.userClubId, career);
                const totalFee = offer.feeUpfront + offer.installments;
                return (
                  <div
                    key={offer.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <ClubBadge
                          shortName={buyer.shortName}
                          primaryColor={buyer.primaryColor}
                          secondaryColor={buyer.secondaryColor}
                          size={24}
                        />
                        <button
                          onClick={() => onInspectClub?.(buyer.id)}
                          className="font-display text-xs font-bold text-white hover:text-[#38BDF8]"
                        >
                          {buyer.name}
                        </button>
                        <span className="text-[11px] text-slate-400">
                          (
                          {buyer.worldLeagueId
                            ? getLeagueMeta(buyer.worldLeagueId)?.shortName ?? TIER_LABELS[buyer.tier].short
                            : buyer.asianLeagueId
                            ? ASIAN_LEAGUE_LABELS[buyer.asianLeagueId].short
                            : TIER_LABELS[buyer.tier].short}
                          )
                        </span>
                        <span className="text-slate-600">→</span>
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(player)}
                          className="group inline-flex items-center gap-1 font-semibold text-[#10B981] hover:underline cursor-pointer text-xs"
                        >
                          <span>{player.name} ({player.position})</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0" />
                        </button>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-300 tabular-nums">
                        <span>
                          {lang === 'id' ? 'Total Paket' : 'Total Package'}:{' '}
                          <strong className="text-white">{formatIDR(totalFee, lang)}</strong>
                        </span>
                        <span className="text-slate-500">
                          ({lang === 'id' ? 'Tunai' : 'Upfront'} {formatIDR(offer.feeUpfront, lang)}
                          {offer.installments > 0
                            ? ` + ${lang === 'id' ? 'Cicilan' : 'Inst.'} ${formatIDR(offer.installments, lang)} / 12 bln`
                            : ''}
                          {offer.sellOnPct > 0 ? ` · ${offer.sellOnPct}% Sell-On` : ''})
                        </span>
                      </div>

                      <div className="mt-1 text-[11px] text-slate-500">
                        {offer.dealType === 'LOAN'
                          ? lang === 'id'
                            ? 'Proposal Peminjaman 1 Musim'
                            : '1-Season Loan Offer'
                          : lang === 'id'
                          ? `Valuasi Pemain: ${formatIDR(player.marketValue, lang)} · Berlaku s/d ${offer.expiresDate}`
                          : `Player Valuation: ${formatIDR(player.marketValue, lang)} · Expires ${offer.expiresDate}`}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {isPending && onRespondIncomingOffer ? (
                        <>
                          <button
                            onClick={() => onRespondIncomingOffer(offer.id, 'ACCEPT')}
                            className="flex min-h-[38px] items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                          >
                            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                            {lang === 'id' ? 'Terima' : 'Accept'}
                          </button>
                          <button
                            onClick={() => onRespondIncomingOffer(offer.id, 'COUNTER')}
                            className="flex min-h-[38px] items-center gap-1 rounded-lg border border-[#38BDF8]/60 bg-[#38BDF8]/12 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            {lang === 'id' ? 'Counter +15%' : 'Counter +15%'}
                          </button>
                          <button
                            onClick={() => onRespondIncomingOffer(offer.id, 'REJECT')}
                            className="flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-700 bg-[#152238] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-red-500/50 hover:text-red-300"
                          >
                            <X className="h-3.5 w-3.5" />
                            {lang === 'id' ? 'Tolak' : 'Reject'}
                          </button>
                        </>
                      ) : (
                        <span
                          className={`font-mono text-xs font-bold ${
                            offer.status === 'ACCEPTED'
                              ? 'text-[#10B981]'
                              : offer.status === 'REJECTED'
                              ? 'text-red-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {offer.status}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center text-xs text-slate-500">
                {lang === 'id'
                  ? 'Belum ada tawaran resmi masuk. Daftarkan pemain ke Daftar Jual (Transfer List) atau lanjutkan hari saat bursa transfer dibuka.'
                  : 'No incoming transfer offers yet. Transfer-list players or advance days during an open transfer window.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE FEED TAB */}
      {tab === 'FEED' && (
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="border-b border-slate-800 px-3 py-2 sm:px-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              {career.isGlobalWorld
                ? lang === 'id'
                  ? `Aktivitas Bursa Transfer Real-Time (${Object.keys(career.clubs).length} Klub Global)`
                  : `Live Transfer Activity (${Object.keys(career.clubs).length} Global Clubs)`
                : lang === 'id'
                ? `Aktivitas Bursa Transfer Real-Time (${idClubCount} Klub Indonesia + ${asiaClubCount} Klub ${ASIAN_LEAGUE_ORDER.length} Liga Asia)`
                : `Live Transfer Activity (${idClubCount} Indonesian + ${asiaClubCount} Asian League Clubs)`}
            </h3>
          </div>
          <div className="divide-y divide-slate-800/80 px-3 sm:px-4">
            {career.transferFeed.map((ev) => {
              const p = resolvePlayer(ev.playerId, ev.playerName);
              return (
                <div key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          ev.type === 'Completed' || ev.type === 'FreeTransfer'
                            ? 'text-[#10B981]'
                            : ev.type === 'Bid'
                            ? 'text-[#38BDF8]'
                            : 'text-amber-400'
                        }`}
                      >
                        {ev.type}
                      </span>
                      <span className="text-slate-600">·</span>
                      {p ? (
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(p)}
                          className="group inline-flex items-center gap-1 font-semibold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          <span>{ev.playerName}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                        </button>
                      ) : (
                        <span className="font-semibold text-white">{ev.playerName}</span>
                      )}
                      <span className="font-mono text-slate-400">{ev.playerPosition}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">
                        {ev.fromClubName} → {ev.toClubName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-400">{lang === 'id' ? ev.noteId : ev.noteEn}</p>
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <div className="font-semibold text-slate-100">
                      {ev.fee > 0 ? formatIDR(ev.fee, lang) : 'Free'}
                    </div>
                    <div className="text-[11px] text-slate-500">{ev.date}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Feedback Toast for Bosman / Release Clause actions */}
      {actionFeedback && (
        <div
          className={`flex shrink-0 items-center justify-between rounded-lg border px-3.5 py-2 text-xs ${
            actionFeedback.ok
              ? 'border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]'
              : 'border-amber-500/40 bg-amber-500/12 text-amber-200'
          }`}
        >
          <span>{actionFeedback.text}</span>
          <button type="button" onClick={() => setActionFeedback(null)} className="ml-3 opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Pending Bosman Pre-Contracts Banner */}
      {tab === 'BOSMAN' && (career.preContracts ?? []).length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-[#10B981]/35 bg-[#0A1E17] px-3.5 py-2 text-xs">
          <span className="font-display font-bold text-[#10B981]">
            {lang === 'id' ? 'Pra-Kontrak Disepakati (Gabung Musim Depan):' : 'Agreed Pre-Contracts (Joining Next Season):'}
          </span>
          {(career.preContracts ?? []).map((pc) => {
            const pcPlayer = resolvePlayer(pc.playerId, pc.playerName);
            return pcPlayer ? (
              <button
                key={pc.id}
                type="button"
                onClick={() => onInspectPlayer(pcPlayer)}
                className="inline-flex items-center gap-1 rounded border border-[#10B981]/40 bg-[#070D1A] px-2 py-0.5 font-mono text-[11px] text-slate-200 transition-colors hover:border-[#38BDF8] hover:text-[#38BDF8] hover:underline cursor-pointer"
              >
                <span>{pc.playerName} (S{pc.effectiveSeason})</span>
                <ArrowUpRight className="h-3 w-3 shrink-0" />
              </button>
            ) : (
              <span
                key={pc.id}
                className="rounded border border-[#10B981]/40 bg-[#070D1A] px-2 py-0.5 font-mono text-[11px] text-slate-200"
              >
                {pc.playerName} (S{pc.effectiveSeason})
              </span>
            );
          })}
        </div>
      )}

      {/* LOANS & ACTIVE CLAUSES MANAGER 3.0 */}
      {tab === 'LOANS_CLAUSES' && (() => {
        const activeLoans = uniqueActiveLoans;
        const loansIn = activeLoans.filter((l) => l.toClubId === career.userClubId);
        const loansOut = activeLoans.filter((l) => l.fromClubId === career.userClubId);
        const clauses = career.activeTransferClauses ?? [];
        const ownLoanable = Object.values(career.players)
          .filter((p) => isPlayerEligibleForDirectLoan(p, career.userClubId, career))
          .sort((a, b) => a.age - b.age || a.ca - b.ca);
        const destClubs = Object.values(career.clubs)
          .filter((c) => c.id !== career.userClubId)
          .sort((a, b) => b.reputation - a.reputation);
        const chosenLoanPlayer =
          ownLoanable.some((p) => p.id === loanOutPlayerId)
            ? loanOutPlayerId
            : ownLoanable[0]?.id || '';
        const chosenDestClub = loanOutDestClubId || destClubs[0]?.id || '';

        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="space-y-2.5 sm:col-span-7 sm:space-y-3">
              {/* Loans In */}
              <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <ArrowLeftRight className="h-4 w-4 text-[#38BDF8]" />
                  {lang === 'id' ? `Pemain Pinjaman Masuk (${loansIn.length})` : `Players Loaned In (${loansIn.length})`}
                </h3>
                <div className="mt-3 space-y-2">
                  {loansIn.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-4 text-center text-xs text-slate-500">
                      {lang === 'id' ? 'Belum ada pemain pinjaman masuk musim ini.' : 'No active incoming loans this season.'}
                    </div>
                  ) : (
                    loansIn.map((loan) => {
                      const parent = career.clubs[loan.fromClubId];
                      const loanPlayer = resolvePlayer(loan.playerId, loan.playerName);
                      return (
                        <div key={loan.playerId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] p-3 text-xs">
                          <div>
                            {loanPlayer ? (
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(loanPlayer)}
                                className="group inline-flex items-center gap-1 text-left font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                              >
                                <span>{loan.playerName}</span>
                                <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                              </button>
                            ) : (
                              <div className="font-bold text-white">{loan.playerName}</div>
                            )}
                            <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                              {lang === 'id' ? 'Dari' : 'From'} {parent?.name ?? '—'} · Gaji {loan.wageSplitPct}% · {loan.appearancesOnLoan} {lang === 'id' ? 'laga' : 'apps'}
                              {loan.isMandatoryBuy && ` · Wajib Beli @ ${loan.mandatoryAppsThreshold} laga`}
                            </div>
                          </div>
                          {loan.optionToBuyFee > 0 && onActivateLoanBuyOption && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = onActivateLoanBuyOption(loan.id);
                                setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                              }}
                              className="rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#05110B] hover:bg-[#34D399] whitespace-nowrap"
                            >
                              {lang === 'id' ? 'Tebus Opsi Beli' : 'Trigger Buy Option'} ({formatIDR(loan.optionToBuyFee, lang)})
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Loans Out + Send Own Player On Loan */}
              <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Send className="h-4 w-4 text-[#10B981]" />
                  {lang === 'id' ? `Pemain Dipinjamkan Keluar (${loansOut.length})` : `Players Loaned Out (${loansOut.length})`}
                </h3>
                <div className="mt-3 space-y-2">
                  {loansOut.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-3 text-xs text-slate-500">
                      {lang === 'id' ? 'Belum ada pemain klub Anda yang dipinjamkan keluar.' : 'No players currently loaned out.'}
                    </div>
                  ) : (
                    loansOut.map((loan) => {
                      const dest = career.clubs[loan.toClubId];
                      const loanPlayer = resolvePlayer(loan.playerId, loan.playerName);
                      return (
                        <div key={loan.playerId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] p-3 text-xs">
                          <div>
                            {loanPlayer ? (
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(loanPlayer)}
                                className="group inline-flex items-center gap-1 text-left font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                              >
                                <span>{loan.playerName}</span>
                                <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                              </button>
                            ) : (
                              <div className="font-bold text-white">{loan.playerName}</div>
                            )}
                            <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                              → {dest?.name ?? '—'} · {loan.wageSplitPct}% {lang === 'id' ? 'gaji ditanggung' : 'wage covered'} · {loan.appearancesOnLoan} {lang === 'id' ? 'laga' : 'apps'}
                            </div>
                          </div>
                          {loan.canRecall && onRecallLoanPlayer && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = onRecallLoanPlayer(loan.id);
                                setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/12 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/22 whitespace-nowrap"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              {lang === 'id' ? 'Tarik Kembali' : 'Recall'}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Loan Out Own Player Form */}
                {onSendPlayerOutOnLoan && ownLoanable.length > 0 && (
                  <div className="mt-4 border-t border-slate-800 pt-3.5">
                    <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                      {lang === 'id' ? 'Pinjamkan Pemain Sendiri (Dapat Menit Bermain)' : 'Loan Out Squad Player'}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <select
                        value={chosenLoanPlayer}
                        onChange={(e) => setLoanOutPlayerId(e.target.value)}
                        className="h-[36px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-slate-100"
                      >
                        {ownLoanable.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.position} · {p.age}y · CA {p.ca})
                          </option>
                        ))}
                      </select>
                      <select
                        value={chosenDestClub}
                        onChange={(e) => setLoanOutDestClubId(e.target.value)}
                        className="h-[36px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-slate-100"
                      >
                        {destClubs.slice(0, 60).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} (
                            {c.worldLeagueId
                              ? getLeagueMeta(c.worldLeagueId)?.shortName ?? TIER_LABELS[c.tier].short
                              : c.asianLeagueId
                              ? ASIAN_LEAGUE_LABELS[c.asianLeagueId].short
                              : TIER_LABELS[c.tier].short}
                            )
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 text-xs text-slate-300">
                        <label className="flex items-center gap-1.5">
                          <span>{lang === 'id' ? 'Gaji Ditanggung' : 'Wage Split'}:</span>
                          <select
                            value={loanOutWageSplit}
                            onChange={(e) => setLoanOutWageSplit(Number(e.target.value))}
                            className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1 font-mono text-xs text-white"
                          >
                            {[40, 60, 80, 100].map((v) => <option key={v} value={v}>{v}%</option>)}
                          </select>
                        </label>
                        <label className="flex items-center gap-1.5">
                          <span>{lang === 'id' ? 'Opsi Beli' : 'Buy Option'}:</span>
                          <select
                            value={loanOutBuyOpt}
                            onChange={(e) => setLoanOutBuyOpt(Number(e.target.value))}
                            className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1 font-mono text-xs text-white"
                          >
                            <option value={0}>{lang === 'id' ? 'Tanpa Opsi' : 'None'}</option>
                            <option value={1_700_000_000}>{formatIDR(1_700_000_000, lang)}</option>
                            <option value={8_500_000_000}>{formatIDR(8_500_000_000, lang)}</option>
                            <option value={34_000_000_000}>{formatIDR(34_000_000_000, lang)}</option>
                            <option value={170_000_000_000}>{formatIDR(170_000_000_000, lang)}</option>
                          </select>
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!chosenLoanPlayer || !chosenDestClub) return;
                          const res = onSendPlayerOutOnLoan(chosenLoanPlayer, chosenDestClub, loanOutWageSplit, loanOutBuyOpt);
                          setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                        }}
                        className="rounded-lg bg-[#38BDF8] px-3 py-1.5 text-xs font-bold text-[#05110B] hover:bg-sky-300 whitespace-nowrap"
                      >
                        {lang === 'id' ? 'Kirim Pinjaman' : 'Confirm Loan Out'}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Right 5 cols: Active Clauses Tracker */}
            <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-5 lg:p-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <FileCheck2 className="h-4 w-4 text-amber-400" />
                  {lang === 'id' ? 'Pelacak Klausul Transfer Aktif' : 'Active Transfer Clauses'}
                </h3>
                <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">{clauses.length}</span>
              </div>
              <div className="mt-3 space-y-2">
                {clauses.length === 0 ? (
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-6 text-center text-xs text-slate-500">
                    {lang === 'id'
                      ? 'Klausul Sell-On % dan Bonus Penampilan/Gol dari negosiasi transfer akan otomatis tercatat di sini.'
                      : 'Sell-On % and Appearance/Goal bonus clauses from completed deals appear here.'}
                  </div>
                ) : (
                  clauses.map((cl) => {
                    const isBeneficiary = cl.beneficiaryClubId === career.userClubId;
                    const otherClub = career.clubs[isBeneficiary ? cl.payingClubId : cl.beneficiaryClubId];
                    const clPlayer = resolvePlayer(cl.playerId, cl.playerName);
                    return (
                      <div key={cl.id} className="rounded-lg border border-slate-800 bg-[#0A1222] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          {clPlayer ? (
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(clPlayer)}
                              className="group inline-flex items-center gap-1 text-left font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                            >
                              <span>{cl.playerName}</span>
                              <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                            </button>
                          ) : (
                            <span className="font-bold text-white">{cl.playerName}</span>
                          )}
                          <span className={`font-mono text-[10.5px] font-bold ${cl.status === 'PAID' ? 'text-[#10B981]' : 'text-[#38BDF8]'}`}>
                            {cl.status}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-300 tabular-nums">
                          {cl.kind === 'SELL_ON_PCT'
                            ? `${cl.percentage ?? 10}% Sell-On`
                            : cl.kind === 'APPEARANCE_BONUS'
                            ? `${formatIDR(cl.payoutAmount ?? 0, lang)} @ ${cl.progressCount}/${cl.thresholdCount ?? 20} Apps`
                            : `${formatIDR(cl.payoutAmount ?? 0, lang)} @ ${cl.progressCount}/${cl.thresholdCount ?? 10} Goals`}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-slate-500">
                          {isBeneficiary
                            ? `${lang === 'id' ? 'Hak Terima dari' : 'Receivable from'} ${otherClub?.name ?? '—'}`
                            : `${lang === 'id' ? 'Kewajiban ke' : 'Payable to'} ${otherClub?.name ?? '—'}`}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        );
      })()}

      {/* MARKET / BOSMAN / FREE / SHORTLIST LIST — RESPONSIVE MOBILE CARDS + DESKTOP DATA GRID */}
      {tab !== 'FEED' && tab !== 'INCOMING' && tab !== 'LOANS_CLAUSES' && (
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
          {/* MOBILE VIEW (< 768px): Touch-first cards with zero clipping & 44px action buttons */}
          <div className="divide-y divide-slate-800/70 md:hidden">
            {visibleMarketPlayers.map((p) => {
              const club = p.clubId ? career.clubs[p.clubId] : null;
              const lastClub = !club ? getPlayerLastClubInfo(p) : null;
              const scout = getPlayerScoutView(p, career);
              const isQueued = queuedScoutIds.has(p.id);
              const deltaPct = p.lastWeekValue
                ? Math.round(((p.marketValue - p.lastWeekValue) / p.lastWeekValue) * 100)
                : 0;
              const shortlisted = shortlistSet.has(p.id);
              const leagueShort = club
                ? club.worldLeagueId
                  ? getLeagueMeta(club.worldLeagueId)?.shortName ?? TIER_LABELS[club.tier].short
                  : club.asianLeagueId
                  ? ASIAN_LEAGUE_LABELS[club.asianLeagueId].short
                  : TIER_LABELS[club.tier].short
                : 'Free Agent';
              const willingness = userClub
                ? evaluatePlayerWillingness(p, userClub, career, 'PERMANENT')
                : null;
              const interestLabelMap: Record<
                TransferInterestLevel,
                { id: string; en: string; cls: string }
              > = {
                EAGER: { id: 'Sangat Tertarik', en: 'Very Keen', cls: 'text-[#10B981]' },
                INTERESTED: { id: 'Terbuka', en: 'Interested', cls: 'text-[#38BDF8]' },
                HESITANT: { id: 'Ragu', en: 'Hesitant', cls: 'text-amber-300' },
                UNLIKELY: { id: 'Sulit', en: 'Unlikely', cls: 'text-orange-400' },
                REJECTED: { id: 'Menolak', en: 'Unwilling', cls: 'text-red-400' },
              };
              const interestCue = willingness ? interestLabelMap[willingness.level] : null;

              return (
                <div key={`mob-${p.id}`} className="p-3.5 transition-colors active:bg-[#152238]/70">
                  {/* Row 1: Identity + Valuation */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="shrink-0 font-mono text-xs font-bold text-[#38BDF8]">
                          {p.position}
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(p)}
                          className="group inline-flex min-w-0 items-center gap-1 truncate text-left font-display text-sm font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          <span className="truncate">{p.name}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                        </button>
                        {!club && p.isRealDatabasePlayer && (
                          <span className="shrink-0 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                            REAL FA
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                        <span className="font-mono tabular-nums">{p.age}{lang === 'id' ? ' th' : 'y'}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span>{p.nationality}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        {club ? (
                          <button
                            type="button"
                            onClick={() => onInspectClub?.(club.id)}
                            className="truncate text-slate-300 hover:text-[#38BDF8]"
                          >
                            {club.name} ({leagueShort})
                          </button>
                        ) : (
                          <span className="text-[#10B981]">
                            Free Agent{lastClub ? ` · ${lang === 'id' ? 'Eks' : 'Ex-'} ${lastClub.clubName}` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="font-mono text-sm font-bold text-white tabular-nums">
                        {p.clubId ? formatIDR(p.marketValue, lang) : 'Free'}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums">
                        {deltaPct > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-medium text-[#10B981]">
                            <TrendingUp className="h-3 w-3" />+{deltaPct}%
                          </span>
                        ) : deltaPct < 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-medium text-red-400">
                            <TrendingDown className="h-3 w-3" />{deltaPct}%
                          </span>
                        ) : (
                          <span className="text-slate-500">0%</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Scout Rating + Interest + Status */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <FMStarRating stars={scout.caStars} size="xs" />
                      <span className="font-mono tabular-nums">
                        {scout.isExact ? (
                          <>
                            <span className="font-bold text-white">CA {scout.caText}</span>
                            <span className="text-slate-500"> / </span>
                            <span className="text-[#38BDF8]">PA {scout.paText}</span>
                          </>
                        ) : (
                          <span className="text-amber-300">
                            {scout.caText} · {lang === 'id' ? 'Perlu Scout' : 'Unscouted'}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <PlayerStatusCues player={p} lang={lang} />
                      {interestCue && (
                        <span className={`font-medium ${interestCue.cls}`}>
                          {interestCue[lang]}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Row 3: 40px-44px Touch Actions */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1.5">
                    {!scout.isExact && onScoutPlayer && (
                      <button
                        type="button"
                        onClick={() => onScoutPlayer(p.id, false)}
                        disabled={isQueued}
                        className={`gt-pressable inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 text-xs font-medium ${
                          isQueued
                            ? 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#38BDF8]'
                            : 'border-slate-700 bg-[#0A1222] text-slate-200 hover:border-[#38BDF8]'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{isQueued ? (lang === 'id' ? 'Antri' : 'Queued') : 'Scout'}</span>
                      </button>
                    )}
                    {onToggleCompare && (
                      <button
                        type="button"
                        onClick={() => onToggleCompare(p.id)}
                        aria-label={lang === 'id' ? 'Bandingkan' : 'Compare'}
                        className={`gt-pressable flex h-[38px] w-[38px] items-center justify-center rounded-lg border ${
                          compareIds.includes(p.id)
                            ? 'border-[#10B981]/60 bg-[#10B981]/18 text-[#10B981]'
                            : 'border-slate-700 bg-[#0A1222] text-slate-300'
                        }`}
                      >
                        <Scale className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleShortlist(p.id)}
                      aria-label="Shortlist"
                      className={`gt-pressable flex h-[38px] w-[38px] items-center justify-center rounded-lg border ${
                        shortlisted
                          ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                          : 'border-slate-700 bg-[#0A1222] text-slate-300'
                      }`}
                    >
                      <Star className="h-4 w-4" />
                    </button>
                    {p.clubId && p.contractYears <= 1 && onSignBosman && (() => {
                      const alreadyAgreed = preContractIds.has(p.id);
                      const eligibleNow = isBosmanSixMonthEligible(p, career);
                      return (
                        <button
                          type="button"
                          disabled={alreadyAgreed || !eligibleNow}
                          title={
                            !eligibleNow && !alreadyAgreed
                              ? lang === 'id'
                                ? 'Pra-kontrak Bosman dibuka mulai bursa Januari (sisa ≤ 6 bulan).'
                                : 'Bosman pre-contract opens in January (≤ 6 months left).'
                              : undefined
                          }
                          onClick={() => {
                            const res = onSignBosman(p.id);
                            setActionFeedback({
                              ok: res.ok,
                              text: lang === 'id' ? res.messageId : res.messageEn,
                            });
                          }}
                          className="gt-pressable inline-flex min-h-[38px] items-center rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 text-xs font-semibold text-amber-300 disabled:opacity-45"
                        >
                          {alreadyAgreed
                            ? lang === 'id' ? 'Sepakat' : 'Agreed'
                            : !eligibleNow
                            ? lang === 'id' ? 'Buka Jan' : 'Opens Jan'
                            : lang === 'id' ? 'Bosman' : 'Pre-Contract'}
                        </button>
                      );
                    })()}
                    {p.clubId && p.releaseClause > 0 && onTriggerReleaseClause && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = onTriggerReleaseClause(p.id);
                          setActionFeedback({
                            ok: res.ok,
                            text: lang === 'id' ? res.messageId : res.messageEn,
                          });
                        }}
                        className="gt-pressable inline-flex min-h-[38px] items-center rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-3 text-xs font-semibold text-[#38BDF8]"
                      >
                        {lang === 'id' ? 'Klausul' : 'Clause'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onStartNegotiation(p)}
                      className="gt-pressable inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#10B981] px-3.5 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      {p.clubId ? (lang === 'id' ? 'Tawar' : 'Bid') : lang === 'id' ? 'Rekrut' : 'Sign'}
                    </button>
                  </div>
                </div>
              );
            })}
            {marketPlayers.length > visibleLimit && (
              <div className="p-3 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 40)}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-700 bg-[#0A1222] px-4 text-xs font-semibold text-slate-200 hover:border-[#38BDF8] hover:text-[#38BDF8]"
                >
                  {lang === 'id'
                    ? `Muat Lebih Banyak (${visibleLimit}/${marketPlayers.length})`
                    : `Load More (${visibleLimit}/${marketPlayers.length})`}
                </button>
              </div>
            )}
            {marketPlayers.length === 0 && (
              <div className="px-4 py-12 text-center text-xs text-slate-400">
                {lang === 'id'
                  ? 'Belum ada pemain pada kategori ini.'
                  : 'No players found in this category.'}
              </div>
            )}
          </div>

          {/* DESKTOP VIEW (>= 768px): High-density tabular grid with zero header clipping */}
          <div className="hidden w-full overflow-x-auto overscroll-x-contain md:block">
            <table className="w-full min-w-[920px] text-xs">
              <thead className="sticky top-0 z-10 bg-[#0A1120]">
                <tr className="border-b border-slate-800 text-slate-300">
                  <th className="gt-sticky-col-head z-20 min-w-[210px] whitespace-nowrap bg-[#0A1120] px-4 py-2.5 text-left font-medium">
                    {lang === 'id' ? 'Pemain' : 'Player'}
                  </th>
                  <th className="min-w-[160px] whitespace-nowrap px-3 py-2.5 text-left font-medium">
                    {lang === 'id' ? 'Klub & Liga' : 'Club & League'}
                  </th>
                  <th className="w-[54px] whitespace-nowrap px-3 py-2.5 text-left font-medium">Pos</th>
                  <th className="w-[56px] whitespace-nowrap px-3 py-2.5 text-right font-medium">
                    {lang === 'id' ? 'Usia' : 'Age'}
                  </th>
                  <th className="min-w-[140px] whitespace-nowrap px-3 py-2.5 text-left font-medium">
                    {lang === 'id' ? 'Penilaian Scout' : 'Scout Rating'}
                  </th>
                  <th className="min-w-[96px] whitespace-nowrap px-3 py-2.5 text-right font-medium">
                    {lang === 'id' ? 'Valuasi' : 'Value'}
                  </th>
                  <th className="w-[74px] whitespace-nowrap px-3 py-2.5 text-right font-medium">
                    {lang === 'id' ? 'Tren' : 'Trend'}
                  </th>
                  <th className="min-w-[190px] whitespace-nowrap px-4 py-2.5 text-right font-medium">
                    {lang === 'id' ? 'Aksi' : 'Action'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {visibleMarketPlayers.map((p) => {
                  const club = p.clubId ? career.clubs[p.clubId] : null;
                  const lastClub = !club ? getPlayerLastClubInfo(p) : null;
                  const scout = getPlayerScoutView(p, career);
                  const isQueued = queuedScoutIds.has(p.id);
                  const deltaPct = p.lastWeekValue
                    ? Math.round(((p.marketValue - p.lastWeekValue) / p.lastWeekValue) * 100)
                    : 0;
                  const shortlisted = shortlistSet.has(p.id);
                  const leagueShort = club
                    ? club.worldLeagueId
                      ? getLeagueMeta(club.worldLeagueId)?.shortName ?? TIER_LABELS[club.tier].short
                      : club.asianLeagueId
                      ? ASIAN_LEAGUE_LABELS[club.asianLeagueId].short
                      : TIER_LABELS[club.tier].short
                    : 'Free';
                  const willingness = userClub
                    ? evaluatePlayerWillingness(p, userClub, career, 'PERMANENT')
                    : null;
                  const interestLabelMap: Record<
                    TransferInterestLevel,
                    { id: string; en: string; cls: string }
                  > = {
                    EAGER: { id: 'Sangat Tertarik', en: 'Very Keen', cls: 'text-[#10B981]' },
                    INTERESTED: { id: 'Terbuka', en: 'Interested', cls: 'text-[#38BDF8]' },
                    HESITANT: { id: 'Ragu', en: 'Hesitant', cls: 'text-amber-300' },
                    UNLIKELY: { id: 'Sulit', en: 'Unlikely', cls: 'text-orange-400' },
                    REJECTED: { id: 'Menolak', en: 'Unwilling', cls: 'text-red-400' },
                  };
                  const interestCue = willingness ? interestLabelMap[willingness.level] : null;
                  return (
                    <tr key={p.id} className="group h-[48px] transition-colors hover:bg-[#152238]/85">
                      <td className="gt-sticky-col bg-[#0E172A] px-4 transition-colors group-hover:bg-[#152238]">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectPlayer(p)}
                            className="group inline-flex items-center gap-1 text-left font-semibold text-slate-100 transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                          >
                            <span>{p.name}</span>
                            <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                          </button>
                          {!club && p.isRealDatabasePlayer && (
                            <span className="shrink-0 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                              REAL FA
                            </span>
                          )}
                          <PlayerStatusCues player={p} lang={lang} />
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span>{p.nationality}</span>
                          {interestCue && willingness && (
                            <>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span
                                title={lang === 'id' ? willingness.reasonId : willingness.reasonEn}
                                className={`font-medium ${interestCue.cls}`}
                              >
                                {interestCue[lang]}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-3">
                        {club ? (
                          <button
                            onClick={() => onInspectClub?.(club.id)}
                            className="text-left text-slate-200 transition-colors hover:text-[#38BDF8]"
                          >
                            <div className="font-medium">{club.name}</div>
                            <div className="text-[11px] text-slate-400">{leagueShort}</div>
                          </button>
                        ) : (
                          <div>
                            <div className="font-medium text-[#10B981]">Free Agent</div>
                            {lastClub && (
                              <div className="text-[11px] text-slate-400">
                                {lang === 'id' ? 'Eks' : 'Ex-'} {lastClub.clubName} ({lastClub.leagueLabel})
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 font-mono font-semibold text-[#38BDF8]">{p.position}</td>
                      <td className="px-3 text-right font-mono text-slate-200 tabular-nums">{p.age}</td>
                      <td className="px-3">
                        <div className="flex flex-col gap-0.5">
                          <FMStarRating stars={scout.caStars} size="xs" />
                          <div className="font-mono text-[10.5px] tabular-nums">
                            {scout.isExact ? (
                              <>
                                <span className="font-bold text-white">CA {scout.caText}</span>
                                <span className="text-slate-500"> / </span>
                                <span className="text-[#38BDF8]">PA {scout.paText}</span>
                              </>
                            ) : (
                              <span className="text-amber-300">
                                {scout.caText} · {lang === 'id' ? 'Perlu Scout' : 'Unscouted'}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 text-right font-mono font-semibold text-slate-100 tabular-nums">
                        {p.clubId ? formatIDR(p.marketValue, lang) : 'Free'}
                      </td>
                      <td className="px-3 text-right font-mono tabular-nums">
                        {deltaPct > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-medium text-[#10B981]">
                            <TrendingUp className="h-3 w-3" />+{deltaPct}%
                          </span>
                        ) : deltaPct < 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-medium text-red-400">
                            <TrendingDown className="h-3 w-3" />
                            {deltaPct}%
                          </span>
                        ) : (
                          <span className="text-slate-400">0%</span>
                        )}
                      </td>
                      <td className="px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!scout.isExact && onScoutPlayer && (
                            <button
                              onClick={() => onScoutPlayer(p.id, false)}
                              disabled={isQueued}
                              title={lang === 'id' ? 'Kirim Scout (3 Hari)' : 'Assign Scout (3 Days)'}
                              className={`gt-pressable flex h-[30px] w-[30px] items-center justify-center rounded-md border ${
                                isQueued
                                  ? 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#38BDF8]'
                                  : 'border-slate-700 bg-[#0A1222] text-slate-300 hover:border-[#38BDF8] hover:text-[#38BDF8]'
                              }`}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {onToggleCompare && (
                            <button
                              type="button"
                              onClick={() => onToggleCompare(p.id)}
                              aria-label={lang === 'id' ? 'Bandingkan Scout Report' : 'Compare Scout Report'}
                              title={
                                compareIds.includes(p.id)
                                  ? lang === 'id'
                                    ? 'Hapus dari perbandingan'
                                    : 'Remove from comparison'
                                  : lang === 'id'
                                  ? 'Bandingkan Laporan Scout'
                                  : 'Compare Scout Report'
                              }
                              className={`gt-pressable flex h-[30px] w-[30px] items-center justify-center rounded-md border ${
                                compareIds.includes(p.id)
                                  ? 'border-[#10B981]/60 bg-[#10B981]/18 text-[#10B981]'
                                  : 'border-slate-700 bg-[#0A1222] text-slate-300 hover:border-[#10B981] hover:text-[#10B981]'
                              }`}
                            >
                              <Scale className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => onToggleShortlist(p.id)}
                            aria-label="Shortlist"
                            className={`gt-pressable flex h-[30px] w-[30px] items-center justify-center rounded-md border ${
                              shortlisted
                                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                                : 'border-slate-700 bg-[#0A1222] text-slate-300 hover:border-slate-500 hover:text-white'
                            }`}
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                          {p.clubId && p.contractYears <= 1 && onSignBosman && (() => {
                            const alreadyAgreed = preContractIds.has(p.id);
                            const eligibleNow = isBosmanSixMonthEligible(p, career);
                            return (
                              <button
                                type="button"
                                disabled={alreadyAgreed || !eligibleNow}
                                title={
                                  !eligibleNow && !alreadyAgreed
                                    ? lang === 'id'
                                      ? 'Pra-kontrak Bosman dibuka mulai bursa Januari (sisa ≤ 6 bulan).'
                                      : 'Bosman pre-contract opens in January (≤ 6 months left).'
                                    : undefined
                                }
                                onClick={() => {
                                  const res = onSignBosman(p.id);
                                  setActionFeedback({
                                    ok: res.ok,
                                    text: lang === 'id' ? res.messageId : res.messageEn,
                                  });
                                }}
                                className="gt-pressable inline-flex h-[30px] items-center gap-1 whitespace-nowrap rounded-md border border-amber-400/50 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-45"
                              >
                                {alreadyAgreed
                                  ? lang === 'id'
                                    ? 'Sepakat'
                                    : 'Agreed'
                                  : !eligibleNow
                                  ? lang === 'id'
                                    ? 'Buka Jan'
                                    : 'Opens Jan'
                                  : lang === 'id'
                                  ? 'Bosman'
                                  : 'Pre-Contract'}
                              </button>
                            );
                          })()}
                          {p.clubId && p.releaseClause > 0 && onTriggerReleaseClause && (
                            <button
                              type="button"
                              title={`${lang === 'id' ? 'Tebus Klausul:' : 'Release Clause:'} ${formatIDR(p.releaseClause, lang)}`}
                              onClick={() => {
                                const res = onTriggerReleaseClause(p.id);
                                setActionFeedback({
                                  ok: res.ok,
                                  text: lang === 'id' ? res.messageId : res.messageEn,
                                });
                              }}
                              className="gt-pressable inline-flex h-[30px] items-center gap-1 whitespace-nowrap rounded-md border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-2.5 text-[11px] font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/22"
                            >
                              {lang === 'id' ? 'Klausul' : 'Clause'}
                            </button>
                          )}
                          <button
                            onClick={() => onStartNegotiation(p)}
                            className="gt-pressable inline-flex h-[30px] items-center gap-1 whitespace-nowrap rounded-md bg-[#10B981] px-2.5 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399]"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                            {p.clubId ? (lang === 'id' ? 'Tawar' : 'Bid') : lang === 'id' ? 'Rekrut' : 'Sign'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {marketPlayers.length > visibleLimit && (
                  <tr>
                    <td colSpan={8} className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + 40)}
                        className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-700 bg-[#0A1222] px-4 text-xs font-semibold text-slate-200 hover:border-[#38BDF8] hover:text-[#38BDF8]"
                      >
                        {lang === 'id'
                          ? `Muat Lebih Banyak (${visibleLimit}/${marketPlayers.length})`
                          : `Load More (${visibleLimit}/${marketPlayers.length})`}
                      </button>
                    </td>
                  </tr>
                )}
                {marketPlayers.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Belum ada pemain pada kategori ini.'
                        : 'No players found in this category.'}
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
