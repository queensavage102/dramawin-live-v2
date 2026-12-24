import React, { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Film,
  Globe,
  Instagram,
  Play,
  Sparkles,
  Tv,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { formatSocialProfileUrl, getCreatorInitials, sanitizePosterUrl } from '../constants';
import { CreatorProfile, DramaEpisode, DramaSeries } from '../types';
import { getCreatorPublishedContent } from '../utils/creatorCatalog';
import { ModernShowItem } from '../utils/modernCatalog';
import { useResolvedMediaUrl } from '../utils/mediaStore';

interface CreatorProfileModalProps {
  creator: CreatorProfile | null;
  open: boolean;
  isFollowing: boolean;
  isFollowPending?: boolean;
  liveShows: ModernShowItem[];
  episodes: DramaEpisode[];
  cloudSeries?: DramaSeries[];
  onClose: () => void;
  onToggleFollow: (creator: CreatorProfile) => void | Promise<void>;
  onSelectShow: (show: ModernShowItem) => void;
  onWatchEpisode?: (episode: DramaEpisode) => void;
}

const CreatorAvatar: React.FC<{
  avatarUrl?: string;
  displayName: string;
  handle: string;
  sizeClass?: string;
}> = ({ avatarUrl, displayName, handle, sizeClass = 'w-16 h-16 sm:w-20 sm:h-20' }) => {
  const clean = sanitizePosterUrl(avatarUrl || '');
  const resolved = useResolvedMediaUrl(clean);
  const [imgFailed, setImgFailed] = useState(false);

  if (resolved && !imgFailed) {
    return (
      <img
        src={resolved}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-2xl object-cover border-2 border-[#E11D48]/60 shadow-lg shadow-[#E11D48]/20 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-2xl bg-gradient-to-br from-indigo-950 via-[#240A12] to-[#2E0D17] border-2 border-[#E11D48]/55 flex items-center justify-center font-display font-bold text-lg sm:text-xl text-[#FDA4AF] shadow-lg shadow-indigo-950/50 shrink-0`}
    >
      {getCreatorInitials(displayName, handle)}
    </div>
  );
};

const SeriesThumb: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const resolved = useResolvedMediaUrl(sanitizePosterUrl(src));
  const [failed, setFailed] = useState(false);

  if (!resolved || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#0C0D14] text-[#94A3B8] gap-1 p-2 text-center">
        <Film className="w-5 h-5 text-[#E11D48]/50" />
        <span className="text-[10px] font-medium line-clamp-2 text-[#F1F5F9]/70">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover object-top"
    />
  );
};

export const CreatorProfileModal: React.FC<CreatorProfileModalProps> = ({
  creator,
  open,
  isFollowing,
  isFollowPending = false,
  liveShows,
  episodes,
  cloudSeries = [],
  onClose,
  onToggleFollow,
  onSelectShow,
  onWatchEpisode,
}) => {
  const [libraryView, setLibraryView] = useState<'series' | 'episodes'>('series');

  const content = useMemo(() => {
    if (!creator) {
      return { seriesList: [], episodesList: [], seriesCount: 0, episodeCount: 0 };
    }
    return getCreatorPublishedContent(creator, liveShows, episodes, cloudSeries);
  }, [creator, liveShows, episodes, cloudSeries]);

  const socialItems = useMemo(() => {
    if (!creator?.socialLinks) return [];
    const entries: {
      key: 'tiktok' | 'youtube' | 'instagram' | 'x' | 'website';
      label: string;
      raw: string;
      url: string;
    }[] = [];
    const specs: {
      key: 'tiktok' | 'youtube' | 'instagram' | 'x' | 'website';
      label: string;
    }[] = [
      { key: 'tiktok', label: 'TikTok' },
      { key: 'youtube', label: 'YouTube' },
      { key: 'instagram', label: 'Instagram' },
      { key: 'x', label: 'X' },
      { key: 'website', label: 'Website' },
    ];
    for (const spec of specs) {
      const raw = creator.socialLinks[spec.key];
      const url = formatSocialProfileUrl(spec.key, raw);
      if (raw && url) {
        entries.push({ key: spec.key, label: spec.label, raw, url });
      }
    }
    return entries;
  }, [creator]);

  if (!open || !creator) return null;

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/82 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${creator.displayName} Creator Profile`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#09090E] border border-[#5C1D2E]/50 shadow-2xl shadow-black overflow-hidden">
        {/* Top Ambient Header Bar */}
        <div className="relative px-4 sm:px-6 pt-5 pb-4 bg-gradient-to-br from-[#121126] via-[#0B0B12] to-[#171208] border-b border-[#5C1D2E]/50">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close creator profile"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-black/60 border border-[#5C1D2E]/50 text-[#F1F5F9] hover:border-[#E11D48]/60 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pr-8 sm:pr-10">
            <CreatorAvatar
              avatarUrl={creator.avatarUrl}
              displayName={creator.displayName}
              handle={creator.handle}
            />

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/35 text-[10px] font-bold uppercase tracking-wider text-indigo-200">
                  <Sparkles className="w-3 h-3 text-[#FDA4AF]" />
                  <span>Approved Creator</span>
                </span>
                {creator.isFeatured && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[10px] font-bold uppercase tracking-wider text-[#FDA4AF]">
                    Featured
                  </span>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-display font-bold text-[#F1F5F9] truncate">
                {creator.displayName}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-semibold text-indigo-300">{creator.handle}</span>
                <span className="text-white/25">•</span>
                <span className="inline-flex items-center gap-1 text-[#FDA4AF] font-mono-num font-semibold">
                  <Users className="w-3.5 h-3.5" />
                  <span>{creator.followerCount.toLocaleString()} followers</span>
                </span>
              </div>
            </div>

            <div className="sm:self-start pt-1">
              <button
                type="button"
                disabled={isFollowPending}
                onClick={() => void onToggleFollow(creator)}
                className={`w-full sm:w-auto min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 ${
                  isFollowing
                    ? 'bg-indigo-500/20 border border-indigo-400/55 text-indigo-100 hover:bg-indigo-500/30'
                    : 'gold-gradient-bg text-[#FFFFFF] shadow-lg shadow-[#E11D48]/25 hover:brightness-105'
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="w-4 h-4 text-[#FDA4AF]" />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Follow Creator</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {creator.bio && (
            <p className="mt-3 text-xs sm:text-sm text-[#CFC8BA] leading-relaxed">
              {creator.bio}
            </p>
          )}

          {/* Social Handles & Links */}
          {socialItems.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {socialItems.map((item) => (
                <a
                  key={item.key}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-lg bg-white/[0.05] hover:bg-indigo-500/20 border border-[#5C1D2E]/50 hover:border-indigo-400/45 text-[11px] font-medium text-[#E9E4D8] transition-colors"
                >
                  {item.key === 'instagram' ? (
                    <Instagram className="w-3.5 h-3.5 text-indigo-300" />
                  ) : item.key === 'youtube' ? (
                    <Video className="w-3.5 h-3.5 text-rose-300" />
                  ) : item.key === 'website' ? (
                    <Globe className="w-3.5 h-3.5 text-[#FDA4AF]" />
                  ) : (
                    <Tv className="w-3.5 h-3.5 text-indigo-300" />
                  )}
                  <span className="text-[#94A3B8]">{item.label}:</span>
                  <span className="font-semibold text-[#FDA4AF] truncate max-w-[140px]">
                    {item.raw.startsWith('http') ? 'Visit' : item.raw}
                  </span>
                  <ExternalLink className="w-3 h-3 text-white/45" />
                </a>
              ))}
            </div>
          )}

          {/* Stats Bar */}
          <div className="mt-3.5 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-black/45 border border-[#5C1D2E]/50 px-3 py-2 text-center">
              <p className="text-sm sm:text-base font-display font-bold text-[#FDA4AF] font-mono-num">
                {content.seriesCount}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                Published Series
              </p>
            </div>
            <div className="rounded-xl bg-black/45 border border-[#5C1D2E]/50 px-3 py-2 text-center">
              <p className="text-sm sm:text-base font-display font-bold text-indigo-200 font-mono-num">
                {content.episodeCount}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                Total Videos
              </p>
            </div>
            <div className="rounded-xl bg-black/45 border border-[#5C1D2E]/50 px-3 py-2 text-center">
              <p className="text-sm sm:text-base font-display font-bold text-[#F1F5F9] font-mono-num">
                {creator.followerCount.toLocaleString()}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                Followers
              </p>
            </div>
          </div>
        </div>

        {/* Content Library Section */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-display font-bold text-[#F1F5F9] flex items-center gap-2">
              <Film className="w-4 h-4 text-[#E11D48]" />
              <span>Creator Video Library</span>
            </h3>

            <div className="inline-flex rounded-xl bg-black/60 border border-[#5C1D2E]/50 p-0.5">
              <button
                type="button"
                onClick={() => setLibraryView('series')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  libraryView === 'series'
                    ? 'bg-[#E11D48] text-[#FFFFFF]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Series ({content.seriesCount})
              </button>
              <button
                type="button"
                onClick={() => setLibraryView('episodes')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  libraryView === 'episodes'
                    ? 'bg-[#E11D48] text-[#FFFFFF]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Videos ({content.episodeCount})
              </button>
            </div>
          </div>

          {libraryView === 'series' ? (
            content.seriesList.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {content.seriesList.map((show) => (
                  <button
                    key={show.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectShow(show);
                    }}
                    className="group text-left rounded-2xl overflow-hidden bg-[#240A12] border border-[#5C1D2E]/50 hover:border-[#E11D48]/60 transition-all cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-[2/3] w-full bg-[#0D0B0E] overflow-hidden">
                      <SeriesThumb src={show.coverUrl} alt={show.title} />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/70 border border-[#5C1D2E]/50 text-[10px] font-bold text-[#FDA4AF]">
                        {show.category || show.genre}
                      </span>
                      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1">
                        <span className="text-[10px] font-mono-num font-semibold text-white/90 bg-black/60 px-1.5 py-0.5 rounded">
                          {show.episodes?.length || 0}{' '}
                          {(show.episodes?.length || 0) === 1 ? 'Ep' : 'Eps'}
                        </span>
                        <span className="w-7 h-7 rounded-full gold-gradient-bg text-[#FFFFFF] flex items-center justify-center shadow">
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </span>
                      </div>
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <p className="text-xs font-bold text-[#F1F5F9] line-clamp-1 group-hover:text-[#FDA4AF]">
                        {show.title}
                      </p>
                      <p className="text-[10px] text-[#94A3B8] line-clamp-2">
                        {show.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 p-6 text-center space-y-2">
                <Film className="w-6 h-6 text-[#E11D48]/50 mx-auto" />
                <p className="text-xs sm:text-sm font-semibold text-[#F1F5F9]">
                  No published series linked yet
                </p>
                <p className="text-xs text-[#94A3B8]">
                  New approved releases from {creator.displayName} will appear here as soon as they are published.
                </p>
              </div>
            )
          ) : content.episodesList.length > 0 ? (
            <div className="space-y-2">
              {content.episodesList.map((ep) => {
                const parentShow = content.seriesList.find(
                  (s) =>
                    s.seriesId === ep.seriesId ||
                    s.title.toLowerCase() === (ep.series || '').toLowerCase()
                );
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onWatchEpisode) {
                        onWatchEpisode(ep);
                      } else if (parentShow) {
                        onSelectShow(parentShow);
                      }
                    }}
                    className="w-full text-left rounded-xl bg-[#240A12] hover:bg-[#171724] border border-[#5C1D2E]/50 hover:border-[#5C1D2E]/50 p-2.5 flex items-center gap-3 transition-all cursor-pointer"
                  >
                    <div className="w-20 aspect-video rounded-lg overflow-hidden bg-[#0D0B0E] border border-[#5C1D2E]/50 shrink-0">
                      <SeriesThumb
                        src={ep.posterUrl || ep.thumbnailUrl || ep.coverImage}
                        alt={ep.title}
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="font-mono-num font-bold text-[#FDA4AF]">
                          {ep.episodeLabel}
                        </span>
                        <span className="text-white/30">•</span>
                        <span className="text-indigo-300 font-medium truncate">
                          {ep.series}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-[#F1F5F9] truncate">
                        {ep.title}
                      </p>
                      <p className="text-[11px] text-[#94A3B8] truncate">
                        {ep.duration} · +{ep.rewardCoins} Coins
                      </p>
                    </div>
                    <span className="w-8 h-8 rounded-full gold-gradient-bg text-[#FFFFFF] flex items-center justify-center shrink-0">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 p-6 text-center space-y-2">
              <Video className="w-6 h-6 text-[#E11D48]/50 mx-auto" />
              <p className="text-xs sm:text-sm font-semibold text-[#F1F5F9]">
                No published videos linked yet
              </p>
              <p className="text-xs text-[#94A3B8]">
                Approved episodes linked to {creator.handle} will appear here automatically.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-[#5C1D2E]/50 bg-[#07070B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Verified Admin-Approved Creator</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-4 rounded-xl border border-[#5C1D2E]/50 text-xs font-semibold text-[#F1F5F9] hover:border-[#E11D48]/50 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
