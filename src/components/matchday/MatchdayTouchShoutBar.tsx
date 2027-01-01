import React, { useState } from 'react';
import { Flame, Megaphone } from 'lucide-react';
import type { Language } from '../../types/game';
import type { ShoutType } from '../../engine/match2DEngine';
import { SHOUT_OPTIONS } from './matchdayConstants';

interface MatchdayTouchShoutBarProps {
  lang: Language;
  disabled: boolean;
  cooldownMin: number;
  homeDangerousCount: number;
  awayDangerousCount: number;
  homeColor: string;
  awayColor: string;
  homeShortName: string;
  awayShortName: string;
  onApplyShout: (shout: ShoutType) => void;
}

export const MatchdayTouchShoutBar: React.FC<MatchdayTouchShoutBarProps> = ({
  lang,
  disabled,
  cooldownMin,
  homeDangerousCount,
  awayDangerousCount,
  homeColor,
  awayColor,
  homeShortName,
  awayShortName,
  onApplyShout,
}) => {
  const [lastTriggered, setLastTriggered] = useState<string | null>(null);
  const totalDanger = Math.max(1, homeDangerousCount + awayDangerousCount);
  const homeMomPct =
    homeDangerousCount === 0 && awayDangerousCount === 0
      ? 50
      : Math.round((homeDangerousCount / totalDanger) * 100);
  const onCooldown = cooldownMin > 0;
  const isBlocked = disabled || onCooldown;

  const handleTap = (shout: ShoutType, label: string) => {
    if (isBlocked) return;
    onApplyShout(shout);
    setLastTriggered(label);
    window.setTimeout(() => {
      setLastTriggered((cur) => (cur === label ? null : cur));
    }, 2600);
  };

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-slate-800/90 bg-[#0B1426] px-3 py-2">
      {/* Compact Momentum Comparison Strip */}
      <div className="flex items-center gap-2 text-[10.5px]">
        <span className="flex shrink-0 items-center gap-1 font-display font-bold uppercase tracking-wider text-slate-400">
          <Flame className="h-3 w-3 text-amber-400" />
          <span className="hidden xs:inline">{lang === 'id' ? 'MOMENTUM' : 'MOMENTUM'}</span>
        </span>
        <span className="shrink-0 font-mono font-bold text-slate-200 tabular-nums">
          {homeShortName} {homeDangerousCount}
        </span>
        <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${homeMomPct}%`,
              backgroundColor: homeColor || '#1d63dc',
            }}
          />
          <div
            className="h-full flex-1 transition-all duration-300"
            style={{ backgroundColor: awayColor || '#F59E0B' }}
          />
        </div>
        <span className="shrink-0 font-mono font-bold text-slate-200 tabular-nums">
          {awayDangerousCount} {awayShortName}
        </span>
      </div>

      {/* 1-Tap Portrait-Mobile Touch Shouts */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <span className="flex shrink-0 items-center gap-1 pr-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-400 whitespace-nowrap">
          <Megaphone className={`h-3 w-3 ${onCooldown ? 'text-slate-500' : 'text-[#38BDF8]'}`} />
          {onCooldown
            ? `${cooldownMin}'`
            : lastTriggered
            ? lastTriggered
            : lang === 'id'
            ? 'TERIAKAN'
            : 'SHOUTS'}
        </span>
        {SHOUT_OPTIONS.map((opt) => {
          const label = lang === 'id' ? opt.labelId : opt.labelEn;
          const isLast = lastTriggered === label;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={isBlocked}
              onClick={() => handleTap(opt.id, label)}
              className={`min-h-[38px] shrink-0 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap active:scale-[0.98] ${
                isLast
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                  : isBlocked
                  ? 'cursor-not-allowed border-slate-800 bg-[#070D1A] text-slate-500'
                  : 'border-slate-700/90 bg-[#070D1A] text-slate-200 hover:border-[#38BDF8]/60 hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
