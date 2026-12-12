import React, { useMemo } from 'react';
import {
  CareerState,
  Language,
  Player,
  YouthCompetitionId,
  YouthMatch,
} from '../types/game';
import { getEligibleYouthSquadForClub } from '../engine/youthCompetitionsEngine';
import { Check, Trophy, X } from 'lucide-react';

interface YouthMatchLiveModalProps {
  career: CareerState;
  compId: YouthCompetitionId;
  match: YouthMatch;
  lang: Language;
  customTitleId?: string;
  customTitleEn?: string;
  onComplete: (result: {
    homeGoals: number;
    awayGoals: number;
    scorers: Array<{ playerId: string; playerName: string; clubId: string; minute: number }>;
    penaltyWinnerId?: string;
    userManaged: boolean;
    motm?: { playerId: string; playerName: string; rating: number };
  }) => void;
  onClose: () => void;
}

const COMP_TITLES: Record<YouthCompetitionId, { id: string; en: string }> = {
  EPA_U20: { id: 'Liga Akademi U-20', en: 'Academy League U-20' },
  EPA_U18: { id: 'Liga Akademi U-18', en: 'Academy League U-18' },
  SOERATIN_U17: { id: 'Piala Akademi U-17', en: 'Academy Cup U-17' },
};

export const YouthMatchLiveModal: React.FC<YouthMatchLiveModalProps> = ({
  career,
  compId,
  match,
  lang,
  customTitleId,
  customTitleEn,
  onComplete,
  onClose,
}) => {
  const isId = lang === 'id';
  const homeClub = career.clubs[match.homeClubId];
  const awayClub = career.clubs[match.awayClubId];
  const title = isId
    ? customTitleId ?? COMP_TITLES[compId].id
    : customTitleEn ?? COMP_TITLES[compId].en;

  // Fast, synchronous youth match report (zero setInterval timers)
  const report = useMemo(() => {
    const buildSafeSquad = (clubId: string): Player[] => {
      const base = getEligibleYouthSquadForClub(career, clubId, compId);
      if (base.length >= 11) return base;
      const used = new Set(base.map((p) => p.id));
      const reserves = Object.values(career.players)
        .filter((p) => p.clubId === clubId && !used.has(p.id) && p.injuryDays === 0)
        .sort((a, b) => a.age - b.age || b.ca - a.ca)
        .slice(0, Math.max(0, 14 - base.length));
      return [...base, ...reserves];
    };

    const homeSquad = buildSafeSquad(match.homeClubId);
    const awaySquad = buildSafeSquad(match.awayClubId);

    const homeRating =
      homeSquad.slice(0, 11).reduce((s, p) => s + p.ca, 0) /
        Math.max(1, Math.min(11, homeSquad.length)) +
      (homeClub?.finances.academyLevel ?? 10) * 0.45 +
      1.8;
    const awayRating =
      awaySquad.slice(0, 11).reduce((s, p) => s + p.ca, 0) /
        Math.max(1, Math.min(11, awaySquad.length)) +
      (awayClub?.finances.academyLevel ?? 10) * 0.45;

    const diff = (homeRating - awayRating) * 0.045;
    const expectedHome = Math.max(0.35, Math.min(3.4, 1.45 + diff + (Math.random() - 0.45) * 0.9));
    const expectedAway = Math.max(0.3, Math.min(3.2, 1.25 - diff + (Math.random() - 0.45) * 0.9));

    const sampleGoals = (lam: number) => {
      const L = Math.exp(-lam);
      let k = 0;
      let p = 1;
      do {
        k++;
        p *= Math.random();
      } while (p > L && k < 7);
      return Math.max(0, k - 1);
    };

    const homeGoals = sampleGoals(expectedHome);
    const awayGoals = sampleGoals(expectedAway);
    const homePoss = Math.max(38, Math.min(62, Math.round(50 + (homeRating - awayRating) * 0.9)));

    const pickScorer = (clubId: string, squad: Player[]) => {
      const outfield = squad.slice(0, 11).filter((p) => p.position !== 'GK');
      const attackers = outfield.filter(
        (p) => p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'AM',
      );
      const pool = attackers.length > 0 ? attackers : outfield.length > 0 ? outfield : squad;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      return {
        playerId: chosen?.id ?? `yth_${clubId}`,
        playerName: chosen?.name ?? `${career.clubs[clubId]?.shortName ?? 'YTH'} #9`,
        clubId,
      };
    };

    const scorers: Array<{ playerId: string; playerName: string; clubId: string; minute: number }> = [];
    for (let i = 0; i < homeGoals; i++) {
      scorers.push({
        ...pickScorer(match.homeClubId, homeSquad),
        minute: Math.max(4, Math.min(89, Math.round(6 + Math.random() * 82))),
      });
    }
    for (let i = 0; i < awayGoals; i++) {
      scorers.push({
        ...pickScorer(match.awayClubId, awaySquad),
        minute: Math.max(4, Math.min(89, Math.round(6 + Math.random() * 82))),
      });
    }
    scorers.sort((a, b) => a.minute - b.minute);

    const penaltyWinnerId =
      match.stage !== 'GROUP' && homeGoals === awayGoals
        ? Math.random() < 0.52
          ? match.homeClubId
          : match.awayClubId
        : undefined;

    const goalTallies = new Map<string, { name: string; goals: number }>();
    scorers.forEach((sc) => {
      const prev = goalTallies.get(sc.playerId);
      goalTallies.set(sc.playerId, { name: sc.playerName, goals: (prev?.goals ?? 0) + 1 });
    });
    let topScorer: { playerId: string; playerName: string; goals: number } | undefined;
    goalTallies.forEach((v, k) => {
      if (!topScorer || v.goals > topScorer.goals) {
        topScorer = { playerId: k, playerName: v.name, goals: v.goals };
      }
    });
    const fallbackPool = homeGoals >= awayGoals ? homeSquad : awaySquad;
    const motm = topScorer
      ? {
          playerId: topScorer.playerId,
          playerName: topScorer.playerName,
          rating: Math.min(9.4, Number((7.5 + topScorer.goals * 0.55).toFixed(1))),
        }
      : fallbackPool[0]
      ? { playerId: fallbackPool[0].id, playerName: fallbackPool[0].name, rating: 7.4 }
      : undefined;

    return {
      homeGoals,
      awayGoals,
      homeXg: Number(Math.max(0.2, expectedHome + (homeGoals - expectedHome) * 0.35).toFixed(2)),
      awayXg: Number(Math.max(0.2, expectedAway + (awayGoals - expectedAway) * 0.35).toFixed(2)),
      homePoss,
      scorers,
      penaltyWinnerId,
      motm,
    };
  }, [career, compId, match.id, match.homeClubId, match.awayClubId, match.stage, homeClub, awayClub]);

  const handleConfirm = () => {
    onComplete({
      homeGoals: report.homeGoals,
      awayGoals: report.awayGoals,
      scorers: report.scorers,
      penaltyWinnerId: report.penaltyWinnerId,
      userManaged: true,
      motm: report.motm,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#0A1222] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2 min-w-0 text-xs">
            <Trophy className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="truncate font-semibold text-white">
              {title} · {match.roundLabel}
            </span>
            <span className="font-mono text-slate-400 tabular-nums shrink-0">{match.date}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Final Score Summary */}
        <div className="border-b border-slate-800 bg-[#0A1222]/60 px-4 py-4 sm:px-6 sm:py-5">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-4">
            <div className="text-right min-w-0">
              <div className="truncate text-sm font-bold text-white sm:text-base">
                {homeClub?.name ?? match.homeClubId}
              </div>
              <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">
                xG {report.homeXg.toFixed(2)} · {report.homePoss}%
              </div>
            </div>

            <div className="flex flex-col items-center px-3">
              <div className="font-mono text-3xl font-bold tabular-nums text-white">
                {report.homeGoals} - {report.awayGoals}
              </div>
              <div className="mt-1 font-mono text-[11px] font-semibold text-emerald-400">
                {report.penaltyWinnerId
                  ? `${isId ? 'PEN' : 'PENS'}: ${career.clubs[report.penaltyWinnerId]?.shortName}`
                  : isId
                  ? 'LAPORAN PENUH (FT)'
                  : 'FULL-TIME REPORT'}
              </div>
            </div>

            <div className="text-left min-w-0">
              <div className="truncate text-sm font-bold text-white sm:text-base">
                {awayClub?.name ?? match.awayClubId}
              </div>
              <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">
                xG {report.awayXg.toFixed(2)} · {100 - report.homePoss}%
              </div>
            </div>
          </div>
        </div>

        {/* Text-Summary Report Body */}
        <div className="space-y-4 p-5">
          {/* Goalscorers Timeline */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-300">
              {isId ? 'Ringkasan Gol' : 'Goal Summary'}
            </div>
            {report.scorers.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3.5 py-2.5 text-xs text-slate-400">
                {isId
                  ? 'Pertandingan ketat berakhir tanpa gol dalam 90 menit.'
                  : 'A tight tactical battle ended goalless after 90 minutes.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0A1222]">
                {report.scorers.map((sc, idx) => (
                  <div
                    key={`${sc.playerId}_${sc.minute}_${idx}`}
                    className="flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 font-mono font-semibold tabular-nums text-emerald-400">
                        {sc.minute}&apos;
                      </span>
                      <span className="truncate font-medium text-white">{sc.playerName}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {career.clubs[sc.clubId]?.shortName ?? ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Standout Youth Prospect (MOTM) */}
          {report.motm && (
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0A1222] px-4 py-3 text-xs">
              <div>
                <div className="text-slate-400">
                  {isId ? 'Pemain Akademi Terbaik (MOTM)' : 'Standout Youth Performer (MOTM)'}
                </div>
                <div className="mt-0.5 font-semibold text-white">{report.motm.playerName}</div>
              </div>
              <span className="font-mono text-base font-bold tabular-nums text-amber-300">
                {report.motm.rating.toFixed(1)}
              </span>
            </div>
          )}
        </div>
        </div>

        {/* Footer Confirm */}
        <div className="flex shrink-0 items-center justify-end border-t border-slate-800 bg-[#0E172A] px-4 py-3 sm:px-5 sm:py-3.5">
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Check className="h-4 w-4" />
            {isId ? 'Konfirmasi Hasil & Kembali' : 'Confirm Result & Return'}
          </button>
        </div>
      </div>
    </div>
  );
};
