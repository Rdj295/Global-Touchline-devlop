import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  ImagePlus,
  Search,
  Shield,
  Trash2,
  Trophy,
  Upload,
  User,
} from 'lucide-react';
import { GLOBAL_NATIONS, getAllGlobalClubSeeds } from '../../data/globalLeagues';
import { useMedia } from '../../context/MediaContext';
import {
  bulkUpsertMediaAssets,
  clearMediaCategory,
  compressImageFileToDataUrl,
  normalizeMediaTarget,
  sanitizeExternalImageUrl,
} from '../../services/databasePackStore';
import type { MediaAssetCategory, MediaAssetRecord } from '../../types/database';
import type { CareerState, Language } from '../../types/game';
import { ClubBadge } from '../ClubBadge';
import { LeagueLogo, NationFlag, PlayerAvatar } from '../MediaVisuals';

interface MediaGalleryTabProps {
  lang: Language;
  career: CareerState | null;
}

interface GalleryItem {
  id: string;
  secondaryName: string;
  title: string;
  subtitle: string;
  primaryColor?: string;
  secondaryColor?: string;
  division?: 1 | 2;
  nationId?: string;
}

const PAGE_SIZE = 24;

export const MediaGalleryTab: React.FC<MediaGalleryTabProps> = ({ lang, career }) => {
  const {
    coverage,
    resolveMediaUrl,
    setMediaItem,
    removeMediaItem,
    refreshAll,
  } = useMedia();
  const [subTab, setSubTab] = useState<MediaAssetCategory>('club');
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'CUSTOM' | 'DEFAULT'>('ALL');
  const [page, setPage] = useState(0);
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bulkInputRef = useRef<HTMLInputElement>(null);
  const singleInputRef = useRef<HTMLInputElement>(null);
  const pendingTargetRef = useRef<GalleryItem | null>(null);

  const items = useMemo<GalleryItem[]>(() => {
    if (subTab === 'nation') {
      return GLOBAL_NATIONS.map((n) => ({
        id: n.id,
        secondaryName: n.nationalityLabel,
        title: lang === 'id' ? n.nameId : n.nameEn,
        subtitle: n.nationalityLabel,
        nationId: n.id,
      }));
    }
    if (subTab === 'league') {
      return GLOBAL_NATIONS.flatMap((n) => [
        {
          id: n.tier1.id,
          secondaryName: n.tier1.shortName,
          title: n.tier1.name,
          subtitle: `${n.nameId} · Tier 1`,
          division: 1 as const,
        },
        {
          id: n.tier2.id,
          secondaryName: n.tier2.shortName,
          title: n.tier2.name,
          subtitle: `${n.nameId} · Tier 2`,
          division: 2 as const,
        },
      ]);
    }
    if (subTab === 'club') {
      const seeds = getAllGlobalClubSeeds();
      return seeds.map((c) => ({
        id: c.id,
        secondaryName: c.name,
        title: c.name,
        subtitle: `${c.worldLeagueId} · ${c.shortName}`,
        primaryColor: c.primaryColor,
        secondaryColor: c.secondaryColor,
      }));
    }
    // Players: pull from active career if loaded, else empty state prompt
    if (!career) return [];
    return Object.values(career.players)
      .filter((p) => p.clubId && career.clubs[p.clubId] && !p.isGreyTrialist)
      .sort((a, b) => b.ca - a.ca)
      .map((p) => {
        const club = career.clubs[p.clubId!];
        return {
          id: p.id,
          secondaryName: p.name,
          title: p.name,
          subtitle: `${club.name} · ${p.position} · ${p.age}`,
          primaryColor: club.primaryColor,
          secondaryColor: club.secondaryColor,
        };
      });
  }, [subTab, career, lang]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (q) {
        const hit =
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q);
        if (!hit) return false;
      }
      const hasCustom = Boolean(resolveMediaUrl(subTab, item.id, item.secondaryName));
      if (filterMode === 'CUSTOM' && !hasCustom) return false;
      if (filterMode === 'DEFAULT' && hasCustom) return false;
      return true;
    });
  }, [items, query, filterMode, resolveMediaUrl, subTab]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const handleSingleFile = async (file: File) => {
    const target = pendingTargetRef.current;
    if (!target) return;
    setBusy(true);
    setNotice(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, subTab);
      await setMediaItem(subTab, target.id, dataUrl, 'LOCAL_UPLOAD', target.title);
      setNotice(
        lang === 'id'
          ? `Gambar tersimpan untuk ${target.title}.`
          : `Image saved for ${target.title}.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setBusy(false);
      pendingTargetRef.current = null;
    }
  };

  const handleBulkFiles = async (files: FileList) => {
    setBusy(true);
    setNotice(null);
    try {
      const byNorm = new Map<string, GalleryItem>();
      for (const item of items) {
        byNorm.set(normalizeMediaTarget(item.id), item);
        byNorm.set(normalizeMediaTarget(item.secondaryName), item);
        byNorm.set(normalizeMediaTarget(item.title), item);
      }

      const toSave: Array<Omit<MediaAssetRecord, 'key' | 'updatedAt'>> = [];
      let skipped = 0;

      for (const file of Array.from(files)) {
        const stem = file.name.replace(/\.[^.]+$/, '');
        const match = byNorm.get(normalizeMediaTarget(stem));
        if (!match) {
          skipped += 1;
          continue;
        }
        try {
          const dataUrl = await compressImageFileToDataUrl(file, subTab);
          toSave.push({
            category: subTab,
            targetId: match.id,
            label: match.title,
            source: 'LOCAL_UPLOAD',
            dataUrlOrUrl: dataUrl,
          });
        } catch {
          skipped += 1;
        }
      }

      const saved = await bulkUpsertMediaAssets(toSave);
      await refreshAll();
      setNotice(
        lang === 'id'
          ? `Unggah massal selesai: ${saved} gambar cocok & tersimpan, ${skipped} dilewati.`
          : `Bulk upload complete: ${saved} matched & saved, ${skipped} skipped.`,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveUrl = async (item: GalleryItem) => {
    const raw = (urlDrafts[item.id] ?? '').trim();
    const safe = sanitizeExternalImageUrl(raw);
    if (!safe) {
      setNotice(
        lang === 'id'
          ? 'URL gambar harus diawali https:// atau http://'
          : 'Image URL must start with https:// or http://',
      );
      return;
    }
    await setMediaItem(subTab, item.id, safe, 'REMOTE_URL', item.title);
    setUrlDrafts((prev) => ({ ...prev, [item.id]: '' }));
    setNotice(
      lang === 'id' ? `URL disimpan untuk ${item.title}.` : `URL saved for ${item.title}.`,
    );
  };

  const handleClearCategory = async () => {
    setBusy(true);
    try {
      await clearMediaCategory(subTab);
      await refreshAll();
      setNotice(
        lang === 'id'
          ? 'Kategori direset ke tampilan bawaan.'
          : 'Category reset to built-in fallbacks.',
      );
    } finally {
      setBusy(false);
    }
  };

  const subTabs: Array<{
    id: MediaAssetCategory;
    label: string;
    count: number;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'club', label: lang === 'id' ? 'Logo Klub' : 'Club Logos', count: coverage.clubs, icon: Shield },
    { id: 'player', label: lang === 'id' ? 'Foto Pemain' : 'Player Photos', count: coverage.players, icon: User },
    { id: 'league', label: lang === 'id' ? 'Logo Liga' : 'League Logos', count: coverage.leagues, icon: Trophy },
    { id: 'nation', label: lang === 'id' ? 'Bendera Negara' : 'Country Flags', count: coverage.nations, icon: Flag },
  ];

  return (
    <div className="space-y-3">
      <input
        ref={singleInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleSingleFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={bulkInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleBulkFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Category sub-tabs */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {subTabs.map(({ id, label, count, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubTab(id);
                setPage(0);
              }}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[#10B981] bg-[#0E172A] text-white'
                  : 'border-slate-800 bg-[#0A1222] text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#10B981]' : ''}`} />
                <span className="truncate">{label}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#38BDF8]">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Filter + Bulk actions bar */}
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
            placeholder={lang === 'id' ? 'Cari nama atau ID...' : 'Search name or ID...'}
            className="w-full rounded border border-slate-700 bg-[#070D1A] py-1.5 pr-3 pl-8 text-xs text-white focus:border-[#10B981] focus:outline-none"
          />
        </div>
        <select
          value={filterMode}
          onChange={(e) => {
            setFilterMode(e.target.value as 'ALL' | 'CUSTOM' | 'DEFAULT');
            setPage(0);
          }}
          className="rounded border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-white"
        >
          <option value="ALL">{lang === 'id' ? 'Semua' : 'All'}</option>
          <option value="CUSTOM">{lang === 'id' ? 'Sudah Kustom/API' : 'Has Custom/API'}</option>
          <option value="DEFAULT">{lang === 'id' ? 'Bawaan Vektor' : 'Built-in Fallback'}</option>
        </select>
        <button
          type="button"
          disabled={busy || items.length === 0}
          onClick={() => bulkInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#04120D] hover:bg-[#34D399] disabled:opacity-45"
        >
          <Upload className="h-3.5 w-3.5" />
          {lang === 'id' ? 'Unggah Massal' : 'Bulk Upload'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleClearCategory()}
          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-slate-300 hover:border-[#DC2626] hover:text-[#FCA5A5]"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {lang === 'id' ? 'Reset' : 'Reset'}
        </button>
      </div>

      <p className="text-[11px] text-slate-400">
        {lang === 'id'
          ? 'Tips unggah massal: beri nama file sesuai ID atau nama item (misal arsenal.png, eng_ars.webp, ENG_1.png, IDN.png). Semua gambar otomatis dikompresi ringan & disimpan di IndexedDB.'
          : 'Bulk upload tip: name files after the item ID or name (e.g. arsenal.png, eng_ars.webp, ENG_1.png, IDN.png). Images are auto-compressed and stored in IndexedDB.'}
      </p>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-2 text-xs text-[#6EE7B7]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Items table / empty state */}
      {subTab === 'player' && !career ? (
        <div className="rounded-lg border border-slate-800 bg-[#0E172A] p-6 text-center text-xs text-slate-400">
          {lang === 'id'
            ? 'Muat atau mulai karier untuk mengelola foto pemain satu per satu. Anda tetap dapat mengimpor tautan photoUrl lewat tab Impor / Ekspor atau Sinkronisasi API Resmi.'
            : 'Load or start a career to manage individual player photos. You can still import photoUrl links via Import/Export or Official API Sync.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#070D1A]">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[#0E172A] text-[11px] text-slate-400">
              <tr>
                <th className="px-3 py-2">{lang === 'id' ? 'Pratinjau' : 'Preview'}</th>
                <th className="px-3 py-2">{lang === 'id' ? 'Item & ID' : 'Item & ID'}</th>
                <th className="px-3 py-2">{lang === 'id' ? 'Tautan URL (opsional)' : 'Image URL (optional)'}</th>
                <th className="px-3 py-2 text-right">{lang === 'id' ? 'Aksi' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pageItems.map((item) => {
                const customUrl = resolveMediaUrl(subTab, item.id, item.secondaryName);
                return (
                  <tr key={item.id} className="h-12 hover:bg-slate-800/30">
                    <td className="px-3 py-1.5">
                      {subTab === 'club' && (
                        <ClubBadge
                          clubId={item.id}
                          clubName={item.title}
                          shortName={item.subtitle.split('·')[1]?.trim() || item.title}
                          primaryColor={item.primaryColor ?? '#1E293B'}
                          secondaryColor={item.secondaryColor ?? '#10B981'}
                          size={30}
                        />
                      )}
                      {subTab === 'league' && (
                        <LeagueLogo
                          leagueId={item.id}
                          shortName={item.secondaryName}
                          division={item.division}
                          size={30}
                        />
                      )}
                      {subTab === 'nation' && (
                        <NationFlag
                          nationId={item.nationId}
                          nationality={item.secondaryName}
                          size={18}
                        />
                      )}
                      {subTab === 'player' && (
                        <PlayerAvatar
                          playerId={item.id}
                          playerName={item.title}
                          primaryColor={item.primaryColor}
                          secondaryColor={item.secondaryColor}
                          size={32}
                        />
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="font-semibold text-white">{item.title}</div>
                      <div className="font-mono text-[10.5px] text-slate-400">
                        {item.id} · {item.subtitle}
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          value={urlDrafts[item.id] ?? ''}
                          onChange={(e) =>
                            setUrlDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="https://..."
                          className="w-full min-w-[140px] rounded border border-slate-700 bg-[#0E172A] px-2 py-1 text-[11px] text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveUrl(item)}
                          className="shrink-0 rounded border border-slate-700 bg-[#0E172A] px-2 py-1 text-[11px] font-semibold text-[#38BDF8] hover:border-[#38BDF8]"
                        >
                          OK
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            pendingTargetRef.current = item;
                            singleInputRef.current?.click();
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0E172A] px-2 py-1 text-[11px] font-semibold text-white hover:border-[#10B981]"
                        >
                          <ImagePlus className="h-3 w-3 text-[#10B981]" />
                          {lang === 'id' ? 'Unggah' : 'Upload'}
                        </button>
                        {customUrl && (
                          <button
                            type="button"
                            aria-label="Remove custom image"
                            onClick={() => void removeMediaItem(subTab, item.id)}
                            className="rounded border border-slate-700 bg-[#0E172A] p-1 text-slate-400 hover:border-[#DC2626] hover:text-[#FCA5A5]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400">
                    {lang === 'id' ? 'Tidak ada item yang cocok dengan filter.' : 'No matching items.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-mono tabular-nums">
            {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} /{' '}
            {filtered.length}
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
