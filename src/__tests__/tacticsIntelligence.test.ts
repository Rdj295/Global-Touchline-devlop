import { describe, expect, it } from 'vitest';
import { createNewCareer } from '../engine/worldGenerator';
import { generateTeamTalkSocialPosts } from '../engine/socialMediaEngine';
import {
  buildAssistantCounterPlans,
  buildCumulativeXgTimeline,
  computeDualShapeSummary,
  computeOpponentGhostOverlay,
} from '../engine/tacticsIntelligenceEngine';
import type { MatchShot } from '../types/game';

describe('tacticsIntelligenceEngine & branching social reactions', () => {
  it('computes dual-shape morph vectors, shape labels, and opponent ghost overlay', () => {
    const career = createNewCareer('Coach Test', 'idn_psb');
    const userClub = career.clubs[career.userClubId];
    const oppClub = Object.values(career.clubs).find((c) => c.id !== userClub.id)!;

    const dual = computeDualShapeSummary(userClub.tactics);
    expect(dual.vectors).toHaveLength(userClub.tactics.slots.length);
    expect(dual.inPossLabel).toMatch(/^\d+-\d+-\d+$/);
    expect(dual.outPossLabel).toMatch(/^\d+-\d+-\d+$/);
    expect(dual.inCompactness).toBeGreaterThanOrEqual(0);
    expect(dual.outCompactness).toBeGreaterThanOrEqual(0);

    const firstOppId = oppClub.tactics.slots.find((s) => s.playerId)?.playerId ?? '';
    const ghosts = computeOpponentGhostOverlay(oppClub, career.players, new Set([firstOppId]));
    expect(ghosts).toHaveLength(oppClub.tactics.slots.length);
    expect(ghosts.some((g) => g.isThreat)).toBe(true);
    ghosts.forEach((g) => {
      expect(g.x).toBeGreaterThanOrEqual(0);
      expect(g.x).toBeLessThanOrEqual(100);
      expect(g.y).toBeGreaterThanOrEqual(0);
      expect(g.y).toBeLessThanOrEqual(100);
    });
  });

  it('generates 2-3 tailored assistant counter-tactic plans against the next opponent', () => {
    const career = createNewCareer('Coach Counter', 'eng_ars');
    const userClub = career.clubs[career.userClubId];
    const oppClub = Object.values(career.clubs).find((c) => c.id !== userClub.id)!;

    const plans = buildAssistantCounterPlans(userClub, oppClub, career);
    expect(plans.length).toBeGreaterThanOrEqual(2);
    expect(plans.length).toBeLessThanOrEqual(3);
    for (const plan of plans) {
      expect(plan.titleId.length).toBeGreaterThan(3);
      expect(plan.tradeoffEn.length).toBeGreaterThan(5);
      expect(Object.keys(plan.instructionPatch).length).toBeGreaterThan(0);
    }
  });

  it('aggregates shot map xG step timeline and goal markers accurately', () => {
    const shots: MatchShot[] = [
      {
        id: 's1',
        minute: 12,
        clubId: 'home',
        playerId: 'p1',
        playerName: 'Striker A',
        x: 88,
        y: 50,
        xG: 0.35,
        outcome: 'Goal',
      },
      {
        id: 's2',
        minute: 40,
        clubId: 'away',
        playerId: 'p2',
        playerName: 'Winger B',
        x: 82,
        y: 35,
        xG: 0.12,
        outcome: 'Saved',
      },
      {
        id: 's3',
        minute: 77,
        clubId: 'home',
        playerId: 'p1',
        playerName: 'Striker A',
        x: 91,
        y: 52,
        xG: 0.48,
        outcome: 'Blocked',
      },
    ];

    const timeline = buildCumulativeXgTimeline(shots, 'home', 'away');
    expect(timeline.homeShots).toBe(2);
    expect(timeline.homeOnTarget).toBe(1);
    expect(timeline.homeXg).toBeCloseTo(0.83, 2);
    expect(timeline.awayShots).toBe(1);
    expect(timeline.awayOnTarget).toBe(1);
    expect(timeline.awayXg).toBeCloseTo(0.12, 2);
    expect(timeline.goals).toHaveLength(1);
    expect(timeline.goals[0].cumXg).toBeCloseTo(0.35, 2);
    expect(timeline.points[timeline.points.length - 1].minute).toBe(90);
  });

  it('appends fan and pundit social reactions after branching team talks', () => {
    const career = createNewCareer('Coach Talk', 'idn_psb');
    const prevCount = career.socialMedia?.posts.length ?? 0;

    const positiveSocial = generateTeamTalkSocialPosts(career, {
      context: 'PRE_MATCH',
      moraleDelta: 6,
      focusDelta: 5,
      branchLabelId: 'Bakar Percaya Diri Lini Depan',
      branchLabelEn: 'Back the Attackers',
      positiveCount: 10,
      negativeCount: 0,
      oppName: 'Persija',
    });
    expect(positiveSocial.posts.length).toBeGreaterThan(prevCount);
    expect(positiveSocial.posts[0].sentiment).toBe('POSITIVE');
    expect(positiveSocial.posts[0].textId).toContain('Bakar Percaya Diri Lini Depan');
  });
});
