import {
  ALL_GLOBAL_CLUBS,
  GLOBAL_NATIONS,
  getAllGlobalClubSeeds,
  getLeagueMeta,
  getNationById,
} from '../data/globalLeagues';
import { eurToBase } from '../i18n/translations';
import {
  ApplyPackSummary,
  ConflictResolutionMode,
  DatabaseClubEntry,
  DatabasePack,
  DatabasePlayerEntry,
  ImportRowIssue,
  ImportValidationResult,
  LeagueCoverageItem,
  LeagueCoverageReport,
  MediaAssetRecord,
  ProfileCoverageSummary,
  TransferPatchEntry,
  TransferPatchType,
} from '../types/database';
import {
  CareerState,
  Club,
  NationId,
  Player,
  PlayerAttributes,
  PlayerCareerHistoryEntry,
  PlayerRole,
  Position,
  WorldLeagueId,
} from '../types/game';
import { generatePhysicalBio } from './playerProfileEngine';
import {
  buildAutoTactics,
  calculateMarketValue,
  calculateWeeklyWage,
  MAX_REALISTIC_PLAYER_VALUE_EUR,
} from './worldGenerator';
import {
  calculateCalibratedWeeklyWage,
  reconcileClubWageStructure,
  resolveInitialContractYears,
} from './contractEconomyEngine';
import {
  bulkUpsertMediaAssets,
  normalizeMediaTarget,
  sanitizeExternalImageUrl,
} from '../services/databasePackStore';

const MAX_IMPORT_BYTES = 15 * 1024 * 1024; // 15 MB text cap
const MAX_IMPORT_ROWS = 25_000;

const VALID_POSITIONS: Position[] = ['GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];

function deterministicHash(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function normalizeName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|afc|fk|sk|cd|ud|sd|rc|club|de|la|el|the|real|sporting|united|city|town)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePosition(raw: unknown): Position | null {
  const s = String(raw ?? '').trim().toUpperCase();
  if (!s) return null;
  if ((VALID_POSITIONS as string[]).includes(s)) return s as Position;
  const map: Record<string, Position> = {
    GOALKEEPER: 'GK',
    G: 'GK',
    SW: 'CB',
    DEF: 'CB',
    DF: 'CB',
    DEFENDER: 'CB',
    LWB: 'LB',
    RWB: 'RB',
    CDM: 'DM',
    MID: 'CM',
    MF: 'CM',
    MIDFIELDER: 'CM',
    CAM: 'AM',
    LM: 'LW',
    RM: 'RW',
    WINGER: 'LW',
    CF: 'ST',
    FW: 'ST',
    FWD: 'ST',
    FORWARD: 'ST',
    STRIKER: 'ST',
    ATT: 'ST',
  };
  return map[s] ?? null;
}

function normalizeFoot(raw: unknown): 'Right' | 'Left' | 'Either' | undefined {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return undefined;
  if (s.startsWith('l') || s === 'kiri') return 'Left';
  if (s.startsWith('b') || s.startsWith('e') || s.includes('both') || s.includes('dua')) return 'Either';
  if (s.startsWith('r') || s === 'kanan') return 'Right';
  return undefined;
}

interface ClubMatchCandidate {
  id: string;
  name: string;
  shortName: string;
  leagueId: WorldLeagueId;
  normFull: string;
  normClean: string;
}

let cachedCandidates: ClubMatchCandidate[] | null = null;

function getClubCandidates(): ClubMatchCandidate[] {
  if (cachedCandidates) return cachedCandidates;
  cachedCandidates = getAllGlobalClubSeeds().map((c) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    leagueId: c.worldLeagueId,
    normFull: normalizeMediaTarget(c.name),
    normClean: normalizeName(c.name),
  }));
  return cachedCandidates;
}

export function matchClubToSeed(
  rawClubId: string | undefined,
  rawClubName: string,
  extraAliases?: Record<string, string>,
): { clubId?: string; confidence: 'EXACT_ID' | 'EXACT_NAME' | 'FUZZY' | 'NONE' } {
  const candidates = getClubCandidates();
  if (rawClubId) {
    const lowerId = rawClubId.trim().toLowerCase();
    const byId = candidates.find((c) => c.id.toLowerCase() === lowerId);
    if (byId) return { clubId: byId.id, confidence: 'EXACT_ID' };
  }

  const normKey = normalizeMediaTarget(rawClubName);
  if (!normKey) return { confidence: 'NONE' };

  if (extraAliases && extraAliases[normKey]) {
    return { clubId: extraAliases[normKey], confidence: 'EXACT_NAME' };
  }

  const byExactName = candidates.find(
    (c) => c.normFull === normKey || normalizeMediaTarget(c.shortName) === normKey,
  );
  if (byExactName) return { clubId: byExactName.id, confidence: 'EXACT_NAME' };

  const cleanTarget = normalizeName(rawClubName);
  if (!cleanTarget) return { confidence: 'NONE' };

  const byClean = candidates.find((c) => c.normClean === cleanTarget);
  if (byClean) return { clubId: byClean.id, confidence: 'FUZZY' };

  // Token containment match (best overlap >= 0.75)
  const targetTokens = new Set(cleanTarget.split(' ').filter((t) => t.length >= 2));
  if (targetTokens.size === 0) return { confidence: 'NONE' };

  let bestId: string | undefined;
  let bestScore = 0;
  for (const c of candidates) {
    const candTokens = c.normClean.split(' ').filter((t) => t.length >= 2);
    if (candTokens.length === 0) continue;
    let hits = 0;
    for (const t of candTokens) {
      if (targetTokens.has(t)) hits += 1;
    }
    const score = hits / Math.max(targetTokens.size, candTokens.length);
    if (score > bestScore && score >= 0.7) {
      bestScore = score;
      bestId = c.id;
    }
  }
  if (bestId) return { clubId: bestId, confidence: 'FUZZY' };
  return { confidence: 'NONE' };
}

/** RFC-4180 CSV parser supporting quoted commas & escaped quotes. */
export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === ';') {
      // Support both comma and semicolon CSVs common in European/ID Excel exports
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      if (rows.length > MAX_IMPORT_ROWS + 1) break;
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

function getCsvVal(rowObj: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    if (rowObj[k] !== undefined && rowObj[k] !== '') return rowObj[k];
  }
  return '';
}

function parseOptionalNumber(raw: unknown, min: number, max: number): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const cleaned = String(raw).replace(/[,_\s€$£]/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return undefined;
  return Math.max(min, Math.min(max, num));
}

function parseRawObjectToPlayer(
  obj: Record<string, unknown>,
  rowIndex: number,
  errors: ImportRowIssue[],
  warnings: ImportRowIssue[],
  autoMatchedClubs: Record<string, string>,
  unmatchedSet: Set<string>,
  extraAliases?: Record<string, string>,
): DatabasePlayerEntry | null {
  // Normalize keys case-insensitively
  const lower: Record<string, string> = {};
  const attrBag: Partial<PlayerAttributes> = {};
  for (const [k, v] of Object.entries(obj)) {
    const lk = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (v !== null && v !== undefined && typeof v !== 'object') {
      lower[lk] = String(v).trim();
    }
  }
  // Support nested attributes object in JSON
  if (obj.attributes && typeof obj.attributes === 'object') {
    for (const [ak, av] of Object.entries(obj.attributes as Record<string, unknown>)) {
      const n = parseOptionalNumber(av, 1, 20);
      if (n !== undefined) {
        attrBag[ak as keyof PlayerAttributes] = Math.round(n);
      }
    }
  }

  const name = getCsvVal(lower, ['name', 'playername', 'fullname', 'nama']);
  if (!name) {
    errors.push({ row: rowIndex, severity: 'error', field: 'name', message: 'Nama pemain kosong.' });
    return null;
  }

  const clubName = getCsvVal(lower, ['clubname', 'club', 'team', 'teamname', 'klub']);
  const rawClubId = getCsvVal(lower, ['clubid', 'idclub', 'gtclubid']);
  if (!clubName && !rawClubId) {
    errors.push({
      row: rowIndex,
      severity: 'error',
      field: 'clubName',
      message: 'Nama atau ID klub wajib diisi.',
      playerName: name,
    });
    return null;
  }

  const rawPos = getCsvVal(lower, ['position', 'pos', 'posisi']);
  const position = normalizePosition(rawPos);
  if (!position) {
    errors.push({
      row: rowIndex,
      severity: 'error',
      field: 'position',
      message: `Posisi tidak dikenali: "${rawPos}".`,
      playerName: name,
    });
    return null;
  }

  const ageRaw = parseOptionalNumber(getCsvVal(lower, ['age', 'usia', 'umur']), 15, 45);
  const age = ageRaw !== undefined ? Math.round(ageRaw) : 23;
  if (ageRaw === undefined) {
    warnings.push({
      row: rowIndex,
      severity: 'warning',
      field: 'age',
      message: 'Usia kosong/tidak valid, diisi default 23.',
      playerName: name,
    });
  }

  const nationality = getCsvVal(lower, ['nationality', 'country', 'nation', 'negara', 'kebangsaan']) || 'England';
  const match = matchClubToSeed(rawClubId || undefined, clubName || rawClubId, extraAliases);
  const normClubKey = normalizeMediaTarget(clubName || rawClubId);
  if (match.clubId) {
    autoMatchedClubs[normClubKey] = match.clubId;
  } else {
    unmatchedSet.add(clubName || rawClubId);
    warnings.push({
      row: rowIndex,
      severity: 'warning',
      field: 'clubName',
      message: `Klub "${clubName || rawClubId}" belum cocok otomatis — dapat dipetakan manual.`,
      playerName: name,
    });
  }

  const rawPhoto = getCsvVal(lower, ['photourl', 'photo', 'avatarurl', 'imageurl', 'foto']);
  const photoUrl = sanitizeExternalImageUrl(rawPhoto);
  if (rawPhoto && !photoUrl) {
    warnings.push({
      row: rowIndex,
      severity: 'warning',
      field: 'photoUrl',
      message: 'URL foto tidak valid atau bukan http(s):// — dilewati.',
      playerName: name,
    });
  }

  const rawClubLogo = getCsvVal(lower, ['clublogourl', 'clublogo', 'logourl', 'cresturl', 'logoklub']);
  const clubLogoUrl = sanitizeExternalImageUrl(rawClubLogo);
  if (rawClubLogo && !clubLogoUrl) {
    warnings.push({
      row: rowIndex,
      severity: 'warning',
      field: 'clubLogoUrl',
      message: 'URL logo klub tidak valid — dilewati.',
      playerName: name,
    });
  }

  const rawLeagueLogo = getCsvVal(lower, ['leaguelogourl', 'leaguelogo', 'logoliga']);
  const leagueLogoUrl = sanitizeExternalImageUrl(rawLeagueLogo);

  const rawFlag = getCsvVal(lower, ['flagurl', 'flag', 'bendera']);
  const flagUrl = sanitizeExternalImageUrl(rawFlag);

  const secRaw = getCsvVal(lower, ['secondarypositions', 'altpositions', 'posisisekunder']);
  const secondaryPositions = secRaw
    ? secRaw
        .split(/[/|,]/)
        .map((p) => normalizePosition(p))
        .filter((p): p is Position => Boolean(p && p !== position))
    : undefined;

  // Read optional flat attributes from CSV
  const attrKeys: Array<keyof PlayerAttributes> = [
    'finishing', 'passing', 'dribbling', 'tackling', 'crossing', 'firstTouch', 'longShots',
    'vision', 'decisions', 'positioning', 'offTheBall', 'workRate', 'determination', 'composure',
    'pace', 'acceleration', 'stamina', 'strength', 'agility',
    'reflexes', 'handling', 'aerial', 'distribution',
  ];
  for (const ak of attrKeys) {
    const val = parseOptionalNumber(lower[ak.toLowerCase()], 1, 20);
    if (val !== undefined) attrBag[ak] = Math.round(val);
  }

  const leagueIdRaw = getCsvVal(lower, ['leagueid', 'liga']).toUpperCase() as WorldLeagueId;
  const seed = match.clubId
    ? getAllGlobalClubSeeds().find((c) => c.id === match.clubId)
    : undefined;

  const entryId =
    getCsvVal(lower, ['id', 'playerid', 'externalid']) ||
    `ext_${deterministicHash(`${name}:${clubName}:${position}`).toString(36)}`;

  return {
    id: entryId,
    externalId: getCsvVal(lower, ['externalid']) || undefined,
    name,
    clubId: match.clubId,
    clubName: seed?.name ?? (clubName || rawClubId),
    leagueId: seed?.worldLeagueId ?? (leagueIdRaw || undefined),
    nationId: seed?.nationId,
    nationality,
    age,
    shirtNumber: parseOptionalNumber(getCsvVal(lower, ['shirtnumber', 'number', 'no', 'nopunggung']), 1, 99),
    preferredFoot: normalizeFoot(getCsvVal(lower, ['preferredfoot', 'foot', 'kaki'])),
    position,
    secondaryPositions: secondaryPositions?.length ? secondaryPositions : undefined,
    heightCm: parseOptionalNumber(getCsvVal(lower, ['heightcm', 'height', 'tinggi']), 150, 215),
    weightKg: parseOptionalNumber(getCsvVal(lower, ['weightkg', 'weight', 'berat']), 48, 120),
    primaryRole: (getCsvVal(lower, ['primaryrole', 'role', 'perantaktis']) || undefined) as
      | PlayerRole
      | undefined,
    roleFamiliarity: (() => {
      const raw = obj.roleFamiliarity;
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        return raw as Partial<Record<PlayerRole, number>>;
      }
      const str = getCsvVal(lower, ['rolefamiliarity']);
      if (str && str.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(str) as Partial<Record<PlayerRole, number>>;
          if (parsed && typeof parsed === 'object') return parsed;
        } catch {
          return undefined;
        }
      }
      return undefined;
    })(),
    careerHistory: (() => {
      const raw = obj.careerHistory;
      if (Array.isArray(raw)) {
        return raw.filter(
          (item): item is PlayerCareerHistoryEntry =>
            Boolean(item && typeof item === 'object' && 'seasonLabel' in item && 'clubName' in item),
        );
      }
      const str = getCsvVal(lower, ['careerhistory', 'history', 'riwayat']);
      if (str && str.trim().startsWith('[')) {
        try {
          const parsed = JSON.parse(str);
          if (Array.isArray(parsed)) return parsed as PlayerCareerHistoryEntry[];
        } catch {
          return undefined;
        }
      }
      return undefined;
    })(),
    profileVerified: (() => {
      const v = getCsvVal(lower, ['profileverified']);
      if (v === 'full' || v === 'bio_only' || v === 'estimated') return v;
      return undefined;
    })(),
    marketValueEur: parseOptionalNumber(
      getCsvVal(lower, ['marketvalueeur', 'marketvalue', 'valueeur', 'nilai', 'hargapasar']),
      0,
      500_000_000,
    ),
    wageWeeklyEur: parseOptionalNumber(
      getCsvVal(lower, ['wageweeklyeur', 'wage', 'salary', 'gaji']),
      0,
      5_000_000,
    ),
    contractYears: parseOptionalNumber(
      getCsvVal(lower, ['contractyears', 'contract', 'kontrak']),
      1,
      6,
    ),
    ca: parseOptionalNumber(getCsvVal(lower, ['ca', 'ovr', 'rating', 'overall']), 1, 100),
    dynamicPa: parseOptionalNumber(getCsvVal(lower, ['pa', 'dynamicpa', 'potential', 'potensi']), 1, 100),
    attributes: Object.keys(attrBag).length > 0 ? attrBag : undefined,
    photoUrl,
    clubLogoUrl,
    leagueLogoUrl,
    flagUrl,
    source: 'CUSTOM_FILE',
  };
}

export function validateAndParseImportText(
  rawText: string,
  fileName: string,
  extraAliases?: Record<string, string>,
): ImportValidationResult {
  if (rawText.length > MAX_IMPORT_BYTES) {
    return {
      validPlayers: [],
      unmatchedClubNames: [],
      autoMatchedClubs: {},
      issues: {
        errors: [
          {
            row: 0,
            severity: 'error',
            field: 'file',
            message: 'Ukuran file melebihi batas aman 15 MB.',
          },
        ],
        warnings: [],
      },
      detectedMediaCount: { photos: 0, clubLogos: 0, leagueLogos: 0, flags: 0 },
      totalRows: 0,
    };
  }

  const errors: ImportRowIssue[] = [];
  const warnings: ImportRowIssue[] = [];
  const autoMatchedClubs: Record<string, string> = {};
  const unmatchedSet = new Set<string>();
  const validPlayers: DatabasePlayerEntry[] = [];
  let rawItems: Array<Record<string, unknown>> = [];

  const isJson = fileName.toLowerCase().endsWith('.json') || rawText.trim().startsWith('{') || rawText.trim().startsWith('[');
  if (isJson) {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      if (Array.isArray(parsed)) {
        rawItems = parsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.players)) {
          rawItems = obj.players.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
        } else {
          errors.push({
            row: 0,
            severity: 'error',
            field: 'json',
            message: 'Format JSON harus berupa array pemain atau objek dengan properti "players".',
          });
        }
      }
    } catch {
      errors.push({
        row: 0,
        severity: 'error',
        field: 'json',
        message: 'File JSON tidak dapat dibaca (sintaks tidak valid).',
      });
    }
  } else {
    const rows = parseCsvRows(rawText);
    if (rows.length < 2) {
      errors.push({
        row: 0,
        severity: 'error',
        field: 'csv',
        message: 'File CSV minimal harus memiliki 1 baris header dan 1 baris data pemain.',
      });
    } else {
      const headers = rows[0].map((h) => h.trim());
      for (let r = 1; r < rows.length && r <= MAX_IMPORT_ROWS; r++) {
        const obj: Record<string, unknown> = {};
        for (let c = 0; c < headers.length; c++) {
          obj[headers[c]] = rows[r][c] ?? '';
        }
        rawItems.push(obj);
      }
      if (rows.length - 1 > MAX_IMPORT_ROWS) {
        warnings.push({
          row: MAX_IMPORT_ROWS + 1,
          severity: 'warning',
          field: 'csv',
          message: `Hanya ${MAX_IMPORT_ROWS.toLocaleString()} baris pertama yang diproses.`,
        });
      }
    }
  }

  rawItems.forEach((item, idx) => {
    const player = parseRawObjectToPlayer(
      item,
      idx + 1,
      errors,
      warnings,
      autoMatchedClubs,
      unmatchedSet,
      extraAliases,
    );
    if (player) validPlayers.push(player);
  });

  const clubLogoSet = new Set<string>();
  const leagueLogoSet = new Set<string>();
  const flagSet = new Set<string>();
  let photos = 0;
  for (const p of validPlayers) {
    if (p.photoUrl) photos += 1;
    if (p.clubLogoUrl) clubLogoSet.add(p.clubId ?? p.clubName);
    if (p.leagueLogoUrl) leagueLogoSet.add(p.leagueId ?? p.clubName);
    if (p.flagUrl) flagSet.add(p.nationId ?? p.nationality);
  }

  return {
    validPlayers,
    unmatchedClubNames: Array.from(unmatchedSet).sort(),
    autoMatchedClubs,
    issues: { errors, warnings },
    detectedMediaCount: {
      photos,
      clubLogos: clubLogoSet.size,
      leagueLogos: leagueLogoSet.size,
      flags: flagSet.size,
    },
    totalRows: rawItems.length,
  };
}

/** Generates a realistic CSV template pre-listed with all 40 active leagues & club IDs. */
export function buildCsvTemplate(): string {
  const header = [
    'clubId',
    'clubName',
    'leagueId',
    'name',
    'nationality',
    'age',
    'position',
    'secondaryPositions',
    'shirtNumber',
    'preferredFoot',
    'heightCm',
    'weightKg',
    'primaryRole',
    'profileVerified',
    'careerHistory',
    'marketValueEur',
    'contractYears',
    'ca',
    'dynamicPa',
    'photoUrl',
    'clubLogoUrl',
    'leagueLogoUrl',
    'flagUrl',
  ].join(',');

  const sampleRows: string[] = [];
  for (const nation of GLOBAL_NATIONS) {
    for (const lid of [nation.tier1.id, nation.tier2.id]) {
      const clubs = getAllGlobalClubSeeds().filter((c) => c.worldLeagueId === lid);
      const sampleClub = clubs[0];
      if (!sampleClub) continue;
      sampleRows.push(
        [
          sampleClub.id,
          `"${sampleClub.name}"`,
          lid,
          `"Sample Player ${sampleClub.shortName}"`,
          `"${nation.nationalityLabel}"`,
          '24',
          'ST',
          'LW/RW',
          '9',
          'Right',
          '184',
          '79',
          'Advanced Forward',
          'full',
          '[]',
          '25000000',
          '3',
          '76',
          '82',
          '',
          '',
          '',
          '',
        ].join(','),
      );
    }
  }
  return [header, ...sampleRows].join('\n');
}

export function buildJsonTemplate(): string {
  const sampleClub = ALL_GLOBAL_CLUBS[0];
  const sample = {
    name: 'Global Touchline Custom DB Pack',
    description: 'Template paket pemain asli + foto wajah, logo klub, logo liga & bendera',
    version: '1.0.0',
    players: [
      {
        clubId: sampleClub?.id ?? 'eng_ars',
        clubName: sampleClub?.name ?? 'Arsenal',
        leagueId: sampleClub?.worldLeagueId ?? 'ENG_1',
        name: 'Contoh Pemain Asli',
        nationality: 'England',
        age: 24,
        position: 'AM',
        secondaryPositions: ['CM', 'RW'],
        shirtNumber: 10,
        preferredFoot: 'Left',
        heightCm: 178,
        weightKg: 72,
        marketValueEur: 65000000,
        contractYears: 4,
        ca: 82,
        dynamicPa: 88,
        photoUrl: '',
        clubLogoUrl: '',
        leagueLogoUrl: '',
        flagUrl: '',
      },
    ],
    clubs: getAllGlobalClubSeeds()
      .slice(0, 12)
      .map((c) => ({
        id: c.id,
        name: c.name,
        shortName: c.shortName,
        leagueId: c.worldLeagueId,
        logoUrl: '',
      })),
  };
  return JSON.stringify(sample, null, 2);
}

export function exportCareerToDatabasePack(career: CareerState): DatabasePack {
  const players: DatabasePlayerEntry[] = Object.values(career.players)
    .filter((p) => p.clubId && career.clubs[p.clubId] && !p.isGreyTrialist)
    .map((p) => {
      const club = career.clubs[p.clubId!];
      return {
        id: p.id,
        name: p.name,
        clubId: club.id,
        clubName: club.name,
        leagueId: club.worldLeagueId,
        nationId: club.nationId,
        nationality: p.nationality,
        age: p.age,
        shirtNumber: p.shirtNumber,
        preferredFoot: p.preferredFoot,
        position: p.position,
        secondaryPositions: p.secondaryPositions,
        heightCm: p.heightCm,
        weightKg: p.weightKg,
        roleFamiliarity: p.roleFamiliarity,
        careerHistory: p.careerHistory,
        profileVerified: p.profileVerified,
        ca: p.ca,
        dynamicPa: p.dynamicPa,
        contractYears: p.contractYears,
        attributes: p.attributes,
        source: 'EDITOR',
      };
    });

  const clubs: DatabaseClubEntry[] = Object.values(career.clubs).map((c) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    leagueId: c.worldLeagueId,
    source: 'EDITOR',
  }));

  return {
    id: `export_${Date.now()}`,
    name: `Ekspor ${career.clubs[career.userClubId]?.name ?? 'Global Touchline'} (S${career.season})`,
    description: `Diekspor dari karier aktif pada ${career.currentDate ?? ''}`,
    version: '1.0.0',
    updatedAt: new Date().toISOString(),
    sources: ['EDITOR'],
    playerCount: players.length,
    clubCount: clubs.length,
    leagueCount: new Set(clubs.map((c) => c.leagueId).filter(Boolean)).size,
    photoCount: 0,
    clubLogoCount: 0,
    players,
    clubs,
    clubAliases: {},
  };
}

/**
 * Deterministic CA & 23-attribute builder when importing real players without
 * full FM-style attributes (e.g. from official APIs or lightweight CSVs).
 */
export function buildDeterministicAttributes(
  entry: DatabasePlayerEntry,
  clubReputation: number,
): { attributes: PlayerAttributes; ca: number; dynamicPa: number } {
  const hash = deterministicHash(`${entry.name}|${entry.position}|${entry.age}`);
  const jitter = (idx: number) => (((hash >> (idx % 20)) & 7) - 3) * 0.45;

  // Estimate CA (1..100) from explicit CA → marketValueEur → club reputation
  let baseCa = entry.ca;
  if (!baseCa) {
    if (entry.marketValueEur && entry.marketValueEur > 0) {
      // Logarithmic curve: €0.5M -> ~52, €5M -> ~66, €25M -> ~76, €80M -> ~85, €150M+ -> ~91
      const mvM = entry.marketValueEur / 1_000_000;
      const ageAdj = entry.age <= 21 ? -3 : entry.age >= 31 ? 4 : 0;
      baseCa = clamp(50 + Math.log10(Math.max(0.2, mvM) * 4) * 18 + ageAdj, 42, 95);
    } else {
      const repFactor = clamp(clubReputation, 25, 96);
      const ageCurve = entry.age <= 19 ? -8 : entry.age <= 22 ? -3 : entry.age >= 33 ? -4 : 1;
      baseCa = clamp(repFactor - 6 + ageCurve + (jitter(3) * 2), 40, 92);
    }
  }
  const ca = clamp(baseCa, 30, 99);
  const paRoom = entry.age <= 20 ? 14 : entry.age <= 23 ? 8 : entry.age <= 26 ? 3 : 0;
  const dynamicPa = clamp(entry.dynamicPa ?? ca + paRoom, ca, 99);

  // Target attribute average (1..20) aligned with CA
  const avg = 4.2 + (ca / 100) * 12.6;
  const p = entry.position;
  const isGk = p === 'GK';
  const isDef = p === 'CB' || p === 'LB' || p === 'RB';
  const isMid = p === 'DM' || p === 'CM' || p === 'AM';
  const isWing = p === 'LW' || p === 'RW';
  const isFwd = p === 'ST';

  const make = (offset: number, seedIdx: number) =>
    clamp(avg + offset + jitter(seedIdx), 2, 20);

  const generated: PlayerAttributes = {
    finishing: make(isFwd ? 2.4 : isWing ? 1.1 : p === 'AM' ? 0.8 : isGk ? -7 : isDef ? -2.2 : -0.3, 1),
    passing: make(isMid ? 2.0 : p === 'LB' || p === 'RB' ? 0.6 : isGk ? -2.2 : 0.2, 2),
    dribbling: make(isWing ? 2.2 : p === 'AM' ? 1.8 : isFwd ? 1.0 : isGk ? -7 : isDef ? -1.4 : 0.5, 3),
    tackling: make(p === 'CB' || p === 'DM' ? 2.4 : p === 'LB' || p === 'RB' ? 1.8 : isGk ? -6.5 : isFwd ? -3.4 : -0.2, 4),
    crossing: make(isWing || p === 'LB' || p === 'RB' ? 2.0 : p === 'CM' || p === 'AM' ? 0.6 : isGk ? -6.5 : -1.5, 5),
    firstTouch: make(isMid || isWing ? 1.6 : isFwd ? 1.2 : isGk ? -3.5 : -0.4, 6),
    longShots: make(p === 'AM' || p === 'CM' || isFwd ? 0.9 : isGk ? -6.8 : -1.0, 7),
    vision: make(p === 'AM' || p === 'CM' ? 2.1 : p === 'DM' ? 1.2 : isGk ? -1.8 : -0.3, 8),
    decisions: make(entry.age >= 27 ? 1.6 : 0.3, 9),
    positioning: make(isDef || p === 'DM' || isGk ? 1.9 : isMid ? 0.4 : -0.8, 10),
    offTheBall: make(isFwd || isWing ? 2.0 : p === 'AM' ? 1.3 : isGk ? -6.0 : -0.6, 11),
    workRate: make(p === 'DM' || p === 'CM' || p === 'LB' || p === 'RB' ? 1.4 : 0.2, 12),
    determination: make(0.6, 13),
    composure: make(entry.age >= 26 ? 1.2 : 0.1, 14),
    pace: make(isWing || p === 'LB' || p === 'RB' ? 2.0 : isFwd ? 1.1 : entry.age >= 32 ? -1.8 : isGk ? -3.0 : 0.0, 15),
    acceleration: make(isWing || p === 'LB' || p === 'RB' ? 1.9 : entry.age >= 32 ? -1.6 : isGk ? -2.8 : 0.2, 16),
    stamina: make(isMid || p === 'LB' || p === 'RB' ? 1.4 : entry.age >= 33 ? -1.4 : -0.2, 17),
    strength: make(p === 'CB' || isFwd ? 1.8 : isGk ? 0.6 : isWing ? -1.0 : 0.0, 18),
    agility: make(isWing || p === 'AM' || isGk ? 1.4 : p === 'CB' ? -0.9 : 0.2, 19),
    reflexes: make(isGk ? 2.8 : -7.5, 20),
    handling: make(isGk ? 2.5 : -7.8, 21),
    aerial: make(isGk ? 2.3 : p === 'CB' ? 1.8 : -6.5, 22),
    distribution: make(isGk ? 1.9 : -6.8, 23),
  };

  // Overlay any explicit user-supplied attributes
  if (entry.attributes) {
    for (const [k, v] of Object.entries(entry.attributes)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        generated[k as keyof PlayerAttributes] = clamp(v, 1, 20);
      }
    }
  }

  return { attributes: generated, ca, dynamicPa };
}

export function createZeroSeasonStats(): Player['seasonStats'] {
  return {
    apps: 0,
    goals: 0,
    assists: 0,
    xG: 0,
    xA: 0,
    passesCompleted: 0,
    passesAttempted: 0,
    tacklesWon: 0,
    cleanSheets: 0,
    yellowCards: 0,
    redCards: 0,
    ratingSum: 0,
    ratingCount: 0,
  };
}

function pickUniqueShirtNumber(used: Set<number>, preferred?: number): number {
  if (preferred && preferred >= 1 && preferred <= 99 && !used.has(preferred)) {
    used.add(preferred);
    return preferred;
  }
  for (let n = 1; n <= 99; n++) {
    if (!used.has(n)) {
      used.add(n);
      return n;
    }
  }
  return 99;
}

function getLeagueNationLabel(club: Club): string {
  if (!club.nationId) return 'England';
  return getNationById(club.nationId).nationalityLabel;
}

function inferDefaultRoleFamiliarity(
  position: Position,
  attrs: PlayerAttributes,
  preferredRole?: PlayerRole,
  explicitMap?: Partial<Record<PlayerRole, number>>,
): Partial<Record<PlayerRole, number>> {
  const result: Partial<Record<PlayerRole, number>> = { ...(explicitMap ?? {}) };
  if (preferredRole && result[preferredRole] === undefined) {
    result[preferredRole] = 95;
  }
  if (Object.keys(result).length > 0) return result;

  switch (position) {
    case 'GK':
      result[attrs.distribution >= 13 ? 'Sweeper Keeper' : 'Goalkeeper'] = 90;
      result[attrs.distribution >= 13 ? 'Goalkeeper' : 'Sweeper Keeper'] = 78;
      break;
    case 'CB':
      result[attrs.passing >= 13 ? 'Ball-Playing Defender' : 'Central Defender'] = 90;
      result[attrs.passing >= 13 ? 'Central Defender' : 'No-Nonsense Centre-Back'] = 80;
      break;
    case 'LB':
    case 'RB':
      result[attrs.crossing >= 13 ? 'Wing-Back' : 'Full-Back'] = 90;
      result[attrs.crossing >= 13 ? 'Full-Back' : 'Inverted Full-Back'] = 78;
      break;
    case 'DM':
      result[attrs.vision >= 14 ? 'Deep-Lying Playmaker' : attrs.tackling >= 14 ? 'Ball-Winning Midfielder' : 'Anchor Man'] = 90;
      result['Anchor Man'] = result['Anchor Man'] ?? 78;
      break;
    case 'CM':
      result[attrs.stamina >= 14 && attrs.workRate >= 14 ? 'Box-to-Box Midfielder' : attrs.vision >= 14 ? 'Advanced Playmaker' : 'Central Midfielder'] = 90;
      result['Central Midfielder'] = result['Central Midfielder'] ?? 80;
      break;
    case 'AM':
      result[attrs.finishing >= 13 ? 'Shadow Striker' : 'Advanced Playmaker'] = 90;
      result[attrs.finishing >= 13 ? 'Advanced Playmaker' : 'Trequartista'] = 78;
      break;
    case 'LW':
    case 'RW':
      result[attrs.finishing >= 13 && attrs.dribbling >= 14 ? 'Inside Forward' : attrs.passing >= 13 ? 'Inverted Winger' : 'Winger'] = 90;
      result['Winger'] = result['Winger'] ?? 80;
      break;
    case 'ST':
      result[attrs.strength >= 14 && attrs.aerial >= 13 ? 'Target Forward' : attrs.workRate >= 14 ? 'Pressing Forward' : 'Advanced Forward'] = 90;
      result['Poacher'] = result['Poacher'] ?? 78;
      break;
  }
  return result;
}

export function computeProfileCoverage(pack: DatabasePack | null): ProfileCoverageSummary {
  if (!pack || pack.players.length === 0) {
    return {
      totalPlayers: 0,
      withPhysicalBio: 0,
      withPreferredFoot: 0,
      withSecondaryPositions: 0,
      withRoleFamiliarity: 0,
      withCareerHistory: 0,
      fullVerified: 0,
      bioOnlyVerified: 0,
      estimated: 0,
    };
  }
  let withPhysicalBio = 0;
  let withPreferredFoot = 0;
  let withSecondaryPositions = 0;
  let withRoleFamiliarity = 0;
  let withCareerHistory = 0;
  let fullVerified = 0;
  let bioOnlyVerified = 0;
  let estimated = 0;

  for (const p of pack.players) {
    if (p.heightCm && p.weightKg) withPhysicalBio += 1;
    if (p.preferredFoot) withPreferredFoot += 1;
    if (p.secondaryPositions && p.secondaryPositions.length > 0) withSecondaryPositions += 1;
    if (p.primaryRole || (p.roleFamiliarity && Object.keys(p.roleFamiliarity).length > 0)) {
      withRoleFamiliarity += 1;
    }
    if (p.careerHistory && p.careerHistory.length > 0) withCareerHistory += 1;
    if (p.profileVerified === 'full') fullVerified += 1;
    else if (p.profileVerified === 'bio_only') bioOnlyVerified += 1;
    else estimated += 1;
  }

  return {
    totalPlayers: pack.players.length,
    withPhysicalBio,
    withPreferredFoot,
    withSecondaryPositions,
    withRoleFamiliarity,
    withCareerHistory,
    fullVerified,
    bioOnlyVerified,
    estimated,
  };
}

function materializeNewPlayer(
  entry: DatabasePlayerEntry,
  club: Club,
  usedNumbers: Set<number>,
  season: number,
): Player {
  const { attributes, ca, dynamicPa } = buildDeterministicAttributes(entry, club.reputation);
  const safeAge = clamp(entry.age, 15, 45);
  const contractYears = entry.contractYears
    ? clamp(entry.contractYears, 1, 6)
    : resolveInitialContractYears({
        name: entry.name,
        clubId: club.id,
        position: entry.position,
        age: safeAge,
        ca,
        clubReputation: club.reputation,
      });
  // Always recompute valuation from CA, PA, age & remaining contract length
  const marketValueBase = calculateMarketValue(ca, dynamicPa, safeAge, club.tier, contractYears);
  const wageWeeklyBase = entry.wageWeeklyEur
    ? eurToBase(entry.wageWeeklyEur)
    : calculateCalibratedWeeklyWage(ca, club, safeAge);
  const nationality = entry.nationality || getLeagueNationLabel(club);
  const nationLabel = getLeagueNationLabel(club).toLowerCase();
  const isForeign = nationality.toLowerCase() !== nationLabel;
  const preferredFoot =
    entry.preferredFoot ?? (entry.position === 'LB' || entry.position === 'LW' ? 'Left' : 'Right');
  const shirtNumber = pickUniqueShirtNumber(usedNumbers, entry.shirtNumber);
  const playerId = entry.id.startsWith('real_')
    ? entry.id
    : `real_${normalizeMediaTarget(club.id)}_${deterministicHash(`${entry.name}:${entry.position}`).toString(36)}`;
  const fallbackBio = generatePhysicalBio(playerId, entry.position, safeAge);
  const roleFamiliarity = inferDefaultRoleFamiliarity(
    entry.position,
    attributes,
    entry.primaryRole,
    entry.roleFamiliarity,
  );

  return {
    id: playerId,
    clubId: club.id,
    name: entry.name,
    nationality,
    isForeign,
    age: safeAge,
    shirtNumber,
    preferredFoot,
    position: entry.position,
    secondaryPositions: (entry.secondaryPositions ?? []).filter((sp) => sp !== entry.position),
    attributes,
    ca,
    dynamicPa,
    potentialTrend: entry.age <= 22 ? 'Rising' : entry.age <= 28 ? 'Peaking' : 'Declining',
    morale: 76,
    fitness: 95,
    sharpness: 88,
    injuryDays: 0,
    injured: false,
    wageWeekly: Math.max(1, Math.round(wageWeeklyBase)),
    contractYears,
    releaseClause: Math.min(eurToBase(280_000_000), Math.round(marketValueBase * 1.85)),
    marketValue: Math.max(1, Math.round(marketValueBase)),
    lastWeekValue: Math.max(1, Math.round(marketValueBase)),
    transferListed: false,
    loanListed: false,
    isAcademy: entry.age <= 18,
    trainingFocus: entry.position === 'GK' ? 'Goalkeeping Reflexes' : 'Balanced',
    seasonStats: createZeroSeasonStats(),
    growthHistory: [{ week: season * 100 + 1, ca, dynamicPa, marketValue: Math.max(1, Math.round(marketValueBase)) }],
    heightCm: entry.heightCm ?? fallbackBio.heightCm,
    weightKg: entry.weightKg ?? fallbackBio.weightKg,
    roleFamiliarity,
    careerHistory: entry.careerHistory ? [...entry.careerHistory] : undefined,
    profileVerified: entry.profileVerified ?? 'estimated',
    isRealDatabasePlayer: true,
    freezeAttributes: Boolean(entry.attributes && Object.keys(entry.attributes).length >= 10),
  };
}

export const FREE_AGENT_CLUB_ID = 'FREE_AGENT';

export function isFreeAgentEntry(entry: DatabasePlayerEntry): boolean {
  const cid = (entry.clubId ?? '').trim().toUpperCase();
  const cname = (entry.clubName ?? '').trim().toLowerCase();
  return cid === FREE_AGENT_CLUB_ID || (!cid && (cname === 'free agent' || cname === 'bebas transfer'));
}

function materializeFreeAgentPlayer(entry: DatabasePlayerEntry, season: number): Player {
  const repHint = clamp(entry.ca ?? 74, 58, 86);
  const { attributes, ca, dynamicPa } = buildDeterministicAttributes(entry, repHint);
  const marketValueBase = calculateMarketValue(ca, dynamicPa, entry.age, null, 0);
  const ageWageFactor =
    entry.age >= 38 ? 0.48 : entry.age >= 35 ? 0.6 : entry.age >= 32 ? 0.72 : 0.85;
  const wageWeeklyBase = entry.wageWeeklyEur
    ? eurToBase(entry.wageWeeklyEur)
    : Math.max(1, Math.round(calculateWeeklyWage(ca, null) * ageWageFactor));
  const preferredFoot =
    entry.preferredFoot ?? (entry.position === 'LB' || entry.position === 'LW' ? 'Left' : 'Right');
  const playerId = entry.id.startsWith('real_fa_')
    ? entry.id
    : `real_fa_${deterministicHash(`${entry.name}:${entry.position}`).toString(36)}`;
  const fallbackBio = generatePhysicalBio(playerId, entry.position, clamp(entry.age, 15, 45));
  const roleFamiliarity = inferDefaultRoleFamiliarity(
    entry.position,
    attributes,
    entry.primaryRole,
    entry.roleFamiliarity,
  );

  return {
    id: playerId,
    clubId: null,
    name: entry.name,
    nationality: entry.nationality || 'Spain',
    isForeign: false,
    age: clamp(entry.age, 15, 45),
    shirtNumber: 0,
    preferredFoot,
    position: entry.position,
    secondaryPositions: (entry.secondaryPositions ?? []).filter((sp) => sp !== entry.position),
    attributes,
    ca,
    dynamicPa,
    potentialTrend: entry.age <= 22 ? 'Rising' : entry.age <= 28 ? 'Peaking' : 'Declining',
    morale: 74,
    fitness: 88,
    sharpness: 76,
    injuryDays: 0,
    injured: false,
    wageWeekly: Math.max(1, Math.round(wageWeeklyBase)),
    contractYears: 0,
    releaseClause: 0,
    marketValue: Math.max(1, Math.round(marketValueBase)),
    lastWeekValue: Math.max(1, Math.round(marketValueBase)),
    transferListed: false,
    loanListed: false,
    isAcademy: false,
    trainingFocus: entry.position === 'GK' ? 'Goalkeeping Reflexes' : 'Balanced',
    seasonStats: createZeroSeasonStats(),
    growthHistory: [{ week: season * 100 + 1, ca, dynamicPa, marketValue: Math.max(1, Math.round(marketValueBase)) }],
    heightCm: entry.heightCm ?? fallbackBio.heightCm,
    weightKg: entry.weightKg ?? fallbackBio.weightKg,
    roleFamiliarity,
    careerHistory: entry.careerHistory ? [...entry.careerHistory] : undefined,
    profileVerified: entry.profileVerified ?? 'estimated',
    isRealDatabasePlayer: true,
    freezeAttributes: Boolean(entry.attributes && Object.keys(entry.attributes).length >= 10),
  };
}

/**
 * Applies a DatabasePack to either a freshly generated CareerState or an active CareerState.
 * Non-destructive: preserves club IDs, schedules, standings, finances, and enforces
 * minimum squad depth (at least 1 GK and 11 outfield/squad players) + rebuilds tactics.
 */
export async function applyDatabasePackToCareer(
  career: CareerState,
  pack: DatabasePack,
  mode: ConflictResolutionMode = 'MERGE_UPDATE',
  overrideAliases?: Record<string, string>,
): Promise<{ career: CareerState; summary: ApplyPackSummary }> {
  const aliases = { ...(pack.clubAliases ?? {}), ...(overrideAliases ?? {}) };
  const nextClubs: Record<string, Club> = { ...career.clubs };
  const nextPlayers: Record<string, Player> = { ...career.players };

  // Group entries by resolved GT clubId (separating Free Agents cleanly)
  const entriesByClub = new Map<string, DatabasePlayerEntry[]>();
  const freeAgentEntries: DatabasePlayerEntry[] = [];
  const mediaToSave: Array<Omit<MediaAssetRecord, 'key' | 'updatedAt'>> = [];

  for (const clubEntry of pack.clubs) {
    if ((clubEntry.id ?? '').toUpperCase() === FREE_AGENT_CLUB_ID) continue;
    const resolved = clubEntry.id && nextClubs[clubEntry.id]
      ? clubEntry.id
      : matchClubToSeed(clubEntry.id, clubEntry.name, aliases).clubId;
    if (resolved && clubEntry.logoUrl) {
      mediaToSave.push({
        category: 'club',
        targetId: resolved,
        label: nextClubs[resolved]?.name ?? clubEntry.name,
        source: 'REMOTE_URL',
        dataUrlOrUrl: clubEntry.logoUrl,
      });
    }
  }

  for (const p of pack.players) {
    if (isFreeAgentEntry(p)) {
      freeAgentEntries.push(p);
      if (p.photoUrl) {
        mediaToSave.push({
          category: 'player',
          targetId: p.name,
          label: p.name,
          source: 'REMOTE_URL',
          dataUrlOrUrl: p.photoUrl,
        });
      }
      continue;
    }

    const resolvedClubId =
      p.clubId && nextClubs[p.clubId]
        ? p.clubId
        : matchClubToSeed(p.clubId, p.clubName, aliases).clubId;

    if (p.photoUrl) {
      mediaToSave.push({
        category: 'player',
        targetId: p.name,
        label: p.name,
        source: 'REMOTE_URL',
        dataUrlOrUrl: p.photoUrl,
      });
    }
    if (p.clubLogoUrl && resolvedClubId) {
      mediaToSave.push({
        category: 'club',
        targetId: resolvedClubId,
        label: nextClubs[resolvedClubId]?.name ?? p.clubName,
        source: 'REMOTE_URL',
        dataUrlOrUrl: p.clubLogoUrl,
      });
    }
    if (p.leagueLogoUrl && p.leagueId) {
      mediaToSave.push({
        category: 'league',
        targetId: p.leagueId,
        label: getLeagueMeta(p.leagueId)?.shortName ?? p.leagueId,
        source: 'REMOTE_URL',
        dataUrlOrUrl: p.leagueLogoUrl,
      });
    }
    if (p.flagUrl && (p.nationId || p.nationality)) {
      mediaToSave.push({
        category: 'nation',
        targetId: p.nationId ?? p.nationality,
        label: p.nationality,
        source: 'REMOTE_URL',
        dataUrlOrUrl: p.flagUrl,
      });
    }

    if (!resolvedClubId || !nextClubs[resolvedClubId]) continue;
    const list = entriesByClub.get(resolvedClubId) ?? [];
    list.push({ ...p, clubId: resolvedClubId });
    entriesByClub.set(resolvedClubId, list);
  }

  let clubsUpdated = 0;
  let playersUpdated = 0;
  let playersAdded = 0;
  let playersRemoved = 0;
  let tacticsRebuilt = 0;

  for (const [clubId, entries] of entriesByClub.entries()) {
    const club = nextClubs[clubId];
    if (!club) continue;
    clubsUpdated += 1;

    const existingClubPlayers = Object.values(nextPlayers).filter((p) => p.clubId === clubId);
    const usedNumbers = new Set<number>();

    if ((mode === 'REPLACE_SQUAD' || mode === 'AUTO_REPLACE_COVERED') && entries.length >= 11) {
      // Only replace senior squad when incoming pack covers a full playable XI
      const incomingIds = new Set<string>();
      const keptAcademyOrGk: Player[] = [];
      const hasGk = entries.some((e) => e.position === 'GK');
      if (!hasGk) {
        const bestGk = existingClubPlayers
          .filter((p) => p.position === 'GK')
          .sort((a, b) => b.ca - a.ca)[0];
        if (bestGk) keptAcademyOrGk.push(bestGk);
      }
      for (const old of existingClubPlayers) {
        if (old.isAcademy || keptAcademyOrGk.some((k) => k.id === old.id)) {
          usedNumbers.add(old.shirtNumber);
          continue;
        }
        delete nextPlayers[old.id];
        playersRemoved += 1;
      }
      for (const entry of entries) {
        const np = materializeNewPlayer(entry, club, usedNumbers, career.season);
        // Ensure uniqueness even if pack has two players with identical names
        if (incomingIds.has(np.id)) np.id = `${np.id}_${incomingIds.size}`;
        incomingIds.add(np.id);
        nextPlayers[np.id] = np;
        playersAdded += 1;
        if (entry.photoUrl) {
          mediaToSave.push({
            category: 'player',
            targetId: np.id,
            label: np.name,
            source: 'REMOTE_URL',
            dataUrlOrUrl: entry.photoUrl,
          });
        }
      }
    } else {
      // MERGE_UPDATE or ADD_ONLY
      existingClubPlayers.forEach((p) => usedNumbers.add(p.shirtNumber));
      const existingByNorm = new Map<string, Player>();
      for (const p of existingClubPlayers) {
        existingByNorm.set(normalizeMediaTarget(p.name), p);
      }
      const unreplacedPool = [...existingClubPlayers].sort((a, b) => b.ca - a.ca);

      for (const entry of entries) {
        const normName = normalizeMediaTarget(entry.name);
        const existingMatch = existingByNorm.get(normName) ?? (nextPlayers[entry.id]?.clubId === clubId ? nextPlayers[entry.id] : undefined);

        if (existingMatch) {
          if (mode === 'ADD_ONLY') continue;
          const { attributes, ca, dynamicPa } = buildDeterministicAttributes(entry, club.reputation);
          const safeAge = clamp(entry.age, 15, 45);
          const nextContractYears = entry.contractYears
            ? clamp(entry.contractYears, 1, 6)
            : resolveInitialContractYears({
                name: entry.name,
                clubId: club.id,
                position: entry.position,
                age: safeAge,
                ca,
                clubReputation: club.reputation,
              });
          const marketValueBase = calculateMarketValue(
            ca,
            dynamicPa,
            safeAge,
            club.tier,
            nextContractYears,
          );
          const nextWageBase = entry.wageWeeklyEur
            ? eurToBase(entry.wageWeeklyEur)
            : calculateCalibratedWeeklyWage(ca, club, safeAge);
          nextPlayers[existingMatch.id] = {
            ...existingMatch,
            name: entry.name,
            nationality: entry.nationality || existingMatch.nationality,
            age: safeAge,
            position: entry.position,
            secondaryPositions: entry.secondaryPositions ?? existingMatch.secondaryPositions,
            preferredFoot: entry.preferredFoot ?? existingMatch.preferredFoot,
            heightCm: entry.heightCm ?? existingMatch.heightCm,
            weightKg: entry.weightKg ?? existingMatch.weightKg,
            roleFamiliarity: entry.roleFamiliarity || entry.primaryRole
              ? inferDefaultRoleFamiliarity(
                  entry.position,
                  entry.attributes ? attributes : existingMatch.attributes,
                  entry.primaryRole,
                  entry.roleFamiliarity,
                )
              : existingMatch.roleFamiliarity,
            careerHistory: entry.careerHistory
              ? [
                  ...entry.careerHistory,
                  ...(existingMatch.careerHistory ?? []).filter((r) => r.season >= 1),
                ].sort((a, b) => a.season - b.season)
              : existingMatch.careerHistory,
            profileVerified: entry.profileVerified ?? existingMatch.profileVerified,
            isRealDatabasePlayer: true,
            ca,
            dynamicPa,
            attributes: entry.attributes ? attributes : existingMatch.attributes,
            marketValue: Math.max(1, Math.round(marketValueBase)),
            lastWeekValue: Math.max(1, Math.round(marketValueBase)),
            releaseClause:
              existingMatch.releaseClause > 0
                ? Math.min(eurToBase(280_000_000), Math.round(marketValueBase * 1.85))
                : 0,
            wageWeekly: Math.max(1, Math.round(nextWageBase)),
            contractYears: nextContractYears,
          };
          playersUpdated += 1;
          if (entry.photoUrl) {
            mediaToSave.push({
              category: 'player',
              targetId: existingMatch.id,
              label: entry.name,
              source: 'REMOTE_URL',
              dataUrlOrUrl: entry.photoUrl,
            });
          }
        } else if (
          (mode === 'MERGE_UPDATE' || mode === 'AUTO_REPLACE_COVERED') &&
          unreplacedPool.length > 0 &&
          entries.length <= existingClubPlayers.length + 6
        ) {
          // Overwrite an unreplaced same-position slot so squad sizes stay balanced
          const slotIdx = unreplacedPool.findIndex((p) => p.position === entry.position && !p.isAcademy);
          const fallbackIdx = slotIdx >= 0 ? slotIdx : unreplacedPool.findIndex((p) => !p.isAcademy);
          if (fallbackIdx >= 0) {
            const slot = unreplacedPool.splice(fallbackIdx, 1)[0];
            const { attributes, ca, dynamicPa } = buildDeterministicAttributes(entry, club.reputation);
            const safeAge = clamp(entry.age, 15, 45);
            const nextContractYears = entry.contractYears
              ? clamp(entry.contractYears, 1, 6)
              : resolveInitialContractYears({
                  name: entry.name,
                  clubId: club.id,
                  position: entry.position,
                  age: safeAge,
                  ca,
                  clubReputation: club.reputation,
                });
            const mv = Math.min(
              eurToBase(MAX_REALISTIC_PLAYER_VALUE_EUR),
              calculateMarketValue(ca, dynamicPa, safeAge, club.tier, nextContractYears),
            );
            const wage = entry.wageWeeklyEur
              ? eurToBase(entry.wageWeeklyEur)
              : calculateCalibratedWeeklyWage(ca, club, safeAge);
            const nationLabel = getLeagueNationLabel(club).toLowerCase();
            nextPlayers[slot.id] = {
              ...slot,
              name: entry.name,
              nationality: entry.nationality || slot.nationality,
              isForeign: (entry.nationality || slot.nationality).toLowerCase() !== nationLabel,
              age: safeAge,
              shirtNumber: entry.shirtNumber ? pickUniqueShirtNumber(usedNumbers, entry.shirtNumber) : slot.shirtNumber,
              position: entry.position,
              secondaryPositions: entry.secondaryPositions ?? [],
              preferredFoot: entry.preferredFoot ?? slot.preferredFoot,
              heightCm:
                entry.heightCm ??
                generatePhysicalBio(slot.id, entry.position, safeAge).heightCm,
              weightKg:
                entry.weightKg ??
                generatePhysicalBio(slot.id, entry.position, safeAge).weightKg,
              roleFamiliarity: inferDefaultRoleFamiliarity(
                entry.position,
                attributes,
                entry.primaryRole,
                entry.roleFamiliarity,
              ),
              careerHistory: entry.careerHistory ? [...entry.careerHistory] : undefined,
              profileVerified: entry.profileVerified ?? 'estimated',
              isRealDatabasePlayer: true,
              attributes,
              ca,
              dynamicPa,
              marketValue: Math.max(1, Math.round(mv)),
              lastWeekValue: Math.max(1, Math.round(mv)),
              releaseClause: Math.min(eurToBase(280_000_000), Math.round(mv * 1.85)),
              wageWeekly: Math.max(1, Math.round(wage)),
              contractYears: nextContractYears,
              seasonStats: createZeroSeasonStats(),
            };
            playersUpdated += 1;
            if (entry.photoUrl) {
              mediaToSave.push({
                category: 'player',
                targetId: slot.id,
                label: entry.name,
                source: 'REMOTE_URL',
                dataUrlOrUrl: entry.photoUrl,
              });
            }
            continue;
          }
          const np = materializeNewPlayer(entry, club, usedNumbers, career.season);
          nextPlayers[np.id] = np;
          playersAdded += 1;
          if (entry.photoUrl) {
            mediaToSave.push({
              category: 'player',
              targetId: np.id,
              label: np.name,
              source: 'REMOTE_URL',
              dataUrlOrUrl: entry.photoUrl,
            });
          }
        } else {
          const np = materializeNewPlayer(entry, club, usedNumbers, career.season);
          nextPlayers[np.id] = np;
          playersAdded += 1;
          if (entry.photoUrl) {
            mediaToSave.push({
              category: 'player',
              targetId: np.id,
              label: np.name,
              source: 'REMOTE_URL',
              dataUrlOrUrl: entry.photoUrl,
            });
          }
        }
      }
    }

    // Safety guardrail: reconcile club wage structure + rebuild tactics using live roster
    const clubSquad = Object.values(nextPlayers).filter((p) => p.clubId === clubId && !p.isLoanedOut);
    if (clubSquad.length >= 11) {
      const updatedClub: Club = {
        ...club,
        finances: { ...club.finances },
        tactics: buildAutoTactics(club.tactics.formation, clubSquad),
      };
      reconcileClubWageStructure(updatedClub, clubSquad, false);
      nextClubs[clubId] = updatedClub;
      tacticsRebuilt += 1;
    }
  }

  // Apply real-database Free Agents (clubId: null, contractYears: 0) without duplicating clubbed players
  if (freeAgentEntries.length > 0) {
    const activeNames = new Set(
      Object.values(nextPlayers)
        .filter((pl) => pl.clubId !== null)
        .map((pl) => normalizeMediaTarget(pl.name)),
    );
    const seenFaNames = new Set<string>();

    if (mode === 'AUTO_REPLACE_COVERED' || mode === 'REPLACE_SQUAD') {
      const proceduralFas = Object.values(nextPlayers)
        .filter((pl) => pl.clubId === null && pl.id.startsWith('fa_global_') && !pl.isRealDatabasePlayer)
        .sort((a, b) => b.ca - a.ca);
      const replaceCount = Math.min(proceduralFas.length, freeAgentEntries.length);
      for (let i = 0; i < replaceCount; i++) {
        delete nextPlayers[proceduralFas[i].id];
        playersRemoved += 1;
      }
    }

    for (const entry of freeAgentEntries) {
      const normName = normalizeMediaTarget(entry.name);
      if (activeNames.has(normName) || seenFaNames.has(normName)) continue;
      seenFaNames.add(normName);
      const faPlayer = materializeFreeAgentPlayer(entry, career.season);
      nextPlayers[faPlayer.id] = faPlayer;
      playersAdded += 1;
    }
  }

  let mediaApplied = 0;
  if (mediaToSave.length > 0) {
    mediaApplied = await bulkUpsertMediaAssets(mediaToSave).catch(() => 0);
  }

  return {
    career: {
      ...career,
      clubs: nextClubs,
      players: nextPlayers,
      lastBuiltInDbVersion: pack.isBuiltIn ? pack.version : career.lastBuiltInDbVersion,
    },
    summary: {
      clubsUpdated,
      playersUpdated,
      playersAdded,
      playersRemoved,
      mediaApplied,
      tacticsRebuilt,
    },
  };
}

/** Ensures a club's tactics stay valid after editing/adding/moving/removing a player in Active Editor. */
export function rebuildClubTacticsSafe(career: CareerState, clubId: string): CareerState {
  const club = career.clubs[clubId];
  if (!club) return career;
  const squad = Object.values(career.players).filter((p) => p.clubId === clubId && !p.isLoanedOut);
  if (squad.length < 11) return career;
  return {
    ...career,
    clubs: {
      ...career.clubs,
      [clubId]: {
        ...club,
        tactics: buildAutoTactics(club.tactics.formation, squad),
      },
    },
  };
}

/**
 * Retired players and moves outside the 28 active leagues cleaned up by the 2027.01.01 pack.
 * Normalized lowercase ASCII names without diacritics.
 */
const RETIRED_OR_OUT_OF_LEAGUE_2027 = new Set<string>([
  'ivan rakitic',
  'dries mertens',
  'oscar',
  'keylor navas',
  'james rodriguez',
  'mohamed salah',
]);

/**
 * Non-destructive one-time reconciliation that brings existing saved careers up to the
 * built-in 2027.01.01 real-world transfer pack without modifying players at the user's club
 * or players involved in user-initiated transfer deals.
 */
export function reconcileExistingCareerWith2027Pack(
  career: CareerState,
  pack: DatabasePack,
): {
  career: CareerState;
  changed: boolean;
  summary: { moved: number; added: number; removed: number };
} {
  if (career.lastBuiltInDbVersion === pack.version) {
    return { career, changed: false, summary: { moved: 0, added: 0, removed: 0 } };
  }

  const userClub = career.clubs[career.userClubId];
  const userClubName = userClub?.name ?? '';
  const protectedPlayerIds = new Set<string>();
  const protectedNames = new Set<string>();

  // Protect anyone currently at the user's club
  for (const p of Object.values(career.players)) {
    if (p.clubId === career.userClubId || p.loanedFromClubId === career.userClubId) {
      protectedPlayerIds.add(p.id);
      protectedNames.add(normalizeMediaTarget(p.name));
    }
  }
  // Protect players involved in any user transfer feed activity or active pre-contract / loan
  for (const ev of career.transferFeed ?? []) {
    if (
      userClubName &&
      (ev.toClubName === userClubName || ev.fromClubName === userClubName)
    ) {
      if (ev.playerId) protectedPlayerIds.add(ev.playerId);
      if (ev.playerName) protectedNames.add(normalizeMediaTarget(ev.playerName));
    }
  }
  for (const pc of career.preContracts ?? []) {
    protectedPlayerIds.add(pc.playerId);
    protectedNames.add(normalizeMediaTarget(pc.playerName));
  }
  for (const al of career.activeLoans ?? []) {
    if (al.status === 'ACTIVE') {
      protectedPlayerIds.add(al.playerId);
    }
  }

  const nextClubs: Record<string, Club> = { ...career.clubs };
  const nextPlayers: Record<string, Player> = { ...career.players };
  const dirtyClubIds = new Set<string>();
  let moved = 0;
  let added = 0;
  let removed = 0;

  // Index existing players by normalized name
  const existingByNorm = new Map<string, Player[]>();
  const rebuildIndex = () => {
    existingByNorm.clear();
    for (const p of Object.values(nextPlayers)) {
      if (p.isAcademy) continue;
      const key = normalizeMediaTarget(p.name);
      const list = existingByNorm.get(key) ?? [];
      list.push(p);
      existingByNorm.set(key, list);
    }
  };
  rebuildIndex();

  const clearClubRefs = (clubId: string, playerId: string) => {
    const c = nextClubs[clubId];
    if (!c) return;
    let touched = false;
    if (c.tactics.slots.some((s) => s.playerId === playerId)) {
      c.tactics = {
        ...c.tactics,
        slots: c.tactics.slots.map((s) => (s.playerId === playerId ? { ...s, playerId: null } : s)),
      };
      touched = true;
    }
    if (c.tactics.benchIds?.includes(playerId)) {
      c.tactics = {
        ...c.tactics,
        benchIds: c.tactics.benchIds.filter((id) => id !== playerId),
      };
      touched = true;
    }
    if (Array.isArray(c.registeredPlayerIds) && c.registeredPlayerIds.includes(playerId)) {
      c.registeredPlayerIds = c.registeredPlayerIds.filter((id) => id !== playerId);
    }
    if (touched) dirtyClubIds.add(clubId);
  };

  // 1. Remove confirmed retired / out-of-league players (only if unprotected & AI-owned/FA)
  for (const [id, p] of Object.entries(nextPlayers)) {
    if (protectedPlayerIds.has(id)) continue;
    const norm = normalizeMediaTarget(p.name);
    if (protectedNames.has(norm)) continue;
    if (RETIRED_OR_OUT_OF_LEAGUE_2027.has(norm)) {
      if (p.clubId) clearClubRefs(p.clubId, id);
      delete nextPlayers[id];
      removed += 1;
    }
  }
  // Clean up legacy duplicate short-name "Coutinho" free agent if "Philippe Coutinho" exists
  const coutinhoHits = Object.values(nextPlayers).filter(
    (p) => normalizeMediaTarget(p.name) === 'coutinho' && p.clubId === null && !protectedPlayerIds.has(p.id),
  );
  const fullCoutinhoExists = Object.values(nextPlayers).some(
    (p) => normalizeMediaTarget(p.name) === 'philippe coutinho',
  );
  if (fullCoutinhoExists) {
    for (const dup of coutinhoHits) {
      delete nextPlayers[dup.id];
      removed += 1;
    }
  }
  rebuildIndex();

  // Track used shirt numbers per club
  const usedNumbersByClub = new Map<string, Set<number>>();
  const getUsedNumbers = (clubId: string): Set<number> => {
    let set = usedNumbersByClub.get(clubId);
    if (!set) {
      set = new Set<number>();
      for (const p of Object.values(nextPlayers)) {
        if (p.clubId === clubId && p.shirtNumber > 0) set.add(p.shirtNumber);
      }
      usedNumbersByClub.set(clubId, set);
    }
    return set;
  };

  // 2. Reconcile verified pack players: add missing club players / FAs & correct AI club placements
  const aliases = pack.clubAliases ?? {};
  for (const entry of pack.players) {
    const norm = normalizeMediaTarget(entry.name);
    if (!norm || protectedNames.has(norm)) continue;
    const isFa = isFreeAgentEntry(entry);
    const existingList = existingByNorm.get(norm) ?? [];

    if (isFa) {
      if (existingList.length === 0) {
        const fa = materializeFreeAgentPlayer(entry, career.season);
        nextPlayers[fa.id] = fa;
        existingByNorm.set(norm, [fa]);
        added += 1;
      }
      continue;
    }

    const destClubId =
      entry.clubId && nextClubs[entry.clubId]
        ? entry.clubId
        : matchClubToSeed(entry.clubId ?? '', entry.clubName ?? '', aliases).clubId;
    if (!destClubId || !nextClubs[destClubId]) continue;
    if (destClubId === career.userClubId) continue;

    if (existingList.length === 0) {
      const destClub = nextClubs[destClubId];
      const created = materializeNewPlayer(entry, destClub, getUsedNumbers(destClubId), career.season);
      nextPlayers[created.id] = created;
      existingByNorm.set(norm, [created]);
      dirtyClubIds.add(destClubId);
      added += 1;
    } else if (existingList.length === 1) {
      // Only auto-move unambiguous unique-name players currently at AI clubs or Free Agents
      const existing = existingList[0];
      if (
        !protectedPlayerIds.has(existing.id) &&
        existing.clubId !== destClubId &&
        existing.clubId !== career.userClubId &&
        existing.isRealDatabasePlayer
      ) {
        const oldClubId = existing.clubId;
        if (oldClubId) {
          const oldClubCount = Object.values(nextPlayers).filter(
            (p) => p.clubId === oldClubId && !p.isAcademy,
          ).length;
          if (oldClubCount <= 11) continue; // Keep every AI club >= 11 players
          clearClubRefs(oldClubId, existing.id);
        }
        const destClub = nextClubs[destClubId];
        existing.clubId = destClubId;
        existing.shirtNumber = pickUniqueShirtNumber(getUsedNumbers(destClubId), entry.shirtNumber || existing.shirtNumber);
        existing.contractYears = Math.max(1, existing.contractYears || 2);
        existing.isForeign =
          existing.nationality.toLowerCase() !== getLeagueNationLabel(destClub).toLowerCase();
        existing.transferListed = false;
        existing.loanListed = false;
        dirtyClubIds.add(destClubId);
        moved += 1;
      }
    }
  }

  // Rebuild tactics safely for touched AI clubs
  for (const clubId of dirtyClubIds) {
    if (clubId === career.userClubId) continue;
    const club = nextClubs[clubId];
    if (!club) continue;
    const squad = Object.values(nextPlayers).filter((p) => p.clubId === clubId && !p.isLoanedOut && !p.isAcademy);
    if (squad.length >= 11) {
      nextClubs[clubId] = {
        ...club,
        tactics: buildAutoTactics(club.tactics.formation, squad),
      };
    }
  }

  const changed = moved > 0 || added > 0 || removed > 0;
  return {
    career: {
      ...career,
      clubs: nextClubs,
      players: nextPlayers,
      lastBuiltInDbVersion: pack.version,
    },
    changed,
    summary: { moved, added, removed },
  };
}

/**
 * Evaluates how completely a DatabasePack covers the currently selected active nations/leagues.
 * A league counts as fully covered when >= 80% of its clubs have at least 1 real-player entry.
 */
export function computeLeagueCoverageReport(
  activeNations: NationId[],
  pack: DatabasePack | null,
): LeagueCoverageReport {
  const activeSet = new Set(activeNations);
  const targetLeagues = GLOBAL_NATIONS.filter((n) => activeSet.has(n.id)).flatMap((n) => [
    { leagueId: n.tier1.id, leagueName: n.tier1.name, nationId: n.id },
    { leagueId: n.tier2.id, leagueName: n.tier2.name, nationId: n.id },
  ]);

  const clubCountsByLeague = new Map<WorldLeagueId, Set<string>>();
  for (const seed of ALL_GLOBAL_CLUBS) {
    const s = clubCountsByLeague.get(seed.worldLeagueId) ?? new Set<string>();
    s.add(seed.id);
    clubCountsByLeague.set(seed.worldLeagueId, s);
  }

  const coveredClubsByLeague = new Map<WorldLeagueId, Set<string>>();
  const playerCountByLeague = new Map<WorldLeagueId, number>();

  if (pack) {
    const aliases = pack.clubAliases ?? {};
    for (const p of pack.players) {
      if (isFreeAgentEntry(p)) continue;
      const resolvedClubId =
        p.clubId && ALL_GLOBAL_CLUBS.some((c) => c.id === p.clubId)
          ? p.clubId
          : matchClubToSeed(p.clubId, p.clubName, aliases).clubId;
      const seed = resolvedClubId
        ? ALL_GLOBAL_CLUBS.find((c) => c.id === resolvedClubId)
        : undefined;
      const lid = seed?.worldLeagueId ?? p.leagueId;
      if (!lid) continue;
      playerCountByLeague.set(lid, (playerCountByLeague.get(lid) ?? 0) + 1);
      if (resolvedClubId) {
        const set = coveredClubsByLeague.get(lid) ?? new Set<string>();
        set.add(resolvedClubId);
        coveredClubsByLeague.set(lid, set);
      }
    }
  }

  const coveredLeagues: LeagueCoverageItem[] = [];
  const partialLeagues: LeagueCoverageItem[] = [];
  const missingLeagues: LeagueCoverageItem[] = [];

  for (const meta of targetLeagues) {
    const totalClubs = clubCountsByLeague.get(meta.leagueId)?.size ?? 0;
    const coveredClubs = coveredClubsByLeague.get(meta.leagueId)?.size ?? 0;
    const playerCount = playerCountByLeague.get(meta.leagueId) ?? 0;
    const item: LeagueCoverageItem = {
      leagueId: meta.leagueId,
      leagueName: meta.leagueName,
      nationId: meta.nationId,
      coveredClubs,
      totalClubs,
      playerCount,
    };
    if (totalClubs > 0 && coveredClubs >= Math.ceil(totalClubs * 0.8)) {
      coveredLeagues.push(item);
    } else if (coveredClubs > 0 || playerCount > 0) {
      partialLeagues.push(item);
    } else {
      missingLeagues.push(item);
    }
  }

  return {
    totalActiveLeagues: targetLeagues.length,
    coveredLeagues,
    partialLeagues,
    missingLeagues,
  };
}

/** Lightweight CSV template for delta transfer patches (add/move players without full re-import). */
export function buildTransferPatchTemplateCsv(): string {
  const header = [
    'playerName',
    'fromClub',
    'toClub',
    'position',
    'age',
    'nationality',
    'shirtNumber',
    'marketValueEur',
    'feeEur',
    'contractYears',
    'transferType',
    'transferDate',
    'photoUrl',
  ].join(',');
  const rows = [
    'Contoh Pemain A,Persib Bandung,Persija Jakarta,AM,23,Indonesia,10,450000,300000,3,PERMANENT,2026-12-27,',
    'Contoh Pemain B,Chelsea,Manchester City,CM,25,Argentina,8,125000000,125000000,5,PERMANENT,2026-08-15,',
  ];
  return [header, ...rows].join('\n');
}

function normalizeTransferType(raw: unknown): TransferPatchType {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'LOAN' || s === 'PINJAM' || s === 'PINJAMAN') return 'LOAN';
  if (s === 'FREE' || s === 'GRATIS' || s === 'BEBAS') return 'FREE';
  return 'PERMANENT';
}

export interface TransferPatchParseResult {
  entries: TransferPatchEntry[];
  errors: ImportRowIssue[];
  warnings: ImportRowIssue[];
}

/** Parses and validates a CSV or JSON transfer patch file safely. */
export function parseTransferPatchText(
  rawText: string,
  fileName: string,
  aliases?: Record<string, string>,
): TransferPatchParseResult {
  const errors: ImportRowIssue[] = [];
  const warnings: ImportRowIssue[] = [];
  const entries: TransferPatchEntry[] = [];

  if (rawText.length > MAX_IMPORT_BYTES) {
    errors.push({
      row: 0,
      severity: 'error',
      field: 'file',
      message: 'Ukuran file patch melebihi batas aman 15 MB.',
    });
    return { entries, errors, warnings };
  }

  const trimmed = rawText.trim();
  const isJson = fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[');
  let rawObjects: Array<{ row: number; obj: Record<string, unknown> }> = [];

  if (isJson) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { transfers?: unknown[] }).transfers)
        ? (parsed as { transfers: unknown[] }).transfers
        : [];
      rawObjects = list
        .slice(0, MAX_IMPORT_ROWS)
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .map((obj, idx) => ({ row: idx + 1, obj }));
    } catch {
      errors.push({ row: 0, severity: 'error', field: 'file', message: 'Format JSON tidak valid.' });
      return { entries, errors, warnings };
    }
  } else {
    const grid = parseCsvRows(trimmed);
    if (grid.length < 2) {
      errors.push({ row: 0, severity: 'error', field: 'file', message: 'CSV patch harus memiliki header dan minimal 1 baris.' });
      return { entries, errors, warnings };
    }
    const headers = grid[0].map((h) => h.trim());
    for (let r = 1; r < grid.length && r <= MAX_IMPORT_ROWS; r++) {
      const obj: Record<string, unknown> = {};
      headers.forEach((h, c) => {
        obj[h] = grid[r][c] ?? '';
      });
      rawObjects.push({ row: r + 1, obj });
    }
  }

  rawObjects.forEach(({ row, obj }, idx) => {
    const lower: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj)) {
      const lk = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (v !== null && v !== undefined && typeof v !== 'object') {
        lower[lk] = String(v).trim();
      }
    }

    const playerName = getCsvVal(lower, ['playername', 'name', 'nama', 'pemain']);
    const toClubName = getCsvVal(lower, ['toclub', 'toclubname', 'clubto', 'newclub', 'klubtujuan', 'toclubid']);
    if (!playerName || !toClubName) {
      errors.push({
        row,
        severity: 'error',
        field: !playerName ? 'playerName' : 'toClub',
        message: 'Nama pemain dan klub tujuan wajib diisi.',
        playerName: playerName || undefined,
      });
      return;
    }

    const fromClubName = getCsvVal(lower, ['fromclub', 'fromclubname', 'oldclub', 'klubasal', 'fromclubid']) || undefined;
    const rawToId = getCsvVal(lower, ['toclubid']);
    const rawFromId = getCsvVal(lower, ['fromclubid']);
    const toMatch = matchClubToSeed(rawToId || undefined, toClubName, aliases);
    const fromMatch = fromClubName || rawFromId ? matchClubToSeed(rawFromId || undefined, fromClubName ?? '', aliases) : undefined;

    if (!toMatch.clubId) {
      warnings.push({
        row,
        severity: 'warning',
        field: 'toClub',
        message: `Klub tujuan "${toClubName}" belum cocok otomatis.`,
        playerName,
      });
    }

    const pos = normalizePosition(getCsvVal(lower, ['position', 'pos', 'posisi'])) ?? 'CM';
    const age = parseOptionalNumber(getCsvVal(lower, ['age', 'usia', 'umur']), 15, 45);
    const shirtNumber = parseOptionalNumber(getCsvVal(lower, ['shirtnumber', 'number', 'no', 'punggung']), 1, 99);
    const marketValueEur = parseOptionalNumber(getCsvVal(lower, ['marketvalueeur', 'marketvalue', 'value', 'nilai']), 0, 500_000_000);
    const feeEur = parseOptionalNumber(getCsvVal(lower, ['feeeur', 'fee', 'biaya']), 0, 500_000_000);
    const contractYears = parseOptionalNumber(getCsvVal(lower, ['contractyears', 'contract', 'kontrak']), 1, 6);
    const rawPhoto = getCsvVal(lower, ['photourl', 'photo', 'avatar', 'foto']);
    const photoUrl = rawPhoto ? sanitizeExternalImageUrl(rawPhoto) : undefined;

    entries.push({
      id: `patch_${Date.now()}_${idx}`,
      playerName,
      fromClubName,
      fromClubId: fromMatch?.clubId,
      toClubName,
      toClubId: toMatch.clubId,
      position: pos,
      age: age !== undefined ? Math.round(age) : undefined,
      nationality: getCsvVal(lower, ['nationality', 'nation', 'negara']) || undefined,
      shirtNumber: shirtNumber !== undefined ? Math.round(shirtNumber) : undefined,
      marketValueEur,
      feeEur,
      contractYears: contractYears !== undefined ? Math.round(contractYears) : undefined,
      transferType: normalizeTransferType(getCsvVal(lower, ['transfertype', 'type', 'jenis'])),
      transferDate: getCsvVal(lower, ['transferdate', 'date', 'tanggal']) || undefined,
      photoUrl,
    });
  });

  return { entries, errors, warnings };
}

export interface TransferPatchApplySummary {
  movedCount: number;
  addedCount: number;
  skippedCount: number;
  clubsTouched: number;
  mediaApplied: number;
}

/**
 * Applies delta transfer patches cleanly to an active CareerState:
 * moves existing matched players (or adds new ones) without resetting standings/schedules.
 */
export async function applyTransferPatchToCareer(
  career: CareerState,
  entries: TransferPatchEntry[],
  aliases?: Record<string, string>,
): Promise<{ career: CareerState; summary: TransferPatchApplySummary }> {
  const nextPlayers: Record<string, Player> = { ...career.players };
  const touchedClubs = new Set<string>();
  const mediaToSave: Array<Omit<MediaAssetRecord, 'key' | 'updatedAt'>> = [];

  let movedCount = 0;
  let addedCount = 0;
  let skippedCount = 0;

  for (const entry of entries) {
    const resolvedToId =
      entry.toClubId && career.clubs[entry.toClubId]
        ? entry.toClubId
        : matchClubToSeed(entry.toClubId, entry.toClubName, aliases).clubId;

    if (!resolvedToId || !career.clubs[resolvedToId]) {
      skippedCount += 1;
      continue;
    }

    const toClub = career.clubs[resolvedToId];
    const resolvedFromId =
      entry.fromClubId && career.clubs[entry.fromClubId]
        ? entry.fromClubId
        : entry.fromClubName
        ? matchClubToSeed(entry.fromClubId, entry.fromClubName, aliases).clubId
        : undefined;

    const normName = normalizeMediaTarget(entry.playerName);
    const allPlayers = Object.values(nextPlayers);
    const matched =
      (resolvedFromId
        ? allPlayers.find((p) => p.clubId === resolvedFromId && normalizeMediaTarget(p.name) === normName)
        : undefined) ??
      allPlayers.find((p) => normalizeMediaTarget(p.name) === normName);

    const usedNumbers = new Set(
      Object.values(nextPlayers)
        .filter((p) => p.clubId === resolvedToId)
        .map((p) => p.shirtNumber),
    );

    if (matched) {
      const oldClubId = matched.clubId;
      if (oldClubId && oldClubId !== resolvedToId) {
        touchedClubs.add(oldClubId);
      }
      touchedClubs.add(resolvedToId);
      const nextMv = entry.marketValueEur ? Math.max(1, Math.round(eurToBase(entry.marketValueEur))) : matched.marketValue;
      const nationLabel = getLeagueNationLabel(toClub).toLowerCase();
      const nat = entry.nationality || matched.nationality;

      nextPlayers[matched.id] = {
        ...matched,
        clubId: resolvedToId,
        nationality: nat,
        isForeign: nat.toLowerCase() !== nationLabel,
        age: entry.age !== undefined ? clamp(entry.age, 15, 45) : matched.age,
        shirtNumber: entry.shirtNumber ? pickUniqueShirtNumber(usedNumbers, entry.shirtNumber) : (usedNumbers.has(matched.shirtNumber) ? pickUniqueShirtNumber(usedNumbers) : matched.shirtNumber),
        position: entry.position || matched.position,
        marketValue: nextMv,
        contractYears: entry.contractYears ?? (entry.transferType === 'LOAN' ? 1 : Math.max(2, matched.contractYears)),
        transferListed: false,
        loanListed: false,
        isLoanedOut: false,
      };
      movedCount += 1;

      if (entry.photoUrl) {
        mediaToSave.push({
          category: 'player',
          targetId: matched.id,
          label: matched.name,
          source: 'REMOTE_URL',
          dataUrlOrUrl: entry.photoUrl,
        });
      }
    } else {
      const dbEntry: DatabasePlayerEntry = {
        id: entry.id,
        name: entry.playerName,
        clubId: resolvedToId,
        clubName: toClub.name,
        leagueId: toClub.worldLeagueId,
        nationId: toClub.nationId,
        nationality: entry.nationality || getLeagueNationLabel(toClub),
        age: entry.age ?? 23,
        shirtNumber: entry.shirtNumber,
        position: entry.position,
        marketValueEur: entry.marketValueEur,
        contractYears: entry.contractYears ?? (entry.transferType === 'LOAN' ? 1 : 3),
        photoUrl: entry.photoUrl,
        source: 'EDITOR',
      };
      const np = materializeNewPlayer(dbEntry, toClub, usedNumbers, career.season);
      nextPlayers[np.id] = np;
      touchedClubs.add(resolvedToId);
      addedCount += 1;

      if (entry.photoUrl) {
        mediaToSave.push({
          category: 'player',
          targetId: np.id,
          label: np.name,
          source: 'REMOTE_URL',
          dataUrlOrUrl: entry.photoUrl,
        });
      }
    }
  }

  let nextCareer: CareerState = {
    ...career,
    players: nextPlayers,
  };
  for (const cid of touchedClubs) {
    nextCareer = rebuildClubTacticsSafe(nextCareer, cid);
  }

  let mediaApplied = 0;
  if (mediaToSave.length > 0) {
    mediaApplied = await bulkUpsertMediaAssets(mediaToSave).catch(() => 0);
  }

  return {
    career: nextCareer,
    summary: {
      movedCount,
      addedCount,
      skippedCount,
      clubsTouched: touchedClubs.size,
      mediaApplied,
    },
  };
}
