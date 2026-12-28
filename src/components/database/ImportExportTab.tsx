import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Link2,
  Play,
  Upload,
  XCircle,
} from 'lucide-react';
import { getAllGlobalClubSeeds } from '../../data/globalLeagues';
import {
  applyDatabasePackToCareer,
  buildCsvTemplate,
  buildJsonTemplate,
  computeProfileCoverage,
  exportCareerToDatabasePack,
  validateAndParseImportText,
} from '../../engine/realDatabaseEngine';
import {
  bulkUpsertMediaAssets,
  normalizeMediaTarget,
  saveDatabasePack,
  triggerFileDownload,
} from '../../services/databasePackStore';
import type {
  ConflictResolutionMode,
  DatabasePack,
  ImportValidationResult,
  MediaAssetRecord,
} from '../../types/database';
import type { CareerState, Language } from '../../types/game';
import { useMedia } from '../../context/MediaContext';

interface ImportExportTabProps {
  lang: Language;
  activePack: DatabasePack | null;
  career: CareerState | null;
  onPackSaved: (pack: DatabasePack) => Promise<void>;
  onCareerUpdated?: (career: CareerState, summaryMsg: string) => void;
}

export const ImportExportTab: React.FC<ImportExportTabProps> = ({
  lang,
  activePack,
  career,
  onPackSaved,
  onCareerUpdated,
}) => {
  const { refreshAll } = useMedia();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [packName, setPackName] = useState(
    activePack?.name ?? (lang === 'id' ? 'Pack Pemain Asli' : 'Real Players Pack'),
  );
  const [conflictMode, setConflictMode] = useState<ConflictResolutionMode>('MERGE_UPDATE');
  const [fileName, setFileName] = useState<string>('');
  const [validation, setValidation] = useState<ImportValidationResult | null>(null);
  const [manualAliases, setManualAliases] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const allClubOptions = useMemo(
    () =>
      getAllGlobalClubSeeds()
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [],
  );

  const profileCoverage = useMemo(() => computeProfileCoverage(activePack), [activePack]);

  const handleFileSelected = async (file: File) => {
    setNotice(null);
    setFileName(file.name);
    if (file.size > 15 * 1024 * 1024) {
      setNotice({
        kind: 'err',
        text:
          lang === 'id'
            ? 'Ukuran file melebihi batas aman 15 MB.'
            : 'File size exceeds the 15 MB limit.',
      });
      return;
    }
    const text = await file.text();
    const res = validateAndParseImportText(text, file.name, activePack?.clubAliases);
    setValidation(res);
    setManualAliases({});
  };

  const handleSaveToPack = async (applyToCareerNow: boolean) => {
    if (!validation || validation.validPlayers.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const mergedAliases = {
        ...(activePack?.clubAliases ?? {}),
        ...validation.autoMatchedClubs,
        ...manualAliases,
      };
      const normalizedPlayers = validation.validPlayers.map((p) => {
        const key = normalizeMediaTarget(p.clubName);
        const mappedId = mergedAliases[key] ?? p.clubId;
        return mappedId ? { ...p, clubId: mappedId } : p;
      });

      // Extract & store any embedded image URLs immediately into MediaContext store
      const mediaBatch: Array<Omit<MediaAssetRecord, 'key' | 'updatedAt'>> = [];
      for (const p of normalizedPlayers) {
        if (p.photoUrl) {
          mediaBatch.push({
            category: 'player',
            targetId: p.name,
            label: p.name,
            source: 'REMOTE_URL',
            dataUrlOrUrl: p.photoUrl,
          });
        }
        if (p.clubLogoUrl && p.clubId) {
          mediaBatch.push({
            category: 'club',
            targetId: p.clubId,
            label: p.clubName,
            source: 'REMOTE_URL',
            dataUrlOrUrl: p.clubLogoUrl,
          });
        }
        if (p.leagueLogoUrl && p.leagueId) {
          mediaBatch.push({
            category: 'league',
            targetId: p.leagueId,
            label: p.leagueId,
            source: 'REMOTE_URL',
            dataUrlOrUrl: p.leagueLogoUrl,
          });
        }
        if (p.flagUrl && (p.nationId || p.nationality)) {
          mediaBatch.push({
            category: 'nation',
            targetId: p.nationId ?? p.nationality,
            label: p.nationality,
            source: 'REMOTE_URL',
            dataUrlOrUrl: p.flagUrl,
          });
        }
      }

      const clubMap = new Map<string, { id: string; name: string; logoUrl?: string; leagueId?: DatabasePack['clubs'][number]['leagueId'] }>();
      for (const c of activePack?.clubs ?? []) clubMap.set(c.id || c.name, c);
      for (const p of normalizedPlayers) {
        const cid = p.clubId ?? p.clubName;
        const existing = clubMap.get(cid);
        clubMap.set(cid, {
          id: p.clubId ?? cid,
          name: p.clubName,
          leagueId: p.leagueId ?? existing?.leagueId,
          logoUrl: p.clubLogoUrl ?? existing?.logoUrl,
        });
      }

      const isCloningBuiltIn = Boolean(activePack?.isBuiltIn);
      const todayStamp = new Date().toISOString().slice(0, 10);
      const nextPack: DatabasePack = {
        id: activePack && !isCloningBuiltIn ? activePack.id : `pack_${Date.now()}`,
        name:
          packName.trim() && !(isCloningBuiltIn && packName.trim() === activePack?.name)
            ? packName.trim()
            : lang === 'id'
            ? `Pack Kustom (${todayStamp})`
            : `Custom Pack (${todayStamp})`,
        description:
          activePack && !isCloningBuiltIn
            ? activePack.description ||
              (lang === 'id'
                ? `Diimpor dari ${fileName} (${normalizedPlayers.length} pemain)`
                : `Imported from ${fileName} (${normalizedPlayers.length} players)`)
            : lang === 'id'
            ? `Diimpor dari ${fileName} (${normalizedPlayers.length} pemain)`
            : `Imported from ${fileName} (${normalizedPlayers.length} players)`,
        version: activePack && !isCloningBuiltIn ? activePack.version : `2026.${new Date().getMonth() + 1}`,
        updatedAt: new Date().toISOString(),
        transferWindowLabel: `Update ${todayStamp}`,
        isBuiltIn: false,
        sources: Array.from(new Set([...(activePack?.sources ?? []), 'CUSTOM_FILE'])),
        playerCount: normalizedPlayers.length,
        clubCount: clubMap.size,
        leagueCount: new Set(normalizedPlayers.map((p) => p.leagueId).filter(Boolean)).size,
        photoCount: normalizedPlayers.filter((p) => p.photoUrl).length,
        clubLogoCount: Array.from(clubMap.values()).filter((c) => c.logoUrl).length,
        players: normalizedPlayers,
        clubs: Array.from(clubMap.values()).map((c) => ({ ...c, source: 'CUSTOM_FILE' })),
        clubAliases: mergedAliases,
      };

      await saveDatabasePack(nextPack);
      const savedMedia = await bulkUpsertMediaAssets(mediaBatch).catch(() => 0);
      await onPackSaved(nextPack);
      await refreshAll();

      if (applyToCareerNow && career && onCareerUpdated) {
        const { career: nextCareer, summary } = await applyDatabasePackToCareer(
          career,
          nextPack,
          conflictMode,
          mergedAliases,
        );
        await refreshAll();
        const msg =
          lang === 'id'
            ? `Pack diterapkan: ${summary.clubsUpdated} klub, ${summary.playersUpdated} diperbarui, ${summary.playersAdded} ditambah, ${summary.mediaApplied} media.`
            : `Pack applied: ${summary.clubsUpdated} clubs, ${summary.playersUpdated} updated, ${summary.playersAdded} added, ${summary.mediaApplied} media.`;
        onCareerUpdated(nextCareer, msg);
        setNotice({ kind: 'ok', text: msg });
      } else {
        setNotice({
          kind: 'ok',
          text:
            lang === 'id'
              ? `Pack "${nextPack.name}" disimpan (${normalizedPlayers.length} pemain, ${savedMedia} tautan media).`
              : `Pack "${nextPack.name}" saved (${normalizedPlayers.length} players, ${savedMedia} media links).`,
        });
      }
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pack database.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Profile Verification Coverage Summary (Batch Roadmap Progress) */}
      {profileCoverage.totalPlayers > 0 && (
        <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-3.5 py-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
              {lang === 'id' ? 'Cakupan Verifikasi Profil Asli' : 'Real Profile Verification Coverage'}
            </span>
            <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
              {profileCoverage.fullVerified} {lang === 'id' ? 'penuh' : 'full'} ·{' '}
              <span className="text-sky-300">
                {profileCoverage.bioOnlyVerified} bio & role
              </span>{' '}
              / {profileCoverage.totalPlayers}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
            <div className="rounded border border-slate-800/80 bg-[#0E172A] px-2.5 py-1.5">
              <div className="text-slate-400">{lang === 'id' ? 'Tinggi / Berat' : 'Height / Weight'}</div>
              <div className="font-mono font-semibold text-white tabular-nums">
                {profileCoverage.withPhysicalBio}/{profileCoverage.totalPlayers}
              </div>
            </div>
            <div className="rounded border border-slate-800/80 bg-[#0E172A] px-2.5 py-1.5">
              <div className="text-slate-400">{lang === 'id' ? 'Kaki Dominan' : 'Preferred Foot'}</div>
              <div className="font-mono font-semibold text-white tabular-nums">
                {profileCoverage.withPreferredFoot}/{profileCoverage.totalPlayers}
              </div>
            </div>
            <div className="rounded border border-slate-800/80 bg-[#0E172A] px-2.5 py-1.5">
              <div className="text-slate-400">{lang === 'id' ? 'Role Taktis' : 'Tactical Role'}</div>
              <div className="font-mono font-semibold text-white tabular-nums">
                {profileCoverage.withRoleFamiliarity}/{profileCoverage.totalPlayers}
              </div>
            </div>
            <div className="rounded border border-slate-800/80 bg-[#0E172A] px-2.5 py-1.5">
              <div className="text-slate-400">{lang === 'id' ? 'Riwayat 3–5 Musim' : '3–5 Season History'}</div>
              <div className="font-mono font-semibold text-emerald-300 tabular-nums">
                {profileCoverage.withCareerHistory}/{profileCoverage.totalPlayers}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Row 1: Templates & Export Actions */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() =>
            triggerFileDownload('global_touchline_template.csv', buildCsvTemplate(), 'text/csv;charset=utf-8')
          }
          className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#0E172A] px-3.5 py-3 text-left transition-colors hover:border-[#38BDF8]/60"
        >
          <FileSpreadsheet className="h-5 w-5 shrink-0 text-[#38BDF8]" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">
              {lang === 'id' ? 'Unduh Template CSV' : 'Download CSV Template'}
            </div>
            <div className="truncate text-[11px] text-slate-400">
              {lang === 'id' ? '40 liga aktif + kolom foto/logo' : '40 active leagues + photo/logo cols'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            triggerFileDownload(
              'global_touchline_template.json',
              buildJsonTemplate(),
              'application/json;charset=utf-8',
            )
          }
          className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#0E172A] px-3.5 py-3 text-left transition-colors hover:border-[#10B981]/60"
        >
          <FileJson className="h-5 w-5 shrink-0 text-[#10B981]" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">
              {lang === 'id' ? 'Unduh Template JSON' : 'Download JSON Template'}
            </div>
            <div className="truncate text-[11px] text-slate-400">
              {lang === 'id' ? 'Dukungan atribut lengkap + media' : 'Full attributes + media URLs'}
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={!career && !activePack}
          onClick={() => {
            const payload = career ? exportCareerToDatabasePack(career) : activePack;
            if (!payload) return;
            triggerFileDownload(
              `${normalizeMediaTarget(payload.name || 'gt_database_pack')}.json`,
              JSON.stringify(payload, null, 2),
              'application/json;charset=utf-8',
            );
          }}
          className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#0E172A] px-3.5 py-3 text-left transition-colors hover:border-slate-600 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Download className="h-5 w-5 shrink-0 text-slate-200" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">
              {lang === 'id'
                ? career
                  ? 'Ekspor Karier Saat Ini'
                  : 'Ekspor Pack Aktif'
                : career
                ? 'Export Current Career'
                : 'Export Active Pack'}
            </div>
            <div className="truncate text-[11px] text-slate-400">
              {lang === 'id' ? 'Cadangan JSON portabel' : 'Portable JSON backup'}
            </div>
          </div>
        </button>
      </div>

      {/* Upload Zone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) void handleFileSelected(dropped);
        }}
        className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 bg-[#0A1222] px-4 py-6 text-center"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFileSelected(f);
            e.target.value = '';
          }}
        />
        <Upload className="mb-2 h-6 w-6 text-[#10B981]" />
        <p className="text-xs font-semibold text-white">
          {lang === 'id'
            ? 'Unggah atau seret file JSON / CSV pemain asli ke sini'
            : 'Upload or drop a real-player JSON / CSV file here'}
        </p>
        <p className="mt-1 max-w-xl text-[11px] text-slate-400">
          {lang === 'id'
            ? 'Mendukung kolom bio, atribut opsional, serta tautan gambar HTTPS untuk photoUrl, clubLogoUrl, leagueLogoUrl, dan flagUrl (maks. 15 MB / 25.000 baris).'
            : 'Supports bio, optional attributes, and HTTPS image URLs for photoUrl, clubLogoUrl, leagueLogoUrl, and flagUrl (max 15 MB / 25,000 rows).'}
        </p>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399]"
        >
          {fileName
            ? lang === 'id'
              ? `Ganti File (${fileName})`
              : `Replace File (${fileName})`
            : lang === 'id'
            ? 'Pilih File JSON / CSV'
            : 'Choose JSON / CSV File'}
        </button>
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

      {/* Validation Preview */}
      {validation && (
        <div className="space-y-3 rounded-lg border border-slate-800 bg-[#0E172A] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="text-xs font-bold text-white">
                {lang === 'id' ? 'Hasil Validasi File' : 'Validation Preview'} — {fileName}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {lang === 'id'
                  ? 'Periksa jumlah baris valid, peringatan, dan pemetaan klub sebelum menyimpan.'
                  : 'Review valid rows, warnings, and club mappings before saving.'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
              <span className="text-[#10B981]">
                {validation.validPlayers.length} {lang === 'id' ? 'valid' : 'valid'}
              </span>
              <span className="text-[#D97706]">
                {validation.issues.warnings.length} {lang === 'id' ? 'peringatan' : 'warnings'}
              </span>
              <span className="text-[#DC2626]">
                {validation.issues.errors.length} {lang === 'id' ? 'error' : 'errors'}
              </span>
              <span className="text-[#38BDF8]">
                {validation.detectedMediaCount.photos} {lang === 'id' ? 'foto' : 'photos'} ·{' '}
                {validation.detectedMediaCount.clubLogos} {lang === 'id' ? 'logo' : 'logos'}
              </span>
            </div>
          </div>

          {/* Unmatched club mapping */}
          {validation.unmatchedClubNames.length > 0 && (
            <div className="space-y-2 rounded-lg border border-[#D97706]/35 bg-[#D97706]/8 p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FBBF24]">
                <Link2 className="h-4 w-4" />
                <span>
                  {lang === 'id'
                    ? `Pemetaan Klub Manual (${validation.unmatchedClubNames.length} belum cocok otomatis)`
                    : `Manual Club Mapping (${validation.unmatchedClubNames.length} unmatched)`}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {validation.unmatchedClubNames.slice(0, 20).map((rawName) => {
                  const normKey = normalizeMediaTarget(rawName);
                  return (
                    <div key={rawName} className="flex items-center gap-2 text-xs">
                      <span className="w-36 truncate font-medium text-slate-200" title={rawName}>
                        {rawName}
                      </span>
                      <select
                        value={manualAliases[normKey] ?? ''}
                        onChange={(e) =>
                          setManualAliases((prev) => ({
                            ...prev,
                            [normKey]: e.target.value,
                          }))
                        }
                        className="min-w-0 flex-1 rounded border border-slate-700 bg-[#070D1A] px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="">
                          {lang === 'id' ? '— Lewati / Pilih Klub —' : '— Skip / Select Club —'}
                        </option>
                        {allClubOptions.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.worldLeagueId})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Issue sample table */}
          {(validation.issues.errors.length > 0 || validation.issues.warnings.length > 0) && (
            <div className="max-h-36 overflow-y-auto rounded border border-slate-800 bg-[#070D1A]">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-[#0B1324] text-slate-400">
                  <tr>
                    <th className="px-2.5 py-1.5 font-mono">Baris</th>
                    <th className="px-2.5 py-1.5">Status</th>
                    <th className="px-2.5 py-1.5">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {[...validation.issues.errors, ...validation.issues.warnings]
                    .slice(0, 40)
                    .map((issue, idx) => (
                      <tr key={idx} className="h-8">
                        <td className="px-2.5 font-mono tabular-nums text-slate-400">{issue.row}</td>
                        <td
                          className={`px-2.5 font-semibold ${
                            issue.severity === 'error' ? 'text-[#F87171]' : 'text-[#FBBF24]'
                          }`}
                        >
                          {issue.severity === 'error' ? (
                            <span className="inline-flex items-center gap-1">
                              <XCircle className="h-3 w-3" /> Error
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" /> Info
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 text-slate-300">
                          {issue.playerName ? `${issue.playerName}: ` : ''}
                          {issue.message}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Save & Conflict controls */}
          <div className="grid grid-cols-1 gap-3 border-t border-slate-800 pt-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                {lang === 'id' ? 'Nama Paket Database' : 'Database Pack Name'}
              </label>
              <input
                type="text"
                value={packName}
                onChange={(e) => setPackName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-white focus:border-[#10B981] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                {lang === 'id' ? 'Mode Penggabungan Skuad' : 'Squad Conflict Mode'}
              </label>
              <select
                value={conflictMode}
                onChange={(e) => setConflictMode(e.target.value as ConflictResolutionMode)}
                className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-white focus:border-[#10B981] focus:outline-none"
              >
                <option value="MERGE_UPDATE">
                  {lang === 'id'
                    ? 'Perbarui yang cocok (disarankan)'
                    : 'Merge & update matching (recommended)'}
                </option>
                <option value="REPLACE_SQUAD">
                  {lang === 'id'
                    ? 'Ganti seluruh skuad klub (jika ≥11 pemain)'
                    : 'Replace entire club squad (if ≥11 players)'}
                </option>
                <option value="ADD_ONLY">
                  {lang === 'id' ? 'Hanya tambah pemain baru' : 'Add new players only'}
                </option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy || validation.validPlayers.length === 0}
              onClick={() => void handleSaveToPack(false)}
              className="rounded-lg border border-slate-700 bg-[#070D1A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#38BDF8] disabled:opacity-45"
            >
              {busy
                ? lang === 'id'
                  ? 'Menyimpan...'
                  : 'Saving...'
                : lang === 'id'
                ? 'Simpan ke Perpustakaan Pack'
                : 'Save to Pack Library'}
            </button>
            {career && onCareerUpdated && (
              <button
                type="button"
                disabled={busy || validation.validPlayers.length === 0}
                onClick={() => void handleSaveToPack(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] disabled:opacity-45"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {lang === 'id'
                  ? 'Simpan & Terapkan ke Karier Aktif'
                  : 'Save & Apply to Active Career'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
