import { CareerState, LeagueTier, MatchEvent, MatchRecord, NationId, PlayerPersonality, WorldLeagueId } from '../types/game';
import { getLeagueMeta } from '../data/globalLeagues';
import { derivePlayerPersonality, normalizeCareerState } from '../engine/staffEngine';

const DB_NAME = 'garuda_touchline_db_v1';
const DB_VERSION = 2;
const STORE_CAREERS = 'careers';
const STORE_META = 'career_meta';
const STORAGE_KEY_LIST = 'garuda_touchline_careers_v2';
const LEGACY_PREFIX = 'garuda_career_';

const MAX_NEWS_ITEMS = 80;
const MAX_SOCIAL_POSTS = 50;
const MAX_INBOX_ITEMS = 100;
const MAX_TRANSFER_FEED_ITEMS = 80;
const HISTORY_RETENTION_DAYS = 60;

const KEY_MATCH_EVENT_TYPES = new Set<MatchEvent['type']>([
  'Goal',
  'Penalty',
  'YellowCard',
  'RedCard',
  'Sub',
  'Injury',
  'VAR',
]);

export interface CareerSlotMeta {
  id: string;
  managerName: string;
  managerReputation?: number;
  managerTrophies?: number;
  managerWins?: number;
  managerMatches?: number;
  clubId?: string;
  clubName: string;
  shortName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  tier: LeagueTier;
  worldLeagueId?: WorldLeagueId;
  leagueName?: string;
  nationCode?: NationId;
  season: number;
  week: number;
  currentDate?: string;
  balance?: number;
  transferBudget?: number;
  savedAt: string;
  sizeKb?: number;
}

export interface LocalSaveResult {
  ok: boolean;
  backend: 'indexeddb' | 'localstorage' | 'none';
  sizeKb: number;
  savedAt: string;
  slots?: CareerSlotMeta[];
  error?: string;
}

function subtractDaysISO(isoDate: string | undefined, days: number): string {
  if (!isoDate || isoDate.length < 10) return '1970-01-01';
  const ts = Date.parse(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(ts)) return '1970-01-01';
  const d = new Date(ts - days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function compactHistoricalMatchRecord(rec: MatchRecord): MatchRecord {
  if (rec.archivedSummary) return rec;
  const keyEvents = Array.isArray(rec.events)
    ? rec.events.filter((ev) => KEY_MATCH_EVENT_TYPES.has(ev.type))
    : [];
  const summaryScorers =
    rec.summaryScorers ??
    keyEvents
      .filter((ev) => (ev.type === 'Goal' || ev.type === 'Penalty') && ev.clubId)
      .map((ev) => ({
        minute: ev.minute,
        clubId: ev.clubId!,
        playerName: ev.textEn || ev.textId || 'Goal',
      }));
  const summaryCards =
    rec.summaryCards ??
    keyEvents
      .filter((ev) => (ev.type === 'YellowCard' || ev.type === 'RedCard') && ev.clubId)
      .map((ev) => ({
        minute: ev.minute,
        clubId: ev.clubId!,
        playerName: ev.textEn || ev.textId || 'Card',
        type: ev.type as 'YellowCard' | 'RedCard',
      }));

  return {
    ...rec,
    events: keyEvents,
    shots: [],
    zoneGrid: [],
    homePassLinks: [],
    awayPassLinks: [],
    playerRatings: Array.isArray(rec.playerRatings)
      ? rec.playerRatings.map((pr) => ({
          ...pr,
          heatGrid: undefined,
          activityTelemetry: undefined,
        }))
      : [],
    momentumBins: undefined,
    archivedSummary: true,
    summaryScorers,
    summaryCards,
  };
}

/**
 * Trims bloated historical news, social posts, inbox messages, transfer feed,
 * and old detailed match telemetry (> 60 days) before persisting so structured-clone
 * reads & writes remain fast across multi-season careers.
 */
export function trimHistoricalCareerData(career: CareerState): CareerState {
  const cutoffISO = subtractDaysISO(career.currentDate, HISTORY_RETENTION_DAYS);
  let nextNews = career.newsFeed;
  let nextSocial = career.socialMedia;
  let nextMatches = career.matchRecords;
  let nextInbox = career.inbox;
  let nextTransferFeed = career.transferFeed;
  let changed = false;

  // 1. News Feed: trim articles older than 60 days & cap at maxNewsItems = 80
  if (Array.isArray(career.newsFeed) && career.newsFeed.length > 0) {
    const recentNews = career.newsFeed.filter((n) => !n.date || n.date >= cutoffISO);
    const trimmedNews = (
      recentNews.length >= 15 ? recentNews : career.newsFeed.slice(0, 15)
    ).slice(0, MAX_NEWS_ITEMS);
    if (trimmedNews.length !== career.newsFeed.length) {
      nextNews = trimmedNews;
      changed = true;
    }
  }

  // 2. Social Media Posts: trim posts older than 60 days & cap at maxSocialPosts = 50
  if (career.socialMedia && Array.isArray(career.socialMedia.posts) && career.socialMedia.posts.length > 0) {
    const recentPosts = career.socialMedia.posts.filter((p) => !p.date || p.date >= cutoffISO);
    const trimmedPosts = (
      recentPosts.length >= 12 ? recentPosts : career.socialMedia.posts.slice(0, 12)
    ).slice(0, MAX_SOCIAL_POSTS);
    if (trimmedPosts.length !== career.socialMedia.posts.length) {
      nextSocial = {
        ...career.socialMedia,
        posts: trimmedPosts,
      };
      changed = true;
    }
  }

  // 3. Match Records: compact heavy per-frame telemetry older than 60 days into lightweight summaries
  if (Array.isArray(career.matchRecords) && career.matchRecords.length > 0) {
    let anyMatchCompacted = false;
    for (let i = 0; i < career.matchRecords.length; i++) {
      const rec = career.matchRecords[i];
      if (!rec.archivedSummary && rec.date && rec.date < cutoffISO) {
        anyMatchCompacted = true;
        break;
      }
    }
    if (anyMatchCompacted) {
      nextMatches = career.matchRecords.map((rec) =>
        !rec.archivedSummary && rec.date && rec.date < cutoffISO
          ? compactHistoricalMatchRecord(rec)
          : rec,
      );
      changed = true;
    }
  }

  // 4. Inbox: keep all unread messages + recent messages within 60 days, capped at 100
  if (Array.isArray(career.inbox) && career.inbox.length > MAX_INBOX_ITEMS) {
    const filteredInbox = career.inbox.filter((m) => !m.read || !m.date || m.date >= cutoffISO);
    const trimmedInbox = (
      filteredInbox.length >= 25 ? filteredInbox : career.inbox.slice(0, 25)
    ).slice(0, MAX_INBOX_ITEMS);
    if (trimmedInbox.length !== career.inbox.length) {
      nextInbox = trimmedInbox;
      changed = true;
    }
  }

  // 5. Transfer Feed: trim entries older than 60 days & cap at 80
  if (Array.isArray(career.transferFeed) && career.transferFeed.length > MAX_TRANSFER_FEED_ITEMS) {
    const recentTransfers = career.transferFeed.filter((t) => !t.date || t.date >= cutoffISO);
    const trimmedTransfers = (
      recentTransfers.length >= 20 ? recentTransfers : career.transferFeed.slice(0, 20)
    ).slice(0, MAX_TRANSFER_FEED_ITEMS);
    if (trimmedTransfers.length !== career.transferFeed.length) {
      nextTransferFeed = trimmedTransfers;
      changed = true;
    }
  }

  if (!changed) return career;
  return {
    ...career,
    newsFeed: nextNews,
    socialMedia: nextSocial,
    matchRecords: nextMatches,
    inbox: nextInbox,
    transferFeed: nextTransferFeed,
  };
}

/**
 * O(1) payload size estimate avoiding synchronous 10-15MB JSON.stringify on main thread.
 */
function estimateCareerSizeKb(career: CareerState): number {
  const playerCount = Object.keys(career.players || {}).length;
  const clubCount = Object.keys(career.clubs || {}).length;
  const fixtureCount = career.fixtures?.length ?? 0;
  const inboxCount = career.inbox?.length ?? 0;
  const approxBytes = playerCount * 1150 + clubCount * 2400 + fixtureCount * 250 + inboxCount * 350 + 48000;
  return Math.max(1, Math.round(approxBytes / 1024));
}

interface StoredCareerRow {
  id: string;
  meta: CareerSlotMeta;
  payload: CareerState | string;
  savedAt: string;
  sizeKb: number;
}

function buildMetaFromCareer(career: CareerState, savedAt: string, sizeKb?: number): CareerSlotMeta {
  const club = career.clubs[career.userClubId];
  const worldLeagueId = club?.worldLeagueId ?? career.userLeagueId;
  const leagueName = worldLeagueId ? getLeagueMeta(worldLeagueId).name : undefined;
  return {
    id: career.id,
    managerName: career.managerName,
    managerReputation: career.managerCareer?.reputation,
    managerTrophies: career.managerCareer?.trophies?.length ?? 0,
    managerWins: career.managerCareer?.totalWins ?? 0,
    managerMatches: career.managerCareer?.totalMatches ?? 0,
    clubId: club?.id ?? career.userClubId,
    clubName: club?.name ?? career.userClubId,
    shortName: club?.shortName,
    primaryColor: club?.primaryColor,
    secondaryColor: club?.secondaryColor,
    tier: club?.tier ?? 'LIGA_1',
    worldLeagueId,
    leagueName,
    nationCode: club?.nationId ?? career.userNationId,
    season: career.season,
    week: career.currentWeek,
    currentDate: career.currentDate,
    balance: club?.finances.balance,
    transferBudget: club?.finances.transferBudget,
    savedAt,
    sizeKb,
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openSaveDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CAREERS)) {
        db.createObjectStore(STORE_CAREERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
}

function writeMetaListCache(list: CareerSlotMeta[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_LIST, JSON.stringify(list.slice(0, 16)));
  } catch {
    // Ignore cache write errors; IndexedDB remains source of truth
  }
}

export function listCachedCareerSlots(): CareerSlotMeta[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LIST);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CareerSlotMeta[]) : [];
  } catch {
    return [];
  }
}

export async function saveCareerToIndexedDB(career: CareerState): Promise<LocalSaveResult> {
  const savedAt = new Date().toISOString();
  const trimmed = trimHistoricalCareerData(career);
  const toPersist: CareerState = { ...trimmed, savedAt };
  const sizeKb = estimateCareerSizeKb(toPersist);
  const meta = buildMetaFromCareer(toPersist, savedAt, sizeKb);

  try {
    const db = await openSaveDb();
    await new Promise<void>((resolve, reject) => {
      const stores = db.objectStoreNames.contains(STORE_META)
        ? [STORE_CAREERS, STORE_META]
        : [STORE_CAREERS];
      const tx = db.transaction(stores, 'readwrite');
      const row: StoredCareerRow = {
        id: toPersist.id,
        meta,
        payload: toPersist,
        savedAt,
        sizeKb,
      };
      // Store directly as a native structured object (zero JSON.stringify on main thread)
      tx.objectStore(STORE_CAREERS).put(row);
      if (db.objectStoreNames.contains(STORE_META)) {
        tx.objectStore(STORE_META).put(meta);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });

    // O(1) existence check via count() — avoids deserializing the full payload back into JS memory
    const verified = await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_CAREERS, 'readonly');
      const req = tx.objectStore(STORE_CAREERS).count(toPersist.id);
      req.onsuccess = () => resolve((req.result ?? 0) > 0);
      req.onerror = () => resolve(false);
    });
    if (!verified) {
      throw new Error('Write verification check returned empty record');
    }

    // Remove legacy localStorage heavy blob if it existed so quota stays clean
    try {
      localStorage.removeItem(`${LEGACY_PREFIX}${toPersist.id}`);
    } catch {
      // ignore
    }

    const updatedList = [meta, ...listCachedCareerSlots().filter((c) => c.id !== toPersist.id)].sort((a, b) =>
      b.savedAt.localeCompare(a.savedAt),
    );
    writeMetaListCache(updatedList);

    return { ok: true, backend: 'indexeddb', sizeKb, savedAt, slots: updatedList };
  } catch (idbErr) {
    // Fallback to localStorage only if IndexedDB itself is blocked/unavailable
    try {
      const serialized = JSON.stringify(toPersist);
      localStorage.setItem(`${LEGACY_PREFIX}${toPersist.id}`, serialized);
      const actualSizeKb = Math.max(1, Math.round(serialized.length / 1024));
      const lsMeta = { ...meta, sizeKb: actualSizeKb };
      const updatedList = [lsMeta, ...listCachedCareerSlots().filter((c) => c.id !== toPersist.id)].sort((a, b) =>
        b.savedAt.localeCompare(a.savedAt),
      );
      writeMetaListCache(updatedList);
      return { ok: true, backend: 'localstorage', sizeKb: actualSizeKb, savedAt, slots: updatedList };
    } catch (lsErr) {
      const msg =
        idbErr instanceof Error
          ? idbErr.message
          : lsErr instanceof Error
          ? lsErr.message
          : 'Storage quota exceeded';
      return { ok: false, backend: 'none', sizeKb, savedAt, error: msg };
    }
  }
}

/**
 * Lightweight, non-destructive hydration on IndexedDB load so legacy saves missing
 * newer engine fields (personality, naturalFitness, injuryProneness, dismissedStaffAdviceIds,
 * medical/sports-science defaults, team cohesion) never throw undefined errors.
 */
function hydrateLegacyCareerFields(career: CareerState): CareerState {
  if (!career || !career.clubs || !career.userClubId) return career;
  career.dismissedStaffAdviceIds = career.dismissedStaffAdviceIds ?? [];
  career.shortlistIds = career.shortlistIds ?? [];
  const userClub = career.clubs[career.userClubId];
  if (userClub) {
    if (userClub.tactics) {
      userClub.tactics.familiarity = userClub.tactics.familiarity ?? 70;
      userClub.tactics.benchIds = userClub.tactics.benchIds ?? [];
    }
    if (userClub.finances) {
      userClub.finances.medicalFacilityLevel =
        userClub.finances.medicalFacilityLevel ??
        Math.max(4, Math.min(18, (userClub.finances.trainingFacilityLevel ?? 10) - 1));
    }
  }
  if (career.players) {
    for (const p of Object.values(career.players)) {
      if (!p) continue;
      p.injuryDays = p.injuryDays ?? 0;
      p.suspendedMatches = p.suspendedMatches ?? 0;
      p.fitness = p.fitness ?? 85;
      p.sharpness = p.sharpness ?? 75;
      p.morale = p.morale ?? 72;
      p.managerTrust = p.managerTrust ?? 70;
      p.naturalFitness =
        p.naturalFitness ??
        Math.max(6, Math.min(20, Math.round(((p.attributes?.stamina ?? 11) + (p.attributes?.determination ?? 11)) / 2)));
      p.personality = (p.personality as PlayerPersonality | undefined) ?? derivePlayerPersonality(p);
    }
  }
  return career;
}

/**
 * Fast structured-clone read from IndexedDB without redundant full-world re-normalization.
 * Legacy JSON-string rows or legacy localStorage blobs are migrated transparently.
 */
export async function loadCareerFromIndexedDB(careerId: string): Promise<CareerState | null> {
  // 1. Primary: IndexedDB native structured object read (zero JSON.parse)
  try {
    const db = await openSaveDb();
    const row = await new Promise<StoredCareerRow | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_CAREERS, 'readonly');
      const req = tx.objectStore(STORE_CAREERS).get(careerId);
      req.onsuccess = () => resolve(req.result as StoredCareerRow | undefined);
      req.onerror = () => reject(req.error ?? new Error('Read failed'));
    });
    if (row?.payload) {
      if (typeof row.payload === 'string') {
        // Legacy stringified payload: parse once and upgrade to native structured object in background
        const parsed = hydrateLegacyCareerFields(JSON.parse(row.payload) as CareerState);
        if (parsed?.clubs && parsed.userClubId) {
          void saveCareerToIndexedDB(parsed);
          return parsed;
        }
      } else if (row.payload.clubs && row.payload.userClubId) {
        return hydrateLegacyCareerFields(row.payload);
      }
    }
  } catch {
    // Fall through to legacy localStorage
  }

  // 2. Fallback & Auto-Migration: legacy localStorage blob
  try {
    const raw = localStorage.getItem(`${LEGACY_PREFIX}${careerId}`);
    if (!raw) return null;
    const parsed = hydrateLegacyCareerFields(normalizeCareerState(JSON.parse(raw) as CareerState));
    // Migrate asynchronously into IndexedDB as native structured object so next load is instant
    void saveCareerToIndexedDB(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export async function deleteCareerFromIndexedDB(careerId: string): Promise<void> {
  try {
    const db = await openSaveDb();
    await new Promise<void>((resolve, reject) => {
      const stores = db.objectStoreNames.contains(STORE_META)
        ? [STORE_CAREERS, STORE_META]
        : [STORE_CAREERS];
      const tx = db.transaction(stores, 'readwrite');
      tx.objectStore(STORE_CAREERS).delete(careerId);
      if (db.objectStoreNames.contains(STORE_META)) {
        tx.objectStore(STORE_META).delete(careerId);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(`${LEGACY_PREFIX}${careerId}`);
    const nextList = listCachedCareerSlots().filter((c) => c.id !== careerId);
    writeMetaListCache(nextList);
  } catch {
    // ignore
  }
}

export async function listSavedCareersAsync(): Promise<CareerSlotMeta[]> {
  const byId = new Map<string, CareerSlotMeta>();

  // 1. Pull lightweight metadata records from IndexedDB without deserializing multi-MB career payloads
  try {
    const db = await openSaveDb();
    let loadedFromMetaStore = false;

    if (db.objectStoreNames.contains(STORE_META)) {
      const metaRows = await new Promise<CareerSlotMeta[]>((resolve, reject) => {
        const tx = db.transaction(STORE_META, 'readonly');
        const req = tx.objectStore(STORE_META).getAll();
        req.onsuccess = () => resolve((req.result as CareerSlotMeta[]) ?? []);
        req.onerror = () => reject(req.error);
      });

      if (metaRows.length > 0) {
        for (const meta of metaRows) {
          if (meta?.id) byId.set(meta.id, meta);
        }
        loadedFromMetaStore = true;
      }
    }

    // One-time non-destructive backfill when upgrading from DB v1 -> v2
    if (!loadedFromMetaStore) {
      const careerCount = await new Promise<number>((resolve) => {
        const tx = db.transaction(STORE_CAREERS, 'readonly');
        const req = tx.objectStore(STORE_CAREERS).count();
        req.onsuccess = () => resolve(req.result ?? 0);
        req.onerror = () => resolve(0);
      });

      if (careerCount > 0) {
        const backfilledMetas: CareerSlotMeta[] = [];
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_CAREERS, 'readonly');
          const req = tx.objectStore(STORE_CAREERS).openCursor();
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) {
              resolve();
              return;
            }
            const row = cursor.value as StoredCareerRow | undefined;
            if (row?.meta?.id) {
              const enriched: CareerSlotMeta = {
                ...row.meta,
                sizeKb: row.sizeKb ?? row.meta.sizeKb,
              };
              byId.set(enriched.id, enriched);
              backfilledMetas.push(enriched);
            }
            cursor.continue();
          };
          req.onerror = () => reject(req.error);
        });

        if (backfilledMetas.length > 0 && db.objectStoreNames.contains(STORE_META)) {
          await new Promise<void>((resolve) => {
            const tx = db.transaction(STORE_META, 'readwrite');
            const metaStore = tx.objectStore(STORE_META);
            for (const m of backfilledMetas) {
              metaStore.put(m);
            }
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          });
        }
      }
    }
  } catch {
    // ignore if IDB unavailable
  }

  // 2. Auto-migrate any legacy localStorage career blobs not yet in IndexedDB
  try {
    const legacyKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LEGACY_PREFIX)) legacyKeys.push(k);
    }
    for (const key of legacyKeys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = normalizeCareerState(JSON.parse(raw) as CareerState);
        if (!byId.has(parsed.id)) {
          const res = await saveCareerToIndexedDB(parsed);
          const meta = buildMetaFromCareer(parsed, parsed.savedAt || res.savedAt, res.sizeKb);
          byId.set(parsed.id, meta);
        } else {
          // Already safely stored in IndexedDB; clean up legacy duplicate
          localStorage.removeItem(key);
        }
      } catch {
        // Skip corrupted legacy entry
      }
    }
  } catch {
    // ignore
  }

  const sorted = Array.from(byId.values()).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  writeMetaListCache(sorted);
  return sorted;
}
