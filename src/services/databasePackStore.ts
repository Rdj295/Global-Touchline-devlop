import type {
  DatabasePack,
  DatabasePackMeta,
  MediaAssetCategory,
  MediaAssetRecord,
  MediaCoverageSummary,
} from '../types/database';
import {
  BUILT_IN_REAL_PACK_ID,
  loadBuiltInRealPlayersPack,
} from '../data/builtInRealPackMeta';

const DB_NAME = 'gt_real_db_v1';
const DB_VERSION = 1;
const STORE_PACKS = 'packs';
const STORE_MEDIA = 'mediaAssets';
const STORE_SETTINGS = 'settings';
const ACTIVE_PACK_KEY = 'activeNewCareerPackId';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB raw upload cap

let dbPromise: Promise<IDBDatabase> | null = null;

function openRealDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PACKS)) {
        db.createObjectStore(STORE_PACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        const mediaStore = db.createObjectStore(STORE_MEDIA, { keyPath: 'key' });
        mediaStore.createIndex('category', 'category', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open real player database store.'));
    };
  });
  return dbPromise;
}

export function normalizeMediaTarget(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function makeMediaKey(category: MediaAssetCategory, targetId: string): string {
  return `${category}:${normalizeMediaTarget(targetId)}`;
}

/** Strict URL validation for untrusted external URLs (CSV/JSON/API). */
export function sanitizeExternalImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/** Allows either safe http/https URLs or our own compressed data:image/* uploads. */
export function isSafeMediaSource(src: string): boolean {
  if (!src) return false;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src)) {
    return true;
  }
  return Boolean(sanitizeExternalImageUrl(src));
}

export function computePackMeta(pack: DatabasePack): DatabasePackMeta {
  const leagueSet = new Set<string>();
  const clubSet = new Set<string>();
  let photoCount = 0;
  for (const p of pack.players) {
    if (p.leagueId) leagueSet.add(p.leagueId);
    clubSet.add(p.clubId || p.clubName);
    if (p.photoUrl) photoCount += 1;
  }
  let clubLogoCount = 0;
  for (const c of pack.clubs) {
    clubSet.add(c.id || c.name);
    if (c.leagueId) leagueSet.add(c.leagueId);
    if (c.logoUrl) clubLogoCount += 1;
  }
  return {
    id: pack.id,
    name: pack.name,
    description: pack.description,
    version: pack.version,
    updatedAt: pack.updatedAt,
    transferWindowLabel: pack.transferWindowLabel,
    isBuiltIn: pack.isBuiltIn,
    sources: pack.sources,
    playerCount: pack.players.length,
    clubCount: clubSet.size,
    leagueCount: leagueSet.size,
    photoCount,
    clubLogoCount,
  };
}

export async function listDatabasePackMetas(): Promise<DatabasePackMeta[]> {
  try {
    const db = await openRealDb();
    return await new Promise<DatabasePackMeta[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PACKS, 'readonly');
      const req = tx.objectStore(STORE_PACKS).getAll();
      req.onsuccess = () => {
        const packs = (req.result as DatabasePack[]) ?? [];
        const metas = packs
          .map(computePackMeta)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(metas);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function loadDatabasePack(packId: string): Promise<DatabasePack | null> {
  if (packId === BUILT_IN_REAL_PACK_ID) {
    return await loadBuiltInRealPlayersPack();
  }
  try {
    const db = await openRealDb();
    return await new Promise<DatabasePack | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PACKS, 'readonly');
      const req = tx.objectStore(STORE_PACKS).get(packId);
      req.onsuccess = () => resolve((req.result as DatabasePack | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveDatabasePack(pack: DatabasePack): Promise<DatabasePackMeta> {
  const updated: DatabasePack = {
    ...pack,
    isBuiltIn: false,
    updatedAt: new Date().toISOString(),
  };
  const meta = computePackMeta(updated);
  const fullToStore: DatabasePack = {
    ...updated,
    ...meta,
  };
  const db = await openRealDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PACKS, 'readwrite');
    tx.objectStore(STORE_PACKS).put(fullToStore);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return meta;
}

export async function deleteDatabasePack(packId: string): Promise<void> {
  if (packId === BUILT_IN_REAL_PACK_ID) return;
  const db = await openRealDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PACKS, 'readwrite');
    tx.objectStore(STORE_PACKS).delete(packId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const active = await getActiveNewCareerPackId();
  if (active === packId) {
    await setActiveNewCareerPackId(BUILT_IN_REAL_PACK_ID);
  }
}

export async function getActiveNewCareerPackId(): Promise<string | null> {
  try {
    const db = await openRealDb();
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const req = tx.objectStore(STORE_SETTINGS).get(ACTIVE_PACK_KEY);
      req.onsuccess = () => {
        const rec = req.result as { key: string; value: string | null } | undefined;
        resolve(rec?.value ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function setActiveNewCareerPackId(packId: string | null): Promise<void> {
  const db = await openRealDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put({ key: ACTIVE_PACK_KEY, value: packId });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllMediaAssets(): Promise<MediaAssetRecord[]> {
  try {
    const db = await openRealDb();
    return await new Promise<MediaAssetRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).getAll();
      req.onsuccess = () => {
        const rows = (req.result as MediaAssetRecord[]) ?? [];
        resolve(rows.filter((r) => isSafeMediaSource(r.dataUrlOrUrl)));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function upsertMediaAsset(
  record: Omit<MediaAssetRecord, 'key' | 'updatedAt'>,
): Promise<MediaAssetRecord> {
  if (!isSafeMediaSource(record.dataUrlOrUrl)) {
    throw new Error('Unsafe or unsupported image URL/data.');
  }
  const full: MediaAssetRecord = {
    ...record,
    key: makeMediaKey(record.category, record.targetId),
    updatedAt: new Date().toISOString(),
  };
  const db = await openRealDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).put(full);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return full;
}

export async function bulkUpsertMediaAssets(
  records: Array<Omit<MediaAssetRecord, 'key' | 'updatedAt'>>,
): Promise<number> {
  const now = new Date().toISOString();
  const valid: MediaAssetRecord[] = [];
  for (const r of records) {
    if (!isSafeMediaSource(r.dataUrlOrUrl)) continue;
    valid.push({
      ...r,
      key: makeMediaKey(r.category, r.targetId),
      updatedAt: now,
    });
  }
  if (valid.length === 0) return 0;
  const db = await openRealDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    const store = tx.objectStore(STORE_MEDIA);
    for (const item of valid) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return valid.length;
}

export async function deleteMediaAsset(
  category: MediaAssetCategory,
  targetId: string,
): Promise<void> {
  const key = makeMediaKey(category, targetId);
  const db = await openRealDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearMediaCategory(category: MediaAssetCategory): Promise<void> {
  const db = await openRealDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    const store = tx.objectStore(STORE_MEDIA);
    const index = store.index('category');
    const req = index.getAllKeys(category);
    req.onsuccess = () => {
      for (const key of req.result) {
        store.delete(key);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function summarizeMediaCoverage(records: MediaAssetRecord[]): MediaCoverageSummary {
  const summary: MediaCoverageSummary = { players: 0, clubs: 0, leagues: 0, nations: 0 };
  for (const r of records) {
    if (r.category === 'player') summary.players += 1;
    else if (r.category === 'club') summary.clubs += 1;
    else if (r.category === 'league') summary.leagues += 1;
    else if (r.category === 'nation') summary.nations += 1;
  }
  return summary;
}

/**
 * Validates and compresses a locally uploaded PNG/JPG/WebP image in the browser
 * so IndexedDB stays fast and compact even with hundreds of portraits/logos.
 */
export async function compressImageFileToDataUrl(
  file: File,
  category: MediaAssetCategory,
): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
    throw new Error('Hanya file gambar PNG, JPG, atau WebP yang didukung.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran gambar melebihi batas 5 MB.');
  }

  const maxW = category === 'nation' ? 128 : 256;
  const maxH = category === 'nation' ? 96 : 256;
  const preserveAlpha =
    category === 'club' || category === 'league' || file.type === 'image/png' || file.type === 'image/webp';

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      el.src = objectUrl;
    });

    const ratio = Math.min(maxW / Math.max(1, img.width), maxH / Math.max(1, img.height), 1);
    const outW = Math.max(16, Math.round(img.width * ratio));
    const outH = Math.max(16, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');

    ctx.clearRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);

    // Prefer WebP for compact storage with alpha support; fallback to PNG/JPEG
    let dataUrl = canvas.toDataURL('image/webp', 0.84);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL(preserveAlpha ? 'image/png' : 'image/jpeg', 0.84);
    }
    if (!isSafeMediaSource(dataUrl)) {
      throw new Error('Gagal mengonversi gambar ke format aman.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
