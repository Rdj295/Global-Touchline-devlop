import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  User,
  Shield,
  Compass,
  Trophy,
  ArrowRight,
  Cloud,
} from 'lucide-react';
import { ActiveNavTab, CareerState, Club, Language, Player } from '../types/game';
import { ASIAN_LEAGUE_LABELS, TIER_LABELS } from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';
import { AnimatePresence } from 'motion/react';
import { ClubBadge } from './ClubBadge';
import { AnimatedModalOverlay } from './FMWidgets';

interface GlobalSearchModalProps {
  open: boolean;
  career: CareerState;
  lang: Language;
  onClose: () => void;
  onSelectPlayer: (player: Player) => void;
  onSelectClub: (clubId: string) => void;
  onNavigate: (screen: ActiveNavTab) => void;
  onOpenCloudSave?: () => void;
}

type SearchResultItem =
  | { kind: 'NAV'; id: string; screen?: ActiveNavTab; action?: 'CLOUD'; label: string; sub: string }
  | { kind: 'CLUB'; id: string; club: Club; leagueLabel: string }
  | { kind: 'PLAYER'; id: string; player: Player; clubName: string };

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  career,
  lang,
  onClose,
  onSelectPlayer,
  onSelectClub,
  onNavigate,
  onOpenCloudSave,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const quickNavItems = useMemo<SearchResultItem[]>(
    () => [
      {
        kind: 'NAV',
        id: 'nav_hub',
        screen: 'hub',
        label: lang === 'id' ? 'Pusat Klub (Club Hub)' : 'Club Hub Dashboard',
        sub: lang === 'id' ? 'Ringkasan harian, jadwal & berita' : 'Daily overview, schedule & news',
      },
      {
        kind: 'NAV',
        id: 'nav_social',
        screen: 'social',
        label: lang === 'id' ? 'Media Sosial & Reaksi Suporter' : 'Social Media & Fan Feed',
        sub: lang === 'id' ? 'Sentimen fans, pundit, rumor bursa & trending' : 'Supporter sentiment, pundits, rumors & trends',
      },
      {
        kind: 'NAV',
        id: 'nav_matchday',
        screen: 'matchday',
        label: lang === 'id' ? 'Matchday 2D · Laga Berikutnya' : '2D Matchday · Next Match',
        sub: lang === 'id' ? 'Masuk ke pratinjau laga & lapangan 2D' : 'Enter pre-match briefing & 2D pitch',
      },
      {
        kind: 'NAV',
        id: 'nav_tactics',
        screen: 'tactics',
        label: lang === 'id' ? 'Taktik & Pergantian Otomatis' : 'Tactics & Auto-Substitutions',
        sub: lang === 'id' ? 'Formasi, peran pemain & set-piece' : 'Formation, roles & set-pieces',
      },
      {
        kind: 'NAV',
        id: 'nav_competitions',
        screen: 'competitions',
        label: lang === 'id' ? 'Klasemen Liga, Piala Domestik & Kontinental' : 'League Tables, Domestic & Continental Cups',
        sub: lang === 'id' ? 'Lihat klasemen liga & bagan gugur piala' : 'View league tables & knockout cup brackets',
      },
      {
        kind: 'NAV',
        id: 'nav_transfers',
        screen: 'transfers',
        label: lang === 'id' ? 'Bursa Transfer, Bosman & Klausul' : 'Transfer Hub, Bosman & Clauses',
        sub: lang === 'id' ? 'Cari pemain, pra-kontrak gratis & negosiasi' : 'Search players, free pre-contracts & bids',
      },
      {
        kind: 'NAV',
        id: 'nav_board',
        screen: 'board',
        label: lang === 'id' ? 'Dewan, Karier Pelatih & Lowongan Klub' : 'Board, Manager Career & Job Centre',
        sub: lang === 'id' ? 'Lemari trofi, reputasi & pindah klub' : 'Trophy cabinet, reputation & club jobs',
      },
      {
        kind: 'NAV',
        id: 'nav_squad',
        screen: 'squad',
        label: lang === 'id' ? 'Skuad & Kesehatan Pemain' : 'Squad & Player Condition',
        sub: lang === 'id' ? 'Daftar lengkap pemain & statistik musim' : 'Full roster & season statistics',
      },
      ...(onOpenCloudSave
        ? [
            {
              kind: 'NAV' as const,
              id: 'action_cloud',
              action: 'CLOUD' as const,
              label: lang === 'id' ? 'Cloud Save & Sinkronisasi Google' : 'Cloud Save & Google Sync',
              sub: lang === 'id' ? 'Simpan atau muat karier dari cloud' : 'Save or load career slots from cloud',
            },
          ]
        : []),
    ],
    [lang, onOpenCloudSave],
  );

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return quickNavItems;
    }

    const items: SearchResultItem[] = [];

    // 1. Matching quick navigation actions
    for (const nav of quickNavItems) {
      if (nav.kind === 'NAV' && (nav.label.toLowerCase().includes(q) || nav.sub.toLowerCase().includes(q))) {
        items.push(nav);
      }
    }

    // 2. Matching Clubs (Indonesia + Asia)
    const matchedClubs = Object.values(career.clubs)
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.shortName.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q),
      )
      .sort((a, b) => b.reputation - a.reputation)
      .slice(0, 6);

    for (const club of matchedClubs) {
      const leagueLabel = club.worldLeagueId
        ? getLeagueMeta(club.worldLeagueId)?.shortName ?? TIER_LABELS[club.tier]?.short ?? club.tier
        : club.region === 'ASIA' && club.asianLeagueId
        ? ASIAN_LEAGUE_LABELS[club.asianLeagueId]?.short ?? club.asianLeagueId
        : TIER_LABELS[club.tier]?.short ?? club.tier;
      items.push({ kind: 'CLUB', id: `club_${club.id}`, club, leagueLabel });
    }

    // 3. Matching Players
    const matchedPlayers = Object.values(career.players)
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.position.toLowerCase() === q ||
          p.nationality.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 1 : 0;
        if (bStarts !== aStarts) return bStarts - aStarts;
        return b.ca - a.ca;
      })
      .slice(0, 10);

    for (const player of matchedPlayers) {
      const clubName = player.clubId ? career.clubs[player.clubId]?.name ?? 'Free Agent' : 'Free Agent';
      items.push({ kind: 'PLAYER', id: `pl_${player.id}`, player, clubName });
    }

    return items.slice(0, 18);
  }, [query, quickNavItems, career.clubs, career.players]);

  useEffect(() => {
    setActiveIdx(0);
  }, [results.length]);

  const executeItem = (item: SearchResultItem) => {
    if (item.kind === 'NAV') {
      if (item.action === 'CLOUD') {
        onClose();
        onOpenCloudSave?.();
        return;
      }
      if (item.screen) {
        onNavigate(item.screen);
      }
      onClose();
      return;
    }
    if (item.kind === 'CLUB') {
      onSelectClub(item.club.id);
      onClose();
      return;
    }
    onSelectPlayer(item.player);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) => (results.length > 0 ? (prev - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter' && results[activeIdx]) {
        e.preventDefault();
        executeItem(results[activeIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIdx]);

  return (
    <AnimatePresence>
      {open && (
        <AnimatedModalOverlay
          onClose={onClose}
          zIndexClass="z-[70]"
          alignClass="items-start justify-center px-4 pt-[10vh]"
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0E172A] shadow-2xl">
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 border-b border-slate-800 bg-[#070D1A] px-4 py-3">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#38BDF8]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'id'
                ? 'Cari pemain, klub Indonesia/Asia, piala, atau menu...'
                : 'Search players, Indonesian/Asian clubs, cups, or screens...'
            }
            className="w-full bg-transparent text-sm text-white placeholder-slate-500 outline-none"
          />
          <kbd className="hidden rounded border border-slate-700 bg-[#0E172A] px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline-block">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              {lang === 'id'
                ? `Tidak ada hasil cocok untuk "${query}".`
                : `No matching results for "${query}".`}
            </div>
          ) : (
            <div className="space-y-1">
              {results.map((item, idx) => {
                const active = idx === activeIdx;
                if (item.kind === 'NAV') {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => executeItem(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                        active ? 'bg-[#152238] text-white' : 'text-slate-300 hover:bg-[#152238]/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#070D1A] text-[#38BDF8]">
                          {item.action === 'CLOUD' ? (
                            <Cloud className="h-4 w-4 text-[#10B981]" />
                          ) : item.screen === 'competitions' ? (
                            <Trophy className="h-4 w-4 text-amber-400" />
                          ) : (
                            <Compass className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-white">{item.label}</div>
                          <div className="truncate text-[11px] text-slate-400">{item.sub}</div>
                        </div>
                      </div>
                      <ArrowRight className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#10B981]' : 'text-slate-600'}`} />
                    </button>
                  );
                }

                if (item.kind === 'CLUB') {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => executeItem(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                        active ? 'bg-[#152238] text-white' : 'text-slate-300 hover:bg-[#152238]/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ClubBadge
                          shortName={item.club.shortName}
                          primaryColor={item.club.primaryColor}
                          secondaryColor={item.club.secondaryColor}
                          size={30}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-white">{item.club.name}</div>
                          <div className="truncate text-[11px] text-slate-400">
                            {item.leagueLabel} · {item.club.city} · Rep {item.club.reputation}
                          </div>
                        </div>
                      </div>
                      <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] font-semibold text-[#38BDF8]">
                        <Shield className="h-3 w-3" />
                        {lang === 'id' ? 'Klub' : 'Club'}
                      </span>
                    </button>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => executeItem(item)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                      active ? 'bg-[#152238] text-white' : 'text-slate-300 hover:bg-[#152238]/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#070D1A] font-mono text-[11px] font-bold text-[#10B981]">
                        {item.player.position}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-bold text-white">{item.player.name}</span>
                          {item.player.contractYears <= 1 && item.player.clubId && item.player.clubId !== career.userClubId && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                              BOSMAN
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {item.clubName} · {item.player.nationality} · {item.player.age}{' '}
                          {lang === 'id' ? 'th' : 'yo'}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums">
                      <User className="h-3 w-3 text-slate-500" />
                      <span className="font-bold text-[#10B981]">CA {item.player.ca}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-[#070D1A] px-4 py-2 text-[10px] text-slate-500">
          <span>
            {lang === 'id'
              ? 'Gunakan panah ↑↓ & Enter untuk lompat instan'
              : 'Use ↑↓ arrows & Enter to jump instantly'}
          </span>
          <span className="font-mono text-slate-400">Ctrl + K</span>
        </div>
      </div>
        </AnimatedModalOverlay>
      )}
    </AnimatePresence>
  );
};
