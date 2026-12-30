import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  FastForward,
  Flame,
  Globe2,
  Mic,
  Pause,
  Play,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import { CareerState, Language } from '../types/game';
import { formatCalendarDate } from '../i18n/translations';
import { advanceCalendarDay, getUserNextFixture } from '../engine/seasonEngine';
import {
  addDaysISO,
  getFifaBreakForDate,
  isDeadlineDayDate,
  parseISODate,
} from '../engine/fmEngine';
import { motion } from 'motion/react';
import { ClubBadge } from './ClubBadge';
import { MOTION_TIMING, SMOOTH_EASE, ViewportModalPortal } from './FMWidgets';

type StopReason =
  | 'MATCHDAY'
  | 'PRESS_CONFERENCE'
  | 'DEADLINE_DAY'
  | 'INCOMING_OFFER'
  | 'FIFA_BREAK'
  | 'TARGET_DATE'
  | 'USER_STOPPED'
  | 'MAX_DAYS'
  | 'ERROR';

interface CalendarProcessingModalProps {
  career: CareerState;
  lang: Language;
  targetDateISO?: string | null;
  onCommitCareer: (updated: CareerState) => void;
  onClose: () => void;
  onError?: (err: unknown) => void;
  onGoToMatchday: () => void;
  onOpenPressConference: () => void;
  onGoToTransfers: () => void;
}

const WEEKDAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const WEEKDAY_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HARD_MAX_DAY_ITERATIONS = 30;

export const CalendarProcessingModal: React.FC<CalendarProcessingModalProps> = ({
  career,
  lang,
  targetDateISO = null,
  onCommitCareer,
  onClose,
  onError,
  onGoToMatchday,
  onOpenPressConference,
  onGoToTransfers,
}) => {
  const [workingCareer, setWorkingCareer] = useState<CareerState>(career);
  const [isRunning, setIsRunning] = useState(true);
  const [daysAdvanced, setDaysAdvanced] = useState(0);
  const [stopReason, setStopReason] = useState<StopReason | null>(null);

  const workingRef = useRef<CareerState>(career);
  const daysRef = useRef<number>(0);
  const committedRef = useRef<boolean>(false);
  const runningRef = useRef<boolean>(true);
  const timeoutRef = useRef<number | null>(null);

  const maxSteps = Math.min(HARD_MAX_DAY_ITERATIONS, targetDateISO ? 21 : 10);

  const cancelScheduledYield = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const commitFinalState = (nextState: CareerState, reason: StopReason) => {
    runningRef.current = false;
    cancelScheduledYield();
    workingRef.current = nextState;
    setWorkingCareer(nextState);
    setDaysAdvanced(daysRef.current);
    setStopReason(reason);
    setIsRunning(false);
    if (!committedRef.current) {
      committedRef.current = true;
      // Persist / commit career state strictly once when simulation finishes or pauses
      onCommitCareer(nextState);
    }
  };

  useEffect(() => {
    if (!isRunning) {
      runningRef.current = false;
      cancelScheduledYield();
      return;
    }

    let cancelled = false;
    runningRef.current = true;
    committedRef.current = false;

    const yieldToMainThread = () =>
      new Promise<void>((resolve) => {
        cancelScheduledYield();
        timeoutRef.current = window.setTimeout(() => {
          timeoutRef.current = null;
          resolve();
        }, 0);
      });

    const runSimulation = async () => {
      try {
        // Yield first so the modal paints immediately and the browser stays responsive
        await yieldToMainThread();
        if (cancelled || !runningRef.current) return;

        // Check if already on matchday before advancing any day
        if (daysRef.current === 0) {
          const existingFix = getUserNextFixture(workingRef.current);
          if (existingFix && existingFix.date <= workingRef.current.currentDate) {
            commitFinalState(workingRef.current, 'MATCHDAY');
            return;
          }
        }

        // Strict iteration safety cap prevents any infinite loop on edge-case dates
        for (let iter = 0; iter < maxSteps; iter++) {
          if (cancelled || !runningRef.current) return;

          // Yield control back to the browser event loop before every heavy daily tick
          await yieldToMainThread();
          if (cancelled || !runningRef.current) return;

          const prev = workingRef.current;
          const prevOffers = (prev.incomingOffers ?? []).filter((o) => o?.status === 'PENDING').length;
          const prevFifa = Boolean(prev.fifaBreakActive);
          const prevDeadline = Boolean(prev.deadlineDayActive);
          const prevPress = Boolean(prev.activePressConference && !prev.activePressConference.completed);

          const next = advanceCalendarDay(prev, false);
          daysRef.current += 1;
          workingRef.current = next;

          const nextOffers = (next.incomingOffers ?? []).filter((o) => o?.status === 'PENDING').length;
          const nextFix = getUserNextFixture(next);

          if (nextFix && nextFix.date <= next.currentDate) {
            commitFinalState(next, 'MATCHDAY');
            return;
          }
          if (next.deadlineDayActive && !prevDeadline) {
            commitFinalState(next, 'DEADLINE_DAY');
            return;
          }
          if (nextOffers > prevOffers) {
            commitFinalState(next, 'INCOMING_OFFER');
            return;
          }
          if (!prevPress && next.activePressConference && !next.activePressConference.completed && !targetDateISO) {
            commitFinalState(next, 'PRESS_CONFERENCE');
            return;
          }
          if (next.fifaBreakActive && !prevFifa) {
            commitFinalState(next, 'FIFA_BREAK');
            return;
          }
          if (targetDateISO && next.currentDate >= targetDateISO) {
            commitFinalState(next, 'TARGET_DATE');
            return;
          }
          if (daysRef.current >= maxSteps) {
            commitFinalState(next, 'MAX_DAYS');
            return;
          }

          // Batch intermediate UI updates (every 2nd day or final step) to keep skipping snappy
          if (!cancelled && runningRef.current && (iter % 2 === 1 || iter === maxSteps - 1)) {
            setWorkingCareer(next);
            setDaysAdvanced(daysRef.current);
          }
        }

        // Fallback termination guard if loop finishes without hitting an explicit stop condition
        if (!cancelled && runningRef.current) {
          commitFinalState(workingRef.current, 'MAX_DAYS');
        }
      } catch (err) {
        console.error('[AdvanceDay Error]', err);
        if (!cancelled) {
          commitFinalState(workingRef.current, 'ERROR');
          onError?.(err);
        }
      } finally {
        runningRef.current = false;
        cancelScheduledYield();
        if (!cancelled) {
          setIsRunning(false);
        }
      }
    };

    void runSimulation();

    return () => {
      cancelled = true;
      runningRef.current = false;
      cancelScheduledYield();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning]);

  const handleManualStop = () => {
    commitFinalState(workingRef.current, 'USER_STOPPED');
  };

  const handleResume = () => {
    daysRef.current = 0;
    committedRef.current = false;
    setDaysAdvanced(0);
    setStopReason(null);
    setIsRunning(true);
  };

  const handleDismiss = () => {
    runningRef.current = false;
    cancelScheduledYield();
    if (!committedRef.current) {
      committedRef.current = true;
      onCommitCareer(workingRef.current);
    }
    onClose();
  };

  const nextFixture = useMemo(() => getUserNextFixture(workingCareer), [workingCareer]);
  const opponentClub = useMemo(() => {
    if (!nextFixture) return null;
    const oppId =
      nextFixture.homeClubId === workingCareer.userClubId
        ? nextFixture.awayClubId
        : nextFixture.homeClubId;
    return workingCareer.clubs?.[oppId] ?? null;
  }, [nextFixture, workingCareer]);

  const userClub = workingCareer.clubs?.[workingCareer.userClubId];

  const recentMatchweekResults = useMemo(() => {
    if (!userClub) return [];
    const fixtures = workingCareer.fixtures ?? [];
    const isGlobal = Boolean(workingCareer.isGlobalWorld && userClub.worldLeagueId);
    return fixtures
      .filter((f) => {
        if (!f.played || typeof f.homeGoals !== 'number' || typeof f.awayGoals !== 'number') return false;
        if (isGlobal) return f.worldLeagueId === userClub.worldLeagueId;
        return f.tier === userClub.tier;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.week - a.week)
      .slice(0, 4);
  }, [workingCareer.fixtures, workingCareer.isGlobalWorld, userClub]);

  const squadReadiness = useMemo(() => {
    const players = Object.values(workingCareer.players ?? {}).filter(
      (p) => p.clubId === workingCareer.userClubId && !p.isAcademy,
    );
    const unavailable = players.filter((p) => p.injuryDays > 0 || (p.suspendedMatches ?? 0) > 0).length;
    const lowFitness = players.filter((p) => p.injuryDays === 0 && p.fitness < 78).length;
    return { unavailable, lowFitness };
  }, [workingCareer.players, workingCareer.userClubId]);

  // Build 7-day calendar strip centered on currentDate (-2 .. +4)
  const stripDays = useMemo(() => {
    const fixtures = workingCareer.fixtures ?? [];
    return [-2, -1, 0, 1, 2, 3, 4].map((offset) => {
      const iso = addDaysISO(workingCareer.currentDate, offset);
      const dt = parseISODate(iso);
      const dayOfWeek = dt.getUTCDay();
      const dayNum = dt.getUTCDate();
      const hasMatch = Boolean(
        fixtures.find(
          (f) =>
            f.date === iso &&
            (f.homeClubId === workingCareer.userClubId || f.awayClubId === workingCareer.userClubId),
        ),
      );
      const hasFifa = Boolean(getFifaBreakForDate(iso));
      const hasDeadline = isDeadlineDayDate(iso);
      return {
        iso,
        offset,
        weekday: lang === 'id' ? WEEKDAY_SHORT_ID[dayOfWeek] : WEEKDAY_SHORT_EN[dayOfWeek],
        dayNum,
        hasMatch,
        hasFifa,
        hasDeadline,
      };
    });
  }, [workingCareer.currentDate, workingCareer.fixtures, workingCareer.userClubId, lang]);

  const progressPct = Math.min(100, Math.round((daysAdvanced / Math.max(1, maxSteps)) * 100));

  const stopTitle = (() => {
    switch (stopReason) {
      case 'MATCHDAY':
        return lang === 'id' ? 'Hari Pertandingan Tiba' : 'Matchday Ready';
      case 'PRESS_CONFERENCE':
        return lang === 'id' ? 'Konferensi Pers Pra-Laga' : 'Pre-Match Press Conference';
      case 'DEADLINE_DAY':
        return 'Transfer Deadline Day';
      case 'INCOMING_OFFER':
        return lang === 'id' ? 'Tawaran Transfer Masuk' : 'Incoming Transfer Offer';
      case 'FIFA_BREAK':
        return lang === 'id' ? 'Jeda Internasional FIFA' : 'FIFA International Break';
      case 'TARGET_DATE':
        return lang === 'id' ? 'Tanggal Tujuan Tercapai' : 'Target Date Reached';
      case 'USER_STOPPED':
        return lang === 'id' ? 'Pemrosesan Dijeda' : 'Processing Paused';
      case 'MAX_DAYS':
        return lang === 'id' ? 'Siklus Mingguan Selesai' : 'Weekly Cycle Complete';
      case 'ERROR':
        return lang === 'id' ? 'Pemrosesan Dijeda Otomatis' : 'Processing Paused Safely';
      default:
        return lang === 'id' ? 'Memproses Kalender...' : 'Processing Calendar...';
    }
  })();

  return (
    <ViewportModalPortal
      onClose={!isRunning ? handleDismiss : undefined}
      closeOnBackdropClick={false}
      zIndexClass="z-[72]"
      alignClass="items-center justify-center p-2.5 sm:p-4"
      backdropClassName="bg-black/75 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.965, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.975, y: 6 }}
        transition={{ duration: MOTION_TIMING.modalEnter, ease: SMOOTH_EASE }}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700/90 bg-[#0E172A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0A1222] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#152238] text-[#38BDF8]">
              <CalendarDays className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">{stopTitle}</h2>
              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                {formatCalendarDate(workingCareer.currentDate, lang, true)} ·{' '}
                {lang === 'id' ? `Pekan ${workingCareer.currentWeek}` : `Week ${workingCareer.currentWeek}`}
              </p>
            </div>
          </div>
          {!isRunning && (
            <button
              onClick={handleDismiss}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#0E172A] text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* 7-Day Calendar Date Strip */}
          <div className="grid grid-cols-7 gap-1.5">
            {stripDays.map((d) => {
              const isToday = d.offset === 0;
              const isPast = d.offset < 0;
              return (
                <div
                  key={d.offset}
                  className={`flex flex-col items-center rounded-lg border py-2 text-center transition-colors ${
                    isToday
                      ? 'border-[#10B981] bg-[#10B981]/15 text-white'
                      : isPast
                      ? 'border-slate-800/60 bg-[#070D1A]/70 text-slate-500'
                      : 'border-slate-800 bg-[#0A1222] text-slate-300'
                  }`}
                >
                  <span className="text-[10px] font-medium uppercase tracking-wide opacity-80">
                    {d.weekday}
                  </span>
                  <span className="mt-0.5 font-mono text-sm font-bold tabular-nums">
                    {d.dayNum}
                  </span>
                  <div className="mt-1 flex h-2 items-center gap-1">
                    {d.hasMatch && <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />}
                    {d.hasFifa && <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />}
                    {d.hasDeadline && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Progress Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                {isRunning
                  ? lang === 'id'
                    ? 'Memproses jadwal & simulasi liga...'
                    : 'Processing schedule & league fixtures...'
                  : lang === 'id'
                  ? `Maju +${daysAdvanced} hari`
                  : `Advanced +${daysAdvanced} days`}
              </span>
              <span className="font-mono text-slate-300 tabular-nums">
                {isRunning ? `${progressPct}%` : '100%'}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#070D1A]">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  stopReason === 'MATCHDAY'
                    ? 'bg-[#10B981]'
                    : stopReason === 'DEADLINE_DAY' || stopReason === 'INCOMING_OFFER'
                    ? 'bg-amber-400'
                    : 'bg-[#38BDF8]'
                }`}
                style={{ width: `${isRunning ? Math.max(12, progressPct) : 100}%` }}
              />
            </div>
          </div>

          {/* Matchday Ready Matchup Banner (explicit gate — never auto-warps!) */}
          {stopReason === 'MATCHDAY' && nextFixture && userClub && opponentClub && (
            <div className="rounded-xl border border-[#10B981]/35 bg-[#0A1A1F] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ClubBadge
                    shortName={userClub.shortName}
                    primaryColor={userClub.primaryColor}
                    secondaryColor={userClub.secondaryColor}
                    size={28}
                  />
                  <span className="truncate font-display text-xs font-bold text-white">
                    {userClub.shortName}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-[#10B981]">VS</span>
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="truncate font-display text-xs font-bold text-white">
                    {opponentClub.shortName}
                  </span>
                  <ClubBadge
                    shortName={opponentClub.shortName}
                    primaryColor={opponentClub.primaryColor}
                    secondaryColor={opponentClub.secondaryColor}
                    size={28}
                  />
                </div>
              </div>
              <p className="mt-2 text-center text-[11px] text-slate-300">
                {nextFixture.homeClubId === userClub.id
                  ? lang === 'id'
                    ? `Laga Kandang di ${userClub.stadium} — siapkan taktik & masuk ruang ganti.`
                    : `Home fixture at ${userClub.stadium} — review tactics or enter the dressing room.`
                  : lang === 'id'
                  ? `Laga Tandang di ${opponentClub.stadium} — siap bertanding.`
                  : `Away fixture at ${opponentClub.stadium} — ready for kickoff.`}
              </p>
              {(squadReadiness.unavailable > 0 || squadReadiness.lowFitness > 0) && (
                <div className="mt-2.5 flex items-center justify-center gap-3 border-t border-[#10B981]/20 pt-2 text-[10px] font-medium">
                  {squadReadiness.unavailable > 0 && (
                    <span className="text-rose-300">
                      {squadReadiness.unavailable}{' '}
                      {lang === 'id' ? 'cedera/skorsing' : 'injured/suspended'}
                    </span>
                  )}
                  {squadReadiness.lowFitness > 0 && (
                    <span className="text-amber-300">
                      {squadReadiness.lowFitness}{' '}
                      {lang === 'id' ? 'kebugaran <78%' : 'fitness <78%'}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Compact Matchweek Results Summary */}
          {!isRunning && recentMatchweekResults.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3">
              <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span>{lang === 'id' ? 'Hasil Pekan Terakhir' : 'Matchweek Summary'}</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {lang === 'id' ? `Pekan ${recentMatchweekResults[0].week}` : `MW ${recentMatchweekResults[0].week}`}
                </span>
              </div>
              <div className="divide-y divide-slate-800/60">
                {recentMatchweekResults.map((fix) => {
                  const home = workingCareer.clubs?.[fix.homeClubId];
                  const away = workingCareer.clubs?.[fix.awayClubId];
                  if (!home || !away) return null;
                  const involvesUser =
                    fix.homeClubId === workingCareer.userClubId ||
                    fix.awayClubId === workingCareer.userClubId;
                  return (
                    <div
                      key={fix.id}
                      className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1.5 text-[11px] ${
                        involvesUser ? 'text-white font-semibold' : 'text-slate-300'
                      }`}
                    >
                      <span className="truncate text-right">{home.shortName}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                          involvesUser
                            ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#34D399]'
                            : 'border-slate-700 bg-[#0E172A] text-slate-200'
                        }`}
                      >
                        {fix.homeGoals}-{fix.awayGoals}
                      </span>
                      <span className="truncate text-left">{away.shortName}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {isRunning ? (
              <button
                onClick={handleManualStop}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-600 bg-[#152238] px-4 py-2 text-xs font-semibold text-white hover:border-slate-400"
              >
                <Pause className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Hentikan Proses' : 'Stop Processing'}
              </button>
            ) : stopReason === 'MATCHDAY' ? (
              <>
                <button
                  onClick={handleDismiss}
                  className="min-h-[40px] rounded-lg border border-slate-700 bg-[#152238] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
                >
                  {lang === 'id' ? 'Atur Skuad Dulu' : 'Review Squad First'}
                </button>
                <button
                  onClick={() => {
                    onClose();
                    onGoToMatchday();
                  }}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 font-display text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {lang === 'id' ? 'Masuk Hari Pertandingan' : 'Enter Matchday'}
                </button>
              </>
            ) : stopReason === 'PRESS_CONFERENCE' ? (
              <>
                <button
                  onClick={handleDismiss}
                  className="min-h-[40px] rounded-lg border border-slate-700 bg-[#152238] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
                >
                  {lang === 'id' ? 'Nanti Saja' : 'Later'}
                </button>
                <button
                  onClick={() => {
                    onClose();
                    onOpenPressConference();
                  }}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#38BDF8] px-4 py-2 font-display text-xs font-bold text-[#04101B] hover:bg-sky-300"
                >
                  <Mic className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Hadiri Konferensi Pers' : 'Attend Press Conference'}
                </button>
              </>
            ) : stopReason === 'INCOMING_OFFER' || stopReason === 'DEADLINE_DAY' ? (
              <>
                <button
                  onClick={handleDismiss}
                  className="min-h-[40px] rounded-lg border border-slate-700 bg-[#152238] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
                >
                  {lang === 'id' ? 'Tutup' : 'Close'}
                </button>
                <button
                  onClick={() => {
                    onClose();
                    onGoToTransfers();
                  }}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-2 font-display text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  {stopReason === 'DEADLINE_DAY' ? (
                    <Flame className="h-3.5 w-3.5" />
                  ) : (
                    <Tag className="h-3.5 w-3.5" />
                  )}
                  {lang === 'id' ? 'Buka Bursa Transfer' : 'Open Transfer Center'}
                </button>
              </>
            ) : (
              <>
                {stopReason === 'FIFA_BREAK' && (
                  <span className="mr-auto flex items-center gap-1.5 text-[11px] text-[#38BDF8]">
                    <Globe2 className="h-3.5 w-3.5" />
                    {lang === 'id' ? 'Pemain timnas bergabung pemusatan latihan' : 'Internationals on duty'}
                  </span>
                )}
                <button
                  onClick={handleResume}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#152238] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Lanjutkan Lagi' : 'Continue Again'}
                </button>
                <button
                  onClick={handleDismiss}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 font-display text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Selesai' : 'Done'}
                </button>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </ViewportModalPortal>
  );
};
