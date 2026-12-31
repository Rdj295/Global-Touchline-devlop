import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../engine/worldGenerator';
import { getSortedStandings, isSeasonComplete } from '../engine/seasonEngine';
import {
  computeClubMonthlyFinanceBreakdown,
  safeNonNegMoney,
  safeSignedMoney,
  reallocateClubBudgetsSafe,
} from '../engine/clubSystems/financeRealism';
import { addDaysISO, diffDaysISO } from '../engine/dateUtils';

describe('Season standings, fixtures, date utils & finance calculations', () => {
  const career = createNewCareer('eng_tot', 'Season Tester', 20260730, undefined, {
    currency: 'EUR',
  });
  const userClub = career.clubs.eng_tot;

  it('computes consistent standings and season completion flag on a new career', () => {
    const table = getSortedStandings(career, userClub.tier, userClub.group);

    expect(table.length).toBeGreaterThanOrEqual(10);
    expect(table.some((row) => row.clubId === userClub.id || row.club?.id === userClub.id)).toBe(
      true,
    );
    expect(isSeasonComplete(career)).toBe(false);
  });

  it('keeps dateUtils ISO math deterministic across month/year boundaries', () => {
    const next = addDaysISO('2026-12-30', 5);
    expect(next).toBe('2027-01-04');
    expect(diffDaysISO('2026-12-30', '2027-01-04')).toBe(5);
  });

  it('sanitizes money values and reallocates club budgets safely', () => {
    expect(safeNonNegMoney(-500, 100)).toBe(0);
    expect(safeNonNegMoney(Number.NaN, 250)).toBe(250);
    expect(safeSignedMoney(-500, 0)).toBe(-500);

    const breakdown = computeClubMonthlyFinanceBreakdown(userClub, career);
    expect(Number.isFinite(breakdown.totalMonthlyIncome)).toBe(true);
    expect(Number.isFinite(breakdown.totalMonthlyExpenses)).toBe(true);
    expect(Number.isFinite(breakdown.netMonthlyCashflow)).toBe(true);

    const squadWages = Object.values(career.players)
      .filter((p) => p.clubId === userClub.id)
      .reduce((sum, p) => sum + (p.wageWeekly ?? 0), 0);
    const reallocated = reallocateClubBudgetsSafe(userClub, squadWages, 35);
    expect(Number.isFinite(reallocated.transferBudget)).toBe(true);
    expect(reallocated.transferBudget).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(reallocated.wageBudgetWeekly)).toBe(true);
    expect(reallocated.wageBudgetWeekly).toBeGreaterThanOrEqual(0);
  });
});
