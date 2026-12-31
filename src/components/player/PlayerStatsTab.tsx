import React from 'react';
import { Trophy } from 'lucide-react';
import type { CareerState, Club, Language, Player } from '../../types/game';
import { getCompetitionLabel } from '../../engine/awardsEngine';
import { getRealLifeHonorsForPlayerName } from '../../data/realLifeAwardsCatalog';

export interface PlayerCareerRow {
  season: number;
  seasonLabel: string;
  clubName: string;
  leagueLabel: string;
  apps: number;
  goals: number;
  assists: number;
  avgRating: number;
  motmCount?: number;
  isCurrent: boolean;
}

export interface PlayerCareerTotals {
  apps: number;
  goals: number;
  assists: number;
  motm: number;
  weightedRat: string;
}

export interface PlayerStatsTabProps {
  player: Player;
  club: Club | null | undefined;
  career: CareerState;
  lang: Language;
  avgRating: string;
  lastClubInfo: { clubName: string; leagueLabel: string } | null;
  combinedCareerRows: PlayerCareerRow[];
  careerTotals: PlayerCareerTotals;
}

const AWARD_NAME_MAP: Record<string, { id: string; en: string }> = {
  BALLON_DOR: { id: "Ballon d'Or", en: "Ballon d'Or" },
  FIFA_THE_BEST: { id: 'FIFA The Best', en: 'FIFA The Best' },
  YASHIN_TROPHY: { id: 'Yashin Trophy', en: 'Yashin Trophy' },
  GOLDEN_BOY: { id: 'Kopa Trophy (U-21)', en: 'Kopa Trophy (U-21)' },
  KOPA_TROPHY: { id: 'Kopa Trophy (U-21)', en: 'Kopa Trophy (U-21)' },
  GOLDEN_BOY_TUTTOSPORT: { id: 'Golden Boy (Tuttosport)', en: 'Golden Boy (Tuttosport)' },
  GERD_MULLER: { id: 'Gerd Müller Trophy', en: 'Gerd Müller Trophy' },
  JOHAN_CRUYFF: { id: 'Johan Cruyff Trophy', en: 'Johan Cruyff Trophy' },
  EUROPEAN_GOLDEN_SHOE: { id: 'European Golden Shoe', en: 'European Golden Shoe' },
  FIFPRO_WORLD_XI: { id: 'FIFPRO World XI', en: 'FIFPRO World XI' },
  UCL_POTY: { id: 'UEFA Champions League POTY', en: 'UEFA Champions League POTY' },
  PUSKAS_AWARD: { id: 'FIFA Puskás Award', en: 'FIFA Puskás Award' },
  UEFA_BEST_PLAYER: { id: 'UEFA Best Player', en: 'UEFA Best Player' },
  AFC_BEST_PLAYER: { id: 'AFC Best Player', en: 'AFC Best Player' },
  CONMEBOL_BEST_PLAYER: { id: 'CONMEBOL Best Player', en: 'CONMEBOL Best Player' },
  TEAM_OF_THE_SEASON: { id: 'Tim Terbaik Musim Ini', en: 'Team of the Season' },
  POTY: { id: 'Pemain Terbaik Musim Ini', en: 'Player of the Season' },
  YOUNG_PLAYER: { id: 'Pemain Muda Terbaik', en: 'Young Player of the Season' },
  POTM: { id: 'Pemain Terbaik Bulanan', en: 'Player of the Month' },
  POTW: { id: 'Pemain Terbaik Mingguan', en: 'Player of the Week' },
  GOLDEN_BOOT: { id: 'Sepatu Emas', en: 'Golden Boot' },
  GOLDEN_GLOVE: { id: 'Sarung Tangan Emas', en: 'Golden Glove' },
  PLAYMAKER: { id: 'Playmaker Terbaik', en: 'Playmaker of the Season' },
  CUP_MVP: { id: 'Pemain Terbaik Piala', en: 'Cup MVP' },
  CUP_TOP_SCORER: { id: 'Top Skor Piala', en: 'Cup Top Scorer' },
  MOTM: { id: 'Man of the Match', en: 'Man of the Match' },
};

export const PlayerStatsTab: React.FC<PlayerStatsTabProps> = ({
  player,
  club,
  career,
  lang,
  avgRating,
  lastClubInfo,
  combinedCareerRows,
  careerTotals,
}) => (
  <div className="space-y-4">
    {/* Current Season KPI Row */}
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
      {[
        { lbl: lang === 'id' ? 'Penampilan' : 'Apps', val: String(player.seasonStats.apps), cls: 'text-white' },
        { lbl: lang === 'id' ? 'Gol' : 'Goals', val: String(player.seasonStats.goals), cls: 'text-[#10B981]' },
        { lbl: 'Assist', val: String(player.seasonStats.assists), cls: 'text-[#38BDF8]' },
        { lbl: lang === 'id' ? 'Rating' : 'Avg Rat', val: avgRating, cls: 'text-amber-300' },
        { lbl: 'xG / xA', val: `${player.seasonStats.xG.toFixed(1)} / ${player.seasonStats.xA.toFixed(1)}`, cls: 'text-slate-200' },
        { lbl: 'MOTM', val: String(player.seasonStats.motmCount), cls: 'text-amber-400' },
        { lbl: lang === 'id' ? 'Kartu K/M' : 'Y / R', val: `${player.seasonStats.yellowCards} / ${player.seasonStats.redCards}`, cls: 'text-slate-300' },
        {
          lbl: player.position === 'GK' || player.position === 'CB' ? (lang === 'id' ? 'Nirbobol' : 'Clean Sh.') : (lang === 'id' ? 'Tekel' : 'Tackles'),
          val: String(player.position === 'GK' || player.position === 'CB' ? player.seasonStats.cleanSheets : player.seasonStats.tacklesWon),
          cls: 'text-slate-200',
        },
      ].map((m) => (
        <div key={m.lbl} className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2.5">
          <div className="text-[11px] text-slate-400">{m.lbl}</div>
          <div className={`mt-0.5 font-mono text-base font-bold tabular-nums ${m.cls}`}>{m.val}</div>
        </div>
      ))}
    </div>

    {/* Youth / Loan Season Stats if applicable */}
    {(player.youthSeasonStats && player.youthSeasonStats.apps > 0) || player.loanSeasonStats ? (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {player.youthSeasonStats && player.youthSeasonStats.apps > 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 text-xs">
            <div className="font-display font-bold text-[#38BDF8]">
              {lang === 'id' ? 'Statistik Liga Akademi Musim Ini' : 'Academy League Stats This Season'}
            </div>
            <div className="mt-2 flex flex-wrap gap-4 font-mono tabular-nums text-slate-200">
              <span>{player.youthSeasonStats.apps} {lang === 'id' ? 'Laga' : 'Apps'}</span>
              <span>{player.youthSeasonStats.goals} {lang === 'id' ? 'Gol' : 'Goals'}</span>
              <span>{player.youthSeasonStats.assists} Assists</span>
              <span>
                Avg{' '}
                {player.youthSeasonStats.ratingCount > 0
                  ? (player.youthSeasonStats.ratingSum / player.youthSeasonStats.ratingCount).toFixed(2)
                  : '—'}
              </span>
            </div>
          </div>
        )}
        {player.loanSeasonStats && (
          <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 text-xs">
            <div className="font-display font-bold text-[#10B981]">
              {lang === 'id' ? 'Masa Pinjaman Aktif' : 'Active Loan Spell'} · {player.loanSeasonStats.clubName}
            </div>
            <div className="mt-2 flex flex-wrap gap-4 font-mono tabular-nums text-slate-200">
              <span>{player.loanSeasonStats.leagueLabel}</span>
              <span>{player.loanSeasonStats.apps} {lang === 'id' ? 'Laga' : 'Apps'}</span>
              <span>{player.loanSeasonStats.goals}G / {player.loanSeasonStats.assists}A</span>
              <span>Avg {player.loanSeasonStats.avgRating.toFixed(2)}</span>
            </div>
          </div>
        )}
      </div>
    ) : null}

    {/* Full Career History Table */}
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0A1222]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
        <div>
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
            {lang === 'id' ? 'Riwayat Karir per Musim' : 'Season-by-Season Career History'}
          </h3>
          {!club && lastClubInfo && (
            <div className="mt-0.5 text-[11px] text-slate-400">
              {lang === 'id' ? 'Status: Bebas Transfer' : 'Status: Free Agent'} ·{' '}
              {lang === 'id' ? 'Klub Terakhir:' : 'Last Club:'}{' '}
              <span className="font-medium text-slate-200">
                {lastClubInfo.clubName} ({lastClubInfo.leagueLabel})
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {player.profileVerified === 'full' ? (
            <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
              {lang === 'id' ? 'Data Asli Terverifikasi' : 'Verified Real Data'}
            </span>
          ) : player.profileVerified === 'bio_only' ? (
            <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-300">
              {lang === 'id' ? 'Bio & Role Terverifikasi' : 'Bio & Role Verified'}
            </span>
          ) : player.isRealDatabasePlayer ? (
            <span className="rounded border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[10px] font-medium text-slate-300">
              {lang === 'id' ? 'Riwayat bertahap' : 'History pending batch'}
            </span>
          ) : null}
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {combinedCareerRows.length} {lang === 'id' ? 'musim tercatat' : 'seasons logged'}
          </span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] text-xs">
          <thead className="bg-[#070D1A] text-slate-400">
            <tr className="border-b border-slate-800">
              <th className="px-4 py-2 text-left font-medium">{lang === 'id' ? 'Musim' : 'Season'}</th>
              <th className="px-3 py-2 text-left font-medium">{lang === 'id' ? 'Klub' : 'Club'}</th>
              <th className="px-3 py-2 text-left font-medium">{lang === 'id' ? 'Kompetisi' : 'League'}</th>
              <th className="px-3 py-2 text-right font-medium">{lang === 'id' ? 'Laga' : 'Apps'}</th>
              <th className="px-3 py-2 text-right font-medium">{lang === 'id' ? 'Gol' : 'Goals'}</th>
              <th className="px-3 py-2 text-right font-medium">Ast</th>
              <th className="px-3 py-2 text-right font-medium">MOTM</th>
              <th className="px-4 py-2 text-right font-medium">Avg Rat</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {combinedCareerRows.map((row, idx) => (
              <tr key={`${row.season}-${idx}`} className={row.isCurrent ? 'bg-[#10B981]/5' : ''}>
                <td className="px-4 py-2 font-mono font-semibold text-slate-200 tabular-nums">{row.seasonLabel}</td>
                <td className="px-3 py-2 font-medium text-white">{row.clubName}</td>
                <td className="px-3 py-2 text-slate-400">{row.leagueLabel}</td>
                <td className="px-3 py-2 text-right font-mono text-slate-200 tabular-nums">{row.apps}</td>
                <td className="px-3 py-2 text-right font-mono font-semibold text-[#10B981] tabular-nums">{row.goals}</td>
                <td className="px-3 py-2 text-right font-mono text-[#38BDF8] tabular-nums">{row.assists}</td>
                <td className="px-3 py-2 text-right font-mono text-amber-300 tabular-nums">{row.motmCount ?? 0}</td>
                <td className="px-4 py-2 text-right font-mono font-semibold text-white tabular-nums">
                  {row.avgRating > 0 ? row.avgRating.toFixed(2) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-700 bg-[#070D1A] font-semibold">
            <tr>
              <td colSpan={3} className="px-4 py-2.5 text-slate-300">
                {lang === 'id' ? 'Total Karir Tercatat' : 'Recorded Career Totals'}
              </td>
              <td className="px-3 py-2.5 text-right font-mono text-white tabular-nums">{careerTotals.apps}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[#10B981] tabular-nums">{careerTotals.goals}</td>
              <td className="px-3 py-2.5 text-right font-mono text-[#38BDF8] tabular-nums">{careerTotals.assists}</td>
              <td className="px-3 py-2.5 text-right font-mono text-amber-300 tabular-nums">{careerTotals.motm}</td>
              <td className="px-4 py-2.5 text-right font-mono text-white tabular-nums">{careerTotals.weightedRat}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>

    {/* Honours & Awards */}
    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
          <Trophy className="h-3.5 w-3.5" />
          {lang === 'id' ? 'Penghargaan & Prestasi Individu' : 'Individual Honours & Milestones'}
        </h3>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          MOTM: {player.careerMotmCount ?? player.seasonStats.motmCount} · POTW: {player.careerPotwCount ?? player.seasonStats.potwCount}
        </span>
      </div>
      {(player.careerHonors ?? []).length > 0 ? (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(player.careerHonors ?? []).map((h, i) => {
            const prettyKind =
              (lang === 'id' ? h.customTitleId : h.customTitleEn) ??
              AWARD_NAME_MAP[h.kind]?.[lang] ??
              h.kind.replace(/_/g, ' ');
            return (
              <div key={`${h.season}-${i}`} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-2 text-xs">
                <div className="min-w-0 pr-2">
                  <div className="truncate font-semibold text-white">
                    {prettyKind} · {lang === 'id' ? h.periodLabelId : h.periodLabelEn}
                  </div>
                  <div className="truncate text-[11px] text-slate-400">
                    {getCompetitionLabel(h.competitionId, lang, false, career)} · {lang === 'id' ? h.statSummaryId : h.statSummaryEn}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-amber-300">S{h.season}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-400">
          {lang === 'id'
            ? 'Belum ada trofi penghargaan individu musim penuh yang tercatat.'
            : 'No major end-of-season individual awards recorded yet.'}
        </p>
      )}

      {(() => {
        const realHonors = getRealLifeHonorsForPlayerName(player.name);
        if (realHonors.length === 0) return null;
        return (
          <div className="mt-4 border-t border-slate-800 pt-3.5">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
                {lang === 'id'
                  ? 'Prestasi Asli Dunia (2020–2025)'
                  : 'Real-Life Honors (2020–2025)'}
              </h4>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {realHonors.length}
              </span>
            </div>
            <div className="mt-2 divide-y divide-slate-800/70 rounded-lg border border-slate-800/80 bg-[#070D1A]">
              {realHonors.map((rh) => (
                <div key={rh.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-white">
                      {lang === 'id' ? rh.awardTitleId : rh.awardTitleEn}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {rh.clubName} · {lang === 'id' ? rh.statNoteId : rh.statNoteEn}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-amber-300">
                    {rh.year}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}
    </div>
  </div>
);
