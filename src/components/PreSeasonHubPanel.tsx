import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  CalendarPlus,
  Check,
  CheckCircle2,
  Flame,
  GraduationCap,
  MapPin,
  Plane,
  Play,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  CareerState,
  Language,
  Player,
  PreSeasonFocus,
  TrainingCampTier,
} from '../types/game';
import { formatCalendarDate, formatMoney } from '../i18n/translations';
import {
  estimateFriendlyRevenue,
  getTrainingCampPackagesForClub,
  sortPialaPresidenGroup,
} from '../engine/preSeasonEngine';
import { addDaysISO } from '../engine/fmEngine';
import { getLeagueMeta } from '../data/globalLeagues';
import { ClubBadge } from './ClubBadge';
import { SubTabPanel } from './FMWidgets';

interface PreSeasonHubPanelProps {
  career: CareerState;
  lang: Language;
  onBookTrainingCamp: (packageId: TrainingCampTier) => { errorId?: string; errorEn?: string };
  onScheduleFriendly: (
    opponentClubId: string,
    date: string,
    isUserHome: boolean,
  ) => { errorId?: string; errorEn?: string };
  onCancelFriendly: (friendlyId: string) => void;
  onSetPreSeasonFocus?: (focus: PreSeasonFocus) => void;
  onAcceptPreSeasonInvitation?: (invitationId: string) => { errorId?: string; errorEn?: string };
  onDeclinePreSeasonInvitations?: () => void;
  onAutoArrangeFriendlies?: () => { scheduledCount?: number; errorId?: string; errorEn?: string };
  onInviteTrialist?: (playerId: string) => { errorId?: string; errorEn?: string };
  onReleaseTrialist?: (playerId: string) => void;
  onToggleAcademyCallUp?: (playerId: string) => void;
  onInspectPlayer?: (player: Player) => void;
  onStartNegotiation?: (player: Player) => void;
  onLaunchMatch: () => void;
  onInspectClub: (clubId: string) => void;
}

const FOCUS_OPTIONS: Array<{
  id: PreSeasonFocus;
  titleId: string;
  titleEn: string;
  descId: string;
  descEn: string;
  effectId: string;
  effectEn: string;
}> = [
  {
    id: 'PHYSICAL_ENDURANCE',
    titleId: 'Fisik & Stamina',
    titleEn: 'Physical & Stamina',
    descId: 'Program VO2Max intensif dan pemulihan kondisi pasca-liburan.',
    descEn: 'Intensive VO2Max and post-holiday aerobic conditioning.',
    effectId: 'Kebugaran ++ · Sharpness +',
    effectEn: 'Fitness ++ · Sharpness +',
  },
  {
    id: 'TACTICAL_COHESION',
    titleId: 'Adaptasi Taktik',
    titleEn: 'Tactical Cohesion',
    descId: 'Mempercepat pemahaman formasi, peran baru, dan bola mati.',
    descEn: 'Accelerates formation familiarity, new roles, and set pieces.',
    effectId: 'Taktik ++ · Chemistry +',
    effectEn: 'Familiarity ++ · Chemistry +',
  },
  {
    id: 'MATCH_SHARPNESS',
    titleId: 'Ketajaman Laga',
    titleEn: 'Match Sharpness',
    descId: 'Latihan 11v11 internal berintensitas tinggi untuk ritme tanding.',
    descEn: 'High-tempo 11v11 internal games to rebuild match rhythm.',
    effectId: 'Sharpness ++ · Taktik +',
    effectEn: 'Sharpness ++ · Familiarity +',
  },
  {
    id: 'BALANCED_PREP',
    titleId: 'Seimbang Modern',
    titleEn: 'Modern Balanced',
    descId: 'Kombinasi terukur fisik, ketajaman laga, dan kekompakan tim.',
    descEn: 'Balanced blend of physical load, sharpness, and tactical shape.',
    effectId: 'Fisik + · Sharpness + · Taktik +',
    effectEn: 'Fitness + · Sharpness + · Tactics +',
  },
];

export const PreSeasonHubPanel: React.FC<PreSeasonHubPanelProps> = ({
  career,
  lang,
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
  onLaunchMatch,
  onInspectClub,
}) => {
  const ps = career.preSeason;
  const userClub = career.clubs[career.userClubId];

  const [subTab, setSubTab] = useState<'READINESS' | 'CAMP' | 'TOURNAMENT' | 'FRIENDLIES' | 'TRIALISTS'>('READINESS');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [friendlyRegion, setFriendlyRegion] = useState<'ALL' | 'DOMESTIC' | 'INTERNATIONAL'>('ALL');
  const [selectedOppId, setSelectedOppId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(addDaysISO(career.currentDate, 2));
  const [isUserHome, setIsUserHome] = useState<boolean>(true);
  const [trialSearch, setTrialSearch] = useState<string>('');

  const campCatalog = useMemo(() => getTrainingCampPackagesForClub(userClub), [userClub]);

  const seniorSquad = useMemo(() => {
    return Object.values(career.players)
      .filter((p) => p.clubId === career.userClubId && !p.isAcademy)
      .sort((a, b) => a.sharpness - b.sharpness || b.ca - a.ca);
  }, [career.players, career.userClubId]);

  const academyCandidates = useMemo(() => {
    const calledUpSet = new Set(ps?.academyCallUpIds ?? []);
    return Object.values(career.players)
      .filter((p) => p.clubId === career.userClubId && (p.isAcademy || calledUpSet.has(p.id)))
      .sort((a, b) => b.dynamicPa - a.dynamicPa || b.ca - a.ca)
      .slice(0, 12);
  }, [career.players, career.userClubId, ps?.academyCallUpIds]);

  const freeAgentCandidates = useMemo(() => {
    const q = trialSearch.trim().toLowerCase();
    return Object.values(career.players)
      .filter((p) => p.clubId === null && !p.isAcademy)
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q) ||
          p.nationality.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.ca - a.ca)
      .slice(0, 24);
  }, [career.players, trialSearch]);

  const opponentPool = useMemo(() => {
    const userNationId = userClub?.nationId;
    return Object.values(career.clubs)
      .filter((c) => c.id !== career.userClubId)
      .filter((c) => {
        const isDomestic = userNationId ? c.nationId === userNationId : c.region !== 'ASIA';
        if (friendlyRegion === 'DOMESTIC') return isDomestic;
        if (friendlyRegion === 'INTERNATIONAL') return !isDomestic;
        return true;
      })
      .sort((a, b) => Math.abs(a.reputation - (userClub?.reputation ?? 65)) - Math.abs(b.reputation - (userClub?.reputation ?? 65)));
  }, [career.clubs, career.userClubId, friendlyRegion, userClub]);

  const activeOppId = selectedOppId && career.clubs[selectedOppId] ? selectedOppId : opponentPool[0]?.id ?? '';
  const activeOpp = activeOppId ? career.clubs[activeOppId] : null;

  if (!ps || !userClub) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-6 text-center text-sm text-slate-400">
        {lang === 'id' ? 'Data pramusim tidak tersedia.' : 'Pre-season data unavailable.'}
      </div>
    );
  }

  const pp = ps.pialaPresiden;
  const isPreSeasonActive = career.currentDate < ps.leagueKickoffDate;
  const daysToKickoff = Math.max(
    0,
    Math.round((new Date(ps.leagueKickoffDate).getTime() - new Date(career.currentDate).getTime()) / 86_400_000),
  );

  const avgSharpness = seniorSquad.length
    ? Math.round(seniorSquad.reduce((s, p) => s + p.sharpness, 0) / seniorSquad.length)
    : 50;
  const avgFitness = seniorSquad.length
    ? Math.round(seniorSquad.reduce((s, p) => s + p.fitness, 0) / seniorSquad.length)
    : 85;
  const underSharpCount = seniorSquad.filter((p) => p.sharpness < 70).length;
  const readinessScore = Math.round(avgSharpness * 0.45 + avgFitness * 0.25 + userClub.tactics.familiarity * 0.3);

  const tableA = sortPialaPresidenGroup(pp.standings, 'A');
  const tableB = sortPialaPresidenGroup(pp.standings, 'B');
  const knockoutMatches = pp.matches.filter((m) => m.stage === 'SF' || m.stage === 'THIRD_PLACE' || m.stage === 'FINAL');
  const userTourneyMatches = pp.matches.filter(
    (m) => m.homeClubId === career.userClubId || m.awayClubId === career.userClubId,
  );
  const estRevenue = activeOpp ? estimateFriendlyRevenue(userClub, activeOpp, isUserHome) : 0;

  const invitationStatus = ps.invitationStatus ?? (pp.userParticipating ? 'ACCEPTED' : 'PENDING');
  const invitations = ps.invitations ?? [];
  const trialists = ps.trialists ?? [];
  const calledUpSet = new Set(ps.academyCallUpIds ?? []);
  const playerMinutes = ps.playerMinutes ?? {};

  const showMsg = (kind: 'ok' | 'err', text: string) => setFeedback({ kind, text });

  const handleBookCamp = (pkgId: TrainingCampTier) => {
    const res = onBookTrainingCamp(pkgId);
    if (res.errorId || res.errorEn) {
      showMsg('err', (lang === 'id' ? res.errorId : res.errorEn) ?? 'Error');
    } else {
      showMsg(
        'ok',
        lang === 'id'
          ? 'Pemusatan latihan pramusim dikonfirmasi! Tawaran sponsor di Keuangan telah diperbarui.'
          : 'Pre-season training camp confirmed! Sponsor offers in Finances have been upgraded.',
      );
    }
  };

  const handleAcceptInvitation = (invId: string) => {
    const res = onAcceptPreSeasonInvitation?.(invId) ?? {};
    if (res.errorId || res.errorEn) {
      showMsg('err', (lang === 'id' ? res.errorId : res.errorEn) ?? 'Error');
    } else {
      showMsg(
        'ok',
        lang === 'id'
          ? 'Undangan turnamen diterima! Uang tampil langsung masuk kas & jadwal grup ditambahkan.'
          : 'Tournament invitation accepted! Appearance fee credited and group fixtures added.',
      );
    }
  };

  const handleAutoArrange = () => {
    const res = onAutoArrangeFriendlies?.() ?? {};
    if (res.errorId || res.errorEn) {
      showMsg('err', (lang === 'id' ? res.errorId : res.errorEn) ?? 'Error');
    } else {
      showMsg(
        'ok',
        lang === 'id'
          ? `Asisten berhasil mengatur ${res.scheduledCount ?? 0} laga uji coba bertahap di kalender pramusim.`
          : `Assistant scheduled ${res.scheduledCount ?? 0} progressive pre-season friendlies.`,
      );
    }
  };

  const handleScheduleFriendly = () => {
    if (!activeOppId) return;
    const res = onScheduleFriendly(activeOppId, selectedDate, isUserHome);
    if (res.errorId || res.errorEn) {
      showMsg('err', (lang === 'id' ? res.errorId : res.errorEn) ?? 'Error');
    } else {
      showMsg(
        'ok',
        lang === 'id'
          ? `Uji coba vs ${activeOpp?.name ?? 'Lawan'} resmi dijadwalkan pada ${formatCalendarDate(selectedDate, 'id')}.`
          : `Friendly vs ${activeOpp?.name ?? 'Opponent'} scheduled for ${formatCalendarDate(selectedDate, 'en')}.`,
      );
    }
  };

  const handleInviteTrial = (pid: string, name: string) => {
    const res = onInviteTrialist?.(pid) ?? {};
    if (res.errorId || res.errorEn) {
      showMsg('err', (lang === 'id' ? res.errorId : res.errorEn) ?? 'Error');
    } else {
      showMsg(
        'ok',
        lang === 'id'
          ? `${name} bergabung seleksi 14 hari (€0 gaji). Mainkan di uji coba untuk membuka 100% scout.`
          : `${name} joined on a 14-day zero-wage trial. Feature them in friendlies to unlock 100% scout report.`,
      );
    }
  };

  const getClubLeagueShort = (clubId: string): string => {
    const c = career.clubs[clubId];
    if (!c) return '';
    if (c.worldLeagueId) return getLeagueMeta(c.worldLeagueId)?.shortName ?? '';
    return c.country ?? c.tier;
  };

  const navItems: Array<{
    id: typeof subTab;
    labelId: string;
    labelEn: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    { id: 'READINESS', labelId: 'Kesiapan', labelEn: 'Readiness', icon: <Activity className="h-3.5 w-3.5" />, accent: 'bg-[#10B981] text-[#05110C]' },
    { id: 'CAMP', labelId: 'TC & Tur', labelEn: 'Camps & Tours', icon: <Plane className="h-3.5 w-3.5" />, accent: 'bg-[#38BDF8] text-[#04121D]' },
    { id: 'TOURNAMENT', labelId: 'Turnamen', labelEn: 'Invitations', icon: <Trophy className="h-3.5 w-3.5" />, accent: 'bg-amber-400 text-[#1C1202]' },
    { id: 'FRIENDLIES', labelId: `Uji Coba (${ps.friendlies.length})`, labelEn: `Friendlies (${ps.friendlies.length})`, icon: <CalendarPlus className="h-3.5 w-3.5" />, accent: 'bg-[#10B981] text-[#05110C]' },
    { id: 'TRIALISTS', labelId: `Trialist (${trialists.length}/3)`, labelEn: `Trialists (${trialists.length}/3)`, icon: <UserCheck className="h-3.5 w-3.5" />, accent: 'bg-sky-400 text-[#05121C]' },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
      {/* Compact Command Header & KPI Strip */}
      <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-white sm:text-lg">
              {lang === 'id' ? `Pusat Pramusim · Musim ${ps.season}` : `Pre-Season Command Hub · Season ${ps.season}`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isPreSeasonActive
                ? lang === 'id'
                  ? `H-${daysToKickoff} menuju Kick-Off Liga (${formatCalendarDate(ps.leagueKickoffDate, 'id')}) · Bonus Sponsor Tur +${ps.commercialBoostPct}%`
                  : `${daysToKickoff} days to League Kick-Off (${formatCalendarDate(ps.leagueKickoffDate, 'en')}) · Tour Commercial Boost +${ps.commercialBoostPct}%`
                : lang === 'id'
                ? 'Periode pramusim telah berakhir · Liga resmi sedang berjalan.'
                : 'Pre-season window closed · League campaign underway.'}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-right sm:gap-5">
            <div>
              <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Kesiapan' : 'Readiness'}</div>
              <div className={`font-mono text-base font-bold tabular-nums ${readinessScore >= 78 ? 'text-[#10B981]' : readinessScore >= 64 ? 'text-amber-300' : 'text-rose-400'}`}>
                {readinessScore}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Sharpness</div>
              <div className={`font-mono text-base font-bold tabular-nums ${avgSharpness >= 75 ? 'text-[#10B981]' : avgSharpness >= 60 ? 'text-amber-300' : 'text-rose-400'}`}>
                {avgSharpness}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Taktik' : 'Familiarity'}</div>
              <div className="font-mono text-base font-bold text-[#38BDF8] tabular-nums">
                {userClub.tactics.familiarity}%
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable 5-Tab Bar (44px touch targets on mobile) */}
        <div className="mt-3.5 flex gap-1.5 overflow-x-auto pb-1">
          {navItems.map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSubTab(item.id);
                  setFeedback(null);
                }}
                className={`flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? item.accent
                    : 'border border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{lang === 'id' ? item.labelId : item.labelEn}</span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                : 'border-rose-500/40 bg-rose-950/40 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      <SubTabPanel panelKey={subTab} className="space-y-3">
        {/* ================= TAB 1: READINESS, FOCUS & ACADEMY CALL-UPS ================= */}
        {subTab === 'READINESS' && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Conditioning Focus + Squad Readiness Table */}
            <div className="space-y-3 lg:col-span-8">
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? 'Fokus Pengondisian Pramusim' : 'Pre-Season Conditioning Focus'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Pemain memulai pramusim dengan sharpness 45–55%. Gabungkan fokus latihan, TC, dan menit uji coba.'
                        : 'Players return at 45–55% match sharpness. Combine daily focus, camps, and friendly minutes.'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {FOCUS_OPTIONS.map((opt) => {
                    const active = (ps.focus ?? 'BALANCED_PREP') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        disabled={!isPreSeasonActive}
                        onClick={() => {
                          onSetPreSeasonFocus?.(opt.id);
                          showMsg(
                            'ok',
                            lang === 'id'
                              ? `Fokus pramusim diubah ke ${opt.titleId}.`
                              : `Pre-season focus set to ${opt.titleEn}.`,
                          );
                        }}
                        className={`min-h-[44px] rounded-lg border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#10B981] bg-[#10B981]/12 text-white'
                            : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-bold">
                            {lang === 'id' ? opt.titleId : opt.titleEn}
                          </span>
                          {active && <Check className="h-3.5 w-3.5 text-[#10B981]" />}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {lang === 'id' ? opt.descId : opt.descEn}
                        </p>
                        <div className="mt-1.5 font-mono text-[10px] text-[#38BDF8]">
                          {lang === 'id' ? opt.effectId : opt.effectEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-Player Match Sharpness & Pre-Season Minutes Tracker */}
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? 'Pantauan Ketajaman & Menit Pramusim Skuad' : 'Squad Match Sharpness & Pre-Season Minutes'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {lang === 'id'
                        ? `${underSharpCount} pemain masih di bawah 70% sharpness — rotasikan di uji coba agar siap pekan pertama.`
                        : `${underSharpCount} players below 70% match sharpness — rotate them in friendlies before Week 1.`}
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-slate-800/80">
                  {seniorSquad.slice(0, 18).map((p) => {
                    const mins = playerMinutes[p.id] ?? 0;
                    const needsMins = p.sharpness < 70;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <button
                          onClick={() => onInspectPlayer?.(p)}
                          className="min-w-0 flex-1 text-left hover:text-[#38BDF8]"
                        >
                          <div className="flex items-center gap-1.5 truncate font-semibold text-white">
                            <span className="truncate">{p.name}</span>
                            {p.isTrialist && (
                              <span className="font-mono text-[10px] text-sky-400">· Trialist</span>
                            )}
                            {calledUpSet.has(p.id) && (
                              <span className="font-mono text-[10px] text-amber-300">· U-19</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.position} · {p.age}th · {lang === 'id' ? 'Kondisi' : 'Fit'} {p.fitness}%
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-4 font-mono tabular-nums">
                          <div className="text-right">
                            <div className="text-[10px] text-slate-400">{lang === 'id' ? 'Menit' : 'Mins'}</div>
                            <div className="text-xs font-bold text-slate-200">{mins}&apos;</div>
                          </div>
                          <div className="w-20">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className={needsMins ? 'text-amber-300' : 'text-[#10B981]'}>
                                {p.sharpness}%
                              </span>
                              <span className="text-slate-500">
                                {needsMins ? (lang === 'id' ? 'Kurang' : 'Low') : (lang === 'id' ? 'Siap' : 'Ready')}
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  p.sharpness >= 75
                                    ? 'bg-[#10B981]'
                                    : p.sharpness >= 60
                                    ? 'bg-amber-400'
                                    : 'bg-rose-500'
                                }`}
                                style={{ width: `${Math.min(100, p.sharpness)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Academy Pre-Season Call-Ups */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-4">
              <div className="mb-3 flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-amber-300" />
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Panggilan Akademi Pramusim' : 'Academy Pre-Season Call-Ups'}
                </h3>
              </div>
              <p className="mb-3 text-xs text-slate-400">
                {lang === 'id'
                  ? 'Bawa talenta akademi ke skuad pramusim untuk diuji di laga uji coba; mereka otomatis kembali ke akademi saat liga dimulai.'
                  : 'Bring academy prospects into pre-season friendlies without permanent promotion; they return automatically at league kick-off.'}
              </p>
              <div className="divide-y divide-slate-800/80">
                {academyCandidates.map((yp) => {
                  const called = calledUpSet.has(yp.id);
                  return (
                    <div key={yp.id} className="flex items-center justify-between gap-2 py-2.5">
                      <button
                        onClick={() => onInspectPlayer?.(yp)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-xs font-semibold text-white hover:text-[#38BDF8]">
                          {yp.name}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {yp.position} · {yp.age}th · CA {yp.ca} / PA {yp.dynamicPa}
                        </div>
                      </button>
                      <button
                        disabled={!isPreSeasonActive}
                        onClick={() => onToggleAcademyCallUp?.(yp.id)}
                        className={`min-h-[36px] shrink-0 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                          called
                            ? 'border border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                            : 'border border-slate-700 bg-[#0A1222] text-slate-200 hover:border-[#10B981] hover:text-[#10B981]'
                        }`}
                      >
                        {called
                          ? lang === 'id'
                            ? 'Kembalikan'
                            : 'Return'
                          : lang === 'id'
                          ? 'Panggil Uji'
                          : 'Call Up'}
                      </button>
                    </div>
                  );
                })}
                {academyCandidates.length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-500">
                    {lang === 'id' ? 'Belum ada pemain akademi tersedia.' : 'No academy prospects available.'}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: CLUB-AWARE GLOBAL TRAINING CAMPS ================= */}
        {subTab === 'CAMP' && (
          <div className="space-y-3">
            {ps.trainingCamp && (
              <div className="rounded-xl border border-[#38BDF8]/40 bg-[#0E172A] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#38BDF8]">
                      {ps.trainingCamp.completed
                        ? lang === 'id'
                          ? 'TC Pramusim Rampung'
                          : 'Training Camp Completed'
                        : lang === 'id'
                        ? 'TC Pramusim Sedang Berjalan'
                        : 'Active Pre-Season Camp'}
                    </div>
                    <h3 className="mt-0.5 font-display text-base font-bold text-white">
                      {lang === 'id' ? ps.trainingCamp.nameId : ps.trainingCamp.nameEn}
                    </h3>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{lang === 'id' ? ps.trainingCamp.locationId : ps.trainingCamp.locationEn}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {ps.trainingCamp.startDate} → {ps.trainingCamp.endDate}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs text-slate-400">
                      {lang === 'id' ? 'Progres Hari' : 'Camp Progress'}
                    </div>
                    <div className="text-base font-bold text-white">
                      {ps.trainingCamp.daysCompleted} / {ps.trainingCamp.totalDays}
                    </div>
                    <div className="text-xs text-[#10B981]">
                      +{ps.trainingCamp.commercialBoostPct}% {lang === 'id' ? 'Sponsor' : 'Commercial'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {campCatalog.map((pkg) => {
                const isBooked = ps.trainingCamp?.packageId === pkg.id;
                const locked = userClub.reputation < pkg.minReputation;
                const unaffordable = userClub.finances.balance < pkg.cost;
                const disabled = Boolean(ps.trainingCamp) || !isPreSeasonActive || locked || unaffordable;
                return (
                  <div
                    key={pkg.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      isBooked
                        ? 'border-[#38BDF8] bg-[#38BDF8]/8'
                        : 'border-slate-800 bg-[#0E172A]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-sm font-bold text-white">
                          {lang === 'id' ? pkg.nameId : pkg.nameEn}
                        </h3>
                        <span className="shrink-0 font-mono text-xs font-bold text-amber-300 tabular-nums">
                          {formatMoney(pkg.cost, lang)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>{lang === 'id' ? pkg.locationId : pkg.locationEn}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{pkg.durationDays}d</span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {lang === 'id' ? pkg.descId : pkg.descEn}
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-slate-800/80 pt-2.5 font-mono text-[11px] tabular-nums">
                        <div className="text-[#10B981]">+{pkg.sharpnessGain} Sharpness</div>
                        <div className="text-[#38BDF8]">+{pkg.familiarityGain}% {lang === 'id' ? 'Taktik' : 'Tactics'}</div>
                        <div className="text-slate-300">+{pkg.moraleGain} {lang === 'id' ? 'Moral' : 'Morale'}</div>
                        <div className="text-amber-300">+{pkg.commercialBoostPct}% Sponsor</div>
                      </div>
                    </div>
                    <button
                      disabled={disabled}
                      onClick={() => handleBookCamp(pkg.id)}
                      className={`mt-4 min-h-[44px] w-full rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                        isBooked
                          ? 'bg-[#38BDF8]/20 text-[#38BDF8]'
                          : disabled
                          ? 'cursor-not-allowed border border-slate-800 bg-[#0A1222] text-slate-500'
                          : 'bg-[#10B981] text-[#05120D] hover:bg-[#34D399]'
                      }`}
                    >
                      {isBooked
                        ? lang === 'id'
                          ? 'Terjadwal Musim Ini'
                          : 'Booked This Season'
                        : locked
                        ? lang === 'id'
                          ? `Butuh Reputasi ≥ ${pkg.minReputation}`
                          : `Requires Rep ≥ ${pkg.minReputation}`
                        : unaffordable
                        ? lang === 'id'
                          ? 'Kas Klub Belum Cukup'
                          : 'Insufficient Balance'
                        : ps.trainingCamp
                        ? lang === 'id'
                          ? 'TC Lain Sudah Dipilih'
                          : 'Another Camp Booked'
                        : lang === 'id'
                        ? 'Pesan Paket TC Ini'
                        : 'Book This Training Camp'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 3: REPUTATION-TIERED TOURNAMENT INVITATIONS / LIVE CUP ================= */}
        {subTab === 'TOURNAMENT' && (
          <div className="space-y-3">
            {invitationStatus === 'PENDING' && (
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-white">
                      {lang === 'id' ? 'Undangan Turnamen & Tur Pramusim' : 'Pre-Season Tournament Invitations'}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Pilih 1 undangan sesuai target reputasi & finansial klub, atau tolak semua untuk fokus mengatur uji coba mandiri.'
                        : 'Accept 1 tournament invitation matching your club ambitions, or decline all to schedule custom friendlies only.'}
                    </p>
                  </div>
                  <button
                    disabled={!isPreSeasonActive}
                    onClick={() => {
                      onDeclinePreSeasonInvitations?.();
                      showMsg(
                        'ok',
                        lang === 'id'
                          ? 'Seluruh undangan ditolak. Anda kini bebas mengatur jadwal uji coba mandiri.'
                          : 'All invitations declined. Focus on your custom friendly schedule.',
                      );
                    }}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0A1222] px-3 py-2 text-xs font-semibold text-slate-300 hover:border-rose-500/60 hover:text-rose-300"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>{lang === 'id' ? 'Tolak Semua & Uji Coba Mandiri' : 'Decline All (Custom Friendlies)'}</span>
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
                  {invitations.map((inv) => {
                    const locked = userClub.reputation < inv.minReputation;
                    const tierLabel =
                      inv.tier === 'PRESTIGE'
                        ? lang === 'id'
                          ? 'Undangan Elit Global'
                          : 'Prestige Global'
                        : inv.tier === 'CONTINENTAL'
                        ? lang === 'id'
                          ? 'Undangan Regional'
                          : 'Continental'
                        : lang === 'id'
                        ? 'Pramusim Domestik'
                        : 'Domestic Pre-Season';
                    return (
                      <div
                        key={inv.id}
                        className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0A1222] p-4"
                      >
                        <div>
                          <div className="text-[11px] font-semibold text-amber-300">
                            {tierLabel} · +{inv.commercialBoostPct}% Sponsor
                          </div>
                          <h4 className="mt-1 font-display text-sm font-bold text-white">
                            {lang === 'id' ? inv.nameId : inv.nameEn}
                          </h4>
                          <div className="mt-1 text-xs text-slate-400">
                            {lang === 'id' ? inv.hostVenueId : inv.hostVenueEn}
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-slate-300">
                            {lang === 'id' ? inv.descId : inv.descEn}
                          </p>
                          <div className="mt-3 space-y-1 border-t border-slate-800 pt-2.5 font-mono text-xs tabular-nums">
                            <div className="flex justify-between">
                              <span className="text-slate-400">{lang === 'id' ? 'Uang Tampil' : 'Appearance Fee'}</span>
                              <span className="font-bold text-[#10B981]">{formatMoney(inv.appearanceFee, lang)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">{lang === 'id' ? 'Hadiah Juara' : 'Winner Prize'}</span>
                              <span className="font-bold text-amber-300">{formatMoney(inv.championPrize, lang)}</span>
                            </div>
                          </div>
                          <div className="mt-2.5 text-[11px] text-slate-400">
                            <span className="font-semibold text-slate-300">{lang === 'id' ? 'Peserta:' : 'Clubs:'} </span>
                            {inv.participantIds
                              .filter((id) => id !== userClub.id)
                              .slice(0, 4)
                              .map((id) => career.clubs[id]?.shortName ?? id)
                              .join(' · ')}
                          </div>
                        </div>
                        <button
                          disabled={locked || !isPreSeasonActive}
                          onClick={() => handleAcceptInvitation(inv.id)}
                          className={`mt-4 min-h-[44px] w-full rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                            locked || !isPreSeasonActive
                              ? 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                              : 'bg-amber-400 text-[#1C1202] hover:bg-amber-300'
                          }`}
                        >
                          {locked
                            ? lang === 'id'
                              ? `Butuh Reputasi ≥ ${inv.minReputation}`
                              : `Requires Rep ≥ ${inv.minReputation}`
                            : lang === 'id'
                            ? 'Terima Undangan Ini'
                            : 'Accept Invitation'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {invitationStatus === 'DECLINED' && (
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-6 text-center">
                <Trophy className="mx-auto h-7 w-7 text-slate-500" />
                <h3 className="mt-2 font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Fokus Uji Coba Mandiri' : 'Custom Friendlies Focus'}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Anda memilih melewati turnamen pramusim musim ini agar jadwal lebih fleksibel untuk TC dan uji coba pilihan sendiri.'
                    : 'You declined pre-season tournament invitations to retain full control over custom friendlies and conditioning.'}
                </p>
                <button
                  onClick={() => setSubTab('FRIENDLIES')}
                  className="mt-4 min-h-[44px] rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#05120D] hover:bg-[#34D399]"
                >
                  {lang === 'id' ? 'Atur Laga Uji Coba' : 'Manage Friendlies'}
                </button>
              </div>
            )}

            {invitationStatus === 'ACCEPTED' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-amber-500/30 bg-[#0E172A] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        {lang === 'id' ? pp.nameId : pp.nameEn}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {lang === 'id' ? pp.hostVenueId : pp.hostVenueEn} ·{' '}
                        {lang === 'id' ? 'Juara:' : 'Prize:'} {formatMoney(pp.prizes.champion, lang)}
                      </p>
                    </div>
                    {pp.championClubId && (
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                        <Award className="h-4 w-4" />
                        <span>
                          {lang === 'id' ? 'Juara:' : 'Winner:'} {career.clubs[pp.championClubId]?.name}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Group Tables A & B */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {[
                    { title: lang === 'id' ? 'Grup A' : 'Group A', rows: tableA },
                    { title: lang === 'id' ? 'Grup B' : 'Group B', rows: tableB },
                  ].map((grp) => (
                    <div key={grp.title} className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                      <h4 className="mb-2 font-display text-xs font-bold text-amber-300">{grp.title}</h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                              <th className="py-1.5 font-medium">{lang === 'id' ? 'Klub' : 'Club'}</th>
                              <th className="py-1.5 text-center font-mono">M</th>
                              <th className="py-1.5 text-center font-mono">SG</th>
                              <th className="py-1.5 text-right font-mono">Poin</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/60">
                            {grp.rows.map((row, idx) => {
                              const c = career.clubs[row.clubId];
                              const isUser = row.clubId === career.userClubId;
                              return (
                                <tr key={row.clubId} className={isUser ? 'bg-[#10B981]/10' : ''}>
                                  <td className="py-2">
                                    <button
                                      onClick={() => onInspectClub(row.clubId)}
                                      className="flex items-center gap-2 text-left"
                                    >
                                      <span className={`w-4 font-mono text-[11px] tabular-nums ${idx < 2 ? 'text-[#10B981]' : 'text-slate-500'}`}>
                                        {idx + 1}
                                      </span>
                                      {c && (
                                        <ClubBadge
                                          shortName={c.shortName}
                                          primaryColor={c.primaryColor}
                                          secondaryColor={c.secondaryColor}
                                          size={20}
                                        />
                                      )}
                                      <span className={`truncate font-semibold ${isUser ? 'text-[#10B981]' : 'text-slate-200'}`}>
                                        {c?.name ?? row.clubId}
                                      </span>
                                    </button>
                                  </td>
                                  <td className="py-2 text-center font-mono text-slate-300 tabular-nums">{row.played}</td>
                                  <td className="py-2 text-center font-mono text-slate-300 tabular-nums">{row.gf - row.ga}</td>
                                  <td className="py-2 text-right font-mono font-bold text-white tabular-nums">{row.points}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>

                {/* User Tournament Fixtures & Knockouts */}
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                  <h4 className="mb-2.5 font-display text-xs font-bold text-white">
                    {lang === 'id' ? 'Jadwal & Hasil Klub Anda' : 'Your Tournament Fixtures'}
                  </h4>
                  <div className="divide-y divide-slate-800/70">
                    {[...userTourneyMatches, ...knockoutMatches.filter((m) => !userTourneyMatches.some((u) => u.id === m.id))].map((m) => {
                      const hc = career.clubs[m.homeClubId];
                      const ac = career.clubs[m.awayClubId];
                      const isTodayUser =
                        !m.played &&
                        m.date === career.currentDate &&
                        (m.homeClubId === career.userClubId || m.awayClubId === career.userClubId);
                      return (
                        <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">{m.date}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-[11px] font-semibold text-amber-300">{m.matchDayLabel}</span>
                          </div>
                          <div className="flex items-center gap-2 font-semibold text-white">
                            <span>{hc?.shortName ?? m.homeClubId}</span>
                            <span className="font-mono text-slate-300 tabular-nums">
                              {m.played ? `${m.homeGoals} - ${m.awayGoals}` : 'vs'}
                            </span>
                            <span>{ac?.shortName ?? m.awayClubId}</span>
                          </div>
                          {isTodayUser && (
                            <button
                              onClick={onLaunchMatch}
                              className="flex min-h-[36px] items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#05120D]"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              <span>{lang === 'id' ? 'Mainkan' : 'Play'}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: ASSISTANT AUTO-FRIENDLIES & MANUAL SCHEDULER ================= */}
        {subTab === 'FRIENDLIES' && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Assistant 1-Click Ramp + Manual Picker */}
            <div className="space-y-3 lg:col-span-6">
              <div className="rounded-xl border border-[#10B981]/35 bg-[#0E172A] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? 'Penjadwalan Otomatis Asisten' : 'Assistant Auto-Scheduler'}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Susun hingga 4 uji coba bertahap (1 pemanasan, 2 setara, 1 gladi bersih) dengan jeda pemulihan 4–5 hari.'
                        : 'Arrange up to 4 progressive friendlies (1 warmup, 2 balanced tests, 1 dress rehearsal) spaced 4–5 days apart.'}
                    </p>
                  </div>
                  <Sparkles className="h-5 w-5 shrink-0 text-[#10B981]" />
                </div>
                <button
                  disabled={!isPreSeasonActive}
                  onClick={handleAutoArrange}
                  className="mt-3 min-h-[44px] w-full rounded-lg bg-[#10B981] px-4 py-2.5 text-xs font-bold text-[#05120D] hover:bg-[#34D399] disabled:opacity-50"
                >
                  {lang === 'id' ? 'Minta Asisten Atur 4 Uji Coba' : 'Ask Assistant to Arrange 4 Friendlies'}
                </button>
              </div>

              {/* Manual Friendly Scheduler */}
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 space-y-3">
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Jadwalkan Uji Coba Manual' : 'Schedule Custom Friendly'}
                </h3>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['ALL', 'DOMESTIC', 'INTERNATIONAL'] as const).map((r) => (
                    <button
                      key={r}
                      onClick={() => setFriendlyRegion(r)}
                      className={`min-h-[38px] rounded-lg border text-xs font-semibold ${
                        friendlyRegion === r
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                          : 'border-slate-800 bg-[#0A1222] text-slate-400'
                      }`}
                    >
                      {r === 'ALL'
                        ? lang === 'id'
                          ? 'Semua'
                          : 'All'
                        : r === 'DOMESTIC'
                        ? lang === 'id'
                          ? 'Domestik'
                          : 'Domestic'
                        : lang === 'id'
                        ? 'Internasional'
                        : 'International'}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    {lang === 'id' ? 'Pilih Lawan' : 'Select Opponent'}
                  </label>
                  <select
                    value={activeOppId}
                    onChange={(e) => setSelectedOppId(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-[#0A1222] px-3 text-xs text-white"
                  >
                    {opponentPool.slice(0, 60).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({getClubLeagueShort(c.id)} · Rep {c.reputation})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      {lang === 'id' ? 'Tanggal Laga' : 'Match Date'}
                    </label>
                    <input
                      type="date"
                      value={selectedDate}
                      min={addDaysISO(career.currentDate, 1)}
                      max={addDaysISO(ps.leagueKickoffDate, -1)}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-[#0A1222] px-3 font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      {lang === 'id' ? 'Status Laga' : 'Venue'}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => setIsUserHome(true)}
                        className={`min-h-[44px] rounded-lg border text-xs font-semibold ${
                          isUserHome
                            ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                            : 'border-slate-800 bg-[#0A1222] text-slate-400'
                        }`}
                      >
                        {lang === 'id' ? 'Kandang' : 'Home'}
                      </button>
                      <button
                        onClick={() => setIsUserHome(false)}
                        className={`min-h-[44px] rounded-lg border text-xs font-semibold ${
                          !isUserHome
                            ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                            : 'border-slate-800 bg-[#0A1222] text-slate-400'
                        }`}
                      >
                        {lang === 'id' ? 'Tandang' : 'Away'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-800 pt-2.5 text-xs">
                  <span className="text-slate-400">
                    {lang === 'id' ? 'Estimasi Pemasukan' : 'Est. Matchday Income'}
                  </span>
                  <span className="font-mono font-bold text-[#10B981] tabular-nums">
                    {formatMoney(estRevenue, lang)}
                  </span>
                </div>

                <button
                  disabled={!isPreSeasonActive || !activeOppId}
                  onClick={handleScheduleFriendly}
                  className="min-h-[44px] w-full rounded-lg border border-[#38BDF8]/60 bg-[#38BDF8]/15 px-4 py-2 text-xs font-bold text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-50"
                >
                  {lang === 'id' ? 'Tambahkan ke Kalender Pramusim' : 'Add to Pre-Season Calendar'}
                </button>
              </div>
            </div>

            {/* Scheduled Friendlies List */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-6">
              <h3 className="mb-3 font-display text-sm font-bold text-white">
                {lang === 'id' ? 'Daftar Laga Uji Coba Musim Ini' : 'Scheduled Pre-Season Friendlies'}
              </h3>
              {ps.friendlies.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Belum ada laga uji coba. Gunakan tombol Asisten di samping untuk mengatur 4 laga otomatis.'
                    : 'No friendlies booked yet. Use the Assistant scheduler to arrange 4 progressive warmups.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {ps.friendlies.map((f) => {
                    const oppId = f.homeClubId === userClub.id ? f.awayClubId : f.homeClubId;
                    const opp = career.clubs[oppId];
                    const isToday = !f.played && f.date === career.currentDate;
                    return (
                      <div key={f.id} className="flex items-center justify-between gap-2 py-3 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {opp && (
                              <ClubBadge
                                shortName={opp.shortName}
                                primaryColor={opp.primaryColor}
                                secondaryColor={opp.secondaryColor}
                                size={20}
                              />
                            )}
                            <button
                              onClick={() => onInspectClub(oppId)}
                              className="truncate font-semibold text-white hover:text-[#38BDF8]"
                            >
                              vs {opp?.name ?? oppId}
                            </button>
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                            {f.date} · {f.isUserHome ? (lang === 'id' ? 'Kandang' : 'Home') : (lang === 'id' ? 'Tandang' : 'Away')} · {formatMoney(f.estimatedRevenue, lang)}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {f.played ? (
                            <span className="font-mono text-xs font-bold text-white tabular-nums">
                              {f.homeGoals} - {f.awayGoals}
                            </span>
                          ) : isToday ? (
                            <button
                              onClick={onLaunchMatch}
                              className="flex min-h-[38px] items-center gap-1 rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#05120D]"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              <span>{lang === 'id' ? 'Main' : 'Play'}</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => onCancelFriendly(f.id)}
                              title={lang === 'id' ? 'Batalkan uji coba' : 'Cancel friendly'}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:border-rose-500/60 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 5: 14-DAY FREE AGENT TRIALISTS ================= */}
        {subTab === 'TRIALISTS' && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Active Trialists */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Pemain Seleksi Aktif (Maks 3)' : 'Active Trialists (Max 3)'}
                </h3>
                <span className="font-mono text-xs text-[#38BDF8] tabular-nums">
                  {trialists.length}/3
                </span>
              </div>
              {trialists.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Belum ada pemain trialist. Undang pemain Free Agent dari daftar di samping untuk seleksi gratis 14 hari (€0 gaji).'
                    : 'No active trialists. Invite Free Agents on a zero-wage 14-day trial to evaluate them in training and friendlies.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {trialists.map((tr) => {
                    const p = career.players[tr.playerId];
                    if (!p) return null;
                    return (
                      <div key={tr.playerId} className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            onClick={() => onInspectPlayer?.(p)}
                            className="text-left"
                          >
                            <div className="text-xs font-bold text-white hover:text-[#38BDF8]">{p.name}</div>
                            <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {p.position} · {p.age}th · {p.nationality}
                            </div>
                          </button>
                          <div className="text-right font-mono text-[11px] tabular-nums">
                            <div className="text-[#10B981]">
                              {tr.scoutUnlocked >= 80 ? `CA ${p.ca} / PA ${p.dynamicPa}` : `Scout ${tr.scoutUnlocked}%`}
                            </div>
                            <div className="text-slate-400">s/d {tr.endDate}</div>
                          </div>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-[#38BDF8]"
                            style={{ width: `${tr.scoutUnlocked}%` }}
                          />
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                          <span>{lang === 'id' ? `Diamati ${tr.daysObserved}h` : `${tr.daysObserved}d observed`}</span>
                          <span>
                            {lang === 'id' ? `Laga: ${tr.matchesPlayed}` : `Apps: ${tr.matchesPlayed}`}
                            {tr.matchesPlayed > 0 ? ` · Rating ${tr.avgRating}` : ''}
                          </span>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button
                            onClick={() => onStartNegotiation?.(p)}
                            className="min-h-[40px] rounded-lg bg-[#10B981] px-2.5 text-xs font-bold text-[#05120D] hover:bg-[#34D399]"
                          >
                            {lang === 'id' ? 'Tawarkan Kontrak' : 'Offer Contract'}
                          </button>
                          <button
                            onClick={() => {
                              onReleaseTrialist?.(p.id);
                              showMsg(
                                'ok',
                                lang === 'id'
                                  ? `${p.name} dilepas dari masa seleksi.`
                                  : `${p.name} released from trial.`,
                              );
                            }}
                            className="min-h-[40px] rounded-lg border border-slate-700 bg-[#0E172A] px-2.5 text-xs font-semibold text-slate-300 hover:border-rose-500/60 hover:text-rose-300"
                          >
                            {lang === 'id' ? 'Akhiri Seleksi' : 'End Trial'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Free Agent Pool to Invite */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Undang Free Agent untuk Seleksi 14 Hari' : 'Invite Free Agent on 14-Day Trial'}
                </h3>
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    value={trialSearch}
                    onChange={(e) => setTrialSearch(e.target.value)}
                    placeholder={lang === 'id' ? 'Cari nama / posisi...' : 'Search name / pos...'}
                    className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#0A1222] pl-8 pr-3 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
              </div>
              <div className="divide-y divide-slate-800/80">
                {freeAgentCandidates.map((p) => {
                  const lastClub = p.careerHistory?.[p.careerHistory.length - 1]?.clubName;
                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <button
                        onClick={() => onInspectPlayer?.(p)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate font-semibold text-white hover:text-[#38BDF8]">{p.name}</div>
                        <div className="truncate text-[11px] text-slate-400">
                          {p.position} · {p.age}th · {p.nationality}
                          {lastClub ? ` · Eks ${lastClub}` : ''}
                        </div>
                      </button>
                      <button
                        disabled={!isPreSeasonActive || trialists.length >= 3}
                        onClick={() => handleInviteTrial(p.id, p.name)}
                        className="flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-3 text-xs font-bold text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-45"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>{lang === 'id' ? 'Undang Trial' : 'Invite Trial'}</span>
                      </button>
                    </div>
                  );
                })}
                {freeAgentCandidates.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    {lang === 'id' ? 'Tidak ada Free Agent cocok dengan pencarian.' : 'No Free Agents match your search.'}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </SubTabPanel>
    </div>
  );
};
