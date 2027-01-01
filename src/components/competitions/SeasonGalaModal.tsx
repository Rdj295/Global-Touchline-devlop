import React from 'react';
import { Award, Crown, Medal, Sparkles, Trophy, X } from 'lucide-react';
import type {
  AwardCompetitionId,
  AwardNomineeEntry,
  CareerState,
  Language,
  Player,
} from '../../types/game';
import {
  ensureAwardsState,
  getCompetitionLabel,
  getDomesticAwardTitles,
  resolveNationIdForCompetition,
} from '../../engine/awardsEngine';
import { MEDIA_POSTERS } from '../../data/mediaChannels';
import { ViewportModalPortal } from '../FMWidgets';

interface SeasonGalaModalProps {
  career: CareerState;
  season: number;
  competitionId?: AwardCompetitionId;
  lang: Language;
  showAdvanceSeasonButton?: boolean;
  onClose: () => void;
  onAdvanceSeason?: () => void;
  onInspectPlayer?: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onOpenAwardsHub?: () => void;
}

export const SeasonGalaModal: React.FC<SeasonGalaModalProps> = ({
  career,
  season,
  competitionId,
  lang,
  showAdvanceSeasonButton = false,
  onClose,
  onAdvanceSeason,
  onInspectPlayer,
  onInspectClub,
  onOpenAwardsHub,
}) => {
  const awards = ensureAwardsState(career);
  const globalHonor = (awards.globalSeasonHonors ?? []).find((g) => g.season === season)
    ?? awards.globalSeasonHonors?.[0];
  const leagueHonor =
    (awards.seasonAwards ?? []).find(
      (s) => s.season === season && (!competitionId || s.competitionId === competitionId),
    ) ??
    (awards.seasonAwards ?? []).find((s) => s.season === season) ??
    awards.seasonAwards?.[0];

  const userClubId = career.userClubId;

  const openEntity = (entry: AwardNomineeEntry | undefined, isManager = false) => {
    if (!entry) return;
    if (isManager) {
      onInspectClub?.(entry.clubId);
      return;
    }
    const player = career.players[entry.entityId];
    if (player) onInspectPlayer?.(player);
  };

  const globalCards: Array<{
    title: string;
    entry?: AwardNomineeEntry;
    accent: string;
    isManager?: boolean;
  }> = globalHonor
    ? [
        { title: "Ballon d'Or", entry: globalHonor.ballonDorTop3?.[0], accent: 'text-amber-300' },
        { title: 'FIFA The Best', entry: globalHonor.fifaTheBestTop3?.[0], accent: 'text-amber-200' },
        { title: 'Kopa Trophy (U-21)', entry: globalHonor.goldenBoyTop3?.[0], accent: 'text-purple-300' },
        { title: 'Yashin Trophy (GK)', entry: globalHonor.yashinTrophyTop3?.[0], accent: 'text-[#38BDF8]' },
        {
          title: 'Johan Cruyff Trophy',
          entry: globalHonor.johanCruyffTrophyTop3?.[0],
          accent: 'text-[#10B981]',
          isManager: true,
        },
        ...(globalHonor.uefaBestPlayerTop3?.[0]
          ? [{ title: 'UEFA Best Player', entry: globalHonor.uefaBestPlayerTop3[0], accent: 'text-sky-300' }]
          : []),
        ...(globalHonor.afcBestPlayerTop3?.[0]
          ? [{ title: 'AFC Best Player', entry: globalHonor.afcBestPlayerTop3[0], accent: 'text-emerald-300' }]
          : []),
        ...(globalHonor.conmebolBestPlayerTop3?.[0]
          ? [{ title: 'CONMEBOL Best Player', entry: globalHonor.conmebolBestPlayerTop3[0], accent: 'text-yellow-300' }]
          : []),
      ].filter((c) => Boolean(c.entry))
    : [];

  const domesticTitles = leagueHonor
    ? getDomesticAwardTitles(resolveNationIdForCompetition(leagueHonor.competitionId, career))
    : null;

  return (
    <ViewportModalPortal>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-2.5 backdrop-blur-sm sm:p-5"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-[#070D1A] shadow-2xl">
          {/* Cinematic Hero Banner */}
          <div className="relative min-h-[144px] shrink-0 overflow-hidden border-b border-slate-800">
            <img
              src={MEDIA_POSTERS.leagueTitleLift}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#070D1A] via-[#070D1A]/75 to-[#070D1A]/35" />
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'id' ? 'Tutup Gala' : 'Close Gala'}
              className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/50 text-slate-200 hover:bg-black/80 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="relative flex h-full flex-col justify-end p-4 sm:p-6">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                <Crown className="h-3.5 w-3.5" />
                {lang === 'id' ? `Malam Gala Musim ${season}` : `Season ${season} Gala Ceremony`}
              </div>
              <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {lang === 'id' ? 'Daftar Peraih Trofi Dunia' : 'Global & Domestic Winners'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                {lang === 'id'
                  ? 'Penghargaan resmi musim telah diarsipkan ke profil pemain & klub.'
                  : 'Official season honors have been archived to player & club profiles.'}
              </p>
            </div>
          </div>

          {/* Scrollable Winners Body */}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
            {/* Global Gala Winners */}
            {globalCards.length > 0 && (
              <section>
                <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Penghargaan Dunia & Konfederasi' : 'World & Confederation Honours'}
                </div>
                <div className="divide-y divide-slate-800/80 overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
                  {globalCards.map((card) => {
                    const isUserClub = card.entry?.clubId === userClubId;
                    return (
                      <button
                        key={card.title}
                        type="button"
                        onClick={() => openEntity(card.entry, card.isManager)}
                        className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#152238]/80 ${
                          isUserClub ? 'bg-[#10B981]/8' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className={`text-[10px] font-bold uppercase tracking-wider ${card.accent}`}>
                            {card.title}
                            {isUserClub && (
                              <span className="ml-2 text-[#10B981]">
                                · {lang === 'id' ? 'Klub Anda' : 'Your Club'}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-sm font-bold text-white">
                            {card.entry?.name}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {card.entry?.clubName}
                            {card.entry?.statSummaryEn
                              ? ` · ${lang === 'id' ? card.entry.statSummaryId : card.entry.statSummaryEn}`
                              : ''}
                          </div>
                        </div>
                        <Medal className={`h-4 w-4 shrink-0 ${card.accent}`} />
                      </button>
                    );
                  })}
                  {globalHonor?.puskasAward && (
                    <button
                      type="button"
                      onClick={() => {
                        const p = career.players[globalHonor.puskasAward!.playerId];
                        if (p) onInspectPlayer?.(p);
                      }}
                      className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#152238]/80"
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                          FIFA Puskás Award
                        </div>
                        <div className="mt-0.5 truncate text-sm font-bold text-white">
                          {globalHonor.puskasAward.playerName}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {globalHonor.puskasAward.clubName} · {globalHonor.puskasAward.distanceYards}y ·{' '}
                          {globalHonor.puskasAward.xG.toFixed(2)} xG
                        </div>
                      </div>
                      <Award className="h-4 w-4 shrink-0 text-rose-300" />
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Domestic League Winners */}
            {leagueHonor && domesticTitles && (
              <section>
                <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                  <Trophy className="h-3.5 w-3.5" />
                  {getCompetitionLabel(leagueHonor.competitionId, lang, false, career)} · S{leagueHonor.season}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    {
                      label: lang === 'id' ? domesticTitles.potyId : domesticTitles.potyEn,
                      entry: leagueHonor.poty,
                      accent: 'text-amber-300',
                    },
                    {
                      label: lang === 'id' ? domesticTitles.bootId : domesticTitles.bootEn,
                      entry: leagueHonor.goldenBoot,
                      accent: 'text-[#38BDF8]',
                    },
                    ...(leagueHonor.goldenGlove
                      ? [
                          {
                            label: lang === 'id' ? domesticTitles.gloveId : domesticTitles.gloveEn,
                            entry: leagueHonor.goldenGlove,
                            accent: 'text-amber-200',
                          },
                        ]
                      : []),
                    {
                      label: lang === 'id' ? domesticTitles.managerId : domesticTitles.managerEn,
                      entry: leagueHonor.managerOfTheSeason,
                      accent: 'text-[#10B981]',
                      isManager: true,
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => openEntity(item.entry, item.isManager)}
                      className="rounded-xl border border-slate-800 bg-[#0E172A] px-3.5 py-3 text-left transition-colors hover:border-slate-700"
                    >
                      <div className={`text-[10px] font-bold uppercase tracking-wider ${item.accent}`}>
                        {item.label}
                      </div>
                      <div className="mt-0.5 truncate text-sm font-bold text-white">
                        {item.entry.name}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {item.entry.clubName} ·{' '}
                        {lang === 'id' ? item.entry.statSummaryId : item.entry.statSummaryEn}
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Sticky Mobile-Friendly Action Footer */}
          <div className="flex shrink-0 flex-col gap-2 border-t border-slate-800 bg-[#0A1222] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-5">
            {onOpenAwardsHub ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAwardsHub();
                }}
                className="min-h-[44px] rounded-xl border border-slate-700 bg-[#0E172A] px-4 text-xs font-bold text-slate-200 hover:border-[#38BDF8] hover:text-white"
              >
                {lang === 'id' ? 'Buka Pusat Penghargaan' : 'Open Awards Hub'}
              </button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-700 bg-transparent px-4 text-xs font-bold text-slate-300 hover:text-white sm:flex-none"
              >
                {lang === 'id' ? 'Tutup' : 'Close'}
              </button>
              {showAdvanceSeasonButton && onAdvanceSeason && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAdvanceSeason();
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white hover:bg-emerald-500 sm:flex-none"
                >
                  {lang === 'id' ? 'Mulai Musim Baru' : 'Start Next Season'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </ViewportModalPortal>
  );
};
