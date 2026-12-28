import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  CloudDownload,
  Database,
  FileUp,
  Images,
  Loader2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { useMedia } from '../context/MediaContext';
import {
  BUILT_IN_REAL_PACK_ID,
  getCachedBuiltInRealPlayersPack,
  loadBuiltInRealPlayersPack,
} from '../data/builtInRealPackMeta';
import {
  deleteDatabasePack,
  loadDatabasePack,
} from '../services/databasePackStore';
import type { DatabasePack } from '../types/database';
import type { CareerState, Language } from '../types/game';

const ImportExportTab = lazy(() =>
  import('./database/ImportExportTab').then((m) => ({ default: m.ImportExportTab })),
);
const OfficialApiSyncTab = lazy(() =>
  import('./database/OfficialApiSyncTab').then((m) => ({ default: m.OfficialApiSyncTab })),
);
const MediaGalleryTab = lazy(() =>
  import('./database/MediaGalleryTab').then((m) => ({ default: m.MediaGalleryTab })),
);
const ActiveCareerEditorTab = lazy(() =>
  import('./database/ActiveCareerEditorTab').then((m) => ({ default: m.ActiveCareerEditorTab })),
);
const TransferPatchTab = lazy(() =>
  import('./database/TransferPatchTab').then((m) => ({ default: m.TransferPatchTab })),
);

export type DatabaseManagerTab = 'IMPORT' | 'PATCH' | 'API' | 'MEDIA' | 'EDITOR';
type ManagerTab = DatabaseManagerTab;

interface DatabaseManagerModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  career: CareerState | null;
  initialTab?: ManagerTab;
  onCareerUpdated?: (career: CareerState, summaryMsg: string) => void;
}

export const DatabaseManagerModal: React.FC<DatabaseManagerModalProps> = ({
  open,
  onClose,
  lang,
  career,
  initialTab,
  onCareerUpdated,
}) => {
  const {
    packMetas,
    activePackId,
    coverage,
    selectActivePack,
    refreshAll,
  } = useMedia();
  const [tab, setTab] = useState<ManagerTab>(initialTab ?? (career ? 'EDITOR' : 'IMPORT'));
  const [activePack, setActivePack] = useState<DatabasePack | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialTab) setTab(initialTab);
    else if (career && tab === 'IMPORT') setTab('IMPORT');
  }, [open, initialTab, career]);

  useEffect(() => {
    if (!open) return;
    if (!activePackId) {
      setActivePack(null);
      return;
    }
    if (activePackId === BUILT_IN_REAL_PACK_ID) {
      const cached = getCachedBuiltInRealPlayersPack();
      if (cached) {
        setActivePack(cached);
        return;
      }
      let cancelled = false;
      void loadBuiltInRealPlayersPack()
        .then((pack) => {
          if (!cancelled) setActivePack(pack);
        })
        .catch(() => {
          if (!cancelled) setActivePack(null);
        });
      return () => {
        cancelled = true;
      };
    }
    let cancelled = false;
    void loadDatabasePack(activePackId).then((pack) => {
      if (!cancelled) setActivePack(pack);
    });
    return () => {
      cancelled = true;
    };
  }, [open, activePackId]);

  if (!open) return null;

  const handlePackSaved = async (pack: DatabasePack) => {
    setActivePack(pack);
    await selectActivePack(pack.id);
    await refreshAll();
  };

  const handleDeletePack = async () => {
    if (!activePackId || activePackId === BUILT_IN_REAL_PACK_ID) return;
    await deleteDatabasePack(activePackId);
    setActivePack(null);
    await refreshAll();
  };

  const activePackMeta = packMetas.find((m) => m.id === activePackId);

  const tabs: Array<{ id: ManagerTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'IMPORT', label: lang === 'id' ? 'Impor / Ekspor' : 'Import / Export', icon: FileUp },
    { id: 'PATCH', label: lang === 'id' ? 'Patch Transfer' : 'Transfer Patch', icon: ArrowRightLeft },
    { id: 'API', label: lang === 'id' ? 'API Resmi' : 'Official API', icon: CloudDownload },
    { id: 'MEDIA', label: lang === 'id' ? 'Galeri Media' : 'Media Gallery', icon: Images },
    { id: 'EDITOR', label: lang === 'id' ? 'Editor Aktif' : 'Active Editor', icon: Pencil },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-700/90 bg-[#070D1A] shadow-2xl">
        {/* Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0B1324] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#10B981]/35 bg-[#10B981]/12 text-[#10B981]">
              <Database className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-sm font-extrabold uppercase tracking-wide text-white sm:text-base">
                {lang === 'id' ? 'Manajer Database & Media' : 'Database & Media Manager'}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10.5px] tabular-nums text-slate-400">
                <span>{coverage.players} {lang === 'id' ? 'foto' : 'photos'}</span>
                <span>·</span>
                <span>{coverage.clubs} {lang === 'id' ? 'logo klub' : 'clubs'}</span>
                <span>·</span>
                <span>{coverage.leagues} {lang === 'id' ? 'logo liga' : 'leagues'}</span>
                <span>·</span>
                <span>{coverage.nations} {lang === 'id' ? 'bendera' : 'flags'}</span>
                {activePackMeta && (
                  <>
                    <span>·</span>
                    <span className="text-[#6EE7B7]">
                      v{activePackMeta.version} ·{' '}
                      {activePackMeta.transferWindowLabel ?? activePackMeta.updatedAt.slice(0, 10)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={activePackId ?? ''}
              onChange={(e) => void selectActivePack(e.target.value || null)}
              className="max-w-[230px] rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs text-white"
            >
              <option value="">
                {lang === 'id' ? 'Prosedural Bawaan' : 'Default Procedural'}
              </option>
              {packMetas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.playerCount})
                </option>
              ))}
            </select>
            {activePackId && !activePackMeta?.isBuiltIn && (
              <button
                type="button"
                aria-label="Delete selected pack"
                onClick={() => void handleDeletePack()}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#070D1A] text-slate-400 hover:border-[#DC2626] hover:text-[#FCA5A5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Database Manager"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#070D1A] text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Tab Bar */}
        <nav className="flex shrink-0 overflow-x-auto border-b border-slate-800 bg-[#091121] px-4">
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#10B981] text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#10B981]' : ''}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <Suspense
            fallback={
              <div className="flex min-h-[200px] items-center justify-center text-emerald-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            }
          >
            {tab === 'IMPORT' && (
              <ImportExportTab
                lang={lang}
                activePack={activePack}
                career={career}
                onPackSaved={handlePackSaved}
                onCareerUpdated={onCareerUpdated}
              />
            )}
            {tab === 'PATCH' && (
              <TransferPatchTab
                lang={lang}
                activePack={activePack}
                career={career}
                onPackSaved={handlePackSaved}
                onCareerUpdated={onCareerUpdated}
              />
            )}
            {tab === 'API' && (
              <OfficialApiSyncTab
                lang={lang}
                activePack={activePack}
                onPackSaved={handlePackSaved}
              />
            )}
            {tab === 'MEDIA' && <MediaGalleryTab lang={lang} career={career} />}
            {tab === 'EDITOR' && (
              <ActiveCareerEditorTab
                lang={lang}
                career={career}
                activePack={activePack}
                onCareerUpdated={(next, msg) => onCareerUpdated?.(next, msg)}
              />
            )}
          </Suspense>
        </div>
      </div>
    </div>
  );
};
