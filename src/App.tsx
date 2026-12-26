import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInAnonymously, signInWithPopup } from 'firebase/auth';
import {
  AlertTriangle,
  Clapperboard,
  Crown,
  FileText,
  Flame,
  Gamepad2,
  HelpCircle,
  ScrollText,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { AdminBoardPage } from './components/AdminBoardPage';
import { type ArcadeGameId, MemoryArcadeSection } from './components/BoostMiniGames';
import { BoostSponsorAdModal } from './components/BoostSponsorAdModal';
import { BoostTab } from './components/BoostTab';
import { BottomNavBar } from './components/BottomNavBar';
import { BottomAdBanner } from './components/BottomAdBanner';
import { CheckInVaultTab } from './components/CheckInVaultTab';
import { CoinStoreModal } from './components/CoinStoreModal';
import { ConfettiExplosion } from './components/ConfettiExplosion';
import { CreatorProfileModal } from './components/CreatorProfileModal';
import CreatorSubmissionForm from './components/CreatorSubmissionForm';
import { DiscoverCreatorsModal } from './components/DiscoverCreatorsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeaturedPartnerOfferModal } from './components/FeaturedPartnerOfferModal';
import { ForYouTab } from './components/ForYouTab';
import {
  HumanVerificationModal,
  getIsHumanVerified,
  resetHumanVerified,
} from './components/HumanVerificationModal';
import { InAppBrowserBanner } from './components/InAppBrowserBanner';
import { InstallAppModal } from './components/InstallAppWidget';
import { usePWAInstall } from './hooks/usePWAInstall';
import { LeaderboardTab } from './components/LeaderboardTab';
import { LuckySpinWheelModal, type SpinSliceSpec } from './components/LuckySpinWheelModal';
import { MeSettingsModal } from './components/MeSettingsModal';
import { MeTab, readProfileAvatarForLeaderboard } from './components/MeTab';
import { MysteryRevealState, MysteryVaultCard } from './components/MysteryVaultCard';
import { RealisticGoldCoin } from './components/RealisticGoldCoin';
import {
  SpotlightWalkthrough,
  hasCompletedWalkthrough,
} from './components/SpotlightWalkthrough';
import { SupportChatWidget } from './components/SupportChatWidget';
import { TopHeader } from './components/TopHeader';
import { VipSplashScreen } from './components/VipSplashScreen';
import { WatchPartyEntryAdModal } from './components/WatchPartyEntryAdModal';
import { WatchPartyLobbyModal } from './components/WatchPartyLobbyModal';
import { WatchTab } from './components/WatchTab';
import {
  ADMIN_PASSCODE,
  BRAND_NAME,
  DEFAULT_POOL_PRIZE_ZAR,
  DEFAULT_QUALIFICATION_THRESHOLD,
  MONETAG_AD_URL,
  MYSTERY_CYCLE_BOXES,
  REFERRAL_REWARD_COINS,
  STREAK_DAYS,
  WATCH_PARTY_ENTRY_AD_COUNT,
  WATCH_PARTY_ENTRY_COIN_COST,
  buildPersonalInviteLink,
  extractYouTubeId,
  getCurrentWeekKey,
  getMondayStartTimestampSAST,
  getTodayDateKey,
  getTodayWeekdayKey,
  resolveSponsorLink,
  sanitizeExternalUrl,
  sanitizeTiktokHandle,
  sanitizeWhatsappChannelUrl,
} from './constants';
import { CatalogProvider, useCatalog } from './context/CatalogContext';
import { auth, googleProvider } from './firebase';
import {
  adminAdjustPlayerCoins,
  awardHeroBonusCoins,
  awardMysteryBoxCoins,
  awardPlayerCoins,
  awardSpinWheelCoins,
  awardWatchPotCoins,
  claimBoostRewardInFirestore,
  claimStreakDay,
  cleanupInvalidFirestoreVideos,
  completeBoostSponsorAdInFirestore,
  creditCoinStorePurchaseInFirestore,
  deleteInvalidYouTubeVideoFromFirestore,
  ensureAdminFirebaseSession,
  evaluateSundayPoolRollover,
  fetchPlayerProfile,
  markEpisodeAsWatched,
  markReferralClaimed,
  mergeWatchedEpisodeId,
  purgeLegacyAndStrayEpisodesFromFirestore,
  recordVerifiedReferralVisit,
  spendPlayerCoinsAtomic,
  subscribeAppConfig,
  subscribeFollowedCreatorIds,
  subscribeLeaderboard,
  subscribeMysteryWinners,
  subscribePlayerPrivate,
  subscribePrizeWins,
  subscribeReferralsForUser,
  subscribeTransactions,
  syncPlayerTrackingId,
  toggleCreatorFollow,
  unlockAdminAccess,
  updateEmbeddedAdHtml,
  updateLiveTickerConfig,
  updateMysteryAndRolloverConfig,
  updateSponsorAdUrl,
  updateTiktokHandle,
  updateWhatsappChannelUrl,
} from './services/dramawinService';
import {
  clearActiveWatchPartySessionState,
  clearLocalWatchPartyPlaybackSnapshot,
  clearWatchPartyRoomUnlocked,
  createPaidCustomWatchPartyRoom,
  createWatchPartyRoom,
  endWatchPartyRoom,
  fetchWatchPartyRoom,
  getOrCreateDramawinUserId,
  getWatchPartySeriesQueue,
  heartbeatWatchPartyParticipant,
  isPaidCustomRoomData,
  isWatchPartyRoomActiveOrEnded,
  isWatchPartyRoomFull,
  isWatchPartyRoomHost,
  isWatchPartyRoomOpen,
  joinWatchPartyRoom,
  leaveWatchPartyRoom,
  loadLocalUnlockedWatchPartyRoomIds,
  markWatchPartyRoomUnlocked,
  normalizeRoomCode,
  parseDurationLabelToSeconds,
  saveWatchPartySessionState,
  seedWatchPartyRoomCache,
  setWatchPartyParticipantReady,
  startWatchPartyPlayback,
  subscribeWatchPartyParticipants,
  subscribeWatchPartyRoom,
  switchWatchPartyEpisode,
  syncWatchPartyPlayback,
  syncWatchPartyViewerCount,
} from './services/watchPartyService';
import {
  captureInitialTrafficAttribution,
  flushPendingAnalytics,
  initAnalyticsVisit,
  isAnalyticsOptedOut,
  setAnalyticsOptedOut,
  trackConversion,
  trackPageView,
} from './services/analyticsService';
import {
  FULL_EPISODE_UNLOCK_COINS,
  buildLiveShowsFromCatalog,
  buildModernPlayerEpisode,
  markYouTubeVideoInvalid,
  subscribeInvalidYouTubeVideos,
} from './utils/modernCatalog';
import {
  AppConfig,
  AppTab,
  CoinTransaction,
  CreatorProfile,
  CustomWatchPartyPaymentMethod,
  DramaEpisode,
  LeaderboardPlayer,
  MysteryWinnerRecord,
  CoinPack,
  PlayerPrivate,
  PrizeWinRecord,
  ToastNotice,
  WatchPartyParticipant,
  WatchPartyRoom,
  WeekDayKey,
} from './types';
import {
  BOOST_ARCADE_COOLDOWN_MS,
  BOOST_DAILY_GAME_COIN_CAP,
  BoostTrackerState,
  DailySpinState,
  MAX_EXTRA_SPINS_PER_DAY,
  addLocalPrizeWin,
  applyLocalCoinMutation,
  claimLocalMysteryBox,
  getOrCreateGuestSession,
  getOrCreatePlayerTrackingId,
  loadBoostTrackerState,
  loadDailySpinState,
  loadLocalAppConfig,
  loadLocalFollowedCreatorIds,
  loadLocalLeaderboard,
  loadLocalMysteryWinners,
  loadLocalPrizeWins,
  loadLocalTransactions,
  loadMyListSeriesIds,
  loadUnlockedArchiveMovieIds,
  markArchiveMovieUnlocked,
  mergeLeaderboardWithSeedPlayers,
  saveBoostTrackerState,
  saveDailySpinState,
  saveLocalAppConfig,
  saveLocalFollowedCreatorIds,
  toggleMyListSeriesId,
  updateLocalGuestUsername,
  upsertLocalLeaderboardPlayer,
} from './utils/localState';
import {
  playCoinChime,
  playCoinPotCashChime,
  playVictoryFanfare,
  setSoundMuted,
  unlockAudioEngine,
} from './utils/sound';

const ADMIN_SESSION_KEY = 'dramawin_admin_unlocked';
const CLOUD_OPENED_BOXES_PREFIX = 'dramawin_cloud_opened_boxes_';
const REFERRED_BY_STORAGE_KEY = 'dramawin_referred_by_v1';

function readCloudOpenedBoxes(uid: string, dateKey: string): number[] {
  try {
    const raw = window.localStorage.getItem(`${CLOUD_OPENED_BOXES_PREFIX}${uid}_${dateKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter((n): n is number => typeof n === 'number');
    return cleaned.length >= MYSTERY_CYCLE_BOXES ? [] : cleaned;
  } catch {
    return [];
  }
}

function writeCloudOpenedBoxes(uid: string, dateKey: string, boxes: number[]): void {
  try {
    window.localStorage.setItem(`${CLOUD_OPENED_BOXES_PREFIX}${uid}_${dateKey}`, JSON.stringify(boxes));
  } catch {
    // Ignore storage quota errors
  }
}

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const search = window.location.search.toLowerCase();
  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    path.endsWith('/admin') ||
    hash === '#/admin' ||
    hash.startsWith('#/admin/') ||
    hash === '#admin' ||
    search.includes('route=admin') ||
    search.includes('page=admin') ||
    search.includes('tab=admin') ||
    search.includes('admin=true') ||
    search.includes('admin=1')
  );
}

function extractReferralIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const paramRef = (url.searchParams.get('ref') || url.searchParams.get('invite') || '').trim();
    if (/^[a-zA-Z0-9_\-]{3,128}$/.test(paramRef)) {
      return paramRef;
    }

    const cleanPath = url.pathname.replace(/^\/+|\/+$/g, '');
    if (
      cleanPath &&
      cleanPath !== 'admin' &&
      !cleanPath.toLowerCase().startsWith('admin/') &&
      !cleanPath.includes('.') &&
      /^[a-zA-Z0-9_\-]{6,128}$/.test(cleanPath)
    ) {
      return cleanPath;
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}

function extractWatchPartyIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const partyParam = normalizeRoomCode(
      url.searchParams.get('room') ||
        url.searchParams.get('lobby') ||
        url.searchParams.get('party') ||
        ''
    );
    return partyParam.length >= 4 ? partyParam : null;
  } catch {
    return null;
  }
}

function DramaWinApp() {
  const {
    episodes,
    sections,
    cloudSeries,
    approvedCreators,
    catalogError,
    createSection,
    renameSection,
    deleteSection,
    updateSeriesPoster,
    addEpisode,
    updateEpisode,
    deleteEpisode,
    reorderSeries,
    restoreCatalogDefaults,
  } = useCatalog();

  const initialSession = useMemo(() => getOrCreateGuestSession(), []);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [guestPlayer, setGuestPlayer] = useState<LeaderboardPlayer>(initialSession.player);
  const [guestPrivate, setGuestPrivate] = useState<PlayerPrivate>(initialSession.privateProfile);

  const [cloudPrivateProfile, setCloudPrivateProfile] = useState<PlayerPrivate | null>(null);
  const [cloudLeaderboard, setCloudLeaderboard] = useState<LeaderboardPlayer[]>([]);
  const [cloudAppConfig, setCloudAppConfig] = useState<AppConfig | null>(null);
  const [cloudWinners, setCloudWinners] = useState<MysteryWinnerRecord[]>([]);
  const [cloudTransactions, setCloudTransactions] = useState<CoinTransaction[]>([]);

  const [localLeaderboard, setLocalLeaderboard] = useState<LeaderboardPlayer[]>(() =>
    loadLocalLeaderboard(initialSession.player)
  );
  const [localAppConfig, setLocalAppConfig] = useState<AppConfig>(() => loadLocalAppConfig());
  const [localWinners, setLocalWinners] = useState<MysteryWinnerRecord[]>(() =>
    loadLocalMysteryWinners()
  );
  const [localTransactions, setLocalTransactions] = useState<CoinTransaction[]>(() =>
    loadLocalTransactions(initialSession.player.uid)
  );
  const [cloudPrizeWins, setCloudPrizeWins] = useState<PrizeWinRecord[]>([]);
  const [localPrizeWins, setLocalPrizeWins] = useState<PrizeWinRecord[]>(() =>
    loadLocalPrizeWins()
  );

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminPath());
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [adminAuthReady, setAdminAuthReady] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<AppTab>('watch');
  const [externalWatchEpisode, setExternalWatchEpisode] = useState<DramaEpisode | null>(null);
  const [watchPlayerOpen, setWatchPlayerOpen] = useState(false);
  const [homeReturnNonce, setHomeReturnNonce] = useState(0);
  const [giftVaultModalOpen, setGiftVaultModalOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [leaderboardModalOpen, setLeaderboardModalOpen] = useState(false);
  const [creatorPortalOpen, setCreatorPortalOpen] = useState(false);
  const [arcadeGamesModalOpen, setArcadeGamesModalOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [profileVersion, setProfileVersion] = useState(0);
  const {
    isInstallable: isPwaInstallable,
    isInstalled: isPwaInstalled,
    install: triggerPwaInstall,
  } = usePWAInstall();
  const [referralsJoinedCount, setReferralsJoinedCount] = useState(0);
  const [myListSeriesIds, setMyListSeriesIds] = useState<string[]>(() => loadMyListSeriesIds());
  const [followedCreatorIds, setFollowedCreatorIds] = useState<string[]>(() =>
    loadLocalFollowedCreatorIds(initialSession.player.uid)
  );
  const [followPendingCreatorId, setFollowPendingCreatorId] = useState<string | null>(null);
  const [selectedCreatorProfile, setSelectedCreatorProfile] = useState<CreatorProfile | null>(null);
  const [discoverCreatorsOpen, setDiscoverCreatorsOpen] = useState(false);
  const [unlockedMovieIds, setUnlockedMovieIds] = useState<string[]>(() =>
    loadUnlockedArchiveMovieIds()
  );
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [cloudOpenedBoxes, setCloudOpenedBoxes] = useState<number[]>([]);
  const [mysteryReveal, setMysteryReveal] = useState<MysteryRevealState | null>(null);
  const [mysteryVoucherModal, setMysteryVoucherModal] = useState<{
    winner: MysteryWinnerRecord;
    newPoolPrizeZar?: number;
  } | null>(null);

  const [muted, setMuted] = useState<boolean>(() => {
    setSoundMuted(false);
    return false;
  });
  const [confettiActive, setConfettiActive] = useState(false);
  const [splashDone, setSplashDone] = useState<boolean>(() => isAdminPath());
  const [sponsorOffer, setSponsorOffer] = useState<{
    claimLabel: string;
    readyHeadline?: string;
    initialVisited?: boolean;
    countdownSeconds?: number;
    autoClaimOnComplete?: boolean;
    rewardAction?: () => Promise<void>;
    onCancel?: () => void;
  } | null>(null);
  const [resumePlaybackSignal, setResumePlaybackSignal] = useState(0);
  const [watchPartyModalOpen, setWatchPartyModalOpen] = useState(false);
  const [watchPartyModalInitialEpisode, setWatchPartyModalInitialEpisode] =
    useState<DramaEpisode | null>(null);
  const [watchPartyModalInitialTab, setWatchPartyModalInitialTab] = useState<'create' | 'join'>(
    'create'
  );
  const [watchPartyModalInitialRoom, setWatchPartyModalInitialRoom] =
    useState<WatchPartyRoom | null>(null);
  const [activeWatchPartyRoom, setActiveWatchPartyRoom] = useState<WatchPartyRoom | null>(null);
  const [activeWatchPartyRole, setActiveWatchPartyRole] = useState<'host' | 'guest'>('guest');
  const [watchPartyViewerCount, setWatchPartyViewerCount] = useState(1);
  const [watchPartyParticipants, setWatchPartyParticipants] = useState<WatchPartyParticipant[]>([]);
  const [unlockedWatchPartyRoomIds, setUnlockedWatchPartyRoomIds] = useState<string[]>(() =>
    loadLocalUnlockedWatchPartyRoomIds()
  );
  const [pendingWatchPartyGate, setPendingWatchPartyGate] = useState<{
    room: WatchPartyRoom;
    role: 'host' | 'guest';
  } | null>(null);
  const [isHumanVerified, setIsHumanVerified] = useState<boolean>(() => getIsHumanVerified());
  const [coinStoreOpen, setCoinStoreOpen] = useState(false);
  const [analyticsOptOutState, setAnalyticsOptOutState] = useState<boolean>(() =>
    isAnalyticsOptedOut()
  );

  // Synchronously capture UTM & referral attribution before any URL normalization runs
  useMemo(() => {
    if (typeof window !== 'undefined' && !isAdminPath()) {
      captureInitialTrafficAttribution();
    }
    return true;
  }, []);

  useEffect(() => {
    if (activeTab !== 'watch') {
      setWatchPlayerOpen(false);
    }
  }, [activeTab]);

  const streakReminderShownRef = useRef<string | null>(null);
  const purgedStrayFirestoreRef = useRef<boolean>(false);
  const syncedFirestoreCatalogVersionRef = useRef<number>(0);
  const triedAnonAuthRef = useRef<boolean>(false);
  const cloudOpenedBoxesRef = useRef<number[]>(cloudOpenedBoxes);
  const toastTimerRef = useRef<number | null>(null);
  const capturedReferrerRef = useRef<string | null>(extractReferralIdFromLocation());
  const capturedPartyCodeRef = useRef<string | null>(extractWatchPartyIdFromLocation());
  const autoJoinedPartyRef = useRef<boolean>(false);
  const recordedIncomingRefSentRef = useRef<boolean>(false);
  const trackedVideoPlayRef = useRef<boolean>(false);
  const claimingReferralIdsRef = useRef<Set<string>>(new Set());
  const activeWatchPartyRoomRef = useRef<WatchPartyRoom | null>(activeWatchPartyRoom);
  const activeWatchPartyRoleRef = useRef<'host' | 'guest'>(activeWatchPartyRole);
  const unlockedWatchPartyRoomIdsRef = useRef<string[]>(unlockedWatchPartyRoomIds);

  useEffect(() => {
    activeWatchPartyRoomRef.current = activeWatchPartyRoom;
  }, [activeWatchPartyRoom]);

  useEffect(() => {
    activeWatchPartyRoleRef.current = activeWatchPartyRole;
  }, [activeWatchPartyRole]);

  useEffect(() => {
    unlockedWatchPartyRoomIdsRef.current = unlockedWatchPartyRoomIds;
  }, [unlockedWatchPartyRoomIds]);

  useEffect(() => {
    cloudOpenedBoxesRef.current = cloudOpenedBoxes;
  }, [cloudOpenedBoxes]);

  useEffect(() => {
    if (!mysteryReveal) return;
    if (mysteryReveal.kind === 'oops' || (mysteryReveal.coins ?? 0) === 0) {
      const timer = window.setTimeout(() => {
        setMysteryReveal((curr) =>
          curr &&
          curr.boxNumber === mysteryReveal.boxNumber &&
          curr.dateKey === mysteryReveal.dateKey
            ? null
            : curr
        );
      }, 3000);
      return () => window.clearTimeout(timer);
    }
  }, [mysteryReveal]);

  const startSponsorRewardFlow = useCallback(
    (
      rewardAction?: () => Promise<void>,
      options?: {
        claimLabel?: string;
        readyHeadline?: string;
        initialVisited?: boolean;
        countdownSeconds?: number;
        autoClaimOnComplete?: boolean;
        onCancel?: () => void;
      }
    ) => {
      setSponsorOffer({
        claimLabel: options?.claimLabel || 'Claim Reward',
        readyHeadline: options?.readyHeadline,
        initialVisited: options?.initialVisited,
        countdownSeconds: options?.countdownSeconds,
        autoClaimOnComplete: options?.autoClaimOnComplete,
        rewardAction,
        onCancel: options?.onCancel,
      });
    },
    []
  );

  // Never leave a stale sponsor countdown overlay queued behind an active Watch Party lobby.
  useEffect(() => {
    if (watchPartyModalOpen || isWatchPartyRoomActiveOrEnded(activeWatchPartyRoom)) {
      setSponsorOffer(null);
      setBoostAdModalOpen(false);
      setBoostAdOfferLaunchedAt(null);
    }
  }, [watchPartyModalOpen, activeWatchPartyRoom]);

  // Use cloud session only if user is signed into Firebase Auth AND has a cloud profile;
  // otherwise run 100% seamlessly in instant localStorage mode with zero auth wall.
  const isCloudMode = Boolean(firebaseUser && cloudPrivateProfile);

  const guestTrackingId = useMemo(() => getOrCreatePlayerTrackingId(), []);
  const playerTrackingId =
    firebaseUser && !firebaseUser.isAnonymous ? firebaseUser.uid : guestTrackingId;

  const currentPlayer: LeaderboardPlayer = useMemo(() => {
    if (isCloudMode && firebaseUser) {
      return (
        cloudLeaderboard.find((p) => p.uid === firebaseUser.uid) || {
          uid: firebaseUser.uid,
          trackingId: playerTrackingId,
          username: 'Player',
          coins: 0,
          weeklyCoins: 0,
          qualified: false,
          streakCount: cloudPrivateProfile?.claimedDays?.length || 0,
          isPublic: true,
        }
      );
    }
    return guestPlayer;
  }, [isCloudMode, firebaseUser, cloudLeaderboard, cloudPrivateProfile, guestPlayer, playerTrackingId]);

  const privateProfile: PlayerPrivate = useMemo(
    () => (isCloudMode && cloudPrivateProfile ? cloudPrivateProfile : guestPrivate),
    [isCloudMode, cloudPrivateProfile, guestPrivate]
  );

  const syncedTrackingRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isCloudMode || !firebaseUser || firebaseUser.isAnonymous) return;
    const needPublicSync = currentPlayer.trackingId !== playerTrackingId;
    const needPrivateSync = privateProfile.trackingId !== playerTrackingId;
    if (!needPublicSync && !needPrivateSync) return;

    const attemptKey = `${firebaseUser.uid}:${playerTrackingId}:${needPublicSync ? 1 : 0}${needPrivateSync ? 1 : 0}`;
    if (syncedTrackingRef.current === attemptKey) return;
    syncedTrackingRef.current = attemptKey;

    void syncPlayerTrackingId(firebaseUser.uid, playerTrackingId, {
      syncPublic: needPublicSync,
      syncPrivate: needPrivateSync,
    }).catch(() => {
      // Keep non-blocking if offline or rules reject
    });
  }, [
    isCloudMode,
    firebaseUser,
    currentPlayer.trackingId,
    privateProfile.trackingId,
    playerTrackingId,
  ]);

  const leaderboard: LeaderboardPlayer[] = useMemo(
    () =>
      mergeLeaderboardWithSeedPlayers(
        isCloudMode ? cloudLeaderboard : localLeaderboard,
        currentPlayer
      ),
    [isCloudMode, cloudLeaderboard, localLeaderboard, currentPlayer]
  );

  const appConfig: AppConfig = useMemo(() => {
    const base = cloudAppConfig ? cloudAppConfig : localAppConfig;
    return {
      ...base,
      sponsorAdUrl: resolveSponsorLink(base.sponsorAdUrl),
      whatsappChannelUrl: sanitizeWhatsappChannelUrl(base.whatsappChannelUrl),
      tiktokHandle: sanitizeTiktokHandle(base.tiktokHandle),
    };
  }, [cloudAppConfig, localAppConfig]);

  const mysteryWinners: MysteryWinnerRecord[] = useMemo(
    () => (isCloudMode ? cloudWinners : localWinners),
    [isCloudMode, cloudWinners, localWinners]
  );

  const transactions: CoinTransaction[] = useMemo(
    () => (isCloudMode ? cloudTransactions : localTransactions),
    [isCloudMode, cloudTransactions, localTransactions]
  );

  const prizeWins: PrizeWinRecord[] = useMemo(() => {
    const merged = new Map<string, PrizeWinRecord>();
    cloudPrizeWins.forEach((w) => merged.set(w.id, w));
    localPrizeWins.forEach((w) => {
      if (!merged.has(w.id)) merged.set(w.id, w);
    });
    return Array.from(merged.values()).sort((a, b) => {
      const tA = a.createdAt?.toMillis?.() || a.createdAtMs || 0;
      const tB = b.createdAt?.toMillis?.() || b.createdAtMs || 0;
      return tB - tA;
    });
  }, [cloudPrizeWins, localPrizeWins]);

  const latestStateRef = useRef({
    isCloudMode,
    firebaseUser,
    currentPlayer,
    privateProfile,
    appConfig,
    muted,
  });

  useEffect(() => {
    latestStateRef.current = {
      isCloudMode,
      firebaseUser,
      currentPlayer,
      privateProfile,
      appConfig,
      muted,
    };
  }, [isCloudMode, firebaseUser, currentPlayer, privateProfile, appConfig, muted]);

  // Unlock Web Audio engine on first user gesture
  useEffect(() => {
    const unlock = () => {
      unlockAudioEngine();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Listen to browser history popstate & hashchange for /admin route sync
  useEffect(() => {
    const handlePop = () => {
      setIsAdminRoute(isAdminPath());
    };
    window.addEventListener('popstate', handlePop);
    window.addEventListener('hashchange', handlePop);
    return () => {
      window.removeEventListener('popstate', handlePop);
      window.removeEventListener('hashchange', handlePop);
    };
  }, []);

  const navigateToApp = useCallback(() => {
    if (typeof window !== 'undefined' && isAdminPath()) {
      try {
        window.history.pushState({}, '', '/');
      } catch {
        window.location.hash = '';
      }
    }
    setIsAdminRoute(false);
  }, []);

  const navigateToAdmin = useCallback(() => {
    if (typeof window !== 'undefined' && !isAdminPath()) {
      try {
        window.history.pushState({}, '', '/admin');
      } catch {
        window.location.hash = '#/admin';
      }
    }
    setIsAdminRoute(true);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      coinsAwarded?: number,
      tone: ToastNotice['tone'] = 'gold',
      action?: { label: string; onClick: () => void },
      durationMs = 4000
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToast({
        id,
        message,
        coinsAwarded,
        tone,
        actionLabel: action?.label,
        onAction: action?.onClick,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    unlockAudioEngine();
    setMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  }, []);

  // Always subscribe to public Firestore appConfig for ALL visitors (zero auth wall)
  useEffect(() => {
    const unsubConfig = subscribeAppConfig(
      (cfg) => {
        const normalized: AppConfig = {
          ...cfg,
          sponsorAdUrl: resolveSponsorLink(cfg.sponsorAdUrl),
          whatsappChannelUrl: sanitizeWhatsappChannelUrl(cfg.whatsappChannelUrl),
          tiktokHandle: sanitizeTiktokHandle(cfg.tiktokHandle),
        };
        setCloudAppConfig(normalized);
        setLocalAppConfig(saveLocalAppConfig(normalized));
      },
      () => {
        // Keep local fallback active if Firestore is unreachable
      }
    );

    return () => {
      unsubConfig();
    };
  }, []);

  // Silent background Firebase guest auth + full cloud sync for verified Google players & admin
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCloudPrivateProfile(null);
        setCloudLeaderboard([]);
        setCloudWinners([]);
        setCloudTransactions([]);
        setCloudPrizeWins([]);
        setCloudOpenedBoxes([]);
        if (!triedAnonAuthRef.current) {
          triedAnonAuthRef.current = true;
          void signInAnonymously(auth).catch(() => {
            // Keep instant local play active even if anonymous auth is unavailable
          });
        }
        return;
      }

      // Anonymous guest users stay in instant local coin mode with zero permission errors,
      // while remaining authenticated in Firebase for Support Messages & Prize Claims.
      if (user.isAnonymous) {
        setCloudPrivateProfile(null);
        setCloudOpenedBoxes([]);
        void flushPendingAnalytics();
        return;
      }

      trackConversion('registration');
      void flushPendingAnalytics();
      setCloudOpenedBoxes(readCloudOpenedBoxes(user.uid, getTodayDateKey()));
      try {
        const { privateProfile: loadedPrivate } = await fetchPlayerProfile(user.uid);
        setCloudPrivateProfile(loadedPrivate);
      } catch {
        setCloudPrivateProfile(null);
      }
    });
    return () => unsub();
  }, []);

  // Initialize anonymous visitor session immediately on landing (even before registration/coins)
  const isRegisteredVisitor = useMemo(() => {
    if (firebaseUser && !firebaseUser.isAnonymous) return true;
    const uname = (currentPlayer.username || '').trim();
    return Boolean(uname && uname !== 'Player' && !/^Player_[A-Za-z0-9]+$/i.test(uname));
  }, [firebaseUser, currentPlayer.username]);

  useEffect(() => {
    if (isAdminRoute) return;
    initAnalyticsVisit(isRegisteredVisitor);
  }, [isAdminRoute, isRegisteredVisitor]);

  // Deduplicated Page Activity tracking across Homepage, AI Short Dramas, Video Pages, Watch Lobby, Creators & Rewards
  useEffect(() => {
    if (isAdminRoute) return;
    if (watchPartyModalOpen) {
      trackPageView('watch_lobby');
      return;
    }
    if (selectedCreatorProfile) {
      trackPageView('creator_profile');
      return;
    }
    if (discoverCreatorsOpen) {
      trackPageView('creator_discovery');
      return;
    }
    if (
      watchPlayerOpen ||
      Boolean(activeWatchPartyRoom && activeWatchPartyRoom.status !== 'ended')
    ) {
      trackPageView('video_page');
      return;
    }
    if (activeTab === 'watch') {
      trackPageView('home');
    } else if (activeTab === 'foryou') {
      trackPageView('ai_short_dramas');
    } else if (activeTab === 'vault' || activeTab === 'boost') {
      trackPageView('rewards');
    }
  }, [
    isAdminRoute,
    activeTab,
    watchPlayerOpen,
    watchPartyModalOpen,
    discoverCreatorsOpen,
    selectedCreatorProfile,
    activeWatchPartyRoom,
  ]);

  // Also record video_play conversion once when a player screen opens (covers iframe/embed playback seamlessly)
  useEffect(() => {
    if (isAdminRoute || trackedVideoPlayRef.current) return;
    if (
      watchPlayerOpen ||
      Boolean(activeWatchPartyRoom && activeWatchPartyRoom.status !== 'ended')
    ) {
      trackedVideoPlayRef.current = true;
      trackConversion('video_play');
    }
  }, [isAdminRoute, watchPlayerOpen, activeWatchPartyRoom]);

  const cleanedFirestoreVideosRef = useRef<string | null>(null);

  // Automatically purge stray Gojo/anime or legacy broken episode docs once an admin is signed in
  useEffect(() => {
    if (!firebaseUser || firebaseUser.isAnonymous) return;
    const isOwnerOrAdmin =
      firebaseUser.email === 'gerinaicker04@gmail.com' ||
      (adminUnlocked && firebaseUser.emailVerified);
    if (!isOwnerOrAdmin) return;

    const needsPurge = !purgedStrayFirestoreRef.current;
    if (!needsPurge) return;
    purgedStrayFirestoreRef.current = true;

    void (async () => {
      await purgeLegacyAndStrayEpisodesFromFirestore().catch(() => {});
    })();
  }, [firebaseUser, adminUnlocked]);

  // Run YouTube Data API v3 embeddability/region cleanup against Firestore docs & sync client invalid cache
  useEffect(() => {
    if (!firebaseUser) return;
    const isOwnerOrAdmin =
      (firebaseUser.emailVerified && firebaseUser.email === 'gerinaicker04@gmail.com') ||
      (adminUnlocked && adminAuthReady);
    const runKey = `${firebaseUser.uid}:${isOwnerOrAdmin ? 'admin' : 'user'}`;
    if (cleanedFirestoreVideosRef.current === runKey) return;
    cleanedFirestoreVideosRef.current = runKey;

    void cleanupInvalidFirestoreVideos({
      isAdmin: isOwnerOrAdmin,
      currentUid: firebaseUser.uid,
    })
      .then((result) => {
        for (const badId of result.invalidIds) {
          markYouTubeVideoInvalid(badId);
        }
      })
      .catch(() => {});
  }, [firebaseUser, adminUnlocked, adminAuthReady]);

  // Whenever any YouTube player fires onError (100, 101, 150, 2), remove matching Firestore docs if authorized
  useEffect(() => {
    const isOwnerOrAdmin =
      (firebaseUser?.emailVerified && firebaseUser?.email === 'gerinaicker04@gmail.com') ||
      (adminUnlocked && adminAuthReady);
    return subscribeInvalidYouTubeVideos((badYtId) => {
      if (!firebaseUser) return;
      void deleteInvalidYouTubeVideoFromFirestore(badYtId, {
        isAdmin: Boolean(isOwnerOrAdmin),
        currentUid: firebaseUser.uid,
      }).catch(() => {});
    });
  }, [firebaseUser, adminUnlocked, adminAuthReady]);

  useEffect(() => {
    if (!isAdminRoute || !adminUnlocked) return;
    let cancelled = false;
    void (async () => {
      try {
        if (!auth.currentUser) {
          const cred = await signInAnonymously(auth);
          if (!cancelled) setFirebaseUser(cred.user);
        }
        await ensureAdminFirebaseSession(ADMIN_PASSCODE);
        if (!cancelled) {
          setAdminAuthReady(true);
        }
      } catch {
        if (!cancelled) {
          setAdminAuthReady(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdminRoute, adminUnlocked]);

  useEffect(() => {
    if (!firebaseUser) return;
    const unsubWinners =
      adminUnlocked && adminAuthReady
        ? subscribeMysteryWinners(setCloudWinners, () => {})
        : () => {};
    const unsubPrizeWins =
      adminUnlocked && adminAuthReady
        ? subscribePrizeWins(setCloudPrizeWins, () => {})
        : () => {};

    if (!cloudPrivateProfile) {
      return () => {
        unsubWinners();
        unsubPrizeWins();
      };
    }

    const unsubLeaderboard = subscribeLeaderboard(setCloudLeaderboard);
    const unsubPrivate = subscribePlayerPrivate(firebaseUser.uid, (nextPriv) => {
      if (nextPriv) setCloudPrivateProfile(nextPriv);
    });
    const unsubTransactions = subscribeTransactions(firebaseUser.uid, setCloudTransactions);

    return () => {
      unsubLeaderboard();
      unsubPrivate();
      unsubTransactions();
      unsubWinners();
      unsubPrizeWins();
    };
  }, [firebaseUser, cloudPrivateProfile?.uid, adminUnlocked, adminAuthReady]);

  const liveShows = useMemo(
    () => buildLiveShowsFromCatalog(episodes, cloudSeries, sections),
    [episodes, cloudSeries, sections]
  );

  const liveSelectedCreator = useMemo(() => {
    if (!selectedCreatorProfile) return null;
    return (
      approvedCreators.find((c) => c.creatorId === selectedCreatorProfile.creatorId) ||
      selectedCreatorProfile
    );
  }, [selectedCreatorProfile, approvedCreators]);

  useEffect(() => {
    const localIds = loadLocalFollowedCreatorIds(currentPlayer.uid);
    if (!firebaseUser?.uid) {
      setFollowedCreatorIds(localIds);
      return;
    }
    const unsubFollows = subscribeFollowedCreatorIds(
      firebaseUser.uid,
      (cloudIds) => {
        setFollowedCreatorIds(cloudIds);
        saveLocalFollowedCreatorIds(currentPlayer.uid, cloudIds);
        if (firebaseUser.uid !== currentPlayer.uid) {
          saveLocalFollowedCreatorIds(firebaseUser.uid, cloudIds);
        }
      },
      () => {
        setFollowedCreatorIds(localIds);
      }
    );
    return () => unsubFollows();
  }, [firebaseUser?.uid, currentPlayer.uid]);

  // Subtle Daily Streak Reminder once per day on first visit if today's check-in is open
  useEffect(() => {
    if (isAdminRoute || !splashDone || !isHumanVerified) return;
    const uid = currentPlayer.uid;
    const todayKey = getTodayDateKey();
    const currentWeek = getCurrentWeekKey();
    const todayWeekday = getTodayWeekdayKey();
    const claimedDays =
      privateProfile.weekKey === currentWeek ? privateProfile.claimedDays || [] : [];

    if (claimedDays.includes(todayWeekday)) {
      setToast((current) => (current?.tone === 'reminder' ? null : current));
      return;
    }

    const sessionStamp = `${uid}:${todayKey}`;
    if (streakReminderShownRef.current === sessionStamp) return;

    try {
      if (window.localStorage.getItem(`dramawin_streak_reminder_${uid}`) === todayKey) {
        streakReminderShownRef.current = sessionStamp;
        return;
      }
    } catch {
      // Ignore storage errors
    }

    const timer = window.setTimeout(() => {
      streakReminderShownRef.current = sessionStamp;
      try {
        window.localStorage.setItem(`dramawin_streak_reminder_${uid}`, todayKey);
      } catch {
        // Ignore storage errors
      }
      const todaySpec = STREAK_DAYS.find((d) => d.key === todayWeekday);
      const reward = todaySpec?.reward ?? 100;
      showToast(
        `Daily Streak Reminder: Claim ${todayWeekday} (+${reward} Coins) to keep your streak going.`,
        undefined,
        'reminder',
        {
          label: 'Check In',
          onClick: () => {
            setActiveTab('vault');
            window.setTimeout(() => {
              document.getElementById('daily-checkin-box')?.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
              });
            }, 80);
          },
        },
        5000
      );
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [isAdminRoute, splashDone, isHumanVerified, currentPlayer.uid, privateProfile.weekKey, privateProfile.claimedDays, showToast]);

  const qualificationThreshold =
    appConfig.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;

  const qualifiedCount = useMemo(
    () =>
      leaderboard.filter((p) => (p.weeklyCoins || 0) >= qualificationThreshold).length,
    [leaderboard, qualificationThreshold]
  );

  const resolveGiftBoxOutcome = useCallback(
    (boxNumber: number) => {
      const todayKey = getTodayDateKey();
      const {
        isCloudMode: cloudNow,
        firebaseUser: activeUser,
        currentPlayer: player,
        privateProfile: priv,
        appConfig: latestCfg,
        muted: isMutedNow,
      } = latestStateRef.current;

      if (cloudNow && activeUser) {
        const rawOpened = cloudOpenedBoxesRef.current;
        const currentOpened = rawOpened.length >= MYSTERY_CYCLE_BOXES ? [] : rawOpened;
        if (currentOpened.includes(boxNumber)) {
          return;
        }

        const nextOpenedRaw = Array.from(new Set([...currentOpened, boxNumber]));
        const isWinningBox = boxNumber === 11;
        const cycleCompleted = nextOpenedRaw.length >= MYSTERY_CYCLE_BOXES;
        // Auto-reset back to Box #1 once all 12 mystery boxes are opened
        const persistedOpened = cycleCompleted ? [] : nextOpenedRaw;
        cloudOpenedBoxesRef.current = persistedOpened;
        setCloudOpenedBoxes(persistedOpened);
        writeCloudOpenedBoxes(activeUser.uid, todayKey, persistedOpened);

        const threshold = latestCfg.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;

        if (isWinningBox) {
          setMysteryReveal({
            dateKey: todayKey,
            boxNumber,
            kind: 'jackpot',
            coins: 1000,
            cycleReset: cycleCompleted,
          });
          setConfettiActive(true);
          playCoinPotCashChime(isMutedNow);
          playVictoryFanfare(isMutedNow);
          showToast(
            cycleCompleted
              ? '🎉 Jackpot! You found the hidden +1,000 Coins gift! Grid reset to Box #1.'
              : '🎉 Jackpot! You found the hidden +1,000 Coins gift!',
            1000
          );
          void awardMysteryBoxCoins(
            player,
            priv,
            boxNumber,
            1000,
            threshold,
            true
          ).catch(() => {});
          trackConversion('coin_claim');
        } else {
          setMysteryReveal({
            dateKey: todayKey,
            boxNumber,
            kind: 'oops',
            coins: 0,
            cycleReset: cycleCompleted,
          });
          showToast(
            cycleCompleted
              ? `Oops, sorry! Try the next box 🥲 (${MYSTERY_CYCLE_BOXES}/${MYSTERY_CYCLE_BOXES} opened — grid reset to Box #1)`
              : `Oops, sorry! Try the next box 🥲 (Box #${boxNumber} Claimed · ${persistedOpened.length}/${MYSTERY_CYCLE_BOXES})`,
            undefined,
            'reminder',
            undefined,
            3000
          );
        }
        return;
      }

      try {
        const result = claimLocalMysteryBox({
          player,
          privateProfile: priv,
          boxNumber,
          paidWithCoins: false,
          appConfig: latestCfg,
        });
        setGuestPlayer(result.player);
        setGuestPrivate(result.privateProfile);
        setLocalTransactions(result.transactions);
        setLocalLeaderboard(loadLocalLeaderboard(result.player));

        const revealPayload: MysteryRevealState = {
          dateKey: todayKey,
          boxNumber,
          kind: result.outcome.kind,
          coins: result.outcome.coins,
          cycleReset: result.cycleReset,
        };
        setMysteryReveal(revealPayload);

        if (result.outcome.kind === 'jackpot') {
          trackConversion('coin_claim');
          setConfettiActive(true);
          playCoinPotCashChime(isMutedNow);
          playVictoryFanfare(isMutedNow);
          showToast(
            result.cycleReset
              ? '🎉 Jackpot! You found the hidden +1,000 Coins gift! Grid reset to Box #1.'
              : '🎉 Jackpot! You found the hidden +1,000 Coins gift!',
            1000
          );
        } else {
          const openedNow = (result.privateProfile.openedMysteryBoxesToday || []).length;
          showToast(
            result.cycleReset
              ? `Oops, sorry! Try the next box 🥲 (${MYSTERY_CYCLE_BOXES}/${MYSTERY_CYCLE_BOXES} opened — grid reset to Box #1)`
              : `Oops, sorry! Try the next box 🥲 (Box #${boxNumber} Claimed · ${openedNow}/${MYSTERY_CYCLE_BOXES})`,
            undefined,
            'reminder',
            undefined,
            3000
          );
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to open Mystery Box.',
          undefined,
          'error'
        );
      }
    },
    [showToast]
  );

  // Mystery Box Flow: opens the dark-and-gold Featured Partner Offer modal (20s away timer) before resolving Box #11 (+1,000 Coins Jackpot) or #1-#10 / #12 (0 Coins Oops) and auto-resetting after all 12 boxes
  const handleOpenMysteryBox = (boxNumber: number) => {
    const todayKey = getTodayDateKey();
    const rawOpened = isCloudMode
      ? cloudOpenedBoxes
      : privateProfile.openedMysteryBoxesDate === todayKey
        ? privateProfile.openedMysteryBoxesToday || []
        : [];
    const openedToday = rawOpened.length >= MYSTERY_CYCLE_BOXES ? [] : rawOpened;

    if (openedToday.includes(boxNumber)) {
      return;
    }

    startSponsorRewardFlow(
      async () => {
        resolveGiftBoxOutcome(boxNumber);
      },
      {
        claimLabel: `Unlock Box #${boxNumber}`,
        readyHeadline: `Mystery Box #${boxNumber} • Ready to Open!`,
        countdownSeconds: 10,
        autoClaimOnComplete: true,
      }
    );
  };

  const handleOpenGiftVaultFromHeader = () => {
    setGiftVaultModalOpen(true);
  };

  const handleDismissGiftVaultModal = useCallback(() => {
    setGiftVaultModalOpen(false);
  }, []);

  useEffect(() => {
    if (!giftVaultModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismissGiftVaultModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [giftVaultModalOpen, handleDismissGiftVaultModal]);

  const handleCompleteDailyCheckIn = async (dayKey: WeekDayKey, reward: number) => {
    const currentWeek = getCurrentWeekKey();
    const baseClaimed =
      privateProfile.weekKey === currentWeek ? privateProfile.claimedDays || [] : [];
    if (baseClaimed.includes(dayKey)) return;

    const threshold = appConfig.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
    if (isCloudMode) {
      const awarded = await claimStreakDay(
        currentPlayer,
        privateProfile,
        dayKey,
        reward,
        threshold
      );
      if (awarded) {
        trackConversion('coin_claim');
        playCoinChime(muted);
        showToast(
          `+${reward} Coins Added to Wallet! (${dayKey} Check-In)`,
          reward,
          'gold',
          undefined,
          3000
        );
      }
      return;
    }

    const nextClaimed = [...baseClaimed, dayKey].slice(0, 7);
    const res = applyLocalCoinMutation({
      player: currentPlayer,
      privateProfile,
      walletDelta: reward,
      qualificationThreshold: threshold,
      privateUpdates: {
        weekKey: currentWeek,
        claimedDays: nextClaimed,
      },
      nextStreakCount: nextClaimed.length,
      recordStreakActivity: true,
      txMeta: { category: 'streak', title: `${dayKey} Daily Check-In` },
    });
    setGuestPlayer(res.player);
    setGuestPrivate(res.privateProfile);
    setLocalTransactions(res.transactions);
    setLocalLeaderboard(loadLocalLeaderboard(res.player));
    trackConversion('coin_claim');
    playCoinChime(muted);
    showToast(
      `+${reward} Coins Added to Wallet! (${dayKey} Check-In)`,
      reward,
      'gold',
      undefined,
      3000
    );
  };

  const handleUpdatePlayerName = async (newName: string) => {
    const cleanName = newName.trim();
    if (cleanName.length >= 2 && !/^Player_[A-Za-z0-9]+$/i.test(cleanName)) {
      trackConversion('registration');
    }
    if (isCloudMode && firebaseUser) {
      const { doc, updateDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('./firebase');
      await updateDoc(doc(db, 'leaderboard', firebaseUser.uid), {
        username: cleanName.slice(0, 32),
        updatedAt: serverTimestamp(),
      });
      showToast(`Leaderboard name updated to "${cleanName}"`);
      return;
    }
    const updated = updateLocalGuestUsername(guestPlayer, newName);
    setGuestPlayer(updated);
    setLocalLeaderboard(loadLocalLeaderboard(updated));
    showToast(`Leaderboard name updated to "${updated.username}"`);
  };

  const handleMarkEpisodeWatched = useCallback(async (episode: DramaEpisode): Promise<void> => {
    const {
      isCloudMode: cloudNow,
      currentPlayer: playerNow,
      privateProfile: privNow,
      appConfig: cfgNow,
    } = latestStateRef.current;

    const nextWatched = mergeWatchedEpisodeId(privNow.watchedEpisodeIds || [], episode.id);
    if (nextWatched.length === (privNow.watchedEpisodeIds || []).length) {
      return;
    }

    if (cloudNow) {
      await markEpisodeAsWatched(playerNow.uid, privNow, episode.id);
      return;
    }

    const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
    const res = applyLocalCoinMutation({
      player: playerNow,
      privateProfile: privNow,
      walletDelta: 0,
      qualificationThreshold: threshold,
      privateUpdates: {
        watchedEpisodeIds: nextWatched,
      },
    });
    setGuestPlayer(res.player);
    setGuestPrivate(res.privateProfile);
  }, []);

  const handleAwardCoinPot = useCallback(
    async (episode: DramaEpisode, amount: number): Promise<void> => {
      const {
        isCloudMode: cloudNow,
        currentPlayer: playerNow,
        privateProfile: privNow,
        appConfig: cfgNow,
        muted: mutedNow,
      } = latestStateRef.current;

      const safeAmount = Math.max(100, Math.min(2000, Math.round(amount)));
      const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
      const nextWatched = mergeWatchedEpisodeId(privNow.watchedEpisodeIds || [], episode.id);

      if (cloudNow) {
        await awardWatchPotCoins(
          playerNow,
          privNow,
          safeAmount,
          threshold,
          episode.title,
          episode.id
        );
        trackConversion('coin_claim');
        playCoinPotCashChime(mutedNow);
        showToast(`+${safeAmount} Coins Added to Wallet!`, safeAmount, 'gold', undefined, 3000);
        return;
      }

      const res = applyLocalCoinMutation({
        player: playerNow,
        privateProfile: privNow,
        walletDelta: safeAmount,
        qualificationThreshold: threshold,
        privateUpdates: {
          watchedEpisodeIds: nextWatched,
        },
        recordStreakActivity: true,
        txMeta: {
          category: 'episode',
          title: `Coin Pot: ${episode.title}`.slice(0, 100),
        },
      });
      setGuestPlayer(res.player);
      setGuestPrivate(res.privateProfile);
      setLocalTransactions(res.transactions);
      setLocalLeaderboard(loadLocalLeaderboard(res.player));
      trackConversion('coin_claim');
      playCoinPotCashChime(mutedNow);
      showToast(`+${safeAmount} Coins Added to Wallet!`, safeAmount, 'gold', undefined, 3000);
    },
    [showToast]
  );

  const handleUnlockArchiveMovie = useCallback(
    async (identifier: string, movieTitle: string): Promise<boolean> => {
      const cleanId = identifier.trim();
      if (!cleanId) return false;

      if (loadUnlockedArchiveMovieIds().includes(cleanId)) {
        return true;
      }

      const {
        isCloudMode: cloudNow,
        currentPlayer: playerNow,
        privateProfile: privNow,
        appConfig: cfgNow,
        muted: mutedNow,
      } = latestStateRef.current;

      const cost = FULL_EPISODE_UNLOCK_COINS;
      if (playerNow.coins < cost) {
        showToast(
          `You need ${cost} Coins to unlock this full episode. Watch or Boost to earn more!`,
          undefined,
          'error',
          undefined,
          3200
        );
        return false;
      }

      const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
      const unlockTitle = `Unlocked Episode: ${movieTitle}`.slice(0, 100);

      if (cloudNow) {
        try {
          await awardPlayerCoins(
            playerNow,
            privNow,
            -cost,
            threshold,
            { lastActivityDate: getTodayDateKey() },
            undefined,
            0,
            {
              category: 'boost',
              title: unlockTitle,
            }
          );
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Unable to process coin unlock right now.',
            undefined,
            'error',
            undefined,
            3200
          );
          return false;
        }
      } else {
        const res = applyLocalCoinMutation({
          player: playerNow,
          privateProfile: privNow,
          walletDelta: -cost,
          qualificationThreshold: threshold,
          txMeta: {
            category: 'boost',
            title: unlockTitle,
          },
        });
        setGuestPlayer(res.player);
        setGuestPrivate(res.privateProfile);
        setLocalTransactions(res.transactions);
        setLocalLeaderboard(loadLocalLeaderboard(res.player));
      }

      setUnlockedMovieIds(markArchiveMovieUnlocked(cleanId));
      playCoinChime(mutedNow);
      showToast(`Full Episode Unlocked! (-${cost} Coins)`, undefined, 'gold', undefined, 3200);
      return true;
    },
    [showToast]
  );

  const handleUnlockArchiveMovieWithAd = useCallback(
    async (identifier: string, movieTitle: string): Promise<boolean> => {
      const cleanId = identifier.trim();
      if (!cleanId) return false;
      const mutedNow = latestStateRef.current.muted;
      setUnlockedMovieIds(markArchiveMovieUnlocked(cleanId));
      playCoinChime(mutedNow);
      showToast(
        `Full Episode Unlocked Free! (${movieTitle})`,
        undefined,
        'gold',
        undefined,
        3200
      );
      return true;
    },
    [showToast]
  );

  const handleClaimHeroBonus = useCallback(async (): Promise<void> => {
    const {
      isCloudMode: cloudNow,
      currentPlayer: playerNow,
      privateProfile: privNow,
      appConfig: cfgNow,
      muted: mutedNow,
    } = latestStateRef.current;

    const bonusCoins = 100;
    const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;

    if (cloudNow) {
      await awardHeroBonusCoins(playerNow, privNow, bonusCoins, threshold);
      trackConversion('coin_claim');
      playCoinChime(mutedNow);
      showToast(`+${bonusCoins} Coins Added to Wallet!`, bonusCoins, 'gold', undefined, 3000);
      return;
    }

    const res = applyLocalCoinMutation({
      player: playerNow,
      privateProfile: privNow,
      walletDelta: bonusCoins,
      qualificationThreshold: threshold,
      recordStreakActivity: true,
      txMeta: {
        category: 'banner',
        title: 'Hero Carousel Bonus Claim',
      },
    });
    setGuestPlayer(res.player);
    setGuestPrivate(res.privateProfile);
    setLocalTransactions(res.transactions);
    setLocalLeaderboard(loadLocalLeaderboard(res.player));
    trackConversion('coin_claim');
    playCoinChime(mutedNow);
    showToast(`+${bonusCoins} Coins Added to Wallet!`, bonusCoins, 'gold', undefined, 3000);
  }, [showToast]);

  const [boostAdModalOpen, setBoostAdModalOpen] = useState(false);
  const [boostAdOfferLaunchedAt, setBoostAdOfferLaunchedAt] = useState<number | null>(null);

  const [spinState, setSpinState] = useState<DailySpinState>(() =>
    loadDailySpinState(guestPlayer.uid)
  );
  const [spinModalOpen, setSpinModalOpen] = useState(false);
  const [supportChatOpen, setSupportChatOpen] = useState(false);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const walkthroughAutoTriggeredRef = useRef<boolean>(false);
  const walkthroughReplayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (walkthroughReplayTimerRef.current !== null) {
        window.clearTimeout(walkthroughReplayTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (walkthroughAutoTriggeredRef.current) return;
    if (
      !splashDone ||
      !isHumanVerified ||
      isAdminRoute ||
      activeTab !== 'watch' ||
      watchPlayerOpen ||
      isWatchPartyRoomActiveOrEnded(activeWatchPartyRoom) ||
      coinStoreOpen ||
      spinModalOpen ||
      Boolean(sponsorOffer) ||
      boostAdModalOpen ||
      supportChatOpen ||
      giftVaultModalOpen ||
      watchPartyModalOpen ||
      Boolean(pendingWatchPartyGate) ||
      legalModalOpen ||
      howItWorksOpen ||
      settingsModalOpen ||
      leaderboardModalOpen ||
      creatorPortalOpen ||
      arcadeGamesModalOpen ||
      hasCompletedWalkthrough()
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (walkthroughAutoTriggeredRef.current || hasCompletedWalkthrough()) return;
      walkthroughAutoTriggeredRef.current = true;
      setWalkthroughOpen(true);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    activeTab,
    activeWatchPartyRoom,
    arcadeGamesModalOpen,
    boostAdModalOpen,
    coinStoreOpen,
    creatorPortalOpen,
    giftVaultModalOpen,
    isAdminRoute,
    isHumanVerified,
    leaderboardModalOpen,
    legalModalOpen,
    howItWorksOpen,
    settingsModalOpen,
    pendingWatchPartyGate,
    spinModalOpen,
    splashDone,
    sponsorOffer,
    supportChatOpen,
    watchPartyModalOpen,
    watchPlayerOpen,
  ]);

  const handleReplayWalkthrough = useCallback(() => {
    if (walkthroughReplayTimerRef.current !== null) {
      window.clearTimeout(walkthroughReplayTimerRef.current);
      walkthroughReplayTimerRef.current = null;
    }

    const needsHomeSwitch =
      activeTab !== 'watch' ||
      watchPlayerOpen ||
      supportChatOpen ||
      coinStoreOpen ||
      spinModalOpen ||
      giftVaultModalOpen ||
      watchPartyModalOpen ||
      legalModalOpen ||
      howItWorksOpen ||
      settingsModalOpen ||
      leaderboardModalOpen ||
      creatorPortalOpen ||
      arcadeGamesModalOpen;

    setSupportChatOpen(false);
    setCoinStoreOpen(false);
    setSpinModalOpen(false);
    setGiftVaultModalOpen(false);
    setWatchPartyModalOpen(false);
    setLegalModalOpen(false);
    setHowItWorksOpen(false);
    setSettingsModalOpen(false);
    setLeaderboardModalOpen(false);
    setCreatorPortalOpen(false);
    setArcadeGamesModalOpen(false);

    if (activeTab !== 'watch') {
      setActiveTab('watch');
    }
    if (watchPlayerOpen) {
      setWatchPlayerOpen(false);
      setHomeReturnNonce((prev) => prev + 1);
    }

    if (needsHomeSwitch) {
      walkthroughReplayTimerRef.current = window.setTimeout(() => {
        walkthroughReplayTimerRef.current = null;
        setWalkthroughOpen(true);
      }, 140);
    } else {
      setWalkthroughOpen(true);
    }
  }, [
    activeTab,
    arcadeGamesModalOpen,
    coinStoreOpen,
    creatorPortalOpen,
    giftVaultModalOpen,
    leaderboardModalOpen,
    legalModalOpen,
    howItWorksOpen,
    settingsModalOpen,
    spinModalOpen,
    supportChatOpen,
    watchPartyModalOpen,
    watchPlayerOpen,
  ]);

  useEffect(() => {
    setSpinState(loadDailySpinState(currentPlayer.uid));
  }, [currentPlayer.uid]);

  const [boostState, setBoostState] = useState<BoostTrackerState>(() =>
    loadBoostTrackerState(guestPlayer.uid)
  );

  useEffect(() => {
    setBoostState(loadBoostTrackerState(currentPlayer.uid));
  }, [currentPlayer.uid]);

  const claimBoostReward = useCallback(
    async (
      taskId: string,
      amount: number,
      options?: {
        title?: string;
        oneTime?: boolean;
        toastMessage?: string;
      }
    ): Promise<{ credited: boolean; alreadyClaimed: boolean }> => {
      const {
        isCloudMode: cloudNow,
        currentPlayer: playerNow,
        privateProfile: privNow,
        appConfig: cfgNow,
        muted: mutedNow,
      } = latestStateRef.current;

      const uid = playerNow.uid;
      const todayKey = getTodayDateKey();
      const latestBoost = loadBoostTrackerState(uid, todayKey);
      const cleanTaskId = taskId.trim().replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 48);
      const safeAmount = Math.max(1, Math.min(20000, Math.round(amount)));
      const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;

      const alreadyDoneLocally =
        options?.oneTime === true &&
        Boolean(
          privNow.claimedTasks?.[cleanTaskId] ||
            latestBoost.claimedTasks?.[cleanTaskId] ||
            (cleanTaskId === 'tg_join' && (privNow.telegramClaimed || latestBoost.telegramClaimed)) ||
            (cleanTaskId === 'tiktok_follow' && latestBoost.tiktokClaimed)
        );

      if (alreadyDoneLocally) {
        return { credited: false, alreadyClaimed: true };
      }

      const nextBoostState = saveBoostTrackerState(uid, {
        ...latestBoost,
        claimedTasks: {
          ...(latestBoost.claimedTasks || {}),
          [cleanTaskId]: true,
        },
        ...(cleanTaskId === 'tg_join' ? { telegramClaimed: true } : {}),
        ...(cleanTaskId === 'tiktok_follow'
          ? { tiktokVisited: true, tiktokClaimed: true }
          : {}),
      });
      setBoostState(nextBoostState);

      if (cloudNow) {
        const nextWeekly = playerNow.weeklyCoins + safeAmount;
        const nextQualified = nextWeekly >= threshold;
        setCloudLeaderboard((prev) =>
          prev.map((p) =>
            p.uid === uid
              ? {
                  ...p,
                  coins: p.coins + safeAmount,
                  weeklyCoins: nextWeekly,
                  qualified: nextQualified,
                }
              : p
          )
        );
        setCloudPrivateProfile((prev) =>
          prev && prev.uid === uid
            ? {
                ...prev,
                claimedTasks: {
                  ...(prev.claimedTasks || {}),
                  [cleanTaskId]: true,
                },
                ...(cleanTaskId === 'tg_join' ? { telegramClaimed: true } : {}),
                lastActivityDate: todayKey,
              }
            : prev
        );

        const cloudRes = await claimBoostRewardInFirestore(uid, cleanTaskId, safeAmount, threshold, {
          title: options?.title,
          oneTime: options?.oneTime,
        });

        if (cloudRes.alreadyClaimed) {
          setCloudLeaderboard((prev) =>
            prev.map((p) =>
              p.uid === uid
                ? {
                    ...p,
                    coins: Math.max(0, p.coins - safeAmount),
                    weeklyCoins: Math.max(0, p.weeklyCoins - safeAmount),
                  }
                : p
            )
          );
          return { credited: false, alreadyClaimed: true };
        }
      } else {
        const res = applyLocalCoinMutation({
          player: playerNow,
          privateProfile: privNow,
          walletDelta: safeAmount,
          qualificationThreshold: threshold,
          privateUpdates: {
            claimedTasks: {
              ...(privNow.claimedTasks || {}),
              [cleanTaskId]: true,
            },
            ...(cleanTaskId === 'tg_join' ? { telegramClaimed: true } : {}),
          },
          recordStreakActivity: true,
          txMeta: {
            category: 'boost',
            title: (options?.title || `Boost Reward: ${cleanTaskId} (+${safeAmount} Coins)`).slice(0, 100),
          },
        });
        setGuestPlayer(res.player);
        setGuestPrivate(res.privateProfile);
        setLocalTransactions(res.transactions);
        setLocalLeaderboard(loadLocalLeaderboard(res.player));
      }

      trackConversion('coin_claim');
      if (safeAmount >= 1000) {
        setConfettiActive(true);
        playVictoryFanfare(mutedNow);
      } else {
        playCoinChime(mutedNow);
      }
      showToast(
        options?.toastMessage || `+${safeAmount.toLocaleString()} Coins Added to Wallet!`,
        safeAmount,
        'gold',
        undefined,
        3500
      );

      return { credited: true, alreadyClaimed: false };
    },
    [showToast]
  );

  const retroTelegramCheckedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (isAdminRoute) return;
    const uid = currentPlayer.uid;
    if (!uid) return;
    const hasJoined = Boolean(privateProfile.telegramJoined || boostState.telegramJoined);
    const hasClaimed = Boolean(
      privateProfile.claimedTasks?.tg_join ||
        privateProfile.telegramClaimed ||
        boostState.claimedTasks?.tg_join ||
        boostState.telegramClaimed
    );
    if (!hasJoined || hasClaimed) return;
    if (retroTelegramCheckedRef.current.has(uid)) return;
    retroTelegramCheckedRef.current.add(uid);

    void claimBoostReward('tg_join', 500, {
      oneTime: true,
      title: 'Join DramaWin Stream on Telegram (+500 Coins)',
      toastMessage: 'Joined DramaWin Stream on Telegram! +500 Coins Credited!',
    });
  }, [
    isAdminRoute,
    currentPlayer.uid,
    privateProfile.telegramJoined,
    privateProfile.telegramClaimed,
    privateProfile.claimedTasks?.tg_join,
    boostState.telegramJoined,
    boostState.telegramClaimed,
    boostState.claimedTasks?.tg_join,
    claimBoostReward,
  ]);

  const handlePayPalCoinPurchaseSuccess = useCallback(
    async (pack: CoinPack, reference: string): Promise<void> => {
      const {
        isCloudMode: cloudNow,
        currentPlayer: playerNow,
        privateProfile: privNow,
        appConfig: cfgNow,
        muted: mutedNow,
      } = latestStateRef.current;

      const uid = playerNow.uid;
      const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
      const safeCoins = Math.max(1, Math.min(60000, Math.round(pack.coins)));

      if (cloudNow) {
        setCloudLeaderboard((prev) =>
          prev.map((p) =>
            p.uid === uid
              ? {
                  ...p,
                  coins: p.coins + safeCoins,
                }
              : p
          )
        );
        try {
          await creditCoinStorePurchaseInFirestore(uid, safeCoins, pack.name, reference);
        } catch (err) {
          setCloudLeaderboard((prev) =>
            prev.map((p) =>
              p.uid === uid
                ? {
                    ...p,
                    coins: Math.max(0, p.coins - safeCoins),
                  }
                : p
            )
          );
          throw err;
        }
      } else {
        const res = applyLocalCoinMutation({
          player: playerNow,
          privateProfile: privNow,
          walletDelta: safeCoins,
          weeklyDelta: 0,
          qualificationThreshold: threshold,
          txMeta: {
            category: 'coin-store',
            title: `${pack.name} (PayPal ${reference.replace(/^paypal_?/i, '') || reference})`.slice(0, 100),
          },
        });
        setGuestPlayer(res.player);
        setGuestPrivate(res.privateProfile);
        setLocalTransactions(res.transactions);
        setLocalLeaderboard(loadLocalLeaderboard(res.player));
      }

      setConfettiActive(true);
      playVictoryFanfare(mutedNow);
      showToast(
        `${pack.name} Unlocked! +${safeCoins.toLocaleString()} Coins Added to Wallet!`,
        safeCoins,
        'gold',
        undefined,
        4200
      );
    },
    [showToast]
  );

  const handleComplete20sSponsorAd = useCallback(async (): Promise<void> => {
    setBoostAdModalOpen(false);
    setBoostAdOfferLaunchedAt(null);
    const {
      isCloudMode: cloudNow,
      currentPlayer: playerNow,
      privateProfile: privNow,
      appConfig: cfgNow,
      muted: mutedNow,
    } = latestStateRef.current;

    const uid = playerNow.uid;
    const todayKey = getTodayDateKey();
    const latestBoost = loadBoostTrackerState(uid, todayKey);
    const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
    const rewardCoins = 2000;

    if (cloudNow) {
      const currentCount = Math.min(
        4,
        Math.max(0, Math.floor(Number(privNow.adWatchCount ?? latestBoost.adWatchCount ?? 0)))
      );
      const nextCount = currentCount + 1;
      const completed = nextCount >= 5;

      setBoostState(
        saveBoostTrackerState(uid, {
          ...latestBoost,
          adWatchCount: completed ? 0 : nextCount,
          ...(completed
            ? { claimedTasks: { ...(latestBoost.claimedTasks || {}), watch_5_ads: true } }
            : {}),
        })
      );
      setCloudPrivateProfile((prev) =>
        prev && prev.uid === uid
          ? {
              ...prev,
              adWatchCount: completed ? 0 : nextCount,
              ...(completed
                ? { claimedTasks: { ...(prev.claimedTasks || {}), watch_5_ads: true } }
                : {}),
              lastActivityDate: todayKey,
            }
          : prev
      );
      if (completed) {
        const nextWeekly = playerNow.weeklyCoins + rewardCoins;
        setCloudLeaderboard((prev) =>
          prev.map((p) =>
            p.uid === uid
              ? {
                  ...p,
                  coins: p.coins + rewardCoins,
                  weeklyCoins: nextWeekly,
                  qualified: nextWeekly >= threshold,
                }
              : p
          )
        );
      }

      const result = await completeBoostSponsorAdInFirestore(uid, threshold, rewardCoins);
      if (result.completedMilestone) {
        trackConversion('coin_claim');
        setConfettiActive(true);
        playVictoryFanfare(mutedNow);
        showToast(
          `🎉 5/5 Sponsor Ads Complete! +${rewardCoins.toLocaleString()} Coins Credited!`,
          rewardCoins,
          'gold',
          undefined,
          4000
        );
      } else {
        playCoinChime(mutedNow);
        showToast(
          `Ad Verified (${result.newAdWatchCount}/5) — watch ${5 - result.newAdWatchCount} more for +2,000 Coins!`,
          undefined,
          'gold',
          undefined,
          3200
        );
      }
      return;
    }

    const currentLocalCount = Math.min(
      4,
      Math.max(0, Math.floor(Number(privNow.adWatchCount ?? latestBoost.adWatchCount ?? 0)))
    );
    const nextLocalCount = currentLocalCount + 1;
    if (nextLocalCount < 5) {
      const updatedPrivate: PlayerPrivate = {
        ...privNow,
        adWatchCount: nextLocalCount,
        lastActivityDate: todayKey,
      };
      const updatedBoost = saveBoostTrackerState(uid, {
        ...latestBoost,
        adWatchCount: nextLocalCount,
      });
      setBoostState(updatedBoost);
      const localRes = applyLocalCoinMutation({
        player: playerNow,
        privateProfile: updatedPrivate,
        walletDelta: 0,
        qualificationThreshold: threshold,
        privateUpdates: { adWatchCount: nextLocalCount },
      });
      setGuestPrivate(localRes.privateProfile);
      playCoinChime(mutedNow);
      showToast(
        `Ad Verified (${nextLocalCount}/5) — watch ${5 - nextLocalCount} more for +2,000 Coins!`,
        undefined,
        'gold',
        undefined,
        3200
      );
      return;
    }

    const nextClaimed = {
      ...(privNow.claimedTasks || {}),
      watch_5_ads: true,
    };
    const res = applyLocalCoinMutation({
      player: playerNow,
      privateProfile: privNow,
      walletDelta: rewardCoins,
      qualificationThreshold: threshold,
      privateUpdates: {
        adWatchCount: 0,
        claimedTasks: nextClaimed,
      },
      recordStreakActivity: true,
      txMeta: {
        category: 'boost',
        title: `Watch 5 Ads Milestone (+${rewardCoins.toLocaleString()} Coins)`,
      },
    });
    setGuestPlayer(res.player);
    setGuestPrivate(res.privateProfile);
    setLocalTransactions(res.transactions);
    setLocalLeaderboard(loadLocalLeaderboard(res.player));
    setBoostState(
      saveBoostTrackerState(uid, {
        ...latestBoost,
        adWatchCount: 0,
        claimedTasks: { ...(latestBoost.claimedTasks || {}), watch_5_ads: true },
      })
    );
    trackConversion('coin_claim');
    setConfettiActive(true);
    playVictoryFanfare(mutedNow);
    showToast(
      `🎉 5/5 Sponsor Ads Complete! +${rewardCoins.toLocaleString()} Coins Credited!`,
      rewardCoins,
      'gold',
      undefined,
      4000
    );
  }, [showToast]);

  const handleAbort20sSponsorAd = useCallback(() => {
    setBoostAdModalOpen(false);
    setBoostAdOfferLaunchedAt(null);
    showToast('Ad exited early — stay for the full 20s to count!', undefined, 'error', undefined, 3600);
  }, [showToast]);

  const handleRecordWatchSeconds = useCallback((deltaSeconds: number) => {
    const safeDelta = Math.max(0, Math.round(deltaSeconds));
    if (safeDelta <= 0) return;
    if (!trackedVideoPlayRef.current) {
      trackedVideoPlayRef.current = true;
      trackConversion('video_play');
    }
    const uid = latestStateRef.current.currentPlayer.uid;
    const todayKey = getTodayDateKey();
    const latest = loadBoostTrackerState(uid, todayKey);
    setBoostState(
      saveBoostTrackerState(uid, {
        ...latest,
        dailyWatchDate: todayKey,
        dailyWatchSeconds: latest.dailyWatchSeconds + safeDelta,
      })
    );
  }, []);

  const handleRecordEpisodeCompleted = useCallback((episodeId: string) => {
    const cleanId = (episodeId || '').trim();
    if (!cleanId) return;
    const uid = latestStateRef.current.currentPlayer.uid;
    const todayKey = getTodayDateKey();
    const latest = loadBoostTrackerState(uid, todayKey);
    if (latest.completedEpisodeIdsToday.includes(cleanId)) return;
    const updatedIds = [...latest.completedEpisodeIdsToday, cleanId].slice(0, 50);
    setBoostState(
      saveBoostTrackerState(uid, {
        ...latest,
        episodesWatchDate: todayKey,
        completedEpisodeIdsToday: updatedIds,
      })
    );
  }, []);

  const handleClaimArcadeWin = useCallback(
    async (
      game: ArcadeGameId,
      baseCoins: number
    ): Promise<{ awarded: number; reason?: 'cooldown' | 'cap' }> => {
      const uid = latestStateRef.current.currentPlayer.uid;
      const todayKey = getTodayDateKey();
      const latest = loadBoostTrackerState(uid, todayKey);
      const now = Date.now();

      if (latest.arcadeLastWinAt > 0 && now - latest.arcadeLastWinAt < BOOST_ARCADE_COOLDOWN_MS) {
        const secs = Math.max(
          1,
          Math.ceil((latest.arcadeLastWinAt + BOOST_ARCADE_COOLDOWN_MS - now) / 1000)
        );
        showToast(
          `Memory Arcade cooldown: wait ${secs}s before your next coin drop.`,
          undefined,
          'neutral',
          undefined,
          2800
        );
        return { awarded: 0, reason: 'cooldown' };
      }

      const remainingAllowance = Math.max(0, BOOST_DAILY_GAME_COIN_CAP - latest.dailyGameCoins);
      const awarded = Math.min(Math.max(0, Math.round(baseCoins)), remainingAllowance);

      if (awarded <= 0) {
        showToast(
          `Daily ${BOOST_DAILY_GAME_COIN_CAP.toLocaleString()} arcade coin cap reached! Come back tomorrow.`,
          undefined,
          'neutral',
          undefined,
          3000
        );
        return { awarded: 0, reason: 'cap' };
      }

      const taskId = game === 'emoji-flip' ? 'arcade_emoji_flip' : 'arcade_neon_sequence';
      const label =
        game === 'emoji-flip'
          ? `Memory Arcade: Drama Emoji Flip (+${awarded} Coins)`
          : `Memory Arcade: Neon Sequence (+${awarded} Coins)`;
      await claimBoostReward(taskId, awarded, { oneTime: false, title: label });

      const refreshed = loadBoostTrackerState(uid, todayKey);
      setBoostState(
        saveBoostTrackerState(uid, {
          ...refreshed,
          dailyGameDate: todayKey,
          dailyGameCoins: Math.min(BOOST_DAILY_GAME_COIN_CAP, refreshed.dailyGameCoins + awarded),
          arcadeLastWinAt: Date.now(),
        })
      );
      return { awarded };
    },
    [claimBoostReward, showToast]
  );

  const handleJoinTelegramChannel = useCallback(async (): Promise<void> => {
    const res = await claimBoostReward('tg_join', 500, {
      oneTime: true,
      title: 'Join DramaWin Stream on Telegram (+500 Coins)',
      toastMessage: 'Joined DramaWin Stream on Telegram! +500 Coins Credited!',
    });
    if (res.alreadyClaimed) {
      showToast('Telegram +500 Coins bonus already claimed!', undefined, 'neutral', undefined, 2600);
    }
  }, [claimBoostReward, showToast]);

  const handleFollowWhatsappChannel = useCallback(async (): Promise<void> => {
    const res = await claimBoostReward('whatsapp_channel', 500, {
      oneTime: true,
      title: 'Follow DramaWin WhatsApp Channel (+500 Coins)',
      toastMessage: 'Followed DramaWin on WhatsApp! +500 Coins Credited!',
    });
    if (res.alreadyClaimed) {
      showToast('WhatsApp Channel +500 Coins bonus already claimed!', undefined, 'neutral', undefined, 2600);
    }
  }, [claimBoostReward, showToast]);

  const handleFollowTiktokBoost = useCallback(async (): Promise<void> => {
    const res = await claimBoostReward('tiktok_follow', 500, {
      oneTime: true,
      title: 'Follow DramaWin on TikTok (+500 Coins)',
      toastMessage: 'Followed DramaWin on TikTok! +500 Coins Credited!',
    });
    if (res.alreadyClaimed) {
      showToast('TikTok +500 Coins bonus already claimed!', undefined, 'neutral', undefined, 2600);
    }
  }, [claimBoostReward, showToast]);

  const handleInviteLinkCopied = useCallback(
    async (_url: string): Promise<void> => {
      showToast(
        `Personal invite link copied! +${REFERRAL_REWARD_COINS.toLocaleString()} Coins credit automatically when a new friend joins via your link.`,
        undefined,
        'gold',
        undefined,
        3200
      );
    },
    [showToast]
  );

  const handleWhatsappShared = useCallback(async (): Promise<void> => {
    showToast(
      `Opened WhatsApp! +${REFERRAL_REWARD_COINS.toLocaleString()} Coins credit automatically when a new friend joins via your link.`,
      undefined,
      'neutral',
      undefined,
      3200
    );
  }, [showToast]);

  const handleSeriesRequestReward = useCallback(async (): Promise<boolean> => {
    const uid = latestStateRef.current.currentPlayer.uid;
    const todayKey = getTodayDateKey();
    const latest = loadBoostTrackerState(uid, todayKey);
    if (latest.seriesRequestBonusClaimed || latest.claimedTasks?.series_request) {
      showToast(
        'Request sent! Thanks for your suggestion.',
        undefined,
        'gold',
        undefined,
        3200
      );
      return false;
    }

    await claimBoostReward('series_request', 250, {
      oneTime: true,
      title: '🎬 Series / Movie Request Bonus (+250 Coins)',
      toastMessage: 'Request sent! +250 Coins added',
    });
    const refreshed = loadBoostTrackerState(uid, todayKey);
    setBoostState(
      saveBoostTrackerState(uid, {
        ...refreshed,
        seriesRequestBonusClaimed: true,
      })
    );
    return true;
  }, [claimBoostReward, showToast]);

  const referralUserId = firebaseUser?.uid || currentPlayer.uid;

  const handleClaimPlayerGiftBox = useCallback(async (): Promise<void> => {
    await claimBoostReward('player_gift_box', 300, {
      oneTime: false,
      title: '🎁 Video Player Claim Gift Box (+300 Coins)',
    });
  }, [claimBoostReward]);

  const handleRedeemPromoCode = useCallback(
    async (
      code: string,
      rewardCoins: number
    ): Promise<{ credited: boolean; alreadyClaimed?: boolean }> => {
      const cleanCode = code.trim().toUpperCase();
      return claimBoostReward(`promo_${cleanCode.toLowerCase()}`, rewardCoins, {
        oneTime: true,
        title: `Promo Code Redeemed: ${cleanCode} (+${rewardCoins.toLocaleString()} Coins)`,
        toastMessage: `Promo Code ${cleanCode} Redeemed! +${rewardCoins.toLocaleString()} Coins Credited!`,
      });
    },
    [claimBoostReward]
  );

  // Clean referral & party query params from browser address bar on entry
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      isAdminRoute ||
      (!capturedReferrerRef.current && !capturedPartyCodeRef.current)
    ) {
      return;
    }
    try {
      const url = new URL(window.location.href);
      if (
        url.searchParams.has('ref') ||
        url.searchParams.has('invite') ||
        url.searchParams.has('lobby') ||
        url.searchParams.has('party') ||
        (url.pathname && url.pathname !== '/' && !url.pathname.endsWith('/admin'))
      ) {
        window.history.replaceState({}, '', '/');
      }
    } catch {
      // Ignore history API errors
    }
  }, [isAdminRoute]);

  // Record incoming friend referral visit ONLY once per new visitor device/auth UID (never self-referral)
  useEffect(() => {
    if (isAdminRoute || !firebaseUser?.uid || recordedIncomingRefSentRef.current) return;
    const refId = capturedReferrerRef.current;
    if (!refId) return;

    if (refId === firebaseUser.uid || refId === currentPlayer.uid || refId === playerTrackingId) {
      recordedIncomingRefSentRef.current = true;
      return;
    }

    try {
      if (window.localStorage.getItem(REFERRED_BY_STORAGE_KEY)) {
        recordedIncomingRefSentRef.current = true;
        return;
      }
      window.localStorage.setItem(REFERRED_BY_STORAGE_KEY, refId);
    } catch {
      // Ignore storage errors
    }

    recordedIncomingRefSentRef.current = true;
    void recordVerifiedReferralVisit(firebaseUser.uid, refId).then((recorded) => {
      if (recorded) {
        showToast(
          'Welcome to DramaWin! Your friend’s referral invite was verified.',
          undefined,
          'gold',
          undefined,
          3500
        );
      }
    });
  }, [isAdminRoute, firebaseUser?.uid, currentPlayer.uid, playerTrackingId, showToast]);

  // Subscribe to verified friend referrals for the current user and credit pending ones
  useEffect(() => {
    if (isAdminRoute || !firebaseUser?.uid) {
      setReferralsJoinedCount(0);
      return;
    }

    const unsub = subscribeReferralsForUser(
      firebaseUser.uid,
      ({ totalJoined, pendingVisitorIds }) => {
        setReferralsJoinedCount(totalJoined);

        pendingVisitorIds.forEach((visitorId) => {
          if (claimingReferralIdsRef.current.has(visitorId)) return;
          claimingReferralIdsRef.current.add(visitorId);

          void (async () => {
            try {
              const marked = await markReferralClaimed(visitorId);
              if (marked) {
                await claimBoostReward(`referral_${visitorId}`, REFERRAL_REWARD_COINS, {
                  oneTime: true,
                  title: '👥 Verified Friend Referral (+1,000 Coins)',
                });
              }
            } finally {
              claimingReferralIdsRef.current.delete(visitorId);
            }
          })();
        });
      }
    );

    return () => {
      unsub();
    };
  }, [isAdminRoute, firebaseUser?.uid, claimBoostReward]);

  // Watch Party handlers & real-time Firestore sync
  const handleNotifyWatchParty = useCallback(
    (message: string, tone: 'gold' | 'neutral' | 'error' = 'neutral') => {
      showToast(message, undefined, tone, undefined, 2800);
    },
    [showToast]
  );

  const handleOpenWatchPartyLobby = useCallback(
    (
      initialEpisode?: DramaEpisode | null,
      options?: { tab?: 'create' | 'join'; precreatedRoom?: WatchPartyRoom | null }
    ) => {
      setWatchPartyModalInitialEpisode(initialEpisode || null);
      setWatchPartyModalInitialTab(options?.tab === 'join' ? 'join' : 'create');
      setWatchPartyModalInitialRoom(options?.precreatedRoom || null);
      setWatchPartyModalOpen(true);
    },
    []
  );

  const enterWatchPartyRoomImmediate = useCallback(
    (room: WatchPartyRoom, role: 'host' | 'guest') => {
      seedWatchPartyRoomCache(room);
      setActiveTab('watch');
      setActiveWatchPartyRole(role);
      setActiveWatchPartyRoom(room);
      if (typeof window !== 'undefined') {
        try {
          const code = room.roomCode || room.roomId;
          if (code) {
            window.history.replaceState(null, '', `/?room=${encodeURIComponent(code)}`);
          }
        } catch {
          // Ignore history API restrictions
        }
      }
      if (role === 'guest') {
        trackConversion('watch_room_join');
      }
      void saveWatchPartySessionState(room.roomId, role);
      void joinWatchPartyRoom(
        room.roomId,
        latestStateRef.current.currentPlayer.username,
        role
      ).catch((err) => {
        const msg = err instanceof Error ? err.message : '';
        if (msg && !msg.startsWith('{')) {
          showToast(msg, undefined, 'error', undefined, 3200);
        }
      });
    },
    [showToast]
  );

  const handleEnterWatchPartyRoom = useCallback(
    (
      room: WatchPartyRoom,
      role: 'host' | 'guest',
      options?: { skipCoinStorePrompt?: boolean; skipGate?: boolean }
    ) => {
      const cleanId = normalizeRoomCode(room.roomId);
      const isHost = isWatchPartyRoomHost(room) || role === 'host';
      const isPaidCustom = isPaidCustomRoomData(room);
      const guestKey = 'dw_guest_unlocked_' + room.roomId;
      const guestKeyClean = 'dw_guest_unlocked_' + cleanId;
      const isSessionUnlocked =
        typeof window !== 'undefined' &&
        (sessionStorage.getItem(guestKey) === 'true' || sessionStorage.getItem(guestKeyClean) === 'true');

      const isAlreadyUnlocked =
        Boolean(options?.skipGate) ||
        (isPaidCustom && isHost) ||
        isSessionUnlocked ||
        unlockedWatchPartyRoomIdsRef.current.includes(cleanId) ||
        activeWatchPartyRoomRef.current?.roomId === room.roomId;

      if (!isAlreadyUnlocked) {
        seedWatchPartyRoomCache(room);
        setPendingWatchPartyGate({ room, role });
        return;
      }

      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(guestKey, 'true');
          sessionStorage.setItem(guestKeyClean, 'true');
        } catch {}
      }

      enterWatchPartyRoomImmediate(room, role);
    },
    [enterWatchPartyRoomImmediate]
  );

  const handleOpenCoinStoreStandalone = useCallback(() => {
    setCoinStoreOpen(true);
  }, []);

  const handleCloseCoinStore = useCallback(() => {
    setCoinStoreOpen(false);
  }, []);

  const handleLeaveWatchParty = useCallback(() => {
    const room = activeWatchPartyRoomRef.current;
    if (!room) return;
    const role = activeWatchPartyRoleRef.current;
    const roomId = room.roomId;
    const wasEnded = room.status === 'ended';
    setActiveWatchPartyRoom(null);
    if (typeof window !== 'undefined') {
      try {
        if (window.location.search.includes('room=')) {
          window.history.replaceState(null, '', window.location.pathname || '/');
        }
      } catch {
        // Ignore history API restrictions
      }
    }
    setWatchPartyViewerCount(1);
    setWatchPartyParticipants([]);
    void clearActiveWatchPartySessionState();
    clearLocalWatchPartyPlaybackSnapshot(roomId);
    if (wasEnded) {
      const remainingUnlocked = clearWatchPartyRoomUnlocked(roomId);
      setUnlockedWatchPartyRoomIds(remainingUnlocked);
      unlockedWatchPartyRoomIdsRef.current = remainingUnlocked;
      showToast('Watch Party has ended', undefined, 'neutral', undefined, 3000);
    }
    if (role !== 'host') {
      void leaveWatchPartyRoom(roomId);
    }
  }, [showToast]);

  const handleEndWatchParty = useCallback(async () => {
    const room = activeWatchPartyRoomRef.current;
    if (!room || activeWatchPartyRoleRef.current !== 'host') return;
    const roomId = room.roomId;
    setActiveWatchPartyRoom(null);
    if (typeof window !== 'undefined') {
      try {
        if (window.location.search.includes('room=')) {
          window.history.replaceState(null, '', window.location.pathname || '/');
        }
      } catch {
        // Ignore history API restrictions
      }
    }
    setWatchPartyViewerCount(1);
    setWatchPartyParticipants([]);
    void clearActiveWatchPartySessionState();
    clearLocalWatchPartyPlaybackSnapshot(roomId);
    const remainingUnlocked = clearWatchPartyRoomUnlocked(roomId);
    setUnlockedWatchPartyRoomIds(remainingUnlocked);
    unlockedWatchPartyRoomIdsRef.current = remainingUnlocked;
    await endWatchPartyRoom(roomId);
    showToast('Watch Party has ended', undefined, 'neutral', undefined, 3000);
  }, [showToast]);

  const handleFinishWatchPartyMovie = useCallback(async (finalTime?: number) => {
    const room = activeWatchPartyRoomRef.current;
    if (!room) return;
    const roomId = room.roomId;
    const safeTime =
      typeof finalTime === 'number' && Number.isFinite(finalTime) && finalTime >= 0
        ? finalTime
        : room.currentTime || 0;
    setActiveWatchPartyRoom((prev) =>
      prev && prev.roomId === roomId
        ? {
            ...prev,
            status: 'ended',
            isPlaying: false,
            isPublic: false,
            currentTime: safeTime,
            basePosition: safeTime,
          }
        : prev
    );
    void clearActiveWatchPartySessionState();
    clearLocalWatchPartyPlaybackSnapshot(roomId);
    const remainingUnlocked = clearWatchPartyRoomUnlocked(roomId);
    setUnlockedWatchPartyRoomIds(remainingUnlocked);
    unlockedWatchPartyRoomIdsRef.current = remainingUnlocked;
    await endWatchPartyRoom(roomId, safeTime);
  }, []);

  const handleStartWatchParty = useCallback(async (): Promise<void> => {
    const room = activeWatchPartyRoomRef.current;
    if (!room || activeWatchPartyRoleRef.current !== 'host') return;
    const ytId =
      extractYouTubeId(room.youtubeVideoId || room.youtubeId || room.videoUrl || '') || undefined;
    await startWatchPartyPlayback(room.roomId, ytId);
  }, []);

  const handleToggleWatchPartyReady = useCallback(
    async (isReady: boolean): Promise<void> => {
      const room = activeWatchPartyRoomRef.current;
      if (!room) return;
      try {
        await setWatchPartyParticipantReady(room.roomId, isReady);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to update ready status right now.',
          undefined,
          'error',
          undefined,
          2800
        );
      }
    },
    [showToast]
  );

  const handleUnlockWatchPartyWithAd = useCallback(async (room: WatchPartyRoom) => {
    const cleanId = normalizeRoomCode(room.roomId);
    seedWatchPartyRoomCache(room);
    setUnlockedWatchPartyRoomIds((prev) => Array.from(new Set([...prev, cleanId])));
    const updated = await markWatchPartyRoomUnlocked(cleanId);
    if (updated.length > 0) {
      setUnlockedWatchPartyRoomIds((prev) => Array.from(new Set([...prev, ...updated])));
    }
    void setWatchPartyParticipantReady(cleanId, true).catch(() => {});
  }, []);

  const handleSyncHostPlayback = useCallback(
    (playback: { isPlaying: boolean; currentTime: number; basePosition?: number; startedAt?: number }) => {
      const room = activeWatchPartyRoomRef.current;
      if (!room || activeWatchPartyRoleRef.current !== 'host') return;
      void syncWatchPartyPlayback(room.roomId, playback);
    },
    []
  );

  const handleSwitchWatchPartyEpisode = useCallback(
    async (episode: DramaEpisode): Promise<void> => {
      const room = activeWatchPartyRoomRef.current;
      if (!room || activeWatchPartyRoleRef.current !== 'host') return;
      const ytId = extractYouTubeId(episode.videoUrl || episode.youtubeUrl || '') || '';
      const nowMs = Date.now();
      setActiveWatchPartyRoom((prev) =>
        prev && prev.roomId === room.roomId
          ? {
              ...prev,
              episodeId: episode.id,
              episodeTitle: episode.title,
              videoUrl: episode.videoUrl || episode.youtubeUrl || prev.videoUrl,
              youtubeId: ytId || prev.youtubeId,
              youtubeVideoId: ytId || prev.youtubeVideoId,
              status: 'playing',
              isPlaying: true,
              currentTime: 0,
              basePosition: 0,
              playbackUpdatedAtMs: nowMs,
            }
          : prev
      );
      try {
        await switchWatchPartyEpisode(room.roomId, episode);
      } catch {
        // Ignore transient sync failures after optimistic local transition
      }
      showToast(
        `Now Playing: "${episode.title}"`,
        undefined,
        'gold',
        undefined,
        2800
      );
    },
    [showToast]
  );

  const handleSpendWatchPartyCoins = useCallback(
    async (cost: number, title: string): Promise<boolean> => {
      const {
        isCloudMode: cloudNow,
        currentPlayer: playerNow,
        privateProfile: privNow,
        appConfig: cfgNow,
        muted: mutedNow,
      } = latestStateRef.current;

      const safeCost = Math.max(1, Math.min(10000, Math.round(cost)));
      if (playerNow.coins < safeCost) {
        const isTicket = /admission|ticket|entry/i.test(title);
        showToast(
          isTicket
            ? `You need ${safeCost.toLocaleString()} Coins to enter this Watch Party.`
            : `You need ${safeCost.toLocaleString()} Coins for VIP Animated Reactions & Highlighted Chat.`,
          undefined,
          'error',
          { label: 'Get Coins', onClick: handleOpenCoinStoreStandalone },
          3500
        );
        return false;
      }

      const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
      if (cloudNow) {
        const optimisticCoins = Math.max(0, playerNow.coins - safeCost);
        const optimisticPlayer: LeaderboardPlayer = {
          ...playerNow,
          coins: optimisticCoins,
        };
        latestStateRef.current.currentPlayer = optimisticPlayer;
        setCloudLeaderboard((prev) => {
          const exists = prev.some((p) => p.uid === playerNow.uid);
          return exists
            ? prev.map((p) => (p.uid === playerNow.uid ? { ...p, coins: optimisticCoins } : p))
            : [...prev, optimisticPlayer];
        });

        try {
          const updatedCoins = await spendPlayerCoinsAtomic(playerNow.uid, safeCost, {
            category: 'watch-party',
            title: title.slice(0, 100),
          });
          const committedPlayer: LeaderboardPlayer = {
            ...playerNow,
            coins: updatedCoins,
          };
          latestStateRef.current.currentPlayer = committedPlayer;
          setCloudLeaderboard((prev) => {
            const exists = prev.some((p) => p.uid === playerNow.uid);
            return exists
              ? prev.map((p) => (p.uid === playerNow.uid ? { ...p, coins: updatedCoins } : p))
              : [...prev, committedPlayer];
          });
        } catch (err) {
          latestStateRef.current.currentPlayer = playerNow;
          setCloudLeaderboard((prev) =>
            prev.map((p) => (p.uid === playerNow.uid ? { ...p, coins: playerNow.coins } : p))
          );
          showToast(
            err instanceof Error ? err.message : 'Unable to spend Coins right now.',
            undefined,
            'error',
            undefined,
            2800
          );
          return false;
        }
      } else {
        const res = applyLocalCoinMutation({
          player: playerNow,
          privateProfile: privNow,
          walletDelta: -safeCost,
          qualificationThreshold: threshold,
          txMeta: {
            category: 'watch-party',
            title: title.slice(0, 100),
          },
        });
        latestStateRef.current.currentPlayer = res.player;
        latestStateRef.current.privateProfile = res.privateProfile;
        setGuestPlayer(res.player);
        setGuestPrivate(res.privateProfile);
        setLocalTransactions(res.transactions);
        setLocalLeaderboard(loadLocalLeaderboard(res.player));
      }

      playCoinChime(mutedNow);
      return true;
    },
    [showToast, handleOpenCoinStoreStandalone]
  );

  const handleUnlockWatchPartyWithCoins = useCallback(
    async (room: WatchPartyRoom): Promise<boolean> => {
      const paid = await handleSpendWatchPartyCoins(
        WATCH_PARTY_ENTRY_COIN_COST,
        `Watch Party Entry · ${room.roomId}`
      );
      if (!paid) return false;
      const cleanId = normalizeRoomCode(room.roomId);
      setUnlockedWatchPartyRoomIds((prev) => Array.from(new Set([...prev, cleanId])));
      const updated = await markWatchPartyRoomUnlocked(cleanId);
      if (updated.length > 0) {
        setUnlockedWatchPartyRoomIds((prev) => Array.from(new Set([...prev, ...updated])));
      }
      void setWatchPartyParticipantReady(cleanId, true).catch(() => {});
      return true;
    },
    [handleSpendWatchPartyCoins]
  );

  const buildInitialEpisodeDurations = useCallback(
    (episode: DramaEpisode): Record<string, number> => {
      const queue = getWatchPartySeriesQueue(
        episodes,
        { seriesId: episode.seriesId, seriesTitle: episode.series },
        episode
      );
      const map: Record<string, number> = {};
      for (const ep of queue) {
        if (!ep?.id) continue;
        if (
          typeof ep.totalDurationSeconds === 'number' &&
          Number.isFinite(ep.totalDurationSeconds) &&
          ep.totalDurationSeconds > 0
        ) {
          map[ep.id] = Math.round(ep.totalDurationSeconds);
          continue;
        }
        const parsed = parseDurationLabelToSeconds(ep.duration);
        if (parsed > 0) {
          map[ep.id] = parsed;
        }
      }
      return map;
    },
    [episodes]
  );

  const handleCreateFreeWatchPartyRoom = useCallback(
    async (episode: DramaEpisode, isPublic: boolean): Promise<WatchPartyRoom | null> => {
      try {
        const created = await createWatchPartyRoom({
          episode,
          hostName: latestStateRef.current.currentPlayer.username,
          isPublic,
          episodeDurations: buildInitialEpisodeDurations(episode),
        });
        if (created) {
          trackConversion('watch_room_create');
        }
        return created;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to create Watch Party room right now.';
        showToast(message, undefined, 'error', undefined, 3200);
        throw err instanceof Error ? err : new Error(message);
      }
    },
    [showToast, buildInitialEpisodeDurations]
  );

  const handleCreateCustomWatchPartyRoom = useCallback(
    async (params: {
      title: string;
      customVideoUrl: string;
      isPublic: boolean;
      paymentMethod: CustomWatchPartyPaymentMethod;
      promoCode?: string;
      paymentReference?: string;
      priceUsd?: number;
    }): Promise<WatchPartyRoom | null> => {
      if (params.paymentMethod !== 'promo' && params.paymentMethod !== 'paypal') {
        throw new Error('Paid Lobby Rooms accept a VIP Bypass code or direct PayPal payment.');
      }

      try {
        const created = await createPaidCustomWatchPartyRoom({
          title: params.title,
          customVideoUrl: params.customVideoUrl,
          hostName: latestStateRef.current.currentPlayer.username,
          isPublic: params.isPublic,
          paymentMethod: params.paymentMethod,
          promoCode: params.promoCode,
          paymentReference: params.paymentReference,
          priceUsd: params.priceUsd,
        });
        if (created) {
          trackConversion('watch_room_create');
        }
        return created;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to create Custom VIP room right now.';
        showToast(message, undefined, 'error', undefined, 3400);
        throw err instanceof Error ? err : new Error(message);
      }
    },
    [showToast]
  );

  const handleCreateAndShareLobbyForEpisode = useCallback(
    async (episode: DramaEpisode, isPublic = true): Promise<WatchPartyRoom | null> => {
      try {
        const created = await createWatchPartyRoom({
          episode,
          hostName: latestStateRef.current.currentPlayer.username,
          isPublic,
          episodeDurations: buildInitialEpisodeDurations(episode),
        });
        if (created) {
          trackConversion('watch_room_create');
          setWatchPartyModalInitialEpisode(episode);
          setWatchPartyModalInitialTab('create');
          setWatchPartyModalInitialRoom(created);
          setWatchPartyModalOpen(true);
          return created;
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to create Watch Lobby right now.';
        showToast(message, undefined, 'error', undefined, 3200);
      }
      setWatchPartyModalInitialEpisode(episode);
      setWatchPartyModalInitialTab('create');
      setWatchPartyModalInitialRoom(null);
      setWatchPartyModalOpen(true);
      return null;
    },
    [showToast, buildInitialEpisodeDurations]
  );

  const handleEnterCreatedWatchPartyRoom = useCallback(
    (room: WatchPartyRoom) => {
      setWatchPartyModalOpen(false);
      handleEnterWatchPartyRoom(room, 'host', {
        skipGate: isPaidCustomRoomData(room),
        skipCoinStorePrompt: true,
      });
    },
    [handleEnterWatchPartyRoom]
  );

  const handleRequestJoinWatchLobby = useCallback(
    async (room: WatchPartyRoom) => {
      setWatchPartyModalOpen(false);
      const isHost = isWatchPartyRoomHost(room);

      if (activeWatchPartyRoomRef.current?.roomId === room.roomId) {
        handleEnterWatchPartyRoom(room, isHost ? 'host' : activeWatchPartyRoleRef.current);
        return;
      }

      if (!isHost) {
        const capacityCheck = await isWatchPartyRoomFull(room);
        if (capacityCheck.full) {
          showToast(
            `Watch Lobby is full (${capacityCheck.viewerCount}/${capacityCheck.capacity} watching).`,
            undefined,
            'error',
            undefined,
            3200
          );
          return;
        }
      }

      handleEnterWatchPartyRoom(room, isHost ? 'host' : 'guest');
    },
    [handleEnterWatchPartyRoom, showToast]
  );

  const handleJoinPublicWatchRoomFromHome = useCallback(
    async (room: WatchPartyRoom) => {
      const isHost = isWatchPartyRoomHost(room);
      if (!isHost) {
        const capacityCheck = await isWatchPartyRoomFull(room);
        if (capacityCheck.full) {
          showToast(
            `Watch Lobby is full (${capacityCheck.viewerCount}/${capacityCheck.capacity} watching).`,
            undefined,
            'error',
            undefined,
            3200
          );
          return;
        }
      }
      handleEnterWatchPartyRoom(room, isHost ? 'host' : 'guest');
    },
    [handleEnterWatchPartyRoom, showToast]
  );

  // Ensure persistent dramawin_user_id exists on startup and lock host role when creator returns
  useEffect(() => {
    getOrCreateDramawinUserId();
  }, []);

  useEffect(() => {
    if (
      activeWatchPartyRoom &&
      activeWatchPartyRole !== 'host' &&
      isWatchPartyRoomHost(activeWatchPartyRoom)
    ) {
      setActiveWatchPartyRole('host');
      void saveWatchPartySessionState(activeWatchPartyRoom.roomId, 'host');
    }
  }, [activeWatchPartyRoom, activeWatchPartyRole, firebaseUser?.uid]);

  // Auto-join ONLY when an explicit ?room=CODE invite parameter is present in the URL;
  // never pop up the Watch Party or Lobby Pass modal automatically on initial / load or refresh.
  useEffect(() => {
    if (isAdminRoute || !splashDone || autoJoinedPartyRef.current) return;
    autoJoinedPartyRef.current = true;

    const code = capturedPartyCodeRef.current;
    if (!code) {
      void clearActiveWatchPartySessionState();
      return;
    }

    void fetchWatchPartyRoom(code)
      .then(async (room) => {
        if (!room || !isWatchPartyRoomOpen(room)) {
          showToast(
            `Watch Lobby "${code}" was not found or has ended.`,
            undefined,
            'neutral',
            undefined,
            3200
          );
          return;
        }
        const isHost = isWatchPartyRoomHost(room);
        if (!isHost) {
          const capacityCheck = await isWatchPartyRoomFull(room);
          if (capacityCheck.full) {
            showToast(
              `Watch Lobby "${room.roomId}" is full (${capacityCheck.viewerCount}/${capacityCheck.capacity} watching).`,
              undefined,
              'error',
              undefined,
              3500
            );
            return;
          }
        }
        handleEnterWatchPartyRoom(room, isHost ? 'host' : 'guest');
      })
      .catch(() => {
        showToast('Unable to load invited Watch Lobby right now.', undefined, 'error', undefined, 2800);
      });
  }, [isAdminRoute, splashDone, handleEnterWatchPartyRoom, showToast]);

  // Entry gate (10s Sponsor Ad or 1,000 Coins) lives directly inside the unified Watch Party Lobby screen.

  // Real-time room + participant presence listeners while inside an active Watch Party
  const activePartyRoomId = activeWatchPartyRoom?.roomId || null;
  useEffect(() => {
    if (!activePartyRoomId) {
      setWatchPartyParticipants([]);
      return;
    }

    const unsubRoom = subscribeWatchPartyRoom(
      activePartyRoomId,
      (nextRoom) => {
        if (!nextRoom) {
          const remainingUnlocked = clearWatchPartyRoomUnlocked(activePartyRoomId);
          setUnlockedWatchPartyRoomIds(remainingUnlocked);
          unlockedWatchPartyRoomIdsRef.current = remainingUnlocked;
          showToast('Watch Party has ended', undefined, 'neutral', undefined, 3000);
          setActiveWatchPartyRoom(null);
          setWatchPartyViewerCount(1);
          setWatchPartyParticipants([]);
          void clearActiveWatchPartySessionState();
          return;
        }
        if (nextRoom.status === 'ended') {
          const remainingUnlocked = clearWatchPartyRoomUnlocked(nextRoom.roomId);
          setUnlockedWatchPartyRoomIds(remainingUnlocked);
          unlockedWatchPartyRoomIdsRef.current = remainingUnlocked;
          setActiveWatchPartyRoom(nextRoom);
          void clearActiveWatchPartySessionState();
          clearLocalWatchPartyPlaybackSnapshot(nextRoom.roomId);
          return;
        }
        if (!isWatchPartyRoomOpen(nextRoom)) {
          const remainingUnlocked = clearWatchPartyRoomUnlocked(nextRoom.roomId);
          setUnlockedWatchPartyRoomIds(remainingUnlocked);
          unlockedWatchPartyRoomIdsRef.current = remainingUnlocked;
          setActiveWatchPartyRoom(null);
          setWatchPartyViewerCount(1);
          setWatchPartyParticipants([]);
          void clearActiveWatchPartySessionState();
          return;
        }
        if (activeWatchPartyRoleRef.current === 'host') {
          setActiveWatchPartyRoom((prev) => {
            if (!prev) return nextRoom;
            return {
              ...nextRoom,
              currentTime: prev.currentTime,
              basePosition: prev.basePosition,
              isPlaying: prev.isPlaying,
              playbackUpdatedAtMs: prev.playbackUpdatedAtMs,
            };
          });
          return;
        }
        setActiveWatchPartyRoom(nextRoom);
      },
      () => {}
    );

    const unsubParticipants = subscribeWatchPartyParticipants(
      activePartyRoomId,
      (parts) => {
        const count = Math.max(1, parts.length);
        setWatchPartyParticipants(parts);
        setWatchPartyViewerCount(count);
        if (activeWatchPartyRoleRef.current === 'host') {
          void syncWatchPartyViewerCount(activePartyRoomId, count);
        }
      },
      () => {}
    );

    const heartbeat = window.setInterval(() => {
      void heartbeatWatchPartyParticipant(
        activePartyRoomId,
        latestStateRef.current.currentPlayer.username
      );
    }, 25000);

    const handleVisibilityResume = () => {
      if (document.visibilityState !== 'visible') return;
      void heartbeatWatchPartyParticipant(
        activePartyRoomId,
        latestStateRef.current.currentPlayer.username
      );
      void fetchWatchPartyRoom(activePartyRoomId)
        .then((latestRoom) => {
          if (latestRoom?.status === 'ended') {
            const remainingUnlocked = clearWatchPartyRoomUnlocked(latestRoom.roomId);
            setUnlockedWatchPartyRoomIds(remainingUnlocked);
            unlockedWatchPartyRoomIdsRef.current = remainingUnlocked;
            setActiveWatchPartyRoom(latestRoom);
            void clearActiveWatchPartySessionState();
            clearLocalWatchPartyPlaybackSnapshot(latestRoom.roomId);
            return;
          }
          if (latestRoom && isWatchPartyRoomOpen(latestRoom)) {
            setActiveWatchPartyRoom(latestRoom);
          }
        })
        .catch(() => {});
    };

    document.addEventListener('visibilitychange', handleVisibilityResume);

    return () => {
      unsubRoom();
      unsubParticipants();
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibilityResume);
    };
  }, [activePartyRoomId, showToast]);

  // Lucky Spin Wheel opens manually via floating glowing Spin button on For You page

  const handleSpinWheelWin = useCallback(
    async (slice: SpinSliceSpec, usedExtraSpin: boolean): Promise<void> => {
      const {
        isCloudMode: cloudNow,
        currentPlayer: playerNow,
        privateProfile: privNow,
        appConfig: cfgNow,
        muted: mutedNow,
      } = latestStateRef.current;

      const todayKey = getTodayDateKey();
      const current = loadDailySpinState(playerNow.uid, todayKey);

      if (slice.kind === 'respin') {
        // Grant +1 free spin immediately (refund current spin / unlock free spin without consuming extra spins)
        const nextSpin = saveDailySpinState(playerNow.uid, {
          ...current,
          popupShownDate: todayKey,
          freeSpinUsed: false,
          extraSpinsUsed: current.extraSpinsUsed,
        });
        setSpinState(nextSpin);
        playCoinChime(mutedNow);
        showToast('🎉 Lucky! You won 1 Free Respin!', undefined, 'gold', undefined, 3200);
        return;
      }

      const nextSpin = saveDailySpinState(playerNow.uid, {
        ...current,
        popupShownDate: todayKey,
        freeSpinUsed: usedExtraSpin ? current.freeSpinUsed : true,
        extraSpinsUsed: usedExtraSpin
          ? Math.min(MAX_EXTRA_SPINS_PER_DAY, current.extraSpinsUsed + 1)
          : current.extraSpinsUsed,
      });
      setSpinState(nextSpin);

      if (slice.kind === 'oops') {
        showToast(
          '😅 Oops! No coins this time—unlock an extra spin below!',
          undefined,
          'neutral',
          undefined,
          3200
        );
        return;
      }

      const safeCoins = Math.max(100, Math.min(1000, Math.round(slice.coins)));
      const threshold = cfgNow.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;

      if (cloudNow) {
        await awardSpinWheelCoins(playerNow, privNow, safeCoins, threshold);
      } else {
        const res = applyLocalCoinMutation({
          player: playerNow,
          privateProfile: privNow,
          walletDelta: safeCoins,
          qualificationThreshold: threshold,
          recordStreakActivity: true,
          txMeta: {
            category: 'spin-wheel',
            title: `Daily Lucky Spin Wheel (+${safeCoins.toLocaleString()} Coins)`,
          },
        });
        setGuestPlayer(res.player);
        setGuestPrivate(res.privateProfile);
        setLocalTransactions(res.transactions);
        setLocalLeaderboard(loadLocalLeaderboard(res.player));
      }

      trackConversion('coin_claim');
      if (safeCoins >= 500) {
        setConfettiActive(true);
        playVictoryFanfare(mutedNow);
      } else {
        playCoinChime(mutedNow);
      }
      showToast(
        `🎡 Lucky Spin Won +${safeCoins.toLocaleString()} Coins!`,
        safeCoins,
        'gold',
        undefined,
        3500
      );
    },
    [showToast]
  );

  const handleUnlockExtraSpin = useCallback(() => {
    const { currentPlayer: playerNow } = latestStateRef.current;
    const todayKey = getTodayDateKey();
    const current = loadDailySpinState(playerNow.uid, todayKey);
    if (current.extraSpinsUnlocked >= MAX_EXTRA_SPINS_PER_DAY) {
      showToast('All 3 extra partner spins already unlocked today!', undefined, 'neutral', undefined, 2800);
      return;
    }

    setSpinModalOpen(false);
    startSponsorRewardFlow(
      async () => {
        const uid = latestStateRef.current.currentPlayer.uid;
        const latestSpin = loadDailySpinState(uid, getTodayDateKey());
        const updated = saveDailySpinState(uid, {
          ...latestSpin,
          extraSpinsUnlocked: Math.min(
            MAX_EXTRA_SPINS_PER_DAY,
            latestSpin.extraSpinsUnlocked + 1
          ),
        });
        setSpinState(updated);
        setSpinModalOpen(true);
        playCoinChime(latestStateRef.current.muted);
        showToast(
          `🎡 Extra Spin Unlocked! (${updated.extraSpinsUnlocked}/${MAX_EXTRA_SPINS_PER_DAY})`,
          undefined,
          'gold',
          undefined,
          3000
        );
      },
      {
        claimLabel: 'Unlock +1 Spin',
        readyHeadline: 'Sponsor Ad • Extra Lucky Spin Unlocked!',
        countdownSeconds: 10,
        autoClaimOnComplete: true,
        onCancel: () => {
          setSpinModalOpen(true);
        },
      }
    );
  }, [showToast, startSponsorRewardFlow]);

  const handleToggleMyList = useCallback(
    (seriesId: string, seriesName: string) => {
      const { list, added } = toggleMyListSeriesId(seriesId);
      setMyListSeriesIds(list);
      showToast(
        added ? `Saved "${seriesName}" to My List` : `Removed "${seriesName}" from My List`,
        undefined,
        added ? 'gold' : 'neutral',
        undefined,
        2400
      );
    },
    [showToast]
  );

  const handleToggleFollowCreator = useCallback(
    async (creator: CreatorProfile) => {
      if (!creator?.creatorId || followPendingCreatorId === creator.creatorId) return;
      const previousIds = followedCreatorIds;
      const wasFollowing = previousIds.includes(creator.creatorId);
      const nextFollowing = !wasFollowing;
      const optimisticIds = nextFollowing
        ? Array.from(new Set([...previousIds, creator.creatorId]))
        : previousIds.filter((id) => id !== creator.creatorId);

      setFollowedCreatorIds(optimisticIds);
      saveLocalFollowedCreatorIds(currentPlayer.uid, optimisticIds);
      if (firebaseUser?.uid && firebaseUser.uid !== currentPlayer.uid) {
        saveLocalFollowedCreatorIds(firebaseUser.uid, optimisticIds);
      }

      setFollowPendingCreatorId(creator.creatorId);
      try {
        const res = await toggleCreatorFollow(creator.creatorId, nextFollowing);
        if (res.following) {
          trackConversion('creator_follow');
        }
        setSelectedCreatorProfile((prev) =>
          prev && prev.creatorId === creator.creatorId
            ? { ...prev, followerCount: res.followerCount }
            : prev
        );
        showToast(
          res.following
            ? `Following ${creator.displayName}!`
            : `Unfollowed ${creator.displayName}`,
          undefined,
          res.following ? 'gold' : 'neutral',
          undefined,
          2400
        );
      } catch (err) {
        setFollowedCreatorIds(previousIds);
        saveLocalFollowedCreatorIds(currentPlayer.uid, previousIds);
        if (firebaseUser?.uid && firebaseUser.uid !== currentPlayer.uid) {
          saveLocalFollowedCreatorIds(firebaseUser.uid, previousIds);
        }
        showToast(
          err instanceof Error ? err.message : 'Unable to update follow status right now.',
          undefined,
          'error',
          undefined,
          3000
        );
      } finally {
        setFollowPendingCreatorId(null);
      }
    },
    [followedCreatorIds, followPendingCreatorId, currentPlayer.uid, firebaseUser?.uid, showToast]
  );

  const handleShareEpisode = useCallback(
    (_episode: DramaEpisode) => {
      const shareUrl = buildPersonalInviteLink(referralUserId);
      const copyFallback = () => {
        try {
          const el = document.createElement('textarea');
          el.value = shareUrl;
          el.setAttribute('readonly', '');
          el.className = 'sr-only';
          document.body.appendChild(el);
          el.select();
          document.execCommand('copy');
          document.body.removeChild(el);
          showToast('Personal share link copied!', undefined, 'gold', undefined, 2600);
        } catch {
          showToast(`Share link: ${shareUrl}`, undefined, 'neutral', undefined, 2600);
        }
      };

      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard
          .writeText(shareUrl)
          .then(() => {
            showToast('Personal share link copied!', undefined, 'gold', undefined, 2600);
          })
          .catch(copyFallback);
      } else {
        copyFallback();
      }
    },
    [referralUserId, showToast]
  );

  const handleSundayZeroTick = useCallback(() => {
    if (!adminUnlocked || leaderboard.length === 0 || !isCloudMode) return;
    void evaluateSundayPoolRollover(appConfig, leaderboard).then((res) => {
      if (res.outcome === 'distributed') {
        setConfettiActive(true);
        playVictoryFanfare(muted);
        showToast(`Sunday Pool Distributed! ${res.summary}`);
      } else {
        const nextCoins = res.nextPoolZar >= 1000 ? res.nextPoolZar : res.nextPoolZar * 1000;
        showToast(`🔥 ROLLOVER POOL: ${nextCoins.toLocaleString()} Coins carried forward!`);
      }
    });
  }, [adminUnlocked, isCloudMode, appConfig, leaderboard, muted, showToast]);

  const ensureFirebaseAdminGrant = async (): Promise<User | null> => {
    if (!auth.currentUser) {
      const cred = await signInAnonymously(auth);
      setFirebaseUser(cred.user);
    }
    const activeUser = auth.currentUser || firebaseUser;
    if (!activeUser) return null;
    await ensureAdminFirebaseSession(ADMIN_PASSCODE);
    return activeUser;
  };

  // Admin Handlers (syncs locally immediately + writes live to Firebase Firestore when signed in)
  const handleUnlockAdmin = async (passcode: string) => {
    if (passcode !== ADMIN_PASSCODE) {
      throw new Error('Invalid password. Access denied.');
    }
    if (!auth.currentUser) {
      const cred = await signInAnonymously(auth);
      setFirebaseUser(cred.user);
    }
    const activeUser = auth.currentUser;
    if (!activeUser) {
      throw new Error('Unable to establish Firebase Auth session. Please try again.');
    }
    await ensureAdminFirebaseSession(passcode);
    try {
      window.sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
    } catch {
      // Ignore sessionStorage restrictions
    }
    setAdminAuthReady(true);
    setAdminUnlocked(true);
  };

  const handleConnectFirebaseAdmin = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    setFirebaseUser(cred.user);
    await unlockAdminAccess(cred.user.uid, ADMIN_PASSCODE);
    setAdminAuthReady(true);
  };

  const handleLockAdmin = () => {
    try {
      window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // Ignore sessionStorage restrictions
    }
    setAdminUnlocked(false);
  };

  const handleUpdateSponsorUrl = async (newUrl: string) => {
    const sanitized = sanitizeExternalUrl(newUrl).slice(0, 500);
    const nextCfg = saveLocalAppConfig({ ...appConfig, sponsorAdUrl: sanitized });
    setLocalAppConfig(nextCfg);
    setCloudAppConfig(nextCfg);

    const activeUser = await ensureFirebaseAdminGrant();
    if (activeUser) {
      await updateSponsorAdUrl(sanitized, nextCfg);
    }
  };

  const handleUpdateWhatsappChannelUrl = async (newUrl: string) => {
    const sanitized = sanitizeWhatsappChannelUrl(newUrl);
    const nextCfg = saveLocalAppConfig({ ...appConfig, whatsappChannelUrl: sanitized });
    setLocalAppConfig(nextCfg);
    setCloudAppConfig(nextCfg);

    const activeUser = await ensureFirebaseAdminGrant();
    if (activeUser) {
      await updateWhatsappChannelUrl(sanitized, nextCfg);
    }
  };

  const handleUpdateTiktokHandle = async (newHandle: string) => {
    const sanitized = sanitizeTiktokHandle(newHandle);
    const nextCfg = saveLocalAppConfig({ ...appConfig, tiktokHandle: sanitized });
    setLocalAppConfig(nextCfg);
    setCloudAppConfig(nextCfg);

    const activeUser = await ensureFirebaseAdminGrant();
    if (activeUser) {
      await updateTiktokHandle(sanitized, nextCfg);
    }
  };

  const handleUpdateEmbeddedAdHtml = async (html: string) => {
    const nextCfg = saveLocalAppConfig({ ...appConfig, embeddedAdHtml: html });
    setLocalAppConfig(nextCfg);
    setCloudAppConfig(nextCfg);

    const activeUser = await ensureFirebaseAdminGrant();
    if (activeUser) {
      await updateEmbeddedAdHtml(html, nextCfg);
    }
  };

  const handleUpdateLiveTicker = async (enabled: boolean, names: string[]) => {
    const nextCfg = saveLocalAppConfig({
      ...appConfig,
      liveTickerEnabled: enabled,
      liveTickerNames: names,
    });
    setLocalAppConfig(nextCfg);
    setCloudAppConfig(nextCfg);

    const activeUser = await ensureFirebaseAdminGrant();
    if (activeUser) {
      await updateLiveTickerConfig(nextCfg, enabled, names);
    }
  };

  const handleUpdateMysteryAndRollover = async (updates: {
    r5WinnerUsername?: string;
    nextPickWinsR5?: boolean;
    poolPrizeZar: number;
    rolloverAmountZar: number;
    lastPoolWinnerSummary?: string;
    lastWinnerUids?: string[];
  }) => {
    const nextCfg = saveLocalAppConfig({ ...appConfig, ...updates });
    setLocalAppConfig(nextCfg);
    setCloudAppConfig(nextCfg);

    const activeUser = await ensureFirebaseAdminGrant();
    if (activeUser) {
      await updateMysteryAndRolloverConfig(nextCfg, updates);
    }
  };

  const handleTriggerSundayRollover = async () => {
    if (isCloudMode) {
      const res = await evaluateSundayPoolRollover(appConfig, leaderboard);
      if (res.outcome === 'distributed') {
        setConfettiActive(true);
        playVictoryFanfare(muted);
        showToast(`Sunday Reset Complete! ${res.summary}`);
      } else {
        const nextCoins = res.nextPoolZar >= 1000 ? res.nextPoolZar : res.nextPoolZar * 1000;
        showToast(`🔥 Weekly scores reset — ${nextCoins.toLocaleString()} Coins carried forward!`);
      }
      return res;
    }

    const threshold = appConfig.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
    const sortedQualified = [...leaderboard]
      .filter((p) => (p.weeklyCoins || 0) >= threshold)
      .sort((a, b) => b.weeklyCoins - a.weeklyCoins);
    const currentPool = Math.max(
      DEFAULT_POOL_PRIZE_ZAR,
      appConfig.poolPrizeZar || DEFAULT_POOL_PRIZE_ZAR
    );

    if (sortedQualified.length >= 3) {
      const [first, second, third] = sortedQualified;
      const p1 = Math.round(currentPool * 0.5);
      const p2 = Math.round(currentPool * 0.3);
      const p3 = Math.round(currentPool * 0.2);
      const c1 = (p1 >= 1000 ? p1 : p1 * 1000).toLocaleString();
      const c2 = (p2 >= 1000 ? p2 : p2 * 1000).toLocaleString();
      const c3 = (p3 >= 1000 ? p3 : p3 * 1000).toLocaleString();
      const weekKey = getCurrentWeekKey();
      const summary = `1st: ${first.username} (${c1} Coins) · 2nd: ${second.username} (${c2} Coins) · 3rd: ${third.username} (${c3} Coins)`;

      const topWinners = [
        { player: first, rank: 1, prizeZar: p1, coinsDisplay: c1 },
        { player: second, rank: 2, prizeZar: p2, coinsDisplay: c2 },
        { player: third, rank: 3, prizeZar: p3, coinsDisplay: c3 },
      ];
      topWinners.forEach(({ player: w, rank, prizeZar, coinsDisplay }) => {
        setLocalPrizeWins(
          addLocalPrizeWin({
            id: `pw-loc-pool-${Date.now()}-${rank}`,
            uid: w.uid,
            createdByUid: guestPlayer.uid,
            username: w.username,
            prizeType: 'sunday_pool',
            amountZar: prizeZar,
            coinsAwarded: 0,
            rank,
            weekKey,
            summary: `Sunday Pool #${rank} Place — ${coinsDisplay} Coins (${w.username})`,
            status: 'recorded',
            createdAtMs: Date.now(),
          })
        );
      });

      setLocalAppConfig(
        saveLocalAppConfig({
          ...appConfig,
          poolPrizeZar: DEFAULT_POOL_PRIZE_ZAR,
          rolloverAmountZar: 0,
          poolWeekKey: weekKey,
          weekStartTimestamp: getMondayStartTimestampSAST(),
          lastPoolWinnerSummary: summary,
          lastWinnerUids: [first.uid, second.uid, third.uid],
        })
      );
      setGuestPlayer((prev) => ({ ...prev, weeklyCoins: 0, qualified: false, streakCount: 0 }));
      setConfettiActive(true);
      playVictoryFanfare(muted);
      return {
        outcome: 'distributed' as const,
        summary,
        nextPoolZar: DEFAULT_POOL_PRIZE_ZAR,
        playersReset: leaderboard.length,
      };
    }

    const nextPoolZar = currentPool + DEFAULT_POOL_PRIZE_ZAR;
    const curCoins = (currentPool >= 1000 ? currentPool : currentPool * 1000).toLocaleString();
    const nxtCoins = (nextPoolZar >= 1000 ? nextPoolZar : nextPoolZar * 1000).toLocaleString();
    const summary = `Unclaimed ${curCoins} Coins rolled over into ${nxtCoins} Coins pool (${sortedQualified.length}/3 qualified).`;
    setLocalAppConfig(
      saveLocalAppConfig({
        ...appConfig,
        poolPrizeZar: nextPoolZar,
        rolloverAmountZar: currentPool,
        poolWeekKey: getCurrentWeekKey(),
        weekStartTimestamp: getMondayStartTimestampSAST(),
        lastPoolWinnerSummary: '',
        lastWinnerUids: [],
      })
    );
    setGuestPlayer((prev) => ({ ...prev, weeklyCoins: 0, qualified: false, streakCount: 0 }));
    return {
      outcome: 'rolled_over' as const,
      summary,
      nextPoolZar,
      playersReset: leaderboard.length,
    };
  };

  const handleRestoreDefaultEpisodes = async () => {
    await restoreCatalogDefaults();
    showToast('Catalog restored to latest official defaults.');
  };

  const handleAdjustPlayerCoins = async (
    player: LeaderboardPlayer,
    newCoins: number,
    newWeeklyCoins: number
  ) => {
    const threshold = appConfig.qualificationThreshold || DEFAULT_QUALIFICATION_THRESHOLD;
    if (isCloudMode) {
      await adminAdjustPlayerCoins(player, newCoins, newWeeklyCoins, threshold);
      return;
    }

    const updated: LeaderboardPlayer = {
      ...player,
      coins: Math.max(0, Math.round(newCoins)),
      weeklyCoins: Math.max(0, Math.round(newWeeklyCoins)),
      qualified: newWeeklyCoins >= threshold,
    };
    const nextLb = upsertLocalLeaderboardPlayer(updated);
    setLocalLeaderboard(nextLb);
    if (updated.uid === guestPlayer.uid) {
      const delta = updated.coins - guestPlayer.coins;
      const res = applyLocalCoinMutation({
        player: { ...updated, coins: guestPlayer.coins },
        privateProfile: guestPrivate,
        walletDelta: delta,
        qualificationThreshold: threshold,
        txMeta:
          delta !== 0
            ? {
                category: 'admin-adjustment',
                title: delta > 0 ? 'Admin Coin Credit' : 'Admin Coin Deduction',
              }
            : undefined,
      });
      setGuestPlayer({ ...res.player, weeklyCoins: updated.weeklyCoins });
      setGuestPrivate(res.privateProfile);
      setLocalTransactions(res.transactions);
    }
  };

  if (isAdminRoute) {
    return (
      <AdminBoardPage
        unlocked={adminUnlocked}
        firebaseUserEmail={firebaseUser?.email || null}
        appConfig={appConfig}
        sections={sections}
        episodes={episodes}
        cloudSeries={cloudSeries}
        players={leaderboard}
        mysteryWinners={mysteryWinners}
        prizeWins={prizeWins}
        onBackToApp={navigateToApp}
        onUnlock={handleUnlockAdmin}
        onConnectFirebaseAdmin={handleConnectFirebaseAdmin}
        onLockAdmin={handleLockAdmin}
        onCreateSection={createSection}
        onRenameSection={renameSection}
        onDeleteSection={deleteSection}
        onUpdateSeriesPoster={updateSeriesPoster}
        onUpdateSponsorUrl={handleUpdateSponsorUrl}
        onUpdateWhatsappChannelUrl={handleUpdateWhatsappChannelUrl}
        onUpdateTiktokHandle={handleUpdateTiktokHandle}
        onUpdateEmbeddedAdHtml={handleUpdateEmbeddedAdHtml}
        onUpdateLiveTicker={handleUpdateLiveTicker}
        onUpdateMysteryAndRollover={handleUpdateMysteryAndRollover}
        onTriggerSundayRollover={handleTriggerSundayRollover}
        onAddEpisode={addEpisode}
        onUpdateEpisode={updateEpisode}
        onDeleteEpisode={deleteEpisode}
        onReorderSeries={reorderSeries}
        onRestoreDefaultEpisodes={handleRestoreDefaultEpisodes}
        onAdjustPlayerCoins={handleAdjustPlayerCoins}
        onResetHumanCheck={() => {
          resetHumanVerified();
          setIsHumanVerified(false);
          navigateToApp();
        }}
      />
    );
  }

  if (!splashDone) {
    return (
      <div className="min-h-screen bg-[#0D0B0E] text-[#F1F5F9]">
        <VipSplashScreen onComplete={() => setSplashDone(true)} />
      </div>
    );
  }

  if (!isHumanVerified) {
    return (
      <div className="min-h-screen bg-[#0D0B0E] text-[#F1F5F9] relative">
        <HumanVerificationModal
          open={true}
          fullScreenGate
          onVerified={() => {
            setIsHumanVerified(true);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen text-[#F1F5F9] pb-36 pb-safe transition-colors duration-200 ${
        activeTab === 'boost' ? 'bg-[#0D0B0E]' : 'bg-[#0D0B0E]'
      }`}
    >
      <ConfettiExplosion
        active={confettiActive}
        onComplete={() => setConfettiActive(false)}
      />

      {/* Unified Dark-and-Gold Pause-on-Return Featured Partner Offer Modal (Never inside Watch Party) */}
      <FeaturedPartnerOfferModal
        open={
          Boolean(sponsorOffer) &&
          !isWatchPartyRoomActiveOrEnded(activeWatchPartyRoom) &&
          !watchPartyModalOpen
        }
        sponsorUrl={appConfig.sponsorAdUrl}
        claimLabel={sponsorOffer?.claimLabel || 'Claim Reward'}
        readyHeadline={sponsorOffer?.readyHeadline}
        initialVisited={Boolean(sponsorOffer?.initialVisited)}
        countdownSeconds={sponsorOffer?.countdownSeconds}
        autoClaimOnComplete={Boolean(sponsorOffer?.autoClaimOnComplete)}
        onClaim={async () => {
          const action = sponsorOffer?.rewardAction;
          try {
            if (action) {
              await action();
            }
          } finally {
            setSponsorOffer(null);
            setResumePlaybackSignal((prev) => prev + 1);
          }
        }}
        onCancel={() => {
          const cancelCb = sponsorOffer?.onCancel;
          setSponsorOffer(null);
          setResumePlaybackSignal((prev) => prev + 1);
          cancelCb?.();
        }}
      />

      {/* Strict 20s Anti-Cheat Sponsor Ad Modal for Watch 5 Ads (+2,000 Coins, Never inside Watch Party) */}
      <BoostSponsorAdModal
        open={
          boostAdModalOpen &&
          !isWatchPartyRoomActiveOrEnded(activeWatchPartyRoom) &&
          !watchPartyModalOpen
        }
        adWatchCount={Math.min(
          5,
          Math.max(
            0,
            isCloudMode
              ? (cloudPrivateProfile?.adWatchCount ?? boostState.adWatchCount ?? 0)
              : (privateProfile.adWatchCount ?? boostState.adWatchCount ?? 0)
          )
        )}
        sponsorUrl={appConfig.sponsorAdUrl}
        offerLaunchedAt={boostAdOfferLaunchedAt}
        onComplete={handleComplete20sSponsorAd}
        onAbortEarly={handleAbort20sSponsorAd}
      />

      {/* Daily Lucky Spin Wheel Modal */}
      <LuckySpinWheelModal
        open={spinModalOpen && !sponsorOffer && !boostAdModalOpen}
        spinState={spinState}
        onSpinWin={handleSpinWheelWin}
        onUnlockExtraSpin={handleUnlockExtraSpin}
        onClose={() => setSpinModalOpen(false)}
      />

      {/* PayPal Coin Store Modal (USD Only) */}
      <CoinStoreModal
        open={coinStoreOpen && !sponsorOffer && !boostAdModalOpen}
        currentCoins={currentPlayer.coins}
        playerUid={currentPlayer.uid}
        trackingId={playerTrackingId}
        defaultEmail={firebaseUser?.email || privateProfile.contact}
        onPurchaseSuccess={handlePayPalCoinPurchaseSuccess}
        onClose={handleCloseCoinStore}
      />

      <InAppBrowserBanner />

      <TopHeader
        coins={currentPlayer.coins}
        hidden={Boolean(
          (activeTab === 'watch' && watchPlayerOpen) ||
            isWatchPartyRoomActiveOrEnded(activeWatchPartyRoom)
        )}
        onOpenGiftVault={handleOpenGiftVaultFromHeader}
        onOpenCoinStore={handleOpenCoinStoreStandalone}
        onOpenLeaderboard={() => setLeaderboardModalOpen(true)}
        onOpenBoost={() => setActiveTab('boost')}
        onOpenArcadeGames={() => setArcadeGamesModalOpen(true)}
        onOpenSpinWheel={() => setSpinModalOpen(true)}
        onOpenWatchPartyLobby={() => handleOpenWatchPartyLobby()}
        onOpenCreatorPortal={() => setCreatorPortalOpen(true)}
        onOpenTermsPrivacy={() => setLegalModalOpen(true)}
        onOpenHowItWorks={() => setHowItWorksOpen(true)}
        isAppInstalled={isPwaInstalled}
        onOpenInstallApp={() => {
          if (isPwaInstalled) {
            showToast('App Installed on Home Screen ✓', undefined, 'neutral', undefined, 2500);
            return;
          }
          const nativePrompt =
            typeof window !== 'undefined'
              ? window.__deferredPrompt || window.__dramawinInstallPrompt
              : null;
          if (nativePrompt || isPwaInstallable) {
            void triggerPwaInstall().then((outcome) => {
              if (outcome === 'unavailable') {
                setInstallModalOpen(true);
              }
            });
            return;
          }
          setInstallModalOpen(true);
        }}
        onOpenAdmin={navigateToAdmin}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      {/* Bright Animated Floating Coin Earned Toast / Daily Streak Reminder / Warning (Hidden in Watch Party) */}
      {toast && !isWatchPartyRoomActiveOrEnded(activeWatchPartyRoom) && (
        <div className="fixed top-4 sm:top-5 left-1/2 -translate-x-1/2 z-[2147483640] px-4 w-full max-w-md pointer-events-none">
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-auto rounded-2xl px-4 py-3 border flex items-center justify-between gap-2.5 transition-all duration-300 ${
              toast.tone === 'error'
                ? 'bg-red-950/95 border-red-500/80 text-red-100 shadow-2xl shadow-red-950/60'
                : toast.tone === 'reminder'
                  ? 'bg-[#240A12]/95 backdrop-blur-md border-[#5C1D2E]/50 text-[#F1F5F9] shadow-2xl shadow-black/70'
                  : toast.tone === 'neutral'
                    ? 'bg-[#14141A]/95 border-[#5C1D2E]/50 text-[#F1F5F9] shadow-2xl'
                    : 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] border-rose-100 text-white shadow-[0_10px_36px_rgba(225,29,72,0.7)] ring-2 ring-rose-200/60'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {toast.coinsAwarded && (
                <div className="animate-bounce shrink-0">
                  <RealisticGoldCoin sizePx={42} emblem="$" />
                </div>
              )}
              {toast.tone === 'error' && (
                <AlertTriangle className="w-4 h-4 text-red-300 shrink-0" />
              )}
              {toast.tone === 'reminder' && (
                <Flame className="w-4 h-4 text-[#E11D48] shrink-0" />
              )}
              <span className="text-xs sm:text-sm font-extrabold leading-snug tracking-tight">
                {toast.message}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {toast.coinsAwarded && (
                <span className="font-mono-num text-xs font-black bg-zinc-950 text-rose-300 px-2.5 py-1 rounded-full shadow">
                  +{toast.coinsAwarded}
                </span>
              )}
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    setToast(null);
                  }}
                  className="relative z-20 pointer-events-auto cursor-pointer min-h-[32px] px-3 rounded-lg gold-gradient-bg text-[#FFFFFF] text-xs font-bold whitespace-nowrap hover:brightness-105"
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (toastTimerRef.current !== null) {
                    window.clearTimeout(toastTimerRef.current);
                    toastTimerRef.current = null;
                  }
                  setToast(null);
                }}
                aria-label="Dismiss notification"
                className={`relative z-20 pointer-events-auto cursor-pointer min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center transition-colors ${
                  toast.tone === 'gold' || !toast.tone
                    ? 'text-zinc-900/70 hover:text-zinc-950 hover:bg-black/10'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/[0.1]'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content — Clean 4-Tab Architecture */}
      <main className="max-w-6xl mx-auto px-3 sm:px-6 pt-1.5 pb-24 space-y-2.5">
        {activeTab === 'watch' && (
          <WatchTab
            sections={sections}
            episodes={episodes}
            cloudSeries={cloudSeries}
            catalogError={catalogError}
            privateState={privateProfile}
            unlockedMovieIds={unlockedMovieIds}
            isAdmin={Boolean(
              adminUnlocked ||
                (firebaseUser?.email &&
                  firebaseUser.email.toLowerCase() === 'gerinaicker04@gmail.com')
            )}
            referralUserId={referralUserId}
            sponsorAdUrl={appConfig.sponsorAdUrl}
            embeddedAdHtml={appConfig.embeddedAdHtml}
            playerWeeklyCoins={currentPlayer.weeklyCoins}
            playerTotalCoins={currentPlayer.coins}
            qualificationThreshold={qualificationThreshold}
            muted={muted}
            resumePlaybackSignal={resumePlaybackSignal}
            watchPartyRoom={activeWatchPartyRoom}
            watchPartyRole={activeWatchPartyRole}
            watchPartyViewerCount={watchPartyViewerCount}
            watchPartyParticipants={watchPartyParticipants}
            watchPartyUsername={currentPlayer.username}
            isWatchPartyEntryUnlocked={true}
            onUnlockWatchPartyWithAd={handleUnlockWatchPartyWithAd}
            onUnlockWatchPartyWithCoins={handleUnlockWatchPartyWithCoins}
            onOpenWatchPartyLobby={handleOpenWatchPartyLobby}
            onJoinPublicWatchRoom={handleJoinPublicWatchRoomFromHome}
            onCreateAndShareLobby={handleCreateAndShareLobbyForEpisode}
            onLeaveWatchParty={handleLeaveWatchParty}
            onEndWatchParty={handleEndWatchParty}
            onFinishWatchParty={handleFinishWatchPartyMovie}
            onStartWatchParty={handleStartWatchParty}
            onToggleWatchPartyReady={handleToggleWatchPartyReady}
            onSyncHostPlayback={handleSyncHostPlayback}
            onSwitchWatchPartyEpisode={handleSwitchWatchPartyEpisode}
            onDeductSuperReactionCoins={handleSpendWatchPartyCoins}
            onNotifyWatchParty={handleNotifyWatchParty}
            onToggleMute={handleToggleMute}
            onAwardCoinPot={handleAwardCoinPot}
            onClaimGiftBoxCoins={handleClaimPlayerGiftBox}
            onShareEpisode={handleShareEpisode}
            onStartSponsorReward={startSponsorRewardFlow}
            onClaimHeroBonus={handleClaimHeroBonus}
            onMarkEpisodeWatched={handleMarkEpisodeWatched}
            onUnlockArchiveMovie={handleUnlockArchiveMovie}
            onUnlockArchiveMovieWithAd={handleUnlockArchiveMovieWithAd}
            onRecordWatchSeconds={handleRecordWatchSeconds}
            onRecordEpisodeCompleted={handleRecordEpisodeCompleted}
            onPlayerOpenChange={setWatchPlayerOpen}
            closePlayerSignal={homeReturnNonce}
            onGoToBoost={() => setActiveTab('boost')}
            onOpenSpinWheel={() => setSpinModalOpen(true)}
            onOpenCoinStore={handleOpenCoinStoreStandalone}
            externalWatchEpisode={externalWatchEpisode}
            approvedCreators={approvedCreators}
            followedCreatorIds={followedCreatorIds}
            followPendingCreatorId={followPendingCreatorId}
            onToggleFollowCreator={handleToggleFollowCreator}
            onOpenCreatorProfile={(creator) => setSelectedCreatorProfile(creator)}
            onOpenDiscoverCreators={() => setDiscoverCreatorsOpen(true)}
          />
        )}

        {activeTab === 'foryou' && (
          <ForYouTab
            episodes={episodes}
            privateState={privateProfile}
            unlockedMovieIds={unlockedMovieIds}
            referralUserId={referralUserId}
            sponsorAdUrl={appConfig.sponsorAdUrl}
            playerWeeklyCoins={currentPlayer.weeklyCoins}
            playerTotalCoins={currentPlayer.coins}
            qualificationThreshold={qualificationThreshold}
            muted={muted}
            resumePlaybackSignal={resumePlaybackSignal}
            onToggleMute={handleToggleMute}
            onShareEpisode={handleShareEpisode}
            onAwardCoinPot={handleAwardCoinPot}
            onClaimGiftBoxCoins={handleClaimPlayerGiftBox}
            onStartSponsorReward={startSponsorRewardFlow}
            onMarkEpisodeWatched={handleMarkEpisodeWatched}
            onUnlockArchiveMovie={handleUnlockArchiveMovie}
            onUnlockArchiveMovieWithAd={handleUnlockArchiveMovieWithAd}
            onRecordWatchSeconds={handleRecordWatchSeconds}
            onRecordEpisodeCompleted={handleRecordEpisodeCompleted}
            onGoToBoost={() => setActiveTab('boost')}
            onOpenSpinWheel={() => setSpinModalOpen(true)}
            onSwitchToHome={() => setActiveTab('watch')}
          />
        )}

        {activeTab === 'boost' && (
          <BoostTab
            coins={currentPlayer.coins}
            adWatchCount={Math.min(
              5,
              Math.max(
                0,
                isCloudMode
                  ? (cloudPrivateProfile?.adWatchCount ?? boostState.adWatchCount ?? 0)
                  : (privateProfile.adWatchCount ?? boostState.adWatchCount ?? 0)
              )
            )}
            boostState={boostState}
            claimedTasks={privateProfile.claimedTasks}
            telegramClaimed={Boolean(
              privateProfile.claimedTasks?.tg_join ||
                privateProfile.telegramClaimed ||
                boostState.claimedTasks?.tg_join ||
                boostState.telegramClaimed
            )}
            whatsappChannelClaimed={Boolean(
              privateProfile.claimedTasks?.whatsapp_channel ||
                boostState.claimedTasks?.whatsapp_channel
            )}
            whatsappChannelUrl={appConfig.whatsappChannelUrl}
            tiktokClaimed={Boolean(
              privateProfile.claimedTasks?.tiktok_follow ||
                boostState.claimedTasks?.tiktok_follow ||
                boostState.tiktokClaimed
            )}
            tiktokHandle={appConfig.tiktokHandle}
            referralUserId={referralUserId}
            referralsJoinedCount={referralsJoinedCount}
            onInviteLinkCopied={handleInviteLinkCopied}
            onWhatsappShared={handleWhatsappShared}
            onOpenWatch5AdsModal={() => {
              const targetUrl = resolveSponsorLink(appConfig.sponsorAdUrl);
              let opened: Window | null = null;
              try {
                opened = window.open(targetUrl, '_blank', 'noopener,noreferrer');
              } catch {
                opened = null;
              }
              setBoostAdOfferLaunchedAt(opened ? Date.now() : null);
              setBoostAdModalOpen(true);
            }}
            onJoinTelegramChannel={handleJoinTelegramChannel}
            onFollowWhatsappChannel={handleFollowWhatsappChannel}
            onFollowTiktok={handleFollowTiktokBoost}
            onOpenCoinStore={handleOpenCoinStoreStandalone}
          />
        )}

        {activeTab === 'vault' && (
          <CheckInVaultTab
            privateState={privateProfile}
            sponsorAdUrl={appConfig.sponsorAdUrl}
            openedBoxesOverride={isCloudMode ? cloudOpenedBoxes : undefined}
            mysteryReveal={mysteryReveal}
            voucherModal={mysteryVoucherModal}
            players={leaderboard}
            currentUserId={currentPlayer.uid}
            poolPrizeZar={appConfig.poolPrizeZar}
            rolloverAmountZar={appConfig.rolloverAmountZar || 0}
            lastPoolWinnerSummary={appConfig.lastPoolWinnerSummary || ''}
            qualifiedCount={qualifiedCount}
            qualificationThreshold={qualificationThreshold}
            streakActivityDates={privateProfile.streakActivityDates || []}
            transactions={transactions}
            onSundayZeroTick={handleSundayZeroTick}
            onCompleteCheckIn={handleCompleteDailyCheckIn}
            onStartSponsorReward={startSponsorRewardFlow}
            onOpenMysteryBox={handleOpenMysteryBox}
            onDismissVoucherModal={() => setMysteryVoucherModal(null)}
            onRedeemPromoCode={handleRedeemPromoCode}
          />
        )}

        {activeTab === 'me' && (
          <MeTab
            player={currentPlayer}
            privateState={privateProfile}
            trackingId={playerTrackingId}
            episodes={episodes}
            myListSeriesIds={myListSeriesIds}
            qualificationThreshold={qualificationThreshold}
            poolPrizeZar={appConfig.poolPrizeZar}
            isHumanVerified={isHumanVerified}
            profileVersion={profileVersion}
            onToggleMyList={handleToggleMyList}
            onGoToHome={() => setActiveTab('watch')}
            onOpenCoinStore={handleOpenCoinStoreStandalone}
            onOpenSettings={() => setSettingsModalOpen(true)}
          />
        )}

        {/* Fixed-Height Ad Slot Container (fails silently if blocked, never overlaps navigation or buttons) */}
        <div className="w-full h-[52px] min-h-[52px] max-h-[52px] overflow-hidden flex items-center justify-center my-1.5 select-none pointer-events-auto">
          <BottomAdBanner embeddedHtml={appConfig.embeddedAdHtml} />
        </div>

        {/* Compliance Footer */}
        <footer className="pt-4 pb-2 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs text-[#94A3B8]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-[#E11D48]" />
              <strong className="text-[#FDA4AF]">{BRAND_NAME}</strong>
              <span>· Instant Play</span>
            </span>
            <span className="text-white/20">•</span>
            <span className="text-[11px] text-[#94A3B8]">
              Featured Romance, Horror, Thriller, Drama &amp; Anime Streaming
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setLegalModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FDA4AF] hover:text-[#FDA4AF] underline underline-offset-4 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Privacy Policy &amp; Affiliate Disclosure
            </button>
          </div>
        </footer>
      </main>

      {/* WhatsApp-Style Floating AI Assistant Button & Support Chat Modal */}
      <SupportChatWidget
        username={currentPlayer.username}
        contact={privateProfile.contact}
        coins={currentPlayer.coins}
        weeklyCoins={currentPlayer.weeklyCoins}
        qualificationThreshold={qualificationThreshold}
        poolPrizeZar={appConfig.poolPrizeZar || DEFAULT_POOL_PRIZE_ZAR}
        firebaseEmail={firebaseUser?.email || null}
        open={supportChatOpen}
        onOpen={() => setSupportChatOpen(true)}
        onClose={() => setSupportChatOpen(false)}
        hideFloatingButton={Boolean(
          (activeTab === 'watch' && watchPlayerOpen) ||
            isWatchPartyRoomActiveOrEnded(activeWatchPartyRoom)
        )}
        floatingPositionClass="bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-3.5"
      />

      {/* Fixed 5-Tab Bottom Navigation Bar (Hidden while watching an episode full-screen or inside a Watch Party room) */}
      {!isWatchPartyRoomActiveOrEnded(activeWatchPartyRoom) && !(activeTab === 'watch' && watchPlayerOpen) && (
        <BottomNavBar
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab === 'watch') {
              setHomeReturnNonce((prev) => prev + 1);
            }
          }}
        />
      )}

      {/* Full-Screen Secret Mystery Vault */}
      {giftVaultModalOpen && (
        <div
          className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
          role="dialog"
          aria-modal="true"
          aria-label="Secret Mystery Gift Vault"
        >
          <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="text-base font-display font-bold text-white leading-tight truncate">
                Free Mystery Vault
              </h2>
              <p className="text-[11px] text-[#FDA4AF]/80 truncate">
                Open your glowing daily gift box for bonus coins
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismissGiftVaultModal}
              aria-label="Close Gift Box Vault"
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </header>
          <div className="flex-1 w-full max-w-2xl mx-auto px-4 py-5">
            <MysteryVaultCard
              highlightVault
              todayKey={getTodayDateKey()}
              privateState={privateProfile}
              openedBoxesOverride={isCloudMode ? cloudOpenedBoxes : undefined}
              mysteryReveal={mysteryReveal}
              voucherModal={mysteryVoucherModal}
              onOpenMysteryBox={handleOpenMysteryBox}
              onDismissVoucherModal={() => setMysteryVoucherModal(null)}
            />
          </div>
        </div>
      )}

      {/* Live Watch Party Lobby Modal */}
      <WatchPartyLobbyModal
        open={watchPartyModalOpen && !sponsorOffer}
        episodes={episodes}
        initialEpisode={watchPartyModalInitialEpisode}
        initialTab={watchPartyModalInitialTab}
        initialCreatedRoom={watchPartyModalInitialRoom}
        activeRoom={activeWatchPartyRoom}
        playerCoins={currentPlayer.coins}
        playerUid={currentPlayer.uid}
        trackingId={playerTrackingId}
        defaultEmail={firebaseUser?.email || privateProfile.contact}
        onCreateFreeRoom={handleCreateFreeWatchPartyRoom}
        onCreateCustomRoom={handleCreateCustomWatchPartyRoom}
        onEnterCreatedRoom={handleEnterCreatedWatchPartyRoom}
        onRequestJoinRoom={handleRequestJoinWatchLobby}
        onOpenCoinStore={() => {
          setWatchPartyModalOpen(false);
          setCoinStoreOpen(true);
        }}
        onNotify={handleNotifyWatchParty}
        onClose={() => {
          setWatchPartyModalOpen(false);
          setWatchPartyModalInitialRoom(null);
        }}
      />

      {/* Watch Party Entry Gate Modal (Option A: 2,000 Coins · Option B: 10s Anti-Cheat Ad -> Enters Lobby + Opens Coin Store) */}
      <WatchPartyEntryAdModal
        open={
          Boolean(pendingWatchPartyGate) &&
          !coinStoreOpen &&
          !sponsorOffer &&
          !boostAdModalOpen
        }
        roomCode={pendingWatchPartyGate?.room.roomCode || pendingWatchPartyGate?.room.roomId}
        roomTitle={
          pendingWatchPartyGate?.room.title || pendingWatchPartyGate?.room.episodeTitle
        }
        sponsorUrl={appConfig.sponsorAdUrl}
        playerCoins={currentPlayer.coins}
        entryCoinCost={WATCH_PARTY_ENTRY_COIN_COST}
        onComplete={async () => {
          const gate = pendingWatchPartyGate;
          if (!gate) return;
          const cleanId = normalizeRoomCode(gate.room.roomId);
          if (typeof window !== 'undefined') {
            try {
              sessionStorage.setItem('dw_guest_unlocked_' + gate.room.roomId, 'true');
              sessionStorage.setItem('dw_guest_unlocked_' + cleanId, 'true');
            } catch {}
          }
          await handleUnlockWatchPartyWithAd(gate.room);
          setPendingWatchPartyGate(null);
          enterWatchPartyRoomImmediate(gate.room, gate.role);
        }}
        onEnterWithCoins={async () => {
          const gate = pendingWatchPartyGate;
          if (!gate) return false;
          const paid = await handleUnlockWatchPartyWithCoins(gate.room);
          if (!paid) return false;
          const cleanId = normalizeRoomCode(gate.room.roomId);
          if (typeof window !== 'undefined') {
            try {
              sessionStorage.setItem('dw_guest_unlocked_' + gate.room.roomId, 'true');
              sessionStorage.setItem('dw_guest_unlocked_' + cleanId, 'true');
            } catch {}
          }
          setCoinStoreOpen(false);
          setPendingWatchPartyGate(null);
          enterWatchPartyRoomImmediate(gate.room, gate.role);
          showToast(
            `Watch Room Unlocked! (-${WATCH_PARTY_ENTRY_COIN_COST.toLocaleString()} Coins)`,
            undefined,
            'gold',
            undefined,
            2600
          );
          return true;
        }}
        onOpenCoinStore={() => setCoinStoreOpen(true)}
        onEarlyExit={(msg) => showToast(msg, undefined, 'error', undefined, 3000)}
        onCancel={() => {
          setPendingWatchPartyGate(null);
          void clearActiveWatchPartySessionState();
          if (typeof window !== 'undefined') {
            try {
              if (window.location.search.includes('room=')) {
                window.history.replaceState(null, '', window.location.pathname || '/');
              }
            } catch {}
          }
        }}
      />

      {/* Full-Screen Terms & Privacy Page (Virtual Coins Disclaimer, Privacy Policy & Terms of Service) */}
      {legalModalOpen && (
        <div
          className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
          role="dialog"
          aria-modal="true"
          aria-label="Terms and Privacy"
        >
          <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#2E0D17] border border-[#5C1D2E]/50 flex items-center justify-center text-[#FDA4AF] shrink-0">
                <ScrollText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-display font-bold text-white leading-tight truncate">
                  Terms &amp; Privacy
                </h2>
                <p className="text-[11px] text-zinc-400 truncate">
                  Virtual coins disclaimer, Privacy Policy &amp; Terms of Service
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLegalModalOpen(false)}
              aria-label="Close Terms and Privacy"
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </header>

          <div className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 pb-10 space-y-4">
            {/* Virtual Coins Disclaimer */}
            <section className="rounded-2xl bg-[#2E0D17] border border-[#E11D48]/45 p-4 space-y-1.5">
              <h3 className="text-sm font-display font-bold text-white">
                Virtual Coins Disclaimer
              </h3>
              <p className="text-xs sm:text-sm text-[#FDA4AF] leading-relaxed">
                Coins on {BRAND_NAME} are strictly <strong>virtual in-app entertainment points with zero real-money cash value</strong>. They cannot be withdrawn, sold, or exchanged for currency.
              </p>
            </section>

            {/* Privacy Policy */}
            <section className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 p-5 space-y-3.5 text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              <div className="flex items-center gap-2 pb-2 border-b border-[#5C1D2E]/40">
                <ShieldCheck className="w-4 h-4 text-[#E11D48] shrink-0" />
                <h3 className="text-sm sm:text-base font-display font-bold text-white">
                  Privacy Policy
                </h3>
              </div>

              <div className="space-y-1">
                <h4 className="font-semibold text-[#FDA4AF]">1. Player Tracking ID &amp; Data Storage</h4>
                <p>
                  {BRAND_NAME} assigns a permanent Player Tracking ID (<code className="text-[#FDA4AF]">{playerTrackingId}</code>) to save your progress, coin balance, check-in streaks, and watchlist locally and in our cloud database across sessions. Optional feedback, series requests, and support messages are used solely to process your request.
                </p>
              </div>

              <div className="space-y-1">
                <h4 className="font-semibold text-[#FDA4AF]">2. Third-Party Ads, Offerwalls &amp; Affiliates</h4>
                <p>
                  Some external sponsor offers and partner placements on {BRAND_NAME} are referral or affiliate links. Partner sites operate under their own privacy policies and cookie practices.
                </p>
              </div>

              <div className="space-y-1">
                <h4 className="font-semibold text-[#FDA4AF]">3. Catalog Metadata Attribution</h4>
                <p>
                  Show metadata, synopses, cover artwork, and official trailer references are provided by <strong className="text-white">TVMaze</strong> and <strong className="text-white">Jikan (MyAnimeList)</strong> public APIs. All trademarks and artwork belong to their respective owners.
                </p>
              </div>

              <div className="space-y-2 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-[#FDA4AF] text-xs sm:text-sm">
                      4. Anonymous Traffic Analytics &amp; Privacy Choice
                    </h4>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">
                      Privacy-conscious, non-PII session identifiers (no email, phone, or IP stored) and honors Do Not Track settings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextOptOut = !analyticsOptOutState;
                      setAnalyticsOptedOut(nextOptOut);
                      setAnalyticsOptOutState(nextOptOut);
                      if (!nextOptOut) {
                        initAnalyticsVisit(isRegisteredVisitor);
                      }
                    }}
                    className={`min-h-[34px] px-3 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer transition ${
                      analyticsOptOutState
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#2E0D17] border-[#5C1D2E]/50 text-zinc-200 hover:border-[#E11D48]/60'
                    }`}
                  >
                    {analyticsOptOutState ? 'Analytics Opted Out' : 'Opt Out'}
                  </button>
                </div>
              </div>
            </section>

            {/* Terms of Service */}
            <section className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 p-5 space-y-3.5 text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              <div className="flex items-center gap-2 pb-2 border-b border-[#5C1D2E]/40">
                <FileText className="w-4 h-4 text-[#E11D48] shrink-0" />
                <h3 className="text-sm sm:text-base font-display font-bold text-white">
                  Terms of Service
                </h3>
              </div>

              <div className="space-y-1">
                <h4 className="font-semibold text-[#FDA4AF]">1. Virtual Entertainment Platform</h4>
                <p>
                  By using {BRAND_NAME}, you agree that all coins, spins, mystery boxes, and leaderboard rankings are for entertainment purposes only and carry zero monetary value.
                </p>
              </div>

              <div className="space-y-1">
                <h4 className="font-semibold text-[#FDA4AF]">2. Eligibility &amp; Fair Play</h4>
                <p>
                  One account per player. Automated bots, scripts, VPN/proxy abuse, emulator farming, or exploiting verification timers may result in coin adjustments or disqualification.
                </p>
              </div>

              <div className="space-y-1">
                <h4 className="font-semibold text-[#FDA4AF]">3. Service Changes &amp; Contact</h4>
                <p>
                  Episode catalogs, reward values, and partner offers may change at any time. For privacy or legal questions, email <span className="text-white font-medium">gerinaicker04@gmail.com</span> or message VIP Support chat.
                </p>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Full-Screen How It Works / VIP Rules */}
      {howItWorksOpen && (
        <div
          className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
          role="dialog"
          aria-modal="true"
          aria-label="How It Works and VIP Rules"
        >
          <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#2E0D17] border border-[#5C1D2E]/50 flex items-center justify-center text-[#FDA4AF] shrink-0">
                <HelpCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-display font-bold text-white leading-tight truncate">
                  How It Works &amp; VIP Rules
                </h2>
                <p className="text-[11px] text-zinc-400 truncate">
                  Earning coins, daily rewards &amp; fair play guide
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHowItWorksOpen(false)}
              aria-label="Close How It Works and VIP Rules"
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </header>

          <div className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 space-y-4">
            <div className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 p-5 space-y-4 text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              <section className="space-y-1">
                <h3 className="font-semibold text-[#FDA4AF]">1. Watch &amp; Earn Virtual Coins</h3>
                <p>
                  Watch short dramas on Home or For You to fill your Coin Pot and earn bonus coins.
                  Coins are virtual in-app entertainment points used to unlock episodes, boost
                  activity, and climb the weekly tournament leaderboard.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="font-semibold text-[#FDA4AF]">2. Daily Spin Wheel &amp; Free Mystery Vault</h3>
                <p>
                  Open the menu (⋮) anytime to spin the Daily Lucky Wheel or open glowing gift
                  boxes in the Secret Mystery Vault for extra coin rewards.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="font-semibold text-[#FDA4AF]">3. Watch Party &amp; VIP Lobby Rules</h3>
                <p>
                  Tap the Watch Party card on the homepage to join live synced rooms or host
                  your own private ($2.99) or public ($4.99) room via PayPal. Valid VIP bypass
                  codes unlock instant room creation without a fee.
                </p>
              </section>

              <section className="space-y-1">
                <h3 className="font-semibold text-[#FDA4AF]">4. Fair Play &amp; Safety</h3>
                <p>
                  One account per player. Automated bots, VPN abuse, or exploits will reset
                  tournament progress. Need help? Tap the floating AI Assistant sparkle button
                  anytime for VIP Support.
                </p>
              </section>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleReplayWalkthrough}
                className="min-h-[40px] px-4 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-[#FDA4AF] font-semibold text-xs sm:text-sm cursor-pointer transition"
              >
                Start Quick Tour
              </button>
              <button
                type="button"
                onClick={() => setHowItWorksOpen(false)}
                className="min-h-[40px] px-5 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white font-bold text-xs sm:text-sm cursor-pointer hover:brightness-105 transition"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Settings & Account View (WhatsApp-Style Profile Editor + Install App) */}
      <MeSettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        trackingId={playerTrackingId}
        playerName={currentPlayer.username}
        onUpdatePlayerName={handleUpdatePlayerName}
        onProfileUpdated={() => setProfileVersion((v) => v + 1)}
        seriesRequestBonusClaimed={Boolean(
          boostState.seriesRequestBonusClaimed ||
            boostState.claimedTasks?.series_request ||
            privateProfile.claimedTasks?.series_request
        )}
        onSeriesRequestReward={handleSeriesRequestReward}
      />

      {/* Install App / Add to Home Screen Modal (iOS & Android) */}
      <InstallAppModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
      />

      {/* Full-Screen Arcade Games View (Opened via 3-dot menu) */}
      {arcadeGamesModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Arcade Games"
          className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
        >
          <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E11D48] to-[#FF6B00] text-white flex items-center justify-center shrink-0">
                <Gamepad2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-display font-bold text-white leading-tight truncate">
                  Arcade Games
                </h2>
                <p className="text-[11px] text-[#FDA4AF]/80 truncate">
                  Play mini-games to earn extra coins
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setArcadeGamesModalOpen(false)}
              aria-label="Close Arcade Games"
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </header>
          <div className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 pb-10">
            <MemoryArcadeSection
              dailyGameCoins={boostState.dailyGameCoins}
              arcadeLastWinAt={boostState.arcadeLastWinAt}
              onClaimArcadeWin={handleClaimArcadeWin}
            />
          </div>
        </div>
      )}

      {/* Full-Screen Creator Partner Portal View (Opened via 3-dot menu) */}
      {creatorPortalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Creator Partner Portal"
          className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
        >
          <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#2E0D17] border border-[#5C1D2E]/50 flex items-center justify-center text-[#FDA4AF] shrink-0">
                <Clapperboard className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-display font-bold text-white leading-tight truncate">
                  Creator Portal
                </h2>
                <p className="text-[11px] text-[#FDA4AF]/80 truncate">
                  Submit your original series to get featured on {BRAND_NAME}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCreatorPortalOpen(false)}
              aria-label="Close Creator Portal"
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </header>
          <div className="flex-1 w-full max-w-2xl mx-auto px-4 py-5 pb-10">
            <CreatorSubmissionForm />
          </div>
        </div>
      )}

      {/* Full-Screen Leaderboard View (Opened via 3-dot menu) */}
      {leaderboardModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Player Leaderboard"
          className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
        >
          <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E11D48] to-[#FF6B00] text-white flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-display font-bold text-white leading-tight truncate">
                  Leaderboard
                </h2>
                <p className="text-[11px] text-[#FDA4AF]/80 truncate">
                  Live weekly player rankings &amp; prize pool
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLeaderboardModalOpen(false)}
              aria-label="Close Leaderboard"
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition shrink-0"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </header>
          <div className="flex-1 w-full max-w-3xl mx-auto px-4 py-5 pb-10">
            <LeaderboardTab
              players={leaderboard}
              currentUserId={currentPlayer.uid}
              poolPrizeZar={appConfig.poolPrizeZar}
              rolloverAmountZar={appConfig.rolloverAmountZar || 0}
              lastPoolWinnerSummary={appConfig.lastPoolWinnerSummary || ''}
              qualifiedCount={qualifiedCount}
              qualificationThreshold={qualificationThreshold}
              streakActivityDates={privateProfile.streakActivityDates || []}
              transactions={transactions}
              currentUserAvatar={readProfileAvatarForLeaderboard(playerTrackingId)}
              onSundayZeroTick={handleSundayZeroTick}
            />
          </div>
        </div>
      )}
      {/* Discover Approved Creators Directory Modal */}
      <DiscoverCreatorsModal
        open={discoverCreatorsOpen}
        creators={approvedCreators}
        followedCreatorIds={followedCreatorIds}
        followPendingId={followPendingCreatorId}
        liveShows={liveShows}
        episodes={episodes}
        cloudSeries={cloudSeries}
        onClose={() => setDiscoverCreatorsOpen(false)}
        onSelectCreator={(creator) => {
          setDiscoverCreatorsOpen(false);
          setSelectedCreatorProfile(creator);
        }}
        onToggleFollow={handleToggleFollowCreator}
      />

      {/* Public Creator Profile & Video Library Modal */}
      <CreatorProfileModal
        creator={liveSelectedCreator}
        open={Boolean(liveSelectedCreator)}
        isFollowing={Boolean(
          liveSelectedCreator && followedCreatorIds.includes(liveSelectedCreator.creatorId)
        )}
        isFollowPending={Boolean(
          liveSelectedCreator && followPendingCreatorId === liveSelectedCreator.creatorId
        )}
        liveShows={liveShows}
        episodes={episodes}
        cloudSeries={cloudSeries}
        onClose={() => setSelectedCreatorProfile(null)}
        onToggleFollow={handleToggleFollowCreator}
        onSelectShow={(show) => {
          setSelectedCreatorProfile(null);
          setDiscoverCreatorsOpen(false);
          setActiveTab('watch');
          const leadEp = show.episodes?.[0] || buildModernPlayerEpisode(show);
          setExternalWatchEpisode({ ...leadEp });
        }}
        onWatchEpisode={(ep) => {
          setSelectedCreatorProfile(null);
          setDiscoverCreatorsOpen(false);
          setActiveTab('watch');
          setExternalWatchEpisode({ ...ep });
        }}
      />

      {/* 4-Step First-Time User Spotlight Walkthrough */}
      <SpotlightWalkthrough
        open={walkthroughOpen}
        onClose={() => setWalkthroughOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CatalogProvider>
        <DramaWinApp />
      </CatalogProvider>
    </ErrorBoundary>
  );
}
