import { describe, expect, it } from 'vitest';
import { createNewCareer, hydrateCareerToV3 } from '../engine/worldGenerator';
import { normalizeCareerState } from '../engine/staffEngine';
import { BUILT_IN_REAL_PACK_META } from '../data/builtInRealPackMeta';
import { BUILT_IN_REAL_PLAYERS_2026_PACK } from '../data/builtInRealPlayers2026';
import { getAllGlobalClubSeeds } from '../data/globalLeagues';

describe('Career creation, legacy hydration & built-in DB pack integrity', () => {
  it('creates a valid new career with populated clubs, user squad, and fixtures', () => {
    const career = createNewCareer('eng_tot', 'Test Manager', 20260701, undefined, {
      currency: 'EUR',
    });

    expect(career.userClubId).toBe('eng_tot');
    expect(Object.keys(career.clubs).length).toBeGreaterThanOrEqual(20);
    const userSquad = Object.values(career.players).filter((p) => p.clubId === 'eng_tot');
    expect(userSquad.length).toBeGreaterThanOrEqual(11);
    expect(career.fixtures.length).toBeGreaterThan(0);
    expect(career.clubs.eng_tot).toBeDefined();
  });

  it('hydrates and normalizes a legacy career snapshot without throwing or losing club data', () => {
    const baseCareer = createNewCareer('eng_ars', 'Legacy Manager', 20260702, undefined, {
      currency: 'EUR',
    });
    const legacySnapshot = JSON.parse(JSON.stringify(baseCareer));
    delete legacySnapshot.lastBuiltInDbVersion;
    delete legacySnapshot.managerCareer;
    delete legacySnapshot.socialMedia;
    delete legacySnapshot.boardRequests;
    delete legacySnapshot.youthMatches;

    const hydrated = normalizeCareerState(hydrateCareerToV3(legacySnapshot));

    expect(hydrated.userClubId).toBe('eng_ars');
    expect(Object.keys(hydrated.clubs).length).toBe(Object.keys(baseCareer.clubs).length);
    expect(Object.keys(hydrated.players).length).toBe(Object.keys(baseCareer.players).length);
  });

  it('keeps BUILT_IN_REAL_PACK_META aligned with BUILT_IN_REAL_PLAYERS_2026_PACK and globalLeagues', () => {
    const seedMap = new Map(getAllGlobalClubSeeds().map((c) => [c.id, c]));
    const packPlayers = BUILT_IN_REAL_PLAYERS_2026_PACK.players;
    const realClubIds = new Set(
      packPlayers.map((p) => p.clubId).filter((id): id is string => Boolean(id && seedMap.has(id))),
    );
    const freeAgents = packPlayers.filter((p) => !p.clubId || !seedMap.has(p.clubId));

    let leagueMismatches = 0;
    for (const p of packPlayers) {
      if (!p.clubId || !seedMap.has(p.clubId)) continue;
      const seed = seedMap.get(p.clubId)!;
      const declaredLeague = (p as { leagueId?: string }).leagueId;
      if (declaredLeague && declaredLeague !== seed.worldLeagueId) {
        leagueMismatches++;
      }
    }

    expect(BUILT_IN_REAL_PACK_META.playerCount).toBe(packPlayers.length);
    expect(BUILT_IN_REAL_PACK_META.clubCount).toBe(realClubIds.size);
    expect(BUILT_IN_REAL_PACK_META.freeAgentCount).toBe(freeAgents.length);
    expect(leagueMismatches).toBe(0);
    expect(seedMap.get('ita_ven')?.worldLeagueId).toBe('ITA_1');
    expect(seedMap.get('eng_whu')?.worldLeagueId).toBe('ENG_2');
  });
});
