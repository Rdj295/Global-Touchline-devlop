import { describe, expect, it } from 'vitest';
import {
  HISTORICAL_AWARD_WINNERS_2020_2025,
  getRealLifeHonorsForClubName,
  getRealLifeHonorsForPlayerName,
} from '../data/realLifeAwardsCatalog';
import {
  applyWeightedJuryVoting,
  computeRealLifeGlobalRaces,
  getEuropeanGoldenShoeMultiplier,
} from '../engine/realLifeAwardsEngine';
import { createNewCareer } from '../engine/worldGenerator';

describe('Real-life awards catalog & weighted voting engine', () => {
  it('assigns accurate ESM Golden Shoe league multipliers', () => {
    expect(getEuropeanGoldenShoeMultiplier('ENG_1')).toBe(2.0);
    expect(getEuropeanGoldenShoeMultiplier('ESP_1')).toBe(2.0);
    expect(getEuropeanGoldenShoeMultiplier('ITA_1')).toBe(2.0);
    expect(getEuropeanGoldenShoeMultiplier('GER_1')).toBe(2.0);
    expect(getEuropeanGoldenShoeMultiplier('FRA_1')).toBe(2.0);
    expect(getEuropeanGoldenShoeMultiplier('POR_1')).toBe(1.5);
    expect(getEuropeanGoldenShoeMultiplier('NED_1')).toBe(1.5);
    expect(getEuropeanGoldenShoeMultiplier('IDN_1')).toBe(1.0);
  });

  it('produces sorted Top 10 jury votes with valid electorate breakdowns', () => {
    const candidates = Array.from({ length: 14 }, (_, idx) => ({
      entry: {
        entityId: `p_${idx}`,
        name: `Player ${idx}`,
        clubId: 'club_1',
        clubName: 'FC Test',
        statSummaryId: '10G · 5A',
        statSummaryEn: '10G · 5A',
      },
      individual: 50 + idx * 3,
      trophies: 40 + idx * 2,
      bigMatch: 45 + idx * 2.5,
      consistency: 60 + idx,
    }));

    const result = applyWeightedJuryVoting(candidates, 1);
    expect(result).toHaveLength(10);
    expect(result[0].entityId).toBe('p_13');

    for (let i = 0; i < result.length; i++) {
      const bd = result[i].votingBreakdown;
      expect(bd).toBeDefined();
      expect(bd!.totalPts).toBe(bd!.journalistsPts + bd!.coachesPts + bd!.captainsPts);
      expect(bd!.voteSharePct).toBeGreaterThan(0);
      if (i > 0) {
        expect(result[i - 1].score).toBeGreaterThanOrEqual(result[i].score);
      }
    }
  });

  it('contains verified 2020-2025 winners and matches diacritics cleanly', () => {
    const names = HISTORICAL_AWARD_WINNERS_2020_2025.map((h) => h.winnerName);
    for (const expected of [
      'Ousmane Dembélé',
      'Rodri',
      'Viktor Gyökeres',
      'Luis Enrique',
      'Lamine Yamal',
      'Désiré Doué',
      'Kylian Mbappé',
      'Salem Al-Dawsari',
      'Bojan Hodak',
      'Arkhan Fikri',
    ]) {
      expect(names).toContain(expected);
    }

    const vini = getRealLifeHonorsForPlayerName('Vinicius Junior');
    expect(vini.length).toBeGreaterThan(0);
    expect(vini[0].winnerName).toBe('Vinícius Júnior');

    // Club suffix normalization works without Inter Milan falsely matching Inter Miami
    expect(getRealLifeHonorsForClubName('Arema').some((h) => h.winnerName === 'Arkhan Fikri')).toBe(
      true,
    );
    expect(getRealLifeHonorsForClubName('Inter Milan')).toHaveLength(0);
  });

  it('computes live global races and an 11-player FIFPRO World XI on a new career', () => {
    const career = createNewCareer('eng_tot', 'Coach Test', 20260703, undefined, {
      currency: 'EUR',
    });
    const races = computeRealLifeGlobalRaces(career);

    expect(races.ballonDor.length).toBeGreaterThan(0);
    expect(races.ballonDor.length).toBeLessThanOrEqual(10);
    expect(races.fifaTheBest.length).toBeGreaterThan(0);
    expect(races.gerdMuller.length).toBeGreaterThan(0);
    expect(races.europeanGoldenShoe.length).toBeGreaterThan(0);
    expect(races.yashin.length).toBeGreaterThan(0);
    expect(races.kopa.length).toBeGreaterThan(0);
    expect(races.goldenBoy.length).toBeGreaterThan(0);
    expect(races.johanCruyff.length).toBeGreaterThan(0);

    expect(races.fifproWorldXI).toHaveLength(11);
    const uniqueIds = new Set(races.fifproWorldXI.map((item) => item.player.id));
    expect(uniqueIds.size).toBe(11);
  });
});
