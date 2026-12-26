import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Lock,
  LogOut,
  Link2,
  Film,
  Trash2,
  Plus,
  Coins,
  Check,
  Pencil,
  Code2,
  Gift,
  Trophy,
  RotateCcw,
  Upload,
  FolderPlus,
  Image as ImageIcon,
  Video,
  ArrowUp,
  ArrowDown,
  Table2,
  Mail,
  AlertTriangle,
  Ticket,
  Copy,
  Sparkles,
  Tv,
  Power,
  Loader2,
  Users,
  BarChart3,
  MessageCircle,
} from 'lucide-react';
import { AdminTrafficInsightsPanel } from './AdminTrafficInsightsPanel';
import {
  getStoredPromoCodes,
  savePromoCode,
  deletePromoCode,
  generateRandomPromoCode,
  PromoCodeItem,
} from '../utils/promoCodes';
import {
  ADMIN_NOTIFICATION_EMAIL,
  ADMIN_PASSCODE,
  BRAND_NAME,
  DAILYMOTION_PLAYER_ID,
  DEFAULT_LIVE_TICKER_NAMES,
  DEFAULT_POOL_PRIZE_ZAR,
  DEFAULT_REAL_AD_SCRIPT,
  DEFAULT_TIKTOK_HANDLE,
  DEFAULT_VIDEO_START_SECONDS,
  DEFAULT_WHATSAPP_CHANNEL_URL,
  DRAMA_CATEGORIES,
  MYSTERY_CYCLE_BOXES,
  describeVideoSourceLabel,
  extractYouTubeId,
  extractYouTubePlaylistId,
  getCanonicalVideoKey,
  getCreatorInitials,
  getEpisodeSeriesId,
  getYouTubeFallbackThumbnailUrl,
  getYouTubeThumbnailUrl,
  inferEpisodeCategory,
  normalizeCreatorHandle,
  normalizeEpisodeStartSeconds,
  resolveVideoSource,
  resolveYouTubeAutoPosterUrl,
  sanitizeMediaUrl,
  sanitizePosterUrl,
  sanitizeTiktokHandle,
  sanitizeWhatsappChannelUrl,
  toSeriesId,
} from '../constants';
import {
  AppConfig,
  CreatorProfile,
  DramaEpisode,
  DramaSeries,
  LeaderboardPlayer,
  MysteryWinnerRecord,
  PrizeWinRecord,
} from '../types';
import { signInAnonymously } from 'firebase/auth';
import { auth } from '../firebase';
import {
  deleteCreatorProfile,
  ensureAdminFirebaseSession,
  subscribeAllCreatorsForAdmin,
  upsertCreatorProfile,
} from '../services/dramawinService';
import {
  AdminPromoCodeRecord,
  createVipWatchPromoCodeInFirestore,
  deleteVipWatchPromoCodeInFirestore,
  generateRandomVipWatchCode,
  normalizeVipWatchPromoCode,
  subscribePromoCodesInFirestore,
  toggleVipWatchPromoCodeActiveInFirestore,
} from '../services/watchPartyService';
import { resolveEpisodeCover } from '../utils/localState';
import { useResolvedMediaUrl } from '../utils/mediaStore';

export interface AdminEpisodeFormInput {
  title: string;
  series: string;
  seriesId?: string;
  category?: string;
  episodeLabel: string;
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
  isLobbyMovie?: boolean;
}

interface AdminBoardPageProps {
  unlocked: boolean;
  firebaseUserEmail?: string | null;
  appConfig: AppConfig;
  sections: string[];
  cloudSeries?: DramaSeries[];
  episodes: DramaEpisode[];
  players: LeaderboardPlayer[];
  mysteryWinners: MysteryWinnerRecord[];
  prizeWins?: PrizeWinRecord[];
  onBackToApp: () => void;
  onUnlock: (passcode: string) => Promise<void>;
  onConnectFirebaseAdmin?: () => Promise<void>;
  onLockAdmin: () => void;
  onCreateSection: (name: string) => void | Promise<void>;
  onRenameSection: (oldName: string, newName: string) => Promise<void>;
  onDeleteSection: (name: string, removeEpisodes?: boolean) => Promise<void>;
  onUpdateSponsorUrl: (newUrl: string) => Promise<void>;
  onUpdateWhatsappChannelUrl: (newUrl: string) => Promise<void>;
  onUpdateTiktokHandle: (newHandle: string) => Promise<void>;
  onUpdateEmbeddedAdHtml: (html: string) => Promise<void>;
  onUpdateLiveTicker: (enabled: boolean, names: string[]) => Promise<void>;
  onUpdateMysteryAndRollover: (updates: {
    r5WinnerUsername?: string;
    nextPickWinsR5?: boolean;
    poolPrizeZar: number;
    rolloverAmountZar: number;
    lastPoolWinnerSummary?: string;
    lastWinnerUids?: string[];
  }) => Promise<void>;
  onTriggerSundayRollover: () => Promise<{
    outcome: 'distributed' | 'rolled_over';
    summary: string;
    nextPoolZar: number;
    playersReset: number;
  }>;
  onAddEpisode: (input: AdminEpisodeFormInput & { sortOrder: number }) => Promise<void>;
  onUpdateEpisode: (episodeId: string, input: AdminEpisodeFormInput) => Promise<void>;
  onDeleteEpisode: (episodeId: string) => Promise<void>;
  onReorderSeries: (orderedSeriesNames: string[]) => Promise<void>;
  onUpdateSeriesPoster?: (
    seriesName: string,
    posterUrl: string,
    category?: string,
    synopsis?: string,
    creatorHandle?: string,
    creatorId?: string,
    creatorName?: string
  ) => Promise<void>;
  onRestoreDefaultEpisodes: () => Promise<void>;
  onAdjustPlayerCoins: (
    player: LeaderboardPlayer,
    newCoins: number,
    newWeeklyCoins: number
  ) => Promise<void>;
  onResetHumanCheck?: () => void;
}

const ResolvedThumb: React.FC<{ src: string; alt: string; className?: string }> = ({
  src,
  alt,
  className = 'w-full h-full object-cover object-top',
}) => {
  const cleanSrc = sanitizePosterUrl(src);
  const resolved = useResolvedMediaUrl(cleanSrc);
  const fallbackHq = sanitizePosterUrl(getYouTubeFallbackThumbnailUrl(cleanSrc) || '');
  const [useFallback, setUseFallback] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUseFallback(false);
    setFailed(false);
  }, [cleanSrc, resolved, fallbackHq]);

  const activeSrc = useFallback && fallbackHq ? fallbackHq : resolved || fallbackHq;

  if (!activeSrc || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#0D0B0E] text-[#94A3B8] gap-1 p-1.5 text-center">
        <ImageIcon className="w-4 h-4 text-[#E11D48]/50" />
        <span className="text-[9px] leading-tight">No Poster</span>
      </div>
    );
  }
  return (
    <img
      key={activeSrc}
      src={activeSrc}
      alt=""
      referrerPolicy="no-referrer"
      onLoad={(e) => {
        if (
          activeSrc.includes('/maxresdefault.jpg') &&
          e.currentTarget.naturalWidth > 0 &&
          e.currentTarget.naturalWidth <= 120
        ) {
          if (!useFallback && fallbackHq && activeSrc !== fallbackHq) {
            setUseFallback(true);
          } else {
            setFailed(true);
          }
        }
      }}
      onError={() => {
        if (!useFallback && fallbackHq && activeSrc !== fallbackHq) {
          setUseFallback(true);
        } else {
          setFailed(true);
        }
      }}
      className={className}
    />
  );
};

const AdminVideoPreview: React.FC<{ videoUrl: string; title: string }> = ({
  videoUrl,
  title,
}) => {
  const raw = sanitizeMediaUrl(videoUrl.trim());
  const source = resolveVideoSource(raw, { autoplay: false, muted: false });
  const resolvedDirect = useResolvedMediaUrl(source.kind === 'direct' ? source.url : '');
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [resolvedDirect, source.url]);

  if (source.kind === 'dailymotion' && source.dailymotionId) {
    return (
      <iframe
        key={`dm-admin-preview-${source.dailymotionId}`}
        src={`https://geo.dailymotion.com/player/${DAILYMOTION_PLAYER_ID}.html?video=${encodeURIComponent(source.dailymotionId)}`}
        title={title || 'Video Preview'}
        referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
        className="w-full h-full border-0 block bg-[#0D0B0E] transform-gpu"
      />
    );
  }

  if (
    source.kind === 'youtube' ||
    source.kind === 'dailymotion' ||
    source.kind === 'vimeo' ||
    source.kind === 'iframe'
  ) {
    return (
      <iframe
        key={`embed-preview-${source.url}`}
        src={source.url}
        title={title || 'Video Preview'}
        referrerPolicy="strict-origin-when-cross-origin"
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
        className="w-full h-full border-0 block bg-[#0D0B0E] transform-gpu"
      />
    );
  }

  if (source.kind === 'direct' && resolvedDirect && !hasError) {
    return (
      <video
        key={`vid-preview-${resolvedDirect.trim()}`}
        src={resolvedDirect.trim()}
        controls
        playsInline
        preload="auto"
        {...({ referrerPolicy: 'no-referrer' } as React.VideoHTMLAttributes<HTMLVideoElement>)}
        onError={(e) => {
          if (e.currentTarget.error?.code === 1) return;
          setHasError(true);
        }}
        className="w-full h-full object-contain bg-[#0D0B0E] transform-gpu"
      />
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#08080B] text-[#94A3B8] gap-1.5 p-3 text-center">
      <Video className="w-6 h-6 text-[#E11D48]/50" />
      <span className="text-[11px]">
        {hasError
          ? 'Video preview failed to load — verify the stream URL or CORS headers.'
          : 'Paste a YouTube, Dailymotion (dai.ly), Vimeo, Internet Archive, MP4 / M3U8, or Bunny Stream URL'}
      </span>
    </div>
  );
};

const NEW_SERIES_OPTION = '__NEW_SERIES__';

function computeNextEpisodeNumber(seriesEpisodes: DramaEpisode[]): number {
  let maxNum = 0;
  for (const ep of seriesEpisodes) {
    const labelMatch = (ep.episodeLabel || '').match(/(\d+)/);
    if (labelMatch) {
      const parsed = Number(labelMatch[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return Math.max(seriesEpisodes.length + 1, maxNum + 1, 1);
}

function formatEpisodeLabel(num: number): string {
  return `EP ${String(Math.max(1, Math.round(num))).padStart(2, '0')}`;
}

export const AdminBoardPage: React.FC<AdminBoardPageProps> = ({
  unlocked,
  firebaseUserEmail = null,
  appConfig,
  sections,
  cloudSeries = [],
  episodes,
  players,
  mysteryWinners,
  prizeWins = [],
  onBackToApp,
  onUnlock,
  onConnectFirebaseAdmin,
  onLockAdmin,
  onCreateSection,
  onRenameSection,
  onDeleteSection,
  onUpdateSponsorUrl,
  onUpdateWhatsappChannelUrl,
  onUpdateTiktokHandle,
  onUpdateEmbeddedAdHtml,
  onUpdateLiveTicker,
  onUpdateMysteryAndRollover,
  onTriggerSundayRollover,
  onAddEpisode,
  onUpdateEpisode,
  onDeleteEpisode,
  onReorderSeries,
  onUpdateSeriesPoster,
  onRestoreDefaultEpisodes,
  onAdjustPlayerCoins,
  onResetHumanCheck,
}) => {
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [connectingFirebase, setConnectingFirebase] = useState(false);
  const [adminViewMode, setAdminViewMode] = useState<'all' | 'analytics' | 'studio'>('all');

  const [newSectionInput, setNewSectionInput] = useState('');
  const [renamingSection, setRenamingSection] = useState<string | null>(null);
  const [renameSectionValue, setRenameSectionValue] = useState('');
  const [confirmDeleteSection, setConfirmDeleteSection] = useState<string | null>(null);
  const [previewPublishedId, setPreviewPublishedId] = useState<string | null>(null);
  const [optimisticSections, setOptimisticSections] = useState<string[]>([]);

  const [sponsorUrlInput, setSponsorUrlInput] = useState(appConfig.sponsorAdUrl);
  const [savingUrl, setSavingUrl] = useState(false);

  const [whatsappChannelUrlInput, setWhatsappChannelUrlInput] = useState(() =>
    sanitizeWhatsappChannelUrl(appConfig.whatsappChannelUrl)
  );
  const [savingWhatsappUrl, setSavingWhatsappUrl] = useState(false);

  const [tiktokHandleInput, setTiktokHandleInput] = useState(() =>
    sanitizeTiktokHandle(appConfig.tiktokHandle)
  );
  const [savingTiktokHandle, setSavingTiktokHandle] = useState(false);

  const [embeddedAdInput, setEmbeddedAdInput] = useState(appConfig.embeddedAdHtml || '');
  const [savingEmbed, setSavingEmbed] = useState(false);

  const [poolPrizeInput, setPoolPrizeInput] = useState(String(appConfig.poolPrizeZar ?? 50));
  const [rolloverInput, setRolloverInput] = useState(
    String(appConfig.rolloverAmountZar ?? 0)
  );
  const [savingVaultConfig, setSavingVaultConfig] = useState(false);

  const [tickerEnabledInput, setTickerEnabledInput] = useState(
    appConfig.liveTickerEnabled !== false
  );
  const [tickerNamesInput, setTickerNamesInput] = useState(
    (appConfig.liveTickerNames && appConfig.liveTickerNames.length > 0
      ? appConfig.liveTickerNames
      : DEFAULT_LIVE_TICKER_NAMES
    ).join(', ')
  );
  const [savingTicker, setSavingTicker] = useState(false);

  const [promoCodesList, setPromoCodesList] = useState<PromoCodeItem[]>(() => getStoredPromoCodes());
  const [newPromoCodeName, setNewPromoCodeName] = useState('');
  const [newPromoCoins, setNewPromoCoins] = useState('1000');
  const [copiedPromoName, setCopiedPromoName] = useState<string | null>(null);

  const handleCreatePromoCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newPromoCodeName.trim().toUpperCase();
    const parsedCoins = Math.max(50, Number(newPromoCoins) || 1000);
    if (!cleanName) {
      showAdminToast('Please enter a valid promo code name.');
      return;
    }
    const updated = savePromoCode(cleanName, parsedCoins);
    setPromoCodesList(updated);
    setNewPromoCodeName('');
    showAdminToast(`Promo code "${cleanName}" (+${parsedCoins.toLocaleString()} Coins) created successfully!`);
  };

  const handleCopyPromoShareText = (item: PromoCodeItem) => {
    const text = `Use promo code ${item.code} on DramaWin to claim +${item.coins.toLocaleString()} Free Coins! 🎬`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
    } else {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedPromoName(item.code);
    showAdminToast(`Copied share message for "${item.code}"!`);
    window.setTimeout(() => setCopiedPromoName(null), 2000);
  };

  const handleDeletePromoCode = (code: string) => {
    const updated = deletePromoCode(code);
    setPromoCodesList(updated);
    showAdminToast(`Promo code "${code}" expired/deleted.`);
  };

  const [vipWatchCodes, setVipWatchCodes] = useState<AdminPromoCodeRecord[]>([]);
  const [vipWatchCodesLoading, setVipWatchCodesLoading] = useState(false);
  const [vipWatchCodeInput, setVipWatchCodeInput] = useState('');
  const [vipWatchMaxUsesInput, setVipWatchMaxUsesInput] = useState('1');
  const [vipWatchNoteInput, setVipWatchNoteInput] = useState('');
  const [savingVipWatchCode, setSavingVipWatchCode] = useState(false);
  const [togglingVipCodeId, setTogglingVipCodeId] = useState<string | null>(null);
  const [deletingVipCodeId, setDeletingVipCodeId] = useState<string | null>(null);
  const [copiedVipWatchCode, setCopiedVipWatchCode] = useState<string | null>(null);
  const [vipWatchCodeError, setVipWatchCodeError] = useState<string | null>(null);

  const handleGenerateVipWatchCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeVipWatchPromoCode(vipWatchCodeInput);
    if (cleanCode.length < 3) {
      setVipWatchCodeError('Enter a VIP code (at least 3 characters) or tap Random.');
      return;
    }
    const maxUses = Math.max(
      1,
      Math.min(100000, Math.floor(Number(vipWatchMaxUsesInput) || 1))
    );
    setSavingVipWatchCode(true);
    setVipWatchCodeError(null);
    try {
      await ensureAdminFirebaseSession(ADMIN_PASSCODE);
      await createVipWatchPromoCodeInFirestore({
        code: cleanCode,
        maxUses,
        note: vipWatchNoteInput,
      });
      setVipWatchCodeInput('');
      setVipWatchMaxUsesInput('1');
      setVipWatchNoteInput('');
      showAdminToast(`VIP Watch Room code "${cleanCode}" (${maxUses} uses) saved!`);
    } catch (err) {
      setVipWatchCodeError(
        err instanceof Error ? err.message : 'Unable to save VIP Watch Room code.'
      );
    } finally {
      setSavingVipWatchCode(false);
    }
  };

  const handleToggleVipWatchCodeActive = async (item: AdminPromoCodeRecord) => {
    setTogglingVipCodeId(item.code);
    setVipWatchCodeError(null);
    try {
      await ensureAdminFirebaseSession(ADMIN_PASSCODE);
      await toggleVipWatchPromoCodeActiveInFirestore(item.code, !item.active);
      showAdminToast(
        `VIP code "${item.code}" ${!item.active ? 'activated' : 'disabled'}.`
      );
    } catch (err) {
      setVipWatchCodeError(
        err instanceof Error ? err.message : 'Unable to update VIP Watch Room code.'
      );
    } finally {
      setTogglingVipCodeId(null);
    }
  };

  const handleDeleteVipWatchCode = async (item: AdminPromoCodeRecord) => {
    setDeletingVipCodeId(item.code);
    setVipWatchCodeError(null);
    try {
      await ensureAdminFirebaseSession(ADMIN_PASSCODE);
      await deleteVipWatchPromoCodeInFirestore(item.code);
      showAdminToast(`Deleted VIP code "${item.code}".`);
    } catch (err) {
      setVipWatchCodeError(
        err instanceof Error ? err.message : 'Unable to delete VIP Watch Room code.'
      );
    } finally {
      setDeletingVipCodeId(null);
    }
  };

  const handleCopyVipWatchCode = (code: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code);
    } else {
      const el = document.createElement('textarea');
      el.value = code;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedVipWatchCode(code);
    showAdminToast(`Copied VIP Watch Room code "${code}"!`);
    window.setTimeout(() => setCopiedVipWatchCode(null), 2000);
  };

  const existingSeriesCatalog = useMemo(() => {
    const orderedNames: string[] = [];
    const seenIds = new Map<string, string>();

    const registerName = (rawName: string) => {
      const trimmed = rawName.trim();
      if (!trimmed) return;
      const sId = toSeriesId(trimmed);
      if (!seenIds.has(sId)) {
        seenIds.set(sId, trimmed);
        orderedNames.push(trimmed);
      }
    };

    sections.forEach(registerName);
    optimisticSections.forEach(registerName);
    episodes.forEach((ep) => {
      if (ep.series?.trim()) registerName(ep.series);
    });

    return orderedNames.map((seriesName) => {
      const sId = toSeriesId(seriesName);
      const seriesEps = episodes
        .filter((ep) => getEpisodeSeriesId(ep) === sId)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      const lead = seriesEps[0] || null;
      const category = lead
        ? inferEpisodeCategory(seriesName, lead.title, lead.category)
        : inferEpisodeCategory(seriesName);
      const nextNum = computeNextEpisodeNumber(seriesEps);
      const cloudSeriesMatch = cloudSeries.find(
        (s) => s.seriesId === sId || s.title === seriesName
      );
      const creatorHandle =
        normalizeCreatorHandle(cloudSeriesMatch?.creatorHandle) ||
        normalizeCreatorHandle(lead?.creatorHandle) ||
        '';
      const creatorId = (cloudSeriesMatch?.creatorId || lead?.creatorId || '').trim();
      const creatorName = (cloudSeriesMatch?.creatorName || lead?.creatorName || '').trim();
      return {
        seriesId: sId,
        seriesName,
        episodes: seriesEps,
        episodeCount: seriesEps.length,
        category,
        creatorHandle,
        creatorId,
        creatorName,
        nextEpNumber: nextNum,
        nextEpLabel: formatEpisodeLabel(nextNum),
      };
    });
  }, [sections, optimisticSections, episodes, cloudSeries]);

  const existingSeriesList = useMemo(
    () => existingSeriesCatalog.map((item) => item.seriesName),
    [existingSeriesCatalog]
  );

  const [editingEpisodeId, setEditingEpisodeId] = useState<string | null>(null);
  const [adminContentType, setAdminContentType] = useState<'series' | 'lobby_movie'>('series');
  const [epVideoUrl, setEpVideoUrl] = useState('');
  const [epCoverUrl, setEpCoverUrl] = useState('');
  const [epTitle, setEpTitle] = useState('');
  const [seriesSelect, setSeriesSelect] = useState<string>(
    existingSeriesList[0] || NEW_SERIES_OPTION
  );
  const [customSeriesName, setCustomSeriesName] = useState('');
  const [epCategory, setEpCategory] = useState<string>(() =>
    existingSeriesCatalog[0]?.category || 'Drama'
  );
  const [epCategoryManual, setEpCategoryManual] = useState(false);
  const [epLabel, setEpLabel] = useState(() =>
    existingSeriesCatalog[0]?.nextEpLabel || 'EP 01'
  );
  const [epDuration, setEpDuration] = useState('Watch 30s+');
  const [epReward, setEpReward] = useState('150');
  const [epStartTime, setEpStartTime] = useState(String(DEFAULT_VIDEO_START_SECONDS));
  const [epSynopsis, setEpSynopsis] = useState('');
  const [epCreatorHandle, setEpCreatorHandle] = useState(
    () => existingSeriesCatalog[0]?.creatorHandle || ''
  );
  const [epCreatorId, setEpCreatorId] = useState(
    () => existingSeriesCatalog[0]?.creatorId || ''
  );
  const [epCreatorName, setEpCreatorName] = useState(
    () => existingSeriesCatalog[0]?.creatorName || ''
  );
  const [epSponsorUrl, setEpSponsorUrl] = useState('');
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [savingEp, setSavingEp] = useState(false);
  const [restoringDefaults, setRestoringDefaults] = useState(false);
  const [deletingEpisodeId, setDeletingEpisodeId] = useState<string | null>(null);
  const [deletingSectionName, setDeletingSectionName] = useState<string | null>(null);

  const [playerSearch, setPlayerSearch] = useState('');
  const [editingCoins, setEditingCoins] = useState<
    Record<string, { coins: string; weekly: string }>
  >({});
  const [savingPlayerId, setSavingPlayerId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [floatingToast, setFloatingToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showAdminToast = (message: string) => {
    setStatusMessage(message);
    setFloatingToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setFloatingToast(null);
    }, 3200);
  };

  // Creator Profiles & Featured Directory Manager
  const [creatorsList, setCreatorsList] = useState<CreatorProfile[]>([]);
  const [creatorsLoading, setCreatorsLoading] = useState(false);
  const [creatorError, setCreatorError] = useState<string | null>(null);
  const [editingCreatorId, setEditingCreatorId] = useState<string | null>(null);
  const [creatorNameInput, setCreatorNameInput] = useState('');
  const [creatorHandleInput, setCreatorHandleInput] = useState('');
  const [creatorAvatarInput, setCreatorAvatarInput] = useState('');
  const [creatorBioInput, setCreatorBioInput] = useState('');
  const [creatorTiktokInput, setCreatorTiktokInput] = useState('');
  const [creatorYoutubeInput, setCreatorYoutubeInput] = useState('');
  const [creatorInstagramInput, setCreatorInstagramInput] = useState('');
  const [creatorXInput, setCreatorXInput] = useState('');
  const [creatorWebsiteInput, setCreatorWebsiteInput] = useState('');
  const [creatorApprovedInput, setCreatorApprovedInput] = useState(true);
  const [creatorFeaturedInput, setCreatorFeaturedInput] = useState(false);
  const [creatorFeaturedOrderInput, setCreatorFeaturedOrderInput] = useState('10');
  const [savingCreator, setSavingCreator] = useState(false);
  const [uploadingCreatorAvatar, setUploadingCreatorAvatar] = useState(false);
  const [togglingCreatorActionId, setTogglingCreatorActionId] = useState<string | null>(null);
  const [deletingCreatorId, setDeletingCreatorId] = useState<string | null>(null);

  // Series Watch Sheet Quick-Add & Inline Row Drafts
  const [wsTitle, setWsTitle] = useState('');
  const [wsCategory, setWsCategory] = useState<string>('Drama');
  const [wsCategoryManual, setWsCategoryManual] = useState(false);
  const [wsThumbUrl, setWsThumbUrl] = useState('');
  const [wsVideoUrl, setWsVideoUrl] = useState('');
  const [wsDescription, setWsDescription] = useState('');
  const [wsCreatorHandle, setWsCreatorHandle] = useState('');
  const [wsCreatorId, setWsCreatorId] = useState('');
  const [wsCreatorName, setWsCreatorName] = useState('');
  const [wsUploadingThumb, setWsUploadingThumb] = useState(false);
  const [wsUploadingSeries, setWsUploadingSeries] = useState<string | null>(null);
  const [wsAdding, setWsAdding] = useState(false);
  const [wsDrafts, setWsDrafts] = useState<
    Record<
      string,
      {
        title: string;
        category: string;
        posterUrl: string;
        videoUrl: string;
        description: string;
        creatorHandle: string;
        creatorId: string;
        creatorName: string;
      }
    >
  >({});
  const [wsSavingSeries, setWsSavingSeries] = useState<string | null>(null);
  const [resolvedWsAutoThumb, setResolvedWsAutoThumb] = useState('');
  const [resolvedEpAutoThumb, setResolvedEpAutoThumb] = useState('');
  const [wsRowAutoThumbs, setWsRowAutoThumbs] = useState<Record<string, string>>({});
  const playlistThumbCacheRef = useRef<Record<string, string>>({});

  const episodeFormRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setSponsorUrlInput(appConfig.sponsorAdUrl);
    setWhatsappChannelUrlInput(sanitizeWhatsappChannelUrl(appConfig.whatsappChannelUrl));
    setTiktokHandleInput(sanitizeTiktokHandle(appConfig.tiktokHandle));
    setEmbeddedAdInput(appConfig.embeddedAdHtml || '');
    setPoolPrizeInput(String(appConfig.poolPrizeZar ?? 50));
    setRolloverInput(String(appConfig.rolloverAmountZar ?? 0));
    setTickerEnabledInput(appConfig.liveTickerEnabled !== false);
    setTickerNamesInput(
      (appConfig.liveTickerNames && appConfig.liveTickerNames.length > 0
        ? appConfig.liveTickerNames
        : DEFAULT_LIVE_TICKER_NAMES
      ).join(', ')
    );
  }, [
    appConfig.sponsorAdUrl,
    appConfig.whatsappChannelUrl,
    appConfig.tiktokHandle,
    appConfig.embeddedAdHtml,
    appConfig.r5WinnerUsername,
    appConfig.nextPickWinsR5,
    appConfig.poolPrizeZar,
    appConfig.rolloverAmountZar,
    appConfig.liveTickerEnabled,
    appConfig.liveTickerNames,
  ]);

  // Clear optimistic section names once parent `sections` includes them
  useEffect(() => {
    setOptimisticSections((prev) => prev.filter((s) => !sections.includes(s)));
  }, [sections]);

  useEffect(() => {
    if (
      seriesSelect !== NEW_SERIES_OPTION &&
      !existingSeriesList.includes(seriesSelect)
    ) {
      setSeriesSelect(existingSeriesList[0] || NEW_SERIES_OPTION);
    }
  }, [existingSeriesList, seriesSelect]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!unlocked) {
      setVipWatchCodes([]);
      setCreatorsList([]);
      return;
    }
    let cancelled = false;
    let unsubPromo: (() => void) | null = null;
    let unsubCreators: (() => void) | null = null;
    setVipWatchCodesLoading(true);
    setVipWatchCodeError(null);
    setCreatorsLoading(true);
    setCreatorError(null);
    void (async () => {
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
        await ensureAdminFirebaseSession(ADMIN_PASSCODE);
        if (cancelled) return;
        unsubPromo = subscribePromoCodesInFirestore(
          (codes) => {
            if (cancelled) return;
            setVipWatchCodes(codes);
            setVipWatchCodesLoading(false);
            setVipWatchCodeError(null);
          },
          (err) => {
            if (cancelled) return;
            setVipWatchCodesLoading(false);
            setVipWatchCodeError(
              err instanceof Error ? err.message : 'Unable to load VIP Watch Room codes.'
            );
          }
        );
        unsubCreators = subscribeAllCreatorsForAdmin(
          (list) => {
            if (cancelled) return;
            setCreatorsList(list);
            setCreatorsLoading(false);
            setCreatorError(null);
          },
          (err) => {
            if (cancelled) return;
            setCreatorsLoading(false);
            setCreatorError(
              err instanceof Error ? err.message : 'Unable to load creator profiles.'
            );
          }
        );
      } catch (err) {
        if (!cancelled) {
          setVipWatchCodesLoading(false);
          setCreatorsLoading(false);
          const msg =
            err instanceof Error ? err.message : 'Unable to establish Firebase Admin session.';
          setAdminError(msg);
          setVipWatchCodeError(msg);
          setCreatorError(msg);
        }
      }
    })();
    return () => {
      cancelled = true;
      unsubPromo?.();
      unsubCreators?.();
    };
  }, [unlocked]);

  // Auto-resolve YouTube video OR playlist thumbnail live preview for Episode Form
  useEffect(() => {
    const cleanVid = epVideoUrl.trim();
    if (!cleanVid || sanitizePosterUrl(epCoverUrl)) {
      setResolvedEpAutoThumb('');
      return;
    }
    const syncThumb = getYouTubeThumbnailUrl(cleanVid);
    if (syncThumb) {
      setResolvedEpAutoThumb(syncThumb);
      return;
    }
    if (playlistThumbCacheRef.current[cleanVid]) {
      setResolvedEpAutoThumb(playlistThumbCacheRef.current[cleanVid]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const fetched = await resolveYouTubeAutoPosterUrl(cleanVid);
      if (!cancelled) {
        if (fetched) playlistThumbCacheRef.current[cleanVid] = fetched;
        setResolvedEpAutoThumb(fetched || '');
      }
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [epVideoUrl, epCoverUrl]);

  // Auto-resolve YouTube video OR playlist thumbnail live preview for Watch Sheet Quick-Add
  useEffect(() => {
    const cleanVid = wsVideoUrl.trim();
    if (!cleanVid || sanitizePosterUrl(wsThumbUrl)) {
      setResolvedWsAutoThumb('');
      return;
    }
    const syncThumb = getYouTubeThumbnailUrl(cleanVid);
    if (syncThumb) {
      setResolvedWsAutoThumb(syncThumb);
      return;
    }
    if (playlistThumbCacheRef.current[cleanVid]) {
      setResolvedWsAutoThumb(playlistThumbCacheRef.current[cleanVid]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const fetched = await resolveYouTubeAutoPosterUrl(cleanVid);
      if (!cancelled) {
        if (fetched) playlistThumbCacheRef.current[cleanVid] = fetched;
        setResolvedWsAutoThumb(fetched || '');
      }
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [wsVideoUrl, wsThumbUrl]);

  const extractedVideoId = epVideoUrl.trim() ? extractYouTubeId(epVideoUrl) : null;
  const extractedPlaylistId = epVideoUrl.trim()
    ? extractYouTubePlaylistId(epVideoUrl)
    : null;
  const autoYoutubeThumb =
    (epVideoUrl.trim() ? getYouTubeThumbnailUrl(epVideoUrl) : null) ||
    resolvedEpAutoThumb ||
    null;
  // Prioritize valid user-supplied/uploaded posterUrl over auto-YouTube maxresdefault fallback
  const previewThumb = sanitizePosterUrl(epCoverUrl) || autoYoutubeThumb || '';
  const wsPreviewThumb =
    sanitizePosterUrl(wsThumbUrl) ||
    (wsVideoUrl.trim() ? getYouTubeThumbnailUrl(wsVideoUrl) || resolvedWsAutoThumb : '') ||
    '';

  const resolvedSeriesName =
    seriesSelect === NEW_SERIES_OPTION ? customSeriesName.trim() : seriesSelect;

  const selectedCatalogSeries = useMemo(() => {
    if (seriesSelect === NEW_SERIES_OPTION) return null;
    const targetId = toSeriesId(seriesSelect);
    return (
      existingSeriesCatalog.find(
        (item) => item.seriesId === targetId || item.seriesName === seriesSelect
      ) || null
    );
  }, [seriesSelect, existingSeriesCatalog]);

  const handleSelectSeriesInForm = (nextSeriesValue: string) => {
    setSeriesSelect(nextSeriesValue);
    if (nextSeriesValue === NEW_SERIES_OPTION) {
      setEpLabel('EP 01');
      setEpCreatorHandle('');
      setEpCreatorId('');
      setEpCreatorName('');
      if (!epCategoryManual) {
        setEpCategory(inferEpisodeCategory(customSeriesName, epTitle));
      }
      return;
    }
    const found = existingSeriesCatalog.find(
      (item) => item.seriesName === nextSeriesValue || item.seriesId === toSeriesId(nextSeriesValue)
    );
    if (found) {
      setCustomSeriesName('');
      setEpCategory(found.category);
      setEpCategoryManual(false);
      setEpCreatorHandle(found.creatorHandle || '');
      setEpCreatorId(found.creatorId || '');
      setEpCreatorName(found.creatorName || '');
      if (!editingEpisodeId) {
        setEpLabel(found.nextEpLabel);
      }
    }
  };

  const resetEpisodeForm = (keepSelectedSeries?: string, nextEpCount?: number) => {
    setEditingEpisodeId(null);
    setEpVideoUrl('');
    setEpCoverUrl('');
    setEpTitle('');
    const targetSeries = keepSelectedSeries || existingSeriesList[0] || NEW_SERIES_OPTION;
    setSeriesSelect(targetSeries);
    setCustomSeriesName('');
    setEpCategoryManual(false);

    const matched = existingSeriesCatalog.find(
      (item) => item.seriesName === targetSeries || item.seriesId === toSeriesId(targetSeries)
    );
    setEpCategory(matched?.category || 'Drama');
    const nextNum =
      typeof nextEpCount === 'number'
        ? nextEpCount
        : matched
          ? matched.nextEpNumber
          : 1;
    setEpLabel(formatEpisodeLabel(nextNum));
    setEpDuration('Watch 30s+');
    setEpReward('150');
    setEpStartTime(String(DEFAULT_VIDEO_START_SECONDS));
    setEpSynopsis('');
    setEpCreatorHandle(matched?.creatorHandle || '');
    setEpCreatorId(matched?.creatorId || '');
    setEpCreatorName(matched?.creatorName || '');
    setEpSponsorUrl('');
  };

  const handleStartEditEpisode = (ep: DramaEpisode) => {
    setEditingEpisodeId(ep.id);
    const matchedSeries = existingSeriesCatalog.find(
      (item) => item.seriesId === getEpisodeSeriesId(ep) || item.seriesName === ep.series
    );
    const resolvedHandle =
      normalizeCreatorHandle(ep.creatorHandle) || matchedSeries?.creatorHandle || '';
    const resolvedCreatorId = (ep.creatorId || matchedSeries?.creatorId || '').trim();
    const resolvedCreatorName = (ep.creatorName || matchedSeries?.creatorName || '').trim();
    if (ep.isLobbyMovie) {
      setAdminContentType('lobby_movie');
      setEpTitle(ep.title);
      setEpCategory(ep.category || 'Romance');
      setEpDuration(ep.duration || '1h 45m');
      setEpCoverUrl(sanitizePosterUrl(ep.posterUrl || ep.thumbnailUrl || ep.coverImage || ''));
      setEpVideoUrl((ep.videoUrl || ep.youtubeUrl || '').trim());
      setEpReward(String(ep.rewardCoins || 150));
      setEpSynopsis(ep.synopsis || '');
      setEpCreatorHandle(resolvedHandle);
      setEpCreatorId(resolvedCreatorId);
      setEpCreatorName(resolvedCreatorName);
      setEpSponsorUrl(ep.sponsorUrl || '');
      setStatusMessage(null);
      episodeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setAdminContentType('series');
    setEpVideoUrl((ep.videoUrl || ep.youtubeUrl || '').trim());
    setEpCoverUrl(sanitizePosterUrl(ep.posterUrl || ep.thumbnailUrl || ep.coverImage || ''));
    setEpTitle(ep.title);
    if (existingSeriesList.includes(ep.series)) {
      setSeriesSelect(ep.series);
      setCustomSeriesName('');
    } else {
      setSeriesSelect(NEW_SERIES_OPTION);
      setCustomSeriesName(ep.series);
    }
    setEpCategory(inferEpisodeCategory(ep.series, ep.title, ep.category));
    setEpCategoryManual(true);
    setEpLabel(ep.episodeLabel);
    setEpDuration(ep.duration);
    setEpReward(String(ep.rewardCoins));
    setEpStartTime(String(normalizeEpisodeStartSeconds(ep.startTime)));
    setEpSynopsis(ep.synopsis);
    setEpCreatorHandle(resolvedHandle);
    setEpCreatorId(resolvedCreatorId);
    setEpCreatorName(resolvedCreatorName);
    setEpSponsorUrl(ep.sponsorUrl || '');
    setStatusMessage(null);
    episodeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleQuickAddEpisodeToSeries = (seriesName: string) => {
    const matched = existingSeriesCatalog.find(
      (item) => item.seriesName === seriesName || item.seriesId === toSeriesId(seriesName)
    );
    setEditingEpisodeId(null);
    setEpVideoUrl('');
    setEpCoverUrl('');
    setEpTitle('');
    setSeriesSelect(seriesName);
    setCustomSeriesName('');
    setEpCategory(matched?.category || inferEpisodeCategory(seriesName));
    setEpCategoryManual(false);
    setEpLabel(matched ? matched.nextEpLabel : 'EP 01');
    setEpDuration('Watch 30s+');
    setEpReward('150');
    setEpStartTime(String(DEFAULT_VIDEO_START_SECONDS));
    setEpSynopsis('');
    setEpCreatorHandle(matched?.creatorHandle || '');
    setEpCreatorId(matched?.creatorId || '');
    setEpCreatorName(matched?.creatorName || '');
    setEpSponsorUrl('');
    setStatusMessage(
      `Ready to add ${matched ? matched.nextEpLabel : 'next episode'} inside "${seriesName}".`
    );
    episodeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passwordInput !== ADMIN_PASSCODE) {
      setAuthError('Invalid password. Access denied.');
      return;
    }
    setUnlocking(true);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await ensureAdminFirebaseSession(passwordInput);
      await onUnlock(passwordInput);
      setPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to unlock /admin.');
    } finally {
      setUnlocking(false);
    }
  };

  const uploadFileToR2OrFallback = async (file: File, folder: 'video' | 'image'): Promise<string> => {
    const res = await fetch('/api/r2-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        contentType: file.type || 'application/octet-stream',
        folder,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `R2 upload failed with status ${res.status}`);
    }
    const { uploadUrl, publicUrl } = data;
    if (uploadUrl) {
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`PUT request to Cloudflare R2 storage failed with status ${putRes.status}`);
      }
    }
    return publicUrl;
  };

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingThumb(true);
    setStatusMessage(null);
    setAdminError(null);
    const localPreview = URL.createObjectURL(file);
    setEpCoverUrl(localPreview);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const r2Url = await uploadFileToR2OrFallback(file, 'image');
      setEpCoverUrl(r2Url);
      const successMsg = `Successfully uploaded poster "${file.name}" to Cloudflare R2!`;
      setStatusMessage(successMsg);
      showAdminToast(successMsg);
      setAdminError(null);
    } catch (err) {
      setEpCoverUrl('');
      const errorMsg = err instanceof Error ? err.message : 'Failed to upload poster image.';
      const fullError = `Cloudflare R2 Poster Upload Error: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
    } finally {
      URL.revokeObjectURL(localPreview);
      setUploadingThumb(false);
      e.target.value = '';
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingVideo(true);
    setStatusMessage(null);
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const r2Url = await uploadFileToR2OrFallback(file, 'video');
      setEpVideoUrl(r2Url);
      const successMsg = `Successfully uploaded video "${file.name}" to Cloudflare R2!`;
      setStatusMessage(successMsg);
      showAdminToast(successMsg);
      setAdminError(null);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to upload video file.';
      const fullError = `Cloudflare R2 Video Upload Error: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  };

  const handleCreateSectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSectionInput.trim().slice(0, 60);
    if (!trimmed) return;
    setOptimisticSections((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onCreateSection(trimmed);
      setSeriesSelect(trimmed);
      setCustomSeriesName('');
      setEpCategory(inferEpisodeCategory(trimmed));
      setEpCategoryManual(false);
      setEpLabel('EP 01');
      setNewSectionInput('');
      const successMsg = `Series "${trimmed}" created & saved to Firebase Firestore!`;
      setStatusMessage(successMsg);
      showAdminToast(successMsg);
      setAdminError(null);
    } catch (err) {
      setOptimisticSections((prev) => prev.filter((s) => s !== trimmed));
      const errorMsg = err instanceof Error ? err.message : `Failed to create "${trimmed}".`;
      const fullError = `Firestore create series failed: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
      try {
        window.alert(fullError);
      } catch {}
    }
  };

  const handleConfirmRenameSection = async (oldName: string) => {
    const cleanNew = renameSectionValue.trim().slice(0, 60);
    if (!cleanNew || cleanNew === oldName) {
      setRenamingSection(null);
      return;
    }
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onRenameSection(oldName, cleanNew);
      if (seriesSelect === oldName) {
        setSeriesSelect(cleanNew);
      }
      setRenamingSection(null);
      setStatusMessage(`Renamed section "${oldName}" to "${cleanNew}".`);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : `Failed to rename "${oldName}".`;
      const fullError = `Firestore rename failed: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
      try {
        window.alert(fullError);
      } catch {}
    }
  };

  const handleConfirmDeleteSection = async (name: string) => {
    setDeletingSectionName(name);
    setStatusMessage(null);
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onDeleteSection(name, true);
      setOptimisticSections((prev) => prev.filter((s) => s !== name && toSeriesId(s) !== toSeriesId(name)));
      if (seriesSelect === name || toSeriesId(seriesSelect) === toSeriesId(name)) {
        const nextFallback = existingSeriesList.find((s) => s !== name) || NEW_SERIES_OPTION;
        setSeriesSelect(nextFallback);
      }
      setConfirmDeleteSection(null);
      const successMsg = `Deleted series "${name}" & removed all episodes from Firebase Firestore.`;
      setStatusMessage(successMsg);
      showAdminToast(successMsg);
      setAdminError(null);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : `Failed to delete "${name}".`;
      const fullError = `Firestore delete blocked: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
      try {
        window.alert(fullError);
      } catch {}
    } finally {
      setDeletingSectionName(null);
    }
  };

  const handleDeleteEpisodeClick = async (ep: DramaEpisode) => {
    setDeletingEpisodeId(ep.id);
    setStatusMessage(null);
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      if (editingEpisodeId === ep.id) {
        resetEpisodeForm();
      }
      if (previewPublishedId === ep.id) {
        setPreviewPublishedId(null);
      }
      await onDeleteEpisode(ep.id);
      const successMsg = `Deleted "${ep.title}" from Firebase Firestore.`;
      setStatusMessage(successMsg);
      showAdminToast(successMsg);
      setAdminError(null);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : `Failed to delete "${ep.title}".`;
      const fullError = `Firestore delete blocked: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
      try {
        window.alert(fullError);
      } catch {}
    } finally {
      setDeletingEpisodeId(null);
    }
  };

  const handleSaveSponsorUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUrl(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onUpdateSponsorUrl(sponsorUrlInput);
      showAdminToast(
        firebaseUserEmail
          ? 'Saved! Sponsor Ad URL synced to Firebase for all visitors.'
          : 'Saved! Sponsor Ad URL updated locally (connect Google above to sync to Firebase).'
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to update Sponsor Ad URL.');
    } finally {
      setSavingUrl(false);
    }
  };

  const handleSaveWhatsappChannelUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWhatsappUrl(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const nextUrl = sanitizeWhatsappChannelUrl(whatsappChannelUrlInput);
      setWhatsappChannelUrlInput(nextUrl);
      await onUpdateWhatsappChannelUrl(nextUrl);
      showAdminToast(
        firebaseUserEmail
          ? 'Saved! WhatsApp Channel URL synced to Firebase for all visitors.'
          : 'Saved! WhatsApp Channel URL updated locally (connect Google above to sync to Firebase).'
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to update WhatsApp Channel URL.'
      );
    } finally {
      setSavingWhatsappUrl(false);
    }
  };

  const handleSaveTiktokHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTiktokHandle(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const nextHandle = sanitizeTiktokHandle(tiktokHandleInput);
      setTiktokHandleInput(nextHandle);
      await onUpdateTiktokHandle(nextHandle);
      showAdminToast(
        firebaseUserEmail
          ? 'Saved! TikTok Handle synced to Firebase for all visitors.'
          : 'Saved! TikTok Handle updated locally (connect Google above to sync to Firebase).'
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to update TikTok Handle.'
      );
    } finally {
      setSavingTiktokHandle(false);
    }
  };

  const handleSaveEmbeddedAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmbed(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onUpdateEmbeddedAdHtml(embeddedAdInput);
      showAdminToast(
        embeddedAdInput.trim()
          ? firebaseUserEmail
            ? 'Saved! Embedded Ad HTML synced to Firebase for all visitors.'
            : 'Saved! Embedded Ad HTML saved locally (connect Google above to sync to Firebase).'
          : 'Saved! Embedded Ad slot cleared.'
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to save embedded ad.');
    } finally {
      setSavingEmbed(false);
    }
  };

  const handleSaveLiveTicker = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTicker(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const parsedNames = tickerNamesInput
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);
      await onUpdateLiveTicker(tickerEnabledInput, parsedNames);
      setStatusMessage(
        tickerEnabledInput
          ? 'Live Winner Ticker updated and enabled on Home screen.'
          : 'Live Winner Ticker turned off.'
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to save Live Ticker settings.');
    } finally {
      setSavingTicker(false);
    }
  };

  const handleSaveVaultAndRollover = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVaultConfig(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onUpdateMysteryAndRollover({
        r5WinnerUsername: '',
        nextPickWinsR5: false,
        poolPrizeZar: Number(poolPrizeInput) || DEFAULT_POOL_PRIZE_ZAR,
        rolloverAmountZar: Number(rolloverInput) || 0,
      });
      setStatusMessage(
        `Sunday Prize Pool & Secret Mystery Vault (${MYSTERY_CYCLE_BOXES}-Box Cycle) settings saved.`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to update Sunday Pool settings.'
      );
    } finally {
      setSavingVaultConfig(false);
    }
  };

  const handleQuickTestRollover = async () => {
    setSavingVaultConfig(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const currentPool = Number(poolPrizeInput) || DEFAULT_POOL_PRIZE_ZAR;
      const nextPool = currentPool + DEFAULT_POOL_PRIZE_ZAR;
      await onUpdateMysteryAndRollover({
        r5WinnerUsername: '',
        nextPickWinsR5: false,
        poolPrizeZar: nextPool,
        rolloverAmountZar: currentPool,
        lastPoolWinnerSummary: '',
        lastWinnerUids: [],
      });
      setStatusMessage(`Test rollover applied: Pool rolled over from ${(currentPool >= 1000 ? currentPool : currentPool * 1000).toLocaleString()} to ${(nextPool >= 1000 ? nextPool : nextPool * 1000).toLocaleString()} Coins.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Rollover failed.');
    } finally {
      setSavingVaultConfig(false);
    }
  };

  const handleResetPoolBase = async () => {
    setSavingVaultConfig(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onUpdateMysteryAndRollover({
        r5WinnerUsername: '',
        nextPickWinsR5: false,
        poolPrizeZar: DEFAULT_POOL_PRIZE_ZAR,
        rolloverAmountZar: 0,
        lastPoolWinnerSummary: '',
        lastWinnerUids: [],
      });
      setStatusMessage(`Sunday Coin Pool reset to base ${(DEFAULT_POOL_PRIZE_ZAR * 1000).toLocaleString()} Coins.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Pool reset failed.');
    } finally {
      setSavingVaultConfig(false);
    }
  };

  const handleForceSundayResetNow = async () => {
    setSavingVaultConfig(true);
    setStatusMessage(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const res = await onTriggerSundayRollover();
      setStatusMessage(
        `Sunday Reset Complete: ${res.summary} (${res.playersReset} player${res.playersReset === 1 ? '' : 's'} reset to 0 weekly coins).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to run Sunday reset.');
    } finally {
      setSavingVaultConfig(false);
    }
  };

  const handleSubmitEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    const isLobbyMovieMode = adminContentType === 'lobby_movie';
    if (!isLobbyMovieMode && !resolvedSeriesName) return;
    setSavingEp(true);
    setStatusMessage(null);
    setAdminError(null);

    const finalSeriesName = isLobbyMovieMode ? 'Feature Lobby Movies' : resolvedSeriesName;
    const finalSeriesId = isLobbyMovieMode ? 'feature-lobby-movies' : toSeriesId(resolvedSeriesName);
    const finalCategory = isLobbyMovieMode
      ? (epCategory.trim() || 'Romance')
      : (epCategory.trim() || inferEpisodeCategory(resolvedSeriesName, epTitle));
    const finalEpLabel = isLobbyMovieMode ? 'Full Movie' : (epLabel.trim() || 'EP 01');
    const finalTitle = epTitle.trim() || (isLobbyMovieMode ? 'Untitled Lobby Movie' : `${resolvedSeriesName} — ${finalEpLabel}`);
    const finalDuration = isLobbyMovieMode ? (epDuration.trim() || '1h 45m') : (epDuration.trim() || 'Watch 30s+');

    const cleanVideo = sanitizeMediaUrl(epVideoUrl.trim());
    const explicitThumb = sanitizePosterUrl(epCoverUrl);
    let finalThumb =
      explicitThumb ||
      (cleanVideo ? getYouTubeThumbnailUrl(cleanVideo) || '' : '') ||
      resolvedEpAutoThumb ||
      '';
    if (!finalThumb && cleanVideo) {
      finalThumb = (await resolveYouTubeAutoPosterUrl(cleanVideo)) || '';
    }

    const matchedCreatorProfile = epCreatorId.trim()
      ? creatorsList.find((c) => c.creatorId === epCreatorId.trim())
      : undefined;
    const resolvedCreatorHandle =
      normalizeCreatorHandle(epCreatorHandle) || matchedCreatorProfile?.handle || '';
    const resolvedCreatorId = epCreatorId.trim();
    const resolvedCreatorName = (
      epCreatorName.trim() ||
      matchedCreatorProfile?.displayName ||
      ''
    ).trim();

    const payload: AdminEpisodeFormInput = {
      title: finalTitle,
      series: finalSeriesName,
      seriesId: finalSeriesId,
      category: finalCategory,
      episodeLabel: finalEpLabel,
      duration: finalDuration,
      rewardCoins: Number(epReward) || (isLobbyMovieMode ? 150 : 100),
      posterUrl: finalThumb,
      coverImage: finalThumb,
      thumbnailUrl: finalThumb,
      synopsis:
        epSynopsis.trim() ||
        (isLobbyMovieMode ? 'Feature length lobby movie for watch parties.' : `${resolvedSeriesName} exclusive short-drama episode.`),
      creatorHandle: resolvedCreatorHandle,
      creatorId: resolvedCreatorId,
      creatorName: resolvedCreatorName,
      sponsorUrl: epSponsorUrl.trim(),
      youtubeUrl: cleanVideo,
      videoUrl: cleanVideo,
      startTime: normalizeEpisodeStartSeconds(
        epStartTime.trim() === '' ? DEFAULT_VIDEO_START_SECONDS : Number(epStartTime)
      ),
      isLobbyMovie: isLobbyMovieMode ? true : undefined,
    };

    try {
      if (!cleanVideo) {
        const missingMsg = 'Please upload a video or paste a valid video URL before publishing.';
        setStatusMessage(missingMsg);
        setAdminError(missingMsg);
        return;
      }

      const incomingVideoKey = getCanonicalVideoKey(cleanVideo);
      if (incomingVideoKey) {
        const duplicateInSeries = episodes.find(
          (ep) =>
            ep.id !== editingEpisodeId &&
            getEpisodeSeriesId(ep) === finalSeriesId &&
            getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl) === incomingVideoKey
        );
        if (duplicateInSeries) {
          const dupMsg = `Duplicate blocked: "${duplicateInSeries.episodeLabel}" ("${duplicateInSeries.title}") already uses this video URL in "${finalSeriesName}".`;
          setStatusMessage(dupMsg);
          setAdminError(dupMsg);
          return;
        }
      }

      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }

      if (editingEpisodeId) {
        await onUpdateEpisode(editingEpisodeId, payload);
        const successMsg = isLobbyMovieMode
          ? `Success! Updated Lobby Movie "${finalTitle}" & saved to Firestore.`
          : `Success! Updated "${finalTitle}" in "${resolvedSeriesName}" & saved to Firestore.`;
        setStatusMessage(successMsg);
        showAdminToast(successMsg);
        setAdminError(null);
        resetEpisodeForm(resolvedSeriesName);
      } else {
        const existingSeriesEps = episodes.filter(
          (ep) => getEpisodeSeriesId(ep) === finalSeriesId
        );
        const currentMaxSort = existingSeriesEps.reduce(
          (acc, ep) => Math.max(acc, ep.sortOrder || 0),
          0
        );
        const nextNumAfterSave = Math.max(
          computeNextEpisodeNumber(existingSeriesEps) + 1,
          existingSeriesEps.length + 2
        );
        await onAddEpisode({
          ...payload,
          sortOrder: isLobbyMovieMode
            ? episodes.filter((ep) => ep.isLobbyMovie).length + 1
            : (currentMaxSort > 0 ? currentMaxSort + 1 : episodes.length + 1),
        });
        const successMsg = isLobbyMovieMode
          ? `Success! Published Lobby Movie "${finalTitle}" & saved to Firestore.`
          : `Success! Published "${finalEpLabel}" to "${resolvedSeriesName}" & saved to Firestore.`;
        setStatusMessage(successMsg);
        showAdminToast(successMsg);
        setAdminError(null);
        resetEpisodeForm(resolvedSeriesName, nextNumAfterSave);
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unable to save episode.';
      const fullError = `Firestore save failed: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
      try {
        window.alert(fullError);
      } catch {}
    } finally {
      setSavingEp(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setRestoringDefaults(true);
    setStatusMessage(null);
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onRestoreDefaultEpisodes();
      resetEpisodeForm();
      showAdminToast('Synced live catalog directly from Firebase Firestore.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sync catalog.';
      setStatusMessage(msg);
      setAdminError(msg);
    } finally {
      setRestoringDefaults(false);
    }
  };

  const cloudSeriesById = useMemo(() => {
    const map = new Map<string, DramaSeries>();
    cloudSeries.forEach((s) => {
      if (s?.seriesId) map.set(s.seriesId, s);
    });
    return map;
  }, [cloudSeries]);

  // Watch Sheet helpers: one clean row per series folder (canonical posterUrl)
  const watchSheetRows = useMemo(() => {
    return existingSeriesCatalog.map((catalogItem) => {
      const seriesEps = catalogItem.episodes;
      const lead = seriesEps[0] || null;
      const cloudMeta = cloudSeriesById.get(catalogItem.seriesId);
      const cloudPoster = cloudMeta
        ? sanitizePosterUrl(cloudMeta.posterUrl || cloudMeta.coverImage)
        : '';
      const leadPoster = lead ? resolveEpisodeCover(lead) : '';
      const posterUrl = cloudPoster || leadPoster || '';
      const rawVid = lead ? (lead.videoUrl || lead.youtubeUrl || '').trim() : '';
      const desc = lead
        ? lead.synopsis || lead.episodeLabel || `${seriesEps.length} Episode(s)`
        : cloudMeta?.synopsis || '0 Episodes';
      const creatorHandle =
        normalizeCreatorHandle(cloudMeta?.creatorHandle) ||
        normalizeCreatorHandle(lead?.creatorHandle) ||
        '';
      const creatorId = (cloudMeta?.creatorId || lead?.creatorId || '').trim();
      const creatorName = (cloudMeta?.creatorName || lead?.creatorName || '').trim();
      return {
        seriesId: catalogItem.seriesId,
        seriesName: catalogItem.seriesName,
        category: catalogItem.category,
        episodeCount: seriesEps.length,
        episodes: seriesEps,
        leadEpisode: lead,
        posterUrl,
        videoUrl: rawVid,
        description: desc,
        creatorHandle,
        creatorId,
        creatorName,
      };
    });
  }, [existingSeriesCatalog, cloudSeriesById]);

  // Auto-resolve YouTube playlist posters in Watch Sheet rows when posterUrl is blank
  useEffect(() => {
    const pending: { seriesName: string; videoUrl: string }[] = [];
    for (const row of watchSheetRows) {
      const draft = wsDrafts[row.seriesName];
      const activePoster = sanitizePosterUrl(draft ? draft.posterUrl : row.posterUrl);
      const activeVideo = (draft ? draft.videoUrl : row.videoUrl).trim();
      if (
        !activePoster &&
        activeVideo &&
        !getYouTubeThumbnailUrl(activeVideo) &&
        !playlistThumbCacheRef.current[activeVideo]
      ) {
        pending.push({ seriesName: row.seriesName, videoUrl: activeVideo });
      }
    }
    if (pending.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const updates: Record<string, string> = {};
      await Promise.all(
        pending.slice(0, 6).map(async ({ seriesName, videoUrl }) => {
          const fetched = await resolveYouTubeAutoPosterUrl(videoUrl);
          if (fetched) {
            playlistThumbCacheRef.current[videoUrl] = fetched;
            updates[seriesName] = fetched;
          }
        })
      );
      if (!cancelled && Object.keys(updates).length > 0) {
        setWsRowAutoThumbs((prev) => ({ ...prev, ...updates }));
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [watchSheetRows, wsDrafts]);

  const handleWsQuickThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setWsUploadingThumb(true);
    const localPreview = URL.createObjectURL(file);
    setWsThumbUrl(localPreview);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const r2Url = await uploadFileToR2OrFallback(file, 'image');
      setWsThumbUrl(r2Url);
      setStatusMessage(`Uploaded 2:3 poster "${file.name}" to Cloudflare R2.`);
    } catch (err) {
      setWsThumbUrl('');
      setStatusMessage(err instanceof Error ? err.message : 'Failed to upload 2:3 poster image.');
    } finally {
      URL.revokeObjectURL(localPreview);
      setWsUploadingThumb(false);
      e.target.value = '';
    }
  };

  const handleWsRowThumbUpload = async (
    seriesKey: string,
    baseDraft: {
      title: string;
      category: string;
      posterUrl: string;
      videoUrl: string;
      description: string;
      creatorHandle: string;
      creatorId: string;
      creatorName: string;
    },
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setWsUploadingSeries(seriesKey);
    const localPreview = URL.createObjectURL(file);
    setWsDrafts((prev) => ({
      ...prev,
      [seriesKey]: { ...baseDraft, posterUrl: localPreview },
    }));
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const r2Url = await uploadFileToR2OrFallback(file, 'image');
      setWsDrafts((prev) => ({
        ...prev,
        [seriesKey]: { ...baseDraft, posterUrl: r2Url },
      }));
      setStatusMessage(`Uploaded 2:3 poster for "${seriesKey}" to Cloudflare R2. Click Save to apply.`);
    } catch (err) {
      setWsDrafts((prev) => ({
        ...prev,
        [seriesKey]: baseDraft,
      }));
      setStatusMessage(err instanceof Error ? err.message : 'Failed to upload 2:3 poster image.');
    } finally {
      URL.revokeObjectURL(localPreview);
      setWsUploadingSeries(null);
      e.target.value = '';
    }
  };

  const handleWsAddRow = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = wsTitle.trim().slice(0, 60);
    if (!cleanTitle) return;
    setWsAdding(true);
    setStatusMessage(null);
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const cleanVideo = sanitizeMediaUrl(wsVideoUrl.trim());
      if (!cleanVideo) {
        const missingMsg = 'Please enter or upload an EP 01 Video URL for the new series.';
        setStatusMessage(missingMsg);
        setAdminError(missingMsg);
        return;
      }
      let finalThumb = sanitizePosterUrl(wsThumbUrl);
      if (!finalThumb && cleanVideo) {
        finalThumb =
          getYouTubeThumbnailUrl(cleanVideo) ||
          resolvedWsAutoThumb ||
          (await resolveYouTubeAutoPosterUrl(cleanVideo)) ||
          '';
      }
      const cleanDesc = wsDescription.trim() || `${cleanTitle} drama series playlist.`;
      const targetSeriesId = toSeriesId(cleanTitle);
      const targetCategory = wsCategory.trim() || inferEpisodeCategory(cleanTitle);

      const matchedWsCreator = wsCreatorId.trim()
        ? creatorsList.find((c) => c.creatorId === wsCreatorId.trim())
        : undefined;
      const cleanCreatorId = wsCreatorId.trim();
      const cleanCreatorName = (wsCreatorName.trim() || matchedWsCreator?.displayName || '').trim();
      const cleanCreatorHandle =
        normalizeCreatorHandle(wsCreatorHandle) || matchedWsCreator?.handle || '';
      setOptimisticSections((prev) => (prev.includes(cleanTitle) ? prev : [...prev, cleanTitle]));
      await onCreateSection(cleanTitle);
      await onAddEpisode({
        title: `${cleanTitle} — EP 01`,
        series: cleanTitle,
        seriesId: targetSeriesId,
        category: targetCategory,
        episodeLabel: 'EP 01',
        duration: 'Watch & Earn',
        rewardCoins: 100,
        posterUrl: finalThumb,
        coverImage: finalThumb,
        thumbnailUrl: finalThumb,
        synopsis: cleanDesc.slice(0, 240),
        creatorHandle: cleanCreatorHandle,
        creatorId: cleanCreatorId,
        creatorName: cleanCreatorName,
        sponsorUrl: '',
        youtubeUrl: cleanVideo,
        videoUrl: cleanVideo,
        startTime: DEFAULT_VIDEO_START_SECONDS,
        sortOrder: episodes.length + 1,
      });
      await onUpdateSeriesPoster?.(
        cleanTitle,
        finalThumb,
        targetCategory,
        cleanDesc.slice(0, 240),
        cleanCreatorHandle,
        cleanCreatorId,
        cleanCreatorName
      );

      setWsDrafts((prev) => {
        const next = { ...prev };
        delete next[cleanTitle];
        return next;
      });
      setSeriesSelect(cleanTitle);
      setEpCategory(targetCategory);
      setEpCreatorHandle(cleanCreatorHandle);
      setEpCreatorId(cleanCreatorId);
      setEpCreatorName(cleanCreatorName);
      setEpLabel('EP 02');
      setWsTitle('');
      setWsCategory('Drama');
      setWsCategoryManual(false);
      setWsThumbUrl('');
      setWsVideoUrl('');
      setWsDescription('');
      setWsCreatorHandle('');
      setWsCreatorId('');
      setWsCreatorName('');
      setAdminError(null);
      showAdminToast(`Added "${cleanTitle}" (${targetCategory}) to Firebase Firestore!`);
    } catch (err) {
      setOptimisticSections((prev) => prev.filter((s) => s !== cleanTitle));
      const errorMsg = err instanceof Error ? err.message : 'Failed to add Watch Sheet row.';
      const fullError = `Firestore save failed: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
      try {
        window.alert(fullError);
      } catch {}
    } finally {
      setWsAdding(false);
    }
  };

  const handleWsSaveRow = async (
    row: {
      seriesId: string;
      seriesName: string;
      category: string;
      episodes: DramaEpisode[];
      leadEpisode: DramaEpisode | null;
      posterUrl: string;
      videoUrl: string;
      description: string;
      creatorHandle: string;
      creatorId: string;
      creatorName: string;
    },
    draft: {
      title: string;
      category: string;
      posterUrl: string;
      videoUrl: string;
      description: string;
      creatorHandle: string;
      creatorId: string;
      creatorName: string;
    }
  ) => {
    const cleanSeriesTitle = draft.title.trim().slice(0, 60);
    if (!cleanSeriesTitle) return;
    setWsSavingSeries(row.seriesName);
    setStatusMessage(null);
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      let targetSeries = row.seriesName;
      if (cleanSeriesTitle !== row.seriesName) {
        await onRenameSection(row.seriesName, cleanSeriesTitle);
        targetSeries = cleanSeriesTitle;
      }

      const targetSeriesId = toSeriesId(targetSeries);
      const targetCategory =
        draft.category.trim() || inferEpisodeCategory(targetSeries);
      const cleanVideo = sanitizeMediaUrl(draft.videoUrl.trim());
      let finalThumb = sanitizePosterUrl(draft.posterUrl);
      if (!finalThumb && cleanVideo) {
        finalThumb =
          getYouTubeThumbnailUrl(cleanVideo) ||
          wsRowAutoThumbs[row.seriesName] ||
          (await resolveYouTubeAutoPosterUrl(cleanVideo)) ||
          '';
      }
      const cleanDesc = draft.description.trim() || `${targetSeries} drama series.`;
      const matchedRowCreator = draft.creatorId.trim()
        ? creatorsList.find((c) => c.creatorId === draft.creatorId.trim())
        : undefined;
      const cleanCreatorId = draft.creatorId.trim();
      const cleanCreatorName = (draft.creatorName.trim() || matchedRowCreator?.displayName || '').trim();
      const cleanCreatorHandle =
        normalizeCreatorHandle(draft.creatorHandle) || matchedRowCreator?.handle || '';

      const incomingWsVideoKey = getCanonicalVideoKey(cleanVideo);
      if (incomingWsVideoKey) {
        const duplicateSibling = row.episodes.find(
          (ep) =>
            ep.id !== row.leadEpisode?.id &&
            getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl) === incomingWsVideoKey
        );
        if (duplicateSibling) {
          const dupMsg = `Duplicate blocked: "${duplicateSibling.episodeLabel}" in "${targetSeries}" already uses this video URL.`;
          setStatusMessage(dupMsg);
          setAdminError(dupMsg);
          return;
        }
      }

      if (row.leadEpisode) {
        await onUpdateEpisode(row.leadEpisode.id, {
          title: row.leadEpisode.title || `${targetSeries} — EP 01`,
          series: targetSeries,
          seriesId: targetSeriesId,
          category: targetCategory,
          episodeLabel: row.leadEpisode.episodeLabel || 'EP 01',
          duration: row.leadEpisode.duration || 'Watch & Earn',
          rewardCoins: row.leadEpisode.rewardCoins || 100,
          posterUrl: finalThumb,
          coverImage: finalThumb,
          thumbnailUrl: finalThumb,
          synopsis: cleanDesc.slice(0, 240),
          creatorHandle: cleanCreatorHandle,
          creatorId: cleanCreatorId,
          creatorName: cleanCreatorName,
          sponsorUrl: row.leadEpisode.sponsorUrl || '',
          youtubeUrl: cleanVideo,
          videoUrl: cleanVideo,
          startTime: row.leadEpisode.startTime,
        });

        // Keep sibling episodes in the same series aligned with the updated series genre & creator metadata
        for (const sibling of row.episodes) {
          if (
            sibling.id !== row.leadEpisode.id &&
            (sibling.category !== targetCategory ||
              normalizeCreatorHandle(sibling.creatorHandle) !== cleanCreatorHandle ||
              (sibling.creatorId || '') !== cleanCreatorId)
          ) {
            await onUpdateEpisode(sibling.id, {
              title: sibling.title,
              series: targetSeries,
              seriesId: targetSeriesId,
              category: targetCategory,
              episodeLabel: sibling.episodeLabel,
              duration: sibling.duration,
              rewardCoins: sibling.rewardCoins,
              posterUrl: sibling.posterUrl || sibling.coverImage,
              coverImage: sibling.coverImage,
              thumbnailUrl: sibling.thumbnailUrl,
              synopsis: sibling.synopsis,
              creatorHandle: cleanCreatorHandle,
              creatorId: cleanCreatorId,
              creatorName: cleanCreatorName,
              sponsorUrl: sibling.sponsorUrl || '',
              youtubeUrl: sibling.youtubeUrl,
              videoUrl: sibling.videoUrl,
              startTime: sibling.startTime,
            });
          }
        }
      } else {
        await onAddEpisode({
          title: `${targetSeries} — EP 01`,
          series: targetSeries,
          seriesId: targetSeriesId,
          category: targetCategory,
          episodeLabel: 'EP 01',
          duration: 'Watch & Earn',
          rewardCoins: 100,
          posterUrl: finalThumb,
          coverImage: finalThumb,
          thumbnailUrl: finalThumb,
          synopsis: cleanDesc.slice(0, 240),
          creatorHandle: cleanCreatorHandle,
          creatorId: cleanCreatorId,
          creatorName: cleanCreatorName,
          sponsorUrl: '',
          youtubeUrl: cleanVideo,
          videoUrl: cleanVideo,
          startTime: DEFAULT_VIDEO_START_SECONDS,
          sortOrder: episodes.length + 1,
        });
      }

      await onUpdateSeriesPoster?.(
        targetSeries,
        finalThumb,
        targetCategory,
        cleanDesc.slice(0, 240),
        cleanCreatorHandle,
        cleanCreatorId,
        cleanCreatorName
      );

      setWsDrafts((prev) => {
        const next = { ...prev };
        delete next[row.seriesName];
        return next;
      });
      setAdminError(null);
      showAdminToast(`Saved "${targetSeries}" (${targetCategory}) to Firestore!`);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unable to save Watch Sheet row.';
      const fullError = `Firestore save failed: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
      try {
        window.alert(fullError);
      } catch {}
    } finally {
      setWsSavingSeries(null);
    }
  };

  const handleWsMoveRow = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= existingSeriesList.length) return;
    const reordered = [...existingSeriesList];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setAdminError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      await onReorderSeries(reordered);
      setStatusMessage(`Moved "${moved}" ${direction < 0 ? 'up' : 'down'} in Series Watch Sheet.`);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to reorder series.';
      const fullError = `Firestore reorder failed: ${errorMsg}`;
      setStatusMessage(fullError);
      setAdminError(fullError);
      try {
        window.alert(fullError);
      } catch {}
    }
  };

  const resetCreatorForm = () => {
    setEditingCreatorId(null);
    setCreatorNameInput('');
    setCreatorHandleInput('');
    setCreatorAvatarInput('');
    setCreatorBioInput('');
    setCreatorTiktokInput('');
    setCreatorYoutubeInput('');
    setCreatorInstagramInput('');
    setCreatorXInput('');
    setCreatorWebsiteInput('');
    setCreatorApprovedInput(true);
    setCreatorFeaturedInput(false);
    setCreatorFeaturedOrderInput('10');
    setCreatorError(null);
  };

  const handleStartEditCreator = (creator: CreatorProfile) => {
    setEditingCreatorId(creator.creatorId);
    setCreatorNameInput(creator.displayName);
    setCreatorHandleInput(creator.handle);
    setCreatorAvatarInput(creator.avatarUrl || '');
    setCreatorBioInput(creator.bio || '');
    setCreatorTiktokInput(creator.socialLinks?.tiktok || '');
    setCreatorYoutubeInput(creator.socialLinks?.youtube || '');
    setCreatorInstagramInput(creator.socialLinks?.instagram || '');
    setCreatorXInput(creator.socialLinks?.x || '');
    setCreatorWebsiteInput(creator.socialLinks?.website || '');
    setCreatorApprovedInput(Boolean(creator.approved));
    setCreatorFeaturedInput(Boolean(creator.isFeatured));
    setCreatorFeaturedOrderInput(String(creator.featuredOrder ?? 10));
    setCreatorError(null);
  };

  const handleCreatorAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCreatorAvatar(true);
    setCreatorError(null);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const url = await uploadFileToR2OrFallback(file, 'image');
      setCreatorAvatarInput(url);
      showAdminToast(`Uploaded creator avatar "${file.name}"!`);
    } catch (err) {
      setCreatorError(
        err instanceof Error ? err.message : 'Unable to upload creator avatar.'
      );
    } finally {
      setUploadingCreatorAvatar(false);
      e.target.value = '';
    }
  };

  const handleSaveCreatorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCreator(true);
    setCreatorError(null);
    try {
      const saved = await upsertCreatorProfile({
        creatorId: editingCreatorId || undefined,
        displayName: creatorNameInput,
        handle: creatorHandleInput || creatorNameInput,
        bio: creatorBioInput,
        avatarUrl: creatorAvatarInput,
        socialLinks: {
          tiktok: creatorTiktokInput,
          youtube: creatorYoutubeInput,
          instagram: creatorInstagramInput,
          x: creatorXInput,
          website: creatorWebsiteInput,
        },
        approved: creatorApprovedInput,
        isFeatured: creatorFeaturedInput,
        featuredOrder: Number(creatorFeaturedOrderInput) || 10,
      });
      showAdminToast(
        `${editingCreatorId ? 'Updated' : 'Created'} creator "${saved.displayName}" (${saved.handle})!`
      );
      resetCreatorForm();
    } catch (err) {
      setCreatorError(
        err instanceof Error ? err.message : 'Unable to save creator profile.'
      );
    } finally {
      setSavingCreator(false);
    }
  };

  const handleToggleCreatorFlag = async (
    creator: CreatorProfile,
    field: 'approved' | 'isFeatured'
  ) => {
    setTogglingCreatorActionId(`${creator.creatorId}:${field}`);
    setCreatorError(null);
    try {
      await upsertCreatorProfile({
        creatorId: creator.creatorId,
        displayName: creator.displayName,
        handle: creator.handle,
        bio: creator.bio,
        avatarUrl: creator.avatarUrl,
        socialLinks: creator.socialLinks,
        approved: field === 'approved' ? !creator.approved : creator.approved,
        isFeatured: field === 'isFeatured' ? !creator.isFeatured : creator.isFeatured,
        featuredOrder: creator.featuredOrder,
      });
      showAdminToast(
        field === 'approved'
          ? `${creator.displayName} ${!creator.approved ? 'approved for public Home display' : 'hidden from public Home display'}.`
          : `${creator.displayName} ${!creator.isFeatured ? 'featured on Home!' : 'removed from Featured.'}`
      );
    } catch (err) {
      setCreatorError(
        err instanceof Error ? err.message : 'Unable to update creator visibility.'
      );
    } finally {
      setTogglingCreatorActionId(null);
    }
  };

  const handleDeleteCreatorClick = async (creator: CreatorProfile) => {
    setDeletingCreatorId(creator.creatorId);
    setCreatorError(null);
    try {
      await deleteCreatorProfile(creator.creatorId);
      if (editingCreatorId === creator.creatorId) {
        resetCreatorForm();
      }
      showAdminToast(`Deleted creator profile "${creator.displayName}".`);
    } catch (err) {
      setCreatorError(
        err instanceof Error ? err.message : 'Unable to delete creator profile.'
      );
    } finally {
      setDeletingCreatorId(null);
    }
  };

  const filteredPlayers = players.filter((p) =>
    p.username.toLowerCase().includes(playerSearch.toLowerCase().trim())
  );

  return (
    <div className="min-h-screen bg-[#0D0B0E] text-[#F1F5F9] pb-16">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 h-[56px] bg-[#0D0B0E]/95 backdrop-blur-md border-b border-[#5C1D2E]/50">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[40px] px-3 rounded-xl border border-[#5C1D2E]/50 text-xs font-semibold text-[#F1F5F9] hover:border-[#E11D48]/50 inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-[#E11D48]" />
              <span>Back to App</span>
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-display font-bold text-[#F1F5F9] truncate">
                {BRAND_NAME} — /admin Board
              </h1>
            </div>
          </div>

          {unlocked && (
            <button
              type="button"
              onClick={onLockAdmin}
              className="min-h-[38px] px-3 rounded-lg border border-red-500/30 text-red-200 hover:bg-red-950/40 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Lock Admin</span>
            </button>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {!unlocked ? (
          <section className="max-w-md mx-auto mt-10 obsidian-card rounded-2xl p-6 sm:p-8 space-y-5 border border-[#5C1D2E]/50 shadow-2xl">
            <div className="w-12 h-12 rounded-xl gold-gradient-bg text-[#FFFFFF] mx-auto flex items-center justify-center shadow-lg shadow-[#E11D48]/25">
              <Lock className="w-6 h-6" />
            </div>

            <div className="space-y-1 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E11D48]">
                Restricted /admin Route
              </p>
              <h2 className="text-2xl font-display font-bold text-[#F1F5F9]">
                Admin Password Required
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Enter the {BRAND_NAME} operator passcode to manage episode sections, videos, thumbnails, and rewards.
              </p>
            </div>

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-route-password"
                  className="block text-xs font-semibold text-[#FDA4AF]"
                >
                  Admin Passcode
                </label>
                <input
                  id="admin-route-password"
                  type="password"
                  required
                  autoFocus
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                />
              </div>

              {authError && (
                <p className="text-xs text-red-300 bg-red-950/50 border border-red-500/35 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={unlocking}
                className="w-full min-h-[46px] rounded-xl gold-gradient-bg text-[#FFFFFF] font-bold text-sm hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-60"
              >
                {unlocking ? 'Verifying...' : 'Unlock /admin Board'}
              </button>
            </form>
          </section>
        ) : (
          <>
            {floatingToast && (
              <div
                role="status"
                aria-live="polite"
                className="fixed top-16 left-1/2 -translate-x-1/2 z-[80] px-4 w-full max-w-md pointer-events-none"
              >
                <div className="pointer-events-auto rounded-xl gold-gradient-bg border border-[#FDA4AF] text-[#FFFFFF] px-4 py-2.5 shadow-2xl shadow-[#E11D48]/35 flex items-center gap-2 text-xs sm:text-sm font-bold">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{floatingToast}</span>
                </div>
              </div>
            )}

            {/* Firebase Firestore Live Persistence Status Bar */}
            <div
              className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                firebaseUserEmail
                  ? 'bg-[#0F1711] border-emerald-500/35 text-emerald-200'
                  : 'bg-[#2A0C15] border-[#5C1D2E]/50 text-[#FDA4AF]'
              }`}
            >
              <span className="font-medium">
                {firebaseUserEmail
                  ? `Firebase Firestore Connected (${firebaseUserEmail}) — All saves sync live for every visitor.`
                  : 'Not signed into Google Firebase Auth yet — Connect Google so Sponsor URL, Embed Ads, and Episodes persist in Firestore for all visitors.'}
              </span>
              {!firebaseUserEmail && onConnectFirebaseAdmin && (
                <button
                  type="button"
                  disabled={connectingFirebase}
                  onClick={async () => {
                    setConnectingFirebase(true);
                    try {
                      await onConnectFirebaseAdmin();
                      showAdminToast('Connected! Firebase Firestore live sync enabled.');
                    } catch (err) {
                      setStatusMessage(
                        err instanceof Error ? err.message : 'Google sign-in was cancelled.'
                      );
                    } finally {
                      setConnectingFirebase(false);
                    }
                  }}
                  className="min-h-[34px] px-3.5 rounded-lg gold-gradient-bg text-[#FFFFFF] font-bold text-xs whitespace-nowrap hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  {connectingFirebase ? 'Connecting...' : 'Connect Firebase (Google)'}
                </button>
              )}
            </div>

            {adminError && (
              <div
                role="alert"
                className="rounded-xl bg-red-950/90 border border-red-500/80 px-4 py-3.5 text-xs sm:text-sm text-red-100 flex items-start gap-3 shadow-lg shadow-red-950/40"
              >
                <div className="p-1 rounded-full bg-red-500/20 text-red-400 shrink-0 mt-0.5">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-red-200 block mb-0.5">Action Blocked / Error:</span>
                  <span className="break-words text-red-100 leading-relaxed">{adminError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminError(null)}
                  className="text-red-400 hover:text-red-200 text-xs px-2 py-1 rounded bg-red-900/60 hover:bg-red-800/80 transition-colors shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {statusMessage && (
              <div
                role="status"
                className="rounded-xl bg-[#16140D] border border-[#E11D48]/55 px-4 py-3 text-xs sm:text-sm text-[#FDA4AF] flex items-center gap-2"
              >
                <Check className="w-4 h-4 text-[#E11D48] shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}

            {/* Admin Workspace View Switcher */}
            <div
              role="tablist"
              aria-label="Admin workspace sections"
              className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-[#0D0B0E] border border-indigo-500/25"
            >
              <button
                type="button"
                role="tab"
                aria-selected={adminViewMode === 'all'}
                onClick={() => setAdminViewMode('all')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  adminViewMode === 'all'
                    ? 'gold-gradient-bg text-[#FFFFFF]'
                    : 'text-[#CBD5E1] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <span>All Admin Tools</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminViewMode === 'analytics'}
                onClick={() => setAdminViewMode('analytics')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  adminViewMode === 'analytics'
                    ? 'bg-gradient-to-r from-indigo-600 to-orange-600 text-white'
                    : 'text-[#CBD5E1] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Traffic Insights</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminViewMode === 'studio'}
                onClick={() => setAdminViewMode('studio')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  adminViewMode === 'studio'
                    ? 'bg-[#2E0D17] border border-[#5C1D2E]/50 text-[#FDA4AF]'
                    : 'text-[#CBD5E1] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Studio &amp; Catalog</span>
              </button>
            </div>

            {adminViewMode !== 'studio' && (
              <AdminTrafficInsightsPanel unlocked={unlocked} />
            )}

            {adminViewMode !== 'analytics' && (
              <>
            {/* 0. Series Watch Sheet — Spreadsheet-Style Fast Manual Series Manager */}
            <section className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-5 border border-[#5C1D2E]/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Table2 className="w-5 h-5 text-[#E11D48]" />
                  <h2 className="text-lg sm:text-xl font-display font-bold text-[#F1F5F9]">
                    Series Watch Sheet ({watchSheetRows.length})
                  </h2>
                </div>
                <span className="text-[11px] font-mono-num text-[#FDA4AF]">
                  Fast Manual Series Rows → Syncs Directly to Watch / Series Tab
                </span>
              </div>

              {/* Quick-Add Row Bar */}
              <form
                onSubmit={handleWsAddRow}
                className="rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3.5 sm:p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-[#FDA4AF]">
                  Quick-Add New Series Row
                </p>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                  <div className="md:col-span-3 space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Series Title *</label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={wsTitle}
                      onChange={(e) => {
                        const val = e.target.value;
                        setWsTitle(val);
                        if (!wsCategoryManual) {
                          setWsCategory(inferEpisodeCategory(val));
                        }
                      }}
                      placeholder="e.g. Midnight Vows"
                      className="w-full min-h-[42px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs sm:text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Genre / Category</label>
                    <select
                      value={wsCategory}
                      onChange={(e) => {
                        setWsCategory(e.target.value);
                        setWsCategoryManual(true);
                      }}
                      className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    >
                      {DRAMA_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3 space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">
                      Poster URL (posterUrl) / Upload 2:3
                    </label>
                    <div className="flex gap-1.5 items-center">
                      <div
                        title="Live 2:3 Poster Preview"
                        className="w-10 aspect-[2/3] rounded-md overflow-hidden border border-[#5C1D2E]/50 bg-[#0D0B0E] shrink-0"
                      >
                        <ResolvedThumb src={wsPreviewThumb} alt={wsTitle || 'Poster Preview'} />
                      </div>
                      <input
                        type="text"
                        value={wsThumbUrl}
                        onChange={(e) => setWsThumbUrl(e.target.value)}
                        placeholder="https://... or blank = auto YT"
                        className="flex-1 min-w-0 min-h-[42px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                      />
                      <label
                        title="Upload 2:3 Poster Image to Firebase Storage"
                        className="min-h-[42px] px-2.5 rounded-lg border border-[#5C1D2E]/50 bg-[#15120A] text-[#FDA4AF] hover:bg-[#1F1A0D] text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span className="sr-only">Upload 2:3 poster image</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleWsQuickThumbUpload(e)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="md:col-span-4 space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">EP 01 Video URL (YT / DM / Vimeo / IA / MP4)</label>
                    <input
                      type="text"
                      value={wsVideoUrl}
                      onChange={(e) => setWsVideoUrl(e.target.value)}
                      placeholder="YouTube, dai.ly, vimeo, archive.org, .mp4/.m3u8"
                      className="w-full min-h-[42px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>

                  <div className="md:col-span-7 space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Description</label>
                    <input
                      type="text"
                      value={wsDescription}
                      onChange={(e) => setWsDescription(e.target.value)}
                      placeholder="Short hook..."
                      className="w-full min-h-[42px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>

                  <div className="md:col-span-5 space-y-1">
                    <label className="text-[11px] text-indigo-300 font-medium">
                      Assign Creator Profile or @Handle (optional)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-1.5">
                      <select
                        value={wsCreatorId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setWsCreatorId(nextId);
                          const matched = creatorsList.find((c) => c.creatorId === nextId);
                          if (matched) {
                            setWsCreatorName(matched.displayName);
                            setWsCreatorHandle(matched.handle);
                          } else {
                            setWsCreatorName('');
                          }
                        }}
                        className="sm:w-44 min-h-[42px] px-2.5 rounded-lg bg-[#0D0B0E] border border-indigo-500/35 text-xs text-indigo-100 focus:outline-none focus:border-indigo-400"
                      >
                        <option value="">Manual @handle / None</option>
                        {creatorsList.map((c) => (
                          <option key={c.creatorId} value={c.creatorId}>
                            {c.displayName} ({c.handle}){!c.approved ? ' [Hidden]' : ''}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={64}
                        value={wsCreatorHandle}
                        onChange={(e) => setWsCreatorHandle(e.target.value)}
                        placeholder="e.g. @CreatorName"
                        className="flex-1 min-w-0 min-h-[42px] px-3 rounded-lg bg-[#0D0B0E] border border-indigo-500/35 text-xs text-[#F1F5F9] placeholder:text-indigo-200/40 focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                    <span className="font-mono-num text-[#FDA4AF]">
                      {wsUploadingThumb
                        ? 'Uploading 2:3 poster to Firebase Storage...'
                        : sanitizePosterUrl(wsThumbUrl)
                          ? 'Live Preview: Custom Poster URL ready'
                          : wsPreviewThumb
                            ? 'Live Preview: Auto YouTube maxresdefault.jpg'
                            : 'Leave Poster URL blank to auto-fetch YouTube thumbnail'}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={wsAdding || wsUploadingThumb}
                    className="min-h-[42px] px-5 rounded-xl gold-gradient-bg text-[#FFFFFF] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{wsAdding ? 'Adding...' : '+ Add Row to Watch Sheet'}</span>
                  </button>
                </div>
              </form>

              {/* Spreadsheet Table Rows */}
              <div className="overflow-x-auto rounded-xl border border-[#5C1D2E]/50 bg-[#0D0B0E]">
                <table className="w-full text-left border-collapse min-w-[1080px]">
                  <thead>
                    <tr className="border-b border-[#5C1D2E]/50 bg-[#240A12] text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                      <th className="py-2.5 px-3 w-20">Order</th>
                      <th className="py-2.5 px-3">Series Title</th>
                      <th className="py-2.5 px-3 w-32">Genre</th>
                      <th className="py-2.5 px-3">Poster (posterUrl · 2:3)</th>
                      <th className="py-2.5 px-3">Lead Video URL</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3 w-36 text-indigo-300">Creator Handle</th>
                      <th className="py-2.5 px-3 text-right w-52">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-xs">
                    {watchSheetRows.map((row, index) => {
                      const draft = wsDrafts[row.seriesName] || {
                        title: row.seriesName,
                        category: row.category,
                        posterUrl: row.posterUrl,
                        videoUrl: row.videoUrl,
                        description: row.description,
                        creatorHandle: row.creatorHandle,
                        creatorId: row.creatorId,
                        creatorName: row.creatorName,
                      };
                      const updateDraft = (patch: Partial<typeof draft>) => {
                        setWsDrafts((prev) => ({
                          ...prev,
                          [row.seriesName]: { ...draft, ...patch },
                        }));
                      };
                      const isRowSaving = wsSavingSeries === row.seriesName;
                      const isRowUploading = wsUploadingSeries === row.seriesName;
                      const rowPreviewPoster =
                        sanitizePosterUrl(draft.posterUrl) ||
                        (draft.videoUrl.trim() ? getYouTubeThumbnailUrl(draft.videoUrl) || '' : '') ||
                        wsRowAutoThumbs[row.seriesName] ||
                        '';

                      return (
                        <tr key={row.seriesId} className="hover:bg-white/[0.02] align-middle">
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1">
                              <span className="font-mono-num text-[#FDA4AF] w-4">
                                {index + 1}
                              </span>
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => void handleWsMoveRow(index, -1)}
                                aria-label={`Move ${row.seriesName} up`}
                                className="p-1 rounded border border-[#5C1D2E]/50 text-[#94A3B8] hover:text-[#FDA4AF] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === watchSheetRows.length - 1}
                                onClick={() => void handleWsMoveRow(index, 1)}
                                aria-label={`Move ${row.seriesName} down`}
                                className="p-1 rounded border border-[#5C1D2E]/50 text-[#94A3B8] hover:text-[#FDA4AF] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              maxLength={60}
                              value={draft.title}
                              onChange={(e) => updateDraft({ title: e.target.value })}
                              className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#240A12] border border-[#5C1D2E]/50 text-xs font-semibold text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                            />
                            <p className="text-[10px] text-[#94A3B8] mt-1 font-mono-num">
                              {row.episodeCount} {row.episodeCount === 1 ? 'ep' : 'eps'} · {row.seriesId}
                            </p>
                          </td>

                          <td className="py-2.5 px-3">
                            <select
                              value={draft.category}
                              onChange={(e) => updateDraft({ category: e.target.value })}
                              className="w-full min-h-[36px] px-2 rounded-lg bg-[#240A12] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                            >
                              {DRAMA_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                              {!DRAMA_CATEGORIES.includes(draft.category as (typeof DRAMA_CATEGORIES)[number]) && (
                                <option value={draft.category}>{draft.category}</option>
                              )}
                            </select>
                          </td>

                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <div className="w-10 aspect-[2/3] rounded overflow-hidden border border-[#5C1D2E]/50 bg-[#240A12] shrink-0">
                                <ResolvedThumb src={rowPreviewPoster} alt={draft.title} />
                              </div>
                              <input
                                type="text"
                                value={draft.posterUrl}
                                onChange={(e) => updateDraft({ posterUrl: e.target.value })}
                                placeholder="Poster URL (or auto YT)"
                                className="w-28 min-h-[36px] px-2 rounded-lg bg-[#240A12] border border-[#5C1D2E]/50 text-[11px] text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                              />
                              <label
                                title="Upload 2:3 Poster Image to Firebase Storage"
                                className="min-h-[36px] px-2 rounded-lg border border-[#5C1D2E]/50 text-[#FDA4AF] hover:bg-[#E11D48]/10 inline-flex items-center gap-1 cursor-pointer shrink-0 text-[10px] font-semibold"
                              >
                                <Upload className="w-3 h-3" />
                                {isRowUploading && <span>...</span>}
                                <input
                                  type="file"
                                  accept="image/*"
                                  disabled={isRowUploading}
                                  onChange={(e) => void handleWsRowThumbUpload(row.seriesName, draft, e)}
                                  className="sr-only"
                                />
                              </label>
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              value={draft.videoUrl}
                              onChange={(e) => updateDraft({ videoUrl: e.target.value })}
                              placeholder="YT, Dailymotion, Vimeo, Archive, .mp4/.m3u8"
                              className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#240A12] border border-[#5C1D2E]/50 text-[11px] text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                            />
                          </td>

                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              value={draft.description}
                              onChange={(e) => updateDraft({ description: e.target.value })}
                              placeholder="Episodes / description"
                              className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#240A12] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                            />
                          </td>

                          <td className="py-2.5 px-3">
                            <div className="space-y-1">
                              <select
                                value={draft.creatorId}
                                onChange={(e) => {
                                  const nextId = e.target.value;
                                  const matched = creatorsList.find((c) => c.creatorId === nextId);
                                  if (matched) {
                                    updateDraft({
                                      creatorId: matched.creatorId,
                                      creatorName: matched.displayName,
                                      creatorHandle: matched.handle,
                                    });
                                  } else {
                                    updateDraft({
                                      creatorId: '',
                                      creatorName: '',
                                    });
                                  }
                                }}
                                aria-label={`Assign creator profile for ${row.seriesName}`}
                                className="w-full min-h-[32px] px-2 rounded-lg bg-[#240A12] border border-indigo-500/30 text-[11px] text-indigo-100 focus:outline-none focus:border-indigo-400"
                              >
                                <option value="">Manual / No Profile</option>
                                {creatorsList.map((c) => (
                                  <option key={c.creatorId} value={c.creatorId}>
                                    {c.displayName} ({c.handle})
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                maxLength={64}
                                value={draft.creatorHandle}
                                onChange={(e) => updateDraft({ creatorHandle: e.target.value })}
                                placeholder="@CreatorName"
                                className="w-full min-h-[32px] px-2.5 rounded-lg bg-[#240A12] border border-indigo-500/35 text-xs text-indigo-200 placeholder:text-indigo-200/35 focus:outline-none focus:border-indigo-400"
                              />
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleQuickAddEpisodeToSeries(row.seriesName)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-[#5C1D2E]/50 bg-[#2A0C15] text-[#FDA4AF] hover:bg-[#231D0F] font-semibold text-[11px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Ep</span>
                              </button>
                              <button
                                type="button"
                                disabled={isRowSaving || isRowUploading}
                                onClick={() => void handleWsSaveRow(row, draft)}
                                className="min-h-[34px] px-3 rounded-lg gold-gradient-bg text-[#FFFFFF] font-bold text-[11px] hover:brightness-105 disabled:opacity-60 cursor-pointer"
                              >
                                {isRowSaving ? 'Saving...' : 'Save'}
                              </button>
                              <button
                                type="button"
                                disabled={deletingSectionName === row.seriesName}
                                onClick={() => void handleConfirmDeleteSection(row.seriesName)}
                                aria-label={`Delete series row ${row.seriesName}`}
                                className="min-h-[34px] px-2.5 rounded-lg border border-red-500/30 text-red-300 hover:bg-red-950/40 inline-flex items-center cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 0B. Approved Creator Profiles & Featured Creators Manager */}
            <section className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-5 border border-indigo-500/35">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#E11D48]" />
                  <h2 className="text-lg sm:text-xl font-display font-bold text-[#F1F5F9]">
                    Approved Creators &amp; Featured Directory ({creatorsList.length})
                  </h2>
                </div>
                <span className="text-[11px] font-mono-num text-indigo-300">
                  Review email applications, create creator profiles &amp; assign to series/episodes
                </span>
              </div>

              {creatorError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-950/90 border border-red-500/70 px-3.5 py-2.5 text-xs text-red-100 flex items-center justify-between gap-2"
                >
                  <span>{creatorError}</span>
                  <button
                    type="button"
                    onClick={() => setCreatorError(null)}
                    className="text-red-300 hover:text-white text-[11px] underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <form
                onSubmit={handleSaveCreatorProfile}
                className="rounded-xl bg-[#09090F] border border-indigo-500/30 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#FDA4AF]">
                    {editingCreatorId ? 'Edit Creator Profile' : '+ Create / Approve Creator Profile'}
                  </p>
                  {editingCreatorId && (
                    <button
                      type="button"
                      onClick={resetCreatorForm}
                      className="text-xs text-[#94A3B8] hover:text-white underline cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Creator Display Name *</label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={creatorNameInput}
                      onChange={(e) => setCreatorNameInput(e.target.value)}
                      placeholder="e.g. Maya Vance Studios"
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-indigo-300 font-medium">@Handle *</label>
                    <input
                      type="text"
                      required
                      maxLength={64}
                      value={creatorHandleInput}
                      onChange={(e) => setCreatorHandleInput(e.target.value)}
                      placeholder="e.g. @MayaVance"
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#0D0B0E] border border-indigo-500/35 text-xs text-[#F1F5F9] focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Avatar URL or Upload Image</label>
                    <div className="flex gap-1.5 items-center">
                      <input
                        type="text"
                        value={creatorAvatarInput}
                        onChange={(e) => setCreatorAvatarInput(e.target.value)}
                        placeholder="https://... avatar image URL"
                        className="flex-1 min-w-0 min-h-[40px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                      />
                      <label className="min-h-[40px] px-3 rounded-lg border border-[#5C1D2E]/50 bg-[#15120A] text-[#FDA4AF] hover:bg-[#1F1A0D] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingCreatorAvatar ? '...' : 'Upload'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingCreatorAvatar}
                          onChange={(e) => void handleCreatorAvatarUpload(e)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">TikTok Handle / URL</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={creatorTiktokInput}
                      onChange={(e) => setCreatorTiktokInput(e.target.value)}
                      placeholder="@creator or https://..."
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">YouTube Channel / @Handle</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={creatorYoutubeInput}
                      onChange={(e) => setCreatorYoutubeInput(e.target.value)}
                      placeholder="@channel or https://..."
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Instagram</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={creatorInstagramInput}
                      onChange={(e) => setCreatorInstagramInput(e.target.value)}
                      placeholder="@creator or https://..."
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">X / Twitter</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={creatorXInput}
                      onChange={(e) => setCreatorXInput(e.target.value)}
                      placeholder="@creator or https://..."
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Website / Portfolio</label>
                    <input
                      type="text"
                      maxLength={180}
                      value={creatorWebsiteInput}
                      onChange={(e) => setCreatorWebsiteInput(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
                  <div className="lg:col-span-6 space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Creator Bio (optional)</label>
                    <input
                      type="text"
                      maxLength={320}
                      value={creatorBioInput}
                      onChange={(e) => setCreatorBioInput(e.target.value)}
                      placeholder="Short creator intro shown on public profile..."
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                  <div className="lg:col-span-2 space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Featured Order</label>
                    <input
                      type="number"
                      min={0}
                      max={9999}
                      value={creatorFeaturedOrderInput}
                      onChange={(e) => setCreatorFeaturedOrderInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs font-mono-num text-[#F1F5F9]"
                    />
                  </div>
                  <div className="lg:col-span-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={creatorApprovedInput}
                          onChange={(e) => setCreatorApprovedInput(e.target.checked)}
                          className="accent-[#E11D48]"
                        />
                        <span className="text-[#FDA4AF] font-semibold">Approved</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={creatorFeaturedInput}
                          onChange={(e) => setCreatorFeaturedInput(e.target.checked)}
                          className="accent-[#E11D48]"
                        />
                        <span className="text-indigo-200 font-semibold">Featured</span>
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={savingCreator || uploadingCreatorAvatar}
                      className="min-h-[40px] px-4 rounded-xl gold-gradient-bg text-[#FFFFFF] font-bold text-xs inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-60 cursor-pointer"
                    >
                      {editingCreatorId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>
                        {savingCreator
                          ? 'Saving...'
                          : editingCreatorId
                            ? 'Save Creator'
                            : 'Publish Creator'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>

              {creatorsLoading ? (
                <p className="text-xs text-[#94A3B8]">Loading creator profiles...</p>
              ) : creatorsList.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  No creator profiles yet. When you approve an email applicant, add their Creator Profile above and assign them when uploading series or episodes.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] rounded-xl border border-[#5C1D2E]/50 bg-[#0D0B0E]">
                  {creatorsList.map((creator) => {
                    const linkedSeriesCount = existingSeriesCatalog.filter(
                      (s) =>
                        (s.creatorId && s.creatorId === creator.creatorId) ||
                        normalizeCreatorHandle(s.creatorHandle).toLowerCase() ===
                          normalizeCreatorHandle(creator.handle).toLowerCase()
                    ).length;
                    const linkedEpCount = episodes.filter(
                      (ep) =>
                        (ep.creatorId && ep.creatorId === creator.creatorId) ||
                        normalizeCreatorHandle(ep.creatorHandle).toLowerCase() ===
                          normalizeCreatorHandle(creator.handle).toLowerCase()
                    ).length;
                    return (
                      <div
                        key={creator.creatorId}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.02]"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#5C1D2E]/50 bg-indigo-950/60 flex items-center justify-center shrink-0">
                            {creator.avatarUrl ? (
                              <ResolvedThumb src={creator.avatarUrl} alt={creator.displayName} />
                            ) : (
                              <span className="font-display font-bold text-xs text-[#FDA4AF]">
                                {getCreatorInitials(creator.displayName, creator.handle)}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-[#F1F5F9] truncate">
                                {creator.displayName}
                              </span>
                              <span className="text-xs font-semibold text-indigo-300">
                                {creator.handle}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  creator.approved
                                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                                    : 'bg-zinc-800 text-zinc-300 border border-[#5C1D2E]/50'
                                }`}
                              >
                                {creator.approved ? 'Public' : 'Hidden'}
                              </span>
                              {creator.isFeatured && (
                                <span className="px-2 py-0.5 rounded bg-[#E11D48]/20 text-[#FDA4AF] border border-[#5C1D2E]/50 text-[10px] font-bold uppercase">
                                  Featured
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono-num text-[#94A3B8] truncate">
                              {linkedSeriesCount} Series · {linkedEpCount} Videos ·{' '}
                              {creator.followerCount.toLocaleString()} Followers
                              {creator.socialLinks?.tiktok ? ` · TikTok: ${creator.socialLinks.tiktok}` : ''}
                              {creator.socialLinks?.youtube ? ` · YT: ${creator.socialLinks.youtube}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={togglingCreatorActionId === `${creator.creatorId}:approved`}
                            onClick={() => void handleToggleCreatorFlag(creator, 'approved')}
                            className="min-h-[32px] px-2.5 rounded-lg border border-[#5C1D2E]/50 text-[11px] font-semibold text-[#F1F5F9] hover:border-[#E11D48]/50 cursor-pointer disabled:opacity-50"
                          >
                            {creator.approved ? 'Hide' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            disabled={togglingCreatorActionId === `${creator.creatorId}:isFeatured`}
                            onClick={() => void handleToggleCreatorFlag(creator, 'isFeatured')}
                            className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                              creator.isFeatured
                                ? 'border-[#E11D48]/60 bg-[#E11D48]/15 text-[#FDA4AF]'
                                : 'border-indigo-500/35 text-indigo-200 hover:border-indigo-400'
                            }`}
                          >
                            {creator.isFeatured ? 'Unfeature' : 'Feature'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEditCreator(creator)}
                            className="min-h-[32px] px-2.5 rounded-lg border border-[#5C1D2E]/50 text-[#FDA4AF] hover:bg-[#E11D48]/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingCreatorId === creator.creatorId}
                            onClick={() => void handleDeleteCreatorClick(creator)}
                            aria-label={`Delete creator ${creator.displayName}`}
                            className="min-h-[32px] px-2.5 rounded-lg border border-red-500/30 text-red-300 hover:bg-red-950/40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 1. Create Episode Sections / Categories */}
            <section className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-[#E11D48]" />
                <h2 className="text-lg font-display font-bold text-[#F1F5F9]">
                  Episode Sections &amp; Categories ({existingSeriesList.length})
                </h2>
              </div>
              <p className="text-xs text-[#94A3B8]">
                Create new drama sections manually, then add extra individual episodes into any section below.
              </p>

              <form onSubmit={handleCreateSectionSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={newSectionInput}
                  onChange={(e) => setNewSectionInput(e.target.value)}
                  placeholder="e.g. Royal Betrayal [Season 2]"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl gold-gradient-bg text-[#FFFFFF] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:brightness-105 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Create Section / Series</span>
                </button>
              </form>

              <div className="space-y-2">
                {existingSeriesList.map((sec) => {
                  const secId = toSeriesId(sec);
                  const count = episodes.filter((ep) => getEpisodeSeriesId(ep) === secId).length;
                  const isRenaming = renamingSection === sec;
                  const isConfirmingDelete = confirmDeleteSection === sec;
                  const isSelected = seriesSelect === sec;

                  return (
                    <div
                      key={sec}
                      className={`rounded-xl bg-[#0D0B0E] border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs transition-colors ${
                        isSelected ? 'border-[#E11D48]/65' : 'border-[#5C1D2E]/50'
                      }`}
                    >
                      {isRenaming ? (
                        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
                          <input
                            type="text"
                            maxLength={60}
                            value={renameSectionValue}
                            onChange={(e) => setRenameSectionValue(e.target.value)}
                            className="flex-1 min-w-[160px] min-h-[36px] px-3 rounded-lg bg-[#0D0B0E] border border-[#E11D48]/50 text-xs text-[#F1F5F9] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleConfirmRenameSection(sec)}
                            className="min-h-[36px] px-3 rounded-lg gold-gradient-bg text-[#FFFFFF] font-bold"
                          >
                            Save Name
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingSection(null)}
                            className="min-h-[36px] px-3 rounded-lg border border-[#5C1D2E]/50 text-[#94A3B8]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSelectSeriesInForm(sec)}
                            className="flex items-center gap-2 min-w-0 text-left hover:text-[#FDA4AF]"
                          >
                            <span className="font-semibold text-[#F1F5F9] truncate">{sec}</span>
                            <span className="font-mono-num text-[#FDA4AF] shrink-0">
                              ({count} {count === 1 ? 'ep' : 'eps'})
                            </span>
                            {isSelected && (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFFFFF] gold-gradient-bg px-1.5 py-0.5 rounded">
                                Selected
                              </span>
                            )}
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingSection(sec);
                                setRenameSectionValue(sec);
                                setConfirmDeleteSection(null);
                              }}
                              aria-label={`Rename section ${sec}`}
                              className="min-h-[34px] px-2.5 rounded-lg border border-[#5C1D2E]/50 text-[#FDA4AF] hover:bg-[#E11D48]/10 inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Rename</span>
                            </button>

                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmDeleteSection(sec)}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white font-bold"
                                >
                                  Confirm Delete{count > 0 ? ` (+${count} eps)` : ''}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteSection(null)}
                                  className="min-h-[34px] px-2 rounded-lg border border-[#5C1D2E]/50 text-[#94A3B8]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  if (count === 0) {
                                    void handleConfirmDeleteSection(sec);
                                  } else {
                                    setConfirmDeleteSection(sec);
                                  }
                                }}
                                aria-label={`Delete section ${sec}`}
                                className="min-h-[34px] px-2.5 rounded-lg border border-red-500/30 text-red-300 hover:bg-red-950/40 inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 2. Add / Edit / Upload Episodes */}
            <section
              ref={episodeFormRef}
              className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#E11D48]" />
                  <h2 className="text-lg font-display font-bold text-[#F1F5F9]">
                    {editingEpisodeId
                      ? 'Edit Episode'
                      : `Manage Episodes (${episodes.length})`}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={restoringDefaults}
                    onClick={() => void handleRestoreDefaults()}
                    className="min-h-[38px] px-3 rounded-lg border border-red-500/35 text-red-200 hover:bg-red-950/35 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {restoringDefaults ? 'Syncing...' : 'Sync Firestore Catalog'}
                    </span>
                  </button>
                  {editingEpisodeId && (
                    <button
                      type="button"
                      onClick={() => resetEpisodeForm()}
                      className="text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </div>

              <form onSubmit={handleSubmitEpisode} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {adminError && (
                  <div
                    role="alert"
                    className="col-span-full rounded-xl bg-red-950/90 border border-red-500/80 p-4 text-xs sm:text-sm text-red-100 flex items-start gap-3 shadow-lg shadow-red-950/40"
                  >
                    <div className="p-1 rounded-full bg-red-500/20 text-red-400 shrink-0 mt-0.5">
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="font-bold text-red-200 block mb-0.5">Upload / Save Error:</span>
                      <span className="break-words text-red-100 leading-relaxed">{adminError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdminError(null)}
                      className="text-red-400 hover:text-red-200 text-xs px-2 py-1 rounded bg-red-900/60 hover:bg-red-800/80 transition-colors shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
                {/* Content Type Toggle: Series Episode vs Lobby Movie */}
                <div className="sm:col-span-2 rounded-xl bg-[#141209] border border-[#5C1D2E]/50 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-[#FDA4AF]" />
                    <span className="text-xs font-bold text-white">Content Type:</span>
                  </div>
                  <div className="inline-flex rounded-xl bg-black/60 border border-[#5C1D2E]/50 p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => setAdminContentType('series')}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                        adminContentType === 'series'
                          ? 'gold-gradient-bg text-[#FFFFFF] shadow'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Series Episode</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminContentType('lobby_movie')}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                        adminContentType === 'lobby_movie'
                          ? 'gold-gradient-bg text-[#FFFFFF] shadow'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>🎬 Lobby Movie</span>
                    </button>
                  </div>
                </div>

                {adminContentType === 'lobby_movie' ? (
                  <div className="sm:col-span-2 rounded-xl bg-[#0D0B07] border border-[#5C1D2E]/50 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[#FDA4AF]">
                          Movie Title *
                        </label>
                        <input
                          type="text"
                          required
                          value={epTitle}
                          onChange={(e) => setEpTitle(e.target.value)}
                          placeholder="e.g. Cyber Valhalla"
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm font-medium text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[#FDA4AF]">
                          Genre / Category *
                        </label>
                        <select
                          value={epCategory}
                          onChange={(e) => setEpCategory(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                        >
                          {['Romance', 'Horror', 'Thriller', 'Sci-Fi', 'Drama', 'Action', 'Mystery'].map((cat) => (
                            <option key={`movie-cat-${cat}`} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#FDA4AF]">
                        Duration (e.g. 1h 45m) *
                      </label>
                      <input
                        type="text"
                        required
                        value={epDuration}
                        onChange={(e) => setEpDuration(e.target.value)}
                        placeholder="1h 45m"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                      />
                    </div>
                  </div>
                ) : (
                  /* Step 1: Choose Target Series & Category First */
                  <div className="sm:col-span-2 rounded-xl bg-[#0D0B07] border border-[#5C1D2E]/50 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="ep-series-select"
                        className="text-xs font-semibold text-[#FDA4AF]"
                      >
                        1. Select Existing Series (or Create New)
                      </label>
                      <select
                        id="ep-series-select"
                        value={seriesSelect}
                        onChange={(e) => handleSelectSeriesInForm(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm font-medium text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                      >
                        {existingSeriesCatalog.map((item) => (
                          <option key={item.seriesId} value={item.seriesName}>
                            {item.seriesName} ({item.episodeCount}{' '}
                            {item.episodeCount === 1 ? 'ep' : 'eps'} · {item.category})
                          </option>
                        ))}
                        <option value={NEW_SERIES_OPTION}>+ Create a new series...</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="ep-category-select"
                        className="text-xs font-semibold text-[#FDA4AF]"
                      >
                        2. Genre / Category Row
                      </label>
                      <select
                        id="ep-category-select"
                        value={epCategory}
                        onChange={(e) => {
                          setEpCategory(e.target.value);
                          setEpCategoryManual(true);
                        }}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                      >
                        {DRAMA_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                        {!DRAMA_CATEGORIES.includes(epCategory as (typeof DRAMA_CATEGORIES)[number]) && (
                          <option value={epCategory}>{epCategory}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  {seriesSelect === NEW_SERIES_OPTION ? (
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#FDA4AF]">New Series Name *</label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={customSeriesName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomSeriesName(val);
                          if (!epCategoryManual) {
                            setEpCategory(inferEpisodeCategory(val, epTitle));
                          }
                        }}
                        placeholder="e.g. Midnight Vows"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                      />
                    </div>
                  ) : selectedCatalogSeries ? (
                    <div className="rounded-lg bg-[#0D0B0E]/85 border border-[#5C1D2E]/50 p-3 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-[#F1F5F9] font-medium truncate">
                            Selected Series:{' '}
                            <span className="text-[#FDA4AF] font-semibold">
                              {selectedCatalogSeries.seriesName}
                            </span>{' '}
                            <span className="text-[10px] font-mono-num text-[#94A3B8]">
                              ({selectedCatalogSeries.episodes.length}{' '}
                              {selectedCatalogSeries.episodes.length === 1 ? 'ep' : 'eps'})
                            </span>
                          </p>
                          <p className="text-[11px] text-[#94A3B8]">
                            {selectedCatalogSeries.episodes.length > 0
                              ? 'Manage or remove individual episodes below without deleting the whole series.'
                              : 'No episodes yet — publish Episode 1 below.'}
                          </p>
                        </div>
                        {!editingEpisodeId && (
                          <span className="px-2.5 py-1 rounded-md bg-[#E11D48]/15 border border-[#5C1D2E]/50 font-mono-num text-[11px] font-bold text-[#FDA4AF] shrink-0">
                            Next: {selectedCatalogSeries.nextEpLabel}
                          </span>
                        )}
                      </div>

                      {selectedCatalogSeries.episodes.length > 0 && (
                        <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.06] rounded-lg border border-[#5C1D2E]/50 bg-[#0B0B10]">
                          {selectedCatalogSeries.episodes.map((ep) => {
                            const thumb = resolveEpisodeCover(ep);
                            const rawVid = (ep.videoUrl || ep.youtubeUrl || '').trim();
                            const isDeletingThis = deletingEpisodeId === ep.id;
                            return (
                              <div
                                key={ep.id}
                                className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 hover:bg-white/[0.02]"
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <div className="w-12 h-8 rounded overflow-hidden border border-[#5C1D2E]/50 shrink-0 bg-[#0D0B0E]">
                                    <ResolvedThumb src={thumb} alt={ep.title} />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-[#F1F5F9] truncate">
                                      <span className="font-mono-num text-[#FDA4AF] mr-1.5">
                                        {ep.episodeLabel}
                                      </span>
                                      {ep.title}
                                    </p>
                                    <p className="text-[10px] font-mono-num text-[#94A3B8] truncate">
                                      {rawVid || 'No video URL'}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditEpisode(ep)}
                                    className="min-h-[32px] px-2.5 rounded-lg border border-[#5C1D2E]/50 text-[#FDA4AF] hover:bg-[#E11D48]/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeletingThis}
                                    onClick={() => void handleDeleteEpisodeClick(ep)}
                                    aria-label={`Delete episode ${ep.episodeLabel} ${ep.title}`}
                                    className="min-h-[32px] px-2.5 rounded-lg bg-red-600/20 border border-red-500/50 text-red-200 hover:bg-red-600 hover:text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>{isDeletingThis ? 'Deleting...' : 'Delete'}</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
                )}

                {/* Video URL OR Local Video Upload */}
                <div className="sm:col-span-2 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="ep-video-url"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FDA4AF]"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>
                        Episode Video (YouTube, Dailymotion, Vimeo, Archive.org, .mp4/.m3u8, or Upload)
                      </span>
                    </label>
                    {extractedPlaylistId ? (
                      <span className="font-mono-num text-[11px] font-semibold text-[#FDA4AF]">
                        YouTube Playlist Ready
                      </span>
                    ) : extractedVideoId ? (
                      <span className="font-mono-num text-[11px] text-[#FDA4AF]">
                        YouTube ID: {extractedVideoId}
                      </span>
                    ) : epVideoUrl.trim() ? (
                      <span className="font-mono-num text-[11px] text-[#FDA4AF]">
                        {describeVideoSourceLabel(epVideoUrl)} Ready
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="ep-video-url"
                      type="text"
                      value={epVideoUrl}
                      onChange={(e) => setEpVideoUrl(e.target.value)}
                      placeholder="Paste YouTube, Dailymotion (dai.ly), Vimeo, Internet Archive, .mp4, or .m3u8 URL"
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                    <label className="min-h-[44px] px-4 rounded-xl border border-[#5C1D2E]/50 bg-[#15120A] text-[#FDA4AF] hover:bg-[#1F1A0D] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingVideo ? 'Uploading...' : 'Upload Video'}</span>
                      <input
                        type="file"
                        accept="video/*"
                        onChange={(e) => void handleVideoUpload(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                {/* Poster URL OR 2:3 Firebase Storage Upload + Live Preview */}
                <div className="sm:col-span-2 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-4 space-y-2.5">
                  <label
                    htmlFor="ep-cover-url"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FDA4AF]"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Series / Episode Poster (posterUrl — Direct URL or Upload 2:3 Image)</span>
                  </label>

                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                    <input
                      id="ep-cover-url"
                      type="text"
                      value={epCoverUrl}
                      onChange={(e) => setEpCoverUrl(e.target.value)}
                      placeholder="https://... poster image URL (or leave blank to auto-fetch YouTube maxresdefault.jpg)"
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                    <label className="min-h-[44px] px-4 rounded-xl border border-[#5C1D2E]/50 bg-[#15120A] text-[#FDA4AF] hover:bg-[#1F1A0D] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingThumb ? 'Uploading 2:3...' : 'Upload 2:3 Poster'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingThumb}
                        onChange={(e) => void handleThumbUpload(e)}
                        className="sr-only"
                      />
                    </label>
                    <div className="w-14 aspect-[2/3] rounded-lg overflow-hidden border border-[#5C1D2E]/50 bg-[#0D0B0E] shrink-0 mx-auto sm:mx-0">
                      <ResolvedThumb src={previewThumb} alt="Poster preview" />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#94A3B8]">Episode Number</label>
                  <input
                    type="text"
                    required
                    value={epLabel}
                    onChange={(e) => setEpLabel(e.target.value)}
                    placeholder="EP 02"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm font-mono-num text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-[#94A3B8]">Episode Title (optional)</label>
                  <input
                    type="text"
                    value={epTitle}
                    onChange={(e) => setEpTitle(e.target.value)}
                    placeholder={`e.g. ${selectedCatalogSeries?.nextEpLabel || 'EP 01'} — Secret Witness`}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Coin Reward</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={5000}
                      value={epReward}
                      onChange={(e) => setEpReward(e.target.value)}
                      placeholder="100"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] font-mono-num focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Duration</label>
                    <input
                      type="text"
                      value={epDuration}
                      onChange={(e) => setEpDuration(e.target.value)}
                      placeholder="Watch 30s+"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="ep-start-time" className="text-[11px] text-[#94A3B8]">
                      Start At (seconds)
                    </label>
                    <input
                      id="ep-start-time"
                      type="number"
                      min={0}
                      max={86400}
                      value={epStartTime}
                      onChange={(e) => setEpStartTime(e.target.value)}
                      placeholder="28"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm font-mono-num text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">
                      Optional Sponsor URL override
                    </label>
                    <input
                      type="text"
                      value={epSponsorUrl}
                      onChange={(e) => setEpSponsorUrl(e.target.value)}
                      placeholder="Leave blank to use global Sponsor Ad URL"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="ep-creator-profile" className="text-[11px] font-medium text-indigo-300">
                      Assign Creator Profile
                    </label>
                    <select
                      id="ep-creator-profile"
                      value={epCreatorId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setEpCreatorId(nextId);
                        const matched = creatorsList.find((c) => c.creatorId === nextId);
                        if (matched) {
                          setEpCreatorName(matched.displayName);
                          setEpCreatorHandle(matched.handle);
                        } else {
                          setEpCreatorName('');
                        }
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#0D0B0E] border border-indigo-500/35 text-sm text-indigo-100 focus:outline-none focus:border-indigo-400"
                    >
                      <option value="">Manual @handle / None</option>
                      {creatorsList.map((c) => (
                        <option key={c.creatorId} value={c.creatorId}>
                          {c.displayName} ({c.handle}){!c.approved ? ' [Hidden]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="ep-creator-handle" className="text-[11px] font-medium text-indigo-300">
                      Creator Handle (optional)
                    </label>
                    <input
                      id="ep-creator-handle"
                      type="text"
                      maxLength={64}
                      value={epCreatorHandle}
                      onChange={(e) => setEpCreatorHandle(e.target.value)}
                      placeholder="e.g. @CreatorName"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-indigo-500/35 text-sm text-[#F1F5F9] placeholder:text-indigo-200/40 focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Short Synopsis</label>
                    <input
                      type="text"
                      value={epSynopsis}
                      onChange={(e) => setEpSynopsis(e.target.value)}
                      placeholder="Brief dramatic hook for viewers"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                    />
                  </div>
                </div>

                {/* Instant Visual Preview Before Publishing (Thumbnail + Playable Video) */}
                <div className="sm:col-span-2 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#FDA4AF]">
                      Live Episode Media Preview (Before Publishing)
                    </span>
                    <span className="text-[11px] font-mono-num text-[#FDA4AF]">
                      {resolvedSeriesName || 'Select Section'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    <div className="md:col-span-4 space-y-1.5">
                      <p className="text-[11px] text-[#94A3B8]">
                        2:3 Series Card Poster Preview
                      </p>
                      <div className="w-full max-w-[170px] aspect-[2/3] rounded-xl overflow-hidden border border-[#5C1D2E]/50 bg-[#0D0B0E]">
                        <ResolvedThumb src={previewThumb} alt={epTitle || 'Poster Preview'} />
                      </div>
                    </div>
                    <div className="md:col-span-8 space-y-1.5">
                      <p className="text-[11px] text-[#94A3B8]">Video Player Preview</p>
                      <div className="aspect-video w-full rounded-xl overflow-hidden border border-[#5C1D2E]/50 bg-black">
                        <AdminVideoPreview videoUrl={epVideoUrl} title={epTitle} />
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingEp || uploadingThumb || uploadingVideo}
                  className="sm:col-span-2 min-h-[48px] px-4 rounded-xl gold-gradient-bg text-[#FFFFFF] font-bold text-sm inline-flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  {editingEpisodeId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>
                    {savingEp
                      ? 'Saving...'
                      : editingEpisodeId
                        ? 'Save Episode Changes'
                        : '+ Publish Episode'}
                  </span>
                </button>
              </form>

              {/* Published Episodes List (with inline Thumbnail + Video verification preview) */}
              {/* Published Lobby Movies Management Shelf */}
              {episodes.filter((ep) => ep.isLobbyMovie).length > 0 && (
                <div className="mb-6 rounded-2xl bg-[#110e08] border border-[#5C1D2E]/50 p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-lg gold-gradient-bg text-[#FFFFFF] flex items-center justify-center font-bold text-sm">
                        🎬
                      </span>
                      <h3 className="text-sm font-bold text-[#FDA4AF]">Published Lobby Movies</h3>
                    </div>
                    <span className="text-xs font-mono-num text-rose-200">
                      {episodes.filter((ep) => ep.isLobbyMovie).length} Movies
                    </span>
                  </div>
                  <div className="divide-y divide-white/[0.06] border-t border-[#5C1D2E]/50">
                    {episodes.filter((ep) => ep.isLobbyMovie).map((movie) => {
                      const thumb = resolveEpisodeCover(movie);
                      const rawVid = (movie.videoUrl || movie.youtubeUrl || '').trim();
                      const isDeletingThis = deletingEpisodeId === movie.id;
                      return (
                        <div key={movie.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-14 h-20 rounded-lg overflow-hidden border border-[#5C1D2E]/50 shrink-0 bg-[#08080B]">
                              <ResolvedThumb src={thumb} alt={movie.title} />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-sm font-semibold text-[#F1F5F9] truncate">{movie.title}</p>
                              <p className="text-xs text-[#94A3B8] truncate">
                                Genre: <span className="text-[#FDA4AF] font-medium">{movie.category || 'Romance'}</span> · Duration: {movie.duration || '1h 45m'} · +{movie.rewardCoins} Coins
                              </p>
                              <p className="text-[10px] font-mono-num text-zinc-500 truncate">{rawVid}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditEpisode(movie)}
                              className="min-h-[34px] px-3 rounded-lg border border-[#5C1D2E]/50 text-[#FDA4AF] hover:bg-[#E11D48]/10 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={isDeletingThis}
                              onClick={() => void handleDeleteEpisodeClick(movie)}
                              className="min-h-[34px] px-3 rounded-lg bg-red-600/20 border border-red-500/50 text-red-200 hover:bg-red-600 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{isDeletingThis ? 'Deleting...' : 'Delete'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="divide-y divide-white/[0.06] border-t border-[#5C1D2E]/50">
                {episodes.map((ep) => {
                  const thumb = resolveEpisodeCover(ep);
                  const rawVid = (ep.videoUrl || ep.youtubeUrl || '').trim();
                  const vidKind = describeVideoSourceLabel(rawVid);
                  const isPreviewOpen = previewPublishedId === ep.id;

                  return (
                    <div key={ep.id} className="py-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-20 h-12 rounded-lg overflow-hidden border border-[#5C1D2E]/50 shrink-0 bg-[#08080B]">
                            <ResolvedThumb src={thumb} alt={ep.title} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#F1F5F9] truncate">
                              {ep.title}
                            </p>
                            <p className="text-xs text-[#94A3B8] truncate">
                              {ep.series} · {inferEpisodeCategory(ep.series, ep.title, ep.category)} · {ep.episodeLabel} · +{ep.rewardCoins} Coins · {vidKind}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPublishedId(isPreviewOpen ? null : ep.id)
                            }
                            className="min-h-[38px] px-3 rounded-lg border border-[#5C1D2E]/50 text-[#FDA4AF] hover:border-[#E11D48]/50 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Video className="w-3.5 h-3.5 text-[#E11D48]" />
                            <span>{isPreviewOpen ? 'Hide Preview' : 'Preview'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEditEpisode(ep)}
                            aria-label={`Edit ${ep.title}`}
                            className="min-h-[38px] px-3 rounded-lg border border-[#5C1D2E]/50 text-[#FDA4AF] hover:bg-[#E11D48]/10 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingEpisodeId === ep.id}
                            onClick={() => void handleDeleteEpisodeClick(ep)}
                            aria-label={`Delete ${ep.title}`}
                            className="min-h-[38px] px-3 rounded-lg border border-red-500/25 text-red-300 hover:bg-red-950/40 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{deletingEpisodeId === ep.id ? 'Deleting...' : 'Delete'}</span>
                          </button>
                        </div>
                      </div>

                      {isPreviewOpen && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3">
                          <div className="aspect-video rounded-lg overflow-hidden border border-[#5C1D2E]/50">
                            <ResolvedThumb src={thumb} alt={ep.title} />
                          </div>
                          <div className="aspect-video rounded-lg overflow-hidden border border-[#5C1D2E]/50 bg-black">
                            <AdminVideoPreview videoUrl={rawVid} title={ep.title} />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3. Site Settings: Sponsor URL, WhatsApp Channel URL & Embedded Ad Slot */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="obsidian-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#E11D48]" />
                  <h2 className="text-base font-display font-bold text-[#F1F5F9]">
                    Sponsor Ad URL
                  </h2>
                </div>
                <form onSubmit={handleSaveSponsorUrl} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    required
                    value={sponsorUrlInput}
                    onChange={(e) => setSponsorUrlInput(e.target.value)}
                    placeholder="https://uplcm.com/4/12320047"
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                  />
                  <button
                    type="submit"
                    disabled={savingUrl}
                    className="min-h-[44px] px-5 rounded-xl gold-gradient-bg text-[#FFFFFF] font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:brightness-105 disabled:opacity-60"
                  >
                    {savingUrl ? 'Saving...' : 'Update URL'}
                  </button>
                </form>
              </div>

              <div className="obsidian-card rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-[#E11D48]" />
                    <h2 className="text-base font-display font-bold text-[#F1F5F9]">
                      Site Settings · WhatsApp Channel URL
                    </h2>
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">Boost &amp; Earn (+500)</span>
                </div>
                <form
                  onSubmit={handleSaveWhatsappChannelUrl}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <input
                    type="url"
                    required
                    value={whatsappChannelUrlInput}
                    onChange={(e) => setWhatsappChannelUrlInput(e.target.value)}
                    placeholder={DEFAULT_WHATSAPP_CHANNEL_URL}
                    aria-label="WhatsApp Channel URL"
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                  />
                  <button
                    type="submit"
                    disabled={savingWhatsappUrl}
                    className="min-h-[44px] px-5 rounded-xl gold-gradient-bg text-[#FFFFFF] font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:brightness-105 disabled:opacity-60 cursor-pointer"
                  >
                    {savingWhatsappUrl ? 'Saving...' : 'Update Link'}
                  </button>
                </form>
              </div>

              <div className="obsidian-card rounded-2xl p-5 space-y-3 lg:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Video className="w-4 h-4 text-[#E11D48]" />
                    <h2 className="text-base font-display font-bold text-[#F1F5F9]">
                      Site Settings · TikTok Handle
                    </h2>
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">Boost &amp; Earn (+500)</span>
                </div>
                <form
                  onSubmit={handleSaveTiktokHandle}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <div className="flex-1 min-w-0 flex items-center rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 focus-within:border-[#E11D48] overflow-hidden">
                    <span className="pl-3.5 pr-1 text-xs sm:text-sm font-mono-num text-[#94A3B8] whitespace-nowrap select-none shrink-0">
                      https://tiktok.com/@
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={64}
                      value={tiktokHandleInput}
                      onChange={(e) => setTiktokHandleInput(e.target.value)}
                      placeholder={DEFAULT_TIKTOK_HANDLE}
                      aria-label="TikTok Handle"
                      className="flex-1 min-w-0 min-h-[44px] pr-3.5 bg-transparent text-sm text-[#F1F5F9] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingTiktokHandle}
                    className="min-h-[44px] px-5 rounded-xl gold-gradient-bg text-[#FFFFFF] font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:brightness-105 disabled:opacity-60 cursor-pointer"
                  >
                    {savingTiktokHandle ? 'Saving...' : 'Update Handle'}
                  </button>
                </form>
              </div>

              <div className="obsidian-card rounded-2xl p-5 space-y-3 lg:col-span-2">
                <div className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-[#E11D48]" />
                  <h2 className="text-base font-display font-bold text-[#F1F5F9]">
                    Extra Embedded Ad HTML
                  </h2>
                </div>
                <form onSubmit={handleSaveEmbeddedAd} className="space-y-2.5">
                  <textarea
                    rows={2}
                    maxLength={8000}
                    value={embeddedAdInput}
                    onChange={(e) => setEmbeddedAdInput(e.target.value)}
                    placeholder='<script src="https://..."></script> or HTML ad banner markup'
                    className="w-full p-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs font-mono text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEmbeddedAdInput(DEFAULT_REAL_AD_SCRIPT)}
                      className="min-h-[38px] px-3 rounded-xl border border-[#5C1D2E]/50 text-xs font-medium text-[#FDA4AF] hover:bg-[#E11D48]/10"
                    >
                      Use Default 320x50 Script
                    </button>
                    {embeddedAdInput && (
                      <button
                        type="button"
                        onClick={() => setEmbeddedAdInput('')}
                        className="min-h-[38px] px-3 rounded-xl border border-[#5C1D2E]/50 text-xs text-[#94A3B8] hover:text-[#F1F5F9]"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={savingEmbed}
                      className="min-h-[38px] px-4 rounded-xl gold-gradient-bg text-[#FFFFFF] font-semibold text-xs hover:brightness-105 disabled:opacity-60"
                    >
                      {savingEmbed ? 'Saving...' : 'Save Embed'}
                    </button>
                  </div>
                </form>
              </div>
            </section>

            {/* 4. Secret Mystery Vault (12-Box Cycle), Ticker & Sunday Pool Controls */}
            <section className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gift className="w-4 h-4 text-[#E11D48]" />
                  <h2 className="text-base sm:text-lg font-display font-bold text-[#F1F5F9]">
                    Secret Mystery Vault ({MYSTERY_CYCLE_BOXES}-Box Coin Cycle) &amp; Sunday Pool Controls
                  </h2>
                </div>
                <span className="text-[11px] font-mono-num text-[#FDA4AF]">
                  Box #11: +1,000 Coins Jackpot · Auto-reset after 12 boxes · Gmail: {ADMIN_NOTIFICATION_EMAIL}
                </span>
              </div>

              <form
                onSubmit={handleSaveVaultAndRollover}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <div className="space-y-1">
                  <label className="text-[11px] text-[#94A3B8]">Sunday Coin Pool Base Units (x1,000 Coins)</label>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={poolPrizeInput}
                    onChange={(e) => setPoolPrizeInput(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm font-mono-num text-[#F1F5F9]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[#94A3B8]">Rollover From Last Week (Units)</label>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={rolloverInput}
                    onChange={(e) => setRolloverInput(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-sm font-mono-num text-[#F1F5F9]"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingVaultConfig}
                    className="min-h-[40px] px-4 rounded-xl gold-gradient-bg text-[#FFFFFF] text-xs font-bold hover:brightness-105 disabled:opacity-60"
                  >
                    Save Pool Settings
                  </button>
                  <button
                    type="button"
                    disabled={savingVaultConfig}
                    onClick={() => void handleForceSundayResetNow()}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#2A1F0B] border border-[#FDA4AF]/60 text-[#FDA4AF] hover:bg-[#3A2B0E] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Force Sunday Reset Now</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingVaultConfig}
                    onClick={() => void handleQuickTestRollover()}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#5C1D2E]/50 text-[#FDA4AF] hover:bg-[#E11D48]/10 text-xs font-semibold"
                  >
                    Trigger Test Rollover (+50,000 Coins)
                  </button>
                  <button
                    type="button"
                    disabled={savingVaultConfig}
                    onClick={() => void handleResetPoolBase()}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#5C1D2E]/50 text-[#94A3B8] hover:text-[#F1F5F9] text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Pool to 50,000 Coins</span>
                  </button>
                </div>
              </form>

              <form
                onSubmit={handleSaveLiveTicker}
                className="pt-3 border-t border-[#5C1D2E]/50 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#FDA4AF]">
                      Live &ldquo;Recent Winners&rdquo; Ticker
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Toggle or customize displayed winner names on the Home screen.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tickerEnabledInput}
                    onClick={() => setTickerEnabledInput((v) => !v)}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                      tickerEnabledInput
                        ? 'bg-[#E11D48] border-[#FDA4AF]'
                        : 'bg-[#240A12] border-[#5C1D2E]/50'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                        tickerEnabledInput
                          ? 'translate-x-6 bg-[#FFFFFF]'
                          : 'translate-x-1 bg-[#94A3B8]'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={tickerNamesInput}
                    onChange={(e) => setTickerNamesInput(e.target.value)}
                    placeholder="Thabo_M, Lerato_K, Sipho_ZN, Zanele_99"
                    className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                  />
                  <button
                    type="submit"
                    disabled={savingTicker}
                    className="min-h-[40px] px-4 rounded-xl border border-[#5C1D2E]/50 text-[#FDA4AF] hover:bg-[#E11D48]/10 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                  >
                    {savingTicker ? 'Saving...' : 'Save Ticker'}
                  </button>
                </div>
              </form>

              <div className="pt-3 border-t border-[#5C1D2E]/50 space-y-2">
                <p className="text-xs font-semibold text-[#FDA4AF]">
                  Mystery Vault Log ({mysteryWinners.length})
                </p>
                {mysteryWinners.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">
                    No legacy Mystery Vault voucher winners recorded.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] max-h-44 overflow-y-auto">
                    {mysteryWinners.map((w) => (
                      <div
                        key={w.id}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#F1F5F9]">{w.username}</span>
                          <span className="text-[#94A3B8]"> · {w.contact}</span>
                        </div>
                        <div className="flex items-center gap-2 font-mono-num shrink-0">
                          <span className="text-[#FDA4AF] font-bold">{w.voucherCode}</span>
                          <span className="text-[#94A3B8]">
                            {w.createdAt?.toDate
                              ? w.createdAt.toDate().toLocaleDateString()
                              : w.createdAtMs
                                ? new Date(w.createdAtMs).toLocaleDateString()
                                : 'Just now'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#5C1D2E]/50 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#FDA4AF]">
                    Prize Wins &amp; Sunday Pool Payouts (`prize_wins`: {prizeWins.length})
                  </p>
                  <span className="text-[11px] text-[#94A3B8] inline-flex items-center gap-1">
                    <Mail className="w-3 h-3 text-[#E11D48]" />
                    <span>Auto-emails {ADMIN_NOTIFICATION_EMAIL}</span>
                  </span>
                </div>
                {prizeWins.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">
                    No Sunday Pool prize wins recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] max-h-52 overflow-y-auto">
                    {prizeWins.map((win) => (
                      <div
                        key={win.id}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F1F5F9] truncate">
                            {win.username}{' '}
                            <span className="text-[11px] font-normal text-[#94A3B8]">
                              · {win.summary}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#94A3B8] font-mono-num">
                            {win.prizeType} {win.voucherCode ? `· ${win.voucherCode}` : ''}{' '}
                            {win.contact ? `· ${win.contact}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 font-mono-num shrink-0">
                          {win.coinsAwarded > 0 && (
                            <span className="text-[#FDA4AF]">
                              +{win.coinsAwarded.toLocaleString()} Coins
                            </span>
                          )}
                          <span className="text-[#94A3B8]">
                            {win.createdAt?.toDate
                              ? win.createdAt.toDate().toLocaleDateString()
                              : win.createdAtMs
                                ? new Date(win.createdAtMs).toLocaleDateString()
                                : 'Just now'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* VIP Watch Room Codes Generator (Firestore promo_codes · Midnight Navy, Electric Violet & Neon Cyan) */}
            <section className="rounded-2xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-5 sm:p-6 space-y-4 shadow-[0_18px_50px_rgba(6,10,24,0.8)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-orange-600 text-[10px] font-black uppercase tracking-wider text-white">
                      <Tv className="w-3 h-3" />
                      <span>VIP Host Pass</span>
                    </span>
                    <h2 className="text-base sm:text-lg font-display font-bold text-white">
                      VIP Watch Room Codes
                    </h2>
                  </div>
                  <p className="text-xs text-slate-400">
                    Create $0.00 bypass codes for Custom Movie / VIP Host Watch Party rooms in Firestore.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-rose-500/10 border border-[#5C1D2E]/50 text-[11px] font-mono-num font-bold text-rose-300 shrink-0">
                  {vipWatchCodes.filter((c) => c.active && c.usesLeft > 0).length} Active Codes
                </span>
              </div>

              {vipWatchCodeError && (
                <div className="rounded-xl bg-rose-950/60 border border-rose-500/45 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{vipWatchCodeError}</span>
                </div>
              )}

              <form onSubmit={handleGenerateVipWatchCode} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5 space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-300">
                      VIP Code
                    </label>
                    <div className="flex items-center gap-2 w-full">
                      <input
                        type="text"
                        value={vipWatchCodeInput}
                        onChange={(e) =>
                          setVipWatchCodeInput(normalizeVipWatchPromoCode(e.target.value))
                        }
                        placeholder="e.g. DW-VIP-777"
                        className="min-w-0 flex-1 min-h-[42px] px-3 rounded-xl bg-[#060913] border border-[#5C1D2E]/50 focus:border-rose-400 focus:outline-none text-xs font-mono-num font-bold text-white uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => setVipWatchCodeInput(generateRandomVipWatchCode())}
                        className="shrink-0 min-h-[42px] px-3.5 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/50 text-xs font-bold text-rose-200 whitespace-nowrap cursor-pointer transition"
                      >
                        Random
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-3 space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Max Uses
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={vipWatchMaxUsesInput}
                      onChange={(e) => setVipWatchMaxUsesInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#060913] border border-[#5C1D2E]/50 focus:border-rose-400 focus:outline-none text-xs font-mono-num font-bold text-white"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {[1, 5, 25, 100].map((preset) => {
                        const selected = Number(vipWatchMaxUsesInput) === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setVipWatchMaxUsesInput(String(preset))}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-mono-num font-bold border cursor-pointer transition ${
                              selected
                                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                                : 'bg-white/[0.04] border-[#5C1D2E]/50 text-slate-400 hover:text-white hover:border-[#5C1D2E]/50'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sm:col-span-4 space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Creator Note (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={vipWatchNoteInput}
                      onChange={(e) => setVipWatchNoteInput(e.target.value)}
                      placeholder="e.g. Creator partner @alex"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#060913] border border-[#5C1D2E]/50 focus:border-rose-400 focus:outline-none text-xs text-white placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingVipWatchCode}
                    className="w-full sm:w-auto min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-rose-600 via-rose-600 to-orange-500 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 hover:brightness-110 disabled:opacity-60 cursor-pointer shadow-[0_8px_24px_rgba(225,29,72,0.35)] transition"
                  >
                    {savingVipWatchCode ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving Code...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>Generate VIP Code</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              <div className="pt-3 border-t border-[#5C1D2E]/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-rose-300">
                    Saved VIP Watch Room Codes ({vipWatchCodes.length})
                  </p>
                  {vipWatchCodesLoading && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Loader2 className="w-3 h-3 animate-spin text-rose-400" />
                      <span>Syncing...</span>
                    </span>
                  )}
                </div>

                {!vipWatchCodesLoading && vipWatchCodes.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    No VIP Watch Room codes created yet. Generate one above to share $0.00 VIP passes.
                  </p>
                ) : (
                  <div className="divide-y divide-rose-500/15 max-h-64 overflow-y-auto">
                    {vipWatchCodes.map((item) => {
                      const isUsable = item.active && item.usesLeft > 0;
                      const isToggling = togglingVipCodeId === item.code;
                      return (
                        <div
                          key={item.code}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-[#5C1D2E]/50 font-mono-num font-black text-rose-300">
                                {item.code}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full font-mono-num text-[11px] font-bold border ${
                                  isUsable
                                    ? 'bg-rose-500/15 border-[#5C1D2E]/50 text-rose-200'
                                    : 'bg-slate-800/80 border-slate-700 text-slate-400'
                                }`}
                              >
                                {item.usesLeft} / {item.totalUses} uses left
                              </span>
                            </div>
                            {item.note && (
                              <p className="text-[11px] text-slate-400 truncate">
                                {item.note}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyVipWatchCode(item.code)}
                              className="min-h-[34px] px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-[#5C1D2E]/50 text-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                            >
                              {copiedVipWatchCode === item.code ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedVipWatchCode === item.code ? 'Copied' : 'Copy'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => void handleToggleVipWatchCodeActive(item)}
                              className={`min-h-[34px] px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 transition ${
                                item.active
                                  ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                                  : 'bg-slate-800/90 hover:bg-slate-700 border-slate-600 text-slate-300'
                              }`}
                            >
                              {isToggling ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Power className="w-3.5 h-3.5" />
                              )}
                              <span>{item.active ? 'Active' : 'Disabled'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={deletingVipCodeId === item.code}
                              onClick={() => void handleDeleteVipWatchCode(item)}
                              aria-label={`Delete VIP code ${item.code}`}
                              className="min-h-[34px] px-2.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/75 border border-rose-500/45 text-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 transition"
                            >
                              {deletingVipCodeId === item.code ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Promo Code Generator & Manager Section */}
            <section className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#E11D48]" />
                  <h2 className="text-base sm:text-lg font-display font-bold text-[#F1F5F9]">
                    Promo Code Generator &amp; Manager
                  </h2>
                </div>
                <span className="text-[11px] font-mono-num text-[#FDA4AF]">
                  {promoCodesList.length} Active Promo Codes
                </span>
              </div>

              <form onSubmit={handleCreatePromoCode} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[11px] text-[#94A3B8]">Code Name</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newPromoCodeName}
                      onChange={(e) => setNewPromoCodeName(e.target.value.toUpperCase())}
                      placeholder="e.g. VIPWEEKEND"
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs font-bold text-[#F1F5F9] uppercase placeholder:normal-case placeholder:font-normal"
                    />
                    <button
                      type="button"
                      onClick={() => setNewPromoCodeName(generateRandomPromoCode())}
                      className="min-h-[42px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-[#5C1D2E]/50 text-xs font-semibold text-[#FDA4AF] whitespace-nowrap cursor-pointer"
                    >
                      Generate Random
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[11px] text-[#94A3B8]">Coin Reward Amount</label>
                  <select
                    value={newPromoCoins}
                    onChange={(e) => setNewPromoCoins(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs font-mono-num text-[#F1F5F9]"
                  >
                    <option value="500">500 Coins</option>
                    <option value="1000">1,000 Coins</option>
                    <option value="2000">2,000 Coins</option>
                    <option value="5000">5,000 Coins</option>
                    <option value="10000">10,000 Coins</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="w-full min-h-[42px] px-4 rounded-xl gold-gradient-bg text-[#FFFFFF] text-xs font-black inline-flex items-center justify-center gap-1.5 hover:brightness-105 cursor-pointer shadow"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Promo Code</span>
                  </button>
                </div>
              </form>

              <div className="pt-3 border-t border-[#5C1D2E]/50 space-y-2">
                <p className="text-xs font-semibold text-[#FDA4AF]">
                  Active Promo Codes List ({promoCodesList.length})
                </p>
                <div className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto">
                  {promoCodesList.map((item) => (
                    <div
                      key={item.code}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="px-2.5 py-1 rounded-lg bg-rose-400/15 border border-[#5C1D2E]/50 font-mono-num font-black text-rose-300">
                          {item.code}
                        </span>
                        <span className="font-mono-num font-bold text-white">
                          +{item.coins.toLocaleString()} Coins
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyPromoShareText(item)}
                          className="min-h-[32px] px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-[#5C1D2E]/50 text-[#FDA4AF] text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          {copiedPromoName === item.code ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedPromoName === item.code ? 'Copied Share Text' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePromoCode(item.code)}
                          title="Delete / Expire Code"
                          aria-label={`Delete promo code ${item.code}`}
                          className="min-h-[32px] px-2.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-[#5C1D2E]/50 text-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 4B. Support Tickets Delivery Notice */}
            <section className="obsidian-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E11D48]/15 border border-[#5C1D2E]/50 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5 text-[#FDA4AF]" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h2 className="text-base sm:text-lg font-display font-bold text-[#F1F5F9]">
                    Support Tickets
                  </h2>
                  <p className="text-xs sm:text-sm text-[#BFB7A6] leading-relaxed">
                    All visitor messages from the DramaWin VIP Support AI chat are sent directly to your configured support Gmail (
                    <span className="font-semibold text-[#FDA4AF]">{ADMIN_NOTIFICATION_EMAIL}</span>
                    ) via Web3Forms. Check your Gmail inbox to read and reply to player tickets directly.
                  </p>
                </div>
              </div>
            </section>

            {/* 5. Adjust Player Coin Balances */}
            <section className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Coins className="w-4 h-4 text-[#E11D48]" />
                  <h2 className="text-base sm:text-lg font-display font-bold text-[#F1F5F9]">
                    Adjust Player Coin Balances
                  </h2>
                </div>
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Filter players..."
                  className="min-h-[40px] px-3 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#E11D48]"
                />
              </div>

              <div className="divide-y divide-white/[0.06]">
                {filteredPlayers.map((p) => {
                  const draft = editingCoins[p.uid] || {
                    coins: String(p.coins),
                    weekly: String(p.weeklyCoins),
                  };

                  return (
                    <div
                      key={p.uid}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F1F5F9] truncate">
                          {p.username}
                        </p>
                        <p className="font-mono-num text-xs text-[#94A3B8]">
                          Total: {p.coins.toLocaleString()} Coins · Weekly: {p.weeklyCoins.toLocaleString()} Coins
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-[11px] text-[#94A3B8] flex items-center gap-1">
                          <span>Total</span>
                          <input
                            type="number"
                            min={0}
                            value={draft.coins}
                            onChange={(e) =>
                              setEditingCoins((prev) => ({
                                ...prev,
                                [p.uid]: { coins: e.target.value, weekly: draft.weekly },
                              }))
                            }
                            className="w-24 min-h-[38px] px-2.5 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs font-mono-num text-[#F1F5F9]"
                          />
                        </label>
                        <label className="text-[11px] text-[#94A3B8] flex items-center gap-1">
                          <span>Weekly</span>
                          <input
                            type="number"
                            min={0}
                            value={draft.weekly}
                            onChange={(e) =>
                              setEditingCoins((prev) => ({
                                ...prev,
                                [p.uid]: { coins: draft.coins, weekly: e.target.value },
                              }))
                            }
                            className="w-24 min-h-[38px] px-2.5 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs font-mono-num text-[#F1F5F9]"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={savingPlayerId === p.uid}
                          onClick={async () => {
                            setSavingPlayerId(p.uid);
                            try {
                              if (!auth.currentUser) {
                                await signInAnonymously(auth);
                              }
                              await onAdjustPlayerCoins(
                                p,
                                Number(draft.coins) || 0,
                                Number(draft.weekly) || 0
                              );
                              setStatusMessage(`Updated coin balance for ${p.username}.`);
                            } finally {
                              setSavingPlayerId(null);
                            }
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg gold-gradient-bg text-[#FFFFFF] text-xs font-semibold hover:brightness-105 disabled:opacity-60"
                        >
                          {savingPlayerId === p.uid ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
              </>
            )}

            {onResetHumanCheck && (
              <section className="obsidian-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h2 className="text-sm font-display font-bold text-[#F1F5F9]">
                    Human Verification Gate (Admin Testing)
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Reset this browser&apos;s verified status to re-test the full-screen human check gate. Hidden from public players.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onResetHumanCheck();
                    setStatusMessage('Human verification reset for this browser.');
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-[#FDA4AF] hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#E11D48]" />
                  <span>Reset Human Check</span>
                </button>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
};
