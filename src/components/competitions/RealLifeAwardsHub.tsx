import React, { useMemo, useState } from 'react';
import { Award, ChevronDown, ChevronUp, Crown, Globe2, Shield, Trophy, Users } from 'lucide-react';
import type { AwardNomineeEntry, CareerState, Language, Player } from '../../types/game';
import {
  HISTORICAL_AWARD_WINNERS_2020_2025,
  normalizeHonorKey,
  type HistoricalAwardWinner,
} from '../../data/realLifeAwardsCatalog';
import { computeRealLifeGlobalRaces } from '../../engine/realLifeAwardsEngine';
import { MEDIA_POSTERS } from '../../data/mediaChannels';
import { ClubBadge } from '../ClubBadge';

interface RealLifeAwardsHubProps {
  career: CareerState;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
}

type HubTab = 'voting' | 'hof' | 'fifpro';
type RaceCategoryKey =
  | 'ballonDor'
  | 'fifaTheBest'
  | 'gerdMuller'
  | 'europeanGoldenShoe'
  | 'yashin'
  | 'kopa'
  | 'goldenBoy'
  | 'johanCruyff';
type RegionFilter = 'ALL' | 'GLOBAL' | 'EUROPE' | 'ASIA' | 'INDONESIA';

const RACE_CATEGORIES: Array<{
  key: RaceCategoryKey;
  labelId: string;
  labelEn: string;
  subId: string;
  subEn: string;
  isManager?: boolean;
  isScoreMode?: boolean;
}> = [
  {
    key: 'ballonDor',
    labelId: "Ballon d'Or",
    labelEn: "Ballon d'Or",
    subId: 'Voting Juri Dunia · 50% Individu · 25% Trofi · 15% Laga Besar · 10% Konsistensi',
    subEn: 'Global Jury Voting · 50% Individual · 25% Trophies · 15% Big-Match · 10% Consistency',
  },
  {
    key: 'fifaTheBest',
    labelId: 'FIFA The Best',
    labelEn: 'FIFA The Best',
    subId: 'Electorate Jurnalis, Pelatih Timnas & Kapten Timnas',
    subEn: 'Journalists, National Coaches & National Captains Electorate',
  },
  {
    key: 'gerdMuller',
    labelId: 'Gerd Müller',
    labelEn: 'Gerd Müller',
    subId: 'Pencetak Gol Terbanyak Klub Sepanjang Musim',
    subEn: 'Highest Club Goalscorer Across the Season',
    isScoreMode: true,
  },
  {
    key: 'europeanGoldenShoe',
    labelId: 'Golden Shoe',
    labelEn: 'Golden Shoe',
    subId: 'Koefisien ESM Eropa (2,0× Top 5 · 1,5× Menengah · 1,0× Lainnya)',
    subEn: 'ESM Coefficient (2.0× Top 5 · 1.5× Mid · 1.0× Rest)',
    isScoreMode: true,
  },
  {
    key: 'yashin',
    labelId: 'Yashin Trophy',
    labelEn: 'Yashin Trophy',
    subId: 'Penjaga Gawang Terbaik Dunia',
    subEn: 'Best Goalkeeper in the World',
  },
  {
    key: 'kopa',
    labelId: 'Kopa Trophy',
    labelEn: 'Kopa Trophy',
    subId: 'Pemain Muda Terbaik Dunia (U-21)',
    subEn: 'Best U-21 Player Worldwide',
  },
  {
    key: 'goldenBoy',
    labelId: 'Golden Boy',
    labelEn: 'Golden Boy',
    subId: 'Tuttosport U-21 Terbaik di Eropa',
    subEn: 'Tuttosport Best U-21 Player in Europe',
  },
  {
    key: 'johanCruyff',
    labelId: 'Johan Cruyff',
    labelEn: 'Johan Cruyff',
    subId: 'Pelatih Terbaik Dunia Musim Ini',
    subEn: 'Men’s Coach of the Year',
    isManager: true,
  },
];

const REGION_CHIPS: Array<{ key: RegionFilter; labelId: string; labelEn: string }> = [
  { key: 'ALL', labelId: 'Semua', labelEn: 'All' },
  { key: 'GLOBAL', labelId: 'Global', labelEn: 'Global' },
  { key: 'EUROPE', labelId: 'Eropa', labelEn: 'Europe' },
  { key: 'ASIA', labelId: 'Asia', labelEn: 'Asia' },
  { key: 'INDONESIA', labelId: 'Indonesia', labelEn: 'Indonesia' },
];

const PITCH_ROWS: string[][] = [
  ['LW', 'ST', 'RW'],
  ['CM1', 'CM2', 'CM3'],
  ['LB', 'CB1', 'CB2', 'RB'],
  ['GK'],
];

function shortDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  const last = parts[parts.length - 1];
  return last.length >= 3 ? last : fullName;
}

export const RealLifeAwardsHub: React.FC<RealLifeAwardsHubProps> = ({
  career,
  lang,
  onInspectPlayer,
  onInspectClub,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('voting');
  const [activeRace, setActiveRace] = useState<RaceCategoryKey>('ballonDor');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const races = useMemo(() => computeRealLifeGlobalRaces(career), [career]);

  // Quick normalized lookup maps for linking Hall of Fame real-life winners to active career records
  const playerLookup = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of Object.values(career.players)) {
      if (p && p.name) {
        const key = normalizeHonorKey(p.name);
        if (key && !map.has(key)) map.set(key, p);
      }
    }
    return map;
  }, [career.players]);

  const clubLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of Object.values(career.clubs)) {
      if (c && c.name) {
        const key = normalizeHonorKey(c.name);
        if (key && !map.has(key)) map.set(key, c.id);
      }
    }
    return map;
  }, [career.clubs]);

  const activeCategoryMeta = RACE_CATEGORIES.find((r) => r.key === activeRace) ?? RACE_CATEGORIES[0];
  const activeNominees: AwardNomineeEntry[] = races[activeRace] ?? [];
  const maxBarValue = useMemo(() => {
    if (activeNominees.length === 0) return 1;
    const first = activeNominees[0];
    return Math.max(
      1,
      first.votingBreakdown?.voteSharePct ?? first.goldenShoePoints ?? first.points ?? first.score ?? 1,
    );
  }, [activeNominees]);

  const filteredHof = useMemo(() => {
    const items =
      regionFilter === 'ALL'
        ? HISTORICAL_AWARD_WINNERS_2020_2025
        : HISTORICAL_AWARD_WINNERS_2020_2025.filter((h) => h.region === regionFilter);
    const byYear = new Map<number, HistoricalAwardWinner[]>();
    for (const h of items) {
      const list = byYear.get(h.year) ?? [];
      list.push(h);
      byYear.set(h.year, list);
    }
    return Array.from(byYear.entries()).sort((a, b) => b[0] - a[0]);
  }, [regionFilter]);

  const fifproBySlot = useMemo(() => {
    const map = new Map<string, (typeof races.fifproWorldXI)[number]>();
    for (const item of races.fifproWorldXI) {
      map.set(item.slot, item);
    }
    return map;
  }, [races.fifproWorldXI]);

  const bannerSrc = activeTab === 'hof' ? MEDIA_POSTERS.leagueTitleLift : MEDIA_POSTERS.leagueTrophy;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
      {/* Cinematic Gala Header Banner */}
      <div className="relative min-h-[120px] overflow-hidden border-b border-slate-800">
        <img
          src={bannerSrc}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070D1A]/95 via-[#070D1A]/80 to-[#070D1A]/50" />
        <div className="relative flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-amber-300">
              <Crown className="h-3.5 w-3.5" />
              {lang === 'id' ? 'Gala Penghargaan Dunia' : 'World Football Gala'}
            </div>
            <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-white sm:text-xl">
              {lang === 'id'
                ? "Ballon d'Or · Golden Shoe · Hall of Fame"
                : "Ballon d'Or · Golden Shoe · Hall of Fame"}
            </h3>
            <p className="mt-0.5 text-xs text-slate-300">
              {lang === 'id'
                ? 'Voting Top 10 realistis, riwayat asli 2020–2025, dan FIFPRO World XI.'
                : 'Realistic Top 10 jury voting, verified 2020–2025 winners, and FIFPRO World XI.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 font-mono text-xs text-slate-300 tabular-nums">
            <span className="text-amber-300 font-semibold">{HISTORICAL_AWARD_WINNERS_2020_2025.length}</span>
            <span>{lang === 'id' ? 'arsip asli 2020–2025' : 'verified honors'}</span>
          </div>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="flex overflow-x-auto border-b border-slate-800 bg-[#070D1A]/90 px-2 sm:px-4">
        {[
          {
            key: 'voting' as HubTab,
            icon: Award,
            labelId: 'Voting Top 10',
            labelEn: 'Live Voting Top 10',
          },
          {
            key: 'hof' as HubTab,
            icon: Trophy,
            labelId: 'Hall of Fame 2020–2025',
            labelEn: 'Hall of Fame 2020–2025',
          },
          {
            key: 'fifpro' as HubTab,
            icon: Users,
            labelId: 'FIFPRO World XI',
            labelEn: 'FIFPRO World XI',
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                setExpandedId(null);
              }}
              className={`flex min-h-[44px] shrink-0 items-center gap-2 border-b-2 px-3.5 text-xs font-semibold transition-colors sm:px-4 ${
                active
                  ? 'border-[#38BDF8] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#38BDF8]' : 'text-slate-500'}`} />
              <span>{lang === 'id' ? tab.labelId : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE VOTING TOP 10 */}
      {activeTab === 'voting' && (
        <div>
          {/* Category Switcher */}
          <div className="flex gap-1.5 overflow-x-auto border-b border-slate-800/80 px-3 py-2.5 sm:px-4">
            {RACE_CATEGORIES.map((cat) => {
              const isActive = cat.key === activeRace;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => {
                    setActiveRace(cat.key);
                    setExpandedId(null);
                  }}
                  className={`min-h-[38px] shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                      : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {lang === 'id' ? cat.labelId : cat.labelEn}
                </button>
              );
            })}
          </div>

          <div className="border-b border-slate-800/60 bg-[#070D1A]/40 px-4 py-2 text-[11px] text-slate-400">
            {lang === 'id' ? activeCategoryMeta.subId : activeCategoryMeta.subEn}
          </div>

          {/* Nominees List */}
          {activeNominees.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              {lang === 'id'
                ? 'Data kompetisi belum mencukupi untuk menghitung nominasi.'
                : 'Not enough match data yet to compute nominees.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {activeNominees.map((entry, idx) => {
                const isUserClub = entry.clubId === career.userClubId;
                const club = career.clubs[entry.clubId];
                const bd = entry.votingBreakdown;
                const isExpanded = expandedId === entry.entityId;
                const valueForBar = bd?.voteSharePct ?? entry.goldenShoePoints ?? entry.points ?? entry.score ?? 0;
                const barPct = Math.max(4, Math.min(100, Math.round((valueForBar / maxBarValue) * 100)));
                const barColor = isUserClub
                  ? 'bg-[#10B981]'
                  : idx === 0
                  ? 'bg-amber-400'
                  : idx < 3
                  ? 'bg-[#38BDF8]'
                  : 'bg-slate-600';

                return (
                  <div
                    key={`${activeRace}-${entry.entityId}`}
                    className={isUserClub ? 'bg-[#10B981]/5' : ''}
                  >
                    <div className="flex min-h-[56px] items-center gap-3 px-3.5 py-2.5 sm:px-4">
                      {/* Rank */}
                      <span
                        className={`w-6 shrink-0 text-center font-mono text-xs font-bold tabular-nums ${
                          idx === 0
                            ? 'text-amber-300'
                            : idx < 3
                            ? 'text-slate-200'
                            : 'text-slate-500'
                        }`}
                      >
                        {idx + 1}
                      </span>

                      {/* Club Badge */}
                      {club && (
                        <div className="shrink-0">
                          <ClubBadge
                            shortName={club.shortName}
                            primaryColor={club.primaryColor}
                            secondaryColor={club.secondaryColor}
                            size={24}
                          />
                        </div>
                      )}

                      {/* Name & unboxed metadata */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (activeCategoryMeta.isManager) {
                                onInspectClub?.(entry.clubId);
                              } else {
                                const p = career.players[entry.entityId];
                                if (p) onInspectPlayer(p);
                              }
                            }}
                            className="truncate text-left text-sm font-semibold text-white hover:text-[#38BDF8]"
                          >
                            {entry.name}
                          </button>
                          {isUserClub && (
                            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#10B981]">
                              {lang === 'id' ? 'Klub Anda' : 'Your Club'}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-slate-400">
                          {entry.clubName}
                          {entry.position ? ` · ${entry.position}` : ''}
                          {' · '}
                          {lang === 'id' ? entry.statSummaryId : entry.statSummaryEn}
                        </div>
                        {/* Slim proportional progress bar */}
                        <div className="mt-1.5 h-1 w-full max-w-[260px] overflow-hidden rounded-full bg-slate-800">
                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${barPct}%` }} />
                        </div>
                      </div>

                      {/* Metric + Expand */}
                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right font-mono tabular-nums">
                          {bd ? (
                            <>
                              <div className={`text-sm font-bold ${idx === 0 ? 'text-amber-300' : 'text-white'}`}>
                                {bd.voteSharePct.toFixed(1)}%
                              </div>
                              <div className="text-[11px] text-slate-400">{bd.totalPts} pts</div>
                            </>
                          ) : (
                            <>
                              <div className={`text-sm font-bold ${idx === 0 ? 'text-amber-300' : 'text-white'}`}>
                                {entry.goldenShoePoints !== undefined
                                  ? entry.goldenShoePoints.toFixed(1)
                                  : entry.score}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {entry.goldenShoeMultiplier
                                  ? `${entry.goldenShoeMultiplier.toFixed(1)}×`
                                  : lang === 'id'
                                  ? 'gol'
                                  : 'goals'}
                              </div>
                            </>
                          )}
                        </div>
                        {bd && (
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : entry.entityId)}
                            aria-label={lang === 'id' ? 'Rincian Voting Juri' : 'Toggle Jury Breakdown'}
                            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-[#070D1A] text-slate-400 transition-colors hover:border-slate-700 hover:text-white"
                          >
                            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Expanded Jury Electorate & Formula Breakdown */}
                    {bd && isExpanded && (
                      <div className="border-t border-slate-800/70 bg-[#070D1A] px-4 py-3 text-xs">
                        <div className="grid grid-cols-3 gap-3 pb-2.5 border-b border-slate-800/60">
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              {lang === 'id' ? 'Jurnalis' : 'Journalists'}
                            </div>
                            <div className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                              {bd.journalistsPts} pts
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              {lang === 'id' ? 'Pelatih Timnas' : 'Nat. Coaches'}
                            </div>
                            <div className="mt-0.5 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                              {bd.coachesPts} pts
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              {lang === 'id' ? 'Kapten Timnas' : 'Nat. Captains'}
                            </div>
                            <div className="mt-0.5 font-mono text-sm font-bold text-[#10B981] tabular-nums">
                              {bd.captainsPts} pts
                            </div>
                          </div>
                        </div>
                        <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4 text-[11px] font-mono tabular-nums text-slate-300">
                          <span>
                            {lang === 'id' ? 'Individu (50%)' : 'Individual (50%)'}:{' '}
                            <strong className="text-white">{bd.individualComponent.toFixed(1)}</strong>
                          </span>
                          <span>
                            {lang === 'id' ? 'Trofi (25%)' : 'Trophies (25%)'}:{' '}
                            <strong className="text-white">{bd.trophyComponent.toFixed(1)}</strong>
                          </span>
                          <span>
                            {lang === 'id' ? 'Laga Besar (15%)' : 'Big-Match (15%)'}:{' '}
                            <strong className="text-white">{bd.bigMatchComponent.toFixed(1)}</strong>
                          </span>
                          <span>
                            {lang === 'id' ? 'Konsistensi (10%)' : 'Consistency (10%)'}:{' '}
                            <strong className="text-white">{bd.consistencyComponent.toFixed(1)}</strong>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HALL OF FAME 2020-2025 */}
      {activeTab === 'hof' && (
        <div>
          <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 px-3 py-2.5 sm:px-4">
            <Globe2 className="mr-1 h-3.5 w-3.5 shrink-0 text-slate-500" />
            {REGION_CHIPS.map((chip) => {
              const active = regionFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setRegionFilter(chip.key)}
                  className={`min-h-[38px] shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]'
                      : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {lang === 'id' ? chip.labelId : chip.labelEn}
                </button>
              );
            })}
          </div>

          <div className="divide-y divide-slate-800">
            {filteredHof.map(([year, items]) => (
              <div key={year}>
                <div className="flex items-center justify-between bg-[#070D1A]/75 px-4 py-2">
                  <span className="font-mono text-xs font-bold tracking-wider text-amber-300 tabular-nums">
                    {year}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {items.length} {lang === 'id' ? 'penghargaan' : 'awards'}
                  </span>
                </div>
                <div className="divide-y divide-slate-800/60">
                  {items.map((h) => {
                    const matchedPlayer = !h.isManagerAward
                      ? playerLookup.get(normalizeHonorKey(h.winnerName))
                      : undefined;
                    const matchedClubId = clubLookup.get(normalizeHonorKey(h.clubName));
                    return (
                      <div
                        key={h.id}
                        className="flex min-h-[52px] flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-semibold uppercase tracking-wide text-amber-300/90 text-[10px]">
                              {lang === 'id' ? h.awardTitleId : h.awardTitleEn}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              {h.seasonLabel}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm">
                            {matchedPlayer ? (
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(matchedPlayer)}
                                className="font-bold text-white hover:text-[#38BDF8]"
                              >
                                {h.winnerName}
                              </button>
                            ) : (
                              <span className="font-bold text-white">{h.winnerName}</span>
                            )}
                            <span className="text-slate-500">·</span>
                            {matchedClubId && onInspectClub ? (
                              <button
                                type="button"
                                onClick={() => onInspectClub(matchedClubId)}
                                className="text-xs font-medium text-slate-300 hover:text-[#38BDF8]"
                              >
                                {h.clubName}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-300">{h.clubName}</span>
                            )}
                            <span className="text-xs text-slate-500">· {h.nation}</span>
                          </div>
                        </div>
                        <div className="shrink-0 text-[11px] text-slate-400 sm:text-right">
                          {lang === 'id' ? h.statNoteId : h.statNoteEn}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: FIFPRO WORLD XI */}
      {activeTab === 'fifpro' && (
        <div className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                <Shield className="h-4 w-4 text-amber-300" />
                {lang === 'id' ? 'FIFPRO World XI Musim Ini (4-3-3)' : 'Live FIFPRO World XI (4-3-3)'}
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {lang === 'id'
                  ? 'Ketuk pemain mana saja untuk membuka profil lengkap.'
                  : 'Tap any player to inspect their full profile.'}
              </p>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {races.fifproWorldXI.length}/11
            </span>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#070D1A] px-2 py-5 sm:px-6 sm:py-7">
            {/* Subtle Pitch Markings */}
            <div className="pointer-events-none absolute inset-3 rounded-lg border border-slate-700/40" />
            <div className="pointer-events-none absolute left-3 right-3 top-1/2 h-px bg-slate-700/40" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-700/40" />

            <div className="relative flex flex-col gap-5 sm:gap-7">
              {PITCH_ROWS.map((row, rIdx) => (
                <div
                  key={rIdx}
                  className="flex flex-wrap items-center justify-center gap-2 sm:gap-4"
                >
                  {row.map((slot) => {
                    const pick = fifproBySlot.get(slot);
                    if (!pick) return null;
                    const isUser = pick.player.clubId === career.userClubId;
                    const club = pick.player.clubId ? career.clubs[pick.player.clubId] : undefined;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => onInspectPlayer(pick.player)}
                        className={`flex min-h-[72px] w-[104px] flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition-colors sm:w-[138px] ${
                          isUser
                            ? 'border-[#10B981]/60 bg-[#0E172A]/95 hover:border-[#10B981]'
                            : 'border-slate-700/80 bg-[#0E172A]/95 hover:border-amber-400/60'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {club && (
                            <ClubBadge
                              shortName={club.shortName}
                              primaryColor={club.primaryColor}
                              secondaryColor={club.secondaryColor}
                              size={16}
                            />
                          )}
                          <span className="font-mono text-[10px] font-bold uppercase text-amber-300">
                            {pick.position}
                          </span>
                          <span className="font-mono text-[10px] font-semibold text-[#38BDF8] tabular-nums">
                            {pick.rating.toFixed(2)}
                          </span>
                        </div>
                        <div className="mt-1 w-full truncate text-xs font-bold text-white">
                          {shortDisplayName(pick.player.name)}
                        </div>
                        <div className="w-full truncate text-[10px] text-slate-400">
                          {pick.clubName}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
