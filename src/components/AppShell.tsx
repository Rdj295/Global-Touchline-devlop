import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Compass,
  PlayCircle,
  BarChart3,
  Sparkles,
  ArrowLeftRight,
  TrendingUp,
  Wallet,
  Trophy,
  Download,
  LogOut,
  Save,
  Menu,
  X,
  UserCog,
  RefreshCw,
  Mic,
  Flame,
  HeartPulse,
  Briefcase,
  Search,
  Cloud,
  Settings,
  ChevronDown,
  Play,
  AlertTriangle,
  FastForward,
  Mail,
  Newspaper,
  MonitorSmartphone,
} from 'lucide-react';
import { ActiveNavTab, CareerState, DisplayCurrency, Language } from '../types/game';
import {
  CURRENCY_META,
  formatFullCalendarDate,
  formatShortDayMonth,
  formatMoney,
  formatWeeklyWage,
  TEXT,
  TIER_LABELS,
  tr,
} from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';
import { resolveMediaChannelForArticle } from '../data/mediaChannels';
import { getCoachPortraitSrc } from '../data/visualAssets';
import { addDaysISO } from '../engine/fmEngine';
import { getUrgentManagerItems, getUserNextFixture, isSeasonComplete } from '../engine/seasonEngine';
import { ClubBadge } from './ClubBadge';
import { LeagueLogo, NationFlag } from './MediaVisuals';
import { DisplaySettingsModal } from './DisplaySettingsModal';
import { Database as DatabaseIcon } from 'lucide-react';

export type SaveStatus = 'idle' | 'saving' | 'saved_local' | 'syncing_cloud' | 'synced_cloud' | 'error';

const CURRENCIES: DisplayCurrency[] = ['EUR', 'GBP', 'USD', 'IDR'];

interface AppShellProps {
  career: CareerState;
  lang: Language;
  currency: DisplayCurrency;
  activeTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  onChangeLang: (lang: Language) => void;
  onChangeCurrency: (currency: DisplayCurrency) => void;
  onPrimaryAction: () => void;
  onAdvanceOneDay?: () => void;
  onAdvanceMultiDay?: (targetDateISO?: string) => void;
  onOpenNewsTicker?: () => void;
  isAdvancing?: boolean;
  onOpenPressConference?: () => void;
  onToggleInGameEditor?: () => void;
  onOpenInGameEditor?: () => void;
  onOpenSearch?: () => void;
  onOpenCloudSave?: () => void;
  onOpenDatabaseManager?: () => void;
  cloudUserEmail?: string | null;
  onSaveNow: () => void;
  onExportJson: () => void;
  onResetToDb2027: () => void;
  onSanitizeLegacyNames?: () => { renamedCount: number; messageId: string; messageEn: string };
  onExitToMenu: () => void;
  justSaved: boolean;
  saveStatus?: SaveStatus;
  isMatchFullTime?: boolean;
  children: React.ReactNode;
}

const NAV_GROUPS: Array<{
  titleId: string;
  titleEn: string;
  items: Array<{ id: ActiveNavTab; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    titleId: 'Beranda & Informasi',
    titleEn: 'Home & Info',
    items: [
      { id: 'hub', icon: LayoutDashboard },
      { id: 'inbox', icon: Mail },
      { id: 'calendar', icon: CalendarDays },
      { id: 'competitions', icon: Trophy },
      { id: 'analytics', icon: BarChart3 },
      { id: 'matchday', icon: PlayCircle },
    ],
  },
  {
    titleId: 'Tim & Skuad',
    titleEn: 'Team & Squad',
    items: [
      { id: 'squad', icon: Users },
      { id: 'tactics', icon: Compass },
      { id: 'medical', icon: HeartPulse },
      { id: 'development', icon: TrendingUp },
    ],
  },
  {
    titleId: 'Pasar & Scout',
    titleEn: 'Market & Scout',
    items: [
      { id: 'transfers', icon: ArrowLeftRight },
      { id: 'scouting', icon: Sparkles },
    ],
  },
  {
    titleId: 'Klub & Manajemen',
    titleEn: 'Club & Management',
    items: [
      { id: 'board', icon: Briefcase },
      { id: 'finances', icon: Wallet },
      { id: 'staff', icon: UserCog },
    ],
  },
];

export const AppShell: React.FC<AppShellProps> = ({
  career,
  lang,
  currency,
  activeTab,
  onSelectTab,
  onChangeLang,
  onChangeCurrency,
  onPrimaryAction,
  onAdvanceOneDay,
  onAdvanceMultiDay,
  onOpenNewsTicker,
  isAdvancing = false,
  onOpenPressConference,
  onOpenSearch,
  onOpenCloudSave,
  onOpenDatabaseManager,
  cloudUserEmail,
  onSaveNow,
  onExportJson,
  onResetToDb2027,
  onSanitizeLegacyNames,
  onExitToMenu,
  justSaved,
  saveStatus = 'idle',
  isMatchFullTime = false,
  children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [utilitiesOpen, setUtilitiesOpen] = useState(false);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [sanitizeModalOpen, setSanitizeModalOpen] = useState(false);
  const [sanitizeResult, setSanitizeResult] = useState<{
    renamedCount: number;
    messageId: string;
    messageEn: string;
  } | null>(null);
  const [advanceMenuOpen, setAdvanceMenuOpen] = useState(false);

  const advanceMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (advanceMenuRef.current && !advanceMenuRef.current.contains(e.target as Node)) {
        setAdvanceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const closeDrawer = () => {
    setDrawerOpen(false);
  };

  const userClub = career.clubs[career.userClubId];
  const userLeagueShort = userClub.worldLeagueId
    ? getLeagueMeta(userClub.worldLeagueId).shortName
    : TIER_LABELS[userClub.tier].short;
  const nextFix = getUserNextFixture(career);
  const seasonOver = isSeasonComplete(career);
  const unreadCount = career.inbox.filter((m) => !m.read).length;
  const pendingOffersCount = (career.incomingOffers ?? []).filter((o) => o.status === 'PENDING').length;
  const activeScoutsCount =
    (career.scoutAssignments ?? []).length + (career.regionalScoutAssignments ?? []).length;
  const injuredSquadCount = Object.values(career.players).filter(
    (p) =>
      p.clubId === career.userClubId &&
      !p.isAcademy &&
      (p.injuryDays > 0 || Boolean(p.injured) || (p.concussionProtocolDays ?? 0) > 0),
  ).length;
  const isMatchdayToday = Boolean(nextFix && nextFix.date <= career.currentDate);
  const hasPendingPress = Boolean(career.activePressConference && !career.activePressConference.completed);
  const urgentItems = getUrgentManagerItems(career);
  const blockingUrgentCount = urgentItems.filter((u) => u.blocking).length;
  const mustRespondNow =
    !(activeTab === 'matchday' && isMatchFullTime) && !seasonOver && blockingUrgentCount > 0;

  const weeklyWageBill = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.clubId === userClub.id &&
            !(p.isLoanedOut && p.loanedFromClubId === userClub.id),
        )
        .reduce((sum, p) => sum + (p.wageWeekly ?? 0), 0),
    [career.players, userClub.id],
  );

  const latestNewsHeadline = useMemo(() => {
    const topNews = career.newsFeed?.[0];
    if (topNews) {
      const { channel } = resolveMediaChannelForArticle(topNews);
      const title = lang === 'id' ? topNews.titleId : topNews.titleEn;
      return `${channel.name} · ${title}`;
    }
    const topInbox = career.inbox?.[0];
    if (topInbox) {
      return lang === 'id' ? topInbox.titleId : topInbox.titleEn;
    }
    if (nextFix) {
      const home = career.clubs[nextFix.homeClubId]?.shortName ?? 'HOME';
      const away = career.clubs[nextFix.awayClubId]?.shortName ?? 'AWAY';
      return lang === 'id'
        ? `Pertandingan berikutnya: ${home} vs ${away}`
        : `Next fixture: ${home} vs ${away}`;
    }
    return lang === 'id'
      ? `Selamat datang di ${userClub.name} — Musim ${career.season}`
      : `Welcome to ${userClub.name} — Season ${career.season}`;
  }, [career.newsFeed, career.inbox, career.clubs, career.season, nextFix, userClub.name, lang]);

  const handlePrimaryCta = () => {
    setAdvanceMenuOpen(false);
    if (activeTab === 'matchday' && isMatchFullTime) {
      onPrimaryAction();
      return;
    }
    if (seasonOver || mustRespondNow || isMatchdayToday) {
      onPrimaryAction();
      return;
    }
    if (onAdvanceOneDay) {
      onAdvanceOneDay();
    } else {
      onPrimaryAction();
    }
  };

  const primaryCtaLabel =
    activeTab === 'matchday' && isMatchFullTime
      ? tr(lang, TEXT.shell.advanceOneDay)
      : seasonOver
      ? tr(lang, TEXT.common.nextSeason).toUpperCase()
      : mustRespondNow
      ? lang === 'id'
        ? `TANGGAPI (${blockingUrgentCount})`
        : `RESPOND (${blockingUrgentCount})`
      : isMatchdayToday
      ? tr(lang, TEXT.shell.goToMatch)
      : tr(lang, TEXT.shell.advanceOneDay);

  const saveButtonLabel =
    saveStatus === 'saving'
      ? lang === 'id'
        ? 'Simpan...'
        : 'Saving...'
      : saveStatus === 'syncing_cloud'
      ? lang === 'id'
        ? 'Cloud...'
        : 'Syncing...'
      : saveStatus === 'error'
      ? lang === 'id'
        ? 'Gagal'
        : 'Error'
      : justSaved || saveStatus === 'synced_cloud'
      ? saveStatus === 'synced_cloud'
        ? lang === 'id'
          ? 'Cloud OK'
          : 'Synced'
        : tr(lang, TEXT.common.saved)
      : tr(lang, TEXT.common.save);

  const showLegacySanitizer = Boolean(onSanitizeLegacyNames && !career.isGlobalWorld);

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <>
      {/* Club Identity Header */}
      <div className="flex shrink-0 items-center justify-between gap-2.5 border-b border-slate-800/80 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <ClubBadge
            clubId={userClub.id}
            clubName={userClub.name}
            shortName={userClub.shortName}
            primaryColor={userClub.primaryColor}
            secondaryColor={userClub.secondaryColor}
            size={36}
          />
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-bold text-white">{userClub.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-slate-400">
              {userClub.nationId && <NationFlag nationId={userClub.nationId} size={11} />}
              {userClub.worldLeagueId && (
                <LeagueLogo
                  leagueId={userClub.worldLeagueId}
                  shortName={userLeagueShort}
                  division={userClub.division ?? (userClub.tier === 'LIGA_1' ? 1 : 2)}
                  size={15}
                />
              )}
              <span className="truncate">
                {userLeagueShort} · {lang === 'id' ? `Musim ${career.season}` : `Season ${career.season}`}
              </span>
            </div>
          </div>
        </div>
        {isMobileDrawer && (
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close navigation"
            className="gt-pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0E172A] text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Scrollable Navigation Body */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {(hasPendingPress || onOpenSearch || onOpenCloudSave) && (
          <div className="flex items-center gap-1.5 border-b border-slate-800/70 pb-3">
            {hasPendingPress && onOpenPressConference && (
              <button
                type="button"
                onClick={() => {
                  if (isMobileDrawer) closeDrawer();
                  onOpenPressConference();
                }}
                className="gt-pressable flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#38BDF8]/45 bg-[#38BDF8]/12 px-2 py-1 text-[11px] font-semibold text-[#38BDF8] whitespace-nowrap"
              >
                <Mic className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'id' ? 'Pers' : 'Press'}</span>
              </button>
            )}
            {onOpenSearch && (
              <button
                type="button"
                onClick={() => {
                  if (isMobileDrawer) closeDrawer();
                  onOpenSearch();
                }}
                className="gt-pressable flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#0E172A] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-slate-700 hover:text-white whitespace-nowrap"
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                <span>{lang === 'id' ? 'Cari' : 'Search'}</span>
              </button>
            )}
            {onOpenCloudSave && (
              <button
                type="button"
                onClick={() => {
                  if (isMobileDrawer) closeDrawer();
                  onOpenCloudSave();
                }}
                className={`gt-pressable flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                  cloudUserEmail
                    ? 'border-[#10B981]/45 bg-[#10B981]/10 text-[#10B981]'
                    : 'border-slate-800 bg-[#0E172A] text-slate-200 hover:border-slate-700 hover:text-white'
                }`}
              >
                <Cloud className="h-3.5 w-3.5 shrink-0" />
                <span>Cloud</span>
              </button>
            )}
            {onOpenDatabaseManager && (
              <button
                type="button"
                onClick={() => {
                  if (isMobileDrawer) closeDrawer();
                  onOpenDatabaseManager();
                }}
                title={lang === 'id' ? 'Database & Media Pemain' : 'Player Database & Media'}
                className="gt-pressable flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#0E172A] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-[#10B981]/60 hover:text-white whitespace-nowrap"
              >
                <DatabaseIcon className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                <span>DB</span>
              </button>
            )}
          </div>
        )}

        {/* Grouped Full Navigation */}
        <div className="space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.titleEn}>
              <div className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400/90">
                {lang === 'id' ? group.titleId : group.titleEn}
              </div>
              <div className="space-y-0.5">
                {group.items.map(({ id, icon: Icon }) => {
                  const active = activeTab === id || (id === 'hub' && activeTab === 'social');
                  const badgeCount =
                    id === 'inbox'
                      ? unreadCount
                      : id === 'transfers'
                      ? pendingOffersCount
                      : id === 'scouting'
                      ? activeScoutsCount
                      : id === 'medical'
                      ? injuredSquadCount
                      : 0;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onSelectTab(id);
                        if (isMobileDrawer) closeDrawer();
                      }}
                      className={`flex min-h-[36px] w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#1d63dc]/60 bg-[#1d63dc]/20 font-semibold text-white'
                          : 'border-transparent text-slate-300 hover:bg-[#0E172A] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#38BDF8]' : 'text-slate-400'}`} />
                        <span>{tr(lang, TEXT.nav[id])}</span>
                      </span>
                      {badgeCount > 0 && (
                        <span
                          className={`font-mono text-[11px] font-semibold tabular-nums ${
                            id === 'medical'
                              ? 'text-red-400'
                              : id === 'transfers'
                              ? 'text-amber-400'
                              : 'text-[#38BDF8]'
                          }`}
                        >
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Collapsible Settings & Utilities */}
        <div className="border-t border-slate-800/80 pt-3">
          <button
            type="button"
            onClick={() => setUtilitiesOpen((prev) => !prev)}
            aria-expanded={utilitiesOpen}
            className={`gt-pressable flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
              utilitiesOpen
                ? 'border-slate-700 bg-[#152238] text-white'
                : 'border-slate-800/90 bg-[#0E172A]/90 text-slate-300 hover:border-slate-700 hover:text-white'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2 text-xs font-semibold">
              <Settings className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">
                {lang === 'id' ? 'Pengaturan & Utilitas' : 'Settings & Utilities'}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono text-[10px] font-semibold text-slate-400 tabular-nums">
                {lang.toUpperCase()} · {CURRENCY_META[currency].symbol}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                  utilitiesOpen ? 'rotate-180 text-[#38BDF8]' : ''
                }`}
              />
            </span>
          </button>

          {utilitiesOpen && (
            <div className="mt-2 space-y-2 rounded-xl border border-slate-800/80 bg-[#070D1A]/70 p-2.5 text-xs">
              <div className="flex items-center justify-between px-0.5 text-[11px] text-slate-300">
                <span>{lang === 'id' ? 'Bahasa' : 'Language'}</span>
                <div className="flex items-center rounded-md border border-slate-800 bg-[#0A1120] p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeLang('id')}
                    className={`rounded px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                      lang === 'id' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    ID
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLang('en')}
                    className={`rounded px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                      lang === 'en' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between px-0.5 text-[11px] text-slate-300">
                <span>{lang === 'id' ? 'Mata Uang' : 'Currency'}</span>
                <div className="flex items-center rounded-md border border-slate-800 bg-[#0A1120] p-0.5">
                  {CURRENCIES.map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => onChangeCurrency(cur)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] font-semibold transition-colors ${
                        currency === cur ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                      title={CURRENCY_META[cur].label}
                    >
                      {CURRENCY_META[cur].symbol}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isMobileDrawer) closeDrawer();
                    setDisplaySettingsOpen(true);
                  }}
                  className="flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-sky-500/30 bg-[#0E172A] px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition-colors hover:border-sky-400/60 hover:bg-[#152238] hover:text-white whitespace-nowrap"
                >
                  <MonitorSmartphone className="h-3.5 w-3.5 text-sky-400" />
                  {lang === 'id' ? 'Pengaturan Tampilan' : 'Display Settings'}
                </button>

                <button
                  type="button"
                  onClick={onExportJson}
                  className="flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-[#152238] hover:text-white whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-slate-400" />
                  {lang === 'id' ? 'Ekspor Cadangan JSON' : 'Export JSON Backup'}
                </button>

                {showLegacySanitizer && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isMobileDrawer) closeDrawer();
                      setSanitizeResult(null);
                      setSanitizeModalOpen(true);
                    }}
                    className="flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#10B981]/30 bg-[#0E172A] px-2.5 py-1 text-[11px] font-semibold text-[#10B981] transition-colors hover:border-[#10B981]/60 hover:bg-[#152238] whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {lang === 'id' ? 'Rapikan Nama Global' : 'Sync Global Names'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (isMobileDrawer) closeDrawer();
                    setConfirmResetOpen(true);
                  }}
                  className="flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#38BDF8]/30 bg-[#0E172A] px-2.5 py-1 text-[11px] font-semibold text-[#38BDF8] transition-colors hover:border-[#38BDF8]/60 hover:bg-[#152238] whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Reset Dunia Global' : 'Reset Global World'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Pinned Sidebar Footer (Save + Main Menu) */}
      <div className="shrink-0 border-t border-slate-800/80 bg-[#070D1A]/85 px-3 py-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onSaveNow}
            className={`gt-pressable flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium whitespace-nowrap ${
              saveStatus === 'error'
                ? 'border-red-500/50 bg-red-500/10 text-red-300'
                : 'border-slate-800 bg-[#0E172A] text-slate-200 hover:border-slate-700 hover:text-white'
            }`}
          >
            <Save
              className={`h-3.5 w-3.5 shrink-0 ${
                saveStatus === 'error' ? 'text-red-400' : 'text-[#10B981]'
              }`}
            />
            <span className="truncate">{saveButtonLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (isMobileDrawer) closeDrawer();
              onExitToMenu();
            }}
            className="gt-pressable flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#0E172A] px-2 py-1 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{tr(lang, TEXT.common.mainMenu)}</span>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen w-full bg-[#070D1A] text-slate-100">
      {/* DESKTOP FIXED/STICKY LEFT SIDEBAR (lg+) */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-56 xl:w-64 lg:shrink-0 lg:flex-col border-r border-slate-800/90 bg-[#0A1120]">
        {renderSidebarContent(false)}
      </aside>

      {/* RIGHT WORKSPACE: Sticky Top Header + Naturally Flowing Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* TOP HEADER BAR */}
        <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0A1222]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="gt-safe-x gt-header-bar mx-auto flex max-w-[1440px] flex-nowrap items-center justify-between gap-2 px-2.5 py-1 sm:px-4 lg:px-5">
            {/* Left: Mobile Drawer Trigger + Manager + Current Date + News Shortcut */}
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={lang === 'id' ? 'Buka menu navigasi' : 'Open navigation menu'}
                className="gt-pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#111C31] text-slate-200 transition-colors hover:border-[#1d63dc] hover:text-white lg:hidden min-[640px]:h-9 min-[640px]:w-9"
              >
                <Menu className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onSelectTab('staff')}
                title={career.managerProfile?.name ?? (lang === 'id' ? 'Profil Manajer' : 'Manager Profile')}
                className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-600 bg-[#152238] transition-colors hover:border-[#38BDF8]"
              >
                <img
                  src={getCoachPortraitSrc(career.managerProfile?.portraitId)}
                  alt={career.managerProfile?.name ?? 'Manager'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top"
                />
              </button>

              <button
                type="button"
                onClick={() => onSelectTab('calendar')}
                title={formatFullCalendarDate(career.currentDate, lang)}
                className="flex min-w-0 flex-col justify-center text-left transition-opacity hover:opacity-85"
              >
                <span className="hidden truncate text-[10px] font-semibold uppercase tracking-wider leading-none text-slate-400 min-[380px]:block">
                  {tr(lang, TEXT.shell.currentDate)}
                </span>
                <span className="mt-0.5 truncate font-display text-xs font-bold leading-tight text-white tabular-nums sm:text-sm">
                  <span className="sm:hidden">{formatShortDayMonth(career.currentDate, lang)}</span>
                  <span className="hidden sm:inline">{formatFullCalendarDate(career.currentDate, lang)}</span>
                </span>
              </button>

              {onOpenNewsTicker && (
                <button
                  type="button"
                  onClick={onOpenNewsTicker}
                  title={latestNewsHeadline}
                  className="hidden max-w-xs items-center gap-2 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5 text-left transition-colors hover:border-[#38BDF8]/50 xl:flex"
                >
                  <Newspaper className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                  <span className="truncate text-xs text-slate-300">{latestNewsHeadline}</span>
                </button>
              )}
            </div>

            {/* Right: Global Search + Deadline + Financial Metrics + Primary Advance CTA */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {onOpenSearch && (
                <button
                  type="button"
                  onClick={onOpenSearch}
                  aria-label={lang === 'id' ? 'Pencarian global' : 'Global search'}
                  title={lang === 'id' ? 'Pencarian global' : 'Global search'}
                  className="gt-pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#111C31] text-slate-200 transition-colors hover:border-[#38BDF8] hover:text-white min-[640px]:h-9 min-[640px]:w-9"
                >
                  <Search className="h-4 w-4 text-[#38BDF8]" />
                </button>
              )}
              {career.deadlineDayActive && (
                <button
                  type="button"
                  onClick={() => onSelectTab('transfers')}
                  className="hidden items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-300 sm:flex whitespace-nowrap"
                >
                  <Flame className="h-3.5 w-3.5 shrink-0" />
                  <span>Deadline {career.deadlineDayHour ?? 10}:00</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onSelectTab('finances')}
                className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0E172A] px-2 py-1 text-left transition-colors hover:border-[#1d63dc] min-[640px]:flex sm:gap-2 sm:px-2.5 sm:py-1.5"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                  {tr(lang, TEXT.shell.budget)}
                </span>
                <span className="font-mono text-xs font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                  {formatMoney(Math.round(userClub.finances.transferBudget), lang, true, currency)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectTab('finances')}
                className="hidden items-center gap-2 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5 text-left transition-colors hover:border-[#1d63dc] lg:flex"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                  {tr(lang, TEXT.shell.wages)}
                </span>
                <span className="font-mono text-xs font-bold text-sky-300 tabular-nums whitespace-nowrap">
                  {formatWeeklyWage(weeklyWageBill, lang, currency)}
                </span>
              </button>

              {/* Primary Advance / Action CTA + Multi-day dropdown */}
              <div ref={advanceMenuRef} className="relative flex shrink-0 items-center">
                {advanceMenuOpen && (
                  <div className="absolute right-0 top-full z-50 mt-1.5 w-56 overflow-hidden rounded-lg border border-slate-700 bg-[#0D182C] shadow-2xl">
                    <div className="border-b border-slate-800 bg-[#091120] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {lang === 'id' ? 'Lanjut Multi-Hari' : 'Multi-Day Advance'}
                    </div>
                    <div className="divide-y divide-slate-800/80">
                      <button
                        type="button"
                        onClick={() => {
                          setAdvanceMenuOpen(false);
                          if (onAdvanceMultiDay) onAdvanceMultiDay();
                          else onPrimaryAction();
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-white transition-colors hover:bg-[#1d63dc]/25"
                      >
                        <span className="flex items-center gap-1.5">
                          <FastForward className="h-3.5 w-3.5 text-[#38BDF8]" />
                          {lang === 'id' ? 'Ke Laga / Event Berikutnya' : 'To Next Match / Event'}
                        </span>
                      </button>
                      {[3, 7, 14].map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => {
                            setAdvanceMenuOpen(false);
                            const targetIso = addDaysISO(career.currentDate, days);
                            if (onAdvanceMultiDay) onAdvanceMultiDay(targetIso);
                            else onPrimaryAction();
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#15243E] hover:text-white"
                        >
                          <span>{lang === 'id' ? `Lanjut ${days} Hari` : `Advance ${days} Days`}</span>
                          <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">+{days}d</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex h-9 items-stretch overflow-hidden rounded-lg bg-[#1d63dc] shadow-sm">
                  <button
                    type="button"
                    disabled={isAdvancing}
                    onClick={handlePrimaryCta}
                    className={`gt-pressable flex max-w-[165px] items-center gap-1.5 px-2.5 font-display text-xs font-bold tracking-wide transition-colors whitespace-nowrap disabled:opacity-60 sm:max-w-none sm:px-4 ${
                      mustRespondNow
                        ? 'bg-amber-500 text-[#070D1A] hover:bg-amber-400'
                        : 'bg-[#1d63dc] text-white hover:bg-[#256ee8]'
                    }`}
                  >
                    {mustRespondNow ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
                    )}
                    <span className="truncate">{primaryCtaLabel}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isAdvancing}
                    onClick={() => setAdvanceMenuOpen((prev) => !prev)}
                    aria-label={lang === 'id' ? 'Opsi lanjut multi-hari' : 'Multi-day advance options'}
                    aria-expanded={advanceMenuOpen}
                    className={`flex w-8 items-center justify-center border-l transition-colors disabled:opacity-60 ${
                      mustRespondNow
                        ? 'border-amber-600/50 bg-amber-500 text-[#070D1A] hover:bg-amber-400'
                        : 'border-white/20 bg-[#1753bd] text-white hover:bg-[#256ee8]'
                    }`}
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${advanceMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* MAIN CONTENT CANVAS (Natural Document Scroll + Safe Areas + Adaptive Density Tokens) */}
        <main className="gt-main-canvas mx-auto w-full min-w-0 max-w-[1440px] flex-1">
          {children}
        </main>
      </div>

      {/* MOBILE SLIDE-OVER NAVIGATION & UTILITIES DRAWER (< lg) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/75 backdrop-blur-[1px] lg:hidden"
          onClick={closeDrawer}
        >
          <div
            className="flex h-[100dvh] max-h-[100dvh] w-72 max-w-[85vw] flex-col border-r border-slate-800 bg-[#0A1120] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Confirmation Modal for Reset Global World */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-700 bg-[#0E172A] p-4 shadow-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  {lang === 'id' ? 'Generator Dunia Prosedural Global' : 'Global Procedural World Generator'}
                </div>
                <h3 className="mt-0.5 font-display text-base font-bold text-white">
                  {lang === 'id' ? 'Reset Karier ke Dunia Global Baru?' : 'Reset Career to a Fresh Global World?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                aria-label="Close modal"
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 transition-colors hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              {lang === 'id'
                ? 'Aksi ini akan memulai ulang Musim 2026/27 dengan negara aktif pilihan Anda, struktur 2 kasta penuh, skuad 100% prosedural baru, dan Liga Akademi U-19.'
                : 'This restarts Season 2026/27 with your active nations, full 2-tier league structures, fresh 100% procedural squads, and U-19 Academy League.'}
            </p>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[38px] rounded-lg border border-slate-700 bg-[#152238] px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
              >
                {lang === 'id' ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(false);
                  onResetToDb2027();
                }}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1d63dc] px-4 py-1.5 font-display text-xs font-bold text-white hover:bg-[#256ee8]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Ya, Reset Dunia' : 'Yes, Reset World'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legacy Save Name Sanitizer Modal */}
      {sanitizeModalOpen && onSanitizeLegacyNames && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setSanitizeModalOpen(false)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-700 bg-[#0E172A] p-4 shadow-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                  {lang === 'id' ? 'Bank Nama Global Modern' : 'Modern Global Name Bank'}
                </div>
                <h3 className="mt-0.5 font-display text-base font-bold text-white">
                  {lang === 'id' ? 'Selaraskan Nama & Kebangsaan Pemain?' : 'Align Player Names & Nationalities?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSanitizeModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 transition-colors hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!sanitizeResult ? (
              <>
                <p className="mt-3 text-xs leading-relaxed text-slate-300">
                  {lang === 'id'
                    ? 'Utilitas ini memindai seluruh pemain pada save karier Anda, lalu memperbaiki hanya nama yang tidak sesuai kebangsaan atau terduplikat menggunakan Bank Nama Global (55+ negara).'
                    : 'This scans players in your current save and repairs only nationality-mismatched or duplicate names using the Modern Global Name Bank (55+ countries).'}
                </p>
                <div className="mt-4 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSanitizeModalOpen(false)}
                    className="gt-pressable min-h-[38px] rounded-lg border border-slate-700 bg-[#152238] px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
                  >
                    {lang === 'id' ? 'Batal' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = onSanitizeLegacyNames();
                      setSanitizeResult(res);
                    }}
                    className="gt-pressable flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-1.5 font-display text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {lang === 'id' ? 'Jalankan Perapihan' : 'Run Sanitizer'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="mt-3 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 px-3.5 py-3 text-xs text-emerald-100">
                  <div className="font-mono text-sm font-bold text-[#10B981] tabular-nums">
                    {sanitizeResult.renamedCount} {lang === 'id' ? 'pemain diperbarui' : 'players updated'}
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-200">
                    {lang === 'id' ? sanitizeResult.messageId : sanitizeResult.messageEn}
                  </p>
                </div>
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSanitizeModalOpen(false)}
                    className="gt-pressable min-h-[38px] rounded-lg bg-[#152238] px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                  >
                    {lang === 'id' ? 'Selesai' : 'Done'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <DisplaySettingsModal
        open={displaySettingsOpen}
        onClose={() => setDisplaySettingsOpen(false)}
        lang={lang}
      />
    </div>
  );
};
