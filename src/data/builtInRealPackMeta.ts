import type { DatabasePack, DatabasePackMeta } from '../types/database';

import {
  BUILT_IN_REAL_PACK_DATE,
  BUILT_IN_REAL_PACK_ID,
  BUILT_IN_REAL_PACK_VERSION,
} from './builtInRealPackConstants';

export {
  BUILT_IN_REAL_PACK_DATE,
  BUILT_IN_REAL_PACK_ID,
  BUILT_IN_REAL_PACK_VERSION,
};

export const BUILT_IN_REAL_PACK_META: DatabasePackMeta = {
  id: BUILT_IN_REAL_PACK_ID,
  name: 'Global Touchline Real DB (2026/27 · Des 2026)',
  description:
    'Paket pemain asli bawaan penuh untuk 29 liga dunia (508 klub: seluruh klub minimal 11 pemain + piramida promosi/degradasi 2026/27 untuk 9 liga utama) & 45 pemain bebas transfer asli, terverifikasi per Desember 2026.',
  version: BUILT_IN_REAL_PACK_VERSION,
  updatedAt: `${BUILT_IN_REAL_PACK_DATE}T12:00:00.000Z`,
  transferWindowLabel: 'Musim 2026/27 · Audit Des 2026 · 508 Klub',
  isBuiltIn: true,
  sources: ['CUSTOM_FILE'],
  playerCount: 6807,
  clubCount: 508,
  leagueCount: 29,
  photoCount: 0,
  clubLogoCount: 0,
  verifiedPlayerCount: 2172,
  fullHistoryCount: 610,
  freeAgentCount: 45,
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
