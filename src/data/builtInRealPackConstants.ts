/**
 * Leaf constants module for the built-in 2026/27 real-player database pack.
 *
 * Kept free of imports so both `builtInRealPackMeta.ts` (lazy loader) and
 * `builtInRealPlayers2026.ts` (materialized pack) can share these identifiers
 * without creating a runtime circular dependency.
 */
export const BUILT_IN_REAL_PACK_ID = 'builtin_gt_2026_27';
export const BUILT_IN_REAL_PACK_DATE = '2026-12-31';
export const BUILT_IN_REAL_PACK_VERSION = '2027.01.02';
