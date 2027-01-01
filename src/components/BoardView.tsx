import React, { useEffect, useMemo, useState } from 'react';
import { useFocusTarget } from '../hooks/useFocusTarget';
import {
  Briefcase,
  Target,
  ShieldCheck,
  ClipboardList,
  Handshake,
  CheckCircle2,
  AlertTriangle,
  Clock,
  TrendingUp,
  Users,
  Wallet,
  Building2,
  X,
  Compass,
  Trophy,
  Globe2,
  ArrowRightCircle,
  Sparkles,
  Award,
} from 'lucide-react';
import {
  BoardRequestArgument,
  BoardRequestCategory,
  CareerState,
  Language,
} from '../types/game';
import {
  BOARD_ARGUMENTS_META,
  buildDefaultBoardVision,
  computeBoardConfidenceBreakdown,
  computeUserFormSlumpMetrics,
  evaluateBoardCulturePillars,
  getBoardRequestCatalog,
  getBoardRequestCooldownDays,
} from '../engine/clubSystemsEngine';
import { buildManagerHallOfFame } from '../engine/careerManagerEngine';
import { computeTacticalIdentityAlignment } from '../engine/staffEngine';
import { FM_ATMOSPHERE_BANNERS } from '../data/visualAssets';
import { formatCalendarDate, formatIDR, TIER_LABELS } from '../i18n/translations';
import { AnimatePresence } from 'motion/react';
import { ClubBadge } from './ClubBadge';
import {
  AnimatedModalOverlay,
  AnimatedNumber,
  SlidingActivePill,
  SubTabPanel,
} from './FMWidgets';

interface BoardViewProps {
  career: CareerState;
  lang: Language;
  onSubmitBoardRequest: (category: BoardRequestCategory, argument: BoardRequestArgument) => {
    approved: boolean;
    responseId: string;
    responseEn: string;
  };
  onApplyJobVacancy?: (vacancyId: string) => {
    accepted: boolean;
    messageId: string;
    messageEn: string;
  };
  onSwitchClub?: (clubId: string) => void;
  onAcceptProactiveOffer?: (offerId: string) => void;
  onNegotiateProactiveOffer?: (offerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onDeclineProactiveOffer?: (offerId: string) => void;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
}

type BoardSubTab = 'VISION' | 'CONFIDENCE' | 'REVIEWS' | 'REQUESTS' | 'CAREER';

function getGradeColor(grade: string): string {
  if (grade.startsWith('A')) return 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300';
  if (grade.startsWith('B')) return 'border-sky-500/50 bg-sky-950/60 text-sky-300';
  if (grade.startsWith('C')) return 'border-amber-500/50 bg-amber-950/60 text-amber-300';
  return 'border-red-500/50 bg-red-950/60 text-red-300';
}

export const BoardView: React.FC<BoardViewProps> = ({
  career,
  lang,
  onSubmitBoardRequest,
  onApplyJobVacancy,
  onSwitchClub,
  onAcceptProactiveOffer,
  onNegotiateProactiveOffer,
  onDeclineProactiveOffer,
  focusTarget,
  onClearFocusTarget,
}) => {
  const [subTab, setSubTab] = useState<BoardSubTab>(() =>
    focusTarget === 'job-offers-section'
      ? 'CAREER'
      : focusTarget === 'board-confidence-section'
      ? 'CONFIDENCE'
      : 'VISION',
  );
  const [hofFilter, setHofFilter] = useState<'ALL' | 'ACTIVE' | 'RETIRED'>('ALL');
  const [negotiatingCategory, setNegotiatingCategory] = useState<BoardRequestCategory | null>(null);
  const [selectedArg, setSelectedArg] = useState<BoardRequestArgument>('TitlePush');
  const [lastOutcome, setLastOutcome] = useState<{
    approved: boolean;
    text: string;
  } | null>(null);
  const [jobOutcome, setJobOutcome] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (focusTarget === 'job-offers-section') setSubTab('CAREER');
    else if (focusTarget === 'board-confidence-section') setSubTab('CONFIDENCE');
  }, [focusTarget]);

  const { getFocusHighlightClass } = useFocusTarget(focusTarget, onClearFocusTarget);

  const userClub = career.clubs[career.userClubId];
  const vision = useMemo(
    () => career.boardVision ?? buildDefaultBoardVision(userClub),
    [career.boardVision, userClub],
  );
  const breakdown = useMemo(() => computeBoardConfidenceBreakdown(career), [career]);
  const slumpMetrics = useMemo(() => computeUserFormSlumpMetrics(career), [career]);
  const cultureEvals = useMemo(() => evaluateBoardCulturePillars(career), [career]);
  const requestCatalog = useMemo(() => getBoardRequestCatalog(career), [career]);
  const cooldownDays = useMemo(() => getBoardRequestCooldownDays(career), [career]);
  const evalHistory = career.boardEvaluationHistory ?? [];
  const requestHistory = career.boardRequests ?? [];

  const activeRequestOption = requestCatalog.find((r) => r.category === negotiatingCategory) ?? null;

  const handleConfirmRequest = () => {
    if (!negotiatingCategory) return;
    const res = onSubmitBoardRequest(negotiatingCategory, selectedArg);
    setLastOutcome({
      approved: res.approved,
      text: lang === 'id' ? res.responseId : res.responseEn,
    });
    setNegotiatingCategory(null);
  };

  const subTabs: Array<{
    id: BoardSubTab;
    labelId: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'VISION', labelId: 'Visi Klub', labelEn: 'Club Vision', icon: Target },
    { id: 'CONFIDENCE', labelId: 'Kepercayaan Direksi', labelEn: 'Board Confidence', icon: ShieldCheck },
    { id: 'REVIEWS', labelId: 'Evaluasi Bulanan', labelEn: 'Monthly Reviews', icon: ClipboardList },
    { id: 'REQUESTS', labelId: 'Permintaan ke Board', labelEn: 'Board Requests', icon: Handshake },
    { id: 'CAREER', labelId: 'Karier & Lowongan', labelEn: 'Career & Jobs', icon: Briefcase },
  ];

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Editorial Boardroom Banner */}
      <div className="relative shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-[#0A1222]">
        <img
          src={FM_ATMOSPHERE_BANNERS.transferBoardroom}
          alt="Club Boardroom"
          referrerPolicy="no-referrer"
          className="h-16 w-full object-cover object-center opacity-40 sm:h-20"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070D1A] via-[#070D1A]/88 to-[#070D1A]/45" />
        <div className="absolute inset-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <ClubBadge
              shortName={userClub.shortName}
              primaryColor={userClub.primaryColor}
              secondaryColor={userClub.secondaryColor}
              size={34}
            />
            <div className="min-w-0">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                {lang === 'id' ? 'Ruang Direksi & Tata Kelola Klub' : 'Club Boardroom & Governance'}
              </div>
              <h1 className="truncate font-display text-sm font-bold text-white sm:text-base">
                {userClub.name} · {TIER_LABELS[userClub.tier].short}
              </h1>
              <div className="truncate text-[10.5px] text-slate-400">
                {lang === 'id' ? 'Kontrak Manajer:' : 'Manager Contract:'}{' '}
                <span className="font-mono font-semibold text-slate-200">
                  {userClub.managerContractYears ?? 2} {lang === 'id' ? 'tahun' : 'yrs'}
                </span>{' '}
                · {lang === 'id' ? 'Keamanan:' : 'Security:'}{' '}
                <span className="font-semibold text-[#10B981]">
                  {lang === 'id' ? breakdown.jobSecurityId : breakdown.jobSecurityEn}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden text-right sm:block">
              <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                {lang === 'id' ? 'Kepercayaan Direksi' : 'Board Confidence'}
              </div>
              <div className="font-mono text-base font-bold text-white tabular-nums">
                <AnimatedNumber value={breakdown.overall} formatter={(v) => `${Math.round(v)}%`} />
              </div>
            </div>
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-lg border font-mono text-lg font-extrabold ${getGradeColor(
                breakdown.grade,
              )}`}
            >
              {breakdown.grade}
            </div>
          </div>
        </div>
      </div>

      {/* Board Pressure Slump Alert (5+ Winless Run or Back-to-Back Heavy Defeats) */}
      {slumpMetrics.isSlumpCrisis && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-500/50 bg-rose-950/45 px-3.5 py-2.5 text-xs text-rose-100">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <div className="min-w-0">
              <div className="font-display font-bold text-rose-200">
                {lang === 'id'
                  ? 'Tekanan Direksi Meningkat — Krisis Performa Terdeteksi'
                  : 'Heightened Board Pressure — Form Crisis Detected'}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-rose-200/85">
                {slumpMetrics.consecutiveHeavyDefeats >= 2 && slumpMetrics.winlessStreak >= 5
                  ? lang === 'id'
                    ? `${slumpMetrics.winlessStreak} laga beruntun tanpa kemenangan & ${slumpMetrics.consecutiveHeavyDefeats} kekalahan telak (selisih ≥3 gol) memicu penurunan tajam kepercayaan direksi.`
                    : `${slumpMetrics.winlessStreak} straight winless matches & ${slumpMetrics.consecutiveHeavyDefeats} consecutive heavy defeats (3+ goal margin) are sharply eroding board confidence.`
                  : slumpMetrics.consecutiveHeavyDefeats >= 2
                  ? lang === 'id'
                    ? `${slumpMetrics.consecutiveHeavyDefeats} kekalahan telak beruntun (selisih ≥3 gol) memicu tekanan keras dari manajemen.`
                    : `${slumpMetrics.consecutiveHeavyDefeats} consecutive heavy defeats (3+ goal margin) triggered immediate board scrutiny.`
                  : lang === 'id'
                  ? `Tren ${slumpMetrics.winlessStreak} laga tanpa kemenangan membuat jajaran direksi menuntut kebangkitan segera.`
                  : `A ${slumpMetrics.winlessStreak}-match winless streak has placed your position under sharper board review.`}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-md border border-rose-400/45 bg-rose-500/20 px-2.5 py-1 font-mono text-[11px] font-bold text-rose-200 tabular-nums">
            {slumpMetrics.extraConfidencePenalty}% {lang === 'id' ? 'Kepercayaan' : 'Confidence'}
          </span>
        </div>
      )}

      {/* Sub-tab Strip */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar">
        {subTabs.map(({ id, labelId, labelEn, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`relative flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:min-h-0 sm:px-2.5 ${
                active
                  ? 'border-[#10B981]/50 text-[#10B981]'
                  : 'border-slate-800 bg-[#0E172A] text-slate-400 hover:border-slate-700 hover:text-slate-100'
              }`}
            >
              {active && (
                <SlidingActivePill
                  layoutId="board-subtab-pill"
                  className="absolute inset-0 rounded-lg bg-[#152238]"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{lang === 'id' ? labelId : labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <SubTabPanel panelKey={subTab} className="space-y-4">
        {/* TAB 1: CLUB VISION */}
        {subTab === 'VISION' && (
          <div className="space-y-2.5 sm:space-y-3">
            {/* 3-Year Roadmap */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
              <div className="rounded-xl border border-[#10B981]/40 bg-[#0E172A] p-3 sm:p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#10B981]">
                    {lang === 'id' ? `Musim ${career.season} (Saat Ini)` : `Season ${career.season} (Current)`}
                  </span>
                  <span className="font-mono text-xs font-bold text-white tabular-nums">
                    #{breakdown.leaguePosition} / {lang === 'id' ? 'Target' : 'Goal'} ≤#{userClub.targetPosition}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-sm font-bold text-white">
                  {lang === 'id' ? vision.seasonObjectiveId : vision.seasonObjectiveEn}
                </h3>
                <p className="mt-1.5 text-xs text-slate-400">
                  {breakdown.leaguePosition <= userClub.targetPosition
                    ? lang === 'id'
                      ? 'Posisi klasemen saat ini memenuhi ekspektasi utama jajaran direksi.'
                      : 'Current league standing meets the board’s primary seasonal target.'
                    : lang === 'id'
                    ? 'Tim perlu merangkak naik untuk kembali masuk zona target direksi.'
                    : 'Your side needs to climb the table to get back inside the board target zone.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  {lang === 'id' ? `Musim ${career.season + 1} (Rencana 2 Tahun)` : `Season ${career.season + 1} (Year 2 Plan)`}
                </div>
                <h3 className="mt-2 font-display text-sm font-bold text-white">
                  {lang === 'id' ? vision.year2PlanId : vision.year2PlanEn}
                </h3>
                <p className="mt-1.5 text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Fokus konsolidasi skuad utama dan peningkatan nilai aset klub.'
                    : 'Focus on first-team consolidation and growing club asset value.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-400">
                  {lang === 'id' ? `Musim ${career.season + 2} (Visi 3 Tahun)` : `Season ${career.season + 2} (Year 3 Vision)`}
                </div>
                <h3 className="mt-2 font-display text-sm font-bold text-white">
                  {lang === 'id' ? vision.year3PlanId : vision.year3PlanEn}
                </h3>
                <p className="mt-1.5 text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Target strategis jangka panjang yang mendefinisikan era kepelatihan Anda.'
                    : 'Long-term strategic horizon defining your managerial legacy.'}
                </p>
              </div>
            </div>

            {/* Club Culture Pillars */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? 'Pilar Budaya Klub (Club Culture)' : 'Club Culture Pillars'}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Prinsip kerja yang terus dipantau direksi sepanjang musim berjalan.'
                      : 'Core club principles evaluated continuously throughout the season.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {cultureEvals.map((item) => {
                  const statusCfg =
                    item.status === 'ACHIEVED'
                      ? {
                          label: lang === 'id' ? 'Tercapai' : 'Achieved',
                          cls: 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300',
                          bar: 'bg-emerald-400',
                          Icon: CheckCircle2,
                        }
                      : item.status === 'ON_TRACK'
                      ? {
                          label: lang === 'id' ? 'Sesuai Jalur' : 'On Track',
                          cls: 'border-sky-500/40 bg-sky-950/50 text-sky-300',
                          bar: 'bg-sky-400',
                          Icon: TrendingUp,
                        }
                      : {
                          label: lang === 'id' ? 'Perlu Perhatian' : 'At Risk',
                          cls: 'border-amber-500/40 bg-amber-950/50 text-amber-300',
                          bar: 'bg-amber-400',
                          Icon: AlertTriangle,
                        };
                  return (
                    <div
                      key={item.pillar.id}
                      className="rounded-lg border border-slate-800 bg-[#0A1222] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-white">
                          {lang === 'id' ? item.pillar.titleId : item.pillar.titleEn}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${statusCfg.cls}`}
                        >
                          <statusCfg.Icon className="h-3 w-3" />
                          {statusCfg.label}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {lang === 'id' ? item.pillar.descId : item.pillar.descEn}
                      </p>
                      <div className="mt-2.5 flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full ${statusCfg.bar}`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] font-bold text-slate-200 tabular-nums">
                          {item.progress}%
                        </span>
                      </div>
                      <div className="mt-1.5 text-[11px] text-slate-300">
                        {lang === 'id' ? item.detailId : item.detailEn}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BOARD CONFIDENCE */}
        {subTab === 'CONFIDENCE' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:gap-3">
              {/* Overall Confidence & Security Card */}
              <div
                id="board-confidence-section"
                className={`rounded-xl border border-slate-800 bg-[#0E172A] p-4 ${getFocusHighlightClass(
                  'board-confidence-section',
                )}`}
              >
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'id' ? 'Status Keamanan Jabatan' : 'Job Security Standing'}
                </div>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-mono text-3xl font-extrabold text-white tabular-nums">
                    {breakdown.overall}%
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${getGradeColor(
                      breakdown.grade,
                    )}`}
                  >
                    Grade {breakdown.grade}
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-bold text-[#10B981]">
                  {lang === 'id' ? breakdown.jobSecurityId : breakdown.jobSecurityEn}
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 via-[#38BDF8] to-[#10B981]"
                    style={{ width: `${breakdown.overall}%` }}
                  />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5 text-xs">
                  <span className="text-slate-400">
                    {lang === 'id' ? 'Dukungan Suporter' : 'Supporter Confidence'}
                  </span>
                  <span className="font-mono font-bold text-[#38BDF8] tabular-nums">
                    {breakdown.fanConfidence}%
                  </span>
                </div>
              </div>

              {/* 4 Weighted Pillars */}
              <div className="grid grid-cols-1 gap-2.5 sm:col-span-2 sm:grid-cols-2 lg:gap-3">
                {(
                  [
                    {
                      icon: Briefcase,
                      titleId: 'Performa Kompetisi',
                      titleEn: 'Competition Results',
                      score: breakdown.pillars.competition,
                      noteId: `Posisi #${breakdown.leaguePosition} (target ≤#${userClub.targetPosition})`,
                      noteEn: `Currently #${breakdown.leaguePosition} (target ≤#${userClub.targetPosition})`,
                    },
                    {
                      icon: Wallet,
                      titleId: 'Keuangan & Gaji',
                      titleEn: 'Finances & Wage Control',
                      score: breakdown.pillars.finances,
                      noteId: `Kas klub ${formatIDR(userClub.finances.balance, lang)}`,
                      noteEn: `Club balance ${formatIDR(userClub.finances.balance, lang)}`,
                    },
                    (() => {
                      const identity = computeTacticalIdentityAlignment(
                        userClub,
                        career.players,
                        career.managerProfile?.startingPhilosophyId,
                      );
                      return {
                        icon: Compass,
                        titleId: 'Taktik & Visi Bermain',
                        titleEn: 'Tactics & Club Vision',
                        score: breakdown.pillars.tacticsVision,
                        noteId: `Selaras Identitas ${identity.alignmentPct}% (${identity.philosophyNameId}) · Familiaritas ${userClub.tactics.familiarity}%`,
                        noteEn: `Identity Alignment ${identity.alignmentPct}% (${identity.philosophyNameEn}) · Familiarity ${userClub.tactics.familiarity}%`,
                      };
                    })(),
                    {
                      icon: Users,
                      titleId: 'Harmoni Ruang Ganti',
                      titleEn: 'Dressing Room Harmony',
                      score: breakdown.pillars.dressingRoom,
                      noteId: `Dukungan skuad ${career.clubDynamics?.managerSupport ?? 72}%`,
                      noteEn: `Squad backing ${career.clubDynamics?.managerSupport ?? 72}%`,
                    },
                  ] as const
                ).map(({ icon: Icon, titleId, titleEn, score, noteId, noteEn }) => (
                  <div
                    key={titleEn}
                    className="rounded-xl border border-slate-800 bg-[#0E172A] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-xs font-bold text-white">
                        <Icon className="h-4 w-4 text-[#38BDF8]" />
                        {lang === 'id' ? titleId : titleEn}
                      </span>
                      <span className="font-mono text-sm font-bold text-white tabular-nums">
                        {score}%
                      </span>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full ${
                          score >= 75
                            ? 'bg-emerald-400'
                            : score >= 55
                            ? 'bg-sky-400'
                            : 'bg-amber-400'
                        }`}
                        style={{ width: `${score}%` }}
                      />
                    </div>
                    <div className="mt-2 text-[11px] text-slate-400">
                      {lang === 'id' ? noteId : noteEn}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MONTHLY PERFORMANCE REVIEWS */}
        {subTab === 'REVIEWS' && (
          <div className="space-y-3">
            {evalHistory.map((ev, idx) => (
              <div
                key={ev.id}
                className={`rounded-xl border p-4 ${
                  idx === 0
                    ? 'border-[#38BDF8]/40 bg-[#0E172A]'
                    : 'border-slate-800 bg-[#0A1222]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        {lang === 'id' ? `Evaluasi ${ev.monthLabelId}` : `${ev.monthLabelEn} Review`}
                      </span>
                      {idx === 0 && (
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                          · {lang === 'id' ? 'Terbaru' : 'Latest'}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatCalendarDate(ev.date, lang, false)} · {lang === 'id' ? 'Posisi' : 'Pos'} #
                      {ev.leaguePosition} · {ev.played} {lang === 'id' ? 'Laga' : 'MP'} ({ev.won}W-
                      {ev.drawn}D-{ev.lost}L)
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-slate-300 tabular-nums">
                      {ev.confidence}%
                    </span>
                    <span
                      className={`rounded-lg border px-2.5 py-1 font-mono text-sm font-extrabold ${getGradeColor(
                        ev.grade,
                      )}`}
                    >
                      {ev.grade}
                    </span>
                  </div>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                  {lang === 'id' ? ev.summaryId : ev.summaryEn}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: BOARD REQUESTS */}
        {subTab === 'REQUESTS' && (
          <div className="space-y-3">
            {/* Cooldown & Last Decision Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-4 py-3">
              <div className="flex items-center gap-2 text-xs">
                <Clock className="h-4 w-4 text-[#38BDF8]" />
                {cooldownDays > 0 ? (
                  <span className="text-amber-300">
                    {lang === 'id'
                      ? `Direksi sedang memproses rapat sebelumnya. Pengajuan berikutnya tersedia dalam ${cooldownDays} hari.`
                      : `The board recently convened. Next board request unlocks in ${cooldownDays} days.`}
                  </span>
                ) : (
                  <span className="text-emerald-300">
                    {lang === 'id'
                      ? 'Ruang rapat Direksi terbuka — Anda dapat mengajukan 1 permintaan strategis sekarang.'
                      : 'The boardroom is open — you can submit a strategic request now.'}
                  </span>
                )}
              </div>
              <div className="font-mono text-xs text-slate-300 tabular-nums">
                {lang === 'id' ? 'Kas Klub:' : 'Balance:'}{' '}
                <strong className="text-white">{formatIDR(userClub.finances.balance, lang)}</strong>
              </div>
            </div>

            {lastOutcome && (
              <div
                className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
                  lastOutcome.approved
                    ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                    : 'border-amber-500/40 bg-amber-950/50 text-amber-200'
                }`}
              >
                <span>{lastOutcome.text}</span>
                <button
                  onClick={() => setLastOutcome(null)}
                  className="ml-3 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Request Cards */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {requestCatalog.map((req) => {
                const disabled = !req.eligible || cooldownDays > 0;
                return (
                  <div
                    key={req.category}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            {req.group}
                          </div>
                          <h3 className="font-display text-sm font-bold text-white">
                            {lang === 'id' ? req.titleId : req.titleEn}
                          </h3>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#38BDF8] tabular-nums whitespace-nowrap">
                          {req.estimatedCost > 0
                            ? formatIDR(req.estimatedCost, lang)
                            : lang === 'id'
                            ? 'Tanpa Biaya'
                            : 'No Cost'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-400">
                        {lang === 'id' ? req.descId : req.descEn}
                      </p>
                      <div className="mt-2.5 text-xs font-semibold text-[#10B981]">
                        {lang === 'id' ? req.effectLabelId : req.effectLabelEn}
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                      {!req.eligible ? (
                        <span className="text-[11px] text-amber-400">
                          {lang === 'id' ? req.ineligibleReasonId : req.ineligibleReasonEn}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {lang === 'id' ? 'Perlu argumen persuasi' : 'Requires persuasion pitch'}
                        </span>
                      )}
                      <button
                        onClick={() => {
                          setNegotiatingCategory(req.category);
                          setSelectedArg(
                            req.group === 'FACILITIES'
                              ? 'LongTermInvestment'
                              : req.category === 'MedicalFacility'
                              ? 'SquadProtection'
                              : 'TitlePush',
                          );
                        }}
                        disabled={disabled}
                        className="rounded-lg bg-[#152238] px-3 py-1.5 text-xs font-semibold text-[#10B981] transition-colors hover:bg-[#10B981] hover:text-[#052016] disabled:opacity-40 whitespace-nowrap"
                      >
                        {lang === 'id' ? 'Ajukan ke Direksi' : 'Pitch to Board'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Request History */}
            {requestHistory.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                <h3 className="mb-2.5 font-display text-xs font-bold uppercase tracking-wider text-slate-400">
                  {lang === 'id' ? 'Riwayat Keputusan Direksi' : 'Board Request History'}
                </h3>
                <div className="space-y-2">
                  {requestHistory.slice(0, 6).map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0E172A] px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-white">{item.category}</span>
                        <span className="ml-2 font-mono text-[10.5px] text-slate-500">
                          {formatCalendarDate(item.date, lang, false)}
                        </span>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {lang === 'id' ? item.responseId : item.responseEn}
                        </div>
                      </div>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${
                          item.status === 'Approved'
                            ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                            : 'border-red-500/40 bg-red-950/50 text-red-300'
                        }`}
                      >
                        {item.status === 'Approved'
                          ? lang === 'id'
                            ? 'Disetujui'
                            : 'Approved'
                          : lang === 'id'
                          ? 'Ditolak'
                          : 'Rejected'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: MANAGER CAREER, TROPHY CABINET & CROSS-CLUB JOB CENTRE */}
        {subTab === 'CAREER' && (() => {
          const mc = career.managerCareer;
          const winRate =
            mc && mc.totalMatches > 0 ? Math.round((mc.totalWins / mc.totalMatches) * 100) : 0;
          return (
            <div className="space-y-4">
              {/* Career KPI Row */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {lang === 'id' ? 'Reputasi Pelatih' : 'Manager Reputation'}
                  </div>
                  <div className="mt-1 flex items-baseline gap-1 font-mono text-2xl font-bold text-[#10B981] tabular-nums">
                    {mc?.reputation ?? 60}
                    <span className="text-xs text-slate-500">/100</span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {lang === 'id' ? 'Rekor Karier' : 'Career Record'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
                    {mc?.totalWins ?? 0}M · {mc?.totalDraws ?? 0}S · {mc?.totalLosses ?? 0}K
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {lang === 'id' ? `Rasio Menang ${winRate}%` : `Win Rate ${winRate}%`}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {lang === 'id' ? 'Total Trofi' : 'Trophies Won'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                    <Trophy className="h-5 w-5" />
                    {mc?.trophies.length ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {lang === 'id' ? 'Gol Karier (GF/GA)' : 'Career Goals'}
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#38BDF8] tabular-nums">
                    {mc?.goalsFor ?? 0} / {mc?.goalsAgainst ?? 0}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 lg:gap-4">
                {/* Trophy Cabinet + Stint History */}
                <div className="space-y-3 sm:col-span-5 lg:space-y-4">
                  <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                    <h3 className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                      <Trophy className="h-4 w-4" />
                      {lang === 'id' ? 'Lemari Trofi Karier' : 'Career Trophy Cabinet'}
                    </h3>
                    {mc && mc.trophies.length > 0 ? (
                      <div className="mt-3 space-y-2">
                        {mc.trophies.map((tr) => (
                          <div
                            key={tr.id}
                            className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs"
                          >
                            <div>
                              <div className="font-bold text-amber-200">
                                {lang === 'id' ? tr.titleId : tr.titleEn}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {tr.clubName} · S{tr.season}
                              </div>
                            </div>
                            <span className="font-mono text-[10px] text-amber-300">{tr.date}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-500">
                        {lang === 'id'
                          ? 'Belum ada trofi. Menangkan Liga, Piala Domestik, atau Kompetisi Kontinental untuk mengisi lemari trofi!'
                          : 'No silverware yet. Win a League title, Domestic Cup, or Continental trophy to fill your cabinet!'}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                    <h3 className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                      <Briefcase className="h-4 w-4" />
                      {lang === 'id' ? 'Riwayat Klub Melatih' : 'Club Management History'}
                    </h3>
                    <div className="mt-3 space-y-2">
                      {(mc?.stints ?? []).map((st, idx) => (
                        <div
                          key={`${st.clubId}_${idx}`}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-white">{st.clubName}</div>
                            <div className="text-[10px] text-slate-400">
                              {st.leagueLabel} · {st.startDate} → {st.endDate ?? (lang === 'id' ? 'Sekarang' : 'Present')}
                            </div>
                          </div>
                          <div className="text-right font-mono text-[11px] text-slate-300 tabular-nums">
                            {st.wins}W-{st.draws}D-{st.losses}L
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Manager Hall of Fame Leaderboard 3.0 */}
                  {(() => {
                    const allHof = buildManagerHallOfFame(career);
                    const filteredHof = allHof.filter((e) => {
                      if (hofFilter === 'ACTIVE') return e.status === 'ACTIVE' || e.status === 'USER' || e.status === 'FREE_AGENT';
                      if (hofFilter === 'RETIRED') return e.status === 'RETIRED';
                      return true;
                    });
                    const topEntries = filteredHof.slice(0, 15);
                    const userEntry = allHof.find((e) => e.isUser);
                    const showPinnedUser =
                      hofFilter !== 'RETIRED' &&
                      userEntry &&
                      !topEntries.some((e) => e.isUser);

                    return (
                      <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                            <Award className="h-4 w-4" />
                            {lang === 'id' ? 'Hall of Fame Pelatih Dunia' : 'Global Manager Hall of Fame'}
                          </h3>
                          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070D1A] p-0.5 text-[10px]">
                            {(['ALL', 'ACTIVE', 'RETIRED'] as const).map((tab) => (
                              <button
                                key={tab}
                                type="button"
                                onClick={() => setHofFilter(tab)}
                                className={`rounded px-2 py-0.5 font-semibold transition-colors ${
                                  hofFilter === tab
                                    ? 'bg-amber-400/20 text-amber-300'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {tab === 'ALL'
                                  ? lang === 'id'
                                    ? 'Semua'
                                    : 'All'
                                  : tab === 'ACTIVE'
                                  ? lang === 'id'
                                    ? 'Aktif'
                                    : 'Active'
                                  : lang === 'id'
                                  ? 'Pensiun'
                                  : 'Retired'}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-3 divide-y divide-slate-800/70 text-xs">
                          {topEntries.length === 0 ? (
                            <div className="py-4 text-center text-[11px] text-slate-400">
                              {lang === 'id'
                                ? 'Belum ada pelatih yang pensiun ke Hall of Fame.'
                                : 'No retired managers in the Hall of Fame yet.'}
                            </div>
                          ) : (
                            topEntries.map((entry) => (
                              <div
                                key={`${entry.id}_${entry.rank}`}
                                className={`flex items-center justify-between gap-2 py-2 ${
                                  entry.isUser ? 'bg-[#10B981]/10 -mx-2 rounded px-2 font-bold text-white' : 'text-slate-300'
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className={`w-6 shrink-0 font-mono text-[11px] tabular-nums ${
                                      entry.rank <= 3 ? 'font-bold text-amber-300' : 'text-slate-500'
                                    }`}
                                  >
                                    #{entry.rank}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 truncate">
                                      <span className="truncate">
                                        {entry.name} {entry.isUser ? (lang === 'id' ? '(Anda)' : '(You)') : ''}
                                      </span>
                                      {entry.status === 'RETIRED' && (
                                        <span className="shrink-0 rounded bg-slate-700/70 px-1 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
                                          {lang === 'id' ? 'Pensiun' : 'Ret'}
                                        </span>
                                      )}
                                      {entry.isRegenFromPlayer && (
                                        <span className="shrink-0 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-semibold text-amber-300">
                                          Ex-Pro
                                        </span>
                                      )}
                                    </div>
                                    <div className="truncate text-[10px] text-slate-400">
                                      {entry.clubLabel}
                                      {entry.tacticalStyle ? ` · ${entry.tacticalStyle}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center justify-end gap-2 font-mono text-[11px] tabular-nums">
                                  <span className="inline-flex items-center gap-1 text-amber-300">
                                    <Trophy className="h-3 w-3 shrink-0" />
                                    {entry.trophies}
                                  </span>
                                  <span className="text-[#10B981]">{entry.points} pts</span>
                                </div>
                              </div>
                            ))
                          )}

                          {showPinnedUser && userEntry && (
                            <div className="mt-1 flex items-center justify-between gap-2 -mx-2 rounded border-t border-[#10B981]/30 bg-[#10B981]/10 px-2 py-2 font-bold text-white">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="w-6 shrink-0 font-mono text-[11px] text-[#10B981] tabular-nums">
                                  #{userEntry.rank}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate">
                                    {userEntry.name} {lang === 'id' ? '(Anda)' : '(You)'}
                                  </div>
                                  <div className="truncate text-[10px] text-slate-300">
                                    {userEntry.clubLabel}
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center justify-end gap-2 font-mono text-[11px] tabular-nums">
                                <span className="inline-flex items-center gap-1 text-amber-300">
                                  <Trophy className="h-3 w-3 shrink-0" />
                                  {userEntry.trophies}
                                </span>
                                <span className="text-[#10B981]">{userEntry.points} pts</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Right 7 cols: Proactive Headhunting Offers + Job Centre */}
                <div className="space-y-3 sm:col-span-7 lg:space-y-4">
                  {/* Proactive Headhunting Club Approaches 3.0 */}
                  {(() => {
                    const pendingApproaches = (mc?.proactiveJobOffers ?? []).filter((o) => o.status === 'PENDING');
                    if (pendingApproaches.length === 0) return null;
                    return (
                      <div
                        id="job-offers-section"
                        className={`rounded-xl border border-amber-500/45 bg-[#16120A] p-4 ${getFocusHighlightClass(
                          'job-offers-section',
                        )}`}
                      >
                        <div className="flex items-center justify-between border-b border-amber-500/25 pb-2.5">
                          <div>
                            <h3 className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                              <Sparkles className="h-4 w-4" />
                              {lang === 'id' ? 'Tawaran Headhunting Langsung dari Klub Lain' : 'Direct Headhunting Club Approaches'}
                            </h3>
                            <p className="mt-0.5 text-[11px] text-amber-100/75">
                              {lang === 'id'
                                ? 'Reputasi Anda menarik minat direksi klub lain. Terima, negosiasikan dana transfer +15%, atau tolak demi loyalitas.'
                                : 'Your managerial reputation attracted direct approaches. Accept, negotiate +15% transfer budget, or decline for loyalty.'}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 space-y-2.5">
                          {pendingApproaches.map((po) => {
                            const club = career.clubs[po.clubId];
                            return (
                              <div key={po.id} className="rounded-xl border border-slate-800 bg-[#0A1222] p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5">
                                    {club && <ClubBadge shortName={club.shortName} primaryColor={club.primaryColor} secondaryColor={club.secondaryColor} size={32} />}
                                    <div>
                                      <div className="font-display text-sm font-bold text-white">
                                        {po.clubName} <span className="font-mono text-[10.5px] font-semibold text-[#38BDF8]">· {po.leagueLabel}</span>
                                      </div>
                                      <div className="text-[11px] text-slate-300">
                                        {lang === 'id' ? po.reasonId : po.reasonEn}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="text-right font-mono text-[11px] tabular-nums">
                                    <div className="font-bold text-[#10B981]">{formatIDR(po.transferBudget, lang)}</div>
                                    <div className="text-[10px] text-slate-400">
                                      {lang === 'id' ? 'Berlaku s/d' : 'Expires'} {po.expiresDate}
                                    </div>
                                  </div>
                                </div>
                                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                  {onAcceptProactiveOffer && (
                                    <button
                                      type="button"
                                      onClick={() => onAcceptProactiveOffer(po.id)}
                                      className="flex items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#05110B] hover:bg-[#34D399] whitespace-nowrap"
                                    >
                                      <ArrowRightCircle className="h-3.5 w-3.5" />
                                      {lang === 'id' ? 'Terima & Pindah' : 'Accept & Join'}
                                    </button>
                                  )}
                                  {onNegotiateProactiveOffer && !po.negotiatedBudgetBoosted && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const res = onNegotiateProactiveOffer(po.id);
                                        setJobOutcome({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                                      }}
                                      className="rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/22 whitespace-nowrap"
                                    >
                                      {lang === 'id' ? 'Negosiasi Dana +15%' : 'Negotiate +15% Budget'}
                                    </button>
                                  )}
                                  {onDeclineProactiveOffer && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeclineProactiveOffer(po.id);
                                        setJobOutcome({
                                          ok: true,
                                          text: lang === 'id'
                                            ? `Anda menolak pendekatan ${po.clubName}. Loyalitas dan kepercayaan direksi saat ini meningkat!`
                                            : `You declined ${po.clubName}. Current board confidence & dressing room loyalty increased!`,
                                        });
                                      }}
                                      className="rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white whitespace-nowrap"
                                    >
                                      {lang === 'id' ? 'Tolak (Loyalitas +3)' : 'Decline (Loyalty +3)'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <div
                    id={
                      (mc?.proactiveJobOffers ?? []).some((o) => o.status === 'PENDING')
                        ? undefined
                        : 'job-offers-section'
                    }
                    className={`rounded-xl border border-slate-800 bg-[#0E172A] p-4 ${
                      (mc?.proactiveJobOffers ?? []).some((o) => o.status === 'PENDING')
                        ? ''
                        : getFocusHighlightClass('job-offers-section')
                    }`}
                  >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div>
                      <h3 className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-[#10B981]">
                        <Globe2 className="h-4 w-4" />
                        {lang === 'id' ? 'Job Centre · Lowongan Pelatih Indonesia & Asia' : 'Job Centre · Indonesian & Asian Vacancies'}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {lang === 'id'
                          ? 'Lamar klub baru di Liga Indonesia atau 8 Liga Top Asia dan bangun karier lintas klub.'
                          : 'Apply to open managerial roles across Indonesia and Asia to build a journeyman career.'}
                      </p>
                    </div>
                  </div>

                  {jobOutcome && (
                    <div
                      className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                        jobOutcome.ok
                          ? 'border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]'
                          : 'border-amber-500/40 bg-amber-500/12 text-amber-200'
                      }`}
                    >
                      {jobOutcome.text}
                    </div>
                  )}

                  <div className="mt-3 space-y-2.5">
                    {(mc?.jobVacancies ?? []).map((vac) => {
                      const club = career.clubs[vac.clubId];
                      const repReady = (mc?.reputation ?? 60) >= vac.requiredReputation - 5;
                      return (
                        <div
                          key={vac.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#070D1A] p-3 sm:flex-row sm:items-center"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {club && (
                              <ClubBadge
                                shortName={club.shortName}
                                primaryColor={club.primaryColor}
                                secondaryColor={club.secondaryColor}
                                size={36}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-display text-sm font-bold text-white">
                                  {vac.clubName}
                                </span>
                                <span className="rounded bg-[#152238] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#38BDF8]">
                                  {vac.leagueLabel}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-400">
                                {lang === 'id' ? vac.expectationId : vac.expectationEn}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[10px] text-slate-400 tabular-nums">
                                <span>
                                  {lang === 'id' ? 'Min Rep:' : 'Req Rep:'}{' '}
                                  <strong className={repReady ? 'text-[#10B981]' : 'text-amber-400'}>
                                    {vac.requiredReputation}
                                  </strong>
                                </span>
                                <span>
                                  {lang === 'id' ? 'Dana:' : 'Budget:'} {formatIDR(vac.transferBudget, lang)}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {vac.offerPending && onSwitchClub ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onSwitchClub(vac.clubId);
                                  setJobOutcome(null);
                                }}
                                className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-2 text-xs font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                              >
                                <ArrowRightCircle className="h-3.5 w-3.5" />
                                {lang === 'id' ? 'Terima & Pindah Klub' : 'Accept & Join Club'}
                              </button>
                            ) : onApplyJobVacancy ? (
                              <button
                                type="button"
                                disabled={vac.applied}
                                onClick={() => {
                                  const res = onApplyJobVacancy(vac.id);
                                  setJobOutcome({
                                    ok: res.accepted,
                                    text: lang === 'id' ? res.messageId : res.messageEn,
                                  });
                                }}
                                className="rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-3 py-2 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-45 whitespace-nowrap"
                              >
                                {vac.applied
                                  ? lang === 'id'
                                    ? 'Sudah Melamar'
                                    : 'Applied'
                                  : lang === 'id'
                                  ? 'Lamar Posisi'
                                  : 'Apply for Job'}
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </SubTabPanel>

      {/* Board Negotiation Dialog Modal */}
      <AnimatePresence>
        {activeRequestOption && (
          <AnimatedModalOverlay onClose={() => setNegotiatingCategory(null)}>
            <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0A1222] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  <Building2 className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Dialog Negosiasi Direksi' : 'Boardroom Persuasion Dialog'}
                </div>
                <h2 className="mt-0.5 font-display text-base font-bold text-white">
                  {lang === 'id' ? activeRequestOption.titleId : activeRequestOption.titleEn}
                </h2>
              </div>
              <button
                onClick={() => setNegotiatingCategory(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3.5 space-y-2">
              <div className="text-xs font-medium text-slate-300">
                {lang === 'id'
                  ? 'Pilih argumen utama Anda untuk meyakinkan jajaran direksi:'
                  : 'Choose your main argument to persuade the board of directors:'}
              </div>

              {BOARD_ARGUMENTS_META.map((arg) => {
                const active = selectedArg === arg.id;
                const isBestFit = arg.synergyCategories.includes(activeRequestOption.category);
                return (
                  <button
                    key={arg.id}
                    onClick={() => setSelectedArg(arg.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#10B981] bg-[#152238]'
                        : 'border-slate-800 bg-[#0E172A] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {lang === 'id' ? arg.labelId : arg.labelEn}
                      </span>
                      {isBestFit && (
                        <span className="text-[10px] font-semibold text-[#10B981] whitespace-nowrap">
                          {lang === 'id' ? 'Argumen Kuat' : 'Strong Fit'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      “{lang === 'id' ? arg.pitchId : arg.pitchEn}”
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-800 pt-3.5">
              <button
                onClick={() => setNegotiatingCategory(null)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white whitespace-nowrap"
              >
                {lang === 'id' ? 'Batal' : 'Cancel'}
              </button>
              <button
                onClick={handleConfirmRequest}
                className="rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#052016] hover:bg-[#34D399] whitespace-nowrap"
              >
                {lang === 'id' ? 'Sampaikan ke Direksi' : 'Submit Pitch'}
              </button>
            </div>
          </div>
          </AnimatedModalOverlay>
        )}
      </AnimatePresence>
    </div>
  );
};
