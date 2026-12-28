import {
  ActiveLoanAgreement,
  ActiveTransferClause,
  AgentInquiryReport,
  AsianLeagueId,
  CareerState,
  Club,
  DeadlineDayOffer,
  Language,
  Player,
  PlayerAttributes,
  PlayerRole,
  Position,
  PositionCategory,
  RecruitmentFocus,
  SquadRole,
} from '../types/game';
import { getGlobalClubSeedById, getLeagueMeta, getNationById } from '../data/globalLeagues';
import { eurToBase } from '../i18n/translations';
import { calculateRoleFit, getPositionSuitability } from '../data/formations';
import { PlayerScoutView, getPlayerScoutView, getUserClubAvgCa } from './fmEngine';
import {
  applyTeamLeaderDeparturePenalty,
  getScoutLetterGrade,
  safeNonNegMoney,
  safeSignedMoney,
  sanitizeClubFinances,
} from './clubSystemsEngine';
import { indexPlayersByClub } from './perfUtils';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

// ============================================================================
// REALISTIC SQUAD NUMBER ENGINE (1–99, POSITIONAL RULES, RETIRED & YOUTH 32–99)
// ============================================================================

export const MAX_SQUAD_NUMBER = 99;
export const YOUTH_MIN_SQUAD_NUMBER = 32;

export const GK_RESERVED_SHIRT_NUMBERS = [1, 13, 25] as const;
const GK_STANDARD_BACKUP_NUMBERS = [13, 25, 31, 33, 12, 23, 24] as const;
const GK_SPANISH_SENIOR_NUMBERS = [1, 13, 25] as const;

export const POSITION_STARTER_NUMBERS: Record<Position, number[]> = {
  GK: [1],
  RB: [2],
  LB: [3],
  CB: [4, 5],
  DM: [6],
  RW: [7, 11],
  CM: [8],
  ST: [9],
  AM: [10],
  LW: [11, 7],
};

// Position-authentic priority pools (1–99):
// GK: #1, #13, #25, #31, #33
// RB/RWB: #2, #12, #22, #24
// LB/LWB: #3, #15, #21, #26
// CB: #4, #5, #6, #14, #16, #23
// DM/CM: #6, #8, #14, #16, #18, #20, #24
// AM: #10, #8, #14, #20, #21, #27
// LW/RW: #7, #11, #17, #19, #22, #27
// ST: #9, #10, #11, #19, #20, #29
export const POSITION_AUTHENTIC_NUMBERS: Record<Position, number[]> = {
  GK: [1, 13, 25, 31, 33],
  RB: [2, 12, 22, 24],
  LB: [3, 15, 21, 26],
  CB: [4, 5, 6, 14, 16, 23],
  DM: [6, 8, 14, 16, 18, 20, 24],
  CM: [8, 6, 14, 16, 18, 20, 24],
  AM: [10, 8, 14, 20, 21, 27],
  RW: [7, 11, 17, 19, 22, 27],
  LW: [11, 7, 17, 19, 22, 27],
  ST: [9, 10, 11, 19, 20, 29],
};

export const POSITION_ROTATION_NUMBERS: Record<Position, number[]> = {
  GK: [13, 25, 31, 33],
  RB: [12, 22, 24, 15, 18, 28, 30],
  LB: [15, 21, 26, 12, 18, 28, 30],
  CB: [14, 16, 23, 6, 15, 22, 24, 26, 28],
  DM: [14, 16, 18, 20, 24, 6, 8, 21, 28],
  CM: [14, 16, 18, 20, 24, 8, 6, 21, 28],
  AM: [14, 20, 21, 27, 8, 17, 18, 22, 28],
  RW: [17, 19, 22, 27, 11, 7, 14, 20, 28],
  LW: [17, 19, 22, 27, 7, 11, 14, 20, 28],
  ST: [19, 20, 29, 10, 11, 9, 17, 18, 27],
};

export interface RetiredNumberInfo {
  number: number;
  legendName: string;
  noteId: string;
  noteEn: string;
}

export const CLUB_RETIRED_NUMBERS: Record<string, RetiredNumberInfo[]> = {
  ita_mil: [
    {
      number: 3,
      legendName: 'Paolo Maldini',
      noteId: 'Dipensiunkan untuk menghormati legenda klub Paolo Maldini',
      noteEn: 'Retired in honor of club legend Paolo Maldini',
    },
    {
      number: 6,
      legendName: 'Franco Baresi',
      noteId: 'Dipensiunkan untuk menghormati kapten legendaris Franco Baresi',
      noteEn: 'Retired in honor of legendary captain Franco Baresi',
    },
  ],
  ita_nap: [
    {
      number: 10,
      legendName: 'Diego Maradona',
      noteId: 'Dipensiunkan secara abadi untuk legenda Diego Armando Maradona',
      noteEn: 'Permanently retired in honor of Diego Armando Maradona',
    },
  ],
  ita_int: [
    {
      number: 3,
      legendName: 'Giacinto Facchetti',
      noteId: 'Dipensiunkan untuk menghormati legenda Giacinto Facchetti',
      noteEn: 'Retired in honor of club legend Giacinto Facchetti',
    },
    {
      number: 4,
      legendName: 'Javier Zanetti',
      noteId: 'Dipensiunkan untuk menghormati kapten abadi Javier Zanetti',
      noteEn: 'Retired in honor of eternal captain Javier Zanetti',
    },
  ],
  ned_aja: [
    {
      number: 14,
      legendName: 'Johan Cruyff',
      noteId: 'Dipensiunkan untuk menghormati ikon sepak bola Johan Cruyff',
      noteEn: 'Retired in honor of football icon Johan Cruyff',
    },
  ],
  eng_whu: [
    {
      number: 6,
      legendName: 'Bobby Moore',
      noteId: 'Dipensiunkan untuk menghormati kapten legendaris Bobby Moore',
      noteEn: 'Retired in honor of legendary captain Bobby Moore',
    },
  ],
  ita_bre: [
    {
      number: 10,
      legendName: 'Roberto Baggio',
      noteId: 'Dipensiunkan untuk menghormati Roberto Baggio',
      noteEn: 'Retired in honor of Roberto Baggio',
    },
  ],
  eng_che: [
    {
      number: 25,
      legendName: 'Gianfranco Zola',
      noteId: 'Nomor #25 dihormati untuk legenda Gianfranco Zola',
      noteEn: 'Number #25 held out of circulation for Gianfranco Zola',
    },
  ],
};

function resolveRetiredClubKey(clubId: string, clubName?: string): string | null {
  if (CLUB_RETIRED_NUMBERS[clubId]) return clubId;
  const low = (clubName ?? '').toLowerCase();
  if (!low) return null;
  if (low.includes('ac milan') || low === 'milan') return 'ita_mil';
  if (low.includes('napoli')) return 'ita_nap';
  if (low.includes('inter milan') || low === 'internazionale') return 'ita_int';
  if (low.includes('ajax')) return 'ned_aja';
  if (low.includes('west ham')) return 'eng_whu';
  if (low.includes('brescia')) return 'ita_bre';
  if (low.includes('chelsea')) return 'eng_che';
  return null;
}

export function getClubRetiredNumbers(clubId: string, clubName?: string): RetiredNumberInfo[] {
  const key = resolveRetiredClubKey(clubId, clubName);
  return key ? CLUB_RETIRED_NUMBERS[key] : [];
}

export function getRetiredNumberInfo(
  clubId: string,
  num: number,
  clubName?: string,
): RetiredNumberInfo | undefined {
  const list = getClubRetiredNumbers(clubId, clubName);
  return list.find((r) => r.number === num);
}

export function isRetiredSquadNumber(clubId: string, num: number, clubName?: string): boolean {
  return Boolean(getRetiredNumberInfo(clubId, num, clubName));
}

export function isSpanishStyleNumberingClub(clubOrId?: Club | string | null): boolean {
  if (!clubOrId) return false;
  if (typeof clubOrId === 'string') {
    if (clubOrId.startsWith('esp_')) return true;
    const seed = getGlobalClubSeedById(clubOrId);
    return Boolean(seed && (seed.nationId === 'ESP' || seed.worldLeagueId?.startsWith('ESP')));
  }
  if (clubOrId.nationId === 'ESP' || clubOrId.worldLeagueId?.startsWith('ESP')) return true;
  const seed = getGlobalClubSeedById(clubOrId.id);
  return Boolean(seed && (seed.nationId === 'ESP' || seed.worldLeagueId?.startsWith('ESP')));
}

export interface AssignShirtNumberOptions {
  club?: Club | null;
  isAcademy?: boolean;
  age?: number;
  preferStarterCore?: boolean;
}

function isGkReservedNumber(n: number): boolean {
  return n === 1 || n === 13 || n === 25;
}

function isPositionForbiddenNumber(position: Position, n: number): boolean {
  if (position === 'GK') {
    // Never give outfield starter numbers #2–#11 to Goalkeepers
    return n >= 2 && n <= 11;
  }
  // Never give #1 to outfield players
  if (n === 1) return true;
  // Never give #9 or #10 to Center-Backs
  if (position === 'CB' && (n === 9 || n === 10)) return true;
  return false;
}

function isYouthBucketPlayer(opts?: AssignShirtNumberOptions): boolean {
  if (!opts) return false;
  if (opts.isAcademy) return true;
  if (!opts.preferStarterCore && typeof opts.age === 'number' && opts.age <= 20) return true;
  return false;
}

/**
 * Validates whether a player is legally allowed to wear targetNum at their club
 * (1–99 range, retired club numbers, positional rules forbidding GK #2–#11 & CB #9/#10,
 * and Spanish-style league GK/senior registration rules).
 */
export function validateClubShirtNumberAssignment(
  club: Club | undefined,
  clubId: string,
  player: Player,
  rawNumber: number,
): { ok: boolean; reasonId?: string; reasonEn?: string } {
  const targetNum = Math.round(rawNumber);
  if (!Number.isFinite(targetNum) || targetNum < 1 || targetNum > MAX_SQUAD_NUMBER) {
    return {
      ok: false,
      reasonId: `Nomor punggung harus berada di antara 1 hingga ${MAX_SQUAD_NUMBER}.`,
      reasonEn: `Squad number must be between 1 and ${MAX_SQUAD_NUMBER}.`,
    };
  }

  const retired = getRetiredNumberInfo(clubId, targetNum, club?.name);
  if (retired) {
    return {
      ok: false,
      reasonId: `Nomor #${targetNum} telah dipensiunkan oleh klub untuk legenda ${retired.legendName}.`,
      reasonEn: `Number #${targetNum} is retired by the club in honor of ${retired.legendName}.`,
    };
  }

  if (player.position === 'GK' && targetNum >= 2 && targetNum <= 11) {
    return {
      ok: false,
      reasonId: 'Penjaga Gawang (GK) tidak boleh menggunakan nomor pemain lapangan inti #2–#11.',
      reasonEn: 'Goalkeepers (GK) cannot wear outfield starter numbers #2–#11.',
    };
  }

  if (player.position !== 'GK' && targetNum === 1) {
    return {
      ok: false,
      reasonId: 'Nomor #1 secara tradisional dikhususkan untuk posisi Penjaga Gawang (GK).',
      reasonEn: 'Number #1 is traditionally reserved for Goalkeepers (GK).',
    };
  }

  if (player.position === 'CB' && (targetNum === 9 || targetNum === 10)) {
    return {
      ok: false,
      reasonId: 'Nomor #9 dan #10 tidak sesuai untuk posisi Bek Tengah (CB).',
      reasonEn: 'Numbers #9 and #10 cannot be assigned to Center-Backs (CB).',
    };
  }

  const isSpanish = isSpanishStyleNumberingClub(club ?? clubId);
  const isYouthEligible = player.isAcademy || player.age <= 21;

  if (isSpanish) {
    if (player.position === 'GK') {
      if (!isYouthEligible && !isGkReservedNumber(targetNum)) {
        return {
          ok: false,
          reasonId: 'Aturan Liga Spanyol: Kiper tim utama hanya boleh menggunakan nomor #1, #13, atau #25.',
          reasonEn: 'Spanish League Rule: Senior goalkeepers may only wear #1, #13, or #25.',
        };
      }
      if (isYouthEligible && !isGkReservedNumber(targetNum) && targetNum < 26) {
        return {
          ok: false,
          reasonId: `Aturan Liga Spanyol: Kiper U-21/Akademi harus memakai #1, #13, #25, atau #26–#${MAX_SQUAD_NUMBER}.`,
          reasonEn: `Spanish League Rule: U-21/Academy goalkeepers must wear #1, #13, #25, or #26–#${MAX_SQUAD_NUMBER}.`,
        };
      }
    } else {
      if (isGkReservedNumber(targetNum)) {
        return {
          ok: false,
          reasonId: `Aturan Liga Spanyol: Nomor #${targetNum} khusus disediakan untuk kiper (#1, #13, #25).`,
          reasonEn: `Spanish League Rule: Number #${targetNum} is reserved exclusively for goalkeepers (#1, #13, #25).`,
        };
      }
      if (!isYouthEligible && targetNum > 25) {
        return {
          ok: false,
          reasonId: 'Aturan Liga Spanyol: Pemain senior (>21 th) wajib terdaftar dengan nomor #1–#25.',
          reasonEn: 'Spanish League Rule: Senior players (>21 yrs) must be registered with numbers #1–#25.',
        };
      }
    }
  }

  return { ok: true };
}

/**
 * Assigns a guaranteed-unique, position-authentic shirt number (1–99) for a player joining or promoted within a club.
 * Enforces club retired numbers, positional rules (never GK #2–#11 or CB #9/#10), Spanish-style GK (1/13/25)
 * & senior (1–25) caps, and authentic youth/academy numbering (#32–#99).
 */
export function assignUniqueShirtNumber(
  players: Record<string, Player> | Player[],
  clubId: string,
  position: Position,
  preferredNumber?: number,
  excludePlayerId?: string,
  options?: AssignShirtNumberOptions,
): number {
  const list = Array.isArray(players) ? players : Object.values(players);
  const clubName = options?.club?.name;
  const isSpanish = isSpanishStyleNumberingClub(options?.club ?? clubId);
  const retiredSet = new Set(getClubRetiredNumbers(clubId, clubName).map((r) => r.number));

  const usedNumbers = new Set<number>();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.clubId !== clubId || p.id === excludePlayerId) continue;
    const n = Math.trunc(p.shirtNumber);
    if (n >= 1 && n <= MAX_SQUAD_NUMBER) usedNumbers.add(n);
  }

  const isFree = (n: number): boolean =>
    n >= 1 && n <= MAX_SQUAD_NUMBER && !usedNumbers.has(n) && !retiredSet.has(n);

  const validPref =
    typeof preferredNumber === 'number' &&
    Number.isFinite(preferredNumber) &&
    Math.trunc(preferredNumber) >= 1 &&
    Math.trunc(preferredNumber) <= MAX_SQUAD_NUMBER
      ? Math.trunc(preferredNumber)
      : undefined;

  const isYouth = isYouthBucketPlayer(options);
  const preferStarterCore = Boolean(options?.preferStarterCore);

  if (position === 'GK') {
    if (isYouth) {
      if (validPref && validPref >= YOUTH_MIN_SQUAD_NUMBER && isFree(validPref)) return validPref;
      for (const gkYouth of [33, 32, 34, 35, 36, 40, 41, 50]) {
        if (isFree(gkYouth)) return gkYouth;
      }
      for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
        if (isFree(n)) return n;
      }
    }
    const gkOrder = isSpanish ? GK_SPANISH_SENIOR_NUMBERS : [1, 13, 25, 31, 33, 12, 23, 24];
    if (validPref && !isPositionForbiddenNumber('GK', validPref) && isFree(validPref)) {
      const respectsGkPool = isSpanish
        ? isGkReservedNumber(validPref)
        : (POSITION_AUTHENTIC_NUMBERS.GK as number[]).includes(validPref);
      if (respectsGkPool) return validPref;
    }
    for (const gkNum of gkOrder) {
      if (isFree(gkNum)) return gkNum;
    }
    // Overflow to #32–#99 for extra GKs (never touching #2–#11)
    for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
      if (isFree(n)) return n;
    }
    for (let n = 12; n <= MAX_SQUAD_NUMBER; n++) {
      if (isFree(n)) return n;
    }
    return MAX_SQUAD_NUMBER;
  }

  // Outfield player
  const isOutfieldLegal = (n: number): boolean => {
    if (!isFree(n)) return false;
    if (isPositionForbiddenNumber(position, n)) return false;
    if (isSpanish && isGkReservedNumber(n)) return false;
    return true;
  };

  if (isYouth) {
    if (validPref && validPref >= YOUTH_MIN_SQUAD_NUMBER && isOutfieldLegal(validPref)) {
      return validPref;
    }
    for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
      if (isOutfieldLegal(n)) return n;
    }
    for (let n = 26; n < YOUTH_MIN_SQUAD_NUMBER; n++) {
      if (isOutfieldLegal(n)) return n;
    }
    for (let n = 12; n <= 25; n++) {
      if (isOutfieldLegal(n) && n !== 13 && n !== 25) return n;
    }
    for (let n = 2; n <= MAX_SQUAD_NUMBER; n++) {
      if (isOutfieldLegal(n)) return n;
    }
    return MAX_SQUAD_NUMBER;
  }

  const authenticPool = POSITION_AUTHENTIC_NUMBERS[position] ?? [];

  // 1. Honor preferredNumber ONLY if it's authentic for this position and legal
  if (validPref && isOutfieldLegal(validPref)) {
    const respectsCap = !isSpanish || validPref <= 25;
    const avoidsGkBackup = validPref !== 13 && validPref !== 25;
    const isAuthenticForPos = authenticPool.includes(validPref);
    if (respectsCap && avoidsGkBackup && isAuthenticForPos) {
      return validPref;
    }
  }

  // 2. Highest-priority position-authentic numbers (starters get iconic first; non-starters try full authentic list too)
  if (preferStarterCore) {
    for (const num of authenticPool) {
      if (isOutfieldLegal(num) && num !== 13 && num !== 25 && (!isSpanish || num <= 25)) {
        return num;
      }
    }
  } else {
    // Try position-authentic numbers first (preferring non-core if starter core is lower priority, then full authentic pool)
    for (const num of authenticPool) {
      if (isOutfieldLegal(num) && num !== 13 && num !== 25 && (!isSpanish || num <= 25)) {
        return num;
      }
    }
  }

  // 3. Position rotation numbers
  for (const num of POSITION_ROTATION_NUMBERS[position] ?? []) {
    if (isOutfieldLegal(num) && num !== 13 && num !== 25 && (!isSpanish || num <= 25)) {
      return num;
    }
  }

  // 4. General senior registration range 12–31 (skipping GK #13, #25, #31)
  for (let n = 12; n <= (isSpanish ? 25 : 31); n++) {
    if (isOutfieldLegal(n) && n !== 13 && n !== 25 && n !== 31) return n;
  }
  // 5. Free non-forbidden numbers in 2–11
  for (let n = 2; n <= 11; n++) {
    if (isOutfieldLegal(n)) return n;
  }
  // 6. Overflow into #32–#99 (never #33 GK backup first)
  for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
    if (isOutfieldLegal(n) && n !== 33) return n;
  }
  // 7. Last-resort free legal slot
  for (let n = 2; n <= MAX_SQUAD_NUMBER; n++) {
    if (isOutfieldLegal(n)) return n;
  }
  for (let n = 2; n <= MAX_SQUAD_NUMBER; n++) {
    if (isFree(n)) return n;
  }
  return MAX_SQUAD_NUMBER;
}

/**
 * Assigns or repairs authentic club-wide squad numbers (1–99) for a single club.
 * - forceReassignAll = true: fresh generation or manual "Auto-Assign Realistic Numbers"
 *   (Starting XI gets iconic positional 1–11 first, senior rotation gets position-authentic
 *   12–31, Academy/U-21 gets authentic youth #32–#99).
 * - forceReassignAll = false: save-load migration — preserves valid unique non-retired 1–99
 *   numbers by hierarchy and automatically normalizes missing, duplicate, retired, out-of-range,
 *   or positionally mismatched (GK #2–#11, Outfield #1, CB #9/#10, Academy < #32) numbers.
 */
export function assignAuthenticClubSquadNumbers(
  club: Club,
  clubPlayers: Player[],
  opts?: { forceReassignAll?: boolean },
): boolean {
  if (clubPlayers.length === 0) return false;
  const forceAll = Boolean(opts?.forceReassignAll);
  const isSpanish = isSpanishStyleNumberingClub(club);
  const retiredSet = new Set(getClubRetiredNumbers(club.id, club.name).map((r) => r.number));

  const xiIds = (club.tactics?.slots ?? [])
    .map((s) => s.playerId)
    .filter((id): id is string => Boolean(id));
  const xiSet = new Set(xiIds);
  const slotPosByPlayerId = new Map<string, Position>();
  for (const s of club.tactics?.slots ?? []) {
    if (s.playerId) slotPosByPlayerId.set(s.playerId, s.position);
  }

  // Hierarchy ordering: Starting XI (GK -> DEF -> MID -> FWD) -> Senior by CA desc -> Academy by CA desc
  const posPriority: Record<Position, number> = {
    GK: 0,
    RB: 1,
    LB: 2,
    CB: 3,
    DM: 4,
    CM: 5,
    AM: 6,
    RW: 7,
    LW: 8,
    ST: 9,
  };

  const starters = clubPlayers
    .filter((p) => xiSet.has(p.id) && !p.isAcademy)
    .sort((a, b) => {
      const pa = posPriority[slotPosByPlayerId.get(a.id) ?? a.position] ?? 9;
      const pb = posPriority[slotPosByPlayerId.get(b.id) ?? b.position] ?? 9;
      return pa - pb || b.ca - a.ca;
    });

  const seniorRotation = clubPlayers
    .filter((p) => !xiSet.has(p.id) && !p.isAcademy)
    .sort((a, b) => b.ca - a.ca);

  const academyYouth = clubPlayers
    .filter((p) => p.isAcademy)
    .sort((a, b) => b.ca - a.ca);

  const assigned = new Set<number>();
  let changed = false;

  const isFree = (n: number): boolean =>
    n >= 1 && n <= MAX_SQUAD_NUMBER && !assigned.has(n) && !retiredSet.has(n);

  const isLegalForPlayer = (pos: Position, n: number, allowOver25InSpain: boolean): boolean => {
    if (!isFree(n)) return false;
    if (isPositionForbiddenNumber(pos, n)) return false;
    if (isSpanish) {
      if (pos === 'GK') {
        if (!allowOver25InSpain && !isGkReservedNumber(n)) return false;
      } else {
        if (isGkReservedNumber(n)) return false;
        if (!allowOver25InSpain && n > 25) return false;
      }
    }
    return true;
  };

  const canKeepExisting = (p: Player, tier: 'XI' | 'SENIOR' | 'ACADEMY'): boolean => {
    if (forceAll) return false;
    const cur = Math.trunc(p.shirtNumber);
    if (!Number.isFinite(cur) || cur < 1 || cur > MAX_SQUAD_NUMBER) return false;
    if (assigned.has(cur) || retiredSet.has(cur)) return false;
    // Automatically normalize positionally mismatched legacy numbers
    if (isPositionForbiddenNumber(p.position, cur)) return false;
    if (tier === 'ACADEMY' && cur < YOUTH_MIN_SQUAD_NUMBER) return false;
    if (isSpanish) {
      if (p.position === 'GK') {
        if (tier !== 'ACADEMY' && p.age > 21 && !isGkReservedNumber(cur)) return false;
      } else {
        if (isGkReservedNumber(cur)) return false;
        if (tier !== 'ACADEMY' && p.age > 21 && cur > 25) return false;
      }
    }
    return true;
  };

  const claim = (p: Player, num: number) => {
    if (p.shirtNumber !== num) {
      p.shirtNumber = num;
      changed = true;
    }
    assigned.add(num);
  };

  const pickStarterNumber = (p: Player): number => {
    const effPos = p.position === 'GK' ? 'GK' : slotPosByPlayerId.get(p.id) ?? p.position;
    if (effPos === 'GK' || p.position === 'GK') {
      for (const n of isSpanish ? GK_SPANISH_SENIOR_NUMBERS : [1, 13, 25, 31, 33]) {
        if (isFree(n)) return n;
      }
      for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
        if (isFree(n)) return n;
      }
      return MAX_SQUAD_NUMBER;
    }

    const allowOver25 = !isSpanish || p.age <= 21;
    // 1. Primary authentic numbers for this position (iconic starter numbers first)
    for (const n of POSITION_AUTHENTIC_NUMBERS[effPos] ?? []) {
      if (isLegalForPlayer(p.position, n, allowOver25) && n !== 13 && n !== 25) return n;
    }
    // 2. Position rotation numbers
    for (const n of POSITION_ROTATION_NUMBERS[effPos] ?? []) {
      if (isLegalForPlayer(p.position, n, allowOver25) && n !== 13 && n !== 25) return n;
    }
    // 3. Free non-forbidden iconic 2–11
    for (let n = 2; n <= 11; n++) {
      if (isLegalForPlayer(p.position, n, allowOver25)) return n;
    }
    // 4. Senior 12–31
    for (let n = 12; n <= (isSpanish && !allowOver25 ? 25 : 31); n++) {
      if (isLegalForPlayer(p.position, n, allowOver25) && n !== 13 && n !== 25 && n !== 31) return n;
    }
    // 5. Overflow 32–99
    for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
      if (isFree(n) && !isPositionForbiddenNumber(p.position, n)) return n;
    }
    for (let n = 2; n <= MAX_SQUAD_NUMBER; n++) {
      if (isFree(n) && !isPositionForbiddenNumber(p.position, n)) return n;
    }
    return MAX_SQUAD_NUMBER;
  };

  const pickSeniorRotationNumber = (p: Player): number => {
    const isU21Youth = p.age <= 20;
    if (p.position === 'GK') {
      const gkPrefs = isSpanish ? [13, 25, 1] : GK_STANDARD_BACKUP_NUMBERS;
      for (const n of gkPrefs) {
        if (isFree(n)) return n;
      }
      for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
        if (isFree(n)) return n;
      }
      for (let n = 12; n <= MAX_SQUAD_NUMBER; n++) {
        if (isFree(n)) return n;
      }
      return MAX_SQUAD_NUMBER;
    }

    const allowOver25 = !isSpanish || p.age <= 21;

    // 1. Position-authentic rotation numbers (e.g., RB 12/22/24, LB 15/21/26, CB 14/16/23, ST 19/20/29)
    for (const n of POSITION_AUTHENTIC_NUMBERS[p.position] ?? []) {
      if (isLegalForPlayer(p.position, n, allowOver25) && n !== 13 && n !== 25) return n;
    }
    for (const n of POSITION_ROTATION_NUMBERS[p.position] ?? []) {
      if (isLegalForPlayer(p.position, n, allowOver25) && n !== 13 && n !== 25) return n;
    }

    // 2. If U-21 rotation backup, use #32–#99 before grabbing mismatched low numbers
    if (isU21Youth) {
      for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
        if (isFree(n) && n !== 33 && !isPositionForbiddenNumber(p.position, n)) return n;
      }
    }

    // 3. General senior rotation 12–31
    for (let n = 12; n <= (isSpanish && !allowOver25 ? 25 : 31); n++) {
      if (isLegalForPlayer(p.position, n, allowOver25) && n !== 13 && n !== 25 && n !== 31) return n;
    }
    // 4. Overflow into 32–99
    for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
      if (isFree(n) && n !== 33 && !isPositionForbiddenNumber(p.position, n)) return n;
    }
    // 5. Last-resort non-forbidden 2–11
    for (let n = 2; n <= 11; n++) {
      if (isLegalForPlayer(p.position, n, allowOver25)) return n;
    }
    for (let n = 2; n <= MAX_SQUAD_NUMBER; n++) {
      if (isFree(n) && !isPositionForbiddenNumber(p.position, n)) return n;
    }
    return MAX_SQUAD_NUMBER;
  };

  const pickAcademyNumber = (p: Player): number => {
    // Academy / U-21 players strictly default to authentic youth numbers #32–#99
    if (p.position === 'GK') {
      for (const n of [33, 32, 34, 40, 41, 50, 60, 70, 80, 99]) {
        if (isFree(n)) return n;
      }
    }
    for (let n = YOUTH_MIN_SQUAD_NUMBER; n <= MAX_SQUAD_NUMBER; n++) {
      if (isFree(n) && (p.position === 'GK' || n !== 33)) return n;
    }
    for (let n = 26; n < YOUTH_MIN_SQUAD_NUMBER; n++) {
      if (isFree(n) && !isPositionForbiddenNumber(p.position, n)) return n;
    }
    for (let n = 12; n <= 25; n++) {
      if (isFree(n) && !isPositionForbiddenNumber(p.position, n) && (p.position === 'GK' || (n !== 13 && n !== 25))) {
        return n;
      }
    }
    for (let n = 2; n <= MAX_SQUAD_NUMBER; n++) {
      if (isFree(n) && !isPositionForbiddenNumber(p.position, n)) return n;
    }
    return MAX_SQUAD_NUMBER;
  };

  // Pass 1 (migration mode only): lock valid existing numbers by hierarchy first so kept numbers aren't stolen
  const pendingStarters: Player[] = [];
  const pendingSeniors: Player[] = [];
  const pendingAcademy: Player[] = [];

  for (const p of starters) {
    if (canKeepExisting(p, 'XI')) claim(p, Math.trunc(p.shirtNumber));
    else pendingStarters.push(p);
  }
  for (const p of seniorRotation) {
    if (canKeepExisting(p, 'SENIOR')) claim(p, Math.trunc(p.shirtNumber));
    else pendingSeniors.push(p);
  }
  for (const p of academyYouth) {
    if (canKeepExisting(p, 'ACADEMY')) claim(p, Math.trunc(p.shirtNumber));
    else pendingAcademy.push(p);
  }

  // Pass 2: assign position-authentic numbers to everyone needing assignment
  for (const p of pendingStarters) {
    claim(p, pickStarterNumber(p));
  }
  for (const p of pendingSeniors) {
    claim(p, pickSeniorRotationNumber(p));
  }
  for (const p of pendingAcademy) {
    claim(p, pickAcademyNumber(p));
  }

  return changed;
}

/**
 * Hydrates and deduplicates squad numbers (1–49) across every club in a loaded CareerState
 * without resetting career progress. Returns true if any player number was repaired.
 */
export function hydrateAllClubSquadNumbers(career: CareerState): boolean {
  const byClub = new Map<string, Player[]>();
  const allPlayers = Object.values(career.players);
  for (let i = 0; i < allPlayers.length; i++) {
    const p = allPlayers[i];
    if (!p || !p.clubId) continue;
    let bucket = byClub.get(p.clubId);
    if (!bucket) {
      bucket = [];
      byClub.set(p.clubId, bucket);
    }
    bucket.push(p);
  }

  let anyChanged = false;
  for (const [clubId, clubPlayers] of byClub.entries()) {
    const club = career.clubs[clubId];
    if (!club) continue;
    if (assignAuthenticClubSquadNumbers(club, clubPlayers, { forceReassignAll: false })) {
      anyChanged = true;
    }
  }
  return anyChanged;
}

// ============================================================================
// STAR SIGNING ICONIC NUMBER REQUESTS (CA >= 78)
// ============================================================================

export interface StarSigningNumberRequest {
  playerId: string;
  playerName: string;
  playerPosition: Position;
  requestedNumber: number;
  currentHolderId: string | null;
  currentHolderName: string | null;
  currentHolderPosition: Position | null;
  currentHolderRole: SquadRole | null;
  isHolderCaptain: boolean;
  holderMoraleDeltaIfTaken: number;
  starMoraleDeltaIfGranted: number;
  starMoraleDeltaIfDenied: number;
  holderMoraleDeltaIfKept: number;
}

export function getIconicPositionalNumber(
  position: Position,
  clubId?: string,
  clubName?: string,
): number {
  const retiredSet = clubId
    ? new Set(getClubRetiredNumbers(clubId, clubName).map((r) => r.number))
    : new Set<number>();
  const starterPrefs = POSITION_STARTER_NUMBERS[position] ?? [10];
  for (const n of starterPrefs) {
    if (!retiredSet.has(n)) return n;
  }
  const fallbackPool = POSITION_ROTATION_NUMBERS[position] ?? [14, 17, 19, 20];
  for (const n of fallbackPool) {
    if (!retiredSet.has(n)) return n;
  }
  return position === 'GK' ? 1 : 17;
}

export function getStarSigningNumberRequest(
  player: Player,
  club: Club,
  players: Record<string, Player>,
): StarSigningNumberRequest | null {
  if (!player || player.ca < 78) return null;
  const iconic = getIconicPositionalNumber(player.position, club.id, club.name);
  if (isRetiredSquadNumber(club.id, iconic, club.name)) return null;

  const currentHolder = Object.values(players).find(
    (p) => p.clubId === club.id && p.id !== player.id && p.shirtNumber === iconic,
  );

  if (!currentHolder) {
    return {
      playerId: player.id,
      playerName: player.name,
      playerPosition: player.position,
      requestedNumber: iconic,
      currentHolderId: null,
      currentHolderName: null,
      currentHolderPosition: null,
      currentHolderRole: null,
      isHolderCaptain: false,
      holderMoraleDeltaIfTaken: 0,
      starMoraleDeltaIfGranted: 4,
      starMoraleDeltaIfDenied: 0,
      holderMoraleDeltaIfKept: 0,
    };
  }

  const isCaptain =
    club.setPieceTakers?.captainId === currentHolder.id ||
    club.captainOrder?.[0] === currentHolder.id;
  const isVice =
    club.setPieceTakers?.viceCaptainId === currentHolder.id ||
    club.captainOrder?.[1] === currentHolder.id;

  let holderPenalty = -3;
  if (isCaptain || currentHolder.squadRole === 'StarPlayer' || currentHolder.squadRole === 'ImportantPlayer') {
    holderPenalty = -12;
  } else if (isVice || currentHolder.squadRole === 'RegularStarter') {
    holderPenalty = -8;
  }

  return {
    playerId: player.id,
    playerName: player.name,
    playerPosition: player.position,
    requestedNumber: iconic,
    currentHolderId: currentHolder.id,
    currentHolderName: currentHolder.name,
    currentHolderPosition: currentHolder.position,
    currentHolderRole: currentHolder.squadRole ?? null,
    isHolderCaptain: isCaptain,
    holderMoraleDeltaIfTaken: holderPenalty,
    starMoraleDeltaIfGranted: 6,
    starMoraleDeltaIfDenied: -2,
    holderMoraleDeltaIfKept: 4,
  };
}

export function applyStarSigningNumberDecision(
  career: CareerState,
  clubId: string,
  playerId: string,
  requestedNumber: number,
  grantToStar: boolean,
): { assignedNumber: number; messageId: string; messageEn: string } {
  const club = career.clubs[clubId];
  const star = career.players[playerId];
  if (!club || !star || star.clubId !== clubId) {
    return {
      assignedNumber: star?.shirtNumber ?? 10,
      messageId: 'Pemain tidak ditemukan di skuad klub.',
      messageEn: 'Player not found in club squad.',
    };
  }

  const req = getStarSigningNumberRequest(star, club, career.players);
  const targetNum = requestedNumber;
  const check = validateClubShirtNumberAssignment(club, clubId, star, targetNum);
  if (!check.ok) {
    return {
      assignedNumber: star.shirtNumber,
      messageId: check.reasonId ?? 'Nomor punggung tidak valid.',
      messageEn: check.reasonEn ?? 'Invalid squad number.',
    };
  }

  const holder = Object.values(career.players).find(
    (p) => p.clubId === clubId && p.id !== star.id && p.shirtNumber === targetNum,
  );

  if (!grantToStar) {
    star.morale = clamp(star.morale + (req?.starMoraleDeltaIfDenied ?? -2), 10, 100);
    if (holder) {
      holder.morale = clamp(holder.morale + (req?.holderMoraleDeltaIfKept ?? 4), 10, 100);
      return {
        assignedNumber: star.shirtNumber,
        messageId: `${holder.name} tetap mengenakan #${targetNum} (+${req?.holderMoraleDeltaIfKept ?? 4} moral). ${star.name} memakai #${star.shirtNumber}.`,
        messageEn: `${holder.name} retains #${targetNum} (+${req?.holderMoraleDeltaIfKept ?? 4} morale). ${star.name} wears #${star.shirtNumber}.`,
      };
    }
    return {
      assignedNumber: star.shirtNumber,
      messageId: `${star.name} mengenakan #${star.shirtNumber}.`,
      messageEn: `${star.name} will wear #${star.shirtNumber}.`,
    };
  }

  const starPrevNum = star.shirtNumber;
  star.shirtNumber = targetNum;
  star.morale = clamp(star.morale + (req?.starMoraleDeltaIfGranted ?? 6), 10, 100);

  if (holder) {
    const holderPrevCheck = validateClubShirtNumberAssignment(club, clubId, holder, starPrevNum);
    holder.shirtNumber =
      starPrevNum >= 1 && starPrevNum <= MAX_SQUAD_NUMBER && starPrevNum !== targetNum && holderPrevCheck.ok
        ? starPrevNum
        : assignUniqueShirtNumber(career.players, clubId, holder.position, undefined, holder.id, {
            club,
            isAcademy: holder.isAcademy,
            age: holder.age,
          });
    const penalty = req?.holderMoraleDeltaIfTaken ?? -6;
    holder.morale = clamp(holder.morale + penalty, 10, 100);
    return {
      assignedNumber: targetNum,
      messageId: `Nomor ikonik #${targetNum} diserahkan ke ${star.name} (+${req?.starMoraleDeltaIfGranted ?? 6} moral). ${holder.name} beralih ke #${holder.shirtNumber} (${penalty} moral).`,
      messageEn: `Iconic #${targetNum} assigned to ${star.name} (+${req?.starMoraleDeltaIfGranted ?? 6} morale). ${holder.name} switches to #${holder.shirtNumber} (${penalty} morale).`,
    };
  }

  return {
    assignedNumber: targetNum,
    messageId: `${star.name} resmi mengenakan nomor ikonik #${targetNum}!`,
    messageEn: `${star.name} officially claims iconic #${targetNum}!`,
  };
}

/**
 * Returns true during the final 6 months of a season contract (January–June).
 */
export function isBosmanWindowMonth(isoDate: string): boolean {
  const parts = (isoDate || '').split('-');
  const month = Number(parts[1]);
  if (!Number.isFinite(month)) return false;
  return month >= 1 && month <= 6;
}

/**
 * Bosman 6-month pre-contract eligibility check:
 * Player belongs to another club, is not an academy/trialist player, has <= 6 months left
 * (January–June with <= 1 year left, or <= 0 years left), and has not already signed a pre-contract.
 */
export function isBosmanSixMonthEligible(player: Player, career: CareerState): boolean {
  if (!player.clubId || player.clubId === career.userClubId) return false;
  if (player.isAcademy || player.isTrialist) return false;
  if ((career.preContracts ?? []).some((pc) => pc.playerId === player.id)) return false;
  if (player.contractYears <= 0) return true;
  return player.contractYears <= 1 && isBosmanWindowMonth(career.currentDate);
}

export interface LoanRecallEligibility {
  loan: ActiveLoanAgreement;
  direction: 'LOANED_OUT' | 'LOANED_IN';
  allowed: boolean;
  playedPct: number;
  clubMatchesPlayed: number;
  reasonId: string;
  reasonEn: string;
}

function getBorrowingClubMatchesPlayed(career: CareerState, clubId: string): number {
  const direct = career.standings?.[clubId]?.played;
  if (typeof direct === 'number' && Number.isFinite(direct) && direct > 0) return direct;
  if (career.worldStandings) {
    for (const rows of Object.values(career.worldStandings)) {
      if (!rows) continue;
      const found = rows.find((r) => r.clubId === clubId);
      if (found && found.played > 0) return found.played;
    }
  }
  return Math.max(0, (career.currentWeek ?? 1) - 1);
}

/**
 * Checks whether a user can recall a loaned-out player or terminate a loaned-in player's loan.
 * Allowed during open transfer windows OR if the loanee played < 20% of promised matches,
 * provided a loaned-out player is not under an active transfer-window lock.
 */
export function getLoanRecallEligibility(
  career: CareerState,
  player: Player,
): LoanRecallEligibility | null {
  const loans = career.activeLoans ?? [];
  const loan = loans.find(
    (l) =>
      l.status === 'ACTIVE' &&
      l.playerId === player.id &&
      (l.fromClubId === career.userClubId || l.toClubId === career.userClubId),
  );
  if (!loan) return null;

  const direction: 'LOANED_OUT' | 'LOANED_IN' =
    loan.fromClubId === career.userClubId ? 'LOANED_OUT' : 'LOANED_IN';

  const clubMatchesPlayed = getBorrowingClubMatchesPlayed(career, loan.toClubId);
  const apps = Math.max(
    loan.appearancesOnLoan ?? 0,
    player.loanSeasonStats?.apps ?? 0,
    player.seasonStats?.apps ?? 0,
  );
  const promisedMatches = Math.max(5, clubMatchesPlayed);
  const playedPct = Math.round(clamp((apps / promisedMatches) * 100, 0, 100));
  const underPlayed = clubMatchesPlayed >= 5 && apps / promisedMatches < 0.2;

  if (direction === 'LOANED_OUT' && player.transferLockedUntilWindowEnd) {
    return {
      loan,
      direction,
      allowed: false,
      playedPct,
      clubMatchesPlayed,
      reasonId: 'Terkunci hingga akhir bursa transfer berjalan (baru saja dipinjamkan).',
      reasonEn: 'Locked until the end of the current transfer window.',
    };
  }

  if (career.transferWindowOpen || underPlayed) {
    return {
      loan,
      direction,
      allowed: true,
      playedPct,
      clubMatchesPlayed,
      reasonId: career.transferWindowOpen
        ? 'Diizinkan karena bursa transfer sedang terbuka.'
        : `Diizinkan karena menit bermain pinjaman < 20% (${playedPct}%).`,
      reasonEn: career.transferWindowOpen
        ? 'Allowed while the transfer window is open.'
        : `Allowed because loanee played < 20% of promised minutes (${playedPct}%).`,
    };
  }

  return {
    loan,
    direction,
    allowed: false,
    playedPct,
    clubMatchesPlayed,
    reasonId: 'Hanya dapat ditarik saat bursa transfer buka atau jika menit bermain < 20%.',
    reasonEn: 'Only allowed during a transfer window or if loanee played < 20% of promised minutes.',
  };
}

// ============================================================================
// Consolidated from transferRealismEngine.ts
// ============================================================================

export type TransferInterestLevel =
  | 'EAGER'
  | 'INTERESTED'
  | 'HESITANT'
  | 'UNLIKELY'
  | 'REJECTED';

export type { PositionCategory };

export interface ClubPrestigeProfile {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  labelId: string;
  labelEn: string;
  maxForeign: number;
  strictDomestic: boolean;
  wageMultiplier: number;
}

export type SquadPositionBucket = 'GK' | 'CB' | 'FB' | 'CM_DM' | 'WINGER' | 'ST';

export const AI_SQUAD_POSITION_CAPS: Record<SquadPositionBucket, number> = {
  GK: 3,
  CB: 5,
  FB: 5,
  CM_DM: 6,
  WINGER: 4,
  ST: 4,
};

export const DESIRED_BUCKET_COUNTS: Record<SquadPositionBucket, number> = {
  GK: 2,
  CB: 4,
  FB: 4, // 2 RB + 2 LB
  CM_DM: 4,
  WINGER: 3,
  ST: 2,
};

const STARTER_SLOTS_BY_BUCKET: Record<SquadPositionBucket, number> = {
  GK: 1,
  CB: 2,
  FB: 2,
  CM_DM: 3,
  WINGER: 2,
  ST: 1,
};

export interface BucketNeedStat {
  count: number;
  cap: number;
  desired: number;
  deficit: number;
  weakestStarterCa: number;
  longTermInjuredCount?: number;
  healthyCount?: number;
}

export interface CategoryNeedStat {
  count: number;
  desired: number;
  deficit: number;
  weakestStarterCa: number;
  bestCa: number;
}

export interface SquadNeedProfile {
  seniorCount: number;
  foreignCount: number;
  squadAvgCa: number;
  top11AvgCa: number;
  totalWeeklyWages?: number;
  rbHealthyCount?: number;
  lbHealthyCount?: number;
  byCategory: Record<PositionCategory, CategoryNeedStat>;
  byBucket: Record<SquadPositionBucket, BucketNeedStat>;
}

export interface PlayerWillingnessResult {
  level: TransferInterestLevel;
  score: number;
  wageMultiplier: number;
  minRoleRequired: SquadRole;
  reasonId: string;
  reasonEn: string;
}

const DESIRED_CATEGORY_COUNTS: Record<PositionCategory, number> = {
  GK: 2,
  DEF: 6,
  MID: 6,
  FWD: 4,
};

const STARTER_SLOTS_BY_CATEGORY: Record<PositionCategory, number> = {
  GK: 1,
  DEF: 4,
  MID: 3,
  FWD: 3,
};

export function getPositionCategory(pos: Position): PositionCategory {
  if (pos === 'GK') return 'GK';
  if (pos === 'LB' || pos === 'CB' || pos === 'RB') return 'DEF';
  if (pos === 'DM' || pos === 'CM' || pos === 'AM') return 'MID';
  return 'FWD';
}

export function getSquadPositionBucket(pos: Position): SquadPositionBucket {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB') return 'CB';
  if (pos === 'LB' || pos === 'RB') return 'FB';
  if (pos === 'DM' || pos === 'CM' || pos === 'AM') return 'CM_DM';
  if (pos === 'LW' || pos === 'RW') return 'WINGER';
  return 'ST';
}

export function countClubPositionBuckets(
  clubId: string,
  players: Record<string, Player> | Player[],
): Record<SquadPositionBucket, number> {
  const counts: Record<SquadPositionBucket, number> = {
    GK: 0,
    CB: 0,
    FB: 0,
    CM_DM: 0,
    WINGER: 0,
    ST: 0,
  };
  const list = Array.isArray(players) ? players : Object.values(players);
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.clubId !== clubId || p.isAcademy) continue;
    counts[getSquadPositionBucket(p.position)] += 1;
  }
  return counts;
}

function isSquadNeedProfile(
  input: Record<string, Player> | Player[] | SquadNeedProfile,
): input is SquadNeedProfile {
  return !Array.isArray(input) && typeof (input as SquadNeedProfile).seniorCount === 'number' && 'byBucket' in input;
}

export function isAIPositionCapReached(
  buyer: Club,
  targetPosition: Position,
  playersOrNeeds: Record<string, Player> | Player[] | SquadNeedProfile,
): boolean {
  const bucket = getSquadPositionBucket(targetPosition);
  if (isSquadNeedProfile(playersOrNeeds)) {
    const stat = playersOrNeeds.byBucket[bucket];
    return stat.count >= stat.cap;
  }
  const counts = countClubPositionBuckets(buyer.id, playersOrNeeds);
  return counts[bucket] >= AI_SQUAD_POSITION_CAPS[bucket];
}

export function getClubPrestigeProfile(club: Club): ClubPrestigeProfile {
  // Primary path: 36-league global metadata (Europe D1/D2 + Asia D1/D2)
  if (club.worldLeagueId) {
    const meta = getLeagueMeta(club.worldLeagueId);
    const maxForeign = Math.max(4, Math.min(18, Math.round(meta.foreignQuotaRatio * 25)));

    // Level 6: Top 5 European Divisions + Saudi Pro League
    if (['ENG_1', 'ESP_1', 'ITA_1', 'GER_1', 'FRA_1', 'KSA_1'].includes(meta.id)) {
      return {
        level: 6,
        labelId: meta.name,
        labelEn: meta.name,
        maxForeign,
        strictDomestic: false,
        wageMultiplier: meta.id === 'ENG_1' ? 1.35 : meta.id === 'KSA_1' ? 1.25 : 1.15,
      };
    }

    // Level 5: Upper Europe (NED_1, POR_1, ENG_2) + Top East/West Asia (JPN_1, KOR_1, CHN_1, QAT_1)
    if (['NED_1', 'POR_1', 'ENG_2', 'JPN_1', 'KOR_1', 'CHN_1', 'QAT_1'].includes(meta.id)) {
      return {
        level: 5,
        labelId: meta.name,
        labelEn: meta.name,
        maxForeign,
        strictDomestic: false,
        wageMultiplier: 1.0,
      };
    }

    // Level 4: Major Europe Div 2 (ESP_2, ITA_2, GER_2, FRA_2) + Upper Regional Asia (THA_1, MAS_1, AUS_1)
    if (['ESP_2', 'ITA_2', 'GER_2', 'FRA_2', 'THA_1', 'MAS_1', 'AUS_1'].includes(meta.id)) {
      return {
        level: 4,
        labelId: meta.name,
        labelEn: meta.name,
        maxForeign,
        strictDomestic: false,
        wageMultiplier: 0.85,
      };
    }

    // Level 3: Lower Europe Div 2 (NED_2, POR_2) + ASEAN Div 1 (IDN_1, VIE_1, SGP_1) + Top Asia Div 2
    if (['NED_2', 'POR_2', 'IDN_1', 'VIE_1', 'SGP_1', 'JPN_2', 'KOR_2', 'KSA_2', 'CHN_2', 'QAT_2'].includes(meta.id)) {
      return {
        level: 3,
        labelId: meta.name,
        labelEn: meta.name,
        maxForeign,
        strictDomestic: false,
        wageMultiplier: 0.72,
      };
    }

    // Level 2: Remaining Division 2 leagues (IDN_2, THA_2, MAS_2, VIE_2, AUS_2, SGP_2)
    return {
      level: 2,
      labelId: meta.name,
      labelEn: meta.name,
      maxForeign: Math.max(3, maxForeign),
      strictDomestic: false,
      wageMultiplier: 0.55,
    };
  }

  // Legacy fallback path
  if (club.region === 'ASIA' && club.asianLeagueId) {
    const lid: AsianLeagueId = club.asianLeagueId;
    switch (lid) {
      case 'SAUDI_PRO':
        return {
          level: 6,
          labelId: 'Saudi Pro League',
          labelEn: 'Saudi Pro League',
          maxForeign: 10,
          strictDomestic: false,
          wageMultiplier: 1.25,
        };
      case 'J1_LEAGUE':
      case 'K_LEAGUE_1':
      case 'CHINESE_SUPER':
      case 'QATAR_STARS':
        return {
          level: 5,
          labelId: 'Top Asia (J1/K1/CSL/QSL)',
          labelEn: 'Top Asia (J1/K1/CSL/QSL)',
          maxForeign: 5,
          strictDomestic: false,
          wageMultiplier: 1.0,
        };
      case 'THAI_LEAGUE_1':
      case 'MALAYSIA_SUPER':
      case 'A_LEAGUE':
        return {
          level: 4,
          labelId: 'Regional Atas (ASEAN/A-League)',
          labelEn: 'Upper Regional (ASEAN/A-League)',
          maxForeign: lid === 'A_LEAGUE' ? 5 : 7,
          strictDomestic: false,
          wageMultiplier: 0.85,
        };
      case 'V_LEAGUE_1':
      case 'SINGAPORE_PL':
        return {
          level: 3,
          labelId: 'Regional ASEAN',
          labelEn: 'Regional ASEAN',
          maxForeign: lid === 'V_LEAGUE_1' ? 4 : 6,
          strictDomestic: false,
          wageMultiplier: 0.72,
        };
    }
  }

  if (club.tier === 'LIGA_1') {
    return {
      level: 3,
      labelId: 'Divisi 1',
      labelEn: 'Division 1',
      maxForeign: 8,
      strictDomestic: false,
      wageMultiplier: 0.72,
    };
  }
  if (club.tier === 'LIGA_2') {
    return {
      level: 2,
      labelId: 'Divisi 2',
      labelEn: 'Division 2',
      maxForeign: 3,
      strictDomestic: false,
      wageMultiplier: 0.55,
    };
  }
  return {
    level: 1,
    labelId: 'Divisi 3',
    labelEn: 'Division 3',
    maxForeign: 0,
    strictDomestic: true,
    wageMultiplier: 0.4,
  };
}

export function getClubPrestigeLevel(club: Club): 1 | 2 | 3 | 4 | 5 | 6 {
  return getClubPrestigeProfile(club).level;
}

export function getClubForeignQuota(club: Club): { maxForeign: number; strictDomestic: boolean } {
  const profile = getClubPrestigeProfile(club);
  return {
    maxForeign: profile.maxForeign,
    strictDomestic: profile.strictDomestic,
  };
}

export function isPlayerForeignForClub(player: Player, club: Club): boolean {
  const clubCountry = club.nationId
    ? getNationById(club.nationId).nationalityLabel
    : club.country || 'Indonesia';
  return player.nationality.toLowerCase() !== clubCountry.toLowerCase();
}

export function calculateClubAwareWeeklyWage(ca: number, club: Club | null): number {
  let eurWeekly = 500;
  if (ca >= 85) {
    eurWeekly = 120_000 + Math.pow(ca - 84, 1.85) * 14_000;
  } else if (ca >= 75) {
    eurWeekly = 28_000 + Math.pow(ca - 74, 1.72) * 2_200;
  } else if (ca >= 65) {
    eurWeekly = 4_200 + Math.pow(ca - 64, 1.65) * 540;
  } else {
    eurWeekly = 550 + Math.max(0, ca - 45) * 190;
  }
  const mult = club ? getClubPrestigeProfile(club).wageMultiplier : 0.9;
  return Math.max(eurToBase(350), eurToBase(Math.round(eurWeekly * mult)));
}

export function analyzeClubSquadNeeds(
  club: Club,
  players: Record<string, Player>,
  precomputedSeniorPlayers?: Player[],
): SquadNeedProfile {
  const seniorPlayers =
    precomputedSeniorPlayers ??
    Object.values(players).filter((p) => p.clubId === club.id && !p.isAcademy);
  const sortedAll = [...seniorPlayers].sort((a, b) => b.ca - a.ca);
  const squadAvgCa =
    sortedAll.length > 0
      ? Math.round(sortedAll.reduce((s, p) => s + p.ca, 0) / sortedAll.length)
      : Math.max(45, club.reputation - 12);
  const top11 = sortedAll.slice(0, Math.min(11, sortedAll.length));
  const top11AvgCa =
    top11.length > 0
      ? Math.round(top11.reduce((s, p) => s + p.ca, 0) / top11.length)
      : squadAvgCa + 3;
  const foreignCount = seniorPlayers.filter((p) => isPlayerForeignForClub(p, club)).length;

  const categories: PositionCategory[] = ['GK', 'DEF', 'MID', 'FWD'];
  const byCategory = {} as Record<PositionCategory, CategoryNeedStat>;

  for (const cat of categories) {
    const group = seniorPlayers
      .filter((p) => getPositionCategory(p.position) === cat)
      .sort((a, b) => b.ca - a.ca);
    const desired = DESIRED_CATEGORY_COUNTS[cat];
    const starterSlots = STARTER_SLOTS_BY_CATEGORY[cat];
    const weakestStarter = group[Math.min(group.length - 1, starterSlots - 1)];
    const fallbackWeak = Math.max(40, top11AvgCa - 6);
    byCategory[cat] = {
      count: group.length,
      desired,
      deficit: Math.max(0, desired - group.length),
      weakestStarterCa: group.length >= starterSlots && weakestStarter ? weakestStarter.ca : fallbackWeak,
      bestCa: group[0]?.ca ?? fallbackWeak,
    };
  }

  const buckets: SquadPositionBucket[] = ['GK', 'CB', 'FB', 'CM_DM', 'WINGER', 'ST'];
  const byBucket = {} as Record<SquadPositionBucket, BucketNeedStat>;
  const fallbackBucketWeak = Math.max(40, top11AvgCa - 6);

  for (const bucket of buckets) {
    const group = seniorPlayers
      .filter((p) => getSquadPositionBucket(p.position) === bucket)
      .sort((a, b) => b.ca - a.ca);
    const healthyGroup = group.filter((p) => (p.injuryDays ?? 0) < 30);
    const longTermInjuredCount = group.length - healthyGroup.length;
    const cap = AI_SQUAD_POSITION_CAPS[bucket];
    const desired = DESIRED_BUCKET_COUNTS[bucket];
    const starterSlots = STARTER_SLOTS_BY_BUCKET[bucket];
    const evalGroup = healthyGroup.length > 0 ? healthyGroup : group;
    const weakestStarter = evalGroup[Math.min(evalGroup.length - 1, starterSlots - 1)];
    byBucket[bucket] = {
      count: group.length,
      cap,
      desired,
      deficit: Math.max(0, desired - healthyGroup.length),
      weakestStarterCa:
        evalGroup.length >= starterSlots && weakestStarter ? weakestStarter.ca : fallbackBucketWeak,
      longTermInjuredCount,
      healthyCount: healthyGroup.length,
    };
  }

  const totalWeeklyWages = seniorPlayers.reduce(
    (sum, p) => sum + safeNonNegMoney(p.wageWeekly ?? 0),
    0,
  );
  const rbHealthyCount = seniorPlayers.filter(
    (p) => p.position === 'RB' && (p.injuryDays ?? 0) < 30,
  ).length;
  const lbHealthyCount = seniorPlayers.filter(
    (p) => p.position === 'LB' && (p.injuryDays ?? 0) < 30,
  ).length;

  return {
    seniorCount: seniorPlayers.length,
    foreignCount,
    squadAvgCa,
    top11AvgCa,
    totalWeeklyWages,
    rbHealthyCount,
    lbHealthyCount,
    byCategory,
    byBucket,
  };
}

export interface DofIncomingBidValuation {
  verdict: 'BELOW_VALUE' | 'FAIR_VALUE' | 'ABOVE_VALUE';
  labelId: string;
  labelEn: string;
  noteId: string;
  noteEn: string;
}

export function evaluateDofIncomingBidValuation(
  offerTotal: number,
  marketValue: number,
  isLoan: boolean,
): DofIncomingBidValuation {
  const safeVal = Math.max(1, safeNonNegMoney(marketValue));
  const safeOffer = safeNonNegMoney(offerTotal);
  const ratio = isLoan ? safeOffer / Math.max(1, safeVal * 0.14) : safeOffer / safeVal;

  if (ratio < 0.9) {
    return {
      verdict: 'BELOW_VALUE',
      labelId: 'Di Bawah Nilai Pasar',
      labelEn: 'Below Value',
      noteId: isLoan
        ? 'DoF: Biaya pinjaman di bawah nilai wajar — pertimbangkan negosiasi atau tolak jika masih dibutuhkan.'
        : 'DoF: Tawaran di bawah nilai pasar — disarankan counter +15% atau tolak.',
      noteEn: isLoan
        ? 'DoF: Loan fee is below fair market rate — consider negotiating or rejecting.'
        : 'DoF: Bid is below market value — consider countering +15% or rejecting.',
    };
  }
  if (ratio <= 1.12) {
    return {
      verdict: 'FAIR_VALUE',
      labelId: 'Harga Pasar Wajar',
      labelEn: 'Fair Market Offer',
      noteId: isLoan
        ? 'DoF: Proposal pinjaman wajar untuk menit bermain & efisiensi gaji.'
        : 'DoF: Tawaran sesuai nilai pasar wajar. Keputusan akhir sepenuhnya di tangan Anda.',
      noteEn: isLoan
        ? 'DoF: Fair loan proposal for match minutes and wage relief.'
        : 'DoF: Fair market offer matching valuation. Final decision is yours.',
    };
  }
  return {
    verdict: 'ABOVE_VALUE',
    labelId: 'Di Atas Nilai Pasar',
    labelEn: 'Above Market Value',
    noteId: isLoan
      ? 'DoF: Biaya pinjaman sangat menguntungkan secara finansial bagi klub.'
      : 'DoF: Tawaran premium di atas nilai pasar — nilai jual sangat kuat jika Anda ingin melepas.',
    noteEn: isLoan
      ? 'DoF: Financially strong loan fee above typical market rate.'
      : 'DoF: Premium bid above market value — strong return if you choose to sell.',
  };
}

export function isClubTeamLeader(
  player: Player,
  club: Club | null,
  clubSeniorPlayers?: Player[],
): boolean {
  if (!club || player.isAcademy) return false;
  const captainOrder = club.captainOrder ?? [];
  if (captainOrder.slice(0, 2).includes(player.id)) return true;
  if (player.squadRole === 'StarPlayer' && (player.age ?? 24) >= 24) return true;
  if (clubSeniorPlayers && clubSeniorPlayers.length >= 6) {
    const topLeaders = [...clubSeniorPlayers]
      .sort(
        (a, b) =>
          b.ca * 1.4 + (b.attributes?.determination ?? 10) * 1.2 + Math.min(34, b.age) * 0.6 -
          (a.ca * 1.4 + (a.attributes?.determination ?? 10) * 1.2 + Math.min(34, a.age) * 0.6),
      )
      .slice(0, 3);
    if (topLeaders.some((l) => l.id === player.id)) return true;
  }
  return false;
}

export function hasWageBudgetHeadroom(
  buyer: Club,
  estimatedWeeklyWage: number,
  buyerNeeds?: SquadNeedProfile,
): boolean {
  const wageCap = safeNonNegMoney(buyer.finances?.wageBudgetWeekly ?? 0);
  if (wageCap <= 0) return true; // Legacy save fallback
  const currentWages = safeNonNegMoney(buyerNeeds?.totalWeeklyWages ?? 0);
  const projected = currentWages + safeNonNegMoney(estimatedWeeklyWage);
  // Allow a slight 6% board flexibility buffer for marquee targets, otherwise enforce cap
  return projected <= wageCap * 1.06;
}

export function getPhilosophyRoleFitScore(buyer: Club, player: Player): number {
  const style = (
    buyer.headCoach?.tacticalStyle ??
    buyer.tactics?.activePhilosophyId ??
    ''
  ).toLowerCase();
  const a = player.attributes;
  if (!a) return 0;
  if (style.includes('press') || style.includes('gegen')) {
    const score = (a.workRate + a.stamina + a.pace) / 3;
    return score >= 14 ? 10 : score >= 12 ? 4 : -4;
  }
  if (style.includes('possess') || style.includes('tiki') || style.includes('positional')) {
    const score = (a.passing + a.firstTouch + a.vision) / 3;
    return score >= 14 ? 10 : score >= 12 ? 4 : -4;
  }
  if (style.includes('counter') || style.includes('direct') || style.includes('transition')) {
    const score = (a.pace + a.acceleration + a.offTheBall) / 3;
    return score >= 14 ? 10 : score >= 12 ? 4 : -3;
  }
  if (style.includes('wing')) {
    if (player.position === 'LW' || player.position === 'RW' || player.position === 'LB' || player.position === 'RB') {
      const score = (a.crossing + a.pace + a.dribbling) / 3;
      return score >= 13 ? 9 : 2;
    }
  }
  if (style.includes('defen') || style.includes('catenaccio') || style.includes('low')) {
    const score = (a.positioning + a.tackling + a.strength) / 3;
    return score >= 13 ? 8 : 0;
  }
  return 0;
}

export function evaluatePlayerWillingness(
  player: Player,
  targetClub: Club,
  career: CareerState,
  dealType: 'PERMANENT' | 'LOAN' = 'PERMANENT',
  precomputedTargetNeeds?: SquadNeedProfile,
): PlayerWillingnessResult {
  const targetProfile = getClubPrestigeProfile(targetClub);
  const currentClub = player.clubId ? career.clubs[player.clubId] ?? null : null;
  const currentProfile = currentClub ? getClubPrestigeProfile(currentClub) : null;
  const isForeignForTarget = isPlayerForeignForClub(player, targetClub);

  if (targetProfile.strictDomestic && isForeignForTarget) {
    return {
      level: 'REJECTED',
      score: 0,
      wageMultiplier: 2.0,
      minRoleRequired: 'StarPlayer',
      reasonId: `Regulasi ${targetProfile.labelId} melarang pendaftaran pemain asing (${player.nationality}).`,
      reasonEn: `${targetProfile.labelEn} regulations prohibit registering foreign players (${player.nationality}).`,
    };
  }

  if (player.clubId === targetClub.id) {
    return {
      level: 'EAGER',
      score: 95,
      wageMultiplier: 1.0,
      minRoleRequired: player.squadRole ?? 'SquadPlayer',
      reasonId: 'Pemain sudah terikat di klub Anda.',
      reasonEn: 'Player is already contracted to your club.',
    };
  }

  const isFreeAgent = !currentClub;
  const targetLevel = targetProfile.level;
  const currentLevel = currentProfile ? currentProfile.level : 0;
  const levelDelta = isFreeAgent ? 0 : targetLevel - currentLevel;
  const repDelta = isFreeAgent
    ? targetClub.reputation - (player.ca + 4)
    : targetClub.reputation - currentClub.reputation;

  if (!isFreeAgent && dealType === 'PERMANENT') {
    if (currentLevel >= 5 && targetLevel <= 2 && player.ca >= 66) {
      return {
        level: 'REJECTED',
        score: 6,
        wageMultiplier: 1.8,
        minRoleRequired: 'StarPlayer',
        reasonId: `${player.name} menolak turun ke ${targetProfile.labelId}; level kompetisi jauh di bawah ambisinya.`,
        reasonEn: `${player.name} refuses to drop to ${targetProfile.labelEn}; the league level is far below their ambition.`,
      };
    }

    if (
      currentLevel >= 5 &&
      targetLevel <= 3 &&
      player.ca >= 78 &&
      !(player.age >= 35 && player.transferListed)
    ) {
      return {
        level: 'REJECTED',
        score: 10,
        wageMultiplier: 1.75,
        minRoleRequired: 'StarPlayer',
        reasonId: `Agen ${player.name} menutup negosiasi — bintang kaliber elit ini hanya membidik klub papan atas Eropa atau Asia.`,
        reasonEn: `${player.name}'s agent shut down talks — this elite star only considers top European or Asian clubs.`,
      };
    }

    if (
      levelDelta <= -2 &&
      !(player.transferListed && (player.age >= 33 || player.ca <= 61))
    ) {
      return {
        level: 'REJECTED',
        score: 14,
        wageMultiplier: 1.65,
        minRoleRequired: 'StarPlayer',
        reasonId: `${player.name} tidak tertarik turun dua level dari ${currentProfile?.labelId} ke ${targetProfile.labelId}.`,
        reasonEn: `${player.name} is unwilling to drop two tiers from ${currentProfile?.labelEn} to ${targetProfile.labelEn}.`,
      };
    }

    if (
      currentLevel >= 3 &&
      targetLevel === 2 &&
      player.ca >= 71 &&
      !player.transferListed &&
      player.age < 34
    ) {
      return {
        level: 'REJECTED',
        score: 18,
        wageMultiplier: 1.55,
        minRoleRequired: 'StarPlayer',
        reasonId: `${player.name} masih berstatus pilar ${currentProfile?.labelId} dan enggan turun ke ${targetProfile.labelId}.`,
        reasonEn: `${player.name} remains a key ${currentProfile?.labelEn} player and declines dropping to ${targetProfile.labelEn}.`,
      };
    }
  }

  if (isFreeAgent) {
    const isExperiencedVet = player.age >= 35;
    const isLatePrimeVet = player.age >= 32 && player.age < 35;
    if (targetLevel === 1 && player.ca >= (isExperiencedVet ? 74 : isLatePrimeVet ? 70 : 66)) {
      return {
        level: 'REJECTED',
        score: 15,
        wageMultiplier: 1.55,
        minRoleRequired: 'StarPlayer',
        reasonId: `Meski berstatus bebas transfer, ${player.name} (CA ${player.ca}) mengincar kompetisi dengan reputasi lebih tinggi.`,
        reasonEn: `Even as a free agent, ${player.name} (CA ${player.ca}) is holding out for a higher-reputation division.`,
      };
    }
    if (targetLevel === 2 && player.ca >= 74 && player.age < 33) {
      return {
        level: 'REJECTED',
        score: 18,
        wageMultiplier: 1.5,
        minRoleRequired: 'StarPlayer',
        reasonId: `${player.name} (CA ${player.ca}) menilai level ${targetProfile.labelId} belum sepadan dengan kalibernya saat ini.`,
        reasonEn: `${player.name} (CA ${player.ca}) feels ${targetProfile.labelEn} does not match their current playing caliber.`,
      };
    }
  }

  if (dealType === 'LOAN' && !isFreeAgent) {
    if (levelDelta <= -2 && !(player.loanListed && player.age <= 21 && player.ca <= 68)) {
      return {
        level: 'REJECTED',
        score: 16,
        wageMultiplier: 1.4,
        minRoleRequired: 'RegularStarter',
        reasonId: `${player.name} menilai peminjaman ke ${targetProfile.labelId} terlalu jauh di bawah level kompetitifnya.`,
        reasonEn: `${player.name} feels a loan to ${targetProfile.labelEn} is too far below their competitive level.`,
      };
    }
  }

  let score = 58;

  if (isFreeAgent) {
    score += player.age >= 35 ? 24 : player.age >= 32 ? 21 : 18;
    const ageRepRelief =
      player.age >= 38 ? 11 : player.age >= 35 ? 7 : player.age >= 33 ? 4 : 0;
    const expectedRep = player.ca + 2 - ageRepRelief;
    score += Math.max(-24, Math.min(22, (targetClub.reputation - expectedRep) * 1.35));
    if (!isForeignForTarget) score += 8;
  } else {
    if (levelDelta >= 2) score += 26;
    else if (levelDelta === 1) score += 16;
    else if (levelDelta === 0) score += 4;
    else if (levelDelta === -1) score -= dealType === 'LOAN' ? 6 : 20;
    else score -= dealType === 'LOAN' ? 18 : 38;

    score += Math.max(-22, Math.min(22, repDelta * 1.15));

    if (player.transferListed) score += 16;
    if (player.loanListed && dealType === 'LOAN') score += 20;
    if (player.contractYears <= 1) score += 9;
    if (player.morale < 55) score += 10;
    if (player.squadRole === 'ImpactSub' || player.squadRole === 'Prospect') score += 10;
    if (player.squadRole === 'StarPlayer' && levelDelta <= 0 && !player.transferListed) score -= 10;
    if (player.age >= 33 && levelDelta === -1) score += 9;
    if (player.age <= 22 && dealType === 'LOAN' && levelDelta >= -1) score += 10;
  }

  // Domestic home-country comfort bonus
  if (!isForeignForTarget) {
    score += 6;
  }

  const targetNeeds = precomputedTargetNeeds ?? analyzeClubSquadNeeds(targetClub, career.players);
  const caGapVsTop11 = player.ca - targetNeeds.top11AvgCa;
  if (caGapVsTop11 >= 9 && !isFreeAgent && levelDelta <= 0) {
    score -= (caGapVsTop11 - 8) * 3;
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  if (score >= 76) {
    const vetWageDiscount = isFreeAgent ? (player.age >= 36 ? 0.84 : player.age >= 33 ? 0.9 : 0.94) : 0.96;
    return {
      level: 'EAGER',
      score,
      wageMultiplier: vetWageDiscount,
      minRoleRequired: caGapVsTop11 >= 4 ? 'ImportantPlayer' : 'RegularStarter',
      reasonId: isFreeAgent && player.age >= 33
        ? `${player.name} bersedia melunakkan tuntutan gaji demi menit bermain reguler bersama ${targetClub.name}.`
        : levelDelta >= 1
        ? `${player.name} sangat antusias naik kasta dan bergabung ke ${targetClub.name}.`
        : `${player.name} sangat tertarik dengan proyek ${targetClub.name}.`,
      reasonEn: isFreeAgent && player.age >= 33
        ? `${player.name} is willing to soften wage demands for regular football with ${targetClub.name}.`
        : levelDelta >= 1
        ? `${player.name} is eager to step up and join ${targetClub.name}.`
        : `${player.name} is very keen on the project at ${targetClub.name}.`,
    };
  }

  if (score >= 56) {
    return {
      level: 'INTERESTED',
      score,
      wageMultiplier: 1.04,
      minRoleRequired: caGapVsTop11 >= 4 ? 'ImportantPlayer' : 'RegularStarter',
      reasonId: `${player.name} terbuka mendengarkan tawaran kontrak yang kompetitif dari ${targetClub.name}.`,
      reasonEn: `${player.name} is open to hearing a competitive contract offer from ${targetClub.name}.`,
    };
  }

  if (score >= 40) {
    return {
      level: 'HESITANT',
      score,
      wageMultiplier: 1.18,
      minRoleRequired: caGapVsTop11 >= 2 ? 'StarPlayer' : 'ImportantPlayer',
      reasonId: `${player.name} masih ragu pindah; butuh tawaran gaji lebih tinggi & jaminan peran utama.`,
      reasonEn: `${player.name} is hesitant to move; requires higher wages and a guaranteed key squad role.`,
    };
  }

  if (score >= 26) {
    return {
      level: 'UNLIKELY',
      score,
      wageMultiplier: 1.32,
      minRoleRequired: 'StarPlayer',
      reasonId: `${player.name} cenderung bertahan; hanya bisa dibujuk lewat tawaran finansial istimewa & status bintang utama.`,
      reasonEn: `${player.name} prefers to stay; can only be convinced with an exceptional wage package and Star Player status.`,
    };
  }

  return {
    level: 'REJECTED',
    score,
    wageMultiplier: 1.6,
    minRoleRequired: 'StarPlayer',
    reasonId: `${player.name} menolak pendekatan ${targetClub.name} karena perbedaan ambisi & level kompetisi.`,
    reasonEn: `${player.name} declined ${targetClub.name}'s approach due to ambition and competition level differences.`,
  };
}

export function isPlayerTransferOrLoanLocked(
  player: Player,
  career?: CareerState,
): boolean {
  if (
    player.isLoanedOut === true ||
    player.transferLockedUntilWindowEnd === true ||
    player.loanDecisionStatus === 'AWAITING_PLAYER_CHOICE' ||
    Boolean(player.activeLoanId) ||
    Boolean(player.loanedFromClubId)
  ) {
    return true;
  }
  if (career?.activeLoans?.some((l) => l.status === 'ACTIVE' && l.playerId === player.id)) {
    return true;
  }
  return false;
}

export function canExecutePlayerDeal(
  player: Player | undefined,
  expectedSellingClubId: string | null,
  career: CareerState,
): boolean {
  if (!player) return false;
  if (player.clubId !== expectedSellingClubId) return false;
  if (isPlayerTransferOrLoanLocked(player, career)) return false;
  return true;
}

export function isPlayerEligibleForDirectLoan(
  player: Player,
  userClubId: string,
  career: CareerState,
): boolean {
  if (player.clubId !== userClubId || player.isTrialist) return false;
  return !isPlayerTransferOrLoanLocked(player, career);
}

/**
 * Atomically purges/rejects all competing pending transfer/loan offers,
 * deadline-day offers, and stale offer inbox cards for a player the exact instant
 * a transfer or loan deal is finalized.
 */
export function purgeCompetingOffersForPlayer(
  career: CareerState,
  playerId: string,
  acceptedOfferId?: string,
): void {
  const purgedOfferIds = new Set<string>();

  if (career.incomingOffers && career.incomingOffers.length > 0) {
    career.incomingOffers = career.incomingOffers.filter((o) => {
      if (o.playerId !== playerId) return true;
      if (acceptedOfferId && o.id === acceptedOfferId) {
        o.status = 'ACCEPTED';
        return true;
      }
      if (o.status === 'PENDING') {
        purgedOfferIds.add(o.id);
        return false;
      }
      return true;
    });
  }

  if (career.deadlineDayOffers && career.deadlineDayOffers.length > 0) {
    career.deadlineDayOffers = career.deadlineDayOffers.filter(
      (o) => o.playerId !== playerId || Boolean(o.resolved),
    );
  }

  if (career.inbox && career.inbox.length > 0) {
    career.inbox = career.inbox.filter((msg) => {
      if (msg.category !== 'Transfer') return true;
      for (const pid of purgedOfferIds) {
        if (msg.id.includes(pid)) return false;
      }
      if (msg.id.startsWith(`msg_otc_${playerId}_`)) return false;
      if (msg.relatedPlayerId === playerId && msg.id.startsWith('msg_offer_')) return false;
      return true;
    });
  }
}

export function isRealisticAITransferTarget(
  buyer: Club,
  target: Player,
  career: CareerState,
  buyerNeeds: SquadNeedProfile,
  options?: { isLoan?: boolean; allowListedBypass?: boolean },
): boolean {
  if (target.isAcademy) return false;
  if (target.clubId === buyer.id) return false;
  if (isPlayerTransferOrLoanLocked(target, career)) return false;

  const isLoan = options?.isLoan ?? false;
  const buyerProfile = getClubPrestigeProfile(buyer);
  const sellerClub = target.clubId ? career.clubs[target.clubId] ?? null : null;
  const sellerLevel = sellerClub ? getClubPrestigeLevel(sellerClub) : 0;
  const isForeign = isPlayerForeignForClub(target, buyer);

  if (buyerProfile.strictDomestic && isForeign) return false;
  if (isForeign && buyerNeeds.foreignCount >= buyerProfile.maxForeign) return false;

  const cat = getPositionCategory(target.position);
  const posNeed = buyerNeeds.byCategory[cat];
  const bucket = getSquadPositionBucket(target.position);
  const bucketNeed = buyerNeeds.byBucket[bucket];

  // Strict AI Squad Position Cap: max 3 GK, 5 CB, 4 FB, 6 CM/DM, 4 Wingers, 4 ST
  if (bucketNeed.count >= bucketNeed.cap) return false;
  // Hard senior squad cap (25-28): prevent AI clubs from signing when senior squad already has >= 27 players
  if (buyerNeeds.seniorCount >= 27) return false;
  if (buyerNeeds.seniorCount >= 26 && posNeed.deficit === 0 && bucketNeed.deficit === 0) return false;

  const safeTransferBudget = safeNonNegMoney(buyer.finances?.transferBudget ?? 0);
  const safeMarketValue = safeNonNegMoney(target.marketValue ?? 0);
  if (target.clubId && !isLoan) {
    if (safeMarketValue > safeTransferBudget * 0.82) return false;
  }

  // Verify buyer genuinely has wage-budget headroom (loan covers ~55% wage share)
  const expectedWeeklyWage = isLoan
    ? Math.round(calculateClubAwareWeeklyWage(target.ca, buyer) * 0.55)
    : calculateClubAwareWeeklyWage(target.ca, buyer);
  if (!hasWageBudgetHeadroom(buyer, expectedWeeklyWage, buyerNeeds)) {
    return false;
  }

  // Lower-tier AI clubs should not submit unrealistic permanent bids for top-club stars
  if (!isLoan && sellerClub && buyerProfile.level < sellerLevel && !target.transferListed) {
    const isTopClubStar = target.ca >= buyerNeeds.top11AvgCa + 5 || target.squadRole === 'StarPlayer';
    if (isTopClubStar) return false;
  }

  const isStandoutYouth = target.age <= 22 && target.dynamicPa >= buyerNeeds.top11AvgCa + 3;
  const isGenerationalProdigy = target.age <= 21 && target.ca >= 74 && target.dynamicPa >= 86;

  if (buyerProfile.level === 6) {
    if (sellerLevel <= 1) return false;
    if (sellerLevel === 2 && !isGenerationalProdigy) return false;
    const minCa = isForeign
      ? Math.max(74, buyerNeeds.top11AvgCa - 4)
      : Math.max(70, buyerNeeds.squadAvgCa - 4);
    if (target.ca < minCa && !isGenerationalProdigy) return false;
  } else if (buyerProfile.level === 5) {
    if (sellerLevel === 1) return false;
    const minCa = isForeign
      ? Math.max(70, buyerNeeds.top11AvgCa - 4)
      : Math.max(66, buyerNeeds.squadAvgCa - 4);
    if (target.ca < minCa && !isStandoutYouth) return false;
  } else if (buyerProfile.level === 4) {
    const minCa = isForeign
      ? Math.max(66, buyerNeeds.top11AvgCa - 4)
      : Math.max(62, buyerNeeds.squadAvgCa - 5);
    if (target.ca < minCa && !isStandoutYouth) return false;
  } else if (buyerProfile.level === 3) {
    const minCa = isForeign
      ? Math.max(64, buyerNeeds.top11AvgCa - 3)
      : Math.max(58, buyerNeeds.squadAvgCa - 5);
    if (target.ca < minCa && !isStandoutYouth) return false;
  } else if (buyerProfile.level === 2) {
    if (sellerLevel >= 4 && !target.transferListed && !isLoan) return false;
    if (target.ca < 50 || target.ca > (isLoan ? 75 : 71)) return false;
  } else {
    if (sellerLevel >= 3 && !isLoan && !target.transferListed) return false;
    if (target.ca < 44 || target.ca > (isLoan ? 68 : 63)) return false;
  }

  const effectiveWeakestCa = Math.min(posNeed.weakestStarterCa, bucketNeed.weakestStarterCa);
  const specificSideDeficit =
    (target.position === 'RB' && (buyerNeeds.rbHealthyCount ?? 2) < 2) ||
    (target.position === 'LB' && (buyerNeeds.lbHealthyCount ?? 2) < 2);
  const hasLongTermInjuryGap = (bucketNeed.longTermInjuredCount ?? 0) > 0;
  const fillsDeficit =
    (bucketNeed.deficit > 0 || posNeed.deficit > 0 || specificSideDeficit || hasLongTermInjuryGap) &&
    target.ca >= effectiveWeakestCa - 4;
  const philFitBonus = getPhilosophyRoleFitScore(buyer, target);
  const upgradesStarter = target.ca >= effectiveWeakestCa + (philFitBonus >= 6 ? 1 : 2);
  const highUpsideProspect =
    target.age <= 21 &&
    target.dynamicPa >= buyerNeeds.top11AvgCa + 3 &&
    target.ca >= effectiveWeakestCa - 6;
  const listedValueFit =
    (options?.allowListedBypass ?? true) &&
    (target.transferListed || (isLoan && target.loanListed)) &&
    target.ca >= buyerNeeds.squadAvgCa - 2;

  if (!fillsDeficit && !upgradesStarter && !highUpsideProspect && !listedValueFit) {
    return false;
  }

  const willingness = evaluatePlayerWillingness(
    target,
    buyer,
    career,
    isLoan ? 'LOAN' : 'PERMANENT',
    buyerNeeds,
  );
  if (willingness.level === 'REJECTED') return false;
  if (willingness.level === 'UNLIKELY' && buyer.id !== career.userClubId) return false;

  return true;
}

export function scoreAITransferTarget(
  buyer: Club,
  target: Player,
  career: CareerState,
  buyerNeeds: SquadNeedProfile,
): number {
  const cat = getPositionCategory(target.position);
  const posNeed = buyerNeeds.byCategory[cat];
  const bucket = getSquadPositionBucket(target.position);
  const bucketNeed = buyerNeeds.byBucket[bucket];
  const sellerClub = target.clubId ? career.clubs[target.clubId] ?? null : null;
  const isForeign = isPlayerForeignForClub(target, buyer);

  let score = 20;

  // Strongly prioritize genuine squad weaknesses & long-term injury gaps by granular position bucket
  if (bucketNeed.deficit > 0) {
    score += 22 + Math.min(16, bucketNeed.deficit * 7);
  } else if (bucketNeed.count >= bucketNeed.cap - 1) {
    score -= 14;
  }

  if ((bucketNeed.longTermInjuredCount ?? 0) > 0) {
    score += 18;
  }
  if (
    (target.position === 'RB' && (buyerNeeds.rbHealthyCount ?? 2) < 2) ||
    (target.position === 'LB' && (buyerNeeds.lbHealthyCount ?? 2) < 2)
  ) {
    score += 14;
  }

  if (posNeed.deficit > 0) {
    score += 14 + Math.min(12, posNeed.deficit * 5);
  }

  const effectiveWeakestCa = Math.min(posNeed.weakestStarterCa, bucketNeed.weakestStarterCa);
  const caUpgrade = target.ca - effectiveWeakestCa;
  if (caUpgrade > 0) {
    score += Math.min(28, caUpgrade * 4.5);
  } else {
    score += Math.max(-10, caUpgrade * 1.5);
  }

  // AI Manager philosophy alignment bonus
  score += getPhilosophyRoleFitScore(buyer, target);

  if (!isForeign) {
    score += 14;
  }

  if (sellerClub) {
    if (buyer.worldLeagueId && sellerClub.worldLeagueId === buyer.worldLeagueId) {
      score += 18;
    } else if (buyer.nationId && sellerClub.nationId === buyer.nationId) {
      score += 14;
    } else if (buyer.confederation && sellerClub.confederation === buyer.confederation) {
      score += 10;
    } else if (buyer.region === sellerClub.region) {
      score += 8;
    }
  } else {
    score += 10;
  }

  if (target.age <= 22 && target.dynamicPa >= buyerNeeds.top11AvgCa + 3) {
    score += Math.min(16, (target.dynamicPa - buyerNeeds.top11AvgCa) * 1.8);
  }

  if (target.transferListed || target.loanListed) score += 14;
  if (target.contractYears <= 1 && target.clubId) score += 7;

  const safeBudget = safeNonNegMoney(buyer.finances.transferBudget);
  const safeVal = safeNonNegMoney(target.marketValue);
  if (target.clubId && safeBudget > 0) {
    const budgetRatio = safeVal / safeBudget;
    if (budgetRatio > 0.6) score -= 8;
  }

  return Math.max(1, Math.round(score));
}

export function pickWeightedTransferCandidate<T>(
  scored: Array<{ item: T; score: number }>,
  topK = 12,
): T | null {
  if (scored.length === 0) return null;
  const sorted = [...scored].sort((a, b) => b.score - a.score).slice(0, topK);
  const weights = sorted.map((entry) => Math.max(1, entry.score * entry.score));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < sorted.length; i++) {
    r -= weights[i];
    if (r <= 0) return sorted[i].item;
  }
  return sorted[0].item;
}

// ============================================================================
// Consolidated from transfer30Engine.ts
// ============================================================================

export interface CreateLoanParams {
  playerId: string;
  fromClubId: string;
  toClubId: string;
  monthlyLoanFee: number;
  wageSplitPct: number;
  optionToBuyFee: number;
  isMandatoryBuy: boolean;
  mandatoryAppsThreshold: number;
  canRecall: boolean;
}

export function createLoanAgreementRecord(
  career: CareerState,
  params: CreateLoanParams,
): ActiveLoanAgreement {
  const player = career.players[params.playerId];
  return {
    id: `loan_${params.playerId}_s${career.season}_${Date.now()}`,
    playerId: params.playerId,
    playerName: player?.name ?? 'Player',
    fromClubId: params.fromClubId,
    toClubId: params.toClubId,
    startDate: career.currentDate,
    endSeason: career.season,
    monthlyLoanFee: Math.max(0, Math.round(params.monthlyLoanFee)),
    wageSplitPct: clamp(Math.round(params.wageSplitPct), 0, 100),
    optionToBuyFee: Math.max(0, Math.round(params.optionToBuyFee)),
    isMandatoryBuy: params.isMandatoryBuy && params.optionToBuyFee > 0,
    mandatoryAppsThreshold: Math.max(5, params.mandatoryAppsThreshold || 15),
    appearancesOnLoan: 0,
    canRecall: params.canRecall,
    status: 'ACTIVE',
  };
}

/**
 * Deduplicates activeLoans so at most ONE ACTIVE loan record exists per playerId.
 * When `players` is provided, also validates that ACTIVE loans correspond to a player
 * still genuinely loaned out (`isLoanedOut` / `loanedFromClubId`) at `loan.toClubId`.
 */
export function deduplicateActiveLoans(
  loans: ActiveLoanAgreement[] | undefined,
  players?: Record<string, Player>,
): ActiveLoanAgreement[] {
  if (!Array.isArray(loans) || loans.length === 0) return [];

  // Prefer the record referenced by player.activeLoanId if duplicates exist for the same playerId
  const preferredActiveByPlayer = new Map<string, ActiveLoanAgreement>();
  const historicalById = new Map<string, ActiveLoanAgreement>();

  for (const loan of loans) {
    if (!loan || !loan.playerId) continue;
    if (loan.status !== 'ACTIVE') {
      if (loan.id && !historicalById.has(loan.id)) {
        historicalById.set(loan.id, loan);
      }
      continue;
    }

    if (players) {
      const p = players[loan.playerId];
      if (!p) continue;
      const isMarkedLoaned = Boolean(p.isLoanedOut) || Boolean(p.loanedFromClubId);
      // Drop ghost active loan entries for players no longer loaned out or already back at parent club
      if (!isMarkedLoaned || (p.clubId !== loan.toClubId && p.clubId === loan.fromClubId)) {
        continue;
      }
    }

    const existing = preferredActiveByPlayer.get(loan.playerId);
    if (!existing) {
      preferredActiveByPlayer.set(loan.playerId, loan);
    } else if (players) {
      const p = players[loan.playerId];
      if (p?.activeLoanId && loan.id === p.activeLoanId && existing.id !== p.activeLoanId) {
        preferredActiveByPlayer.set(loan.playerId, loan);
      }
    }
  }

  return [...preferredActiveByPlayer.values(), ...historicalById.values()];
}

/**
 * Idempotent loan insertion: never pushes a new ACTIVE loan record if an ACTIVE
 * entry for `newLoan.playerId` already exists.
 */
export function upsertActiveLoan(
  existingLoans: ActiveLoanAgreement[] | undefined,
  newLoan: ActiveLoanAgreement,
): ActiveLoanAgreement[] {
  const base = existingLoans ?? [];
  if (base.some((l) => l.status === 'ACTIVE' && l.playerId === newLoan.playerId)) {
    return deduplicateActiveLoans(base);
  }
  return deduplicateActiveLoans([newLoan, ...base]);
}

/**
 * Mengaktifkan Opsi Beli Permanen pada pemain yang sedang dipinjam masuk ke klub user.
 */
export function activateLoanBuyOption(
  career: CareerState,
  loanId: string,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const loans = career.activeLoans ?? [];
  const loan = loans.find((l) => l.id === loanId && l.status === 'ACTIVE');
  if (!loan) {
    return { career, ok: false, messageId: 'Kontrak pinjaman tidak ditemukan.', messageEn: 'Loan agreement not found.' };
  }
  if (loan.toClubId !== career.userClubId) {
    return { career, ok: false, messageId: 'Hanya klub peminjam yang dapat menebus opsi beli.', messageEn: 'Only the borrowing club can trigger the buy option.' };
  }
  if (loan.optionToBuyFee <= 0) {
    return { career, ok: false, messageId: 'Pinjaman ini tidak memiliki klausul opsi beli.', messageEn: 'This loan does not include a buy option.' };
  }

  const userClub = career.clubs[career.userClubId];
  const parentClub = career.clubs[loan.fromClubId];
  const player = career.players[loan.playerId];
  if (!userClub || !player) {
    return { career, ok: false, messageId: 'Data pemain tidak valid.', messageEn: 'Invalid player data.' };
  }

  const safeBuyFee = safeNonNegMoney(loan.optionToBuyFee);
  const safeUserTransferBudget = safeNonNegMoney(userClub.finances.transferBudget);
  if (safeUserTransferBudget < safeBuyFee) {
    return {
      career,
      ok: false,
      messageId: 'Anggaran transfer belum mencukupi untuk menebus opsi beli.',
      messageEn: 'Transfer budget is insufficient to exercise the option to buy.',
    };
  }

  const updatedUserClub: Club = {
    ...userClub,
    finances: {
      ...userClub.finances,
      transferBudget: safeNonNegMoney(safeUserTransferBudget - safeBuyFee),
      balance: safeSignedMoney(userClub.finances.balance - safeBuyFee),
      ledger: [
        {
          id: `led_loanbuy_${loan.id}`,
          date: career.currentDate,
          category: 'TransferOut' as const,
          descriptionId: `Aktifkan Opsi Beli Permanen: ${player.name}`,
          descriptionEn: `Loan Option-to-Buy Exercised: ${player.name}`,
          amount: -safeBuyFee,
        },
        ...userClub.finances.ledger,
      ].slice(0, 60),
    },
  };
  sanitizeClubFinances(updatedUserClub);

  const nextClubs: Record<string, Club> = {
    ...career.clubs,
    [userClub.id]: updatedUserClub,
  };

  if (parentClub) {
    const updatedParent: Club = {
      ...parentClub,
      finances: {
        ...parentClub.finances,
        balance: safeSignedMoney(parentClub.finances.balance + safeBuyFee),
        transferBudget: safeNonNegMoney(parentClub.finances.transferBudget + Math.round(safeBuyFee * 0.7)),
      },
    };
    sanitizeClubFinances(updatedParent);
    nextClubs[parentClub.id] = updatedParent;
  }

  const updatedPlayer: Player = {
    ...player,
    clubId: userClub.id,
    shirtNumber: assignUniqueShirtNumber(career.players, userClub.id, player.position, player.shirtNumber, player.id),
    loanedFromClubId: null,
    activeLoanId: null,
    isLoanedOut: false,
    transferLockedUntilWindowEnd: true,
    contractYears: 3,
    isForeign: isPlayerForeignForClub(player, userClub),
    morale: clamp(player.morale + 10, 0, 100),
  };

  return {
    ok: true,
    messageId: `RESMI! Opsi beli ${player.name} ditebus permanen.`,
    messageEn: `OFFICIAL! ${player.name}'s permanent buy option has been exercised.`,
    career: {
      ...career,
      clubs: nextClubs,
      players: { ...career.players, [player.id]: updatedPlayer },
      activeLoans: loans.map((l) =>
        l.id === loanId || (l.status === 'ACTIVE' && l.playerId === player.id)
          ? { ...l, status: 'BOUGHT' as const }
          : l,
      ),
      transferFeed: [
        {
          id: `tf_loanbuy_${loan.id}`,
          date: career.currentDate,
          type: 'Completed' as const,
          playerId: player.id,
          playerName: player.name,
          playerPosition: player.position,
          fromClubName: parentClub?.name ?? 'Klub Asal',
          toClubName: userClub.name,
          fee: safeBuyFee,
          noteId: 'Opsi Beli Pinjaman Diaktifkan',
          noteEn: 'Loan Option-to-Buy Activated',
        },
        ...career.transferFeed,
      ].slice(0, 100),
    },
  };
}

/**
 * Menarik kembali pemain yang sedang dipinjamkan keluar ke klub lain.
 * Diizinkan saat bursa transfer buka atau menit bermain pinjaman < 20% (di luar transfer lock).
 */
export function recallLoanedOutPlayer(
  career: CareerState,
  loanId: string,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const loans = career.activeLoans ?? [];
  const loan = loans.find((l) => l.id === loanId && l.status === 'ACTIVE');
  if (!loan || loan.fromClubId !== career.userClubId) {
    return { career, ok: false, messageId: 'Pinjaman keluar tidak ditemukan.', messageEn: 'Outgoing loan not found.' };
  }

  const player = career.players[loan.playerId];
  const userClub = career.clubs[career.userClubId];
  if (!player || !userClub) {
    return { career, ok: false, messageId: 'Pemain tidak ditemukan.', messageEn: 'Player not found.' };
  }

  const eligibility = getLoanRecallEligibility(career, player);
  if (!eligibility || !eligibility.allowed) {
    return {
      career,
      ok: false,
      messageId: eligibility?.reasonId ?? 'Pemain belum dapat ditarik kembali saat ini.',
      messageEn: eligibility?.reasonEn ?? 'Player cannot be recalled from loan right now.',
    };
  }

  const borrowClub = career.clubs[loan.toClubId];
  const nextClubs: Record<string, Club> = { ...career.clubs };
  if (borrowClub) {
    nextClubs[borrowClub.id] = {
      ...borrowClub,
      tactics: {
        ...borrowClub.tactics,
        slots: borrowClub.tactics.slots.map((s) => (s.playerId === player.id ? { ...s, playerId: null } : s)),
        benchIds: borrowClub.tactics.benchIds.filter((id) => id !== player.id),
      },
    };
  }

  const assignedNumber = assignUniqueShirtNumber(
    career.players,
    userClub.id,
    player.position,
    player.shirtNumber,
    player.id,
  );

  return {
    ok: true,
    messageId: `${player.name} berhasil ditarik kembali ke skuad ${userClub.name} (#${assignedNumber}).`,
    messageEn: `${player.name} has been recalled to ${userClub.name} (#${assignedNumber}).`,
    career: {
      ...career,
      clubs: nextClubs,
      players: {
        ...career.players,
        [player.id]: {
          ...player,
          clubId: userClub.id,
          shirtNumber: assignedNumber,
          loanedFromClubId: null,
          activeLoanId: null,
          isLoanedOut: false,
          transferLockedUntilWindowEnd: false,
          isForeign: isPlayerForeignForClub(player, userClub),
        },
      },
      activeLoans: loans.map((l) =>
        l.id === loanId || (l.status === 'ACTIVE' && l.playerId === player.id)
          ? { ...l, status: 'RECALLED' as const }
          : l,
      ),
      transferFeed: [
        {
          id: `tf_recall_${loan.id}_${Date.now()}`,
          date: career.currentDate,
          type: 'Loan' as const,
          playerId: player.id,
          playerName: player.name,
          playerPosition: player.position,
          fromClubName: borrowClub?.name ?? 'Klub Peminjam',
          toClubName: userClub.name,
          fee: 0,
          noteId: 'Ditarik Kembali dari Pinjaman',
          noteEn: 'Recalled from Loan',
        },
        ...career.transferFeed,
      ].slice(0, 100),
    },
  };
}

/**
 * Mengakhiri pinjaman masuk (Terminate Loan) dan memulangkan pemain ke klub induknya.
 * Diizinkan saat bursa transfer buka atau jika menit bermain < 20%.
 */
export function terminateIncomingLoan(
  career: CareerState,
  loanId: string,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const loans = career.activeLoans ?? [];
  const loan = loans.find((l) => l.id === loanId && l.status === 'ACTIVE');
  if (!loan || loan.toClubId !== career.userClubId) {
    return {
      career,
      ok: false,
      messageId: 'Pinjaman masuk tidak ditemukan.',
      messageEn: 'Incoming loan agreement not found.',
    };
  }

  const player = career.players[loan.playerId];
  const userClub = career.clubs[career.userClubId];
  const parentClub = career.clubs[loan.fromClubId];
  if (!player || !userClub || !parentClub) {
    return { career, ok: false, messageId: 'Data pemain/klub tidak valid.', messageEn: 'Invalid player or club data.' };
  }

  const eligibility = getLoanRecallEligibility(career, player);
  if (!eligibility || !eligibility.allowed) {
    return {
      career,
      ok: false,
      messageId: eligibility?.reasonId ?? 'Pinjaman belum dapat diakhiri saat ini.',
      messageEn: eligibility?.reasonEn ?? 'Loan cannot be terminated right now.',
    };
  }

  const nextClubs: Record<string, Club> = {
    ...career.clubs,
    [userClub.id]: {
      ...userClub,
      tactics: {
        ...userClub.tactics,
        slots: userClub.tactics.slots.map((s) => (s.playerId === player.id ? { ...s, playerId: null } : s)),
        benchIds: userClub.tactics.benchIds.filter((id) => id !== player.id),
      },
    },
  };

  const parentShirtNumber = assignUniqueShirtNumber(
    career.players,
    parentClub.id,
    player.position,
    player.shirtNumber,
    player.id,
  );

  return {
    ok: true,
    messageId: `Pinjaman ${player.name} diakhiri. Pemain kembali ke ${parentClub.name}.`,
    messageEn: `${player.name}'s loan was terminated and the player returned to ${parentClub.name}.`,
    career: {
      ...career,
      clubs: nextClubs,
      players: {
        ...career.players,
        [player.id]: {
          ...player,
          clubId: parentClub.id,
          shirtNumber: parentShirtNumber,
          loanedFromClubId: null,
          activeLoanId: null,
          isLoanedOut: false,
          transferLockedUntilWindowEnd: false,
          isForeign: isPlayerForeignForClub(player, parentClub),
        },
      },
      activeLoans: loans.map((l) =>
        l.id === loanId || (l.status === 'ACTIVE' && l.playerId === player.id)
          ? { ...l, status: 'RECALLED' as const }
          : l,
      ),
      transferFeed: [
        {
          id: `tf_termloan_${loan.id}_${Date.now()}`,
          date: career.currentDate,
          type: 'Loan' as const,
          playerId: player.id,
          playerName: player.name,
          playerPosition: player.position,
          fromClubName: userClub.name,
          toClubName: parentClub.name,
          fee: 0,
          noteId: 'Pinjaman Diakhiri Lebih Awal',
          noteEn: 'Loan Terminated Early',
        },
        ...career.transferFeed,
      ].slice(0, 100),
    },
  };
}

/**
 * Mengirim pemain klub sendiri (termasuk pemain muda/akademi) dipinjamkan ke klub Liga 2 / Nusantara
 * demi jam terbang dan perkembangan CA/PA.
 */
export function sendOwnPlayerOutOnLoan(
  career: CareerState,
  playerId: string,
  targetClubId: string,
  wageSplitPct = 60,
  optionToBuyFee = 0,
): { career: CareerState; ok: boolean; messageId: string; messageEn: string } {
  const player = career.players[playerId];
  const userClub = career.clubs[career.userClubId];
  const destClub = career.clubs[targetClubId];
  if (
    !player ||
    !userClub ||
    !destClub ||
    destClub.id === userClub.id ||
    !canExecutePlayerDeal(player, userClub.id, career)
  ) {
    return {
      career,
      ok: false,
      messageId: 'Pemain sudah terikat kesepakatan transfer/pinjaman lain atau tidak memenuhi syarat.',
      messageEn: 'Player is already committed to another transfer/loan deal or is not eligible.',
    };
  }

  const loan = createLoanAgreementRecord(career, {
    playerId,
    fromClubId: userClub.id,
    toClubId: destClub.id,
    monthlyLoanFee: Math.round(player.marketValue * 0.015),
    wageSplitPct,
    optionToBuyFee,
    isMandatoryBuy: false,
    mandatoryAppsThreshold: 15,
    canRecall: true,
  });

  // Remove player from userClub tactics slots/bench if selected
  const cleanSlots = userClub.tactics.slots.map((s) =>
    s.playerId === playerId ? { ...s, playerId: null } : s,
  );
  const cleanBench = userClub.tactics.benchIds.filter((id) => id !== playerId);

  const nextClubs: Record<string, Club> = {
    ...career.clubs,
    [userClub.id]: {
      ...userClub,
      tactics: {
        ...userClub.tactics,
        slots: cleanSlots,
        benchIds: cleanBench,
      },
    },
  };

  // Fulfill ALLOW_LOAN_MOVE promise if active
  const nextPromises = (career.playerPromises ?? []).map((pr) =>
    pr.playerId === playerId && pr.type === 'ALLOW_LOAN_MOVE' && pr.status === 'ACTIVE'
      ? { ...pr, currentCount: pr.targetCount, status: 'KEPT' as const }
      : pr,
  );

  const nextCareer: CareerState = {
    ...career,
    clubs: nextClubs,
    playerPromises: nextPromises,
    incomingOffers: [...(career.incomingOffers ?? [])],
    deadlineDayOffers: [...(career.deadlineDayOffers ?? [])],
    inbox: [...career.inbox],
    players: {
      ...career.players,
      [playerId]: {
        ...player,
        clubId: destClub.id,
        shirtNumber: assignUniqueShirtNumber(career.players, destClub.id, player.position, player.shirtNumber, playerId),
        isAcademy: false,
        loanedFromClubId: userClub.id,
        activeLoanId: loan.id,
        isLoanedOut: true,
        transferLockedUntilWindowEnd: true,
        loanDecisionStatus: 'NONE',
        transferListed: false,
        loanListed: false,
        morale: clamp(player.morale + 8, 0, 100),
      },
    },
    activeLoans: upsertActiveLoan(career.activeLoans, loan),
    transferFeed: [
      {
        id: `tf_loanout_${loan.id}`,
        date: career.currentDate,
        type: 'Loan' as const,
        playerId,
        playerName: player.name,
        playerPosition: player.position,
        fromClubName: userClub.name,
        toClubName: destClub.name,
        fee: loan.monthlyLoanFee,
        noteId: optionToBuyFee > 0 ? 'Pinjaman + Opsi Beli' : 'Pinjaman Pengembangan',
        noteEn: optionToBuyFee > 0 ? 'Loan + Buy Option' : 'Development Loan',
      },
      ...career.transferFeed,
    ].slice(0, 100),
  };

  // Atomically purge all competing pending offers & offer inbox notices for this player
  purgeCompetingOffersForPlayer(nextCareer, playerId);

  // Trigger -8% Team Cohesion locker-room penalty if a Team Leader was loaned out
  applyTeamLeaderDeparturePenalty(nextCareer, player, 'LOANED');

  return {
    ok: true,
    messageId: `${player.name} resmi dipinjamkan ke ${destClub.name} (porsi gaji ditanggung ${wageSplitPct}%).`,
    messageEn: `${player.name} joined ${destClub.name} on loan (${wageSplitPct}% wage contribution).`,
    career: nextCareer,
  };
}

/**
 * Settles active SELL_ON_PCT clauses safely whenever a player is sold permanently,
 * guarding against NaN percentages or negative budget/balance corruption.
 */
export function settleActiveSellOnClauses(
  career: CareerState,
  playerId: string,
  saleFee: number,
  sellingClubId: string,
): number {
  const safeSaleFee = safeNonNegMoney(saleFee);
  if (safeSaleFee <= 0 || !career.activeTransferClauses || career.activeTransferClauses.length === 0) {
    return 0;
  }

  let totalPaid = 0;
  const seller = career.clubs[sellingClubId];

  for (const cl of career.activeTransferClauses) {
    if (cl.status !== 'ACTIVE' || cl.kind !== 'SELL_ON_PCT') continue;
    if (cl.playerId !== playerId || cl.payingClubId !== sellingClubId) continue;

    const pct = clamp(Number.isFinite(cl.percentage ?? 0) ? (cl.percentage ?? 0) : 0, 0, 50);
    const remainingCap = Math.max(0, safeSaleFee - totalPaid);
    const payout = Math.min(remainingCap, safeNonNegMoney(Math.round(safeSaleFee * (pct / 100))));
    cl.status = 'PAID';

    if (payout <= 0) continue;
    totalPaid += payout;

    const receiver = career.clubs[cl.beneficiaryClubId];
    if (seller) {
      seller.finances.balance = safeSignedMoney(seller.finances.balance - payout);
      seller.finances.transferBudget = safeNonNegMoney(
        seller.finances.transferBudget - Math.round(payout * 0.75),
      );
      seller.finances.ledger.unshift({
        id: `led_sellon_out_${cl.id}`,
        date: career.currentDate,
        category: 'Bonus',
        descriptionId: `Klausul Sell-On (${pct}%): ${cl.playerName}`,
        descriptionEn: `Sell-On Clause (${pct}%): ${cl.playerName}`,
        amount: -payout,
      });
      if (seller.finances.ledger.length > 60) seller.finances.ledger.length = 60;
      sanitizeClubFinances(seller);
    }
    if (receiver) {
      receiver.finances.balance = safeSignedMoney(receiver.finances.balance + payout);
      receiver.finances.transferBudget = safeNonNegMoney(
        receiver.finances.transferBudget + Math.round(payout * 0.7),
      );
      receiver.finances.ledger.unshift({
        id: `led_sellon_in_${cl.id}`,
        date: career.currentDate,
        category: 'TransferIn',
        descriptionId: `Pendapatan Sell-On (${pct}%): ${cl.playerName}`,
        descriptionEn: `Sell-On Clause Windfall (${pct}%): ${cl.playerName}`,
        amount: payout,
      });
      if (receiver.finances.ledger.length > 60) receiver.finances.ledger.length = 60;
      sanitizeClubFinances(receiver);
    }
  }

  return totalPaid;
}

/**
 * Memeriksa dan mencairkan klausul penampilan / gol serta progres wajib beli pinjaman
 * setelah pertandingan selesai.
 */
export function evaluateActiveClausesAndLoansAfterMatch(career: CareerState): void {
  const clauses = career.activeTransferClauses;
  if (clauses && clauses.length > 0) {
    for (const cl of clauses) {
      if (cl.status !== 'ACTIVE' || cl.kind === 'SELL_ON_PCT') continue;
      const p = career.players[cl.playerId];
      if (!p) continue;
      const metric = cl.kind === 'APPEARANCE_BONUS' ? p.seasonStats.apps : p.seasonStats.goals;
      cl.progressCount = metric;
      const safePayout = safeNonNegMoney(cl.payoutAmount ?? 0);
      if (cl.thresholdCount && metric >= cl.thresholdCount && safePayout > 0) {
        cl.status = 'PAID';
        const payer = career.clubs[cl.payingClubId];
        const receiver = career.clubs[cl.beneficiaryClubId];
        if (payer) {
          payer.finances.balance = safeSignedMoney(payer.finances.balance - safePayout);
          payer.finances.ledger.unshift({
            id: `led_cl_out_${cl.id}`,
            date: career.currentDate,
            category: 'Bonus',
            descriptionId: `Klausul ${cl.kind === 'APPEARANCE_BONUS' ? 'Penampilan' : 'Gol'} ${cl.playerName}`,
            descriptionEn: `${cl.kind === 'APPEARANCE_BONUS' ? 'Appearance' : 'Goal'} Clause Paid: ${cl.playerName}`,
            amount: -safePayout,
          });
          if (payer.finances.ledger.length > 60) payer.finances.ledger.length = 60;
          sanitizeClubFinances(payer);
        }
        if (receiver) {
          receiver.finances.balance = safeSignedMoney(receiver.finances.balance + safePayout);
          receiver.finances.ledger.unshift({
            id: `led_cl_in_${cl.id}`,
            date: career.currentDate,
            category: 'TransferIn',
            descriptionId: `Pencairan Klausul ${cl.playerName}`,
            descriptionEn: `Transfer Clause Payout: ${cl.playerName}`,
            amount: safePayout,
          });
          if (receiver.finances.ledger.length > 60) receiver.finances.ledger.length = 60;
          sanitizeClubFinances(receiver);
        }
      }
    }
  }

  // Track appearances on active loans & trigger Mandatory Buy automatically
  if (career.activeLoans && career.activeLoans.length > 0) {
    career.activeLoans = deduplicateActiveLoans(career.activeLoans, career.players);
  }
  const loans = career.activeLoans;
  if (loans && loans.length > 0) {
    for (const loan of loans) {
      if (loan.status !== 'ACTIVE') continue;
      const p = career.players[loan.playerId];
      if (!p) continue;
      loan.appearancesOnLoan = p.seasonStats.apps;

      // Boost loaned-out youth development slightly
      if (loan.fromClubId === career.userClubId && p.age <= 22 && p.ca < p.dynamicPa && Math.random() < 0.08) {
        p.ca = Math.min(p.dynamicPa, p.ca + 1);
      }

      const safeOptionFee = safeNonNegMoney(loan.optionToBuyFee);
      if (loan.isMandatoryBuy && safeOptionFee > 0 && loan.appearancesOnLoan >= loan.mandatoryAppsThreshold) {
        loan.status = 'BOUGHT';
        const buyer = career.clubs[loan.toClubId];
        const seller = career.clubs[loan.fromClubId];
        if (buyer) {
          buyer.finances.balance = safeSignedMoney(buyer.finances.balance - safeOptionFee);
          buyer.finances.transferBudget = safeNonNegMoney(buyer.finances.transferBudget - safeOptionFee);
          buyer.finances.ledger.unshift({
            id: `led_mand_out_${loan.id}`,
            date: career.currentDate,
            category: 'TransferOut',
            descriptionId: `Wajib Beli Pinjaman Terpicu (${loan.mandatoryAppsThreshold} laga): ${loan.playerName}`,
            descriptionEn: `Mandatory Loan Buyout Triggered (${loan.mandatoryAppsThreshold} apps): ${loan.playerName}`,
            amount: -safeOptionFee,
          });
          if (buyer.finances.ledger.length > 60) buyer.finances.ledger.length = 60;
          sanitizeClubFinances(buyer);
        }
        if (seller) {
          seller.finances.balance = safeSignedMoney(seller.finances.balance + safeOptionFee);
          seller.finances.transferBudget = safeNonNegMoney(
            seller.finances.transferBudget + Math.round(safeOptionFee * 0.7),
          );
          seller.finances.ledger.unshift({
            id: `led_mand_in_${loan.id}`,
            date: career.currentDate,
            category: 'TransferIn',
            descriptionId: `Penjualan Wajib Beli Pinjaman: ${loan.playerName}`,
            descriptionEn: `Mandatory Loan Sale Received: ${loan.playerName}`,
            amount: safeOptionFee,
          });
          if (seller.finances.ledger.length > 60) seller.finances.ledger.length = 60;
          sanitizeClubFinances(seller);
        }
        p.loanedFromClubId = null;
        p.activeLoanId = null;
        p.isLoanedOut = false;
        p.contractYears = 3;
      }
    }
  }
}

/**
 * Menyelesaikan pemulangan semua pinjaman aktif saat pergantian musim baru.
 */
export function settleEndOfSeasonLoans(career: CareerState): void {
  if (career.activeLoans && career.activeLoans.length > 0) {
    career.activeLoans = deduplicateActiveLoans(career.activeLoans, career.players);
  }
  const loans = career.activeLoans;
  if (!loans || loans.length === 0) return;
  for (const loan of loans) {
    if (loan.status !== 'ACTIVE' || loan.endSeason > career.season) continue;
    const p = career.players[loan.playerId];
    const parent = career.clubs[loan.fromClubId];
    if (p && parent) {
      p.clubId = parent.id;
      p.shirtNumber = assignUniqueShirtNumber(career.players, parent.id, p.position, p.shirtNumber, p.id);
      p.loanedFromClubId = null;
      p.activeLoanId = null;
      p.isLoanedOut = false;
      p.transferLockedUntilWindowEnd = false;
      p.isForeign = isPlayerForeignForClub(p, parent);
    }
    loan.status = 'COMPLETED';
  }
}

/**
 * Menghasilkan Tawaran Panik Agen Menit Akhir (Discount Transfer / Emergency Loan)
 * selama Transfer Deadline Day (jam 14:00 - 22:00 WIB).
 */
export function generateDeadlineDayPanicOffers(career: CareerState, hour: number): DeadlineDayOffer[] {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return [];
  const existingIds = new Set((career.deadlineDayOffers ?? []).map((o) => o.playerId));

  const candidates = Object.values(career.players)
    .filter((p) => {
      if (!p.clubId || p.clubId === userClub.id || p.isAcademy || existingIds.has(p.id)) return false;
      const seller = career.clubs[p.clubId];
      if (!seller) return false;
      if (p.marketValue > Math.max(userClub.finances.transferBudget * 1.4, 2_500_000_000)) return false;
      return p.transferListed || p.loanListed || p.ca >= 64;
    })
    .sort((a, b) => b.ca - a.ca)
    .slice(0, 18);

  if (candidates.length === 0) return [];
  const picked = candidates[(hour * 3 + career.season) % candidates.length];
  const seller = career.clubs[picked.clubId!];
  const isEmergencyLoan = hour >= 19 || picked.loanListed || picked.marketValue > userClub.finances.transferBudget;
  const discountPct = isEmergencyLoan ? 30 : 20 + ((hour * 5) % 16);
  const fee = isEmergencyLoan
    ? Math.round(picked.marketValue * 0.08)
    : Math.round(picked.marketValue * (1 - discountPct / 100));

  const offer: DeadlineDayOffer = {
    id: `dd_offer_${hour}_${picked.id}`,
    hourPosted: hour,
    playerId: picked.id,
    playerName: picked.name,
    playerPosition: picked.position,
    clubId: seller.id,
    clubName: seller.name,
    kind: isEmergencyLoan ? 'EMERGENCY_LOAN' : 'DISCOUNT_TRANSFER',
    fee,
    discountPct,
    optionToBuyFee: isEmergencyLoan ? Math.round(picked.marketValue * 0.95) : undefined,
    wageSplitPct: isEmergencyLoan ? 55 : undefined,
    pitchId: isEmergencyLoan
      ? `Agen menawarkan pinjaman kilat ${picked.name} dari ${seller.name} (porsi gaji 55% + opsi beli diskon).`
      : `${seller.name} butuh dana segar sebelum bursa tutup! ${picked.name} dilepas dengan diskon ${discountPct}%.`,
    pitchEn: isEmergencyLoan
      ? `Agent pitches a last-minute emergency loan for ${picked.name} from ${seller.name} (55% wage split + cut-price buy option).`
      : `${seller.name} need urgent deadline-day cash! ${picked.name} is offered at a ${discountPct}% discount.`,
  };

  return [offer, ...(career.deadlineDayOffers ?? [])].slice(0, 6);
}

// ============================================================================
// Consolidated from recruitmentOverhaulEngine.ts
// ============================================================================

function seededUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// ============================================================================
// 1. DYNAMIC MARKET VALUATION & ASKING PRICE BREAKDOWN
// ============================================================================

export interface PriceFactor {
  labelId: string;
  labelEn: string;
  pctDelta: number; // e.g., +15 or -20
}

export interface DynamicPriceEstimate {
  fairValue: number;
  askingPrice: number;
  askingMin: number;
  askingMax: number;
  loanFee: number;
  isBargain: boolean;
  isRivalTax: boolean;
  factors: PriceFactor[];
}

export function computeDynamicAskingPrice(
  player: Player,
  userClub: Club,
  career: CareerState,
): DynamicPriceEstimate {
  const sellerClub = player.clubId && !player.isTrialist ? career.clubs[player.clubId] : null;
  if (!sellerClub) {
    return {
      fairValue: 0,
      askingPrice: 0,
      askingMin: 0,
      askingMax: 0,
      loanFee: 0,
      isBargain: true,
      isRivalTax: false,
      factors: [
        {
          labelId: 'Bebas Transfer (Gratis)',
          labelEn: 'Free Agent (No Transfer Fee)',
          pctDelta: -100,
        },
      ],
    };
  }

  const factors: PriceFactor[] = [];
  let mult = 1.08;

  // 1. Transfer-listed or Loan-listed discount
  if (player.transferListed) {
    mult -= 0.22;
    factors.push({
      labelId: 'Masuk Daftar Jual',
      labelEn: 'Transfer Listed',
      pctDelta: -22,
    });
  }

  // 2. Contract remaining curve (<= 1 yr reduces asking price by 35%)
  if (player.contractYears <= 1) {
    mult -= 0.35;
    factors.push({
      labelId: 'Sisa Kontrak ≤1 Tahun (-35%)',
      labelEn: 'Final Year of Contract (-35%)',
      pctDelta: -35,
    });
  } else if (player.contractYears === 2) {
    mult -= 0.08;
    factors.push({
      labelId: 'Sisa Kontrak 2 Tahun',
      labelEn: '2 Years Remaining',
      pctDelta: -8,
    });
  } else if (player.contractYears >= 4) {
    mult += 0.12;
    factors.push({
      labelId: 'Kontrak Jangka Panjang',
      labelEn: 'Long-Term Contract Protection',
      pctDelta: 12,
    });
  }

  // 3. Recent Match Form (Season Avg Rating)
  const apps = player.seasonStats?.apps ?? 0;
  const avgRat =
    player.seasonStats && player.seasonStats.ratingCount > 0
      ? player.seasonStats.ratingSum / player.seasonStats.ratingCount
      : 6.8;
  if (apps >= 5 && avgRat >= 7.35) {
    const formPct = avgRat >= 7.6 ? 20 : 12;
    mult += formPct / 100;
    factors.push({
      labelId: `Performa Panas (${avgRat.toFixed(2)})`,
      labelEn: `Hot Form (${avgRat.toFixed(2)} Avg)`,
      pctDelta: formPct,
    });
  } else if (apps >= 5 && avgRat <= 6.35) {
    mult -= 0.1;
    factors.push({
      labelId: 'Performa Menurun',
      labelEn: 'Dip in Form',
      pctDelta: -10,
    });
  }

  // 4. Wonderkid Potential Premium or Veteran Discount
  const headroom = player.dynamicPa - player.ca;
  if (player.age <= 21 && headroom >= 8) {
    const wkPct = headroom >= 14 ? 26 : 16;
    mult += wkPct / 100;
    factors.push({
      labelId: 'Premi Wonderkid U-21',
      labelEn: 'U-21 Wonderkid Premium',
      pctDelta: wkPct,
    });
  } else if (player.age >= 32) {
    mult -= 0.18;
    factors.push({
      labelId: 'Usia Senior (32+)',
      labelEn: 'Veteran Age Curve',
      pctDelta: -18,
    });
  }

  // 5. Squad Role Importance at Seller Club
  if (player.squadRole === 'StarPlayer') {
    mult += 0.16;
    factors.push({
      labelId: 'Pemain Kunci Klub Asal',
      labelEn: 'Key Star at Selling Club',
      pctDelta: 16,
    });
  } else if (player.squadRole === 'SquadPlayer' || player.squadRole === 'ImpactSub') {
    mult -= 0.08;
    factors.push({
      labelId: 'Pemain Rotasi / Pelapis',
      labelEn: 'Rotation / Fringe Role',
      pctDelta: -8,
    });
  }

  // 6. Same-League Rival Tax or Cross-Border Premium
  const sameLeague =
    sellerClub.worldLeagueId && userClub.worldLeagueId
      ? sellerClub.worldLeagueId === userClub.worldLeagueId
      : sellerClub.tier === userClub.tier && sellerClub.region === userClub.region;
  const isRivalTax =
    sameLeague &&
    Math.abs(sellerClub.reputation - userClub.reputation) <= 10 &&
    !player.transferListed;

  if (isRivalTax) {
    mult += 0.2;
    factors.push({
      labelId: 'Pajak Rival Satu Liga',
      labelEn: 'Direct League Rival Tax',
      pctDelta: 20,
    });
  } else if (
    sellerClub.nationId &&
    userClub.nationId &&
    sellerClub.nationId !== userClub.nationId
  ) {
    mult += 0.1;
    factors.push({
      labelId: 'Transfer Lintas Negara',
      labelEn: 'Cross-Border Levy',
      pctDelta: 10,
    });
  }

  const clampedMult = clamp(mult, 0.52, 1.85);
  let askingPrice = Math.max(
    50_000_000,
    Math.round((player.marketValue * clampedMult) / 25_000_000) * 25_000_000,
  );
  if (player.releaseClause > 0 && askingPrice > player.releaseClause) {
    askingPrice = player.releaseClause;
    factors.push({
      labelId: 'Dibatasi Klausul Rilis',
      labelEn: 'Capped by Release Clause',
      pctDelta: 0,
    });
  }

  const askingMin = Math.max(
    50_000_000,
    Math.round((askingPrice * 0.9) / 25_000_000) * 25_000_000,
  );
  const askingMax = Math.round((askingPrice * 1.12) / 25_000_000) * 25_000_000;
  const loanFee = computeRealisticLoanFee({
    player,
    wageSplitPct: 70,
    loanMode: 'PURE_LOAN',
  });

  return {
    fairValue: player.marketValue,
    askingPrice,
    askingMin,
    askingMax,
    loanFee,
    isBargain: askingPrice <= player.marketValue * 0.92,
    isRivalTax,
    factors,
  };
}

export type LoanMode = 'PURE_LOAN' | 'OPTIONAL_BUY' | 'MANDATORY_BUY';

export function isYouthOrRotationLoanCandidate(player: Player): boolean {
  return (
    player.loanListed ||
    player.age <= 22 ||
    player.squadRole === 'Prospect' ||
    player.squadRole === 'ImpactSub' ||
    player.squadRole === 'SquadPlayer'
  );
}

/**
 * Scales upfront loan fee realistically between 0% and 10% of player market value
 * based on wage coverage, player status (youth/rotation vs starter), and loan mode.
 * Covering 100% of wages drops upfront loan fee to 0 for youth/rotation loans.
 */
export function computeRealisticLoanFee(params: {
  player: Player;
  wageSplitPct: number;
  loanMode: LoanMode;
}): number {
  const { player, loanMode } = params;
  const wageSplitPct = clamp(Math.round(params.wageSplitPct), 20, 100);
  const marketValue = Math.max(0, player.marketValue ?? 0);
  if (marketValue <= 0) return 0;

  const isYouthOrRotation = isYouthOrRotationLoanCandidate(player);

  // Youth / rotation / loan-listed players with 100% wage coverage cost €0 upfront
  if (isYouthOrRotation && wageSplitPct >= 100) {
    return 0;
  }

  // Base fee ratio inside 0%..10% of market value, scaling down cleanly as wageSplitPct rises
  // At 20% wages: ~10% (starter) or ~6.5% (youth/rotation)
  // At 70% wages: ~5.5% (starter) or ~2.2% (youth/rotation)
  // At 100% wages: ~2.5% (starter) or 0% (youth/rotation)
  const coverageProgress = clamp((wageSplitPct - 20) / 80, 0, 1);
  let pctOfValue = isYouthOrRotation
    ? 0.065 * (1 - coverageProgress)
    : 0.1 - 0.075 * coverageProgress;

  // Mandatory buy after 15 apps lowers upfront loan fee in exchange for guaranteed transfer
  if (loanMode === 'MANDATORY_BUY') {
    pctOfValue *= 0.55;
    if (wageSplitPct >= 80 && isYouthOrRotation) return 0;
  }

  pctOfValue = clamp(pctOfValue, 0, 0.1);
  const rawFee = marketValue * pctOfValue;
  const step = marketValue >= 1_000_000_000 ? 25_000_000 : 10_000_000;
  const rounded = Math.round(rawFee / step) * step;

  // Hard cap at 10% of player market value
  const maxAllowed = Math.round((marketValue * 0.1) / step) * step;
  return clamp(rounded, 0, Math.max(0, maxAllowed));
}

export interface LoanClubProposalResult {
  accepted: boolean;
  requiredWageSplitPct: number;
  requiredLoanFee: number;
  requiredFutureFee: number;
  reasonId: string;
  reasonEn: string;
}

/**
 * Evaluates Stage 1 parent-club response for all 3 loan modes:
 * - PURE_LOAN: futureFee = 0, mandatoryBuy = false; accepted when wage share >= 50-70% and reasonable upfront loan fee is offered
 * - OPTIONAL_BUY: optional buyout fee at end of loan, zero obligation
 * - MANDATORY_BUY: guaranteed buyout after 15 apps, accepting a reduced upfront loan fee
 */
export function evaluateLoanClubProposal(params: {
  player: Player;
  sellerClubName: string;
  askingPrice: number;
  loanMode: LoanMode;
  wageSplitPct: number;
  offeredLoanFee: number;
  futureFee: number;
}): LoanClubProposalResult {
  const {
    player,
    sellerClubName,
    askingPrice,
    loanMode,
    wageSplitPct,
    offeredLoanFee,
    futureFee,
  } = params;

  const isYouthOrRotation = isYouthOrRotationLoanCandidate(player);
  const baseMinWageSplit = isYouthOrRotation
    ? 50
    : player.squadRole === 'RegularStarter'
    ? 60
    : 70;

  const requiredWageSplitPct =
    loanMode === 'MANDATORY_BUY'
      ? Math.max(40, baseMinWageSplit - 10)
      : loanMode === 'OPTIONAL_BUY' && futureFee >= askingPrice * 0.95
      ? Math.max(50, baseMinWageSplit - 10)
      : baseMinWageSplit;

  const requiredLoanFee = computeRealisticLoanFee({
    player,
    wageSplitPct: Math.max(wageSplitPct, requiredWageSplitPct),
    loanMode,
  });

  const requiredFutureFee =
    loanMode === 'PURE_LOAN'
      ? 0
      : loanMode === 'MANDATORY_BUY'
      ? Math.round((askingPrice * 0.9) / 25_000_000) * 25_000_000
      : Math.round((askingPrice * 0.85) / 25_000_000) * 25_000_000;

  const wageOk = wageSplitPct >= requiredWageSplitPct;
  const loanFeeOk =
    requiredLoanFee <= 0 || offeredLoanFee >= Math.floor(requiredLoanFee * 0.85);
  const futureFeeOk =
    loanMode === 'PURE_LOAN' || futureFee >= Math.floor(requiredFutureFee * 0.95);

  if (wageOk && loanFeeOk && futureFeeOk) {
    return {
      accepted: true,
      requiredWageSplitPct,
      requiredLoanFee,
      requiredFutureFee,
      reasonId: `${sellerClubName} menyetujui proposal pinjaman 1 musim untuk ${player.name}.`,
      reasonEn: `${sellerClubName} accepted the 1-season loan proposal for ${player.name}.`,
    };
  }

  if (!wageOk) {
    return {
      accepted: false,
      requiredWageSplitPct,
      requiredLoanFee,
      requiredFutureFee,
      reasonId: `${sellerClubName} meminta klub Anda menanggung minimal ${requiredWageSplitPct}% gaji ${player.name} agar pinjaman disetujui.`,
      reasonEn: `${sellerClubName} require at least ${requiredWageSplitPct}% wage coverage to approve ${player.name}'s loan.`,
    };
  }

  if (!loanFeeOk) {
    return {
      accepted: false,
      requiredWageSplitPct,
      requiredLoanFee,
      requiredFutureFee,
      reasonId: `${sellerClubName} menilai biaya pinjaman terlalu rendah; tingkatkan biaya pinjaman atau naikkan tanggungan gaji hingga 100%.`,
      reasonEn: `${sellerClubName} view the upfront loan fee as too low; raise the loan fee or increase wage coverage toward 100%.`,
    };
  }

  return {
    accepted: false,
    requiredWageSplitPct,
    requiredLoanFee,
    requiredFutureFee,
    reasonId:
      loanMode === 'MANDATORY_BUY'
        ? `${sellerClubName} meminta nilai Wajib Beli yang lebih dekat dengan valuasi pasar untuk melepas ${player.name}.`
        : `${sellerClubName} meminta nilai Opsi Beli Sukarela yang lebih mendekati valuasi pasar (atau pilih Pinjaman Murni tanpa opsi beli).`,
    reasonEn:
      loanMode === 'MANDATORY_BUY'
        ? `${sellerClubName} want a Mandatory Buy fee closer to market valuation for ${player.name}.`
        : `${sellerClubName} want an Optional Future Fee closer to market valuation (or switch to a Pure Loan without a buy option).`,
  };
}

// ============================================================================
// 2. ASK AGENT (PRE-BID INTELLIGENCE) & RIVAL BIDDING WAR ENGINE
// ============================================================================

export function findCirclingRivalClubs(
  player: Player,
  userClub: Club,
  career: CareerState,
): Array<{ clubId: string; clubName: string; urgency: 'HIGH' | 'MEDIUM' }> {
  const posCat = getPositionCategory(player.position);
  const sellerId = player.clubId;
  const candidates: Array<{ club: Club; score: number }> = [];
  const playersByClub = indexPlayersByClub(career.players ?? {});

  for (const club of Object.values(career.clubs ?? {})) {
    if (!club || club.id === userClub.id || club.id === sellerId) continue;
    // Focus on nearby prestige & financial capability
    const repGap = Math.abs((club.reputation ?? 50) - (userClub.reputation ?? 50));
    if (repGap > 14) continue;
    if ((club.finances?.transferBudget ?? 0) < (player.marketValue ?? 0) * 0.55 && player.clubId !== null) continue;
    // Respect rival's own foreign quota using O(1) indexed roster
    const quota = getClubForeignQuota(club);
    if (isPlayerForeignForClub(player, club)) {
      const clubRoster = playersByClub.get(club.id) ?? [];
      const curForeign = clubRoster.filter(
        (pl) => pl && !pl.isAcademy && isPlayerForeignForClub(pl, club),
      ).length;
      if (curForeign >= quota.maxForeign) continue;
    }

    const sameRegion =
      club.nationId && userClub.nationId
        ? club.nationId === userClub.nationId || club.confederation === userClub.confederation
        : club.region === userClub.region;
    if (!sameRegion) continue;

    const h = seededUnit(`${player.id}_${club.id}_${career.season}`);
    const interestScore =
      (player.ca >= 68 ? 22 : 12) +
      (player.age <= 23 && player.dynamicPa >= player.ca + 7 ? 20 : 0) +
      (player.transferListed || player.contractYears <= 1 || !player.clubId ? 16 : 0) +
      (club.reputation >= userClub.reputation ? 10 : 4) +
      h * 25;

    if (interestScore >= 52) {
      candidates.push({ club, score: interestScore });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  // Check actual squad need only for top few using pre-indexed rosters to keep O(1) snappy
  const result: Array<{ clubId: string; clubName: string; urgency: 'HIGH' | 'MEDIUM' }> = [];
  for (const cand of candidates.slice(0, 6)) {
    const candSenior = (playersByClub.get(cand.club.id) ?? []).filter((pl) => pl && !pl.isAcademy);
    const needs = analyzeClubSquadNeeds(cand.club, career.players, candSenior);
    const catNeed = needs.byCategory[posCat];
    const urgent = Boolean(catNeed && (catNeed.deficit >= 1 || player.ca > catNeed.bestCa + 1));
    if (urgent || cand.score >= 68) {
      result.push({
        clubId: cand.club.id,
        clubName: cand.club.name,
        urgency: urgent ? 'HIGH' : 'MEDIUM',
      });
    }
    if (result.length >= 2) break;
  }
  return result;
}

export function generateAgentInquiry(player: Player, career: CareerState): AgentInquiryReport {
  const userClub = career.clubs[career.userClubId];
  const price = computeDynamicAskingPrice(player, userClub, career);
  const willingness = evaluatePlayerWillingness(player, userClub, career, 'PERMANENT');
  const rivals = findCirclingRivalClubs(player, userClub, career);

  const baseWeeklyWage =
    player.wageWeekly > 0
      ? player.wageWeekly
      : Math.max(18_000_000, Math.round(player.marketValue * 0.0022));
  const expectedWage = Math.round(
    baseWeeklyWage * (!player.clubId ? 1.05 : 1.12) * willingness.wageMultiplier,
  );
  const wageMin = Math.max(10_000_000, Math.round((expectedWage * 0.92) / 1_000_000) * 1_000_000);
  const wageMax = Math.round((expectedWage * 1.16) / 1_000_000) * 1_000_000;

  const notesId: string[] = [];
  const notesEn: string[] = [];

  if (!player.clubId) {
    notesId.push('Klien berstatus Bebas Transfer; agen meminta bonus tanda tangan kompetitif.');
    notesEn.push('Client is a Free Agent; agent expects a competitive signing-on fee.');
  } else if (player.contractYears <= 1) {
    notesId.push('Kontrak tinggal ≤1 tahun — klub asal rawan melepas dengan harga diskon atau pra-kontrak Bosman.');
    notesEn.push('Contract has ≤1 year left — selling club may accept a discount or Bosman pre-contract.');
  }
  if (price.isRivalTax) {
    notesId.push('Klub asal adalah rival satu liga dan kemungkinan meminta harga lebih tinggi.');
    notesEn.push('Selling club is a direct league rival and will likely demand a rivalry premium.');
  }
  if (rivals.length > 0) {
    const names = rivals.map((r) => r.clubName).join(', ');
    notesId.push(`Waspada persaingan: ${names} juga memantau ketersediaan pemain ini.`);
    notesEn.push(`Competition alert: ${names} are also monitoring this player's availability.`);
  }
  if (isPlayerForeignForClub(player, userClub)) {
    const quota = getClubForeignQuota(userClub);
    const curForeign = Object.values(career.players).filter(
      (pl) => pl.clubId === userClub.id && !pl.isAcademy && isPlayerForeignForClub(pl, userClub),
    ).length;
    if (curForeign >= quota.maxForeign) {
      notesId.push(`Kuota pemain asing klub Anda sudah penuh (${curForeign}/${quota.maxForeign}).`);
      notesEn.push(`Your club's foreign player quota is already full (${curForeign}/${quota.maxForeign}).`);
    }
  }
  if (notesId.length === 0) {
    notesId.push('Agen terbuka untuk struktur cicilan asalkan jaminan peran skuad terpenuhi.');
    notesEn.push('Agent is open to structured deals provided the promised squad role matches expectations.');
  }

  const moodMap: Record<TransferInterestLevel, { id: string; en: string }> = {
    EAGER: {
      id: 'Sangat antusias — klien ingin segera bergabung ke proyek Anda.',
      en: 'Very enthusiastic — client is eager to join your project immediately.',
    },
    INTERESTED: {
      id: 'Kooperatif — siap membuka pembicaraan jika paket gaji sesuai.',
      en: 'Cooperative — ready to enter talks if the wage package is competitive.',
    },
    HESITANT: {
      id: 'Berhati-hati — perlu jaminan menit bermain utama dan kontrak solid.',
      en: 'Cautious — requires strong playing-time guarantees and a solid wage offer.',
    },
    UNLIKELY: {
      id: 'Jual mahal — hanya tertarik jika ditawarkan peran Bintang & gaji tinggi.',
      en: 'Hard to convince — only interested for Star Player status and premium wages.',
    },
    REJECTED: {
      id: 'Menutup pintu — klien tidak tertarik pindah ke klub Anda saat ini.',
      en: 'Closed door — client has no interest in moving to your club right now.',
    },
  };

  return {
    playerId: player.id,
    date: career.currentDate,
    askingMin: price.askingMin,
    askingMax: price.askingMax,
    wageMin,
    wageMax,
    minSquadRole: willingness.minRoleRequired,
    willingnessLevel: willingness.level,
    rivalClubs: rivals,
    agentMoodId: moodMap[willingness.level].id,
    agentMoodEn: moodMap[willingness.level].en,
    notesId,
    notesEn,
  };
}

export interface RivalBiddingWarState {
  rivalClubId: string;
  rivalClubName: string;
  rivalBid: number;
  rivalWageWeekly: number;
  messageId: string;
  messageEn: string;
}

export function evaluateRivalBiddingWar(
  player: Player,
  offeredFee: number,
  userClub: Club,
  career: CareerState,
): RivalBiddingWarState | null {
  const rivals = findCirclingRivalClubs(player, userClub, career);
  const topRival = rivals.find((r) => r.urgency === 'HIGH') ?? rivals[0];
  if (!topRival) return null;

  const rivalClub = career.clubs[topRival.clubId];
  if (!rivalClub) return null;

  // Deterministic trigger probability (~45% for high-urgency rival, ~25% for medium)
  const roll = seededUnit(`bidwar_${player.id}_${career.currentDate}_${offeredFee}`);
  const threshold = topRival.urgency === 'HIGH' ? 0.55 : 0.3;
  if (roll > threshold) return null;

  const rivalBid =
    player.clubId === null
      ? 0
      : Math.round((Math.max(offeredFee, player.marketValue) * 1.1) / 25_000_000) * 25_000_000;
  const rivalWageWeekly = Math.round(
    Math.max(player.wageWeekly, 20_000_000) * 1.18,
  );

  return {
    rivalClubId: rivalClub.id,
    rivalClubName: rivalClub.name,
    rivalBid,
    rivalWageWeekly,
    messageId:
      rivalBid > 0
        ? `PERANG PENAWARAN! ${rivalClub.name} ikut menawar dengan paket lebih tinggi. Naikkan tawaran, tambahkan tukar pemain, atau tingkatkan klausul sell-on untuk menang!`
        : `PERANG PENAWARAN! ${rivalClub.name} menawarkan gaji lebih tinggi kepada agen ${player.name}. Tawarkan peran skuad utama atau bonus tanda tangan lebih besar!`,
    messageEn:
      rivalBid > 0
        ? `BIDDING WAR! ${rivalClub.name} entered with a higher rival bid. Raise your fee, add a player swap, or boost sell-on percentage to win the race!`
        : `BIDDING WAR! ${rivalClub.name} tabled a richer wage offer to ${player.name}'s agent. Offer a stronger Squad Role or higher signing bonus to seal the deal!`,
  };
}

// ============================================================================
// 3. CASH + PLAYER SWAP EVALUATOR
// ============================================================================

export interface SwapEvaluationResult {
  accepted: boolean;
  creditValue: number;
  reasonId: string;
  reasonEn: string;
}

export function evaluateSwapPlayerCredit(
  swapPlayer: Player,
  sellerClub: Club,
  career: CareerState,
): SwapEvaluationResult {
  const needs = analyzeClubSquadNeeds(sellerClub, career.players);
  const swapCat = getPositionCategory(swapPlayer.position);
  const catNeed = needs.byCategory[swapCat];

  // Check seller's foreign quota
  const quota = getClubForeignQuota(sellerClub);
  if (isPlayerForeignForClub(swapPlayer, sellerClub)) {
    const sellerForeignCount = Object.values(career.players).filter(
      (pl) => pl.clubId === sellerClub.id && !pl.isAcademy && isPlayerForeignForClub(pl, sellerClub),
    ).length;
    if (sellerForeignCount >= quota.maxForeign) {
      return {
        accepted: false,
        creditValue: 0,
        reasonId: `${sellerClub.shortName} menolak tukar tambah: kuota asing mereka penuh (${sellerForeignCount}/${quota.maxForeign}).`,
        reasonEn: `${sellerClub.shortName} decline swap: their foreign quota is full (${sellerForeignCount}/${quota.maxForeign}).`,
      };
    }
  }

  // Quality floor relative to seller club
  const minAcceptableCa = Math.max(46, sellerClub.reputation - 14);
  if (swapPlayer.ca < minAcceptableCa && swapPlayer.dynamicPa < minAcceptableCa + 8) {
    return {
      accepted: false,
      creditValue: 0,
      reasonId: `${sellerClub.shortName} menilai kualitas ${swapPlayer.name} belum memenuhi standar tim utama mereka.`,
      reasonEn: `${sellerClub.shortName} feel ${swapPlayer.name} does not meet their first-team quality level.`,
    };
  }

  const needBoost = catNeed && (catNeed.deficit >= 1 || swapPlayer.ca > catNeed.weakestStarterCa + 2) ? 1.05 : 0.85;
  const ageFactor = swapPlayer.age <= 24 ? 1.08 : swapPlayer.age >= 32 ? 0.68 : 0.92;
  const creditValue = Math.max(
    50_000_000,
    Math.round((swapPlayer.marketValue * needBoost * ageFactor) / 25_000_000) * 25_000_000,
  );

  return {
    accepted: true,
    creditValue,
    reasonId:
      needBoost > 1
        ? `${sellerClub.shortName} memang membutuhkan posisi ${swapPlayer.position} — menghargai penuh dalam paket tukar.`
        : `${sellerClub.shortName} bersedia menerima ${swapPlayer.name} sebagai bagian paket tukar tambah.`,
    reasonEn:
      needBoost > 1
        ? `${sellerClub.shortName} actively need a ${swapPlayer.position} — offering strong swap valuation.`
        : `${sellerClub.shortName} are willing to include ${swapPlayer.name} as a part-exchange credit.`,
  };
}

// ============================================================================
// 4. FM-STYLE SCOUT DOSSIER: TACTICAL FIT, BEST ROLE, PRO/CON & RISK REPORT
// ============================================================================

export interface ScoutDossierReport {
  playerId: string;
  knowledge: number;
  isExact: boolean;
  scoutScore: number; // 30..99
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D';
  tacticalFitPct: number; // 35..99
  bestRole: PlayerRole;
  fitsActiveFormation: boolean;
  prosId: string[];
  prosEn: string[];
  consId: string[];
  consEn: string[];
  riskNotesId: string[];
  riskNotesEn: string[];
  priceEstimate: DynamicPriceEstimate;
  willingnessLevel: TransferInterestLevel;
  willingnessReasonId: string;
  willingnessReasonEn: string;
  foreignImpact: {
    isForeign: boolean;
    currentForeign: number;
    maxForeign: number;
    wouldExceed: boolean;
  };
}

export function recommendBestRoleForPlayer(player: Player): { role: PlayerRole; roleScore: number } {
  const a = player.attributes;
  const pos = player.position;

  const candidates: Array<{ role: PlayerRole; score: number }> = [];

  if (pos === 'GK') {
    candidates.push(
      { role: 'Sweeper Keeper', score: a.distribution * 0.3 + a.reflexes * 0.25 + a.acceleration * 0.2 + a.decisions * 0.25 },
      { role: 'Goalkeeper', score: a.reflexes * 0.35 + a.handling * 0.3 + a.positioning * 0.2 + a.aerial * 0.15 },
    );
  } else if (pos === 'CB') {
    candidates.push(
      { role: 'Ball-Playing Defender', score: a.passing * 0.28 + a.composure * 0.22 + a.tackling * 0.25 + a.positioning * 0.25 },
      { role: 'Wide Centre-Back', score: a.pace * 0.25 + a.dribbling * 0.18 + a.tackling * 0.3 + a.stamina * 0.27 },
      { role: 'Central Defender', score: a.tackling * 0.32 + a.positioning * 0.3 + a.strength * 0.22 + a.decisions * 0.16 },
    );
  } else if (pos === 'LB' || pos === 'RB') {
    candidates.push(
      { role: 'Inverted Full-Back', score: a.positioning * 0.28 + a.tackling * 0.26 + a.passing * 0.24 + a.strength * 0.22 },
      { role: 'Inverted Wing-Back', score: a.passing * 0.28 + a.vision * 0.24 + a.decisions * 0.24 + a.workRate * 0.24 },
      { role: 'Wing-Back', score: a.pace * 0.25 + a.crossing * 0.28 + a.stamina * 0.25 + a.dribbling * 0.22 },
      { role: 'Full-Back', score: a.tackling * 0.28 + a.positioning * 0.26 + a.stamina * 0.24 + a.crossing * 0.22 },
    );
  } else if (pos === 'DM') {
    candidates.push(
      { role: 'Deep-Lying Playmaker', score: a.passing * 0.32 + a.vision * 0.28 + a.composure * 0.22 + a.positioning * 0.18 },
      { role: 'Ball-Winning Midfielder', score: a.tackling * 0.32 + a.workRate * 0.28 + a.stamina * 0.22 + a.strength * 0.18 },
      { role: 'Anchor Man', score: a.positioning * 0.34 + a.tackling * 0.3 + a.decisions * 0.2 + a.strength * 0.16 },
    );
  } else if (pos === 'CM') {
    candidates.push(
      { role: 'Box-to-Box Midfielder', score: a.stamina * 0.28 + a.workRate * 0.26 + a.passing * 0.24 + a.tackling * 0.22 },
      { role: 'Mezzala', score: a.dribbling * 0.26 + a.offTheBall * 0.26 + a.passing * 0.25 + a.acceleration * 0.23 },
      { role: 'Deep-Lying Playmaker', score: a.passing * 0.32 + a.vision * 0.28 + a.composure * 0.22 + a.decisions * 0.18 },
    );
  } else if (pos === 'AM') {
    candidates.push(
      { role: 'Advanced Playmaker', score: a.vision * 0.32 + a.passing * 0.28 + a.firstTouch * 0.22 + a.dribbling * 0.18 },
      { role: 'Shadow Striker', score: a.offTheBall * 0.3 + a.finishing * 0.28 + a.acceleration * 0.22 + a.composure * 0.2 },
    );
  } else if (pos === 'LW' || pos === 'RW') {
    candidates.push(
      { role: 'Wide Playmaker', score: a.vision * 0.3 + a.passing * 0.28 + a.firstTouch * 0.22 + a.decisions * 0.2 },
      { role: 'Inside Forward', score: a.finishing * 0.28 + a.dribbling * 0.26 + a.acceleration * 0.24 + a.offTheBall * 0.22 },
      { role: 'Winger', score: a.pace * 0.28 + a.crossing * 0.28 + a.dribbling * 0.24 + a.agility * 0.2 },
    );
  } else {
    candidates.push(
      { role: 'Advanced Forward', score: a.pace * 0.26 + a.finishing * 0.28 + a.offTheBall * 0.26 + a.composure * 0.2 },
      { role: 'Pressing Forward', score: a.workRate * 0.3 + a.stamina * 0.24 + a.finishing * 0.24 + a.determination * 0.22 },
      { role: 'Deep-Lying Forward', score: a.passing * 0.26 + a.firstTouch * 0.26 + a.vision * 0.24 + a.finishing * 0.24 },
      { role: 'Target Forward', score: a.strength * 0.34 + a.finishing * 0.26 + a.offTheBall * 0.2 + a.composure * 0.2 },
    );
  }

  candidates.sort((x, y) => y.score - x.score);
  const top = candidates[0];
  return { role: top.role, roleScore: clamp(Math.round(top.score * 5), 40, 99) };
}

export function buildPlayerScoutDossier(
  player: Player,
  career: CareerState,
  precomputedUserNeeds?: SquadNeedProfile,
): ScoutDossierReport {
  const userClub = career.clubs[career.userClubId];
  const userNeeds = precomputedUserNeeds ?? analyzeClubSquadNeeds(userClub, career.players);
  const clubAvgCa = userNeeds.squadAvgCa;
  const scoutView = getPlayerScoutView(player, career, clubAvgCa);
  const priceEstimate = computeDynamicAskingPrice(player, userClub, career);
  const willingness = evaluatePlayerWillingness(player, userClub, career, 'PERMANENT', userNeeds);
  const { role: bestRole, roleScore } = recommendBestRoleForPlayer(player);

  // Check if player's position & style fits the user's current active formation
  const slots = userClub.tactics?.slots ?? [];
  const exactPosSlot = slots.find((s) => s.position === player.position);
  const sameCatSlot = slots.find(
    (s) => getPositionCategory(s.position) === getPositionCategory(player.position),
  );
  const fitsActiveFormation = Boolean(exactPosSlot || sameCatSlot);
  const roleMatchBonus =
    exactPosSlot?.role === bestRole ? 10 : exactPosSlot ? 5 : sameCatSlot ? 0 : -12;

  // Check mentality / pressing tactical harmony
  const ti = userClub.tactics?.teamInstructions;
  let styleBonus = 0;
  if (ti?.pressing === 'Urgent' || ti?.pressing === 'High' || ti?.counterPress) {
    styleBonus += player.attributes.workRate >= 13 && player.attributes.stamina >= 13 ? 6 : -5;
  }
  if (ti?.directness === 'Shorter' || ti?.mentality === 'Positive') {
    styleBonus += player.attributes.passing >= 13 && player.attributes.firstTouch >= 12 ? 5 : -3;
  }
  const tacticalFitPct = clamp(Math.round(roleScore * 0.78 + 16 + roleMatchBonus + styleBonus), 38, 99);

  // Overall Scout Score & Letter Grade
  const caDelta = player.ca - clubAvgCa;
  const paUpside = Math.max(0, player.dynamicPa - player.ca);
  const valueEfficiency =
    priceEstimate.askingPrice === 0
      ? 12
      : priceEstimate.isBargain
      ? 9
      : priceEstimate.askingPrice <= userClub.finances.transferBudget * 0.5
      ? 5
      : 0;
  const scoutScore = clamp(
    Math.round(58 + caDelta * 2.1 + Math.min(14, paUpside * 0.85) + (tacticalFitPct - 65) * 0.35 + valueEfficiency),
    35,
    99,
  );
  const grade = getScoutLetterGrade(scoutScore);

  // Generate transparent Pro/Con bullets
  const prosId: string[] = [];
  const prosEn: string[] = [];
  const consId: string[] = [];
  const consEn: string[] = [];
  const riskNotesId: string[] = [];
  const riskNotesEn: string[] = [];

  if (caDelta >= 3) {
    prosId.push('Langsung meningkatkan kualitas tim inti saat ini.');
    prosEn.push('Immediate upgrade to your current starting XI.');
  } else if (caDelta >= -2) {
    prosId.push('Siap bersaing sebagai starter reguler atau rotasi utama.');
    prosEn.push('Ready to compete as a regular starter or key rotation option.');
  }
  if (player.age <= 22 && paUpside >= 8) {
    prosId.push(`Potensi berkembang sangat tinggi (${scoutView.paText}) di usia ${player.age} th.`);
    prosEn.push(`High development ceiling (${scoutView.paText}) at age ${player.age}.`);
  }
  if (tacticalFitPct >= 78) {
    prosId.push(`Sangat cocok dengan sistem taktik Anda sebagai ${bestRole}.`);
    prosEn.push(`Strong tactical fit for your system as a ${bestRole}.`);
  }
  if (priceEstimate.isBargain) {
    prosId.push('Nilai ekonomis menarik di bawah valuasi pasar penuh.');
    prosEn.push('Attractive market value below typical asking rates.');
  }
  const a = player.attributes;
  if (player.position !== 'GK') {
    if (a.pace >= 15 || a.acceleration >= 15) {
      prosId.push('Kecepatan eksplosif untuk transisi dan duel lari.');
      prosEn.push('Explosive pace for transitions and channel runs.');
    }
    if (a.passing >= 14 && a.vision >= 14) {
      prosId.push('Distribusi bola dan visi umpan di atas rata-rata.');
      prosEn.push('Above-average passing range and creative vision.');
    }
    if (a.tackling >= 14 && a.positioning >= 14) {
      prosId.push('Disiplin bertahan dan tekel bersih yang solid.');
      prosEn.push('Reliable defensive positioning and clean tackling.');
    }
    if (a.finishing >= 14 && a.composure >= 13) {
      prosId.push('Penyelesaian akhir tenang di depan gawang.');
      prosEn.push('Composed finishing inside the penalty box.');
    }
  } else {
    if (a.reflexes >= 14 && a.handling >= 13) {
      prosId.push('Refleks penepis bola dan tangkapan sangat meyakinkan.');
      prosEn.push('Sharp shot-stopping reflexes and secure handling.');
    }
  }

  // Cons
  if (!fitsActiveFormation) {
    consId.push(`Posisi alami (${player.position}) belum ada di formasi utama ${userClub.tactics.formation}.`);
    consEn.push(`Natural position (${player.position}) is not used in your active ${userClub.tactics.formation}.`);
  }
  if (player.age >= 31) {
    consId.push('Usia mulai menua; nilai jual kembali cenderung menurun.');
    consEn.push('Entering veteran years; resale value will steadily decline.');
  }
  if (player.position !== 'GK' && a.stamina <= 10) {
    consId.push('Stamina terbatas — kurang ideal untuk pressing tinggi 90 menit.');
    consEn.push('Limited stamina — struggles in 90-minute high-pressing systems.');
  }
  if (priceEstimate.isRivalTax) {
    consId.push('Klub rival meminta harga premium; negosiasi bisa alot.');
    consEn.push('Direct rival club demands a premium fee; talks may be tough.');
  }
  if (willingness.level === 'HESITANT' || willingness.level === 'UNLIKELY') {
    consId.push('Pemain masih ragu bergabung — butuh gaji atau peran skuad tinggi.');
    consEn.push('Player is hesitant to join — demands higher wages or guaranteed role.');
  }

  // Hidden Risk & Personality Cues (progressively unlocked by Semi-Realistic Fog of War!)
  if (scoutView.knowledge >= 55) {
    const hVal = seededUnit(`${player.id}_hidden_profile`);
    const bigMatch = Math.round(player.attributes.composure * 0.55 + player.attributes.determination * 0.45);
    const consistency = Math.round(player.attributes.decisions * 0.5 + player.attributes.workRate * 0.5);
    const pastInjuries = player.injuryHistory?.length ?? 0;
    const injProne = Math.round(8 + pastInjuries * 3 + (player.attributes.stamina <= 10 ? 3 : 0) + (hVal > 0.82 ? 4 : 0));
    if (consistency >= 15) {
      prosId.push('Sangat konsisten tampil stabil setiap pekan.');
      prosEn.push('Highly consistent performer week in, week out.');
    } else if (consistency <= 9) {
      riskNotesId.push('Performa naik-turun (konsistensi rendah).');
      riskNotesEn.push('Streaky performer with below-average consistency.');
    }
    if (bigMatch >= 15) {
      prosId.push('Menikmati tekanan di laga besar & partai penentu.');
      prosEn.push('Thrives in big matches and high-stakes fixtures.');
    }
    if (injProne >= 14) {
      riskNotesId.push('Riwayat rentan cedera — perlu rotasi kebugaran.');
      riskNotesEn.push('Elevated injury proneness — requires workload management.');
    }
  } else {
    riskNotesId.push('Scout hingga ≥55% untuk membuka profil konsistensi & risiko cedera.');
    riskNotesEn.push('Scout to ≥55% knowledge to reveal consistency & injury risk profile.');
  }

  // Foreign Quota impact
  const quota = getClubForeignQuota(userClub);
  const isForeign = isPlayerForeignForClub(player, userClub);
  const currentForeign = userNeeds.foreignCount;

  return {
    playerId: player.id,
    knowledge: scoutView.knowledge,
    isExact: scoutView.isExact,
    scoutScore,
    grade,
    tacticalFitPct,
    bestRole,
    fitsActiveFormation,
    prosId: prosId.slice(0, 4),
    prosEn: prosEn.slice(0, 4),
    consId: consId.slice(0, 3),
    consEn: consEn.slice(0, 3),
    riskNotesId,
    riskNotesEn,
    priceEstimate,
    willingnessLevel: willingness.level,
    willingnessReasonId: willingness.reasonId,
    willingnessReasonEn: willingness.reasonEn,
    foreignImpact: {
      isForeign,
      currentForeign,
      maxForeign: quota.maxForeign,
      wouldExceed: isForeign && currentForeign >= quota.maxForeign,
    },
  };
}

// ============================================================================
// 5. SQUAD GAP AUTO-SYNC & RECRUITMENT FOCUS PRESETS
// ============================================================================

export interface SquadRecruitmentGap {
  id: string;
  position: Position;
  posCategory: PositionCategory;
  recommendedRole: PlayerRole;
  severity: 'CRITICAL' | 'MODERATE' | 'DEPTH';
  titleId: string;
  titleEn: string;
  reasonId: string;
  reasonEn: string;
  suggestedFocus: Omit<RecruitmentFocus, 'id' | 'createdDate' | 'matchedPlayerIds'>;
}

export function analyzeRecruitmentSquadGaps(
  career: CareerState,
  precomputedSquad?: Player[],
  precomputedClubAvgCa?: number,
): SquadRecruitmentGap[] {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return [];
  const squad =
    precomputedSquad ??
    Object.values(career.players).filter((p) => p.clubId === userClub.id && !p.isAcademy);
  const clubAvgCa =
    precomputedClubAvgCa ??
    (squad.length > 0
      ? [...squad]
          .sort((a, b) => b.ca - a.ca)
          .slice(0, 14)
          .reduce((s, p) => s + p.ca, 0) / Math.min(14, squad.length)
      : 65);
  const slots = userClub.tactics?.slots ?? [];
  const budgetCap = Math.max(
    1_500_000_000,
    Math.round(userClub.finances.transferBudget * 1.15),
  );
  const isEuro = userClub.confederation === 'EUROPE' || userClub.region === 'EUROPE';
  const defaultRegion: RecruitmentFocus['region'] = isEuro ? 'EUROPE_ALL' : 'ALL';

  // Count required starters per position vs actual depth & quality
  const posGroups = new Map<Position, { role: PlayerRole; starterCount: number }>();
  for (const s of slots) {
    const prev = posGroups.get(s.position);
    if (prev) {
      prev.starterCount += 1;
    } else {
      posGroups.set(s.position, { role: s.role, starterCount: 1 });
    }
  }

  const gaps: Array<SquadRecruitmentGap & { weight: number }> = [];

  for (const [pos, meta] of posGroups.entries()) {
    const matching = squad
      .filter((p) => p.position === pos)
      .sort((a, b) => b.ca - a.ca);
    const best = matching[0];
    const posCat = getPositionCategory(pos);
    const minNeeded = meta.starterCount + 1;
    const agingStarter = best && best.age >= 31;
    const expiringStarter = best && best.contractYears <= 1;
    const qualityGap = !best || best.ca < clubAvgCa - 3;

    let severity: 'CRITICAL' | 'MODERATE' | 'DEPTH' | null = null;
    let weight = 0;
    let reasonId = '';
    let reasonEn = '';

    if (matching.length < meta.starterCount || (best && best.ca < clubAvgCa - 6)) {
      severity = 'CRITICAL';
      weight = 90 + (meta.starterCount - matching.length) * 15;
      reasonId = !best
        ? `Belum ada pemain alami di posisi ${pos} (${meta.role}).`
        : `Kualitas starter ${pos} (CA ${best.ca}) tertinggal jauh dari rata-rata tim (${Math.round(clubAvgCa)}).`;
      reasonEn = !best
        ? `No natural ${pos} (${meta.role}) available in the senior squad.`
        : `Starting ${pos} (CA ${best.ca}) trails well below squad average (${Math.round(clubAvgCa)}).`;
    } else if (matching.length < minNeeded || qualityGap) {
      severity = 'MODERATE';
      weight = 65 + (qualityGap ? 12 : 0);
      reasonId = qualityGap
        ? `Posisi ${pos} butuh peningkatan kualitas untuk peran ${meta.role}.`
        : `Kedalaman ${pos} tipis (${matching.length} pemain) — rawan saat cedera/rotasi.`;
      reasonEn = qualityGap
        ? `${pos} needs an upgrade to maximize your ${meta.role} role.`
        : `Thin cover at ${pos} (${matching.length} available) — vulnerable to injuries.`;
    } else if (agingStarter || expiringStarter) {
      severity = 'DEPTH';
      weight = 48;
      reasonId = expiringStarter
        ? `Starter ${pos} (${best.name}) memasuki tahun terakhir kontrak.`
        : `Starter ${pos} (${best.name}, ${best.age} th) butuh penerus jangka panjang.`;
      reasonEn = expiringStarter
        ? `Starting ${pos} (${best.name}) is entering the final year of his contract.`
        : `Starting ${pos} (${best.name}, age ${best.age}) needs a younger successor.`;
    }

    if (severity) {
      gaps.push({
        id: `gap_${pos}`,
        position: pos,
        posCategory: posCat,
        recommendedRole: meta.role,
        severity,
        titleId: `${pos} · ${meta.role}`,
        titleEn: `${pos} · ${meta.role}`,
        reasonId,
        reasonEn,
        weight,
        suggestedFocus: {
          name: `${pos} ${meta.role} Target`,
          region: defaultRegion,
          posCategory: posCat,
          minAge: agingStarter ? 18 : 19,
          maxAge: agingStarter ? 24 : 28,
          maxBudget: budgetCap,
          minPotential: clamp(Math.round(clubAvgCa + 2), 58, 86),
          priority: severity === 'CRITICAL' ? 'Top' : 'Standard',
          active: true,
        },
      });
    }
  }

  return gaps
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4)
    .map(({ weight: _w, ...rest }) => rest);
}

export interface RecruitmentFocusPreset {
  id: string;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  build: (userClub: Club) => Omit<RecruitmentFocus, 'id' | 'createdDate' | 'matchedPlayerIds'>;
}

export const RECRUITMENT_FOCUS_PRESETS: RecruitmentFocusPreset[] = [
  {
    id: 'preset_wonderkid',
    labelId: 'Wonderkid U-21',
    labelEn: 'U-21 Wonderkids',
    descId: 'Bakat muda potensi tinggi untuk aset masa depan',
    descEn: 'High-ceiling young prospects for future value',
    build: (club) => ({
      name: 'Wonderkid U-21 Hunt',
      region: club.confederation === 'EUROPE' ? 'EUROPE_ALL' : 'ALL',
      posCategory: 'ALL',
      minAge: 16,
      maxAge: 21,
      maxBudget: Math.max(1_500_000_000, Math.round(club.finances.transferBudget * 0.9)),
      minPotential: clamp(club.reputation + 5, 66, 88),
      priority: 'Top',
      active: true,
    }),
  },
  {
    id: 'preset_first_team',
    labelId: 'Siap Tim Inti',
    labelEn: 'First-Team Ready',
    descId: 'Pemain matang usia 22–28 langsung masuk starting XI',
    descEn: 'Prime age 22–28 players ready to start immediately',
    build: (club) => ({
      name: 'First-Team Impact (22–28)',
      region: 'ALL',
      posCategory: 'ALL',
      minAge: 22,
      maxAge: 28,
      maxBudget: Math.max(2_000_000_000, Math.round(club.finances.transferBudget * 1.15)),
      minPotential: clamp(club.reputation, 62, 85),
      priority: 'Top',
      active: true,
    }),
  },
  {
    id: 'preset_bargain_bosman',
    labelId: 'Hemat & Bosman',
    labelEn: 'Value & Expiring',
    descId: 'Target ekonomis di bawah 50% budget transfer',
    descEn: 'Budget-friendly signings under 50% transfer budget',
    build: (club) => ({
      name: 'Bargain & Value Gems',
      region: 'ALL',
      posCategory: 'ALL',
      minAge: 20,
      maxAge: 30,
      maxBudget: Math.max(800_000_000, Math.round(club.finances.transferBudget * 0.5)),
      minPotential: clamp(club.reputation - 2, 60, 82),
      priority: 'Standard',
      active: true,
    }),
  },
  {
    id: 'preset_domestic',
    labelId: 'Bakat Domestik',
    labelEn: 'Domestic Core',
    descId: 'Pemain lokal bebas kuota asing untuk kedalaman skuad',
    descEn: 'Quota-free domestic talent to strengthen squad depth',
    build: (club) => ({
      name: club.confederation === 'EUROPE' ? 'Domestic League Gems' : 'Bakat Liga Indonesia',
      region: club.confederation === 'EUROPE' ? 'EUROPE_ALL' : 'ID_ALL',
      posCategory: 'ALL',
      minAge: 18,
      maxAge: 27,
      maxBudget: Math.max(1_200_000_000, Math.round(club.finances.transferBudget * 0.85)),
      minPotential: clamp(club.reputation - 1, 58, 84),
      priority: 'Standard',
      active: true,
    }),
  },
];

// ============================================================================
// 6. SMART SHORTLIST MARKET ALERTS
// ============================================================================

export interface ShortlistMarketAlert {
  playerId: string;
  playerName: string;
  kind: 'BOSMAN_READY' | 'TRANSFER_LISTED' | 'LOAN_LISTED' | 'BARGAIN' | 'RIVAL_INTEREST';
  labelId: string;
  labelEn: string;
  tone: 'emerald' | 'sky' | 'amber' | 'rose';
}

export function getShortlistMarketAlerts(career: CareerState): ShortlistMarketAlert[] {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return [];
  const alerts: ShortlistMarketAlert[] = [];

  for (const pid of career.shortlistIds) {
    const p = career.players[pid];
    if (!p || p.clubId === userClub.id) continue;

    if (p.clubId === null) {
      alerts.push({
        playerId: p.id,
        playerName: p.name,
        kind: 'BOSMAN_READY',
        labelId: 'Bebas Transfer (Gratis)',
        labelEn: 'Free Agent Available',
        tone: 'emerald',
      });
    } else if (p.contractYears <= 1) {
      alerts.push({
        playerId: p.id,
        playerName: p.name,
        kind: 'BOSMAN_READY',
        labelId: 'Kontrak ≤1 Th · Siap Bosman',
        labelEn: '≤1 Yr Contract · Bosman Eligible',
        tone: 'amber',
      });
    } else if (p.transferListed) {
      alerts.push({
        playerId: p.id,
        playerName: p.name,
        kind: 'TRANSFER_LISTED',
        labelId: 'Masuk Daftar Jual (Diskon)',
        labelEn: 'Transfer Listed (Discount)',
        tone: 'emerald',
      });
    } else if (p.loanListed) {
      alerts.push({
        playerId: p.id,
        playerName: p.name,
        kind: 'LOAN_LISTED',
        labelId: 'Tersedia untuk Dipinjam',
        labelEn: 'Available for Loan',
        tone: 'sky',
      });
    } else {
      const price = computeDynamicAskingPrice(p, userClub, career);
      if (price.isBargain) {
        alerts.push({
          playerId: p.id,
          playerName: p.name,
          kind: 'BARGAIN',
          labelId: 'Harga Pasar Menguntungkan',
          labelEn: 'Favorable Asking Price',
          tone: 'emerald',
        });
      }
    }
  }

  return alerts;
}

// ============================================================================
// Consolidated from scoutComparisonEngine.ts
// ============================================================================

export interface ScoutRadarAxis {
  key: string;
  labelId: string;
  labelEn: string;
  value: number; // 1..20 (estimated midpoint if fog-of-war)
  displayRange: string;
}

export interface ScoutBulletItem {
  id: string;
  textId: string;
  textEn: string;
  severity?: 'high' | 'medium';
}

export interface AttributeComparisonRow {
  key: keyof PlayerAttributes;
  group: 'TECHNICAL' | 'MENTAL' | 'PHYSICAL' | 'GOALKEEPING';
  labelId: string;
  labelEn: string;
  displayA: string;
  displayB: string;
  exactA: number | null;
  exactB: number | null;
  delta: number | null; // exactA - exactB only when both are exact
  leader: 'A' | 'B' | 'TIE' | 'UNKNOWN';
}

export interface PlayerScoutComparisonProfile {
  player: Player;
  club: Club | null;
  isOwned: boolean;
  isQueuedForScout: boolean;
  scoutView: PlayerScoutView;
  knowledge: number;
  isExact: boolean;
  hasPartialData: boolean;
  scoutScore: number; // 0..100
  scoutGrade: 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D' | '?';
  willingness: PlayerWillingnessResult | null;
  isForeignForUser: boolean;
  tacticalFitPct: number;
  avgRating: number | null;
  radarAxes: ScoutRadarAxis[];
  pros: ScoutBulletItem[];
  cons: ScoutBulletItem[];
  estimatedAnnualCost: number;
  budgetImpactPct: number;
}

export interface ScoutComparisonVerdict {
  overallWinner: 'A' | 'B' | 'TIE' | 'UNCERTAIN';
  instantImpactWinner: 'A' | 'B' | 'TIE' | 'UNCERTAIN';
  longTermValueWinner: 'A' | 'B' | 'TIE' | 'UNCERTAIN';
  financialEfficiencyWinner: 'A' | 'B' | 'TIE';
  headlineId: string;
  headlineEn: string;
  summaryId: string;
  summaryEn: string;
  cautionId: string | null;
  cautionEn: string | null;
}

export const COMPARISON_ATTRIBUTE_DEFS: Array<{
  key: keyof PlayerAttributes;
  group: 'TECHNICAL' | 'MENTAL' | 'PHYSICAL' | 'GOALKEEPING';
  labelId: string;
  labelEn: string;
}> = [
  { key: 'finishing', group: 'TECHNICAL', labelId: 'Penyelesaian', labelEn: 'Finishing' },
  { key: 'passing', group: 'TECHNICAL', labelId: 'Umpan', labelEn: 'Passing' },
  { key: 'dribbling', group: 'TECHNICAL', labelId: 'Dribel', labelEn: 'Dribbling' },
  { key: 'firstTouch', group: 'TECHNICAL', labelId: 'Sentuhan Pertama', labelEn: 'First Touch' },
  { key: 'crossing', group: 'TECHNICAL', labelId: 'Umpan Silang', labelEn: 'Crossing' },
  { key: 'tackling', group: 'TECHNICAL', labelId: 'Tekel', labelEn: 'Tackling' },
  { key: 'longShots', group: 'TECHNICAL', labelId: 'Tembakan Jarak Jauh', labelEn: 'Long Shots' },
  { key: 'vision', group: 'MENTAL', labelId: 'Visi Bermain', labelEn: 'Vision' },
  { key: 'decisions', group: 'MENTAL', labelId: 'Pengambilan Keputusan', labelEn: 'Decisions' },
  { key: 'positioning', group: 'MENTAL', labelId: 'Penempatan Posisi', labelEn: 'Positioning' },
  { key: 'offTheBall', group: 'MENTAL', labelId: 'Pergerakan Tanpa Bola', labelEn: 'Off The Ball' },
  { key: 'composure', group: 'MENTAL', labelId: 'Ketenangan', labelEn: 'Composure' },
  { key: 'workRate', group: 'MENTAL', labelId: 'Etos Kerja', labelEn: 'Work Rate' },
  { key: 'determination', group: 'MENTAL', labelId: 'Determinasi', labelEn: 'Determination' },
  { key: 'pace', group: 'PHYSICAL', labelId: 'Kecepatan', labelEn: 'Pace' },
  { key: 'acceleration', group: 'PHYSICAL', labelId: 'Akselerasi', labelEn: 'Acceleration' },
  { key: 'stamina', group: 'PHYSICAL', labelId: 'Stamina', labelEn: 'Stamina' },
  { key: 'strength', group: 'PHYSICAL', labelId: 'Kekuatan Fisik', labelEn: 'Strength' },
  { key: 'agility', group: 'PHYSICAL', labelId: 'Kelincahan', labelEn: 'Agility' },
  { key: 'reflexes', group: 'GOALKEEPING', labelId: 'Refleks Kiper', labelEn: 'Reflexes' },
  { key: 'handling', group: 'GOALKEEPING', labelId: 'Tangkapan Bola', labelEn: 'Handling' },
];

function parseMaskedMidpoint(masked: string): number | null {
  if (!masked || masked === '—' || masked === '??') return null;
  if (masked.includes('–')) {
    const [loStr, hiStr] = masked.split('–');
    const lo = Number(loStr);
    const hi = Number(hiStr);
    if (!Number.isNaN(lo) && !Number.isNaN(hi)) return (lo + hi) / 2;
  }
  const single = Number(masked);
  return Number.isNaN(single) ? null : single;
}

function getObservableAttr(
  player: Player,
  scoutView: PlayerScoutView,
  key: keyof PlayerAttributes,
): { value: number | null; display: string } {
  const display = scoutView.maskAttribute(player.attributes[key], key);
  const value = parseMaskedMidpoint(display);
  return { value, display };
}

function computeAxisMetric(
  player: Player,
  scoutView: PlayerScoutView,
  keys: Array<keyof PlayerAttributes>,
): { value: number; displayRange: string } {
  const vals: number[] = [];
  for (const k of keys) {
    const obs = getObservableAttr(player, scoutView, k);
    if (obs.value !== null) vals.push(obs.value);
  }
  if (vals.length === 0) {
    return { value: 9, displayRange: '??' };
  }
  const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
  if (scoutView.knowledge >= 80) {
    return { value: Number(avg.toFixed(1)), displayRange: avg.toFixed(1) };
  }
  const spread = scoutView.knowledge >= 50 ? 1.5 : 2.5;
  const lo = Math.max(1, Math.round(avg - spread));
  const hi = Math.min(20, Math.round(avg + spread));
  return { value: Number(avg.toFixed(1)), displayRange: `${lo}–${hi}` };
}

export function buildRadarAxesForPlayer(
  player: Player,
  scoutView: PlayerScoutView,
  useGoalkeeperProfile: boolean,
): ScoutRadarAxis[] {
  if (useGoalkeeperProfile) {
    const defs: Array<{ key: string; labelId: string; labelEn: string; attrs: Array<keyof PlayerAttributes> }> = [
      { key: 'reflexes', labelId: 'Refleks', labelEn: 'Reflexes', attrs: ['reflexes'] },
      { key: 'handling', labelId: 'Tangkapan', labelEn: 'Handling', attrs: ['handling'] },
      { key: 'positioning', labelId: 'Posisi', labelEn: 'Positioning', attrs: ['positioning', 'decisions'] },
      { key: 'composure', labelId: 'Ketenangan', labelEn: 'Composure', attrs: ['composure', 'determination'] },
      { key: 'distribution', labelId: 'Distribusi', labelEn: 'Distribution', attrs: ['passing', 'vision', 'firstTouch'] },
      { key: 'athleticism', labelId: 'Atletis', labelEn: 'Athleticism', attrs: ['agility', 'strength', 'acceleration'] },
    ];
    return defs.map((d) => {
      const m = computeAxisMetric(player, scoutView, d.attrs);
      return { key: d.key, labelId: d.labelId, labelEn: d.labelEn, value: m.value, displayRange: m.displayRange };
    });
  }

  const defs: Array<{ key: string; labelId: string; labelEn: string; attrs: Array<keyof PlayerAttributes> }> = [
    { key: 'attacking', labelId: 'Serangan', labelEn: 'Attacking', attrs: ['finishing', 'longShots', 'offTheBall'] },
    { key: 'playmaking', labelId: 'Kreativitas', labelEn: 'Playmaking', attrs: ['passing', 'vision', 'crossing'] },
    { key: 'technique', labelId: 'Teknik', labelEn: 'Technique', attrs: ['dribbling', 'firstTouch', 'agility'] },
    { key: 'defending', labelId: 'Bertahan', labelEn: 'Defending', attrs: ['tackling', 'positioning', 'strength'] },
    { key: 'mental', labelId: 'Mental', labelEn: 'Mental', attrs: ['decisions', 'composure', 'workRate', 'determination'] },
    { key: 'physical', labelId: 'Fisik', labelEn: 'Physical', attrs: ['pace', 'acceleration', 'stamina'] },
  ];
  return defs.map((d) => {
    const m = computeAxisMetric(player, scoutView, d.attrs);
    return { key: d.key, labelId: d.labelId, labelEn: d.labelEn, value: m.value, displayRange: m.displayRange };
  });
}

function computeBestTacticalFit(player: Player, userClub: Club): number {
  const slots = userClub.tactics.slots;
  if (!slots || slots.length === 0) return 75;
  let best = 0.45;
  for (const slot of slots) {
    const suit = getPositionSuitability(player.position, player.secondaryPositions, slot.position);
    if (suit > best) best = suit;
  }
  return Math.round(best * 100);
}

export function buildPlayerScoutComparisonProfile(
  player: Player,
  career: CareerState,
  useGoalkeeperProfile: boolean,
  precomputedUserNeeds?: SquadNeedProfile,
): PlayerScoutComparisonProfile {
  const userClub = career.clubs[career.userClubId];
  const userNeeds = precomputedUserNeeds ?? analyzeClubSquadNeeds(userClub, career.players);
  const club = player.clubId ? career.clubs[player.clubId] ?? null : null;
  const isOwned = player.clubId === career.userClubId;
  const isQueuedForScout = (career.scoutAssignments ?? []).some((a) => a.playerId === player.id);
  const scoutView = getPlayerScoutView(player, career, userNeeds.squadAvgCa);
  const knowledge = scoutView.knowledge;
  const isExact = knowledge >= 80;
  const hasPartialData = knowledge >= 15;

  const willingness = isOwned
    ? null
    : evaluatePlayerWillingness(player, userClub, career, 'PERMANENT', userNeeds);
  const isForeignForUser = isPlayerForeignForClub(player, userClub);
  const tacticalFitPct = computeBestTacticalFit(player, userClub);
  const avgRating =
    player.seasonStats.ratingCount > 0
      ? Number((player.seasonStats.ratingSum / player.seasonStats.ratingCount).toFixed(2))
      : null;

  const radarAxes = buildRadarAxesForPlayer(player, scoutView, useGoalkeeperProfile);

  // Estimate CA/PA strictly from fog-of-war scoutView (never leaking hidden stats!)
  const estCaMid = (scoutView.caMin + scoutView.caMax) / 2;
  const estPaMid = (scoutView.paMin + scoutView.paMax) / 2;
  const clubAvgCa = userNeeds.squadAvgCa;

  const estimatedAnnualCost = player.wageWeekly * 52;
  const budgetImpactPct =
    userClub.finances.transferBudget > 0 && !isOwned && player.clubId
      ? Math.round((player.marketValue / userClub.finances.transferBudget) * 100)
      : 0;

  // Deterministic Scout Score (0..100) respecting knowledge level
  let scoutScore = 50;
  if (hasPartialData) {
    const relQuality = (estCaMid - clubAvgCa) * 2.1 + 64;
    const upsideBonus = Math.max(0, estPaMid - estCaMid) * (player.age <= 23 ? 1.05 : 0.45);
    const fitBonus = (tacticalFitPct - 70) * 0.25;
    const ageFactor = player.age >= 33 ? -6 : player.age <= 23 ? 4 : 1;
    const bargainBonus =
      !isOwned && (!player.clubId || player.contractYears <= 1) ? 5 : budgetImpactPct > 110 ? -6 : 0;
    const willBonus = willingness
      ? willingness.level === 'EAGER'
        ? 4
        : willingness.level === 'INTERESTED'
        ? 2
        : willingness.level === 'UNLIKELY'
        ? -6
        : willingness.level === 'REJECTED'
        ? -12
        : 0
      : 2;
    scoutScore = Math.max(32, Math.min(98, Math.round(relQuality + upsideBonus + fitBonus + ageFactor + bargainBonus + willBonus)));
  }

  const scoutGrade: PlayerScoutComparisonProfile['scoutGrade'] = hasPartialData
    ? getScoutLetterGrade(scoutScore)
    : '?';

  // Generate honest Pros & Cons (strictly grounded in observable knowledge)
  const pros: ScoutBulletItem[] = [];
  const cons: ScoutBulletItem[] = [];

  if (!hasPartialData) {
    cons.push({
      id: 'unscouted',
      severity: 'high',
      textId: 'Belum ada laporan scout — atribut & potensi belum terverifikasi.',
      textEn: 'Unscouted player — attributes and true potential are not yet verified.',
    });
  } else {
    if (scoutView.caStars >= 4) {
      pros.push({
        id: 'elite_ca',
        severity: 'high',
        textId: isExact
          ? `Kualitas instan sangat kuat untuk skuad Anda (${scoutView.caStars.toFixed(1)}★ CA · ${scoutView.caText}).`
          : `Estimasi kualitas sangat kuat untuk tim inti (${scoutView.caStars.toFixed(1)}★ · CA ${scoutView.caText}).`,
        textEn: isExact
          ? `Immediate first-team upgrade (${scoutView.caStars.toFixed(1)}★ CA · ${scoutView.caText}).`
          : `Estimated top-level quality for your XI (${scoutView.caStars.toFixed(1)}★ · CA ${scoutView.caText}).`,
      });
    } else if (scoutView.caStars <= 2.5) {
      cons.push({
        id: 'low_ca',
        severity: 'medium',
        textId: `Kemampuan saat ini masih di bawah standar starter utama (${scoutView.caStars.toFixed(1)}★).`,
        textEn: `Current ability sits below regular first-team standard (${scoutView.caStars.toFixed(1)}★).`,
      });
    }

    if (player.age <= 23 && estPaMid - estCaMid >= 6) {
      pros.push({
        id: 'high_ceiling',
        severity: 'high',
        textId: `Potensi perkembangan tinggi di usia ${player.age} tahun (PA ${scoutView.paText}).`,
        textEn: `High development ceiling at age ${player.age} (PA ${scoutView.paText}).`,
      });
    }

    if (isExact) {
      const sortedAxes = [...radarAxes].sort((a, b) => b.value - a.value);
      const strongest = sortedAxes[0];
      const weakest = sortedAxes[sortedAxes.length - 1];
      if (strongest && strongest.value >= 13.5) {
        pros.push({
          id: `axis_strong_${strongest.key}`,
          severity: 'high',
          textId: `Menonjol di aspek ${strongest.labelId} (${strongest.displayRange}/20).`,
          textEn: `Standout profile in ${strongest.labelEn} (${strongest.displayRange}/20).`,
        });
      }
      if (weakest && weakest.value <= 9.5) {
        cons.push({
          id: `axis_weak_${weakest.key}`,
          severity: 'medium',
          textId: `Relatif lemah di aspek ${weakest.labelId} (${weakest.displayRange}/20).`,
          textEn: `Noticeable weakness in ${weakest.labelEn} (${weakest.displayRange}/20).`,
        });
      }
    } else {
      cons.push({
        id: 'partial_knowledge',
        severity: 'medium',
        textId: `Pengetahuan scout baru ${knowledge}% — kirim scout untuk membuka angka pasti.`,
        textEn: `Scout knowledge is only ${knowledge}% — dispatch scouts to verify exact attributes.`,
      });
    }
  }

  // Observable facts independent of fog-of-war (tactics, form, contract, age, finance, willingness)
  if (tacticalFitPct >= 92) {
    pros.push({
      id: 'tactical_fit',
      severity: 'medium',
      textId: `Cocok langsung ke skema ${userClub.tactics.formation} (${tacticalFitPct}% fit).`,
      textEn: `Natural tactical fit for your ${userClub.tactics.formation} system (${tacticalFitPct}% fit).`,
    });
  } else if (tacticalFitPct < 75) {
    cons.push({
      id: 'tactical_mismatch',
      severity: 'medium',
      textId: `Posisi ${player.position} kurang ideal di formasi aktif ${userClub.tactics.formation} (${tacticalFitPct}%).`,
      textEn: `${player.position} role is an awkward fit in your active ${userClub.tactics.formation} (${tacticalFitPct}%).`,
    });
  }

  if (avgRating !== null && player.seasonStats.apps >= 4) {
    if (avgRating >= 7.15) {
      pros.push({
        id: 'hot_form',
        severity: 'high',
        textId: `Performa musim ini sangat konsisten (Rating ${avgRating.toFixed(2)} dari ${player.seasonStats.apps} laga).`,
        textEn: `Strong season form (${avgRating.toFixed(2)} avg rating across ${player.seasonStats.apps} apps).`,
      });
    } else if (avgRating < 6.55) {
      cons.push({
        id: 'cold_form',
        severity: 'medium',
        textId: `Performa musim ini sedang menurun (Rating ${avgRating.toFixed(2)}).`,
        textEn: `Subpar current campaign form (${avgRating.toFixed(2)} avg rating).`,
      });
    }
  }

  if (!isOwned) {
    if (!player.clubId) {
      pros.push({
        id: 'free_agent',
        severity: 'high',
        textId: 'Berstatus Bebas Transfer — bisa direkrut tanpa biaya transfer.',
        textEn: 'Free Agent — available with zero transfer fee.',
      });
    } else if (player.contractYears <= 1) {
      pros.push({
        id: 'contract_expiring',
        severity: 'high',
        textId: 'Sisa kontrak ≤1 tahun — peluang negosiasi murah atau Pra-Kontrak Bosman.',
        textEn: 'Contract expires within 1 year — bargain leverage or Bosman pre-contract option.',
      });
    }

    if (budgetImpactPct > 95) {
      cons.push({
        id: 'over_budget',
        severity: 'high',
        textId: `Nilai pasar (${budgetImpactPct}% bujet) mendekati/melampaui anggaran transfer klub.`,
        textEn: `Valuation (${budgetImpactPct}% of budget) stretches or exceeds transfer funds.`,
      });
    }

    if (willingness) {
      if (willingness.level === 'EAGER' || willingness.level === 'INTERESTED') {
        pros.push({
          id: 'willing',
          severity: 'medium',
          textId: willingness.reasonId,
          textEn: willingness.reasonEn,
        });
      } else if (willingness.level === 'UNLIKELY' || willingness.level === 'REJECTED') {
        cons.push({
          id: 'unwilling',
          severity: 'high',
          textId: willingness.reasonId,
          textEn: willingness.reasonEn,
        });
      }
    }

    if (isForeignForUser) {
      cons.push({
        id: 'foreign_slot',
        severity: 'medium',
        textId: `Menggunakan kuota pemain asing (${player.nationality}).`,
        textEn: `Occupies a foreign player registration slot (${player.nationality}).`,
      });
    }
  }

  if (player.age >= 32) {
    cons.push({
      id: 'aging_curve',
      severity: 'medium',
      textId: `Usia ${player.age} tahun — risiko penurunan fisik & nilai jual kembali rendah.`,
      textEn: `Age ${player.age} — physical decline risk and minimal resale value.`,
    });
  }

  if (player.injuryDays > 0) {
    cons.push({
      id: 'currently_injured',
      severity: 'high',
      textId: `Sedang cedera (${player.injuryDays} hari pemulihan tersisa).`,
      textEn: `Currently injured (${player.injuryDays} recovery days remaining).`,
    });
  }

  return {
    player,
    club,
    isOwned,
    isQueuedForScout,
    scoutView,
    knowledge,
    isExact,
    hasPartialData,
    scoutScore,
    scoutGrade,
    willingness,
    isForeignForUser,
    tacticalFitPct,
    avgRating,
    radarAxes,
    pros: pros.slice(0, 5),
    cons: cons.slice(0, 5),
    estimatedAnnualCost,
    budgetImpactPct,
  };
}

export function buildAttributeComparisonRows(
  profileA: PlayerScoutComparisonProfile,
  profileB: PlayerScoutComparisonProfile,
  includeGoalkeeping: boolean,
): AttributeComparisonRow[] {
  return COMPARISON_ATTRIBUTE_DEFS.filter(
    (def) => includeGoalkeeping || def.group !== 'GOALKEEPING',
  ).map((def) => {
    const displayA = profileA.scoutView.maskAttribute(profileA.player.attributes[def.key], def.key);
    const displayB = profileB.scoutView.maskAttribute(profileB.player.attributes[def.key], def.key);
    const exactA = profileA.knowledge >= 80 ? profileA.player.attributes[def.key] : null;
    const exactB = profileB.knowledge >= 80 ? profileB.player.attributes[def.key] : null;

    let delta: number | null = null;
    let leader: AttributeComparisonRow['leader'] = 'UNKNOWN';
    if (exactA !== null && exactB !== null) {
      delta = exactA - exactB;
      leader = delta > 0 ? 'A' : delta < 0 ? 'B' : 'TIE';
    } else if (profileA.hasPartialData && profileB.hasPartialData) {
      const midA = parseMaskedMidpoint(displayA);
      const midB = parseMaskedMidpoint(displayB);
      if (midA !== null && midB !== null) {
        if (midA - midB >= 2.5) leader = 'A';
        else if (midB - midA >= 2.5) leader = 'B';
        else leader = 'TIE';
      }
    }

    return {
      key: def.key,
      group: def.group,
      labelId: def.labelId,
      labelEn: def.labelEn,
      displayA,
      displayB,
      exactA,
      exactB,
      delta,
      leader,
    };
  });
}

export function buildScoutComparisonVerdict(
  a: PlayerScoutComparisonProfile,
  b: PlayerScoutComparisonProfile,
): ScoutComparisonVerdict {
  const bothPartiallyKnown = a.hasPartialData && b.hasPartialData;
  const bothExact = a.isExact && b.isExact;

  const caMidA = (a.scoutView.caMin + a.scoutView.caMax) / 2;
  const caMidB = (b.scoutView.caMin + b.scoutView.caMax) / 2;
  const paMidA = (a.scoutView.paMin + a.scoutView.paMax) / 2;
  const paMidB = (b.scoutView.paMin + b.scoutView.paMax) / 2;

  const instantImpactWinner: ScoutComparisonVerdict['instantImpactWinner'] = !bothPartiallyKnown
    ? 'UNCERTAIN'
    : Math.abs(caMidA - caMidB) < 1.5
    ? 'TIE'
    : caMidA > caMidB
    ? 'A'
    : 'B';

  const longTermScoreA = paMidA + (26 - Math.min(34, a.player.age)) * 0.9;
  const longTermScoreB = paMidB + (26 - Math.min(34, b.player.age)) * 0.9;
  const longTermValueWinner: ScoutComparisonVerdict['longTermValueWinner'] = !bothPartiallyKnown
    ? 'UNCERTAIN'
    : Math.abs(longTermScoreA - longTermScoreB) < 2
    ? 'TIE'
    : longTermScoreA > longTermScoreB
    ? 'A'
    : 'B';

  const totalCostA = (a.isOwned || !a.player.clubId ? 0 : a.player.marketValue) + a.estimatedAnnualCost * 2;
  const totalCostB = (b.isOwned || !b.player.clubId ? 0 : b.player.marketValue) + b.estimatedAnnualCost * 2;
  const financialEfficiencyWinner: ScoutComparisonVerdict['financialEfficiencyWinner'] =
    Math.abs(totalCostA - totalCostB) < 150_000_000
      ? 'TIE'
      : totalCostA < totalCostB
      ? 'A'
      : 'B';

  let overallWinner: ScoutComparisonVerdict['overallWinner'] = 'TIE';
  if (!bothPartiallyKnown) {
    overallWinner = 'UNCERTAIN';
  } else if (a.scoutScore - b.scoutScore >= 3) {
    overallWinner = 'A';
  } else if (b.scoutScore - a.scoutScore >= 3) {
    overallWinner = 'B';
  }

  let headlineId = '';
  let headlineEn = '';
  let summaryId = '';
  let summaryEn = '';

  if (overallWinner === 'UNCERTAIN') {
    const missingName = !a.hasPartialData && !b.hasPartialData
      ? `${a.player.name} & ${b.player.name}`
      : !a.hasPartialData
      ? a.player.name
      : b.player.name;
    headlineId = `Perlu Laporan Scout Tambahan untuk ${missingName}`;
    headlineEn = `Additional Scouting Needed for ${missingName}`;
    summaryId = `Data atribut untuk ${missingName} belum terbuka penuh. Gunakan tombol Scout Langsung di bawah untuk memverifikasi CA, potensi, dan kelemahan sebelum mengambil keputusan transfer.`;
    summaryEn = `Full attribute data for ${missingName} is still masked. Use the direct Scout buttons below to verify current ability, potential, and flaws before committing to a bid.`;
  } else if (overallWinner === 'TIE') {
    headlineId = `Sangat Seimbang — ${a.player.name} vs ${b.player.name}`;
    headlineEn = `Evenly Matched — ${a.player.name} vs ${b.player.name}`;
    summaryId =
      financialEfficiencyWinner === 'A'
        ? `Kedua pemain memiliki nilai rekomendasi setara (Grade ${a.scoutGrade} vs ${b.scoutGrade}), namun ${a.player.name} menawarkan struktur biaya yang lebih efisien.`
        : financialEfficiencyWinner === 'B'
        ? `Kedua pemain memiliki nilai rekomendasi setara (Grade ${a.scoutGrade} vs ${b.scoutGrade}), namun ${b.player.name} menawarkan struktur biaya yang lebih efisien.`
        : `Kedua kandidat setara secara kualitas dan nilai kontrak. Putuskan berdasarkan kecocokan peran taktik dan profil usia yang paling Anda butuhkan.`;
    summaryEn =
      financialEfficiencyWinner === 'A'
        ? `Both candidates grade evenly (${a.scoutGrade} vs ${b.scoutGrade}), though ${a.player.name} offers a more cost-effective financial package.`
        : financialEfficiencyWinner === 'B'
        ? `Both candidates grade evenly (${a.scoutGrade} vs ${b.scoutGrade}), though ${b.player.name} offers a more cost-effective financial package.`
        : `Both players are closely matched across quality and cost. Let tactical role preference and squad age profile guide your choice.`;
  } else {
    const win = overallWinner === 'A' ? a : b;
    const lose = overallWinner === 'A' ? b : a;
    headlineId = `Rekomendasi Kepala Scout: ${win.player.name} (Grade ${win.scoutGrade})`;
    headlineEn = `Chief Scout Recommendation: ${win.player.name} (Grade ${win.scoutGrade})`;

    const reasonBitsId: string[] = [];
    const reasonBitsEn: string[] = [];
    if (instantImpactWinner === overallWinner) {
      reasonBitsId.push('dampak langsung lebih tinggi di tim utama');
      reasonBitsEn.push('stronger immediate first-team impact');
    }
    if (longTermValueWinner === overallWinner) {
      reasonBitsId.push('nilai potensi jangka panjang lebih menjanjikan');
      reasonBitsEn.push('higher long-term upside');
    }
    if (financialEfficiencyWinner === overallWinner) {
      reasonBitsId.push('paket biaya lebih hemat');
      reasonBitsEn.push('better financial efficiency');
    }
    if (reasonBitsId.length === 0) {
      reasonBitsId.push('keseimbangan kecocokan taktik dan kualitas menyeluruh lebih baik');
      reasonBitsEn.push('better overall tactical fit and all-round profile');
    }

    summaryId = `${win.player.name} mengungguli ${lose.player.name} (skor ${win.scoutScore} vs ${lose.scoutScore}) berkat ${reasonBitsId.join(', ')}.`;
    summaryEn = `${win.player.name} edges out ${lose.player.name} (score ${win.scoutScore} vs ${lose.scoutScore}) thanks to ${reasonBitsEn.join(', ')}.`;
  }

  let cautionId: string | null = null;
  let cautionEn: string | null = null;
  if (!bothExact) {
    const partialList: string[] = [];
    if (!a.isExact) partialList.push(`${a.player.name} (${a.knowledge}%)`);
    if (!b.isExact) partialList.push(`${b.player.name} (${b.knowledge}%)`);
    cautionId = `Sebagian data masih berupa estimasi scout: ${partialList.join(' · ')}. Garis putus-putus pada radar menandakan ketidakpastian.`;
    cautionEn = `Some figures remain scout estimates: ${partialList.join(' · ')}. Dashed radar lines indicate unverified ranges.`;
  }

  return {
    overallWinner,
    instantImpactWinner,
    longTermValueWinner,
    financialEfficiencyWinner,
    headlineId,
    headlineEn,
    summaryId,
    summaryEn,
    cautionId,
    cautionEn,
  };
}

export function getSuggestedComparePeers(
  anchorPlayer: Player,
  career: CareerState,
  limit = 8,
): Player[] {
  const anchorCat = getPositionCategory(anchorPlayer.position);
  const shortlistSet = new Set(career.shortlistIds);
  const all = Object.values(career.players).filter(
    (p) => p.id !== anchorPlayer.id && !p.isAcademy,
  );

  return all
    .map((p) => {
      let priority = 0;
      if (p.position === anchorPlayer.position) priority += 40;
      else if (getPositionCategory(p.position) === anchorCat) priority += 22;
      if (p.clubId === career.userClubId) priority += 26;
      if (shortlistSet.has(p.id)) priority += 20;
      priority += Math.max(0, 20 - Math.abs(p.ca - anchorPlayer.ca));
      return { p, priority };
    })
    .sort((x, y) => y.priority - x.priority || y.p.ca - x.p.ca)
    .slice(0, limit)
    .map((x) => x.p);
}

export function formatWillingnessLabel(
  level: PlayerWillingnessResult['level'] | null,
  lang: Language,
): { text: string; toneClass: string } {
  if (!level) {
    return {
      text: lang === 'id' ? 'Pemain Skuad Anda' : 'Your Squad Player',
      toneClass: 'text-[#10B981]',
    };
  }
  switch (level) {
    case 'EAGER':
      return { text: lang === 'id' ? 'Sangat Tertarik' : 'Very Eager', toneClass: 'text-[#10B981]' };
    case 'INTERESTED':
      return { text: lang === 'id' ? 'Tertarik Bergabung' : 'Interested', toneClass: 'text-[#38BDF8]' };
    case 'HESITANT':
      return { text: lang === 'id' ? 'Ragu-ragu' : 'Hesitant', toneClass: 'text-amber-300' };
    case 'UNLIKELY':
      return { text: lang === 'id' ? 'Kecil Kemungkinan' : 'Unlikely', toneClass: 'text-orange-400' };
    case 'REJECTED':
      return { text: lang === 'id' ? 'Menolak / Terkunci' : 'Not Interested', toneClass: 'text-red-400' };
  }
}

export function isSamePositionGroup(posA: Position, posB: Position): boolean {
  return getPositionCategory(posA) === getPositionCategory(posB);
}

// ============================================================================
// FM DIRECTOR OF FOOTBALL ADVISORY: FREE SIGNINGS, LOAN-IN & OFF-SCHEME EXITS
// ============================================================================

export interface FreeSigningRecommendation {
  player: Player;
  dealKind: 'FREE_AGENT' | 'BOSMAN';
  tacticalFitPct: number;
  bestRole: PlayerRole;
  fillsGap: boolean;
  grade: string;
  reasonId: string;
  reasonEn: string;
}

export interface LoanInRecommendation {
  player: Player;
  clubName: string;
  tacticalFitPct: number;
  bestRole: PlayerRole;
  fillsGap: boolean;
  estimatedLoanFee: number;
  estimatedWageWeekly: number;
  grade: string;
  reasonId: string;
  reasonEn: string;
}

export interface OffSchemeSquadRecommendation {
  player: Player;
  action: 'SELL' | 'LOAN_OUT';
  schemeFitPct: number;
  bestMatchingPos: Position;
  hasNaturalSlot: boolean;
  estimatedValue: number;
  reasonId: string;
  reasonEn: string;
}

export interface SquadRecruitmentAdvisory {
  freeTargets: FreeSigningRecommendation[];
  loanInTargets: LoanInRecommendation[];
  offSchemePlayers: OffSchemeSquadRecommendation[];
}

export function buildSquadRecruitmentAdvisory(
  career: CareerState,
  precomputedUserNeeds?: SquadNeedProfile,
  precomputedOwnSenior?: Player[],
  precomputedGaps?: SquadRecruitmentGap[],
): SquadRecruitmentAdvisory {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) {
    return { freeTargets: [], loanInTargets: [], offSchemePlayers: [] };
  }

  const allPlayers = Object.values(career.players);
  const ownSenior =
    precomputedOwnSenior ??
    allPlayers.filter((p) => p.clubId === userClub.id && !p.isAcademy && !p.isTrialist);
  const clubAvgCa =
    ownSenior.length > 0
      ? [...ownSenior]
          .sort((a, b) => b.ca - a.ca)
          .slice(0, 14)
          .reduce((s, p) => s + p.ca, 0) / Math.min(14, ownSenior.length)
      : 65;
  const userNeeds =
    precomputedUserNeeds ?? analyzeClubSquadNeeds(userClub, career.players, ownSenior);

  const slots = userClub.tactics?.slots ?? [];
  const formationPositions = new Set<Position>(slots.map((s) => s.position));
  const starterIds = new Set<string>(
    slots.map((s) => s.playerId).filter((id): id is string => Boolean(id)),
  );
  const gaps = precomputedGaps ?? analyzeRecruitmentSquadGaps(career, ownSenior, clubAvgCa);
  const gapPositions = new Set<Position>(gaps.map((g) => g.position));
  const gapCategories = new Set<PositionCategory>(gaps.map((g) => g.posCategory));
  const preContractIds = new Set((career.preContracts ?? []).map((pc) => pc.playerId));
  const activeLoanPlayerIds = new Set(
    (career.activeLoans ?? []).filter((l) => l.status === 'ACTIVE').map((l) => l.playerId),
  );

  // Helper: best tactical fit of any player against the club's active 11-slot scheme
  const computeSchemeFit = (
    p: Player,
  ): { fitPct: number; bestRole: PlayerRole; bestPos: Position; hasNaturalSlot: boolean } => {
    let bestScore = 0;
    let bestRole: PlayerRole = slots[0]?.role ?? 'BoxToBox';
    let bestPos: Position = slots[0]?.position ?? p.position;
    let hasNaturalSlot = false;
    for (const sl of slots) {
      if (sl.position === p.position || p.secondaryPositions?.includes(sl.position)) {
        hasNaturalSlot = true;
      }
      const posSuit = getPositionSuitability(p.position, p.secondaryPositions, sl.position);
      const roleFit = calculateRoleFit(p, sl.role, sl.position).score;
      const blended = Math.round(roleFit * 0.65 + posSuit * 100 * 0.35);
      if (blended > bestScore) {
        bestScore = blended;
        bestRole = sl.role;
        bestPos = sl.position;
      }
    }
    return { fitPct: clamp(bestScore, 20, 99), bestRole, bestPos, hasNaturalSlot };
  };

  // Phase 1: Single O(N) fast pass to shortlist top raw candidates before heavy scheme/pricing math
  const maxFreeWage = Math.max(userClub.finances.wageBudgetWeekly * 0.22, 1);
  const maxLoanFeeCap = Math.max(userClub.finances.transferBudget * 0.85, 500_000_000);
  const rawFreePool: Array<{
    p: Player;
    isFreeAgent: boolean;
    fillsExactGap: boolean;
    fillsCatGap: boolean;
    preScore: number;
  }> = [];
  const rawLoanPool: Array<{
    p: Player;
    seller: Club;
    fillsExactGap: boolean;
    fillsCatGap: boolean;
    preScore: number;
  }> = [];

  for (let i = 0; i < allPlayers.length; i++) {
    const p = allPlayers[i];
    if (p.clubId === userClub.id || p.isAcademy || p.isTrialist) continue;
    if (p.age > 34) continue;
    if (activeLoanPlayerIds.has(p.id)) continue;

    const isFreeAgent = p.clubId === null;
    const isBosman = !isFreeAgent && p.contractYears <= 1 && !preContractIds.has(p.id);

    if ((isFreeAgent || isBosman) && (p.ca >= clubAvgCa - 10 || p.dynamicPa >= clubAvgCa + 2)) {
      if (p.wageWeekly <= maxFreeWage) {
        const fillsExactGap = gapPositions.has(p.position);
        const fillsCatGap = fillsExactGap || gapCategories.has(getPositionCategory(p.position));
        const preScore =
          (isFreeAgent ? 18 : 10) +
          (fillsExactGap ? 26 : fillsCatGap ? 14 : 0) +
          (p.ca - clubAvgCa) * 2.1 +
          Math.max(0, p.dynamicPa - clubAvgCa) * 0.6 -
          Math.max(0, p.age - 30) * 3;
        rawFreePool.push({ p, isFreeAgent, fillsExactGap, fillsCatGap, preScore });
      }
    }

    if (p.clubId) {
      const seller = career.clubs[p.clubId];
      if (!seller) continue;
      const isGoodLoanProfile =
        p.loanListed ||
        (p.age <= 24 && seller.reputation >= userClub.reputation - 3 && p.ca >= clubAvgCa - 5);
      if (isGoodLoanProfile && (p.ca >= clubAvgCa - 8 || p.dynamicPa >= clubAvgCa + 4)) {
        const fillsExactGap = gapPositions.has(p.position);
        const fillsCatGap = fillsExactGap || gapCategories.has(getPositionCategory(p.position));
        const preScore =
          (p.loanListed ? 20 : 8) +
          (fillsExactGap ? 28 : fillsCatGap ? 14 : 0) +
          (p.ca - clubAvgCa) * 2.0 +
          Math.max(0, p.dynamicPa - p.ca) * 0.55;
        rawLoanPool.push({ p, seller, fillsExactGap, fillsCatGap, preScore });
      }
    }
  }

  rawFreePool.sort((a, b) => b.preScore - a.preScore);
  rawLoanPool.sort((a, b) => b.preScore - a.preScore);

  // Phase 2: Full tactical fit + willingness + pricing ONLY on top 90 finalists per bucket
  const freeCandidates: Array<FreeSigningRecommendation & { score: number }> = [];
  const freeLimit = Math.min(rawFreePool.length, 90);
  for (let i = 0; i < freeLimit; i++) {
    const { p, isFreeAgent, fillsExactGap, fillsCatGap, preScore } = rawFreePool[i];
    const will = evaluatePlayerWillingness(p, userClub, career, 'PERMANENT', userNeeds);
    if (will.level === 'REJECTED') continue;

    const fit = computeSchemeFit(p);
    const score =
      preScore +
      fit.fitPct * 0.45 +
      (will.level === 'EAGER' ? 10 : will.level === 'INTERESTED' ? 5 : -6);

    const reasonId = isFreeAgent
      ? fillsExactGap
        ? `Bebas transfer · Mengisi pos tipis ${p.position} (${fit.bestRole}, cocok ${fit.fitPct}%).`
        : `Agen bebas bernilai tinggi · Cocok ${fit.fitPct}% di peran ${fit.bestRole} tanpa biaya transfer.`
      : fillsExactGap
      ? `Kontrak ≤1 th (Bosman) · Solusi gratis untuk celah ${p.position} (${fit.bestRole}).`
      : `Kontrak segera habis · Bisa dinegosiasi gratis (Bosman) dengan kecocokan ${fit.fitPct}%.`;
    const reasonEn = isFreeAgent
      ? fillsExactGap
        ? `Free agent · Directly fills ${p.position} gap (${fit.bestRole}, ${fit.fitPct}% fit).`
        : `Zero-fee free agent · ${fit.fitPct}% tactical fit for ${fit.bestRole}.`
      : fillsExactGap
      ? `Expiring contract (Bosman) · Free solution for your ${p.position} gap (${fit.bestRole}).`
      : `Contract ≤1 yr · Available on a free Bosman pre-contract (${fit.fitPct}% fit).`;

    freeCandidates.push({
      player: p,
      dealKind: isFreeAgent ? 'FREE_AGENT' : 'BOSMAN',
      tacticalFitPct: fit.fitPct,
      bestRole: fit.bestRole,
      fillsGap: fillsExactGap || fillsCatGap,
      grade: getScoutLetterGrade(clamp(Math.round(52 + score * 0.48), 45, 96)),
      reasonId,
      reasonEn,
      score,
    });
  }

  const loanCandidates: Array<LoanInRecommendation & { score: number }> = [];
  const loanLimit = Math.min(rawLoanPool.length, 90);
  for (let i = 0; i < loanLimit; i++) {
    const { p, seller, fillsExactGap, fillsCatGap, preScore } = rawLoanPool[i];
    const loanWill = evaluatePlayerWillingness(p, userClub, career, 'LOAN', userNeeds);
    if (loanWill.level === 'REJECTED') continue;

    const price = computeDynamicAskingPrice(p, userClub, career);
    if (price.loanFee > maxLoanFeeCap) continue;

    const fit = computeSchemeFit(p);
    const score =
      preScore +
      fit.fitPct * 0.42 +
      (loanWill.level === 'EAGER' ? 10 : loanWill.level === 'INTERESTED' ? 6 : -5);

    const reasonId = p.loanListed
      ? fillsExactGap
        ? `Masuk daftar pinjam ${seller.shortName} · Tambal kebutuhan ${p.position} (${fit.fitPct}% cocok).`
        : `Tersedia dipinjam dari ${seller.name} · Siap rotasi instan di peran ${fit.bestRole}.`
      : fillsExactGap
      ? `Prospek muda ${seller.shortName} (${p.age} th) · Opsi pinjam hemat untuk posisi ${p.position}.`
      : `Talenta ${seller.shortName} berpotensi tinggi (PA ${p.dynamicPa}) yang cocok ${fit.fitPct}% di skema Anda.`;
    const reasonEn = p.loanListed
      ? fillsExactGap
        ? `Loan-listed by ${seller.shortName} · Plugs ${p.position} gap (${fit.fitPct}% fit).`
        : `Available on loan from ${seller.name} · Ready-made ${fit.bestRole} reinforcement.`
      : fillsExactGap
      ? `Young ${seller.shortName} talent (age ${p.age}) · Smart budget loan for ${p.position}.`
      : `High-upside ${seller.shortName} prospect fitting ${fit.fitPct}% into your system.`;

    loanCandidates.push({
      player: p,
      clubName: seller.name,
      tacticalFitPct: fit.fitPct,
      bestRole: fit.bestRole,
      fillsGap: fillsExactGap || fillsCatGap,
      estimatedLoanFee: price.loanFee,
      estimatedWageWeekly: Math.round(p.wageWeekly * 0.6),
      grade: getScoutLetterGrade(clamp(Math.round(50 + score * 0.5), 45, 96)),
      reasonId,
      reasonEn,
      score,
    });
  }

  // 3. OFF-SCHEME / SURPLUS OWN SQUAD PLAYERS (SELL OR LOAN OUT)
  const posBuckets = new Map<Position, Player[]>();
  for (const p of ownSenior) {
    const arr = posBuckets.get(p.position) ?? [];
    arr.push(p);
    posBuckets.set(p.position, arr);
  }
  for (const arr of posBuckets.values()) {
    arr.sort((a, b) => b.ca - a.ca);
  }

  const slotCountByPos = new Map<Position, number>();
  for (const sl of slots) {
    slotCountByPos.set(sl.position, (slotCountByPos.get(sl.position) ?? 0) + 1);
  }

  const offSchemeScored: Array<OffSchemeSquadRecommendation & { priority: number }> = [];
  for (const p of ownSenior) {
    // Don't flag core nailed-on starters unless their fit is genuinely poor
    const isStarter = starterIds.has(p.id);
    const fit = computeSchemeFit(p);
    const samePosList = posBuckets.get(p.position) ?? [p];
    const depthRank = samePosList.findIndex((x) => x.id === p.id) + 1;
    const neededAtPos = (slotCountByPos.get(p.position) ?? 0) + 1; // starters + 1 backup
    const isSurplusDepth = !isStarter && depthRank > Math.max(1, neededAtPos);
    const hasNoPositionInScheme = !formationPositions.has(p.position) && !fit.hasNaturalSlot;
    const lowFit = fit.fitPct < 62;
    const underLevel = !isStarter && p.ca < clubAvgCa - 5;
    const agingFringe = !isStarter && p.age >= 30 && p.ca <= clubAvgCa;
    const youthNeedsMinutes = !isStarter && p.age <= 22 && p.dynamicPa >= Math.max(p.ca + 7, clubAvgCa - 1);

    if (!hasNoPositionInScheme && !isSurplusDepth && !lowFit && !underLevel && !agingFringe && !youthNeedsMinutes) {
      continue;
    }
    if (isStarter && !hasNoPositionInScheme && fit.fitPct >= 56) {
      continue;
    }

    const action: 'SELL' | 'LOAN_OUT' =
      youthNeedsMinutes && !hasNoPositionInScheme ? 'LOAN_OUT' : 'SELL';

    let priority = 0;
    if (hasNoPositionInScheme) priority += 38;
    if (isSurplusDepth) priority += 24;
    if (lowFit) priority += Math.round((65 - fit.fitPct) * 1.1);
    if (agingFringe) priority += 20;
    if (underLevel) priority += 16;
    if (youthNeedsMinutes) priority += 22;
    if (p.transferListed || p.loanListed) priority += 6;

    let reasonId = '';
    let reasonEn = '';
    if (action === 'LOAN_OUT') {
      reasonId = isSurplusDepth
        ? `Prospek ${p.age} th (PA ${p.dynamicPa}) menumpuk di posisi ${p.position} — pinjamkan agar dapat jam terbang.`
        : `Pemain muda ${p.age} th (PA ${p.dynamicPa}) belum tembus XI inti — pinjamkan untuk akselerasi perkembangan.`;
      reasonEn = isSurplusDepth
        ? `Age ${p.age} prospect (PA ${p.dynamicPa}) blocked at ${p.position} — loan out for regular minutes.`
        : `Young talent (age ${p.age}, PA ${p.dynamicPa}) outside starting XI — loan out to accelerate growth.`;
    } else if (hasNoPositionInScheme) {
      reasonId = `Posisi alami ${p.position} tidak dipakai di formasi ${userClub.tactics.formation} (cocok ${fit.fitPct}%) — jual untuk dana transfer.`;
      reasonEn = `Natural ${p.position} does not exist in ${userClub.tactics.formation} (${fit.fitPct}% fit) — sell to reinvest.`;
    } else if (isSurplusDepth) {
      reasonId = `Pilihan ke-${depthRank} di pos ${p.position} dan di luar skema inti — jual untuk pangkas beban gaji.`;
      reasonEn = `#${depthRank} depth choice at ${p.position} outside your core rotation — sell to trim wages.`;
    } else if (agingFringe) {
      reasonId = `Usia ${p.age} th di luar XI inti (cocok ${fit.fitPct}%) — jual selagi masih memiliki nilai pasar.`;
      reasonEn = `Age ${p.age} fringe squad member (${fit.fitPct}% fit) — cash in while value remains.`;
    } else {
      reasonId = `Kecocokan taktik rendah (${fit.fitPct}%) terhadap peran ${userClub.tactics.formation} — pertimbangkan dilepas.`;
      reasonEn = `Low tactical fit (${fit.fitPct}%) for your ${userClub.tactics.formation} roles — consider moving on.`;
    }

    offSchemeScored.push({
      player: p,
      action,
      schemeFitPct: fit.fitPct,
      bestMatchingPos: fit.bestPos,
      hasNaturalSlot: fit.hasNaturalSlot,
      estimatedValue: p.marketValue,
      reasonId,
      reasonEn,
      priority,
    });
  }

  return {
    freeTargets: freeCandidates
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map(({ score: _s, ...rest }) => rest),
    loanInTargets: loanCandidates
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map(({ score: _s, ...rest }) => rest),
    offSchemePlayers: offSchemeScored
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 10)
      .map(({ priority: _p, ...rest }) => rest),
  };
}

function diffDaysSimple(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  return Math.round((Date.UTC(y2 || 2026, (m2 || 1) - 1, d2 || 1) - Date.UTC(y1 || 2026, (m1 || 1) - 1, d1 || 1)) / 86_400_000);
}

/**
 * Performance-Triggered Agent Contract Demands:
 * Triggers a realistic Inbox message from a player's agent requesting improved wage terms or
 * upgraded squad status when:
 * 1) A low-wage breakout player maintains >= 7.35 avg rating over 15+ appearances, OR
 * 2) A player attracts formal transfer bids from higher-reputation clubs.
 */
export function evaluateBreakoutAgentContractDemands(
  career: CareerState,
  opts?: { specificPlayerId?: string; interestedClub?: Club },
): boolean {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return false;

  const seniorSquad = Object.values(career.players).filter(
    (p) => p.clubId === userClub.id && !p.isAcademy && !p.isLoanedOut && !p.isTrialist,
  );
  if (seniorSquad.length === 0) return false;

  const sortedWages = [...seniorSquad].map((p) => p.wageWeekly).sort((a, b) => a - b);
  const clubMedianWage = sortedWages[Math.floor(sortedWages.length / 2)] || eurToBase(5_000);

  // Map active incoming bids from higher-reputation clubs
  const highRepBidClubByPlayer = new Map<string, Club>();
  for (const offer of career.incomingOffers ?? []) {
    if (offer.status === 'PENDING' || offer.status === 'REJECTED') {
      const buyer = career.clubs[offer.buyingClubId];
      if (buyer && buyer.reputation >= userClub.reputation + 5) {
        highRepBidClubByPlayer.set(offer.playerId, buyer);
      }
    }
  }
  if (opts?.specificPlayerId && opts.interestedClub && opts.interestedClub.reputation >= userClub.reputation + 5) {
    highRepBidClubByPlayer.set(opts.specificPlayerId, opts.interestedClub);
  }

  const candidates = opts?.specificPlayerId
    ? seniorSquad.filter((p) => p.id === opts.specificPlayerId)
    : seniorSquad;

  for (const p of candidates) {
    // 90-day cooldown per player & skip recently renewed contracts this season
    if (p.lastAgentDemandDate && diffDaysSimple(p.lastAgentDemandDate, career.currentDate) < 90) {
      continue;
    }
    if (p.lastContractRenewalSeason === career.season) continue;

    const apps = p.seasonStats?.apps ?? 0;
    const avgRating =
      (p.seasonStats?.ratingCount ?? 0) > 0
        ? (p.seasonStats?.ratingSum ?? 0) / (p.seasonStats?.ratingCount ?? 1)
        : 0;
    const expectedWage = calculateClubAwareWeeklyWage(p.ca, userClub);
    const isLowWage =
      p.wageWeekly < expectedWage * 0.78 || p.wageWeekly < clubMedianWage * 0.85;

    const isBreakoutPerformer = apps >= 15 && avgRating >= 7.35 && isLowWage;
    const bigClubSuitor = highRepBidClubByPlayer.get(p.id);
    const hasHighRepInterest = Boolean(bigClubSuitor) && (isLowWage || p.squadRole !== 'StarPlayer');

    if (!isBreakoutPerformer && !hasHighRepInterest) continue;

    const suggestedWage = Math.max(
      Math.round((p.wageWeekly * 1.32) / 500_000) * 500_000,
      Math.round((expectedWage * 0.96) / 500_000) * 500_000,
    );
    const currentRole: SquadRole = p.squadRole ?? 'SquadPlayer';
    const nextRoleLabelId =
      currentRole === 'Prospect' || currentRole === 'ImpactSub' || currentRole === 'SquadPlayer'
        ? 'Pemain Inti (Regular Starter)'
        : currentRole === 'RegularStarter'
        ? 'Pemain Penting (Important Player)'
        : 'Pemain Bintang (Star Player)';
    const nextRoleLabelEn =
      currentRole === 'Prospect' || currentRole === 'ImpactSub' || currentRole === 'SquadPlayer'
        ? 'Regular Starter'
        : currentRole === 'RegularStarter'
        ? 'Important Player'
        : 'Star Player';

    const msgId = `msg_agent_demand_${p.id}_${career.season}_${career.currentDate.slice(0, 7)}`;
    if (career.inbox.some((m) => m.id === msgId)) continue;

    const titleId = isBreakoutPerformer
      ? `Permintaan Kontrak Baru: Agen ${p.name} Minta Kenaikan Gaji`
      : `Tuntutan Agen ${p.name}: Minat dari ${bigClubSuitor!.name}`;
    const titleEn = isBreakoutPerformer
      ? `New Contract Request: ${p.name}'s Agent Seeks Improved Terms`
      : `Agent Demand (${p.name}): Interest from ${bigClubSuitor!.name}`;

    const bodyId = isBreakoutPerformer
      ? `Perwakilan ${p.name} menghubungi manajemen klub menyusul performa gemilangnya (rata-rata ${avgRating.toFixed(2)} dalam ${apps} laga). Mengingat gajinya saat ini berada di bawah standar kontribusinya, agen meminta negosiasi kontrak baru di kisaran ${Math.round(suggestedWage / 1_000_000)} jt/pekan atau peningkatan status menjadi ${nextRoleLabelId}.`
      : `Agen ${p.name} menyampaikan bahwa minat serius dari klub bereputasi lebih tinggi seperti ${bigClubSuitor!.name} telah menarik perhatian kliennya. Untuk menjaga komitmen ${p.name} tetap di ${userClub.name}, mereka meminta pembaruan kontrak serta status ${nextRoleLabelId}.`;

    const bodyEn = isBreakoutPerformer
      ? `${p.name}'s representative has contacted the club following an outstanding run of form (${avgRating.toFixed(2)} average rating across ${apps} appearances). Because his current wages sit well below his on-pitch impact, his agent is requesting improved contract terms (~${Math.round(suggestedWage / 1_000_000)}M IDR/wk) or an upgrade to ${nextRoleLabelEn}.`
      : `${p.name}'s agent informed the board that serious transfer interest from higher-reputation side ${bigClubSuitor!.name} has turned his client's head. To keep ${p.name} committed to ${userClub.name}, they are asking for improved wage terms and ${nextRoleLabelEn} status.`;

    p.lastAgentDemandDate = career.currentDate;
    career.inbox.unshift({
      id: msgId,
      date: career.currentDate,
      read: false,
      category: 'Transfer',
      senderName: `${p.name.split(' ')[0]}'s Agent`,
      senderRoleId: 'Agen Pemain · Permintaan Kontrak',
      senderRoleEn: 'Player Agent · Contract Request',
      titleId,
      titleEn,
      bodyId,
      bodyEn,
      relatedPlayerId: p.id,
      relatedClubId: bigClubSuitor?.id ?? userClub.id,
    });
    return true;
  }

  return false;
}

export interface TidySeniorSquadResult {
  demotedToU21Count: number;
  loanListedCount: number;
  demotedNames: string[];
  loanListedNames: string[];
  remainingSeniorCount: number;
}

/**
 * Enforces a realistic senior squad cap (default 25 for 1-click cleanup, 27-28 for engine cap):
 * 1. Routes excess U-21 prospects (age <= 20 below senior starter OVR threshold) into the U-21 / Academy pool.
 * 2. Optionally loan-lists surplus fringe senior players beyond maxSenior so existing saves stay lean and realistic.
 * Preserves Starting XI slots, keeps at least 2 senior GKs, and syncs bench & unique squad numbers.
 */
export function enforceSeniorSquadCapForClub(
  club: Club,
  players: Record<string, Player>,
  options?: { maxSenior?: number; loanListSurplus?: boolean },
): TidySeniorSquadResult {
  const maxSenior = options?.maxSenior ?? 25;
  const loanListSurplus = options?.loanListSurplus ?? true;
  const clubPlayers = Object.values(players).filter((p) => p && p.clubId === club.id);
  const seniorPlayers = clubPlayers.filter((p) => !p.isAcademy);

  const starterIds = new Set(
    (club.tactics?.slots ?? []).map((s) => s.playerId).filter(Boolean) as string[],
  );
  const top11Sorted = [...seniorPlayers].sort((a, b) => b.ca - a.ca);
  const starterThreshold =
    top11Sorted.length > 0
      ? Math.round(
          top11Sorted.slice(0, Math.min(11, top11Sorted.length)).reduce((s, p) => s + p.ca, 0) /
            Math.min(11, top11Sorted.length),
        ) - 4
      : Math.max(52, (club.reputation ?? 65) - 6);

  let seniorCount = seniorPlayers.length;
  let seniorGkCount = seniorPlayers.filter((p) => p.position === 'GK').length;
  const demotedNames: string[] = [];
  const loanListedNames: string[] = [];

  // Pass 1: Route non-starter U-21 prospects (age <= 20 below senior starter threshold) to U-21 / Academy pool
  const u21Candidates = seniorPlayers
    .filter((p) => !starterIds.has(p.id) && p.age <= 20 && p.ca < starterThreshold)
    .sort((a, b) => a.ca - b.ca);

  for (const p of u21Candidates) {
    if (seniorCount <= Math.min(23, maxSenior)) break;
    if (p.position === 'GK' && seniorGkCount <= 2) continue;
    const assignedNum = assignUniqueShirtNumber(players, club.id, p.position, undefined, p.id, {
      club,
      isAcademy: true,
      age: p.age,
    });
    players[p.id] = {
      ...p,
      isAcademy: true,
      squadRole: 'Prospect',
      shirtNumber: assignedNum,
    };
    demotedNames.push(p.name);
    seniorCount -= 1;
    if (p.position === 'GK') seniorGkCount -= 1;
  }

  // Pass 2: If still above maxSenior, route remaining non-starter age <= 20 players to U-21 pool
  if (seniorCount > maxSenior) {
    const extraU21 = Object.values(players)
      .filter((p) => p && p.clubId === club.id && !p.isAcademy && !starterIds.has(p.id) && p.age <= 20)
      .sort((a, b) => a.ca - b.ca);
    for (const p of extraU21) {
      if (seniorCount <= maxSenior) break;
      if (p.position === 'GK' && seniorGkCount <= 2) continue;
      const assignedNum = assignUniqueShirtNumber(players, club.id, p.position, undefined, p.id, {
        club,
        isAcademy: true,
        age: p.age,
      });
      players[p.id] = {
        ...p,
        isAcademy: true,
        squadRole: 'Prospect',
        shirtNumber: assignedNum,
      };
      demotedNames.push(p.name);
      seniorCount -= 1;
      if (p.position === 'GK') seniorGkCount -= 1;
    }
  }

  // Pass 3: If senior count still exceeds maxSenior, loan-list surplus fringe players cleanly
  if (loanListSurplus && seniorCount > maxSenior) {
    const surplusNeeded = seniorCount - maxSenior;
    const fringeCandidates = Object.values(players)
      .filter(
        (p) =>
          p &&
          p.clubId === club.id &&
          !p.isAcademy &&
          !starterIds.has(p.id) &&
          !p.loanListed &&
          !p.isLoanedOut,
      )
      .sort((a, b) => a.ca - b.ca || b.age - a.age);

    let listed = 0;
    for (const p of fringeCandidates) {
      if (listed >= surplusNeeded) break;
      if (p.position === 'GK' && seniorGkCount <= 2) continue;
      players[p.id] = {
        ...p,
        loanListed: true,
      };
      loanListedNames.push(p.name);
      listed += 1;
      if (p.position === 'GK') seniorGkCount -= 1;
    }
  }

  // Sync senior benchIds so demoted U-21 players don't stay stale in senior matchday bench
  if (club.tactics) {
    const validSeniorBench = (club.tactics.benchIds ?? []).filter((id) => {
      const pl = players[id];
      return pl && pl.clubId === club.id && !pl.isAcademy && !starterIds.has(id);
    });
    const benchSet = new Set(validSeniorBench);
    if (validSeniorBench.length < 9) {
      const refill = Object.values(players)
        .filter(
          (p) =>
            p &&
            p.clubId === club.id &&
            !p.isAcademy &&
            !starterIds.has(p.id) &&
            !benchSet.has(p.id) &&
            (p.injuryDays ?? 0) === 0,
        )
        .sort((a, b) => b.ca - a.ca);
      for (const cand of refill) {
        if (validSeniorBench.length >= 9) break;
        validSeniorBench.push(cand.id);
        benchSet.add(cand.id);
      }
    }
    club.tactics = {
      ...club.tactics,
      benchIds: validSeniorBench,
    };
  }

  // Keep unique squad numbers across the club
  const updatedClubPlayers = Object.values(players).filter((p) => p && p.clubId === club.id);
  assignAuthenticClubSquadNumbers(club, updatedClubPlayers, { forceReassignAll: false });

  return {
    demotedToU21Count: demotedNames.length,
    loanListedCount: loanListedNames.length,
    demotedNames,
    loanListedNames,
    remainingSeniorCount: seniorCount,
  };
}



