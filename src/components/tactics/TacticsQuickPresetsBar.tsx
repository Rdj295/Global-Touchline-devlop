import React from 'react';
import { AlertTriangle, Shield, Flame, Compass, Zap } from 'lucide-react';
import type { Language, Player, PlayerTacticalSlot, TeamInstructions } from '../../types/game';
import { calculateRoleFit } from '../../data/formations';

interface QuickCounterPreset {
  id: string;
  labelId: string;
  labelEn: string;
  hintId: string;
  hintEn: string;
  icon: 'flame' | 'zap' | 'compass' | 'shield';
  patch: Partial<TeamInstructions>;
}

const QUICK_COUNTER_PRESETS: QuickCounterPreset[] = [
  {
    id: 'gegenpress',
    labelId: 'Gegenpress',
    labelEn: 'Gegenpress',
    hintId: 'Tekan tinggi & tempo cepat',
    hintEn: 'High press & quick tempo',
    icon: 'flame',
    patch: {
      mentality: 'Attacking',
      directness: 'Standard',
      pressing: 'Urgent',
      defensiveLine: 'High',
      tempo: 'Higher',
      width: 'Balanced',
      counterPress: true,
    },
  },
  {
    id: 'counter',
    labelId: 'Serangan Balik',
    labelEn: 'Low Counter',
    hintId: 'Blok rendah & umpan langsung',
    hintEn: 'Low block & direct balls',
    icon: 'zap',
    patch: {
      mentality: 'Defensive',
      directness: 'More Direct',
      pressing: 'Standard',
      defensiveLine: 'Low',
      tempo: 'Higher',
      width: 'Narrow',
      counterAttack: true,
    },
  },
  {
    id: 'control',
    labelId: 'Kontrol Bola',
    labelEn: 'Control Poss.',
    hintId: 'Umpan pendek & sabar',
    hintEn: 'Short passing & patient',
    icon: 'compass',
    patch: {
      mentality: 'Positive',
      directness: 'Shorter',
      pressing: 'High',
      defensiveLine: 'Standard',
      tempo: 'Lower',
      width: 'Wide',
      playOutFromBack: true,
    },
  },
  {
    id: 'park_bus',
    labelId: 'Parkir Bus',
    labelEn: 'Park the Bus',
    hintId: 'Tutup ruang & aman',
    hintEn: 'Compact block & protect lead',
    icon: 'shield',
    patch: {
      mentality: 'Very Defensive',
      directness: 'More Direct',
      pressing: 'Low',
      defensiveLine: 'Low',
      tempo: 'Lower',
      width: 'Narrow',
      regroup: true,
    },
  },
];

interface TacticsQuickPresetsBarProps {
  lang: Language;
  instructions: TeamInstructions;
  slots: PlayerTacticalSlot[];
  players: Record<string, Player>;
  onApplyPreset: (patch: Partial<TeamInstructions>) => void;
  onSelectSlot: (slotIndex: number) => void;
}

const renderIcon = (icon: QuickCounterPreset['icon']) => {
  switch (icon) {
    case 'flame':
      return <Flame className="h-3.5 w-3.5 shrink-0" />;
    case 'zap':
      return <Zap className="h-3.5 w-3.5 shrink-0" />;
    case 'compass':
      return <Compass className="h-3.5 w-3.5 shrink-0" />;
    default:
      return <Shield className="h-3.5 w-3.5 shrink-0" />;
  }
};

export const TacticsQuickPresetsBar: React.FC<TacticsQuickPresetsBarProps> = ({
  lang,
  instructions,
  slots,
  players,
  onApplyPreset,
  onSelectSlot,
}) => {
  const lowFitWarnings = React.useMemo(() => {
    const out: Array<{ slotIndex: number; playerName: string; pos: string; score: number }> = [];
    slots.forEach((slot, idx) => {
      if (!slot.playerId) return;
      const p = players[slot.playerId];
      if (!p) return;
      const fit = calculateRoleFit(p, slot.role, slot.position);
      if (fit.score < 65) {
        out.push({
          slotIndex: idx,
          playerName: p.name,
          pos: slot.position,
          score: fit.score,
        });
      }
    });
    return out.sort((a, b) => a.score - b.score);
  }, [slots, players]);

  const isPresetActive = (preset: QuickCounterPreset) =>
    preset.patch.mentality === instructions.mentality &&
    preset.patch.directness === instructions.directness &&
    preset.patch.pressing === instructions.pressing &&
    preset.patch.defensiveLine === instructions.defensiveLine;

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 sm:p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">
          {lang === 'id' ? 'Preset Kontra Cepat (1-Ketuk)' : 'One-Tap Counter Presets'}
        </span>
        <span className="text-[10px] text-slate-500">
          {lang === 'id' ? 'Geser di layar kecil' : 'Swipe on phone'}
        </span>
      </div>

      <div className="-mx-0.5 flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0">
        {QUICK_COUNTER_PRESETS.map((preset) => {
          const active = isPresetActive(preset);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyPreset(preset.patch)}
              className={`flex min-h-[44px] min-w-[144px] shrink-0 snap-start flex-col items-start justify-center rounded-lg border px-2.5 py-2 text-left transition-colors sm:min-w-0 ${
                active
                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-700/80 bg-[#0E172A] text-slate-200 active:bg-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {renderIcon(preset.icon)}
                <span className="truncate">{lang === 'id' ? preset.labelId : preset.labelEn}</span>
              </div>
              <span className="mt-0.5 text-[10px] text-slate-400">
                {lang === 'id' ? preset.hintId : preset.hintEn}
              </span>
            </button>
          );
        })}
      </div>

      {lowFitWarnings.length > 0 && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              {lang === 'id'
                ? `${lowFitWarnings.length} starter kurang cocok dengan peran (< 65%)`
                : `${lowFitWarnings.length} starter${lowFitWarnings.length > 1 ? 's' : ''} low role fit (< 65%)`}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {lowFitWarnings.slice(0, 5).map((warn) => (
              <button
                key={`${warn.slotIndex}-${warn.playerName}`}
                type="button"
                onClick={() => onSelectSlot(warn.slotIndex)}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-amber-400/40 bg-[#0A1222] px-2 py-1 text-[11px] text-amber-200 transition-colors active:bg-amber-500/20 hover:border-amber-300"
              >
                <span className="font-mono text-[10px] text-amber-400">{warn.pos}</span>
                <span className="max-w-[120px] truncate font-medium">{warn.playerName}</span>
                <span className="font-mono font-semibold text-amber-300">{warn.score}%</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
