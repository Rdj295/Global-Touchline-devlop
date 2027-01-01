import {
  FormationId,
  Player,
  PlayerRole,
  PlayerTacticalSlot,
  TacticsConfig,
  TeamInstructions,
} from '../types/game';
import {
  DEFAULT_PLAYER_INSTRUCTIONS,
  DEFAULT_TEAM_INSTRUCTIONS,
  FORMATIONS,
  getPositionSuitability,
} from '../data/formations';

export type QuickPickPresetId =
  | 'BEST_XI'
  | 'ROTATION'
  | 'YOUTH'
  | 'MOST_FIT'
  | 'IN_FORM'
  | 'EXPERIENCED';

export interface QuickPickPresetMeta {
  id: QuickPickPresetId;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  accentClass: string;
}

export const QUICK_PICK_PRESETS: QuickPickPresetMeta[] = [
  {
    id: 'BEST_XI',
    labelId: 'XI Terbaik',
    labelEn: 'Best XI',
    descId: 'OVR, kecocokan posisi, dan peran taktik paling optimal.',
    descEn: 'Highest OVR, natural positional fit, and role suitability.',
    accentClass: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  },
  {
    id: 'ROTATION',
    labelId: 'Rotasi Skuad',
    labelEn: 'Rotation',
    descId: 'Prioritas pemain segar dengan menit & starter beruntun rendah.',
    descEn: 'Prioritizes fresh legs with fewer starts and lower fatigue.',
    accentClass: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  },
  {
    id: 'YOUTH',
    labelId: 'Pemain Muda / U-21',
    labelEn: 'Youth / U-21',
    descId: 'Mengutamakan usia <= 21 tahun, potensi tinggi, dan talenta muda.',
    descEn: 'Favors U-21 prospects, high dynamic PA, and developing talent.',
    accentClass: 'text-cyan-300 border-cyan-500/40 bg-cyan-500/10',
  },
  {
    id: 'MOST_FIT',
    labelId: 'Paling Bugar',
    labelEn: 'Most Fit',
    descId: 'Kondisi fisik, ketajaman, dan daya tahan tertinggi hari ini.',
    descEn: 'Peak fitness, match sharpness, and stamina resilience.',
    accentClass: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  },
  {
    id: 'IN_FORM',
    labelId: 'Performa Terbaik',
    labelEn: 'In-Form',
    descId: 'Rating laga terbaru, kontribusi gol/assist, dan moral terbaik.',
    descEn: 'Best average rating, recent output, and current morale.',
    accentClass: 'text-violet-300 border-violet-500/40 bg-violet-500/10',
  },
  {
    id: 'EXPERIENCED',
    labelId: 'Berpengalaman',
    labelEn: 'Experienced',
    descId: 'Usia matang, caps timnas, ketenangan, dan keputusan taktis.',
    descEn: 'Mature leaders with international caps and high composure.',
    accentClass: 'text-rose-300 border-rose-500/40 bg-rose-500/10',
  },
];

export interface QuickPickStats {
  changesCount: number;
  avgCa: number;
  avgAge: number;
  avgFitness: number;
  u21Count: number;
  foreignCount: number;
  usedAcademyCount: number;
}

export interface QuickPickResult {
  mode: QuickPickPresetId;
  slots: PlayerTacticalSlot[];
  benchIds: string[];
  stats: QuickPickStats;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function isPlayerUnavailable(p: Player): boolean {
  return (
    (p.injuryDays ?? 0) > 0 ||
    (p.concussionProtocolDays ?? 0) > 0 ||
    (p.suspendedMatches ?? 0) > 0 ||
    Boolean(p.onInternationalDuty)
  );
}

function getLineBucket(pos: Player['position']): 'GK' | 'DEF' | 'MID' | 'FWD' {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'DM' || pos === 'CM' || pos === 'AM') return 'MID';
  return 'FWD';
}

function getRecentStartLoad(p: Player): number {
  const win = Array.isArray(p.recentAppearanceWindow) ? p.recentAppearanceWindow : [];
  if (win.length === 0) return 0;
  return win.reduce((s, v) => s + (v ? 1 : 0), 0) / win.length; // 0..1
}

function getAvgRating(p: Player): number {
  const count = p.seasonStats?.ratingCount ?? 0;
  if (count <= 0) return 6.6;
  return clamp((p.seasonStats?.ratingSum ?? 0) / count, 4.5, 9.5);
}

function getLongThrowScore(p: Player): number {
  const attrs = p.attributes;
  const posBonus =
    p.position === 'LB' || p.position === 'RB'
      ? 1.8
      : p.position === 'CB'
      ? 0.9
      : 0;
  return attrs.strength * 0.45 + attrs.crossing * 0.35 + attrs.workRate * 0.2 + posBonus;
}

/**
 * Recommends the best long-throw taker using real PlayerAttributes
 * (strength, crossing, workRate + positional suitability for throw-in spots).
 */
export function suggestLongThrowTaker(players: Player[]): Player | null {
  const outfield = players.filter((p) => p.position !== 'GK' && !isPlayerUnavailable(p));
  if (outfield.length === 0) return null;
  let best = outfield[0];
  let bestScore = getLongThrowScore(best);
  for (let i = 1; i < outfield.length; i++) {
    const s = getLongThrowScore(outfield[i]);
    if (s > bestScore) {
      best = outfield[i];
      bestScore = s;
    }
  }
  return best;
}

function scorePlayerForPreset(
  p: Player,
  slotIdx: number,
  slotPos: Player['position'],
  mode: QuickPickPresetId,
): number {
  const posFit = getPositionSuitability(p.position, p.secondaryPositions, slotPos);
  const naturalBonus = p.position === slotPos ? 1.06 : 1.0;
  const fitness = clamp(p.fitness ?? 85, 0, 100);
  const sharpness = clamp(p.sharpness ?? 75, 0, 100);
  const morale = clamp(p.morale ?? 72, 0, 100);
  const isSenior = !p.isAcademy && !p.isGreyTrialist;

  const baseQuality = p.ca * posFit * naturalBonus;

  switch (mode) {
    case 'ROTATION': {
      const apps = p.seasonStats?.apps ?? 0;
      const cons = p.consecutiveStarts ?? 0;
      const recentLoad = getRecentStartLoad(p);
      // Strongly reward fresh players with low consecutive starts & lower appearances
      const restBonus =
        Math.max(0, 5 - cons) * 6.5 +
        (1 - recentLoad) * 18 +
        Math.max(0, 18 - apps) * 1.1;
      const fatiguePenalty = fitness < 78 ? (78 - fitness) * 0.9 : 0;
      const fitBonus = (fitness - 70) * 0.45 + (sharpness - 60) * 0.12;
      const floorPenalty = p.ca < 48 ? (48 - p.ca) * 1.2 : 0;
      return (
        baseQuality * 0.62 +
        restBonus +
        fitBonus -
        fatiguePenalty -
        floorPenalty +
        (isSenior ? 6 : 0)
      );
    }

    case 'YOUTH': {
      const age = p.age ?? 24;
      const pa = p.dynamicPa ?? p.ca;
      const ageScore =
        age <= 19 ? 46 : age === 20 ? 41 : age === 21 ? 36 : age === 22 ? 22 : age === 23 ? 10 : Math.max(-28, (24 - age) * 4);
      const potentialScore = pa * 0.36 + Math.max(0, pa - p.ca) * 0.42;
      const fitFactor = fitness < 60 ? 0.82 : 0.94 + (fitness / 100) * 0.08;
      return (baseQuality * 0.56 + potentialScore + ageScore) * fitFactor;
    }

    case 'MOST_FIT': {
      const natFit = clamp(p.naturalFitness ?? 12, 1, 20);
      const cons = p.consecutiveStarts ?? 0;
      const staminaAttr = clamp(p.attributes.stamina ?? 12, 1, 20);
      const readiness =
        fitness * 0.92 +
        sharpness * 0.36 +
        natFit * 1.1 +
        staminaAttr * 0.7 -
        Math.min(18, cons * 3);
      return readiness + baseQuality * 0.38 + (isSenior ? 5 : 0);
    }

    case 'IN_FORM': {
      const avgRating = getAvgRating(p);
      const apps = Math.max(1, p.seasonStats?.apps ?? 0);
      const output = ((p.seasonStats?.goals ?? 0) + (p.seasonStats?.assists ?? 0)) / apps;
      const formScore = (avgRating - 6.0) * 28 + Math.min(18, output * 18) + (morale - 65) * 0.32 + (sharpness - 65) * 0.18;
      const fitPenalty = fitness < 68 ? (68 - fitness) * 0.55 : 0;
      return baseQuality * 0.68 + formScore - fitPenalty + (isSenior ? 6 : 0);
    }

    case 'EXPERIENCED': {
      const age = p.age ?? 24;
      const expAgeScore =
        age >= 30 ? 32 : age >= 28 ? 29 : age >= 26 ? 24 : age >= 24 ? 12 : Math.max(-12, (age - 24) * 4);
      const caps = Math.min(22, (p.internationalCaps ?? 0) * 0.65);
      const mentalScore =
        p.attributes.composure * 0.9 +
        p.attributes.decisions * 0.85 +
        p.attributes.determination * 0.65;
      const fitPenalty = fitness < 62 ? (62 - fitness) * 0.6 : 0;
      return baseQuality * 0.64 + expAgeScore + caps + mentalScore - fitPenalty + (isSenior ? 8 : 0);
    }

    case 'BEST_XI':
    default: {
      const condFactor = fitness < 60 ? 0.72 : fitness < 72 ? 0.86 : 0.91 + (fitness / 100) * 0.09;
      return baseQuality * condFactor + (isSenior ? 14 : 0) + (slotIdx === 0 && p.position === 'GK' ? 12 : 0);
    }
  }
}

function buildPresetBalancedBench(
  pool: Player[],
  usedXI: Set<string>,
  mode: QuickPickPresetId,
  maxBench = 9,
): string[] {
  const candidates = pool.filter((p) => !usedXI.has(p.id) && !isPlayerUnavailable(p));
  const scoreBench = (p: Player) =>
    scorePlayerForPreset(p, 5, p.position, mode);

  const sorted = [...candidates].sort((a, b) => scoreBench(b) - scoreBench(a));
  const picked: string[] = [];
  const added = new Set<string>();

  const takeOne = (bucket: 'GK' | 'DEF' | 'MID' | 'FWD') => {
    const match = sorted.find((p) => !added.has(p.id) && getLineBucket(p.position) === bucket);
    if (match && picked.length < maxBench) {
      picked.push(match.id);
      added.add(match.id);
    }
  };

  // Balanced cover: 1 GK, 2 DEF, 3 MID, 2 FWD, then fill remaining by preset score
  takeOne('GK');
  takeOne('DEF');
  takeOne('DEF');
  takeOne('MID');
  takeOne('MID');
  takeOne('MID');
  takeOne('FWD');
  takeOne('FWD');

  for (const p of sorted) {
    if (picked.length >= maxBench) break;
    if (!added.has(p.id)) {
      picked.push(p.id);
      added.add(p.id);
    }
  }
  return picked;
}

/**
 * Selects Starting XI + balanced Bench according to any of the 6 Quick-Pick presets.
 * - Strictly excludes injured, concussion, suspended, and international-duty players.
 * - Guarantees zero overlap/duplicates between XI and Bench.
 * - Enforces league foreign player quota via min-regret domestic swaps.
 */
export function pickLineupByPreset(
  mode: QuickPickPresetId,
  formation: FormationId,
  currentSlots: PlayerTacticalSlot[],
  squadPlayers: Player[],
  maxForeignXI = 11,
  maxBench = 9,
): QuickPickResult {
  const slotTemplates = FORMATIONS[formation] ?? FORMATIONS['4-2-3-1'];
  const isSenior = (p: Player) => !p.isAcademy && !p.isGreyTrialist;
  const isSelectable = (p: Player) =>
    isSenior(p) || Boolean(p.fastTrackSenior) || Boolean(p.isEmergencyCallUp);

  const eligibleSeniors = squadPlayers.filter((p) => isSenior(p) && !isPlayerUnavailable(p));
  const eligibleAcademy = squadPlayers.filter((p) => !isSenior(p) && isSelectable(p) && !isPlayerUnavailable(p));
  // In YOUTH mode, allow already-promoted/fast-tracked youth alongside senior U-21s first;
  // fallback to remaining eligible academy only when needed so validation remains clean.
  const primaryPool = mode === 'YOUTH' ? [...eligibleSeniors, ...eligibleAcademy] : eligibleSeniors;
  const fallbackPool = eligibleAcademy;

  const prevIds = new Set(
    currentSlots.map((s) => s.playerId).filter((id): id is string => Boolean(id)),
  );

  const slotFillOrder = slotTemplates
    .map((tpl, idx) => ({
      idx,
      pos: tpl.position,
      naturalCount: primaryPool.filter((p) => p.position === tpl.position).length,
    }))
    .sort((a, b) => {
      if (a.pos === 'GK' && b.pos !== 'GK') return -1;
      if (b.pos === 'GK' && a.pos !== 'GK') return 1;
      return a.naturalCount - b.naturalCount || a.idx - b.idx;
    });

  const used = new Set<string>();
  const picked: Array<Player | null> = slotTemplates.map(() => null);

  const pickBest = (pool: Player[], slotIdx: number, slotPos: Player['position']): Player | null => {
    let best: Player | null = null;
    let bestScore = -Infinity;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      const sc = scorePlayerForPreset(p, slotIdx, slotPos, mode);
      if (sc > bestScore) {
        bestScore = sc;
        best = p;
      }
    }
    return best;
  };

  for (const { idx, pos } of slotFillOrder) {
    let chosen: Player | null = null;
    if (pos === 'GK') {
      chosen =
        pickBest(primaryPool.filter((p) => p.position === 'GK'), idx, 'GK') ??
        pickBest(fallbackPool.filter((p) => p.position === 'GK'), idx, 'GK');
    }
    if (!chosen) chosen = pickBest(primaryPool, idx, pos);
    if (!chosen) chosen = pickBest(fallbackPool, idx, pos);
    if (chosen) {
      used.add(chosen.id);
      picked[idx] = chosen;
    }
  }

  // Enforce league Starting XI foreign player cap cleanly
  const safeCap = Math.max(0, Math.min(11, Math.floor(maxForeignXI)));
  const countsAsSeniorForeign = (p: Player | null | undefined) =>
    Boolean(p && p.isForeign && !p.isEmergencyCallUp && !p.isAcademy);

  if (safeCap < 11) {
    let foreignIndices = picked
      .map((p, idx) => (countsAsSeniorForeign(p) ? idx : -1))
      .filter((idx) => idx >= 0);
    let guard = 0;
    while (foreignIndices.length > safeCap && guard < 24) {
      guard++;
      const domPrimary = primaryPool.filter((p) => !used.has(p.id) && !countsAsSeniorForeign(p));
      const domFallback = fallbackPool.filter((p) => !used.has(p.id) && !countsAsSeniorForeign(p));
      const domPool = domPrimary.length > 0 ? domPrimary : domFallback;
      if (domPool.length === 0) break;

      let bestSlot = -1;
      let bestRep: Player | null = null;
      let smallestDrop = Infinity;
      for (const sIdx of foreignIndices) {
        const slotPos = slotTemplates[sIdx].position;
        const curScore = scorePlayerForPreset(picked[sIdx]!, sIdx, slotPos, mode);
        const topDom = pickBest(domPool, sIdx, slotPos);
        if (!topDom) continue;
        const drop = curScore - scorePlayerForPreset(topDom, sIdx, slotPos, mode);
        if (drop < smallestDrop) {
          smallestDrop = drop;
          bestSlot = sIdx;
          bestRep = topDom;
        }
      }
      if (bestSlot < 0 || !bestRep) break;
      used.delete(picked[bestSlot]!.id);
      used.add(bestRep.id);
      picked[bestSlot] = bestRep;
      foreignIndices = picked
        .map((p, idx) => (countsAsSeniorForeign(p) ? idx : -1))
        .filter((idx) => idx >= 0);
    }
  }

  const nextSlots: PlayerTacticalSlot[] = slotTemplates.map((tpl, idx) => {
    const existing = currentSlots[idx];
    const preserveMeta = Boolean(existing && existing.position === tpl.position);
    return {
      slotIndex: idx,
      position: tpl.position,
      x: tpl.x,
      y: tpl.y,
      role: preserveMeta ? existing!.role : (tpl.defaultRole as PlayerRole),
      duty: preserveMeta ? existing!.duty : tpl.defaultDuty,
      playerId: picked[idx]?.id ?? null,
      instructions: preserveMeta
        ? { ...DEFAULT_PLAYER_INSTRUCTIONS, ...(existing!.instructions ?? {}) }
        : { ...DEFAULT_PLAYER_INSTRUCTIONS },
      ...(preserveMeta && existing?.phaseCoords ? { phaseCoords: existing.phaseCoords } : {}),
    };
  });

  const benchIds = buildPresetBalancedBench(
    [...eligibleSeniors, ...eligibleAcademy],
    used,
    mode,
    maxBench,
  );

  const selected = picked.filter((p): p is Player => Boolean(p));
  const n = Math.max(1, selected.length);
  const nextIds = new Set(selected.map((p) => p.id));
  let changesCount = 0;
  for (const id of nextIds) {
    if (!prevIds.has(id)) changesCount++;
  }

  return {
    mode,
    slots: nextSlots,
    benchIds,
    stats: {
      changesCount,
      avgCa: Math.round(selected.reduce((s, p) => s + p.ca, 0) / n),
      avgAge: Number((selected.reduce((s, p) => s + p.age, 0) / n).toFixed(1)),
      avgFitness: Math.round(selected.reduce((s, p) => s + (p.fitness ?? 85), 0) / n),
      u21Count: selected.filter((p) => p.age <= 21).length,
      foreignCount: selected.filter((p) => countsAsSeniorForeign(p)).length,
      usedAcademyCount: selected.filter((p) => p.isAcademy).length,
    },
  };
}

export interface Match2DInstructionModifiers {
  // Build-up & possession
  buildUpDropDepth: number; // extra depth factor for build-up shape
  shortPassBias: number; // -0.25..+0.30
  directPassBias: number; // -0.20..+0.30
  retentionRecycleBonus: number; // 0..0.28
  // Transitions & pressing
  counterPressDurationMul: number; // 0.7..1.45
  regroupSpeedMul: number; // 0.85..1.35
  pressTriggerAggression: number; // 0.8..1.35
  compactnessWidthMul: number; // 0.76..1.18
  // Physical & psychological risks
  staminaDrainMul: number; // 0.84..1.38
  foulRiskMul: number; // 0.78..1.55
  offsideTrapBonus: number; // 0..0.28
  offsideBacklineRisk: number; // 0..0.35
}

/**
 * Shared modifier model consumed by both the Tactics UI Impact Preview
 * and the live Match 2D engine so preview numbers match real pitch behavior.
 */
export function computeMatch2DInstructionModifiers(
  tiInput?: Partial<TeamInstructions> | null,
): Match2DInstructionModifiers {
  const ti: TeamInstructions = {
    ...DEFAULT_TEAM_INSTRUCTIONS,
    ...(tiInput ?? {}),
  };

  const buildUp = ti.buildUpStructure ?? 'BackTwoPivot';
  const retention = ti.possessionRetention ?? 'Balanced';
  const transition = ti.transitionBehavior ?? (ti.counterPress ? 'CounterPressHold' : ti.counterAttack ? 'FastCounter' : ti.regroup ? 'ImmediateRegroup' : 'ControlledBuild');
  const trigger = ti.pressingTrigger ?? 'Balanced';
  const compact = ti.defensiveCompactness ?? 'Standard';

  let shortPassBias = ti.directness === 'Shorter' ? 0.16 : ti.directness === 'More Direct' ? -0.14 : 0;
  let directPassBias = ti.directness === 'More Direct' ? 0.18 : ti.directness === 'Shorter' ? -0.12 : 0;
  let retentionRecycleBonus = 0.08;
  let buildUpDropDepth = 0;

  if (buildUp === 'BackThree') {
    buildUpDropDepth = 4.2;
    shortPassBias += 0.08;
  } else if (buildUp === 'DirectSkip') {
    buildUpDropDepth = -3.0;
    directPassBias += 0.16;
    shortPassBias -= 0.1;
  } else {
    buildUpDropDepth = 1.6;
  }

  if (retention === 'High') {
    retentionRecycleBonus = 0.24;
    shortPassBias += 0.12;
  } else if (retention === 'Low') {
    retentionRecycleBonus = 0.0;
    directPassBias += 0.12;
  }

  let counterPressDurationMul = ti.counterPress ? 1.18 : 0.88;
  let regroupSpeedMul = ti.regroup ? 1.18 : 0.96;
  if (transition === 'CounterPressHold') {
    counterPressDurationMul = 1.38;
    regroupSpeedMul = 0.92;
  } else if (transition === 'FastCounter') {
    directPassBias += 0.1;
    counterPressDurationMul = 0.95;
    regroupSpeedMul = 1.08;
  } else if (transition === 'ImmediateRegroup') {
    counterPressDurationMul = 0.72;
    regroupSpeedMul = 1.32;
  }

  const pressTriggerAggression =
    trigger === 'CenterBacks'
      ? 1.24
      : trigger === 'Fullbacks'
      ? 1.16
      : trigger === 'MidfieldTurn'
      ? 1.12
      : trigger === 'TouchlineTrap'
      ? 1.2
      : 1.0;

  const compactnessWidthMul =
    compact === 'Compact' ? 0.8 : compact === 'Wide' ? 1.15 : 1.0;

  // Physical stamina drain multiplier
  let staminaDrainMul = 1.0;
  if (ti.tempo === 'Much Higher') staminaDrainMul += 0.1;
  else if (ti.tempo === 'Higher') staminaDrainMul += 0.05;
  else if (ti.tempo === 'Lower') staminaDrainMul -= 0.05;
  else if (ti.tempo === 'Much Lower') staminaDrainMul -= 0.09;

  if (ti.pressing === 'Urgent') staminaDrainMul += 0.14;
  else if (ti.pressing === 'High') staminaDrainMul += 0.07;
  else if (ti.pressing === 'Low') staminaDrainMul -= 0.06;

  if (transition === 'CounterPressHold') staminaDrainMul += 0.06;
  else if (transition === 'ImmediateRegroup') staminaDrainMul -= 0.04;
  if (trigger === 'CenterBacks' || trigger === 'TouchlineTrap') staminaDrainMul += 0.04;
  if (ti.defensiveLine === 'High') staminaDrainMul += 0.03;

  // Foul / card risk multiplier
  let foulRiskMul = 1.0;
  if (ti.getStuckIn) foulRiskMul += 0.28;
  if (ti.pressing === 'Urgent') foulRiskMul += 0.16;
  else if (ti.pressing === 'High') foulRiskMul += 0.07;
  else if (ti.pressing === 'Low') foulRiskMul -= 0.08;
  if (transition === 'CounterPressHold') foulRiskMul += 0.08;
  if (trigger === 'MidfieldTurn' || trigger === 'CenterBacks') foulRiskMul += 0.06;
  if (ti.mentality === 'Attacking') foulRiskMul += 0.04;

  // Offside trap bonus & risk
  let offsideTrapBonus = 0;
  let offsideBacklineRisk = 0;
  if (ti.offsideTrap) {
    offsideTrapBonus += ti.defensiveLine === 'High' ? 0.24 : ti.defensiveLine === 'Standard' ? 0.14 : 0.06;
    offsideBacklineRisk += ti.defensiveLine === 'High' ? 0.28 : 0.16;
    if (compact === 'Compact') offsideTrapBonus += 0.04;
    if (compact === 'Wide') offsideBacklineRisk += 0.07;
  } else if (ti.defensiveLine === 'High') {
    offsideBacklineRisk += 0.12;
  }

  return {
    buildUpDropDepth,
    shortPassBias: clamp(shortPassBias, -0.25, 0.3),
    directPassBias: clamp(directPassBias, -0.2, 0.3),
    retentionRecycleBonus: clamp(retentionRecycleBonus, 0, 0.28),
    counterPressDurationMul: clamp(counterPressDurationMul, 0.7, 1.45),
    regroupSpeedMul: clamp(regroupSpeedMul, 0.85, 1.35),
    pressTriggerAggression: clamp(pressTriggerAggression, 0.8, 1.35),
    compactnessWidthMul: clamp(compactnessWidthMul, 0.76, 1.18),
    staminaDrainMul: clamp(staminaDrainMul, 0.84, 1.38),
    foulRiskMul: clamp(foulRiskMul, 0.78, 1.55),
    offsideTrapBonus: clamp(offsideTrapBonus, 0, 0.28),
    offsideBacklineRisk: clamp(offsideBacklineRisk, 0, 0.35),
  };
}

export interface TacticalImpactProfile {
  staminaScore: number; // 0..100
  cardRiskScore: number; // 0..100
  offsideRiskScore: number; // 0..100
  controlBias: number; // -100 (Vertical Transition) .. +100 (Possession Control)
  modifiers: Match2DInstructionModifiers;
  factorsId: string[];
  factorsEn: string[];
}

/**
 * Computes human-readable tactical impact metrics from team & player instructions
 * for live display on the Tactics Board (100% aligned with Match 2D engine).
 */
export function computeTacticalImpactProfile(
  tactics: Pick<TacticsConfig, 'teamInstructions' | 'slots'>,
): TacticalImpactProfile {
  const ti = { ...DEFAULT_TEAM_INSTRUCTIONS, ...(tactics.teamInstructions ?? {}) };
  const slots = Array.isArray(tactics.slots) ? tactics.slots : [];

  const pressCount = slots.filter((s) => s.instructions?.pressMore).length;
  const hardTackleCount = slots.filter((s) => s.instructions?.tackleHarder).length;
  const markTightCount = slots.filter((s) => s.instructions?.markTighter).length;
  const shootMoreCount = slots.filter((s) => s.instructions?.shootMore).length;

  const mods = computeMatch2DInstructionModifiers(ti);
  const staminaWithPlayers = clamp(mods.staminaDrainMul + pressCount * 0.012, 0.84, 1.45);
  const foulWithPlayers = clamp(
    mods.foulRiskMul + hardTackleCount * 0.035 + markTightCount * 0.012,
    0.78,
    1.68,
  );

  const staminaScore = clamp(Math.round(((staminaWithPlayers - 0.8) / 0.62) * 100), 10, 99);
  const cardRiskScore = clamp(Math.round(((foulWithPlayers - 0.72) / 0.9) * 100), 8, 99);
  const offsideRiskScore = clamp(Math.round((mods.offsideBacklineRisk / 0.36) * 100), 5, 99);

  const controlBias = clamp(
    Math.round((mods.shortPassBias + mods.retentionRecycleBonus - mods.directPassBias) * 185 - shootMoreCount * 3),
    -95,
    95,
  );

  const factorsId: string[] = [];
  const factorsEn: string[] = [];
  if (ti.pressing === 'Urgent' || ti.pressing === 'High') {
    factorsId.push(`Pressing ${ti.pressing}`);
    factorsEn.push(`${ti.pressing} Press`);
  }
  if (ti.getStuckIn || hardTackleCount >= 2) {
    factorsId.push('Tekel Keras Aktif');
    factorsEn.push('Hard Tackling');
  }
  if (ti.offsideTrap) {
    factorsId.push('Jebakan Offside');
    factorsEn.push('Offside Trap');
  }
  if (ti.possessionRetention === 'High') {
    factorsId.push('Retensi Tinggi');
    factorsEn.push('High Retention');
  }
  if (ti.buildUpStructure === 'BackThree') {
    factorsId.push('Build-Up 3 Bek');
    factorsEn.push('Back-Three Build-Up');
  } else if (ti.buildUpStructure === 'DirectSkip') {
    factorsId.push('Skip Build-Up');
    factorsEn.push('Direct Skip Build-Up');
  }
  if (ti.transitionBehavior === 'FastCounter') {
    factorsId.push('Transisi Cepat');
    factorsEn.push('Fast Counter');
  } else if (ti.transitionBehavior === 'CounterPressHold') {
    factorsId.push('Counter-Press');
    factorsEn.push('Counter-Press Hold');
  }

  return {
    staminaScore,
    cardRiskScore,
    offsideRiskScore,
    controlBias,
    modifiers: {
      ...mods,
      staminaDrainMul: staminaWithPlayers,
      foulRiskMul: foulWithPlayers,
    },
    factorsId: factorsId.slice(0, 4),
    factorsEn: factorsEn.slice(0, 4),
  };
}
