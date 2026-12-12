import React, { useMemo, useState } from 'react';
import { BarChart3, Calendar, ChevronRight, Flame } from 'lucide-react';
import {
  CareerState,
  Language,
  RivalryAtmosphereLevel,
  RivalryHeatLevel,
  RivalryMatchLogEntry,
  RivalryProfile,
} from '../types/game';
import { getUserRivalryProfiles } from '../engine/rivalryEngine';
import { ClubBadge } from './ClubBadge';

interface RivalryTrackerPanelProps {
  career: CareerState;
  lang: Language;
  onInspectClub?: (clubId: string) => void;
  onOpenMatchAnalytics?: (matchId: string) => void;
}

type RivalListFilter = 'ALL' | 'PLAYED' | 'HIGH_HEAT';
type MatchLogFilter = 'ALL' | 'CAREER' | 'FLASHPOINTS';

function heatMeta(level: RivalryHeatLevel, lang: Language): {
  label: string;
  textClass: string;
  barClass: string;
} {
  if (level === 'BOILING') {
    return {
      label: lang === 'id' ? 'Titik Didih' : 'Boiling Point',
      textClass: 'text-red-400',
      barClass: 'bg-red-500',
    };
  }
  if (level === 'FIERCE') {
    return {
      label: lang === 'id' ? 'Memanas' : 'Fierce',
      textClass: 'text-orange-400',
      barClass: 'bg-orange-500',
    };
  }
  if (level === 'HEATED') {
    return {
      label: lang === 'id' ? 'Tegang' : 'Heated',
      textClass: 'text-amber-400',
      barClass: 'bg-amber-400',
    };
  }
  return {
    label: lang === 'id' ? 'Membara Ringan' : 'Simmering',
    textClass: 'text-[#38BDF8]',
    barClass: 'bg-[#38BDF8]',
  };
}

function atmosphereMeta(level: RivalryAtmosphereLevel, lang: Language): {
  label: string;
  textClass: string;
} {
  if (level === 'CAULDRON') {
    return {
      label: lang === 'id' ? 'Kawah Membara' : 'Cauldron',
      textClass: 'text-red-400',
    };
  }
  if (level === 'ELECTRIC') {
    return {
      label: lang === 'id' ? 'Bergelora' : 'Electric',
      textClass: 'text-orange-400',
    };
  }
  if (level === 'CHARGED') {
    return {
      label: lang === 'id' ? 'Tegang' : 'Charged',
      textClass: 'text-amber-400',
    };
  }
  return {
    label: lang === 'id' ? 'Hangat' : 'Lively',
    textClass: 'text-[#38BDF8]',
  };
}

function tierLabel(tier: RivalryProfile['tier'], lang: Language): string {
  if (tier === 'CITY_DERBY') return lang === 'id' ? 'Derbi Sekota' : 'City Derby';
  if (tier === 'HISTORIC_RIVAL') return lang === 'id' ? 'Rival Klasik' : 'Historic Rivalry';
  return lang === 'id' ? 'Rival Regional' : 'Regional Rival';
}

export const RivalryTrackerPanel: React.FC<RivalryTrackerPanelProps> = ({
  career,
  lang,
  onInspectClub,
  onOpenMatchAnalytics,
}) => {
  const userClub = career.clubs[career.userClubId];
  const profiles = useMemo(() => getUserRivalryProfiles(career), [career]);

  const [rivalFilter, setRivalFilter] = useState<RivalListFilter>('ALL');
  const [matchFilter, setMatchFilter] = useState<MatchLogFilter>('ALL');
  const [selectedRivalId, setSelectedRivalId] = useState<string>(
    () => profiles[0]?.rivalClubId ?? '',
  );

  const visibleRivals = useMemo(() => {
    if (rivalFilter === 'PLAYED') return profiles.filter((p) => p.careerMatchesCount > 0);
    if (rivalFilter === 'HIGH_HEAT') return profiles.filter((p) => p.heatScore >= 70);
    return profiles;
  }, [profiles, rivalFilter]);

  const activeProfile = useMemo(() => {
    return (
      visibleRivals.find((p) => p.rivalClubId === selectedRivalId) ??
      profiles.find((p) => p.rivalClubId === selectedRivalId) ??
      visibleRivals[0] ??
      profiles[0] ??
      null
    );
  }, [visibleRivals, profiles, selectedRivalId]);

  const filteredMatches = useMemo<RivalryMatchLogEntry[]>(() => {
    if (!activeProfile) return [];
    if (matchFilter === 'CAREER') {
      return activeProfile.matches.filter((m) => !m.isPreCareerArchive);
    }
    if (matchFilter === 'FLASHPOINTS') {
      return activeProfile.matches.filter(
        (m) => m.controversialRedCard || m.lateEqualizer || m.lateWinner || m.varControversy,
      );
    }
    return activeProfile.matches;
  }, [activeProfile, matchFilter]);

  const validMatchRecordIds = useMemo(
    () => new Set(career.matchRecords.map((r) => r.id)),
    [career.matchRecords],
  );

  if (!userClub || profiles.length === 0) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#0E172A] p-8 text-center text-sm text-slate-400">
        <Flame className="h-7 w-7 text-slate-600" />
        <p className="font-display font-semibold text-white">
          {lang === 'id' ? 'Belum Ada Rival Regional Tercatat' : 'No Regional Rivals Tracked Yet'}
        </p>
        <p className="max-w-md text-xs text-slate-400">
          {lang === 'id'
            ? 'Pertemuan liga dan piala melawan klub sekota maupun satu wilayah akan otomatis terekam di sini.'
            : 'League and cup meetings against city and regional neighbors will be tracked here automatically.'}
        </p>
      </section>
    );
  }

  const rivalClub = activeProfile ? career.clubs[activeProfile.rivalClubId] : null;
  const activeHeat = activeProfile ? heatMeta(activeProfile.heatLevel, lang) : null;
  const activeAtmosphere = activeProfile
    ? atmosphereMeta(activeProfile.atmosphereLevel, lang)
    : null;

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
      {/* Top Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-bold text-white">
            {lang === 'id' ? 'Pelacak Rivalitas Regional' : 'Regional Rivalry Tracker'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {lang === 'id'
              ? 'Rekam jejak pertemuan historis dan Heat Score yang naik saat kartu merah kontroversial atau gol penyeimbang menit akhir.'
              : 'Historical head-to-head outcomes and live Heat Score amplified by controversial red cards and late equalizers.'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#070D1A] p-1">
          {(
            [
              ['ALL', lang === 'id' ? `Semua (${profiles.length})` : `All (${profiles.length})`],
              [
                'PLAYED',
                lang === 'id'
                  ? `Musim Ini (${profiles.filter((p) => p.careerMatchesCount > 0).length})`
                  : `Career (${profiles.filter((p) => p.careerMatchesCount > 0).length})`,
              ],
              [
                'HIGH_HEAT',
                lang === 'id'
                  ? `Panas 70+ (${profiles.filter((p) => p.heatScore >= 70).length})`
                  : `Heat 70+ (${profiles.filter((p) => p.heatScore >= 70).length})`,
              ],
            ] as const
          ).map(([fid, lbl]) => (
            <button
              key={fid}
              type="button"
              onClick={() => setRivalFilter(fid)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                rivalFilter === fid
                  ? 'bg-[#152238] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Workspace: Left Rival Directory (4 cols) + Right Rivalry Dossier (8 cols) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-800 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left Rail: Regional Rival Directory */}
        <div className="min-h-0 overflow-y-auto bg-[#09101F] lg:col-span-4">
          {visibleRivals.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              {lang === 'id'
                ? 'Tidak ada rival pada filter ini. Mainkan laga derbi atau pilih Semua.'
                : 'No rivals match this filter yet. Play a derby match or switch back to All.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {visibleRivals.map((prof) => {
                const club = career.clubs[prof.rivalClubId];
                if (!club) return null;
                const isSelected = activeProfile?.rivalClubId === prof.rivalClubId;
                const hm = heatMeta(prof.heatLevel, lang);
                return (
                  <button
                    key={prof.rivalClubId}
                    type="button"
                    onClick={() => setSelectedRivalId(prof.rivalClubId)}
                    className={`flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#152238]/85 text-white'
                        : 'text-slate-300 hover:bg-[#111C31]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ClubBadge
                          shortName={club.shortName}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          size={28}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-display text-sm font-bold text-white">
                            {club.name}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {lang === 'id' ? prof.derbyNameId : prof.derbyNameEn}
                            <span aria-hidden="true"> · </span>
                            {lang === 'id' ? prof.regionLabelId : prof.regionLabelEn}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className={`font-mono text-base font-bold tabular-nums ${hm.textClass}`}>
                          {prof.heatScore}
                        </div>
                        <div className="text-[11px] text-slate-400">{hm.label}</div>
                      </div>
                    </div>

                    {/* Thin Heat Meter Bar */}
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${hm.barClass}`}
                        style={{ width: `${prof.heatScore}%` }}
                      />
                    </div>

                    {/* Clean Unboxed Metadata Row */}
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="font-mono tabular-nums">
                        {prof.wins}W - {prof.draws}D - {prof.losses}L
                        <span aria-hidden="true"> · </span>
                        {prof.played} {lang === 'id' ? 'laga' : 'mtgs'}
                      </span>
                      <span className="truncate font-mono text-[11px] text-[#10B981] tabular-nums">
                        +{prof.homeMoraleBonus} {lang === 'id' ? 'Moral Kandang' : 'Home Morale'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Main Stage: Selected Rivalry Dossier & Historical Match Log */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:col-span-8">
          {activeProfile && rivalClub && activeHeat ? (
            <>
              {/* Matchup Masthead */}
              <div className="border-b border-slate-800 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex items-center gap-2 shrink-0">
                      <ClubBadge
                        shortName={userClub.shortName}
                        primaryColor={userClub.primaryColor}
                        secondaryColor={userClub.secondaryColor}
                        size={36}
                      />
                      <span className="font-mono text-xs font-semibold text-slate-500">vs</span>
                      <ClubBadge
                        shortName={rivalClub.shortName}
                        primaryColor={rivalClub.primaryColor}
                        secondaryColor={rivalClub.secondaryColor}
                        size={36}
                      />
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold text-white leading-tight">
                        {lang === 'id' ? activeProfile.derbyNameId : activeProfile.derbyNameEn}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                        <span>{userClub.name}</span>
                        <span aria-hidden="true">vs</span>
                        {onInspectClub ? (
                          <button
                            type="button"
                            onClick={() => onInspectClub(rivalClub.id)}
                            className="font-semibold text-slate-200 underline-offset-2 hover:text-[#38BDF8] hover:underline"
                          >
                            {rivalClub.name}
                          </button>
                        ) : (
                          <span className="font-semibold text-slate-200">{rivalClub.name}</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'id' ? activeProfile.regionLabelId : activeProfile.regionLabelEn}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tierLabel(activeProfile.tier, lang)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Next Meeting Info (clean unboxed text) */}
                  {activeProfile.nextMeeting && (
                    <div className="flex items-center gap-2 text-xs text-slate-300 shrink-0">
                      <Calendar className="h-3.5 w-3.5 text-[#38BDF8]" />
                      <span>
                        {lang === 'id' ? 'Pertemuan Berikutnya' : 'Next Meeting'}:{' '}
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {activeProfile.nextMeeting.date}
                        </span>
                        <span aria-hidden="true"> · </span>
                        {activeProfile.nextMeeting.isHome
                          ? lang === 'id'
                            ? 'Kandang'
                            : 'Home'
                          : lang === 'id'
                          ? 'Tandang'
                          : 'Away'}
                        <span aria-hidden="true"> · </span>
                        {lang === 'id'
                          ? activeProfile.nextMeeting.competitionLabelId
                          : activeProfile.nextMeeting.competitionLabelEn}
                      </span>
                    </div>
                  )}
                </div>

                {/* Dual Telemetry Strip: Heat Score + Visual Match Atmosphere Intensity Bar */}
                <div className="mt-4 grid grid-cols-1 divide-y divide-slate-800/80 rounded-lg bg-[#070D1A] xl:grid-cols-2 xl:divide-x xl:divide-y-0">
                  {/* Left: Rivalry Heat Score */}
                  <div className="px-4 py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs font-semibold text-slate-300">
                          {lang === 'id' ? 'Heat Score' : 'Heat Score'}
                        </span>
                        <span className={`font-mono text-2xl font-bold tabular-nums ${activeHeat.textClass}`}>
                          {activeProfile.heatScore}
                          <span className="text-xs font-normal text-slate-500">/100</span>
                        </span>
                        <span className={`text-xs font-semibold ${activeHeat.textClass}`}>
                          {activeHeat.label}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {activeProfile.lastMatchHeatDelta > 0
                          ? lang === 'id'
                            ? `Laga terakhir +${activeProfile.lastMatchHeatDelta}`
                            : `Last clash +${activeProfile.lastMatchHeatDelta}`
                          : lang === 'id'
                          ? `Dasar ${activeProfile.baseHeat}`
                          : `Base ${activeProfile.baseHeat}`}
                      </div>
                    </div>

                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${activeHeat.barClass}`}
                        style={{ width: `${activeProfile.heatScore}%` }}
                      />
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                      <span className="text-red-300">
                        {lang === 'id' ? 'Kartu Merah +14..+18' : 'Red Card +14..+18'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-300">
                        {lang === 'id' ? "Penyeimbang 80'+ +12..+15" : "Late Equalizer 80'+ +12..+15"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-300">VAR +5</span>
                    </div>
                  </div>

                  {/* Right: Visual Match Atmosphere Intensity Bar & Home Morale Bonus */}
                  {activeAtmosphere && (
                    <div className="px-4 py-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-xs font-semibold text-slate-300">
                            {lang === 'id' ? 'Atmosfer Pertandingan' : 'Match Atmosphere'}
                          </span>
                          <span className={`font-mono text-2xl font-bold tabular-nums ${activeAtmosphere.textClass}`}>
                            {activeProfile.atmosphereScore}
                            <span className="text-xs font-normal text-slate-500">/100</span>
                          </span>
                          <span className={`text-xs font-semibold ${activeAtmosphere.textClass}`}>
                            {activeAtmosphere.label}
                          </span>
                        </div>

                        <div className="font-mono text-xs font-bold text-[#10B981] tabular-nums">
                          +{activeProfile.homeMoraleBonus}{' '}
                          {lang === 'id' ? 'Moral Kandang' : 'Home Morale'}
                        </div>
                      </div>

                      {/* 12-Segment Visual Crowd Intensity Bar */}
                      <div
                        className="mt-2.5 grid grid-cols-12 gap-1"
                        role="meter"
                        aria-label={lang === 'id' ? 'Intensitas Atmosfer Pertandingan' : 'Match Atmosphere Intensity'}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={activeProfile.atmosphereScore}
                      >
                        {Array.from({ length: 12 }, (_, idx) => {
                          const threshold = Math.round(((idx + 1) / 12) * 100);
                          const filled = activeProfile.atmosphereScore >= threshold - 4;
                          const segColor =
                            idx >= 9
                              ? 'bg-red-500'
                              : idx >= 6
                              ? 'bg-orange-500'
                              : idx >= 3
                              ? 'bg-amber-400'
                              : 'bg-[#38BDF8]';
                          return (
                            <div
                              key={idx}
                              className={`h-2.5 rounded-sm transition-opacity duration-200 ${
                                filled ? segColor : 'bg-slate-800/90'
                              }`}
                            />
                          );
                        })}
                      </div>

                      {/* Formula Drivers & High-Heat Derby Morale Effect */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-slate-400">
                        <span className="font-mono tabular-nums">
                          Heat {activeProfile.heatScore}
                          <span aria-hidden="true"> · </span>
                          {activeProfile.played} {lang === 'id' ? 'Laga Historis' : 'Historical Meetings'} (+
                          {activeProfile.historyAtmosphereBonus})
                        </span>
                        <span
                          className={
                            activeProfile.isHighHeatDerby
                              ? 'font-semibold text-amber-300'
                              : 'text-slate-400'
                          }
                        >
                          {activeProfile.isHighHeatDerby
                            ? lang === 'id'
                              ? 'Lonjakan Derbi Panas Aktif'
                              : 'High-Heat Derby Surge Active'
                            : lang === 'id'
                            ? 'Dorongan Kandang Standar'
                            : 'Standard Home Lift'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4-Column Head-to-Head Summary Strip */}
                <div className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-800/80 pt-3.5 sm:grid-cols-4">
                  <div>
                    <div className="text-xs text-slate-400">
                      {lang === 'id' ? 'Rekor H2H (M-S-K)' : 'H2H Record (W-D-L)'}
                    </div>
                    <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                      <span className="text-[#10B981]">{activeProfile.wins}</span>
                      <span className="text-slate-500"> - </span>
                      <span className="text-slate-200">{activeProfile.draws}</span>
                      <span className="text-slate-500"> - </span>
                      <span className="text-red-400">{activeProfile.losses}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {activeProfile.played} {lang === 'id' ? 'pertemuan' : 'meetings'}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400">
                      {lang === 'id' ? 'Agregat Gol' : 'Goals For / Against'}
                    </div>
                    <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
                      {activeProfile.goalsFor} – {activeProfile.goalsAgainst}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {lang === 'id' ? 'Selisih' : 'Diff'}{' '}
                      {activeProfile.goalsFor - activeProfile.goalsAgainst > 0 ? '+' : ''}
                      {activeProfile.goalsFor - activeProfile.goalsAgainst}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400">
                      {lang === 'id' ? 'Kartu Merah Kontroversial' : 'Controversial Red Cards'}
                    </div>
                    <div className="mt-0.5 font-mono text-base font-bold text-red-400 tabular-nums">
                      {activeProfile.controversialRedCardsTotal}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {activeProfile.varControversiesTotal}{' '}
                      {lang === 'id' ? 'insiden VAR' : 'VAR incidents'}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400">
                      {lang === 'id' ? 'Gol Penyeimbang Akhir' : 'Late Equalizers'}
                    </div>
                    <div className="mt-0.5 font-mono text-base font-bold text-amber-400 tabular-nums">
                      {activeProfile.lateEqualizersTotal}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {lang === 'id' ? "Menit 80' ke atas" : "80th minute or later"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Historical Match Outcomes Log */}
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-2.5">
                  <h4 className="font-display text-xs font-bold text-slate-200">
                    {lang === 'id' ? 'Riwayat Hasil Pertandingan' : 'Historical Match Outcomes'}
                  </h4>

                  <div className="flex items-center gap-1 rounded-lg bg-[#070D1A] p-0.5">
                    {(
                      [
                        ['ALL', lang === 'id' ? 'Semua' : 'All'],
                        ['CAREER', lang === 'id' ? 'Laga Karier' : 'Career Only'],
                        ['FLASHPOINTS', lang === 'id' ? 'Insiden Panas' : 'Flashpoints'],
                      ] as const
                    ).map(([mf, lbl]) => (
                      <button
                        key={mf}
                        type="button"
                        onClick={() => setMatchFilter(mf)}
                        className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          matchFilter === mf
                            ? 'bg-[#152238] text-[#38BDF8]'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredMatches.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-slate-400">
                    {matchFilter === 'CAREER'
                      ? lang === 'id'
                        ? 'Belum ada laga karier yang dimainkan melawan rival ini. Hasil laga resmi Anda akan muncul di sini.'
                        : 'No career matches played against this rival yet. Your played fixtures will appear here immediately.'
                      : lang === 'id'
                      ? 'Belum ada insiden kartu merah kontroversial atau gol penyeimbang menit akhir dalam pertemuan yang tercatat.'
                      : 'No controversial red cards or late equalizers recorded in these meetings yet.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/70">
                    {filteredMatches.map((m) => {
                      const home = career.clubs[m.homeClubId];
                      const away = career.clubs[m.awayClubId];
                      const userIsHome = m.homeClubId === career.userClubId;
                      const gf = userIsHome ? m.homeGoals : m.awayGoals;
                      const ga = userIsHome ? m.awayGoals : m.homeGoals;
                      const outcome = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
                      const outcomeLabel =
                        outcome === 'W'
                          ? lang === 'id'
                            ? 'Menang'
                            : 'Win'
                          : outcome === 'L'
                          ? lang === 'id'
                            ? 'Kalah'
                            : 'Loss'
                          : lang === 'id'
                          ? 'Imbang'
                          : 'Draw';
                      const outcomeColor =
                        outcome === 'W'
                          ? 'text-[#10B981]'
                          : outcome === 'L'
                          ? 'text-red-400'
                          : 'text-slate-300';

                      const canInspectAnalytics = Boolean(
                        onOpenMatchAnalytics &&
                          m.matchRecordId &&
                          validMatchRecordIds.has(m.matchRecordId),
                      );

                      return (
                        <div
                          key={m.id}
                          className="flex flex-col justify-between gap-2 px-5 py-3 transition-colors hover:bg-[#111C31]/55 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            {/* Date · Competition · Archive/Career · Heat Impact */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                              <span className="font-mono tabular-nums">{m.date}</span>
                              <span aria-hidden="true">·</span>
                              <span>{lang === 'id' ? m.competitionLabelId : m.competitionLabelEn}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {m.isPreCareerArchive
                                  ? lang === 'id'
                                    ? 'Arsip Historis'
                                    : 'Historical Archive'
                                  : lang === 'id'
                                  ? `Musim ${m.season}`
                                  : `Season ${m.season}`}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  m.heatDelta >= 12
                                    ? 'text-red-400'
                                    : m.heatDelta >= 7
                                    ? 'text-amber-400'
                                    : 'text-slate-300'
                                }`}
                              >
                                +{m.heatDelta} Heat
                              </span>
                            </div>

                            {/* Scoreline Row */}
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                              <span
                                className={`w-12 shrink-0 text-xs font-bold ${outcomeColor}`}
                              >
                                {outcomeLabel}
                              </span>
                              <span
                                className={
                                  m.homeClubId === career.userClubId
                                    ? 'font-bold text-white'
                                    : 'font-medium text-slate-200'
                                }
                              >
                                {home?.name ?? m.homeClubId}
                              </span>
                              <span className="font-mono text-sm font-bold text-white tabular-nums">
                                {m.homeGoals} – {m.awayGoals}
                              </span>
                              <span
                                className={
                                  m.awayClubId === career.userClubId
                                    ? 'font-bold text-white'
                                    : 'font-medium text-slate-200'
                                }
                              >
                                {away?.name ?? m.awayClubId}
                              </span>
                            </div>

                            {/* Flashpoint / Drama Line (unboxed text, semantic color + explicit wording) */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                              {m.controversialRedCard && (
                                <span className="font-semibold text-red-400">
                                  {m.redCardViaVar
                                    ? lang === 'id'
                                      ? `Kartu Merah VAR${m.redCardMinute ? ` ${m.redCardMinute}'` : ''}`
                                      : `VAR Red Card${m.redCardMinute ? ` ${m.redCardMinute}'` : ''}`
                                    : lang === 'id'
                                    ? `Kartu Merah Kontroversial${m.redCardMinute ? ` ${m.redCardMinute}'` : ''}`
                                    : `Controversial Red Card${m.redCardMinute ? ` ${m.redCardMinute}'` : ''}`}
                                  {m.redCardPlayerName ? ` (${m.redCardPlayerName})` : ''}
                                </span>
                              )}
                              {m.controversialRedCard && m.lateEqualizer && (
                                <span className="text-slate-500" aria-hidden="true">
                                  ·
                                </span>
                              )}
                              {m.lateEqualizer && (
                                <span className="font-semibold text-amber-400">
                                  {lang === 'id'
                                    ? `Gol Penyeimbang Akhir${m.lateEqualizerMinute ? ` ${m.lateEqualizerMinute}'` : ''}`
                                    : `Late Equalizer${m.lateEqualizerMinute ? ` ${m.lateEqualizerMinute}'` : ''}`}
                                </span>
                              )}
                              {!m.controversialRedCard && !m.lateEqualizer && (
                                <span className="text-slate-400">
                                  {lang === 'id' ? m.dramaSummaryId : m.dramaSummaryEn}
                                </span>
                              )}
                            </div>
                          </div>

                          {canInspectAnalytics && (
                            <button
                              type="button"
                              onClick={() => onOpenMatchAnalytics!(m.matchRecordId!)}
                              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-1.5 text-xs font-semibold text-[#38BDF8] transition-colors hover:border-[#38BDF8]/60 hover:bg-[#152238] whitespace-nowrap sm:self-center"
                            >
                              <BarChart3 className="h-3.5 w-3.5" />
                              <span>{lang === 'id' ? 'Analitik' : 'Analytics'}</span>
                              <ChevronRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
};
