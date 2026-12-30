import React, { useMemo } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { Club, Language, MatchEvent } from '../../types/game';
import type { LiveMatchSnapshot } from '../../engine/match2DEngine';
import { ClubBadge } from '../ClubBadge';

export interface MatchdayScoreboardRibbonProps {
  snapshot: LiveMatchSnapshot | null;
  homeClub: Club;
  awayClub: Club;
  lang: Language;
  minuteClockLabel: string;
  compLabel: string;
  homeDangerousCount: number;
  awayDangerousCount: number;
  winProbability: { win: number; draw: number; lose: number };
  drawerCollapsed: boolean;
  onToggleDrawer: () => void;
  onInspectClub?: (clubId: string) => void;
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

interface TimelineMarker {
  id: string;
  minutePct: number;
  minute: number;
  type: 'Goal' | 'YellowCard' | 'RedCard' | 'Sub' | 'Penalty';
  side: 'home' | 'away';
  label: string;
}

export const MatchdayScoreboardRibbon: React.FC<MatchdayScoreboardRibbonProps> = ({
  snapshot,
  homeClub,
  awayClub,
  lang,
  minuteClockLabel,
  compLabel,
  homeDangerousCount,
  awayDangerousCount,
  winProbability,
  drawerCollapsed,
  onToggleDrawer,
  onInspectClub,
}) => {
  const phase = snapshot?.phase ?? 'PRE_MATCH';
  const homeColor = getSafeAccentColor(homeClub.primaryColor, '#38BDF8');
  const awayColor = getSafeAccentColor(awayClub.primaryColor, '#F59E0B');

  const phaseMeta = (() => {
    if (phase === 'FULL_TIME') {
      return { label: 'FT', cls: 'text-sky-300', dot: 'bg-sky-400' };
    }
    if (phase === 'HALF_TIME') {
      return { label: 'HT', cls: 'text-amber-300', dot: 'bg-amber-400' };
    }
    if (phase === 'PRE_MATCH') {
      return { label: lang === 'id' ? 'PRA' : 'PRE', cls: 'text-slate-400', dot: 'bg-slate-500' };
    }
    return {
      label: phase === 'SECOND_HALF' ? '2H' : '1H',
      cls: 'text-rose-300',
      dot: 'bg-rose-500',
    };
  })();

  const bins = useMemo(() => {
    if (snapshot?.momentumBins && snapshot.momentumBins.length > 0) {
      return snapshot.momentumBins;
    }
    return Array.from({ length: 18 }, (_, i) => ({
      minute: (i + 1) * 5,
      homePressure: 50,
      awayPressure: 50,
    }));
  }, [snapshot?.momentumBins]);

  const timelineMarkers = useMemo<TimelineMarker[]>(() => {
    const events: MatchEvent[] = snapshot?.events ?? [];
    const items: TimelineMarker[] = [];
    for (const ev of events) {
      if (
        ev.type !== 'Goal' &&
        ev.type !== 'Penalty' &&
        ev.type !== 'YellowCard' &&
        ev.type !== 'RedCard' &&
        ev.type !== 'Sub'
      ) {
        continue;
      }
      const isHome = ev.clubId === homeClub.id;
      const side: 'home' | 'away' = isHome ? 'home' : 'away';
      const clampedMin = Math.max(1, Math.min(90, ev.minute || 1));
      items.push({
        id: ev.id,
        minutePct: ((clampedMin - 0.5) / 90) * 100,
        minute: ev.minute,
        type: ev.type,
        side,
        label: `${ev.minute}' ${lang === 'id' ? ev.textId : ev.textEn}`,
      });
    }
    return items.slice(-24);
  }, [snapshot?.events, homeClub.id, lang]);

  const currentMinutePct = Math.max(0, Math.min(100, ((snapshot?.minute ?? 0) / 90) * 100));

  return (
    <header className="overflow-hidden rounded-lg border border-slate-800/90 bg-[#0B1426]">
      {/* Top Broadcast Scoreboard Strip */}
      <div className="flex min-h-[48px] items-center justify-between gap-2 px-2.5 py-1.5 sm:px-3.5">
        {/* Left: Phase + Competition Meta (unboxed, hairline separator) */}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className={`inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider ${phaseMeta.cls}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${phaseMeta.dot}`} />
            {phaseMeta.label}
          </span>
          <span className="hidden truncate text-[11px] text-slate-400 sm:inline">
            <span className="mr-2 text-slate-700">·</span>
            {compLabel}
          </span>
        </div>

        {/* Center: Scoreline & Match Clock */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => onInspectClub?.(homeClub.id)}
            className="flex min-w-0 items-center gap-1.5 transition-opacity hover:opacity-85 sm:gap-2"
          >
            <span className="hidden max-w-[130px] truncate text-xs font-bold text-slate-100 md:inline">
              {homeClub.shortName}
            </span>
            <ClubBadge
              shortName={homeClub.shortName}
              primaryColor={homeClub.primaryColor}
              secondaryColor={homeClub.secondaryColor}
              size={24}
            />
          </button>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#070D1A] px-2.5 py-0.5 font-mono text-base font-extrabold leading-tight text-white tabular-nums sm:px-3 sm:text-lg">
              <span>{snapshot?.homeGoals ?? 0}</span>
              <span className="text-slate-600">:</span>
              <span>{snapshot?.awayGoals ?? 0}</span>
            </div>
            <span
              className={`min-w-[38px] text-center font-mono text-xs font-extrabold tabular-nums sm:min-w-[44px] sm:text-sm ${
                snapshot?.inAddedTime
                  ? 'text-amber-300'
                  : phase === 'FULL_TIME'
                  ? 'text-sky-300'
                  : phase === 'HALF_TIME'
                  ? 'text-amber-300'
                  : 'text-emerald-400'
              }`}
            >
              {minuteClockLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onInspectClub?.(awayClub.id)}
            className="flex min-w-0 items-center gap-1.5 transition-opacity hover:opacity-85 sm:gap-2"
          >
            <ClubBadge
              shortName={awayClub.shortName}
              primaryColor={awayClub.primaryColor}
              secondaryColor={awayClub.secondaryColor}
              size={24}
            />
            <span className="hidden max-w-[130px] truncate text-xs font-bold text-slate-100 md:inline">
              {awayClub.shortName}
            </span>
          </button>
        </div>

        {/* Right: Live xG mini + Desktop Side Drawer Toggle */}
        <div className="flex flex-1 items-center justify-end gap-2.5">
          <div className="hidden items-center gap-1.5 font-mono text-[10.5px] text-slate-400 tabular-nums whitespace-nowrap xl:flex">
            <span className="uppercase tracking-wider text-slate-500">xG</span>
            <span className="font-bold text-slate-200">{(snapshot?.homeStats.xG ?? 0).toFixed(2)}</span>
            <span className="text-slate-600">-</span>
            <span className="font-bold text-slate-200">{(snapshot?.awayStats.xG ?? 0).toFixed(2)}</span>
          </div>

          <button
            type="button"
            onClick={onToggleDrawer}
            title={
              drawerCollapsed
                ? lang === 'id'
                  ? 'Tampilkan Panel Statistik'
                  : 'Show Stats Drawer'
                : lang === 'id'
                ? 'Sembunyikan Panel Statistik'
                : 'Collapse Stats Drawer'
            }
            className="hidden h-7 shrink-0 items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#070D1A] px-2 text-[10.5px] font-semibold text-slate-300 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap lg:inline-flex"
          >
            {drawerCollapsed ? (
              <>
                <PanelRightOpen className="h-3.5 w-3.5 text-sky-400" />
                <span>{lang === 'id' ? 'Panel' : 'Stats'}</span>
              </>
            ) : (
              <>
                <PanelRightClose className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Fokus Pitch' : 'Expand'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Integrated Bilateral Live Momentum & Event Timeline + Win Prob Strip */}
      <div className="flex flex-col gap-1.5 border-t border-slate-800/80 bg-[#081020] px-2.5 py-1.5 sm:flex-row sm:items-center sm:gap-3 sm:px-3.5">
        {/* Momentum Graph */}
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="hidden shrink-0 items-center gap-1.5 text-[10px] font-semibold text-slate-400 sm:flex whitespace-nowrap">
            <span className="uppercase tracking-wider text-slate-500">
              {lang === 'id' ? 'Momentum' : 'Mom'}
            </span>
            <span className="font-mono font-bold text-slate-200 tabular-nums">
              {homeDangerousCount}–{awayDangerousCount}
            </span>
          </div>

          <div className="relative h-7 flex-1 rounded border border-slate-800/90 bg-[#070D1A] px-0.5">
            {/* Baseline & HT marker */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-slate-700/75" />
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-700/50" />
            {/* Playhead indicator */}
            {phase !== 'PRE_MATCH' && phase !== 'FULL_TIME' && (
              <div
                className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] bg-emerald-400/75"
                style={{ left: `${currentMinutePct}%` }}
              />
            )}

            {/* Bilateral Pressure Bars */}
            <div className="flex h-full items-center gap-[2px]">
              {bins.map((m, idx) => {
                const diff = m.homePressure - m.awayPressure;
                const playedBin = m.minute - 5 <= Math.max(0, snapshot?.minute ?? 0);
                if (!playedBin || Math.abs(diff) < 2) {
                  return (
                    <div key={`${m.minute}_${idx}`} className="relative h-full flex-1">
                      <div
                        className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-slate-600"
                        style={{ opacity: playedBin ? 0.5 : 0.16 }}
                      />
                    </div>
                  );
                }
                const isHomeMom = diff > 0;
                const pct = Math.max(12, Math.min(46, Math.abs(diff) * 0.96));
                return (
                  <div
                    key={`${m.minute}_${idx}`}
                    title={`${m.minute - 5}–${m.minute}': ${homeClub.shortName} ${m.homePressure} · ${awayClub.shortName} ${m.awayPressure}`}
                    className="relative h-full flex-1"
                  >
                    <div
                      className={`absolute inset-x-0 transition-[height] duration-200 ${
                        isHomeMom ? 'rounded-t-[1.5px]' : 'rounded-b-[1.5px]'
                      }`}
                      style={{
                        height: `${pct}%`,
                        bottom: isHomeMom ? '50%' : undefined,
                        top: isHomeMom ? undefined : '50%',
                        backgroundColor: isHomeMom ? homeColor : awayColor,
                        opacity: 0.9,
                      }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Key Event Markers overlaid cleanly on momentum line */}
            {timelineMarkers.map((mk) => {
              const topPos = mk.side === 'home' ? 'top-[1px]' : 'bottom-[1px]';
              if (mk.type === 'Goal' || mk.type === 'Penalty') {
                return (
                  <span
                    key={mk.id}
                    title={mk.label}
                    className={`pointer-events-auto absolute ${topPos} z-20 h-2 w-2 -translate-x-1/2 rounded-full border border-slate-950 bg-emerald-400`}
                    style={{ left: `${mk.minutePct}%` }}
                  />
                );
              }
              if (mk.type === 'RedCard') {
                return (
                  <span
                    key={mk.id}
                    title={mk.label}
                    className={`pointer-events-auto absolute ${topPos} z-20 h-2 w-1.5 -translate-x-1/2 rounded-[1px] bg-rose-500`}
                    style={{ left: `${mk.minutePct}%` }}
                  />
                );
              }
              if (mk.type === 'YellowCard') {
                return (
                  <span
                    key={mk.id}
                    title={mk.label}
                    className={`pointer-events-auto absolute ${topPos} z-20 h-1.5 w-1 -translate-x-1/2 rounded-[0.5px] bg-amber-400`}
                    style={{ left: `${mk.minutePct}%` }}
                  />
                );
              }
              return null;
            })}
          </div>

          <div className="hidden shrink-0 items-center gap-1 font-mono text-[9px] text-slate-500 tabular-nums md:flex">
            <span>0&apos;</span>
            <span>·</span>
            <span>45&apos;</span>
            <span>·</span>
            <span>90&apos;</span>
          </div>
        </div>

        {/* Inline Live Win Probability (hidden at FT when PostMatchReportCard is shown) */}
        {phase !== 'FULL_TIME' && (
          <div className="flex shrink-0 items-center gap-2 sm:w-[196px] sm:border-l sm:border-slate-800/80 sm:pl-3">
            <div className="flex flex-1 flex-col gap-0.5">
              <div className="flex items-center justify-between font-mono text-[9.5px] font-bold tabular-nums">
                <span className="text-emerald-300">
                  {lang === 'id' ? 'M' : 'W'} {winProbability.win}%
                </span>
                <span className="text-slate-400">
                  {lang === 'id' ? 'S' : 'D'} {winProbability.draw}%
                </span>
                <span className="text-rose-300">
                  {lang === 'id' ? 'K' : 'L'} {winProbability.lose}%
                </span>
              </div>
              <div className="flex h-[5px] w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${winProbability.win}%` }}
                />
                <div
                  className="h-full bg-slate-500 transition-all duration-300"
                  style={{ width: `${winProbability.draw}%` }}
                />
                <div
                  className="h-full bg-rose-500 transition-all duration-300"
                  style={{ width: `${winProbability.lose}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
