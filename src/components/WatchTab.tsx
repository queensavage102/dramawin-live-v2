import React from 'react';
import {
  CreatorProfile,
  DramaEpisode,
  DramaSeries,
  PlayerPrivate,
  WatchPartyParticipant,
  WatchPartyRoom,
} from '../types';
import { SeriesFoldersSection } from './SeriesFoldersSection';

interface WatchTabProps {
  sections: string[];
  episodes: DramaEpisode[];
  cloudSeries?: DramaSeries[];
  catalogError?: string | null;
  privateState: PlayerPrivate;
  unlockedMovieIds?: string[];
  isAdmin?: boolean;
  referralUserId?: string;
  sponsorAdUrl?: string;
  embeddedAdHtml?: string;
  playerWeeklyCoins: number;
  playerTotalCoins: number;
  qualificationThreshold: number;
  muted: boolean;
  resumePlaybackSignal?: number;
  watchPartyRoom?: WatchPartyRoom | null;
  watchPartyRole?: 'host' | 'guest';
  watchPartyViewerCount?: number;
  watchPartyParticipants?: WatchPartyParticipant[];
  watchPartyUsername?: string;
  isWatchPartyEntryUnlocked?: boolean;
  onUnlockWatchPartyWithAd?: (room: WatchPartyRoom) => Promise<void> | void;
  onUnlockWatchPartyWithCoins?: (room: WatchPartyRoom) => Promise<boolean>;
  onOpenWatchPartyLobby?: (
    currentEpisode?: DramaEpisode | null,
    options?: { tab?: 'create' | 'join'; precreatedRoom?: WatchPartyRoom | null }
  ) => void;
  onJoinPublicWatchRoom?: (room: WatchPartyRoom) => void | Promise<void>;
  onCreateAndShareLobby?: (
    episode: DramaEpisode,
    isPublic?: boolean
  ) => Promise<WatchPartyRoom | null>;
  onLeaveWatchParty?: () => void;
  onEndWatchParty?: () => Promise<void> | void;
  onFinishWatchParty?: (finalTime?: number) => Promise<void> | void;
  onStartWatchParty?: () => Promise<void>;
  onToggleWatchPartyReady?: (isReady: boolean) => Promise<void>;
  onSyncHostPlayback?: (playback: { isPlaying: boolean; currentTime: number; basePosition?: number; startedAt?: number }) => void;
  onSwitchWatchPartyEpisode?: (episode: DramaEpisode) => Promise<void>;
  onDeductSuperReactionCoins?: (cost: number, title: string) => Promise<boolean>;
  onWatchBonusAd?: () => void;
  onNotifyWatchParty?: (message: string, tone?: 'gold' | 'neutral' | 'error') => void;
  onToggleMute: () => void;
  onAwardCoinPot: (episode: DramaEpisode, amount: number) => Promise<void>;
  onClaimGiftBoxCoins?: () => Promise<void>;
  onShareEpisode?: (episode: DramaEpisode) => void;
  onStartSponsorReward?: (
    rewardAction?: () => Promise<void>,
    options?: {
      claimLabel?: string;
      readyHeadline?: string;
      initialVisited?: boolean;
      countdownSeconds?: number;
      autoClaimOnComplete?: boolean;
      onCancel?: () => void;
    }
  ) => void;
  onClaimHeroBonus?: () => Promise<void>;
  onMarkEpisodeWatched?: (episode: DramaEpisode) => Promise<void>;
  onUnlockArchiveMovie?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onUnlockArchiveMovieWithAd?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onRecordWatchSeconds?: (deltaSeconds: number) => void;
  onRecordEpisodeCompleted?: (episodeId: string) => void;
  onPlayerOpenChange?: (isOpen: boolean) => void;
  closePlayerSignal?: number;
  onGoToBoost?: () => void;
  onOpenSpinWheel?: () => void;
  onOpenCoinStore?: () => void;
  externalWatchEpisode?: DramaEpisode | null;
  approvedCreators?: CreatorProfile[];
  followedCreatorIds?: string[];
  followPendingCreatorId?: string | null;
  onToggleFollowCreator?: (creator: CreatorProfile) => void | Promise<void>;
  onOpenCreatorProfile?: (creator: CreatorProfile) => void;
  onOpenDiscoverCreators?: () => void;
}

export const WatchTab: React.FC<WatchTabProps> = ({
  sections,
  episodes,
  cloudSeries,
  catalogError = null,
  privateState,
  unlockedMovieIds = [],
  isAdmin = false,
  referralUserId,
  sponsorAdUrl,
  embeddedAdHtml,
  playerWeeklyCoins,
  playerTotalCoins,
  qualificationThreshold,
  muted,
  resumePlaybackSignal,
  watchPartyRoom,
  watchPartyRole,
  watchPartyViewerCount,
  watchPartyParticipants,
  watchPartyUsername,
  isWatchPartyEntryUnlocked,
  onUnlockWatchPartyWithAd,
  onUnlockWatchPartyWithCoins,
  onOpenWatchPartyLobby,
  onJoinPublicWatchRoom,
  onCreateAndShareLobby,
  onLeaveWatchParty,
  onEndWatchParty,
  onFinishWatchParty,
  onStartWatchParty,
  onToggleWatchPartyReady,
  onSyncHostPlayback,
  onSwitchWatchPartyEpisode,
  onDeductSuperReactionCoins,
  onWatchBonusAd,
  onNotifyWatchParty,
  onToggleMute,
  onAwardCoinPot,
  onClaimGiftBoxCoins,
  onShareEpisode,
  onStartSponsorReward,
  onClaimHeroBonus,
  onMarkEpisodeWatched,
  onUnlockArchiveMovie,
  onUnlockArchiveMovieWithAd,
  onRecordWatchSeconds,
  onRecordEpisodeCompleted,
  onPlayerOpenChange,
  closePlayerSignal,
  onGoToBoost,
  onOpenSpinWheel,
  onOpenCoinStore,
  externalWatchEpisode = null,
  approvedCreators = [],
  followedCreatorIds = [],
  followPendingCreatorId = null,
  onToggleFollowCreator,
  onOpenCreatorProfile,
  onOpenDiscoverCreators,
}) => {
  return (
    <SeriesFoldersSection
      sections={sections}
      episodes={episodes}
      cloudSeries={cloudSeries}
      catalogError={catalogError}
      privateState={privateState}
      unlockedMovieIds={unlockedMovieIds}
      isAdmin={isAdmin}
      referralUserId={referralUserId}
      sponsorAdUrl={sponsorAdUrl}
      embeddedAdHtml={embeddedAdHtml}
      playerWeeklyCoins={playerWeeklyCoins}
      playerTotalCoins={playerTotalCoins}
      qualificationThreshold={qualificationThreshold}
      muted={muted}
      resumePlaybackSignal={resumePlaybackSignal}
      watchPartyRoom={watchPartyRoom}
      watchPartyRole={watchPartyRole}
      watchPartyViewerCount={watchPartyViewerCount}
      watchPartyParticipants={watchPartyParticipants}
      watchPartyUsername={watchPartyUsername}
      isWatchPartyEntryUnlocked={isWatchPartyEntryUnlocked}
      onUnlockWatchPartyWithAd={onUnlockWatchPartyWithAd}
      onUnlockWatchPartyWithCoins={onUnlockWatchPartyWithCoins}
      onOpenWatchPartyLobby={onOpenWatchPartyLobby}
      onJoinPublicWatchRoom={onJoinPublicWatchRoom}
      onCreateAndShareLobby={onCreateAndShareLobby}
      onLeaveWatchParty={onLeaveWatchParty}
      onEndWatchParty={onEndWatchParty}
      onFinishWatchParty={onFinishWatchParty}
      onStartWatchParty={onStartWatchParty}
      onToggleWatchPartyReady={onToggleWatchPartyReady}
      onSyncHostPlayback={onSyncHostPlayback}
      onSwitchWatchPartyEpisode={onSwitchWatchPartyEpisode}
      onDeductSuperReactionCoins={onDeductSuperReactionCoins}
      onWatchBonusAd={onWatchBonusAd}
      onNotifyWatchParty={onNotifyWatchParty}
      onToggleMute={onToggleMute}
      onAwardCoinPot={onAwardCoinPot}
      onClaimGiftBoxCoins={onClaimGiftBoxCoins}
      onShareEpisode={onShareEpisode}
      onStartSponsorReward={onStartSponsorReward}
      onClaimHeroBonus={onClaimHeroBonus}
      onMarkEpisodeWatched={onMarkEpisodeWatched}
      onUnlockArchiveMovie={onUnlockArchiveMovie}
      onUnlockArchiveMovieWithAd={onUnlockArchiveMovieWithAd}
      onRecordWatchSeconds={onRecordWatchSeconds}
      onRecordEpisodeCompleted={onRecordEpisodeCompleted}
      onPlayerOpenChange={onPlayerOpenChange}
      closePlayerSignal={closePlayerSignal}
      onGoToBoost={onGoToBoost}
      onOpenSpinWheel={onOpenSpinWheel}
      onOpenCoinStore={onOpenCoinStore}
      externalWatchEpisode={externalWatchEpisode}
      approvedCreators={approvedCreators}
      followedCreatorIds={followedCreatorIds}
      followPendingCreatorId={followPendingCreatorId}
      onToggleFollowCreator={onToggleFollowCreator}
      onOpenCreatorProfile={onOpenCreatorProfile}
      onOpenDiscoverCreators={onOpenDiscoverCreators}
    />
  );
};
