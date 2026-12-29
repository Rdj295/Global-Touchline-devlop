import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  MessageSquare,
  Newspaper,
  Quote,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import {
  buildEnrichedMediaFeed,
  EnrichedMediaStory,
  MEDIA_CHANNELS,
} from '../../data/mediaChannels';
import { formatShortDayMonth } from '../../i18n/translations';
import type { CareerState, Language, NewsCategory, Player } from '../../types/game';

interface LiveMediaFeedProps {
  career: CareerState;
  lang: Language;
  initialStoryId?: string | null;
  onClearInitialStory?: () => void;
  onInspectPlayer?: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
}

type MediaCatFilter =
  | 'ALL'
  | 'TRANSFER'
  | 'TACTICS'
  | 'MATCH'
  | 'PRESS'
  | 'ASIA';

function matchesCategoryFilter(cat: NewsCategory, filter: MediaCatFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'TRANSFER') return cat === 'TRANSFER_RUMOR';
  if (filter === 'TACTICS') return cat === 'MATCH_TACTICS' || cat === 'DISCIPLINE';
  if (filter === 'MATCH') return cat === 'BIG_MATCH' || cat === 'LEAGUE_HEADLINE' || cat === 'FIFA_BREAK';
  if (filter === 'PRESS') return cat === 'PRESS_QUOTE';
  if (filter === 'ASIA') return cat === 'GARUDA_2026' || cat === 'ASIAN_MARKET';
  return true;
}

const ChannelMonogram: React.FC<{ name: string; monogram: string; color: string; size?: 'sm' | 'md' }> = ({
  name,
  monogram,
  color,
  size = 'sm',
}) => (
  <span
    aria-label={name}
    className={`inline-flex shrink-0 items-center justify-center rounded font-mono font-bold text-slate-950 ${
      size === 'sm' ? 'h-5 w-5 text-[9px]' : 'h-7 w-7 text-[11px]'
    }`}
    style={{ backgroundColor: color }}
  >
    {monogram}
  </span>
);

export const MediaArticleReaderModal: React.FC<{
  story: EnrichedMediaStory;
  career: CareerState;
  lang: Language;
  onClose: () => void;
  onInspectPlayer?: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
}> = ({ story, career, lang, onClose, onInspectPlayer, onInspectClub }) => {
  const isId = lang === 'id';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const title = isId ? story.article.titleId : story.article.titleEn;
  const summary = isId ? story.article.summaryId : story.article.summaryEn;
  const body = (isId ? story.article.bodyId : story.article.bodyEn) || summary;
  const quote = isId ? story.article.punditQuoteId : story.article.punditQuoteEn;
  const relatedClubs = story.article.relatedClubIds
    .map((cid) => career.clubs[cid])
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const relatedPlayers = story.article.relatedPlayerIds
    .map((pid) => career.players[pid])
    .filter((p): p is Player => Boolean(p));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0B1220] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top HD Poster Banner */}
        <div
          className={`relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-gradient-to-br ${story.posterFallbackGradient}`}
        >
          {!imgFailed && (
            <img
              src={story.posterSrc}
              alt={isId ? story.posterAltId : story.posterAltEn}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover ${story.posterObjectClass}`}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/55 to-transparent" />

          <button
            type="button"
            onClick={onClose}
            aria-label={isId ? 'Tutup artikel' : 'Close article'}
            className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#070D1A]/85 text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300">
              <ChannelMonogram
                name={story.channel.name}
                monogram={story.channel.monogram}
                color={story.channel.accentHex}
              />
              <span className="font-semibold text-white">{story.channel.name}</span>
              <span aria-hidden="true">·</span>
              <span>{story.journalist}</span>
              <span aria-hidden="true">·</span>
              <span>{isId ? story.categoryLabelId : story.categoryLabelEn}</span>
              {(story.rumorTagId || story.rumorTagEn) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-300">
                    {isId ? story.rumorTagId : story.rumorTagEn}
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-2 text-balance font-display text-lg font-bold leading-tight text-white sm:text-2xl">
              {title}
            </h2>
          </div>
        </div>

        {/* Scrollable Editorial Body */}
        <div className="overflow-y-auto p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3 text-xs text-slate-400 tabular-nums">
            <span>{formatShortDayMonth(story.article.date, lang)}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {story.article.readMinutes ?? 3} {isId ? 'menit baca' : 'min read'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Tier {story.channel.credibilityTier} · {story.channel.handle}
            </span>
          </div>

          <div className="max-w-prose space-y-3 text-sm leading-relaxed text-slate-200">
            <p className="font-medium text-slate-100">{summary}</p>
            {body !== summary && <p className="text-slate-300">{body}</p>}
          </div>

          {quote && (
            <blockquote className="rounded-lg border border-slate-800 bg-[#0E172A] p-4">
              <div className="flex items-start gap-2.5">
                <Quote className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div>
                  <p className="text-sm italic leading-relaxed text-slate-100">“{quote}”</p>
                  <footer className="mt-1.5 text-xs text-slate-400">
                    {story.article.punditName || story.journalist} · {story.channel.name}
                  </footer>
                </div>
              </div>
            </blockquote>
          )}

          {(relatedClubs.length > 0 || relatedPlayers.length > 0) && (
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <div className="text-xs font-semibold text-slate-400">
                {isId ? 'Terkait dalam liputan ini' : 'Mentioned in this report'}
              </div>
              <div className="flex flex-wrap gap-2">
                {relatedClubs.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!onInspectClub}
                    onClick={() => {
                      onInspectClub?.(c.id);
                      onClose();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E172A] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500/60 hover:text-white disabled:opacity-60"
                  >
                    <span>{c.name}</span>
                    {onInspectClub && <ArrowRight className="h-3 w-3 text-slate-400" />}
                  </button>
                ))}
                {relatedPlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!onInspectPlayer}
                    onClick={() => {
                      onInspectPlayer?.(p);
                      onClose();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0E172A] px-3 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:border-emerald-500/60 hover:text-white disabled:opacity-60"
                  >
                    <span>
                      {p.name} · {p.position}
                    </span>
                    {onInspectPlayer && <ArrowRight className="h-3 w-3 text-emerald-400" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Supporter Reaction Pulse */}
          <div className="space-y-2.5 border-t border-slate-800 pt-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
              <span>{isId ? 'Reaksi Suporter & Pengamat' : 'Supporter & Pundit Pulse'}</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {story.fanComments.map((fc) => (
                <div
                  key={fc.id}
                  className="rounded-lg border border-slate-800 bg-[#0E172A] p-3 text-xs"
                >
                  <div className="font-mono text-[11px] font-semibold text-sky-400">
                    {fc.handle}
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-200">
                    “{isId ? fc.textId : fc.textEn}”
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const LiveMediaFeed: React.FC<LiveMediaFeedProps> = ({
  career,
  lang,
  initialStoryId,
  onClearInitialStory,
  onInspectPlayer,
  onInspectClub,
}) => {
  const isId = lang === 'id';
  const [catFilter, setCatFilter] = useState<MediaCatFilter>('ALL');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [activeStory, setActiveStory] = useState<EnrichedMediaStory | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const allStories = useMemo(() => buildEnrichedMediaFeed(career, lang), [career, lang]);

  useEffect(() => {
    if (initialStoryId) {
      const found = allStories.find((s) => s.id === initialStoryId);
      if (found) setActiveStory(found);
      onClearInitialStory?.();
    }
  }, [initialStoryId, allStories, onClearInitialStory]);

  const activeChannels = useMemo(() => {
    const present = new Set(allStories.map((s) => s.channel.id));
    const list = MEDIA_CHANNELS.filter((c) => present.has(c.id));
    return list;
  }, [allStories]);

  const filteredStories = useMemo(
    () =>
      allStories.filter(
        (s) =>
          matchesCategoryFilter(s.article.category, catFilter) &&
          (channelFilter === 'ALL' || s.channel.id === channelFilter),
      ),
    [allStories, catFilter, channelFilter],
  );

  const leadStory = filteredStories[0] ?? null;
  const secondaryStories = filteredStories.slice(1, 4);
  const wireStories = filteredStories.slice(4);

  const categories: Array<{ id: MediaCatFilter; labelId: string; labelEn: string }> = [
    { id: 'ALL', labelId: 'Semua', labelEn: 'All' },
    { id: 'TRANSFER', labelId: 'Transfer', labelEn: 'Transfers' },
    { id: 'MATCH', labelId: 'Laga & Liga', labelEn: 'Matches' },
    { id: 'TACTICS', labelId: 'Taktik', labelEn: 'Tactics' },
    { id: 'PRESS', labelId: 'Konferensi Pers', labelEn: 'Press' },
    { id: 'ASIA', labelId: 'Asia & Garuda', labelEn: 'Asia & Garuda' },
  ];

  const markImgFailed = (id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Filter Toolbar */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-800 bg-[#0E172A] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Newspaper className="h-4 w-4 text-sky-400" />
            <span>{isId ? 'Redaksi & Chanel Media Sepakbola' : 'Football Media & Newsroom'}</span>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            {filteredStories.length} {isId ? 'liputan' : 'stories'} · {activeChannels.length}{' '}
            {isId ? 'chanel aktif' : 'channels'}
          </span>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto overscroll-x-contain pb-0.5 no-scrollbar">
          {categories.map((cat) => {
            const active = catFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCatFilter(cat.id)}
                className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-[#070D1A] text-slate-400 hover:text-white'
                }`}
              >
                {isId ? cat.labelId : cat.labelEn}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5 no-scrollbar">
          <button
            type="button"
            onClick={() => setChannelFilter('ALL')}
            className={`shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              channelFilter === 'ALL'
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:text-slate-200'
            }`}
          >
            {isId ? 'Semua Chanel' : 'All Channels'}
          </button>
          {activeChannels.map((ch) => {
            const active = channelFilter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannelFilter(ch.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-sky-500/60 bg-sky-500/15 text-white'
                    : 'border-slate-800 bg-[#070D1A] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <ChannelMonogram name={ch.name} monogram={ch.monogram} color={ch.accentHex} />
                <span>{ch.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty State */}
      {filteredStories.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#0E172A] px-6 py-12 text-center">
          <Newspaper className="h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-200">
            {isId ? 'Belum ada berita untuk filter ini' : 'No stories match these filters'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {isId
              ? 'Coba reset filter untuk kembali melihat semua chanel dan poster berita.'
              : 'Reset filters to view all active channels and posters.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setCatFilter('ALL');
              setChannelFilter('ALL');
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#152238] px-4 py-2 text-xs font-semibold text-white hover:border-emerald-500/50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isId ? 'Reset Filter' : 'Reset Filters'}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Tier 1: Lead Editorial Feature Poster */}
          {leadStory && (
            <button
              type="button"
              onClick={() => setActiveStory(leadStory)}
              className="group relative flex aspect-[16/9] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] text-left transition-colors hover:border-sky-500/60 sm:aspect-[21/9]"
            >
              <div
                className={`absolute inset-0 bg-gradient-to-br ${leadStory.posterFallbackGradient}`}
              />
              {!failedImages[leadStory.id] && (
                <img
                  src={leadStory.posterSrc}
                  alt={isId ? leadStory.posterAltId : leadStory.posterAltEn}
                  referrerPolicy="no-referrer"
                  onError={() => markImgFailed(leadStory.id)}
                  className={`absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] ${leadStory.posterObjectClass}`}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#070D1A]/95 via-[#070D1A]/60 to-[#070D1A]/15" />

              <div className="relative mt-auto flex w-full flex-col justify-end p-4 sm:p-6">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-200">
                  <ChannelMonogram
                    name={leadStory.channel.name}
                    monogram={leadStory.channel.monogram}
                    color={leadStory.channel.accentHex}
                  />
                  <span className="font-semibold text-white">{leadStory.channel.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{leadStory.journalist}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-300 tabular-nums">
                    {formatShortDayMonth(leadStory.article.date, lang)}
                  </span>
                  {(leadStory.rumorTagId || leadStory.rumorTagEn) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-300">
                        {isId ? leadStory.rumorTagId : leadStory.rumorTagEn}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="mt-2 max-w-3xl text-balance font-display text-lg font-bold leading-snug text-white sm:text-2xl lg:text-3xl">
                  {isId ? leadStory.article.titleId : leadStory.article.titleEn}
                </h2>
                <p className="mt-1.5 line-clamp-2 max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {isId ? leadStory.article.summaryId : leadStory.article.summaryEn}
                </p>
              </div>
            </button>
          )}

          {/* Tier 2: Secondary Feature Poster Cards */}
          {secondaryStories.length > 0 && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {secondaryStories.map((story) => (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => setActiveStory(story)}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] text-left transition-colors hover:border-sky-500/50"
                >
                  <div
                    className={`relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br ${story.posterFallbackGradient}`}
                  >
                    {!failedImages[story.id] && (
                      <img
                        src={story.posterSrc}
                        alt={isId ? story.posterAltId : story.posterAltEn}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => markImgFailed(story.id)}
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${story.posterObjectClass}`}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0E172A]/85 via-transparent to-transparent" />
                  </div>
                  <div className="flex flex-1 flex-col p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <ChannelMonogram
                        name={story.channel.name}
                        monogram={story.channel.monogram}
                        color={story.channel.accentHex}
                      />
                      <span className="truncate font-semibold text-slate-200">
                        {story.channel.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0 tabular-nums">
                        {formatShortDayMonth(story.article.date, lang)}
                      </span>
                    </div>
                    <h3 className="mt-2 line-clamp-2 text-sm font-bold leading-snug text-white group-hover:text-sky-200">
                      {isId ? story.article.titleId : story.article.titleEn}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
                      {isId ? story.article.summaryId : story.article.summaryEn}
                    </p>
                    <div className="mt-auto pt-3 text-[11px] text-slate-400">
                      {isId ? story.categoryLabelId : story.categoryLabelEn}
                      <span aria-hidden="true"> · </span>
                      <span>{story.journalist}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Tier 3: Newsroom Wire & Supporter Pulse */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {wireStories.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0E172A] lg:col-span-8">
                <div className="border-b border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200">
                  {isId ? 'Arus Berita & Rumor Terkini' : 'Latest Wire & Rumor Feed'}
                </div>
                <div className="divide-y divide-slate-800/80">
                  {wireStories.map((story) => (
                    <button
                      key={story.id}
                      type="button"
                      onClick={() => setActiveStory(story)}
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#152238]/70"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                          <ChannelMonogram
                            name={story.channel.name}
                            monogram={story.channel.monogram}
                            color={story.channel.accentHex}
                          />
                          <span className="font-semibold text-slate-200">
                            {story.channel.name}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{isId ? story.categoryLabelId : story.categoryLabelEn}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatShortDayMonth(story.article.date, lang)}
                          </span>
                          {(story.rumorTagId || story.rumorTagEn) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-300">
                                {isId ? story.rumorTagId : story.rumorTagEn}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="mt-1 text-sm font-semibold text-white">
                          {isId ? story.article.titleId : story.article.titleEn}
                        </div>
                      </div>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-500" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div
              className={`rounded-xl border border-slate-800 bg-[#0E172A] ${
                wireStories.length > 0 ? 'lg:col-span-4' : 'lg:col-span-12'
              }`}
            >
              <div className="flex items-center gap-1.5 border-b border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200">
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                <span>{isId ? 'Suara Suporter Terkini' : 'Supporter Pulse'}</span>
              </div>
              <div className="divide-y divide-slate-800/80">
                {filteredStories.slice(0, 4).map((story) => {
                  const comment = story.fanComments[0];
                  if (!comment) return null;
                  return (
                    <button
                      key={`pulse-${story.id}`}
                      type="button"
                      onClick={() => setActiveStory(story)}
                      className="block w-full px-4 py-3 text-left transition-colors hover:bg-[#152238]/60"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-sky-400">
                          {comment.handle}
                        </span>
                        <span className="truncate text-slate-500">{story.channel.name}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200">
                        “{isId ? comment.textId : comment.textEn}”
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {activeStory && (
        <MediaArticleReaderModal
          story={activeStory}
          career={career}
          lang={lang}
          onClose={() => setActiveStory(null)}
          onInspectPlayer={onInspectPlayer}
          onInspectClub={onInspectClub}
        />
      )}
    </div>
  );
};
