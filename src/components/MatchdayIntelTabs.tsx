import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  HeartPulse,
  MessageSquare,
  Shield,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { Club, Language, MatchEvent, Player } from '../types/game';
import type { LiveMatchSnapshot } from '../engine/match2DEngine';
import type { CoachOpinion } from '../engine/matchdayCoachEngine';

export type MatchdayIntelTab = 'STATS' | 'PLAYERS' | 'COACH' | 'COMMENTARY';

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
  /** Optional slots rendered above commentary (e.g., Full-Time MOTM & Continue buttons) */
  ftSummarySlot?: React.ReactNode;
}

function getRatingTone(rating: number): string {
  if (rating >= 7.5) return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35';
  if (rating >= 6.8) return 'text-sky-300 bg-sky-500/15 border-sky-500/35';
  if (rating >= 6.2) return 'text-amber-300 bg-amber-500/15 border-amber-500/35';
  return 'text-rose-300 bg-rose-500/15 border-rose-500/35';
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
  ftSummarySlot,
}) => {
  const [playerSideFilter, setPlayerSideFilter] = useState<'USER' | 'OPP'>('USER');
  const [playerSort, setPlayerSort] = useState<'RATING' | 'STAMINA' | 'GOALS'>('RATING');
  const [expandedOpinionId, setExpandedOpinionId] = useState<string | null>(null);
  const [expandedStats, setExpandedStats] = useState(false);

  const activeOpinions = useMemo(
    () => coachOpinions.filter((op) => !dismissedOpinionIds.has(op.id)),
    [coachOpinions, dismissedOpinionIds],
  );

  const hStats = snapshot.homeStats;
  const aStats = snapshot.awayStats;

  const hPassPct = hStats.passesAttempted > 0 ? Math.round((hStats.passesCompleted / hStats.passesAttempted) * 100) : 0;
  const aPassPct = aStats.passesAttempted > 0 ? Math.round((aStats.passesCompleted / aStats.passesAttempted) * 100) : 0;
  const hOffTarget = Math.max(0, hStats.shots - hStats.shotsOnTarget);
  const aOffTarget = Math.max(0, aStats.shots - aStats.shotsOnTarget);

  const homeDangerous = (snapshot.momentumBins ?? []).filter((b) => b.homePressure > b.awayPressure + 5).length;
  const awayDangerous = (snapshot.momentumBins ?? []).filter((b) => b.awayPressure > b.homePressure + 5).length;

  const primaryStatRows: Array<{
    label: string;
    h: number;
    a: number;
    hText?: string;
    aText?: string;
  }> = [
    { label: lang === 'id' ? 'Penguasaan Bola' : 'Possession', h: hStats.possession, a: aStats.possession, hText: `${hStats.possession}%`, aText: `${aStats.possession}%` },
    { label: lang === 'id' ? 'Total Tembakan' : 'Total Shots', h: hStats.shots, a: aStats.shots },
    { label: lang === 'id' ? 'Tembakan Tepat' : 'Shots on Target', h: hStats.shotsOnTarget, a: aStats.shotsOnTarget },
    { label: lang === 'id' ? 'Melenceng / Diblok' : 'Off Target / Blocked', h: hOffTarget, a: aOffTarget },
    { label: 'xG', h: hStats.xG, a: aStats.xG, hText: hStats.xG.toFixed(2), aText: aStats.xG.toFixed(2) },
    { label: lang === 'id' ? 'Akurasi Operan' : 'Pass Accuracy', h: hPassPct, a: aPassPct, hText: `${hPassPct}%`, aText: `${aPassPct}%` },
    { label: lang === 'id' ? 'Serangan Berbahaya' : 'Dangerous Attacks', h: homeDangerous, a: awayDangerous },
  ];

  const homeYellow = snapshot.players
    .filter((p) => p.side === 'home')
    .reduce((s, p) => s + (p.yellowCardsCount ?? 0), 0);
  const awayYellow = snapshot.players
    .filter((p) => p.side === 'away')
    .reduce((s, p) => s + (p.yellowCardsCount ?? 0), 0);
  const homeRed = snapshot.players.filter((p) => p.side === 'home' && p.redCard).length;
  const awayRed = snapshot.players.filter((p) => p.side === 'away' && p.redCard).length;

  const extendedStatRows: Array<{
    label: string;
    h: number;
    a: number;
    hText?: string;
    aText?: string;
  }> = [
    { label: lang === 'id' ? 'Total Operan' : 'Total Passes', h: hStats.passesCompleted, a: aStats.passesCompleted, hText: `${hStats.passesCompleted}/${hStats.passesAttempted}`, aText: `${aStats.passesCompleted}/${aStats.passesAttempted}` },
    { label: lang === 'id' ? 'Sepak Pojok' : 'Corners', h: hStats.corners, a: aStats.corners },
    { label: lang === 'id' ? 'Pelanggaran' : 'Fouls', h: hStats.fouls, a: aStats.fouls },
    { label: lang === 'id' ? 'Kartu Kuning' : 'Yellow Cards', h: homeYellow, a: awayYellow },
    { label: lang === 'id' ? 'Kartu Merah' : 'Red Cards', h: homeRed, a: awayRed },
    ...(hStats.offsides !== undefined || aStats.offsides !== undefined
      ? [{ label: 'Offside', h: hStats.offsides ?? 0, a: aStats.offsides ?? 0 }]
      : []),
    { label: lang === 'id' ? 'Tekel Sukses' : 'Tackles Won', h: hStats.tacklesWon, a: aStats.tacklesWon },
    { label: lang === 'id' ? 'Intersepsi' : 'Interceptions', h: hStats.interceptions, a: aStats.interceptions },
    ...(hStats.clearances !== undefined || aStats.clearances !== undefined
      ? [{ label: lang === 'id' ? 'Sapuan' : 'Clearances', h: hStats.clearances ?? 0, a: aStats.clearances ?? 0 }]
      : []),
    { label: lang === 'id' ? 'Operan Progresif' : 'Progressive Passes', h: hStats.progressivePasses, a: aStats.progressivePasses },
    { label: lang === 'id' ? 'Peluang Emas' : 'Big Chances', h: hStats.bigChances, a: aStats.bigChances },
    { label: 'PPDA', h: hStats.ppda, a: aStats.ppda, hText: hStats.ppda.toFixed(1), aText: aStats.ppda.toFixed(1) },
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

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0B1426]">
      {/* Tab Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 bg-[#081020] p-1.5 no-scrollbar">
        <button
          type="button"
          onClick={() => onTabChange('STATS')}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
            activeTab === 'STATS' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:bg-[#13223D] hover:text-slate-200'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          <span>{lang === 'id' ? 'Statistik' : 'Stats'}</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('PLAYERS')}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
            activeTab === 'PLAYERS' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:bg-[#13223D] hover:text-slate-200'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>{lang === 'id' ? 'Pemain' : 'Players'}</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('COACH')}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
            activeTab === 'COACH' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:bg-[#13223D] hover:text-slate-200'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          <span>{lang === 'id' ? 'Staf Pelatih' : 'Coaching Staff'}</span>
          {activeOpinions.length > 0 && (
            <span className="rounded-full bg-amber-400 px-1.5 py-[1px] font-mono text-[9.5px] font-black text-slate-950">
              {activeOpinions.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => onTabChange('COMMENTARY')}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
            activeTab === 'COMMENTARY' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:bg-[#13223D] hover:text-slate-200'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>{lang === 'id' ? 'Komentar' : 'Feed'}</span>
        </button>
      </div>

      {/* Full-Time summary if present */}
      {ftSummarySlot}

      {/* Panel Body */}
      <div className="max-h-[420px] min-h-[260px] overflow-y-auto p-3 lg:max-h-[460px]">
        {/* ================= TAB 1: LIVE MATCH STATISTICS ================= */}
        {activeTab === 'STATS' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1.5 text-emerald-300">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: homeClub.primaryColor }} />
                {homeClub.shortName}
              </span>
              <span>
                {snapshot.phase === 'FULL_TIME'
                  ? lang === 'id' ? 'Statistik Akhir' : 'Final Stats'
                  : lang === 'id' ? 'Statistik Langsung' : 'Live Metrics'}
              </span>
              <span className="flex items-center gap-1.5 text-sky-300">
                {awayClub.shortName}
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: awayClub.primaryColor }} />
              </span>
            </div>

            <div className="space-y-2">
              {primaryStatRows.map((row) => {
                const total = Math.max(0.01, row.h + row.a);
                const hPct = row.h === 0 && row.a === 0 ? 50 : Math.round((row.h / total) * 100);
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-white tabular-nums">{row.hText ?? row.h}</span>
                      <span className="text-[11px] text-slate-300">{row.label}</span>
                      <span className="font-mono font-bold text-white tabular-nums">{row.aText ?? row.a}</span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full transition-all duration-300"
                        style={{ width: `${hPct}%`, backgroundColor: homeClub.primaryColor || '#10B981' }}
                      />
                      <div
                        className="h-full flex-1 transition-all duration-300"
                        style={{ backgroundColor: awayClub.primaryColor || '#38BDF8' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Expandable Extended Metrics */}
            <button
              type="button"
              onClick={() => setExpandedStats((v) => !v)}
              className="flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-[#070D1A] text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
            >
              {expandedStats ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>
                {expandedStats
                  ? lang === 'id'
                    ? 'Sembunyikan Detail Statistik'
                    : 'Hide Extended Stats'
                  : lang === 'id'
                  ? 'Lihat Statistik Lengkap'
                  : 'Show Extended Stats'}
              </span>
            </button>

            {expandedStats && (
              <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#070D1A] px-3 text-xs">
                {extendedStatRows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between py-2">
                    <span className="font-mono font-bold text-emerald-300 tabular-nums">{row.hText ?? row.h}</span>
                    <span className="px-2 text-center text-[11px] text-slate-400">{row.label}</span>
                    <span className="font-mono font-bold text-sky-300 tabular-nums">{row.aText ?? row.a}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: PLAYER PERFORMANCE MONITORING ================= */}
        {activeTab === 'PLAYERS' && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-700/80 bg-[#070D1A] p-0.5">
                <button
                  type="button"
                  onClick={() => setPlayerSideFilter('USER')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    playerSideFilter === 'USER' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang === 'id' ? 'Tim Anda' : 'Your Team'}
                </button>
                <button
                  type="button"
                  onClick={() => setPlayerSideFilter('OPP')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    playerSideFilter === 'OPP' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lang === 'id' ? 'Lawan' : 'Opponent'}
                </button>
              </div>
              <select
                value={playerSort}
                onChange={(e) => setPlayerSort(e.target.value as 'RATING' | 'STAMINA' | 'GOALS')}
                className="h-7 rounded-lg border border-slate-700 bg-[#070D1A] px-2 text-[11px] text-slate-200"
              >
                <option value="RATING">{lang === 'id' ? 'Urut: Rating' : 'Sort: Rating'}</option>
                <option value="STAMINA">{lang === 'id' ? 'Urut: Stamina Terendah' : 'Sort: Lowest Stamina'}</option>
                <option value="GOALS">{lang === 'id' ? 'Urut: Gol' : 'Sort: Goals'}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              {monitoredPlayers.map((sp) => {
                const passAcc =
                  sp.passesAttempted > 0 ? Math.round((sp.passesCompleted / sp.passesAttempted) * 100) : 0;
                const isTired = sp.stamina < 65;
                const isLowRating = sp.rating < 6.2 && snapshot.minute >= 15;
                const isStar = sp.rating >= 7.6;
                const isInjured = sp.injurySeverity !== 'NONE';
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      const pl = allPlayers[sp.id];
                      if (pl) onInspectPlayer(pl);
                    }}
                    className="flex w-full flex-col gap-1.5 rounded-lg border border-slate-800/80 bg-[#070D1A] p-2.5 text-left transition-colors hover:border-[#38BDF8]/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 font-mono text-[10px] font-bold text-slate-200 tabular-nums">
                          {sp.shirtNumber}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white">{sp.name}</span>
                            <span className="shrink-0 font-mono text-[10px] font-bold text-[#38BDF8]">
                              {sp.position}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-400 tabular-nums">
                            <span>{Math.round(sp.minutesPlayed)}&apos;</span>
                            <span>·</span>
                            <span>{sp.goals}G {sp.assists}A</span>
                            <span>·</span>
                            <span>{lang === 'id' ? 'Op' : 'P'} {sp.passesCompleted}/{sp.passesAttempted} ({passAcc}%)</span>
                            <span>·</span>
                            <span>{lang === 'id' ? 'Tmb' : 'Sh'} {sp.shotsOnTarget}/{sp.shots}</span>
                            <span>·</span>
                            <span>{lang === 'id' ? 'Tek' : 'Tck'} {sp.tacklesWon}</span>
                            <span>·</span>
                            <span>{lang === 'id' ? 'Int' : 'Int'} {sp.interceptions}</span>
                            {(sp.foulsCommitted ?? 0) > 0 && (
                              <>
                                <span>·</span>
                                <span className="text-amber-300/90">{lang === 'id' ? 'Pel' : 'Fl'} {sp.foulsCommitted}</span>
                              </>
                            )}
                            {(sp.missedBigChances ?? 0) > 0 && (
                              <>
                                <span>·</span>
                                <span className="text-rose-300/90">{lang === 'id' ? 'Ggl' : 'Miss'} {sp.missedBigChances}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-xs font-extrabold tabular-nums ${getRatingTone(sp.rating)}`}
                      >
                        {sp.rating.toFixed(1)}
                      </span>
                    </div>

                    {/* Stamina bar + status alerts */}
                    <div className="flex items-center gap-2">
                      <div className="flex flex-1 items-center gap-1.5">
                        <HeartPulse className={`h-3 w-3 shrink-0 ${isTired ? 'text-rose-400' : 'text-emerald-400'}`} />
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full transition-all ${
                              sp.stamina < 55
                                ? 'bg-rose-500'
                                : sp.stamina < 70
                                ? 'bg-amber-400'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.max(5, Math.min(100, sp.stamina))}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-mono text-[10px] text-slate-300 tabular-nums">
                          {Math.round(sp.stamina)}%
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {isInjured && (
                          <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-300">
                            {lang === 'id' ? 'Cedera' : 'Inj.'}
                          </span>
                        )}
                        {sp.yellowCardsCount >= 1 && !sp.redCard && (
                          <span className="h-3 w-2 rounded-[1px] bg-amber-400" title="Yellow Card" />
                        )}
                        {isTired && !isInjured && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-300">
                            {lang === 'id' ? 'Lelah' : 'Tired'}
                          </span>
                        )}
                        {isLowRating && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-300">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {lang === 'id' ? 'Turun' : 'Drop'}
                          </span>
                        )}
                        {isStar && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
                            <TrendingUp className="h-2.5 w-2.5" />
                            {lang === 'id' ? 'Top' : 'Hot'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 3: COMPETENCY-BASED COACHING STAFF ================= */}
        {activeTab === 'COACH' && (
          <div className="space-y-2.5">
            <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-2.5 py-2 text-[11px] text-slate-400">
              {lang === 'id'
                ? 'Setiap staf memiliki kompetensi, spesialisasi, dan gaya berbeda. Pendapat dapat berbeda atau keliru — keputusan akhir tetap di tangan Anda.'
                : 'Each coach holds unique attributes, specialization, and bias. Opinions may conflict or be imperfect — you remain the decision maker.'}
            </div>

            {activeOpinions.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {lang === 'id'
                  ? 'Semua saran staf untuk fase ini telah ditinjau.'
                  : 'All current staff opinions have been reviewed.'}
              </div>
            ) : (
              activeOpinions.map((op) => {
                const expanded = expandedOpinionId === op.id;
                const confBadge =
                  op.confidence === 'HIGH'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : op.confidence === 'MEDIUM'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-slate-700/40 text-slate-300 border-slate-600/60';

                return (
                  <div
                    key={op.id}
                    className="space-y-2 rounded-xl border border-slate-800 bg-[#070D1A] p-3"
                  >
                    {/* Staff Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-display text-xs font-bold text-white">
                            {op.staffName}
                          </span>
                          <span className="rounded bg-[#1d63dc]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#38BDF8]">
                            {lang === 'id' ? op.roleLabelId : op.roleLabelEn}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                          <span>{lang === 'id' ? op.personalityLabelId : op.personalityLabelEn}</span>
                          <span>·</span>
                          <span className="font-mono">TAC {op.tactical100}</span>
                          <span className="font-mono">JDG {op.judging100}</span>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${confBadge}`}>
                        {op.confidence === 'HIGH'
                          ? lang === 'id'
                            ? 'Tinggi'
                            : 'High'
                          : op.confidence === 'MEDIUM'
                          ? lang === 'id'
                            ? 'Sedang'
                            : 'Med'
                          : lang === 'id'
                          ? 'Rendah'
                          : 'Low'}{' '}
                        {op.confidenceScore}%
                      </span>
                    </div>

                    {/* Core Observation & Recommendation */}
                    <div className="space-y-1 text-[11.5px] leading-snug">
                      <p className="text-slate-200">
                        <span className="font-bold text-slate-400">{lang === 'id' ? 'Observasi: ' : 'Observation: '}</span>
                        {lang === 'id' ? op.observationId : op.observationEn}
                      </p>
                      <p className="font-semibold text-emerald-300">
                        <span className="text-slate-400">{lang === 'id' ? 'Saran: ' : 'Action: '}</span>
                        {lang === 'id' ? op.action.labelId : op.action.labelEn}
                      </p>
                    </div>

                    {/* Expandable Evidence / Benefit / Risk / Interpretation */}
                    {expanded && (
                      <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0B1426] p-2.5 text-[11px] leading-snug">
                        <p className="text-slate-300">
                          <span className="font-bold text-sky-300">{lang === 'id' ? 'Interpretasi: ' : 'Interpretation: '}</span>
                          {lang === 'id' ? op.interpretationId : op.interpretationEn}
                        </p>
                        <p className="text-slate-300">
                          <span className="font-bold text-slate-400">{lang === 'id' ? 'Bukti: ' : 'Evidence: '}</span>
                          {lang === 'id' ? op.evidenceId : op.evidenceEn}
                        </p>
                        <p className="text-emerald-300">
                          <span className="font-bold">{lang === 'id' ? 'Potensi Manfaat: ' : 'Benefit: '}</span>
                          {lang === 'id' ? op.benefitId : op.benefitEn}
                        </p>
                        <p className="text-rose-300">
                          <span className="font-bold">{lang === 'id' ? 'Potensi Risiko: ' : 'Risk: '}</span>
                          {lang === 'id' ? op.riskId : op.riskEn}
                        </p>
                        {op.biasNoteId && (
                          <p className="text-[10.5px] italic text-amber-300">
                            {lang === 'id' ? op.biasNoteId : op.biasNoteEn}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Manager Decision Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {op.action.type !== 'HOLD' && snapshot.phase !== 'FULL_TIME' && (
                        <button
                          type="button"
                          onClick={() => onRequestApplyOpinion(op)}
                          className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3 w-3" />
                          <span>{lang === 'id' ? 'Terima' : 'Accept'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDismissOpinion(op.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-[#0E172A] px-2 text-[11px] font-semibold text-slate-300 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                        <span>{lang === 'id' ? 'Abaikan' : 'Ignore'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedOpinionId(expanded ? null : op.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-[#0E172A] px-2 text-[11px] font-semibold text-sky-300 hover:text-white"
                      >
                        <Eye className="h-3 w-3" />
                        <span>{expanded ? (lang === 'id' ? 'Ringkas' : 'Less') : lang === 'id' ? 'Analisis' : 'Details'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onTabChange('STATS')}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-800 px-2 text-[10.5px] font-semibold text-slate-400 hover:text-white"
                      >
                        <Activity className="h-3 w-3" />
                        <span>{lang === 'id' ? 'Cek Data' : 'Stats'}</span>
                      </button>
                      {op.focusPlayerId && allPlayers[op.focusPlayerId] && (
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(allPlayers[op.focusPlayerId!])}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-800 px-2 text-[10.5px] font-semibold text-slate-400 hover:text-white"
                        >
                          <span>{lang === 'id' ? 'Profil' : 'Profile'}</span>
                        </button>
                      )}
                      {op.action.type === 'SUB' && (
                        <button
                          type="button"
                          onClick={onOpenTacticsDrawer}
                          className="inline-flex h-7 items-center rounded-md border border-slate-800 px-2 text-[10.5px] font-semibold text-slate-400 hover:text-white"
                        >
                          {lang === 'id' ? 'Manual' : 'Manual'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ================= TAB 4: LIVE COMMENTARY & EVENTS ================= */}
        {activeTab === 'COMMENTARY' && (
          <div className="space-y-1.5">
            <div className="mb-1 flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span className="truncate font-display text-[10.5px] font-bold uppercase tracking-wider text-[#38BDF8]">
                {statusText}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                {keyTimelineEvents.length} {lang === 'id' ? 'momen' : 'ev'}
              </span>
            </div>
            {keyTimelineEvents.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                {lang === 'id'
                  ? 'Kedua tim memperebutkan penguasaan lini tengah...'
                  : 'Both teams battling for midfield control...'}
              </div>
            ) : (
              <div className="divide-y divide-slate-800/60">
                {keyTimelineEvents.map((ev) => {
                  const meta = eventLabel(ev, lang);
                  return (
                    <div key={ev.id} className="py-2">
                      <div className="flex items-center gap-1.5 text-[10.5px]">
                        <span className="font-mono font-bold text-slate-200 tabular-nums">{ev.minute}&apos;</span>
                        <span className={meta.tone}>{meta.tag}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                        {lang === 'id' ? ev.textId : ev.textEn}
                      </p>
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
