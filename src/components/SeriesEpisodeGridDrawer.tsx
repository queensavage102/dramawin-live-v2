import React, { useEffect, useState } from 'react';
import { Layers, X } from 'lucide-react';
import { getEffectiveEpisodeNumber, normalizeSeriesTitle } from '../constants';
import { DramaEpisode } from '../types';

export interface SeriesRightBarButtonProps {
  onClick: (e?: React.SyntheticEvent) => void;
  episodeCount?: number;
  isOpen?: boolean;
}

export const SeriesRightBarButton: React.FC<SeriesRightBarButtonProps> = ({
  onClick,
  episodeCount,
  isOpen = false,
}) => {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      aria-expanded={isOpen}
      aria-label={
        isOpen
          ? 'Close Series episodes'
          : typeof episodeCount === 'number' && episodeCount > 0
            ? `Open Series (${episodeCount} Episodes)`
            : 'Open Series Episodes'
      }
      className="pointer-events-auto flex flex-col items-center gap-1 cursor-pointer group focus:outline-none"
    >
      <span
        className={`relative w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center transition duration-200 ${
          isOpen
            ? 'bg-gradient-to-br from-indigo-600 to-violet-600 border-2 border-indigo-200 text-white shadow-[0_0_24px_rgba(129,140,248,0.8)] scale-105'
            : 'bg-[#090B1A]/90 border border-indigo-400/65 text-indigo-200 shadow-[0_0_20px_rgba(99,102,241,0.45)] group-hover:border-indigo-300 group-hover:bg-indigo-950/95 group-hover:scale-105 group-active:scale-95'
        }`}
      >
        <Layers className={`w-5 h-5 ${isOpen ? 'text-white' : 'text-indigo-300'}`} />
        {typeof episodeCount === 'number' && episodeCount > 1 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 border border-indigo-200/70 text-[9px] font-mono-num font-black text-white flex items-center justify-center shadow-md">
            {episodeCount}
          </span>
        )}
      </span>
      <span
        className={`text-[10px] font-bold tracking-wide drop-shadow-[0_1px_5px_rgba(0,0,0,0.95)] ${
          isOpen ? 'text-indigo-200' : 'text-white'
        }`}
      >
        Series
      </span>
    </button>
  );
};

export interface SeriesEpisodeGridDrawerProps {
  open: boolean;
  seriesTitle: string;
  episodes: DramaEpisode[];
  activeEpisodeId?: string | null;
  activeIndex?: number;
  onSelectEpisode: (episode: DramaEpisode, index: number) => void;
  onClose: () => void;
}

export const SeriesEpisodeGridDrawer: React.FC<SeriesEpisodeGridDrawerProps> = ({
  open,
  seriesTitle,
  episodes,
  activeEpisodeId,
  activeIndex = 0,
  onSelectEpisode,
  onClose,
}) => {
  const [shouldRender, setShouldRender] = useState(open);
  const [isVisible, setIsVisible] = useState(open);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      const raf = window.requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setIsVisible(false);
    const timer = window.setTimeout(() => {
      setShouldRender(false);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!shouldRender) return null;

  const cleanTitle = normalizeSeriesTitle(seriesTitle);
  const safeList = episodes.length > 0 ? episodes : [];
  const matchedIdx = activeEpisodeId
    ? safeList.findIndex((ep) => ep.id === activeEpisodeId)
    : activeIndex;
  const resolvedIdx =
    matchedIdx >= 0
      ? matchedIdx
      : Math.max(0, Math.min(activeIndex, safeList.length - 1));
  const totalEp = Math.max(1, safeList.length);
  const activeEpisode = safeList[resolvedIdx];
  const currentEpNum = activeEpisode ? Math.max(1, resolvedIdx + 1) : 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${cleanTitle} Episodes`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className={`fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center transition-opacity duration-200 ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[48dvh] sm:max-h-[62dvh] bg-gradient-to-b from-[#0E1024] via-[#070812] to-[#04050A] border-t sm:border border-indigo-500/45 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-[0_-18px_60px_rgba(79,70,229,0.28)] transition-all duration-200 ease-out ${
          isVisible
            ? 'translate-y-0 opacity-100 scale-100'
            : 'translate-y-full sm:translate-y-6 opacity-0 sm:scale-95'
        }`}
      >
        <div className="px-4 sm:px-5 pt-2.5 pb-3.5 border-b border-indigo-500/20 bg-[#0A0C1D]/90 shrink-0">
          <div className="w-10 h-1 rounded-full bg-indigo-400/35 mx-auto mb-2.5 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h2 className="text-base sm:text-lg font-display font-extrabold text-white leading-tight truncate">
                {cleanTitle}
              </h2>
              <div className="flex items-center gap-2 text-xs font-mono-num font-bold text-indigo-300">
                <span className="inline-flex items-center gap-1.5 text-indigo-300">
                  <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                    <span className="w-[2.5px] h-3 rounded-full bg-indigo-400 series-eq-bar-1" />
                    <span className="w-[2.5px] h-3 rounded-full bg-violet-400 series-eq-bar-2" />
                    <span className="w-[2.5px] h-3 rounded-full bg-indigo-300 series-eq-bar-3" />
                  </span>
                  <span>
                    EP {currentEpNum} | {totalEp} EP
                  </span>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close series drawer"
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/[0.06] hover:bg-indigo-500/20 border border-indigo-400/25 hover:border-indigo-400/60 flex items-center justify-center text-indigo-200 hover:text-white cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="grid grid-cols-5 gap-2.5">
            {safeList.map((ep, idx) => {
              const isPlayingBox = activeEpisodeId
                ? ep.id === activeEpisodeId
                : idx === resolvedIdx;
              const displayNum =
                idx + 1 > 0 ? idx + 1 : getEffectiveEpisodeNumber(ep, idx);

              return (
                <button
                  key={ep.id || `series-ep-${idx}`}
                  type="button"
                  onClick={() => {
                    onSelectEpisode(ep, idx);
                    onClose();
                  }}
                  aria-current={isPlayingBox ? 'true' : undefined}
                  aria-label={`Episode ${displayNum}`}
                  className={`relative min-h-[48px] aspect-square rounded-xl flex flex-col items-center justify-center gap-1 font-mono-num font-extrabold text-sm transition cursor-pointer active:scale-95 ${
                    isPlayingBox
                      ? 'border-2 border-indigo-400 bg-gradient-to-br from-indigo-600/40 via-violet-600/35 to-[#0B0D1F] text-white shadow-[0_0_20px_rgba(129,140,248,0.65),inset_0_0_12px_rgba(167,139,250,0.28)]'
                      : 'border border-indigo-500/25 bg-[#0F1224] text-zinc-200 hover:bg-indigo-950/75 hover:border-indigo-400/55 hover:text-white'
                  }`}
                >
                  <span className="leading-none">{displayNum}</span>
                  {isPlayingBox && (
                    <span
                      aria-hidden="true"
                      className="inline-flex items-end gap-[2px] h-2.5"
                    >
                      <span className="w-[2.5px] h-2.5 rounded-full bg-indigo-300 series-eq-bar-1" />
                      <span className="w-[2.5px] h-2.5 rounded-full bg-violet-300 series-eq-bar-2" />
                      <span className="w-[2.5px] h-2.5 rounded-full bg-indigo-200 series-eq-bar-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
