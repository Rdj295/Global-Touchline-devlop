import { describe, expect, it } from 'vitest';
import { createNewCareer, calculateMarketValue } from '../engine/worldGenerator';
import {
  assignUniqueShirtNumber,
  canExecutePlayerDeal,
  isBosmanWindowMonth,
} from '../engine/transferEngine';

describe('Transfer valuation, deal lock, Bosman & shirt numbering', () => {
  const career = createNewCareer('eng_tot', 'Transfer Tester', 20260720, undefined, {
    currency: 'EUR',
  });
  const squad = Object.values(career.players).filter((p) => p.clubId === 'eng_tot');

  it('computes non-negative finite market valuations', () => {
    const p = squad[0];
    const value = calculateMarketValue(
      p.ca,
      p.dynamicPa,
      p.age,
      career.clubs.eng_tot.tier,
      p.contractYears,
    );
    expect(Number.isFinite(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
  });

  it('enforces club ownership check in canExecutePlayerDeal', () => {
    const sample = squad[0];
    expect(canExecutePlayerDeal(undefined, 'eng_tot', career)).toBe(false);
    expect(canExecutePlayerDeal(sample, 'wrong_club_id', career)).toBe(false);
    expect(typeof canExecutePlayerDeal(sample, 'eng_tot', career)).toBe('boolean');
  });

  it('identifies Bosman window months accurately', () => {
    expect(isBosmanWindowMonth('2027-01-15')).toBe(true);
    expect(isBosmanWindowMonth('2026-09-10')).toBe(false);
  });

  it('assigns valid unique shirt numbers inside 1..99', () => {
    const target = squad[0];
    const used = new Set(
      squad
        .filter((p) => p.id !== target.id && p.shirtNumber)
        .map((p) => Math.trunc(p.shirtNumber)),
    );
    const num = assignUniqueShirtNumber(
      squad,
      'eng_tot',
      target.position,
      undefined,
      target.id,
      { club: career.clubs.eng_tot },
    );

    expect(num).toBeGreaterThanOrEqual(1);
    expect(num).toBeLessThanOrEqual(99);
    expect(used.has(num)).toBe(false);
  });
});
