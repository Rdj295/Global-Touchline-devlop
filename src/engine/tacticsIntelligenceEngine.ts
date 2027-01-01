import type {
  CareerState,
  Club,
  MatchShot,
  OppositionInstruction,
  Player,
  TacticsConfig,
  TeamInstructions,
} from '../types/game';
import { computePhasePositions } from './tacticsEngine';
import { calcLineRatings, getStartingXI } from './preMatchBroadcast';
import { buildOppositionMatchupReport } from './matchdayInsightEngine';

export interface DualShapeMorphVector {
  slotIdx: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
  dist: number;
}

export interface DualShapeSummary {
  inPossLabel: string;
  outPossLabel: string;
  restDefenseCount: number;
  boxPresenceCount: number;
  inCompactness: number;
  outCompactness: number;
  vectors: DualShapeMorphVector[];
}

function inferLineLabel(coords: Array<{ x: number; y: number }>, isOutOfPoss: boolean): string {
  if (coords.length === 0) return '4-4-2';
  const lowCut = isOutOfPoss ? 36 : 38;
  const highCut = isOutOfPoss ? 60 : 66;
  const def = coords.filter((p) => p.y <= lowCut).length;
  const mid = coords.filter((p) => p.y > lowCut && p.y <= highCut).length;
  const att = coords.filter((p) => p.y > highCut).length;
  return `${Math.max(2, def)}-${Math.max(1, mid)}-${Math.max(1, att)}`;
}

function verticalSpread(coords: Array<{ y: number }>): number {
  if (coords.length === 0) return 0;
  const ys = coords.map((p) => p.y);
  return Math.round(Math.max(...ys) - Math.min(...ys));
}

export function computeDualShapeSummary(tactics: TacticsConfig): DualShapeSummary {
  const inPos = computePhasePositions(tactics, 'IN_POSSESSION');
  const outPos = computePhasePositions(tactics, 'OUT_OF_POSSESSION');

  const outfieldIn = inPos.filter((_, i) => tactics.slots[i]?.position !== 'GK');
  const outfieldOut = outPos.filter((_, i) => tactics.slots[i]?.position !== 'GK');

  const vectors: DualShapeMorphVector[] = tactics.slots.map((_, idx) => {
    const inp = inPos[idx] ?? { x: 50, y: 50 };
    const outp = outPos[idx] ?? { x: 50, y: 50 };
    const dist = Math.hypot(inp.x - outp.x, inp.y - outp.y);
    return {
      slotIdx: idx,
      inX: inp.x,
      inY: inp.y,
      outX: outp.x,
      outY: outp.y,
      dist,
    };
  });

  return {
    inPossLabel: inferLineLabel(outfieldIn, false),
    outPossLabel: inferLineLabel(outfieldOut, true),
    restDefenseCount: outfieldIn.filter((p) => p.y <= 38).length,
    boxPresenceCount: outfieldIn.filter((p) => p.y > 66).length,
    inCompactness: verticalSpread(outfieldIn),
    outCompactness: verticalSpread(outfieldOut),
    vectors,
  };
}

export interface OpponentGhostNode {
  playerId: string;
  name: string;
  position: string;
  shirtNumber?: number;
  x: number; // 0..100 on our vertical pitch
  y: number; // 0..100 (mirrored: opponent GK near top ~93, ST ~34)
  isThreat: boolean;
}

export function computeOpponentGhostOverlay(
  oppClub: Club,
  players: Record<string, Player>,
  threatIds: Set<string>,
): OpponentGhostNode[] {
  const outPos = computePhasePositions(oppClub.tactics, 'OUT_OF_POSSESSION');
  return oppClub.tactics.slots
    .map((slot, idx) => {
      const p = slot.playerId ? players[slot.playerId] : undefined;
      const coord = outPos[idx] ?? { x: slot.x, y: slot.y };
      // Mirror horizontally & vertically so opponent faces our attacking goal
      const mx = Math.max(8, Math.min(92, Math.round(100 - coord.x)));
      const my = Math.max(18, Math.min(94, Math.round(100 - coord.y)));
      return {
        playerId: p?.id ?? `opp_slot_${idx}`,
        name: p ? p.name.split(' ').slice(-1)[0] : slot.position,
        position: slot.position,
        shirtNumber: p?.shirtNumber,
        x: mx,
        y: my,
        isThreat: Boolean(p && threatIds.has(p.id)),
      };
    });
}

export interface AssistantCounterPlan {
  id: string;
  titleId: string;
  titleEn: string;
  triggerId: string;
  triggerEn: string;
  changesSummaryId: string;
  changesSummaryEn: string;
  tradeoffId: string;
  tradeoffEn: string;
  instructionPatch: Partial<TeamInstructions>;
  oppositionPreset: Record<string, OppositionInstruction>;
}

const NARROW_FORMATIONS = new Set([
  '4-4-2 Diamond',
  '4-3-2-1',
  '3-5-2',
  '5-3-2',
  '4-2-2-2',
  '4-1-2-1-2 Narrow',
  '4-3-1-2',
  '4-1-3-2',
  '3-4-1-2',
]);

export function buildAssistantCounterPlans(
  userClub: Club,
  oppClub: Club,
  career: CareerState,
): AssistantCounterPlan[] {
  const userXI = getStartingXI(userClub, career.players);
  const oppXI = getStartingXI(oppClub, career.players);
  const matchup = buildOppositionMatchupReport(userClub, oppClub, career);
  const userR = calcLineRatings(userXI);
  const oppR = calcLineRatings(oppXI);

  const avg = (list: Player[], fn: (p: Player) => number, fallback = 12) =>
    list.length === 0 ? fallback : list.reduce((s, p) => s + fn(p), 0) / list.length;

  const oppCBs = oppXI.filter((p) => p.position === 'CB');
  const oppAtts = oppXI.filter(
    (p) => p.position === 'ST' || p.position === 'LW' || p.position === 'RW',
  );
  const oppCbPace = avg(oppCBs, (p) => p.attributes.pace, 12.5);
  const oppAttPace = avg(oppAtts, (p) => p.attributes.pace, 13.0);
  const userStamina = avg(userXI, (p) => p.attributes.stamina, 12.5);

  const baseOi = matchup.counterPreset;
  const plans: AssistantCounterPlan[] = [];

  if (oppCbPace < 12.6) {
    plans.push({
      id: 'exploit_slow_cbs',
      titleId: 'Serang Belakang Bek Lambat',
      titleEn: 'Exploit Slow Centre-Backs',
      triggerId: `Kecepatan CB lawan hanya ${oppCbPace.toFixed(1)} — ruang di belakang terbuka.`,
      triggerEn: `Opp CB pace averages ${oppCbPace.toFixed(1)} — space behind is exposed.`,
      changesSummaryId: 'Umpan Langsung · Tempo Cepat · Counter Attack',
      changesSummaryEn: 'More Direct · Higher Tempo · Counter Attack',
      tradeoffId: 'Penguasaan bola turun & risiko umpan gagal sedikit naik.',
      tradeoffEn: 'Lower possession share and slightly higher turnover rate.',
      instructionPatch: {
        mentality: 'Positive',
        directness: 'More Direct',
        tempo: 'Higher',
        counterAttack: true,
        playOutFromBack: false,
      },
      oppositionPreset: baseOi,
    });
  }

  if (NARROW_FORMATIONS.has(oppClub.tactics.formation)) {
    plans.push({
      id: 'overload_flanks',
      titleId: `Lebarkan Sayap vs ${oppClub.tactics.formation}`,
      titleEn: `Overload Flanks vs ${oppClub.tactics.formation}`,
      triggerId: `Formasi lawan (${oppClub.tactics.formation}) padat di tengah namun tipis di sisi.`,
      triggerEn: `${oppClub.tactics.formation} packs the middle but leaves wide channels open.`,
      changesSummaryId: 'Lebar · Fokus Kedua Sayap · Overlap Aktif',
      changesSummaryEn: 'Wide Shape · Focus Both Flanks · Overlap On',
      tradeoffId: 'Full-back naik tinggi — pastikan DM/CB menjaga transisi.',
      tradeoffEn: 'Full-backs push high — watch wide space on counters.',
      instructionPatch: {
        width: 'Wide',
        attackFocus: 'BothFlanks',
        overlapFlanks: true,
        underlapFlanks: false,
      },
      oppositionPreset: baseOi,
    });
  }

  if (oppAttPace >= 13.8 && oppR.att >= userR.def) {
    plans.push({
      id: 'protect_depth',
      titleId: 'Blok Rapat Anti-Kecepatan',
      titleEn: 'Compact Block vs Pace',
      triggerId: `Penyerang lawan cepat (avg pace ${oppAttPace.toFixed(1)}) dan mengancam garis tinggi.`,
      triggerEn: `Fast opp attackers (avg pace ${oppAttPace.toFixed(1)}) threaten high lines.`,
      changesSummaryId: 'Garis Dalam · Pressing Normal · Regroup · Counter',
      changesSummaryEn: 'Low Line · Standard Press · Regroup · Counter',
      tradeoffId: 'Biarkan lawan pegang bola di area aman lebih lama.',
      tradeoffEn: 'Concedes more sterile possession in front of your block.',
      instructionPatch: {
        mentality: 'Defensive',
        defensiveLine: 'Low',
        lineOfEngagement: 'Low',
        pressing: 'Standard',
        offsideTrap: false,
        regroup: true,
        counterPress: false,
        counterAttack: true,
      },
      oppositionPreset: baseOi,
    });
  }

  if (userR.mid >= oppR.mid + 2) {
    plans.push({
      id: 'control_midfield',
      titleId: 'Dominasi Poros Tengah',
      titleEn: 'Control the Midfield',
      triggerId: `Lini tengah Anda unggul (${userR.mid} vs ${oppR.mid}) — dikte tempo laga.`,
      triggerEn: `Midfield edge (${userR.mid} vs ${oppR.mid}) lets you dictate rhythm.`,
      changesSummaryId: 'Positif · Umpan Pendek · Build-Up · Press Tinggi',
      changesSummaryEn: 'Positive · Shorter · Play Out · High Press',
      tradeoffId: 'Butuh kesabaran menghadapi blok rendah lawan.',
      tradeoffEn: 'Requires patience against stubborn deep blocks.',
      instructionPatch: {
        mentality: 'Positive',
        directness: 'Shorter',
        playOutFromBack: true,
        workBallIntoBox: true,
        pressing: 'High',
        attackFocus: 'Center',
      },
      oppositionPreset: baseOi,
    });
  }

  if (plans.length < 2) {
    plans.push({
      id: 'high_press_trap',
      titleId: userStamina >= 12.2 ? 'Gegenpress Agresif' : 'Pressing Terukur',
      titleEn: userStamina >= 12.2 ? 'Aggressive Gegenpress' : 'Measured High Press',
      triggerId: `Paksa kesalahan lawan sejak build-up pertama dengan intensitas terkoordinasi.`,
      triggerEn: `Disrupt opponent build-up early with coordinated pressing triggers.`,
      changesSummaryId:
        userStamina >= 12.2
          ? 'Menyerang · Garis Tinggi · Pressing Mendesak · Counter-Press'
          : 'Seimbang · Garis Normal · Pressing Tinggi',
      changesSummaryEn:
        userStamina >= 12.2
          ? 'Attacking · High Line · Urgent Press · Counter-Press'
          : 'Balanced · Standard Line · High Press',
      tradeoffId:
        userStamina >= 12.2
          ? 'Konsumsi stamina tinggi setelah menit ke-65.'
          : 'Celah di antara gelandang jika tekanan terlambat.',
      tradeoffEn:
        userStamina >= 12.2
          ? 'Heavy stamina drain after minute 65.'
          : 'Midfield gaps open if the press arrives late.',
      instructionPatch:
        userStamina >= 12.2
          ? {
              mentality: 'Attacking',
              defensiveLine: 'High',
              pressing: 'Urgent',
              counterPress: true,
              regroup: false,
            }
          : {
              mentality: 'Balanced',
              defensiveLine: 'Standard',
              pressing: 'High',
              counterPress: true,
            },
      oppositionPreset: baseOi,
    });
  }

  if (plans.length < 3) {
    plans.push({
      id: 'balanced_counter',
      titleId: 'Transisi Cepat & Disiplin',
      titleEn: 'Disciplined Counter Transition',
      triggerId: `Jaga jarak antarlini rapat saat menghadapi ${oppClub.shortName}.`,
      triggerEn: `Keep compact lines and spring vertical breaks against ${oppClub.shortName}.`,
      changesSummaryId: 'Seimbang · Garis Normal · Lebar Seimbang · Counter',
      changesSummaryEn: 'Balanced · Standard Line · Balanced Width · Counter',
      tradeoffId: 'Risiko minim namun tempo awal lebih konservatif.',
      tradeoffEn: 'Low defensive risk with a calmer opening tempo.',
      instructionPatch: {
        mentality: 'Balanced',
        defensiveLine: 'Standard',
        width: 'Balanced',
        directness: 'Standard',
        counterAttack: true,
        regroup: true,
        counterPress: false,
      },
      oppositionPreset: baseOi,
    });
  }

  return plans.slice(0, 3);
}

export interface XgTimelinePoint {
  minute: number;
  homeXg: number;
  awayXg: number;
}

export interface XgGoalMarker {
  id: string;
  minute: number;
  side: 'home' | 'away';
  playerName: string;
  xG: number;
  cumXg: number;
}

export interface CumulativeXgTimeline {
  maxMinute: number;
  maxXg: number;
  points: XgTimelinePoint[];
  goals: XgGoalMarker[];
  homeShots: number;
  awayShots: number;
  homeOnTarget: number;
  awayOnTarget: number;
  homeXg: number;
  awayXg: number;
}

export function buildCumulativeXgTimeline(
  shots: MatchShot[],
  homeClubId: string,
  awayClubId: string,
  minMaxMinute = 90,
): CumulativeXgTimeline {
  const sorted = [...shots].sort((a, b) => a.minute - b.minute);
  const highestMin = sorted.reduce((m, s) => Math.max(m, s.minute), minMaxMinute);
  const maxMinute = Math.max(90, highestMin);

  let hXg = 0;
  let aXg = 0;
  let hShots = 0;
  let aShots = 0;
  let hOn = 0;
  let aOn = 0;

  const points: XgTimelinePoint[] = [{ minute: 0, homeXg: 0, awayXg: 0 }];
  const goals: XgGoalMarker[] = [];

  for (const s of sorted) {
    const val = Math.max(0, Number.isFinite(s.xG) ? s.xG : 0);
    const isHome = s.clubId === homeClubId;
    const isAway = s.clubId === awayClubId;
    if (!isHome && !isAway) continue;

    // Step before shot for crisp broadcast step-chart appearance
    points.push({
      minute: Math.max(0, Math.min(maxMinute, s.minute)),
      homeXg: Number(hXg.toFixed(3)),
      awayXg: Number(aXg.toFixed(3)),
    });

    if (isHome) {
      hXg += val;
      hShots += 1;
      if (s.outcome === 'Goal' || s.outcome === 'Saved') hOn += 1;
    } else {
      aXg += val;
      aShots += 1;
      if (s.outcome === 'Goal' || s.outcome === 'Saved') aOn += 1;
    }

    points.push({
      minute: Math.max(0, Math.min(maxMinute, s.minute)),
      homeXg: Number(hXg.toFixed(3)),
      awayXg: Number(aXg.toFixed(3)),
    });

    if (s.outcome === 'Goal') {
      goals.push({
        id: s.id,
        minute: s.minute,
        side: isHome ? 'home' : 'away',
        playerName: s.playerName,
        xG: Number(val.toFixed(2)),
        cumXg: Number((isHome ? hXg : aXg).toFixed(2)),
      });
    }
  }

  points.push({
    minute: maxMinute,
    homeXg: Number(hXg.toFixed(3)),
    awayXg: Number(aXg.toFixed(3)),
  });

  const maxXg = Math.max(0.5, Number(Math.max(hXg, aXg, 0.5).toFixed(2)));

  return {
    maxMinute,
    maxXg,
    points,
    goals,
    homeShots: hShots,
    awayShots: aShots,
    homeOnTarget: hOn,
    awayOnTarget: aOn,
    homeXg: Number(hXg.toFixed(2)),
    awayXg: Number(aXg.toFixed(2)),
  };
}
