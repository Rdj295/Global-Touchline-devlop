import React, { useMemo } from 'react';
import { Flame, Trophy } from 'lucide-react';
import { Club, Fixture, Language, StandingEntry } from '../../types/game';
import { ClubBadge } from '../ClubBadge';

interface StandingRow extends StandingEntry {
  club?: Club;
}

interface TitleRaceTrackerProps {
  standingsRows: StandingRow[];
  leagueFixtures: Fixture[];
  clubs: Record<string, Club>;
  userClubId: string;
  lang: Language;
  onInspectClub?: (clubId: string) => void;
}

export const TitleRaceTracker: React.FC<TitleRaceTrackerProps> = ({
  standingsRows,
  leagueFixtures,
  clubs,
  userClubId,
  lang,
  onInspectClub,
}) => {
  const rankMap = useMemo(() => {
    const map = new Map<string, number>();
    standingsRows.forEach((row, idx) => map.set(row.clubId, idx + 1));
    return map;
  }, [standingsRows]);

  const unplayedByClub = useMemo(() => {
    const map = new Map<string, Fixture[]>();
    const pending = leagueFixtures
      .filter((f) => !f.played)
      .sort((a, b) => a.week - b.week || a.date.localeCompare(b.date));
    for (const f of pending) {
      if (!map.has(f.homeClubId)) map.set(f.homeClubId, []);
      if (!map.has(f.awayClubId)) map.set(f.awayClubId, []);
      map.get(f.homeClubId)!.push(f);
      map.get(f.awayClubId)!.push(f);
    }
    return map;
  }, [leagueFixtures]);

  const playedByClub = useMemo(() => {
    const map = new Map<string, Array<'W' | 'D' | 'L'>>();
    const completed = leagueFixtures
      .filter((f) => f.played && typeof f.homeGoals === 'number' && typeof f.awayGoals === 'number')
      .sort((a, b) => a.week - b.week || a.date.localeCompare(b.date));
    for (const f of completed) {
      const hg = f.homeGoals ?? 0;
      const ag = f.awayGoals ?? 0;
      const hRes: 'W' | 'D' | 'L' = hg > ag ? 'W' : hg < ag ? 'L' : 'D';
      const aRes: 'W' | 'D' | 'L' = ag > hg ? 'W' : ag < hg ? 'L' : 'D';
      if (!map.has(f.homeClubId)) map.set(f.homeClubId, []);
      if (!map.has(f.awayClubId)) map.set(f.awayClubId, []);
      map.get(f.homeClubId)!.push(hRes);
      map.get(f.awayClubId)!.push(aRes);
    }
    return map;
  }, [leagueFixtures]);

  if (standingsRows.length < 2) return null;

  const leader = standingsRows[0];
  const runnerUp = standingsRows[1];
  const totalTeams = standingsRows.length;
  const maxRemaining = standingsRows.reduce(
    (m, r) => Math.max(m, unplayedByClub.get(r.clubId)?.length ?? 0),
    0,
  );
  const userIdx = standingsRows.findIndex((r) => r.clubId === userClubId);
  const gapTopTwo = leader.points - runnerUp.points;
  const isClinched =
    maxRemaining === 0 ||
    gapTopTwo > (unplayedByClub.get(runnerUp.clubId)?.length ?? maxRemaining) * 3;
  const isTightRace = !isClinched && gapTopTwo <= 4 && leader.played >= 3;

  const displayRows: Array<{ row: StandingRow; rank: number; isUserExtra?: boolean }> = standingsRows
    .slice(0, 4)
    .map((row, idx) => ({ row, rank: idx + 1 }));

  if (userIdx >= 4) {
    displayRows.push({
      row: standingsRows[userIdx],
      rank: userIdx + 1,
      isUserExtra: true,
    });
  }

  const getDifficultyTone = (oppRank: number) => {
    const ratio = oppRank / Math.max(1, totalTeams);
    if (ratio <= 0.34) return 'bg-rose-500/85 border-rose-400/60';
    if (ratio <= 0.67) return 'bg-amber-400/85 border-amber-300/60';
    return 'bg-emerald-500/85 border-emerald-400/60';
  };

  const getFormTone = (res: 'W' | 'D' | 'L') => {
    if (res === 'W') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    if (res === 'D') return 'bg-slate-700/60 text-slate-300 border-slate-600/60';
    return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  };

  const getFormLetter = (res: 'W' | 'D' | 'L') => {
    if (lang === 'id') {
      if (res === 'W') return 'M';
      if (res === 'D') return 'S';
      return 'K';
    }
    return res;
  };

  const headlineNote = isClinched
    ? lang === 'id'
      ? `${leader.club?.shortName ?? ''} mengunci gelar juara`
      : `${leader.club?.shortName ?? ''} clinched the title`
    : gapTopTwo === 0
    ? lang === 'id'
      ? 'Sama poin di puncak klasemen'
      : 'Level on points at the top'
    : lang === 'id'
    ? `Selisih ${gapTopTwo} poin di puncak`
    : `${gapTopTwo} pt gap at the top`;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0E172A]">
      <div
        className={`h-[2px] w-full ${
          isClinched
            ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-transparent'
            : isTightRace
            ? 'bg-gradient-to-r from-emerald-400 via-sky-400 to-transparent'
            : 'bg-gradient-to-r from-sky-500/80 via-slate-600/40 to-transparent'
        }`}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0A1222] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          {isTightRace ? (
            <Flame className="h-4 w-4 text-amber-400" />
          ) : (
            <Trophy className="h-4 w-4 text-[#10B981]" />
          )}
          <div>
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-white">
              {lang === 'id' ? 'Perburuan Gelar Juara' : 'Title Race Tracker'}
            </h3>
            <p className="text-[11px] text-slate-400">{headlineNote}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-medium text-slate-400">
          <span className="font-mono tabular-nums text-slate-300">
            {maxRemaining > 0
              ? lang === 'id'
                ? `Sisa maks. ${maxRemaining} laga`
                : `Up to ${maxRemaining} left`
              : lang === 'id'
              ? 'Musim Selesai'
              : 'Season Complete'}
          </span>
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-rose-500/85" />
            {lang === 'id' ? 'Berat' : 'Hard'}
            <span className="ml-1 h-2 w-2 rounded-full bg-amber-400/85" />
            {lang === 'id' ? 'Sedang' : 'Med'}
            <span className="ml-1 h-2 w-2 rounded-full bg-emerald-500/85" />
            {lang === 'id' ? 'Ringan' : 'Easy'}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[520px] divide-y divide-slate-800/60">
          {displayRows.map(({ row, rank, isUserExtra }) => {
            const club = row.club ?? clubs[row.clubId];
            if (!club) return null;
            const isUser = row.clubId === userClubId;
            const gap = leader.points - row.points;
            const gd = row.gf - row.ga;
            const remaining = unplayedByClub.get(row.clubId) ?? [];
            const nextThree = remaining.slice(0, 3);
            const formRaw =
              row.form && row.form.length > 0 ? row.form : playedByClub.get(row.clubId) ?? [];
            const formList = formRaw.slice(-5);

            return (
              <div
                key={row.clubId}
                className={`grid grid-cols-[28px_minmax(130px,1.2fr)_66px_54px_54px_118px_72px] items-center gap-2 px-3.5 py-2 text-xs transition-colors ${
                  isUserExtra ? 'border-t border-dashed border-sky-500/40' : ''
                } ${isUser ? 'bg-[#1d63dc]/20' : 'hover:bg-[#152238]/55'}`}
              >
                <span
                  className={`text-center font-mono font-bold tabular-nums ${
                    rank === 1
                      ? 'text-amber-300'
                      : rank <= 4
                      ? 'text-emerald-400'
                      : 'text-slate-300'
                  }`}
                >
                  {rank}
                </span>

                <button
                  type="button"
                  onClick={() => onInspectClub?.(club.id)}
                  className="flex min-w-0 items-center gap-2 text-left hover:opacity-90"
                >
                  <ClubBadge
                    shortName={club.shortName}
                    primaryColor={club.primaryColor}
                    secondaryColor={club.secondaryColor}
                    size={22}
                  />
                  <span className="truncate font-display text-xs font-semibold text-white">
                    {club.shortName}
                  </span>
                </button>

                <div className="flex items-baseline justify-end gap-1.5 font-mono tabular-nums">
                  <span className="font-bold text-white">{row.points}</span>
                  <span
                    className={`text-[10px] ${
                      gap === 0 ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {gap === 0 ? (lang === 'id' ? 'Pim' : 'Lead') : `-${gap}`}
                  </span>
                </div>

                <span
                  className={`text-center font-mono text-[11px] tabular-nums ${
                    gd > 0 ? 'text-emerald-400' : gd < 0 ? 'text-rose-400' : 'text-slate-400'
                  }`}
                >
                  {gd > 0 ? `+${gd}` : gd}
                </span>

                <span className="text-center font-mono text-[10px] tabular-nums text-slate-400">
                  {remaining.length} {lang === 'id' ? 'sisa' : 'rem'}
                </span>

                <div className="flex items-center justify-center gap-1">
                  {formList.length === 0 ? (
                    <span className="text-[10px] text-slate-500">—</span>
                  ) : (
                    formList.map((res, i) => (
                      <span
                        key={i}
                        className={`flex h-4 w-4 items-center justify-center rounded border font-mono text-[9px] font-bold ${getFormTone(
                          res,
                        )}`}
                      >
                        {getFormLetter(res)}
                      </span>
                    ))
                  )}
                </div>

                <div className="flex items-center justify-end gap-1.5">
                  {nextThree.length === 0 ? (
                    <span className="text-[10px] text-slate-500">—</span>
                  ) : (
                    nextThree.map((fix) => {
                      const isHome = fix.homeClubId === row.clubId;
                      const oppId = isHome ? fix.awayClubId : fix.homeClubId;
                      const opp = clubs[oppId];
                      const oppRank = rankMap.get(oppId) ?? Math.ceil(totalTeams / 2);
                      const label = `${isHome ? 'H' : 'A'} vs ${opp?.shortName ?? oppId} (#${oppRank})`;
                      return (
                        <span
                          key={fix.id}
                          title={label}
                          className={`h-2.5 w-2.5 rounded-full border ${getDifficultyTone(oppRank)}`}
                        />
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
