import type {
  ActiveLoanAgreement,
  CareerState,
  Club,
  Player,
  Position,
  SquadRole,
} from '../../types/game';
import { getGlobalClubSeedById } from '../../data/globalLeagues';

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
