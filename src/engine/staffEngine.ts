import {
  CareerState,
  Club,
  ClubStaffBonuses,
  CoachPortraitId,
  Confederation,
  ManagerProfile,
  NationId,
  Player,
  PlayerPersonality,
  StaffAttributes,
  StaffMember,
  StaffRole,
} from '../types/game';
import { DEFAULT_AUTO_SUB_CONFIG, normalizeTactics } from '../data/formations';
import {
  TACTICAL_PHILOSOPHIES,
  getPhilosophyById,
  getPhilosophyOppositionGuidance,
  normalizePhilosophyId,
} from '../data/philosophies';
import { getLeagueMeta, getNationById } from '../data/globalLeagues';
import { eurToBase } from '../i18n/translations';
import {
  generateProceduralNameForCountry,
  normalizeGlobalNameKey,
  pickForeignNationalityForNation,
  sanitizeLegacyCareerPlayerNames,
} from '../data/globalNameBanks';
import { getManagerBackgroundMeta } from '../data/visualAssets';
import { calculateMarketValue, calculateWeeklyWage, MAX_REALISTIC_PLAYER_VALUE_EUR } from './worldGenerator';
import {
  calculateCalibratedWeeklyWage,
  reconcileClubWageStructure,
  resolveInitialContractYears,
} from './contractEconomyEngine';
import {
  evaluatePlayerRoleSuitability,
  generatePhysicalBio,
  rebalanceUnrealisticFreeAgentsAndHistories,
  seedPlayerCareerHistory,
} from './playerProfileEngine';
import {
  assignDefaultSetPieceTakers,
  assignDefaultSquadRole,
  assignDefaultTraits,
  buildInitialAsianStandings,
  computeClubDynamics,
  computeInitialScoutingKnowledge,
  generateOpeningNews,
  isDeadlineDayDate,
  isTransferWindowDate,
} from './fmEngine';
import { seedAsianClubsAndPlayers, syncExpandedWorldDatabase } from './worldGenerator';
import {
  buildDefaultCaptainOrder,
  seedInitialFM27Inbox,
} from './clubSystemsEngine';
import {
  buildDefaultBoardVision,
  buildDefaultRecruitmentFocuses,
  buildInitialRegionalKnowledge,
  createBoardEvaluationRecord,
} from './clubSystemsEngine';
import {
  buildPeriodizationWeek,
  DEFAULT_STAFF_DELEGATION,
  DEFAULT_UNIT_TRAINING_PLAN,
  generateSquadPlayerConcerns,
} from './clubSystemsEngine';
import { generateSeasonCups } from './cupEngine';
import { buildInitialManagerCareer } from './careerManagerEngine';
import { generateSponsorOffers, upgradeLegacySponsors } from './clubSystemsEngine';
import { ensureSocialMediaState } from './socialMediaEngine';
import { ensureAwardsState } from './awardsEngine';
import { generateSeasonPreSeason, hydratePreSeasonV4 } from './preSeasonEngine';
import { ensureTacticSlots } from './tacticsEngine';

export interface StaffRoleMeta {
  role: StaffRole;
  titleId: string;
  titleEn: string;
  shortId: string;
  shortEn: string;
  primaryAttr: keyof StaffAttributes;
  secondaryAttr: keyof StaffAttributes;
  impactId: string;
  impactEn: string;
}

export const STAFF_ROLES_META: StaffRoleMeta[] = [
  {
    role: 'AssistantManager',
    titleId: 'Asisten Manajer',
    titleEn: 'Assistant Manager',
    shortId: 'Asisten',
    shortEn: 'Asst. Mgr',
    primaryAttr: 'tactical',
    secondaryAttr: 'manManagement',
    impactId: 'Akurasi saran taktik & pergantian pemain 2D, serta kecepatan adaptasi formasi.',
    impactEn: 'Boosts live 2D tactical/sub advice sharpness & weekly tactical familiarity.',
  },
  {
    role: 'AttackingCoach',
    titleId: 'Pelatih Menyerang',
    titleEn: 'Attacking Coach',
    shortId: 'Pelatih Serang',
    shortEn: 'Attack Coach',
    primaryAttr: 'coaching',
    secondaryAttr: 'tactical',
    impactId: 'Mempercepat pertumbuhan atribut penyelesaian akhir, umpan, dan dribel saat latihan.',
    impactEn: 'Accelerates weekly finishing, passing, and dribbling training progression.',
  },
  {
    role: 'DefensiveGKCoach',
    titleId: 'Pelatih Bertahan & Kiper',
    titleEn: 'Defensive & GK Coach',
    shortId: 'Pelatih Bek/GK',
    shortEn: 'Def/GK Coach',
    primaryAttr: 'coaching',
    secondaryAttr: 'tactical',
    impactId: 'Meningkatkan progres tekel, posisi bertahan, serta refleks & distribusi kiper.',
    impactEn: 'Improves defensive positioning, tackling, and goalkeeper training growth.',
  },
  {
    role: 'FitnessCoach',
    titleId: 'Pelatih Fisik & Stamina',
    titleEn: 'Fitness Coach',
    shortId: 'Pelatih Fisik',
    shortEn: 'Fitness Coach',
    primaryAttr: 'fitness',
    secondaryAttr: 'coaching',
    impactId: 'Mengurangi penurunan stamina saat laga 2D & mempercepat pemulihan kebugaran mingguan.',
    impactEn: 'Reduces in-match 2D stamina drain and accelerates weekly fitness recovery.',
  },
  {
    role: 'HeadOfYouth',
    titleId: 'Kepala Akademi Muda',
    titleEn: 'Head of Youth Dev',
    shortId: 'Kepala Akademi',
    shortEn: 'Head of Youth',
    primaryAttr: 'judging',
    secondaryAttr: 'manManagement',
    impactId: 'Meningkatkan potensi (PA) wonderkid U-19 yang masuk akademi setiap musim.',
    impactEn: 'Raises potential ability (PA) of annual U-19 academy intakes.',
  },
  {
    role: 'ChiefScout',
    titleId: 'Kepala Pemandu Bakat',
    titleEn: 'Chief Scout',
    shortId: 'Kepala Scout',
    shortEn: 'Chief Scout',
    primaryAttr: 'judging',
    secondaryAttr: 'tactical',
    impactId: 'Meningkatkan akurasi evaluasi bakat & rekomendasi rekrutan lintas liga.',
    impactEn: 'Increases player evaluation accuracy and cross-tier scouting precision.',
  },
  {
    role: 'HeadPhysio',
    titleId: 'Kepala Fisioterapis',
    titleEn: 'Head Physio',
    shortId: 'Fisioterapis',
    shortEn: 'Head Physio',
    primaryAttr: 'physio',
    secondaryAttr: 'fitness',
    impactId: 'Mempercepat masa pemulihan cedera pemain dan menekan risiko cedera kambuhan.',
    impactEn: 'Accelerates injury rehabilitation days and minimizes relapse risk.',
  },
  {
    role: 'SetPieceCoach',
    titleId: 'Pelatih Bola Mati',
    titleEn: 'Set-Piece Coach',
    shortId: 'Bola Mati',
    shortEn: 'Set Pieces',
    primaryAttr: 'tactical',
    secondaryAttr: 'coaching',
    impactId: 'Meningkatkan akurasi corner/free-kick menyerang & kekuatan penjagaan zonal bertahan di laga 2D.',
    impactEn: 'Boosts attacking corner/free-kick conversion and defensive zonal marking in 2D matches.',
  },
  {
    role: 'PerformanceAnalyst',
    titleId: 'Analis Performa & Data',
    titleEn: 'Performance Analyst',
    shortId: 'Analis Data',
    shortEn: 'Data Analyst',
    primaryAttr: 'tactical',
    secondaryAttr: 'judging',
    impactId: 'Menyusun laporan taktik lawan pra-laga, memetakan titik lemah musuh & rekomendasi counter-taktik.',
    impactEn: 'Delivers pre-match opposition dossiers, exposes rival weak zones & recommends counter-tactics.',
  },
];

export function getStaffRoleMeta(role: StaffRole): StaffRoleMeta {
  return STAFF_ROLES_META.find((m) => m.role === role) ?? STAFF_ROLES_META[0];
}

export function getStaffOverall(staff: StaffMember): number {
  const meta = getStaffRoleMeta(staff.role);
  const p = staff.attributes[meta.primaryAttr];
  const s = staff.attributes[meta.secondaryAttr];
  const avgAll =
    (staff.attributes.tactical +
      staff.attributes.coaching +
      staff.attributes.fitness +
      staff.attributes.judging +
      staff.attributes.manManagement +
      staff.attributes.physio) /
    6;
  return Math.round((p * 0.45 + s * 0.3 + avgAll * 0.25) * 5); // 5..100 scale
}

const INDONESIAN_STAFF_FIRST = [
  'Bambang', 'Hendra', 'Agus', 'Aji', 'Djajang', 'Rahmad', 'Indra', 'Fakhri',
  'Widodo', 'Seto', 'Kurniawan', 'Bima', 'Nova', 'Sudirman', 'Imran', 'Yeyen',
  'Maman', 'Firmansyah', 'Rudi', 'Dedy', 'Slamet', 'Hermawan', 'Taufik', 'Wahyu',
  'Arif', 'Rendra', 'Putra', 'Eko', 'Yusuf', 'Surya', 'dr. Syarif', 'dr. Pratama',
];

const INDONESIAN_STAFF_LAST = [
  'Santoso', 'Nugroho', 'Wibowo', 'Darmawan', 'Sjafri', 'Putro', 'Sakti', 'Arianto',
  'Kurniawan', 'Prasetyo', 'Hidayat', 'Kusuma', 'Mulyadi', 'Setiawan', 'Subagja', 'Maulana',
  'Wijaya', 'Saputra', 'Ramadhan', 'Purnomo', 'Gunawan', 'Harahap', 'Siregar', 'Lestari',
];

const FOREIGN_STAFF_POOL: Array<{
  name: string;
  nationality: string;
  license: StaffMember['license'];
  preferredStyle: string;
}> = [
  { name: 'Bojan Kovacic', nationality: 'Croatia', license: 'UEFA Pro', preferredStyle: 'Vertical Counter' },
  { name: 'Takashi Morimoto', nationality: 'Japan', license: 'AFC Pro', preferredStyle: 'Gegenpress' },
  { name: 'Carlos Mendoza', nationality: 'Spain', license: 'UEFA Pro', preferredStyle: 'Control Possession' },
  { name: 'Pieter van Dijk', nationality: 'Netherlands', license: 'UEFA Pro', preferredStyle: 'Total Football' },
  { name: 'Kim Jae-Hoon', nationality: 'South Korea', license: 'AFC Pro', preferredStyle: 'High Pressing' },
  { name: 'Paulo Ribeiro', nationality: 'Portugal', license: 'UEFA Pro', preferredStyle: 'Wing Play' },
  { name: 'Dr. Lukas Weber', nationality: 'Germany', license: 'Sports Science', preferredStyle: 'Modern Conditioning' },
  { name: 'Marco Bellini', nationality: 'Italy', license: 'UEFA Pro', preferredStyle: 'Tactical Discipline' },
  { name: 'Rodrigo Silva', nationality: 'Brazil', license: 'AFC Pro', preferredStyle: 'Attacking Flair' },
  { name: 'Dr. Kenji Sato', nationality: 'Japan', license: 'FIFA Medical', preferredStyle: 'Bio-Rehab' },
  { name: 'Henrik Lindholm', nationality: 'Sweden', license: 'UEFA Pro', preferredStyle: 'Structured Press' },
  { name: 'Mateo Alvarez', nationality: 'Argentina', license: 'AFC Pro', preferredStyle: 'Aggressive Transition' },
];

const STYLES = ['Gegenpress', 'Control Possession', 'Wing Play', 'Vertical Counter', 'Balanced', 'Youth Focus'];

function clampAttr(val: number): number {
  return Math.max(5, Math.min(20, Math.round(val)));
}

function buildAttributesForRole(role: StaffRole, tierQuality: number, rng: () => number): StaffAttributes {
  const base = Math.max(7, Math.min(18, tierQuality));
  const jitter = () => (rng() - 0.5) * 4;
  const attrs: StaffAttributes = {
    tactical: clampAttr(base - 2 + jitter()),
    coaching: clampAttr(base - 2 + jitter()),
    fitness: clampAttr(base - 3 + jitter()),
    judging: clampAttr(base - 2 + jitter()),
    manManagement: clampAttr(base - 2 + jitter()),
    physio: clampAttr(base - 4 + jitter()),
  };

  const meta = getStaffRoleMeta(role);
  attrs[meta.primaryAttr] = clampAttr(base + 2.5 + rng() * 2.5);
  attrs[meta.secondaryAttr] = clampAttr(base + 1 + rng() * 2);
  return attrs;
}

function pickDefaultPortraitForStaff(role: StaffRole, isForeign: boolean, age: number): CoachPortraitId {
  if (isForeign || age >= 48) return 'veteran';
  if (role === 'HeadOfYouth' || role === 'FitnessCoach' || role === 'PerformanceAnalyst') return 'youth';
  if (role === 'AttackingCoach' || role === 'DefensiveGKCoach') return 'legend';
  return 'tactician';
}

function defaultFocusForRole(role: StaffRole): string {
  switch (role) {
    case 'AttackingCoach':
      return 'finishing';
    case 'DefensiveGKCoach':
      return 'build_up';
    case 'FitnessCoach':
      return 'pressing';
    case 'HeadPhysio':
      return 'recovery';
    case 'AssistantManager':
      return 'tactical_shape';
    case 'SetPieceCoach':
      return 'setpieces';
    case 'PerformanceAnalyst':
      return 'opposition_analysis';
    default:
      return 'balanced';
  }
}

export function createDefaultManagerProfile(
  managerName: string,
  startingPhilosophyId = 'gegenpress',
  nationality = 'England',
): ManagerProfile {
  return {
    name: managerName.trim() || 'Touchline Manager',
    nationality,
    portraitId: 'tactician',
    background: 'TacticalAnalyst',
    startingPhilosophyId: normalizePhilosophyId(startingPhilosophyId) ?? 'gegenpress',
    leadershipStyle: 'Tactician',
  };
}

export function isStaffAlignedWithPhilosophy(
  staff: StaffMember,
  targetPhilosophyId?: string,
): 'EXACT' | 'CATEGORY' | 'NEUTRAL' {
  if (!targetPhilosophyId || !staff.preferredPhilosophyId) return 'NEUTRAL';
  const normTarget = normalizePhilosophyId(targetPhilosophyId);
  const normStaff = normalizePhilosophyId(staff.preferredPhilosophyId);
  if (normStaff === normTarget) return 'EXACT';
  const target = getPhilosophyById(normTarget);
  const staffPhil = getPhilosophyById(normStaff);
  if (target && staffPhil && target.category === staffPhil.category) return 'CATEGORY';
  return 'NEUTRAL';
}

const EUROPEAN_STAFF_NATS = new Set([
  'England', 'Spain', 'Italy', 'Germany', 'France', 'Netherlands', 'Portugal',
  'Croatia', 'Serbia', 'Belgium', 'Sweden', 'Norway', 'Denmark', 'Switzerland',
  'Austria', 'Poland', 'Scotland', 'Ireland', 'Wales', 'Turkey', 'Czech Republic',
  'Ukraine', 'Greece',
]);

function licenseForStaff(
  role: StaffRole,
  nationality: string,
  tierQuality: number,
  confederationHint?: Confederation,
): StaffMember['license'] {
  if (role === 'HeadPhysio') return 'FIFA Medical';
  if (role === 'FitnessCoach' || role === 'PerformanceAnalyst') return 'Sports Science';
  const isUefa = confederationHint === 'EUROPE' || EUROPEAN_STAFF_NATS.has(nationality);
  if (isUefa) return tierQuality >= 12.5 ? 'UEFA Pro' : 'UEFA A';
  return tierQuality >= 13 ? 'AFC Pro' : 'AFC A';
}

function createStaffMember(
  id: string,
  clubId: string | null,
  role: StaffRole,
  tierQuality: number,
  isForeign: boolean,
  rng: () => number,
  foreignSeedIndex?: number,
  forcedPhilosophyId?: string,
  clubNationId?: NationId,
  usedNames?: Set<string>,
  cityHint?: string,
): StaffMember {
  let name: string;
  let nationality: string;
  let license: StaffMember['license'];
  let preferredStyle: string;

  const nation = getNationById(clubNationId ?? 'ENG');
  const used = usedNames ?? new Set<string>();
  const phil =
    getPhilosophyById(forcedPhilosophyId) ??
    TACTICAL_PHILOSOPHIES[Math.floor(rng() * TACTICAL_PHILOSOPHIES.length)];

  if (isForeign) {
    const foreignNat = pickForeignNationalityForNation(clubNationId ?? 'ENG', rng);
    const poolPick = FOREIGN_STAFF_POOL[(foreignSeedIndex ?? Math.floor(rng() * FOREIGN_STAFF_POOL.length)) % FOREIGN_STAFF_POOL.length];
    const useCurated =
      poolPick &&
      poolPick.nationality !== nation.nationalityLabel &&
      !used.has(normalizeGlobalNameKey(poolPick.name)) &&
      rng() < 0.35;
    if (useCurated) {
      name = poolPick.name;
      used.add(normalizeGlobalNameKey(name));
      nationality = poolPick.nationality;
      license = licenseForStaff(role, nationality, tierQuality);
    } else {
      nationality = foreignNat;
      const rawName = generateProceduralNameForCountry(nationality, rng, used);
      name = role === 'HeadPhysio' && rng() < 0.55 ? `Dr. ${rawName}` : rawName;
      license = licenseForStaff(role, nationality, tierQuality);
    }
    preferredStyle = phil.nameId;
  } else {
    nationality = nation.nationalityLabel;
    const rawName = generateProceduralNameForCountry(nationality, rng, used, cityHint);
    name = role === 'HeadPhysio' && rng() < 0.5 ? `Dr. ${rawName}` : rawName;
    license = licenseForStaff(role, nationality, tierQuality, nation.confederation);
    preferredStyle = phil.nameId;
  }

  const attributes = buildAttributesForRole(role, tierQuality, rng);
  const meta = getStaffRoleMeta(role);
  const primaryScore = attributes[meta.primaryAttr];
  const rep = Math.max(35, Math.min(95, Math.round(primaryScore * 4.5 + (isForeign ? 8 : 0))));
  const age = Math.floor(33 + rng() * 24);
  const wageWeekly = Math.round((2_500_000 + Math.pow(Math.max(1, primaryScore - 5), 1.55) * 290_000) * (isForeign ? 1.35 : 1) / 500_000) * 500_000;

  return {
    id,
    clubId,
    role,
    name,
    nationality,
    age,
    license,
    preferredStyle,
    preferredPhilosophyId: phil.id,
    portraitId: pickDefaultPortraitForStaff(role, isForeign, age),
    specialFocus: defaultFocusForRole(role),
    attributes,
    wageWeekly,
    reputation: rep,
    contractYears: Math.floor(1 + rng() * 3),
  };
}

export function generateInitialStaffWorld(
  clubs: Record<string, Club>,
  userClubId: string,
  rng: () => number,
  startingPhilosophyId?: string,
): Record<string, StaffMember> {
  const staffMap: Record<string, StaffMember> = {};
  const userClub = clubs[userClubId];
  const userNationId: NationId = userClub?.nationId ?? 'ENG';
  const baseTierQuality =
    userClub?.tier === 'LIGA_1' ? 12.5 : userClub?.tier === 'LIGA_2' ? 10.2 : 8.6;
  const usedNames = new Set<string>();

  let seq = 1;
  // 1. Generate complete 9-role staff room for user's club matching club nation + confederation licenses
  STAFF_ROLES_META.forEach((meta, idx) => {
    const id = `stf_${userClubId}_${seq++}`;
    const isForeign = userClub?.tier === 'LIGA_1' && (idx === 1 || idx === 3) && rng() < 0.45;
    const alignWithManager = startingPhilosophyId && (idx === 0 || idx === 1 || idx === 3);
    staffMap[id] = createStaffMember(
      id,
      userClubId,
      meta.role,
      baseTierQuality,
      isForeign,
      rng,
      idx,
      alignWithManager ? startingPhilosophyId : undefined,
      userNationId,
      usedNames,
      userClub?.city,
    );
  });

  // 2. Generate rich Free Agent Staff Hiring Market (5 candidates per role across tiers: domestic + international)
  let foreignIdx = 0;
  STAFF_ROLES_META.forEach((meta) => {
    const qualityTiers = [9.5, 11.5, 13.5, 15.2, 16.8];
    qualityTiers.forEach((q, tierIdx) => {
      const id = `stf_mkt_${meta.role}_${seq++}`;
      const isForeign = tierIdx >= 2;
      staffMap[id] = createStaffMember(
        id,
        null,
        meta.role,
        q,
        isForeign,
        rng,
        isForeign ? foreignIdx++ : undefined,
        undefined,
        userNationId,
        usedNames,
        userClub?.city,
      );
    });
  });

  return staffMap;
}

export function getClubStaffList(clubId: string, staffMap: Record<string, StaffMember>): StaffMember[] {
  return Object.values(staffMap).filter((s) => s.clubId === clubId);
}

export function computeClubStaffBonuses(
  clubId: string,
  staffMap: Record<string, StaffMember> | undefined,
  managerProfile?: ManagerProfile,
  activePhilosophyId?: string,
): ClubStaffBonuses {
  const clubStaff = staffMap ? getClubStaffList(clubId, staffMap) : [];
  const byRole = (role: StaffRole) => clubStaff.find((s) => s.role === role);

  const asst = byRole('AssistantManager');
  const atk = byRole('AttackingCoach');
  const def = byRole('DefensiveGKCoach');
  const fit = byRole('FitnessCoach');
  const youth = byRole('HeadOfYouth');
  const scout = byRole('ChiefScout');
  const physio = byRole('HeadPhysio');
  const setPieceCoach = byRole('SetPieceCoach');
  const analyst = byRole('PerformanceAnalyst');

  const targetPhil = activePhilosophyId ?? managerProfile?.startingPhilosophyId;
  let alignmentPoints = 0;
  let alignmentCount = 0;
  if (targetPhil) {
    clubStaff.forEach((s) => {
      const status = isStaffAlignedWithPhilosophy(s, targetPhil);
      if (status === 'EXACT') {
        alignmentCount += 1;
        alignmentPoints += 1;
      } else if (status === 'CATEGORY') {
        alignmentPoints += 0.5;
      }
    });
  }
  const alignmentBonusPct = Math.min(16, Math.round(alignmentPoints * 2));

  const bgMeta = managerProfile ? getManagerBackgroundMeta(managerProfile.background) : null;

  const avgCoaching = ((atk?.attributes.coaching ?? 10) + (def?.attributes.coaching ?? 10)) / 2;
  const trainingGrowthMult = Number(
    Math.max(
      0.85,
      Math.min(1.5, 0.78 + avgCoaching * 0.03 + alignmentBonusPct / 100 + (bgMeta?.trainingMultBonus ?? 0)),
    ).toFixed(2),
  );

  const fitScore = fit?.attributes.fitness ?? 10;
  const fitnessRecoveryBonus = Math.max(
    0,
    Math.min(14, Math.round((fitScore - 6) * 0.72) + (bgMeta?.fitnessRecoveryBonus ?? 0)),
  );
  const matchStaminaDrainMult = Number(
    Math.max(0.7, Math.min(1.06, 1.12 - fitScore * 0.018 + (bgMeta?.staminaDrainBonus ?? 0))).toFixed(2),
  );

  const physioScore = physio?.attributes.physio ?? 10;
  const injuryHealExtraDays = Math.max(0, Math.min(5, Math.floor((physioScore - 7) / 2.6)));

  const youthScore = youth?.attributes.judging ?? 10;
  const youthPaBonus = Math.max(
    0,
    Math.min(9, Math.round((youthScore - 8) * 0.5) + (bgMeta?.youthPaBonus ?? 0)),
  );

  const scoutScore = scout?.attributes.judging ?? 10;
  const scoutingAccuracy = Math.max(62, Math.min(98, Math.round(54 + scoutScore * 2.2)));

  const asstScore = (asst?.attributes.tactical ?? 10) * 0.65 + (asst?.attributes.manManagement ?? 10) * 0.35;
  const assistantTacticalRating = Math.max(
    50,
    Math.min(99, Math.round(35 + asstScore * 3.1 + Math.round(alignmentPoints) + (bgMeta?.tacticalRatingBonus ?? 0))),
  );

  const spScore = setPieceCoach
    ? setPieceCoach.attributes.tactical * 0.6 + setPieceCoach.attributes.coaching * 0.4
    : 8;
  const setPieceAttackBonus = Math.max(0, Math.min(16, Math.round((spScore - 6) * 1.15)));
  const setPieceDefenseBonus = Math.max(0, Math.min(14, Math.round((spScore - 6.5) * 1.0)));

  const analystScore = analyst
    ? analyst.attributes.tactical * 0.55 + analyst.attributes.judging * 0.45
    : 9;
  const oppositionAnalysisQuality = Math.max(55, Math.min(98, Math.round(45 + analystScore * 2.65)));

  const weeklyStaffWages = clubStaff.reduce((sum, s) => sum + s.wageWeekly, 0);

  return {
    trainingGrowthMult,
    fitnessRecoveryBonus,
    matchStaminaDrainMult,
    injuryHealExtraDays,
    youthPaBonus,
    scoutingAccuracy,
    assistantTacticalRating,
    weeklyStaffWages,
    alignmentCount,
    alignmentBonusPct,
    setPieceAttackBonus,
    setPieceDefenseBonus,
    oppositionAnalysisQuality,
  };
}

export interface ClubScoutingStaffRatings {
  chiefScoutJudging: number;
  hoydJudging: number;
  assistantJudging: number;
  estimatedPaRangeWidth: number;
}

export function getClubScoutingStaffRatings(
  clubId: string,
  staffMap: Record<string, StaffMember> | undefined,
): ClubScoutingStaffRatings {
  const clubStaff = staffMap ? getClubStaffList(clubId, staffMap) : [];
  const chiefScoutJudging = Math.max(
    1,
    Math.min(20, clubStaff.find((s) => s.role === 'ChiefScout')?.attributes.judging ?? 12),
  );
  const hoydJudging = Math.max(
    1,
    Math.min(20, clubStaff.find((s) => s.role === 'HeadOfYouth')?.attributes.judging ?? 12),
  );
  const assistantJudging = Math.max(
    1,
    Math.min(20, clubStaff.find((s) => s.role === 'AssistantManager')?.attributes.judging ?? 12),
  );
  const estimatedPaRangeWidth =
    chiefScoutJudging >= 18 ? 3 : chiefScoutJudging >= 15 ? 6 : chiefScoutJudging >= 12 ? 9 : 12;

  return {
    chiefScoutJudging,
    hoydJudging,
    assistantJudging,
    estimatedPaRangeWidth,
  };
}

/**
 * Deterministic player personality classification for Dressing Room Hierarchy & Morale.
 * Uses safe ?? fallbacks so legacy IndexedDB saves receive authentic personalities.
 */
export function derivePlayerPersonality(player: Player): PlayerPersonality {
  if (
    player.personality === 'Model Professional' ||
    player.personality === 'Driven' ||
    player.personality === 'Balanced' ||
    player.personality === 'Temperamental' ||
    player.personality === 'Diva'
  ) {
    return player.personality;
  }
  const det = player.attributes?.determination ?? 11;
  const wr = player.attributes?.workRate ?? 11;
  const dec = player.attributes?.decisions ?? 11;
  const comp = player.attributes?.composure ?? 11;
  const drib = player.attributes?.dribbling ?? 10;
  const str = player.attributes?.strength ?? 10;

  const profScore = (det + wr + dec + comp) / 4;
  if (profScore >= 14.2 && comp >= 13) return 'Model Professional';
  if (det >= 15 && wr >= 13) return 'Driven';
  if (drib >= 15 && wr <= 10 && (player.ca ?? 65) >= 72) return 'Diva';
  if (str >= 14 && comp <= 10) return 'Temperamental';
  return 'Balanced';
}

/**
 * Staff Advises, Manager Decides: builds read-only philosophy-anchored guidance for Assistant
 * Manager briefings without ever mutating club tactics, lineups, transfers, or contracts.
 */
export function buildPhilosophyStaffGuidance(philosophyId?: string) {
  return getPhilosophyOppositionGuidance(normalizePhilosophyId(philosophyId));
}

export function normalizeCareerState(career: CareerState): CareerState {
  const normalizedClubs: Record<string, Club> = {};
  const normalizedPlayers: Record<string, Player> = {};

  const playersByClub = new Map<string, Player[]>();
  for (const [pid, player] of Object.entries(career.players)) {
    const derivedNatFit = Math.max(
      6,
      Math.min(
        20,
        Math.round(((player.attributes?.stamina ?? 11) + (player.attributes?.determination ?? 11)) / 2),
      ),
    );
    const normP: Player = {
      ...player,
      traits: player.traits ?? [],
      squadRole: player.squadRole ?? (player.isAcademy ? 'Prospect' : 'SquadPlayer'),
      managerTrust: player.managerTrust ?? 70,
      chemistryMatches: player.chemistryMatches ?? 6,
      yellowCardsLeague: player.yellowCardsLeague ?? 0,
      suspendedMatches: player.suspendedMatches ?? 0,
      onInternationalDuty: player.onInternationalDuty ?? false,
      internationalCaps: player.internationalCaps ?? 0,
      naturalFitness: player.naturalFitness ?? derivedNatFit,
      personality: derivePlayerPersonality(player),
    };
    if (!player.traits) {
      normP.traits = assignDefaultTraits(normP);
    }
    normalizedPlayers[pid] = normP;
    if (normP.clubId && !normP.isAcademy) {
      let bucket = playersByClub.get(normP.clubId);
      if (!bucket) {
        bucket = [];
        playersByClub.set(normP.clubId, bucket);
      }
      bucket.push(normP);
    }
  }

  for (const [id, club] of Object.entries(career.clubs)) {
    const clubPlayers = playersByClub.get(id) ?? [];
    clubPlayers.forEach((p) => {
      if (!career.players[p.id]?.squadRole) {
        p.squadRole = assignDefaultSquadRole(p, clubPlayers);
      }
    });

    const normClub: Club = {
      ...club,
      region: club.region ?? (club.asianLeagueId ? 'ASIA' : 'INDONESIA'),
      country: club.country ?? 'Indonesia',
      tactics: normalizeTactics(club.tactics),
      finances: {
        ...club.finances,
        medicalFacilityLevel:
          club.finances.medicalFacilityLevel ??
          Math.max(4, Math.min(18, club.finances.trainingFacilityLevel - 1)),
        transferRevenuePct: club.finances.transferRevenuePct ?? 75,
      },
      managerContractYears: club.managerContractYears ?? 2,
      autoSub: {
        ...DEFAULT_AUTO_SUB_CONFIG,
        ...(club.autoSub ?? {}),
      },
    };
    normClub.finances.sponsors = upgradeLegacySponsors(normClub);
    normClub.setPieceTakers = club.setPieceTakers ?? assignDefaultSetPieceTakers(normClub, normalizedPlayers);
    normClub.captainOrder =
      club.captainOrder && club.captainOrder.length > 0
        ? club.captainOrder
        : buildDefaultCaptainOrder(normClub, normalizedPlayers);
    if (id === career.userClubId) {
      normClub.trainingTemplateId = club.trainingTemplateId ?? 'StandardMatchweek';
      normClub.unitTrainingPlan = {
        ...DEFAULT_UNIT_TRAINING_PLAN,
        ...(club.unitTrainingPlan ?? {}),
      };
      normClub.weeklyTrainingSlots =
        club.weeklyTrainingSlots && club.weeklyTrainingSlots.length > 0
          ? club.weeklyTrainingSlots
          : buildPeriodizationWeek(normClub.trainingTemplateId, career.currentDate);
    }
    normalizedClubs[id] = normClub;
  }

  // Seamlessly inject legacy Asian leagues ONLY for legacy non-global saves
  if (!career.isGlobalWorld) {
    const asianClubCount = Object.values(normalizedClubs).filter((c) => c.region === 'ASIA').length;
    if (asianClubCount < 93) {
      let seed = 202705;
      const seededRng = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      seedAsianClubsAndPlayers(normalizedClubs, normalizedPlayers, seededRng, career.currentDate);
    }
  }

  const userClub = normalizedClubs[career.userClubId];
  const userNationId: NationId = userClub?.nationId ?? 'ENG';
  const userNation = getNationById(userNationId);

  // Normalize legacy Nusantara philosophy IDs on all clubs seamlessly
  for (const c of Object.values(normalizedClubs)) {
    if (c.tactics.activePhilosophyId) {
      c.tactics.activePhilosophyId = normalizePhilosophyId(c.tactics.activePhilosophyId);
    }
  }

  const defaultPhilId = normalizePhilosophyId(userClub?.tactics.activePhilosophyId) ?? 'gegenpress';
  const managerProfile: ManagerProfile = career.managerProfile
    ? {
        ...createDefaultManagerProfile(career.managerName, defaultPhilId, userNation.nationalityLabel),
        ...career.managerProfile,
        startingPhilosophyId:
          normalizePhilosophyId(career.managerProfile.startingPhilosophyId) ?? defaultPhilId,
      }
    : createDefaultManagerProfile(career.managerName, defaultPhilId, userNation.nationalityLabel);

  if (userClub && !userClub.tactics.activePhilosophyId) {
    userClub.tactics.activePhilosophyId = managerProfile.startingPhilosophyId;
  }

  let staff = career.staff;
  const hasUserStaff =
    staff && Object.values(staff).some((s) => s.clubId === career.userClubId);
  if (!staff || !hasUserStaff) {
    let seed = 1337;
    for (let i = 0; i < career.id.length; i++) {
      seed = (seed * 31 + career.id.charCodeAt(i)) >>> 0;
    }
    const seededRng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    staff = generateInitialStaffWorld(normalizedClubs, career.userClubId, seededRng, managerProfile.startingPhilosophyId);
  } else {
    const patched: Record<string, StaffMember> = {};
    let idx = 0;
    let seed = 4242;
    for (let i = 0; i < career.id.length; i++) {
      seed = (seed * 31 + career.id.charCodeAt(i)) >>> 0;
    }
    const backfillRng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const usedStaffNames = new Set<string>();
    const isNonIndonesianClub = Boolean(userClub?.nationId && userClub.nationId !== 'IDN');

    for (const [sid, member] of Object.entries(staff)) {
      const fallbackPhil = TACTICAL_PHILOSOPHIES[idx % TACTICAL_PHILOSOPHIES.length];
      const rawPhilId = member.preferredPhilosophyId ?? fallbackPhil.id;
      const philId = normalizePhilosophyId(rawPhilId) ?? fallbackPhil.id;
      const philObj = getPhilosophyById(philId) ?? fallbackPhil;
      const wasLegacyPhil = rawPhilId !== philId;

      // Auto-repair legacy hardcoded Indonesian staff on non-Indonesian global clubs
      const needsGlobalStaffRepair = isNonIndonesianClub && member.nationality === 'Indonesia';
      let nextName = member.name;
      let nextNat = member.nationality;
      let nextLicense = member.license;
      if (needsGlobalStaffRepair) {
        const isClubMember = member.clubId === career.userClubId;
        nextNat = isClubMember
          ? userNation.nationalityLabel
          : backfillRng() < 0.65
          ? userNation.nationalityLabel
          : pickForeignNationalityForNation(userNationId, backfillRng);
        const generatedName = generateProceduralNameForCountry(nextNat, backfillRng, usedStaffNames, userClub?.city);
        nextName = member.role === 'HeadPhysio' && backfillRng() < 0.5 ? `Dr. ${generatedName}` : generatedName;
        const primaryAttr = getStaffRoleMeta(member.role).primaryAttr;
        nextLicense = licenseForStaff(
          member.role,
          nextNat,
          member.attributes[primaryAttr],
          nextNat === userNation.nationalityLabel ? userNation.confederation : undefined,
        );
      } else {
        usedStaffNames.add(normalizeGlobalNameKey(member.name));
      }

      patched[sid] = {
        ...member,
        name: nextName,
        nationality: nextNat,
        license: nextLicense,
        portraitId:
          member.portraitId ??
          pickDefaultPortraitForStaff(member.role, nextNat !== userNation.nationalityLabel, member.age),
        preferredPhilosophyId: philId,
        preferredStyle: wasLegacyPhil || !member.preferredPhilosophyId ? philObj.nameId : member.preferredStyle,
        specialFocus: member.specialFocus ?? defaultFocusForRole(member.role),
      };
      idx++;
    }

    // Backfill newly introduced modern roles (SetPieceCoach & PerformanceAnalyst) for legacy saves
    const baseTierQuality =
      userClub?.tier === 'LIGA_1' ? 12.5 : userClub?.tier === 'LIGA_2' ? 10.2 : 8.6;
    const modernRoles: StaffRole[] = ['SetPieceCoach', 'PerformanceAnalyst'];
    modernRoles.forEach((role, rIdx) => {
      const hasClubRole = Object.values(patched).some(
        (s) => s.clubId === career.userClubId && s.role === role,
      );
      if (!hasClubRole) {
        const sid = `stf_${career.userClubId}_mod_${role}`;
        patched[sid] = createStaffMember(
          sid,
          career.userClubId,
          role,
          baseTierQuality,
          false,
          backfillRng,
          rIdx,
          managerProfile.startingPhilosophyId,
          userNationId,
          usedStaffNames,
          userClub?.city,
        );
      }
      const hasMarketRole = Object.values(patched).some((s) => s.clubId === null && s.role === role);
      if (!hasMarketRole) {
        [10.0, 12.2, 14.4, 16.2].forEach((q, qIdx) => {
          const mid = `stf_mkt_mod_${role}_${qIdx}`;
          patched[mid] = createStaffMember(
            mid,
            null,
            role,
            q,
            qIdx >= 2,
            backfillRng,
            rIdx * 4 + qIdx,
            undefined,
            userNationId,
            usedStaffNames,
            userClub?.city,
          );
        });
      }
    });

    staff = patched;
  }

  const hydrated: CareerState = {
    ...career,
    managerName: managerProfile.name,
    managerProfile,
    clubs: normalizedClubs,
    players: normalizedPlayers,
    staff,
    transferWindowOpen: career.transferWindowOpen ?? isTransferWindowDate(career.currentDate),
    scoutingKnowledge:
      career.scoutingKnowledge && Object.keys(career.scoutingKnowledge).length > 0
        ? career.scoutingKnowledge
        : Object.fromEntries(
            Object.values(normalizedPlayers).map((p) => [
              p.id,
              computeInitialScoutingKnowledge(p, career.userClubId, normalizedClubs),
            ]),
          ),
    scoutAssignments: career.scoutAssignments ?? [],
    newsFeed: career.newsFeed ?? [],
    incomingOffers: career.incomingOffers ?? [],
    transferInstallments: career.transferInstallments ?? [],
    asianStandings: {
      ...buildInitialAsianStandings(normalizedClubs),
      ...(career.asianStandings ?? {}),
    },
    deadlineDayActive: career.deadlineDayActive ?? isDeadlineDayDate(career.currentDate),
    deadlineDayHour: career.deadlineDayHour ?? 10,
    fifaBreakActive: career.fifaBreakActive ?? false,
    inGameEditorEnabled: career.inGameEditorEnabled ?? false,
    scoutingPackage:
      career.scoutingPackage ?? (userClub?.tier === 'LIGA_1' ? 'NusantaraFull' : 'DomesticBasic'),
    regionalKnowledge: {
      ...buildInitialRegionalKnowledge(userClub),
      ...(career.regionalKnowledge ?? {}),
    },
    regionalScoutAssignments: career.regionalScoutAssignments ?? [],
    shortlistMeta: career.shortlistMeta ?? {},
    boardVision: career.boardVision ?? (userClub ? buildDefaultBoardVision(userClub) : undefined),
    boardRequests: career.boardRequests ?? [],
    lastBoardRequestDate: career.lastBoardRequestDate,
    staffDelegation: {
      ...DEFAULT_STAFF_DELEGATION,
      ...(career.staffDelegation ?? {}),
    },
    playerConcerns: career.playerConcerns ?? [],
    playerPromises: career.playerPromises ?? [],
    teamMeetingHistory: career.teamMeetingHistory ?? [],
    dismissedStaffAdviceIds: career.dismissedStaffAdviceIds ?? [],
    schemaVersion: career.schemaVersion ?? 2,
    cups:
      career.cups ??
      generateSeasonCups(
        normalizedClubs,
        career.season,
        `${2025 + career.season}-08-08`,
        career.userClubId,
      ),
    managerCareer:
      career.managerCareer ??
      (userClub
        ? buildInitialManagerCareer(userClub, career.season, career.currentDate, normalizedClubs)
        : undefined),
    preContracts: career.preContracts ?? [],
    oppositionInstructions: career.oppositionInstructions ?? {},
    preSeason:
      career.preSeason ??
      generateSeasonPreSeason(
        normalizedClubs,
        career.season,
        `${2025 + career.season}-07-06`,
        `${2025 + career.season}-08-08`,
        career.userClubId,
      ),
    sponsorOffers:
      career.sponsorOffers && career.sponsorOffers.length > 0
        ? career.sponsorOffers
        : userClub
        ? generateSponsorOffers(
            userClub,
            career.season,
            career.currentDate,
            career.preSeason?.commercialBoostPct ?? 0,
          )
        : [],
  };

  if (!career.recruitmentFocuses || career.recruitmentFocuses.length === 0) {
    hydrated.recruitmentFocuses = buildDefaultRecruitmentFocuses(hydrated);
  } else {
    hydrated.recruitmentFocuses = career.recruitmentFocuses;
  }

  hydrated.clubDynamics =
    career.clubDynamics ??
    computeClubDynamics(normalizedClubs[career.userClubId], normalizedPlayers);

  if (!career.playerConcerns) {
    hydrated.playerConcerns = generateSquadPlayerConcerns(hydrated);
  }

  if (!career.boardEvaluationHistory || career.boardEvaluationHistory.length === 0) {
    hydrated.boardEvaluationHistory = [createBoardEvaluationRecord(hydrated)];
  } else {
    hydrated.boardEvaluationHistory = career.boardEvaluationHistory;
  }

  if (!hydrated.newsFeed || hydrated.newsFeed.length === 0) {
    hydrated.newsFeed = generateOpeningNews(hydrated);
  } else {
    const seenNewsIds = new Set<string>();
    hydrated.newsFeed = hydrated.newsFeed.filter((item) => {
      if (seenNewsIds.has(item.id)) return false;
      seenNewsIds.add(item.id);
      return true;
    });
  }
  hydrated.inbox = seedInitialFM27Inbox(hydrated);
  hydrated.socialMedia = ensureSocialMediaState(hydrated);
  hydrated.awards = ensureAwardsState(hydrated);

  // Auto-repair legacy Indonesian-only PENDING Youth Intake trialists on non-Indonesian clubs
  if (
    userClub?.nationId &&
    userClub.nationId !== 'IDN' &&
    hydrated.youthIntake &&
    hydrated.youthIntake.trialists.some((t) => t.status === 'PENDING' && t.nationality === 'Indonesia')
  ) {
    let intakeSeed = 9091 + hydrated.season * 37;
    for (let i = 0; i < hydrated.id.length; i++) {
      intakeSeed = (intakeSeed * 31 + hydrated.id.charCodeAt(i)) >>> 0;
    }
    const intakeRng = () => {
      intakeSeed = (intakeSeed * 1664525 + 1013904223) >>> 0;
      return intakeSeed / 4294967296;
    };
    const usedIntakeNames = new Set(
      Object.values(hydrated.players).map((p) => normalizeGlobalNameKey(p.name)),
    );
    const fixedTrialists = hydrated.youthIntake.trialists.map((t, tIdx) => {
      if (t.status !== 'PENDING' || t.nationality !== 'Indonesia') return t;
      const isForeignGem = tIdx > 0 && intakeRng() < 0.14;
      const nat = isForeignGem
        ? pickForeignNationalityForNation(userNationId, intakeRng)
        : userNation.nationalityLabel;
      const nextName = generateProceduralNameForCountry(nat, intakeRng, usedIntakeNames, userClub.city);
      return {
        ...t,
        name: nextName,
        nationality: nat,
        regionLabelId: isForeignGem ? `Akademi Global · ${nat}` : `Akademi ${userClub.city}`,
        regionLabelEn: isForeignGem ? `Global Youth · ${nat}` : `${userClub.city} Academy`,
      };
    });
    const recCount = fixedTrialists.filter((t) => t.recommended).length;
    hydrated.youthIntake = {
      ...hydrated.youthIntake,
      trialists: fixedTrialists,
      summaryId: hydrated.youthIntake.summaryId
        .replace(/Piala Soeratin U-17 & EPA U-18|EPA U-18 & Piala Soeratin U-17/g, userNation.youthLeagueNameId),
      summaryEn: hydrated.youthIntake.summaryEn
        .replace(/Piala Soeratin U-17 & EPA U-18|EPA U-18 and Piala Soeratin U-17/g, userNation.youthLeagueNameEn),
    };
    if (hydrated.youthIntake.grade === 'GOLDEN_GENERATION' && hydrated.youthIntake.summaryId.includes('Soeratin')) {
      hydrated.youthIntake.summaryId = `Angkatan Emas! Kepala Akademi menemukan ${recCount} prospek papan atas siap tampil di ${userNation.youthLeagueNameId}.`;
    }
  }

  // Auto-repair any mismatched or duplicate player names on load (fixes saves previously scrambled by legacy DB 3.0)
  const repaired = sanitizeLegacyCareerPlayerNames(hydrated);
  const finalCareer = syncExpandedWorldDatabase(repaired.career);

  // One-time Transfermarkt-modern Economic Calibration v2 for existing saves + full profile bio/history backfill
  const needsEconomyCalibration = (finalCareer.economyCalibrationVersion ?? 0) < 2;
  const maxPlayerValBase = eurToBase(MAX_REALISTIC_PLAYER_VALUE_EUR);
  const maxClauseBase = eurToBase(280_000_000);
  const clubWeeklyWageTotals: Record<string, number> = {};

  const allClubsArray = Object.values(finalCareer.clubs);
  for (const p of Object.values(finalCareer.players)) {
    const pClub = p.clubId ? finalCareer.clubs[p.clubId] : null;
    // Always ensure physical biography & deterministic career/injury history exist
    if (!p.heightCm || !p.weightKg) {
      const bio = generatePhysicalBio(p.id, p.position, p.age);
      p.heightCm = p.heightCm ?? bio.heightCm;
      p.weightKg = p.weightKg ?? bio.weightKg;
    }
    if (!p.careerHistory && (p.clubId === finalCareer.userClubId || p.clubId === null)) {
      p.careerHistory = seedPlayerCareerHistory(p, pClub, finalCareer.season, allClubsArray);
    }
    if (!p.injuryHistory) {
      p.injuryHistory =
        p.injuryDays > 0 && p.recentInjuryNameId
          ? [
              {
                date: finalCareer.currentDate,
                season: finalCareer.season,
                nameId: p.recentInjuryNameId,
                nameEn: p.recentInjuryNameEn ?? p.recentInjuryNameId,
                daysOut: p.injuryDays,
                severity: p.injuryDays >= 21 ? 'SEVERE' : p.injuryDays >= 8 ? 'KNOCK' : 'NIGGLE',
              },
            ]
          : [];
    }

    if (needsEconomyCalibration || p.marketValue > maxPlayerValBase) {
      const prevRatio =
        p.lastWeekValue > 0 && p.marketValue > 0
          ? Math.max(0.86, Math.min(1.16, p.marketValue / p.lastWeekValue))
          : 1.0;
      const calibratedVal = calculateMarketValue(
        p.ca,
        p.dynamicPa,
        p.age,
        pClub?.tier ?? null,
        p.contractYears,
      );
      const nextVal = Math.min(
        maxPlayerValBase,
        Math.max(eurToBase(45_000), Math.round((calibratedVal * (0.94 + (prevRatio - 0.86) * 0.4)) / 25_000_000) * 25_000_000),
      );
      p.lastWeekValue = Math.round(nextVal / prevRatio);
      p.marketValue = nextVal;
      p.wageWeekly = calculateWeeklyWage(p.ca, pClub?.tier ?? null);
      if (p.releaseClause > 0) {
        p.releaseClause = Math.min(maxClauseBase, Math.round(nextVal * 1.75));
      }
      if (p.growthHistory && p.growthHistory.length > 0) {
        p.growthHistory = p.growthHistory.map((pt) => ({
          ...pt,
          marketValue: Math.min(
            maxPlayerValBase,
            calculateMarketValue(pt.ca, pt.dynamicPa, p.age, pClub?.tier ?? null, p.contractYears),
          ),
        }));
      }
    }

    if (p.clubId) {
      clubWeeklyWageTotals[p.clubId] = (clubWeeklyWageTotals[p.clubId] ?? 0) + p.wageWeekly;
    }
  }

  if (needsEconomyCalibration) {
    for (const club of Object.values(finalCareer.clubs)) {
      const actualWeeklyWages = clubWeeklyWageTotals[club.id] ?? 0;
      if (actualWeeklyWages > 0 && club.finances.wageBudgetWeekly < actualWeeklyWages * 1.15) {
        club.finances.wageBudgetWeekly = Math.round(actualWeeklyWages * 1.22);
      }
      if (club.worldLeagueId) {
        const meta = getLeagueMeta(club.worldLeagueId);
        const repRange = Math.max(1, meta.reputationCeiling - meta.reputationFloor);
        const repNorm = Math.max(0, Math.min(1, (club.reputation - meta.reputationFloor) / repRange));
        const repScale = 0.48 + Math.pow(repNorm, 1.5) * 2.12;
        const targetBudget = eurToBase(Math.round(meta.baseBudgetEur * repScale));
        // Only normalize wildly distorted budgets (e.g. >3x target or <25% target on AI/initial saves)
        if (club.finances.transferBudget > targetBudget * 2.8) {
          club.finances.transferBudget = targetBudget;
        } else if (club.id !== finalCareer.userClubId && club.finances.transferBudget < targetBudget * 0.35) {
          club.finances.transferBudget = Math.round(targetBudget * 0.85);
        }
        if (club.finances.balance < club.finances.transferBudget * 1.15) {
          club.finances.balance = Math.round(club.finances.transferBudget * 1.65);
        }
      }
    }
    finalCareer.economyCalibrationVersion = 2;
  }

  // One-time v3 Migration: Re-home unrealistic high-CA/PA Free Agents & repair generic Free Agent career histories
  if ((finalCareer.economyCalibrationVersion ?? 0) < 3) {
    rebalanceUnrealisticFreeAgentsAndHistories(finalCareer);
    finalCareer.economyCalibrationVersion = 3;
  }

  // One-time v4 Migration: Realistic Global Pre-Season v4 + 3 Tactical Slots + Set-Piece Priority Queues
  if ((finalCareer.economyCalibrationVersion ?? 0) < 4) {
    hydratePreSeasonV4(finalCareer);
    const userClub = finalCareer.clubs[finalCareer.userClubId];
    if (userClub) {
      const slotInit = ensureTacticSlots(userClub);
      userClub.tacticSlots = slotInit.tacticSlots;
      userClub.activeTacticSlot = slotInit.activeTacticSlot;
      userClub.setPieceTakers = assignDefaultSetPieceTakers(userClub, finalCareer.players);
    }
    finalCareer.economyCalibrationVersion = 4;
  }

  // One-time v5 Migration: Diverse real/deterministic contracts, league-calibrated wages & formula market values
  if ((finalCareer.economyCalibrationVersion ?? 0) < 5) {
    const loanedPlayerIds = new Set<string>(
      (finalCareer.activeLoans ?? []).map((l) => l.playerId),
    );
    const activePromiseIds = new Set<string>(
      (finalCareer.playerPromises ?? []).map((pr) => pr.playerId),
    );

    const seniorAll = Object.values(finalCareer.players).filter(
      (p) => p.clubId !== null && !p.isAcademy && !loanedPlayerIds.has(p.id),
    );
    const countThreeYr = seniorAll.filter((p) => p.contractYears === 3).length;
    const isUniformThreeYrBug =
      seniorAll.length > 0 && countThreeYr / seniorAll.length >= 0.55;
    const isEarlyCareer = finalCareer.season <= 1 && finalCareer.currentWeek <= 8;
    const shouldRedistributeContracts = isEarlyCareer || isUniformThreeYrBug;

    const squadBuckets = new Map<string, Player[]>();
    for (const p of Object.values(finalCareer.players)) {
      const pClub = p.clubId ? finalCareer.clubs[p.clubId] : null;
      if (p.clubId === null) {
        p.contractYears = 0;
        const faVal = Math.min(
          maxPlayerValBase,
          Math.max(eurToBase(45_000), calculateMarketValue(p.ca, p.dynamicPa, p.age, null, 0)),
        );
        p.marketValue = faVal;
        p.lastWeekValue = faVal;
        continue;
      }

      // Redistribute uniform 3-year contracts safely without touching loans or active user contract promises
      if (
        shouldRedistributeContracts &&
        !loanedPlayerIds.has(p.id) &&
        !activePromiseIds.has(p.id) &&
        (isEarlyCareer || p.contractYears === 3)
      ) {
        p.contractYears = resolveInitialContractYears({
          name: p.name,
          clubId: p.clubId,
          position: p.position,
          age: p.age,
          ca: p.ca,
          clubReputation: pClub?.reputation ?? 65,
        });
      }

      // Recalibrate wage to club/league prestige & age curve (skip mid-career user club negotiated deals)
      const isEstablishedUserDeal =
        p.clubId === finalCareer.userClubId && finalCareer.season > 1 && p.contractYears !== 3;
      if (pClub && !p.isAcademy && !isEstablishedUserDeal) {
        p.wageWeekly = calculateCalibratedWeeklyWage(p.ca, pClub, p.age);
      }

      // Recalculate ALL market values consistently from CA, PA, age & remaining contract length
      const calibratedVal = Math.min(
        maxPlayerValBase,
        Math.max(
          eurToBase(45_000),
          calculateMarketValue(p.ca, p.dynamicPa, p.age, pClub?.tier ?? null, p.contractYears),
        ),
      );
      p.marketValue = calibratedVal;
      p.lastWeekValue = calibratedVal;
      if (p.releaseClause > 0) {
        p.releaseClause = Math.min(maxClauseBase, Math.round(calibratedVal * 1.85));
      }

      let b = squadBuckets.get(p.clubId);
      if (!b) {
        b = [];
        squadBuckets.set(p.clubId, b);
      }
      b.push(p);
    }

    // Reconcile every club's wage budget against its calibrated senior payroll
    for (const [cid, squad] of squadBuckets.entries()) {
      const club = finalCareer.clubs[cid];
      if (!club) continue;
      const preserveUserWages = cid === finalCareer.userClubId && finalCareer.season > 1;
      reconcileClubWageStructure(club, squad, preserveUserWages);
    }

    finalCareer.economyCalibrationVersion = 5;
  }

  return finalCareer;
}

export interface TacticalIdentityAlignmentSummary {
  alignmentPct: number;
  philosophyNameId: string;
  philosophyNameEn: string;
  roleFitPct: number;
  familiarityPct: number;
}

export function computeTacticalIdentityAlignment(
  club: Club | undefined,
  players: Record<string, Player>,
  managerPhilosophyId?: string,
): TacticalIdentityAlignmentSummary {
  if (!club) {
    return {
      alignmentPct: 70,
      philosophyNameId: 'Seimbang',
      philosophyNameEn: 'Balanced',
      roleFitPct: 70,
      familiarityPct: 70,
    };
  }
  const activePhilId = normalizePhilosophyId(
    club.tactics?.activePhilosophyId ?? managerPhilosophyId ?? 'positional_modern',
  );
  const phil = getPhilosophyById(activePhilId);
  const familiarityPct = Math.max(0, Math.min(100, Math.round(club.tactics?.familiarity ?? 70)));

  // 1. Instruction match against active philosophy blueprint (40% weight)
  const ti = club.tactics?.teamInstructions;
  let instructionScore = 76;
  if (phil && ti) {
    let matches = 0;
    const totalChecks = 4;
    const targetTi = phil.instructions;
    if (ti.mentality === targetTi.mentality) matches += 1;
    else if (
      (ti.mentality === 'Positive' && targetTi.mentality === 'Attacking') ||
      (ti.mentality === 'Attacking' && targetTi.mentality === 'Positive') ||
      (ti.mentality === 'Balanced' && (targetTi.mentality === 'Positive' || targetTi.mentality === 'Defensive'))
    ) {
      matches += 0.5;
    }
    if (ti.defensiveLine === targetTi.defensiveLine) matches += 1;
    if (ti.pressing === targetTi.pressing) matches += 1;
    if (ti.directness === targetTi.directness) matches += 1;
    instructionScore = Math.round(45 + (matches / totalChecks) * 55);
  }

  // 2. Starting XI Specialist Role Fit (35% weight)
  const slots = club.tactics?.slots ?? [];
  let roleSum = 0;
  let roleCount = 0;
  for (const s of slots) {
    if (!s.playerId) continue;
    const p = players[s.playerId];
    if (!p) continue;
    const roleScores = evaluatePlayerRoleSuitability(p);
    const matchedRole = roleScores.find((r) => r.role === s.role) ?? roleScores[0];
    roleSum += matchedRole?.score ?? 70;
    roleCount += 1;
  }
  const roleFitPct = roleCount > 0 ? Math.round(roleSum / roleCount) : 70;

  // 3. Weighted Tactical Identity Alignment (0-100%)
  const alignmentPct = Math.max(
    25,
    Math.min(100, Math.round(instructionScore * 0.4 + roleFitPct * 0.35 + familiarityPct * 0.25)),
  );

  return {
    alignmentPct,
    philosophyNameId: phil?.nameId ?? 'Taktik Modern',
    philosophyNameEn: phil?.nameEn ?? 'Modern Tactics',
    roleFitPct,
    familiarityPct,
  };
}

