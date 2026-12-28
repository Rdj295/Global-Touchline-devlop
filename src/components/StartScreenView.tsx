import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  PlusCircle,
  FolderOpen,
  Upload,
  Trash2,
  ChevronRight,
  Clock,
  X,
  Trophy,
  Cloud,
  Award,
  Sparkles,
  Wallet,
  Calendar,
  UserCheck,
  Loader2,
  Database,
} from 'lucide-react';
import { CareerState, DisplayCurrency, Language } from '../types/game';
import { CareerSlotMeta } from '../engine/seasonEngine';
import { getGlobalTop25HallOfFame } from '../engine/careerManagerEngine';
import {
  CURRENCY_META,
  formatCalendarDate,
  formatMoney,
  TIER_LABELS,
} from '../i18n/translations';
import { ClubBadge } from './ClubBadge';
import {
  CompetitionEmblemSvg,
  GlobalTouchlineCrest,
  OFFICIAL_COMPETITIONS,
  OfficialLicenseStrip,
} from './CinematicSplashIntro';

interface StartScreenViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  currency: DisplayCurrency;
  onChangeCurrency: (currency: DisplayCurrency) => void;
  savedCareers: CareerSlotMeta[];
  onContinueCareer: (careerId: string) => void;
  onStartNewCareerWizard: () => void;
  onLoadCareer: (careerId: string) => void;
  onDeleteCareer: (careerId: string) => void;
  onImportCareer: (career: CareerState) => void;
  onOpenCloudSave?: () => void;
  onOpenDatabaseManager?: () => void;
  cloudUserName?: string | null;
  onReplayIntro?: () => void;
  isLoadingCareer?: boolean;
  loadingCareerId?: string | null;
}

const CURRENCIES: DisplayCurrency[] = ['EUR', 'GBP', 'USD', 'IDR'];
const MAX_LOCAL_SLOTS = 6;

function formatRelativeSaved(iso: string, lang: Language): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (diffMin < 1) return lang === 'id' ? 'Baru saja' : 'Just now';
  if (diffMin < 60) return lang === 'id' ? `${diffMin} mnt lalu` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'id' ? `${diffHr} jam lalu` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return lang === 'id' ? `${diffDay} hari lalu` : `${diffDay}d ago`;
}

function fallbackShortName(clubName: string): string {
  const words = clubName.trim().split(/\s+/);
  if (words.length >= 2) return (words[0].slice(0, 2) + words[1][0]).toUpperCase();
  return clubName.slice(0, 3).toUpperCase();
}

export const StartScreenView: React.FC<StartScreenViewProps> = ({
  lang,
  onChangeLang,
  currency,
  onChangeCurrency,
  savedCareers,
  onContinueCareer,
  onStartNewCareerWizard,
  onLoadCareer,
  onDeleteCareer,
  onImportCareer,
  onOpenCloudSave,
  onOpenDatabaseManager,
  cloudUserName,
  onReplayIntro,
  isLoadingCareer = false,
  loadingCareerId = null,
}) => {
  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const [hallOfFameOpen, setHallOfFameOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const latestSave = savedCareers[0] ?? null;

  const hallOfFameList = useMemo(
    () => getGlobalTop25HallOfFame(savedCareers),
    [savedCareers],
  );

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as CareerState;
        if (!parsed.clubs || !parsed.players || !parsed.userClubId) {
          throw new Error('Invalid career file');
        }
        onImportCareer(parsed);
      } catch {
        setImportError(
          lang === 'id'
            ? 'File JSON karier tidak valid atau rusak.'
            : 'Invalid or corrupted career JSON file.',
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const latestMoneyValue =
    latestSave?.transferBudget !== undefined
      ? latestSave.transferBudget
      : latestSave?.balance;

  const latestMoneyLabel =
    latestSave?.transferBudget !== undefined
      ? lang === 'id'
        ? 'Anggaran Transfer'
        : 'Transfer Budget'
      : lang === 'id'
      ? 'Kas Klub'
      : 'Club Balance';

  return (
    <div className="relative flex min-h-screen w-full max-w-[100vw] flex-col overflow-x-hidden bg-[#060B14] text-slate-100">
      {/* Atmospheric Stadium Night Backdrop (Pure CSS + Inline SVG — instant offline load) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Deep stadium night sky & horizon glow */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 55% at 50% -10%, rgba(16,185,129,0.20) 0%, rgba(14,32,61,0.52) 42%, rgba(6,11,20,0.98) 82%)',
          }}
        />
        <div
          className="animate-gt-floodlight absolute -top-28 left-[14%] h-[360px] w-[360px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(56,189,248,0.20) 0%, rgba(56,189,248,0) 70%)',
          }}
        />
        <div
          className="animate-gt-floodlight absolute -top-24 right-[12%] h-[380px] w-[380px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(16,185,129,0) 70%)',
            animationDelay: '1.6s',
          }}
        />

        {/* Stadium Floodlight Beams & Subtle Tactical Pitch Grid SVG */}
        <svg
          className="absolute inset-0 h-full w-full opacity-35"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="menuBeamLeft" x1="140" y1="0" x2="620" y2="740" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="menuBeamRight" x1="1300" y1="0" x2="820" y2="740" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="pitchFade" x1="720" y1="360" x2="720" y2="900" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0" />
              <stop offset="45%" stopColor="#10B981" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.06" />
            </linearGradient>
          </defs>

          {/* Floodlight cones */}
          <polygon points="0,0 320,0 740,860 180,860" fill="url(#menuBeamLeft)" />
          <polygon points="1440,0 1120,0 700,860 1260,860" fill="url(#menuBeamRight)" />

          {/* Perspective stadium pitch grid at bottom half */}
          <g stroke="url(#pitchFade)" strokeWidth="1.2">
            <line x1="120" y1="540" x2="1320" y2="540" />
            <line x1="40" y1="680" x2="1400" y2="680" />
            <line x1="720" y1="450" x2="720" y2="900" />
            <line x1="460" y1="450" x2="260" y2="900" />
            <line x1="980" y1="450" x2="1180" y2="900" />
            <ellipse cx="720" cy="680" rx="180" ry="52" />
            <path d="M220 450 H1220 L1410 900 H30 Z" />
          </g>
        </svg>

        {/* Subtle vignette for contrast */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,11,20,0.45) 0%, rgba(6,11,20,0.18) 38%, rgba(6,11,20,0.88) 100%)',
          }}
        />
      </div>

      {/* Hidden JSON Import Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* COMPACT BROADCAST TOP BAR */}
      <header className="relative z-20 flex h-12 shrink-0 items-center border-b border-slate-800/70 bg-[#060B14]/80 backdrop-blur-md sm:h-14">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-1.5 px-3 sm:gap-2 sm:px-5">
          {/* Left: Metallic Shield Crest + GLOBAL TOUCHLINE Wordmark */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <GlobalTouchlineCrest
              size={30}
              className="h-7 w-7 shrink-0 drop-shadow-[0_0_12px_rgba(16,185,129,0.35)] sm:h-10 sm:w-10"
            />
            <div className="min-w-0 leading-none">
              <div className="truncate font-display text-[11px] font-extrabold uppercase tracking-[0.08em] text-white sm:text-base sm:tracking-[0.12em]">
                GLOBAL TOUCHLINE
              </div>
              <div className="mt-1 hidden items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400 sm:flex">
                <span>MANAGER EDITION</span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400">2026/27</span>
              </div>
            </div>
          </div>

          {/* Right: Currency Toggle + Language Toggle + Compact Replay Intro */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {/* Currency selector */}
            <div
              className="flex items-center rounded-lg border border-slate-800 bg-slate-900/85 p-0.5"
              role="group"
              aria-label={lang === 'id' ? 'Mata uang' : 'Currency'}
            >
              {CURRENCIES.map((cur) => {
                const active = currency === cur;
                return (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => onChangeCurrency(cur)}
                    title={CURRENCY_META[cur].label}
                    className={`rounded-md px-1.5 py-1 text-[10px] font-bold transition-colors sm:px-2 sm:text-[11px] ${
                      active
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {CURRENCY_META[cur].symbol}
                  </button>
                );
              })}
            </div>

            {/* Language selector */}
            <div
              className="flex items-center rounded-lg border border-slate-800 bg-slate-900/85 p-0.5"
              role="group"
              aria-label={lang === 'id' ? 'Bahasa' : 'Language'}
            >
              {(['id', 'en'] as Language[]).map((code) => {
                const active = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onChangeLang(code)}
                    className={`rounded-md px-1.5 py-1 text-[10px] font-bold uppercase transition-colors sm:px-2 sm:text-[11px] ${
                      active
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>

            {/* Replay Splash Intro Button */}
            {onReplayIntro && (
              <button
                type="button"
                onClick={onReplayIntro}
                title={lang === 'id' ? 'Putar ulang intro' : 'Replay splash intro'}
                className="gt-pressable flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/85 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 sm:px-2.5 sm:py-1.5 sm:text-[11px]"
              >
                <Play className="h-2.5 w-2.5 fill-current sm:h-3 sm:w-3" />
                <span>Intro</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* MAIN ABOVE-THE-FOLD BROADCAST CONTENT */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-3 py-5 sm:px-5 sm:py-6 lg:py-8">
        <div className="grid w-full grid-cols-1 items-stretch gap-4 lg:grid-cols-12 lg:items-center lg:gap-6">
          {/* LEFT COLUMN (lg:col-span-7): Hero Continue Career / Start Card */}
          <div className="flex flex-col justify-center gap-3 lg:col-span-7 lg:gap-4">
            {/* HERO "KARIER TERAKHIR" (CONTINUE CAREER) GLASSMORPHIC BROADCAST CARD */}
            {latestSave ? (
              <section className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-4 shadow-2xl backdrop-blur-md sm:p-5 lg:p-6">
                {/* Top broadcast emerald accent bar */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 via-sky-400 to-transparent" />
                <div
                  className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-20 blur-2xl"
                  style={{ background: latestSave.primaryColor ?? '#10B981' }}
                />

                <div className="relative flex flex-col gap-2.5 lg:gap-4">
                  {/* Card Header Row */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-emerald-400">
                      {lang === 'id' ? 'Karier Terakhir' : 'Latest Career'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {formatRelativeSaved(latestSave.savedAt, lang)}
                    </span>
                  </div>

                  {/* Club Identity + Manager Info */}
                  <div className="flex items-center gap-3">
                    <ClubBadge
                      shortName={latestSave.shortName ?? fallbackShortName(latestSave.clubName)}
                      primaryColor={latestSave.primaryColor ?? '#10B981'}
                      secondaryColor={latestSave.secondaryColor ?? '#E2E8F0'}
                      size={44}
                    />
                    <div className="min-w-0 flex-1">
                      <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-white lg:text-2xl">
                        {latestSave.clubName}
                      </h1>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 lg:text-xs">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-100">
                          <UserCheck className="h-3 w-3 text-emerald-400" />
                          {latestSave.managerName}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-emerald-300">
                          {latestSave.managerReputation !== undefined
                            ? `REP ${latestSave.managerReputation}`
                            : lang === 'id'
                            ? 'LISENSI PRO'
                            : 'PRO LICENSE'}
                        </span>
                        <span className="truncate text-[10.5px] text-slate-400">
                          · {latestSave.leagueName ?? TIER_LABELS[latestSave.tier][lang]}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Matchweek, Calendar Date & Budget Telemetry Grid */}
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800/90 bg-[#070D1A]/75 p-2 lg:gap-2 lg:p-3">
                    <div className="min-w-0">
                      <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                        {lang === 'id' ? 'Musim' : 'Season'}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] font-bold tabular-nums text-white lg:text-sm">
                        S{latestSave.season} • {lang === 'id' ? `P${latestSave.week}` : `MW ${latestSave.week}`}
                      </div>
                    </div>
                    <div className="min-w-0 border-x border-slate-800/80 px-1.5 lg:px-2">
                      <div className="flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                        <Calendar className="h-2.5 w-2.5 shrink-0 text-sky-400" />
                        <span className="truncate">{lang === 'id' ? 'Tanggal' : 'Date'}</span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] font-semibold tabular-nums text-slate-200 lg:text-sm">
                        {latestSave.currentDate
                          ? formatCalendarDate(latestSave.currentDate, lang)
                          : `W${latestSave.week}`}
                      </div>
                    </div>
                    <div className="min-w-0 pl-1">
                      <div className="flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                        <Wallet className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
                        <span className="truncate">{latestMoneyLabel}</span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[11px] font-bold tabular-nums text-emerald-300 lg:text-sm">
                        {latestMoneyValue !== undefined
                          ? formatMoney(latestMoneyValue, lang, currency)
                          : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Primary Emerald CTA */}
                  <button
                    type="button"
                    disabled={isLoadingCareer}
                    onClick={() => onContinueCareer(latestSave.id)}
                    className={`gt-pressable flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-display text-xs font-extrabold uppercase tracking-[0.1em] text-slate-950 shadow-[0_6px_22px_rgba(16,185,129,0.32)] transition-all lg:min-h-[48px] lg:text-base ${
                      isLoadingCareer
                        ? 'cursor-wait bg-emerald-400/90 opacity-95'
                        : 'bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300'
                    }`}
                  >
                    {isLoadingCareer ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-slate-950" />
                        <span>
                          {lang === 'id' ? 'Memuat Skuad & Jadwal...' : 'Loading Squad & Fixtures...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-slate-950" />
                        <span>{lang === 'id' ? 'LANJUTKAN KARIER' : 'CONTINUE CAREER'}</span>
                      </>
                    )}
                  </button>
                </div>
              </section>
            ) : (
              /* FIRST-TIME HERO BROADCAST CARD (NO SAVES YET) */
              <section className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-5 shadow-2xl backdrop-blur-md lg:p-6">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 via-sky-400 to-transparent" />
                <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-emerald-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'MUSIM 2026/27 SIAP DIMULAI' : '2026/27 SEASON READY'}</span>
                </div>
                <h1 className="mt-1.5 font-display text-xl font-extrabold tracking-tight text-white lg:text-3xl">
                  {lang === 'id' ? 'Ambil Kendali Touchline Dunia' : 'Take Command of the Global Touchline'}
                </h1>
                <p className="mt-1 text-xs text-slate-300 lg:text-sm">
                  {lang === 'id'
                    ? '18 Negara · Promosi & Degradasi · FIFA Club World Cup'
                    : '18 Nations · Promotion & Relegation · FIFA Club World Cup'}
                </p>
                <button
                  type="button"
                  onClick={onStartNewCareerWizard}
                  className="gt-pressable mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-5 py-2.5 font-display text-xs font-extrabold uppercase tracking-[0.1em] text-slate-950 shadow-[0_8px_28px_rgba(16,185,129,0.35)] hover:from-emerald-400 hover:to-emerald-300 lg:mt-5 lg:min-h-[48px] lg:text-sm"
                >
                  <Play className="h-4 w-4 fill-slate-950" />
                  <span>{lang === 'id' ? 'MULAI KARIER BARU' : 'START NEW CAREER'}</span>
                </button>
              </section>
            )}

            {/* Official Competitions Strip (visible on tall desktop under Hero) */}
            <div className="hidden rounded-2xl border border-slate-800/90 bg-slate-900/72 p-3.5 backdrop-blur-md lg:block">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-slate-200">
                  {lang === 'id' ? 'Kompetisi & Mitra FIFA' : 'FIFA & League Showcase'}
                </span>
                <span className="font-mono text-[10px] font-bold text-emerald-400">
                  18 NATIONS
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {OFFICIAL_COMPETITIONS.slice(0, 8).map((comp) => (
                  <div
                    key={comp.id}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-800/80 bg-[#070D1A]/65 px-2 py-1.5"
                  >
                    <CompetitionEmblemSvg id={comp.id} size={16} />
                    <span className="truncate text-[10.5px] font-semibold text-slate-200">
                      {comp.shortLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (lg:col-span-5): Action Hub */}
          <div className="flex flex-col justify-center gap-2.5 lg:col-span-5 lg:gap-3">
            {/* ACTION 1: + KARIER BARU */}
            <button
              type="button"
              onClick={onStartNewCareerWizard}
              className="gt-pressable group relative flex min-h-[54px] w-full items-center justify-between gap-2.5 overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/80 px-3.5 py-2.5 text-left backdrop-blur-md transition-colors hover:border-emerald-500/45 hover:bg-slate-900/95 lg:min-h-[66px] lg:rounded-2xl lg:px-4"
            >
              <svg
                className="pointer-events-none absolute right-0 top-0 h-full w-36 opacity-15 transition-opacity group-hover:opacity-25"
                viewBox="0 0 180 80"
                fill="none"
                aria-hidden="true"
              >
                <rect x="20" y="6" width="154" height="68" rx="4" stroke="#10B981" strokeWidth="1.2" />
                <line x1="97" y1="6" x2="97" y2="74" stroke="#10B981" strokeWidth="1.2" />
                <circle cx="97" cy="40" r="16" stroke="#10B981" strokeWidth="1.2" />
                <rect x="140" y="22" width="34" height="36" stroke="#38BDF8" strokeWidth="1.2" />
              </svg>

              <div className="relative flex min-w-0 items-center gap-2.5 lg:gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 transition-colors group-hover:bg-emerald-500 group-hover:text-slate-950 lg:h-11 lg:w-11 lg:rounded-xl">
                  <PlusCircle className="h-4 w-4 lg:h-5 lg:w-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xs font-extrabold uppercase tracking-[0.08em] text-white lg:text-sm">
                    {lang === 'id' ? '+ KARIER BARU' : '+ NEW CAREER'}
                  </div>
                  <div className="mt-0.5 truncate text-[10.5px] text-slate-400">
                    {lang === 'id'
                      ? '18 Negara · 36 Liga · FIFA Club World Cup'
                      : '18 Nations · 36 Leagues · Club World Cup'}
                  </div>
                </div>
              </div>
              <ChevronRight className="relative h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-400" />
            </button>

            {/* ACTION 2: 2-COLUMN COMPACT ROW — Muat Save + Hall of Fame */}
            <div className="grid grid-cols-2 gap-2 lg:gap-2.5">
              <button
                type="button"
                onClick={() => setLoadModalOpen(true)}
                className="gt-pressable group flex min-h-[52px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-left backdrop-blur-md hover:border-sky-500/40 hover:bg-slate-900/90 lg:min-h-[60px] lg:gap-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/25 bg-sky-500/10 text-sky-400 lg:h-9 lg:w-9">
                  <FolderOpen className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-xs font-bold text-white">
                    {lang === 'id' ? 'Muat Save' : 'Load Save'}
                  </div>
                  <div className="font-mono text-[10.5px] font-semibold tabular-nums text-sky-400">
                    ({savedCareers.length}/{MAX_LOCAL_SLOTS})
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setHallOfFameOpen(true)}
                className="gt-pressable group flex min-h-[52px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-left backdrop-blur-md hover:border-amber-500/40 hover:bg-slate-900/90 lg:min-h-[60px] lg:gap-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-400 lg:h-9 lg:w-9">
                  <Trophy className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-xs font-bold text-white">
                    Hall of Fame
                  </div>
                  <div className="truncate text-[10.5px] text-amber-300/90">
                    {lang === 'id' ? 'Top 25 Manajer' : 'Top 25 Managers'}
                  </div>
                </div>
              </button>
            </div>

            {/* ACTION 3: UTILITY ROW — Cloud Save + Import JSON */}
            <div className="grid grid-cols-2 gap-2 lg:gap-2.5">
              {onOpenCloudSave && (
                <button
                  type="button"
                  onClick={onOpenCloudSave}
                  className="gt-pressable flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/65 px-2.5 py-2 text-[11px] font-semibold text-slate-300 backdrop-blur-sm hover:border-sky-500/35 hover:text-white"
                >
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span className="truncate">
                    {cloudUserName ? `Cloud · ${cloudUserName.split(' ')[0]}` : 'Cloud Save'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`gt-pressable flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/65 px-2.5 py-2 text-[11px] font-semibold text-slate-300 backdrop-blur-sm hover:border-emerald-500/35 hover:text-white ${
                  !onOpenCloudSave ? 'col-span-2' : ''
                }`}
              >
                <Upload className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">
                  {lang === 'id' ? 'Impor .JSON' : 'Import .JSON'}
                </span>
              </button>

              {onOpenDatabaseManager && (
                <button
                  type="button"
                  onClick={onOpenDatabaseManager}
                  className="gt-pressable col-span-2 flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-slate-900/75 px-3 py-2 text-[11.5px] font-semibold text-emerald-300 backdrop-blur-sm hover:border-emerald-400 hover:text-white"
                >
                  <Database className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate">
                    {lang === 'id'
                      ? 'Database Pemain Asli & Media (Foto/Logo)'
                      : 'Real-Player Database & Media (Photos/Logos)'}
                  </span>
                </button>
              )}
            </div>

            {importError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300">
                {importError}
              </div>
            )}

            {/* Hall of Fame Top 3 Broadcast Preview (Desktop tall viewports) */}
            <div className="hidden rounded-2xl border border-slate-800/90 bg-slate-900/72 p-3.5 backdrop-blur-md lg:block">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-400" />
                  <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-slate-200">
                    {lang === 'id' ? 'Hall of Fame Dunia' : 'World Hall of Fame'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setHallOfFameOpen(true)}
                  className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300"
                >
                  {lang === 'id' ? 'Lihat Top 25 →' : 'View Top 25 →'}
                </button>
              </div>
              <div className="space-y-1.5">
                {hallOfFameList.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#070D1A]/70 px-2.5 py-1.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[10px] font-bold ${
                          m.rank === 1
                            ? 'bg-amber-400/20 text-amber-300'
                            : m.rank === 2
                            ? 'bg-slate-300/15 text-slate-200'
                            : 'bg-orange-400/15 text-orange-300'
                        }`}
                      >
                        #{m.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">{m.name}</div>
                        <div className="truncate text-[10px] text-slate-400">{m.clubLabel}</div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] font-bold tabular-nums text-amber-300">
                      {m.trophies} · {m.points.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* OFFICIAL LEAGUE & FIFA LICENSE STRIP FOOTER */}
      <div className="shrink-0">
        <OfficialLicenseStrip lang={lang} />
      </div>

      {/* SAVE MANAGER MODAL (MUAT SAVE) */}
      {loadModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => {
            setLoadModalOpen(false);
            setConfirmDeleteId(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-gt-enter flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-700/80 bg-[#0B1221] shadow-2xl sm:max-w-xl sm:rounded-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2.5">
                <FolderOpen className="h-4 w-4 text-sky-400" />
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-white sm:text-base">
                  {lang === 'id'
                    ? `Muat Save Lokal (${savedCareers.length}/${MAX_LOCAL_SLOTS})`
                    : `Load Local Save (${savedCareers.length}/${MAX_LOCAL_SLOTS})`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoadModalOpen(false);
                  setConfirmDeleteId(null);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
                aria-label={lang === 'id' ? 'Tutup' : 'Close'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4 sm:p-5">
              {savedCareers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 px-4 py-10 text-center">
                  <p className="text-sm font-semibold text-slate-300">
                    {lang === 'id' ? 'Belum ada karier tersimpan.' : 'No saved careers yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLoadModalOpen(false);
                      onStartNewCareerWizard();
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    <PlusCircle className="h-4 w-4" />
                    {lang === 'id' ? 'Buat Karier Baru' : 'Start New Career'}
                  </button>
                </div>
              ) : (
                savedCareers.map((slot) => {
                  const isDeleting = confirmDeleteId === slot.id;
                  return (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 transition-colors hover:border-slate-700"
                    >
                      <div className="flex items-center gap-3">
                        <ClubBadge
                          shortName={slot.shortName ?? fallbackShortName(slot.clubName)}
                          primaryColor={slot.primaryColor ?? '#10B981'}
                          secondaryColor={slot.secondaryColor ?? '#E2E8F0'}
                          size={40}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-sm font-bold text-white">
                            {slot.clubName}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                            <span className="font-medium text-slate-200">{slot.managerName}</span>
                            <span>•</span>
                            <span className="font-mono tabular-nums">
                              S{slot.season} W{slot.week}
                            </span>
                            {slot.balance !== undefined && (
                              <>
                                <span>•</span>
                                <span className="font-mono tabular-nums text-emerald-400">
                                  {formatMoney(slot.transferBudget ?? slot.balance, lang, currency)}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            {slot.leagueName ?? TIER_LABELS[slot.tier][lang]} •{' '}
                            {formatRelativeSaved(slot.savedAt, lang)}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isLoadingCareer}
                            onClick={() => {
                              setLoadModalOpen(false);
                              onLoadCareer(slot.id);
                            }}
                            className={`gt-pressable flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-slate-950 ${
                              isLoadingCareer
                                ? 'cursor-wait bg-emerald-400/80'
                                : 'bg-emerald-500 hover:bg-emerald-400'
                            }`}
                          >
                            {isLoadingCareer && loadingCareerId === slot.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Play className="h-3.5 w-3.5 fill-current" />
                            )}
                            <span>
                              {isLoadingCareer && loadingCareerId === slot.id
                                ? lang === 'id'
                                  ? 'Memuat...'
                                  : 'Loading...'
                                : lang === 'id'
                                ? 'Muat'
                                : 'Load'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(isDeleting ? null : slot.id)
                            }
                            aria-label={lang === 'id' ? 'Hapus save' : 'Delete save'}
                            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-slate-950/70 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {isDeleting && (
                        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2">
                          <span className="text-[11px] font-medium text-rose-200">
                            {lang === 'id'
                              ? 'Hapus permanen karier ini?'
                              : 'Permanently delete this career?'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300"
                            >
                              {lang === 'id' ? 'Batal' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteCareer(slot.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-400"
                            >
                              {lang === 'id' ? 'Hapus' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TOP 25 WORLD MANAGERS HALL OF FAME MODAL */}
      {hallOfFameOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setHallOfFameOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-gt-enter flex h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl border border-amber-500/30 bg-[#0B1221] shadow-2xl sm:h-auto sm:max-h-[85vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-gradient-to-r from-amber-500/10 via-slate-900 to-slate-900 px-4 py-3.5 sm:px-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-400">
                  <Trophy className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-white sm:text-base">
                    {lang === 'id'
                      ? 'Hall of Fame — Top 25 Manajer Dunia'
                      : 'Hall of Fame — Top 25 World Managers'}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Peringkat berdasarkan trofi, kemenangan & reputasi internasional'
                      : 'Ranked by major trophies, career wins & global reputation'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHallOfFameOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
                aria-label={lang === 'id' ? 'Tutup' : 'Close'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4">
              <div className="space-y-1.5">
                {hallOfFameList.map((entry) => {
                  const medalClass =
                    entry.rank === 1
                      ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/45'
                      : entry.rank === 2
                      ? 'bg-slate-200/15 text-slate-100 ring-1 ring-slate-300/35'
                      : entry.rank === 3
                      ? 'bg-orange-400/15 text-orange-300 ring-1 ring-orange-400/35'
                      : 'bg-slate-800/80 text-slate-400';

                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 ${
                        entry.isUser
                          ? 'border-emerald-500/45 bg-emerald-500/10'
                          : 'border-slate-800/80 bg-slate-900/65'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${medalClass}`}
                        >
                          {entry.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-white sm:text-sm">
                              {entry.name}
                            </span>
                            {entry.isUser && (
                              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                                {lang === 'id' ? 'Anda' : 'You'}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {entry.clubLabel}
                            {entry.nationality ? ` • ${entry.nationality}` : ''}
                            {entry.tacticalStyle ? ` • ${entry.tacticalStyle}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 font-mono text-right">
                        <div className="hidden sm:block">
                          <div className="text-[11px] font-semibold tabular-nums text-slate-200">
                            {entry.wins}W ({entry.winRatePct}%)
                          </div>
                          <div className="text-[10px] tabular-nums text-slate-500">
                            REP {entry.reputation}
                          </div>
                        </div>
                        <div className="min-w-[66px]">
                          <div className="text-xs font-bold tabular-nums text-amber-300">
                            {entry.trophies} 🏆
                          </div>
                          <div className="text-[10px] font-semibold tabular-nums text-emerald-400">
                            {entry.points.toLocaleString()} pts
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
