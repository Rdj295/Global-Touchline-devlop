import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Binoculars,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  GraduationCap,
  HeartPulse,
  Mail,
  Mic,
  Newspaper,
  Play,
  Repeat,
  Search,
  ShieldAlert,
  Trophy,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  ActiveNavTab,
  CareerState,
  InboxMessage,
  Language,
  Player,
  ReportGrade,
  StaffAdviceCardPayload,
  TeamTrainingSchedule,
  TrainingSessionKind,
  WeeklyTrainingDayPlan,
} from '../types/game';
import {
  TRAINING_SESSION_META,
  buildDefaultWeeklyTrainingDays,
  computeDayIntensity,
} from '../engine/clubSystemsEngine';
import { getUrgentManagerItems, getUserNextFixture } from '../engine/seasonEngine';
import { canExecutePlayerDeal, evaluateDofIncomingBidValuation } from '../engine/transferEngine';
import {
  formatFullCalendarDate,
  formatIDR,
  formatShortDayMonth,
  TEXT,
  tr,
} from '../i18n/translations';
import { PlayerModalTab, useFocusTarget } from '../hooks/useFocusTarget';
import { LiveMediaFeed } from './media/LiveMediaFeed';

interface ActionableInboxPaneProps {
  career: CareerState;
  lang: Language;
  onMarkInboxRead: (id: string) => void;
  onInspectPlayer: (player: Player, initialTab?: PlayerModalTab) => void;
  onInspectClub?: (clubId: string) => void;
  onUpdateTrainingSchedule?: (focus: TeamTrainingSchedule, days: WeeklyTrainingDayPlan[]) => void;
  onExecuteStaffAdvice?: (card: StaffAdviceCardPayload) => void;
  onOpenMatchAnalytics?: (matchId: string) => void;
  onStartNextSeason?: () => void;
  isSeasonComplete?: boolean;
  onRespondIncomingOffer?: (offerId: string, action: 'ACCEPT' | 'COUNTER' | 'REJECT') => void;
  onAutoRegisterSquad?: () => void;
  onLaunchMatch?: () => void;
  onOpenPressConference?: () => void;
  onAcceptDeadlineOffer?: (offerId: string) => void;
  onDismissDeadlineOffer?: (offerId: string) => void;
  onOpenTransfers?: (focusTarget?: string) => void;
  onNavigate?: (tab: ActiveNavTab, focusTarget?: string) => void;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
  initialMode?: 'INBOX' | 'MEDIA';
}

type InboxCategoryChip = 'ALL' | 'MATCH' | 'TRANSFER' | 'INJURY' | 'ACADEMY' | 'GENERAL';

const SESSION_CYCLE: TrainingSessionKind[] = [
  'Recovery',
  'Rest',
  'IndividualDev',
  'InPossession',
  'OutOfPossession',
  'ChanceCreation',
  'SetPieces',
  'MatchPrep',
];

const FOCUS_OPTIONS: TeamTrainingSchedule[] = [
  'Balanced',
  'Tactical Cohesion',
  'Attacking Movement',
  'Defensive Shape',
  'Physical Conditioning',
  'Recovery & Rest',
];

function gradeBadgeStyle(grade: ReportGrade): string {
  if (grade === 'A') return 'border-[#10B981]/60 bg-[#10B981]/20 text-[#10B981]';
  if (grade === 'B') return 'border-lime-400/50 bg-lime-400/15 text-lime-300';
  if (grade === 'C') return 'border-amber-400/50 bg-amber-400/15 text-amber-300';
  return 'border-rose-500/50 bg-rose-500/15 text-rose-300';
}

function classifyMessageBucket(msg: InboxMessage): Exclude<InboxCategoryChip, 'ALL'> {
  if (msg.category === 'Medical' || msg.kind === 'FITNESS_TESTS') return 'INJURY';
  if (msg.category === 'Transfer' || msg.category === 'Scout') return 'TRANSFER';
  if (msg.category === 'Academy' || msg.category === 'Training' || msg.kind === 'TRAINING_SCHEDULE') {
    return 'ACADEMY';
  }
  if (
    msg.category === 'Match' ||
    msg.category === 'FIFA' ||
    msg.kind === 'KEY_FINDINGS' ||
    msg.kind === 'AWARD_SUMMARY'
  ) {
    return 'MATCH';
  }
  return 'GENERAL';
}

function resolveSenderDisplay(msg: InboxMessage, lang: Language): {
  name: string;
  role: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
} {
  const defaultMap: Record<
    InboxMessage['category'],
    {
      nameId: string;
      nameEn: string;
      roleId: string;
      roleEn: string;
      icon: React.ComponentType<{ className?: string }>;
      tone: string;
    }
  > = {
    Board: {
      nameId: 'Dewan Direksi',
      nameEn: 'Club Board',
      roleId: 'Presiden Klub',
      roleEn: 'Club President',
      icon: Briefcase,
      tone: 'bg-[#1d63dc]/20 text-[#38BDF8] border-[#1d63dc]/45',
    },
    Transfer: {
      nameId: 'Direktur Olahraga',
      nameEn: 'Director of Football',
      roleId: 'Divisi Transfer & Negosiasi',
      roleEn: 'Transfers & Negotiations',
      icon: ArrowLeftRight,
      tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    },
    Scout: {
      nameId: 'Kepala Pemandu Bakat',
      nameEn: 'Chief Scout',
      roleId: 'Departemen Rekrutmen',
      roleEn: 'Recruitment Department',
      icon: Binoculars,
      tone: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    },
    Match: {
      nameId: 'Komite Pertandingan',
      nameEn: 'Match Operations',
      roleId: 'Analis & Jadwal Resmi',
      roleEn: 'Match Analysis & Fixtures',
      icon: Trophy,
      tone: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    },
    FIFA: {
      nameId: 'Sekretariat FIFA / Federasi',
      nameEn: 'FIFA / Federation Desk',
      roleId: 'Kalender Internasional',
      roleEn: 'International Calendar',
      icon: Trophy,
      tone: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    },
    Medical: {
      nameId: 'Tim Medis Klub',
      nameEn: 'Club Medical Team',
      roleId: 'Kepala Fisioterapis',
      roleEn: 'Head Physiotherapist',
      icon: HeartPulse,
      tone: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    },
    Academy: {
      nameId: 'Kepala Akademi',
      nameEn: 'Head of Youth Dev',
      roleId: 'Pengembangan Pemain Muda',
      roleEn: 'Youth Development',
      icon: GraduationCap,
      tone: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
    },
    Training: {
      nameId: 'Staf Pelatih Utama',
      nameEn: 'First-Team Coaching Staff',
      roleId: 'Pelatih Kebugaran & Taktik',
      roleEn: 'Fitness & Tactical Coach',
      icon: CalendarClock,
      tone: 'bg-teal-500/15 text-teal-300 border-teal-500/40',
    },
    Finance: {
      nameId: 'Direktur Keuangan',
      nameEn: 'Finance Director',
      roleId: 'Bendahara & Komersial',
      roleEn: 'Club Finance & Commercial',
      icon: Wallet,
      tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    },
    Press: {
      nameId: msg.mediaStory?.outlet ?? 'Meja Media & Pers',
      nameEn: msg.mediaStory?.outlet ?? 'Press & Media Desk',
      roleId: 'Koresponden Sepak Bola',
      roleEn: 'Football Correspondent',
      icon: Newspaper,
      tone: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    },
    Staff: {
      nameId: 'Asisten Manajer',
      nameEn: 'Assistant Manager',
      roleId: 'Staf Teknis Tim Utama',
      roleEn: 'First-Team Technical Staff',
      icon: Users,
      tone: 'bg-[#1d63dc]/20 text-[#38BDF8] border-[#1d63dc]/45',
    },
  };

  const base = defaultMap[msg.category] ?? defaultMap.Board;
  const name = msg.mediaStory?.outlet ?? msg.senderName ?? (lang === 'id' ? base.nameId : base.nameEn);
  const role =
    (lang === 'id' ? msg.senderRoleId : msg.senderRoleEn) ??
    (lang === 'id' ? base.roleId : base.roleEn);
  return { name, role, icon: base.icon, tone: base.tone };
}

export const ActionableInboxPane: React.FC<ActionableInboxPaneProps> = ({
  career,
  lang,
  onMarkInboxRead,
  onInspectPlayer,
  onInspectClub,
  onUpdateTrainingSchedule,
  onExecuteStaffAdvice,
  onOpenMatchAnalytics,
  onStartNextSeason,
  isSeasonComplete = false,
  onRespondIncomingOffer,
  onAutoRegisterSquad,
  onLaunchMatch,
  onOpenPressConference,
  onAcceptDeadlineOffer,
  onDismissDeadlineOffer,
  onOpenTransfers,
  onNavigate,
  focusTarget,
  onClearFocusTarget,
  initialMode = 'INBOX',
}) => {
  const [paneMode, setPaneMode] = useState<'INBOX' | 'MEDIA'>(initialMode);
  const [filter, setFilter] = useState<InboxCategoryChip>('ALL');
  const [urgentOnly, setUrgentOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(career.inbox[0]?.id ?? null);
  const [completedAdviceIds, setCompletedAdviceIds] = useState<Record<string, boolean>>({});
  const { getFocusHighlightClass } = useFocusTarget(focusTarget, onClearFocusTarget);

  const userClub = career.clubs[career.userClubId];
  const nextFix = useMemo(() => getUserNextFixture(career), [career]);
  const isMatchdayToday = Boolean(nextFix && nextFix.date <= career.currentDate);
  const urgentItems = useMemo(() => getUrgentManagerItems(career), [career]);
  const unresolvedDeadlineOffers = useMemo(
    () => (career.deadlineDayOffers ?? []).filter((o) => !o.resolved),
    [career.deadlineDayOffers],
  );

  // Concise Dressing Room Alerts (Losing Streak & Genuinely Unhappy Senior Players — Manager decides 100%)
  const dressingRoomAlerts = useMemo(() => {
    const userMatches = (career.matchRecords ?? [])
      .filter((m) => m.homeClubId === career.userClubId || m.awayClubId === career.userClubId)
      .slice(-5)
      .reverse();
    let losingStreak = 0;
    for (const m of userMatches) {
      const isHome = m.homeClubId === career.userClubId;
      const gf = isHome ? m.homeGoals : m.awayGoals;
      const ga = isHome ? m.awayGoals : m.homeGoals;
      if (gf < ga) losingStreak += 1;
      else break;
    }
    const clubPlayed = career.standings?.[career.userClubId]?.played ?? 0;
    const registeredSet = new Set(userClub?.registeredPlayerIds ?? []);
    const activeRotationOrLoanPromiseIds = new Set(
      (career.playerPromises ?? [])
        .filter(
          (pr) =>
            pr &&
            pr.status === 'ACTIVE' &&
            (pr.type === 'START_MATCHES' || pr.type === 'ALLOW_LOAN_MOVE'),
        )
        .map((pr) => pr.playerId),
    );
    const unhappyPlayers = Object.values(career.players ?? {})
      .filter((p) => {
        if (!p || p.clubId !== career.userClubId || p.isAcademy) return false;
        if (p.age <= 20 && (p.squadRole === 'Prospect' || p.squadRole === 'ImpactSub')) return false;
        if (p.loanListed || activeRotationOrLoanPromiseIds.has(p.id)) return false;
        if (registeredSet.size > 0 && p.age > 21 && !registeredSet.has(p.id)) return false;
        if ((p.injuryDays ?? 0) > 0 || (p.suspendedMatches ?? 0) > 0 || p.onInternationalDuty) return false;
        if ((p.morale ?? 75) >= 68) return false;
        const win = p.recentAppearanceWindow ?? [];
        const windowBenched = win.filter((v) => v === 0).length;
        const seasonBenched = Math.max(0, clubPlayed - (p.seasonStats?.apps ?? 0));
        const matchesBenched = Math.max(windowBenched, seasonBenched);
        return matchesBenched >= 4;
      })
      .sort((a, b) => a.morale - b.morale)
      .slice(0, 2);
    const recentlyHeldTalk = career.clubDynamics?.lastMeetingDate === career.currentDate;
    return {
      losingStreak,
      showLosingStreakAlert: losingStreak >= 2 && !recentlyHeldTalk,
      unhappyPlayers,
    };
  }, [
    career.matchRecords,
    career.userClubId,
    career.players,
    career.playerPromises,
    career.standings,
    career.clubDynamics?.lastMeetingDate,
    career.currentDate,
    userClub?.registeredPlayerIds,
  ]);

  const uniqueInbox = useMemo(() => {
    const idxById = new Map<string, number>();
    const out: InboxMessage[] = [];
    for (const msg of career.inbox) {
      if (!msg || !msg.id) continue;
      const existingIdx = idxById.get(msg.id);
      if (existingIdx === undefined) {
        idxById.set(msg.id, out.length);
        out.push(msg);
      } else if (msg.read && !out[existingIdx].read) {
        out[existingIdx] = { ...out[existingIdx], read: true };
      }
    }
    return out;
  }, [career.inbox]);

  const unreadByBucket = useMemo(() => {
    const counts: Record<InboxCategoryChip, number> = {
      ALL: 0,
      MATCH: 0,
      TRANSFER: 0,
      INJURY: 0,
      ACADEMY: 0,
      GENERAL: 0,
    };
    for (const msg of uniqueInbox) {
      if (msg.read) continue;
      counts.ALL += 1;
      counts[classifyMessageBucket(msg)] += 1;
    }
    return counts;
  }, [uniqueInbox]);

  const handleMarkAllRead = () => {
    for (const m of uniqueInbox) {
      if (!m.read) onMarkInboxRead(m.id);
    }
  };

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return uniqueInbox
      .slice(0, 80)
      .filter((m) => {
        if (filter !== 'ALL' && classifyMessageBucket(m) !== filter) return false;
        if (
          urgentOnly &&
          !(
            (m.isTask && !m.taskDone) ||
            (!m.read && (m.category === 'Board' || m.category === 'Medical' || m.category === 'Transfer'))
          )
        ) {
          return false;
        }
        if (!q) return true;
        const title = (lang === 'id' ? m.titleId : m.titleEn).toLowerCase();
        const body = (lang === 'id' ? m.bodyId : m.bodyEn).toLowerCase();
        const sender = (m.senderName ?? m.mediaStory?.outlet ?? m.category).toLowerCase();
        return title.includes(q) || body.includes(q) || sender.includes(q);
      });
  }, [uniqueInbox, filter, urgentOnly, searchQuery, lang]);

  // Date-grouped message list for clean scanning
  const dateGroupedMessages = useMemo(() => {
    const groups: Array<{ date: string; items: InboxMessage[] }> = [];
    const byDate = new Map<string, InboxMessage[]>();
    for (const msg of filteredMessages) {
      let arr = byDate.get(msg.date);
      if (!arr) {
        arr = [];
        byDate.set(msg.date, arr);
        groups.push({ date: msg.date, items: arr });
      }
      arr.push(msg);
    }
    return groups;
  }, [filteredMessages]);

  const activeMsg: InboxMessage | null = useMemo(() => {
    if (selectedId) {
      const found =
        filteredMessages.find((m) => m.id === selectedId) ??
        uniqueInbox.find((m) => m.id === selectedId);
      if (found) return found;
    }
    return filteredMessages[0] ?? uniqueInbox[0] ?? null;
  }, [selectedId, filteredMessages, uniqueInbox]);

  const liveDays: WeeklyTrainingDayPlan[] = useMemo(() => {
    if (userClub.weeklyTrainingSlots && userClub.weeklyTrainingSlots.length > 0) {
      return userClub.weeklyTrainingSlots;
    }
    return buildDefaultWeeklyTrainingDays(userClub.teamTraining, career.currentDate);
  }, [userClub.weeklyTrainingSlots, userClub.teamTraining, career.currentDate]);

  const handleSelectMessage = (msg: InboxMessage) => {
    setSelectedId(msg.id);
    if (!msg.read) onMarkInboxRead(msg.id);
  };

  const handleCycleSlot = (dayIdx: number, slotKey: 's1' | 's2' | 's3') => {
    if (!onUpdateTrainingSchedule) return;
    const nextDays = liveDays.map((d, idx) => {
      if (idx !== dayIdx) return d;
      const cur = d[slotKey];
      const nextKind = SESSION_CYCLE[(SESSION_CYCLE.indexOf(cur) + 1) % SESSION_CYCLE.length];
      return { ...d, [slotKey]: nextKind };
    });
    onUpdateTrainingSchedule(userClub.teamTraining, nextDays);
  };

  const handleChangeFocus = (newFocus: TeamTrainingSchedule) => {
    if (!onUpdateTrainingSchedule) return;
    const freshDays = buildDefaultWeeklyTrainingDays(newFocus, career.currentDate);
    onUpdateTrainingSchedule(newFocus, freshDays);
  };

  const categoryChips: Array<{ id: InboxCategoryChip; label: string }> = [
    { id: 'ALL', label: lang === 'id' ? 'SEMUA' : 'ALL' },
    { id: 'MATCH', label: lang === 'id' ? 'PERTANDINGAN' : 'MATCHES' },
    { id: 'TRANSFER', label: lang === 'id' ? 'TRANSFER' : 'TRANSFERS' },
    { id: 'INJURY', label: lang === 'id' ? 'CEDERA' : 'INJURIES' },
    { id: 'ACADEMY', label: lang === 'id' ? 'AKADEMI' : 'ACADEMY' },
    { id: 'GENERAL', label: lang === 'id' ? 'UMUM' : 'GENERAL' },
  ];

  const activeSender = activeMsg ? resolveSenderDisplay(activeMsg, lang) : null;
  const ActiveSenderIcon = activeSender?.icon ?? Mail;
  const activeRelatedPlayer = activeMsg?.relatedPlayerId
    ? career.players[activeMsg.relatedPlayerId] ?? null
    : null;
  const activeMatchingOffer = useMemo(() => {
    if (!activeMsg?.relatedPlayerId) return null;
    return (
      (career.incomingOffers ?? []).find(
        (o) => o.status === 'PENDING' && o.playerId === activeMsg.relatedPlayerId,
      ) ?? null
    );
  }, [activeMsg?.relatedPlayerId, career.incomingOffers]);

  return (
    <div className="flex w-full flex-col gap-3">
      {/* Mode Switcher: Actionable Inbox vs Live Football Media Feed */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
        <div className="flex items-center gap-1 rounded-lg bg-[#070D1A] p-1">
          <button
            type="button"
            onClick={() => setPaneMode('INBOX')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              paneMode === 'INBOX'
                ? 'bg-[#152238] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? 'Kotak Masuk' : 'Inbox'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPaneMode('MEDIA')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              paneMode === 'MEDIA'
                ? 'bg-[#152238] text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Newspaper className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? 'Berita & Media' : 'News & Media'}</span>
          </button>
        </div>
        <span className="hidden text-xs text-slate-400 sm:inline">
          {paneMode === 'MEDIA'
            ? lang === 'id'
              ? 'Chanel global, lokal & insider transfer'
              : 'Global, local & transfer insider desk'
            : lang === 'id'
            ? 'Keputusan klub & laporan staf'
            : 'Club decisions & staff reports'}
        </span>
      </div>

      {paneMode === 'MEDIA' ? (
        <LiveMediaFeed
          career={career}
          lang={lang}
          onInspectPlayer={(p) => onInspectPlayer(p)}
          onInspectClub={onInspectClub}
        />
      ) : (
        <>
      {/* Side-by-Side Split-Pane on Desktop, Stacked on Mobile */}
      <div
        id={urgentItems.length === 0 ? 'inbox-urgent-section' : 'inbox-messages-section'}
        className={`grid grid-cols-1 gap-3 md:grid-cols-12 lg:gap-4 ${
          urgentItems.length === 0 ? getFocusHighlightClass('inbox-urgent-section') : ''
        }`}
      >
        {/* LEFT PANE (md:col-span-4): Search + Category Filter Chips + Date-Grouped List */}
        <aside className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0B1426] md:col-span-4 md:sticky md:top-16 md:max-h-[calc(100dvh-5.5rem)] lg:top-20 lg:max-h-[calc(100vh-7rem)]">
          {/* Search Bar */}
          <div className="shrink-0 border-b border-slate-800/80 p-1.5">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr(lang, TEXT.infoHub.searchMessages)}
                className="h-7 w-full rounded-md border border-slate-700/80 bg-[#070E1C] pl-7 pr-7 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#1d63dc] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={lang === 'id' ? 'Hapus pencarian' : 'Clear search'}
                  className="absolute right-2 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Compact Category Filter Chips with Unread Counters */}
            <div className="mt-1.5 flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5 pr-1 no-scrollbar">
              {categoryChips.map((chip) => {
                const isActive = filter === chip.id;
                const unread = unreadByBucket[chip.id];
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilter(chip.id)}
                    className={`flex shrink-0 items-center gap-1 rounded px-2 py-0.5 font-display text-[10px] tracking-wide transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#1d63dc] font-bold text-white'
                        : 'border border-slate-800 bg-[#0F1B31] font-semibold text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <span>{chip.label}</span>
                    {unread > 0 && (
                      <span
                        className={`font-mono text-[9.5px] font-bold tabular-nums ${
                          isActive ? 'text-sky-100' : 'text-amber-400'
                        }`}
                      >
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick Mobile Triage Bar: Urgent-Only + Mark All Read */}
            <div className="mt-1.5 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => setUrgentOnly((v) => !v)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  urgentOnly
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700/80 bg-[#070E1C] text-slate-300 hover:border-slate-500'
                }`}
              >
                <span>{lang === 'id' ? 'Hanya Mendesak' : 'Urgent Only'}</span>
              </button>
              {unreadByBucket.ALL > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2.5 text-[11px] font-semibold text-sky-200 transition-colors hover:bg-sky-500/20 whitespace-nowrap"
                >
                  <span>
                    {lang === 'id' ? `Tandai Dibaca (${unreadByBucket.ALL})` : `Mark All Read (${unreadByBucket.ALL})`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Date-Grouped Message List */}
          <div className="max-h-[340px] overflow-y-auto md:min-h-0 md:max-h-none md:flex-1 pb-2">
            {dateGroupedMessages.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {lang === 'id' ? 'Tidak ada pesan ditemukan.' : 'No messages found.'}
              </div>
            ) : (
              dateGroupedMessages.map((group) => {
                const isTodayGroup = group.date === career.currentDate;
                return (
                  <div key={group.date}>
                    <div className="sticky top-0 z-10 flex items-center justify-between border-y border-slate-800/80 bg-[#08101E]/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 backdrop-blur-sm">
                      <span className="truncate">
                        {isTodayGroup
                          ? `${tr(lang, TEXT.infoHub.today)} · ${formatShortDayMonth(group.date, lang)}`
                          : formatFullCalendarDate(group.date, lang)}
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[9.5px] text-slate-500 tabular-nums">
                        {group.items.length}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-800/50">
                      {group.items.map((msg) => {
                        const selected = activeMsg?.id === msg.id;
                        const sender = resolveSenderDisplay(msg, lang);
                        return (
                          <button
                            key={msg.id}
                            type="button"
                            onClick={() => handleSelectMessage(msg)}
                            className={`flex min-h-[48px] w-full flex-col justify-center gap-0.5 px-3 py-2.5 text-left transition-colors ${
                              selected
                                ? 'bg-[#1d63dc]/22 text-white ring-1 ring-inset ring-[#1d63dc]/60'
                                : 'bg-transparent text-slate-300 active:bg-[#13203A] hover:bg-[#13203A]/70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span className="flex min-w-0 items-center gap-1.5 font-semibold text-slate-400">
                                {!msg.read && (
                                  <span
                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#38BDF8]"
                                    aria-label={lang === 'id' ? 'Belum dibaca' : 'Unread'}
                                  />
                                )}
                                <span className="truncate text-sky-300/90">{sender.name}</span>
                              </span>
                              {msg.isTask && (
                                <span className="shrink-0 font-semibold text-amber-300">
                                  {lang === 'id' ? 'Aksi' : 'Task'}
                                </span>
                              )}
                            </div>

                            <div
                              className={`truncate text-xs leading-snug ${
                                msg.read ? 'font-medium text-slate-300' : 'font-bold text-white'
                              }`}
                            >
                              {lang === 'id' ? msg.titleId : msg.titleEn}
                            </div>

                            <div className="truncate text-[10.5px] text-slate-400">
                              {lang === 'id' ? msg.bodyId : msg.bodyEn}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT PANE (md:col-span-8): Message Detail + Interactive Actions */}
        <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-800/90 bg-[#0E172A] p-3 sm:p-4 md:col-span-8 lg:p-5">
          {/* Urgent Must-Respond Action Strip (Compact & Always Actionable) */}
          {urgentItems.length > 0 && (
            <div
              id="inbox-urgent-section"
              className={`shrink-0 space-y-2 rounded-lg border border-amber-500/35 bg-amber-500/8 p-2.5 ${getFocusHighlightClass(
                'inbox-urgent-section',
              )}`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 font-display font-bold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {lang === 'id' ? 'Keputusan Mendesak (Wajib Tanggapi)' : 'Action Required (Must Respond)'}
                </span>
                <span className="font-mono text-[10px] font-bold text-amber-200 tabular-nums">
                  {urgentItems.length} {lang === 'id' ? 'item' : 'item(s)'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {urgentItems.slice(0, 4).map((item) => {
                  const offer = item.offerId
                    ? (career.incomingOffers ?? []).find((o) => o.id === item.offerId)
                    : undefined;
                  const player = item.playerId ? career.players[item.playerId] : undefined;
                  const topDeadlineOffer =
                    item.kind === 'DEADLINE_DAY' ? unresolvedDeadlineOffers[0] : undefined;
                  const topDeadlinePlayer = topDeadlineOffer
                    ? career.players[topDeadlineOffer.playerId]
                    : undefined;
                  const inspectablePlayer = player ?? topDeadlinePlayer;

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] p-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          {inspectablePlayer ? (
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(inspectablePlayer)}
                              className="truncate text-left font-display text-xs font-bold text-white hover:text-[#38BDF8] hover:underline"
                            >
                              {lang === 'id' ? item.titleId : item.titleEn}
                            </button>
                          ) : (
                            <span className="truncate font-display text-xs font-bold text-white">
                              {lang === 'id' ? item.titleId : item.titleEn}
                            </span>
                          )}
                          {offer && (
                            <span className="shrink-0 font-mono text-[11px] font-bold text-[#10B981] tabular-nums">
                              {formatIDR(offer.feeUpfront + offer.installments, lang)}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                          {lang === 'id' ? item.subtitleId : item.subtitleEn}
                        </p>
                        {offer && player && (() => {
                          const totalBid = offer.feeUpfront + offer.installments;
                          const dof = evaluateDofIncomingBidValuation(
                            totalBid,
                            player.marketValue,
                            offer.dealType === 'LOAN',
                          );
                          const verdict = offer.dofValuationVerdict ?? dof.verdict;
                          const verdictTone =
                            verdict === 'ABOVE_VALUE'
                              ? 'text-emerald-300'
                              : verdict === 'FAIR_VALUE'
                              ? 'text-sky-300'
                              : 'text-amber-300';
                          const verdictTxt =
                            verdict === 'ABOVE_VALUE'
                              ? lang === 'id'
                                ? 'DoF: Di Atas Nilai Pasar'
                                : 'DoF: Above Market Value'
                              : verdict === 'FAIR_VALUE'
                              ? lang === 'id'
                                ? 'DoF: Harga Pasar Wajar'
                                : 'DoF: Fair Market Offer'
                              : lang === 'id'
                              ? 'DoF: Di Bawah Nilai Pasar'
                              : 'DoF: Below Value';
                          return (
                            <div className="mt-1 text-[10.5px]">
                              <span className={`font-semibold ${verdictTone}`}>{verdictTxt}</span>
                              <span className="mx-1 text-slate-600">·</span>
                              <span className="text-slate-400">
                                {lang === 'id'
                                  ? offer.dofValuationNoteId ?? dof.noteId
                                  : offer.dofValuationNoteEn ?? dof.noteEn}
                              </span>
                            </div>
                          );
                        })()}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.kind === 'INCOMING_OFFER' &&
                          offer &&
                          offer.status === 'PENDING' &&
                          canExecutePlayerDeal(player, career.userClubId, career) &&
                          onRespondIncomingOffer && (
                            <>
                              {player && (
                                <button
                                  type="button"
                                  onClick={() => onInspectPlayer(player)}
                                  className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#38BDF8]/50 hover:text-[#38BDF8] whitespace-nowrap"
                                >
                                  {lang === 'id' ? 'Lihat' : 'View'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onRespondIncomingOffer(offer.id, 'ACCEPT')}
                                className="rounded bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                              >
                                {lang === 'id' ? 'Terima' : 'Accept'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onRespondIncomingOffer(offer.id, 'COUNTER')}
                                className="rounded border border-amber-400/50 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
                              >
                                {lang === 'id' ? 'Negosiasi' : 'Negotiate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onRespondIncomingOffer(offer.id, 'REJECT')}
                                className="rounded border border-red-500/40 bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/20 whitespace-nowrap"
                              >
                                {lang === 'id' ? 'Tolak' : 'Reject'}
                              </button>
                            </>
                          )}

                        {item.kind === 'SQUAD_REGISTRATION' && onAutoRegisterSquad && (
                          <button
                            type="button"
                            onClick={onAutoRegisterSquad}
                            className="rounded bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                          >
                            {lang === 'id' ? 'Daftarkan Skuad 25' : 'Auto-Register 25'}
                          </button>
                        )}

                        {item.kind === 'DEADLINE_DAY' && (
                          <>
                            {topDeadlinePlayer && (
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(topDeadlinePlayer)}
                                className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#38BDF8]/50 whitespace-nowrap"
                              >
                                {lang === 'id' ? 'Lihat' : 'View'}
                              </button>
                            )}
                            {topDeadlineOffer && topDeadlinePlayer && onAcceptDeadlineOffer && (
                              <button
                                type="button"
                                onClick={() => onAcceptDeadlineOffer(topDeadlineOffer.id)}
                                className="inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-[#070D1A] hover:bg-amber-400 whitespace-nowrap"
                              >
                                <Flame className="h-3 w-3" />
                                {lang === 'id'
                                  ? `Rekrut ${topDeadlinePlayer.name.split(' ')[0]}`
                                  : `Sign ${topDeadlinePlayer.name.split(' ')[0]}`}
                              </button>
                            )}
                            {topDeadlineOffer && onDismissDeadlineOffer && (
                              <button
                                type="button"
                                onClick={() => onDismissDeadlineOffer(topDeadlineOffer.id)}
                                className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white whitespace-nowrap"
                              >
                                {lang === 'id' ? 'Tolak' : 'Dismiss'}
                              </button>
                            )}
                          </>
                        )}

                        {(item.kind === 'SEVERE_INJURY' || item.kind === 'CONTRACT_EXPIRY') && (
                          <>
                            {player && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.inboxMessageId) onMarkInboxRead(item.inboxMessageId);
                                  onInspectPlayer(
                                    player,
                                    item.kind === 'CONTRACT_EXPIRY' ? 'CONTRACT' : 'MEDICAL_TALK',
                                  );
                                }}
                                className="rounded bg-[#1d63dc] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#256ee8] whitespace-nowrap"
                              >
                                {item.kind === 'CONTRACT_EXPIRY'
                                  ? lang === 'id'
                                    ? 'Negosiasi Kontrak'
                                    : 'Renew Contract'
                                  : lang === 'id'
                                  ? 'Lihat Pemain'
                                  : 'View Player'}
                              </button>
                            )}
                            {item.inboxMessageId && (
                              <button
                                type="button"
                                onClick={() => onMarkInboxRead(item.inboxMessageId!)}
                                className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white whitespace-nowrap"
                              >
                                {lang === 'id' ? 'Tandai Dibaca' : 'Acknowledge'}
                              </button>
                            )}
                          </>
                        )}

                        {item.kind === 'PRESS_CONFERENCE' && onOpenPressConference && (
                          <button
                            type="button"
                            onClick={onOpenPressConference}
                            className="inline-flex items-center gap-1 rounded bg-[#1d63dc] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#256ee8] whitespace-nowrap"
                          >
                            <Mic className="h-3 w-3" />
                            {lang === 'id' ? 'Hadiri Pers' : 'Press Briefing'}
                          </button>
                        )}

                        {item.kind === 'MATCHDAY' && onLaunchMatch && (
                          <button
                            type="button"
                            onClick={onLaunchMatch}
                            className="inline-flex items-center gap-1 rounded bg-[#1d63dc] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#256ee8] whitespace-nowrap"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            {tr(lang, TEXT.football.goToMatch)}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dressing Room Alerts (Compact) */}
          {(dressingRoomAlerts.showLosingStreakAlert || dressingRoomAlerts.unhappyPlayers.length > 0) && (
            <div className="shrink-0 space-y-1.5 rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
              <div className="flex items-center gap-1.5 font-display text-[11px] font-bold text-[#38BDF8]">
                <Users className="h-3.5 w-3.5 shrink-0" />
                {lang === 'id' ? 'Sinyal Ruang Ganti' : 'Dressing Room Alerts'}
              </div>
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {dressingRoomAlerts.showLosingStreakAlert && onExecuteStaffAdvice && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-[#0E172A] px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-amber-200">
                        {lang === 'id'
                          ? `${dressingRoomAlerts.losingStreak} Kalah Beruntun`
                          : `${dressingRoomAlerts.losingStreak} Straight Losses`}
                      </div>
                      <div className="truncate text-[10.5px] text-slate-400">
                        {lang === 'id' ? 'Moral skuad perlu motivasi.' : 'Squad morale needs rallying.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onExecuteStaffAdvice({
                          id: `dr_motivation_${career.currentDate}`,
                          kind: 'STAFF_MEETING',
                          titleId: 'Sesi Motivasi Skuad',
                          titleEn: 'Squad Motivation Talk',
                          bodyId: 'Manajer mengumpulkan pemain di ruang ganti untuk memutus tren negatif.',
                          bodyEn: 'Manager gathered the squad in the dressing room to halt the losing run.',
                          ctaId: 'Motivasi Skuad',
                          ctaEn: 'Hold Motivation Talk',
                          actionType: 'HOLD_MEETING',
                        })
                      }
                      className="shrink-0 rounded bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Motivasi' : 'Rally'}
                    </button>
                  </div>
                )}

                {dressingRoomAlerts.unhappyPlayers.map((pl) => (
                  <div
                    key={`dr_unhappy_${pl.id}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#0E172A] px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {pl.name}{' '}
                        <span className="font-mono text-[10px] text-amber-300 tabular-nums">
                          · {Math.round(pl.morale)}%
                        </span>
                      </div>
                      <div className="truncate text-[10.5px] text-slate-400">
                        {lang === 'id' ? 'Gelisah soal menit bermain.' : 'Concerned about game time.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(pl, 'MEDICAL_TALK')}
                      className="shrink-0 rounded border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-2 py-1 text-[11px] font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20 whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Tinjau' : 'Talk'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Selected Message Reader */}
          {!activeMsg || !activeSender ? (
            <div className="flex flex-1 items-center justify-center py-8 text-xs text-slate-500">
              {lang === 'id' ? 'Pilih pesan di sebelah kiri untuk membaca.' : 'Select a message on the left to read.'}
            </div>
          ) : (
            <article className="flex flex-1 flex-col gap-3">
              {/* Sender Row + Date with Unread Dot + Bold Subject Line */}
              <header className="border-b border-slate-800/90 pb-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${activeSender.tone}`}
                    >
                      <ActiveSenderIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {activeSender.name}
                        <span className="font-normal text-slate-400"> — {activeSender.role}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                        {!activeMsg.read && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]"
                            title={lang === 'id' ? 'Belum dibaca' : 'Unread'}
                          />
                        )}
                        <span>{formatFullCalendarDate(activeMsg.date, lang)}</span>
                        {!activeMsg.read && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#38BDF8]">
                              {lang === 'id' ? 'Baru' : 'New'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {!activeMsg.read && (
                    <button
                      type="button"
                      onClick={() => onMarkInboxRead(activeMsg.id)}
                      className="shrink-0 rounded border border-slate-700 bg-[#111D34] px-2 py-1 text-[10.5px] font-semibold text-slate-300 hover:border-[#1d63dc] hover:text-white whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Tandai Dibaca' : 'Mark Read'}
                    </button>
                  )}
                </div>

                <h2 className="mt-2.5 font-display text-sm font-bold leading-snug text-white sm:text-base">
                  {lang === 'id' ? activeMsg.titleId : activeMsg.titleEn}
                </h2>
              </header>

              {/* Structured Body Text */}
              <div className="space-y-2 text-xs leading-relaxed text-slate-200 sm:text-[13px]">
                {(lang === 'id' ? activeMsg.bodyId : activeMsg.bodyEn)
                  .split('\n')
                  .filter((line) => line.trim().length > 0)
                  .map((paragraph, pIdx) => (
                    <p key={pIdx}>{paragraph}</p>
                  ))}
              </div>

              {/* 1. MONTHLY MANAGER PERFORMANCE REVIEW */}
              {activeMsg.kind === 'MONTHLY_REVIEW' && activeMsg.monthlyReview && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 p-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 font-display text-base font-extrabold ${gradeBadgeStyle(
                        activeMsg.monthlyReview.overallGrade,
                      )}`}
                    >
                      {activeMsg.monthlyReview.overallGrade}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#10B981]">
                        {lang === 'id' ? 'Penilaian Keseluruhan' : 'Overall Feedback'}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-100">
                        {lang === 'id'
                          ? activeMsg.monthlyReview.summaryId
                          : activeMsg.monthlyReview.summaryEn}
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0A1222]">
                    {activeMsg.monthlyReview.breakdown.map((row) => (
                      <div key={row.key} className="flex items-center gap-2.5 px-3 py-2">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-bold ${gradeBadgeStyle(
                            row.grade,
                          )}`}
                        >
                          {row.grade}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">
                            {lang === 'id' ? row.labelId : row.labelEn}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {lang === 'id' ? row.noteId : row.noteEn}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="font-semibold text-slate-200">
                        {lang === 'id' ? 'Dewan & Suporter' : 'Board & Fans'}
                      </div>
                      <p className="mt-1 text-slate-400">
                        {lang === 'id'
                          ? activeMsg.monthlyReview.boardSummaryId
                          : activeMsg.monthlyReview.boardSummaryEn}
                      </p>
                      <p className="mt-1 text-slate-400">
                        {lang === 'id'
                          ? activeMsg.monthlyReview.fansSummaryId
                          : activeMsg.monthlyReview.fansSummaryEn}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="font-semibold text-slate-200">
                        {lang === 'id' ? 'Keuangan & Pinjaman' : 'Finances & Loans'}
                      </div>
                      <p className="mt-1 text-slate-400">
                        {lang === 'id'
                          ? activeMsg.monthlyReview.financeSummaryId
                          : activeMsg.monthlyReview.financeSummaryEn}
                      </p>
                      <p className="mt-1 text-slate-400">
                        {lang === 'id'
                          ? activeMsg.monthlyReview.loanSummaryId
                          : activeMsg.monthlyReview.loanSummaryEn}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. UNIFIED FITNESS TESTS TABLE */}
              {activeMsg.kind === 'FITNESS_TESTS' && activeMsg.fitnessTests && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-200">
                      {lang === 'id' ? 'Pemain dalam Pemantauan Medis' : 'Monitored Players'}
                    </span>
                    <span className="flex items-center gap-1 text-[10px] text-amber-300">
                      <ShieldAlert className="h-3 w-3" />
                      {lang === 'id' ? 'Protokol Gegar Otak FIFA' : 'FIFA Concussion Protocol'}
                    </span>
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0A1222]">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-left font-mono text-[10px] text-slate-400">
                          <th className="px-3 py-1.5">{lang === 'id' ? 'Pemain' : 'Player'}</th>
                          <th className="px-3 py-1.5">{lang === 'id' ? 'Cedera' : 'Injury'}</th>
                          <th className="px-3 py-1.5 text-right">{lang === 'id' ? 'Status' : 'Status'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {activeMsg.fitnessTests.rows.map((row) => {
                          const pl = career.players[row.playerId];
                          return (
                            <tr
                              key={row.playerId}
                              onClick={() => pl && onInspectPlayer(pl)}
                              className="cursor-pointer transition-colors hover:bg-[#152238]/60"
                            >
                              <td className="px-3 py-1.5 font-semibold text-white">
                                {row.playerName}{' '}
                                <span className="font-mono text-[10px] font-normal text-[#38BDF8]">
                                  {row.position}
                                </span>
                              </td>
                              <td className="px-3 py-1.5 text-[11px] text-slate-300">
                                {lang === 'id' ? row.recentInjuryId : row.recentInjuryEn}
                              </td>
                              <td className="px-3 py-1.5 text-right">
                                {row.status === 'FAILED' ? (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-rose-300">
                                    <XCircle className="h-3 w-3" />
                                    {lang === 'id' ? 'Gagal' : 'Failed'}
                                  </span>
                                ) : row.status === 'PASSED' ? (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#10B981]">
                                    <CheckCircle2 className="h-3 w-3" />
                                    {lang === 'id' ? 'Lolos' : 'Passed'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                                    <AlertCircle className="h-3 w-3" />
                                    {lang === 'id' ? 'Tak Perlu' : 'N/A'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. INLINE TRAINING SCHEDULE EDITOR */}
              {activeMsg.kind === 'TRAINING_SCHEDULE' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <CalendarClock className="h-3.5 w-3.5 text-[#10B981]" />
                      {lang === 'id' ? 'Fokus Latihan Pekan Ini' : 'Weekly Training Focus'}
                    </div>
                    <select
                      value={userClub.teamTraining}
                      onChange={(e) => handleChangeFocus(e.target.value as TeamTrainingSchedule)}
                      className="rounded border border-slate-700 bg-[#0A1222] px-2.5 py-1 text-xs font-semibold text-white focus:border-[#1d63dc] focus:outline-none"
                    >
                      {FOCUS_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {liveDays.map((day, dIdx) => {
                      const intensity = computeDayIntensity(day);
                      const intBarColor =
                        intensity >= 65 ? 'bg-amber-400' : intensity >= 38 ? 'bg-[#10B981]' : 'bg-[#38BDF8]';
                      return (
                        <div
                          key={`${day.dayNum}_${dIdx}`}
                          className="space-y-1 rounded-lg border border-slate-800 bg-[#0A1222] p-2"
                        >
                          <div className="flex items-center justify-between border-b border-slate-800/80 pb-1">
                            <span className="font-mono text-xs font-bold text-white tabular-nums">
                              {day.dayNum}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-400">
                              {lang === 'id' ? day.dayLabelId : day.dayLabelEn}
                            </span>
                          </div>
                          {(['s1', 's2', 's3'] as const).map((slotKey, sIdx) => {
                            const kind = day[slotKey];
                            const meta = TRAINING_SESSION_META[kind];
                            return (
                              <button
                                key={slotKey}
                                type="button"
                                onClick={() => handleCycleSlot(dIdx, slotKey)}
                                className={`flex w-full items-center gap-1.5 rounded border px-1.5 py-0.5 text-left text-[10px] font-semibold transition-opacity hover:opacity-90 ${meta.tone}`}
                              >
                                <span className="font-mono text-[9px] opacity-75">S{sIdx + 1}</span>
                                <span className="truncate">{lang === 'id' ? meta.shortId : meta.shortEn}</span>
                              </button>
                            );
                          })}
                          <div className="pt-0.5">
                            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                              <div className={`h-full ${intBarColor}`} style={{ width: `${intensity}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4. ACTIONABLE STAFF ADVICE CARDS */}
              {activeMsg.kind === 'STAFF_ADVICE' && activeMsg.staffAdviceCards && (
                <div className="space-y-2">
                  {activeMsg.staffAdviceCards.map((card) => {
                    const done = Boolean(completedAdviceIds[card.id]) || Boolean(card.applied);
                    const dismissed =
                      Boolean(completedAdviceIds[`dismiss:${card.id}`]) || Boolean(card.dismissed);
                    const Icon =
                      card.kind === 'STAFF_MEETING'
                        ? Users
                        : card.kind === 'SCOUTING'
                        ? Binoculars
                        : card.kind === 'TACTICS'
                        ? Activity
                        : Repeat;
                    if (dismissed) {
                      return (
                        <div
                          key={card.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/60 bg-[#0A1222]/60 px-3 py-1.5 text-[11px] text-slate-500"
                        >
                          <span className="truncate">{lang === 'id' ? card.titleId : card.titleEn}</span>
                          <span className="shrink-0 font-mono text-[10px]">
                            {lang === 'id' ? 'Diabaikan' : 'Dismissed'}
                          </span>
                        </div>
                      );
                    }
                    const isOneShotApproval =
                      card.actionType === 'HOLD_MEETING' ||
                      card.actionType === 'APPLY_PHILOSOPHY_PLAN' ||
                      card.actionType === 'SWAP_STARTER' ||
                      card.actionType === 'PROMOTE_YOUTH' ||
                      card.actionType === 'SHORTLIST_TARGETS';
                    return (
                      <div
                        key={card.id}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/35 bg-[#10B981]/12 text-[#10B981]">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-display text-xs font-bold text-white">
                              {lang === 'id' ? card.titleId : card.titleEn}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                              {lang === 'id' ? card.bodyId : card.bodyEn}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {!done && (
                            <button
                              type="button"
                              onClick={() =>
                                setCompletedAdviceIds((prev) => ({ ...prev, [`dismiss:${card.id}`]: true }))
                              }
                              className="rounded border border-slate-700 bg-[#0E172A] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white whitespace-nowrap"
                            >
                              {lang === 'id' ? 'Tolak' : 'Dismiss'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={done && isOneShotApproval}
                            onClick={() => {
                              onExecuteStaffAdvice?.(card);
                              if (isOneShotApproval) {
                                setCompletedAdviceIds((prev) => ({ ...prev, [card.id]: true }));
                              }
                            }}
                            className={`flex shrink-0 items-center gap-1 rounded px-3 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                              done && isOneShotApproval
                                ? 'border border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]'
                                : 'bg-[#1d63dc] text-white hover:bg-[#256ee8]'
                            }`}
                          >
                            {done && isOneShotApproval ? (
                              <>
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                {lang === 'id' ? 'Disetujui' : 'Approved'}
                              </>
                            ) : (
                              <>
                                <span>{lang === 'id' ? card.ctaId : card.ctaEn}</span>
                                <ArrowRight className="h-3 w-3" />
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 5. KEY FINDINGS POST-MATCH DATA HUB CARD */}
              {activeMsg.kind === 'KEY_FINDINGS' && activeMsg.keyFindingsData && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#10B981]">
                      <BarChart3 className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Temuan Utama Laga' : 'Match Key Findings'}
                    </div>
                    {onOpenMatchAnalytics && (
                      <button
                        type="button"
                        onClick={() => onOpenMatchAnalytics(activeMsg.keyFindingsData!.matchId)}
                        className="flex items-center gap-1 rounded bg-[#1d63dc] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#256ee8] whitespace-nowrap"
                      >
                        <Activity className="h-3 w-3" />
                        {lang === 'id' ? 'Buka Analitik' : 'Open Analytics'}
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {activeMsg.keyFindingsData.findings.map((kf) => (
                      <div key={kf.id} className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2">
                        <div className="text-xs font-bold text-white">
                          {lang === 'id' ? kf.titleId : kf.titleEn}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {lang === 'id' ? kf.summaryId : kf.summaryEn}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 6. MEDIA STORY */}
              {activeMsg.kind === 'MEDIA_STORY' && activeMsg.mediaStory && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <Newspaper className="h-3.5 w-3.5 text-[#38BDF8]" />
                    <span className="font-semibold text-slate-200">{activeMsg.mediaStory.outlet}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        activeMsg.mediaStory.sentiment === 'POSITIVE'
                          ? 'text-emerald-400'
                          : activeMsg.mediaStory.sentiment === 'CRITICAL'
                          ? 'text-rose-400'
                          : 'text-slate-300'
                      }
                    >
                      {activeMsg.mediaStory.sentiment === 'POSITIVE'
                        ? lang === 'id'
                          ? 'Sentimen Positif'
                          : 'Positive Buzz'
                        : activeMsg.mediaStory.sentiment === 'CRITICAL'
                        ? lang === 'id'
                          ? 'Sorotan Kritis'
                          : 'Critical Scrutiny'
                        : lang === 'id'
                        ? 'Netral'
                        : 'Neutral'}
                    </span>
                  </div>

                  {(activeMsg.mediaStory.fanQuoteId || activeMsg.mediaStory.fanQuoteEn) && (
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                      <div className="text-[10.5px] font-medium text-slate-400">
                        {lang === 'id' ? 'Suara Suporter' : 'Supporter Reaction'}
                      </div>
                      <p className="mt-1 text-xs italic leading-relaxed text-slate-200">
                        {lang === 'id'
                          ? activeMsg.mediaStory.fanQuoteId
                          : activeMsg.mediaStory.fanQuoteEn}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 7. AWARD SUMMARY */}
              {activeMsg.kind === 'AWARD_SUMMARY' && activeMsg.awardSummary && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                      <Trophy className="h-4 w-4" />
                      <span>{activeMsg.awardSummary.seasonLabel}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {activeMsg.awardSummary.categories.length} {lang === 'id' ? 'kategori' : 'awards'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {activeMsg.awardSummary.categories.map((cat) => (
                      <div key={cat.id} className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                        <div className="mb-1.5 text-xs font-semibold text-amber-300">
                          {lang === 'id' ? cat.titleId : cat.titleEn}
                        </div>
                        <div className="divide-y divide-slate-800/70">
                          {cat.top3.map((entry) => {
                            const playerObj = entry.playerId ? career.players[entry.playerId] : null;
                            const rankTone =
                              entry.rank === 1
                                ? 'text-amber-300 font-bold'
                                : entry.rank === 2
                                ? 'text-slate-200 font-semibold'
                                : 'text-amber-500/80 font-semibold';
                            return (
                              <div
                                key={`${cat.id}_${entry.rank}_${entry.name}`}
                                className="flex items-center justify-between gap-2 py-1 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className={`w-5 font-mono tabular-nums ${rankTone}`}>
                                    #{entry.rank}
                                  </span>
                                  {playerObj ? (
                                    <button
                                      type="button"
                                      onClick={() => onInspectPlayer(playerObj)}
                                      className="truncate font-medium text-white hover:text-emerald-300"
                                    >
                                      {entry.name}
                                    </button>
                                  ) : (
                                    <span className="truncate font-medium text-white">{entry.name}</span>
                                  )}
                                  <span className="truncate text-[11px] text-slate-400">
                                    · {entry.clubName}
                                  </span>
                                </div>
                                <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                                  {lang === 'id' ? entry.statSummaryId : entry.statSummaryEn}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {activeMsg.awardSummary.teamOfTheSeason &&
                    activeMsg.awardSummary.teamOfTheSeason.length > 0 && (
                      <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                        <div className="mb-1.5 text-xs font-semibold text-emerald-400">
                          {lang === 'id' ? 'Tim Terbaik Musim Ini (Best XI)' : 'Team of the Season (Best XI)'}
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {activeMsg.awardSummary.teamOfTheSeason.map((xi) => {
                            const playerObj = career.players[xi.playerId];
                            return (
                              <button
                                key={xi.playerId}
                                type="button"
                                onClick={() => playerObj && onInspectPlayer(playerObj)}
                                className="flex items-center justify-between gap-2 rounded border border-slate-800/80 bg-[#0E172A] px-2.5 py-1 text-left text-xs hover:border-slate-700"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="w-7 font-mono text-[11px] font-semibold text-emerald-400">
                                    {xi.position}
                                  </span>
                                  <span className="truncate font-medium text-slate-100">{xi.name}</span>
                                </div>
                                <span className="shrink-0 font-mono text-[11px] tabular-nums text-amber-300">
                                  {xi.avgRating.toFixed(2)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {activeMsg.awardSummary.canStartNextSeason &&
                    isSeasonComplete &&
                    onStartNextSeason && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3">
                        <div className="text-xs font-semibold text-emerald-300">
                          {lang === 'id'
                            ? 'Musim Selesai — Siap Memulai Musim Baru'
                            : 'Season Complete — Ready for Next Season'}
                        </div>
                        <button
                          type="button"
                          onClick={onStartNextSeason}
                          className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 whitespace-nowrap"
                        >
                          <span>{lang === 'id' ? 'Mulai Musim Baru' : 'Start Next Season'}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                </div>
              )}

              {/* Interactive Action Buttons Bar (Accept / Reject / Negotiate / View) */}
              {(activeMatchingOffer ||
                activeRelatedPlayer ||
                activeMsg.relatedClubId ||
                activeMsg.category === 'Transfer' ||
                activeMsg.category === 'Medical' ||
                activeMsg.category === 'Academy' ||
                (activeMsg.category === 'Match' && isMatchdayToday && onLaunchMatch) ||
                (activeMsg.category === 'Press' &&
                  career.activePressConference &&
                  !career.activePressConference.completed &&
                  onOpenPressConference)) && (
                <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-800/90 pt-3">
                  {activeMatchingOffer &&
                    onRespondIncomingOffer &&
                    canExecutePlayerDeal(activeRelatedPlayer ?? undefined, career.userClubId, career) && (
                      <>
                        <button
                          type="button"
                          onClick={() => onRespondIncomingOffer(activeMatchingOffer.id, 'ACCEPT')}
                          className="rounded bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] whitespace-nowrap"
                        >
                          {lang === 'id' ? 'Terima Tawaran' : 'Accept Offer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondIncomingOffer(activeMatchingOffer.id, 'COUNTER')}
                          className="rounded border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
                        >
                          {lang === 'id' ? 'Negosiasi (+15%)' : 'Negotiate (+15%)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondIncomingOffer(activeMatchingOffer.id, 'REJECT')}
                          className="rounded border border-red-500/45 bg-red-500/12 px-3 py-1.5 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20 whitespace-nowrap"
                        >
                          {lang === 'id' ? 'Tolak' : 'Reject'}
                        </button>
                      </>
                    )}

                  {activeRelatedPlayer && (
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(activeRelatedPlayer)}
                      className="rounded bg-[#1d63dc] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#256ee8] whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Lihat Profil Pemain' : 'View Player'}
                    </button>
                  )}

                  {activeMsg.relatedClubId && onInspectClub && (
                    <button
                      type="button"
                      onClick={() => onInspectClub(activeMsg.relatedClubId!)}
                      className="rounded border border-slate-700 bg-[#111D34] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-[#1d63dc] hover:text-white whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Lihat Profil Klub' : 'View Club'}
                    </button>
                  )}

                  {activeMsg.category === 'Transfer' && onOpenTransfers && (
                    <button
                      type="button"
                      onClick={() => onOpenTransfers('incoming-offers-section')}
                      className="rounded border border-[#38BDF8]/45 bg-[#38BDF8]/12 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#38BDF8]/20 whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Buka Bursa Transfer' : 'Open Transfer Hub'}
                    </button>
                  )}

                  {activeMsg.category === 'Medical' && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('medical')}
                      className="rounded border border-rose-500/45 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20 whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Buka Pusat Medis' : 'Open Medical Center'}
                    </button>
                  )}

                  {activeMsg.category === 'Academy' && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('development')}
                      className="rounded border border-violet-500/45 bg-violet-500/12 px-3 py-1.5 text-xs font-semibold text-violet-300 transition-colors hover:bg-violet-500/20 whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Buka Akademi' : 'Open Academy'}
                    </button>
                  )}

                  {activeMsg.category === 'Match' && isMatchdayToday && onLaunchMatch && (
                    <button
                      type="button"
                      onClick={onLaunchMatch}
                      className="inline-flex items-center gap-1.5 rounded bg-[#1d63dc] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#256ee8] whitespace-nowrap"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      {tr(lang, TEXT.football.goToMatch)}
                    </button>
                  )}

                  {activeMsg.category === 'Press' &&
                    career.activePressConference &&
                    !career.activePressConference.completed &&
                    onOpenPressConference && (
                      <button
                        type="button"
                        onClick={onOpenPressConference}
                        className="inline-flex items-center gap-1.5 rounded bg-[#1d63dc] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#256ee8] whitespace-nowrap"
                      >
                        <Mic className="h-3.5 w-3.5" />
                        {lang === 'id' ? 'Hadiri Konferensi Pers' : 'Attend Press Briefing'}
                      </button>
                    )}
                </footer>
              )}
            </article>
          )}
        </section>
      </div>
        </>
      )}
    </div>
  );
};
