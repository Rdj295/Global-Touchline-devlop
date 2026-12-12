import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flame,
  Globe2,
  List,
  Plane,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  ActiveNavTab,
  CareerState,
  Fixture,
  Language,
  Player,
  PreSeasonFocus,
  TrainingCampTier,
} from '../types/game';
import {
  formatCalendarDate,
  formatFullCalendarDate,
  formatShortDayMonth,
  TEXT,
  TIER_LABELS,
  tr,
} from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';
import {
  getFifaBreakForDate,
  getMonthCalendarCells,
  isDeadlineDayDate,
  isTransferWindowDate,
  parseISODate,
} from '../engine/fmEngine';
import { friendlyMatchToFixture, pialaPresidenMatchToFixture } from '../engine/preSeasonEngine';
import { CUP_ROUND_LABELS, cupMatchToFixture, getCupDisplayName } from '../engine/cupEngine';
import { ClubBadge } from './ClubBadge';
import { PreSeasonHubPanel } from './PreSeasonHubPanel';

interface CalendarViewProps {
  career: CareerState;
  lang: Language;
  onAdvanceOneDay: () => void;
  onContinueToNextStop: () => void;
  onProcessToDate?: (dateISO: string) => void;
  onLaunchMatch: () => void;
  onInspectClub: (clubId: string) => void;
  onNavigate?: (tab: ActiveNavTab) => void;
  onBookTrainingCamp?: (packageId: TrainingCampTier) => { errorId?: string; errorEn?: string };
  onScheduleFriendly?: (
    opponentClubId: string,
    date: string,
    isUserHome: boolean,
  ) => { errorId?: string; errorEn?: string };
  onCancelFriendly?: (friendlyId: string) => void;
  onSetPreSeasonFocus?: (focus: PreSeasonFocus) => void;
  onAcceptPreSeasonInvitation?: (invitationId: string) => { errorId?: string; errorEn?: string };
  onDeclinePreSeasonInvitations?: () => void;
  onAutoArrangeFriendlies?: () => { scheduledCount?: number; errorId?: string; errorEn?: string };
  onInviteTrialist?: (playerId: string) => { errorId?: string; errorEn?: string };
  onReleaseTrialist?: (playerId: string) => void;
  onToggleAcademyCallUp?: (playerId: string) => void;
  onInspectPlayer?: (player: Player) => void;
  onStartNegotiation?: (player: Player) => void;
}

const WEEKDAYS_FULL_ID = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU', 'MINGGU'];
const WEEKDAYS_FULL_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const MONTH_UPPER_ID = [
  'JANUARI',
  'FEBRUARI',
  'MARET',
  'APRIL',
  'MEI',
  'JUNI',
  'JULI',
  'AGUSTUS',
  'SEPTEMBER',
  'OKTOBER',
  'NOVEMBER',
  'DESEMBER',
];
const MONTH_UPPER_EN = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

// Season order: June -> May (matches football season calendar)
const SEASON_MONTH_ORDER = [5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4];

export const CalendarView: React.FC<CalendarViewProps> = ({
  career,
  lang,
  onProcessToDate,
  onLaunchMatch,
  onInspectClub,
  onNavigate,
  onBookTrainingCamp,
  onScheduleFriendly,
  onCancelFriendly,
  onSetPreSeasonFocus,
  onAcceptPreSeasonInvitation,
  onDeclinePreSeasonInvitations,
  onAutoArrangeFriendlies,
  onInviteTrialist,
  onReleaseTrialist,
  onToggleAcademyCallUp,
  onInspectPlayer,
  onStartNegotiation,
}) => {
  const curDateObj = parseISODate(career.currentDate);
  const currentYear = curDateObj.getUTCFullYear();
  const currentMonth = curDateObj.getUTCMonth();

  const [viewYear, setViewYear] = useState(currentYear);
  const [viewMonth, setViewMonth] = useState(currentMonth);
  const [selectedDate, setSelectedDate] = useState<string>(career.currentDate);
  const [mode, setMode] = useState<'MONTH' | 'SCHEDULE' | 'PRESEASON'>('MONTH');

  // Football season base year for the 12-month horizontal tab strip (Jun Y .. May Y+1)
  const seasonStartYear = viewMonth >= 5 ? viewYear : viewYear - 1;

  const userFixtures = useMemo(() => {
    const leagueList = career.fixtures.filter(
      (f) => f.homeClubId === career.userClubId || f.awayClubId === career.userClubId,
    );
    const preSeasonList: Fixture[] = [];
    if (career.preSeason) {
      career.preSeason.pialaPresiden.matches
        .filter((m) => m.homeClubId === career.userClubId || m.awayClubId === career.userClubId)
        .forEach((m) => preSeasonList.push(pialaPresidenMatchToFixture(m, career.clubs)));
      career.preSeason.friendlies
        .filter((f) => f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)
        .forEach((f) => preSeasonList.push(friendlyMatchToFixture(f, career.clubs)));
    }
    const cupList: Fixture[] = [];
    for (const cup of Object.values(career.cups ?? {})) {
      if (!cup) continue;
      cup.matches
        .filter((m) => m.homeClubId === career.userClubId || m.awayClubId === career.userClubId)
        .forEach((m) => {
          const home = career.clubs[m.homeClubId];
          if (home) cupList.push(cupMatchToFixture(m, home));
        });
    }
    return [...preSeasonList, ...cupList, ...leagueList].sort((a, b) => a.date.localeCompare(b.date));
  }, [career.fixtures, career.cups, career.preSeason, career.clubs, career.userClubId]);

  const fixtureByDate = useMemo(() => {
    const map: Record<string, Fixture> = {};
    userFixtures.forEach((f) => {
      map[f.date] = f;
    });
    return map;
  }, [userFixtures]);

  const cells = useMemo(() => {
    const all42 = getMonthCalendarCells(viewYear, viewMonth);
    const lastRow = all42.slice(35);
    if (lastRow.every((c) => !c.inMonth)) {
      return all42.slice(0, 35);
    }
    return all42;
  }, [viewYear, viewMonth]);

  const rowCount = cells.length === 35 ? 5 : 6;

  const jumpToToday = () => {
    const d = parseISODate(career.currentDate);
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth());
    setSelectedDate(career.currentDate);
  };

  const shiftSeasonYear = (delta: number) => {
    setViewYear((y) => y + delta);
  };

  const selectedFixture = fixtureByDate[selectedDate] ?? null;
  const selectedFifa = getFifaBreakForDate(selectedDate);
  const selectedDeadline = isDeadlineDayDate(selectedDate);
  const selectedWindowOpen = isTransferWindowDate(selectedDate);
  const isSelectedTrainingCamp = Boolean(
    career.preSeason?.trainingCamp &&
      selectedDate >= career.preSeason.trainingCamp.startDate &&
      selectedDate <= career.preSeason.trainingCamp.endDate,
  );
  const weekdays = lang === 'id' ? WEEKDAYS_FULL_ID : WEEKDAYS_FULL_EN;
  const monthNamesUpper = lang === 'id' ? MONTH_UPPER_ID : MONTH_UPPER_EN;

  const upcomingFixtures = userFixtures.filter((f) => !f.played).slice(0, 18);
  const recentFixtures = userFixtures.filter((f) => f.played).slice(-10).reverse();

  const resolveFixtureCompLabel = (fix: Fixture): string => {
    if (fix.cupId && fix.cupRound) {
      return `${getCupDisplayName(fix.cupId, lang, career)} · ${
        lang === 'id' ? CUP_ROUND_LABELS[fix.cupRound].id : CUP_ROUND_LABELS[fix.cupRound].en
      }`;
    }
    if (fix.preSeasonKind === 'PIALA_PRESIDEN') {
      const name = career.preSeason?.pialaPresiden
        ? lang === 'id'
          ? career.preSeason.pialaPresiden.nameId
          : career.preSeason.pialaPresiden.nameEn
        : lang === 'id'
        ? 'Piala Pramusim'
        : 'Pre-Season Cup';
      return `${name}${fix.preSeasonStage ? ` · ${fix.preSeasonStage}` : ''}`;
    }
    if (fix.preSeasonKind === 'FRIENDLY') {
      return tr(lang, TEXT.football.friendly);
    }
    const leagueName = fix.worldLeagueId
      ? getLeagueMeta(fix.worldLeagueId)?.name ?? TIER_LABELS[fix.tier][lang]
      : career.clubs[career.userClubId]?.worldLeagueId
      ? getLeagueMeta(career.clubs[career.userClubId].worldLeagueId!)?.name ??
        TIER_LABELS[fix.tier][lang]
      : TIER_LABELS[fix.tier][lang];
    return `${leagueName} · ${lang === 'id' ? 'Pkn' : 'Wk'} ${fix.week}`;
  };

  return (
    <div className="flex w-full flex-col gap-4">
      {/* Classic Calendar Header & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0E172A] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="h-5 w-5 text-[#38BDF8]" />
          <div>
            <h1 className="font-display text-base font-bold text-white">
              {tr(lang, TEXT.nav.calendar)}
            </h1>
            <p className="text-xs text-slate-400">
              {formatFullCalendarDate(career.currentDate, lang)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070D1A] p-1">
          <button
            type="button"
            onClick={() => setMode('MONTH')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'MONTH' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            <span>{lang === 'id' ? 'Bulanan' : 'Month'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('SCHEDULE')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'SCHEDULE' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <List className="h-3.5 w-3.5 shrink-0" />
            <span>{lang === 'id' ? 'Jadwal' : 'List'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('PRESEASON')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'PRESEASON'
                ? 'bg-amber-500 text-[#070D1A]'
                : 'text-slate-400 hover:text-amber-300'
            }`}
          >
            <Plane className="h-3.5 w-3.5 shrink-0" />
            <span>{lang === 'id' ? 'Pramusim' : 'Pre-Season'}</span>
          </button>
        </div>
      </div>

      {/* MODE 1: CALENDAR GRID + SELECTED DATE SIDEBAR */}
      {mode === 'MONTH' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* LEFT SIDEBAR (lg:col-span-4 xl:col-span-3) */}
          <aside className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0B1426] p-4 lg:col-span-4 xl:col-span-3 lg:sticky lg:top-20 lg:self-start">
            <div className="space-y-2">
              {/* Selected Date Header */}
              <div className="border-b border-slate-800/90 pb-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {selectedDate === career.currentDate
                      ? tr(lang, TEXT.infoHub.today)
                      : lang === 'id'
                      ? 'TANGGAL TERPILIH'
                      : 'SELECTED DATE'}
                  </span>
                  {selectedDate === career.currentDate && (
                    <span className="rounded-sm bg-[#1d63dc] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                      {tr(lang, TEXT.infoHub.today)}
                    </span>
                  )}
                </div>
                <h2 className="mt-1 font-display text-sm font-bold leading-snug text-white">
                  {formatFullCalendarDate(selectedDate, lang)}
                </h2>
                <div className="mt-0.5 text-[10.5px] text-slate-400">
                  {selectedWindowOpen
                    ? lang === 'id'
                      ? 'Bursa Transfer Terbuka'
                      : 'Transfer Window Open'
                    : lang === 'id'
                    ? 'Bursa Transfer Tertutup'
                    : 'Transfer Window Closed'}
                </div>
              </div>

              {/* Fixture Status Card OR Rest Day */}
              {selectedFixture ? (
                <div className="space-y-2 rounded-lg border border-[#1d63dc]/45 bg-[#10203E]/85 p-2.5">
                  <div className="truncate text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                    {resolveFixtureCompLabel(selectedFixture)}
                  </div>

                  {(() => {
                    const home = career.clubs[selectedFixture.homeClubId];
                    const away = career.clubs[selectedFixture.awayClubId];
                    if (!home || !away) return null;
                    return (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectClub(home.id)}
                          className="flex w-full items-center justify-between gap-2 text-left transition-colors hover:text-[#38BDF8]"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <ClubBadge
                              shortName={home.shortName}
                              primaryColor={home.primaryColor}
                              secondaryColor={home.secondaryColor}
                              size={20}
                            />
                            <span className="truncate text-xs font-bold text-white">{home.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-sm font-extrabold text-white tabular-nums">
                            {selectedFixture.played ? selectedFixture.homeGoals : '—'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onInspectClub(away.id)}
                          className="flex w-full items-center justify-between gap-2 text-left transition-colors hover:text-[#38BDF8]"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <ClubBadge
                              shortName={away.shortName}
                              primaryColor={away.primaryColor}
                              secondaryColor={away.secondaryColor}
                              size={20}
                            />
                            <span className="truncate text-xs font-bold text-white">{away.name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-sm font-extrabold text-white tabular-nums">
                            {selectedFixture.played ? selectedFixture.awayGoals : '—'}
                          </span>
                        </button>

                        {!selectedFixture.played && selectedDate <= career.currentDate && (
                          <button
                            type="button"
                            onClick={onLaunchMatch}
                            className="mt-1 flex h-8 w-full items-center justify-center gap-1.5 rounded bg-[#1d63dc] px-2.5 font-display text-[11px] font-bold text-white transition-colors hover:bg-[#256ee8]"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            <span>{tr(lang, TEXT.football.goToMatch)}</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="rounded-lg border border-slate-800 bg-[#08101E] p-2.5">
                  <div className="font-display text-xs font-bold text-slate-200">
                    {isSelectedTrainingCamp
                      ? lang === 'id'
                        ? 'Pemusatan Latihan (TC)'
                        : 'Training Camp'
                      : tr(lang, TEXT.infoHub.restDay)}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-400">
                    {isSelectedTrainingCamp
                      ? lang === 'id'
                        ? 'Skuad sedang menjalani program pemusatan latihan pramusim.'
                        : 'Squad is attending pre-season training camp.'
                      : lang === 'id'
                      ? 'Tidak ada jadwal pertandingan resmi pada tanggal ini.'
                      : 'No official club match scheduled on this date.'}
                  </p>
                </div>
              )}

              {/* Special Event Badges (FIFA / Deadline Day) */}
              {selectedFifa && (
                <div className="rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/10 p-2 text-[11px] text-sky-200">
                  <div className="flex items-center gap-1.5 font-semibold text-[#38BDF8]">
                    <Globe2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {lang === 'id' ? selectedFifa.labelId : selectedFifa.labelEn}
                    </span>
                  </div>
                </div>
              )}

              {selectedDeadline && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                    <Flame className="h-3.5 w-3.5 shrink-0" />
                    <span>Transfer Deadline Day</span>
                  </div>
                </div>
              )}

              {selectedDate > career.currentDate && onProcessToDate && (
                <button
                  type="button"
                  onClick={() => onProcessToDate(selectedDate)}
                  className="flex h-8 w-full items-center justify-center gap-1.5 rounded border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-2.5 text-[11px] font-bold text-[#38BDF8] transition-colors hover:bg-[#38BDF8]/20 whitespace-nowrap"
                >
                  <FastForward className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {lang === 'id' ? 'Lanjut ke Tanggal Ini' : 'Sim to This Date'}
                  </span>
                </button>
              )}
            </div>

            {/* Pinned Bottom Button: KEMBALI KE HARI INI */}
            <button
              type="button"
              onClick={jumpToToday}
              className="gt-pressable mt-1 flex h-8 shrink-0 w-full items-center justify-center gap-1.5 rounded bg-[#1d63dc] px-2.5 font-display text-[11px] font-bold tracking-wide text-white transition-colors hover:bg-[#256ee8] whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3 shrink-0" />
              <span>{tr(lang, TEXT.infoHub.backToToday)}</span>
            </button>
          </aside>

          {/* RIGHT MAIN AREA (lg:col-span-8 xl:col-span-9): Month Selector Tabs + 7-Column Calendar Grid */}
          <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0E172A] lg:col-span-8 xl:col-span-9">
            {/* Compact Month Selector Tabs Strip */}
            <div className="flex h-8 shrink-0 items-center gap-1 border-b border-slate-800 bg-[#0A1222] px-1.5">
              <button
                type="button"
                onClick={() => shiftSeasonYear(-1)}
                aria-label={lang === 'id' ? 'Tahun sebelumnya' : 'Previous year'}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-800 bg-[#0E172A] text-slate-300 hover:border-[#1d63dc] hover:text-white"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>

              <span className="shrink-0 px-1 font-mono text-[10px] font-bold text-slate-300 tabular-nums">
                {viewYear}
              </span>

              <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pr-1 no-scrollbar">
                {SEASON_MONTH_ORDER.map((mIdx) => {
                  const tabYear = mIdx >= 5 ? seasonStartYear : seasonStartYear + 1;
                  const isActiveMonth = viewMonth === mIdx && viewYear === tabYear;
                  const isCurrentMonth = mIdx === currentMonth && tabYear === currentYear;
                  return (
                    <button
                      key={`${tabYear}-${mIdx}`}
                      type="button"
                      onClick={() => {
                        setViewYear(tabYear);
                        setViewMonth(mIdx);
                      }}
                      className={`flex h-6 shrink-0 items-center gap-1 rounded px-2 font-display text-[10px] tracking-wider transition-colors whitespace-nowrap ${
                        isActiveMonth
                          ? 'bg-[#1d63dc] font-bold text-white'
                          : isCurrentMonth
                          ? 'border border-[#1d63dc]/60 bg-[#1d63dc]/15 font-bold text-[#38BDF8]'
                          : 'bg-[#111C31] font-semibold text-slate-300 hover:bg-[#192946] hover:text-white'
                      }`}
                    >
                      <span>{monthNamesUpper[mIdx]}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => shiftSeasonYear(1)}
                aria-label={lang === 'id' ? 'Tahun berikutnya' : 'Next year'}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-800 bg-[#0E172A] text-slate-300 hover:border-[#1d63dc] hover:text-white"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            {/* 7-Column Weekday Header Row (SENIN - MINGGU) */}
            <div className="grid shrink-0 grid-cols-7 border-b border-slate-800/90 bg-[#0B1426] text-center">
              {weekdays.map((wd) => (
                <div
                  key={wd}
                  className="truncate py-0.5 font-display text-[9px] font-bold tracking-wider text-slate-400 sm:text-[9.5px]"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* 7-Column Calendar Grid */}
            <div className="grid grid-cols-7 gap-1.5 p-2.5">
              {cells.map((cell) => {
                const fix = fixtureByDate[cell.iso];
                const isToday = cell.iso === career.currentDate;
                const isSel = cell.iso === selectedDate;
                const isFifa = Boolean(getFifaBreakForDate(cell.iso));
                const isDl = isDeadlineDayDate(cell.iso);
                const isCamp = Boolean(
                  career.preSeason?.trainingCamp &&
                    cell.iso >= career.preSeason.trainingCamp.startDate &&
                    cell.iso <= career.preSeason.trainingCamp.endDate,
                );
                const opp = fix
                  ? career.clubs[
                      fix.homeClubId === career.userClubId ? fix.awayClubId : fix.homeClubId
                    ]
                  : null;
                const isUserHome = fix ? fix.homeClubId === career.userClubId : false;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDate(cell.iso)}
                    className={`flex min-h-[68px] flex-col justify-between overflow-hidden rounded-lg border p-1.5 text-left text-xs transition-colors sm:min-h-[82px] sm:p-2 ${
                      isSel
                        ? 'border-[#38BDF8] bg-[#162848] ring-1 ring-[#38BDF8]/40'
                        : isToday
                        ? 'border-[#1d63dc] bg-[#1d63dc]/22'
                        : fix
                        ? 'border-slate-700/90 bg-[#111E35] hover:border-[#1d63dc]/70'
                        : cell.inMonth
                        ? 'border-slate-800/80 bg-[#0A1222] hover:border-slate-700'
                        : 'border-slate-900/70 bg-[#070D1A]/60 opacity-40'
                    }`}
                  >
                    {/* Top Row: Date number + HARI INI / FIFA / DL */}
                    <div className="flex w-full shrink-0 items-center justify-between gap-0.5">
                      <span
                        className={`font-mono text-[10px] leading-none tabular-nums ${
                          isToday
                            ? 'font-extrabold text-white'
                            : cell.inMonth
                            ? 'font-semibold text-slate-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {cell.day}
                      </span>

                      {isToday ? (
                        <span className="truncate rounded-sm bg-[#1d63dc] px-1 py-px font-display text-[7.5px] font-bold leading-none text-white">
                          {tr(lang, TEXT.infoHub.today)}
                        </span>
                      ) : (
                        <div className="flex items-center gap-0.5">
                          {isDl && (
                            <span className="font-mono text-[7.5px] font-bold leading-none text-amber-400">DL</span>
                          )}
                          {isFifa && !fix && (
                            <span className="font-mono text-[7.5px] font-bold leading-none text-[#38BDF8]">FIFA</span>
                          )}
                          {isCamp && !fix && (
                            <span className="font-mono text-[7.5px] font-bold leading-none text-emerald-400">TC</span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Bottom Row: Scheduled Match Opponent Badge + Short Name / Score */}
                    {fix && opp && (
                      <div className="mt-auto flex w-full min-w-0 items-center gap-1 overflow-hidden">
                        <ClubBadge
                          shortName={opp.shortName}
                          primaryColor={opp.primaryColor}
                          secondaryColor={opp.secondaryColor}
                          size={13}
                        />
                        <span
                          className={`min-w-0 flex-1 truncate font-mono text-[9px] font-bold leading-none ${
                            fix.played
                              ? 'text-slate-200'
                              : fix.isPreSeason || fix.cupId
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {opp.shortName}
                          {fix.played
                            ? ` ${isUserHome ? fix.homeGoals : fix.awayGoals}-${
                                isUserHome ? fix.awayGoals : fix.homeGoals
                              }`
                            : ''}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* MODE 2: SEASON SCHEDULE LIST */}
      {mode === 'SCHEDULE' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0E172A] lg:col-span-7">
            <div className="border-b border-slate-800 bg-[#0A1222] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white">
              {lang === 'id' ? 'Jadwal Pertandingan Mendatang' : 'Upcoming Fixtures'}
            </div>
            <div className="divide-y divide-slate-800/60 px-4">
              {upcomingFixtures.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {lang === 'id' ? 'Tidak ada jadwal mendatang.' : 'No upcoming fixtures.'}
                </div>
              ) : (
                upcomingFixtures.map((f) => {
                  const isHome = f.homeClubId === career.userClubId;
                  const opp = career.clubs[isHome ? f.awayClubId : f.homeClubId];
                  if (!opp) return null;
                  return (
                    <div key={f.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="w-16 shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatShortDayMonth(f.date, lang)}
                        </span>
                        <span
                          className={`w-7 shrink-0 font-mono text-[10px] font-bold ${
                            isHome ? 'text-[#10B981]' : 'text-[#38BDF8]'
                          }`}
                        >
                          {isHome ? (lang === 'id' ? 'KDG' : 'H') : lang === 'id' ? 'TDG' : 'A'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectClub(opp.id)}
                          className="flex min-w-0 items-center gap-1.5 text-left hover:text-[#38BDF8]"
                        >
                          <ClubBadge
                            shortName={opp.shortName}
                            primaryColor={opp.primaryColor}
                            secondaryColor={opp.secondaryColor}
                            size={18}
                          />
                          <span className="truncate font-semibold text-slate-100">{opp.name}</span>
                        </button>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                        {f.preSeasonKind === 'FRIENDLY'
                          ? tr(lang, TEXT.football.friendly)
                          : f.cupId && f.cupRound
                          ? getCupDisplayName(f.cupId, lang, career, true)
                          : `${lang === 'id' ? 'Pkn' : 'Wk'} ${f.week}`}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0E172A] lg:col-span-5">
            <div className="border-b border-slate-800 bg-[#0A1222] px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-white">
              {lang === 'id' ? 'Hasil Terakhir' : 'Recent Results'}
            </div>
            <div className="divide-y divide-slate-800/60 px-4">
              {recentFixtures.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {lang === 'id' ? 'Belum ada laga dimainkan.' : 'No matches played yet.'}
                </div>
              ) : (
                recentFixtures.map((f) => {
                  const isHome = f.homeClubId === career.userClubId;
                  const opp = career.clubs[isHome ? f.awayClubId : f.homeClubId];
                  const myG = isHome ? f.homeGoals : f.awayGoals;
                  const opG = isHome ? f.awayGoals : f.homeGoals;
                  const col =
                    myG > opG ? 'text-[#10B981]' : myG < opG ? 'text-red-400' : 'text-slate-300';
                  return (
                    <div key={f.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatCalendarDate(f.date, lang, false)}
                      </span>
                      <button
                        type="button"
                        onClick={() => opp && onInspectClub(opp.id)}
                        className="min-w-0 flex-1 truncate text-left font-semibold text-slate-200 hover:text-[#38BDF8]"
                      >
                        {isHome ? 'vs' : '@'} {opp?.name ?? '—'}
                      </button>
                      <span className={`shrink-0 font-mono font-bold tabular-nums ${col}`}>
                        {myG} - {opG}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* MODE 3: PRE-SEASON HUB (Preserved 100%) */}
      {mode === 'PRESEASON' && (
        <div>
          <PreSeasonHubPanel
            career={career}
            lang={lang}
            onBookTrainingCamp={(pkgId) => onBookTrainingCamp?.(pkgId) ?? {}}
            onScheduleFriendly={(oppId, date, isHome) =>
              onScheduleFriendly?.(oppId, date, isHome) ?? {}
            }
            onCancelFriendly={(fid) => onCancelFriendly?.(fid)}
            onSetPreSeasonFocus={onSetPreSeasonFocus}
            onAcceptPreSeasonInvitation={onAcceptPreSeasonInvitation}
            onDeclinePreSeasonInvitations={onDeclinePreSeasonInvitations}
            onAutoArrangeFriendlies={onAutoArrangeFriendlies}
            onInviteTrialist={onInviteTrialist}
            onReleaseTrialist={onReleaseTrialist}
            onToggleAcademyCallUp={onToggleAcademyCallUp}
            onInspectPlayer={onInspectPlayer}
            onStartNegotiation={onStartNegotiation}
            onLaunchMatch={onLaunchMatch}
            onInspectClub={onInspectClub}
          />
        </div>
      )}
    </div>
  );
};
