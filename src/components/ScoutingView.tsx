import React, { useMemo, useState } from 'react';
import { buildApiUrl } from '../services/apiClient';
import {
  Sparkles,
  Search,
  RefreshCw,
  AlertCircle,
  Star,
  ArrowUpRight,
  Eye,
  Zap,
  Crosshair,
  Globe2,
  BookmarkCheck,
  Plus,
  Pause,
  Play,
  Trash2,
  Scale,
  X,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { SlidingActivePill, SubTabPanel } from './FMWidgets';
import {
  AIScoutSearchResult,
  AsianLeagueId,
  CareerState,
  Language,
  LeagueTier,
  Player,
  PositionCategory,
  RecruitmentFocus,
  ScoutingPackageTier,
  ScoutRegionKey,
  ShortlistPriority,
  WorldLeagueId,
} from '../types/game';
import { getPositionCategory } from '../data/formations';
import { ASIAN_LEAGUE_ORDER } from '../data/globalLeagues';
import { ALL_WORLD_LEAGUES, getLeagueMeta } from '../data/globalLeagues';
import { ASIAN_LEAGUE_LABELS, formatIDR, TIER_LABELS } from '../i18n/translations';
import { getPlayerScoutView } from '../engine/fmEngine';
import {
  buildInitialRegionalKnowledge,
  evaluateRecruitmentFocus,
  getScoutLetterGrade,
  getScoutingPackageMeta,
  SCOUT_REGIONS_META,
  SCOUTING_PACKAGES,
  scorePlayerForFocus,
} from '../engine/clubSystemsEngine';
import { FM_ATMOSPHERE_BANNERS } from '../data/visualAssets';
import { FMStarRating } from './FMWidgets';

interface ScoutingViewProps {
  career: CareerState;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onToggleShortlist: (playerId: string) => void;
  onStartNegotiation: (player: Player) => void;
  onScoutPlayer?: (playerId: string, instant?: boolean, focusType?: 'GENERAL' | 'POTENTIAL') => void;
  onCreateFocus: (focus: Omit<RecruitmentFocus, 'id' | 'createdDate' | 'matchedPlayerIds'>) => void;
  onToggleFocusActive: (focusId: string) => void;
  onDeleteFocus: (focusId: string) => void;
  onChangeScoutingPackage: (tier: ScoutingPackageTier) => void;
  onAssignRegionalScout: (regionKey: ScoutRegionKey) => void;
  onSetShortlistPriority: (playerId: string, priority: ShortlistPriority) => void;
  compareIds?: string[];
  onToggleCompare?: (playerId: string) => void;
  onOpenCompareModal?: () => void;
  onClearCompare?: () => void;
}

type ScoutCenterTab = 'FOCUSES' | 'REGIONAL' | 'SHORTLIST' | 'AI_SEARCH';
type ScoutRegionFilter =
  | 'ALL'
  | 'EUROPE_ALL'
  | 'ASIA_ALL'
  | 'ID_ALL'
  | LeagueTier
  | AsianLeagueId
  | WorldLeagueId;

const PRESET_QUERIES = [
  {
    id: 'Gelandang muda U-23 dengan visi & umpan tajam yang bernilai ekonomis',
    en: 'Affordable U-23 midfielder with strong vision & passing from second tiers',
  },
  {
    id: 'Pemain kunci papan atas Eropa atau Asia yang siap mengangkat level tim utama',
    en: 'Standout top-flight European or Asian talent ready to elevate the first XI',
  },
  {
    id: 'Bek tengah kokoh tekel & duel udara kuat untuk pertahanan solid',
    en: 'Commanding center-back with strong tackling & aerial strength',
  },
  {
    id: 'Hidden gem U-21 potensi dinamis tinggi untuk jadi bintang masa depan',
    en: 'U-21 hidden gems with high dynamic potential for future star status',
  },
];

function getGradeBadgeClass(grade: string): string {
  if (grade.startsWith('A')) return 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300';
  if (grade.startsWith('B')) return 'border-sky-500/40 bg-sky-950/60 text-sky-300';
  if (grade.startsWith('C')) return 'border-amber-500/40 bg-amber-950/60 text-amber-300';
  return 'border-slate-700 bg-slate-900 text-slate-400';
}

export const ScoutingView: React.FC<ScoutingViewProps> = ({
  career,
  lang,
  onInspectPlayer,
  onInspectClub,
  onToggleShortlist,
  onStartNegotiation,
  onScoutPlayer,
  onCreateFocus,
  onToggleFocusActive,
  onDeleteFocus,
  onChangeScoutingPackage,
  onAssignRegionalScout,
  onSetShortlistPriority,
  compareIds = [],
  onToggleCompare,
  onOpenCompareModal,
  onClearCompare,
}) => {
  const userClub = career.clubs[career.userClubId];
  const [activeSubTab, setActiveSubTab] = useState<ScoutCenterTab>('FOCUSES');

  // Recruitment Focuses state
  const focuses = career.recruitmentFocuses ?? [];
  const [selectedFocusId, setSelectedFocusId] = useState<string | null>(focuses[0]?.id ?? null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newFocusName, setNewFocusName] = useState('');
  const [newFocusRegion, setNewFocusRegion] = useState<RecruitmentFocus['region']>('ALL');
  const [newFocusPos, setNewFocusPos] = useState<'ALL' | PositionCategory>('ALL');
  const [newFocusMinAge, setNewFocusMinAge] = useState(17);
  const [newFocusMaxAge, setNewFocusMaxAge] = useState(24);
  const [newFocusMinPa, setNewFocusMinPa] = useState(70);
  const [newFocusMaxBudgetB, setNewFocusMaxBudgetB] = useState(
    Math.max(1.5, Number(((userClub.finances.transferBudget * 1.1) / 1_000_000_000).toFixed(1))),
  );
  const [newFocusPriority, setNewFocusPriority] = useState<'Standard' | 'Top'>('Top');

  // Smart Shortlist state
  const [shortlistFilter, setShortlistFilter] = useState<'ALL' | ShortlistPriority | 'EXPIRING'>('ALL');

  // Existing AI Scout Search state
  const [query, setQuery] = useState(PRESET_QUERIES[0][lang]);
  const [regionFilter, setRegionFilter] = useState<ScoutRegionFilter>('ALL');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionCategory>('ALL');
  const [maxAge, setMaxAge] = useState<number>(27);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AIScoutSearchResult | null>(null);

  const pkgMeta = getScoutingPackageMeta(career.scoutingPackage);
  const regionalKnowledge = career.regionalKnowledge ?? buildInitialRegionalKnowledge(userClub);
  const regionalAssignments = career.regionalScoutAssignments ?? [];
  const playerAssignments = career.scoutAssignments ?? [];

  const activeFocus = useMemo(
    () => focuses.find((f) => f.id === selectedFocusId) ?? focuses[0] ?? null,
    [focuses, selectedFocusId],
  );

  const activeFocusCandidates = useMemo(() => {
    if (!activeFocus) return [];
    const ids =
      activeFocus.matchedPlayerIds.length > 0
        ? activeFocus.matchedPlayerIds
        : evaluateRecruitmentFocus(activeFocus, career);
    return ids
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p && p.clubId !== career.userClubId))
      .map((p) => {
        const score = scorePlayerForFocus(p, activeFocus, career);
        return { player: p, score, grade: getScoutLetterGrade(score) };
      });
  }, [activeFocus, career]);

  const shortlistPlayers = useMemo(() => {
    const metaMap = career.shortlistMeta ?? {};
    return career.shortlistIds
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p))
      .map((p) => ({
        player: p,
        priority: (metaMap[p.id]?.priority ?? 'Watch') as ShortlistPriority,
        addedDate: metaMap[p.id]?.addedDate ?? career.currentDate,
      }))
      .filter((item) => {
        if (shortlistFilter === 'ALL') return true;
        if (shortlistFilter === 'EXPIRING') return item.player.contractYears <= 1;
        return item.priority === shortlistFilter;
      })
      .sort((a, b) => {
        const rank = { Primary: 0, Watch: 1, Backup: 2 };
        return rank[a.priority] - rank[b.priority] || b.player.ca - a.player.ca;
      });
  }, [career.shortlistIds, career.players, career.shortlistMeta, career.currentDate, shortlistFilter]);

  const toggleCompare = (pid: string) => {
    onToggleCompare?.(pid);
  };

  const handleSubmitNewFocus = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackName =
      newFocusName.trim() ||
      (lang === 'id'
        ? `Fokus ${newFocusPos === 'ALL' ? 'Skuad' : newFocusPos} U-${newFocusMaxAge}`
        : `${newFocusPos === 'ALL' ? 'Squad' : newFocusPos} U-${newFocusMaxAge} Focus`);
    onCreateFocus({
      name: fallbackName,
      region: newFocusRegion,
      posCategory: newFocusPos,
      minAge: Math.min(newFocusMinAge, newFocusMaxAge),
      maxAge: Math.max(newFocusMinAge, newFocusMaxAge),
      maxBudget: Math.round(newFocusMaxBudgetB * 1_000_000_000),
      minPotential: newFocusMinPa,
      priority: newFocusPriority,
      active: true,
    });
    setNewFocusName('');
    setCreateOpen(false);
  };

  const runAIScoutSearch = async (overrideQuery?: string) => {
    const activeQuery = (overrideQuery ?? query).trim();
    if (!activeQuery) return;
    setLoading(true);
    setError(null);

    try {
      const pool = Object.values(career.players)
        .filter((p) => {
          if (p.clubId === career.userClubId || p.isAcademy) return false;
          if (p.age > maxAge) return false;
          if (posFilter !== 'ALL' && getPositionCategory(p.position) !== posFilter) return false;
          if (regionFilter !== 'ALL') {
            const pClub = p.clubId ? career.clubs[p.clubId] : null;
            if (!pClub) return false;
            if (regionFilter === 'EUROPE_ALL') {
              if (pClub.confederation !== 'EUROPE' && pClub.region !== 'EUROPE') return false;
            } else if (regionFilter === 'ASIA_ALL') {
              if (pClub.confederation !== 'ASIA' && pClub.region !== 'ASIA') return false;
            } else if (regionFilter === 'ID_ALL') {
              if (pClub.nationId ? pClub.nationId !== 'IDN' : pClub.region === 'ASIA' || pClub.region === 'EUROPE') {
                return false;
              }
            } else if (
              regionFilter === 'LIGA_1' ||
              regionFilter === 'LIGA_2' ||
              regionFilter === 'LIGA_NUSANTARA'
            ) {
              if (pClub.tier !== regionFilter) return false;
            } else if (pClub.worldLeagueId && pClub.worldLeagueId === regionFilter) {
              // matched worldLeagueId
            } else if (pClub.asianLeagueId && pClub.asianLeagueId === regionFilter) {
              // matched legacy asianLeagueId
            } else {
              return false;
            }
          }
          const budgetCeiling = Math.max(userClub.finances.transferBudget * 1.65, 3_500_000_000);
          if (p.clubId && p.marketValue > budgetCeiling) return false;
          return true;
        })
        .sort((a, b) => b.dynamicPa * 0.55 + b.ca * 0.45 - (a.dynamicPa * 0.55 + a.ca * 0.45))
        .slice(0, 26);

      if (pool.length === 0) {
        throw new Error(
          lang === 'id'
            ? 'Tidak ditemukan kandidat pemain sesuai filter usia/liga/anggaran. Coba longgarkan filter Anda.'
            : 'No players match the current age/league/budget filters. Try widening your criteria.',
        );
      }

      const candidatesPayload = pool.map((p) => {
        const club = p.clubId ? career.clubs[p.clubId] : null;
        return {
          id: p.id,
          name: p.name,
          clubName: club ? club.name : 'Free Agent',
          tier: club
            ? club.worldLeagueId
              ? getLeagueMeta(club.worldLeagueId)?.shortName ?? TIER_LABELS[club.tier].short
              : club.asianLeagueId
              ? ASIAN_LEAGUE_LABELS[club.asianLeagueId].short
              : TIER_LABELS[club.tier].short
            : 'Free Agent',
          age: p.age,
          position: p.position,
          nationality: p.nationality,
          ca: p.ca,
          dynamicPa: p.dynamicPa,
          marketValue: p.marketValue,
          wageWeekly: p.wageWeekly,
          avgRating: p.seasonStats.ratingCount
            ? Number((p.seasonStats.ratingSum / p.seasonStats.ratingCount).toFixed(2))
            : 6.6,
          goals: p.seasonStats.goals,
          assists: p.seasonStats.assists,
          topAttributes: {
            finishing: p.attributes.finishing,
            passing: p.attributes.passing,
            dribbling: p.attributes.dribbling,
            tackling: p.attributes.tackling,
            vision: p.attributes.vision,
            pace: p.attributes.pace,
            stamina: p.attributes.stamina,
            determination: p.attributes.determination,
            composure: p.attributes.composure,
          },
        };
      });

      const currentWages = Object.values(career.players)
        .filter((p) => p.clubId === userClub.id)
        .reduce((s, p) => s + p.wageWeekly, 0);

      const res = await fetch(buildApiUrl('/api/scout/search'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: activeQuery,
          language: lang,
          clubContext: {
            clubName: userClub.name,
            tier: userClub.worldLeagueId
              ? getLeagueMeta(userClub.worldLeagueId)?.name ?? TIER_LABELS[userClub.tier][lang]
              : TIER_LABELS[userClub.tier][lang],
            formation: userClub.tactics.formation,
            mentality: userClub.tactics.teamInstructions.mentality,
            transferBudgetIdr: userClub.finances.transferBudget,
            wageRemainingIdr: Math.max(0, userClub.finances.wageBudgetWeekly - currentWages),
          },
          candidates: candidatesPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI Scouting request failed');
      setResult({ ...data, query: activeQuery });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scouting AI failed');
    } finally {
      setLoading(false);
    }
  };

  const subTabs: Array<{
    id: ScoutCenterTab;
    labelId: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    {
      id: 'FOCUSES',
      labelId: 'Fokus Rekrutmen',
      labelEn: 'Recruitment Focuses',
      icon: Crosshair,
      count: focuses.filter((f) => f.active).length,
    },
    {
      id: 'REGIONAL',
      labelId: 'Scout Regional & Paket',
      labelEn: 'Regional & Packages',
      icon: Globe2,
      count: regionalAssignments.length + playerAssignments.length,
    },
    {
      id: 'SHORTLIST',
      labelId: 'Shortlist Pintar',
      labelEn: 'Smart Shortlist',
      icon: BookmarkCheck,
      count: career.shortlistIds.length,
    },
    {
      id: 'AI_SEARCH',
      labelId: 'Asisten Pencarian',
      labelEn: 'Smart Query Scout',
      icon: Sparkles,
    },
  ];

  return (
    <div className="animate-gt-enter flex w-full min-w-0 flex-col gap-4">
      {/* Editorial Scout Center Banner */}
      <div className="relative shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-[#0A1222]">
        <img
          src={FM_ATMOSPHERE_BANNERS.scoutingRoom}
          alt="Scouting War Room"
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-14 w-full object-cover object-center opacity-45 sm:h-16"
        />
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to bottom, rgba(11,17,32,0.72), rgba(11,17,32,0.96))' }}
        />
        <div className="absolute inset-0 flex flex-wrap items-center justify-between gap-2 px-3">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
              {lang === 'id' ? 'Departemen Rekrutmen Global' : 'Global Recruitment Department'}
            </div>
            <h1 className="truncate font-display text-sm font-bold text-white">
              {lang === 'id'
                ? 'Pusat Scout · Fokus Rekrutmen, Wilayah & Shortlist'
                : 'Scout Center · Focuses, Regional Network & Shortlist'}
            </h1>
          </div>
          <div className="hidden items-center gap-4 text-right sm:flex">
            <div>
              <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                {lang === 'id' ? 'Paket Jaringan' : 'Scout Package'}
              </div>
              <div className="text-xs font-bold text-[#10B981]">
                {lang === 'id' ? pkgMeta.nameId : pkgMeta.nameEn}
              </div>
            </div>
            <div>
              <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                {lang === 'id' ? 'Dana Transfer' : 'Transfer Budget'}
              </div>
              <div className="font-mono text-xs font-bold text-white tabular-nums">
                {formatIDR(userClub.finances.transferBudget, lang)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tab Bar */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto no-scrollbar">
        {subTabs.map(({ id, labelId, labelEn, icon: Icon, count }) => {
          const active = activeSubTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveSubTab(id)}
              className={`gt-pressable relative flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                active
                  ? 'border-[#38BDF8]/55 text-[#38BDF8]'
                  : 'border-slate-800 bg-[#0E172A] text-slate-400 hover:border-slate-700 hover:text-slate-100'
              }`}
            >
              {active && (
                <SlidingActivePill layoutId="scouting-subtab-pill" className="absolute inset-0 rounded-lg bg-[#152238]" />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{lang === 'id' ? labelId : labelEn}</span>
              {typeof count === 'number' && count > 0 && (
                <span className="relative z-10 font-mono text-[10.5px] text-slate-300 tabular-nums">({count})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      <div className="space-y-4">
        <SubTabPanel panelKey={activeSubTab}>
        {/* TAB 1: RECRUITMENT FOCUSES */}
        {activeSubTab === 'FOCUSES' && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            {/* Left List of Focuses */}
            <div className="min-w-0 space-y-2.5 md:col-span-4">
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0E172A] px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-bold text-white">
                    {lang === 'id' ? 'Daftar Fokus Aktif' : 'Active Focuses'}
                  </div>
                  <div className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                    {focuses.length}/{pkgMeta.maxFocuses} {lang === 'id' ? 'slot paket' : 'package slots'}
                  </div>
                </div>
                <button
                  onClick={() => setCreateOpen((v) => !v)}
                  disabled={focuses.length >= pkgMeta.maxFocuses && !createOpen}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-2.5 py-1.5 text-[11px] font-bold text-[#052016] transition-colors hover:bg-[#34D399] disabled:opacity-40 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Buat Fokus' : 'New Focus'}
                </button>
              </div>

              {createOpen && (
                <form
                  onSubmit={handleSubmitNewFocus}
                  className="space-y-2.5 rounded-xl border border-[#10B981]/45 bg-[#0E172A] p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#10B981]">
                      {lang === 'id' ? 'Fokus Rekrutmen Baru' : 'New Recruitment Focus'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <input
                    value={newFocusName}
                    onChange={(e) => setNewFocusName(e.target.value)}
                    placeholder={
                      lang === 'id' ? 'Misal: Sayap Cepat U-23 Liga 2' : 'e.g. Fast U-23 Wingers'
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#38BDF8] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newFocusRegion}
                      onChange={(e) => setNewFocusRegion(e.target.value as RecruitmentFocus['region'])}
                      className="rounded-lg border border-slate-700 bg-[#070D1A] px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option value="ALL">{lang === 'id' ? 'Semua Wilayah Paket' : 'All Package Regions'}</option>
                      <option value="EUROPE_ALL">{lang === 'id' ? 'Semua Liga Eropa' : 'All European Leagues'}</option>
                      <option value="ASIA_ALL">{lang === 'id' ? 'Semua Liga Asia' : 'All Asian Leagues'}</option>
                      {SCOUT_REGIONS_META.map((r) => (
                        <option key={r.key} value={r.key}>
                          {lang === 'id' ? r.labelId : r.labelEn}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newFocusPos}
                      onChange={(e) => setNewFocusPos(e.target.value as 'ALL' | PositionCategory)}
                      className="rounded-lg border border-slate-700 bg-[#070D1A] px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option value="ALL">{lang === 'id' ? 'Semua Posisi' : 'All Positions'}</option>
                      <option value="GK">GK</option>
                      <option value="DEF">DEF</option>
                      <option value="MID">MID</option>
                      <option value="FWD">FWD</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="text-[10px] text-slate-400">Min {lang === 'id' ? 'Usia' : 'Age'}</span>
                      <input
                        type="number"
                        min={16}
                        max={35}
                        value={newFocusMinAge}
                        onChange={(e) => setNewFocusMinAge(Number(e.target.value))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-slate-400">Max {lang === 'id' ? 'Usia' : 'Age'}</span>
                      <input
                        type="number"
                        min={17}
                        max={38}
                        value={newFocusMaxAge}
                        onChange={(e) => setNewFocusMaxAge(Number(e.target.value))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-slate-400">Min PA</span>
                      <input
                        type="number"
                        min={55}
                        max={92}
                        value={newFocusMinPa}
                        onChange={(e) => setNewFocusMinPa(Number(e.target.value))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10px] text-slate-400">
                        Max {lang === 'id' ? 'Anggaran' : 'Budget'} ({formatIDR(Math.round(newFocusMaxBudgetB * 1_000_000_000), lang)})
                      </span>
                      <input
                        type="number"
                        step={5}
                        min={1}
                        max={2500}
                        value={newFocusMaxBudgetB}
                        onChange={(e) => setNewFocusMaxBudgetB(Number(e.target.value))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2 py-1 font-mono text-xs text-white"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-slate-400">{lang === 'id' ? 'Prioritas' : 'Priority'}</span>
                      <select
                        value={newFocusPriority}
                        onChange={(e) => setNewFocusPriority(e.target.value as 'Standard' | 'Top')}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2 py-1 text-xs text-white"
                      >
                        <option value="Top">{lang === 'id' ? 'Utama (Top)' : 'Top Priority'}</option>
                        <option value="Standard">{lang === 'id' ? 'Standar' : 'Standard'}</option>
                      </select>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#10B981] py-2 text-xs font-bold text-[#052016] hover:bg-[#34D399]"
                  >
                    {lang === 'id' ? 'Luncurkan Fokus Rekrutmen' : 'Launch Recruitment Focus'}
                  </button>
                </form>
              )}

              <div className="space-y-2">
                {focuses.map((f) => {
                  const selected = activeFocus?.id === f.id;
                  return (
                    <div
                      key={f.id}
                      onClick={() => setSelectedFocusId(f.id)}
                      className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                        selected
                          ? 'border-[#38BDF8]/60 bg-[#152238]'
                          : 'border-slate-800 bg-[#0E172A] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-white">{f.name}</div>
                          <div className="mt-0.5 font-mono text-[10.5px] text-slate-400">
                            {f.posCategory} · {f.minAge}–{f.maxAge} {lang === 'id' ? 'th' : 'y'} · PA ≥{f.minPotential}
                          </div>
                        </div>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                            f.active
                              ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {f.active
                            ? lang === 'id'
                              ? 'Aktif'
                              : 'Active'
                            : lang === 'id'
                            ? 'Dijeda'
                            : 'Paused'}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between border-t border-slate-800/80 pt-2 text-[11px]">
                        <span className="font-mono text-[#38BDF8] tabular-nums">
                          {f.matchedPlayerIds.length} {lang === 'id' ? 'kandidat' : 'matches'}
                        </span>
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => onToggleFocusActive(f.id)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                            title={f.active ? 'Pause' : 'Resume'}
                          >
                            {f.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            onClick={() => onDeleteFocus(f.id)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-red-400"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Matched Candidates Panel */}
            <div className="min-w-0 rounded-xl border border-slate-800 bg-[#0E172A] p-3 md:col-span-8 lg:p-4">
              {activeFocus ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                        {lang === 'id' ? 'Rekomendasi Kandidat Fokus' : 'Focus Scout Recommendations'}
                      </div>
                      <h2 className="font-display text-sm font-bold text-white">{activeFocus.name}</h2>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      Max {formatIDR(activeFocus.maxBudget, lang)} · {activeFocus.region}
                    </div>
                  </div>

                  {activeFocusCandidates.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Belum ada pemain yang cocok dengan batas harga/usia fokus ini. Coba perluas paket scout atau longgarkan kriteria.'
                        : 'No players match these criteria yet. Try upgrading your scouting package or widening filters.'}
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {activeFocusCandidates.map(({ player, score, grade }) => {
                        const club = player.clubId ? career.clubs[player.clubId] : null;
                        const scoutView = getPlayerScoutView(player, career);
                        const isShortlisted = career.shortlistIds.includes(player.id);
                        return (
                          <div
                            key={player.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0A1222] px-3.5 py-2.5 transition-colors hover:border-slate-700"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-extrabold ${getGradeBadgeClass(
                                  grade,
                                )}`}
                              >
                                {grade}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    onClick={() => onInspectPlayer(player)}
                                    className="truncate font-semibold text-white hover:text-[#38BDF8]"
                                  >
                                    {player.name}
                                  </button>
                                  <span className="font-mono text-[10.5px] text-slate-400">
                                    {player.position} · {player.age} {lang === 'id' ? 'th' : 'y'}
                                  </span>
                                  {scoutView.isWonderkidRevealed && (
                                    <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-300">
                                      ★ Wonderkid
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-400">
                                  {club ? (
                                    <button
                                      onClick={() => onInspectClub?.(club.id)}
                                      className="hover:text-white"
                                    >
                                      {club.name}
                                    </button>
                                  ) : (
                                    <span className="text-emerald-400">Free Agent</span>
                                  )}
                                  <span>·</span>
                                  <span className="font-mono text-slate-200 tabular-nums">
                                    {formatIDR(player.marketValue, lang)}
                                  </span>
                                  <span>·</span>
                                  <span className="font-mono text-[10.5px] text-slate-300 tabular-nums">
                                    CA {scoutView.caText}
                                  </span>
                                  <span>·</span>
                                  <span
                                    className={`font-mono text-[10.5px] tabular-nums ${
                                      scoutView.paNeedsScouting ? 'text-amber-300' : 'text-[#10B981]'
                                    }`}
                                  >
                                    {lang === 'id' ? scoutView.paRangeLabelId : scoutView.paRangeLabelEn}
                                  </span>
                                  <span>·</span>
                                  <span className="font-mono text-[10.5px] text-[#38BDF8]">
                                    {lang === 'id' ? 'Cocok' : 'Fit'} {score}%
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <div className="hidden sm:block">
                                <FMStarRating stars={scoutView.paStars} size="sm" />
                              </div>
                              {onToggleCompare && (
                                <button
                                  type="button"
                                  onClick={() => onToggleCompare(player.id)}
                                  className={`rounded-lg border p-1.5 transition-colors ${
                                    compareIds.includes(player.id)
                                      ? 'border-[#10B981]/60 bg-[#10B981]/18 text-[#10B981]'
                                      : 'border-slate-700 bg-[#0E172A] text-slate-400 hover:border-[#10B981] hover:text-[#10B981]'
                                  }`}
                                  title={
                                    lang === 'id'
                                      ? 'Bandingkan Laporan Scout'
                                      : 'Compare Scout Report'
                                  }
                                >
                                  <Scale className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => onToggleShortlist(player.id)}
                                className={`rounded-lg border p-1.5 transition-colors ${
                                  isShortlisted
                                    ? 'border-amber-400/60 bg-amber-950/50 text-amber-300'
                                    : 'border-slate-700 bg-[#0E172A] text-slate-400 hover:text-white'
                                }`}
                                title="Shortlist"
                              >
                                <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-current' : ''}`} />
                              </button>
                              {onScoutPlayer && (scoutView.paNeedsScouting || scoutView.knowledge < 85) && (
                                <button
                                  onClick={() =>
                                    onScoutPlayer(
                                      player.id,
                                      false,
                                      scoutView.paNeedsScouting && player.age <= 21 ? 'POTENTIAL' : 'GENERAL',
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0E172A] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#38BDF8] hover:text-[#38BDF8] whitespace-nowrap"
                                >
                                  <Eye className="h-3 w-3" />
                                  {scoutView.paNeedsScouting && player.age <= 21
                                    ? lang === 'id'
                                      ? 'Pantau Potensi'
                                      : 'Scout PA'
                                    : 'Scout'}
                                </button>
                              )}
                              <button
                                onClick={() => onStartNegotiation(player)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#152238] px-2.5 py-1.5 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981] hover:text-[#052016] whitespace-nowrap"
                              >
                                {lang === 'id' ? 'Tawar' : 'Bid'}
                                <ArrowUpRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Buat Fokus Rekrutmen pertama Anda untuk mulai menerima rekomendasi otomatis.'
                    : 'Create your first Recruitment Focus to start receiving automated candidate reports.'}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: REGIONAL SCOUTING & PACKAGES */}
        {activeSubTab === 'REGIONAL' && (
          <div className="space-y-3">
            {/* Scouting Package Selector */}
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? 'Paket Jaringan Scouting Klub' : 'Club Scouting Network Package'}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'id'
                      ? 'Menentukan wilayah liga yang dapat dipantau Fokus Rekrutmen serta jumlah slot fokus aktif.'
                      : 'Controls which regional leagues your Recruitment Focuses cover and maximum active focus slots.'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {SCOUTING_PACKAGES.map((pkg) => {
                  const active = pkgMeta.id === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      onClick={() => onChangeScoutingPackage(pkg.id)}
                      className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-[#10B981] bg-[#152238]'
                          : 'border-slate-800 bg-[#0A1222] hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">
                            {lang === 'id' ? pkg.nameId : pkg.nameEn}
                          </span>
                          {active && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-400">
                          {lang === 'id' ? pkg.descId : pkg.descEn}
                        </p>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 font-mono text-[10.5px]">
                        <span className="text-[#38BDF8] tabular-nums">
                          {pkg.weeklyCost === 0
                            ? lang === 'id'
                              ? 'Gratis'
                              : 'Free'
                            : `${formatIDR(pkg.weeklyCost, lang)}/${lang === 'id' ? 'pkn' : 'wk'}`}
                        </span>
                        <span className="text-slate-400">{pkg.maxFocuses} fokus</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Regional Knowledge & Expedition Dispatch */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="min-w-0 rounded-xl border border-slate-800 bg-[#0E172A] p-3 md:col-span-8 lg:p-4">
                <h2 className="mb-3 font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Pengetahuan Wilayah & Ekspedisi Scout' : 'Regional Knowledge & Scout Dispatch'}
                </h2>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {SCOUT_REGIONS_META.map((reg) => {
                    const know = regionalKnowledge[reg.key] ?? 20;
                    const inPackage = pkgMeta.coveredRegions.includes(reg.key);
                    const activeMission = regionalAssignments.find((a) => a.regionKey === reg.key);
                    return (
                      <div
                        key={reg.key}
                        className="rounded-xl border border-slate-800/90 bg-[#0A1222] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold text-[#38BDF8]">
                                {reg.code}
                              </span>
                              <span className="text-xs font-bold text-white">
                                {lang === 'id' ? reg.labelId : reg.labelEn}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-slate-500">
                              {lang === 'id' ? reg.zoneId : reg.zoneEn} ·{' '}
                              {inPackage
                                ? lang === 'id'
                                  ? 'Termasuk paket'
                                  : 'In package'
                                : lang === 'id'
                                ? 'Di luar paket aktif'
                                : 'Outside active package'}
                            </div>
                          </div>
                          <span className="font-mono text-xs font-bold text-white tabular-nums">
                            {know}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full ${
                              know >= 75 ? 'bg-emerald-400' : know >= 45 ? 'bg-sky-400' : 'bg-amber-400'
                            }`}
                            style={{ width: `${know}%` }}
                          />
                        </div>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="font-mono text-[10.5px] text-slate-400">
                            {reg.assignDays}d · {formatIDR(reg.assignCost, lang)}
                          </span>
                          {activeMission ? (
                            <span className="font-mono text-[10.5px] font-semibold text-[#38BDF8]">
                              {lang === 'id'
                                ? `Aktif (${activeMission.daysRemaining}h tersisa)`
                                : `Active (${activeMission.daysRemaining}d left)`}
                            </span>
                          ) : (
                            <button
                              onClick={() => onAssignRegionalScout(reg.key)}
                              disabled={userClub.finances.balance < reg.assignCost || know >= 100}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#152238] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#10B981] hover:text-[#10B981] disabled:opacity-40 whitespace-nowrap"
                            >
                              <Compass className="h-3 w-3" />
                              {lang === 'id' ? 'Kirim Scout' : 'Send Scout'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Scout Missions Queue */}
              <div className="min-w-0 rounded-xl border border-slate-800 bg-[#0E172A] p-3 md:col-span-4 lg:p-4">
                <h2 className="mb-3 font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Penugasan Berjalan' : 'Active Scout Missions'}
                </h2>
                {regionalAssignments.length === 0 && playerAssignments.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                    {lang === 'id'
                      ? 'Belum ada misi scout aktif. Kirim scout ke wilayah target atau pantau pemain individual.'
                      : 'No active scout assignments. Dispatch a regional scout or assign an individual player report.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {regionalAssignments.map((ra) => {
                      const meta = SCOUT_REGIONS_META.find((m) => m.key === ra.regionKey);
                      return (
                        <div
                          key={ra.id}
                          className="rounded-lg border border-[#38BDF8]/30 bg-[#0A1222] p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-white">
                              {lang === 'id' ? meta?.labelId : meta?.labelEn}
                            </span>
                            <span className="font-mono text-[11px] text-[#38BDF8] tabular-nums">
                              {ra.daysRemaining}d
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10.5px] text-slate-400">
                            {ra.scoutName} · +{ra.knowledgeGain}% {lang === 'id' ? 'pengetahuan' : 'knowledge'}
                          </div>
                        </div>
                      );
                    })}
                    {playerAssignments.map((pa) => {
                      const pl = career.players[pa.playerId];
                      if (!pl) return null;
                      return (
                        <div
                          key={`${pa.playerId}_${pa.startedDate}`}
                          className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <button
                              onClick={() => onInspectPlayer(pl)}
                              className="font-semibold text-white hover:text-[#38BDF8]"
                            >
                              {pl.name}
                            </button>
                            <span className="font-mono text-[11px] text-emerald-400 tabular-nums">
                              {pa.daysRemaining}d
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10.5px] text-slate-400">
                            {pl.position} · {lang === 'id' ? 'Target laporan' : 'Target report'} {pa.targetKnowledge}%
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: SMART SHORTLIST & COMPARISON */}
        {activeSubTab === 'SHORTLIST' && (
          <div className="space-y-3">
            {/* Filter & Comparison Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0E172A] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['ALL', lang === 'id' ? 'Semua' : 'All'],
                    ['Primary', lang === 'id' ? 'Target Utama' : 'Primary'],
                    ['Watch', lang === 'id' ? 'Pantau' : 'Watch'],
                    ['Backup', lang === 'id' ? 'Cadangan' : 'Backup'],
                    ['EXPIRING', lang === 'id' ? 'Kontrak ≤1 Th' : 'Expiring ≤1y'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setShortlistFilter(key)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      shortlistFilter === key
                        ? 'bg-[#152238] text-[#38BDF8]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <Scale className="h-3.5 w-3.5 text-[#10B981]" />
                <span>
                  {lang === 'id'
                    ? `Bandingkan Laporan Scout (${compareIds.length}/2)`
                    : `Side-by-Side Scout Report (${compareIds.length}/2)`}
                </span>
                {compareIds.length > 0 && onOpenCompareModal && (
                  <button
                    type="button"
                    onClick={onOpenCompareModal}
                    className="rounded-md bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                  >
                    {lang === 'id' ? 'Buka Perbandingan' : 'Open Comparison'}
                  </button>
                )}
                {compareIds.length > 0 && onClearCompare && (
                  <button
                    type="button"
                    onClick={onClearCompare}
                    className="text-[11px] text-slate-300 underline hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Shortlist Rows */}
            {shortlistPlayers.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] px-6 py-12 text-center">
                <BookmarkCheck className="mx-auto mb-2.5 h-8 w-8 text-slate-600" />
                <div className="text-sm font-bold text-slate-200">
                  {lang === 'id' ? 'Shortlist Masih Kosong' : 'Shortlist Is Empty'}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Klik ikon bintang pada kandidat di Fokus Rekrutmen atau Bursa Transfer untuk memantau mereka di sini.'
                    : 'Click the star icon on any candidate in Recruitment Focuses or Transfers to track them here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {shortlistPlayers.map(({ player, priority }) => {
                  const club = player.clubId ? career.clubs[player.clubId] : null;
                  const sv = getPlayerScoutView(player, career);
                  const isCompared = compareIds.includes(player.id);
                  return (
                    <div
                      key={player.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                        isCompared
                          ? 'border-[#10B981]/60 bg-[#152238]'
                          : 'border-slate-800 bg-[#0E172A]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => onInspectPlayer(player)}
                            className="font-display text-sm font-bold text-white hover:text-[#38BDF8]"
                          >
                            {player.name}
                          </button>
                          <span className="font-mono text-[11px] text-slate-400">
                            {player.position} · {player.age} {lang === 'id' ? 'th' : 'y'}
                          </span>
                          {player.contractYears <= 1 && (
                            <span className="rounded border border-amber-500/40 bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                              {lang === 'id' ? 'Kontrak Habis ≤1 Th' : 'Contract ≤1y'}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                          <span>{club ? club.name : 'Free Agent'}</span>
                          <span className="font-mono text-slate-200 tabular-nums">
                            {formatIDR(player.marketValue, lang)}
                          </span>
                          <span className="font-mono text-[#38BDF8] tabular-nums">
                            {lang === 'id' ? 'Info Scout' : 'Knowledge'} {sv.knowledge}%
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={priority}
                          onChange={(e) =>
                            onSetShortlistPriority(player.id, e.target.value as ShortlistPriority)
                          }
                          className="rounded-lg border border-slate-700 bg-[#0A1222] px-2 py-1 text-[11px] font-semibold text-slate-200"
                        >
                          <option value="Primary">{lang === 'id' ? 'Target Utama' : 'Primary'}</option>
                          <option value="Watch">{lang === 'id' ? 'Pantau' : 'Watch'}</option>
                          <option value="Backup">{lang === 'id' ? 'Cadangan' : 'Backup'}</option>
                        </select>
                        <button
                          onClick={() => toggleCompare(player.id)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                            isCompared
                              ? 'border-[#10B981] bg-[#10B981] text-[#052016]'
                              : 'border-slate-700 bg-[#0A1222] text-slate-300 hover:border-[#38BDF8]'
                          }`}
                        >
                          <Scale className="h-3 w-3" />
                          {lang === 'id' ? 'Bandingkan' : 'Compare'}
                        </button>
                        <button
                          onClick={() => onStartNegotiation(player)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#152238] px-2.5 py-1 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981] hover:text-[#052016] whitespace-nowrap"
                        >
                          {lang === 'id' ? 'Tawar' : 'Bid'}
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => onToggleShortlist(player.id)}
                          className="rounded-lg border border-slate-800 p-1.5 text-slate-500 hover:border-red-500/40 hover:text-red-400"
                          title={lang === 'id' ? 'Hapus dari shortlist' : 'Remove'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: EXISTING SMART QUERY / AI SCOUT SEARCH */}
        {activeSubTab === 'AI_SEARCH' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && runAIScoutSearch()}
                    placeholder={
                      lang === 'id'
                        ? 'Deskripsikan profil pemain yang Anda cari...'
                        : 'Describe the player profile you are looking for...'
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#070D1A] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
                <button
                  onClick={() => runAIScoutSearch()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#052016] transition-colors hover:bg-[#34D399] disabled:opacity-50 whitespace-nowrap"
                >
                  {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {lang === 'id' ? 'Cari Kandidat' : 'Run Scout Search'}
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value as ScoutRegionFilter)}
                  className="rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="ALL">
                    {lang === 'id' ? 'Semua Liga Global' : 'All Global Leagues'}
                  </option>
                  {career.isGlobalWorld ? (
                    <>
                      <option value="EUROPE_ALL">
                        {lang === 'id' ? 'Semua Liga Eropa' : 'All European Leagues'}
                      </option>
                      <option value="ASIA_ALL">
                        {lang === 'id' ? 'Semua Liga Asia' : 'All Asian Leagues'}
                      </option>
                      {ALL_WORLD_LEAGUES.filter(
                        (l) => !career.activeNations || career.activeNations.includes(l.nationId),
                      ).map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </>
                  ) : (
                    <>
                      <option value="ID_ALL">{lang === 'id' ? 'Semua Liga Indonesia' : 'All Indonesian Tiers'}</option>
                      <option value="LIGA_1">Liga 1</option>
                      <option value="LIGA_2">Liga 2</option>
                      <option value="LIGA_NUSANTARA">{lang === 'id' ? 'Divisi 3 (Liga 3)' : 'Tier 3 (Liga 3)'}</option>
                      <option value="ASIA_ALL">{lang === 'id' ? 'Semua Liga Asia' : 'All Asian Leagues'}</option>
                      {ASIAN_LEAGUE_ORDER.map((aid) => (
                        <option key={aid} value={aid}>
                          {ASIAN_LEAGUE_LABELS[aid][lang]}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                <select
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value as 'ALL' | PositionCategory)}
                  className="rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="ALL">{lang === 'id' ? 'Semua Posisi' : 'All Positions'}</option>
                  <option value="GK">GK</option>
                  <option value="DEF">DEF</option>
                  <option value="MID">MID</option>
                  <option value="FWD">FWD</option>
                </select>
                <label className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-slate-300">
                  <span>Max {lang === 'id' ? 'Usia' : 'Age'}</span>
                  <input
                    type="number"
                    min={17}
                    max={38}
                    value={maxAge}
                    onChange={(e) => setMaxAge(Number(e.target.value))}
                    className="w-12 bg-transparent font-mono font-bold text-white focus:outline-none"
                  />
                </label>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {PRESET_QUERIES.map((pq, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setQuery(pq[lang]);
                      runAIScoutSearch(pq[lang]);
                    }}
                    className="rounded-md border border-slate-800 bg-[#0A1222] px-2.5 py-1 text-[11px] text-slate-400 transition-colors hover:border-[#38BDF8]/40 hover:text-slate-100"
                  >
                    {pq[lang]}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {result && (
              <div className="space-y-2.5">
                <div className="rounded-xl border border-[#38BDF8]/35 bg-[#0E172A] p-4">
                  <div className="font-display text-sm font-bold text-white">{result.scoutHeadline}</div>
                  <p className="mt-1 text-xs text-slate-300">{result.marketOverview}</p>
                </div>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {result.recommendations.map((rec) => {
                    const pl = career.players[rec.playerId];
                    if (!pl) return null;
                    const club = pl.clubId ? career.clubs[pl.clubId] : null;
                    const isShortlisted = career.shortlistIds.includes(pl.id);
                    return (
                      <div
                        key={rec.playerId}
                        className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-3.5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <button
                                onClick={() => onInspectPlayer(pl)}
                                className="font-display text-sm font-bold text-white hover:text-[#38BDF8]"
                              >
                                {pl.name}
                              </button>
                              <div className="text-[11px] text-slate-400">
                                {pl.position} · {pl.age} {lang === 'id' ? 'th' : 'y'} ·{' '}
                                {club ? club.name : 'Free Agent'}
                              </div>
                            </div>
                            <span className="font-mono text-xs font-bold text-[#10B981] tabular-nums">
                              {rec.tacticalFitScore}%
                            </span>
                          </div>
                          <p className="mt-2 text-xs text-slate-300">{rec.summary}</p>
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5">
                          <span className="font-mono text-xs font-semibold text-white tabular-nums">
                            {formatIDR(pl.marketValue, lang)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {onToggleCompare && (
                              <button
                                type="button"
                                onClick={() => onToggleCompare(pl.id)}
                                title={
                                  lang === 'id'
                                    ? 'Bandingkan Laporan Scout'
                                    : 'Compare Scout Report'
                                }
                                className={`rounded-lg border p-1.5 ${
                                  compareIds.includes(pl.id)
                                    ? 'border-[#10B981]/60 bg-[#10B981]/18 text-[#10B981]'
                                    : 'border-slate-700 text-slate-400 hover:border-[#10B981] hover:text-[#10B981]'
                                }`}
                              >
                                <Scale className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => onToggleShortlist(pl.id)}
                              className={`rounded-lg border p-1.5 ${
                                isShortlisted
                                  ? 'border-amber-400/60 bg-amber-950/40 text-amber-300'
                                  : 'border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-current' : ''}`} />
                            </button>
                            {onScoutPlayer && (
                              <button
                                onClick={() => onScoutPlayer(pl.id, true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#38BDF8]"
                              >
                                <Zap className="h-3 w-3 text-amber-400" />
                                {lang === 'id' ? 'Laporan' : 'Report'}
                              </button>
                            )}
                            <button
                              onClick={() => onStartNegotiation(pl)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#152238] px-2.5 py-1 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981] hover:text-[#052016]"
                            >
                              {lang === 'id' ? 'Tawar' : 'Bid'}
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
        </SubTabPanel>
      </div>
    </div>
  );
};
