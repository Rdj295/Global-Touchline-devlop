import React, { useMemo, useState } from 'react';
import {
  X,
  Sparkles,
  Star,
  ArrowUpRight,
  AlertCircle,
  RefreshCw,
  Eye,
  MessageSquare,
  Zap,
  ShieldAlert,
  Sliders,
  Trophy,
  Scale,
  BarChart3,
  TrendingUp,
  TrendingDown,
  FileSignature,
  HeartPulse,
  Send,
  CheckCircle2,
  XCircle,
  Crown,
  Ruler,
  Crosshair,
  Activity,
  Briefcase,
} from 'lucide-react';
import {
  AIScoutDossier,
  CareerState,
  InteractionTone,
  Language,
  Player,
  PlayerAttributes,
  PlayerRole,
  PlayerTalkTopic,
  PrimaryTrainingFocus,
  PlayerPromiseType,
  SquadRole,
  TrainingFocus,
} from '../types/game';
import { ROLE_SIMPLE_LABELS } from '../data/philosophies';
import {
  getAttributeSummaryForRole,
  getRankedRolesForPlayer,
  getRoleAttributeProfile,
  resolvePrimaryTrainingFocus,
} from '../engine/playerAttributesEngine';
import { ASIAN_LEAGUE_LABELS, eurToBase, formatAnnualWage, formatIDR, TIER_LABELS } from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';
import { PLAYER_TRAIT_META, SQUAD_ROLE_META } from '../data/visualAssets';
import { evaluatePlayerTalk, getPlayerScoutView } from '../engine/fmEngine';
import { computePlayingTimeStatus } from '../engine/seasonEngine';
import { getCompetitionLabel } from '../engine/awardsEngine';
import {
  getLoanRecallEligibility,
  getRetiredNumberInfo,
  isBosmanSixMonthEligible,
  MAX_SQUAD_NUMBER,
  validateClubShirtNumberAssignment,
} from '../engine/transferEngine';
import {
  analyzePlayerStrengthsWeaknesses,
  calculateContractRenewalExpectation,
  ContractRenewalProposal,
  ContractRenewalResult,
  evaluatePlayerRoleSuitability,
  generatePhysicalBio,
  getPlayerLastClubInfo,
  getWonderkidGrowthStatus,
  OfferToClubsResult,
  seedPlayerCareerHistory,
} from '../engine/playerProfileEngine';
import { ClubBadge } from './ClubBadge';
import { NationFlag, PlayerAvatar } from './MediaVisuals';
import { motion } from 'motion/react';
import {
  FMStarRating,
  FMMoraleIndicator,
  PositionPitchMap,
  PlayerStatusCues,
  MOTION_TIMING,
  SMOOTH_EASE,
  ShimmerBlock,
  SlidingActivePill,
  SubTabPanel,
  ViewportModalPortal,
} from './FMWidgets';

interface PlayerModalProps {
  player: Player;
  career: CareerState;
  lang: Language;
  initialTab?: PlayerProfileTab;
  onClose: () => void;
  onToggleShortlist: (playerId: string) => void;
  onStartNegotiation: (player: Player) => void;
  onUpdateTrainingFocus: (playerId: string, focus: TrainingFocus) => void;
  onUpdatePrimaryTrainingFocus?: (playerId: string, focus: PrimaryTrainingFocus) => void;
  onToggleTransferList: (playerId: string) => void;
  onToggleLoanList?: (playerId: string) => void;
  onReleasePlayer?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onPromoteAcademy?: (playerId: string) => void;
  onInspectClub?: (clubId: string) => void;
  onScoutPlayer?: (playerId: string, instant?: boolean, focusType?: 'GENERAL' | 'POTENTIAL') => void;
  onPlayerTalk?: (
    playerId: string,
    moraleDelta: number,
    trustDelta: number,
    summaryId: string,
    summaryEn: string,
  ) => void;
  onPraisePlayer?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onOpenInGameEditor?: (playerId: string) => void;
  onTogglePlayerFlag?: (
    playerId: string,
    flag: 'languageCourse' | 'coachingBadge' | 'leadershipTraining' | 'availableForReserves',
  ) => void;
  onSignBosman?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onTriggerReleaseClause?: (playerId: string) => { ok: boolean; messageId: string; messageEn: string };
  onRecallLoanPlayer?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onTerminateLoan?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onComparePlayer?: (playerId: string) => void;
  onRenewContract?: (playerId: string, offer: ContractRenewalProposal) => ContractRenewalResult;
  onOfferToClubs?: (
    playerId: string,
    askingPrice: number,
    dealType: 'PERMANENT' | 'LOAN',
  ) => OfferToClubsResult;
  onUpdateShirtNumber?: (playerId: string, newNumber: number) => void;
  onUpdateCaptainOrder?: (captainOrder: string[]) => void;
  onCreatePlayerPromise?: (playerId: string, type: PlayerPromiseType) => void;
}

type PlayerProfileTab = 'OVERVIEW' | 'STATS' | 'TACTICS' | 'CONTRACT' | 'MEDICAL_TALK';

const TRAINING_OPTIONS: TrainingFocus[] = [
  'Balanced',
  'Finishing & Composure',
  'Playmaking & Vision',
  'Defensive Positioning',
  'Pace & Stamina',
  'Ball Control & Dribbling',
  'Goalkeeping Reflexes',
];

const SQUAD_ROLE_OPTIONS: SquadRole[] = [
  'StarPlayer',
  'ImportantPlayer',
  'RegularStarter',
  'SquadPlayer',
  'ImpactSub',
  'Prospect',
];

const TALK_TOPICS: Array<{ id: PlayerTalkTopic; labelId: string; labelEn: string }> = [
  { id: 'PRAISE_FORM', labelId: 'Puji Performa Laga Terakhir', labelEn: 'Praise Recent Form' },
  { id: 'PRAISE_TRAINING', labelId: 'Puji Komitmen Latihan', labelEn: 'Praise Training Attitude' },
  { id: 'CRITICIZE_FORM', labelId: 'Peringatkan Penurunan Performa', labelEn: 'Warn About Poor Form' },
  { id: 'DISCUSS_PLAYTIME', labelId: 'Bahas Peran & Menit Bermain', labelEn: 'Discuss Playing Time' },
  { id: 'WARN_CONDUCT', labelId: 'Tegur Disiplin Kartu', labelEn: 'Address Card Discipline' },
  { id: 'DISCUSS_TRANSFER', labelId: 'Bahas Masa Depan & Transfer', labelEn: 'Discuss Transfer & Future' },
];

const TALK_TONES: Array<{ id: InteractionTone; labelId: string; labelEn: string }> = [
  { id: 'Calm', labelId: 'Tenang', labelEn: 'Calm' },
  { id: 'Passionate', labelId: 'Berapi-api', labelEn: 'Passionate' },
  { id: 'Assertive', labelId: 'Tegas', labelEn: 'Assertive' },
  { id: 'Cautious', labelId: 'Hati-hati', labelEn: 'Cautious' },
];

function attrTone(v: number): string {
  if (v >= 16) return 'text-[#10B981] font-semibold';
  if (v >= 13) return 'text-[#38BDF8] font-medium';
  if (v >= 9) return 'text-[#E2E8F0]';
  return 'text-slate-400';
}

function buildSparklinePath(values: number[], width: number, height: number, pad = 6): string {
  if (values.length === 0) return '';
  if (values.length === 1) {
    const y = (height / 2).toFixed(1);
    return `M ${pad},${y} L ${(width - pad).toFixed(1)},${y}`;
  }
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const span = Math.max(1, maxV - minV);
  return values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - minV) / span) * (height - pad * 2);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export const PlayerModal: React.FC<PlayerModalProps> = ({
  player,
  career,
  lang,
  initialTab = 'OVERVIEW',
  onClose,
  onToggleShortlist,
  onStartNegotiation,
  onUpdateTrainingFocus,
  onUpdatePrimaryTrainingFocus,
  onToggleTransferList,
  onToggleLoanList,
  onReleasePlayer,
  onPromoteAcademy,
  onInspectClub,
  onScoutPlayer,
  onPlayerTalk,
  onPraisePlayer,
  onOpenInGameEditor,
  onTogglePlayerFlag,
  onSignBosman,
  onTriggerReleaseClause,
  onRecallLoanPlayer,
  onTerminateLoan,
  onComparePlayer,
  onRenewContract,
  onOfferToClubs,
  onUpdateShirtNumber,
  onUpdateCaptainOrder,
  onCreatePlayerPromise,
}) => {
  const [activeTab, setActiveTab] = useState<PlayerProfileTab>(initialTab);
  const [transferNotice, setTransferNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReleaseOpen, setConfirmReleaseOpen] = useState(false);
  const [releaseNotice, setReleaseNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [dossier, setDossier] = useState<AIScoutDossier | null>(null);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [dossierError, setDossierError] = useState<string | null>(null);

  const club = player.clubId ? career.clubs[player.clubId] : null;
  const userClub = career.clubs[career.userClubId];
  const isOwned = player.clubId === career.userClubId;
  const isShortlisted = career.shortlistIds.includes(player.id);
  const scoutView = getPlayerScoutView(player, career);
  const growthStatus = useMemo(() => getWonderkidGrowthStatus(player, career), [player, career]);
  const activePrimaryFocus = resolvePrimaryTrainingFocus(player);
  const activeAssignment = (career.scoutAssignments ?? []).find((s) => s.playerId === player.id);
  const loanEligibility = useMemo(() => getLoanRecallEligibility(career, player), [career, player]);
  const bosmanEligible = useMemo(() => isBosmanSixMonthEligible(player, career), [player, career]);

  // Physical biography (always present via migration or deterministic fallback)
  const bio = useMemo(() => {
    if (player.heightCm && player.weightKg) {
      return { heightCm: player.heightCm, weightKg: player.weightKg };
    }
    return generatePhysicalBio(player.id, player.position, player.age);
  }, [player.id, player.position, player.age, player.heightCm, player.weightKg]);

  // Precomputed map of club teammates by shirt number for O(1) duplicate prevention in selector
  const clubHolderByNumber = useMemo(() => {
    const map = new Map<number, Player>();
    if (!isOwned) return map;
    for (const pl of Object.values(career.players)) {
      if (pl && pl.clubId === userClub.id && pl.id !== player.id && pl.shirtNumber >= 1) {
        map.set(Math.trunc(pl.shirtNumber), pl);
      }
    }
    return map;
  }, [isOwned, career.players, userClub.id, player.id]);

  // Captaincy status
  const captainOrder = userClub.captainOrder ?? [];
  const isClubCaptain =
    isOwned && (captainOrder[0] === player.id || userClub.setPieceTakers?.captainId === player.id);
  const isViceCaptain = isOwned && !isClubCaptain && captainOrder[1] === player.id;

  const setCaptainStatus = (role: 'CAPTAIN' | 'VICE') => {
    if (!onUpdateCaptainOrder || !isOwned) return;
    const filtered = captainOrder.filter((id) => id !== player.id);
    const next =
      role === 'CAPTAIN'
        ? [player.id, ...filtered]
        : filtered.length > 0
        ? [filtered[0], player.id, ...filtered.slice(1)]
        : [player.id];
    onUpdateCaptainOrder(next.slice(0, 6));
  };

  // Contract Renewal state (initialized to agent expectation)
  const contractExpectation = useMemo(
    () => (isOwned ? calculateContractRenewalExpectation(player, userClub, career) : null),
    [isOwned, player, userClub, career],
  );
  const [offerWage, setOfferWage] = useState<number>(
    () => contractExpectation?.expectedWageWeekly ?? player.wageWeekly,
  );
  const [offerYears, setOfferYears] = useState<number>(() => contractExpectation?.desiredYears ?? 3);
  const [offerRole, setOfferRole] = useState<SquadRole>(
    () => contractExpectation?.desiredRole ?? player.squadRole ?? 'RegularStarter',
  );
  const [offerClause, setOfferClause] = useState<number>(
    () => contractExpectation?.desiredClause ?? player.releaseClause,
  );
  const [contractResult, setContractResult] = useState<ContractRenewalResult | null>(null);

  // Offer to Clubs state
  const [otcDealType, setOtcDealType] = useState<'PERMANENT' | 'LOAN'>('PERMANENT');
  const [otcPrice, setOtcPrice] = useState<number>(() => player.marketValue);
  const [otcResult, setOtcResult] = useState<OfferToClubsResult | null>(null);

  // 1-on-1 Player Interaction state
  const [selectedTopic, setSelectedTopic] = useState<PlayerTalkTopic>('PRAISE_FORM');
  const [selectedTone, setSelectedTone] = useState<InteractionTone>('Calm');
  const [talkOutcome, setTalkOutcome] = useState<{
    moraleDelta: number;
    trustDelta: number;
    replyId: string;
    replyEn: string;
  } | null>(null);

  // Role Suitability & Interactive Role Key-Attribute Inspector
  const roleSuitabilities = useMemo(() => evaluatePlayerRoleSuitability(player), [player]);
  const scoutBullets = useMemo(() => analyzePlayerStrengthsWeaknesses(player), [player]);
  const rankedRoles = useMemo(() => getRankedRolesForPlayer(player), [player]);
  const assignedTacticSlot = useMemo(
    () => (isOwned ? userClub.tactics.slots.find((s) => s.playerId === player.id) ?? null : null),
    [isOwned, userClub.tactics.slots, player.id],
  );
  const defaultInspectedRole: PlayerRole =
    assignedTacticSlot?.role ?? rankedRoles[0]?.role ?? 'Central Midfielder';
  const [roleSelection, setRoleSelection] = useState<{ playerId: string; role: PlayerRole } | null>(null);
  const inspectedRole: PlayerRole =
    roleSelection && roleSelection.playerId === player.id ? roleSelection.role : defaultInspectedRole;
  const roleAttrProfile = useMemo(() => getRoleAttributeProfile(inspectedRole), [inspectedRole]);
  const roleKeySet = useMemo(() => new Set<keyof PlayerAttributes>(roleAttrProfile.key), [roleAttrProfile]);
  const rolePrefSet = useMemo(() => new Set<keyof PlayerAttributes>(roleAttrProfile.preferred), [roleAttrProfile]);
  const roleSummary = useMemo(
    () => getAttributeSummaryForRole(player.attributes, inspectedRole, lang),
    [player.attributes, inspectedRole, lang],
  );

  const avgRating =
    player.seasonStats.ratingCount > 0
      ? (player.seasonStats.ratingSum / player.seasonStats.ratingCount).toFixed(2)
      : '—';

  const valDeltaPct =
    player.lastWeekValue > 0
      ? Math.round(((player.marketValue - player.lastWeekValue) / player.lastWeekValue) * 100)
      : 0;

  const maskAttribute = (val: number): string => {
    if (scoutView.isExact) return String(val);
    if (scoutView.knowledge >= 45) {
      const lo = Math.max(1, val - 2);
      const hi = Math.min(20, val + 2);
      return `${lo}–${hi}`;
    }
    return '?';
  };

  const a = player.attributes;
  const radarAxes = [
    { label: lang === 'id' ? 'Serangan' : 'Attack', val: (a.finishing + a.offTheBall + a.longShots) / 60 },
    { label: lang === 'id' ? 'Kreativitas' : 'Vision', val: (a.passing + a.vision + a.crossing) / 60 },
    { label: lang === 'id' ? 'Teknik' : 'Tech', val: (a.dribbling + a.firstTouch + a.agility) / 60 },
    { label: lang === 'id' ? 'Bertahan' : 'Defend', val: (a.tackling + a.positioning + a.decisions) / 60 },
    { label: lang === 'id' ? 'Fisik' : 'Physical', val: (a.pace + a.stamina + a.strength) / 60 },
    { label: lang === 'id' ? 'Mental' : 'Mental', val: (a.composure + a.determination + a.workRate) / 60 },
  ];

  const cx = 100;
  const cy = 96;
  const radius = 64;
  const polygonPoints = radarAxes
    .map((ax, i) => {
      const angle = (Math.PI * 2 * i) / radarAxes.length - Math.PI / 2;
      const r = Math.max(0.15, Math.min(1, ax.val)) * radius;
      return `${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`;
    })
    .join(' ');

  const talkedRecently =
    player.lastTalkDate &&
    Math.abs(
      new Date(career.currentDate + 'T12:00:00Z').getTime() -
        new Date(player.lastTalkDate + 'T12:00:00Z').getTime(),
    ) <
      5 * 86400_000;

  const praiseCooldownDays = useMemo(() => {
    if (!player.lastPraiseDate) return 0;
    const diffDays = Math.floor(
      (new Date(career.currentDate + 'T12:00:00Z').getTime() -
        new Date(player.lastPraiseDate + 'T12:00:00Z').getTime()) /
        86_400_000,
    );
    return diffDays < 14 ? Math.max(1, 14 - diffDays) : 0;
  }, [player.lastPraiseDate, career.currentDate]);

  const handleQuickPraise = () => {
    if (!onPraisePlayer) return;
    const res = onPraisePlayer(player.id);
    setTransferNotice({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
  };

  const handleRunTalk = () => {
    const res = evaluatePlayerTalk(player, selectedTopic, selectedTone, lang);
    setTalkOutcome({
      moraleDelta: res.moraleDelta,
      trustDelta: res.trustDelta,
      replyId: res.responseText,
      replyEn: res.responseText,
    });
    onPlayerTalk?.(player.id, res.moraleDelta, res.trustDelta, res.responseText, res.responseText);
  };

  const fetchAIDossier = async () => {
    setLoadingDossier(true);
    setDossierError(null);
    try {
      const res = await fetch('/api/scout/dossier', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: lang,
          clubContext: {
            clubName: userClub.name,
            tier: TIER_LABELS[userClub.tier][lang],
            formation: userClub.tactics.formation,
            mentality: userClub.tactics.teamInstructions.mentality,
            transferBudgetIdr: userClub.finances.transferBudget,
          },
          player: {
            id: player.id,
            name: player.name,
            age: player.age,
            nationality: player.nationality,
            position: player.position,
            secondaryPositions: player.secondaryPositions,
            currentClub: club ? club.name : 'Free Agent',
            ca: player.ca,
            dynamicPa: player.dynamicPa,
            potentialTrend: player.potentialTrend,
            marketValueIdr: player.marketValue,
            wageWeeklyIdr: player.wageWeekly,
            contractYears: player.contractYears,
            attributes: player.attributes,
            seasonStats: player.seasonStats,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch AI dossier');
      setDossier({ ...data, playerId: player.id });
    } catch (err) {
      setDossierError(err instanceof Error ? err.message : 'Error loading AI dossier');
    } finally {
      setLoadingDossier(false);
    }
  };

  const resolvedCareerHistory = useMemo(() => {
    const existing = player.careerHistory ?? [];
    if (player.age <= 18) return existing;
    const realRecorded = existing.filter(
      (r) =>
        r.clubName &&
        r.clubName !== 'Free Agent' &&
        r.leagueLabel !== 'Division 1' &&
        r.leagueLabel !== 'Division 2',
    );
    // Real database players never receive fabricated random clubs from the generator
    if (player.isRealDatabasePlayer || player.profileVerified === 'full') {
      return realRecorded;
    }
    const hasPreSaveRows = realRecorded.some((r) => r.season <= 0);
    if (realRecorded.length === 0 || !hasPreSaveRows) {
      const seeded = seedPlayerCareerHistory(player, club, career.season, career.clubs);
      if (realRecorded.length === 0) return seeded;
      const recordedSeasons = new Set(realRecorded.map((r) => r.season));
      return [
        ...seeded.filter((s) => !recordedSeasons.has(s.season)),
        ...realRecorded,
      ].sort((a, b) => a.season - b.season);
    }
    return realRecorded;
  }, [player, club, career.season, career.clubs]);

  const topRoleEntry = useMemo(() => {
    if (!player.roleFamiliarity) return null;
    const entries = Object.entries(player.roleFamiliarity).filter(
      (pair): pair is [string, number] => typeof pair[1] === 'number',
    );
    if (entries.length === 0) return null;
    entries.sort((a, b) => b[1] - a[1]);
    return { role: entries[0][0], familiarity: Math.round(entries[0][1]) };
  }, [player.roleFamiliarity]);

  const lastClubInfo = useMemo(
    () => (!club ? getPlayerLastClubInfo({ ...player, careerHistory: resolvedCareerHistory }) : null),
    [club, player, resolvedCareerHistory],
  );

  const clubSubtitle = club
    ? club.worldLeagueId
      ? `${club.name} (${getLeagueMeta(club.worldLeagueId)?.shortName ?? TIER_LABELS[club.tier].short})`
      : club.region === 'ASIA' && club.asianLeagueId
      ? `${club.name} (${ASIAN_LEAGUE_LABELS[club.asianLeagueId][lang]})`
      : club.name
    : lastClubInfo
    ? lang === 'id'
      ? `Bebas Transfer · Eks ${lastClubInfo.clubName} (${lastClubInfo.leagueLabel})`
      : `Free Agent · Ex-${lastClubInfo.clubName} (${lastClubInfo.leagueLabel})`
    : lang === 'id'
    ? 'Bebas Transfer'
    : 'Free Agent';

  const footLabel =
    player.preferredFoot === 'Right'
      ? lang === 'id'
        ? 'Kaki Kanan'
        : 'Right Foot'
      : player.preferredFoot === 'Left'
      ? lang === 'id'
        ? 'Kaki Kiri'
        : 'Left Foot'
      : lang === 'id'
      ? 'Kedua Kaki'
      : 'Two-Footed';

  const currentSeasonLabel = `${2025 + career.season}/${String((2026 + career.season) % 100).padStart(2, '0')}`;
  const currentLeagueLabel = club?.worldLeagueId
    ? getLeagueMeta(club.worldLeagueId)?.shortName ?? TIER_LABELS[club.tier].short
    : club
    ? TIER_LABELS[club.tier].short
    : 'Free';

  const combinedCareerRows = useMemo(() => {
    const past = [...resolvedCareerHistory].sort((a, b) => b.season - a.season);
    // Only show a current-season row if the player is attached to a club or has actually played matches this season
    if (!club && player.seasonStats.apps === 0) {
      return past.map((r) => ({ ...r, isCurrent: false }));
    }
    const liveRow = {
      season: career.season,
      seasonLabel: `${currentSeasonLabel} (${lang === 'id' ? 'Kini' : 'Now'})`,
      clubName: club?.name ?? lastClubInfo?.clubName ?? 'Free Agent',
      leagueLabel: club ? currentLeagueLabel : lastClubInfo?.leagueLabel ?? 'Free',
      apps: player.seasonStats.apps,
      goals: player.seasonStats.goals,
      assists: player.seasonStats.assists,
      avgRating:
        player.seasonStats.ratingCount > 0
          ? Number((player.seasonStats.ratingSum / player.seasonStats.ratingCount).toFixed(2))
          : 0,
      motmCount: player.seasonStats.motmCount,
      isCurrent: true,
    };
    return [liveRow, ...past.map((r) => ({ ...r, isCurrent: false }))];
  }, [resolvedCareerHistory, player.seasonStats, career.season, currentSeasonLabel, club, currentLeagueLabel, lastClubInfo, lang]);

  const careerTotals = useMemo(() => {
    const apps = combinedCareerRows.reduce((s, r) => s + r.apps, 0);
    const goals = combinedCareerRows.reduce((s, r) => s + r.goals, 0);
    const assists = combinedCareerRows.reduce((s, r) => s + r.assists, 0);
    const motm = combinedCareerRows.reduce((s, r) => s + (r.motmCount ?? 0), 0);
    const rated = combinedCareerRows.filter((r) => r.avgRating > 0 && r.apps > 0);
    const weightedRat =
      rated.length > 0
        ? (
            rated.reduce((s, r) => s + r.avgRating * r.apps, 0) /
            Math.max(1, rated.reduce((s, r) => s + r.apps, 0))
          ).toFixed(2)
        : '—';
    return { apps, goals, assists, motm, weightedRat };
  }, [combinedCareerRows]);

  const growthPoints = player.growthHistory && player.growthHistory.length > 0
    ? player.growthHistory
    : [{ week: career.currentWeek, ca: player.ca, dynamicPa: player.dynamicPa, marketValue: player.marketValue }];

  const tabs: Array<{ id: PlayerProfileTab; labelId: string; labelEn: string; icon: React.ReactNode }> = [
    { id: 'OVERVIEW', labelId: 'Ikhtisar', labelEn: 'Overview', icon: <Ruler className="h-3.5 w-3.5" /> },
    { id: 'STATS', labelId: 'Statistik & Karir', labelEn: 'Stats & Career', icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { id: 'TACTICS', labelId: 'Taktik & Progresi', labelEn: 'Roles & Growth', icon: <Crosshair className="h-3.5 w-3.5" /> },
    { id: 'CONTRACT', labelId: 'Kontrak & Transfer', labelEn: 'Contract & Deals', icon: <FileSignature className="h-3.5 w-3.5" /> },
    { id: 'MEDICAL_TALK', labelId: 'Medis & Interaksi', labelEn: 'Medical & Talk', icon: <HeartPulse className="h-3.5 w-3.5" /> },
  ];

  const wageStep = Math.max(eurToBase(250), Math.round((contractExpectation?.expectedWageWeekly ?? player.wageWeekly) * 0.05 / eurToBase(100)) * eurToBase(100));
  const priceStep = Math.max(eurToBase(50_000), Math.round((player.marketValue * 0.08) / eurToBase(50_000)) * eurToBase(50_000));

  return (
    <ViewportModalPortal
      onClose={onClose}
      zIndexClass="z-[70]"
      alignClass="items-end justify-center p-0 sm:items-center sm:p-4"
      backdropClassName="bg-black/75 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 10 }}
        transition={{ duration: MOTION_TIMING.modalEnter, ease: SMOOTH_EASE }}
        className="flex h-[94dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-slate-700/80 bg-[#0E172A] shadow-2xl sm:h-auto sm:max-h-[93dvh] sm:max-w-5xl sm:rounded-xl sm:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* COMPACT STICKY TITLE + CLOSE BAR (Only pinned chrome on mobile!) */}
        <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-[#0E172A]/95 px-3 py-2 backdrop-blur-md sm:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#38BDF8] tabular-nums">
              #{player.shirtNumber || '—'}
            </span>
            <h2 className="truncate font-display text-sm font-bold text-white">
              {player.name}
            </h2>
            <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-400">
              {player.position}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'id' ? 'Tutup profil pemain' : 'Close player profile'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0A1222] text-slate-200 hover:border-slate-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* SINGLE UNIFIED SCROLL CONTAINER (Bio header + actions + tabs + content scroll cleanly on mobile) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* TOP IDENTITY HEADER */}
        <div className="border-b border-slate-800 px-3 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <PlayerAvatar
                playerId={player.id}
                playerName={player.name}
                shirtNumber={player.shirtNumber || undefined}
                primaryColor={club?.primaryColor ?? '#334155'}
                secondaryColor={club?.secondaryColor ?? '#E2E8F0'}
                size={52}
              />
              {club ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onInspectClub) {
                      onClose();
                      onInspectClub(club.id);
                    }
                  }}
                  className="hidden shrink-0 transition-transform hover:scale-105 sm:block"
                  title={lang === 'id' ? 'Lihat Profil Klub' : 'Inspect Club Profile'}
                >
                  <ClubBadge
                    clubId={club.id}
                    clubName={club.name}
                    shortName={club.shortName}
                    primaryColor={club.primaryColor}
                    secondaryColor={club.secondaryColor}
                    size={38}
                  />
                </button>
              ) : (
                <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#0A1222] font-mono text-xs font-bold text-slate-400 sm:flex">
                  FA
                </div>
              )}

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {isOwned && onUpdateShirtNumber ? (
                    <label
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#070D1A] px-1.5 py-0.5"
                      title={lang === 'id' ? 'Edit Nomor Punggung (1–99, tanpa duplikat)' : 'Edit Squad Number (1–99, no duplicates)'}
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {lang === 'id' ? 'No.' : '#'}
                      </span>
                      <select
                        aria-label={lang === 'id' ? 'Edit Nomor Punggung' : 'Edit Squad Number'}
                        value={player.shirtNumber || 1}
                        onChange={(e) => onUpdateShirtNumber(player.id, Number(e.target.value))}
                        className="h-6 max-w-[140px] bg-transparent font-mono text-xs font-bold text-[#10B981] tabular-nums focus:outline-none"
                      >
                        {Array.from({ length: MAX_SQUAD_NUMBER }, (_, i) => i + 1).map((n) => {
                          const retired = getRetiredNumberInfo(userClub.id, n, userClub.name);
                          const validation = validateClubShirtNumberAssignment(userClub, userClub.id, player, n);
                          const holder = clubHolderByNumber.get(n);
                          const holderShort = holder ? holder.name.split(' ').slice(-1)[0] : '';
                          const isTaken = Boolean(holder) && n !== player.shirtNumber;
                          const disabled = n !== player.shirtNumber && (!validation.ok || isTaken);
                          const label = retired
                            ? `#${n} · ${lang === 'id' ? 'Pensiun' : 'Retired'} (${retired.legendName})`
                            : !validation.ok && n !== player.shirtNumber
                            ? `#${n} · ${lang === 'id' ? 'Terkunci' : 'Locked'}`
                            : isTaken
                            ? `#${n} · ${lang === 'id' ? 'Dipakai' : 'Taken'} (${holderShort})`
                            : `#${n}`;
                          return (
                            <option key={n} value={n} disabled={disabled} className="bg-[#0A1222] text-white">
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                  ) : (
                    <span className="font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                      #{player.shirtNumber || '—'}
                    </span>
                  )}
                  <NationFlag nationality={player.nationality} size={13} />
                  <h2 className="truncate font-display text-base font-bold text-white sm:text-lg">
                    {player.name}
                  </h2>
                  {isClubCaptain && (
                    <span className="font-mono text-[11px] font-bold text-amber-400" title={lang === 'id' ? 'Kapten Utama' : 'Club Captain'}>
                      (C)
                    </span>
                  )}
                  {isViceCaptain && (
                    <span className="font-mono text-[11px] font-bold text-[#38BDF8]" title={lang === 'id' ? 'Wakil Kapten' : 'Vice-Captain'}>
                      (VC)
                    </span>
                  )}
                  {scoutView.isWonderkidRevealed && (
                    <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      <Sparkles className="h-2.5 w-2.5" />
                      Wonderkid
                    </span>
                  )}
                  {player.age <= 21 && (isOwned || scoutView.knowledge >= 60) && (
                    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${growthStatus.toneClass}`}>
                      {lang === 'id' ? growthStatus.labelId : growthStatus.labelEn}
                    </span>
                  )}
                  <PlayerStatusCues player={player} lang={lang} />
                </div>

                {/* Unboxed typographic metadata strip (Zero-Pill Discipline) */}
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-400">
                  <span className="font-mono font-semibold text-[#38BDF8]">
                    {player.position}
                    {player.secondaryPositions.length > 0 ? ` / ${player.secondaryPositions.join(', ')}` : ''}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{clubSubtitle}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono tabular-nums">{player.age} {lang === 'id' ? 'th' : 'yrs'}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{player.nationality}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono tabular-nums">{bio.heightCm} cm / {bio.weightKg} kg</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>{footLabel}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'id' ? 'Tutup profil pemain' : 'Close player profile'}
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0A1222] text-slate-300 transition-colors hover:border-slate-500 hover:text-white sm:flex"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Secondary Metric & Action Bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800/80 pt-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <FMStarRating stars={scoutView.caStars} size="sm" />
                <span className="font-mono tabular-nums">
                  <strong className="text-white">CA {scoutView.caText}</strong>
                  <span className="text-slate-500"> / </span>
                  <span
                    className={`font-semibold ${
                      scoutView.paNeedsScouting ? 'text-amber-300' : 'text-[#38BDF8]'
                    }`}
                    title={
                      scoutView.isOwnedUncertainty
                        ? lang === 'id'
                          ? 'Estimasi HoYD/Asisten (±3 hingga usia 22)'
                          : 'HoYD/Assistant estimate (±3 until age 22)'
                        : !isOwned && !scoutView.paNeedsScouting
                        ? lang === 'id'
                          ? `Akurasi Scout Judging Potensi ${scoutView.scoutJudgingRating}/20`
                          : `Scout Judging Potential ${scoutView.scoutJudgingRating}/20`
                        : undefined
                    }
                  >
                    {lang === 'id' ? scoutView.paRangeLabelId : scoutView.paRangeLabelEn}
                  </span>
                </span>
                {isOwned && player.age < 22 && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                    <FMStarRating stars={scoutView.paStars} size="xs" />
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono tabular-nums">
                <span className="text-slate-400">{lang === 'id' ? 'Valuasi' : 'Value'}:</span>
                <strong className="text-white">{player.clubId ? formatIDR(player.marketValue, lang) : 'Free'}</strong>
                {valDeltaPct !== 0 && (
                  <span className={valDeltaPct > 0 ? 'text-[#10B981]' : 'text-red-400'}>
                    ({valDeltaPct > 0 ? `+${valDeltaPct}%` : `${valDeltaPct}%`})
                  </span>
                )}
              </div>
              <div className="hidden items-center gap-1.5 font-mono tabular-nums sm:flex">
                <span className="text-slate-400">{lang === 'id' ? 'Kontrak' : 'Contract'}:</span>
                <span className={player.contractYears <= 1 ? 'font-semibold text-amber-300' : 'text-slate-200'}>
                  {player.clubId ? `${player.contractYears} ${lang === 'id' ? 'th' : 'yr'}` : '—'}
                </span>
              </div>
            </div>

            {/* Quick Contextual Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              {onComparePlayer && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onComparePlayer(player.id);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 text-xs font-medium text-slate-200 hover:border-[#38BDF8] hover:text-[#38BDF8]"
                >
                  <Scale className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'Bandingkan' : 'Compare'}</span>
                </button>
              )}
              {!isOwned && (
                <button
                  type="button"
                  onClick={() => onToggleShortlist(player.id)}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium ${
                    isShortlisted
                      ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                      : 'border-slate-700 bg-[#0A1222] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <Star className="h-3.5 w-3.5" />
                  <span>{isShortlisted ? (lang === 'id' ? 'Di Pantauan' : 'Shortlisted') : 'Shortlist'}</span>
                </button>
              )}
              {!isOwned && (scoutView.paNeedsScouting || !scoutView.isExact) && onScoutPlayer && (
                <button
                  type="button"
                  disabled={Boolean(activeAssignment)}
                  onClick={() =>
                    onScoutPlayer(player.id, false, player.age <= 21 || scoutView.paNeedsScouting ? 'POTENTIAL' : 'GENERAL')
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-2.5 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20 disabled:opacity-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>
                    {activeAssignment
                      ? lang === 'id'
                        ? `Memantau (${activeAssignment.daysRemaining} hr)`
                        : `Scouting (${activeAssignment.daysRemaining}d)`
                      : scoutView.paNeedsScouting && player.age <= 21
                      ? lang === 'id'
                        ? 'Tugaskan Pemantauan Potensi'
                        : 'Assign Potential Scouting'
                      : lang === 'id'
                      ? 'Pantau Scout (5–7 Hr)'
                      : 'Assign Scout (5–7d)'}
                  </span>
                </button>
              )}
              {!isOwned && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartNegotiation(player);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>{player.clubId ? (lang === 'id' ? 'Ajukan Tawaran' : 'Make Offer') : lang === 'id' ? 'Rekrut Gratis' : 'Sign Free'}</span>
                </button>
              )}
              {isOwned && !player.isAcademy && onPraisePlayer && (
                <button
                  type="button"
                  disabled={praiseCooldownDays > 0}
                  onClick={handleQuickPraise}
                  title={
                    praiseCooldownDays > 0
                      ? lang === 'id'
                        ? `Cooldown 14 hari (${praiseCooldownDays} hari tersisa)`
                        : `14-day cooldown (${praiseCooldownDays}d remaining)`
                      : lang === 'id'
                      ? 'Puji sikap & semangati pemain (+1 tingkat moral)'
                      : 'Praise conduct & encourage player (+1 morale tier)'
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/12 px-2.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {praiseCooldownDays > 0
                      ? lang === 'id'
                        ? `Dipuji (${praiseCooldownDays}h)`
                        : `Praised (${praiseCooldownDays}d)`
                      : lang === 'id'
                      ? 'Puji / Semangati'
                      : 'Praise / Encourage'}
                  </span>
                </button>
              )}
              {isOwned && player.isAcademy && onPromoteAcademy && (
                <button
                  type="button"
                  onClick={() => onPromoteAcademy(player.id)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'Promosikan Senior' : 'Promote Senior'}</span>
                </button>
              )}
              {loanEligibility && loanEligibility.direction === 'LOANED_OUT' && onRecallLoanPlayer && (
                <button
                  type="button"
                  disabled={!loanEligibility.allowed}
                  title={lang === 'id' ? loanEligibility.reasonId : loanEligibility.reasonEn}
                  onClick={() => {
                    const res = onRecallLoanPlayer(loanEligibility.loan.id);
                    setTransferNotice({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-500/15 px-3 text-xs font-bold text-amber-300 hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'Tarik dari Pinjaman' : 'Recall from Loan'}</span>
                </button>
              )}
              {loanEligibility && loanEligibility.direction === 'LOANED_IN' && onTerminateLoan && (
                <button
                  type="button"
                  disabled={!loanEligibility.allowed}
                  title={lang === 'id' ? loanEligibility.reasonId : loanEligibility.reasonEn}
                  onClick={() => {
                    const res = onTerminateLoan(loanEligibility.loan.id);
                    setTransferNotice({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-400/60 bg-rose-500/15 px-3 text-xs font-bold text-rose-300 hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'Akhiri Pinjaman' : 'Terminate Loan'}</span>
                </button>
              )}
            </div>
          </div>

          {transferNotice && (
            <div
              className={`mt-2 flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                transferNotice.ok
                  ? 'border-[#10B981]/50 bg-[#10B981]/10 text-[#10B981]'
                  : 'border-rose-500/50 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span>{transferNotice.text}</span>
              <button
                type="button"
                onClick={() => setTransferNotice(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* 5-TAB NAVIGATION STRIP (Single-line horizontally scrollable on mobile) */}
          <div className="mt-3 flex items-center gap-1 overflow-x-auto rounded-lg bg-[#070D1A] p-1">
            {tabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`gt-pressable relative flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active ? 'text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <SlidingActivePill layoutId="player-modal-tab-pill" className="absolute inset-0 rounded-md bg-[#152238]" />
                  )}
                  <span className="relative z-10">{t.icon}</span>
                  <span className="relative z-10">{lang === 'id' ? t.labelId : t.labelEn}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* BODY VIEWPORT (inside unified modal scroller) */}
        <div className="p-2.5 pb-8 sm:p-5">
          {transferNotice && (
            <div
              className={`mb-4 flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs ${
                transferNotice.ok
                  ? 'border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]'
                  : 'border-amber-500/40 bg-amber-500/12 text-amber-200'
              }`}
            >
              <span>{transferNotice.text}</span>
              <button type="button" onClick={() => setTransferNotice(null)} className="ml-2 opacity-75 hover:opacity-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <SubTabPanel panelKey={`${player.id}-${activeTab}`}>
            {/* ======================== TAB 1: OVERVIEW & BIO ======================== */}
            {activeTab === 'OVERVIEW' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 lg:gap-4">
                {/* Left 5 Cols: Bio Summary, Radar, Pitch Map & Traits */}
                <div className="space-y-3 sm:col-span-5 lg:space-y-4">
                  {/* Biografi Fisik & Identitas */}
                  <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
                    <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
                      {lang === 'id' ? 'Biografi & Profil Fisik' : 'Biography & Physical Profile'}
                    </h3>
                    <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                      <div className="flex justify-between border-b border-slate-800/60 pb-1">
                        <dt className="text-slate-400">{lang === 'id' ? 'Tinggi / Berat' : 'Height / Weight'}</dt>
                        <dd className="font-mono font-semibold text-white tabular-nums">{bio.heightCm} cm · {bio.weightKg} kg</dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-800/60 pb-1">
                        <dt className="text-slate-400">{lang === 'id' ? 'Kaki Dominan' : 'Preferred Foot'}</dt>
                        <dd className="font-semibold text-white">{footLabel}</dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-800/60 pb-1">
                        <dt className="text-slate-400">{lang === 'id' ? 'Peran Skuad' : 'Squad Role'}</dt>
                        <dd className="font-semibold text-[#38BDF8]">
                          {player.squadRole ? SQUAD_ROLE_META[player.squadRole][lang] : 'Squad'}
                        </dd>
                      </div>
                      <div className="flex justify-between border-b border-slate-800/60 pb-1">
                        <dt className="text-slate-400">{lang === 'id' ? 'Caps Timnas' : 'Int. Caps'}</dt>
                        <dd className="font-mono font-semibold text-white tabular-nums">{player.internationalCaps ?? 0}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-400">{lang === 'id' ? 'Tren Potensi' : 'Potential Trend'}</dt>
                        <dd className={`font-semibold ${player.potentialTrend === 'Rising' ? 'text-[#10B981]' : player.potentialTrend === 'Declining' ? 'text-amber-400' : 'text-slate-200'}`}>
                          {player.potentialTrend}
                        </dd>
                      </div>
                      {topRoleEntry && (
                        <div className="flex justify-between">
                          <dt className="text-slate-400">{lang === 'id' ? 'Role Taktis' : 'Tactical Role'}</dt>
                          <dd className="truncate pl-2 font-semibold text-amber-300" title={topRoleEntry.role}>
                            {topRoleEntry.role}{' '}
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              {topRoleEntry.familiarity}%
                            </span>
                          </dd>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <dt className="text-slate-400">{lang === 'id' ? 'Moral' : 'Morale'}</dt>
                        <dd><FMMoraleIndicator morale={player.morale} lang={lang} /></dd>
                      </div>
                    </dl>
                  </div>

                  {/* Radar + Position Pitch Map */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex flex-col items-center rounded-xl border border-slate-800 bg-[#0A1222] p-3">
                      <div className="mb-1 self-start text-[11px] font-semibold text-slate-300">
                        {lang === 'id' ? 'Radar Profil 6-Sumbu' : '6-Axis Attribute Radar'}
                      </div>
                      <svg viewBox="0 0 200 192" className="h-[168px] w-[180px]">
                        {[0.33, 0.66, 1].map((ring) => (
                          <polygon
                            key={ring}
                            points={radarAxes
                              .map((_, i) => {
                                const ang = (Math.PI * 2 * i) / radarAxes.length - Math.PI / 2;
                                const r = ring * radius;
                                return `${(cx + Math.cos(ang) * r).toFixed(1)},${(cy + Math.sin(ang) * r).toFixed(1)}`;
                              })
                              .join(' ')}
                            fill="none"
                            stroke="#1E293B"
                            strokeWidth="1"
                          />
                        ))}
                        <polygon
                          points={polygonPoints}
                          fill="rgba(16, 185, 129, 0.22)"
                          stroke="#10B981"
                          strokeWidth="2"
                        />
                        {radarAxes.map((ax, i) => {
                          const ang = (Math.PI * 2 * i) / radarAxes.length - Math.PI / 2;
                          const lx = cx + Math.cos(ang) * (radius + 18);
                          const ly = cy + Math.sin(ang) * (radius + 14);
                          return (
                            <text
                              key={ax.label}
                              x={lx}
                              y={ly}
                              textAnchor="middle"
                              dominantBaseline="middle"
                              className="fill-slate-400 text-[9px] font-medium"
                            >
                              {ax.label}
                            </text>
                          );
                        })}
                      </svg>
                    </div>

                    <div className="flex flex-col items-center justify-between rounded-xl border border-slate-800 bg-[#0A1222] p-3">
                      <div className="mb-1 self-start text-[11px] font-semibold text-slate-300">
                        {lang === 'id' ? 'Peta Posisi Lapangan' : 'Positional Pitch Map'}
                      </div>
                      <PositionPitchMap primary={player.position} secondary={player.secondaryPositions} lang={lang} />
                      <div className="mt-2 text-center text-[11px] text-slate-400">
                        {lang === 'id' ? 'Alami:' : 'Natural:'}{' '}
                        <strong className="font-mono text-[#10B981]">{player.position}</strong>
                        {player.secondaryPositions.length > 0 && (
                          <>
                            {' · '}
                            <span className="font-mono text-[#38BDF8]">{player.secondaryPositions.join(', ')}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Player Traits */}
                  {player.traits && player.traits.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
                      <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
                        {lang === 'id' ? 'Ciri Khas Permainan (Traits)' : 'Player Traits'}
                      </h3>
                      <div className="mt-2 divide-y divide-slate-800/60">
                        {player.traits.map((tr) => {
                          const meta = PLAYER_TRAIT_META[tr];
                          return (
                            <div key={tr} className="py-1.5 text-xs">
                              <div className="font-semibold text-[#38BDF8]">{meta ? meta[lang] : tr}</div>
                              {meta && <div className="text-[11px] text-slate-400">{lang === 'id' ? meta.descId : meta.descEn}</div>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right 7 Cols: 23 FM Attributes Grid + AI Scout Dossier */}
                <div className="space-y-3 sm:col-span-7 lg:space-y-4">
                  <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
                        {lang === 'id' ? 'Atribut Pemain (Skala 1–20)' : 'Player Attributes (1–20 Scale)'}
                      </h3>
                      {!scoutView.isExact ? (
                        <span className="text-[11px] text-amber-300">
                          {lang === 'id'
                            ? `Pengetahuan Scout ${scoutView.knowledge}% — kirim scout untuk angka pasti`
                            : `Scout Knowledge ${scoutView.knowledge}% — scout for exact ratings`}
                        </span>
                      ) : (
                        <div className="flex items-center gap-3 text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                            <span className="h-2 w-2 rounded-[2px] bg-[#10B981]" />
                            {lang === 'id' ? 'Utama Role' : 'Key'}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[#38BDF8]">
                            <span className="h-2 w-2 rounded-[2px] bg-[#38BDF8]" />
                            {lang === 'id' ? 'Pendukung' : 'Preferred'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Interactive Role Key-Attribute Inspector */}
                    <div className="mb-3.5 flex flex-col gap-2 rounded-lg border border-slate-800/90 bg-[#070D1A] p-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="shrink-0 text-[11px] font-medium text-slate-400">
                          {lang === 'id' ? 'Sorot Role:' : 'Highlight Role:'}
                        </span>
                        <select
                          aria-label={lang === 'id' ? 'Pilih Role untuk Sorot Atribut' : 'Select Role to Highlight Attributes'}
                          value={inspectedRole}
                          onChange={(e) =>
                            setRoleSelection({ playerId: player.id, role: e.target.value as PlayerRole })
                          }
                          className="min-h-[34px] min-w-0 flex-1 rounded-md border border-slate-700/90 bg-[#0E172A] px-2.5 text-xs font-medium text-slate-100 outline-none focus:border-[#10B981]"
                        >
                          {rankedRoles.map((item) => {
                            const lbl = ROLE_SIMPLE_LABELS[item.role];
                            const roleName = lang === 'id' ? `${lbl.id} (${item.role})` : item.role;
                            const isAssigned = assignedTacticSlot?.role === item.role;
                            return (
                              <option key={item.role} value={item.role}>
                                {roleName}
                                {scoutView.isExact ? ` — ${item.score}%` : ''}
                                {isAssigned ? (lang === 'id' ? ' ★ Taktik' : ' ★ Tactics') : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      {scoutView.isExact && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] sm:justify-end">
                          <span className="font-mono font-bold tabular-nums text-[#10B981]">
                            {roleSummary.score}%
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-300">{roleSummary.verdict}</span>
                          {roleSummary.gaps.length > 0 && (
                            <>
                              <span className="text-slate-600">·</span>
                              <span className="text-amber-300">
                                {lang === 'id' ? 'Celah:' : 'Gap:'}{' '}
                                {roleSummary.gaps.map((g) => `${g.label} ${g.value}`).join(', ')}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {(() => {
                      const renderAttrRow = (k: keyof PlayerAttributes, lbl: string) => {
                        const isKey = roleKeySet.has(k);
                        const isPref = !isKey && rolePrefSet.has(k);
                        const rowCls = isKey
                          ? 'bg-[#10B981]/12 text-[#ECFDF5]'
                          : isPref
                          ? 'bg-[#38BDF8]/8 text-sky-100'
                          : 'text-slate-300';
                        return (
                          <div
                            key={k}
                            className={`flex items-center justify-between rounded px-1.5 py-0.5 transition-colors ${rowCls}`}
                          >
                            <span className="flex min-w-0 items-center gap-1.5 truncate">
                              {isKey ? (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#10B981]"
                                  title={lang === 'id' ? 'Atribut Utama Role' : 'Key Role Attribute'}
                                />
                              ) : isPref ? (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#38BDF8]"
                                  title={lang === 'id' ? 'Atribut Pendukung Role' : 'Preferred Role Attribute'}
                                />
                              ) : (
                                <span className="h-1.5 w-1.5 shrink-0" />
                              )}
                              <span className={isKey ? 'font-medium text-white' : ''}>{lbl}</span>
                            </span>
                            <span
                              className={`font-mono tabular-nums ${
                                scoutView.isExact ? attrTone(a[k]) : 'text-amber-300'
                              }`}
                            >
                              {maskAttribute(a[k])}
                            </span>
                          </div>
                        );
                      };

                      return (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          {/* Technical */}
                          <div>
                            <div className="mb-1.5 border-b border-slate-800 pb-1 text-[11px] font-bold text-[#38BDF8]">
                              {lang === 'id' ? 'Teknikal' : 'Technical'}
                            </div>
                            <div className="space-y-0.5 text-xs">
                              {(
                                [
                                  ['finishing', lang === 'id' ? 'Finishing' : 'Finishing'],
                                  ['passing', lang === 'id' ? 'Umpan' : 'Passing'],
                                  ['dribbling', lang === 'id' ? 'Dribel' : 'Dribbling'],
                                  ['firstTouch', lang === 'id' ? 'Kontrol Bola' : 'First Touch'],
                                  ['tackling', lang === 'id' ? 'Tekel' : 'Tackling'],
                                  ['crossing', lang === 'id' ? 'Umpan Silang' : 'Crossing'],
                                  ['longShots', lang === 'id' ? 'Tembakan Jauh' : 'Long Shots'],
                                ] as const
                              ).map(([k, lbl]) => renderAttrRow(k, lbl))}
                            </div>
                          </div>

                          {/* Mental */}
                          <div>
                            <div className="mb-1.5 border-b border-slate-800 pb-1 text-[11px] font-bold text-[#10B981]">
                              {lang === 'id' ? 'Mental' : 'Mental'}
                            </div>
                            <div className="space-y-0.5 text-xs">
                              {(
                                [
                                  ['vision', lang === 'id' ? 'Visi' : 'Vision'],
                                  ['decisions', lang === 'id' ? 'Keputusan' : 'Decisions'],
                                  ['positioning', lang === 'id' ? 'Posisi' : 'Positioning'],
                                  ['offTheBall', lang === 'id' ? 'Gerak Tanpa Bola' : 'Off the Ball'],
                                  ['composure', lang === 'id' ? 'Ketenangan' : 'Composure'],
                                  ['determination', lang === 'id' ? 'Determinasi' : 'Determination'],
                                  ['workRate', lang === 'id' ? 'Etos Kerja' : 'Work Rate'],
                                ] as const
                              ).map(([k, lbl]) => renderAttrRow(k, lbl))}
                            </div>
                          </div>

                          {/* Physical + GK */}
                          <div>
                            <div className="mb-1.5 border-b border-slate-800 pb-1 text-[11px] font-bold text-amber-300">
                              {player.position === 'GK'
                                ? lang === 'id' ? 'Kiper & Fisik' : 'Goalkeeping & Physical'
                                : lang === 'id' ? 'Fisik' : 'Physical'}
                            </div>
                            <div className="space-y-0.5 text-xs">
                              {(
                                player.position === 'GK'
                                  ? ([
                                      ['reflexes', lang === 'id' ? 'Refleks' : 'Reflexes'],
                                      ['handling', lang === 'id' ? 'Tangkapan' : 'Handling'],
                                      ['distribution', lang === 'id' ? 'Distribusi' : 'Distribution'],
                                      ['aerial', lang === 'id' ? 'Jangkauan Udara' : 'Aerial Reach'],
                                      ['agility', lang === 'id' ? 'Kelincahan' : 'Agility'],
                                      ['strength', lang === 'id' ? 'Kekuatan' : 'Strength'],
                                      ['stamina', lang === 'id' ? 'Stamina' : 'Stamina'],
                                    ] as const)
                                  : ([
                                      ['pace', lang === 'id' ? 'Kecepatan' : 'Pace'],
                                      ['acceleration', lang === 'id' ? 'Akselerasi' : 'Acceleration'],
                                      ['stamina', lang === 'id' ? 'Stamina' : 'Stamina'],
                                      ['strength', lang === 'id' ? 'Kekuatan' : 'Strength'],
                                      ['agility', lang === 'id' ? 'Kelincahan' : 'Agility'],
                                      ['aerial', lang === 'id' ? 'Duel Udara' : 'Aerial'],
                                    ] as const)
                              ).map(([k, lbl]) => renderAttrRow(k, lbl))}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* AI Scout Dossier (Preserved Functional Endpoint) */}
                  <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                          <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
                          {lang === 'id' ? 'Laporan Analisis Scout Mendalam' : 'In-Depth Scout Dossier'}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {lang === 'id'
                            ? 'Evaluasi kesesuaian taktik, profil rekrutmen, dan proyeksi nilai pasar.'
                            : 'Tactical fit evaluation, recruitment profile, and market projection.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={loadingDossier}
                        onClick={fetchAIDossier}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/12 px-3 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingDossier ? 'animate-spin' : ''}`} />
                        <span>
                          {loadingDossier
                            ? lang === 'id' ? 'Menganalisis...' : 'Analyzing...'
                            : dossier
                            ? lang === 'id' ? 'Perbarui Laporan' : 'Refresh Report'
                            : lang === 'id' ? 'Buat Dossier' : 'Generate Dossier'}
                        </span>
                      </button>
                    </div>

                    {loadingDossier && (
                      <div className="mt-3 space-y-2">
                        <ShimmerBlock className="h-4 w-3/4 rounded" />
                        <ShimmerBlock className="h-12 w-full rounded" />
                      </div>
                    )}
                    {dossierError && (
                      <div className="mt-3 flex items-center gap-2 text-xs text-amber-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{dossierError}</span>
                      </div>
                    )}
                    {dossier && !loadingDossier && (
                      <div className="mt-3 space-y-2 border-t border-slate-800 pt-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-display font-bold text-white">{dossier.verdict}</span>
                          <span className="font-mono font-bold text-[#10B981]">
                            {lang === 'id' ? 'Kecocokan' : 'Fit'} {dossier.tacticalFitScore}/100
                          </span>
                        </div>
                        <p className="leading-relaxed text-slate-300">{dossier.projectionSummary}</p>
                        {dossier.bestRole && (
                          <div className="text-[11px] text-[#38BDF8]">
                            {lang === 'id' ? 'Rekomendasi Peran:' : 'Recommended Role:'}{' '}
                            <strong>{dossier.bestRole}{dossier.bestDuty ? ` (${dossier.bestDuty})` : ''}</strong>
                          </div>
                        )}
                        {dossier.negotiationAdvice && (
                          <div className="text-[11px] text-slate-400">{dossier.negotiationAdvice}</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ======================== TAB 2: FULL STATS & CAREER HISTORY ======================== */}
            {activeTab === 'STATS' && (
              <div className="space-y-4">
                {/* Current Season KPI Row */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
                  {[
                    { lbl: lang === 'id' ? 'Penampilan' : 'Apps', val: String(player.seasonStats.apps), cls: 'text-white' },
                    { lbl: lang === 'id' ? 'Gol' : 'Goals', val: String(player.seasonStats.goals), cls: 'text-[#10B981]' },
                    { lbl: 'Assist', val: String(player.seasonStats.assists), cls: 'text-[#38BDF8]' },
                    { lbl: lang === 'id' ? 'Rating' : 'Avg Rat', val: avgRating, cls: 'text-amber-300' },
                    { lbl: 'xG / xA', val: `${player.seasonStats.xG.toFixed(1)} / ${player.seasonStats.xA.toFixed(1)}`, cls: 'text-slate-200' },
                    { lbl: 'MOTM', val: String(player.seasonStats.motmCount), cls: 'text-amber-400' },
                    { lbl: lang === 'id' ? 'Kartu K/M' : 'Y / R', val: `${player.seasonStats.yellowCards} / ${player.seasonStats.redCards}`, cls: 'text-slate-300' },
                    {
                      lbl: player.position === 'GK' || player.position === 'CB' ? (lang === 'id' ? 'Nirbobol' : 'Clean Sh.') : (lang === 'id' ? 'Tekel' : 'Tackles'),
                      val: String(player.position === 'GK' || player.position === 'CB' ? player.seasonStats.cleanSheets : player.seasonStats.tacklesWon),
                      cls: 'text-slate-200',
                    },
                  ].map((m) => (
                    <div key={m.lbl} className="rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2.5">
                      <div className="text-[11px] text-slate-400">{m.lbl}</div>
                      <div className={`mt-0.5 font-mono text-base font-bold tabular-nums ${m.cls}`}>{m.val}</div>
                    </div>
                  ))}
                </div>

                {/* Youth / Loan Season Stats if applicable */}
                {(player.youthSeasonStats && player.youthSeasonStats.apps > 0) || player.loanSeasonStats ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {player.youthSeasonStats && player.youthSeasonStats.apps > 0 && (
                      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 text-xs">
                        <div className="font-display font-bold text-[#38BDF8]">
                          {lang === 'id' ? 'Statistik Liga Akademi Musim Ini' : 'Academy League Stats This Season'}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-4 font-mono tabular-nums text-slate-200">
                          <span>{player.youthSeasonStats.apps} {lang === 'id' ? 'Laga' : 'Apps'}</span>
                          <span>{player.youthSeasonStats.goals} {lang === 'id' ? 'Gol' : 'Goals'}</span>
                          <span>{player.youthSeasonStats.assists} Assists</span>
                          <span>
                            Avg{' '}
                            {player.youthSeasonStats.ratingCount > 0
                              ? (player.youthSeasonStats.ratingSum / player.youthSeasonStats.ratingCount).toFixed(2)
                              : '—'}
                          </span>
                        </div>
                      </div>
                    )}
                    {player.loanSeasonStats && (
                      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 text-xs">
                        <div className="font-display font-bold text-[#10B981]">
                          {lang === 'id' ? 'Masa Pinjaman Aktif' : 'Active Loan Spell'} · {player.loanSeasonStats.clubName}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-4 font-mono tabular-nums text-slate-200">
                          <span>{player.loanSeasonStats.leagueLabel}</span>
                          <span>{player.loanSeasonStats.apps} {lang === 'id' ? 'Laga' : 'Apps'}</span>
                          <span>{player.loanSeasonStats.goals}G / {player.loanSeasonStats.assists}A</span>
                          <span>Avg {player.loanSeasonStats.avgRating.toFixed(2)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}

                {/* Full Career History Table */}
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0A1222]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
                    <div>
                      <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                        {lang === 'id' ? 'Riwayat Karir per Musim' : 'Season-by-Season Career History'}
                      </h3>
                      {!club && lastClubInfo && (
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {lang === 'id' ? 'Status: Bebas Transfer' : 'Status: Free Agent'} ·{' '}
                          {lang === 'id' ? 'Klub Terakhir:' : 'Last Club:'}{' '}
                          <span className="font-medium text-slate-200">
                            {lastClubInfo.clubName} ({lastClubInfo.leagueLabel})
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {player.profileVerified === 'full' ? (
                        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                          {lang === 'id' ? 'Data Asli Terverifikasi' : 'Verified Real Data'}
                        </span>
                      ) : player.profileVerified === 'bio_only' ? (
                        <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-300">
                          {lang === 'id' ? 'Bio & Role Terverifikasi' : 'Bio & Role Verified'}
                        </span>
                      ) : player.isRealDatabasePlayer ? (
                        <span className="rounded border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                          {lang === 'id' ? 'Riwayat bertahap' : 'History pending batch'}
                        </span>
                      ) : null}
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {combinedCareerRows.length} {lang === 'id' ? 'musim tercatat' : 'seasons logged'}
                      </span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[540px] text-xs">
                      <thead className="bg-[#070D1A] text-slate-400">
                        <tr className="border-b border-slate-800">
                          <th className="px-4 py-2 text-left font-medium">{lang === 'id' ? 'Musim' : 'Season'}</th>
                          <th className="px-3 py-2 text-left font-medium">{lang === 'id' ? 'Klub' : 'Club'}</th>
                          <th className="px-3 py-2 text-left font-medium">{lang === 'id' ? 'Kompetisi' : 'League'}</th>
                          <th className="px-3 py-2 text-right font-medium">{lang === 'id' ? 'Laga' : 'Apps'}</th>
                          <th className="px-3 py-2 text-right font-medium">{lang === 'id' ? 'Gol' : 'Goals'}</th>
                          <th className="px-3 py-2 text-right font-medium">Ast</th>
                          <th className="px-3 py-2 text-right font-medium">MOTM</th>
                          <th className="px-4 py-2 text-right font-medium">Avg Rat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {combinedCareerRows.map((row, idx) => (
                          <tr key={`${row.season}-${idx}`} className={row.isCurrent ? 'bg-[#10B981]/5' : ''}>
                            <td className="px-4 py-2 font-mono font-semibold text-slate-200 tabular-nums">{row.seasonLabel}</td>
                            <td className="px-3 py-2 font-medium text-white">{row.clubName}</td>
                            <td className="px-3 py-2 text-slate-400">{row.leagueLabel}</td>
                            <td className="px-3 py-2 text-right font-mono text-slate-200 tabular-nums">{row.apps}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-[#10B981] tabular-nums">{row.goals}</td>
                            <td className="px-3 py-2 text-right font-mono text-[#38BDF8] tabular-nums">{row.assists}</td>
                            <td className="px-3 py-2 text-right font-mono text-amber-300 tabular-nums">{row.motmCount ?? 0}</td>
                            <td className="px-4 py-2 text-right font-mono font-semibold text-white tabular-nums">
                              {row.avgRating > 0 ? row.avgRating.toFixed(2) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-slate-700 bg-[#070D1A] font-semibold">
                        <tr>
                          <td colSpan={3} className="px-4 py-2.5 text-slate-300">
                            {lang === 'id' ? 'Total Karir Tercatat' : 'Recorded Career Totals'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-white tabular-nums">{careerTotals.apps}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-[#10B981] tabular-nums">{careerTotals.goals}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-[#38BDF8] tabular-nums">{careerTotals.assists}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-amber-300 tabular-nums">{careerTotals.motm}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-white tabular-nums">{careerTotals.weightedRat}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Honours & Awards */}
                <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                      <Trophy className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Penghargaan & Prestasi Individu' : 'Individual Honours & Milestones'}
                    </h3>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      MOTM: {player.careerMotmCount ?? player.seasonStats.motmCount} · POTW: {player.careerPotwCount ?? player.seasonStats.potwCount}
                    </span>
                  </div>
                  {(player.careerHonors ?? []).length > 0 ? (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(player.careerHonors ?? []).map((h, i) => {
                        const awardNameMap: Record<string, { id: string; en: string }> = {
                          BALLON_DOR: { id: "Ballon d'Or", en: "Ballon d'Or" },
                          FIFA_THE_BEST: { id: 'FIFA The Best', en: 'FIFA The Best' },
                          YASHIN_TROPHY: { id: 'Yashin Trophy', en: 'Yashin Trophy' },
                          GOLDEN_BOY: { id: 'Kopa Trophy (U-21)', en: 'Kopa Trophy (U-21)' },
                          PUSKAS_AWARD: { id: 'FIFA Puskás Award', en: 'FIFA Puskás Award' },
                          UEFA_BEST_PLAYER: { id: 'UEFA Best Player', en: 'UEFA Best Player' },
                          AFC_BEST_PLAYER: { id: 'AFC Best Player', en: 'AFC Best Player' },
                          CONMEBOL_BEST_PLAYER: { id: 'CONMEBOL Best Player', en: 'CONMEBOL Best Player' },
                          TEAM_OF_THE_SEASON: { id: 'Tim Terbaik Musim Ini', en: 'Team of the Season' },
                          POTY: { id: 'Pemain Terbaik Musim Ini', en: 'Player of the Season' },
                          YOUNG_PLAYER: { id: 'Pemain Muda Terbaik', en: 'Young Player of the Season' },
                          POTM: { id: 'Pemain Terbaik Bulanan', en: 'Player of the Month' },
                          POTW: { id: 'Pemain Terbaik Mingguan', en: 'Player of the Week' },
                          GOLDEN_BOOT: { id: 'Sepatu Emas', en: 'Golden Boot' },
                          GOLDEN_GLOVE: { id: 'Sarung Tangan Emas', en: 'Golden Glove' },
                          PLAYMAKER: { id: 'Playmaker Terbaik', en: 'Playmaker of the Season' },
                          CUP_MVP: { id: 'Pemain Terbaik Piala', en: 'Cup MVP' },
                          CUP_TOP_SCORER: { id: 'Top Skor Piala', en: 'Cup Top Scorer' },
                          MOTM: { id: 'Man of the Match', en: 'Man of the Match' },
                        };
                        const prettyKind =
                          (lang === 'id' ? h.customTitleId : h.customTitleEn) ??
                          awardNameMap[h.kind]?.[lang] ??
                          h.kind.replace(/_/g, ' ');
                        return (
                          <div key={`${h.season}-${i}`} className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-2 text-xs">
                            <div className="min-w-0 pr-2">
                              <div className="truncate font-semibold text-white">
                                {prettyKind} · {lang === 'id' ? h.periodLabelId : h.periodLabelEn}
                              </div>
                              <div className="truncate text-[11px] text-slate-400">
                                {getCompetitionLabel(h.competitionId, lang, false, career)} · {lang === 'id' ? h.statSummaryId : h.statSummaryEn}
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-amber-300">S{h.season}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Belum ada trofi penghargaan individu musim penuh yang tercatat.'
                        : 'No major end-of-season individual awards recorded yet.'}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ======================== TAB 3: TACTICAL ROLE FIT & PROGRESSION ======================== */}
            {activeTab === 'TACTICS' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 lg:gap-4">
                {/* Left 6 Cols: Role Suitability Rankings + Strengths & Weaknesses */}
                <div className="space-y-3 sm:col-span-6 lg:space-y-4">
                  <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                    <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                      {lang === 'id' ? 'Kecocokan Peran Taktik Modern' : 'Tactical Role Suitability'}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {lang === 'id'
                        ? 'Peringkat peran paling efektif berdasarkan bobot atribut kunci posisi alami & sekunder.'
                        : 'Most effective modern tactical roles weighted by key positional attributes.'}
                    </p>
                    <div className="mt-3 space-y-2.5">
                      {roleSuitabilities.slice(0, 6).map((rs, idx) => (
                        <div key={rs.role}>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-100">
                              {idx + 1}. {lang === 'id' ? rs.labelId : rs.labelEn}
                              {!rs.isNaturalPosition && (
                                <span className="ml-1.5 text-[10px] text-slate-400">
                                  ({lang === 'id' ? 'Sekunder' : 'Secondary'})
                                </span>
                              )}
                            </span>
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                rs.score >= 82 ? 'text-[#10B981]' : rs.score >= 68 ? 'text-[#38BDF8]' : 'text-amber-300'
                              }`}
                            >
                              {rs.score}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full ${
                                rs.score >= 82 ? 'bg-[#10B981]' : rs.score >= 68 ? 'bg-[#38BDF8]' : 'bg-amber-400'
                              }`}
                              style={{ width: `${rs.score}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Strengths & Weaknesses */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#10B981]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {lang === 'id' ? 'Kekuatan Utama (Pros)' : 'Key Strengths (Pros)'}
                      </h4>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                        {scoutBullets.strengths.map((s, i) => (
                          <li key={i} className="leading-snug">• {s[lang]}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {lang === 'id' ? 'Area Perhatian (Cons)' : 'Weaknesses & Risks (Cons)'}
                      </h4>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                        {scoutBullets.weaknesses.map((w, i) => (
                          <li key={i} className="leading-snug">• {w[lang]}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Right 6 Cols: CA/PA & Market Value Growth Charts + Training Controls */}
                <div className="space-y-3 sm:col-span-6 lg:space-y-4">
                  {/* CA & Market Value Progression Sparklines */}
                  <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                    <h3 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                      <TrendingUp className="h-3.5 w-3.5 text-[#10B981]" />
                      {lang === 'id' ? 'Grafik Perkembangan Kemampuan & Valuasi' : 'Ability & Market Value Progression'}
                    </h3>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">CA / PA</span>
                          <span className="font-mono font-bold text-[#10B981] tabular-nums">
                            {scoutView.caText} / {scoutView.paText}
                          </span>
                        </div>
                        <svg viewBox="0 0 220 72" className="mt-2 h-[72px] w-full">
                          <path
                            d={buildSparklinePath(growthPoints.map((g) => g.ca), 220, 72)}
                            fill="none"
                            stroke="#10B981"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                          <span>W{growthPoints[0]?.week ?? 1}</span>
                          <span>W{growthPoints[growthPoints.length - 1]?.week ?? career.currentWeek}</span>
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-800 bg-[#070D1A] p-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">{lang === 'id' ? 'Valuasi Pasar' : 'Market Value'}</span>
                          <span className="font-mono font-bold text-[#38BDF8] tabular-nums">
                            {player.clubId ? formatIDR(player.marketValue, lang) : 'Free'}
                          </span>
                        </div>
                        <svg viewBox="0 0 220 72" className="mt-2 h-[72px] w-full">
                          <path
                            d={buildSparklinePath(growthPoints.map((g) => g.marketValue), 220, 72)}
                            fill="none"
                            stroke="#38BDF8"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                          <span>{formatIDR(growthPoints[0]?.marketValue ?? player.marketValue, lang)}</span>
                          <span>{formatIDR(player.marketValue, lang)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Individual Training Focus & Development Programs (Owned Players) */}
                  {isOwned ? (
                    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                          {lang === 'id' ? 'Fokus Latihan & Program Pengembangan' : 'Individual Training & Development'}
                        </h3>
                        {player.age <= 21 && (
                          <span className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${growthStatus.toneClass}`}>
                            {lang === 'id' ? growthStatus.labelId : growthStatus.labelEn}
                          </span>
                        )}
                      </div>

                      {(player.severeRehabRemainingDays ?? 0) > 0 && (
                        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                          {lang === 'id'
                            ? `Rehabilitasi Cedera Berat (${player.severeRehabRemainingDays} hari tersisa): Pertumbuhan fisik -50% selama pemulihan, potensi maksimal PA tetap terjaga.`
                            : `Severe Injury Rehab (${player.severeRehabRemainingDays}d left): Physical training growth halved during recovery; PA ceiling preserved.`}
                        </div>
                      )}

                      {onUpdatePrimaryTrainingFocus && (
                        <div>
                          <div className="mb-1.5 text-xs text-slate-400">
                            {lang === 'id' ? 'Fokus Pertumbuhan Atribut Utama (Sinkron +CA)' : 'Primary Growth Focus (Synced to +CA)'}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['Teknik', 'Fisik', 'Taktik/Mental'] as PrimaryTrainingFocus[]).map((focusOpt) => {
                              const active = activePrimaryFocus === focusOpt;
                              const label =
                                focusOpt === 'Teknik'
                                  ? lang === 'id' ? 'Teknik' : 'Technical'
                                  : focusOpt === 'Fisik'
                                  ? lang === 'id' ? 'Fisik' : 'Physical'
                                  : lang === 'id' ? 'Taktik/Mental' : 'Tactical/Mental';
                              return (
                                <button
                                  key={focusOpt}
                                  type="button"
                                  onClick={() => onUpdatePrimaryTrainingFocus(player.id, focusOpt)}
                                  className={`min-h-[34px] rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                    active
                                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                                      : 'border-slate-700 bg-[#070D1A] text-slate-300 hover:border-slate-500'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <label className="block text-xs">
                        <span className="text-slate-400">{lang === 'id' ? 'Drill Spesifik Individu' : 'Specific Individual Drill'}</span>
                        <select
                          value={player.trainingFocus}
                          onChange={(e) => onUpdateTrainingFocus(player.id, e.target.value as TrainingFocus)}
                          className="mt-1.5 h-[38px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-xs text-white"
                        >
                          {TRAINING_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </label>

                      {onTogglePlayerFlag && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {(
                            [
                              ['languageCourse', lang === 'id' ? 'Kursus Bahasa' : 'Language Course', Boolean(player.languageCourse)],
                              ['leadershipTraining', lang === 'id' ? 'Latihan Kepemimpinan' : 'Leadership Course', Boolean(player.leadershipTraining)],
                              ['coachingBadge', lang === 'id' ? 'Lisensi Kepelatihan' : 'Coaching Badge', Boolean(player.coachingBadge)],
                              ['availableForReserves', lang === 'id' ? 'Tersedia Tim Cadangan' : 'Available for Reserves', Boolean(player.availableForReserves)],
                            ] as const
                          ).map(([flag, lbl, active]) => (
                            <button
                              key={flag}
                              type="button"
                              onClick={() => onTogglePlayerFlag(player.id, flag)}
                              className={`flex min-h-[38px] items-center justify-between rounded-lg border px-3 text-xs font-medium transition-colors ${
                                active
                                  ? 'border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]'
                                  : 'border-slate-700 bg-[#070D1A] text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              <span>{lbl}</span>
                              <span className="font-mono text-[10px] font-bold">{active ? 'ON' : 'OFF'}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4 space-y-2.5 text-xs text-slate-400">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-200">
                          {lang === 'id' ? 'Laporan Potensi & Perkembangan' : 'Potential & Growth Assessment'}
                        </span>
                        {scoutView.isWonderkidRevealed && (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                            ★ Wonderkid
                          </span>
                        )}
                      </div>
                      {scoutView.paNeedsScouting ? (
                        <div className="space-y-2">
                          <p>
                            {lang === 'id'
                              ? `Potensi pemain ini belum terpantau penuh (${scoutView.paRangeLabelId}). Tugaskan pemandu bakat selama 5–7 hari untuk mempersempit rentang PA dan memverifikasi status Wonderkid.`
                              : `Potential is still obscured (${scoutView.paRangeLabelEn}). Assign a 5–7 day potential scouting mission to narrow PA and verify Wonderkid status.`}
                          </p>
                          {onScoutPlayer && (
                            <button
                              type="button"
                              disabled={Boolean(activeAssignment)}
                              onClick={() => onScoutPlayer(player.id, false, 'POTENTIAL')}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-3 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-50"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              {activeAssignment
                                ? lang === 'id'
                                  ? `Sedang Dipantau (${activeAssignment.daysRemaining} hr tersisa)`
                                  : `Scouting in Progress (${activeAssignment.daysRemaining}d left)`
                                : lang === 'id'
                                ? 'Tugaskan Pemantauan Potensi (5–7 Hr)'
                                : 'Assign Potential Scouting (5–7d)'}
                            </button>
                          )}
                        </div>
                      ) : (
                        <p>
                          {lang === 'id'
                            ? `Estimasi PA: ${scoutView.paText} (Akurasi Judging Potensi Scout ${scoutView.scoutJudgingRating}/20). Pengaturan fokus latihan individu terbuka setelah pemain bergabung dengan klub Anda.`
                            : `Projected PA: ${scoutView.paText} (Scout Judging Potential ${scoutView.scoutJudgingRating}/20). Individual training controls unlock once signed to your club.`}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ======================== TAB 4: CONTRACT, RENEWAL & OFFER TO CLUBS ======================== */}
            {activeTab === 'CONTRACT' && (
              <div className="space-y-4">
                {/* Contract Overview Strip */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Gaji Mingguan' : 'Weekly Wage'}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                      {player.clubId ? formatIDR(player.wageWeekly, lang) : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Gaji Tahunan' : 'Annual Wage'}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-slate-200 tabular-nums">
                      {player.clubId ? formatAnnualWage(player.wageWeekly, lang) : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Sisa Kontrak' : 'Remaining'}</div>
                    <div className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${player.contractYears <= 1 ? 'text-amber-300' : 'text-[#10B981]'}`}>
                      {player.clubId ? `${player.contractYears} ${lang === 'id' ? 'Tahun' : 'Year(s)'}` : 'Free Agent'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Klausul Rilis' : 'Release Clause'}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                      {player.releaseClause > 0 ? formatIDR(player.releaseClause, lang) : lang === 'id' ? 'Tidak Ada' : 'None'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">{lang === 'id' ? 'Peran Dijanjikan' : 'Agreed Role'}</div>
                    <div className="mt-0.5 truncate text-xs font-bold text-white">
                      {player.squadRole ? SQUAD_ROLE_META[player.squadRole][lang] : 'Squad'}
                    </div>
                  </div>
                </div>

                {/* Agreed Playing Time Tracker + Active Contract Clauses */}
                {isOwned && (() => {
                  const pt = computePlayingTimeStatus(player, userClub, career);
                  const ptColor =
                    pt.status === 'SATISFIED'
                      ? 'text-[#10B981]'
                      : pt.status === 'CONCERNED'
                      ? 'text-amber-300'
                      : 'text-rose-400';
                  const ptBar =
                    pt.status === 'SATISFIED'
                      ? 'bg-[#10B981]'
                      : pt.status === 'CONCERNED'
                      ? 'bg-amber-400'
                      : 'bg-rose-500';
                  const hasClauses = Boolean(
                    (player.goalBonus ?? 0) > 0 ||
                      (player.cleanSheetBonus ?? 0) > 0 ||
                      (player.appearanceFee ?? 0) > 0 ||
                      (player.sellOnPct ?? 0) > 0,
                  );

                  return (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 sm:col-span-7">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-display font-bold text-white">
                            {lang === 'id' ? 'Pelacak Jam Bermain Dijanjikan' : 'Agreed Playing Time Tracker'}
                          </span>
                          <span className={`font-mono text-[11px] font-bold ${ptColor}`}>
                            {lang === 'id' ? pt.labelId : pt.labelEn}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                          <span>
                            {lang === 'id' ? 'Aktual' : 'Actual'}: <strong className="text-white">{pt.actualSharePct}%</strong>
                          </span>
                          <span>
                            {lang === 'id' ? 'Target Janji' : 'Promised Target'}: <strong className="text-slate-200">≥{pt.expectedSharePct}%</strong>
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div className={`h-full transition-all ${ptBar}`} style={{ width: `${Math.max(4, pt.actualSharePct)}%` }} />
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-400">
                          {lang === 'id' ? pt.detailId : pt.detailEn}
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 sm:col-span-5">
                        <div className="font-display text-xs font-bold text-white">
                          {lang === 'id' ? 'Klausul & Bonus Aktif' : 'Active Clauses & Bonuses'}
                        </div>
                        {hasClauses ? (
                          <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums">
                            {(player.goalBonus ?? 0) > 0 && (
                              <div className="text-slate-300">
                                {lang === 'id' ? 'Gol:' : 'Goal:'} <strong className="text-[#10B981]">{formatIDR(player.goalBonus!, lang)}</strong>
                              </div>
                            )}
                            {(player.cleanSheetBonus ?? 0) > 0 && (
                              <div className="text-slate-300">
                                {lang === 'id' ? 'CS:' : 'CS:'} <strong className="text-[#38BDF8]">{formatIDR(player.cleanSheetBonus!, lang)}</strong>
                              </div>
                            )}
                            {(player.appearanceFee ?? 0) > 0 && (
                              <div className="text-slate-300">
                                {lang === 'id' ? 'Laga:' : 'App:'} <strong className="text-white">{formatIDR(player.appearanceFee!, lang)}</strong>
                              </div>
                            )}
                            {(player.sellOnPct ?? 0) > 0 && (
                              <div className="text-slate-300">
                                {lang === 'id' ? 'Sell-On:' : 'Sell-On:'} <strong className="text-amber-300">{player.sellOnPct}%</strong>
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="mt-1.5 text-[11px] text-slate-500">
                            {lang === 'id'
                              ? 'Kontrak standar tanpa bonus performa tambahan.'
                              : 'Standard contract with no extra performance add-ons.'}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {isOwned ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 lg:gap-4">
                    {/* Left 7 Cols: DIRECT CONTRACT RENEWAL NEGOTIATION */}
                    <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 sm:col-span-7 lg:p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                        <div>
                          <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                            <FileSignature className="h-4 w-4 text-[#10B981]" />
                            {lang === 'id' ? 'Negosiasi Perpanjangan Kontrak Langsung' : 'Direct Contract Renewal Negotiation'}
                          </h3>
                          {contractExpectation && (
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {lang === 'id' ? 'Ekspektasi Agen:' : 'Agent Expectation:'}{' '}
                              <strong className="font-mono text-slate-200 tabular-nums">
                                {formatIDR(contractExpectation.expectedWageWeekly, lang)}/mgg
                              </strong>{' '}
                              · {contractExpectation.desiredYears} {lang === 'id' ? 'th' : 'yrs'} ·{' '}
                              {SQUAD_ROLE_META[contractExpectation.desiredRole][lang]}
                            </p>
                          )}
                        </div>
                        {contractExpectation && (
                          <span
                            className={`text-[11px] font-semibold ${
                              contractExpectation.agentMood === 'EAGER'
                                ? 'text-[#10B981]'
                                : contractExpectation.agentMood === 'OPEN'
                                ? 'text-[#38BDF8]'
                                : 'text-amber-300'
                            }`}
                          >
                            {lang === 'id' ? 'Sikap Agen: ' : 'Agent Mood: '}
                            {contractExpectation.agentMood === 'EAGER'
                              ? lang === 'id' ? 'Antusias' : 'Eager'
                              : contractExpectation.agentMood === 'OPEN'
                              ? lang === 'id' ? 'Terbuka' : 'Open'
                              : lang === 'id' ? 'Hati-hati' : 'Cautious'}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 space-y-3">
                        {/* Wage Proposal */}
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-300">{lang === 'id' ? 'Tawaran Gaji Mingguan' : 'Weekly Wage Offer'}</span>
                            <span className="font-mono font-bold text-white tabular-nums">{formatIDR(offerWage, lang)}</span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setOfferWage((w) => Math.max(eurToBase(350), w - wageStep))}
                              className="h-9 rounded-lg border border-slate-700 bg-[#070D1A] px-3 font-mono text-xs font-bold text-slate-200 hover:border-slate-500"
                            >
                              -
                            </button>
                            <input
                              type="range"
                              min={Math.max(eurToBase(350), Math.round((contractExpectation?.expectedWageWeekly ?? player.wageWeekly) * 0.6))}
                              max={Math.round((contractExpectation?.expectedWageWeekly ?? player.wageWeekly) * 1.5)}
                              step={Math.max(eurToBase(100), Math.round(wageStep / 2))}
                              value={offerWage}
                              onChange={(e) => setOfferWage(Number(e.target.value))}
                              className="h-2 flex-1 accent-[#10B981]"
                            />
                            <button
                              type="button"
                              onClick={() => setOfferWage((w) => w + wageStep)}
                              className="h-9 rounded-lg border border-slate-700 bg-[#070D1A] px-3 font-mono text-xs font-bold text-slate-200 hover:border-slate-500"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {/* Duration + Squad Role */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <div className="mb-1.5 text-xs text-slate-300">{lang === 'id' ? 'Durasi Kontrak' : 'Contract Length'}</div>
                            <div className="grid grid-cols-5 gap-1">
                              {[1, 2, 3, 4, 5].map((yr) => (
                                <button
                                  key={yr}
                                  type="button"
                                  onClick={() => setOfferYears(yr)}
                                  className={`h-9 rounded-lg border font-mono text-xs font-bold transition-colors ${
                                    offerYears === yr
                                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                                      : 'border-slate-700 bg-[#070D1A] text-slate-400 hover:text-white'
                                  }`}
                                >
                                  {yr}{lang === 'id' ? 'th' : 'y'}
                                </button>
                              ))}
                            </div>
                          </div>

                          <label className="block text-xs">
                            <span className="text-slate-300">{lang === 'id' ? 'Janji Peran Skuad' : 'Promised Squad Role'}</span>
                            <select
                              value={offerRole}
                              onChange={(e) => setOfferRole(e.target.value as SquadRole)}
                              className="mt-1.5 h-9 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 text-xs text-white"
                            >
                              {SQUAD_ROLE_OPTIONS.map((r) => (
                                <option key={r} value={r}>{SQUAD_ROLE_META[r][lang]}</option>
                              ))}
                            </select>
                          </label>
                        </div>

                        {/* Release Clause Presets */}
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-300">{lang === 'id' ? 'Klausul Rilis' : 'Release Clause'}</span>
                            <span className="font-mono font-semibold text-[#38BDF8] tabular-nums">
                              {offerClause > 0 ? formatIDR(offerClause, lang) : lang === 'id' ? 'Tanpa Klausul' : 'No Clause'}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {[
                              { lbl: lang === 'id' ? 'Tanpa Klausul' : 'None', val: 0 },
                              { lbl: '1.5× Val', val: Math.round(player.marketValue * 1.5) },
                              { lbl: '2.0× Val', val: Math.min(eurToBase(280_000_000), Math.round(player.marketValue * 2.0)) },
                              { lbl: '2.5× Val', val: Math.min(eurToBase(280_000_000), Math.round(player.marketValue * 2.5)) },
                            ].map((preset) => (
                              <button
                                key={preset.lbl}
                                type="button"
                                onClick={() => setOfferClause(preset.val)}
                                className={`h-8 rounded-md border px-2.5 text-[11px] font-medium ${
                                  offerClause === preset.val
                                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                                    : 'border-slate-700 bg-[#070D1A] text-slate-400 hover:text-white'
                                }`}
                              >
                                {preset.lbl}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (!onRenewContract) return;
                            const res = onRenewContract(player.id, {
                              wageWeekly: offerWage,
                              contractYears: offerYears,
                              squadRole: offerRole,
                              releaseClause: offerClause,
                            });
                            setContractResult(res);
                          }}
                          className="gt-pressable inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                        >
                          <FileSignature className="h-4 w-4" />
                          <span>{lang === 'id' ? 'Ajukan Proposal Perpanjangan Kontrak' : 'Submit Contract Renewal Offer'}</span>
                        </button>

                        {contractResult && (
                          <div
                            className={`rounded-lg border p-3 text-xs ${
                              contractResult.decision === 'ACCEPT'
                                ? 'border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]'
                                : contractResult.decision === 'COUNTER'
                                ? 'border-amber-400/50 bg-amber-500/12 text-amber-200'
                                : 'border-red-500/40 bg-red-500/10 text-red-300'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              {contractResult.decision === 'ACCEPT' ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                              ) : (
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              )}
                              <div className="flex-1">
                                <div>{lang === 'id' ? contractResult.messageId : contractResult.messageEn}</div>
                                {contractResult.decision === 'COUNTER' && contractResult.counterOffer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const co = contractResult.counterOffer!;
                                      setOfferWage(co.wageWeekly);
                                      setOfferYears(co.contractYears);
                                      setOfferRole(co.squadRole);
                                      setOfferClause(co.releaseClause);
                                      if (onRenewContract) {
                                        const accepted = onRenewContract(player.id, co);
                                        setContractResult(accepted);
                                      }
                                    }}
                                    className="mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-md bg-amber-400 px-3 text-xs font-bold text-[#070D1A] hover:bg-amber-300"
                                  >
                                    {lang === 'id' ? 'Setujui Counter Agen & Tanda Tangan' : 'Accept Agent Counter & Sign'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right 5 Cols: OFFER TO CLUBS + CAPTAINCY & LISTING */}
                    <div className="space-y-3 sm:col-span-5 lg:space-y-4">
                      {/* Offer to Clubs */}
                      <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                        <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                          <Send className="h-4 w-4 text-[#38BDF8]" />
                          {lang === 'id' ? 'Tawarkan ke Klub (Offer to Clubs)' : 'Offer Player to Clubs'}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {lang === 'id'
                            ? 'Tawarkan pemain ke pasar global agar klub AI yang cocok segera mengirim tawaran resmi.'
                            : 'Actively pitch this player across global clubs to trigger immediate AI transfer or loan bids.'}
                        </p>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-lg bg-[#070D1A] p-1">
                          <button
                            type="button"
                            onClick={() => setOtcDealType('PERMANENT')}
                            className={`h-8 rounded-md text-xs font-semibold ${
                              otcDealType === 'PERMANENT' ? 'bg-[#152238] text-[#10B981]' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {lang === 'id' ? 'Jual Permanen' : 'Permanent Sale'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setOtcDealType('LOAN')}
                            className={`h-8 rounded-md text-xs font-semibold ${
                              otcDealType === 'LOAN' ? 'bg-[#152238] text-[#38BDF8]' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {lang === 'id' ? 'Tawarkan Pinjam' : 'Offer for Loan'}
                          </button>
                        </div>

                        {otcDealType === 'PERMANENT' && (
                          <div className="mt-3 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-slate-400">{lang === 'id' ? 'Harga Penawaran' : 'Asking Price'}</span>
                              <span className="font-mono font-bold text-white tabular-nums">{formatIDR(otcPrice, lang)}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setOtcPrice((p) => Math.max(eurToBase(45_000), p - priceStep))}
                                className="h-8 rounded border border-slate-700 bg-[#070D1A] px-2.5 font-mono text-xs text-slate-200"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={() => setOtcPrice(Math.round(player.marketValue * 0.85))}
                                className="h-8 flex-1 rounded border border-slate-700 bg-[#070D1A] text-[11px] text-amber-300 hover:border-amber-400/50"
                              >
                                -15% {lang === 'id' ? 'Cepat' : 'Quick'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setOtcPrice(player.marketValue)}
                                className="h-8 flex-1 rounded border border-slate-700 bg-[#070D1A] text-[11px] text-slate-200 hover:border-[#38BDF8]"
                              >
                                100%
                              </button>
                              <button
                                type="button"
                                onClick={() => setOtcPrice(Math.round(player.marketValue * 1.15))}
                                className="h-8 flex-1 rounded border border-slate-700 bg-[#070D1A] text-[11px] text-[#10B981] hover:border-[#10B981]"
                              >
                                +15%
                              </button>
                              <button
                                type="button"
                                onClick={() => setOtcPrice((p) => p + priceStep)}
                                className="h-8 rounded border border-slate-700 bg-[#070D1A] px-2.5 font-mono text-xs text-slate-200"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="mt-3 flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!onOfferToClubs) return;
                              const res = onOfferToClubs(player.id, otcPrice, otcDealType);
                              setOtcResult(res);
                            }}
                            className="gt-pressable inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#38BDF8] px-4 text-xs font-bold text-[#05101D] hover:bg-sky-300"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              {otcDealType === 'LOAN'
                                ? lang === 'id' ? 'Kirim Proposal Pinjaman ke Klub' : 'Offer to Clubs for Loan'
                                : lang === 'id' ? 'Tawarkan ke Klub Sekarang' : 'Offer to Clubs Now'}
                            </span>
                          </button>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <button
                              type="button"
                              onClick={() => onToggleTransferList(player.id)}
                              className={`min-h-[36px] w-full rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                                player.transferListed
                                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                                  : 'border-slate-700 bg-[#070D1A] text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              {player.transferListed
                                ? lang === 'id' ? 'Daftar Jual: ON' : 'Transfer Listed: ON'
                                : lang === 'id' ? 'Masukkan Daftar Jual' : 'Transfer List'}
                            </button>

                            {onToggleLoanList && (
                              <button
                                type="button"
                                onClick={() => onToggleLoanList(player.id)}
                                className={`min-h-[36px] w-full rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                                  player.loanListed
                                    ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]'
                                    : 'border-slate-700 bg-[#070D1A] text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                {player.loanListed
                                  ? lang === 'id' ? 'Daftar Pinjam: ON' : 'Loan Listed: ON'
                                  : lang === 'id' ? 'Masukkan Daftar Pinjam' : 'Loan List'}
                              </button>
                            )}
                          </div>

                          {onReleasePlayer && !player.isAcademy && !player.isLoanedOut && !player.loanedFromClubId && (
                            <div className="mt-2 border-t border-slate-800/80 pt-3">
                              {(() => {
                                const remYrs = Math.max(0, Math.min(4, player.contractYears || 0));
                                const severance =
                                  remYrs > 0 ? Math.round(player.wageWeekly * 52 * remYrs * 0.35) : 0;
                                if (!confirmReleaseOpen) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReleaseNotice(null);
                                        setConfirmReleaseOpen(true);
                                      }}
                                      className="min-h-[36px] w-full rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 transition-colors hover:border-rose-400/70 hover:bg-rose-500/15 whitespace-nowrap"
                                    >
                                      {lang === 'id'
                                        ? `Lepas Pemain (Bebas Transfer)`
                                        : `Release Player (Free Transfer)`}
                                    </button>
                                  );
                                }
                                return (
                                  <div className="rounded-lg border border-rose-500/45 bg-rose-950/35 p-3 text-xs">
                                    <p className="font-semibold text-rose-200">
                                      {lang === 'id'
                                        ? `Konfirmasi pelepasan ${player.name} ke Free Agents?`
                                        : `Confirm releasing ${player.name} to Free Agents?`}
                                    </p>
                                    <p className="mt-1 text-[11px] text-slate-300 font-mono tabular-nums">
                                      {severance > 0
                                        ? lang === 'id'
                                          ? `Pesangon: ${formatIDR(severance, lang)} · Hemat ${formatIDR(player.wageWeekly, lang)}/mgg`
                                          : `Severance: ${formatIDR(severance, lang)} · Saves ${formatIDR(player.wageWeekly, lang)}/wk`
                                        : lang === 'id'
                                        ? `Tanpa pesangon · Hemat ${formatIDR(player.wageWeekly, lang)}/mgg`
                                        : `No severance fee · Saves ${formatIDR(player.wageWeekly, lang)}/wk`}
                                    </p>
                                    <div className="mt-2.5 flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const res = onReleasePlayer(player.id);
                                          setConfirmReleaseOpen(false);
                                          setReleaseNotice({
                                            ok: res.ok,
                                            text: lang === 'id' ? res.messageId : res.messageEn,
                                          });
                                          if (res.ok) onClose();
                                        }}
                                        className="min-h-[34px] flex-1 rounded-lg bg-rose-500 px-3 text-xs font-bold text-white hover:bg-rose-400 whitespace-nowrap"
                                      >
                                        {lang === 'id' ? 'Ya, Lepas Gratis' : 'Confirm Release'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmReleaseOpen(false)}
                                        className="min-h-[34px] rounded-lg border border-slate-700 bg-[#0A1222] px-3 text-xs font-semibold text-slate-300 hover:border-slate-500 whitespace-nowrap"
                                      >
                                        {lang === 'id' ? 'Batal' : 'Cancel'}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })()}
                              {releaseNotice && (
                                <p
                                  className={`mt-2 text-[11px] font-medium ${
                                    releaseNotice.ok ? 'text-[#10B981]' : 'text-rose-400'
                                  }`}
                                >
                                  {releaseNotice.text}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {otcResult && (
                          <div
                            className={`mt-3 rounded-lg border p-2.5 text-xs ${
                              otcResult.offersGenerated > 0
                                ? 'border-[#10B981]/50 bg-[#10B981]/12 text-[#10B981]'
                                : 'border-slate-700 bg-[#070D1A] text-slate-300'
                            }`}
                          >
                            {lang === 'id' ? otcResult.messageId : otcResult.messageEn}
                          </div>
                        )}
                      </div>

                      {/* Quick Captaincy Controls */}
                      {!player.isAcademy && onUpdateCaptainOrder && (
                        <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                          <h4 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                            <Crown className="h-3.5 w-3.5" />
                            {lang === 'id' ? 'Ban Kapten Skuad' : 'Squad Captaincy'}
                          </h4>
                          <div className="mt-2.5 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setCaptainStatus('CAPTAIN')}
                              className={`min-h-[38px] rounded-lg border px-3 text-xs font-bold transition-colors ${
                                isClubCaptain
                                  ? 'border-amber-400 bg-amber-400 text-[#070D1A]'
                                  : 'border-slate-700 bg-[#070D1A] text-slate-200 hover:border-amber-400/60'
                              }`}
                            >
                              {isClubCaptain
                                ? lang === 'id' ? 'Kapten Utama (Aktif)' : 'Club Captain (Active)'
                                : lang === 'id' ? 'Jadikan Kapten (C)' : 'Appoint Captain (C)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCaptainStatus('VICE')}
                              className={`min-h-[38px] rounded-lg border px-3 text-xs font-bold transition-colors ${
                                isViceCaptain
                                  ? 'border-[#38BDF8] bg-[#38BDF8] text-[#070D1A]'
                                  : 'border-slate-700 bg-[#070D1A] text-slate-200 hover:border-[#38BDF8]/60'
                              }`}
                            >
                              {isViceCaptain
                                ? lang === 'id' ? 'Wakil Kapten (Aktif)' : 'Vice-Captain (Active)'
                                : lang === 'id' ? 'Wakil Kapten (VC)' : 'Vice-Captain (VC)'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Non-Owned Player Transfer Actions */
                  <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                    <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                      <Briefcase className="h-4 w-4 text-[#10B981]" />
                      {lang === 'id' ? 'Opsi Rekrutmen & Transfer' : 'Recruitment & Transfer Options'}
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Ajukan negosiasi transfer langsung, manfaatkan aturan Bosman jika sisa kontrak ≤ 1 tahun, atau tebus klausul rilis.'
                        : 'Start direct transfer talks, sign a free Bosman pre-contract if ≤ 1 year remains, or trigger the release clause.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onStartNegotiation(player);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#10B981] px-4 text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
                      >
                        <ArrowUpRight className="h-4 w-4" />
                        <span>{player.clubId ? (lang === 'id' ? 'Negosiasi Transfer' : 'Start Transfer Talks') : lang === 'id' ? 'Tawarkan Kontrak Gratis' : 'Offer Free Contract'}</span>
                      </button>

                      {bosmanEligible && onSignBosman && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = onSignBosman(player.id);
                            setTransferNotice({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/15 px-4 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
                        >
                          {lang === 'id' ? 'Pra-Kontrak Bosman (Gratis — Akhir Musim)' : 'Approach to Sign (Free — End of Season)'}
                        </button>
                      )}

                      {player.clubId && player.releaseClause > 0 && onTriggerReleaseClause && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = onTriggerReleaseClause(player.id);
                            setTransferNotice({ ok: res.ok, text: lang === 'id' ? res.messageId : res.messageEn });
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#38BDF8]/60 bg-[#38BDF8]/15 px-4 text-xs font-bold text-[#38BDF8] hover:bg-[#38BDF8]/25"
                        >
                          {lang === 'id' ? 'Tebus Klausul' : 'Trigger Clause'} ({formatIDR(player.releaseClause, lang)})
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ======================== TAB 5: MEDICAL, INJURY LOG & 1-ON-1 TALK ======================== */}
            {activeTab === 'MEDICAL_TALK' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 lg:gap-4">
                {/* Left 6 Cols: Condition Meters & Injury History Log */}
                <div className="space-y-3 sm:col-span-6 lg:space-y-4">
                  <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                    <h3 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                      <Activity className="h-3.5 w-3.5 text-[#10B981]" />
                      {lang === 'id' ? 'Kondisi Fisik & Beban Kerja' : 'Condition & Workload Status'}
                    </h3>
                    <div className="mt-3 space-y-3">
                      {[
                        { lbl: lang === 'id' ? 'Kebugaran Pertandingan' : 'Condition / Fitness', val: player.fitness, color: player.fitness >= 90 ? 'bg-[#10B981]' : player.fitness >= 75 ? 'bg-amber-400' : 'bg-red-500' },
                        { lbl: lang === 'id' ? 'Ketajaman Laga (Sharpness)' : 'Match Sharpness', val: player.sharpness, color: player.sharpness >= 80 ? 'bg-[#38BDF8]' : 'bg-amber-400' },
                        { lbl: lang === 'id' ? 'Moral Pemain' : 'Player Morale', val: player.morale, color: 'bg-emerald-400' },
                        { lbl: lang === 'id' ? 'Kepercayaan ke Manajer' : 'Trust in Manager', val: player.managerTrust ?? 70, color: 'bg-sky-400' },
                      ].map((bar) => (
                        <div key={bar.lbl}>
                          <div className="mb-1 flex justify-between text-xs">
                            <span className="text-slate-300">{bar.lbl}</span>
                            <span className="font-mono font-bold text-white tabular-nums">{bar.val}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                            <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${Math.min(100, Math.max(0, bar.val))}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-xs text-slate-400">
                      <span>
                        {lang === 'id' ? 'Intensitas Latihan:' : 'Training Intensity:'}{' '}
                        <strong className="text-slate-200">{player.individualIntensity ?? 'Normal'}</strong>
                      </span>
                      <span>
                        {lang === 'id' ? 'Status Medis:' : 'Medical Status:'}{' '}
                        {player.injuryDays > 0 ? (
                          <strong className="text-red-400">
                            {lang === 'id' ? player.recentInjuryNameId ?? 'Cedera' : player.recentInjuryNameEn ?? 'Injured'} ({player.injuryDays}d)
                          </strong>
                        ) : (
                          <strong className="text-[#10B981]">{lang === 'id' ? 'Fit & Siap Main' : 'Fit & Available'}</strong>
                        )}
                      </span>
                    </div>

                    {/* Manager-Led Dressing Room Actions (Promise Rotation / Loan-List — Zero Auto-Resolution) */}
                    {isOwned && !player.isAcademy && (onCreatePlayerPromise || onToggleLoanList) && (() => {
                      const isUnsettled =
                        player.morale < 60 ||
                        (career.playerConcerns ?? []).some(
                          (c) => c.playerId === player.id && !c.resolved,
                        );
                      const hasActiveRotationPromise = (career.playerPromises ?? []).some(
                        (pr) =>
                          pr.playerId === player.id &&
                          pr.status === 'ACTIVE' &&
                          pr.type === 'START_MATCHES',
                      );
                      return (
                        <div
                          className={`mt-3 rounded-lg border p-2.5 ${
                            isUnsettled
                              ? 'border-amber-500/40 bg-amber-500/10'
                              : 'border-slate-800 bg-[#070D1A]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className={`font-display font-bold ${isUnsettled ? 'text-amber-200' : 'text-slate-200'}`}>
                              {lang === 'id'
                                ? isUnsettled
                                  ? 'Keputusan Ruang Ganti (Pemain Gelisah)'
                                  : 'Manajemen Menit Bermain'
                                : isUnsettled
                                ? 'Dressing Room Action (Unsettled Player)'
                                : 'Playing-Time Management'}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {onCreatePlayerPromise && (
                              <button
                                type="button"
                                disabled={hasActiveRotationPromise}
                                onClick={() => onCreatePlayerPromise(player.id, 'START_MATCHES')}
                                className="rounded-md bg-[#10B981] px-2.5 py-1.5 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                              >
                                {hasActiveRotationPromise
                                  ? lang === 'id'
                                    ? 'Janji Rotasi Aktif'
                                    : 'Rotation Promise Active'
                                  : lang === 'id'
                                  ? 'Janji Rotasi (Menit Bermain)'
                                  : 'Promise Rotation'}
                              </button>
                            )}
                            {onToggleLoanList && (
                              <button
                                type="button"
                                onClick={() => onToggleLoanList(player.id)}
                                className={`rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                  player.loanListed
                                    ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#38BDF8]'
                                    : 'border-slate-700 bg-[#0E172A] text-slate-200 hover:border-[#38BDF8]/60 hover:text-white'
                                }`}
                              >
                                {player.loanListed
                                  ? lang === 'id'
                                    ? 'Daftar Pinjam: Aktif'
                                    : 'Loan-Listed: Active'
                                  : lang === 'id'
                                  ? 'Masukkan Daftar Pinjam'
                                  : 'Loan-List Player'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Injury History Log */}
                  <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-200">
                        <HeartPulse className="h-3.5 w-3.5 text-red-400" />
                        {lang === 'id' ? 'Riwayat Cedera' : 'Injury History Log'}
                      </h3>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {(player.injuryHistory ?? []).length} {lang === 'id' ? 'catatan' : 'entries'}
                      </span>
                    </div>

                    {(player.injuryHistory ?? []).length > 0 ? (
                      <div className="mt-3 divide-y divide-slate-800/70">
                        {(player.injuryHistory ?? []).map((inj, idx) => (
                          <div key={`${inj.date}-${idx}`} className="flex items-center justify-between gap-2 py-2 text-xs">
                            <div>
                              <div className="font-semibold text-white">{lang === 'id' ? inj.nameId : inj.nameEn}</div>
                              <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {inj.date} · S{inj.season}
                              </div>
                            </div>
                            <span
                              className={`font-mono text-xs font-bold tabular-nums ${
                                inj.severity === 'SEVERE' ? 'text-red-400' : inj.severity === 'KNOCK' ? 'text-amber-300' : 'text-slate-300'
                              }`}
                            >
                              {inj.daysOut} {lang === 'id' ? 'hari' : 'days'}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 rounded-lg border border-slate-800 bg-[#070D1A] px-3 py-4 text-center text-xs text-slate-400">
                        {lang === 'id'
                          ? 'Rekam medis bersih — belum ada riwayat cedera serius yang tercatat.'
                          : 'Clean medical record — no significant injuries logged.'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right 6 Cols: 1-on-1 Player Interaction */}
                <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 sm:col-span-6 lg:p-4">
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                    <MessageSquare className="h-4 w-4 text-[#38BDF8]" />
                    {lang === 'id' ? 'Percakapan 1-Lawan-1 dengan Pemain' : '1-on-1 Player Interaction'}
                  </h3>

                  {isOwned ? (
                    <div className="mt-3 space-y-3">
                      {onPraisePlayer && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-3 py-2.5">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-emerald-300">
                              {lang === 'id' ? 'Puji Sikap / Semangati Pemain' : 'Praise Conduct / Encourage Player'}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {lang === 'id'
                                ? 'Dorongan cepat +1 tingkat moral & kepercayaan (cooldown 14 hari).'
                                : 'Quick +1 morale tier & manager trust lift (14-day cooldown).'}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={praiseCooldownDays > 0}
                            onClick={handleQuickPraise}
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-xs font-bold text-[#04120D] hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>
                              {praiseCooldownDays > 0
                                ? lang === 'id'
                                  ? `Tunggu ${praiseCooldownDays}h`
                                  : `Wait ${praiseCooldownDays}d`
                                : lang === 'id'
                                ? 'Puji Sekarang'
                                : 'Praise Now'}
                            </span>
                          </button>
                        </div>
                      )}
                      <label className="block text-xs">
                        <span className="text-slate-400">{lang === 'id' ? 'Topik Pembicaraan' : 'Discussion Topic'}</span>
                        <select
                          value={selectedTopic}
                          onChange={(e) => setSelectedTopic(e.target.value as PlayerTalkTopic)}
                          className="mt-1.5 h-[38px] w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 text-xs text-white"
                        >
                          {TALK_TOPICS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {lang === 'id' ? t.labelId : t.labelEn}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div>
                        <div className="mb-1.5 text-xs text-slate-400">{lang === 'id' ? 'Nada Bicara' : 'Tone'}</div>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                          {TALK_TONES.map((tone) => (
                            <button
                              key={tone.id}
                              type="button"
                              onClick={() => setSelectedTone(tone.id)}
                              className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                                selectedTone === tone.id
                                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                                  : 'border-slate-700 bg-[#070D1A] text-slate-300 hover:text-white'
                              }`}
                            >
                              {lang === 'id' ? tone.labelId : tone.labelEn}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(talkedRecently)}
                        onClick={handleRunTalk}
                        className="gt-pressable inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 text-xs font-bold text-[#04120D] hover:bg-[#34D399] disabled:opacity-45"
                      >
                        <MessageSquare className="h-4 w-4" />
                        <span>
                          {talkedRecently
                            ? lang === 'id'
                              ? 'Sudah Berbicara Baru-baru Ini (Cooldown 5 Hari)'
                              : 'Spoke Recently (5-Day Cooldown)'
                            : lang === 'id'
                            ? 'Mulai Pembicaraan'
                            : 'Hold 1-on-1 Talk'}
                        </span>
                      </button>

                      {talkOutcome && (
                        <div className="rounded-lg border border-[#38BDF8]/40 bg-[#070D1A] p-3 text-xs">
                          <div className="leading-relaxed text-slate-200">
                            "{lang === 'id' ? talkOutcome.replyId : talkOutcome.replyEn}"
                          </div>
                          <div className="mt-2 flex items-center gap-3 font-mono text-[11px] tabular-nums">
                            <span className={talkOutcome.moraleDelta >= 0 ? 'text-[#10B981]' : 'text-red-400'}>
                              {lang === 'id' ? 'Moral' : 'Morale'} {talkOutcome.moraleDelta >= 0 ? `+${talkOutcome.moraleDelta}` : talkOutcome.moraleDelta}
                            </span>
                            <span className={talkOutcome.trustDelta >= 0 ? 'text-[#38BDF8]' : 'text-amber-400'}>
                              {lang === 'id' ? 'Kepercayaan' : 'Trust'} {talkOutcome.trustDelta >= 0 ? `+${talkOutcome.trustDelta}` : talkOutcome.trustDelta}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-lg border border-slate-800 bg-[#070D1A] p-4 text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Percakapan personal 1-lawan-1 hanya dapat dilakukan dengan pemain yang dikontrak klub Anda.'
                        : '1-on-1 personal discussions are only available with players contracted to your club.'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </SubTabPanel>
          </div>
        </div>
      </motion.div>
    </ViewportModalPortal>
  );
};
