import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  RotateCcw,
  Scale,
  Search,
  Sparkles,
  Star,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CareerState, Language, Player } from '../types/game';
import { getPositionCategory } from '../data/formations';
import { ASIAN_LEAGUE_LABELS, formatAnnualWage, formatIDR } from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';
import { getPlayerScoutView } from '../engine/fmEngine';
import {
  AttributeComparisonRow,
  buildAttributeComparisonRows,
  buildPlayerScoutComparisonProfile,
  buildScoutComparisonVerdict,
  formatWillingnessLabel,
  getSuggestedComparePeers,
  isSamePositionGroup,
  PlayerScoutComparisonProfile,
} from '../engine/transferEngine';
import { ClubBadge } from './ClubBadge';
import { FMStarRating } from './FMWidgets';
import {
  AnimatedModalOverlay,
  MOTION_TIMING,
  SlidingActivePill,
  SMOOTH_EASE,
  SubTabPanel,
} from './FMWidgets';

interface ScoutCompareDockProps {
  career: CareerState;
  lang: Language;
  compareSlots: [string | null, string | null];
  modalOpen: boolean;
  onOpenModal: () => void;
  onClear: () => void;
}

export const ScoutCompareDock: React.FC<ScoutCompareDockProps> = ({
  career,
  lang,
  compareSlots,
  modalOpen,
  onOpenModal,
  onClear,
}) => {
  const playerA = compareSlots[0] ? career.players[compareSlots[0]] ?? null : null;
  const playerB = compareSlots[1] ? career.players[compareSlots[1]] ?? null : null;
  const count = (playerA ? 1 : 0) + (playerB ? 1 : 0);

  return (
    <AnimatePresence>
      {!modalOpen && count > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.96 }}
          transition={{ duration: MOTION_TIMING.subTabEnter, ease: SMOOTH_EASE }}
          className="fixed bottom-4 right-4 z-[65] flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-xl border border-slate-700/80 bg-[#0E172A]/95 px-3 py-2 shadow-2xl backdrop-blur-md"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#0A1222] text-[#10B981]">
            <Scale className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
              <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
              <span className="max-w-[115px] truncate sm:max-w-[150px]">
                {playerA ? playerA.name : lang === 'id' ? 'Slot A Kosong' : 'Slot A Empty'}
              </span>
              <span className="font-mono text-[10px] text-slate-500">vs</span>
              <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]" />
              <span className="max-w-[115px] truncate text-slate-300 sm:max-w-[150px]">
                {playerB
                  ? playerB.name
                  : lang === 'id'
                  ? 'Pilih Pemain Ke-2'
                  : 'Select 2nd Player'}
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400">
              {count === 2
                ? lang === 'id'
                  ? 'Siap dibanding bersisian · Laporan Scout'
                  : 'Ready for Side-by-Side Scout Report'
                : lang === 'id'
                ? '1/2 terpilih · Klik pemain lain atau pilih di modal'
                : '1/2 selected · Pick another player or open picker'}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenModal}
            className="gt-pressable ml-1 inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
          >
            {count === 2
              ? lang === 'id'
                ? 'Bandingkan'
                : 'Compare'
              : lang === 'id'
              ? 'Pilih Ke-2'
              : 'Pick 2nd'}
          </button>

          <button
            type="button"
            onClick={onClear}
            aria-label={lang === 'id' ? 'Hapus antrean perbandingan' : 'Clear comparison'}
            className="gt-pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0A1222] text-slate-400 hover:border-slate-700 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface DualRadarChartProps {
  profileA: PlayerScoutComparisonProfile | null;
  profileB: PlayerScoutComparisonProfile | null;
  lang: Language;
}

const DualRadarChart: React.FC<DualRadarChartProps> = ({ profileA, profileB, lang }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const axesTemplate = profileA?.radarAxes ?? profileB?.radarAxes ?? [];

  if (axesTemplate.length === 0) return null;

  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 88;
  const ringFractions = [0.25, 0.5, 0.75, 1];

  const getPoint = (axisIndex: number, ratio: number) => {
    const angle = (Math.PI * 2 * axisIndex) / axesTemplate.length - Math.PI / 2;
    const r = Math.max(0.1, Math.min(1, ratio)) * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const buildPolygonPoints = (profile: PlayerScoutComparisonProfile) =>
    profile.radarAxes
      .map((ax, i) => {
        const pt = getPoint(i, ax.value / 20);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  const activeAxisIdx = hoveredIdx;
  const activeAxisMeta = activeAxisIdx !== null ? axesTemplate[activeAxisIdx] : null;
  const activeAxisA = activeAxisIdx !== null && profileA ? profileA.radarAxes[activeAxisIdx] : null;
  const activeAxisB = activeAxisIdx !== null && profileB ? profileB.radarAxes[activeAxisIdx] : null;

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-[250px] w-[250px] select-none sm:h-[272px] sm:w-[272px]"
        role="img"
        aria-label={lang === 'id' ? 'Radar Perbandingan Atribut' : 'Attribute Comparison Radar'}
      >
        {/* Concentric Hex Rings */}
        {ringFractions.map((frac) => {
          const pts = axesTemplate
            .map((_, i) => {
              const p = getPoint(i, frac);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={frac}
              points={pts}
              fill="none"
              stroke={frac === 1 ? '#334155' : '#1E293B'}
              strokeWidth={frac === 1 ? 1.2 : 1}
            />
          );
        })}

        {/* Radial Spokes */}
        {axesTemplate.map((ax, i) => {
          const outer = getPoint(i, 1);
          const isHover = hoveredIdx === i;
          return (
            <line
              key={ax.key}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke={isHover ? '#475569' : '#1E293B'}
              strokeWidth={isHover ? 1.5 : 1}
            />
          );
        })}

        {/* Player A Polygon (Emerald) */}
        {profileA && (
          <g>
            <polygon
              points={buildPolygonPoints(profileA)}
              fill="#10B981"
              fillOpacity={profileA.isExact ? 0.22 : 0.13}
              stroke="#10B981"
              strokeWidth={2}
              strokeDasharray={profileA.isExact ? undefined : '5 3'}
              strokeLinejoin="round"
            />
            {profileA.radarAxes.map((ax, i) => {
              const pt = getPoint(i, ax.value / 20);
              return (
                <circle
                  key={`a-${ax.key}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === i ? 4.5 : 3}
                  fill="#10B981"
                  stroke="#070D1A"
                  strokeWidth={1.2}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              );
            })}
          </g>
        )}

        {/* Player B Polygon (Sky) */}
        {profileB && (
          <g>
            <polygon
              points={buildPolygonPoints(profileB)}
              fill="#38BDF8"
              fillOpacity={profileB.isExact ? 0.2 : 0.12}
              stroke="#38BDF8"
              strokeWidth={2}
              strokeDasharray={profileB.isExact ? undefined : '5 3'}
              strokeLinejoin="round"
            />
            {profileB.radarAxes.map((ax, i) => {
              const pt = getPoint(i, ax.value / 20);
              return (
                <circle
                  key={`b-${ax.key}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === i ? 4.5 : 3}
                  fill="#38BDF8"
                  stroke="#070D1A"
                  strokeWidth={1.2}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              );
            })}
          </g>
        )}

        {/* Axis Labels */}
        {axesTemplate.map((ax, i) => {
          const angle = (Math.PI * 2 * i) / axesTemplate.length - Math.PI / 2;
          const labelR = maxR + 24;
          const lx = cx + Math.cos(angle) * labelR;
          const ly = cy + Math.sin(angle) * labelR;
          const anchor =
            Math.abs(Math.cos(angle)) < 0.2 ? 'middle' : Math.cos(angle) > 0 ? 'start' : 'end';
          const isHover = hoveredIdx === i;

          return (
            <text
              key={`lbl-${ax.key}`}
              x={lx}
              y={ly}
              textAnchor={anchor}
              dominantBaseline="middle"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`cursor-pointer text-[10.5px] font-semibold transition-colors ${
                isHover ? 'fill-white' : 'fill-slate-300'
              }`}
            >
              {lang === 'id' ? ax.labelId : ax.labelEn}
            </text>
          );
        })}
      </svg>

      {/* Interactive Axis Readout Strip */}
      <div className="mt-1 flex min-h-[34px] w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-1.5 text-[11px]">
        {activeAxisMeta ? (
          <>
            <span className="font-semibold text-slate-200">
              {lang === 'id' ? activeAxisMeta.labelId : activeAxisMeta.labelEn}
            </span>
            <div className="flex items-center gap-3 font-mono tabular-nums">
              {activeAxisA && (
                <span className="font-semibold text-[#10B981]">
                  {activeAxisA.displayRange}
                </span>
              )}
              {activeAxisA && activeAxisB && <span className="text-slate-600">vs</span>}
              {activeAxisB && (
                <span className="font-semibold text-[#38BDF8]">
                  {activeAxisB.displayRange}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400">
            <span>
              {lang === 'id'
                ? 'Arahkan kursor ke sumbu radar untuk detail skor'
                : 'Hover any radar axis for exact or range scores'}
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {lang === 'id' ? 'Solid: Pasti · Putus: Estimasi' : 'Solid: Exact · Dashed: Est.'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

interface QuickPlayerPickerProps {
  career: CareerState;
  lang: Language;
  anchorPlayer: Player | null;
  excludedPlayerId: string | null;
  slotTone: 'A' | 'B';
  onSelect: (playerId: string) => void;
  onClose: () => void;
}

type PickerTab = 'SUGGESTED' | 'SQUAD' | 'SHORTLIST' | 'POSITION' | 'ALL';

const QuickPlayerPicker: React.FC<QuickPlayerPickerProps> = ({
  career,
  lang,
  anchorPlayer,
  excludedPlayerId,
  slotTone,
  onSelect,
  onClose,
}) => {
  const [pickerTab, setPickerTab] = useState<PickerTab>(anchorPlayer ? 'SUGGESTED' : 'SQUAD');
  const [search, setSearch] = useState('');

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const shortlistSet = new Set(career.shortlistIds);
    const allPlayers = Object.values(career.players).filter(
      (p) => p.id !== excludedPlayerId && !p.isAcademy,
    );

    if (q.length > 0) {
      return allPlayers
        .filter((p) => {
          const club = p.clubId ? career.clubs[p.clubId] : null;
          return (
            p.name.toLowerCase().includes(q) ||
            p.position.toLowerCase().includes(q) ||
            (club?.name.toLowerCase().includes(q) ?? false) ||
            p.nationality.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => b.ca - a.ca)
        .slice(0, 30);
    }

    if (pickerTab === 'SUGGESTED' && anchorPlayer) {
      return getSuggestedComparePeers(anchorPlayer, career, 20).filter(
        (p) => p.id !== excludedPlayerId,
      );
    }
    if (pickerTab === 'SQUAD') {
      return allPlayers
        .filter((p) => p.clubId === career.userClubId)
        .sort((a, b) => b.ca - a.ca);
    }
    if (pickerTab === 'SHORTLIST') {
      return allPlayers
        .filter((p) => shortlistSet.has(p.id))
        .sort((a, b) => b.ca - a.ca);
    }
    if (pickerTab === 'POSITION' && anchorPlayer) {
      const cat = getPositionCategory(anchorPlayer.position);
      return allPlayers
        .filter((p) => getPositionCategory(p.position) === cat)
        .sort((a, b) => b.ca - a.ca)
        .slice(0, 30);
    }
    return allPlayers.sort((a, b) => b.ca - a.ca).slice(0, 30);
  }, [anchorPlayer, career, excludedPlayerId, pickerTab, search]);

  const tabItems: Array<{ id: PickerTab; label: string }> = [
    ...(anchorPlayer
      ? [{ id: 'SUGGESTED' as const, label: lang === 'id' ? 'Rekomendasi' : 'Suggested' }]
      : []),
    { id: 'SQUAD', label: lang === 'id' ? 'Skuad Saya' : 'My Squad' },
    { id: 'SHORTLIST', label: 'Shortlist' },
    ...(anchorPlayer
      ? [{ id: 'POSITION' as const, label: lang === 'id' ? 'Seposisi' : 'Same Role' }]
      : []),
    { id: 'ALL', label: lang === 'id' ? 'Semua' : 'All' },
  ];

  return (
    <div className="mt-2.5 rounded-xl border border-slate-700/80 bg-[#0A1222] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              slotTone === 'A' ? 'bg-[#10B981]' : 'bg-[#38BDF8]'
            }`}
          />
          {lang === 'id'
            ? `Pilih Pemain untuk Slot ${slotTone}`
            : `Select Player for Slot ${slotTone}`}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="relative mt-2">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            lang === 'id'
              ? 'Cari nama pemain, posisi, atau klub...'
              : 'Search player name, position, or club...'
          }
          className="h-8 w-full rounded-lg border border-slate-700 bg-[#070D1A] pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none"
        />
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {tabItems.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setPickerTab(t.id)}
            className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
              pickerTab === t.id && !search.trim()
                ? 'bg-[#152238] text-white border border-slate-700'
                : 'text-slate-400 hover:bg-[#152238]/60 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-2 max-h-[210px] space-y-1 overflow-y-auto pr-1">
        {candidates.map((p) => {
          const club = p.clubId ? career.clubs[p.clubId] : null;
          const sv = getPlayerScoutView(p, career);
          const isOwned = p.clubId === career.userClubId;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onSelect(p.id);
                onClose();
              }}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-transparent bg-[#0E172A] px-2.5 py-2 text-left transition-colors hover:border-slate-700 hover:bg-[#152238]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-slate-100">{p.name}</span>
                  <span className="font-mono text-[10.5px] font-semibold text-[#38BDF8]">
                    {p.position}
                  </span>
                  {isOwned && (
                    <span className="font-mono text-[10px] font-semibold text-[#10B981]">
                      {lang === 'id' ? 'Skuad' : 'Squad'}
                    </span>
                  )}
                </div>
                <div className="truncate text-[10.5px] text-slate-400">
                  {club ? club.name : lang === 'id' ? 'Bebas Transfer' : 'Free Agent'} · {p.age}{' '}
                  {lang === 'id' ? 'th' : 'y'} · {formatIDR(p.marketValue, lang)}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
                  {sv.caText}
                </div>
                <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                  {sv.knowledge}% {lang === 'id' ? 'info' : 'knw'}
                </div>
              </div>
            </button>
          );
        })}
        {candidates.length === 0 && (
          <div className="py-6 text-center text-xs text-slate-400">
            {lang === 'id' ? 'Tidak ada kandidat yang cocok.' : 'No matching candidates.'}
          </div>
        )}
      </div>
    </div>
  );
};

function gradeToneClass(grade: PlayerScoutComparisonProfile['scoutGrade']): string {
  if (grade === 'A+' || grade === 'A') return 'text-[#10B981]';
  if (grade === 'B+' || grade === 'B') return 'text-[#38BDF8]';
  if (grade === 'C+' || grade === 'C') return 'text-amber-300';
  if (grade === 'D') return 'text-red-400';
  return 'text-slate-400';
}

interface ScoutCompareModalProps {
  open: boolean;
  career: CareerState;
  lang: Language;
  compareSlots: [string | null, string | null];
  onClose: () => void;
  onSetSlot: (slotIndex: 0 | 1, playerId: string | null) => void;
  onSwapSlots: () => void;
  onClearSlots: () => void;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onToggleShortlist: (playerId: string) => void;
  onStartNegotiation: (player: Player) => void;
  onScoutPlayer?: (playerId: string, instant?: boolean) => void;
}

type CompareSubTab = 'OVERVIEW' | 'ATTRIBUTES' | 'STATS_FINANCE';

export const ScoutCompareModal: React.FC<ScoutCompareModalProps> = ({
  open,
  career,
  lang,
  compareSlots,
  onClose,
  onSetSlot,
  onSwapSlots,
  onClearSlots,
  onInspectPlayer,
  onInspectClub,
  onToggleShortlist,
  onStartNegotiation,
  onScoutPlayer,
}) => {
  const [activeTab, setActiveTab] = useState<CompareSubTab>('OVERVIEW');
  const [pickerSlot, setPickerSlot] = useState<0 | 1 | null>(null);

  const playerA = compareSlots[0] ? career.players[compareSlots[0]] ?? null : null;
  const playerB = compareSlots[1] ? career.players[compareSlots[1]] ?? null : null;

  const useGoalkeeperProfile = useMemo(() => {
    if (playerA && playerB) return playerA.position === 'GK' && playerB.position === 'GK';
    if (playerA) return playerA.position === 'GK';
    if (playerB) return playerB.position === 'GK';
    return false;
  }, [playerA, playerB]);

  const includeGoalkeepingAttrs = Boolean(
    playerA?.position === 'GK' || playerB?.position === 'GK',
  );

  const profileA = useMemo(
    () =>
      playerA ? buildPlayerScoutComparisonProfile(playerA, career, useGoalkeeperProfile) : null,
    [playerA, career, useGoalkeeperProfile],
  );

  const profileB = useMemo(
    () =>
      playerB ? buildPlayerScoutComparisonProfile(playerB, career, useGoalkeeperProfile) : null,
    [playerB, career, useGoalkeeperProfile],
  );

  const verdict = useMemo(
    () => (profileA && profileB ? buildScoutComparisonVerdict(profileA, profileB) : null),
    [profileA, profileB],
  );

  const attributeRows = useMemo(
    () =>
      profileA && profileB
        ? buildAttributeComparisonRows(profileA, profileB, includeGoalkeepingAttrs)
        : [],
    [profileA, profileB, includeGoalkeepingAttrs],
  );

  const groupedAttributeRows = useMemo(() => {
    const groups: Array<{
      id: AttributeComparisonRow['group'];
      titleId: string;
      titleEn: string;
      rows: AttributeComparisonRow[];
    }> = [
      { id: 'TECHNICAL', titleId: 'Teknikal', titleEn: 'Technical', rows: [] },
      { id: 'MENTAL', titleId: 'Mental', titleEn: 'Mental', rows: [] },
      { id: 'PHYSICAL', titleId: 'Fisik', titleEn: 'Physical', rows: [] },
      ...(includeGoalkeepingAttrs
        ? [{ id: 'GOALKEEPING' as const, titleId: 'Penjaga Gawang', titleEn: 'Goalkeeping', rows: [] }]
        : []),
    ];
    for (const row of attributeRows) {
      const target = groups.find((g) => g.id === row.group);
      if (target) target.rows.push(row);
    }
    return groups.filter((g) => g.rows.length > 0);
  }, [attributeRows, includeGoalkeepingAttrs]);

  const positionMismatch = Boolean(
    playerA && playerB && !isSamePositionGroup(playerA.position, playerB.position),
  );

  const suggestedForEmptyA = useMemo(
    () => (!playerA && playerB ? getSuggestedComparePeers(playerB, career, 4) : []),
    [playerA, playerB, career],
  );
  const suggestedForEmptyB = useMemo(
    () => (!playerB && playerA ? getSuggestedComparePeers(playerA, career, 4) : []),
    [playerA, playerB, career],
  );

  const renderSlotCard = (
    slotIndex: 0 | 1,
    profile: PlayerScoutComparisonProfile | null,
    oppositePlayer: Player | null,
    suggestedPeers: Player[],
  ) => {
    const isSlotA = slotIndex === 0;
    const accentDot = isSlotA ? 'bg-[#10B981]' : 'bg-[#38BDF8]';
    const accentText = isSlotA ? 'text-[#10B981]' : 'text-[#38BDF8]';
    const slotLabel = isSlotA ? 'A' : 'B';
    const isPickerOpen = pickerSlot === slotIndex;

    if (!profile) {
      return (
        <div className="flex flex-col justify-between rounded-xl border border-dashed border-slate-700/80 bg-[#0A1222]/80 p-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${accentDot}`} />
                {lang === 'id' ? `Pemain ${slotLabel} — Belum Dipilih` : `Player ${slotLabel} — Not Selected`}
              </div>
              <button
                type="button"
                onClick={() => setPickerSlot(isPickerOpen ? null : slotIndex)}
                className="gt-pressable inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#152238] px-3 text-xs font-semibold text-slate-100 hover:bg-[#1E2F4D] whitespace-nowrap"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Cari Pemain' : 'Browse Players'}
              </button>
            </div>

            {!isPickerOpen && suggestedPeers.length > 0 && (
              <div className="mt-3">
                <div className="mb-1.5 text-[11px] text-slate-400">
                  {lang === 'id'
                    ? 'Saran cepat seposisi (Skuad & Shortlist):'
                    : 'Quick same-position suggestions (Squad & Shortlist):'}
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {suggestedPeers.map((peer) => {
                    const peerClub = peer.clubId ? career.clubs[peer.clubId] : null;
                    const sv = getPlayerScoutView(peer, career);
                    return (
                      <button
                        key={peer.id}
                        type="button"
                        onClick={() => onSetSlot(slotIndex, peer.id)}
                        className="gt-pressable flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-2 text-left hover:border-slate-600"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-100">
                            {peer.name}
                          </div>
                          <div className="truncate text-[10.5px] text-slate-400">
                            {peer.position} · {peer.age} ·{' '}
                            {peerClub ? peerClub.shortName : 'FA'}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-300 tabular-nums">
                          {sv.caText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!isPickerOpen && suggestedPeers.length === 0 && (
              <p className="mt-3 text-xs text-slate-400">
                {lang === 'id'
                  ? 'Pilih pemain dari skuad Anda, shortlist, atau pasar transfer untuk memulai analisis Laporan Scout bersisian.'
                  : 'Select a player from your squad, shortlist, or the transfer market to start side-by-side Scout Report analysis.'}
              </p>
            )}
          </div>

          {isPickerOpen && (
            <QuickPlayerPicker
              career={career}
              lang={lang}
              anchorPlayer={oppositePlayer}
              excludedPlayerId={oppositePlayer?.id ?? null}
              slotTone={slotLabel}
              onSelect={(pid) => onSetSlot(slotIndex, pid)}
              onClose={() => setPickerSlot(null)}
            />
          )}
        </div>
      );
    }

    const { player, club, isOwned, scoutView, knowledge, isExact, isQueuedForScout } = profile;
    const isShortlisted = career.shortlistIds.includes(player.id);
    const activeAssignment = (career.scoutAssignments ?? []).find((s) => s.playerId === player.id);
    const clubSubtitle = club
      ? club.worldLeagueId
        ? `${club.name} (${getLeagueMeta(club.worldLeagueId)?.shortName ?? club.worldLeagueId})`
        : club.region === 'ASIA' && club.asianLeagueId
        ? `${club.name} (${ASIAN_LEAGUE_LABELS[club.asianLeagueId][lang]})`
        : club.name
      : lang === 'id'
      ? 'Bebas Transfer'
      : 'Free Agent';

    return (
      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 sm:p-4">
        {/* Top Row: Identity + Scout Grade */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {club ? (
              <button
                type="button"
                onClick={() => {
                  if (onInspectClub) {
                    onClose();
                    onInspectClub(club.id);
                  }
                }}
                className="shrink-0 transition-transform hover:scale-105"
                title={club.name}
              >
                <ClubBadge
                  shortName={club.shortName}
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  size={40}
                />
              </button>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#152238] font-mono text-xs text-slate-300">
                FA
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${accentDot}`} />
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onInspectPlayer(player);
                  }}
                  className="truncate font-display text-sm font-bold text-slate-100 hover:text-white sm:text-base"
                >
                  {player.name}
                </button>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                <span className={`font-mono font-semibold ${accentText}`}>{player.position}</span>
                <span>·</span>
                <span className="tabular-nums">
                  {player.age} {lang === 'id' ? 'th' : 'y'}
                </span>
                <span>·</span>
                <span className="truncate max-w-[160px] text-slate-300">{clubSubtitle}</span>
                <span>·</span>
                <span>{player.nationality}</span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">
                {lang === 'id' ? 'Grade' : 'Grade'}
              </div>
              <div
                className={`font-display text-xl font-extrabold leading-none tabular-nums ${gradeToneClass(
                  profile.scoutGrade,
                )}`}
              >
                {profile.scoutGrade}
              </div>
            </div>
          </div>
        </div>

        {/* Fog-of-War Knowledge Strip + Direct Scout Buttons */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
          <div className="min-w-[140px] flex-1">
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="text-slate-400">
                {isOwned
                  ? lang === 'id'
                    ? 'Pemain Skuad Anda'
                    : 'Your Squad Player'
                  : isExact
                  ? lang === 'id'
                    ? 'Laporan Scout Terverifikasi'
                    : 'Verified Scout Report'
                  : lang === 'id'
                  ? 'Data Estimasi Scout'
                  : 'Estimated Scout Data'}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  isExact ? 'text-[#10B981]' : knowledge >= 40 ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                {knowledge}%
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  isExact ? 'bg-[#10B981]' : knowledge >= 40 ? 'bg-amber-400' : 'bg-slate-500'
                }`}
                style={{ width: `${Math.max(6, knowledge)}%` }}
              />
            </div>
          </div>

          {!isOwned && !isExact && onScoutPlayer && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isQueuedForScout}
                onClick={() => onScoutPlayer(player.id, false)}
                className="gt-pressable inline-flex h-7 items-center gap-1 rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-2 text-[11px] font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20 disabled:opacity-60 whitespace-nowrap"
              >
                <Eye className="h-3 w-3" />
                {activeAssignment
                  ? lang === 'id'
                    ? `Scout (${activeAssignment.daysRemaining}h)`
                    : `Scouting (${activeAssignment.daysRemaining}d)`
                  : lang === 'id'
                  ? 'Scout 3 Hari'
                  : 'Scout 3d'}
              </button>
              <button
                type="button"
                onClick={() => onScoutPlayer(player.id, true)}
                className="gt-pressable inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-[#152238] px-2 text-[11px] font-medium text-slate-200 hover:border-slate-500 whitespace-nowrap"
                title={
                  lang === 'id'
                    ? 'Buka laporan scout penuh secara instan'
                    : 'Unlock full scout report immediately'
                }
              >
                <Zap className="h-3 w-3 text-amber-400" />
                {lang === 'id' ? 'Penuh' : 'Instant'}
              </button>
            </div>
          )}
        </div>

        {/* Action Row */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPickerSlot(isPickerOpen ? null : slotIndex)}
              className="gt-pressable inline-flex h-7 items-center gap-1 rounded-md border border-slate-700 bg-[#0E172A] px-2.5 text-[11px] font-medium text-slate-200 hover:border-slate-500 whitespace-nowrap"
            >
              {lang === 'id' ? 'Ganti' : 'Change'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onInspectPlayer(player);
              }}
              className="gt-pressable inline-flex h-7 items-center gap-1 rounded-md border border-slate-800 bg-[#0E172A] px-2.5 text-[11px] font-medium text-slate-300 hover:border-slate-600 hover:text-white whitespace-nowrap"
            >
              {lang === 'id' ? 'Profil' : 'Profile'}
            </button>
            {!isOwned && (
              <button
                type="button"
                onClick={() => onToggleShortlist(player.id)}
                className={`gt-pressable inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium whitespace-nowrap ${
                  isShortlisted
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                    : 'border-slate-800 bg-[#0E172A] text-slate-300 hover:border-slate-600'
                }`}
              >
                <Star className={`h-3 w-3 ${isShortlisted ? 'fill-current' : ''}`} />
                Shortlist
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isOwned && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartNegotiation(player);
                }}
                className="gt-pressable inline-flex h-7 items-center gap-1 rounded-md bg-[#10B981] px-2.5 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
              >
                <ArrowUpRight className="h-3 w-3" />
                {player.clubId
                  ? lang === 'id'
                    ? 'Tawar'
                    : 'Bid'
                  : lang === 'id'
                  ? 'Rekrut'
                  : 'Sign'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onSetSlot(slotIndex, null)}
              aria-label={lang === 'id' ? 'Kosongkan slot' : 'Clear slot'}
              className="gt-pressable flex h-7 w-7 items-center justify-center rounded-md border border-slate-800 bg-[#0E172A] text-slate-500 hover:border-slate-600 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Inline Quick Picker when user clicks Change */}
        {isPickerOpen && (
          <QuickPlayerPicker
            career={career}
            lang={lang}
            anchorPlayer={oppositePlayer}
            excludedPlayerId={oppositePlayer?.id ?? null}
            slotTone={slotLabel}
            onSelect={(pid) => onSetSlot(slotIndex, pid)}
            onClose={() => setPickerSlot(null)}
          />
        )}
      </div>
    );
  };

  const renderWinnerLabel = (winner: 'A' | 'B' | 'TIE' | 'UNCERTAIN') => {
    if (winner === 'A' && profileA) {
      return <span className="font-semibold text-[#10B981]">{profileA.player.name}</span>;
    }
    if (winner === 'B' && profileB) {
      return <span className="font-semibold text-[#38BDF8]">{profileB.player.name}</span>;
    }
    if (winner === 'UNCERTAIN') {
      return (
        <span className="font-medium text-amber-300">
          {lang === 'id' ? 'Perlu Scout' : 'Needs Scout'}
        </span>
      );
    }
    return <span className="font-medium text-slate-300">{lang === 'id' ? 'Seimbang' : 'Even'}</span>;
  };

  const subTabs: Array<{ id: CompareSubTab; labelId: string; labelEn: string }> = [
    { id: 'OVERVIEW', labelId: 'Ringkasan & Pro/Kontra', labelEn: 'Summary & Pros/Cons' },
    { id: 'ATTRIBUTES', labelId: 'Atribut Lengkap', labelEn: 'Full Attributes' },
    { id: 'STATS_FINANCE', labelId: 'Statistik & Finansial', labelEn: 'Stats & Finance' },
  ];

  return (
    <AnimatePresence>
      {open && (
        <AnimatedModalOverlay
          onClose={onClose}
          zIndexClass="z-[75]"
          alignClass="items-end justify-center p-0 sm:items-center sm:p-4"
        >
          <div className="flex h-[94dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-slate-700/80 bg-[#0E172A] shadow-2xl sm:h-auto sm:max-h-[93dvh] sm:max-w-6xl sm:rounded-xl sm:border">
            {/* Compact Sticky Modal Header */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 px-3 py-2.5 sm:px-5 sm:py-3">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#0A1222] text-[#10B981]">
                  <Scale className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm font-bold text-white sm:text-base">
                    {lang === 'id'
                      ? 'Perbandingan Laporan Scout'
                      : 'Side-by-Side Scout Comparison'}
                  </h2>
                  <div className="hidden flex-wrap items-center gap-x-2 text-[11px] text-slate-400 sm:flex">
                    <span>
                      {useGoalkeeperProfile
                        ? lang === 'id'
                          ? 'Profil Radar 6-Sumbu Kiper'
                          : 'Goalkeeper 6-Axis Radar'
                        : lang === 'id'
                        ? 'Profil Radar 6-Sumbu Outfield'
                        : 'Outfield 6-Axis Radar'}
                    </span>
                    {positionMismatch && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-amber-300">
                          {lang === 'id'
                            ? 'Lini posisi berbeda — evaluasi sesuai peran taktik'
                            : 'Different position groups — compare by tactical role'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {playerA && playerB && (
                  <button
                    type="button"
                    onClick={onSwapSlots}
                    className="gt-pressable inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0A1222] px-2 text-xs font-medium text-slate-200 hover:border-slate-500 whitespace-nowrap sm:px-2.5"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {lang === 'id' ? 'Tukar A ↔ B' : 'Swap A ↔ B'}
                    </span>
                  </button>
                )}
                {(playerA || playerB) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSlot(null);
                      onClearSlots();
                    }}
                    className="gt-pressable inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0A1222] px-2 text-xs font-medium text-slate-400 hover:border-slate-600 hover:text-slate-200 whitespace-nowrap sm:px-2.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="gt-pressable flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-600 hover:text-white sm:h-8 sm:w-8"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Unified Scrollable Body */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-2.5 pb-8 sm:space-y-4 sm:p-5">
              {/* Dual Player Header Cards */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {renderSlotCard(0, profileA, playerB, suggestedForEmptyA)}
                {renderSlotCard(1, profileB, playerA, suggestedForEmptyB)}
              </div>

              {/* Chief Scout Verdict Banner (when both players present) */}
              {verdict && profileA && profileB && (
                <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#10B981]">
                        <Sparkles className="h-3.5 w-3.5" />
                        {lang === 'id' ? 'Vonis Kepala Scout' : 'Chief Scout Verdict'}
                      </div>
                      <h3 className="mt-1 font-display text-sm font-bold text-white sm:text-base">
                        {lang === 'id' ? verdict.headlineId : verdict.headlineEn}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {lang === 'id' ? verdict.summaryId : verdict.summaryEn}
                      </p>
                      {verdict.cautionId && (
                        <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-300/90">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{lang === 'id' ? verdict.cautionId : verdict.cautionEn}</span>
                        </div>
                      )}
                    </div>

                    <div className="grid shrink-0 grid-cols-3 gap-2 lg:w-[370px]">
                      <div className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-2">
                        <div className="text-[10px] text-slate-500">
                          {lang === 'id' ? 'Dampak Instan' : 'Instant Impact'}
                        </div>
                        <div className="mt-0.5 truncate text-xs">
                          {renderWinnerLabel(verdict.instantImpactWinner)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-2">
                        <div className="text-[10px] text-slate-500">
                          {lang === 'id' ? 'Jangka Panjang' : 'Long-Term'}
                        </div>
                        <div className="mt-0.5 truncate text-xs">
                          {renderWinnerLabel(verdict.longTermValueWinner)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-2">
                        <div className="text-[10px] text-slate-500">
                          {lang === 'id' ? 'Efisiensi Biaya' : 'Cost Value'}
                        </div>
                        <div className="mt-0.5 truncate text-xs">
                          {renderWinnerLabel(verdict.financialEfficiencyWinner)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Internal Segmented Tabs */}
              {profileA && profileB ? (
                <div className="space-y-4">
                  <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-[#0A1222] p-1">
                    {subTabs.map((t) => {
                      const active = activeTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setActiveTab(t.id)}
                          className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {active && <SlidingActivePill layoutId="scout-compare-subtab" />}
                          <span className="relative z-10">
                            {lang === 'id' ? t.labelId : t.labelEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <SubTabPanel panelKey={activeTab}>
                    {/* TAB 1: OVERVIEW (Dual Radar + Key Metrics + Pros/Cons) */}
                    {activeTab === 'OVERVIEW' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                          {/* Radar Panel */}
                          <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4 lg:col-span-5">
                            <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-200">
                                {lang === 'id' ? 'Radar Profil Atribut' : 'Attribute Profile Radar'}
                              </span>
                              <div className="flex items-center gap-3 text-[11px]">
                                <span className="inline-flex items-center gap-1 text-[#10B981]">
                                  <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                                  {profileA.player.name.split(' ').slice(-1)[0]}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[#38BDF8]">
                                  <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                                  {profileB.player.name.split(' ').slice(-1)[0]}
                                </span>
                              </div>
                            </div>
                            <DualRadarChart profileA={profileA} profileB={profileB} lang={lang} />
                          </div>

                          {/* Head-to-Head Scout Summary Matrix */}
                          <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4 lg:col-span-7">
                            <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2 text-xs">
                              <span className="truncate font-bold text-[#10B981]">
                                {profileA.player.name}
                              </span>
                              <span className="shrink-0 px-2 text-[10.5px] uppercase tracking-wider text-slate-500">
                                {lang === 'id' ? 'Laporan Inti' : 'Core Report'}
                              </span>
                              <span className="truncate text-right font-bold text-[#38BDF8]">
                                {profileB.player.name}
                              </span>
                            </div>

                            <div className="space-y-2 text-xs">
                              {/* Scout Grade */}
                              <div className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2">
                                <div className={`font-display text-sm font-extrabold tabular-nums ${gradeToneClass(profileA.scoutGrade)}`}>
                                  {profileA.scoutGrade}
                                  {profileA.hasPartialData && (
                                    <span className="ml-1.5 font-mono text-[10.5px] font-normal text-slate-400">
                                      ({profileA.scoutScore})
                                    </span>
                                  )}
                                </div>
                                <div className="text-center text-[11px] text-slate-400">
                                  {lang === 'id' ? 'Grade Scout' : 'Scout Grade'}
                                </div>
                                <div className={`text-right font-display text-sm font-extrabold tabular-nums ${gradeToneClass(profileB.scoutGrade)}`}>
                                  {profileB.hasPartialData && (
                                    <span className="mr-1.5 font-mono text-[10.5px] font-normal text-slate-400">
                                      ({profileB.scoutScore})
                                    </span>
                                  )}
                                  {profileB.scoutGrade}
                                </div>
                              </div>

                              {/* Current Ability */}
                              <div className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2">
                                <div className="flex flex-col items-start gap-0.5">
                                  <FMStarRating stars={profileA.scoutView.caStars} size="xs" />
                                  <span className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
                                    CA {profileA.scoutView.caText}
                                  </span>
                                </div>
                                <div className="text-center text-[11px] text-slate-400">
                                  {lang === 'id' ? 'Kemampuan (CA)' : 'Current Ability'}
                                </div>
                                <div className="flex flex-col items-end gap-0.5">
                                  <FMStarRating stars={profileB.scoutView.caStars} size="xs" />
                                  <span className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
                                    CA {profileB.scoutView.caText}
                                  </span>
                                </div>
                              </div>

                              {/* Potential Ability */}
                              <div className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2">
                                <div className="flex flex-col items-start gap-0.5">
                                  <FMStarRating stars={profileA.scoutView.paStars} size="xs" />
                                  <span className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
                                    PA {profileA.scoutView.paText}
                                  </span>
                                </div>
                                <div className="text-center text-[11px] text-slate-400">
                                  {lang === 'id' ? 'Potensi (PA)' : 'Potential Ability'}
                                </div>
                                <div className="flex flex-col items-end gap-0.5">
                                  <FMStarRating stars={profileB.scoutView.paStars} size="xs" />
                                  <span className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
                                    PA {profileB.scoutView.paText}
                                  </span>
                                </div>
                              </div>

                              {/* Tactical Fit */}
                              <div className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2">
                                <span
                                  className={`font-mono font-semibold tabular-nums ${
                                    profileA.tacticalFitPct > profileB.tacticalFitPct
                                      ? 'text-[#10B981]'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {profileA.tacticalFitPct}%
                                </span>
                                <div className="text-center text-[11px] text-slate-400">
                                  {lang === 'id' ? 'Cocok Formasi' : 'Tactical Fit'}
                                </div>
                                <span
                                  className={`text-right font-mono font-semibold tabular-nums ${
                                    profileB.tacticalFitPct > profileA.tacticalFitPct
                                      ? 'text-[#38BDF8]'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {profileB.tacticalFitPct}%
                                </span>
                              </div>

                              {/* Transfer Willingness */}
                              <div className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2">
                                <span
                                  className={`text-[11px] font-semibold ${
                                    formatWillingnessLabel(profileA.willingness?.level ?? null, lang)
                                      .toneClass
                                  }`}
                                >
                                  {formatWillingnessLabel(profileA.willingness?.level ?? null, lang).text}
                                </span>
                                <div className="text-center text-[11px] text-slate-400">
                                  {lang === 'id' ? 'Minat Transfer' : 'Willingness'}
                                </div>
                                <span
                                  className={`text-right text-[11px] font-semibold ${
                                    formatWillingnessLabel(profileB.willingness?.level ?? null, lang)
                                      .toneClass
                                  }`}
                                >
                                  {formatWillingnessLabel(profileB.willingness?.level ?? null, lang).text}
                                </span>
                              </div>

                              {/* Market Value */}
                              <div className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2">
                                <span
                                  className={`font-mono font-semibold tabular-nums ${
                                    profileA.player.marketValue < profileB.player.marketValue
                                      ? 'text-[#10B981]'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {formatIDR(profileA.player.marketValue, lang)}
                                </span>
                                <div className="text-center text-[11px] text-slate-400">
                                  {lang === 'id' ? 'Nilai Pasar' : 'Market Value'}
                                </div>
                                <span
                                  className={`text-right font-mono font-semibold tabular-nums ${
                                    profileB.player.marketValue < profileA.player.marketValue
                                      ? 'text-[#38BDF8]'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {formatIDR(profileB.player.marketValue, lang)}
                                </span>
                              </div>

                              {/* Weekly Wage */}
                              <div className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2">
                                <span
                                  className={`font-mono tabular-nums ${
                                    profileA.player.wageWeekly < profileB.player.wageWeekly
                                      ? 'font-semibold text-[#10B981]'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {formatIDR(profileA.player.wageWeekly, lang)}/
                                  {lang === 'id' ? 'mgg' : 'wk'}
                                </span>
                                <div className="text-center text-[11px] text-slate-400">
                                  {lang === 'id' ? 'Gaji Mingguan' : 'Weekly Wage'}
                                </div>
                                <span
                                  className={`text-right font-mono tabular-nums ${
                                    profileB.player.wageWeekly < profileA.player.wageWeekly
                                      ? 'font-semibold text-[#38BDF8]'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {formatIDR(profileB.player.wageWeekly, lang)}/
                                  {lang === 'id' ? 'mgg' : 'wk'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Pros & Cons Side-by-Side */}
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          {[
                            { profile: profileA, accent: 'text-[#10B981]', dot: 'bg-[#10B981]' },
                            { profile: profileB, accent: 'text-[#38BDF8]', dot: 'bg-[#38BDF8]' },
                          ].map(({ profile, accent, dot }) => (
                            <div
                              key={profile.player.id}
                              className="rounded-xl border border-slate-800 bg-[#0A1222] p-4"
                            >
                              <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                                <div className="flex items-center gap-2">
                                  <span className={`h-2 w-2 rounded-full ${dot}`} />
                                  <span className={`font-display text-xs font-bold ${accent}`}>
                                    {profile.player.name}
                                  </span>
                                </div>
                                <span className="text-[10.5px] text-slate-500">
                                  {lang === 'id' ? 'Pro & Kontra Scout' : 'Scout Pros & Cons'}
                                </span>
                              </div>

                              <div className="space-y-3">
                                <div>
                                  <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#10B981]">
                                    {lang === 'id' ? 'Keunggulan Utama' : 'Key Strengths'}
                                  </div>
                                  {profile.pros.length > 0 ? (
                                    <ul className="space-y-1.5">
                                      {profile.pros.map((item) => (
                                        <li
                                          key={item.id}
                                          className="flex items-start gap-2 text-xs text-slate-200"
                                        >
                                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                                          <span>{lang === 'id' ? item.textId : item.textEn}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="text-xs text-slate-500">
                                      {lang === 'id'
                                        ? 'Belum cukup laporan scout untuk memastikan keunggulan.'
                                        : 'Insufficient scouting data to confirm standout strengths.'}
                                    </p>
                                  )}
                                </div>

                                <div className="border-t border-slate-800/80 pt-2.5">
                                  <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-amber-300">
                                    {lang === 'id' ? 'Risiko & Catatan' : 'Risks & Concerns'}
                                  </div>
                                  {profile.cons.length > 0 ? (
                                    <ul className="space-y-1.5">
                                      {profile.cons.map((item) => (
                                        <li
                                          key={item.id}
                                          className="flex items-start gap-2 text-xs text-slate-300"
                                        >
                                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                                          <span>{lang === 'id' ? item.textId : item.textEn}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="text-xs text-slate-400">
                                      {lang === 'id'
                                        ? 'Tidak ada catatan risiko besar berdasarkan laporan saat ini.'
                                        : 'No major red flags identified from current scouting.'}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* TAB 2: FULL ATTRIBUTES MATRIX */}
                    {activeTab === 'ATTRIBUTES' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          {groupedAttributeRows.map((group) => (
                            <div
                              key={group.id}
                              className="rounded-xl border border-slate-800 bg-[#0A1222] p-4"
                            >
                              <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                                <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                                  {lang === 'id' ? group.titleId : group.titleEn}
                                </h4>
                                <div className="flex items-center gap-3 text-[10.5px]">
                                  <span className="font-semibold text-[#10B981]">
                                    {profileA.player.name.split(' ').slice(-1)[0]}
                                  </span>
                                  <span className="text-slate-600">Δ</span>
                                  <span className="font-semibold text-[#38BDF8]">
                                    {profileB.player.name.split(' ').slice(-1)[0]}
                                  </span>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                {group.rows.map((row) => {
                                  const barA = row.exactA !== null ? (row.exactA / 20) * 100 : 0;
                                  const barB = row.exactB !== null ? (row.exactB / 20) * 100 : 0;
                                  return (
                                    <div
                                      key={row.key}
                                      className="grid grid-cols-[54px_1fr_54px] items-center gap-2 rounded-lg bg-[#0E172A] px-2.5 py-1.5 text-xs"
                                    >
                                      <span
                                        className={`font-mono text-[11.5px] tabular-nums ${
                                          row.leader === 'A'
                                            ? 'font-bold text-[#10B981]'
                                            : 'text-slate-300'
                                        }`}
                                      >
                                        {row.displayA}
                                      </span>

                                      <div className="min-w-0">
                                        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-300">
                                          <span className="truncate">
                                            {lang === 'id' ? row.labelId : row.labelEn}
                                          </span>
                                          {row.delta !== null && row.delta !== 0 && (
                                            <span
                                              className={`shrink-0 font-mono text-[10px] font-semibold tabular-nums ${
                                                row.delta > 0 ? 'text-[#10B981]' : 'text-[#38BDF8]'
                                              }`}
                                            >
                                              {row.delta > 0 ? `+${row.delta}` : row.delta}
                                            </span>
                                          )}
                                        </div>
                                        {row.exactA !== null && row.exactB !== null && (
                                          <div className="mt-1 grid grid-cols-2 gap-1">
                                            <div className="flex justify-end overflow-hidden rounded-full bg-slate-800/80 h-1">
                                              <div
                                                className="h-full rounded-full bg-[#10B981]"
                                                style={{ width: `${barA}%` }}
                                              />
                                            </div>
                                            <div className="overflow-hidden rounded-full bg-slate-800/80 h-1">
                                              <div
                                                className="h-full rounded-full bg-[#38BDF8]"
                                                style={{ width: `${barB}%` }}
                                              />
                                            </div>
                                          </div>
                                        )}
                                      </div>

                                      <span
                                        className={`text-right font-mono text-[11.5px] tabular-nums ${
                                          row.leader === 'B'
                                            ? 'font-bold text-[#38BDF8]'
                                            : 'text-slate-300'
                                        }`}
                                      >
                                        {row.displayB}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* TAB 3: SEASON STATS & FINANCIAL BREAKDOWN */}
                    {activeTab === 'STATS_FINANCE' && (
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {/* Season Performance */}
                        <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                              {lang === 'id' ? 'Statistik Musim Ini' : 'Current Season Stats'}
                            </h4>
                            <span className="text-[10.5px] text-slate-500">
                              {lang === 'id' ? 'Semua Kompetisi' : 'All Competitions'}
                            </span>
                          </div>
                          <div className="space-y-1.5 text-xs">
                            {(
                              [
                                [
                                  lang === 'id' ? 'Penampilan' : 'Appearances',
                                  String(profileA.player.seasonStats.apps),
                                  String(profileB.player.seasonStats.apps),
                                  profileA.player.seasonStats.apps,
                                  profileB.player.seasonStats.apps,
                                ],
                                [
                                  lang === 'id' ? 'Rating Rata-rata' : 'Avg Rating',
                                  profileA.avgRating !== null ? profileA.avgRating.toFixed(2) : '—',
                                  profileB.avgRating !== null ? profileB.avgRating.toFixed(2) : '—',
                                  profileA.avgRating ?? -1,
                                  profileB.avgRating ?? -1,
                                ],
                                [
                                  lang === 'id' ? 'Gol' : 'Goals',
                                  String(profileA.player.seasonStats.goals),
                                  String(profileB.player.seasonStats.goals),
                                  profileA.player.seasonStats.goals,
                                  profileB.player.seasonStats.goals,
                                ],
                                [
                                  'Assists',
                                  String(profileA.player.seasonStats.assists),
                                  String(profileB.player.seasonStats.assists),
                                  profileA.player.seasonStats.assists,
                                  profileB.player.seasonStats.assists,
                                ],
                                [
                                  'xG / xA',
                                  `${profileA.player.seasonStats.xG.toFixed(1)} / ${profileA.player.seasonStats.xA.toFixed(1)}`,
                                  `${profileB.player.seasonStats.xG.toFixed(1)} / ${profileB.player.seasonStats.xA.toFixed(1)}`,
                                  profileA.player.seasonStats.xG + profileA.player.seasonStats.xA,
                                  profileB.player.seasonStats.xG + profileB.player.seasonStats.xA,
                                ],
                                [
                                  lang === 'id' ? 'Tekel Sukses' : 'Tackles Won',
                                  String(profileA.player.seasonStats.tacklesWon),
                                  String(profileB.player.seasonStats.tacklesWon),
                                  profileA.player.seasonStats.tacklesWon,
                                  profileB.player.seasonStats.tacklesWon,
                                ],
                                [
                                  lang === 'id' ? 'Nirbobol' : 'Clean Sheets',
                                  String(profileA.player.seasonStats.cleanSheets),
                                  String(profileB.player.seasonStats.cleanSheets),
                                  profileA.player.seasonStats.cleanSheets,
                                  profileB.player.seasonStats.cleanSheets,
                                ],
                                [
                                  'MOTM',
                                  String(profileA.player.seasonStats.motmCount ?? 0),
                                  String(profileB.player.seasonStats.motmCount ?? 0),
                                  profileA.player.seasonStats.motmCount ?? 0,
                                  profileB.player.seasonStats.motmCount ?? 0,
                                ],
                                [
                                  lang === 'id' ? 'Kartu (K / M)' : 'Cards (Y / R)',
                                  `${profileA.player.seasonStats.yellowCards} / ${profileA.player.seasonStats.redCards}`,
                                  `${profileB.player.seasonStats.yellowCards} / ${profileB.player.seasonStats.redCards}`,
                                  -(profileA.player.seasonStats.yellowCards + profileA.player.seasonStats.redCards * 3),
                                  -(profileB.player.seasonStats.yellowCards + profileB.player.seasonStats.redCards * 3),
                                ],
                              ] as const
                            ).map(([label, valA, valB, scoreA, scoreB]) => (
                              <div
                                key={label}
                                className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2 font-mono text-[11.5px] tabular-nums"
                              >
                                <span
                                  className={
                                    scoreA > scoreB
                                      ? 'font-bold text-[#10B981]'
                                      : 'text-slate-200'
                                  }
                                >
                                  {valA}
                                </span>
                                <span className="text-center font-sans text-[11px] text-slate-400">
                                  {label}
                                </span>
                                <span
                                  className={`text-right ${
                                    scoreB > scoreA
                                      ? 'font-bold text-[#38BDF8]'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {valB}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Financial & Contract Comparison */}
                        <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                              {lang === 'id' ? 'Finansial & Kontrak' : 'Financials & Contract'}
                            </h4>
                            <span className="text-[10.5px] text-slate-500">
                              {lang === 'id' ? 'Dampak Anggaran Klub' : 'Club Budget Impact'}
                            </span>
                          </div>
                          <div className="space-y-1.5 text-xs">
                            {(
                              [
                                [
                                  lang === 'id' ? 'Nilai Pasar' : 'Market Value',
                                  formatIDR(profileA.player.marketValue, lang),
                                  formatIDR(profileB.player.marketValue, lang),
                                  -profileA.player.marketValue,
                                  -profileB.player.marketValue,
                                ],
                                [
                                  lang === 'id' ? 'Beban Bujet Transfer' : 'Transfer Budget Load',
                                  profileA.isOwned
                                    ? lang === 'id'
                                      ? 'Milik Sendiri'
                                      : 'Owned'
                                    : !profileA.player.clubId
                                    ? '0% (Free)'
                                    : `${profileA.budgetImpactPct}%`,
                                  profileB.isOwned
                                    ? lang === 'id'
                                      ? 'Milik Sendiri'
                                      : 'Owned'
                                    : !profileB.player.clubId
                                    ? '0% (Free)'
                                    : `${profileB.budgetImpactPct}%`,
                                  -profileA.budgetImpactPct,
                                  -profileB.budgetImpactPct,
                                ],
                                [
                                  lang === 'id' ? 'Gaji / Minggu' : 'Weekly Wage',
                                  formatIDR(profileA.player.wageWeekly, lang),
                                  formatIDR(profileB.player.wageWeekly, lang),
                                  -profileA.player.wageWeekly,
                                  -profileB.player.wageWeekly,
                                ],
                                [
                                  lang === 'id' ? 'Gaji / Tahun' : 'Annual Wage',
                                  formatAnnualWage(profileA.player.wageWeekly, lang),
                                  formatAnnualWage(profileB.player.wageWeekly, lang),
                                  -profileA.estimatedAnnualCost,
                                  -profileB.estimatedAnnualCost,
                                ],
                                [
                                  lang === 'id' ? 'Klausul Rilis' : 'Release Clause',
                                  profileA.player.releaseClause > 0
                                    ? formatIDR(profileA.player.releaseClause, lang)
                                    : '—',
                                  profileB.player.releaseClause > 0
                                    ? formatIDR(profileB.player.releaseClause, lang)
                                    : '—',
                                  0,
                                  0,
                                ],
                                [
                                  lang === 'id' ? 'Sisa Kontrak' : 'Contract Left',
                                  profileA.player.clubId
                                    ? `${profileA.player.contractYears} ${lang === 'id' ? 'thn' : 'yr'}`
                                    : 'Free Agent',
                                  profileB.player.clubId
                                    ? `${profileB.player.contractYears} ${lang === 'id' ? 'thn' : 'yr'}`
                                    : 'Free Agent',
                                  0,
                                  0,
                                ],
                                [
                                  lang === 'id' ? 'Status Kuota' : 'Registration',
                                  profileA.isForeignForUser
                                    ? lang === 'id'
                                      ? 'Pemain Asing'
                                      : 'Foreign Slot'
                                    : lang === 'id'
                                    ? 'Lokal'
                                    : 'Domestic',
                                  profileB.isForeignForUser
                                    ? lang === 'id'
                                      ? 'Pemain Asing'
                                      : 'Foreign Slot'
                                    : lang === 'id'
                                    ? 'Lokal'
                                    : 'Domestic',
                                  profileA.isForeignForUser ? 0 : 1,
                                  profileB.isForeignForUser ? 0 : 1,
                                ],
                              ] as const
                            ).map(([label, valA, valB, scoreA, scoreB]) => (
                              <div
                                key={label}
                                className="grid grid-cols-3 items-center rounded-lg bg-[#0E172A] px-3 py-2 font-mono text-[11.5px] tabular-nums"
                              >
                                <span
                                  className={
                                    scoreA > scoreB
                                      ? 'font-bold text-[#10B981]'
                                      : 'text-slate-200'
                                  }
                                >
                                  {valA}
                                </span>
                                <span className="text-center font-sans text-[11px] text-slate-400">
                                  {label}
                                </span>
                                <span
                                  className={`text-right ${
                                    scoreB > scoreA
                                      ? 'font-bold text-[#38BDF8]'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {valB}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </SubTabPanel>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-[#0A1222] px-6 py-10 text-center">
                  <Scale className="mx-auto mb-2.5 h-8 w-8 text-slate-600" />
                  <div className="font-display text-sm font-bold text-slate-200">
                    {lang === 'id'
                      ? 'Pilih 2 Pemain untuk Membuka Analisis Bersisian'
                      : 'Select 2 Players to Unlock Side-by-Side Analysis'}
                  </div>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                    {lang === 'id'
                      ? 'Gunakan kartu saran cepat di atas atau tombol Cari Pemain untuk membandingkan radar atribut, Grade Scout, Pro/Kontra, serta efisiensi transfer.'
                      : 'Use the quick suggestion cards above or Browse Players to compare attribute radar, Scout Grade, Pros/Cons, and transfer cost efficiency.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </AnimatedModalOverlay>
      )}
    </AnimatePresence>
  );
};
