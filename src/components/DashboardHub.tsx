import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Mail, Trophy } from 'lucide-react';
import {
  ActiveNavTab,
  CareerState,
  Language,
  Player,
  StaffAdviceCardPayload,
  TeamTrainingSchedule,
  WeeklyTrainingDayPlan,
} from '../types/game';
import { TEXT, TIER_LABELS, tr } from '../i18n/translations';
import { getSortedStandings, isSeasonComplete } from '../engine/seasonEngine';
import { CUP_ROUND_LABELS, getCupDisplayName } from '../engine/cupEngine';
import { getLeagueMeta } from '../data/globalLeagues';
import { sortPialaPresidenGroup } from '../engine/preSeasonEngine';
import {
  buildAssistantCoachInsight,
  buildFinancialOverview,
  buildManagerActionCenter,
  buildMatchPreparationIntelligence,
  buildPlayerPerformanceIntelligence,
  buildRecentFormIntelligence,
  buildSquadIntelligence,
  buildTacticalIntelligence,
  buildTransferIntelligence,
  getActiveClubSquad,
  ManagerActionItem,
} from '../engine/clubIntelligenceEngine';
import { useAdaptiveDisplay } from '../context/AdaptiveDisplayContext';
import { ClubBadge } from './ClubBadge';
import { ActionableInboxPane } from './ActionableInboxPane';
import { DashboardFeaturedMediaCard } from './media/DashboardFeaturedMediaCard';
import { PlayerModalTab } from '../hooks/useFocusTarget';
import {
  computeClubRecentForm,
  FormDotsStrip,
  LeagueGapSummaryStrip,
} from './competitions/tableBadges';
import { getRegionLeagueBanner } from '../data/mediaChannels';
import {
  AssistantCoachInsightCard,
  ClubOverviewCard,
  FinancialOverviewCard,
  ManagerActionCenterCard,
  NextMatchPrepCard,
  PlayerPerformanceCard,
  RecentFormCard,
  SquadIntelligenceCard,
  TacticalIntelligenceCard,
  TransferIntelligenceCard,
} from './dashboard/IntelligenceCards';

interface DashboardHubProps {
  career: CareerState;
  lang: Language;
  onNavigate: (tab: ActiveNavTab, focusTarget?: string) => void;
  onLaunchMatch: () => void;
  onContinueDay: () => void;
  onOpenPressConference: () => void;
  onStartNextSeason: () => void;
  onInspectPlayer: (player: Player, initialTab?: PlayerModalTab) => void;
  onInspectClub: (clubId: string) => void;
  onMarkInboxRead: (id: string) => void;
  onUpdateTrainingSchedule?: (focus: TeamTrainingSchedule, days: WeeklyTrainingDayPlan[]) => void;
  onExecuteStaffAdvice?: (card: StaffAdviceCardPayload) => void;
  onOpenMatchAnalytics?: (matchId: string) => void;
  focusInboxSignal?: number;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
  onRespondIncomingOffer?: (offerId: string, action: 'ACCEPT' | 'COUNTER' | 'REJECT') => void;
  onAutoRegisterSquad?: () => void;
  onAcceptDeadlineOffer?: (offerId: string) => void;
  onDismissDeadlineOffer?: (offerId: string) => void;
}

export const DashboardHub: React.FC<DashboardHubProps> = ({
  career,
  lang,
  onNavigate,
  onLaunchMatch,
  onOpenPressConference,
  onStartNextSeason,
  onInspectPlayer,
  onInspectClub,
  onMarkInboxRead,
  onUpdateTrainingSchedule,
  onExecuteStaffAdvice,
  onOpenMatchAnalytics,
  focusInboxSignal = 0,
  focusTarget,
  onClearFocusTarget,
  onRespondIncomingOffer,
  onAutoRegisterSquad,
  onAcceptDeadlineOffer,
  onDismissDeadlineOffer,
}) => {
  const { orientation, viewportWidth } = useAdaptiveDisplay();
  const isWideLandscape = orientation === 'landscape' && viewportWidth >= 640;

  const [showInboxView, setShowInboxView] = useState<boolean>(
    () => focusTarget === 'inbox-urgent-section',
  );
  const [inboxInitialMode, setInboxInitialMode] = useState<'INBOX' | 'MEDIA'>('INBOX');
  const [localInboxFocus, setLocalInboxFocus] = useState<string | null>(null);
  const [tableScope, setTableScope] = useState<'AUTO' | 'LEAGUE' | 'PIALA_PRESIDEN'>('AUTO');

  useEffect(() => {
    if (focusInboxSignal > 0) {
      setInboxInitialMode('INBOX');
      setShowInboxView(true);
      setLocalInboxFocus('inbox-urgent-section');
    }
  }, [focusInboxSignal]);

  useEffect(() => {
    if (focusTarget === 'inbox-urgent-section') {
      setShowInboxView(true);
    }
  }, [focusTarget]);

  const userClub = career.clubs[career.userClubId];
  const seasonOver = useMemo(() => isSeasonComplete(career), [career]);
  const table = useMemo(
    () => getSortedStandings(career, userClub.tier, userClub.group),
    [career, userClub.tier, userClub.group],
  );

  const squad = useMemo(
    () => getActiveClubSquad(career, userClub.id),
    [career, userClub.id],
  );
  const squadIntel = useMemo(
    () => buildSquadIntelligence(career, userClub.id, squad),
    [career, userClub.id, squad],
  );
  const playerPerf = useMemo(
    () => buildPlayerPerformanceIntelligence(squad),
    [squad],
  );
  const recentForm = useMemo(
    () => buildRecentFormIntelligence(career, userClub, table),
    [career, userClub, table],
  );
  const matchPrep = useMemo(
    () => buildMatchPreparationIntelligence(career, userClub, squadIntel, table),
    [career, userClub, squadIntel, table],
  );
  const tacticalIntel = useMemo(
    () => buildTacticalIntelligence(userClub, squad, squadIntel, recentForm),
    [userClub, squad, squadIntel, recentForm],
  );
  const transferOffers = useMemo(
    () => buildTransferIntelligence(career, userClub.id),
    [career, userClub.id],
  );
  const finIntel = useMemo(
    () => buildFinancialOverview(userClub, squad),
    [userClub, squad],
  );
  const actionItems = useMemo(
    () => buildManagerActionCenter(career, userClub, squadIntel, transferOffers),
    [career, userClub, squadIntel, transferOffers],
  );
  const coachInsight = useMemo(
    () => buildAssistantCoachInsight(career, userClub, squadIntel, recentForm, finIntel, lang),
    [career, userClub, squadIntel, recentForm, finIntel, lang],
  );
  const userRank = table.findIndex((t) => t.clubId === userClub.id) + 1;

  const ps = career.preSeason;
  const isInPreSeason = Boolean(ps && career.currentDate < ps.leagueKickoffDate);
  const showPialaGroupTable =
    tableScope === 'PIALA_PRESIDEN' ||
    (tableScope === 'AUTO' && isInPreSeason && Boolean(ps?.pialaPresiden));

  const userLeagueMeta = userClub.worldLeagueId ? getLeagueMeta(userClub.worldLeagueId) : undefined;
  const userLeagueLabel = userLeagueMeta ? userLeagueMeta.name : TIER_LABELS[userClub.tier][lang];
  const preSeasonCupTitle = ps?.pialaPresiden
    ? lang === 'id'
      ? ps.pialaPresiden.nameId
      : ps.pialaPresiden.nameEn
    : lang === 'id'
    ? 'Piala Pramusim'
    : 'Pre-Season Cup';

  const pialaUserGroup: 'A' | 'B' = ps?.pialaPresiden.groups.B.includes(userClub.id) ? 'B' : 'A';
  const pialaGroupRows = useMemo(
    () => (ps ? sortPialaPresidenGroup(ps.pialaPresiden.standings, pialaUserGroup) : []),
    [ps, pialaUserGroup],
  );
  const pialaUserRank = Math.max(
    1,
    pialaGroupRows.findIndex((r) => r.clubId === userClub.id) + 1,
  );

  const nextCompetitionTag = useMemo(() => {
    const nextFix = matchPrep?.fixture;
    if (!nextFix) return userLeagueLabel;
    if (nextFix.isPreSeason) {
      return nextFix.preSeasonKind === 'PIALA_PRESIDEN'
        ? preSeasonCupTitle
        : tr(lang, TEXT.football.friendly);
    }
    if (nextFix.cupId && nextFix.cupRound) {
      const cupTitle = getCupDisplayName(nextFix.cupId, lang, career);
      const roundLabel =
        lang === 'id' ? CUP_ROUND_LABELS[nextFix.cupRound].id : CUP_ROUND_LABELS[nextFix.cupRound].en;
      return `${cupTitle} · ${roundLabel}`;
    }
    return userLeagueLabel;
  }, [matchPrep, lang, preSeasonCupTitle, userLeagueLabel, career]);

  const handleActionClick = (item: ManagerActionItem) => {
    const dest = item.destination;
    if (dest.type === 'TAB') {
      onNavigate(dest.tab, dest.focusTarget);
    } else if (dest.type === 'MATCH_PREP') {
      onLaunchMatch();
    } else if (dest.type === 'PRESS_CONFERENCE') {
      onOpenPressConference();
    } else if (dest.type === 'PLAYER') {
      onInspectPlayer(dest.player);
    } else if (dest.type === 'INBOX_VIEW') {
      setShowInboxView(true);
      if (dest.messageId) onMarkInboxRead(dest.messageId);
    }
  };

  // Preserve full actionable Inbox access when triggered via urgent decision or news ticker
  if (showInboxView) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0E172A] px-4 py-2.5">
          <button
            type="button"
            onClick={() => {
              setShowInboxView(false);
              setLocalInboxFocus(null);
              onClearFocusTarget?.();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#152238] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#1d63dc]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? 'Kembali ke Beranda' : 'Back to Home'}</span>
          </button>
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
            <Mail className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>{lang === 'id' ? 'Kotak Masuk & Berita' : 'Inbox & News'}</span>
          </div>
        </div>
        <ActionableInboxPane
          career={career}
          lang={lang}
          initialMode={inboxInitialMode}
          onMarkInboxRead={onMarkInboxRead}
          onInspectPlayer={onInspectPlayer}
          onInspectClub={onInspectClub}
          onOpenPressConference={onOpenPressConference}
          onUpdateTrainingSchedule={onUpdateTrainingSchedule}
          onExecuteStaffAdvice={onExecuteStaffAdvice}
          onOpenMatchAnalytics={onOpenMatchAnalytics}
          onStartNextSeason={onStartNextSeason}
          isSeasonComplete={seasonOver}
          onLaunchMatch={onLaunchMatch}
          onRespondIncomingOffer={onRespondIncomingOffer}
          onAutoRegisterSquad={onAutoRegisterSquad}
          onAcceptDeadlineOffer={onAcceptDeadlineOffer}
          onDismissDeadlineOffer={onDismissDeadlineOffer}
          onOpenTransfers={(target) => {
            setShowInboxView(false);
            onNavigate('transfers', target);
          }}
          focusTarget={localInboxFocus ?? focusTarget}
          onClearFocusTarget={() => {
            setLocalInboxFocus(null);
            onClearFocusTarget?.();
          }}
        />
      </div>
    );
  }

  const activeRankDisplay = showPialaGroupTable && ps ? pialaUserRank : Math.max(1, userRank);
  const activeCompHeading =
    showPialaGroupTable && ps
      ? `${preSeasonCupTitle} · ${lang === 'id' ? `Grup ${pialaUserGroup}` : `Group ${pialaUserGroup}`}`
      : userLeagueLabel;

  const competitionCard = (
    <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
      {(() => {
        const leagueBanner = getRegionLeagueBanner(userClub.nationId, userClub.worldLeagueId);
        return (
          <div className="relative flex shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-slate-800 bg-[#0A1324] px-3.5 py-2.5">
            <img
              src={leagueBanner.src}
              alt={lang === 'id' ? leagueBanner.altId : leagueBanner.altEn}
              loading="lazy"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A1324]/92 via-[#0A1324]/78 to-[#0A1324]/92" />
            <div className="relative z-10 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Trophy className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
            <span className="font-display text-[10.5px] font-extrabold uppercase tracking-wider text-[#38BDF8]">
              {tr(lang, TEXT.dashboard.standings)}
            </span>
            {ps && (
              <button
                type="button"
                onClick={() =>
                  setTableScope(showPialaGroupTable ? 'LEAGUE' : 'PIALA_PRESIDEN')
                }
                className="text-[10px] font-semibold text-slate-400 underline decoration-slate-600 underline-offset-2 hover:text-white whitespace-nowrap"
              >
                {showPialaGroupTable
                  ? lang === 'id'
                    ? 'Liga'
                    : 'League'
                  : lang === 'id'
                  ? 'Pramusim'
                  : 'Pre-Season'}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('competitions')}
            className="truncate text-left font-display text-sm font-bold text-white hover:text-sky-300"
          >
            {activeCompHeading}
          </button>
        </div>

            <div className="relative z-10 flex shrink-0 items-center gap-2">
              <span className="font-display text-base font-extrabold leading-none text-white tabular-nums">
                {lang === 'id' ? `ke-${activeRankDisplay}` : `#${activeRankDisplay}`}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('competitions')}
                className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
              >
                {lang === 'id' ? 'Lengkap →' : 'Full →'}
              </button>
            </div>
          </div>
        );
      })()}

      <div className="overflow-x-auto">
        {showPialaGroupTable && ps ? (
          <table className="w-full table-fixed border-collapse text-xs">
            <thead className="bg-[#0B1528]">
              <tr className="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="w-7 py-1.5 pl-2.5 pr-1 text-center">#</th>
                <th className="px-1 py-1.5 text-left">{tr(lang, TEXT.dashboard.teamCol)}</th>
                <th className="w-10 px-1 py-1.5 text-center">{tr(lang, TEXT.dashboard.playedCol)}</th>
                <th className="w-9 px-1 py-1.5 text-center">{tr(lang, TEXT.dashboard.gdCol)}</th>
                <th className="w-11 py-1.5 pl-1 pr-2.5 text-right">{tr(lang, TEXT.dashboard.ptsCol)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {pialaGroupRows.map((row, idx) => {
                const club = career.clubs[row.clubId];
                if (!club) return null;
                const isMe = club.id === userClub.id;
                const gd = row.gf - row.ga;
                return (
                  <tr
                    key={row.clubId}
                    className={isMe ? 'bg-[#1d63dc]/25' : 'hover:bg-slate-800/30'}
                  >
                    <td
                      className={`py-1.5 pl-2.5 pr-1 text-center font-mono text-[11px] font-bold tabular-nums ${
                        idx < 2 ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {idx + 1}
                    </td>
                    <td className="px-1 py-1.5">
                      <button
                        type="button"
                        onClick={() => onInspectClub(club.id)}
                        className="flex w-full min-w-0 items-center gap-1.5 text-left hover:text-[#38BDF8]"
                      >
                        <ClubBadge
                          shortName={club.shortName}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          size={16}
                        />
                        <span
                          className={`truncate text-[11.5px] font-semibold ${
                            isMe ? 'text-white' : 'text-slate-200'
                          }`}
                        >
                          {club.name}
                        </span>
                      </button>
                    </td>
                    <td className="px-1 py-1.5 text-center font-mono text-[11px] text-slate-300 tabular-nums">
                      {row.played}
                    </td>
                    <td className="px-1 py-1.5 text-center font-mono text-[11px] text-slate-300 tabular-nums">
                      {gd > 0 ? `+${gd}` : gd}
                    </td>
                    <td className="py-1.5 pl-1 pr-2.5 text-right font-mono text-[11.5px] font-bold text-white tabular-nums">
                      {row.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <>
          <LeagueGapSummaryStrip
            table={table}
            userClubId={userClub.id}
            topSpots={userLeagueMeta?.continentalTopSpots ?? 1}
            relegationSpots={userLeagueMeta?.directRelegation ?? 3}
            lang={lang}
          />
          <table className="w-full table-fixed border-collapse text-xs">
            <thead className="bg-[#0B1528]">
              <tr className="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="w-7 py-1.5 pl-2.5 pr-1 text-center">#</th>
                <th className="px-1 py-1.5 text-left">{tr(lang, TEXT.dashboard.teamCol)}</th>
                <th className="w-10 px-1 py-1.5 text-center">{tr(lang, TEXT.dashboard.playedCol)}</th>
                <th className="w-9 px-1 py-1.5 text-center">{tr(lang, TEXT.dashboard.gdCol)}</th>
                <th className="w-11 py-1.5 pl-1 pr-2.5 text-right">{tr(lang, TEXT.dashboard.ptsCol)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {table.slice(0, 10).map((entry, idx) => {
                const isMe = entry.clubId === userClub.id;
                const gd = entry.gf - entry.ga;
                const isTopZone = idx < (userLeagueMeta?.continentalTopSpots ?? 1);
                const isDropZone =
                  idx >= table.length - (userLeagueMeta?.directRelegation ?? 3) &&
                  table.length > 6;
                return (
                  <tr
                    key={entry.clubId}
                    className={isMe ? 'bg-[#1d63dc]/25' : 'hover:bg-slate-800/30'}
                  >
                    <td
                      className={`py-1.5 pl-2.5 pr-1 text-center font-mono text-[11px] font-bold tabular-nums ${
                        isTopZone
                          ? 'text-emerald-400'
                          : isDropZone
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {idx + 1}
                    </td>
                    <td className="px-1 py-1.5">
                      <button
                        type="button"
                        onClick={() => onInspectClub(entry.clubId)}
                        className="flex w-full min-w-0 items-center gap-1.5 text-left hover:text-[#38BDF8]"
                      >
                        <ClubBadge
                          shortName={entry.club.shortName}
                          primaryColor={entry.club.primaryColor}
                          secondaryColor={entry.club.secondaryColor}
                          size={16}
                        />
                        <span
                          className={`truncate text-[11.5px] font-semibold ${
                            isMe ? 'text-white' : 'text-slate-200'
                          }`}
                        >
                          {entry.club.name}
                        </span>
                        <FormDotsStrip form={computeClubRecentForm(career, entry.clubId, 5)} lang={lang} />
                      </button>
                    </td>
                    <td className="px-1 py-1.5 text-center font-mono text-[11px] text-slate-300 tabular-nums">
                      {entry.played}
                    </td>
                    <td className="px-1 py-1.5 text-center font-mono text-[11px] text-slate-300 tabular-nums">
                      {gd > 0 ? `+${gd}` : gd}
                    </td>
                    <td className="py-1.5 pl-1 pr-2.5 text-right font-mono text-[11.5px] font-bold text-white tabular-nums">
                      {entry.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </>
        )}
      </div>
    </section>
  );

  const overviewCard = (
    <ClubOverviewCard
      club={userClub}
      managerName={career.managerName}
      season={career.season}
      currentDate={career.currentDate}
      leagueLabel={userLeagueLabel}
      rank={recentForm.leagueRank}
      points={recentForm.points}
      squadIntel={squadIntel}
      lang={lang}
      onInspectClub={onInspectClub}
      onNavigate={onNavigate}
    />
  );

  const nextMatchCard = (
    <NextMatchPrepCard
      prep={matchPrep}
      seasonOver={seasonOver}
      season={career.season}
      competitionLabel={nextCompetitionTag}
      userClub={userClub}
      lang={lang}
      onLaunchMatch={onLaunchMatch}
      onStartNextSeason={onStartNextSeason}
      onInspectClub={onInspectClub}
      onNavigate={onNavigate}
    />
  );

  const actionCenterCard = (
    <ManagerActionCenterCard
      items={actionItems}
      lang={lang}
      onAction={handleActionClick}
      onOpenAllInbox={() => setShowInboxView(true)}
    />
  );

  const squadCard = (
    <SquadIntelligenceCard intel={squadIntel} lang={lang} onNavigate={onNavigate} />
  );

  const tacticalCard = (
    <TacticalIntelligenceCard tac={tacticalIntel} lang={lang} onNavigate={onNavigate} />
  );

  const performanceCard = (
    <PlayerPerformanceCard perf={playerPerf} lang={lang} onInspectPlayer={onInspectPlayer} />
  );

  const formCard = (
    <RecentFormCard
      form={recentForm}
      lang={lang}
      onInspectClub={onInspectClub}
      onOpenMatchAnalytics={onOpenMatchAnalytics}
    />
  );

  const transferCard = (
    <TransferIntelligenceCard
      offers={transferOffers}
      lang={lang}
      onInspectPlayer={onInspectPlayer}
      onInspectClub={onInspectClub}
      onNavigate={onNavigate}
    />
  );

  const financeCard = (
    <FinancialOverviewCard fin={finIntel} lang={lang} onNavigate={onNavigate} />
  );

  const coachCard = (
    <AssistantCoachInsightCard insight={coachInsight} lang={lang} onNavigate={onNavigate} />
  );

  const mediaCard = (
    <DashboardFeaturedMediaCard
      career={career}
      lang={lang}
      onOpenMediaFeed={() => {
        setInboxInitialMode('MEDIA');
        setShowInboxView(true);
      }}
      onInspectPlayer={onInspectPlayer}
      onInspectClub={onInspectClub}
    />
  );

  // Landscape: Multi-column Hybrid Command Center
  if (isWideLandscape) {
    return (
      <div className="gt-density-gap grid grid-cols-1 min-[640px]:grid-cols-12">
        <div className="gt-density-gap flex min-w-0 flex-col min-[640px]:col-span-7">
          {overviewCard}
          {nextMatchCard}
          {mediaCard}
          {formCard}
          {competitionCard}
          {tacticalCard}
        </div>
        <div className="gt-density-gap flex min-w-0 flex-col min-[640px]:col-span-5">
          {actionCenterCard}
          {squadCard}
          {performanceCard}
          {transferCard}
          {financeCard}
          {coachCard}
        </div>
      </div>
    );
  }

  // Portrait / Narrow: Clear vertical decision hierarchy
  return (
    <div className="gt-density-gap flex flex-col">
      {overviewCard}
      {nextMatchCard}
      {mediaCard}
      {actionCenterCard}
      {squadCard}
      {performanceCard}
      {formCard}
      {competitionCard}
      {tacticalCard}
      {transferCard}
      {financeCard}
      {coachCard}
    </div>
  );
};
