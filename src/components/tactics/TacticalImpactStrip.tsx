import React from 'react';
import { Activity, ShieldAlert, AlertTriangle, Scale } from 'lucide-react';
import {
  BuildUpStructure,
  DefensiveCompactness,
  Language,
  PossessionRetention,
  PressingTrigger,
  TacticsConfig,
  TeamInstructions,
  TransitionBehavior,
} from '../../types/game';
import { computeTacticalImpactProfile } from '../../engine/tacticalDepthEngine';

interface TacticalImpactStripProps {
  tactics: TacticsConfig;
  lang: Language;
  onPatchInstructions: (patch: Partial<TeamInstructions>) => void;
}

function getToneClass(score: number): string {
  if (score >= 75) return 'text-rose-300';
  if (score >= 52) return 'text-amber-300';
  return 'text-emerald-300';
}

function getBarClass(score: number): string {
  if (score >= 75) return 'bg-rose-500';
  if (score >= 52) return 'bg-amber-400';
  return 'bg-emerald-400';
}

export const TacticalImpactStrip: React.FC<TacticalImpactStripProps> = ({
  tactics,
  lang,
  onPatchInstructions,
}) => {
  const ti = tactics.teamInstructions;
  const impact = computeTacticalImpactProfile(tactics);

  const buildUpOptions: Array<{ val: BuildUpStructure; id: string; en: string }> = [
    { val: 'BackTwoPivot', id: '2 Bek + Pivot', en: 'Back 2 + Pivot' },
    { val: 'BackThree', id: 'Back-Three', en: 'Back Three' },
    { val: 'DirectSkip', id: 'Direct Skip', en: 'Direct Skip' },
  ];

  const retentionOptions: Array<{ val: PossessionRetention; id: string; en: string }> = [
    { val: 'Low', id: 'Vertikal', en: 'Low' },
    { val: 'Balanced', id: 'Seimbang', en: 'Balanced' },
    { val: 'High', id: 'Tinggi', en: 'High' },
  ];

  const transitionOptions: Array<{ val: TransitionBehavior; id: string; en: string }> = [
    { val: 'CounterPressHold', id: 'Counter-Press', en: 'Counter-Press' },
    { val: 'FastCounter', id: 'Serang Cepat', en: 'Fast Counter' },
    { val: 'ControlledBuild', id: 'Kontrol', en: 'Controlled' },
    { val: 'ImmediateRegroup', id: 'Regroup', en: 'Regroup' },
  ];

  const triggerOptions: Array<{ val: PressingTrigger; id: string; en: string }> = [
    { val: 'Balanced', id: 'Seimbang', en: 'Balanced' },
    { val: 'CenterBacks', id: 'Bek Tengah', en: 'Center-Backs' },
    { val: 'Fullbacks', id: 'Fullback', en: 'Fullbacks' },
    { val: 'MidfieldTurn', id: 'Gelandang', en: 'Midfield Turn' },
    { val: 'TouchlineTrap', id: 'Garis Tepi', en: 'Touchline' },
  ];

  const compactOptions: Array<{ val: DefensiveCompactness; id: string; en: string }> = [
    { val: 'Compact', id: 'Rapat', en: 'Compact' },
    { val: 'Standard', id: 'Normal', en: 'Standard' },
    { val: 'Wide', id: 'Lebar', en: 'Wide' },
  ];

  const biasLabel =
    impact.controlBias >= 18
      ? lang === 'id'
        ? 'Kontrol Bola'
        : 'Control'
      : impact.controlBias <= -18
      ? lang === 'id'
        ? 'Transisi Cepat'
        : 'Transition'
      : lang === 'id'
      ? 'Seimbang'
      : 'Balanced';

  return (
    <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0A1222] p-3">
      {/* Live Impact Readout (4 balanced metrics aligned with Match 2D) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-2.5 py-2">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Activity className="h-3 w-3 text-cyan-400" />
              {lang === 'id' ? 'Stamina' : 'Stamina Load'}
            </span>
            <span className={`font-mono font-bold tabular-nums ${getToneClass(impact.staminaScore)}`}>
              {impact.staminaScore}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${getBarClass(impact.staminaScore)}`}
              style={{ width: `${impact.staminaScore}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-2.5 py-2">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="h-3 w-3 text-amber-400" />
              {lang === 'id' ? 'Risiko Kartu' : 'Card Risk'}
            </span>
            <span className={`font-mono font-bold tabular-nums ${getToneClass(impact.cardRiskScore)}`}>
              {impact.cardRiskScore}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${getBarClass(impact.cardRiskScore)}`}
              style={{ width: `${impact.cardRiskScore}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-2.5 py-2">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <AlertTriangle className="h-3 w-3 text-rose-400" />
              {lang === 'id' ? 'Risiko Offside' : 'Offside Risk'}
            </span>
            <span className={`font-mono font-bold tabular-nums ${getToneClass(impact.offsideRiskScore)}`}>
              {impact.offsideRiskScore}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${getBarClass(impact.offsideRiskScore)}`}
              style={{ width: `${impact.offsideRiskScore}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#070D1A] px-2.5 py-2">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Scale className="h-3 w-3 text-emerald-400" />
              {lang === 'id' ? 'Bias Gaya' : 'Style Bias'}
            </span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {impact.controlBias > 0 ? `+${impact.controlBias}` : impact.controlBias}
            </span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-emerald-300 truncate">{biasLabel}</div>
        </div>
      </div>

      {/* Driving Factors (zero-pill metadata separated by middle dot) */}
      {(lang === 'id' ? impact.factorsId : impact.factorsEn).length > 0 && (
        <div className="text-[11px] text-slate-400">
          <span className="text-slate-500">{lang === 'id' ? 'Pemicu aktif: ' : 'Active drivers: '}</span>
          <span className="text-slate-300">
            {(lang === 'id' ? impact.factorsId : impact.factorsEn).join(' · ')}
          </span>
        </div>
      )}

      {/* Deeper Match 2D Instruction Controls */}
      <div className="grid grid-cols-1 gap-2.5 border-t border-slate-800 pt-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'id' ? 'Struktur Build-Up' : 'Build-Up Structure'}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {buildUpOptions.map((opt) => {
              const active = (ti.buildUpStructure ?? 'BackTwoPivot') === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => onPatchInstructions({ buildUpStructure: opt.val })}
                  className={`min-h-[38px] rounded-lg border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                    active
                      ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {lang === 'id' ? opt.id : opt.en}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'id' ? 'Retensi Penguasaan' : 'Ball Retention'}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {retentionOptions.map((opt) => {
              const active = (ti.possessionRetention ?? 'Balanced') === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => onPatchInstructions({ possessionRetention: opt.val })}
                  className={`min-h-[38px] rounded-lg border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {lang === 'id' ? opt.id : opt.en}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'id' ? 'Kekompakan Blok' : 'Block Compactness'}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {compactOptions.map((opt) => {
              const active = (ti.defensiveCompactness ?? 'Standard') === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => onPatchInstructions({ defensiveCompactness: opt.val })}
                  className={`min-h-[38px] rounded-lg border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                    active
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {lang === 'id' ? opt.id : opt.en}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1 sm:col-span-2 lg:col-span-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'id' ? 'Perilaku Transisi' : 'Transition Behavior'}
          </div>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
            {transitionOptions.map((opt) => {
              const active = (ti.transitionBehavior ?? 'ControlledBuild') === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() =>
                    onPatchInstructions({
                      transitionBehavior: opt.val,
                      counterPress: opt.val === 'CounterPressHold',
                      regroup: opt.val === 'ImmediateRegroup',
                      counterAttack: opt.val === 'FastCounter',
                    })
                  }
                  className={`min-h-[38px] rounded-lg border px-2 py-1 text-[10px] font-medium transition-colors ${
                    active
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                      : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {lang === 'id' ? opt.id : opt.en}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'id' ? 'Trigger Pressing' : 'Pressing Trigger'}
          </div>
          <select
            value={ti.pressingTrigger ?? 'Balanced'}
            onChange={(e) =>
              onPatchInstructions({ pressingTrigger: e.target.value as PressingTrigger })
            }
            className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-[11px] font-medium text-white outline-none focus:border-cyan-500"
          >
            {triggerOptions.map((opt) => (
              <option key={opt.val} value={opt.val} className="bg-[#0E172A] text-white">
                {lang === 'id' ? opt.id : opt.en}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
