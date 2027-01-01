import React, { useMemo, useState } from 'react';
import {
  Wand2,
  ArrowLeftRight,
  Flag,
  X,
  Check,
  AlertTriangle,
  Eye,
  Globe,
} from 'lucide-react';
import { TacticalBoardPitch } from './TacticalBoardPitch';
import { OppositionMatchupPanel } from './tactics/OppositionMatchupPanel';
import { TacticsQuickPresetsBar } from './tactics/TacticsQuickPresetsBar';
import {
  analyzeTacticalSynergiesAndRisks,
  TacticalPhaseView,
} from '../engine/tacticsEngine';
import { buildOppositionMatchupReport } from '../engine/matchdayInsightEngine';
import {
  FM_ATMOSPHERE_BANNERS,
  PHILOSOPHY_BANNERS,
  STUDIO_OVERLAY_GRADIENT,
} from '../data/visualAssets';
import {
  ALL_FORMATION_IDS,
  FORMATION_GROUPS,
  FORMATIONS,
  ROLES_BY_POSITION,
  calculateRoleFit,
  normalizeTactics,
} from '../data/formations';
import { buildAutoFixUnavailableXI, buildAutoTactics } from '../engine/worldGenerator';
import { buildBalancedBenchIds } from '../engine/tacticsEngine';
import {
  QuickPickPresetId,
  QuickPickStats,
  pickLineupByPreset,
  suggestLongThrowTaker,
} from '../engine/tacticalDepthEngine';
import { QuickPickPresetMenu } from './tactics/QuickPickPresetMenu';
import { TacticalImpactStrip } from './tactics/TacticalImpactStrip';
import {
  buildEmergencyAutoLineup,
  getEmergencyAcademyCallUps,
} from '../engine/livingAcademyEngine';
import {
  computeTacticalLinkSummary,
  validateClubLineupFIFA,
} from '../engine/fmEngine';
import {
  ActiveNavTab,
  AutoSubConfig,
  CareerState,
  ClubSetPieceTakers,
  CornerDefenseRoutine,
  CornerRoutine,
  CustomTacticalProfile,
  DirectnessLevel,
  FormationId,
  GKDistribution,
  Language,
  LineHeight,
  Mentality,
  OppositionInstructionsMap,
  Player,
  PlayerDuty,
  PlayerRole,
  PressingIntensity,
  TacticalTrainingPlan,
  TacticsConfig,
  TempoLevel,
  WidthLevel,
} from '../types/game';

interface TacticsViewProps {
  career: CareerState;
  lang: Language;
  onUpdateTactics: (tactics: TacticsConfig, extraPlayers?: Player[]) => void;
  onSwitchTacticSlot?: (slotIdx: 0 | 1 | 2) => void;
  onUpdateOppositionInstructions?: (map: OppositionInstructionsMap) => void;
  onUpdateAutoSub: (config: AutoSubConfig) => void;
  onUpdateSetPieces?: (takers: ClubSetPieceTakers) => void;
  onSaveCustomProfiles?: (profiles: CustomTacticalProfile[]) => void;
  onUpdateTrainingPlan?: (plan: TacticalTrainingPlan) => void;
  onStartRoleTransition?: (playerId: string, targetRole: PlayerRole) => void;
  onInspectPlayer: (player: Player) => void;
  onNavigate?: (tab: ActiveNavTab, focusTarget?: string) => void;
}

const FORMATION_IDS: FormationId[] = ALL_FORMATION_IDS;

const MENTALITY_OPTIONS: Array<{ val: Mentality; id: string; en: string }> = [
  { val: 'Very Defensive', id: 'Sangat Bertahan', en: 'Very Def' },
  { val: 'Defensive', id: 'Bertahan', en: 'Defensive' },
  { val: 'Balanced', id: 'Seimbang', en: 'Balanced' },
  { val: 'Positive', id: 'Positif', en: 'Positive' },
  { val: 'Attacking', id: 'Menyerang', en: 'Attacking' },
];

const DIRECTNESS_OPTIONS: Array<{ val: DirectnessLevel; id: string; en: string }> = [
  { val: 'Shorter', id: 'Umpan Pendek', en: 'Shorter' },
  { val: 'Standard', id: 'Seimbang', en: 'Standard' },
  { val: 'More Direct', id: 'Langsung', en: 'More Direct' },
];

const PRESSING_OPTIONS: Array<{ val: PressingIntensity; id: string; en: string }> = [
  { val: 'Low', id: 'Rendah', en: 'Low' },
  { val: 'Standard', id: 'Normal', en: 'Standard' },
  { val: 'High', id: 'Tinggi', en: 'High' },
  { val: 'Urgent', id: 'Agresif', en: 'Urgent' },
];

const LINE_HEIGHT_OPTIONS: Array<{ val: LineHeight; id: string; en: string }> = [
  { val: 'Low', id: 'Dalam', en: 'Low Block' },
  { val: 'Standard', id: 'Menengah', en: 'Standard' },
  { val: 'High', id: 'Tinggi', en: 'High Line' },
];

const TEMPO_OPTIONS: Array<{ val: TempoLevel; id: string; en: string }> = [
  { val: 'Lower', id: 'Lambat', en: 'Lower' },
  { val: 'Standard', id: 'Normal', en: 'Standard' },
  { val: 'Higher', id: 'Cepat', en: 'Higher' },
  { val: 'Much Higher', id: 'Sangat Cepat', en: 'Extreme' },
];

const WIDTH_OPTIONS: Array<{ val: WidthLevel; id: string; en: string }> = [
  { val: 'Narrow', id: 'Sempit', en: 'Narrow' },
  { val: 'Balanced', id: 'Seimbang', en: 'Balanced' },
  { val: 'Wide', id: 'Lebar', en: 'Wide' },
];

const GK_DIST_OPTIONS: Array<{ val: GKDistribution; id: string; en: string }> = [
  { val: 'ShortToDefenders', id: 'Bek Pendek', en: 'To Defenders' },
  { val: 'RollToFlanks', id: 'Ke Sayap', en: 'To Flanks' },
  { val: 'Mixed', id: 'Campuran', en: 'Mixed' },
  { val: 'LongToTarget', id: 'Umpan Jauh', en: 'Long Target' },
];

type InstructionPhaseTab = 'IN_POSSESSION' | 'IN_TRANSITION' | 'OUT_OF_POSSESSION';

const DUTIES: Array<{ val: PlayerDuty; id: string; en: string }> = [
  { val: 'Defend', id: 'Bertahan', en: 'Defend' },
  { val: 'Support', id: 'Dukung', en: 'Support' },
  { val: 'Attack', id: 'Serang', en: 'Attack' },
];

const CORNER_ATTACK_OPTIONS: Array<{ val: CornerRoutine; id: string; en: string }> = [
  { val: 'NEAR_POST', id: 'Tiang Dekat', en: 'Near Post' },
  { val: 'FAR_POST', id: 'Tiang Jauh', en: 'Far Post' },
  { val: 'CENTRAL_MIX', id: 'Tengah Kotak', en: 'Central Mix' },
  { val: 'SHORT_CORNER', id: 'Pojok Pendek', en: 'Short Corner' },
];

const CORNER_DEFENSE_OPTIONS: Array<{ val: CornerDefenseRoutine; id: string; en: string }> = [
  { val: 'ZONAL_SIX_YARD', id: 'Zona 6 Yard', en: 'Zonal Six-Yard' },
  { val: 'MAN_MARK_HYBRID', id: 'Man-Mark Hybrid', en: 'Man-Mark Hybrid' },
  { val: 'COUNTER_READY_2_UP', id: 'Siap Serangan Balik', en: 'Counter Ready (2 Up)' },
];

function moraleLabel(morale: number, lang: Language): { text: string; tone: string } {
  if (morale >= 88) return { text: lang === 'id' ? 'Luar Biasa' : 'Superb', tone: 'text-emerald-400' };
  if (morale >= 76) return { text: lang === 'id' ? 'Sangat Baik' : 'Very Good', tone: 'text-emerald-300' };
  if (morale >= 64) return { text: lang === 'id' ? 'Baik' : 'Good', tone: 'text-sky-300' };
  if (morale >= 50) return { text: lang === 'id' ? 'Cukup' : 'Okay', tone: 'text-amber-300' };
  if (morale >= 36) return { text: lang === 'id' ? 'Buruk' : 'Poor', tone: 'text-orange-400' };
  return { text: lang === 'id' ? 'Sangat Buruk' : 'Abysmal', tone: 'text-rose-400' };
}

function getConditionVisual(condition: number): {
  bar: string;
  badge: string;
  isHighRisk: boolean;
} {
  if (condition >= 90) {
    return {
      bar: 'bg-emerald-500',
      badge: 'border-emerald-500/35 bg-emerald-950/45 text-emerald-300',
      isHighRisk: false,
    };
  }
  if (condition >= 75) {
    return {
      bar: 'bg-amber-400',
      badge: 'border-amber-500/35 bg-amber-950/40 text-amber-300',
      isHighRisk: false,
    };
  }
  return {
    bar: 'bg-rose-500',
    badge: 'border-rose-500/45 bg-rose-950/60 text-rose-300',
    isHighRisk: true,
  };
}

export const TacticsView: React.FC<TacticsViewProps> = ({
  career,
  lang,
  onUpdateTactics,
  onUpdateOppositionInstructions,
  onUpdateSetPieces,
  onInspectPlayer,
}) => {
  const club = career.clubs[career.userClubId];
  const tactics = useMemo(() => normalizeTactics(club.tactics), [club.tactics]);
  const nextOppClub = useMemo(() => {
    const nextFix = career.fixtures.find(
      (f) => !f.played && (f.homeClubId === club.id || f.awayClubId === club.id),
    );
    if (!nextFix) return null;
    const oppId = nextFix.homeClubId === club.id ? nextFix.awayClubId : nextFix.homeClubId;
    return career.clubs[oppId] ?? null;
  }, [career.fixtures, career.clubs, club.id]);
  const nextOppThreatIds = useMemo(() => {
    if (!nextOppClub) return [];
    return buildOppositionMatchupReport(club, nextOppClub, career).threats.map((t) => t.player.id);
  }, [club, nextOppClub, career]);

  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(0);
  const [swapSource, setSwapSource] = useState<
    { type: 'SLOT'; idx: number } | { type: 'BENCH'; playerId: string } | null
  >(null);
  const [medicalSelectionAlert, setMedicalSelectionAlert] = useState<{
    playerName: string;
    reasonId: string;
    reasonEn: string;
    severe: boolean;
  } | null>(null);
  const [pitchPhase, setPitchPhase] = useState<TacticalPhaseView>('BASE');
  const [instructionPhase, setInstructionPhase] = useState<InstructionPhaseTab>('IN_POSSESSION');
  const [showTacticalLinks, setShowTacticalLinks] = useState(true);
  const [setPiecesOpen, setSetPiecesOpen] = useState(false);
  const [quickPickUndo, setQuickPickUndo] = useState<TacticsConfig | null>(null);
  const [lastQuickPick, setLastQuickPick] = useState<{
    mode: QuickPickPresetId;
    stats: QuickPickStats;
  } | null>(null);

  const squad = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.clubId === club.id &&
            !(p.isLoanedOut && p.loanedFromClubId === club.id) &&
            (!p.isAcademy || Boolean(p.isEmergencyCallUp)),
        )
        .sort((a, b) => Number(Boolean(a.isAcademy)) - Number(Boolean(b.isAcademy)) || b.ca - a.ca),
    [career.players, club.id],
  );

  const starterIdSet = useMemo(
    () => new Set(tactics.slots.map((s) => s.playerId).filter(Boolean) as string[]),
    [tactics.slots],
  );

  const benchAndReserves = useMemo(() => {
    const isUnavailable = (p: Player) =>
      (p.injuryDays ?? 0) > 0 ||
      (p.concussionProtocolDays ?? 0) > 0 ||
      (p.suspendedMatches ?? 0) > 0 ||
      Boolean(p.onInternationalDuty);
    const ordered: Player[] = [];
    const seen = new Set<string>();
    const fitBench: Player[] = [];
    for (const bid of tactics.benchIds ?? []) {
      const bp = career.players[bid];
      if (
        !starterIdSet.has(bid) &&
        bp &&
        bp.clubId === club.id &&
        !(bp.isLoanedOut && bp.loanedFromClubId === club.id) &&
        !isUnavailable(bp) &&
        !seen.has(bid)
      ) {
        fitBench.push(bp);
        seen.add(bid);
      }
    }
    // Preserve positional S1-S9 bench order (GK, 2 DEF, 3 MID, 3 FWD) without OVR scrambling
    for (const p of fitBench) ordered.push(p);

    const remaining = squad
      .filter((p) => !starterIdSet.has(p.id) && !seen.has(p.id))
      .sort(
        (a, b) =>
          Number(isUnavailable(a)) - Number(isUnavailable(b)) ||
          Number(Boolean(a.isAcademy)) - Number(Boolean(b.isAcademy)) ||
          b.ca - a.ca,
      );
    for (const p of remaining) {
      ordered.push(p);
      seen.add(p.id);
    }
    return ordered;
  }, [tactics.benchIds, starterIdSet, career.players, squad, club.id]);

  const lineupValidation = useMemo(
    () => validateClubLineupFIFA(club, career.players),
    [club, career.players],
  );

  const tacticalLinkSummary = useMemo(
    () => computeTacticalLinkSummary(club, career.players),
    [club, career.players],
  );

  const tacticalSynergyProfile = useMemo(
    () => analyzeTacticalSynergiesAndRisks(tactics, career.players, club),
    [tactics, career.players, club],
  );

  const familiarity = Math.round(tactics.familiarity ?? 68);

  const defaultSetPieces: ClubSetPieceTakers = useMemo(() => {
    const existing = club.setPieceTakers;
    const bestLeader = [...squad].sort(
      (a, b) => b.attributes.determination + b.attributes.composure - (a.attributes.determination + a.attributes.composure),
    );
    const bestPen = [...squad].sort(
      (a, b) =>
        b.attributes.finishing + b.attributes.composure - (a.attributes.finishing + a.attributes.composure),
    );
    const bestFk = [...squad].sort(
      (a, b) =>
        b.attributes.passing + b.attributes.firstTouch - (a.attributes.passing + a.attributes.firstTouch),
    );
    const bestCorner = [...squad].sort(
      (a, b) =>
        b.attributes.crossing + b.attributes.firstTouch - (a.attributes.crossing + a.attributes.firstTouch),
    );
    return {
      captainId: existing?.captainId ?? bestLeader[0]?.id ?? null,
      viceCaptainId: existing?.viceCaptainId ?? bestLeader[1]?.id ?? null,
      penaltyTakerId: existing?.penaltyTakerId ?? bestPen[0]?.id ?? null,
      freeKickTakerId: existing?.freeKickTakerId ?? bestFk[0]?.id ?? null,
      cornerLeftId: existing?.cornerLeftId ?? bestCorner[0]?.id ?? null,
      cornerRightId: existing?.cornerRightId ?? bestCorner[1]?.id ?? bestCorner[0]?.id ?? null,
      cornerRoutine: existing?.cornerRoutine ?? 'CENTRAL_MIX',
      cornerDefense: existing?.cornerDefense ?? 'ZONAL_SIX_YARD',
      ...existing,
    };
  }, [club.setPieceTakers, squad]);

  const commitTactics = (next: TacticsConfig, extraPlayers?: Player[]) => {
    onUpdateTactics(normalizeTactics(next), extraPlayers);
  };

  const emergencyPlan = useMemo(
    () =>
      getEmergencyAcademyCallUps(club, career.players, {
        formation: tactics.formation,
        seedHint: `${career.season}_${career.currentWeek}`,
      }),
    [club, career.players, tactics.formation, career.season, career.currentWeek],
  );

  const emergencyAutoFix = useMemo(
    () =>
      buildEmergencyAutoLineup(club, career.players, {
        mode: 'AUTO_FIX',
        formation: tactics.formation,
        maxForeignXI: lineupValidation.maxForeignInXI,
        seedHint: `${career.season}_${career.currentWeek}`,
      }),
    [
      club,
      career.players,
      tactics.formation,
      lineupValidation.maxForeignInXI,
      career.season,
      career.currentWeek,
    ],
  );

  const handleFormationChange = (nextFormation: FormationId) => {
    if (nextFormation === tactics.formation) return;
    const blueprint = FORMATIONS[nextFormation];
    if (!blueprint) return;
    const planForForm = getEmergencyAcademyCallUps(club, career.players, {
      formation: nextFormation,
      seedHint: `${career.season}_${career.currentWeek}`,
    });
    if (planForForm.needsStartingXICallUp) {
      const emg = buildEmergencyAutoLineup(club, career.players, {
        mode: 'BEST_XI',
        formation: nextFormation,
        maxForeignXI: lineupValidation.maxForeignInXI,
        seedHint: `${career.season}_${career.currentWeek}`,
      });
      commitTactics(
        {
          ...tactics,
          formation: nextFormation,
          slots: emg.nextTactics.slots,
          benchIds: emg.nextTactics.benchIds,
        },
        emg.calledUpPlayers,
      );
    } else {
      const auto = buildAutoTactics(nextFormation, squad, lineupValidation.maxForeignInXI);
      commitTactics({
        ...tactics,
        formation: nextFormation,
        slots: auto.slots,
        benchIds: auto.benchIds,
      });
    }
    setSwapSource(null);
    setSelectedSlotIdx(0);
  };

  const handleQuickPickPreset = (mode: QuickPickPresetId) => {
    setQuickPickUndo(tactics);
    const allEligibleForPreset =
      mode === 'YOUTH'
        ? Object.values(career.players).filter(
            (p) =>
              p.clubId === club.id &&
              !(p.isLoanedOut && p.loanedFromClubId === club.id) &&
              !p.isGreyTrialist,
          )
        : squad;

    if (emergencyPlan.needsStartingXICallUp && mode !== 'YOUTH') {
      const emg = buildEmergencyAutoLineup(club, career.players, {
        mode: 'BEST_XI',
        formation: tactics.formation,
        maxForeignXI: lineupValidation.maxForeignInXI,
        seedHint: `${career.season}_${career.currentWeek}`,
      });
      const prevIds = new Set(tactics.slots.map((s) => s.playerId).filter(Boolean) as string[]);
      const nextPlayers = emg.nextTactics.slots
        .map((s) => (s.playerId ? career.players[s.playerId] : undefined))
        .filter((p): p is Player => Boolean(p));
      const nextIds = new Set(nextPlayers.map((p) => p.id));
      let changesCount = 0;
      for (const id of nextIds) if (!prevIds.has(id)) changesCount++;
      const n = Math.max(1, nextPlayers.length);
      commitTactics(
        {
          ...tactics,
          slots: emg.nextTactics.slots,
          benchIds: emg.nextTactics.benchIds,
        },
        emg.calledUpPlayers,
      );
      setLastQuickPick({
        mode,
        stats: {
          changesCount,
          avgCa: Math.round(nextPlayers.reduce((s, p) => s + p.ca, 0) / n),
          avgAge: Number((nextPlayers.reduce((s, p) => s + p.age, 0) / n).toFixed(1)),
          avgFitness: Math.round(nextPlayers.reduce((s, p) => s + (p.fitness ?? 85), 0) / n),
          u21Count: nextPlayers.filter((p) => p.age <= 21).length,
          foreignCount: nextPlayers.filter((p) => p.isForeign && !p.isAcademy && !p.isEmergencyCallUp).length,
          usedAcademyCount: nextPlayers.filter((p) => p.isAcademy).length,
        },
      });
    } else {
      const result = pickLineupByPreset(
        mode,
        tactics.formation,
        tactics.slots,
        allEligibleForPreset,
        lineupValidation.maxForeignInXI,
        9,
      );
      const promotedAcademy =
        mode === 'YOUTH'
          ? result.slots
              .map((s) => (s.playerId ? career.players[s.playerId] : undefined))
              .filter((p): p is Player => Boolean(p && p.isAcademy && !p.isEmergencyCallUp && !p.fastTrackSenior))
              .map((p) => ({ ...p, isEmergencyCallUp: true }))
          : [];
      commitTactics(
        {
          ...tactics,
          slots: result.slots,
          benchIds: result.benchIds,
        },
        promotedAcademy.length > 0 ? promotedAcademy : undefined,
      );
      setLastQuickPick({ mode, stats: result.stats });
    }
    setSwapSource(null);
  };

  const handleUndoQuickPick = () => {
    if (!quickPickUndo) return;
    commitTactics(quickPickUndo);
    setQuickPickUndo(null);
    setLastQuickPick(null);
    setSwapSource(null);
  };

  const handleAutoPickBestXI = () => {
    handleQuickPickPreset('BEST_XI');
  };

  const handleEmergencyAcademyCallUpFill = () => {
    commitTactics(emergencyAutoFix.nextTactics, emergencyAutoFix.calledUpPlayers);
    setMedicalSelectionAlert(null);
    setSwapSource(null);
  };

  const handleSwapSlotAndSlot = (idxA: number, idxB: number) => {
    if (idxA === idxB) return;
    const nextSlots = tactics.slots.map((s) => ({ ...s }));
    const tmp = nextSlots[idxA].playerId;
    nextSlots[idxA].playerId = nextSlots[idxB].playerId;
    nextSlots[idxB].playerId = tmp;
    commitTactics({ ...tactics, slots: nextSlots });
  };

  const xiMedicalWarnings = useMemo(() => {
    const injured: Player[] = [];
    const suspended: Player[] = [];
    const rehab: Player[] = [];
    const highRisk: Player[] = [];
    for (const slot of tactics.slots) {
      const p = slot.playerId ? career.players[slot.playerId] : null;
      if (!p) continue;
      if (p.injuryDays > 0 || (p.concussionProtocolDays ?? 0) > 0) {
        injured.push(p);
      } else if ((p.suspendedMatches ?? 0) > 0) {
        suspended.push(p);
      } else {
        if (p.sharpness < 80 || p.individualIntensity === 'Rest') {
          rehab.push(p);
        }
        if (p.fitness < 75) {
          highRisk.push(p);
        }
      }
    }
    return { injured, suspended, rehab, highRisk };
  }, [tactics.slots, career.players]);

  const autoFixPreview = useMemo(
    () => buildAutoFixUnavailableXI(club, career.players, lineupValidation.maxForeignInXI),
    [club, career.players, lineupValidation.maxForeignInXI],
  );

  const handleAutoFixUnavailableXI = () => {
    const needsAcademyFallback =
      emergencyPlan.hasSeniorShortage ||
      lineupValidation.emptySlotsInXI > 0 ||
      autoFixPreview.replacements.length < autoFixPreview.unavailableStarters.length;
    if (needsAcademyFallback) {
      handleEmergencyAcademyCallUpFill();
      return;
    }
    if (autoFixPreview.replacements.length > 0) {
      commitTactics(autoFixPreview.nextTactics);
      setMedicalSelectionAlert(null);
      setSwapSource(null);
    } else {
      handleAutoPickBestXI();
    }
  };

  const handleSwapSlotAndBench = (slotIdx: number, benchPlayerId: string) => {
    const incoming = career.players[benchPlayerId];
    if (incoming) {
      if (incoming.injuryDays > 0 || (incoming.concussionProtocolDays ?? 0) > 0) {
        const dLeft = Math.max(incoming.injuryDays, incoming.concussionProtocolDays ?? 0);
        setMedicalSelectionAlert({
          playerName: incoming.name,
          reasonId: `sedang cedera (${dLeft} hari tersisa) — sangat berisiko cedera parah jika dipaksakan di Starting XI.`,
          reasonEn: `is currently injured (${dLeft}d remaining) — high risk of severe aggravation in the Starting XI.`,
          severe: true,
        });
      } else if (incoming.sharpness < 80 || incoming.individualIntensity === 'Rest') {
        setMedicalSelectionAlert({
          playerName: incoming.name,
          reasonId: `berada di fase Rehab / Latihan Ringan (Ketajaman ${Math.round(incoming.sharpness)}% < 80%) — disarankan masuk dari bangku cadangan.`,
          reasonEn: `is in Rehab / Light Training (${Math.round(incoming.sharpness)}% match sharpness < 80%) — ease in from the bench.`,
          severe: false,
        });
      } else if (incoming.fitness < 75) {
        setMedicalSelectionAlert({
          playerName: incoming.name,
          reasonId: `memiliki kondisi rendah (${Math.round(incoming.fitness)}% < 75%) — Risiko Cedera Tinggi jika tampil sejak awal.`,
          reasonEn: `has low match condition (${Math.round(incoming.fitness)}% < 75%) — High Injury Risk if started.`,
          severe: false,
        });
      } else {
        setMedicalSelectionAlert(null);
      }
    }
    const nextSlots = tactics.slots.map((s) => ({ ...s }));
    const prevStarterId = nextSlots[slotIdx].playerId;
    nextSlots[slotIdx].playerId = benchPlayerId;
    const rawBench = [...(tactics.benchIds ?? [])];
    const incomingBenchIdx = rawBench.indexOf(benchPlayerId);
    let nextBench: string[];
    if (incomingBenchIdx >= 0 && prevStarterId) {
      rawBench[incomingBenchIdx] = prevStarterId;
      nextBench = rawBench;
    } else {
      nextBench = rawBench.filter((id) => id !== benchPlayerId);
      if (prevStarterId) nextBench.push(prevStarterId);
    }
    commitTactics({
      ...tactics,
      slots: nextSlots,
      benchIds: Array.from(new Set(nextBench)).slice(0, 9),
    });
  };

  const handleAutoBalanceBench = () => {
    const balanced = buildBalancedBenchIds(squad, starterIdSet, 9);
    commitTactics({
      ...tactics,
      benchIds: balanced,
    });
    setSwapSource(null);
  };

  const handleSlotClick = (slotIdx: number) => {
    setSelectedSlotIdx(slotIdx);
    if (!swapSource) {
      setSwapSource({ type: 'SLOT', idx: slotIdx });
      return;
    }
    if (swapSource.type === 'SLOT') {
      if (swapSource.idx === slotIdx) {
        setSwapSource(null);
      } else {
        handleSwapSlotAndSlot(swapSource.idx, slotIdx);
        setSwapSource(null);
      }
      return;
    }
    // Bench -> Slot swap
    handleSwapSlotAndBench(slotIdx, swapSource.playerId);
    setSwapSource(null);
  };

  const handleBenchClick = (playerId: string) => {
    if (!swapSource) {
      setSwapSource({ type: 'BENCH', playerId });
      return;
    }
    if (swapSource.type === 'BENCH') {
      setSwapSource(swapSource.playerId === playerId ? null : { type: 'BENCH', playerId });
      return;
    }
    // Slot -> Bench swap
    handleSwapSlotAndBench(swapSource.idx, playerId);
    setSwapSource(null);
  };

  const handleUpdateSlotRole = (slotIdx: number, role: PlayerRole) => {
    const nextSlots = tactics.slots.map((s, idx) => (idx === slotIdx ? { ...s, role } : s));
    commitTactics({ ...tactics, slots: nextSlots });
  };

  const handleUpdateSlotDuty = (slotIdx: number, duty: PlayerDuty) => {
    const nextSlots = tactics.slots.map((s, idx) => (idx === slotIdx ? { ...s, duty } : s));
    commitTactics({ ...tactics, slots: nextSlots });
  };

  const handleUpdateSlotCoords = (
    slotIdx: number,
    phase: TacticalPhaseView,
    x: number,
    y: number,
  ) => {
    const nextSlots = tactics.slots.map((s, idx) => {
      if (idx !== slotIdx) return s;
      if (phase === 'BASE') return { ...s, x, y };
      return {
        ...s,
        phaseCoords: {
          ...(s.phaseCoords ?? {}),
          [phase]: { x, y },
        },
      };
    });
    commitTactics({ ...tactics, slots: nextSlots });
  };

  const handleResetPhaseCoords = (phase: TacticalPhaseView) => {
    const blueprint = FORMATIONS[tactics.formation];
    const nextSlots = tactics.slots.map((s, idx) => {
      if (phase === 'BASE') {
        const bp = blueprint?.[idx];
        return bp ? { ...s, x: bp.x, y: bp.y } : s;
      }
      if (!s.phaseCoords) return s;
      const nextPhaseCoords = { ...s.phaseCoords };
      delete nextPhaseCoords[phase];
      return { ...s, phaseCoords: nextPhaseCoords };
    });
    commitTactics({ ...tactics, slots: nextSlots });
  };

  const selectedSlot =
    selectedSlotIdx !== null && tactics.slots[selectedSlotIdx] ? tactics.slots[selectedSlotIdx] : null;
  const selectedPlayer = selectedSlot?.playerId ? career.players[selectedSlot.playerId] : null;
  const availableRoles: PlayerRole[] = selectedSlot
    ? ROLES_BY_POSITION[selectedSlot.position] ?? [selectedSlot.role]
    : [];

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* HEADER TOOLBAR WITH TACTICS PITCH BACKDROP */}
      <header className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] px-4 py-3">
        <img
          src={FM_ATMOSPHERE_BANNERS.tacticsPitch}
          alt=""
          aria-hidden="true"
          loading="lazy"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: STUDIO_OVERLAY_GRADIENT }}
        />
        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          <div>
            <h1 className="font-display text-sm font-bold text-white sm:text-base">
              {lang === 'id' ? 'Taktik & Susunan Pemain' : 'Tactics & Squad Selection'}
            </h1>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
              <span>{club.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-emerald-400">
                {lang === 'id' ? 'Familiaritas' : 'Familiarity'} {familiarity}%
              </span>
              {swapSource && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">
                    {lang === 'id'
                      ? 'Pilih pemain lain untuk menukar posisi'
                      : 'Select another player to swap positions'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {/* Matchday Foreign Players Quota Badge */}
          <div
            title={
              lineupValidation.maxForeignInXI >= 11
                ? lang === 'id'
                  ? `Liga Eropa/Terbuka: tidak ada batas pemain asing di Starting XI (${lineupValidation.foreignInXI} pemain internasional aktif di XI).`
                  : `Unrestricted Starting XI foreign rule (${lineupValidation.foreignInXI} international starters active in XI).`
                : lineupValidation.foreignInXI > lineupValidation.maxForeignInXI
                ? lang === 'id'
                  ? `Kuota pemain asing Starting XI terlampaui (${lineupValidation.foreignInXI}/${lineupValidation.maxForeignInXI}). Klik "Pilih XI Terbaik" atau kurangi pemain asing sebelum kick-off.`
                  : `Starting XI foreign player limit exceeded (${lineupValidation.foreignInXI}/${lineupValidation.maxForeignInXI}). Click "Pick Best XI" or reduce foreign starters before kick-off.`
                : lang === 'id'
                ? `Pemain asing aktif di Starting XI (${lineupValidation.foreignInXI}/${lineupValidation.maxForeignInXI}) · Terdaftar: ${lineupValidation.foreignRegistered}/${lineupValidation.maxForeignRegistered}`
                : `Active foreign players in Starting XI (${lineupValidation.foreignInXI}/${lineupValidation.maxForeignInXI}) · Registered: ${lineupValidation.foreignRegistered}/${lineupValidation.maxForeignRegistered}`
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
              lineupValidation.foreignInXI > lineupValidation.maxForeignInXI
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                : lineupValidation.foreignInXI === lineupValidation.maxForeignInXI && lineupValidation.maxForeignInXI < 11
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700/90 bg-[#0A1222] text-slate-300'
            }`}
          >
            <Globe className="h-3.5 w-3.5 shrink-0 opacity-85" />
            <span>
              {lineupValidation.maxForeignInXI >= 11 ? (
                <>
                  {lineupValidation.foreignInXI}/11{' '}
                  <span className="font-sans font-medium opacity-85">
                    {lang === 'id' ? 'Asing XI (Bebas)' : 'Foreign XI (Open)'}
                  </span>
                </>
              ) : (
                <>
                  {lineupValidation.foreignInXI}/{lineupValidation.maxForeignInXI}{' '}
                  <span className="font-sans font-medium opacity-85">
                    {lang === 'id' ? 'Asing XI' : 'Foreign XI'}
                  </span>
                </>
              )}
            </span>
          </div>

          {/* Formation Selector */}
          <label className="flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-[#0A1222] px-3 py-1.5 text-xs text-slate-300">
            <span className="text-slate-400">{lang === 'id' ? 'Formasi' : 'Formation'}</span>
            <select
              value={tactics.formation}
              onChange={(e) => handleFormationChange(e.target.value as FormationId)}
              className="bg-transparent font-mono font-semibold text-white outline-none"
            >
              {FORMATION_GROUPS.map((grp) => (
                <optgroup
                  key={grp.key}
                  label={lang === 'id' ? grp.labelId : grp.labelEn}
                  className="bg-[#0E172A] text-slate-400"
                >
                  {grp.formations.map((fid) => (
                    <option key={fid} value={fid} className="bg-[#0E172A] text-white">
                      {fid}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {/* 6-Preset Quick Pick Starting XI & Balanced Bench */}
          <QuickPickPresetMenu
            lang={lang}
            onSelectPreset={handleQuickPickPreset}
            lastApplied={lastQuickPick}
            onUndo={handleUndoQuickPick}
          />

          {/* Compact Set Pieces Drawer Trigger */}
          <button
            type="button"
            onClick={() => setSetPiecesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 whitespace-nowrap"
          >
            <Flag className="h-3.5 w-3.5" />
            {lang === 'id' ? 'Bola Mati' : 'Set Pieces'}
          </button>
        </div>
      </header>

      {/* LINEUP ELIGIBILITY WARNING IF ANY */}
      {!lineupValidation.isValid && lineupValidation.warningsEn.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-2.5 text-xs text-rose-200">
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>
              {lang === 'id'
                ? lineupValidation.warningsId[0]
                : lineupValidation.warningsEn[0]}
            </span>
          </div>
          {lineupValidation.emptySlotsInXI > 0 ||
          autoFixPreview.replacements.length < autoFixPreview.unavailableStarters.length ? (
            <button
              type="button"
              onClick={handleEmergencyAcademyCallUpFill}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-display text-[11px] font-bold text-[#04121A] transition-colors hover:bg-cyan-300 whitespace-nowrap"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {lang === 'id'
                ? 'Panggil & Isi Otomatis dari Akademi'
                : 'Call Up & Auto-Fill from Academy'}
            </button>
          ) : autoFixPreview.replacements.length > 0 ? (
            <button
              type="button"
              onClick={handleAutoFixUnavailableXI}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 font-display text-[11px] font-bold text-[#04120D] transition-colors hover:bg-[#34D399] whitespace-nowrap"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {lang === 'id'
                ? autoFixPreview.replacements.length === 1
                  ? `Ganti Otomatis dengan ${autoFixPreview.replacements[0].inPlayer.name}`
                  : `Ganti Otomatis (${autoFixPreview.replacements.length} Pemain)`
                : autoFixPreview.replacements.length === 1
                ? `Auto-Replace with ${autoFixPreview.replacements[0].inPlayer.name}`
                : `Auto-Replace (${autoFixPreview.replacements.length} Players)`}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAutoPickBestXI}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 font-display text-[11px] font-bold text-[#04120D] transition-colors hover:bg-[#34D399] whitespace-nowrap"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {lang === 'id' ? 'Pilih XI Terbaik' : 'Pick Best XI'}
            </button>
          )}
        </div>
      )}

      {/* ONE-TAP EMERGENCY ACADEMY CALL-UP CRISIS BANNER */}
      {(() => {
        const fitBenchCount = (tactics.benchIds ?? []).filter((id) => {
          const pl = career.players[id];
          return (
            pl &&
            pl.injuryDays === 0 &&
            (pl.concussionProtocolDays ?? 0) === 0 &&
            (pl.suspendedMatches ?? 0) === 0 &&
            !pl.onInternationalDuty
          );
        }).length;
        const gkSlot = tactics.slots.find((s) => s.position === 'GK');
        const gkPlayer = gkSlot?.playerId ? career.players[gkSlot.playerId] : null;
        const hasFitGkInXI = Boolean(
          gkPlayer &&
            gkPlayer.position === 'GK' &&
            gkPlayer.injuryDays === 0 &&
            (gkPlayer.concussionProtocolDays ?? 0) === 0 &&
            (gkPlayer.suspendedMatches ?? 0) === 0 &&
            !gkPlayer.onInternationalDuty,
        );
        const totalUnavailableXI =
          xiMedicalWarnings.injured.length + xiMedicalWarnings.suspended.length;
        const needsCrisisAction =
          lineupValidation.emptySlotsInXI > 0 ||
          (totalUnavailableXI > 0 && autoFixPreview.replacements.length < totalUnavailableXI) ||
          (emergencyPlan.fitSeniorGkCount === 0 && !hasFitGkInXI) ||
          (emergencyPlan.needsBenchCallUp && fitBenchCount < 5);

        if (!needsCrisisAction) return null;
        return (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-cyan-500/45 bg-cyan-950/35 px-4 py-2.5 text-xs text-cyan-100">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="inline-flex shrink-0 items-center rounded border border-cyan-400/50 bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
                U-19
              </span>
              <span className="leading-snug">
                {lang === 'id'
                  ? `Badai Cedera Skuad Utama — Tersedia ${emergencyPlan.fitAcademyCount} pemain Akademi${
                      emergencyAutoFix.newSyntheticTrialists.length > 0
                        ? ` (+${emergencyAutoFix.newSyntheticTrialists.length} Trialist Akademi)`
                        : ''
                    } untuk mengisi kekosongan.`
                  : `Senior Squad Injury Crisis — ${emergencyPlan.fitAcademyCount} Academy player(s)${
                      emergencyAutoFix.newSyntheticTrialists.length > 0
                        ? ` (+${emergencyAutoFix.newSyntheticTrialists.length} Academy Trialist)`
                        : ''
                    } available to fill the gaps.`}
              </span>
            </div>
            <button
              type="button"
              onClick={handleEmergencyAcademyCallUpFill}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-display text-[11px] font-bold text-[#04121A] shadow transition-colors hover:bg-cyan-300 whitespace-nowrap"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {lang === 'id'
                ? 'Panggil & Isi Otomatis dari Akademi'
                : 'Call Up & Auto-Fill from Academy'}
            </button>
          </div>
        );
      })()}

      {/* MAIN TWO-COLUMN FM WORKSPACE (Stacked on portrait, side-by-side on landscape phones & desktop) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-4">
        {/* LEFT COLUMN: INTERACTIVE FORMATION PITCH + SELECTED ROLE INSPECTOR */}
        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-2.5 lg:p-4">
            <TacticalBoardPitch
              tactics={tactics}
              players={career.players}
              lang={lang}
              clubPrimaryColor={club.primaryColor}
              clubSecondaryColor={club.secondaryColor}
              pitchPhase={pitchPhase}
              onChangePitchPhase={setPitchPhase}
              selectedSlotIdx={selectedSlotIdx}
              swapSource={swapSource}
              onSlotClick={handleSlotClick}
              onUpdateSlotCoords={handleUpdateSlotCoords}
              onResetPhaseCoords={handleResetPhaseCoords}
              showTacticalLinks={showTacticalLinks}
              onToggleTacticalLinks={() => setShowTacticalLinks((v) => !v)}
              activeTacticalLinks={tacticalLinkSummary.links}
              oppClub={nextOppClub}
              oppThreatIds={nextOppThreatIds}
            />
          </section>

          {/* SELECTED PLAYER ROLE & DUTY SELECTOR */}
          {selectedSlot && selectedSlotIdx !== null && (
            <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs text-slate-400">
                    {lang === 'id' ? 'Peran & Tugas Pemain Terpilih' : 'Selected Player Role & Duty'}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-emerald-400">
                      {selectedSlot.position}
                    </span>
                    <span className="text-sm font-semibold text-white">
                      {selectedPlayer?.name ?? (lang === 'id' ? 'Slot Kosong' : 'Empty Slot')}
                    </span>
                    {selectedPlayer && (selectedPlayer.isAcademy || selectedPlayer.isEmergencyCallUp) && (
                      <span className="inline-flex shrink-0 items-center rounded border border-cyan-400/45 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-cyan-300">
                        {lang === 'id' ? 'Akademi' : 'U-19'}
                      </span>
                    )}
                    {selectedPlayer && (
                      <span className="font-mono text-xs tabular-nums text-slate-400">
                        · {lang === 'id' ? 'Kecocokan' : 'Fit'}{' '}
                        {Math.round(calculateRoleFit(selectedPlayer, selectedSlot.role, selectedSlot.position).score)}%
                      </span>
                    )}
                  </div>
                </div>

                {selectedPlayer && (
                  <button
                    type="button"
                    onClick={() => onInspectPlayer(selectedPlayer)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {lang === 'id' ? 'Profil Pemain' : 'Inspect Player'}
                  </button>
                )}
              </div>

              {/* Role Buttons */}
              <div className="mt-3">
                <div className="mb-1.5 text-xs text-slate-400">
                  {lang === 'id' ? 'Peran Pemain' : 'Player Role'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableRoles.map((role) => {
                    const active = selectedSlot.role === role;
                    const fit = selectedPlayer
                      ? Math.round(calculateRoleFit(selectedPlayer, role, selectedSlot.position).score)
                      : null;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => handleUpdateSlotRole(selectedSlotIdx, role)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {role}
                        {fit !== null && (
                          <span className="ml-1.5 font-mono text-[11px] tabular-nums text-slate-400">
                            {fit}%
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Duty Selector */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-400">{lang === 'id' ? 'Tugas' : 'Duty'}</span>
                <div className="flex items-center rounded-lg border border-slate-800 bg-[#0A1222] p-0.5">
                  {DUTIES.map((d) => {
                    const active = selectedSlot.duty === d.val;
                    return (
                      <button
                        key={d.val}
                        type="button"
                        onClick={() => handleUpdateSlotDuty(selectedSlotIdx, d.val)}
                        className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? d.id : d.en}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* ROLE SYNERGIES & TACTICAL RISK WARNINGS */}
          {(tacticalSynergyProfile.signals.length > 0 ||
            (tacticalSynergyProfile.setPieceSpecialistName &&
              tacticalSynergyProfile.setPieceSpecialistRating >= 15)) && (
            <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  {lang === 'id' ? 'Sinergi Peran & Peringatan Taktis' : 'Role Synergies & Tactical Risks'}
                </h2>
                {tacticalSynergyProfile.setPieceSpecialistName &&
                  tacticalSynergyProfile.setPieceSpecialistRating >= 15 && (
                    <span className="rounded border border-sky-500/35 bg-sky-950/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                      {lang === 'id' ? 'Bola Mati:' : 'Set-Piece:'}{' '}
                      {tacticalSynergyProfile.setPieceSpecialistName} ({tacticalSynergyProfile.setPieceSpecialistRating})
                    </span>
                  )}
              </div>

              {tacticalSynergyProfile.signals.length > 0 && (
                <div className="mt-2.5 space-y-2">
                  {tacticalSynergyProfile.signals.map((sig) => {
                    const isHighWarn = sig.kind === 'WARNING' && sig.severity === 'HIGH';
                    const isWarn = sig.kind === 'WARNING';
                    const cardTone = isHighWarn
                      ? 'border-rose-500/50 bg-rose-950/35'
                      : isWarn
                      ? 'border-amber-500/45 bg-amber-950/30'
                      : 'border-emerald-500/35 bg-emerald-950/25';
                    const badgeTone = isHighWarn
                      ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                      : isWarn
                      ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
                    const titleTone = isHighWarn
                      ? 'text-rose-200'
                      : isWarn
                      ? 'text-amber-200'
                      : 'text-emerald-300';
                    return (
                      <div
                        key={sig.id}
                        className={`rounded-lg border px-2.5 py-2 text-xs ${cardTone}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-semibold ${titleTone}`}>
                            {lang === 'id' ? sig.titleId : sig.titleEn}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${badgeTone}`}
                          >
                            {sig.badgeText}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-300">
                          {lang === 'id' ? sig.detailId : sig.detailEn}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Tactical Profile Feedback & Next Opponent Matchup */}
          <OppositionMatchupPanel
            career={career}
            userClub={club}
            oppClub={nextOppClub}
            lang={lang}
            overrideTactics={tactics}
            onApplyCounterPreset={
              onUpdateOppositionInstructions
                ? (preset) => {
                    const mapped: OppositionInstructionsMap = {};
                    Object.entries(preset).forEach(([playerId, rule]) => {
                      mapped[playerId] = {
                        tightMarking: rule.tightMarking,
                        triggerPress: rule.triggerPress,
                        tackling: rule.tackleHarder ? 'Hard' : 'Normal',
                        showOntoFoot: rule.showOntoFoot ?? 'None',
                      };
                    });
                    onUpdateOppositionInstructions(mapped);
                  }
                : undefined
            }
            onApplyCounterPlan={(instructionPatch, preset) => {
              onUpdateTactics({
                ...tactics,
                teamInstructions: {
                  ...tactics.teamInstructions,
                  ...instructionPatch,
                },
              });
              if (onUpdateOppositionInstructions && Object.keys(preset).length > 0) {
                const mapped: OppositionInstructionsMap = {};
                Object.entries(preset).forEach(([playerId, rule]) => {
                  mapped[playerId] = {
                    tightMarking: rule.tightMarking,
                    triggerPress: rule.triggerPress,
                    tackling: rule.tackleHarder ? 'Hard' : 'Normal',
                    showOntoFoot: rule.showOntoFoot ?? 'None',
                  };
                });
                onUpdateOppositionInstructions(mapped);
              }
            }}
          />
        </div>

        {/* RIGHT COLUMN: TACTICAL FAMILIARITY + 3-PHASE FM INSTRUCTIONS + XI/BENCH */}
        <div className="flex flex-col gap-2.5 sm:gap-4">
          {/* TACTICAL FAMILIARITY BAR & 3-PHASE FM INSTRUCTIONS */}
          <section className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] p-2.5 sm:p-4">
            <img
              src={
                tactics.teamInstructions.pressing === 'Urgent' ||
                tactics.teamInstructions.pressing === 'High'
                  ? PHILOSOPHY_BANNERS.Pressing
                  : tactics.teamInstructions.directness === 'Shorter'
                  ? PHILOSOPHY_BANNERS.Possession
                  : tactics.teamInstructions.mentality === 'Defensive' ||
                    tactics.teamInstructions.mentality === 'Very Defensive'
                  ? PHILOSOPHY_BANNERS.Transition
                  : PHILOSOPHY_BANNERS.Modern
              }
              alt=""
              aria-hidden="true"
              loading="lazy"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-x-0 top-0 h-28 w-full object-cover object-center opacity-35"
            />
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-28"
              style={{ background: STUDIO_OVERLAY_GRADIENT }}
            />
            <div className="relative z-10">
            {/* Tactical Familiarity Bar (0-100%) */}
            {(() => {
              const famOverall = Math.round(club.tacticalFamiliarityBreakdown?.overall ?? tactics.familiarity ?? 70);
              const famFormation = Math.round(club.tacticalFamiliarityBreakdown?.formation ?? famOverall);
              const famMentality = Math.round(club.tacticalFamiliarityBreakdown?.mentality ?? famOverall);
              const famPressing = Math.round(club.tacticalFamiliarityBreakdown?.pressingStructure ?? famOverall);
              const famTone =
                famOverall >= 80
                  ? 'text-[#10B981]'
                  : famOverall >= 60
                  ? 'text-[#38BDF8]'
                  : 'text-amber-400';
              const famBarColor =
                famOverall >= 80
                  ? 'bg-[#10B981]'
                  : famOverall >= 60
                  ? 'bg-[#38BDF8]'
                  : 'bg-amber-400';
              const famStage =
                famOverall >= 85
                  ? lang === 'id'
                    ? 'Fluid'
                    : 'Fluid'
                  : famOverall >= 68
                  ? lang === 'id'
                    ? 'Terkendali'
                    : 'Accomplished'
                  : lang === 'id'
                  ? 'Beradaptasi'
                  : 'Awkward';

              return (
                <div className="mb-4 rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-display font-bold text-white">
                      {lang === 'id' ? 'Familiaritas Taktik Skuad' : 'Tactical Familiarity'}
                    </span>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <span className={`text-[11px] font-semibold ${famTone}`}>{famStage}</span>
                      <span className={`font-bold ${famTone}`}>{famOverall}%</span>
                    </div>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${famBarColor}`}
                      style={{ width: `${Math.max(5, Math.min(100, famOverall))}%` }}
                    />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[10px] text-slate-400 tabular-nums">
                    <div>
                      {lang === 'id' ? 'Formasi' : 'Shape'}:{' '}
                      <strong className="text-slate-200">{famFormation}%</strong>
                    </div>
                    <div className="text-center">
                      {lang === 'id' ? 'Mentalitas' : 'Mentality'}:{' '}
                      <strong className="text-slate-200">{famMentality}%</strong>
                    </div>
                    <div className="text-right">
                      {lang === 'id' ? 'Pressing' : 'Pressing'}:{' '}
                      <strong className="text-slate-200">{famPressing}%</strong>
                    </div>
                  </div>
                  {famOverall < 65 && (
                    <p className="mt-1.5 text-[11px] text-amber-300/90">
                      {lang === 'id'
                        ? 'Perubahan sistem menurunkan familiaritas — umpan meleset & celah posisi sementara meningkat hingga latihan & laga membangun kekompakan.'
                        : 'Recent system overhaul reduced familiarity — misplaced passes & defensive drift temporarily rise until training & matches rebuild cohesion.'}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* One-Tap Counter Presets & Low Role-Fit Warnings (Mobile-First) */}
            <TacticsQuickPresetsBar
              lang={lang}
              instructions={tactics.teamInstructions}
              slots={tactics.slots}
              players={career.players}
              onApplyPreset={(patch) =>
                commitTactics({
                  ...tactics,
                  teamInstructions: { ...tactics.teamInstructions, ...patch },
                })
              }
              onSelectSlot={(idx) => setSelectedSlotIdx(idx)}
            />

            {/* Three-Phase Tab Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                {lang === 'id' ? 'Instruksi Taktik 3-Fase' : 'Three-Phase Team Instructions'}
              </h2>
              <div className="grid w-full grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1 sm:w-auto">
                {(
                  [
                    ['IN_POSSESSION', lang === 'id' ? 'Pegang Bola' : 'In Possession'],
                    ['IN_TRANSITION', lang === 'id' ? 'Transisi' : 'In Transition'],
                    ['OUT_OF_POSSESSION', lang === 'id' ? 'Tanpa Bola' : 'Out of Poss.'],
                  ] as const
                ).map(([phaseKey, lbl]) => (
                  <button
                    key={phaseKey}
                    type="button"
                    onClick={() => setInstructionPhase(phaseKey)}
                    className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      instructionPhase === phaseKey
                        ? 'bg-[#152238] text-[#10B981]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* PHASE 1: IN POSSESSION */}
            {instructionPhase === 'IN_POSSESSION' && (
              <div className="mt-4 space-y-3.5">
                {/* Mentality */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Mentalitas Tim' : 'Team Mentality'}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {tactics.teamInstructions.mentality}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    {MENTALITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: { ...tactics.teamInstructions, mentality: opt.val },
                          })
                        }
                        className={`rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors truncate ${
                          tactics.teamInstructions.mentality === opt.val
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? opt.id : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Passing Directness */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Arah Umpan' : 'Passing Directness'}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {tactics.teamInstructions.directness}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    {DIRECTNESS_OPTIONS.map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: { ...tactics.teamInstructions, directness: opt.val },
                          })
                        }
                        className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          tactics.teamInstructions.directness === opt.val
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? opt.id : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tempo */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Tempo Permainan' : 'Tempo'}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {tactics.teamInstructions.tempo}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    {TEMPO_OPTIONS.map((opt) => {
                      const active =
                        tactics.teamInstructions.tempo === opt.val ||
                        (opt.val === 'Lower' && tactics.teamInstructions.tempo === 'Much Lower');
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            commitTactics({
                              ...tactics,
                              teamInstructions: { ...tactics.teamInstructions, tempo: opt.val },
                            })
                          }
                          className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {lang === 'id' ? opt.id : opt.en}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Attacking Width & Play Out of Defence */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-300">
                        {lang === 'id' ? 'Lebar Serangan' : 'Attacking Width'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                      {WIDTH_OPTIONS.map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            commitTactics({
                              ...tactics,
                              teamInstructions: { ...tactics.teamInstructions, width: opt.val },
                            })
                          }
                          className={`rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            tactics.teamInstructions.width === opt.val
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {lang === 'id' ? opt.id : opt.en}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        commitTactics({
                          ...tactics,
                          teamInstructions: {
                            ...tactics.teamInstructions,
                            playOutFromBack: !tactics.teamInstructions.playOutFromBack,
                          },
                        })
                      }
                      className={`flex min-h-[38px] items-center justify-between rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        tactics.teamInstructions.playOutFromBack
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-800 bg-[#0A1222] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span className="truncate">
                        {lang === 'id' ? 'Bangun dari Belakang' : 'Play Out of Defence'}
                      </span>
                      <span className="ml-2 font-mono text-[10px] font-bold">
                        {tactics.teamInstructions.playOutFromBack ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* PHASE 2: IN TRANSITION */}
            {instructionPhase === 'IN_TRANSITION' && (
              <div className="mt-4 space-y-3.5">
                {/* When Possession is Lost: Counter-Press vs Regroup */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Saat Kehilangan Bola' : 'When Possession Is Lost'}
                    </span>
                    <span className="font-mono text-[11px] text-sky-400">
                      {tactics.teamInstructions.counterPress
                        ? 'Counter-Press'
                        : tactics.teamInstructions.regroup
                        ? 'Regroup'
                        : 'Balanced'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    {[
                      {
                        key: 'CP',
                        label: lang === 'id' ? 'Counter-Press' : 'Counter-Press',
                        active: tactics.teamInstructions.counterPress,
                        onClick: () =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: {
                              ...tactics.teamInstructions,
                              counterPress: true,
                              regroup: false,
                            },
                          }),
                      },
                      {
                        key: 'BAL',
                        label: lang === 'id' ? 'Seimbang' : 'Balanced',
                        active: !tactics.teamInstructions.counterPress && !tactics.teamInstructions.regroup,
                        onClick: () =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: {
                              ...tactics.teamInstructions,
                              counterPress: false,
                              regroup: false,
                            },
                          }),
                      },
                      {
                        key: 'REG',
                        label: lang === 'id' ? 'Regroup' : 'Regroup',
                        active: tactics.teamInstructions.regroup,
                        onClick: () =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: {
                              ...tactics.teamInstructions,
                              counterPress: false,
                              regroup: true,
                            },
                          }),
                      },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={opt.onClick}
                        className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          opt.active
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* When Possession is Won: Counter-Attack vs Hold Shape */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Saat Merebut Bola' : 'When Possession Is Won'}
                    </span>
                    <span className="font-mono text-[11px] text-sky-400">
                      {tactics.teamInstructions.counterAttack ? 'Counter-Attack' : 'Hold Shape'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    <button
                      type="button"
                      onClick={() =>
                        commitTactics({
                          ...tactics,
                          teamInstructions: { ...tactics.teamInstructions, counterAttack: true },
                        })
                      }
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        tactics.teamInstructions.counterAttack
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'id' ? 'Serangan Balik Cepat' : 'Counter-Attack'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commitTactics({
                          ...tactics,
                          teamInstructions: { ...tactics.teamInstructions, counterAttack: false },
                        })
                      }
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        !tactics.teamInstructions.counterAttack
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'id' ? 'Jaga Bentuk Tim' : 'Hold Shape'}
                    </button>
                  </div>
                </div>

                {/* GK Distribution */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Distribusi Kiper' : 'GK Distribution'}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {tactics.teamInstructions.gkDistribution}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1 sm:grid-cols-4">
                    {GK_DIST_OPTIONS.map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: { ...tactics.teamInstructions, gkDistribution: opt.val },
                          })
                        }
                        className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          tactics.teamInstructions.gkDistribution === opt.val
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? opt.id : opt.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* PHASE 3: OUT OF POSSESSION */}
            {instructionPhase === 'OUT_OF_POSSESSION' && (
              <div className="mt-4 space-y-3.5">
                {/* Line of Engagement */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Garis Tekanan (Line of Engagement)' : 'Line of Engagement'}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {tactics.teamInstructions.lineOfEngagement}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    {LINE_HEIGHT_OPTIONS.map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: { ...tactics.teamInstructions, lineOfEngagement: opt.val },
                          })
                        }
                        className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          tactics.teamInstructions.lineOfEngagement === opt.val
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? opt.id : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Defensive Line */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Garis Pertahanan' : 'Defensive Line'}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {tactics.teamInstructions.defensiveLine}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    {LINE_HEIGHT_OPTIONS.map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: { ...tactics.teamInstructions, defensiveLine: opt.val },
                          })
                        }
                        className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          tactics.teamInstructions.defensiveLine === opt.val
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? opt.id : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Pressing Intensity */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Intensitas Pressing' : 'Pressing Intensity'}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {tactics.teamInstructions.pressing}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    {PRESSING_OPTIONS.map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          commitTactics({
                            ...tactics,
                            teamInstructions: { ...tactics.teamInstructions, pressing: opt.val },
                          })
                        }
                        className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          tactics.teamInstructions.pressing === opt.val
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? opt.id : opt.en}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tackling Approach: Tackle Harder vs Stay on Feet */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {lang === 'id' ? 'Gaya Tekel' : 'Tackling Approach'}
                    </span>
                    <span className="font-mono text-[11px] text-sky-400">
                      {tactics.teamInstructions.getStuckIn
                        ? lang === 'id'
                          ? 'Tekel Keras'
                          : 'Tackle Harder'
                        : lang === 'id'
                        ? 'Tetap Berdiri'
                        : 'Stay on Feet'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#0A1222] p-1">
                    <button
                      type="button"
                      onClick={() =>
                        commitTactics({
                          ...tactics,
                          teamInstructions: { ...tactics.teamInstructions, getStuckIn: false },
                        })
                      }
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        !tactics.teamInstructions.getStuckIn
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'id' ? 'Tetap Berdiri (Disiplin)' : 'Stay on Feet'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commitTactics({
                          ...tactics,
                          teamInstructions: { ...tactics.teamInstructions, getStuckIn: true },
                        })
                      }
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        tactics.teamInstructions.getStuckIn
                          ? 'bg-amber-500 text-[#070D1A] font-bold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'id' ? 'Tekel Keras (Agresif)' : 'Tackle Harder'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Live Match 2D Tactical Impact Strip + Deeper Phase Controls */}
            <div className="mt-4">
              <TacticalImpactStrip
                tactics={tactics}
                lang={lang}
                onPatchInstructions={(patch) =>
                  commitTactics({
                    ...tactics,
                    teamInstructions: { ...tactics.teamInstructions, ...patch },
                  })
                }
              />
            </div>
            </div>
          </section>

          {/* STARTING XI & BENCH SUBSTITUTIONS LIST */}
          <section className="flex flex-col rounded-xl border border-slate-800 bg-[#0E172A]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <h2 className="text-sm font-semibold text-white">
                {lang === 'id' ? 'Starting XI & Bangku Cadangan' : 'Starting XI & Substitutes'}
              </h2>
              <span className="text-xs text-slate-400">
                {lang === 'id' ? 'Klik untuk tukar posisi' : 'Click any two to swap'}
              </span>
            </div>

            {/* Automatic Medical Selection Warning Banner for Injured / Rehab (<80% Sharpness) / High-Risk Starters */}
            {(medicalSelectionAlert ||
              xiMedicalWarnings.injured.length > 0 ||
              xiMedicalWarnings.suspended.length > 0 ||
              xiMedicalWarnings.rehab.length > 0 ||
              xiMedicalWarnings.highRisk.length > 0) && (
              <div
                className={`border-b px-4 py-2.5 text-xs ${
                  medicalSelectionAlert?.severe ||
                  xiMedicalWarnings.injured.length > 0 ||
                  xiMedicalWarnings.suspended.length > 0
                    ? 'border-rose-500/35 bg-rose-950/35 text-rose-200'
                    : 'border-amber-500/35 bg-amber-950/30 text-amber-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="space-y-1">
                      {medicalSelectionAlert && (
                        <div className="font-semibold">
                          {medicalSelectionAlert.playerName}{' '}
                          <span className="font-normal">
                            {lang === 'id' ? medicalSelectionAlert.reasonId : medicalSelectionAlert.reasonEn}
                          </span>
                        </div>
                      )}
                      {xiMedicalWarnings.injured.length > 0 && (
                        <div>
                          <strong className="text-rose-300">
                            {lang === 'id'
                              ? 'Pemain tidak bisa bermain di Starting XI:'
                              : 'Unavailable in Starting XI:'}
                          </strong>{' '}
                          {xiMedicalWarnings.injured
                            .map((pl) => `${pl.name} (${lang === 'id' ? `Cedera ${Math.max(pl.injuryDays, pl.concussionProtocolDays ?? 0)} hari` : `Injured ${Math.max(pl.injuryDays, pl.concussionProtocolDays ?? 0)}d`})`)
                            .join(', ')}
                        </div>
                      )}
                      {xiMedicalWarnings.suspended.length > 0 && (
                        <div>
                          <strong className="text-rose-300">
                            {lang === 'id' ? 'Skorsing di Starting XI:' : 'Suspended in Starting XI:'}
                          </strong>{' '}
                          {xiMedicalWarnings.suspended
                            .map((pl) => `${pl.name} (SUS ${pl.suspendedMatches ?? 1})`)
                            .join(', ')}
                        </div>
                      )}
                      {xiMedicalWarnings.rehab.length > 0 && (
                        <div>
                          <strong className="text-amber-300">
                            {lang === 'id' ? 'Rehab / Latihan Ringan (<80% Tajam):' : 'Rehab / Light Training (<80% Sharp):'}
                          </strong>{' '}
                          {xiMedicalWarnings.rehab
                            .map((pl) => `${pl.name} (${Math.round(pl.sharpness)}%)`)
                            .join(', ')}
                        </div>
                      )}
                      {xiMedicalWarnings.highRisk.length > 0 && (
                        <div>
                          <strong className="text-orange-300">
                            {lang === 'id' ? 'Risiko Cedera Tinggi (<75% Kondisi):' : 'High Injury Risk (<75% Cond):'}
                          </strong>{' '}
                          {xiMedicalWarnings.highRisk
                            .map((pl) => `${pl.name} (${Math.round(pl.fitness)}%)`)
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {(xiMedicalWarnings.injured.length > 0 || xiMedicalWarnings.suspended.length > 0) &&
                      autoFixPreview.replacements.length > 0 && (
                        <button
                          type="button"
                          onClick={handleAutoFixUnavailableXI}
                          className="inline-flex items-center gap-1 rounded-md bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                        >
                          <Wand2 className="h-3 w-3" />
                          {lang === 'id'
                            ? `Ganti Otomatis (${autoFixPreview.replacements[0].inPlayer.name})`
                            : `Auto-Sub (${autoFixPreview.replacements[0].inPlayer.name})`}
                        </button>
                      )}
                    {medicalSelectionAlert && (
                      <button
                        type="button"
                        onClick={() => setMedicalSelectionAlert(null)}
                        className="rounded p-0.5 text-slate-400 hover:text-white"
                        aria-label="Dismiss medical warning"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-800/70 lg:max-h-[540px] lg:overflow-y-auto">
              {/* Starting XI Header */}
              <div className="flex items-center justify-between gap-2.5 bg-[#0A1222] px-3 py-2 text-[11px] font-medium text-slate-400">
                <span className="w-9 shrink-0 text-center">{lang === 'id' ? 'Pos' : 'Pos'}</span>
                <span className="min-w-0 flex-1">{lang === 'id' ? 'Starting XI' : 'Starting XI'}</span>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="w-12 text-right">{lang === 'id' ? 'Kondisi' : 'Cond.'}</span>
                  <span className="hidden w-16 text-right min-[420px]:inline-block">
                    {lang === 'id' ? 'Moral' : 'Morale'}
                  </span>
                  <span className="w-7" />
                </div>
              </div>

              {tactics.slots.map((slot, idx) => {
                const p = slot.playerId ? career.players[slot.playerId] : null;
                const isSelected =
                  (swapSource?.type === 'SLOT' && swapSource.idx === idx) ||
                  selectedSlotIdx === idx;
                const cond = p ? Math.round(p.fitness) : 0;
                const condVis = getConditionVisual(cond);
                const isRehabLight = Boolean(
                  p && p.injuryDays === 0 && (p.sharpness < 80 || p.individualIntensity === 'Rest'),
                );
                const m = p ? moraleLabel(p.morale, lang) : { text: '-', tone: 'text-slate-500' };
                const moraleDotColor =
                  !p
                    ? 'bg-slate-600'
                    : p.morale >= 80
                    ? 'bg-emerald-400'
                    : p.morale >= 65
                    ? 'bg-sky-400'
                    : p.morale >= 48
                    ? 'bg-amber-400'
                    : 'bg-rose-400';
                const injDaysLeft = p ? Math.max(p.injuryDays, p.concussionProtocolDays ?? 0) : 0;
                const isSus = Boolean(p && (p.suspendedMatches ?? 0) > 0);
                return (
                  <div
                    key={`${slot.position}_${idx}`}
                    onClick={() => handleSlotClick(idx)}
                    className={`flex cursor-pointer items-center justify-between gap-2.5 px-3 py-2.5 transition-colors ${
                      swapSource?.type === 'SLOT' && swapSource.idx === idx
                        ? 'bg-emerald-500/15'
                        : injDaysLeft > 0 || isSus
                        ? 'bg-rose-950/35 hover:bg-rose-950/50'
                        : isSelected
                        ? 'bg-slate-800/50'
                        : 'hover:bg-slate-800/35'
                    }`}
                  >
                    {/* Left: Position & Squad Number Badge */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`inline-flex h-6 w-9 shrink-0 items-center justify-center rounded border font-mono text-[11px] font-bold ${
                          injDaysLeft > 0 || isSus
                            ? 'border-rose-500/55 bg-rose-500/20 text-rose-300'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                        }`}
                      >
                        {slot.position}
                      </span>
                      {p && (
                        <span
                          title={lang === 'id' ? `Nomor Punggung #${p.shirtNumber}` : `Squad Number #${p.shirtNumber}`}
                          className="inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded border border-slate-700/80 bg-[#070D1A] px-1 font-mono text-[10px] font-bold text-slate-200 tabular-nums"
                        >
                          #{p.shirtNumber || idx + 1}
                        </span>
                      )}
                    </div>

                    {/* Middle: Name + Role & Rating */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (p) onInspectPlayer(p);
                          }}
                          className="min-w-0 truncate text-left text-sm font-semibold leading-tight text-white hover:text-emerald-300"
                        >
                          {p?.name ?? (lang === 'id' ? 'Kosong' : 'Empty')}
                        </button>
                        {p && (p.isAcademy || p.isEmergencyCallUp) && (
                          <span
                            title={
                              p.isGreyTrialist
                                ? lang === 'id'
                                  ? 'Trialist Darurat Akademi (Bebas Kuota Asing)'
                                  : 'Emergency Academy Trialist (Foreign-Quota Exempt)'
                                : lang === 'id'
                                ? 'Panggilan Darurat Akademi U-19 (Bebas Kuota Asing)'
                                : 'Emergency U-19 Academy Call-Up (Foreign-Quota Exempt)'
                            }
                            className="inline-flex shrink-0 items-center rounded border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-cyan-300"
                          >
                            {lang === 'id' ? 'Akademi' : 'U-19'}
                          </span>
                        )}
                        {injDaysLeft > 0 && (
                          <span className="inline-flex shrink-0 items-center rounded border border-rose-500/55 bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-rose-200 tabular-nums">
                            + {injDaysLeft}
                            {lang === 'id' ? 'h' : 'd'}
                          </span>
                        )}
                        {isSus && (
                          <span className="inline-flex shrink-0 items-center rounded border border-rose-500/60 bg-rose-600/25 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-rose-200">
                            SUS
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-400">
                        <span>{slot.role}</span>
                        {p && (
                          <span className="font-mono text-slate-300 tabular-nums">
                            {' • '}
                            {p.ca}
                          </span>
                        )}
                        {isRehabLight && (
                          <span className="ml-1.5 font-semibold text-amber-300">
                            · Rehab {Math.round(p!.sharpness)}%
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Compact Condition, Morale & Swap */}
                    <div className="flex shrink-0 items-center gap-2">
                      <div
                        className="flex w-12 flex-col items-end gap-1"
                        title={
                          condVis.isHighRisk
                            ? lang === 'id'
                              ? 'Risiko Cedera Tinggi (<75%)'
                              : 'High Injury Risk (<75%)'
                            : `${lang === 'id' ? 'Kondisi' : 'Condition'}: ${cond}%`
                        }
                      >
                        <span
                          className={`inline-flex items-center justify-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums ${condVis.badge}`}
                        >
                          {cond}%{condVis.isHighRisk ? '!' : ''}
                        </span>
                        <div className="h-1 w-10 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full ${condVis.bar}`}
                            style={{ width: `${Math.min(100, cond)}%` }}
                          />
                        </div>
                      </div>

                      {/* Narrow <420px: clean Morale dot badge; >=420px: Morale label */}
                      <span
                        title={`${lang === 'id' ? 'Moral' : 'Morale'}: ${m.text}`}
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-700/80 bg-[#0A1222] min-[420px]:hidden"
                      >
                        <span className={`h-2 w-2 rounded-full ${moraleDotColor}`} />
                      </span>
                      <span
                        title={`${lang === 'id' ? 'Moral' : 'Morale'}: ${m.text}`}
                        className={`hidden w-16 truncate text-right text-[11px] font-medium min-[420px]:inline-block ${m.tone}`}
                      >
                        {m.text}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSlotClick(idx);
                        }}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
                        title={lang === 'id' ? 'Tukar pemain' : 'Swap player'}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Bench Header */}
              <div className="flex items-center justify-between gap-2.5 bg-[#0A1222] px-3 py-2 text-[11px] font-medium text-slate-400">
                <span className="w-9 shrink-0 text-center">{lang === 'id' ? 'Pos' : 'Pos'}</span>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="truncate">
                    {lang === 'id'
                      ? `Cadangan & Skuad (${benchAndReserves.length})`
                      : `Substitutes & Squad (${benchAndReserves.length})`}
                  </span>
                  <button
                    type="button"
                    onClick={handleAutoBalanceBench}
                    className="shrink-0 rounded border border-slate-700 bg-[#152238] px-1.5 py-0.5 text-[10px] font-semibold text-[#38BDF8] transition-colors hover:border-[#38BDF8] hover:text-white whitespace-nowrap"
                    title={
                      lang === 'id'
                        ? 'Isi S1–S9 seimbang (1 GK, 2 BEK, 3 GEL, 3 PENY)'
                        : 'Auto-balance S1–S9 (1 GK, 2 DEF, 3 MID, 3 FWD)'
                    }
                  >
                    Auto S1–S9
                  </button>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="w-12 text-right">{lang === 'id' ? 'Kondisi' : 'Cond.'}</span>
                  <span className="hidden w-16 text-right min-[420px]:inline-block">
                    {lang === 'id' ? 'Moral' : 'Morale'}
                  </span>
                  <span className="w-7" />
                </div>
              </div>

              {benchAndReserves.map((p, idx) => {
                const isBenchSelected =
                  swapSource?.type === 'BENCH' && swapSource.playerId === p.id;
                const cond = Math.round(p.fitness);
                const condVis = getConditionVisual(cond);
                const isRehabLight =
                  p.injuryDays === 0 && (p.sharpness < 80 || p.individualIntensity === 'Rest');
                const m = moraleLabel(p.morale, lang);
                const moraleDotColor =
                  p.morale >= 80
                    ? 'bg-emerald-400'
                    : p.morale >= 65
                    ? 'bg-sky-400'
                    : p.morale >= 48
                    ? 'bg-amber-400'
                    : 'bg-rose-400';
                const isMatchdaySub = idx < 9;
                const injDaysLeft = Math.max(p.injuryDays, p.concussionProtocolDays ?? 0);
                const isSus = (p.suspendedMatches ?? 0) > 0;
                return (
                  <div
                    key={p.id}
                    onClick={() => handleBenchClick(p.id)}
                    className={`flex cursor-pointer items-center justify-between gap-2.5 px-3 py-2.5 transition-colors ${
                      isBenchSelected
                        ? 'bg-emerald-500/15'
                        : injDaysLeft > 0 || isSus
                        ? 'bg-rose-950/20 hover:bg-rose-950/35'
                        : 'hover:bg-slate-800/35'
                    }`}
                  >
                    {/* Left: Position & Squad Number Badge */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="inline-flex h-6 w-9 shrink-0 items-center justify-center rounded border border-slate-700/80 bg-[#0A1222] font-mono text-[11px] font-semibold text-slate-300">
                        {p.position}
                      </span>
                      <span
                        title={lang === 'id' ? `Nomor Punggung #${p.shirtNumber}` : `Squad Number #${p.shirtNumber}`}
                        className="inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded border border-slate-800 bg-[#070D1A] px-1 font-mono text-[10px] font-bold text-slate-400 tabular-nums"
                      >
                        #{p.shirtNumber || '—'}
                      </span>
                    </div>

                    {/* Middle: Name + Sub Slot & Rating */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectPlayer(p);
                          }}
                          className="min-w-0 truncate text-left text-sm font-semibold leading-tight text-slate-100 hover:text-emerald-300"
                        >
                          {p.name}
                        </button>
                        {(p.isAcademy || p.isEmergencyCallUp) && (
                          <span
                            title={
                              p.isGreyTrialist
                                ? lang === 'id'
                                  ? 'Trialist Darurat Akademi (Bebas Kuota Asing)'
                                  : 'Emergency Academy Trialist (Foreign-Quota Exempt)'
                                : lang === 'id'
                                ? 'Panggilan Darurat Akademi U-19 (Bebas Kuota Asing)'
                                : 'Emergency U-19 Academy Call-Up (Foreign-Quota Exempt)'
                            }
                            className="inline-flex shrink-0 items-center rounded border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-cyan-300"
                          >
                            {lang === 'id' ? 'Akademi' : 'U-19'}
                          </span>
                        )}
                        {injDaysLeft > 0 && (
                          <span className="inline-flex shrink-0 items-center rounded border border-rose-500/55 bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-rose-200 tabular-nums">
                            + {injDaysLeft}
                            {lang === 'id' ? 'h' : 'd'}
                          </span>
                        )}
                        {isSus && (
                          <span className="inline-flex shrink-0 items-center rounded border border-rose-500/60 bg-rose-600/25 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-rose-200">
                            SUS
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-400">
                        <span>{isMatchdaySub ? `S${idx + 1}` : lang === 'id' ? 'Cadangan' : 'Reserve'}</span>
                        <span className="font-mono text-slate-300 tabular-nums">
                          {' • '}
                          {p.ca}
                        </span>
                        {isRehabLight && (
                          <span className="ml-1.5 font-semibold text-amber-300">
                            · Rehab {Math.round(p.sharpness)}%
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Compact Condition, Morale & Swap */}
                    <div className="flex shrink-0 items-center gap-2">
                      <div
                        className="flex w-12 flex-col items-end gap-1"
                        title={
                          condVis.isHighRisk
                            ? lang === 'id'
                              ? 'Risiko Cedera Tinggi (<75%)'
                              : 'High Injury Risk (<75%)'
                            : `${lang === 'id' ? 'Kondisi' : 'Condition'}: ${cond}%`
                        }
                      >
                        <span
                          className={`inline-flex items-center justify-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums ${condVis.badge}`}
                        >
                          {cond}%{condVis.isHighRisk ? '!' : ''}
                        </span>
                        <div className="h-1 w-10 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full ${condVis.bar}`}
                            style={{ width: `${Math.min(100, cond)}%` }}
                          />
                        </div>
                      </div>

                      <span
                        title={`${lang === 'id' ? 'Moral' : 'Morale'}: ${m.text}`}
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-700/80 bg-[#0A1222] min-[420px]:hidden"
                      >
                        <span className={`h-2 w-2 rounded-full ${moraleDotColor}`} />
                      </span>
                      <span
                        title={`${lang === 'id' ? 'Moral' : 'Morale'}: ${m.text}`}
                        className={`hidden w-16 truncate text-right text-[11px] font-medium min-[420px]:inline-block ${m.tone}`}
                      >
                        {m.text}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBenchClick(p.id);
                        }}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
                        title={lang === 'id' ? 'Tukar ke Starting XI' : 'Swap into Starting XI'}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* COMPACT SLIDE-OVER SET PIECES DRAWER (MOBILE BOTTOM-SHEET) */}
      {setPiecesOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:items-stretch sm:justify-end"
          onClick={() => setSetPiecesOpen(false)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-slate-800 bg-[#0E172A] shadow-2xl sm:h-full sm:max-h-full sm:max-w-md sm:rounded-none sm:border-l sm:border-t-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 px-3 py-2.5 sm:px-5 sm:py-4">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-white">
                  {lang === 'id' ? 'Eksekutor & Skema Bola Mati' : 'Set Piece Takers & Routines'}
                </h3>
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Atur kapten, penendang utama, dan skema sepak pojok.'
                    : 'Assign captains, primary takers, and corner routines.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSetPiecesOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0A1222] text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 pb-8 sm:p-5">
              {(
                [
                  {
                    key: 'captainId',
                    labelId: 'Kapten Tim',
                    labelEn: 'Team Captain',
                  },
                  {
                    key: 'viceCaptainId',
                    labelId: 'Wakil Kapten',
                    labelEn: 'Vice-Captain',
                  },
                  {
                    key: 'penaltyTakerId',
                    labelId: 'Eksekutor Penalti',
                    labelEn: 'Penalty Taker',
                  },
                  {
                    key: 'freeKickTakerId',
                    labelId: 'Tendangan Bebas',
                    labelEn: 'Free Kick Taker',
                  },
                  {
                    key: 'cornerLeftId',
                    labelId: 'Sepak Pojok Kiri',
                    labelEn: 'Left Corner Taker',
                  },
                  {
                    key: 'cornerRightId',
                    labelId: 'Sepak Pojok Kanan',
                    labelEn: 'Right Corner Taker',
                  },
                ] as const
              ).map((field) => (
                <label key={field.key} className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    {lang === 'id' ? field.labelId : field.labelEn}
                  </span>
                  <select
                    value={defaultSetPieces[field.key] ?? ''}
                    onChange={(e) =>
                      onUpdateSetPieces?.({
                        ...defaultSetPieces,
                        [field.key]: e.target.value || null,
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#0A1222] px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                  >
                    <option value="">{lang === 'id' ? 'Otomatis' : 'Auto'}</option>
                    {squad.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.position} · CA {p.ca})
                      </option>
                    ))}
                  </select>
                </label>
              ))}

              {/* Attacking Corner Routine */}
              <div className="pt-2">
                <div className="mb-1.5 text-xs font-medium text-slate-300">
                  {lang === 'id' ? 'Skema Sepak Pojok Menyerang' : 'Attacking Corner Routine'}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CORNER_ATTACK_OPTIONS.map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() =>
                        onUpdateSetPieces?.({ ...defaultSetPieces, cornerRoutine: opt.val })
                      }
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        defaultSetPieces.cornerRoutine === opt.val
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {lang === 'id' ? opt.id : opt.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Defensive Corner Setup */}
              <div>
                <div className="mb-1.5 text-xs font-medium text-slate-300">
                  {lang === 'id' ? 'Pertahanan Sepak Pojok' : 'Defensive Corner Setup'}
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {CORNER_DEFENSE_OPTIONS.map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() =>
                        onUpdateSetPieces?.({ ...defaultSetPieces, cornerDefense: opt.val })
                      }
                      className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        defaultSetPieces.cornerDefense === opt.val
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {lang === 'id' ? opt.id : opt.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Throw-In Routine & Long-Throw Taker */}
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="text-xs font-medium text-slate-300">
                  {lang === 'id' ? 'Skema Lemparan ke Dalam' : 'Throw-In Routine'}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { val: 'SHORT_RECYCLE' as const, id: 'Pendek & Kontrol', en: 'Short Recycle' },
                    { val: 'LONG_BOX_BOMB' as const, id: 'Lemparan Jauh Kotak', en: 'Long Throw Box' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => {
                        const suggested = suggestLongThrowTaker(squad);
                        onUpdateSetPieces?.({
                          ...defaultSetPieces,
                          throwInRoutine: opt.val,
                          longThrowTakerId:
                            opt.val === 'LONG_BOX_BOMB'
                              ? defaultSetPieces.longThrowTakerId ?? suggested?.id ?? null
                              : defaultSetPieces.longThrowTakerId ?? null,
                        });
                      }}
                      className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        (defaultSetPieces.throwInRoutine ?? 'SHORT_RECYCLE') === opt.val
                          ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                          : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {lang === 'id' ? opt.id : opt.en}
                    </button>
                  ))}
                </div>

                {(defaultSetPieces.throwInRoutine ?? 'SHORT_RECYCLE') === 'LONG_BOX_BOMB' && (() => {
                  const rec = suggestLongThrowTaker(squad);
                  return (
                    <label className="block space-y-1 text-xs">
                      <div className="flex items-center justify-between text-slate-400">
                        <span>{lang === 'id' ? 'Eksekutor Lemparan Jauh' : 'Long Throw Taker'}</span>
                        {rec && (
                          <span className="font-mono text-[10px] text-cyan-300">
                            {lang === 'id' ? `Saran: ${rec.name}` : `Best: ${rec.name}`}
                          </span>
                        )}
                      </div>
                      <select
                        value={defaultSetPieces.longThrowTakerId ?? ''}
                        onChange={(e) =>
                          onUpdateSetPieces?.({
                            ...defaultSetPieces,
                            longThrowTakerId: e.target.value || null,
                          })
                        }
                        className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-[#0A1222] px-3 text-xs text-white outline-none focus:border-cyan-500"
                      >
                        <option value="" className="bg-[#0E172A]">
                          {lang === 'id' ? 'Otomatis (Pemain Terdekat)' : 'Auto (Nearest)'}
                        </option>
                        {squad
                          .filter((p) => p.position !== 'GK')
                          .map((p) => (
                            <option key={p.id} value={p.id} className="bg-[#0E172A]">
                              {p.name} ({p.position} · STR {p.attributes.strength} · CRS {p.attributes.crossing})
                            </option>
                          ))}
                      </select>
                    </label>
                  );
                })()}
              </div>

              {/* Kickoff Routine */}
              <div className="space-y-1.5 border-t border-slate-800 pt-3">
                <div className="text-xs font-medium text-slate-300">
                  {lang === 'id' ? 'Skema Kick-Off' : 'Kick-Off Routine'}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { val: 'SHORT_BUILDUP' as const, id: 'Build-Up', en: 'Build-Up' },
                    { val: 'DIRECT_LONG' as const, id: 'Bola Panjang', en: 'Direct Long' },
                    { val: 'WING_OVERLOAD' as const, id: 'Overload Sayap', en: 'Wing Overload' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() =>
                        onUpdateSetPieces?.({ ...defaultSetPieces, kickoffRoutine: opt.val })
                      }
                      className={`min-h-[40px] rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        (defaultSetPieces.kickoffRoutine ?? 'SHORT_BUILDUP') === opt.val
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {lang === 'id' ? opt.id : opt.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end border-t border-slate-800 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setSetPiecesOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Simpan & Tutup' : 'Save & Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
