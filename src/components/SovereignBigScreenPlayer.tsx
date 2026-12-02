import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ListVideo,
  Play,
  SkipForward,
  X,
} from 'lucide-react';
import { DramaEpisode } from '../types';

interface SovereignBigScreenPlayerProps {
  open: boolean;
  episodes: DramaEpisode[];
  initialEpisodeIndex?: number;
  onRecordWatchSeconds?: (deltaSeconds: number) => void;
  onMarkEpisodeWatched?: (episode: DramaEpisode) => Promise<void>;
  onRecordEpisodeCompleted?: (episodeId: string) => void;
  onClose: () => void;
}

export const SovereignBigScreenPlayer: React.FC<SovereignBigScreenPlayerProps> = ({
  open,
  episodes,
  initialEpisodeIndex = 0,
  onRecordWatchSeconds,
  onMarkEpisodeWatched,
  onRecordEpisodeCompleted,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState(initialEpisodeIndex);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const watchSecondsBufferRef = useRef(0);
  const completedEpisodesRef = useRef<Set<string>>(new Set());

  const onRecordWatchSecondsRef = useRef(onRecordWatchSeconds);
  const onMarkEpisodeWatchedRef = useRef(onMarkEpisodeWatched);
  const onRecordEpisodeCompletedRef = useRef(onRecordEpisodeCompleted);

  useEffect(() => {
    onRecordWatchSecondsRef.current = onRecordWatchSeconds;
  }, [onRecordWatchSeconds]);

  useEffect(() => {
    onMarkEpisodeWatchedRef.current = onMarkEpisodeWatched;
  }, [onMarkEpisodeWatched]);

  useEffect(() => {
    onRecordEpisodeCompletedRef.current = onRecordEpisodeCompleted;
  }, [onRecordEpisodeCompleted]);

  useEffect(() => {
    if (open) {
      const clamped = Math.max(0, Math.min(initialEpisodeIndex, Math.max(0, episodes.length - 1)));
      setActiveIndex(clamped);
      setDrawerOpen(false);
    }
  }, [open, initialEpisodeIndex, episodes.length]);

  useEffect(() => {
    if (activeIndex >= episodes.length && episodes.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, episodes.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawerOpen) {
          setDrawerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, drawerOpen, onClose]);

  useEffect(() => {
    if (!open) return;
    let lastTick = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (document.visibilityState !== 'visible' || !isVideoPlaying) {
        return;
      }

      watchSecondsBufferRef.current += delta;
      if (watchSecondsBufferRef.current >= 5000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }
    }, 500);

    return () => {
      window.clearInterval(timer);
      if (watchSecondsBufferRef.current >= 1000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }
    };
  }, [open, isVideoPlaying]);

  const currentEpisode = episodes[activeIndex] || episodes[0] || null;
  const hasMultipleEpisodes = episodes.length > 1;
  const nextIndex = hasMultipleEpisodes ? (activeIndex + 1) % episodes.length : 0;
  const nextEpisode = hasMultipleEpisodes ? episodes[nextIndex] : null;

  const markEpisodeDone = useCallback((ep: DramaEpisode | null) => {
    if (!ep || completedEpisodesRef.current.has(ep.id)) return;
    completedEpisodesRef.current.add(ep.id);
    void onMarkEpisodeWatchedRef.current?.(ep);
    onRecordEpisodeCompletedRef.current?.(ep.id);
  }, []);

  const handleWatchNextEpisode = useCallback(() => {
    if (episodes.length <= 1) {
      if (videoRef.current) {
        try {
          videoRef.current.currentTime = 0;
          void videoRef.current.play().catch(() => {});
        } catch {
          // Ignore seek errors
        }
      }
      return;
    }
    setDrawerOpen(false);
    setActiveIndex((prev) => (prev + 1) % episodes.length);
  }, [episodes.length]);

  const handleVideoEnded = useCallback(() => {
    setIsVideoPlaying(false);
    markEpisodeDone(currentEpisode);
    if (activeIndex + 1 < episodes.length) {
      setActiveIndex(activeIndex + 1);
    }
  }, [activeIndex, episodes.length, currentEpisode, markEpisodeDone]);

  if (!open || !currentEpisode) return null;

  const streamUrl = currentEpisode.videoUrl || currentEpisode.youtubeUrl || '';
  const posterUrl =
    currentEpisode.thumbnailUrl || currentEpisode.coverImage || currentEpisode.posterUrl || undefined;
  const currentEpLabel = currentEpisode.episodeLabel || `EP ${String(activeIndex + 1).padStart(2, '0')}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Blindfolded Sovereign Player"
      className="fixed inset-0 h-[100dvh] w-screen z-[75] bg-black flex flex-col overflow-hidden select-none"
    >
      {/* Clean Top Bar */}
      <header className="shrink-0 z-20 w-full bg-gradient-to-b from-black/95 to-black/70 border-b border-white/10 px-3 sm:px-5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to catalog"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white cursor-pointer shrink-0 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0 flex items-center gap-2">
            <h1 className="text-sm sm:text-base font-display font-bold text-white truncate">
              Blindfolded Sovereign
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 font-mono-num text-[11px] font-extrabold text-[#FCE7A2] shrink-0">
              {currentEpLabel}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="min-h-[34px] px-3 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition"
        >
          <ListVideo className="w-3.5 h-3.5 text-[#FBBF24]" />
          <span>{episodes.length} Eps</span>
        </button>
      </header>

      {/* Big-Screen Native HTML5 Video Stage */}
      <div className="relative flex-1 min-h-0 w-full bg-black flex items-center justify-center overflow-hidden">
        <video
          key={currentEpisode.id}
          ref={videoRef}
          src={streamUrl}
          poster={posterUrl}
          controls
          autoPlay
          playsInline
          preload="auto"
          {...({ referrerpolicy: 'no-referrer' } as React.VideoHTMLAttributes<HTMLVideoElement>)}
          onPlay={() => setIsVideoPlaying(true)}
          onPause={() => setIsVideoPlaying(false)}
          onEnded={handleVideoEnded}
          className="w-full h-full object-contain bg-black"
        />
      </div>

      {/* Clean Bottom Controls */}
      <div className="shrink-0 z-20 w-full bg-gradient-to-t from-black via-black/95 to-black/80 border-t border-white/10 px-3.5 sm:px-6 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-[#D4AF37]/20 border border-[#D4AF37]/45 font-mono-num text-[11px] font-black text-[#FCE7A2] shrink-0">
              {currentEpLabel}
            </span>
            <p className="text-sm sm:text-base font-display font-bold text-white truncate">
              Blindfolded Sovereign
            </p>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="min-h-[36px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-zinc-100 inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition"
          >
            <ListVideo className="w-4 h-4 text-[#FBBF24]" />
            <span>Episodes</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleWatchNextEpisode}
          className="w-full min-h-[48px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(212,175,55,0.4)] hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
        >
          <SkipForward className="w-4 h-4 fill-current shrink-0" />
          <span>Watch / Next Episode</span>
          {nextEpisode && (
            <span className="px-2 py-0.5 rounded-full bg-black/15 font-mono-num text-[11px] font-black">
              {nextEpisode.episodeLabel}
            </span>
          )}
        </button>
      </div>

      {/* Episode Selector Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select Episode"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
          className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center"
        >
          <div className="w-full max-w-lg max-h-[75dvh] bg-[#0B0B10] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-mono-num uppercase tracking-wider text-[#FBBF24] font-bold">
                  Anime Series · {episodes.length} HD {episodes.length === 1 ? 'Episode' : 'Episodes'}
                </p>
                <h2 className="text-base font-display font-bold text-white truncate">
                  Blindfolded Sovereign
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close episode selector"
                className="w-9 h-9 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer shrink-0 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5">
              {episodes.map((ep, idx) => {
                const isSelected = idx === activeIndex;
                const thumb = ep.thumbnailUrl || ep.coverImage || ep.posterUrl || '';
                const epLabel = ep.episodeLabel || `EP ${String(idx + 1).padStart(2, '0')}`;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx);
                      setDrawerOpen(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-2xl border flex items-center gap-3 transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60'
                        : 'bg-white/[0.04] border-white/10 hover:border-white/25 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="relative w-20 h-14 rounded-xl overflow-hidden bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c] shrink-0 border border-white/10">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : null}
                      <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                        <span className="w-7 h-7 rounded-full bg-black/75 border border-[#D4AF37]/60 flex items-center justify-center text-[#FCE7A2]">
                          {isSelected ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-xs font-extrabold text-[#FBBF24]">
                          {epLabel}
                        </span>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/25 text-[10px] font-bold text-[#FCE7A2]">
                            Now Playing
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-white truncate mt-0.5">
                        {ep.title || `Blindfolded Sovereign — Episode ${idx + 1}`}
                      </p>
                    </div>

                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
