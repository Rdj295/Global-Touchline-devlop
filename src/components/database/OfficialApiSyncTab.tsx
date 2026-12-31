import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  Pause,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { GLOBAL_NATIONS, getClubsForLeague, getLeagueMeta } from '../../data/globalLeagues';
import { OFFICIAL_LEAGUE_MAPPINGS } from '../../data/officialLeagueMappings';
import { matchClubToSeed } from '../../engine/realDatabaseEngine';
import { buildApiUrl } from '../../services/apiClient';
import {
  bulkUpsertMediaAssets,
  normalizeMediaTarget,
  saveDatabasePack,
} from '../../services/databasePackStore';
import type {
  DatabasePack,
  DatabasePlayerEntry,
  MediaAssetRecord,
  NormalizedApiSquadPlayer,
  NormalizedApiTeam,
  OfficialApiProviderId,
  OfficialProviderStatus,
} from '../../types/database';
import type { Language, WorldLeagueId } from '../../types/game';
import { useMedia } from '../../context/MediaContext';

interface OfficialApiSyncTabProps {
  lang: Language;
  activePack: DatabasePack | null;
  onPackSaved: (pack: DatabasePack) => Promise<void>;
}

interface SyncLogRow {
  clubName: string;
  matchedClub?: string;
  players: number;
  photos: number;
  status: 'ok' | 'warn' | 'err';
  note: string;
}

export const OfficialApiSyncTab: React.FC<OfficialApiSyncTabProps> = ({
  lang,
  activePack,
  onPackSaved,
}) => {
  const { refreshAll } = useMedia();
  const [providers, setProviders] = useState<OfficialProviderStatus[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [provider, setProvider] = useState<OfficialApiProviderId>('apiFootball');
  const [selectedLeagueId, setSelectedLeagueId] = useState<WorldLeagueId>('ENG_1');
  const [seasonYear, setSeasonYear] = useState<number>(2026);
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, label: '' });
  const [logs, setLogs] = useState<SyncLogRow[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const fetchProviders = async () => {
    setLoadingProviders(true);
    try {
      const resp = await fetch(buildApiUrl('/api/database/providers'));
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as { providers: OfficialProviderStatus[] };
      setProviders(json.providers ?? []);
      const configuredFirst = json.providers?.find((p) => p.configured);
      if (configuredFirst) setProvider(configuredFirst.id);
    } catch {
      setProviders([]);
    } finally {
      setLoadingProviders(false);
    }
  };

  useEffect(() => {
    void fetchProviders();
  }, []);

  const leagueOptions = useMemo(() => {
    return GLOBAL_NATIONS.flatMap((n) => [
      { id: n.tier1.id, label: `${n.nameId} — ${n.tier1.name}`, meta: OFFICIAL_LEAGUE_MAPPINGS[n.tier1.id] },
      { id: n.tier2.id, label: `${n.nameId} — ${n.tier2.name}`, meta: OFFICIAL_LEAGUE_MAPPINGS[n.tier2.id] },
    ]);
  }, []);

  const activeProviderStatus = providers.find((p) => p.id === provider);
  const activeLeagueMapping = OFFICIAL_LEAGUE_MAPPINGS[selectedLeagueId];
  const supportedForProvider =
    provider === 'apiFootball'
      ? Boolean(activeLeagueMapping?.apiFootballId)
      : Boolean(activeLeagueMapping?.footballDataCode);

  const handleSyncLeague = async () => {
    setErrorMsg(null);
    setDoneMsg(null);
    setLogs([]);
    cancelRef.current = false;
    setSyncing(true);

    try {
      const leagueMeta = getLeagueMeta(selectedLeagueId);
      setProgress({ current: 0, total: 1, label: leagueMeta.name });

      const teamsResp = await fetch(
        buildApiUrl(
          `/api/database/teams?provider=${encodeURIComponent(provider)}&leagueId=${encodeURIComponent(selectedLeagueId)}&season=${seasonYear}`,
        ),
      );
      const teamsData = (await teamsResp.json()) as {
        error?: string;
        leagueLogoUrl?: string;
        flagUrl?: string;
        teams?: NormalizedApiTeam[];
      };
      if (!teamsResp.ok || !teamsData.teams) {
        throw new Error(teamsData.error ?? `Gagal mengambil tim (HTTP ${teamsResp.status}).`);
      }

      const mediaToSave: Array<Omit<MediaAssetRecord, 'key' | 'updatedAt'>> = [];
      if (teamsData.leagueLogoUrl) {
        mediaToSave.push({
          category: 'league',
          targetId: selectedLeagueId,
          label: leagueMeta.shortName,
          source: 'REMOTE_URL',
          dataUrlOrUrl: teamsData.leagueLogoUrl,
        });
      }
      if (teamsData.flagUrl) {
        mediaToSave.push({
          category: 'nation',
          targetId: leagueMeta.nationId,
          label: leagueMeta.nationId,
          source: 'REMOTE_URL',
          dataUrlOrUrl: teamsData.flagUrl,
        });
      }

      const teams = teamsData.teams;
      const gtClubsInLeague = getClubsForLeague(selectedLeagueId);
      const newPlayers: DatabasePlayerEntry[] = [];
      const newClubs: DatabasePack['clubs'] = [...(activePack?.clubs ?? [])];
      const newAliases = { ...(activePack?.clubAliases ?? {}) };
      let totalPhotos = 0;

      for (let i = 0; i < teams.length; i++) {
        if (cancelRef.current) break;
        const t = teams[i];
        setProgress({ current: i + 1, total: teams.length, label: t.name });

        const match = matchClubToSeed(undefined, t.name, newAliases);
        const resolvedClubId = match.clubId;
        const gtClub = resolvedClubId
          ? gtClubsInLeague.find((c) => c.id === resolvedClubId)
          : undefined;
        if (resolvedClubId) {
          newAliases[normalizeMediaTarget(t.name)] = resolvedClubId;
        }
        if (t.logoUrl && resolvedClubId) {
          mediaToSave.push({
            category: 'club',
            targetId: resolvedClubId,
            label: gtClub?.name ?? t.name,
            source: 'REMOTE_URL',
            dataUrlOrUrl: t.logoUrl,
          });
        }

        // Update/append club record
        const clubIdx = newClubs.findIndex((c) => c.id === (resolvedClubId ?? t.externalId));
        const clubRec = {
          id: resolvedClubId ?? t.externalId,
          externalId: t.externalId,
          name: gtClub?.name ?? t.name,
          shortName: gtClub?.shortName ?? t.code,
          leagueId: selectedLeagueId,
          logoUrl: t.logoUrl,
          source: provider === 'apiFootball' ? ('API_FOOTBALL' as const) : ('FOOTBALL_DATA' as const),
        };
        if (clubIdx >= 0) newClubs[clubIdx] = clubRec;
        else newClubs.push(clubRec);

        // Fetch squad for this club
        const squadResp = await fetch(
          buildApiUrl(
            `/api/database/squad?provider=${encodeURIComponent(provider)}&teamExternalId=${encodeURIComponent(t.externalId)}`,
          ),
        );
        if (squadResp.status === 429) {
          setLogs((prev) => [
            ...prev,
            {
              clubName: t.name,
              matchedClub: gtClub?.name,
              players: 0,
              photos: 0,
              status: 'warn',
              note: lang === 'id' ? 'Batas kuota API tercapai (429).' : 'API rate limit hit (429).',
            },
          ]);
          setErrorMsg(
            lang === 'id'
              ? 'Batas kuota API tercapai. Hasil sejauh ini tetap disimpan ke pack lokal.'
              : 'API rate limit hit. Progress so far has been saved locally.',
          );
          break;
        }
        if (!squadResp.ok) {
          setLogs((prev) => [
            ...prev,
            {
              clubName: t.name,
              matchedClub: gtClub?.name,
              players: 0,
              photos: 0,
              status: 'err',
              note: `HTTP ${squadResp.status}`,
            },
          ]);
          continue;
        }

        const squadData = (await squadResp.json()) as {
          players?: NormalizedApiSquadPlayer[];
          clubLogoUrl?: string;
        };
        const squad = squadData.players ?? [];
        let clubPhotos = 0;

        for (const sp of squad) {
          if (sp.photoUrl) {
            clubPhotos += 1;
            totalPhotos += 1;
            mediaToSave.push({
              category: 'player',
              targetId: sp.name,
              label: sp.name,
              source: 'REMOTE_URL',
              dataUrlOrUrl: sp.photoUrl,
            });
          }
          newPlayers.push({
            id: `${provider}_${sp.externalId}`,
            externalId: sp.externalId,
            name: sp.name,
            clubId: resolvedClubId,
            clubName: gtClub?.name ?? t.name,
            leagueId: selectedLeagueId,
            nationId: leagueMeta.nationId,
            nationality: sp.nationality || t.country || '',
            age: sp.age,
            shirtNumber: sp.shirtNumber,
            position: sp.position,
            photoUrl: sp.photoUrl,
            clubLogoUrl: t.logoUrl ?? squadData.clubLogoUrl,
            leagueLogoUrl: teamsData.leagueLogoUrl,
            flagUrl: teamsData.flagUrl,
            source: provider === 'apiFootball' ? 'API_FOOTBALL' : 'FOOTBALL_DATA',
          });
        }

        setLogs((prev) => [
          ...prev,
          {
            clubName: t.name,
            matchedClub: gtClub?.name,
            players: squad.length,
            photos: clubPhotos,
            status: resolvedClubId ? 'ok' : 'warn',
            note: resolvedClubId
              ? lang === 'id'
                ? 'Cocok & tersinkron'
                : 'Matched & synced'
              : lang === 'id'
              ? 'Belum cocok ID klub'
              : 'Club ID unmatched',
          },
        ]);

        // Gentle pacing to respect free-tier API limits
        if (i < teams.length - 1 && !cancelRef.current) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }

      // Merge into active pack (replace players for the synced league only)
      const preserved = (activePack?.players ?? []).filter((p) => p.leagueId !== selectedLeagueId);
      const mergedPlayers = [...preserved, ...newPlayers];
      const isCloningBuiltIn = Boolean(activePack?.isBuiltIn);
      const todayStamp = new Date().toISOString().slice(0, 10);
      const nextPack: DatabasePack = {
        id: activePack && !isCloningBuiltIn ? activePack.id : `pack_api_${Date.now()}`,
        name:
          activePack && !isCloningBuiltIn
            ? activePack.name
            : `${lang === 'id' ? 'Pack API Resmi' : 'Official API Pack'} (${seasonYear}/${String((seasonYear + 1) % 100).padStart(2, '0')})`,
        description:
          activePack && !isCloningBuiltIn
            ? activePack.description
            : lang === 'id'
            ? 'Disinkronkan dari API sepakbola resmi (salinan dari paket bawaan).'
            : 'Synced from official football API.',
        version: `${seasonYear}.${new Date().getMonth() + 1}`,
        updatedAt: new Date().toISOString(),
        transferWindowLabel: `Musim ${seasonYear}/${String((seasonYear + 1) % 100).padStart(2, '0')} · Update ${todayStamp}`,
        isBuiltIn: false,
        sources: Array.from(
          new Set([
            ...(activePack?.sources ?? []),
            provider === 'apiFootball' ? 'API_FOOTBALL' : 'FOOTBALL_DATA',
          ]),
        ),
        playerCount: mergedPlayers.length,
        clubCount: newClubs.length,
        leagueCount: new Set(mergedPlayers.map((p) => p.leagueId).filter(Boolean)).size,
        photoCount: mergedPlayers.filter((p) => p.photoUrl).length,
        clubLogoCount: newClubs.filter((c) => c.logoUrl).length,
        players: mergedPlayers,
        clubs: newClubs,
        clubAliases: newAliases,
      };

      await saveDatabasePack(nextPack);
      const mediaSaved = await bulkUpsertMediaAssets(mediaToSave).catch(() => 0);
      await onPackSaved(nextPack);
      await refreshAll();
      await fetchProviders();

      setDoneMsg(
        lang === 'id'
          ? `Sinkronisasi selesai: ${newPlayers.length} pemain, ${totalPhotos} foto pemain, ${mediaSaved} aset logo/bendera disimpan.`
          : `Sync finished: ${newPlayers.length} players, ${totalPhotos} player photos, ${mediaSaved} logo/flag assets saved.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Sinkronisasi API resmi gagal.',
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Legal & Security Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/8 px-3.5 py-2.5 text-xs text-slate-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
        <p className="leading-relaxed">
          {lang === 'id'
            ? 'Semua permintaan API melewati server internal menggunakan penyedia resmi (tanpa scraping Transfermarkt). Kunci API disimpan hanya di environment server (API_FOOTBALL_KEY / FOOTBALL_DATA_API_KEY) — tidak pernah diminta di browser.'
            : 'All API calls route through the internal server using official providers (no Transfermarkt scraping). Keys live strictly in server env (API_FOOTBALL_KEY / FOOTBALL_DATA_API_KEY).'}
        </p>
      </div>

      {/* Provider Status Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {loadingProviders ? (
          <div className="col-span-full h-20 animate-pulse rounded-lg border border-slate-800 bg-[#0E172A]" />
        ) : (
          providers.map((p) => {
            const selected = provider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setProvider(p.id)}
                className={`flex items-start justify-between rounded-lg border px-3.5 py-3 text-left transition-colors ${
                  selected
                    ? 'border-[#10B981] bg-[#0E172A]'
                    : 'border-slate-800 bg-[#0A1222] hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-white">{p.label}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {p.configured
                      ? lang === 'id'
                        ? 'Terhubung di server'
                        : 'Configured on server'
                      : lang === 'id'
                      ? 'Belum dikonfigurasi di server'
                      : 'Not configured on server'}
                  </div>
                  {p.quota?.remaining !== undefined && (
                    <div className="mt-1 font-mono text-[11px] tabular-nums text-[#38BDF8]">
                      {lang === 'id' ? 'Sisa kuota' : 'Quota left'}: {p.quota.remaining}
                      {p.quota.limit ? `/${p.quota.limit}` : ''}
                    </div>
                  )}
                </div>
                {p.configured ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Sync Controls */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-800 bg-[#0E172A] p-4 md:grid-cols-12">
        <div className="md:col-span-6">
          <label className="mb-1 block text-[11px] font-medium text-slate-400">
            {lang === 'id' ? 'Pilih Liga (40 Liga Aktif)' : 'Select League (40 Active Leagues)'}
          </label>
          <select
            value={selectedLeagueId}
            onChange={(e) => setSelectedLeagueId(e.target.value as WorldLeagueId)}
            disabled={syncing}
            className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-white"
          >
            {leagueOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-[11px] font-medium text-slate-400">
            {lang === 'id' ? 'Musim' : 'Season'}
          </label>
          <input
            type="number"
            min={2018}
            max={2027}
            value={seasonYear}
            disabled={syncing}
            onChange={(e) => setSeasonYear(Number(e.target.value) || 2026)}
            className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 font-mono text-xs tabular-nums text-white"
          />
        </div>

        <div className="flex items-end gap-2 md:col-span-4">
          {syncing ? (
            <button
              type="button"
              onClick={() => {
                cancelRef.current = true;
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#D97706] bg-[#D97706]/15 px-3 py-2 text-xs font-bold text-[#FBBF24]"
            >
              <Pause className="h-3.5 w-3.5" />
              {lang === 'id' ? 'Hentikan' : 'Stop'}
            </button>
          ) : (
            <button
              type="button"
              disabled={!activeProviderStatus?.configured || !supportedForProvider}
              onClick={() => void handleSyncLeague()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-2 text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              {lang === 'id' ? 'Sinkronkan Liga' : 'Sync League'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchProviders()}
            aria-label="Refresh provider status"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#070D1A] text-slate-300 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        {!activeProviderStatus?.configured && !loadingProviders && (
          <div className="col-span-full text-[11px] text-[#FBBF24]">
            {lang === 'id'
              ? 'Penyedia API ini belum memiliki kunci di server. Anda tetap dapat mengimpor data lengkap lewat tab Impor / Ekspor JSON & CSV atau mengunggah gambar di Galeri Media.'
              : 'This provider has no server key configured yet. You can still import full data via Import/Export JSON & CSV or upload images in Media Gallery.'}
          </div>
        )}
        {activeProviderStatus?.configured && !supportedForProvider && (
          <div className="col-span-full text-[11px] text-[#FBBF24]">
            {lang === 'id'
              ? 'Liga ini belum dipetakan pada football-data.org. Pilih API-Football v3 atau gunakan impor JSON/CSV.'
              : 'This league is not mapped for football-data.org. Switch to API-Football v3 or use JSON/CSV import.'}
          </div>
        )}
      </div>

      {/* Progress Bar */}
      {(syncing || progress.total > 0) && (
        <div className="rounded-lg border border-slate-800 bg-[#0E172A] px-3.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="truncate font-medium text-slate-200">{progress.label}</span>
            <span className="font-mono tabular-nums text-[#38BDF8]">
              {progress.current}/{progress.total}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#070D1A]">
            <div
              className="h-full bg-[#10B981] transition-all"
              style={{
                width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%`,
              }}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-3 py-2 text-xs text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}
      {doneMsg && (
        <div className="rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs text-[#6EE7B7]">
          {doneMsg}
        </div>
      )}

      {/* Sync Result Table */}
      {logs.length > 0 && (
        <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-800 bg-[#070D1A]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#0E172A] text-[11px] text-slate-400">
              <tr>
                <th className="px-3 py-2">Klub API</th>
                <th className="px-3 py-2">Klub Game</th>
                <th className="px-3 py-2 text-right font-mono">Pemain</th>
                <th className="px-3 py-2 text-right font-mono">Foto</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {logs.map((row, idx) => (
                <tr key={`${row.clubName}_${idx}`} className="h-9 hover:bg-slate-800/35">
                  <td className="px-3 font-medium text-white">{row.clubName}</td>
                  <td className="px-3 text-slate-400">{row.matchedClub ?? '—'}</td>
                  <td className="px-3 text-right font-mono tabular-nums text-slate-200">{row.players}</td>
                  <td className="px-3 text-right font-mono tabular-nums text-[#38BDF8]">{row.photos}</td>
                  <td
                    className={`px-3 text-[11px] font-semibold ${
                      row.status === 'ok'
                        ? 'text-[#10B981]'
                        : row.status === 'warn'
                        ? 'text-[#FBBF24]'
                        : 'text-[#F87171]'
                    }`}
                  >
                    {row.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
