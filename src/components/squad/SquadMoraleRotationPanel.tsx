import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Heart,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { CareerState, Language, Player } from '../../types/game';
import { getPositionSuitability } from '../../data/formations';

interface SquadMoraleRotationPanelProps {
  career: CareerState;
  lang: Language;
  seniorPlayers: Player[];
  onInspectPlayer: (player: Player) => void;
  onOpenDynamicsTab: () => void;
  onRotateSwaps?: (swaps: Array<{ slotIndex: number; playerId: string }>) => void;
}

export const SquadMoraleRotationPanel: React.FC<SquadMoraleRotationPanelProps> = ({
  career,
  lang,
  seniorPlayers,
  onInspectPlayer,
  onOpenDynamicsTab,
  onRotateSwaps,
}) => {
  const [trayExpanded, setTrayExpanded] = useState(false);
  const [rotatedMsg, setRotatedMsg] = useState<string | null>(null);

  const userClub = career.clubs[career.userClubId];

  const stats = useMemo(() => {
    const avgMorale =
      seniorPlayers.length > 0
        ? Math.round(seniorPlayers.reduce((s, p) => s + p.morale, 0) / seniorPlayers.length)
        : 70;
    const unhappy = seniorPlayers.filter((p) => p.morale < 55);
    const activePromises = (career.playerPromises ?? []).filter(
      (pr) => pr.status === 'ACTIVE' && Boolean(career.players[pr.playerId]),
    );

    const slots = userClub?.tactics?.slots ?? [];
    const xiSet = new Set(slots.map((s) => s.playerId).filter(Boolean) as string[]);
    const availableBackups = seniorPlayers.filter(
      (p) =>
        !xiSet.has(p.id) &&
        p.injuryDays === 0 &&
        (p.suspendedMatches ?? 0) === 0 &&
        !p.onInternationalDuty &&
        p.fitness >= 80,
    );

    const usedReplacementIds = new Set<string>();
    const rotationSuggestions: Array<{
      slotIndex: number;
      position: string;
      outPlayer: Player;
      inPlayer: Player;
      reason: 'FATIGUE' | 'MORALE';
    }> = [];

    for (const slot of slots) {
      if (!slot.playerId) continue;
      const starter = career.players[slot.playerId];
      if (!starter || starter.injuryDays > 0 || (starter.suspendedMatches ?? 0) > 0) continue;
      const isTired = starter.fitness < 82;
      const isUnhappy = starter.morale < 52;
      if (!isTired && !isUnhappy) continue;

      let bestSub: Player | null = null;
      let bestScore = -1;
      for (const cand of availableBackups) {
        if (usedReplacementIds.has(cand.id)) continue;
        if (slot.position === 'GK' && cand.position !== 'GK') continue;
        if (slot.position !== 'GK' && cand.position === 'GK') continue;
        const suit = getPositionSuitability(cand.position, cand.secondaryPositions, slot.position);
        const score = suit * 50 + cand.ca * 0.45 + cand.fitness * 0.25 + cand.morale * 0.1;
        if (score > bestScore) {
          bestScore = score;
          bestSub = cand;
        }
      }

      if (bestSub) {
        usedReplacementIds.add(bestSub.id);
        rotationSuggestions.push({
          slotIndex: slot.slotIndex,
          position: slot.position,
          outPlayer: starter,
          inPlayer: bestSub,
          reason: isTired ? 'FATIGUE' : 'MORALE',
        });
      }
    }

    const tiredStarters = slots
      .map((s) => (s.playerId ? career.players[s.playerId] : null))
      .filter((p): p is Player => Boolean(p && p.fitness < 82 && p.injuryDays === 0));

    return {
      avgMorale,
      unhappy,
      activePromises,
      tiredStarters,
      rotationSuggestions,
    };
  }, [seniorPlayers, career.playerPromises, career.players, userClub]);

  const handleSwap = (slotIndex: number, outName: string, inPlayer: Player) => {
    if (!onRotateSwaps) return;
    onRotateSwaps([{ slotIndex, playerId: inPlayer.id }]);
    setRotatedMsg(
      lang === 'id'
        ? `${inPlayer.name} masuk menggantikan ${outName} di Starting XI.`
        : `${inPlayer.name} rotated in for ${outName} in the Starting XI.`,
    );
    window.setTimeout(() => setRotatedMsg(null), 2800);
  };

  const handleRotateAll = () => {
    if (!onRotateSwaps || stats.rotationSuggestions.length === 0) return;
    onRotateSwaps(
      stats.rotationSuggestions.map((s) => ({ slotIndex: s.slotIndex, playerId: s.inPlayer.id })),
    );
    setRotatedMsg(
      lang === 'id'
        ? `${stats.rotationSuggestions.length} pemain inti dirotasi otomatis.`
        : `${stats.rotationSuggestions.length} starters rotated automatically.`,
    );
    window.setTimeout(() => setRotatedMsg(null), 2800);
  };

  const moraleTone =
    stats.avgMorale >= 72
      ? 'text-emerald-300'
      : stats.avgMorale >= 55
      ? 'text-amber-300'
      : 'text-rose-300';

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0E172A] px-3 py-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-1.5">
            <Heart className={`h-3.5 w-3.5 ${moraleTone}`} />
            <span className="text-[11px] text-slate-400">
              {lang === 'id' ? 'Moral Skuad' : 'Squad Morale'}:
            </span>
            <span className={`font-mono font-bold tabular-nums ${moraleTone}`}>
              {stats.avgMorale}%
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenDynamicsTab}
            className="flex items-center gap-1.5 text-[11px] text-slate-300 transition-colors hover:text-white"
          >
            <AlertTriangle
              className={`h-3.5 w-3.5 ${
                stats.unhappy.length > 0 ? 'text-rose-400' : 'text-slate-500'
              }`}
            />
            <span>{lang === 'id' ? 'Tidak Puas' : 'Unhappy'}:</span>
            <span
              className={`font-mono font-bold tabular-nums ${
                stats.unhappy.length > 0 ? 'text-rose-300' : 'text-slate-400'
              }`}
            >
              {stats.unhappy.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenDynamicsTab}
            className="flex items-center gap-1.5 text-[11px] text-slate-300 transition-colors hover:text-white"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>{lang === 'id' ? 'Janji Aktif' : 'Active Promises'}:</span>
            <span className="font-mono font-bold text-[#38BDF8] tabular-nums">
              {stats.activePromises.length}
            </span>
          </button>

          <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
            <Sparkles
              className={`h-3.5 w-3.5 ${
                stats.tiredStarters.length > 0 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            />
            <span>{lang === 'id' ? 'Risiko Lelah XI' : 'Fatigue Risk XI'}:</span>
            <span
              className={`font-mono font-bold tabular-nums ${
                stats.tiredStarters.length > 0 ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {stats.tiredStarters.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {stats.rotationSuggestions.length > 0 && (
            <button
              type="button"
              onClick={() => setTrayExpanded((prev) => !prev)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 font-display text-[10.5px] font-bold tracking-wider text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3 w-3" />
              <span>
                {trayExpanded
                  ? lang === 'id'
                    ? 'Tutup Rotasi'
                    : 'Hide Rotation'
                  : lang === 'id'
                  ? `Rencana Rotasi (${stats.rotationSuggestions.length})`
                  : `Rotation Plan (${stats.rotationSuggestions.length})`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenDynamicsTab}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 font-display text-[10.5px] font-semibold tracking-wider text-slate-200 transition-colors hover:border-[#38BDF8] hover:text-white whitespace-nowrap"
          >
            <span>{lang === 'id' ? 'Ruang Ganti & Janji' : 'Dressing Room'}</span>
          </button>
        </div>
      </div>

      {rotatedMsg && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{rotatedMsg}</span>
        </div>
      )}

      {trayExpanded && stats.rotationSuggestions.length > 0 && (
        <div className="mt-2.5 border-t border-slate-800/80 pt-2.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {lang === 'id'
                ? 'Saran Rotasi Laga Berikutnya (Starter Lelah / Kurang Senang → Pengganti Segar)'
                : 'Next-Match Rotation Suggestions (Tired / Unhappy Starters → Fresh Replacements)'}
            </span>
            {onRotateSwaps && stats.rotationSuggestions.length > 1 && (
              <button
                type="button"
                onClick={handleRotateAll}
                className="rounded-md bg-emerald-600 px-2.5 py-1 font-display text-[10px] font-bold text-white transition-colors hover:bg-emerald-500 whitespace-nowrap"
              >
                {lang === 'id' ? 'Rotasi Semua' : 'Rotate All'}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {stats.rotationSuggestions.slice(0, 4).map((item) => (
              <div
                key={`${item.slotIndex}-${item.outPlayer.id}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-300">
                      {item.position}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(item.outPlayer)}
                      className="truncate font-semibold text-rose-200 hover:underline"
                    >
                      {item.outPlayer.name}
                    </button>
                    <span className="shrink-0 font-mono text-[10px] text-amber-300 tabular-nums">
                      ({Math.round(item.outPlayer.fitness)}%)
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span>→</span>
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(item.inPlayer)}
                      className="truncate font-semibold text-emerald-300 hover:underline"
                    >
                      {item.inPlayer.name}
                    </button>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                      {Math.round(item.inPlayer.fitness)}% · OVR {item.inPlayer.ca}
                    </span>
                  </div>
                </div>
                {onRotateSwaps && (
                  <button
                    type="button"
                    onClick={() => handleSwap(item.slotIndex, item.outPlayer.name, item.inPlayer)}
                    className="shrink-0 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 font-display text-[10px] font-bold text-emerald-300 transition-colors hover:bg-emerald-500 hover:text-slate-950 whitespace-nowrap"
                  >
                    {lang === 'id' ? 'Rotasi' : 'Rotate'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
