import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Shield,
  Swords,
  Crosshair,
  Wand2,
  RotateCcw,
} from 'lucide-react';
import {
  CareerState,
  Club,
  Language,
  OppositionInstruction,
  TacticsConfig,
  TeamInstructions,
} from '../../types/game';
import {
  buildOppositionMatchupReport,
  buildTacticalProfileFeedback,
  getEdgeBadgeMeta,
} from '../../engine/matchdayInsightEngine';
import {
  AssistantCounterPlan,
  buildAssistantCounterPlans,
} from '../../engine/tacticsIntelligenceEngine';

interface OppositionMatchupPanelProps {
  career: CareerState;
  userClub: Club;
  oppClub?: Club | null;
  lang: Language;
  overrideTactics?: TacticsConfig;
  onApplyCounterPreset?: (preset: Record<string, OppositionInstruction>) => void;
  onApplyCounterPlan?: (
    instructionPatch: Partial<TeamInstructions>,
    oppositionPreset: Record<string, OppositionInstruction>,
  ) => void;
}

export const OppositionMatchupPanel: React.FC<OppositionMatchupPanelProps> = ({
  career,
  userClub,
  oppClub,
  lang,
  overrideTactics,
  onApplyCounterPreset,
  onApplyCounterPlan,
}) => {
  const isId = lang === 'id';
  const [applied, setApplied] = useState(false);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [previousSnapshot, setPreviousSnapshot] = useState<{
    instructions: TeamInstructions;
  } | null>(null);

  const feedback = useMemo(
    () => buildTacticalProfileFeedback(userClub, career.players, overrideTactics),
    [userClub, career.players, overrideTactics],
  );

  const matchup = useMemo(
    () => (oppClub ? buildOppositionMatchupReport(userClub, oppClub, career) : null),
    [userClub, oppClub, career],
  );

  const counterPlans = useMemo(
    () => (oppClub ? buildAssistantCounterPlans(userClub, oppClub, career) : []),
    [userClub, oppClub, career],
  );

  const handleApplyPlan = (plan: AssistantCounterPlan) => {
    const currentTi = overrideTactics?.teamInstructions ?? userClub.tactics.teamInstructions;
    if (!previousSnapshot) {
      setPreviousSnapshot({ instructions: { ...currentTi } });
    }
    if (onApplyCounterPlan) {
      onApplyCounterPlan(plan.instructionPatch, plan.oppositionPreset);
    } else if (onApplyCounterPreset) {
      onApplyCounterPreset(plan.oppositionPreset);
    }
    setActivePlanId(plan.id);
    setApplied(true);
  };

  const handleRevertPlan = () => {
    if (!previousSnapshot) return;
    if (onApplyCounterPlan) {
      onApplyCounterPlan(previousSnapshot.instructions, {});
    }
    setPreviousSnapshot(null);
    setActivePlanId(null);
  };

  const edgeMeta = matchup ? getEdgeBadgeMeta(matchup.edgeVerdict, lang) : null;

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {/* Left: Clear Tactical Profile Feedback */}
      <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-sky-400" />
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-white">
              {isId ? 'Umpan Balik Taktik Aktif' : 'Active Tactical Feedback'}
            </h3>
          </div>
          <span className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-bold text-sky-200">
            {isId ? feedback.identityLabelId : feedback.identityLabelEn}
          </span>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-300">
          {isId ? feedback.summaryId : feedback.summaryEn}
        </p>

        {/* Lane Strength Bars */}
        <div className="grid grid-cols-2 gap-2">
          {feedback.lanes.map((lane) => {
            const barCls =
              lane.score >= 76
                ? 'bg-emerald-500'
                : lane.score >= 62
                ? 'bg-sky-500'
                : 'bg-amber-400';
            return (
              <div key={lane.id} className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-2">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-bold text-slate-200">
                    {isId ? lane.labelId : lane.labelEn}
                  </span>
                  <span className="font-mono font-extrabold text-white tabular-nums">
                    {lane.score}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full rounded-full ${barCls}`} style={{ width: `${lane.score}%` }} />
                </div>
                <div className="mt-0.5 text-[9.5px] text-slate-400">
                  {isId ? lane.noteId : lane.noteEn}
                </div>
              </div>
            );
          })}
        </div>

        {/* Strengths & Risks */}
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            {(isId ? feedback.strengthsId : feedback.strengthsEn).map((txt, idx) => (
              <div key={idx} className="flex items-start gap-1.5 text-[11px] text-emerald-200/90">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>{txt}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1">
            {(isId ? feedback.risksId : feedback.risksEn).map((txt, idx) => (
              <div key={idx} className="flex items-start gap-1.5 text-[11px] text-amber-200/90">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{txt}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Opposition Matchup & Threat Counter Card */}
      {matchup && oppClub && edgeMeta && (
        <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-rose-400" />
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-white">
                {isId ? `Matchup vs ${oppClub.shortName}` : `Matchup vs ${oppClub.shortName}`}
              </h3>
            </div>
            <span className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${edgeMeta.cls}`}>
              {edgeMeta.label}
            </span>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-3 py-2">
            <div className="text-[11px] font-bold text-white">
              {isId ? matchup.clashTitleId : matchup.clashTitleEn}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {isId ? matchup.clashAdviceId : matchup.clashAdviceEn}
            </p>
            <div className="mt-2 grid grid-cols-4 gap-1.5 text-center font-mono text-[10.5px]">
              {(
                [
                  ['GK', matchup.userRatings.gk, matchup.oppRatings.gk],
                  ['DEF', matchup.userRatings.def, matchup.oppRatings.def],
                  ['MID', matchup.userRatings.mid, matchup.oppRatings.mid],
                  ['ATT', matchup.userRatings.att, matchup.oppRatings.att],
                ] as Array<[string, number, number]>
              ).map(([label, u, o]) => (
                <div key={label} className="rounded bg-[#0E172A] py-1">
                  <div className="text-[9px] text-slate-500">{label}</div>
                  <div className="font-bold tabular-nums">
                    <span className={u >= o ? 'text-emerald-300' : 'text-slate-300'}>{u}</span>
                    <span className="text-slate-600"> / </span>
                    <span className={o > u ? 'text-rose-300' : 'text-slate-400'}>{o}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top 3 Opponent Threats */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {isId ? 'Ancaman Utama Lawan' : 'Key Opponent Threats'}
              </span>
              {onApplyCounterPreset && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyCounterPreset(matchup.counterPreset);
                    setApplied(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Wand2 className="h-3 w-3" />
                  {applied
                    ? isId
                      ? 'Instruksi Diterapkan'
                      : 'Counters Applied'
                    : isId
                    ? 'Terapkan Counter 1-Klik'
                    : 'Apply Counter Preset'}
                </button>
              )}
            </div>

            {matchup.threats.map((t) => (
              <div
                key={t.player.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-1.5 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Crosshair className="h-3 w-3 shrink-0 text-rose-400" />
                    <span className="truncate font-bold text-white">{t.player.name}</span>
                    <span className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[9.5px] text-slate-300">
                      {t.player.position}
                    </span>
                  </div>
                  <div className="truncate text-[10px] text-slate-400">
                    {isId ? t.reasonId : t.reasonEn}
                  </div>
                </div>
                <span className="shrink-0 rounded border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  {isId ? t.counterLabelId : t.counterLabelEn}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full-Width Row: Assistant One-Tap Counter-Tactics Cards */}
      {counterPlans.length > 0 && oppClub && (onApplyCounterPlan || onApplyCounterPreset) && (
        <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <div>
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-white">
                {isId
                  ? `Rekomendasi Counter-Taktik vs ${oppClub.shortName}`
                  : `Assistant Counter-Tactics vs ${oppClub.shortName}`}
              </h3>
              <div className="text-[11px] text-slate-400">
                {isId
                  ? '1-ketuk untuk menerapkan penyesuaian tim & instruksi lawan. Bisa dikembalikan kapan saja.'
                  : 'One-tap team and opposition adjustments based on live mismatches. Fully reversible.'}
              </div>
            </div>
            {previousSnapshot && onApplyCounterPlan && (
              <button
                type="button"
                onClick={handleRevertPlan}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-[11px] font-semibold text-slate-200 hover:border-amber-400/60 hover:text-amber-200 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isId ? 'Kembalikan Semula' : 'Revert Taktik'}
              </button>
            )}
          </div>

          <div className="grid gap-2.5 md:grid-cols-3">
            {counterPlans.map((plan) => {
              const isSelected = activePlanId === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between gap-2.5 rounded-lg border p-3 ${
                    isSelected
                      ? 'border-[#10B981]/60 bg-[#10B981]/8'
                      : 'border-slate-800 bg-[#070D1A]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-white">
                      {isId ? plan.titleId : plan.titleEn}
                    </div>
                    <p className="text-[11px] leading-snug text-slate-300">
                      {isId ? plan.triggerId : plan.triggerEn}
                    </p>
                    <div className="font-mono text-[10.5px] font-semibold text-[#38BDF8]">
                      {isId ? plan.changesSummaryId : plan.changesSummaryEn}
                    </div>
                    <div className="flex items-start gap-1.5 text-[10.5px] text-amber-300/90">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>{isId ? plan.tradeoffId : plan.tradeoffEn}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyPlan(plan)}
                    className={`inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                      isSelected
                        ? 'border border-[#10B981]/60 bg-[#10B981]/20 text-emerald-200'
                        : 'border border-slate-700 bg-[#0E172A] text-white hover:border-[#10B981] hover:text-emerald-200'
                    }`}
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    {isSelected
                      ? isId
                        ? 'Diterapkan'
                        : 'Applied'
                      : isId
                      ? 'Terapkan Rencana Ini'
                      : 'Apply Counter Plan'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
