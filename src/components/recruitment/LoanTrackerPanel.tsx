import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  History,
  AlertTriangle,
} from 'lucide-react';
import { CareerState, Language, Player } from '../../types/game';
import { formatIDR } from '../../i18n/translations';
import {
  getUnifiedLoanTrackerEntries,
  getWonderkidTier,
} from '../../engine/recruitmentOverhaulEngine';
import { ClubBadge } from '../ClubBadge';

interface LoanTrackerPanelProps {
  career: CareerState;
  lang: Language;
  onInspectPlayer: (player: Player) => void;
  onRecallLoanPlayer?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onExtendLoanPlayer?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onActivateLoanBuyOption?: (loanId: string) => { ok: boolean; messageId: string; messageEn: string };
  onJumpToLoanCandidates?: () => void;
}

export const LoanTrackerPanel: React.FC<LoanTrackerPanelProps> = ({
  career,
  lang,
  onInspectPlayer,
  onRecallLoanPlayer,
  onExtendLoanPlayer,
  onActivateLoanBuyOption,
  onJumpToLoanCandidates,
}) => {
  const isId = lang === 'id';
  const [filterDir, setFilterDir] = useState<'ALL' | 'OUTGOING' | 'INCOMING'>('ALL');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const entries = useMemo(
    () => getUnifiedLoanTrackerEntries(career, career.userClubId),
    [career],
  );

  const filtered = useMemo(
    () =>
      filterDir === 'ALL' ? entries : entries.filter((e) => e.direction === filterDir),
    [entries, filterDir],
  );

  const outgoingCount = entries.filter((e) => e.direction === 'OUTGOING').length;
  const incomingCount = entries.filter((e) => e.direction === 'INCOMING').length;

  const groupedReports = useMemo(() => {
    const reports = career.academyLoanReports ?? [];
    const groups = new Map<number, typeof reports>();
    for (const r of reports) {
      const season = r.season ?? career.season;
      const list = groups.get(season) ?? [];
      list.push(r);
      groups.set(season, list);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0] - a[0]);
  }, [career.academyLoanReports, career.season]);

  return (
    <div className="space-y-3">
      {/* Header Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['ALL', `${isId ? 'Semua' : 'All'} (${entries.length})`],
              ['OUTGOING', `${isId ? 'Dipinjamkan' : 'Loaned Out'} (${outgoingCount})`],
              ['INCOMING', `${isId ? 'Pinjaman Masuk' : 'Loaned In'} (${incomingCount})`],
            ] as Array<['ALL' | 'OUTGOING' | 'INCOMING', string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterDir(key)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                filterDir === key
                  ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                  : 'border-slate-800 bg-[#0E172A] text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {groupedReports.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E172A] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <History className="h-3.5 w-3.5 text-sky-400" />
            {showHistory
              ? isId
                ? 'Sembunyikan Riwayat'
                : 'Hide History'
              : isId
              ? `Riwayat Laporan (${(career.academyLoanReports ?? []).length})`
              : `Report History (${(career.academyLoanReports ?? []).length})`}
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
            feedback.ok
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Active Loan Entries */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0E172A]/70 px-4 py-8 text-center">
          <ArrowLeftRight className="mx-auto h-7 w-7 text-slate-600" />
          <p className="mt-2 text-sm font-bold text-slate-300">
            {isId ? 'Belum ada pemain dalam daftar loan ini.' : 'No active loans match this filter.'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isId
              ? 'Kirim wonderkid untuk jam terbang atau cari pinjaman masuk di tab Pinjam Masuk.'
              : 'Send young talents out for minutes or browse incoming loan targets.'}
          </p>
          {onJumpToLoanCandidates && (
            <button
              type="button"
              onClick={onJumpToLoanCandidates}
              className="mt-3 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
            >
              {isId ? 'Lihat Kandidat Pinjaman' : 'Browse Loan Targets'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-2.5 md:grid-cols-2">
          {filtered.map((entry) => {
            const wk = getWonderkidTier(entry.player);
            return (
              <div
                key={entry.loan.id}
                className="rounded-xl border border-slate-800 bg-[#0E172A] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInspectPlayer(entry.player)}
                        className="truncate text-sm font-extrabold text-white hover:text-sky-300"
                      >
                        {entry.player.name}
                      </button>
                      <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                        {entry.player.position}
                      </span>
                      <span className="font-mono text-[10.5px] text-slate-400">
                        {entry.player.age}{isId ? 'th' : 'yo'}
                      </span>
                      {wk.tier !== 'NONE' && (
                        <span className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${wk.badgeClass}`}>
                          {isId ? wk.labelId : wk.labelEn}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                          entry.direction === 'OUTGOING'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {entry.direction === 'OUTGOING'
                          ? isId
                            ? 'Keluar'
                            : 'Out'
                          : isId
                          ? 'Masuk'
                          : 'In'}
                      </span>
                      {entry.counterpartyClub && (
                        <ClubBadge
                          shortName={entry.counterpartyClub.shortName}
                          primaryColor={entry.counterpartyClub.primaryColor}
                          secondaryColor={entry.counterpartyClub.secondaryColor}
                          clubId={entry.counterpartyClub.id}
                          clubName={entry.counterpartyClub.name}
                          size={16}
                        />
                      )}
                      <span className="truncate text-slate-300">
                        {entry.counterpartyClub?.name ?? (isId ? 'Klub Lain' : 'External Club')}
                      </span>
                      <span>•</span>
                      <span>{entry.leagueLabel}</span>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${entry.verdictClass}`}
                  >
                    {isId ? entry.verdictLabelId : entry.verdictLabelEn}
                  </span>
                </div>

                {/* Live Output Strip */}
                <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-lg border border-slate-800/80 bg-[#0A1222] p-2 text-center">
                  <div>
                    <div className="font-mono text-xs font-extrabold text-white tabular-nums">
                      {entry.apps}
                    </div>
                    <div className="text-[9.5px] text-slate-400">{isId ? 'Laga' : 'Apps'}</div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-extrabold text-white tabular-nums">
                      {entry.player.position === 'GK'
                        ? entry.cleanSheets
                        : `${entry.goals}/${entry.assists}`}
                    </div>
                    <div className="text-[9.5px] text-slate-400">
                      {entry.player.position === 'GK'
                        ? isId
                          ? 'CS'
                          : 'CS'
                        : 'G / A'}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-extrabold text-sky-300 tabular-nums">
                      {entry.avgRating.toFixed(2)}
                    </div>
                    <div className="text-[9.5px] text-slate-400">Rating</div>
                  </div>
                  <div>
                    <div
                      className={`inline-flex items-center gap-0.5 font-mono text-xs font-extrabold tabular-nums ${
                        entry.caGain > 0
                          ? 'text-emerald-300'
                          : entry.caGain < 0
                          ? 'text-rose-400'
                          : 'text-slate-300'
                      }`}
                    >
                      {entry.caGain > 0 && <TrendingUp className="h-3 w-3" />}
                      {entry.caGain > 0 ? '+' : ''}
                      {entry.caGain}
                    </div>
                    <div className="text-[9.5px] text-slate-400">Δ CA</div>
                  </div>
                </div>

                {/* Terms & Expiry Line */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400">
                  <span>
                    {isId ? 'Sampai akhir Musim' : 'Until end of Season'}{' '}
                    <strong className="font-mono text-slate-200">{entry.loan.endSeason}</strong>
                    {' • '}
                    {isId ? 'Gaji' : 'Wage'} {entry.loan.wageSplitPct}%
                  </span>
                  {entry.loan.optionToBuyFee > 0 && (
                    <span className="font-mono font-bold text-amber-300 tabular-nums">
                      {entry.loan.isMandatoryBuy
                        ? isId
                          ? 'Wajib Beli'
                          : 'Obligation'
                        : isId
                        ? 'Opsi Beli'
                        : 'Buy Option'}{' '}
                      {formatIDR(entry.loan.optionToBuyFee, lang)}
                    </span>
                  )}
                </div>

                {/* Controls */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-2.5">
                  {entry.direction === 'OUTGOING' && onRecallLoanPlayer && (
                    <button
                      type="button"
                      disabled={!entry.canRecall}
                      title={
                        entry.canRecall
                          ? undefined
                          : isId
                          ? entry.recallBlockedReasonId
                          : entry.recallBlockedReasonEn
                      }
                      onClick={() => {
                        const res = onRecallLoanPlayer(entry.loan.id);
                        setFeedback({ ok: res.ok, text: isId ? res.messageId : res.messageEn });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-amber-500/50 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {isId ? 'Panggil Balik' : 'Recall'}
                    </button>
                  )}

                  {entry.direction === 'OUTGOING' && onExtendLoanPlayer && (
                    <button
                      type="button"
                      disabled={!entry.canExtend}
                      onClick={() => {
                        const res = onExtendLoanPlayer(entry.loan.id);
                        setFeedback({ ok: res.ok, text: isId ? res.messageId : res.messageEn });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      {isId ? 'Perpanjang +1 Musim' : 'Extend +1 Season'}
                    </button>
                  )}

                  {entry.canBuyOption && onActivateLoanBuyOption && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = onActivateLoanBuyOption(entry.loan.id);
                        setFeedback({ ok: res.ok, text: isId ? res.messageId : res.messageEn });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      {isId ? 'Aktifkan Opsi Beli' : 'Trigger Buy Option'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Season-grouped Loan Report History */}
      {showHistory && groupedReports.length > 0 && (
        <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
            {isId ? 'Riwayat Laporan Loan per Musim' : 'Loan Report History by Season'}
          </div>
          {groupedReports.map(([season, list]) => (
            <div key={season} className="space-y-1.5">
              <div className="font-mono text-[10.5px] font-bold text-sky-300">
                {isId ? `Musim ${season}` : `Season ${season}`} ({list.length})
              </div>
              <div className="space-y-1">
                {list.slice(0, 12).map((rep) => (
                  <div
                    key={rep.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0E172A] px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="text-slate-200">{isId ? rep.summaryId : rep.summaryEn}</span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                      {rep.date}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
