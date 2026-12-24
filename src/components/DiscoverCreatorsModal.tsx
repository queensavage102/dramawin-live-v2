import React, { useMemo, useState } from 'react';
import {
  Film,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getCreatorInitials, sanitizePosterUrl } from '../constants';
import { CreatorProfile, DramaEpisode, DramaSeries } from '../types';
import { getCreatorPublishedContent } from '../utils/creatorCatalog';
import { ModernShowItem } from '../utils/modernCatalog';
import { useResolvedMediaUrl } from '../utils/mediaStore';

interface DiscoverCreatorsModalProps {
  open: boolean;
  creators: CreatorProfile[];
  followedCreatorIds: string[];
  followPendingId?: string | null;
  liveShows: ModernShowItem[];
  episodes: DramaEpisode[];
  cloudSeries?: DramaSeries[];
  onClose: () => void;
  onSelectCreator: (creator: CreatorProfile) => void;
  onToggleFollow: (creator: CreatorProfile) => void | Promise<void>;
}

const MiniAvatar: React.FC<{ creator: CreatorProfile }> = ({ creator }) => {
  const resolved = useResolvedMediaUrl(sanitizePosterUrl(creator.avatarUrl || ''));
  const [failed, setFailed] = useState(false);

  if (resolved && !failed) {
    return (
      <img
        src={resolved}
        alt={creator.displayName}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-12 h-12 rounded-xl object-cover border border-[#E11D48]/50 shrink-0"
      />
    );
  }

  return (
    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-950 via-[#240A12] to-[#2E0D17] border border-[#E11D48]/50 flex items-center justify-center font-display font-bold text-sm text-[#FDA4AF] shrink-0">
      {getCreatorInitials(creator.displayName, creator.handle)}
    </div>
  );
};

export const DiscoverCreatorsModal: React.FC<DiscoverCreatorsModalProps> = ({
  open,
  creators,
  followedCreatorIds,
  followPendingId = null,
  liveShows,
  episodes,
  cloudSeries = [],
  onClose,
  onSelectCreator,
  onToggleFollow,
}) => {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'featured' | 'following'>('all');

  const followedSet = useMemo(() => new Set(followedCreatorIds), [followedCreatorIds]);

  const enrichedCreators = useMemo(() => {
    return creators
      .filter((c) => c.approved && c.isPublic)
      .map((creator) => ({
        creator,
        content: getCreatorPublishedContent(creator, liveShows, episodes, cloudSeries),
      }));
  }, [creators, liveShows, episodes, cloudSeries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedCreators.filter(({ creator, content }) => {
      if (filterMode === 'featured' && !creator.isFeatured) return false;
      if (filterMode === 'following' && !followedSet.has(creator.creatorId)) return false;
      if (!q) return true;
      const haystack = [
        creator.displayName,
        creator.handle,
        creator.bio || '',
        ...content.seriesList.map((s) => s.title),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [enrichedCreators, filterMode, followedSet, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/82 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Discover Approved Creators"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-3xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#09090E] border border-[#5C1D2E]/50 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-5 pb-4 bg-gradient-to-r from-[#121126] via-[#0B0B12] to-[#171208] border-b border-[#5C1D2E]/50 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#E11D48] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>DramaWin Creator Directory</span>
              </p>
              <h2 className="text-xl sm:text-2xl font-display font-bold text-[#F1F5F9]">
                Discover Approved Creators
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close creator directory"
              className="w-9 h-9 rounded-full bg-black/60 border border-[#5C1D2E]/50 text-[#F1F5F9] hover:border-[#E11D48]/60 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search creators, @handles, or series..."
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#07070B] border border-[#5C1D2E]/50 text-xs sm:text-sm text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#E11D48]"
              />
            </div>

            <div className="inline-flex rounded-xl bg-[#07070B] border border-[#5C1D2E]/50 p-1 gap-1 self-start sm:self-auto">
              {(
                [
                  { id: 'all', label: `All (${enrichedCreators.length})` },
                  { id: 'featured', label: 'Featured' },
                  { id: 'following', label: `Following (${followedSet.size})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    filterMode === tab.id
                      ? 'gold-gradient-bg text-[#FFFFFF]'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Creator Cards Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 p-8 text-center space-y-2">
              <Users className="w-7 h-7 text-[#E11D48]/50 mx-auto" />
              <p className="text-sm font-bold text-[#F1F5F9]">No approved creators match</p>
              <p className="text-xs text-[#94A3B8]">
                {creators.length === 0
                  ? 'Approved creators will appear here once published by the DramaWin admin.'
                  : 'Try clearing your search or switching creator filters.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filtered.map(({ creator, content }) => {
                const isFollowing = followedSet.has(creator.creatorId);
                const pending = followPendingId === creator.creatorId;
                const socialPreview = [
                  creator.socialLinks?.tiktok ? `TikTok ${creator.socialLinks.tiktok}` : '',
                  creator.socialLinks?.youtube ? `YouTube ${creator.socialLinks.youtube}` : '',
                  creator.socialLinks?.instagram ? `IG ${creator.socialLinks.instagram}` : '',
                ]
                  .filter(Boolean)
                  .slice(0, 2);

                return (
                  <div
                    key={creator.creatorId}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onClose();
                      onSelectCreator(creator);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onClose();
                        onSelectCreator(creator);
                      }
                    }}
                    className="rounded-2xl bg-gradient-to-br from-[#10101A] to-[#0B0B10] border border-white/[0.09] hover:border-[#E11D48]/55 p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer group"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <MiniAvatar creator={creator} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-sm font-display font-bold text-[#F1F5F9] group-hover:text-[#FDA4AF] truncate">
                                {creator.displayName}
                              </h3>
                              {creator.isFeatured && (
                                <span className="px-1.5 py-0.5 rounded bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[9px] font-bold uppercase text-[#FDA4AF] shrink-0">
                                  Featured
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-indigo-300 truncate">
                              {creator.handle}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={pending}
                          onClick={(e) => {
                            e.stopPropagation();
                            void onToggleFollow(creator);
                          }}
                          className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 transition-all cursor-pointer disabled:opacity-60 ${
                            isFollowing
                              ? 'bg-indigo-500/20 border border-indigo-400/50 text-indigo-100'
                              : 'gold-gradient-bg text-[#FFFFFF] hover:brightness-105'
                          }`}
                        >
                          {isFollowing ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-[#FDA4AF]" />
                              <span>Following</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Follow</span>
                            </>
                          )}
                        </button>
                      </div>

                      {socialPreview.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {socialPreview.map((txt) => (
                            <span
                              key={txt}
                              className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-[#5C1D2E]/50 text-[10px] text-[#CFC8BA] truncate max-w-[160px]"
                            >
                              {txt}
                            </span>
                          ))}
                        </div>
                      )}

                      {content.seriesList.length > 0 && (
                        <p className="text-[11px] text-[#94A3B8] line-clamp-1">
                          Series:{' '}
                          <span className="text-[#E9E4D8] font-medium">
                            {content.seriesList.map((s) => s.title).join(', ')}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1 font-mono-num text-[#FDA4AF]">
                        <Film className="w-3.5 h-3.5 text-[#E11D48]" />
                        <span>
                          {content.seriesCount} Series · {content.episodeCount} Videos
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Users className="w-3 h-3 text-indigo-300" />
                        <span>{creator.followerCount.toLocaleString()}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
