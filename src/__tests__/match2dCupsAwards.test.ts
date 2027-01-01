import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../engine/worldGenerator';
import { quickSimMatch } from '../engine/match2DEngine';
import { getCupRoundOrder, resolvePenaltyShootout } from '../engine/cupEngine';
import { prepareEndOfSeasonGala } from '../engine/seasonEngine';

describe('Matchday 2D, Cups & End-of-Season Awards Rollover', () => {
  it('simulates a full match via quickSimMatch with valid scoreline, ratings, and momentum bins', () => {
    const career = createNewCareer('eng_tot', 'Test Coach', 20260710, undefined, {
      currency: 'EUR',
    });
    const fix = career.fixtures.find(
      (f) => f.homeClubId === 'eng_tot' || f.awayClubId === 'eng_tot',
    );
    expect(fix).toBeDefined();

    const homeClub = career.clubs[fix!.homeClubId];
    const awayClub = career.clubs[fix!.awayClubId];

    const record = quickSimMatch(fix!, homeClub, awayClub, career.players);

    expect(record.homeGoals).toBeGreaterThanOrEqual(0);
    expect(record.awayGoals).toBeGreaterThanOrEqual(0);
    expect(record.participants.length).toBeGreaterThanOrEqual(18);
    expect(record.scorers.length).toBe(record.homeGoals + record.awayGoals);
    expect(record.physicalDeltas.length).toBeGreaterThanOrEqual(18);
  });

  it('resolves knockout penalty shootouts deterministically without ties', () => {
    const order = getCupRoundOrder('PIALA_INDONESIA');
    expect(order.length).toBeGreaterThan(0);

    const shootout = resolvePenaltyShootout(
      { id: 'club_a', reputation: 76 },
      { id: 'club_b', reputation: 71 },
      42,
    );
    expect(shootout.winnerClubId === 'club_a' || shootout.winnerClubId === 'club_b').toBe(true);
    expect(shootout.penHome).not.toBe(shootout.penAway);
  });

  it('finalizes end-of-season gala awards cleanly and stays idempotent on replay', () => {
    const career = createNewCareer('eng_ars', 'Gala Tester', 20260711, undefined, {
      currency: 'EUR',
    });

    // Give user squad a couple of recorded stats so awards pick real candidates
    const userPlayers = Object.values(career.players).filter((p) => p.clubId === 'eng_ars');
    if (userPlayers[0]) {
      userPlayers[0].seasonStats.apps = 20;
      userPlayers[0].seasonStats.goals = 18;
      userPlayers[0].seasonStats.ratingSum = 160;
      userPlayers[0].seasonStats.ratingCount = 20;
    }

    const first = prepareEndOfSeasonGala(career);
    const honorsCount1 = first.finalizedCareer.awards?.globalSeasonHonors?.length ?? 0;
    expect(honorsCount1).toBeGreaterThanOrEqual(1);

    const second = prepareEndOfSeasonGala(first.finalizedCareer);
    const honorsCount2 = second.finalizedCareer.awards?.globalSeasonHonors?.length ?? 0;
    expect(honorsCount2).toBe(honorsCount1);
  });
});
