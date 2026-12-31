import type { DatabasePack, DatabasePlayerEntry } from '../types/database';
import {
  BUILT_IN_REAL_PACK_DATE,
  BUILT_IN_REAL_PACK_ID,
  BUILT_IN_REAL_PACK_VERSION,
} from './builtInRealPackConstants';
import { ALL_2026_27_BLOCKS } from './realPlayers2026Bundle';
import { enrichPlayerWithVerifiedProfile2026 } from './realPlayerProfiles2026Bundle';
import { resolveInitialContractYears } from '../engine/contractEconomyEngine';

export {
  BUILT_IN_REAL_PACK_DATE,
  BUILT_IN_REAL_PACK_ID,
  BUILT_IN_REAL_PACK_VERSION,
};

/**
 * Aggregated built-in 2026/27 real-player database covering:
 * Tier 1 (all 20 leagues, 344 clubs):
 * - Europe (7): ENG_1 (20), ESP_1 (20), ITA_1 (20), GER_1 (18), FRA_1 (18), NED_1 (18), POR_1 (18)
 * - Americas (2): USA_1 (30), BRA_1 (20)
 * - Asia & ASEAN (11): IDN_1 (18), KSA_1 (18), JPN_1 (20), KOR_1 (12), CHN_1 (16), QAT_1 (12), AUS_1 (13), THA_1 (16), MAS_1 (14), VIE_1 (14), SGP_1 (9)
 * Tier 2 (8 leagues, 164 clubs):
 * - ENG_2 (24), ESP_2 (22), ITA_2 (20), GER_2 (18), FRA_2 (18), NED_2 (20), POR_2 (18), IDN_2 (24)
 * - Plus 61 famous real free agents (all full verified profiles; Lingard, Mata, Douglas Costa & Jordi Amat moved to real clubs)
 * Total: 508 clubs, 6,708 real players (6,647 club players + 61 free agents).
 *
 * Consolidated into 2 data bundles to minimize HTTP module requests in dev preview.
 */
function materializeBuiltInPack(): DatabasePack {
  const players: DatabasePlayerEntry[] = [];
  const clubs: DatabasePack['clubs'] = [];
  const leagueSet = new Set<string>();
  const seenIds = new Set<string>();

  for (const block of ALL_2026_27_BLOCKS) {
    const isFreeAgentBlock = block.clubId === 'FREE_AGENT';
    if (!isFreeAgentBlock) {
      leagueSet.add(block.leagueId);
      clubs.push({
        id: block.clubId,
        name: block.clubName,
        leagueId: block.leagueId,
        source: 'CUSTOM_FILE',
      });
    }
    for (const [name, position, age, nationality, ca, dynamicPa, mvM, shirtNumber] of block.players) {
      const slug = name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_');
      let id = `real26_${block.clubId}_${slug}`;
      if (seenIds.has(id)) {
        id = `${id}_${players.length}`;
      }
      seenIds.add(id);
      players.push(
        enrichPlayerWithVerifiedProfile2026({
          id,
          name,
          clubId: block.clubId,
          clubName: block.clubName,
          leagueId: block.leagueId,
          nationId: block.nationId,
          nationality,
          age,
          position,
          shirtNumber,
          ca,
          dynamicPa,
          marketValueEur: Math.round(mvM * 1_000_000),
          contractYears: isFreeAgentBlock
            ? 0
            : resolveInitialContractYears({
                name,
                clubId: block.clubId,
                position,
                age,
                ca,
              }),
          source: 'CUSTOM_FILE',
        }),
      );
    }
  }

  const freeAgentCount = players.filter((p) => p.clubId === 'FREE_AGENT').length;
  const fullHistoryCount = players.filter((p) => p.profileVerified === 'full').length;
  const verifiedPlayerCount = players.filter(
    (p) => p.profileVerified === 'full' || p.profileVerified === 'bio_only',
  ).length;

  return {
    id: BUILT_IN_REAL_PACK_ID,
    name: 'Global Touchline Real DB (2026/27 · Des 2026)',
    description:
      `Paket pemain asli bawaan penuh untuk ${leagueSet.size} liga dunia (${clubs.length} klub: piramida promosi/degradasi 2026/27 untuk 9 liga utama + seluruh klub minimal 11 pemain) & ${freeAgentCount} pemain bebas transfer asli, terverifikasi per 31 Des 2026.`,
    version: BUILT_IN_REAL_PACK_VERSION,
    updatedAt: `${BUILT_IN_REAL_PACK_DATE}T12:00:00.000Z`,
    transferWindowLabel: `Musim 2026/27 · Audit Des 2026 · ${clubs.length} Klub`,
    isBuiltIn: true,
    sources: ['CUSTOM_FILE'],
    playerCount: players.length,
    clubCount: clubs.length,
    leagueCount: leagueSet.size,
    photoCount: 0,
    clubLogoCount: 0,
    verifiedPlayerCount,
    fullHistoryCount,
    freeAgentCount,
    players,
    clubs,
    clubAliases: {},
  };
}

export const BUILT_IN_REAL_PLAYERS_2026_PACK: DatabasePack = materializeBuiltInPack();
