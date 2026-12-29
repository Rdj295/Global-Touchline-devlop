import { getLeagueMeta } from '../data/globalLeagues';
import { eurToBase } from '../i18n/translations';
import type { Club, Player, WorldLeagueId } from '../types/game';

/**
 * Horizon for initial built-in 2026/27 contracts:
 * Season 1 ends in summer 2027 (contractYears === 1 -> expires 2027, Bosman-eligible!).
 * 2027 -> 1, 2028 -> 2, 2029 -> 3, 2030 -> 4, 2031 -> 5, 2032+ -> 6 (game cap).
 */
export const STAR_CONTRACT_YEARS_2026: Record<string, number> = {
  // Premier League
  'erling haaland': 6, // 2034 (Man City)
  'cole palmer': 6, // 2034 (Chelsea)
  'bukayo saka': 5, // 2031 (Arsenal)
  'declan rice': 5, // 2031 (Arsenal)
  'william saliba': 4, // 2030 (Arsenal)
  'gabriel magalhaes': 3, // 2029 (Arsenal)
  'martin odegaard': 2, // 2028 (Arsenal)
  'alexander isak': 5, // 2031 (Liverpool)
  'florian wirtz': 4, // 2030 (Liverpool)
  'mohamed salah': 1, // 2027
  'virgil van dijk': 1, // 2027
  'bruno fernandes': 2, // 2028 (Man Utd)
  'phil foden': 1, // 2027 (Man City)
  'rodri': 1, // 2027 (Man City)
  'josko gvardiol': 2, // 2028
  'enzo fernandez': 6, // 2032 (Chelsea)
  'moises caicedo': 5, // 2031 (Chelsea)
  'bruno guimaraes': 2, // 2028
  'alexis mac allister': 2, // 2028
  'dominik szoboszlai': 2, // 2028
  'ryan gravenberch': 2, // 2028
  'ibrahima konate': 1, // 2027
  'alisson': 1, // 2027
  'ederson': 1, // 2027
  'bernardo silva': 1, // 2027
  'john stones': 1, // 2027
  'ollie watkins': 2, // 2028
  'morgan rogers': 4, // 2030
  'kobbie mainoo': 2, // 2028
  'amad diallo': 4, // 2030
  'james maddison': 2, // 2028
  'dejan kulusevski': 2, // 2028
  'matheus cunha': 3, // 2029
  'micky van de ven': 3, // 2029

  // LaLiga
  'kylian mbappe': 3, // 2029 (Real Madrid)
  'vinicius jr': 6, // 2032 (Real Madrid)
  'jude bellingham': 5, // 2031 (Real Madrid)
  'trent alexander-arnold': 5, // 2031 (Real Madrid)
  'federico valverde': 5, // 2031 (Real Madrid)
  'aurelien tchouameni': 6, // 2032 (Real Madrid)
  'rodrygo': 2, // 2028 (Real Madrid)
  'eduardo camavinga': 3, // 2029
  'arda guler': 3, // 2029
  'eder militao': 2, // 2028
  'antonio rudiger': 1, // 2027
  'dani carvajal': 1, // 2027
  'thibaut courtois': 1, // 2027
  'lamine yamal': 5, // 2031 (Barcelona)
  'pedri': 4, // 2030 (Barcelona)
  'gavi': 4, // 2030 (Barcelona)
  'raphinha': 4, // 2030 (Barcelona)
  'frenkie de jong': 3, // 2029 (Barcelona)
  'pau cubarsi': 3, // 2029
  'dani olmo': 4, // 2030
  'jules kounde': 1, // 2027
  'ronald araujo': 5, // 2031
  'alejandro balde': 2, // 2028
  'fermin lopez': 3, // 2029
  'julian alvarez': 4, // 2030
  'antoine griezmann': 1, // 2027
  'jan oblak': 2, // 2028
  'pablo barrios': 4, // 2030
  'nico williams': 1, // 2027

  // Serie A
  'lautaro martinez': 3, // 2029 (Inter)
  'nicolo barella': 3, // 2029 (Inter)
  'alessandro bastoni': 2, // 2028 (Inter)
  'marcus thuram': 2, // 2028
  'hakan calhanoglu': 1, // 2027
  'federico dimarco': 1, // 2027
  'rafael leao': 2, // 2028
  'christian pulisic': 1, // 2027
  'theo hernandez': 1, // 2027
  'mike maignan': 1, // 2027
  'tijjani reijnders': 4, // 2030
  'kenan yildiz': 3, // 2029
  'gleison bremer': 3, // 2029
  'teun koopmeiners': 3, // 2029
  'kevin de bruyne': 1, // 2027
  'scott mctominay': 3, // 2029
  'romelu lukaku': 1, // 2027
  'paulo dybala': 1, // 2027
  'ademola lookman': 1, // 2027
  'jay idzes': 3, // 2029

  // Bundesliga
  'jamal musiala': 4, // 2030 (Bayern)
  'harry kane': 3, // 2029 (Bayern)
  'joshua kimmich': 3, // 2029 (Bayern)
  'alphonso davies': 4, // 2030 (Bayern)
  'michael olise': 3, // 2029
  'dayot upamecano': 1, // 2027
  'manuel neuer': 1, // 2027
  'luis diaz': 2, // 2028
  'aleksandar pavlovic': 3, // 2029
  'gregor kobel': 2, // 2028
  'nico schlotterbeck': 1, // 2027
  'serhou guirassy': 2, // 2028
  'karim adeyemi': 1, // 2027
  'jamie gittens': 2, // 2028
  'julian brandt': 1, // 2027
  'xavi simons': 1, // 2027
  'benjamin sesko': 3, // 2029
  'granit xhaka': 2, // 2028
  'alejandro grimaldo': 1, // 2027
  'jeremie frimpong': 2, // 2028

  // Ligue 1 & Other Europe
  'ousmane dembele': 2, // 2028 (PSG)
  'khvicha kvaratskhelia': 3, // 2029 (PSG)
  'achraf hakimi': 3, // 2029 (PSG)
  'vitinha': 3, // 2029 (PSG)
  'bradley barcola': 2, // 2028
  'desire doue': 3, // 2029
  'joao neves': 3, // 2029
  'warren zaire-emery': 3, // 2029
  'marquinhos': 2, // 2028
  'nuno mendes': 3, // 2029
  'gianluigi donnarumma': 1, // 2027
  'victor osimhen': 3, // 2029 (Galatasaray)
  'viktor gyokeres': 2, // 2028

  // Saudi Pro League, MLS, Brazil, Qatar, Asia & ASEAN
  'cristiano ronaldo': 1, // 2027 (Al-Nassr)
  'sadio mane': 1, // 2027 (Al-Nassr)
  'karim benzema': 1, // 2027 (Al-Hilal)
  'ruben neves': 1, // 2027
  'sergej milinkovic-savic': 1, // 2027
  'ivan toney': 2, // 2028
  'moussa diaby': 3, // 2029
  'lionel messi': 2, // 2028 (Inter Miami)
  'heung-min son': 2, // 2028 (LAFC)
  'son heung-min': 2,
  'robert lewandowski': 2, // 2028 (Chicago Fire)
  'neymar': 1, // 2027 (Santos)
  'akram afif': 2, // 2028
  'marco verratti': 1, // 2027
  'julian draxler': 1, // 2027
  'luis alberto': 2, // 2028
  'claudinho': 3, // 2029
  'michael olunga': 1, // 2027
  'jo hyeon-woo': 2, // 2028
  'jesse lingard': 1, // 2027
  'yang min-hyeok': 4, // 2030
  'wu lei': 1, // 2027
  'juan mata': 1, // 2027
  'douglas costa': 1, // 2027
  'jordi amat': 1, // 2027
  'arif aiman': 3, // 2029
  'nguyen quang hai': 2, // 2028
  'theerathon bunmathan': 1, // 2027
  'suphanat mueanta': 3, // 2029
  'maxime lestienne': 2, // 2028
};

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normKey(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\./g, '')
    .trim()
    .replace(/\s+/g, ' ');
}

function stableHash(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Resolves a realistic initial contract duration (1..6 years; 0 for free agents).
 * Uses verified real-world expiries for marquee stars and deterministic age + CA
 * weighted distribution for all other players so clubs naturally feature expiring
 * Bosman candidates alongside locked-in prospects.
 */
export function resolveInitialContractYears(params: {
  name: string;
  clubId: string | null | undefined;
  position?: string;
  age: number;
  ca?: number;
  clubReputation?: number;
}): number {
  const { name, clubId, position = 'CM', age, ca = 65, clubReputation = 65 } = params;
  if (!clubId || clubId === 'FREE_AGENT') return 0;

  const cleanName = normKey(name);
  const starMatch =
    STAR_CONTRACT_YEARS_2026[`${clubId}:${cleanName}`] ?? STAR_CONTRACT_YEARS_2026[cleanName];
  if (typeof starMatch === 'number') {
    return clampNum(Math.round(starMatch), 1, 6);
  }

  const safeAge = clampNum(Math.round(age || 24), 15, 45);
  const roll = (stableHash(`${clubId}|${cleanName}|${position}|${safeAge}`) % 1000) / 1000;

  let yrs: number;
  if (safeAge <= 21) {
    // Youth & rising prospects are generally tied down longer
    yrs = roll < 0.12 ? 2 : roll < 0.36 ? 3 : roll < 0.72 ? 4 : 5;
  } else if (safeAge <= 28) {
    // Prime age balanced spread (includes healthy Bosman pool!)
    yrs = roll < 0.18 ? 1 : roll < 0.40 ? 2 : roll < 0.64 ? 3 : roll < 0.86 ? 4 : 5;
  } else if (safeAge <= 32) {
    // Experienced seniors skew toward shorter renewals
    yrs = roll < 0.30 ? 1 : roll < 0.68 ? 2 : roll < 0.92 ? 3 : 4;
  } else {
    // Veterans overwhelmingly on 1-2 year deals
    yrs = roll < 0.56 ? 1 : roll < 0.90 ? 2 : 3;
  }

  // Clubs lock down young cornerstone talents slightly longer
  if (ca >= clubReputation + 4 && safeAge <= 26 && yrs < 5) {
    const bumpRoll = (stableHash(`bump|${clubId}|${cleanName}`) % 100) / 100;
    if (bumpRoll < 0.45) yrs += 1;
  }

  return clampNum(yrs, 1, 6);
}

/**
 * Calibrated economic wage multiplier by WorldLeagueId covering ALL 28 active
 * leagues + remaining global Tier 2 definitions (fixes missing USA_1 & BRA_1).
 */
export function getLeagueWageMultiplier(leagueId: WorldLeagueId | undefined): number {
  if (!leagueId) return 0.78;
  switch (leagueId) {
    case 'ENG_1':
      return 1.35;
    case 'KSA_1':
      return 1.25;
    case 'ESP_1':
    case 'ITA_1':
    case 'GER_1':
    case 'FRA_1':
      return 1.15;
    case 'NED_1':
    case 'POR_1':
    case 'ENG_2':
    case 'JPN_1':
    case 'KOR_1':
    case 'CHN_1':
    case 'QAT_1':
      return 0.98;
    case 'BRA_1':
      return 0.92;
    case 'USA_1':
      return 0.90;
    case 'ESP_2':
    case 'ITA_2':
    case 'GER_2':
    case 'FRA_2':
    case 'AUS_1':
      return 0.84;
    case 'THA_1':
    case 'MAS_1':
      return 0.78;
    case 'NED_2':
    case 'POR_2':
    case 'IDN_1':
    case 'VIE_1':
    case 'SGP_1':
    case 'JPN_2':
    case 'KOR_2':
    case 'KSA_2':
    case 'CHN_2':
    case 'QAT_2':
      return 0.68;
    default:
      // Remaining Tier 2 leagues (IDN_2, THA_2, MAS_2, VIE_2, AUS_2, SGP_2)
      return 0.50;
  }
}

/**
 * Smooth CA-based weekly wage (in active base currency) scaled by league economy,
 * club reputation inside its league, and subtle age curve.
 */
export function calculateCalibratedWeeklyWage(
  ca: number,
  club: Club | null,
  age = 25,
): number {
  const safeCa = clampNum(Number.isFinite(ca) ? ca : 60, 35, 99);
  let eurWeekly = 500;
  if (safeCa >= 85) {
    eurWeekly = 100_000 + Math.pow(safeCa - 84, 1.48) * 16_500;
  } else if (safeCa >= 75) {
    eurWeekly = 24_000 + Math.pow(safeCa - 74, 1.56) * 2_400;
  } else if (safeCa >= 65) {
    eurWeekly = 3_800 + Math.pow(safeCa - 64, 1.58) * 520;
  } else {
    eurWeekly = 480 + Math.max(0, safeCa - 45) * 170;
  }

  let leagueMult = 0.85;
  let repWithinLeagueMult = 1.0;

  if (club) {
    if (club.worldLeagueId) {
      leagueMult = getLeagueWageMultiplier(club.worldLeagueId);
      const meta = getLeagueMeta(club.worldLeagueId);
      const span = Math.max(1, meta.reputationCeiling - meta.reputationFloor);
      const repNorm = clampNum((club.reputation - meta.reputationFloor) / span, 0, 1);
      // Elite giants inside a league pay ~18% above mid-table; newly promoted pay ~16% below
      repWithinLeagueMult = 0.84 + repNorm * 0.34;
    } else if (club.tier === 'LIGA_1') {
      leagueMult = 0.68;
      repWithinLeagueMult = 0.88 + clampNum((club.reputation - 55) / 30, 0, 1) * 0.24;
    } else if (club.tier === 'LIGA_2') {
      leagueMult = 0.50;
    } else {
      leagueMult = 0.36;
    }
  }

  const safeAge = clampNum(age || 25, 15, 45);
  let ageMult = 1.0;
  if (safeAge <= 18) ageMult = 0.58;
  else if (safeAge <= 20) ageMult = 0.74;
  else if (safeAge === 21) ageMult = 0.86;
  else if (safeAge >= 35 && safeCa < 82) ageMult = 0.80;
  else if (safeAge >= 33 && safeCa < 80) ageMult = 0.88;

  const finalEur = clampNum(Math.round(eurWeekly * leagueMult * repWithinLeagueMult * ageMult), 350, 520_000);
  return Math.max(1, eurToBase(finalEur));
}

/**
 * Reconciles a club's senior payroll with its weekly wage budget so newly
 * calibrated wages stay fiscally sustainable and realistic on day 1.
 */
export function reconcileClubWageStructure(
  club: Club,
  clubPlayers: Player[],
  preserveNegotiatedWages = false,
): void {
  const senior = clubPlayers.filter((p) => !p.isAcademy && p.clubId === club.id);
  if (senior.length === 0) return;

  const totalPayroll = senior.reduce((sum, p) => sum + Math.max(0, p.wageWeekly || 0), 0);
  const leagueFloorWeekly = club.worldLeagueId
    ? eurToBase(
        Math.round(
          (getLeagueMeta(club.worldLeagueId).baseWageAnnualEur / 52) *
            clampNum(0.55 + ((club.reputation - 50) / 50) * 0.85, 0.5, 1.55),
        ),
      )
    : club.finances.wageBudgetWeekly;

  const targetBudget = Math.max(club.finances.wageBudgetWeekly, Math.round(leagueFloorWeekly * 0.75));
  const minWageFloor = eurToBase(club.division === 2 ? 280 : 350);

  // If squad payroll exceeds a realistic budget cap by >8%, gently compress non-negotiated wages
  if (!preserveNegotiatedWages && targetBudget > 0 && totalPayroll > targetBudget * 1.08) {
    const scale = Math.max(0.72, (targetBudget * 0.94) / totalPayroll);
    for (const p of senior) {
      p.wageWeekly = Math.max(minWageFloor, Math.round(p.wageWeekly * scale));
    }
  }

  const finalPayroll = senior.reduce((sum, p) => sum + Math.max(0, p.wageWeekly || 0), 0);
  // Guarantee modest positive wage headroom so clubs are never immediately insolvent
  if (club.finances.wageBudgetWeekly < finalPayroll * 1.12) {
    club.finances.wageBudgetWeekly = Math.round(finalPayroll * 1.16);
  }
}
