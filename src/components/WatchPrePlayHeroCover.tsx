import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Eye, Film, LayoutGrid, Play } from 'lucide-react';
import {
  getYouTubeFallbackThumbnailUrl,
  getYouTubeThumbnailUrl,
  normalizeCreatorHandle,
  normalizeSeriesTitle,
  sanitizePosterUrl,
} from '../constants';
import { DramaEpisode } from '../types';
import { useResolvedMediaUrl } from '../utils/mediaStore';

export interface WatchPrePlayHeroCoverProps {
  episode: DramaEpisode;
  episodes?: DramaEpisode[];
  seriesTitle?: string;
  onWatchNow: () => void;
  onOpenEpisodes: () => void;
  onBack: () => void;
}

function computeDeterministicViewsLabel(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const thousands = 48.2 + (hash % 2400) / 10;
  return `${thousands.toFixed(1)}K`;
}

export const WatchPrePlayHeroCover: React.FC<WatchPrePlayHeroCoverProps> = ({
  episode,
  episodes = [],
  seriesTitle,
  onWatchNow,
  onOpenEpisodes,
  onBack,
}) => {
  const displaySeriesTitle = normalizeSeriesTitle(
    seriesTitle || episode.series || episode.title || 'Featured Series'
  );
  const creatorHandle = normalizeCreatorHandle(episode.creatorHandle);
  const episodeCount = Math.max(1, episodes.length);

  const rawPrimaryCover = useMemo(() => {
    const epCover = sanitizePosterUrl(
      episode.coverImage || episode.thumbnailUrl || episode.posterUrl || ''
    );
    if (epCover && epCover !== 'none') return epCover;

    for (const item of episodes) {
      const candidate = sanitizePosterUrl(
        item.coverImage || item.thumbnailUrl || item.posterUrl || ''
      );
      if (candidate && candidate !== 'none') return candidate;
    }

    const vidUrl = (episode.videoUrl || episode.youtubeUrl || '').trim();
    return vidUrl ? sanitizePosterUrl(getYouTubeThumbnailUrl(vidUrl) || '') : '';
  }, [episode, episodes]);

  const rawFallbackCover = useMemo(() => {
    const vidUrl = (episode.videoUrl || episode.youtubeUrl || '').trim();
    const ytFallback = getYouTubeFallbackThumbnailUrl(rawPrimaryCover || vidUrl) || '';
    return sanitizePosterUrl(ytFallback);
  }, [rawPrimaryCover, episode.videoUrl, episode.youtubeUrl]);

  const resolvedPrimary = useResolvedMediaUrl(rawPrimaryCover);
  const [useFallback, setUseFallback] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setUseFallback(false);
    setImgFailed(false);
  }, [rawPrimaryCover, resolvedPrimary, rawFallbackCover]);

  const activeCoverSrc =
    useFallback && rawFallbackCover ? rawFallbackCover : resolvedPrimary || rawFallbackCover;

  const descriptionText = useMemo(() => {
    const direct = (episode.synopsis || '').trim();
    if (direct.length > 0) return direct;
    const epWithSynopsis = episodes.find((item) => (item.synopsis || '').trim().length > 0);
    if (epWithSynopsis?.synopsis) return epWithSynopsis.synopsis.trim();
    return `Stream ${displaySeriesTitle} in full-screen HD — follow every twist and earn coins while you watch.`;
  }, [episode.synopsis, episodes, displaySeriesTitle]);

  const viewsLabel = useMemo(
    () => computeDeterministicViewsLabel(episode.seriesId || displaySeriesTitle || episode.id),
    [episode.seriesId, displaySeriesTitle, episode.id]
  );

  return (
    <div
      role="region"
      aria-label={`${displaySeriesTitle} cover preview`}
      className="fixed inset-0 z-[60] w-screen h-[100dvh] bg-[#09090b] overflow-hidden flex flex-col justify-between"
    >
      {/* Bright Full-Bleed Artwork Layer (Zero dark overlay on top 60%) */}
      <div className="absolute inset-0 z-0 bg-gradient-to-br from-indigo-950 via-[#121024] to-[#09090b]">
        {!imgFailed && activeCoverSrc ? (
          <img
            src={activeCoverSrc}
            alt={displaySeriesTitle}
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              if (
                activeCoverSrc.includes('/maxresdefault.jpg') &&
                e.currentTarget.naturalWidth > 0 &&
                e.currentTarget.naturalWidth <= 120
              ) {
                if (!useFallback && rawFallbackCover && activeCoverSrc !== rawFallbackCover) {
                  setUseFallback(true);
                } else {
                  setImgFailed(true);
                }
              }
            }}
            onError={() => {
              if (!useFallback && rawFallbackCover && activeCoverSrc !== rawFallbackCover) {
                setUseFallback(true);
              } else {
                setImgFailed(true);
              }
            }}
            className="w-full h-full object-cover object-top opacity-100 brightness-125 contrast-105 saturate-110"
          />
        ) : null}
      </div>

      {/* Smooth Lowered Bottom Gradient Only (top 62% completely clear & bright) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            'linear-gradient(to bottom, transparent 62%, rgba(0,0,0,0.65) 78%, #09090b 96%)',
        }}
      />

      {/* Top-Left Back Button with Safe-Area Padding */}
      <header className="relative z-10 pt-safe px-4 pb-2 flex items-center justify-between pointer-events-none">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="pointer-events-auto mt-2.5 w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-lg transition cursor-pointer active:scale-95"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      </header>

      {/* Bottom Gradient Content: Title + Description + Metadata + Watch Now & Episodes Drawer CTA */}
      <div className="relative z-10 mt-auto w-full px-4 sm:px-6 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="max-w-xl mx-auto w-full space-y-3">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-4xl font-display font-black uppercase tracking-wide text-white leading-[1.08] drop-shadow-[0_2px_14px_rgba(0,0,0,0.95)]">
              {displaySeriesTitle}
            </h1>
            {creatorHandle && (
              <div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)] backdrop-blur-md">
                  Created by {creatorHandle}
                </span>
              </div>
            )}
          </div>

          <p className="border-l-2 border-indigo-400 pl-3 text-xs sm:text-sm text-zinc-200/95 leading-relaxed line-clamp-2 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
            {descriptionText}
          </p>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num font-semibold text-zinc-300">
            <span className="inline-flex items-center gap-1.5 text-indigo-200">
              <Film className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>
                {episodeCount} {episodeCount === 1 ? 'Episode' : 'Episodes'}
              </span>
            </span>
            <span className="text-zinc-500" aria-hidden="true">
              •
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
              <span>{viewsLabel} Views</span>
            </span>
            {episode.category && (
              <>
                <span className="text-zinc-500" aria-hidden="true">
                  •
                </span>
                <span className="uppercase tracking-wider text-zinc-300">{episode.category}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onWatchNow}
              className="flex-1 min-h-[52px] px-5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-500 text-white text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(99,102,241,0.5)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>Watch Now</span>
            </button>

            <button
              type="button"
              onClick={onOpenEpisodes}
              aria-label="Open episodes drawer"
              className="w-[52px] h-[52px] rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shrink-0 transition cursor-pointer active:scale-95"
            >
              <LayoutGrid className="w-5 h-5 text-indigo-200" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
