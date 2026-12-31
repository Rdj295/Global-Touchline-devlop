import React, { useEffect, useMemo, useState } from 'react';
import { buildApiUrl } from '../services/apiClient';
import {
  Sparkles,
  RefreshCw,
  AlertCircle,
  Target,
  Activity,
  Share2,
  BarChart3,
  Flame,
  Shield,
  Table2,
  ArrowUpDown,
  Trophy,
  Clock,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Sliders,
  ArrowRightLeft,
  TrendingUp,
  TrendingDown,
  RotateCcw,
} from 'lucide-react';
import {
  CareerState,
  Language,
  MatchAiTimelineNote,
  MatchKeyFinding,
  MatchKeyFindingKind,
  MatchPlayerRating,
  MatchRecord,
  MatchShot,
} from '../types/game';
import { buildMatchKeyFindings } from '../engine/clubSystemsEngine';
import {
  buildChronologicalMatchTimeline,
  ChronologicalTimelineItem,
  computeTimelineStateAtMinute,
} from '../engine/match2DEngine';
import { getCompetitionLabel } from '../engine/awardsEngine';
import { ClubBadge } from './ClubBadge';
import {
  ChartTacticalShiftMarker,
  LuminousXgRaceChart,
  MomentumWaveChart,
  TacticalRadarChart,
  RadarAxisItem,
  MatchRatingBarChart,
  ShotConversionDonutChart,
} from './VisualAnalyticsCharts';
import { ShimmerBlock, SlidingActivePill, SubTabPanel } from './FMWidgets';
import { PlayerHeatmapPanel } from './PlayerHeatmapPanel';

interface AnalyticsViewProps {
  career: CareerState;
  lang: Language;
  initialMatchId?: string | null;
  onSaveAiReview: (matchId: string, review: NonNullable<MatchRecord['aiReview']>) => void;
  onSaveAiTimelineNotes?: (matchId: string, notes: MatchAiTimelineNote[]) => void;
}

type AnalyticsSubTab = 'VISUAL_LAB' | 'TIMELINE' | 'KEY_FINDINGS' | 'SHOTS' | 'NETWORK' | 'HEATMAP' | 'PER90';
type TimelineFilter = 'ALL' | 'GOAL' | 'TACTIC' | 'CARD' | 'SUB';
type Per90SortKey =
  | 'rating'
  | 'xg90'
  | 'xa90'
  | 'npxg90'
  | 'drib90'
  | 'chances90'
  | 'sot90'
  | 'opkp90'
  | 'ktack90'
  | 'passesCompleted';

function per90(val: number, mins: number): number {
  const m = Math.max(15, mins || 90);
  return Number(((val / m) * 90).toFixed(2));
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  career,
  lang,
  initialMatchId,
  onSaveAiReview,
  onSaveAiTimelineNotes,
}) => {
  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    initialMatchId && career.matchRecords.some((m) => m.id === initialMatchId)
      ? initialMatchId
      : career.matchRecords[0]?.id ?? '',
  );
  const [subTab, setSubTab] = useState<AnalyticsSubTab>('VISUAL_LAB');
  const [networkSide, setNetworkSide] = useState<'BOTH' | 'HOME' | 'AWAY'>('HOME');
  const [activeFindingKind, setActiveFindingKind] = useState<MatchKeyFindingKind>('MATCH_MOMENTUM');
  const [heatPlayerId, setHeatPlayerId] = useState<string>('');
  const [hoveredShot, setHoveredShot] = useState<MatchShot | null>(null);
  const [per90ClubFilter, setPer90ClubFilter] = useState<'USER' | 'ALL'>('USER');
  const [per90Sort, setPer90Sort] = useState<Per90SortKey>('rating');
  const [loadingAI, setLoadingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Chronological Match Timeline & Chart Scrub State
  const [scrubMinute, setScrubMinute] = useState<number>(90);
  const [isPlayingTimeline, setIsPlayingTimeline] = useState<boolean>(false);
  const [playSpeed, setPlaySpeed] = useState<1 | 2 | 4>(2);
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('ALL');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [loadingTimelineAI, setLoadingTimelineAI] = useState(false);
  const [timelineAiError, setTimelineAiError] = useState<string | null>(null);

  useEffect(() => {
    if (initialMatchId && career.matchRecords.some((m) => m.id === initialMatchId)) {
      setSelectedMatchId(initialMatchId);
      setSubTab('VISUAL_LAB');
    }
  }, [initialMatchId, career.matchRecords]);

  const uniqueMatchRecords = useMemo(() => {
    const seen = new Set<string>();
    return career.matchRecords.filter((rec) => {
      if (!rec || !rec.id || seen.has(rec.id)) return false;
      seen.add(rec.id);
      return true;
    });
  }, [career.matchRecords]);

  const match = useMemo(
    () => uniqueMatchRecords.find((m) => m.id === selectedMatchId) ?? uniqueMatchRecords[0] ?? null,
    [uniqueMatchRecords, selectedMatchId],
  );

  // Reset timeline scrub state cleanly when switching matches
  useEffect(() => {
    setScrubMinute(90);
    setIsPlayingTimeline(false);
    setSelectedEventId(null);
    setTimelineAiError(null);
  }, [match?.id]);

  // Smooth timeline replay loop
  useEffect(() => {
    if (!isPlayingTimeline) return;
    const intervalMs = Math.round(540 / playSpeed);
    const timer = window.setInterval(() => {
      setScrubMinute((prev) => {
        if (prev >= 90) {
          setIsPlayingTimeline(false);
          return 90;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlayingTimeline, playSpeed]);

  const keyFindings: MatchKeyFinding[] = useMemo(() => {
    if (!match) return [];
    if (match.keyFindings && match.keyFindings.length > 0) return match.keyFindings;
    const hc = career.clubs[match.homeClubId];
    const ac = career.clubs[match.awayClubId];
    if (!hc || !ac) return [];
    return buildMatchKeyFindings(match, hc, ac, career.userClubId);
  }, [match, career.clubs, career.userClubId]);

  const timelineItems: ChronologicalTimelineItem[] = useMemo(() => {
    if (!match) return [];
    return buildChronologicalMatchTimeline(
      match,
      career.clubs[match.homeClubId],
      career.clubs[match.awayClubId],
      career.players,
    );
  }, [match, career.clubs, career.players]);

  const timelineState = useMemo(() => {
    if (!match) return null;
    return computeTimelineStateAtMinute(
      scrubMinute,
      timelineItems,
      match,
      career.clubs[match.homeClubId],
      career.clubs[match.awayClubId],
    );
  }, [match, scrubMinute, timelineItems, career.clubs]);

  const tacticalShiftMarkers: ChartTacticalShiftMarker[] = useMemo(
    () =>
      timelineItems
        .filter((it) => it.category === 'TACTIC' && (it.side === 'home' || it.side === 'away'))
        .map((it) => ({
          minute: it.minute,
          side: it.side as 'home' | 'away',
          label: lang === 'id' ? it.titleId : it.titleEn,
        })),
    [timelineItems, lang],
  );

  useEffect(() => {
    if (!match) return;
    const heatKf = keyFindings.find((k) => k.kind === 'PLAYER_HEATMAP');
    if (heatKf?.highlightPlayerId) {
      setHeatPlayerId(heatKf.highlightPlayerId);
    } else if (match.playerRatings[0]) {
      setHeatPlayerId(match.playerRatings[0].playerId);
    }
  }, [match, keyFindings]);

  if (!match) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-slate-800 bg-[#0E172A] p-8 text-center">
        <div>
          <Activity className="mx-auto h-8 w-8 text-[#38BDF8]" />
          <h2 className="mt-3 font-display text-lg font-bold text-slate-100">
            {lang === 'id' ? 'Belum Ada Data Pertandingan' : 'No Match Analytics Recorded Yet'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-400">
            {lang === 'id'
              ? 'Mainkan pertandingan pertama Anda di mesin 2D untuk membuka Data Hub Pro: Key Findings, Match Momentum, Heat Map pemain, statistik Per-90, dan bedah AI.'
              : 'Play your first fixture in the 2D match engine to unlock Data Hub Pro: Key Findings, Match Momentum, Player Heat Maps, Per-90 precision stats, and AI debriefs.'}
          </p>
        </div>
      </div>
    );
  }

  const homeClub = career.clubs[match.homeClubId];
  const awayClub = career.clubs[match.awayClubId];

  const homePassPct = match.homeStats.passesAttempted
    ? Math.round((match.homeStats.passesCompleted / match.homeStats.passesAttempted) * 100)
    : 0;
  const awayPassPct = match.awayStats.passesAttempted
    ? Math.round((match.awayStats.passesCompleted / match.awayStats.passesAttempted) * 100)
    : 0;

  const homeDefWithFouls =
    match.homeStats.outOfPossessionDefActions ??
    match.homeStats.tacklesWon +
      match.homeStats.interceptions +
      (match.homeStats.clearances ?? 0) +
      match.homeStats.fouls;
  const awayDefWithFouls =
    match.awayStats.outOfPossessionDefActions ??
    match.awayStats.tacklesWon +
      match.awayStats.interceptions +
      (match.awayStats.clearances ?? 0) +
      match.awayStats.fouls;

  const momentumBins =
    match.momentumBins && match.momentumBins.length > 0
      ? match.momentumBins
      : Array.from({ length: 18 }, (_, i) => ({
          minute: (i + 1) * 5,
          homePressure: Math.round(45 + Math.sin(i * 0.7) * 18 + (match.homeStats.possession - 50) * 0.35),
          awayPressure: Math.round(45 - Math.sin(i * 0.7) * 18 + (match.awayStats.possession - 50) * 0.35),
        }));

  const selectedHeatPlayer: MatchPlayerRating | undefined =
    match.playerRatings.find((p) => p.playerId === heatPlayerId) ?? match.playerRatings[0];

  const per90Rows = useMemo(() => {
    const filtered = match.playerRatings.filter((pr) =>
      per90ClubFilter === 'ALL' ? true : pr.clubId === career.userClubId,
    );
    const enriched = filtered.map((pr) => {
      const m = Math.max(15, pr.minutesPlayed || 90);
      return {
        ...pr,
        xg90: per90(pr.xG, m),
        xa90: per90(pr.xA ?? 0, m),
        npxg90: per90(pr.npxG ?? pr.xG, m),
        drib90: per90(pr.dribblesCompleted ?? 0, m),
        chances90: per90(pr.chancesCreated ?? pr.assists, m),
        sot90: per90(pr.shotsOnTarget ?? 0, m),
        opkp90: per90(pr.openPlayKeyPasses ?? 0, m),
        ktack90: per90(pr.keyTackles ?? Math.floor(pr.tacklesWon / 2), m),
        defWithFouls: pr.tacklesWon + (pr.interceptions ?? 0) + (pr.foulsCommitted ?? 0),
      };
    });
    return enriched.sort((a, b) => b[per90Sort] - a[per90Sort]);
  }, [match.playerRatings, per90ClubFilter, career.userClubId, per90Sort]);

  const generateAIReview = async () => {
    setLoadingAI(true);
    setAiError(null);
    try {
      const res = await fetch(buildApiUrl('/api/analytics/match-review'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: lang,
          matchSummary: {
            homeClub: homeClub.name,
            awayClub: awayClub.name,
            score: `${match.homeGoals} - ${match.awayGoals}`,
            userClub: career.clubs[career.userClubId].name,
            homeFormation: match.homeFormation,
            awayFormation: match.awayFormation,
            homeStats: match.homeStats,
            awayStats: match.awayStats,
            topPerformers: [...match.playerRatings].sort((a, b) => b.rating - a.rating).slice(0, 5),
            shotsCount: match.shots.length,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate review');
      onSaveAiReview(match.id, data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI analysis failed');
    } finally {
      setLoadingAI(false);
    }
  };

  const generateAITimelineNotes = async () => {
    setLoadingTimelineAI(true);
    setTimelineAiError(null);
    try {
      const res = await fetch(buildApiUrl('/api/analytics/timeline-notes'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang,
          timelinePayload: {
            homeClub: homeClub.name,
            awayClub: awayClub.name,
            score: `${match.homeGoals}-${match.awayGoals}`,
            homeFormation: match.homeFormation,
            awayFormation: match.awayFormation,
            homeStats: {
              possession: match.homeStats.possession,
              xG: match.homeStats.xG,
              shots: match.homeStats.shots,
              ppda: match.homeStats.ppda,
            },
            awayStats: {
              possession: match.awayStats.possession,
              xG: match.awayStats.xG,
              shots: match.awayStats.shots,
              ppda: match.awayStats.ppda,
            },
            keyTimelineEvents: timelineItems
              .filter((it) => it.isKeyEvent)
              .slice(0, 28)
              .map((it) => ({
                minute: it.minute,
                category: it.category,
                side: it.side,
                title: lang === 'id' ? it.titleId : it.titleEn,
                detail: lang === 'id' ? it.detailId : it.detailEn,
                impactDelta: it.impactDelta,
              })),
            momentumBins,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate tactical timeline notes');
      if (!Array.isArray(data.notes) || data.notes.length === 0) {
        throw new Error('No tactical notes returned by AI');
      }
      onSaveAiTimelineNotes?.(match.id, data.notes);
    } catch (err) {
      setTimelineAiError(err instanceof Error ? err.message : 'AI timeline analysis failed');
    } finally {
      setLoadingTimelineAI(false);
    }
  };

  const keyTimelineEvents = timelineItems.filter((it) => it.isKeyEvent && it.category !== 'PHASE');
  const jumpToAdjacentKeyEvent = (dir: -1 | 1) => {
    setIsPlayingTimeline(false);
    if (keyTimelineEvents.length === 0) return;
    if (dir < 0) {
      const prev = [...keyTimelineEvents].reverse().find((e) => e.minute < scrubMinute);
      const target = prev ?? keyTimelineEvents[0];
      setScrubMinute(target.minute);
      setSelectedEventId(target.id);
    } else {
      const next = keyTimelineEvents.find((e) => e.minute > scrubMinute);
      const target = next ?? keyTimelineEvents[keyTimelineEvents.length - 1];
      setScrubMinute(target.minute);
      setSelectedEventId(target.id);
    }
  };

  const renderPassBreakdownBars = (
    title: string,
    stats: MatchRecord['homeStats'],
    colorHex: string,
  ) => {
    const pd = stats.passDistance ?? {
      shortAttempted: Math.round(stats.passesAttempted * 0.54),
      shortCompleted: Math.round(stats.passesCompleted * 0.58),
      mediumAttempted: Math.round(stats.passesAttempted * 0.34),
      mediumCompleted: Math.round(stats.passesCompleted * 0.33),
      longAttempted: Math.max(1, stats.passesAttempted - Math.round(stats.passesAttempted * 0.88)),
      longCompleted: Math.max(0, stats.passesCompleted - Math.round(stats.passesCompleted * 0.91)),
    };
    const totalAcc = stats.passesAttempted
      ? Math.round((stats.passesCompleted / stats.passesAttempted) * 100)
      : 0;
    const rows = [
      {
        label: lang === 'id' ? 'Operan Pendek (<14m)' : 'Short Passes (<14m)',
        comp: pd.shortCompleted,
        att: pd.shortAttempted,
      },
      {
        label: lang === 'id' ? 'Operan Menengah (14-30m)' : 'Medium Passes (14-30m)',
        comp: pd.mediumCompleted,
        att: pd.mediumAttempted,
      },
      {
        label: lang === 'id' ? 'Operan Panjang (>30m)' : 'Long Passes (>30m)',
        comp: pd.longCompleted,
        att: pd.longAttempted,
      },
    ];
    return (
      <div className="rounded-xl border border-slate-800 bg-[#070D1A] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-display text-xs font-bold text-white">{title}</span>
          <span className="font-mono text-xs font-bold tabular-nums" style={{ color: colorHex }}>
            {stats.passesCompleted}/{stats.passesAttempted} ({totalAcc}%)
          </span>
        </div>
        {rows.map((r) => {
          const pct = r.att > 0 ? Math.round((r.comp / r.att) * 100) : 0;
          return (
            <div key={r.label} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">{r.label}</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {r.comp}/{r.att} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: colorHex }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderXgChart = () => (
    <LuminousXgRaceChart
      shots={match.shots}
      homeClubId={match.homeClubId}
      homeShort={homeClub.shortName}
      awayShort={awayClub.shortName}
      currentMinute={90}
      lang={lang}
    />
  );

  const radarAxes: RadarAxisItem[] = [
    {
      label: lang === 'id' ? 'Penguasaan' : 'Possession',
      primary: Math.min(100, Math.round((match.homeStats.possession / 72) * 100)),
      secondary: Math.min(100, Math.round((match.awayStats.possession / 72) * 100)),
      rawPrimary: `${match.homeStats.possession}%`,
      rawSecondary: `${match.awayStats.possession}%`,
    },
    {
      label: lang === 'id' ? 'Kualitas xG' : 'xG Threat',
      primary: Math.min(100, Math.round((match.homeStats.xG / 3.2) * 100)),
      secondary: Math.min(100, Math.round((match.awayStats.xG / 3.2) * 100)),
      rawPrimary: match.homeStats.xG.toFixed(2),
      rawSecondary: match.awayStats.xG.toFixed(2),
    },
    {
      label: lang === 'id' ? 'Akurasi Umpan' : 'Pass Acc',
      primary: homePassPct,
      secondary: awayPassPct,
      rawPrimary: `${homePassPct}%`,
      rawSecondary: `${awayPassPct}%`,
    },
    {
      label: lang === 'id' ? 'Tembakan' : 'Shots',
      primary: Math.min(100, Math.round((match.homeStats.shots / 22) * 100)),
      secondary: Math.min(100, Math.round((match.awayStats.shots / 22) * 100)),
      rawPrimary: `${match.homeStats.shots} (${match.homeStats.shotsOnTarget} OT)`,
      rawSecondary: `${match.awayStats.shots} (${match.awayStats.shotsOnTarget} OT)`,
    },
    {
      label: lang === 'id' ? 'Aksi Bertahan' : 'Def Actions',
      primary: Math.min(100, Math.round((homeDefWithFouls / 48) * 100)),
      secondary: Math.min(100, Math.round((awayDefWithFouls / 48) * 100)),
      rawPrimary: String(homeDefWithFouls),
      rawSecondary: String(awayDefWithFouls),
    },
    {
      label: lang === 'id' ? 'Sepertiga Akhir' : 'Final 3rd',
      primary: Math.min(100, Math.round((match.homeStats.finalThirdEntries / 55) * 100)),
      secondary: Math.min(100, Math.round((match.awayStats.finalThirdEntries / 55) * 100)),
      rawPrimary: String(match.homeStats.finalThirdEntries),
      rawSecondary: String(match.awayStats.finalThirdEntries),
    },
  ];

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Compact Header: Match Scoreboard + 4 Data Hub Pro Sub-Tabs + Match Picker */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-2.5 py-1.5 sm:gap-2.5 sm:px-3.5 min-w-0 overflow-hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <ClubBadge
            shortName={homeClub.shortName}
            primaryColor={homeClub.primaryColor}
            secondaryColor={homeClub.secondaryColor}
            size={30}
          />
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-bold text-white">
              {homeClub.shortName}{' '}
              <span className="mx-1 font-mono text-[#10B981] tabular-nums">
                {match.homeGoals} – {match.awayGoals}
              </span>{' '}
              {awayClub.shortName}
            </div>
            <div className="truncate text-[11px] text-slate-400 tabular-nums">
              {lang === 'id' ? `Pekan ${match.week}` : `W${match.week}`} · {match.homeFormation} vs {match.awayFormation} ·{' '}
              {match.attendance.toLocaleString()}
            </div>
          </div>
          <ClubBadge
            shortName={awayClub.shortName}
            primaryColor={awayClub.primaryColor}
            secondaryColor={awayClub.secondaryColor}
            size={30}
          />
          {(() => {
            const motmRow =
              (match.motmPlayerId
                ? match.playerRatings.find((r) => r.playerId === match.motmPlayerId)
                : null) ??
              [...match.playerRatings].sort(
                (a, b) => b.rating + b.goals * 0.25 + b.assists * 0.15 - (a.rating + a.goals * 0.25 + a.assists * 0.15),
              )[0];
            if (!motmRow) return null;
            const motmClub = career.clubs[motmRow.clubId];
            return (
              <div className="hidden items-center gap-2 border-l border-slate-800 pl-3 md:flex">
                <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    MOTM{match.competitionId ? ` · ${getCompetitionLabel(match.competitionId, lang, false, career)}` : ''}
                  </div>
                  <div className="truncate text-xs text-slate-200">
                    <span className="font-semibold text-white">{motmRow.name}</span>{' '}
                    <span className="font-mono text-amber-300 tabular-nums">
                      {motmRow.rating.toFixed(1)}
                    </span>
                    {motmClub ? <span className="text-slate-400"> · {motmClub.shortName}</span> : null}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* 5 Data Hub Pro Sub-Tabs */}
        <div className="flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[#070D1A] p-1 no-scrollbar sm:w-auto">
          <button
            onClick={() => setSubTab('VISUAL_LAB')}
            className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'VISUAL_LAB' ? 'text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'VISUAL_LAB' && (
              <SlidingActivePill
                layoutId="analytics-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <Activity className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Grafik Visual' : 'Visual Lab'}</span>
          </button>
          <button
            onClick={() => setSubTab('TIMELINE')}
            className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'TIMELINE' ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'TIMELINE' && (
              <SlidingActivePill
                layoutId="analytics-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <Clock className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Alur & Taktik' : 'Match Timeline'}</span>
          </button>
          <button
            onClick={() => setSubTab('KEY_FINDINGS')}
            className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'KEY_FINDINGS' ? 'text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'KEY_FINDINGS' && (
              <SlidingActivePill
                layoutId="analytics-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <BarChart3 className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">Key Findings</span>
          </button>
          <button
            onClick={() => setSubTab('SHOTS')}
            className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'SHOTS' ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'SHOTS' && (
              <SlidingActivePill
                layoutId="analytics-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <Target className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">Shot Map &amp; xG</span>
          </button>
          <button
            onClick={() => setSubTab('NETWORK')}
            className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'NETWORK' ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'NETWORK' && (
              <SlidingActivePill
                layoutId="analytics-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <Share2 className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Operan & Bertahan' : 'Pass & Defense'}</span>
          </button>
          <button
            onClick={() => setSubTab('HEATMAP')}
            className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'HEATMAP' ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'HEATMAP' && (
              <SlidingActivePill
                layoutId="analytics-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <Flame className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Heatmap & Posisi' : 'Heatmap & Avg'}</span>
          </button>
          <button
            onClick={() => setSubTab('PER90')}
            className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'PER90' ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {subTab === 'PER90' && (
              <SlidingActivePill
                layoutId="analytics-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <Table2 className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Per-90 & Bedah AI' : 'Per-90 & AI Debrief'}</span>
          </button>
        </div>

        <select
          value={match.id}
          onChange={(e) => setSelectedMatchId(e.target.value)}
          className="w-full max-w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-slate-100 sm:w-auto"
        >
          {uniqueMatchRecords.map((m) => (
            <option key={m.id} value={m.id}>
              W{m.week}: {career.clubs[m.homeClubId]?.shortName} {m.homeGoals}-{m.awayGoals}{' '}
              {career.clubs[m.awayClubId]?.shortName}
            </option>
          ))}
        </select>
      </div>

      <SubTabPanel panelKey={`${subTab}-${match.id}`} className="flex min-w-0 flex-col gap-4">
      {/* TAB 0: VISUAL LAB PRO (6-Axis Radar, Luminous xG Race, Momentum Wave, Rating Bars) */}
      {subTab === 'VISUAL_LAB' && (
        <div className="space-y-2.5 sm:space-y-3">
          {scrubMinute < 90 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs">
              <span className="font-mono text-amber-200 tabular-nums">
                {lang === 'id'
                  ? `Grafik disinkronkan pada Menit ${scrubMinute}' (Skor ${timelineState?.homeGoals ?? 0}–${timelineState?.awayGoals ?? 0})`
                  : `Charts synced to Minute ${scrubMinute}' (Score ${timelineState?.homeGoals ?? 0}–${timelineState?.awayGoals ?? 0})`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab('TIMELINE')}
                  className="text-[11px] font-semibold text-amber-300 hover:text-white whitespace-nowrap"
                >
                  {lang === 'id' ? 'Buka Alur & Taktik →' : 'Open Timeline →'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlayingTimeline(false);
                    setScrubMinute(90);
                  }}
                  className="inline-flex items-center gap-1 rounded bg-[#070D1A] px-2 py-0.5 font-mono text-[11px] text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  FT (90&apos;)
                </button>
              </div>
            </div>
          )}

          {/* CORE FM POST-MATCH DATA HUB: 1. xG Match Story, 2. 2D Shot Map, 3. Avg Positions & Pass Network */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* 1. xG Match Story Timeline + Momentum Wave */}
            <div className="flex min-w-0 flex-col gap-3 lg:col-span-6">
              <LuminousXgRaceChart
                shots={match.shots}
                homeClubId={match.homeClubId}
                homeShort={homeClub.shortName}
                awayShort={awayClub.shortName}
                currentMinute={90}
                scrubMinute={scrubMinute}
                onScrubMinute={(m) => {
                  setIsPlayingTimeline(false);
                  setScrubMinute(m);
                }}
                tacticalShifts={tacticalShiftMarkers}
                lang={lang}
              />
              <MomentumWaveChart
                bins={momentumBins}
                homeShort={homeClub.shortName}
                awayShort={awayClub.shortName}
                currentMinute={90}
                scrubMinute={scrubMinute}
                onScrubMinute={(m) => {
                  setIsPlayingTimeline(false);
                  setScrubMinute(m);
                }}
                tacticalShifts={tacticalShiftMarkers}
                lang={lang}
              />
            </div>

            {/* 2. Interactive 2D Shot Map (Color-Coded Outcomes + xG Scale) */}
            <div className="flex min-w-0 flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 lg:col-span-6">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-xs font-bold text-white sm:text-sm">
                    {lang === 'id' ? 'Peta Tembakan 2D (Shot Map)' : '2D Shot Map'}
                  </h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-2 w-2 rounded-full bg-[#10B981] ring-1 ring-white" />
                      {lang === 'id' ? 'Gol' : 'Goal'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
                      {lang === 'id' ? 'Tepis' : 'Saved'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-2 w-2 rounded-full bg-purple-400" />
                      {lang === 'id' ? 'Diblok' : 'Blocked'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-2 w-2 rounded-full border border-slate-400 bg-transparent" />
                      {lang === 'id' ? 'Melenceng' : 'Off Target'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="text-[#10B981]">{homeClub.shortName} {match.homeStats.xG.toFixed(2)}</span>
                  <span className="text-slate-600">–</span>
                  <span className="text-[#38BDF8]">{match.awayStats.xG.toFixed(2)} {awayClub.shortName}</span>
                </div>
              </div>

              <div className="relative w-full overflow-hidden rounded-lg border border-emerald-900/60 bg-[#0D3828]">
                <svg viewBox="0 0 105 68" className="block h-auto w-full">
                  <rect x="0" y="0" width="105" height="68" fill="#0F4230" />
                  <rect x="2" y="2" width="101" height="64" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="0.4" />
                  <line x1="52.5" y1="2" x2="52.5" y2="66" stroke="rgba(255,255,255,0.42)" strokeWidth="0.4" />
                  <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="0.4" />
                  <rect x="2" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="0.4" />
                  <rect x="86.5" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="0.4" />
                  <text x="6" y="6" fill="rgba(16,185,129,0.85)" fontSize="3.2" fontWeight="700">{homeClub.shortName} →</text>
                  <text x="99" y="6" textAnchor="end" fill="rgba(56,189,248,0.85)" fontSize="3.2" fontWeight="700">← {awayClub.shortName}</text>

                  {match.shots.map((shot) => {
                    const isHome = shot.clubId === match.homeClubId;
                    const r = Math.max(1.3, Math.min(3.6, 1.15 + shot.xG * 4.2));
                    const isGoal = shot.outcome === 'Goal';
                    const isSaved = shot.outcome === 'Saved';
                    const isBlocked = shot.outcome === 'Blocked';
                    const teamColor = isHome ? '#10B981' : '#38BDF8';
                    const fill = isGoal
                      ? teamColor
                      : isSaved
                      ? '#F59E0B'
                      : isBlocked
                      ? '#C084FC'
                      : 'transparent';
                    return (
                      <g
                        key={shot.id}
                        onMouseEnter={() => setHoveredShot(shot)}
                        onClick={() => setHoveredShot(shot)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={shot.x}
                          cy={shot.y}
                          r={r}
                          fill={fill}
                          fillOpacity={isGoal ? 0.96 : isSaved || isBlocked ? 0.65 : 0.15}
                          stroke={isGoal ? '#FFFFFF' : teamColor}
                          strokeWidth={isGoal ? 0.75 : 0.45}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="mt-2 flex min-h-[28px] items-center justify-between gap-2 rounded-lg bg-[#070D1A] px-2.5 py-1.5 text-[11px]">
                {hoveredShot ? (
                  <>
                    <span className="truncate font-semibold text-white">
                      {hoveredShot.minute}&apos; · {hoveredShot.playerName}
                    </span>
                    <span className="shrink-0 font-mono text-[#10B981] tabular-nums">
                      xG {hoveredShot.xG.toFixed(2)} · {hoveredShot.outcome}
                    </span>
                  </>
                ) : (
                  <span className="text-slate-400">
                    {lang === 'id'
                      ? 'Ketuk atau arahkan ke titik tembakan untuk detail xG & hasil.'
                      : 'Tap or hover any shot marker to inspect player, xG & outcome.'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 3. Average Positions & Key Pass Network + 6-Axis Radar */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="flex min-w-0 flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 lg:col-span-7">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-xs font-bold text-white sm:text-sm">
                    {lang === 'id' ? 'Posisi Rata-Rata & Jaringan Umpan Kunci' : 'Average Positions & Key Pass Network'}
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    {match.homeStats.passesCompleted} ({homePassPct}%) vs {match.awayStats.passesCompleted} ({awayPassPct}%)
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070D1A] p-0.5 text-[11px]">
                  {(
                    [
                      ['HOME', homeClub.shortName],
                      ['AWAY', awayClub.shortName],
                      ['BOTH', lang === 'id' ? 'Keduanya' : 'Both'],
                    ] as const
                  ).map(([key, lbl]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setNetworkSide(key)}
                      className={`rounded px-2 py-0.5 font-semibold whitespace-nowrap ${
                        networkSide === key
                          ? key === 'AWAY'
                            ? 'bg-[#152238] text-[#38BDF8]'
                            : 'bg-[#152238] text-[#10B981]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative w-full overflow-hidden rounded-lg border border-emerald-900/60 bg-[#0D3828]">
                <svg viewBox="0 0 100 65" className="block h-auto w-full">
                  <rect x="0" y="0" width="100" height="65" fill="#0F4230" />
                  <rect x="2" y="2" width="96" height="61" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.4" />
                  <line x1="50" y1="2" x2="50" y2="63" stroke="rgba(255,255,255,0.35)" strokeWidth="0.4" />
                  <circle cx="50" cy="32.5" r="8.5" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.4" />
                  {(networkSide === 'HOME' || networkSide === 'BOTH') &&
                    match.homePassLinks.map((lk, i) => (
                      <g key={`vh_${i}`}>
                        <line
                          x1={lk.fromX}
                          y1={(lk.fromY / 100) * 65}
                          x2={lk.toX}
                          y2={(lk.toY / 100) * 65}
                          stroke="#10B981"
                          strokeOpacity="0.65"
                          strokeWidth={Math.min(2.4, 0.4 + lk.count * 0.24)}
                        />
                        <circle cx={lk.fromX} cy={(lk.fromY / 100) * 65} r="2.1" fill="#10B981" stroke="#fff" strokeWidth="0.35" />
                        <circle cx={lk.toX} cy={(lk.toY / 100) * 65} r="2.1" fill="#10B981" stroke="#fff" strokeWidth="0.35" />
                      </g>
                    ))}
                  {(networkSide === 'AWAY' || networkSide === 'BOTH') &&
                    match.awayPassLinks.map((lk, i) => (
                      <g key={`va_${i}`}>
                        <line
                          x1={lk.fromX}
                          y1={(lk.fromY / 100) * 65}
                          x2={lk.toX}
                          y2={(lk.toY / 100) * 65}
                          stroke="#38BDF8"
                          strokeOpacity="0.65"
                          strokeWidth={Math.min(2.4, 0.4 + lk.count * 0.24)}
                        />
                        <circle cx={lk.fromX} cy={(lk.fromY / 100) * 65} r="2.1" fill="#38BDF8" stroke="#fff" strokeWidth="0.35" />
                        <circle cx={lk.toX} cy={(lk.toY / 100) * 65} r="2.1" fill="#38BDF8" stroke="#fff" strokeWidth="0.35" />
                      </g>
                    ))}
                </svg>
              </div>
            </div>

            <div className="min-w-0 lg:col-span-5">
              <TacticalRadarChart
                title={lang === 'id' ? 'Radar Taktis 6-Dimensi Laga' : '6-Axis Match Tactical Radar'}
                subtitle={
                  lang === 'id'
                    ? 'Penguasaan, xG, operan, tembakan, bertahan & sepertiga akhir'
                    : 'Possession, xG threat, passing, shots, defense & final third'
                }
                axes={radarAxes}
                primaryLabel={homeClub.shortName}
                secondaryLabel={awayClub.shortName}
                size={235}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <MatchRatingBarChart
                ratings={match.playerRatings}
                homeClubId={match.homeClubId}
                homeShort={homeClub.shortName}
                awayShort={awayClub.shortName}
                playersMap={career.players}
                lang={lang}
              />
            </div>

            <div className="flex flex-col gap-3 lg:col-span-5">
              <ShotConversionDonutChart
                home={{
                  shortName: homeClub.shortName,
                  goals: match.homeGoals,
                  shotsOnTarget: match.homeStats.shotsOnTarget,
                  totalShots: match.homeStats.shots,
                  xG: match.homeStats.xG,
                  accentHex: '#10B981',
                }}
                away={{
                  shortName: awayClub.shortName,
                  goals: match.awayGoals,
                  shotsOnTarget: match.awayStats.shotsOnTarget,
                  totalShots: match.awayStats.shots,
                  xG: match.awayStats.xG,
                  accentHex: '#38BDF8',
                }}
                lang={lang}
              />

              <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h4 className="font-display text-xs font-bold text-slate-100">
                      {lang === 'id' ? 'Efisiensi Serangan & Aksi Kunci' : 'Attacking Efficiency & Key Actions'}
                    </h4>
                    <p className="text-[10px] text-slate-400">
                      {lang === 'id' ? 'Perbandingan visual metrik kunci laga' : 'Visual head-to-head key match metrics'}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-bold">
                    <span className="text-[#10B981]">{homeClub.shortName}</span>
                    <span className="mx-1 text-slate-600">vs</span>
                    <span className="text-[#38BDF8]">{awayClub.shortName}</span>
                  </span>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      label: lang === 'id' ? 'Peluang Besar (Big Chances)' : 'Big Chances Created',
                      hNum: match.homeStats.bigChances,
                      aNum: match.awayStats.bigChances,
                      hTxt: String(match.homeStats.bigChances),
                      aTxt: String(match.awayStats.bigChances),
                    },
                    {
                      label: lang === 'id' ? 'Umpan Progresif' : 'Progressive Passes',
                      hNum: match.homeStats.progressivePasses,
                      aNum: match.awayStats.progressivePasses,
                      hTxt: String(match.homeStats.progressivePasses),
                      aTxt: String(match.awayStats.progressivePasses),
                    },
                    {
                      label: lang === 'id' ? 'Tekel & Intersep' : 'Tackles & Interceptions',
                      hNum: match.homeStats.tacklesWon + match.homeStats.interceptions,
                      aNum: match.awayStats.tacklesWon + match.awayStats.interceptions,
                      hTxt: String(match.homeStats.tacklesWon + match.homeStats.interceptions),
                      aTxt: String(match.awayStats.tacklesWon + match.awayStats.interceptions),
                    },
                  ].map((metric, idx) => {
                    const total = Math.max(1, metric.hNum + metric.aNum);
                    const hPct = Math.round((metric.hNum / total) * 100);
                    const aPct = 100 - hPct;
                    return (
                      <div key={metric.label}>
                        <div className="mb-1 flex items-center justify-between text-[11px]">
                          <span className="font-mono font-bold text-[#10B981] tabular-nums">{metric.hTxt}</span>
                          <span className="text-slate-300">{metric.label}</span>
                          <span className="font-mono font-bold text-[#38BDF8] tabular-nums">{metric.aTxt}</span>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#070D1A]">
                          <div
                            className="animate-gt-bar-x h-full bg-gradient-to-r from-[#059669] to-[#34D399]"
                            style={{ width: `${hPct}%`, animationDelay: `${idx * 40}ms` }}
                          />
                          <div
                            className="animate-gt-bar-x h-full bg-gradient-to-l from-[#0284C7] to-[#38BDF8]"
                            style={{ width: `${aPct}%`, animationDelay: `${idx * 40}ms` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 0B: CHRONOLOGICAL MATCH TIMELINE & AI TACTICAL SHIFT ANNOTATIONS */}
      {subTab === 'TIMELINE' && timelineState && (
        <div className="space-y-2.5 sm:space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-0.5">
          {/* 1. Interactive Scrubber Console + Running Match State */}
          <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Running Scoreboard synced to scrubMinute */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <ClubBadge
                    shortName={homeClub.shortName}
                    primaryColor={homeClub.primaryColor}
                    secondaryColor={homeClub.secondaryColor}
                    size={28}
                  />
                  <span className="font-display text-xs font-bold text-slate-200">{homeClub.shortName}</span>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-1 font-mono text-base font-extrabold text-white tabular-nums">
                  <span className="text-[#10B981]">{timelineState.homeGoals}</span>
                  <span className="mx-1.5 text-slate-600">–</span>
                  <span className="text-[#38BDF8]">{timelineState.awayGoals}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-xs font-bold text-slate-200">{awayClub.shortName}</span>
                  <ClubBadge
                    shortName={awayClub.shortName}
                    primaryColor={awayClub.primaryColor}
                    secondaryColor={awayClub.secondaryColor}
                    size={28}
                  />
                </div>
                <div className="hidden border-l border-slate-800 pl-3 font-mono text-[11px] text-slate-400 tabular-nums sm:block">
                  xG{' '}
                  <span className="font-bold text-[#10B981]">{timelineState.homeXg.toFixed(2)}</span>
                  <span className="mx-1 text-slate-600">vs</span>
                  <span className="font-bold text-[#38BDF8]">{timelineState.awayXg.toFixed(2)}</span>
                  <span className="mx-2 text-slate-700">|</span>
                  {lang === 'id' ? 'Tembakan' : 'Shots'}{' '}
                  <span className="text-slate-200">
                    {timelineState.homeShots} ({timelineState.homeOnTarget}) – {timelineState.awayShots} (
                    {timelineState.awayOnTarget})
                  </span>
                </div>
              </div>

              {/* Transport Controls: Play/Pause, Speed, Prev/Next Key Event, KO/HT/FT */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => jumpToAdjacentKeyEvent(-1)}
                  title={lang === 'id' ? 'Momen Kunci Sebelumnya' : 'Previous Key Event'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#070D1A] text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isPlayingTimeline && scrubMinute >= 90) {
                      setScrubMinute(0);
                    }
                    setIsPlayingTimeline((p) => !p);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] whitespace-nowrap"
                >
                  {isPlayingTimeline ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlayingTimeline ? (lang === 'id' ? 'Jeda' : 'Pause') : lang === 'id' ? 'Putar' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={() => jumpToAdjacentKeyEvent(1)}
                  title={lang === 'id' ? 'Momen Kunci Berikutnya' : 'Next Key Event'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#070D1A] text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>

                <div className="flex items-center rounded-lg border border-slate-800 bg-[#070D1A] p-0.5 font-mono text-[11px]">
                  {([1, 2, 4] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaySpeed(spd)}
                      className={`rounded px-2 py-1 font-bold ${
                        playSpeed === spd ? 'bg-[#152238] text-amber-300' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                <div className="flex items-center rounded-lg border border-slate-800 bg-[#070D1A] p-0.5 font-mono text-[11px]">
                  {(
                    [
                      { label: 'KO', min: 0 },
                      { label: 'HT', min: 45 },
                      { label: 'FT', min: 90 },
                    ] as const
                  ).map((anchor) => (
                    <button
                      key={anchor.label}
                      type="button"
                      onClick={() => {
                        setIsPlayingTimeline(false);
                        setScrubMinute(anchor.min);
                      }}
                      className={`rounded px-2 py-1 font-bold ${
                        scrubMinute === anchor.min
                          ? 'bg-[#152238] text-[#10B981]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {anchor.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Precision Scrub Rail + Interactive Event Pins */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums">
                <span className="text-slate-400">
                  {lang === 'id' ? 'Menit Aktif' : 'Active Minute'}:{' '}
                  <strong className="text-amber-300">{scrubMinute}&apos;</strong>
                  <span className="ml-2 text-slate-500">
                    {scrubMinute === 0
                      ? 'Kick-Off'
                      : scrubMinute < 45
                      ? lang === 'id'
                        ? 'Babak 1'
                        : '1st Half'
                      : scrubMinute === 45
                      ? 'Half-Time'
                      : scrubMinute < 90
                      ? lang === 'id'
                        ? 'Babak 2'
                        : '2nd Half'
                      : 'Full-Time'}
                  </span>
                </span>
                <span className="text-[10px] text-slate-400">
                  <span className="text-[#10B981]">● {lang === 'id' ? 'Gol' : 'Goal'}</span> ·{' '}
                  <span className="text-amber-300">◆ {lang === 'id' ? 'Taktik AI' : 'Tactic Shift'}</span> ·{' '}
                  <span className="text-rose-400">■ {lang === 'id' ? 'Kartu' : 'Card'}</span> ·{' '}
                  <span className="text-slate-300">▲ Sub</span>
                </span>
              </div>

              {/* Event Pins Row above range input */}
              <div className="relative mb-1.5 h-6 w-full rounded-md border border-slate-800 bg-[#070D1A]">
                {/* Half-time center notch */}
                <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-slate-700" />
                {keyTimelineEvents.map((ev) => {
                  const leftPct = Math.max(1, Math.min(99, (ev.minute / 90) * 100));
                  const isPassed = ev.minute <= scrubMinute;
                  const pinColor =
                    ev.category === 'GOAL'
                      ? ev.side === 'home'
                        ? 'bg-[#10B981]'
                        : 'bg-[#38BDF8]'
                      : ev.category === 'TACTIC'
                      ? 'bg-amber-400 rotate-45'
                      : ev.category === 'CARD'
                      ? ev.rawType === 'RedCard'
                        ? 'bg-red-500'
                        : 'bg-yellow-400'
                      : ev.category === 'VAR_PEN'
                      ? 'bg-purple-400'
                      : 'bg-slate-400';

                  return (
                    <button
                      key={ev.id}
                      type="button"
                      title={`${ev.minute}' · ${lang === 'id' ? ev.titleId : ev.titleEn}`}
                      onClick={() => {
                        setIsPlayingTimeline(false);
                        setScrubMinute(Math.min(90, ev.minute));
                        setSelectedEventId(ev.id);
                      }}
                      style={{ left: `${leftPct}%` }}
                      className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-125 ${
                        isPassed ? 'opacity-100' : 'opacity-35'
                      }`}
                    >
                      <span
                        className={`block ${
                          ev.category === 'GOAL'
                            ? 'h-3 w-3 rounded-full ring-2 ring-[#070D1A]'
                            : ev.category === 'TACTIC'
                            ? 'h-2.5 w-2.5 rounded-[2px]'
                            : 'h-2.5 w-2 rounded-[2px]'
                        } ${pinColor}`}
                      />
                    </button>
                  );
                })}
                {/* Current Playhead Marker */}
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-amber-300"
                  style={{ left: `${(scrubMinute / 90) * 100}%` }}
                />
              </div>

              <input
                type="range"
                min={0}
                max={90}
                step={1}
                value={scrubMinute}
                onChange={(e) => {
                  setIsPlayingTimeline(false);
                  setScrubMinute(Number(e.target.value));
                  setSelectedEventId(null);
                }}
                className="w-full accent-amber-400"
              />
            </div>

            {/* Dual Home / Away Active Tactical Posture Strip */}
            <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-800 pt-3 md:grid-cols-2">
              {[
                {
                  club: homeClub,
                  posture: timelineState.homePosture,
                  momentum: timelineState.homeMomentum,
                  accent: 'text-[#10B981]',
                },
                {
                  club: awayClub,
                  posture: timelineState.awayPosture,
                  momentum: timelineState.awayMomentum,
                  accent: 'text-[#38BDF8]',
                },
              ].map(({ club: c, posture, momentum, accent }) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`font-display font-bold ${accent}`}>{c.shortName}</span>
                      <span className="font-mono text-[11px] text-white tabular-nums">
                        {posture.formation} · {posture.mentality}
                      </span>
                      <span className="font-mono text-[10px] text-amber-300">
                        · {posture.mode}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {posture.lastShiftMinute > 0 ? `${posture.lastShiftMinute}' · ` : ''}
                      {lang === 'id' ? posture.lastShiftLabelId : posture.lastShiftLabelEn}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <div className="text-[10px] text-slate-500">Momentum</div>
                    <div className={`text-xs font-bold ${accent}`}>{momentum}/100</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Synced xG Race & Momentum Wave Charts */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <LuminousXgRaceChart
              shots={match.shots}
              homeClubId={match.homeClubId}
              homeShort={homeClub.shortName}
              awayShort={awayClub.shortName}
              currentMinute={90}
              scrubMinute={scrubMinute}
              onScrubMinute={(m) => {
                setIsPlayingTimeline(false);
                setScrubMinute(m);
                setSelectedEventId(null);
              }}
              tacticalShifts={tacticalShiftMarkers}
              lang={lang}
              compact
            />
            <MomentumWaveChart
              bins={momentumBins}
              homeShort={homeClub.shortName}
              awayShort={awayClub.shortName}
              currentMinute={90}
              scrubMinute={scrubMinute}
              onScrubMinute={(m) => {
                setIsPlayingTimeline(false);
                setScrubMinute(m);
                setSelectedEventId(null);
              }}
              tacticalShifts={tacticalShiftMarkers}
              lang={lang}
              compact
            />
          </div>

          {/* 3. Chronological Event Stream (7 cols) + Shift Inspector & Optional Gemini Deep Notes (5 cols) */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Event Stream */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] lg:col-span-7 lg:max-h-[460px]">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0A1222] px-3.5 py-2.5">
                <h3 className="flex items-center gap-1.5 font-display text-xs font-bold text-white">
                  <Clock className="h-3.5 w-3.5 text-amber-300" />
                  {lang === 'id' ? 'Linimasa Kejadian Kronologis' : 'Chronological Match Events'}
                </h3>
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#070D1A] p-0.5 text-[11px]">
                  {(
                    [
                      { k: 'ALL', id: 'Semua', en: 'All' },
                      { k: 'GOAL', id: 'Gol', en: 'Goals' },
                      { k: 'TACTIC', id: 'Taktik AI', en: 'AI Shifts' },
                      { k: 'CARD', id: 'Kartu', en: 'Cards' },
                      { k: 'SUB', id: 'Sub', en: 'Subs' },
                    ] as const
                  ).map((flt) => (
                    <button
                      key={flt.k}
                      type="button"
                      onClick={() => setTimelineFilter(flt.k)}
                      className={`rounded px-2 py-0.5 font-semibold whitespace-nowrap ${
                        timelineFilter === flt.k
                          ? 'bg-[#152238] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'id' ? flt.id : flt.en}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-800/60 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                {timelineItems
                  .filter((ev) => (timelineFilter === 'ALL' ? true : ev.category === timelineFilter))
                  .map((ev) => {
                    const isSelected =
                      selectedEventId === ev.id ||
                      (!selectedEventId && timelineState.activeEvent?.id === ev.id);
                    const isFuture = ev.minute > scrubMinute;
                    const sideTag =
                      ev.side === 'home'
                        ? homeClub.shortName
                        : ev.side === 'away'
                        ? awayClub.shortName
                        : 'MATCH';
                    const typeColor =
                      ev.category === 'GOAL'
                        ? 'text-[#10B981]'
                        : ev.category === 'TACTIC'
                        ? 'text-amber-300'
                        : ev.category === 'CARD'
                        ? ev.rawType === 'RedCard'
                          ? 'text-red-400'
                          : 'text-yellow-300'
                        : ev.category === 'SUB'
                        ? 'text-[#38BDF8]'
                        : 'text-slate-400';

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          setIsPlayingTimeline(false);
                          setScrubMinute(Math.min(90, ev.minute));
                          setSelectedEventId(ev.id);
                        }}
                        className={`flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition-colors ${
                          isSelected
                            ? 'bg-[#152238]'
                            : isFuture
                            ? 'opacity-45 hover:bg-[#0A1222] hover:opacity-80'
                            : 'hover:bg-[#0A1222]'
                        }`}
                      >
                        <span className="mt-0.5 w-9 shrink-0 font-mono text-xs font-bold text-amber-300 tabular-nums">
                          {ev.minute}&apos;
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className={`font-semibold ${typeColor}`}>
                              {lang === 'id' ? ev.titleId : ev.titleEn}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              · {sideTag} · {ev.scoreAfterHome}–{ev.scoreAfterAway}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {lang === 'id' ? ev.detailId : ev.detailEn}
                          </p>
                          {ev.category === 'TACTIC' && ev.impactDelta && (
                            <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[10px] tabular-nums">
                              <span
                                className={
                                  ev.impactDelta.momentumDelta >= 0 ? 'text-[#10B981]' : 'text-red-400'
                                }
                              >
                                {lang === 'id' ? 'Δ Momentum 10m:' : '10m Momentum Δ'}{' '}
                                {ev.impactDelta.momentumDelta >= 0 ? '+' : ''}
                                {ev.impactDelta.momentumDelta}
                              </span>
                              <span className="text-[#38BDF8]">
                                {lang === 'id' ? 'xG Sesudah:' : 'Post xG'} +{ev.impactDelta.postXg.toFixed(2)}
                              </span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Right 5 Cols: Active Event & Tactical Shift Inspector + Optional Gemini Deep Notes */}
            <div className="flex flex-col gap-3 lg:col-span-5">
              {/* Active Event / Tactical Shift Inspector */}
              {(() => {
                const inspected =
                  (selectedEventId ? timelineItems.find((e) => e.id === selectedEventId) : null) ??
                  timelineState.activeEvent ??
                  timelineState.latestTacticalShift;

                return (
                  <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                      <h4 className="flex items-center gap-1.5 font-display text-xs font-bold text-white">
                        <Sliders className="h-3.5 w-3.5 text-amber-300" />
                        {lang === 'id' ? 'Inspektor Momen & Dampak Taktik' : 'Event & Tactical Impact Inspector'}
                      </h4>
                      {inspected && (
                        <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                          {inspected.minute}&apos;
                        </span>
                      )}
                    </div>

                    {inspected ? (
                      <div className="mt-2.5 space-y-2.5 text-xs">
                        <div>
                          <div className="font-display text-sm font-bold text-white">
                            {lang === 'id' ? inspected.titleId : inspected.titleEn}
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                            {lang === 'id' ? inspected.detailId : inspected.detailEn}
                          </p>
                        </div>

                        {inspected.tacticalShift && (
                          <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3 space-y-1.5 text-[11px]">
                            <div className="flex items-center justify-between font-mono text-[10px] text-amber-300">
                              <span>
                                {inspected.tacticalShift.source === 'AI_MANAGER'
                                  ? lang === 'id'
                                    ? 'MESIN TAKTIK AI'
                                    : 'AI TACTICAL ENGINE'
                                  : inspected.tacticalShift.source === 'USER_TACTICS'
                                  ? lang === 'id'
                                    ? 'INSTRUKSI MANAJER'
                                    : 'MANAGER TACTICS'
                                  : lang === 'id'
                                  ? 'ANALISIS FASE AI'
                                  : 'AI PHASE DETECTION'}
                              </span>
                              <span>
                                {inspected.tacticalShift.fromMentality ?? 'Balanced'} →{' '}
                                {inspected.tacticalShift.toMentality ?? 'Balanced'}
                              </span>
                            </div>
                            <div className="font-semibold text-slate-200">
                              {lang === 'id'
                                ? inspected.tacticalShift.triggerId
                                : inspected.tacticalShift.triggerEn}
                            </div>
                            <div className="text-slate-400">
                              {lang === 'id'
                                ? inspected.tacticalShift.rationaleId
                                : inspected.tacticalShift.rationaleEn}
                            </div>
                          </div>
                        )}

                        {inspected.impactDelta && (
                          <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                            <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2 text-center">
                              <div className="text-[10px] text-slate-500">
                                {lang === 'id' ? 'Δ Momentum' : 'Momentum Δ'}
                              </div>
                              <div
                                className={`mt-0.5 inline-flex items-center gap-0.5 font-bold ${
                                  inspected.impactDelta.momentumDelta >= 0 ? 'text-[#10B981]' : 'text-red-400'
                                }`}
                              >
                                {inspected.impactDelta.momentumDelta >= 0 ? (
                                  <TrendingUp className="h-3 w-3" />
                                ) : (
                                  <TrendingDown className="h-3 w-3" />
                                )}
                                {inspected.impactDelta.momentumDelta >= 0 ? '+' : ''}
                                {inspected.impactDelta.momentumDelta}
                              </div>
                            </div>
                            <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2 text-center">
                              <div className="text-[10px] text-slate-500">
                                {lang === 'id' ? 'xG Diciptakan' : 'xG Created'}
                              </div>
                              <div className="mt-0.5 font-bold text-[#38BDF8]">
                                {inspected.impactDelta.postXg.toFixed(2)}
                              </div>
                            </div>
                            <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2 text-center">
                              <div className="text-[10px] text-slate-500">
                                {lang === 'id' ? 'xG Kebobolan' : 'Opp xG'}
                              </div>
                              <div className="mt-0.5 font-bold text-slate-200">
                                {inspected.impactDelta.postOpponentXg.toFixed(2)}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">
                        {lang === 'id'
                          ? 'Geser slider atau klik kejadian pada linimasa untuk membaca analisis taktis.'
                          : 'Drag the scrubber or click any event in the timeline to inspect tactical impact.'}
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Optional On-Demand Gemini Deep Turning-Point Notes */}
              <div className="flex flex-1 flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div>
                    <h4 className="flex items-center gap-1.5 font-display text-xs font-bold text-white">
                      <Sparkles className="h-3.5 w-3.5 text-[#10B981]" />
                      {lang === 'id' ? 'Bedah Titik Balik Mendalam (Gemini AI)' : 'Deep Turning-Point Notes (Gemini AI)'}
                    </h4>
                    <p className="text-[10px] text-slate-400">
                      {lang === 'id'
                        ? 'Opsional: minta analisis taktik lanjutan & ide counter dari asisten AI.'
                        : 'Optional: request deeper turning-point commentary & counter-tactical ideas.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loadingTimelineAI}
                    onClick={generateAITimelineNotes}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#152238] px-2.5 py-1.5 text-[11px] font-semibold text-[#10B981] transition-colors hover:bg-[#1E314F] disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingTimelineAI ? 'animate-spin' : ''}`} />
                    {match.aiTimelineNotes && match.aiTimelineNotes.length > 0
                      ? lang === 'id'
                        ? 'Perbarui'
                        : 'Refresh'
                      : lang === 'id'
                      ? 'Analisis AI'
                      : 'Generate AI'}
                  </button>
                </div>

                {timelineAiError && (
                  <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{timelineAiError}</span>
                  </div>
                )}

                {loadingTimelineAI && (
                  <div className="mt-3 space-y-2">
                    <ShimmerBlock className="h-14 w-full rounded-lg" />
                    <ShimmerBlock className="h-14 w-full rounded-lg" />
                  </div>
                )}

                {!loadingTimelineAI && match.aiTimelineNotes && match.aiTimelineNotes.length > 0 && (
                  <div className="mt-2.5 space-y-2 lg:max-h-[240px] lg:overflow-y-auto lg:pr-0.5">
                    {match.aiTimelineNotes.map((note, idx) => (
                      <button
                        key={`${note.minute}_${idx}`}
                        type="button"
                        onClick={() => {
                          setIsPlayingTimeline(false);
                          setScrubMinute(Math.max(0, Math.min(90, note.minute)));
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 text-left transition-colors hover:border-slate-700"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-display font-bold text-white">{note.title}</span>
                          <span className="shrink-0 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                            {note.minute}&apos;
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-300">{note.tacticalEffect}</p>
                        <div className="mt-1.5 flex items-start gap-1.5 border-t border-slate-800/80 pt-1.5 text-[11px] text-[#10B981]">
                          <ArrowRightLeft className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{note.counterIdea}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {!loadingTimelineAI && (!match.aiTimelineNotes || match.aiTimelineNotes.length === 0) && !timelineAiError && (
                  <div className="mt-3 rounded-lg border border-slate-800 bg-[#0A1222] p-3 text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Catatan pergeseran taktik mesin AI sudah aktif secara instan di sisi kiri. Klik "Analisis AI" jika ingin ringkasan titik balik mendalam & saran kontra-taktik berbasis Gemini.'
                      : 'Instant AI engine tactical shift annotations are already live on the left. Click "Generate AI" for optional Gemini turning-point breakdowns and counter-tactic ideas.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: FM27 KEY FINDINGS + MOMENTUM + PASS BREAKDOWN + PLAYER HEAT MAP (Slides 05 & 06) */}
      {subTab === 'KEY_FINDINGS' && (
        <div className="grid grid-cols-1 gap-2.5 sm:gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:overflow-y-auto">
          {/* Left 5 Cols: 5 Clickable Key Findings Cards */}
          <div className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Temuan Utama (Key Findings)' : 'Key Findings'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {lang === 'id'
                    ? 'Pilih kartu untuk melihat visualisasi Data Hub Pro secara mendalam.'
                    : 'Select a finding card to inspect its interactive Data Hub Pro breakdown.'}
                </p>
              </div>
              <span className="rounded border border-[#10B981]/35 bg-[#10B981]/12 px-2 py-0.5 font-mono text-[10px] font-bold text-[#10B981]">
                DATA HUB
              </span>
            </div>

            <div className="space-y-2">
              {keyFindings.map((kf) => {
                const active = activeFindingKind === kf.kind;
                const Icon =
                  kf.kind === 'MATCH_MOMENTUM'
                    ? Activity
                    : kf.kind === 'PASS_MAP_COMPARISON' || kf.kind === 'PASS_MAP'
                    ? Share2
                    : kf.kind === 'XG_MATCH_STORY'
                    ? Target
                    : Flame;
                return (
                  <button
                    key={kf.id}
                    type="button"
                    onClick={() => {
                      setActiveFindingKind(kf.kind);
                      if (kf.highlightPlayerId) setHeatPlayerId(kf.highlightPlayerId);
                    }}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#38BDF8]/60 bg-[#152238] text-white'
                        : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700 hover:bg-[#152238]/40'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        active
                          ? 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]'
                          : 'border-slate-800 bg-[#0E172A] text-slate-400'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-xs font-bold text-white">
                        {lang === 'id' ? kf.titleId : kf.titleEn}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                        {lang === 'id' ? kf.summaryId : kf.summaryEn}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 7 Cols: Interactive Visual Spotlight */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-7">
            {activeFindingKind === 'MATCH_MOMENTUM' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? 'Match Momentum (Interval 5 Menit)' : 'Match Momentum (5-Minute Phases)'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {lang === 'id'
                        ? 'Gelombang dominasi wilayah dan tekanan penguasaan bola kedua tim.'
                        : 'Territorial and possession pressure swings across every 5-minute phase.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span className="text-[#10B981]">■ {homeClub.shortName}</span>
                    <span className="text-[#38BDF8]">■ {awayClub.shortName}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#070D1A] p-4">
                  <div className="grid h-48 grid-cols-[repeat(18,minmax(0,1fr))] items-center gap-1">
                    {momentumBins.map((bin) => {
                      const diff = bin.homePressure - bin.awayPressure;
                      const isHomeDom = diff >= 0;
                      const mag = Math.min(100, Math.max(12, Math.abs(diff) * 2.2));
                      return (
                        <div
                          key={bin.minute}
                          title={`${bin.minute}' · ${homeClub.shortName} ${bin.homePressure} vs ${awayClub.shortName} ${bin.awayPressure}`}
                          className="flex h-full flex-col items-center justify-center"
                        >
                          <div className="flex h-1/2 w-full items-end justify-center border-b border-slate-700/80 pb-0.5">
                            {isHomeDom && (
                              <div
                                className="w-full rounded-t bg-[#10B981]/85 transition-all"
                                style={{ height: `${mag}%` }}
                              />
                            )}
                          </div>
                          <div className="flex h-1/2 w-full items-start justify-center pt-0.5">
                            {!isHomeDom && (
                              <div
                                className="w-full rounded-b bg-[#38BDF8]/85 transition-all"
                                style={{ height: `${mag}%` }}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex justify-between font-mono text-[10px] text-slate-500">
                    <span>0&apos;</span>
                    <span>15&apos;</span>
                    <span>30&apos;</span>
                    <span>HT</span>
                    <span>60&apos;</span>
                    <span>75&apos;</span>
                    <span>90&apos;</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2.5">
                    <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Penguasaan' : 'Possession'}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                      {match.homeStats.possession}% – {match.awayStats.possession}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2.5">
                    <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Aksi Bertahan (+Foul)' : 'Def. Actions (+Fouls)'}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                      {homeDefWithFouls} – {awayDefWithFouls}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2.5">
                    <div className="text-[10px] text-slate-400">PPDA</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-[#10B981] tabular-nums">
                      {match.homeStats.ppda} – {match.awayStats.ppda}
                    </div>
                  </div>
                </div>
              </>
            )}

            {(activeFindingKind === 'PASS_MAP_COMPARISON' || activeFindingKind === 'PASS_MAP') && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id'
                        ? 'Distribusi Operan: Pendek, Menengah & Panjang'
                        : 'Pass Map Breakdown: Short, Medium & Long'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {lang === 'id'
                        ? 'Total operan selesai dan akurasi berdasarkan jarak distribusi.'
                        : 'Total completed passes and completion accuracy split by pass range.'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {renderPassBreakdownBars(homeClub.name, match.homeStats, '#10B981')}
                  {renderPassBreakdownBars(awayClub.name, match.awayStats, '#38BDF8')}
                </div>
              </>
            )}

            {activeFindingKind === 'XG_MATCH_STORY' && (
              <>
                <div>
                  <h3 className="font-display text-sm font-bold text-white">xG Match Story</h3>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Perbandingan kualitas peluang (xG) sepanjang 90 menit pertandingan.'
                      : 'Cumulative chance creation quality (xG) across 90 minutes.'}
                  </p>
                </div>
                {renderXgChart()}
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2.5">
                    <div className="text-[10px] text-slate-400">xG</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-[#10B981] tabular-nums">
                      {match.homeStats.xG.toFixed(2)} – {match.awayStats.xG.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2.5">
                    <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Tembakan Tepat' : 'On Target'}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                      {match.homeStats.shotsOnTarget} – {match.awayStats.shotsOnTarget}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-2.5">
                    <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Peluang Emas' : 'Big Chances'}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                      {match.homeStats.bigChances} – {match.awayStats.bigChances}
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeFindingKind === 'PLAYER_HEATMAP' && (
              <PlayerHeatmapPanel
                match={match}
                homeClub={homeClub}
                awayClub={awayClub}
                lang={lang}
                initialPlayerId={selectedHeatPlayer?.playerId ?? ''}
                compact
                getPlayerShirtNumber={(pid) => career.players[pid]?.shirtNumber}
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SHOT MAP & xG TIMELINE */}
      {subTab === 'SHOTS' && (
        <div className="grid grid-cols-1 gap-2.5 sm:gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:overflow-y-auto">
          <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4 lg:col-span-7">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">
                {lang === 'id' ? 'Peta Tembakan Interaktif (Shot Map)' : 'Interactive Shot Map'}
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#10B981]" /> {homeClub.shortName}
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#38BDF8]" /> {awayClub.shortName}
                </span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-[#0D3828]">
              <svg viewBox="0 0 105 68" className="w-full">
                <rect x="0" y="0" width="105" height="68" fill="#0F4230" />
                <rect x="2" y="2" width="101" height="64" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.4" />
                <line x1="52.5" y1="2" x2="52.5" y2="66" stroke="rgba(255,255,255,0.45)" strokeWidth="0.4" />
                <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.4" />
                <rect x="2" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.4" />
                <rect x="86.5" y="13.84" width="16.5" height="40.32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.4" />

                {match.shots.map((shot) => {
                  const isHome = shot.clubId === match.homeClubId;
                  const r = Math.max(1.2, Math.min(3.5, 1.1 + shot.xG * 4.2));
                  const fill = isHome ? '#10B981' : '#38BDF8';
                  const isGoal = shot.outcome === 'Goal';
                  return (
                    <g
                      key={shot.id}
                      onMouseEnter={() => setHoveredShot(shot)}
                      onMouseLeave={() => setHoveredShot(null)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={shot.x}
                        cy={shot.y}
                        r={r}
                        fill={fill}
                        fillOpacity={isGoal ? 0.95 : 0.45}
                        stroke={isGoal ? '#FFFFFF' : fill}
                        strokeWidth={isGoal ? 0.7 : 0.4}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="mt-2.5 flex min-h-[28px] items-center justify-between rounded-lg bg-[#070D1A] px-3 py-1.5 text-xs">
              {hoveredShot ? (
                <>
                  <span className="font-semibold text-white">
                    {hoveredShot.minute}&apos; · {hoveredShot.playerName}
                  </span>
                  <span className="font-mono text-[#10B981] tabular-nums">
                    xG {hoveredShot.xG.toFixed(2)} · {hoveredShot.outcome}
                  </span>
                </>
              ) : (
                <span className="text-[11px] text-slate-500">
                  {lang === 'id'
                    ? 'Arahkan kursor ke titik tembakan untuk detail pemain & xG.'
                    : 'Hover any shot circle to inspect player & xG.'}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-5">
            {renderXgChart()}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3">
                <div className="text-[11px] text-slate-400">{homeClub.shortName} · xG / Shots</div>
                <div className="mt-1 font-mono text-base font-bold text-[#10B981] tabular-nums">
                  {match.homeStats.xG.toFixed(2)} · {match.homeStats.shots} ({match.homeStats.shotsOnTarget} SOT)
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3">
                <div className="text-[11px] text-slate-400">{awayClub.shortName} · xG / Shots</div>
                <div className="mt-1 font-mono text-base font-bold text-[#38BDF8] tabular-nums">
                  {match.awayStats.xG.toFixed(2)} · {match.awayStats.shots} ({match.awayStats.shotsOnTarget} SOT)
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PASS NETWORK, TOTAL COMPLETED PASSES & OUT-OF-POSSESSION DEFENSIVE ACTIONS (+FOULS) */}
      {subTab === 'NETWORK' && (
        <div className="grid grid-cols-1 gap-2.5 sm:gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:overflow-y-auto">
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">
                {lang === 'id'
                  ? `Jaringan Umpan (${homeClub.shortName} vs ${awayClub.shortName})`
                  : `Passing Network (${homeClub.shortName} vs ${awayClub.shortName})`}
              </h3>
              <span className="font-mono text-xs text-[#10B981] tabular-nums">
                {match.homeStats.passesCompleted} ({homePassPct}%) vs {match.awayStats.passesCompleted} ({awayPassPct}%)
              </span>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D3828]">
              <svg viewBox="0 0 100 65" className="w-full">
                <rect x="0" y="0" width="100" height="65" fill="#0F4230" />
                <rect x="2" y="2" width="96" height="61" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.4" />
                <line x1="50" y1="2" x2="50" y2="63" stroke="rgba(255,255,255,0.35)" strokeWidth="0.4" />
                {match.homePassLinks.map((lk, i) => (
                  <g key={`h_${i}`}>
                    <line
                      x1={lk.fromX}
                      y1={(lk.fromY / 100) * 65}
                      x2={lk.toX}
                      y2={(lk.toY / 100) * 65}
                      stroke="#10B981"
                      strokeOpacity="0.65"
                      strokeWidth={Math.min(2.6, 0.4 + lk.count * 0.25)}
                    />
                    <circle cx={lk.fromX} cy={(lk.fromY / 100) * 65} r="2.2" fill="#10B981" stroke="#fff" strokeWidth="0.35" />
                    <circle cx={lk.toX} cy={(lk.toY / 100) * 65} r="2.2" fill="#10B981" stroke="#fff" strokeWidth="0.35" />
                  </g>
                ))}
              </svg>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {renderPassBreakdownBars(homeClub.shortName, match.homeStats, '#10B981')}
              {renderPassBreakdownBars(awayClub.shortName, match.awayStats, '#38BDF8')}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-5">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#38BDF8]" />
              <h3 className="font-display text-sm font-bold text-white">
                {lang === 'id'
                  ? 'Aksi Bertahan Tanpa Bola (Termasuk Pelanggaran)'
                  : 'Out-of-Possession Defensive Actions (Incl. Fouls)'}
              </h3>
            </div>

            <div className="divide-y divide-slate-800/70 rounded-xl border border-slate-800 bg-[#070D1A] px-3.5 text-xs">
              {[
                {
                  label: lang === 'id' ? 'Total Aksi Bertahan (+Fouls)' : 'Total Out-of-Poss. Actions (+Fouls)',
                  h: homeDefWithFouls,
                  a: awayDefWithFouls,
                  highlight: true,
                },
                {
                  label: lang === 'id' ? 'Tekel Sukses' : 'Tackles Won',
                  h: match.homeStats.tacklesWon,
                  a: match.awayStats.tacklesWon,
                },
                {
                  label: lang === 'id' ? 'Intersepsi' : 'Interceptions',
                  h: match.homeStats.interceptions,
                  a: match.awayStats.interceptions,
                },
                {
                  label: lang === 'id' ? 'Sapuan / Blok (Clearances)' : 'Clearances / Blocks',
                  h: match.homeStats.clearances ?? 0,
                  a: match.awayStats.clearances ?? 0,
                },
                {
                  label: lang === 'id' ? 'Pelanggaran Taktis (Fouls)' : 'Fouls Committed',
                  h: match.homeStats.fouls,
                  a: match.awayStats.fouls,
                },
                {
                  label: lang === 'id' ? 'Total Operan Selesai' : 'Total Completed Passes',
                  h: `${match.homeStats.passesCompleted} (${homePassPct}%)`,
                  a: `${match.awayStats.passesCompleted} (${awayPassPct}%)`,
                },
                {
                  label: lang === 'id' ? 'Operan Progresif' : 'Progressive Passes',
                  h: match.homeStats.progressivePasses,
                  a: match.awayStats.progressivePasses,
                },
                {
                  label: 'PPDA',
                  h: match.homeStats.ppda,
                  a: match.awayStats.ppda,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className={`flex items-center justify-between py-2.5 ${
                    row.highlight ? 'font-bold text-white' : 'text-slate-300'
                  }`}
                >
                  <span className="font-mono text-[#10B981] tabular-nums">{row.h}</span>
                  <span className="px-2 text-center text-[11px] text-slate-400">{row.label}</span>
                  <span className="font-mono text-[#38BDF8] tabular-nums">{row.a}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3B: DEDICATED PLAYER HEATMAP & AVERAGE POSITIONS (ACTUAL MATCH TELEMETRY) */}
      {subTab === 'HEATMAP' && (
        <PlayerHeatmapPanel
          match={match}
          homeClub={homeClub}
          awayClub={awayClub}
          lang={lang}
          initialPlayerId={heatPlayerId}
          getPlayerShirtNumber={(pid) => career.players[pid]?.shirtNumber}
        />
      )}

      {/* TAB 4: FM27 GRANULAR PER-90 TABLE + AI TACTICAL DEBRIEF (Slide 06) */}
      {subTab === 'PER90' && (
        <div className="grid grid-cols-1 gap-2.5 sm:gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:overflow-y-auto">
          {/* Left 8 Cols: Granular Per-90 Table */}
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 py-2.5 sm:px-4 sm:py-3">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Metrik Granular Per-90 Menit (FM27)' : 'Granular Per-90 Precision Metrics (FM27)'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  xG/90 · xA/90 · NPxG/90 · Dribbles/90 · Chances/90 · SOT/90 · OP Key Passes/90 · Key Tackles/90
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-[#070D1A] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPer90ClubFilter('USER')}
                  className={`rounded px-2.5 py-1 font-semibold ${
                    per90ClubFilter === 'USER' ? 'bg-[#152238] text-[#10B981]' : 'text-slate-400'
                  }`}
                >
                  {lang === 'id' ? 'Tim Saya' : 'My Club'}
                </button>
                <button
                  type="button"
                  onClick={() => setPer90ClubFilter('ALL')}
                  className={`rounded px-2.5 py-1 font-semibold ${
                    per90ClubFilter === 'ALL' ? 'bg-[#152238] text-[#38BDF8]' : 'text-slate-400'
                  }`}
                >
                  {lang === 'id' ? 'Semua Pemain' : 'All Players'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto overscroll-x-contain lg:min-h-0 lg:flex-1 lg:overflow-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="sticky top-0 z-20 border-b border-slate-800 bg-[#0A1222] font-mono text-[10px] text-slate-400">
                  <tr>
                    <th className="sticky left-0 z-30 min-w-[140px] max-w-[175px] border-r border-slate-800/80 bg-[#0A1222] px-2.5 py-2.5 shadow-[4px_0_12px_-6px_rgba(0,0,0,0.65)] sm:max-w-[220px] sm:px-3">{lang === 'id' ? 'Pemain' : 'Player'}</th>
                    <th className="px-2 py-2.5">Pos</th>
                    {(
                      [
                        ['rating', 'Rat'],
                        ['xg90', 'xG/90'],
                        ['xa90', 'xA/90'],
                        ['npxg90', 'NPxG/90'],
                        ['drib90', 'Drib/90'],
                        ['chances90', 'Chnc/90'],
                        ['sot90', 'SOT/90'],
                        ['opkp90', 'OPKP/90'],
                        ['ktack90', 'KTck/90'],
                        ['passesCompleted', 'Pass'],
                      ] as Array<[Per90SortKey, string]>
                    ).map(([k, lbl]) => (
                      <th
                        key={k}
                        onClick={() => setPer90Sort(k)}
                        className={`cursor-pointer px-2 py-2.5 text-right hover:text-white ${
                          per90Sort === k ? 'text-[#10B981]' : ''
                        }`}
                      >
                        <span className="inline-flex items-center gap-0.5">
                          {lbl}
                          {per90Sort === k && <ArrowUpDown className="h-2.5 w-2.5" />}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {per90Rows.map((row) => (
                    <tr key={row.playerId} className="group hover:bg-[#152238]/60">
                      <td className="sticky left-0 z-10 min-w-[140px] max-w-[175px] border-r border-slate-800/75 bg-[#0E172A] px-2.5 py-2 font-semibold text-white shadow-[4px_0_12px_-6px_rgba(0,0,0,0.65)] transition-colors group-hover:bg-[#152238] sm:max-w-[220px] sm:px-3">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate">{row.name}</span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-500">{row.minutesPlayed}&apos;</span>
                        </div>
                      </td>
                      <td className="px-2 py-2 font-mono text-[#38BDF8]">{row.position}</td>
                      <td className="px-2 py-2 text-right font-mono font-bold text-[#10B981] tabular-nums">
                        {row.rating.toFixed(1)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{row.xg90.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{row.xa90.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{row.npxg90.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{row.drib90.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{row.chances90.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{row.sot90.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{row.opkp90.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-200">{row.ktack90.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono tabular-nums text-slate-300">
                        {row.passesCompleted}/{row.passesAttempted}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right 4 Cols: AI Tactical Match Debrief */}
          <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-amber-300" />
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Bedah Taktik AI' : 'AI Tactical Debrief'}
                </h3>
              </div>
              <button
                type="button"
                onClick={generateAIReview}
                disabled={loadingAI}
                className="flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${loadingAI ? 'animate-spin' : ''}`} />
                {match.aiReview
                  ? lang === 'id'
                    ? 'Perbarui'
                    : 'Refresh'
                  : lang === 'id'
                  ? 'Analisis AI'
                  : 'Run AI'}
              </button>
            </div>

            {aiError && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{aiError}</span>
              </div>
            )}

            {loadingAI ? (
              <div className="mt-3 space-y-3" aria-busy="true">
                <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3 space-y-2">
                  <ShimmerBlock className="h-4 w-3/4 rounded" />
                  <ShimmerBlock className="h-3 w-full rounded" />
                  <ShimmerBlock className="h-3 w-5/6 rounded" />
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3 space-y-2">
                  <ShimmerBlock className="h-3.5 w-1/3 rounded" />
                  <ShimmerBlock className="h-3 w-full rounded" />
                  <ShimmerBlock className="h-3 w-4/5 rounded" />
                </div>
              </div>
            ) : match.aiReview ? (
              <div className="mt-3 space-y-3 text-xs">
                <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3">
                  <div className="font-display font-bold text-[#10B981]">{match.aiReview.headline}</div>
                  <p className="mt-1.5 leading-relaxed text-slate-300">{match.aiReview.tacticalSummary}</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3">
                  <div className="font-semibold text-[#10B981]">
                    {lang === 'id' ? 'Yang Berjalan Baik' : 'What Worked'}
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-300">
                    {match.aiReview.whatWorked.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                  {match.aiReview.areasToFix.length > 0 && (
                    <>
                      <div className="mt-2.5 font-semibold text-amber-300">
                        {lang === 'id' ? 'Evaluasi & Perbaikan' : 'Areas to Fix'}
                      </div>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-400">
                        {match.aiReview.areasToFix.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
                <div className="rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/8 p-3">
                  <div className="font-semibold text-[#38BDF8]">
                    {lang === 'id' ? 'Rekomendasi Laga Berikutnya' : 'Next Match Advice'}
                  </div>
                  <p className="mt-1 text-slate-200">{match.aiReview.nextMatchAdvice}</p>
                </div>
              </div>
            ) : (
              <div className="mt-6 text-center text-xs text-slate-400">
                {lang === 'id'
                  ? 'Klik "Analisis AI" untuk mendapatkan ulasan taktik pasca-pertandingan berdasarkan metrik xG, PPDA, dan performa pemain.'
                  : 'Click "Run AI" to generate a post-match tactical breakdown from your xG, PPDA, and player ratings.'}
              </div>
            )}
          </div>
        </div>
      )}
      </SubTabPanel>
    </div>
  );
};
