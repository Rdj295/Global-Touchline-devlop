import React, { useMemo, useState } from 'react';
import { Award, ChevronDown, GraduationCap, Play, Shield, Trophy } from 'lucide-react';
import {
  ActiveNavTab,
  AwardCompetitionId,
  CareerState,
  CupCompetitionId,
  Language,
  LeagueGroup,
  LeagueTier,
  NationId,
  Player,
  WorldLeagueId,
  YouthCompetitionId,
  YouthMatch,
} from '../types/game';
import {
  getSortedStandings,
  getSortedWorldLeagueStandings,
} from '../engine/seasonEngine';
import { CUP_ROUND_LABELS, getCupDisplayName, sortCupTableRows } from '../engine/cupEngine';
import { GLOBAL_NATIONS, getLeagueMeta, getNationById } from '../data/globalLeagues';
import { getNextGlobalYouthMatch } from '../engine/livingAcademyEngine';
import { formatMoney, formatShortDayMonth, TEXT, TIER_LABELS, tr } from '../i18n/translations';
import { ClubBadge } from './ClubBadge';
import { LeagueLogo, NationFlag } from './MediaVisuals';
import { CompetitionAwardsPanel } from './CompetitionAwardsPanel';
import { RivalryTrackerPanel } from './RivalryTrackerPanel';
import { TitleRaceTracker } from './competitions/TitleRaceTracker';
import { LeagueGapSummaryStrip } from './competitions/tableBadges';
import { getRegionLeagueBanner } from '../data/mediaChannels';

interface CompetitionsViewProps {
  career: CareerState;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
  onOpenMatchAnalytics?: (matchId: string) => void;
  onReplaySeasonGala?: (season: number, competitionId: AwardCompetitionId) => void;
  onTakeOverYouthMatch?: (compId: YouthCompetitionId, match: YouthMatch) => void;
  onTakeOverGlobalYouthMatch?: (match: YouthMatch) => void;
  onNavigate?: (tab: ActiveNavTab) => void;
}

type LeagueSubTab = 'TABLE' | 'RESULTS' | 'SCORERS' | 'ASSISTS' | 'CLEAN_SHEETS' | 'AWARDS';

const CUP_DISPLAY_ORDER: CupCompetitionId[] = [
  'DOMESTIC_CUP',
  'EURO_CHAMPIONS',
  'EURO_CONTINENTAL',
  'ACL_ELITE',
  'ACL_TWO',
  'CLUB_WORLD_CUP',
  'FIFA_WORLD_CUP',
  'PIALA_INDONESIA',
  'ASIA_CUP',
];

export const CompetitionsView: React.FC<CompetitionsViewProps> = ({
  career,
  lang,
  onInspectPlayer,
  onInspectClub,
  onOpenMatchAnalytics,
  onReplaySeasonGala,
  onTakeOverYouthMatch,
  onTakeOverGlobalYouthMatch,
}) => {
  const userClub = career.clubs[career.userClubId];
  const isGlobal = Boolean(career.isGlobalWorld && userClub.worldLeagueId && userClub.nationId);

  const activeNationIds = useMemo<NationId[]>(() => {
    if (career.activeNations && career.activeNations.length > 0) return career.activeNations;
    const found = new Set<NationId>();
    Object.values(career.clubs).forEach((c) => {
      if (c.nationId) found.add(c.nationId);
    });
    return found.size > 0 ? Array.from(found) : ['IDN'];
  }, [career.activeNations, career.clubs]);

  const activeNations = useMemo(
    () => GLOBAL_NATIONS.filter((n) => activeNationIds.includes(n.id)),
    [activeNationIds],
  );

  const availableCupIds = useMemo(() => {
    const existing = Object.keys(career.cups ?? {}) as CupCompetitionId[];
    return CUP_DISPLAY_ORDER.filter((cid) => existing.includes(cid));
  }, [career.cups]);

  // Unified competition dropdown value:
  // "LEAGUE:<WorldLeagueId>" | "LEGACY:<LeagueTier>" | "CUP:<CupCompetitionId>" | "YOUTH" | "RIVALRIES"
  const defaultSelection = isGlobal
    ? `LEAGUE:${userClub.worldLeagueId}`
    : `LEGACY:${userClub.tier}`;

  const [selectedCompKey, setSelectedCompKey] = useState<string>(defaultSelection);
  const [groupFilter, setGroupFilter] = useState<'WEST' | 'EAST'>(
    userClub.group === 'EAST' ? 'EAST' : 'WEST',
  );
  const [subTab, setSubTab] = useState<LeagueSubTab>('TABLE');
  const [youthSubTab, setYouthSubTab] = useState<'TABLE' | 'FIXTURES' | 'SCORERS'>('TABLE');

  // Parse active selection
  const selectionKind: 'LEAGUE' | 'CUP' | 'YOUTH' | 'RIVALRIES' = selectedCompKey.startsWith('CUP:')
    ? 'CUP'
    : selectedCompKey === 'YOUTH'
    ? 'YOUTH'
    : selectedCompKey === 'RIVALRIES'
    ? 'RIVALRIES'
    : 'LEAGUE';

  const selectedCupId: CupCompetitionId = selectedCompKey.startsWith('CUP:')
    ? (selectedCompKey.slice(4) as CupCompetitionId)
    : availableCupIds[0] ?? 'DOMESTIC_CUP';

  const viewedWorldLeagueId: WorldLeagueId = selectedCompKey.startsWith('LEAGUE:')
    ? (selectedCompKey.slice(7) as WorldLeagueId)
    : userClub.worldLeagueId ?? 'IDN_1';

  const viewedLegacyTier: LeagueTier = selectedCompKey.startsWith('LEGACY:')
    ? (selectedCompKey.slice(7) as LeagueTier)
    : userClub.tier;

  const viewedLeagueMeta = useMemo(() => getLeagueMeta(viewedWorldLeagueId), [viewedWorldLeagueId]);
  const viewedNation = useMemo(
    () => getNationById(viewedLeagueMeta.nationId),
    [viewedLeagueMeta.nationId],
  );

  // Standings rows for current league view
  const standingsRows = useMemo(() => {
    if (!isGlobal) {
      return getSortedStandings(
        career,
        viewedLegacyTier,
        viewedLegacyTier === 'LIGA_1' ? 'NATIONAL' : groupFilter,
      );
    }
    const grp: LeagueGroup | undefined = viewedLeagueMeta.hasGroups ? groupFilter : undefined;
    return getSortedWorldLeagueStandings(career, viewedWorldLeagueId, grp);
  }, [career, isGlobal, viewedLegacyTier, groupFilter, viewedWorldLeagueId, viewedLeagueMeta.hasGroups]);

  // League players for Scorers, Assists, Clean Sheets
  const leaguePlayers = useMemo(() => {
    const clubIds = new Set(standingsRows.map((r) => r.clubId));
    return Object.values(career.players).filter(
      (p) => p.clubId && clubIds.has(p.clubId) && !p.isAcademy,
    );
  }, [career.players, standingsRows]);

  const topScorers = useMemo(
    () =>
      [...leaguePlayers]
        .sort(
          (a, b) =>
            b.seasonStats.goals - a.seasonStats.goals ||
            b.seasonStats.assists - a.seasonStats.assists ||
            b.ca - a.ca,
        )
        .slice(0, 25),
    [leaguePlayers],
  );

  const topAssists = useMemo(
    () =>
      [...leaguePlayers]
        .sort(
          (a, b) =>
            b.seasonStats.assists - a.seasonStats.assists ||
            b.seasonStats.goals - a.seasonStats.goals ||
            b.ca - a.ca,
        )
        .slice(0, 25),
    [leaguePlayers],
  );

  const topCleanSheets = useMemo(
    () =>
      [...leaguePlayers]
        .filter((p) => p.position === 'GK' || p.seasonStats.cleanSheets > 0)
        .sort(
          (a, b) =>
            (b.seasonStats.cleanSheets ?? 0) - (a.seasonStats.cleanSheets ?? 0) ||
            (b.position === 'GK' ? 1 : 0) - (a.position === 'GK' ? 1 : 0) ||
            b.seasonStats.apps - a.seasonStats.apps ||
            b.ca - a.ca,
        )
        .slice(0, 25),
    [leaguePlayers],
  );

  // League fixtures & results
  const leagueFixtures = useMemo(() => {
    if (isGlobal) {
      return career.fixtures
        .filter((f) => {
          if (f.worldLeagueId !== viewedWorldLeagueId) return false;
          if (viewedLeagueMeta.hasGroups && f.group !== groupFilter) return false;
          return true;
        })
        .sort((a, b) => {
          if (a.played !== b.played) return a.played ? -1 : 1;
          return a.played ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
        });
    }
    return career.fixtures
      .filter((f) => f.tier === viewedLegacyTier && (viewedLegacyTier === 'LIGA_1' || f.group === groupFilter))
      .sort((a, b) => {
        if (a.played !== b.played) return a.played ? -1 : 1;
        return a.played ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
      });
  }, [career.fixtures, isGlobal, viewedWorldLeagueId, viewedLeagueMeta.hasGroups, groupFilter, viewedLegacyTier]);

  // Youth league memo
  const globalYouth = career.globalYouthLeague;
  const nextGlobalYouthMatch = useMemo(() => getNextGlobalYouthMatch(career), [career]);
  const sortedGlobalYouthStandings = useMemo(() => {
    if (!globalYouth) return [];
    return [...globalYouth.standings].sort(
      (a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf,
    );
  }, [globalYouth]);

  const youthTopScorers = useMemo(() => {
    if (!globalYouth) return [];
    const clubSet = new Set(globalYouth.clubIds);
    return Object.values(career.players)
      .filter((p) => p.clubId && clubSet.has(p.clubId) && (p.isAcademy || p.age <= 19))
      .sort(
        (a, b) =>
          (b.youthSeasonStats?.goals ?? 0) - (a.youthSeasonStats?.goals ?? 0) ||
          (b.youthSeasonStats?.assists ?? 0) - (a.youthSeasonStats?.assists ?? 0) ||
          b.ca - a.ca,
      )
      .slice(0, 20);
  }, [career.players, globalYouth]);

  // Resolve current leader badge for top right of header
  const leaderSummary = useMemo(() => {
    if (selectionKind === 'LEAGUE' && standingsRows[0]?.club) {
      return {
        club: standingsRows[0].club,
        points: standingsRows[0].points,
        label: tr(lang, TEXT.infoHub.leagueLeader),
      };
    }
    if (selectionKind === 'YOUTH' && sortedGlobalYouthStandings[0]) {
      const c = career.clubs[sortedGlobalYouthStandings[0].clubId];
      if (c) {
        return {
          club: c,
          points: sortedGlobalYouthStandings[0].points,
          label: lang === 'id' ? 'Pemimpin U-19' : 'U-19 Leader',
        };
      }
    }
    if (selectionKind === 'CUP') {
      const cup = career.cups?.[selectedCupId];
      if (cup?.championClubId && career.clubs[cup.championClubId]) {
        return {
          club: career.clubs[cup.championClubId],
          points: null as number | null,
          label: lang === 'id' ? 'Juara' : 'Champion',
        };
      }
      if (cup?.leaguePhaseStandings && cup.leaguePhaseStandings.length > 0) {
        const topRow = sortCupTableRows(cup.leaguePhaseStandings)[0];
        if (topRow && career.clubs[topRow.clubId]) {
          return {
            club: career.clubs[topRow.clubId],
            points: topRow.points,
            label: tr(lang, TEXT.infoHub.leagueLeader),
          };
        }
      }
    }
    return null;
  }, [selectionKind, standingsRows, sortedGlobalYouthStandings, career.clubs, career.cups, selectedCupId, lang]);

  const leagueZoneContext = useMemo(() => {
    const total = standingsRows.length;
    if (total === 0) {
      return {
        maxPlayed: 0,
        contTopSpots: 0,
        contSecondSpots: 0,
        directPromo: 0,
        promoPlayoff: 0,
        directRel: 0,
        relPlayoff: 0,
        isTier1: true,
        legend: [] as Array<{ label: string; dotClass: string }>,
      };
    }
    const maxPlayed = standingsRows.reduce((m, r) => Math.max(m, r.played), 0);
    if (!isGlobal) {
      if (viewedLegacyTier === 'LIGA_1') {
        return {
          maxPlayed,
          contTopSpots: 1,
          contSecondSpots: 0,
          directPromo: 0,
          promoPlayoff: 0,
          directRel: 3,
          relPlayoff: 0,
          isTier1: true,
          legend: [
            { label: lang === 'id' ? 'Juara / Asia' : 'Champion / Asia', dotClass: 'bg-emerald-400' },
            { label: lang === 'id' ? 'Degradasi' : 'Relegation', dotClass: 'bg-rose-400' },
            { label: lang === 'id' ? 'Laga Panas ≤4 pts' : 'Battle ≤4 pts', dotClass: 'bg-amber-400' },
          ],
        };
      }
      return {
        maxPlayed,
        contTopSpots: 0,
        contSecondSpots: 0,
        directPromo: 1,
        promoPlayoff: 1,
        directRel: 0,
        relPlayoff: 0,
        isTier1: false,
        legend: [
          { label: lang === 'id' ? 'Promosi Langsung' : 'Direct Promotion', dotClass: 'bg-emerald-400' },
          { label: lang === 'id' ? 'Playoff Promosi' : 'Promotion Playoff', dotClass: 'bg-[#38BDF8]' },
          { label: lang === 'id' ? 'Laga Panas ≤4 pts' : 'Battle ≤4 pts', dotClass: 'bg-amber-400' },
        ],
      };
    }
    const meta = viewedLeagueMeta;
    if (meta.division === 1) {
      const legend: Array<{ label: string; dotClass: string }> = [];
      if (meta.continentalTopSpots > 0) {
        legend.push({ label: lang === 'id' ? 'Kompetisi Top' : 'Top Continental', dotClass: 'bg-emerald-400' });
      }
      if (meta.continentalSecondSpots > 0) {
        legend.push({ label: lang === 'id' ? 'Kontinental 2' : 'Continental 2', dotClass: 'bg-[#38BDF8]' });
      }
      if (meta.relegationPlayoff > 0) {
        legend.push({ label: lang === 'id' ? 'Playoff Degradasi' : 'Relegation Playoff', dotClass: 'bg-amber-400' });
      }
      if (meta.directRelegation > 0) {
        legend.push({ label: lang === 'id' ? 'Degradasi' : 'Relegation', dotClass: 'bg-rose-400' });
      }
      if (maxPlayed >= 5) {
        legend.push({ label: lang === 'id' ? 'Persaingan ≤4 poin' : 'Battle ≤4 pts', dotClass: 'bg-orange-400' });
      }
      return {
        maxPlayed,
        contTopSpots: meta.continentalTopSpots,
        contSecondSpots: meta.continentalSecondSpots,
        directPromo: 0,
        promoPlayoff: 0,
        directRel: meta.directRelegation,
        relPlayoff: meta.relegationPlayoff,
        isTier1: true,
        legend,
      };
    }
    const directPerGroup = meta.hasGroups
      ? Math.max(1, Math.floor(meta.directPromotion / 2))
      : meta.directPromotion;
    const poPerGroup = meta.hasGroups
      ? Math.max(1, Math.floor(meta.promotionPlayoff / 2))
      : meta.promotionPlayoff;
    const legend: Array<{ label: string; dotClass: string }> = [
      { label: lang === 'id' ? 'Promosi Langsung' : 'Direct Promotion', dotClass: 'bg-emerald-400' },
    ];
    if (poPerGroup > 0) {
      legend.push({ label: lang === 'id' ? 'Playoff Promosi' : 'Promotion Playoff', dotClass: 'bg-[#38BDF8]' });
    }
    if (maxPlayed >= 5) {
      legend.push({ label: lang === 'id' ? 'Persaingan ≤4 poin' : 'Battle ≤4 pts', dotClass: 'bg-orange-400' });
    }
    return {
      maxPlayed,
      contTopSpots: 0,
      contSecondSpots: 0,
      directPromo: directPerGroup,
      promoPlayoff: poPerGroup,
      directRel: 0,
      relPlayoff: 0,
      isTier1: false,
      legend,
    };
  }, [standingsRows, isGlobal, viewedLegacyTier, viewedLeagueMeta, lang]);

  const getRankTone = (idx: number, total: number): string => {
    const z = leagueZoneContext;
    if (z.isTier1) {
      if (idx < z.contTopSpots) return 'text-[#10B981]';
      if (idx < z.contTopSpots + z.contSecondSpots) return 'text-[#38BDF8]';
      if (z.directRel > 0 && idx >= total - z.directRel) return 'text-rose-400';
      if (z.relPlayoff > 0 && idx >= total - z.directRel - z.relPlayoff) return 'text-amber-400';
      return 'text-slate-300';
    }
    if (idx < z.directPromo) return 'text-[#10B981]';
    if (z.promoPlayoff > 0 && idx < z.directPromo + z.promoPlayoff) return 'text-[#38BDF8]';
    return 'text-slate-300';
  };

  const getRowZoneMeta = (
    idx: number,
    points: number,
  ): {
    rowAccent: string;
    badge: string | null;
    badgeClass: string;
    battleTag: string | null;
    battleClass: string;
  } => {
    const total = standingsRows.length;
    const z = leagueZoneContext;
    const canShowBattle = z.maxPlayed >= 5 && total >= 6;
    const conf = isGlobal ? viewedNation.confederation : 'ASIA';
    const topContLabel =
      conf === 'EUROPE'
        ? 'UCL'
        : conf === 'SOUTH_AMERICA'
        ? 'LIB'
        : conf === 'NORTH_AMERICA'
        ? 'CCC'
        : 'ACL';
    const secContLabel =
      conf === 'EUROPE'
        ? 'UEL'
        : conf === 'SOUTH_AMERICA'
        ? 'SUD'
        : conf === 'NORTH_AMERICA'
        ? 'CON2'
        : 'ACL2';

    if (z.isTier1) {
      const relCutIdx = total - z.directRel - z.relPlayoff;
      const safeAboveRelPts = relCutIdx > 0 ? standingsRows[relCutIdx - 1]?.points ?? 0 : 0;
      const firstRelPts = relCutIdx < total ? standingsRows[relCutIdx]?.points ?? 0 : -999;

      if (idx < z.contTopSpots) {
        return {
          rowAccent: 'border-l-2 border-l-emerald-400',
          badge: z.contTopSpots === 1 && idx === 0 ? (lang === 'id' ? 'JUA' : '1ST') : topContLabel,
          badgeClass: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30',
          battleTag: null,
          battleClass: '',
        };
      }
      if (idx < z.contTopSpots + z.contSecondSpots) {
        return {
          rowAccent: 'border-l-2 border-l-[#38BDF8]',
          badge: secContLabel,
          badgeClass: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30',
          battleTag: null,
          battleClass: '',
        };
      }
      if (z.directRel > 0 && idx >= total - z.directRel) {
        const fighting = canShowBattle && safeAboveRelPts - points <= 4;
        return {
          rowAccent: 'border-l-2 border-l-rose-400',
          badge: lang === 'id' ? 'DEG' : 'REL',
          badgeClass: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30',
          battleTag: fighting ? (lang === 'id' ? 'KEJAR' : 'ALIVE') : null,
          battleClass: 'bg-orange-500/15 text-orange-300',
        };
      }
      if (z.relPlayoff > 0 && idx >= relCutIdx) {
        const fighting = canShowBattle && safeAboveRelPts - points <= 4;
        return {
          rowAccent: 'border-l-2 border-l-amber-400',
          badge: 'R-PO',
          badgeClass: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30',
          battleTag: fighting ? (lang === 'id' ? 'RAWAN' : 'EDGE') : null,
          battleClass: 'bg-orange-500/15 text-orange-300',
        };
      }
      // Mid-table live battle tags
      if (canShowBattle && (z.directRel > 0 || z.relPlayoff > 0) && points - firstRelPts <= 4) {
        return {
          rowAccent: 'border-l-2 border-l-orange-400/70',
          badge: null,
          badgeClass: '',
          battleTag: lang === 'id' ? 'RAWAN' : 'DANGER',
          battleClass: 'bg-orange-500/15 text-orange-300',
        };
      }
      const contCutIdx = z.contTopSpots + z.contSecondSpots;
      if (canShowBattle && contCutIdx > 0 && contCutIdx <= idx && (standingsRows[contCutIdx - 1]?.points ?? 999) - points <= 4) {
        return {
          rowAccent: 'border-l-2 border-l-sky-400/60',
          badge: null,
          badgeClass: '',
          battleTag: lang === 'id' ? 'BURU' : 'CHASE',
          battleClass: 'bg-sky-500/15 text-sky-300',
        };
      }
      return { rowAccent: 'border-l-2 border-l-transparent', badge: null, badgeClass: '', battleTag: null, battleClass: '' };
    }

    // Tier 2 Promotion & Playoff zones
    if (idx < z.directPromo) {
      return {
        rowAccent: 'border-l-2 border-l-emerald-400',
        badge: lang === 'id' ? 'PRO' : 'PRO',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30',
        battleTag: null,
        battleClass: '',
      };
    }
    if (z.promoPlayoff > 0 && idx < z.directPromo + z.promoPlayoff) {
      const directCutPts = standingsRows[z.directPromo - 1]?.points ?? 999;
      const chasing = canShowBattle && directCutPts - points <= 4;
      return {
        rowAccent: 'border-l-2 border-l-[#38BDF8]',
        badge: 'PO',
        badgeClass: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30',
        battleTag: chasing ? (lang === 'id' ? 'BURU' : 'RACE') : null,
        battleClass: 'bg-orange-500/15 text-orange-300',
      };
    }
    const promoCutIdx = z.directPromo + z.promoPlayoff;
    if (canShowBattle && promoCutIdx > 0 && (standingsRows[promoCutIdx - 1]?.points ?? 999) - points <= 4) {
      return {
        rowAccent: 'border-l-2 border-l-orange-400/70',
        badge: null,
        badgeClass: '',
        battleTag: lang === 'id' ? 'BURU' : 'RACE',
        battleClass: 'bg-orange-500/15 text-orange-300',
      };
    }
    return { rowAccent: 'border-l-2 border-l-transparent', badge: null, badgeClass: '', battleTag: null, battleClass: '' };
  };

  const formatFormLetter = (res: string): string => {
    if (lang === 'en') return res;
    if (res === 'W') return 'M';
    if (res === 'D') return 'S';
    return 'K';
  };

  const leagueSubTabs: Array<{ id: LeagueSubTab; label: string }> = [
    { id: 'TABLE', label: tr(lang, TEXT.infoHub.standings) },
    { id: 'RESULTS', label: tr(lang, TEXT.infoHub.results) },
    { id: 'SCORERS', label: tr(lang, TEXT.infoHub.topScorers) },
    { id: 'ASSISTS', label: tr(lang, TEXT.infoHub.assists) },
    { id: 'CLEAN_SHEETS', label: tr(lang, TEXT.infoHub.cleanSheets) },
    { id: 'AWARDS', label: lang === 'id' ? 'PENGHARGAAN' : 'AWARDS' },
  ];

  const showGroupToggle =
    selectionKind === 'LEAGUE' &&
    ((isGlobal && viewedLeagueMeta.hasGroups) || (!isGlobal && viewedLegacyTier !== 'LIGA_1'));

  return (
    <div className="flex w-full flex-col gap-4">
      {/* Competition Header: Dropdown Selector (Left) + Current League Leader Badge (Right) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0E172A] px-4 py-3 text-xs">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div className="relative min-w-0 max-w-xs flex-1 sm:max-w-sm">
            <select
              aria-label={lang === 'id' ? 'Pilih Kompetisi' : 'Select Competition'}
              value={selectedCompKey}
              onChange={(e) => {
                setSelectedCompKey(e.target.value);
                setSubTab('TABLE');
              }}
              className="h-7 w-full appearance-none truncate rounded border border-slate-700/90 bg-[#0E172A] pl-2 pr-7 font-display text-xs font-bold text-white transition-colors hover:border-[#1d63dc] focus:border-[#1d63dc] focus:outline-none"
            >
              {isGlobal ? (
                <>
                  {/* Active user's nation first */}
                  {(() => {
                    const userNat = getNationById(userClub.nationId ?? 'IDN');
                    return (
                      <optgroup label={lang === 'id' ? `Liga Anda (${userNat.nameId})` : `Your Nation (${userNat.nameEn})`}>
                        <option value={`LEAGUE:${userNat.tier1.id}`}>
                          {userNat.tier1.name} ({userNat.flagCode})
                        </option>
                        <option value={`LEAGUE:${userNat.tier2.id}`}>
                          {userNat.tier2.name} ({userNat.flagCode})
                        </option>
                      </optgroup>
                    );
                  })()}

                  {/* Other active nations */}
                  {activeNations.filter((n) => n.id !== userClub.nationId).length > 0 && (
                    <optgroup label={lang === 'id' ? 'Liga Dunia Aktif' : 'Active Global Leagues'}>
                      {activeNations
                        .filter((n) => n.id !== userClub.nationId)
                        .flatMap((nat) => [
                          <option key={nat.tier1.id} value={`LEAGUE:${nat.tier1.id}`}>
                            {nat.tier1.name} ({nat.flagCode})
                          </option>,
                          <option key={nat.tier2.id} value={`LEAGUE:${nat.tier2.id}`}>
                            {nat.tier2.name} ({nat.flagCode})
                          </option>,
                        ])}
                    </optgroup>
                  )}
                </>
              ) : (
                <optgroup label={lang === 'id' ? 'Kompetisi Liga' : 'Domestic Leagues'}>
                  {(['LIGA_1', 'LIGA_2', 'LIGA_NUSANTARA'] as LeagueTier[]).map((t) => (
                    <option key={t} value={`LEGACY:${t}`}>
                      {TIER_LABELS[t][lang]}
                    </option>
                  ))}
                </optgroup>
              )}

              {availableCupIds.length > 0 && (
                <optgroup label={lang === 'id' ? 'Piala & Turnamen FIFA' : 'Cups & FIFA Tournaments'}>
                  {availableCupIds.map((cid) => (
                    <option key={cid} value={`CUP:${cid}`}>
                      {getCupDisplayName(cid, lang, career)}
                    </option>
                  ))}
                </optgroup>
              )}

              <optgroup label={lang === 'id' ? 'Lainnya' : 'Other'}>
                <option value="YOUTH">
                  {lang === 'id' ? 'Liga Akademi U-19' : 'U-19 Academy League'}
                </option>
                <option value="RIVALRIES">
                  {lang === 'id' ? 'Pelacak Rivalitas' : 'Rivalry Tracker'}
                </option>
              </optgroup>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          </div>

          {selectionKind === 'LEAGUE' && viewedWorldLeagueId && (
            <div className="flex shrink-0 items-center gap-1.5">
              <NationFlag nationId={viewedWorldLeagueId.split('_')[0]} size={13} />
              <LeagueLogo
                leagueId={viewedWorldLeagueId}
                shortName={viewedWorldLeagueId.replace('_', ' ')}
                division={viewedWorldLeagueId.endsWith('_2') ? 2 : 1}
                size={24}
              />
            </div>
          )}

          {showGroupToggle && (
            <div className="flex shrink-0 items-center rounded bg-[#070D1A] p-0.5">
              {(['WEST', 'EAST'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupFilter(g)}
                  className={`rounded px-2 py-1 text-[10.5px] font-bold transition-colors whitespace-nowrap ${
                    groupFilter === g ? 'bg-[#1d63dc] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {g === 'WEST' ? (lang === 'id' ? 'Barat' : 'West') : lang === 'id' ? 'Timur' : 'East'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Current League Leader Badge */}
        {leaderSummary && (
          <button
            type="button"
            onClick={() => onInspectClub?.(leaderSummary.club.id)}
            className="flex shrink-0 items-center gap-2 rounded border border-amber-500/35 bg-[#0F1B31] px-2.5 py-1 text-left transition-colors hover:border-amber-400/70"
          >
            <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <ClubBadge
              clubId={leaderSummary.club.id}
              clubName={leaderSummary.club.name}
              shortName={leaderSummary.club.shortName}
              primaryColor={leaderSummary.club.primaryColor}
              secondaryColor={leaderSummary.club.secondaryColor}
              size={18}
            />
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-slate-400 md:inline">
                {leaderSummary.label}:
              </span>
              <span className="max-w-[130px] truncate font-display text-xs font-bold text-white">
                {leaderSummary.club.name}
              </span>
              {leaderSummary.points !== null && (
                <span className="shrink-0 font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                  {leaderSummary.points} {lang === 'id' ? 'poin' : 'pts'}
                </span>
              )}
            </div>
          </button>
        )}
      </div>

      {/* Sub-Tabs Bar (KLASEMEN | HASIL | PENCETAK GOL | ASIST | NIRBOBOL | PENGHARGAAN) */}
      {selectionKind === 'LEAGUE' && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/90 bg-[#0A1222] p-1.5">
          {leagueSubTabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 font-display text-xs tracking-wide transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1d63dc] font-bold text-white'
                    : 'font-semibold text-slate-300 hover:bg-[#14223B] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {selectionKind === 'YOUTH' && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800/90 bg-[#0A1222] p-1.5">
          {(
            [
              ['TABLE', lang === 'id' ? 'KLASEMEN U-19' : 'U-19 TABLE'],
              ['FIXTURES', lang === 'id' ? 'JADWAL & HASIL' : 'FIXTURES'],
              ['SCORERS', lang === 'id' ? 'PENCETAK GOL' : 'TOP SCORERS'],
            ] as const
          ).map(([yid, lbl]) => (
            <button
              key={yid}
              type="button"
              onClick={() => setYouthSubTab(yid)}
              className={`rounded-lg px-3 py-1.5 font-display text-xs tracking-wide transition-colors whitespace-nowrap ${
                youthSubTab === yid
                  ? 'bg-[#1d63dc] font-bold text-white'
                  : 'font-semibold text-slate-300 hover:bg-[#14223B] hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      )}

      {/* MAIN CONTENT STAGE */}
      <div className="flex flex-col gap-4">
        {/* 1. FULL STANDINGS TABLE (KLASEMEN) */}
        {selectionKind === 'LEAGUE' && subTab === 'TABLE' && (
          <>
          {standingsRows.length >= 2 && (
            <TitleRaceTracker
              standingsRows={standingsRows}
              leagueFixtures={leagueFixtures}
              clubs={career.clubs}
              userClubId={career.userClubId}
              lang={lang}
              onInspectClub={onInspectClub}
            />
          )}
          <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0E172A]">
            {standingsRows.length === 0 ? (
              <div className="flex items-center justify-center p-8 text-xs text-slate-400">
                {lang === 'id'
                  ? 'Kompetisi ini tidak aktif pada dunia karier saat ini.'
                  : 'This competition is not active in the current career world.'}
              </div>
            ) : (
              <>
              {(() => {
                const regionBanner = getRegionLeagueBanner(
                  viewedLeagueMeta?.nationId,
                  viewedLeagueMeta?.id,
                );
                return (
                  <div className="relative flex h-14 items-end overflow-hidden border-b border-slate-800/80 bg-[#0A1222] px-3 py-2 sm:h-16">
                    <img
                      src={regionBanner.src}
                      alt={lang === 'id' ? regionBanner.altId : regionBanner.altEn}
                      loading="lazy"
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070D1A]/90 via-[#070D1A]/60 to-[#070D1A]/85" />
                    <div className="relative z-10 flex w-full items-center justify-between gap-2">
                      <span className="truncate font-display text-xs font-extrabold uppercase tracking-wider text-white drop-shadow">
                        {viewedLeagueMeta?.name ?? (lang === 'id' ? 'Klasemen Liga' : 'League Standings')}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-sky-300 tabular-nums">
                        {standingsRows.length} {lang === 'id' ? 'Klub' : 'Clubs'}
                      </span>
                    </div>
                  </div>
                );
              })()}
              <LeagueGapSummaryStrip
                table={standingsRows}
                userClubId={career.userClubId}
                topSpots={viewedLeagueMeta?.continentalTopSpots ?? 1}
                relegationSpots={viewedLeagueMeta?.directRelegation ?? 3}
                lang={lang}
              />
              <div className="overflow-x-auto overscroll-x-contain">
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-20 bg-[#0A1222] font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <tr className="border-b border-slate-800">
                      <th className="w-10 px-1.5 py-1.5 text-center sm:px-2.5">#</th>
                      <th className="sticky left-0 z-20 border-r border-slate-800/80 bg-[#0A1222] px-2 py-1.5 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)] sm:px-2.5">
                        {tr(lang, TEXT.dashboard.teamCol)}
                      </th>
                      <th className="w-11 px-1.5 py-1.5 text-center whitespace-nowrap sm:w-12 sm:px-2">
                        {tr(lang, TEXT.dashboard.playedCol)}
                      </th>
                      <th className="w-9 px-1.5 py-1.5 text-center whitespace-nowrap sm:w-10 sm:px-2">
                        {lang === 'id' ? 'M' : 'W'}
                      </th>
                      <th className="w-9 px-1.5 py-1.5 text-center whitespace-nowrap sm:w-10 sm:px-2">
                        {lang === 'id' ? 'S' : 'D'}
                      </th>
                      <th className="w-9 px-1.5 py-1.5 text-center whitespace-nowrap sm:w-10 sm:px-2">
                        {lang === 'id' ? 'K' : 'L'}
                      </th>
                      <th className="w-11 px-1.5 py-1.5 text-center whitespace-nowrap sm:w-12 sm:px-2">
                        {tr(lang, TEXT.dashboard.gdCol)}
                      </th>
                      <th className="w-12 px-2 py-1.5 text-center text-white whitespace-nowrap sm:w-14 sm:px-2.5">
                        {tr(lang, TEXT.dashboard.ptsCol)}
                      </th>
                      <th className="w-28 px-2 py-1.5 whitespace-nowrap sm:w-32 sm:px-2.5">
                        {tr(lang, TEXT.football.form)}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {standingsRows.map((row, idx, arr) => {
                      const club = row.club;
                      if (!club) return null;
                      const isUser = club.id === career.userClubId;
                      const gd = row.gf - row.ga;
                      const rankTone = getRankTone(idx, arr.length);
                      const zone = getRowZoneMeta(idx, row.points);
                      const formList = (row.form ?? []).slice(-5);

                      return (
                        <tr
                          key={club.id}
                          className={`group transition-colors ${zone.rowAccent} ${
                            isUser ? 'bg-[#1d63dc]/22' : 'hover:bg-[#152238]/65'
                          }`}
                        >
                          <td
                            className={`px-1.5 py-1.5 text-center font-mono text-xs font-bold tabular-nums sm:px-2.5 ${
                              isUser ? 'text-white' : rankTone
                            }`}
                          >
                            {idx + 1}
                          </td>

                          <td
                            className={`sticky left-0 z-10 border-r border-slate-800/80 px-2 py-1.5 shadow-[4px_0_12px_-4px_rgba(0,0,0,0.45)] transition-colors sm:px-2.5 ${
                              isUser ? 'bg-[#152C56]' : 'bg-[#0E172A] group-hover:bg-[#152238]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onInspectClub?.(club.id)}
                                className="flex min-w-0 items-center gap-2 text-left transition-colors hover:text-[#38BDF8]"
                              >
                                <ClubBadge
                                  clubId={club.id}
                                  clubName={club.name}
                                  shortName={club.shortName}
                                  primaryColor={club.primaryColor}
                                  secondaryColor={club.secondaryColor}
                                  size={20}
                                />
                                <span
                                  className={`max-w-[130px] truncate font-display text-xs font-semibold sm:max-w-none sm:whitespace-nowrap ${
                                    isUser ? 'font-bold text-white' : 'text-slate-100'
                                  }`}
                                >
                                  {club.name}
                                </span>
                              </button>
                              {(zone.badge || zone.battleTag) && (
                                <div className="flex shrink-0 items-center gap-1">
                                  {zone.badge && (
                                    <span
                                      className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold leading-none tracking-wide ${zone.badgeClass}`}
                                    >
                                      {zone.badge}
                                    </span>
                                  )}
                                  {zone.battleTag && (
                                    <span
                                      className={`hidden rounded px-1 py-0.5 font-mono text-[9px] font-bold leading-none tracking-wide sm:inline-block ${zone.battleClass}`}
                                    >
                                      {zone.battleTag}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="px-1.5 py-1.5 text-center font-mono text-slate-300 tabular-nums sm:px-2">
                            {row.played}
                          </td>
                          <td className="px-1.5 py-1.5 text-center font-mono text-slate-300 tabular-nums sm:px-2">
                            {row.won}
                          </td>
                          <td className="px-1.5 py-1.5 text-center font-mono text-slate-300 tabular-nums sm:px-2">
                            {row.drawn}
                          </td>
                          <td className="px-1.5 py-1.5 text-center font-mono text-slate-300 tabular-nums sm:px-2">
                            {row.lost}
                          </td>
                          <td
                            className={`px-1.5 py-1.5 text-center font-mono font-semibold tabular-nums sm:px-2 ${
                              gd > 0
                                ? 'text-emerald-400'
                                : gd < 0
                                ? 'text-rose-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {gd > 0 ? `+${gd}` : gd}
                          </td>
                          <td className="px-2 py-1.5 text-center font-mono text-xs font-extrabold text-white tabular-nums sm:px-2.5">
                            {row.points}
                          </td>
                          <td className="px-2 py-1.5 sm:px-2.5">
                            <div className="flex items-center gap-1">
                              {formList.length === 0 ? (
                                <span className="font-mono text-[10px] text-slate-600">—</span>
                              ) : (
                                formList.map((res, fIdx) => (
                                  <span
                                    key={fIdx}
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm font-mono text-[9px] font-bold ${
                                      res === 'W'
                                        ? 'bg-emerald-500/25 text-emerald-300'
                                        : res === 'D'
                                        ? 'bg-slate-600/50 text-slate-200'
                                        : 'bg-rose-500/25 text-rose-300'
                                    }`}
                                  >
                                    {formatFormLetter(res)}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {leagueZoneContext.legend.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-800/80 bg-[#0A1222]/80 px-3 py-2 text-[10.5px] text-slate-400">
                  {leagueZoneContext.legend.map((item) => (
                    <span key={item.label} className="flex items-center gap-1.5 whitespace-nowrap">
                      <span className={`inline-block h-2 w-2 rounded-sm ${item.dotClass}`} />
                      <span>{item.label}</span>
                    </span>
                  ))}
                </div>
              )}
              </>
            )}
          </section>
          </>
        )}

        {/* 2. RESULTS & FIXTURES (HASIL) */}
        {selectionKind === 'LEAGUE' && subTab === 'RESULTS' && (
          <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0E172A]">
            <div className="divide-y divide-slate-800/60">
              {leagueFixtures.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  {lang === 'id'
                    ? 'Belum ada jadwal pertandingan liga.'
                    : 'No fixtures available for this league.'}
                </div>
              ) : (
                leagueFixtures.slice(0, 140).map((f) => {
                  const h = career.clubs[f.homeClubId];
                  const a = career.clubs[f.awayClubId];
                  const isUserMatch =
                    f.homeClubId === career.userClubId || f.awayClubId === career.userClubId;
                  return (
                    <div
                      key={f.id}
                      className={`grid grid-cols-12 items-center gap-2 px-3 py-2 text-xs ${
                        isUserMatch ? 'bg-[#1d63dc]/15' : 'hover:bg-[#142038]/50'
                      }`}
                    >
                      <div className="col-span-2 truncate font-mono text-[10.5px] text-slate-400 tabular-nums">
                        {lang === 'id' ? `P${f.week}` : `W${f.week}`} · {formatShortDayMonth(f.date, lang)}
                      </div>
                      <button
                        type="button"
                        onClick={() => h && onInspectClub?.(h.id)}
                        className="col-span-4 flex min-w-0 items-center justify-end gap-1.5 text-right hover:text-[#38BDF8]"
                      >
                        <span className="truncate font-semibold text-slate-100">
                          {h?.name ?? f.homeClubId}
                        </span>
                        {h && (
                          <ClubBadge
                            shortName={h.shortName}
                            primaryColor={h.primaryColor}
                            secondaryColor={h.secondaryColor}
                            size={16}
                          />
                        )}
                      </button>
                      <div className="col-span-2 text-center font-mono text-xs font-extrabold tabular-nums">
                        {f.played ? (
                          <span className="rounded bg-[#0A1222] px-2 py-0.5 text-white">
                            {f.homeGoals} - {f.awayGoals}
                          </span>
                        ) : (
                          <span className="text-slate-500">vs</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => a && onInspectClub?.(a.id)}
                        className="col-span-4 flex min-w-0 items-center gap-1.5 text-left hover:text-[#38BDF8]"
                      >
                        {a && (
                          <ClubBadge
                            shortName={a.shortName}
                            primaryColor={a.primaryColor}
                            secondaryColor={a.secondaryColor}
                            size={16}
                          />
                        )}
                        <span className="truncate font-semibold text-slate-100">
                          {a?.name ?? f.awayClubId}
                        </span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* 3. TOP SCORERS / ASSISTS / CLEAN SHEETS LEADERBOARD TABLE */}
        {selectionKind === 'LEAGUE' &&
          (subTab === 'SCORERS' || subTab === 'ASSISTS' || subTab === 'CLEAN_SHEETS') && (() => {
            const list =
              subTab === 'SCORERS'
                ? topScorers
                : subTab === 'ASSISTS'
                ? topAssists
                : topCleanSheets;
            const statHeader =
              subTab === 'SCORERS'
                ? lang === 'id'
                  ? 'GOL'
                  : 'GOALS'
                : subTab === 'ASSISTS'
                ? lang === 'id'
                  ? 'ASIST'
                  : 'ASSISTS'
                : tr(lang, TEXT.football.cleanSheet);
            return (
              <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0E172A]">
                <div className="overflow-x-auto overscroll-x-contain">
                  <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-[#0A1222] font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <tr className="border-b border-slate-800">
                        <th className="w-10 px-2.5 py-1.5 text-center">#</th>
                        <th className="px-2.5 py-1.5">{lang === 'id' ? 'PEMAIN' : 'PLAYER'}</th>
                        <th className="px-2.5 py-1.5">{tr(lang, TEXT.dashboard.teamCol)}</th>
                        <th className="w-16 px-2 py-1.5 text-center">POS</th>
                        <th className="w-16 px-2 py-1.5 text-center">
                          {tr(lang, TEXT.dashboard.playedCol)}
                        </th>
                        <th className="w-20 px-2.5 py-1.5 text-center text-white whitespace-nowrap">
                          {statHeader}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {list.map((p, idx) => {
                        const c = p.clubId ? career.clubs[p.clubId] : null;
                        const isUserPlayer = p.clubId === career.userClubId;
                        const statVal =
                          subTab === 'SCORERS'
                            ? p.seasonStats.goals
                            : subTab === 'ASSISTS'
                            ? p.seasonStats.assists
                            : p.seasonStats.cleanSheets ?? 0;
                        return (
                          <tr
                            key={p.id}
                            className={`transition-colors ${
                              isUserPlayer ? 'bg-[#1d63dc]/20' : 'hover:bg-[#152238]/60'
                            }`}
                          >
                            <td className="px-2.5 py-1.5 text-center font-mono font-bold text-slate-400 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="px-2.5 py-1.5">
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(p)}
                                className="truncate font-display font-semibold text-white hover:text-[#38BDF8]"
                              >
                                {p.name}
                              </button>
                            </td>
                            <td className="px-2.5 py-1.5">
                              {c ? (
                                <button
                                  type="button"
                                  onClick={() => onInspectClub?.(c.id)}
                                  className="flex items-center gap-1.5 text-slate-300 hover:text-white"
                                >
                                  <ClubBadge
                                    shortName={c.shortName}
                                    primaryColor={c.primaryColor}
                                    secondaryColor={c.secondaryColor}
                                    size={16}
                                  />
                                  <span className="truncate">{c.name}</span>
                                </button>
                              ) : (
                                <span className="text-slate-500">—</span>
                              )}
                            </td>
                            <td className="px-2 py-1.5 text-center font-mono text-[11px] font-semibold text-[#38BDF8]">
                              {p.position}
                            </td>
                            <td className="px-2 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                              {p.seasonStats.apps}
                            </td>
                            <td className="px-2.5 py-1.5 text-center font-mono text-sm font-extrabold text-emerald-400 tabular-nums">
                              {statVal}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })()}

        {/* 4. AWARDS PANEL */}
        {selectionKind === 'LEAGUE' && subTab === 'AWARDS' && (
          <div>
            <CompetitionAwardsPanel
              career={career}
              lang={lang}
              competitionId={isGlobal ? viewedWorldLeagueId : userClub.tier}
              onInspectPlayer={onInspectPlayer}
              onReplaySeasonGala={onReplaySeasonGala}
            />
          </div>
        )}

        {/* 5. CUPS, CONTINENTAL & FIFA TOURNAMENTS */}
        {selectionKind === 'CUP' && (() => {
          const cup = career.cups?.[selectedCupId];
          if (!cup) {
            return (
              <div className="flex flex-1 items-center justify-center rounded-lg border border-slate-800 bg-[#0E172A] p-8 text-xs text-slate-400">
                {lang === 'id' ? 'Turnamen piala belum aktif.' : 'Cup tournament not active.'}
              </div>
            );
          }

          const resolveTeam = (teamId: string | null) => {
            if (!teamId) return null;
            if (cup.isNationalTeams && cup.nationalTeams?.[teamId]) {
              const nt = cup.nationalTeams[teamId];
              return {
                id: nt.id,
                name: nt.name,
                shortName: nt.shortName,
                primaryColor: nt.primaryColor,
                secondaryColor: nt.secondaryColor,
                isClub: false,
              };
            }
            const c = career.clubs[teamId];
            if (!c) return null;
            return {
              id: c.id,
              name: c.name,
              shortName: c.shortName,
              primaryColor: c.primaryColor,
              secondaryColor: c.secondaryColor,
              isClub: true,
            };
          };

          const champion = resolveTeam(cup.championClubId ?? null);
          const knockoutRounds = Array.from(
            new Set(
              cup.matches
                .filter((m) => m.round !== 'LEAGUE_PHASE' && m.round !== 'GROUP_STAGE')
                .map((m) => m.round),
            ),
          );

          const renderCompactStandingsTable = (
            title: string,
            rows: typeof cup.leaguePhaseStandings,
            zoneHighlight: (idx: number) => { badge: string; color: string } | null,
          ) => {
            const sorted = sortCupTableRows(rows ?? []);
            if (sorted.length === 0) return null;
            return (
              <div className="flex flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#0A1222]">
                <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5">
                  <span className="font-display text-xs font-bold text-[#38BDF8]">{title}</span>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {sorted.length}{' '}
                    {cup.isNationalTeams
                      ? lang === 'id'
                        ? 'Tim'
                        : 'Nations'
                      : lang === 'id'
                      ? 'Klub'
                      : 'Clubs'}
                  </span>
                </div>
                <div className="overflow-x-auto overscroll-x-contain">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="bg-[#070D1A] text-[10px] uppercase tracking-wider text-slate-400">
                      <tr className="border-b border-slate-800/80">
                        <th className="w-7 px-2 py-1.5 text-center">#</th>
                        <th className="px-2 py-1.5">{tr(lang, TEXT.dashboard.teamCol)}</th>
                        <th className="px-1.5 py-1.5 text-center">{tr(lang, TEXT.dashboard.playedCol)}</th>
                        <th className="px-1.5 py-1.5 text-center">{lang === 'id' ? 'M' : 'W'}</th>
                        <th className="px-1.5 py-1.5 text-center">{lang === 'id' ? 'S' : 'D'}</th>
                        <th className="px-1.5 py-1.5 text-center">{lang === 'id' ? 'K' : 'L'}</th>
                        <th className="px-1.5 py-1.5 text-center">{tr(lang, TEXT.dashboard.gdCol)}</th>
                        <th className="px-2 py-1.5 text-center text-white">{tr(lang, TEXT.dashboard.ptsCol)}</th>
                        <th className="px-2 py-1.5 text-right">{lang === 'id' ? 'Status' : 'Zone'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/50">
                      {sorted.map((row, idx) => {
                        const t = resolveTeam(row.clubId);
                        if (!t) return null;
                        const isUser = row.clubId === career.userClubId;
                        const gd = row.gf - row.ga;
                        const z = zoneHighlight(idx);
                        return (
                          <tr
                            key={row.clubId}
                            className={isUser ? 'bg-[#1d63dc]/22' : 'hover:bg-[#152238]/50'}
                          >
                            <td className="px-2 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="px-2 py-1.5">
                              <div className="flex items-center gap-1.5">
                                <ClubBadge
                                  shortName={t.shortName}
                                  primaryColor={t.primaryColor}
                                  secondaryColor={t.secondaryColor}
                                  size={16}
                                />
                                {t.isClub ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectClub?.(t.id)}
                                    className={`truncate font-semibold hover:text-[#38BDF8] ${
                                      isUser ? 'text-white' : 'text-slate-100'
                                    }`}
                                  >
                                    {t.name}
                                  </button>
                                ) : (
                                  <span className="truncate font-semibold text-slate-100">{t.name}</span>
                                )}
                              </div>
                            </td>
                            <td className="px-1.5 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                              {row.played}
                            </td>
                            <td className="px-1.5 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                              {row.won}
                            </td>
                            <td className="px-1.5 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                              {row.drawn}
                            </td>
                            <td className="px-1.5 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                              {row.lost}
                            </td>
                            <td
                              className={`px-1.5 py-1.5 text-center font-mono tabular-nums ${
                                gd > 0 ? 'text-emerald-400' : gd < 0 ? 'text-rose-400' : 'text-slate-400'
                              }`}
                            >
                              {gd > 0 ? `+${gd}` : gd}
                            </td>
                            <td className="px-2 py-1.5 text-center font-mono font-bold text-white tabular-nums">
                              {row.points}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono text-[10px] font-semibold">
                              {z ? <span className={z.color}>{z.badge}</span> : <span className="text-slate-600">—</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          };

          return (
            <section className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0E172A] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  <span className="font-display font-bold text-white">
                    {getCupDisplayName(cup.id, lang, career)}
                  </span>
                  {(cup.prizeMoneyByRound?.FINAL ?? 0) > 0 && (
                    <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                      · {lang === 'id' ? 'Hadiah:' : 'Prize:'}{' '}
                      {formatMoney(cup.prizeMoneyByRound?.FINAL ?? 0, lang)}
                    </span>
                  )}
                </div>
                {champion && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Award className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'id' ? 'Juara:' : 'Champion:'} {champion.name}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                {cup.format === 'SWISS_36' && cup.leaguePhaseStandings && cup.leaguePhaseStandings.length > 0 && (
                  renderCompactStandingsTable(
                    lang === 'id' ? 'Klasemen Fase Liga Swiss (36 Klub)' : 'Swiss League Phase (36 Clubs)',
                    cup.leaguePhaseStandings,
                    (idx) =>
                      idx < 8
                        ? { badge: 'R16', color: 'text-emerald-400' }
                        : idx < 24
                        ? { badge: 'PO', color: 'text-[#38BDF8]' }
                        : null,
                  )
                )}

                {cup.format === 'EAST_WEST_24' && cup.leaguePhaseStandings && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {renderCompactStandingsTable(
                      lang === 'id' ? 'Wilayah Timur (12 Klub)' : 'East Region (12 Clubs)',
                      cup.leaguePhaseStandings.filter((r) => r.regionKey === 'EAST'),
                      (idx) => (idx < 8 ? { badge: 'R16', color: 'text-emerald-400' } : null),
                    )}
                    {renderCompactStandingsTable(
                      lang === 'id' ? 'Wilayah Barat (12 Klub)' : 'West Region (12 Clubs)',
                      cup.leaguePhaseStandings.filter((r) => r.regionKey === 'WEST'),
                      (idx) => (idx < 8 ? { badge: 'R16', color: 'text-emerald-400' } : null),
                    )}
                  </div>
                )}

                {(cup.format === 'CWC_32' || cup.format === 'WORLD_CUP_48') && cup.groupStandings && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {Object.keys(cup.groupStandings)
                      .sort()
                      .map((gKey) => (
                        <div key={gKey}>
                          {renderCompactStandingsTable(
                            `${lang === 'id' ? 'Grup' : 'Group'} ${gKey}`,
                            cup.groupStandings?.[gKey],
                            (idx) =>
                              idx < 2
                                ? { badge: cup.format === 'WORLD_CUP_48' ? 'R32' : 'R16', color: 'text-emerald-400' }
                                : cup.format === 'WORLD_CUP_48' && idx === 2
                                ? { badge: '3RD', color: 'text-[#38BDF8]' }
                                : null,
                          )}
                        </div>
                      ))}
                  </div>
                )}

                {knockoutRounds.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {knockoutRounds.map((rKey) => {
                      const rMatches = cup.matches.filter((m) => m.round === rKey);
                      const rLabel = CUP_ROUND_LABELS[rKey]?.[lang] ?? rKey;
                      return (
                        <div key={rKey} className="flex flex-col rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
                          <div className="mb-2 border-b border-slate-800 pb-1 font-display text-xs font-bold text-[#38BDF8]">
                            {rLabel}
                          </div>
                          <div className="space-y-1.5">
                            {rMatches.map((m) => {
                              const h = resolveTeam(m.homeClubId);
                              const a = resolveTeam(m.awayClubId);
                              const isUser =
                                !cup.isNationalTeams &&
                                (m.homeClubId === career.userClubId || m.awayClubId === career.userClubId);
                              return (
                                <div
                                  key={m.id}
                                  className={`rounded border px-2 py-1.5 text-[11px] ${
                                    isUser
                                      ? 'border-[#1d63dc] bg-[#1d63dc]/15'
                                      : 'border-slate-800/80 bg-[#0E172A]'
                                  }`}
                                >
                                  <div className="mb-1 flex items-center justify-between font-mono text-[9.5px] text-slate-400 tabular-nums">
                                    <span>{formatShortDayMonth(m.date, lang)}</span>
                                    {(m.penHome !== undefined || m.penAway !== undefined) && (
                                      <span className="text-amber-400">
                                        PEN ({m.penHome}-{m.penAway})
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="truncate font-semibold text-slate-100">
                                      {h?.name ?? 'TBD'}
                                    </span>
                                    <span className="font-mono font-bold text-white tabular-nums">
                                      {m.played ? m.homeGoals : '—'}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex items-center justify-between gap-2">
                                    <span className="truncate font-semibold text-slate-100">
                                      {a?.name ?? 'TBD'}
                                    </span>
                                    <span className="font-mono font-bold text-white tabular-nums">
                                      {m.played ? m.awayGoals : '—'}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* 6. YOUTH U-19 LEAGUE */}
        {selectionKind === 'YOUTH' && (
          <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#0E172A]">
            {globalYouth ? (
              <>
                {nextGlobalYouthMatch && onTakeOverGlobalYouthMatch && (
                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#0A1222] px-4 py-2.5 text-xs">
                    <span className="truncate font-semibold text-slate-200">
                      {lang === 'id' ? globalYouth.nameId : globalYouth.nameEn} ·{' '}
                      {career.clubs[nextGlobalYouthMatch.homeClubId]?.shortName} U-19 vs{' '}
                      {career.clubs[nextGlobalYouthMatch.awayClubId]?.shortName} U-19
                    </span>
                    <button
                      type="button"
                      onClick={() => onTakeOverGlobalYouthMatch(nextGlobalYouthMatch)}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-[#1d63dc] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#256ee8] whitespace-nowrap"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      {lang === 'id' ? 'Pimpin 2D Live' : 'Manage 2D Live'}
                    </button>
                  </div>
                )}

                {youthSubTab === 'TABLE' && (
                  <div className="overflow-x-auto overscroll-x-contain">
                    <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10 bg-[#0A1222] font-display text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <tr className="border-b border-slate-800">
                          <th className="w-10 px-2.5 py-1.5 text-center">#</th>
                          <th className="px-2.5 py-1.5">{tr(lang, TEXT.dashboard.teamCol)}</th>
                          <th className="px-2 py-1.5 text-center">{tr(lang, TEXT.dashboard.playedCol)}</th>
                          <th className="px-2 py-1.5 text-center">{lang === 'id' ? 'M' : 'W'}</th>
                          <th className="px-2 py-1.5 text-center">{lang === 'id' ? 'S' : 'D'}</th>
                          <th className="px-2 py-1.5 text-center">{lang === 'id' ? 'K' : 'L'}</th>
                          <th className="px-2 py-1.5 text-center">{tr(lang, TEXT.dashboard.gdCol)}</th>
                          <th className="px-2.5 py-1.5 text-center text-white">{tr(lang, TEXT.dashboard.ptsCol)}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {sortedGlobalYouthStandings.map((row, idx) => {
                          const c = career.clubs[row.clubId];
                          const isUser = row.clubId === career.userClubId;
                          const gd = row.gf - row.ga;
                          return (
                            <tr
                              key={row.clubId}
                              className={isUser ? 'bg-[#1d63dc]/22' : 'hover:bg-[#152238]/60'}
                            >
                              <td className="px-2.5 py-1.5 text-center font-mono font-bold text-slate-300 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="px-2.5 py-1.5 font-display font-semibold text-white">
                                {c?.name ?? row.clubId} U-19
                              </td>
                              <td className="px-2 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                                {row.played}
                              </td>
                              <td className="px-2 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                                {row.won}
                              </td>
                              <td className="px-2 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                                {row.drawn}
                              </td>
                              <td className="px-2 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                                {row.lost}
                              </td>
                              <td className="px-2 py-1.5 text-center font-mono text-slate-300 tabular-nums">
                                {gd > 0 ? `+${gd}` : gd}
                              </td>
                              <td className="px-2.5 py-1.5 text-center font-mono font-extrabold text-white tabular-nums">
                                {row.points}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {youthSubTab === 'FIXTURES' && (
                  <div className="divide-y divide-slate-800/60 px-4">
                    {globalYouth.matches
                      .filter(
                        (m) => m.homeClubId === career.userClubId || m.awayClubId === career.userClubId,
                      )
                      .map((m) => {
                        const h = career.clubs[m.homeClubId];
                        const a = career.clubs[m.awayClubId];
                        return (
                          <div key={m.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {formatShortDayMonth(m.date, lang)} · {m.roundLabel}
                            </span>
                            <span className="font-semibold text-white">
                              {h?.shortName} U-19{' '}
                              <span className="mx-1.5 font-mono text-[#38BDF8] tabular-nums">
                                {m.played ? `${m.homeGoals} - ${m.awayGoals}` : 'vs'}
                              </span>{' '}
                              {a?.shortName} U-19
                            </span>
                            {!m.played && onTakeOverGlobalYouthMatch ? (
                              <button
                                type="button"
                                onClick={() => onTakeOverGlobalYouthMatch(m)}
                                className="rounded bg-[#1d63dc] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#256ee8]"
                              >
                                {lang === 'id' ? 'Pimpin' : 'Manage'}
                              </button>
                            ) : (
                              <span className="font-mono text-[10px] text-slate-500">
                                {m.played ? 'FT' : '—'}
                              </span>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}

                {youthSubTab === 'SCORERS' && (
                  <div className="divide-y divide-slate-800/60 px-4">
                    {youthTopScorers.map((p, idx) => {
                      const ys = p.youthSeasonStats;
                      return (
                        <div key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="w-5 font-mono text-slate-500 tabular-nums">{idx + 1}</span>
                            <button
                              type="button"
                              onClick={() => onInspectPlayer(p)}
                              className="truncate font-semibold text-white hover:text-[#38BDF8]"
                            >
                              {p.name}
                            </button>
                            <span className="truncate text-[11px] text-slate-400">
                              · {p.position} · {p.age}y
                            </span>
                          </div>
                          <span className="shrink-0 font-mono font-bold text-emerald-400 tabular-nums">
                            {ys?.goals ?? 0}G · {ys?.assists ?? 0}A
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 p-8 text-xs text-slate-400">
                <GraduationCap className="h-7 w-7 text-slate-600" />
                <span>
                  {lang === 'id'
                    ? 'Liga Akademi U-19 aktif pada mode karier dunia global.'
                    : 'U-19 Academy League is active in global world careers.'}
                </span>
                {onTakeOverYouthMatch && career.youthCompetitions?.epaU20 && (
                  <span className="text-[11px] text-slate-500">EPA U-20 active in background.</span>
                )}
              </div>
            )}
          </section>
        )}

        {/* 7. RIVALRIES */}
        {selectionKind === 'RIVALRIES' && (
          <div>
            <RivalryTrackerPanel
              career={career}
              lang={lang}
              onInspectClub={onInspectClub}
              onOpenMatchAnalytics={onOpenMatchAnalytics}
            />
          </div>
        )}
      </div>

      {/* Hidden usage guard for Shield icon / viewedNation so future builds stay clean */}
      <span className="sr-only">
        <Shield className="h-3 w-3" />
        {viewedNation.id}
      </span>
    </div>
  );
};
