import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  Compass,
  Dumbbell,
  Globe2,
  Home,
  Play,
  Radar,
  Sparkles,
  Sprout,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  ActiveNavTab,
  CareerState,
  ClubUnitTrainingPlan,
  Language,
  NationId,
  Player,
  Position,
  PrimaryTrainingFocus,
  TeamTrainingSchedule,
  TrainingFocus,
  TrainingPeriodizationTemplateId,
  TrainingSessionKind,
  UnitTrainingDrillId,
  YouthCompetitionId,
  YouthMatch,
} from '../types/game';
import { formatCalendarDate, formatMoney, TEXT, tr } from '../i18n/translations';
import { getNationById } from '../data/globalLeagues';
import { getPositionCategory } from '../data/formations';
import { getPlayerScoutView } from '../engine/fmEngine';
import { getWonderkidGrowthStatus } from '../engine/playerProfileEngine';
import { getWonderkidTier } from '../engine/recruitmentOverhaulEngine';
import { getNextUserYouthMatch } from '../engine/youthCompetitionsEngine';
import { getNextGlobalYouthMatch } from '../engine/livingAcademyEngine';
import { ClubBadge } from './ClubBadge';

export type AcademyFacilityKey = 'pitch' | 'residence' | 'gym' | 'recruitment';

interface DevelopmentViewProps {
  career: CareerState;
  lang: Language;
  onNavigate?: (tab: ActiveNavTab, focusTarget?: string) => void;
  onUpgradeAcademyFacility?: (facilityKey: AcademyFacilityKey, cost: number) => void;
  onUpdateTeamTraining: (schedule: TeamTrainingSchedule) => void;
  onSelectTrainingTemplate?: (templateId: TrainingPeriodizationTemplateId) => void;
  onUpdateTrainingSlot?: (
    dayIdx: number,
    slotKey: 's1' | 's2' | 's3',
    kind: TrainingSessionKind,
  ) => void;
  onUpdateUnitDrill?: (unit: keyof ClubUnitTrainingPlan, drillId: UnitTrainingDrillId) => void;
  onUpdatePlayerTraining: (playerId: string, focus: TrainingFocus) => void;
  onUpdatePrimaryTrainingFocus?: (playerId: string, focus: PrimaryTrainingFocus) => void;
  onPromoteAcademy: (playerId: string) => void;
  onInspectPlayer: (player: Player) => void;
  onRunYouthIntakeTrial?: () => void;
  onSignYouthTrialist?: (trialistId: string) => void;
  onReleaseYouthTrialist?: (trialistId: string) => void;
  onSignAllRecommendedTrialists?: () => void;
  onUpdateYouthSquadPolicy?: (mode: 'MIRROR_SENIOR' | 'ATTACKING_433' | 'BALANCED_4231') => void;
  onToggleReserveEligibility?: (playerId: string) => void;
  onTakeOverYouthMatch?: (compId: YouthCompetitionId, match: YouthMatch) => void;
  onTakeOverGlobalYouthMatch?: (match: YouthMatch) => void;
  onAssignMentor?: (mentorId: string, menteeId: string) => void;
  onRemoveMentor?: (menteeId: string) => void;
  onSetAcademyRoleTarget?: (playerId: string, roleTarget: string) => void;
  onToggleFastTrack?: (playerId: string) => void;
  onLoanAcademyToDiv2?: (playerId: string) => void;
  onRecallAcademyLoan?: (playerId: string) => void;
  focusTarget?: string | null;
  onClearFocusTarget?: () => void;
}

type AcademySubTab = 'NETWORK' | 'MY_ACADEMY' | 'YOUTH_PLAYERS';

interface AcademyHubPin {
  id: string;
  isMain: boolean;
  labelId: string;
  labelEn: string;
  countryId: string;
  countryEn: string;
  x: number;
  y: number;
  level: number;
  youthCount: number;
  monthlyUpkeepIdr: number;
  specialtyId: string;
  specialtyEn: string;
}

const NATION_MAP_COORDS: Record<NationId, { x: number; y: number }> = {
  ENG: { x: 235, y: 82 },
  ESP: { x: 232, y: 103 },
  ITA: { x: 256, y: 100 },
  GER: { x: 254, y: 83 },
  FRA: { x: 241, y: 92 },
  NED: { x: 247, y: 80 },
  POR: { x: 224, y: 104 },
  JPN: { x: 422, y: 107 },
  KOR: { x: 406, y: 105 },
  KSA: { x: 304, y: 130 },
  CHN: { x: 382, y: 112 },
  QAT: { x: 315, y: 129 },
  AUS: { x: 416, y: 204 },
  THA: { x: 374, y: 148 },
  MAS: { x: 377, y: 162 },
  VIE: { x: 384, y: 148 },
  SGP: { x: 379, y: 166 },
  IDN: { x: 388, y: 175 },
  BRA: { x: 160, y: 188 },
  USA: { x: 96, y: 92 },
};

const NATIONALITY_FLAG_EMOJI: Record<string, string> = {
  Indonesia: '🇮🇩',
  England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  Spain: '🇪🇸',
  Italy: '🇮🇹',
  Germany: '🇩🇪',
  France: '🇫🇷',
  Netherlands: '🇳🇱',
  Portugal: '🇵🇹',
  Japan: '🇯🇵',
  'South Korea': '🇰🇷',
  'Saudi Arabia': '🇸🇦',
  China: '🇨🇳',
  Qatar: '🇶🇦',
  Australia: '🇦🇺',
  Thailand: '🇹🇭',
  Malaysia: '🇲🇾',
  Vietnam: '🇻🇳',
  Singapore: '🇸🇬',
  Brazil: '🇧🇷',
  Argentina: '🇦🇷',
  Nigeria: '🇳🇬',
  Ghana: '🇬🇭',
  Colombia: '🇨🇴',
  Uruguay: '🇺🇾',
  Croatia: '🇭🇷',
  Belgium: '🇧🇪',
  Morocco: '🇲🇦',
};

function getNationalityShortCode(nationality: string): string {
  const map: Record<string, string> = {
    Indonesia: 'IDN',
    England: 'ENG',
    Spain: 'ESP',
    Italy: 'ITA',
    Germany: 'GER',
    France: 'FRA',
    Netherlands: 'NED',
    Portugal: 'POR',
    Japan: 'JPN',
    'South Korea': 'KOR',
    'Saudi Arabia': 'KSA',
    China: 'CHN',
    Qatar: 'QAT',
    Australia: 'AUS',
    Thailand: 'THA',
    Malaysia: 'MAS',
    Vietnam: 'VIE',
    Singapore: 'SGP',
    Brazil: 'BRA',
    Argentina: 'ARG',
  };
  return map[nationality] ?? nationality.slice(0, 3).toUpperCase();
}

function getPosBadgeClass(pos: Position): string {
  const cat = getPositionCategory(pos);
  if (cat === 'GK') return 'border-amber-500/45 bg-amber-500/15 text-amber-300';
  if (cat === 'DEF') return 'border-sky-500/45 bg-sky-500/15 text-sky-300';
  if (cat === 'MID') return 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300';
  return 'border-rose-500/45 bg-rose-500/15 text-rose-300';
}

function getAbilityTier(ca: number): { label: string; cls: string } {
  if (ca >= 80) return { label: 'S', cls: 'border-amber-400/60 bg-amber-500/20 text-amber-200' };
  if (ca >= 72) return { label: 'A+', cls: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200' };
  if (ca >= 64) return { label: 'A', cls: 'border-sky-400/55 bg-sky-500/18 text-sky-200' };
  if (ca >= 56) return { label: 'B+', cls: 'border-indigo-400/50 bg-indigo-500/18 text-indigo-200' };
  if (ca >= 48) return { label: 'B', cls: 'border-slate-500/50 bg-slate-700/40 text-slate-200' };
  return { label: 'C', cls: 'border-slate-700 bg-slate-900/70 text-slate-400' };
}

function getReadinessMeta(
  p: Player,
  lang: Language,
): { label: string; cls: string } {
  if (p.academyReadiness === 'READY_PROMOTE' || p.ca >= 66) {
    return {
      label: lang === 'id' ? 'Siap Promosi' : 'Ready',
      cls: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300',
    };
  }
  if (p.academyReadiness === 'RAPID_GROWTH' || p.fastTrackSenior) {
    return {
      label: lang === 'id' ? 'Tumbuh Cepat' : 'Fast Track',
      cls: 'border-amber-500/45 bg-amber-500/15 text-amber-300',
    };
  }
  if (p.academyReadiness === 'LOAN_DIV2') {
    return {
      label: lang === 'id' ? 'Siap Pinjam' : 'Loan Ready',
      cls: 'border-sky-500/45 bg-sky-500/15 text-sky-300',
    };
  }
  return {
    label: lang === 'id' ? 'Akademi U-19' : 'U-19 Dev',
    cls: 'border-slate-700 bg-slate-900/70 text-slate-300',
  };
}

interface FacilityMeta {
  key: AcademyFacilityKey;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  nextBonusId: (nextLv: number) => string;
  nextBonusEn: (nextLv: number) => string;
  baseCostIdr: number;
  baseDays: number;
  Icon: React.FC<{ className?: string }>;
}

const FACILITY_META: FacilityMeta[] = [
  {
    key: 'pitch',
    labelId: 'LAPANGAN',
    labelEn: 'PITCHES',
    descId: 'Lapangan rumput hibrida untuk latihan teknik & taktik usia muda.',
    descEn: 'Hybrid grass pitches accelerating youth technical & tactical growth.',
    nextBonusId: (lv) => `+${Math.round(lv * 3)}% kecepatan progres teknik & kesiapan laga U-19.`,
    nextBonusEn: (lv) => `+${Math.round(lv * 3)}% youth technical growth & U-19 match sharpness.`,
    baseCostIdr: 8_500_000_000,
    baseDays: 14,
    Icon: Sprout,
  },
  {
    key: 'residence',
    labelId: 'ASRAMA',
    labelEn: 'RESIDENCE',
    descId: 'Asrama & edukasi akademi menjaga moral, disiplin, serta adaptasi talenta.',
    descEn: 'Youth boarding & education boosting morale, discipline, and retention.',
    nextBonusId: (lv) => `+${Math.round(lv * 2.5)}% stabilitas mental, determinasi & retensi talenta.`,
    nextBonusEn: (lv) => `+${Math.round(lv * 2.5)}% mental stability, determination & prospect retention.`,
    baseCostIdr: 7_500_000_000,
    baseDays: 21,
    Icon: Home,
  },
  {
    key: 'gym',
    labelId: 'GIMNASIUM',
    labelEn: 'GYMNASIUM',
    descId: 'Pusat kebugaran & sports science untuk stamina serta pencegahan cedera.',
    descEn: 'Performance gym & sports science boosting stamina and injury prevention.',
    nextBonusId: (lv) => `+${Math.round(lv * 3)}% perkembangan fisik & -${Math.min(35, lv * 3)}% risiko cedera muda.`,
    nextBonusEn: (lv) => `+${Math.round(lv * 3)}% physical growth & -${Math.min(35, lv * 3)}% youth injury risk.`,
    baseCostIdr: 9_000_000_000,
    baseDays: 18,
    Icon: Dumbbell,
  },
  {
    key: 'recruitment',
    labelId: 'REKRUTMEN',
    labelEn: 'RECRUITMENT',
    descId: 'Jaringan pencari bakat junior untuk kualitas asupan & wonderkid baru.',
    descEn: 'Junior scouting network raising annual youth intake ceiling & wonderkids.',
    nextBonusId: (lv) => `+${Math.round(lv * 2)} batas potensi asupan baru & peluang Generasi Emas.`,
    nextBonusEn: (lv) => `+${Math.round(lv * 2)} intake potential ceiling & Golden Generation odds.`,
    baseCostIdr: 10_000_000_000,
    baseDays: 16,
    Icon: Radar,
  },
];

export const DevelopmentView: React.FC<DevelopmentViewProps> = ({
  career,
  lang,
  onUpgradeAcademyFacility,
  onPromoteAcademy,
  onInspectPlayer,
  onRunYouthIntakeTrial,
  onSignYouthTrialist,
  onReleaseYouthTrialist,
  onSignAllRecommendedTrialists,
  onTakeOverYouthMatch,
  onTakeOverGlobalYouthMatch,
}) => {
  const [subTab, setSubTab] = useState<AcademySubTab>('NETWORK');
  const [selectedHubId, setSelectedHubId] = useState<string>('main');
  const [selectedFacility, setSelectedFacility] = useState<AcademyFacilityKey>('pitch');
  const [intakeDrawerOpen, setIntakeDrawerOpen] = useState(false);
  const [upgradeToast, setUpgradeToast] = useState<string | null>(null);

  const userClub = career.clubs[career.userClubId];
  const activeNationId: NationId = userClub.nationId ?? 'IDN';
  const nationMeta = getNationById(activeNationId);

  // Backward-compatible 1..10 facility levels derived safely from IndexedDB saves
  const defaultBaseLevel = Math.max(1, Math.min(10, Math.round((userClub.finances.academyLevel ?? 6) / 2)));
  const facilities = useMemo(
    () => ({
      pitch: userClub.finances.academyFacilities?.pitch ?? defaultBaseLevel,
      residence: userClub.finances.academyFacilities?.residence ?? Math.max(1, defaultBaseLevel - 1),
      gym: userClub.finances.academyFacilities?.gym ?? defaultBaseLevel,
      recruitment: userClub.finances.academyFacilities?.recruitment ?? defaultBaseLevel,
    }),
    [userClub.finances.academyFacilities, defaultBaseLevel],
  );

  const avgAcademyTier10 = useMemo(
    () => Math.max(1, Math.min(10, Math.round((facilities.pitch + facilities.residence + facilities.gym + facilities.recruitment) / 4))),
    [facilities],
  );

  // Youth players connected directly to career state & livingAcademyEngine fields
  const youthPlayers = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.clubId === career.userClubId &&
            p.isAcademy &&
            !(p.isLoanedOut && p.loanedFromClubId === career.userClubId),
        )
        .sort((a, b) => b.dynamicPa - a.dynamicPa || b.ca - a.ca),
    [career.players, career.userClubId],
  );

  const nextYouthMatch = useMemo(() => {
    const globalM = getNextGlobalYouthMatch(career);
    if (globalM) return { isGlobal: true as const, match: globalM };
    const idnM = getNextUserYouthMatch(career);
    if (idnM) return { isGlobal: false as const, compId: idnM.competitionId, match: idnM };
    return null;
  }, [career]);

  const pendingTrialists = useMemo(
    () => (career.youthIntake?.trialists ?? []).filter((t) => t.status === 'PENDING'),
    [career.youthIntake],
  );

  // Next youth intake date (March 15 of current or next year)
  const nextIntakeISO = useMemo(() => {
    const [yrStr, moStr] = career.currentDate.split('-');
    const yr = Number(yrStr) || 2025;
    const mo = Number(moStr) || 7;
    const targetYr = mo >= 4 ? yr + 1 : yr;
    return `${targetYr}-03-15`;
  }, [career.currentDate]);

  // World network hubs: Main academy at user's nation + 4 global satellite academies
  const networkHubs: AcademyHubPin[] = useMemo(() => {
    const mainCoord = NATION_MAP_COORDS[activeNationId] ?? { x: 388, y: 175 };
    const mainUpkeep = avgAcademyTier10 * 480_000_000;
    const hubs: AcademyHubPin[] = [
      {
        id: 'main',
        isMain: true,
        labelId: userClub.name,
        labelEn: userClub.name,
        countryId: nationMeta?.nameId ?? 'Indonesia',
        countryEn: nationMeta?.nameEn ?? 'Indonesia',
        x: mainCoord.x,
        y: mainCoord.y,
        level: avgAcademyTier10,
        youthCount: youthPlayers.length,
        monthlyUpkeepIdr: mainUpkeep,
        specialtyId: 'Pusat Pembinaan Utama',
        specialtyEn: 'Primary Youth Hub',
      },
      {
        id: 'sat_eu',
        isMain: false,
        labelId: 'Satelit Eropa Barat',
        labelEn: 'Western Europe Satellite',
        countryId: 'Belanda & Spanyol',
        countryEn: 'Netherlands & Spain',
        x: 244,
        y: 92,
        level: Math.max(1, Math.min(10, facilities.recruitment)),
        youthCount: Math.max(2, Math.round(facilities.recruitment * 0.7)),
        monthlyUpkeepIdr: Math.round(facilities.recruitment * 180_000_000),
        specialtyId: 'Playmaker & Teknik',
        specialtyEn: 'Playmakers & Technique',
      },
      {
        id: 'sat_sa',
        isMain: false,
        labelId: 'Satelit Amerika Selatan',
        labelEn: 'South America Satellite',
        countryId: 'Brasil & Argentina',
        countryEn: 'Brazil & Argentina',
        x: 158,
        y: 190,
        level: Math.max(1, Math.min(10, Math.round((facilities.recruitment + 1) / 1.2))),
        youthCount: Math.max(2, Math.round(facilities.recruitment * 0.6)),
        monthlyUpkeepIdr: Math.round(facilities.recruitment * 165_000_000),
        specialtyId: 'Dribel & Penyerang Kreatif',
        specialtyEn: 'Flair & Creative Forwards',
      },
      {
        id: 'sat_af',
        isMain: false,
        labelId: 'Satelit Afrika Barat',
        labelEn: 'West Africa Satellite',
        countryId: 'Nigeria & Ghana',
        countryEn: 'Nigeria & Ghana',
        x: 245,
        y: 155,
        level: Math.max(1, Math.min(10, Math.round((facilities.gym + facilities.recruitment) / 2))),
        youthCount: Math.max(1, Math.round(facilities.gym * 0.5)),
        monthlyUpkeepIdr: Math.round(facilities.gym * 120_000_000),
        specialtyId: 'Kecepatan & Atletisme',
        specialtyEn: 'Pace & Athleticism',
      },
      {
        id: 'sat_ea',
        isMain: false,
        labelId: 'Satelit Asia Timur',
        labelEn: 'East Asia Satellite',
        countryId: 'Jepang & Korea Selatan',
        countryEn: 'Japan & South Korea',
        x: 416,
        y: 108,
        level: Math.max(1, Math.min(10, facilities.pitch)),
        youthCount: Math.max(2, Math.round(facilities.pitch * 0.55)),
        monthlyUpkeepIdr: Math.round(facilities.pitch * 150_000_000),
        specialtyId: 'Disiplin Taktik & Stamina',
        specialtyEn: 'Tactical Discipline & Stamina',
      },
    ];
    // Avoid overlapping a satellite directly on top of main hub
    return hubs.filter((h) => h.isMain || Math.hypot(h.x - mainCoord.x, h.y - mainCoord.y) > 22);
  }, [userClub, nationMeta, avgAcademyTier10, youthPlayers.length, facilities]);

  const activeHub = networkHubs.find((h) => h.id === selectedHubId) ?? networkHubs[0];
  const activeFacilityMeta = FACILITY_META.find((f) => f.key === selectedFacility) ?? FACILITY_META[0];
  const activeFacilityLv = facilities[selectedFacility];
  const isMaxLevel = activeFacilityLv >= 10;
  const upgradeCostIdr = Math.round(activeFacilityMeta.baseCostIdr * Math.pow(1.38, activeFacilityLv - 1));
  const constructionDays = activeFacilityMeta.baseDays + activeFacilityLv * 3;
  const canAffordUpgrade = userClub.finances.balance >= upgradeCostIdr && !isMaxLevel;

  const handleUpgradeClick = () => {
    if (!canAffordUpgrade || !onUpgradeAcademyFacility) return;
    onUpgradeAcademyFacility(selectedFacility, upgradeCostIdr);
    const label = lang === 'id' ? activeFacilityMeta.labelId : activeFacilityMeta.labelEn;
    setUpgradeToast(
      lang === 'id'
        ? `${label} ditingkatkan ke Tingkat ${activeFacilityLv + 1}!`
        : `${label} upgraded to Level ${activeFacilityLv + 1}!`,
    );
    window.setTimeout(() => setUpgradeToast(null), 3500);
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* 1. Classic Royal-Blue Academy Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3b82f6]/40 bg-gradient-to-r from-[#1d63dc] via-[#1a54be] to-[#123884] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <ClubBadge
            shortName={userClub.shortName}
            primaryColor={userClub.primaryColor}
            secondaryColor={userClub.secondaryColor}
            size={32}
          />
          <div className="min-w-0">
            <h1 className="truncate font-display text-base font-bold tracking-wide text-white">
              {tr(lang, TEXT.teamHub.yourAcademy)}
            </h1>
            <p className="truncate text-xs font-medium text-sky-100/85">
              {userClub.name} · Lv {avgAcademyTier10}/10
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {pendingTrialists.length > 0 && (
            <button
              type="button"
              onClick={() => setIntakeDrawerOpen(true)}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-amber-300/60 bg-amber-500/25 px-3 text-xs font-bold text-amber-100 transition-colors hover:bg-amber-500/35 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {lang === 'id' ? 'Asupan Baru' : 'New Intake'} ({pendingTrialists.length})
              </span>
            </button>
          )}
          <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-slate-950/40 px-3 py-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-200/80">
              {lang === 'id' ? 'ANGGARAN' : 'BUDGET'}
            </span>
            <span className="font-mono text-xs font-bold text-white tabular-nums">
              {formatMoney(userClub.finances.balance, lang, true)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Classic 3 Academy Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0E172A] p-1">
        {(
          [
            { id: 'NETWORK' as AcademySubTab, label: tr(lang, TEXT.teamHub.worldNetwork), Icon: Globe2 },
            { id: 'MY_ACADEMY' as AcademySubTab, label: tr(lang, TEXT.teamHub.myAcademy), Icon: Building2 },
            {
              id: 'YOUTH_PLAYERS' as AcademySubTab,
              label: `${tr(lang, TEXT.teamHub.youthPlayers)} (${youthPlayers.length})`,
              Icon: Users,
            },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex min-h-[42px] min-w-[104px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 font-display text-xs tracking-wider transition-colors whitespace-nowrap sm:min-w-[140px] ${
                active
                  ? 'bg-[#1d63dc] font-bold text-white shadow-sm'
                  : 'font-semibold text-slate-300 hover:bg-[#152238] hover:text-white'
              }`}
            >
              <tab.Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Sub-Tab Main Content */}
      {subTab === 'NETWORK' && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#071021] p-3 lg:grid-cols-12">
          <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden rounded-lg border border-slate-800/70 bg-[#060D1C] sm:min-h-[360px] lg:col-span-8">
          {/* Stylized World Globe Map SVG */}
          <svg
            viewBox="0 0 520 260"
            preserveAspectRatio="xMidYMid meet"
            className="h-full w-full select-none"
            aria-label={lang === 'id' ? 'Peta Jaringan Akademi Dunia' : 'Global Academy Network Map'}
          >
            <defs>
              <radialGradient id="oceanGlow" cx="46%" cy="50%" r="60%">
                <stop offset="0%" stopColor="#10254a" />
                <stop offset="100%" stopColor="#060d1c" />
              </radialGradient>
              <linearGradient id="landGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e365c" />
                <stop offset="100%" stopColor="#132440" />
              </linearGradient>
            </defs>

            <rect width="520" height="260" fill="url(#oceanGlow)" />

            {/* Subtle latitude / longitude grid */}
            <g stroke="#1b3358" strokeWidth="0.5" strokeDasharray="3 4" opacity="0.65">
              <line x1="0" y1="65" x2="520" y2="65" />
              <line x1="0" y1="130" x2="520" y2="130" />
              <line x1="0" y1="195" x2="520" y2="195" />
              <line x1="130" y1="0" x2="130" y2="260" />
              <line x1="260" y1="0" x2="260" y2="260" />
              <line x1="390" y1="0" x2="390" y2="260" />
            </g>

            {/* Stylized Continent Silhouettes */}
            <g fill="url(#landGrad)" stroke="#2b4c7e" strokeWidth="0.8">
              {/* North America */}
              <path d="M52,54 L105,42 L152,58 L146,88 L122,112 L106,126 L88,120 L70,96 L50,76 Z" />
              {/* South America */}
              <path d="M126,136 L160,142 L180,168 L170,206 L148,236 L134,226 L128,186 L118,158 Z" />
              {/* Europe */}
              <path d="M218,62 L258,52 L288,66 L282,92 L262,106 L236,108 L220,96 Z" />
              {/* Africa */}
              <path d="M222,116 L272,114 L298,142 L292,184 L268,218 L248,214 L236,174 L216,144 Z" />
              {/* Asia */}
              <path d="M286,58 L368,52 L428,74 L434,110 L402,138 L374,154 L344,144 L314,138 L292,114 Z" />
              {/* SE Asia / Indonesia Archipelago */}
              <path d="M366,162 L386,168 L408,173 L418,180 L398,182 L374,176 Z" />
              {/* Japan */}
              <path d="M420,98 L430,104 L424,116 L416,112 Z" />
              {/* Australia */}
              <path d="M388,192 L434,190 L446,214 L426,232 L392,224 L382,208 Z" />
            </g>

            {/* Connection Arcs from Main Academy to Satellite Hubs */}
            {networkHubs
              .filter((h) => !h.isMain)
              .map((sat) => {
                const main = networkHubs[0];
                const midX = (main.x + sat.x) / 2;
                const midY = Math.min(main.y, sat.y) - 24;
                const isSelected = activeHub.id === sat.id;
                return (
                  <path
                    key={`arc_${sat.id}`}
                    d={`M ${main.x} ${main.y} Q ${midX} ${midY} ${sat.x} ${sat.y}`}
                    fill="none"
                    stroke={isSelected ? '#38BDF8' : '#1d63dc'}
                    strokeWidth={isSelected ? 1.8 : 1.1}
                    strokeDasharray="4 3"
                    opacity={isSelected ? 0.95 : 0.55}
                  />
                );
              })}

            {/* Interactive Academy Location Pins */}
            {networkHubs.map((hub) => {
              const isSelected = activeHub.id === hub.id;
              return (
                <g
                  key={hub.id}
                  transform={`translate(${hub.x}, ${hub.y})`}
                  onClick={() => setSelectedHubId(hub.id)}
                  className="cursor-pointer"
                >
                  {hub.isMain && (
                    <circle
                      r={isSelected ? 15 : 12}
                      fill="#1d63dc"
                      opacity="0.28"
                    />
                  )}
                  <circle
                    r={isSelected ? 8 : 6}
                    fill={hub.isMain ? '#F59E0B' : isSelected ? '#38BDF8' : '#1d63dc'}
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                  <text
                    y={hub.isMain ? -12 : -10}
                    textAnchor="middle"
                    fill="#E2E8F0"
                    fontSize="7.5"
                    fontWeight="700"
                    style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
                  >
                    {hub.isMain
                      ? lang === 'id'
                        ? 'AKADEMI UTAMA'
                        : 'MAIN ACADEMY'
                      : lang === 'id'
                      ? hub.countryId.split('&')[0].trim()
                      : hub.countryEn.split('&')[0].trim()}
                  </text>
                </g>
              );
            })}
          </svg>

            {/* Compact Legend Top-Left */}
            <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-2 rounded border border-slate-700/70 bg-[#0B1426]/85 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-sm">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                {lang === 'id' ? 'Akademi utama' : 'Main academy'}
              </span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#1d63dc]" />
                {lang === 'id' ? 'Satelit global' : 'Global satellites'}
              </span>
            </div>
          </div>

          {/* Hub Detail Card (Cleanly docked right on desktop, stacked cleanly below on mobile) */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 font-display text-[9px] font-bold tracking-wider ${
                    activeHub.isMain
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {activeHub.isMain
                    ? tr(lang, TEXT.teamHub.mainAcademy)
                    : tr(lang, TEXT.teamHub.satelliteAcademy)}
                </span>
                <span className="text-[10px] font-medium text-slate-400">
                  {lang === 'id' ? activeHub.countryId : activeHub.countryEn}
                </span>
              </div>

              <div>
                <h2 className="truncate font-display text-sm font-bold text-white">
                  {lang === 'id' ? activeHub.labelId : activeHub.labelEn}
                </h2>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  {lang === 'id' ? activeHub.specialtyId : activeHub.specialtyEn}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div className="rounded border border-slate-800 bg-[#070D1A] p-1.5">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    {lang === 'id' ? 'PEMAIN MUDA' : 'YOUTH'}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                    {activeHub.youthCount}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-[#070D1A] p-1.5">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    {tr(lang, TEXT.teamHub.academyLevel)}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
                    Lv {activeHub.level}/10
                  </div>
                </div>
                <div className="col-span-2 flex items-center justify-between rounded border border-slate-800 bg-[#070D1A] px-2 py-1.5">
                  <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    {tr(lang, TEXT.teamHub.upkeep)}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                    {formatMoney(activeHub.monthlyUpkeepIdr, lang, true)}/
                    {lang === 'id' ? 'bln' : 'mo'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSubTab('MY_ACADEMY')}
              className="gt-pressable mt-2 flex h-8 w-full shrink-0 items-center justify-center gap-1.5 rounded bg-[#1d63dc] px-3 font-display text-[11px] font-bold tracking-wider text-white transition-colors hover:bg-[#256ee8]"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>{tr(lang, TEXT.teamHub.enterAcademy)}</span>
            </button>
          </div>
        </div>
      )}

      {subTab === 'MY_ACADEMY' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Column (lg:col-span-3): Academy Info, Next Intake & 4 Selectable Facilities */}
          <div className="flex flex-col gap-2.5 lg:col-span-3">
            <div className="shrink-0 rounded-lg border border-slate-800/90 bg-[#0B1426] p-2">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate font-display text-xs font-bold text-white">
                  {userClub.shortName} {lang === 'id' ? 'Akademi' : 'Academy'}
                </span>
                <span className="rounded bg-[#1d63dc]/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#38BDF8] tabular-nums">
                  Lv {avgAcademyTier10}/10
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                <Calendar className="h-3 w-3 shrink-0 text-amber-400" />
                <span className="truncate">
                  {tr(lang, TEXT.teamHub.nextIntake)}:{' '}
                  <strong className="font-mono text-slate-200">
                    {formatCalendarDate(nextIntakeISO, lang, false)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex flex-1 flex-col gap-1">
              {FACILITY_META.map((fac) => {
                const lv = facilities[fac.key];
                const isSelected = selectedFacility === fac.key;
                return (
                  <button
                    key={fac.key}
                    type="button"
                    onClick={() => setSelectedFacility(fac.key)}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-[#1d63dc] bg-[#1d63dc]/20 text-white'
                        : 'border-slate-800/90 bg-[#0B1426] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <fac.Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isSelected ? 'text-[#38BDF8]' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate font-display text-[11px] font-bold tracking-wider">
                        {lang === 'id' ? fac.labelId : fac.labelEn}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        isSelected
                          ? 'bg-[#1d63dc] text-white'
                          : 'bg-[#070D1A] text-slate-300'
                      }`}
                    >
                      Lv {lv}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center Column (lg:col-span-5): Clean Isometric Academy Illustration with Interactive Hotspots */}
          <div className="relative flex min-h-[260px] flex-col items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-b from-[#0A1529] to-[#070E1D] p-3 lg:col-span-5 lg:min-h-[340px]">
            {upgradeToast && (
              <div className="absolute top-2 left-2 right-2 z-20 rounded border border-emerald-500/50 bg-emerald-950/90 px-2.5 py-1 text-center text-[11px] font-semibold text-emerald-200 shadow-lg">
                {upgradeToast}
              </div>
            )}

            <svg
              viewBox="0 0 420 260"
              preserveAspectRatio="xMidYMid meet"
              className="h-full max-h-full w-full select-none"
              aria-label={lang === 'id' ? 'Ilustrasi Isometrik Kompleks Akademi' : 'Isometric Academy Complex Illustration'}
            >
              {/* Isometric Campus Base Slab */}
              <polygon
                points="210,22 396,120 210,238 24,120"
                fill="#0D1C34"
                stroke="#254270"
                strokeWidth="1.5"
              />
              <polygon
                points="24,120 210,238 210,248 24,130"
                fill="#091324"
              />
              <polygon
                points="396,120 210,238 210,248 396,130"
                fill="#070E1C"
              />

              {/* Campus Walkways */}
              <line x1="115" y1="70" x2="305" y2="178" stroke="#1E3A5F" strokeWidth="5" />
              <line x1="305" y1="70" x2="115" y2="178" stroke="#1E3A5F" strokeWidth="5" />

              {/* 1. LAPANGAN (Isometric Hybrid Pitch — Bottom-Left Zone) */}
              <g
                onClick={() => setSelectedFacility('pitch')}
                className="cursor-pointer"
              >
                <polygon
                  points="132,126 206,168 144,204 70,162"
                  fill={selectedFacility === 'pitch' ? '#10B981' : '#0D7A56'}
                  stroke={selectedFacility === 'pitch' ? '#6EE7B7' : '#34D399'}
                  strokeWidth={selectedFacility === 'pitch' ? 2.4 : 1.2}
                />
                {/* Pitch white markings */}
                <line x1="101" y1="144" x2="175" y2="186" stroke="#ECFDF5" strokeWidth="1" opacity="0.8" />
                <ellipse cx="138" cy="165" rx="13" ry="7.5" fill="none" stroke="#ECFDF5" strokeWidth="1" opacity="0.8" />
                {/* Hotspot pill */}
                <g transform="translate(138, 165)">
                  <rect
                    x="-34"
                    y="-10"
                    width="68"
                    height="18"
                    rx="4"
                    fill={selectedFacility === 'pitch' ? '#1d63dc' : '#081224'}
                    stroke={selectedFacility === 'pitch' ? '#93C5FD' : '#334155'}
                    strokeWidth="1"
                  />
                  <text y="2" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="700">
                    {lang === 'id' ? 'LAPANGAN' : 'PITCHES'} · {facilities.pitch}
                  </text>
                </g>
              </g>

              {/* 2. ASRAMA (Isometric Youth Residence Building — Top-Left Zone) */}
              <g
                onClick={() => setSelectedFacility('residence')}
                className="cursor-pointer"
              >
                {/* Left Wall */}
                <polygon
                  points="116,74 166,102 166,130 116,102"
                  fill={selectedFacility === 'residence' ? '#2563EB' : '#1E3A6D'}
                  stroke={selectedFacility === 'residence' ? '#93C5FD' : '#3B82F6'}
                  strokeWidth="1.2"
                />
                {/* Right Wall */}
                <polygon
                  points="166,102 204,80 204,108 166,130"
                  fill={selectedFacility === 'residence' ? '#1D4ED8' : '#152A50'}
                  stroke={selectedFacility === 'residence' ? '#93C5FD' : '#3B82F6'}
                  strokeWidth="1.2"
                />
                {/* Roof */}
                <polygon
                  points="154,52 204,80 166,102 116,74"
                  fill={selectedFacility === 'residence' ? '#38BDF8' : '#2B518A'}
                  stroke="#93C5FD"
                  strokeWidth={selectedFacility === 'residence' ? 2 : 1}
                />
                {/* Hotspot pill */}
                <g transform="translate(158, 74)">
                  <rect
                    x="-34"
                    y="-10"
                    width="68"
                    height="18"
                    rx="4"
                    fill={selectedFacility === 'residence' ? '#1d63dc' : '#081224'}
                    stroke={selectedFacility === 'residence' ? '#93C5FD' : '#334155'}
                    strokeWidth="1"
                  />
                  <text y="2" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="700">
                    {lang === 'id' ? 'ASRAMA' : 'RESIDENCE'} · {facilities.residence}
                  </text>
                </g>
              </g>

              {/* 3. GIMNASIUM (Isometric Sports Science Pavilion — Top-Right Zone) */}
              <g
                onClick={() => setSelectedFacility('gym')}
                className="cursor-pointer"
              >
                <polygon
                  points="226,80 278,108 278,132 226,104"
                  fill={selectedFacility === 'gym' ? '#0284C7' : '#163B5C'}
                  stroke={selectedFacility === 'gym' ? '#7DD3FC' : '#38BDF8'}
                  strokeWidth="1.2"
                />
                <polygon
                  points="278,108 318,86 318,110 278,132"
                  fill={selectedFacility === 'gym' ? '#0369A1' : '#0F2A44'}
                  stroke={selectedFacility === 'gym' ? '#7DD3FC' : '#38BDF8'}
                  strokeWidth="1.2"
                />
                <polygon
                  points="266,58 318,86 278,108 226,80"
                  fill={selectedFacility === 'gym' ? '#38BDF8' : '#1E4E78'}
                  stroke="#BAE6FD"
                  strokeWidth={selectedFacility === 'gym' ? 2 : 1}
                />
                <g transform="translate(272, 80)">
                  <rect
                    x="-38"
                    y="-10"
                    width="76"
                    height="18"
                    rx="4"
                    fill={selectedFacility === 'gym' ? '#1d63dc' : '#081224'}
                    stroke={selectedFacility === 'gym' ? '#93C5FD' : '#334155'}
                    strokeWidth="1"
                  />
                  <text y="2" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="700">
                    {lang === 'id' ? 'GIMNASIUM' : 'GYM'} · {facilities.gym}
                  </text>
                </g>
              </g>

              {/* 4. REKRUTMEN (Isometric Scouting & Analytics Center — Bottom-Right Zone) */}
              <g
                onClick={() => setSelectedFacility('recruitment')}
                className="cursor-pointer"
              >
                <polygon
                  points="224,158 276,188 276,208 224,178"
                  fill={selectedFacility === 'recruitment' ? '#D97706' : '#4A3514'}
                  stroke={selectedFacility === 'recruitment' ? '#FDE68A' : '#F59E0B'}
                  strokeWidth="1.2"
                />
                <polygon
                  points="276,188 320,162 320,182 276,208"
                  fill={selectedFacility === 'recruitment' ? '#B45309' : '#36260E'}
                  stroke={selectedFacility === 'recruitment' ? '#FDE68A' : '#F59E0B'}
                  strokeWidth="1.2"
                />
                <polygon
                  points="268,134 320,162 276,188 224,158"
                  fill={selectedFacility === 'recruitment' ? '#F59E0B' : '#694917'}
                  stroke="#FDE68A"
                  strokeWidth={selectedFacility === 'recruitment' ? 2 : 1}
                />
                {/* Radar Dish */}
                <circle cx="272" cy="154" r="9" fill="none" stroke="#FEF3C7" strokeWidth="1.2" opacity="0.9" />
                <circle cx="272" cy="154" r="3" fill="#FEF3C7" />
                <g transform="translate(274, 166)">
                  <rect
                    x="-40"
                    y="-10"
                    width="80"
                    height="18"
                    rx="4"
                    fill={selectedFacility === 'recruitment' ? '#1d63dc' : '#081224'}
                    stroke={selectedFacility === 'recruitment' ? '#93C5FD' : '#334155'}
                    strokeWidth="1"
                  />
                  <text y="2" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="700">
                    {lang === 'id' ? 'REKRUTMEN' : 'SCOUTING'} · {facilities.recruitment}
                  </text>
                </g>
              </g>
            </svg>
          </div>

          {/* Right Column (lg:col-span-4): Selected Facility Upgrade Card */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[9px] font-bold uppercase tracking-widest text-[#38BDF8]">
                    {tr(lang, TEXT.teamHub.facility)}
                  </div>
                  <h2 className="font-display text-sm font-bold text-white">
                    {lang === 'id' ? activeFacilityMeta.labelId : activeFacilityMeta.labelEn}
                  </h2>
                </div>
                <span className="rounded border border-[#1d63dc]/60 bg-[#1d63dc]/20 px-2 py-0.5 font-mono text-xs font-bold text-white tabular-nums">
                  {activeFacilityLv}/10
                </span>
              </div>

              {/* 10-Segment Level Bar */}
              <div className="grid grid-cols-10 gap-1" aria-label={`Level ${activeFacilityLv} of 10`}>
                {Array.from({ length: 10 }, (_, idx) => {
                  const filled = idx < activeFacilityLv;
                  const isNext = idx === activeFacilityLv && !isMaxLevel;
                  return (
                    <div
                      key={idx}
                      className={`h-2 rounded-sm transition-colors ${
                        filled
                          ? 'bg-[#1d63dc]'
                          : isNext
                          ? 'bg-amber-400/50 ring-1 ring-amber-400/80'
                          : 'bg-slate-800'
                      }`}
                    />
                  );
                })}
              </div>

              <p className="text-[11px] leading-snug text-slate-300">
                {lang === 'id' ? activeFacilityMeta.descId : activeFacilityMeta.descEn}
              </p>

              {/* Next-Tier Preview */}
              <div className="rounded border border-slate-800 bg-[#070D1A] p-2">
                <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-400">
                  {isMaxLevel
                    ? lang === 'id'
                      ? 'TINGKAT MAKSIMAL TERCAPAI'
                      : 'MAX LEVEL REACHED'
                    : lang === 'id'
                    ? `PRATINJAU TINGKAT ${activeFacilityLv + 1}`
                    : `LEVEL ${activeFacilityLv + 1} PREVIEW`}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-200">
                  {lang === 'id'
                    ? activeFacilityMeta.nextBonusId(Math.min(10, activeFacilityLv + 1))
                    : activeFacilityMeta.nextBonusEn(Math.min(10, activeFacilityLv + 1))}
                </p>
              </div>

              {/* Investment & Construction Days */}
              {!isMaxLevel && (
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded border border-slate-800 bg-[#070D1A] px-2 py-1.5">
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                      {tr(lang, TEXT.teamHub.investment)}
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-xs font-bold tabular-nums ${
                        canAffordUpgrade ? 'text-amber-300' : 'text-rose-400'
                      }`}
                    >
                      {formatMoney(upgradeCostIdr, lang, true)}
                    </div>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#070D1A] px-2 py-1.5">
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                      {tr(lang, TEXT.teamHub.construction)}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-bold text-slate-100 tabular-nums">
                      {constructionDays} {lang === 'id' ? 'hari' : 'days'}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Gold Upgrade CTA Button */}
            <button
              type="button"
              disabled={!canAffordUpgrade || !onUpgradeAcademyFacility}
              onClick={handleUpgradeClick}
              className={`gt-pressable mt-2 flex h-9 w-full shrink-0 items-center justify-center rounded font-display text-[11px] font-bold tracking-wider transition-all ${
                canAffordUpgrade && onUpgradeAcademyFacility
                  ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 text-slate-950 hover:brightness-105'
                  : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
              }`}
            >
              {isMaxLevel
                ? lang === 'id'
                  ? 'FASILITAS MAKSIMAL (LV 10)'
                  : 'MAX FACILITY LEVEL (LV 10)'
                : !canAffordUpgrade
                ? lang === 'id'
                  ? 'DANA BELUM MENCUKUPI'
                  : 'INSUFFICIENT FUNDS'
                : lang === 'id'
                ? `TINGKATKAN KE TINGKAT ${activeFacilityLv + 1}`
                : `UPGRADE TO LEVEL ${activeFacilityLv + 1}`}
            </button>
          </div>
        </div>
      )}

      {subTab === 'YOUTH_PLAYERS' && (
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
          {/* Youth Roster Count Badge + Living Academy Match/Intake Quick Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0A1222] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="rounded bg-[#1d63dc] px-2.5 py-0.5 font-display text-[11px] font-bold tracking-wider text-white">
                {lang === 'id' ? 'PEMAIN MUDA' : 'YOUTH PLAYERS'} {youthPlayers.length}
              </span>
              <span className="hidden text-xs text-slate-400 sm:inline">
                {lang === 'id'
                  ? 'Klik pemain untuk detail atau promosikan langsung ke tim utama'
                  : 'Click a prospect for details or promote directly to the first team'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {nextYouthMatch && (
                <button
                  type="button"
                  onClick={() => {
                    if (nextYouthMatch.isGlobal) onTakeOverGlobalYouthMatch?.(nextYouthMatch.match);
                    else onTakeOverYouthMatch?.(nextYouthMatch.compId, nextYouthMatch.match);
                  }}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap"
                >
                  <Play className="h-3 w-3" />
                  <span>{lang === 'id' ? 'Laga U-19' : 'U-19 Match'}</span>
                </button>
              )}
              {pendingTrialists.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIntakeDrawerOpen(true)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {lang === 'id' ? 'Asupan' : 'Intake'} ({pendingTrialists.length})
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Wonderkid Promotion Spotlight Cards */}
          {youthPlayers.length > 0 && (() => {
            const spotlight = [...youthPlayers]
              .sort((a, b) => (b.dynamicPa * 1.15 + b.ca * 0.4 - b.age * 1.2) - (a.dynamicPa * 1.15 + a.ca * 0.4 - a.age * 1.2))
              .slice(0, 3);
            const focusLabel = (p: Player) => {
              const focus = p.trainingFocus;
              if (focus && focus !== 'Balanced') return focus;
              if (p.position === 'GK') return lang === 'id' ? 'Refleks & Distribusi' : 'Reflexes & Dist.';
              if (p.position === 'CB') return lang === 'id' ? 'Duel Udara & Posisi' : 'Aerial & Positioning';
              if (p.position === 'LB' || p.position === 'RB') return lang === 'id' ? 'Stamina & Umpan Silang' : 'Stamina & Crossing';
              if (p.position === 'DM' || p.position === 'CM') return lang === 'id' ? 'Umpan & Keputusan' : 'Passing & Decisions';
              return lang === 'id' ? 'Finishing & Akselerasi' : 'Finishing & Pace';
            };
            return (
              <div className="border-b border-slate-800 bg-[#0A1324] px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'id' ? 'Kandidat Promosi Wonderkid & Fokus Latihan' : 'Wonderkid Promotion Cards & Training Focus'}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {lang === 'id' ? 'Top 3 potensi akademi' : 'Top 3 academy prospects'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  {spotlight.map((p) => {
                    const scout = getPlayerScoutView(p, career);
                    const potRange = scout.paMin === scout.paMax ? `${scout.paMin}` : `${scout.paMin}-${scout.paMax}`;
                    const readiness = getReadinessMeta(p, lang);
                    const wkTier = getWonderkidTier(p);
                    const headroom = Math.max(0, p.dynamicPa - p.ca);
                    return (
                      <div
                        key={`wk_${p.id}`}
                        onClick={() => onInspectPlayer(p)}
                        className="flex cursor-pointer flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-[#0E182D] p-2.5 transition-colors hover:border-[#38BDF8]/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-200">
                                {p.position}
                              </span>
                              <span className="truncate font-display text-xs font-bold text-white">
                                {p.name}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                              <span className="font-mono tabular-nums">{p.age} {lang === 'id' ? 'th' : 'y'}</span>
                              <span>·</span>
                              <span className="font-mono text-slate-200 tabular-nums">
                                CA {p.ca} → <strong className="text-[#38BDF8]">PA {potRange}</strong>
                              </span>
                              {headroom >= 18 && (
                                <span className="font-mono text-emerald-300 tabular-nums">+{headroom}</span>
                              )}
                            </div>
                          </div>
                          {wkTier.tier !== 'NONE' && (
                            <span className={`shrink-0 rounded border px-1 py-0.5 text-[9px] font-bold ${wkTier.badgeClass}`}>
                              {lang === 'id' ? wkTier.labelId : wkTier.labelEn}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <div className="min-w-0">
                            <div className="truncate text-[10px] text-slate-400">
                              {lang === 'id' ? 'Fokus:' : 'Focus:'}{' '}
                              <span className="font-medium text-slate-200">{focusLabel(p)}</span>
                            </div>
                            <span className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[9.5px] font-semibold leading-none ${readiness.cls}`}>
                              {readiness.label}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPromoteAcademy(p.id);
                            }}
                            className="gt-pressable inline-flex h-7 shrink-0 items-center gap-1 rounded border border-emerald-500/50 bg-emerald-500/15 px-2 font-display text-[10px] font-bold tracking-wider text-emerald-300 transition-colors hover:bg-emerald-500 hover:text-slate-950 whitespace-nowrap"
                          >
                            <ArrowUpRight className="h-3 w-3" />
                            <span>{lang === 'id' ? 'Promosi' : 'Promote'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Youth Table */}
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-xs">
              <thead className="bg-[#0A1120]">
                <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="w-12 px-2 py-2 text-center">POS</th>
                  <th className="px-2 py-2 text-left">{lang === 'id' ? 'PEMAIN' : 'PLAYER'}</th>
                  <th className="w-16 px-1.5 py-2 text-center">NAT</th>
                  <th className="w-12 px-1.5 py-2 text-center">{lang === 'id' ? 'USIA' : 'AGE'}</th>
                  <th className="w-12 px-1.5 py-2 text-center">ABI</th>
                  <th className="w-16 px-1.5 py-2 text-center">POT</th>
                  <th className="w-32 px-2 py-2 text-left">{lang === 'id' ? 'AKADEMI' : 'ACADEMY'}</th>
                  <th className="w-32 px-2 py-2 text-right">{lang === 'id' ? 'AKSI' : 'ACTION'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {youthPlayers.map((p) => {
                  const scout = getPlayerScoutView(p, career);
                  const abi = getAbilityTier(p.ca);
                  const potRange =
                    scout.paMin === scout.paMax ? `${scout.paMin}` : `${scout.paMin}-${scout.paMax}`;
                  const readiness = getReadinessMeta(p, lang);
                  const wk = getWonderkidGrowthStatus(p, career);
                  const isWonderkid = p.age <= 20 && p.dynamicPa >= 82;
                  const flag = NATIONALITY_FLAG_EMOJI[p.nationality] ?? '🏳️';
                  const natCode = getNationalityShortCode(p.nationality);

                  return (
                    <tr
                      key={p.id}
                      onClick={() => onInspectPlayer(p)}
                      className="group h-9 cursor-pointer transition-colors hover:bg-[#13223D]"
                    >
                      {/* POS */}
                      <td className="px-2 text-center">
                        <span
                          className={`inline-block min-w-[34px] rounded border px-1 py-0.5 text-center font-mono text-[10px] font-bold leading-none ${getPosBadgeClass(
                            p.position,
                          )}`}
                        >
                          {p.position}
                        </span>
                      </td>

                      {/* PEMAIN */}
                      <td className="max-w-[190px] px-2">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-slate-100 group-hover:text-white">
                            {p.name}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">
                            {p.ca}
                          </span>
                          {(() => {
                            const wkTier = getWonderkidTier(p);
                            if (wkTier.tier === 'NONE') return null;
                            return (
                              <span
                                title={lang === 'id' ? wk.labelId : wk.labelEn}
                                className={`shrink-0 rounded border px-1 py-0.5 text-[9px] font-bold ${wkTier.badgeClass}`}
                              >
                                {lang === 'id' ? wkTier.labelId : wkTier.labelEn}
                              </span>
                            );
                          })()}
                        </div>
                      </td>

                      {/* NAT */}
                      <td className="px-1.5 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-300">
                          <span>{flag}</span>
                          <span>{natCode}</span>
                        </span>
                      </td>

                      {/* USIA */}
                      <td className="px-1.5 text-center font-mono text-slate-200 tabular-nums">{p.age}</td>

                      {/* ABI */}
                      <td className="px-1.5 text-center">
                        <span
                          className={`inline-block min-w-[26px] rounded border px-1 py-0.5 font-mono text-[10px] font-bold leading-none ${abi.cls}`}
                        >
                          {abi.label}
                        </span>
                      </td>

                      {/* POT */}
                      <td className="px-1.5 text-center font-mono text-[11px] font-semibold text-[#38BDF8] tabular-nums">
                        {potRange}
                      </td>

                      {/* AKADEMI */}
                      <td className="px-2">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none whitespace-nowrap ${readiness.cls}`}
                        >
                          {readiness.label}
                        </span>
                      </td>

                      {/* Direct Promotion Button */}
                      <td className="px-2 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPromoteAcademy(p.id);
                          }}
                          className="gt-pressable inline-flex h-7 items-center gap-1 rounded border border-emerald-500/50 bg-emerald-500/15 px-2 font-display text-[10px] font-bold tracking-wider text-emerald-300 transition-colors hover:bg-emerald-500 hover:text-slate-950 whitespace-nowrap"
                        >
                          <ArrowUpRight className="h-3 w-3" />
                          <span>{tr(lang, TEXT.teamHub.promoteFirstTeam)}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {youthPlayers.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">
                      {lang === 'id'
                        ? 'Belum ada pemain muda di akademi. Tunggu jadwal asupan berikutnya.'
                        : 'No youth prospects currently in the academy. Await the next youth intake.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Optional Compact Youth Intake Modal (preserves full livingAcademyEngine trialist flow) */}
      {intakeDrawerOpen && career.youthIntake && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm">
          <div className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0B1426] shadow-2xl">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-slate-800 bg-[#1d63dc] px-3">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Sparkles className="h-4 w-4" />
                <span>
                  {lang === 'id' ? 'Asupan Akademi Musim Ini' : 'Annual Youth Intake Class'} (
                  {pendingTrialists.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIntakeDrawerOpen(false)}
                className="rounded p-1 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#081020] px-3 py-2 text-[11px] text-slate-300">
              <span>{lang === 'id' ? career.youthIntake.summaryId : career.youthIntake.summaryEn}</span>
              <div className="flex items-center gap-1.5">
                {!career.youthIntake.trialMatchPlayed && onRunYouthIntakeTrial && (
                  <button
                    type="button"
                    onClick={onRunYouthIntakeTrial}
                    className="rounded border border-sky-500/50 bg-sky-500/15 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25"
                  >
                    {lang === 'id' ? 'Laga Uji Coba' : 'Play Trial Match'}
                  </button>
                )}
                {onSignAllRecommendedTrialists && pendingTrialists.some((t) => t.recommended) && (
                  <button
                    type="button"
                    onClick={onSignAllRecommendedTrialists}
                    className="rounded bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-500"
                  >
                    {lang === 'id' ? 'Kontrak Semua Rekomendasi' : 'Sign Recommended'}
                  </button>
                )}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-slate-800/60">
              {career.youthIntake.trialists.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`inline-block min-w-[34px] rounded border px-1 py-0.5 text-center font-mono text-[10px] font-bold ${getPosBadgeClass(
                        t.position,
                      )}`}
                    >
                      {t.position}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-white">{t.name}</span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {t.age}y · CA {t.ca} · PA {t.dynamicPa}
                        </span>
                        {t.recommended && (
                          <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                            REC
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {lang === 'id' ? t.archetypeId : t.archetypeEn}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {t.status === 'PENDING' ? (
                      <>
                        {onSignYouthTrialist && (
                          <button
                            type="button"
                            onClick={() => onSignYouthTrialist(t.id)}
                            className="inline-flex h-7 items-center gap-1 rounded bg-emerald-600 px-2 text-[10px] font-bold text-white hover:bg-emerald-500"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{lang === 'id' ? 'Kontrak' : 'Sign'}</span>
                          </button>
                        )}
                        {onReleaseYouthTrialist && (
                          <button
                            type="button"
                            onClick={() => onReleaseYouthTrialist(t.id)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 text-[10px] font-semibold text-slate-300 hover:border-rose-500/60 hover:text-rose-300"
                          >
                            <XCircle className="h-3 w-3" />
                            <span>{lang === 'id' ? 'Lepas' : 'Release'}</span>
                          </button>
                        )}
                      </>
                    ) : (
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          t.status === 'SIGNED' ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {t.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
