import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Download,
  Play,
  Plus,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { getAllGlobalClubSeeds } from '../../data/globalLeagues';
import {
  applyTransferPatchToCareer,
  buildTransferPatchTemplateCsv,
  parseTransferPatchText,
} from '../../engine/realDatabaseEngine';
import {
  bulkUpsertMediaAssets,
  normalizeMediaTarget,
  sanitizeExternalImageUrl,
  saveDatabasePack,
  triggerFileDownload,
} from '../../services/databasePackStore';
import type {
  DatabasePack,
  DatabasePlayerEntry,
  ImportRowIssue,
  MediaAssetRecord,
  TransferPatchEntry,
  TransferPatchType,
} from '../../types/database';
import type { CareerState, Language, Position } from '../../types/game';
import { useMedia } from '../../context/MediaContext';
import { JsonPatchPanel } from './JsonPatchPanel';

interface TransferPatchTabProps {
  lang: Language;
  activePack: DatabasePack | null;
  career: CareerState | null;
  onPackSaved: (pack: DatabasePack) => Promise<void>;
  onCareerUpdated?: (career: CareerState, summaryMsg: string) => void;
}

const POSITIONS: Position[] = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];

function applyEntriesToPack(
  basePack: DatabasePack | null,
  entries: TransferPatchEntry[],
  clubById: Map<string, ReturnType<typeof getAllGlobalClubSeeds>[number]>,
): { pack: DatabasePack; moved: number; added: number } {
  const players: DatabasePlayerEntry[] = basePack ? basePack.players.map((p) => ({ ...p })) : [];
  const clubs = basePack ? basePack.clubs.map((c) => ({ ...c })) : [];
  const clubSet = new Set(clubs.map((c) => c.id));
  let moved = 0;
  let added = 0;

  for (const entry of entries) {
    const toClub = entry.toClubId ? clubById.get(entry.toClubId) : undefined;
    const toClubId = toClub?.id ?? entry.toClubId;
    const toClubName = toClub?.name ?? entry.toClubName;
    const normName = normalizeMediaTarget(entry.playerName);
    const normFrom = entry.fromClubId ?? (entry.fromClubName ? normalizeMediaTarget(entry.fromClubName) : '');

    let matchIdx = -1;
    if (normFrom) {
      matchIdx = players.findIndex(
        (p) =>
          normalizeMediaTarget(p.name) === normName &&
          (p.clubId === entry.fromClubId || normalizeMediaTarget(p.clubName) === normFrom),
      );
    }
    if (matchIdx < 0) {
      matchIdx = players.findIndex((p) => normalizeMediaTarget(p.name) === normName);
    }

    if (toClub && !clubSet.has(toClub.id)) {
      clubs.push({
        id: toClub.id,
        name: toClub.name,
        shortName: toClub.shortName,
        leagueId: toClub.worldLeagueId,
        source: 'EDITOR',
      });
      clubSet.add(toClub.id);
    }

    if (matchIdx >= 0) {
      const existing = players[matchIdx];
      players[matchIdx] = {
        ...existing,
        clubId: toClubId ?? existing.clubId,
        clubName: toClubName,
        leagueId: toClub?.worldLeagueId ?? existing.leagueId,
        nationId: toClub?.nationId ?? existing.nationId,
        position: entry.position || existing.position,
        age: entry.age ?? existing.age,
        nationality: entry.nationality || existing.nationality,
        shirtNumber: entry.shirtNumber ?? existing.shirtNumber,
        marketValueEur: entry.marketValueEur ?? existing.marketValueEur,
        contractYears: entry.contractYears ?? (entry.transferType === 'LOAN' ? 1 : existing.contractYears),
        photoUrl: entry.photoUrl ?? existing.photoUrl,
        source: 'EDITOR',
      };
      moved += 1;
    } else {
      players.push({
        id: `patch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: entry.playerName,
        clubId: toClubId,
        clubName: toClubName,
        leagueId: toClub?.worldLeagueId,
        nationId: toClub?.nationId,
        nationality: entry.nationality ?? 'Unknown',
        age: entry.age ?? 23,
        shirtNumber: entry.shirtNumber,
        position: entry.position,
        marketValueEur: entry.marketValueEur,
        contractYears: entry.contractYears ?? (entry.transferType === 'LOAN' ? 1 : 3),
        photoUrl: entry.photoUrl,
        source: 'EDITOR',
      });
      added += 1;
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const isCloningBuiltIn = Boolean(basePack?.isBuiltIn);
  const pack: DatabasePack = {
    id: basePack && !isCloningBuiltIn ? basePack.id : `pack_patch_${Date.now()}`,
    name:
      basePack && !isCloningBuiltIn
        ? basePack.name
        : `Global Touchline Patched (${today})`,
    description:
      basePack?.description
        ? `${basePack.description} · Patch transfer ${today}.`
        : `Patch transfer diterapkan pada ${today}.`,
    version: `2026.${new Date().getMonth() + 1}.${new Date().getDate()}`,
    updatedAt: new Date().toISOString(),
    transferWindowLabel: `Patch Transfer · Update ${today}`,
    isBuiltIn: false,
    sources: Array.from(new Set([...(basePack?.sources ?? []), 'EDITOR'])),
    playerCount: players.length,
    clubCount: new Set(players.map((p) => p.clubId || p.clubName)).size,
    leagueCount: new Set(players.map((p) => p.leagueId).filter(Boolean)).size,
    photoCount: players.filter((p) => p.photoUrl).length,
    clubLogoCount: clubs.filter((c) => c.logoUrl).length,
    players,
    clubs,
    clubAliases: { ...(basePack?.clubAliases ?? {}) },
  };
  return { pack, moved, added };
}

export const TransferPatchTab: React.FC<TransferPatchTabProps> = ({
  lang,
  activePack,
  career,
  onPackSaved,
  onCareerUpdated,
}) => {
  const { refreshAll } = useMedia();
  const fileRef = useRef<HTMLInputElement>(null);

  const allClubs = useMemo(
    () =>
      getAllGlobalClubSeeds()
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [],
  );
  const clubById = useMemo(() => new Map(allClubs.map((c) => [c.id, c])), [allClubs]);

  // Single transfer form state
  const [playerName, setPlayerName] = useState('');
  const [fromClubId, setFromClubId] = useState('');
  const [toClubId, setToClubId] = useState('idn_prj');
  const [position, setPosition] = useState<Position>('CM');
  const [age, setAge] = useState<string>('24');
  const [nationality, setNationality] = useState('');
  const [shirtNumber, setShirtNumber] = useState('');
  const [marketValueM, setMarketValueM] = useState('');
  const [contractYears, setContractYears] = useState('3');
  const [transferType, setTransferType] = useState<TransferPatchType>('PERMANENT');
  const [photoUrl, setPhotoUrl] = useState('');

  // Queued patch rows (from form or CSV/JSON upload)
  const [queue, setQueue] = useState<TransferPatchEntry[]>([]);
  const [parseIssues, setParseIssues] = useState<ImportRowIssue[]>([]);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [patchMode, setPatchMode] = useState<'QUICK' | 'JSON'>('QUICK');

  const handleAddSingle = () => {
    setNotice(null);
    const trimmedName = playerName.trim();
    const toClub = clubById.get(toClubId);
    if (!trimmedName || !toClub) {
      setNotice({
        kind: 'err',
        text: lang === 'id' ? 'Nama pemain dan klub tujuan wajib diisi.' : 'Player name and destination club are required.',
      });
      return;
    }
    const fromClub = fromClubId ? clubById.get(fromClubId) : undefined;
    const safePhoto = photoUrl.trim() ? sanitizeExternalImageUrl(photoUrl.trim()) : undefined;
    if (photoUrl.trim() && !safePhoto) {
      setNotice({
        kind: 'err',
        text: lang === 'id' ? 'URL foto tidak valid (gunakan http/https).' : 'Invalid photo URL (use http/https).',
      });
      return;
    }
    const mvRaw = Number(marketValueM);
    const entry: TransferPatchEntry = {
      id: `patch_${Date.now()}_${queue.length}`,
      playerName: trimmedName,
      fromClubId: fromClub?.id,
      fromClubName: fromClub?.name,
      toClubId: toClub.id,
      toClubName: toClub.name,
      position,
      age: Number.isFinite(Number(age)) ? Math.max(15, Math.min(45, Math.round(Number(age)))) : undefined,
      nationality: nationality.trim() || undefined,
      shirtNumber:
        shirtNumber.trim() && Number.isFinite(Number(shirtNumber))
          ? Math.max(1, Math.min(99, Math.round(Number(shirtNumber))))
          : undefined,
      marketValueEur: Number.isFinite(mvRaw) && mvRaw > 0 ? Math.round(mvRaw * 1_000_000) : undefined,
      contractYears: Number.isFinite(Number(contractYears))
        ? Math.max(1, Math.min(6, Math.round(Number(contractYears))))
        : 3,
      transferType,
      transferDate: new Date().toISOString().slice(0, 10),
      photoUrl: safePhoto,
    };
    setQueue((prev) => [entry, ...prev]);
    setPlayerName('');
    setShirtNumber('');
    setPhotoUrl('');
    setNotice({
      kind: 'ok',
      text:
        lang === 'id'
          ? `${entry.playerName} ditambahkan ke antrean patch menuju ${entry.toClubName}.`
          : `${entry.playerName} queued for transfer to ${entry.toClubName}.`,
    });
  };

  const handleFileUpload = async (file: File) => {
    setNotice(null);
    setFileName(file.name);
    const text = await file.text();
    const res = parseTransferPatchText(text, file.name, activePack?.clubAliases);
    setParseIssues([...res.errors, ...res.warnings]);
    if (res.entries.length > 0) {
      setQueue((prev) => [...res.entries, ...prev]);
      setNotice({
        kind: 'ok',
        text:
          lang === 'id'
            ? `${res.entries.length} baris transfer dimuat dari ${file.name}.`
            : `${res.entries.length} transfer rows loaded from ${file.name}.`,
      });
    } else if (res.errors.length > 0) {
      setNotice({
        kind: 'err',
        text: res.errors[0].message,
      });
    }
  };

  const handleApplyPatch = async (applyToCareerNow: boolean) => {
    if (queue.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const { pack, moved, added } = applyEntriesToPack(activePack, queue, clubById);
      await saveDatabasePack(pack);

      const mediaBatch: Array<Omit<MediaAssetRecord, 'key' | 'updatedAt'>> = [];
      for (const e of queue) {
        if (e.photoUrl) {
          mediaBatch.push({
            category: 'player',
            targetId: e.playerName,
            label: e.playerName,
            source: 'REMOTE_URL',
            dataUrlOrUrl: e.photoUrl,
          });
        }
      }
      if (mediaBatch.length > 0) {
        await bulkUpsertMediaAssets(mediaBatch).catch(() => 0);
      }

      await onPackSaved(pack);
      await refreshAll();

      let summaryMsg =
        lang === 'id'
          ? `Patch tersimpan ke "${pack.name}": ${moved} pindah/update, ${added} baru.`
          : `Patch saved to "${pack.name}": ${moved} moved/updated, ${added} added.`;

      if (applyToCareerNow && career && onCareerUpdated) {
        const res = await applyTransferPatchToCareer(career, queue, pack.clubAliases);
        await refreshAll();
        summaryMsg =
          lang === 'id'
            ? `Patch diterapkan ke karier & pack: ${res.summary.movedCount} dipindahkan, ${res.summary.addedCount} ditambahkan, ${res.summary.clubsTouched} klub diperbarui.`
            : `Patch applied to career & pack: ${res.summary.movedCount} moved, ${res.summary.addedCount} added, ${res.summary.clubsTouched} clubs updated.`;
        onCareerUpdated(res.career, summaryMsg);
      }

      setHistory((prev) => [
        `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} — ${summaryMsg}`,
        ...prev.slice(0, 7),
      ]);
      setQueue([]);
      setParseIssues([]);
      setNotice({ kind: 'ok', text: summaryMsg });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menerapkan patch transfer.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode Toggle */}
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#070D1A] p-1">
        <button
          type="button"
          onClick={() => setPatchMode('QUICK')}
          className={`min-h-[40px] rounded-md px-3 text-xs font-bold transition ${
            patchMode === 'QUICK'
              ? 'bg-[#0E172A] text-white border border-slate-700'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          {lang === 'id' ? 'Transfer Cepat / CSV' : 'Quick Transfer / CSV'}
        </button>
        <button
          type="button"
          onClick={() => setPatchMode('JSON')}
          className={`min-h-[40px] rounded-md px-3 text-xs font-bold transition ${
            patchMode === 'JSON'
              ? 'bg-[#0E172A] text-[#7DD3FC] border border-[#38BDF8]/40'
              : 'text-slate-400 hover:text-slate-200 border border-transparent'
          }`}
        >
          {lang === 'id' ? 'JSON Patch Lengkap' : 'Full JSON Patch'}
        </button>
      </div>

      {patchMode === 'JSON' ? (
        <JsonPatchPanel
          lang={lang}
          activePack={activePack}
          onPackSaved={onPackSaved}
        />
      ) : (
        <>
      {/* Stamp banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0E172A] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 text-xs">
          <CalendarClock className="h-4 w-4 shrink-0 text-[#10B981]" />
          <div>
            <div className="font-bold text-white">
              {activePack?.name ?? (lang === 'id' ? 'Belum ada pack dipilih' : 'No pack selected')}
            </div>
            <div className="text-[11px] text-slate-400">
              {activePack?.transferWindowLabel ??
                (activePack?.updatedAt
                  ? `Update ${activePack.updatedAt.slice(0, 10)}`
                  : lang === 'id'
                  ? 'Patch akan membuat pack kustom bertanggal baru.'
                  : 'Applying a patch will create a dated custom pack.')}
              {activePack?.isBuiltIn && (
                <span className="ml-2 text-[#FBBF24]">
                  {lang === 'id'
                    ? '(Bawaan — patch otomatis disimpan sebagai salinan kustom)'
                    : '(Built-in — patch saves to a custom copy)'}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                'global_touchline_transfer_patch.csv',
                buildTransferPatchTemplateCsv(),
                'text/csv;charset=utf-8',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-[#38BDF8]"
          >
            <Download className="h-3.5 w-3.5 text-[#38BDF8]" />
            {lang === 'id' ? 'Template Patch CSV' : 'Patch CSV Template'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileUpload(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/50 bg-[#10B981]/12 px-3 py-1.5 text-[11px] font-semibold text-[#6EE7B7] hover:bg-[#10B981]/20"
          >
            <Upload className="h-3.5 w-3.5" />
            {fileName
              ? `${lang === 'id' ? 'Unggah Lagi' : 'Upload More'}`
              : lang === 'id'
              ? 'Unggah CSV/JSON Patch'
              : 'Upload Patch CSV/JSON'}
          </button>
        </div>
      </div>

      {/* Single Transfer Quick Form */}
      <div className="rounded-lg border border-slate-800 bg-[#0E172A] p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold text-white">
          <ArrowRightLeft className="h-4 w-4 text-[#10B981]" />
          <span>{lang === 'id' ? 'Tambah Transfer Satuan Cepat' : 'Quick Single Transfer'}</span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] text-slate-400">
              {lang === 'id' ? 'Nama Pemain *' : 'Player Name *'}
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Contoh: Marselino Ferdinan"
              className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-white focus:border-[#10B981] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              {lang === 'id' ? 'Dari Klub (Opsional)' : 'From Club (Optional)'}
            </label>
            <select
              value={fromClubId}
              onChange={(e) => setFromClubId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-2 text-xs text-white"
            >
              <option value="">{lang === 'id' ? '— Otomatis / Bebas —' : '— Auto / Free —'}</option>
              {allClubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.worldLeagueId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              {lang === 'id' ? 'Ke Klub Tujuan *' : 'To Club *'}
            </label>
            <select
              value={toClubId}
              onChange={(e) => setToClubId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-2 text-xs text-white"
            >
              {allClubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.worldLeagueId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-slate-400">{lang === 'id' ? 'Posisi' : 'Position'}</label>
            <select
              value={position}
              onChange={(e) => setPosition(e.target.value as Position)}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-2 text-xs text-white"
            >
              {POSITIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">{lang === 'id' ? 'Jenis' : 'Type'}</label>
            <select
              value={transferType}
              onChange={(e) => setTransferType(e.target.value as TransferPatchType)}
              className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-2 text-xs text-white"
            >
              <option value="PERMANENT">{lang === 'id' ? 'Permanen' : 'Permanent'}</option>
              <option value="LOAN">{lang === 'id' ? 'Pinjaman' : 'Loan'}</option>
              <option value="FREE">{lang === 'id' ? 'Bebas Transfer' : 'Free Transfer'}</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">{lang === 'id' ? 'Usia' : 'Age'}</label>
              <input
                type="number"
                min={15}
                max={45}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">{lang === 'id' ? 'No.' : 'No.'}</label>
              <input
                type="number"
                min={1}
                max={99}
                value={shirtNumber}
                onChange={(e) => setShirtNumber(e.target.value)}
                placeholder="—"
                className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Nilai (€ Jt)</label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={marketValueM}
                onChange={(e) => setMarketValueM(e.target.value)}
                placeholder="10.0"
                className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">{lang === 'id' ? 'Kontrak' : 'Years'}</label>
              <input
                type="number"
                min={1}
                max={6}
                value={contractYears}
                onChange={(e) => setContractYears(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="mb-1 block text-[11px] text-slate-400">
              {lang === 'id' ? 'Negara / Kebangsaan (Opsional)' : 'Nationality (Optional)'}
            </label>
            <input
              type="text"
              value={nationality}
              onChange={(e) => setNationality(e.target.value)}
              placeholder="Indonesia, England, Brazil..."
              className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-2 flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <label className="mb-1 block text-[11px] text-slate-400">
                {lang === 'id' ? 'URL Foto (Opsional)' : 'Photo URL (Optional)'}
              </label>
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-white"
              />
            </div>
            <button
              type="button"
              onClick={handleAddSingle}
              className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === 'id' ? 'Antrekan' : 'Queue'}
            </button>
          </div>
        </div>
      </div>

      {/* Notice */}
      {notice && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
            notice.kind === 'ok'
              ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#6EE7B7]'
              : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5]'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Parse warnings */}
      {parseIssues.length > 0 && (
        <div className="max-h-28 overflow-y-auto rounded-lg border border-[#D97706]/35 bg-[#D97706]/10 px-3 py-2 text-[11px] text-[#FDE68A]">
          {parseIssues.slice(0, 12).map((iss, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>
                Brs {iss.row}: {iss.playerName ? `${iss.playerName} — ` : ''}
                {iss.message}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Queued Patches Table */}
      <div className="rounded-lg border border-slate-800 bg-[#070D1A]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0E172A] px-3.5 py-2.5">
          <div className="text-xs font-bold text-white">
            {lang === 'id' ? 'Antrean Patch Transfer' : 'Queued Transfer Patches'} ({queue.length})
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {queue.length > 0 && (
              <button
                type="button"
                onClick={() => setQueue([])}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-[#DC2626] hover:text-[#FCA5A5]"
              >
                {lang === 'id' ? 'Kosongkan' : 'Clear'}
              </button>
            )}
            <button
              type="button"
              disabled={busy || queue.length === 0}
              onClick={() => void handleApplyPatch(false)}
              className="rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-1.5 text-[11px] font-semibold text-white hover:border-[#38BDF8] disabled:opacity-45"
            >
              {busy
                ? lang === 'id' ? 'Menyimpan...' : 'Saving...'
                : lang === 'id' ? 'Simpan Patch ke Pack' : 'Save Patch to Pack'}
            </button>
            {career && onCareerUpdated && (
              <button
                type="button"
                disabled={busy || queue.length === 0}
                onClick={() => void handleApplyPatch(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] disabled:opacity-45"
              >
                <Play className="h-3 w-3 fill-current" />
                {lang === 'id' ? 'Terapkan ke Pack & Karier' : 'Apply to Pack & Career'}
              </button>
            )}
          </div>
        </div>

        {queue.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500">
            {lang === 'id'
              ? 'Belum ada transfer di antrean. Tambahkan lewat formulir di atas atau unggah file CSV/JSON patch.'
              : 'No transfers queued yet. Add one above or upload a patch CSV/JSON file.'}
          </div>
        ) : (
          <div className="max-h-60 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#0B1324] text-[11px] text-slate-400">
                <tr>
                  <th className="px-3 py-2">{lang === 'id' ? 'Pemain' : 'Player'}</th>
                  <th className="px-3 py-2">{lang === 'id' ? 'Dari' : 'From'}</th>
                  <th className="px-3 py-2">{lang === 'id' ? 'Ke' : 'To'}</th>
                  <th className="px-3 py-2 font-mono">Pos</th>
                  <th className="px-3 py-2">{lang === 'id' ? 'Jenis' : 'Type'}</th>
                  <th className="px-3 py-2 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {queue.map((e) => (
                  <tr key={e.id} className="h-9 hover:bg-slate-800/30">
                    <td className="px-3 font-medium text-white">{e.playerName}</td>
                    <td className="px-3 text-slate-400">{e.fromClubName ?? '—'}</td>
                    <td className="px-3 text-[#6EE7B7]">
                      {e.toClubName}
                      {!e.toClubId && (
                        <span className="ml-1 text-[10px] text-[#FBBF24]">(?)</span>
                      )}
                    </td>
                    <td className="px-3 font-mono text-slate-300">{e.position}</td>
                    <td className="px-3 text-[11px] text-slate-300">{e.transferType}</td>
                    <td className="px-3 text-right">
                      <button
                        type="button"
                        aria-label="Remove queued transfer"
                        onClick={() => setQueue((prev) => prev.filter((item) => item.id !== e.id))}
                        className="text-slate-500 hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Applied History */}
      {history.length > 0 && (
        <div className="rounded-lg border border-slate-800 bg-[#0B1324] px-3.5 py-2.5">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {lang === 'id' ? 'Riwayat Patch Sesi Ini' : 'Session Patch Log'}
          </div>
          <ul className="space-y-1 text-[11px] text-slate-300">
            {history.map((h, i) => (
              <li key={i} className="font-mono text-[10.5px]">
                {h}
              </li>
            ))}
          </ul>
        </div>
      )}
        </>
      )}
    </div>
  );
};
