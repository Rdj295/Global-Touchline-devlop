import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { CareerState } from '../types/game';
import { normalizeCareerState } from '../engine/staffEngine';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';

export type CloudSlotId = 'slot_1' | 'slot_2' | 'slot_3';

export const CLOUD_SLOT_IDS: CloudSlotId[] = ['slot_1', 'slot_2', 'slot_3'];

export type CloudPayloadEncoding = 'gzip_b64_v1' | 'legacy_map';

export interface CloudSaveSlotMeta {
  slotId: CloudSlotId;
  ownerId: string;
  schemaVersion: number;
  managerName: string;
  clubId: string;
  clubName: string;
  season: number;
  currentWeek: number;
  currentDate: string;
  trophiesCount: number;
  managerReputation: number;
  payloadEncoding?: CloudPayloadEncoding;
  compressedBytes?: number;
  updatedAtMs: number;
  /** True once confirmed persisted in the lightweight cloudSaveMeta subcollection. */
  hasMetaDoc?: boolean;
  /** True when an auto-sync upload was skipped because the compressed payload matched the last synced version. */
  skipped?: boolean;
}

export interface SaveCareerToCloudOptions {
  /** Reuse already-loaded metadata to skip the existence read when overwriting from the modal. */
  existingMeta?: CloudSaveSlotMeta | null;
  /** Skip uploading when the compressed payload fingerprint matches the last synced snapshot. */
  skipIfUnchanged?: boolean;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const ACTIVE_CLOUD_SLOT_KEY = 'garuda_active_cloud_slot_v1';
const CLOUD_FINGERPRINTS_KEY = 'garuda_cloud_fingerprints_v1';
const LEGACY_MIGRATION_KEY = 'garuda_cloud_meta_migrated_v1';

// Session caches to avoid redundant profile reads/writes and legacy scans
const syncedProfileNames = new Map<string, string>();
const legacyCheckedUsers = new Set<string>();
const lastSyncedFingerprints = new Map<string, string>();
let fingerprintsHydrated = false;

function hydrateFingerprintCache(): void {
  if (fingerprintsHydrated) return;
  fingerprintsHydrated = true;
  try {
    const raw = localStorage.getItem(CLOUD_FINGERPRINTS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') lastSyncedFingerprints.set(k, v);
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistFingerprintCache(): void {
  try {
    const out: Record<string, string> = {};
    for (const [k, v] of lastSyncedFingerprints.entries()) {
      out[k] = v;
    }
    localStorage.setItem(CLOUD_FINGERPRINTS_KEY, JSON.stringify(out));
  } catch {
    // ignore storage errors
  }
}

function setSlotFingerprint(uid: string, slotId: CloudSlotId, fingerprint: string): void {
  hydrateFingerprintCache();
  lastSyncedFingerprints.set(`${uid}:${slotId}`, fingerprint);
  persistFingerprintCache();
}

function getSlotFingerprint(uid: string, slotId: CloudSlotId): string | null {
  hydrateFingerprintCache();
  return lastSyncedFingerprints.get(`${uid}:${slotId}`) ?? null;
}

function clearSlotFingerprint(uid: string, slotId: CloudSlotId): void {
  hydrateFingerprintCache();
  lastSyncedFingerprints.delete(`${uid}:${slotId}`);
  persistFingerprintCache();
}

function hasCheckedLegacyMigration(uid: string): boolean {
  if (legacyCheckedUsers.has(uid)) return true;
  try {
    const raw = localStorage.getItem(LEGACY_MIGRATION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    if (parsed && parsed[uid]) {
      legacyCheckedUsers.add(uid);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

function markLegacyMigrationChecked(uid: string): void {
  legacyCheckedUsers.add(uid);
  try {
    const raw = localStorage.getItem(LEGACY_MIGRATION_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    parsed[uid] = true;
    localStorage.setItem(LEGACY_MIGRATION_KEY, JSON.stringify(parsed));
  } catch {
    // ignore
  }
}

function isCloudSlotId(raw: string): raw is CloudSlotId {
  return raw === 'slot_1' || raw === 'slot_2' || raw === 'slot_3';
}

function sanitizeSafeId(raw: string, maxLen: number, fallback: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned.length > 0 && SAFE_ID_REGEX.test(cleaned) ? cleaned : fallback;
}

function clampString(raw: string, maxLen: number, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

/** Fast dual-32-bit FNV-1a fingerprint used solely to detect unchanged auto-sync payloads. */
function computePayloadFingerprint(
  slotId: CloudSlotId,
  season: number,
  currentWeek: number,
  currentDate: string,
  trophiesCount: number,
  managerReputation: number,
  clubId: string,
  envelope: CompressedCareerEnvelope,
): string {
  const str = envelope.data;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return [
    slotId,
    clubId,
    season,
    currentWeek,
    currentDate,
    trophiesCount,
    managerReputation,
    envelope.uncompressedBytes,
    str.length,
    (h1 >>> 0).toString(16),
    (h2 >>> 0).toString(16),
  ].join(':');
}

/**
 * Strip undefined values recursively (Firestore rejects undefined in native maps)
 * and keep compact bounded arrays so every Cloud Save stays safely within Firestore 1MB doc limit.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined).map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = stripUndefinedDeep(v);
    }
  }
  return out as T;
}

interface CompressedCareerEnvelope {
  __encoding: 'gzip_b64_v1';
  version: 2;
  uncompressedBytes: number;
  data: string;
}

export function getActiveCloudSlot(): CloudSlotId {
  try {
    const stored = localStorage.getItem(ACTIVE_CLOUD_SLOT_KEY);
    if (stored && isCloudSlotId(stored)) {
      return stored;
    }
  } catch {
    // ignore
  }
  return 'slot_1';
}

export function setActiveCloudSlot(slotId: CloudSlotId): void {
  if (!isCloudSlotId(slotId)) return;
  try {
    localStorage.setItem(ACTIVE_CLOUD_SLOT_KEY, slotId);
  } catch {
    // ignore
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function gzipBase64Object(obj: Record<string, unknown>): Promise<{ b64: string; uncompressedBytes: number } | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const json = JSON.stringify(obj);
    const encoded = new TextEncoder().encode(json);
    const stream = new Blob([encoded]).stream().pipeThrough(new CompressionStream('gzip'));
    const compressedBuf = await new Response(stream).arrayBuffer();
    return {
      b64: uint8ToBase64(new Uint8Array(compressedBuf)),
      uncompressedBytes: encoded.byteLength,
    };
  } catch {
    return null;
  }
}

async function compressCareerToEnvelope(
  compactData: Record<string, unknown>,
): Promise<CompressedCareerEnvelope> {
  const firstPass = await gzipBase64Object(compactData);
  if (firstPass && firstPass.b64.length < 880_000) {
    return {
      __encoding: 'gzip_b64_v1',
      version: 2,
      uncompressedBytes: firstPass.uncompressedBytes,
      data: firstPass.b64,
    };
  }

  // Stage-2 adaptive pruning for large 12-18 active-nation worlds: trim non-essential logs & histories
  const leanData: Record<string, unknown> = {
    ...compactData,
    matchRecords: Array.isArray(compactData.matchRecords) ? compactData.matchRecords.slice(0, 6) : [],
    inbox: Array.isArray(compactData.inbox) ? compactData.inbox.slice(0, 14) : [],
    newsFeed: Array.isArray(compactData.newsFeed) ? compactData.newsFeed.slice(0, 10) : [],
    transferFeed: Array.isArray(compactData.transferFeed) ? compactData.transferFeed.slice(0, 12) : [],
    socialMedia: undefined,
    teamMeetingHistory: [],
    boardEvaluationHistory: Array.isArray(compactData.boardEvaluationHistory)
      ? compactData.boardEvaluationHistory.slice(0, 6)
      : [],
  };

  if (leanData.players && typeof leanData.players === 'object') {
    const strippedPlayers: Record<string, unknown> = {};
    for (const [pid, pl] of Object.entries(leanData.players as Record<string, Record<string, unknown>>)) {
      strippedPlayers[pid] = {
        ...pl,
        growthHistory: [],
        monthlyProgressLog: Array.isArray(pl.monthlyProgressLog) ? pl.monthlyProgressLog.slice(-3) : [],
      };
    }
    leanData.players = strippedPlayers;
  }

  const secondPass = await gzipBase64Object(stripUndefinedDeep(leanData));
  if (secondPass && secondPass.b64.length < 910_000) {
    return {
      __encoding: 'gzip_b64_v1',
      version: 2,
      uncompressedBytes: secondPass.uncompressedBytes,
      data: secondPass.b64,
    };
  }

  const approxKb = Math.round((secondPass?.b64.length ?? JSON.stringify(leanData).length) / 1024);
  throw new Error(
    `Cloud Save size (${approxKb} KB) exceeds Firestore 1 MB limit with too many active nations. Your Local IndexedDB save remains intact.`,
  );
}

async function decompressCareerFromData(raw: unknown): Promise<CareerState | null> {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (obj.__encoding === 'gzip_b64_v1' && typeof obj.data === 'string') {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Browser does not support DecompressionStream for compressed cloud save');
    }
    const compressedBytes = base64ToUint8(obj.data);
    const stream = new Blob([compressedBytes as unknown as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    const decompressedText = await new Response(stream).text();
    const parsed = JSON.parse(decompressedText) as CareerState;
    if (!parsed || !parsed.clubs || !parsed.userClubId) return null;
    return normalizeCareerState(parsed);
  }

  // Legacy uncompressed CareerState map
  const legacy = raw as CareerState;
  if (!legacy.clubs || !legacy.userClubId) return null;
  return normalizeCareerState(legacy);
}

function buildCompactCloudCareerData(career: CareerState): Record<string, unknown> {
  // Keep full gameplay integrity (all clubs, players, awards, fixtures, history) while pruning heavy per-match heat grids
  const compactRecords = (career.matchRecords ?? []).slice(0, 18).map((r) => ({
    ...r,
    shots: r.shots.slice(0, 36),
    events: r.events.slice(0, 50),
    playerRatings: r.playerRatings.map((pr) => ({
      ...pr,
      heatGrid: undefined,
      activityTelemetry: undefined,
    })),
  }));

  const compactPlayers: Record<string, unknown> = {};
  for (const [pid, pl] of Object.entries(career.players)) {
    compactPlayers[pid] = {
      ...pl,
      growthHistory: (pl.growthHistory ?? []).slice(-8),
    };
  }

  return stripUndefinedDeep({
    ...career,
    schemaVersion: 2,
    players: compactPlayers,
    matchRecords: compactRecords,
    inbox: (career.inbox ?? []).slice(0, 36),
    newsFeed: (career.newsFeed ?? []).slice(0, 30),
    transferFeed: (career.transferFeed ?? []).slice(0, 30),
    teamMeetingHistory: (career.teamMeetingHistory ?? []).slice(0, 12),
    boardEvaluationHistory: (career.boardEvaluationHistory ?? []).slice(0, 14),
  }) as unknown as Record<string, unknown>;
}

function mapSlotDocToMeta(
  slotId: CloudSlotId,
  safeUid: string,
  d: Record<string, unknown>,
  hasMetaDoc: boolean,
): CloudSaveSlotMeta {
  const ts = d.updatedAt as Timestamp | undefined;
  const rawCareerData = d.careerData as Record<string, unknown> | undefined;
  const derivedEncoding: CloudPayloadEncoding =
    d.payloadEncoding === 'gzip_b64_v1' || d.payloadEncoding === 'legacy_map'
      ? d.payloadEncoding
      : rawCareerData?.__encoding === 'gzip_b64_v1'
      ? 'gzip_b64_v1'
      : 'legacy_map';
  const derivedBytes =
    typeof d.compressedBytes === 'number'
      ? d.compressedBytes
      : derivedEncoding === 'gzip_b64_v1' && typeof rawCareerData?.data === 'string'
      ? Math.min(950_000, rawCareerData.data.length)
      : 0;

  return {
    slotId,
    ownerId: String(d.ownerId ?? safeUid),
    schemaVersion: Number(d.schemaVersion ?? 2),
    managerName: String(d.managerName ?? 'Manager'),
    clubId: String(d.clubId ?? ''),
    clubName: String(d.clubName ?? ''),
    season: Number(d.season ?? 1),
    currentWeek: Number(d.currentWeek ?? 1),
    currentDate: String(d.currentDate ?? ''),
    trophiesCount: Number(d.trophiesCount ?? 0),
    managerReputation: Number(d.managerReputation ?? 50),
    payloadEncoding: derivedEncoding,
    compressedBytes: derivedBytes,
    updatedAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
    hasMetaDoc,
  };
}

function isMissingIndexError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'failed-precondition' || msg.toLowerCase().includes('index');
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const res = await signInWithPopup(auth, googleProvider);
  await ensureUserProfileDoc(res.user, true);
  return res.user;
}

export async function signOutGoogle(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (uid) {
    syncedProfileNames.delete(sanitizeSafeId(uid, 128, uid));
  }
  await signOut(auth);
}

export async function ensureUserProfileDoc(user: User, forceCheck = false): Promise<void> {
  const userId = sanitizeSafeId(user.uid, 128, user.uid);
  const displayName = clampString(user.displayName || 'Touchline Manager', 80, 'Touchline Manager');

  // Skip redundant profile read/write once verified unchanged during this browser session
  if (!forceCheck && syncedProfileNames.get(userId) === displayName) {
    return;
  }

  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: userId,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data().displayName !== displayName) {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
    syncedProfileNames.set(userId, displayName);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function backfillLegacyMetaFromDocs(
  safeUid: string,
  legacyDocs: Array<{ slotId: CloudSlotId; data: Record<string, unknown> }>,
): Promise<CloudSaveSlotMeta[]> {
  if (legacyDocs.length === 0) return [];
  const results: CloudSaveSlotMeta[] = [];
  const batch = writeBatch(db);
  let queued = 0;

  for (const item of legacyDocs) {
    const d = item.data;
    const mapped = mapSlotDocToMeta(item.slotId, safeUid, d, false);
    const season = Math.max(1, Math.min(500, Math.round(mapped.season)));
    const currentWeek = Math.max(1, Math.min(120, Math.round(mapped.currentWeek)));
    const metaRef = doc(db, 'users', safeUid, 'cloudSaveMeta', item.slotId);
    batch.set(metaRef, {
      slotId: item.slotId,
      ownerId: safeUid,
      schemaVersion: Math.max(2, Math.min(10, Math.round(mapped.schemaVersion))),
      managerName: clampString(mapped.managerName, 64, 'Manager'),
      clubId: sanitizeSafeId(mapped.clubId, 64, 'club'),
      clubName: clampString(mapped.clubName, 80, 'Club'),
      season,
      currentWeek,
      currentDate: clampString(mapped.currentDate, 20, '2026-08-01'),
      trophiesCount: Math.max(0, Math.min(500, Math.round(mapped.trophiesCount))),
      managerReputation: Math.max(1, Math.min(100, Math.round(mapped.managerReputation))),
      payloadEncoding: mapped.payloadEncoding ?? 'legacy_map',
      compressedBytes: Math.max(0, Math.min(950_000, Math.round(mapped.compressedBytes ?? 0))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    queued++;
    results.push(mapped);
  }

  if (queued > 0) {
    try {
      await batch.commit();
      for (const r of results) {
        r.hasMetaDoc = true;
      }
    } catch (err) {
      // Non-fatal (e.g., unverified email or offline); UI still receives valid slot metadata
      console.warn('Legacy cloudSaveMeta backfill skipped:', err);
    }
  }

  return results;
}

/**
 * Lists up to 3 slot summaries from the lightweight `cloudSaveMeta` subcollection (~1 KB total)
 * instead of downloading full compressed `cloudSaves` blobs (~2.6 MB).
 * Automatically probes & backfills legacy unsplit saves once per user if no metadata exists yet.
 */
export async function listCloudSaves(userId: string): Promise<CloudSaveSlotMeta[]> {
  const safeUid = sanitizeSafeId(userId, 128, userId);
  const metaColPath = `users/${safeUid}/cloudSaveMeta`;
  const metaCol = collection(db, 'users', safeUid, 'cloudSaveMeta');

  try {
    let snap;
    try {
      const indexedQuery = query(
        metaCol,
        where('ownerId', '==', safeUid),
        orderBy('updatedAt', 'desc'),
        orderBy(documentId()),
        limit(3),
      );
      snap = await getDocs(indexedQuery);
    } catch (err) {
      if (!isMissingIndexError(err)) throw err;
      // Graceful fallback if composite index in firestore.indexes.json is not yet deployed
      const fallbackQuery = query(metaCol, where('ownerId', '==', safeUid), limit(3));
      snap = await getDocs(fallbackQuery);
    }

    const results: CloudSaveSlotMeta[] = [];
    snap.forEach((docSnap) => {
      if (!isCloudSlotId(docSnap.id)) return;
      results.push(mapSlotDocToMeta(docSnap.id, safeUid, docSnap.data(), true));
    });

    if (results.length > 0) {
      markLegacyMigrationChecked(safeUid);
      return results.sort((a, b) => a.slotId.localeCompare(b.slotId));
    }

    // One-time legacy fallback & automatic metadata backfill when cloudSaveMeta is empty
    if (!hasCheckedLegacyMigration(safeUid)) {
      const legacyCol = collection(db, 'users', safeUid, 'cloudSaves');
      const legacySnap = await getDocs(query(legacyCol, where('ownerId', '==', safeUid), limit(3)));
      const legacyDocs: Array<{ slotId: CloudSlotId; data: Record<string, unknown> }> = [];
      legacySnap.forEach((docSnap) => {
        if (!isCloudSlotId(docSnap.id)) return;
        legacyDocs.push({ slotId: docSnap.id, data: docSnap.data() });
      });
      markLegacyMigrationChecked(safeUid);
      if (legacyDocs.length > 0) {
        const migrated = await backfillLegacyMetaFromDocs(safeUid, legacyDocs);
        return migrated.sort((a, b) => a.slotId.localeCompare(b.slotId));
      }
    }

    return [];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, metaColPath);
  }
}

export async function saveCareerToCloud(
  user: User,
  slotId: CloudSlotId,
  career: CareerState,
  options?: SaveCareerToCloudOptions,
): Promise<CloudSaveSlotMeta> {
  if (!isCloudSlotId(slotId)) {
    throw new Error(`Invalid cloud save slot: ${slotId}`);
  }
  const safeUid = sanitizeSafeId(user.uid, 128, user.uid);
  setActiveCloudSlot(slotId);

  const userClub = career.clubs[career.userClubId];
  const managerName = clampString(career.managerName, 64, 'Manager');
  const clubId = sanitizeSafeId(career.userClubId, 64, 'persib');
  const clubName = clampString(userClub?.name ?? career.userClubId, 80, 'Club');
  const season = Math.max(1, Math.min(500, Math.round(career.season)));
  const currentWeek = Math.max(1, Math.min(120, Math.round(career.currentWeek)));
  const currentDate = clampString(career.currentDate, 20, '2026-08-01');
  const trophiesCount = Math.max(0, Math.min(500, Math.round(career.managerCareer?.trophies.length ?? 0)));
  const managerReputation = Math.max(1, Math.min(100, Math.round(career.managerCareer?.reputation ?? 52)));

  const compactData = buildCompactCloudCareerData(career);
  const careerData = await compressCareerToEnvelope(compactData);
  const compressedBytes = Math.max(0, Math.min(950_000, careerData.data.length));
  const fingerprint = computePayloadFingerprint(
    slotId,
    season,
    currentWeek,
    currentDate,
    trophiesCount,
    managerReputation,
    clubId,
    careerData,
  );

  // Skip redundant auto-sync writes when the compressed snapshot is identical to the last synced version
  if (options?.skipIfUnchanged && getSlotFingerprint(safeUid, slotId) === fingerprint) {
    return {
      slotId,
      ownerId: safeUid,
      schemaVersion: 2,
      managerName,
      clubId,
      clubName,
      season,
      currentWeek,
      currentDate,
      trophiesCount,
      managerReputation,
      payloadEncoding: 'gzip_b64_v1',
      compressedBytes,
      updatedAtMs: Date.now(),
      hasMetaDoc: true,
      skipped: true,
    };
  }

  await ensureUserProfileDoc(user);

  const metaRef = doc(db, 'users', safeUid, 'cloudSaveMeta', slotId);
  const payloadRef = doc(db, 'users', safeUid, 'cloudSaves', slotId);
  const docPath = `users/${safeUid}/cloudSaves/${slotId}`;

  try {
    let metaExists = Boolean(options?.existingMeta?.hasMetaDoc);
    let payloadExists = metaExists;

    if (!metaExists) {
      // Check only the tiny metadata doc (~400 B) rather than reading the 880 KB payload doc
      const metaSnap = await getDoc(metaRef);
      metaExists = metaSnap.exists();
      if (metaExists) {
        payloadExists = true;
      } else {
        // Legacy unsplit check runs strictly once when no metadata doc exists yet
        const legacySnap = await getDoc(payloadRef);
        payloadExists = legacySnap.exists();
      }
    }

    const batch = writeBatch(db);
    const metaMutableFields = {
      schemaVersion: 2,
      managerName,
      clubId,
      clubName,
      season,
      currentWeek,
      currentDate,
      trophiesCount,
      managerReputation,
      payloadEncoding: 'gzip_b64_v1' as const,
      compressedBytes,
      updatedAt: serverTimestamp(),
    };

    const payloadMutableFields = {
      schemaVersion: 2,
      managerName,
      clubId,
      clubName,
      season,
      currentWeek,
      currentDate,
      trophiesCount,
      managerReputation,
      careerData,
      updatedAt: serverTimestamp(),
    };

    if (!metaExists) {
      batch.set(metaRef, {
        slotId,
        ownerId: safeUid,
        ...metaMutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(metaRef, metaMutableFields);
    }

    if (!payloadExists) {
      batch.set(payloadRef, {
        slotId,
        ownerId: safeUid,
        ...payloadMutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(payloadRef, payloadMutableFields);
    }

    await batch.commit();
    setSlotFingerprint(safeUid, slotId, fingerprint);
    markLegacyMigrationChecked(safeUid);

    return {
      slotId,
      ownerId: safeUid,
      schemaVersion: 2,
      managerName,
      clubId,
      clubName,
      season,
      currentWeek,
      currentDate,
      trophiesCount,
      managerReputation,
      payloadEncoding: 'gzip_b64_v1',
      compressedBytes,
      updatedAtMs: Date.now(),
      hasMetaDoc: true,
      skipped: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function loadCareerFromCloud(
  userId: string,
  slotId: CloudSlotId,
): Promise<CareerState | null> {
  if (!isCloudSlotId(slotId)) {
    throw new Error(`Invalid cloud save slot: ${slotId}`);
  }
  const safeUid = sanitizeSafeId(userId, 128, userId);
  const docPath = `users/${safeUid}/cloudSaves/${slotId}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid, 'cloudSaves', slotId));
    if (!snap.exists()) return null;
    setActiveCloudSlot(slotId);
    const data = snap.data();

    // Best-effort metadata backfill if loading a legacy unsplit document
    if (!hasCheckedLegacyMigration(safeUid)) {
      const metaRef = doc(db, 'users', safeUid, 'cloudSaveMeta', slotId);
      const metaSnap = await getDoc(metaRef);
      if (!metaSnap.exists()) {
        void backfillLegacyMetaFromDocs(safeUid, [{ slotId, data }]);
      }
      markLegacyMigrationChecked(safeUid);
    }

    return await decompressCareerFromData(data.careerData);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function deleteCloudSave(userId: string, slotId: CloudSlotId): Promise<void> {
  if (!isCloudSlotId(slotId)) {
    throw new Error(`Invalid cloud save slot: ${slotId}`);
  }
  const safeUid = sanitizeSafeId(userId, 128, userId);
  const docPath = `users/${safeUid}/cloudSaves/${slotId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', safeUid, 'cloudSaveMeta', slotId));
    batch.delete(doc(db, 'users', safeUid, 'cloudSaves', slotId));
    await batch.commit();
    clearSlotFingerprint(safeUid, slotId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
