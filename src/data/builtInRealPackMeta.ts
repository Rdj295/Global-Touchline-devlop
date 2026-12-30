import type { DatabasePack, DatabasePackMeta } from '../types/database';

export const BUILT_IN_REAL_PACK_ID = 'builtin_gt_2026_27';
export const BUILT_IN_REAL_PACK_DATE = '2026-12-30';
export const BUILT_IN_REAL_PACK_VERSION = '2027.01.01';

export const BUILT_IN_REAL_PACK_META: DatabasePackMeta = {
  id: BUILT_IN_REAL_PACK_ID,
  name: 'Global Touchline Real DB (2026/27 · Jan 2027)',
  description:
    'Paket pemain asli bawaan penuh untuk 28 liga dunia (508 klub: seluruh klub minimal 11 pemain + 2.224 profil bintang/wonderkid terverifikasi) & 46 pemain bebas transfer asli, terverifikasi per Update Transfer Januari 2027.',
  version: BUILT_IN_REAL_PACK_VERSION,
  updatedAt: `${BUILT_IN_REAL_PACK_DATE}T12:00:00.000Z`,
  transferWindowLabel: 'Musim 2026/27 · Update Jan 2027 · 508 Klub',
  isBuiltIn: true,
  sources: ['CUSTOM_FILE'],
  playerCount: 6800,
  clubCount: 508,
  leagueCount: 28,
  photoCount: 0,
  clubLogoCount: 0,
  verifiedPlayerCount: 2224,
  fullHistoryCount: 655,
  freeAgentCount: 46,
};

let cachedPack: DatabasePack | null = null;
let inflightPackPromise: Promise<DatabasePack> | null = null;

/** Returns the cached built-in real-player pack if already loaded, otherwise null. */
export function getCachedBuiltInRealPlayersPack(): DatabasePack | null {
  return cachedPack;
}

/**
 * Lazily loads and caches the full 6,708-player built-in database pack on demand
 * so initial app boot and dev preview never fetch heavy player data modules eagerly.
 */
export function loadBuiltInRealPlayersPack(): Promise<DatabasePack> {
  if (cachedPack) return Promise.resolve(cachedPack);
  if (inflightPackPromise) return inflightPackPromise;
  inflightPackPromise = import('./builtInRealPlayers2026')
    .then((mod) => {
      cachedPack = mod.BUILT_IN_REAL_PLAYERS_2026_PACK;
      return cachedPack;
    })
    .catch((err) => {
      inflightPackPromise = null;
      throw err;
    });
  return inflightPackPromise;
}
