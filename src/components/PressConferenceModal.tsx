import React, { useMemo, useState } from 'react';
import {
  Mic,
  X,
  CheckCircle2,
  MessageSquareQuote,
  UserCheck,
  Users,
  Shield,
  Flame,
} from 'lucide-react';
import {
  CareerState,
  Language,
  PressAnswerOption,
  PressConferenceSession,
  PressContext,
  PressTone,
} from '../types/game';
import { resolveAssistantPressDelegation } from '../engine/pressNewsEngine';
import { buildContextualFanReaction } from '../engine/matchdayInsightEngine';
import { FM_ATMOSPHERE_BANNERS, STUDIO_OVERLAY_GRADIENT } from '../data/visualAssets';

export interface PressCompletionPayload {
  sessionId: string;
  context: PressContext;
  totalMoraleDelta: number;
  totalBoardDelta: number;
  playerMoraleDelta: number;
  playerTrustDelta: number;
  focusPlayerId?: string;
  rivalClubId?: string;
  rivalPressureDelta: number;
  topicKeys: string[];
  delegatedToAssistant?: boolean;
  walkedOut?: boolean;
  headlineId: string;
  headlineEn: string;
  summaryId: string;
  summaryEn: string;
  bodyId: string;
  bodyEn: string;
}

interface PressConferenceModalProps {
  session: PressConferenceSession;
  career: CareerState;
  clubName: string;
  lang: Language;
  onClose: () => void;
  onComplete: (result: PressCompletionPayload) => void;
}

const TONE_LABELS: Record<PressTone, { id: string; en: string; color: string }> = {
  Calm: { id: 'Tenang (Calm)', en: 'Calm', color: 'text-sky-300' },
  Assertive: { id: 'Tegas (Assertive)', en: 'Assertive', color: 'text-emerald-400' },
  MindGames: { id: 'Psywar (Mind Games)', en: 'Mind Games', color: 'text-amber-300' },
  Passionate: { id: 'Tegas', en: 'Assertive', color: 'text-emerald-400' },
  Cautious: { id: 'Tenang', en: 'Calm', color: 'text-sky-300' },
  PlayerSpotlight: { id: 'Tegas', en: 'Assertive', color: 'text-emerald-400' },
  NoComment: { id: 'Tenang', en: 'Calm', color: 'text-slate-300' },
};

const CONTEXT_LABELS: Record<PressContext, { id: string; en: string }> = {
  PRE_MATCH: { id: 'Konferensi Pers Pra-Laga', en: 'Pre-Match Press Conference' },
  POST_MATCH: { id: 'Konferensi Pers Pasca-Laga', en: 'Post-Match Press Conference' },
  DERBY: { id: 'Konferensi Pers Derby', en: 'Derby Press Briefing' },
  CRISIS_OR_STREAK: { id: 'Konferensi Pers Khusus', en: 'Media Briefing' },
  TRANSFER_SAGA: { id: 'Sesi Media Bursa Transfer', en: 'Transfer Media Briefing' },
};

export const PressConferenceModal: React.FC<PressConferenceModalProps> = ({
  session,
  career,
  clubName,
  lang,
  onClose,
  onComplete,
}) => {
  const questions = useMemo(() => session.questions.slice(0, 3), [session.questions]);
  const [stepIdx, setStepIdx] = useState(0);
  const [picked, setPicked] = useState<PressAnswerOption[]>([]);
  const [delegatedResult, setDelegatedResult] = useState<ReturnType<
    typeof resolveAssistantPressDelegation
  > | null>(null);

  const assistantStaff = useMemo(
    () =>
      Object.values(career.staff).find(
        (s) => s.clubId === career.userClubId && s.role === 'AssistantManager',
      ) ?? null,
    [career.staff, career.userClubId],
  );

  const currentQ = questions[stepIdx];
  const isFinished = Boolean(delegatedResult || stepIdx >= questions.length);

  const totals = useMemo(() => {
    if (delegatedResult) {
      return {
        morale: delegatedResult.moraleDelta,
        board: delegatedResult.boardDelta,
        playerMorale: 0,
        playerTrust: 0,
        rivalPressure: 0,
      };
    }
    return picked.reduce(
      (acc, a) => ({
        morale: acc.morale + a.moraleDelta,
        board: acc.board + a.boardDelta,
        playerMorale: acc.playerMorale + (a.playerMoraleDelta ?? 0),
        playerTrust: acc.playerTrust + (a.playerTrustDelta ?? 0),
        rivalPressure: acc.rivalPressure + (a.rivalPressureDelta ?? 0),
      }),
      { morale: 0, board: 0, playerMorale: 0, playerTrust: 0, rivalPressure: 0 },
    );
  }, [picked, delegatedResult]);

  const fanReaction = useMemo(
    () =>
      buildContextualFanReaction({
        clubName,
        context: session.context,
        moraleDelta: totals.morale,
        boardDelta: totals.board,
        rivalPressure: totals.rivalPressure,
        delegated: Boolean(delegatedResult),
      }),
    [clubName, session.context, totals, delegatedResult],
  );

  const handleChoose = (opt: PressAnswerOption) => {
    setPicked((prev) => [...prev, opt]);
    setStepIdx((prev) => prev + 1);
  };

  const handleDelegateAssistant = () => {
    setDelegatedResult(resolveAssistantPressDelegation(career, session));
  };

  const handleFinish = () => {
    const topicKeys = questions
      .map((q) => q.topicKey)
      .filter((k): k is string => Boolean(k));

    if (delegatedResult) {
      onComplete({
        sessionId: session.id,
        context: session.context,
        totalMoraleDelta: delegatedResult.moraleDelta,
        totalBoardDelta: delegatedResult.boardDelta,
        playerMoraleDelta: 0,
        playerTrustDelta: 0,
        focusPlayerId: session.relatedPlayerId,
        rivalClubId: session.relatedClubId,
        rivalPressureDelta: 0,
        topicKeys,
        delegatedToAssistant: true,
        headlineId: delegatedResult.headlineId,
        headlineEn: delegatedResult.headlineEn,
        summaryId: delegatedResult.summaryId,
        summaryEn: delegatedResult.summaryEn,
        bodyId: delegatedResult.bodyId,
        bodyEn: delegatedResult.bodyEn,
      });
      onClose();
      return;
    }

    const headlineOpt = picked[0] ?? questions[0]?.options[0];
    onComplete({
      sessionId: session.id,
      context: session.context,
      totalMoraleDelta: totals.morale,
      totalBoardDelta: totals.board,
      playerMoraleDelta: totals.playerMorale,
      playerTrustDelta: totals.playerTrust,
      focusPlayerId: session.relatedPlayerId,
      rivalClubId: session.relatedClubId,
      rivalPressureDelta: totals.rivalPressure,
      topicKeys,
      headlineId: headlineOpt?.quoteId ?? `Konferensi Pers ${clubName}`,
      headlineEn: headlineOpt?.quoteEn ?? `${clubName} Press Briefing`,
      summaryId: picked.map((p) => p.quoteId).slice(0, 2).join(' · '),
      summaryEn: picked.map((p) => p.quoteEn).slice(0, 2).join(' · '),
      bodyId: picked.map((p) => `“${p.textId}”`).join('\n\n'),
      bodyEn: picked.map((p) => `“${p.textEn}”`).join('\n\n'),
    });
    onClose();
  };

  const ctxLabel = CONTEXT_LABELS[session.context];

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/80 p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border border-slate-800 bg-[#0E172A] shadow-2xl sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Press Room Backdrop */}
        <div className="relative flex shrink-0 items-center justify-between gap-2.5 overflow-hidden border-b border-slate-800 bg-[#0A1222] px-3 py-2.5 sm:px-5 sm:py-3.5">
          <img
            src={FM_ATMOSPHERE_BANNERS.pressConference}
            alt=""
            aria-hidden="true"
            loading="lazy"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: STUDIO_OVERLAY_GRADIENT }}
          />
          <div className="relative z-10 min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Mic className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span className="truncate font-medium text-emerald-400">
                {lang === 'id' ? ctxLabel.id : ctxLabel.en}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {Math.min(stepIdx + 1, questions.length)}/{questions.length}
              </span>
            </div>
            <h2 className="mt-0.5 truncate font-display text-sm font-bold text-white sm:text-base">
              {lang === 'id' ? session.titleId : session.titleEn}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-8 sm:p-5">
          {!isFinished && currentQ ? (
            <div className="space-y-4">
              {/* Journalist Question */}
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <MessageSquareQuote className="h-4 w-4 text-sky-400 shrink-0" />
                  <span className="font-semibold text-slate-200">{currentQ.journalist}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentQ.outlet}</span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-white sm:text-base">
                  “{lang === 'id' ? currentQ.questionId : currentQ.questionEn}”
                </p>
              </div>

              {/* 3 Focused Tone Choices: Calm / Assertive / Mind Games */}
              <div className="space-y-2">
                {currentQ.options.slice(0, 3).map((opt) => {
                  const toneMeta = TONE_LABELS[opt.tone] ?? TONE_LABELS.Calm;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleChoose(opt)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0A1222] px-4 py-3 text-left transition-colors hover:border-emerald-500/60 hover:bg-[#152238]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className={`font-semibold ${toneMeta.color}`}>
                          {lang === 'id' ? toneMeta.id : toneMeta.en}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] tabular-nums">
                          {opt.moraleDelta !== 0 && (
                            <span
                              className={`rounded border px-1.5 py-0.5 ${
                                opt.moraleDelta > 0
                                  ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                                  : 'border-rose-500/35 bg-rose-500/12 text-rose-300'
                              }`}
                            >
                              {lang === 'id' ? 'Moral' : 'Morale'}{' '}
                              {opt.moraleDelta > 0 ? `+${opt.moraleDelta}` : opt.moraleDelta}
                            </span>
                          )}
                          {opt.boardDelta !== 0 && (
                            <span
                              className={`rounded border px-1.5 py-0.5 ${
                                opt.boardDelta > 0
                                  ? 'border-sky-500/35 bg-sky-500/12 text-sky-300'
                                  : 'border-rose-500/35 bg-rose-500/12 text-rose-300'
                              }`}
                            >
                              {lang === 'id' ? 'Dewan' : 'Board'}{' '}
                              {opt.boardDelta > 0 ? `+${opt.boardDelta}` : opt.boardDelta}
                            </span>
                          )}
                          {opt.rivalPressureDelta && opt.rivalPressureDelta > 0 ? (
                            <span className="rounded border border-amber-500/35 bg-amber-500/12 px-1.5 py-0.5 text-amber-300">
                              {lang === 'id' ? 'Psywar' : 'Pressure'} +{opt.rivalPressureDelta}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200 sm:text-sm">
                        “{lang === 'id' ? opt.textId : opt.textEn}”
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Quick Delegate to Assistant */}
              <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-slate-400">
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-emerald-400" />
                    {totals.morale >= 0 ? `+${totals.morale}` : totals.morale}
                  </span>
                  <span className="flex items-center gap-1">
                    <Shield className="h-3.5 w-3.5 text-sky-400" />
                    {totals.board >= 0 ? `+${totals.board}` : totals.board}
                  </span>
                  {totals.rivalPressure > 0 && (
                    <span className="flex items-center gap-1 text-amber-300">
                      <Flame className="h-3.5 w-3.5" />+{totals.rivalPressure}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDelegateAssistant}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white whitespace-nowrap"
                >
                  <UserCheck className="h-3.5 w-3.5 text-sky-400" />
                  {lang === 'id'
                    ? `Kirim Asisten${assistantStaff ? ` (${assistantStaff.name.split(' ')[0]})` : ''}`
                    : `Send Assistant${assistantStaff ? ` (${assistantStaff.name.split(' ')[0]})` : ''}`}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5 py-2">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-400" />
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {delegatedResult
                      ? lang === 'id'
                        ? `Ditangani Asisten: ${delegatedResult.assistantName}`
                        : `Handled by Assistant: ${delegatedResult.assistantName}`
                      : lang === 'id'
                      ? 'Konferensi Pers Selesai'
                      : 'Press Conference Complete'}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {delegatedResult
                      ? lang === 'id'
                        ? delegatedResult.summaryId
                        : delegatedResult.summaryEn
                      : lang === 'id'
                      ? 'Pernyataan Anda telah dicatat media dan langsung berdampak pada moral skuad serta tekanan lawan.'
                      : 'Your statements are on the record and immediately apply to squad morale and opponent pressure.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 divide-x divide-slate-800 rounded-lg border border-slate-800 bg-[#0A1222]">
                <div className="p-3">
                  <div className="text-[11px] text-slate-400">
                    {lang === 'id' ? 'Moral Skuad' : 'Squad Morale'}
                  </div>
                  <div
                    className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                      totals.morale >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {totals.morale >= 0 ? `+${totals.morale}` : totals.morale}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-slate-400">
                    {lang === 'id' ? 'Kepercayaan Dewan' : 'Board Trust'}
                  </div>
                  <div
                    className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                      totals.board >= 0 ? 'text-sky-400' : 'text-rose-400'
                    }`}
                  >
                    {totals.board >= 0 ? `+${totals.board}` : totals.board}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-slate-400">
                    {lang === 'id' ? 'Tekanan Lawan' : 'Opponent Pressure'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-300">
                    {totals.rivalPressure > 0 ? `+${totals.rivalPressure}` : '0'}
                  </div>
                </div>
              </div>

              {/* Contextual Fan & Media Reaction Storyline Card */}
              <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    <MessageSquareQuote className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{lang === 'id' ? 'Reaksi Media & Suporter' : 'Fan & Media Reaction'}</span>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${fanReaction.moodBadgeClass}`}
                  >
                    {lang === 'id' ? fanReaction.moodLabelId : fanReaction.moodLabelEn}
                  </span>
                </div>
                <p className="text-xs font-semibold text-white">
                  {lang === 'id' ? fanReaction.headlineId : fanReaction.headlineEn}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {fanReaction.fanTweets.map((tw) => (
                    <div
                      key={tw.handle}
                      className="rounded-lg border border-slate-800/80 bg-[#0E172A] px-2.5 py-2 text-[11px]"
                    >
                      <div className="font-mono text-[10px] font-bold text-sky-400">
                        {tw.handle}
                      </div>
                      <p className="mt-1 leading-snug text-slate-200">
                        “{lang === 'id' ? tw.textId : tw.textEn}”
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleFinish}
                  className="min-h-[40px] rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  {lang === 'id' ? 'Selesai & Kembali' : 'Publish & Continue'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
