import React, { useEffect, useMemo, useState } from 'react';
import { useFocusTarget } from '../hooks/useFocusTarget';
import {
  Activity,
  HeartPulse,
  ShieldAlert,
  Stethoscope,
  Syringe,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  Users,
  ArrowUpRight,
  BedDouble,
  Building2,
} from 'lucide-react';
import {
  ActiveNavTab,
  AutoSubConfig,
  CareerState,
  Language,
  Player,
  TeamTrainingSchedule,
} from '../types/game';
import { computeClubStaffBonuses } from '../engine/staffEngine';
import {
  classifyInjuryTierFromDays,
  computeMedicalRehabAccelerationPct,
  computePlayerInjuryRisk,
  getDaysSinceClubLastMatch,
  getSpecialistTreatmentCost,
  InjuryRiskTier,
} from '../engine/clubSystemsEngine';
import { addDaysISO } from '../engine/fmEngine';
import { formatCalendarDate, formatIDR } from '../i18n/translations';
import { AnimatedNumber, SlidingActivePill, SubTabPanel } from './FMWidgets';

interface MedicalCenterViewProps {
  career: CareerState;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onNavigate: (tab: ActiveNavTab) => void;
  onRestPlayer: (playerId: string, days: number) => void;
  onSetPlayerIntensity: (playerId: string, intensity: 'Rest' | 'Half' | 'Normal' | 'Double') => void;
  onApplyTreatment: (playerId: string, mode: 'Standard' | 'Specialist' | 'Injection') => void;
  onUpdateTeamTraining: (schedule: TeamTrainingSchedule) => void;
  onUpdateAutoSub: (config: AutoSubConfig) => void;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
}

type MedicalSubTab = 'RISK' | 'TREATMENT' | 'WORKLOAD' | 'PHYSIO';

function getRiskVisual(tier: InjuryRiskTier, lang: Language) {
  switch (tier) {
    case 'CRITICAL':
      return {
        label: lang === 'id' ? 'Kritis' : 'Critical',
        cls: 'border-red-500/40 bg-red-950/60 text-red-300',
        bar: 'bg-red-500',
      };
    case 'HIGH':
      return {
        label: lang === 'id' ? 'Tinggi' : 'High',
        cls: 'border-amber-500/40 bg-amber-950/50 text-amber-300',
        bar: 'bg-amber-400',
      };
    case 'MODERATE':
      return {
        label: lang === 'id' ? 'Sedang' : 'Moderate',
        cls: 'border-sky-500/35 bg-sky-950/40 text-sky-300',
        bar: 'bg-sky-400',
      };
    default:
      return {
        label: lang === 'id' ? 'Rendah' : 'Low',
        cls: 'border-emerald-500/35 bg-emerald-950/40 text-emerald-300',
        bar: 'bg-emerald-400',
      };
  }
}

export const MedicalCenterView: React.FC<MedicalCenterViewProps> = ({
  career,
  lang,
  onInspectPlayer,
  onNavigate,
  onRestPlayer,
  onSetPlayerIntensity,
  onApplyTreatment,
  onUpdateTeamTraining,
  onUpdateAutoSub,
  focusTarget,
  onClearFocusTarget,
}) => {
  const [subTab, setSubTab] = useState<MedicalSubTab>(() =>
    focusTarget === 'medical-treatment-section' ? 'TREATMENT' : 'RISK',
  );
  useEffect(() => {
    if (focusTarget === 'medical-treatment-section') setSubTab('TREATMENT');
  }, [focusTarget]);

  const { getFocusHighlightClass } = useFocusTarget(focusTarget, onClearFocusTarget);
  const [riskFilter, setRiskFilter] = useState<'ALL' | 'HIGH_PLUS' | 'MODERATE' | 'LOW'>('ALL');

  const userClub = career.clubs[career.userClubId];
  const staffBonuses = useMemo(
    () =>
      computeClubStaffBonuses(
        career.userClubId,
        career.staff,
        career.managerProfile,
        userClub.tactics.activePhilosophyId,
      ),
    [career.userClubId, career.staff, career.managerProfile, userClub.tactics.activePhilosophyId],
  );

  const isPlayerCurrentlyInjured = (p: Player) =>
    (p.injuryDays ?? 0) > 0 || Boolean(p.injured) || (p.concussionProtocolDays ?? 0) > 0;

  const squadPlayers = useMemo(
    () =>
      Object.values(career.players).filter(
        (p) =>
          p.clubId === career.userClubId &&
          !(p.isLoanedOut && p.loanedFromClubId === career.userClubId) &&
          (!p.isAcademy || isPlayerCurrentlyInjured(p)),
      ),
    [career.players, career.userClubId],
  );

  const restDaysSinceLastMatch = useMemo(
    () => getDaysSinceClubLastMatch(career, userClub.id),
    [career, userClub.id],
  );

  const riskRows = useMemo(() => {
    return squadPlayers
      .map((player) => ({
        player,
        risk: computePlayerInjuryRisk(player, userClub, staffBonuses, { restDaysSinceLastMatch }),
      }))
      .sort(
        (a, b) =>
          Number(isPlayerCurrentlyInjured(b.player)) - Number(isPlayerCurrentlyInjured(a.player)) ||
          b.risk.score - a.risk.score ||
          (a.player.fitness ?? 100) - (b.player.fitness ?? 100),
      );
  }, [squadPlayers, userClub, staffBonuses, restDaysSinceLastMatch]);

  const injuredPlayers = useMemo(
    () =>
      squadPlayers
        .filter((p) => isPlayerCurrentlyInjured(p))
        .sort(
          (a, b) =>
            Math.max(b.injuryDays ?? 0, b.concussionProtocolDays ?? 0) -
            Math.max(a.injuryDays ?? 0, a.concussionProtocolDays ?? 0),
        ),
    [squadPlayers],
  );

  const fatiguedOrHighRiskRows = useMemo(
    () =>
      riskRows.filter(
        (r) =>
          !isPlayerCurrentlyInjured(r.player) &&
          ((r.player.fitness ?? 100) < 75 ||
            r.risk.tier === 'HIGH' ||
            r.risk.tier === 'CRITICAL'),
      ),
    [riskRows],
  );

  const highRiskCount = fatiguedOrHighRiskRows.length;
  const avgFitness =
    squadPlayers.length > 0
      ? Math.round(squadPlayers.reduce((s, p) => s + (p.fitness ?? 100), 0) / squadPlayers.length)
      : 100;
  const medLevel =
    userClub.finances.medicalFacilityLevel ?? Math.max(4, userClub.finances.trainingFacilityLevel - 1);
  const rehabAccelPct = useMemo(
    () => computeMedicalRehabAccelerationPct(userClub, career.staff),
    [userClub, career.staff],
  );
  const rehabLightPlayers = useMemo(
    () =>
      squadPlayers
        .filter(
          (p) =>
            !isPlayerCurrentlyInjured(p) &&
            ((p.sharpness ?? 100) < 80 || p.individualIntensity === 'Rest'),
        )
        .sort((a, b) => (a.sharpness ?? 100) - (b.sharpness ?? 100)),
    [squadPlayers],
  );

  const headPhysio = Object.values(career.staff).find(
    (s) => s.clubId === career.userClubId && s.role === 'HeadPhysio',
  );
  const fitnessCoach = Object.values(career.staff).find(
    (s) => s.clubId === career.userClubId && s.role === 'FitnessCoach',
  );

  const filteredRiskRows = riskRows.filter((row) => {
    if (riskFilter === 'HIGH_PLUS') {
      return (
        isPlayerCurrentlyInjured(row.player) ||
        (row.player.fitness ?? 100) < 75 ||
        row.risk.tier === 'HIGH' ||
        row.risk.tier === 'CRITICAL'
      );
    }
    if (riskFilter === 'MODERATE') return row.risk.tier === 'MODERATE';
    if (riskFilter === 'LOW') return row.risk.tier === 'LOW' && (row.player.fitness ?? 100) >= 75;
    return true;
  });

  const subTabs: Array<{
    id: MedicalSubTab;
    labelId: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'RISK', labelId: 'Risiko Cedera', labelEn: 'Risk Assessment', icon: ShieldAlert, badge: highRiskCount },
    { id: 'TREATMENT', labelId: 'Ruang Perawatan', labelEn: 'Treatment Room', icon: HeartPulse, badge: injuredPlayers.length },
    { id: 'WORKLOAD', labelId: 'Beban Latihan', labelEn: 'Training Workload', icon: Sliders },
    { id: 'PHYSIO', labelId: 'Fisioterapi & Medis', labelEn: 'Medical & Physio', icon: Stethoscope },
  ];

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Compact Header + 4 KPI Strip */}
      <div className="shrink-0 rounded-xl border border-slate-800 bg-[#0A1222] p-2.5 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
              {lang === 'id' ? 'Departemen Medis & Sport Science' : 'Medical & Sports Science Department'}
            </div>
            <h1 className="font-display text-sm font-bold text-white sm:text-base">
              {lang === 'id'
                ? `Pusat Medis ${userClub.name}`
                : `${userClub.name} Medical Center`}
            </h1>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
            <div className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
              <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                {lang === 'id' ? 'Cedera Aktif' : 'Active Injuries'}
              </div>
              <div
                className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                  injuredPlayers.length > 0 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                <AnimatedNumber value={injuredPlayers.length} />
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
              <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                {lang === 'id' ? 'Risiko Tinggi' : 'High Risk'}
              </div>
              <div
                className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                  highRiskCount > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                <AnimatedNumber value={highRiskCount} />
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
              <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                {lang === 'id' ? 'Rata-Rata Bugar' : 'Avg Fitness'}
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                <AnimatedNumber value={avgFitness} formatter={(v) => `${Math.round(v)}%`} />
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
              <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                {lang === 'id' ? 'Percepatan Rehab' : 'Rehab Speed'}
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                +{rehabAccelPct}%
                <span className="ml-1 text-[10px] font-normal text-slate-400">Lv.{medLevel}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sub-Tab Switcher */}
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto border-t border-slate-800/80 pt-2 no-scrollbar">
          {subTabs.map(({ id, labelId, labelEn, icon: Icon, badge }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                onClick={() => setSubTab(id)}
                className={`relative flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#10B981]/50 text-[#10B981]'
                    : 'border-slate-800 bg-[#0E172A] text-slate-400 hover:border-slate-700 hover:text-slate-100'
                }`}
              >
                {active && (
                  <SlidingActivePill
                    layoutId="medical-subtab-pill"
                    className="absolute inset-0 rounded-lg bg-[#152238]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{lang === 'id' ? labelId : labelEn}</span>
                {typeof badge === 'number' && badge > 0 && (
                  <span className="relative z-10 font-mono text-[11px] font-bold tabular-nums text-amber-400">
                    ({badge})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      <SubTabPanel panelKey={`${subTab}-${riskFilter}`} className="space-y-4">
        {/* TAB 1: RISK ASSESSMENT */}
        {subTab === 'RISK' && (
          <div className="space-y-2.5 sm:space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-3 py-2 sm:px-4 sm:py-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Activity className="h-4 w-4 text-[#38BDF8]" />
                <span>
                  {lang === 'id'
                    ? 'Indeks kerentanan cedera dihitung dari kebugaran, beban latihan, usia, dan fasilitas sport science.'
                    : 'Injury susceptibility combines fitness, training load, age, and club sports science.'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {(
                  [
                    ['ALL', lang === 'id' ? 'Semua' : 'All'],
                    ['HIGH_PLUS', lang === 'id' ? 'Tinggi / Kritis' : 'High / Critical'],
                    ['MODERATE', lang === 'id' ? 'Sedang' : 'Moderate'],
                    ['LOW', lang === 'id' ? 'Aman' : 'Low'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setRiskFilter(key)}
                    className={`relative rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      riskFilter === key
                        ? 'text-[#38BDF8]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {riskFilter === key && (
                      <SlidingActivePill
                        layoutId="medical-risk-filter-pill"
                        className="absolute inset-0 rounded-md bg-[#152238]"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Live Clinical Summary: Currently Injured + Fatigued / High-Risk (<75%) */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <HeartPulse className="h-3.5 w-3.5 text-red-400" />
                    <span>
                      {lang === 'id'
                        ? `Pemain Cedera Aktif (${injuredPlayers.length})`
                        : `Currently Injured Players (${injuredPlayers.length})`}
                    </span>
                  </div>
                  {injuredPlayers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSubTab('TREATMENT')}
                      className="text-[11px] font-semibold text-[#38BDF8] hover:underline"
                    >
                      {lang === 'id' ? 'Kelola Perawatan →' : 'Manage Rehab →'}
                    </button>
                  )}
                </div>
                {injuredPlayers.length === 0 ? (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-300">
                    {lang === 'id'
                      ? 'Tidak ada pemain cedera saat ini — seluruh skuad tersedia.'
                      : 'No active injuries right now — full squad available.'}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {injuredPlayers.slice(0, 5).map((player) => {
                      const isConc = (player.concussionProtocolDays ?? 0) > 0;
                      const dLeft = Math.max(player.injuryDays ?? 0, player.concussionProtocolDays ?? 0);
                      const tier = classifyInjuryTierFromDays(dLeft, player.injuryTier);
                      const diag = isConc
                        ? lang === 'id'
                          ? 'Protokol Gegar Otak FIFA'
                          : 'FIFA Concussion Protocol'
                        : lang === 'id'
                        ? player.recentInjuryNameId ?? 'Cedera Otot / Benturan'
                        : player.recentInjuryNameEn ?? 'Muscle / Impact Injury';
                      return (
                        <div
                          key={`live_inj_${player.id}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-red-500/25 bg-[#0A1222] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(player)}
                              className="truncate text-left text-xs font-semibold text-white hover:text-[#38BDF8]"
                            >
                              {player.name}{' '}
                              <span className="font-mono text-[10px] text-slate-400">
                                ({player.position})
                              </span>
                            </button>
                            <div className="truncate text-[10.5px] text-slate-400">
                              {diag} ·{' '}
                              <span className="text-amber-300">
                                {lang === 'id' ? tier.labelId : tier.labelEn}
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="rounded border border-red-500/40 bg-red-950/60 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-red-300 tabular-nums">
                              {dLeft} {lang === 'id' ? 'hr' : 'd'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSubTab('TREATMENT')}
                              className="rounded border border-slate-700 bg-[#152238] px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-[#38BDF8]"
                            >
                              {lang === 'id' ? 'Rehab' : 'Treat'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    <span>
                      {lang === 'id'
                        ? `Risiko Tinggi & Lelah (<75%) (${fatiguedOrHighRiskRows.length})`
                        : `High Injury-Risk & Fatigued (<75%) (${fatiguedOrHighRiskRows.length})`}
                    </span>
                  </div>
                  {fatiguedOrHighRiskRows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRiskFilter('HIGH_PLUS')}
                      className="text-[11px] font-semibold text-amber-300 hover:underline"
                    >
                      {lang === 'id' ? 'Filter Semua' : 'Filter All'}
                    </button>
                  )}
                </div>
                {fatiguedOrHighRiskRows.length === 0 ? (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-300">
                    {lang === 'id'
                      ? 'Semua pemain fit memiliki kondisi >= 75% dan beban kerja terkendali.'
                      : 'All fit players are at >= 75% condition with controlled workload.'}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {fatiguedOrHighRiskRows.slice(0, 5).map(({ player, risk }) => {
                      const vis = getRiskVisual(risk.tier, lang);
                      return (
                        <div
                          key={`live_fat_${player.id}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-[#0A1222] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(player)}
                              className="truncate text-left text-xs font-semibold text-white hover:text-[#38BDF8]"
                            >
                              {player.name}{' '}
                              <span className="font-mono text-[10px] text-slate-400">
                                ({player.position})
                              </span>
                            </button>
                            <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  (player.fitness ?? 100) < 65 ? 'text-red-400' : 'text-amber-300'
                                }`}
                              >
                                {Math.round(player.fitness ?? 100)}%
                              </span>
                              <span>·</span>
                              <span className={`rounded border px-1 py-0 text-[9.5px] font-semibold ${vis.cls}`}>
                                {vis.label} {risk.score}
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onRestPlayer(player.id, 2)}
                              disabled={(player.restDaysRemaining ?? 0) >= 2}
                              className="rounded border border-slate-700 bg-[#152238] px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-[#10B981] hover:text-[#10B981] disabled:opacity-45"
                            >
                              {lang === 'id' ? 'Istirahat 2h' : 'Rest 2d'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSetPlayerIntensity(
                                  player.id,
                                  player.individualIntensity === 'Half' ? 'Normal' : 'Half',
                                )
                              }
                              className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                                player.individualIntensity === 'Half'
                                  ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]'
                                  : 'border-slate-700 bg-[#0E172A] text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              {lang === 'id' ? '½ Beban' : 'Half'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0E172A]">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0A1222] text-[10.5px] uppercase tracking-wider text-slate-400">
                    <th className="sticky left-0 z-20 bg-[#0A1222] px-3 py-2.5 sm:px-4">{lang === 'id' ? 'Pemain' : 'Player'}</th>
                    <th className="px-3 py-2.5">{lang === 'id' ? 'Kebugaran' : 'Fitness'}</th>
                    <th className="px-3 py-2.5">{lang === 'id' ? 'Beban Kerja' : 'Workload'}</th>
                    <th className="px-3 py-2.5">{lang === 'id' ? 'Risiko Cedera' : 'Injury Risk'}</th>
                    <th className="px-3 py-2.5">{lang === 'id' ? 'Catatan Klinis' : 'Clinical Notes'}</th>
                    <th className="px-3 py-2.5 text-right sm:px-4">{lang === 'id' ? 'Tindakan Medis' : 'Medical Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredRiskRows.map(({ player, risk }) => {
                    const vis = getRiskVisual(risk.tier, lang);
                    const isInjured = isPlayerCurrentlyInjured(player);
                    return (
                      <tr key={player.id} className="transition-colors hover:bg-[#152238]/60">
                        <td className="sticky left-0 z-10 bg-[#0E172A] px-3 py-2.5 sm:px-4">
                          <button
                            onClick={() => onInspectPlayer(player)}
                            className="text-left hover:text-[#38BDF8]"
                          >
                            <div className="font-semibold text-white">{player.name}</div>
                            <div className="font-mono text-[10.5px] text-slate-400">
                              {player.position} · {player.age} {lang === 'id' ? 'th' : 'y'} · CA {player.ca}
                            </div>
                          </button>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className={`h-full ${
                                  player.fitness >= 80
                                    ? 'bg-emerald-400'
                                    : player.fitness >= 65
                                    ? 'bg-amber-400'
                                    : 'bg-red-500'
                                }`}
                                style={{ width: `${Math.round(player.fitness)}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-200">
                              {Math.round(player.fitness)}%
                            </span>
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                            {lang === 'id' ? 'Tajam' : 'Sharp'} {Math.round(player.sharpness)}%
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-medium text-slate-200">
                            {lang === 'id' ? risk.workloadId : risk.workloadEn}
                          </span>
                          {(player.restDaysRemaining ?? 0) > 0 && (
                            <div className="font-mono text-[10px] text-emerald-400">
                              {lang === 'id'
                                ? `Istirahat ${player.restDaysRemaining} hari`
                                : `${player.restDaysRemaining}d rest left`}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${vis.cls}`}
                            >
                              {risk.tier === 'CRITICAL' || risk.tier === 'HIGH' ? (
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                              ) : (
                                <CheckCircle2 className="h-3 w-3 shrink-0" />
                              )}
                              {vis.label} · <span className="font-mono tabular-nums">{risk.score}</span>
                            </span>
                          </div>
                        </td>
                        <td className="max-w-[240px] px-3 py-2.5 text-[11px] text-slate-400">
                          {(lang === 'id' ? risk.factorsId : risk.factorsEn)[0]}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {isInjured ? (
                            <button
                              onClick={() => setSubTab('TREATMENT')}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/50 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-900/60 whitespace-nowrap"
                            >
                              <HeartPulse className="h-3 w-3" />
                              {lang === 'id' ? 'Buka Perawatan' : 'Open Rehab'}
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => onRestPlayer(player.id, 2)}
                                disabled={(player.restDaysRemaining ?? 0) >= 2}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#152238] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-[#10B981]/60 hover:text-[#10B981] disabled:opacity-45 whitespace-nowrap"
                              >
                                <BedDouble className="h-3 w-3" />
                                {lang === 'id' ? 'Istirahat 2h' : 'Rest 2d'}
                              </button>
                              <button
                                onClick={() =>
                                  onSetPlayerIntensity(
                                    player.id,
                                    player.individualIntensity === 'Half' ? 'Normal' : 'Half',
                                  )
                                }
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                  player.individualIntensity === 'Half'
                                    ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]'
                                    : 'border-slate-700 bg-[#0A1222] text-slate-300 hover:border-slate-600'
                                }`}
                              >
                                {player.individualIntensity === 'Half'
                                  ? lang === 'id'
                                    ? 'Beban ½ Aktif'
                                    : 'Half Active'
                                  : lang === 'id'
                                  ? 'Beban ½'
                                  : 'Half Load'}
                              </button>
                            </div>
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

        {/* TAB 2: TREATMENT ROOM */}
        {subTab === 'TREATMENT' && (
          <div
            id="medical-treatment-section"
            className={`space-y-3 rounded-xl ${getFocusHighlightClass('medical-treatment-section')}`}
          >
            {injuredPlayers.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#0E172A] px-6 py-12 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-950/40 text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="font-display text-base font-bold text-white">
                  {lang === 'id'
                    ? 'Ruang Perawatan Kosong — Skuad Bugar Sepenuhnya'
                    : 'Treatment Room Clear — Full Squad Available'}
                </h2>
                <p className="mt-1 max-w-md text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Tidak ada pemain yang sedang cedera atau menjalani protokol gegar otak. Pantau tab Risiko Cedera untuk menjaga kondisi pemain inti sebelum hari pertandingan.'
                    : 'No players are currently injured or on concussion protocol. Monitor Risk Assessment to keep key starters fresh ahead of matchday.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {injuredPlayers.map((player) => {
                  const isConcussion = (player.concussionProtocolDays ?? 0) > 0;
                  const daysLeft = Math.max(player.injuryDays, player.concussionProtocolDays ?? 0);
                  const returnDateISO = addDaysISO(career.currentDate, daysLeft);
                  const specCost = getSpecialistTreatmentCost(player, userClub);
                  const canInject = !isConcussion && player.injuryDays > 0 && player.injuryDays <= 5;
                  const diagnosis = isConcussion
                    ? lang === 'id'
                      ? 'Protokol Gegar Otak FIFA (Wajib Istirahat)'
                      : 'FIFA Concussion Protocol (Mandatory Rest)'
                    : lang === 'id'
                    ? player.recentInjuryNameId ?? 'Cedera Otot / Benturan'
                    : player.recentInjuryNameEn ?? 'Muscle / Impact Injury';

                  const tierInfo = classifyInjuryTierFromDays(daysLeft, player.injuryTier);
                  const tierBadgeCls =
                    tierInfo.tier === 'MINOR_KNOCK'
                      ? 'border-amber-500/35 bg-amber-950/40 text-amber-300'
                      : tierInfo.tier === 'MUSCLE_STRAIN'
                      ? 'border-orange-500/40 bg-orange-950/45 text-orange-300'
                      : tierInfo.tier === 'SPRAIN'
                      ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                      : 'border-red-500/50 bg-red-950/65 text-red-300';
                  const tierMeta = {
                    labelId: `${tierInfo.labelId} (${tierInfo.rangeLabelId})`,
                    labelEn: `${tierInfo.labelEn} (${tierInfo.rangeLabelEn})`,
                    cls: tierBadgeCls,
                  };
                  const initialDays = Math.max(daysLeft, player.injuryInitialDays ?? daysLeft);
                  const rehabProgressPct =
                    initialDays > 0 ? Math.min(98, Math.max(6, Math.round(((initialDays - daysLeft) / initialDays) * 100))) : 50;

                  return (
                    <div
                      key={player.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <button
                              onClick={() => onInspectPlayer(player)}
                              className="font-display text-sm font-bold text-white hover:text-[#38BDF8]"
                            >
                              {player.name}
                            </button>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                              {player.position} · {player.age} {lang === 'id' ? 'th' : 'y'} · CA {player.ca}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-950/60 px-2 py-0.5 font-mono text-[11px] font-bold text-red-300 tabular-nums whitespace-nowrap">
                            <HeartPulse className="h-3 w-3" />
                            {daysLeft} {lang === 'id' ? 'hari' : 'days'}
                          </span>
                        </div>

                        <div className="mt-3 rounded-lg border border-slate-800/90 bg-[#0A1222] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-amber-300">{diagnosis}</div>
                            {!isConcussion && (
                              <span className={`inline-flex rounded border px-2 py-0.5 text-[10px] font-semibold ${tierMeta.cls}`}>
                                {lang === 'id' ? tierMeta.labelId : tierMeta.labelEn}
                              </span>
                            )}
                          </div>
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400"
                              style={{ width: `${rehabProgressPct}%` }}
                            />
                          </div>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                            <span>
                              {lang === 'id' ? 'Estimasi Kembali:' : 'Est. Return:'}{' '}
                              <strong className="font-mono text-slate-200">
                                {formatCalendarDate(returnDateISO, lang, false)}
                              </strong>
                            </span>
                            <span>
                              {lang === 'id' ? 'Bonus Medis:' : 'Medical Boost:'}{' '}
                              <strong className="font-mono text-emerald-400">+{rehabAccelPct}%</strong>
                            </span>
                            <span>
                              {lang === 'id' ? 'Protokol:' : 'Protocol:'}{' '}
                              <strong className="text-[#38BDF8]">
                                {player.treatmentMode === 'Specialist'
                                  ? lang === 'id'
                                    ? 'Spesialis'
                                    : 'Specialist'
                                  : lang === 'id'
                                  ? 'Standar Klub'
                                  : 'Club Physio'}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Protocol Actions */}
                      <div className="mt-3.5 border-t border-slate-800/80 pt-3">
                        {isConcussion ? (
                          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
                            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                            <span>
                              {lang === 'id'
                                ? 'Regulasi medis FIFA melarang percepatan pemulihan gegar otak.'
                                : 'FIFA medical rules forbid accelerating concussion protocol recovery.'}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => onApplyTreatment(player.id, 'Standard')}
                              className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                (player.treatmentMode ?? 'Standard') === 'Standard'
                                  ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                                  : 'border-slate-700 bg-[#152238] text-slate-300 hover:text-white'
                              }`}
                            >
                              {lang === 'id' ? 'Fisioterapi Standar (Gratis)' : 'Club Physio (Free)'}
                            </button>

                            <button
                              onClick={() => onApplyTreatment(player.id, 'Specialist')}
                              disabled={
                                player.treatmentMode === 'Specialist' ||
                                userClub.finances.balance < specCost
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#152238] px-3 py-1.5 text-[11px] font-semibold text-[#38BDF8] transition-colors hover:bg-[#38BDF8]/15 disabled:opacity-45 whitespace-nowrap"
                            >
                              <Stethoscope className="h-3.5 w-3.5" />
                              {player.treatmentMode === 'Specialist'
                                ? lang === 'id'
                                  ? 'Spesialis Aktif'
                                  : 'Specialist Active'
                                : lang === 'id'
                                ? `Spesialis -35% (${formatIDR(specCost, lang)})`
                                : `Specialist -35% (${formatIDR(specCost, lang)})`}
                            </button>

                            {canInject && (
                              <button
                                onClick={() => onApplyTreatment(player.id, 'Injection')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-950/40 px-3 py-1.5 text-[11px] font-semibold text-amber-300 transition-colors hover:bg-amber-900/50 whitespace-nowrap"
                                title={
                                  lang === 'id'
                                    ? 'Siap main di laga berikut namun risiko kambuh meningkat'
                                    : 'Clears for next match but raises relapse risk'
                                }
                              >
                                <Syringe className="h-3.5 w-3.5" />
                                {lang === 'id' ? 'Suntikan Pelindung' : 'Protective Injection'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Rehab / Light Training (< 80% Match Sharpness) Readiness Watchlist */}
            {rehabLightPlayers.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-[#0E172A] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                    <h3 className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                      {lang === 'id'
                        ? `Rehab / Latihan Ringan — Ketajaman < 80% (${rehabLightPlayers.length})`
                        : `Rehab / Light Training — Match Sharpness < 80% (${rehabLightPlayers.length})`}
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Hindari langsung tampil 90 menit penuh agar tidak kambuh.'
                      : 'Ease back via bench cameos before starting full 90 minutes.'}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {rehabLightPlayers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onInspectPlayer(p)}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2 text-left transition-colors hover:border-amber-500/40"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{p.name}</div>
                        <div className="font-mono text-[10.5px] text-slate-400">
                          {p.position} · {lang === 'id' ? 'Bugar' : 'Cond'} {Math.round(p.fitness)}%
                        </div>
                      </div>
                      <span className="ml-2 shrink-0 rounded border border-amber-500/35 bg-amber-950/40 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-300 tabular-nums">
                        {lang === 'id' ? 'Tajam' : 'Sharp'} {Math.round(p.sharpness)}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: TRAINING WORKLOAD */}
        {subTab === 'WORKLOAD' && (
          <div className="space-y-3">
            {/* Top Controls Row: Team Intensity + Auto-Sub Injury Bridge */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div className="text-xs font-bold text-white">
                  {lang === 'id' ? 'Intensitas Latihan Tim Mingguan' : 'Weekly Team Training Intensity'}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {lang === 'id'
                    ? 'Memengaruhi pertumbuhan atribut sekaligus risiko cedera seluruh skuad.'
                    : 'Balances squad attribute development against cumulative fatigue and injury risk.'}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      ['Recovery & Rest', lang === 'id' ? 'Pemulihan' : 'Recovery', lang === 'id' ? 'Risiko -10' : 'Risk -10'],
                      ['Balanced', lang === 'id' ? 'Seimbang' : 'Balanced', lang === 'id' ? 'Standar' : 'Standard'],
                      ['Physical Conditioning', lang === 'id' ? 'Fisik Berat' : 'Heavy Phys.', lang === 'id' ? 'Risiko +14' : 'Risk +14'],
                    ] as const
                  ).map(([val, title, sub]) => {
                    const active = userClub.teamTraining === val;
                    return (
                      <button
                        key={val}
                        onClick={() => onUpdateTeamTraining(val)}
                        className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[#10B981] bg-[#152238] text-white'
                            : 'border-slate-800 bg-[#0A1222] text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-bold">{title}</div>
                        <div className="font-mono text-[10px] text-slate-400">{sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-white">
                      {lang === 'id'
                        ? 'Protokol Proteksi Pergantian Laga (Auto-Sub)'
                        : 'Matchday Injury Protection (Auto-Sub)'}
                    </div>
                    <button
                      onClick={() =>
                        onUpdateAutoSub({
                          ...userClub.autoSub,
                          enabled: !(userClub.autoSub.subOnInjury ?? true)
                            ? true
                            : userClub.autoSub.enabled,
                          subOnInjury: !(userClub.autoSub.subOnInjury ?? true),
                        })
                      }
                      className={`rounded-lg border px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        (userClub.autoSub.subOnInjury ?? true)
                          ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                          : 'border-slate-700 bg-[#0A1222] text-slate-400'
                      }`}
                    >
                      {(userClub.autoSub.subOnInjury ?? true)
                        ? lang === 'id'
                          ? 'Aktif'
                          : 'Enabled'
                        : lang === 'id'
                        ? 'Nonaktif'
                        : 'Disabled'}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Terhubung langsung ke pertandingan 2D: Asisten Manajer memprioritaskan penarikan pemain yang mendapat benturan/cedera agar tidak makin parah.'
                      : 'Linked to live 2D matches: your Assistant prioritizes substituting players carrying knocks to prevent severe injuries.'}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-[11px]">
                  <span className="text-slate-400">
                    {lang === 'id' ? 'Ambang Kelelahan:' : 'Fatigue Threshold:'}{' '}
                    <strong className="font-mono text-white">{userClub.autoSub.fatigueThreshold}%</strong>
                  </span>
                  <button
                    onClick={() => onNavigate('tactics')}
                    className="inline-flex items-center gap-1 font-semibold text-[#38BDF8] hover:underline whitespace-nowrap"
                  >
                    {lang === 'id' ? 'Buka Taktik' : 'Open Tactics'}
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Individual Squad Workload Control Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0E172A]">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0A1222] text-[10.5px] uppercase tracking-wider text-slate-400">
                    <th className="sticky left-0 z-20 bg-[#0A1222] px-3 py-2.5 sm:px-4">{lang === 'id' ? 'Pemain' : 'Player'}</th>
                    <th className="px-3 py-2.5">{lang === 'id' ? 'Bugar / Tajam' : 'Fit / Sharp'}</th>
                    <th className="px-3 py-2.5">{lang === 'id' ? 'Risiko' : 'Risk'}</th>
                    <th className="px-3 py-2.5 text-right sm:px-4">
                      {lang === 'id' ? 'Intensitas Individu' : 'Individual Intensity'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {riskRows.map(({ player, risk }) => {
                    const curInt = player.individualIntensity ?? 'Normal';
                    const vis = getRiskVisual(risk.tier, lang);
                    return (
                      <tr key={player.id} className="hover:bg-[#152238]/50">
                        <td className="sticky left-0 z-10 bg-[#0E172A] px-3 py-2 sm:px-4">
                          <span className="font-semibold text-white">{player.name}</span>
                          <span className="ml-2 font-mono text-[10.5px] text-slate-400">
                            {player.position}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-slate-300">
                          {Math.round(player.fitness)}% / {Math.round(player.sharpness)}%
                        </td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded border px-2 py-0.5 text-[10.5px] font-semibold ${vis.cls}`}>
                            {vis.label} ({risk.score})
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0A1222] p-0.5">
                            {(
                              [
                                ['Rest', lang === 'id' ? 'Istirahat' : 'Rest'],
                                ['Half', lang === 'id' ? 'Setengah' : 'Half'],
                                ['Normal', 'Normal'],
                                ['Double', lang === 'id' ? 'Ganda' : 'Double'],
                              ] as const
                            ).map(([mode, label]) => (
                              <button
                                key={mode}
                                onClick={() => onSetPlayerIntensity(player.id, mode)}
                                className={`rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                                  curInt === mode
                                    ? 'bg-[#152238] text-[#10B981]'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: PHYSIO & MEDICAL FACILITY */}
        {subTab === 'PHYSIO' && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {/* Head Physio Card */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div>
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#10B981]">
                  {lang === 'id' ? 'Kepala Fisioterapis' : 'Head Physio'}
                </div>
                {headPhysio ? (
                  <>
                    <div className="mt-1 font-display text-base font-bold text-white">
                      {headPhysio.name}
                    </div>
                    <div className="text-xs text-slate-400">
                      {headPhysio.nationality} · {headPhysio.license} · {headPhysio.age}{' '}
                      {lang === 'id' ? 'th' : 'y'}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                        <div className="text-[10px] text-slate-400">Physio</div>
                        <div className="font-mono text-base font-bold text-[#10B981] tabular-nums">
                          {headPhysio.attributes.physio}/20
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                        <div className="text-[10px] text-slate-400">Fitness</div>
                        <div className="font-mono text-base font-bold text-[#38BDF8] tabular-nums">
                          {headPhysio.attributes.fitness}/20
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="mt-2 text-xs text-amber-300">
                    {lang === 'id'
                      ? 'Belum ada Kepala Fisioterapis! Segera rekrut di menu Staf.'
                      : 'No Head Physio employed! Hire one in the Staff hub.'}
                  </div>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-xs">
                <span className="text-slate-400">
                  {lang === 'id' ? 'Percepatan Pemulihan:' : 'Rehab Acceleration:'}{' '}
                  <strong className="font-mono text-emerald-400">
                    +{rehabAccelPct}%
                  </strong>
                </span>
                <button
                  onClick={() => onNavigate('staff')}
                  className="inline-flex items-center gap-1 font-semibold text-[#38BDF8] hover:underline whitespace-nowrap"
                >
                  <Users className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Kelola Staf' : 'Manage Staff'}
                </button>
              </div>
            </div>

            {/* Fitness Coach Card */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div>
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  {lang === 'id' ? 'Pelatih Fisik & Sport Science' : 'Fitness & Sports Science'}
                </div>
                {fitnessCoach ? (
                  <>
                    <div className="mt-1 font-display text-base font-bold text-white">
                      {fitnessCoach.name}
                    </div>
                    <div className="text-xs text-slate-400">
                      {fitnessCoach.nationality} · {fitnessCoach.license} · {fitnessCoach.age}{' '}
                      {lang === 'id' ? 'th' : 'y'}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                        <div className="text-[10px] text-slate-400">Fitness</div>
                        <div className="font-mono text-base font-bold text-[#38BDF8] tabular-nums">
                          {fitnessCoach.attributes.fitness}/20
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                        <div className="text-[10px] text-slate-400">Coaching</div>
                        <div className="font-mono text-base font-bold text-white tabular-nums">
                          {fitnessCoach.attributes.coaching}/20
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="mt-2 text-xs text-amber-300">
                    {lang === 'id'
                      ? 'Belum ada Pelatih Fisik khusus.'
                      : 'No dedicated Fitness Coach employed.'}
                  </div>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-xs">
                <span className="text-slate-400">
                  {lang === 'id' ? 'Hemat Stamina Laga:' : 'Match Stamina Drain:'}{' '}
                  <strong className="font-mono text-[#38BDF8]">
                    ×{staffBonuses.matchStaminaDrainMult}
                  </strong>
                </span>
                <span className="font-mono text-emerald-400">
                  +{staffBonuses.fitnessRecoveryBonus} {lang === 'id' ? 'pulih' : 'rec'}
                </span>
              </div>
            </div>

            {/* Medical Facilities Card */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div>
                <div className="flex items-center justify-between">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-400">
                    {lang === 'id' ? 'Infrastruktur Pusat Medis' : 'Medical Infrastructure'}
                  </div>
                  <Building2 className="h-4 w-4 text-slate-500" />
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                  Lv.{medLevel}
                  <span className="text-sm text-slate-500"> / 20</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-[#10B981] to-[#38BDF8]"
                    style={{ width: `${(medLevel / 20) * 100}%` }}
                  />
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                  {lang === 'id'
                    ? `Kombinasi staf medis & fasilitas Lv.${medLevel} saat ini mempercepat pemulihan cedera sebesar +${rehabAccelPct}% (rentang 10%–25%) dan menjaga pemulihan kebugaran harian +10% s/d +15%.`
                    : `Your medical staff & Lv.${medLevel} facilities currently accelerate injury recovery by +${rehabAccelPct}% (10%–25% scale) and boost daily between-match recovery to +10%–15%.`}
                </p>
              </div>
              <div className="mt-4 border-t border-slate-800 pt-3">
                <button
                  onClick={() => onNavigate('board')}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#10B981]/50 bg-[#152238] px-3 py-2 text-xs font-semibold text-[#10B981] transition-colors hover:bg-[#10B981] hover:text-[#052016] whitespace-nowrap"
                >
                  {lang === 'id' ? 'Ajukan Upgrade ke Direksi' : 'Request Upgrade From Board'}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </SubTabPanel>
    </div>
  );
};
