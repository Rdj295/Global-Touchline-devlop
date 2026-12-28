import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DatabasePackMeta,
  MediaAssetCategory,
  MediaAssetRecord,
  MediaCoverageSummary,
} from '../types/database';
import {
  BUILT_IN_REAL_PACK_ID,
  BUILT_IN_REAL_PACK_META,
} from '../data/builtInRealPackMeta';
import {
  deleteMediaAsset as storeDeleteMediaAsset,
  getActiveNewCareerPackId,
  listDatabasePackMetas,
  loadAllMediaAssets,
  makeMediaKey,
  normalizeMediaTarget,
  setActiveNewCareerPackId as storeSetActivePackId,
  summarizeMediaCoverage,
  upsertMediaAsset,
} from '../services/databasePackStore';

interface MediaContextValue {
  ready: boolean;
  mediaVersion: number;
  coverage: MediaCoverageSummary;
  packMetas: DatabasePackMeta[];
  activePackId: string | null;
  activePackMeta: DatabasePackMeta | null;
  resolveMediaUrl: (
    category: MediaAssetCategory,
    primaryId?: string | null,
    secondaryName?: string | null,
    directUrl?: string | null,
  ) => string | null;
  markUrlFailed: (url: string) => void;
  setMediaItem: (
    category: MediaAssetCategory,
    targetId: string,
    dataUrlOrUrl: string,
    source: MediaAssetRecord['source'],
    label?: string,
  ) => Promise<void>;
  removeMediaItem: (category: MediaAssetCategory, targetId: string) => Promise<void>;
  refreshAll: () => Promise<void>;
  selectActivePack: (packId: string | null) => Promise<void>;
  getAllRecordsForCategory: (category: MediaAssetCategory) => MediaAssetRecord[];
}

const MediaContext = createContext<MediaContextValue | null>(null);

export const MediaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [mediaMap, setMediaMap] = useState<Map<string, MediaAssetRecord>>(() => new Map());
  const [packMetas, setPackMetas] = useState<DatabasePackMeta[]>([]);
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [mediaVersion, setMediaVersion] = useState(0);
  const failedUrlsRef = useRef<Set<string>>(new Set());

  const refreshAll = useCallback(async () => {
    const [records, metas, activeId] = await Promise.all([
      loadAllMediaAssets(),
      listDatabasePackMetas(),
      getActiveNewCareerPackId(),
    ]);
    const map = new Map<string, MediaAssetRecord>();
    for (const r of records) {
      map.set(r.key, r);
    }
    const builtInMeta: DatabasePackMeta = BUILT_IN_REAL_PACK_META;
    const mergedMetas = [builtInMeta, ...metas.filter((m) => m.id !== BUILT_IN_REAL_PACK_ID)];
    setMediaMap(map);
    setPackMetas(mergedMetas);
    setActivePackId(
      activeId && mergedMetas.some((m) => m.id === activeId) ? activeId : BUILT_IN_REAL_PACK_ID,
    );
    setMediaVersion((v) => v + 1);
    setReady(true);
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const markUrlFailed = useCallback((url: string) => {
    if (!url || failedUrlsRef.current.has(url)) return;
    failedUrlsRef.current.add(url);
    setMediaVersion((v) => v + 1);
  }, []);

  const resolveMediaUrl = useCallback(
    (
      category: MediaAssetCategory,
      primaryId?: string | null,
      secondaryName?: string | null,
      directUrl?: string | null,
    ): string | null => {
      const checkRecord = (rec?: MediaAssetRecord): string | null => {
        if (!rec) return null;
        if (failedUrlsRef.current.has(rec.dataUrlOrUrl)) return null;
        return rec.dataUrlOrUrl;
      };

      // Priority 1: Local upload by primary ID
      if (primaryId) {
        const rec = mediaMap.get(makeMediaKey(category, primaryId));
        if (rec?.source === 'LOCAL_UPLOAD') {
          const ok = checkRecord(rec);
          if (ok) return ok;
        }
      }
      // Priority 2: Local upload by normalized name
      if (secondaryName) {
        const rec = mediaMap.get(makeMediaKey(category, secondaryName));
        if (rec?.source === 'LOCAL_UPLOAD') {
          const ok = checkRecord(rec);
          if (ok) return ok;
        }
      }
      // Priority 3: Stored remote URL by primary ID
      if (primaryId) {
        const ok = checkRecord(mediaMap.get(makeMediaKey(category, primaryId)));
        if (ok) return ok;
      }
      // Priority 4: Stored remote URL by normalized name
      if (secondaryName) {
        const ok = checkRecord(mediaMap.get(makeMediaKey(category, secondaryName)));
        if (ok) return ok;
      }
      // Priority 5: Direct URL prop
      if (directUrl && !failedUrlsRef.current.has(directUrl)) {
        return directUrl;
      }
      return null;
    },
    [mediaMap],
  );

  const setMediaItem = useCallback(
    async (
      category: MediaAssetCategory,
      targetId: string,
      dataUrlOrUrl: string,
      source: MediaAssetRecord['source'],
      label?: string,
    ) => {
      const saved = await upsertMediaAsset({ category, targetId, dataUrlOrUrl, source, label });
      failedUrlsRef.current.delete(saved.dataUrlOrUrl);
      setMediaMap((prev) => {
        const next = new Map(prev);
        next.set(saved.key, saved);
        return next;
      });
      setMediaVersion((v) => v + 1);
    },
    [],
  );

  const removeMediaItem = useCallback(async (category: MediaAssetCategory, targetId: string) => {
    await storeDeleteMediaAsset(category, targetId);
    const key = makeMediaKey(category, targetId);
    setMediaMap((prev) => {
      const next = new Map(prev);
      next.delete(key);
      return next;
    });
    setMediaVersion((v) => v + 1);
  }, []);

  const selectActivePack = useCallback(async (packId: string | null) => {
    await storeSetActivePackId(packId);
    setActivePackId(packId);
  }, []);

  const getAllRecordsForCategory = useCallback(
    (category: MediaAssetCategory): MediaAssetRecord[] => {
      const list: MediaAssetRecord[] = [];
      for (const r of mediaMap.values()) {
        if (r.category === category) list.push(r);
      }
      return list.sort((a, b) => (a.label ?? a.targetId).localeCompare(b.label ?? b.targetId));
    },
    [mediaMap],
  );

  const coverage = useMemo(
    () => summarizeMediaCoverage(Array.from(mediaMap.values())),
    [mediaMap],
  );

  const activePackMeta = useMemo(
    () => (activePackId ? packMetas.find((m) => m.id === activePackId) ?? null : null),
    [activePackId, packMetas],
  );

  const value = useMemo<MediaContextValue>(
    () => ({
      ready,
      mediaVersion,
      coverage,
      packMetas,
      activePackId,
      activePackMeta,
      resolveMediaUrl,
      markUrlFailed,
      setMediaItem,
      removeMediaItem,
      refreshAll,
      selectActivePack,
      getAllRecordsForCategory,
    }),
    [
      ready,
      mediaVersion,
      coverage,
      packMetas,
      activePackId,
      activePackMeta,
      resolveMediaUrl,
      markUrlFailed,
      setMediaItem,
      removeMediaItem,
      refreshAll,
      selectActivePack,
      getAllRecordsForCategory,
    ],
  );

  return <MediaContext.Provider value={value}>{children}</MediaContext.Provider>;
};

const EMPTY_COVERAGE: MediaCoverageSummary = { players: 0, clubs: 0, leagues: 0, nations: 0 };

const NOOP_CONTEXT: MediaContextValue = {
  ready: false,
  mediaVersion: 0,
  coverage: EMPTY_COVERAGE,
  packMetas: [],
  activePackId: null,
  activePackMeta: null,
  resolveMediaUrl: (_cat, _id, _name, direct) => direct ?? null,
  markUrlFailed: () => {},
  setMediaItem: async () => {},
  removeMediaItem: async () => {},
  refreshAll: async () => {},
  selectActivePack: async () => {},
  getAllRecordsForCategory: () => [],
};

export function useMedia(): MediaContextValue {
  const ctx = useContext(MediaContext);
  return ctx ?? NOOP_CONTEXT;
}

export { normalizeMediaTarget };
