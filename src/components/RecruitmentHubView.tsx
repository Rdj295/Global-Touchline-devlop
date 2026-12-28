import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useFocusTarget } from '../hooks/useFocusTarget';
import {
  Search,
  Star,
  Eye,
  Flame,
  Inbox,
  Check,
  X,
  ArrowLeftRight,
  Clock,
  Scale,
  FileCheck2,
  Send,
  Zap,
  Crosshair,
  Globe2,
  Plus,
  Pause,
  Play,
  Trash2,
  SlidersHorizontal,
  PhoneCall,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Tag,
  ArrowUpRight,
} from 'lucide-react';
import {
  AgentInquiryReport,
  AsianLeagueId,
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
import { ASIAN_LEAGUE_ORDER } from '../data/globalLeagues';
import { ALL_WORLD_LEAGUES, getLeagueMeta } from '../data/globalLeagues';
import {
  ASIAN_LEAGUE_LABELS,
  formatAnnualWage,
  formatIDR,
  TIER_LABELS,
} from '../i18n/translations';
import {
  FM_ATMOSPHERE_BANNERS,
  SQUAD_ROLE_META,
  STUDIO_OVERLAY_GRADIENT,
} from '../data/visualAssets';
import { getPlayerScoutView } from '../engine/fmEngine';
import {
  buildInitialRegionalKnowledge,
  evaluateRecruitmentFocus,
  getScoutLetterGrade,
  getScoutingPackageMeta,
  SCOUT_REGIONS_META,
  SCOUTING_PACKAGES,
  scorePlayerForFocus,
} from '../engine/clubSystemsEngine';
import {
  analyzeClubSquadNeeds,
  canExecutePlayerDeal,
  deduplicateActiveLoans,
  evaluateDofIncomingBidValuation,
  evaluatePlayerWillingness,
  getClubForeignQuota,
  isPlayerEligibleForDirectLoan,
  isPlayerForeignForClub,
} from '../engine/transferEngine';
import { getPlayerLastClubInfo, OfferToClubsResult } from '../engine/playerProfileEngine';
import {
  analyzeRecruitmentSquadGaps,
  buildPlayerScoutDossier,
  buildSquadRecruitmentAdvisory,
  computeDynamicAskingPrice,
  generateAgentInquiry,
  getShortlistMarketAlerts,
  RECRUITMENT_FOCUS_PRESETS,
} from '../engine/transferEngine';
import { ClubBadge } from './ClubBadge';
import { FMStarRating, PlayerStatusCues } from './FMWidgets';
import { SubTabPanel } from './FMWidgets';

export type RecruitmentHubTab = 'ADVISOR' | 'OVERVIEW' | 'MARKET' | 'SCOUTING' | 'SHORTLIST' | 'DEALS';

type MarketSubFilter = 'ALL_CLUBS' | 'BOSMAN' | 'FREE_AGENTS' | 'FREE_LOAN';
type MarketLeagueFilter =
  | 'ALL'
  | 'EUROPE_ALL'
  | 'ASIA_ALL'
  | 'ID_ALL'
  | LeagueTier
  | AsianLeagueId
  | WorldLeagueId;
type MarketSortKey = 'VALUE' | 'FIT' | 'AGE' | 'CONTRACT';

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
  onOpenCompareModal?: () => void;
  onClearCompare?: () => void;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
}

function getGradeColorClass(grade: string): string {
  if (grade.startsWith('A')) return 'text-[#10B981]';
  if (grade.startsWith('B')) return 'text-[#38BDF8]';
  if (grade.startsWith('C')) return 'text-amber-300';
  return 'text-slate-400';
}

export const RecruitmentHubView: React.FC<RecruitmentHubViewProps> = ({
  career,
  lang,
  initialTab = 'ADVISOR',
  onInspectPlayer,
  onInspectClub,
  onStartNegotiation,
  onToggleShortlist,
  onToggleTransferList,
  onToggleLoanList,
  onScoutPlayer,
  onRecordAgentInquiry,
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
  onSendPlayerOutOnLoan,
  onSignBosman,
  onTriggerReleaseClause,
  compareIds = [],
  onToggleCompare,
  onOpenCompareModal,
  onClearCompare,
  focusTarget,
  onClearFocusTarget,
}) => {
  const userClub = career.clubs[career.userClubId];
  const [hubTab, setHubTab] = useState<RecruitmentHubTab>(() => {
    if (focusTarget === 'incoming-offers-section' || focusTarget === 'deadline-day-section') {
      return 'DEALS';
    }
    if (focusTarget === 'scouting-focuses-section') return 'SCOUTING';
    return initialTab;
  });

  // Sync tab when sidebar switches between 'transfers' and 'scouting', or when focusTarget requests a specific sub-tab
  useEffect(() => {
    if (focusTarget === 'incoming-offers-section' || focusTarget === 'deadline-day-section') {
      setHubTab('DEALS');
    } else if (focusTarget === 'scouting-focuses-section') {
      setHubTab('SCOUTING');
    } else {
      setHubTab(initialTab);
    }
  }, [initialTab, focusTarget]);

  const { getFocusHighlightClass } = useFocusTarget(focusTarget, onClearFocusTarget);

  // Quick Dossier selection (Desktop right pane / Mobile bottom sheet)
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [mobileDossierOpen, setMobileDossierOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Feedback toast inline inside hub
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [cardFeedbackByPlayer, setCardFeedbackByPlayer] = useState<
    Record<string, { ok: boolean; text: string; offersCount?: number }>
  >({});
  const [advisorSection, setAdvisorSection] = useState<'FREE' | 'LOAN_IN' | 'OFF_SCHEME'>('FREE');

  // Market explorer filters
  const [marketSegment, setMarketSegment] = useState<MarketSubFilter>('ALL_CLUBS');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [leagueFilter, setLeagueFilter] = useState<MarketLeagueFilter>('ALL');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionCategory>('ALL');
  const [maxAgeFilter, setMaxAgeFilter] = useState<number>(38);
  const [onlyListed, setOnlyListed] = useState(false);
  const [onlyRealistic, setOnlyRealistic] = useState(false);
  const [onlyRealFreeAgents, setOnlyRealFreeAgents] = useState(false);
  const [sortBy, setSortBy] = useState<MarketSortKey>('VALUE');
  const [visibleLimit, setVisibleLimit] = useState(36);

  // Scouting Focus state
  const focuses = career.recruitmentFocuses ?? [];
  const [selectedFocusId, setSelectedFocusId] = useState<string | null>(focuses[0]?.id ?? null);
  const [createFocusOpen, setCreateFocusOpen] = useState(false);
  const [newFocusName, setNewFocusName] = useState('');
  const [newFocusRegion, setNewFocusRegion] = useState<RecruitmentFocus['region']>('ALL');
  const [newFocusPos, setNewFocusPos] = useState<'ALL' | PositionCategory>('ALL');
  const [newFocusMinAge, setNewFocusMinAge] = useState(17);
  const [newFocusMaxAge, setNewFocusMaxAge] = useState(24);
  const [newFocusMinPa, setNewFocusMinPa] = useState(68);
  const [newFocusMaxBudgetB, setNewFocusMaxBudgetB] = useState(
    Math.max(1.5, Number(((userClub.finances.transferBudget * 1.1) / 1_000_000_000).toFixed(1))),
  );
  const [newFocusPriority, setNewFocusPriority] = useState<'Standard' | 'Top'>('Top');
  const [scoutSubSection, setScoutSubSection] = useState<'FOCUSES' | 'REGIONAL' | 'QUEUE'>('FOCUSES');

  // Shortlist filter
  const [shortlistFilter, setShortlistFilter] = useState<'ALL' | ShortlistPriority | 'EXPIRING'>('ALL');

  // Active Selling (Offer to Clubs) & Loan-Out form state
  const [offerOutPlayerId, setOfferOutPlayerId] = useState<string>('');
  const [offerOutDealType, setOfferOutDealType] = useState<'PERMANENT' | 'LOAN'>('PERMANENT');
  const [offerOutPct, setOfferOutPct] = useState<number>(100);
  const [loanOutPlayerId, setLoanOutPlayerId] = useState<string>('');
  const [loanOutDestClubId, setLoanOutDestClubId] = useState<string>('');
  const [loanOutWageSplit, setLoanOutWageSplit] = useState<number>(60);
  const [loanOutBuyOpt, setLoanOutBuyOpt] = useState<number>(0);

  useEffect(() => {
    setVisibleLimit(36);
  }, [marketSegment, deferredSearch, leagueFilter, posFilter, maxAgeFilter, onlyListed, onlyRealistic, onlyRealFreeAgents, sortBy]);

  // Financial & Foreign Quota summary for Command Strip (single pass reused across all tabs)
  const { wageRoom, foreignCount, maxForeign, ownSeniorSquad, clubAvgCa, userClubNeeds } = useMemo(() => {
    const squad = Object.values(career.players).filter(
      (p) => p.clubId === userClub.id && !p.isAcademy && !p.isTrialist,
    );
    const totalWages = squad.reduce((s, p) => s + p.wageWeekly, 0);
    const quota = getClubForeignQuota(userClub);
    const fCount = squad.filter((p) => isPlayerForeignForClub(p, userClub)).length;
    const avgCa =
      squad.length > 0
        ? [...squad]
            .sort((a, b) => b.ca - a.ca)
            .slice(0, 14)
            .reduce((s, p) => s + p.ca, 0) / Math.min(14, squad.length)
        : 65;
    const needs = analyzeClubSquadNeeds(userClub, career.players, squad);
    return {
      wageRoom: userClub.finances.wageBudgetWeekly - totalWages,
      foreignCount: fCount,
      maxForeign: quota.maxForeign,
      ownSeniorSquad: squad.sort((a, b) => Number(b.transferListed) - Number(a.transferListed) || b.marketValue - a.marketValue),
      clubAvgCa: avgCa,
      userClubNeeds: needs,
    };
  }, [career.players, userClub]);

  const pendingOffers = useMemo(
    () =>
      (career.incomingOffers ?? []).filter(
        (o) =>
          o.status === 'PENDING' &&
          canExecutePlayerDeal(career.players[o.playerId], userClub.id, career),
      ),
    [career, userClub.id],
  );
  const directLoanableSquad = useMemo(
    () =>
      ownSeniorSquad.filter((pl) => isPlayerEligibleForDirectLoan(pl, userClub.id, career)),
    [ownSeniorSquad, userClub.id, career],
  );
  const activeLoans = useMemo(() => {
    const deduped = deduplicateActiveLoans(career.activeLoans, career.players);
    const seen = new Set<string>();
    return deduped.filter((l) => {
      if (l.status !== 'ACTIVE') return false;
      if (l.fromClubId !== userClub.id && l.toClubId !== userClub.id) return false;
      if (seen.has(l.playerId)) return false;
      const p = career.players[l.playerId];
      if (!p || (!p.isLoanedOut && !p.loanedFromClubId)) return false;
      seen.add(l.playerId);
      return true;
    });
  }, [career.activeLoans, career.players, userClub.id]);
  const shortlistSet = useMemo(() => new Set(career.shortlistIds), [career.shortlistIds]);
  const preContractIds = useMemo(
    () => new Set((career.preContracts ?? []).map((pc) => pc.playerId)),
    [career.preContracts],
  );
  const queuedScoutMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of career.scoutAssignments ?? []) {
      m.set(a.playerId, a.daysRemaining);
    }
    return m;
  }, [career.scoutAssignments]);

  // Overview analytics: Squad Gaps, Recruitment & Scheme Advisory, Top Recommendations, Shortlist Alerts
  const squadGaps = useMemo(
    () => analyzeRecruitmentSquadGaps(career, ownSeniorSquad, clubAvgCa),
    [career, ownSeniorSquad, clubAvgCa],
  );
  const shortlistAlerts = useMemo(
    () => (hubTab === 'OVERVIEW' || hubTab === 'SHORTLIST' ? getShortlistMarketAlerts(career) : []),
    [career, hubTab],
  );
  const recruitmentAdvisory = useMemo(
    () => buildSquadRecruitmentAdvisory(career, userClubNeeds, ownSeniorSquad, squadGaps),
    [career, userClubNeeds, ownSeniorSquad, squadGaps],
  );
  const totalAdvisoryCount =
    recruitmentAdvisory.freeTargets.length +
    recruitmentAdvisory.loanInTargets.length +
    recruitmentAdvisory.offSchemePlayers.length;

  const topRecommendations = useMemo(() => {
    if (hubTab !== 'OVERVIEW') return [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const f of focuses) {
      if (!f.active) continue;
      const list = f.matchedPlayerIds.length > 0 ? f.matchedPlayerIds : evaluateRecruitmentFocus(f, career);
      for (const id of list) {
        if (!seen.has(id)) {
          seen.add(id);
          ids.push(id);
        }
      }
    }
    // Fallback pool if no focuses active yet
    if (ids.length < 6) {
      const extras = Object.values(career.players)
        .filter((p) => p.clubId !== userClub.id && !p.isAcademy && p.marketValue <= userClub.finances.transferBudget * 1.25)
        .sort((a, b) => b.dynamicPa - a.dynamicPa || b.ca - a.ca)
        .slice(0, 12);
      for (const p of extras) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          ids.push(p.id);
        }
      }
    }
    return ids
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p && p.clubId !== userClub.id))
      .map((p) => ({ player: p, dossier: buildPlayerScoutDossier(p, career, userClubNeeds) }))
      .sort((a, b) => b.dossier.scoutScore - a.dossier.scoutScore)
      .slice(0, 8);
  }, [hubTab, focuses, career, userClub, userClubNeeds]);

  // Pre-index non-user senior players lazily ONLY when Market tab is open
  const indexedPool = useMemo(() => {
    if (hubTab !== 'MARKET') return [];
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
  }, [hubTab, career.players, career.userClubId, career.clubs]);

  const marketPlayers = useMemo(() => {
    if (hubTab !== 'MARKET' || indexedPool.length === 0) return [];
    const q = deferredSearch.trim().toLowerCase();
    const matched: Player[] = [];
    for (let i = 0; i < indexedPool.length; i++) {
      const entry = indexedPool[i];
      const { p } = entry;
      if (marketSegment === 'BOSMAN' && (p.clubId === null || p.contractYears > 1)) continue;
      if (marketSegment === 'FREE_AGENTS' && p.clubId !== null) continue;
      if (marketSegment === 'FREE_LOAN' && p.clubId !== null && !p.loanListed) continue;
      if (marketSegment === 'ALL_CLUBS' && p.clubId === null) continue;
      if (onlyRealFreeAgents && !(p.clubId === null && p.isRealDatabasePlayer)) continue;
      if (p.age > maxAgeFilter) continue;
      if (marketSegment !== 'FREE_AGENTS' && onlyListed && !p.transferListed && !p.loanListed) continue;
      if (posFilter !== 'ALL' && entry.posCat !== posFilter) continue;
      if (leagueFilter !== 'ALL' && marketSegment === 'ALL_CLUBS') {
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
          // match
        } else if (c.asianLeagueId && leagueFilter === c.asianLeagueId) {
          // match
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
      if (onlyRealistic) {
        const w = evaluatePlayerWillingness(p, userClub, career, 'PERMANENT', userClubNeeds);
        if (w.level === 'REJECTED') continue;
      }
      matched.push(p);
    }

    if (sortBy === 'AGE') {
      matched.sort((a, b) => a.age - b.age || b.dynamicPa - a.dynamicPa);
    } else if (sortBy === 'CONTRACT') {
      matched.sort((a, b) => a.contractYears - b.contractYears || b.marketValue - a.marketValue);
    } else if (sortBy === 'FIT') {
      matched.sort((a, b) => b.ca - a.ca || b.dynamicPa - a.dynamicPa);
    } else if (marketSegment === 'FREE_AGENTS') {
      matched.sort(
        (a, b) =>
          Number(Boolean(b.isRealDatabasePlayer)) - Number(Boolean(a.isRealDatabasePlayer)) ||
          b.ca - a.ca ||
          b.dynamicPa - a.dynamicPa,
      );
    } else {
      matched.sort((a, b) => b.marketValue - a.marketValue || b.ca - a.ca);
    }
    const capped = matched.slice(0, 140);
    if (sortBy === 'FIT') {
      return capped
        .map((p) => ({ p, fit: buildPlayerScoutDossier(p, career, userClubNeeds).tacticalFitPct }))
        .sort((a, b) => b.fit - a.fit)
        .map((x) => x.p);
    }
    return capped;
  }, [
    hubTab,
    indexedPool,
    career,
    userClub,
    userClubNeeds,
    marketSegment,
    deferredSearch,
    leagueFilter,
    posFilter,
    maxAgeFilter,
    onlyListed,
    onlyRealistic,
    onlyRealFreeAgents,
    sortBy,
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

  // Active Scout Focus candidates
  const pkgMeta = getScoutingPackageMeta(career.scoutingPackage);
  const regionalKnowledge = career.regionalKnowledge ?? buildInitialRegionalKnowledge(userClub);
  const regionalAssignments = career.regionalScoutAssignments ?? [];
  const playerAssignments = career.scoutAssignments ?? [];

  const activeFocus = useMemo(
    () => focuses.find((f) => f.id === selectedFocusId) ?? focuses[0] ?? null,
    [focuses, selectedFocusId],
  );

  const activeFocusCandidates = useMemo(() => {
    if (hubTab !== 'SCOUTING' || !activeFocus) return [];
    const ids =
      activeFocus.matchedPlayerIds.length > 0
        ? activeFocus.matchedPlayerIds
        : evaluateRecruitmentFocus(activeFocus, career);
    return ids
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p && p.clubId !== career.userClubId))
      .map((p) => {
        const score = scorePlayerForFocus(p, activeFocus, career, Math.max(52, userClubNeeds.top11AvgCa));
        const dossier = buildPlayerScoutDossier(p, career, userClubNeeds);
        return { player: p, score, grade: getScoutLetterGrade(score), dossier };
      });
  }, [hubTab, activeFocus, career, userClubNeeds]);

  // Unified Smart Shortlist
  const shortlistEntries = useMemo(() => {
    if (hubTab !== 'SHORTLIST') return [];
    const metaMap = career.shortlistMeta ?? {};
    const alertByPlayer = new Map(shortlistAlerts.map((a) => [a.playerId, a]));
    return career.shortlistIds
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p))
      .map((p) => ({
        player: p,
        priority: (metaMap[p.id]?.priority ?? 'Watch') as ShortlistPriority,
        addedDate: metaMap[p.id]?.addedDate ?? career.currentDate,
        alert: alertByPlayer.get(p.id) ?? null,
        dossier: buildPlayerScoutDossier(p, career, userClubNeeds),
      }))
      .filter((item) => {
        if (shortlistFilter === 'ALL') return true;
        if (shortlistFilter === 'EXPIRING') return item.player.contractYears <= 1 || item.player.clubId === null;
        return item.priority === shortlistFilter;
      })
      .sort((a, b) => {
        const rank = { Primary: 0, Watch: 1, Backup: 2 };
        return rank[a.priority] - rank[b.priority] || b.dossier.scoutScore - a.dossier.scoutScore;
      });
  }, [hubTab, career, shortlistAlerts, shortlistFilter, userClubNeeds]);

  // Selected Dossier Player
  const selectedPlayer = useMemo(() => {
    if (selectedPlayerId && career.players[selectedPlayerId]) {
      return career.players[selectedPlayerId];
    }
    if (hubTab === 'MARKET' && visibleMarketPlayers[0]) return visibleMarketPlayers[0];
    if (hubTab === 'SHORTLIST' && shortlistEntries[0]) return shortlistEntries[0].player;
    if (hubTab === 'ADVISOR' && recruitmentAdvisory.freeTargets[0]) return recruitmentAdvisory.freeTargets[0].player;
    if (topRecommendations[0]) return topRecommendations[0].player;
    return null;
  }, [selectedPlayerId, career.players, hubTab, visibleMarketPlayers, shortlistEntries, recruitmentAdvisory, topRecommendations]);

  const selectedDossier = useMemo(
    () => (selectedPlayer ? buildPlayerScoutDossier(selectedPlayer, career, userClubNeeds) : null),
    [selectedPlayer, career, userClubNeeds],
  );

  const selectedAgentReport = selectedPlayer
    ? career.agentInquiries?.[selectedPlayer.id] ?? null
    : null;

  const resolvePlayer = (playerId?: string, playerName?: string): Player | null => {
    if (playerId && career.players[playerId]) return career.players[playerId];
    if (playerName) {
      const needle = playerName.trim().toLowerCase();
      const matched = Object.values(career.players).find((pl) => pl.name.toLowerCase() === needle);
      if (matched) return matched;
    }
    return null;
  };

  const openQuickDossier = (player: Player) => {
    setSelectedPlayerId(player.id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDossierOpen(true);
    }
  };

  const handleAskAgentQuick = (player: Player) => {
    const report = generateAgentInquiry(player, career);
    onRecordAgentInquiry?.(report);
    setActionFeedback({
      ok: report.willingnessLevel !== 'REJECTED',
      text:
        lang === 'id'
          ? `Info agen ${player.name}: ${report.agentMoodId}`
          : `${player.name}'s agent: ${report.agentMoodEn}`,
    });
  };

  const handleSubmitNewFocus = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackName =
      newFocusName.trim() ||
      (lang === 'id'
        ? `Fokus ${newFocusPos === 'ALL' ? 'Skuad' : newFocusPos} U-${newFocusMaxAge}`
        : `${newFocusPos === 'ALL' ? 'Squad' : newFocusPos} U-${newFocusMaxAge} Focus`);
    onCreateFocus({
      name: fallbackName,
      region: newFocusRegion,
      posCategory: newFocusPos,
      minAge: Math.min(newFocusMinAge, newFocusMaxAge),
      maxAge: Math.max(newFocusMinAge, newFocusMaxAge),
      maxBudget: Math.round(newFocusMaxBudgetB * 1_000_000_000),
      minPotential: newFocusMinPa,
      priority: newFocusPriority,
      active: true,
    });
    setNewFocusName('');
    setCreateFocusOpen(false);
    setActionFeedback({
      ok: true,
      text: lang === 'id' ? `Fokus scout "${fallbackName}" diaktifkan.` : `Recruitment focus "${fallbackName}" created.`,
    });
  };

  const handleSubmitOfferOut = () => {
    if (!onOfferToClubs || !offerOutPlayerId) return;
    const pl = career.players[offerOutPlayerId];
    if (!pl) return;
    const ask = Math.max(
      25_000_000,
      Math.round(((pl.marketValue * offerOutPct) / 100) / 25_000_000) * 25_000_000,
    );
    const res = onOfferToClubs(offerOutPlayerId, ask, offerOutDealType);
    setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
  };

  const deadlineHour = career.deadlineDayHour ?? 10;
  const deadlineHoursLeft = Math.max(0, 23 - deadlineHour);

  const destinationClubsForLoan = useMemo(
    () =>
      hubTab !== 'DEALS'
        ? []
        : Object.values(career.clubs)
            .filter((c) => c.id !== userClub.id)
            .sort((a, b) => Math.abs(a.reputation - (userClub.reputation - 8)) - Math.abs(b.reputation - (userClub.reputation - 8)))
            .slice(0, 32),
    [hubTab, career.clubs, userClub.id, userClub.reputation],
  );

  // Reusable Quick Scout Dossier renderer (used in Desktop Right Column AND Mobile Bottom Sheet)
  const renderDossierContent = (player: Player, isMobileSheet = false) => {
    const dossier =
      selectedDossier && selectedDossier.playerId === player.id
        ? selectedDossier
        : buildPlayerScoutDossier(player, career, userClubNeeds);
    const scoutView = getPlayerScoutView(player, career, clubAvgCa);
    const pClub = player.clubId ? career.clubs[player.clubId] : null;
    const agentRep = career.agentInquiries?.[player.id] ?? null;
    const queuedDays = queuedScoutMap.get(player.id);
    const isShortlisted = shortlistSet.has(player.id);
    const isCompared = compareIds.includes(player.id);
    const isBosmanEligible = Boolean(pClub && player.contractYears <= 1 && !preContractIds.has(player.id));

    const keyAttrs: Array<{ key: string; label: string; val: number }> =
      player.position === 'GK'
        ? [
            { key: 'ref', label: 'REF', val: player.attributes.reflexes },
            { key: 'han', label: 'HAN', val: player.attributes.handling },
            { key: 'aer', label: 'AER', val: player.attributes.aerial },
            { key: 'dis', label: 'DIS', val: player.attributes.distribution },
            { key: 'pos', label: 'POS', val: player.attributes.positioning },
            { key: 'dec', label: 'DEC', val: player.attributes.decisions },
          ]
        : [
            { key: 'pac', label: 'PAC', val: player.attributes.pace },
            { key: 'pas', label: 'PAS', val: player.attributes.passing },
            { key: 'dri', label: 'DRI', val: player.attributes.dribbling },
            { key: 'fin', label: 'FIN', val: player.attributes.finishing },
            { key: 'tac', label: 'TAC', val: player.attributes.tackling },
            { key: 'vis', label: 'VIS', val: player.attributes.vision },
          ];

    return (
      <div className="flex flex-col gap-3.5 text-xs">
        {/* Header Identity */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onInspectPlayer(player)}
                className="truncate font-display text-base font-bold text-white hover:text-[#38BDF8] text-left"
              >
                {player.name}
              </button>
              <span className={`font-mono text-sm font-bold ${getGradeColorClass(dossier.grade)}`}>
                {dossier.grade}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-400">
              <span className="font-mono font-semibold text-[#38BDF8]">{player.position}</span>
              <span>·</span>
              <span className="font-mono tabular-nums">{player.age} {lang === 'id' ? 'th' : 'y'}</span>
              <span>·</span>
              <span>{player.nationality}</span>
              <span>·</span>
              <span className="truncate text-slate-300">
                {pClub ? pClub.name : lang === 'id' ? 'Bebas Transfer' : 'Free Agent'}
              </span>
            </div>
          </div>
          {isMobileSheet && (
            <button
              type="button"
              onClick={() => setMobileDossierOpen(false)}
              aria-label="Close dossier"
              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#070D1A] text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Fog of War Knowledge Progress + Scout Actions */}
        <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">
              {lang === 'id' ? scoutView.tierLabelId : scoutView.tierLabelEn}
            </span>
            <span className="font-mono font-bold text-[#38BDF8] tabular-nums">{scoutView.knowledge}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${scoutView.knowledge >= 80 ? 'bg-[#10B981]' : 'bg-[#38BDF8]'}`}
              style={{ width: `${scoutView.knowledge}%` }}
            />
          </div>
          {(scoutView.paNeedsScouting || scoutView.knowledge < 80) && onScoutPlayer && (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={queuedDays !== undefined}
                onClick={() =>
                  onScoutPlayer(
                    player.id,
                    false,
                    scoutView.paNeedsScouting && player.age <= 21 ? 'POTENTIAL' : 'GENERAL',
                  )
                }
                className="flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20 disabled:opacity-50"
              >
                <Eye className="h-3.5 w-3.5" />
                {queuedDays !== undefined
                  ? lang === 'id'
                    ? `Dipantau (${queuedDays} hr)`
                    : `Scouting (${queuedDays}d)`
                  : scoutView.paNeedsScouting && player.age <= 21
                  ? lang === 'id'
                    ? 'Tugaskan Pemantauan Potensi'
                    : 'Scout Potential (5–7d)'
                  : lang === 'id'
                  ? 'Pantau Scout'
                  : 'Assign Scout'}
              </button>
              <button
                type="button"
                onClick={() => onScoutPlayer(player.id, true)}
                className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#10B981] hover:bg-emerald-500/20 whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Cepat' : 'Instant'}
              </button>
            </div>
          )}
        </div>

        {/* Core Scout Metrics: CA/PA, Tactical Fit, Best Role, Asking Range */}
        <div className="grid grid-cols-2 gap-2.5 border-y border-slate-800/90 py-3 font-mono tabular-nums">
          <div>
            <div className="flex items-center gap-1.5 font-sans text-[10px] text-slate-400">
              <span>CA / PA</span>
              {scoutView.isWonderkidRevealed && (
                <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                  ★ Wonderkid
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs font-bold text-white">
              <span>{scoutView.caText}</span>
              <span className="text-slate-600">/</span>
              <span className={scoutView.paNeedsScouting ? 'text-amber-300' : 'text-[#10B981]'}>
                {scoutView.paText}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <FMStarRating stars={scoutView.caStars} size="xs" />
              {!scoutView.paNeedsScouting && (
                <span className="font-sans text-[9.5px] text-slate-500">
                  JP {scoutView.scoutJudgingRating}/20
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="font-sans text-[10px] text-slate-400">
              {lang === 'id' ? 'Kecocokan Taktik' : 'Tactical Fit'}
            </div>
            <div
              className={`mt-0.5 text-sm font-bold ${
                dossier.tacticalFitPct >= 78
                  ? 'text-[#10B981]'
                  : dossier.tacticalFitPct >= 62
                  ? 'text-[#38BDF8]'
                  : 'text-amber-300'
              }`}
            >
              {dossier.tacticalFitPct}%
            </div>
            <div className="truncate font-sans text-[10.5px] text-slate-300">{dossier.bestRole}</div>
          </div>
          <div>
            <div className="font-sans text-[10px] text-slate-400">
              {lang === 'id' ? 'Estimasi Harga' : 'Est. Asking Fee'}
            </div>
            <div className="mt-0.5 text-xs font-bold text-slate-100">
              {dossier.priceEstimate.askingPrice === 0
                ? lang === 'id'
                  ? 'Gratis'
                  : 'Free'
                : `${formatIDR(dossier.priceEstimate.askingMin, lang)}–${formatIDR(dossier.priceEstimate.askingMax, lang)}`}
            </div>
          </div>
          <div>
            <div className="font-sans text-[10px] text-slate-400">
              {lang === 'id' ? 'Kontrak & Kuota' : 'Contract & Quota'}
            </div>
            <div className="mt-0.5 text-xs font-semibold text-slate-200">
              {pClub ? `${player.contractYears} ${lang === 'id' ? 'th' : 'yr'}` : 'Free'}
              {dossier.foreignImpact.isForeign && (
                <span className={dossier.foreignImpact.wouldExceed ? ' text-red-400' : ' text-amber-300'}>
                  {' '}· {lang === 'id' ? 'Asing' : 'Foreign'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Semi-Realistic Attribute Ranges */}
        <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
          {keyAttrs.map((a) => (
            <div
              key={a.key}
              className="flex items-center justify-between rounded border border-slate-800/80 bg-[#070D1A] px-2 py-1"
            >
              <span className="text-[10px] text-slate-400">{a.label}</span>
              <span className="font-bold text-slate-100">{scoutView.maskAttribute(a.val, a.key)}</span>
            </div>
          ))}
        </div>

        {/* Pro / Con & Risk Bullets */}
        <div className="space-y-2">
          {(lang === 'id' ? dossier.prosId : dossier.prosEn).length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                {lang === 'id' ? 'Keunggulan Scout' : 'Scout Strengths'}
              </div>
              {(lang === 'id' ? dossier.prosId : dossier.prosEn).map((line, i) => (
                <div key={i} className="text-[11px] leading-snug text-slate-200">
                  + {line}
                </div>
              ))}
            </div>
          )}
          {(lang === 'id' ? dossier.consId : dossier.consEn).length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                {lang === 'id' ? 'Catatan & Risiko' : 'Weaknesses & Risks'}
              </div>
              {(lang === 'id' ? dossier.consId : dossier.consEn).map((line, i) => (
                <div key={i} className="text-[11px] leading-snug text-slate-300">
                  − {line}
                </div>
              ))}
            </div>
          )}
          {(lang === 'id' ? dossier.riskNotesId : dossier.riskNotesEn).map((line, i) => (
            <div key={i} className="text-[11px] text-slate-400">
              · {line}
            </div>
          ))}
        </div>

        {/* Inline Agent Inquiry Result (if queried) */}
        {agentRep && (
          <div className="rounded-lg border border-[#38BDF8]/35 bg-[#091829] p-2.5 space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#38BDF8]">
                {lang === 'id' ? 'Info Agen' : 'Agent Intel'}
              </span>
              <span className="font-mono text-slate-200 tabular-nums">
                {formatAnnualWage(agentRep.wageMin, lang)}–{formatAnnualWage(agentRep.wageMax, lang)}
              </span>
            </div>
            <div className="text-[11px] text-slate-200">
              {lang === 'id' ? agentRep.agentMoodId : agentRep.agentMoodEn}
            </div>
            <div className="text-[10.5px] text-slate-400">
              {lang === 'id' ? 'Peran Min:' : 'Min Role:'} {SQUAD_ROLE_META[agentRep.minSquadRole][lang]}
              {agentRep.rivalClubs.length > 0 && (
                <span className="text-amber-300">
                  {' '}· {lang === 'id' ? 'Rival:' : 'Rivals:'} {agentRep.rivalClubs.map((r) => r.clubName).join(', ')}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Primary Action Bar (Touch-Friendly >= 44px on mobile) */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setMobileDossierOpen(false);
              onStartNegotiation(player);
            }}
            className="col-span-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399]"
          >
            <ArrowLeftRight className="h-4 w-4" />
            {pClub
              ? lang === 'id'
                ? 'Ajukan Tawaran / Negosiasi'
                : 'Make Offer / Negotiate'
              : lang === 'id'
              ? 'Tawarkan Kontrak Gratis'
              : 'Offer Free Contract'}
          </button>
          <button
            type="button"
            onClick={() => handleAskAgentQuick(player)}
            className="flex min-h-[42px] items-center justify-center gap-1 rounded-lg border border-[#38BDF8]/45 bg-[#38BDF8]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            {lang === 'id' ? 'Tanya Agen' : 'Ask Agent'}
          </button>
          <button
            type="button"
            onClick={() => onToggleShortlist(player.id)}
            className={`flex min-h-[42px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              isShortlisted
                ? 'border-amber-400/50 bg-amber-500/12 text-amber-300'
                : 'border-slate-700 bg-[#070D1A] text-slate-200 hover:border-slate-500'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-amber-400 text-amber-400' : ''}`} />
            {isShortlisted ? 'Shortlist' : lang === 'id' ? '+ Shortlist' : '+ Shortlist'}
          </button>
          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(player.id)}
              className={`flex min-h-[40px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                isCompared
                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                  : 'border-slate-700 bg-[#070D1A] text-slate-300 hover:text-white'
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              {isCompared ? (lang === 'id' ? 'Dibandingkan' : 'Comparing') : lang === 'id' ? 'Bandingkan' : 'Compare'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileDossierOpen(false);
              onInspectPlayer(player);
            }}
            className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-slate-500"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            {lang === 'id' ? 'Profil Penuh' : 'Full Profile'}
          </button>
          {isBosmanEligible && onSignBosman && (
            <button
              type="button"
              onClick={() => {
                const res = onSignBosman(player.id);
                setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
              }}
              className="col-span-2 flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/12 px-3 py-1.5 text-[11px] font-semibold text-[#10B981] hover:bg-emerald-500/20"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              {lang === 'id' ? 'Ajukan Pra-Kontrak Bosman (Gratis)' : 'Offer Bosman Pre-Contract (Free)'}
            </button>
          )}
          {pClub && player.releaseClause > 0 && onTriggerReleaseClause && (
            <button
              type="button"
              onClick={() => {
                const res = onTriggerReleaseClause(player.id);
                setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
              }}
              className="col-span-2 flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-amber-300 hover:bg-amber-500/18 tabular-nums"
            >
              {lang === 'id' ? 'Tebus Klausul Rilis' : 'Trigger Release Clause'} ({formatIDR(player.releaseClause, lang)})
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Compact Recruitment Command Strip with Scouting War Room Backdrop */}
      <div className="relative shrink-0 space-y-1.5 overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] px-2.5 py-2 sm:px-3">
        <img
          src={FM_ATMOSPHERE_BANNERS.scoutingRoom}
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
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-white sm:text-base">
              {lang === 'id' ? 'Pusat Rekrutmen & Scout' : 'Recruitment & Scouting Hub'}
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
              <span>
                {lang === 'id' ? 'Budget' : 'Budget'}{' '}
                <strong className="text-[#10B981]">
                  {formatIDR(userClub.finances.transferBudget, lang)}
                </strong>
              </span>
              <span className="text-slate-600">·</span>
              <span>
                {lang === 'id' ? 'Gaji' : 'Wage'}{' '}
                <strong className={wageRoom >= 0 ? 'text-[#38BDF8]' : 'text-red-400'}>
                  {formatAnnualWage(wageRoom, lang)}
                </strong>
              </span>
              <span className="text-slate-600">·</span>
              <span>
                {lang === 'id' ? 'Asing' : 'Foreign'}{' '}
                <strong className={foreignCount >= maxForeign ? 'text-amber-300' : 'text-slate-100'}>
                  {foreignCount}/{maxForeign}
                </strong>
              </span>
              <span className="text-slate-600">·</span>
              <span
                className={
                  career.deadlineDayActive
                    ? 'font-bold text-amber-300'
                    : career.transferWindowOpen
                    ? 'text-[#10B981]'
                    : 'text-slate-400'
                }
              >
                {career.deadlineDayActive
                  ? `Deadline Day ${String(deadlineHour).padStart(2, '0')}:00`
                  : career.transferWindowOpen
                  ? lang === 'id'
                    ? 'Bursa Buka'
                    : 'Window Open'
                  : lang === 'id'
                  ? 'Bursa Tutup'
                  : 'Window Closed'}
              </span>
            </div>
          </div>

          {/* Compare Radar Launcher when 2+ players selected */}
          {compareIds.length > 0 && (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenCompareModal}
                disabled={compareIds.length < 2}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-50 whitespace-nowrap"
              >
                <Scale className="h-3.5 w-3.5" />
                {lang === 'id' ? `Bandingkan (${compareIds.length})` : `Compare (${compareIds.length})`}
              </button>
              {onClearCompare && (
                <button
                  type="button"
                  onClick={onClearCompare}
                  aria-label="Clear compare"
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-700 bg-[#070D1A] text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* 6 Clean Segmented Workspace Tabs */}
        <div className="relative z-10 flex items-center gap-1 overflow-x-auto rounded-lg bg-[#070D1A]/90 p-1 no-scrollbar">
          {(
            [
              ['ADVISOR', lang === 'id' ? 'Saran & Skema' : 'Advisor', totalAdvisoryCount],
              ['OVERVIEW', lang === 'id' ? 'Ringkasan' : 'Overview', squadGaps.filter((g) => g.severity === 'CRITICAL').length],
              ['MARKET', lang === 'id' ? 'Bursa Pemain' : 'Market', 0],
              ['SCOUTING', lang === 'id' ? 'Pusat Scout' : 'Scouting', playerAssignments.length],
              ['SHORTLIST', 'Shortlist', career.shortlistIds.length],
              ['DEALS', lang === 'id' ? 'Transaksi' : 'Deals', pendingOffers.length + (career.deadlineDayActive ? 1 : 0)],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              onClick={() => setHubTab(id)}
              className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                hubTab === id
                  ? 'bg-[#152238] text-[#10B981]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{label}</span>
              {count > 0 && (
                <span className="font-mono text-[10px] font-bold text-[#38BDF8] tabular-nums">
                  ({count})
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Action Feedback Banner */}
      {actionFeedback && (
        <div
          className={`flex shrink-0 items-center justify-between gap-3 rounded-lg border px-3 py-1.5 text-xs ${
            actionFeedback.ok
              ? 'border-[#10B981]/45 bg-[#08221A] text-emerald-200'
              : 'border-amber-500/45 bg-amber-950/35 text-amber-200'
          }`}
        >
          <span>{actionFeedback.text}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Scrollable Content Viewport */}
      <div className="space-y-4">
        <SubTabPanel panelKey={hubTab}>
          {/* ============================================================== */}
          {/* TAB 0: RECRUITMENT & SCHEME ADVISOR (FREE / LOAN IN / SELL-LOAN) */}
          {/* ============================================================== */}
          {hubTab === 'ADVISOR' && (
            <div className="space-y-2.5 pb-4 sm:space-y-3.5">
              {/* Advisor Header + 3-Category Segmented Switcher */}
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-2.5 sm:p-3.5 space-y-2.5 sm:space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id'
                        ? `Rekomendasi Rekrutmen & Skema · ${userClub.tactics.formation}`
                        : `Recruitment & Scheme Advisor · ${userClub.tactics.formation}`}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Target bebas transfer & Bosman, opsi pinjaman realistis, serta pemain skuad yang di luar skema formasi.'
                        : 'Free agent & Bosman targets, realistic loan-in options, and own squad players outside your active formation.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHubTab('MARKET')}
                    className="shrink-0 text-xs font-semibold text-[#38BDF8] hover:underline whitespace-nowrap"
                  >
                    {lang === 'id' ? 'Bursa Penuh →' : 'Full Market →'}
                  </button>
                </div>

                {/* 3 Segmented Category Buttons */}
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setAdvisorSection('FREE')}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                      advisorSection === 'FREE'
                        ? 'border-[#10B981]/60 bg-[#08221A] text-white'
                        : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">
                        {lang === 'id' ? 'Rekrut Gratis' : 'Free Signings'}
                      </div>
                      <div className="truncate text-[10.5px] text-slate-400">
                        {lang === 'id' ? 'Free Agent & Bosman' : 'Free Agents & Bosman'}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#10B981]/15 px-2 py-0.5 font-mono text-xs font-bold text-[#10B981] tabular-nums">
                      {recruitmentAdvisory.freeTargets.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdvisorSection('LOAN_IN')}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                      advisorSection === 'LOAN_IN'
                        ? 'border-[#38BDF8]/60 bg-[#091829] text-white'
                        : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">
                        {lang === 'id' ? 'Saran Pinjam' : 'Loan-In Targets'}
                      </div>
                      <div className="truncate text-[10.5px] text-slate-400">
                        {lang === 'id' ? 'Pinjam hemat & cocok taktik' : 'Tactical loan reinforcements'}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#38BDF8]/15 px-2 py-0.5 font-mono text-xs font-bold text-[#38BDF8] tabular-nums">
                      {recruitmentAdvisory.loanInTargets.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdvisorSection('OFF_SCHEME')}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                      advisorSection === 'OFF_SCHEME'
                        ? 'border-amber-400/60 bg-amber-950/35 text-white'
                        : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">
                        {lang === 'id' ? 'Jual / Loan Luar Skema' : 'Sell / Loan Out'}
                      </div>
                      <div className="truncate text-[10.5px] text-slate-400">
                        {lang === 'id' ? 'Skuad tak masuk formasi' : 'Off-scheme & surplus squad'}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-300 tabular-nums">
                      {recruitmentAdvisory.offSchemePlayers.length}
                    </span>
                  </button>
                </div>
              </div>

              {/* SUB-VIEW 1: FREE SIGNINGS (FREE AGENTS + BOSMAN) */}
              {advisorSection === 'FREE' && (
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#10B981]">
                      {lang === 'id'
                        ? 'Saran Rekrutmen Gratis (Bebas Transfer & Kontrak Habis)'
                        : 'Recommended Free Signings (Free Agents & Bosman)'}
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setMarketSegment('BOSMAN');
                        setHubTab('MARKET');
                      }}
                      className="text-[11px] font-semibold text-[#38BDF8] hover:underline"
                    >
                      {lang === 'id' ? 'Lihat Semua Bosman →' : 'Browse All Bosman →'}
                    </button>
                  </div>

                  {recruitmentAdvisory.freeTargets.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-4 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Belum ada pemain bebas transfer atau Bosman yang realistis untuk level klub saat ini.'
                        : 'No realistic free agent or Bosman targets match your club profile right now.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {recruitmentAdvisory.freeTargets.map((item) => {
                        const { player } = item;
                        const sv = getPlayerScoutView(player, career, clubAvgCa);
                        const pClub = player.clubId ? career.clubs[player.clubId] : null;
                        const isShortlisted = shortlistSet.has(player.id);
                        const isPreSigned = preContractIds.has(player.id);
                        return (
                          <div
                            key={player.id}
                            className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-800 bg-[#070D1A] p-3"
                          >
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(player)}
                                  className="group min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className={`shrink-0 font-mono text-xs font-bold ${getGradeColorClass(item.grade)}`}>
                                      {item.grade}
                                    </span>
                                    <span className="truncate font-display text-sm font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                      {player.name}
                                    </span>
                                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                    <span className="font-semibold text-[#38BDF8]">{player.position}</span>
                                    <span>·</span>
                                    <span>{player.age} {lang === 'id' ? 'th' : 'y'}</span>
                                    <span>·</span>
                                    <span>CA {sv.caText}</span>
                                    <span>·</span>
                                    <span className="text-[#10B981]">Fit {item.tacticalFitPct}%</span>
                                    {pClub && (
                                      <>
                                        <span>·</span>
                                        <span className="font-sans truncate text-slate-300">{pClub.shortName}</span>
                                      </>
                                    )}
                                  </div>
                                </button>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase whitespace-nowrap ${
                                    item.dealKind === 'FREE_AGENT'
                                      ? 'bg-[#10B981]/15 text-[#10B981]'
                                      : 'bg-[#38BDF8]/15 text-[#38BDF8]'
                                  }`}
                                >
                                  {item.dealKind === 'FREE_AGENT'
                                    ? lang === 'id'
                                      ? 'Gratis'
                                      : 'Free'
                                    : 'Bosman'}
                                </span>
                              </div>
                              <p className="text-xs leading-snug text-slate-300">
                                {lang === 'id' ? item.reasonId : item.reasonEn}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-slate-400 tabular-nums">
                                <span>
                                  {lang === 'id' ? 'Peran:' : 'Role:'}{' '}
                                  <span className="font-sans text-slate-200">{item.bestRole}</span>
                                </span>
                                <span>·</span>
                                <span>
                                  {lang === 'id' ? 'Est. Gaji:' : 'Est. Wage:'}{' '}
                                  <span className="text-slate-200">{formatAnnualWage(player.wageWeekly, lang)}</span>
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
                              {item.dealKind === 'BOSMAN' && onSignBosman && !isPreSigned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onSignBosman(player.id);
                                    setActionFeedback({
                                      ok: res.ok,
                                      text: lang === 'id' ? res.messageId : res.messageEn,
                                    });
                                  }}
                                  className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                                >
                                  <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                                  {lang === 'id' ? 'Pra-Kontrak Gratis' : 'Sign Bosman Free'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onStartNegotiation(player, 'PERMANENT')}
                                  className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                                >
                                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                                  {item.dealKind === 'FREE_AGENT'
                                    ? lang === 'id'
                                      ? 'Tawarkan Kontrak'
                                      : 'Offer Free Deal'
                                    : lang === 'id'
                                    ? 'Negosiasi'
                                    : 'Negotiate'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onToggleShortlist(player.id)}
                                aria-label="Toggle shortlist"
                                className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border ${
                                  isShortlisted
                                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                                    : 'border-slate-700 bg-[#0E172A] text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-amber-400' : ''}`} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(player)}
                                aria-label="Inspect player"
                                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 bg-[#0E172A] text-slate-300 hover:border-[#38BDF8]/50 hover:text-white"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SUB-VIEW 2: LOAN-IN TARGETS */}
              {advisorSection === 'LOAN_IN' && (
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                      {lang === 'id'
                        ? 'Saran Pinjam Pemain (Hemat Anggaran & Cocok Taktik)'
                        : 'Recommended Loan-In Targets (High-Value Reinforcements)'}
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setMarketSegment('FREE_LOAN');
                        setHubTab('MARKET');
                      }}
                      className="text-[11px] font-semibold text-[#38BDF8] hover:underline"
                    >
                      {lang === 'id' ? 'Lihat Semua Daftar Pinjam →' : 'Browse Loan-Listed →'}
                    </button>
                  </div>

                  {recruitmentAdvisory.loanInTargets.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-4 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Belum ada kandidat pinjaman yang realistis saat ini. Coba cek Bursa Pemain untuk opsi lain.'
                        : 'No realistic loan-in candidates available right now. Check the full market for more options.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {recruitmentAdvisory.loanInTargets.map((item) => {
                        const { player } = item;
                        const sv = getPlayerScoutView(player, career, clubAvgCa);
                        const isShortlisted = shortlistSet.has(player.id);
                        return (
                          <div
                            key={player.id}
                            className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-800 bg-[#070D1A] p-3"
                          >
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(player)}
                                  className="group min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className={`shrink-0 font-mono text-xs font-bold ${getGradeColorClass(item.grade)}`}>
                                      {item.grade}
                                    </span>
                                    <span className="truncate font-display text-sm font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                      {player.name}
                                    </span>
                                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                    <span className="font-semibold text-[#38BDF8]">{player.position}</span>
                                    <span>·</span>
                                    <span>{player.age} {lang === 'id' ? 'th' : 'y'}</span>
                                    <span>·</span>
                                    <span>CA {sv.caText}</span>
                                    <span>·</span>
                                    <span className="text-[#10B981]">Fit {item.tacticalFitPct}%</span>
                                    <span>·</span>
                                    <span className="font-sans truncate text-slate-300">{item.clubName}</span>
                                  </div>
                                </button>
                                <span className="shrink-0 rounded bg-[#38BDF8]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#38BDF8] whitespace-nowrap">
                                  {player.loanListed
                                    ? lang === 'id'
                                      ? 'Daftar Pinjam'
                                      : 'Loan Listed'
                                    : lang === 'id'
                                    ? 'Opsi Pinjam'
                                    : 'Loan Option'}
                                </span>
                              </div>
                              <p className="text-xs leading-snug text-slate-300">
                                {lang === 'id' ? item.reasonId : item.reasonEn}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-slate-400 tabular-nums">
                                <span>
                                  {lang === 'id' ? 'Biaya Pinjam:' : 'Est. Fee:'}{' '}
                                  <span className="text-slate-100">{formatIDR(item.estimatedLoanFee, lang)}</span>
                                </span>
                                <span>·</span>
                                <span>
                                  {lang === 'id' ? 'Porsi Gaji:' : 'Wage Share:'}{' '}
                                  <span className="text-slate-100">{formatAnnualWage(item.estimatedWageWeekly, lang)}</span>
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
                              <button
                                type="button"
                                onClick={() => onStartNegotiation(player, 'LOAN')}
                                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#38BDF8] px-3 py-1.5 text-xs font-bold text-[#04121C] hover:bg-sky-300 whitespace-nowrap"
                              >
                                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                                {lang === 'id' ? 'Ajukan Pinjaman' : 'Make Loan Offer'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleShortlist(player.id)}
                                aria-label="Toggle shortlist"
                                className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border ${
                                  isShortlisted
                                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                                    : 'border-slate-700 bg-[#0E172A] text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-amber-400' : ''}`} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(player)}
                                aria-label="Inspect player"
                                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 bg-[#0E172A] text-slate-300 hover:border-[#38BDF8]/50 hover:text-white"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SUB-VIEW 3: OWN SQUAD OFF-SCHEME / SURPLUS (SELL OR LOAN OUT) */}
              {advisorSection === 'OFF_SCHEME' && (
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                        {lang === 'id'
                          ? `Pemain Skuad Di Luar Skema ${userClub.tactics.formation} (Saran Jual / Pinjamkan)`
                          : `Off-Scheme & Surplus Players for ${userClub.tactics.formation} (Sell / Loan Out)`}
                      </h4>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {lang === 'id'
                          ? 'Pemain muda berpotensi disarankan dipinjamkan untuk menit bermain; pemain surplus atau tak cocok skema disarankan dijual.'
                          : 'High-potential youths are flagged for loan-out minutes; surplus or poor-fit players are recommended to sell.'}
                      </p>
                    </div>
                  </div>

                  {recruitmentAdvisory.offSchemePlayers.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-4 text-xs text-slate-300">
                      {lang === 'id'
                        ? `Seluruh pemain skuad senior saat ini cocok dan dibutuhkan dalam skema ${userClub.tactics.formation}.`
                        : `All senior squad members fit cleanly into your current ${userClub.tactics.formation} tactical setup.`}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {recruitmentAdvisory.offSchemePlayers.map((item) => {
                        const { player } = item;
                        const isSellRec = item.action === 'SELL';
                        const suggestedAsk = Math.max(
                          25_000_000,
                          Math.round((item.estimatedValue * 0.9) / 25_000_000) * 25_000_000,
                        );
                        const playerPendingOffers = pendingOffers.filter((o) => o.playerId === player.id);
                        const cardNote = cardFeedbackByPlayer[player.id];
                        return (
                          <div
                            key={player.id}
                            className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-800 bg-[#070D1A] p-3"
                          >
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(player)}
                                  className="group min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate font-display text-sm font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                      {player.name}
                                    </span>
                                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                    <span className="font-semibold text-[#38BDF8]">{player.position}</span>
                                    <span>·</span>
                                    <span>{player.age} {lang === 'id' ? 'th' : 'y'}</span>
                                    <span>·</span>
                                    <span>CA {player.ca} / PA {player.dynamicPa}</span>
                                    <span>·</span>
                                    <span className={item.schemeFitPct < 60 ? 'text-amber-300' : 'text-slate-300'}>
                                      {lang === 'id' ? 'Skema' : 'Fit'} {item.schemeFitPct}%
                                    </span>
                                  </div>
                                </button>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase whitespace-nowrap ${
                                    isSellRec
                                      ? 'bg-amber-500/15 text-amber-300'
                                      : 'bg-[#38BDF8]/15 text-[#38BDF8]'
                                  }`}
                                >
                                  {isSellRec
                                    ? lang === 'id'
                                      ? 'Saran Jual'
                                      : 'Sell'
                                    : lang === 'id'
                                    ? 'Saran Pinjam'
                                    : 'Loan Out'}
                                </span>
                              </div>
                              <p className="text-xs leading-snug text-slate-300">
                                {lang === 'id' ? item.reasonId : item.reasonEn}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] text-slate-400 tabular-nums">
                                <span>
                                  {lang === 'id' ? 'Nilai:' : 'Value:'}{' '}
                                  <span className="text-slate-100">{formatIDR(item.estimatedValue, lang)}</span>
                                </span>
                                <span>·</span>
                                <span>
                                  {lang === 'id' ? 'Gaji:' : 'Wage:'}{' '}
                                  <span className="text-slate-100">{formatAnnualWage(player.wageWeekly, lang)}</span>
                                </span>
                                {player.transferListed && (
                                  <span className="text-amber-300">· {lang === 'id' ? 'Daftar Jual' : 'Transfer Listed'}</span>
                                )}
                                {player.loanListed && (
                                  <span className="text-[#38BDF8]">· {lang === 'id' ? 'Daftar Pinjam' : 'Loan Listed'}</span>
                                )}
                              </div>
                            </div>

                            {playerPendingOffers.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setHubTab('DEALS')}
                                className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg border border-[#10B981]/50 bg-[#08221A] px-3 py-1.5 text-left text-xs font-semibold text-emerald-200 hover:bg-[#0B2E24]"
                              >
                                <span className="truncate">
                                  {lang === 'id'
                                    ? `${playerPendingOffers.length} Tawaran Masuk menunggu keputusan`
                                    : `${playerPendingOffers.length} Incoming Offer(s) awaiting decision`}
                                </span>
                                <span className="shrink-0 font-bold text-[#10B981]">
                                  {lang === 'id' ? 'Lihat →' : 'Review →'}
                                </span>
                              </button>
                            )}

                            {cardNote && (
                              <div
                                className={`rounded-md border px-2.5 py-1.5 text-[11px] leading-snug ${
                                  cardNote.ok
                                    ? 'border-[#10B981]/40 bg-[#08221A]/80 text-emerald-200'
                                    : 'border-amber-500/40 bg-amber-950/35 text-amber-200'
                                }`}
                              >
                                {cardNote.text}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
                              {onOfferToClubs && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onOfferToClubs(
                                      player.id,
                                      isSellRec ? suggestedAsk : 0,
                                      isSellRec ? 'PERMANENT' : 'LOAN',
                                    );
                                    const msg = lang === 'id' ? res.messageId : res.messageEn;
                                    setActionFeedback({ ok: res.ok, text: msg });
                                    setCardFeedbackByPlayer((prev) => ({
                                      ...prev,
                                      [player.id]: {
                                        ok: res.ok && res.offersGenerated > 0,
                                        text: msg,
                                        offersCount: res.offersGenerated,
                                      },
                                    }));
                                  }}
                                  className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                                    isSellRec
                                      ? 'bg-amber-400 text-[#1A1104] hover:bg-amber-300'
                                      : 'bg-[#38BDF8] text-[#04121C] hover:bg-sky-300'
                                  }`}
                                >
                                  <Send className="h-3.5 w-3.5 shrink-0" />
                                  {isSellRec
                                    ? lang === 'id'
                                      ? 'Tawarkan Jual'
                                      : 'Offer to Sell'
                                    : lang === 'id'
                                    ? 'Tawarkan Pinjam'
                                    : 'Offer for Loan'}
                                </button>
                              )}
                              {onToggleTransferList && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onToggleTransferList(player.id);
                                    const msg = player.transferListed
                                      ? lang === 'id'
                                        ? `${player.name} dihapus dari Daftar Jual.`
                                        : `${player.name} removed from Transfer List.`
                                      : lang === 'id'
                                      ? `${player.name} dimasukkan ke Daftar Jual.`
                                      : `${player.name} placed on Transfer List.`;
                                    setActionFeedback({ ok: true, text: msg });
                                    setCardFeedbackByPlayer((prev) => ({
                                      ...prev,
                                      [player.id]: { ok: true, text: msg },
                                    }));
                                  }}
                                  className={`flex min-h-[40px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                                    player.transferListed
                                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                                      : 'border-slate-700 bg-[#0E172A] text-slate-200 hover:border-amber-400/50'
                                  }`}
                                >
                                  <Tag className="h-3.5 w-3.5 shrink-0" />
                                  {player.transferListed
                                    ? lang === 'id'
                                      ? 'Dijual ✓'
                                      : 'Listed ✓'
                                    : lang === 'id'
                                    ? 'Daftar Jual'
                                    : 'Transfer List'}
                                </button>
                              )}
                              {onToggleLoanList && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onToggleLoanList(player.id);
                                    const msg = player.loanListed
                                      ? lang === 'id'
                                        ? `${player.name} dihapus dari Daftar Pinjam.`
                                        : `${player.name} removed from Loan List.`
                                      : lang === 'id'
                                      ? `${player.name} dimasukkan ke Daftar Pinjam.`
                                      : `${player.name} placed on Loan List.`;
                                    setActionFeedback({ ok: true, text: msg });
                                    setCardFeedbackByPlayer((prev) => ({
                                      ...prev,
                                      [player.id]: { ok: true, text: msg },
                                    }));
                                  }}
                                  className={`flex min-h-[40px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                                    player.loanListed
                                      ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]'
                                      : 'border-slate-700 bg-[#0E172A] text-slate-200 hover:border-[#38BDF8]/50'
                                  }`}
                                >
                                  <Clock className="h-3.5 w-3.5 shrink-0" />
                                  {player.loanListed
                                    ? lang === 'id'
                                      ? 'Dipinjamkan ✓'
                                      : 'Loan Listed ✓'
                                    : lang === 'id'
                                    ? 'Daftar Pinjam'
                                    : 'Loan List'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 1: OVERVIEW (SQUAD GAPS + TOP SCOUTED + SHORTLIST ALERTS)  */}
          {/* ============================================================== */}
          {hubTab === 'OVERVIEW' && (
            <div className="space-y-4 pb-4">
              {/* Quick-Jump Recruitment & Scheme Advisory Summary Strip */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    setAdvisorSection('FREE');
                    setHubTab('ADVISOR');
                  }}
                  className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-3.5 py-2.5 text-left hover:border-[#10B981]/50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {lang === 'id' ? 'Saran Rekrut Gratis' : 'Free Signings Advisor'}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {lang === 'id' ? 'Free Agent & Bosman' : 'Free Agents & Bosman'}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-bold text-[#10B981] tabular-nums">
                    {recruitmentAdvisory.freeTargets.length} →
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdvisorSection('LOAN_IN');
                    setHubTab('ADVISOR');
                  }}
                  className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-3.5 py-2.5 text-left hover:border-[#38BDF8]/50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {lang === 'id' ? 'Saran Pinjam Pemain' : 'Loan-In Advisor'}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {lang === 'id' ? 'Target pinjaman realistis' : 'Realistic loan reinforcements'}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                    {recruitmentAdvisory.loanInTargets.length} →
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdvisorSection('OFF_SCHEME');
                    setHubTab('ADVISOR');
                  }}
                  className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-3.5 py-2.5 text-left hover:border-amber-400/50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {lang === 'id' ? 'Jual / Loan Luar Skema' : 'Off-Scheme Sell / Loan'}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {lang === 'id' ? 'Skuad tak masuk formasi' : 'Surplus & poor-fit players'}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-bold text-amber-300 tabular-nums">
                    {recruitmentAdvisory.offSchemePlayers.length} →
                  </span>
                </button>
              </div>

              {/* Squad Gap Auto-Sync Section */}
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id'
                        ? `Analisis Kebutuhan Skuad · ${userClub.tactics.formation}`
                        : `Squad Recruitment Gaps · ${userClub.tactics.formation}`}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Otomatis mendeteksi posisi tipis, kualitas di bawah rata-rata, atau starter menua.'
                        : 'Automatically detects thin depth, quality gaps, or aging starters in your active formation.'}
                    </p>
                  </div>
                </div>

                {squadGaps.length === 0 ? (
                  <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-4 text-xs text-slate-300">
                    {lang === 'id'
                      ? 'Skuad Anda sangat seimbang di semua posisi formasi utama. Fokuskan scout pada Wonderkid U-21 untuk masa depan.'
                      : 'Your squad is well balanced across all active positions. Consider focusing scouts on U-21 Wonderkids.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {squadGaps.map((gap) => (
                      <div
                        key={gap.id}
                        className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-800 bg-[#070D1A] p-3.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-xs font-bold text-white">
                              {lang === 'id' ? gap.titleId : gap.titleEn}
                            </span>
                            <span
                              className={`font-mono text-[10px] font-bold uppercase ${
                                gap.severity === 'CRITICAL'
                                  ? 'text-red-400'
                                  : gap.severity === 'MODERATE'
                                  ? 'text-amber-300'
                                  : 'text-[#38BDF8]'
                              }`}
                            >
                              {gap.severity === 'CRITICAL'
                                ? lang === 'id'
                                  ? 'Prioritas Tinggi'
                                  : 'High Priority'
                                : gap.severity === 'MODERATE'
                                ? lang === 'id'
                                  ? 'Perlu Penguatan'
                                  : 'Upgrade Needed'
                                : lang === 'id'
                                ? 'Regenerasi'
                                : 'Succession'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-300">
                            {lang === 'id' ? gap.reasonId : gap.reasonEn}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onCreateFocus(gap.suggestedFocus);
                              setHubTab('SCOUTING');
                              setActionFeedback({
                                ok: true,
                                text:
                                  lang === 'id'
                                    ? `Fokus scout otomatis "${gap.suggestedFocus.name}" dibuat!`
                                    : `Auto recruitment focus "${gap.suggestedFocus.name}" created!`,
                              });
                            }}
                            className="flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#10B981]/15 border border-[#10B981]/45 px-2.5 py-1.5 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981]/25"
                          >
                            <Crosshair className="h-3.5 w-3.5" />
                            {lang === 'id' ? 'Buat Fokus Scout' : 'Create Focus'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPosFilter(gap.posCategory);
                              setMarketSegment('ALL_CLUBS');
                              setSortBy('FIT');
                              setHubTab('MARKET');
                            }}
                            className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#0E172A] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#38BDF8]/50 hover:text-white whitespace-nowrap"
                          >
                            <Search className="h-3.5 w-3.5 text-[#38BDF8]" />
                            {lang === 'id' ? 'Cari' : 'Search'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Scout Recommendations + Shortlist Market Alerts */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-3 lg:col-span-8">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? 'Rekomendasi Scout Terbaik' : 'Top Scout Recommendations'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setHubTab('MARKET')}
                      className="text-xs font-semibold text-[#38BDF8] hover:underline"
                    >
                      {lang === 'id' ? 'Buka Bursa Penuh →' : 'Open Full Market →'}
                    </button>
                  </div>
                  <div className="divide-y divide-slate-800/80">
                    {topRecommendations.map(({ player, dossier }) => {
                      const sv = getPlayerScoutView(player, career, clubAvgCa);
                      const pClub = player.clubId ? career.clubs[player.clubId] : null;
                      return (
                        <div
                          key={player.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                        >
                          <button
                            type="button"
                            onClick={() => onInspectPlayer(player)}
                            className="group min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className={`font-mono text-xs font-bold ${getGradeColorClass(dossier.grade)}`}>
                                {dossier.grade}
                              </span>
                              <span className="truncate font-display text-xs font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                {player.name}
                              </span>
                              <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                              <span className="text-[#38BDF8]">{player.position}</span>
                              <span>·</span>
                              <span>{player.age} {lang === 'id' ? 'th' : 'y'}</span>
                              <span>·</span>
                              <span className="font-sans text-slate-300">{dossier.bestRole}</span>
                              <span>·</span>
                              <span className="text-[#10B981]">Fit {dossier.tacticalFitPct}%</span>
                              <span>·</span>
                              <span>CA {sv.caText}</span>
                              {pClub && (
                                <>
                                  <span>·</span>
                                  <span className="font-sans truncate">{pClub.shortName}</span>
                                </>
                              )}
                            </div>
                          </button>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-200 tabular-nums">
                              {dossier.priceEstimate.askingPrice === 0
                                ? lang === 'id'
                                  ? 'Gratis'
                                  : 'Free'
                                : formatIDR(dossier.priceEstimate.askingPrice, lang)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onStartNegotiation(player)}
                              className="min-h-[38px] rounded-lg bg-[#10B981]/15 border border-[#10B981]/45 px-2.5 py-1 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981]/25"
                            >
                              {lang === 'id' ? 'Tawar' : 'Bid'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-3 lg:col-span-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? 'Peringatan Pasar Shortlist' : 'Shortlist Market Alerts'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setHubTab('SHORTLIST')}
                      className="text-xs font-semibold text-[#38BDF8] hover:underline"
                    >
                      {career.shortlistIds.length}
                    </button>
                  </div>
                  {shortlistAlerts.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3.5 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Tambahkan pemain target ke Shortlist untuk memantau kontrak habis (Bosman) dan diskon daftar jual.'
                        : 'Add targets to your Shortlist to track expiring Bosman deals and transfer-listed bargains.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {shortlistAlerts.slice(0, 6).map((al) => {
                        const pl = career.players[al.playerId];
                        if (!pl) return null;
                        return (
                          <button
                            key={`${al.playerId}_${al.kind}`}
                            type="button"
                            onClick={() => onInspectPlayer(pl)}
                            className="group flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-2 text-left transition-colors hover:border-[#38BDF8]/50 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                {al.playerName}
                              </div>
                              <div
                                className={`text-[11px] ${
                                  al.tone === 'emerald'
                                    ? 'text-[#10B981]'
                                    : al.tone === 'amber'
                                    ? 'text-amber-300'
                                    : 'text-[#38BDF8]'
                                }`}
                              >
                                {lang === 'id' ? al.labelId : al.labelEn}
                              </div>
                            </div>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: MARKET EXPLORER (MOBILE CARDS + DESKTOP TABLE + DOSSIER)*/}
          {/* ============================================================== */}
          {hubTab === 'MARKET' && (
            <div className="space-y-3 pb-4">
              {/* Compact Search + Segment + Filter Trigger Row */}
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        lang === 'id'
                          ? 'Cari nama pemain, klub, atau negara...'
                          : 'Search player name, club, or country...'
                      }
                      className="min-h-[42px] sm:min-h-[36px] w-full rounded-lg border border-slate-700 bg-[#070D1A] pr-3 pl-9 text-xs text-white placeholder-slate-500 focus:border-[#38BDF8] focus:outline-none"
                    />
                  </div>

                  {/* Mobile Filter Sheet Trigger */}
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(true)}
                    className="flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-xs font-semibold text-slate-200 lg:hidden whitespace-nowrap"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#38BDF8]" />
                    {lang === 'id' ? 'Filter' : 'Filters'}
                  </button>

                  {/* Market Segment Buttons */}
                  <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[#070D1A] p-0.5">
                    {(
                      [
                        ['ALL_CLUBS', lang === 'id' ? 'Pasar Klub' : 'Club Market'],
                        ['BOSMAN', lang === 'id' ? 'Kontrak ≤1 Th' : 'Bosman ≤1Y'],
                        [
                          'FREE_AGENTS',
                          lang === 'id'
                            ? `Bebas Transfer${realFreeAgentCount > 0 ? ` (${realFreeAgentCount} Asli)` : ''}`
                            : `Free Agents${realFreeAgentCount > 0 ? ` (${realFreeAgentCount} Real)` : ''}`,
                        ],
                        ['FREE_LOAN', lang === 'id' ? 'Pinjam' : 'Free & Loan'],
                      ] as const
                    ).map(([seg, lbl]) => (
                      <button
                        key={seg}
                        type="button"
                        onClick={() => {
                          setMarketSegment(seg);
                          if (seg !== 'FREE_AGENTS' && seg !== 'FREE_LOAN') setOnlyRealFreeAgents(false);
                        }}
                        className={`min-h-[38px] sm:min-h-[30px] shrink-0 rounded px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                          marketSegment === seg
                            ? 'bg-[#152238] text-[#10B981]'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Desktop Inline Filter Controls */}
                <div className="hidden flex-wrap items-center gap-2 lg:flex">
                  {marketSegment === 'ALL_CLUBS' && (
                    <select
                      value={leagueFilter}
                      onChange={(e) => setLeagueFilter(e.target.value as MarketLeagueFilter)}
                      className="min-h-[34px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-slate-200"
                    >
                      <option value="ALL">{lang === 'id' ? 'Semua Liga & Wilayah' : 'All Leagues & Regions'}</option>
                      <option value="ID_ALL">{lang === 'id' ? 'Indonesia (Semua Divisi)' : 'Indonesia (All Tiers)'}</option>
                      <option value="LIGA_1">{TIER_LABELS.LIGA_1.id}</option>
                      <option value="LIGA_2">{TIER_LABELS.LIGA_2.id}</option>
                      <option value="ASIA_ALL">{lang === 'id' ? 'Semua Liga Asia' : 'All Asian Leagues'}</option>
                      <option value="EUROPE_ALL">{lang === 'id' ? 'Semua Liga Eropa' : 'All European Leagues'}</option>
                      {ALL_WORLD_LEAGUES.map((wl) => (
                        <option key={wl.id} value={wl.id}>
                          {wl.shortName} ({wl.nationId})
                        </option>
                      ))}
                      {ASIAN_LEAGUE_ORDER.map((al) => (
                        <option key={al} value={al}>
                          {ASIAN_LEAGUE_LABELS[al].id}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex items-center gap-0.5 rounded-lg bg-[#070D1A] p-0.5">
                    {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setPosFilter(pos)}
                        className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                          posFilter === pos ? 'bg-[#152238] text-[#38BDF8]' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {pos === 'ALL' ? (lang === 'id' ? 'Semua' : 'All') : pos}
                      </button>
                    ))}
                  </div>

                  <select
                    value={maxAgeFilter}
                    onChange={(e) => setMaxAgeFilter(Number(e.target.value))}
                    className="min-h-[34px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-slate-200"
                  >
                    <option value={38}>{lang === 'id' ? 'Semua Usia' : 'Any Age'}</option>
                    <option value={21}>U-21 Wonderkid</option>
                    <option value={23}>U-23</option>
                    <option value={27}>≤ 27 {lang === 'id' ? 'th' : 'yrs'}</option>
                    <option value={30}>≤ 30 {lang === 'id' ? 'th' : 'yrs'}</option>
                  </select>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as MarketSortKey)}
                    className="min-h-[34px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-slate-200"
                  >
                    <option value="VALUE">{lang === 'id' ? 'Urut: Nilai Pasar' : 'Sort: Market Value'}</option>
                    <option value="FIT">{lang === 'id' ? 'Urut: Kecocokan Taktik' : 'Sort: Tactical Fit'}</option>
                    <option value="AGE">{lang === 'id' ? 'Urut: Termuda' : 'Sort: Youngest'}</option>
                    <option value="CONTRACT">{lang === 'id' ? 'Urut: Sisa Kontrak' : 'Sort: Contract Left'}</option>
                  </select>

                  {(marketSegment === 'FREE_AGENTS' || marketSegment === 'FREE_LOAN') && realFreeAgentCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setOnlyRealFreeAgents((v) => !v)}
                      className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-semibold ${
                        onlyRealFreeAgents
                          ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                          : 'border-slate-700 bg-[#070D1A] text-slate-400 hover:text-white'
                      }`}
                    >
                      {lang === 'id'
                        ? `Bintang Bebas Asli (${realFreeAgentCount})`
                        : `Real Free Agents (${realFreeAgentCount})`}
                    </button>
                  )}
                  {marketSegment !== 'FREE_AGENTS' && (
                    <button
                      type="button"
                      onClick={() => setOnlyListed((v) => !v)}
                      className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-semibold ${
                        onlyListed
                          ? 'border-[#10B981]/60 bg-[#10B981]/15 text-[#10B981]'
                          : 'border-slate-700 bg-[#070D1A] text-slate-400 hover:text-white'
                      }`}
                    >
                      {lang === 'id' ? 'Daftar Jual/Pinjam' : 'Listed Only'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOnlyRealistic((v) => !v)}
                    className={`min-h-[34px] rounded-lg border px-2.5 text-[11px] font-semibold ${
                      onlyRealistic
                        ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]'
                        : 'border-slate-700 bg-[#070D1A] text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'id' ? 'Realistis Saja' : 'Realistic Only'}
                  </button>
                </div>
              </div>

              {/* Split Content: Left List (Mobile Cards / Desktop Table) + Right Contextual Quick Dossier (Desktop) */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="lg:col-span-8 space-y-2">
                  {visibleMarketPlayers.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-8 text-center">
                      <p className="text-sm font-semibold text-slate-200">
                        {lang === 'id' ? 'Tidak ada pemain yang cocok dengan filter ini.' : 'No players match your current filters.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setLeagueFilter('ALL');
                          setPosFilter('ALL');
                          setMaxAgeFilter(38);
                          setOnlyListed(false);
                          setOnlyRealistic(false);
                        }}
                        className="mt-3 min-h-[40px] rounded-lg border border-slate-700 bg-[#070D1A] px-4 py-2 text-xs font-semibold text-[#38BDF8] hover:border-[#38BDF8]"
                      >
                        {lang === 'id' ? 'Reset Semua Filter' : 'Reset All Filters'}
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Mobile Touch Cards (< lg) */}
                      <div className="space-y-2 lg:hidden">
                        {visibleMarketPlayers.map((p) => {
                          const sv = getPlayerScoutView(p, career, clubAvgCa);
                          const pClub = p.clubId ? career.clubs[p.clubId] : null;
                          const price = computeDynamicAskingPrice(p, userClub, career);
                          const isShortlisted = shortlistSet.has(p.id);
                          return (
                            <div
                              key={p.id}
                              className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(p)}
                                  className="group min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono text-xs font-bold text-[#38BDF8]">{p.position}</span>
                                    <span className="truncate font-display text-sm font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                      {p.name}
                                    </span>
                                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                    {!pClub && p.isRealDatabasePlayer && (
                                      <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                                        {lang === 'id' ? 'REAL FA' : 'REAL FA'}
                                      </span>
                                    )}
                                    {sv.isWonderkidRevealed && (
                                      <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                                        ★ WK
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                    <span>{p.age} {lang === 'id' ? 'th' : 'y'}</span>
                                    <span>·</span>
                                    <span className="font-sans text-slate-300">
                                      {pClub ? pClub.shortName : lang === 'id' ? 'Bebas Transfer' : 'Free Agent'}
                                    </span>
                                    <span>·</span>
                                    <span>CA {sv.caText}</span>
                                    <span>·</span>
                                    <span className={sv.paNeedsScouting ? 'text-amber-300' : 'text-[#10B981]'}>
                                      {lang === 'id' ? sv.paRangeLabelId : sv.paRangeLabelEn}
                                    </span>
                                  </div>
                                </button>
                                <div className="shrink-0 text-right font-mono tabular-nums">
                                  <div className="text-xs font-bold text-white">
                                    {price.askingPrice === 0
                                      ? lang === 'id'
                                        ? 'Gratis'
                                        : 'Free'
                                      : formatIDR(price.askingPrice, lang)}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {pClub ? `${p.contractYears} ${lang === 'id' ? 'th' : 'yr'}` : 'Free'} · {sv.knowledge}%
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openQuickDossier(p)}
                                  className="flex min-h-[42px] items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#070D1A] text-xs font-semibold text-slate-200"
                                >
                                  <Eye className="h-3.5 w-3.5 text-[#38BDF8]" />
                                  Dossier
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onToggleShortlist(p.id)}
                                  className={`flex min-h-[42px] items-center justify-center gap-1 rounded-lg border text-xs font-semibold ${
                                    isShortlisted
                                      ? 'border-amber-400/50 bg-amber-500/12 text-amber-300'
                                      : 'border-slate-700 bg-[#070D1A] text-slate-300'
                                  }`}
                                >
                                  <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-amber-400' : ''}`} />
                                  {isShortlisted ? 'Saved' : 'Pantau'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onStartNegotiation(p)}
                                  className="flex min-h-[42px] items-center justify-center gap-1 rounded-lg bg-[#10B981] text-xs font-bold text-[#04120D]"
                                >
                                  {lang === 'id' ? 'Tawar' : 'Bid'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop High-Density Tabular Grid (lg+) */}
                      <div className="hidden overflow-x-auto overscroll-x-contain rounded-xl border border-slate-800 bg-[#0E172A] lg:block">
                        <table className="w-full min-w-[780px] text-left text-xs">
                          <thead className="border-b border-slate-800 bg-[#0A1222] text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                            <tr>
                              <th className="sticky left-0 z-20 min-w-[190px] max-w-[250px] border-r border-slate-800/80 bg-[#0A1222] px-3 py-2.5 shadow-[4px_0_12px_-6px_rgba(0,0,0,0.65)]">{lang === 'id' ? 'Pemain' : 'Player'}</th>
                              <th className="px-2 py-2.5">{lang === 'id' ? 'Klub' : 'Club'}</th>
                              <th className="px-2 py-2.5 text-right">{lang === 'id' ? 'Usia' : 'Age'}</th>
                              <th className="px-2 py-2.5 text-right">CA / PA</th>
                              <th className="px-2 py-2.5 text-right">{lang === 'id' ? 'Est. Harga' : 'Est. Ask'}</th>
                              <th className="px-2 py-2.5 text-right">Scout</th>
                              <th className="px-3 py-2.5 text-right">{lang === 'id' ? 'Aksi' : 'Actions'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/75">
                            {visibleMarketPlayers.map((p) => {
                              const sv = getPlayerScoutView(p, career, clubAvgCa);
                              const pClub = p.clubId ? career.clubs[p.clubId] : null;
                              const price = computeDynamicAskingPrice(p, userClub, career);
                              const isSelected = selectedPlayer?.id === p.id;
                              const isShortlisted = shortlistSet.has(p.id);
                              const isCompared = compareIds.includes(p.id);
                              const leagueTag = pClub?.worldLeagueId
                                ? getLeagueMeta(pClub.worldLeagueId)?.shortName
                                : pClub?.asianLeagueId
                                ? ASIAN_LEAGUE_LABELS[pClub.asianLeagueId]?.id
                                : pClub
                                ? TIER_LABELS[pClub.tier]?.short
                                : 'Free';

                              return (
                                <tr
                                  key={p.id}
                                  onClick={() => setSelectedPlayerId(p.id)}
                                  className={`group cursor-pointer transition-colors ${
                                    isSelected ? 'bg-[#152238]/90' : 'hover:bg-[#131F35]/60'
                                  }`}
                                >
                                  <td className={`sticky left-0 z-10 min-w-[190px] max-w-[250px] border-r border-slate-800/75 px-3 py-2 shadow-[4px_0_12px_-6px_rgba(0,0,0,0.65)] transition-colors ${isSelected ? 'bg-[#152238]' : 'bg-[#0E172A] group-hover:bg-[#131F35]'}`}>
                                    <div className="flex items-center gap-2">
                                      <span className="w-7 font-mono text-[11px] font-bold text-[#38BDF8]">
                                        {p.position}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onInspectPlayer(p);
                                            }}
                                            className="group inline-flex min-w-0 items-center gap-1 truncate text-left font-display font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                                          >
                                            <span className="truncate">{p.name}</span>
                                            <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                          </button>
                                          {!pClub && p.isRealDatabasePlayer && (
                                            <span className="shrink-0 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                                              REAL FA
                                            </span>
                                          )}
                                          <PlayerStatusCues player={p} lang={lang} />
                                        </div>
                                        <div className="text-[10.5px] text-slate-400">
                                          {p.nationality}
                                          {pClub ? ` · ${p.contractYears} ${lang === 'id' ? 'th' : 'yr'}` : ''}
                                          {price.isBargain && pClub ? (lang === 'id' ? ' · Diskon' : ' · Value') : ''}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-2 py-2">
                                    {pClub ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onInspectClub?.(pClub.id);
                                        }}
                                        className="flex items-center gap-1.5 text-left hover:text-[#38BDF8]"
                                      >
                                        <ClubBadge
                                          shortName={pClub.shortName}
                                          primaryColor={pClub.primaryColor}
                                          secondaryColor={pClub.secondaryColor}
                                          size={20}
                                        />
                                        <div className="min-w-0">
                                          <div className="max-w-[110px] truncate font-medium text-slate-200">
                                            {pClub.shortName}
                                          </div>
                                          <div className="max-w-[110px] truncate text-[10px] text-slate-500">
                                            {leagueTag}
                                          </div>
                                        </div>
                                      </button>
                                    ) : (
                                      <span className="text-[11px] text-[#10B981]">
                                        {lang === 'id' ? 'Bebas Transfer' : 'Free Agent'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono text-slate-200 tabular-nums">
                                    {p.age}
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono tabular-nums">
                                    <span className="font-bold text-white">{sv.caText}</span>
                                    <span className="text-slate-600"> / </span>
                                    <span className={sv.paNeedsScouting ? 'text-amber-300' : 'text-[#10B981]'}>
                                      {sv.paText}
                                    </span>
                                    {sv.isWonderkidRevealed && (
                                      <span className="ml-1 font-mono text-[9.5px] font-bold text-amber-300" title="Wonderkid">
                                        ★
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono font-semibold text-slate-100 tabular-nums">
                                    {price.askingPrice === 0
                                      ? lang === 'id'
                                        ? 'Gratis'
                                        : 'Free'
                                      : formatIDR(price.askingPrice, lang)}
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">
                                    <span className={sv.knowledge >= 80 ? 'text-[#10B981]' : 'text-[#38BDF8]'}>
                                      {sv.knowledge}%
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => onToggleShortlist(p.id)}
                                        title="Shortlist"
                                        className={`rounded p-1.5 ${
                                          isShortlisted ? 'text-amber-400' : 'text-slate-400 hover:text-white'
                                        }`}
                                      >
                                        <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-amber-400' : ''}`} />
                                      </button>
                                      {onToggleCompare && (
                                        <button
                                          type="button"
                                          onClick={() => onToggleCompare(p.id)}
                                          title={lang === 'id' ? 'Bandingkan' : 'Compare'}
                                          className={`rounded p-1.5 ${
                                            isCompared ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-white'
                                          }`}
                                        >
                                          <Scale className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => onStartNegotiation(p)}
                                        className="rounded-md bg-[#10B981]/15 border border-[#10B981]/45 px-2.5 py-1 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981]/25"
                                      >
                                        {lang === 'id' ? 'Tawar' : 'Bid'}
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {marketPlayers.length > visibleLimit && (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit((v) => v + 36)}
                          className="w-full min-h-[42px] rounded-xl border border-slate-800 bg-[#0E172A] py-2 text-xs font-semibold text-[#38BDF8] hover:border-[#38BDF8]/50"
                        >
                          {lang === 'id'
                            ? `Muat Lebih Banyak (${marketPlayers.length - visibleLimit} tersisa)`
                            : `Load More (${marketPlayers.length - visibleLimit} remaining)`}
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Desktop Contextual Quick Scout Dossier (Right 4 cols) */}
                <div className="hidden lg:col-span-4 lg:block">
                  <div className="sticky top-0 rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                    {selectedPlayer && selectedDossier ? (
                      renderDossierContent(selectedPlayer, false)
                    ) : (
                      <div className="py-12 text-center text-xs text-slate-400">
                        {lang === 'id'
                          ? 'Pilih pemain di tabel untuk membuka Dossier Scout & Kecocokan Taktik.'
                          : 'Select a player from the list to open the Quick Scout Dossier.'}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: SCOUTING NETWORK (FOCUSES, REGIONAL KNOWLEDGE, QUEUE)   */}
          {/* ============================================================== */}
          {hubTab === 'SCOUTING' && (
            <div className="space-y-4 pb-4">
              {/* Scouting Package Selector + Sub-section Tabs */}
              <div
                id="scouting-focuses-section"
                className={`rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-3 ${getFocusHighlightClass(
                  'scouting-focuses-section',
                )}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? `Paket Scouting: ${pkgMeta.nameId}` : `Scouting Package: ${pkgMeta.nameEn}`}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatIDR(pkgMeta.weeklyCost, lang)}/{lang === 'id' ? 'mgg' : 'wk'} ·{' '}
                      {pkgMeta.coveredRegions.length} {lang === 'id' ? 'wilayah tercakup' : 'regions covered'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {SCOUTING_PACKAGES.map((pkg) => (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => onChangeScoutingPackage(pkg.id)}
                        className={`min-h-[36px] sm:min-h-[28px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          pkg.id === pkgMeta.id
                            ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                            : 'border-slate-700 bg-[#070D1A] text-slate-400 hover:text-white'
                        }`}
                      >
                        {lang === 'id' ? pkg.nameId : pkg.nameEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#070D1A] p-1">
                  {(
                    [
                      ['FOCUSES', lang === 'id' ? `Fokus Rekrutmen (${focuses.length})` : `Recruitment Focuses (${focuses.length})`],
                      ['REGIONAL', lang === 'id' ? 'Pengetahuan Wilayah' : 'Regional Network'],
                      ['QUEUE', lang === 'id' ? `Antrean Pantau (${playerAssignments.length})` : `Scout Queue (${playerAssignments.length})`],
                    ] as const
                  ).map(([sub, lbl]) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setScoutSubSection(sub)}
                      className={`min-h-[38px] sm:min-h-[30px] shrink-0 rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                        scoutSubSection === sub
                          ? 'bg-[#152238] text-[#38BDF8]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {scoutSubSection === 'FOCUSES' && (
                <div className="space-y-3">
                  {/* 1-Click Recruitment Focus Preset Templates */}
                  <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-white">
                        {lang === 'id' ? 'Template Fokus Cepat (1-Klik)' : '1-Click Focus Templates'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCreateFocusOpen((v) => !v)}
                        className="flex min-h-[36px] items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {lang === 'id' ? 'Fokus Kustom' : 'Custom Focus'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {RECRUITMENT_FOCUS_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            const built = preset.build(userClub);
                            onCreateFocus(built);
                            setActionFeedback({
                              ok: true,
                              text:
                                lang === 'id'
                                  ? `Fokus "${built.name}" ditambahkan ke jaringan scout.`
                                  : `Focus "${built.name}" added to scouting network.`,
                            });
                          }}
                          className="flex min-h-[56px] flex-col justify-center rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-2 text-left transition-colors hover:border-[#38BDF8]/55"
                        >
                          <div className="text-xs font-bold text-white">
                            {lang === 'id' ? preset.labelId : preset.labelEn}
                          </div>
                          <div className="mt-0.5 text-[10.5px] text-slate-400">
                            {lang === 'id' ? preset.descId : preset.descEn}
                          </div>
                        </button>
                      ))}
                    </div>

                    {createFocusOpen && (
                      <form
                        onSubmit={handleSubmitNewFocus}
                        className="mt-2 grid grid-cols-1 gap-2.5 border-t border-slate-800 pt-3 sm:grid-cols-2 lg:grid-cols-4"
                      >
                        <input
                          type="text"
                          value={newFocusName}
                          onChange={(e) => setNewFocusName(e.target.value)}
                          placeholder={lang === 'id' ? 'Nama fokus (misal: Bek Kanan Cepat)' : 'Focus name'}
                          className="min-h-[40px] rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-xs text-white"
                        />
                        <select
                          value={newFocusPos}
                          onChange={(e) => setNewFocusPos(e.target.value as 'ALL' | PositionCategory)}
                          className="min-h-[40px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-white"
                        >
                          <option value="ALL">{lang === 'id' ? 'Semua Posisi' : 'All Positions'}</option>
                          <option value="GK">GK</option>
                          <option value="DEF">DEF</option>
                          <option value="MID">MID</option>
                          <option value="FWD">FWD</option>
                        </select>
                        <select
                          value={newFocusRegion}
                          onChange={(e) => setNewFocusRegion(e.target.value as RecruitmentFocus['region'])}
                          className="min-h-[40px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-white"
                        >
                          <option value="ALL">{lang === 'id' ? 'Semua Wilayah' : 'All Regions'}</option>
                          <option value="ID_ALL">Indonesia</option>
                          <option value="ASIA_ALL">Asia</option>
                          <option value="EUROPE_ALL">Europe</option>
                        </select>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={16}
                            max={34}
                            value={newFocusMinAge}
                            onChange={(e) => setNewFocusMinAge(Number(e.target.value))}
                            className="min-h-[40px] w-16 rounded-lg border border-slate-700 bg-[#070D1A] px-2 text-center font-mono text-xs text-white"
                            aria-label="Min age"
                          />
                          <span className="text-slate-500">–</span>
                          <input
                            type="number"
                            min={17}
                            max={36}
                            value={newFocusMaxAge}
                            onChange={(e) => setNewFocusMaxAge(Number(e.target.value))}
                            className="min-h-[40px] w-16 rounded-lg border border-slate-700 bg-[#070D1A] px-2 text-center font-mono text-xs text-white"
                            aria-label="Max age"
                          />
                          <button
                            type="submit"
                            className="min-h-[40px] flex-1 rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#04120D]"
                          >
                            {lang === 'id' ? 'Simpan' : 'Save'}
                          </button>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-300 sm:col-span-2 lg:col-span-4">
                          <span>Min PA:</span>
                          <input
                            type="number"
                            min={55}
                            max={92}
                            value={newFocusMinPa}
                            onChange={(e) => setNewFocusMinPa(Number(e.target.value))}
                            className="min-h-[34px] w-16 rounded border border-slate-700 bg-[#070D1A] px-2 font-mono text-xs text-white"
                          />
                          <span>Max Budget (M):</span>
                          <input
                            type="number"
                            step={0.5}
                            min={0.5}
                            value={newFocusMaxBudgetB}
                            onChange={(e) => setNewFocusMaxBudgetB(Number(e.target.value))}
                            className="min-h-[34px] w-20 rounded border border-slate-700 bg-[#070D1A] px-2 font-mono text-xs text-white"
                          />
                          <select
                            value={newFocusPriority}
                            onChange={(e) => setNewFocusPriority(e.target.value as 'Standard' | 'Top')}
                            className="min-h-[34px] rounded border border-slate-700 bg-[#070D1A] px-2 text-xs text-white"
                          >
                            <option value="Top">{lang === 'id' ? 'Prioritas Utama' : 'Top Priority'}</option>
                            <option value="Standard">{lang === 'id' ? 'Standar' : 'Standard'}</option>
                          </select>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Active Focus Selector + Matched Candidates */}
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                    <div className="space-y-2 lg:col-span-4">
                      {focuses.length === 0 ? (
                        <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 text-xs text-slate-400">
                          {lang === 'id'
                            ? 'Belum ada fokus scout aktif. Pilih template di atas untuk memulai.'
                            : 'No active focuses yet. Pick a template above to get started.'}
                        </div>
                      ) : (
                        focuses.map((f) => {
                          const isActiveSel = activeFocus?.id === f.id;
                          return (
                            <div
                              key={f.id}
                              onClick={() => setSelectedFocusId(f.id)}
                              className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                                isActiveSel
                                  ? 'border-[#38BDF8]/65 bg-[#112036]'
                                  : 'border-slate-800 bg-[#0E172A] hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="truncate font-display text-xs font-bold text-white">
                                    {f.name}
                                  </div>
                                  <div className="mt-0.5 font-mono text-[10.5px] text-slate-400 tabular-nums">
                                    {f.posCategory} · {f.minAge}–{f.maxAge} {lang === 'id' ? 'th' : 'y'} · PA ≥{f.minPotential}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleFocusActive(f.id);
                                    }}
                                    className="rounded p-1.5 text-slate-400 hover:text-white"
                                    title={f.active ? 'Pause' : 'Resume'}
                                  >
                                    {f.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteFocus(f.id);
                                    }}
                                    className="rounded p-1.5 text-slate-400 hover:text-red-400"
                                    title="Delete"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="mt-1.5 flex items-center justify-between text-[10.5px]">
                                <span className={f.active ? 'text-[#10B981]' : 'text-slate-500'}>
                                  {f.active
                                    ? lang === 'id'
                                      ? 'Aktif Memindai'
                                      : 'Active'
                                    : lang === 'id'
                                    ? 'Dijeda'
                                    : 'Paused'}
                                </span>
                                <span className="font-mono text-slate-300 tabular-nums">
                                  {f.matchedPlayerIds.length} {lang === 'id' ? 'temuan' : 'matches'}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 lg:col-span-8">
                      <div className="mb-2.5 flex items-center justify-between">
                        <h4 className="font-display text-xs font-bold text-white">
                          {activeFocus
                            ? `${activeFocus.name} · ${activeFocusCandidates.length} ${lang === 'id' ? 'Kandidat' : 'Candidates'}`
                            : lang === 'id'
                            ? 'Hasil Fokus Rekrutmen'
                            : 'Focus Results'}
                        </h4>
                      </div>
                      {activeFocusCandidates.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400">
                          {lang === 'id'
                            ? 'Belum ada pemain yang memenuhi semua kriteria fokus ini. Coba longgarkan batas usia atau budget.'
                            : 'No candidates match all criteria yet. Try widening the age or budget limits.'}
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-800/80">
                          {activeFocusCandidates.map(({ player, grade, dossier }) => {
                            const sv = getPlayerScoutView(player, career, clubAvgCa);
                            const pClub = player.clubId ? career.clubs[player.clubId] : null;
                            return (
                              <div
                                key={player.id}
                                className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                              >
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(player)}
                                  className="group min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`font-mono text-xs font-bold ${getGradeColorClass(grade)}`}>
                                      {grade}
                                    </span>
                                    <span className="truncate font-display text-xs font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                      {player.name}
                                    </span>
                                    <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                    {sv.isWonderkidRevealed && (
                                      <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                                        ★ Wonderkid
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                    <span className="text-[#38BDF8]">{player.position}</span>
                                    <span>·</span>
                                    <span>{player.age} {lang === 'id' ? 'th' : 'y'}</span>
                                    <span>·</span>
                                    <span className="font-sans text-slate-300">{dossier.bestRole}</span>
                                    <span>·</span>
                                    <span className="text-[#10B981]">Fit {dossier.tacticalFitPct}%</span>
                                    <span>·</span>
                                    <span>CA {sv.caText}</span>
                                    <span>·</span>
                                    <span className={sv.paNeedsScouting ? 'text-amber-300' : 'text-[#38BDF8]'}>
                                      {lang === 'id' ? sv.paRangeLabelId : sv.paRangeLabelEn}
                                    </span>
                                    {pClub && (
                                      <>
                                        <span>·</span>
                                        <span className="font-sans">{pClub.shortName}</span>
                                      </>
                                    )}
                                  </div>
                                </button>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {(sv.paNeedsScouting || sv.knowledge < 80) && onScoutPlayer && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onScoutPlayer(
                                          player.id,
                                          false,
                                          sv.paNeedsScouting && player.age <= 21 ? 'POTENTIAL' : 'GENERAL',
                                        )
                                      }
                                      className="min-h-[36px] rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2.5 py-1 text-[11px] font-semibold text-[#38BDF8]"
                                    >
                                      {sv.paNeedsScouting && player.age <= 21
                                        ? lang === 'id'
                                          ? 'Pantau Potensi'
                                          : 'Scout PA'
                                        : 'Scout'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onStartNegotiation(player)}
                                    className="min-h-[36px] rounded-lg bg-[#10B981]/15 border border-[#10B981]/45 px-2.5 py-1 text-[11px] font-semibold text-[#10B981]"
                                  >
                                    {lang === 'id' ? 'Tawar' : 'Bid'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {scoutSubSection === 'REGIONAL' && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {SCOUT_REGIONS_META.map((reg) => {
                    const pct = regionalKnowledge[reg.key] ?? 15;
                    const activeAssign = regionalAssignments.find((a) => a.regionKey === reg.key);
                    return (
                      <div
                        key={reg.key}
                        className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-800 bg-[#0E172A] p-3.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-xs font-bold text-white">
                              {lang === 'id' ? reg.labelId : reg.labelEn}
                            </span>
                            <span className="font-mono text-xs font-bold text-[#38BDF8] tabular-nums">
                              {pct}%
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {lang === 'id' ? reg.zoneId : reg.zoneEn} · {reg.assignDays}{' '}
                            {lang === 'id' ? 'hari' : 'days'} · {formatIDR(reg.assignCost, lang)}
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full ${pct >= 75 ? 'bg-[#10B981]' : 'bg-[#38BDF8]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(activeAssign)}
                          onClick={() => onAssignRegionalScout(reg.key)}
                          className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20 disabled:opacity-50"
                        >
                          <Globe2 className="h-3.5 w-3.5" />
                          {activeAssign
                            ? lang === 'id'
                              ? `Ekspedisi Berjalan (${activeAssign.daysRemaining} hr)`
                              : `In Progress (${activeAssign.daysRemaining}d)`
                            : lang === 'id'
                            ? 'Kirim Scout Wilayah'
                            : 'Dispatch Regional Scout'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {scoutSubSection === 'QUEUE' && (
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                  {playerAssignments.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      <Compass className="mx-auto mb-2 h-7 w-7 text-slate-500" />
                      <p>
                        {lang === 'id'
                          ? 'Belum ada pemain dalam antrean pemantauan scout.'
                          : 'No active player scouting assignments right now.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setHubTab('MARKET')}
                        className="mt-3 min-h-[40px] rounded-lg border border-slate-700 bg-[#070D1A] px-4 py-1.5 text-xs font-semibold text-[#38BDF8]"
                      >
                        {lang === 'id' ? 'Cari Target di Bursa' : 'Browse Market Targets'}
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/80">
                      {playerAssignments.map((a) => {
                        const pl = career.players[a.playerId];
                        if (!pl) return null;
                        const sv = getPlayerScoutView(pl, career, clubAvgCa);
                        return (
                          <div
                            key={a.playerId}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                          >
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(pl)}
                              className="group min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="inline-flex items-center gap-1 font-display text-xs font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                <span>
                                  {pl.name} ({pl.position}, {pl.age} {lang === 'id' ? 'th' : 'y'})
                                </span>
                                <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                {lang === 'id' ? 'Pengetahuan' : 'Knowledge'} {sv.knowledge}% ·{' '}
                                {lang === 'id' ? `Sisa ${a.daysRemaining} hari` : `${a.daysRemaining} days left`}
                              </div>
                            </button>
                            {onScoutPlayer && (
                              <button
                                type="button"
                                onClick={() => onScoutPlayer(pl.id, true)}
                                className="flex min-h-[38px] items-center gap-1 rounded-lg border border-[#10B981]/45 bg-[#10B981]/12 px-3 py-1 text-xs font-semibold text-[#10B981]"
                              >
                                <Zap className="h-3.5 w-3.5" />
                                {lang === 'id' ? 'Selesaikan Cepat' : 'Instant Report'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 4: SMART SHORTLIST & COMPARE                               */}
          {/* ============================================================== */}
          {hubTab === 'SHORTLIST' && (
            <div className="space-y-3 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-3.5 py-2.5">
                <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#070D1A] p-0.5">
                  {(
                    [
                      ['ALL', lang === 'id' ? 'Semua' : 'All'],
                      ['Primary', lang === 'id' ? 'Utama' : 'Primary'],
                      ['Watch', lang === 'id' ? 'Pantau' : 'Watch'],
                      ['Backup', lang === 'id' ? 'Cadangan' : 'Backup'],
                      ['EXPIRING', lang === 'id' ? 'Bosman/Bebas' : 'Expiring/Free'],
                    ] as const
                  ).map(([f, lbl]) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setShortlistFilter(f)}
                      className={`min-h-[36px] sm:min-h-[28px] shrink-0 rounded px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                        shortlistFilter === f ? 'bg-[#152238] text-[#10B981]' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {shortlistEntries.length} {lang === 'id' ? 'pemain' : 'players'}
                </span>
              </div>

              {shortlistEntries.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-8 text-center">
                  <Star className="mx-auto mb-2 h-8 w-8 text-slate-600" />
                  <p className="text-sm font-semibold text-slate-200">
                    {lang === 'id' ? 'Shortlist Anda masih kosong.' : 'Your shortlist is empty.'}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {lang === 'id'
                      ? 'Simpan pemain incaran dari Bursa atau Pusat Scout untuk memantau perubahan harga dan kontrak.'
                      : 'Star target players from the Market or Scouting Hub to track price drops and expiring contracts.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setHubTab('MARKET')}
                    className="mt-3 min-h-[42px] rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#04120D]"
                  >
                    {lang === 'id' ? 'Jelajahi Bursa Pemain' : 'Explore Transfer Market'}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {shortlistEntries.map(({ player, priority, alert, dossier }) => {
                    const sv = getPlayerScoutView(player, career, clubAvgCa);
                    const pClub = player.clubId ? career.clubs[player.clubId] : null;
                    const isCompared = compareIds.includes(player.id);
                    return (
                      <div
                        key={player.id}
                        className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-800 bg-[#0E172A] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectPlayer(player)}
                            className="group min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className={`font-mono text-xs font-bold ${getGradeColorClass(dossier.grade)}`}>
                                {dossier.grade}
                              </span>
                              <span className="truncate font-display text-sm font-bold text-white transition-colors group-hover:text-[#38BDF8] group-hover:underline">
                                {player.name}
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                              <span className="text-[#38BDF8]">{player.position}</span>
                              <span>·</span>
                              <span>{player.age} {lang === 'id' ? 'th' : 'y'}</span>
                              <span>·</span>
                              <span className="font-sans text-slate-300">
                                {pClub ? pClub.shortName : lang === 'id' ? 'Bebas Transfer' : 'Free Agent'}
                              </span>
                              <span>·</span>
                              <span>CA {sv.caText}</span>
                              <span>·</span>
                              <span className="text-[#10B981]">Fit {dossier.tacticalFitPct}%</span>
                            </div>
                            {alert && (
                              <div className="mt-1 text-[11px] font-medium text-amber-300">
                                {lang === 'id' ? alert.labelId : alert.labelEn}
                              </div>
                            )}
                          </button>

                          <div className="shrink-0 text-right font-mono tabular-nums">
                            <div className="text-xs font-bold text-white">
                              {dossier.priceEstimate.askingPrice === 0
                                ? lang === 'id'
                                  ? 'Gratis'
                                  : 'Free'
                                : formatIDR(dossier.priceEstimate.askingPrice, lang)}
                            </div>
                            <div className="mt-1 flex items-center justify-end gap-1">
                              {(['Primary', 'Watch', 'Backup'] as ShortlistPriority[]).map((pr) => (
                                <button
                                  key={pr}
                                  type="button"
                                  onClick={() => onSetShortlistPriority(player.id, pr)}
                                  className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${
                                    priority === pr
                                      ? 'bg-[#38BDF8]/20 text-[#38BDF8]'
                                      : 'bg-[#070D1A] text-slate-500 hover:text-slate-200'
                                  }`}
                                >
                                  {pr === 'Primary'
                                    ? lang === 'id'
                                      ? 'Utama'
                                      : 'Top'
                                    : pr === 'Watch'
                                    ? lang === 'id'
                                      ? 'Pantau'
                                      : 'Watch'
                                    : lang === 'id'
                                    ? 'Cad'
                                    : 'Back'}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onStartNegotiation(player)}
                            className="flex min-h-[40px] flex-1 items-center justify-center rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#04120D]"
                          >
                            {lang === 'id' ? 'Negosiasi' : 'Negotiate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAskAgentQuick(player)}
                            className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2.5 text-[11px] font-semibold text-[#38BDF8]"
                          >
                            <PhoneCall className="h-3.5 w-3.5" />
                            {lang === 'id' ? 'Agen' : 'Agent'}
                          </button>
                          {onToggleCompare && (
                            <button
                              type="button"
                              onClick={() => onToggleCompare(player.id)}
                              className={`flex min-h-[40px] items-center justify-center rounded-lg border px-2.5 text-xs ${
                                isCompared
                                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                                  : 'border-slate-700 bg-[#070D1A] text-slate-300'
                              }`}
                            >
                              <Scale className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleShortlist(player.id)}
                            aria-label="Remove from shortlist"
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 bg-[#070D1A] text-slate-400 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 5: DEALS (DEADLINE DAY, OFFER TO CLUBS, INCOMING, LOANS)   */}
          {/* ============================================================== */}
          {hubTab === 'DEALS' && (
            <div className="space-y-4 pb-4">
              {/* Deadline Day Live Studio (when active) */}
              {career.deadlineDayActive && (() => {
                const activeDeals = (career.deadlineDayOffers ?? []).filter((d) => !d.resolved);
                return (
                  <div
                    id="deadline-day-section"
                    className={`rounded-xl border border-amber-500/50 bg-[#1B1207] p-4 space-y-3 ${getFocusHighlightClass(
                      'deadline-day-section',
                    )}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Flame className="h-5 w-5 text-amber-400 shrink-0" />
                        <div>
                          <div className="font-display text-sm font-bold text-amber-300">
                            Deadline Day Live Studio ·{' '}
                            <span className="font-mono text-white tabular-nums">
                              {String(deadlineHour).padStart(2, '0')}:00
                            </span>
                          </div>
                          <p className="text-xs text-amber-100/80">
                            {lang === 'id'
                              ? `Tersisa ${deadlineHoursLeft} jam sebelum penutupan bursa transfer.`
                              : `${deadlineHoursLeft} hours left until the transfer window slams shut.`}
                          </p>
                        </div>
                      </div>
                      {onDeadlineDayStep && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onDeadlineDayStep(1)}
                            className="min-h-[40px] rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                          >
                            +1 {lang === 'id' ? 'Jam' : 'Hr'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeadlineDayStep(2)}
                            className="min-h-[40px] rounded-lg bg-amber-400 px-3.5 text-xs font-bold text-[#1A1002] hover:bg-amber-300"
                          >
                            +2 {lang === 'id' ? 'Jam' : 'Hrs'}
                          </button>
                        </div>
                      )}
                    </div>

                    {activeDeals.length > 0 && (
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {activeDeals.map((deal) => {
                          const dealPlayer = resolvePlayer(deal.playerId, deal.playerName);
                          return (
                            <div
                              key={deal.id}
                              className="flex flex-col justify-between gap-2 rounded-lg border border-amber-500/35 bg-[#110B04] p-3 text-xs"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  {dealPlayer ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectPlayer(dealPlayer)}
                                      className="group inline-flex min-w-0 items-center gap-1.5 text-left font-display font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                                    >
                                      <span className="truncate">{deal.playerName}</span>
                                      <span className="shrink-0 font-mono text-[10px] font-semibold text-[#38BDF8]">
                                        {deal.playerPosition}
                                      </span>
                                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                    </button>
                                  ) : (
                                    <span className="truncate font-display font-bold text-white">
                                      {deal.playerName}
                                    </span>
                                  )}
                                  <span className="shrink-0 font-mono font-bold text-[#10B981] tabular-nums">
                                    {formatIDR(deal.fee, lang)}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-amber-200/80">
                                  {lang === 'id' ? deal.pitchId : deal.pitchEn}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {onAcceptDeadlineOffer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = onAcceptDeadlineOffer(deal.id);
                                      setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                                    }}
                                    className="min-h-[38px] flex-1 rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#04120D]"
                                  >
                                    {lang === 'id' ? 'Terima Cepat' : 'Accept Deal'}
                                  </button>
                                )}
                                {onDismissDeadlineOffer && (
                                  <button
                                    type="button"
                                    onClick={() => onDismissDeadlineOffer(deal.id)}
                                    className="min-h-[38px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300"
                                  >
                                    {lang === 'id' ? 'Tolak' : 'Dismiss'}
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

              {/* Row 1: Incoming Offers + Offer Squad Player to Clubs */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Incoming Offers */}
                <div
                  id="incoming-offers-section"
                  className={`rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-3 ${getFocusHighlightClass(
                    'incoming-offers-section',
                  )}`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                      <Inbox className="h-4 w-4 text-[#38BDF8]" />
                      {lang === 'id' ? `Tawaran Masuk (${pendingOffers.length})` : `Incoming Offers (${pendingOffers.length})`}
                    </h3>
                  </div>
                  {pendingOffers.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-4 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Belum ada tawaran masuk. Gunakan panel "Tawarkan ke Klub" di samping untuk memasarkan pemain surplus Anda.'
                        : 'No pending incoming bids. Use "Offer Player to Clubs" to actively market surplus squad players.'}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {pendingOffers.map((offer) => {
                        const pl = resolvePlayer(offer.playerId);
                        const buyerClub = career.clubs[offer.buyingClubId];
                        const buyerName = buyerClub?.name ?? offer.buyingClubId;
                        const totalFee = offer.feeUpfront + offer.installments;
                        return (
                          <div
                            key={offer.id}
                            className="rounded-lg border border-slate-800 bg-[#070D1A] p-3 space-y-2 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 font-display font-bold text-white">
                                  {pl ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectPlayer(pl)}
                                      className="group inline-flex min-w-0 items-center gap-1 text-left font-display font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                                    >
                                      <span className="truncate">{pl.name}</span>
                                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                    </button>
                                  ) : (
                                    <span>{offer.playerId}</span>
                                  )}
                                  {buyerClub && onInspectClub ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectClub(buyerClub.id)}
                                      className="font-mono text-[11px] font-normal text-slate-400 hover:text-[#38BDF8] hover:underline cursor-pointer"
                                    >
                                      ← {buyerName}
                                    </button>
                                  ) : (
                                    <span className="font-mono text-[11px] font-normal text-slate-400">
                                      ← {buyerName}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                  {offer.dealType === 'LOAN' ? (lang === 'id' ? 'Tawaran Pinjaman' : 'Loan Offer') : (lang === 'id' ? 'Transfer Permanen' : 'Permanent Bid')} ·{' '}
                                  {lang === 'id' ? 'Berlaku hingga' : 'Expires'} {offer.expiresDate}
                                </div>
                              </div>
                              <div className="shrink-0 font-mono text-sm font-bold text-[#10B981] tabular-nums">
                                {formatIDR(totalFee, lang)}
                              </div>
                            </div>
                            {pl && (() => {
                              const dof = evaluateDofIncomingBidValuation(
                                totalFee,
                                pl.marketValue,
                                offer.dealType === 'LOAN',
                              );
                              const verdict = offer.dofValuationVerdict ?? dof.verdict;
                              const badgeCls =
                                verdict === 'ABOVE_VALUE'
                                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                                  : verdict === 'FAIR_VALUE'
                                  ? 'border-sky-500/40 bg-sky-500/12 text-sky-300'
                                  : 'border-amber-500/40 bg-amber-500/12 text-amber-300';
                              const badgeTxt =
                                verdict === 'ABOVE_VALUE'
                                  ? lang === 'id' ? 'DoF: Di Atas Nilai Pasar' : 'DoF: Above Market Value'
                                  : verdict === 'FAIR_VALUE'
                                  ? lang === 'id' ? 'DoF: Harga Pasar Wajar' : 'DoF: Fair Market Offer'
                                  : lang === 'id' ? 'DoF: Di Bawah Nilai Pasar' : 'DoF: Below Value';
                              return (
                                <div className="space-y-1 rounded-md border border-slate-800/80 bg-[#0A1222] px-2.5 py-1.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badgeCls}`}>
                                      {badgeTxt}
                                    </span>
                                    {(offer.buyerReasonId || offer.buyerReasonEn) && (
                                      <span className="truncate text-[10.5px] text-slate-400">
                                        {lang === 'id' ? offer.buyerReasonId : offer.buyerReasonEn}
                                      </span>
                                    )}
                                  </div>
                                  <p className="line-clamp-2 text-[10.5px] text-slate-300">
                                    {lang === 'id'
                                      ? offer.dofValuationNoteId ?? dof.noteId
                                      : offer.dofValuationNoteEn ?? dof.noteEn}
                                  </p>
                                </div>
                              );
                            })()}
                            {onRespondIncomingOffer && (
                              <div className="grid grid-cols-3 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onRespondIncomingOffer(offer.id, 'ACCEPT')}
                                  className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-[#10B981] text-xs font-bold text-[#04120D]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  {lang === 'id' ? 'Terima' : 'Accept'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRespondIncomingOffer(offer.id, 'COUNTER')}
                                  className="min-h-[40px] rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/12 text-xs font-semibold text-[#38BDF8]"
                                >
                                  {lang === 'id' ? 'Naikkan +15%' : 'Counter +15%'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRespondIncomingOffer(offer.id, 'REJECT')}
                                  className="min-h-[40px] rounded-lg border border-red-500/40 bg-red-500/10 text-xs font-semibold text-red-300"
                                >
                                  {lang === 'id' ? 'Tolak' : 'Reject'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Offer Own Squad Player to Clubs (Active Selling!) */}
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-3">
                  <div>
                    <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                      <Tag className="h-4 w-4 text-[#10B981]" />
                      {lang === 'id' ? 'Tawarkan Pemain ke Klub Lain' : 'Offer Squad Player to Clubs'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Pasarkan pemain surplus secara aktif untuk memicu tawaran masuk dari klub yang membutuhkan.'
                        : 'Actively circulate surplus players to trigger realistic incoming bids from interested clubs.'}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <select
                      value={offerOutPlayerId}
                      onChange={(e) => setOfferOutPlayerId(e.target.value)}
                      className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-xs text-white"
                    >
                      <option value="">
                        {lang === 'id' ? '— Pilih Pemain Skuad Anda —' : '— Select Your Squad Player —'}
                      </option>
                      {ownSeniorSquad.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name} ({pl.position}, {pl.age} th · CA {pl.ca} · {formatIDR(pl.marketValue, lang)})
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-2 gap-2">
                      {(['PERMANENT', 'LOAN'] as const).map((dt) => (
                        <button
                          key={dt}
                          type="button"
                          onClick={() => setOfferOutDealType(dt)}
                          className={`min-h-[38px] rounded-lg border text-xs font-semibold ${
                            offerOutDealType === dt
                              ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                              : 'border-slate-800 bg-[#070D1A] text-slate-400'
                          }`}
                        >
                          {dt === 'PERMANENT'
                            ? lang === 'id'
                              ? 'Jual Permanen'
                              : 'Sell Permanently'
                            : lang === 'id'
                            ? 'Tawarkan Pinjaman'
                            : 'Offer for Loan'}
                        </button>
                      ))}
                    </div>

                    {offerOutPlayerId && career.players[offerOutPlayerId] && (
                      <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3 space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">
                            {lang === 'id' ? 'Harga Permintaan' : 'Asking Price'} ({offerOutPct}%)
                          </span>
                          <span className="font-mono font-bold text-[#10B981] tabular-nums">
                            {formatIDR(
                              Math.round(((career.players[offerOutPlayerId].marketValue * offerOutPct) / 100) / 25_000_000) *
                                25_000_000,
                              lang,
                            )}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={135}
                          step={5}
                          value={offerOutPct}
                          onChange={(e) => setOfferOutPct(Number(e.target.value))}
                          className="w-full accent-[#10B981]"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!offerOutPlayerId || !onOfferToClubs}
                      onClick={handleSubmitOfferOut}
                      className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-4 text-xs font-bold text-[#04120D] hover:bg-[#34D399] disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Edarkan ke Klub Peminat' : 'Circulate Offer to Clubs'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Active Loans + Send Out on Loan + Transfer Feed */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Active Loans & Send Out on Loan */}
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-3">
                  <h3 className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? `Pusat Pinjaman Aktif (${activeLoans.length})` : `Active Loans Hub (${activeLoans.length})`}
                  </h3>
                  {activeLoans.length > 0 && (
                    <div className="space-y-2">
                      {activeLoans.map((loan) => {
                        const isIncoming = loan.toClubId === userClub.id;
                        const loanPlayer = resolvePlayer(loan.playerId, loan.playerName);
                        const counterpartyClub = career.clubs[isIncoming ? loan.fromClubId : loan.toClubId];
                        return (
                          <div
                            key={loan.playerId}
                            className="rounded-lg border border-slate-800 bg-[#070D1A] p-3 text-xs space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                {loanPlayer ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectPlayer(loanPlayer)}
                                    className="group inline-flex min-w-0 items-center gap-1 text-left font-display font-bold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                                  >
                                    <span className="truncate">{loan.playerName}</span>
                                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                  </button>
                                ) : (
                                  <div className="font-display font-bold text-white">{loan.playerName}</div>
                                )}
                                <div className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                                  {isIncoming
                                    ? lang === 'id'
                                      ? `Pinjam Masuk${counterpartyClub ? ` (${counterpartyClub.shortName})` : ''} · Gaji ${loan.wageSplitPct}%`
                                      : `Loaned In${counterpartyClub ? ` (${counterpartyClub.shortName})` : ''} · ${loan.wageSplitPct}% Wage`
                                    : lang === 'id'
                                    ? `Dipinjamkan Keluar${counterpartyClub ? ` → ${counterpartyClub.shortName}` : ''} · Gaji ${loan.wageSplitPct}%`
                                    : `Loaned Out${counterpartyClub ? ` → ${counterpartyClub.shortName}` : ''} · ${loan.wageSplitPct}% Wage`}
                                  {loan.optionToBuyFee > 0 && ` · Opsi Beli ${formatIDR(loan.optionToBuyFee, lang)}`}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {isIncoming && loan.optionToBuyFee > 0 && onActivateLoanBuyOption && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onActivateLoanBuyOption(loan.id);
                                    setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                                  }}
                                  className="min-h-[36px] rounded-lg bg-[#10B981]/15 border border-[#10B981]/45 px-2.5 text-[11px] font-semibold text-[#10B981]"
                                >
                                  {lang === 'id' ? 'Permanenkan' : 'Activate Buy'}
                                </button>
                              )}
                              {!isIncoming && loan.canRecall && onRecallLoanPlayer && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onRecallLoanPlayer(loan.id);
                                    setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                                  }}
                                  className="min-h-[36px] rounded-lg border border-[#38BDF8]/45 bg-[#38BDF8]/12 px-2.5 text-[11px] font-semibold text-[#38BDF8]"
                                >
                                  {lang === 'id' ? 'Panggil Kembali' : 'Recall Player'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick Send Player Out on Loan */}
                  {onSendPlayerOutOnLoan && (
                    <div className="space-y-2 border-t border-slate-800 pt-3">
                      <div className="text-xs font-semibold text-slate-200">
                        {lang === 'id' ? 'Kirim Pemain Pinjaman Langsung' : 'Send Player Out on Direct Loan'}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <select
                          value={
                            directLoanableSquad.some((pl) => pl.id === loanOutPlayerId)
                              ? loanOutPlayerId
                              : ''
                          }
                          onChange={(e) => setLoanOutPlayerId(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-white"
                        >
                          <option value="">{lang === 'id' ? 'Pilih Pemain...' : 'Select Player...'}</option>
                          {directLoanableSquad.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.name} ({pl.position}, {pl.age} th)
                            </option>
                          ))}
                        </select>
                        <select
                          value={loanOutDestClubId}
                          onChange={(e) => setLoanOutDestClubId(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-white"
                        >
                          <option value="">{lang === 'id' ? 'Klub Tujuan...' : 'Destination Club...'}</option>
                          {destinationClubsForLoan.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.shortName})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {lang === 'id' ? 'Porsi Gaji Peminjam:' : 'Borrower Wage %:'} {loanOutWageSplit}%
                        </span>
                        <input
                          type="range"
                          min={20}
                          max={100}
                          step={10}
                          value={loanOutWageSplit}
                          onChange={(e) => setLoanOutWageSplit(Number(e.target.value))}
                          className="w-32 accent-[#38BDF8]"
                        />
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
                            setActionFeedback({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                            if (res.ok) {
                              setLoanOutPlayerId('');
                              setLoanOutDestClubId('');
                              setLoanOutBuyOpt(0);
                            }
                          }}
                          className="min-h-[38px] rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-3 text-xs font-semibold text-[#38BDF8] disabled:opacity-40"
                        >
                          {lang === 'id' ? 'Pinjamkan' : 'Loan Out'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Global Transfer Feed */}
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-2.5">
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                    <Clock className="h-4 w-4 text-[#38BDF8]" />
                    {lang === 'id' ? 'Arus Transfer Terkini' : 'Latest Transfer Feed'}
                  </h3>
                  {career.transferFeed.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-4 text-xs text-slate-400">
                      {lang === 'id' ? 'Belum ada transaksi transfer musim ini.' : 'No completed transfers yet this season.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/80 lg:max-h-[360px] lg:overflow-y-auto lg:pr-1">
                      {career.transferFeed.slice(0, 20).map((tf) => {
                        const tfPlayer = resolvePlayer(tf.playerId, tf.playerName);
                        return (
                          <div key={tf.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                            <div className="min-w-0">
                              {tfPlayer ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(tfPlayer)}
                                  className="group inline-flex max-w-full items-center gap-1 truncate text-left font-semibold text-white transition-colors hover:text-[#38BDF8] hover:underline cursor-pointer"
                                >
                                  <span className="truncate">{tf.playerName}</span>
                                  <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#38BDF8]" />
                                </button>
                              ) : (
                                <div className="truncate font-semibold text-white">{tf.playerName}</div>
                              )}
                              <div className="truncate text-[11px] text-slate-400">
                                {tf.fromClubName} → {tf.toClubName} · {tf.date}
                              </div>
                            </div>
                            <div className="shrink-0 font-mono text-xs font-bold text-[#10B981] tabular-nums">
                              {tf.fee === 0 ? (lang === 'id' ? 'Gratis' : 'Free') : formatIDR(tf.fee, lang)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </SubTabPanel>
      </div>

      {/* ================================================================== */}
      {/* MOBILE FILTER BOTTOM SHEET (< lg)                                  */}
      {/* ================================================================== */}
      {mobileFilterOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileFilterOpen(false)}
        >
          <div
            className="w-full max-h-[94dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-slate-700 bg-[#0E172A] p-3 pb-8 space-y-3.5 sm:p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-700" />
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-white">
                {lang === 'id' ? 'Filter Bursa Pemain' : 'Market Filters'}
              </h4>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="mb-1 text-slate-400">{lang === 'id' ? 'Posisi' : 'Position'}</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setPosFilter(pos)}
                      className={`min-h-[42px] rounded-lg border font-semibold ${
                        posFilter === pos
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                          : 'border-slate-800 bg-[#070D1A] text-slate-400'
                      }`}
                    >
                      {pos === 'ALL' ? (lang === 'id' ? 'Semua' : 'All') : pos}
                    </button>
                  ))}
                </div>
              </div>

              {marketSegment === 'ALL_CLUBS' && (
                <div>
                  <div className="mb-1 text-slate-400">{lang === 'id' ? 'Liga / Wilayah' : 'League / Region'}</div>
                  <select
                    value={leagueFilter}
                    onChange={(e) => setLeagueFilter(e.target.value as MarketLeagueFilter)}
                    className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-xs text-white"
                  >
                    <option value="ALL">{lang === 'id' ? 'Semua Liga & Wilayah' : 'All Leagues'}</option>
                    <option value="ID_ALL">Indonesia</option>
                    <option value="LIGA_1">{TIER_LABELS.LIGA_1.id}</option>
                    <option value="LIGA_2">{TIER_LABELS.LIGA_2.id}</option>
                    <option value="ASIA_ALL">Asia</option>
                    <option value="EUROPE_ALL">Europe</option>
                    {ALL_WORLD_LEAGUES.map((wl) => (
                      <option key={wl.id} value={wl.id}>
                        {wl.shortName} ({wl.nationId})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="mb-1 text-slate-400">{lang === 'id' ? 'Usia Maks' : 'Max Age'}</div>
                  <select
                    value={maxAgeFilter}
                    onChange={(e) => setMaxAgeFilter(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-xs text-white"
                  >
                    <option value={38}>{lang === 'id' ? 'Semua Usia' : 'Any Age'}</option>
                    <option value={21}>U-21</option>
                    <option value={23}>U-23</option>
                    <option value={27}>≤ 27</option>
                    <option value={30}>≤ 30</option>
                  </select>
                </div>
                <div>
                  <div className="mb-1 text-slate-400">{lang === 'id' ? 'Urutkan' : 'Sort By'}</div>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as MarketSortKey)}
                    className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-xs text-white"
                  >
                    <option value="VALUE">{lang === 'id' ? 'Nilai Pasar' : 'Market Value'}</option>
                    <option value="FIT">{lang === 'id' ? 'Kecocokan Taktik' : 'Tactical Fit'}</option>
                    <option value="AGE">{lang === 'id' ? 'Termuda' : 'Youngest'}</option>
                    <option value="CONTRACT">{lang === 'id' ? 'Sisa Kontrak' : 'Contract'}</option>
                  </select>
                </div>
              </div>

              {(marketSegment === 'FREE_AGENTS' || marketSegment === 'FREE_LOAN') && realFreeAgentCount > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyRealFreeAgents((v) => !v)}
                  className={`min-h-[44px] w-full rounded-lg border font-semibold ${
                    onlyRealFreeAgents
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-[#070D1A] text-slate-300'
                  }`}
                >
                  {lang === 'id'
                    ? `Hanya Bintang Bebas Asli (${realFreeAgentCount})`
                    : `Real Free Agents Only (${realFreeAgentCount})`}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyListed((v) => !v)}
                  className={`min-h-[44px] rounded-lg border font-semibold ${
                    onlyListed
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                      : 'border-slate-800 bg-[#070D1A] text-slate-400'
                  }`}
                >
                  {lang === 'id' ? 'Daftar Jual/Pinjam' : 'Listed Only'}
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyRealistic((v) => !v)}
                  className={`min-h-[44px] rounded-lg border font-semibold ${
                    onlyRealistic
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                      : 'border-slate-800 bg-[#070D1A] text-slate-400'
                  }`}
                >
                  {lang === 'id' ? 'Realistis Saja' : 'Realistic Only'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileFilterOpen(false)}
              className="min-h-[46px] w-full rounded-xl bg-[#10B981] text-xs font-bold text-[#04120D]"
            >
              {lang === 'id' ? `Terapkan (${marketPlayers.length} pemain)` : `Apply (${marketPlayers.length} players)`}
            </button>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MOBILE QUICK SCOUT DOSSIER BOTTOM SHEET (< lg)                     */}
      {/* ================================================================== */}
      {mobileDossierOpen && selectedPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/75 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileDossierOpen(false)}
        >
          <div
            className="w-full max-h-[94dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-slate-700 bg-[#0E172A] p-3 pb-8 sm:p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-700" />
            {renderDossierContent(selectedPlayer, true)}
          </div>
        </div>
      )}
    </div>
  );
};
