import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { CareerState } from '../types/game';
import { normalizeCareerState } from '../engine/staffEngine';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';

export type CloudSlotId = 'slot_1' | 'slot_2' | 'slot_3';

export const CLOUD_SLOT_IDS: CloudSlotId[] = ['slot_1', 'slot_2', 'slot_3'];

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
  updatedAtMs: number;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeSafeId(raw: string, maxLen: number, fallback: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned.length > 0 && SAFE_ID_REGEX.test(cleaned) ? cleaned : fallback;
}

function clampString(raw: string, maxLen: number, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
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
  version: number;
  uncompressedBytes: number;
  data: string;
}

const ACTIVE_CLOUD_SLOT_KEY = 'garuda_active_cloud_slot_v1';

export function getActiveCloudSlot(): CloudSlotId {
  try {
    const stored = localStorage.getItem(ACTIVE_CLOUD_SLOT_KEY);
    if (stored === 'slot_1' || stored === 'slot_2' || stored === 'slot_3') {
      return stored;
    }
  } catch {
    // ignore
  }
  return 'slot_1';
}

export function setActiveCloudSlot(slotId: CloudSlotId): void {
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
): Promise<Record<string, unknown>> {
  const firstPass = await gzipBase64Object(compactData);
  if (firstPass && firstPass.b64.length < 880_000) {
    const envelope: CompressedCareerEnvelope = {
      __encoding: 'gzip_b64_v1',
      version: 2,
      uncompressedBytes: firstPass.uncompressedBytes,
      data: firstPass.b64,
    };
    return envelope as unknown as Record<string, unknown>;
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
    const envelope: CompressedCareerEnvelope = {
      __encoding: 'gzip_b64_v1',
      version: 2,
      uncompressedBytes: secondPass.uncompressedBytes,
      data: secondPass.b64,
    };
    return envelope as unknown as Record<string, unknown>;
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

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const res = await signInWithPopup(auth, googleProvider);
  await ensureUserProfileDoc(res.user);
  return res.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfileDoc(user: User): Promise<void> {
  const userId = sanitizeSafeId(user.uid, 128, user.uid);
  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  try {
    const snap = await getDoc(ref);
    const displayName = clampString(user.displayName || 'Touchline Manager', 80, 'Touchline Manager');
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: userId,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listCloudSaves(userId: string): Promise<CloudSaveSlotMeta[]> {
  const safeUid = sanitizeSafeId(userId, 128, userId);
  const colPath = `users/${safeUid}/cloudSaves`;
  try {
    const q = query(collection(db, 'users', safeUid, 'cloudSaves'), where('ownerId', '==', safeUid));
    const snap = await getDocs(q);
    const results: CloudSaveSlotMeta[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const ts = d.updatedAt as Timestamp | undefined;
      results.push({
        slotId: docSnap.id as CloudSlotId,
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
        updatedAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
      });
    });
    return results.sort((a, b) => a.slotId.localeCompare(b.slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCareerToCloud(
  user: User,
  slotId: CloudSlotId,
  career: CareerState,
): Promise<CloudSaveSlotMeta> {
  await ensureUserProfileDoc(user);
  const safeUid = sanitizeSafeId(user.uid, 128, user.uid);
  const safeSlot = sanitizeSafeId(slotId, 32, 'slot_1') as CloudSlotId;
  setActiveCloudSlot(safeSlot);
  const docPath = `users/${safeUid}/cloudSaves/${safeSlot}`;
  const ref = doc(db, 'users', safeUid, 'cloudSaves', safeSlot);

  const userClub = career.clubs[career.userClubId];
  const managerName = clampString(career.managerName, 64, 'Manager');
  const clubId = sanitizeSafeId(career.userClubId, 64, 'persib');
  const clubName = clampString(userClub?.name ?? career.userClubId, 80, 'Club');
  const currentDate = clampString(career.currentDate, 20, '2026-08-01');
  const trophiesCount = Math.max(0, Math.min(500, career.managerCareer?.trophies.length ?? 0));
  const managerReputation = Math.max(1, Math.min(100, Math.round(career.managerCareer?.reputation ?? 52)));
  const compactData = buildCompactCloudCareerData(career);
  const careerData = await compressCareerToEnvelope(compactData);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        slotId: safeSlot,
        ownerId: safeUid,
        schemaVersion: 2,
        managerName,
        clubId,
        clubName,
        season: Math.max(1, Math.min(500, career.season)),
        currentWeek: Math.max(1, Math.min(120, career.currentWeek)),
        currentDate,
        trophiesCount,
        managerReputation,
        careerData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        schemaVersion: 2,
        managerName,
        clubId,
        clubName,
        season: Math.max(1, Math.min(500, career.season)),
        currentWeek: Math.max(1, Math.min(120, career.currentWeek)),
        currentDate,
        trophiesCount,
        managerReputation,
        careerData,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      slotId: safeSlot,
      ownerId: safeUid,
      schemaVersion: 2,
      managerName,
      clubId,
      clubName,
      season: career.season,
      currentWeek: career.currentWeek,
      currentDate,
      trophiesCount,
      managerReputation,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function loadCareerFromCloud(
  userId: string,
  slotId: CloudSlotId,
): Promise<CareerState | null> {
  const safeUid = sanitizeSafeId(userId, 128, userId);
  const safeSlot = sanitizeSafeId(slotId, 32, 'slot_1') as CloudSlotId;
  const docPath = `users/${safeUid}/cloudSaves/${safeSlot}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid, 'cloudSaves', safeSlot));
    if (!snap.exists()) return null;
    setActiveCloudSlot(safeSlot);
    return await decompressCareerFromData(snap.data().careerData);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function deleteCloudSave(userId: string, slotId: CloudSlotId): Promise<void> {
  const safeUid = sanitizeSafeId(userId, 128, userId);
  const safeSlot = sanitizeSafeId(slotId, 32, 'slot_1');
  const docPath = `users/${safeUid}/cloudSaves/${safeSlot}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'cloudSaves', safeSlot));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
