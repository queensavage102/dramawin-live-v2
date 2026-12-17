import { Timestamp } from 'firebase/firestore';

export type AppTab = 'watch' | 'foryou' | 'boost' | 'vault' | 'me';

export type WeekDayKey = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface StreakDaySpec {
  key: WeekDayKey;
  label: string;
  reward: number;
}

export interface LeaderboardPlayer {
  uid: string;
  trackingId?: string;
  username: string;
  avatar?: string;
  coins: number;
  weeklyCoins: number;
  qualified: boolean;
  streakCount: number;
  sundayBonusZar?: number;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DramaSeries {
  id: string;
  seriesId: string;
  title: string;
  category: string;
  posterUrl?: string;
  coverImage: string;
  synopsis: string;
  creatorHandle?: string;
  creatorId?: string;
  creatorName?: string;
  episodeIds: string[];
  sortOrder: number;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlayerPrivate {
  uid: string;
  trackingId?: string;
  contact: string;
  dailyGiftLastClaimed: string;
  weekKey: string;
  claimedDays: WeekDayKey[];
  watchedEpisodeIds: string[];
  lastKeepWatchingDate: string;
  lastBannerClaimAt: number;
  lastActivityDate?: string;
  lastMysteryPickDate?: string;
  openedMysteryBoxesDate?: string;
  openedMysteryBoxesToday?: number[];
  streakActivityDates?: string[];
  telegramClaimed?: boolean;
  telegramJoined?: boolean;
  adWatchCount?: number;
  claimedTasks?: Record<string, boolean>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DramaEpisode {
  id: string;
  title: string;
  series: string;
  seriesId?: string;
  category?: string;
  episodeLabel: string;
  episodeNumber?: number;
  duration: string;
  rewardCoins: number;
  posterUrl?: string;
  coverImage: string;
  thumbnailUrl?: string;
  synopsis: string;
  creatorHandle?: string;
  creatorId?: string;
  creatorName?: string;
  sponsorUrl: string;
  youtubeUrl?: string;
  videoUrl?: string;
  startTime?: number;
  endTime?: number;
  totalDurationSeconds?: number;
  sortOrder: number;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  updatedAtMs?: number;
  archiveIdentifier?: string;
  subtitles?: { start: number; end: number; text: string }[];
  isLobbyMovie?: boolean;
}

export interface CreatorSocialLinks {
  tiktok?: string;
  youtube?: string;
  instagram?: string;
  x?: string;
  website?: string;
}

export interface CreatorProfile {
  id: string;
  creatorId: string;
  displayName: string;
  handle: string;
  bio?: string;
  avatarUrl?: string;
  socialLinks?: CreatorSocialLinks;
  approved: boolean;
  isPublic: boolean;
  isFeatured: boolean;
  featuredOrder: number;
  followerCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CreatorFollowRecord {
  id: string;
  uid: string;
  creatorId: string;
  createdAt?: Timestamp;
}

export interface AppConfig {
  sponsorAdUrl: string;
  embeddedAdHtml?: string;
  poolPrizeZar: number;
  rolloverAmountZar?: number;
  poolWeekKey?: string;
  weekStartTimestamp?: number;
  lastPoolWinnerSummary?: string;
  lastWinnerUids?: string[];
  mysteryWinningBoxes?: number;
  r5WinnerUsername?: string;
  nextPickWinsR5?: boolean;
  liveTickerEnabled?: boolean;
  liveTickerNames?: string[];
  poolTargetCoins: number;
  qualificationThreshold: number;
  episodesSeeded: boolean;
  isPublic: boolean;
  updatedAt?: Timestamp;
}

export interface MysteryWinnerRecord {
  id: string;
  uid: string;
  username: string;
  contact: string;
  voucherCode: string;
  amountZar: number;
  boxNumber: number;
  createdAt?: Timestamp;
  createdAtMs?: number;
}

export type TransactionType = 'earn' | 'spend' | 'adjustment';

export type TransactionCategory =
  | 'daily-gift'
  | 'streak'
  | 'episode'
  | 'ad-break'
  | 'keep-watching'
  | 'banner'
  | 'mystery-box'
  | 'mystery-entry'
  | 'whatsapp-share'
  | 'spin-wheel'
  | 'boost'
  | 'watch-party'
  | 'coin-store'
  | 'admin-adjustment';

export interface PaystackCoinPack {
  id: string;
  name: string;
  priceUsd: number;
  priceZar: number;
  amountKobo: number;
  coins: number;
  badge?: string;
  tagline: string;
}

export interface CoinTransaction {
  id: string;
  uid: string;
  type: TransactionType;
  category: TransactionCategory | string;
  title: string;
  amount: number;
  balanceAfter: number;
  createdAt?: Timestamp;
  createdAtMs?: number;
}

export interface ToastNotice {
  id: string;
  message: string;
  coinsAwarded?: number;
  tone?: 'gold' | 'neutral' | 'error' | 'reminder';
  actionLabel?: string;
  onAction?: () => void;
}

export type PrizeWinType = 'sunday_pool' | 'mystery_r3_boost' | 'mystery_11th_jackpot';

export interface PrizeWinRecord {
  id: string;
  uid: string;
  createdByUid: string;
  username: string;
  contact?: string;
  prizeType: PrizeWinType;
  amountZar: number;
  coinsAwarded: number;
  voucherCode?: string;
  boxNumber?: number;
  rank?: number;
  weekKey?: string;
  summary: string;
  status: 'recorded' | 'paid';
  createdAt?: Timestamp;
  createdAtMs?: number;
}

export type WatchPartyEmoji = '😂' | '😱' | '❤️' | '🔥' | '👑';

export type CustomWatchPartyPaymentMethod = 'promo' | 'coins' | 'paypal' | 'paystack';

export interface PromoCodeValidationResult {
  valid: boolean;
  code: string;
  usesLeft: number;
  label?: string;
  reason?: string;
  unlimited?: boolean;
}

export interface WatchPartyRoom {
  roomId: string;
  code?: string;
  roomCode?: string;
  roomType?: 'free_library' | 'paid_custom' | 'private' | 'public';
  isPaid?: boolean;
  hostSponsored?: boolean;
  customVideoUrl?: string;
  maxGuests?: number;
  guestCount?: number;
  promoCodeUsed?: string;
  vipCode?: string;
  paymentMethod?: CustomWatchPartyPaymentMethod;
  paymentReference?: string;
  priceUsd?: number;
  coinsSpent?: number;
  hostUid: string;
  hostId?: string;
  hostName: string;
  episodeId: string;
  seriesId?: string;
  title?: string;
  episodeTitle: string;
  seriesTitle: string;
  episodeLabel: string;
  category: string;
  episodeNumber?: number;
  episodeIndex?: number;
  youtubeVideoId?: string;
  youtubeId?: string;
  dmId?: string;
  dailymotionId?: string;
  videoUrl: string;
  coverImage?: string;
  archiveIdentifier?: string;
  isPlaying: boolean;
  currentTime: number;
  basePosition?: number;
  startedAt?: number;
  playbackUpdatedAtMs: number;
  status: 'waiting' | 'playing' | 'active' | 'ended';
  isPublic: boolean;
  isPrivate?: boolean;
  maxCapacity?: number;
  viewerCount?: number;
  episodeDurations?: Record<string, number>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WatchPartyParticipant {
  roomId: string;
  uid: string;
  username: string;
  role: 'host' | 'guest';
  isReady?: boolean;
  lastSeenMs: number;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WatchPartyMessage {
  id: string;
  roomId: string;
  uid: string;
  username: string;
  text: string;
  isSuper: boolean;
  superCost: number;
  emoji?: string;
  createdAt?: Timestamp;
}

export interface WatchPartyReaction {
  id: string;
  roomId: string;
  uid: string;
  username: string;
  emoji: WatchPartyEmoji;
  isSuper: boolean;
  superCost: number;
  vipLabel?: string;
  createdAt?: Timestamp;
}
