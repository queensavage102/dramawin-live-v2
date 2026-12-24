import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Coins,
  Flame,
  Pencil,
  Trophy,
} from 'lucide-react';
import { getEpisodeSeriesId } from '../constants';
import {
  DramaEpisode,
  LeaderboardPlayer,
  PlayerPrivate,
} from '../types';
import {
  AVATAR_PRESETS,
  LocalProfileExtras,
  loadLocalProfileExtras,
} from '../utils/profileExtras';

export { readProfileAvatarForLeaderboard } from '../utils/profileExtras';

interface MeTabProps {
  player: LeaderboardPlayer;
  privateState: PlayerPrivate;
  trackingId: string;
  episodes: DramaEpisode[];
  myListSeriesIds: string[];
  qualificationThreshold: number;
  poolPrizeZar: number;
  isHumanVerified?: boolean;
  profileVersion?: number;
  onToggleMyList: (seriesId: string, seriesName: string) => void;
  onGoToHome: () => void;
  onOpenCoinStore?: () => void;
  onOpenSettings: () => void;
}

const TARGET_TOURNAMENT_COINS = 500000;

export const MeTab: React.FC<MeTabProps> = ({
  player,
  privateState,
  trackingId,
  episodes,
  myListSeriesIds,
  qualificationThreshold,
  poolPrizeZar,
  isHumanVerified = false,
  profileVersion = 0,
  onToggleMyList,
  onGoToHome,
  onOpenCoinStore,
  onOpenSettings,
}) => {
  const [profileExtras, setProfileExtras] = useState<LocalProfileExtras>(() =>
    loadLocalProfileExtras(trackingId)
  );

  useEffect(() => {
    setProfileExtras(loadLocalProfileExtras(trackingId));
  }, [trackingId, profileVersion]);

  const activePreset =
    AVATAR_PRESETS.find((p) => p.id === profileExtras.avatarPresetId) || AVATAR_PRESETS[0];

  const safeTarget = Math.max(1, qualificationThreshold || TARGET_TOURNAMENT_COINS);
  const exactPct = Math.min(100, Math.max(0, (player.weeklyCoins / safeTarget) * 100));
  const formattedPct =
    player.weeklyCoins <= 0
      ? '0%'
      : exactPct < 0.1
        ? `${exactPct.toFixed(2)}%`
        : exactPct >= 100
          ? '100%'
          : `${exactPct.toFixed(1)}%`;

  const streakDaysCount = privateState.claimedDays?.length || player.streakCount || 0;

  return (
    <div className="space-y-2.5 pt-1">
      {/* Compact Profile Banner */}
      <section
        aria-label="Player Profile Summary"
        className="rounded-2xl border border-[#5C1D2E]/50 bg-gradient-to-r from-[#2E0D17] via-[#240A12] to-[#240A12] p-3.5 pr-12 flex items-center gap-3 shadow-lg shadow-black/35 relative"
      >
        <div
          className={`w-14 h-14 rounded-full ring-2 ring-[#E11D48]/55 overflow-hidden flex items-center justify-center shrink-0 bg-gradient-to-br ${activePreset.gradient}`}
        >
          {profileExtras.customAvatarDataUrl ? (
            <img
              src={profileExtras.customAvatarDataUrl}
              alt={`${player.username} avatar`}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-2xl select-none" aria-hidden="true">
              {activePreset.emoji}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-base font-display font-bold text-white truncate">
              {player.username}
            </h1>
            {isHumanVerified && (
              <BadgeCheck
                className="w-4 h-4 text-emerald-400 shrink-0"
                aria-label="Verified Player"
              />
            )}
          </div>
          <p className="text-xs text-zinc-300 truncate">{profileExtras.bio}</p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E11D48] hover:brightness-110 text-white text-[11px] font-bold transition active:scale-95 cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            <span>Edit Profile</span>
          </button>
        </div>
      </section>

      {/* Compact 3-Column Personal Stats Row */}
      <section className="grid grid-cols-3 gap-2">
        <div className="obsidian-card rounded-xl p-2.5 sm:p-3 space-y-0.5 border border-[#5C1D2E]/50">
          <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
            <span className="truncate">Wallet</span>
            <Coins className="w-3 h-3 text-[#E11D48] shrink-0" />
          </div>
          <div className="font-mono-num text-base sm:text-lg font-bold gold-gradient-text leading-tight">
            {player.coins.toLocaleString()}
          </div>
          {onOpenCoinStore ? (
            <button
              type="button"
              onClick={onOpenCoinStore}
              className="mt-0.5 text-[10px] font-bold text-rose-300 hover:text-rose-200 cursor-pointer"
            >
              + Add Coins
            </button>
          ) : (
            <p className="text-[10px] text-[#94A3B8] truncate">Coins</p>
          )}
        </div>

        <div className="obsidian-card rounded-xl p-2.5 sm:p-3 space-y-0.5 border border-[#5C1D2E]/50">
          <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
            <span className="truncate">Weekly</span>
            <Trophy className="w-3 h-3 text-[#FDA4AF] shrink-0" />
          </div>
          <div className="font-mono-num text-base sm:text-lg font-bold text-[#F1F5F9] leading-tight">
            {player.weeklyCoins.toLocaleString()}
          </div>
          <p className="text-[10px] text-[#94A3B8] truncate">
            Pool {(poolPrizeZar >= 1000 ? poolPrizeZar : poolPrizeZar * 1000).toLocaleString()}
          </p>
        </div>

        <div className="obsidian-card rounded-xl p-2.5 sm:p-3 space-y-0.5 border border-[#5C1D2E]/50">
          <div className="flex items-center justify-between text-[10px] text-[#94A3B8]">
            <span className="truncate">Streak</span>
            <Flame className="w-3 h-3 text-[#E11D48] shrink-0" />
          </div>
          <div className="font-mono-num text-base sm:text-lg font-bold text-[#F1F5F9] leading-tight">
            {streakDaysCount}/7
          </div>
          <p className="text-[10px] text-[#94A3B8] truncate">This week</p>
        </div>
      </section>

      {/* Compact Sunday Target Progress Bar */}
      <section className="obsidian-card rounded-xl px-3 py-2.5 space-y-1.5 border border-[#5C1D2E]/50">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-[#FDA4AF] truncate">
            500K Tournament Target
          </span>
          <span className="font-mono-num font-bold text-[#FDA4AF] shrink-0">
            {player.weeklyCoins.toLocaleString()} / {safeTarget.toLocaleString()} ({formattedPct})
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={Math.min(safeTarget, player.weeklyCoins)}
          aria-valuemin={0}
          aria-valuemax={safeTarget}
          className="h-2 w-full rounded-full bg-[#0D0B0E] border border-[#5C1D2E]/50 overflow-hidden"
        >
          <div
            className="h-full gold-gradient-bg rounded-full transition-all duration-500 ease-out"
            style={{ width: `${exactPct}%` }}
          />
        </div>
      </section>

      {/* Compact Saved Series Row */}
      <section className="obsidian-card rounded-xl px-3 py-2.5 space-y-2 border border-[#5C1D2E]/50">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 text-rose-400" />
            <h2 className="text-xs font-bold text-[#F1F5F9]">
              Saved Series ({myListSeriesIds.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onGoToHome}
            className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
          >
            Browse
          </button>
        </div>

        {myListSeriesIds.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {myListSeriesIds.map((sId) => {
              const matchedEp = episodes.find((ep) => getEpisodeSeriesId(ep) === sId);
              const label = matchedEp?.series || sId.replace(/^series-/, '').replace(/-/g, ' ');
              return (
                <div
                  key={sId}
                  className="rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 px-3 py-1.5 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={onGoToHome}
                    className="text-xs font-semibold text-white hover:text-rose-300 truncate text-left cursor-pointer"
                  >
                    {label}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleMyList(sId, label)}
                    className="text-[10.5px] font-medium text-zinc-400 hover:text-red-300 shrink-0 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
