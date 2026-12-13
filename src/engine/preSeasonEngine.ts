import {
  CareerState,
  Club,
  Fixture,
  FriendlyMatch,
  MatchRecord,
  NewsArticle,
  PialaPresidenGroupRow,
  PialaPresidenMatch,
  PialaPresidenTournament,
  PreSeasonFocus,
  PreSeasonInvitation,
  PreSeasonState,
  PreSeasonTrialist,
  TrainingCampPackage,
  TrainingCampTier,
} from '../types/game';
import { addDaysISO } from './fmEngine';
import {
  buildLastPlayedMatchDateByClubMap,
  fastCloneCareer,
  getRestDaysFromLastMatchMap,
  indexPlayersByClub,
  recordPlayedMatchDate,
} from './perfUtils';
import { applyQuickSimInjuryEffects, applyQuickSimPhysicalEffects, simulateBackgroundMatch } from './match2DEngine';
import {
  finalizeCupTournamentAwards,
  resolveAndApplyMatchMotm,
} from './awardsEngine';
import { resolvePenaltyShootout } from './cupEngine';
import { generateSponsorOffers } from './clubSystemsEngine';
import { getClubEconomicScale } from './clubSystemsEngine';
import { formatMoney } from '../i18n/translations';
import { getLeagueMeta, getNationById } from '../data/globalLeagues';
import { assignUniqueShirtNumber } from './transferEngine';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function roundMoneyBase(amount: number): number {
  if (amount >= 5_000_000_000) return Math.round(amount / 250_000_000) * 250_000_000;
  if (amount >= 500_000_000) return Math.round(amount / 50_000_000) * 50_000_000;
  return Math.max(50_000_000, Math.round(amount / 10_000_000) * 10_000_000);
}

// Default Indonesian / fallback catalog (kept exported for backwards compatibility)
export const TRAINING_CAMP_PACKAGES: TrainingCampPackage[] = [
  {
    id: 'LOCAL_CAMP',
    nameId: 'TC Kompleks Latihan Domestik',
    nameEn: 'Domestic National Training Camp',
    locationId: 'Bali & Jakarta Training Complex',
    locationEn: 'Bali & Jakarta Training Complex',
    durationDays: 7,
    cost: 450_000_000,
    sharpnessGain: 15,
    familiarityGain: 10,
    moraleGain: 8,
    commercialBoostPct: 6,
    minReputation: 20,
    descId: 'Pemusatan latihan terpadu dengan lapangan standar FIFA & sesi team-building skuad.',
    descEn: 'Integrated training complex with FIFA-grade pitches and squad cohesion sessions.',
  },
  {
    id: 'HIGH_ALTITUDE',
    nameId: 'TC Dataran Tinggi Batu & Lembang',
    nameEn: 'Batu & Lembang High-Altitude Camp',
    locationId: 'Kota Batu, Jawa Timur',
    locationEn: 'Batu Highlands, East Java',
    durationDays: 8,
    cost: 650_000_000,
    sharpnessGain: 20,
    familiarityGain: 11,
    moraleGain: 7,
    commercialBoostPct: 8,
    minReputation: 28,
    descId: 'Program pengondisian VO2Max dan intensitas pressing di udara sejuk pegunungan.',
    descEn: 'High-altitude VO2Max conditioning and pressing-intensity camp in cool mountain air.',
  },
  {
    id: 'ASEAN_TOUR',
    nameId: 'Tur Pramusim ASEAN (KL & Singapura)',
    nameEn: 'ASEAN Pre-Season Tour (KL & Singapore)',
    locationId: 'Kuala Lumpur & Singapura',
    locationEn: 'Kuala Lumpur & Singapore',
    durationDays: 9,
    cost: 1_350_000_000,
    sharpnessGain: 20,
    familiarityGain: 14,
    moraleGain: 11,
    commercialBoostPct: 16,
    minReputation: 45,
    descId: 'Tur komersial regional menghadapi lawan tangguh ASEAN sekaligus mendongkrak minat sponsor regional.',
    descEn: 'Regional commercial tour across Malaysia & Singapore that lifts regional sponsor valuations.',
  },
  {
    id: 'EAST_ASIA_TOUR',
    nameId: 'Tur Asia Timur (Osaka & Seoul)',
    nameEn: 'East Asia Tour (Osaka & Seoul)',
    locationId: 'Osaka, Jepang & Seoul, Korsel',
    locationEn: 'Osaka, Japan & Seoul, South Korea',
    durationDays: 10,
    cost: 2_600_000_000,
    sharpnessGain: 24,
    familiarityGain: 17,
    moraleGain: 13,
    commercialBoostPct: 24,
    minReputation: 60,
    descId: 'Latihan berstandar J1 & K-League dengan sport science modern serta eksposur sponsor Asia Timur.',
    descEn: 'J1/K-League standard sports science camp unlocking major East Asian commercial visibility.',
  },
  {
    id: 'EUROPE_TOUR',
    nameId: 'Tur Pramusim Eropa (Belanda & Spanyol)',
    nameEn: 'European Pre-Season Tour (Netherlands & Spain)',
    locationId: 'Zeist, Belanda & Marbella, Spanyol',
    locationEn: 'Zeist, Netherlands & Marbella, Spain',
    durationDays: 11,
    cost: 4_800_000_000,
    sharpnessGain: 28,
    familiarityGain: 22,
    moraleGain: 16,
    commercialBoostPct: 35,
    minReputation: 68,
    descId: 'Program pramusim prestisius Eropa untuk memaksimalkan taktik modern & daya tarik sponsor global.',
    descEn: 'Prestigious European training camp maximizing tactical cohesion and global sponsor offers.',
  },
];

/**
 * Generates club-aware, region-authentic & economically scaled global training camp packages.
 */
export function getTrainingCampPackagesForClub(club?: Club | null): TrainingCampPackage[] {
  if (!club) return TRAINING_CAMP_PACKAGES;

  const econScale = clamp(getClubEconomicScale(club), 0.55, 22);
  const isUefa = club.confederation === 'EUROPE';
  const isNonIdnAsia = Boolean(club.nationId && club.nationId !== 'IDN' && !isUefa);

  if (isUefa) {
    const domesticHub: Record<string, { nameId: string; nameEn: string; locId: string; locEn: string }> = {
      ENG: { nameId: 'TC St. George’s Park Nasional', nameEn: 'St. George’s Park National Camp', locId: 'Burton-upon-Trent, Inggris', locEn: 'Burton-upon-Trent, England' },
      ESP: { nameId: 'TC Ciudad del Fútbol Las Rozas', nameEn: 'Las Rozas Football Complex Camp', locId: 'Madrid, Spanyol', locEn: 'Madrid, Spain' },
      ITA: { nameId: 'TC Centro Tecnico Coverciano', nameEn: 'Coverciano Technical Center Camp', locId: 'Florence, Italia', locEn: 'Florence, Italy' },
      GER: { nameId: 'TC Sportzentrum Herzogenaurach', nameEn: 'Herzogenaurach Sports Campus', locId: 'Bavaria, Jerman', locEn: 'Bavaria, Germany' },
      FRA: { nameId: 'TC INF Clairefontaine', nameEn: 'Clairefontaine National Camp', locId: 'Yvelines, Prancis', locEn: 'Yvelines, France' },
      NED: { nameId: 'TC KNVB Campus Zeist', nameEn: 'KNVB Campus Zeist Camp', locId: 'Zeist, Belanda', locEn: 'Zeist, Netherlands' },
      POR: { nameId: 'TC Cidade do Futebol Oeiras', nameEn: 'Cidade do Futebol Camp', locId: 'Lisbon, Portugal', locEn: 'Lisbon, Portugal' },
    };
    const dom = domesticHub[club.nationId ?? 'ENG'] ?? {
      nameId: 'TC Kompleks Latihan Domestik',
      nameEn: 'Domestic Elite Training Complex',
      locId: `${club.city} & Kompleks Nasional`,
      locEn: `${club.city} & National Complex`,
    };

    return [
      {
        id: 'LOCAL_CAMP',
        nameId: dom.nameId,
        nameEn: dom.nameEn,
        locationId: dom.locId,
        locationEn: dom.locEn,
        durationDays: 7,
        cost: roundMoneyBase(420_000_000 * econScale),
        sharpnessGain: 16,
        familiarityGain: 12,
        moraleGain: 8,
        commercialBoostPct: 6,
        minReputation: 25,
        descId: 'Program kebugaran dasar & integrasi taktik di fasilitas elit domestik tanpa kelelahan perjalanan.',
        descEn: 'Core conditioning and tactical integration at an elite domestic facility with zero jet lag.',
      },
      {
        id: 'HIGH_ALTITUDE',
        nameId: 'TC Dataran Tinggi Alpen (Austria & Swiss)',
        nameEn: 'Alpine High-Altitude Camp (Austria & Switzerland)',
        locationId: 'Seefeld, Austria & Engadin, Swiss',
        locationEn: 'Seefeld, Austria & Engadin, Switzerland',
        durationDays: 8,
        cost: roundMoneyBase(720_000_000 * econScale),
        sharpnessGain: 22,
        familiarityGain: 14,
        moraleGain: 9,
        commercialBoostPct: 10,
        minReputation: 42,
        descId: 'Latihan intensitas pressing tinggi dan VO2Max favorit klub top Eropa di pegunungan Alpen.',
        descEn: 'Intensive VO2Max and high-pressing conditioning preferred by elite European clubs in the Alps.',
      },
      {
        id: 'ASEAN_TOUR',
        nameId: 'TC Mediterania (Algarve & Marbella)',
        nameEn: 'Mediterranean Warm-Weather Camp (Algarve & Marbella)',
        locationId: 'Algarve, Portugal & Marbella, Spanyol',
        locationEn: 'Algarve, Portugal & Marbella, Spain',
        durationDays: 9,
        cost: roundMoneyBase(1_050_000_000 * econScale),
        sharpnessGain: 22,
        familiarityGain: 16,
        moraleGain: 12,
        commercialBoostPct: 16,
        minReputation: 52,
        descId: 'Kamp cuaca hangat berfasilitas kelas dunia untuk menyempurnakan bola mati dan kohesi ruang ganti.',
        descEn: 'World-class warm-weather resort focusing on set-piece mastery and squad cohesion.',
      },
      {
        id: 'EAST_ASIA_TOUR',
        nameId: 'Tur Komersial Asia Timur (Tokyo & Seoul)',
        nameEn: 'East Asia Commercial Tour (Tokyo & Seoul)',
        locationId: 'Tokyo, Jepang & Seoul, Korea Selatan',
        locationEn: 'Tokyo, Japan & Seoul, South Korea',
        durationDays: 10,
        cost: roundMoneyBase(1_750_000_000 * econScale),
        sharpnessGain: 24,
        familiarityGain: 17,
        moraleGain: 14,
        commercialBoostPct: 26,
        minReputation: 68,
        descId: 'Tur musim panas bergengsi di pasar Asia Timur yang mendongkrak valuasi sponsor global secara drastis.',
        descEn: 'High-profile East Asia summer tour dramatically expanding global commercial and sponsor value.',
      },
      {
        id: 'EUROPE_TOUR',
        nameId: 'Tur Amerika Utara (New York, Miami & LA)',
        nameEn: 'North America Summer Tour (NY, Miami & LA)',
        locationId: 'New York, Miami & Los Angeles, AS',
        locationEn: 'New York, Miami & Los Angeles, USA',
        durationDays: 11,
        cost: roundMoneyBase(2_450_000_000 * econScale),
        sharpnessGain: 26,
        familiarityGain: 20,
        moraleGain: 16,
        commercialBoostPct: 36,
        minReputation: 75,
        descId: 'Tur stadion megah Amerika Serikat dengan eksposur siaran global tertinggi dan bonus sponsor maksimal.',
        descEn: 'Blockbuster US stadium tour delivering peak global media exposure and maximum sponsor uplift.',
      },
    ];
  }

  if (isNonIdnAsia) {
    return [
      {
        id: 'LOCAL_CAMP',
        nameId: 'TC Pusat Latihan Nasional',
        nameEn: 'National Football Training Center',
        locationId: `${club.city} & Kompleks Nasional`,
        locationEn: `${club.city} & National Complex`,
        durationDays: 7,
        cost: roundMoneyBase(420_000_000 * econScale),
        sharpnessGain: 16,
        familiarityGain: 11,
        moraleGain: 8,
        commercialBoostPct: 6,
        minReputation: 25,
        descId: 'Pemusatan latihan terfokus di dalam negeri untuk membangun ritme fisik dan taktik awal.',
        descEn: 'Focused domestic camp building foundational physical rhythm and tactical familiarity.',
      },
      {
        id: 'HIGH_ALTITUDE',
        nameId: 'TC Dataran Tinggi Nagano & Gangwon',
        nameEn: 'Nagano & Gangwon Mountain Camp',
        locationId: 'Nagano, Jepang / Gangwon, Korsel',
        locationEn: 'Nagano, Japan / Gangwon, South Korea',
        durationDays: 8,
        cost: roundMoneyBase(680_000_000 * econScale),
        sharpnessGain: 21,
        familiarityGain: 13,
        moraleGain: 9,
        commercialBoostPct: 10,
        minReputation: 38,
        descId: 'Program daya tahan aerobik dan pressing intensif di kompleks pegunungan Asia Timur.',
        descEn: 'Aerobic endurance and high-intensity pressing program in cool East Asian mountain facilities.',
      },
      {
        id: 'ASEAN_TOUR',
        nameId: 'Tur Pramusim Asia Tenggara (Bangkok & Singapura)',
        nameEn: 'Southeast Asia Tour (Bangkok & Singapore)',
        locationId: 'Bangkok & Singapura',
        locationEn: 'Bangkok & Singapore',
        durationDays: 9,
        cost: roundMoneyBase(1_050_000_000 * econScale),
        sharpnessGain: 21,
        familiarityGain: 15,
        moraleGain: 12,
        commercialBoostPct: 18,
        minReputation: 48,
        descId: 'Tur komersial di basis penggemar besar Asia Tenggara untuk meningkatkan daya tarik sponsor.',
        descEn: 'Commercial fan-engagement tour across booming Southeast Asian football markets.',
      },
      {
        id: 'EAST_ASIA_TOUR',
        nameId: 'TC Elit Teluk (Doha Aspire & Dubai)',
        nameEn: 'Gulf Elite Camp (Doha Aspire & Dubai)',
        locationId: 'Doha, Qatar & Dubai, UEA',
        locationEn: 'Doha, Qatar & Dubai, UAE',
        durationDays: 10,
        cost: roundMoneyBase(1_650_000_000 * econScale),
        sharpnessGain: 25,
        familiarityGain: 18,
        moraleGain: 14,
        commercialBoostPct: 26,
        minReputation: 60,
        descId: 'Fasilitas sport science Aspire Academy kelas dunia dan eksposur sponsor Timur Tengah.',
        descEn: 'World-class Aspire Academy sports science facilities with major Middle East commercial reach.',
      },
      {
        id: 'EUROPE_TOUR',
        nameId: 'Tur Pramusim Eropa (Austria & Belanda)',
        nameEn: 'European Summer Tour (Austria & Netherlands)',
        locationId: 'Salzburg, Austria & Zeist, Belanda',
        locationEn: 'Salzburg, Austria & Zeist, Netherlands',
        durationDays: 11,
        cost: roundMoneyBase(2_400_000_000 * econScale),
        sharpnessGain: 28,
        familiarityGain: 22,
        moraleGain: 16,
        commercialBoostPct: 35,
        minReputation: 68,
        descId: 'Ujian taktik standar Eropa menghadapi klub papan atas dan mendongkrak prestise global klub.',
        descEn: 'European-grade tactical camp boosting global prestige and premium sponsor valuations.',
      },
    ];
  }

  // Indonesia / scaled default
  return TRAINING_CAMP_PACKAGES.map((pkg) => ({
    ...pkg,
    cost: roundMoneyBase(pkg.cost * clamp(econScale, 0.75, 2.2)),
  }));
}

function buildGroupStandings(groupA: string[], groupB: string[]): PialaPresidenGroupRow[] {
  const make = (clubId: string, group: 'A' | 'B'): PialaPresidenGroupRow => ({
    clubId,
    group,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
  });
  return [...groupA.map((id) => make(id, 'A')), ...groupB.map((id) => make(id, 'B'))];
}

export function sortPialaPresidenGroup(
  rows: PialaPresidenGroupRow[],
  group: 'A' | 'B',
): PialaPresidenGroupRow[] {
  return rows
    .filter((r) => r.group === group)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const gdA = a.gf - a.ga;
      const gdB = b.gf - b.ga;
      if (gdB !== gdA) return gdB - gdA;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.clubId.localeCompare(b.clubId);
    });
}

/**
 * Generates 3 reputation-appropriate pre-season tournament invitations (Prestige, Continental, Domestic).
 */
export function generatePreSeasonInvitations(
  clubs: Record<string, Club>,
  season: number,
  userClubId: string,
): PreSeasonInvitation[] {
  const allClubs = Object.values(clubs);
  const userClub = clubs[userClubId];
  const userRep = userClub?.reputation ?? 60;
  const userNationId = userClub?.nationId;
  const userNation = userNationId ? getNationById(userNationId) : undefined;
  const isUefa = userClub?.confederation === 'EUROPE';
  const isNonIdnAsia = Boolean(userNationId && userNationId !== 'IDN' && !isUefa);
  const econScale = userClub ? clamp(getClubEconomicScale(userClub), 0.6, 20) : 1;
  const yearLabel = 2025 + season;

  const pickParticipants = (pool: Club[], secondaryPool: Club[]): string[] => {
    const ids: string[] = userClub ? [userClub.id] : [];
    for (const c of pool) {
      if (ids.length >= 8) break;
      if (!ids.includes(c.id)) ids.push(c.id);
    }
    for (const c of secondaryPool) {
      if (ids.length >= 8) break;
      if (!ids.includes(c.id)) ids.push(c.id);
    }
    for (const c of allClubs) {
      if (ids.length >= 8) break;
      if (!ids.includes(c.id)) ids.push(c.id);
    }
    return ids.slice(0, 8);
  };

  const domesticPool = allClubs
    .filter((c) =>
      userNationId
        ? c.nationId === userNationId && c.id !== userClubId
        : c.region !== 'ASIA' && c.id !== userClubId,
    )
    .sort((a, b) => Math.abs(a.reputation - userRep) - Math.abs(b.reputation - userRep));

  const foreignSimilar = allClubs
    .filter((c) => (userNationId ? c.nationId !== userNationId : c.region === 'ASIA') && c.id !== userClubId)
    .sort((a, b) => Math.abs(a.reputation - userRep) - Math.abs(b.reputation - userRep));

  const eliteGlobal = allClubs
    .filter((c) => c.id !== userClubId && c.reputation >= Math.max(66, userRep - 6))
    .sort((a, b) => b.reputation - a.reputation);

  const prestigeParticipants = pickParticipants(
    eliteGlobal.slice((season - 1) * 2, (season - 1) * 2 + 12),
    foreignSimilar,
  );
  const continentalParticipants = pickParticipants(
    [...foreignSimilar.slice(0, 5), ...domesticPool.slice(0, 3)],
    allClubs,
  );
  const domesticParticipants = pickParticipants(
    [...domesticPool.slice(0, 5), ...foreignSimilar.slice(0, 2)],
    allClubs,
  );

  return [
    {
      id: `inv_prestige_s${season}`,
      tier: 'PRESTIGE',
      nameId: isUefa
        ? `International Champions Cup ${yearLabel}`
        : isNonIdnAsia
        ? `Asia-Pacific Champions Cup ${yearLabel}`
        : `Piala Internasional Nusantara ${yearLabel}`,
      nameEn: isUefa
        ? `International Champions Cup ${yearLabel}`
        : isNonIdnAsia
        ? `Asia-Pacific Champions Cup ${yearLabel}`
        : `Nusantara International Cup ${yearLabel}`,
      hostVenueId: isUefa
        ? 'New York, London & Munich'
        : isNonIdnAsia
        ? 'Tokyo, Doha & London'
        : 'Jakarta, Singapura & Tokyo',
      hostVenueEn: isUefa
        ? 'New York, London & Munich'
        : isNonIdnAsia
        ? 'Tokyo, Doha & London'
        : 'Jakarta, Singapore & Tokyo',
      appearanceFee: roundMoneyBase(1_600_000_000 * econScale),
      championPrize: roundMoneyBase(7_500_000_000 * econScale),
      commercialBoostPct: 20,
      minReputation: Math.min(userRep, 68),
      participantIds: prestigeParticipants,
      descId: 'Undangan turnamen elit lintas liga melawan klub papan atas dengan uang tampil & eksposur sponsor tertinggi.',
      descEn: 'Elite cross-league summer tournament featuring heavyweight clubs and the highest commercial appearance fee.',
    },
    {
      id: `inv_continental_s${season}`,
      tier: 'CONTINENTAL',
      nameId: isUefa
        ? `European Summer Trophy ${yearLabel}`
        : isNonIdnAsia
        ? `Asian Summer Invitational ${yearLabel}`
        : `ASEAN Summer Cup ${yearLabel}`,
      nameEn: isUefa
        ? `European Summer Trophy ${yearLabel}`
        : isNonIdnAsia
        ? `Asian Summer Invitational ${yearLabel}`
        : `ASEAN Summer Cup ${yearLabel}`,
      hostVenueId: isUefa
        ? 'Lisbon, Amsterdam & Vienna'
        : isNonIdnAsia
        ? 'Seoul, Osaka & Bangkok'
        : 'Jakarta, Bandung & Kuala Lumpur',
      hostVenueEn: isUefa
        ? 'Lisbon, Amsterdam & Vienna'
        : isNonIdnAsia
        ? 'Seoul, Osaka & Bangkok'
        : 'Jakarta, Bandung & Kuala Lumpur',
      appearanceFee: roundMoneyBase(950_000_000 * econScale),
      championPrize: roundMoneyBase(4_500_000_000 * econScale),
      commercialBoostPct: 12,
      minReputation: 38,
      participantIds: continentalParticipants,
      descId: 'Turnamen regional seimbang menghadapi kombinasi klub asing setara & rival domestik untuk menguji taktik.',
      descEn: 'Balanced regional invitational mixing similar-tier foreign opposition and domestic rivals.',
    },
    {
      id: `inv_domestic_s${season}`,
      tier: 'DOMESTIC',
      nameId: isUefa
        ? `Piala Pramusim ${userNation?.nameId ?? 'Domestik'} ${yearLabel}`
        : isNonIdnAsia
        ? `Piala Pramusim ${userNation?.nameId ?? 'Nasional'} ${yearLabel}`
        : `Piala Presiden ${yearLabel}`,
      nameEn: isUefa
        ? `${userNation?.nameEn ?? 'Domestic'} Summer Cup ${yearLabel}`
        : isNonIdnAsia
        ? `${userNation?.nameEn ?? 'National'} Pre-Season Cup ${yearLabel}`
        : `Piala Presiden ${yearLabel}`,
      hostVenueId: `${userClub?.city ?? 'Stadion Nasional'} & Stadion Domestik`,
      hostVenueEn: `${userClub?.city ?? 'National Stadium'} & Domestic Venues`,
      appearanceFee: roundMoneyBase(480_000_000 * econScale),
      championPrize: roundMoneyBase(2_400_000_000 * econScale),
      commercialBoostPct: 6,
      minReputation: 15,
      participantIds: domesticParticipants,
      descId: 'Turnamen domestik berintensitas terukur dengan minim perjalanan — ideal untuk merotasi skuad & pemain muda.',
      descEn: 'Low-travel domestic pre-season cup ideal for rotating the full squad and testing young prospects.',
    },
  ];
}

function buildTournamentFromParticipants(
  inv: PreSeasonInvitation,
  season: number,
  startDate: string,
  userClubId: string,
): PialaPresidenTournament {
  const participants = inv.participantIds.slice(0, 8);
  const groupA = [participants[0], participants[2], participants[4], participants[6]].filter(Boolean);
  const groupB = [participants[1], participants[3], participants[5], participants[7]].filter(Boolean);

  const md1Date = addDaysISO(startDate, 14);
  const md2Date = addDaysISO(startDate, 17);
  const md3Date = addDaysISO(startDate, 20);

  const makeGroupMatches = (g: string[], stage: 'GROUP_A' | 'GROUP_B', prefix: string): PialaPresidenMatch[] => {
    if (g.length < 4) return [];
    return [
      { id: `pp_s${season}_${prefix}_m1`, season, stage, matchDayLabel: 'MD 1', date: md1Date, homeClubId: g[0], awayClubId: g[1], played: false, homeGoals: 0, awayGoals: 0 },
      { id: `pp_s${season}_${prefix}_m2`, season, stage, matchDayLabel: 'MD 1', date: md1Date, homeClubId: g[2], awayClubId: g[3], played: false, homeGoals: 0, awayGoals: 0 },
      { id: `pp_s${season}_${prefix}_m3`, season, stage, matchDayLabel: 'MD 2', date: md2Date, homeClubId: g[0], awayClubId: g[2], played: false, homeGoals: 0, awayGoals: 0 },
      { id: `pp_s${season}_${prefix}_m4`, season, stage, matchDayLabel: 'MD 2', date: md2Date, homeClubId: g[1], awayClubId: g[3], played: false, homeGoals: 0, awayGoals: 0 },
      { id: `pp_s${season}_${prefix}_m5`, season, stage, matchDayLabel: 'MD 3', date: md3Date, homeClubId: g[0], awayClubId: g[3], played: false, homeGoals: 0, awayGoals: 0 },
      { id: `pp_s${season}_${prefix}_m6`, season, stage, matchDayLabel: 'MD 3', date: md3Date, homeClubId: g[1], awayClubId: g[2], played: false, homeGoals: 0, awayGoals: 0 },
    ];
  };

  return {
    season,
    nameId: inv.nameId,
    nameEn: inv.nameEn,
    hostVenueId: inv.hostVenueId,
    hostVenueEn: inv.hostVenueEn,
    userParticipating: participants.includes(userClubId),
    groups: { A: groupA, B: groupB },
    standings: buildGroupStandings(groupA, groupB),
    matches: [
      ...makeGroupMatches(groupA, 'GROUP_A', 'ga'),
      ...makeGroupMatches(groupB, 'GROUP_B', 'gb'),
    ],
    knockoutGenerated: false,
    finalGenerated: false,
    prizes: {
      champion: inv.championPrize,
      runnerUp: roundMoneyBase(inv.championPrize * 0.45),
      third: roundMoneyBase(inv.championPrize * 0.3),
      fourth: roundMoneyBase(inv.championPrize * 0.18),
    },
    prizesAwarded: false,
  };
}

export function generateSeasonPreSeason(
  clubs: Record<string, Club>,
  season: number,
  startDate: string,
  leagueKickoffDate: string,
  userClubId: string,
): PreSeasonState {
  const invitations = generatePreSeasonInvitations(clubs, season, userClubId);
  const defaultInv = invitations[1] ?? invitations[0];

  // Placeholder empty tournament until user accepts one of the 3 invitations
  const emptyTournament: PialaPresidenTournament = {
    season,
    nameId: defaultInv.nameId,
    nameEn: defaultInv.nameEn,
    hostVenueId: defaultInv.hostVenueId,
    hostVenueEn: defaultInv.hostVenueEn,
    userParticipating: false,
    groups: { A: [], B: [] },
    standings: [],
    matches: [],
    knockoutGenerated: false,
    finalGenerated: false,
    prizes: {
      champion: defaultInv.championPrize,
      runnerUp: roundMoneyBase(defaultInv.championPrize * 0.45),
      third: roundMoneyBase(defaultInv.championPrize * 0.3),
      fourth: roundMoneyBase(defaultInv.championPrize * 0.18),
    },
    prizesAwarded: false,
  };

  return {
    season,
    startDate,
    leagueKickoffDate,
    pialaPresiden: emptyTournament,
    friendlies: [],
    commercialBoostPct: 0,
    focus: 'BALANCED_PREP',
    invitations,
    invitationStatus: 'PENDING',
    trialists: [],
    academyCallUpIds: [],
    playerMinutes: {},
    sharpnessInitialized: false,
  };
}

/**
 * Applies realistic strict pre-season sharpness reset (45–55% match sharpness after summer break)
 * so playing friendlies, camps, and rotating the squad is genuinely necessary before Week 1.
 */
export function applyStrictPreSeasonSharpnessReset(career: CareerState): void {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return;

  Object.values(career.players).forEach((p) => {
    if (p.clubId !== career.userClubId || p.isAcademy) return;
    let hash = 0;
    for (let i = 0; i < p.id.length; i++) hash = (hash * 31 + p.id.charCodeAt(i)) % 1000;
    const staminaBonus = Math.round((p.attributes.stamina - 11) * 0.45);
    const ageAdj = p.age >= 32 ? -2 : p.age <= 22 ? 2 : 0;
    const baseSharp = 47 + (hash % 8) + staminaBonus + ageAdj;
    p.sharpness = clamp(baseSharp, 45, 55);
    p.fitness = clamp(82 + (hash % 11), 80, 94);
  });

  // Slight off-season tactical rust
  userClub.tactics.familiarity = clamp(Math.min(userClub.tactics.familiarity, 68), 54, 68);
  if (career.preSeason) {
    career.preSeason.sharpnessInitialized = true;
    career.preSeason.playerMinutes = career.preSeason.playerMinutes ?? {};
  }
}

/**
 * Migration v4 helper: upgrades an active pre-season save cleanly without destroying booked camps or matches.
 */
export function hydratePreSeasonV4(career: CareerState): void {
  const ps = career.preSeason;
  if (!ps) return;
  const inPreSeasonWindow = career.currentDate < ps.leagueKickoffDate;

  if (!ps.focus) ps.focus = 'BALANCED_PREP';
  if (!ps.trialists) ps.trialists = [];
  if (!ps.academyCallUpIds) ps.academyCallUpIds = [];
  if (!ps.playerMinutes) ps.playerMinutes = {};

  if (!ps.invitations || ps.invitations.length === 0) {
    ps.invitations = generatePreSeasonInvitations(career.clubs, ps.season, career.userClubId);
  }

  const anyTournamentPlayed = ps.pialaPresiden.matches.some((m) => m.played);
  const anyFriendlyPlayed = ps.friendlies.some((f) => f.played);

  if (!ps.invitationStatus) {
    if (anyTournamentPlayed) {
      ps.invitationStatus = 'ACCEPTED';
    } else if (inPreSeasonWindow) {
      // Allow user to choose from the 3 realistic invitations right away!
      ps.invitationStatus = 'PENDING';
      ps.pialaPresiden.userParticipating = false;
      ps.pialaPresiden.matches = [];
      ps.pialaPresiden.standings = [];
      ps.pialaPresiden.groups = { A: [], B: [] };
    } else {
      ps.invitationStatus = 'DECLINED';
    }
  }

  if (inPreSeasonWindow && !ps.sharpnessInitialized && !anyTournamentPlayed && !anyFriendlyPlayed) {
    applyStrictPreSeasonSharpnessReset(career);
  }
}

export function setPreSeasonFocus(career: CareerState, focus: PreSeasonFocus): CareerState {
  if (!career.preSeason) return career;
  const next = fastCloneCareer(career);
  next.preSeason!.focus = focus;
  return next;
}

export function acceptPreSeasonInvitation(
  career: CareerState,
  invitationId: string,
): { career: CareerState; errorId?: string; errorEn?: string } {
  const ps = career.preSeason;
  if (!ps) return { career };
  if (career.currentDate >= ps.leagueKickoffDate) {
    return { career, errorId: 'Periode pramusim telah berakhir.', errorEn: 'Pre-season period has ended.' };
  }
  const inv = (ps.invitations ?? []).find((i) => i.id === invitationId);
  if (!inv) {
    return { career, errorId: 'Undangan turnamen tidak ditemukan.', errorEn: 'Tournament invitation not found.' };
  }
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return { career };
  if (userClub.reputation < inv.minReputation) {
    return {
      career,
      errorId: `Reputasi minimal ${inv.minReputation} diperlukan untuk menerima undangan ${inv.nameId}.`,
      errorEn: `Minimum reputation ${inv.minReputation} required for ${inv.nameEn}.`,
    };
  }

  const next = fastCloneCareer(career);
  const nextPs = next.preSeason!;
  const club = next.clubs[next.userClubId];

  // Ensure MD1 is always after currentDate and fits cleanly before kickoff
  const minMd1 = addDaysISO(next.currentDate, 2);
  const baseStart = minMd1 > addDaysISO(nextPs.startDate, 14) ? addDaysISO(minMd1, -14) : nextPs.startDate;
  nextPs.pialaPresiden = buildTournamentFromParticipants(inv, nextPs.season, baseStart, next.userClubId);
  nextPs.invitationStatus = 'ACCEPTED';
  nextPs.selectedInvitationId = inv.id;
  nextPs.commercialBoostPct = Math.min(45, (nextPs.commercialBoostPct ?? 0) + inv.commercialBoostPct);

  // Credit appearance fee immediately
  if (inv.appearanceFee > 0) {
    club.finances.balance += inv.appearanceFee;
    club.finances.ledger.unshift({
      id: `led_inv_fee_${inv.id}`,
      date: next.currentDate,
      category: 'Prize',
      descriptionId: `Uang tampil ${inv.nameId}`,
      descriptionEn: `${inv.nameEn} appearance fee`,
      amount: inv.appearanceFee,
    });
  }

  // Remove any unplayed friendlies that conflict with new tournament dates
  const tourneyDates = new Set(
    nextPs.pialaPresiden.matches
      .filter((m) => m.homeClubId === club.id || m.awayClubId === club.id)
      .map((m) => m.date),
  );
  nextPs.friendlies = nextPs.friendlies.filter((f) => f.played || !tourneyDates.has(f.date));

  // Refresh sponsor offers with commercial boost
  next.sponsorOffers = generateSponsorOffers(club, next.season, next.currentDate, nextPs.commercialBoostPct);

  next.inbox.unshift({
    id: `msg_inv_accept_${inv.id}`,
    date: next.currentDate,
    read: false,
    category: 'Match',
    titleId: `Undangan Diterima: ${inv.nameId}`,
    titleEn: `Invitation Accepted: ${inv.nameEn}`,
    bodyId: `${club.name} resmi berpartisipasi di ${inv.nameId} (${inv.hostVenueId}). Uang tampil sebesar ${formatMoney(inv.appearanceFee, 'id')} langsung masuk kas klub dan eksposur sponsor meningkat +${inv.commercialBoostPct}%.`,
    bodyEn: `${club.name} confirmed entry in ${inv.nameEn} (${inv.hostVenueEn}). The ${formatMoney(inv.appearanceFee, 'en')} appearance fee has been credited and sponsor exposure rose +${inv.commercialBoostPct}%.`,
  });

  return { career: next };
}

export function declinePreSeasonInvitations(career: CareerState): CareerState {
  if (!career.preSeason) return career;
  const next = fastCloneCareer(career);
  const nextPs = next.preSeason!;
  nextPs.invitationStatus = 'DECLINED';
  nextPs.selectedInvitationId = undefined;
  nextPs.pialaPresiden.userParticipating = false;
  nextPs.pialaPresiden.matches = [];
  nextPs.pialaPresiden.standings = [];
  nextPs.pialaPresiden.groups = { A: [], B: [] };
  return next;
}

/**
 * Assistant Manager automatically schedules up to 4 gradual-ramp friendlies spaced 4–5 days apart
 * (1 warmup vs lower tier -> 2 tests vs similar tier -> 1 marquee dress rehearsal).
 */
export function autoArrangeAssistantFriendlies(
  career: CareerState,
): { career: CareerState; scheduledCount: number; errorId?: string; errorEn?: string } {
  const ps = career.preSeason;
  if (!ps || career.currentDate >= ps.leagueKickoffDate) {
    return { career, scheduledCount: 0, errorId: 'Periode pramusim telah berakhir.', errorEn: 'Pre-season has ended.' };
  }

  const userClub = career.clubs[career.userClubId];
  if (!userClub) return { career, scheduledCount: 0 };

  const blockedDates = new Set<string>();
  ps.friendlies.forEach((f) => blockedDates.add(f.date));
  ps.pialaPresiden.matches
    .filter((m) => m.homeClubId === userClub.id || m.awayClubId === userClub.id)
    .forEach((m) => blockedDates.add(m.date));

  const targetCount = Math.max(0, 4 - ps.friendlies.length);
  if (targetCount === 0) {
    return {
      career,
      scheduledCount: 0,
      errorId: 'Sudah terdapat minimal 4 jadwal uji coba di kalender pramusim.',
      errorEn: 'You already have at least 4 pre-season friendlies scheduled.',
    };
  }

  const allOthers = Object.values(career.clubs).filter((c) => c.id !== userClub.id);
  const alreadyFacing = new Set(
    ps.friendlies.map((f) => (f.homeClubId === userClub.id ? f.awayClubId : f.homeClubId)),
  );
  const avail = allOthers.filter((c) => !alreadyFacing.has(c.id));

  const rep = userClub.reputation;
  const lowerPool = avail
    .filter((c) => c.reputation <= rep - 8 && c.reputation >= rep - 26)
    .sort((a, b) => b.reputation - a.reputation);
  const equalPool = avail
    .filter((c) => Math.abs(c.reputation - rep) <= 7)
    .sort((a, b) => Math.abs(a.reputation - rep) - Math.abs(b.reputation - rep));
  const marqueePool = avail
    .filter((c) => c.reputation >= rep + 3 && c.reputation <= rep + 18)
    .sort((a, b) => a.reputation - b.reputation);

  const chosenOpps: Club[] = [];
  const used = new Set<string>();
  const pickFrom = (pool: Club[], fallback: Club[]) => {
    const found = pool.find((c) => !used.has(c.id)) ?? fallback.find((c) => !used.has(c.id));
    if (found) {
      used.add(found.id);
      chosenOpps.push(found);
    }
  };

  pickFrom(lowerPool, avail);
  pickFrom(equalPool, avail);
  pickFrom(equalPool, avail);
  pickFrom(marqueePool, equalPool.length ? equalPool : avail);

  // Find candidate dates spaced 4–5 days apart strictly between currentDate+2 and kickoff-3
  const candidateDates: string[] = [];
  let cursor = addDaysISO(career.currentDate, 2);
  const lastAllowed = addDaysISO(ps.leagueKickoffDate, -3);
  let dateIter = 0;
  const maxDateIterations = 120;
  while (cursor <= lastAllowed && candidateDates.length < targetCount && dateIter < maxDateIterations) {
    dateIter++;
    const tooClose = Array.from(blockedDates).some((d) => {
      const diff = Math.abs(new Date(cursor).getTime() - new Date(d).getTime()) / 86_400_000;
      return diff < 3;
    });
    if (!tooClose) {
      candidateDates.push(cursor);
      blockedDates.add(cursor);
      cursor = addDaysISO(cursor, 5);
    } else {
      cursor = addDaysISO(cursor, 1);
    }
  }

  if (candidateDates.length === 0) {
    return {
      career,
      scheduledCount: 0,
      errorId: 'Tidak ada celah tanggal kosong tersisa sebelum kick-off liga.',
      errorEn: 'No open date slots remain before league kick-off.',
    };
  }

  let next = fastCloneCareer(career);
  let count = 0;
  for (let i = 0; i < Math.min(candidateDates.length, chosenOpps.length); i++) {
    const opp = chosenOpps[i];
    const date = candidateDates[i];
    const isHome = i % 2 === 0 || i === candidateDates.length - 1;
    const res = scheduleFriendlyMatch(next, opp.id, date, isHome);
    if (!res.errorId) {
      next = res.career;
      count += 1;
    }
  }

  return { career: next, scheduledCount: count };
}

/**
 * Invites a Free Agent on a 14-day zero-wage pre-season trial (max 3 active trialists).
 */
export function invitePreSeasonTrialist(
  career: CareerState,
  playerId: string,
): { career: CareerState; errorId?: string; errorEn?: string } {
  const ps = career.preSeason;
  if (!ps || career.currentDate >= ps.leagueKickoffDate) {
    return {
      career,
      errorId: 'Seleksi trialist hanya dapat dilakukan selama periode pramusim.',
      errorEn: 'Trialists can only be invited during the pre-season window.',
    };
  }
  const activeTrialists = ps.trialists ?? [];
  if (activeTrialists.length >= 3) {
    return {
      career,
      errorId: 'Maksimal 3 pemain trialist aktif dalam satu waktu.',
      errorEn: 'Maximum 3 active trialists allowed at once.',
    };
  }
  const player = career.players[playerId];
  if (!player || player.clubId !== null) {
    return {
      career,
      errorId: 'Hanya pemain berstatus Free Agent yang dapat diundang seleksi.',
      errorEn: 'Only Free Agent players can be invited on trial.',
    };
  }

  const next = fastCloneCareer(career);
  const nextPs = next.preSeason!;
  const p = next.players[playerId];
  const rawEnd = addDaysISO(next.currentDate, 14);
  const endDate = rawEnd > nextPs.leagueKickoffDate ? nextPs.leagueKickoffDate : rawEnd;

  const userClub = next.clubs[next.userClubId];
  p.clubId = next.userClubId;
  p.shirtNumber = assignUniqueShirtNumber(
    next.players,
    next.userClubId,
    p.position,
    undefined,
    p.id,
    { club: userClub, isAcademy: false, age: p.age },
  );
  p.isTrialist = true;
  p.trialExpiresDate = endDate;
  p.wageWeekly = 0;
  p.contractYears = 0;
  p.sharpness = clamp(p.sharpness, 48, 62);

  if (userClub?.tactics) {
    const starterSet = new Set(userClub.tactics.slots.map((s) => s.playerId).filter(Boolean));
    if (!starterSet.has(p.id) && !(userClub.tactics.benchIds ?? []).includes(p.id)) {
      const mergedBench = [...(userClub.tactics.benchIds ?? []), p.id]
        .filter((id) => !starterSet.has(id) && next.players[id]?.clubId === userClub.id)
        .sort((a, b) => (next.players[b]?.ca ?? 0) - (next.players[a]?.ca ?? 0))
        .slice(0, 9);
      userClub.tactics.benchIds = mergedBench;
    }
  }

  const trialEntry: PreSeasonTrialist = {
    playerId: p.id,
    startDate: next.currentDate,
    endDate,
    matchesPlayed: 0,
    daysObserved: 0,
    avgRating: 0,
    scoutUnlocked: Math.max(30, next.scoutingKnowledge?.[p.id] ?? 30),
  };
  nextPs.trialists = [...(nextPs.trialists ?? []), trialEntry];
  next.scoutingKnowledge = { ...(next.scoutingKnowledge ?? {}), [p.id]: trialEntry.scoutUnlocked };

  next.inbox.unshift({
    id: `msg_trial_in_${p.id}_s${next.season}`,
    date: next.currentDate,
    read: false,
    category: 'Transfer',
    titleId: `Trialist Bergabung: ${p.name} (Seleksi 14 Hari)`,
    titleEn: `Trialist Arrives: ${p.name} (14-Day Trial)`,
    bodyId: `${p.name} (${p.position}, ${p.age} thn) mulai berlatih bersama tim utama tanpa beban gaji hingga ${endDate}. Mainkan di laga uji coba untuk membuka 100% laporan scout sebelum menawarkan kontrak permanen.`,
    bodyEn: `${p.name} (${p.position}, ${p.age}yo) has joined training on a zero-wage trial until ${endDate}. Feature them in friendlies to unlock 100% scout knowledge before offering a permanent deal.`,
  });

  return { career: next };
}

export function releasePreSeasonTrialist(career: CareerState, playerId: string): CareerState {
  const next = fastCloneCareer(career);
  releaseTrialistInPlace(next, playerId);
  return next;
}

function releaseTrialistInPlace(career: CareerState, playerId: string): void {
  const p = career.players[playerId];
  if (p && p.isTrialist) {
    p.clubId = null;
    p.isTrialist = false;
    p.trialExpiresDate = undefined;
  }
  const userClub = career.clubs[career.userClubId];
  if (userClub) {
    userClub.tactics.slots = userClub.tactics.slots.map((s) =>
      s.playerId === playerId ? { ...s, playerId: null } : s,
    );
    userClub.tactics.benchIds = userClub.tactics.benchIds.filter((id) => id !== playerId);
  }
  if (career.preSeason?.trialists) {
    career.preSeason.trialists = career.preSeason.trialists.filter((t) => t.playerId !== playerId);
  }
}

/**
 * Temporarily brings a U-19/U-21 Academy player into the pre-season first-team squad (or returns them).
 */
export function toggleAcademyPreSeasonCallUp(career: CareerState, playerId: string): CareerState {
  const ps = career.preSeason;
  if (!ps || career.currentDate >= ps.leagueKickoffDate) return career;
  const target = career.players[playerId];
  if (!target || target.clubId !== career.userClubId) return career;

  const next = fastCloneCareer(career);
  const nextPs = next.preSeason!;
  const p = next.players[playerId];
  const currentIds = new Set(nextPs.academyCallUpIds ?? []);

  if (currentIds.has(playerId)) {
    currentIds.delete(playerId);
    p.isAcademy = true;
    const club = next.clubs[next.userClubId];
    if (club) {
      club.tactics.slots = club.tactics.slots.map((s) =>
        s.playerId === playerId ? { ...s, playerId: null } : s,
      );
      club.tactics.benchIds = club.tactics.benchIds.filter((id) => id !== playerId);
    }
  } else {
    if (!p.isAcademy) return career;
    currentIds.add(playerId);
    p.isAcademy = false;
    p.sharpness = clamp(p.sharpness, 50, 68);
  }

  nextPs.academyCallUpIds = Array.from(currentIds);
  return next;
}

export function pialaPresidenMatchToFixture(match: PialaPresidenMatch, clubs: Record<string, Club>): Fixture {
  const home = clubs[match.homeClubId];
  return {
    id: match.id,
    season: match.season,
    week: 0,
    date: match.date,
    tier: home?.tier ?? 'LIGA_1',
    group: 'NATIONAL',
    homeClubId: match.homeClubId,
    awayClubId: match.awayClubId,
    played: match.played,
    homeGoals: match.homeGoals,
    awayGoals: match.awayGoals,
    penHome: match.penHome,
    penAway: match.penAway,
    matchRecordId: match.matchRecordId,
    isPreSeason: true,
    preSeasonKind: 'PIALA_PRESIDEN',
    preSeasonStage: match.stage,
    preSeasonMatchId: match.id,
  };
}

export function friendlyMatchToFixture(match: FriendlyMatch, clubs: Record<string, Club>): Fixture {
  const home = clubs[match.homeClubId];
  return {
    id: match.id,
    season: match.season,
    week: 0,
    date: match.date,
    tier: home?.tier ?? 'LIGA_1',
    group: 'NATIONAL',
    homeClubId: match.homeClubId,
    awayClubId: match.awayClubId,
    played: match.played,
    homeGoals: match.homeGoals,
    awayGoals: match.awayGoals,
    matchRecordId: match.matchRecordId,
    isPreSeason: true,
    preSeasonKind: 'FRIENDLY',
    preSeasonMatchId: match.id,
  };
}

export function getUserNextPreSeasonFixture(career: CareerState): Fixture | null {
  const ps = career.preSeason;
  if (!ps) return null;

  const candidates: Fixture[] = [];

  if (ps.invitationStatus !== 'DECLINED' && ps.pialaPresiden.userParticipating) {
    for (const m of ps.pialaPresiden.matches) {
      if (!m.played && (m.homeClubId === career.userClubId || m.awayClubId === career.userClubId)) {
        candidates.push(pialaPresidenMatchToFixture(m, career.clubs));
      }
    }
  }
  for (const f of ps.friendlies) {
    if (!f.played && (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId)) {
      candidates.push(friendlyMatchToFixture(f, career.clubs));
    }
  }

  candidates.sort((a, b) => a.date.localeCompare(b.date));
  return candidates[0] ?? null;
}

export function bookTrainingCamp(
  career: CareerState,
  packageId: TrainingCampTier,
): { career: CareerState; errorId?: string; errorEn?: string } {
  const userClub = career.clubs[career.userClubId];
  const clubCatalog = getTrainingCampPackagesForClub(userClub);
  const pkg = clubCatalog.find((p) => p.id === packageId);
  if (!pkg || !career.preSeason || !userClub) {
    return { career, errorId: 'Paket TC tidak ditemukan.', errorEn: 'Training camp package not found.' };
  }
  if (career.preSeason.trainingCamp) {
    return {
      career,
      errorId: 'Klub sudah menjadwalkan pemusatan latihan pramusim musim ini.',
      errorEn: 'Your club has already booked a pre-season training camp this season.',
    };
  }
  if (career.currentDate >= career.preSeason.leagueKickoffDate) {
    return {
      career,
      errorId: 'Periode pramusim telah berakhir karena liga sudah dimulai.',
      errorEn: 'Pre-season window has ended because the league has kicked off.',
    };
  }
  if (userClub.reputation < pkg.minReputation) {
    return {
      career,
      errorId: `Reputasi klub minimal ${pkg.minReputation} diperlukan untuk ${pkg.nameId}.`,
      errorEn: `Minimum club reputation ${pkg.minReputation} required for ${pkg.nameEn}.`,
    };
  }
  if (userClub.finances.balance < pkg.cost) {
    return {
      career,
      errorId: 'Saldo kas klub tidak cukup untuk membiayai paket TC ini.',
      errorEn: 'Insufficient club balance to book this training camp.',
    };
  }

  const next: CareerState = fastCloneCareer(career);
  const club = next.clubs[next.userClubId];
  const ps = next.preSeason!;

  club.finances.balance -= pkg.cost;
  club.finances.ledger.unshift({
    id: `led_tc_${pkg.id}_s${next.season}`,
    date: next.currentDate,
    category: 'Facility',
    descriptionId: `Biaya ${pkg.nameId} (${pkg.durationDays} hari)`,
    descriptionEn: `${pkg.nameEn} fee (${pkg.durationDays} days)`,
    amount: -pkg.cost,
  });

  const startDate = addDaysISO(next.currentDate, 1);
  const endDate = addDaysISO(startDate, pkg.durationDays - 1);

  ps.trainingCamp = {
    packageId: pkg.id,
    nameId: pkg.nameId,
    nameEn: pkg.nameEn,
    locationId: pkg.locationId,
    locationEn: pkg.locationEn,
    startDate,
    endDate,
    daysCompleted: 0,
    totalDays: pkg.durationDays,
    commercialBoostPct: pkg.commercialBoostPct,
    completed: false,
  };
  ps.commercialBoostPct = Math.min(50, Math.max(ps.commercialBoostPct, pkg.commercialBoostPct));

  next.sponsorOffers = generateSponsorOffers(club, next.season, next.currentDate, ps.commercialBoostPct);

  const newsItem: NewsArticle = {
    id: `news_tc_${pkg.id}_s${next.season}`,
    date: next.currentDate,
    category: 'LEAGUE_HEADLINE',
    importance: pkg.commercialBoostPct >= 16 ? 'major' : 'standard',
    titleId: `${club.name} Resmi Gelar ${pkg.nameId}!`,
    titleEn: `${club.name} Confirm ${pkg.nameEn}!`,
    summaryId: `Skuad berangkat menuju ${pkg.locationId} selama ${pkg.durationDays} hari. Eksposur media tur ini langsung menaikkan nilai tawaran sponsor klub +${pkg.commercialBoostPct}%.`,
    summaryEn: `The squad heads to ${pkg.locationEn} for ${pkg.durationDays} days. Media exposure immediately boosts seasonal sponsor offer values by +${pkg.commercialBoostPct}%.`,
    relatedClubIds: [club.id],
    relatedPlayerIds: [],
    source: 'Global Football Daily',
    readMinutes: 2,
    tagLabelId: 'TC & Tur Pramusim',
    tagLabelEn: 'Pre-Season Tour',
  };
  next.newsFeed = [newsItem, ...(next.newsFeed ?? [])].slice(0, 56);

  next.inbox.unshift({
    id: `msg_tc_booked_${pkg.id}_s${next.season}`,
    date: next.currentDate,
    read: false,
    category: 'Training',
    titleId: `Jadwal Pramusim Dikonfirmasi: ${pkg.nameId}`,
    titleEn: `Pre-Season Confirmed: ${pkg.nameEn}`,
    bodyId: `Tim akan berlatih di ${pkg.locationId} (${startDate} s/d ${endDate}). Nilai penawaran sponsor baru di menu Keuangan telah diperbarui dengan bonus komersial +${pkg.commercialBoostPct}%.`,
    bodyEn: `Your squad will train in ${pkg.locationEn} (${startDate} to ${endDate}). Fresh sponsor offers in Finances have been upgraded with a +${pkg.commercialBoostPct}% commercial boost.`,
  });

  return { career: next };
}

export function estimateFriendlyRevenue(userClub: Club, opponent: Club, isUserHome: boolean): number {
  const repFactor = (userClub.reputation + opponent.reputation) / 140;
  const isInternationalOpp = userClub.nationId
    ? opponent.nationId !== userClub.nationId
    : opponent.region === 'ASIA';
  const foreignBonus = isInternationalOpp ? 1.38 : 1.0;
  const econScale = getClubEconomicScale(userClub);
  if (isUserHome) {
    const estAttendance = Math.round(userClub.finances.stadiumCapacity * clamp(0.32 * repFactor, 0.2, 0.72));
    return Math.round((estAttendance * userClub.finances.ticketPrice * 0.72 * foreignBonus) / 10_000_000) * 10_000_000;
  }
  return Math.round((220_000_000 * econScale * repFactor * foreignBonus) / 10_000_000) * 10_000_000;
}

export function scheduleFriendlyMatch(
  career: CareerState,
  opponentClubId: string,
  date: string,
  isUserHome: boolean,
): { career: CareerState; errorId?: string; errorEn?: string } {
  const ps = career.preSeason;
  if (!ps) return { career };

  const userClub = career.clubs[career.userClubId];
  const opp = career.clubs[opponentClubId];
  if (!userClub || !opp || opp.id === userClub.id) {
    return { career, errorId: 'Lawan uji coba tidak valid.', errorEn: 'Invalid friendly opponent.' };
  }
  if (date <= career.currentDate || date >= ps.leagueKickoffDate) {
    return {
      career,
      errorId: `Tanggal uji coba harus di antara ${addDaysISO(career.currentDate, 1)} dan sebelum kick-off liga (${ps.leagueKickoffDate}).`,
      errorEn: `Friendly date must be between ${addDaysISO(career.currentDate, 1)} and before league kick-off (${ps.leagueKickoffDate}).`,
    };
  }

  const hasConflict =
    ps.friendlies.some((f) => f.date === date) ||
    ps.pialaPresiden.matches.some(
      (m) => m.date === date && (m.homeClubId === userClub.id || m.awayClubId === userClub.id),
    );
  if (hasConflict) {
    return {
      career,
      errorId: 'Tanggal tersebut sudah terisi jadwal laga pramusim lain.',
      errorEn: 'You already have a pre-season match scheduled on that date.',
    };
  }

  const next: CareerState = fastCloneCareer(career);
  const estRev = estimateFriendlyRevenue(userClub, opp, isUserHome);

  const friendly: FriendlyMatch = {
    id: `fr_s${next.season}_${date}_${opp.id}`,
    season: next.season,
    date,
    homeClubId: isUserHome ? userClub.id : opp.id,
    awayClubId: isUserHome ? opp.id : userClub.id,
    isUserHome,
    estimatedRevenue: estRev,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
  };

  next.preSeason!.friendlies = [...next.preSeason!.friendlies, friendly].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  next.inbox.unshift({
    id: `msg_fr_sched_${friendly.id}`,
    date: next.currentDate,
    read: false,
    category: 'Match',
    titleId: `Uji Coba Dijadwalkan: vs ${opp.name} (${date})`,
    titleEn: `Friendly Scheduled: vs ${opp.name} (${date})`,
    bodyId: `Laga uji coba ${isUserHome ? 'kandang' : 'tandang'} melawan ${opp.name} resmi masuk kalender pramusim. Kuota 7 pergantian pemain aktif & tanpa akumulasi kartu liga.`,
    bodyEn: `${isUserHome ? 'Home' : 'Away'} pre-season friendly against ${opp.name} added to your calendar. 7 substitutions allowed with zero league card accumulation.`,
  });

  return { career: next };
}

export function cancelFriendlyMatch(career: CareerState, friendlyId: string): CareerState {
  if (!career.preSeason) return career;
  const next: CareerState = fastCloneCareer(career);
  next.preSeason!.friendlies = next.preSeason!.friendlies.filter(
    (f) => !(f.id === friendlyId && !f.played),
  );
  return next;
}

function recordPialaGroupResult(
  tournament: PialaPresidenTournament,
  match: PialaPresidenMatch,
  hg: number,
  ag: number,
): void {
  if (match.stage !== 'GROUP_A' && match.stage !== 'GROUP_B') return;
  const hRow = tournament.standings.find((r) => r.clubId === match.homeClubId);
  const aRow = tournament.standings.find((r) => r.clubId === match.awayClubId);
  if (!hRow || !aRow) return;

  hRow.played += 1;
  aRow.played += 1;
  hRow.gf += hg;
  hRow.ga += ag;
  aRow.gf += ag;
  aRow.ga += hg;
  if (hg > ag) {
    hRow.won += 1;
    hRow.points += 3;
    aRow.lost += 1;
  } else if (hg < ag) {
    aRow.won += 1;
    aRow.points += 3;
    hRow.lost += 1;
  } else {
    hRow.drawn += 1;
    aRow.drawn += 1;
    hRow.points += 1;
    aRow.points += 1;
  }
}

function checkAndAdvancePialaPresidenBracket(career: CareerState): void {
  const ps = career.preSeason;
  if (!ps) return;
  const pp = ps.pialaPresiden;
  if (!pp.userParticipating || pp.matches.length === 0) return;

  const groupMatches = pp.matches.filter((m) => m.stage === 'GROUP_A' || m.stage === 'GROUP_B');
  if (!pp.knockoutGenerated && groupMatches.length === 12 && groupMatches.every((m) => m.played)) {
    const tableA = sortPialaPresidenGroup(pp.standings, 'A');
    const tableB = sortPialaPresidenGroup(pp.standings, 'B');
    const lastGroupDate = groupMatches.reduce((max, m) => (m.date > max ? m.date : max), ps.startDate);
    const sfDate = addDaysISO(lastGroupDate, 3);
    if (tableA.length >= 2 && tableB.length >= 2) {
      pp.matches.push(
        {
          id: `pp_s${pp.season}_sf1`,
          season: pp.season,
          stage: 'SF',
          matchDayLabel: 'Semifinal 1',
          date: sfDate,
          homeClubId: tableA[0].clubId,
          awayClubId: tableB[1].clubId,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
        },
        {
          id: `pp_s${pp.season}_sf2`,
          season: pp.season,
          stage: 'SF',
          matchDayLabel: 'Semifinal 2',
          date: sfDate,
          homeClubId: tableB[0].clubId,
          awayClubId: tableA[1].clubId,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
        },
      );
      pp.knockoutGenerated = true;
    }
  }

  const sfMatches = pp.matches.filter((m) => m.stage === 'SF');
  if (pp.knockoutGenerated && !pp.finalGenerated && sfMatches.length === 2 && sfMatches.every((m) => m.played)) {
    const sf1 = sfMatches[0];
    const sf2 = sfMatches[1];
    const w1 = sf1.winnerClubId ?? sf1.homeClubId;
    const l1 = w1 === sf1.homeClubId ? sf1.awayClubId : sf1.homeClubId;
    const w2 = sf2.winnerClubId ?? sf2.homeClubId;
    const l2 = w2 === sf2.homeClubId ? sf2.awayClubId : sf2.homeClubId;
    const finalDate = addDaysISO(sf1.date, 3);

    pp.matches.push(
      {
        id: `pp_s${pp.season}_3rd`,
        season: pp.season,
        stage: 'THIRD_PLACE',
        matchDayLabel: 'Perebutan Juara 3',
        date: finalDate,
        homeClubId: l1,
        awayClubId: l2,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      },
      {
        id: `pp_s${pp.season}_final`,
        season: pp.season,
        stage: 'FINAL',
        matchDayLabel: 'Final',
        date: finalDate,
        homeClubId: w1,
        awayClubId: w2,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      },
    );
    pp.finalGenerated = true;
  }

  const finalMatch = pp.matches.find((m) => m.stage === 'FINAL');
  const thirdMatch = pp.matches.find((m) => m.stage === 'THIRD_PLACE');
  if (finalMatch?.played && thirdMatch?.played && !pp.prizesAwarded) {
    pp.championClubId = finalMatch.winnerClubId;
    pp.runnerUpClubId =
      finalMatch.winnerClubId === finalMatch.homeClubId ? finalMatch.awayClubId : finalMatch.homeClubId;
    pp.thirdPlaceClubId = thirdMatch.winnerClubId;
    pp.fourthPlaceClubId =
      thirdMatch.winnerClubId === thirdMatch.homeClubId ? thirdMatch.awayClubId : thirdMatch.homeClubId;
    pp.prizesAwarded = true;

    const awards: Array<{ clubId?: string; amount: number; rankLabelId: string; rankLabelEn: string }> = [
      { clubId: pp.championClubId, amount: pp.prizes.champion, rankLabelId: 'Juara 1', rankLabelEn: 'Champion' },
      { clubId: pp.runnerUpClubId, amount: pp.prizes.runnerUp, rankLabelId: 'Runner-up', rankLabelEn: 'Runner-up' },
      { clubId: pp.thirdPlaceClubId, amount: pp.prizes.third, rankLabelId: 'Peringkat 3', rankLabelEn: '3rd Place' },
      { clubId: pp.fourthPlaceClubId, amount: pp.prizes.fourth, rankLabelId: 'Peringkat 4', rankLabelEn: '4th Place' },
    ];

    awards.forEach((aw) => {
      if (!aw.clubId) return;
      const club = career.clubs[aw.clubId];
      if (!club) return;
      club.finances.balance += aw.amount;
      if (aw.clubId === career.userClubId) {
        club.finances.transferBudget += Math.round(aw.amount * 0.35);
        club.finances.ledger.unshift({
          id: `led_pp_prize_s${pp.season}`,
          date: career.currentDate,
          category: 'Prize',
          descriptionId: `Hadiah ${pp.nameId} (${aw.rankLabelId})`,
          descriptionEn: `${pp.nameEn} prize money (${aw.rankLabelEn})`,
          amount: aw.amount,
        });
        career.inbox.unshift({
          id: `msg_pp_finish_s${pp.season}`,
          date: career.currentDate,
          read: false,
          category: 'Finance',
          titleId: `${pp.nameId}: ${club.name} Finis ${aw.rankLabelId}!`,
          titleEn: `${pp.nameEn}: ${club.name} Finished ${aw.rankLabelEn}!`,
          bodyId: `Hadiah turnamen sebesar ${formatMoney(aw.amount, 'id')} resmi masuk ke kas klub dan memperkuat anggaran transfer musim ini.`,
          bodyEn: `Tournament prize money of ${formatMoney(aw.amount, 'en')} has been credited to club balance and transfer budget.`,
        });
      }
    });

    const champClub = pp.championClubId ? career.clubs[pp.championClubId] : undefined;
    if (champClub) {
      const leagueLabel = champClub.worldLeagueId
        ? getLeagueMeta(champClub.worldLeagueId)?.shortName ?? 'Liga'
        : 'Liga';
      const champNews: NewsArticle = {
        id: `news_pp_champ_s${pp.season}`,
        date: career.currentDate,
        category: 'BIG_MATCH',
        importance: 'major',
        titleId: `${champClub.name} Angkat Trofi ${pp.nameId}!`,
        titleEn: `${champClub.name} Lift the ${pp.nameEn} Trophy!`,
        summaryId: `${champClub.name} menjuarai turnamen pramusim bergengsi ${pp.nameId} dan memboyong hadiah utama ${formatMoney(pp.prizes.champion, 'id')} menjelang kick-off ${leagueLabel}.`,
        summaryEn: `${champClub.name} captured the prestigious ${pp.nameEn} pre-season crown and its ${formatMoney(pp.prizes.champion, 'en')} top prize ahead of the ${leagueLabel} kick-off.`,
        relatedClubIds: [champClub.id],
        relatedPlayerIds: [],
        source: 'Global Football Daily',
        readMinutes: 2,
        tagLabelId: 'Juara Pramusim',
        tagLabelEn: 'Pre-Season Cup',
      };
      career.newsFeed = [champNews, ...(career.newsFeed ?? [])].slice(0, 56);
    }

    if (pp.championClubId === career.userClubId && career.managerCareer && champClub) {
      career.managerCareer.trophies.unshift({
        id: `trophy_piala_presiden_s${pp.season}`,
        season: pp.season,
        competitionId: 'PIALA_PRESIDEN',
        titleId: `Juara ${pp.nameId}`,
        titleEn: `${pp.nameEn} Winner`,
        clubId: champClub.id,
        clubName: champClub.name,
        date: career.currentDate,
      });
      career.managerCareer.reputation = Math.min(100, career.managerCareer.reputation + 2);
      const lastStint = career.managerCareer.stints[career.managerCareer.stints.length - 1];
      if (lastStint) lastStint.trophies += 1;
    }

    if (pp.championClubId) {
      const finalRec = finalMatch?.matchRecordId
        ? career.matchRecords.find((r) => r.id === finalMatch.matchRecordId)
        : undefined;
      finalizeCupTournamentAwards(
        career,
        'PIALA_PRESIDEN',
        career.currentDate,
        pp.championClubId,
        finalRec,
      );
    }
  }
}

export function processPreSeasonDay(career: CareerState): void {
  const ps = career.preSeason;
  if (!ps) return;

  const userClub = career.clubs[career.userClubId];
  const inPreSeasonWindow = career.currentDate < ps.leagueKickoffDate;

  // 0. Daily Conditioning Focus ticks during active pre-season
  if (inPreSeasonWindow && userClub) {
    const focus: PreSeasonFocus = ps.focus ?? 'BALANCED_PREP';
    const focusSharp = focus === 'MATCH_SHARPNESS' ? 1.2 : focus === 'BALANCED_PREP' ? 0.6 : 0.4;
    const focusFit = focus === 'PHYSICAL_ENDURANCE' ? 2 : focus === 'BALANCED_PREP' ? 1 : 0;
    const focusFam = focus === 'TACTICAL_COHESION' ? 2 : focus === 'BALANCED_PREP' ? 1 : 0;

    // Apply gently so training alone peaks around ~72% sharpness; friendlies are needed to reach 85-95%!
    Object.values(career.players ?? {}).forEach((p) => {
      if (p && p.clubId === career.userClubId && !p.isAcademy && (p.injuryDays ?? 0) === 0) {
        const curSharp = Number.isFinite(p.sharpness) ? p.sharpness : 60;
        const curFit = Number.isFinite(p.fitness) ? p.fitness : 80;
        if (curSharp < 72) {
          p.sharpness = clamp(Math.round(curSharp + focusSharp), 35, 72);
        }
        p.fitness = clamp(curFit + focusFit, 55, 99);
      }
    });
    if (focusFam > 0 && userClub.tactics) {
      userClub.tactics.familiarity = clamp((userClub.tactics.familiarity ?? 70) + focusFam, 40, 96);
    }
  }

  // 1. Daily Training Camp progression (club-aware package lookup)
  const camp = ps.trainingCamp;
  if (camp && !camp.completed && career.currentDate >= camp.startDate && userClub) {
    const clubCatalog = getTrainingCampPackagesForClub(userClub);
    const pkg = clubCatalog.find((p) => p.id === camp.packageId) ?? TRAINING_CAMP_PACKAGES.find((p) => p.id === camp.packageId);
    camp.daysCompleted += 1;

    const dailySharp = Math.max(1, Math.round((pkg?.sharpnessGain ?? 16) / camp.totalDays));
    const dailyMorale = Math.max(1, Math.round((pkg?.moraleGain ?? 8) / camp.totalDays));
    const dailyFam = Math.max(1, Math.round((pkg?.familiarityGain ?? 10) / camp.totalDays));

    Object.values(career.players).forEach((p) => {
      if (p.clubId === career.userClubId && !p.isAcademy && p.injuryDays === 0) {
        p.sharpness = clamp(p.sharpness + dailySharp, 40, 100);
        p.morale = clamp(p.morale + dailyMorale, 35, 100);
        p.chemistryMatches = (p.chemistryMatches ?? 0) + 1;
      }
    });
    userClub.tactics.familiarity = clamp(userClub.tactics.familiarity + dailyFam, 45, 100);

    if (camp.daysCompleted >= camp.totalDays || career.currentDate >= camp.endDate) {
      camp.completed = true;
      career.inbox.unshift({
        id: `msg_tc_done_${camp.packageId}_s${ps.season}`,
        date: career.currentDate,
        read: false,
        category: 'Training',
        titleId: `${camp.nameId} Rampung dengan Sukses!`,
        titleEn: `${camp.nameEn} Successfully Completed!`,
        bodyId: `Skuad kembali dari ${camp.locationId} dengan ketajaman laga, kekompakan taktik (${userClub.tactics.familiarity}%), dan moral yang jauh lebih siap menyongsong liga.`,
        bodyEn: `Your squad returned from ${camp.locationEn} with sharper match fitness, improved tactical familiarity (${userClub.tactics.familiarity}%), and boosted dressing-room morale.`,
      });
    }
  }

  // 2. Trialists daily scout reveal + auto-expiry on endDate or leagueKickoffDate
  if (ps.trialists && ps.trialists.length > 0) {
    const toRelease: string[] = [];
    for (const tr of ps.trialists) {
      const p = career.players[tr.playerId];
      if (!p || !p.isTrialist || p.clubId !== career.userClubId) {
        toRelease.push(tr.playerId);
        continue;
      }
      tr.daysObserved += 1;
      tr.scoutUnlocked = Math.min(100, tr.scoutUnlocked + 18);
      career.scoutingKnowledge = { ...(career.scoutingKnowledge ?? {}), [tr.playerId]: tr.scoutUnlocked };

      if (career.currentDate >= tr.endDate || career.currentDate >= ps.leagueKickoffDate) {
        toRelease.push(tr.playerId);
        career.inbox.unshift({
          id: `msg_trial_end_${p.id}_s${ps.season}`,
          date: career.currentDate,
          read: false,
          category: 'Transfer',
          titleId: `Masa Seleksi Berakhir: ${p.name}`,
          titleEn: `Trial Period Concluded: ${p.name}`,
          bodyId: `Masa seleksi 14 hari ${p.name} telah usai dan ia kembali ke status Free Agent. Laporan scout 100% tetap tersimpan jika Anda ingin mengontraknya di Bursa Transfer.`,
          bodyEn: `${p.name}'s 14-day trial has concluded and they returned to Free Agency. Full scout data remains saved if you wish to sign them.`,
        });
      }
    }
    toRelease.forEach((id) => releaseTrialistInPlace(career, id));
  }

  // 3. Return temporary Academy Pre-Season Call-Ups cleanly when league starts
  if (!inPreSeasonWindow && ps.academyCallUpIds && ps.academyCallUpIds.length > 0) {
    ps.academyCallUpIds.forEach((pid) => {
      const p = career.players[pid];
      if (p && p.clubId === career.userClubId) {
        p.isAcademy = true;
      }
      if (userClub?.tactics) {
        userClub.tactics.slots = (userClub.tactics.slots ?? []).map((s) =>
          s.playerId === pid ? { ...s, playerId: null } : s,
        );
        userClub.tactics.benchIds = (userClub.tactics.benchIds ?? []).filter((id) => id !== pid);
      }
    });
    ps.academyCallUpIds = [];
  }

  // 4. Auto-simulate non-user tournament matches if user accepted an invitation
  const pp = ps.pialaPresiden;
  if (pp && pp.userParticipating && Array.isArray(pp.matches) && pp.matches.length > 0) {
    for (const m of pp.matches) {
      if (
        !m.played &&
        m.date <= career.currentDate &&
        m.homeClubId !== career.userClubId &&
        m.awayClubId !== career.userClubId
      ) {
        const hc = career.clubs[m.homeClubId];
        const ac = career.clubs[m.awayClubId];
        if (!hc || !ac) continue;
        const fix = pialaPresidenMatchToFixture(m, career.clubs);
        const ppPlayersByClub = indexPlayersByClub(career.players);
        const ppLastMatchMap = buildLastPlayedMatchDateByClubMap(career, m.date || career.currentDate);
        const res = simulateBackgroundMatch(fix, hc, ac, career.players, ppPlayersByClub, {
          homeRestDays: getRestDaysFromLastMatchMap(ppLastMatchMap, m.homeClubId, m.date || career.currentDate, 7),
          awayRestDays: getRestDaysFromLastMatchMap(ppLastMatchMap, m.awayClubId, m.date || career.currentDate, 7),
        });
        m.played = true;
        m.homeGoals = res.homeGoals;
        m.awayGoals = res.awayGoals;
        recordPlayedMatchDate(ppLastMatchMap, m.homeClubId, m.awayClubId, m.date || career.currentDate);
        applyQuickSimPhysicalEffects(career.players, res, m, {
          homeClubId: m.homeClubId,
          awayClubId: m.awayClubId,
          playersByClub: ppPlayersByClub,
        });
        applyQuickSimInjuryEffects(career.players, res, m, {
          date: m.date || career.currentDate,
          season: career.season,
          fixtureId: m.id,
          userClubId: career.userClubId,
          inbox: career.inbox,
        });

        if (m.stage === 'GROUP_A' || m.stage === 'GROUP_B') {
          recordPialaGroupResult(pp, m, res.homeGoals, res.awayGoals);
        } else {
          if (res.homeGoals > res.awayGoals) {
            m.winnerClubId = m.homeClubId;
          } else if (res.awayGoals > res.homeGoals) {
            m.winnerClubId = m.awayClubId;
          } else {
            const penSeed = pp.season * 1337 + hc.reputation * 19 + ac.reputation * 13 + m.id.length * 7;
            const pen = resolvePenaltyShootout(hc, ac, penSeed);
            m.penHome = pen.penHome;
            m.penAway = pen.penAway;
            m.winnerClubId = pen.winnerClubId;
          }
        }
      }
    }
    checkAndAdvancePialaPresidenBracket(career);
  }
}

export function applyUserPreSeasonMatchResult(
  career: CareerState,
  matchRecord: MatchRecord,
): CareerState | null {
  const ps = career.preSeason;
  if (!ps) return null;

  const isPiala = ps.pialaPresiden.matches.some((m) => !m.played && m.id === matchRecord.fixtureId);
  const isFriendly = ps.friendlies.some((f) => !f.played && f.id === matchRecord.fixtureId);
  if (!isPiala && !isFriendly) return null;

  const next: CareerState = fastCloneCareer(career);
  const nextPs = next.preSeason!;
  const userClub = next.clubs[next.userClubId];

  let matchDate = next.currentDate;
  if (isPiala) {
    const m = nextPs.pialaPresiden.matches.find((x) => x.id === matchRecord.fixtureId)!;
    matchDate = m.date;
    m.played = true;
    m.homeGoals = matchRecord.homeGoals;
    m.awayGoals = matchRecord.awayGoals;
    m.matchRecordId = matchRecord.id;

    if (m.stage === 'GROUP_A' || m.stage === 'GROUP_B') {
      recordPialaGroupResult(nextPs.pialaPresiden, m, m.homeGoals, m.awayGoals);
    } else {
      if (m.homeGoals > m.awayGoals) {
        m.winnerClubId = m.homeClubId;
      } else if (m.awayGoals > m.homeGoals) {
        m.winnerClubId = m.awayClubId;
      } else {
        const hc = next.clubs[m.homeClubId];
        const ac = next.clubs[m.awayClubId];
        const penSeed =
          nextPs.pialaPresiden.season * 2027 + hc.reputation * 23 + ac.reputation * 17 + m.id.length * 11;
        const pen = resolvePenaltyShootout(hc, ac, penSeed);
        m.penHome = pen.penHome;
        m.penAway = pen.penAway;
        m.winnerClubId = pen.winnerClubId;
      }
    }
    resolveAndApplyMatchMotm(next, matchRecord, 'PIALA_PRESIDEN');
    checkAndAdvancePialaPresidenBracket(next);
  } else if (isFriendly) {
    const f = nextPs.friendlies.find((x) => x.id === matchRecord.fixtureId)!;
    matchDate = f.date;
    f.played = true;
    f.homeGoals = matchRecord.homeGoals;
    f.awayGoals = matchRecord.awayGoals;
    f.matchRecordId = matchRecord.id;

    if (userClub && f.estimatedRevenue > 0) {
      const oppName =
        next.clubs[f.homeClubId === userClub.id ? f.awayClubId : f.homeClubId]?.name ?? 'Lawan';
      userClub.finances.balance += f.estimatedRevenue;
      userClub.finances.ledger.unshift({
        id: `led_fr_${f.id}`,
        date: f.date,
        category: 'Ticket',
        descriptionId: `Pendapatan laga uji coba vs ${oppName}`,
        descriptionEn: `Pre-season friendly match revenue vs ${oppName}`,
        amount: f.estimatedRevenue,
      });
    }
  }

  if (next.currentDate < matchDate) {
    next.currentDate = matchDate;
  }

  nextPs.playerMinutes = nextPs.playerMinutes ?? {};
  const starterIdSet = new Set(
    (userClub?.tactics.slots ?? []).map((s) => s.playerId).filter((id): id is string => Boolean(id)),
  );

  // Strict pre-season conditioning: actual match minutes drive Match Sharpness (+10 to +14) & trialist scouting!
  matchRecord.playerRatings.forEach((pr) => {
    const p = next.players[pr.playerId];
    if (!p) return;
    const estMins = starterIdSet.has(p.id) ? 72 : 38;
    const sharpGain = estMins >= 60 ? 13 : 9;
    p.sharpness = clamp(p.sharpness + sharpGain, 35, 100);
    p.fitness = clamp(p.fitness - (estMins >= 60 ? 9 : 5) + Math.round(p.attributes.stamina * 0.28), 58, 99);
    p.chemistryMatches = (p.chemistryMatches ?? 0) + 1;
    const isHome = pr.clubId === matchRecord.homeClubId;
    const won = isHome
      ? matchRecord.homeGoals > matchRecord.awayGoals
      : matchRecord.awayGoals > matchRecord.homeGoals;
    p.morale = clamp(p.morale + (won ? 4 : 1) + (pr.rating >= 7.5 ? 2 : 0), 35, 100);

    if (pr.clubId === next.userClubId) {
      nextPs.playerMinutes![p.id] = (nextPs.playerMinutes![p.id] ?? 0) + estMins;

      // Update trialist match evaluation & boost scout reveal to 100% quickly
      const tr = nextPs.trialists?.find((t) => t.playerId === p.id);
      if (tr) {
        const prevTotal = tr.avgRating * tr.matchesPlayed;
        tr.matchesPlayed += 1;
        tr.avgRating = Number(((prevTotal + pr.rating) / tr.matchesPlayed).toFixed(1));
        tr.scoutUnlocked = Math.min(100, tr.scoutUnlocked + 35);
        next.scoutingKnowledge = { ...(next.scoutingKnowledge ?? {}), [p.id]: tr.scoutUnlocked };
      }
    }
  });

  if (userClub) {
    userClub.tactics.familiarity = clamp(userClub.tactics.familiarity + 4, 45, 100);
    // Also advance familiarity on the currently active tactic slot
    if (userClub.tacticSlots && userClub.activeTacticSlot !== undefined) {
      const slot = userClub.tacticSlots[userClub.activeTacticSlot];
      if (slot) slot.familiarity = userClub.tactics.familiarity;
    }
  }

  next.matchRecords.unshift(matchRecord);
  processPreSeasonDay(next);

  return next;
}
