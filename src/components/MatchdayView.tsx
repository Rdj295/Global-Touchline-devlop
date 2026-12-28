import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  FastForward,
  Users,
  Megaphone,
  SkipForward,
  Trophy,
  X,
  Check,
  AlertTriangle,
  Film,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import {
  buildEmergencyQuickSimMatchRecord,
  InjuryAlertBanner,
  LiveMatchSnapshot,
  Match2DEngine,
  ShoutType,
} from '../engine/match2DEngine';
import { ensureValidMatchdayLineup } from '../engine/livingAcademyEngine';
import { getUserNextFixture } from '../engine/seasonEngine';
import { CUP_ROUND_LABELS, getCupDisplayName } from '../engine/cupEngine';
import { computeClubStaffBonuses } from '../engine/staffEngine';
import { getDaysSinceClubLastMatch, StaffBriefingAction } from '../engine/clubSystemsEngine';
import { getMatchDerbyAtmosphere } from '../engine/rivalryEngine';
import { buildMatchdayCoachOpinions, CoachOpinion } from '../engine/matchdayCoachEngine';
import { MatchdayIntelTab, MatchdayIntelTabs } from './MatchdayIntelTabs';
import { useAdaptiveDisplay } from '../context/AdaptiveDisplayContext';
import {
  AutoSubConfig,
  CareerState,
  FormationId,
  HighlightMode,
  Language,
  MatchEvent,
  MatchRecord,
  Mentality,
  OppositionInstruction,
  Player,
  TacticsConfig,
} from '../types/game';
import {
  FORMATIONS,
  getPositionSuitability,
  resolveTacticalFormationLayout,
} from '../data/formations';
import { TIER_LABELS } from '../i18n/translations';
import { ClubBadge } from './ClubBadge';
import { PreMatchBriefing, PreMatchTalkPayload } from './PreMatchBriefing';
import { TeamTalkModal } from './TeamTalkModal';
import { FM_ATMOSPHERE_BANNERS, STUDIO_OVERLAY_GRADIENT } from '../data/visualAssets';
import {
  CameraState,
  createDefaultCameraState,
  drawPitchCanvas,
  hitTestPitchPlayer,
} from './Pitch2DRenderer';

interface MatchdayViewProps {
  career: CareerState;
  lang: Language;
  onMatchFinished: (record: MatchRecord, goToAnalytics: boolean) => void;
  onUpdateTactics?: (tactics: TacticsConfig, extraPlayers?: Player[]) => void;
  onUpdateAutoSub: (config: AutoSubConfig) => void;
  onUpdateOppositionInstructions?: (oi: Record<string, OppositionInstruction>) => void;
  onSwitchTacticSlot?: (slotIdx: 0 | 1 | 2) => void;
  onEditTactics: () => void;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onMatchFullTimeActionChange?: (action: (() => void) | null) => void;
  onExecuteStaffBriefing?: (action: StaffBriefingAction) => void;
  onDismissStaffBriefing?: (actionId: string) => void;
}

const SHOUT_OPTIONS: Array<{ id: ShoutType; labelId: string; labelEn: string }> = [
  { id: 'Encourage', labelId: 'Semangati', labelEn: 'Encourage' },
  { id: 'DemandMore', labelId: 'Tuntut Lebih', labelEn: 'Demand More' },
  { id: 'Focus', labelId: 'Konsentrasi', labelEn: 'Concentrate' },
  { id: 'CalmDown', labelId: 'Tenangkan', labelEn: 'Calm Down' },
  { id: 'PushForward', labelId: 'Dorong Maju', labelEn: 'Push Forward' },
];

const MENTALITY_OPTIONS: Array<{ id: Mentality; shortId: string; shortEn: string }> = [
  { id: 'Very Defensive', shortId: 'Sangat Bertahan', shortEn: 'Very Def' },
  { id: 'Defensive', shortId: 'Bertahan', shortEn: 'Defensive' },
  { id: 'Balanced', shortId: 'Seimbang', shortEn: 'Balanced' },
  { id: 'Positive', shortId: 'Positif', shortEn: 'Positive' },
  { id: 'Attacking', shortId: 'Menyerang', shortEn: 'Attacking' },
];

const KEY_TIMELINE_TYPES = new Set<MatchEvent['type']>([
  'KickOff',
  'HalfTime',
  'FullTime',
  'Goal',
  'Penalty',
  'YellowCard',
  'RedCard',
  'Injury',
  'Sub',
  'VAR',
  'Save',
  'Chance',
  'Offside',
]);

function eventLabel(ev: MatchEvent, lang: Language): { tag: string; tone: string } {
  switch (ev.type) {
    case 'Goal':
      return { tag: lang === 'id' ? 'GOL' : 'GOAL', tone: 'text-emerald-400 font-semibold' };
    case 'Penalty':
      return { tag: lang === 'id' ? 'PENALTI' : 'PENALTY', tone: 'text-emerald-300 font-semibold' };
    case 'RedCard':
      return { tag: lang === 'id' ? 'KARTU MERAH' : 'RED CARD', tone: 'text-rose-400 font-semibold' };
    case 'YellowCard':
      return { tag: lang === 'id' ? 'KARTU KUNING' : 'BOOKING', tone: 'text-amber-300 font-semibold' };
    case 'Injury':
      return { tag: lang === 'id' ? 'CEDERA' : 'INJURY', tone: 'text-rose-300 font-semibold' };
    case 'Sub':
      return { tag: lang === 'id' ? 'GANTI PEMAIN' : 'SUB', tone: 'text-sky-300 font-medium' };
    case 'VAR':
      return { tag: 'VAR', tone: 'text-amber-300 font-semibold' };
    case 'Save':
      return { tag: lang === 'id' ? 'PENYELAMATAN' : 'SAVE', tone: 'text-sky-300 font-medium' };
    case 'Chance':
      return { tag: lang === 'id' ? 'PELUANG' : 'CHANCE', tone: 'text-slate-200 font-medium' };
    case 'Offside':
      return { tag: 'OFFSIDE', tone: 'text-amber-200 font-medium' };
    case 'KickOff':
      return { tag: 'KICK-OFF', tone: 'text-emerald-300 font-medium' };
    case 'HalfTime':
      return { tag: lang === 'id' ? 'TURUN MINUM' : 'HALF-TIME', tone: 'text-amber-300 font-medium' };
    case 'FullTime':
      return { tag: lang === 'id' ? 'PENUH WAKTU' : 'FULL-TIME', tone: 'text-emerald-300 font-semibold' };
    default:
      return { tag: lang === 'id' ? 'LAGA' : 'MATCH', tone: 'text-slate-400' };
  }
}

const MatchdayViewInner: React.FC<MatchdayViewProps> = ({
  career,
  lang,
  onMatchFinished,
  onUpdateTactics,
  onUpdateOppositionInstructions,
  onEditTactics,
  onInspectPlayer,
  onInspectClub,
  onMatchFullTimeActionChange,
  onExecuteStaffBriefing,
  onDismissStaffBriefing,
}) => {
  const { isCompactViewport, isLandscapeMobile, isTablet, effectiveDensity } =
    useAdaptiveDisplay();
  const fixture = useMemo(() => getUserNextFixture(career), [career]);
  const homeClub = fixture ? career.clubs[fixture.homeClubId] : null;
  const awayClub = fixture ? career.clubs[fixture.awayClubId] : null;
  const userSide: 'home' | 'away' = fixture?.homeClubId === career.userClubId ? 'home' : 'away';

  // Strictly decoupled refs for the 2D Canvas + Match Simulation loop
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Match2DEngine | null>(null);
  const rafRef = useRef<number>(0);
  const runTokenRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const cameraStateRef = useRef<CameraState>(createDefaultCameraState());
  const completedRecordRef = useRef<MatchRecord | null>(null);
  const finishSubmittedRef = useRef<boolean>(false);
  const preMatchTalkRef = useRef<PreMatchTalkPayload | null>(null);

  const [stage, setStage] = useState<'PRE_MATCH_BRIEFING' | 'LIVE_ARENA'>('PRE_MATCH_BRIEFING');
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);
  const [preMatchTalk, setPreMatchTalk] = useState<PreMatchTalkPayload | null>(null);
  const [halfTimeTalkOpen, setHalfTimeTalkOpen] = useState(false);
  const [halfTimeTalkDone, setHalfTimeTalkDone] = useState(false);

  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 3>(1);
  const [highlightMode, setHighlightMode] = useState<HighlightMode>('FULL');
  const formationPitchRef = useRef<HTMLDivElement | null>(null);
  const [formationPitchWidth, setFormationPitchWidth] = useState<number>(640);
  useEffect(() => {
    const el = formationPitchRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (Number.isFinite(w) && w > 0) setFormationPitchWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [showPitchSurface, setShowPitchSurface] = useState(true);
  const [subsDrawerOpen, setSubsDrawerOpen] = useState(false);
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const [formationPickerOpen, setFormationPickerOpen] = useState(false);
  const [subDrawerTab, setSubDrawerTab] = useState<'PITCH' | 'BENCH'>('PITCH');
  const [lastSubFeedback, setLastSubFeedback] = useState<{
    outName: string;
    outPos: string;
    inName: string;
    inPos: string;
    type: 'SUB' | 'SWAP';
  } | null>(null);
  const subDrawerBodyRef = useRef<HTMLDivElement | null>(null);
  const [forcedInjuryModal, setForcedInjuryModal] = useState<InjuryAlertBanner | null>(null);
  const [dismissedKnockKey, setDismissedKnockKey] = useState<string | null>(null);
  const [localOi, setLocalOi] = useState<Record<string, OppositionInstruction>>(
    career.oppositionInstructions ?? {},
  );
  const [snapshot, setSnapshot] = useState<LiveMatchSnapshot | null>(null);
  const [finalRecord, setFinalRecord] = useState<MatchRecord | null>(null);
  const [finishingMatch, setFinishingMatch] = useState(false);
  const [intelTab, setIntelTab] = useState<MatchdayIntelTab>('STATS');
  const [dismissedCoachIds, setDismissedCoachIds] = useState<Set<string>>(() => new Set());
  const [pendingCoachConfirm, setPendingCoachConfirm] = useState<CoachOpinion | null>(null);
  const [coachFeedbackMsg, setCoachFeedbackMsg] = useState<string | null>(null);

  const speedRef = useRef<1 | 2 | 3>(speed);
  const pausedRef = useRef<boolean>(paused);
  const highlightModeRef = useRef<HighlightMode>(highlightMode);
  const skipHighlightUntilSecRef = useRef<number>(0);
  const langRef = useRef<Language>(lang);
  const localOiRef = useRef(localOi);
  const autoKickOffRef = useRef(false);
  const exitMatchRef = useRef<(goToAnalytics: boolean) => void>(() => {});
  const onMatchFullTimeActionChangeRef = useRef(onMatchFullTimeActionChange);
  useEffect(() => {
    onMatchFullTimeActionChangeRef.current = onMatchFullTimeActionChange;
  }, [onMatchFullTimeActionChange]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    highlightModeRef.current = highlightMode;
    if (engineRef.current) {
      engineRef.current.setAutoReplayEnabled(highlightMode !== 'COMMENTARY');
    }
  }, [highlightMode]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  useEffect(() => {
    localOiRef.current = localOi;
  }, [localOi]);

  // Reset when fixture changes
  useEffect(() => {
    setStage('PRE_MATCH_BRIEFING');
    setPreMatchTalk(null);
    preMatchTalkRef.current = null;
    finishSubmittedRef.current = false;
    completedRecordRef.current = null;
    setFinalRecord(null);
    setFinishingMatch(false);
    setSubsDrawerOpen(false);
    setSelectedOutId(null);
    setFormationPickerOpen(false);
    setSubDrawerTab('PITCH');
    setLastSubFeedback(null);
    setForcedInjuryModal(null);
    setDismissedKnockKey(null);
  }, [fixture?.id]);

  // Helper to push an immediate React snapshot after user actions
  const syncSnapshotNow = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const snap = engine.getSnapshot();
    setSnapshot(snap);
    if (snap.phase === 'FULL_TIME' && !completedRecordRef.current) {
      const rec = engine.buildMatchRecord();
      completedRecordRef.current = rec;
      setFinalRecord(rec);
    }
  };

  // Decoupled requestAnimationFrame loop with strict cleanup & 5-minute / key-event React state sync
  useEffect(() => {
    if (stage !== 'LIVE_ARENA' || !fixture || !homeClub || !awayClub) return;

    // Invalidate any prior loop instance immediately
    const myToken = ++runTokenRef.current;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }

    completedRecordRef.current = null;
    finishSubmittedRef.current = false;
    setFinalRecord(null);
    setFinishingMatch(false);
    setPaused(false);
    setSelectedOutId(null);
    setForcedInjuryModal(null);
    setDismissedKnockKey(null);
    setHalfTimeTalkDone(false);
    setHalfTimeTalkOpen(false);

    let engine: Match2DEngine;
    try {
      // Guarantee BOTH Home and Away have valid 11-player starting XIs (GK at index 0) & valid bench
      const validatedHome = ensureValidMatchdayLineup(homeClub, career.players, {
        seedHint: `${fixture.id}_home`,
      });
      const validatedAway = ensureValidMatchdayLineup(awayClub, validatedHome.playersMap, {
        seedHint: `${fixture.id}_away`,
      });
      const safeHomeClub = validatedHome.club;
      const safeAwayClub = validatedAway.club;
      const safePlayersMap = validatedAway.playersMap;

      const homeStaffBonuses = computeClubStaffBonuses(
        safeHomeClub.id,
        career.staff,
        safeHomeClub.id === career.userClubId ? career.managerProfile : undefined,
        safeHomeClub.tactics?.activePhilosophyId,
      );
      const awayStaffBonuses = computeClubStaffBonuses(
        safeAwayClub.id,
        career.staff,
        safeAwayClub.id === career.userClubId ? career.managerProfile : undefined,
        safeAwayClub.tactics?.activePhilosophyId,
      );
      const userClub = career.clubs[career.userClubId];

      const homeRestDays = getDaysSinceClubLastMatch(career, safeHomeClub.id);
      const awayRestDays = getDaysSinceClubLastMatch(career, safeAwayClub.id);
      const userCohesion = career.clubDynamics?.cohesion ?? 72;

      engine = new Match2DEngine(
        fixture,
        safeHomeClub,
        safeAwayClub,
        safePlayersMap,
        undefined,
        {
          userSide,
          userAutoSub: userClub?.autoSub,
          homeStaffBonuses,
          awayStaffBonuses,
          oppositionInstructions: localOiRef.current,
          homeRestDays,
          awayRestDays,
          homeTeamCohesion: safeHomeClub.id === career.userClubId ? userCohesion : undefined,
          awayTeamCohesion: safeAwayClub.id === career.userClubId ? userCohesion : undefined,
        },
      );

      cameraStateRef.current = createDefaultCameraState();
      engineRef.current = engine;
      engine.setAutoReplayEnabled(highlightModeRef.current !== 'COMMENTARY');

      if (preMatchTalkRef.current) {
        const t = preMatchTalkRef.current;
        engine.applyTeamTalk(userSide, t.moraleDelta, t.focusDelta, t.summaryId, t.summaryEn);
      }
      const derbyAtmosphere = getMatchDerbyAtmosphere(career, safeHomeClub.id, safeAwayClub.id);
      if (derbyAtmosphere) {
        engine.applyDerbyAtmosphereBonus(
          derbyAtmosphere.homeMoraleBonus,
          derbyAtmosphere.derbyNameId,
          derbyAtmosphere.derbyNameEn,
          derbyAtmosphere.atmosphereScore,
          derbyAtmosphere.isHighHeatDerby,
        );
      }

      if (autoKickOffRef.current) {
        engine.startMatch();
        autoKickOffRef.current = false;
      }

      setShowPitchSurface(true);
      setSnapshot(engine.getSnapshot());
    } catch (err) {
      setRuntimeError(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    // Tracking refs strictly inside the rAF closure so zero extra React renders fire
    let lastEventRevision = engine.eventRevision;
    let lastPhase = engine.phase;
    let lastPlayPhase = engine.matchPhase;
    let lastSyncedMinute = Math.floor(engine.matchSeconds / 60);
    let lastShowPitch = true;
    let lastReplayActive = Boolean(engine.activeReplay);
    let lastVarStage = engine.activeVarReview ? `${engine.activeVarReview.incidentType}:${engine.activeVarReview.stage}` : '';
    let lastOffsideActive = Boolean(engine.activeOffsideCall);
    let lastGoalBanner = Boolean(engine.goalBanner);
    let lastSubBoardKey = engine.substitutionBoard
      ? `${engine.substitutionBoard.id}:${engine.substitutionBoard.entries.length}`
      : '';
    let lastInjuryKey = engine.recentInjuryAlert
      ? `${engine.recentInjuryAlert.playerId}:${engine.recentInjuryAlert.severity}:${engine.recentInjuryAlert.minute}`
      : '';
    let lastAutoPausedSevereKey = '';
    let ffGraceAccum = 0;
    lastTimeRef.current = performance.now();

    const loop = (now: number) => {
      if (runTokenRef.current !== myToken) return;

      // Save CPU/battery when Android app/tab is backgrounded and prevent dt spikes on resume
      if (typeof document !== 'undefined' && document.hidden) {
        lastTimeRef.current = now;
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      try {
        const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
        lastTimeRef.current = now;
        const mode = highlightModeRef.current;
        let shouldRenderPitch = false;

      if (engine.activeReplay) {
        engine.stepReplay(rawDt);
        shouldRenderPitch = true;
        ffGraceAccum = 0;
      } else if (!pausedRef.current && (engine.phase === 'FIRST_HALF' || engine.phase === 'SECOND_HALF')) {
        const highlightSkipped = engine.matchSeconds < skipHighlightUntilSecRef.current;
        if (mode === 'FULL' && !highlightSkipped) {
          engine.step(rawDt, speedRef.current);
          shouldRenderPitch = true;
          ffGraceAccum = 0;
        } else {
          // Default FM-style Key Highlights: render 2D pitch ONLY during key highlights; fast-forward neutral midfield play
          const isHighlightNow = !highlightSkipped && engine.isKeyHighlightActive();
          if (isHighlightNow) {
            engine.step(rawDt, speedRef.current);
            shouldRenderPitch = true;
            ffGraceAccum = 0;
          } else {
            ffGraceAccum += rawDt;
            shouldRenderPitch = !highlightSkipped && ffGraceAccum < 0.22;
            const ffSubsteps = speedRef.current === 3 ? 20 : speedRef.current === 2 ? 14 : 9;
            for (let i = 0; i < ffSubsteps; i++) {
              engine.step(0.04, 1, false, true);
              const curPhase: string = engine.phase;
              const enteredHighlight = engine.matchSeconds >= skipHighlightUntilSecRef.current && engine.isKeyHighlightActive();
              const hasNewSevereInjury =
                engine.recentInjuryAlert?.severity === 'SEVERE' &&
                `${engine.recentInjuryAlert.playerId}:${engine.recentInjuryAlert.severity}:${engine.recentInjuryAlert.minute}` !==
                  lastAutoPausedSevereKey;
              if (
                curPhase === 'HALF_TIME' ||
                curPhase === 'FULL_TIME' ||
                engine.activeReplay ||
                enteredHighlight ||
                hasNewSevereInjury
              ) {
                if (enteredHighlight || engine.activeReplay || curPhase === 'HALF_TIME' || hasNewSevereInjury) {
                  shouldRenderPitch = true;
                  ffGraceAccum = 0;
                }
                break;
              }
            }
          }
        }
      } else {
        engine.visualClock += rawDt;
        shouldRenderPitch =
          engine.phase === 'PRE_MATCH' ||
          engine.phase === 'HALF_TIME' ||
          lastShowPitch;
      }

      // Render 2D Canvas ONLY when the 2D pitch is actively shown (highlights, replay, pre-match, or full match)
      if (shouldRenderPitch && canvasRef.current) {
        drawPitchCanvas(
          canvasRef.current,
          engine,
          'NONE',
          langRef.current,
          null,
          'TACTICAL_WIDE',
          cameraStateRef.current,
          rawDt,
        );
      }

      // Sync React UI state smoothly on every 1 in-game minute, key events, and phase/VAR/replay transitions
      const currentMinute = engine.activeReplay
        ? engine.activeReplay.clip.minute
        : engine.activeVarReview
        ? engine.activeVarReview.minute
        : Math.floor(engine.matchSeconds / 60);
      const replayActive = Boolean(engine.activeReplay);
      const varStage = engine.activeVarReview ? `${engine.activeVarReview.incidentType}:${engine.activeVarReview.stage}` : '';
      const offsideActive = Boolean(engine.activeOffsideCall);
      const goalBannerActive = Boolean(engine.goalBanner);
      const subBoardKey = engine.substitutionBoard
        ? `${engine.substitutionBoard.id}:${engine.substitutionBoard.entries.length}`
        : '';
      const currentInjury = engine.recentInjuryAlert;
      const injuryKey = currentInjury
        ? `${currentInjury.playerId}:${currentInjury.severity}:${currentInjury.minute}`
        : '';

      // Forced Injury (SEVERE) on user side: auto-pause immediately and open Assistant Quick-Sub Modal
      if (
        currentInjury &&
        currentInjury.severity === 'SEVERE' &&
        injuryKey !== lastAutoPausedSevereKey &&
        (engine.phase === 'FIRST_HALF' || engine.phase === 'SECOND_HALF')
      ) {
        lastAutoPausedSevereKey = injuryKey;
        pausedRef.current = true;
        setPaused(true);
        shouldRenderPitch = true;
        setForcedInjuryModal({ ...currentInjury });
      }

      const shouldSyncReact =
        engine.eventRevision !== lastEventRevision ||
        engine.phase !== lastPhase ||
        engine.matchPhase !== lastPlayPhase ||
        currentMinute !== lastSyncedMinute ||
        shouldRenderPitch !== lastShowPitch ||
        replayActive !== lastReplayActive ||
        varStage !== lastVarStage ||
        offsideActive !== lastOffsideActive ||
        goalBannerActive !== lastGoalBanner ||
        subBoardKey !== lastSubBoardKey ||
        injuryKey !== lastInjuryKey;

      if (shouldSyncReact) {
        lastEventRevision = engine.eventRevision;
        lastPhase = engine.phase;
        lastPlayPhase = engine.matchPhase;
        lastSyncedMinute = currentMinute;
        lastShowPitch = shouldRenderPitch;
        lastReplayActive = replayActive;
        lastVarStage = varStage;
        lastOffsideActive = offsideActive;
        lastGoalBanner = goalBannerActive;
        lastSubBoardKey = subBoardKey;
        lastInjuryKey = injuryKey;

        setShowPitchSurface(shouldRenderPitch);
        const snap = engine.getSnapshot();
        setSnapshot(snap);
        if (snap.phase === 'FULL_TIME' && !completedRecordRef.current) {
          const rec = engine.buildMatchRecord();
          completedRecordRef.current = rec;
          setFinalRecord(rec);
        }
      }

      } catch (err) {
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }
        setRuntimeError(err instanceof Error ? err : new Error(String(err)));
        return;
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      runTokenRef.current += 1;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      engineRef.current = null;
    };
  }, [stage, fixture?.id]);

  const userOnPitch = useMemo(
    () =>
      (snapshot?.players ?? [])
        .filter((p) => p.side === userSide && !p.redCard)
        .sort((a, b) => a.stamina - b.stamina),
    [snapshot?.players, userSide],
  );

  const keyTimelineEvents = useMemo(() => {
    const list = snapshot?.events ?? [];
    // Events are already stored newest-first by Match2DEngine (unshift)
    return list.filter((e) => KEY_TIMELINE_TYPES.has(e.type)).slice(0, 40);
  }, [snapshot?.events]);

  const latestCommentary = useMemo(() => {
    const list = snapshot?.events ?? [];
    return list[0] ?? null;
  }, [snapshot?.events]);

  // Notify AppShell when match reaches FULL_TIME so the top-right CTA becomes "Lanjut" / "Continue"
  useEffect(() => {
    const cb = onMatchFullTimeActionChangeRef.current;
    if (!cb) return;
    if (snapshot?.phase === 'FULL_TIME') {
      cb(() => exitMatchRef.current(false));
    } else {
      cb(null);
    }
    return () => {
      onMatchFullTimeActionChangeRef.current?.(null);
    };
  }, [snapshot?.phase]);

  const motmInfo = useMemo(() => {
    if (!finalRecord || finalRecord.playerRatings.length === 0) return null;
    const top = [...finalRecord.playerRatings].sort((a, b) => b.rating - a.rating)[0];
    if (!top) return null;
    return {
      ...top,
      clubShort: career.clubs[top.clubId]?.shortName ?? '',
      playerObj: career.players[top.playerId] ?? null,
    };
  }, [finalRecord, career.clubs, career.players]);

  const halfTimeSquadPlayers = useMemo(
    () =>
      userOnPitch
        .map((sp) => career.players[sp.id])
        .filter((p): p is Player => Boolean(p)),
    [userOnPitch, career.players],
  );

  const selectedOutPlayer = useMemo(
    () => userOnPitch.find((p) => p.id === selectedOutId) ?? null,
    [userOnPitch, selectedOutId],
  );

  // Sort on-pitch players inside the substitution drawer so injured players always surface first, followed by lowest stamina
  const drawerOnPitch = useMemo(() => {
    const injuryRank = (sev: string) =>
      sev === 'SEVERE' ? 2 : sev !== 'NONE' ? 1 : 0;
    return [...userOnPitch].sort((a, b) => {
      const injDiff = injuryRank(b.injurySeverity) - injuryRank(a.injurySeverity);
      if (injDiff !== 0) return injDiff;
      return a.stamina - b.stamina;
    });
  }, [userOnPitch]);

  // Auto-sort bench substitutes by positional fit for the selected pitch player (Natural -> Accomplished -> Same Line -> OVR -> Fitness)
  const currentEngineForHooks = engineRef.current;
  const userBenchIdsForHooks = currentEngineForHooks
    ? userSide === 'home'
      ? currentEngineForHooks.homeBenchIds
      : currentEngineForHooks.awayBenchIds
    : [];
  const sortedBenchEntries = useMemo(() => {
    const targetPos = selectedOutPlayer?.position ?? null;
    const enginePlayers = engineRef.current?.allPlayers;
    const entries = userBenchIdsForHooks
      .map((pid) => {
        const player = enginePlayers?.[pid] ?? career.players[pid];
        if (!player) return null;
        const suitability = targetPos
          ? getPositionSuitability(player.position, player.secondaryPositions ?? [], targetPos)
          : 0;
        const isNaturalFit = Boolean(targetPos && suitability >= 0.9);
        const isFit = Boolean(targetPos && suitability >= 0.78);
        return { player, suitability, isNaturalFit, isFit };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    entries.sort((a, b) => {
      if (targetPos) {
        if (b.suitability !== a.suitability) return b.suitability - a.suitability;
      }
      if (b.player.ca !== a.player.ca) return b.player.ca - a.player.ca;
      return b.player.fitness - a.player.fitness;
    });
    return entries;
  }, [userBenchIdsForHooks, career.players, selectedOutPlayer?.position]);

  const coachMinuteBucket = Math.floor((snapshot?.minute ?? 0) / 10);
  const coachOpinions = useMemo(() => {
    if (!snapshot || !homeClub || !awayClub || !fixture) return [];
    const userClubObj = userSide === 'home' ? homeClub : awayClub;
    const oppClubObj = userSide === 'home' ? awayClub : homeClub;
    return buildMatchdayCoachOpinions({
      snapshot,
      userSide,
      userClub: userClubObj,
      oppClub: oppClubObj,
      staffList: Object.values(career.staff ?? {}),
      allPlayers: engineRef.current?.allPlayers ?? career.players,
      benchIds: userBenchIdsForHooks,
      matchId: fixture.id,
      lang,
    });
    // Intentionally keyed to coarse match milestones so advice updates meaningfully without per-frame churn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    coachMinuteBucket,
    snapshot?.homeGoals,
    snapshot?.awayGoals,
    snapshot?.phase,
    snapshot?.homeSubsUsed,
    snapshot?.awaySubsUsed,
    userSide,
    homeClub,
    awayClub,
    fixture?.id,
    career.staff,
    userBenchIdsForHooks,
    lang,
  ]);

  const handleConfirmApplyCoachOpinion = (opinion: CoachOpinion) => {
    const engine = engineRef.current;
    if (!engine || !snapshot) {
      setPendingCoachConfirm(null);
      return;
    }
    const action = opinion.action;
    let applied = false;
    if (action.type === 'SUB' && action.outPlayerId && action.inPlayerId) {
      applied = engine.makeSubstitution(userSide, action.outPlayerId, action.inPlayerId);
    } else if (action.type === 'MENTALITY' && action.mentality) {
      const tactics = userSide === 'home' ? engine.homeTactics : engine.awayTactics;
      tactics.teamInstructions.mentality = action.mentality;
      engine.updateSideTactics(userSide, tactics);
      applied = true;
    } else if (action.type === 'PRESSING' && action.pressing) {
      const tactics = userSide === 'home' ? engine.homeTactics : engine.awayTactics;
      tactics.teamInstructions.pressing = action.pressing;
      engine.updateSideTactics(userSide, tactics);
      applied = true;
    } else if (action.type === 'LINE' && action.defensiveLine) {
      const tactics = userSide === 'home' ? engine.homeTactics : engine.awayTactics;
      tactics.teamInstructions.defensiveLine = action.defensiveLine;
      engine.updateSideTactics(userSide, tactics);
      applied = true;
    }
    setDismissedCoachIds((prev) => {
      const next = new Set(prev);
      next.add(opinion.id);
      return next;
    });
    setPendingCoachConfirm(null);
    if (applied) {
      setCoachFeedbackMsg(
        lang === 'id'
          ? `Keputusan diterapkan: ${action.labelId}`
          : `Decision applied: ${action.labelEn}`,
      );
      window.setTimeout(() => setCoachFeedbackMsg(null), 3500);
      syncSnapshotNow();
    }
  };

  if (runtimeError) {
    throw runtimeError;
  }

  if (!fixture || !homeClub || !awayClub) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-slate-800 bg-[#0E172A] p-8 text-center">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-100">
            {lang === 'id' ? 'Tidak Ada Pertandingan Tersisa Musim Ini' : 'No Remaining Fixtures This Season'}
          </h2>
          <p className="mt-2 text-xs text-slate-400">
            {lang === 'id'
              ? 'Semua pertandingan kompetisi telah selesai. Kembali ke Pusat Klub untuk memulai musim baru.'
              : 'All league fixtures are complete. Return to Club Hub to advance to the next season.'}
          </p>
        </div>
      </div>
    );
  }

  if (stage === 'PRE_MATCH_BRIEFING') {
    return (
      <PreMatchBriefing
        career={career}
        fixture={fixture}
        homeClub={homeClub}
        awayClub={awayClub}
        lang={lang}
        preMatchTalk={preMatchTalk}
        onPreMatchTalkChange={(talk) => {
          setPreMatchTalk(talk);
          preMatchTalkRef.current = talk;
        }}
        oppositionInstructions={localOi}
        onUpdateOppositionInstructions={(oi) => {
          setLocalOi(oi);
          localOiRef.current = oi;
          onUpdateOppositionInstructions?.(oi);
        }}
        onProceedToMatch={(autoKickOff, talk) => {
          if (talk !== undefined) {
            setPreMatchTalk(talk);
            preMatchTalkRef.current = talk;
          }
          autoKickOffRef.current = autoKickOff;
          setStage('LIVE_ARENA');
        }}
        onUpdateTactics={onUpdateTactics}
        onEditTactics={onEditTactics}
        onInspectPlayer={onInspectPlayer}
        onInspectClub={onInspectClub}
        onExecuteStaffBriefing={onExecuteStaffBriefing}
        onDismissStaffBriefing={onDismissStaffBriefing}
      />
    );
  }

  const handleKickOffOrSecondHalf = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.phase === 'PRE_MATCH') {
      engine.startMatch();
    } else if (engine.phase === 'HALF_TIME') {
      engine.startSecondHalf();
    }
    pausedRef.current = false;
    setPaused(false);
    setShowPitchSurface(true);
    syncSnapshotNow();
  };

  const handleInstantFullTime = () => {
    const engine = engineRef.current;
    if (!engine || engine.phase === 'FULL_TIME') return;
    try {
      if (engine.activeReplay) engine.skipReplay();
      if (engine.phase === 'PRE_MATCH') engine.startMatch();
      let safety = 0;
      const maxIterations = 12000;
      while ((engine.phase as string) !== 'FULL_TIME' && safety < maxIterations) {
        if ((engine.phase as string) === 'HALF_TIME') engine.startSecondHalf();
        engine.step(0.12, 1, false, true);
        safety++;
      }
      if ((engine.phase as string) !== 'FULL_TIME' && fixture && homeClub && awayClub) {
        const rec = buildEmergencyQuickSimMatchRecord(fixture, homeClub, awayClub, career.players);
        completedRecordRef.current = rec;
        setFinalRecord(rec);
        onMatchFinished(rec, false);
        return;
      }
      setPaused(false);
      syncSnapshotNow();
    } catch (err) {
      setRuntimeError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleApplyShout = (shout: ShoutType) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.applyShout(userSide, shout);
    syncSnapshotNow();
  };

  const handleSetMentality = (mentality: Mentality) => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = userSide === 'home' ? engine.homeTactics : engine.awayTactics;
    engine.updateSideTactics(userSide, {
      ...current,
      teamInstructions: { ...current.teamInstructions, mentality },
    });
    syncSnapshotNow();
  };

  const handleChangeFormation = (formation: FormationId) => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = userSide === 'home' ? engine.homeTactics : engine.awayTactics;
    if (current.formation === formation) return;
    const template = FORMATIONS[formation];
    if (!template || template.length !== 11) return;
    const nextSlots = template.map((tpl, idx) => {
      const existing = current.slots[idx];
      return {
        slotIndex: idx,
        position: tpl.position,
        x: tpl.x,
        y: tpl.y,
        role: tpl.defaultRole,
        duty: tpl.defaultDuty,
        playerId: existing?.playerId ?? null,
        instructions: existing?.instructions ? { ...existing.instructions } : {
          shootMore: false,
          dribbleMore: false,
          takeMoreRisks: false,
          crossEarly: false,
          crossFromByline: false,
          getFurtherForward: false,
          holdPosition: false,
          roamFromPosition: false,
          stayWider: false,
          cutInside: false,
          pressMore: false,
          tackleHarder: false,
          markTighter: false,
        },
      };
    });
    engine.updateSideTactics(userSide, {
      ...current,
      formation,
      slots: nextSlots,
    });
    syncSnapshotNow();
  };

  const openSubsDrawer = (preselectPlayerId?: string | null) => {
    setFormationPickerOpen(false);
    setLastSubFeedback(null);
    if (preselectPlayerId) {
      setSelectedOutId(preselectPlayerId);
      setSubDrawerTab('BENCH');
    } else {
      setSelectedOutId(null);
      setSubDrawerTab('PITCH');
    }
    setSubsDrawerOpen(true);
  };

  const closeSubsDrawer = () => {
    setSubsDrawerOpen(false);
    setFormationPickerOpen(false);
    setSelectedOutId(null);
    setLastSubFeedback(null);
  };

  const handleSelectPitchForSub = (playerId: string) => {
    if (selectedOutId === playerId) {
      setSelectedOutId(null);
      return;
    }
    setSelectedOutId(playerId);
    setLastSubFeedback(null);
    setSubDrawerTab('BENCH');
    if (subDrawerBodyRef.current) {
      subDrawerBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSwapOnPitch = (playerAId: string, playerBId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    const playerA = userOnPitch.find((p) => p.id === playerAId);
    const playerB = userOnPitch.find((p) => p.id === playerBId);
    if (engine.swapOnPitchPlayers(userSide, playerAId, playerBId)) {
      if (playerA && playerB) {
        setLastSubFeedback({
          outName: playerA.name,
          outPos: playerA.position,
          inName: playerB.name,
          inPos: playerB.position,
          type: 'SWAP',
        });
      }
      setSelectedOutId(null);
      syncSnapshotNow();
    }
  };

  const handleConfirmSub = (inPlayerId: string, useConcussion = false) => {
    const engine = engineRef.current;
    if (!engine || !selectedOutId) return;
    const outPlayer = userOnPitch.find((p) => p.id === selectedOutId);
    const inPlayer = career.players[inPlayerId];
    if (engine.makeSubstitution(userSide, selectedOutId, inPlayerId, useConcussion)) {
      if (outPlayer && inPlayer) {
        setLastSubFeedback({
          outName: outPlayer.name,
          outPos: outPlayer.position,
          inName: inPlayer.name,
          inPos: inPlayer.position,
          type: 'SUB',
        });
      }
      setSelectedOutId(null);
      setSubDrawerTab('PITCH');
      if (subDrawerBodyRef.current) {
        subDrawerBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      syncSnapshotNow();
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    const hit = hitTestPitchPlayer(
      canvas,
      e.clientX,
      e.clientY,
      engine,
      userSide,
      false,
      cameraStateRef.current,
    );
    if (hit) {
      const p = career.players[hit.id];
      if (p) onInspectPlayer(p);
    }
  };

  const handleExitMatch = (goToAnalytics: boolean) => {
    if (finishSubmittedRef.current) return;
    const rec = completedRecordRef.current ?? finalRecord ?? engineRef.current?.buildMatchRecord();
    if (!rec) return;
    finishSubmittedRef.current = true;
    setFinishingMatch(true);
    // Cancel active animation frame before leaving
    runTokenRef.current += 1;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    engineRef.current = null;
    onMatchFinished(rec, goToAnalytics);
  };
  exitMatchRef.current = handleExitMatch;

  const engine = engineRef.current;
  const userTacticsNow = engine
    ? userSide === 'home'
      ? engine.homeTactics
      : engine.awayTactics
    : career.clubs[career.userClubId].tactics;
  const userBenchIds = userBenchIdsForHooks;
  const userSubsUsed = snapshot
    ? userSide === 'home'
      ? snapshot.homeSubsUsed
      : snapshot.awaySubsUsed
    : 0;
  const userMaxSubs = snapshot
    ? userSide === 'home'
      ? snapshot.maxHomeSubs
      : snapshot.maxAwaySubs
    : engine
    ? engine.getMaxSubs(userSide)
    : 5;
  const userSubWindowsUsed = snapshot
    ? userSide === 'home'
      ? snapshot.homeSubWindowsUsed
      : snapshot.awaySubWindowsUsed
    : 0;
  const userMaxSubWindows = engine ? engine.getMaxSubWindows() : 3;
  const canUseConcussionSub = engine ? engine.canMakeConcussionSub(userSide) : false;
  const selectedOutConcussionEligible = Boolean(
    canUseConcussionSub && selectedOutPlayer && selectedOutPlayer.injurySeverity === 'SEVERE',
  );
  const injuredUserPlayer = userOnPitch.find((p) => p.injurySeverity !== 'NONE');

  const compLabel = fixture.cupId
    ? `${getCupDisplayName(fixture.cupId, lang)} · ${
        fixture.cupRound ? CUP_ROUND_LABELS[fixture.cupRound]?.[lang] ?? fixture.cupRound : ''
      }`
    : fixture.isPreSeason || fixture.week <= 0
    ? lang === 'id'
      ? 'Uji Coba Pramusim'
      : 'Preseason Friendly'
    : `${TIER_LABELS[fixture.tier][lang]} · ${lang === 'id' ? `Pekan ${fixture.week}` : `Matchweek ${fixture.week}`}`;

  const minuteClockLabel = (() => {
    if (!snapshot) return "0'";
    if (snapshot.activeReplay) return `${snapshot.activeReplay.minute}'`;
    if (snapshot.varReview) return `${snapshot.varReview.minute}'`;
    if (snapshot.phase === 'PRE_MATCH') return lang === 'id' ? 'PRA' : 'PRE';
    if (snapshot.phase === 'HALF_TIME') return 'HT';
    if (snapshot.phase === 'FULL_TIME') return 'FT';
    if (snapshot.inAddedTime && snapshot.addedTimeMinutes > 0) {
      const base = snapshot.phase === 'FIRST_HALF' ? 45 : 90;
      const extra = Math.max(1, snapshot.minute - base);
      return `${base}+${extra}'`;
    }
    return `${snapshot.minute}'`;
  })();

  const statusText = (() => {
    if (!snapshot) return '';
    if (snapshot.activeReplay) return lang === 'id' ? 'Tayangan Ulang Gol' : 'Goal Replay';
    if (snapshot.phase === 'PRE_MATCH') return lang === 'id' ? 'Siap Kick-Off' : 'Ready for Kick-Off';
    if (snapshot.phase === 'HALF_TIME') return lang === 'id' ? 'Turun Minum' : 'Half-Time';
    if (snapshot.phase === 'FULL_TIME') return lang === 'id' ? 'Penuh Waktu' : 'Full-Time';
    if (paused) return lang === 'id' ? 'Dijeda' : 'Paused';
    if (highlightMode === 'FULL') return lang === 'id' ? 'Laga Penuh' : 'Full Match';
    return showPitchSurface
      ? lang === 'id'
        ? 'Sorotan Kunci'
        : 'Key Highlight'
      : lang === 'id'
      ? 'Mempercepat Permainan'
      : 'Fast-Forwarding';
  })();

  const homeStats = snapshot?.homeStats;
  const awayStats = snapshot?.awayStats;
  const resolveGoalScorer = (ev: MatchEvent) => {
    const scorerPlayer = ev.playerId ? career.players[ev.playerId] ?? null : null;
    const assistPlayer = ev.assistPlayerId ? career.players[ev.assistPlayerId] ?? null : null;
    const lowerText = `${ev.textId} ${ev.textEn}`.toLowerCase();
    const isPenalty = lowerText.includes('penalti') || lowerText.includes('penalty');
    const isOwnGoal = lowerText.includes('bunuh diri') || lowerText.includes('own goal');
    let name = scorerPlayer?.name;
    if (!name) {
      const cleaned = (lang === 'id' ? ev.textId : ev.textEn)
        .replace(/^\[[^\]]+\]\s*/g, '')
        .replace(/^(GOL|GOAL)!\s*/i, '');
      name = cleaned.split(/\s+(menuntaskan|mencetak|menggetarkan|finishes|scores|puts)/i)[0]?.trim() || 'Goal';
    }
    return {
      id: ev.id,
      minute: ev.minute,
      name,
      scorerPlayer,
      assistName: assistPlayer?.name ?? null,
      tag: isPenalty ? '(P)' : isOwnGoal ? '(OG)' : '',
    };
  };
  const goalScorersHome = (snapshot?.events ?? [])
    .filter((e) => e.type === 'Goal' && e.clubId === homeClub.id)
    .map(resolveGoalScorer)
    .sort((a, b) => a.minute - b.minute);
  const goalScorersAway = (snapshot?.events ?? [])
    .filter((e) => e.type === 'Goal' && e.clubId === awayClub.id)
    .map(resolveGoalScorer)
    .sort((a, b) => a.minute - b.minute);
  const isPitchVisible =
    showPitchSurface ||
    snapshot?.phase === 'PRE_MATCH' ||
    snapshot?.phase === 'HALF_TIME';

  const userRemainingSubs = Math.max(0, userMaxSubs - userSubsUsed);
  const liveUserPitchStarters = (snapshot?.players ?? []).filter(
    (p) => p.side === userSide && !p.redCard,
  );
  const starterHasInjuryAlert = liveUserPitchStarters.some(
    (p) => p.injurySeverity === 'SEVERE' || p.injurySeverity === 'KNOCK',
  );
  const starterHasFatigueOrCardAlert = liveUserPitchStarters.some(
    (p) => p.stamina < 65 || p.yellowCard || (p.minutesPlayed >= 55 && p.rating < 5.9),
  );
  const hasQuickSubAlert = starterHasInjuryAlert || starterHasFatigueOrCardAlert;
  const topAssistantAdvice = (snapshot?.assistantAdvice ?? [])[0] ?? null;

  // Helper: Skip active replay or drop current highlight clip back to Tactical Radar Mode
  const handleSkipCurrentHighlight = () => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.activeReplay) {
      eng.skipReplay();
      syncSnapshotNow();
      return;
    }
    if (highlightMode === 'FULL') {
      setHighlightMode('KEY');
    }
    skipHighlightUntilSecRef.current = eng.matchSeconds + 180;
    setShowPitchSurface(false);
    syncSnapshotNow();
  };

  // Win Probability (Menang % • Seri % • Kalah %) from user perspective
  const winProbability = (() => {
    const hGoals = snapshot?.homeGoals ?? 0;
    const aGoals = snapshot?.awayGoals ?? 0;
    const uGoals = userSide === 'home' ? hGoals : aGoals;
    const oGoals = userSide === 'home' ? aGoals : hGoals;
    const goalDiff = uGoals - oGoals;
    const min = snapshot?.minute ?? 0;
    const timeFrac = Math.min(1, min / 90);
    const uXg = userSide === 'home' ? homeStats?.xG ?? 0 : awayStats?.xG ?? 0;
    const oXg = userSide === 'home' ? awayStats?.xG ?? 0 : homeStats?.xG ?? 0;
    const uPoss = userSide === 'home' ? homeStats?.possession ?? 50 : awayStats?.possession ?? 50;
    const repDiff =
      ((userSide === 'home' ? homeClub.reputation : awayClub.reputation) -
        (userSide === 'home' ? awayClub.reputation : homeClub.reputation)) /
      100;

    if (snapshot?.phase === 'FULL_TIME') {
      if (goalDiff > 0) return { win: 100, draw: 0, lose: 0 };
      if (goalDiff < 0) return { win: 0, draw: 0, lose: 100 };
      return { win: 0, draw: 100, lose: 0 };
    }

    const strengthScore =
      goalDiff * (1.35 + timeFrac * 1.9) +
      (uXg - oXg) * 0.45 +
      ((uPoss - 50) / 50) * 0.25 +
      repDiff * (1 - timeFrac * 0.65);

    const drawBase =
      goalDiff === 0
        ? Math.round(28 + timeFrac * 36)
        : Math.max(4, Math.round((24 - Math.abs(goalDiff) * 10) * (1 - timeFrac * 0.65)));
    const rem = Math.max(2, 100 - drawBase);
    const winShare = 1 / (1 + Math.exp(-strengthScore));
    const win = Math.max(1, Math.min(rem - 1, Math.round(rem * winShare)));
    const lose = Math.max(0, 100 - drawBase - win);
    return { win, draw: drawBase, lose };
  })();

  const isLiveHighlightFullscreen = Boolean(
    snapshot &&
      (snapshot.activeReplay ||
        (showPitchSurface &&
          (snapshot.phase === 'FIRST_HALF' || snapshot.phase === 'SECOND_HALF'))),
  );

  // Event ticker badge metadata for Bottom Event Ticker in Full-Bleed 2D Pitch Mode
  const tickerBadge = (() => {
    if (snapshot?.goalBanner) {
      return {
        label: lang === 'id' ? 'GOL!' : 'GOAL!',
        cls: 'bg-emerald-500 text-slate-950',
        text: `${snapshot.goalBanner.minute}' — ${snapshot.goalBanner.scorer} (${snapshot.goalBanner.clubName})`,
      };
    }
    if (snapshot?.varReview) {
      return {
        label: 'VAR',
        cls: 'bg-amber-400 text-slate-950',
        text: lang === 'id' ? snapshot.varReview.detailId : snapshot.varReview.detailEn,
      };
    }
    if (snapshot?.isCornerKickActive) {
      return {
        label: lang === 'id' ? 'TENDANGAN SUDUT' : 'CORNER KICK',
        cls: 'bg-sky-500 text-slate-950',
        text: latestCommentary
          ? lang === 'id'
            ? latestCommentary.textId
            : latestCommentary.textEn
          : lang === 'id'
          ? 'Pemain bersiap melepaskan umpan sepak pojok ke kotak penalti.'
          : 'Taker lines up the corner delivery into the penalty box.',
      };
    }
    if (snapshot?.isFreeKickActive || snapshot?.isPenaltyActive) {
      return {
        label: snapshot.isPenaltyActive
          ? lang === 'id'
            ? 'PENALTI'
            : 'PENALTY'
          : lang === 'id'
          ? 'PELANGGARAN'
          : 'FREE KICK',
        cls: 'bg-amber-500 text-slate-950',
        text: latestCommentary
          ? lang === 'id'
            ? latestCommentary.textId
            : latestCommentary.textEn
          : lang === 'id'
          ? 'Situasi bola mati di area berbahaya!'
          : 'Dangerous set-piece opportunity!',
      };
    }
    if (latestCommentary) {
      const evType = latestCommentary.type;
      const map: Record<string, { label: string; cls: string }> = {
        Goal: { label: lang === 'id' ? 'GOL!' : 'GOAL!', cls: 'bg-emerald-500 text-slate-950' },
        Penalty: { label: lang === 'id' ? 'PENALTI' : 'PENALTY', cls: 'bg-emerald-400 text-slate-950' },
        YellowCard: { label: lang === 'id' ? 'PELANGGARAN' : 'BOOKING', cls: 'bg-amber-400 text-slate-950' },
        RedCard: { label: lang === 'id' ? 'KARTU MERAH' : 'RED CARD', cls: 'bg-rose-500 text-white' },
        Save: { label: lang === 'id' ? 'PENYELAMATAN' : 'SAVE', cls: 'bg-sky-400 text-slate-950' },
        Chance: { label: lang === 'id' ? 'PELUANG' : 'CHANCE', cls: 'bg-[#1d63dc] text-white' },
        Offside: { label: 'OFFSIDE', cls: 'bg-rose-500 text-white' },
        Sub: { label: lang === 'id' ? 'PERGANTIAN' : 'SUB', cls: 'bg-sky-500 text-slate-950' },
        Injury: { label: lang === 'id' ? 'CEDERA' : 'INJURY', cls: 'bg-rose-500 text-white' },
      };
      const m = map[evType] ?? {
        label: lang === 'id' ? 'SOROTAN' : 'HIGHLIGHT',
        cls: 'bg-[#1d63dc] text-white',
      };
      return {
        ...m,
        text: `${latestCommentary.minute}' — ${
          lang === 'id' ? latestCommentary.textId : latestCommentary.textEn
        }`,
      };
    }
    return {
      label: lang === 'id' ? 'LANGSUNG' : 'LIVE',
      cls: 'bg-[#1d63dc] text-white',
      text:
        lang === 'id'
          ? 'Bola mengalir cepat dalam serangan berbahaya.'
          : 'Play builds quickly into a dangerous attacking phase.',
    };
  })();

  const phaseSteps = [
    {
      id: 'PRE',
      label: lang === 'id' ? '✓ PRATINJAU' : '✓ PREVIEW',
      done: true,
      active: snapshot?.phase === 'PRE_MATCH',
    },
    {
      id: 'H1',
      label: lang === 'id' ? '2 BABAK PERTAMA' : '2 FIRST HALF',
      done: snapshot?.phase === 'HALF_TIME' || snapshot?.phase === 'SECOND_HALF' || snapshot?.phase === 'FULL_TIME',
      active: snapshot?.phase === 'FIRST_HALF' || snapshot?.phase === 'HALF_TIME',
    },
    {
      id: 'H2',
      label: lang === 'id' ? '3 BABAK KEDUA' : '3 SECOND HALF',
      done: snapshot?.phase === 'FULL_TIME',
      active: snapshot?.phase === 'SECOND_HALF',
    },
    {
      id: 'FT',
      label: lang === 'id' ? '4 HASIL AKHIR' : '4 FULL TIME',
      done: snapshot?.phase === 'FULL_TIME',
      active: snapshot?.phase === 'FULL_TIME',
    },
  ];

  const getLiveRatingColor = (rating: number): string => {
    if (rating >= 7.5) return 'bg-emerald-500 text-slate-950';
    if (rating >= 6.8) return 'bg-sky-500 text-slate-950';
    if (rating >= 6.4) return 'bg-amber-400 text-slate-950';
    return 'bg-rose-500 text-white';
  };

  const homeDangerousCount = (snapshot?.momentumBins ?? []).filter(
    (b) => b.homePressure > b.awayPressure + 5,
  ).length;
  const awayDangerousCount = (snapshot?.momentumBins ?? []).filter(
    (b) => b.awayPressure > b.homePressure + 5,
  ).length;

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      {/* ===================================================================== */}
      {/* FULL-BLEED 100dvh 2D HIGHLIGHT PITCH MODE (Canvas stays mounted here) */}
      {/* ===================================================================== */}
      <div
        className={
          isLiveHighlightFullscreen
            ? 'fixed inset-0 z-40 flex h-dvh w-screen flex-col overflow-hidden bg-[#050C17] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]'
            : 'hidden'
        }
      >
        {/* Floating Top Broadcast Bar (wraps cleanly on narrow portrait screens) */}
        <div className="z-20 flex min-h-[42px] shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/80 bg-[#070E1E]/95 px-2 py-1 backdrop-blur-md sm:gap-2 sm:px-3">
          {/* Left: Competition Label + Replay Indicator */}
          <div className="flex min-w-0 items-center gap-2">
            <span className="hidden truncate font-display text-[10px] font-bold uppercase tracking-wider text-slate-300 md:inline">
              {compLabel}
            </span>
            {snapshot?.activeReplay ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-400 px-2 py-0.5 font-display text-[10px] font-extrabold uppercase tracking-wider text-slate-950 animate-pulse whitespace-nowrap">
                <Film className="h-3 w-3" />
                <span>{lang === 'id' ? 'TAYANGAN ULANG AKTIF' : 'REPLAY ACTIVE'}</span>
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-rose-300 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                LIVE
              </span>
            )}
          </div>

          {/* Center: Compact Scoreboard + Clock */}
          <div className="flex shrink-0 items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#0B1426] px-2 py-1 sm:gap-2 sm:px-2.5">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <ClubBadge
                shortName={homeClub.shortName}
                primaryColor={homeClub.primaryColor}
                secondaryColor={homeClub.secondaryColor}
                size={18}
              />
              <span className="font-display text-[11px] font-bold text-white sm:text-xs">{homeClub.shortName}</span>
            </div>
            <span className="font-mono text-xs font-extrabold text-white tabular-nums sm:text-sm">
              {snapshot?.homeGoals ?? 0}-{snapshot?.awayGoals ?? 0}
            </span>
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className="font-display text-[11px] font-bold text-white sm:text-xs">{awayClub.shortName}</span>
              <ClubBadge
                shortName={awayClub.shortName}
                primaryColor={awayClub.primaryColor}
                secondaryColor={awayClub.secondaryColor}
                size={18}
              />
            </div>
            <div className="h-3.5 w-px bg-slate-700" aria-hidden="true" />
            <span className="font-mono text-[11px] font-bold text-emerald-400 tabular-nums sm:text-xs">
              {minuteClockLabel}
            </span>
          </div>

          {/* Right: Speed Toggles (x1 / x2 / x3) + Tactics + Pause */}
          <div className="flex shrink-0 items-center gap-1">
            <div className="flex items-center rounded border border-slate-700/80 bg-[#0B1426] p-0.5">
              {([1, 2, 3] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className={`h-6 rounded px-1.5 font-mono text-[10px] font-bold transition-colors ${
                    speed === sp ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  ×{sp}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openSubsDrawer()}
              className={`relative flex h-7 items-center gap-1 rounded border px-2 text-[10px] font-bold whitespace-nowrap ${
                starterHasInjuryAlert
                  ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                  : 'border-slate-700 bg-[#0B1426] text-slate-200 hover:border-[#38BDF8]'
              }`}
            >
              <Users className="h-3 w-3" />
              <span className="hidden sm:inline">TAKTIK</span>
              <span className="font-mono tabular-nums">
                ({userSubsUsed}/{userMaxSubs})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-[#0B1426] text-slate-200 hover:border-[#38BDF8] hover:text-white"
              title={paused ? 'Lanjut' : 'Jeda'}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Center: Full-Bleed Crisp 2D Stadium Pitch Canvas */}
        <div
          className={`gt-safe-x relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#050C17] ${
            isCompactViewport || isLandscapeMobile ? 'p-0.5' : 'p-1.5 sm:p-2'
          }`}
        >
          <div className="relative flex h-full max-h-full w-full max-w-full items-center justify-center">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              className="aspect-[105/68] max-h-full max-w-full cursor-pointer object-contain shadow-2xl"
            />

            {/* Goal Banner Overlay */}
            {snapshot?.goalBanner && !snapshot?.activeReplay && (
              <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center px-3">
                <div className="rounded-lg border border-emerald-400/60 bg-[#070E1E]/94 px-4 py-1.5 text-center shadow-xl">
                  <div className="font-display text-base font-extrabold text-emerald-400">
                    {lang === 'id' ? 'GOL!' : 'GOAL!'} {snapshot.goalBanner.minute}&apos;
                  </div>
                  <div className="truncate text-xs font-semibold text-white">
                    {snapshot.goalBanner.scorer} · {snapshot.goalBanner.clubName}
                  </div>
                </div>
              </div>
            )}

            {/* VAR / Goal-Line Technology Broadcast Overlay */}
            {snapshot?.varReview && (() => {
              const vr = snapshot.varReview;
              const isGlt = vr.incidentType === 'GOAL_LINE_TECH';
              const isDecision = vr.stage === 'DECISION';
              const isPositiveVerdict =
                isDecision &&
                ((vr.incidentType === 'GOAL_OFFSIDE' && !vr.decisionOverturned) ||
                  (vr.incidentType === 'GOAL_LINE_TECH' && vr.decisionOverturned) ||
                  (vr.incidentType === 'PENALTY' && vr.decisionOverturned));
              const isNegativeVerdict =
                isDecision &&
                ((vr.incidentType === 'GOAL_OFFSIDE' && vr.decisionOverturned) ||
                  (vr.incidentType === 'GOAL_LINE_TECH' && !vr.decisionOverturned) ||
                  (vr.incidentType === 'RED_CARD' && vr.decisionOverturned));
              const borderTone = isNegativeVerdict
                ? 'border-rose-400/70'
                : isPositiveVerdict
                ? 'border-emerald-400/70'
                : 'border-amber-400/70';
              const badgeTone = isNegativeVerdict
                ? 'bg-rose-500 text-white'
                : isPositiveVerdict
                ? 'bg-emerald-500 text-[#04120D]'
                : 'bg-amber-400 text-[#0A1222]';
              return (
                <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center px-3">
                  <div className={`w-full max-w-md overflow-hidden rounded-lg border ${borderTone} bg-[#081020]/95 shadow-2xl`}>
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase ${badgeTone}`}>
                          {isGlt ? 'GLT' : 'VAR'}
                        </span>
                        <span className="truncate font-mono text-[11px] font-bold uppercase text-white">
                          {lang === 'id' ? vr.headlineId : vr.headlineEn}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] font-semibold uppercase text-slate-400">
                        {vr.stage === 'CHECKING' ? (lang === 'id' ? 'TINJAU' : 'CHECK') : 'FINAL'}
                      </span>
                    </div>
                    <div className="line-clamp-2 px-3 py-1 text-center text-[11px] text-slate-200">
                      {lang === 'id' ? vr.detailId : vr.detailEn}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Non-Blocking Minor Knock Alert */}
            {!forcedInjuryModal &&
              !snapshot?.varReview &&
              snapshot?.recentInjuryAlert &&
              snapshot.recentInjuryAlert.severity === 'KNOCK' && (() => {
                const knock = snapshot.recentInjuryAlert;
                const knockKey = `${knock.playerId}:${knock.minute}`;
                if (dismissedKnockKey === knockKey) return null;
                const rec = engine?.getBestBenchSubForInjured(userSide, knock.playerId)?.player ?? null;
                const canSubNow =
                  Boolean(rec) &&
                  userSubsUsed < userMaxSubs &&
                  (snapshot.phase === 'HALF_TIME' || userSubWindowsUsed < userMaxSubWindows);
                return (
                  <div className="absolute inset-x-0 top-2 z-20 flex justify-center px-3">
                    <div className="flex w-full max-w-lg items-center justify-between gap-2 rounded-lg border border-orange-500/60 bg-[#141008]/95 px-3 py-1.5 text-xs text-orange-100 shadow-2xl">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-orange-500 font-mono text-xs font-extrabold text-white">
                          +
                        </span>
                        <span className="truncate font-semibold text-white">
                          {knock.playerName} · {lang === 'id' ? knock.labelId : knock.labelEn}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {canSubNow && rec && (
                          <button
                            type="button"
                            onClick={() => {
                              if (engine?.makeSubstitution(userSide, knock.playerId, rec.id, false)) {
                                setDismissedKnockKey(knockKey);
                                syncSnapshotNow();
                              }
                            }}
                            className="rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
                          >
                            {lang === 'id' ? `Ganti (${rec.name})` : `Sub (${rec.name})`}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDismissedKnockKey(knockKey)}
                          className="rounded p-0.5 text-orange-300 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

            {/* Offside Notice */}
            {!snapshot?.varReview && snapshot?.activeOffsideCall && (
              <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center px-3">
                <div className="inline-flex items-center gap-2 rounded border border-rose-500/60 bg-[#081020]/94 px-2.5 py-1 text-[11px] font-semibold text-rose-200 shadow-lg">
                  <span className="rounded bg-rose-500 px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold text-white">
                    OFFSIDE
                  </span>
                  <span>{snapshot.activeOffsideCall.attackerName}</span>
                </div>
              </div>
            )}

            {/* Fourth Official Digital Substitution Board */}
            {!snapshot?.varReview &&
              !snapshot?.activeReplay &&
              !snapshot?.activeOffsideCall &&
              snapshot?.substitutionBoard &&
              snapshot.substitutionBoard.entries.length > 0 && (() => {
                const board = snapshot.substitutionBoard;
                const lead = board.entries[board.entries.length - 1];
                return (
                  <div
                    key={board.id}
                    className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-center px-3"
                  >
                    <div className="animate-gt-sub-board w-full max-w-[380px] overflow-hidden rounded-lg border border-slate-700/85 bg-[#060C18]/94 shadow-2xl">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-2.5 py-1 text-[10px]">
                        <span className="font-mono font-bold uppercase text-slate-300">
                          {lang === 'id' ? 'PERGANTIAN' : 'SUB'} · {lead.clubShortName}
                        </span>
                        <span className="font-mono font-bold text-slate-400">{lead.minute}&apos;</span>
                      </div>
                      <div className="divide-y divide-slate-800/70">
                        {board.entries.map((entry) => (
                          <div key={entry.id} className="grid grid-cols-2 gap-2 px-2.5 py-1 text-[11px]">
                            <div className="truncate font-semibold text-rose-300">
                              ↓ #{entry.outShirtNumber} {entry.outName}
                            </div>
                            <div className="truncate font-semibold text-emerald-300">
                              ↑ #{entry.inShirtNumber} {entry.inName}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}
          </div>
        </div>

        {/* Bottom Event Ticker (h-10) */}
        <div className="z-20 flex h-10 shrink-0 items-center justify-between gap-2 border-t border-slate-800/90 bg-[#070E1E]/95 px-2.5 backdrop-blur-md">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className={`shrink-0 rounded px-2 py-0.5 font-display text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap ${tickerBadge.cls}`}
            >
              {tickerBadge.label}
            </span>
            <p className="min-w-0 flex-1 truncate text-xs font-medium text-slate-100">
              {tickerBadge.text}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleSkipCurrentHighlight}
              className="flex h-7 items-center gap-1 rounded border border-slate-700 bg-[#0F1B33] px-2.5 font-display text-[10px] font-bold tracking-wider text-slate-200 transition-colors hover:border-[#38BDF8] hover:text-white whitespace-nowrap"
            >
              <span>{lang === 'id' ? 'LEWATI' : 'SKIP'}</span>
            </button>
            <button
              type="button"
              onClick={handleInstantFullTime}
              className="flex h-7 items-center gap-1 rounded border border-amber-500/50 bg-amber-500/15 px-2.5 font-display text-[10px] font-bold tracking-wider text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
            >
              <SkipForward className="h-3 w-3" />
              <span>{lang === 'id' ? 'LEWATI SEMUA' : 'SKIP ALL'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TACTICAL RADAR & LIVE RATING MODE (Between Highlights / HT / FT)      */}
      {/* ===================================================================== */}

      {/* 1. Top Scoreboard Header */}
      <header className="flex min-h-[46px] flex-wrap items-center justify-between gap-1.5 rounded-xl border border-slate-800/90 bg-[#0B1426] px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
        {/* Left: ● LIVE Badge + 4-Step Match Phase Tabs */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold uppercase tracking-wider whitespace-nowrap ${
              snapshot?.phase === 'FULL_TIME'
                ? 'bg-sky-500/20 text-sky-300'
                : snapshot?.phase === 'HALF_TIME'
                ? 'bg-amber-500/20 text-amber-300'
                : snapshot?.phase === 'PRE_MATCH'
                ? 'bg-slate-700/60 text-slate-300'
                : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                snapshot?.phase === 'FULL_TIME'
                  ? 'bg-sky-400'
                  : snapshot?.phase === 'HALF_TIME'
                  ? 'bg-amber-400'
                  : snapshot?.phase === 'PRE_MATCH'
                  ? 'bg-slate-400'
                  : 'bg-rose-400 animate-pulse'
              }`}
            />
            {snapshot?.phase === 'FULL_TIME'
              ? 'FT'
              : snapshot?.phase === 'HALF_TIME'
              ? 'HT'
              : snapshot?.phase === 'PRE_MATCH'
              ? 'PRE'
              : snapshot?.phase === 'SECOND_HALF'
              ? '2H'
              : '1H'}
          </span>

          <div className="no-scrollbar hidden items-center gap-1 overflow-x-auto md:flex">
            {phaseSteps.map((ps) => (
              <span
                key={ps.id}
                className={`rounded px-2 py-0.5 font-display text-[9.5px] font-bold tracking-wider whitespace-nowrap ${
                  ps.active
                    ? 'bg-[#1d63dc] text-white'
                    : ps.done
                    ? 'bg-slate-800/80 text-emerald-300'
                    : 'text-slate-500'
                }`}
              >
                {ps.label}
              </span>
            ))}
          </div>
        </div>

        {/* Right: Home vs Away Crests, Live Score & Match Clock */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <button
            type="button"
            onClick={() => onInspectClub?.(homeClub.id)}
            className="flex items-center gap-1 hover:text-emerald-300 sm:gap-1.5"
          >
            <span className="hidden max-w-[110px] truncate text-xs font-bold text-white sm:inline">
              {homeClub.shortName}
            </span>
            <ClubBadge
              shortName={homeClub.shortName}
              primaryColor={homeClub.primaryColor}
              secondaryColor={homeClub.secondaryColor}
              size={22}
            />
          </button>

          <div className="flex items-center gap-1 rounded border border-slate-700/80 bg-[#070D1A] px-2 py-0.5 font-mono text-sm font-extrabold text-white tabular-nums sm:gap-1.5 sm:px-2.5 sm:text-base">
            <span>{snapshot?.homeGoals ?? 0}</span>
            <span className="text-slate-600">-</span>
            <span>{snapshot?.awayGoals ?? 0}</span>
          </div>

          <button
            type="button"
            onClick={() => onInspectClub?.(awayClub.id)}
            className="flex items-center gap-1 hover:text-emerald-300 sm:gap-1.5"
          >
            <ClubBadge
              shortName={awayClub.shortName}
              primaryColor={awayClub.primaryColor}
              secondaryColor={awayClub.secondaryColor}
              size={22}
            />
            <span className="hidden max-w-[110px] truncate text-xs font-bold text-white sm:inline">
              {awayClub.shortName}
            </span>
          </button>

          <span className="min-w-[34px] rounded bg-emerald-500/15 px-1 py-0.5 text-center font-mono text-[11px] font-extrabold text-emerald-400 tabular-nums sm:min-w-[38px] sm:px-1.5 sm:text-xs">
            {minuteClockLabel}
          </span>
        </div>
      </header>

      {/* 2. Main Side-by-Side Static Tactical Overview & Interactive Manager Panel */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* LEFT (lg:col-span-7): STATIC TACTICAL OVERVIEW (Stationary formation markers — ZERO moving ball/players) */}
        <div className="flex flex-col gap-2.5 lg:col-span-7">
          {/* Formation & Live Tactical Overview Header Strip */}
          {(() => {
            const liveHomeTactics = engineRef.current?.homeTactics ?? homeClub.tactics;
            const liveAwayTactics = engineRef.current?.awayTactics ?? awayClub.tactics;
            const useVerticalPitch = !isLandscapeMobile && formationPitchWidth < 500;
            const pitchOrientation: 'vertical' | 'horizontal' = useVerticalPitch ? 'vertical' : 'horizontal';
            const compactMarker = useVerticalPitch || isLandscapeMobile || formationPitchWidth < 560;

            return (
              <>
                <div className="flex flex-col gap-1 rounded-xl border border-slate-800/90 bg-[#0B1426] px-2.5 py-1.5 text-[11px] sm:px-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: homeClub.primaryColor }} />
                      <span className="truncate font-bold text-white">{homeClub.shortName}</span>
                      <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#38BDF8]">
                        {liveHomeTactics.formation}
                      </span>
                    </div>
                    <span className="order-last w-full rounded border border-slate-700/80 bg-[#070D1A] px-2 py-0.5 text-center font-display text-[9.5px] font-bold uppercase tracking-wider text-slate-300 sm:order-none sm:w-auto sm:text-[10px]">
                      {lang === 'id' ? 'Formasi & Rating Langsung' : 'Live Formation & Ratings'}
                    </span>
                    <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                      <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        {liveAwayTactics.formation}
                      </span>
                      <span className="truncate font-bold text-white">{awayClub.shortName}</span>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: awayClub.primaryColor }} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-slate-800/70 pt-1 text-[9.5px] text-slate-400">
                    <span className="truncate font-mono">
                      {liveHomeTactics.teamInstructions?.mentality ?? 'Balanced'} · {liveHomeTactics.teamInstructions?.pressing ?? 'Standard'}
                    </span>
                    <span className="hidden font-display uppercase tracking-wider text-slate-500 sm:inline">
                      {lang === 'id' ? 'Ringkasan Taktik' : 'Tactical Summary'}
                    </span>
                    <span className="truncate font-mono text-right">
                      {liveAwayTactics.teamInstructions?.mentality ?? 'Balanced'} · {liveAwayTactics.teamInstructions?.pressing ?? 'Standard'}
                    </span>
                  </div>
                </div>

                <div
                  ref={formationPitchRef}
                  className={`relative mx-auto flex w-full overflow-hidden rounded-xl border border-emerald-500/30 bg-[#0b3d24] ${
                    useVerticalPitch
                      ? 'aspect-[68/105] max-w-[440px] min-h-[420px]'
                      : isLandscapeMobile
                      ? 'aspect-[105/68] min-h-[240px]'
                      : isTablet
                      ? 'aspect-[105/68] min-h-[360px]'
                      : 'aspect-[105/68] min-h-[300px] sm:min-h-[360px]'
                  }`}
                >
                  {/* Proportional 105:68 Pitch SVG Markings (Horizontal or Vertical) */}
                  {useVerticalPitch ? (
                    <svg
                      viewBox="0 0 680 1050"
                      preserveAspectRatio="xMidYMid meet"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      {Array.from({ length: 12 }, (_, idx) => (
                        <rect
                          key={idx}
                          x={0}
                          y={idx * (1050 / 12)}
                          width={680}
                          height={1050 / 12 + 1}
                          fill={idx % 2 === 0 ? '#0e4c2d' : '#0b4126'}
                        />
                      ))}
                      <g stroke="rgba(255,255,255,0.3)" strokeWidth="2.5" fill="none">
                        <rect x="24" y="24" width="632" height="1002" rx="3" />
                        <line x1="24" y1="525" x2="656" y2="525" />
                        <circle cx="340" cy="525" r="88" />
                        <circle cx="340" cy="525" r="4" fill="rgba(255,255,255,0.45)" />
                        {/* Away Top Penalty Box */}
                        <rect x="148" y="24" width="384" height="156" />
                        <rect x="246" y="24" width="188" height="54" />
                        <circle cx="340" cy="128" r="3" fill="rgba(255,255,255,0.4)" />
                        <path d="M 276 180 A 84 84 0 0 0 404 180" />
                        {/* Home Bottom Penalty Box */}
                        <rect x="148" y="870" width="384" height="156" />
                        <rect x="246" y="972" width="188" height="54" />
                        <circle cx="340" cy="922" r="3" fill="rgba(255,255,255,0.4)" />
                        <path d="M 276 870 A 84 84 0 0 1 404 870" />
                      </g>
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 1050 680"
                      preserveAspectRatio="xMidYMid meet"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      {Array.from({ length: 12 }, (_, idx) => (
                        <rect
                          key={idx}
                          x={idx * (1050 / 12)}
                          y={0}
                          width={1050 / 12 + 1}
                          height={680}
                          fill={idx % 2 === 0 ? '#0e4c2d' : '#0b4126'}
                        />
                      ))}
                      <g stroke="rgba(255,255,255,0.3)" strokeWidth="2.5" fill="none">
                        <rect x="24" y="24" width="1002" height="632" rx="3" />
                        <line x1="525" y1="24" x2="525" y2="656" />
                        <circle cx="525" cy="340" r="88" />
                        <circle cx="525" cy="340" r="4" fill="rgba(255,255,255,0.45)" />
                        {/* Home Left Penalty Box */}
                        <rect x="24" y="148" width="156" height="384" />
                        <rect x="24" y="246" width="54" height="188" />
                        <circle cx="128" cy="340" r="3" fill="rgba(255,255,255,0.4)" />
                        <path d="M 180 276 A 84 84 0 0 1 180 404" />
                        {/* Away Right Penalty Box */}
                        <rect x="870" y="148" width="156" height="384" />
                        <rect x="972" y="246" width="54" height="188" />
                        <circle cx="922" cy="340" r="3" fill="rgba(255,255,255,0.4)" />
                        <path d="M 870 276 A 84 84 0 0 0 870 404" />
                      </g>
                    </svg>
                  )}

                  {/* Team Direction Badges */}
                  <div className="pointer-events-none absolute inset-0 z-10">
                    {useVerticalPitch ? (
                      <>
                        <span className="absolute top-1.5 left-2 rounded bg-[#070D1A]/75 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                          {awayClub.shortName} · {liveAwayTactics.formation}
                        </span>
                        <span className="absolute bottom-1.5 left-2 rounded bg-[#070D1A]/75 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#38BDF8]">
                          {homeClub.shortName} · {liveHomeTactics.formation}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="absolute bottom-1.5 left-2 rounded bg-[#070D1A]/75 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#38BDF8]">
                          {homeClub.shortName} · {liveHomeTactics.formation} →
                        </span>
                        <span className="absolute bottom-1.5 right-2 rounded bg-[#070D1A]/75 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                          ← {awayClub.shortName} · {liveAwayTactics.formation}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Formation-Locked Player Markers (Live ratings, stamina, subs & tactical changes) */}
                  <div className="relative z-10 h-full w-full">
                    {(['home', 'away'] as const).map((side) => {
                      const isHome = side === 'home';
                      const clubObj = isHome ? homeClub : awayClub;
                      const liveTactics = isHome ? liveHomeTactics : liveAwayTactics;
                      const liveSidePlayers = (snapshot?.players ?? []).filter((p) => p.side === side && !p.redCard);
                      const liveById = new Map(liveSidePlayers.map((p) => [p.id, p]));
                      const liveBySlot = new Map(liveSidePlayers.map((p) => [p.slotIndex, p]));
                      const usedPlayerIds = new Set<string>();

                      // Prefer live engine slots (reflects mid-match formation switches immediately)
                      const slots = (liveTactics?.slots ?? []).slice(0, 11);
                      const slotLayout = resolveTacticalFormationLayout(
                        slots.map((s) => ({
                          position: s.position,
                          x: s.x,
                          y: s.y,
                        })),
                        side,
                        pitchOrientation,
                      );

                      return slots.map((slot, idx) => {
                        let livePlayer =
                          liveBySlot.get(slot.slotIndex) ??
                          liveBySlot.get(idx) ??
                          (slot.playerId ? liveById.get(slot.playerId) : undefined);
                        if (livePlayer && usedPlayerIds.has(livePlayer.id)) {
                          livePlayer = undefined;
                        }
                        if (!livePlayer) {
                          livePlayer = liveSidePlayers.find((p) => !usedPlayerIds.has(p.id));
                        }
                        if (!livePlayer) return null;
                        usedPlayerIds.add(livePlayer.id);

                        const coords = slotLayout[idx] ?? { leftPct: 50, topPct: 50 };
                        const nameParts = livePlayer.name.trim().split(/\s+/);
                        const lastWord = nameParts[nameParts.length - 1] ?? livePlayer.name;
                        const shortName = lastWord.slice(0, compactMarker ? 7 : 9);
                        const ratingVal = Number.isFinite(livePlayer.rating) ? livePlayer.rating : 6.6;
                        const ratingCls = getLiveRatingColor(ratingVal);
                        const isInj = livePlayer.injurySeverity !== 'NONE';
                        const hasYellow = livePlayer.yellowCardsCount >= 1;
                        const isGk = slot.position === 'GK' || livePlayer.position === 'GK';

                        return (
                          <button
                            key={`static_${side}_${slot.slotIndex ?? idx}_${livePlayer.id}`}
                            type="button"
                            onClick={() => {
                              const fullP = career.players[livePlayer.id] ?? engineRef.current?.allPlayers[livePlayer.id];
                              if (fullP) onInspectPlayer(fullP);
                            }}
                            style={{ left: `${coords.leftPct}%`, top: `${coords.topPct}%` }}
                            title={`${livePlayer.shirtNumber} ${livePlayer.name} (${slot.position}) · ${ratingVal.toFixed(1)} · ${Math.round(livePlayer.stamina)}%`}
                            className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none transition-all duration-300"
                          >
                            <div className="relative flex items-center">
                              <div
                                className={`flex items-center justify-center rounded-full border-[1.5px] font-extrabold text-white shadow-md ${
                                  compactMarker ? 'h-5 w-5 text-[9px]' : 'h-6 w-6 text-[10px]'
                                } ${isInj ? 'ring-2 ring-rose-500' : 'group-hover:ring-2 group-hover:ring-white/80'}`}
                                style={{
                                  backgroundColor: isGk ? '#F59E0B' : clubObj.primaryColor,
                                  borderColor: isGk ? '#0F172A' : clubObj.secondaryColor || '#fff',
                                }}
                              >
                                {livePlayer.shirtNumber}
                              </div>
                              <span
                                className={`-ml-1 rounded px-0.5 py-[1px] font-mono font-extrabold leading-none shadow tabular-nums ${
                                  compactMarker ? 'text-[7.5px]' : 'text-[8px]'
                                } ${ratingCls}`}
                              >
                                {ratingVal.toFixed(1)}
                              </span>
                              {hasYellow && (
                                <span className="absolute -top-1 -left-1 h-2.5 w-1.5 rounded-[1px] border border-slate-950 bg-amber-400" />
                              )}
                            </div>
                            <span
                              className={`mt-0.5 truncate rounded bg-[#070D1A]/90 px-1 font-semibold leading-tight text-slate-100 whitespace-nowrap ${
                                compactMarker ? 'max-w-[50px] text-[7.5px]' : 'max-w-[62px] text-[8.5px]'
                              }`}
                            >
                              {shortName}
                            </span>
                            {/* Micro stamina bar */}
                            <span className={`mt-[1px] block h-[2px] overflow-hidden rounded-full bg-slate-900/90 ${compactMarker ? 'w-6' : 'w-7'}`}>
                              <span
                                className={`block h-full ${
                                  livePlayer.stamina < 55
                                    ? 'bg-rose-500'
                                    : livePlayer.stamina < 70
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-400'
                                }`}
                                style={{ width: `${Math.max(5, Math.min(100, livePlayer.stamina))}%` }}
                              />
                            </span>
                          </button>
                        );
                      });
                    })}
                  </div>

            {/* Pre-Match Kick-Off Overlay */}
            {snapshot?.phase === 'PRE_MATCH' && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070E1E]/75 p-2 backdrop-blur-[1px]">
                <div className="rounded-xl border border-slate-700 bg-[#0B1426]/95 px-5 py-3 text-center shadow-2xl">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                    {compLabel}
                  </div>
                  <div className="mt-0.5 font-display text-sm font-bold text-white">
                    {homeClub.shortName} vs {awayClub.shortName}
                  </div>
                  <button
                    type="button"
                    onClick={handleKickOffOrSecondHalf}
                    className="gt-pressable mt-2.5 inline-flex h-8 items-center gap-1.5 rounded bg-emerald-600 px-4 font-display text-xs font-bold tracking-wider text-white hover:bg-emerald-500"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{lang === 'id' ? 'KICK-OFF PERTANDINGAN' : 'KICK-OFF MATCH'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Half-Time Overlay */}
            {snapshot?.phase === 'HALF_TIME' && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070E1E]/78 p-2 backdrop-blur-[1px]">
                <div className="rounded-xl border border-slate-700 bg-[#0B1426]/96 px-5 py-3 text-center shadow-2xl">
                  <div className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    {lang === 'id' ? "TURUN MINUM (45')" : "HALF-TIME (45')"}
                  </div>
                  <div className="mt-0.5 font-mono text-xl font-extrabold text-white tabular-nums">
                    {homeClub.shortName} {snapshot.homeGoals} - {snapshot.awayGoals} {awayClub.shortName}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                    {!halfTimeTalkDone && (
                      <button
                        type="button"
                        onClick={() => setHalfTimeTalkOpen(true)}
                        className="h-8 rounded border border-slate-700 bg-[#111D34] px-3 text-[11px] font-semibold text-slate-200 hover:border-[#38BDF8] hover:text-white"
                      >
                        Team Talk
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openSubsDrawer()}
                      className="h-8 rounded border border-slate-700 bg-[#111D34] px-3 text-[11px] font-semibold text-slate-200 hover:border-[#38BDF8] hover:text-white"
                    >
                      {lang === 'id' ? 'Taktik & Ganti' : 'Tactics & Subs'}
                    </button>
                    <button
                      type="button"
                      onClick={handleKickOffOrSecondHalf}
                      className="inline-flex h-8 items-center gap-1 rounded bg-emerald-600 px-3.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{lang === 'id' ? 'Mulai Babak 2' : 'Start 2nd Half'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
              </>
            );
          })()}

          {/* Live Possession Bar (PENGUASAAN BOLA %) */}
          <div className="flex min-h-[32px] flex-wrap items-center gap-2 rounded-xl border border-slate-800/90 bg-[#0B1426] px-3 py-1.5">
            <span className="shrink-0 font-display text-[9.5px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
              {lang === 'id' ? 'PENGUASAAN BOLA' : 'POSSESSION'}
            </span>
            <span className="shrink-0 font-mono text-[11px] font-bold text-white tabular-nums">
              {homeStats?.possession ?? 50}%
            </span>
            <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${homeStats?.possession ?? 50}%`,
                  backgroundColor: homeClub.primaryColor || '#1d63dc',
                }}
              />
              <div
                className="h-full flex-1 transition-all duration-300"
                style={{ backgroundColor: awayClub.primaryColor || '#F59E0B' }}
              />
            </div>
            <span className="shrink-0 font-mono text-[11px] font-bold text-white tabular-nums">
              {awayStats?.possession ?? 50}%
            </span>
            <span className="hidden shrink-0 font-mono text-[10px] text-slate-400 md:inline tabular-nums whitespace-nowrap">
              · xG {(homeStats?.xG ?? 0).toFixed(2)}-{(awayStats?.xG ?? 0).toFixed(2)} ·{' '}
              {lang === 'id' ? 'Tmb' : 'Sh'} {homeStats?.shots ?? 0}-{awayStats?.shots ?? 0}
            </span>
          </div>
        </div>

        {/* RIGHT (lg:col-span-5): Momentum + Win Prob + Interactive Manager Panel (Stats / Players / Coaching Staff / Commentary) */}
        <div className="flex flex-col gap-2.5 lg:col-span-5">
          {coachFeedbackMsg && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200">
              {coachFeedbackMsg}
            </div>
          )}

          {/* 1. SERANGAN BERBAHAYA Momentum Timeline (Engine momentumBins + team legend + time axis) */}
          <div className="shrink-0 rounded-lg border border-slate-800/90 bg-[#0B1426] p-2">
            <div className="mb-1 flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-300 whitespace-nowrap">
                  {lang === 'id' ? 'MOMENTUM' : 'MOMENTUM'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[9px] text-slate-400">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: homeClub.primaryColor || '#1d63dc' }} />
                  {homeClub.shortName}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[9px] text-slate-400">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: awayClub.primaryColor || '#F59E0B' }} />
                  {awayClub.shortName}
                </span>
              </div>
              <span className="font-mono text-[10px] font-bold text-slate-200 tabular-nums whitespace-nowrap">
                {homeDangerousCount} - {awayDangerousCount}
              </span>
            </div>
            <div className="relative flex h-9 items-center gap-[2px] overflow-hidden rounded border border-slate-800 bg-[#070D1A] px-1">
              <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-slate-700/80" />
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-slate-700/45" />
              {(snapshot?.momentumBins && snapshot.momentumBins.length > 0
                ? snapshot.momentumBins
                : Array.from({ length: 18 }, (_, i) => ({
                    minute: (i + 1) * 5,
                    homePressure: 50,
                    awayPressure: 50,
                  }))
              ).map((m, idx) => {
                const diff = m.homePressure - m.awayPressure;
                const isHomeMom = diff >= 0;
                const pct = Math.max(14, Math.min(48, Math.abs(diff) * 1.4));
                const activeBin = m.minute <= Math.max(5, (snapshot?.minute ?? 0) + 4);
                return (
                  <div key={`${m.minute}_${idx}`} className="relative flex h-full flex-1 flex-col justify-center">
                    <div
                      className="w-full rounded-[1px]"
                      style={{
                        height: `${pct}%`,
                        alignSelf: 'center',
                        transform: isHomeMom ? 'translateY(-50%)' : 'translateY(50%)',
                        backgroundColor: isHomeMom
                          ? homeClub.primaryColor || '#1d63dc'
                          : awayClub.primaryColor || '#F59E0B',
                        opacity: activeBin ? 0.9 : 0.16,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-0.5 flex items-center justify-between px-0.5 font-mono text-[8.5px] text-slate-500 tabular-nums">
              <span>0&apos;</span>
              <span>45&apos; HT</span>
              <span>90&apos;</span>
            </div>
          </div>

          {/* 2. Live Win Probability OR Final Match Result Card at FULL_TIME */}
          {snapshot?.phase === 'FULL_TIME' ? (
            <div className="shrink-0 rounded-lg border border-sky-500/35 bg-[#0D1A33] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  {lang === 'id' ? 'HASIL AKHIR' : 'FINAL RESULT'}
                </span>
                {(() => {
                  const uGoals = userSide === 'home' ? snapshot.homeGoals : snapshot.awayGoals;
                  const oGoals = userSide === 'home' ? snapshot.awayGoals : snapshot.homeGoals;
                  const diff = uGoals - oGoals;
                  const cls =
                    diff > 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : diff < 0
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-slate-600/30 text-slate-200';
                  const lbl =
                    diff > 0
                      ? lang === 'id' ? 'MENANG' : 'WIN'
                      : diff < 0
                      ? lang === 'id' ? 'KALAH' : 'LOSS'
                      : lang === 'id' ? 'SERI' : 'DRAW';
                  return (
                    <span className={`rounded px-2 py-0.5 font-mono text-[10px] font-extrabold ${cls}`}>
                      {lbl}
                    </span>
                  );
                })()}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-extrabold text-white tabular-nums">
                  {homeClub.shortName} {snapshot.homeGoals} - {snapshot.awayGoals} {awayClub.shortName}
                </span>
                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                  xG {(homeStats?.xG ?? 0).toFixed(2)} - {(awayStats?.xG ?? 0).toFixed(2)}
                </span>
              </div>
            </div>
          ) : (
            <div className="shrink-0 rounded-lg border border-slate-800/90 bg-[#0B1426] p-2">
              <div className="mb-1 flex items-center justify-between gap-1 text-[10px]">
                <span className="font-display font-bold uppercase tracking-wider text-slate-300 whitespace-nowrap">
                  {lang === 'id' ? 'PROBABILITAS MENANG' : 'WIN PROBABILITY'}
                </span>
                <span className="font-mono text-[10px] font-semibold text-slate-300 tabular-nums whitespace-nowrap">
                  <span className="text-emerald-300">{lang === 'id' ? 'M' : 'W'} {winProbability.win}%</span>
                  {' • '}
                  <span className="text-slate-300">{lang === 'id' ? 'S' : 'D'} {winProbability.draw}%</span>
                  {' • '}
                  <span className="text-rose-300">{lang === 'id' ? 'K' : 'L'} {winProbability.lose}%</span>
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${winProbability.win}%` }}
                />
                <div
                  className="h-full bg-slate-500 transition-all duration-300"
                  style={{ width: `${winProbability.draw}%` }}
                />
                <div
                  className="h-full bg-rose-500 transition-all duration-300"
                  style={{ width: `${winProbability.lose}%` }}
                />
              </div>
            </div>
          )}

          {/* 3. Interactive Manager Intel Panel (Live Stats / Players / Coaching Staff / Commentary) */}
          {snapshot && (
            <MatchdayIntelTabs
              snapshot={snapshot}
              homeClub={homeClub}
              awayClub={awayClub}
              userSide={userSide}
              lang={lang}
              coachOpinions={coachOpinions}
              dismissedOpinionIds={dismissedCoachIds}
              onDismissOpinion={(id) =>
                setDismissedCoachIds((prev) => {
                  const next = new Set(prev);
                  next.add(id);
                  return next;
                })
              }
              onRequestApplyOpinion={(opinion) => setPendingCoachConfirm(opinion)}
              onInspectPlayer={onInspectPlayer}
              allPlayers={engineRef.current?.allPlayers ?? career.players}
              keyTimelineEvents={keyTimelineEvents}
              eventLabel={eventLabel}
              statusText={statusText}
              activeTab={intelTab}
              onTabChange={setIntelTab}
              onOpenTacticsDrawer={() => openSubsDrawer()}
              ftSummarySlot={
                snapshot.phase === 'FULL_TIME' ? (
                  <div className="shrink-0 space-y-1.5 border-b border-slate-800 bg-[#0D1A33] p-2.5">
                    {motmInfo && (
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                        <Trophy className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate font-bold text-white">{motmInfo.name}</span>
                        <span className="font-mono text-slate-300">({motmInfo.rating.toFixed(1)})</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={finishingMatch}
                        onClick={() => handleExitMatch(true)}
                        className="h-8 flex-1 rounded border border-slate-700 bg-[#0B1426] px-2 text-[11px] font-semibold text-slate-200 hover:border-[#38BDF8] hover:text-white disabled:opacity-50 whitespace-nowrap"
                      >
                        {lang === 'id' ? 'Laporan & Heatmap' : 'Match Report'}
                      </button>
                      <button
                        type="button"
                        disabled={finishingMatch}
                        onClick={() => handleExitMatch(false)}
                        className="h-8 flex-1 rounded bg-emerald-600 px-2 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
                      >
                        {lang === 'id' ? 'Lanjut Hub' : 'Continue'}
                      </button>
                    </div>
                  </div>
                ) : undefined
              }
            />
          )}
        </div>
      </div>

      {/* 3. Bottom Control Dock */}
      <footer className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-[#0B1426] px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        {/* Left: MENTALITAS Selector + TAYANGAN 2D Filter */}
        <div className="flex shrink-0 items-center gap-1.5">
          <label className="flex items-center gap-1">
            <span className="hidden font-display text-[9px] font-bold uppercase tracking-wider text-slate-400 lg:inline whitespace-nowrap">
              {lang === 'id' ? 'MENTALITAS' : 'MENTALITY'}
            </span>
            <select
              disabled={snapshot?.phase === 'FULL_TIME'}
              value={userTacticsNow.teamInstructions.mentality}
              onChange={(e) => handleSetMentality(e.target.value as Mentality)}
              className="h-7 rounded border border-slate-700 bg-[#070D1A] px-2 text-[10.5px] font-semibold text-slate-100 focus:border-[#1d63dc] focus:outline-none disabled:opacity-40"
            >
              {MENTALITY_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {lang === 'id' ? m.shortId : m.shortEn}
                </option>
              ))}
            </select>
          </label>

          {/* TAYANGAN 2D Filter (SOROTAN PENTING / LENGKAP) */}
          <div className="flex h-7 items-center rounded border border-slate-700/80 bg-[#070D1A] p-0.5">
            <button
              type="button"
              onClick={() => setHighlightMode('KEY')}
              className={`h-full rounded px-2 font-display text-[9.5px] font-bold tracking-wider transition-colors whitespace-nowrap ${
                highlightMode === 'KEY' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'id' ? 'SOROTAN PENTING' : 'KEY HIGHLIGHTS'}
            </button>
            <button
              type="button"
              onClick={() => {
                skipHighlightUntilSecRef.current = 0;
                setHighlightMode('FULL');
                setShowPitchSurface(true);
              }}
              className={`h-full rounded px-2 font-display text-[9.5px] font-bold tracking-wider transition-colors whitespace-nowrap ${
                highlightMode === 'FULL' ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'id' ? 'LENGKAP' : 'FULL 2D'}
            </button>
          </div>
        </div>

        {/* Right: Speed (x1/x2/x3) + TAKTIK (X/5) + SIM CEPAT + JEDA / LANJUT */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Speed Buttons (x1, x2, x3) */}
          <div className="flex h-7 items-center rounded border border-slate-700/80 bg-[#070D1A] p-0.5">
            {([1, 2, 3] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={`h-full rounded px-1.5 font-mono text-[10px] font-bold transition-colors ${
                  speed === sp ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                ×{sp}
              </button>
            ))}
          </div>

          {/* TAKTIK (0/5) Quick Drawer Button */}
          <button
            type="button"
            disabled={snapshot?.phase === 'FULL_TIME'}
            onClick={() => openSubsDrawer()}
            className={`relative flex h-7 items-center gap-1 rounded border px-2 font-display text-[10px] font-bold tracking-wider transition-colors disabled:opacity-40 whitespace-nowrap ${
              starterHasInjuryAlert
                ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                : starterHasFatigueOrCardAlert
                ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 bg-[#111D34] text-slate-100 hover:border-[#38BDF8]'
            }`}
          >
            <Users className="h-3 w-3 shrink-0" />
            <span>
              {lang === 'id' ? 'TAKTIK' : 'TACTICS'} ({userSubsUsed}/{userMaxSubs})
            </span>
            {hasQuickSubAlert && (
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full animate-pulse ${
                  starterHasInjuryAlert ? 'bg-rose-400' : 'bg-amber-400'
                }`}
              />
            )}
          </button>

          {/* SIM CEPAT */}
          {snapshot && snapshot.phase !== 'FULL_TIME' && (
            <button
              type="button"
              onClick={handleInstantFullTime}
              className="flex h-7 items-center gap-1 rounded border border-slate-700 bg-[#111D34] px-2 font-display text-[10px] font-bold tracking-wider text-slate-200 hover:border-amber-400 hover:text-amber-200 whitespace-nowrap"
            >
              <SkipForward className="h-3 w-3" />
              <span>{lang === 'id' ? 'SIM CEPAT' : 'QUICK SIM'}</span>
            </button>
          )}

          {/* JEDA / LANJUT (or KICK-OFF / BABAK 2 / LANJUT HUB) */}
          {snapshot?.phase === 'FULL_TIME' ? (
            <button
              type="button"
              disabled={finishingMatch}
              onClick={() => handleExitMatch(false)}
              className="flex h-7 items-center gap-1 rounded bg-emerald-600 px-3 font-display text-[10.5px] font-bold tracking-wider text-white hover:bg-emerald-500 whitespace-nowrap"
            >
              <span>{lang === 'id' ? 'LANJUT' : 'CONTINUE'}</span>
            </button>
          ) : snapshot?.phase === 'PRE_MATCH' || snapshot?.phase === 'HALF_TIME' ? (
            <button
              type="button"
              onClick={handleKickOffOrSecondHalf}
              className="flex h-7 items-center gap-1 rounded bg-emerald-600 px-3 font-display text-[10.5px] font-bold tracking-wider text-white hover:bg-emerald-500 whitespace-nowrap"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>
                {snapshot.phase === 'PRE_MATCH'
                  ? 'KICK-OFF'
                  : lang === 'id'
                  ? 'BABAK 2'
                  : '2ND HALF'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className={`flex h-7 items-center gap-1 rounded px-2.5 font-display text-[10.5px] font-bold tracking-wider text-white whitespace-nowrap ${
                paused ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-[#1d63dc] hover:bg-[#256ee8]'
              }`}
            >
              {paused ? <Play className="h-3 w-3 fill-current" /> : <Pause className="h-3 w-3" />}
              <span>{paused ? (lang === 'id' ? 'LANJUT' : 'RESUME') : lang === 'id' ? 'JEDA' : 'PAUSE'}</span>
            </button>
          )}
        </div>
      </footer>

      {/* FAST 2-TAP MOBILE SUBSTITUTION DRAWER (FIFA 5 Subs / 3 Windows + Concussion Protocol) */}
      {subsDrawerOpen && (() => {
        const regularAllowed =
          userSubsUsed < userMaxSubs &&
          (userSubWindowsUsed < userMaxSubWindows ||
            snapshot?.phase === 'HALF_TIME' ||
            snapshot?.phase === 'PRE_MATCH');
        const remainingSubs = Math.max(0, userMaxSubs - userSubsUsed);
        const quotaExhausted = userSubsUsed >= userMaxSubs && !selectedOutConcussionEligible;
        const windowsExhausted =
          userSubWindowsUsed >= userMaxSubWindows &&
          snapshot?.phase !== 'HALF_TIME' &&
          snapshot?.phase !== 'PRE_MATCH' &&
          !selectedOutConcussionEligible;

        return (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
            onClick={closeSubsDrawer}
          >
            <div
              className="flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border border-slate-800 bg-[#0E172A] shadow-2xl sm:max-h-[88vh] sm:max-w-3xl sm:rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* STICKY HEADER */}
              <div className="shrink-0 border-b border-slate-800 bg-[#0E172A]">
                {/* Row 1: Title + FIFA Counters + Close */}
                <div className="flex items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-white">
                        {lang === 'id' ? 'Pergantian Pemain' : 'Substitutions'}
                      </h3>
                      <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 tabular-nums">
                        {userSubsUsed}/{userMaxSubs}
                      </span>
                      <span className="shrink-0 rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums">
                        {lang === 'id' ? `Jendela ${userSubWindowsUsed}/${userMaxSubWindows}` : `Win ${userSubWindowsUsed}/${userMaxSubWindows}`}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {lang === 'id'
                        ? `Regulasi FIFA (Turun Minum gratis)${canUseConcussionSub ? ' · 1 Gegar Otak Darurat' : ''}`
                        : `FIFA Rules (Half-Time free)${canUseConcussionSub ? ' · 1 Emergency Concussion Sub' : ''}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeSubsDrawer}
                    aria-label={lang === 'id' ? 'Tutup' : 'Close'}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Row 2: Compact Single-Row Collapsible Formation Bar */}
                <div className="border-t border-slate-800/80 bg-[#0A1222] px-4 py-1.5 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setFormationPickerOpen((prev) => !prev)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0E172A] px-2.5 py-1 text-xs font-semibold text-slate-200 transition-colors hover:border-emerald-500/60 hover:text-white whitespace-nowrap"
                    >
                      <span className="text-slate-400 font-normal">
                        {lang === 'id' ? 'Formasi:' : 'Formation:'}
                      </span>
                      <span className="font-mono font-bold text-emerald-300">
                        {userTacticsNow.formation}
                      </span>
                      {formationPickerOpen ? (
                        <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </button>
                    <span className="truncate text-[11px] text-slate-400">
                      {selectedOutPlayer
                        ? lang === 'id'
                          ? 'Langkah 2/2: Pilih pengganti'
                          : 'Step 2/2: Pick substitute'
                        : lang === 'id'
                        ? 'Langkah 1/2: Ketuk pemain keluar'
                        : 'Step 1/2: Tap player to sub off'}
                    </span>
                  </div>

                  {formationPickerOpen && (
                    <div className="mt-2 grid grid-cols-4 gap-1.5 pb-1 sm:grid-cols-6">
                      {(Object.keys(FORMATIONS) as FormationId[]).map((fid) => {
                        const active = userTacticsNow.formation === fid;
                        return (
                          <button
                            key={fid}
                            type="button"
                            onClick={() => {
                              handleChangeFormation(fid);
                              setFormationPickerOpen(false);
                            }}
                            className={`rounded-md border px-2 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
                              active
                                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                                : 'border-slate-800 bg-[#0E172A] text-slate-300 hover:border-slate-600 hover:text-white'
                            }`}
                          >
                            {fid}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Row 3A: Sticky Selected Pitch Player Banner (Step 1 Active) */}
                {selectedOutPlayer && (
                  <div
                    className={`flex items-center justify-between gap-2 border-t px-4 py-2 sm:px-5 ${
                      selectedOutPlayer.injurySeverity !== 'NONE'
                        ? 'border-rose-500/40 bg-rose-950/50'
                        : 'border-emerald-500/35 bg-emerald-950/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1 text-xs leading-snug">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-200">
                        <span className="font-semibold text-emerald-300">
                          {lang === 'id' ? 'Ganti:' : 'Replace:'}
                        </span>
                        <span className="font-bold text-white">{selectedOutPlayer.name}</span>
                        <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                          ({selectedOutPlayer.position} · {Math.round(selectedOutPlayer.stamina)}%
                          {selectedOutPlayer.injurySeverity !== 'NONE' ? ' · INJ' : ''})
                        </span>
                        {selectedOutConcussionEligible && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            {lang === 'id' ? 'Gegar Otak' : 'Concussion'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-300">
                        {lang === 'id'
                          ? 'Pilih pemain pengganti di bawah:'
                          : 'Select a replacement from the bench below:'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedOutId(null);
                        setSubDrawerTab('PITCH');
                      }}
                      className="shrink-0 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-slate-500 hover:text-white whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Batal' : 'Cancel'}
                    </button>
                  </div>
                )}

                {/* Row 3B: Confirmation Banner after completing a sub / swap */}
                {!selectedOutPlayer && lastSubFeedback && (
                  <div className="flex items-center justify-between gap-2 border-t border-emerald-500/40 bg-emerald-950/45 px-4 py-2 text-xs sm:px-5">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 text-emerald-100">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span className="truncate font-semibold">{lastSubFeedback.outName}</span>
                      {lastSubFeedback.type === 'SUB' ? (
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <ArrowRightLeft className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                      )}
                      <span className="truncate font-bold text-emerald-300">
                        {lastSubFeedback.inName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLastSubFeedback(null)}
                      className="shrink-0 rounded p-1 text-emerald-300/70 hover:bg-emerald-900/50 hover:text-emerald-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Row 4: Mobile 2-Tab Switcher (Auto-jumps to Bench on Step 1) */}
                <div className="grid grid-cols-2 border-t border-slate-800 bg-[#0A1222] md:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setSubDrawerTab('PITCH');
                      subDrawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`flex items-center justify-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                      subDrawerTab === 'PITCH'
                        ? 'border-emerald-400 bg-[#0E172A] text-white'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>{lang === 'id' ? 'Di Lapangan' : 'On Pitch'}</span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      ({drawerOnPitch.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSubDrawerTab('BENCH');
                      subDrawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`flex items-center justify-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                      subDrawerTab === 'BENCH'
                        ? 'border-emerald-400 bg-[#0E172A] text-emerald-300'
                        : selectedOutPlayer
                        ? 'border-transparent text-emerald-300'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {selectedOutPlayer && (
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    )}
                    <span>{lang === 'id' ? 'Bangku Cadangan' : 'Bench'}</span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      ({sortedBenchEntries.length})
                    </span>
                  </button>
                </div>
              </div>

              {/* UNIFIED SCROLLABLE BODY (Mobile switches cleanly; Desktop shows side-by-side) */}
              <div
                ref={subDrawerBodyRef}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-slate-800">
                  {/* ON PITCH LIST */}
                  <div
                    className={`${
                      subDrawerTab === 'PITCH' ? 'block' : 'hidden'
                    } p-3 sm:p-4 md:block`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <span>
                        {lang === 'id' ? 'Di Lapangan (Cedera & Kondisi)' : 'On Pitch (Injury & Condition)'}
                      </span>
                      {selectedOutId && (
                        <span className="normal-case font-medium text-sky-400">
                          {lang === 'id' ? 'Atau tukar posisi' : 'Or swap positions'}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {drawerOnPitch.map((sp) => {
                        const selected = selectedOutId === sp.id;
                        const canSwapWithSelected = Boolean(selectedOutId) && selectedOutId !== sp.id;
                        const cond = Math.round(sp.stamina);
                        const famPct = Math.round((sp.positionalFamiliarityScale ?? 1) * 100);
                        const isInjured = sp.injurySeverity !== 'NONE';
                        return (
                          <div
                            key={sp.id}
                            className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                              selected
                                ? 'border-emerald-500 bg-emerald-500/15 text-white'
                                : isInjured
                                ? 'border-rose-500/45 bg-rose-950/25 text-white hover:border-rose-400'
                                : 'border-slate-800 bg-[#0A1222] text-slate-200 hover:border-slate-700'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectPitchForSub(sp.id)}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            >
                              <span
                                className={`w-9 shrink-0 rounded py-0.5 text-center font-mono text-[11px] font-bold ${
                                  isInjured
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : selected
                                    ? 'bg-emerald-500/25 text-emerald-300'
                                    : 'bg-slate-800/90 text-slate-300'
                                }`}
                              >
                                {sp.position}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-[13px] font-semibold text-white">
                                    {sp.name}
                                  </span>
                                  {isInjured && (
                                    <span className="shrink-0 rounded bg-rose-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                                      INJ
                                    </span>
                                  )}
                                  {sp.positionalFamiliarityTier === 'UNFAMILIAR' && (
                                    <span
                                      title={
                                        lang === 'id'
                                          ? 'Di luar posisi alami (78% Keputusan & Posisi)'
                                          : 'Out of position (78% Decisions & Positioning)'
                                      }
                                      className="shrink-0 rounded bg-rose-500/20 px-1 py-0.5 font-mono text-[10px] font-semibold text-rose-300"
                                    >
                                      {famPct}%
                                    </span>
                                  )}
                                  {sp.positionalFamiliarityTier === 'ACCOMPLISHED' && (
                                    <span
                                      title={
                                        lang === 'id'
                                          ? 'Posisi sekunder (92% Keputusan & Posisi)'
                                          : 'Accomplished position (92% Decisions & Positioning)'
                                      }
                                      className="shrink-0 rounded bg-amber-500/20 px-1 py-0.5 font-mono text-[10px] font-semibold text-amber-300"
                                    >
                                      {famPct}%
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                                  <span className="font-mono tabular-nums">
                                    {lang === 'id' ? 'Nilai' : 'Rat'} {sp.rating.toFixed(1)}
                                  </span>
                                  {career.players[sp.id] && (
                                    <span className="font-mono tabular-nums text-slate-500">
                                      OVR {career.players[sp.id].ca}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                            <div className="flex shrink-0 items-center gap-2">
                              {canSwapWithSelected && (
                                <button
                                  type="button"
                                  onClick={() => handleSwapOnPitch(selectedOutId!, sp.id)}
                                  title={
                                    lang === 'id'
                                      ? 'Tukar posisi langsung'
                                      : 'Swap positions immediately'
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/50 bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25 whitespace-nowrap"
                                >
                                  <ArrowRightLeft className="h-3 w-3" />
                                  {lang === 'id' ? 'Tukar' : 'Swap'}
                                </button>
                              )}
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                  cond < 60
                                    ? 'text-rose-400'
                                    : cond < 75
                                    ? 'text-amber-300'
                                    : 'text-emerald-400'
                                }`}
                              >
                                {cond}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* BENCH LIST (AUTO-SORTED BY POSITIONAL FIT) */}
                  <div
                    className={`${
                      subDrawerTab === 'BENCH' ? 'block' : 'hidden'
                    } p-3 sm:p-4 md:block`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <span>{lang === 'id' ? 'Bangku Cadangan' : 'Substitutes Bench'}</span>
                      {selectedOutPlayer && (
                        <span className="normal-case font-medium text-emerald-400">
                          {lang === 'id'
                            ? `Cocok untuk ${selectedOutPlayer.position} di atas`
                            : `Best ${selectedOutPlayer.position} fits first`}
                        </span>
                      )}
                    </div>

                    {quotaExhausted ? (
                      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4 text-xs leading-relaxed text-slate-400">
                        {lang === 'id'
                          ? `Kuota ${userMaxSubs} pergantian reguler habis.${
                              canUseConcussionSub
                                ? ' Pilih pemain cedera berat untuk mengaktifkan 1 Pergantian Gegar Otak Darurat.'
                                : ''
                            }`
                          : `All ${userMaxSubs} regular substitutions have been used.${
                              canUseConcussionSub
                                ? ' Select a severely injured player to activate your emergency Concussion Sub.'
                                : ''
                            }`}
                      </div>
                    ) : windowsExhausted ? (
                      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4 text-xs leading-relaxed text-slate-400">
                        {lang === 'id'
                          ? `Batas ${userMaxSubWindows} jendela jeda pergantian telah digunakan. Pergantian reguler hanya tersedia saat turun minum.`
                          : `All ${userMaxSubWindows} stoppage substitution windows have been used.`}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {!selectedOutPlayer && (
                          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2 text-[11px] text-slate-400">
                            <span>
                              {lang === 'id'
                                ? 'Pilih pemain di lapangan dulu untuk mengaktifkan tombol Masuk.'
                                : 'Tap an on-pitch player first to activate 1-tap substitution.'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSubDrawerTab('PITCH')}
                              className="shrink-0 rounded-md bg-slate-800 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-slate-700 md:hidden whitespace-nowrap"
                            >
                              {lang === 'id' ? 'Pilih Pemain' : 'Pick Player'}
                            </button>
                          </div>
                        )}

                        {sortedBenchEntries.map(({ player: p, isNaturalFit, isFit }) => {
                          const canSub =
                            Boolean(selectedOutId) &&
                            (regularAllowed || selectedOutConcussionEligible);
                          const fitPct = Math.round(p.fitness);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              disabled={!canSub}
                              onClick={() =>
                                handleConfirmSub(
                                  p.id,
                                  selectedOutConcussionEligible && !regularAllowed,
                                )
                              }
                              className={`flex min-h-[52px] w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                                canSub
                                  ? isNaturalFit
                                    ? 'border-emerald-500/50 bg-emerald-950/25 text-white hover:border-emerald-400 hover:bg-emerald-500/15'
                                    : isFit
                                    ? 'border-emerald-500/30 bg-[#0A1222] text-white hover:border-emerald-400 hover:bg-emerald-500/10'
                                    : 'border-slate-700/80 bg-[#0A1222] text-slate-100 hover:border-emerald-500/50 hover:bg-emerald-500/10'
                                  : 'cursor-not-allowed border-slate-800/80 bg-[#0A1222]/70 text-slate-400'
                              }`}
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <span
                                  className={`w-9 shrink-0 rounded py-0.5 text-center font-mono text-[11px] font-bold ${
                                    isFit
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-slate-800/90 text-slate-400'
                                  }`}
                                >
                                  {p.position}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-[13px] font-semibold text-white">
                                      {p.name}
                                    </span>
                                    {(p.isAcademy || p.isEmergencyCallUp) && (
                                      <span className="shrink-0 rounded border border-cyan-400/45 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold leading-none text-cyan-300">
                                        {lang === 'id' ? 'Akademi' : 'U-19'}
                                      </span>
                                    )}
                                    {isFit && (
                                      <span
                                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                                          isNaturalFit
                                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300/90'
                                        }`}
                                      >
                                        {lang === 'id' ? 'Cocok' : 'Fit'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] tabular-nums">
                                    <span
                                      className={
                                        fitPct >= 80
                                          ? 'text-emerald-400'
                                          : fitPct >= 65
                                          ? 'text-amber-300'
                                          : 'text-rose-400'
                                      }
                                    >
                                      {fitPct}%
                                    </span>
                                    <span className="text-slate-600">·</span>
                                    <span className="font-semibold text-slate-300">
                                      OVR {p.ca}
                                    </span>
                                    {p.secondaryPositions && p.secondaryPositions.length > 0 && (
                                      <>
                                        <span className="text-slate-600">·</span>
                                        <span className="truncate text-slate-500">
                                          {p.secondaryPositions.slice(0, 2).join('/')}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="shrink-0">
                                {canSub ? (
                                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                                    {lang === 'id' ? 'Masuk' : 'Sub In'}
                                    <ArrowRightLeft className="h-3 w-3" />
                                  </span>
                                ) : (
                                  <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                                    {p.ca}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* STICKY FOOTER */}
              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-800 bg-[#0A1222] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
                <span className="hidden text-xs text-slate-400 sm:inline">
                  {lang === 'id'
                    ? `Sisa ${remainingSubs} pergantian · Formasi ${userTacticsNow.formation}`
                    : `${remainingSubs} subs left · ${userTacticsNow.formation}`}
                </span>
                <button
                  type="button"
                  onClick={closeSubsDrawer}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-lg transition-colors hover:bg-emerald-500 sm:w-auto"
                >
                  <Check className="h-4 w-4" />
                  {lang === 'id' ? 'Selesai & Lanjut' : 'Done & Resume'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ASSISTANT MANAGER QUICK-SUB MODAL (FORCED SEVERE INJURY + 10-MAN FALLBACK) */}
      {forcedInjuryModal && snapshot && engine && (() => {
        const injuredPlayer = userOnPitch.find((p) => p.id === forcedInjuryModal.playerId);
        // If already substituted or withdrawn, auto-close cleanly
        if (!injuredPlayer) {
          return null;
        }
        const recResult = engine.getBestBenchSubForInjured(userSide, forcedInjuryModal.playerId);
        const recommendedSub = recResult?.player ?? null;
        const canMakeNormalSub =
          userSubsUsed < userMaxSubs &&
          (snapshot.phase === 'HALF_TIME' || userSubWindowsUsed < userMaxSubWindows);
        const canUseEmergencyConcussion = engine.canMakeConcussionSub(userSide, forcedInjuryModal.playerId);
        const canExecuteSub = Boolean(recommendedSub) && (canMakeNormalSub || canUseEmergencyConcussion);
        const useConcussion = !canMakeNormalSub && canUseEmergencyConcussion;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-500/55 bg-[#0E172A] shadow-2xl">
              {/* Red Medical Header */}
              <div className="flex items-center gap-3 border-b border-rose-500/30 bg-rose-950/55 px-5 py-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500 font-mono text-xl font-black text-white shadow-md">
                  +
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
                    {lang === 'id'
                      ? `CEDERA PAKSA · MENIT ${forcedInjuryModal.minute}'`
                      : `FORCED INJURY · MINUTE ${forcedInjuryModal.minute}'`}
                  </div>
                  <h3 className="truncate font-display text-base font-bold text-white">
                    {forcedInjuryModal.playerName} ({forcedInjuryModal.position})
                  </h3>
                </div>
                <span className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2 py-1 font-mono text-xs font-bold text-rose-200 tabular-nums">
                  ~{forcedInjuryModal.recoveryDays} {lang === 'id' ? 'hari' : 'days'}
                </span>
              </div>

              <div className="space-y-4 p-5">
                <div className="rounded-xl border border-slate-800 bg-[#070D1A] p-3.5 text-xs leading-relaxed text-slate-300">
                  <div className="font-semibold text-rose-300">
                    {lang === 'id' ? forcedInjuryModal.labelId : forcedInjuryModal.labelEn}
                  </div>
                  <p className="mt-1 text-slate-400">
                    {lang === 'id'
                      ? `${forcedInjuryModal.playerName} tidak dapat melanjutkan pertandingan dan cedera akan tercatat di Pusat Medis (~${forcedInjuryModal.recoveryDays} hari pemulihan).`
                      : `${forcedInjuryModal.playerName} cannot continue and will be logged in the Medical Center (~${forcedInjuryModal.recoveryDays} days recovery).`}
                  </p>
                </div>

                {canExecuteSub && recommendedSub ? (
                  <>
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3.5 text-xs leading-relaxed text-emerald-100">
                      <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        {useConcussion
                          ? lang === 'id'
                            ? 'Saran Asisten · Protokol Pergantian Darurat'
                            : 'Assistant Advice · Emergency Concussion Sub'
                          : lang === 'id'
                          ? `Saran Asisten Pelatih (Ganti ${userSubsUsed}/${userMaxSubs} · Jendela ${userSubWindowsUsed}/${userMaxSubWindows})`
                          : `Assistant Manager Advice (Subs ${userSubsUsed}/${userMaxSubs} · Windows ${userSubWindowsUsed}/${userMaxSubWindows})`}
                      </div>
                      <p>
                        {lang === 'id' ? (
                          <>
                            Saran Asisten Pelatih: Masukkan{' '}
                            <strong className="text-white">{recommendedSub.name}</strong> (
                            {recommendedSub.position} • {Math.round(recommendedSub.fitness)}% Kondisi • OVR{' '}
                            {recommendedSub.ca}) menggantikan{' '}
                            <strong className="text-white">{forcedInjuryModal.playerName}</strong>.
                          </>
                        ) : (
                          <>
                            Assistant Manager Suggestion: Bring on{' '}
                            <strong className="text-white">{recommendedSub.name}</strong> (
                            {recommendedSub.position} • {Math.round(recommendedSub.fitness)}% Cond • OVR{' '}
                            {recommendedSub.ca}) to replace{' '}
                            <strong className="text-white">{forcedInjuryModal.playerName}</strong>.
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => {
                          const ok = engine.makeSubstitution(
                            userSide,
                            forcedInjuryModal.playerId,
                            recommendedSub.id,
                            useConcussion,
                          );
                          if (ok) {
                            setForcedInjuryModal(null);
                            setSelectedOutId(null);
                            pausedRef.current = false;
                            setPaused(false);
                            syncSnapshotNow();
                          }
                        }}
                        className="flex-1 rounded-xl bg-[#10B981] px-4 py-2.5 font-display text-xs font-bold text-[#04120D] shadow-lg transition-colors hover:bg-[#34D399]"
                      >
                        {lang === 'id'
                          ? `Ganti Otomatis (${recommendedSub.name})`
                          : `Auto-Sub (${recommendedSub.name})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const injuredId = forcedInjuryModal.playerId;
                          setForcedInjuryModal(null);
                          openSubsDrawer(injuredId);
                        }}
                        className="rounded-xl border border-slate-700 bg-[#152238] px-4 py-2.5 font-display text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
                      >
                        {lang === 'id' ? 'Atur Taktik Manual' : 'Manual Tactics'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3.5 text-xs leading-relaxed text-amber-100">
                      <div className="font-semibold text-amber-300">
                        {lang === 'id'
                          ? `Kuota Pergantian Habis (${userSubsUsed}/${userMaxSubs})`
                          : `No Substitutions Remaining (${userSubsUsed}/${userMaxSubs})`}
                      </div>
                      <p className="mt-1 text-amber-100/85">
                        {lang === 'id'
                          ? `${forcedInjuryModal.playerName} harus ditarik keluar karena cedera. Tim Anda akan melanjutkan sisa pertandingan dengan 10 pemain.`
                          : `${forcedInjuryModal.playerName} must be withdrawn due to injury. Your side will play out the remainder of the match with 10 men.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        engine.withdrawInjuredPlayer(userSide, forcedInjuryModal.playerId);
                        setForcedInjuryModal(null);
                        setSelectedOutId(null);
                        pausedRef.current = false;
                        setPaused(false);
                        syncSnapshotNow();
                      }}
                      className="w-full rounded-xl bg-rose-600 px-4 py-2.5 font-display text-xs font-bold text-white shadow-lg transition-colors hover:bg-rose-500"
                    >
                      {lang === 'id'
                        ? 'Tarik Keluar & Lanjut (10 Pemain)'
                        : 'Withdraw Injured & Continue (10 Men)'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* HALF-TIME TEAM TALK MODAL */}
      {halfTimeTalkOpen && snapshot && (
        <TeamTalkModal
          context="HALF_TIME"
          scoreDiff={
            userSide === 'home'
              ? snapshot.homeGoals - snapshot.awayGoals
              : snapshot.awayGoals - snapshot.homeGoals
          }
          players={halfTimeSquadPlayers}
          clubName={career.clubs[career.userClubId].name}
          lang={lang}
          onClose={() => setHalfTimeTalkOpen(false)}
          onApplyTalk={(payload) => {
            engineRef.current?.applyTeamTalk(
              userSide,
              payload.moraleDelta,
              payload.focusDelta,
              payload.summaryId,
              payload.summaryEn,
            );
            setHalfTimeTalkDone(true);
            setHalfTimeTalkOpen(false);
            syncSnapshotNow();
          }}
        />
      )}
      {/* MANAGER CONFIRMATION MODAL FOR COACHING STAFF RECOMMENDATION */}
      {pendingCoachConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[2px]"
          onClick={() => setPendingCoachConfirm(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-700 bg-[#0E172A] p-4 shadow-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  {lang === 'id' ? 'Konfirmasi Keputusan Manajer' : 'Confirm Manager Decision'}
                </div>
                <h3 className="mt-0.5 font-display text-sm font-bold text-white sm:text-base">
                  {lang === 'id' ? pendingCoachConfirm.action.labelId : pendingCoachConfirm.action.labelEn}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {pendingCoachConfirm.staffName} ·{' '}
                  {lang === 'id' ? pendingCoachConfirm.roleLabelId : pendingCoachConfirm.roleLabelEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingCoachConfirm(null)}
                aria-label="Close"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-[#070D1A] p-3 text-xs leading-relaxed">
              <p className="text-emerald-300">
                <span className="font-bold">{lang === 'id' ? 'Potensi Manfaat: ' : 'Benefit: '}</span>
                {lang === 'id' ? pendingCoachConfirm.benefitId : pendingCoachConfirm.benefitEn}
              </p>
              <p className="text-rose-300">
                <span className="font-bold">{lang === 'id' ? 'Potensi Risiko: ' : 'Risk: '}</span>
                {lang === 'id' ? pendingCoachConfirm.riskId : pendingCoachConfirm.riskEn}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingCoachConfirm(null)}
                className="h-9 rounded-lg border border-slate-700 bg-[#152238] px-3.5 text-xs font-semibold text-slate-300 hover:text-white"
              >
                {lang === 'id' ? 'Batalkan' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmApplyCoachOpinion(pendingCoachConfirm)}
                className="h-9 rounded-lg bg-emerald-600 px-4 font-display text-xs font-bold text-white hover:bg-emerald-500"
              >
                {lang === 'id' ? 'Terapkan Keputusan' : 'Apply Decision'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface MatchdayErrorBoundaryProps {
  career: CareerState;
  lang: Language;
  onMatchFinished: (record: MatchRecord, goToAnalytics: boolean) => void;
  children: React.ReactNode;
}

interface MatchdayErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack?: string;
  retryKey: number;
}

class MatchdayErrorBoundary extends React.Component<
  MatchdayErrorBoundaryProps,
  MatchdayErrorBoundaryState
> {
  constructor(props: MatchdayErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: undefined,
      retryKey: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<MatchdayErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected match engine runtime error.',
      errorStack: error?.stack,
    };
  }

  componentDidCatch(_error: Error, _info: React.ErrorInfo): void {
    // Error details captured into state for user-visible diagnostic card & safe recovery
  }

  private handleRecoverAndQuickSim = () => {
    const { career, onMatchFinished } = this.props;
    const fixture = getUserNextFixture(career);
    if (!fixture) {
      this.setState((prev) => ({
        hasError: false,
        errorMessage: '',
        errorStack: undefined,
        retryKey: prev.retryKey + 1,
      }));
      return;
    }
    const homeClub = career.clubs[fixture.homeClubId];
    const awayClub = career.clubs[fixture.awayClubId];
    if (!homeClub || !awayClub) {
      this.setState((prev) => ({
        hasError: false,
        errorMessage: '',
        errorStack: undefined,
        retryKey: prev.retryKey + 1,
      }));
      return;
    }

    const validHome = ensureValidMatchdayLineup(homeClub, career.players, {
      seedHint: `${fixture.id}_rec_h`,
    });
    const validAway = ensureValidMatchdayLineup(awayClub, validHome.playersMap, {
      seedHint: `${fixture.id}_rec_a`,
    });
    const record = buildEmergencyQuickSimMatchRecord(
      fixture,
      validHome.club,
      validAway.club,
      validAway.playersMap,
    );
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      errorStack: undefined,
      retryKey: prev.retryKey + 1,
    }));
    onMatchFinished(record, false);
  };

  private handleRetryPitch = () => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      errorStack: undefined,
      retryKey: prev.retryKey + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      const { lang } = this.props;
      return (
        <div className="mx-auto my-6 max-w-xl rounded-2xl border border-rose-500/40 bg-[#0B1221] p-5 text-slate-100 shadow-2xl sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-extrabold text-white sm:text-lg">
                {lang === 'id'
                  ? 'Gangguan Mesin Pertandingan Terdeteksi'
                  : 'Match Engine Runtime Interruption Detected'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {lang === 'id'
                  ? 'Data karier Anda tetap aman. Anda dapat memulihkan pertandingan dan mensimulasikan hasil secara cepat atau mencoba memuat ulang lapangan 2D.'
                  : 'Your career save is completely safe. You can recover and quick-simulate the match result immediately or retry loading the 2D pitch.'}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-800 bg-[#060B14] p-3 font-mono text-[11px] text-rose-300 break-words">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {lang === 'id' ? 'Diagnostik Error' : 'Error Diagnostic'}
            </div>
            {this.state.errorMessage}
          </div>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={this.handleRecoverAndQuickSim}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 font-display text-xs font-extrabold uppercase tracking-wider text-slate-950 transition-colors hover:bg-emerald-400"
            >
              <FastForward className="h-4 w-4" />
              <span>
                {lang === 'id'
                  ? 'Pulihkan & Simulasikan Cepat'
                  : 'Recover & Quick Simulate'}
              </span>
            </button>
            <button
              type="button"
              onClick={this.handleRetryPitch}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{lang === 'id' ? 'Coba Muat Ulang' : 'Retry 2D Pitch'}</span>
            </button>
          </div>
        </div>
      );
    }

    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

export const MatchdayView: React.FC<MatchdayViewProps> = (props) => (
  <MatchdayErrorBoundary
    career={props.career}
    lang={props.lang}
    onMatchFinished={props.onMatchFinished}
  >
    <MatchdayViewInner {...props} />
  </MatchdayErrorBoundary>
);

