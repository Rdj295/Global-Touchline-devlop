import React from 'react';
import type { CareerState, Language, StandingEntry } from '../../types/game';

export type MatchFormCode = 'W' | 'D' | 'L';

export function computeClubRecentForm(
  career: CareerState,
  clubId: string,
  limit = 5,
): MatchFormCode[] {
  const results: MatchFormCode[] = [];
  const records = career.matchRecords ?? [];
  for (let i = records.length - 1; i >= 0 && results.length < limit; i -= 1) {
    const m = records[i];
    if (m.homeClubId !== clubId && m.awayClubId !== clubId) continue;
    const isHome = m.homeClubId === clubId;
    const gf = isHome ? m.homeGoals : m.awayGoals;
    const ga = isHome ? m.awayGoals : m.homeGoals;
    results.push(gf > ga ? 'W' : gf < ga ? 'L' : 'D');
  }
  return results.reverse();
}

export const FormDotsStrip: React.FC<{ form: MatchFormCode[]; lang: Language }> = ({
  form,
  lang,
}) => {
  if (form.length === 0) return null;
  const label = form
    .map((r) =>
      r === 'W'
        ? lang === 'id'
          ? 'M'
          : 'W'
        : r === 'D'
        ? 'S'
        : lang === 'id'
        ? 'K'
        : 'L',
    )
    .join('-');
  return (
    <span
      title={`${lang === 'id' ? 'Performa' : 'Form'}: ${label}`}
      className="inline-flex shrink-0 items-center gap-0.5"
    >
      {form.map((res, idx) => (
        <span
          key={idx}
          className={`h-1.5 w-1.5 rounded-full ${
            res === 'W'
              ? 'bg-emerald-400'
              : res === 'D'
              ? 'bg-amber-400'
              : 'bg-rose-400'
          }`}
        />
      ))}
    </span>
  );
};

interface LeagueGapSummaryStripProps {
  table: Array<StandingEntry & { clubId: string }>;
  userClubId: string;
  topSpots: number;
  relegationSpots: number;
  lang: Language;
}

export const LeagueGapSummaryStrip: React.FC<LeagueGapSummaryStripProps> = ({
  table,
  userClubId,
  topSpots,
  relegationSpots,
  lang,
}) => {
  const userIdx = table.findIndex((r) => r.clubId === userClubId);
  if (userIdx === -1 || table.length < 4) return null;

  const userPts = table[userIdx].points;
  const leaderPts = table[0].points;
  const runnerUpPts = table[1]?.points ?? leaderPts;
  const topEdgeIdx = Math.max(0, Math.min(table.length - 1, topSpots - 1));
  const topEdgePts = table[topEdgeIdx].points;
  const dropStartIdx = Math.max(1, table.length - Math.max(1, relegationSpots));
  const dropEdgePts = table[dropStartIdx].points;

  const leadDiff = userIdx === 0 ? userPts - runnerUpPts : userPts - leaderPts;
  const dropDiff = userPts - dropEdgePts;
  const zoneDiff = userIdx >= topSpots ? userPts - topEdgePts : null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800/80 bg-[#0A1222] px-2.5 py-1.5 font-mono text-[10px] tabular-nums">
      <span
        className={`rounded border px-1.5 py-0.5 font-semibold ${
          userIdx === 0
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            : 'border-sky-500/35 bg-sky-500/10 text-sky-200'
        }`}
      >
        {userIdx === 0
          ? `${lang === 'id' ? 'Puncak' : 'Lead'} +${leadDiff}`
          : `${lang === 'id' ? 'Ke #1' : 'To #1'} ${leadDiff}`}
      </span>
      {zoneDiff !== null && topSpots > 1 && (
        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-200">
          {lang === 'id' ? `Zona Top ${topSpots}` : `Top ${topSpots}`}: {zoneDiff}
        </span>
      )}
      {relegationSpots > 0 && table.length > 6 && (
        <span
          className={`rounded border px-1.5 py-0.5 font-semibold ${
            dropDiff <= 0
              ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
              : dropDiff <= 4
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
              : 'border-slate-700 bg-slate-900 text-slate-300'
          }`}
        >
          {dropDiff > 0
            ? `${lang === 'id' ? 'Aman' : 'Drop'} +${dropDiff}`
            : `${lang === 'id' ? 'Zona Merah' : 'DZ'} ${dropDiff}`}
        </span>
      )}
    </div>
  );
};
