import React, { useMemo, useState } from 'react';
import { ArrowRight, Newspaper } from 'lucide-react';
import { buildEnrichedMediaFeed, EnrichedMediaStory } from '../../data/mediaChannels';
import { formatShortDayMonth } from '../../i18n/translations';
import type { CareerState, Language, Player } from '../../types/game';
import { MediaArticleReaderModal } from './LiveMediaFeed';

interface DashboardFeaturedMediaCardProps {
  career: CareerState;
  lang: Language;
  onOpenMediaFeed: (storyId?: string) => void;
  onInspectPlayer?: (player: Player) => void;
  onInspectClub?: (clubId: string) => void;
}

export const DashboardFeaturedMediaCard: React.FC<DashboardFeaturedMediaCardProps> = ({
  career,
  lang,
  onOpenMediaFeed,
  onInspectPlayer,
  onInspectClub,
}) => {
  const isId = lang === 'id';
  const [imgFailed, setImgFailed] = useState(false);
  const [readingStory, setReadingStory] = useState<EnrichedMediaStory | null>(null);

  const stories = useMemo(() => buildEnrichedMediaFeed(career, lang), [career, lang]);
  const lead = stories[0];
  const secondary = stories.slice(1, 3);

  if (!lead) return null;

  return (
    <section className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Newspaper className="h-4 w-4 text-sky-400" />
          <span>{isId ? 'Berita & Media Terkini' : 'Football Media Desk'}</span>
        </div>
        <button
          type="button"
          onClick={() => onOpenMediaFeed()}
          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-sky-400 transition-colors hover:text-sky-300"
        >
          <span>{isId ? 'Buka Semua' : 'View Feed'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Lead Poster Story */}
      <button
        type="button"
        onClick={() => setReadingStory(lead)}
        className="group relative aspect-[16/9] w-full overflow-hidden text-left"
      >
        <div className={`absolute inset-0 bg-gradient-to-br ${lead.posterFallbackGradient}`} />
        {!imgFailed && (
          <img
            src={lead.posterSrc}
            alt={isId ? lead.posterAltId : lead.posterAltEn}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${lead.posterObjectClass}`}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070D1A]/95 via-[#070D1A]/55 to-transparent" />
        <div className="relative flex h-full flex-col justify-end p-4">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-200">
            <span
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono text-[8px] font-bold text-slate-950"
              style={{ backgroundColor: lead.channel.accentHex }}
            >
              {lead.channel.monogram}
            </span>
            <span className="font-semibold text-white">{lead.channel.name}</span>
            <span aria-hidden="true">·</span>
            <span>{lead.journalist}</span>
            {(lead.rumorTagId || lead.rumorTagEn) && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-300">
                  {isId ? lead.rumorTagId : lead.rumorTagEn}
                </span>
              </>
            )}
          </div>
          <h3 className="mt-1.5 line-clamp-2 text-balance font-display text-sm font-bold leading-snug text-white sm:text-base">
            {isId ? lead.article.titleId : lead.article.titleEn}
          </h3>
        </div>
      </button>

      {/* 2 Compact Secondary Headlines */}
      {secondary.length > 0 && (
        <div className="divide-y divide-slate-800/80">
          {secondary.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setReadingStory(story)}
              className="flex w-full items-start justify-between gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-[#152238]/60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
                  <span className="truncate font-semibold text-slate-200">
                    {story.channel.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0 tabular-nums">
                    {formatShortDayMonth(story.article.date, lang)}
                  </span>
                </div>
                <div className="mt-0.5 line-clamp-1 text-xs font-semibold text-slate-100">
                  {isId ? story.article.titleId : story.article.titleEn}
                </div>
              </div>
              <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-500" />
            </button>
          ))}
        </div>
      )}

      {readingStory && (
        <MediaArticleReaderModal
          story={readingStory}
          career={career}
          lang={lang}
          onClose={() => setReadingStory(null)}
          onInspectPlayer={onInspectPlayer}
          onInspectClub={onInspectClub}
        />
      )}
    </section>
  );
};
