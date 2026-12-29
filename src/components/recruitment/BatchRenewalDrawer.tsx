import React, { useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileSignature,
  Check,
  Sparkles,
} from 'lucide-react';
import { CareerState, Language, Player, SquadRole } from '../../types/game';
import { formatIDR } from '../../i18n/translations';
import {
  buildBatchRenewalDraft,
  RenewalPosture,
} from '../../engine/recruitmentOverhaulEngine';
import {
  ContractRenewalProposal,
  ContractRenewalResult,
} from '../../engine/playerProfileEngine';
import { ViewportModalPortal } from '../FMWidgets';

interface BatchRenewalDrawerProps {
  players: Player[];
  career: CareerState;
  lang: Language;
  onClose: () => void;
  onRenewContract: (playerId: string, offer: ContractRenewalProposal) => ContractRenewalResult;
}

const ROLE_LABELS: Record<SquadRole, { id: string; en: string }> = {
  StarPlayer: { id: 'Bintang', en: 'Star' },
  ImportantPlayer: { id: 'Penting', en: 'Important' },
  RegularStarter: { id: 'Starter', en: 'Regular' },
  SquadPlayer: { id: 'Rotasi', en: 'Squad' },
  ImpactSub: { id: 'Pelapis', en: 'Impact Sub' },
  Prospect: { id: 'Prospek', en: 'Prospect' },
};

export const BatchRenewalDrawer: React.FC<BatchRenewalDrawerProps> = ({
  players,
  career,
  lang,
  onClose,
  onRenewContract,
}) => {
  const isId = lang === 'id';
  const club = career.clubs[career.userClubId];
  const [posture, setPosture] = useState<RenewalPosture>('FAIR');
  const [globalYears, setGlobalYears] = useState<number>(3);
  const [overrides, setOverrides] = useState<Record<string, Partial<ContractRenewalProposal>>>({});
  const [results, setResults] = useState<Record<string, ContractRenewalResult> | null>(null);

  const currentTotalPayroll = useMemo(
    () =>
      Object.values(career.players)
        .filter((p) => p.clubId === club.id && !p.isTrialist)
        .reduce((s, p) => s + p.wageWeekly, 0),
    [career.players, club.id],
  );
  const wageBudget = club.finances.wageBudgetWeekly;
  const remainingHeadroom = wageBudget - currentTotalPayroll;

  const drafts = useMemo(() => {
    const map: Record<string, ContractRenewalProposal> = {};
    for (const p of players) {
      const base = buildBatchRenewalDraft(p, club, career, posture, globalYears);
      const ov = overrides[p.id];
      map[p.id] = {
        wageWeekly: ov?.wageWeekly ?? base.wageWeekly,
        contractYears: ov?.contractYears ?? base.contractYears,
        squadRole: ov?.squadRole ?? base.squadRole,
        releaseClause: ov?.releaseClause ?? base.releaseClause,
      };
    }
    return map;
  }, [players, club, career, posture, globalYears, overrides]);

  const totalWeeklyDelta = useMemo(
    () =>
      players.reduce((sum, p) => {
        const draft = drafts[p.id];
        return sum + ((draft?.wageWeekly ?? p.wageWeekly) - p.wageWeekly);
      }, 0),
    [players, drafts],
  );

  const projectedHeadroom = remainingHeadroom - totalWeeklyDelta;
  const overBudget = projectedHeadroom < 0;

  const handleApplyPreset = (nextPosture: RenewalPosture, nextYears: number) => {
    setPosture(nextPosture);
    setGlobalYears(nextYears);
    setOverrides({});
  };

  const handleSubmitBatch = () => {
    const batchOut: Record<string, ContractRenewalResult> = {};
    for (const p of players) {
      const draft = drafts[p.id];
      if (!draft) continue;
      batchOut[p.id] = onRenewContract(p.id, draft);
    }
    setResults(batchOut);
  };

  const handleAcceptCounter = (playerId: string, counter: ContractRenewalProposal) => {
    const res = onRenewContract(playerId, counter);
    setResults((prev) => (prev ? { ...prev, [playerId]: res } : { [playerId]: res }));
  };

  const acceptedCount = results
    ? Object.values(results).filter((r) => r.decision === 'ACCEPT').length
    : 0;
  const counterCount = results
    ? Object.values(results).filter((r) => r.decision === 'COUNTER').length
    : 0;
  const rejectedCount = results
    ? Object.values(results).filter((r) => r.decision === 'REJECT').length
    : 0;

  return (
    <ViewportModalPortal>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
        <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-700/80 bg-[#0B1222] shadow-2xl sm:rounded-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-500/35 bg-sky-500/15 text-sky-300">
                <FileSignature className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wide text-white sm:text-base">
                  {results
                    ? isId
                      ? 'Hasil Perpanjangan Massal'
                      : 'Batch Renewal Results'
                    : isId
                    ? `Perpanjang Kontrak Massal (${players.length})`
                    : `Batch Contract Renewal (${players.length})`}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {results
                    ? isId
                      ? `${acceptedCount} diterima • ${counterCount} kontra-tawaran • ${rejectedCount} ditolak`
                      : `${acceptedCount} accepted • ${counterCount} countered • ${rejectedCount} rejected`
                    : isId
                    ? 'Atur sikap penawaran global atau sesuaikan per pemain sebelum diajukan.'
                    : 'Set a global posture or tweak individual deals before submitting.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Preset Bar (Draft mode) */}
          {!results && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0E172A] px-4 py-2.5 sm:px-5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  {isId ? 'Sikap:' : 'Posture:'}
                </span>
                {(
                  [
                    ['CONSERVATIVE', isId ? 'Konservatif' : 'Conservative'],
                    ['FAIR', isId ? 'Adil' : 'Fair'],
                    ['GENEROUS', isId ? 'Dermawan' : 'Generous'],
                  ] as Array<[RenewalPosture, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleApplyPreset(key, globalYears)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      posture === key
                        ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                  {isId ? 'Durasi:' : 'Length:'}
                </span>
                {[1, 2, 3, 4, 5].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => handleApplyPreset(posture, yr)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] font-bold ${
                      globalYears === yr
                        ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {yr}{isId ? 'th' : 'y'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Body List */}
          <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3 sm:px-5">
            {players.map((p) => {
              const draft = drafts[p.id];
              const delta = (draft?.wageWeekly ?? p.wageWeekly) - p.wageWeekly;
              const res = results?.[p.id];
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3 ${
                    res?.decision === 'ACCEPT'
                      ? 'border-emerald-500/35 bg-emerald-500/8'
                      : res?.decision === 'COUNTER'
                      ? 'border-amber-500/35 bg-amber-500/8'
                      : res?.decision === 'REJECT'
                      ? 'border-rose-500/35 bg-rose-500/8'
                      : 'border-slate-800 bg-[#0E172A]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white">{p.name}</span>
                        <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                          {p.position}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {p.age}{isId ? 'th' : 'yo'} • CA {p.ca}
                        </span>
                        {p.contractYears <= 0 && (
                          <span className="rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-300">
                            BOSMAN
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                        {isId ? 'Saat ini:' : 'Current:'} {formatIDR(p.wageWeekly, lang)}/
                        {isId ? 'mgg' : 'wk'} • {p.contractYears} {isId ? 'thn' : 'yr'}
                      </div>
                    </div>

                    {res ? (
                      <div className="flex items-center gap-2">
                        {res.decision === 'ACCEPT' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {isId ? 'Diterima' : 'Accepted'}
                          </span>
                        )}
                        {res.decision === 'COUNTER' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] font-bold text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {isId ? 'Kontra' : 'Counter'}
                          </span>
                        )}
                        {res.decision === 'REJECT' && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-300">
                            <XCircle className="h-3.5 w-3.5" />
                            {isId ? 'Ditolak' : 'Rejected'}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div
                        className={`font-mono text-xs font-bold tabular-nums ${
                          delta > 0 ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {delta >= 0 ? '+' : ''}
                        {formatIDR(delta, lang)}/{isId ? 'mgg' : 'wk'}
                      </div>
                    )}
                  </div>

                  {!results && draft && (
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <label className="text-[10.5px] text-slate-400">
                        <span className="mb-1 block font-semibold uppercase tracking-wide">
                          {isId ? 'Gaji / Minggu' : 'Weekly Wage'}
                        </span>
                        <input
                          type="number"
                          step={500_000}
                          min={1_000_000}
                          value={draft.wageWeekly}
                          onChange={(e) => {
                            const val = Math.max(1_000_000, Number(e.target.value) || 0);
                            setOverrides((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], wageWeekly: val },
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 font-mono text-xs font-bold text-white tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      </label>

                      <label className="text-[10.5px] text-slate-400">
                        <span className="mb-1 block font-semibold uppercase tracking-wide">
                          {isId ? 'Durasi Kontrak' : 'Duration'}
                        </span>
                        <select
                          value={draft.contractYears}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setOverrides((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], contractYears: val },
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-xs font-bold text-white focus:border-sky-500 focus:outline-none"
                        >
                          {[1, 2, 3, 4, 5].map((y) => (
                            <option key={y} value={y}>
                              {y} {isId ? 'Tahun' : y === 1 ? 'Year' : 'Years'}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-[10.5px] text-slate-400">
                        <span className="mb-1 block font-semibold uppercase tracking-wide">
                          {isId ? 'Peran Skuad' : 'Squad Role'}
                        </span>
                        <select
                          value={draft.squadRole}
                          onChange={(e) => {
                            const val = e.target.value as SquadRole;
                            setOverrides((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], squadRole: val },
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1.5 text-xs font-bold text-white focus:border-sky-500 focus:outline-none"
                        >
                          {(Object.keys(ROLE_LABELS) as SquadRole[]).map((role) => (
                            <option key={role} value={role}>
                              {isId ? ROLE_LABELS[role].id : ROLE_LABELS[role].en}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  {res && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                      <span>{isId ? res.messageId : res.messageEn}</span>
                      {res.decision === 'COUNTER' && res.counterOffer && (
                        <button
                          type="button"
                          onClick={() => handleAcceptCounter(p.id, res.counterOffer!)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {isId ? 'Terima Kontra' : 'Accept Counter'} (
                          {formatIDR(res.counterOffer.wageWeekly, lang)}/{isId ? 'mgg' : 'wk'},{' '}
                          {res.counterOffer.contractYears}
                          {isId ? 'th' : 'y'})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Footer: Live Budget Impact */}
          <div className="border-t border-slate-800 bg-[#0E172A] px-4 py-3 sm:px-5">
            {!results ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                    <span className="text-slate-400">
                      {isId ? 'Perubahan Gaji/mgg:' : 'Weekly Delta:'}{' '}
                      <strong
                        className={`font-mono tabular-nums ${
                          totalWeeklyDelta > 0 ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {totalWeeklyDelta >= 0 ? '+' : ''}
                        {formatIDR(totalWeeklyDelta, lang)}
                      </strong>
                    </span>
                    <span className="text-slate-400">
                      {isId ? 'Sisa Ruang Gaji:' : 'Projected Headroom:'}{' '}
                      <strong
                        className={`font-mono tabular-nums ${
                          overBudget ? 'text-rose-400' : 'text-emerald-300'
                        }`}
                      >
                        {formatIDR(projectedHeadroom, lang)}
                      </strong>
                    </span>
                  </div>
                  {overBudget && (
                    <div className="mt-1 flex items-center gap-1 text-[10.5px] font-semibold text-rose-400">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {isId
                        ? 'Paket ini melebihi batas anggaran gaji mingguan klub!'
                        : 'This batch exceeds your weekly wage budget!'}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white"
                  >
                    {isId ? 'Batal' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitBatch}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-500"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isId ? `Ajukan ${players.length} Kontrak` : `Submit ${players.length} Offers`}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-500"
                >
                  {isId ? 'Selesai & Tutup' : 'Done & Close'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </ViewportModalPortal>
  );
};
