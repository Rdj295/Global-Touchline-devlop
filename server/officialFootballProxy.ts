import type { Express, Request, Response } from 'express';
import { OFFICIAL_LEAGUE_MAPPINGS } from '../src/data/officialLeagueMappings';
import type {
  NormalizedApiSquadPlayer,
  NormalizedApiTeam,
  OfficialApiProviderId,
  OfficialProviderStatus,
  ProviderQuotaInfo,
} from '../src/types/database';
import type { Position, WorldLeagueId } from '../src/types/game';

const API_FOOTBALL_BASE = 'https://v3.football.api-sports.io';
const FOOTBALL_DATA_BASE = 'https://api.football-data.org/v4';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours in-memory cache
const MAX_CACHE_ENTRIES = 240;

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const proxyCache = new Map<string, CacheEntry<unknown>>();
const quotaState: Record<OfficialApiProviderId, ProviderQuotaInfo | undefined> = {
  apiFootball: undefined,
  footballData: undefined,
};

function getCached<T>(key: string): T | null {
  const hit = proxyCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    proxyCache.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached<T>(key: string, data: T): void {
  if (proxyCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = proxyCache.keys().next().value;
    if (oldestKey) proxyCache.delete(oldestKey);
  }
  proxyCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
}

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function mapPositionLabel(rawPos: unknown): Position {
  const s = String(rawPos ?? '').trim().toLowerCase();
  if (s.includes('goal') || s === 'gk' || s === 'g') return 'GK';
  if (s.includes('left-back') || s.includes('left back') || s === 'lb' || s.includes('wing-back')) return 'LB';
  if (s.includes('right-back') || s.includes('right back') || s === 'rb') return 'RB';
  if (s.includes('centre-back') || s.includes('center-back') || s.includes('defender') || s === 'cb' || s === 'd') return 'CB';
  if (s.includes('defensive mid') || s === 'dm' || s === 'cdm') return 'DM';
  if (s.includes('attacking mid') || s === 'am' || s === 'cam') return 'AM';
  if (s.includes('left wing') || s === 'lw' || s === 'lm') return 'LW';
  if (s.includes('right wing') || s === 'rw' || s === 'rm') return 'RW';
  if (s.includes('mid') || s === 'cm' || s === 'm') return 'CM';
  if (s.includes('forward') || s.includes('striker') || s.includes('offence') || s === 'st' || s === 'cf' || s === 'f' || s === 'a') return 'ST';
  return 'CM';
}

function estimateAgeFromBirthdate(rawDob: unknown): number {
  if (typeof rawDob !== 'string' || !rawDob.trim()) return 24;
  const dob = new Date(rawDob);
  if (Number.isNaN(dob.getTime())) return 24;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return Math.max(15, Math.min(45, age));
}

function updateQuotaFromHeaders(provider: OfficialApiProviderId, headers: Headers): void {
  if (provider === 'apiFootball') {
    const limitRaw =
      headers.get('x-ratelimit-requests-limit') ?? headers.get('x-ratelimit-limit');
    const remRaw =
      headers.get('x-ratelimit-requests-remaining') ?? headers.get('x-ratelimit-remaining');
    const limit = limitRaw ? Number(limitRaw) : undefined;
    const remaining = remRaw ? Number(remRaw) : undefined;
    if (Number.isFinite(limit) || Number.isFinite(remaining)) {
      quotaState.apiFootball = {
        limit: Number.isFinite(limit) ? limit : undefined,
        remaining: Number.isFinite(remaining) ? remaining : undefined,
        resetNote: 'API-Football daily/minute quota',
      };
    }
  } else {
    const remRaw = headers.get('x-requests-available-minute');
    const remaining = remRaw ? Number(remRaw) : undefined;
    if (Number.isFinite(remaining)) {
      quotaState.footballData = {
        limit: 10,
        remaining,
        resetNote: 'football-data.org per-minute quota',
      };
    }
  }
}

function getProviderStatuses(): OfficialProviderStatus[] {
  return [
    {
      id: 'apiFootball',
      label: 'API-Football v3',
      configured: Boolean(process.env.API_FOOTBALL_KEY?.trim()),
      docsUrl: 'https://www.api-football.com/documentation-v3',
      quota: quotaState.apiFootball,
    },
    {
      id: 'footballData',
      label: 'football-data.org v4',
      configured: Boolean(process.env.FOOTBALL_DATA_API_KEY?.trim()),
      docsUrl: 'https://www.football-data.org/documentation/quickstart',
      quota: quotaState.footballData,
    },
  ];
}

function parseProvider(raw: unknown): OfficialApiProviderId | null {
  if (raw === 'apiFootball' || raw === 'footballData') return raw;
  return null;
}

export function registerOfficialFootballProxyRoutes(app: Express): void {
  // 1. Server-configured provider statuses (never exposes keys)
  app.get('/api/database/providers', (_req: Request, res: Response) => {
    res.json({ providers: getProviderStatuses() });
  });

  // 2. Supported league mappings for all 40 active leagues
  app.get('/api/database/leagues', (_req: Request, res: Response) => {
    res.json({ leagues: Object.values(OFFICIAL_LEAGUE_MAPPINGS) });
  });

  // 3. Fetch league teams + league logo + country flag
  app.get('/api/database/teams', async (req: Request, res: Response) => {
    const provider = parseProvider(req.query.provider);
    const leagueIdRaw = String(req.query.leagueId ?? '').trim().toUpperCase() as WorldLeagueId;
    const mapping = OFFICIAL_LEAGUE_MAPPINGS[leagueIdRaw];

    if (!provider || !mapping) {
      res.status(400).json({ error: 'Invalid provider or leagueId.' });
      return;
    }

    const seasonNum = Number(req.query.season) || mapping.defaultSeasonYear;
    const safeSeason = Math.max(2015, Math.min(2030, Math.floor(seasonNum)));
    const cacheKey = `teams:${provider}:${leagueIdRaw}:${safeSeason}`;
    const cached = getCached<{
      leagueLogoUrl?: string;
      flagUrl?: string;
      teams: NormalizedApiTeam[];
    }>(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true, quota: quotaState[provider] });
      return;
    }

    try {
      if (provider === 'apiFootball') {
        const key = process.env.API_FOOTBALL_KEY?.trim();
        if (!key) {
          res.status(503).json({ error: 'API_FOOTBALL_KEY is not configured on the server.' });
          return;
        }
        if (!mapping.apiFootballId) {
          res.status(404).json({ error: `League ${leagueIdRaw} has no API-Football ID mapping.` });
          return;
        }

        // Fetch league metadata (for league logo + country flag) & teams in parallel
        const teamsUrl = `${API_FOOTBALL_BASE}/teams?league=${mapping.apiFootballId}&season=${safeSeason}`;
        const leagueUrl = `${API_FOOTBALL_BASE}/leagues?id=${mapping.apiFootballId}`;
        const [teamsResp, leagueResp] = await Promise.all([
          fetch(teamsUrl, { headers: { 'x-apisports-key': key } }),
          fetch(leagueUrl, { headers: { 'x-apisports-key': key } }).catch(() => null),
        ]);

        updateQuotaFromHeaders('apiFootball', teamsResp.headers);
        if (teamsResp.status === 429) {
          res.status(429).json({
            error: 'API-Football rate limit reached. Please pause and retry shortly.',
            quota: quotaState.apiFootball,
          });
          return;
        }
        if (!teamsResp.ok) {
          res.status(teamsResp.status).json({
            error: `API-Football returned HTTP ${teamsResp.status}.`,
            quota: quotaState.apiFootball,
          });
          return;
        }

        const teamsJson = (await teamsResp.json()) as {
          response?: Array<{
            team?: {
              id?: number;
              name?: string;
              code?: string;
              country?: string;
              logo?: string;
            };
          }>;
          errors?: Record<string, string>;
        };
        if (teamsJson.errors && Object.keys(teamsJson.errors).length > 0) {
          res.status(502).json({
            error: Object.values(teamsJson.errors).join('; '),
            quota: quotaState.apiFootball,
          });
          return;
        }

        let leagueLogoUrl: string | undefined;
        let flagUrl: string | undefined;
        if (leagueResp && leagueResp.ok) {
          updateQuotaFromHeaders('apiFootball', leagueResp.headers);
          const leagueJson = (await leagueResp.json()) as {
            response?: Array<{
              league?: { logo?: string };
              country?: { flag?: string };
            }>;
          };
          const first = leagueJson.response?.[0];
          leagueLogoUrl = sanitizeImageUrl(first?.league?.logo);
          flagUrl = sanitizeImageUrl(first?.country?.flag);
        }

        const teams: NormalizedApiTeam[] = (teamsJson.response ?? [])
          .filter((item) => item?.team?.id && item?.team?.name)
          .map((item) => ({
            externalId: String(item.team!.id),
            name: String(item.team!.name).trim(),
            code: item.team!.code ? String(item.team!.code).trim() : undefined,
            country: item.team!.country ? String(item.team!.country).trim() : undefined,
            logoUrl: sanitizeImageUrl(item.team!.logo),
            leagueLogoUrl,
            flagUrl,
          }));

        const payload = { leagueLogoUrl, flagUrl, teams };
        setCached(cacheKey, payload);
        res.json({ ...payload, cached: false, quota: quotaState.apiFootball });
        return;
      }

      // football-data.org v4
      const fdKey = process.env.FOOTBALL_DATA_API_KEY?.trim();
      if (!fdKey) {
        res.status(503).json({ error: 'FOOTBALL_DATA_API_KEY is not configured on the server.' });
        return;
      }
      if (!mapping.footballDataCode) {
        res.status(404).json({
          error: `League ${leagueIdRaw} is not mapped for football-data.org v4.`,
        });
        return;
      }

      const fdUrl = `${FOOTBALL_DATA_BASE}/competitions/${encodeURIComponent(mapping.footballDataCode)}/teams`;
      const fdResp = await fetch(fdUrl, {
        headers: { 'X-Auth-Token': fdKey },
      });
      updateQuotaFromHeaders('footballData', fdResp.headers);
      if (fdResp.status === 429) {
        res.status(429).json({
          error: 'football-data.org rate limit reached. Please retry in 1 minute.',
          quota: quotaState.footballData,
        });
        return;
      }
      if (!fdResp.ok) {
        res.status(fdResp.status).json({
          error: `football-data.org returned HTTP ${fdResp.status}.`,
          quota: quotaState.footballData,
        });
        return;
      }

      const fdJson = (await fdResp.json()) as {
        competition?: { emblem?: string };
        teams?: Array<{
          id?: number;
          name?: string;
          shortName?: string;
          tla?: string;
          crest?: string;
          area?: { name?: string; flag?: string };
        }>;
      };
      const leagueLogoUrl = sanitizeImageUrl(fdJson.competition?.emblem);
      const firstFlag = sanitizeImageUrl(fdJson.teams?.[0]?.area?.flag);

      const teams: NormalizedApiTeam[] = (fdJson.teams ?? [])
        .filter((t) => t?.id && t?.name)
        .map((t) => ({
          externalId: String(t.id),
          name: String(t.name).trim(),
          shortName: t.shortName ? String(t.shortName).trim() : undefined,
          code: t.tla ? String(t.tla).trim() : undefined,
          country: t.area?.name ? String(t.area.name).trim() : undefined,
          logoUrl: sanitizeImageUrl(t.crest),
          leagueLogoUrl,
          flagUrl: sanitizeImageUrl(t.area?.flag) ?? firstFlag,
        }));

      const payload = { leagueLogoUrl, flagUrl: firstFlag, teams };
      setCached(cacheKey, payload);
      res.json({ ...payload, cached: false, quota: quotaState.footballData });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Official football API request failed.';
      console.error('[API /api/database/teams]', msg);
      res.status(502).json({ error: msg, quota: quotaState[provider] });
    }
  });

  // 4. Fetch squad for one team + player photos
  app.get('/api/database/squad', async (req: Request, res: Response) => {
    const provider = parseProvider(req.query.provider);
    const teamExternalId = String(req.query.teamExternalId ?? '').trim();
    if (!provider || !/^\d{1,12}$/.test(teamExternalId)) {
      res.status(400).json({ error: 'Invalid provider or teamExternalId.' });
      return;
    }

    const cacheKey = `squad:${provider}:${teamExternalId}`;
    const cached = getCached<{ players: NormalizedApiSquadPlayer[]; clubLogoUrl?: string }>(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true, quota: quotaState[provider] });
      return;
    }

    try {
      if (provider === 'apiFootball') {
        const key = process.env.API_FOOTBALL_KEY?.trim();
        if (!key) {
          res.status(503).json({ error: 'API_FOOTBALL_KEY is not configured on the server.' });
          return;
        }
        const url = `${API_FOOTBALL_BASE}/players/squads?team=${encodeURIComponent(teamExternalId)}`;
        const resp = await fetch(url, { headers: { 'x-apisports-key': key } });
        updateQuotaFromHeaders('apiFootball', resp.headers);
        if (resp.status === 429) {
          res.status(429).json({
            error: 'API-Football rate limit reached. Please pause and retry shortly.',
            quota: quotaState.apiFootball,
          });
          return;
        }
        if (!resp.ok) {
          res.status(resp.status).json({
            error: `API-Football squad endpoint returned HTTP ${resp.status}.`,
            quota: quotaState.apiFootball,
          });
          return;
        }
        const json = (await resp.json()) as {
          response?: Array<{
            team?: { logo?: string };
            players?: Array<{
              id?: number;
              name?: string;
              age?: number;
              number?: number | null;
              position?: string;
              photo?: string;
            }>;
          }>;
          errors?: Record<string, string>;
        };
        if (json.errors && Object.keys(json.errors).length > 0) {
          res.status(502).json({
            error: Object.values(json.errors).join('; '),
            quota: quotaState.apiFootball,
          });
          return;
        }
        const entry = json.response?.[0];
        const clubLogoUrl = sanitizeImageUrl(entry?.team?.logo);
        const players: NormalizedApiSquadPlayer[] = (entry?.players ?? [])
          .filter((p) => p?.id && p?.name)
          .map((p) => ({
            externalId: String(p.id),
            name: String(p.name).trim(),
            age: Number.isFinite(p.age) ? Math.max(15, Math.min(45, Number(p.age))) : 24,
            shirtNumber:
              p.number !== null && p.number !== undefined && Number.isFinite(Number(p.number))
                ? Math.max(1, Math.min(99, Number(p.number)))
                : undefined,
            position: mapPositionLabel(p.position),
            nationality: '',
            photoUrl: sanitizeImageUrl(p.photo),
          }));

        const payload = { players, clubLogoUrl };
        setCached(cacheKey, payload);
        res.json({ ...payload, cached: false, quota: quotaState.apiFootball });
        return;
      }

      // football-data.org v4
      const fdKey = process.env.FOOTBALL_DATA_API_KEY?.trim();
      if (!fdKey) {
        res.status(503).json({ error: 'FOOTBALL_DATA_API_KEY is not configured on the server.' });
        return;
      }
      const fdUrl = `${FOOTBALL_DATA_BASE}/teams/${encodeURIComponent(teamExternalId)}`;
      const fdResp = await fetch(fdUrl, {
        headers: { 'X-Auth-Token': fdKey },
      });
      updateQuotaFromHeaders('footballData', fdResp.headers);
      if (fdResp.status === 429) {
        res.status(429).json({
          error: 'football-data.org rate limit reached. Please retry in 1 minute.',
          quota: quotaState.footballData,
        });
        return;
      }
      if (!fdResp.ok) {
        res.status(fdResp.status).json({
          error: `football-data.org team endpoint returned HTTP ${fdResp.status}.`,
          quota: quotaState.footballData,
        });
        return;
      }
      const fdJson = (await fdResp.json()) as {
        crest?: string;
        squad?: Array<{
          id?: number;
          name?: string;
          position?: string;
          dateOfBirth?: string;
          nationality?: string;
          shirtNumber?: number;
        }>;
      };
      const clubLogoUrl = sanitizeImageUrl(fdJson.crest);
      const players: NormalizedApiSquadPlayer[] = (fdJson.squad ?? [])
        .filter((p) => p?.id && p?.name)
        .map((p) => ({
          externalId: String(p.id),
          name: String(p.name).trim(),
          age: estimateAgeFromBirthdate(p.dateOfBirth),
          shirtNumber:
            p.shirtNumber && Number.isFinite(Number(p.shirtNumber))
              ? Math.max(1, Math.min(99, Number(p.shirtNumber)))
              : undefined,
          position: mapPositionLabel(p.position),
          nationality: p.nationality ? String(p.nationality).trim() : '',
        }));

      const payload = { players, clubLogoUrl };
      setCached(cacheKey, payload);
      res.json({ ...payload, cached: false, quota: quotaState.footballData });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Official football API squad request failed.';
      console.error('[API /api/database/squad]', msg);
      res.status(502).json({ error: msg, quota: quotaState[provider] });
    }
  });
}
