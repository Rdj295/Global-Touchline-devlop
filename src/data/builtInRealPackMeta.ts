import type { DatabasePack, DatabasePackMeta } from '../types/database';

export const BUILT_IN_REAL_PACK_ID = 'builtin_gt_2026_27';
export const BUILT_IN_REAL_PACK_DATE = '2026-12-28';
export const BUILT_IN_REAL_PACK_VERSION = '2026.12.11';

export const BUILT_IN_REAL_PACK_META: DatabasePackMeta = {
  id: BUILT_IN_REAL_PACK_ID,
  name: 'Global Touchline Real DB (2026/27)',
  description:
    'Paket pemain asli bawaan penuh untuk 20 liga dunia (402 klub: 12 liga top dunia + 7 liga Tier 2 Eropa + Liga 2 Indonesia) & 65 pemain bebas transfer asli, terverifikasi per 28 Des 2026.',
  version: BUILT_IN_REAL_PACK_VERSION,
  updatedAt: `${BUILT_IN_REAL_PACK_DATE}T12:00:00.000Z`,
  transferWindowLabel: 'Musim 2026/27 · Update 28 Des 2026 · 402 Klub',
  isBuiltIn: true,
  sources: ['CUSTOM_FILE'],
  playerCount: 5546,
  clubCount: 402,
  leagueCount: 20,
  photoCount: 0,
  clubLogoCount: 0,
  verifiedPlayerCount: 1896,
  fullHistoryCount: 597,
  freeAgentCount: 65,
};

let cachedPack: DatabasePack | null = null;
let inflightPackPromise: Promise<DatabasePack> | null = null;

/** Returns the cached built-in real-player pack if already loaded, otherwise null. */
export function getCachedBuiltInRealPlayersPack(): DatabasePack | null {
  return cachedPack;
}

/**
 * Lazily loads and caches the full 5,546-player built-in database pack on demand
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
