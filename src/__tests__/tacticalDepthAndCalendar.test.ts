import { describe, expect, it } from 'vitest';
import {
  ALL_FORMATION_IDS,
  DEFAULT_PLAYER_INSTRUCTIONS,
  DEFAULT_TEAM_INSTRUCTIONS,
  FORMATIONS,
  ROLES_BY_POSITION,
} from '../data/formations';
import { PHILOSOPHY_CATEGORIES, TACTICAL_PHILOSOPHIES } from '../data/philosophies';
import {
  computeMatch2DInstructionModifiers,
  computeTacticalImpactProfile,
  pickLineupByPreset,
  suggestLongThrowTaker,
} from '../engine/tacticalDepthEngine';
import { getFifaBreakForDate, snapToNextWeekdayISO } from '../engine/fmEngine';
import { generateLeagueFixturesForClubSet } from '../engine/worldGenerator';
import { generateGlobalSeasonCups, MIN_FIXTURE_GAP_DAYS } from '../engine/cupEngine';
import { Club, FormationId, Player, Position } from '../types/game';

function makePlayer(id: string, pos: Position, overrides: Partial<Player> = {}): Player {
  return {
    id,
    clubId: 'club_1',
    name: `Player ${id}`,
    nationality: 'England',
    isForeign: false,
    age: 24,
    shirtNumber: 10,
    preferredFoot: 'Right',
    position: pos,
    secondaryPositions: [],
    attributes: {
      finishing: 12,
      passing: 12,
      dribbling: 12,
      tackling: 12,
      crossing: 12,
      firstTouch: 12,
      longShots: 12,
      vision: 12,
      decisions: 12,
      positioning: 12,
      offTheBall: 12,
      workRate: 12,
      determination: 12,
      composure: 12,
      pace: 12,
      acceleration: 12,
      stamina: 12,
      strength: 12,
      agility: 12,
      reflexes: 12,
      handling: 12,
      aerial: 12,
      distribution: 12,
    },
    ca: 72,
    dynamicPa: 76,
    potentialTrend: 'Stable',
    morale: 75,
    fitness: 90,
    sharpness: 85,
    injuryDays: 0,
    wageWeekly: 10000,
    contractYears: 3,
    releaseClause: 500000,
    marketValue: 200000,
    lastWeekValue: 200000,
    transferListed: false,
    loanListed: false,
    isAcademy: false,
    trainingFocus: 'Balanced',
    seasonStats: {
      apps: 10,
      goals: 1,
      assists: 1,
      xG: 1,
      xA: 1,
      passesCompleted: 100,
      passesAttempted: 120,
      tacklesWon: 10,
      cleanSheets: 2,
      yellowCards: 1,
      redCards: 0,
      ratingSum: 70,
      ratingCount: 10,
    },
    growthHistory: [],
    ...overrides,
  };
}

function makeClub(id: string, nationId: Club['nationId'], confederation: Club['confederation'], rep: number): Club {
  return {
    id,
    name: `Club ${id}`,
    shortName: id.toUpperCase().slice(0, 3),
    tier: 'LIGA_1',
    group: 'NATIONAL',
    nationId,
    confederation,
    region: confederation === 'EUROPE' ? 'EUROPE' : confederation === 'ASIA' ? 'ASIA' : 'AMERICAS',
    division: 1,
    primaryColor: '#10b981',
    secondaryColor: '#070d1a',
    city: 'City',
    stadium: 'Stadium',
    stadiumCapacity: 40000,
    reputation: rep,
    boardConfidence: 75,
    fanMood: 75,
    transferBudget: 10_000_000,
    wageBudget: 1_000_000,
    cashBalance: 20_000_000,
    tactics: {
      formation: '4-3-3',
      slots: FORMATIONS['4-3-3'].map((t, i) => ({
        slotIndex: i,
        position: t.position,
        x: t.x,
        y: t.y,
        playerId: null,
        role: t.defaultRole,
        duty: t.defaultDuty,
        instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
      })),
      benchIds: [],
      teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS },
      familiarity: 75,
    },
  } as unknown as Club;
}

describe('23 Formations & 20 Philosophies Catalog Integrity', () => {
  it('contains exactly 23 valid unique formations with 11 slots and 1 GK each', () => {
    const keys = Object.keys(FORMATIONS) as FormationId[];
    expect(keys.length).toBe(23);
    expect(ALL_FORMATION_IDS.length).toBe(23);
    expect(new Set(ALL_FORMATION_IDS).size).toBe(23);

    for (const fid of ALL_FORMATION_IDS) {
      const slots = FORMATIONS[fid];
      expect(slots.length).toBe(11);
      expect(slots.filter((s) => s.position === 'GK').length).toBe(1);
      for (const s of slots) {
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x).toBeLessThanOrEqual(100);
        expect(s.y).toBeGreaterThanOrEqual(0);
        expect(s.y).toBeLessThanOrEqual(100);
        expect(ROLES_BY_POSITION[s.position]).toContain(s.defaultRole);
      }
    }
  });

  it('contains exactly 20 philosophies with valid 11-slot roleBlueprint matching recommendedFormation', () => {
    expect(TACTICAL_PHILOSOPHIES.length).toBe(20);
    const allCat = PHILOSOPHY_CATEGORIES.find((c) => c.id === 'ALL');
    expect(allCat?.labelId).toContain('20');
    expect(allCat?.labelEn).toContain('20');

    const ids = new Set<string>();
    for (const phil of TACTICAL_PHILOSOPHIES) {
      expect(ids.has(phil.id)).toBe(false);
      ids.add(phil.id);
      const tpl = FORMATIONS[phil.recommendedFormation];
      expect(tpl).toBeDefined();
      expect(phil.roleBlueprint.length).toBe(11);
      phil.roleBlueprint.forEach((bp, idx) => {
        expect(ROLES_BY_POSITION[tpl[idx].position]).toContain(bp.role);
      });
      for (const v of Object.values(phil.dna)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('6-Preset Quick-Pick Starting XI & Balanced Bench', () => {
  const buildRichSquad = (): Player[] => {
    const positions: Position[] = ['GK', 'GK', 'LB', 'LB', 'CB', 'CB', 'CB', 'CB', 'RB', 'RB', 'DM', 'CM', 'CM', 'CM', 'AM', 'LW', 'LW', 'RW', 'RW', 'ST', 'ST', 'ST'];
    return positions.map((pos, idx) => {
      const isYoung = idx % 2 === 1;
      const isStar = idx % 3 === 0;
      return makePlayer(`p_${idx}`, pos, {
        age: isYoung ? 19 : 29,
        ca: isStar ? 84 : isYoung ? 68 : 76,
        dynamicPa: isYoung ? 88 : 76,
        fitness: isStar ? 70 : isYoung ? 98 : 92,
        sharpness: isStar ? 88 : 80,
        morale: idx % 4 === 0 ? 92 : 70,
        isForeign: idx >= 15,
        internationalCaps: isYoung ? 0 : 28,
        consecutiveStarts: isStar ? 5 : 0,
        recentAppearanceWindow: isStar ? [1, 1, 1, 1, 1] : [0, 0, 0, 0, 0],
        injuryDays: idx === 1 ? 5 : 0, // 2nd GK injured
        suspendedMatches: idx === 2 ? 1 : 0, // 1st LB suspended
        onInternationalDuty: idx === 19, // 1st ST on intl duty
        seasonStats: {
          apps: isStar ? 22 : 4,
          goals: idx % 4 === 0 ? 9 : 1,
          assists: idx % 4 === 0 ? 5 : 0,
          xG: 3,
          xA: 2,
          passesCompleted: 120,
          passesAttempted: 140,
          tacklesWon: 12,
          cleanSheets: 3,
          yellowCards: 1,
          redCards: 0,
          ratingSum: idx % 4 === 0 ? 82 : 66,
          ratingCount: 10,
        },
        attributes: {
          ...makePlayer('tmp', pos).attributes,
          strength: idx === 4 ? 19 : 12,
          crossing: idx === 4 ? 18 : 11,
          workRate: idx === 4 ? 17 : 12,
          composure: isYoung ? 10 : 17,
          decisions: isYoung ? 10 : 17,
        },
      });
    });
  };

  it('excludes injured/suspended/intl players, has zero XI/bench overlap, and enforces foreign cap', () => {
    const squad = buildRichSquad();
    const baseSlots = FORMATIONS['4-3-3'].map((t, i) => ({
      slotIndex: i,
      position: t.position,
      x: t.x,
      y: t.y,
      playerId: null,
      role: t.defaultRole,
      duty: t.defaultDuty,
      instructions: { ...DEFAULT_PLAYER_INSTRUCTIONS },
    }));

    const modes = ['BEST_XI', 'ROTATION', 'YOUTH', 'MOST_FIT', 'IN_FORM', 'EXPERIENCED'] as const;
    for (const mode of modes) {
      const res = pickLineupByPreset(mode, '4-3-3', baseSlots, squad, 3, 9);
      const xiIds = res.slots.map((s) => s.playerId).filter((id): id is string => Boolean(id));
      expect(xiIds.length).toBe(11);
      expect(new Set(xiIds).size).toBe(11);
      expect(xiIds).not.toContain('p_1'); // injured GK
      expect(xiIds).not.toContain('p_2'); // suspended LB
      expect(xiIds).not.toContain('p_19'); // intl ST
      expect(res.stats.foreignCount).toBeLessThanOrEqual(3);
      for (const bId of res.benchIds) {
        expect(xiIds).not.toContain(bId);
      }
    }

    const youth = pickLineupByPreset('YOUTH', '4-3-3', baseSlots, squad, 11, 9);
    const exp = pickLineupByPreset('EXPERIENCED', '4-3-3', baseSlots, squad, 11, 9);
    const fit = pickLineupByPreset('MOST_FIT', '4-3-3', baseSlots, squad, 11, 9);
    const rot = pickLineupByPreset('ROTATION', '4-3-3', baseSlots, squad, 11, 9);
    const best = pickLineupByPreset('BEST_XI', '4-3-3', baseSlots, squad, 11, 9);

    expect(youth.stats.avgAge).toBeLessThan(exp.stats.avgAge);
    expect(fit.stats.avgFitness).toBeGreaterThanOrEqual(best.stats.avgFitness);
    expect(rot.stats.avgFitness).toBeGreaterThanOrEqual(best.stats.avgFitness);
    expect(suggestLongThrowTaker(squad)?.id).toBe('p_4');
  });
});

describe('Tactical Impact Preview & Match 2D Modifiers', () => {
  it('measurably increases stamina drain, foul risk, and offside risk under aggressive pressing', () => {
    const calm = computeMatch2DInstructionModifiers({
      pressing: 'Low',
      tempo: 'Lower',
      getStuckIn: false,
      offsideTrap: false,
      defensiveLine: 'Low',
      possessionRetention: 'High',
      buildUpStructure: 'BackThree',
    });
    const aggressive = computeMatch2DInstructionModifiers({
      pressing: 'Urgent',
      tempo: 'Much Higher',
      getStuckIn: true,
      offsideTrap: true,
      defensiveLine: 'High',
      transitionBehavior: 'CounterPressHold',
      pressingTrigger: 'CenterBacks',
      possessionRetention: 'Low',
      buildUpStructure: 'DirectSkip',
    });

    expect(aggressive.staminaDrainMul).toBeGreaterThan(calm.staminaDrainMul);
    expect(aggressive.foulRiskMul).toBeGreaterThan(calm.foulRiskMul);
    expect(aggressive.offsideBacklineRisk).toBeGreaterThan(calm.offsideBacklineRisk);
    expect(aggressive.offsideTrapBonus).toBeGreaterThan(calm.offsideTrapBonus);

    const calmProfile = computeTacticalImpactProfile({
      teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS, possessionRetention: 'High', buildUpStructure: 'BackThree', directness: 'Shorter' },
      slots: [],
    });
    const directProfile = computeTacticalImpactProfile({
      teamInstructions: { ...DEFAULT_TEAM_INSTRUCTIONS, possessionRetention: 'Low', buildUpStructure: 'DirectSkip', directness: 'More Direct' },
      slots: [],
    });
    expect(calmProfile.controlBias).toBeGreaterThan(directProfile.controlBias);
  });
});

describe('Real-World FIFA-Free & Anti-Clash Calendar (All Leagues & Seasons 1–3)', () => {
  it('schedules zero league, domestic cup, or UCL/UEL matches inside FIFA breaks and keeps >= 3 day gaps', () => {
    const clubsMap: Record<string, Club> = {};
    const engClubs: Club[] = [];
    for (let i = 0; i < 20; i++) {
      const c = makeClub(`eng_${i}`, 'ENG', 'EUROPE', 90 - i);
      clubsMap[c.id] = c;
      engClubs.push(c);
    }
    for (let i = 0; i < 20; i++) {
      const c = makeClub(`esp_${i}`, 'ESP', 'EUROPE', 89 - i);
      clubsMap[c.id] = c;
    }

    for (const season of [1, 2, 3]) {
      const kickoff = snapToNextWeekdayISO(`${2025 + season}-08-08`, 6);
      expect(new Date(`${kickoff}T00:00:00Z`).getUTCDay()).toBe(6);

      const leagueFixtures = generateLeagueFixturesForClubSet(
        engClubs,
        season,
        kickoff,
        'LIGA_1',
        'NATIONAL',
        'ENG_PREMIER' as any,
        'ENG',
      );
      expect(leagueFixtures.length).toBeGreaterThan(0);

      for (const f of leagueFixtures) {
        expect(getFifaBreakForDate(f.date)).toBeNull();
        expect(new Date(`${f.date}T00:00:00Z`).getUTCDay()).toBe(6);
      }

      const cups = generateGlobalSeasonCups(clubsMap, season, kickoff, 'eng_0', leagueFixtures);
      const ucl = cups.EURO_CHAMPIONS!;
      const domCup = cups.DOMESTIC_CUP!;
      expect(ucl).toBeDefined();
      expect(domCup).toBeDefined();

      // UCL league phase must fall strictly between September and January, non-FIFA, Tuesday
      const uclLp = ucl.matches.filter((m) => m.round === 'LEAGUE_PHASE');
      expect(uclLp.length).toBeGreaterThan(0);
      for (const m of uclLp) {
        expect(getFifaBreakForDate(m.date)).toBeNull();
        const month = Number(m.date.split('-')[1]);
        expect([9, 10, 11, 12, 1]).toContain(month);
        expect(new Date(`${m.date}T00:00:00Z`).getUTCDay()).toBe(2);
      }

      // Domestic cup matches must be non-FIFA and never share a date with UCL matches for the same club
      for (const m of domCup.matches) {
        expect(getFifaBreakForDate(m.date)).toBeNull();
      }

      // Per-club gap >= MIN_FIXTURE_GAP_DAYS across league + all non-national-team cups
      const datesByClub = new Map<string, number[]>();
      const push = (cid: string, iso: string) => {
        const day = Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
        const arr = datesByClub.get(cid) ?? [];
        arr.push(day);
        datesByClub.set(cid, arr);
      };
      for (const f of leagueFixtures) {
        push(f.homeClubId, f.date);
        push(f.awayClubId, f.date);
      }
      for (const cup of Object.values(cups)) {
        if (!cup || cup.isNationalTeams) continue;
        for (const m of cup.matches) {
          push(m.homeClubId, m.date);
          push(m.awayClubId, m.date);
        }
      }
      for (const days of datesByClub.values()) {
        days.sort((a, b) => a - b);
        for (let i = 1; i < days.length; i++) {
          expect(days[i] - days[i - 1]).toBeGreaterThanOrEqual(MIN_FIXTURE_GAP_DAYS);
        }
      }
    }
  });
});
