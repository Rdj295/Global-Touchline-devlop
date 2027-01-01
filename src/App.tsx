import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import {
  ActiveNavTab,
  AgentInquiryReport,
  AutoSubConfig,
  AwardCompetitionId,
  BoardRequestArgument,
  BoardRequestCategory,
  CareerState,
  ClubSetPieceTakers,
  ClubUnitTrainingPlan,
  CustomTacticalProfile,
  DisplayCurrency,
  InteractionTone,
  Language,
  ManagerProfile,
  MatchRecord,
  NationId,
  NewsArticle,
  OppositionInstruction,
  OppositionInstructionsMap,
  Player,
  PlayerPromiseType,
  PlayerRole,
  PreSeasonFocus,
  PrimaryTrainingFocus,
  RecruitmentFocus,
  ScoutingPackageTier,
  ScoutRegionKey,
  ShortlistPriority,
  SquadRole,
  StaffAdviceCardPayload,
  StaffDelegationConfig,
  StaffMember,
  TacticalTrainingPlan,
  TacticsConfig,
  TeamMeetingRecord,
  TeamTrainingSchedule,
  TrainingCampTier,
  TrainingFocus,
  TrainingPeriodizationTemplateId,
  TrainingSessionKind,
  UnitTrainingDrillId,
  WeeklyTrainingDayPlan,
  YouthCompetitionId,
  YouthMatch,
} from './types/game';
import { getActiveCurrency, setActiveCurrency } from './i18n/translations';
import { buildAutoTactics, calculateMarketValue, createNewCareer, hydrateCareerToV3 } from './engine/worldGenerator';
import {
  autoAssignClubShirtNumbers,
  ContractRenewalProposal,
  ContractRenewalResult,
  evaluateContractRenewalOffer,
  offerPlayerToClubs,
  OfferToClubsResult,
  updateClubShirtNumber,
} from './engine/playerProfileEngine';
import { extendActiveLoanAgreement } from './engine/recruitmentOverhaulEngine';
import { resolveClubId2027 } from './data/globalLeagues';
import { sanitizeLegacyCareerPlayerNames } from './data/globalNameBanks';
import { getStaffRoleMeta, normalizeCareerState } from './engine/staffEngine';
import { ensureAwardsState } from './engine/awardsEngine';
import { getPhilosophyById } from './data/philosophies';
import {
  addDaysISO,
  advanceDeadlineDayHour,
  getPlayerScoutView,
} from './engine/fmEngine';
import {
  applyTeamLeaderDeparturePenalty,
  computeClubDynamics30,
  createPlayerPromise30,
} from './engine/clubSystemsEngine';
import {
  applyYouthMatchResultToCareer,
  releaseYouthIntakeTrialist,
  signYouthIntakeTrialist,
  simulateYouthIntakeTrialMatch,
} from './engine/youthCompetitionsEngine';
import {
  applyGlobalYouthMatchResult,
  assignAcademyMentor,
  ensureValidMatchdayLineup,
  recallAcademyDevLoan,
  removeAcademyMentor,
  sendAcademyPlayerToDiv2Loan,
  setAcademyRoleTarget,
  toggleFastTrackSenior,
} from './engine/livingAcademyEngine';
import {
  activateLoanBuyOption,
  applyStarSigningNumberDecision,
  assignUniqueShirtNumber,
  canExecutePlayerDeal,
  createLoanAgreementRecord,
  deduplicateActiveLoans,
  enforceSeniorSquadCapForClub,
  evaluateBreakoutAgentContractDemands,
  getIconicPositionalNumber,
  isPlayerForeignForClub,
  purgeCompetingOffersForPlayer,
  recallLoanedOutPlayer,
  sendOwnPlayerOutOnLoan,
  settleActiveSellOnClauses,
  terminateIncomingLoan,
  TidySeniorSquadResult,
  upsertActiveLoan,
} from './engine/transferEngine';
import {
  advanceCalendarDay,
  applyMatchAndAdvanceWeek,
  autoRegisterSquad,
  CareerSlotMeta,
  deleteCareerFromIndexedDB,
  getMatchdayForeignLimit,
  getUrgentManagerItems,
  getUserNextFixture,
  isSeasonComplete,
  listSavedCareers,
  listSavedCareersAsync,
  loadCareerFromIndexedDB,
  prepareEndOfSeasonGala,
  saveCareerToIndexedDB,
  startNextSeason,
  togglePlayerRegistration,
} from './engine/seasonEngine';
import { fastCloneCareer, patchPlayer } from './engine/perfUtils';
import {
  applyMedicalTreatment,
  evaluateAndApplyBoardRequest,
  evaluateRecruitmentFocus,
  getScoutingPackageMeta,
  safeNonNegMoney,
  safeSignedMoney,
  sanitizeClubFinances,
  SCOUT_REGIONS_META,
} from './engine/clubSystemsEngine';
import {
  buildPeriodizationWeek,
  ConcernResolutionAction,
  DEFAULT_STAFF_DELEGATION,
  DEFAULT_UNIT_TRAINING_PLAN,
  evaluateInteractiveTeamMeeting,
  resolvePlayerConcern,
  StaffBriefingAction,
} from './engine/clubSystemsEngine';
import {
  acceptProactiveJobOffer,
  applyForJobVacancy,
  declineProactiveJobOffer,
  negotiateProactiveJobOfferBudget,
  signBosmanPreContract,
  switchUserToClub,
  triggerReleaseClauseTransfer,
} from './engine/careerManagerEngine';
import {
  acceptPreSeasonInvitation,
  autoArrangeAssistantFriendlies,
  bookTrainingCamp,
  cancelFriendlyMatch,
  declinePreSeasonInvitations,
  invitePreSeasonTrialist,
  releasePreSeasonTrialist,
  scheduleFriendlyMatch,
  setPreSeasonFocus,
  toggleAcademyPreSeasonCallUp,
} from './engine/preSeasonEngine';
import {
  applyTacticSlotToLineup,
  ensureTacticSlots,
  syncActiveTacticsToSlots,
} from './engine/tacticsEngine';
import {
  buildPhilosophyTacticalBlueprint,
  computeFamiliarityAfterTacticalChange,
  ensureFamiliarityBreakdown,
  ensureTacticalHistory,
} from './engine/tacticsEngine';
import { signSponsorOffer } from './engine/clubSystemsEngine';
import { appendCappedNews, pushMediaStoryToInbox } from './engine/pressNewsEngine';
import {
  ensureSocialMediaState,
  generatePressSocialPosts,
  generateTeamTalkSocialPosts,
  generateTransferSocialPosts,
} from './engine/socialMediaEngine';
import { getActiveCloudSlot, saveCareerToCloud, subscribeAuth } from './services/cloudSave';
import { StartScreenView } from './components/StartScreenView';
import { CinematicSplashIntro } from './components/CinematicSplashIntro';
import { AppShell, SaveStatus } from './components/AppShell';
import { DashboardHub } from './components/DashboardHub';
import type { PressCompletionPayload } from './components/PressConferenceModal';
import {
  ActionableInboxPane,
  AnalyticsView,
  BoardView,
  CalendarProcessingModal,
  CalendarView,
  CloudSaveModal,
  ClubProfileModal,
  CompetitionsView,
  DatabaseManagerModal,
  DevelopmentView,
  FinancesView,
  GlobalSearchModal,
  LazyViewFallback,
  MatchdayView,
  MedicalCenterView,
  NewCareerView,
  PlayerModal,
  PressConferenceModal,
  RecruitmentHubView,
  ScoutCompareModal,
  SquadView,
  StaffView,
  TacticsView,
  TransferNegotiationModal,
  YouthMatchLiveModal,
} from './components/app/lazyViews';
import type { DatabaseManagerTab } from './components/DatabaseManagerModal';
import { getActiveNewCareerPackId, loadDatabasePack } from './services/databasePackStore';
import {
  applyDatabasePackToCareer,
  reconcileExistingCareerWith2027Pack,
} from './engine/realDatabaseEngine';
import {
  BUILT_IN_REAL_PACK_ID,
  BUILT_IN_REAL_PACK_VERSION,
  loadBuiltInRealPlayersPack,
} from './data/builtInRealPackMeta';
import type { NewCareerDatabaseMode } from './types/database';
import { ScoutCompareDock } from './components/ScoutCompareModal';
import { SeasonGalaModal } from './components/competitions/SeasonGalaModal';

export default function App() {
  const [lang, setLang] = useState<Language>('id');
  const [currency, setCurrency] = useState<DisplayCurrency>(() => getActiveCurrency());
  const [career, setCareer] = useState<CareerState | null>(null);
  const [preGameScreen, setPreGameScreen] = useState<'TITLE' | 'NEW_CAREER'>('TITLE');
  const [showSplashIntro, setShowSplashIntro] = useState(true);
  const [isLoadingCareer, setIsLoadingCareer] = useState(false);
  const [loadingCareerId, setLoadingCareerId] = useState<string | null>(null);
  const [loadingCareerClubName, setLoadingCareerClubName] = useState<string | null>(null);
  const [savedCareers, setSavedCareers] = useState<CareerSlotMeta[]>(() => listSavedCareers());
  const [activeTab, setActiveTab] = useState<ActiveNavTab>('hub');
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [inspectedPlayerInitialTab, setInspectedPlayerInitialTab] = useState<
    'OVERVIEW' | 'STATS' | 'TACTICS' | 'CONTRACT' | 'MEDICAL_TALK'
  >('OVERVIEW');
  const [inspectedClubId, setInspectedClubId] = useState<string | null>(null);
  const [calendarProcessState, setCalendarProcessState] = useState<{
    open: boolean;
    targetDateISO: string | null;
  }>({ open: false, targetDateISO: null });
  const [galaModalState, setGalaModalState] = useState<{
    season: number;
    competitionId?: AwardCompetitionId;
    showAdvanceSeasonButton: boolean;
  } | null>(null);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [negotiatingPlayerId, setNegotiatingPlayerId] = useState<string | null>(null);
  const [negotiatingDealType, setNegotiatingDealType] = useState<'PERMANENT' | 'LOAN'>('PERMANENT');
  const [pressModalOpen, setPressModalOpen] = useState(false);
  const [analyticsMatchId, setAnalyticsMatchId] = useState<string | null>(null);
  const [focusInboxSignal, setFocusInboxSignal] = useState<number>(0);
  const handleClearFocusTarget = useCallback(() => setFocusTarget(null), []);
  const handleInspectPlayer = useCallback(
    (
      player: Player,
      initialTab: 'OVERVIEW' | 'STATS' | 'TACTICS' | 'CONTRACT' | 'MEDICAL_TALK' = 'OVERVIEW',
    ) => {
      setInspectedPlayerInitialTab(initialTab);
      setInspectedPlayerId(player.id);
    },
    [],
  );
  const [justSaved, setJustSaved] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [dbModalInitialTab, setDbModalInitialTab] = useState<DatabaseManagerTab | undefined>(undefined);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [compareSlots, setCompareSlots] = useState<[string | null, string | null]>([null, null]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [activeYouthLiveMatch, setActiveYouthLiveMatch] = useState<{
    compId: YouthCompetitionId;
    match: YouthMatch;
    isGlobalYouth?: boolean;
  } | null>(null);
  const [isMatchFullTime, setIsMatchFullTime] = useState(false);
  const matchFullTimeActionRef = useRef<(() => void) | null>(null);
  const handleMatchFullTimeActionChange = useCallback((action: (() => void) | null) => {
    matchFullTimeActionRef.current = action;
    setIsMatchFullTime(Boolean(action));
  }, []);

  const careerRef = useRef<CareerState | null>(null);
  const firebaseUserRef = useRef<User | null>(null);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const localSaveTimerRef = useRef<number | null>(null);
  const pendingLocalSnapshotRef = useRef<CareerState | null>(null);

  useEffect(() => {
    careerRef.current = career;
  }, [career]);

  useEffect(() => {
    firebaseUserRef.current = firebaseUser;
  }, [firebaseUser]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const unsub = subscribeAuth((user) => setFirebaseUser(user));
    // Hydrate saved careers from IndexedDB & auto-migrate any legacy localStorage blobs
    void listSavedCareersAsync().then((slots) => setSavedCareers(slots));
    return () => unsub();
  }, []);

  // Flush active career to IndexedDB whenever tab becomes hidden
  useEffect(() => {
    const flushOnHide = () => {
      if (document.visibilityState === 'hidden') {
        const snap = pendingLocalSnapshotRef.current ?? careerRef.current;
        if (localSaveTimerRef.current) {
          window.clearTimeout(localSaveTimerRef.current);
          localSaveTimerRef.current = null;
        }
        pendingLocalSnapshotRef.current = null;
        if (snap) {
          void saveCareerToIndexedDB(snap);
        }
      }
    };
    document.addEventListener('visibilitychange', flushOnHide);
    return () => document.removeEventListener('visibilitychange', flushOnHide);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!career) return;
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [career]);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    setTimeout(() => {
      setStatusToast((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  const compareIds = useMemo(
    () => compareSlots.filter((id): id is string => Boolean(id)),
    [compareSlots],
  );

  const handleClearCompare = useCallback(() => {
    setCompareSlots([null, null]);
    setCompareModalOpen(false);
  }, []);

  const handleToggleComparePlayer = useCallback(
    (playerId: string) => {
      setCompareSlots((prev) => {
        const [a, b] = prev;
        if (a === playerId) return [b, null];
        if (b === playerId) return [a, null];
        if (!a) {
          const pName = careerRef.current?.players[playerId]?.name;
          if (pName) {
            showToast(
              lang === 'id'
                ? `${pName} masuk slot perbandingan (1/2) — pilih pemain ke-2.`
                : `${pName} staged for comparison (1/2) — pick a 2nd player.`,
            );
          }
          return [playerId, null];
        }
        if (!b) {
          setCompareModalOpen(true);
          return [a, playerId];
        }
        setCompareModalOpen(true);
        return [a, playerId];
      });
    },
    [lang, showToast],
  );

  const handleOpenCompareForPlayer = useCallback((playerId: string) => {
    setCompareSlots((prev) => {
      const [a, b] = prev;
      if (a === playerId) return [a, b];
      if (b === playerId) return [b, a];
      return [playerId, a && a !== playerId ? a : null];
    });
    setCompareModalOpen(true);
  }, []);

  const handleSetCompareSlot = useCallback((slotIndex: 0 | 1, playerId: string | null) => {
    setCompareSlots((prev) => {
      const next: [string | null, string | null] = [...prev] as [string | null, string | null];
      if (playerId && next[slotIndex === 0 ? 1 : 0] === playerId) {
        next[slotIndex === 0 ? 1 : 0] = null;
      }
      next[slotIndex] = playerId;
      return next;
    });
  }, []);

  const handleSwapCompareSlots = useCallback(() => {
    setCompareSlots(([a, b]) => [b, a]);
  }, []);

  const flushLocalAndCloudSave = useCallback(
    async (
      snapshot: CareerState,
      options?: { immediateCloud?: boolean; manualFeedback?: boolean },
    ): Promise<boolean> => {
      setSaveStatus('saving');
      const res = await saveCareerToIndexedDB(snapshot);
      if (res.slots) {
        setSavedCareers(res.slots);
      }

      if (!res.ok) {
        setSaveStatus('error');
        showToast(
          lang === 'id'
            ? `Gagal menyimpan karier secara lokal (${res.error ?? 'penyimpanan penuh'}). Gunakan Export JSON atau Cloud Save.`
            : `Local save failed (${res.error ?? 'storage full'}). Use Export JSON or Cloud Save.`,
        );
        return false;
      }

      setSaveStatus('saved_local');

      const activeUser = firebaseUserRef.current;
      if (activeUser) {
        const runCloudSync = async () => {
          setSaveStatus('syncing_cloud');
          try {
            await saveCareerToCloud(activeUser, getActiveCloudSlot(), snapshot, {
              skipIfUnchanged: !options?.manualFeedback,
            });
            setSaveStatus('synced_cloud');
            if (options?.manualFeedback) {
              showToast(
                lang === 'id'
                  ? `Karier tersimpan permanen di perangkat (IndexedDB) & Cloud (${getActiveCloudSlot().toUpperCase()})!`
                  : `Career permanently saved locally (IndexedDB) & synced to Cloud (${getActiveCloudSlot().toUpperCase()})!`,
              );
            }
          } catch (err) {
            console.warn('Cloud auto-sync warning:', err);
            setSaveStatus('saved_local');
            if (options?.manualFeedback) {
              showToast(
                lang === 'id'
                  ? 'Tersimpan permanen di perangkat (IndexedDB). Sinkronisasi Cloud tertunda — cek koneksi.'
                  : 'Saved permanently locally (IndexedDB). Cloud sync deferred — check connection.',
              );
            }
          }
        };

        if (cloudSyncTimerRef.current) {
          window.clearTimeout(cloudSyncTimerRef.current);
          cloudSyncTimerRef.current = null;
        }

        if (options?.immediateCloud) {
          await runCloudSync();
        } else {
          cloudSyncTimerRef.current = window.setTimeout(() => {
            void runCloudSync();
          }, 2200);
        }
      } else if (options?.manualFeedback) {
        showToast(
          lang === 'id'
            ? `Karier tersimpan permanen di perangkat (${Math.max(1, res.sizeKb)} KB terverifikasi).`
            : `Career permanently saved locally (${Math.max(1, res.sizeKb)} KB verified).`,
        );
      }

      return true;
    },
    [lang, showToast],
  );

  const persistCareer = useCallback(
    async (
      snapshot: CareerState,
      options?: { immediateCloud?: boolean; manualFeedback?: boolean },
    ): Promise<boolean> => {
      if (options?.immediateCloud || options?.manualFeedback) {
        if (localSaveTimerRef.current) {
          window.clearTimeout(localSaveTimerRef.current);
          localSaveTimerRef.current = null;
        }
        pendingLocalSnapshotRef.current = null;
        return flushLocalAndCloudSave(snapshot, options);
      }

      // Debounce routine auto-saves so rapid clicks / day advances never freeze IndexedDB
      pendingLocalSnapshotRef.current = snapshot;
      if (localSaveTimerRef.current) {
        window.clearTimeout(localSaveTimerRef.current);
      }
      localSaveTimerRef.current = window.setTimeout(() => {
        localSaveTimerRef.current = null;
        const latest = pendingLocalSnapshotRef.current;
        pendingLocalSnapshotRef.current = null;
        if (latest) {
          void flushLocalAndCloudSave(latest);
        }
      }, 1100);
      return true;
    },
    [flushLocalAndCloudSave],
  );

  const updateCareer = (updater: (prev: CareerState) => CareerState, persist = true) => {
    setCareer((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      if (persist) {
        void persistCareer(next);
      }
      return next;
    });
  };

  const handleChangeCurrency = useCallback(
    (nextCur: DisplayCurrency) => {
      setActiveCurrency(nextCur);
      setCurrency(nextCur);
      if (careerRef.current) {
        const updated = { ...careerRef.current, currency: nextCur };
        setCareer(updated);
        void persistCareer(updated);
      }
    },
    [persistCareer],
  );

  const handleStartNewCareer = (
    managerName: string,
    clubId: string,
    managerProfile?: ManagerProfile,
    activeNations?: NationId[],
    chosenCurrency?: DisplayCurrency,
    dbConfig?: { mode: NewCareerDatabaseMode; packId: string | null },
  ) => {
    const effectiveCurrency = chosenCurrency ?? currency;
    setActiveCurrency(effectiveCurrency);
    setCurrency(effectiveCurrency);
    const fresh = createNewCareer(clubId, managerName, Date.now(), managerProfile, {
      activeNations,
      currency: effectiveCurrency,
    });
    fresh.socialMedia = ensureSocialMediaState(fresh);
    fresh.awards = ensureAwardsState(fresh);
    setCareer(fresh);
    setActiveTab('hub');
    void persistCareer(fresh, { immediateCloud: true });

    // Strictly honor user's explicit mode choice (Generator skips all packs)
    if (dbConfig?.mode === 'GENERATOR') {
      setStatusToast(
        lang === 'id'
          ? 'Karier baru dibuat dengan Mode Generator Prosedural.'
          : 'New career created in Procedural Generator mode.',
      );
      setTimeout(() => setStatusToast(null), 3500);
      return;
    }

    // Apply selected real-player database pack (built-in 2026/27 or custom pack)
    void (async () => {
      const packId =
        dbConfig?.mode === 'REAL_PLAYERS'
          ? dbConfig.packId ?? BUILT_IN_REAL_PACK_ID
          : await getActiveNewCareerPackId();
      if (!packId) return;
      const pack =
        packId === BUILT_IN_REAL_PACK_ID
          ? await loadBuiltInRealPlayersPack()
          : await loadDatabasePack(packId);
      if (!pack) return;
      const { career: patched, summary } = await applyDatabasePackToCareer(
        fresh,
        pack,
        'AUTO_REPLACE_COVERED',
      );
      setCareer(patched);
      void persistCareer(patched, { immediateCloud: true });
      setStatusToast(
        lang === 'id'
          ? `Database "${pack.name}" diterapkan (${summary.clubsUpdated} klub, ${summary.playersUpdated + summary.playersAdded} pemain, ${summary.mediaApplied} media).`
          : `Database "${pack.name}" applied (${summary.clubsUpdated} clubs, ${summary.playersUpdated + summary.playersAdded} players, ${summary.mediaApplied} media).`,
      );
      setTimeout(() => setStatusToast(null), 4500);
    })();
  };

  const handleResetToDb2027 = () => {
    if (!career) return;
    const mappedClubId = career.isGlobalWorld
      ? career.userClubId
      : resolveClubId2027(career.userClubId);
    const effectiveCurrency = career.currency ?? currency;
    setActiveCurrency(effectiveCurrency);
    setCurrency(effectiveCurrency);
    const fresh = createNewCareer(
      mappedClubId,
      career.managerProfile?.name ?? career.managerName,
      Date.now(),
      career.managerProfile,
      {
        activeNations: career.activeNations,
        currency: effectiveCurrency,
      },
    );
    fresh.socialMedia = ensureSocialMediaState(fresh);
    fresh.awards = ensureAwardsState(fresh);
    setInspectedPlayerId(null);
    setInspectedClubId(null);
    setNegotiatingPlayerId(null);
    setPressModalOpen(false);
    setCompareSlots([null, null]);
    setCompareModalOpen(false);
    setCareer(fresh);
    setActiveTab('hub');
    void persistCareer(fresh, { immediateCloud: true });
  };

  /**
   * Fast O(n) load preparation: trusts already-persisted league standings, club rosters,
   * and player attributes for modern saves, running only lightweight user-club activeLoans
   * deduplication & startingXI validation instead of re-normalizing all 350+ world clubs.
   */
  const prepareLoadedCareerFast = (loaded: CareerState): { career: CareerState; shouldResave: boolean } => {
    const isModernPersistedSave = Boolean(
      loaded.v3Hydrated &&
        (loaded.schemaVersion ?? 0) >= 2 &&
        loaded.clubs &&
        loaded.clubs[loaded.userClubId] &&
        loaded.players &&
        loaded.standings &&
        loaded.staff,
    );

    if (!isModernPersistedSave) {
      return {
        career: hydrateCareerToV3(normalizeCareerState(loaded)),
        shouldResave: true,
      };
    }

    let next = loaded;
    let patched = false;

    // 1. O(loans) deduplication on activeLoans
    if (Array.isArray(next.activeLoans) && next.activeLoans.length > 1) {
      const dedupedLoans = deduplicateActiveLoans(next.activeLoans, next.players);
      if (dedupedLoans.length !== next.activeLoans.length) {
        next = { ...next, activeLoans: dedupedLoans };
        patched = true;
      }
    }

    // 2. O(18) validation on user club's startingXI & bench slots only
    const userClub = next.clubs[next.userClubId];
    if (userClub) {
      const slots = userClub.tactics?.slots ?? [];
      const seenStarterIds = new Set<string>();
      let needsLineupRepair = slots.length !== 11;

      if (!needsLineupRepair) {
        for (let i = 0; i < slots.length; i++) {
          const pid = slots[i]?.playerId;
          const pl = pid ? next.players[pid] : undefined;
          if (!pid || !pl || pl.clubId !== userClub.id || seenStarterIds.has(pid)) {
            needsLineupRepair = true;
            break;
          }
          seenStarterIds.add(pid);
        }
      }

      if (!needsLineupRepair && Array.isArray(userClub.tactics?.benchIds)) {
        const seenBench = new Set<string>();
        for (const bid of userClub.tactics.benchIds) {
          const pl = next.players[bid];
          if (!pl || pl.clubId !== userClub.id || seenStarterIds.has(bid) || seenBench.has(bid)) {
            needsLineupRepair = true;
            break;
          }
          seenBench.add(bid);
        }
      }

      if (needsLineupRepair) {
        const validated = ensureValidMatchdayLineup(userClub, next.players, {
          seedHint: `load_${next.id}`,
        });
        if (validated.repaired) {
          next = {
            ...next,
            clubs: {
              ...next.clubs,
              [userClub.id]: validated.club,
            },
            players: validated.playersMap,
          };
          patched = true;
        }
      }
    }

    // 3. Lightweight missing-array guards without full-world iteration
    if (
      !next.newsFeed ||
      !next.inbox ||
      !next.incomingOffers ||
      !next.scoutAssignments ||
      !next.activeLoans
    ) {
      next = {
        ...next,
        newsFeed: next.newsFeed ?? [],
        inbox: next.inbox ?? [],
        incomingOffers: next.incomingOffers ?? [],
        scoutAssignments: next.scoutAssignments ?? [],
        activeLoans: next.activeLoans ?? [],
      };
      patched = true;
    }

    return { career: next, shouldResave: patched };
  };

  const handleLoadCareer = (careerId: string) => {
    if (isLoadingCareer) return;
    const slotMeta = savedCareers.find((s) => s.id === careerId);
    setIsLoadingCareer(true);
    setLoadingCareerId(careerId);
    setLoadingCareerClubName(slotMeta?.clubName ?? null);

    void (async () => {
      try {
        // Yield 1 animation frame (16ms) so React paints the spinner & loading overlay before IndexedDB read
        await new Promise((r) => setTimeout(r, 16));
        const loaded = await loadCareerFromIndexedDB(careerId);
        if (loaded) {
          const { career: readyCareer, shouldResave } = prepareLoadedCareerFast(loaded);
          if (readyCareer.currency) {
            setActiveCurrency(readyCareer.currency);
            setCurrency(readyCareer.currency);
          }
          setCompareSlots([null, null]);
          setCompareModalOpen(false);
          setCareer(readyCareer);
          setActiveTab('hub');
          if (shouldResave) {
            // Re-save migrated/cleaned save in background so future loads remain instant
            void saveCareerToIndexedDB(readyCareer);
          }
          // Only run legacy reconciliation for older saves with no built-in DB version tag.
          // Existing 2027.01.01 careers are intentionally left untouched so 2027.01.02 applies to new careers only.
          if (!readyCareer.lastBuiltInDbVersion) {
            void loadBuiltInRealPlayersPack()
              .then((pack) => {
                if (!pack) return;
                const rec = reconcileExistingCareerWith2027Pack(readyCareer, pack);
                if (rec.changed) {
                  setCareer((prev) => {
                    if (!prev || prev.id !== readyCareer.id) return prev;
                    const updated = reconcileExistingCareerWith2027Pack(prev, pack);
                    if (updated.changed) {
                      void saveCareerToIndexedDB(updated.career);
                      showToast(
                        lang === 'id'
                          ? `Update Transfer 2027 diterapkan: +${updated.summary.added} pemain, ${updated.summary.moved} pindah klub, ${updated.summary.removed} pensiun/keluar liga.`
                          : `2027 transfer data synced: +${updated.summary.added} added, ${updated.summary.moved} moved, ${updated.summary.removed} retired/removed.`,
                      );
                    }
                    return updated.career;
                  });
                } else {
                  setCareer((prev) =>
                    prev && prev.id === readyCareer.id
                      ? { ...prev, lastBuiltInDbVersion: pack.version }
                      : prev,
                  );
                  void saveCareerToIndexedDB(rec.career);
                }
              })
              .catch(() => {
                // Silent fallback if pack chunk cannot load offline
              });
          }
        } else {
          showToast(
            lang === 'id'
              ? 'Slot karier tidak ditemukan atau rusak.'
              : 'Saved career slot was not found or could not be opened.',
          );
        }
      } finally {
        setIsLoadingCareer(false);
        setLoadingCareerId(null);
        setLoadingCareerClubName(null);
      }
    })();
  };

  const handleDeleteCareer = (careerId: string) => {
    void (async () => {
      await deleteCareerFromIndexedDB(careerId);
      const slots = await listSavedCareersAsync();
      setSavedCareers(slots);
    })();
  };

  const handleImportCareer = (imported: CareerState) => {
    const normalized = hydrateCareerToV3(normalizeCareerState(imported));
    if (normalized.currency) {
      setActiveCurrency(normalized.currency);
      setCurrency(normalized.currency);
    }
    setCareer(normalized);
    setActiveTab('hub');
    void persistCareer(normalized, { immediateCloud: true, manualFeedback: true });
  };

  const handleSaveNow = () => {
    if (!career) return;
    void (async () => {
      const ok = await persistCareer(career, { immediateCloud: true, manualFeedback: true });
      if (ok) {
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 2000);
      }
    })();
  };

  const handleExportJson = () => {
    if (!career) return;
    const blob = new Blob([JSON.stringify(career, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `global-touchline-${career.userClubId}-s${career.season}w${career.currentWeek}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStartNextSeasonFlow = (sourceCareer: CareerState, forceAdvance = false) => {
    const alreadyFinalized = (sourceCareer.awards?.globalSeasonHonors ?? []).some(
      (g) => g.season === sourceCareer.season,
    );
    const { finalizedCareer } = prepareEndOfSeasonGala(sourceCareer);
    if (!forceAdvance && !alreadyFinalized) {
      const gh = finalizedCareer.awards?.globalSeasonHonors?.find(
        (g) => g.season === sourceCareer.season,
      );
      const galaMsgId = `gala-world-s${sourceCareer.season}`;
      if (gh && !finalizedCareer.inbox.some((m) => m.id === galaMsgId)) {
        const bdo = gh.ballonDorTop3?.[0];
        const ftb = gh.fifaTheBestTop3?.[0];
        const kopa = gh.goldenBoyTop3?.[0];
        const yas = gh.yashinTrophyTop3?.[0];
        const cruyff = gh.johanCruyffTrophyTop3?.[0];
        const summaryLinesId = [
          bdo ? `Ballon d'Or: ${bdo.name} (${bdo.clubName})` : '',
          ftb ? `FIFA The Best: ${ftb.name} (${ftb.clubName})` : '',
          kopa ? `Kopa Trophy (U-21): ${kopa.name} (${kopa.clubName})` : '',
          yas ? `Yashin Trophy (GK): ${yas.name} (${yas.clubName})` : '',
          cruyff ? `Johan Cruyff Trophy: ${cruyff.name} (${cruyff.clubName})` : '',
        ].filter(Boolean);
        finalizedCareer.inbox.unshift({
          id: galaMsgId,
          date: finalizedCareer.currentDate,
          read: false,
          category: 'Press',
          titleId: `Malam Gala Dunia Musim ${sourceCareer.season}: Peraih Ballon d'Or & Trofi Utama`,
          titleEn: `Season ${sourceCareer.season} World Gala: Ballon d'Or & Major Winners`,
          bodyId: `Hasil resmi Malam Gala Musim ${sourceCareer.season} telah diumumkan dan diarsipkan ke profil pemain serta klub.\n\n${summaryLinesId.join('\n')}`,
          bodyEn: `Official Season ${sourceCareer.season} World Gala winners have been crowned and archived to player and club profiles.\n\n${summaryLinesId.join('\n')}`,
          senderName: 'Global Gala Committee',
          senderRoleId: 'Komite Penghargaan Dunia',
          senderRoleEn: 'World Awards Committee',
        });
      }
      setCareer(finalizedCareer);
      setActiveTab('hub');
      setGalaModalState({
        season: sourceCareer.season,
        showAdvanceSeasonButton: true,
      });
      void persistCareer(finalizedCareer);
      showToast(
        lang === 'id'
          ? `Malam Gala Musim ${sourceCareer.season} dimulai! Tinjau pemenang lalu mulai musim baru.`
          : `Season ${sourceCareer.season} Gala is live! Review winners and start next season.`,
      );
      return;
    }
    const nextSeasonCareer = startNextSeason(finalizedCareer);
    setCareer(nextSeasonCareer);
    setActiveTab('hub');
    void persistCareer(nextSeasonCareer, { immediateCloud: true });
    showToast(
      lang === 'id'
        ? `Selamat datang di Musim ${nextSeasonCareer.season}! Jadwal baru, Piala & 3 talenta Akademi U-19 siap.`
        : `Welcome to Season ${nextSeasonCareer.season}! New fixtures, cups & 3 U-19 youth prospects are ready.`,
    );
  };

  const redirectToBlockingDecision = (item: ReturnType<typeof getUrgentManagerItems>[number]) => {
    const title = lang === 'id' ? item.titleId : item.titleEn;
    const sub = lang === 'id' ? item.subtitleId : item.subtitleEn;
    showToast(
      lang === 'id'
        ? `Keputusan wajib sebelum lanjut: ${title} — ${sub}`
        : `Action required before advancing: ${title} — ${sub}`,
    );

    if (item.kind === 'INCOMING_OFFER') {
      handleSelectNavTab('transfers', 'incoming-offers-section');
      return;
    }
    if (item.kind === 'DEADLINE_DAY') {
      handleSelectNavTab('transfers', 'deadline-day-section');
      return;
    }
    if (item.kind === 'SQUAD_REGISTRATION') {
      handleSelectNavTab('squad', 'squad-registration-section');
      return;
    }
    handleSelectNavTab('inbox', 'inbox-urgent-section');
    setFocusInboxSignal((s) => s + 1);
  };

  // FM PC Day-by-Day Calendar Processing launcher (never auto-warps directly into Matchday!)
  const handleContinueDay = (targetDateISO?: string) => {
    if (!career || isAdvancing) return;
    setIsAdvancing(true);
    try {
      if (isSeasonComplete(career)) {
        handleStartNextSeasonFlow(career, false);
        return;
      }
      // Defer any pending background save until calendar processing finishes or pauses
      if (localSaveTimerRef.current) {
        window.clearTimeout(localSaveTimerRef.current);
        localSaveTimerRef.current = null;
      }
      if (cloudSyncTimerRef.current) {
        window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
      pendingLocalSnapshotRef.current = null;
      setCalendarProcessState({
        open: true,
        targetDateISO: targetDateISO ?? null,
      });
    } catch (err) {
      console.error('[AdvanceDay Error]', err);
      setCalendarProcessState({ open: false, targetDateISO: null });
      showToast(
        lang === 'id'
          ? 'Terjadi kendala saat memproses hari. Coba klik Lanjutkan Hari sekali lagi.'
          : 'An issue occurred while advancing the day. Please try again.',
      );
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleCommitProcessedCareer = (updated: CareerState) => {
    try {
      setCareer(updated);
      void persistCareer(updated);
    } catch (err) {
      console.error('[AdvanceDay Error]', err);
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleAdvanceOneDay = async () => {
    if (!career || isAdvancing) return;
    setIsAdvancing(true);
    try {
      // Yield back to the browser event loop before running daily world/AI simulation
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      const next = advanceCalendarDay(career, false);
      setCareer(next);
      void persistCareer(next);
    } catch (err) {
      console.error('[AdvanceDay Error]', err);
      setCalendarProcessState({ open: false, targetDateISO: null });
      showToast(
        lang === 'id'
          ? 'Gagal memajukan 1 hari karena data lama tidak lengkap. Coba lagi.'
          : 'Failed to advance 1 day due to legacy save data. Please retry.',
      );
    } finally {
      setIsAdvancing(false);
    }
  };

  const handlePrimaryAction = () => {
    if (!career || isAdvancing) return;
    try {
      if (activeTab === 'matchday' && matchFullTimeActionRef.current) {
        matchFullTimeActionRef.current();
        return;
      }
      if (isSeasonComplete(career)) {
        handleStartNextSeasonFlow(career, false);
        return;
      }
      const blockingUrgents = getUrgentManagerItems(career).filter((u) => u.blocking);
      if (blockingUrgents.length > 0) {
        redirectToBlockingDecision(blockingUrgents[0]);
        return;
      }
      const nextFix = getUserNextFixture(career);
      if (nextFix && nextFix.date <= career.currentDate) {
        setActiveTab('matchday');
        return;
      }
      handleContinueDay();
    } catch (err) {
      console.error('[AdvanceDay Error]', err);
      setCalendarProcessState({ open: false, targetDateISO: null });
      showToast(
        lang === 'id'
          ? 'Terjadi kesalahan saat memproses kalender. Silakan coba lagi.'
          : 'An error occurred while advancing the calendar. Please try again.',
      );
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleAutoRegisterSquad = () => {
    if (!career) return;
    const next = autoRegisterSquad(career, career.userClubId);
    setCareer(next);
    void persistCareer(next);
    showToast(
      lang === 'id'
        ? 'Daftar 25 pemain liga otomatis disusun sesuai kuota pemain asing.'
        : '25-man league squad auto-registered within foreign player quotas.',
    );
  };

  const handleTogglePlayerRegistration = (playerId: string) => {
    if (!career) return;
    const res = togglePlayerRegistration(career, career.userClubId, playerId);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
  };

  const handleMatchFinished = (record: MatchRecord, goToAnalytics: boolean) => {
    matchFullTimeActionRef.current = null;
    setIsMatchFullTime(false);
    setCareer((prev) => {
      if (!prev) return prev;
      const next = applyMatchAndAdvanceWeek(prev, record);
      void persistCareer(next, { immediateCloud: true });
      return next;
    });
    if (goToAnalytics) {
      setAnalyticsMatchId(record.id);
    }
    setActiveTab(goToAnalytics ? 'analytics' : 'hub');
  };

  const handleUpdateTactics = (tactics: TacticsConfig, extraPlayers?: Player[]) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (!club) return prev;
      const prevTactics = club.tactics;

      // Merge any newly called-up Academy / Emergency Trialist players into career.players
      let nextPlayers = prev.players;
      const activeMatchdayIds = new Set<string>([
        ...tactics.slots.map((s) => s.playerId).filter((id): id is string => Boolean(id)),
        ...(tactics.benchIds ?? []),
      ]);
      const needsPlayerUpdate =
        Boolean(extraPlayers && extraPlayers.length > 0) ||
        Object.values(prev.players).some(
          (p) =>
            p.clubId === club.id &&
            (Boolean(p.isEmergencyCallUp) !==
              (Boolean(p.isAcademy) && activeMatchdayIds.has(p.id)) ||
              (Boolean(p.isGreyTrialist) && !activeMatchdayIds.has(p.id) && p.seasonStats.apps === 0)),
        );

      if (needsPlayerUpdate) {
        nextPlayers = { ...prev.players };
        if (extraPlayers && extraPlayers.length > 0) {
          for (const ep of extraPlayers) {
            const existing = nextPlayers[ep.id];
            nextPlayers[ep.id] = existing
              ? { ...existing, ...ep, isEmergencyCallUp: activeMatchdayIds.has(ep.id) }
              : { ...ep, isEmergencyCallUp: activeMatchdayIds.has(ep.id) };
          }
        }
        for (const pid of Object.keys(nextPlayers)) {
          const pl = nextPlayers[pid];
          if (!pl || pl.clubId !== club.id) continue;
          const inMatchday = activeMatchdayIds.has(pid);
          if (pl.isGreyTrialist && !inMatchday && pl.seasonStats.apps === 0) {
            delete nextPlayers[pid];
          } else if (pl.isAcademy) {
            const shouldMark = inMatchday;
            if (Boolean(pl.isEmergencyCallUp) !== shouldMark) {
              nextPlayers[pid] = { ...pl, isEmergencyCallUp: shouldMark };
            }
          }
        }
      }

      const curBreakdown = ensureFamiliarityBreakdown(club);
      const squadPlayers = Object.values(nextPlayers).filter((p) => p.clubId === club.id);
      const nextBreakdown = computeFamiliarityAfterTacticalChange(
        prevTactics,
        tactics,
        curBreakdown,
        squadPlayers,
      );
      const adjustedTactics: TacticsConfig = {
        ...tactics,
        familiarity: Math.round(nextBreakdown.overall),
      };
      const { tacticSlots, activeTacticSlot } = syncActiveTacticsToSlots(club, adjustedTactics);

      // Log significant structural changes into Tactical History
      let nextHistory = ensureTacticalHistory(prev);
      const majorChange =
        prevTactics.formation !== adjustedTactics.formation ||
        prevTactics.teamInstructions.mentality !== adjustedTactics.teamInstructions.mentality ||
        prevTactics.teamInstructions.pressing !== adjustedTactics.teamInstructions.pressing ||
        prevTactics.activePhilosophyId !== adjustedTactics.activePhilosophyId;

      if (majorChange) {
        const entry = {
          id: `tlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          date: prev.currentDate,
          season: prev.season,
          week: prev.currentWeek,
          kind: 'SYSTEM_CHANGE' as const,
          formation: adjustedTactics.formation,
          mentality: adjustedTactics.teamInstructions.mentality,
          pressing: adjustedTactics.teamInstructions.pressing,
          familiarity: Math.round(nextBreakdown.overall),
          summaryId: `Perubahan taktik: ${prevTactics.formation} → ${adjustedTactics.formation} (${adjustedTactics.teamInstructions.mentality}, ${adjustedTactics.teamInstructions.pressing} Press)`,
          summaryEn: `Tactical shift: ${prevTactics.formation} → ${adjustedTactics.formation} (${adjustedTactics.teamInstructions.mentality}, ${adjustedTactics.teamInstructions.pressing} Press)`,
        };
        nextHistory = {
          ...nextHistory,
          entries: [...nextHistory.entries.slice(-119), entry],
        };
      }

      return {
        ...prev,
        players: nextPlayers,
        tacticalHistory: nextHistory,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...club,
            tactics: adjustedTactics,
            tacticSlots,
            activeTacticSlot,
            tacticalFamiliarityBreakdown: nextBreakdown,
          },
        },
      };
    });
  };

  const handleSaveCustomProfiles = (customTacticalProfiles: CustomTacticalProfile[]) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (!club) return prev;
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...club,
            customTacticalProfiles,
          },
        },
      };
    });
  };

  const handleUpdateTacticalTrainingPlan = (tacticalTrainingPlan: TacticalTrainingPlan) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (!club) return prev;
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...club,
            tacticalTrainingPlan,
          },
        },
      };
    });
  };

  const handleStartRoleTransition = (playerId: string, targetRole: PlayerRole) => {
    updateCareer((prev) => {
      const pl = prev.players[playerId];
      if (!pl) return prev;
      const existingProgress = pl.roleFamiliarity?.[targetRole] ?? 40;
      return {
        ...prev,
        players: {
          ...prev.players,
          [playerId]: {
            ...pl,
            roleTransitionTarget: {
              targetRole,
              startedWeek: prev.currentWeek,
              progress: Math.min(95, Math.max(10, existingProgress)),
            },
          },
        },
      };
    });
  };

  const handleSwitchTacticSlot = (slotIdx: 0 | 1 | 2) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (!club) return prev;
      const synced = syncActiveTacticsToSlots(club, club.tactics);
      const ensured = ensureTacticSlots({ ...club, tacticSlots: synced.tacticSlots, activeTacticSlot: synced.activeTacticSlot });
      const targetSlot = ensured.tacticSlots[slotIdx] ?? ensured.tacticSlots[0];
      const nextTactics = applyTacticSlotToLineup(club.tactics, targetSlot, prev.players);
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...club,
            tactics: nextTactics,
            tacticSlots: ensured.tacticSlots,
            activeTacticSlot: slotIdx,
          },
        },
      };
    });
  };

  const handleUpdateAutoSub = (autoSub: AutoSubConfig) => {
    updateCareer((prev) => ({
      ...prev,
      clubs: {
        ...prev.clubs,
        [prev.userClubId]: {
          ...prev.clubs[prev.userClubId],
          autoSub,
        },
      },
    }));
  };

  const handleUpdateSetPieces = (setPieceTakers: ClubSetPieceTakers) => {
    updateCareer((prev) => ({
      ...prev,
      clubs: {
        ...prev.clubs,
        [prev.userClubId]: {
          ...prev.clubs[prev.userClubId],
          setPieceTakers,
        },
      },
    }));
  };

  const handleRecordAgentInquiry = (report: AgentInquiryReport) => {
    updateCareer((prev) => ({
      ...prev,
      agentInquiries: {
        ...(prev.agentInquiries ?? {}),
        [report.playerId]: report,
      },
    }));
  };

  const handleScoutPlayer = (
    playerId: string,
    instant = false,
    focusType: 'GENERAL' | 'POTENTIAL' = 'GENERAL',
  ) => {
    updateCareer((prev) => {
      const p = prev.players[playerId];
      if (!p) return prev;
      const knowledge = { ...(prev.scoutingKnowledge ?? {}) };
      let assignments = [...(prev.scoutAssignments ?? [])];

      if (instant) {
        knowledge[playerId] = 100;
        assignments = assignments.filter((a) => a.playerId !== playerId);
        const previewState: CareerState = { ...prev, scoutingKnowledge: knowledge };
        const sv = getPlayerScoutView(p, previewState);
        showToast(
          lang === 'id'
            ? `Laporan Scout ${p.name} terbuka (CA ${sv.caText} • Potensi ${sv.paText}${sv.isWonderkidRevealed ? ' • ★ Wonderkid' : ''}).`
            : `Scout Report unlocked for ${p.name} (CA ${sv.caText} • PA ${sv.paText}${sv.isWonderkidRevealed ? ' • ★ Wonderkid' : ''}).`,
        );
      } else {
        const already = assignments.some((a) => a.playerId === playerId);
        if (!already) {
          let idHash = 0;
          for (let i = 0; i < playerId.length; i++) {
            idHash = (idHash * 31 + playerId.charCodeAt(i)) >>> 0;
          }
          const isPotentialFocus = focusType === 'POTENTIAL' || p.age <= 21;
          const pkg = prev.scoutingPackage ?? 'DomesticBasic';
          // Potential scouting takes 5-7 calendar days before revealing narrowed PA range & Wonderkid badge
          const daysNeeded = isPotentialFocus
            ? 5 + (idHash % 3)
            : pkg === 'AllAsia' || pkg === 'ASEAN_EastAsia'
            ? 3
            : 4;
          assignments.unshift({
            playerId,
            startedDate: prev.currentDate,
            daysRemaining: daysNeeded,
            targetKnowledge: 100,
            focusType: isPotentialFocus ? 'POTENTIAL' : 'GENERAL',
          });
          // Keep in-progress knowledge under 60% until report finishes so Fog of War stays authentic
          knowledge[playerId] = Math.min(54, Math.max(knowledge[playerId] ?? 0, 35));
          showToast(
            lang === 'id'
              ? isPotentialFocus
                ? `Pemantauan Potensi ${p.name} ditugaskan — rentang PA & status Wonderkid terbuka dalam ${daysNeeded} hari.`
                : `Tim Scout ditugaskan memantau ${p.name} (laporan selesai dalam ${daysNeeded} hari).`
              : isPotentialFocus
              ? `Potential scouting assigned for ${p.name} — narrowed PA & Wonderkid check ready in ${daysNeeded} days.`
              : `Scout assigned to observe ${p.name} (report ready in ${daysNeeded} days).`,
          );
        }
      }
      return {
        ...prev,
        scoutingKnowledge: knowledge,
        scoutAssignments: assignments,
      };
    });
  };

  const handleScoutClub = (clubId: string) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const club = next.clubs[clubId];
      if (!club) return prev;
      next.scoutingKnowledge = next.scoutingKnowledge ?? {};
      next.scoutAssignments = next.scoutAssignments ?? [];
      const existing = new Set(next.scoutAssignments.map((a) => a.playerId));
      const targets = Object.values(next.players)
        .filter(
          (p) =>
            p.clubId === clubId &&
            !p.isAcademy &&
            (next.scoutingKnowledge![p.id] ?? 0) < 100 &&
            !existing.has(p.id),
        )
        .sort((a, b) => b.marketValue - a.marketValue)
        .slice(0, 6);

      targets.forEach((t) => {
        next.scoutAssignments!.unshift({
          playerId: t.id,
          startedDate: next.currentDate,
          daysRemaining: 3,
          targetKnowledge: 100,
        });
        next.scoutingKnowledge![t.id] = Math.max(next.scoutingKnowledge![t.id] ?? 0, 35);
      });

      if (targets.length > 0) {
        showToast(
          lang === 'id'
            ? `Scout dikirim ke ${club.name} (${targets.length} pemain dipantau 3 hari).`
            : `Scouts dispatched to ${club.name} (${targets.length} players queued for 3 days).`,
        );
      }
      return next;
    });
  };

  const handlePlayerTalk = (
    playerId: string,
    moraleDelta: number,
    trustDelta: number,
    summaryId: string,
    summaryEn: string,
  ) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const p = next.players[playerId];
      if (!p) return prev;
      p.morale = Math.max(20, Math.min(100, p.morale + moraleDelta));
      p.managerTrust = Math.max(15, Math.min(100, (p.managerTrust ?? 68) + trustDelta));
      p.lastTalkDate = next.currentDate;
      next.clubDynamics = computeClubDynamics30(
        next.clubs[next.userClubId],
        next.players,
        next.clubDynamics,
      );
      next.inbox.unshift({
        id: `msg_talk_${playerId}_${Date.now()}`,
        date: next.currentDate,
        read: true,
        category: 'Board',
        titleId: `Obrolan 1-on-1: ${p.name}`,
        titleEn: `1-on-1 Talk: ${p.name}`,
        bodyId: summaryId,
        bodyEn: summaryEn,
      });
      return next;
    });
  };

  const handlePraisePlayer = (
    playerId: string,
  ): { ok: boolean; messageId: string; messageEn: string } => {
    if (!career) {
      return {
        ok: false,
        messageId: 'Karir belum dimuat.',
        messageEn: 'Career is not loaded.',
      };
    }
    const target = career.players[playerId];
    if (!target || target.clubId !== career.userClubId) {
      return {
        ok: false,
        messageId: 'Pemain tidak berada di skuad utama Anda.',
        messageEn: 'Player is not in your club squad.',
      };
    }
    if (target.lastPraiseDate) {
      const diffDays = Math.floor(
        (new Date(career.currentDate + 'T12:00:00Z').getTime() -
          new Date(target.lastPraiseDate + 'T12:00:00Z').getTime()) /
          86_400_000,
      );
      if (diffDays < 14) {
        const waitDays = Math.max(1, 14 - diffDays);
        return {
          ok: false,
          messageId: `${target.name} baru saja dipuji. Tunggu ${waitDays} hari lagi.`,
          messageEn: `${target.name} was praised recently. Wait ${waitDays} more day(s).`,
        };
      }
    }
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const p = next.players[playerId];
      if (!p) return prev;
      p.morale = Math.max(15, Math.min(100, p.morale + 12));
      p.managerTrust = Math.max(15, Math.min(100, (p.managerTrust ?? 68) + 4));
      p.lastPraiseDate = next.currentDate;
      next.clubDynamics = computeClubDynamics30(
        next.clubs[next.userClubId],
        next.players,
        next.clubDynamics,
      );
      return next;
    });
    return {
      ok: true,
      messageId: `${target.name} sangat menghargai pujian & dukungan Anda (+1 tingkat moral).`,
      messageEn: `${target.name} warmly appreciated your praise & encouragement (+1 morale tier).`,
    };
  };

  const handleHoldTeamMeeting = (moraleDelta: number, summaryId: string, summaryEn: string) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      Object.values(next.players)
        .filter((p) => p.clubId === next.userClubId && !p.isAcademy)
        .forEach((p) => {
          p.morale = Math.max(25, Math.min(100, p.morale + moraleDelta));
        });
      next.clubDynamics = {
        ...computeClubDynamics30(
          next.clubs[next.userClubId],
          next.players,
          next.clubDynamics,
        ),
        lastMeetingDate: next.currentDate,
      };
      next.inbox.unshift({
        id: `msg_meet_${Date.now()}`,
        date: next.currentDate,
        read: true,
        category: 'Board',
        titleId: 'Rapat Ruang Ganti Skuad',
        titleEn: 'Dressing Room Team Meeting',
        bodyId: summaryId,
        bodyEn: summaryEn,
      });
      return next;
    });
  };

  const handleCompletePressConference = (result: PressCompletionPayload) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const userClub = next.clubs[next.userClubId];

      // 1. Apply squad-wide morale impact
      Object.values(next.players)
        .filter((p) => p.clubId === next.userClubId && !p.isAcademy)
        .forEach((p) => {
          p.morale = Math.max(25, Math.min(100, p.morale + result.totalMoraleDelta));
        });

      // 2. Apply individual spotlighted player morale & manager trust
      if (result.focusPlayerId && next.players[result.focusPlayerId]) {
        const fp = next.players[result.focusPlayerId];
        if (result.playerMoraleDelta !== 0) {
          fp.morale = Math.max(20, Math.min(100, fp.morale + result.playerMoraleDelta));
        }
        if (result.playerTrustDelta !== 0) {
          fp.managerTrust = Math.max(15, Math.min(100, (fp.managerTrust ?? 70) + result.playerTrustDelta));
        }
      }

      // 3. Apply Mind-Games psychological pressure directly to rival squad & store memory
      if (result.rivalClubId && result.rivalPressureDelta !== 0) {
        const rivalShift = -Math.min(6, Math.max(-4, Math.round(result.rivalPressureDelta * 0.6)));
        Object.values(next.players)
          .filter((p) => p.clubId === result.rivalClubId && !p.isAcademy)
          .forEach((p) => {
            p.morale = Math.max(30, Math.min(100, p.morale + rivalShift));
          });
        next.rivalMindGameEffect = {
          ...(next.rivalMindGameEffect ?? {}),
          [result.rivalClubId]: result.rivalPressureDelta,
        };
      }

      // 4. Update board confidence & anti-repetition press topic memory
      userClub.boardConfidence = Math.max(15, Math.min(100, userClub.boardConfidence + result.totalBoardDelta));
      const mergedTopics = Array.from(
        new Set([...result.topicKeys, ...(next.recentPressTopicKeys ?? [])]),
      ).slice(0, 14);
      next.recentPressTopicKeys = mergedTopics;

      if (next.activePressConference && next.activePressConference.id === result.sessionId) {
        next.activePressConference = {
          ...next.activePressConference,
          completed: true,
          delegatedToAssistant: result.delegatedToAssistant,
          walkedOut: result.walkedOut,
        };
      }

      const pressArticle: NewsArticle = {
        id: `news_press_${Date.now()}`,
        date: next.currentDate,
        category: 'PRESS_QUOTE',
        importance: 'major',
        source: result.walkedOut
          ? 'Sky Sports News'
          : result.delegatedToAssistant
          ? 'BBC Sport'
          : 'ESPN FC',
        readMinutes: 2,
        tagLabelId: result.walkedOut
          ? 'DRAMA RUANG MEDIA'
          : result.delegatedToAssistant
          ? 'PERNYATAAN ASISTEN'
          : result.context === 'POST_MATCH'
          ? 'PERS PASCA-LAGA'
          : result.context === 'DERBY'
          ? 'PANAS DERBY'
          : 'KONFERENSI PERS',
        tagLabelEn: result.walkedOut
          ? 'PRESS ROOM DRAMA'
          : result.delegatedToAssistant
          ? 'ASSISTANT BRIEFING'
          : result.context === 'POST_MATCH'
          ? 'POST-MATCH PRESS'
          : result.context === 'DERBY'
          ? 'DERBY FIRE'
          : 'PRESS BRIEFING',
        titleId: result.headlineId,
        titleEn: result.headlineEn,
        summaryId: result.summaryId,
        summaryEn: result.summaryEn,
        bodyId: result.bodyId,
        bodyEn: result.bodyEn,
        relatedClubIds: [userClub.id, result.rivalClubId].filter(Boolean) as string[],
        relatedPlayerIds: result.focusPlayerId ? [result.focusPlayerId] : [],
      };
      appendCappedNews(next, [pressArticle]);
      next.socialMedia = generatePressSocialPosts(next, result);
      next.clubDynamics = computeClubDynamics30(userClub, next.players, next.clubDynamics);
      return next;
    });
    setPressModalOpen(false);
    showToast(
      result.walkedOut
        ? lang === 'id'
          ? 'Anda walk-out dari konferensi pers — headline drama terbit di Berita Terkini!'
          : 'You walked out of the briefing — drama headlines are live in Latest News!'
        : result.delegatedToAssistant
        ? lang === 'id'
          ? 'Asisten Pelatih telah menyelesaikan sesi media atas nama Anda.'
          : 'Your Assistant Manager has completed media duties on your behalf.'
        : lang === 'id'
        ? 'Konferensi pers selesai — kutipan & reaksi ruang ganti terbit di Berita Terkini.'
        : 'Press conference complete — quotes & reactions published to Latest News.',
    );
  };

  const handleRespondIncomingOffer = (offerId: string, action: 'ACCEPT' | 'COUNTER' | 'REJECT') => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const offer = (next.incomingOffers ?? []).find((o) => o.id === offerId);
      if (!offer || offer.status !== 'PENDING') return prev;
      const p = next.players[offer.playerId];
      const buyer = next.clubs[offer.buyingClubId];
      const userClub = next.clubs[next.userClubId];
      if (!p || !buyer || !userClub) return prev;

      if (action === 'REJECT') {
        offer.status = 'REJECTED';
        if (buyer.reputation > userClub.reputation + 5) {
          p.morale = Math.max(30, p.morale - 4);
          evaluateBreakoutAgentContractDemands(next, {
            specificPlayerId: p.id,
            interestedClub: buyer,
          });
        }
        showToast(
          lang === 'id'
            ? `Tawaran ${buyer.name} untuk ${p.name} ditolak.`
            : `${buyer.name}'s bid for ${p.name} rejected.`,
        );
        return next;
      }

      if (action === 'COUNTER') {
        const bumpedUpfront = Math.round((offer.feeUpfront * 1.15) / 25_000_000) * 25_000_000;
        const accepts = Math.random() < 0.58;
        if (accepts) {
          offer.feeUpfront = bumpedUpfront;
          showToast(
            lang === 'id'
              ? `${buyer.name} menyetujui Counter-Offer (+15%)! Klik Terima untuk menyelesaikan transfer.`
              : `${buyer.name} accepted your +15% counter-offer! Click Accept to finalize.`,
          );
        } else {
          offer.status = 'REJECTED';
          showToast(
            lang === 'id'
              ? `${buyer.name} menarik diri setelah mendengar permintaan +15% Anda.`
              : `${buyer.name} walked away after your +15% counter-offer.`,
          );
        }
        return next;
      }

      // ACCEPT — atomic eligibility guard before finalizing transfer/loan
      if (!canExecutePlayerDeal(p, userClub.id, next)) {
        next.incomingOffers = (next.incomingOffers ?? []).filter((o) => o.id !== offer.id);
        showToast(
          lang === 'id'
            ? `${p.name} sudah terikat kesepakatan transfer/pinjaman lain — tawaran dibatalkan otomatis.`
            : `${p.name} is already committed to another transfer/loan deal — offer cancelled.`,
        );
        return next;
      }

      const safeUpfront = safeNonNegMoney(offer.feeUpfront);
      const safeInstallments = safeNonNegMoney(offer.installments);
      const totalFee = safeNonNegMoney(safeUpfront + safeInstallments);
      offer.status = 'ACCEPTED';
      userClub.finances.balance = safeSignedMoney(userClub.finances.balance + safeUpfront);
      userClub.finances.transferBudget = safeNonNegMoney(
        userClub.finances.transferBudget + Math.round(safeUpfront * 0.75),
      );
      userClub.finances.ledger.unshift({
        id: `led_sale_${offer.id}`,
        date: next.currentDate,
        category: 'TransferIn',
        descriptionId: `Penjualan ${p.name} ke ${buyer.name} (Tunai)`,
        descriptionEn: `Sale of ${p.name} to ${buyer.name} (Upfront)`,
        amount: safeUpfront,
      });
      if (userClub.finances.ledger.length > 60) userClub.finances.ledger.length = 60;
      sanitizeClubFinances(userClub);

      if (offer.dealType !== 'LOAN' && totalFee > 0) {
        settleActiveSellOnClauses(next, p.id, totalFee, userClub.id);
      }

      if (safeInstallments > 0) {
        next.transferInstallments = [
          ...(next.transferInstallments ?? []),
          {
            id: `inst_in_${offer.id}`,
            playerName: p.name,
            counterpartyClubName: buyer.name,
            direction: 'INCOMING',
            monthlyAmount: safeNonNegMoney(Math.round(safeInstallments / 12)),
            monthsRemaining: 12,
            nextDueDate: addDaysISO(next.currentDate, 30),
          },
        ];
      }

      p.clubId = buyer.id;
      p.shirtNumber = assignUniqueShirtNumber(next.players, buyer.id, p.position, p.shirtNumber, p.id);
      p.transferListed = false;
      p.loanListed = false;
      p.transferLockedUntilWindowEnd = true;
      p.loanDecisionStatus = 'NONE';

      if (offer.dealType === 'LOAN') {
        const loanRecord = createLoanAgreementRecord(next, {
          playerId: p.id,
          fromClubId: userClub.id,
          toClubId: buyer.id,
          monthlyLoanFee: safeNonNegMoney(Math.round(totalFee / 10)),
          wageSplitPct: 70,
          optionToBuyFee: 0,
          isMandatoryBuy: false,
          mandatoryAppsThreshold: 15,
          canRecall: true,
        });
        p.loanedFromClubId = userClub.id;
        p.activeLoanId = loanRecord.id;
        p.isLoanedOut = true;
        next.activeLoans = upsertActiveLoan(next.activeLoans, loanRecord);
      } else {
        p.loanedFromClubId = null;
        p.activeLoanId = null;
        p.isLoanedOut = false;
      }

      // Immediately purge ALL competing pending offers & stale offer inbox notices for this player
      purgeCompetingOffersForPlayer(next, p.id, offer.id);

      // Selling or loaning out a Team Leader triggers a 14-day -8% Team Cohesion dip & Inbox alert
      applyTeamLeaderDeparturePenalty(next, p, offer.dealType === 'LOAN' ? 'LOANED' : 'SOLD');

      // Refresh user & buyer lineups + club dynamics (strictly honoring league foreign XI caps)
      const userSquad = Object.values(next.players).filter((pl) => pl.clubId === userClub.id && !pl.isAcademy);
      userClub.tactics = buildAutoTactics(
        userClub.tactics.formation,
        userSquad,
        getMatchdayForeignLimit(userClub),
      );
      next.clubDynamics = computeClubDynamics30(userClub, next.players, next.clubDynamics, next.currentDate);
      const buyerSquad = Object.values(next.players).filter((pl) => pl.clubId === buyer.id && !pl.isAcademy);
      buyer.tactics = buildAutoTactics(
        buyer.tactics.formation,
        buyerSquad,
        getMatchdayForeignLimit(buyer),
      );

      next.transferFeed.unshift({
        id: `tf_sell_${Date.now()}`,
        date: next.currentDate,
        type: offer.dealType === 'LOAN' ? 'Loan' : 'Completed',
        playerId: p.id,
        playerName: p.name,
        playerPosition: p.position,
        fromClubName: userClub.name,
        toClubName: buyer.name,
        fee: totalFee,
        noteId:
          offer.dealType === 'LOAN'
            ? `RESMI! ${userClub.name} meminjamkan ${p.name} ke ${buyer.name}.`
            : `RESMI! ${userClub.name} melepas ${p.name} ke ${buyer.name}.`,
        noteEn:
          offer.dealType === 'LOAN'
            ? `OFFICIAL! ${userClub.name} loan ${p.name} to ${buyer.name}.`
            : `OFFICIAL! ${userClub.name} sell ${p.name} to ${buyer.name}.`,
      });
      if (next.transferFeed.length > 100) next.transferFeed.length = 100;
      const saleArticle: NewsArticle = {
        id: `news_sell_${Date.now()}`,
        date: next.currentDate,
        category: buyer.region === 'ASIA' ? 'ASIAN_MARKET' : 'TRANSFER_RUMOR',
        titleId: `RESMI: ${p.name} Hijrah dari ${userClub.name} ke ${buyer.name}`,
        titleEn: `OFFICIAL: ${p.name} Joins ${buyer.name} from ${userClub.name}`,
        summaryId: `${userClub.name} sepakat melepas ${p.name} ke ${buyer.name} setelah menyetujui paket transfer penuh.`,
        summaryEn: `${userClub.name} have completed the sale of ${p.name} to ${buyer.name}.`,
        relatedClubIds: [userClub.id, buyer.id],
        relatedPlayerIds: [p.id],
        importance: 'major',
      };
      appendCappedNews(next, [saleArticle]);
      if (totalFee >= 3_000_000_000 || p.ca >= 68) {
        pushMediaStoryToInbox(next, {
          id: `media_sale_${p.id}_${Date.now()}`,
          date: next.currentDate,
          titleId: `Bursa: ${userClub.name} Lepas ${p.name} ke ${buyer.name}`,
          titleEn: `Transfer Desk: ${userClub.name} Sell ${p.name} to ${buyer.name}`,
          bodyId: `${p.name} resmi hijrah ke ${buyer.name} setelah kesepakatan transfer penuh tercapai.`,
          bodyEn: `${p.name} has completed a move to ${buyer.name} following a full transfer agreement.`,
          mediaStory: {
            storyType: 'RUMOR',
            outlet: 'Global Transfer Desk',
            sentiment: 'NEUTRAL',
            fanQuoteId: `"Dana segar bagus, semoga pengganti ${p.name} segera merapat."`,
            fanQuoteEn: `"Smart fee received—now let's reinvest wisely to replace ${p.name}."`,
          },
          relatedClubId: buyer.id,
          relatedPlayerId: p.id,
        });
      }
      next.socialMedia = generateTransferSocialPosts(next, {
        kind: 'SALE',
        player: p,
        otherClub: buyer,
        fee: totalFee,
      });
      next.clubDynamics = computeClubDynamics30(userClub, next.players, next.clubDynamics);

      showToast(
        lang === 'id'
          ? `Transfer selesai! ${p.name} resmi bergabung ke ${buyer.name}.`
          : `Deal complete! ${p.name} has joined ${buyer.name}.`,
      );
      return next;
    });
  };

  const handleDeadlineDayStep = (stepHours: 1 | 2 = 2) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const res = advanceDeadlineDayHour(next, stepHours);
      showToast(lang === 'id' ? res.headlineId : res.headlineEn);
      return next;
    });
  };

  const handleHireStaff = (candidateId: string, severanceCost: number) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const candidate = next.staff[candidateId];
      const userClub = next.clubs[next.userClubId];
      if (!candidate || !userClub || userClub.finances.balance < severanceCost) return prev;

      const incumbent = Object.values(next.staff).find(
        (s) => s.clubId === userClub.id && s.role === candidate.role,
      );
      if (incumbent) {
        incumbent.clubId = null;
      }

      candidate.clubId = userClub.id;
      if (severanceCost > 0) {
        userClub.finances.balance -= severanceCost;
        userClub.finances.ledger.unshift({
          id: `led_stfhire_${Date.now()}`,
          date: next.currentDate,
          category: 'Staff',
          descriptionId: `Kompensasi pergantian staf (${candidate.name})`,
          descriptionEn: `Staff severance & appointment (${candidate.name})`,
          amount: -severanceCost,
        });
      }

      const meta = getStaffRoleMeta(candidate.role);
      next.inbox.unshift({
        id: `msg_staff_${Date.now()}`,
        date: next.currentDate,
        read: false,
        category: 'Board',
        titleId: `Staf Baru: ${candidate.name} (${meta.titleId})`,
        titleEn: `New Appointment: ${candidate.name} (${meta.titleEn})`,
        bodyId: `${candidate.name} (${candidate.license}) resmi bergabung ke jajaran staf pelatih ${userClub.name} sebagai ${meta.titleId}.`,
        bodyEn: `${candidate.name} (${candidate.license}) has officially joined ${userClub.name}'s backroom team as ${meta.titleEn}.`,
      });
      return next;
    });
  };

  const handleUpdateManagerProfile = (profile: ManagerProfile, applyPhilosophyToClub = false) => {
    updateCareer((prev) => {
      const userClub = prev.clubs[prev.userClubId];
      let nextTactics = userClub.tactics;
      if (applyPhilosophyToClub) {
        const phil = getPhilosophyById(profile.startingPhilosophyId);
        if (phil) {
          nextTactics = {
            ...userClub.tactics,
            activePhilosophyId: phil.id,
            teamInstructions: { ...phil.instructions },
          };
        }
      }
      return {
        ...prev,
        managerName: profile.name,
        managerProfile: profile,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...userClub,
            tactics: nextTactics,
          },
        },
      };
    });
  };

  const handleUpdateStaffMember = (staffId: string, patch: Partial<StaffMember>) => {
    updateCareer((prev) => {
      const existing = prev.staff[staffId];
      if (!existing) return prev;
      return {
        ...prev,
        staff: {
          ...prev.staff,
          [staffId]: {
            ...existing,
            ...patch,
          },
        },
      };
    });
  };

  const handleToggleShortlist = (playerId: string) => {
    updateCareer((prev) => {
      const exists = prev.shortlistIds.includes(playerId);
      return {
        ...prev,
        shortlistIds: exists
          ? prev.shortlistIds.filter((id) => id !== playerId)
          : [playerId, ...prev.shortlistIds],
      };
    });
  };

  const handleUpdateTrainingFocus = (playerId: string, trainingFocus: TrainingFocus) => {
    updateCareer((prev) => ({
      ...prev,
      players: {
        ...prev.players,
        [playerId]: { ...prev.players[playerId], trainingFocus },
      },
    }));
  };

  const handleUpdatePrimaryTrainingFocus = (
    playerId: string,
    primaryTrainingFocus: PrimaryTrainingFocus,
  ) => {
    updateCareer((prev) => {
      const existing = prev.players[playerId];
      if (!existing) return prev;
      return {
        ...prev,
        players: {
          ...prev.players,
          [playerId]: { ...existing, primaryTrainingFocus },
        },
      };
    });
  };

  const handleUpdateTeamTraining = (teamTraining: TeamTrainingSchedule) => {
    updateCareer((prev) => ({
      ...prev,
      clubs: {
        ...prev.clubs,
        [prev.userClubId]: {
          ...prev.clubs[prev.userClubId],
          teamTraining,
        },
      },
    }));
  };

  const handleSelectTrainingTemplate = (templateId: TrainingPeriodizationTemplateId) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      const nextSlots = buildPeriodizationWeek(templateId, prev.currentDate);
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...club,
            trainingTemplateId: templateId,
            weeklyTrainingSlots: nextSlots,
          },
        },
      };
    });
  };

  const handleUpdateTrainingSlot = (
    dayIdx: number,
    slotKey: 's1' | 's2' | 's3',
    kind: TrainingSessionKind,
  ) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      const currentSlots =
        club.weeklyTrainingSlots && club.weeklyTrainingSlots.length === 7
          ? club.weeklyTrainingSlots
          : buildPeriodizationWeek(club.trainingTemplateId ?? 'StandardMatchweek', prev.currentDate);
      const nextSlots = currentSlots.map((day, idx) =>
        idx === dayIdx ? { ...day, [slotKey]: kind } : day,
      );
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...club,
            weeklyTrainingSlots: nextSlots,
          },
        },
      };
    });
  };

  const handleUpdateUnitDrill = (
    unit: keyof ClubUnitTrainingPlan,
    drillId: UnitTrainingDrillId,
  ) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...club,
            unitTrainingPlan: {
              ...DEFAULT_UNIT_TRAINING_PLAN,
              ...(club.unitTrainingPlan ?? {}),
              [unit]: drillId,
            },
          },
        },
      };
    });
  };

  const handleRunInteractiveMeeting = (
    topicId: string,
    tone: InteractionTone,
  ): TeamMeetingRecord | null => {
    if (!career) return null;
    const { career: next, record } = evaluateInteractiveTeamMeeting(career, topicId, tone);
    setCareer(next);
    void persistCareer(next);
    return record;
  };

  const handleResolveConcern = (
    concernId: string,
    action: ConcernResolutionAction,
  ): { messageId: string; messageEn: string } | null => {
    if (!career) return null;
    const res = resolvePlayerConcern(career, concernId, action);
    setCareer(res.career);
    void persistCareer(res.career);
    return { messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleUpdateStaffDelegation = (patch: Partial<StaffDelegationConfig>) => {
    updateCareer((prev) => ({
      ...prev,
      staffDelegation: {
        ...DEFAULT_STAFF_DELEGATION,
        ...(prev.staffDelegation ?? {}),
        ...patch,
      },
    }));
  };

  const handleDismissStaffBriefing = (actionId: string) => {
    updateCareer((prev) => ({
      ...prev,
      dismissedStaffAdviceIds: Array.from(
        new Set([...(prev.dismissedStaffAdviceIds ?? []), actionId]),
      ).slice(-40),
    }));
  };

  const handleExecuteStaffBriefing = (action: StaffBriefingAction) => {
    if (action.actionType === 'INSPECT_CONTRACT' && action.payload?.playerId) {
      const target = career?.players[action.payload.playerId];
      if (target) {
        handleInspectPlayer(target, 'CONTRACT');
      }
      handleDismissStaffBriefing(action.id);
      return;
    }

    let toastMsgId = '';
    let toastMsgEn = '';

    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (!club) return prev;
      const nextDismissed = Array.from(
        new Set([...(prev.dismissedStaffAdviceIds ?? []), action.id]),
      ).slice(-60);

      if (action.actionType === 'APPLY_PHILOSOPHY_PLAN') {
        const blueprint = buildPhilosophyTacticalBlueprint(prev, club.id);
        const curBreakdown = ensureFamiliarityBreakdown(club);
        const squadPlayers = Object.values(prev.players).filter((p) => p.clubId === club.id);
        const nextBreakdown = computeFamiliarityAfterTacticalChange(
          club.tactics,
          blueprint.proposedTactics,
          curBreakdown,
          squadPlayers,
        );
        const adjustedTactics: TacticsConfig = {
          ...blueprint.proposedTactics,
          familiarity: Math.round(nextBreakdown.overall),
        };
        const { tacticSlots, activeTacticSlot } = syncActiveTacticsToSlots(club, adjustedTactics);
        toastMsgId = `Rencana filosofi ${blueprint.philosophyNameId} (${blueprint.formation}) diterapkan!`;
        toastMsgEn = `${blueprint.philosophyNameEn} blueprint (${blueprint.formation}) applied!`;
        return {
          ...prev,
          dismissedStaffAdviceIds: nextDismissed,
          clubs: {
            ...prev.clubs,
            [club.id]: {
              ...club,
              tactics: adjustedTactics,
              tacticSlots,
              activeTacticSlot,
              tacticalFamiliarity: nextBreakdown,
            },
          },
        };
      }

      if (
        action.actionType === 'SWAP_STARTER' &&
        action.payload?.swapOutPlayerId &&
        action.payload?.swapInPlayerId
      ) {
        const outId = action.payload.swapOutPlayerId;
        const inId = action.payload.swapInPlayerId;
        const outPl = prev.players[outId];
        const inPl = prev.players[inId];
        if (!outPl || !inPl) return { ...prev, dismissedStaffAdviceIds: nextDismissed };

        const slotIdx = club.tactics.slots.findIndex((s) => s.playerId === outId);
        if (slotIdx < 0) return { ...prev, dismissedStaffAdviceIds: nextDismissed };

        const nextSlots = club.tactics.slots.map((s, idx) =>
          idx === slotIdx ? { ...s, playerId: inId } : s,
        );
        const nextBenchIds = (club.tactics.benchIds ?? [])
          .filter((id) => id !== inId && id !== outId);
        if (
          (outPl.injuryDays ?? 0) === 0 &&
          (outPl.concussionProtocolDays ?? 0) === 0 &&
          (outPl.suspendedMatches ?? 0) === 0 &&
          !outPl.onInternationalDuty
        ) {
          nextBenchIds.unshift(outId);
        }
        const sortedBench = nextBenchIds
          .slice(0, 9)
          .sort((a, b) => (prev.players[b]?.ca ?? 0) - (prev.players[a]?.ca ?? 0));

        const nextTactics: TacticsConfig = {
          ...club.tactics,
          slots: nextSlots,
          benchIds: sortedBench,
        };
        const { tacticSlots, activeTacticSlot } = syncActiveTacticsToSlots(club, nextTactics);
        toastMsgId = `${inPl.name} masuk Starting XI menggantikan ${outPl.name}.`;
        toastMsgEn = `${inPl.name} moved into Starting XI replacing ${outPl.name}.`;
        return {
          ...prev,
          dismissedStaffAdviceIds: nextDismissed,
          clubs: {
            ...prev.clubs,
            [club.id]: {
              ...club,
              tactics: nextTactics,
              tacticSlots,
              activeTacticSlot,
            },
          },
          players: {
            ...prev.players,
            [outId]: {
              ...outPl,
              restDaysRemaining: Math.max(outPl.restDaysRemaining ?? 0, 1),
            },
          },
        };
      }

      if (action.actionType === 'PROMOTE_YOUTH' && action.payload?.playerId) {
        const youth = prev.players[action.payload.playerId];
        if (!youth) return { ...prev, dismissedStaffAdviceIds: nextDismissed };
        const usedNumbers = new Set(
          Object.values(prev.players)
            .filter((p) => p.clubId === club.id && p.id !== youth.id && p.shirtNumber)
            .map((p) => p.shirtNumber),
        );
        let assignedNum = youth.shirtNumber;
        if (!assignedNum || usedNumbers.has(assignedNum)) {
          for (let n = 32; n <= 99; n++) {
            if (!usedNumbers.has(n)) {
              assignedNum = n;
              break;
            }
          }
        }
        const nextBenchIds = Array.from(
          new Set([youth.id, ...(club.tactics.benchIds ?? [])]),
        )
          .filter((id) => !club.tactics.slots.some((s) => s.playerId === id))
          .slice(0, 9);
        const nextTactics: TacticsConfig = {
          ...club.tactics,
          benchIds: nextBenchIds,
        };
        const { tacticSlots, activeTacticSlot } = syncActiveTacticsToSlots(club, nextTactics);
        toastMsgId = `${youth.name} dipromosikan ke Tim Utama & masuk bangku cadangan!`;
        toastMsgEn = `${youth.name} promoted to First Team & added to the bench!`;
        return {
          ...prev,
          dismissedStaffAdviceIds: nextDismissed,
          players: {
            ...prev.players,
            [youth.id]: {
              ...youth,
              isAcademy: false,
              fastTrackSenior: true,
              shirtNumber: assignedNum,
              morale: Math.min(100, (youth.morale ?? 75) + 8),
            },
          },
          clubs: {
            ...prev.clubs,
            [club.id]: {
              ...club,
              tactics: nextTactics,
              tacticSlots,
              activeTacticSlot,
            },
          },
        };
      }

      if (action.actionType === 'SHORTLIST_TARGETS' && action.payload?.shortlistPlayerIds?.length) {
        const added = action.payload.shortlistPlayerIds.filter((id) => Boolean(prev.players[id]));
        const nextShortlist = Array.from(new Set([...(prev.shortlistIds ?? []), ...added]));
        toastMsgId = `${added.length} target pengganti ditambahkan ke Shortlist Transfer.`;
        toastMsgEn = `${added.length} replacement target(s) added to Transfer Shortlist.`;
        return {
          ...prev,
          dismissedStaffAdviceIds: nextDismissed,
          shortlistIds: nextShortlist,
        };
      }

      if (action.actionType === 'APPLY_COUNTER_TACTIC' && action.payload) {
        toastMsgId = 'Penyesuaian taktik lawan diterapkan.';
        toastMsgEn = 'Opposition counter-tactic applied.';
        return {
          ...prev,
          dismissedStaffAdviceIds: nextDismissed,
          clubs: {
            ...prev.clubs,
            [club.id]: {
              ...club,
              tactics: {
                ...club.tactics,
                teamInstructions: {
                  ...club.tactics.teamInstructions,
                  mentality: action.payload.mentality ?? club.tactics.teamInstructions.mentality,
                  pressing: action.payload.pressing ?? club.tactics.teamInstructions.pressing,
                },
              },
            },
          },
        };
      }

      if (action.actionType === 'SWITCH_TRAINING_TEMPLATE' && action.payload?.templateId) {
        const tplId = action.payload.templateId;
        toastMsgId = 'Template jadwal latihan diperbarui.';
        toastMsgEn = 'Weekly training template updated.';
        return {
          ...prev,
          dismissedStaffAdviceIds: nextDismissed,
          clubs: {
            ...prev.clubs,
            [club.id]: {
              ...club,
              trainingTemplateId: tplId,
              weeklyTrainingSlots: buildPeriodizationWeek(tplId, prev.currentDate),
            },
          },
        };
      }

      if (action.actionType === 'REST_FATIGUED_STARTER' && action.payload?.playerId) {
        const target = prev.players[action.payload.playerId];
        if (!target) return { ...prev, dismissedStaffAdviceIds: nextDismissed };
        toastMsgId = `${target.name} dijadwalkan istirahat pemulihan 2 hari.`;
        toastMsgEn = `${target.name} scheduled for 2 days recovery rest.`;
        return {
          ...prev,
          dismissedStaffAdviceIds: nextDismissed,
          players: {
            ...prev.players,
            [target.id]: {
              ...target,
              restDaysRemaining: Math.max(target.restDaysRemaining ?? 0, 2),
              individualIntensity: 'Rest',
              fitness: Math.min(100, target.fitness + 5),
            },
          },
        };
      }

      if (action.actionType === 'BOOST_SET_PIECE_DRILL') {
        toastMsgId = 'Latihan bola mati pertahanan ditingkatkan.';
        toastMsgEn = 'Defensive set-piece drill boosted.';
        return {
          ...prev,
          dismissedStaffAdviceIds: nextDismissed,
          clubs: {
            ...prev.clubs,
            [club.id]: {
              ...club,
              unitTrainingPlan: {
                ...DEFAULT_UNIT_TRAINING_PLAN,
                ...(club.unitTrainingPlan ?? {}),
                def: 'DEF_AERIAL_BOX',
              },
            },
          },
        };
      }

      return { ...prev, dismissedStaffAdviceIds: nextDismissed };
    });

    if (toastMsgId || toastMsgEn) {
      showToast(lang === 'id' ? toastMsgId : toastMsgEn);
    }
  };

  const handleToggleTransferList = (playerId: string) => {
    const targetCheck = career?.players[playerId];
    if (!targetCheck || targetCheck.clubId !== career?.userClubId) return;
    if (targetCheck.loanedFromClubId) {
      showToast(
        lang === 'id'
          ? `${targetCheck.name} adalah pemain pinjaman dan tidak bisa masuk daftar jual.`
          : `${targetCheck.name} is on loan at your club and cannot be transfer-listed.`,
      );
      return;
    }
    if (targetCheck.isLoanedOut) {
      showToast(
        lang === 'id'
          ? `${targetCheck.name} sedang dipinjamkan keluar. Panggil kembali dulu sebelum menjual.`
          : `${targetCheck.name} is currently loaned out. Recall him first before transfer-listing.`,
      );
      return;
    }
    const nextListed = !targetCheck.transferListed;
    updateCareer((prev) => {
      const target = prev.players[playerId];
      if (!target) return prev;
      const next = fastCloneCareer(prev);
      next.players[playerId].transferListed = nextListed;
      if (nextListed && target.clubId === next.userClubId) {
        // Transfer-listing / dropping an established Team Leader unsettles the dressing room (-8% Cohesion for 14 days)
        applyTeamLeaderDeparturePenalty(next, next.players[playerId], 'DROPPED');
      }
      return next;
    });
    showToast(
      nextListed
        ? lang === 'id'
          ? `${targetCheck.name} dimasukkan ke daftar jual.`
          : `${targetCheck.name} added to the transfer list.`
        : lang === 'id'
        ? `${targetCheck.name} dihapus dari daftar jual.`
        : `${targetCheck.name} removed from the transfer list.`,
    );
  };

  const handleToggleLoanList = (playerId: string) => {
    const targetCheck = career?.players[playerId];
    if (!targetCheck || targetCheck.clubId !== career?.userClubId) return;
    if (targetCheck.loanedFromClubId || targetCheck.isLoanedOut) {
      showToast(
        lang === 'id'
          ? `${targetCheck.name} sedang terikat status pinjaman aktif.`
          : `${targetCheck.name} is already tied to an active loan.`,
      );
      return;
    }
    const nextLoanListed = !targetCheck.loanListed;
    updateCareer((prev) => {
      const current = prev.players[playerId];
      if (!current) return prev;
      const nextConcerns = nextLoanListed
        ? (prev.playerConcerns ?? []).map((c) =>
            c.playerId === playerId && c.category === 'PLAYING_TIME' && !c.resolved
              ? { ...c, resolved: true }
              : c,
          )
        : prev.playerConcerns;
      return {
        ...prev,
        players: {
          ...prev.players,
          [playerId]: {
            ...current,
            loanListed: nextLoanListed,
          },
        },
        playerConcerns: nextConcerns,
      };
    });
    showToast(
      nextLoanListed
        ? lang === 'id'
          ? `${targetCheck.name} dimasukkan ke daftar pinjaman.`
          : `${targetCheck.name} added to the loan list.`
        : lang === 'id'
        ? `${targetCheck.name} dihapus dari daftar pinjaman.`
        : `${targetCheck.name} removed from the loan list.`,
    );
  };

  const handleReleasePlayer = (
    playerId: string,
  ): { ok: boolean; messageId: string; messageEn: string } => {
    if (!career) {
      return { ok: false, messageId: 'Karier tidak aktif.', messageEn: 'No active career.' };
    }
    const target = career.players[playerId];
    const userClub = career.clubs[career.userClubId];
    if (!target || !userClub || target.clubId !== userClub.id) {
      return {
        ok: false,
        messageId: 'Pemain bukan anggota skuad klub Anda.',
        messageEn: 'Player is not a member of your squad.',
      };
    }
    if (target.loanedFromClubId || target.isLoanedOut || target.activeLoanId) {
      return {
        ok: false,
        messageId: 'Pemain pinjaman tidak bisa dilepas sebagai bebas transfer.',
        messageEn: 'Loaned players cannot be released on a free transfer.',
      };
    }
    const seniorCount = Object.values(career.players).filter(
      (p) => p.clubId === userClub.id && !p.isAcademy && !p.isTrialist,
    ).length;
    if (seniorCount <= 12) {
      return {
        ok: false,
        messageId: 'Minimal 12 pemain senior harus dipertahankan di skuad.',
        messageEn: 'You must keep at least 12 senior players in your squad.',
      };
    }
    const remainingYrs = Math.max(0, Math.min(4, target.contractYears || 0));
    const severance =
      remainingYrs > 0 ? Math.round(target.wageWeekly * 52 * remainingYrs * 0.35) : 0;

    updateCareer((prev) => {
      const next = fastCloneCareer(prev);
      const p = next.players[playerId];
      const club = next.clubs[next.userClubId];
      if (!p || !club) return prev;

      if (severance > 0) {
        club.finances.balance = safeSignedMoney(club.finances.balance - severance);
        club.finances.ledger.unshift({
          id: `led_rel_${p.id}_${Date.now()}`,
          date: next.currentDate,
          category: 'TransferOut',
          descriptionId: `Pesangon pemutusan kontrak ${p.name}`,
          descriptionEn: `Mutual termination severance for ${p.name}`,
          amount: -severance,
        });
        if (club.finances.ledger.length > 60) club.finances.ledger.length = 60;
        sanitizeClubFinances(club);
      }

      if (club.tactics) {
        club.tactics.slots = club.tactics.slots.map((sl) =>
          sl.playerId === p.id ? { ...sl, playerId: null } : sl,
        );
        club.tactics.benchIds = (club.tactics.benchIds ?? []).filter((id) => id !== p.id);
        const syncedSlots = syncActiveTacticsToSlots(club, club.tactics);
        club.tacticSlots = syncedSlots.tacticSlots;
        club.activeTacticSlot = syncedSlots.activeTacticSlot;
      }
      if (Array.isArray(club.registeredPlayerIds)) {
        club.registeredPlayerIds = club.registeredPlayerIds.filter((id) => id !== p.id);
      }
      if (club.captainOrder) {
        club.captainOrder = club.captainOrder.filter((id) => id !== p.id);
      }

      applyTeamLeaderDeparturePenalty(next, p, 'SOLD');
      purgeCompetingOffersForPlayer(next, p.id);

      p.clubId = null;
      p.shirtNumber = 0;
      p.contractYears = 0;
      p.releaseClause = 0;
      p.transferListed = false;
      p.loanListed = false;
      p.isLoanedOut = false;
      p.loanedFromClubId = null;
      p.activeLoanId = null;
      p.transferLockedUntilWindowEnd = false;
      p.morale = Math.max(45, p.morale - 15);
      p.isForeign = false;

      next.transferFeed.unshift({
        id: `tf_rel_${p.id}_${Date.now()}`,
        date: next.currentDate,
        type: 'FreeTransfer',
        playerId: p.id,
        playerName: p.name,
        playerPosition: p.position,
        fromClubName: club.name,
        toClubName: 'Free Agent',
        fee: 0,
        noteId: `${club.name} melepas ${p.name} secara bebas transfer.`,
        noteEn: `${club.name} released ${p.name} on a free transfer.`,
      });
      if (next.transferFeed.length > 100) next.transferFeed.length = 100;
      return next;
    });

    const msgId =
      severance > 0
        ? `${target.name} dilepas ke pasar bebas transfer (pesangon dipotong).`
        : `${target.name} dilepas ke pasar bebas transfer tanpa biaya pesangon.`;
    const msgEn =
      severance > 0
        ? `${target.name} released to Free Agents (mutual termination severance paid).`
        : `${target.name} released to Free Agents with no severance fee.`;
    showToast(lang === 'id' ? msgId : msgEn);
    return { ok: true, messageId: msgId, messageEn: msgEn };
  };

  const handleTidySeniorSquad = (): TidySeniorSquadResult => {
    let summary: TidySeniorSquadResult = {
      demotedToU21Count: 0,
      loanListedCount: 0,
      demotedNames: [],
      loanListedNames: [],
      remainingSeniorCount: 0,
    };
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (!club) return prev;
      const nextClub = {
        ...club,
        tactics: {
          ...club.tactics,
          slots: [...club.tactics.slots],
          benchIds: [...(club.tactics.benchIds ?? [])],
        },
      };
      const nextPlayers: Record<string, Player> = { ...prev.players };
      summary = enforceSeniorSquadCapForClub(nextClub, nextPlayers, {
        maxSenior: 25,
        loanListSurplus: true,
      });
      const nextCareer: CareerState = {
        ...prev,
        clubs: {
          ...prev.clubs,
          [nextClub.id]: nextClub,
        },
        players: nextPlayers,
      };
      return autoRegisterSquad(nextCareer, nextClub.id);
    });
    return summary;
  };

  const handlePromoteAcademy = (playerId: string) => {
    updateCareer((prev) => {
      const p = prev.players[playerId];
      if (!p) return prev;
      const club = prev.clubs[prev.userClubId];
      const assignedNum = assignUniqueShirtNumber(prev.players, club.id, p.position, undefined, playerId, {
        club,
        isAcademy: false,
        age: p.age,
      });
      const nextPlayers = {
        ...prev.players,
        [playerId]: {
          ...p,
          isAcademy: false,
          shirtNumber: assignedNum,
          morale: Math.min(100, p.morale + 10),
        },
      };
      const starterSet = new Set(club.tactics.slots.map((s) => s.playerId).filter(Boolean));
      const nextBenchIds = Array.from(
        new Set([...(club.tactics.benchIds ?? []), playerId]),
      )
        .filter((id) => !starterSet.has(id) && nextPlayers[id]?.clubId === club.id)
        .sort((a, b) => (nextPlayers[b]?.ca ?? 0) - (nextPlayers[a]?.ca ?? 0))
        .slice(0, 9);
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [club.id]: {
            ...club,
            tactics: {
              ...club.tactics,
              benchIds: nextBenchIds,
            },
          },
        },
        players: nextPlayers,
        inbox: [
          {
            id: `msg_prom_${playerId}`,
            date: prev.currentDate,
            read: false,
            category: 'Academy',
            titleId: `Promosi Akademi: ${p.name}`,
            titleEn: `Academy Promotion: ${p.name}`,
            bodyId: `${p.name} resmi dipromosikan dari Akademi U-19 ke tim utama ${club.name}.`,
            bodyEn: `${p.name} has been promoted from the U-19 Academy to ${club.name}'s first-team squad.`,
          },
          ...prev.inbox,
        ],
      };
    });
  };

  const handleCompleteTransfer = ({
    playerId,
    fee,
    upfrontFee,
    installmentTotal,
    installmentMonths,
    wageWeekly,
    contractYears,
    isLoan,
    squadRole,
    signingBonus,
    agentFee,
    releaseClause,
    wageSplitPct,
    loanOptionBuy,
    isMandatoryBuy,
    mandatoryAppsThreshold,
    canRecall,
    sellOnPct,
    perfAddOn,
    swapPlayerId,
    goalBonus,
    cleanSheetBonus,
    appearanceFee,
  }: {
    playerId: string;
    fee: number;
    upfrontFee: number;
    installmentTotal: number;
    installmentMonths: number;
    wageWeekly: number;
    contractYears: number;
    isLoan: boolean;
    squadRole: SquadRole;
    signingBonus: number;
    agentFee: number;
    releaseClause: number;
    wageSplitPct?: number;
    loanOptionBuy?: number;
    isMandatoryBuy?: boolean;
    mandatoryAppsThreshold?: number;
    canRecall?: boolean;
    sellOnPct?: number;
    perfAddOn?: number;
    swapPlayerId?: string;
    goalBonus?: number;
    cleanSheetBonus?: number;
    appearanceFee?: number;
  }) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const p = next.players[playerId];
      const userClub = next.clubs[next.userClubId];
      if (!p || !userClub) return prev;
      if (p.clubId === userClub.id || !canExecutePlayerDeal(p, p.clubId, next)) {
        return prev;
      }

      const prevClubId = p.clubId;
      const sellerClub = prevClubId ? next.clubs[prevClubId] : null;
      const sellerName = sellerClub ? sellerClub.name : 'Free Agent';

      const safeUpfrontFee = safeNonNegMoney(upfrontFee);
      const safeSigningBonus = safeNonNegMoney(signingBonus);
      const safeAgentFee = safeNonNegMoney(agentFee);
      const safeInstallmentTotal = safeNonNegMoney(installmentTotal);
      const safeFee = safeNonNegMoney(fee);

      if (safeUpfrontFee > userClub.finances.transferBudget) {
        return prev;
      }

      if (sellerClub) {
        sellerClub.finances.balance = safeSignedMoney(sellerClub.finances.balance + safeUpfrontFee);
        sellerClub.finances.transferBudget = safeNonNegMoney(
          sellerClub.finances.transferBudget + Math.round(safeUpfrontFee * 0.65),
        );
        sanitizeClubFinances(sellerClub);
        if (!isLoan && safeFee > 0) {
          settleActiveSellOnClauses(next, p.id, safeFee, sellerClub.id);
        }
      }

      const immediateCashOut = safeNonNegMoney(safeUpfrontFee + safeSigningBonus + safeAgentFee);
      userClub.finances.balance = safeSignedMoney(userClub.finances.balance - immediateCashOut);
      userClub.finances.transferBudget = safeNonNegMoney(userClub.finances.transferBudget - safeUpfrontFee);
      if (immediateCashOut > 0) {
        userClub.finances.ledger.unshift({
          id: `led_tf_${playerId}_${Date.now()}`,
          date: next.currentDate,
          category: 'TransferOut',
          descriptionId: isLoan
            ? `Pinjaman ${p.name} dari ${sellerName} (Biaya Pinjaman)`
            : `Transfer ${p.name} dari ${sellerName} (Tunai + Bonus/Agen)`,
          descriptionEn: isLoan
            ? `Loan of ${p.name} from ${sellerName} (Loan Fee)`
            : `Signing of ${p.name} from ${sellerName} (Upfront + Bonuses)`,
          amount: -immediateCashOut,
        });
        if (userClub.finances.ledger.length > 60) userClub.finances.ledger.length = 60;
      }
      sanitizeClubFinances(userClub);

      if (safeInstallmentTotal > 0 && installmentMonths > 0) {
        next.transferInstallments = [
          ...(next.transferInstallments ?? []),
          {
            id: `inst_out_${playerId}_${Date.now()}`,
            playerName: p.name,
            counterpartyClubName: sellerName,
            direction: 'OUTGOING',
            monthlyAmount: safeNonNegMoney(Math.round(safeInstallmentTotal / installmentMonths)),
            monthsRemaining: installmentMonths,
            nextDueDate: addDaysISO(next.currentDate, 30),
          },
        ];
      }

      // Persist Loan 3.0 Agreement when signing on loan
      let createdLoanId: string | null = null;
      if (isLoan && prevClubId) {
        const loanRecord = createLoanAgreementRecord(next, {
          playerId: p.id,
          fromClubId: prevClubId,
          toClubId: userClub.id,
          monthlyLoanFee: Math.round(fee / 10),
          wageSplitPct: wageSplitPct ?? 70,
          optionToBuyFee: loanOptionBuy ?? 0,
          isMandatoryBuy: Boolean(isMandatoryBuy && (loanOptionBuy ?? 0) > 0),
          mandatoryAppsThreshold: mandatoryAppsThreshold ?? 15,
          canRecall: canRecall ?? false,
        });
        createdLoanId = loanRecord.id;
        next.activeLoans = upsertActiveLoan(next.activeLoans, loanRecord);
      }

      // Persist Active Transfer Clauses 3.0 on permanent signings
      if (!isLoan && prevClubId) {
        next.activeTransferClauses = next.activeTransferClauses ?? [];
        if ((sellOnPct ?? 0) > 0) {
          next.activeTransferClauses.unshift({
            id: `cls_sellon_${p.id}_${Date.now()}`,
            playerId: p.id,
            playerName: p.name,
            beneficiaryClubId: prevClubId,
            payingClubId: userClub.id,
            kind: 'SELL_ON_PCT',
            percentage: sellOnPct ?? 10,
            progressCount: 0,
            createdDate: next.currentDate,
            status: 'ACTIVE',
          });
        }
        if ((perfAddOn ?? 0) > 0) {
          next.activeTransferClauses.unshift({
            id: `cls_apps_${p.id}_${Date.now()}`,
            playerId: p.id,
            playerName: p.name,
            beneficiaryClubId: prevClubId,
            payingClubId: userClub.id,
            kind: 'APPEARANCE_BONUS',
            payoutAmount: perfAddOn ?? 0,
            thresholdCount: 20,
            progressCount: 0,
            createdDate: next.currentDate,
            status: 'ACTIVE',
          });
        }
      }

      p.clubId = userClub.id;
      const preferredSigningNumber =
        p.ca >= 78
          ? getIconicPositionalNumber(p.position, userClub.id, userClub.name)
          : undefined;
      p.shirtNumber = assignUniqueShirtNumber(
        next.players,
        userClub.id,
        p.position,
        preferredSigningNumber,
        p.id,
        {
          club: userClub,
          isAcademy: false,
          age: p.age,
          preferStarterCore: p.ca >= 75 || squadRole === 'StarPlayer' || squadRole === 'ImportantPlayer',
        },
      );
      p.wageWeekly = isLoan ? Math.round((wageWeekly * (wageSplitPct ?? 70)) / 100) : wageWeekly;
      p.contractYears = isLoan ? 1 : contractYears;
      p.squadRole = squadRole;
      p.releaseClause = releaseClause;
      p.goalBonus = goalBonus ?? 0;
      p.cleanSheetBonus = cleanSheetBonus ?? 0;
      p.appearanceFee = appearanceFee ?? 0;
      p.sellOnPct = !isLoan ? sellOnPct ?? 0 : 0;
      p.transferListed = false;
      p.loanListed = false;
      p.isLoanedOut = Boolean(isLoan && prevClubId);
      p.loanedFromClubId = isLoan && prevClubId ? prevClubId : null;
      p.activeLoanId = createdLoanId;
      p.transferLockedUntilWindowEnd = true;
      p.loanDecisionStatus = 'NONE';
      purgeCompetingOffersForPlayer(next, p.id);
      p.isAcademy = false;
      if (p.isTrialist) {
        p.isTrialist = false;
        p.trialExpiresDate = undefined;
        if (next.preSeason?.trialists) {
          next.preSeason.trialists = next.preSeason.trialists.filter((tr) => tr.playerId !== p.id);
        }
      }
      p.morale = 88;
      p.managerTrust = 76;

      // Immediately sync newly signed/loaned player into club tactics bench (fit seniors sorted by OVR desc) & tacticSlots
      if (userClub.tactics) {
        const starterSet = new Set(userClub.tactics.slots.map((s) => s.playerId).filter(Boolean));
        if (!starterSet.has(p.id)) {
          const syncedBench = Array.from(new Set([p.id, ...(userClub.tactics.benchIds ?? [])]))
            .filter((id) => {
              const pl = next.players[id];
              return Boolean(
                pl &&
                  pl.clubId === userClub.id &&
                  !(pl.isLoanedOut && pl.loanedFromClubId === userClub.id) &&
                  (pl.injuryDays ?? 0) === 0 &&
                  (pl.concussionProtocolDays ?? 0) === 0 &&
                  (pl.suspendedMatches ?? 0) === 0 &&
                  !pl.onInternationalDuty &&
                  !starterSet.has(id),
              );
            })
            .sort((a, b) => (next.players[b]?.ca ?? 0) - (next.players[a]?.ca ?? 0))
            .slice(0, 9);
          userClub.tactics.benchIds = syncedBench;
          const syncedSlots = syncActiveTacticsToSlots(userClub, userClub.tactics);
          userClub.tacticSlots = syncedSlots.tacticSlots;
          userClub.activeTacticSlot = syncedSlots.activeTacticSlot;
        }
      }
      if (
        Array.isArray(userClub.registeredPlayerIds) &&
        !userClub.registeredPlayerIds.includes(p.id) &&
        userClub.registeredPlayerIds.length < 25
      ) {
        userClub.registeredPlayerIds = [...userClub.registeredPlayerIds, p.id];
      }

      // Full knowledge of newly signed player
      next.scoutingKnowledge = next.scoutingKnowledge ?? {};
      next.scoutingKnowledge[p.id] = 100;

      // Cash + Player Swap execution when included in permanent transfer
      let swappedPlayerName: string | null = null;
      if (!isLoan && prevClubId && sellerClub && swapPlayerId) {
        const swapP = next.players[swapPlayerId];
        if (swapP && swapP.clubId === userClub.id) {
          swappedPlayerName = swapP.name;
          swapP.clubId = prevClubId;
          swapP.shirtNumber = assignUniqueShirtNumber(
            next.players,
            prevClubId,
            swapP.position,
            swapP.shirtNumber,
            swapP.id,
            { club: sellerClub, isAcademy: false, age: swapP.age },
          );
          swapP.transferListed = false;
          swapP.loanListed = false;
          swapP.transferLockedUntilWindowEnd = true;
          swapP.isForeign = isPlayerForeignForClub(swapP, sellerClub);
          swapP.morale = 75;
          applyTeamLeaderDeparturePenalty(next, swapP, 'SOLD');
          purgeCompetingOffersForPlayer(next, swapP.id);
          // Clean user club tactics, bench, and registration references to swapped-out player
          userClub.tactics.slots = userClub.tactics.slots.map((sl) =>
            sl.playerId === swapP.id ? { ...sl, playerId: null } : sl,
          );
          userClub.tactics.benchIds = userClub.tactics.benchIds.filter((id) => id !== swapP.id);
          const syncedAfterSwap = syncActiveTacticsToSlots(userClub, userClub.tactics);
          userClub.tacticSlots = syncedAfterSwap.tacticSlots;
          userClub.activeTacticSlot = syncedAfterSwap.activeTacticSlot;
          if (Array.isArray(userClub.registeredPlayerIds)) {
            userClub.registeredPlayerIds = userClub.registeredPlayerIds.filter((id) => id !== swapP.id);
          }
          if (
            Array.isArray(sellerClub.registeredPlayerIds) &&
            !sellerClub.registeredPlayerIds.includes(swapP.id) &&
            sellerClub.registeredPlayerIds.length < 25
          ) {
            sellerClub.registeredPlayerIds = [...sellerClub.registeredPlayerIds, swapP.id];
          }
          // Also remove from shortlist if present
          next.shortlistIds = next.shortlistIds.filter((id) => id !== swapP.id);
        }
      }

      if (prevClubId && next.clubs[prevClubId]) {
        const sellerSquad = Object.values(next.players).filter((pl) => pl.clubId === prevClubId && !pl.isAcademy);
        next.clubs[prevClubId].tactics = buildAutoTactics(
          next.clubs[prevClubId].tactics.formation,
          sellerSquad,
          getMatchdayForeignLimit(next.clubs[prevClubId]),
        );
      }

      const swapSuffixId = swappedPlayerName ? ` (Tukar Tambah + ${swappedPlayerName})` : '';
      const swapSuffixEn = swappedPlayerName ? ` (Cash + Swap: ${swappedPlayerName})` : '';

      next.transferFeed.unshift({
        id: `tf_user_${Date.now()}`,
        date: next.currentDate,
        type: safeFee === 0 && !swappedPlayerName ? 'FreeTransfer' : isLoan ? 'Loan' : 'Completed',
        playerId: p.id,
        playerName: p.name,
        playerPosition: p.position,
        fromClubName: sellerName,
        toClubName: userClub.name,
        fee: safeFee,
        noteId: `RESMI! ${userClub.name} mengamankan tanda tangan ${p.name} (${p.position})${swapSuffixId}.`,
        noteEn: `DONE DEAL! ${userClub.name} complete the signing of ${p.name} (${p.position})${swapSuffixEn}.`,
      });
      if (next.transferFeed.length > 100) next.transferFeed.length = 100;

      const signArticle: NewsArticle = {
        id: `news_sign_${p.id}_${Date.now()}`,
        date: next.currentDate,
        category: sellerClub?.region === 'ASIA' ? 'ASIAN_MARKET' : 'TRANSFER_RUMOR',
        titleId: `RESMI: ${userClub.name} Boyong ${p.name} dari ${sellerName}!`,
        titleEn: `HERE WE GO: ${userClub.name} Sign ${p.name} from ${sellerName}!`,
        summaryId: `${userClub.name} menuntaskan transfer ${p.name} (${p.position}, ${p.nationality}) dengan kontrak ${isLoan ? 1 : contractYears} tahun${swapSuffixId}.`,
        summaryEn: `${userClub.name} have finalized the arrival of ${p.name} (${p.position}) on a ${isLoan ? 1 : contractYears}-year deal${swapSuffixEn}.`,
        relatedClubIds: sellerClub ? [userClub.id, sellerClub.id] : [userClub.id],
        relatedPlayerIds: [p.id],
        importance: 'major',
      };
      appendCappedNews(next, [signArticle]);

      if (fee >= 3_000_000_000 || p.ca >= 68) {
        pushMediaStoryToInbox(next, {
          id: `media_sign_${p.id}_${Date.now()}`,
          date: next.currentDate,
          titleId: `Bursa: ${userClub.name} Resmi Rekrut ${p.name}`,
          titleEn: `Done Deal: ${userClub.name} Sign ${p.name}`,
          bodyId: `${p.name} resmi memperkuat ${userClub.name}${swapSuffixId} dan disambut antusias oleh suporter.`,
          bodyEn: `${p.name} has officially joined ${userClub.name}${swapSuffixEn}, sparking excitement among supporters.`,
          mediaStory: {
            storyType: 'RUMOR',
            outlet: 'Global Transfer Desk',
            sentiment: 'POSITIVE',
            fanQuoteId: `"Rekrutan top! ${p.name} bakal langsung mengangkat kualitas tim."`,
            fanQuoteEn: `"Statement signing! ${p.name} raises the ceiling of this squad immediately."`,
          },
          relatedClubId: sellerClub?.id ?? userClub.id,
          relatedPlayerId: p.id,
        });
      } else {
        next.inbox.unshift({
          id: `msg_sign_${playerId}_${Date.now()}`,
          date: next.currentDate,
          read: false,
          category: 'Transfer',
          titleId: `Rekrutan Baru: ${p.name}`,
          titleEn: `New Signing: ${p.name}`,
          bodyId: `${p.name} resmi bergabung dengan ${userClub.name}${swapSuffixId} dan sudah tersedia untuk dipilih pada menu Taktik.`,
          bodyEn: `${p.name} has officially joined ${userClub.name}${swapSuffixEn} and is immediately available for selection in Tactics.`,
        });
      }

      next.socialMedia = generateTransferSocialPosts(next, {
        kind: isLoan ? 'LOAN' : 'SIGNING',
        player: p,
        otherClub: sellerClub,
        fee,
      });
      next.clubDynamics = computeClubDynamics30(userClub, next.players, next.clubDynamics);
      return next;
    });
  };

  const handleAdjustBudgets = (transferBudget: number, wageBudgetWeekly: number) => {
    const safeTransfer = safeNonNegMoney(transferBudget);
    const safeWage = safeNonNegMoney(wageBudgetWeekly);
    updateCareer((prev) => ({
      ...prev,
      clubs: {
        ...prev.clubs,
        [prev.userClubId]: {
          ...prev.clubs[prev.userClubId],
          finances: {
            ...prev.clubs[prev.userClubId].finances,
            transferBudget: safeTransfer,
            wageBudgetWeekly: safeWage,
          },
        },
      },
    }));
  };

  const handleUpdateTicketPrice = (ticketPrice: number) => {
    updateCareer((prev) => ({
      ...prev,
      clubs: {
        ...prev.clubs,
        [prev.userClubId]: {
          ...prev.clubs[prev.userClubId],
          finances: {
            ...prev.clubs[prev.userClubId].finances,
            ticketPrice,
          },
        },
      },
    }));
  };

  const handleUpgradeFacility = (type: 'training' | 'academy' | 'stadium', cost: number) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (club.finances.balance < cost) return prev;
      const fin = { ...club.finances, balance: club.finances.balance - cost, ledger: [...club.finances.ledger] };
      let descId = '';
      let descEn = '';
      if (type === 'training') {
        fin.trainingFacilityLevel = Math.min(20, fin.trainingFacilityLevel + 1);
        descId = `Peningkatan Pusat Latihan ke Lv ${fin.trainingFacilityLevel}`;
        descEn = `Training Ground upgraded to Lv ${fin.trainingFacilityLevel}`;
      } else if (type === 'academy') {
        fin.academyLevel = Math.min(20, fin.academyLevel + 1);
        descId = `Peningkatan Akademi U-19 ke Lv ${fin.academyLevel}`;
        descEn = `U-19 Youth Academy upgraded to Lv ${fin.academyLevel}`;
      } else {
        fin.stadiumCapacity += 2500;
        descId = `Ekspansi kapasitas ${club.stadium} (+2.500 kursi)`;
        descEn = `${club.stadium} expansion (+2,500 seats)`;
      }
      fin.ledger.unshift({
        id: `led_upg_${Date.now()}`,
        date: prev.currentDate,
        category: 'Facility',
        descriptionId: descId,
        descriptionEn: descEn,
        amount: -cost,
      });
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: { ...club, finances: fin },
        },
      };
    });
  };

  const handleUpgradeAcademyFacility = (
    facilityKey: 'pitch' | 'residence' | 'gym' | 'recruitment',
    cost: number,
  ) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (!club || club.finances.balance < cost) return prev;
      const baseLv = Math.max(1, Math.min(10, Math.round((club.finances.academyLevel ?? 6) / 2)));
      const currentFacilities = {
        pitch: club.finances.academyFacilities?.pitch ?? baseLv,
        residence: club.finances.academyFacilities?.residence ?? Math.max(1, baseLv - 1),
        gym: club.finances.academyFacilities?.gym ?? baseLv,
        recruitment: club.finances.academyFacilities?.recruitment ?? baseLv,
      };
      if (currentFacilities[facilityKey] >= 10) return prev;
      const nextFacilities = {
        ...currentFacilities,
        [facilityKey]: Math.min(10, currentFacilities[facilityKey] + 1),
      };
      const avgLv10 =
        (nextFacilities.pitch + nextFacilities.residence + nextFacilities.gym + nextFacilities.recruitment) / 4;
      const nextAcademyLevel = Math.max(1, Math.min(20, Math.round(avgLv10 * 2)));
      const labelMap: Record<typeof facilityKey, { id: string; en: string }> = {
        pitch: { id: 'Lapangan Akademi', en: 'Academy Pitches' },
        residence: { id: 'Asrama Akademi', en: 'Academy Residence' },
        gym: { id: 'Gimnasium Akademi', en: 'Academy Gymnasium' },
        recruitment: { id: 'Rekrutmen Akademi', en: 'Academy Recruitment' },
      };
      const nextLv = nextFacilities[facilityKey];
      const fin = {
        ...club.finances,
        balance: club.finances.balance - cost,
        academyLevel: nextAcademyLevel,
        academyFacilities: nextFacilities,
        ledger: [
          {
            id: `led_acad_${facilityKey}_${Date.now()}`,
            date: prev.currentDate,
            category: 'Facility' as const,
            descriptionId: `Peningkatan ${labelMap[facilityKey].id} ke Tingkat ${nextLv}`,
            descriptionEn: `${labelMap[facilityKey].en} upgraded to Level ${nextLv}`,
            amount: -cost,
          },
          ...club.finances.ledger,
        ],
      };
      return {
        ...prev,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: { ...club, finances: fin },
        },
      };
    });
  };

  const handleSaveAiReview = (matchId: string, review: NonNullable<MatchRecord['aiReview']>) => {
    updateCareer((prev) => ({
      ...prev,
      matchRecords: prev.matchRecords.map((m) => (m.id === matchId ? { ...m, aiReview: review } : m)),
    }));
  };

  const handleSaveAiTimelineNotes = (
    matchId: string,
    notes: NonNullable<MatchRecord['aiTimelineNotes']>,
  ) => {
    updateCareer((prev) => ({
      ...prev,
      matchRecords: prev.matchRecords.map((m) => (m.id === matchId ? { ...m, aiTimelineNotes: notes } : m)),
    }));
  };

  const handleMarkInboxRead = (msgId: string) => {
    updateCareer(
      (prev) => ({
        ...prev,
        inbox: prev.inbox.map((m) => (m.id === msgId ? { ...m, read: true } : m)),
      }),
      false,
    );
  };

  // --- Squad Status Flags, Actionable Inbox & Best XI/Captains ---

  const handleTogglePlayerFlag = (
    playerId: string,
    flag: 'languageCourse' | 'coachingBadge' | 'leadershipTraining' | 'availableForReserves',
  ) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const p = next.players[playerId];
      if (!p) return prev;
      p[flag] = !p[flag];
      return next;
    });
  };

  const handleUpdateWeeklyTrainingSchedule = (
    focus: TeamTrainingSchedule,
    days: WeeklyTrainingDayPlan[],
  ) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const c = next.clubs[next.userClubId];
      c.teamTraining = focus;
      c.weeklyTrainingSlots = days;
      return next;
    });
    showToast(
      lang === 'id'
        ? `Jadwal latihan diperbarui (${focus}).`
        : `Weekly training schedule updated (${focus}).`,
    );
  };

  const handleExecuteStaffAdvice = (card: StaffAdviceCardPayload) => {
    if (card.actionType === 'APPLY_PHILOSOPHY_PLAN') {
      handleExecuteStaffBriefing({
        id: `inbox_${card.id}`,
        staffRole: 'AssistantManager',
        staffName: 'Assistant Manager',
        titleId: card.titleId,
        titleEn: card.titleEn,
        detailId: card.bodyId,
        detailEn: card.bodyEn,
        ctaId: card.ctaId,
        ctaEn: card.ctaEn,
        actionType: 'APPLY_PHILOSOPHY_PLAN',
        payload: { philosophyId: card.philosophyId },
      });
      return;
    }
    if (card.actionType === 'SWAP_STARTER' && card.swapOutPlayerId && card.swapInPlayerId) {
      handleExecuteStaffBriefing({
        id: `inbox_${card.id}`,
        staffRole: 'HeadPhysio',
        staffName: 'Head Physio',
        titleId: card.titleId,
        titleEn: card.titleEn,
        detailId: card.bodyId,
        detailEn: card.bodyEn,
        ctaId: card.ctaId,
        ctaEn: card.ctaEn,
        actionType: 'SWAP_STARTER',
        payload: {
          swapOutPlayerId: card.swapOutPlayerId,
          swapInPlayerId: card.swapInPlayerId,
        },
      });
      return;
    }
    if (card.actionType === 'PROMOTE_YOUTH' && card.targetPlayerId) {
      handleExecuteStaffBriefing({
        id: `inbox_${card.id}`,
        staffRole: 'HeadOfYouth',
        staffName: 'Head of Youth Development',
        titleId: card.titleId,
        titleEn: card.titleEn,
        detailId: card.bodyId,
        detailEn: card.bodyEn,
        ctaId: card.ctaId,
        ctaEn: card.ctaEn,
        actionType: 'PROMOTE_YOUTH',
        payload: { playerId: card.targetPlayerId },
      });
      return;
    }
    if (card.actionType === 'SHORTLIST_TARGETS' && card.shortlistPlayerIds?.length) {
      handleExecuteStaffBriefing({
        id: `inbox_${card.id}`,
        staffRole: 'ChiefScout',
        staffName: 'Chief Scout',
        titleId: card.titleId,
        titleEn: card.titleEn,
        detailId: card.bodyId,
        detailEn: card.bodyEn,
        ctaId: card.ctaId,
        ctaEn: card.ctaEn,
        actionType: 'SHORTLIST_TARGETS',
        payload: { shortlistPlayerIds: card.shortlistPlayerIds },
      });
      return;
    }
    if (card.actionType === 'HOLD_MEETING') {
      handleHoldTeamMeeting(
        4,
        'Rapat singkat dengan staf & pemimpin tim berlangsung positif (+4 moral skuad).',
        'Quick briefing with staff & team leaders lifted squad morale (+4).',
      );
      showToast(lang === 'id' ? 'Rapat staf & skuad selesai (+4 Moral)!' : 'Staff & squad meeting complete (+4 Morale)!');
      return;
    }
    if (card.actionType === 'INSPECT_PLAYER' && card.targetPlayerId && career?.players[card.targetPlayerId]) {
      handleInspectPlayer(
        career.players[card.targetPlayerId],
        card.kind === 'CONTRACT' ? 'CONTRACT' : 'OVERVIEW',
      );
      return;
    }
    if (card.targetTab) {
      const targetSection =
        card.targetTab === 'transfers'
          ? 'incoming-offers-section'
          : card.targetTab === 'scouting'
          ? 'scouting-focuses-section'
          : card.targetTab === 'development'
          ? 'trialists-section'
          : card.targetTab === 'squad'
          ? 'player-concerns-section'
          : card.targetTab === 'board'
          ? 'job-offers-section'
          : card.targetTab === 'finances'
          ? 'sponsors-section'
          : card.targetTab === 'medical'
          ? 'medical-treatment-section'
          : undefined;
      handleSelectNavTab(card.targetTab, targetSection);
    }
  };

  const handleUpdateCaptainOrder = (captainOrder: string[]) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const c = next.clubs[next.userClubId];
      c.captainOrder = captainOrder;
      if (c.setPieceTakers) {
        if (captainOrder[0]) c.setPieceTakers.captainId = captainOrder[0];
        if (captainOrder[1]) c.setPieceTakers.viceCaptainId = captainOrder[1];
      }
      return next;
    });
  };

  const handleUpdateShirtNumber = (playerId: string, newNumber: number) => {
    if (!career) return;
    let result: { ok: boolean; swappedWithName?: string; reasonId?: string; reasonEn?: string } = { ok: false };
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      result = updateClubShirtNumber(next, next.userClubId, playerId, newNumber);
      if (!result.ok) return prev;
      return next;
    });
    if (!result.ok) {
      showToast(
        lang === 'id'
          ? result.reasonId ?? 'Nomor punggung tersebut tidak dapat digunakan.'
          : result.reasonEn ?? 'That squad number cannot be assigned.',
      );
      return;
    }
    const pName = career.players[playerId]?.name ?? 'Pemain';
    showToast(
      result.swappedWithName
        ? lang === 'id'
          ? `Nomor #${newNumber} diberikan ke ${pName} (ditukar dengan ${result.swappedWithName}).`
          : `Assigned #${newNumber} to ${pName} (swapped with ${result.swappedWithName}).`
        : lang === 'id'
        ? `Nomor punggung ${pName} diperbarui menjadi #${newNumber}.`
        : `${pName}'s shirt number updated to #${newNumber}.`,
    );
  };

  const handleResolveStarNumberRequest = (
    playerId: string,
    requestedNumber: number,
    grantToStar: boolean,
  ): { assignedNumber: number; messageId: string; messageEn: string } => {
    let outcome = {
      assignedNumber: requestedNumber,
      messageId: 'Nomor punggung diperbarui.',
      messageEn: 'Squad number updated.',
    };
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      outcome = applyStarSigningNumberDecision(next, next.userClubId, playerId, requestedNumber, grantToStar);
      return next;
    });
    showToast(lang === 'id' ? outcome.messageId : outcome.messageEn);
    return outcome;
  };

  const handleAutoAssignSquadNumbers = () => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      autoAssignClubShirtNumbers(next, next.userClubId);
      return next;
    });
    showToast(
      lang === 'id'
        ? 'Nomor punggung realistis (1–11 inti, 12–31 senior, 32–99 akademi) berhasil diatur otomatis!'
        : 'Realistic squad numbers (1–11 starters, 12–31 senior, 32–99 academy) auto-assigned!',
    );
  };

  const handleRenewPlayerContract = (
    playerId: string,
    offer: ContractRenewalProposal,
  ): ContractRenewalResult => {
    if (!career) {
      return {
        decision: 'REJECT',
        messageId: 'Karir belum dimuat.',
        messageEn: 'Career not loaded.',
      };
    }
    const player = career.players[playerId];
    const club = career.clubs[career.userClubId];
    if (!player || !club || player.clubId !== club.id) {
      return {
        decision: 'REJECT',
        messageId: 'Pemain tidak ditemukan di skuad klub Anda.',
        messageEn: 'Player not found in your squad.',
      };
    }
    const result = evaluateContractRenewalOffer(player, club, career, offer);
    if (result.decision === 'ACCEPT') {
      updateCareer((prev) => {
        const next: CareerState = fastCloneCareer(prev);
        const p = next.players[playerId];
        const c = next.clubs[next.userClubId];
        if (!p || !c) return prev;
        p.wageWeekly = offer.wageWeekly;
        p.contractYears = offer.contractYears;
        p.squadRole = offer.squadRole;
        p.releaseClause = offer.releaseClause;
        p.lastContractRenewalSeason = next.season;
        p.morale = Math.min(100, p.morale + 8);
        p.managerTrust = Math.min(100, (p.managerTrust ?? 68) + 6);
        p.marketValue = calculateMarketValue(p.ca, p.dynamicPa, p.age, c.tier, p.contractYears);
        next.inbox.unshift({
          id: `msg_renew_${p.id}_${Date.now()}`,
          date: next.currentDate,
          read: false,
          category: 'Transfer',
          titleId: `Kontrak Baru Ditandatangani: ${p.name}`,
          titleEn: `New Contract Signed: ${p.name}`,
          bodyId: result.messageId,
          bodyEn: result.messageEn,
        });
        return next;
      });
      showToast(lang === 'id' ? result.messageId : result.messageEn);
    }
    return result;
  };

  const handleOfferPlayerToClubs = (
    playerId: string,
    askingPrice: number,
    dealType: 'PERMANENT' | 'LOAN',
  ): OfferToClubsResult => {
    if (!career || !career.players[playerId]) {
      return {
        ok: false,
        offersGenerated: 0,
        buyingClubNames: [],
        messageId: 'Karir belum dimuat.',
        messageEn: 'Career not loaded.',
      };
    }
    // Lightweight shallow-slice copy (avoids cloning 11,000+ players synchronously on mobile!)
    const draft: CareerState = {
      ...career,
      players: {
        ...career.players,
        [playerId]: { ...career.players[playerId] },
      },
      incomingOffers: [...(career.incomingOffers ?? [])],
      inbox: [...career.inbox],
    };
    const res = offerPlayerToClubs(draft, playerId, askingPrice, dealType);
    if (res.ok) {
      updateCareer(() => draft);
      showToast(lang === 'id' ? res.messageId : res.messageEn);
    }
    return res;
  };

  const handleApplyBestXI = (pairs: Array<{ slotIndex: number; playerId: string }>) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const c = next.clubs[next.userClubId];
      const bySlot = new Map(pairs.map((p) => [p.slotIndex, p.playerId]));
      const used = new Set<string>();
      c.tactics.slots = c.tactics.slots.map((slot) => {
        const pid = bySlot.get(slot.slotIndex) ?? slot.playerId;
        if (pid) used.add(pid);
        return { ...slot, playerId: pid };
      });
      const bench = Object.values(next.players)
        .filter((p) => p.clubId === c.id && !p.isAcademy && !used.has(p.id) && p.injuryDays === 0)
        .sort((a, b) => b.ca - a.ca)
        .slice(0, 7)
        .map((p) => p.id);
      c.tactics.benchIds = bench;
      return next;
    });
    showToast(
      lang === 'id'
        ? 'Best XI berhasil diterapkan ke susunan taktik utama!'
        : 'Best XI applied to your starting tactical lineup!',
    );
  };

  const handleOpenMatchAnalytics = (matchId: string) => {
    setAnalyticsMatchId(matchId);
    setActiveTab('analytics');
  };

  // --- Medical Center Handlers ---
  const handleRestPlayer = (playerId: string, days: number) => {
    updateCareer((prev) =>
      patchPlayer(prev, playerId, (p) => ({
        ...p,
        restDaysRemaining: Math.max(p.restDaysRemaining ?? 0, days),
        fitness: Math.min(100, p.fitness + 4),
      })),
    );
    const pName = career?.players[playerId]?.name ?? '';
    showToast(
      lang === 'id'
        ? `${pName} diistirahatkan dari latihan selama ${days} hari.`
        : `${pName} rested from training for ${days} days.`,
    );
  };

  const handleSetPlayerIntensity = (
    playerId: string,
    intensity: 'Rest' | 'Half' | 'Normal' | 'Double',
  ) => {
    updateCareer((prev) =>
      patchPlayer(prev, playerId, (p) => ({
        ...p,
        individualIntensity: intensity,
      })),
    );
  };

  const handleApplyTreatment = (
    playerId: string,
    mode: 'Standard' | 'Specialist' | 'Injection',
  ) => {
    if (!career) return;
    const res = applyMedicalTreatment(career, playerId, mode);
    if (res.ok) {
      updateCareer(() => res.career);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
  };

  // --- Upgraded Scout Center Handlers ---
  const handleCreateFocus = (
    focusInput: Omit<RecruitmentFocus, 'id' | 'createdDate' | 'matchedPlayerIds'>,
  ) => {
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const newFocus: RecruitmentFocus = {
        ...focusInput,
        id: `focus_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        createdDate: next.currentDate,
        matchedPlayerIds: [],
      };
      newFocus.matchedPlayerIds = evaluateRecruitmentFocus(newFocus, next);
      next.recruitmentFocuses = [newFocus, ...(next.recruitmentFocuses ?? [])];
      return next;
    });
    showToast(
      lang === 'id'
        ? `Fokus Rekrutmen "${focusInput.name}" berhasil diluncurkan!`
        : `Recruitment Focus "${focusInput.name}" launched!`,
    );
  };

  const handleToggleFocusActive = (focusId: string) => {
    updateCareer((prev) => ({
      ...prev,
      recruitmentFocuses: (prev.recruitmentFocuses ?? []).map((f) =>
        f.id === focusId ? { ...f, active: !f.active } : f,
      ),
    }));
  };

  const handleDeleteFocus = (focusId: string) => {
    updateCareer((prev) => ({
      ...prev,
      recruitmentFocuses: (prev.recruitmentFocuses ?? []).filter((f) => f.id !== focusId),
    }));
  };

  const handleChangeScoutingPackage = (tier: ScoutingPackageTier) => {
    const meta = getScoutingPackageMeta(tier);
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      next.scoutingPackage = tier;
      next.recruitmentFocuses = (next.recruitmentFocuses ?? []).map((f) =>
        f.active ? { ...f, matchedPlayerIds: evaluateRecruitmentFocus(f, next) } : f,
      );
      return next;
    });
    showToast(
      lang === 'id'
        ? `Paket scouting diubah ke ${meta.nameId}.`
        : `Scouting package switched to ${meta.nameEn}.`,
    );
  };

  const handleAssignRegionalScout = (regionKey: ScoutRegionKey) => {
    const regMeta = SCOUT_REGIONS_META.find((r) => r.key === regionKey);
    if (!regMeta || !career) return;
    const club = career.clubs[career.userClubId];
    if (club.finances.balance < regMeta.assignCost) {
      showToast(
        lang === 'id' ? 'Kas klub tidak cukup untuk mengirim scout regional.' : 'Insufficient balance to send regional scout.',
      );
      return;
    }
    const chiefScout = Object.values(career.staff).find(
      (s) => s.clubId === career.userClubId && s.role === 'ChiefScout',
    );
    updateCareer((prev) => {
      const next: CareerState = fastCloneCareer(prev);
      const c = next.clubs[next.userClubId];
      c.finances.balance -= regMeta.assignCost;
      c.finances.ledger.unshift({
        id: `led_rscout_${regionKey}_${next.currentDate}`,
        date: next.currentDate,
        category: 'Scouting',
        descriptionId: `Ekspedisi scout regional ke ${regMeta.labelId}`,
        descriptionEn: `Regional scouting expedition to ${regMeta.labelEn}`,
        amount: -regMeta.assignCost,
      });
      next.regionalScoutAssignments = [
        ...(next.regionalScoutAssignments ?? []).filter((a) => a.regionKey !== regionKey),
        {
          id: `ra_${regionKey}_${Date.now()}`,
          regionKey,
          scoutName: chiefScout?.name ?? 'Tim Pemandu Bakat',
          daysRemaining: regMeta.assignDays,
          totalDays: regMeta.assignDays,
          knowledgeGain: 18,
        },
      ];
      return next;
    });
    showToast(
      lang === 'id'
        ? `Scout dikirim ke ${regMeta.labelId} (${regMeta.assignDays} hari).`
        : `Scout dispatched to ${regMeta.labelEn} (${regMeta.assignDays} days).`,
    );
  };

  const handleSetShortlistPriority = (playerId: string, priority: ShortlistPriority) => {
    updateCareer((prev) => ({
      ...prev,
      shortlistMeta: {
        ...(prev.shortlistMeta ?? {}),
        [playerId]: {
          priority,
          addedDate: prev.shortlistMeta?.[playerId]?.addedDate ?? prev.currentDate,
        },
      },
    }));
  };

  // --- Board Room Handler ---
  const handleSubmitBoardRequest = (
    category: BoardRequestCategory,
    argument: BoardRequestArgument,
  ) => {
    if (!career) {
      return { approved: false, responseId: '', responseEn: '' };
    }
    const res = evaluateAndApplyBoardRequest(career, category, argument);
    updateCareer(() => res.career);
    showToast(lang === 'id' ? res.record.responseId : res.record.responseEn);
    return {
      approved: res.approved,
      responseId: res.record.responseId,
      responseEn: res.record.responseEn,
    };
  };

  // --- Garuda Touchline 2.0 Handlers (Opposition Instructions, Job Centre, Bosman, Release Clause, Cloud Save) ---
  const handleUpdateOppositionInstructions = (oi: Record<string, OppositionInstruction>) => {
    updateCareer((prev) => ({
      ...prev,
      oppositionInstructions: oi,
    }));
  };

  const handleUpdateClubOppositionInstructions = (map: OppositionInstructionsMap) => {
    updateCareer((prev) => {
      const club = prev.clubs[prev.userClubId];
      if (!club) return prev;
      const syncedEngineMap: Record<string, OppositionInstruction> = {};
      Object.entries(map).forEach(([playerId, rule]) => {
        if (
          rule.tightMarking ||
          rule.triggerPress ||
          rule.tackling !== 'Normal' ||
          rule.showOntoFoot !== 'None'
        ) {
          syncedEngineMap[playerId] = {
            playerId,
            tightMarking: rule.tightMarking,
            triggerPress: rule.triggerPress,
            tackleHarder: rule.tackling === 'Hard',
            tackling: rule.tackling,
            showOntoFoot: rule.showOntoFoot,
          };
        }
      });
      return {
        ...prev,
        oppositionInstructions: syncedEngineMap,
        clubs: {
          ...prev.clubs,
          [prev.userClubId]: {
            ...club,
            oppositionInstructions: map,
          },
        },
      };
    });
  };

  const handleApplyJobVacancy = (vacancyId: string) => {
    if (!career) {
      return { accepted: false, messageId: '', messageEn: '' };
    }
    const res = applyForJobVacancy(career, vacancyId);
    updateCareer(() => res.career);
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return {
      accepted: res.accepted,
      messageId: res.messageId,
      messageEn: res.messageEn,
    };
  };

  const handleSwitchClub = (clubId: string) => {
    if (!career) return;
    const nextClub = career.clubs[clubId];
    if (!nextClub) return;
    updateCareer((prev) => switchUserToClub(prev, clubId));
    setActiveTab('hub');
    showToast(
      lang === 'id'
        ? `Resmi hijrah! Anda sekarang melatih ${nextClub.name}.`
        : `Official move! You are now the Head Coach of ${nextClub.name}.`,
    );
  };

  const handleSignBosman = (playerId: string) => {
    if (!career) {
      return { ok: false, messageId: '', messageEn: '' };
    }
    const res = signBosmanPreContract(career, playerId);
    if (res.ok) {
      const p = res.career.players[playerId];
      const otherClub = p?.clubId ? res.career.clubs[p.clubId] : null;
      const withSocial: CareerState = p
        ? {
            ...res.career,
            socialMedia: generateTransferSocialPosts(res.career, {
              kind: 'BOSMAN',
              player: p,
              otherClub,
              fee: 0,
            }),
          }
        : res.career;
      updateCareer(() => withSocial);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleTriggerReleaseClause = (playerId: string) => {
    if (!career) {
      return { ok: false, messageId: '', messageEn: '' };
    }
    const prevClubId = career.players[playerId]?.clubId;
    const prevClub = prevClubId ? career.clubs[prevClubId] : null;
    const clauseFee = career.players[playerId]?.releaseClause ?? 0;
    const res = triggerReleaseClauseTransfer(career, playerId);
    if (res.ok) {
      const p = res.career.players[playerId];
      const withSocial: CareerState = p
        ? {
            ...res.career,
            socialMedia: generateTransferSocialPosts(res.career, {
              kind: 'RELEASE_CLAUSE',
              player: p,
              otherClub: prevClub,
              fee: clauseFee,
            }),
          }
        : res.career;
      updateCareer(() => withSocial);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleSelectNavTab = (tab: ActiveNavTab, targetSection?: string | null) => {
    setActiveTab(tab === 'social' ? 'hub' : tab);
    setFocusTarget(targetSection ?? null);
  };

  const handleLoadCloudCareer = (cloudCareer: CareerState) => {
    const normalized = hydrateCareerToV3(normalizeCareerState(cloudCareer));
    setCareer(normalized);
    setActiveTab('hub');
    setCloudModalOpen(false);
    void persistCareer(normalized);
    showToast(
      lang === 'id'
        ? `Karier Cloud (${normalized.clubs[normalized.userClubId]?.name ?? ''}) berhasil dimuat!`
        : `Cloud Career (${normalized.clubs[normalized.userClubId]?.name ?? ''}) loaded!`,
    );
  };

  const matchdayCareer = useMemo(() => {
    if (!career || activeTab !== 'matchday') return career;
    const nextFix = getUserNextFixture(career);
    if (!nextFix) return career;
    const oppId =
      nextFix.homeClubId === career.userClubId ? nextFix.awayClubId : nextFix.homeClubId;
    const oppClub = career.clubs[oppId];
    if (!oppClub) return career;
    const validatedOpp = ensureValidMatchdayLineup(oppClub, career.players, {
      seedHint: `${nextFix.id}_opp`,
    });
    if (!validatedOpp.repaired) return career;
    return {
      ...career,
      clubs: {
        ...career.clubs,
        [oppId]: validatedOpp.club,
      },
      players: validatedOpp.playersMap,
    };
  }, [career, activeTab]);

  if (!career) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden">
        {preGameScreen === 'TITLE' ? (
          <>
            <StartScreenView
              lang={lang}
              onChangeLang={setLang}
              currency={currency}
              onChangeCurrency={handleChangeCurrency}
              savedCareers={savedCareers}
              onContinueCareer={handleLoadCareer}
              onStartNewCareerWizard={() => setPreGameScreen('NEW_CAREER')}
              onLoadCareer={handleLoadCareer}
              onDeleteCareer={handleDeleteCareer}
              onImportCareer={handleImportCareer}
              onOpenCloudSave={() => setCloudModalOpen(true)}
              onOpenDatabaseManager={() => setDbModalOpen(true)}
              cloudUserName={firebaseUser?.displayName ?? firebaseUser?.email ?? null}
              onReplayIntro={() => setShowSplashIntro(true)}
              isLoadingCareer={isLoadingCareer}
              loadingCareerId={loadingCareerId}
            />
            {showSplashIntro && (
              <CinematicSplashIntro
                lang={lang}
                onComplete={() => setShowSplashIntro(false)}
              />
            )}
          </>
        ) : (
          <Suspense
            fallback={
              <div className="flex min-h-screen items-center justify-center bg-[#060B14] text-emerald-400">
                <Loader2 className="h-7 w-7 animate-spin" />
              </div>
            }
          >
            <NewCareerView
              lang={lang}
              onChangeLang={setLang}
              currency={currency}
              onChangeCurrency={handleChangeCurrency}
              savedCareers={savedCareers}
              onStartNewCareer={handleStartNewCareer}
              onLoadCareer={handleLoadCareer}
              onDeleteCareer={handleDeleteCareer}
              onImportCareer={handleImportCareer}
              onBackToTitle={() => setPreGameScreen('TITLE')}
              onOpenDatabaseManager={(tab) => {
                setDbModalInitialTab(tab);
                setDbModalOpen(true);
              }}
            />
          </Suspense>
        )}
        {isLoadingCareer && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#060B14]/82 px-4 backdrop-blur-md"
            role="status"
            aria-live="polite"
          >
            <div className="flex w-full max-w-xs flex-col items-center gap-3.5 rounded-2xl border border-emerald-500/35 bg-[#0B1221]/95 px-6 py-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.65)]">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-400">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <div className="space-y-1">
                <div className="font-display text-sm font-extrabold uppercase tracking-[0.08em] text-white">
                  {lang === 'id' ? 'Memuat Skuad & Jadwal...' : 'Loading Squad & Fixtures...'}
                </div>
                {loadingCareerClubName && (
                  <div className="truncate text-xs font-medium text-emerald-300">
                    {loadingCareerClubName}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        {cloudModalOpen && (
          <Suspense fallback={null}>
            <CloudSaveModal
              open={cloudModalOpen}
              user={firebaseUser}
              career={null}
              lang={lang}
              onClose={() => setCloudModalOpen(false)}
              onCareerLoaded={handleLoadCloudCareer}
            />
          </Suspense>
        )}
        {dbModalOpen && (
          <Suspense fallback={null}>
            <DatabaseManagerModal
              open={dbModalOpen}
              initialTab={dbModalInitialTab}
              onClose={() => {
                setDbModalOpen(false);
                setDbModalInitialTab(undefined);
              }}
              lang={lang}
              career={null}
            />
          </Suspense>
        )}
      </div>
    );
  }

  const handleBookTrainingCamp = (packageId: TrainingCampTier): { errorId?: string; errorEn?: string } => {
    if (!career) return {};
    const res = bookTrainingCamp(career, packageId);
    if (res.errorId || res.errorEn) {
      return { errorId: res.errorId, errorEn: res.errorEn };
    }
    setCareer(res.career);
    void persistCareer(res.career);
    return {};
  };

  const handleScheduleFriendly = (
    opponentClubId: string,
    date: string,
    isUserHome: boolean,
  ): { errorId?: string; errorEn?: string } => {
    if (!career) return {};
    const res = scheduleFriendlyMatch(career, opponentClubId, date, isUserHome);
    if (res.errorId || res.errorEn) {
      return { errorId: res.errorId, errorEn: res.errorEn };
    }
    setCareer(res.career);
    void persistCareer(res.career);
    return {};
  };

  const handleCancelFriendly = (friendlyId: string) => {
    updateCareer((prev) => cancelFriendlyMatch(prev, friendlyId));
  };

  const handleSetPreSeasonFocus = (focus: PreSeasonFocus) => {
    updateCareer((prev) => setPreSeasonFocus(prev, focus));
  };

  const handleAcceptPreSeasonInvitation = (invitationId: string): { errorId?: string; errorEn?: string } => {
    if (!career) return {};
    const res = acceptPreSeasonInvitation(career, invitationId);
    if (res.errorId || res.errorEn) {
      return { errorId: res.errorId, errorEn: res.errorEn };
    }
    setCareer(res.career);
    void persistCareer(res.career);
    showToast(
      lang === 'id'
        ? 'Undangan turnamen pramusim diterima! Jadwal resmi ditambahkan.'
        : 'Pre-season tournament invitation accepted! Fixtures added to schedule.',
    );
    return {};
  };

  const handleDeclinePreSeasonInvitations = () => {
    updateCareer((prev) => declinePreSeasonInvitations(prev));
    showToast(
      lang === 'id'
        ? 'Undangan turnamen ditolak. Anda kini fokus penuh pada uji coba pilihan sendiri.'
        : 'Tournament invitations declined. You can focus entirely on custom friendlies.',
    );
  };

  const handleAutoArrangeFriendlies = (): { scheduledCount?: number; errorId?: string; errorEn?: string } => {
    if (!career) return {};
    const res = autoArrangeAssistantFriendlies(career);
    if (res.errorId || res.errorEn) {
      return { errorId: res.errorId, errorEn: res.errorEn };
    }
    setCareer(res.career);
    void persistCareer(res.career);
    showToast(
      lang === 'id'
        ? `Asisten menjadwalkan ${res.scheduledCount} laga uji coba progresif pramusim.`
        : `Assistant arranged ${res.scheduledCount} progressive pre-season friendlies.`,
    );
    return { scheduledCount: res.scheduledCount };
  };

  const handleInviteTrialist = (playerId: string): { errorId?: string; errorEn?: string } => {
    if (!career) return {};
    const res = invitePreSeasonTrialist(career, playerId);
    if (res.errorId || res.errorEn) {
      return { errorId: res.errorId, errorEn: res.errorEn };
    }
    setCareer(res.career);
    void persistCareer(res.career);
    const pName = career.players[playerId]?.name ?? 'Pemain';
    showToast(
      lang === 'id'
        ? `${pName} bergabung sebagai Trialist 14 hari (€0 gaji).`
        : `${pName} joined on a 14-day €0-wage pre-season trial.`,
    );
    return {};
  };

  const handleReleaseTrialist = (playerId: string) => {
    updateCareer((prev) => releasePreSeasonTrialist(prev, playerId));
  };

  const handleToggleAcademyCallUp = (playerId: string) => {
    updateCareer((prev) => toggleAcademyPreSeasonCallUp(prev, playerId));
  };

  const handleSignSponsorOffer = (offerId: string, forceEarlyBreak = false) => {
    if (!career) {
      return {
        ok: false,
        messageId: 'Karier tidak aktif.',
        messageEn: 'No active career.',
      };
    }
    const res = signSponsorOffer(career, offerId, forceEarlyBreak);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career);
    }
    return {
      ok: res.ok,
      requiresConfirmation: res.requiresConfirmation,
      messageId: res.messageId,
      messageEn: res.messageEn,
    };
  };

  // --- Global Name Sync & Validation Handler ---
  const handleSanitizeLegacyNames = () => {
    const res = sanitizeLegacyCareerPlayerNames(career);
    setCareer(res.career);
    void persistCareer(res.career, { immediateCloud: true });
    const messageId =
      res.renamedCount > 0
        ? `${res.renamedCount} nama pemain tidak cocok/duplikat berhasil diselaraskan dengan Bank Nama Global (${res.mismatchedCount} lintas negara, ${res.dedupedCount} duplikat).`
        : 'Seluruh nama pemain pada save karier ini sudah sesuai kebangsaan dan unik!';
    const messageEn =
      res.renamedCount > 0
        ? `${res.renamedCount} mismatched/duplicate player names aligned with the Global Name Bank (${res.mismatchedCount} nationality mismatches, ${res.dedupedCount} duplicates).`
        : 'All player names in this career save already match their nationalities and are unique!';
    showToast(lang === 'id' ? messageId : messageEn);
    return { renamedCount: res.renamedCount, messageId, messageEn };
  };

  const handleCompleteYouthLiveMatch = (result: {
    homeGoals: number;
    awayGoals: number;
    scorers: Array<{ playerId: string; playerName: string; clubId: string; minute: number }>;
    penaltyWinnerId?: string;
    userManaged: boolean;
    motm?: { playerId: string; playerName: string; rating: number };
  }) => {
    if (!activeYouthLiveMatch) return;
    const { compId, match, isGlobalYouth } = activeYouthLiveMatch;
    updateCareer((prev) => {
      if (isGlobalYouth) {
        return applyGlobalYouthMatchResult(
          prev,
          match.id,
          result.homeGoals,
          result.awayGoals,
          result.scorers,
          result.motm,
        );
      }
      const next: CareerState = fastCloneCareer(prev);
      const comp =
        compId === 'EPA_U20'
          ? next.youthCompetitions?.epaU20
          : compId === 'EPA_U18'
          ? next.youthCompetitions?.epaU18
          : next.youthCompetitions?.soeratinU17;
      if (!comp) return prev;
      const target = comp.matches.find((m) => m.id === match.id);
      if (!target || target.played) return prev;
      const penHome = result.penaltyWinnerId
        ? result.penaltyWinnerId === target.homeClubId
          ? 5
          : 4
        : undefined;
      const penAway = result.penaltyWinnerId
        ? result.penaltyWinnerId === target.awayClubId
          ? 5
          : 4
        : undefined;
      applyYouthMatchResultToCareer(next, target, result.homeGoals, result.awayGoals, result.scorers, {
        userManaged: result.userManaged,
        penHome,
        penAway,
      });
      return next;
    });
    const homeName = career.clubs[match.homeClubId]?.shortName ?? 'HOME';
    const awayName = career.clubs[match.awayClubId]?.shortName ?? 'AWAY';
    showToast(
      lang === 'id'
        ? `Laga Akademi U-19 selesai: ${homeName} ${result.homeGoals}-${result.awayGoals} ${awayName}`
        : `U-19 Academy FT: ${homeName} ${result.homeGoals}-${result.awayGoals} ${awayName}`,
    );
    setActiveYouthLiveMatch(null);
  };

  // Living Academy Interactive Handlers
  const handleAssignMentor = (mentorId: string, menteeId: string) => {
    if (!career) return;
    const next = assignAcademyMentor(career, mentorId, menteeId);
    if (next === career) {
      showToast(
        lang === 'id'
          ? 'Batas mentoring tercapai: maks. 3 grup mentoring (senior ≥27 th) & maks. 2 pemain muda (≤20 th) per mentor.'
          : 'Mentoring limit reached: max 3 groups (senior age 27+) & up to 2 youth mentees (≤20) per mentor.',
      );
      return;
    }
    const mentor = career.players[mentorId];
    const mentee = career.players[menteeId];
    setCareer(next);
    void persistCareer(next);
    showToast(
      lang === 'id'
        ? `Mentoring aktif: ${mentor?.name ?? 'Senior'} membimbing ${mentee?.name ?? 'Prospek'}.`
        : `Mentoring active: ${mentor?.name ?? 'Senior'} is now mentoring ${mentee?.name ?? 'Prospect'}.`,
    );
  };

  const handleRemoveMentor = (menteeId: string) => {
    updateCareer((prev) => removeAcademyMentor(prev, menteeId));
  };

  const handleSetAcademyRoleTarget = (playerId: string, roleTarget: string) => {
    updateCareer((prev) =>
      setAcademyRoleTarget(prev, playerId, (roleTarget || null) as PlayerRole | null),
    );
  };

  const handleToggleFastTrack = (playerId: string) => {
    const next = toggleFastTrackSenior(career, playerId);
    const p = next.players[playerId];
    setCareer(next);
    void persistCareer(next);
    if (p) {
      showToast(
        p.fastTrackSenior
          ? lang === 'id'
            ? `${p.name} masuk jalur Fast-Track dan kini tersedia di Taktik & Matchday Tim Utama.`
            : `${p.name} Fast-Tracked! Now eligible for First-Team Tactics & Matchday.`
          : lang === 'id'
          ? `${p.name} kembali fokus penuh ke skuad U-19.`
          : `${p.name} returned to full U-19 academy focus.`,
      );
    }
  };

  const handleLoanAcademyToDiv2 = (playerId: string) => {
    const res = sendAcademyPlayerToDiv2Loan(career, playerId);
    if (res.destinationClubName) {
      setCareer(res.career);
      void persistCareer(res.career);
      showToast(
        lang === 'id'
          ? `Pinjaman Kasta 2 selesai: dipinjamkan ke ${res.destinationClubName} (${res.leagueLabel ?? 'Div 2'}).`
          : `Development loan agreed: sent to ${res.destinationClubName} (${res.leagueLabel ?? 'Div 2'}).`,
      );
    } else {
      showToast(
        lang === 'id'
          ? 'Belum ada klub tujuan peminjaman Kasta 2 yang tersedia saat ini.'
          : 'No eligible Tier 2 loan destination club available right now.',
      );
    }
  };

  const handleRecallAcademyLoan = (playerId: string) => {
    const p = career.players[playerId];
    const next = recallAcademyDevLoan(career, playerId);
    if (next !== career) {
      setCareer(next);
      void persistCareer(next);
      showToast(
        lang === 'id'
          ? `${p?.name ?? 'Pemain'} dipanggil pulang dari masa peminjaman Kasta 2.`
          : `${p?.name ?? 'Player'} recalled from Tier 2 development loan.`,
      );
    }
  };

  const handleRunYouthIntakeTrial = () => {
    updateCareer((prev) => simulateYouthIntakeTrialMatch(prev));
    showToast(
      lang === 'id'
        ? 'Laga uji coba Youth Intake U-18 selesai! Rating & rekomendasi Kepala Akademi kini tersedia.'
        : 'Youth Intake U-18 trial match completed! Ratings & Head of Youth recommendations are ready.',
    );
  };

  const handleSignYouthTrialist = (trialistId: string) => {
    const res = signYouthIntakeTrialist(career, trialistId);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
  };

  const handleReleaseYouthTrialist = (trialistId: string) => {
    updateCareer((prev) => releaseYouthIntakeTrialist(prev, trialistId));
  };

  const handleSignAllRecommendedTrialists = () => {
    let working = career;
    let signedCount = 0;
    const recIds = (working.youthIntake?.trialists ?? [])
      .filter((t) => t.status === 'PENDING' && t.recommended)
      .map((t) => t.id);
    for (const tid of recIds) {
      const res = signYouthIntakeTrialist(working, tid);
      if (res.ok) {
        working = res.career;
        signedCount++;
      }
    }
    if (signedCount > 0) {
      setCareer(working);
      void persistCareer(working);
      showToast(
        lang === 'id'
          ? `${signedCount} talenta rekomendasi Akademi resmi dikontrak ke skuad muda!`
          : `${signedCount} recommended Academy prospects signed to your youth squad!`,
      );
    }
  };

  const handleUpdateYouthSquadPolicy = (mode: 'MIRROR_SENIOR' | 'ATTACKING_433' | 'BALANCED_4231') => {
    updateCareer((prev) => ({
      ...prev,
      youthTacticsMode: mode,
    }));
    showToast(
      lang === 'id'
        ? `Kebijakan taktik EPA Akademi diubah ke ${mode.replace('_', ' ')}.`
        : `Academy EPA tactical policy set to ${mode.replace('_', ' ')}.`,
    );
  };

  const handleCreatePlayerPromise = (playerId: string, type: PlayerPromiseType) => {
    const res = createPlayerPromise30(career, playerId, type);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleAcceptDeadlineOffer = (offerId: string) => {
    const offer = (career.deadlineDayOffers ?? []).find((o) => o.id === offerId && !o.resolved);
    if (!offer) {
      return { ok: false, messageId: 'Tawaran Deadline Day sudah kadaluarsa.', messageEn: 'Deadline Day offer expired.' };
    }
    const player = career.players[offer.playerId];
    if (!player || player.clubId === career.userClubId || !canExecutePlayerDeal(player, player.clubId, career)) {
      return {
        ok: false,
        messageId: 'Pemain sudah terikat kesepakatan transfer/pinjaman lain.',
        messageEn: 'Player is already committed to another transfer/loan deal.',
      };
    }
    const club = career.clubs[career.userClubId];
    const isLoan = offer.kind === 'EMERGENCY_LOAN';
    if (club.finances.transferBudget < offer.fee && club.finances.balance < offer.fee) {
      const msg = {
        ok: false,
        messageId: 'Dana transfer tidak cukup untuk menebus tawaran cepat ini.',
        messageEn: 'Insufficient transfer funds to complete this panic deal.',
      };
      showToast(lang === 'id' ? msg.messageId : msg.messageEn);
      return msg;
    }
    handleCompleteTransfer({
      playerId: player.id,
      fee: offer.fee,
      upfrontFee: offer.fee,
      installmentTotal: 0,
      installmentMonths: 0,
      wageWeekly: player.wageWeekly,
      contractYears: isLoan ? 1 : 3,
      isLoan,
      squadRole: 'ImportantPlayer',
      signingBonus: 0,
      agentFee: 0,
      releaseClause: isLoan ? 0 : Math.round(offer.fee * 2),
      wageSplitPct: isLoan ? offer.wageSplitPct ?? 65 : undefined,
      loanOptionBuy: isLoan ? offer.optionToBuyFee ?? Math.round(player.marketValue * 0.9) : undefined,
      canRecall: false,
    });
    updateCareer((prev) => ({
      ...prev,
      deadlineDayOffers: (prev.deadlineDayOffers ?? []).map((o) =>
        o.id === offerId ? { ...o, resolved: 'ACCEPTED' as const } : o,
      ),
    }));
    const okMsg = {
      ok: true,
      messageId: `RESMI DEADLINE DAY! ${player.name} bergabung ke ${club.name}.`,
      messageEn: `DEADLINE DAY DONE DEAL! ${player.name} joins ${club.name}.`,
    };
    showToast(lang === 'id' ? okMsg.messageId : okMsg.messageEn);
    return okMsg;
  };

  const handleDismissDeadlineOffer = (offerId: string) => {
    updateCareer((prev) => ({
      ...prev,
      deadlineDayOffers: (prev.deadlineDayOffers ?? []).map((o) =>
        o.id === offerId ? { ...o, resolved: 'DISMISSED' as const } : o,
      ),
    }));
  };

  const handleActivateLoanBuyOption = (loanId: string) => {
    const res = activateLoanBuyOption(career, loanId);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career, { immediateCloud: true });
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleRecallLoanPlayer = (loanId: string) => {
    const res = recallLoanedOutPlayer(career, loanId);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleExtendLoanPlayer = (loanId: string) => {
    const res = extendActiveLoanAgreement(career, loanId);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleTerminateLoan = (loanId: string) => {
    const res = terminateIncomingLoan(career, loanId);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleSendPlayerOutOnLoan = (
    playerId: string,
    destClubId: string,
    wageSplitPct: number,
    optionBuyFee: number,
  ) => {
    const res = sendOwnPlayerOutOnLoan(career, playerId, destClubId, wageSplitPct, optionBuyFee);
    if (res.ok) {
      setCareer(res.career);
      void persistCareer(res.career);
    }
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleAcceptProactiveOffer = (offerId: string) => {
    const offer = career.managerCareer?.proactiveJobOffers?.find((o) => o.id === offerId);
    const next = acceptProactiveJobOffer(career, offerId);
    setCareer(next);
    setActiveTab('hub');
    void persistCareer(next, { immediateCloud: true });
    if (offer) {
      showToast(
        lang === 'id'
          ? `Resmi menandatangani kontrak bersama ${offer.clubName}!`
          : `Officially signed contract as Head Coach of ${offer.clubName}!`,
      );
    }
  };

  const handleNegotiateProactiveOffer = (offerId: string) => {
    const res = negotiateProactiveJobOfferBudget(career, offerId);
    setCareer(res.career);
    void persistCareer(res.career);
    showToast(lang === 'id' ? res.messageId : res.messageEn);
    return { ok: res.ok, messageId: res.messageId, messageEn: res.messageEn };
  };

  const handleDeclineProactiveOffer = (offerId: string) => {
    const res = declineProactiveJobOffer(career, offerId);
    setCareer(res.career);
    void persistCareer(res.career);
    showToast(lang === 'id' ? res.messageId : res.messageEn);
  };

  const inspectedPlayer: Player | null = inspectedPlayerId ? career.players[inspectedPlayerId] ?? null : null;
  const negotiatingPlayer: Player | null = negotiatingPlayerId ? career.players[negotiatingPlayerId] ?? null : null;
  const userClub = career.clubs[career.userClubId];

  return (
    <>
      <AppShell
        career={career}
        lang={lang}
        currency={currency}
        activeTab={activeTab}
        onSelectTab={handleSelectNavTab}
        onChangeLang={setLang}
        onChangeCurrency={handleChangeCurrency}
        onPrimaryAction={handlePrimaryAction}
        onAdvanceOneDay={handleAdvanceOneDay}
        onAdvanceMultiDay={(targetDateISO) => handleContinueDay(targetDateISO)}
        onOpenNewsTicker={() => {
          handleSelectNavTab('inbox', 'inbox-urgent-section');
          setFocusInboxSignal((s) => s + 1);
        }}
        isAdvancing={isAdvancing}
        onOpenPressConference={() => setPressModalOpen(true)}
        onOpenSearch={() => setSearchModalOpen(true)}
        onOpenCloudSave={() => setCloudModalOpen(true)}
        onOpenDatabaseManager={() => setDbModalOpen(true)}
        cloudUserEmail={firebaseUser?.email ?? null}
        onSaveNow={handleSaveNow}
        onExportJson={handleExportJson}
        onResetToDb2027={handleResetToDb2027}
        onSanitizeLegacyNames={handleSanitizeLegacyNames}
        onExitToMenu={() => {
          void persistCareer(career, { immediateCloud: true });
          setCompareSlots([null, null]);
          setCompareModalOpen(false);
          setPreGameScreen('TITLE');
          setCareer(null);
        }}
        justSaved={justSaved}
        saveStatus={saveStatus}
        isMatchFullTime={activeTab === 'matchday' && isMatchFullTime}
      >
        {statusToast && (
          <div className="mb-2 flex shrink-0 items-center justify-between rounded-lg border border-[#38BDF8]/40 bg-[#0E1E38] px-3 py-1.5 text-xs font-medium text-sky-100 shadow-lg">
            <span>{statusToast}</span>
            <button
              type="button"
              onClick={() => setStatusToast(null)}
              className="ml-3 text-slate-400 transition-colors hover:text-white"
            >
              ×
            </button>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
        {(activeTab === 'hub' || activeTab === 'social') && (
          <DashboardHub
            career={career}
            lang={lang}
            onNavigate={handleSelectNavTab}
            onLaunchMatch={() => setActiveTab('matchday')}
            onContinueDay={() => handleContinueDay()}
            onOpenPressConference={() => setPressModalOpen(true)}
            onStartNextSeason={() => handleStartNextSeasonFlow(career, true)}
            onInspectPlayer={handleInspectPlayer}
            onInspectClub={(clubId) => setInspectedClubId(clubId)}
            onMarkInboxRead={handleMarkInboxRead}
            onUpdateTrainingSchedule={handleUpdateWeeklyTrainingSchedule}
            onExecuteStaffAdvice={handleExecuteStaffAdvice}
            onOpenMatchAnalytics={handleOpenMatchAnalytics}
            focusInboxSignal={focusInboxSignal}
            focusTarget={focusTarget}
            onClearFocusTarget={handleClearFocusTarget}
            onRespondIncomingOffer={handleRespondIncomingOffer}
            onAutoRegisterSquad={handleAutoRegisterSquad}
            onAcceptDeadlineOffer={handleAcceptDeadlineOffer}
            onDismissDeadlineOffer={handleDismissDeadlineOffer}
          />
        )}

        {activeTab === 'inbox' && (
          <Suspense fallback={<LazyViewFallback />}>
            <ActionableInboxPane
              career={career}
              lang={lang}
              onMarkInboxRead={handleMarkInboxRead}
              onInspectPlayer={handleInspectPlayer}
              onInspectClub={(clubId) => setInspectedClubId(clubId)}
              onUpdateTrainingSchedule={handleUpdateWeeklyTrainingSchedule}
              onExecuteStaffAdvice={handleExecuteStaffAdvice}
              onOpenMatchAnalytics={handleOpenMatchAnalytics}
              onStartNextSeason={() => handleStartNextSeasonFlow(career, true)}
              isSeasonComplete={isSeasonComplete(career)}
              onRespondIncomingOffer={handleRespondIncomingOffer}
              onAutoRegisterSquad={handleAutoRegisterSquad}
              onLaunchMatch={() => setActiveTab('matchday')}
              onOpenPressConference={() => setPressModalOpen(true)}
              onAcceptDeadlineOffer={handleAcceptDeadlineOffer}
              onDismissDeadlineOffer={handleDismissDeadlineOffer}
              onOpenTransfers={(target) => handleSelectNavTab('transfers', target)}
              onNavigate={handleSelectNavTab}
              focusTarget={focusTarget}
              onClearFocusTarget={handleClearFocusTarget}
            />
          </Suspense>
        )}

        {activeTab === 'calendar' && (
          <Suspense fallback={<LazyViewFallback />}>
            <CalendarView
              career={career}
              lang={lang}
              onAdvanceOneDay={handleAdvanceOneDay}
              onContinueToNextStop={() => handleContinueDay()}
              onProcessToDate={(iso) => handleContinueDay(iso)}
              onLaunchMatch={() => setActiveTab('matchday')}
              onInspectClub={(clubId) => setInspectedClubId(clubId)}
              onNavigate={handleSelectNavTab}
              onBookTrainingCamp={handleBookTrainingCamp}
              onScheduleFriendly={handleScheduleFriendly}
              onCancelFriendly={handleCancelFriendly}
              onSetPreSeasonFocus={handleSetPreSeasonFocus}
              onAcceptPreSeasonInvitation={handleAcceptPreSeasonInvitation}
              onDeclinePreSeasonInvitations={handleDeclinePreSeasonInvitations}
              onAutoArrangeFriendlies={handleAutoArrangeFriendlies}
              onInviteTrialist={handleInviteTrialist}
              onReleaseTrialist={handleReleaseTrialist}
              onToggleAcademyCallUp={handleToggleAcademyCallUp}
              onInspectPlayer={(p) => setInspectedPlayerId(p.id)}
              onStartNegotiation={(p) => setNegotiatingPlayerId(p.id)}
            />
          </Suspense>
        )}

        {activeTab === 'squad' && (
          <Suspense fallback={<LazyViewFallback />}>
            <SquadView
              career={career}
              lang={lang}
              onInspectPlayer={(p) => setInspectedPlayerId(p.id)}
              onHoldTeamMeeting={handleHoldTeamMeeting}
              onRunInteractiveMeeting={handleRunInteractiveMeeting}
              onResolveConcern={handleResolveConcern}
              onCreatePlayerPromise={handleCreatePlayerPromise}
              onUpdateCaptainOrder={handleUpdateCaptainOrder}
              onUpdateShirtNumber={handleUpdateShirtNumber}
              onAutoAssignSquadNumbers={handleAutoAssignSquadNumbers}
              onTidySeniorSquad={handleTidySeniorSquad}
              onApplyBestXI={handleApplyBestXI}
              onAutoRegisterSquad={handleAutoRegisterSquad}
              onTogglePlayerRegistration={handleTogglePlayerRegistration}
              compareIds={compareIds}
              onToggleCompare={handleToggleComparePlayer}
              onRenewContract={handleRenewPlayerContract}
              onNavigate={handleSelectNavTab}
              focusTarget={focusTarget}
              onClearFocusTarget={handleClearFocusTarget}
            />
          </Suspense>
        )}

        <Suspense fallback={<LazyViewFallback />}>
          {activeTab === 'board' && (
            <BoardView
              career={career}
              lang={lang}
              onSubmitBoardRequest={handleSubmitBoardRequest}
              onApplyJobVacancy={handleApplyJobVacancy}
              onSwitchClub={handleSwitchClub}
              onAcceptProactiveOffer={handleAcceptProactiveOffer}
              onNegotiateProactiveOffer={handleNegotiateProactiveOffer}
              onDeclineProactiveOffer={handleDeclineProactiveOffer}
              focusTarget={focusTarget}
              onClearFocusTarget={handleClearFocusTarget}
            />
          )}

          {activeTab === 'tactics' && (
            <TacticsView
              career={career}
              lang={lang}
              onUpdateTactics={handleUpdateTactics}
              onSwitchTacticSlot={handleSwitchTacticSlot}
              onUpdateOppositionInstructions={handleUpdateClubOppositionInstructions}
              onUpdateAutoSub={handleUpdateAutoSub}
              onUpdateSetPieces={handleUpdateSetPieces}
              onSaveCustomProfiles={handleSaveCustomProfiles}
              onUpdateTrainingPlan={handleUpdateTacticalTrainingPlan}
              onStartRoleTransition={handleStartRoleTransition}
              onInspectPlayer={(p) => handleInspectPlayer(p)}
              onNavigate={handleSelectNavTab}
            />
          )}

          {activeTab === 'medical' && (
            <MedicalCenterView
              career={career}
              lang={lang}
              onInspectPlayer={(p) => handleInspectPlayer(p, 'MEDICAL_TALK')}
              onNavigate={handleSelectNavTab}
              onRestPlayer={handleRestPlayer}
              onSetPlayerIntensity={handleSetPlayerIntensity}
              onApplyTreatment={handleApplyTreatment}
              onUpdateTeamTraining={handleUpdateTeamTraining}
              onUpdateAutoSub={handleUpdateAutoSub}
              focusTarget={focusTarget}
              onClearFocusTarget={handleClearFocusTarget}
            />
          )}

          {activeTab === 'matchday' && (
            <MatchdayView
              career={matchdayCareer ?? career}
              lang={lang}
              onMatchFinished={handleMatchFinished}
              onUpdateTactics={handleUpdateTactics}
              onUpdateAutoSub={handleUpdateAutoSub}
              onUpdateOppositionInstructions={handleUpdateOppositionInstructions}
              onSwitchTacticSlot={handleSwitchTacticSlot}
              onEditTactics={() => setActiveTab('tactics')}
              onInspectPlayer={(p) => setInspectedPlayerId(p.id)}
              onInspectClub={(clubId) => setInspectedClubId(clubId)}
              onMatchFullTimeActionChange={handleMatchFullTimeActionChange}
              onExecuteStaffBriefing={handleExecuteStaffBriefing}
              onDismissStaffBriefing={handleDismissStaffBriefing}
              onTeamTalkSocialReaction={(payload) => {
                setCareer((prev) => {
                  if (!prev) return prev;
                  return {
                    ...prev,
                    socialMedia: generateTeamTalkSocialPosts(prev, payload),
                  };
                });
              }}
            />
          )}

          {activeTab === 'staff' && (
            <StaffView
              career={career}
              lang={lang}
              onHireStaff={handleHireStaff}
              onUpdateManagerProfile={handleUpdateManagerProfile}
              onUpdateStaffMember={handleUpdateStaffMember}
              onUpdateStaffDelegation={handleUpdateStaffDelegation}
              onExecuteStaffBriefing={handleExecuteStaffBriefing}
              onDismissStaffBriefing={handleDismissStaffBriefing}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              career={career}
              lang={lang}
              initialMatchId={analyticsMatchId}
              onSaveAiReview={handleSaveAiReview}
              onSaveAiTimelineNotes={handleSaveAiTimelineNotes}
            />
          )}

          {(activeTab === 'scouting' || activeTab === 'transfers') && (
            <RecruitmentHubView
              career={career}
              lang={lang}
              initialTab={
                activeTab === 'scouting'
                  ? 'SCOUT'
                  : career.deadlineDayActive
                  ? 'NEGOTIATIONS'
                  : 'MARKET'
              }
              onInspectPlayer={(p) => setInspectedPlayerId(p.id)}
              onInspectClub={(clubId) => setInspectedClubId(clubId)}
              onStartNegotiation={(p, preferredDealType) => {
                setNegotiatingDealType(preferredDealType ?? 'PERMANENT');
                setNegotiatingPlayerId(p.id);
              }}
              onToggleShortlist={handleToggleShortlist}
              onToggleTransferList={handleToggleTransferList}
              onToggleLoanList={handleToggleLoanList}
              onScoutPlayer={handleScoutPlayer}
              onRecordAgentInquiry={handleRecordAgentInquiry}
              onCreateFocus={handleCreateFocus}
              onToggleFocusActive={handleToggleFocusActive}
              onDeleteFocus={handleDeleteFocus}
              onChangeScoutingPackage={handleChangeScoutingPackage}
              onAssignRegionalScout={handleAssignRegionalScout}
              onSetShortlistPriority={handleSetShortlistPriority}
              onRespondIncomingOffer={handleRespondIncomingOffer}
              onOfferToClubs={handleOfferPlayerToClubs}
              onDeadlineDayStep={handleDeadlineDayStep}
              onAcceptDeadlineOffer={handleAcceptDeadlineOffer}
              onDismissDeadlineOffer={handleDismissDeadlineOffer}
              onActivateLoanBuyOption={handleActivateLoanBuyOption}
              onRecallLoanPlayer={handleRecallLoanPlayer}
              onExtendLoanPlayer={handleExtendLoanPlayer}
              onSendPlayerOutOnLoan={handleSendPlayerOutOnLoan}
              onSignBosman={handleSignBosman}
              onTriggerReleaseClause={handleTriggerReleaseClause}
              onRenewContract={handleRenewPlayerContract}
              compareIds={compareIds}
              onToggleCompare={handleToggleComparePlayer}
              onOpenCompareModal={() => setCompareModalOpen(true)}
              onClearCompare={handleClearCompare}
              focusTarget={focusTarget}
              onClearFocusTarget={handleClearFocusTarget}
            />
          )}

          {activeTab === 'development' && (
            <DevelopmentView
              career={career}
              lang={lang}
              onNavigate={handleSelectNavTab}
              onUpgradeAcademyFacility={handleUpgradeAcademyFacility}
              onUpdateTeamTraining={handleUpdateTeamTraining}
              onSelectTrainingTemplate={handleSelectTrainingTemplate}
              onUpdateTrainingSlot={handleUpdateTrainingSlot}
              onUpdateUnitDrill={handleUpdateUnitDrill}
              onUpdatePlayerTraining={handleUpdateTrainingFocus}
              onUpdatePrimaryTrainingFocus={handleUpdatePrimaryTrainingFocus}
              onPromoteAcademy={handlePromoteAcademy}
              onInspectPlayer={(p) => handleInspectPlayer(p)}
              onRunYouthIntakeTrial={handleRunYouthIntakeTrial}
              onSignYouthTrialist={handleSignYouthTrialist}
              onReleaseYouthTrialist={handleReleaseYouthTrialist}
              onSignAllRecommendedTrialists={handleSignAllRecommendedTrialists}
              onUpdateYouthSquadPolicy={handleUpdateYouthSquadPolicy}
              onToggleReserveEligibility={(pid) => handleTogglePlayerFlag(pid, 'availableForReserves')}
              onTakeOverYouthMatch={(compId, match) => setActiveYouthLiveMatch({ compId, match })}
              onTakeOverGlobalYouthMatch={(match) =>
                setActiveYouthLiveMatch({ compId: 'EPA_U20', match, isGlobalYouth: true })
              }
              onAssignMentor={handleAssignMentor}
              onRemoveMentor={handleRemoveMentor}
              onSetAcademyRoleTarget={handleSetAcademyRoleTarget}
              onToggleFastTrack={handleToggleFastTrack}
              onLoanAcademyToDiv2={handleLoanAcademyToDiv2}
              onRecallAcademyLoan={handleRecallAcademyLoan}
              focusTarget={focusTarget}
              onClearFocusTarget={handleClearFocusTarget}
            />
          )}

          {activeTab === 'finances' && (
            <FinancesView
              career={career}
              lang={lang}
              onAdjustBudgets={handleAdjustBudgets}
              onUpdateTicketPrice={handleUpdateTicketPrice}
              onUpgradeFacility={handleUpgradeFacility}
              onSignSponsorOffer={handleSignSponsorOffer}
              focusTarget={focusTarget}
              onClearFocusTarget={handleClearFocusTarget}
            />
          )}

          {activeTab === 'competitions' && (
            <CompetitionsView
              career={career}
              lang={lang}
              onInspectPlayer={(p) => setInspectedPlayerId(p.id)}
              onInspectClub={(clubId) => setInspectedClubId(clubId)}
              onOpenMatchAnalytics={handleOpenMatchAnalytics}
              onTakeOverYouthMatch={(compId, match) => setActiveYouthLiveMatch({ compId, match })}
              onTakeOverGlobalYouthMatch={(match) =>
                setActiveYouthLiveMatch({ compId: 'EPA_U20', match, isGlobalYouth: true })
              }
              onNavigate={handleSelectNavTab}
              onReplaySeasonGala={(season, competitionId) =>
                setGalaModalState({ season, competitionId, showAdvanceSeasonButton: false })
              }
            />
          )}
        </Suspense>
        </div>
      </AppShell>

      {inspectedPlayer && (
        <Suspense fallback={null}>
          <PlayerModal
            key={`player-modal-${inspectedPlayer.id}-${inspectedPlayerInitialTab}`}
            player={inspectedPlayer}
            career={career}
            lang={lang}
            initialTab={inspectedPlayerInitialTab}
            onClose={() => {
              setInspectedPlayerId(null);
              setInspectedPlayerInitialTab('OVERVIEW');
            }}
            onToggleShortlist={handleToggleShortlist}
            onStartNegotiation={(p) => {
              setNegotiatingDealType('PERMANENT');
              setNegotiatingPlayerId(p.id);
            }}
            onUpdateTrainingFocus={handleUpdateTrainingFocus}
            onUpdatePrimaryTrainingFocus={handleUpdatePrimaryTrainingFocus}
            onToggleTransferList={handleToggleTransferList}
            onToggleLoanList={handleToggleLoanList}
            onReleasePlayer={handleReleasePlayer}
            onPromoteAcademy={handlePromoteAcademy}
            onInspectClub={(clubId) => {
              setInspectedPlayerId(null);
              setInspectedClubId(clubId);
            }}
            onScoutPlayer={handleScoutPlayer}
            onPlayerTalk={handlePlayerTalk}
            onPraisePlayer={handlePraisePlayer}
            onTogglePlayerFlag={handleTogglePlayerFlag}
            onSignBosman={handleSignBosman}
            onTriggerReleaseClause={handleTriggerReleaseClause}
            onRecallLoanPlayer={handleRecallLoanPlayer}
            onTerminateLoan={handleTerminateLoan}
            onComparePlayer={handleOpenCompareForPlayer}
            onRenewContract={handleRenewPlayerContract}
            onOfferToClubs={handleOfferPlayerToClubs}
            onUpdateShirtNumber={handleUpdateShirtNumber}
            onUpdateCaptainOrder={handleUpdateCaptainOrder}
            onCreatePlayerPromise={handleCreatePlayerPromise}
          />
        </Suspense>
      )}

      {inspectedClubId && (
        <Suspense fallback={null}>
          <ClubProfileModal
            key={`club-modal-${inspectedClubId}`}
            clubId={inspectedClubId}
            career={career}
            lang={lang}
            onClose={() => setInspectedClubId(null)}
            onSelectPlayer={(p) => {
              setInspectedClubId(null);
              setInspectedPlayerId(p.id);
            }}
            onScoutClub={handleScoutClub}
          />
        </Suspense>
      )}

      {galaModalState && career && (
        <SeasonGalaModal
          career={career}
          season={galaModalState.season}
          competitionId={galaModalState.competitionId}
          lang={lang}
          showAdvanceSeasonButton={galaModalState.showAdvanceSeasonButton}
          onClose={() => setGalaModalState(null)}
          onAdvanceSeason={() => handleStartNextSeasonFlow(career, true)}
          onInspectPlayer={(p) => {
            setGalaModalState(null);
            setInspectedPlayerId(p.id);
          }}
          onInspectClub={(clubId) => {
            setGalaModalState(null);
            setInspectedClubId(clubId);
          }}
          onOpenAwardsHub={() => handleSelectNavTab('competitions')}
        />
      )}

      {pressModalOpen && career.activePressConference && !career.activePressConference.completed && (
        <Suspense fallback={null}>
          <PressConferenceModal
            key="press-modal"
            session={career.activePressConference}
            career={career}
            clubName={userClub.name}
            lang={lang}
            onClose={() => setPressModalOpen(false)}
            onComplete={handleCompletePressConference}
          />
        </Suspense>
      )}

      {negotiatingPlayer && (
        <Suspense fallback={null}>
          <TransferNegotiationModal
            key={`negotiation-modal-${negotiatingPlayer.id}-${negotiatingDealType}`}
            player={negotiatingPlayer}
            career={career}
            lang={lang}
            initialDealType={negotiatingDealType}
            onClose={() => {
              setNegotiatingPlayerId(null);
              setNegotiatingDealType('PERMANENT');
            }}
            onCompleteTransfer={handleCompleteTransfer}
            onResolveStarNumberRequest={handleResolveStarNumberRequest}
            onSignBosman={handleSignBosman}
            onRecordAgentInquiry={handleRecordAgentInquiry}
          />
        </Suspense>
      )}

      {calendarProcessState.open && (
        <Suspense fallback={null}>
          <CalendarProcessingModal
            key="calendar-process-modal"
            career={career}
            lang={lang}
            targetDateISO={calendarProcessState.targetDateISO}
            onCommitCareer={handleCommitProcessedCareer}
            onClose={() => {
              setIsAdvancing(false);
              setCalendarProcessState({ open: false, targetDateISO: null });
            }}
            onError={(err) => {
              console.error('[AdvanceDay Error]', err);
              setIsAdvancing(false);
              setCalendarProcessState({ open: false, targetDateISO: null });
              showToast(
                lang === 'id'
                  ? 'Pemrosesan hari dihentikan aman karena kendala data. Progres terakhir tetap tersimpan.'
                  : 'Day processing stopped safely due to a data issue. Your latest progress was preserved.',
              );
            }}
            onGoToMatchday={() => setActiveTab('matchday')}
            onOpenPressConference={() => setPressModalOpen(true)}
            onGoToTransfers={() =>
              handleSelectNavTab(
                'transfers',
                career.deadlineDayActive ? 'deadline-day-section' : 'incoming-offers-section',
              )
            }
          />
        </Suspense>
      )}

      {searchModalOpen && (
        <Suspense fallback={null}>
          <GlobalSearchModal
            open={searchModalOpen}
            career={career}
            lang={lang}
            onClose={() => setSearchModalOpen(false)}
            onSelectPlayer={(p) => setInspectedPlayerId(p.id)}
            onSelectClub={(cid) => setInspectedClubId(cid)}
            onNavigate={(tab) => handleSelectNavTab(tab)}
            onOpenCloudSave={() => setCloudModalOpen(true)}
          />
        </Suspense>
      )}

      {cloudModalOpen && (
        <Suspense fallback={null}>
          <CloudSaveModal
            open={cloudModalOpen}
            user={firebaseUser}
            career={career}
            lang={lang}
            onClose={() => setCloudModalOpen(false)}
            onCareerLoaded={handleLoadCloudCareer}
          />
        </Suspense>
      )}

      {dbModalOpen && (
        <Suspense fallback={null}>
          <DatabaseManagerModal
            open={dbModalOpen}
            onClose={() => setDbModalOpen(false)}
            lang={lang}
            career={career}
            onCareerUpdated={(nextCareer, msg) => {
              setCareer(nextCareer);
              void persistCareer(nextCareer, { immediateCloud: true });
              setStatusToast(msg);
              setTimeout(() => setStatusToast(null), 4000);
            }}
          />
        </Suspense>
      )}

      <ScoutCompareDock
        career={career}
        lang={lang}
        compareSlots={compareSlots}
        modalOpen={compareModalOpen}
        onOpenModal={() => setCompareModalOpen(true)}
        onClear={handleClearCompare}
      />

      {compareModalOpen && (
        <Suspense fallback={null}>
          <ScoutCompareModal
            open={compareModalOpen}
            career={career}
            lang={lang}
            compareSlots={compareSlots}
            onClose={() => setCompareModalOpen(false)}
            onSetSlot={handleSetCompareSlot}
            onSwapSlots={handleSwapCompareSlots}
            onClearSlots={handleClearCompare}
            onInspectPlayer={(p) => setInspectedPlayerId(p.id)}
            onInspectClub={(cid) => setInspectedClubId(cid)}
            onToggleShortlist={handleToggleShortlist}
            onStartNegotiation={(p) => setNegotiatingPlayerId(p.id)}
            onScoutPlayer={handleScoutPlayer}
          />
        </Suspense>
      )}

      {activeYouthLiveMatch && (
        <Suspense fallback={null}>
          <YouthMatchLiveModal
            key={`youth-live-${activeYouthLiveMatch.match.id}`}
            career={career}
            compId={activeYouthLiveMatch.compId}
            match={activeYouthLiveMatch.match}
            lang={lang}
            customTitleId={activeYouthLiveMatch.isGlobalYouth ? career.globalYouthLeague?.nameId : undefined}
            customTitleEn={activeYouthLiveMatch.isGlobalYouth ? career.globalYouthLeague?.nameEn : undefined}
            onComplete={handleCompleteYouthLiveMatch}
            onClose={() => setActiveYouthLiveMatch(null)}
          />
        </Suspense>
      )}
    </>
  );
}
