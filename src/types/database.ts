import {
  NationId,
  PlayerAttributes,
  PlayerCareerHistoryEntry,
  PlayerRole,
  Position,
  WorldLeagueId,
} from './game';

export type DatabaseSourceType =
  | 'CUSTOM_FILE'
  | 'API_FOOTBALL'
  | 'FOOTBALL_DATA'
  | 'EDITOR';

export type OfficialApiProviderId = 'apiFootball' | 'footballData';

export type MediaAssetCategory = 'player' | 'club' | 'league' | 'nation';

export type MediaAssetSource = 'LOCAL_UPLOAD' | 'REMOTE_URL';

export type ConflictResolutionMode =
  | 'MERGE_UPDATE'
  | 'REPLACE_SQUAD'
  | 'ADD_ONLY'
  | 'AUTO_REPLACE_COVERED';

export type NewCareerDatabaseMode = 'UNSELECTED' | 'REAL_PLAYERS' | 'GENERATOR';

export type TransferPatchType = 'PERMANENT' | 'LOAN' | 'FREE';

export interface TransferPatchEntry {
  id: string;
  playerName: string;
  fromClubName?: string;
  fromClubId?: string;
  toClubName: string;
  toClubId?: string;
  position: Position;
  age?: number;
  nationality?: string;
  shirtNumber?: number;
  marketValueEur?: number;
  feeEur?: number;
  contractYears?: number;
  transferType: TransferPatchType;
  transferDate?: string;
  photoUrl?: string;
}

export interface LeagueCoverageItem {
  leagueId: WorldLeagueId;
  leagueName: string;
  nationId: NationId;
  coveredClubs: number;
  totalClubs: number;
  playerCount: number;
}

export interface LeagueCoverageReport {
  totalActiveLeagues: number;
  coveredLeagues: LeagueCoverageItem[];
  partialLeagues: LeagueCoverageItem[];
  missingLeagues: LeagueCoverageItem[];
}

export interface DatabasePlayerEntry {
  id: string;
  externalId?: string;
  name: string;
  clubId?: string; // resolved Global Touchline club id
  clubName: string; // raw or display club name
  leagueId?: WorldLeagueId;
  nationId?: NationId;
  nationality: string;
  age: number;
  shirtNumber?: number;
  preferredFoot?: 'Right' | 'Left' | 'Either';
  position: Position;
  secondaryPositions?: Position[];
  heightCm?: number;
  weightKg?: number;
  primaryRole?: PlayerRole;
  roleFamiliarity?: Partial<Record<PlayerRole, number>>;
  careerHistory?: PlayerCareerHistoryEntry[];
  profileVerified?: 'full' | 'bio_only' | 'estimated';
  marketValueEur?: number;
  wageWeeklyEur?: number;
  contractYears?: number;
  ca?: number; // 1..100 optional explicit
  dynamicPa?: number; // 1..100 optional explicit
  attributes?: Partial<PlayerAttributes>;
  photoUrl?: string;
  clubLogoUrl?: string;
  leagueLogoUrl?: string;
  flagUrl?: string;
  source: DatabaseSourceType;
}

export interface ProfileCoverageSummary {
  totalPlayers: number;
  withPhysicalBio: number;
  withPreferredFoot: number;
  withSecondaryPositions: number;
  withRoleFamiliarity: number;
  withCareerHistory: number;
  fullVerified: number;
  bioOnlyVerified: number;
  estimated: number;
}

export interface DatabaseClubEntry {
  id: string; // Global Touchline clubId if mapped
  externalId?: string;
  name: string;
  shortName?: string;
  leagueId?: WorldLeagueId;
  logoUrl?: string;
  source: DatabaseSourceType;
}

export interface DatabasePackMeta {
  id: string;
  name: string;
  description: string;
  version: string;
  updatedAt: string;
  transferWindowLabel?: string;
  isBuiltIn?: boolean;
  sources: DatabaseSourceType[];
  playerCount: number;
  clubCount: number;
  leagueCount: number;
  photoCount: number;
  clubLogoCount: number;
  verifiedPlayerCount?: number;
  fullHistoryCount?: number;
  freeAgentCount?: number;
}

export interface DatabasePack extends DatabasePackMeta {
  players: DatabasePlayerEntry[];
  clubs: DatabaseClubEntry[];
  clubAliases: Record<string, string>; // normalized external club name -> GT clubId
}

export interface MediaAssetRecord {
  key: string; // `${category}:${normalizedTargetId}`
  category: MediaAssetCategory;
  targetId: string; // playerId / clubId / leagueId / nationId
  label?: string;
  source: MediaAssetSource;
  dataUrlOrUrl: string; // compressed data:image/... for LOCAL_UPLOAD, https/http for REMOTE_URL
  updatedAt: string;
}

export interface MediaCoverageSummary {
  players: number;
  clubs: number;
  leagues: number;
  nations: number;
}

export interface ProviderQuotaInfo {
  limit?: number;
  remaining?: number;
  resetNote?: string;
}

export interface OfficialProviderStatus {
  id: OfficialApiProviderId;
  label: string;
  configured: boolean;
  docsUrl: string;
  quota?: ProviderQuotaInfo;
}

export interface OfficialLeagueMapping {
  leagueId: WorldLeagueId;
  nationId: NationId;
  apiFootballId?: number;
  footballDataCode?: string;
  iso2: string;
  defaultSeasonYear: number;
}

export interface NormalizedApiTeam {
  externalId: string;
  name: string;
  shortName?: string;
  code?: string;
  country?: string;
  logoUrl?: string;
  leagueLogoUrl?: string;
  flagUrl?: string;
}

export interface NormalizedApiSquadPlayer {
  externalId: string;
  name: string;
  age: number;
  shirtNumber?: number;
  position: Position;
  nationality: string;
  photoUrl?: string;
}

export interface ImportRowIssue {
  row: number;
  severity: 'error' | 'warning';
  field: string;
  message: string;
  playerName?: string;
}

export interface ImportValidationResult {
  validPlayers: DatabasePlayerEntry[];
  unmatchedClubNames: string[];
  autoMatchedClubs: Record<string, string>; // normalizedName -> clubId
  issues: ImportValidationResultIssueSummary;
  detectedMediaCount: {
    photos: number;
    clubLogos: number;
    leagueLogos: number;
    flags: number;
  };
  totalRows: number;
}

export interface ImportValidationResultIssueSummary {
  errors: ImportRowIssue[];
  warnings: ImportRowIssue[];
}

export interface ApplyPackSummary {
  clubsUpdated: number;
  playersUpdated: number;
  playersAdded: number;
  playersRemoved: number;
  mediaApplied: number;
  tacticsRebuilt: number;
}

export interface DbPatchTransferOp {
  op: 'TRANSFER';
  playerId?: string;
  playerName: string;
  fromClubId?: string;
  toClubId: string; // Use 'FREE_AGENT' to release to free agency
  toClubName?: string;
  transferType?: TransferPatchType;
  shirtNumber?: number;
  contractYears?: number;
  marketValueEur?: number;
  note?: string;
}

export interface DbPatchUpdateRatingOp {
  op: 'UPDATE_RATING';
  playerId?: string;
  playerName: string;
  clubId?: string;
  ca?: number;
  dynamicPa?: number;
  age?: number;
  position?: Position;
  marketValueEur?: number;
  shirtNumber?: number;
  nationality?: string;
  note?: string;
}

export interface DbPatchUpdateProfileOp {
  op: 'UPDATE_PROFILE';
  playerId?: string;
  playerName: string;
  clubId?: string;
  heightCm?: number;
  weightKg?: number;
  preferredFoot?: 'Right' | 'Left' | 'Either';
  secondaryPositions?: Position[];
  primaryRole?: PlayerRole;
  roleFamiliarity?: Partial<Record<PlayerRole, number>>;
  careerHistory?: PlayerCareerHistoryEntry[];
  profileVerified?: 'full' | 'bio_only' | 'estimated';
  note?: string;
}

export interface DbPatchAddPlayerOp {
  op: 'ADD_PLAYER';
  id?: string;
  name: string;
  clubId: string;
  clubName?: string;
  position: Position;
  age: number;
  nationality: string;
  ca: number;
  dynamicPa: number;
  marketValueEur: number;
  shirtNumber?: number;
  contractYears?: number;
  heightCm?: number;
  weightKg?: number;
  preferredFoot?: 'Right' | 'Left' | 'Either';
  secondaryPositions?: Position[];
  primaryRole?: PlayerRole;
  careerHistory?: PlayerCareerHistoryEntry[];
  note?: string;
}

export interface DbPatchRemovePlayerOp {
  op: 'REMOVE_PLAYER';
  playerId?: string;
  playerName: string;
  clubId?: string;
  reason?: 'RETIRED' | 'DUPLICATE' | 'RELEASED' | 'REMOVED';
  note?: string;
}

export interface DbPatchPromoteRelegateClubOp {
  op: 'PROMOTE_RELEGATE_CLUB';
  clubId: string;
  toLeagueId: WorldLeagueId;
  toNationId?: NationId;
  clubName?: string;
  note?: string;
}

export type DbPatchOperation =
  | DbPatchTransferOp
  | DbPatchUpdateRatingOp
  | DbPatchUpdateProfileOp
  | DbPatchAddPlayerOp
  | DbPatchRemovePlayerOp
  | DbPatchPromoteRelegateClubOp;

export interface DbPatchDocument {
  schemaVersion: 1;
  patchId: string;
  name: string;
  version: string;
  date: string;
  description?: string;
  author?: string;
  operations: DbPatchOperation[];
}

export interface DbPatchIssue {
  opIndex: number;
  opType: DbPatchOperation['op'];
  severity: 'error' | 'warning';
  code: string;
  message: string;
  target?: string;
}

export interface DbPatchSummary {
  totalOps: number;
  transfers: number;
  ratingUpdates: number;
  profileUpdates: number;
  playersAdded: number;
  playersRemoved: number;
  clubsMoved: number;
}

export interface DbPatchDiffPreview {
  opIndex: number;
  opType: DbPatchOperation['op'];
  label: string;
  detail: string;
  status: 'applied' | 'warning' | 'error';
}

export interface DbPatchValidationResult {
  valid: boolean;
  summary: DbPatchSummary;
  errors: DbPatchIssue[];
  warnings: DbPatchIssue[];
  preview: DbPatchDiffPreview[];
}
