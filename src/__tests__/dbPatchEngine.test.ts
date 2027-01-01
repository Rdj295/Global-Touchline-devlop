import { describe, expect, it } from 'vitest';
import { BUILT_IN_REAL_PACK_META } from '../data/builtInRealPackMeta';
import { BUILT_IN_REAL_PLAYERS_2026_PACK } from '../data/builtInRealPlayers2026';
import {
  buildSampleDbPatchTemplate,
  exportDbPatchJson,
  parseDbPatchJson,
  validateAndApplyDbPatchToPack,
} from '../engine/dbPatchEngine';
import type { DatabasePack, DbPatchDocument } from '../types/database';

function createMiniPack(): DatabasePack {
  return {
    id: 'mini_test_pack',
    name: 'Mini Test Pack',
    description: 'Unit test database pack',
    version: '1.0.0',
    updatedAt: '2026-12-31T00:00:00.000Z',
    isBuiltIn: false,
    sources: ['CUSTOM_FILE'],
    playerCount: 3,
    clubCount: 2,
    leagueCount: 2,
    photoCount: 0,
    clubLogoCount: 0,
    verifiedPlayerCount: 1,
    fullHistoryCount: 0,
    freeAgentCount: 1,
    clubAliases: {},
    clubs: [
      { id: 'eng_ars', name: 'Arsenal', leagueId: 'ENG_1', source: 'CUSTOM_FILE' },
      { id: 'eng_lei', name: 'Leicester City', leagueId: 'ENG_2', source: 'CUSTOM_FILE' },
    ],
    players: [
      {
        id: 'p_saka',
        name: 'Bukayo Saka',
        clubId: 'eng_ars',
        clubName: 'Arsenal',
        leagueId: 'ENG_1',
        nationId: 'ENG',
        nationality: 'England',
        age: 25,
        position: 'RW',
        shirtNumber: 7,
        ca: 88,
        dynamicPa: 92,
        marketValueEur: 140_000_000,
        contractYears: 3,
        profileVerified: 'bio_only',
        source: 'CUSTOM_FILE',
      },
      {
        id: 'p_vardy',
        name: 'Jamie Vardy',
        clubId: 'eng_lei',
        clubName: 'Leicester City',
        leagueId: 'ENG_2',
        nationId: 'ENG',
        nationality: 'England',
        age: 39,
        position: 'ST',
        shirtNumber: 9,
        ca: 73,
        dynamicPa: 73,
        marketValueEur: 2_000_000,
        contractYears: 1,
        profileVerified: 'estimated',
        source: 'CUSTOM_FILE',
      },
      {
        id: 'p_fa',
        name: 'Test Free Agent',
        clubId: 'FREE_AGENT',
        clubName: 'Free Agent',
        leagueId: 'ENG_1',
        nationId: 'ENG',
        nationality: 'England',
        age: 27,
        position: 'CM',
        ca: 74,
        dynamicPa: 76,
        marketValueEur: 0,
        contractYears: 0,
        profileVerified: 'estimated',
        source: 'CUSTOM_FILE',
      },
    ],
  };
}

describe('dbPatchEngine', () => {
  it('parses valid JSON patch and rejects malformed envelopes', () => {
    expect(parseDbPatchJson('{bad json').error).toMatch(/Invalid JSON/i);
    expect(parseDbPatchJson('[]').error).toMatch(/object/i);
    expect(parseDbPatchJson('{"patchId":"x"}').error).toMatch(/operations/i);

    const tpl = buildSampleDbPatchTemplate();
    const raw = exportDbPatchJson(tpl);
    const parsed = parseDbPatchJson(raw);
    expect(parsed.error).toBeNull();
    expect(parsed.doc?.schemaVersion).toBe(1);
    expect(parsed.doc?.operations.length).toBe(6);
  });

  it('applies all 6 patch operations cleanly without mutating the base pack', () => {
    const base = createMiniPack();
    const doc: DbPatchDocument = {
      schemaVersion: 1,
      patchId: 'unit_all_6',
      name: 'All Six Ops',
      version: '1.0.0',
      date: '2027-01-15',
      operations: [
        {
          op: 'TRANSFER',
          playerName: 'Test Free Agent',
          fromClubId: 'FREE_AGENT',
          toClubId: 'eng_ars',
          transferType: 'FREE',
          shirtNumber: 8,
          contractYears: 3,
        },
        {
          op: 'UPDATE_RATING',
          playerName: 'Bukayo Saka',
          clubId: 'eng_ars',
          ca: 90,
          dynamicPa: 93,
          marketValueEur: 155_000_000,
        },
        {
          op: 'UPDATE_PROFILE',
          playerName: 'Bukayo Saka',
          clubId: 'eng_ars',
          heightCm: 178,
          preferredFoot: 'Left',
          primaryRole: 'Inside Forward',
          careerHistory: [
            {
              season: 0,
              seasonLabel: '2025/26',
              clubName: 'Arsenal',
              leagueLabel: 'ENG 1',
              apps: 36,
              goals: 16,
              assists: 14,
              avgRating: 7.72,
            },
          ],
        },
        {
          op: 'ADD_PLAYER',
          id: 'p_wonderkid',
          name: 'Max Dowman',
          clubId: 'eng_ars',
          position: 'AM',
          age: 17,
          nationality: 'England',
          ca: 68,
          dynamicPa: 91,
          marketValueEur: 12_000_000,
          shirtNumber: 49,
        },
        {
          op: 'REMOVE_PLAYER',
          playerName: 'Jamie Vardy',
          clubId: 'eng_lei',
          reason: 'RETIRED',
        },
        {
          op: 'PROMOTE_RELEGATE_CLUB',
          clubId: 'eng_lei',
          toLeagueId: 'ENG_1',
          clubName: 'Leicester City FC',
        },
      ],
    };

    const { nextPack, validation } = validateAndApplyDbPatchToPack(base, doc);

    expect(validation.valid).toBe(true);
    expect(validation.errors).toHaveLength(0);
    expect(validation.summary).toEqual({
      totalOps: 6,
      transfers: 1,
      ratingUpdates: 1,
      profileUpdates: 1,
      playersAdded: 1,
      playersRemoved: 1,
      clubsMoved: 1,
    });

    // Base pack must remain completely untouched
    expect(base.players.find((p) => p.id === 'p_saka')?.ca).toBe(88);
    expect(base.players.find((p) => p.id === 'p_vardy')).toBeDefined();
    expect(base.clubs.find((c) => c.id === 'eng_lei')?.leagueId).toBe('ENG_2');

    // Patched pack reflects all 6 ops
    const saka = nextPack.players.find((p) => p.id === 'p_saka')!;
    expect(saka.ca).toBe(90);
    expect(saka.primaryRole).toBe('Inside Forward');
    expect(saka.profileVerified).toBe('full');
    expect(nextPack.players.find((p) => p.id === 'p_fa')?.clubId).toBe('eng_ars');
    expect(nextPack.players.find((p) => p.id === 'p_wonderkid')?.clubId).toBe('eng_ars');
    expect(nextPack.players.find((p) => p.id === 'p_vardy')).toBeUndefined();
    expect(nextPack.clubs.find((c) => c.id === 'eng_lei')?.leagueId).toBe('ENG_1');
    expect(nextPack.clubs.find((c) => c.id === 'eng_lei')?.name).toBe('Leicester City FC');
    expect(nextPack.freeAgentCount).toBe(0);
  });

  it('blocks invalid club/ID/rating errors and emits shirt clash warnings', () => {
    const base = createMiniPack();
    const doc: DbPatchDocument = {
      schemaVersion: 1,
      patchId: 'unit_conflicts',
      name: 'Conflicts Test',
      version: '1.0.0',
      date: '2027-01-15',
      operations: [
        {
          op: 'TRANSFER',
          playerName: 'Test Free Agent',
          toClubId: 'does_not_exist',
        },
        {
          op: 'ADD_PLAYER',
          id: 'p_saka',
          name: 'Dup Saka',
          clubId: 'eng_ars',
          position: 'RW',
          age: 20,
          nationality: 'England',
          ca: 70,
          dynamicPa: 80,
          marketValueEur: 1_000_000,
        },
        {
          op: 'UPDATE_RATING',
          playerName: 'Bukayo Saka',
          clubId: 'eng_ars',
          age: 12,
        },
        {
          op: 'TRANSFER',
          playerName: 'Test Free Agent',
          toClubId: 'eng_ars',
          shirtNumber: 7, // clashes with Bukayo Saka
        },
      ],
    };

    const { validation } = validateAndApplyDbPatchToPack(base, doc);
    expect(validation.valid).toBe(false);
    expect(validation.errors.map((e) => e.code)).toEqual([
      'TARGET_CLUB_NOT_FOUND',
      'DUPLICATE_PLAYER_ID',
      'INVALID_AGE',
    ]);
    expect(validation.warnings.map((w) => w.code)).toContain('SHIRT_NUMBER_CONFLICT');
  });

  it('keeps BUILT_IN_REAL_PACK_META in exact parity with the compiled modular database', () => {
    expect(BUILT_IN_REAL_PACK_META.playerCount).toBe(BUILT_IN_REAL_PLAYERS_2026_PACK.playerCount);
    expect(BUILT_IN_REAL_PACK_META.clubCount).toBe(BUILT_IN_REAL_PLAYERS_2026_PACK.clubCount);
    expect(BUILT_IN_REAL_PACK_META.leagueCount).toBe(BUILT_IN_REAL_PLAYERS_2026_PACK.leagueCount);
    expect(BUILT_IN_REAL_PACK_META.freeAgentCount).toBe(
      BUILT_IN_REAL_PLAYERS_2026_PACK.freeAgentCount,
    );
    expect(BUILT_IN_REAL_PACK_META.verifiedPlayerCount).toBe(
      BUILT_IN_REAL_PLAYERS_2026_PACK.verifiedPlayerCount,
    );
    expect(BUILT_IN_REAL_PACK_META.fullHistoryCount).toBe(
      BUILT_IN_REAL_PLAYERS_2026_PACK.fullHistoryCount,
    );
  });
});
