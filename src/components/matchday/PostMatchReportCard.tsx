import React from 'react';
import { BarChart3, Film, Trophy } from 'lucide-react';
import type { Club, Language, MatchEvent, MatchRecord } from '../../types/game';
import type { LiveMatchSnapshot } from '../../engine/match2DEngine';
import { PostMatchVisualStrip } from './PostMatchVisualStrip';

interface PostMatchReportCardProps {
  snapshot: LiveMatchSnapshot;
  finalRecord: MatchRecord | null;
  homeClub: Club;
  awayClub: Club;
  userSide: 'home' | 'away';
  lang: Language;
  finishingMatch: boolean;
  onRewatchGoal?: () => void;
  onOpenAnalytics: () => void;
  onContinue: () => void;
}

export const PostMatchReportCard: React.FC<PostMatchReportCardProps> = ({
  snapshot,
  finalRecord,
  homeClub,
  awayClub,
  userSide,
  lang,
  finishingMatch,
  onRewatchGoal,
  onOpenAnalytics,
  onContinue,
}) => {
  const isId = lang === 'id';
  const uGoals = userSide === 'home' ? snapshot.homeGoals : snapshot.awayGoals;
  const oGoals = userSide === 'home' ? snapshot.awayGoals : snapshot.homeGoals;
  const diff = uGoals - oGoals;
  const userClub = userSide === 'home' ? homeClub : awayClub;

  const verdict =
    diff >= 3
      ? { id: 'Kemenangan Telak', en: 'Dominant Win', cls: 'text-emerald-300' }
      : diff > 0
      ? { id: 'Kemenangan Penting', en: 'Hard-Fought Win', cls: 'text-emerald-300' }
      : diff === 0
      ? { id: 'Hasil Imbang', en: 'Points Shared', cls: 'text-slate-200' }
      : diff <= -3
      ? { id: 'Kekalahan Berat', en: 'Heavy Defeat', cls: 'text-rose-300' }
      : { id: 'Kekalahan Tipis', en: 'Narrow Defeat', cls: 'text-rose-300' };

  const ratings = [...(finalRecord?.playerRatings ?? [])].filter(
    (r) => r.clubId === userClub.id,
  );
  ratings.sort((a, b) => b.rating - a.rating);
  const topPerformers = ratings.slice(0, 3);
  const motm = [...(finalRecord?.playerRatings ?? [])].sort((a, b) => b.rating - a.rating)[0] ?? null;

  const keyMoments: MatchEvent[] = (snapshot.events ?? [])
    .filter(
      (ev) =>
        ev.type === 'Goal' ||
        ev.type === 'RedCard' ||
        ev.type === 'Penalty' ||
        ev.type === 'VAR',
    )
    .slice(-5);

  const hasGoalReplay = (snapshot.goalReplays?.length ?? 0) > 0;

  return (
    <div className="shrink-0 space-y-2.5 rounded-xl border border-slate-800 bg-[#0D1A33] p-3">
      {/* Header Verdict & Scoreline */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="min-w-0">
          <div className={`text-[11px] font-semibold ${verdict.cls}`}>
            {isId ? verdict.id : verdict.en}
          </div>
          <div className="mt-0.5 font-mono text-base font-extrabold text-white tabular-nums">
            {homeClub.shortName} {snapshot.homeGoals} - {snapshot.awayGoals} {awayClub.shortName}
          </div>
        </div>
        <div className="text-right font-mono text-[10.5px] text-slate-300 tabular-nums">
          <div>
            xG {(snapshot.homeStats?.xG ?? 0).toFixed(2)} - {(snapshot.awayStats?.xG ?? 0).toFixed(2)}
          </div>
          <div className="text-slate-400">
            {snapshot.homeStats?.possession ?? 50}% · {snapshot.awayStats?.possession ?? 50}%
          </div>
        </div>
      </div>

      {/* Shot Map, xG Race Timeline & Embedded Heatmap */}
      <PostMatchVisualStrip
        shots={snapshot.shots ?? finalRecord?.shots ?? []}
        finalRecord={finalRecord}
        homeClub={homeClub}
        awayClub={awayClub}
        lang={lang}
      />

      {/* Man of the Match */}
      {motm && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#070D1A] px-2.5 py-1.5 text-xs">
          <div className="flex min-w-0 items-center gap-1.5">
            <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate font-semibold text-white">{motm.name}</span>
            <span className="shrink-0 text-[10px] text-slate-400">MOTM</span>
          </div>
          <span className="shrink-0 font-mono text-xs font-extrabold text-emerald-300 tabular-nums">
            {motm.rating.toFixed(1)}
          </span>
        </div>
      )}

      {/* Top Club Ratings */}
      {topPerformers.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-semibold text-slate-400">
            {isId ? 'Performa Terbaik Skuad' : 'Top Squad Ratings'}
          </div>
          <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800/80 bg-[#070D1A]">
            {topPerformers.map((p) => (
              <div
                key={p.playerId}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
              >
                <div className="min-w-0 truncate">
                  <span className="font-medium text-slate-100">{p.name}</span>
                  <span className="ml-1.5 text-[10px] text-slate-400">{p.position}</span>
                  {(p.goals > 0 || p.assists > 0) && (
                    <span className="ml-1.5 font-mono text-[10px] text-emerald-300 tabular-nums">
                      {p.goals > 0 ? `${p.goals}G` : ''}
                      {p.goals > 0 && p.assists > 0 ? ' ' : ''}
                      {p.assists > 0 ? `${p.assists}A` : ''}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                  {typeof p.endingStamina === 'number' && (
                    <span className="text-[10px] text-slate-400">
                      {Math.round(p.endingStamina)}%
                    </span>
                  )}
                  <span className="font-bold text-white">{p.rating.toFixed(1)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Key Moments */}
      {keyMoments.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-semibold text-slate-400">
            {isId ? 'Momen Kunci' : 'Key Moments'}
          </div>
          <div className="space-y-1 text-[11px] text-slate-200">
            {keyMoments.map((ev) => (
              <div key={ev.id} className="flex items-baseline gap-2 truncate">
                <span className="w-7 shrink-0 font-mono text-[10px] font-bold text-sky-400 tabular-nums">
                  {ev.minute}&apos;
                </span>
                <span className="truncate">{isId ? ev.textId : ev.textEn}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {hasGoalReplay && onRewatchGoal && (
          <button
            type="button"
            onClick={onRewatchGoal}
            className="inline-flex h-8 items-center justify-center gap-1 rounded border border-amber-500/45 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
          >
            <Film className="h-3.5 w-3.5" />
            <span>{isId ? 'Ulang Gol' : 'Goal Replay'}</span>
          </button>
        )}
        <button
          type="button"
          disabled={finishingMatch}
          onClick={onOpenAnalytics}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded border border-slate-700 bg-[#0B1426] px-2 text-[11px] font-semibold text-slate-200 hover:border-[#38BDF8] hover:text-white disabled:opacity-50 whitespace-nowrap"
        >
          <BarChart3 className="h-3.5 w-3.5" />
          <span>{isId ? 'Analitik Lengkap' : 'Full Report'}</span>
        </button>
        <button
          type="button"
          disabled={finishingMatch}
          onClick={onContinue}
          className="inline-flex h-8 flex-1 items-center justify-center rounded bg-emerald-600 px-2 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
        >
          {isId ? 'Lanjut' : 'Continue'}
        </button>
      </div>
    </div>
  );
};
