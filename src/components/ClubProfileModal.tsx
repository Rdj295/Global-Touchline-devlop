import React, { useMemo } from 'react';
import { X, MapPin, Users, Trophy, Eye, Shield, Globe2, UserCheck } from 'lucide-react';
import { CareerState, Language, Player } from '../types/game';
import { ASIAN_LEAGUE_LABELS, formatIDR, TIER_LABELS } from '../i18n/translations';
import { getPhilosophyById } from '../data/philosophies';
import { getPlayerScoutView } from '../engine/fmEngine';
import { getSortedStandings, getSortedWorldLeagueStandings } from '../engine/seasonEngine';
import { getLeagueMeta } from '../data/globalLeagues';
import { getRealLifeHonorsForClubName } from '../data/realLifeAwardsCatalog';
import { ClubBadge } from './ClubBadge';
import { LeagueLogo, NationFlag } from './MediaVisuals';
import { motion } from 'motion/react';
import { FMStarRating, FMMoraleIndicator, PlayerStatusCues } from './FMWidgets';
import { MOTION_TIMING, SMOOTH_EASE, ViewportModalPortal } from './FMWidgets';

interface ClubProfileModalProps {
  clubId: string;
  career: CareerState;
  lang: Language;
  onClose: () => void;
  onSelectPlayer: (player: Player) => void;
  onScoutClub: (clubId: string) => void;
}

export const ClubProfileModal: React.FC<ClubProfileModalProps> = ({
  clubId,
  career,
  lang,
  onClose,
  onSelectPlayer,
  onScoutClub,
}) => {
  const club = career.clubs[clubId];
  if (!club) return null;

  const isUserClub = club.id === career.userClubId;
  const isAsian = club.region === 'ASIA';
  const philosophy = club.tactics.activePhilosophyId
    ? getPhilosophyById(club.tactics.activePhilosophyId)
    : undefined;
  const aiHeadCoach =
    !isUserClub
      ? club.headCoach ?? (club.headCoachId ? career.worldManagers?.[club.headCoachId] : undefined)
      : undefined;

  const squad = useMemo(
    () =>
      Object.values(career.players)
        .filter((p) => p.clubId === club.id && !p.isAcademy)
        .sort((a, b) => b.ca - a.ca),
    [career.players, club.id],
  );

  // Determine league rank & standing entry (Global, Asian, or Legacy Indonesian)
  const standingInfo = useMemo(() => {
    if (career.isGlobalWorld && club.worldLeagueId) {
      const table = getSortedWorldLeagueStandings(
        career,
        club.worldLeagueId,
        club.group !== 'NATIONAL' ? club.group : undefined,
      );
      const idx = table.findIndex((t) => t.clubId === club.id);
      if (idx >= 0) return { rank: idx + 1, entry: table[idx], total: table.length };
    }
    if (isAsian && club.asianLeagueId && career.asianStandings?.[club.asianLeagueId]) {
      const table = [...career.asianStandings[club.asianLeagueId]].sort(
        (a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf,
      );
      const idx = table.findIndex((t) => t.clubId === club.id);
      return idx >= 0 ? { rank: idx + 1, entry: table[idx], total: table.length } : null;
    }
    const table = getSortedStandings(career, club.tier, club.group);
    const idx = table.findIndex((t) => t.clubId === club.id);
    return idx >= 0 ? { rank: idx + 1, entry: table[idx], total: table.length } : null;
  }, [career, club, isAsian]);

  const leagueLabel = club.worldLeagueId
    ? getLeagueMeta(club.worldLeagueId)?.name ?? TIER_LABELS[club.tier][lang]
    : isAsian && club.asianLeagueId
    ? ASIAN_LEAGUE_LABELS[club.asianLeagueId][lang]
    : TIER_LABELS[club.tier][lang];

  const unscoutedCount = squad.filter((p) => !getPlayerScoutView(p, career).isExact).length;

  return (
    <ViewportModalPortal
      onClose={onClose}
      zIndexClass="z-[70]"
      alignClass="items-end justify-center p-0 sm:items-center sm:p-4"
      backdropClassName="bg-black/75 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 10 }}
        transition={{ duration: MOTION_TIMING.modalEnter, ease: SMOOTH_EASE }}
        className="flex h-[94dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-slate-700/80 bg-[#0E172A] shadow-2xl sm:h-auto sm:max-h-[90dvh] sm:max-w-4xl sm:rounded-xl sm:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Sticky Title + Close Bar (Mobile) */}
        <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#0E172A]/95 px-3 py-2 backdrop-blur-md sm:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <ClubBadge
              clubId={club.id}
              clubName={club.name}
              shortName={club.shortName}
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              size={26}
            />
            <h2 className="truncate font-display text-sm font-bold text-white">{club.name}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Unified Scrollable Sheet (Club header bio + actions + coach + squad scroll seamlessly) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* Club Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-3 py-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <ClubBadge
              clubId={club.id}
              clubName={club.name}
              shortName={club.shortName}
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              size={48}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-display text-base font-bold text-white sm:text-xl">
                  {club.name}
                </h2>
                {isUserClub && (
                  <span className="font-mono text-xs font-semibold text-[#10B981]">
                    · {lang === 'id' ? 'Klub Anda' : 'Your Club'}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 text-[#38BDF8]">
                  {club.nationId && <NationFlag nationId={club.nationId} size={11} />}
                  {club.worldLeagueId ? (
                    <LeagueLogo
                      leagueId={club.worldLeagueId}
                      shortName={leagueLabel}
                      division={club.division ?? (club.tier === 'LIGA_1' ? 1 : 2)}
                      size={16}
                    />
                  ) : (
                    <Globe2 className="h-3.5 w-3.5" />
                  )}
                  {leagueLabel}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-500" />
                  {club.city}, {club.country ?? 'Indonesia'}
                </span>
                <span>·</span>
                <span>{club.stadium}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isUserClub && unscoutedCount > 0 && (
              <button
                onClick={() => onScoutClub(club.id)}
                className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#38BDF8]/20 whitespace-nowrap"
              >
                <Eye className="h-3.5 w-3.5" />
                {lang === 'id'
                  ? `Pantau Skuad (${unscoutedCount})`
                  : `Scout Squad (${unscoutedCount})`}
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close"
              className="hidden h-10 w-10 items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white sm:flex"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-2.5 pb-8 sm:p-5">
          {/* Head Coach Profile Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-800/90 bg-[#0A1222] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]">
                <UserCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'id' ? 'Pelatih Kepala' : 'Head Coach'}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-white">
                  <span className="truncate">
                    {isUserClub ? career.managerName : aiHeadCoach?.name ?? (lang === 'id' ? 'Pelatih Interim' : 'Interim Manager')}
                  </span>
                  {isUserClub && (
                    <span className="rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#10B981]">
                      {lang === 'id' ? 'Anda' : 'You'}
                    </span>
                  )}
                  {aiHeadCoach?.isRegenFromPlayer && (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      {lang === 'id' ? 'Eks-Pemain' : 'Ex-Player'}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isUserClub
                    ? `${career.managerProfile?.nationality ?? 'Indonesia'}`
                    : aiHeadCoach
                    ? `${aiHeadCoach.nationality} · ${lang === 'id' ? `${aiHeadCoach.age} th` : `Age ${aiHeadCoach.age}`}`
                    : club.country ?? ''}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded border border-slate-700/80 bg-[#0E172A] px-2 py-1 font-mono font-semibold text-slate-200">
                {isUserClub ? club.tactics.formation : aiHeadCoach?.preferredFormation ?? club.tactics.formation}
              </span>
              <span className="rounded border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2 py-1 font-semibold text-[#38BDF8]">
                {isUserClub
                  ? philosophy
                    ? lang === 'id'
                      ? philosophy.nameId
                      : philosophy.nameEn
                    : club.tactics.teamInstructions.mentality
                  : aiHeadCoach?.tacticalStyle ?? club.tactics.teamInstructions.mentality}
              </span>
              {!isUserClub && aiHeadCoach && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-500/25 bg-amber-500/10 px-2 py-1 font-mono text-amber-300 tabular-nums">
                  <Trophy className="h-3 w-3" />
                  {aiHeadCoach.trophies}
                </span>
              )}
            </div>
          </div>

          {/* Club Overview Strip */}
          <div className="grid grid-cols-2 gap-3 border-b border-slate-800 pb-4 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-800/80 bg-[#0A1222] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                {lang === 'id' ? 'Peringkat & Form' : 'Rank & Form'}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold text-white tabular-nums">
                  {standingInfo ? `#${standingInfo.rank}` : '—'}
                </span>
                {standingInfo && (
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {standingInfo.entry.points} {lang === 'id' ? 'pts' : 'pts'}
                  </span>
                )}
              </div>
              {standingInfo && standingInfo.entry.form.length > 0 && (
                <div className="mt-1 flex items-center gap-1 font-mono text-[11px]">
                  {standingInfo.entry.form.map((f, idx) => (
                    <span
                      key={idx}
                      className={
                        f === 'W'
                          ? 'font-bold text-[#10B981]'
                          : f === 'D'
                          ? 'text-slate-400'
                          : 'font-bold text-red-400'
                      }
                    >
                      {f}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0A1222] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Shield className="h-3.5 w-3.5 text-[#38BDF8]" />
                {lang === 'id' ? 'Skema & Filosofi' : 'Shape & Philosophy'}
              </div>
              <div className="mt-1 font-mono text-base font-bold text-slate-100">
                {club.tactics.formation}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-400">
                {philosophy ? (lang === 'id' ? philosophy.nameId : philosophy.nameEn) : club.tactics.teamInstructions.mentality}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0A1222] p-3">
              <div className="text-[11px] text-slate-400">
                {lang === 'id' ? 'Reputasi & Stadion' : 'Reputation & Stadium'}
              </div>
              <div className="mt-1 font-mono text-base font-bold text-slate-100 tabular-nums">
                {club.reputation}/100
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                {club.finances.stadiumCapacity.toLocaleString('id-ID')}{' '}
                {lang === 'id' ? 'kursi' : 'seats'}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0A1222] p-3">
              <div className="text-[11px] text-slate-400">
                {lang === 'id' ? 'Kekuatan Finansial' : 'Financial Status'}
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-[#10B981] tabular-nums">
                {club.finances.transferBudget >= 50_000_000_000
                  ? lang === 'id'
                    ? 'Sangat Kaya'
                    : 'Rich'
                  : club.finances.transferBudget >= 12_000_000_000
                  ? lang === 'id'
                    ? 'Kuat'
                    : 'Strong'
                  : lang === 'id'
                  ? 'Stabil'
                  : 'Stable'}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                {isUserClub
                  ? formatIDR(club.finances.transferBudget, lang)
                  : `${lang === 'id' ? 'Akademi' : 'Academy'} Lv.${club.finances.academyLevel}`}
              </div>
            </div>
          </div>

          {/* Pre-2026 Real-Life Club Award Winners */}
          {(() => {
            const realClubHonors = getRealLifeHonorsForClubName(club.name);
            if (realClubHonors.length === 0) return null;
            return (
              <div className="mt-4 rounded-lg border border-slate-800 bg-[#0A1222]">
                <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    <Trophy className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'id'
                        ? 'Peraih Penghargaan Klub (2020–2025)'
                        : 'Club Award Winners (2020–2025)'}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {realClubHonors.length}
                  </span>
                </div>
                <div className="divide-y divide-slate-800/70">
                  {realClubHonors.map((rh) => (
                    <div
                      key={rh.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-white">
                          {rh.winnerName}{' '}
                          <span className="font-normal text-slate-400">
                            · {lang === 'id' ? rh.awardTitleId : rh.awardTitleEn}
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {rh.seasonLabel} · {lang === 'id' ? rh.statNoteId : rh.statNoteEn}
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

          {/* Squad List honoring Scouting Fog-of-War */}
          <div className="mt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#38BDF8]" />
                <h3 className="font-display text-sm font-bold text-slate-100">
                  {lang === 'id' ? `Daftar Skuad Utama (${squad.length})` : `First-Team Squad (${squad.length})`}
                </h3>
              </div>
              {!isUserClub && unscoutedCount > 0 && (
                <span className="text-[11px] text-slate-400">
                  {lang === 'id'
                    ? 'CA/PA pemain belum terkenal disembunyikan hingga dipantau scout'
                    : 'Unfamiliar players show FM star estimates until scouted'}
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full min-w-[580px] text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0A1222] text-[11px] text-slate-400">
                  <tr>
                    <th className="sticky left-0 z-10 bg-[#0A1222] px-3 py-2.5 font-medium">{lang === 'id' ? 'Pemain' : 'Player'}</th>
                    <th className="px-2.5 py-2.5 font-medium">{lang === 'id' ? 'Pos' : 'Pos'}</th>
                    <th className="px-2.5 py-2.5 font-medium">{lang === 'id' ? 'Usia' : 'Age'}</th>
                    <th className="px-2.5 py-2.5 font-medium">{lang === 'id' ? 'Penilaian' : 'Ability'}</th>
                    <th className="px-2.5 py-2.5 font-medium">{lang === 'id' ? 'Potensi' : 'Potential'}</th>
                    <th className="px-2.5 py-2.5 font-medium">{lang === 'id' ? 'Status' : 'Status'}</th>
                    <th className="px-3 py-2.5 text-right font-medium">{lang === 'id' ? 'Nilai Pasar' : 'Value'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {squad.map((p) => {
                    const scout = getPlayerScoutView(p, career);
                    return (
                      <tr
                        key={p.id}
                        onClick={() => {
                          onClose();
                          onSelectPlayer(p);
                        }}
                        className="cursor-pointer transition-colors hover:bg-[#152238]/70"
                      >
                        <td className="sticky left-0 z-10 bg-[#0E172A] px-3 py-2.5">
                          <div className="font-semibold text-slate-100">{p.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {p.nationality}
                            {p.isForeign ? ` · ${lang === 'id' ? 'Asing' : 'Foreign'}` : ''}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 font-mono font-semibold text-[#38BDF8]">
                          {p.position}
                        </td>
                        <td className="px-2.5 py-2.5 font-mono text-slate-300 tabular-nums">
                          {p.age}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <FMStarRating stars={scout.caStars} size="xs" />
                            <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                              {scout.caText}
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <FMStarRating stars={scout.paStars} tone="sky" size="xs" />
                            <span className="font-mono text-[11px] text-[#38BDF8] tabular-nums">
                              {scout.paText}
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5">
                          <div className="flex items-center gap-2">
                            <FMMoraleIndicator morale={p.morale} lang={lang} compact />
                            <PlayerStatusCues player={p} lang={lang} />
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-200 tabular-nums">
                          {formatIDR(p.marketValue, lang)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      </motion.div>
    </ViewportModalPortal>
  );
};
