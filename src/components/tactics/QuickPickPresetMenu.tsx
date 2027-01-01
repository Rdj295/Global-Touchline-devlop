import React, { useState } from 'react';
import { ChevronDown, RotateCcw, Sparkles, Undo2, Users, X } from 'lucide-react';
import { Language } from '../../types/game';
import {
  QUICK_PICK_PRESETS,
  QuickPickPresetId,
  QuickPickStats,
} from '../../engine/tacticalDepthEngine';

interface QuickPickPresetMenuProps {
  lang: Language;
  onSelectPreset: (mode: QuickPickPresetId) => void;
  lastApplied?: { mode: QuickPickPresetId; stats: QuickPickStats } | null;
  onUndo?: () => void;
  compact?: boolean;
}

export const QuickPickPresetMenu: React.FC<QuickPickPresetMenuProps> = ({
  lang,
  onSelectPreset,
  lastApplied,
  onUndo,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);

  const handlePick = (mode: QuickPickPresetId) => {
    setOpen(false);
    onSelectPreset(mode);
  };

  const activeMeta = lastApplied
    ? QUICK_PICK_PRESETS.find((p) => p.id === lastApplied.mode)
    : null;

  return (
    <div className="relative flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20 whitespace-nowrap ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
        }`}
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
        <span>{lang === 'id' ? 'Pilih XI Otomatis' : 'Quick Pick XI'}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" />
      </button>

      {lastApplied && activeMeta && onUndo && (
        <button
          type="button"
          onClick={onUndo}
          title={
            lang === 'id'
              ? `Urungkan ${activeMeta.labelId} (${lastApplied.stats.changesCount} perubahan)`
              : `Undo ${activeMeta.labelEn} (${lastApplied.stats.changesCount} changes)`
          }
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200 whitespace-nowrap"
        >
          <Undo2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="font-mono tabular-nums">
            {lang === 'id' ? 'Urungkan' : 'Undo'} · {lastApplied.stats.changesCount}
          </span>
        </button>
      )}

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px] sm:bg-transparent sm:backdrop-blur-none"
            onClick={() => setOpen(false)}
          />
          <div
            className="fixed inset-x-3 bottom-3 z-50 rounded-2xl border border-slate-700 bg-[#0E172A] p-3 shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[320px] sm:rounded-xl"
            role="menu"
          >
            <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                <span>
                  {lang === 'id'
                    ? 'Preset Starting XI & Cadangan'
                    : 'Starting XI & Bench Presets'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label={lang === 'id' ? 'Tutup menu' : 'Close menu'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {QUICK_PICK_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePick(preset.id)}
                  className="flex min-h-[46px] flex-col items-start rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-2 text-left transition-colors hover:border-slate-600 hover:bg-slate-900"
                >
                  <span className="text-xs font-semibold text-white">
                    {lang === 'id' ? preset.labelId : preset.labelEn}
                  </span>
                  <span className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    {lang === 'id' ? preset.descId : preset.descEn}
                  </span>
                </button>
              ))}
            </div>

            <p className="mt-2.5 flex items-center gap-1.5 border-t border-slate-800 pt-2 text-[10px] text-slate-400">
              <RotateCcw className="h-3 w-3 shrink-0 text-slate-500" />
              {lang === 'id'
                ? 'Otomatis menghindari pemain cedera/skorsing & mematuhi kuota asing.'
                : 'Skips injured/suspended players & respects foreign quota.'}
            </p>
          </div>
        </>
      )}
    </div>
  );
};
