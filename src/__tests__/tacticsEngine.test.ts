import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../engine/worldGenerator';
import { calculateRoleFit, normalizeTactics } from '../data/formations';
import { pickBestXIWithRoleFit } from '../engine/tacticsEngine';
import { validateClubLineupFIFA } from '../engine/fmEngine';

describe('Tactics role fit, best XI & lineup validation', () => {
  const career = createNewCareer('eng_tot', 'Tactics Tester', 20260710, undefined, {
    currency: 'EUR',
  });
  const club = career.clubs.eng_tot;
  const squad = Object.values(career.players).filter((p) => p.clubId === 'eng_tot');

  it('computes role fit scores inside expected 0..100 bounds', () => {
    const striker = squad.find((p) => p.position === 'ST') ?? squad[0];
    const gk = squad.find((p) => p.position === 'GK') ?? squad[0];

    const fitNatural = calculateRoleFit(gk, 'Sweeper Keeper', 'GK');
    const fitOutOfPosition = calculateRoleFit(gk, 'Advanced Forward', 'ST');
    const fitStriker = calculateRoleFit(striker, 'Advanced Forward', 'ST');

    expect(fitNatural.score).toBeGreaterThanOrEqual(0);
    expect(fitNatural.score).toBeLessThanOrEqual(100);
    expect(fitStriker.score).toBeGreaterThanOrEqual(0);
    expect(fitStriker.score).toBeLessThanOrEqual(100);
    expect(fitNatural.score).toBeGreaterThan(fitOutOfPosition.score);
  });

  it('picks a distinct 11-player best XI with valid FIFA lineup check', () => {
    const normalized = normalizeTactics(club.tactics);
    const result = pickBestXIWithRoleFit(
      normalized.formation,
      normalized.slots,
      squad,
      normalized.teamInstructions,
    );

    const starterIds = result.slots.map((s) => s.playerId).filter(Boolean);
    expect(starterIds.length).toBe(11);
    expect(new Set(starterIds).size).toBe(11);

    const updatedClub = { ...club, tactics: { ...normalized, slots: result.slots } };
    const validation = validateClubLineupFIFA(updatedClub, career.players);
    expect(validation).toBeDefined();
    expect(typeof validation.isValid).toBe('boolean');
  });
});
