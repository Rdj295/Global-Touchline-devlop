import React from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Eye,
  Star,
  Scale,
  ArrowUpRight,
  Crosshair,
  Handshake,
} from 'lucide-react';
import { CareerState, Language, Player } from '../../types/game';
import { formatIDR } from '../../i18n/translations';
import {
  buildCompactScoutCard,
  getWonderkidTier,
} from '../../engine/recruitmentOverhaulEngine';
import { ClubBadge } from '../ClubBadge';

interface ScoutReportCardProps {
  player: Player;
  career: CareerState;
  lang: Language;
  isShortlisted: boolean;
  isCompared?: boolean;
  onInspect: (player: Player) => void;
  onToggleShortlist: (playerId: string) => void;
  onToggleCompare?: (playerId: string) => void;
  onScoutDeeper?: (playerId: string) => void;
  onStartNegotiation: (player: Player, dealType: 'PERMANENT' | 'LOAN') => void;
}

export const ScoutReportCard: React.FC<ScoutReportCardProps> = ({
  player,
  career,
  lang,
  isShortlisted,
  isCompared = false,
  onInspect,
  onToggleShortlist,
  onToggleCompare,
  onScoutDeeper,
  onStartNegotiation,
}) => {
  const isId = lang === 'id';
  const club = player.clubId ? career.clubs[player.clubId] : null;
  const card = buildCompactScoutCard(player, career);
  const wkTier = getWonderkidTier(player);
  const reasons = isId ? card.reasonsId : card.reasonsEn;
  const pros = isId ? card.prosId : card.prosEn;
  const cons = isId ? card.consId : card.consEn;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5 transition-colors hover:border-slate-700">
      {/* Header Row: Identity + Verdict Badge */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onInspect(player)}
              className="truncate text-left text-sm font-extrabold text-white hover:text-sky-300"
            >
              {player.name}
            </button>
            <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-200">
              {player.position}
            </span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {player.age} {isId ? 'th' : 'yo'}
            </span>
            {wkTier.tier !== 'NONE' && (
              <span className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${wkTier.badgeClass}`}>
                {isId ? wkTier.labelId : wkTier.labelEn}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
            {club ? (
              <>
                <ClubBadge
                  shortName={club.shortName}
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  clubId={club.id}
                  clubName={club.name}
                  size={16}
                />
                <span className="truncate">{club.name}</span>
                <span>•</span>
                <span className="font-mono tabular-nums">
                  {player.contractYears <= 0
                    ? isId
                      ? 'Habis'
                      : 'Expired'
                    : `${player.contractYears} ${isId ? 'thn' : 'yr'}`}
                </span>
              </>
            ) : (
              <span className="font-semibold text-emerald-300">
                {isId ? 'Agen Bebas (Gratis)' : 'Free Agent'}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <span
            className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${card.verdictBadgeClass}`}
          >
            {isId ? card.verdictLabelId : card.verdictLabelEn}
          </span>
          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
            {isId ? 'Skor' : 'Score'} <strong className="text-white">{card.recommendationScore}</strong>/100
          </span>
        </div>
      </div>

      {/* Confidence Bar + Key Ability / Fit Strip */}
      <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-800/90 bg-[#0A1222] p-2.5 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-semibold uppercase tracking-wide text-slate-400">
              {isId ? 'Keyakinan' : 'Confidence'}
            </span>
            <span className="font-mono font-bold text-white tabular-nums">
              {card.confidencePct}%
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${card.confidenceBarClass}`}
              style={{ width: `${card.confidencePct}%` }}
            />
          </div>
          <div className="mt-0.5 text-[9.5px] text-slate-400">
            {isId ? card.confidenceLabelId : card.confidenceLabelEn}
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            CA / PA
          </div>
          <div className="mt-0.5 font-mono text-xs font-extrabold text-white tabular-nums">
            {card.caDisplay} <span className="text-slate-500">/</span>{' '}
            <span className="text-sky-300">{card.paDisplay}</span>
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {isId ? 'Cocok Taktik' : 'Tactical Fit'}
          </div>
          <div className="mt-0.5 font-mono text-xs font-extrabold text-emerald-300 tabular-nums">
            {card.tacticalFitPct}%
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {isId ? 'Est. Biaya' : 'Est. Fee'}
          </div>
          <div className="mt-0.5 truncate font-mono text-xs font-bold text-amber-200 tabular-nums">
            {player.clubId ? formatIDR(card.estimatedFee, lang) : isId ? 'Gratis' : 'Free'}
          </div>
          <div className="truncate font-mono text-[9.5px] text-slate-400 tabular-nums">
            {formatIDR(card.estimatedWageWeekly, lang)}/{isId ? 'mgg' : 'wk'}
          </div>
        </div>
      </div>

      {/* Concise Buy Reasons */}
      {reasons.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {reasons.map((r, i) => (
            <span
              key={i}
              className="rounded border border-slate-700/70 bg-slate-900/70 px-2 py-0.5 text-[10.5px] text-slate-300"
            >
              {r}
            </span>
          ))}
        </div>
      )}

      {/* Compact 3 Pros / 2 Cons */}
      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          {pros.map((txt, idx) => (
            <div key={idx} className="flex items-start gap-1.5 text-[11px] text-emerald-200/90">
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
              <span>{txt}</span>
            </div>
          ))}
        </div>
        {cons.length > 0 && (
          <div className="space-y-1">
            {cons.map((txt, idx) => (
              <div key={idx} className="flex items-start gap-1.5 text-[11px] text-rose-200/90">
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                <span>{txt}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action Bar */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-2.5">
        <button
          type="button"
          onClick={() =>
            onStartNegotiation(player, card.recommendedAction === 'LOAN' ? 'LOAN' : 'PERMANENT')
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
        >
          <Handshake className="h-3.5 w-3.5" />
          {card.recommendedAction === 'LOAN'
            ? isId
              ? 'Coba Pinjam'
              : 'Loan Bid'
            : player.clubId
            ? isId
              ? 'Ajukan Tawaran'
              : 'Make Bid'
            : isId
            ? 'Tawar Kontrak'
            : 'Offer Contract'}
        </button>

        {onScoutDeeper && card.confidencePct < 95 && (
          <button
            type="button"
            onClick={() => onScoutDeeper(player.id)}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20"
          >
            <Crosshair className="h-3.5 w-3.5" />
            {isId ? 'Dalami Scout' : 'Scout Deeper'}
          </button>
        )}

        <button
          type="button"
          onClick={() => onToggleShortlist(player.id)}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
            isShortlisted
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
              : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500 hover:text-white'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-amber-400 text-amber-400' : ''}`} />
          {isShortlisted ? (isId ? 'Dipantau' : 'Shortlisted') : isId ? 'Pantau' : 'Shortlist'}
        </button>

        {onToggleCompare && (
          <button
            type="button"
            onClick={() => onToggleCompare(player.id)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
              isCompared
                ? 'border-violet-400/50 bg-violet-500/18 text-violet-200'
                : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            {isId ? 'Banding' : 'Compare'}
          </button>
        )}

        <button
          type="button"
          onClick={() => onInspect(player)}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
        >
          <Eye className="h-3.5 w-3.5" />
          {isId ? 'Profil' : 'Profile'}
          <ArrowUpRight className="h-3 w-3 opacity-60" />
        </button>
      </div>
    </div>
  );
};
