import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson2,
  ShieldCheck,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import { getAllGlobalClubSeeds } from '../../data/globalLeagues';
import {
  buildSampleDbPatchTemplate,
  exportDbPatchJson,
  parseDbPatchJson,
  validateAndApplyDbPatchToPack,
} from '../../engine/dbPatchEngine';
import { saveDatabasePack, triggerFileDownload } from '../../services/databasePackStore';
import type {
  DatabasePack,
  DbPatchDocument,
  DbPatchValidationResult,
} from '../../types/database';
import type { Language, WorldLeagueId } from '../../types/game';

interface JsonPatchPanelProps {
  lang: Language;
  activePack: DatabasePack | null;
  onPackSaved: (pack: DatabasePack) => Promise<void>;
}

const OP_LABELS: Record<string, { id: string; en: string; color: string }> = {
  TRANSFER: { id: 'Transfer', en: 'Transfer', color: 'text-[#38BDF8]' },
  UPDATE_RATING: { id: 'Rating', en: 'Rating', color: 'text-[#10B981]' },
  UPDATE_PROFILE: { id: 'Profil', en: 'Profile', color: 'text-indigo-300' },
  ADD_PLAYER: { id: 'Tambah', en: 'Add', color: 'text-emerald-300' },
  REMOVE_PLAYER: { id: 'Hapus', en: 'Remove', color: 'text-rose-300' },
  PROMOTE_RELEGATE_CLUB: { id: 'Klub', en: 'Club', color: 'text-amber-300' },
};

export const JsonPatchPanel: React.FC<JsonPatchPanelProps> = ({
  lang,
  activePack,
  onPackSaved,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rawJson, setRawJson] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [parsedDoc, setParsedDoc] = useState<DbPatchDocument | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [validation, setValidation] = useState<DbPatchValidationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const knownClubMap = useMemo(() => {
    const map = new Map<string, { id: string; name: string; leagueId?: WorldLeagueId }>();
    for (const c of getAllGlobalClubSeeds()) {
      map.set(c.id, { id: c.id, name: c.name, leagueId: c.worldLeagueId });
    }
    return map;
  }, []);

  const runDryRun = (text: string) => {
    setNotice(null);
    const trimmed = text.trim();
    if (!trimmed) {
      setParsedDoc(null);
      setParseError(
        lang === 'id'
          ? 'Tempel JSON patch atau unggah berkas .json terlebih dahulu.'
          : 'Paste a JSON patch or upload a .json file first.',
      );
      setValidation(null);
      return;
    }

    const parsed = parseDbPatchJson(trimmed);
    if (parsed.error || !parsed.doc) {
      setParsedDoc(null);
      setParseError(parsed.error ?? 'Invalid JSON');
      setValidation(null);
      return;
    }

    setParseError(null);
    setParsedDoc(parsed.doc);

    if (!activePack) {
      setValidation(null);
      setNotice({
        kind: 'err',
        text:
          lang === 'id'
            ? 'Belum ada Database Pack aktif untuk divalidasi.'
            : 'No active Database Pack loaded to validate against.',
      });
      return;
    }

    const { validation: res } = validateAndApplyDbPatchToPack(
      activePack,
      parsed.doc,
      knownClubMap,
    );
    setValidation(res);
  };

  const handleLoadTemplate = () => {
    const tpl = buildSampleDbPatchTemplate();
    const formatted = exportDbPatchJson(tpl);
    setFileName(`${tpl.patchId}.json`);
    setRawJson(formatted);
    runDryRun(formatted);
  };

  const handleExportCurrent = () => {
    const docToExport = parsedDoc ?? buildSampleDbPatchTemplate();
    const text = rawJson.trim() && !parseError ? rawJson : exportDbPatchJson(docToExport);
    const outName = `${docToExport.patchId || 'global_touchline_patch'}.json`;
    triggerFileDownload(outName, text, 'application/json;charset=utf-8');
  };

  const handleFileUpload = async (file: File) => {
    try {
      const content = await file.text();
      setFileName(file.name);
      setRawJson(content);
      runDryRun(content);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : lang === 'id'
          ? 'Gagal membaca berkas JSON.'
          : 'Failed to read JSON file.',
      );
    }
  };

  const handleApplyToPack = async () => {
    if (!activePack || !parsedDoc || !validation || !validation.valid) return;
    setBusy(true);
    setNotice(null);
    try {
      const { nextPack, validation: latestVal } = validateAndApplyDbPatchToPack(
        activePack,
        parsedDoc,
        knownClubMap,
      );
      if (!latestVal.valid) {
        setValidation(latestVal);
        setNotice({
          kind: 'err',
          text:
            lang === 'id'
              ? `Gagal menerapkan: masih ada ${latestVal.errors.length} error validasi.`
              : `Cannot apply: ${latestVal.errors.length} validation error(s) remain.`,
        });
        return;
      }

      const isCloningBuiltIn = Boolean(activePack.isBuiltIn);
      const today = new Date().toISOString().slice(0, 10);
      const finalPack: DatabasePack = {
        ...nextPack,
        id: isCloningBuiltIn ? `pack_json_patch_${Date.now()}` : activePack.id,
        name: isCloningBuiltIn
          ? `${parsedDoc.name} (${today})`
          : activePack.name,
        description: `${parsedDoc.description ? `${parsedDoc.description} · ` : ''}Patch JSON "${parsedDoc.patchId}" (${parsedDoc.version}) diterapkan ${today}.`,
        transferWindowLabel: `JSON Patch · ${parsedDoc.name} · ${today}`,
        isBuiltIn: false,
        sources: Array.from(new Set([...(activePack.sources ?? []), 'EDITOR'])),
      };

      await saveDatabasePack(finalPack);
      await onPackSaved(finalPack);
      setNotice({
        kind: 'ok',
        text:
          lang === 'id'
            ? `Patch "${parsedDoc.name}" tersimpan ke pack "${finalPack.name}" (${latestVal.summary.totalOps} operasi). Berlaku untuk karier baru.`
            : `Patch "${parsedDoc.name}" saved to pack "${finalPack.name}" (${latestVal.summary.totalOps} operations). Applies to new careers only.`,
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'id'
            ? 'Gagal menyimpan Database Pack hasil patch.'
            : 'Failed to save patched Database Pack.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Scope & Quick Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-800 bg-[#0E172A] px-3.5 py-2.5">
        <div className="flex items-start gap-2.5 text-xs">
          <FileJson2 className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
          <div>
            <div className="font-bold text-white">
              {lang === 'id' ? 'Layer Patch JSON Deklaratif (v1)' : 'Declarative JSON Patch Layer (v1)'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {lang === 'id'
                ? 'Hanya berlaku untuk karier baru & pack kustom — save karier lama tidak diubah.'
                : 'Applies to new careers & custom packs only — existing saves stay untouched.'}
              {activePack && (
                <span className="ml-2 font-mono text-[10.5px] text-slate-300 tabular-nums">
                  {activePack.playerCount}p · {activePack.clubCount}c
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadTemplate}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-[11px] font-semibold text-slate-200 transition hover:border-[#38BDF8]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
            {lang === 'id' ? 'Muat Template' : 'Load Template'}
          </button>
          <button
            type="button"
            onClick={handleExportCurrent}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-[11px] font-semibold text-slate-200 transition hover:border-slate-500"
          >
            <Download className="h-3.5 w-3.5 text-slate-300" />
            {lang === 'id' ? 'Ekspor JSON' : 'Export JSON'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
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
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#10B981]/50 bg-[#10B981]/12 px-3 text-[11px] font-semibold text-[#6EE7B7] transition hover:bg-[#10B981]/20"
          >
            <Upload className="h-3.5 w-3.5" />
            {fileName
              ? lang === 'id'
                ? 'Ganti File .json'
                : 'Replace .json'
              : lang === 'id'
              ? 'Unggah .json'
              : 'Upload .json'}
          </button>
        </div>
      </div>

      {/* JSON Editor */}
      <div className="rounded-lg border border-slate-800 bg-[#0E172A] p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="font-semibold text-slate-200">
            {fileName
              ? fileName
              : lang === 'id'
              ? 'Editor JSON Patch'
              : 'JSON Patch Editor'}
          </span>
          <span>
            {lang === 'id'
              ? 'Ops: TRANSFER · UPDATE_RATING · UPDATE_PROFILE · ADD_PLAYER · REMOVE_PLAYER · PROMOTE_RELEGATE_CLUB'
              : 'Ops: TRANSFER · UPDATE_RATING · UPDATE_PROFILE · ADD_PLAYER · REMOVE_PLAYER · PROMOTE_RELEGATE_CLUB'}
          </span>
        </div>
        <textarea
          value={rawJson}
          onChange={(e) => {
            setRawJson(e.target.value);
            setValidation(null);
            setParseError(null);
            setNotice(null);
          }}
          spellCheck={false}
          placeholder={`{\n  "schemaVersion": 1,\n  "patchId": "update_jan_2027",\n  "name": "Update Transfer Jan 2027",\n  "version": "1.0.0",\n  "date": "2027-01-15",\n  "operations": []\n}`}
          className="h-56 w-full resize-y rounded-lg border border-slate-700 bg-[#070D1A] p-3 font-mono text-[11px] leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-[#38BDF8] focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => runDryRun(rawJson)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-4 text-xs font-bold text-[#7DD3FC] transition hover:bg-[#38BDF8]/20"
          >
            <ShieldCheck className="h-4 w-4" />
            {lang === 'id' ? 'Validasi & Pratinjau' : 'Validate & Preview'}
          </button>

          <button
            type="button"
            disabled={busy || !validation?.valid || !activePack}
            onClick={() => void handleApplyToPack()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#10B981] px-4 text-xs font-bold text-[#042117] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <CheckCircle2 className="h-4 w-4" />
            {busy
              ? lang === 'id'
                ? 'Menyimpan...'
                : 'Saving...'
              : lang === 'id'
              ? 'Terapkan ke Pack (Karier Baru)'
              : 'Apply to Pack (New Careers)'}
          </button>
        </div>
      </div>

      {/* Notices */}
      {parseError && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span className="font-mono text-[11px]">{parseError}</span>
        </div>
      )}

      {notice && (
        <div
          className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
            notice.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Validation Summary & Diff */}
      {validation && parsedDoc && (
        <div className="rounded-lg border border-slate-800 bg-[#0E172A] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <div className="text-xs font-bold text-white">{parsedDoc.name}</div>
              <div className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                {parsedDoc.patchId} · v{parsedDoc.version} · {parsedDoc.date}
              </div>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              {validation.valid ? (
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Siap Diterapkan' : 'Ready to Apply'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-rose-300">
                  <XCircle className="h-3.5 w-3.5" />
                  {validation.errors.length} Error
                </span>
              )}
              {validation.warnings.length > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {validation.warnings.length} Warn
                </span>
              )}
            </div>
          </div>

          {/* Numeric Summary Strip */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-800/80 py-2 font-mono text-[11px] text-slate-300 tabular-nums">
            <span>
              <strong className="text-[#38BDF8]">{validation.summary.transfers}</strong>{' '}
              {lang === 'id' ? 'Transfer' : 'Transfers'}
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="text-[#10B981]">{validation.summary.ratingUpdates}</strong>{' '}
              Rating
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="text-indigo-300">{validation.summary.profileUpdates}</strong>{' '}
              {lang === 'id' ? 'Profil' : 'Profiles'}
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="text-emerald-300">{validation.summary.playersAdded}</strong>{' '}
              {lang === 'id' ? 'Baru' : 'Added'}
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="text-rose-300">{validation.summary.playersRemoved}</strong>{' '}
              {lang === 'id' ? 'Hapus' : 'Removed'}
            </span>
            <span className="text-slate-600">·</span>
            <span>
              <strong className="text-amber-300">{validation.summary.clubsMoved}</strong>{' '}
              {lang === 'id' ? 'Klub' : 'Clubs'}
            </span>
          </div>

          {/* Blocking Errors */}
          {validation.errors.length > 0 && (
            <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/8 p-2.5">
              <div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-rose-300">
                {lang === 'id' ? 'Error Validasi (Memblokir Apply)' : 'Validation Errors (Blocking)'}
              </div>
              <ul className="space-y-1 font-mono text-[10.5px] text-rose-200">
                {validation.errors.map((e, i) => (
                  <li key={`${e.code}-${i}`}>
                    #{e.opIndex + 1} [{e.code}] {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Warnings */}
          {validation.warnings.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/8 p-2.5">
              <div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-amber-300">
                {lang === 'id' ? 'Peringatan (Bisa Ditinjau)' : 'Warnings (Reviewable)'}
              </div>
              <ul className="space-y-1 font-mono text-[10.5px] text-amber-200">
                {validation.warnings.map((w, i) => (
                  <li key={`${w.code}-${i}`}>
                    #{w.opIndex + 1} [{w.code}] {w.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Preview Diff List */}
          {validation.preview.length > 0 && (
            <div className="mt-3 divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#070D1A]">
              {validation.preview.map((item, i) => {
                const opMeta = OP_LABELS[item.opType] ?? {
                  id: item.opType,
                  en: item.opType,
                  color: 'text-slate-300',
                };
                return (
                  <div
                    key={`${item.opIndex}-${i}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-[10px] font-bold uppercase ${opMeta.color}`}>
                          {lang === 'id' ? opMeta.id : opMeta.en}
                        </span>
                        <span className="truncate font-semibold text-white">{item.label}</span>
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-slate-400 tabular-nums">
                        {item.detail}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-bold uppercase ${
                        item.status === 'error'
                          ? 'text-rose-400'
                          : item.status === 'warning'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {item.status === 'error'
                        ? 'Error'
                        : item.status === 'warning'
                        ? 'Warn'
                        : 'OK'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
