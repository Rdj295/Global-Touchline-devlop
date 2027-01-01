import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  CloudRain,
  Crosshair,
  Flame,
  Megaphone,
  Moon,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Swords,
  Thermometer,
  Users,
  Wand2,
  Wind,
} from 'lucide-react';
import {
  CareerState,
  Club,
  Fixture,
  Language,
  MatchWeather30,
  OppositionInstruction,
  Player,
  TacticsConfig,
} from '../types/game';
import { TIER_LABELS } from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';
import { CUP_ROUND_LABELS, getCupDisplayName } from '../engine/cupEngine';
import { validateClubLineupFIFA } from '../engine/fmEngine';
import { buildAutoFixUnavailableXI } from '../engine/worldGenerator';
import { getPositionSuitability } from '../data/formations';
import {
  buildEmergencyAutoLineup,
  getEmergencyAcademyCallUps,
} from '../engine/livingAcademyEngine';
import { getMatchWeatherTelemetry } from '../engine/match2DEngine';
import { getMatchDerbyAtmosphere } from '../engine/rivalryEngine';
import { analyzeTacticalSynergiesAndRisks } from '../engine/tacticsEngine';
import { buildPreMatchStaffAdvisories, StaffBriefingAction } from '../engine/clubSystemsEngine';
import { computeClubStaffBonuses } from '../engine/staffEngine';
import {
  DuelPreset,
  buildClubH2H,
  calcLineRatings,
  getDuelMetrics,
  getPlayerAvgRatingText,
  getStartingXI,
  pickBestForPositions,
} from '../engine/preMatchBroadcast';
import { ClubBadge } from './ClubBadge';
import { TeamTalkModal } from './TeamTalkModal';
import { OppositionMatchupPanel } from './tactics/OppositionMatchupPanel';
import { QuickPickPresetMenu } from './tactics/QuickPickPresetMenu';
import {
  QuickPickPresetId,
  QuickPickStats,
  pickLineupByPreset,
} from '../engine/tacticalDepthEngine';

export interface PreMatchTalkPayload {
  moraleDelta: number;
  focusDelta: number;
  summaryId: string;
  summaryEn: string;
}

interface PreMatchBriefingProps {
  career: CareerState;
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  lang: Language;
  preMatchTalk?: PreMatchTalkPayload | null;
  onPreMatchTalkChange?: (talk: PreMatchTalkPayload | null) => void;
  oppositionInstructions?: Record<string, OppositionInstruction>;
  onUpdateOppositionInstructions?: (oi: Record<string, OppositionInstruction>) => void;
  onProceedToMatch: (autoKickOff: boolean, preMatchTalk?: PreMatchTalkPayload | null) => void;
  onUpdateTactics?: (tactics: TacticsConfig, extraPlayers?: Player[]) => void;
  onEditTactics: () => void;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onExecuteStaffBriefing?: (action: StaffBriefingAction) => void;
  onDismissStaffBriefing?: (actionId: string) => void;
  onTeamTalkSocialReaction?: (payload: {
    context: 'PRE_MATCH' | 'HALF_TIME';
    moraleDelta: number;
    focusDelta: number;
    branchLabelId?: string;
    branchLabelEn?: string;
    positiveCount?: number;
    negativeCount?: number;
    oppName?: string;
  }) => void;
}

type BriefingStep = 'COMPETITION' | 'HOME_TEAM' | 'AWAY_TEAM' | 'HEAD_TO_HEAD';

function shortLastName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName.slice(0, 11);
  const last = parts[parts.length - 1];
  return last.length > 11 ? `${last.slice(0, 10)}.` : last;
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export const PreMatchBriefing: React.FC<PreMatchBriefingProps> = ({
  career,
  fixture,
  homeClub,
  awayClub,
  lang,
  preMatchTalk: controlledTalk,
  onPreMatchTalkChange,
  oppositionInstructions = {},
  onUpdateOppositionInstructions,
  onProceedToMatch,
  onUpdateTactics,
  onEditTactics,
  onInspectPlayer,
  onInspectClub,
  onExecuteStaffBriefing,
  onDismissStaffBriefing,
  onTeamTalkSocialReaction,
}) => {
  const [step, setStep] = useState<BriefingStep>('COMPETITION');
  const [duelPreset, setDuelPreset] = useState<DuelPreset>('ST_VS_CB');
  const [teamTalkOpen, setTeamTalkOpen] = useState(false);
  const [localTalk, setLocalTalk] = useState<PreMatchTalkPayload | null>(null);
  const [fixAppliedMsg, setFixAppliedMsg] = useState<string | null>(null);

  const preMatchTalk = controlledTalk !== undefined ? controlledTalk : localTalk;
  const setPreMatchTalk = (next: PreMatchTalkPayload | null) => {
    setLocalTalk(next);
    onPreMatchTalkChange?.(next);
  };

  const userClub = career.clubs[career.userClubId];
  const homeXI = useMemo(() => getStartingXI(homeClub, career.players), [homeClub, career.players]);
  const awayXI = useMemo(() => getStartingXI(awayClub, career.players), [awayClub, career.players]);
  const oppClub = fixture.homeClubId === career.userClubId ? awayClub : homeClub;
  const oppXI = fixture.homeClubId === career.userClubId ? awayXI : homeXI;

  const homeRatings = useMemo(() => calcLineRatings(homeXI), [homeXI]);
  const awayRatings = useMemo(() => calcLineRatings(awayXI), [awayXI]);
  const h2h = useMemo(() => buildClubH2H(career, homeClub, awayClub), [career, homeClub, awayClub]);

  const weather = useMemo(() => {
    let wHash = 17;
    for (let i = 0; i < fixture.id.length; i++) {
      wHash = (wHash * 33 + fixture.id.charCodeAt(i)) % 997;
    }
    const wRoll = wHash % 10;
    const weatherKind: MatchWeather30 =
      wRoll < 3
        ? 'NIGHT_FLOODLIGHTS'
        : wRoll < 5
        ? 'CLEAR_DAY'
        : wRoll < 7
        ? 'TROPICAL_RAIN'
        : wRoll < 9
        ? 'HUMID_DUSK'
        : 'HEAVY_WIND';
    return getMatchWeatherTelemetry(weatherKind);
  }, [fixture.id]);
  const derby = useMemo(
    () => getMatchDerbyAtmosphere(career, homeClub.id, awayClub.id),
    [career, homeClub.id, awayClub.id],
  );

  // FIFA Lineup validation & auto-fix helpers (keeps kickoff 100% safe)
  const lineupValidation = useMemo(
    () => validateClubLineupFIFA(userClub, career.players),
    [userClub, career.players],
  );
  const foreignLimitExceeded = lineupValidation.foreignInXI > lineupValidation.maxForeignInXI;
  const unavailableStarters = useMemo(
    () => [
      ...lineupValidation.injuredInXI,
      ...lineupValidation.suspendedInXI.filter(
        (s) => !lineupValidation.injuredInXI.some((i) => i.id === s.id),
      ),
      ...lineupValidation.internationalDutyInXI.filter(
        (d) =>
          !lineupValidation.injuredInXI.some((i) => i.id === d.id) &&
          !lineupValidation.suspendedInXI.some((s) => s.id === d.id),
      ),
    ],
    [lineupValidation],
  );
  const emptySlotsInXI = lineupValidation.emptySlotsInXI;
  const kickoffBlocked =
    foreignLimitExceeded || unavailableStarters.length > 0 || emptySlotsInXI > 0;

  const autoFixPreview = useMemo(
    () => buildAutoFixUnavailableXI(userClub, career.players, lineupValidation.maxForeignInXI),
    [userClub, career.players, lineupValidation.maxForeignInXI],
  );
  const emergencyPlan = useMemo(
    () => getEmergencyAcademyCallUps(userClub, career.players, { seedHint: fixture.id }),
    [userClub, career.players, fixture.id],
  );
  const emergencyFixPreview = useMemo(
    () =>
      buildEmergencyAutoLineup(userClub, career.players, {
        mode: 'AUTO_FIX',
        maxForeignXI: lineupValidation.maxForeignInXI,
        seedHint: fixture.id,
      }),
    [userClub, career.players, lineupValidation.maxForeignInXI, fixture.id],
  );

  const [quickPickUndo, setQuickPickUndo] = useState<TacticsConfig | null>(null);
  const [lastQuickPick, setLastQuickPick] = useState<{
    mode: QuickPickPresetId;
    stats: QuickPickStats;
  } | null>(null);

  const handleQuickPickPreset = (mode: QuickPickPresetId) => {
    if (!onUpdateTactics) return;
    setQuickPickUndo(userClub.tactics);
    const eligiblePool = Object.values(career.players).filter(
      (p) =>
        p.clubId === userClub.id &&
        !(p.isLoanedOut && p.loanedFromClubId === userClub.id) &&
        !p.isGreyTrialist &&
        (mode === 'YOUTH' || !p.isAcademy || Boolean(p.isEmergencyCallUp)),
    );

    if (emergencyPlan.needsStartingXICallUp && mode !== 'YOUTH') {
      const emg = buildEmergencyAutoLineup(userClub, career.players, {
        mode: 'BEST_XI',
        formation: userClub.tactics.formation,
        maxForeignXI: lineupValidation.maxForeignInXI,
        seedHint: fixture.id,
      });
      const prevIds = new Set(userClub.tactics.slots.map((s) => s.playerId).filter(Boolean) as string[]);
      const nextPlayers = emg.nextTactics.slots
        .map((s) => (s.playerId ? career.players[s.playerId] : undefined))
        .filter((p): p is Player => Boolean(p));
      const nextIds = new Set(nextPlayers.map((p) => p.id));
      let changesCount = 0;
      for (const id of nextIds) if (!prevIds.has(id)) changesCount++;
      const n = Math.max(1, nextPlayers.length);
      onUpdateTactics(
        {
          ...userClub.tactics,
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
      return;
    }

    const result = pickLineupByPreset(
      mode,
      userClub.tactics.formation,
      userClub.tactics.slots,
      eligiblePool,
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
    onUpdateTactics(
      {
        ...userClub.tactics,
        slots: result.slots,
        benchIds: result.benchIds,
      },
      promotedAcademy.length > 0 ? promotedAcademy : undefined,
    );
    setLastQuickPick({ mode, stats: result.stats });
  };

  const handleUndoQuickPick = () => {
    if (!onUpdateTactics || !quickPickUndo) return;
    onUpdateTactics(quickPickUndo);
    setQuickPickUndo(null);
    setLastQuickPick(null);
  };

  const handleAutoFixLineup = () => {
    if (!onUpdateTactics) return;
    const needsEmergency =
      emptySlotsInXI > 0 ||
      autoFixPreview.replacements.length < unavailableStarters.length ||
      emergencyPlan.fitSeniorGkCount === 0;
    if (needsEmergency) {
      onUpdateTactics(
        emergencyFixPreview.nextTactics,
        emergencyFixPreview.newSyntheticTrialists,
      );
    } else {
      onUpdateTactics(autoFixPreview.nextTactics);
    }
    setFixAppliedMsg(
      lang === 'id'
        ? 'Starting XI berhasil diperbaiki otomatis!'
        : 'Starting XI auto-fixed successfully!',
    );
    window.setTimeout(() => setFixAppliedMsg(null), 3200);
  };

  const tiredStarters = useMemo(() => {
    const slots = userClub?.tactics?.slots ?? [];
    return slots
      .map((s) => (s.playerId ? { slot: s, player: career.players[s.playerId] } : null))
      .filter(
        (x): x is { slot: (typeof slots)[number]; player: Player } =>
          Boolean(x && x.player) &&
          x!.player.injuryDays === 0 &&
          (x!.player.suspendedMatches ?? 0) === 0 &&
          !x!.player.onInternationalDuty &&
          x!.player.fitness < 78,
      )
      .sort((a, b) => a.player.fitness - b.player.fitness);
  }, [userClub, career.players]);

  const handleAutoRotateTiredXI = () => {
    if (!onUpdateTactics || !userClub || tiredStarters.length === 0) return;
    const nextSlots = userClub.tactics.slots.map((s) => ({ ...s }));
    const xiSet = new Set(nextSlots.map((s) => s.playerId).filter(Boolean) as string[]);
    const isForeignPlayer = (p: Player) => p.nationality !== userClub.country;
    let foreignCount = nextSlots.reduce((cnt, s) => {
      const p = s.playerId ? career.players[s.playerId] : null;
      return cnt + (p && isForeignPlayer(p) ? 1 : 0);
    }, 0);

    const pool = Object.values(career.players).filter(
      (p) =>
        p.clubId === userClub.id &&
        !p.isAcademy &&
        !(p.isLoanedOut && p.loanedFromClubId === userClub.id) &&
        !xiSet.has(p.id) &&
        p.injuryDays === 0 &&
        (p.suspendedMatches ?? 0) === 0 &&
        !p.onInternationalDuty &&
        p.fitness >= 80,
    );

    const usedIds = new Set<string>();
    let swapped = 0;

    for (const { slot, player: starter } of tiredStarters) {
      let best: Player | null = null;
      let bestScore = -1;
      for (const cand of pool) {
        if (usedIds.has(cand.id)) continue;
        if (slot.position === 'GK' && cand.position !== 'GK') continue;
        if (slot.position !== 'GK' && cand.position === 'GK') continue;
        const deltaForeign = (isForeignPlayer(cand) ? 1 : 0) - (isForeignPlayer(starter) ? 1 : 0);
        if (foreignCount + deltaForeign > lineupValidation.maxForeignInXI) continue;
        const suit = getPositionSuitability(cand.position, cand.secondaryPositions, slot.position);
        const score = suit * 50 + cand.fitness * 0.4 + cand.ca * 0.35;
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }
      if (best) {
        usedIds.add(best.id);
        foreignCount += (isForeignPlayer(best) ? 1 : 0) - (isForeignPlayer(starter) ? 1 : 0);
        const targetIdx = nextSlots.findIndex((s) => s.slotIndex === slot.slotIndex);
        if (targetIdx >= 0) {
          nextSlots[targetIdx] = { ...nextSlots[targetIdx], playerId: best.id };
          swapped++;
        }
      }
    }

    if (swapped > 0) {
      onUpdateTactics({ ...userClub.tactics, slots: nextSlots });
      setFixAppliedMsg(
        lang === 'id'
          ? `${swapped} pemain kelelahan (<78%) dirotasi otomatis dengan pemain segar!`
          : `${swapped} tired starter(s) (<78%) rotated automatically for fresh legs!`,
      );
      window.setTimeout(() => setFixAppliedMsg(null), 3200);
    }
  };

  const handleEnterMatch = () => {
    if (kickoffBlocked && onUpdateTactics) {
      handleAutoFixLineup();
      return;
    }
    onProceedToMatch(true, preMatchTalk);
  };

  const matchupSynergy = useMemo(
    () =>
      analyzeTacticalSynergiesAndRisks(
        userClub?.tactics,
        career.players,
        userClub,
        oppClub,
        oppClub?.tactics,
      ),
    [userClub, oppClub, career.players],
  );
  const synergyPct = useMemo(
    () =>
      Math.max(
        40,
        Math.min(
          99,
          Math.round(
            72 +
              (matchupSynergy.clampedTeamPassAccuracyBonus +
                matchupSynergy.clampedTeamShotXgBonus) *
                100,
          ),
        ),
      ),
    [matchupSynergy],
  );
  const staffBonuses = useMemo(
    () =>
      computeClubStaffBonuses(
        career.userClubId,
        career.staff,
        career.managerProfile,
      ),
    [career.userClubId, career.staff, career.managerProfile],
  );
  const staffAdvisories = useMemo(
    () => buildPreMatchStaffAdvisories(career, fixture, staffBonuses).slice(0, 3),
    [career, fixture, staffBonuses],
  );
  const dangerOpponents = useMemo(
    () =>
      oppXI
        .filter((p) => p.position !== 'GK')
        .sort((a, b) => b.ca - a.ca)
        .slice(0, 3),
    [oppXI],
  );

  const toggleOiFlag = (
    playerId: string,
    flag: 'tightMarking' | 'triggerPress' | 'tackleHarder',
  ) => {
    if (!onUpdateOppositionInstructions) return;
    const cur: OppositionInstruction = oppositionInstructions[playerId] ?? {
      playerId,
      tightMarking: false,
      triggerPress: false,
      tackleHarder: false,
    };
    onUpdateOppositionInstructions({
      ...oppositionInstructions,
      [playerId]: { ...cur, [flag]: !cur[flag] },
    });
  };

  const compLabel = fixture.cupId
    ? `${getCupDisplayName(fixture.cupId, lang)}${
        fixture.cupRound ? ` · ${CUP_ROUND_LABELS[fixture.cupRound]?.[lang] ?? fixture.cupRound}` : ''
      }`
    : fixture.isPreSeason || fixture.week <= 0
    ? lang === 'id'
      ? 'Uji Coba Pramusim'
      : 'Pre-Season Friendly'
    : homeClub.worldLeagueId
    ? `${getLeagueMeta(homeClub.worldLeagueId).name} · ${
        lang === 'id' ? `Pekan ${fixture.week}` : `Matchweek ${fixture.week}`
      }`
    : `${TIER_LABELS[fixture.tier][lang]} · ${
        lang === 'id' ? `Pekan ${fixture.week}` : `Matchweek ${fixture.week}`
      }`;

  // Helper to resolve bench players for any club
  const getClubBench = (club: Club): Player[] => {
    const xiIds = new Set(club.tactics.slots.map((s) => s.playerId).filter(Boolean) as string[]);
    const benchFromTactics = (club.tactics.benchIds ?? [])
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p) && !xiIds.has(p.id));
    if (benchFromTactics.length >= 5) return benchFromTactics.slice(0, 9);
    const extras = Object.values(career.players)
      .filter(
        (p) =>
          p.clubId === club.id &&
          !xiIds.has(p.id) &&
          !benchFromTactics.some((b) => b.id === p.id) &&
          p.injuryDays === 0 &&
          !(p.isLoanedOut && p.loanedFromClubId === club.id),
      )
      .sort((a, b) => Number(a.isAcademy) - Number(b.isAcademy) || b.ca - a.ca);
    return [...benchFromTactics, ...extras].slice(0, 9);
  };

  const homeBench = useMemo(() => getClubBench(homeClub), [homeClub, career.players]);
  const awayBench = useMemo(() => getClubBench(awayClub), [awayClub, career.players]);

  const getClubCaptainId = (club: Club, xi: Player[]): string | null => {
    const explicit = club.captainOrder?.[0] ?? club.setPieceTakers?.captainId;
    if (explicit && xi.some((p) => p.id === explicit)) return explicit;
    return xi.slice().sort((a, b) => b.attributes.determination + b.age - (a.attributes.determination + a.age))[0]?.id ?? null;
  };

  // Key Duel matchup for Tab 4
  const duelPair = useMemo(() => {
    if (duelPreset === 'ST_VS_CB') {
      return {
        home: pickBestForPositions(homeXI, ['ST', 'AM', 'LW', 'RW']),
        away: pickBestForPositions(awayXI, ['CB', 'DM']),
      };
    }
    if (duelPreset === 'MID_VS_DM') {
      return {
        home: pickBestForPositions(homeXI, ['AM', 'CM', 'DM']),
        away: pickBestForPositions(awayXI, ['DM', 'CM', 'AM']),
      };
    }
    return {
      home: pickBestForPositions(homeXI, ['LW', 'RW', 'ST']),
      away: pickBestForPositions(awayXI, ['RB', 'LB', 'CB']),
    };
  }, [duelPreset, homeXI, awayXI]);

  const duelMetrics = useMemo(() => {
    if (!duelPair.home || !duelPair.away) return [];
    return getDuelMetrics(duelPair.home, duelPair.away, duelPreset, lang).slice(0, 4);
  }, [duelPair, duelPreset, lang]);

  const steps: Array<{ id: BriefingStep; num: string; label: string }> = [
    { id: 'COMPETITION', num: '1', label: lang === 'id' ? 'KOMPETISI' : 'COMPETITION' },
    { id: 'HOME_TEAM', num: '2', label: lang === 'id' ? 'TIM KANDANG' : 'HOME TEAM' },
    { id: 'AWAY_TEAM', num: '3', label: lang === 'id' ? 'TIM TANDANG' : 'AWAY TEAM' },
    { id: 'HEAD_TO_HEAD', num: '4', label: 'HEAD-TO-HEAD' },
  ];

  // Reusable Lineup Pitch Renderer for Steps 2 & 3 (Side-by-Side Landscape)
  const renderTeamLineupStep = (club: Club, xi: Player[], bench: Player[], isHome: boolean) => {
    const ratings = isHome ? homeRatings : awayRatings;
    const avgAge =
      xi.length > 0 ? (xi.reduce((s, p) => s + p.age, 0) / xi.length).toFixed(1) : '—';
    const captainId = getClubCaptainId(club, xi);
    const isUserClub = club.id === career.userClubId;

    return (
      <div className="flex flex-col gap-3">
        {/* Main Side-by-Side Row: Left Summary (lg:w-1/3) + Right Tactical Pitch (lg:w-2/3) */}
        <div className="flex flex-col gap-4 lg:flex-row">
          {/* Left Summary Panel (lg:w-1/3) */}
          <div className="flex shrink-0 flex-col justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0B1426] p-3.5 lg:w-1/3">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <ClubBadge
                  shortName={club.shortName}
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  size={38}
                />
                <div className="min-w-0">
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 font-display text-[9px] font-bold uppercase tracking-wider ${
                      isHome
                        ? 'bg-[#1d63dc]/25 text-[#38BDF8]'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {isHome
                      ? lang === 'id'
                        ? 'Kandang'
                        : 'Home'
                      : lang === 'id'
                      ? 'Tandang'
                      : 'Away'}
                  </span>
                  <h2 className="mt-0.5 truncate font-display text-sm font-bold text-white sm:text-base">
                    {club.name}
                  </h2>
                </div>
              </div>

              {/* Formation Badge + OVR + Avg Age */}
              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded border border-[#1d63dc]/40 bg-[#071124] p-1.5 text-center">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    {lang === 'id' ? 'FORMASI' : 'SHAPE'}
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-extrabold text-[#38BDF8] tabular-nums">
                    {club.tactics.formation}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-[#070D1A] p-1.5 text-center">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    OVR
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-extrabold text-emerald-300 tabular-nums">
                    {ratings.overall}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-[#070D1A] p-1.5 text-center">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                    {lang === 'id' ? 'USIA RATA' : 'AVG AGE'}
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-extrabold text-white tabular-nums">
                    {avgAge}
                  </div>
                </div>
              </div>

              {/* Sector ratings strip */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded border border-slate-800/80 bg-[#070D1A] px-1.5 py-1">
                  <div className="text-[10.5px] uppercase text-slate-400">ATT</div>
                  <div className="font-mono text-xs font-bold text-rose-300 tabular-nums">{ratings.att}</div>
                </div>
                <div className="rounded border border-slate-800/80 bg-[#070D1A] px-1.5 py-1">
                  <div className="text-[10.5px] uppercase text-slate-400">MID</div>
                  <div className="font-mono text-xs font-bold text-emerald-300 tabular-nums">{ratings.mid}</div>
                </div>
                <div className="rounded border border-slate-800/80 bg-[#070D1A] px-1.5 py-1">
                  <div className="text-[10.5px] uppercase text-slate-400">DEF</div>
                  <div className="font-mono text-xs font-bold text-sky-300 tabular-nums">{ratings.def}</div>
                </div>
              </div>
            </div>

            {isUserClub && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={onEditTactics}
                  className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border border-slate-700 bg-[#111D34] px-2 text-[10px] font-semibold text-slate-200 hover:border-[#38BDF8] hover:text-white whitespace-nowrap"
                >
                  <Sliders className="h-3 w-3" />
                  <span>{lang === 'id' ? 'Edit Taktik' : 'Edit Tactics'}</span>
                </button>
                {kickoffBlocked && onUpdateTactics && (
                  <button
                    type="button"
                    onClick={handleAutoFixLineup}
                    className="inline-flex h-7 items-center gap-1 rounded bg-amber-500 px-2 text-[10px] font-bold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>{lang === 'id' ? 'Auto-Fix XI' : 'Auto-Fix XI'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right Tactical Pitch (lg:w-2/3) — Horizontal Landscape Pitch with Starting XI */}
          <div className="relative flex aspect-[16/10] min-h-[260px] w-full overflow-hidden rounded-xl border border-emerald-500/35 bg-[#0b3d24] sm:min-h-[340px] lg:w-2/3">
            {/* Crisp Horizontal Pitch Markings SVG */}
            <svg
              viewBox="0 0 600 340"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {/* Mowed stripes */}
              {Array.from({ length: 10 }, (_, idx) => (
                <rect
                  key={idx}
                  x={idx * 60}
                  y={0}
                  width={60}
                  height={340}
                  fill={idx % 2 === 0 ? '#0e4c2d' : '#0b4227'}
                />
              ))}
              {/* Pitch Lines */}
              <g stroke="rgba(255,255,255,0.28)" strokeWidth="1.8" fill="none">
                <rect x="18" y="16" width="564" height="308" rx="2" />
                <line x1="300" y1="16" x2="300" y2="324" />
                <circle cx="300" cy="170" r="46" />
                <circle cx="300" cy="170" r="2.5" fill="rgba(255,255,255,0.4)" />
                {/* Left Penalty Area */}
                <rect x="18" y="76" width="84" height="188" />
                <rect x="18" y="122" width="30" height="96" />
                {/* Right Penalty Area */}
                <rect x="498" y="76" width="84" height="188" />
                <rect x="552" y="122" width="30" height="96" />
              </g>
            </svg>

            {/* Starting XI Portraits & Jersey Numbers */}
            <div className="relative z-10 h-full w-full">
              {club.tactics.slots.map((slot, idx) => {
                const pl = slot.playerId ? career.players[slot.playerId] : null;
                // Map vertical formation coords (x: 0..100 width, y: 0..100 bottom-to-top) -> landscape pitch (left GK -> right ST)
                const rawDepth = slot.position === 'GK' ? 9 : Math.max(18, Math.min(89, 100 - slot.y));
                const leftPct = isHome ? rawDepth : 100 - rawDepth;
                const topPct = Math.max(12, Math.min(88, isHome ? slot.x : 100 - slot.x));
                const isCaptain = Boolean(pl && pl.id === captainId);
                const isUnavailable = Boolean(
                  pl && (pl.injuryDays > 0 || (pl.suspendedMatches ?? 0) > 0 || pl.onInternationalDuty),
                );

                return (
                  <button
                    key={`${club.id}_slot_${idx}`}
                    type="button"
                    onClick={() => pl && onInspectPlayer(pl)}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none"
                  >
                    <div className="relative">
                      {/* Circular Portrait / Jersey Token */}
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 shadow-md transition-transform group-hover:scale-110 sm:h-9 sm:w-9 ${
                          isUnavailable ? 'ring-2 ring-rose-500' : ''
                        }`}
                        style={{
                          backgroundColor: slot.position === 'GK' ? '#F59E0B' : club.primaryColor,
                          borderColor: slot.position === 'GK' ? '#0F172A' : club.secondaryColor || '#FFFFFF',
                        }}
                      >
                        <span className="font-mono text-[11px] font-extrabold text-white drop-shadow">
                          {pl ? pl.shirtNumber : '?'}
                        </span>
                      </div>

                      {/* Captain Armband (C) */}
                      {isCaptain && (
                        <span
                          title={lang === 'id' ? 'Kapten' : 'Captain'}
                          className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-slate-950 bg-amber-400 font-mono text-[9px] font-black text-slate-950 shadow"
                        >
                          C
                        </span>
                      )}

                      {/* Subtle initials mini-badge on bottom-left */}
                      {pl && (
                        <span className="absolute -bottom-0.5 -left-1 rounded bg-slate-950/90 px-1 font-mono text-[7.5px] font-bold text-slate-200">
                          {getInitials(pl.name)}
                        </span>
                      )}
                    </div>

                    {/* Last Name Pill */}
                    <span className="mt-0.5 max-w-[78px] truncate rounded bg-[#070D1A]/90 px-1.5 py-0.5 text-[9.5px] font-semibold leading-none text-white shadow whitespace-nowrap">
                      {pl ? shortLastName(pl.name) : slot.position}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Horizontal Bench Strip */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/90 bg-[#0B1426] px-3 py-2.5 sm:flex-nowrap">
          <span className="shrink-0 font-display text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
            {lang === 'id' ? 'PEMAIN PENGGANTI' : 'SUBSTITUTES'} ({bench.length})
          </span>
          <div className="h-4 w-px shrink-0 bg-slate-800" aria-hidden="true" />
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            {bench.map((bp) => (
              <button
                key={bp.id}
                type="button"
                onClick={() => onInspectPlayer(bp)}
                className="flex h-7 shrink-0 items-center gap-1.5 rounded border border-slate-800 bg-[#070D1A] px-2 text-[10.5px] transition-colors hover:border-[#38BDF8] hover:text-white whitespace-nowrap"
              >
                <span className="font-mono text-[10px] font-bold text-slate-400 tabular-nums">
                  #{bp.shirtNumber}
                </span>
                <span className="font-mono text-[9.5px] font-bold text-[#38BDF8]">{bp.position}</span>
                <span className="font-semibold text-slate-200">{shortLastName(bp.name)}</span>
                <span className="font-mono text-[9.5px] text-emerald-300 tabular-nums">{bp.ca}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* 1. Top Stepper Bar + Prominent Kickoff CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-[#0B1426] px-3 py-2.5">
        <nav
          aria-label={lang === 'id' ? 'Tahapan Pratinjau Laga' : 'Pre-Match Briefing Steps'}
          className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {steps.map((s) => {
            const active = step === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`flex h-7 shrink-0 items-center gap-1 rounded px-2.5 font-display text-[10px] tracking-wider transition-colors whitespace-nowrap sm:text-[11px] ${
                  active
                    ? 'bg-[#1d63dc] font-bold text-white'
                    : 'font-semibold text-slate-300 hover:bg-[#13223D] hover:text-white'
                }`}
              >
                <span className={active ? 'text-sky-200' : 'text-slate-500'}>{s.num}</span>
                <span aria-hidden="true" className={active ? 'text-sky-200' : 'text-slate-600'}>
                  •
                </span>
                <span>{s.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Prominent MASUK KE PERTANDINGAN > CTA */}
        <div className="flex shrink-0 items-center gap-1.5">
          {kickoffBlocked && onUpdateTactics && (
            <button
              type="button"
              onClick={handleAutoFixLineup}
              className="flex h-7 items-center gap-1 rounded border border-amber-400/70 bg-amber-500/20 px-2 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30 whitespace-nowrap"
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>{lang === 'id' ? 'Perbaiki XI' : 'Fix XI'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleEnterMatch}
            className="gt-pressable flex h-8 shrink-0 items-center gap-1 rounded bg-emerald-600 px-3 font-display text-[10.5px] font-bold tracking-wider text-white shadow-sm transition-colors hover:bg-emerald-500 whitespace-nowrap sm:text-[11px]"
          >
            <Play className="h-3 w-3 fill-current" />
            <span>
              {kickoffBlocked
                ? lang === 'id'
                  ? 'AUTO-FIX & MASUK'
                  : 'AUTO-FIX & PLAY'
                : lang === 'id'
                ? 'MASUK KE PERTANDINGAN'
                : 'ENTER MATCH'}
            </span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Feedback Banner if Auto-Fix applied */}
      {fixAppliedMsg && (
        <div className="shrink-0 rounded border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-center text-[11px] font-semibold text-emerald-200">
          {fixAppliedMsg}
        </div>
      )}

      {/* Pre-Match Fitness & Fatigue Warning with 1-Tap Auto-Rotate */}
      {!kickoffBlocked && tiredStarters.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/45 bg-amber-950/35 px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate">
              <strong>
                {lang === 'id'
                  ? `Peringatan Kebugaran (${tiredStarters.length} starter <78%):`
                  : `Fitness Warning (${tiredStarters.length} starter(s) <78%):`}
              </strong>{' '}
              {tiredStarters
                .slice(0, 3)
                .map((x) => `${x.player.name} (${Math.round(x.player.fitness)}%)`)
                .join(', ')}
              {tiredStarters.length > 3 ? ` +${tiredStarters.length - 3}` : ''}
            </span>
          </div>
          {onUpdateTactics && (
            <button
              type="button"
              onClick={handleAutoRotateTiredXI}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-amber-400/60 bg-amber-500/20 px-2.5 font-display text-[10px] font-bold tracking-wider text-amber-100 transition-colors hover:bg-amber-500/35 whitespace-nowrap"
            >
              <Wand2 className="h-3 w-3" />
              <span>{lang === 'id' ? 'Rotasi Otomatis XI' : 'Auto-Fix Fitness'}</span>
            </button>
          )}
        </div>
      )}

      {/* 2. STEP CONTENT (natural flow) */}
      {step === 'COMPETITION' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Match Showcase & Atmosphere (lg:col-span-7) */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800/90 bg-gradient-to-br from-[#0E1B33] via-[#0B1426] to-[#081020] p-4 lg:col-span-7">
            {/* Competition & Weather Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-display text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                    {compLabel}
                  </span>
                  {derby && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-rose-300">
                      <Flame className="h-2.5 w-2.5" />
                      {lang === 'id' ? derby.derbyNameId : derby.derbyNameEn}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {homeClub.stadium} · {fixture.date}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 rounded border border-slate-800 bg-[#070D1A] px-2 py-1 text-[10px] text-slate-300">
                {weather.weather === 'TROPICAL_RAIN' ? (
                  <CloudRain className="h-3.5 w-3.5 text-sky-400" />
                ) : weather.weather === 'NIGHT_FLOODLIGHTS' ? (
                  <Moon className="h-3.5 w-3.5 text-indigo-300" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                )}
                <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                  <Thermometer className="h-3 w-3 text-slate-400" />
                  {weather.tempC}°C
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono tabular-nums text-slate-400">
                  <Wind className="h-3 w-3" />
                  {weather.windKmh}km/h
                </span>
              </div>
            </div>

            {/* Dual Club Hero Banner */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-2">
              <button
                type="button"
                onClick={() => onInspectClub?.(homeClub.id)}
                className="group flex flex-col items-center text-center"
              >
                <ClubBadge
                  shortName={homeClub.shortName}
                  primaryColor={homeClub.primaryColor}
                  secondaryColor={homeClub.secondaryColor}
                  size={48}
                />
                <div className="mt-1.5 max-w-full truncate font-display text-sm font-bold text-white group-hover:text-[#38BDF8]">
                  {homeClub.name}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                  <span className="text-[#38BDF8] font-bold">{homeClub.tactics.formation}</span>
                  <span>·</span>
                  <span>OVR {homeRatings.overall}</span>
                </div>
              </button>

              <div className="flex flex-col items-center px-2">
                <span className="rounded border border-slate-700 bg-[#070D1A] px-2.5 py-1 font-display text-xs font-extrabold tracking-widest text-slate-200">
                  VS
                </span>
                <span className="mt-1 font-mono text-[9.5px] text-slate-400">
                  {lang === 'id' ? 'KANDANG — TANDANG' : 'HOME — AWAY'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onInspectClub?.(awayClub.id)}
                className="group flex flex-col items-center text-center"
              >
                <ClubBadge
                  shortName={awayClub.shortName}
                  primaryColor={awayClub.primaryColor}
                  secondaryColor={awayClub.secondaryColor}
                  size={48}
                />
                <div className="mt-1.5 max-w-full truncate font-display text-sm font-bold text-white group-hover:text-[#38BDF8]">
                  {awayClub.name}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                  <span className="text-amber-300 font-bold">{awayClub.tactics.formation}</span>
                  <span>·</span>
                  <span>OVR {awayRatings.overall}</span>
                </div>
              </button>
            </div>

            {/* Bottom Pre-Match Quick Controls (Team Talk & Edit Tactics) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTeamTalkOpen(true)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    preMatchTalk
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-[#1d63dc]/60 bg-[#1d63dc]/20 text-sky-200 hover:bg-[#1d63dc]/35'
                  }`}
                >
                  <Megaphone className="h-3.5 w-3.5" />
                  <span>
                    {preMatchTalk
                      ? lang === 'id'
                        ? 'Team Talk Selesai'
                        : 'Team Talk Done'
                      : lang === 'id'
                      ? 'Team Talk Ruang Ganti'
                      : 'Pre-Match Team Talk'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onEditTactics}
                  className="inline-flex h-8 items-center gap-1.5 rounded border border-slate-700 bg-[#111D34] px-2.5 text-[11px] font-semibold text-slate-200 hover:border-slate-500 hover:text-white whitespace-nowrap"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'Atur Taktik' : 'Tactics'}</span>
                </button>
                {onUpdateTactics && (
                  <QuickPickPresetMenu
                    lang={lang}
                    compact
                    onSelectPreset={handleQuickPickPreset}
                    lastApplied={lastQuickPick}
                    onUndo={handleUndoQuickPick}
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => setStep('HOME_TEAM')}
                className="inline-flex h-8 items-center gap-1 text-[11px] font-semibold text-[#38BDF8] hover:text-white whitespace-nowrap"
              >
                <span>{lang === 'id' ? 'Lihat Susunan Pemain' : 'View Lineups'}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Right: Tactical Brief, Danger Men & Staff Advisories (lg:col-span-5) */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            {/* FIFA Readiness Box */}
            <div
              className={`rounded-lg border p-2.5 ${
                kickoffBlocked
                  ? 'border-rose-500/55 bg-rose-950/35'
                  : 'border-emerald-500/35 bg-[#0B1426]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-white">
                  {kickoffBlocked ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                  ) : (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  {lang === 'id' ? 'Kesiapan Skuad' : 'Squad Readiness'}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {lang === 'id' ? 'Sinergi' : 'Synergy'} {synergyPct}%
                </span>
              </div>
              {kickoffBlocked ? (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-rose-200">
                  <span>
                    {lang === 'id'
                      ? `${unavailableStarters.length} pemain tidak siap / kuota asing berlebih.`
                      : `${unavailableStarters.length} unavailable starters / foreign cap exceeded.`}
                  </span>
                  {onUpdateTactics && (
                    <button
                      type="button"
                      onClick={handleAutoFixLineup}
                      className="shrink-0 rounded bg-amber-400 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-300"
                    >
                      Auto-Fix
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-slate-300">
                  {lang === 'id'
                    ? 'Starting XI valid & siap bertanding sesuai regulasi FIFA.'
                    : 'Starting XI verified & match-ready under FIFA competition rules.'}
                </p>
              )}
            </div>

            {/* Opposition Danger Men (Quick OI Toggles) */}
            <div className="rounded-lg border border-slate-800/90 bg-[#0B1426] p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-display text-[10.5px] font-bold uppercase tracking-wider text-amber-300">
                  <Crosshair className="h-3.5 w-3.5" />
                  {lang === 'id' ? 'Pemain Berbahaya Lawan' : 'Opposition Threats'}
                </span>
                <span className="text-[10px] text-slate-400">{oppClub.shortName}</span>
              </div>
              <div className="space-y-1">
                {dangerOpponents.map((op) => {
                  const oi = oppositionInstructions[op.id];
                  return (
                    <div
                      key={op.id}
                      className="flex items-center justify-between gap-1.5 rounded border border-slate-800/80 bg-[#070D1A] px-2 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => onInspectPlayer(op)}
                        className="flex min-w-0 items-center gap-1.5 text-left hover:text-white"
                      >
                        <span className="font-mono text-[10px] font-bold text-rose-300">{op.position}</span>
                        <span className="truncate text-[11px] font-semibold text-slate-200">{op.name}</span>
                        <span className="font-mono text-[10px] text-slate-400">{op.ca}</span>
                      </button>
                      {onUpdateOppositionInstructions && (
                        <div className="flex shrink-0 items-center gap-1">
                          {(
                            [
                              { key: 'tightMarking' as const, label: 'M' },
                              { key: 'triggerPress' as const, label: 'P' },
                              { key: 'tackleHarder' as const, label: 'T' },
                            ] as const
                          ).map((flag) => (
                            <button
                              key={flag.key}
                              type="button"
                              onClick={() => toggleOiFlag(op.id, flag.key)}
                              title={flag.key}
                              className={`h-7 w-7 rounded border font-mono text-[11px] font-bold transition-colors ${
                                oi?.[flag.key]
                                  ? 'border-[#1d63dc] bg-[#1d63dc] text-white'
                                  : 'border-slate-700 bg-[#0B1426] text-slate-400 hover:text-white'
                              }`}
                            >
                              {flag.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Compact Staff Advisories */}
            {staffAdvisories.length > 0 && (
              <div className="rounded-lg border border-slate-800/90 bg-[#0B1426] p-2.5">
                <div className="mb-1.5 flex items-center gap-1 font-display text-[10.5px] font-bold uppercase tracking-wider text-sky-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'Rekomendasi Staf' : 'Staff Briefing'}</span>
                </div>
                <div className="space-y-1.5">
                  {staffAdvisories.map((adv) => (
                    <div
                      key={adv.id}
                      className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#070D1A] px-2 py-1.5 text-[10.5px]"
                    >
                      <span className="line-clamp-2 text-slate-200">
                        {lang === 'id' ? adv.titleId : adv.titleEn}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {onExecuteStaffBriefing && (
                          <button
                            type="button"
                            onClick={() => onExecuteStaffBriefing(adv)}
                            className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-bold text-white hover:bg-emerald-500"
                          >
                            {lang === 'id' ? 'Terapkan' : 'Apply'}
                          </button>
                        )}
                        {onDismissStaffBriefing && (
                          <button
                            type="button"
                            onClick={() => onDismissStaffBriefing(adv.id)}
                            className="rounded border border-slate-700 px-1.5 py-0.5 text-[9.5px] text-slate-400 hover:text-white"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {step === 'HOME_TEAM' && renderTeamLineupStep(homeClub, homeXI, homeBench, true)}
      {step === 'AWAY_TEAM' && renderTeamLineupStep(awayClub, awayXI, awayBench, false)}

      {step === 'HEAD_TO_HEAD' && (
        <div className="flex flex-col gap-4">
          {/* Top Centered Landscape Comparison Bars */}
          <div className="rounded-lg border border-slate-800/90 bg-[#0B1426] p-3">
            {/* Dual Club Crests & Formations Header */}
            <div className="mb-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-slate-800/80 pb-2">
              <div className="flex min-w-0 items-center gap-2">
                <ClubBadge
                  shortName={homeClub.shortName}
                  primaryColor={homeClub.primaryColor}
                  secondaryColor={homeClub.secondaryColor}
                  size={32}
                />
                <div className="min-w-0">
                  <div className="truncate font-display text-xs font-bold text-white sm:text-sm">
                    {homeClub.name}
                  </div>
                  <div className="font-mono text-[10px] font-semibold text-[#38BDF8]">
                    {homeClub.tactics.formation}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center px-2 text-center">
                <span className="font-display text-[10px] font-bold uppercase tracking-widest text-slate-400 whitespace-nowrap">
                  H2H (5)
                </span>
                <span className="font-mono text-xs font-extrabold text-white tabular-nums whitespace-nowrap">
                  {h2h.homeWins}M · {h2h.draws}S · {h2h.awayWins}K
                </span>
              </div>

              <div className="flex min-w-0 items-center justify-end gap-2 text-right">
                <div className="min-w-0">
                  <div className="truncate font-display text-xs font-bold text-white sm:text-sm">
                    {awayClub.name}
                  </div>
                  <div className="font-mono text-[10px] font-semibold text-amber-300">
                    {awayClub.tactics.formation}
                  </div>
                </div>
                <ClubBadge
                  shortName={awayClub.shortName}
                  primaryColor={awayClub.primaryColor}
                  secondaryColor={awayClub.secondaryColor}
                  size={32}
                />
              </div>
            </div>

            {/* 4 Horizontal Comparison Bars — dedicated center label column with whitespace-nowrap so bars NEVER overlap text */}
            <div className="mx-auto max-w-3xl space-y-2">
              {[
                { label: 'OVR', h: homeRatings.overall, a: awayRatings.overall },
                { label: lang === 'id' ? 'MENYERANG' : 'ATTACK', h: homeRatings.att, a: awayRatings.att },
                { label: lang === 'id' ? 'LINI TENGAH' : 'MIDFIELD', h: homeRatings.mid, a: awayRatings.mid },
                { label: lang === 'id' ? 'BERTAHAN' : 'DEFENSE', h: homeRatings.def, a: awayRatings.def },
              ].map((bar) => {
                const homePct = Math.max(12, Math.min(100, bar.h));
                const awayPct = Math.max(12, Math.min(100, bar.a));
                return (
                  <div
                    key={bar.label}
                    className="grid grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)] items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_124px_minmax(0,1fr)] sm:gap-2"
                  >
                    {/* Home Bar (grows right-to-left) */}
                    <div className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-right font-mono text-xs font-bold text-white tabular-nums">
                        {bar.h}
                      </span>
                      <div className="flex h-2.5 flex-1 justify-end overflow-hidden rounded-full bg-slate-800/90">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${homePct}%`,
                            backgroundColor: homeClub.primaryColor || '#1d63dc',
                          }}
                        />
                      </div>
                    </div>

                    {/* Center Non-Overlapping Label */}
                    <div className="text-center font-display text-[10px] font-bold uppercase tracking-wider text-slate-300 whitespace-nowrap">
                      {bar.label}
                    </div>

                    {/* Away Bar (grows left-to-right) */}
                    <div className="flex items-center gap-2">
                      <div className="flex h-2.5 flex-1 justify-start overflow-hidden rounded-full bg-slate-800/90">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${awayPct}%`,
                            backgroundColor: awayClub.primaryColor || '#F59E0B',
                          }}
                        />
                      </div>
                      <span className="w-6 shrink-0 text-left font-mono text-xs font-bold text-white tabular-nums">
                        {bar.a}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Compact DUEL KUNCI Player Matchup Card */}
          {duelPair.home && duelPair.away && (
            <div className="rounded-lg border border-slate-800/90 bg-[#0B1426] p-2.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  <Swords className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'DUEL KUNCI' : 'KEY DUEL'}</span>
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'ST_VS_CB' as DuelPreset, label: 'ST vs CB' },
                      { id: 'MID_VS_DM' as DuelPreset, label: 'MID vs DM' },
                      { id: 'WING_VS_FB' as DuelPreset, label: 'WNG vs FB' },
                    ] as const
                  ).map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => setDuelPreset(pr.id)}
                      className={`rounded px-2 py-0.5 font-mono text-[9.5px] font-bold transition-colors whitespace-nowrap ${
                        duelPreset === pr.id
                          ? 'bg-[#1d63dc] text-white'
                          : 'bg-[#070D1A] text-slate-400 hover:text-white'
                      }`}
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_1.4fr_1fr]">
                {/* Home Duelist */}
                <button
                  type="button"
                  onClick={() => duelPair.home && onInspectPlayer(duelPair.home)}
                  className="flex items-center gap-2 rounded border border-slate-800 bg-[#070D1A] p-2 text-left hover:border-[#38BDF8]"
                >
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-extrabold text-white"
                    style={{
                      backgroundColor: homeClub.primaryColor,
                      borderColor: homeClub.secondaryColor || '#fff',
                    }}
                  >
                    {duelPair.home.shirtNumber}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">{duelPair.home.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {duelPair.home.position} · OVR {duelPair.home.ca} · RTG {getPlayerAvgRatingText(duelPair.home)}
                    </div>
                  </div>
                </button>

                {/* Duel Attribute Comparison Strip */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 px-1">
                  {duelMetrics.map((m) => (
                    <div key={m.label} className="flex items-center justify-between gap-1 text-[10px]">
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          m.h >= m.a ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {m.h}
                      </span>
                      <span className="truncate text-center text-[9.5px] text-slate-400 whitespace-nowrap">
                        {m.label}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          m.a >= m.h ? 'text-amber-300' : 'text-slate-400'
                        }`}
                      >
                        {m.a}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Away Duelist */}
                <button
                  type="button"
                  onClick={() => duelPair.away && onInspectPlayer(duelPair.away)}
                  className="flex items-center justify-end gap-2 rounded border border-slate-800 bg-[#070D1A] p-2 text-right hover:border-amber-400"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">{duelPair.away.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {duelPair.away.position} · OVR {duelPair.away.ca} · RTG {getPlayerAvgRatingText(duelPair.away)}
                    </div>
                  </div>
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-extrabold text-white"
                    style={{
                      backgroundColor: awayClub.primaryColor,
                      borderColor: awayClub.secondaryColor || '#fff',
                    }}
                  >
                    {duelPair.away.shirtNumber}
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Active Tactical Feedback + Opposition Matchup & 1-Tap Counter Preset */}
          {userClub && oppClub && (
            <OppositionMatchupPanel
              career={career}
              userClub={userClub}
              oppClub={oppClub}
              lang={lang}
              onApplyCounterPreset={
                onUpdateOppositionInstructions
                  ? (preset) =>
                      onUpdateOppositionInstructions({
                        ...oppositionInstructions,
                        ...preset,
                      })
                  : undefined
              }
              onApplyCounterPlan={
                onUpdateTactics
                  ? (instructionPatch, preset) => {
                      onUpdateTactics({
                        ...userClub.tactics,
                        teamInstructions: {
                          ...userClub.tactics.teamInstructions,
                          ...instructionPatch,
                        },
                      });
                      if (onUpdateOppositionInstructions && Object.keys(preset).length > 0) {
                        onUpdateOppositionInstructions({
                          ...oppositionInstructions,
                          ...preset,
                        });
                      }
                    }
                  : undefined
              }
            />
          )}
        </div>
      )}

      {/* Pre-Match Dressing Room Team Talk Modal */}
      {teamTalkOpen && (
        <TeamTalkModal
          context="PRE_MATCH"
          scoreDiff={0}
          players={Object.values(career.players).filter((p) => p.clubId === userClub.id)}
          clubName={userClub.name}
          lang={lang}
          onApplyTalk={(res) => {
            setPreMatchTalk({
              moraleDelta: res.moraleDelta,
              focusDelta: res.focusDelta,
              summaryId: res.summaryId,
              summaryEn: res.summaryEn,
            });
            onTeamTalkSocialReaction?.({
              context: 'PRE_MATCH',
              moraleDelta: res.moraleDelta,
              focusDelta: res.focusDelta,
              branchLabelId: res.branchLabelId,
              branchLabelEn: res.branchLabelEn,
              positiveCount: res.positiveCount,
              negativeCount: res.negativeCount,
              oppName: oppClub?.shortName,
            });
            setTeamTalkOpen(false);
          }}
          onClose={() => setTeamTalkOpen(false)}
        />
      )}
    </div>
  );
};
