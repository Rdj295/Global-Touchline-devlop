import fs from 'node:fs';
import path from 'node:path';
import type {
  CompactClubBlock,
  CompactPlayerTuple,
} from '../src/data/realPlayers2026Bundle';
import type {
  CompactHistoryTuple,
  CompactRealPlayerProfile,
  LeagueProfileMap,
} from '../src/data/realPlayerProfiles2026Bundle';
import {
  buildSampleDbPatchTemplate,
  normalizeDbPatchKey,
  parseDbPatchJson,
} from '../src/engine/dbPatchEngine';
import type {
  DbPatchDocument,
  DbPatchIssue,
  DbPatchOperation,
} from '../src/types/database';
import type {
  NationId,
  PlayerCareerHistoryEntry,
  PlayerRole,
  Position,
  WorldLeagueId,
} from '../src/types/game';

const ROOT_DIR = process.cwd();
const REALDB_DIR = path.join(ROOT_DIR, 'src', 'data', 'realdb');
const PLAYERS_DIR = path.join(REALDB_DIR, 'players');
const PROFILES_DIR = path.join(REALDB_DIR, 'profiles');
const PATCHES_DIR = path.join(REALDB_DIR, 'patches');
const MANIFEST_PATH = path.join(PATCHES_DIR, 'manifest.json');
const TEMPLATE_PATH = path.join(PATCHES_DIR, 'example-patch.template.json');

const PLAYERS_BUNDLE_PATH = path.join(ROOT_DIR, 'src', 'data', 'realPlayers2026Bundle.ts');
const PROFILES_BUNDLE_PATH = path.join(ROOT_DIR, 'src', 'data', 'realPlayerProfiles2026Bundle.ts');
const PACK_META_PATH = path.join(ROOT_DIR, 'src', 'data', 'builtInRealPackMeta.ts');

const EUROPE_LEAGUES = new Set<string>([
  'ENG_1', 'ENG_2', 'ESP_1', 'ESP_2', 'ITA_1', 'ITA_2',
  'GER_1', 'GER_2', 'FRA_1', 'FRA_2', 'NED_1', 'NED_2',
  'POR_1', 'POR_2',
]);
const AMERICAS_LEAGUES = new Set<string>(['USA_1', 'BRA_1', 'BRA_2']);
const ASIA_LEAGUES = new Set<string>([
  'IDN_1', 'IDN_2', 'KSA_1', 'JPN_1', 'KOR_1', 'CHN_1',
  'QAT_1', 'AUS_1', 'THA_1', 'MAS_1', 'VIE_1', 'SGP_1',
]);

const VALID_POSITIONS = new Set<Position>([
  'GK', 'LB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST',
]);

const VALID_OP_TYPES = new Set<DbPatchOperation['op']>([
  'TRANSFER',
  'UPDATE_RATING',
  'UPDATE_PROFILE',
  'ADD_PLAYER',
  'REMOVE_PLAYER',
  'PROMOTE_RELEGATE_CLUB',
]);

interface PatchManifest {
  patches: string[];
}

function resolveRegion(leagueId: string, clubId?: string): string {
  if (clubId === 'FREE_AGENT') return 'free-agents';
  if (EUROPE_LEAGUES.has(leagueId)) return 'europe';
  if (AMERICAS_LEAGUES.has(leagueId)) return 'americas';
  if (ASIA_LEAGUES.has(leagueId)) return 'asia';
  return 'misc';
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function listJsonFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listJsonFilesRecursive(full));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      results.push(full);
    }
  }
  return results.sort((a, b) => a.localeCompare(b));
}

function writeJsonPretty(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function compactFoot(foot?: 'Left' | 'Right' | 'Either'): 'L' | 'R' | 'E' {
  if (foot === 'Left') return 'L';
  if (foot === 'Either') return 'E';
  return 'R';
}

function compactHistory(history?: PlayerCareerHistoryEntry[]): CompactHistoryTuple[] | undefined {
  if (!history || history.length === 0) return undefined;
  return history.map((h) => [
    h.season,
    h.seasonLabel,
    h.clubName,
    h.leagueLabel,
    h.apps,
    h.goals,
    h.assists,
    h.avgRating,
  ]);
}

function inferRoleFromPosition(pos: Position): PlayerRole {
  switch (pos) {
    case 'GK': return 'Goalkeeper';
    case 'CB': return 'Central Defender';
    case 'LB':
    case 'RB': return 'Full-Back';
    case 'DM': return 'Anchor Man';
    case 'CM': return 'Central Midfielder';
    case 'AM': return 'Advanced Playmaker';
    case 'LW':
    case 'RW': return 'Winger';
    case 'ST': return 'Advanced Forward';
  }
}

async function runSplit(): Promise<void> {
  const { ALL_2026_27_BLOCKS } = await import('../src/data/realPlayers2026Bundle');
  const { ALL_VERIFIED_PROFILES_2026 } = await import('../src/data/realPlayerProfiles2026Bundle');

  // Preserve exact league order & club order inside each league file
  const clubToLeague = new Map<string, string>();
  const playerGroups = new Map<string, CompactClubBlock[]>();
  const leagueOrder: string[] = [];

  for (const block of ALL_2026_27_BLOCKS) {
    const isFA = block.clubId === 'FREE_AGENT';
    const region = resolveRegion(block.leagueId, block.clubId);
    const groupKey = isFA ? 'free-agents/FREE_AGENT.json' : `${region}/${block.leagueId}.json`;
    if (!isFA) {
      clubToLeague.set(block.clubId, `${region}/${block.leagueId}.json`);
    }
    if (!playerGroups.has(groupKey)) {
      playerGroups.set(groupKey, []);
      leagueOrder.push(groupKey);
    }
    playerGroups.get(groupKey)!.push(block);
  }

  // Clear old generated player/profile folders so stale files don't linger
  if (fs.existsSync(PLAYERS_DIR)) fs.rmSync(PLAYERS_DIR, { recursive: true, force: true });
  if (fs.existsSync(PROFILES_DIR)) fs.rmSync(PROFILES_DIR, { recursive: true, force: true });

  for (const relPath of leagueOrder) {
    writeJsonPretty(path.join(PLAYERS_DIR, relPath), playerGroups.get(relPath)!);
  }

  const profileGroups = new Map<string, LeagueProfileMap>();
  for (const [key, profile] of Object.entries(ALL_VERIFIED_PROFILES_2026)) {
    const sepIdx = key.indexOf(':');
    const clubId = sepIdx >= 0 ? key.slice(0, sepIdx) : '';
    let groupKey: string;
    if (clubId === 'FREE_AGENT') {
      groupKey = 'free-agents/FREE_AGENT.json';
    } else if (clubToLeague.has(clubId)) {
      groupKey = clubToLeague.get(clubId)!;
    } else {
      groupKey = 'misc/UNMATCHED.json';
    }
    if (!profileGroups.has(groupKey)) {
      profileGroups.set(groupKey, {});
    }
    profileGroups.get(groupKey)![key] = profile;
  }

  for (const [relPath, profileMap] of profileGroups.entries()) {
    writeJsonPretty(path.join(PROFILES_DIR, relPath), profileMap);
  }

  ensureDir(PATCHES_DIR);
  if (!fs.existsSync(MANIFEST_PATH)) {
    writeJsonPretty(MANIFEST_PATH, { patches: [] } satisfies PatchManifest);
  }
  writeJsonPretty(TEMPLATE_PATH, buildSampleDbPatchTemplate());

  const totalPlayers = ALL_2026_27_BLOCKS.reduce((sum, b) => sum + b.players.length, 0);
  const totalProfiles = Object.keys(ALL_VERIFIED_PROFILES_2026).length;
  console.log(
    `Split complete: ${playerGroups.size} player files (${ALL_2026_27_BLOCKS.length} blocks, ${totalPlayers} players), ${profileGroups.size} profile files (${totalProfiles} profiles).`,
  );
  console.log(`Patch manifest: ${path.relative(ROOT_DIR, MANIFEST_PATH)}`);
  console.log(`Patch template: ${path.relative(ROOT_DIR, TEMPLATE_PATH)}`);
}

function loadModularData(): {
  blocks: CompactClubBlock[];
  profiles: LeagueProfileMap;
} {
  const playerFiles = listJsonFilesRecursive(PLAYERS_DIR);
  if (playerFiles.length === 0) {
    throw new Error(
      `No modular player files found in ${PLAYERS_DIR}. Run "npx tsx scripts/build-real-db.ts --split" first.`,
    );
  }

  // Keep a predictable league order: Europe -> Americas -> Asia -> Free Agents
  const regionRank = (rel: string): number => {
    if (rel.startsWith('europe')) return 0;
    if (rel.startsWith('americas')) return 1;
    if (rel.startsWith('asia')) return 2;
    if (rel.startsWith('misc')) return 3;
    return 4;
  };

  playerFiles.sort((a, b) => {
    const ra = regionRank(path.relative(PLAYERS_DIR, a).replace(/\\/g, '/'));
    const rb = regionRank(path.relative(PLAYERS_DIR, b).replace(/\\/g, '/'));
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });

  const blocks: CompactClubBlock[] = [];
  for (const file of playerFiles) {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as CompactClubBlock[];
    if (!Array.isArray(raw)) {
      throw new Error(`Expected array of club blocks in ${path.relative(ROOT_DIR, file)}`);
    }
    for (const block of raw) {
      blocks.push({
        clubId: block.clubId,
        clubName: block.clubName,
        leagueId: block.leagueId,
        nationId: block.nationId,
        players: block.players.map((t) => [...t] as CompactPlayerTuple),
      });
    }
  }

  const profileFiles = listJsonFilesRecursive(PROFILES_DIR);
  const profiles: LeagueProfileMap = {};
  for (const file of profileFiles) {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as LeagueProfileMap;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`Expected object profile map in ${path.relative(ROOT_DIR, file)}`);
    }
    for (const [k, v] of Object.entries(raw)) {
      profiles[k] = { ...v };
    }
  }

  return { blocks, profiles };
}

function findPlayerTuple(
  blocks: CompactClubBlock[],
  playerName: string,
  clubId?: string,
): { blockIdx: number; playerIdx: number } | null {
  const normTarget = normalizeDbPatchKey(playerName);
  if (clubId) {
    for (let bi = 0; bi < blocks.length; bi++) {
      if (blocks[bi].clubId !== clubId) continue;
      const pi = blocks[bi].players.findIndex((p) => normalizeDbPatchKey(p[0]) === normTarget);
      if (pi >= 0) return { blockIdx: bi, playerIdx: pi };
    }
  }
  for (let bi = 0; bi < blocks.length; bi++) {
    const pi = blocks[bi].players.findIndex((p) => normalizeDbPatchKey(p[0]) === normTarget);
    if (pi >= 0) return { blockIdx: bi, playerIdx: pi };
  }
  return null;
}

function findBlockByClubId(blocks: CompactClubBlock[], clubId: string): number {
  return blocks.findIndex((b) => b.clubId === clubId);
}

function checkShirtClash(
  blocks: CompactClubBlock[],
  clubId: string,
  shirtNumber: number | undefined,
  ignoreName: string | undefined,
  opIndex: number,
  opType: DbPatchOperation['op'],
  warnings: DbPatchIssue[],
): void {
  if (!shirtNumber || clubId === 'FREE_AGENT') return;
  const bi = findBlockByClubId(blocks, clubId);
  if (bi < 0) return;
  const clash = blocks[bi].players.find(
    (p) => p[7] === shirtNumber && (!ignoreName || normalizeDbPatchKey(p[0]) !== normalizeDbPatchKey(ignoreName)),
  );
  if (clash) {
    warnings.push({
      opIndex,
      opType,
      severity: 'warning',
      code: 'SHIRT_NUMBER_CONFLICT',
      message: `Shirt #${shirtNumber} at ${clubId} is already assigned to ${clash[0]}.`,
      target: clash[0],
    });
  }
}

function applyPatchToCompactData(
  blocks: CompactClubBlock[],
  profiles: LeagueProfileMap,
  doc: DbPatchDocument,
  errors: DbPatchIssue[],
  warnings: DbPatchIssue[],
): void {
  doc.operations.forEach((op, opIndex) => {
    if (!op || typeof op !== 'object' || !VALID_OP_TYPES.has(op.op)) {
      errors.push({
        opIndex,
        opType: 'TRANSFER',
        severity: 'error',
        code: 'UNKNOWN_OP',
        message: `[${doc.patchId}] Unsupported or missing operation at index ${opIndex}.`,
      });
      return;
    }

    switch (op.op) {
      case 'TRANSFER': {
        const found = findPlayerTuple(blocks, op.playerName, op.fromClubId);
        if (!found) {
          errors.push({
            opIndex,
            opType: 'TRANSFER',
            severity: 'error',
            code: 'PLAYER_NOT_FOUND',
            message: `[${doc.patchId}] Player "${op.playerName}" not found.`,
            target: op.playerName,
          });
          return;
        }
        let targetBi = findBlockByClubId(blocks, op.toClubId);
        if (targetBi < 0 && op.toClubId === 'FREE_AGENT') {
          blocks.push({
            clubId: 'FREE_AGENT',
            clubName: 'Free Agent',
            leagueId: 'ENG_1',
            nationId: 'ENG',
            players: [],
          });
          targetBi = blocks.length - 1;
        }
        if (targetBi < 0) {
          errors.push({
            opIndex,
            opType: 'TRANSFER',
            severity: 'error',
            code: 'TARGET_CLUB_NOT_FOUND',
            message: `[${doc.patchId}] Target club "${op.toClubId}" does not exist.`,
            target: op.playerName,
          });
          return;
        }
        const sourceBlock = blocks[found.blockIdx];
        const targetBlock = blocks[targetBi];
        const [tuple] = sourceBlock.players.splice(found.playerIdx, 1);
        checkShirtClash(blocks, targetBlock.clubId, op.shirtNumber, tuple[0], opIndex, 'TRANSFER', warnings);
        if (op.marketValueEur !== undefined) {
          tuple[6] = Math.round((Math.max(0, op.marketValueEur) / 1_000_000) * 100) / 100;
        }
        if (op.shirtNumber !== undefined) {
          tuple[7] = op.shirtNumber;
        }
        targetBlock.players.push(tuple);

        // Follow player profile across clubs
        const oldKey = `${sourceBlock.clubId}:${tuple[0]}`;
        const newKey = `${targetBlock.clubId}:${tuple[0]}`;
        if (oldKey !== newKey && profiles[oldKey]) {
          profiles[newKey] = profiles[oldKey];
          delete profiles[oldKey];
        }
        break;
      }

      case 'UPDATE_RATING': {
        const found = findPlayerTuple(blocks, op.playerName, op.clubId);
        if (!found) {
          errors.push({
            opIndex,
            opType: 'UPDATE_RATING',
            severity: 'error',
            code: 'PLAYER_NOT_FOUND',
            message: `[${doc.patchId}] Player "${op.playerName}" not found for rating update.`,
            target: op.playerName,
          });
          return;
        }
        if (op.ca !== undefined && (op.ca < 1 || op.ca > 100)) {
          errors.push({ opIndex, opType: 'UPDATE_RATING', severity: 'error', code: 'INVALID_CA', message: `[${doc.patchId}] Invalid CA ${op.ca} for "${op.playerName}".`, target: op.playerName });
          return;
        }
        if (op.dynamicPa !== undefined && (op.dynamicPa < 1 || op.dynamicPa > 100)) {
          errors.push({ opIndex, opType: 'UPDATE_RATING', severity: 'error', code: 'INVALID_PA', message: `[${doc.patchId}] Invalid PA ${op.dynamicPa} for "${op.playerName}".`, target: op.playerName });
          return;
        }
        if (op.age !== undefined && (op.age < 15 || op.age > 50)) {
          errors.push({ opIndex, opType: 'UPDATE_RATING', severity: 'error', code: 'INVALID_AGE', message: `[${doc.patchId}] Invalid age ${op.age} for "${op.playerName}".`, target: op.playerName });
          return;
        }
        if (op.position && !VALID_POSITIONS.has(op.position)) {
          errors.push({ opIndex, opType: 'UPDATE_RATING', severity: 'error', code: 'INVALID_POSITION', message: `[${doc.patchId}] Invalid position "${op.position}" for "${op.playerName}".`, target: op.playerName });
          return;
        }
        const block = blocks[found.blockIdx];
        const tuple = block.players[found.playerIdx];
        if (op.position) {
          tuple[1] = op.position;
          const pKey = `${block.clubId}:${tuple[0]}`;
          if (profiles[pKey]?.pos) profiles[pKey].pos = op.position;
        }
        if (op.age !== undefined) tuple[2] = op.age;
        if (op.nationality) tuple[3] = op.nationality;
        if (op.ca !== undefined) tuple[4] = op.ca;
        if (op.dynamicPa !== undefined) tuple[5] = op.dynamicPa;
        if (op.marketValueEur !== undefined) {
          tuple[6] = Math.round((Math.max(0, op.marketValueEur) / 1_000_000) * 100) / 100;
        }
        if (op.shirtNumber !== undefined) {
          checkShirtClash(blocks, block.clubId, op.shirtNumber, tuple[0], opIndex, 'UPDATE_RATING', warnings);
          tuple[7] = op.shirtNumber;
        }
        break;
      }

      case 'UPDATE_PROFILE': {
        const found = findPlayerTuple(blocks, op.playerName, op.clubId);
        if (!found) {
          errors.push({
            opIndex,
            opType: 'UPDATE_PROFILE',
            severity: 'error',
            code: 'PLAYER_NOT_FOUND',
            message: `[${doc.patchId}] Player "${op.playerName}" not found for profile update.`,
            target: op.playerName,
          });
          return;
        }
        const block = blocks[found.blockIdx];
        const tuple = block.players[found.playerIdx];
        const key = `${block.clubId}:${tuple[0]}`;
        const existing: CompactRealPlayerProfile = profiles[key] ?? {
          h: 180,
          w: 75,
          f: 'R',
          r: inferRoleFromPosition(tuple[1]),
        };
        if (op.heightCm !== undefined) existing.h = op.heightCm;
        if (op.weightKg !== undefined) existing.w = op.weightKg;
        if (op.preferredFoot) existing.f = compactFoot(op.preferredFoot);
        if (op.secondaryPositions) existing.sec = [...op.secondaryPositions];
        if (op.primaryRole) existing.r = op.primaryRole;
        if (op.roleFamiliarity && op.primaryRole) {
          const secRoles = Object.entries(op.roleFamiliarity)
            .filter(([role]) => role !== op.primaryRole)
            .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
            .map(([role]) => role as PlayerRole);
          if (secRoles.length > 0) existing.sr = secRoles;
        }
        if (op.careerHistory) existing.hist = compactHistory(op.careerHistory);
        profiles[key] = existing;
        break;
      }

      case 'ADD_PLAYER': {
        const targetBi = findBlockByClubId(blocks, op.clubId);
        if (targetBi < 0) {
          errors.push({
            opIndex,
            opType: 'ADD_PLAYER',
            severity: 'error',
            code: 'TARGET_CLUB_NOT_FOUND',
            message: `[${doc.patchId}] Club "${op.clubId}" for new player "${op.name}" does not exist.`,
            target: op.name,
          });
          return;
        }
        if (!VALID_POSITIONS.has(op.position)) {
          errors.push({ opIndex, opType: 'ADD_PLAYER', severity: 'error', code: 'INVALID_POSITION', message: `[${doc.patchId}] Invalid position "${op.position}" for "${op.name}".`, target: op.name });
          return;
        }
        if (op.ca < 1 || op.ca > 100 || op.dynamicPa < 1 || op.dynamicPa > 100) {
          errors.push({ opIndex, opType: 'ADD_PLAYER', severity: 'error', code: 'INVALID_CA_PA', message: `[${doc.patchId}] Invalid CA/PA for "${op.name}".`, target: op.name });
          return;
        }
        if (op.age < 15 || op.age > 50) {
          errors.push({ opIndex, opType: 'ADD_PLAYER', severity: 'error', code: 'INVALID_AGE', message: `[${doc.patchId}] Invalid age ${op.age} for "${op.name}".`, target: op.name });
          return;
        }
        const block = blocks[targetBi];
        const dup = block.players.find((p) => normalizeDbPatchKey(p[0]) === normalizeDbPatchKey(op.name));
        if (dup) {
          errors.push({
            opIndex,
            opType: 'ADD_PLAYER',
            severity: 'error',
            code: 'DUPLICATE_NAME_IN_CLUB',
            message: `[${doc.patchId}] Player "${op.name}" already exists at ${block.clubId}.`,
            target: op.name,
          });
          return;
        }
        checkShirtClash(blocks, block.clubId, op.shirtNumber, undefined, opIndex, 'ADD_PLAYER', warnings);
        const mvM = Math.round((Math.max(0, op.marketValueEur) / 1_000_000) * 100) / 100;
        const tuple: CompactPlayerTuple =
          op.shirtNumber !== undefined
            ? [op.name, op.position, op.age, op.nationality, op.ca, op.dynamicPa, mvM, op.shirtNumber]
            : [op.name, op.position, op.age, op.nationality, op.ca, op.dynamicPa, mvM];
        block.players.push(tuple);
        if (op.heightCm || op.weightKg || op.preferredFoot || op.primaryRole || op.careerHistory) {
          const profile: CompactRealPlayerProfile = {
            h: op.heightCm ?? 180,
            w: op.weightKg ?? 75,
            f: compactFoot(op.preferredFoot),
            r: op.primaryRole ?? inferRoleFromPosition(op.position),
          };
          if (op.secondaryPositions?.length) profile.sec = [...op.secondaryPositions];
          if (op.careerHistory?.length) profile.hist = compactHistory(op.careerHistory);
          profiles[`${block.clubId}:${op.name}`] = profile;
        }
        break;
      }

      case 'REMOVE_PLAYER': {
        const found = findPlayerTuple(blocks, op.playerName, op.clubId);
        if (!found) {
          errors.push({
            opIndex,
            opType: 'REMOVE_PLAYER',
            severity: 'error',
            code: 'PLAYER_NOT_FOUND',
            message: `[${doc.patchId}] Player "${op.playerName}" not found to remove.`,
            target: op.playerName,
          });
          return;
        }
        const block = blocks[found.blockIdx];
        const [removed] = block.players.splice(found.playerIdx, 1);
        delete profiles[`${block.clubId}:${removed[0]}`];
        break;
      }

      case 'PROMOTE_RELEGATE_CLUB': {
        const bi = findBlockByClubId(blocks, op.clubId);
        if (bi < 0) {
          errors.push({
            opIndex,
            opType: 'PROMOTE_RELEGATE_CLUB',
            severity: 'error',
            code: 'CLUB_NOT_FOUND',
            message: `[${doc.patchId}] Club "${op.clubId}" not found for league move.`,
            target: op.clubId,
          });
          return;
        }
        blocks[bi].leagueId = op.toLeagueId as WorldLeagueId;
        if (op.toNationId) blocks[bi].nationId = op.toNationId as NationId;
        if (op.clubName) blocks[bi].clubName = op.clubName;
        break;
      }
    }
  });
}

function validateCompactData(
  blocks: CompactClubBlock[],
  profiles: LeagueProfileMap,
  errors: DbPatchIssue[],
  warnings: DbPatchIssue[],
): {
  playerCount: number;
  clubCount: number;
  leagueCount: number;
  freeAgentCount: number;
  verifiedPlayerCount: number;
  fullHistoryCount: number;
  orphanProfiles: number;
} {
  const seenClubs = new Set<string>();
  const leagueSet = new Set<string>();
  let playerCount = 0;
  let freeAgentCount = 0;
  let verifiedPlayerCount = 0;
  let fullHistoryCount = 0;

  blocks.forEach((block, bi) => {
    const isFA = block.clubId === 'FREE_AGENT';
    if (!isFA) {
      if (seenClubs.has(block.clubId)) {
        errors.push({
          opIndex: bi,
          opType: 'ADD_PLAYER',
          severity: 'error',
          code: 'DUPLICATE_CLUB_ID',
          message: `Duplicate club block "${block.clubId}".`,
          target: block.clubId,
        });
      }
      seenClubs.add(block.clubId);
      leagueSet.add(block.leagueId);
      if (block.players.length < 11) {
        warnings.push({
          opIndex: bi,
          opType: 'REMOVE_PLAYER',
          severity: 'warning',
          code: 'SMALL_SQUAD',
          message: `Club "${block.clubId}" (${block.clubName}) has only ${block.players.length} players.`,
          target: block.clubId,
        });
      }
    }

    const seenInClub = new Set<string>();
    block.players.forEach((p, pi) => {
      const [name, pos, age, , ca, pa] = p;
      playerCount += 1;
      if (isFA) freeAgentCount += 1;
      if (!VALID_POSITIONS.has(pos)) {
        errors.push({
          opIndex: pi,
          opType: 'UPDATE_RATING',
          severity: 'error',
          code: 'INVALID_POSITION',
          message: `Invalid position "${pos}" for "${name}" at ${block.clubId}.`,
          target: name,
        });
      }
      if (ca < 1 || ca > 100 || pa < 1 || pa > 100) {
        errors.push({
          opIndex: pi,
          opType: 'UPDATE_RATING',
          severity: 'error',
          code: 'INVALID_CA_PA',
          message: `Invalid CA/PA (${ca}/${pa}) for "${name}" at ${block.clubId}.`,
          target: name,
        });
      }
      if (age < 15 || age > 50) {
        warnings.push({
          opIndex: pi,
          opType: 'UPDATE_RATING',
          severity: 'warning',
          code: 'UNUSUAL_AGE',
          message: `Unusual age ${age} for "${name}" at ${block.clubId}.`,
          target: name,
        });
      }
      const norm = normalizeDbPatchKey(name);
      if (seenInClub.has(norm)) {
        warnings.push({
          opIndex: pi,
          opType: 'ADD_PLAYER',
          severity: 'warning',
          code: 'DUPLICATE_NAME_IN_CLUB',
          message: `Duplicate player name "${name}" inside ${block.clubId}.`,
          target: name,
        });
      }
      seenInClub.add(norm);

      const prof = profiles[`${block.clubId}:${name}`];
      if (prof) {
        verifiedPlayerCount += 1;
        if (prof.hist && prof.hist.length > 0) {
          fullHistoryCount += 1;
        }
      }
    });
  });

  const validClubIds = new Set([...seenClubs, 'FREE_AGENT']);
  const orphanProfiles = Object.keys(profiles).filter((k) => {
    const idx = k.indexOf(':');
    const cId = idx >= 0 ? k.slice(0, idx) : '';
    return !validClubIds.has(cId);
  }).length;

  return {
    playerCount,
    clubCount: seenClubs.size,
    leagueCount: leagueSet.size,
    freeAgentCount,
    verifiedPlayerCount,
    fullHistoryCount,
    orphanProfiles,
  };
}

function writeCompiledBundles(
  blocks: CompactClubBlock[],
  profiles: LeagueProfileMap,
  stats: ReturnType<typeof validateCompactData>,
): void {
  const playersBundle = `import type { NationId, Position, WorldLeagueId } from '../types/game';

export type CompactPlayerTuple = [
  name: string,
  pos: Position,
  age: number,
  nat: string,
  ca: number,
  pa: number,
  mvM: number,
  num?: number,
];

export interface CompactClubBlock {
  clubId: string;
  clubName: string;
  leagueId: WorldLeagueId;
  nationId: NationId;
  players: CompactPlayerTuple[];
}

/** Consolidated 2026/27 real-player squad bundle (${stats.clubCount} clubs across ${stats.leagueCount} leagues + ${stats.freeAgentCount} Free Agents). Generated by scripts/build-real-db.ts. */
export const ALL_2026_27_BLOCKS: CompactClubBlock[] = ${JSON.stringify(blocks)};
`;

  const profilesBundle = `import type { DatabasePlayerEntry } from '../types/database';
import type { PlayerCareerHistoryEntry, PlayerRole, Position } from '../types/game';

export type CompactHistoryTuple = [
  seasonOffset: number,
  seasonLabel: string,
  clubName: string,
  leagueLabel: string,
  apps: number,
  goals: number,
  assists: number,
  avgRating: number,
];

export interface CompactRealPlayerProfile {
  pos?: Position;
  sec?: Position[];
  h: number;
  w: number;
  f: 'L' | 'R' | 'E';
  r: PlayerRole;
  sr?: PlayerRole[];
  hist?: CompactHistoryTuple[];
}

export type LeagueProfileMap = Record<string, CompactRealPlayerProfile>;

export function expandHistoryTuples(tuples?: CompactHistoryTuple[]): PlayerCareerHistoryEntry[] | undefined {
  if (!tuples || tuples.length === 0) return undefined;
  return tuples.map(([season, seasonLabel, clubName, leagueLabel, apps, goals, assists, avgRating]) => ({
    season,
    seasonLabel,
    clubName,
    leagueLabel,
    apps,
    goals,
    assists,
    avgRating,
  }));
}

export function expandFoot(f: 'L' | 'R' | 'E'): 'Left' | 'Right' | 'Either' {
  if (f === 'L') return 'Left';
  if (f === 'E') return 'Either';
  return 'Right';
}

export function buildRoleFamiliarityMap(
  primaryRole: PlayerRole,
  secondaryRoles?: PlayerRole[],
): Partial<Record<PlayerRole, number>> {
  const map: Partial<Record<PlayerRole, number>> = {
    [primaryRole]: 96,
  };
  if (secondaryRoles) {
    secondaryRoles.forEach((role, idx) => {
      if (role !== primaryRole && map[role] === undefined) {
        map[role] = Math.max(72, 86 - idx * 5);
      }
    });
  }
  return map;
}

/** Consolidated verified real-player profiles bundle. Generated by scripts/build-real-db.ts. */
export const ALL_VERIFIED_PROFILES_2026: LeagueProfileMap = ${JSON.stringify(profiles)};

export function enrichPlayerWithVerifiedProfile2026(
  entry: DatabasePlayerEntry,
): DatabasePlayerEntry {
  const key = \`\${entry.clubId}:\${entry.name}\`;
  const prof = ALL_VERIFIED_PROFILES_2026[key];
  if (!prof) {
    return { ...entry, profileVerified: 'estimated' };
  }
  const careerHistory = expandHistoryTuples(prof.hist);
  const roleFamiliarity = buildRoleFamiliarityMap(prof.r, prof.sr);
  return {
    ...entry,
    ...(prof.pos ? { position: prof.pos } : {}),
    ...(prof.sec && prof.sec.length > 0 ? { secondaryPositions: prof.sec } : {}),
    heightCm: prof.h,
    weightKg: prof.w,
    preferredFoot: expandFoot(prof.f),
    primaryRole: prof.r,
    roleFamiliarity,
    ...(careerHistory ? { careerHistory } : {}),
    profileVerified: careerHistory && careerHistory.length > 0 ? 'full' : 'bio_only',
  };
}
`;

  fs.writeFileSync(PLAYERS_BUNDLE_PATH, playersBundle, 'utf8');
  fs.writeFileSync(PROFILES_BUNDLE_PATH, profilesBundle, 'utf8');

  // Update exact numeric fields in src/data/builtInRealPackMeta.ts
  let metaSrc = fs.readFileSync(PACK_META_PATH, 'utf8');
  const replacements: Array<[string, number]> = [
    ['playerCount', stats.playerCount],
    ['clubCount', stats.clubCount],
    ['leagueCount', stats.leagueCount],
    ['verifiedPlayerCount', stats.verifiedPlayerCount],
    ['fullHistoryCount', stats.fullHistoryCount],
    ['freeAgentCount', stats.freeAgentCount],
  ];
  for (const [key, val] of replacements) {
    metaSrc = metaSrc.replace(new RegExp(`(${key}:\\s*)\\d+`), `$1${val}`);
  }
  fs.writeFileSync(PACK_META_PATH, metaSrc, 'utf8');
}

async function runBuild(checkOnly: boolean): Promise<void> {
  const { blocks, profiles } = loadModularData();
  const errors: DbPatchIssue[] = [];
  const warnings: DbPatchIssue[] = [];

  let appliedPatchCount = 0;
  if (fs.existsSync(MANIFEST_PATH)) {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as PatchManifest;
    const patchList = Array.isArray(manifest.patches) ? manifest.patches : [];
    for (const relFile of patchList) {
      const fullPath = path.join(PATCHES_DIR, relFile);
      if (!fs.existsSync(fullPath)) {
        errors.push({
          opIndex: appliedPatchCount,
          opType: 'TRANSFER',
          severity: 'error',
          code: 'PATCH_FILE_MISSING',
          message: `Patch file listed in manifest not found: ${relFile}`,
          target: relFile,
        });
        continue;
      }
      const rawText = fs.readFileSync(fullPath, 'utf8');
      const { doc, error } = parseDbPatchJson(rawText);
      if (error || !doc) {
        errors.push({
          opIndex: appliedPatchCount,
          opType: 'TRANSFER',
          severity: 'error',
          code: 'INVALID_PATCH_JSON',
          message: `Failed to parse ${relFile}: ${error}`,
          target: relFile,
        });
        continue;
      }
      applyPatchToCompactData(blocks, profiles, doc, errors, warnings);
      appliedPatchCount += 1;
    }
  }

  const stats = validateCompactData(blocks, profiles, errors, warnings);

  console.log(
    `[realdb] ${checkOnly ? 'VALIDATE' : 'BUILD'} summary: ${stats.playerCount} players · ${stats.clubCount} clubs · ${stats.leagueCount} leagues · ${stats.freeAgentCount} free agents · ${stats.verifiedPlayerCount} verified (${stats.fullHistoryCount} full hist) · ${appliedPatchCount} patch(es) applied`,
  );
  if (stats.orphanProfiles > 0) {
    console.log(`[realdb] Info: ${stats.orphanProfiles} unmatched legacy profile key(s) preserved.`);
  }
  if (warnings.length > 0) {
    console.log(`[realdb] Warnings (${warnings.length}):`);
    for (const w of warnings.slice(0, 20)) {
      console.log(`  - [${w.code}] ${w.message}`);
    }
    if (warnings.length > 20) {
      console.log(`  ... and ${warnings.length - 20} more warning(s).`);
    }
  }
  if (errors.length > 0) {
    console.error(`[realdb] Errors (${errors.length}):`);
    for (const e of errors) {
      console.error(`  - [${e.code}] ${e.message}`);
    }
    process.exitCode = 1;
    return;
  }

  if (!checkOnly) {
    writeCompiledBundles(blocks, profiles, stats);
    console.log('[realdb] Compiled bundles and builtInRealPackMeta.ts updated.');
  } else {
    console.log('[realdb] Validation passed cleanly (no files written).');
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  if (args.has('--split')) {
    await runSplit();
    return;
  }
  await runBuild(args.has('--check'));
}

main().catch((err) => {
  console.error('[realdb] Fatal error:', err);
  process.exit(1);
});
