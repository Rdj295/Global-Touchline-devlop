import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowLeftRight,
  BarChart3,
  Briefcase,
  CalendarDays,
  ChevronRight,
  Compass,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ActiveNavTab,
  Club,
  Language,
  Player,
} from '../../types/game';
import {
  ActionPriority,
  AssistantCoachInsightData,
  FinancialOverviewIntelligence,
  ManagerActionItem,
  MatchPreparationIntelligence,
  PlayerPerformanceIntelligence,
  RecentFormIntelligence,
  SquadIntelligenceSummary,
  TacticalIntelligenceSummary,
  TransferOfferIntelItem,
} from '../../engine/clubIntelligenceEngine';
import { formatMoney, formatShortDayMonth, formatWeeklyWage } from '../../i18n/translations';
import { ClubBadge } from '../ClubBadge';

const PRIORITY_STYLES: Record<ActionPriority, { border: string; badge: string; labelId: string; labelEn: string }> = {
  CRITICAL: {
    border: 'border-l-rose-500',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    labelId: 'Kritis',
    labelEn: 'Critical',
  },
  IMPORTANT: {
    border: 'border-l-amber-400',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    labelId: 'Penting',
    labelEn: 'Important',
  },
  INFO: {
    border: 'border-l-sky-400',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    labelId: 'Info',
    labelEn: 'Info',
  },
};

function FormDot({ result }: { result: 'W' | 'D' | 'L' }) {
  const cls =
    result === 'W'
      ? 'bg-emerald-500/90 text-slate-950'
      : result === 'L'
      ? 'bg-rose-500/90 text-white'
      : 'bg-slate-600 text-slate-100';
  return (
    <span
      className={`inline-flex h-5 w-5 items-center justify-center rounded font-mono text-[10px] font-extrabold ${cls}`}
    >
      {result}
    </span>
  );
}

/* ─── 1. CLUB OVERVIEW HEADER ─── */
export const ClubOverviewCard: React.FC<{
  club: Club;
  managerName: string;
  season: number;
  currentDate: string;
  leagueLabel: string;
  rank: number | null;
  points: number;
  squadIntel: SquadIntelligenceSummary;
  lang: Language;
  onInspectClub: (clubId: string) => void;
  onNavigate: (tab: ActiveNavTab) => void;
}> = ({
  club,
  managerName,
  season,
  currentDate,
  leagueLabel,
  rank,
  points,
  squadIntel,
  lang,
  onInspectClub,
  onNavigate,
}) => {
  const isId = lang === 'id';
  return (
    <section
      className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]"
      style={{ borderTop: `3px solid ${club.primaryColor || '#1d63dc'}` }}
    >
      <div className="flex flex-col gap-3 p-3.5 sm:p-4">
        {/* Top identity row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onInspectClub(club.id)}
            className="group flex min-w-0 items-center gap-3 text-left"
          >
            <div className="shrink-0">
              <ClubBadge
                shortName={club.shortName}
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                size={40}
              />
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-base font-extrabold text-white transition-colors group-hover:text-sky-300 sm:text-lg">
                {club.name}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                <span className="truncate">{managerName}</span>
                <span>·</span>
                <span className="font-mono text-slate-300">
                  {isId ? `Musim ${season}` : `Season ${season}`}
                </span>
                <span>·</span>
                <span className="font-mono">{formatShortDayMonth(currentDate, lang)}</span>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('competitions')}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0A1324] px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 transition-colors hover:border-sky-500/60 hover:text-white"
          >
            <Trophy className="h-3.5 w-3.5 shrink-0" />
            <span className="max-w-[140px] truncate">{leagueLabel}</span>
          </button>
        </div>

        {/* 6 compact status metrics */}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          <button
            type="button"
            onClick={() => onNavigate('competitions')}
            className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-2 text-left hover:border-slate-700"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {isId ? 'Posisi' : 'Rank'}
            </div>
            <div className="mt-0.5 font-mono text-sm font-extrabold text-white tabular-nums">
              {rank ? `#${rank}` : '—'}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('competitions')}
            className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-2 text-left hover:border-slate-700"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {isId ? 'Poin' : 'Points'}
            </div>
            <div className="mt-0.5 font-mono text-sm font-extrabold text-sky-300 tabular-nums">
              {points}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('finances')}
            className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-2 text-left hover:border-slate-700"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {isId ? 'Saldo' : 'Balance'}
            </div>
            <div
              className={`mt-0.5 truncate font-mono text-xs font-bold tabular-nums sm:text-[13px] ${
                club.finances.balance < 0 ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {formatMoney(club.finances.balance, lang, true)}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('board')}
            className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-2 text-left hover:border-slate-700"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {isId ? 'Dewan' : 'Board'}
            </div>
            <div
              className={`mt-0.5 font-mono text-sm font-extrabold tabular-nums ${
                club.boardConfidence < 45
                  ? 'text-rose-400'
                  : club.boardConfidence >= 70
                  ? 'text-emerald-400'
                  : 'text-amber-300'
              }`}
            >
              {Math.round(club.boardConfidence)}%
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('squad')}
            className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-2 text-left hover:border-slate-700"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {isId ? 'Moral' : 'Morale'}
            </div>
            <div className="mt-0.5 font-mono text-sm font-extrabold text-white tabular-nums">
              {squadIntel.avgMorale !== null ? `${squadIntel.avgMorale}%` : '—'}
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('medical')}
            className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-2 text-left hover:border-slate-700"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {isId ? 'Kondisi' : 'Fitness'}
            </div>
            <div
              className={`mt-0.5 font-mono text-sm font-extrabold tabular-nums ${
                squadIntel.avgCondition !== null && squadIntel.avgCondition < 78
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            >
              {squadIntel.avgCondition !== null ? `${squadIntel.avgCondition}%` : '—'}
            </div>
          </button>
        </div>
      </div>
    </section>
  );
};

/* ─── 2. NEXT MATCH & PREPARATION ─── */
export const NextMatchPrepCard: React.FC<{
  prep: MatchPreparationIntelligence | null;
  seasonOver: boolean;
  season: number;
  competitionLabel: string;
  userClub: Club;
  lang: Language;
  onLaunchMatch: () => void;
  onStartNextSeason: () => void;
  onInspectClub: (clubId: string) => void;
  onNavigate: (tab: ActiveNavTab) => void;
}> = ({
  prep,
  seasonOver,
  season,
  competitionLabel,
  userClub,
  lang,
  onLaunchMatch,
  onStartNextSeason,
  onInspectClub,
  onNavigate,
}) => {
  const isId = lang === 'id';

  if (seasonOver || !prep) {
    return (
      <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
        <div className="flex flex-col items-center justify-center gap-2 py-4 text-center">
          <Trophy className="h-7 w-7 text-amber-300" />
          <h3 className="font-display text-sm font-bold text-white">
            {isId ? `Musim ${season} Selesai` : `Season ${season} Complete`}
          </h3>
          <button
            type="button"
            onClick={onStartNextSeason}
            className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#1d63dc] px-4 py-2 text-xs font-bold text-white hover:bg-[#256ee8]"
          >
            <span>{isId ? 'Mulai Musim Baru' : 'Start New Season'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    );
  }

  const venueName = prep.isHome ? userClub.stadium : prep.homeClub.stadium;
  const matchStatus =
    prep.daysUntil === 0
      ? isId
        ? 'HARI PERTANDINGAN'
        : 'MATCHDAY TODAY'
      : isId
      ? `H-${prep.daysUntil}`
      : `In ${prep.daysUntil}d`;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
      {/* Blue Match Header */}
      <div
        className="flex flex-col gap-3 p-3.5 text-white sm:p-4"
        style={{
          background: `linear-gradient(135deg, #1d63dc 0%, #143f8f 100%)`,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-bold">
          <span className="uppercase tracking-wider text-sky-100">
            {isId ? 'Pertandingan Berikutnya' : 'Next Match'} · {competitionLabel}
          </span>
          <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[10px] text-white tabular-nums">
            {formatShortDayMonth(prep.fixture.date, lang)} · {matchStatus}
          </span>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1">
          <button
            type="button"
            onClick={() => onInspectClub(prep.homeClub.id)}
            className="flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:justify-end sm:text-right"
          >
            <span className="order-2 w-full truncate font-display text-xs font-extrabold text-white hover:underline sm:order-1 sm:w-auto sm:text-sm">
              {prep.homeClub.name}
            </span>
            <span className="order-1 shrink-0 sm:order-2">
              <ClubBadge
                shortName={prep.homeClub.shortName}
                primaryColor={prep.homeClub.primaryColor}
                secondaryColor={prep.homeClub.secondaryColor}
                size={34}
              />
            </span>
          </button>

          <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[11px] font-extrabold text-sky-100">
            VS
          </span>

          <button
            type="button"
            onClick={() => onInspectClub(prep.awayClub.id)}
            className="flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:justify-start sm:text-left"
          >
            <span className="shrink-0">
              <ClubBadge
                shortName={prep.awayClub.shortName}
                primaryColor={prep.awayClub.primaryColor}
                secondaryColor={prep.awayClub.secondaryColor}
                size={34}
              />
            </span>
            <span className="w-full truncate font-display text-xs font-extrabold text-white hover:underline sm:w-auto sm:text-sm">
              {prep.awayClub.name}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2 text-[11px] text-sky-100">
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {venueName} ({prep.isHome ? (isId ? 'Kandang' : 'Home') : isId ? 'Tandang' : 'Away'})
            </span>
          </span>
          <button
            type="button"
            onClick={onLaunchMatch}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-display text-[11px] font-extrabold text-[#0B1E47] shadow transition-colors hover:bg-sky-50"
          >
            <span>{isId ? 'Persiapan Laga' : 'Match Preparation'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Match Preparation Intelligence Grid */}
      <div className="grid grid-cols-1 gap-2.5 p-3.5 min-[520px]:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('medical')}
          className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 text-left transition-colors hover:border-slate-700"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
            <HeartPulse className="h-3.5 w-3.5 text-emerald-400" />
            <span>{isId ? 'Ketersediaan Skuad' : 'Availability'}</span>
          </div>
          <div className="mt-1 font-mono text-xs font-bold text-white tabular-nums">
            {prep.availableCount} {isId ? 'siap main' : 'available'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {prep.injuredPlayers.length} {isId ? 'cedera' : 'inj'} · {prep.suspendedPlayers.length}{' '}
            {isId ? 'skorsing' : 'susp'} · {prep.lowConditionPlayers.length}{' '}
            {isId ? 'lelah' : 'low fit'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tactics')}
          className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 text-left transition-colors hover:border-slate-700"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
            <Compass className="h-3.5 w-3.5 text-sky-400" />
            <span>{isId ? 'Persiapan Taktik' : 'Tactical Prep'}</span>
          </div>
          <div className="mt-1 font-mono text-xs font-bold text-white tabular-nums">
            {userClub.tactics.formation}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {prep.tacticalFamiliarity !== null
              ? isId
                ? `Pemahaman ${prep.tacticalFamiliarity}%`
                : `Familiarity ${prep.tacticalFamiliarity}%`
              : isId
              ? 'Data pemahaman belum tersedia'
              : 'Familiarity data unavailable'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onInspectClub(prep.opponent.id)}
          className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 text-left transition-colors hover:border-slate-700"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
            <span className="truncate">{isId ? 'Bentuk Lawan' : 'Opponent Form'}</span>
            {prep.opponentRank && (
              <span className="font-mono text-slate-300">#{prep.opponentRank}</span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-1">
            {prep.opponentForm.length > 0 ? (
              prep.opponentForm.map((r, i) => <FormDot key={i} result={r} />)
            ) : (
              <span className="text-[11px] text-slate-500">
                {isId ? 'Belum ada laga' : 'No matches yet'}
              </span>
            )}
          </div>
          <div className="mt-1 truncate text-[10.5px] text-slate-400">
            {isId ? prep.opponentAnalysisNoteId : prep.opponentAnalysisNoteEn}
          </div>
        </button>
      </div>
    </section>
  );
};

/* ─── 3. MANAGER ACTION CENTER ─── */
export const ManagerActionCenterCard: React.FC<{
  items: ManagerActionItem[];
  lang: Language;
  onAction: (item: ManagerActionItem) => void;
  onOpenAllInbox: () => void;
}> = ({ items, lang, onAction, onOpenAllInbox }) => {
  const isId = lang === 'id';
  const visible = items.slice(0, 3);
  const hiddenCount = Math.max(0, items.length - visible.length);

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E172A]">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
            {isId ? 'Pusat Keputusan Manajer' : 'Manager Action Center'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onOpenAllInbox}
          className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
        >
          {isId ? 'Kotak Masuk →' : 'Inbox →'}
        </button>
      </div>

      <div className="divide-y divide-slate-800/70">
        {visible.length === 0 ? (
          <div className="flex items-center gap-2 px-3.5 py-4 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              {isId
                ? 'Tidak ada tindakan mendesak yang memerlukan keputusan saat ini.'
                : 'No urgent managerial decisions required right now.'}
            </span>
          </div>
        ) : (
          visible.map((item) => {
            const pStyle = PRIORITY_STYLES[item.priority];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onAction(item)}
                className={`flex w-full items-start justify-between gap-2.5 border-l-2 ${pStyle.border} px-3.5 py-2.5 text-left transition-colors hover:bg-[#132038]`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase ${pStyle.badge}`}
                    >
                      {isId ? pStyle.labelId : pStyle.labelEn}
                    </span>
                    <span className="truncate text-[10.5px] font-semibold text-slate-400">
                      {item.entity}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs font-bold text-white">
                    {isId ? item.titleId : item.titleEn}
                  </div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-400">
                    {isId ? item.descriptionId : item.descriptionEn}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 pt-0.5">
                  <span className="font-mono text-[10px] text-slate-500">
                    {isId ? item.statusId : item.statusEn}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-sky-400">
                    {isId ? item.actionLabelId : item.actionLabelEn}
                    <ChevronRight className="h-3 w-3" />
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={onOpenAllInbox}
          className="w-full border-t border-slate-800 px-3.5 py-2 text-center text-[11px] font-semibold text-slate-400 hover:bg-[#132038] hover:text-white"
        >
          {isId
            ? `+${hiddenCount} pemberitahuan lain dikelompokkan di Kotak Masuk`
            : `+${hiddenCount} more items grouped in Inbox`}
        </button>
      )}
    </section>
  );
};

/* ─── 4. SQUAD INTELLIGENCE ─── */
export const SquadIntelligenceCard: React.FC<{
  intel: SquadIntelligenceSummary;
  lang: Language;
  onNavigate: (tab: ActiveNavTab) => void;
}> = ({ intel, lang, onNavigate }) => {
  const isId = lang === 'id';
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-sky-400" />
          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
            {isId ? 'Intelijen Skuad' : 'Squad Intelligence'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('squad')}
          className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
        >
          {isId ? 'Kelola →' : 'Manage →'}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
        <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-1.5 py-2">
          <div className="font-mono text-sm font-extrabold text-white tabular-nums">
            {intel.available}/{intel.total}
          </div>
          <div className="truncate text-[10px] text-slate-400">
            {isId ? 'Siap' : 'Ready'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-1.5 py-2">
          <div className="font-mono text-sm font-extrabold text-rose-400 tabular-nums">
            {intel.injured.length}
          </div>
          <div className="truncate text-[10px] text-slate-400">
            {isId ? 'Cedera' : 'Injured'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-1.5 py-2">
          <div className="font-mono text-sm font-extrabold text-amber-300 tabular-nums">
            {intel.lowCondition.length}
          </div>
          <div className="truncate text-[10px] text-slate-400">
            {isId ? 'Lelah' : '<75% Fit'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('squad')}
          className="rounded-lg border border-slate-800 bg-[#0A1222] px-1.5 py-2 transition-colors hover:border-amber-500/45 hover:bg-amber-500/10"
        >
          <div
            className={`font-mono text-sm font-extrabold tabular-nums ${
              intel.expiringContracts.length > 0 ? 'text-amber-300' : 'text-sky-300'
            }`}
          >
            {intel.expiringContracts.length}
          </div>
          <div className="truncate text-[10px] text-slate-400">
            {isId ? 'Kontrak' : 'Expiring'}
          </div>
        </button>
      </div>

      {/* Position Depth Bars */}
      <div className="mt-3 space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
          {isId ? 'Kedalaman Posisi (Tersedia / Ideal)' : 'Position Depth (Available / Ideal)'}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {intel.depth.map((row) => {
            const pct = Math.min(100, Math.round((row.available / row.minRecommended) * 100));
            const barColor =
              row.status === 'SHORT'
                ? 'bg-rose-500'
                : row.status === 'THIN'
                ? 'bg-amber-400'
                : 'bg-emerald-500';
            return (
              <div key={row.band} className="rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-bold text-slate-200">{row.band}</span>
                  <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                    {row.available}/{row.minRecommended}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {intel.suspended.length > 0 && (
        <div className="mt-2.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
          {isId ? 'Skorsing aktif:' : 'Suspended:'}{' '}
          {intel.suspended.map((p) => p.name).join(', ')}
        </div>
      )}
    </section>
  );
};

/* ─── 5. PLAYER PERFORMANCE (STRICT VALIDATION) ─── */
export const PlayerPerformanceCard: React.FC<{
  perf: PlayerPerformanceIntelligence;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
}> = ({ perf, lang, onInspectPlayer }) => {
  const isId = lang === 'id';
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 text-amber-400" />
          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
            {isId ? 'Performa Pemain' : 'Player Performance'}
          </h3>
        </div>
        {perf.hasMatchData && (
          <span className="font-mono text-[10px] text-slate-400">
            {isId ? 'Rating Laga Aktual' : 'Actual Match Rating'}
          </span>
        )}
      </div>

      {!perf.hasMatchData ? (
        <div className="mt-3 rounded-lg border border-slate-800 bg-[#0A1222] p-3 text-center">
          <div className="text-xs font-semibold text-slate-300">
            {isId ? 'Belum ada data performa pertandingan.' : 'No match performance data yet.'}
          </div>
          {perf.highestAbilityPlayer && (
            <button
              type="button"
              onClick={() => onInspectPlayer(perf.highestAbilityPlayer!)}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-sky-400 hover:underline"
            >
              <span>
                {isId ? 'Kemampuan tertinggi (OVR):' : 'Highest ability (OVR):'}{' '}
                <strong className="text-white">{perf.highestAbilityPlayer.name}</strong> (
                {perf.highestAbilityPlayer.ca})
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {perf.topPerformers.map((entry, idx) => (
            <button
              key={entry.player.id}
              type="button"
              onClick={() => onInspectPlayer(entry.player)}
              className="flex w-full items-center justify-between gap-2.5 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-2 text-left transition-colors hover:border-sky-500/50"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] font-bold text-slate-500">#{idx + 1}</span>
                  <span className="truncate text-xs font-bold text-white">
                    {entry.player.name}
                  </span>
                  <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-slate-300">
                    {entry.player.position}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-slate-400">
                  <span>OVR {entry.player.ca}</span>
                  <span>·</span>
                  <span>{entry.apps} {isId ? 'main' : 'apps'}</span>
                  <span>·</span>
                  <span>{entry.goals}G / {entry.assists}A</span>
                </div>
              </div>
              <div className="shrink-0 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-right">
                <div className="font-mono text-xs font-extrabold text-amber-300 tabular-nums">
                  {entry.avgRating.toFixed(2)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};

/* ─── 6. TACTICAL INTELLIGENCE ─── */
export const TacticalIntelligenceCard: React.FC<{
  tac: TacticalIntelligenceSummary;
  lang: Language;
  onNavigate: (tab: ActiveNavTab) => void;
}> = ({ tac, lang, onNavigate }) => {
  const isId = lang === 'id';
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
            {isId ? 'Intelijen Taktik' : 'Tactical Intelligence'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('tactics')}
          className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
        >
          {isId ? 'Atur Taktik →' : 'Tactics →'}
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono font-bold text-emerald-300">
          {tac.formation}
        </span>
        <span className="rounded border border-slate-700 bg-[#0A1222] px-2 py-0.5 font-semibold text-slate-200">
          {tac.mentality}
        </span>
        <span className="rounded border border-slate-700 bg-[#0A1222] px-2 py-0.5 text-slate-300">
          {isId ? tac.playingStyleLabelId : tac.playingStyleLabelEn}
        </span>
        {tac.familiarity !== null && (
          <span className="ml-auto font-mono text-[10.5px] text-sky-300 tabular-nums">
            {isId ? 'Pemahaman' : 'Fam.'} {tac.familiarity}%
          </span>
        )}
      </div>

      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-400">
            {isId ? 'Kekuatan Teridentifikasi' : 'Strengths'}
          </div>
          <ul className="mt-1 space-y-0.5 text-[11px] text-slate-300">
            {(isId ? tac.strengthsId : tac.strengthsEn).length > 0 ? (
              (isId ? tac.strengthsId : tac.strengthsEn).map((s, i) => (
                <li key={i}>• {s}</li>
              ))
            ) : (
              <li className="text-slate-500">
                {isId ? 'Profil atribut seimbang.' : 'Balanced attribute profile.'}
              </li>
            )}
          </ul>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-amber-400">
            {isId ? 'Area Perhatian' : 'Weaknesses'}
          </div>
          <ul className="mt-1 space-y-0.5 text-[11px] text-slate-300">
            {(isId ? tac.weaknessesId : tac.weaknessesEn).length > 0 ? (
              (isId ? tac.weaknessesId : tac.weaknessesEn).map((w, i) => (
                <li key={i}>• {w}</li>
              ))
            ) : (
              <li className="text-slate-500">
                {isId ? 'Belum ada kelemahan struktural mencolok.' : 'No critical structural weaknesses flagged.'}
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-slate-800/80 bg-[#070D1A] px-2.5 py-1.5 text-[11px] text-slate-400">
        <Activity className="h-3.5 w-3.5 shrink-0 text-sky-400" />
        <span>{isId ? tac.trendNoteId : tac.trendNoteEn}</span>
      </div>
    </section>
  );
};

/* ─── 7. RECENT FORM & UPCOMING ─── */
export const RecentFormCard: React.FC<{
  form: RecentFormIntelligence;
  lang: Language;
  onInspectClub: (clubId: string) => void;
  onOpenMatchAnalytics?: (matchId: string) => void;
}> = ({ form, lang, onInspectClub, onOpenMatchAnalytics }) => {
  const isId = lang === 'id';
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-sky-400" />
          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
            {isId ? 'Tren Performa Terbaru' : 'Recent Form'}
          </h3>
        </div>
        <div className="flex items-center gap-1">
          {form.sequence.length > 0 ? (
            form.sequence.map((r, i) => <FormDot key={i} result={r} />)
          ) : (
            <span className="text-[11px] text-slate-500">
              {isId ? 'Belum ada hasil' : 'No results yet'}
            </span>
          )}
        </div>
      </div>

      {form.results.length === 0 ? (
        <div className="mt-3 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-3 text-center text-xs text-slate-400">
          {isId
            ? 'Belum ada pertandingan yang dimainkan pada musim ini.'
            : 'No matches have been played yet this season.'}
        </div>
      ) : (
        <div className="mt-2.5 space-y-1.5">
          {form.results.map((r) => (
            <div
              key={r.fixtureId}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-1.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FormDot result={r.outcome} />
                <button
                  type="button"
                  onClick={() => onInspectClub(r.opponentId)}
                  className="truncate font-semibold text-slate-200 hover:text-sky-300"
                >
                  {r.isHome ? 'vs' : '@'} {r.opponent?.name ?? r.opponentId}
                </button>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono font-bold text-white tabular-nums">
                  {r.goalsFor}–{r.goalsAgainst}
                </span>
                {r.matchId && onOpenMatchAnalytics && (
                  <button
                    type="button"
                    onClick={() => onOpenMatchAnalytics(r.matchId!)}
                    className="text-sky-400 hover:text-sky-300"
                    title={isId ? 'Analisis Laga' : 'Match Analytics'}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between px-1 pt-1 font-mono text-[10.5px] text-slate-400">
            <span>
              {isId ? 'Gol cetak:' : 'GF:'}{' '}
              <strong className="text-emerald-400">{form.goalsFor}</strong>
            </span>
            <span>
              {isId ? 'Kebobolan:' : 'GA:'}{' '}
              <strong className="text-rose-400">{form.goalsAgainst}</strong>
            </span>
            <span>
              {isId ? 'Selisih ke puncak:' : 'Gap to 1st:'}{' '}
              <strong className="text-white">
                {form.gapToLeader !== null ? `${form.gapToLeader} pts` : '—'}
              </strong>
            </span>
          </div>
        </div>
      )}
    </section>
  );
};

/* ─── 8. TRANSFER INTELLIGENCE ─── */
export const TransferIntelligenceCard: React.FC<{
  offers: TransferOfferIntelItem[];
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onInspectClub: (clubId: string) => void;
  onNavigate: (tab: ActiveNavTab) => void;
}> = ({ offers, lang, onInspectPlayer, onInspectClub, onNavigate }) => {
  const isId = lang === 'id';
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-amber-400" />
          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
            {isId ? 'Intelijen Transfer' : 'Transfer Intelligence'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('transfers')}
          className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
        >
          {isId ? 'Bursa →' : 'Market →'}
        </button>
      </div>

      {offers.length === 0 ? (
        <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-3 text-center text-xs text-slate-400">
          {isId
            ? 'Tidak ada tawaran transfer masuk yang aktif saat ini.'
            : 'No active incoming transfer offers at the moment.'}
        </div>
      ) : (
        <div className="mt-2.5 space-y-2">
          {offers.slice(0, 3).map(({ offer, player, buyingClub, totalValue }) => (
            <div
              key={offer.id}
              className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onInspectPlayer(player)}
                    className="truncate text-xs font-bold text-white hover:text-sky-300"
                  >
                    {player.name}
                  </button>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    <button
                      type="button"
                      onClick={() => onInspectClub(buyingClub.id)}
                      className="font-semibold text-slate-300 hover:text-sky-300"
                    >
                      {buyingClub.name}
                    </button>{' '}
                    · {offer.dealType === 'LOAN' ? (isId ? 'Pinjaman' : 'Loan') : isId ? 'Permanen' : 'Permanent'}
                  </div>
                </div>
                <span className="shrink-0 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  {offer.status}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {formatMoney(totalValue, lang, true)}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('transfers')}
                  className="font-semibold text-sky-400 hover:text-sky-300"
                >
                  {isId ? 'Negosiasi →' : 'Negotiate →'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

/* ─── 9. FINANCIAL OVERVIEW ─── */
export const FinancialOverviewCard: React.FC<{
  fin: FinancialOverviewIntelligence;
  lang: Language;
  onNavigate: (tab: ActiveNavTab) => void;
}> = ({ fin, lang, onNavigate }) => {
  const isId = lang === 'id';
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
            {isId ? 'Ringkasan Keuangan' : 'Financial Overview'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('finances')}
          className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
        >
          {isId ? 'Keuangan →' : 'Finances →'}
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-2.5 py-2">
          <div className="text-[10px] text-slate-400">{isId ? 'Saldo Klub' : 'Club Balance'}</div>
          <div
            className={`mt-0.5 truncate font-mono text-xs font-extrabold tabular-nums ${
              fin.balance < 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {formatMoney(fin.balance, lang, true)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A1222] px-2.5 py-2">
          <div className="text-[10px] text-slate-400">
            {isId ? 'Anggaran Transfer' : 'Transfer Budget'}
          </div>
          <div className="mt-0.5 truncate font-mono text-xs font-extrabold text-white tabular-nums">
            {formatMoney(fin.transferBudget, lang, true)}
          </div>
        </div>
      </div>

      <div className="mt-2 rounded-lg border border-slate-800 bg-[#0A1222] px-2.5 py-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">{isId ? 'Beban Gaji / Minggu' : 'Weekly Wages'}</span>
          <span className="font-mono font-bold text-slate-200 tabular-nums">
            {formatWeeklyWage(fin.currentWeeklyWages, lang)} /{' '}
            {formatWeeklyWage(fin.wageBudgetWeekly, lang)}
          </span>
        </div>
        {fin.wageUtilizationPct !== null && (
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${
                fin.wageUtilizationPct > 100
                  ? 'bg-rose-500'
                  : fin.wageUtilizationPct >= 90
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, fin.wageUtilizationPct)}%` }}
            />
          </div>
        )}
      </div>

      {(isId ? fin.concernsId : fin.concernsEn).map((c, i) => (
        <div
          key={i}
          className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200"
        >
          {c}
        </div>
      ))}

      {fin.recentEntries.length > 0 && (
        <div className="mt-2.5 space-y-1 border-t border-slate-800/80 pt-2">
          {fin.recentEntries.slice(0, 3).map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate text-slate-400">
                {isId ? e.descriptionId : e.descriptionEn}
              </span>
              <span
                className={`shrink-0 font-mono font-semibold tabular-nums ${
                  e.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {e.amount >= 0 ? '+' : ''}
                {formatMoney(e.amount, lang, true)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

/* ─── 10. ASSISTANT COACH INSIGHT ─── */
export const AssistantCoachInsightCard: React.FC<{
  insight: AssistantCoachInsightData | null;
  lang: Language;
  onNavigate: (tab: ActiveNavTab) => void;
}> = ({ insight, lang, onNavigate }) => {
  const isId = lang === 'id';
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-sky-400" />
          <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
            {isId ? 'Wawasan Asisten Pelatih' : 'Assistant Coach Insight'}
          </h3>
        </div>
        {insight && (
          <span
            className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
              insight.confidence === 'HIGH'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : insight.confidence === 'MEDIUM'
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            {insight.confidence} · {insight.confidenceScore}%
          </span>
        )}
      </div>

      {!insight ? (
        <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#0A1222] px-3 py-3 text-xs text-slate-400">
          {isId
            ? 'Belum ada staf pelatih aktif untuk memberikan analisis.'
            : 'No active coaching staff available to provide analysis.'}
        </div>
      ) : (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Briefcase className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-semibold text-white">{insight.staff.name}</span>
            <span>·</span>
            <span className="truncate">{isId ? insight.roleLabelId : insight.roleLabelEn}</span>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-2.5 text-xs">
            <div className="font-semibold text-white">
              {isId ? insight.observationId : insight.observationEn}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {isId ? insight.evidenceId : insight.evidenceEn}
            </div>
            <div className="mt-2 border-t border-slate-800/80 pt-1.5 text-[11px] text-sky-300">
              <strong className="text-slate-300">
                {isId ? 'Saran: ' : 'Suggestion: '}
              </strong>
              {isId ? insight.recommendationId : insight.recommendationEn}
            </div>
            <div className="mt-1 text-[10.5px] text-amber-300/90">
              <strong className="text-slate-400">
                {isId ? 'Risiko: ' : 'Risk: '}
              </strong>
              {isId ? insight.riskId : insight.riskEn}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(insight.destination)}
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#152238] px-3 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-sky-500/60 hover:text-white"
          >
            <span>{isId ? 'Tinjau Modul Terkait' : 'Review Related Module'}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </section>
  );
};
