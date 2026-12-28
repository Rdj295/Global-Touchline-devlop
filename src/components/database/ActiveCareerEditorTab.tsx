import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ImagePlus,
  Lock,
  Play,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  applyDatabasePackToCareer,
  buildDeterministicAttributes,
  createZeroSeasonStats,
  rebuildClubTacticsSafe,
} from '../../engine/realDatabaseEngine';
import { calculateMarketValue, calculateWeeklyWage } from '../../engine/worldGenerator';
import { useMedia } from '../../context/MediaContext';
import {
  compressImageFileToDataUrl,
  sanitizeExternalImageUrl,
} from '../../services/databasePackStore';
import type { ConflictResolutionMode, DatabasePack } from '../../types/database';
import type { CareerState, Language, Player, PlayerAttributes, Position } from '../../types/game';
import { formatMoney } from '../../i18n/translations';
import { ClubBadge } from '../ClubBadge';
import { NationFlag, PlayerAvatar } from '../MediaVisuals';

interface ActiveCareerEditorTabProps {
  lang: Language;
  career: CareerState | null;
  activePack: DatabasePack | null;
  onCareerUpdated: (career: CareerState, summaryMsg: string) => void;
}

const POSITIONS: Position[] = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];
const EDIT_ATTR_KEYS: Array<{ key: keyof PlayerAttributes; label: string }> = [
  { key: 'finishing', label: 'FIN' },
  { key: 'passing', label: 'PAS' },
  { key: 'dribbling', label: 'DRI' },
  { key: 'tackling', label: 'TAC' },
  { key: 'crossing', label: 'CRO' },
  { key: 'firstTouch', label: 'FTO' },
  { key: 'vision', label: 'VIS' },
  { key: 'decisions', label: 'DEC' },
  { key: 'positioning', label: 'POS' },
  { key: 'composure', label: 'CMP' },
  { key: 'pace', label: 'PAC' },
  { key: 'acceleration', label: 'ACC' },
  { key: 'stamina', label: 'STA' },
  { key: 'strength', label: 'STR' },
  { key: 'agility', label: 'AGI' },
  { key: 'reflexes', label: 'REF' },
  { key: 'handling', label: 'HAN' },
];
const PAGE_SIZE = 20;

export const ActiveCareerEditorTab: React.FC<ActiveCareerEditorTabProps> = ({
  lang,
  career,
  activePack,
  onCareerUpdated,
}) => {
  const { setMediaItem, refreshAll } = useMedia();
  const [query, setQuery] = useState('');
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Player | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');
  const [applyMode, setApplyMode] = useState<ConflictResolutionMode>('MERGE_UPDATE');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const leaguesInCareer = useMemo(() => {
    if (!career) return [];
    const set = new Set<string>();
    for (const c of Object.values(career.clubs)) {
      if (c.worldLeagueId) set.add(c.worldLeagueId);
    }
    return Array.from(set).sort();
  }, [career]);

  const sortedClubs = useMemo(() => {
    if (!career) return [];
    return Object.values(career.clubs).sort((a, b) => a.name.localeCompare(b.name));
  }, [career]);

  const filteredPlayers = useMemo(() => {
    if (!career) return [];
    const q = query.trim().toLowerCase();
    return Object.values(career.players)
      .filter((p) => {
        if (!p.clubId || !career.clubs[p.clubId] || p.isGreyTrialist) return false;
        const club = career.clubs[p.clubId];
        if (leagueFilter !== 'ALL' && club.worldLeagueId !== leagueFilter) return false;
        if (posFilter !== 'ALL' && p.position !== posFilter) return false;
        if (q) {
          return (
            p.name.toLowerCase().includes(q) ||
            club.name.toLowerCase().includes(q) ||
            p.nationality.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.ca - a.ca);
  }, [career, query, leagueFilter, posFilter]);

  if (!career) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#0E172A] p-8 text-center text-xs text-slate-400">
        {lang === 'id'
          ? 'Editor Karier Aktif hanya tersedia saat sebuah karier sedang dimuat. Mulai atau lanjutkan karier terlebih dahulu.'
          : 'Active Career Editor is available once a career is loaded. Start or continue a career first.'}
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagePlayers = filteredPlayers.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const handleApplyPack = async () => {
    if (!activePack) return;
    setBusy(true);
    setNotice(null);
    try {
      const { career: next, summary } = await applyDatabasePackToCareer(
        career,
        activePack,
        applyMode,
      );
      await refreshAll();
      const msg =
        lang === 'id'
          ? `Pack diterapkan: ${summary.clubsUpdated} klub, ${summary.playersUpdated} diperbarui, ${summary.playersAdded} ditambah, ${summary.mediaApplied} aset media.`
          : `Pack applied: ${summary.clubsUpdated} clubs, ${summary.playersUpdated} updated, ${summary.playersAdded} added, ${summary.mediaApplied} media assets.`;
      onCareerUpdated(next, msg);
      setNotice(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleAddNewPlayer = () => {
    const club = career.clubs[career.userClubId];
    if (!club) return;
    const baseAttrs = buildDeterministicAttributes(
      {
        id: `custom_${Date.now()}`,
        name: 'New Player',
        clubName: club.name,
        nationality: 'England',
        age: 22,
        position: 'CM',
        source: 'EDITOR',
      },
      club.reputation,
    );
    const mv = calculateMarketValue(baseAttrs.ca, baseAttrs.dynamicPa, 22, club.tier);
    const draft: Player = {
      id: `custom_${Date.now()}`,
      clubId: club.id,
      name: lang === 'id' ? 'Pemain Baru' : 'New Player',
      nationality: career.clubs[club.id]?.nationId === 'IDN' ? 'Indonesia' : 'England',
      isForeign: false,
      age: 22,
      shirtNumber: 99,
      preferredFoot: 'Right',
      position: 'CM',
      secondaryPositions: [],
      attributes: baseAttrs.attributes,
      ca: baseAttrs.ca,
      dynamicPa: baseAttrs.dynamicPa,
      potentialTrend: 'Rising',
      morale: 80,
      fitness: 95,
      sharpness: 90,
      injuryDays: 0,
      injured: false,
      wageWeekly: calculateWeeklyWage(baseAttrs.ca, club.tier),
      contractYears: 3,
      releaseClause: Math.round(mv * 1.9),
      marketValue: mv,
      lastWeekValue: mv,
      transferListed: false,
      loanListed: false,
      isAcademy: false,
      trainingFocus: 'Balanced',
      seasonStats: createZeroSeasonStats(),
      growthHistory: [{ week: career.currentWeek ?? 1, ca: baseAttrs.ca, dynamicPa: baseAttrs.dynamicPa, marketValue: mv }],
      heightCm: 180,
      weightKg: 75,
    };
    setEditing(draft);
    setPhotoUrlDraft('');
  };

  const handleSaveEdit = async () => {
    if (!editing || !editing.clubId) return;
    const oldPlayer = career.players[editing.id];
    const nextPlayers = { ...career.players, [editing.id]: editing };
    let nextCareer: CareerState = { ...career, players: nextPlayers };
    if (oldPlayer && oldPlayer.clubId && oldPlayer.clubId !== editing.clubId) {
      nextCareer = rebuildClubTacticsSafe(nextCareer, oldPlayer.clubId);
    }
    nextCareer = rebuildClubTacticsSafe(nextCareer, editing.clubId);

    const safeUrl = sanitizeExternalImageUrl(photoUrlDraft);
    if (safeUrl) {
      await setMediaItem('player', editing.id, safeUrl, 'REMOTE_URL', editing.name);
    }
    const msg =
      lang === 'id'
        ? `Perubahan disimpan untuk ${editing.name}.`
        : `Saved changes for ${editing.name}.`;
    onCareerUpdated(nextCareer, msg);
    setNotice(msg);
    setEditing(null);
    setPhotoUrlDraft('');
  };

  const handleDeletePlayer = (player: Player) => {
    if (!player.clubId) return;
    const clubSquad = Object.values(career.players).filter((p) => p.clubId === player.clubId);
    if (clubSquad.length <= 12) {
      setNotice(
        lang === 'id'
          ? 'Minimal 12 pemain diperlukan di setiap klub agar jadwal pertandingan aman.'
          : 'At least 12 players are required per club to keep fixtures playable.',
      );
      return;
    }
    const nextPlayers = { ...career.players };
    delete nextPlayers[player.id];
    const nextCareer = rebuildClubTacticsSafe({ ...career, players: nextPlayers }, player.clubId);
    const msg =
      lang === 'id' ? `${player.name} dihapus dari karier.` : `${player.name} removed from career.`;
    onCareerUpdated(nextCareer, msg);
    setNotice(msg);
    setEditing(null);
  };

  const handleUploadPlayerPhoto = async (file: File) => {
    if (!editing) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 'player');
      await setMediaItem('player', editing.id, dataUrl, 'LOCAL_UPLOAD', editing.name);
      setNotice(
        lang === 'id'
          ? `Foto profil diperbarui untuk ${editing.name}.`
          : `Profile photo updated for ${editing.name}.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    }
  };

  return (
    <div className="space-y-3">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadPlayerPhoto(f);
          e.target.value = '';
        }}
      />

      {/* Apply saved pack bar */}
      {activePack && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#10B981]/35 bg-[#0E172A] px-3.5 py-2.5 text-xs">
          <div className="min-w-0">
            <div className="font-semibold text-white">
              {lang === 'id' ? 'Paket Terpilih:' : 'Selected Pack:'} {activePack.name}
            </div>
            <div className="font-mono text-[11px] tabular-nums text-slate-400">
              {activePack.playerCount} {lang === 'id' ? 'pemain' : 'players'} ·{' '}
              {activePack.clubCount} {lang === 'id' ? 'klub' : 'clubs'} ·{' '}
              {activePack.photoCount} {lang === 'id' ? 'foto' : 'photos'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={applyMode}
              onChange={(e) => setApplyMode(e.target.value as ConflictResolutionMode)}
              className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 text-[11px] text-white"
            >
              <option value="MERGE_UPDATE">{lang === 'id' ? 'Perbarui cocok' : 'Merge update'}</option>
              <option value="REPLACE_SQUAD">{lang === 'id' ? 'Ganti skuad' : 'Replace squad'}</option>
              <option value="ADD_ONLY">{lang === 'id' ? 'Tambah baru' : 'Add only'}</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleApplyPack()}
              className="inline-flex items-center gap-1.5 rounded bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#04120D] hover:bg-[#34D399] disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {lang === 'id' ? 'Terapkan ke Karier' : 'Apply to Career'}
            </button>
          </div>
        </div>
      )}

      {/* Search / Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-[#0E172A] p-2.5">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder={lang === 'id' ? 'Cari pemain, klub, negara...' : 'Search player, club, nation...'}
            className="w-full rounded border border-slate-700 bg-[#070D1A] py-1.5 pr-3 pl-8 text-xs text-white focus:border-[#10B981] focus:outline-none"
          />
        </div>
        <select
          value={leagueFilter}
          onChange={(e) => {
            setLeagueFilter(e.target.value);
            setPage(0);
          }}
          className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 text-xs text-white"
        >
          <option value="ALL">{lang === 'id' ? 'Semua Liga' : 'All Leagues'}</option>
          {leaguesInCareer.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <select
          value={posFilter}
          onChange={(e) => {
            setPosFilter(e.target.value);
            setPage(0);
          }}
          className="rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 text-xs text-white"
        >
          <option value="ALL">{lang === 'id' ? 'Semua Pos' : 'All Pos'}</option>
          {POSITIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleAddNewPlayer}
          className="inline-flex items-center gap-1 rounded bg-[#38BDF8] px-3 py-1.5 text-xs font-bold text-[#04121D] hover:bg-[#7DD3FC]"
        >
          <Plus className="h-3.5 w-3.5" />
          {lang === 'id' ? 'Pemain Baru' : 'Add Player'}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-2 text-xs text-[#6EE7B7]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Split Layout: Table + Drawer */}
      <div className={`grid grid-cols-1 gap-3 ${editing ? 'lg:grid-cols-12' : ''}`}>
        <div className={`${editing ? 'lg:col-span-7' : ''} overflow-x-auto rounded-lg border border-slate-800 bg-[#070D1A]`}>
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="bg-[#0E172A] text-[11px] text-slate-400">
              <tr>
                <th className="px-3 py-2">{lang === 'id' ? 'Pemain' : 'Player'}</th>
                <th className="px-2 py-2">{lang === 'id' ? 'Klub' : 'Club'}</th>
                <th className="px-2 py-2 text-center">Pos</th>
                <th className="px-2 py-2 text-right font-mono">{lang === 'id' ? 'Usia' : 'Age'}</th>
                <th className="px-2 py-2 text-right font-mono">CA/PA</th>
                <th className="px-3 py-2 text-right font-mono">{lang === 'id' ? 'Nilai' : 'Value'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pagePlayers.map((p) => {
                const club = career.clubs[p.clubId!];
                const isSelected = editing?.id === p.id;
                return (
                  <tr
                    key={p.id}
                    onClick={() => {
                      setEditing({ ...p, attributes: { ...p.attributes } });
                      setPhotoUrlDraft('');
                    }}
                    className={`h-11 cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#10B981]/12' : 'hover:bg-slate-800/35'
                    }`}
                  >
                    <td className="px-3 py-1">
                      <div className="flex items-center gap-2">
                        <PlayerAvatar
                          playerId={p.id}
                          playerName={p.name}
                          primaryColor={club?.primaryColor}
                          secondaryColor={club?.secondaryColor}
                          shirtNumber={p.shirtNumber}
                          size={28}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-white">
                            <span className="truncate">{p.name}</span>
                            {p.freezeAttributes && <Lock className="h-3 w-3 shrink-0 text-[#38BDF8]" />}
                          </div>
                          <div className="flex items-center gap-1 text-[10.5px] text-slate-400">
                            <NationFlag nationality={p.nationality} size={11} />
                            <span className="truncate">{p.nationality}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-1">
                      <div className="flex items-center gap-1.5">
                        <ClubBadge
                          clubId={club.id}
                          clubName={club.name}
                          shortName={club.shortName}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          size={20}
                        />
                        <span className="max-w-[120px] truncate text-slate-300">{club.shortName}</span>
                      </div>
                    </td>
                    <td className="px-2 py-1 text-center font-mono text-[11px] font-bold text-[#38BDF8]">
                      {p.position}
                    </td>
                    <td className="px-2 py-1 text-right font-mono tabular-nums text-slate-200">{p.age}</td>
                    <td className="px-2 py-1 text-right font-mono tabular-nums">
                      <span className="font-bold text-[#10B981]">{p.ca}</span>
                      <span className="text-slate-500">/{p.dynamicPa}</span>
                    </td>
                    <td className="px-3 py-1 text-right font-mono tabular-nums text-slate-200">
                      {formatMoney(p.marketValue, lang, career.currency ?? 'EUR')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Inline Editor Drawer */}
        {editing && (
          <div className="space-y-3 rounded-lg border border-slate-700 bg-[#0E172A] p-3.5 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2.5">
                <PlayerAvatar
                  playerId={editing.id}
                  playerName={editing.name}
                  primaryColor={career.clubs[editing.clubId ?? '']?.primaryColor}
                  secondaryColor={career.clubs[editing.clubId ?? '']?.secondaryColor}
                  shirtNumber={editing.shirtNumber}
                  size={40}
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-white">{editing.name}</div>
                  <div className="font-mono text-[10.5px] text-slate-400">{editing.id}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Photo Upload + URL */}
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={photoUrlDraft}
                onChange={(e) => setPhotoUrlDraft(e.target.value)}
                placeholder={lang === 'id' ? 'URL foto profil (https://...)' : 'Profile photo URL (https://...)'}
                className="min-w-0 flex-1 rounded border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-[11px] text-white"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-[11px] font-semibold text-[#10B981] hover:border-[#10B981]"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Foto' : 'Photo'}
              </button>
            </div>

            {/* Bio Grid */}
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="col-span-2">
                <label className="text-slate-400">{lang === 'id' ? 'Nama Lengkap' : 'Full Name'}</label>
                <input
                  type="text"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-slate-400">{lang === 'id' ? 'Klub' : 'Club'}</label>
                <select
                  value={editing.clubId ?? ''}
                  onChange={(e) => setEditing({ ...editing, clubId: e.target.value })}
                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 text-xs text-white"
                >
                  {sortedClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.worldLeagueId})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-400">{lang === 'id' ? 'Negara' : 'Nationality'}</label>
                <input
                  type="text"
                  value={editing.nationality}
                  onChange={(e) => setEditing({ ...editing, nationality: e.target.value })}
                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-slate-400">{lang === 'id' ? 'Posisi' : 'Position'}</label>
                <select
                  value={editing.position}
                  onChange={(e) => setEditing({ ...editing, position: e.target.value as Position })}
                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 text-xs text-white"
                >
                  {POSITIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-400">{lang === 'id' ? 'Usia / No.' : 'Age / #No.'}</label>
                <div className="mt-0.5 flex gap-1.5">
                  <input
                    type="number"
                    min={15}
                    max={45}
                    value={editing.age}
                    onChange={(e) => setEditing({ ...editing, age: Math.max(15, Math.min(45, Number(e.target.value) || 20)) })}
                    className="w-1/2 rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 font-mono text-xs tabular-nums text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={editing.shirtNumber}
                    onChange={(e) =>
                      setEditing({ ...editing, shirtNumber: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })
                    }
                    className="w-1/2 rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 font-mono text-xs tabular-nums text-white"
                  />
                </div>
              </div>
              <div>
                <label className="text-slate-400">CA / PA (1–100)</label>
                <div className="mt-0.5 flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editing.ca}
                    onChange={(e) => setEditing({ ...editing, ca: Math.max(1, Math.min(100, Number(e.target.value) || 50)) })}
                    className="w-1/2 rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 font-mono text-xs tabular-nums text-[#10B981]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editing.dynamicPa}
                    onChange={(e) =>
                      setEditing({ ...editing, dynamicPa: Math.max(1, Math.min(100, Number(e.target.value) || 60)) })
                    }
                    className="w-1/2 rounded border border-slate-700 bg-[#070D1A] px-2 py-1.5 font-mono text-xs tabular-nums text-[#38BDF8]"
                  />
                </div>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.freezeAttributes)}
                    onChange={(e) => setEditing({ ...editing, freezeAttributes: e.target.checked })}
                    className="accent-[#10B981]"
                  />
                  <Lock className="h-3 w-3 text-[#38BDF8]" />
                  <span>{lang === 'id' ? 'Kunci Atribut' : 'Freeze Attributes'}</span>
                </label>
              </div>
            </div>

            {/* Key Attributes Grid */}
            <div>
              <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                {lang === 'id' ? 'Atribut Utama (1–20)' : 'Key Attributes (1–20)'}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {EDIT_ATTR_KEYS.map(({ key, label }) => (
                  <label key={key} className="flex flex-col rounded border border-slate-800 bg-[#070D1A] px-1.5 py-1">
                    <span className="font-mono text-[9.5px] text-slate-400">{label}</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={editing.attributes[key]}
                      onChange={(e) => {
                        const v = Math.max(1, Math.min(20, Number(e.target.value) || 1));
                        setEditing({
                          ...editing,
                          attributes: { ...editing.attributes, [key]: v },
                        });
                      }}
                      className="w-full bg-transparent font-mono text-xs font-bold tabular-nums text-white focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
              {career.players[editing.id] ? (
                <button
                  type="button"
                  onClick={() => handleDeletePlayer(editing)}
                  className="inline-flex items-center gap-1 rounded border border-[#DC2626]/50 px-2.5 py-1.5 text-xs text-[#FCA5A5] hover:bg-[#DC2626]/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Hapus' : 'Delete'}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                className="inline-flex items-center gap-1.5 rounded bg-[#10B981] px-4 py-1.5 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
              >
                <Save className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Simpan Pemain' : 'Save Player'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pagination */}
      {filteredPlayers.length > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono tabular-nums">
            {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filteredPlayers.length)} /{' '}
            {filteredPlayers.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded border border-slate-700 bg-[#0E172A] px-2.5 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="font-mono tabular-nums">
              {safePage + 1}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="rounded border border-slate-700 bg-[#0E172A] px-2.5 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
