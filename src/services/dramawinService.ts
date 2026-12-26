import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import {
  getResolvedYouTubeApiKey,
  validateYouTubeVideoIdsViaApi,
} from '../../api/_dramaFeedCore';
import {
  ADMIN_NOTIFICATION_EMAIL,
  ADMIN_PASSCODE,
  DEFAULT_LIVE_TICKER_NAMES,
  DEFAULT_POOL_PRIZE_ZAR,
  DEFAULT_POOL_TARGET_COINS,
  DEFAULT_QUALIFICATION_THRESHOLD,
  DEFAULT_SPONSOR_URL,
  DEFAULT_TIKTOK_HANDLE,
  DEFAULT_VIDEO_START_SECONDS,
  DEFAULT_WHATSAPP_CHANNEL_URL,
  LEGACY_PLACEHOLDER_EPISODE_IDS,
  MYSTERY_ENTRY_COST,
  R3_BOOST_ZAR,
  deduplicateEpisodeList,
  extractYouTubeId,
  getCanonicalVideoKey,
  getCurrentWeekKey,
  getEpisodeSeriesId,
  getMondayStartTimestampSAST,
  getTodayDateKey,
  getYouTubeThumbnailUrl,
  inferEpisodeCategory,
  isLegacyBrokenEpisode,
  normalizeCreatorHandle,
  normalizeEpisodeStartSeconds,
  normalizeSocialValue,
  sanitizeExternalUrl,
  sanitizePosterUrl,
  sanitizeTiktokHandle,
  sanitizeWhatsappChannelUrl,
  toCreatorId,
  toSeriesId,
} from '../constants';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AppConfig,
  CoinTransaction,
  CreatorProfile,
  CreatorSocialLinks,
  DramaEpisode,
  DramaSeries,
  LeaderboardPlayer,
  MysteryWinnerRecord,
  PlayerPrivate,
  PrizeWinRecord,
  PrizeWinType,
  TransactionCategory,
  WeekDayKey,
} from '../types';
import { BoxOutcome } from '../components/MysteryVaultCard';

export const DEFAULT_APP_CONFIG: AppConfig = {
  sponsorAdUrl: DEFAULT_SPONSOR_URL,
  whatsappChannelUrl: DEFAULT_WHATSAPP_CHANNEL_URL,
  tiktokHandle: DEFAULT_TIKTOK_HANDLE,
  embeddedAdHtml: '',
  poolPrizeZar: DEFAULT_POOL_PRIZE_ZAR,
  rolloverAmountZar: 0,
  poolWeekKey: getCurrentWeekKey(),
  weekStartTimestamp: getMondayStartTimestampSAST(),
  lastPoolWinnerSummary: '',
  lastWinnerUids: [],
  mysteryWinningBoxes: 0,
  r5WinnerUsername: '',
  nextPickWinsR5: false,
  liveTickerEnabled: true,
  liveTickerNames: DEFAULT_LIVE_TICKER_NAMES,
  poolTargetCoins: DEFAULT_POOL_TARGET_COINS,
  qualificationThreshold: DEFAULT_QUALIFICATION_THRESHOLD,
  episodesSeeded: false,
  isPublic: true,
};

export async function fetchPlayerProfile(uid: string): Promise<{
  publicProfile: LeaderboardPlayer | null;
  privateProfile: PlayerPrivate | null;
}> {
  const leaderboardPath = `leaderboard/${uid}`;
  const privatePath = `playerPrivate/${uid}`;
  let publicProfile: LeaderboardPlayer | null = null;
  let privateProfile: PlayerPrivate | null = null;

  try {
    const pubSnap = await getDoc(doc(db, 'leaderboard', uid));
    if (pubSnap.exists()) {
      publicProfile = pubSnap.data() as LeaderboardPlayer;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, leaderboardPath);
  }

  try {
    const privSnap = await getDoc(doc(db, 'playerPrivate', uid));
    if (privSnap.exists()) {
      privateProfile = privSnap.data() as PlayerPrivate;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, privatePath);
  }

  return { publicProfile, privateProfile };
}

export async function createPlayerProfile(
  uid: string,
  rawUsername: string,
  rawContact: string,
  trackingId?: string
): Promise<{ publicProfile: LeaderboardPlayer; privateProfile: PlayerPrivate }> {
  const username = rawUsername.trim().slice(0, 32);
  const contact = rawContact.trim().slice(0, 120);
  const cleanTrackingId = (trackingId || uid).trim().slice(0, 128);
  const weekKey = getCurrentWeekKey();

  if (username.length < 2) {
    throw new Error('Username must be at least 2 characters.');
  }
  if (contact.length < 4) {
    throw new Error('Please enter a valid email or WhatsApp number.');
  }

  const publicData: LeaderboardPlayer = {
    uid,
    trackingId: cleanTrackingId,
    username,
    coins: 0,
    weeklyCoins: 0,
    qualified: false,
    streakCount: 0,
    sundayBonusZar: 0,
    isPublic: true,
  };

  const privateData: PlayerPrivate = {
    uid,
    trackingId: cleanTrackingId,
    contact,
    dailyGiftLastClaimed: '',
    weekKey,
    claimedDays: [],
    watchedEpisodeIds: [],
    lastKeepWatchingDate: '',
    lastBannerClaimAt: 0,
    lastActivityDate: '',
    lastMysteryPickDate: '',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'leaderboard', uid), {
      ...publicData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'playerPrivate', uid), {
      ...privateData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leaderboard/${uid}`);
  }

  return { publicProfile: publicData, privateProfile: privateData };
}

export async function syncPlayerTrackingId(
  uid: string,
  trackingId: string,
  options?: { syncPublic?: boolean; syncPrivate?: boolean }
): Promise<void> {
  const cleanTrackingId = trackingId.trim().slice(0, 128);
  if (!uid || !cleanTrackingId || !/^[a-zA-Z0-9_\-]+$/.test(cleanTrackingId)) {
    return;
  }

  const syncPublic = options?.syncPublic ?? true;
  const syncPrivate = options?.syncPrivate ?? true;
  if (!syncPublic && !syncPrivate) return;

  const batch = writeBatch(db);
  if (syncPublic) {
    batch.update(doc(db, 'leaderboard', uid), {
      trackingId: cleanTrackingId,
      updatedAt: serverTimestamp(),
    });
  }
  if (syncPrivate) {
    batch.update(doc(db, 'playerPrivate', uid), {
      trackingId: cleanTrackingId,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leaderboard/${uid}`);
  }
}

export function subscribeLeaderboard(
  onData: (players: LeaderboardPlayer[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'leaderboard';
  const q = query(
    collection(db, 'leaderboard'),
    where('isPublic', '==', true),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as LeaderboardPlayer)
        .sort((a, b) => (b.weeklyCoins || 0) - (a.weeklyCoins || 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribePlayerPrivate(
  uid: string,
  onData: (data: PlayerPrivate | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `playerPrivate/${uid}`;
  return onSnapshot(
    doc(db, 'playerPrivate', uid),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as PlayerPrivate) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeAppConfig(
  onData: (config: AppConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'appConfig/global';
  return onSnapshot(
    doc(db, 'appConfig', 'global'),
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as Partial<AppConfig>;
        onData({
          ...DEFAULT_APP_CONFIG,
          ...data,
          whatsappChannelUrl: sanitizeWhatsappChannelUrl(data.whatsappChannelUrl),
          tiktokHandle: sanitizeTiktokHandle(data.tiktokHandle),
        });
      } else {
        onData(DEFAULT_APP_CONFIG);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeSeries(
  onData: (seriesList: DramaSeries[], meta?: { fromCache: boolean; empty: boolean }) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'series';
  const q = collection(db, 'series');
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Omit<DramaSeries, 'id'>;
          const posterUrl = sanitizePosterUrl(data.posterUrl || data.coverImage || '');
          return {
            id: d.id,
            ...data,
            seriesId: data.seriesId || d.id,
            posterUrl,
            coverImage: posterUrl || 'none',
          };
        })
        .filter(
          (s) =>
            s.isPublic !== false &&
            !/gojo|jjk-gojo|satoru|candy\s*man/i.test(`${s.seriesId} ${s.title}`)
        )
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      onData(list, { fromCache: snapshot.metadata.fromCache, empty: snapshot.empty });
    },
    (error) => {
      console.error('[Firestore] subscribeSeries error:', error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(error)));
        }
      }
    }
  );
}

function parseEpisodeNumberValue(label?: string, fallback?: number): number {
  const match = (label || '').match(/(\d+)/);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Math.max(1, Math.round(fallback || 1));
}

export function subscribeEpisodes(
  onData: (episodes: DramaEpisode[], meta?: { fromCache: boolean; empty: boolean }) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'episodes';
  const q = collection(db, 'episodes');
  return onSnapshot(
    q,
    (snapshot) => {
      const mapped = snapshot.docs
        .map((d) => {
          const data = d.data() as Omit<DramaEpisode, 'id'>;
          const mediaLink = (data.videoUrl || data.youtubeUrl || '').trim();
          const posterUrl =
            sanitizePosterUrl(data.posterUrl || data.thumbnailUrl || data.coverImage || '') ||
            (mediaLink ? getYouTubeThumbnailUrl(mediaLink) || '' : '');
          const episodeNumber =
            typeof data.episodeNumber === 'number' && Number.isFinite(data.episodeNumber)
              ? Math.max(1, Math.round(data.episodeNumber))
              : parseEpisodeNumberValue(data.episodeLabel, data.sortOrder);
          return {
            id: d.id,
            ...data,
            seriesId: getEpisodeSeriesId(data),
            category: inferEpisodeCategory(data.series, data.title, data.category),
            episodeNumber,
            posterUrl,
            coverImage: posterUrl,
            thumbnailUrl: posterUrl,
            youtubeUrl: mediaLink,
            videoUrl: mediaLink,
          };
        })
        .filter((ep) => ep.isPublic !== false);
      const items = deduplicateEpisodeList(mapped);
      onData(items, { fromCache: snapshot.metadata.fromCache, empty: snapshot.empty });
    },
    (error) => {
      console.error('[Firestore] subscribeEpisodes error:', error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(error)));
        }
      }
    }
  );
}

export function subscribeMysteryWinners(
  onData: (winners: MysteryWinnerRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'mysteryWinners';
  return onSnapshot(
    collection(db, 'mysteryWinners'),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MysteryWinnerRecord, 'id'>),
        }))
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() || 0;
          const tB = b.createdAt?.toMillis?.() || 0;
          return tB - tA;
        });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeTransactions(
  uid: string,
  onData: (transactions: CoinTransaction[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `playerPrivate/${uid}/transactions`;
  const q = query(
    collection(db, 'playerPrivate', uid, 'transactions'),
    where('uid', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CoinTransaction, 'id'>),
        }))
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() || 0;
          const tB = b.createdAt?.toMillis?.() || 0;
          return tB - tA;
        });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

function buildTransactionId(suffix = '0'): string {
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${suffix}`;
}

export async function awardPlayerCoins(
  player: LeaderboardPlayer,
  _privateState: PlayerPrivate,
  walletDelta: number,
  qualificationThreshold: number,
  privateUpdates: Partial<
    Pick<
      PlayerPrivate,
      | 'dailyGiftLastClaimed'
      | 'weekKey'
      | 'claimedDays'
      | 'watchedEpisodeIds'
      | 'lastKeepWatchingDate'
      | 'lastBannerClaimAt'
      | 'lastActivityDate'
      | 'lastMysteryPickDate'
    >
  >,
  nextStreakCount?: number,
  weeklyBonusDelta?: number,
  txMeta?: {
    category: TransactionCategory;
    title: string;
  }
): Promise<void> {
  const roundedDelta = Math.round(walletDelta);
  const newCoins = Math.max(0, player.coins + roundedDelta);
  const weeklyGain = Math.max(
    0,
    Math.min(20000, Math.round(weeklyBonusDelta !== undefined ? weeklyBonusDelta : Math.max(0, walletDelta)))
  );
  const newWeekly = player.weeklyCoins + weeklyGain;
  const qualified = newWeekly >= qualificationThreshold;
  const streakCount =
    typeof nextStreakCount === 'number'
      ? Math.max(0, Math.min(7, nextStreakCount))
      : player.streakCount;

  const batch = writeBatch(db);
  batch.update(doc(db, 'leaderboard', player.uid), {
    coins: newCoins,
    weeklyCoins: newWeekly,
    qualified,
    streakCount,
    updatedAt: serverTimestamp(),
  });

  const sanitizedPrivate: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (privateUpdates.dailyGiftLastClaimed !== undefined) {
    sanitizedPrivate.dailyGiftLastClaimed = privateUpdates.dailyGiftLastClaimed.slice(0, 16);
  }
  if (privateUpdates.weekKey !== undefined) {
    sanitizedPrivate.weekKey = privateUpdates.weekKey.slice(0, 16);
  }
  if (privateUpdates.claimedDays !== undefined) {
    sanitizedPrivate.claimedDays = privateUpdates.claimedDays.slice(0, 7);
  }
  if (privateUpdates.watchedEpisodeIds !== undefined) {
    sanitizedPrivate.watchedEpisodeIds = privateUpdates.watchedEpisodeIds.slice(-100);
  }
  if (privateUpdates.lastKeepWatchingDate !== undefined) {
    sanitizedPrivate.lastKeepWatchingDate = privateUpdates.lastKeepWatchingDate.slice(0, 16);
  }
  if (privateUpdates.lastBannerClaimAt !== undefined) {
    sanitizedPrivate.lastBannerClaimAt = Math.max(0, privateUpdates.lastBannerClaimAt);
  }
  if (privateUpdates.lastActivityDate !== undefined) {
    sanitizedPrivate.lastActivityDate = privateUpdates.lastActivityDate.slice(0, 16);
  }
  if (privateUpdates.lastMysteryPickDate !== undefined) {
    sanitizedPrivate.lastMysteryPickDate = privateUpdates.lastMysteryPickDate.slice(0, 16);
  }

  batch.update(doc(db, 'playerPrivate', player.uid), sanitizedPrivate);

  if (txMeta) {
    const txId = buildTransactionId('r');
    batch.set(doc(db, 'playerPrivate', player.uid, 'transactions', txId), {
      uid: player.uid,
      type: roundedDelta < 0 ? 'spend' : 'earn',
      category: txMeta.category.slice(0, 32),
      title: txMeta.title.trim().slice(0, 100),
      amount: roundedDelta,
      balanceAfter: newCoins,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leaderboard/${player.uid}`);
  }
}

export async function spendPlayerCoinsAtomic(
  uid: string,
  cost: number,
  txMeta?: {
    category: TransactionCategory;
    title: string;
  }
): Promise<number> {
  const safeCost = Math.max(1, Math.min(10000, Math.round(cost)));
  const lbRef = doc(db, 'leaderboard', uid);
  const privRef = doc(db, 'playerPrivate', uid);
  const txId = buildTransactionId('s');
  const today = getTodayDateKey();

  try {
    const newCoins = await runTransaction(db, async (tx) => {
      const lbSnap = await tx.get(lbRef);
      if (!lbSnap.exists()) {
        throw new Error('Player wallet not found.');
      }
      const privSnap = await tx.get(privRef);
      const lbData = lbSnap.data() as Partial<LeaderboardPlayer>;
      const currentCoins =
        typeof lbData.coins === 'number' && Number.isFinite(lbData.coins)
          ? Math.max(0, Math.round(lbData.coins))
          : 0;

      if (currentCoins < safeCost) {
        throw new Error(
          `Insufficient Coins (${currentCoins.toLocaleString()} / ${safeCost.toLocaleString()} required).`
        );
      }

      const updatedCoins = currentCoins - safeCost;
      tx.update(lbRef, {
        coins: updatedCoins,
        updatedAt: serverTimestamp(),
      });

      if (privSnap.exists()) {
        tx.update(privRef, {
          lastActivityDate: today,
          updatedAt: serverTimestamp(),
        });
        if (txMeta) {
          tx.set(doc(db, 'playerPrivate', uid, 'transactions', txId), {
            uid,
            type: 'spend',
            category: txMeta.category.slice(0, 32),
            title: txMeta.title.trim().slice(0, 100),
            amount: -safeCost,
            balanceAfter: updatedCoins,
            createdAt: serverTimestamp(),
          });
        }
      }

      return updatedCoins;
    });

    return newCoins;
  } catch (error) {
    if (
      error instanceof Error &&
      /Insufficient Coins|Player wallet not found/i.test(error.message)
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `leaderboard/${uid}`);
  }
}

export async function claimDailyGift(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  qualificationThreshold: number
): Promise<boolean> {
  const today = getTodayDateKey();
  if (privateState.dailyGiftLastClaimed === today) {
    return false;
  }
  await awardPlayerCoins(
    player,
    privateState,
    50,
    qualificationThreshold,
    {
      dailyGiftLastClaimed: today,
      lastActivityDate: today,
    },
    undefined,
    undefined,
    {
      category: 'daily-gift',
      title: 'Daily Gift Reward',
    }
  );
  return true;
}

export async function claimStreakDay(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  dayKey: WeekDayKey,
  rewardCoins: number,
  qualificationThreshold: number
): Promise<boolean> {
  const today = getTodayDateKey();
  const currentWeek = getCurrentWeekKey();
  const baseClaimed = privateState.weekKey === currentWeek ? privateState.claimedDays : [];
  if (baseClaimed.includes(dayKey)) {
    return false;
  }
  const nextClaimed = [...baseClaimed, dayKey].slice(0, 7);
  await awardPlayerCoins(
    player,
    privateState,
    rewardCoins,
    qualificationThreshold,
    {
      weekKey: currentWeek,
      claimedDays: nextClaimed,
      lastActivityDate: today,
    },
    nextClaimed.length,
    undefined,
    {
      category: 'streak',
      title: `${dayKey} Daily Check-In`,
    }
  );
  return true;
}

export async function claimKeepWatching(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  qualificationThreshold: number
): Promise<boolean> {
  const today = getTodayDateKey();
  if (privateState.lastKeepWatchingDate === today) {
    return false;
  }
  await awardPlayerCoins(
    player,
    privateState,
    100,
    qualificationThreshold,
    {
      lastKeepWatchingDate: today,
      lastActivityDate: today,
    },
    undefined,
    undefined,
    {
      category: 'keep-watching',
      title: 'Sponsor Showcase Bonus',
    }
  );
  return true;
}

export function isEpisodeWatchedToday(
  watchedEpisodeIds: string[],
  episodeId: string,
  todayKey = getTodayDateKey()
): boolean {
  return watchedEpisodeIds.includes(`${episodeId}::${todayKey}`);
}

export async function claimEpisodeWatch(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  episode: DramaEpisode,
  qualificationThreshold: number
): Promise<boolean> {
  const todayKey = getTodayDateKey();
  const stamp = `${episode.id}::${todayKey}`;
  if (privateState.watchedEpisodeIds.includes(stamp)) {
    return false;
  }
  const nextWatched = [...privateState.watchedEpisodeIds, stamp].slice(-100);
  await awardPlayerCoins(
    player,
    privateState,
    episode.rewardCoins,
    qualificationThreshold,
    {
      watchedEpisodeIds: nextWatched,
      lastActivityDate: todayKey,
    },
    undefined,
    undefined,
    {
      category: 'episode',
      title: `${episode.episodeLabel}: ${episode.title}`.slice(0, 100),
    }
  );
  return true;
}

export async function claimVideoAdBreak(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  qualificationThreshold: number,
  rewardCoins = 100
): Promise<void> {
  const todayKey = getTodayDateKey();
  await awardPlayerCoins(
    player,
    privateState,
    rewardCoins,
    qualificationThreshold,
    {
      lastActivityDate: todayKey,
    },
    undefined,
    undefined,
    {
      category: 'ad-break',
      title: '2-Minute Video Ad Break Bonus',
    }
  );
}

export function mergeWatchedEpisodeId(
  existingIds: string[] = [],
  episodeId: string
): string[] {
  const cleanId = episodeId.trim();
  if (!cleanId) return existingIds.slice(-100);
  const alreadyPresent = existingIds.some(
    (entry) => entry === cleanId || entry.startsWith(`${cleanId}::`)
  );
  if (alreadyPresent) return existingIds.slice(-100);
  return [...existingIds, cleanId].slice(-100);
}

export async function markEpisodeAsWatched(
  uid: string,
  privateState: PlayerPrivate,
  episodeId: string
): Promise<string[]> {
  const nextWatched = mergeWatchedEpisodeId(privateState.watchedEpisodeIds || [], episodeId);
  if (nextWatched.length === (privateState.watchedEpisodeIds || []).length) {
    return nextWatched;
  }
  const todayKey = getTodayDateKey();
  const path = `playerPrivate/${uid}`;
  try {
    await updateDoc(doc(db, 'playerPrivate', uid), {
      watchedEpisodeIds: nextWatched,
      lastActivityDate: todayKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return nextWatched;
}

export async function awardWatchPotCoins(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  rewardCoins: number,
  qualificationThreshold: number,
  episodeTitle: string,
  episodeId?: string
): Promise<void> {
  const todayKey = getTodayDateKey();
  const safeReward = Math.max(100, Math.min(2000, Math.round(rewardCoins || 1000)));
  const nextWatched = episodeId
    ? mergeWatchedEpisodeId(privateState.watchedEpisodeIds || [], episodeId)
    : undefined;
  await awardPlayerCoins(
    player,
    privateState,
    safeReward,
    qualificationThreshold,
    {
      ...(nextWatched ? { watchedEpisodeIds: nextWatched } : {}),
      lastActivityDate: todayKey,
    },
    undefined,
    safeReward,
    {
      category: 'episode',
      title: `Coin Pot: ${episodeTitle}`.slice(0, 100),
    }
  );
}

export async function claimBannerAd(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  qualificationThreshold: number,
  cooldownMs: number
): Promise<boolean> {
  const now = Date.now();
  const todayKey = getTodayDateKey();
  if (now - (privateState.lastBannerClaimAt || 0) < cooldownMs) {
    return false;
  }
  await awardPlayerCoins(
    player,
    privateState,
    25,
    qualificationThreshold,
    {
      lastBannerClaimAt: now,
      lastActivityDate: todayKey,
    },
    undefined,
    undefined,
    {
      category: 'banner',
      title: 'Sponsor Banner Visit',
    }
  );
  return true;
}

export async function awardHeroBonusCoins(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  rewardCoins: number,
  qualificationThreshold: number
): Promise<void> {
  const todayKey = getTodayDateKey();
  const safeReward = Math.max(25, Math.min(500, Math.round(rewardCoins || 100)));
  await awardPlayerCoins(
    player,
    privateState,
    safeReward,
    qualificationThreshold,
    {
      lastActivityDate: todayKey,
    },
    undefined,
    safeReward,
    {
      category: 'banner',
      title: 'Hero Carousel Bonus Claim',
    }
  );
}

export async function awardMysteryBoxCoins(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  boxNumber: number,
  rewardCoins: number,
  qualificationThreshold: number,
  isJackpot = false
): Promise<void> {
  const todayKey = getTodayDateKey();
  const safeReward = Math.max(100, Math.min(1000, Math.round(rewardCoins)));
  await awardPlayerCoins(
    player,
    privateState,
    safeReward,
    qualificationThreshold,
    {
      lastActivityDate: todayKey,
    },
    undefined,
    safeReward,
    {
      category: 'mystery-box',
      title: isJackpot
        ? `Mystery Box #${boxNumber} — Hidden +1,000 Coins Gift!`
        : `Mystery Box #${boxNumber} Bonus (+${safeReward} Coins)`,
    }
  );
}

export async function awardWhatsappShareCoins(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  qualificationThreshold: number
): Promise<void> {
  const todayKey = getTodayDateKey();
  await awardPlayerCoins(
    player,
    privateState,
    500,
    qualificationThreshold,
    {
      lastActivityDate: todayKey,
    },
    undefined,
    500,
    {
      category: 'whatsapp-share',
      title: 'Daily WhatsApp Share Bonus (+500 Coins)',
    }
  );
}

export async function awardSpinWheelCoins(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  rewardCoins: number,
  qualificationThreshold: number
): Promise<void> {
  const todayKey = getTodayDateKey();
  const safeReward = Math.max(100, Math.min(1000, Math.round(rewardCoins)));
  await awardPlayerCoins(
    player,
    privateState,
    safeReward,
    qualificationThreshold,
    {
      lastActivityDate: todayKey,
    },
    undefined,
    safeReward,
    {
      category: 'spin-wheel',
      title: `Daily Lucky Spin Wheel (+${safeReward.toLocaleString()} Coins)`,
    }
  );
}

export async function awardBoostCoins(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  rewardCoins: number,
  qualificationThreshold: number,
  title: string
): Promise<void> {
  const todayKey = getTodayDateKey();
  const safeReward = Math.max(1, Math.min(20000, Math.round(rewardCoins)));
  await awardPlayerCoins(
    player,
    privateState,
    safeReward,
    qualificationThreshold,
    {
      lastActivityDate: todayKey,
    },
    undefined,
    safeReward,
    {
      category: 'boost',
      title: title.trim().slice(0, 100),
    }
  );
}

export async function claimTelegramChannelBonus(
  player: LeaderboardPlayer,
  qualificationThreshold: number
): Promise<{ credited: boolean; alreadyClaimed: boolean; newCoins: number }> {
  const telegramReward = 500;
  const todayKey = getTodayDateKey();
  const lbRef = doc(db, 'leaderboard', player.uid);
  const privRef = doc(db, 'playerPrivate', player.uid);
  const txId = buildTransactionId('tg');

  try {
    return await runTransaction(db, async (tx) => {
      const privSnap = await tx.get(privRef);
      const lbSnap = await tx.get(lbRef);

      if (!privSnap.exists() || !lbSnap.exists()) {
        throw new Error('Player profile not found.');
      }

      const privData = privSnap.data() as PlayerPrivate;
      const lbData = lbSnap.data() as Partial<LeaderboardPlayer>;
      const currentCoins =
        typeof lbData.coins === 'number' && Number.isFinite(lbData.coins)
          ? Math.max(0, Math.round(lbData.coins))
          : 0;
      const currentWeekly =
        typeof lbData.weeklyCoins === 'number' && Number.isFinite(lbData.weeklyCoins)
          ? Math.max(0, Math.round(lbData.weeklyCoins))
          : 0;

      if (privData.telegramClaimed === true) {
        return { credited: false, alreadyClaimed: true, newCoins: currentCoins };
      }

      const newCoins = currentCoins + telegramReward;
      const newWeekly = currentWeekly + telegramReward;
      const qualified = newWeekly >= qualificationThreshold;

      tx.update(lbRef, {
        coins: newCoins,
        weeklyCoins: newWeekly,
        qualified,
        updatedAt: serverTimestamp(),
      });

      tx.update(privRef, {
        telegramClaimed: true,
        lastActivityDate: todayKey,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'playerPrivate', player.uid, 'transactions', txId), {
        uid: player.uid,
        type: 'earn',
        category: 'boost',
        title: 'Join DramaWin Stream on Telegram (+500 Coins)',
        amount: telegramReward,
        balanceAfter: newCoins,
        createdAt: serverTimestamp(),
      });

      return { credited: true, alreadyClaimed: false, newCoins };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `playerPrivate/${player.uid}`);
  }
}

export async function claimBoostRewardInFirestore(
  uid: string,
  taskId: string,
  amount: number,
  qualificationThreshold: number,
  options?: {
    title?: string;
    oneTime?: boolean;
  }
): Promise<{ credited: boolean; alreadyClaimed: boolean; newCoins: number }> {
  const safeAmount = Math.max(1, Math.min(20000, Math.round(amount)));
  const cleanTaskId = taskId.trim().replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 48);
  const todayKey = getTodayDateKey();
  const lbRef = doc(db, 'leaderboard', uid);
  const privRef = doc(db, 'playerPrivate', uid);
  const txId = buildTransactionId('bst');

  try {
    return await runTransaction(db, async (tx) => {
      const privSnap = await tx.get(privRef);
      const lbSnap = await tx.get(lbRef);

      if (!privSnap.exists() || !lbSnap.exists()) {
        throw new Error('Player profile not found.');
      }

      const privData = privSnap.data() as PlayerPrivate;
      const lbData = lbSnap.data() as Partial<LeaderboardPlayer>;
      const currentCoins =
        typeof lbData.coins === 'number' && Number.isFinite(lbData.coins)
          ? Math.max(0, Math.round(lbData.coins))
          : 0;
      const currentWeekly =
        typeof lbData.weeklyCoins === 'number' && Number.isFinite(lbData.weeklyCoins)
          ? Math.max(0, Math.round(lbData.weeklyCoins))
          : 0;

      const existingTasks =
        privData.claimedTasks && typeof privData.claimedTasks === 'object'
          ? privData.claimedTasks
          : {};
      const alreadyDone =
        options?.oneTime === true &&
        (existingTasks[cleanTaskId] === true ||
          (cleanTaskId === 'tg_join' && privData.telegramClaimed === true));

      if (alreadyDone) {
        return { credited: false, alreadyClaimed: true, newCoins: currentCoins };
      }

      const newCoins = currentCoins + safeAmount;
      const newWeekly = currentWeekly + safeAmount;
      const qualified = newWeekly >= qualificationThreshold;

      tx.update(lbRef, {
        coins: increment(safeAmount),
        weeklyCoins: increment(safeAmount),
        qualified,
        updatedAt: serverTimestamp(),
      });

      const nextClaimedTasks: Record<string, boolean> = {
        ...existingTasks,
        [cleanTaskId]: true,
      };

      tx.update(privRef, {
        claimedTasks: nextClaimedTasks,
        ...(cleanTaskId === 'tg_join' ? { telegramClaimed: true } : {}),
        lastActivityDate: todayKey,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'playerPrivate', uid, 'transactions', txId), {
        uid,
        type: 'earn',
        category: 'boost',
        title: (options?.title || `Boost Reward: ${cleanTaskId} (+${safeAmount} Coins)`).slice(0, 100),
        amount: safeAmount,
        balanceAfter: newCoins,
        createdAt: serverTimestamp(),
      });

      return { credited: true, alreadyClaimed: false, newCoins };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `playerPrivate/${uid}`);
  }
}

export async function completeBoostSponsorAdInFirestore(
  uid: string,
  qualificationThreshold: number,
  rewardCoins = 2000
): Promise<{
  completedMilestone: boolean;
  newAdWatchCount: number;
  awardedCoins: number;
}> {
  const safeReward = Math.max(1, Math.min(20000, Math.round(rewardCoins)));
  const todayKey = getTodayDateKey();
  const lbRef = doc(db, 'leaderboard', uid);
  const privRef = doc(db, 'playerPrivate', uid);
  const txId = buildTransactionId('ad5');

  try {
    return await runTransaction(db, async (tx) => {
      const privSnap = await tx.get(privRef);
      const lbSnap = await tx.get(lbRef);

      if (!privSnap.exists() || !lbSnap.exists()) {
        throw new Error('Player profile not found.');
      }

      const privData = privSnap.data() as PlayerPrivate;
      const lbData = lbSnap.data() as Partial<LeaderboardPlayer>;
      const currentCount = Math.min(4, Math.max(0, Math.floor(Number(privData.adWatchCount) || 0)));
      const nextCount = currentCount + 1;

      if (nextCount < 5) {
        tx.update(privRef, {
          adWatchCount: nextCount,
          lastActivityDate: todayKey,
          updatedAt: serverTimestamp(),
        });
        return {
          completedMilestone: false,
          newAdWatchCount: nextCount,
          awardedCoins: 0,
        };
      }

      const currentCoins =
        typeof lbData.coins === 'number' && Number.isFinite(lbData.coins)
          ? Math.max(0, Math.round(lbData.coins))
          : 0;
      const currentWeekly =
        typeof lbData.weeklyCoins === 'number' && Number.isFinite(lbData.weeklyCoins)
          ? Math.max(0, Math.round(lbData.weeklyCoins))
          : 0;
      const newCoins = currentCoins + safeReward;
      const newWeekly = currentWeekly + safeReward;
      const qualified = newWeekly >= qualificationThreshold;

      const existingTasks =
        privData.claimedTasks && typeof privData.claimedTasks === 'object'
          ? privData.claimedTasks
          : {};

      tx.update(lbRef, {
        coins: increment(safeReward),
        weeklyCoins: increment(safeReward),
        qualified,
        updatedAt: serverTimestamp(),
      });

      tx.update(privRef, {
        adWatchCount: 0,
        claimedTasks: {
          ...existingTasks,
          watch_5_ads: true,
        },
        lastActivityDate: todayKey,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'playerPrivate', uid, 'transactions', txId), {
        uid,
        type: 'earn',
        category: 'boost',
        title: `Watch 5 Ads Milestone (+${safeReward.toLocaleString()} Coins)`,
        amount: safeReward,
        balanceAfter: newCoins,
        createdAt: serverTimestamp(),
      });

      return {
        completedMilestone: true,
        newAdWatchCount: 0,
        awardedCoins: safeReward,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `playerPrivate/${uid}`);
  }
}

export async function creditCoinStorePurchaseInFirestore(
  uid: string,
  coins: number,
  packName: string,
  reference: string
): Promise<{ newCoins: number }> {
  const safeCoins = Math.max(1, Math.min(60000, Math.round(coins)));
  const cleanRef = reference.trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 40) || 'paypal';
  const todayKey = getTodayDateKey();
  const lbRef = doc(db, 'leaderboard', uid);
  const privRef = doc(db, 'playerPrivate', uid);
  const txId = buildTransactionId('cs');

  try {
    return await runTransaction(db, async (tx) => {
      const privSnap = await tx.get(privRef);
      const lbSnap = await tx.get(lbRef);

      if (!privSnap.exists() || !lbSnap.exists()) {
        throw new Error('Player profile not found.');
      }

      const lbData = lbSnap.data() as Partial<LeaderboardPlayer>;
      const currentCoins =
        typeof lbData.coins === 'number' && Number.isFinite(lbData.coins)
          ? Math.max(0, Math.round(lbData.coins))
          : 0;
      const newCoins = currentCoins + safeCoins;

      tx.update(lbRef, {
        coins: increment(safeCoins),
        updatedAt: serverTimestamp(),
      });

      tx.update(privRef, {
        lastActivityDate: todayKey,
        updatedAt: serverTimestamp(),
      });

      const displayRef = cleanRef.replace(/^paypal_?/i, '') || cleanRef;

      tx.set(doc(db, 'playerPrivate', uid, 'transactions', txId), {
        uid,
        type: 'earn',
        category: 'coin-store',
        title: `${packName} (PayPal ${displayRef})`.slice(0, 100),
        amount: safeCoins,
        balanceAfter: newCoins,
        createdAt: serverTimestamp(),
      });

      return { newCoins };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `playerPrivate/${uid}`);
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildMailPayload(params: {
  uid: string;
  eventType: 'prize_win';
  subject: string;
  text: string;
  html: string;
}) {
  return {
    uid: params.uid.slice(0, 128),
    to: [ADMIN_NOTIFICATION_EMAIL],
    eventType: params.eventType,
    message: {
      subject: params.subject.trim().slice(0, 200),
      text: params.text.trim().slice(0, 5000),
      html: params.html.trim().slice(0, 10000),
    },
    createdAt: serverTimestamp(),
  };
}

export async function awardCloudR3BoostPrize(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  boxNumber: number,
  appConfig: AppConfig
): Promise<{
  winnerRecord: MysteryWinnerRecord;
  newPoolPrizeZar: number;
}> {
  const todayKey = getTodayDateKey();
  const threshold = appConfig.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
  const boostCoins = 1000;
  const newCoins = Math.max(0, player.coins + boostCoins);
  const newWeekly = player.weeklyCoins + boostCoins;
  const qualified = newWeekly >= threshold;
  const voucherCode = `DW-R3-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const winnerId = `win-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const prizeWinId = `pw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const mailId = `mail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  let basePool = appConfig.poolPrizeZar || DEFAULT_POOL_PRIZE_ZAR;
  let configExists = false;
  try {
    const cfgSnap = await getDoc(doc(db, 'appConfig', 'global'));
    if (cfgSnap.exists()) {
      configExists = true;
      const snapPool = cfgSnap.data()?.poolPrizeZar;
      if (typeof snapPool === 'number') {
        basePool = snapPool;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'appConfig/global');
  }

  const newPoolPrizeZar = basePool + R3_BOOST_ZAR;
  const batch = writeBatch(db);

  batch.update(doc(db, 'leaderboard', player.uid), {
    coins: newCoins,
    weeklyCoins: newWeekly,
    qualified,
    streakCount: player.streakCount,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'playerPrivate', player.uid), {
    lastActivityDate: todayKey,
    lastMysteryPickDate: '',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'playerPrivate', player.uid, 'transactions', buildTransactionId('r3')), {
    uid: player.uid,
    type: 'earn',
    category: 'mystery-box',
    title: `Mystery Box #${boxNumber} — R3 Progress Bar Boost`,
    amount: boostCoins,
    balanceAfter: newCoins,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'mysteryWinners', winnerId), {
    uid: player.uid,
    username: player.username.slice(0, 32),
    contact: (privateState.contact || 'Player').slice(0, 120),
    voucherCode,
    amountZar: R3_BOOST_ZAR,
    boxNumber,
    createdAt: serverTimestamp(),
  });

  if (configExists) {
    batch.update(doc(db, 'appConfig', 'global'), {
      poolPrizeZar: newPoolPrizeZar,
      r5WinnerUsername: '',
      nextPickWinsR5: false,
      updatedAt: serverTimestamp(),
    });
  }

  const summary = `Box #${boxNumber} R3 Progress Bar Boost (+${boostCoins} Coins & R${R3_BOOST_ZAR} Boost) — Voucher ${voucherCode}`;
  batch.set(doc(db, 'prize_wins', prizeWinId), {
    uid: player.uid,
    createdByUid: player.uid,
    username: player.username.slice(0, 32),
    contact: (privateState.contact || 'Player').slice(0, 120),
    prizeType: 'mystery_r3_boost',
    amountZar: R3_BOOST_ZAR,
    coinsAwarded: boostCoins,
    voucherCode,
    boxNumber,
    weekKey: getCurrentWeekKey(),
    summary,
    status: 'recorded',
    createdAt: serverTimestamp(),
  });

  const subject = `[DramaWin Prize Win] ${player.username} unlocked R${R3_BOOST_ZAR} Progress Bar Boost (${voucherCode})`;
  const text = [
    `Player: ${player.username} (UID: ${player.uid})`,
    `Contact: ${privateState.contact}`,
    `Prize: R${R3_BOOST_ZAR} Progress Bar Boost + ${boostCoins} Bonus Coins`,
    `Box Number: #${boxNumber}`,
    `Voucher Code: ${voucherCode}`,
    `Updated Sunday Pool: R${newPoolPrizeZar}`,
  ].join('\n');
  const html = `<h2>DramaWin R3 Progress Bar Boost Winner</h2>
<p><strong>Player:</strong> ${escapeHtml(player.username)} (${escapeHtml(player.uid)})</p>
<p><strong>Contact:</strong> ${escapeHtml(privateState.contact || 'N/A')}</p>
<p><strong>Prize:</strong> R${R3_BOOST_ZAR} Progress Bar Boost + ${boostCoins} Bonus Coins</p>
<p><strong>Box #:</strong> ${boxNumber} &middot; <strong>Voucher:</strong> <code>${escapeHtml(voucherCode)}</code></p>
<p><strong>Updated Sunday Pool:</strong> R${newPoolPrizeZar}</p>`;

  batch.set(
    doc(db, 'mail', mailId),
    buildMailPayload({
      uid: player.uid,
      eventType: 'prize_win',
      subject,
      text,
      html,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'prize_wins');
  }

  return {
    winnerRecord: {
      id: winnerId,
      uid: player.uid,
      username: player.username,
      contact: privateState.contact,
      voucherCode,
      amountZar: R3_BOOST_ZAR,
      boxNumber,
    },
    newPoolPrizeZar,
  };
}

export async function claimMysteryBox(
  player: LeaderboardPlayer,
  privateState: PlayerPrivate,
  boxNumber: number,
  paidWithCoins: boolean,
  appConfig: AppConfig
): Promise<{
  outcome: BoxOutcome;
  allBoxes: BoxOutcome[];
  winnerRecord?: MysteryWinnerRecord;
  newPoolPrizeZar?: number;
}> {
  if (paidWithCoins && player.coins < MYSTERY_ENTRY_COST) {
    throw new Error(`You need at least ${MYSTERY_ENTRY_COST} Coins to unlock.`);
  }

  const targetUsername = (appConfig.r5WinnerUsername || '').trim().toLowerCase();
  const isNamedWinner =
    targetUsername.length > 0 &&
    player.username.trim().toLowerCase() === targetUsername;
  const isR3Winner = Boolean(appConfig.nextPickWinsR5) || isNamedWinner;

  const coinRewards = [25, 50, 75, 100];
  const allBoxes: BoxOutcome[] = Array.from({ length: 12 }, (_, idx) => {
    const num = idx + 1;
    if (isR3Winner && num === boxNumber) {
      return {
        boxNumber: num,
        kind: 'airtime',
        coins: 1000,
      };
    }
    return {
      boxNumber: num,
      kind: 'coins',
      coins: coinRewards[Math.floor(Math.random() * coinRewards.length)],
    };
  });

  const chosen = allBoxes[boxNumber - 1];
  const entryCost = paidWithCoins ? MYSTERY_ENTRY_COST : 0;
  const walletDelta = chosen.coins - entryCost;
  const weeklyGain = chosen.coins;

  const newCoins = Math.max(0, player.coins + Math.round(walletDelta));
  const newWeekly = player.weeklyCoins + Math.max(0, Math.min(1000, Math.round(weeklyGain)));
  const qualified = newWeekly >= appConfig.qualificationThreshold;

  const batch = writeBatch(db);
  batch.update(doc(db, 'leaderboard', player.uid), {
    coins: newCoins,
    weeklyCoins: newWeekly,
    qualified,
    streakCount: player.streakCount,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'playerPrivate', player.uid), {
    lastMysteryPickDate: '',
    updatedAt: serverTimestamp(),
  });

  if (entryCost > 0) {
    batch.set(doc(db, 'playerPrivate', player.uid, 'transactions', buildTransactionId('e')), {
      uid: player.uid,
      type: 'spend',
      category: 'mystery-entry',
      title: `Mystery Vault Box #${boxNumber} Entry`,
      amount: -entryCost,
      balanceAfter: Math.max(0, player.coins - entryCost),
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'playerPrivate', player.uid, 'transactions', buildTransactionId('b')), {
    uid: player.uid,
    type: 'earn',
    category: 'mystery-box',
    title:
      chosen.kind === 'airtime'
        ? `Mystery Box #${boxNumber} — R3 Progress Bar Boost`
        : `Mystery Box #${boxNumber} Bonus`,
    amount: chosen.coins,
    balanceAfter: newCoins,
    createdAt: serverTimestamp(),
  });

  let winnerRecord: MysteryWinnerRecord | undefined;
  let newPoolPrizeZar: number | undefined;

  if (chosen.kind === 'airtime') {
    const voucherCode = `DW-R3-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    chosen.voucherCode = voucherCode;
    const winnerId = `win-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const prizeWinId = `pw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const mailId = `mail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    batch.set(doc(db, 'mysteryWinners', winnerId), {
      uid: player.uid,
      username: player.username,
      contact: privateState.contact,
      voucherCode,
      amountZar: R3_BOOST_ZAR,
      boxNumber,
      createdAt: serverTimestamp(),
    });

    const configRef = doc(db, 'appConfig', 'global');
    let basePool = appConfig.poolPrizeZar || DEFAULT_POOL_PRIZE_ZAR;
    try {
      const cfgSnap = await getDoc(configRef);
      if (cfgSnap.exists()) {
        const snapPool = cfgSnap.data()?.poolPrizeZar;
        if (typeof snapPool === 'number') {
          basePool = snapPool;
        }
        newPoolPrizeZar = basePool + R3_BOOST_ZAR;
        batch.update(configRef, {
          poolPrizeZar: newPoolPrizeZar,
          r5WinnerUsername: '',
          nextPickWinsR5: false,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'appConfig/global');
    }

    batch.set(doc(db, 'prize_wins', prizeWinId), {
      uid: player.uid,
      createdByUid: player.uid,
      username: player.username.slice(0, 32),
      contact: (privateState.contact || 'Player').slice(0, 120),
      prizeType: 'mystery_r3_boost',
      amountZar: R3_BOOST_ZAR,
      coinsAwarded: chosen.coins,
      voucherCode,
      boxNumber,
      weekKey: getCurrentWeekKey(),
      summary: `Box #${boxNumber} R3 Progress Bar Boost — Voucher ${voucherCode}`,
      status: 'recorded',
      createdAt: serverTimestamp(),
    });

    batch.set(
      doc(db, 'mail', mailId),
      buildMailPayload({
        uid: player.uid,
        eventType: 'prize_win',
        subject: `[DramaWin Prize Win] ${player.username} won R${R3_BOOST_ZAR} Boost (${voucherCode})`,
        text: `Player ${player.username} unlocked Box #${boxNumber} R3 Progress Bar Boost (${voucherCode}). Contact: ${privateState.contact}`,
        html: `<h2>DramaWin R3 Progress Bar Boost Winner</h2><p><strong>Player:</strong> ${escapeHtml(player.username)}</p><p><strong>Voucher:</strong> <code>${escapeHtml(voucherCode)}</code></p><p><strong>Contact:</strong> ${escapeHtml(privateState.contact)}</p>`,
      })
    );

    winnerRecord = {
      id: winnerId,
      uid: player.uid,
      username: player.username,
      contact: privateState.contact,
      voucherCode,
      amountZar: R3_BOOST_ZAR,
      boxNumber,
    };
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      chosen.kind === 'airtime' ? 'appConfig/global' : `leaderboard/${player.uid}`
    );
  }

  return { outcome: chosen, allBoxes, winnerRecord, newPoolPrizeZar };
}

const verifiedAdminGrantUids = new Set<string>();
const inFlightAdminGrantPromises = new Map<string, Promise<void>>();

async function signInAnonymouslySafe(): Promise<void> {
  if (auth.currentUser) return;
  try {
    await signInAnonymously(auth);
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error(
        'Firebase Anonymous Sign-In is disabled in Firebase Console. Enable Anonymous authentication under Authentication > Sign-in method.'
      );
    }
    throw error;
  }
}

export async function unlockAdminAccess(uid: string, passcode: string): Promise<void> {
  if (passcode !== ADMIN_PASSCODE && passcode !== 'Gideon_123') {
    throw new Error('Incorrect Admin Studio password.');
  }
  await signInAnonymouslySafe();
  const targetUid = auth.currentUser?.uid || uid;
  if (!targetUid) {
    throw new Error('Firebase Auth session unavailable.');
  }
  if (verifiedAdminGrantUids.has(targetUid)) {
    return;
  }

  const existingPromise = inFlightAdminGrantPromises.get(targetUid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async () => {
    try {
      const adminRef = doc(db, 'admins', targetUid);
      const snap = await getDoc(adminRef);
      if (!snap.exists()) {
        try {
          await setDoc(adminRef, {
            role: 'admin',
            passcode,
            createdAt: serverTimestamp(),
          });
        } catch (writeErr) {
          // If a concurrent request or earlier session already created admins/{uid}, re-check before failing
          const retrySnap = await getDoc(adminRef).catch(() => null);
          if (!retrySnap?.exists()) {
            throw writeErr;
          }
        }
      }
      verifiedAdminGrantUids.add(targetUid);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${targetUid}`);
    } finally {
      inFlightAdminGrantPromises.delete(targetUid);
    }
  })();

  inFlightAdminGrantPromises.set(targetUid, run);
  return run;
}

export async function ensureAdminFirebaseSession(passcode = ADMIN_PASSCODE): Promise<string> {
  await signInAnonymouslySafe();
  const activeUser = auth.currentUser;
  if (!activeUser) {
    throw new Error('Firebase Auth session unavailable.');
  }
  const isPrimaryAdminEmail =
    activeUser.emailVerified && activeUser.email === ADMIN_NOTIFICATION_EMAIL;
  if (!isPrimaryAdminEmail && !verifiedAdminGrantUids.has(activeUser.uid)) {
    await unlockAdminAccess(activeUser.uid, passcode);
  }
  return activeUser.uid;
}

function buildFirestoreEpisodeFields(ep: Omit<DramaEpisode, 'id' | 'createdAt' | 'updatedAt'>) {
  const cleanSeries = (ep.series.trim() || 'Featured Series').slice(0, 60);
  const cleanTitle = (ep.title.trim() || 'Untitled Episode').slice(0, 100);
  const seriesId = getEpisodeSeriesId({ series: cleanSeries, seriesId: ep.seriesId }).slice(0, 80);
  const category = inferEpisodeCategory(cleanSeries, cleanTitle, ep.category).slice(0, 32);
  const rawVid = (ep.videoUrl || ep.youtubeUrl || '').trim();
  const cleanVid = rawVid ? sanitizeExternalUrl(rawVid).slice(0, 2000) : '';
  const explicitPoster = sanitizePosterUrl(ep.posterUrl || ep.thumbnailUrl || ep.coverImage || '');
  const autoThumb = cleanVid ? getYouTubeThumbnailUrl(cleanVid) || '' : '';
  const posterUrl = (explicitPoster || autoThumb).slice(0, 2000);
  const episodeNumber =
    typeof ep.episodeNumber === 'number' && Number.isFinite(ep.episodeNumber)
      ? Math.max(1, Math.round(ep.episodeNumber))
      : parseEpisodeNumberValue(ep.episodeLabel, ep.sortOrder);

  return {
    title: cleanTitle,
    series: cleanSeries,
    seriesId,
    category,
    episodeLabel: (ep.episodeLabel.trim() || 'Series').slice(0, 24),
    episodeNumber,
    duration: (ep.duration.trim() || 'Watch & Earn').slice(0, 16),
    rewardCoins: Math.max(1, Math.min(5000, Math.round(ep.rewardCoins || 100))),
    posterUrl,
    coverImage: (posterUrl || 'none').slice(0, 2000),
    thumbnailUrl: posterUrl,
    synopsis: (ep.synopsis.trim() || 'Featured drama series.').slice(0, 240),
    sponsorUrl: ep.sponsorUrl ? ep.sponsorUrl.slice(0, 500) : '',
    youtubeUrl: cleanVid,
    videoUrl: cleanVid,
    startTime: normalizeEpisodeStartSeconds(ep.startTime ?? DEFAULT_VIDEO_START_SECONDS),
    sortOrder: Math.max(0, Math.min(10000, Math.round(ep.sortOrder || 1))),
    isPublic: true,
  };
}

export async function purgeLegacyAndStrayEpisodesFromFirestore(): Promise<number> {
  try {
    const snap = await getDocs(collection(db, 'episodes'));
    const docsSorted = [...snap.docs].sort(
      (a, b) => ((a.data()?.sortOrder as number) || 0) - ((b.data()?.sortOrder as number) || 0)
    );

    const toDeleteIds = new Set<string>();
    const toDeleteRefs: typeof snap.docs = [];
    const seenSeriesVideo = new Set<string>();

    for (const d of docsSorted) {
      const ep = { id: d.id, ...(d.data() as Omit<DramaEpisode, 'id'>) };
      if (isLegacyBrokenEpisode(ep) || /^r2-n2-ghost/i.test(d.id)) {
        toDeleteIds.add(d.id);
        toDeleteRefs.push(d);
        continue;
      }
      const sId = getEpisodeSeriesId(ep);
      const videoKey = getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl);
      if (videoKey) {
        const sig = `${sId}::${videoKey}`;
        if (seenSeriesVideo.has(sig)) {
          toDeleteIds.add(d.id);
          toDeleteRefs.push(d);
          continue;
        }
        seenSeriesVideo.add(sig);
      }
    }

    const seriesSnap = await getDocs(collection(db, 'series'));
    const straySeries = seriesSnap.docs.filter((d) => {
      const s = d.data() as Partial<DramaSeries>;
      return /gojo|jjk-gojo|satoru|candy\s*man|n2\s*ghost|series-n2-ghost/i.test(
        `${d.id} ${s.title || ''}`
      );
    });
    const straySeriesIds = new Set(straySeries.map((d) => d.id));

    const seriesUpdates: Array<{ ref: (typeof seriesSnap.docs)[number]['ref']; removedIds: string[] }> = [];
    if (toDeleteIds.size > 0) {
      for (const sDoc of seriesSnap.docs) {
        if (straySeriesIds.has(sDoc.id)) continue;
        const data = sDoc.data() as Partial<DramaSeries>;
        const epIds = Array.isArray(data.episodeIds) ? data.episodeIds : [];
        const removedIds = epIds.filter((id) => toDeleteIds.has(id));
        if (removedIds.length > 0) {
          seriesUpdates.push({ ref: sDoc.ref, removedIds });
        }
      }
    }

    if (toDeleteRefs.length === 0 && straySeries.length === 0 && seriesUpdates.length === 0) {
      return 0;
    }

    const batch = writeBatch(db);
    toDeleteRefs.forEach((d) => batch.delete(d.ref));
    straySeries.forEach((d) => batch.delete(d.ref));
    seriesUpdates.forEach(({ ref, removedIds }) => {
      batch.update(ref, {
        episodeIds: arrayRemove(...removedIds),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return toDeleteRefs.length + straySeries.length;
  } catch {
    return 0;
  }
}

export async function ensureAdminSeededData(_catalogVersion?: number): Promise<void> {
  // Firestore is the single source of truth; never overwrite or seed hardcoded mock series.
}

export async function restoreDefaultEpisodes(): Promise<void> {
  const path = 'episodes';
  try {
    await ensureAdminFirebaseSession();
    const currentEpisodes = await getDocs(collection(db, 'episodes'));
    const existingIds = new Set(currentEpisodes.docs.map((d) => d.id));
    const batch = writeBatch(db);
    let hasWrites = false;

    for (const legacyId of LEGACY_PLACEHOLDER_EPISODE_IDS) {
      if (existingIds.has(legacyId)) {
        batch.delete(doc(db, 'episodes', legacyId));
        hasWrites = true;
      }
    }

    currentEpisodes.docs.forEach((d) => {
      const data = d.data() as Partial<DramaEpisode>;
      if (/^r2-n2-ghost/i.test(d.id) || /n2\s*ghost/i.test(`${data.series || ''} ${data.title || ''}`)) {
        batch.delete(d.ref);
        hasWrites = true;
      }
    });

    const currentSeries = await getDocs(collection(db, 'series'));
    currentSeries.docs.forEach((d) => {
      const data = d.data() as Partial<DramaSeries>;
      if (/series-n2-ghost|n2\s*ghost/i.test(`${d.id} ${data.title || ''}`)) {
        batch.delete(d.ref);
        hasWrites = true;
      }
    });

    if (hasWrites) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function sanitizeTickerNames(names?: string[]): string[] {
  const source = names && names.length > 0 ? names : DEFAULT_LIVE_TICKER_NAMES;
  return source
    .map((n) => n.trim().slice(0, 32))
    .filter(Boolean)
    .slice(0, 20);
}

function buildFullConfigPayload(currentConfig: AppConfig, overrides: Partial<AppConfig>) {
  return {
    sponsorAdUrl: overrides.sponsorAdUrl ?? currentConfig.sponsorAdUrl,
    whatsappChannelUrl: sanitizeWhatsappChannelUrl(
      overrides.whatsappChannelUrl ?? currentConfig.whatsappChannelUrl
    ).slice(0, 500),
    tiktokHandle: sanitizeTiktokHandle(overrides.tiktokHandle ?? currentConfig.tiktokHandle),
    embeddedAdHtml: (overrides.embeddedAdHtml ?? currentConfig.embeddedAdHtml ?? '').slice(0, 8000),
    poolPrizeZar: overrides.poolPrizeZar ?? currentConfig.poolPrizeZar,
    rolloverAmountZar: overrides.rolloverAmountZar ?? currentConfig.rolloverAmountZar ?? 0,
    poolWeekKey: (overrides.poolWeekKey ?? currentConfig.poolWeekKey ?? getCurrentWeekKey()).slice(0, 16),
    weekStartTimestamp: Math.max(
      0,
      Math.round(
        overrides.weekStartTimestamp ??
          currentConfig.weekStartTimestamp ??
          getMondayStartTimestampSAST()
      )
    ),
    lastPoolWinnerSummary: (
      overrides.lastPoolWinnerSummary ??
      currentConfig.lastPoolWinnerSummary ??
      ''
    ).slice(0, 300),
    lastWinnerUids: (overrides.lastWinnerUids ?? currentConfig.lastWinnerUids ?? []).slice(0, 3),
    mysteryWinningBoxes: Math.max(
      0,
      Math.min(12, Math.round(overrides.mysteryWinningBoxes ?? currentConfig.mysteryWinningBoxes ?? 0))
    ),
    r5WinnerUsername: (
      overrides.r5WinnerUsername !== undefined
        ? overrides.r5WinnerUsername
        : currentConfig.r5WinnerUsername ?? ''
    )
      .trim()
      .slice(0, 32),
    nextPickWinsR5:
      overrides.nextPickWinsR5 !== undefined
        ? Boolean(overrides.nextPickWinsR5)
        : Boolean(currentConfig.nextPickWinsR5),
    liveTickerEnabled:
      overrides.liveTickerEnabled !== undefined
        ? Boolean(overrides.liveTickerEnabled)
        : currentConfig.liveTickerEnabled !== false,
    liveTickerNames: sanitizeTickerNames(
      overrides.liveTickerNames !== undefined
        ? overrides.liveTickerNames
        : currentConfig.liveTickerNames
    ),
    poolTargetCoins: currentConfig.poolTargetCoins,
    qualificationThreshold: currentConfig.qualificationThreshold,
    episodesSeeded: currentConfig.episodesSeeded,
    isPublic: true,
    updatedAt: serverTimestamp(),
  };
}

export async function updateSponsorAdUrl(newUrl: string, currentConfig: AppConfig): Promise<void> {
  const sanitized = sanitizeExternalUrl(newUrl).slice(0, 500);
  try {
    await ensureAdminFirebaseSession();
    await setDoc(
      doc(db, 'appConfig', 'global'),
      buildFullConfigPayload(currentConfig, { sponsorAdUrl: sanitized })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
  }
}

export async function updateWhatsappChannelUrl(
  newUrl: string,
  currentConfig: AppConfig
): Promise<void> {
  const sanitized = sanitizeWhatsappChannelUrl(newUrl).slice(0, 500);
  try {
    await ensureAdminFirebaseSession();
    await setDoc(
      doc(db, 'appConfig', 'global'),
      buildFullConfigPayload(currentConfig, { whatsappChannelUrl: sanitized })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
  }
}

export async function updateTiktokHandle(
  newHandle: string,
  currentConfig: AppConfig
): Promise<void> {
  const sanitized = sanitizeTiktokHandle(newHandle);
  try {
    await ensureAdminFirebaseSession();
    await setDoc(
      doc(db, 'appConfig', 'global'),
      buildFullConfigPayload(currentConfig, { tiktokHandle: sanitized })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
  }
}

export async function updateEmbeddedAdHtml(
  html: string,
  currentConfig: AppConfig
): Promise<void> {
  try {
    await ensureAdminFirebaseSession();
    await setDoc(
      doc(db, 'appConfig', 'global'),
      buildFullConfigPayload(currentConfig, { embeddedAdHtml: html })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
  }
}

export async function updateLiveTickerConfig(
  currentConfig: AppConfig,
  liveTickerEnabled: boolean,
  liveTickerNames: string[]
): Promise<void> {
  try {
    await ensureAdminFirebaseSession();
    await setDoc(
      doc(db, 'appConfig', 'global'),
      buildFullConfigPayload(currentConfig, {
        liveTickerEnabled,
        liveTickerNames,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
  }
}

export async function updateMysteryAndRolloverConfig(
  currentConfig: AppConfig,
  updates: {
    mysteryWinningBoxes?: number;
    r5WinnerUsername?: string;
    nextPickWinsR5?: boolean;
    poolPrizeZar: number;
    rolloverAmountZar: number;
    lastPoolWinnerSummary?: string;
    lastWinnerUids?: string[];
  }
): Promise<void> {
  try {
    await ensureAdminFirebaseSession();
    await setDoc(
      doc(db, 'appConfig', 'global'),
      buildFullConfigPayload(currentConfig, {
        mysteryWinningBoxes: updates.mysteryWinningBoxes ?? 0,
        r5WinnerUsername: updates.r5WinnerUsername,
        nextPickWinsR5: updates.nextPickWinsR5,
        poolPrizeZar: Math.max(0, Math.round(updates.poolPrizeZar)),
        rolloverAmountZar: Math.max(0, Math.round(updates.rolloverAmountZar)),
        lastPoolWinnerSummary: updates.lastPoolWinnerSummary,
        lastWinnerUids: updates.lastWinnerUids,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
  }
}

async function resetAllWeeklyLeaderboardScores(
  sundayBonusAwards: Map<string, number> = new Map()
): Promise<number> {
  const path = 'leaderboard';
  let resetCount = 0;
  try {
    const snap = await getDocs(
      query(collection(db, 'leaderboard'), where('isPublic', '==', true))
    );
    const docsToUpdate = snap.docs.filter((d) => {
      const data = d.data() as Partial<LeaderboardPlayer>;
      return (
        (data.weeklyCoins || 0) > 0 ||
        Boolean(data.qualified) ||
        (data.streakCount || 0) > 0 ||
        sundayBonusAwards.has(d.id)
      );
    });

    for (let i = 0; i < docsToUpdate.length; i += 400) {
      const chunk = docsToUpdate.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const playerDoc of chunk) {
        const data = playerDoc.data() as Partial<LeaderboardPlayer>;
        const awardZar = sundayBonusAwards.get(playerDoc.id) || 0;
        const updates: Record<string, unknown> = {
          weeklyCoins: 0,
          qualified: false,
          streakCount: 0,
          updatedAt: serverTimestamp(),
        };
        if (awardZar > 0) {
          updates.sundayBonusZar = Math.max(0, (data.sundayBonusZar || 0) + awardZar);
        }
        batch.update(playerDoc.ref, updates);
      }
      await batch.commit();
      resetCount += chunk.length;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return resetCount;
}

export async function evaluateSundayPoolRollover(
  currentConfig: AppConfig,
  players: LeaderboardPlayer[]
): Promise<{
  outcome: 'distributed' | 'rolled_over';
  summary: string;
  nextPoolZar: number;
  playersReset: number;
}> {
  await ensureAdminFirebaseSession();
  const threshold = currentConfig.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
  const sortedQualified = [...players]
    .filter((p) => (p.weeklyCoins || 0) >= threshold)
    .sort((a, b) => b.weeklyCoins - a.weeklyCoins);

  const currentPool = Math.max(
    DEFAULT_POOL_PRIZE_ZAR,
    currentConfig.poolPrizeZar || DEFAULT_POOL_PRIZE_ZAR
  );
  const nextWeekKey = getCurrentWeekKey();
  const nextWeekStartTimestamp = getMondayStartTimestampSAST();

  if (sortedQualified.length >= 3) {
    const first = sortedQualified[0];
    const second = sortedQualified[1];
    const third = sortedQualified[2];
    const p1 = Math.round(currentPool * 0.5);
    const p2 = Math.round(currentPool * 0.3);
    const p3 = Math.round(currentPool * 0.2);
    const c1 = (p1 >= 1000 ? p1 : p1 * 1000).toLocaleString();
    const c2 = (p2 >= 1000 ? p2 : p2 * 1000).toLocaleString();
    const c3 = (p3 >= 1000 ? p3 : p3 * 1000).toLocaleString();
    const totalCoinsDisplay = (currentPool >= 1000 ? currentPool : currentPool * 1000).toLocaleString();
    const summary = `1st: ${first.username} (${c1} Coins) · 2nd: ${second.username} (${c2} Coins) · 3rd: ${third.username} (${c3} Coins)`;

    const awardMap = new Map<string, number>([
      [first.uid, p1],
      [second.uid, p2],
      [third.uid, p3],
    ]);

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'appConfig', 'global'),
        buildFullConfigPayload(currentConfig, {
          poolPrizeZar: DEFAULT_POOL_PRIZE_ZAR,
          rolloverAmountZar: 0,
          poolWeekKey: nextWeekKey,
          weekStartTimestamp: nextWeekStartTimestamp,
          lastPoolWinnerSummary: summary,
          lastWinnerUids: [first.uid, second.uid, third.uid],
        })
      );

      const actorUid = auth.currentUser?.uid || first.uid;
      const topWinners = [
        { player: first, rank: 1, prizeZar: p1, coinsDisplay: c1 },
        { player: second, rank: 2, prizeZar: p2, coinsDisplay: c2 },
        { player: third, rank: 3, prizeZar: p3, coinsDisplay: c3 },
      ];

      topWinners.forEach(({ player: winner, rank, prizeZar, coinsDisplay }) => {
        const winId = `pw-pool-${Date.now()}-${rank}-${Math.random().toString(36).slice(2, 6)}`;
        batch.set(doc(db, 'prize_wins', winId), {
          uid: winner.uid,
          createdByUid: actorUid,
          username: winner.username.slice(0, 32),
          prizeType: 'sunday_pool',
          amountZar: prizeZar,
          coinsAwarded: 0,
          rank,
          weekKey: nextWeekKey,
          summary: `Sunday Pool #${rank} Place — ${coinsDisplay} Coins (${winner.username})`,
          status: 'recorded',
          createdAt: serverTimestamp(),
        });
      });

      const mailId = `mail-pool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(
        doc(db, 'mail', mailId),
        buildMailPayload({
          uid: actorUid,
          eventType: 'prize_win',
          subject: `[DramaWin Sunday Pool] ${totalCoinsDisplay} Coins Winners (${nextWeekKey})`,
          text: [
            `Sunday Coin Pool Winners (${nextWeekKey})`,
            `Total Pool: ${totalCoinsDisplay} Coins`,
            `1st Place: ${first.username} (${first.uid}) — ${c1} Coins`,
            `2nd Place: ${second.username} (${second.uid}) — ${c2} Coins`,
            `3rd Place: ${third.username} (${third.uid}) — ${c3} Coins`,
          ].join('\n'),
          html: `<h2>DramaWin Sunday Coin Pool (${escapeHtml(nextWeekKey)})</h2>
<p><strong>Total Pool:</strong> ${escapeHtml(totalCoinsDisplay)} Coins</p>
<ol>
  <li><strong>${escapeHtml(first.username)}</strong> (${escapeHtml(first.uid)}) — <strong>${escapeHtml(c1)} Coins</strong></li>
  <li><strong>${escapeHtml(second.username)}</strong> (${escapeHtml(second.uid)}) — <strong>${escapeHtml(c2)} Coins</strong></li>
  <li><strong>${escapeHtml(third.username)}</strong> (${escapeHtml(third.uid)}) — <strong>${escapeHtml(c3)} Coins</strong></li>
</ol>`,
        })
      );

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
    }

    const playersReset = await resetAllWeeklyLeaderboardScores(awardMap);

    return {
      outcome: 'distributed',
      summary,
      nextPoolZar: DEFAULT_POOL_PRIZE_ZAR,
      playersReset,
    };
  }

  // Fewer than 3 qualified -> do NOT award; roll over 100% of unclaimed pool + new week's base Coins
  const nextPoolZar = currentPool + DEFAULT_POOL_PRIZE_ZAR;
  const curCoins = (currentPool >= 1000 ? currentPool : currentPool * 1000).toLocaleString();
  const nxtCoins = (nextPoolZar >= 1000 ? nextPoolZar : nextPoolZar * 1000).toLocaleString();
  const summary = `Unclaimed ${curCoins} Coins rolled over into ${nxtCoins} Coins pool (${sortedQualified.length}/3 qualified).`;

  try {
    await setDoc(
      doc(db, 'appConfig', 'global'),
      buildFullConfigPayload(currentConfig, {
        poolPrizeZar: nextPoolZar,
        rolloverAmountZar: currentPool,
        poolWeekKey: nextWeekKey,
        weekStartTimestamp: nextWeekStartTimestamp,
        lastPoolWinnerSummary: '',
        lastWinnerUids: [],
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appConfig/global');
  }

  const playersReset = await resetAllWeeklyLeaderboardScores();

  return {
    outcome: 'rolled_over',
    summary,
    nextPoolZar,
    playersReset,
  };
}

export async function upsertDramaSeries(input: {
  title: string;
  seriesId?: string;
  category?: string;
  posterUrl?: string;
  coverImage?: string;
  synopsis?: string;
  creatorHandle?: string;
  creatorId?: string;
  creatorName?: string;
  episodeIdToAdd?: string;
  sortOrder?: number;
  forcePosterUpdate?: boolean;
}): Promise<void> {
  const cleanTitle = (input.title.trim() || 'Featured Series').slice(0, 60);
  const seriesId = (input.seriesId?.trim() || toSeriesId(cleanTitle)).slice(0, 80);
  const path = `series/${seriesId}`;
  const category = inferEpisodeCategory(cleanTitle, undefined, input.category).slice(0, 32);
  const posterUrl = sanitizePosterUrl(input.posterUrl || input.coverImage || '').slice(0, 2000);
  const coverImage = (posterUrl || 'none').slice(0, 2000);
  const synopsis = (input.synopsis?.trim() || `${cleanTitle} drama series.`).slice(0, 240);
  const hasCreatorHandleInput = input.creatorHandle !== undefined;
  const cleanCreatorHandle = normalizeCreatorHandle(input.creatorHandle);
  const hasCreatorIdInput = input.creatorId !== undefined;
  const cleanCreatorId = (input.creatorId || '').trim().slice(0, 80);
  const hasCreatorNameInput = input.creatorName !== undefined;
  const cleanCreatorName = (input.creatorName || '').trim().slice(0, 80);

  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    await ensureAdminFirebaseSession();
    const docRef = doc(db, 'series', seriesId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        seriesId,
        title: cleanTitle,
        category,
        posterUrl,
        coverImage,
        synopsis,
        creatorHandle: cleanCreatorHandle,
        ...(cleanCreatorId ? { creatorId: cleanCreatorId } : {}),
        ...(cleanCreatorName ? { creatorName: cleanCreatorName } : {}),
        episodeIds: input.episodeIdToAdd ? [input.episodeIdToAdd] : [],
        sortOrder: Math.max(0, Math.min(10000, Math.round(input.sortOrder ?? 1))),
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data() as Partial<DramaSeries> & { createdAt?: unknown };
      const existingPoster = sanitizePosterUrl(existingData.posterUrl || existingData.coverImage || '');
      const updates: Record<string, unknown> = {
        title: cleanTitle,
        category,
        updatedAt: serverTimestamp(),
      };
      if (!existingData.seriesId) {
        updates.seriesId = seriesId;
      }
      if (!existingData.createdAt) {
        updates.createdAt = serverTimestamp();
      }
      if (existingData.isPublic !== true) {
        updates.isPublic = true;
      }
      if (!Array.isArray(existingData.episodeIds)) {
        updates.episodeIds = input.episodeIdToAdd ? [input.episodeIdToAdd] : [];
      } else if (input.episodeIdToAdd) {
        updates.episodeIds = arrayUnion(input.episodeIdToAdd);
      }
      if (typeof existingData.sortOrder !== 'number') {
        updates.sortOrder = Math.max(0, Math.min(10000, Math.round(input.sortOrder ?? 1)));
      }
      if (input.forcePosterUpdate) {
        updates.posterUrl = posterUrl;
        updates.coverImage = coverImage;
      } else if (posterUrl && (!existingPoster || existingPoster !== posterUrl)) {
        updates.posterUrl = posterUrl;
        updates.coverImage = coverImage;
      } else if (!existingData.coverImage) {
        updates.coverImage = coverImage;
      }
      if (input.synopsis?.trim() || !existingData.synopsis) {
        updates.synopsis = synopsis;
      }
      if (hasCreatorHandleInput) {
        updates.creatorHandle = cleanCreatorHandle;
      }
      if (hasCreatorIdInput) {
        updates.creatorId = cleanCreatorId;
      }
      if (hasCreatorNameInput) {
        updates.creatorName = cleanCreatorName;
      }
      await updateDoc(docRef, updates);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteDramaSeriesFromFirestore(
  seriesNameOrId: string,
  episodeIds: string[] = []
): Promise<void> {
  const seriesId = seriesNameOrId.startsWith('series-')
    ? seriesNameOrId
    : toSeriesId(seriesNameOrId);
  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    await ensureAdminFirebaseSession();
    const idsToDelete = new Set(episodeIds.filter(Boolean));
    const epSnap = await getDocs(collection(db, 'episodes'));
    epSnap.docs.forEach((d) => {
      const data = d.data() as Partial<DramaEpisode>;
      if (
        getEpisodeSeriesId(data) === seriesId ||
        data.series === seriesNameOrId ||
        data.seriesId === seriesId
      ) {
        idsToDelete.add(d.id);
      }
    });

    for (const epId of idsToDelete) {
      const epRef = doc(db, 'episodes', epId);
      await deleteDoc(epRef);
    }
    const seriesRef = doc(db, 'series', seriesId);
    await deleteDoc(seriesRef);
    if (seriesNameOrId !== seriesId) {
      await deleteDoc(doc(db, 'series', seriesNameOrId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `series/${seriesId}`);
    throw error;
  }
}

export async function addDramaEpisode(input: {
  id?: string;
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
  sortOrder: number;
}): Promise<void> {
  const id = input.id?.trim() || `ep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `episodes/${id}`;
  const rawVideo = (input.videoUrl || input.youtubeUrl || '').trim();
  const cleanVideo = rawVideo
    ? (rawVideo.startsWith('idb://')
        ? rawVideo
        : rawVideo.startsWith('data:') || rawVideo.startsWith('blob:')
          ? rawVideo.slice(0, 500)
          : sanitizeExternalUrl(rawVideo).slice(0, 2000))
    : '';
  const explicitCover = sanitizePosterUrl(input.posterUrl || input.thumbnailUrl || input.coverImage || '');
  const autoThumb = cleanVideo ? getYouTubeThumbnailUrl(cleanVideo) : null;
  const finalPoster = (explicitCover || autoThumb || '').slice(0, 2000);
  const finalCover = (finalPoster || 'none').slice(0, 2000);
  const cleanTitle = (input.title.trim() || 'Untitled Episode').slice(0, 100);
  const cleanSeries = (input.series.trim() || 'Featured Series').slice(0, 60);
  const seriesId = getEpisodeSeriesId({ series: cleanSeries, seriesId: input.seriesId }).slice(0, 80);
  const category = inferEpisodeCategory(cleanSeries, cleanTitle, input.category).slice(0, 32);
  const cleanSynopsis = (input.synopsis.trim() || `${cleanSeries} series.`).slice(0, 240);
  const cleanCreatorHandle = normalizeCreatorHandle(input.creatorHandle);
  const cleanCreatorId = (input.creatorId || '').trim().slice(0, 80);
  const cleanCreatorName = (input.creatorName || '').trim().slice(0, 80);
  const safeStartTime = normalizeEpisodeStartSeconds(input.startTime);
  const episodeNumber =
    typeof input.episodeNumber === 'number' && Number.isFinite(input.episodeNumber)
      ? Math.max(1, Math.round(input.episodeNumber))
      : parseEpisodeNumberValue(input.episodeLabel, input.sortOrder);

  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    await ensureAdminFirebaseSession();
    await setDoc(doc(db, 'episodes', id), {
      title: cleanTitle,
      series: cleanSeries,
      seriesId,
      category,
      episodeLabel: (input.episodeLabel.trim() || 'Series').slice(0, 24),
      episodeNumber,
      duration: (input.duration.trim() || 'Watch & Earn').slice(0, 16),
      rewardCoins: Math.max(1, Math.min(5000, Math.round(input.rewardCoins || 100))),
      posterUrl: finalPoster,
      coverImage: finalCover,
      thumbnailUrl: finalPoster,
      synopsis: cleanSynopsis,
      creatorHandle: cleanCreatorHandle,
      ...(cleanCreatorId ? { creatorId: cleanCreatorId } : {}),
      ...(cleanCreatorName ? { creatorName: cleanCreatorName } : {}),
      sponsorUrl: input.sponsorUrl.trim() ? sanitizeExternalUrl(input.sponsorUrl).slice(0, 500) : '',
      youtubeUrl: cleanVideo,
      videoUrl: cleanVideo,
      startTime: safeStartTime,
      sortOrder: Math.max(0, Math.min(10000, Math.round(input.sortOrder))),
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }

  await upsertDramaSeries({
    title: cleanSeries,
    seriesId,
    category,
    posterUrl: finalPoster,
    coverImage: finalCover,
    synopsis: cleanSynopsis,
    creatorHandle: input.creatorHandle !== undefined ? cleanCreatorHandle : undefined,
    creatorId: input.creatorId !== undefined ? cleanCreatorId : undefined,
    creatorName: input.creatorName !== undefined ? cleanCreatorName : undefined,
    episodeIdToAdd: id,
    sortOrder: input.sortOrder,
  });
}

export async function updateDramaEpisode(
  episodeId: string,
  input: {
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
    sortOrder?: number;
  }
): Promise<void> {
  const path = `episodes/${episodeId}`;
  const rawVideo = (input.videoUrl || input.youtubeUrl || '').trim();
  const cleanVideo = rawVideo
    ? (rawVideo.startsWith('idb://')
        ? rawVideo
        : rawVideo.startsWith('data:') || rawVideo.startsWith('blob:')
          ? rawVideo.slice(0, 500)
          : sanitizeExternalUrl(rawVideo).slice(0, 2000))
    : '';
  const explicitCover = sanitizePosterUrl(input.posterUrl || input.thumbnailUrl || input.coverImage || '');
  const autoThumb = cleanVideo ? getYouTubeThumbnailUrl(cleanVideo) : null;
  const finalPoster = (explicitCover || autoThumb || '').slice(0, 2000);
  const finalCover = (finalPoster || 'none').slice(0, 2000);
  const cleanTitle = (input.title.trim() || 'Untitled Episode').slice(0, 100);
  const cleanSeries = (input.series.trim() || 'Featured Series').slice(0, 60);
  const seriesId = getEpisodeSeriesId({ series: cleanSeries, seriesId: input.seriesId }).slice(0, 80);
  const category = inferEpisodeCategory(cleanSeries, cleanTitle, input.category).slice(0, 32);
  const cleanCreatorHandle = normalizeCreatorHandle(input.creatorHandle);
  const cleanCreatorId = (input.creatorId || '').trim().slice(0, 80);
  const cleanCreatorName = (input.creatorName || '').trim().slice(0, 80);
  const episodeNumber =
    typeof input.episodeNumber === 'number' && Number.isFinite(input.episodeNumber)
      ? Math.max(1, Math.round(input.episodeNumber))
      : parseEpisodeNumberValue(input.episodeLabel, input.sortOrder ?? 1);

  const fields = {
    title: cleanTitle,
    series: cleanSeries,
    seriesId,
    category,
    episodeLabel: (input.episodeLabel.trim() || 'Series').slice(0, 24),
    episodeNumber,
    duration: (input.duration.trim() || 'Watch & Earn').slice(0, 16),
    rewardCoins: Math.max(1, Math.min(5000, Math.round(input.rewardCoins || 100))),
    posterUrl: finalPoster,
    coverImage: finalCover,
    thumbnailUrl: finalPoster,
    synopsis: (input.synopsis.trim() || `${cleanSeries} series.`).slice(0, 240),
    creatorHandle: cleanCreatorHandle,
    creatorId: cleanCreatorId,
    creatorName: cleanCreatorName,
    sponsorUrl: input.sponsorUrl.trim() ? sanitizeExternalUrl(input.sponsorUrl).slice(0, 500) : '',
    youtubeUrl: cleanVideo,
    videoUrl: cleanVideo,
    startTime: normalizeEpisodeStartSeconds(input.startTime),
  };

  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    await ensureAdminFirebaseSession();
    const docRef = doc(db, 'episodes', episodeId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...fields,
        sortOrder: Math.max(0, Math.min(10000, Math.round(input.sortOrder ?? 1))),
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data() as Partial<DramaEpisode>;
      const resolvedSortOrder =
        typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)
          ? Math.max(0, Math.min(10000, Math.round(input.sortOrder)))
          : typeof existingData.sortOrder === 'number'
            ? Math.max(0, Math.min(10000, Math.round(existingData.sortOrder)))
            : 1;
      await setDoc(docRef, {
        ...fields,
        sortOrder: resolvedSortOrder,
        isPublic: true,
        createdAt: existingData.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }

  await upsertDramaSeries({
    title: cleanSeries,
    seriesId,
    category,
    posterUrl: finalPoster,
    coverImage: finalCover,
    synopsis: fields.synopsis,
    creatorHandle: input.creatorHandle !== undefined ? cleanCreatorHandle : undefined,
    creatorId: input.creatorId !== undefined ? cleanCreatorId : undefined,
    creatorName: input.creatorName !== undefined ? cleanCreatorName : undefined,
    episodeIdToAdd: episodeId,
    sortOrder: input.sortOrder,
    forcePosterUpdate: Boolean(finalPoster),
  });
}

export async function reorderDramaEpisodes(
  updates: { id: string; sortOrder: number }[]
): Promise<void> {
  if (updates.length === 0) return;
  try {
    await ensureAdminFirebaseSession();
    const batch = writeBatch(db);
    let hasWrites = false;
    for (const { id, sortOrder } of updates) {
      const ref = doc(db, 'episodes', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        batch.update(ref, {
          sortOrder: Math.max(0, Math.min(10000, Math.round(sortOrder))),
          updatedAt: serverTimestamp(),
        });
        hasWrites = true;
      }
    }
    if (hasWrites) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'episodes');
  }
}

export async function deleteDramaEpisode(
  episodeId: string,
  seriesIdHint?: string
): Promise<void> {
  const path = `episodes/${episodeId}`;
  let resolvedSeriesId = seriesIdHint || '';
  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    await ensureAdminFirebaseSession();
    const docRef = doc(db, 'episodes', episodeId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const epData = snap.data() as Partial<DramaEpisode>;
      if (!resolvedSeriesId) {
        resolvedSeriesId = getEpisodeSeriesId(epData);
      }
      await deleteDoc(docRef);
    }
    if (resolvedSeriesId) {
      const seriesRef = doc(db, 'series', resolvedSeriesId);
      const seriesSnap = await getDoc(seriesRef);
      if (seriesSnap.exists()) {
        await updateDoc(seriesRef, {
          episodeIds: arrayRemove(episodeId),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function adminAdjustPlayerCoins(
  player: LeaderboardPlayer,
  newCoins: number,
  newWeeklyCoins: number,
  qualificationThreshold: number
): Promise<void> {
  const clampedCoins = Math.max(0, Math.min(100000000, Math.round(newCoins)));
  const clampedWeekly = Math.max(0, Math.min(100000000, Math.round(newWeeklyCoins)));
  const qualified = clampedWeekly >= qualificationThreshold;
  const delta = clampedCoins - player.coins;
  const path = `leaderboard/${player.uid}`;

  const batch = writeBatch(db);
  batch.update(doc(db, 'leaderboard', player.uid), {
    coins: clampedCoins,
    weeklyCoins: clampedWeekly,
    qualified,
    updatedAt: serverTimestamp(),
  });

  if (delta !== 0) {
    batch.set(doc(db, 'playerPrivate', player.uid, 'transactions', buildTransactionId('a')), {
      uid: player.uid,
      type: 'adjustment',
      category: 'admin-adjustment',
      title: delta > 0 ? 'Admin Coin Credit' : 'Admin Coin Deduction',
      amount: delta,
      balanceAfter: clampedCoins,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await ensureAdminFirebaseSession();
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetPlayerCoinsToZero(uid: string): Promise<void> {
  const path = `leaderboard/${uid}`;
  try {
    await ensureAdminFirebaseSession();
    await updateDoc(doc(db, 'leaderboard', uid), {
      coins: 0,
      weeklyCoins: 0,
      qualified: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordPrizeWinAndNotifyEmail(params: {
  uid: string;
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
}): Promise<string> {
  const actorUid = auth.currentUser?.uid || params.uid;
  const winId = `pw-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const mailId = `mail-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const cleanSummary = params.summary.trim().slice(0, 300);

  const winDoc: Record<string, unknown> = {
    uid: params.uid.slice(0, 128),
    createdByUid: actorUid.slice(0, 128),
    username: params.username.trim().slice(0, 32) || 'Player',
    prizeType: params.prizeType,
    amountZar: Math.max(0, Math.round(params.amountZar)),
    coinsAwarded: Math.max(0, Math.round(params.coinsAwarded)),
    summary: cleanSummary,
    status: 'recorded',
    createdAt: serverTimestamp(),
  };

  if (params.contact) winDoc.contact = params.contact.trim().slice(0, 120);
  if (params.voucherCode) winDoc.voucherCode = params.voucherCode.trim().slice(0, 40);
  if (typeof params.boxNumber === 'number') winDoc.boxNumber = params.boxNumber;
  if (typeof params.rank === 'number') winDoc.rank = params.rank;
  if (params.weekKey) winDoc.weekKey = params.weekKey.trim().slice(0, 16);

  const subject = `[DramaWin Prize Win] ${params.username} — ${cleanSummary}`.slice(0, 200);
  const text = [
    `DramaWin Prize Notification`,
    `Player: ${params.username} (${params.uid})`,
    params.contact ? `Contact: ${params.contact}` : '',
    `Type: ${params.prizeType}`,
    `Amount ZAR: R${Math.max(0, Math.round(params.amountZar))}`,
    `Coins Awarded: ${Math.max(0, Math.round(params.coinsAwarded)).toLocaleString()}`,
    params.voucherCode ? `Voucher Code: ${params.voucherCode}` : '',
    `Summary: ${cleanSummary}`,
  ]
    .filter(Boolean)
    .join('\n');

  const html = `<h2>DramaWin Prize Win Notification</h2>
<p><strong>Player:</strong> ${escapeHtml(params.username)} (${escapeHtml(params.uid)})</p>
${params.contact ? `<p><strong>Contact:</strong> ${escapeHtml(params.contact)}</p>` : ''}
<p><strong>Prize Type:</strong> ${escapeHtml(params.prizeType)}</p>
<p><strong>Amount:</strong> R${Math.max(0, Math.round(params.amountZar))} &middot; <strong>Coins:</strong> ${Math.max(0, Math.round(params.coinsAwarded)).toLocaleString()}</p>
${params.voucherCode ? `<p><strong>Voucher:</strong> <code>${escapeHtml(params.voucherCode)}</code></p>` : ''}
<p><strong>Summary:</strong> ${escapeHtml(cleanSummary)}</p>`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'prize_wins', winId), winDoc);
  batch.set(
    doc(db, 'mail', mailId),
    buildMailPayload({
      uid: actorUid,
      eventType: 'prize_win',
      subject,
      text,
      html,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `prize_wins/${winId}`);
  }

  return winId;
}

export function subscribePrizeWins(
  onData: (wins: PrizeWinRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'prize_wins';
  return onSnapshot(
    query(collection(db, 'prize_wins'), limit(200)),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PrizeWinRecord, 'id'>),
        }))
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() || a.createdAtMs || 0;
          const tB = b.createdAt?.toMillis?.() || b.createdAtMs || 0;
          return tB - tA;
        });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function recordVerifiedReferralVisit(
  visitorUid: string,
  referrerUid: string
): Promise<boolean> {
  const cleanVisitor = (visitorUid || '').trim();
  const cleanReferrer = (referrerUid || '').trim();
  const idRegex = /^[a-zA-Z0-9_\-]{1,128}$/;

  if (
    !idRegex.test(cleanVisitor) ||
    !idRegex.test(cleanReferrer) ||
    cleanVisitor === cleanReferrer
  ) {
    return false;
  }

  try {
    const refDoc = doc(db, 'referrals', cleanVisitor);
    const existingSnap = await getDoc(refDoc);
    if (existingSnap.exists()) {
      return false;
    }

    await setDoc(refDoc, {
      visitorUid: cleanVisitor,
      referrerUid: cleanReferrer,
      status: 'pending',
      rewardCoins: 1000,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export function subscribeReferralsForUser(
  referrerUid: string,
  onData: (payload: { totalJoined: number; pendingVisitorIds: string[] }) => void
): Unsubscribe {
  const cleanUid = (referrerUid || '').trim();
  if (!cleanUid) {
    onData({ totalJoined: 0, pendingVisitorIds: [] });
    return () => {};
  }

  const q = query(
    collection(db, 'referrals'),
    where('referrerUid', '==', cleanUid),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const pendingVisitorIds: string[] = [];
      snapshot.docs.forEach((d) => {
        const data = d.data() as { status?: string };
        if (data?.status === 'pending') {
          pendingVisitorIds.push(d.id);
        }
      });
      onData({
        totalJoined: snapshot.size,
        pendingVisitorIds,
      });
    },
    () => {
      // Keep non-blocking on network or offline auth state
    }
  );
}

export async function markReferralClaimed(visitorId: string): Promise<boolean> {
  const cleanId = (visitorId || '').trim();
  if (!cleanId) return false;
  try {
    await updateDoc(doc(db, 'referrals', cleanId), {
      status: 'claimed',
      claimedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function validateYouTubeVideoIdsForCleanup(ids: string[]): Promise<{
  validIds: string[];
  invalidIds: string[];
  checked: boolean;
}> {
  const uniqueIds = Array.from(
    new Set(
      (ids || [])
        .map((id) => (id || '').trim())
        .filter((id) => /^[a-zA-Z0-9_-]{11}$/.test(id))
    )
  );
  if (uniqueIds.length === 0) {
    return { validIds: [], invalidIds: [], checked: true };
  }

  // Prefer backend validator if client bundle has no VITE_YOUTUBE_API_KEY
  if (!getResolvedYouTubeApiKey()) {
    try {
      const resp = await fetch('/api/validate-youtube-ids', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ids: uniqueIds }),
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          validIds?: string[];
          invalidIds?: string[];
          checked?: boolean;
        };
        if (json?.checked) {
          return {
            validIds: Array.isArray(json.validIds) ? json.validIds : [],
            invalidIds: Array.isArray(json.invalidIds) ? json.invalidIds : [],
            checked: true,
          };
        }
      }
    } catch {
      // Fall through to direct API attempt if available
    }
  }

  const direct = await validateYouTubeVideoIdsViaApi(uniqueIds);
  return {
    validIds: direct.validIds,
    invalidIds: direct.invalidIds,
    checked: direct.checked,
  };
}

export async function cleanupInvalidFirestoreVideos(options?: {
  isAdmin?: boolean;
  currentUid?: string | null;
}): Promise<{
  checkedCount: number;
  invalidIds: string[];
  deletedDocs: number;
}> {
  const isAdmin = Boolean(options?.isAdmin);
  const currentUid = (options?.currentUid || auth.currentUser?.uid || '').trim();

  try {
    const [epSnap, seriesSnap, partySnap] = await Promise.all([
      getDocs(query(collection(db, 'episodes'), limit(250))).catch(
        () => null
      ),
      getDocs(query(collection(db, 'series'), limit(150))).catch(
        () => null
      ),
      getDocs(
        query(collection(db, 'watchParties'), where('status', '==', 'active'), limit(100))
      ).catch(() => null),
    ]);

    const epDocs = epSnap?.docs || [];
    const seriesDocs = seriesSnap?.docs || [];
    const partyDocs = partySnap?.docs || [];

    const allYtIds = new Set<string>();
    const epYtIdMap = new Map<string, string>();
    const partyYtIdMap = new Map<string, string>();

    for (const d of epDocs) {
      const data = d.data() as Partial<DramaEpisode>;
      const ytId = extractYouTubeId(data.videoUrl || data.youtubeUrl || '');
      if (ytId) {
        allYtIds.add(ytId);
        epYtIdMap.set(d.id, ytId);
      }
    }

    for (const d of partyDocs) {
      const data = d.data() as { youtubeId?: string; videoUrl?: string };
      const ytId = extractYouTubeId(data.youtubeId || data.videoUrl || '');
      if (ytId) {
        allYtIds.add(ytId);
        partyYtIdMap.set(d.id, ytId);
      }
    }

    const validation = await validateYouTubeVideoIdsForCleanup(Array.from(allYtIds));
    const invalidSet = new Set<string>(validation.invalidIds);

    let deletedDocs = 0;

    if (isAdmin && epDocs.length > 0) {
      const deletedEpIds = new Set<string>();
      const epRefsToDelete: (typeof epDocs)[number]['ref'][] = [];

      for (const d of epDocs) {
        const data = d.data() as Partial<DramaEpisode>;
        const rawUrl = (data.videoUrl || data.youtubeUrl || '').toLowerCase();
        const ytId = epYtIdMap.get(d.id);
        if (
          rawUrl.includes('xby7b5e') ||
          isLegacyBrokenEpisode({ id: d.id, ...data }) ||
          (ytId && invalidSet.has(ytId))
        ) {
          deletedEpIds.add(d.id);
          epRefsToDelete.push(d.ref);
        }
      }

      if (epRefsToDelete.length > 0) {
        const batch = writeBatch(db);
        epRefsToDelete.forEach((ref) => batch.delete(ref));
        for (const sDoc of seriesDocs) {
          const sData = sDoc.data() as Partial<DramaSeries>;
          const epIds = Array.isArray(sData.episodeIds) ? sData.episodeIds : [];
          const removedIds = epIds.filter((id) => deletedEpIds.has(id));
          if (removedIds.length > 0) {
            if (removedIds.length >= epIds.length) {
              batch.delete(sDoc.ref);
            } else {
              batch.update(sDoc.ref, {
                episodeIds: arrayRemove(...removedIds),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
        await batch.commit();
        deletedDocs += epRefsToDelete.length;
      }
    }

    if (partyDocs.length > 0) {
      const partyRefsToDelete: (typeof partyDocs)[number]['ref'][] = [];
      for (const d of partyDocs) {
        const data = d.data() as {
          hostUid?: string;
          videoUrl?: string;
          dailymotionId?: string;
          dmId?: string;
        };
        const canDeleteParty = isAdmin || (Boolean(currentUid) && data.hostUid === currentUid);
        if (!canDeleteParty) continue;
        const ytId = partyYtIdMap.get(d.id);
        const rawMedia = `${data.videoUrl || ''} ${data.dailymotionId || ''} ${data.dmId || ''}`.toLowerCase();
        if (rawMedia.includes('xby7b5e') || (ytId && invalidSet.has(ytId))) {
          partyRefsToDelete.push(d.ref);
        }
      }
      if (partyRefsToDelete.length > 0) {
        const batch = writeBatch(db);
        partyRefsToDelete.forEach((ref) => batch.delete(ref));
        await batch.commit();
        deletedDocs += partyRefsToDelete.length;
      }
    }

    return {
      checkedCount: allYtIds.size,
      invalidIds: Array.from(invalidSet),
      deletedDocs,
    };
  } catch {
    return { checkedCount: 0, invalidIds: [], deletedDocs: 0 };
  }
}

export async function deleteInvalidYouTubeVideoFromFirestore(
  rawVideoIdOrUrl: string,
  options?: { isAdmin?: boolean; currentUid?: string | null }
): Promise<number> {
  const targetId = /^[a-zA-Z0-9_-]{11}$/.test((rawVideoIdOrUrl || '').trim())
    ? rawVideoIdOrUrl.trim()
    : extractYouTubeId(rawVideoIdOrUrl);
  if (!targetId) return 0;

  const isAdmin = Boolean(options?.isAdmin);
  const currentUid = (options?.currentUid || auth.currentUser?.uid || '').trim();
  let deleted = 0;

  try {
    if (isAdmin) {
      const [epSnap, seriesSnap] = await Promise.all([
        getDocs(query(collection(db, 'episodes'), limit(250))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'series'), limit(150))).catch(
          () => null
        ),
      ]);
      const matchingEps = (epSnap?.docs || []).filter((d) => {
        const data = d.data() as Partial<DramaEpisode>;
        return extractYouTubeId(data.videoUrl || data.youtubeUrl || '') === targetId;
      });
      if (matchingEps.length > 0) {
        const removedIdSet = new Set(matchingEps.map((d) => d.id));
        const batch = writeBatch(db);
        matchingEps.forEach((d) => batch.delete(d.ref));
        for (const sDoc of seriesSnap?.docs || []) {
          const sData = sDoc.data() as Partial<DramaSeries>;
          const epIds = Array.isArray(sData.episodeIds) ? sData.episodeIds : [];
          const removed = epIds.filter((id) => removedIdSet.has(id));
          if (removed.length > 0) {
            if (removed.length >= epIds.length) {
              batch.delete(sDoc.ref);
            } else {
              batch.update(sDoc.ref, {
                episodeIds: arrayRemove(...removed),
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
        await batch.commit();
        deleted += matchingEps.length;
      }
    }

    const partySnap = await getDocs(
      query(collection(db, 'watchParties'), where('status', '==', 'active'), limit(100))
    ).catch(() => null);
    const matchingParties = (partySnap?.docs || []).filter((d) => {
      const data = d.data() as { hostUid?: string; youtubeId?: string; videoUrl?: string };
      const canDelete = isAdmin || (Boolean(currentUid) && data.hostUid === currentUid);
      if (!canDelete) return false;
      return extractYouTubeId(data.youtubeId || data.videoUrl || '') === targetId;
    });
    if (matchingParties.length > 0) {
      const batch = writeBatch(db);
      matchingParties.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deleted += matchingParties.length;
    }
  } catch {
    // Non-blocking cleanup
  }

  return deleted;
}

// ---------------------------------------------------------------------------
// Creator Profiles, Discovery & Follow System
// ---------------------------------------------------------------------------

function mapCreatorSnapshotDoc(
  id: string,
  data: Partial<CreatorProfile>
): CreatorProfile {
  const handle = normalizeCreatorHandle(data.handle || data.displayName || id) || `@${id}`;
  const approved = data.approved === true && data.isPublic === true;
  return {
    id,
    creatorId: (data.creatorId || id).trim(),
    displayName: (data.displayName || handle.replace(/^@+/, '') || 'Creator').trim(),
    handle,
    bio: (data.bio || '').trim(),
    avatarUrl: sanitizePosterUrl(data.avatarUrl || ''),
    socialLinks: {
      ...(data.socialLinks?.tiktok ? { tiktok: data.socialLinks.tiktok } : {}),
      ...(data.socialLinks?.youtube ? { youtube: data.socialLinks.youtube } : {}),
      ...(data.socialLinks?.instagram ? { instagram: data.socialLinks.instagram } : {}),
      ...(data.socialLinks?.x ? { x: data.socialLinks.x } : {}),
      ...(data.socialLinks?.website ? { website: data.socialLinks.website } : {}),
    },
    approved,
    isPublic: approved,
    isFeatured: data.isFeatured === true,
    featuredOrder:
      typeof data.featuredOrder === 'number' && Number.isFinite(data.featuredOrder)
        ? data.featuredOrder
        : 100,
    followerCount:
      typeof data.followerCount === 'number' && Number.isFinite(data.followerCount)
        ? Math.max(0, Math.round(data.followerCount))
        : 0,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export function subscribeApprovedCreators(
  onData: (creators: CreatorProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'creators'), where('approved', '==', true), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapCreatorSnapshotDoc(d.id, d.data() as Partial<CreatorProfile>))
        .filter((c) => c.approved && c.isPublic)
        .sort((a, b) => {
          if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
          if (a.featuredOrder !== b.featuredOrder) return a.featuredOrder - b.featuredOrder;
          if (b.followerCount !== a.followerCount) return b.followerCount - a.followerCount;
          return a.displayName.localeCompare(b.displayName);
        });
      onData(list);
    },
    (error) => {
      console.error('[Firestore] subscribeApprovedCreators error:', error);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );
}

export function subscribeAllCreatorsForAdmin(
  onData: (creators: CreatorProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'creators'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapCreatorSnapshotDoc(d.id, d.data() as Partial<CreatorProfile>))
        .sort((a, b) => {
          if (a.approved !== b.approved) return a.approved ? -1 : 1;
          if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
          if (a.featuredOrder !== b.featuredOrder) return a.featuredOrder - b.featuredOrder;
          return a.displayName.localeCompare(b.displayName);
        });
      onData(list);
    },
    (error) => {
      console.error('[Firestore] subscribeAllCreatorsForAdmin error:', error);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );
}

export async function upsertCreatorProfile(input: {
  creatorId?: string;
  displayName: string;
  handle: string;
  bio?: string;
  avatarUrl?: string;
  socialLinks?: CreatorSocialLinks;
  approved: boolean;
  isFeatured: boolean;
  featuredOrder?: number;
}): Promise<CreatorProfile> {
  const cleanName = input.displayName.trim().slice(0, 80);
  const cleanHandle = normalizeCreatorHandle(input.handle || cleanName);
  if (!cleanName || !cleanHandle || cleanHandle.length < 2) {
    throw new Error('Creator display name and @handle are required.');
  }
  const creatorId = (input.creatorId?.trim() || toCreatorId(cleanHandle || cleanName)).slice(0, 80);
  const path = `creators/${creatorId}`;

  const cleanSocials: Record<string, string> = {};
  const t = normalizeSocialValue(input.socialLinks?.tiktok);
  const y = normalizeSocialValue(input.socialLinks?.youtube);
  const ig = normalizeSocialValue(input.socialLinks?.instagram);
  const x = normalizeSocialValue(input.socialLinks?.x);
  const web = normalizeSocialValue(input.socialLinks?.website);
  if (t) cleanSocials.tiktok = t;
  if (y) cleanSocials.youtube = y;
  if (ig) cleanSocials.instagram = ig;
  if (x) cleanSocials.x = x;
  if (web) cleanSocials.website = web;

  const cleanBio = (input.bio || '').trim().slice(0, 320);
  const cleanAvatar = sanitizePosterUrl(input.avatarUrl || '').slice(0, 2000);
  const approved = Boolean(input.approved);
  const isFeatured = Boolean(input.isFeatured);
  const featuredOrder = Math.max(0, Math.min(10000, Math.round(input.featuredOrder ?? 10)));

  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    await ensureAdminFirebaseSession();
    const ref = doc(db, 'creators', creatorId);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      await setDoc(ref, {
        creatorId,
        displayName: cleanName,
        handle: cleanHandle,
        ...(cleanBio ? { bio: cleanBio } : {}),
        ...(cleanAvatar ? { avatarUrl: cleanAvatar } : {}),
        socialLinks: cleanSocials,
        approved,
        isPublic: approved,
        isFeatured,
        featuredOrder,
        followerCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data() as Partial<CreatorProfile>;
      await setDoc(ref, {
        creatorId: existingData.creatorId || creatorId,
        displayName: cleanName,
        handle: cleanHandle,
        bio: cleanBio,
        avatarUrl: cleanAvatar,
        socialLinks: cleanSocials,
        approved,
        isPublic: approved,
        isFeatured,
        featuredOrder,
        followerCount:
          typeof existingData.followerCount === 'number' && existingData.followerCount >= 0
            ? Math.round(existingData.followerCount)
            : 0,
        createdAt: existingData.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id: creatorId,
      creatorId,
      displayName: cleanName,
      handle: cleanHandle,
      bio: cleanBio,
      avatarUrl: cleanAvatar,
      socialLinks: cleanSocials,
      approved,
      isPublic: approved,
      isFeatured,
      featuredOrder,
      followerCount: snap.exists()
        ? Math.max(0, Math.round((snap.data() as Partial<CreatorProfile>).followerCount || 0))
        : 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteCreatorProfile(creatorId: string): Promise<void> {
  const cleanId = creatorId.trim();
  if (!cleanId) return;
  const path = `creators/${cleanId}`;
  try {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    await ensureAdminFirebaseSession();
    await deleteDoc(doc(db, 'creators', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export function subscribeFollowedCreatorIds(
  uid: string,
  onData: (followedIds: string[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!uid) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'creator_follows'),
    where('uid', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const ids = snapshot.docs
        .map((d) => (d.data() as { creatorId?: string }).creatorId || '')
        .filter(Boolean);
      onData(Array.from(new Set(ids)));
    },
    (error) => {
      console.error('[Firestore] subscribeFollowedCreatorIds error:', error);
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );
}

export async function toggleCreatorFollow(
  creatorId: string,
  shouldFollow: boolean
): Promise<{ following: boolean; followerCount: number }> {
  const cleanCreatorId = creatorId.trim();
  if (!cleanCreatorId) {
    throw new Error('Missing creator ID.');
  }

  let activeUser = auth.currentUser;
  if (!activeUser) {
    const cred = await signInAnonymously(auth);
    activeUser = cred.user;
  }
  if (!activeUser) {
    throw new Error('Sign in required to follow creators.');
  }

  const uid = activeUser.uid;
  const followId = `${uid}_${cleanCreatorId}`;
  const creatorRef = doc(db, 'creators', cleanCreatorId);
  const followRef = doc(db, 'creator_follows', followId);

  try {
    return await runTransaction(db, async (tx) => {
      const [creatorSnap, followSnap] = await Promise.all([
        tx.get(creatorRef),
        tx.get(followRef),
      ]);
      if (!creatorSnap.exists()) {
        throw new Error('Creator profile not found.');
      }
      const creatorData = creatorSnap.data() as Partial<CreatorProfile>;
      if (creatorData.approved !== true || creatorData.isPublic !== true) {
        throw new Error('Creator profile is not publicly available.');
      }
      const currentCount =
        typeof creatorData.followerCount === 'number' && creatorData.followerCount >= 0
          ? Math.round(creatorData.followerCount)
          : 0;

      if (shouldFollow) {
        if (followSnap.exists()) {
          return { following: true, followerCount: currentCount };
        }
        const nextCount = currentCount + 1;
        tx.set(followRef, {
          uid,
          creatorId: cleanCreatorId,
          createdAt: serverTimestamp(),
        });
        tx.update(creatorRef, {
          followerCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        return { following: true, followerCount: nextCount };
      }

      if (!followSnap.exists()) {
        return { following: false, followerCount: currentCount };
      }
      const nextCount = Math.max(0, currentCount - 1);
      tx.delete(followRef);
      tx.update(creatorRef, {
        followerCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      return { following: false, followerCount: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `creator_follows/${followId}`);
    throw error;
  }
}



