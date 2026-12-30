import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Crosshair,
  Eye,
  Flag,
  Hand,
  HeartPulse,
  MessageSquare,
  Shield,
  SlidersHorizontal,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { Club, Language, MatchEvent, Player, Position } from '../types/game';
import type { LiveMatchSnapshot, SimPlayer } from '../engine/match2DEngine';
import type { CoachOpinion } from '../engine/matchdayCoachEngine';
import { getPositionSuitability } from '../data/formations';

export type MatchdayIntelTab = 'STATS' | 'PLAYERS' | 'SUBS' | 'COACH' | 'COMMENTARY';

export interface InstantSubBenchEntry {
  player: Player;
  suitability: number;
  isNaturalFit: boolean;
  isFit: boolean;
}

export interface MatchdayIntelTabsProps {
  snapshot: LiveMatchSnapshot;
  homeClub: Club;
  awayClub: Club;
  userSide: 'home' | 'away';
  lang: Language;
  coachOpinions: CoachOpinion[];
  dismissedOpinionIds: Set<string>;
  onDismissOpinion: (opinionId: string) => void;
  onRequestApplyOpinion: (opinion: CoachOpinion) => void;
  onInspectPlayer: (player: Player) => void;
  allPlayers: Record<string, Player>;
  keyTimelineEvents: MatchEvent[];
  eventLabel: (ev: MatchEvent, lang: Language) => { tag: string; tone: string };
  statusText: string;
  activeTab: MatchdayIntelTab;
  onTabChange: (tab: MatchdayIntelTab) => void;
  onOpenTacticsDrawer: () => void;
  /** Optional instant substitution props (powered directly inside the SUBS tab) */
  userBenchIds?: string[];
  userSubsUsed?: number;
  userMaxSubs?: number;
  userSubWindowsUsed?: number;
  userMaxSubWindows?: number;
  canUseConcussionSub?: boolean;
  onExecuteInstantSub?: (outPlayerId: string, inPlayerId: string, useConcussion: boolean) => boolean;
  /** Optional slots rendered above panel body (e.g., Full-Time report summary) */
  ftSummarySlot?: React.ReactNode;
}

function getRatingTone(rating: number): string {
  if (rating >= 7.5) return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40';
  if (rating >= 6.8) return 'text-sky-300 bg-sky-500/15 border-sky-500/40';
  if (rating >= 6.0) return 'text-amber-300 bg-amber-500/15 border-amber-500/40';
  return 'text-rose-300 bg-rose-500/15 border-rose-500/40';
}

function getSafeAccentColor(hex: string | undefined, fallback: string): string {
  if (!hex || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex.trim())) return fallback;
  const raw = hex.trim().slice(1);
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (luminance < 48) return fallback;
  return hex;
}

function getRoleMeta(position: Position): {
  icon: React.FC<{ className?: string }>;
  color: string;
} {
  if (position === 'GK') return { icon: Hand, color: 'text-amber-400' };
  if (position === 'CB' || position === 'LB' || position === 'RB') {
    return { icon: Shield, color: 'text-sky-400' };
  }
  if (position === 'ST' || position === 'LW' || position === 'RW') {
    return { icon: Crosshair, color: 'text-emerald-400' };
  }
  return { icon: Zap, color: 'text-indigo-300' };
}

function shortRoleCode(role: string | undefined): string {
  if (!role) return '';
  const cleaned = role
    .split('_')
    .map((w) => w.slice(0, 1))
    .join('')
    .toUpperCase();
  return cleaned.slice(0, 3);
}

function renderEventGlyph(ev: MatchEvent): React.ReactNode {
  switch (ev.type) {
    case 'Goal':
    case 'Penalty':
      return <CircleDot className="h-3.5 w-3.5 text-emerald-400" />;
    case 'RedCard':
      return <span className="inline-block h-3 w-2 rounded-[1px] bg-rose-500" />;
    case 'YellowCard':
      return <span className="inline-block h-3 w-2 rounded-[1px] bg-amber-400" />;
    case 'Injury':
      return <HeartPulse className="h-3.5 w-3.5 text-rose-400" />;
    case 'Sub':
      return <ArrowLeftRight className="h-3.5 w-3.5 text-sky-400" />;
    case 'Save':
      return <Hand className="h-3.5 w-3.5 text-sky-300" />;
    case 'Offside':
      return <Flag className="h-3.5 w-3.5 text-amber-300" />;
    case 'VAR':
      return <Eye className="h-3.5 w-3.5 text-amber-300" />;
    case 'Chance':
      return <Crosshair className="h-3.5 w-3.5 text-slate-300" />;
    default:
      return <span className="inline-block h-1.5 w-1.5 rounded-full bg-slate-500" />;
  }
}

export const MatchdayIntelTabs: React.FC<MatchdayIntelTabsProps> = ({
  snapshot,
  homeClub,
  awayClub,
  userSide,
  lang,
  coachOpinions,
  dismissedOpinionIds,
  onDismissOpinion,
  onRequestApplyOpinion,
  onInspectPlayer,
  allPlayers,
  keyTimelineEvents,
  eventLabel,
  statusText,
  activeTab,
  onTabChange,
  onOpenTacticsDrawer,
  userBenchIds = [],
  userSubsUsed = 0,
  userMaxSubs = 5,
  userSubWindowsUsed = 0,
  userMaxSubWindows = 3,
  canUseConcussionSub = false,
  onExecuteInstantSub,
  ftSummarySlot,
}) => {
  const [playerSideFilter, setPlayerSideFilter] = useState<'USER' | 'OPP'>('USER');
  const [playerSort, setPlayerSort] = useState<'RATING' | 'STAMINA' | 'GOALS'>('RATING');
  const [expandedOpinionId, setExpandedOpinionId] = useState<string | null>(null);
  const [expandedStats, setExpandedStats] = useState(false);
  const [commentaryFilter, setCommentaryFilter] = useState<'ALL' | 'KEY'>('ALL');
  const [instantOutId, setInstantOutId] = useState<string | null>(null);
  const [instantSubToast, setInstantSubToast] = useState<string | null>(null);

  const homeColor = getSafeAccentColor(homeClub.primaryColor, '#38BDF8');
  const awayColor = getSafeAccentColor(awayClub.primaryColor, '#F59E0B');

  const activeOpinions = useMemo(
    () => coachOpinions.filter((op) => !dismissedOpinionIds.has(op.id)),
    [coachOpinions, dismissedOpinionIds],
  );

  const hStats = snapshot.homeStats;
  const aStats = snapshot.awayStats;

  const hPassPct =
    hStats.passesAttempted > 0 ? Math.round((hStats.passesCompleted / hStats.passesAttempted) * 100) : 0;
  const aPassPct =
    aStats.passesAttempted > 0 ? Math.round((aStats.passesCompleted / aStats.passesAttempted) * 100) : 0;
  const hOffTarget = Math.max(0, hStats.shots - hStats.shotsOnTarget);
  const aOffTarget = Math.max(0, aStats.shots - aStats.shotsOnTarget);

  const homeDangerous = (snapshot.momentumBins ?? []).filter((b) => b.homePressure > b.awayPressure + 5).length;
  const awayDangerous = (snapshot.momentumBins ?? []).filter((b) => b.awayPressure > b.homePressure + 5).length;

  const homeYellow = snapshot.players
    .filter((p) => p.side === 'home')
    .reduce((s, p) => s + (p.yellowCardsCount ?? 0), 0);
  const awayYellow = snapshot.players
    .filter((p) => p.side === 'away')
    .reduce((s, p) => s + (p.yellowCardsCount ?? 0), 0);
  const homeRed = snapshot.players.filter((p) => p.side === 'home' && p.redCard).length;
  const awayRed = snapshot.players.filter((p) => p.side === 'away' && p.redCard).length;

  type StatRow = {
    label: string;
    h: number;
    a: number;
    hText?: string;
    aText?: string;
    lowerIsBetter?: boolean;
  };

  const primaryStatRows: StatRow[] = [
    {
      label: lang === 'id' ? 'Penguasaan Bola' : 'Possession',
      h: hStats.possession,
      a: aStats.possession,
      hText: `${hStats.possession}%`,
      aText: `${aStats.possession}%`,
    },
    {
      label: 'xG',
      h: hStats.xG,
      a: aStats.xG,
      hText: hStats.xG.toFixed(2),
      aText: aStats.xG.toFixed(2),
    },
    {
      label: lang === 'id' ? 'Total Tembakan' : 'Total Shots',
      h: hStats.shots,
      a: aStats.shots,
    },
    {
      label: lang === 'id' ? 'Tepat Sasaran' : 'Shots on Target',
      h: hStats.shotsOnTarget,
      a: aStats.shotsOnTarget,
    },
    {
      label: lang === 'id' ? 'Melenceng / Blok' : 'Off Target / Blocked',
      h: hOffTarget,
      a: aOffTarget,
    },
    {
      label: lang === 'id' ? 'Akurasi Operan' : 'Pass Accuracy',
      h: hPassPct,
      a: aPassPct,
      hText: `${hPassPct}%`,
      aText: `${aPassPct}%`,
    },
    {
      label: lang === 'id' ? 'Peluang Emas' : 'Big Chances',
      h: hStats.bigChances,
      a: aStats.bigChances,
    },
    {
      label: lang === 'id' ? 'Serangan Bahaya' : 'Dangerous Attacks',
      h: homeDangerous,
      a: awayDangerous,
    },
  ];

  const extendedStatRows: StatRow[] = [
    {
      label: lang === 'id' ? 'Total Operan' : 'Passes (Comp/Att)',
      h: hStats.passesCompleted,
      a: aStats.passesCompleted,
      hText: `${hStats.passesCompleted}/${hStats.passesAttempted}`,
      aText: `${aStats.passesCompleted}/${aStats.passesAttempted}`,
    },
    {
      label: lang === 'id' ? 'Operan Progresif' : 'Progressive Passes',
      h: hStats.progressivePasses,
      a: aStats.progressivePasses,
    },
    {
      label: lang === 'id' ? 'Masuk Sepertiga Akhir' : 'Final Third Entries',
      h: hStats.finalThirdEntries,
      a: aStats.finalThirdEntries,
    },
    ...(hStats.setPieceXG !== undefined || aStats.setPieceXG !== undefined
      ? [
          {
            label: lang === 'id' ? 'xG Bola Mati' : 'Set-Piece xG',
            h: hStats.setPieceXG ?? 0,
            a: aStats.setPieceXG ?? 0,
            hText: (hStats.setPieceXG ?? 0).toFixed(2),
            aText: (aStats.setPieceXG ?? 0).toFixed(2),
          },
        ]
      : []),
    ...(hStats.transitionXG !== undefined || aStats.transitionXG !== undefined
      ? [
          {
            label: lang === 'id' ? 'xG Transisi' : 'Transition xG',
            h: hStats.transitionXG ?? 0,
            a: aStats.transitionXG ?? 0,
            hText: (hStats.transitionXG ?? 0).toFixed(2),
            aText: (aStats.transitionXG ?? 0).toFixed(2),
          },
        ]
      : []),
    { label: lang === 'id' ? 'Sepak Pojok' : 'Corners', h: hStats.corners, a: aStats.corners },
    { label: lang === 'id' ? 'Pelanggaran' : 'Fouls', h: hStats.fouls, a: aStats.fouls, lowerIsBetter: true },
    { label: lang === 'id' ? 'Kartu Kuning' : 'Yellow Cards', h: homeYellow, a: awayYellow, lowerIsBetter: true },
    { label: lang === 'id' ? 'Kartu Merah' : 'Red Cards', h: homeRed, a: awayRed, lowerIsBetter: true },
    ...(hStats.offsides !== undefined || aStats.offsides !== undefined
      ? [{ label: 'Offside', h: hStats.offsides ?? 0, a: aStats.offsides ?? 0, lowerIsBetter: true }]
      : []),
    { label: lang === 'id' ? 'Tekel Sukses' : 'Tackles Won', h: hStats.tacklesWon, a: aStats.tacklesWon },
    { label: lang === 'id' ? 'Intersepsi' : 'Interceptions', h: hStats.interceptions, a: aStats.interceptions },
    ...(hStats.clearances !== undefined || aStats.clearances !== undefined
      ? [{ label: lang === 'id' ? 'Sapuan' : 'Clearances', h: hStats.clearances ?? 0, a: aStats.clearances ?? 0 }]
      : []),
    {
      label: 'PPDA',
      h: hStats.ppda,
      a: aStats.ppda,
      hText: hStats.ppda.toFixed(1),
      aText: aStats.ppda.toFixed(1),
      lowerIsBetter: true,
    },
  ];

  const monitoredPlayers = useMemo(() => {
    const targetSide = playerSideFilter === 'USER' ? userSide : userSide === 'home' ? 'away' : 'home';
    const list = snapshot.players.filter((p) => p.side === targetSide);
    return [...list].sort((a, b) => {
      if (playerSort === 'STAMINA') return a.stamina - b.stamina;
      if (playerSort === 'GOALS') {
        if (b.goals !== a.goals) return b.goals - a.goals;
        return b.rating - a.rating;
      }
      return b.rating - a.rating;
    });
  }, [snapshot.players, playerSideFilter, userSide, playerSort]);

  // Instant Subs tab data
  const userOnPitchForSub = useMemo<SimPlayer[]>(() => {
    const injRank = (sev: string) => (sev === 'SEVERE' ? 2 : sev !== 'NONE' ? 1 : 0);
    return snapshot.players
      .filter((p) => p.side === userSide && !p.redCard)
      .sort((a, b) => {
        const diff = injRank(b.injurySeverity) - injRank(a.injurySeverity);
        if (diff !== 0) return diff;
        return a.stamina - b.stamina;
      });
  }, [snapshot.players, userSide]);

  const urgentSubCount = useMemo(
    () =>
      userOnPitchForSub.filter((p) => p.injurySeverity !== 'NONE' || p.stamina < 60).length,
    [userOnPitchForSub],
  );

  const selectedInstantOut = useMemo(
    () => userOnPitchForSub.find((p) => p.id === instantOutId) ?? null,
    [userOnPitchForSub, instantOutId],
  );

  const instantOutConcussion = Boolean(
    canUseConcussionSub && selectedInstantOut && selectedInstantOut.injurySeverity === 'SEVERE',
  );

  const isFreeSubWindow = snapshot.phase === 'HALF_TIME' || snapshot.phase === 'PRE_MATCH';
  const regularSubAllowed =
    snapshot.phase !== 'FULL_TIME' &&
    userSubsUsed < userMaxSubs &&
    (userSubWindowsUsed < userMaxSubWindows || isFreeSubWindow);

  const instantBenchEntries = useMemo<InstantSubBenchEntry[]>(() => {
    const targetPos = selectedInstantOut?.position ?? null;
    const list = userBenchIds
      .map((pid) => {
        const player = allPlayers[pid];
        if (!player) return null;
        const suitability = targetPos
          ? getPositionSuitability(player.position, player.secondaryPositions ?? [], targetPos)
          : 0;
        return {
          player,
          suitability,
          isNaturalFit: Boolean(targetPos && suitability >= 0.9),
          isFit: Boolean(targetPos && suitability >= 0.78),
        };
      })
      .filter((e): e is InstantSubBenchEntry => e !== null);
    list.sort((a, b) => {
      if (targetPos && b.suitability !== a.suitability) return b.suitability - a.suitability;
      if (b.player.ca !== a.player.ca) return b.player.ca - a.player.ca;
      return b.player.fitness - a.player.fitness;
    });
    return list;
  }, [userBenchIds, allPlayers, selectedInstantOut?.position]);

  const filteredCommentary = useMemo(() => {
    if (commentaryFilter === 'ALL') return keyTimelineEvents;
    return keyTimelineEvents.filter((ev) =>
      ev.type === 'Goal' ||
      ev.type === 'Penalty' ||
      ev.type === 'RedCard' ||
      ev.type === 'YellowCard' ||
      ev.type === 'Injury' ||
      ev.type === 'VAR' ||
      ev.type === 'Sub',
    );
  }, [keyTimelineEvents, commentaryFilter]);

  const handleQuickSubClick = (inPlayer: Player) => {
    if (!selectedInstantOut || !onExecuteInstantSub) return;
    const canExecute = regularSubAllowed || instantOutConcussion;
    if (!canExecute) return;
    const useConc = instantOutConcussion && !regularSubAllowed;
    const ok = onExecuteInstantSub(selectedInstantOut.id, inPlayer.id, useConc);
    if (ok) {
      setInstantSubToast(`${selectedInstantOut.name.split(' ').slice(-1)[0]} → ${inPlayer.name.split(' ').slice(-1)[0]}`);
      setInstantOutId(null);
    }
  };

  const renderSplitStatRow = (row: StatRow) => {
    const total = Math.max(0.01, Math.abs(row.h) + Math.abs(row.a));
    const hShare = row.h === 0 && row.a === 0 ? 50 : Math.max(4, Math.min(96, (row.h / total) * 100));
    const aShare = row.h === 0 && row.a === 0 ? 50 : 100 - hShare;
    const hWins = row.lowerIsBetter ? row.h < row.a : row.h > row.a;
    const aWins = row.lowerIsBetter ? row.a < row.h : row.a > row.h;

    return (
      <div key={row.label} className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[11.5px]">
          <span
            className={`min-w-[44px] font-mono tabular-nums ${
              hWins ? 'font-bold text-white' : 'font-medium text-slate-400'
            }`}
          >
            {row.hText ?? row.h}
          </span>
          <span className="truncate text-center text-[10.5px] font-medium text-slate-400">
            {row.label}
          </span>
          <span
            className={`min-w-[44px] text-right font-mono tabular-nums ${
              aWins ? 'font-bold text-white' : 'font-medium text-slate-400'
            }`}
          >
            {row.aText ?? row.a}
          </span>
        </div>
        {/* Sofascore / Opta Center-Split Comparison Bar */}
        <div className="grid grid-cols-2 gap-[3px]">
          <div className="flex h-[5px] justify-end overflow-hidden rounded-l-full bg-slate-800/90">
            <div
              className="h-full rounded-l-full transition-all duration-300"
              style={{
                width: `${hShare}%`,
                backgroundColor: homeColor,
                opacity: hWins || row.h === row.a ? 0.95 : 0.45,
              }}
            />
          </div>
          <div className="flex h-[5px] justify-start overflow-hidden rounded-r-full bg-slate-800/90">
            <div
              className="h-full rounded-r-full transition-all duration-300"
              style={{
                width: `${aShare}%`,
                backgroundColor: awayColor,
                opacity: aWins || row.h === row.a ? 0.95 : 0.45,
              }}
            />
          </div>
        </div>
      </div>
    );
  };

  const tabItems: Array<{
    id: MatchdayIntelTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    meta?: string;
    metaTone?: string;
  }> = [
    { id: 'STATS', label: lang === 'id' ? 'Statistik' : 'Stats', icon: BarChart3 },
    { id: 'PLAYERS', label: lang === 'id' ? 'Rating' : 'Players', icon: Users },
    {
      id: 'SUBS',
      label: lang === 'id' ? 'Ganti' : 'Subs',
      icon: ArrowLeftRight,
      meta: urgentSubCount > 0 && snapshot.phase !== 'FULL_TIME' ? String(urgentSubCount) : `${userSubsUsed}/${userMaxSubs}`,
      metaTone: urgentSubCount > 0 && snapshot.phase !== 'FULL_TIME' ? 'text-amber-300' : 'text-slate-500',
    },
    {
      id: 'COMMENTARY',
      label: lang === 'id' ? 'Feed' : 'Feed',
      icon: MessageSquare,
    },
    {
      id: 'COACH',
      label: lang === 'id' ? 'Pelatih' : 'Coach',
      icon: Shield,
      meta: activeOpinions.length > 0 ? String(activeOpinions.length) : undefined,
      metaTone: 'text-emerald-300',
    },
  ];

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-slate-800/90 bg-[#0B1426] lg:h-full">
      {/* Compact Underline Tab Bar (Sofascore / Opta style, zero chunky pills) */}
      <nav className="no-scrollbar flex shrink-0 items-center overflow-x-auto border-b border-slate-800 bg-[#081020]">
        {tabItems.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`relative flex min-h-[40px] flex-1 shrink-0 items-center justify-center gap-1 border-b-2 px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap sm:min-h-[38px] ${
                active
                  ? 'border-sky-400 bg-[#0B1426] text-white'
                  : 'border-transparent text-slate-400 hover:bg-[#0D172B] hover:text-slate-200'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-sky-400' : 'text-slate-500'}`} />
              <span>{tab.label}</span>
              {tab.meta && (
                <span className={`font-mono text-[9.5px] font-bold tabular-nums ${tab.metaTone ?? 'text-slate-500'}`}>
                  {tab.meta}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Optional Full-Time Summary */}
      {ftSummarySlot}

      {/* Scrollable Body */}
      <div className="max-h-[480px] min-h-[300px] flex-1 overflow-y-auto p-3 lg:max-h-[600px]">
        {/* ================= TAB 1: OPTA / SOFASCORE SPLIT STATS ================= */}
        {activeTab === 'STATS' && (
          <div className="space-y-3">
            {/* Club Key Header */}
            <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1.5 text-slate-200">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: homeColor }} />
                {homeClub.shortName}
              </span>
              <span className="text-[10px] font-semibold text-slate-500">
                {snapshot.phase === 'FULL_TIME'
                  ? lang === 'id' ? 'Statistik Akhir' : 'Full-Time'
                  : lang === 'id' ? 'Analisis Langsung' : 'Live Match'}
              </span>
              <span className="flex items-center gap-1.5 text-slate-200">
                {awayClub.shortName}
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: awayColor }} />
              </span>
            </div>

            {/* 4-Metric Opta Summary Strip */}
            <div className="grid grid-cols-4 divide-x divide-slate-800/90 overflow-hidden rounded-md border border-slate-800/90 bg-[#070D1A]">
              {[
                {
                  label: lang === 'id' ? 'Bola' : 'Poss',
                  value: `${hStats.possession}%`,
                  sub: `${aStats.possession}%`,
                },
                {
                  label: 'xG',
                  value: hStats.xG.toFixed(2),
                  sub: aStats.xG.toFixed(2),
                },
                {
                  label: lang === 'id' ? 'Tmb' : 'Shots',
                  value: `${hStats.shots}`,
                  sub: `${aStats.shots}`,
                },
                {
                  label: lang === 'id' ? 'Oper%' : 'Pass%',
                  value: `${hPassPct}`,
                  sub: `${aPassPct}`,
                },
              ].map((m) => (
                <div key={m.label} className="px-1.5 py-2 text-center">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                    {m.label}
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-center gap-1 font-mono text-[11px] font-bold tabular-nums">
                    <span className="text-slate-100">{m.value}</span>
                    <span className="text-[9px] text-slate-600">/</span>
                    <span className="text-slate-400">{m.sub}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Primary Split Comparison Bars */}
            <div className="space-y-2.5">{primaryStatRows.map(renderSplitStatRow)}</div>

            {/* Expandable Extended Tactical Metrics */}
            <button
              type="button"
              onClick={() => setExpandedStats((v) => !v)}
              className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-md border border-slate-800 bg-[#070D1A] text-[11px] font-semibold text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
            >
              {expandedStats ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>
                {expandedStats
                  ? lang === 'id' ? 'Sembunyikan Detail' : 'Hide Extended Stats'
                  : lang === 'id' ? 'Statistik Taktik Lengkap' : 'Extended Tactical Stats'}
              </span>
            </button>

            {expandedStats && (
              <div className="space-y-2.5 border-t border-slate-800 pt-2.5">
                {extendedStatRows.map(renderSplitStatRow)}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: PLAYER RATINGS, STAMINA & ROLE ICONS ================= */}
        {activeTab === 'PLAYERS' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <div className="inline-flex items-center gap-3 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPlayerSideFilter('USER')}
                  className={`transition-colors ${
                    playerSideFilter === 'USER' ? 'text-sky-400' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {lang === 'id' ? 'Tim Anda' : 'Your Team'}
                </button>
                <span className="text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => setPlayerSideFilter('OPP')}
                  className={`transition-colors ${
                    playerSideFilter === 'OPP' ? 'text-sky-400' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {lang === 'id' ? 'Lawan' : 'Opponent'}
                </button>
              </div>
              <select
                value={playerSort}
                onChange={(e) => setPlayerSort(e.target.value as 'RATING' | 'STAMINA' | 'GOALS')}
                className="h-7 rounded border border-slate-700/80 bg-[#070D1A] px-2 text-[10.5px] font-medium text-slate-200 focus:border-sky-400 focus:outline-none"
              >
                <option value="RATING">{lang === 'id' ? 'Rating' : 'Rating'}</option>
                <option value="STAMINA">{lang === 'id' ? 'Stamina' : 'Stamina'}</option>
                <option value="GOALS">{lang === 'id' ? 'Gol' : 'Goals'}</option>
              </select>
            </div>

            <div className="divide-y divide-slate-800/70">
              {monitoredPlayers.map((sp) => {
                const roleMeta = getRoleMeta(sp.position);
                const RoleIcon = roleMeta.icon;
                const passAcc =
                  sp.passesAttempted > 0 ? Math.round((sp.passesCompleted / sp.passesAttempted) * 100) : 0;
                const isTired = sp.stamina < 60;
                const isInjured = sp.injurySeverity !== 'NONE';
                const roleCode = shortRoleCode(sp.role);

                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      const pl = allPlayers[sp.id];
                      if (pl) onInspectPlayer(pl);
                    }}
                    className="flex w-full items-center gap-2 py-2 text-left transition-colors hover:bg-[#0E172A]/80"
                  >
                    {/* Role Icon + Shirt # */}
                    <div className="flex w-9 shrink-0 flex-col items-center">
                      <RoleIcon className={`h-3.5 w-3.5 ${roleMeta.color}`} />
                      <span className="font-mono text-[9.5px] font-bold text-slate-400 tabular-nums">
                        #{sp.shirtNumber}
                      </span>
                    </div>

                    {/* Name, Role, Micro-stats & Stamina */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-100">{sp.name}</span>
                        <span className="shrink-0 font-mono text-[9.5px] font-semibold text-slate-400">
                          {sp.position}
                          {roleCode ? `·${roleCode}` : ''}
                        </span>
                        {/* Event Micro-Glyphs */}
                        <span className="ml-auto flex shrink-0 items-center gap-1">
                          {sp.goals > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-mono text-[9.5px] font-bold text-emerald-400 tabular-nums">
                              <CircleDot className="h-3 w-3" />
                              {sp.goals > 1 ? sp.goals : ''}
                            </span>
                          )}
                          {sp.assists > 0 && (
                            <span className="font-mono text-[9.5px] font-bold text-sky-300 tabular-nums">
                              {sp.assists}A
                            </span>
                          )}
                          {sp.yellowCardsCount >= 1 && !sp.redCard && (
                            <span className="inline-block h-2.5 w-1.5 rounded-[1px] bg-amber-400" title="Yellow Card" />
                          )}
                          {sp.redCard && (
                            <span className="inline-block h-2.5 w-1.5 rounded-[1px] bg-rose-500" title="Red Card" />
                          )}
                          {isInjured && (
                            <HeartPulse className="h-3 w-3 text-rose-400" />
                          )}
                        </span>
                      </div>

                      {/* Stamina bar + key match numbers */}
                      <div className="flex items-center gap-2">
                        <div className="flex w-[76px] shrink-0 items-center gap-1.5">
                          <div className="h-[4px] flex-1 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full transition-all ${
                                sp.stamina < 55
                                  ? 'bg-rose-500'
                                  : sp.stamina < 70
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${Math.max(4, Math.min(100, sp.stamina))}%` }}
                            />
                          </div>
                          <span
                            className={`w-7 text-right font-mono text-[9.5px] font-semibold tabular-nums ${
                              isTired ? 'text-amber-300' : 'text-slate-400'
                            }`}
                          >
                            {Math.round(sp.stamina)}%
                          </span>
                        </div>

                        <div className="truncate font-mono text-[9.5px] text-slate-500 tabular-nums">
                          {Math.round(sp.minutesPlayed)}&apos; · {lang === 'id' ? 'Op' : 'P'} {sp.passesCompleted}/{sp.passesAttempted} ({passAcc}%) · {lang === 'id' ? 'Tmb' : 'Sh'} {sp.shotsOnTarget}/{sp.shots}
                        </div>
                      </div>
                    </div>

                    {/* Semantic Rating Badge */}
                    <span
                      className={`flex h-7 w-9 shrink-0 items-center justify-center rounded border font-mono text-[11px] font-extrabold tabular-nums ${getRatingTone(sp.rating)}`}
                    >
                      {sp.rating.toFixed(1)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 3: INSTANT 1-TAP SUBSTITUTIONS ================= */}
        {activeTab === 'SUBS' && (
          <div className="space-y-2.5">
            {/* Compact Quota Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2 text-[11px]">
              <div className="flex items-center gap-2 text-slate-300 tabular-nums">
                <span className="font-semibold text-white">
                  {lang === 'id' ? 'Ganti' : 'Subs'}{' '}
                  <span className="font-mono text-emerald-300">
                    {userSubsUsed}/{userMaxSubs}
                  </span>
                </span>
                <span className="text-slate-700">·</span>
                <span className="text-slate-400">
                  {lang === 'id' ? 'Jendela' : 'Win'}{' '}
                  <span className="font-mono text-slate-200">
                    {userSubWindowsUsed}/{userMaxSubWindows}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenTacticsDrawer}
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-700 bg-[#070D1A] px-2 text-[10.5px] font-semibold text-slate-300 hover:border-sky-400 hover:text-white whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>{lang === 'id' ? 'Formasi' : 'Full Tactics'}</span>
              </button>
            </div>

            {instantSubToast && (
              <div className="flex items-center justify-between rounded border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5" />
                  {instantSubToast}
                </span>
                <button
                  type="button"
                  onClick={() => setInstantSubToast(null)}
                  className="text-emerald-300/70 hover:text-emerald-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {snapshot.phase === 'FULL_TIME' ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {lang === 'id'
                  ? 'Pertandingan telah selesai.'
                  : 'Match has finished.'}
              </div>
            ) : !regularSubAllowed && !canUseConcussionSub ? (
              <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                {userSubsUsed >= userMaxSubs
                  ? lang === 'id'
                    ? `Kuota ${userMaxSubs} pergantian telah habis.`
                    : `All ${userMaxSubs} regular substitutions have been used.`
                  : lang === 'id'
                  ? `Batas ${userMaxSubWindows} jendela jeda habis. Pergantian reguler terbuka saat turun minum.`
                  : `All ${userMaxSubWindows} stoppage windows used. Regular subs open at Half-Time.`}
              </div>
            ) : (
              <>
                {/* Step 1: Outgoing On-Pitch Players (injured first, lowest stamina first) */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <span>
                      {selectedInstantOut
                        ? lang === 'id'
                          ? '1. Keluar Dipilih'
                          : '1. Selected Out'
                        : lang === 'id'
                        ? '1. Pilih Pemain Keluar (Lelah / Cedera dulu)'
                        : '1. Pick Player Off (Tired / Injured first)'}
                    </span>
                    {selectedInstantOut && (
                      <button
                        type="button"
                        onClick={() => setInstantOutId(null)}
                        className="font-semibold normal-case text-sky-400 hover:text-sky-300"
                      >
                        {lang === 'id' ? 'Ganti Pilihan' : 'Change'}
                      </button>
                    )}
                  </div>

                  {selectedInstantOut ? (
                    <div className="flex items-center justify-between rounded-md border border-amber-500/45 bg-amber-500/10 px-2.5 py-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-amber-300">
                            {selectedInstantOut.position}
                          </span>
                          <span className="truncate font-bold text-white">{selectedInstantOut.name}</span>
                          {selectedInstantOut.injurySeverity !== 'NONE' && (
                            <HeartPulse className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
                          {lang === 'id' ? 'Stamina' : 'Stamina'} {Math.round(selectedInstantOut.stamina)}% ·{' '}
                          {lang === 'id' ? 'Rating' : 'Rating'} {selectedInstantOut.rating.toFixed(1)}
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-amber-300" />
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/70 rounded-md border border-slate-800 bg-[#070D1A]">
                      {userOnPitchForSub.map((sp) => {
                        const isLow = sp.stamina < 60;
                        const isInj = sp.injurySeverity !== 'NONE';
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => {
                              setInstantOutId(sp.id);
                              setInstantSubToast(null);
                            }}
                            className="flex min-h-[42px] w-full items-center gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-[#0E172A]"
                          >
                            <span className="w-7 shrink-0 font-mono text-[10px] font-bold text-slate-400">
                              {sp.position}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[11.5px] font-semibold text-slate-100">
                                  {sp.name}
                                </span>
                                {isInj && <HeartPulse className="h-3 w-3 shrink-0 text-rose-400" />}
                                {sp.yellowCardsCount >= 1 && (
                                  <span className="inline-block h-2.5 w-1.5 rounded-[1px] bg-amber-400" />
                                )}
                              </div>
                            </div>
                            <div className="flex w-16 shrink-0 items-center gap-1">
                              <div className="h-[4px] flex-1 overflow-hidden rounded-full bg-slate-800">
                                <div
                                  className={`h-full ${
                                    sp.stamina < 55
                                      ? 'bg-rose-500'
                                      : sp.stamina < 70
                                      ? 'bg-amber-400'
                                      : 'bg-emerald-500'
                                  }`}
                                  style={{ width: `${Math.max(4, Math.min(100, sp.stamina))}%` }}
                                />
                              </div>
                              <span
                                className={`w-6 text-right font-mono text-[9.5px] font-bold tabular-nums ${
                                  isLow ? 'text-amber-300' : 'text-slate-400'
                                }`}
                              >
                                {Math.round(sp.stamina)}
                              </span>
                            </div>
                            <span className="w-7 shrink-0 text-right font-mono text-[10.5px] font-bold text-slate-200 tabular-nums">
                              {sp.rating.toFixed(1)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Step 2: Incoming Bench Players (auto-sorted by positional fit when Step 1 active) */}
                {selectedInstantOut && (
                  <div>
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {lang === 'id'
                        ? `2. Masuk Menggantikan (${selectedInstantOut.position})`
                        : `2. Bring On (${selectedInstantOut.position} fits first)`}
                    </div>
                    <div className="divide-y divide-slate-800/70 rounded-md border border-slate-800 bg-[#070D1A]">
                      {instantBenchEntries.map(({ player, isNaturalFit, isFit }) => {
                        const canSubIn = Boolean(onExecuteInstantSub) && (regularSubAllowed || instantOutConcussion);
                        return (
                          <button
                            key={player.id}
                            type="button"
                            disabled={!canSubIn}
                            onClick={() => handleQuickSubClick(player)}
                            className="flex min-h-[44px] w-full items-center gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-emerald-500/10 disabled:opacity-45"
                          >
                            <span className="w-7 shrink-0 font-mono text-[10px] font-bold text-emerald-300">
                              {player.position}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-[11.5px] font-semibold text-white">
                                  {player.name}
                                </span>
                                {isNaturalFit && (
                                  <span className="text-[9.5px] font-bold text-emerald-400">
                                    {lang === 'id' ? 'Ideal' : 'Fit'}
                                  </span>
                                )}
                                {!isNaturalFit && isFit && (
                                  <span className="text-[9.5px] font-semibold text-sky-400">
                                    {lang === 'id' ? 'Cocok' : 'Alt'}
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[9.5px] text-slate-400 tabular-nums">
                                OVR {player.ca} · {Math.round(player.fitness)}% {lang === 'id' ? 'bugar' : 'fit'}
                              </div>
                            </div>
                            <span className="shrink-0 rounded bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white">
                              {lang === 'id' ? 'MASUK' : 'SUB IN'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ================= TAB 4: MINUTE-ALIGNED COMMENTARY TIMELINE ================= */}
        {activeTab === 'COMMENTARY' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setCommentaryFilter('ALL')}
                  className={commentaryFilter === 'ALL' ? 'text-sky-400' : 'text-slate-500 hover:text-slate-300'}
                >
                  {lang === 'id' ? 'Semua' : 'All'}
                </button>
                <span className="text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => setCommentaryFilter('KEY')}
                  className={commentaryFilter === 'KEY' ? 'text-sky-400' : 'text-slate-500 hover:text-slate-300'}
                >
                  {lang === 'id' ? 'Momen Kunci' : 'Key Events'}
                </button>
              </div>
              <span className="truncate font-mono text-[10px] text-slate-400 tabular-nums">
                {filteredCommentary.length} {lang === 'id' ? 'momen' : 'events'}
              </span>
            </div>

            {statusText && (
              <div className="truncate text-[10.5px] font-medium text-sky-300">{statusText}</div>
            )}

            {filteredCommentary.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {lang === 'id'
                  ? 'Kedua tim memperebutkan penguasaan lini tengah...'
                  : 'Both teams battling for midfield control...'}
              </div>
            ) : (
              <div className="relative space-y-0.5">
                {filteredCommentary.map((ev) => {
                  const meta = eventLabel(ev, lang);
                  const isGoal = ev.type === 'Goal' || ev.type === 'Penalty';
                  const isRed = ev.type === 'RedCard';
                  return (
                    <div
                      key={ev.id}
                      className={`flex items-start gap-2.5 rounded-md px-2 py-2 ${
                        isGoal
                          ? 'bg-emerald-500/10'
                          : isRed
                          ? 'bg-rose-500/10'
                          : 'border-b border-slate-800/50'
                      }`}
                    >
                      <span className="w-7 shrink-0 pt-[1px] text-right font-mono text-[11px] font-bold text-slate-200 tabular-nums">
                        {ev.minute}&apos;
                      </span>
                      <span className="mt-[2px] flex w-4 shrink-0 items-center justify-center">
                        {renderEventGlyph(ev)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                          <span className={meta.tone}>{meta.tag}</span>
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-slate-200">
                          {lang === 'id' ? ev.textId : ev.textEn}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 5: COMPETENCY-BASED COACHING STAFF ================= */}
        {activeTab === 'COACH' && (
          <div className="space-y-2.5">
            <p className="border-b border-slate-800 pb-2 text-[11px] text-slate-400">
              {lang === 'id'
                ? 'Setiap staf memiliki kompetensi & bias berbeda. Keputusan akhir tetap di tangan Anda.'
                : 'Each coach holds unique attributes and bias. Opinions may conflict — you decide.'}
            </p>

            {activeOpinions.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {lang === 'id'
                  ? 'Semua saran staf untuk fase ini telah ditinjau.'
                  : 'All current staff opinions have been reviewed.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {activeOpinions.map((op) => {
                  const expanded = expandedOpinionId === op.id;
                  const confColor =
                    op.confidence === 'HIGH'
                      ? 'text-emerald-300'
                      : op.confidence === 'MEDIUM'
                      ? 'text-amber-300'
                      : 'text-slate-400';

                  return (
                    <div key={op.id} className="space-y-2 py-2.5 first:pt-0">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="truncate font-bold text-white">{op.staffName}</span>
                            <span className="text-slate-700">·</span>
                            <span className="text-[10.5px] font-semibold text-sky-400">
                              {lang === 'id' ? op.roleLabelId : op.roleLabelEn}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-500 tabular-nums">
                            <span className="font-sans">{lang === 'id' ? op.personalityLabelId : op.personalityLabelEn}</span>
                            <span>·</span>
                            <span>TAC {op.tactical100}</span>
                            <span>·</span>
                            <span>JDG {op.judging100}</span>
                          </div>
                        </div>
                        <span className={`shrink-0 font-mono text-[10.5px] font-bold tabular-nums ${confColor}`}>
                          {op.confidenceScore}%
                        </span>
                      </div>

                      {/* Observation & Action */}
                      <div className="space-y-1 text-[11.5px] leading-snug">
                        <p className="text-slate-300">{lang === 'id' ? op.observationId : op.observationEn}</p>
                        <p className="font-semibold text-emerald-300">
                          {lang === 'id' ? 'Saran: ' : 'Action: '}
                          {lang === 'id' ? op.action.labelId : op.action.labelEn}
                        </p>
                      </div>

                      {expanded && (
                        <div className="space-y-1 rounded-md border border-slate-800 bg-[#070D1A] p-2.5 text-[11px] leading-snug">
                          <p className="text-slate-300">
                            <span className="font-bold text-sky-300">{lang === 'id' ? 'Interpretasi: ' : 'Interpretation: '}</span>
                            {lang === 'id' ? op.interpretationId : op.interpretationEn}
                          </p>
                          <p className="text-slate-300">
                            <span className="font-bold text-slate-400">{lang === 'id' ? 'Bukti: ' : 'Evidence: '}</span>
                            {lang === 'id' ? op.evidenceId : op.evidenceEn}
                          </p>
                          <p className="text-emerald-300">
                            <span className="font-bold">{lang === 'id' ? 'Manfaat: ' : 'Benefit: '}</span>
                            {lang === 'id' ? op.benefitId : op.benefitEn}
                          </p>
                          <p className="text-rose-300">
                            <span className="font-bold">{lang === 'id' ? 'Risiko: ' : 'Risk: '}</span>
                            {lang === 'id' ? op.riskId : op.riskEn}
                          </p>
                          {op.biasNoteId && (
                            <p className="text-[10.5px] italic text-amber-300">
                              {lang === 'id' ? op.biasNoteId : op.biasNoteEn}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {op.action.type !== 'HOLD' && snapshot.phase !== 'FULL_TIME' && (
                          <button
                            type="button"
                            onClick={() => onRequestApplyOpinion(op)}
                            className="inline-flex h-7 items-center gap-1 rounded bg-emerald-600 px-2.5 text-[10.5px] font-bold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3 w-3" />
                            <span>{lang === 'id' ? 'Terima' : 'Accept'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDismissOpinion(op.id)}
                          className="inline-flex h-7 items-center gap-1 rounded border border-slate-700 bg-[#070D1A] px-2 text-[10.5px] font-semibold text-slate-300 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                          <span>{lang === 'id' ? 'Abaikan' : 'Ignore'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedOpinionId(expanded ? null : op.id)}
                          className="inline-flex h-7 items-center gap-1 rounded border border-slate-700 bg-[#070D1A] px-2 text-[10.5px] font-semibold text-sky-300 hover:text-white"
                        >
                          <Eye className="h-3 w-3" />
                          <span>{expanded ? (lang === 'id' ? 'Ringkas' : 'Less') : lang === 'id' ? 'Detail' : 'Details'}</span>
                        </button>
                        {op.action.type === 'SUB' && (
                          <button
                            type="button"
                            onClick={() => onTabChange('SUBS')}
                            className="inline-flex h-7 items-center gap-1 rounded border border-slate-800 px-2 text-[10.5px] font-semibold text-slate-400 hover:text-white"
                          >
                            <ArrowLeftRight className="h-3 w-3" />
                            <span>{lang === 'id' ? 'Ganti' : 'Subs'}</span>
                          </button>
                        )}
                        {op.focusPlayerId && allPlayers[op.focusPlayerId] && (
                          <button
                            type="button"
                            onClick={() => onInspectPlayer(allPlayers[op.focusPlayerId!])}
                            className="inline-flex h-7 items-center rounded border border-slate-800 px-2 text-[10.5px] font-semibold text-slate-400 hover:text-white"
                          >
                            {lang === 'id' ? 'Profil' : 'Profile'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onTabChange('STATS')}
                          className="inline-flex h-7 items-center gap-1 rounded border border-slate-800 px-2 text-[10.5px] font-semibold text-slate-400 hover:text-white"
                        >
                          <Activity className="h-3 w-3" />
                          <span>{lang === 'id' ? 'Data' : 'Data'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
