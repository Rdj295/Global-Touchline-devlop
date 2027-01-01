import type {
  DatabaseClubEntry,
  DatabasePack,
  DatabasePlayerEntry,
  DbPatchAddPlayerOp,
  DbPatchDiffPreview,
  DbPatchDocument,
  DbPatchIssue,
  DbPatchOperation,
  DbPatchSummary,
  DbPatchValidationResult,
} from '../types/database';
import type { Position, WorldLeagueId } from '../types/game';

const VALID_POSITIONS = new Set<Position>([
  'GK',
  'LB',
  'CB',
  'RB',
  'DM',
  'CM',
  'AM',
  'LW',
  'RW',
  'ST',
]);

const VALID_OP_TYPES = new Set<DbPatchOperation['op']>([
  'TRANSFER',
  'UPDATE_RATING',
  'UPDATE_PROFILE',
  'ADD_PLAYER',
  'REMOVE_PLAYER',
  'PROMOTE_RELEGATE_CLUB',
]);

export function normalizeDbPatchKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function slugifyPlayerName(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function createEmptySummary(): DbPatchSummary {
  return {
    totalOps: 0,
    transfers: 0,
    ratingUpdates: 0,
    profileUpdates: 0,
    playersAdded: 0,
    playersRemoved: 0,
    clubsMoved: 0,
  };
}

/**
 * Parses and validates the outer JSON envelope of a DbPatchDocument.
 */
export function parseDbPatchJson(
  rawText: string,
): { doc: DbPatchDocument | null; error: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      doc: null,
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { doc: null, error: 'Patch root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.operations)) {
    return { doc: null, error: 'Patch JSON must include an "operations" array.' };
  }

  const patchId = typeof obj.patchId === 'string' && obj.patchId.trim() ? obj.patchId.trim() : 'custom_patch';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Custom JSON Patch';
  const version = typeof obj.version === 'string' && obj.version.trim() ? obj.version.trim() : '1.0.0';
  const date =
    typeof obj.date === 'string' && obj.date.trim()
      ? obj.date.trim()
      : new Date().toISOString().slice(0, 10);

  return {
    doc: {
      schemaVersion: 1,
      patchId,
      name,
      version,
      date,
      description: typeof obj.description === 'string' ? obj.description : undefined,
      author: typeof obj.author === 'string' ? obj.author : undefined,
      operations: obj.operations as DbPatchOperation[],
    },
    error: null,
  };
}

function findPlayerIndex(
  players: DatabasePlayerEntry[],
  playerId?: string,
  playerName?: string,
  clubId?: string,
): number {
  if (playerId) {
    const byId = players.findIndex((p) => p.id === playerId);
    if (byId >= 0) return byId;
  }
  if (!playerName) return -1;
  const normName = normalizeDbPatchKey(playerName);
  if (clubId) {
    const exactBoth = players.findIndex(
      (p) => normalizeDbPatchKey(p.name) === normName && p.clubId === clubId,
    );
    if (exactBoth >= 0) return exactBoth;
  }
  return players.findIndex((p) => normalizeDbPatchKey(p.name) === normName);
}

/**
 * Deterministically validates and applies a DbPatchDocument to a cloned DatabasePack.
 * Never mutates the input pack. Returns structured errors, warnings, and diff previews.
 */
export function validateAndApplyDbPatchToPack(
  basePack: DatabasePack,
  doc: DbPatchDocument,
  knownClubMap?: Map<string, { id: string; name: string; leagueId?: WorldLeagueId }>,
): { nextPack: DatabasePack; validation: DbPatchValidationResult } {
  const players: DatabasePlayerEntry[] = basePack.players.map((p) => ({
    ...p,
    secondaryPositions: p.secondaryPositions ? [...p.secondaryPositions] : undefined,
    roleFamiliarity: p.roleFamiliarity ? { ...p.roleFamiliarity } : undefined,
    careerHistory: p.careerHistory ? p.careerHistory.map((h) => ({ ...h })) : undefined,
  }));
  const clubs: DatabaseClubEntry[] = basePack.clubs.map((c) => ({ ...c }));
  const clubById = new Map<string, DatabaseClubEntry>();
  for (const c of clubs) clubById.set(c.id, c);

  const resolveClub = (clubId: string): { id: string; name: string; leagueId?: WorldLeagueId } | null => {
    if (clubId === 'FREE_AGENT') {
      return { id: 'FREE_AGENT', name: 'Free Agent' };
    }
    const existing = clubById.get(clubId);
    if (existing) {
      return { id: existing.id, name: existing.name, leagueId: existing.leagueId };
    }
    if (knownClubMap?.has(clubId)) {
      const k = knownClubMap.get(clubId)!;
      return { id: k.id, name: k.name, leagueId: k.leagueId };
    }
    return null;
  };

  const errors: DbPatchIssue[] = [];
  const warnings: DbPatchIssue[] = [];
  const preview: DbPatchDiffPreview[] = [];
  const summary = createEmptySummary();
  summary.totalOps = doc.operations.length;

  const pushIssue = (issue: DbPatchIssue) => {
    if (issue.severity === 'error') errors.push(issue);
    else warnings.push(issue);
  };

  const checkShirtClash = (
    opIndex: number,
    opType: DbPatchOperation['op'],
    clubId: string,
    shirtNumber: number | undefined,
    ignorePlayerId?: string,
  ) => {
    if (!shirtNumber || clubId === 'FREE_AGENT') return;
    const clash = players.find(
      (p) => p.clubId === clubId && p.shirtNumber === shirtNumber && p.id !== ignorePlayerId,
    );
    if (clash) {
      pushIssue({
        opIndex,
        opType,
        severity: 'warning',
        code: 'SHIRT_NUMBER_CONFLICT',
        message: `Shirt #${shirtNumber} at ${clubId} is already assigned to ${clash.name}.`,
        target: clash.name,
      });
    }
  };

  doc.operations.forEach((rawOp, opIndex) => {
    if (!rawOp || typeof rawOp !== 'object' || !VALID_OP_TYPES.has(rawOp.op)) {
      pushIssue({
        opIndex,
        opType: 'TRANSFER',
        severity: 'error',
        code: 'UNKNOWN_OP',
        message: `Unsupported or missing operation type at index ${opIndex}.`,
      });
      return;
    }

    switch (rawOp.op) {
      case 'TRANSFER': {
        const targetClub = resolveClub(rawOp.toClubId);
        if (!targetClub) {
          pushIssue({
            opIndex,
            opType: 'TRANSFER',
            severity: 'error',
            code: 'TARGET_CLUB_NOT_FOUND',
            message: `Target club "${rawOp.toClubId}" does not exist.`,
            target: rawOp.playerName,
          });
          preview.push({
            opIndex,
            opType: 'TRANSFER',
            label: rawOp.playerName,
            detail: `Invalid club: ${rawOp.toClubId}`,
            status: 'error',
          });
          return;
        }
        const idx = findPlayerIndex(players, rawOp.playerId, rawOp.playerName, rawOp.fromClubId);
        if (idx < 0) {
          pushIssue({
            opIndex,
            opType: 'TRANSFER',
            severity: 'error',
            code: 'PLAYER_NOT_FOUND',
            message: `Player "${rawOp.playerName}" (${rawOp.playerId ?? 'no id'}) not found.`,
            target: rawOp.playerName,
          });
          preview.push({
            opIndex,
            opType: 'TRANSFER',
            label: rawOp.playerName,
            detail: 'Player not found in database',
            status: 'error',
          });
          return;
        }
        const p = players[idx];
        const prevClub = p.clubName;
        const warnBefore = warnings.length;
        checkShirtClash(opIndex, 'TRANSFER', targetClub.id, rawOp.shirtNumber, p.id);

        if (targetClub.id !== 'FREE_AGENT' && !clubById.has(targetClub.id)) {
          const addedClub: DatabaseClubEntry = {
            id: targetClub.id,
            name: rawOp.toClubName ?? targetClub.name,
            leagueId: targetClub.leagueId,
            source: 'EDITOR',
          };
          clubs.push(addedClub);
          clubById.set(addedClub.id, addedClub);
        }

        p.clubId = targetClub.id;
        p.clubName = rawOp.toClubName ?? targetClub.name;
        if (targetClub.leagueId) p.leagueId = targetClub.leagueId;
        if (rawOp.shirtNumber !== undefined) p.shirtNumber = rawOp.shirtNumber;
        if (rawOp.marketValueEur !== undefined) p.marketValueEur = Math.max(0, rawOp.marketValueEur);
        if (targetClub.id === 'FREE_AGENT') {
          p.contractYears = 0;
        } else if (rawOp.contractYears !== undefined) {
          p.contractYears = Math.max(1, rawOp.contractYears);
        }
        summary.transfers += 1;
        preview.push({
          opIndex,
          opType: 'TRANSFER',
          label: p.name,
          detail: `${prevClub} → ${p.clubName}${rawOp.transferType ? ` (${rawOp.transferType})` : ''}`,
          status: warnings.length > warnBefore ? 'warning' : 'applied',
        });
        break;
      }

      case 'UPDATE_RATING': {
        const idx = findPlayerIndex(players, rawOp.playerId, rawOp.playerName, rawOp.clubId);
        if (idx < 0) {
          pushIssue({
            opIndex,
            opType: 'UPDATE_RATING',
            severity: 'error',
            code: 'PLAYER_NOT_FOUND',
            message: `Player "${rawOp.playerName}" not found for rating update.`,
            target: rawOp.playerName,
          });
          preview.push({
            opIndex,
            opType: 'UPDATE_RATING',
            label: rawOp.playerName,
            detail: 'Player not found',
            status: 'error',
          });
          return;
        }
        if (rawOp.ca !== undefined && (rawOp.ca < 1 || rawOp.ca > 100)) {
          pushIssue({
            opIndex,
            opType: 'UPDATE_RATING',
            severity: 'error',
            code: 'INVALID_CA',
            message: `CA ${rawOp.ca} for "${rawOp.playerName}" must be between 1 and 100.`,
            target: rawOp.playerName,
          });
          return;
        }
        if (rawOp.dynamicPa !== undefined && (rawOp.dynamicPa < 1 || rawOp.dynamicPa > 100)) {
          pushIssue({
            opIndex,
            opType: 'UPDATE_RATING',
            severity: 'error',
            code: 'INVALID_PA',
            message: `PA ${rawOp.dynamicPa} for "${rawOp.playerName}" must be between 1 and 100.`,
            target: rawOp.playerName,
          });
          return;
        }
        if (rawOp.age !== undefined && (rawOp.age < 15 || rawOp.age > 50)) {
          pushIssue({
            opIndex,
            opType: 'UPDATE_RATING',
            severity: 'error',
            code: 'INVALID_AGE',
            message: `Age ${rawOp.age} for "${rawOp.playerName}" must be between 15 and 50.`,
            target: rawOp.playerName,
          });
          return;
        }
        if (rawOp.position && !VALID_POSITIONS.has(rawOp.position)) {
          pushIssue({
            opIndex,
            opType: 'UPDATE_RATING',
            severity: 'error',
            code: 'INVALID_POSITION',
            message: `Invalid position "${rawOp.position}" for "${rawOp.playerName}".`,
            target: rawOp.playerName,
          });
          return;
        }

        const p = players[idx];
        const warnBefore = warnings.length;
        const changes: string[] = [];
        if (rawOp.ca !== undefined) {
          changes.push(`CA ${p.ca ?? '-'}→${rawOp.ca}`);
          p.ca = rawOp.ca;
        }
        if (rawOp.dynamicPa !== undefined) {
          changes.push(`PA ${p.dynamicPa ?? '-'}→${rawOp.dynamicPa}`);
          p.dynamicPa = rawOp.dynamicPa;
        }
        if (rawOp.age !== undefined) {
          changes.push(`Age ${p.age}→${rawOp.age}`);
          p.age = rawOp.age;
        }
        if (rawOp.position) {
          changes.push(`Pos ${p.position}→${rawOp.position}`);
          p.position = rawOp.position;
        }
        if (rawOp.marketValueEur !== undefined) {
          changes.push(`MV €${(rawOp.marketValueEur / 1_000_000).toFixed(1)}M`);
          p.marketValueEur = Math.max(0, rawOp.marketValueEur);
        }
        if (rawOp.shirtNumber !== undefined) {
          if (p.clubId) checkShirtClash(opIndex, 'UPDATE_RATING', p.clubId, rawOp.shirtNumber, p.id);
          changes.push(`#${rawOp.shirtNumber}`);
          p.shirtNumber = rawOp.shirtNumber;
        }
        if (rawOp.nationality) p.nationality = rawOp.nationality;

        summary.ratingUpdates += 1;
        preview.push({
          opIndex,
          opType: 'UPDATE_RATING',
          label: p.name,
          detail: changes.join(' · ') || 'No fields changed',
          status: warnings.length > warnBefore ? 'warning' : 'applied',
        });
        break;
      }

      case 'UPDATE_PROFILE': {
        const idx = findPlayerIndex(players, rawOp.playerId, rawOp.playerName, rawOp.clubId);
        if (idx < 0) {
          pushIssue({
            opIndex,
            opType: 'UPDATE_PROFILE',
            severity: 'error',
            code: 'PLAYER_NOT_FOUND',
            message: `Player "${rawOp.playerName}" not found for profile update.`,
            target: rawOp.playerName,
          });
          preview.push({
            opIndex,
            opType: 'UPDATE_PROFILE',
            label: rawOp.playerName,
            detail: 'Player not found',
            status: 'error',
          });
          return;
        }
        const p = players[idx];
        if (rawOp.heightCm !== undefined) p.heightCm = rawOp.heightCm;
        if (rawOp.weightKg !== undefined) p.weightKg = rawOp.weightKg;
        if (rawOp.preferredFoot) p.preferredFoot = rawOp.preferredFoot;
        if (rawOp.secondaryPositions) p.secondaryPositions = [...rawOp.secondaryPositions];
        if (rawOp.primaryRole) p.primaryRole = rawOp.primaryRole;
        if (rawOp.roleFamiliarity) {
          p.roleFamiliarity = { ...(p.roleFamiliarity ?? {}), ...rawOp.roleFamiliarity };
        }
        if (rawOp.careerHistory) p.careerHistory = rawOp.careerHistory.map((h) => ({ ...h }));
        if (rawOp.profileVerified) {
          p.profileVerified = rawOp.profileVerified;
        } else if (rawOp.careerHistory && rawOp.careerHistory.length > 0) {
          p.profileVerified = 'full';
        } else if (p.profileVerified !== 'full') {
          p.profileVerified = 'bio_only';
        }
        summary.profileUpdates += 1;
        preview.push({
          opIndex,
          opType: 'UPDATE_PROFILE',
          label: p.name,
          detail: [
            rawOp.primaryRole ? `Role: ${rawOp.primaryRole}` : '',
            rawOp.heightCm ? `${rawOp.heightCm}cm` : '',
            rawOp.careerHistory ? `${rawOp.careerHistory.length} seasons hist` : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'Bio updated',
          status: 'applied',
        });
        break;
      }

      case 'ADD_PLAYER': {
        const op: DbPatchAddPlayerOp = rawOp;
        const targetClub = resolveClub(op.clubId);
        if (!targetClub) {
          pushIssue({
            opIndex,
            opType: 'ADD_PLAYER',
            severity: 'error',
            code: 'TARGET_CLUB_NOT_FOUND',
            message: `Club "${op.clubId}" for new player "${op.name}" does not exist.`,
            target: op.name,
          });
          return;
        }
        if (!VALID_POSITIONS.has(op.position)) {
          pushIssue({
            opIndex,
            opType: 'ADD_PLAYER',
            severity: 'error',
            code: 'INVALID_POSITION',
            message: `Invalid position "${op.position}" for "${op.name}".`,
            target: op.name,
          });
          return;
        }
        if (op.ca < 1 || op.ca > 100 || op.dynamicPa < 1 || op.dynamicPa > 100) {
          pushIssue({
            opIndex,
            opType: 'ADD_PLAYER',
            severity: 'error',
            code: 'INVALID_CA_PA',
            message: `CA/PA (${op.ca}/${op.dynamicPa}) for "${op.name}" must be 1..100.`,
            target: op.name,
          });
          return;
        }
        if (op.age < 15 || op.age > 50) {
          pushIssue({
            opIndex,
            opType: 'ADD_PLAYER',
            severity: 'error',
            code: 'INVALID_AGE',
            message: `Age ${op.age} for "${op.name}" must be 15..50.`,
            target: op.name,
          });
          return;
        }
        const playerId = op.id ?? `patch_${op.clubId}_${slugifyPlayerName(op.name)}`;
        if (players.some((p) => p.id === playerId)) {
          pushIssue({
            opIndex,
            opType: 'ADD_PLAYER',
            severity: 'error',
            code: 'DUPLICATE_PLAYER_ID',
            message: `Player ID "${playerId}" already exists in database.`,
            target: op.name,
          });
          return;
        }
        const warnBefore = warnings.length;
        checkShirtClash(opIndex, 'ADD_PLAYER', targetClub.id, op.shirtNumber);
        const dupName = players.find(
          (p) => normalizeDbPatchKey(p.name) === normalizeDbPatchKey(op.name) && p.clubId === targetClub.id,
        );
        if (dupName) {
          pushIssue({
            opIndex,
            opType: 'ADD_PLAYER',
            severity: 'warning',
            code: 'DUPLICATE_NAME_IN_CLUB',
            message: `A player named "${dupName.name}" already plays for ${targetClub.name}.`,
            target: op.name,
          });
        }

        const newEntry: DatabasePlayerEntry = {
          id: playerId,
          name: op.name,
          clubId: targetClub.id,
          clubName: op.clubName ?? targetClub.name,
          leagueId: targetClub.leagueId,
          nationality: op.nationality,
          age: op.age,
          position: op.position,
          shirtNumber: op.shirtNumber,
          ca: op.ca,
          dynamicPa: op.dynamicPa,
          marketValueEur: Math.max(0, op.marketValueEur),
          contractYears: targetClub.id === 'FREE_AGENT' ? 0 : op.contractYears ?? 3,
          heightCm: op.heightCm,
          weightKg: op.weightKg,
          preferredFoot: op.preferredFoot,
          secondaryPositions: op.secondaryPositions ? [...op.secondaryPositions] : undefined,
          primaryRole: op.primaryRole,
          careerHistory: op.careerHistory ? op.careerHistory.map((h) => ({ ...h })) : undefined,
          profileVerified: op.careerHistory?.length ? 'full' : op.heightCm ? 'bio_only' : 'estimated',
          source: 'EDITOR',
        };
        players.push(newEntry);
        summary.playersAdded += 1;
        preview.push({
          opIndex,
          opType: 'ADD_PLAYER',
          label: newEntry.name,
          detail: `Added to ${newEntry.clubName} · ${newEntry.position} · CA ${newEntry.ca}/${newEntry.dynamicPa}`,
          status: warnings.length > warnBefore ? 'warning' : 'applied',
        });
        break;
      }

      case 'REMOVE_PLAYER': {
        const idx = findPlayerIndex(players, rawOp.playerId, rawOp.playerName, rawOp.clubId);
        if (idx < 0) {
          pushIssue({
            opIndex,
            opType: 'REMOVE_PLAYER',
            severity: 'error',
            code: 'PLAYER_NOT_FOUND',
            message: `Player "${rawOp.playerName}" not found to remove.`,
            target: rawOp.playerName,
          });
          return;
        }
        const [removed] = players.splice(idx, 1);
        summary.playersRemoved += 1;
        preview.push({
          opIndex,
          opType: 'REMOVE_PLAYER',
          label: removed.name,
          detail: `Removed from ${removed.clubName} (${rawOp.reason ?? 'REMOVED'})`,
          status: 'applied',
        });
        break;
      }

      case 'PROMOTE_RELEGATE_CLUB': {
        const club = clubById.get(rawOp.clubId);
        if (!club) {
          pushIssue({
            opIndex,
            opType: 'PROMOTE_RELEGATE_CLUB',
            severity: 'error',
            code: 'CLUB_NOT_FOUND',
            message: `Club "${rawOp.clubId}" not found for league move.`,
            target: rawOp.clubId,
          });
          return;
        }
        const prevLeague = club.leagueId ?? 'UNKNOWN';
        club.leagueId = rawOp.toLeagueId;
        if (rawOp.clubName) club.name = rawOp.clubName;
        for (const p of players) {
          if (p.clubId === club.id) {
            p.leagueId = rawOp.toLeagueId;
            if (rawOp.toNationId) p.nationId = rawOp.toNationId;
            if (rawOp.clubName) p.clubName = rawOp.clubName;
          }
        }
        summary.clubsMoved += 1;
        preview.push({
          opIndex,
          opType: 'PROMOTE_RELEGATE_CLUB',
          label: club.name,
          detail: `${prevLeague} → ${rawOp.toLeagueId}`,
          status: 'applied',
        });
        break;
      }
    }
  });

  const leagueSet = new Set<string>();
  for (const c of clubs) {
    if (c.leagueId) leagueSet.add(c.leagueId);
  }

  const nextPack: DatabasePack = {
    ...basePack,
    version: `${basePack.version}+${doc.patchId}`,
    updatedAt: new Date().toISOString(),
    playerCount: players.length,
    clubCount: clubs.length,
    leagueCount: leagueSet.size,
    freeAgentCount: players.filter((p) => p.clubId === 'FREE_AGENT').length,
    fullHistoryCount: players.filter((p) => p.profileVerified === 'full').length,
    verifiedPlayerCount: players.filter(
      (p) => p.profileVerified === 'full' || p.profileVerified === 'bio_only',
    ).length,
    players,
    clubs,
  };

  return {
    nextPack,
    validation: {
      valid: errors.length === 0,
      summary,
      errors,
      warnings,
      preview,
    },
  };
}

export function buildSampleDbPatchTemplate(): DbPatchDocument {
  return {
    schemaVersion: 1,
    patchId: 'sample_window_2027_01',
    name: 'Contoh Patch Transfer & Rating Jan 2027',
    version: '1.0.0',
    date: '2027-01-15',
    description:
      'Template lengkap untuk transfer, update rating CA/PA, update bio/role, tambah pemain baru, pensiun, dan promosi klub. Hanya berlaku untuk karier baru.',
    author: 'Community Editor',
    operations: [
      {
        op: 'TRANSFER',
        playerName: 'Jadon Sancho',
        fromClubId: 'FREE_AGENT',
        toClubId: 'eng_avl',
        transferType: 'FREE',
        shirtNumber: 25,
        contractYears: 3,
        note: 'Contoh transfer bebas ke Aston Villa',
      },
      {
        op: 'UPDATE_RATING',
        playerName: 'Lamine Yamal',
        clubId: 'esp_bar',
        ca: 91,
        dynamicPa: 97,
        marketValueEur: 200_000_000,
        note: 'Contoh kenaikan rating performa',
      },
      {
        op: 'UPDATE_PROFILE',
        playerName: 'Cole Palmer',
        clubId: 'eng_che',
        heightCm: 185,
        preferredFoot: 'Left',
        primaryRole: 'Trequartista',
        note: 'Contoh pembaruan profil pemain',
      },
      {
        op: 'ADD_PLAYER',
        name: 'Wonderkid Contoh',
        clubId: 'idn_psb',
        position: 'AM',
        age: 18,
        nationality: 'Indonesia',
        ca: 63,
        dynamicPa: 82,
        marketValueEur: 450_000,
        shirtNumber: 99,
        contractYears: 4,
      },
      {
        op: 'REMOVE_PLAYER',
        playerName: 'Evan Dimas',
        clubId: 'FREE_AGENT',
        reason: 'RETIRED',
      },
      {
        op: 'PROMOTE_RELEGATE_CLUB',
        clubId: 'eng_lei',
        toLeagueId: 'ENG_1',
        note: 'Contoh promosi klub ke divisi utama',
      },
    ],
  };
}

export function exportDbPatchJson(doc: DbPatchDocument): string {
  return JSON.stringify(doc, null, 2);
}
