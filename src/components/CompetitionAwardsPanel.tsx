import React, { useMemo } from 'react';
import { Award, Crown, Medal, Star, Trophy, UserCheck } from 'lucide-react';
import {
  AwardCompetitionId,
  AwardNomineeEntry,
  CareerState,
  CupCompetitionId,
  Language,
  Player,
} from '../types/game';
import {
  computeLiveCupRace,
  computeLiveLeagueRace,
  ensureAwardsState,
  formatMonthKeyLabels,
  getCompetitionLabel,
  getDomesticAwardTitles,
  isCupCompetition,
  resolveNationIdForCompetition,
} from '../engine/awardsEngine';
import { ClubBadge } from './ClubBadge';
import { RealLifeAwardsHub } from './competitions/RealLifeAwardsHub';

interface CompetitionAwardsPanelProps {
  career: CareerState;
  competitionId: AwardCompetitionId;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onReplaySeasonGala?: (season: number, competitionId: AwardCompetitionId) => void;
}

export const CompetitionAwardsPanel: React.FC<CompetitionAwardsPanelProps> = ({
  career,
  competitionId,
  lang,
  onInspectPlayer,
  onInspectClub,
  onReplaySeasonGala,
}) => {
  const awards = useMemo(() => ensureAwardsState(career), [career]);
  const compLabel = getCompetitionLabel(competitionId, lang, false, career);
  const isCup = isCupCompetition(competitionId);

  const handleOpenPlayer = (playerId?: string) => {
    if (!playerId) return;
    const p = career.players[playerId];
    if (p) onInspectPlayer(p);
  };

  const renderClubBadge = (clubId: string, size = 20) => {
    const c = career.clubs[clubId];
    if (!c) return null;
    return (
      <ClubBadge
        shortName={c.shortName}
        primaryColor={c.primaryColor}
        secondaryColor={c.secondaryColor}
        size={size}
      />
    );
  };

  const renderNomineeRow = (
    entry: AwardNomineeEntry,
    idx: number,
    isManager = false,
    metricLabel?: string,
  ) => {
    const isUser = entry.clubId === career.userClubId;
    return (
      <div
        key={`${entry.entityId}_${idx}`}
        className={`flex items-center justify-between gap-3 py-2.5 ${
          isUser ? 'bg-[#10B981]/5 -mx-4 px-4' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`w-5 shrink-0 font-mono text-xs tabular-nums ${
              idx === 0 ? 'font-bold text-amber-300' : 'text-slate-500'
            }`}
          >
            {idx + 1}.
          </span>
          {renderClubBadge(entry.clubId, 20)}
          <div className="min-w-0">
            <button
              type="button"
              onClick={() =>
                isManager
                  ? onInspectClub?.(entry.clubId)
                  : handleOpenPlayer(entry.entityId)
              }
              className={`block truncate text-left text-xs font-semibold transition-colors hover:text-[#38BDF8] ${
                isUser ? 'text-[#10B981]' : 'text-slate-100'
              }`}
            >
              {entry.name}
            </button>
            <div className="truncate text-[11px] text-slate-400">
              <button
                type="button"
                onClick={() => onInspectClub?.(entry.clubId)}
                className="hover:text-slate-200"
              >
                {entry.clubName}
              </button>
              {entry.position ? ` · ${entry.position}` : ''}
              {' · '}
              {lang === 'id' ? entry.statSummaryId : entry.statSummaryEn}
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-xs font-bold text-amber-300 tabular-nums">
            {entry.avgRating !== undefined
              ? entry.avgRating.toFixed(2)
              : entry.points !== undefined
              ? `${entry.points} pts`
              : entry.score.toFixed(1)}
          </div>
          {metricLabel && (
            <div className="text-[10px] text-slate-500">{metricLabel}</div>
          )}
        </div>
      </div>
    );
  };

  // ======================== CUP TOURNAMENT AWARDS ========================
  if (isCup) {
    const cupId = competitionId as CupCompetitionId | 'PIALA_PRESIDEN';
    const crownedCups = awards.cupAwards.filter((c) => c.competitionId === cupId);
    const liveCup = computeLiveCupRace(career, cupId);

    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-4 w-4 text-amber-400" />
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                {lang === 'id' ? `Penghargaan Turnamen · ${compLabel}` : `Tournament Awards · ${compLabel}`}
              </h3>
              <p className="text-[11px] text-slate-400">
                {lang === 'id'
                  ? 'MVP Turnamen, Top Skor Piala, Pelatih Terbaik & Man of the Match setiap laga'
                  : 'Tournament MVP, Cup Golden Boot, Best Manager & Match Man of the Match log'}
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {lang === 'id' ? `Musim ${career.season}` : `Season ${career.season}`}
          </span>
        </div>

        {/* Crowned Cup Awards Archive (if Final finished) */}
        {crownedCups.length > 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#0E172A]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-amber-400" />
                <h4 className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                  {lang === 'id' ? 'Daftar Peraih Gelar Turnamen' : 'Crowned Tournament Honors'}
                </h4>
              </div>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {crownedCups.length} {lang === 'id' ? 'edisi' : 'editions'}
              </span>
            </div>
            <div className="divide-y divide-slate-800/80">
              {crownedCups.map((cupAward) => (
                <div key={cupAward.id} className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 lg:grid-cols-4">
                  {/* Champion & Best Manager */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {lang === 'id' ? `Juara & Pelatih Terbaik · S${cupAward.season}` : `Champion & Best Manager · S${cupAward.season}`}
                    </div>
                    <div className="flex items-center gap-2">
                      {renderClubBadge(cupAward.championClubId, 20)}
                      <button
                        type="button"
                        onClick={() => onInspectClub?.(cupAward.championClubId)}
                        className="truncate text-xs font-bold text-white hover:text-[#38BDF8]"
                      >
                        {cupAward.championClubName}
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {cupAward.bestManager.name}
                    </div>
                  </div>

                  {/* Tournament MVP */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400/90">
                      {lang === 'id' ? 'Pemain Terbaik (MVP)' : 'Tournament MVP'}
                    </div>
                    <div className="flex items-center gap-2">
                      {renderClubBadge(cupAward.mvp.clubId, 18)}
                      <button
                        type="button"
                        onClick={() => handleOpenPlayer(cupAward.mvp.entityId)}
                        className="truncate text-xs font-bold text-slate-100 hover:text-[#38BDF8]"
                      >
                        {cupAward.mvp.name}
                      </button>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {lang === 'id' ? cupAward.mvp.statSummaryId : cupAward.mvp.statSummaryEn}
                    </div>
                  </div>

                  {/* Top Scorer */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                      {lang === 'id' ? 'Top Skor Turnamen' : 'Cup Golden Boot'}
                    </div>
                    <div className="flex items-center gap-2">
                      {renderClubBadge(cupAward.topScorer.clubId, 18)}
                      <button
                        type="button"
                        onClick={() => handleOpenPlayer(cupAward.topScorer.entityId)}
                        className="truncate text-xs font-bold text-slate-100 hover:text-[#38BDF8]"
                      >
                        {cupAward.topScorer.name}
                      </button>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {lang === 'id' ? cupAward.topScorer.statSummaryId : cupAward.topScorer.statSummaryEn}
                    </div>
                  </div>

                  {/* Final MOTM */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                      {lang === 'id' ? 'Man of the Match Final' : 'Final Man of the Match'}
                    </div>
                    {cupAward.finalMotm ? (
                      <>
                        <div className="flex items-center gap-2">
                          {renderClubBadge(cupAward.finalMotm.clubId, 18)}
                          <button
                            type="button"
                            onClick={() => handleOpenPlayer(cupAward.finalMotm?.entityId)}
                            className="truncate text-xs font-bold text-slate-100 hover:text-[#38BDF8]"
                          >
                            {cupAward.finalMotm.name}
                          </button>
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {lang === 'id' ? cupAward.finalMotm.statSummaryId : cupAward.finalMotm.statSummaryEn}
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-slate-500">—</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live Cup Contenders + Cup MOTM Log */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Live MVP & Top Scorers */}
          <div className="rounded-xl border border-slate-800 bg-[#0E172A]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-400" />
                <h4 className="font-display text-xs font-bold text-white">
                  {lang === 'id' ? 'Kandidat MVP Turnamen Berjalan' : 'Live Tournament MVP Race'}
                </h4>
              </div>
              <span className="text-[11px] text-slate-500">Top 5</span>
            </div>
            <div className="divide-y divide-slate-800/70 px-4">
              {liveCup.liveMvp.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {lang === 'id'
                    ? 'Belum ada laga turnamen yang dimainkan musim ini.'
                    : 'No tournament fixtures have been played yet this season.'}
                </div>
              ) : (
                liveCup.liveMvp.map((entry, idx) =>
                  renderNomineeRow(entry, idx, false, lang === 'id' ? 'Rating' : 'Avg'),
                )
              )}
            </div>
          </div>

          {/* Live Cup Top Scorers & MOTM */}
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-slate-800 bg-[#0E172A]">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#10B981]" />
                  <h4 className="font-display text-xs font-bold text-white">
                    {lang === 'id' ? 'Top Skor Turnamen' : 'Tournament Top Scorers'}
                  </h4>
                </div>
                <span className="text-[11px] text-slate-500">{lang === 'id' ? 'Gol' : 'Goals'}</span>
              </div>
              <div className="divide-y divide-slate-800/70 px-4">
                {liveCup.liveScorers.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    {lang === 'id' ? 'Belum ada pencetak gol.' : 'No goals scored yet.'}
                  </div>
                ) : (
                  liveCup.liveScorers.map((entry, idx) => (
                    <div key={entry.entityId} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-5 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}.</span>
                        {renderClubBadge(entry.clubId, 18)}
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => handleOpenPlayer(entry.entityId)}
                            className="block truncate text-left text-xs font-semibold text-slate-100 hover:text-[#38BDF8]"
                          >
                            {entry.name}
                          </button>
                          <div className="truncate text-[11px] text-slate-400">{entry.clubName}</div>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#10B981] tabular-nums">
                        {entry.goals ?? 0}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0E172A]">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Medal className="h-4 w-4 text-[#38BDF8]" />
                  <h4 className="font-display text-xs font-bold text-white">
                    {lang === 'id' ? 'Man of the Match Terbaru' : 'Recent Match MOTMs'}
                  </h4>
                </div>
              </div>
              <div className="divide-y divide-slate-800/70 px-4">
                {liveCup.recentMotms.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    {lang === 'id' ? 'Belum ada catatan MOTM.' : 'No MOTM records yet.'}
                  </div>
                ) : (
                  liveCup.recentMotms.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        {renderClubBadge(m.clubId, 18)}
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => handleOpenPlayer(m.playerId)}
                            className="block truncate text-left font-semibold text-slate-100 hover:text-[#38BDF8]"
                          >
                            {m.playerName}
                          </button>
                          <div className="truncate text-[11px] text-slate-400">
                            {m.clubName} vs {m.opponentName} ({m.scoreline}) · {m.goals}G {m.assists}A
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono font-bold text-amber-300 tabular-nums">
                        {m.rating.toFixed(1)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ======================== LEAGUE AWARDS (GLOBAL + LEGACY) ========================
  const userClub = career.clubs[career.userClubId];
  const matchesComp = (cid: AwardCompetitionId) =>
    cid === competitionId ||
    Boolean(userClub?.worldLeagueId === competitionId && cid === userClub.tier);

  const nationId = useMemo(
    () => resolveNationIdForCompetition(competitionId, career),
    [competitionId, career],
  );
  const domesticTitles = useMemo(() => getDomesticAwardTitles(nationId), [nationId]);

  const potwList = useMemo(
    () => awards.weeklyPotw.filter((w) => matchesComp(w.competitionId)),
    [awards.weeklyPotw, competitionId, userClub?.worldLeagueId, userClub?.tier],
  );
  const monthlyList = useMemo(
    () => awards.monthlyAwards.filter((m) => matchesComp(m.competitionId)),
    [awards.monthlyAwards, competitionId, userClub?.worldLeagueId, userClub?.tier],
  );
  const seasonList = useMemo(
    () => awards.seasonAwards.filter((s) => matchesComp(s.competitionId)),
    [awards.seasonAwards, competitionId, userClub?.worldLeagueId, userClub?.tier],
  );
  const motmList = useMemo(
    () => awards.motmLog.filter((m) => matchesComp(m.competitionId)).slice(0, 8),
    [awards.motmLog, competitionId, userClub?.worldLeagueId, userClub?.tier],
  );

  const liveRace = useMemo(
    () => computeLiveLeagueRace(career, competitionId),
    [career, competitionId],
  );

  const latestPotw = potwList[0] ?? null;
  const latestMonthly = monthlyList[0] ?? null;
  const activeMonthLabels = formatMonthKeyLabels(awards.activeMonthKey || career.currentDate.slice(0, 7));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5">
      {/* Header Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-4 w-4 text-amber-400" />
          <div>
            <h3 className="font-display text-sm font-bold text-white">
              {lang === 'id' ? `Penghargaan Resmi · ${compLabel}` : `Official Awards · ${compLabel}`}
            </h3>
            <p className="text-[11px] text-slate-400">
              {lang === 'id'
                ? `${domesticTitles.potyId} · ${domesticTitles.bootId} · ${domesticTitles.gloveId} · ${domesticTitles.managerId}`
                : `${domesticTitles.potyEn} · ${domesticTitles.bootEn} · ${domesticTitles.gloveEn} · ${domesticTitles.managerEn}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {seasonList.length > 0 && onReplaySeasonGala && (
            <button
              type="button"
              onClick={() => onReplaySeasonGala(seasonList[0].season, competitionId)}
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-400/12 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/20 whitespace-nowrap"
            >
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              {lang === 'id'
                ? `Putar Gala Musim ${seasonList[0].season}`
                : `Replay Season ${seasonList[0].season} Gala`}
            </button>
          )}
          <div className="font-mono text-xs text-slate-400 tabular-nums">
            {lang === 'id' ? `Musim ${career.season} · Pekan ${career.currentWeek}` : `Season ${career.season} · Week ${career.currentWeek}`}
          </div>
        </div>
      </div>

      {/* ROW 1: POTW + MONTHLY AWARDS (POTM & MANAGER OF THE MONTH) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* PLAYER OF THE WEEK (POTW) */}
        <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-400" />
              <h4 className="font-display text-xs font-bold text-white">
                {lang === 'id' ? 'Player of the Week (POTW)' : 'Player of the Week (POTW)'}
              </h4>
            </div>
            {latestPotw && (
              <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                {lang === 'id' ? `Pekan ${latestPotw.week}` : `Matchweek ${latestPotw.week}`}
              </span>
            )}
          </div>

          {!latestPotw ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              {lang === 'id'
                ? 'POTW akan diumumkan otomatis setelah pekan pertandingan pertama selesai.'
                : 'POTW will be crowned automatically once the first matchweek concludes.'}
            </div>
          ) : (
            <div className="flex flex-1 flex-col divide-y divide-slate-800/80">
              {/* Winner Highlight */}
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  {renderClubBadge(latestPotw.winner.clubId, 34)}
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                      {lang === 'id' ? `Pemenang Pekan ${latestPotw.week}` : `Week ${latestPotw.week} Winner`}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(latestPotw.winner.entityId)}
                      className="block truncate text-left font-display text-sm font-bold text-white hover:text-[#38BDF8]"
                    >
                      {latestPotw.winner.name}
                    </button>
                    <div className="truncate text-[11px] text-slate-400">
                      {latestPotw.winner.clubName}
                      {latestPotw.winner.position ? ` · ${latestPotw.winner.position}` : ''}
                      {' · '}
                      {lang === 'id' ? latestPotw.winner.statSummaryId : latestPotw.winner.statSummaryEn}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-lg font-bold text-amber-300 tabular-nums">
                    {(latestPotw.winner.avgRating ?? latestPotw.winner.score).toFixed(1)}
                  </div>
                  <div className="text-[10px] text-slate-500">Rating</div>
                </div>
              </div>

              {/* Runners-up */}
              {latestPotw.nominees.length > 1 && (
                <div className="divide-y divide-slate-800/60 px-4">
                  {latestPotw.nominees.slice(1, 3).map((nom, idx) =>
                    renderNomineeRow(nom, idx + 1, false, 'Rating'),
                  )}
                </div>
              )}

              {/* Recent POTW History Strip */}
              {potwList.length > 1 && (
                <div className="px-4 py-2.5">
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {lang === 'id' ? 'Riwayat POTW Terakhir' : 'Recent POTW Winners'}
                  </div>
                  <div className="space-y-1">
                    {potwList.slice(1, 5).map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="w-8 shrink-0 font-mono text-slate-500 tabular-nums">
                            W{item.week}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenPlayer(item.winner.entityId)}
                            className="truncate font-semibold text-slate-200 hover:text-[#38BDF8]"
                          >
                            {item.winner.name}
                          </button>
                          <span className="truncate text-slate-500">· {item.winner.clubName}</span>
                        </div>
                        <span className="shrink-0 font-mono text-amber-300/90 tabular-nums">
                          {(item.winner.avgRating ?? 7.5).toFixed(1)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* MONTHLY AWARDS: POTM & MANAGER OF THE MONTH */}
        <div className="flex flex-col rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[#10B981]" />
              <h4 className="font-display text-xs font-bold text-white">
                {lang === 'id' ? 'Penghargaan Bulanan (POTM & Pelatih)' : 'Monthly Awards (POTM & Manager)'}
              </h4>
            </div>
            <span className="text-[11px] text-slate-400">
              {latestMonthly
                ? lang === 'id'
                  ? latestMonthly.monthLabelId
                  : latestMonthly.monthLabelEn
                : lang === 'id'
                ? `Kandidat ${activeMonthLabels.id}`
                : `${activeMonthLabels.en} Race`}
            </span>
          </div>

          {latestMonthly ? (
            <div className="grid flex-1 grid-cols-1 divide-y divide-slate-800/80 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              {/* POTM Winner */}
              <div className="p-4">
                <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                  <Medal className="h-3.5 w-3.5" />
                  Player of the Month
                </div>
                <div className="flex items-center gap-2.5">
                  {renderClubBadge(latestMonthly.potm.clubId, 28)}
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(latestMonthly.potm.entityId)}
                      className="block truncate text-left text-xs font-bold text-white hover:text-[#38BDF8]"
                    >
                      {latestMonthly.potm.name}
                    </button>
                    <div className="truncate text-[11px] text-slate-400">
                      {latestMonthly.potm.clubName}
                    </div>
                  </div>
                </div>
                <div className="mt-2 font-mono text-[11px] text-slate-300 tabular-nums">
                  {lang === 'id' ? latestMonthly.potm.statSummaryId : latestMonthly.potm.statSummaryEn}
                </div>
                {latestMonthly.potmNominees.length > 1 && (
                  <div className="mt-3 space-y-1 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                    {latestMonthly.potmNominees.slice(1, 3).map((nom, i) => (
                      <div key={nom.entityId} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenPlayer(nom.entityId)}
                          className="truncate hover:text-slate-200"
                        >
                          {i + 2}. {nom.name}
                        </button>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {nom.avgRating?.toFixed(2) ?? nom.score.toFixed(1)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manager of the Month Winner */}
              <div className="p-4">
                <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                  <UserCheck className="h-3.5 w-3.5" />
                  Manager of the Month
                </div>
                <div className="flex items-center gap-2.5">
                  {renderClubBadge(latestMonthly.managerOfTheMonth.clubId, 28)}
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onInspectClub?.(latestMonthly.managerOfTheMonth.clubId)}
                      className={`block truncate text-left text-xs font-bold hover:text-[#38BDF8] ${
                        latestMonthly.userWonManager ? 'text-[#10B981]' : 'text-white'
                      }`}
                    >
                      {latestMonthly.managerOfTheMonth.name}
                    </button>
                    <div className="truncate text-[11px] text-slate-400">
                      {latestMonthly.managerOfTheMonth.clubName}
                    </div>
                  </div>
                </div>
                <div className="mt-2 font-mono text-[11px] text-slate-300 tabular-nums">
                  {lang === 'id'
                    ? latestMonthly.managerOfTheMonth.statSummaryId
                    : latestMonthly.managerOfTheMonth.statSummaryEn}
                </div>
                {latestMonthly.managerNominees.length > 1 && (
                  <div className="mt-3 space-y-1 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                    {latestMonthly.managerNominees.slice(1, 3).map((nom, i) => (
                      <div key={nom.entityId} className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectClub?.(nom.clubId)}
                          className="truncate hover:text-slate-200"
                        >
                          {i + 2}. {nom.name}
                        </button>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {nom.points ?? 0} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid flex-1 grid-cols-1 divide-y divide-slate-800/80 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="px-4 py-3">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                  {lang === 'id' ? 'Kandidat POTM Bulan Ini' : 'Live POTM Contenders'}
                </div>
                {liveRace.livePotm.length === 0 ? (
                  <div className="py-5 text-xs text-slate-500">
                    {lang === 'id'
                      ? 'Menunggu laga bulan berjalan.'
                      : 'Awaiting fixtures in the current month.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/60">
                    {liveRace.livePotm.map((nom, idx) => renderNomineeRow(nom, idx, false))}
                  </div>
                )}
              </div>
              <div className="px-4 py-3">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                  {lang === 'id' ? 'Kandidat Pelatih Bulan Ini' : 'Live Manager Contenders'}
                </div>
                {liveRace.liveManager.length === 0 ? (
                  <div className="py-5 text-xs text-slate-500">
                    {lang === 'id'
                      ? 'Menunggu laga bulan berjalan.'
                      : 'Awaiting fixtures in the current month.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/60">
                    {liveRace.liveManager.map((nom, idx) => renderNomineeRow(nom, idx, true))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Monthly Archive strip when 2+ months crowned */}
          {monthlyList.length > 1 && (
            <div className="border-t border-slate-800 px-4 py-2.5">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {lang === 'id' ? 'Arsip Bulanan Sebelumnya' : 'Previous Monthly Honors'}
              </div>
              <div className="space-y-1 text-[11px]">
                {monthlyList.slice(1, 5).map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                    <span className="font-mono text-slate-500">
                      {lang === 'id' ? m.monthLabelId : m.monthLabelEn}
                    </span>
                    <span className="truncate">
                      POTM: <strong className="text-amber-300">{m.potm.name}</strong> · MOTM:{' '}
                      <strong className="text-[#10B981]">{m.managerOfTheMonth.name}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ROW 2: LIVE POTY RACE + RECENT MOTM LOG */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* LIVE POTY RACE */}
        <div className="rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-400" />
              <h4 className="font-display text-xs font-bold text-white">
                {lang === 'id'
                  ? `Bursa Player of the Year (POTY) · Musim ${career.season}`
                  : `Player of the Year (POTY) Race · Season ${career.season}`}
              </h4>
            </div>
            <span className="text-[11px] text-slate-500">{lang === 'id' ? 'Rating' : 'Avg'}</span>
          </div>
          <div className="divide-y divide-slate-800/70 px-4">
            {liveRace.livePoty.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                {lang === 'id'
                  ? 'Statistik kandidat POTY akan tampil setelah pertandingan liga dimulai.'
                  : 'POTY contenders will populate once league matches begin.'}
              </div>
            ) : (
              liveRace.livePoty.map((entry, idx) =>
                renderNomineeRow(entry, idx, false, `${entry.motmCount ?? 0} MOTM`),
              )
            )}
          </div>
        </div>

        {/* RECENT MATCH MOTM LOG */}
        <div className="rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Medal className="h-4 w-4 text-[#38BDF8]" />
              <h4 className="font-display text-xs font-bold text-white">
                {lang === 'id' ? 'Man of the Match Terbaru' : 'Recent Man of the Match Winners'}
              </h4>
            </div>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {motmList.length} {lang === 'id' ? 'laga' : 'matches'}
            </span>
          </div>
          <div className="divide-y divide-slate-800/70 px-4">
            {motmList.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                {lang === 'id'
                  ? 'Belum ada catatan Man of the Match di kompetisi ini.'
                  : 'No Man of the Match records logged in this competition yet.'}
              </div>
            ) : (
              motmList.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {renderClubBadge(m.clubId, 20)}
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => handleOpenPlayer(m.playerId)}
                        className={`block truncate text-left font-semibold hover:text-[#38BDF8] ${
                          m.clubId === career.userClubId ? 'text-[#10B981]' : 'text-slate-100'
                        }`}
                      >
                        {m.playerName}
                      </button>
                      <div className="truncate text-[11px] text-slate-400">
                        {m.clubName} vs {m.opponentName} ({m.scoreline}) · {m.goals}G {m.assists}A · W{m.week}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-bold text-amber-300 tabular-nums">
                    {m.rating.toFixed(1)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ROW 3: HALL OF FAME (ARCHIVED END-OF-SEASON DOMESTIC AWARDS) */}
      {seasonList.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                {lang === 'id' ? 'Hall of Fame Penghargaan Musim' : 'Season Awards Hall of Fame'}
              </h4>
            </div>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {seasonList.length} {lang === 'id' ? 'musim' : 'seasons'}
            </span>
          </div>
          <div className="divide-y divide-slate-800/80">
            {seasonList.map((sa) => {
              const lbl = sa.titleLabels ?? domesticTitles;
              return (
                <div key={sa.id} className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                      {lang === 'id' ? `${lbl.potyId} · S${sa.season}` : `${lbl.potyEn} · S${sa.season}`}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(sa.poty.entityId)}
                      className="mt-1 block truncate text-xs font-bold text-white hover:text-[#38BDF8]"
                    >
                      {sa.poty.name}
                    </button>
                    <div className="text-[11px] text-slate-400">
                      {sa.poty.clubName} · {lang === 'id' ? sa.poty.statSummaryId : sa.poty.statSummaryEn}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-300">
                      {lang === 'id' ? lbl.youngId : lbl.youngEn}
                    </div>
                    {sa.youngPlayer ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenPlayer(sa.youngPlayer?.entityId)}
                          className="mt-1 block truncate text-xs font-bold text-white hover:text-[#38BDF8]"
                        >
                          {sa.youngPlayer.name}
                        </button>
                        <div className="text-[11px] text-slate-400">
                          {sa.youngPlayer.clubName} ·{' '}
                          {lang === 'id' ? sa.youngPlayer.statSummaryId : sa.youngPlayer.statSummaryEn}
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 text-xs text-slate-500">—</div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                      {lang === 'id' ? lbl.bootId : lbl.bootEn}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(sa.goldenBoot.entityId)}
                      className="mt-1 block truncate text-xs font-bold text-white hover:text-[#38BDF8]"
                    >
                      {sa.goldenBoot.name}
                    </button>
                    <div className="text-[11px] text-slate-400">
                      {sa.goldenBoot.clubName} ·{' '}
                      {lang === 'id' ? sa.goldenBoot.statSummaryId : sa.goldenBoot.statSummaryEn}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                      {lang === 'id' ? lbl.gloveId : lbl.gloveEn}
                    </div>
                    {sa.goldenGlove ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenPlayer(sa.goldenGlove?.entityId)}
                          className="mt-1 block truncate text-xs font-bold text-white hover:text-[#38BDF8]"
                        >
                          {sa.goldenGlove.name}
                        </button>
                        <div className="text-[11px] text-slate-400">
                          {sa.goldenGlove.clubName} ·{' '}
                          {lang === 'id' ? sa.goldenGlove.statSummaryId : sa.goldenGlove.statSummaryEn}
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 text-xs text-slate-500">—</div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                      {lang === 'id' ? lbl.managerId : lbl.managerEn}
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectClub?.(sa.managerOfTheSeason.clubId)}
                      className="mt-1 block truncate text-xs font-bold text-white hover:text-[#38BDF8]"
                    >
                      {sa.managerOfTheSeason.name}
                    </button>
                    <div className="text-[11px] text-slate-400">
                      {sa.managerOfTheSeason.clubName} ·{' '}
                      {lang === 'id' ? sa.managerOfTheSeason.statSummaryId : sa.managerOfTheSeason.statSummaryEn}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ROW 4: GLOBAL & CONFEDERATION HONOURS ARCHIVE */}
      {(awards.globalSeasonHonors ?? []).length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-400" />
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                {lang === 'id'
                  ? "Penghargaan Global & Konfederasi (Ballon d'Or · FIFA · UEFA · AFC · CONMEBOL)"
                  : "Global & Confederation Honours (Ballon d'Or · FIFA · UEFA · AFC · CONMEBOL)"}
              </h4>
            </div>
          </div>
          <div className="divide-y divide-slate-800/80">
            {(awards.globalSeasonHonors ?? []).slice(0, 5).map((gh) => (
              <div key={gh.id} className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: `Ballon d'Or · S${gh.season}`, item: gh.ballonDorTop3[0], color: 'text-amber-400', isMgr: false },
                  { label: 'Kopa Trophy (U-21)', item: gh.goldenBoyTop3[0], color: 'text-purple-300', isMgr: false },
                  { label: 'Yashin Trophy (GK)', item: gh.yashinTrophyTop3[0], color: 'text-[#38BDF8]', isMgr: false },
                  { label: 'Johan Cruyff Trophy', item: gh.johanCruyffTrophyTop3[0], color: 'text-[#10B981]', isMgr: true },
                  { label: 'FIFA The Best', item: gh.fifaTheBestTop3[0], color: 'text-amber-300', isMgr: false },
                  ...(gh.uefaBestPlayerTop3?.[0]
                    ? [{ label: 'UEFA Best Player', item: gh.uefaBestPlayerTop3[0], color: 'text-sky-300', isMgr: false }]
                    : []),
                  ...(gh.afcBestPlayerTop3?.[0]
                    ? [{ label: 'AFC Best Player', item: gh.afcBestPlayerTop3[0], color: 'text-emerald-300', isMgr: false }]
                    : []),
                  ...(gh.conmebolBestPlayerTop3?.[0]
                    ? [{ label: 'CONMEBOL Best Player', item: gh.conmebolBestPlayerTop3[0], color: 'text-yellow-300', isMgr: false }]
                    : []),
                ].map((slot) =>
                  slot.item ? (
                    <div key={slot.label}>
                      <div className={`text-[10px] font-semibold uppercase tracking-wider ${slot.color}`}>
                        {slot.label}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          slot.isMgr
                            ? onInspectClub?.(slot.item!.clubId)
                            : handleOpenPlayer(slot.item!.entityId)
                        }
                        className="mt-1 block truncate text-xs font-bold text-white hover:text-[#38BDF8]"
                      >
                        {slot.item.name}
                      </button>
                      <div className="truncate text-[11px] text-slate-400">{slot.item.clubName}</div>
                    </div>
                  ) : null,
                )}
                {gh.puskasAward && (
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                      FIFA Puskás Award
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPlayer(gh.puskasAward?.playerId)}
                      className="mt-1 block truncate text-xs font-bold text-white hover:text-[#38BDF8]"
                    >
                      {gh.puskasAward.playerName}
                    </button>
                    <div className="truncate text-[11px] text-slate-400">
                      {gh.puskasAward.clubName} · {gh.puskasAward.distanceYards}y ({gh.puskasAward.xG.toFixed(2)} xG)
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REAL-LIFE GLOBAL GALA, TOP 10 VOTING, HALL OF FAME 2020–2025 & FIFPRO XI */}
      <RealLifeAwardsHub
        career={career}
        lang={lang}
        onInspectPlayer={onInspectPlayer}
        onInspectClub={onInspectClub}
      />
    </div>
  );
};
