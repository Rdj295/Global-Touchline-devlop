import React, { useEffect, useMemo, useState } from 'react';
import { useFocusTarget } from '../hooks/useFocusTarget';
import {
  ArrowUpDown,
  Search,
  Users,
  HeartHandshake,
  Crown,
  Megaphone,
  Award,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Check,
  MessageSquareWarning,
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  X,
  BarChart3,
  Scale,
  Hash,
  Wand2,
} from 'lucide-react';
import { AnimatedNumber, SlidingActivePill, SubTabPanel } from './FMWidgets';
import {
  ActiveNavTab,
  CareerState,
  InteractionTone,
  Language,
  Player,
  PlayerPromiseType,
  Position,
  PositionCategory,
  TeamMeetingRecord,
} from '../types/game';
import { getPositionCategory } from '../data/formations';
import { SQUAD_ROLE_META } from '../data/visualAssets';
import { formatIDR, TEXT, tr } from '../i18n/translations';
import { getPlayerScoutView } from '../engine/fmEngine';
import { computeClubDynamics30, PLAYER_PROMISE_PRESETS_30 } from '../engine/clubSystemsEngine';
import { buildDefaultCaptainOrder, computeBestXI } from '../engine/clubSystemsEngine';
import {
  ConcernResolutionAction,
  TEAM_MEETING_TOPICS,
} from '../engine/clubSystemsEngine';
import { computePlayingTimeStatus, getSquadRegistrationStatus } from '../engine/seasonEngine';
import {
  getClubRetiredNumbers,
  getRetiredNumberInfo,
  isSpanishStyleNumberingClub,
  MAX_SQUAD_NUMBER,
  validateClubShirtNumberAssignment,
} from '../engine/transferEngine';
import { FMStarRating, FMMoraleIndicator, PlayerStatusCues } from './FMWidgets';
import { NationFlag, PlayerAvatar } from './MediaVisuals';
import { SquadAgePotentialScatter, TacticalRadarChart, RadarAxisItem } from './VisualAnalyticsCharts';
import { ContractRenewalProposal, ContractRenewalResult } from '../engine/playerProfileEngine';
import { getExpiringContractPlayers } from '../engine/recruitmentOverhaulEngine';
import { BatchRenewalDrawer } from './recruitment/BatchRenewalDrawer';
import { SquadMoraleRotationPanel } from './squad/SquadMoraleRotationPanel';

interface SquadViewProps {
  career: CareerState;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onHoldTeamMeeting?: (moraleDelta: number, summaryId: string, summaryEn: string) => void;
  onRunInteractiveMeeting?: (topicId: string, tone: InteractionTone) => TeamMeetingRecord | null;
  onResolveConcern?: (
    concernId: string,
    action: ConcernResolutionAction,
  ) => { messageId: string; messageEn: string } | null;
  onCreatePlayerPromise?: (
    playerId: string,
    type: PlayerPromiseType,
  ) => { ok: boolean; messageId: string; messageEn: string };
  onUpdateCaptainOrder?: (captainOrder: string[]) => void;
  onUpdateShirtNumber?: (playerId: string, newNumber: number) => void;
  onAutoAssignSquadNumbers?: () => void;
  onTidySeniorSquad?: () => {
    demotedToU21Count: number;
    loanListedCount: number;
    remainingSeniorCount: number;
  };
  onApplyBestXI?: (slotPlayerIds: Array<{ slotIndex: number; playerId: string }>) => void;
  onAutoRegisterSquad?: () => void;
  onTogglePlayerRegistration?: (playerId: string) => void;
  compareIds?: string[];
  onToggleCompare?: (playerId: string) => void;
  onRenewContract?: (playerId: string, offer: ContractRenewalProposal) => ContractRenewalResult;
  onNavigate?: (tab: ActiveNavTab, focusTarget?: string) => void;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
}

type SortKey =
  | 'shirtNumber'
  | 'ca'
  | 'dynamicPa'
  | 'age'
  | 'fitness'
  | 'goals'
  | 'assists'
  | 'rating'
  | 'contractYears';

type SquadChipFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT' | 'EXPIRING' | 'ACADEMY' | 'LOANED';

function getPosBadgeClass(pos: Position): string {
  const cat = getPositionCategory(pos);
  if (cat === 'GK') return 'border-amber-500/45 bg-amber-500/15 text-amber-300';
  if (cat === 'DEF') return 'border-sky-500/45 bg-sky-500/15 text-sky-300';
  if (cat === 'MID') return 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300';
  return 'border-rose-500/45 bg-rose-500/15 text-rose-300';
}

function getAbilityTier(ca: number): { label: string; cls: string } {
  if (ca >= 85) return { label: 'S', cls: 'border-amber-400/60 bg-amber-500/20 text-amber-200' };
  if (ca >= 78) return { label: 'A+', cls: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200' };
  if (ca >= 72) return { label: 'A', cls: 'border-sky-400/55 bg-sky-500/18 text-sky-200' };
  if (ca >= 66) return { label: 'B+', cls: 'border-indigo-400/50 bg-indigo-500/18 text-indigo-200' };
  if (ca >= 58) return { label: 'B', cls: 'border-slate-500/50 bg-slate-700/40 text-slate-200' };
  return { label: 'C', cls: 'border-slate-700 bg-slate-900/70 text-slate-400' };
}

export const SquadView: React.FC<SquadViewProps> = ({
  career,
  lang,
  onInspectPlayer,
  onHoldTeamMeeting,
  onRunInteractiveMeeting,
  onResolveConcern,
  onCreatePlayerPromise,
  onUpdateCaptainOrder,
  onUpdateShirtNumber,
  onAutoAssignSquadNumbers,
  onTidySeniorSquad,
  onApplyBestXI,
  onAutoRegisterSquad,
  onTogglePlayerRegistration,
  compareIds = [],
  onToggleCompare,
  onRenewContract,
  focusTarget,
  onClearFocusTarget,
}) => {
  const [squadTab, setSquadTab] = useState<'SENIOR' | 'NUMBERS' | 'ANALYTICS' | 'DYNAMICS' | 'BEST_XI'>(() =>
    focusTarget === 'player-concerns-section' ? 'DYNAMICS' : 'SENIOR',
  );
  const [batchRenewalOpen, setBatchRenewalOpen] = useState(false);

  useEffect(() => {
    if (focusTarget === 'player-concerns-section') setSquadTab('DYNAMICS');
    else if (focusTarget === 'squad-expiring-section') {
      setSquadTab('SENIOR');
      setSquadFilter('EXPIRING');
    } else if (focusTarget === 'squad-registration-section' || focusTarget === 'squad-senior-section') {
      setSquadTab('SENIOR');
    }
  }, [focusTarget]);

  const { getFocusHighlightClass } = useFocusTarget(focusTarget, onClearFocusTarget);
  const [squadFilter, setSquadFilter] = useState<SquadChipFilter>(() =>
    focusTarget === 'squad-expiring-section' ? 'EXPIRING' : 'ALL',
  );
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('ca');
  const [sortDesc, setSortDesc] = useState(true);
  const [meetingTopicId, setMeetingTopicId] = useState<string>(TEAM_MEETING_TOPICS[0].id);
  const [meetingTone, setMeetingTone] = useState<InteractionTone>('Passionate');
  const [meetingFeedback, setMeetingFeedback] = useState<string | null>(null);
  const [lastMeetingResult, setLastMeetingResult] = useState<TeamMeetingRecord | null>(null);
  const [concernFeedback, setConcernFeedback] = useState<string | null>(null);
  const [promisePlayerId, setPromisePlayerId] = useState<string>('');
  const [promiseType, setPromiseType] = useState<PlayerPromiseType>('START_MATCHES');
  const [promiseFeedback, setPromiseFeedback] = useState<string | null>(null);
  const [dragCaptainIdx, setDragCaptainIdx] = useState<number | null>(null);
  const [bestXiApplied, setBestXiApplied] = useState(false);
  const [tidyFeedback, setTidyFeedback] = useState<string | null>(null);

  const userClub = career.clubs[career.userClubId];
  const dynamics = useMemo(
    () =>
      career.clubDynamics?.hierarchy && career.clubDynamics?.socialGroups
        ? career.clubDynamics
        : computeClubDynamics30(userClub, career.players, career.clubDynamics),
    [career.clubDynamics, career.players, userClub],
  );
  const startingIds = useMemo(
    () => new Set(userClub.tactics.slots.map((s) => s.playerId).filter(Boolean) as string[]),
    [userClub],
  );
  const regStatus = useMemo(
    () => getSquadRegistrationStatus(career, career.userClubId),
    [career],
  );
  const registeredIdSet = useMemo(() => new Set(regStatus.registeredIds), [regStatus.registeredIds]);
  const bestXISlots = useMemo(
    () => computeBestXI(userClub, career.players),
    [userClub, career.players],
  );
  const captainOrderIds = useMemo(() => {
    const raw =
      userClub.captainOrder && userClub.captainOrder.length > 0
        ? userClub.captainOrder
        : buildDefaultCaptainOrder(userClub, career.players);
    return raw.filter((id) => Boolean(career.players[id]));
  }, [userClub, career.players]);

  const moveCaptainIndex = (fromIdx: number, toIdx: number) => {
    if (!onUpdateCaptainOrder) return;
    if (toIdx < 0 || toIdx >= captainOrderIds.length || fromIdx === toIdx) return;
    const next = [...captainOrderIds];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onUpdateCaptainOrder(next);
  };

  const allClubPlayers = useMemo(
    () =>
      Object.values(career.players).filter(
        (p) => p.clubId === career.userClubId && !(p.isLoanedOut && p.loanedFromClubId === career.userClubId),
      ),
    [career.players, career.userClubId],
  );
  const seniorPlayersAll = useMemo(() => allClubPlayers.filter((p) => !p.isAcademy), [allClubPlayers]);
  const academyPlayersAll = useMemo(() => allClubPlayers.filter((p) => p.isAcademy), [allClubPlayers]);
  const loanedOutPlayersAll = useMemo(
    () =>
      Object.values(career.players).filter(
        (p) => p.loanedFromClubId === career.userClubId && (p.isLoanedOut || p.clubId !== career.userClubId),
      ),
    [career.players, career.userClubId],
  );

  const expiringEntries = useMemo(
    () => getExpiringContractPlayers(career, career.userClubId),
    [career],
  );
  const expiringIdSet = useMemo(
    () => new Set(expiringEntries.map((e) => e.player.id)),
    [expiringEntries],
  );

  const filterCounts = useMemo(() => {
    const gk = seniorPlayersAll.filter((p) => getPositionCategory(p.position) === 'GK').length;
    const def = seniorPlayersAll.filter((p) => getPositionCategory(p.position) === 'DEF').length;
    const mid = seniorPlayersAll.filter((p) => getPositionCategory(p.position) === 'MID').length;
    const att = seniorPlayersAll.filter((p) => getPositionCategory(p.position) === 'FWD').length;
    return {
      ALL: seniorPlayersAll.length,
      GK: gk,
      DEF: def,
      MID: mid,
      ATT: att,
      EXPIRING: expiringEntries.length,
      ACADEMY: academyPlayersAll.length,
      LOANED: loanedOutPlayersAll.length,
    };
  }, [seniorPlayersAll, academyPlayersAll, loanedOutPlayersAll, expiringEntries.length]);

  const players = useMemo(() => {
    const q = search.trim().toLowerCase();
    const basePool =
      squadFilter === 'ACADEMY'
        ? academyPlayersAll
        : squadFilter === 'LOANED'
        ? loanedOutPlayersAll
        : seniorPlayersAll;
    return basePool
      .filter((p) => {
        if (squadFilter === 'GK' && getPositionCategory(p.position) !== 'GK') return false;
        if (squadFilter === 'DEF' && getPositionCategory(p.position) !== 'DEF') return false;
        if (squadFilter === 'MID' && getPositionCategory(p.position) !== 'MID') return false;
        if (squadFilter === 'ATT' && getPositionCategory(p.position) !== 'FWD') return false;
        if (squadFilter === 'EXPIRING' && !expiringIdSet.has(p.id)) return false;
        if (q && !p.name.toLowerCase().includes(q) && !p.position.toLowerCase().includes(q) && !String(p.shirtNumber).includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const getVal = (p: Player) => {
          if (sortKey === 'rating') {
            return p.seasonStats.ratingCount ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 0;
          }
          if (sortKey === 'goals') return p.seasonStats.goals;
          if (sortKey === 'assists') return p.seasonStats.assists;
          return p[sortKey];
        };
        const diff = getVal(a) - getVal(b);
        return sortDesc ? -diff : diff;
      });
  }, [seniorPlayersAll, academyPlayersAll, loanedOutPlayersAll, squadFilter, search, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc(!sortDesc);
    else {
      setSortKey(key);
      setSortDesc(key !== 'shirtNumber');
    }
  };

  const seniorCount = seniorPlayersAll.length;
  const currentYear = Number(career.currentDate.slice(0, 4)) || 2025;

  const squadRadarAxes: RadarAxisItem[] = useMemo(() => {
    const pool = seniorPlayersAll.length > 0 ? seniorPlayersAll : allClubPlayers;
    if (pool.length === 0) return [];
    const avgAttr = (fn: (p: Player) => number) =>
      Math.min(100, Math.round((pool.reduce((s, p) => s + fn(p), 0) / pool.length / 20) * 100));
    return [
      {
        label: lang === 'id' ? 'Serangan' : 'Attack',
        primary: avgAttr((p) => (p.attributes.finishing + p.attributes.offTheBall + p.attributes.dribbling) / 3),
      },
      {
        label: lang === 'id' ? 'Kreasi' : 'Creation',
        primary: avgAttr((p) => (p.attributes.passing + p.attributes.vision + p.attributes.firstTouch) / 3),
      },
      {
        label: lang === 'id' ? 'Bertahan' : 'Defense',
        primary: avgAttr((p) => (p.attributes.tackling + p.attributes.positioning + p.attributes.aerial) / 3),
      },
      {
        label: lang === 'id' ? 'Fisik' : 'Physical',
        primary: avgAttr((p) => (p.attributes.stamina + p.attributes.strength + p.attributes.agility) / 3),
      },
      {
        label: lang === 'id' ? 'Kecepatan' : 'Pace',
        primary: avgAttr((p) => (p.attributes.pace + p.attributes.acceleration) / 2),
      },
      {
        label: lang === 'id' ? 'Mental' : 'Mental',
        primary: avgAttr((p) => (p.attributes.decisions + p.attributes.composure + p.attributes.determination) / 3),
      },
    ];
  }, [seniorPlayersAll, allClubPlayers, lang]);

  const depthByLine = useMemo(() => {
    const cats: PositionCategory[] = ['GK', 'DEF', 'MID', 'FWD'];
    return cats.map((cat) => {
      const list = seniorPlayersAll.filter((p) => getPositionCategory(p.position) === cat);
      const avg = list.length ? Math.round(list.reduce((s, p) => s + p.ca, 0) / list.length) : 0;
      const best = list.length ? Math.max(...list.map((p) => p.ca)) : 0;
      const u21 = allClubPlayers.filter((p) => getPositionCategory(p.position) === cat && p.age <= 21).length;
      return { cat, count: list.length, avg, best, u21 };
    });
  }, [seniorPlayersAll, allClubPlayers]);

  const youthPathwayPlayers = useMemo(
    () =>
      allClubPlayers
        .filter((p) => p.age <= 23)
        .sort((a, b) => b.dynamicPa - a.dynamicPa || b.ca - a.ca)
        .slice(0, 12),
    [allClubPlayers],
  );

  const teamLeaders = dynamics.teamLeaderIds
    .map((id) => career.players[id])
    .filter((p): p is Player => Boolean(p));
  const influentialPlayers = dynamics.influentialIds
    .map((id) => career.players[id])
    .filter((p): p is Player => Boolean(p));

  const meetingCooldown =
    dynamics.lastMeetingDate &&
    Math.abs(
      new Date(career.currentDate + 'T12:00:00Z').getTime() -
        new Date(dynamics.lastMeetingDate + 'T12:00:00Z').getTime(),
    ) <
      14 * 86400_000;

  const openConcerns = useMemo(
    () => (career.playerConcerns ?? []).filter((c) => !c.resolved && Boolean(career.players[c.playerId])),
    [career.playerConcerns, career.players],
  );
  const promisesList = useMemo(
    () => (career.playerPromises ?? []).filter((pr) => Boolean(career.players[pr.playerId])),
    [career.playerPromises, career.players],
  );
  const captainPlayer = captainOrderIds[0] ? career.players[captainOrderIds[0]] : null;
  const selectedTopic =
    TEAM_MEETING_TOPICS.find((t) => t.id === meetingTopicId) ?? TEAM_MEETING_TOPICS[0];

  const triggerTeamMeeting = () => {
    if (meetingCooldown) return;
    if (onRunInteractiveMeeting) {
      const rec = onRunInteractiveMeeting(meetingTopicId, meetingTone);
      if (rec) {
        setLastMeetingResult(rec);
        setMeetingFeedback(
          lang === 'id'
            ? `Rapat "${rec.topicLabelId}" selesai! ${rec.positiveCount} pemain merespons positif, ${rec.neutralCount} netral${rec.negativeCount > 0 ? `, ${rec.negativeCount} kurang puas` : ''}.`
            : `Meeting "${rec.topicLabelEn}" complete! ${rec.positiveCount} positive reactions, ${rec.neutralCount} neutral${rec.negativeCount > 0 ? `, ${rec.negativeCount} unhappy` : ''}.`,
        );
      }
      return;
    }
    const delta = meetingTone === 'Passionate' ? 6 : meetingTone === 'Calm' ? 4 : meetingTone === 'Assertive' ? 3 : 2;
    const msgId = 'Rapat ruang ganti berlangsung kondusif dan mempererat kebersamaan tim.';
    const msgEn = 'The squad team meeting boosted dressing room unity and focus.';
    setMeetingFeedback(lang === 'id' ? msgId : msgEn);
    onHoldTeamMeeting?.(delta, msgId, msgEn);
  };

  const handleConcernAction = (concernId: string, action: ConcernResolutionAction) => {
    if (!onResolveConcern) return;
    const res = onResolveConcern(concernId, action);
    if (res) {
      setConcernFeedback(lang === 'id' ? res.messageId : res.messageEn);
      window.setTimeout(() => setConcernFeedback(null), 4200);
    }
  };

  const filterChipItems: Array<{ id: SquadChipFilter; label: string; count: number }> = [
    { id: 'ALL', label: tr(lang, TEXT.teamHub.all), count: filterCounts.ALL },
    { id: 'GK', label: 'GK', count: filterCounts.GK },
    { id: 'DEF', label: 'DEF', count: filterCounts.DEF },
    { id: 'MID', label: 'MID', count: filterCounts.MID },
    { id: 'ATT', label: 'ATT', count: filterCounts.ATT },
    { id: 'EXPIRING', label: lang === 'id' ? 'Kontrak ≤1th' : 'Expiring ≤1y', count: filterCounts.EXPIRING },
    { id: 'ACADEMY', label: tr(lang, TEXT.teamHub.academy), count: filterCounts.ACADEMY },
    { id: 'LOANED', label: tr(lang, TEXT.teamHub.loanedOut), count: filterCounts.LOANED },
  ];

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Classic Squad Header & 5-Tab Workspace Strip */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0E172A] px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-[#10B981]" />
            <h1 className="truncate font-display text-base font-bold text-white">
              {lang === 'id' ? 'Skuad & Dinamika Tim' : 'Squad & Team Dynamics'}
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {userClub.name} · {seniorCount} {lang === 'id' ? 'pemain senior' : 'senior players'} ·{' '}
            {academyPlayersAll.length} {lang === 'id' ? 'akademi' : 'academy'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#070D1A] p-1">
          {(
            [
              { id: 'SENIOR' as const, label: lang === 'id' ? 'Skuad Utama' : 'First Team', Icon: Users, badge: 0 },
              { id: 'NUMBERS' as const, label: lang === 'id' ? 'Nomor & Kapten' : 'Numbers & Captains', Icon: Hash, badge: 0 },
              { id: 'BEST_XI' as const, label: 'Best XI', Icon: Award, badge: 0 },
              { id: 'DYNAMICS' as const, label: lang === 'id' ? 'Dinamika' : 'Dynamics', Icon: HeartHandshake, badge: openConcerns.length },
              { id: 'ANALYTICS' as const, label: lang === 'id' ? 'Analitik' : 'Analytics', Icon: BarChart3, badge: 0 },
            ] as const
          ).map(({ id, label, Icon, badge }) => {
            const active = squadTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSquadTab(id)}
                className={`gt-pressable relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active ? 'text-[#10B981]' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {active && (
                  <SlidingActivePill layoutId="squad-subtab-pill" className="absolute inset-0 rounded-md bg-[#152238]" />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10">{label}</span>
                {badge > 0 && (
                  <span className="relative z-10 rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Squad Morale, Promises & Rotation Planner Strip */}
      {squadTab === 'SENIOR' && (
        <SquadMoraleRotationPanel
          career={career}
          lang={lang}
          seniorPlayers={seniorPlayersAll}
          onInspectPlayer={onInspectPlayer}
          onOpenDynamicsTab={() => setSquadTab('DYNAMICS')}
          onRotateSwaps={onApplyBestXI}
        />
      )}

      {/* Filter Bar (Only on Squad Table View) */}
      {squadTab === 'SENIOR' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-3 py-2.5 text-xs">
          {/* Search Input */}
          <div className="relative w-full shrink-0 sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr(lang, TEXT.teamHub.searchPlayers)}
              className="h-8 w-full rounded-lg border border-slate-700/80 bg-[#070D1A] pr-7 pl-8 text-xs text-slate-100 placeholder:text-slate-400 focus:border-[#10B981] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={lang === 'id' ? 'Hapus pencarian' : 'Clear search'}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter Chips with Live Counters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {filterChipItems.map((chip) => {
              const active = squadFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setSquadFilter(chip.id)}
                  className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 font-display text-[11px] tracking-wider transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#10B981]/60 bg-[#10B981]/15 font-bold text-[#10B981]'
                      : 'border-slate-800 bg-[#070D1A] font-semibold text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-emerald-200' : 'text-slate-400'
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Utility Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {onRenewContract && expiringEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setBatchRenewalOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {lang === 'id'
                    ? `Perpanjang (${expiringEntries.length})`
                    : `Batch Renew (${expiringEntries.length})`}
                </span>
              </button>
            )}
            {onAutoAssignSquadNumbers && (
              <button
                type="button"
                onClick={onAutoAssignSquadNumbers}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                title={lang === 'id' ? 'Atur otomatis nomor punggung 1–99' : 'Auto-assign realistic 1–99 numbers'}
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'No. Auto' : 'Auto #'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <SubTabPanel panelKey={`${squadTab}-${squadFilter}`} className="flex flex-col gap-4">
      {squadTab === 'ANALYTICS' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="min-w-0 md:col-span-7">
              <SquadAgePotentialScatter
                players={allClubPlayers}
                lang={lang}
                onInspectPlayer={onInspectPlayer}
              />
            </div>
            <div className="min-w-0 md:col-span-5">
              <TacticalRadarChart
                title={lang === 'id' ? 'Profil Atribut Skuad (6-Dimensi)' : 'Squad 6-Axis Attribute Profile'}
                subtitle={
                  lang === 'id'
                    ? `Rata-rata atribut inti ${seniorCount} pemain tim utama`
                    : `Average core attributes across ${seniorCount} first-team players`
                }
                axes={squadRadarAxes}
                primaryLabel={userClub.shortName}
                size={240}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            {/* Positional Depth & Strength */}
            <div className="min-w-0 rounded-xl border border-slate-800 bg-[#0A1222] p-3 md:col-span-5 lg:p-3.5">
              <div className="mb-3">
                <h4 className="font-display text-xs font-bold text-slate-100">
                  {lang === 'id' ? 'Kedalaman & Kekuatan Per Lini' : 'Squad Depth & Line Strength'}
                </h4>
                <p className="text-[10px] text-slate-400">
                  {lang === 'id'
                    ? 'Rata-rata CA, starter terbaik, dan cadangan prospek U-21 tiap lini'
                    : 'Average CA, best starter CA, and U-21 prospects per unit'}
                </p>
              </div>
              <div className="space-y-3">
                {depthByLine.map((line, idx) => {
                  const grad =
                    line.cat === 'GK'
                      ? 'from-amber-600 to-amber-400'
                      : line.cat === 'DEF'
                      ? 'from-[#0284C7] to-[#38BDF8]'
                      : line.cat === 'MID'
                      ? 'from-[#059669] to-[#34D399]'
                      : 'from-rose-600 to-rose-400';
                  return (
                    <div key={line.cat}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold text-white">
                          {line.cat}{' '}
                          <span className="font-sans font-normal text-slate-400">
                            ({line.count} {lang === 'id' ? 'senior' : 'sr'} · {line.u21} U-21)
                          </span>
                        </span>
                        <span className="font-mono text-[11px] font-bold text-slate-200 tabular-nums">
                          Avg {line.avg} · Max {line.best}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#070D1A]">
                        <div
                          className={`animate-gt-bar-x h-full rounded-full bg-gradient-to-r ${grad}`}
                          style={{ width: `${Math.min(100, line.avg)}%`, animationDelay: `${idx * 45}ms` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Youth Pathway Tracker */}
            <div className="min-w-0 rounded-xl border border-slate-800 bg-[#0A1222] p-3 md:col-span-7 lg:p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <div>
                  <h4 className="font-display text-xs font-bold text-slate-100">
                    {lang === 'id' ? 'Pelacak Pengembangan Pemain Muda (U-23 & U-21)' : 'Youth Development Pathway (U-23 & U-21)'}
                  </h4>
                  <p className="text-[10px] text-slate-400">
                    {lang === 'id'
                      ? 'Progres CA menuju Potensi PA & menit bermain musim ini · Klik untuk profil'
                      : 'CA progress toward PA ceiling & season apps · Click to inspect'}
                  </p>
                </div>
                <span className="font-mono text-[10px] font-bold text-[#10B981] tabular-nums">
                  {youthPathwayPlayers.length} {lang === 'id' ? 'prospek' : 'prospects'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {youthPathwayPlayers.map((yp) => {
                  const caPct = Math.min(100, yp.ca);
                  const paPct = Math.min(100, yp.dynamicPa);
                  const avgR =
                    yp.seasonStats.ratingCount > 0
                      ? (yp.seasonStats.ratingSum / yp.seasonStats.ratingCount).toFixed(1)
                      : '—';
                  return (
                    <button
                      key={yp.id}
                      type="button"
                      onClick={() => onInspectPlayer(yp)}
                      className="rounded-lg border border-slate-800/90 bg-[#070D1A] px-2.5 py-2 text-left transition-colors hover:border-[#38BDF8]/50 hover:bg-[#152238]/60"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-semibold text-white">
                          {yp.name}{' '}
                          <span className="font-mono text-[10px] text-slate-400">
                            {yp.position} · {yp.age}th
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] font-bold text-[#10B981] tabular-nums">
                          {yp.ca}→{yp.dynamicPa}
                        </span>
                      </div>
                      <div className="relative mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#0E172A]">
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-[#38BDF8]/30"
                          style={{ width: `${paPct}%` }}
                        />
                        <div
                          className="relative h-full rounded-full bg-gradient-to-r from-[#059669] to-[#34D399]"
                          style={{ width: `${caPct}%` }}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between font-mono text-[9.5px] text-slate-400 tabular-nums">
                        <span>
                          {yp.seasonStats.apps} {lang === 'id' ? 'laga' : 'apps'} · {yp.seasonStats.goals}G {yp.seasonStats.assists}A
                        </span>
                        <span>
                          Avg {avgR} {yp.isAcademy ? '· U19' : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : squadTab === 'NUMBERS' ? (
        /* Squad Shirt Numbers (1-99 Auto-Swap) & Captain / Vice-Captain Manager */
        (() => {
          const allClubPlayers = Object.values(career.players)
            .filter((p) => p.clubId === career.userClubId)
            .sort((a, b) => Number(a.isAcademy) - Number(b.isAcademy) || a.shirtNumber - b.shirtNumber || b.ca - a.ca);
          const capId = captainOrderIds[0] ?? userClub.setPieceTakers?.captainId;
          const viceId = captainOrderIds[1] ?? userClub.setPieceTakers?.viceCaptainId;

          const setCaptainRole = (pid: string, role: 'CAPTAIN' | 'VICE') => {
            if (!onUpdateCaptainOrder) return;
            const filtered = captainOrderIds.filter((id) => id !== pid);
            const next =
              role === 'CAPTAIN'
                ? [pid, ...filtered]
                : filtered.length > 0
                ? [filtered[0], pid, ...filtered.slice(1)]
                : [pid];
            onUpdateCaptainOrder(next.slice(0, 6));
          };

          return (
            <div className="flex min-w-0 flex-col gap-4">
              {/* Top Captaincy & Auto-Assign Strip */}
              <div className="grid grid-cols-1 gap-2.5 sm:gap-3 md:grid-cols-12">
                <div className="min-w-0 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4 md:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                        <Crown className="h-4 w-4 text-amber-400" />
                        {lang === 'id' ? 'Ban Kapten & Kepemimpinan Skuad' : 'Club Captaincy & Leadership'}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {lang === 'id'
                          ? 'Pilih Kapten Utama (C) dan Wakil Kapten (VC) secara langsung untuk meningkatkan stabilitas mental tim di lapangan.'
                          : 'Appoint Club Captain (C) and Vice-Captain (VC) directly to anchor dressing room and on-pitch leadership.'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="block rounded-lg border border-amber-500/30 bg-[#0A1222] p-3">
                      <span className="text-[11px] font-semibold text-amber-300">
                        {lang === 'id' ? 'Kapten Utama (C)' : 'Club Captain (C)'}
                      </span>
                      <select
                        value={capId ?? ''}
                        onChange={(e) => e.target.value && setCaptainRole(e.target.value, 'CAPTAIN')}
                        className="mt-1.5 h-[38px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-white"
                      >
                        {allClubPlayers
                          .filter((p) => !p.isAcademy)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              #{p.shirtNumber} {p.name} ({p.position} · DET {p.attributes.determination} · CMP {p.attributes.composure})
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block rounded-lg border border-[#38BDF8]/30 bg-[#0A1222] p-3">
                      <span className="text-[11px] font-semibold text-[#38BDF8]">
                        {lang === 'id' ? 'Wakil Kapten (VC)' : 'Vice-Captain (VC)'}
                      </span>
                      <select
                        value={viceId ?? ''}
                        onChange={(e) => e.target.value && setCaptainRole(e.target.value, 'VICE')}
                        className="mt-1.5 h-[38px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-white"
                      >
                        {allClubPlayers
                          .filter((p) => !p.isAcademy && p.id !== capId)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              #{p.shirtNumber} {p.name} ({p.position} · DET {p.attributes.determination} · CMP {p.attributes.composure})
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4 md:col-span-4">
                  <div>
                    <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                      <Hash className="h-4 w-4 text-[#10B981]" />
                      {lang === 'id' ? 'Penomoran Skuad Realistis' : 'Auto-Assign Realistic Numbers'}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Menetapkan nomor autentik sesuai posisi (GK #1/#13/#25/#31/#33, inti #1–#11, senior #12–#31, dan Akademi/U-21 #32–#99).'
                        : 'Assigns position-authentic numbers (GK #1/#13/#25/#31/#33, starters #1–#11, senior #12–#31, and Academy/U-21 #32–#99).'}
                    </p>
                  </div>
                  {onAutoAssignSquadNumbers && (
                    <button
                      type="button"
                      onClick={onAutoAssignSquadNumbers}
                      className="gt-pressable mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                    >
                      <Wand2 className="h-4 w-4" />
                      {lang === 'id' ? 'Atur Nomor Realistis (1–99)' : 'Auto-Assign Realistic Numbers'}
                    </button>
                  )}
                </div>
              </div>

              {/* Retired Club Numbers & League Rules Notice */}
              {(() => {
                const userClubObj = career.clubs[career.userClubId];
                const retiredList = userClubObj ? getClubRetiredNumbers(userClubObj.id, userClubObj.name) : [];
                const isEsp = isSpanishStyleNumberingClub(userClubObj ?? career.userClubId);
                if (retiredList.length === 0 && !isEsp) return null;
                return (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-2.5 text-xs text-amber-200">
                    {retiredList.length > 0 && (
                      <span>
                        <strong className="font-semibold text-amber-300">
                          {lang === 'id' ? 'Nomor Dipensiunkan:' : 'Retired Numbers:'}
                        </strong>{' '}
                        {retiredList.map((r) => `#${r.number} (${r.legendName})`).join(' · ')}
                      </span>
                    )}
                    {isEsp && (
                      <span className="text-sky-200">
                        <strong className="font-semibold text-sky-300">
                          {lang === 'id' ? 'Aturan Liga Spanyol:' : 'Spanish League Rules:'}
                        </strong>{' '}
                        {lang === 'id'
                          ? `Senior 1–25 · Kiper #1, #13, #25 · U-21/Akademi 32–${MAX_SQUAD_NUMBER}`
                          : `Seniors 1–25 · GKs #1, #13, #25 · U-21/Academy 32–${MAX_SQUAD_NUMBER}`}
                      </span>
                    )}
                  </div>
                );
              })()}

              {/* Editable Shirt Numbers List */}
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id'
                        ? `Daftar Nomor Punggung Pemain (1–${MAX_SQUAD_NUMBER})`
                        : `Squad Shirt Numbers (1–${MAX_SQUAD_NUMBER})`}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {lang === 'id'
                        ? `Inti 1–11 · Senior 12–31 · Akademi/U-21 32–${MAX_SQUAD_NUMBER}. Memilih nomor rekan setim akan menukarnya otomatis tanpa duplikat.`
                        : `Starters 1–11 · Senior 12–31 · Academy/U-21 32–${MAX_SQUAD_NUMBER}. Picking a teammate’s number swaps them automatically with zero duplicates.`}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {allClubPlayers.length} {lang === 'id' ? 'pemain' : 'players'}
                  </span>
                </div>

                {(() => {
                  const holderByNumber = new Map<number, Player>();
                  for (const pl of allClubPlayers) {
                    if (pl.shirtNumber >= 1) holderByNumber.set(Math.trunc(pl.shirtNumber), pl);
                  }
                  const userClubObj = career.clubs[career.userClubId];
                  return (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {allClubPlayers.map((p) => {
                        const isC = capId === p.id;
                        const isVC = viceId === p.id;
                        const isXI = startingIds.has(p.id);
                        return (
                          <div
                            key={`num-${p.id}`}
                            className="flex items-center justify-between gap-2.5 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <select
                                aria-label={`${p.name} shirt number`}
                                value={p.shirtNumber}
                                onChange={(e) => onUpdateShirtNumber?.(p.id, Number(e.target.value))}
                                className="h-[36px] w-[72px] shrink-0 rounded-md border border-slate-700 bg-[#070D1A] px-1.5 text-center font-mono text-xs font-bold text-[#10B981] tabular-nums focus:border-[#38BDF8] focus:outline-none"
                              >
                                {Array.from({ length: MAX_SQUAD_NUMBER }, (_, i) => i + 1).map((n) => {
                                  const retired = userClubObj ? getRetiredNumberInfo(userClubObj.id, n, userClubObj.name) : undefined;
                                  const validation = validateClubShirtNumberAssignment(userClubObj, career.userClubId, p, n);
                                  const rawHolder = holderByNumber.get(n);
                                  const holder = rawHolder && rawHolder.id !== p.id ? rawHolder : undefined;
                                  const holderShort = holder ? holder.name.split(' ').slice(-1)[0] : '';
                                  const disabled = n !== p.shirtNumber && !validation.ok;
                                  const label = retired
                                    ? `#${n} (${lang === 'id' ? 'Pensiun' : 'Ret.'})`
                                    : disabled
                                    ? `#${n} (${lang === 'id' ? 'Terkunci' : 'Locked'})`
                                    : holder
                                    ? `#${n} ↔ ${holderShort}`
                                    : `#${n}`;
                                  return (
                                    <option key={n} value={n} disabled={disabled}>
                                      {label}
                                    </option>
                                  );
                                })}
                              </select>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(p)}
                                  className="block truncate text-left text-xs font-semibold text-white hover:text-[#38BDF8]"
                                >
                                  {p.name}
                                </button>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                              <span className="font-mono font-semibold text-[#38BDF8]">{p.position}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">CA {p.ca}</span>
                              {isXI && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-[10px] font-bold text-[#10B981]">XI</span>
                                </>
                              )}
                              {p.isAcademy && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-300">U-19</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {!p.isAcademy && (
                            <>
                              <button
                                type="button"
                                onClick={() => setCaptainRole(p.id, 'CAPTAIN')}
                                title={lang === 'id' ? 'Jadikan Kapten Utama' : 'Appoint Club Captain'}
                                className={`flex h-[30px] w-[30px] items-center justify-center rounded-md border font-mono text-[10px] font-bold transition-colors ${
                                  isC
                                    ? 'border-amber-400 bg-amber-400 text-[#070D1A]'
                                    : 'border-slate-700 bg-[#070D1A] text-slate-400 hover:border-amber-400/60 hover:text-amber-300'
                                }`}
                              >
                                C
                              </button>
                              <button
                                type="button"
                                onClick={() => setCaptainRole(p.id, 'VICE')}
                                title={lang === 'id' ? 'Jadikan Wakil Kapten' : 'Appoint Vice-Captain'}
                                className={`flex h-[30px] w-[30px] items-center justify-center rounded-md border font-mono text-[10px] font-bold transition-colors ${
                                  isVC
                                    ? 'border-[#38BDF8] bg-[#38BDF8] text-[#070D1A]'
                                    : 'border-slate-700 bg-[#070D1A] text-slate-400 hover:border-[#38BDF8]/60 hover:text-[#38BDF8]'
                                }`}
                              >
                                VC
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })()
      ) : squadTab === 'BEST_XI' ? (
        /* FM27 Best XI Pitch + Drag-and-Drop Captains Order Screen (Slide 07) */
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-12 lg:gap-4">
          {/* Left 7 Cols: Best XI Tactical Pitch */}
          <div className="flex min-w-0 flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4 md:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id'
                    ? `Best XI Rekomendasi (${userClub.tactics.formation})`
                    : `Recommended Best XI (${userClub.tactics.formation})`}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {lang === 'id'
                    ? 'Dihitung otomatis dari CA, kecocokan posisi, rating musim, dan kebugaran.'
                    : 'Auto-calculated from CA, positional suitability, season average rating, and availability.'}
                </p>
              </div>
              {onApplyBestXI && (
                <button
                  type="button"
                  onClick={() => {
                    const pairs = bestXISlots
                      .filter((s) => s.player)
                      .map((s) => ({ slotIndex: s.slotIndex, playerId: s.player!.id }));
                    onApplyBestXI(pairs);
                    setBestXiApplied(true);
                    window.setTimeout(() => setBestXiApplied(false), 2400);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5" />
                  {bestXiApplied
                    ? lang === 'id'
                      ? 'Diterapkan ke Taktik!'
                      : 'Applied to Tactics!'
                    : lang === 'id'
                    ? 'Terapkan Best XI ke Taktik'
                    : 'Apply Best XI to Tactics'}
                </button>
              )}
            </div>

            <div className="relative mt-3 aspect-[16/10] w-full overflow-hidden rounded-xl border border-emerald-900/50 bg-gradient-to-b from-[#0E3F2C] via-[#114A34] to-[#0D3A29]">
              {/* Subtle pitch lines */}
              <div className="pointer-events-none absolute inset-3 rounded border border-white/20" />
              <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-white/20" />
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20" />

              {bestXISlots.map((slot) => {
                const p = slot.player;
                const surname = p ? p.name.split(' ').slice(-1)[0] : '—';
                const leftPct = Math.max(9, Math.min(91, slot.x));
                const topPct = Math.max(10, Math.min(90, 100 - slot.y));
                return (
                  <button
                    key={slot.slotIndex}
                    type="button"
                    onClick={() => p && onInspectPlayer(p)}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                  >
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-full border-2 font-mono text-[10px] font-bold text-white shadow-lg transition-transform group-hover:scale-110"
                      style={{
                        backgroundColor: slot.position === 'GK' ? '#D97706' : userClub.primaryColor,
                        borderColor: slot.position === 'GK' ? '#FEF3C7' : userClub.secondaryColor,
                      }}
                    >
                      {p ? p.ca : '—'}
                    </div>
                    <div className="mt-1 rounded bg-[#070D1A]/90 px-1.5 py-0.5 text-center leading-none shadow">
                      <div className="max-w-[74px] truncate text-[10px] font-semibold text-white">{surname}</div>
                      <div className="mt-0.5 font-mono text-[9px] text-[#38BDF8]">{slot.position}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 5 Cols: FM27 Drag-and-Drop Captains Order Screen */}
          <div className="flex min-w-0 flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4 md:col-span-5">
            <div className="border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Urutan Kapten (Drag & Drop)' : 'Captains Priority Order'}
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {lang === 'id'
                  ? 'Seret pemain atau gunakan tombol panah untuk mengatur Kapten #1, Wakil Kapten #2, dan cadangan pemimpin.'
                  : 'Drag and drop players or use arrows to reorder Captain #1, Vice-Captain #2, and leadership backups.'}
              </p>
            </div>

            <div className="mt-3 space-y-2">
              {captainOrderIds.map((pid, idx) => {
                const p = career.players[pid];
                if (!p) return null;
                const roleLabel =
                  idx === 0
                    ? lang === 'id'
                      ? 'Kapten Utama'
                      : 'Captain'
                    : idx === 1
                    ? lang === 'id'
                      ? 'Wakil Kapten'
                      : 'Vice-Captain'
                    : lang === 'id'
                    ? `Pemimpin #${idx + 1}`
                    : `Backup #${idx + 1}`;
                return (
                  <div
                    key={pid}
                    draggable
                    onDragStart={() => setDragCaptainIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragCaptainIdx !== null) {
                        moveCaptainIndex(dragCaptainIdx, idx);
                        setDragCaptainIdx(null);
                      }
                    }}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
                      dragCaptainIdx === idx
                        ? 'border-[#38BDF8] bg-[#152238]'
                        : idx === 0
                        ? 'border-amber-400/45 bg-amber-400/8'
                        : idx === 1
                        ? 'border-[#38BDF8]/35 bg-[#38BDF8]/8'
                        : 'border-slate-800 bg-[#070D1A]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-500" />
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                          idx === 0
                            ? 'bg-amber-400 text-[#070D1A]'
                            : idx === 1
                            ? 'bg-[#38BDF8] text-[#04101B]'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {idx === 0 ? 'C' : idx === 1 ? 'VC' : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(p)}
                          className="truncate text-left text-xs font-bold text-white hover:text-[#38BDF8]"
                        >
                          {p.name}
                        </button>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400">
                          <span className="font-semibold text-amber-300/90">{roleLabel}</span>
                          <span>·</span>
                          <span className="font-mono">
                            {p.position} · DET {p.attributes.determination}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCaptainIndex(idx, idx - 1)}
                        className="rounded border border-slate-700 bg-[#0E172A] p-1 text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-30"
                        title={lang === 'id' ? 'Naikkan urutan' : 'Move up'}
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === captainOrderIds.length - 1}
                        onClick={() => moveCaptainIndex(idx, idx + 1)}
                        className="rounded border border-slate-700 bg-[#0E172A] p-1 text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-30"
                        title={lang === 'id' ? 'Turunkan urutan' : 'Move down'}
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : squadTab === 'DYNAMICS' ? (
        /* Modern Dressing Room: Opinions, Promises, Hierarchy & Interactive Team Meeting */
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-12 lg:gap-4">
          <div className="flex min-w-0 flex-col gap-3 md:col-span-7">
            {/* 3 Dynamics Pillars */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                {
                  label: lang === 'id' ? 'Suasana Ruang Ganti' : 'Dressing Room Atmosphere',
                  value: dynamics.atmosphere,
                  color: '#10B981',
                },
                {
                  label: lang === 'id' ? 'Kohesi & Chemistry Tim' : 'Team Cohesion',
                  value: dynamics.cohesion,
                  color: '#38BDF8',
                },
                {
                  label: lang === 'id' ? 'Dukungan Manajer' : 'Managerial Support',
                  value: dynamics.managerSupport,
                  color: '#F59E0B',
                },
              ].map((m) => (
                <div key={m.label} className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                  <div className="text-xs text-slate-400">{m.label}</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">{m.value}%</div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${m.value}%`, backgroundColor: m.color }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Player Opinions & Individual Concerns (1-on-1 Resolution) */}
            <div
              id="player-concerns-section"
              className={`rounded-xl border border-slate-800 bg-[#0E172A] p-4 ${getFocusHighlightClass(
                'player-concerns-section',
              )}`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquareWarning className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? 'Pendapat & Keluhan Pemain' : 'Player Opinions & Concerns'}
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {openConcerns.length}{' '}
                  {lang === 'id' ? 'suara aktif butuh tanggapan' : 'active voices awaiting reply'}
                </span>
              </div>

              {concernFeedback && (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                  <span>{concernFeedback}</span>
                </div>
              )}

              {openConcerns.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-[#0A1222] px-3.5 py-3 text-xs text-slate-400">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#10B981]" />
                  <span>
                    {lang === 'id'
                      ? 'Seluruh pemain merasa nyaman dan selaras dengan keputusan Anda pekan ini.'
                      : 'Every player in the dressing room is settled and content with your management this week.'}
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {openConcerns.map((c) => {
                    const p = career.players[c.playerId];
                    if (!p) return null;
                    const catLabel =
                      c.category === 'PLAYING_TIME'
                        ? lang === 'id'
                          ? 'Menit Bermain'
                          : 'Playing Time'
                        : c.category === 'TRAINING_LOAD'
                        ? lang === 'id'
                          ? 'Beban Latihan'
                          : 'Training Load'
                        : c.category === 'CONTRACT'
                        ? lang === 'id'
                          ? 'Kontrak'
                          : 'Contract'
                        : lang === 'id'
                        ? 'Masukan Taktik'
                        : 'Tactical Feedback';
                    const sevClass =
                      c.severity === 'HIGH'
                        ? 'border-red-500/35 bg-red-500/10 text-red-300'
                        : c.severity === 'MEDIUM'
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                        : 'border-sky-500/35 bg-sky-500/10 text-sky-300';

                    return (
                      <div
                        key={c.id}
                        className="rounded-lg border border-slate-800 bg-[#0A1222] p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(p)}
                              className="text-xs font-bold text-white hover:text-[#38BDF8]"
                            >
                              {p.name}
                            </button>
                            <span className="font-mono text-[10px] text-slate-400">
                              {p.position} · CA {p.ca} · Fit {Math.round(p.fitness)}%
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${sevClass}`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {catLabel}
                          </span>
                        </div>
                        <p className="mt-2 border-l-2 border-slate-700 pl-2.5 text-xs italic leading-relaxed text-slate-300">
                          “{lang === 'id' ? c.quoteId : c.quoteEn}”
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleConcernAction(c.id, 'PROMISE')}
                            className="rounded-md bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                          >
                            {lang === 'id' ? 'Buat Janji Resmi' : 'Make Official Promise'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConcernAction(c.id, 'CAPTAIN_MEDIATE')}
                            className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 whitespace-nowrap"
                          >
                            {lang === 'id' ? 'Minta Kapten Mediasi' : 'Ask Captain to Mediate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConcernAction(c.id, 'REASSURE')}
                            className="rounded-md border border-slate-700 bg-[#152238] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-slate-500 whitespace-nowrap"
                          >
                            {lang === 'id' ? 'Beri Penjelasan' : 'Explain Plan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConcernAction(c.id, 'FIRM_STANCE')}
                            className="rounded-md border border-slate-800 bg-[#070D1A] px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 whitespace-nowrap"
                          >
                            {lang === 'id' ? 'Sikap Tegas' : 'Stay Firm'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active & Completed Player Promises Tracker */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#38BDF8]" />
                  <h3 className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? 'Pelacak Janji Pemain (Promises)' : 'Player Promises Tracker'}
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {promisesList.filter((pr) => pr.status === 'ACTIVE').length}{' '}
                  {lang === 'id' ? 'aktif' : 'active'}
                </span>
              </div>

              {/* Interactive Player Promise Creator 3.0 */}
              {onCreatePlayerPromise && (() => {
                const squadOptions = Object.values(career.players)
                  .filter((p) => p.clubId === userClub.id && !p.isAcademy)
                  .sort((a, b) => b.ca - a.ca);
                const chosenPid = promisePlayerId || squadOptions[0]?.id || '';
                return (
                  <div className="mb-3 rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                      {lang === 'id' ? 'Buat Janji Proaktif ke Pemain (Dynamics 3.0)' : 'Make Proactive Player Promise (Dynamics 3.0)'}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <select
                        value={chosenPid}
                        onChange={(e) => setPromisePlayerId(e.target.value)}
                        className="h-[34px] rounded-md border border-slate-700 bg-[#070D1A] px-2 text-xs text-slate-100 sm:col-span-4"
                      >
                        {squadOptions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.position})
                          </option>
                        ))}
                      </select>
                      <select
                        value={promiseType}
                        onChange={(e) => setPromiseType(e.target.value as PlayerPromiseType)}
                        className="h-[34px] rounded-md border border-slate-700 bg-[#070D1A] px-2 text-xs text-slate-100 sm:col-span-5"
                      >
                        {PLAYER_PROMISE_PRESETS_30.map((pr) => (
                          <option key={pr.type} value={pr.type}>
                            {lang === 'id' ? pr.labelId : pr.labelEn}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!chosenPid) return;
                          const res = onCreatePlayerPromise(chosenPid, promiseType);
                          setPromiseFeedback(lang === 'id' ? res.messageId : res.messageEn);
                        }}
                        className="h-[34px] rounded-md bg-[#10B981] px-3 text-xs font-bold text-[#05110B] hover:bg-[#34D399] whitespace-nowrap sm:col-span-3"
                      >
                        {lang === 'id' ? 'Tetapkan Janji' : 'Set Promise'}
                      </button>
                    </div>
                    {promiseFeedback && (
                      <div className="mt-2 text-[11px] text-[#10B981]">{promiseFeedback}</div>
                    )}
                  </div>
                );
              })()}

              {promisesList.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2.5 text-xs text-slate-500">
                  {lang === 'id'
                    ? 'Belum ada janji resmi yang dibuat. Janji dari dialog 1-on-1 atau pembuat janji di atas akan dilacak otomatis hingga tenggat.'
                    : 'No formal promises logged yet. Promises made above or in 1-on-1 talks are tracked automatically until their deadline.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {promisesList.slice(0, 8).map((pr) => {
                    const p = career.players[pr.playerId];
                    if (!p) return null;
                    const pct = Math.min(100, Math.round((pr.currentCount / Math.max(1, pr.targetCount)) * 100));
                    return (
                      <div
                        key={pr.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white">{p.name}</span>
                            <span className="text-[11px] text-slate-400">
                              {lang === 'id' ? pr.labelId : pr.labelEn}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  pr.status === 'KEPT'
                                    ? 'bg-[#10B981]'
                                    : pr.status === 'BROKEN'
                                    ? 'bg-red-500'
                                    : 'bg-[#38BDF8]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              {pr.currentCount}/{pr.targetCount} · {lang === 'id' ? 'Tenggat' : 'Due'} {pr.deadlineDate}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[10.5px] font-bold whitespace-nowrap ${
                            pr.status === 'KEPT'
                              ? 'text-[#10B981]'
                              : pr.status === 'BROKEN'
                              ? 'text-red-400'
                              : 'text-[#38BDF8]'
                          }`}
                        >
                          {pr.status === 'KEPT' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : pr.status === 'BROKEN' ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {pr.status === 'KEPT'
                            ? lang === 'id' ? 'TERPENUHI' : 'KEPT'
                            : pr.status === 'BROKEN'
                            ? lang === 'id' ? 'INGKAR' : 'BROKEN'
                            : lang === 'id' ? 'BERJALAN' : 'ACTIVE'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4-Tier Squad Hierarchy Pyramid & 3 Social Groups (Dynamics 3.0) */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 text-amber-400" />
                  <h3 className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? 'Piramida Hierarki & Kelompok Sosial Skuad' : 'Squad Hierarchy Pyramid & Social Groups'}
                  </h3>
                </div>
                <span className="font-mono text-[10px] text-slate-400">
                  {lang === 'id' ? '4 Tingkat Pengaruh' : '4 Influence Tiers'}
                </span>
              </div>

              <div className="space-y-3.5">
                {[
                  {
                    tierId: 'Pemimpin Utama Tim (Team Leaders)',
                    tierEn: 'Team Leaders',
                    color: 'text-amber-300',
                    ids: dynamics.hierarchy?.teamLeaderIds ?? dynamics.teamLeaderIds,
                  },
                  {
                    tierId: 'Sangat Berpengaruh (Highly Influential)',
                    tierEn: 'Highly Influential',
                    color: 'text-[#38BDF8]',
                    ids: dynamics.hierarchy?.highlyInfluentialIds ?? dynamics.influentialIds,
                  },
                  {
                    tierId: 'Pemain Berpengaruh (Influential)',
                    tierEn: 'Influential Players',
                    color: 'text-[#10B981]',
                    ids: dynamics.hierarchy?.influentialIds ?? [],
                  },
                  {
                    tierId: 'Anggota Skuad & Pendatang Baru (Others)',
                    tierEn: 'Other Players',
                    color: 'text-slate-400',
                    ids: dynamics.hierarchy?.otherPlayerIds ?? [],
                  },
                ].map((tier) => {
                  const list = tier.ids.map((id) => career.players[id]).filter(Boolean);
                  if (list.length === 0) return null;
                  return (
                    <div key={tier.tierEn}>
                      <div className={`mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider ${tier.color}`}>
                        <span>{lang === 'id' ? tier.tierId : tier.tierEn}</span>
                        <span className="font-mono text-[10px] text-slate-500">{list.length}</span>
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {list.slice(0, 6).map((p) => (
                          <button
                            key={p.id}
                            onClick={() => onInspectPlayer(p)}
                            className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2 text-left transition-colors hover:border-slate-700"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-white">{p.name}</div>
                              <div className="font-mono text-[10.5px] text-slate-400">
                                {p.position} · {p.age}y · CA {p.ca}
                              </div>
                            </div>
                            <FMMoraleIndicator morale={p.morale} lang={lang} compact />
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 3 Social Groups */}
              {dynamics.socialGroups && dynamics.socialGroups.length > 0 && (
                <div className="mt-4 border-t border-slate-800 pt-3.5">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    {lang === 'id' ? '3 Kelompok Sosial Ruang Ganti' : '3 Dressing Room Social Groups'}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {dynamics.socialGroups.map((sg) => {
                      const members = sg.memberIds.map((id) => career.players[id]).filter(Boolean);
                      return (
                        <div key={sg.id} className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-bold text-white">
                              {lang === 'id' ? sg.nameId : sg.nameEn}
                            </span>
                            <span className={`font-mono text-[11px] font-bold tabular-nums ${sg.harmony >= 70 ? 'text-[#10B981]' : sg.harmony >= 50 ? 'text-amber-300' : 'text-red-400'}`}>
                              {sg.harmony}%
                            </span>
                          </div>
                          <div className="mt-1 text-[10.5px] text-slate-400">
                            {members.length} {lang === 'id' ? 'anggota' : 'members'} · {lang === 'id' ? sg.descId : sg.descEn}
                          </div>
                          <div className="mt-1.5 truncate font-mono text-[10px] text-slate-500">
                            {members.slice(0, 3).map((m) => m.name.split(' ')[0]).join(', ')}
                            {members.length > 3 ? ` +${members.length - 3}` : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right 5 cols: Multi-Step Interactive Team Meeting + Captain Voice + Meeting Log */}
          <div className="flex min-w-0 flex-col gap-3 md:col-span-5">
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#10B981]" />
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Rapat Ruang Ganti Interaktif' : 'Interactive Squad Team Meeting'}
                </h3>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {lang === 'id'
                  ? '1) Pilih agenda rapat · 2) Baca respons Kapten tim · 3) Pilih nada bicara Anda untuk mengangkat moral skuad.'
                  : '1) Pick meeting agenda · 2) Read your Captain’s pulse · 3) Deliver your tone to rally the dressing room.'}
              </p>

              {/* Step 1: Agenda Topic */}
              <div className="mt-3.5">
                <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'id' ? 'Langkah 1 · Agenda Rapat' : 'Step 1 · Meeting Agenda'}
                </div>
                <div className="space-y-1.5">
                  {TEAM_MEETING_TOPICS.map((topic) => {
                    const active = meetingTopicId === topic.id;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => setMeetingTopicId(topic.id)}
                        className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[#38BDF8] bg-[#152238]'
                            : 'border-slate-800 bg-[#0A1222] hover:border-slate-700'
                        }`}
                      >
                        <div className={`text-xs font-bold ${active ? 'text-[#38BDF8]' : 'text-slate-200'}`}>
                          {lang === 'id' ? topic.labelId : topic.labelEn}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {lang === 'id' ? topic.descId : topic.descEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Captain Voice Preview */}
              <div className="mt-3.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  <Crown className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Langkah 2 · Suara Kapten Ruang Ganti' : 'Step 2 · Club Captain Response'}
                </div>
                <p className="mt-1.5 text-xs italic leading-relaxed text-slate-200">
                  {lang === 'id'
                    ? selectedTopic.captainReplyId(captainPlayer?.name ?? 'Kapten Tim', userClub.name)
                    : selectedTopic.captainReplyEn(captainPlayer?.name ?? 'Club Captain', userClub.name)}
                </p>
              </div>

              {/* Step 3: Tone Choice */}
              <div className="mt-3.5">
                <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'id' ? 'Langkah 3 · Nada Pidato Anda' : 'Step 3 · Choose Delivery Tone'}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'Passionate', idLbl: 'Berapi-api', enLbl: 'Passionate' },
                      { id: 'Calm', idLbl: 'Tenang', enLbl: 'Calm' },
                      { id: 'Assertive', idLbl: 'Tegas', enLbl: 'Assertive' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setMeetingTone(t.id)}
                      className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                        meetingTone === t.id
                          ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                          : 'border-slate-800 bg-[#0A1222] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'id' ? t.idLbl : t.enLbl}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={triggerTeamMeeting}
                disabled={Boolean(meetingCooldown)}
                className="mt-4 min-h-[42px] w-full rounded-lg bg-[#10B981] px-4 py-2 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] disabled:opacity-45"
              >
                {meetingCooldown
                  ? lang === 'id'
                    ? 'Rapat Baru Saja Diadakan (Cooldown 14 Hari)'
                    : 'Meeting Held Recently (14-Day Cooldown)'
                  : lang === 'id'
                  ? 'Sampaikan Pidato & Mulai Rapat Tim'
                  : 'Deliver Speech & Hold Team Meeting'}
              </button>

              {meetingFeedback && (
                <div className="mt-3 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 p-3 text-xs text-emerald-200">
                  <div>{meetingFeedback}</div>
                  {lastMeetingResult && (
                    <div className="mt-2 flex items-center gap-3 font-mono text-[11px] tabular-nums">
                      <span className="text-[#10B981]">+{lastMeetingResult.positiveCount} Positif</span>
                      <span className="text-slate-300">{lastMeetingResult.neutralCount} Netral</span>
                      {lastMeetingResult.negativeCount > 0 && (
                        <span className="text-red-400">-{lastMeetingResult.negativeCount} Negatif</span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Recent Team Meeting History */}
            {(career.teamMeetingHistory?.length ?? 0) > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="mb-2 text-xs font-bold text-white">
                  {lang === 'id' ? 'Riwayat Rapat Ruang Ganti' : 'Recent Team Meetings'}
                </div>
                <div className="space-y-2">
                  {(career.teamMeetingHistory ?? []).slice(0, 4).map((m) => (
                    <div
                      key={m.id}
                      className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200">
                          {lang === 'id' ? m.topicLabelId : m.topicLabelEn}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">{m.date}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 font-mono text-[10px] tabular-nums">
                        <span className="text-[#38BDF8]">{m.tone}</span>
                        <span>·</span>
                        <span className="text-[#10B981]">+{m.positiveCount}</span>
                        <span className="text-slate-400">/ {m.neutralCount}</span>
                        {m.negativeCount > 0 && <span className="text-red-400">/ -{m.negativeCount}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Classic First-Team & Academy Squad Table */
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
          {squadFilter !== 'ACADEMY' && squadFilter !== 'LOANED' && (
            <div
              id="squad-registration-section"
              className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0A1222] px-4 py-2.5 text-xs ${getFocusHighlightClass(
                'squad-registration-section',
              )}`}
            >
              <div className="flex flex-wrap items-center gap-2 text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>{lang === 'id' ? 'Registrasi Skuad' : 'Squad Registration'}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-200 whitespace-nowrap">
                  {regStatus.registeredCount}/{regStatus.maxSquad}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span
                  className={`font-mono text-xs tabular-nums whitespace-nowrap ${
                    regStatus.foreignRegisteredCount > regStatus.maxForeign
                      ? 'font-bold text-rose-400'
                      : 'text-slate-300'
                  }`}
                >
                  {lang === 'id' ? 'Asing' : 'Foreign'}: {regStatus.foreignRegisteredCount}/{regStatus.maxForeign}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="font-mono text-xs tabular-nums text-[#38BDF8] whitespace-nowrap">
                  {regStatus.u21ExemptCount} U-21
                </span>
              </div>
              <div className="flex items-center gap-2">
                {onTidySeniorSquad && seniorCount > 25 && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = onTidySeniorSquad();
                      if (res) {
                        setTidyFeedback(
                          lang === 'id'
                            ? `Skuad dirapikan: ${res.demotedToU21Count} U-21 ke Akademi, ${res.loanListedCount} daftar pinjam (${res.remainingSeniorCount} senior).`
                            : `Tidied: ${res.demotedToU21Count} U-21 to Academy, ${res.loanListedCount} loan-listed (${res.remainingSeniorCount} senior).`,
                        );
                        window.setTimeout(() => setTidyFeedback(null), 5000);
                      }
                    }}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      seniorCount > 28
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        : 'border-sky-500/45 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>{lang === 'id' ? 'Rapikan 25' : 'Tidy 25'}</span>
                  </button>
                )}
                {onAutoRegisterSquad && (
                  <button
                    type="button"
                    onClick={onAutoRegisterSquad}
                    className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-slate-700 bg-[#152238] px-2.5 text-xs font-semibold text-emerald-300 transition-colors hover:border-emerald-500/60 hover:text-emerald-200 whitespace-nowrap"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>{lang === 'id' ? 'Auto-Daftar' : 'Auto-Reg'}</span>
                  </button>
                )}
              </div>
              {tidyFeedback && (
                <div className="w-full rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-2.5 py-1 text-xs text-emerald-200">
                  {tidyFeedback}
                </div>
              )}
            </div>
          )}

          {/* Scrollable Horizontal Table */}
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[740px] border-collapse text-xs">
              <thead className="bg-[#0A1120]">
                <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="w-10 px-2 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('shirtNumber')}
                      className={`inline-flex items-center gap-0.5 ${
                        sortKey === 'shirtNumber' ? 'text-[#38BDF8]' : 'hover:text-white'
                      }`}
                    >
                      NO
                      {sortKey === 'shirtNumber' &&
                        (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                    </button>
                  </th>
                  <th className="w-12 px-1.5 py-1.5 text-center">POS</th>
                  <th className="sticky left-0 z-10 border-r border-slate-800/80 bg-[#0A1120] px-2 py-1.5 text-left sm:static sm:border-r-0">
                    {lang === 'id' ? 'PEMAIN' : 'PLAYER'}
                  </th>
                  {(
                    [
                      { key: 'age' as SortKey, label: lang === 'id' ? 'USIA' : 'AGE', align: 'center' },
                    ] as const
                  ).map((col) => (
                    <th key={col.key} className="w-11 px-1.5 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`inline-flex items-center gap-0.5 ${
                          sortKey === col.key ? 'text-[#38BDF8]' : 'hover:text-white'
                        }`}
                      >
                        {col.label}
                        {sortKey === col.key &&
                          (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                      </button>
                    </th>
                  ))}
                  <th className="w-12 px-1.5 py-1.5 text-center">ABI</th>
                  <th className="w-16 px-1.5 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('dynamicPa')}
                      className={`inline-flex items-center gap-0.5 ${
                        sortKey === 'dynamicPa' ? 'text-[#38BDF8]' : 'hover:text-white'
                      }`}
                    >
                      POT
                      {sortKey === 'dynamicPa' &&
                        (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                    </button>
                  </th>
                  <th className="w-12 px-1.5 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('ca')}
                      className={`inline-flex items-center gap-0.5 ${
                        sortKey === 'ca' ? 'text-[#38BDF8]' : 'hover:text-white'
                      }`}
                    >
                      OVR
                      {sortKey === 'ca' &&
                        (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                    </button>
                  </th>
                  <th className="w-12 px-1.5 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('rating')}
                      className={`inline-flex items-center gap-0.5 ${
                        sortKey === 'rating' ? 'text-[#38BDF8]' : 'hover:text-white'
                      }`}
                    >
                      RTG
                      {sortKey === 'rating' &&
                        (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                    </button>
                  </th>
                  <th className="w-11 px-1.5 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('goals')}
                      className={`inline-flex items-center gap-0.5 ${
                        sortKey === 'goals' ? 'text-[#38BDF8]' : 'hover:text-white'
                      }`}
                    >
                      {lang === 'id' ? 'GOL' : 'GLS'}
                      {sortKey === 'goals' &&
                        (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                    </button>
                  </th>
                  <th className="w-11 px-1.5 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('assists')}
                      className={`inline-flex items-center gap-0.5 ${
                        sortKey === 'assists' ? 'text-[#38BDF8]' : 'hover:text-white'
                      }`}
                    >
                      AST
                      {sortKey === 'assists' &&
                        (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                    </button>
                  </th>
                  <th className="w-14 px-1.5 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort('fitness')}
                      className={`inline-flex items-center gap-0.5 ${
                        sortKey === 'fitness' ? 'text-[#38BDF8]' : 'hover:text-white'
                      }`}
                    >
                      {lang === 'id' ? 'KON' : 'CON'}
                      {sortKey === 'fitness' &&
                        (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                    </button>
                  </th>
                  <th className="w-20 px-2 py-1.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('contractYears')}
                      className={`inline-flex items-center gap-0.5 ${
                        sortKey === 'contractYears' ? 'text-[#38BDF8]' : 'hover:text-white'
                      }`}
                    >
                      {lang === 'id' ? 'KONTRAK' : 'CONTRACT'}
                      {sortKey === 'contractYears' &&
                        (sortDesc ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
                    </button>
                  </th>
                  {onToggleCompare && (
                    <th className="w-9 px-1.5 py-1.5 text-right">
                      <span className="sr-only">{lang === 'id' ? 'Bandingkan' : 'Compare'}</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {players.map((p) => {
                  const isXI = startingIds.has(p.id);
                  const scout = getPlayerScoutView(p, career);
                  const abi = getAbilityTier(p.ca);
                  const potRange =
                    scout.paMin === scout.paMax ? `${scout.paMin}` : `${scout.paMin}-${scout.paMax}`;
                  const avgRatNum = p.seasonStats.ratingCount
                    ? p.seasonStats.ratingSum / p.seasonStats.ratingCount
                    : null;
                  const avgRat = avgRatNum !== null ? avgRatNum.toFixed(1) : '—';
                  const contractEndYear = currentYear + Math.max(1, Math.round(p.contractYears));
                  const loanClubName =
                    p.isLoanedOut && p.clubId && p.clubId !== career.userClubId
                      ? career.clubs[p.clubId]?.shortName ?? career.clubs[p.clubId]?.name
                      : null;

                  return (
                    <tr
                      key={p.id}
                      onClick={() => onInspectPlayer(p)}
                      className="group cursor-pointer transition-colors hover:bg-[#13223D] [&>td]:py-2.5"
                    >
                      {/* NO */}
                      <td className="px-2 text-center font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                        {p.shirtNumber}
                      </td>

                      {/* POS */}
                      <td className="px-1.5 text-center">
                        <span
                          className={`inline-block min-w-[34px] rounded border px-1 py-0.5 text-center font-mono text-[10px] font-bold leading-none ${getPosBadgeClass(
                            p.position,
                          )}`}
                        >
                          {p.position}
                        </span>
                      </td>

                      {/* PEMAIN */}
                      <td className="sticky left-0 z-10 max-w-[185px] border-r border-slate-800/70 bg-[#0E172A] px-2 transition-colors group-hover:bg-[#13223D] sm:static sm:max-w-[230px] sm:border-r-0 sm:bg-transparent">
                        <div className="flex items-center gap-1.5">
                          <PlayerAvatar
                            playerId={p.id}
                            playerName={p.name}
                            primaryColor={userClub.primaryColor}
                            secondaryColor={userClub.secondaryColor}
                            shirtNumber={p.shirtNumber}
                            size={24}
                          />
                          <NationFlag nationality={p.nationality} size={10} />
                          <span className="truncate font-semibold text-slate-100 group-hover:text-white">
                            {p.name}
                          </span>
                          {p.profileVerified === 'full' && (
                            <span
                              title={
                                lang === 'id'
                                  ? 'Profil Asli Lengkap (bio, role & riwayat multi-musim)'
                                  : 'Full Verified Profile (bio, roles & multi-season history)'
                              }
                              className="inline shrink-0 rounded border border-emerald-500/35 bg-emerald-500/12 px-1 py-0.5 font-mono text-[8px] font-bold leading-none text-emerald-300 sm:text-[8.5px]"
                            >
                              FULL
                            </span>
                          )}
                          {p.profileVerified === 'bio_only' && (
                            <span
                              title={
                                lang === 'id'
                                  ? 'Bio & Role Terverifikasi (fisik, kaki & posisi)'
                                  : 'Verified Bio & Roles (physicals, foot & positions)'
                              }
                              className="inline shrink-0 rounded border border-sky-500/35 bg-sky-500/12 px-1 py-0.5 font-mono text-[8px] font-bold leading-none text-sky-300 sm:text-[8.5px]"
                            >
                              BIO
                            </span>
                          )}
                          {isXI && (
                            <span className="shrink-0 rounded bg-emerald-500/15 px-1 py-0.5 font-mono text-[9px] font-bold text-emerald-300">
                              XI
                            </span>
                          )}
                          {(captainOrderIds[0] === p.id || userClub.setPieceTakers?.captainId === p.id) && (
                            <span className="shrink-0 font-mono text-[9px] font-bold text-amber-400">C</span>
                          )}
                          {captainOrderIds[1] === p.id && captainOrderIds[0] !== p.id && (
                            <span className="shrink-0 font-mono text-[9px] font-bold text-[#38BDF8]">VC</span>
                          )}
                          {(p.injuryDays > 0 || p.injured) && (
                            <span
                              title={lang === 'id' ? `Cedera ${p.injuryDays}h` : `Injured ${p.injuryDays}d`}
                              className="shrink-0 rounded bg-rose-500/20 px-1 py-0.5 font-mono text-[9px] font-bold text-rose-300"
                            >
                              +{p.injuryDays}d
                            </span>
                          )}
                          {squadFilter !== 'ACADEMY' &&
                            squadFilter !== 'LOANED' &&
                            (p.age <= 21 ? (
                              <span className="hidden shrink-0 rounded border border-sky-500/30 bg-sky-500/10 px-1 py-0.5 font-mono text-[9px] font-semibold text-sky-300 sm:inline">
                                U21
                              </span>
                            ) : onTogglePlayerRegistration ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onTogglePlayerRegistration(p.id);
                                }}
                                className={`hidden shrink-0 rounded border px-1 py-0.5 font-mono text-[9px] font-bold sm:inline ${
                                  registeredIdSet.has(p.id)
                                    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                                    : 'border-slate-700 bg-slate-900 text-slate-500 hover:border-amber-400/60 hover:text-amber-300'
                                }`}
                              >
                                {registeredIdSet.has(p.id) ? 'REG' : 'UNR'}
                              </button>
                            ) : null)}
                          {p.transferListed && (
                            <span className="hidden shrink-0 font-mono text-[9px] font-bold text-amber-400 md:inline">
                              JUAL
                            </span>
                          )}
                        </div>
                      </td>

                      {/* USIA */}
                      <td className="px-1.5 text-center font-mono text-slate-300 tabular-nums">{p.age}</td>

                      {/* ABI */}
                      <td className="px-1.5 text-center">
                        <span
                          className={`inline-block min-w-[26px] rounded border px-1 py-0.5 font-mono text-[10px] font-bold leading-none ${abi.cls}`}
                        >
                          {abi.label}
                        </span>
                      </td>

                      {/* POT */}
                      <td className="px-1.5 text-center font-mono text-[11px] font-semibold text-[#38BDF8] tabular-nums">
                        {potRange}
                      </td>

                      {/* OVR */}
                      <td className="px-1.5 text-center font-mono text-[11px] font-bold text-white tabular-nums">
                        {p.ca}
                      </td>

                      {/* RTG */}
                      <td className="px-1.5 text-center font-mono text-[11px] font-semibold tabular-nums">
                        <span
                          className={
                            avgRatNum === null
                              ? 'text-slate-500'
                              : avgRatNum >= 7.2
                              ? 'text-emerald-300'
                              : avgRatNum >= 6.6
                              ? 'text-slate-200'
                              : 'text-amber-300'
                          }
                        >
                          {avgRat}
                        </span>
                      </td>

                      {/* GOL */}
                      <td className="px-1.5 text-center font-mono text-slate-200 tabular-nums">
                        {p.seasonStats.goals}
                      </td>

                      {/* AST */}
                      <td className="px-1.5 text-center font-mono text-slate-300 tabular-nums">
                        {p.seasonStats.assists}
                      </td>

                      {/* KON */}
                      <td className="px-1.5 text-center font-mono tabular-nums">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                            p.fitness >= 90
                              ? 'border-emerald-500/35 bg-emerald-950/50 text-emerald-300'
                              : p.fitness >= 75
                              ? 'border-amber-500/35 bg-amber-950/45 text-amber-300'
                              : 'border-rose-500/45 bg-rose-950/60 text-rose-300'
                          }`}
                        >
                          {Math.round(p.fitness)}%
                        </span>
                      </td>

                      {/* KONTRAK */}
                      <td className="px-2 text-right font-mono text-[10px] tabular-nums">
                        {loanClubName ? (
                          <span className="truncate font-semibold text-sky-300">{loanClubName}</span>
                        ) : (
                          <span
                            className={
                              p.contractYears <= 1
                                ? 'font-bold text-rose-400'
                                : p.contractYears <= 2
                                ? 'text-amber-300'
                                : 'text-slate-300'
                            }
                          >
                            {contractEndYear}
                          </span>
                        )}
                      </td>

                      {/* Compare */}
                      {onToggleCompare && (
                        <td className="px-1.5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleCompare(p.id);
                            }}
                            title={lang === 'id' ? 'Bandingkan' : 'Compare'}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded border ${
                              compareIds.includes(p.id)
                                ? 'border-[#10B981]/60 bg-[#10B981]/18 text-[#10B981]'
                                : 'border-slate-700/80 bg-[#070D1A] text-slate-400 hover:border-[#10B981] hover:text-[#10B981]'
                            }`}
                          >
                            <Scale className="h-3 w-3" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {players.length === 0 && (
                  <tr>
                    <td
                      colSpan={onToggleCompare ? 13 : 12}
                      className="px-4 py-8 text-center text-xs text-slate-400"
                    >
                      {lang === 'id' ? 'Tidak ada pemain yang cocok dengan filter.' : 'No players match the active filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </SubTabPanel>

      {batchRenewalOpen && onRenewContract && (
        <BatchRenewalDrawer
          players={expiringEntries.map((e) => e.player)}
          career={career}
          lang={lang}
          onClose={() => setBatchRenewalOpen(false)}
          onRenewContract={onRenewContract}
        />
      )}
    </div>
  );
};
