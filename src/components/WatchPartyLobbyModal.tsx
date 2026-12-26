import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Film,
  Flame,
  Globe,
  Link2,
  Loader2,
  Lock,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Ticket,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  CUSTOM_ROOM_PRIVATE_MAX_GUESTS,
  CUSTOM_ROOM_PRIVATE_PRICE_USD,
  CUSTOM_ROOM_PUBLIC_MAX_GUESTS,
  CUSTOM_ROOM_PUBLIC_PRICE_USD,
  PUBLIC_APP_SHARE_ORIGIN,
  WATCH_PARTY_PRIVATE_CAPACITY,
  WATCH_PARTY_PUBLIC_CAPACITY,
  buildWatchPartyInviteLink,
  describeVideoSourceLabel,
  getCanonicalVideoKey,
  getEffectiveEpisodeNumber,
  getEpisodeSeriesId,
  normalizeSeriesGroupingKey,
  resolveVideoSource,
  sanitizeCustomStreamUrl,
} from '../constants';
import {
  ensureWatchPartyAuth,
  fetchWatchPartyRoom,
  getWatchPartyCapacity,
  isPaidCustomRoomData,
  isWatchPartyRoomFull,
  isWatchPartyRoomOpen,
  normalizeRoomCode,
  subscribePublicWatchParties,
  validatePromoCodeInFirestore,
} from '../services/watchPartyService';
import {
  CustomWatchPartyPaymentMethod,
  DramaEpisode,
  PromoCodeValidationResult,
  WatchPartyRoom,
} from '../types';
import {
  MODERN_GENRES,
  ModernGenre,
  isEnglishCatalogTitle,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';
import {
  PayPalButtonsInstance,
  buildPayPalDirectCheckoutUrl,
  ensurePayPalButtonsSdkLoaded,
  isInsideCrossOriginIframe,
  resetPayPalSdk,
} from '../utils/paymentSdks';

interface CreateCustomRoomPayload {
  title: string;
  customVideoUrl: string;
  isPublic: boolean;
  paymentMethod: CustomWatchPartyPaymentMethod;
  promoCode?: string;
  paymentReference?: string;
  priceUsd?: number;
}

interface WatchPartyLobbyModalProps {
  open: boolean;
  episodes: DramaEpisode[];
  initialEpisode?: DramaEpisode | null;
  initialTab?: 'create' | 'join';
  initialCreatedRoom?: WatchPartyRoom | null;
  activeRoom?: WatchPartyRoom | null;
  playerCoins?: number;
  playerUid?: string;
  trackingId?: string;
  defaultEmail?: string;
  onCreateFreeRoom: (episode: DramaEpisode, isPublic: boolean) => Promise<WatchPartyRoom | null>;
  onCreateCustomRoom?: (payload: CreateCustomRoomPayload) => Promise<WatchPartyRoom | null>;
  onEnterCreatedRoom: (room: WatchPartyRoom) => void;
  onRequestJoinRoom: (room: WatchPartyRoom) => void;
  onOpenCoinStore?: () => void;
  onNotify?: (message: string, tone?: 'gold' | 'neutral' | 'error') => void;
  onClose: () => void;
}

type LobbyModalTab = 'create' | 'join';
type CreateModeTab = 'library' | 'custom';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function buildFallbackEmail(uid?: string, defaultEmail?: string): string {
  const cleanDefault = (defaultEmail || '').trim();
  if (EMAIL_PATTERN.test(cleanDefault)) return cleanDefault;
  const cleanUid =
    (uid || 'host')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 32) || 'host';
  return `${cleanUid}@watchdramawin.xyz`;
}

export const WatchPartyLobbyModal: React.FC<WatchPartyLobbyModalProps> = ({
  open,
  episodes,
  initialEpisode = null,
  initialTab = 'create',
  initialCreatedRoom = null,
  activeRoom = null,
  playerUid = 'host',
  onCreateFreeRoom,
  onCreateCustomRoom,
  onEnterCreatedRoom,
  onRequestJoinRoom,
  onNotify,
  onClose,
}) => {
  const [modalTab, setModalTab] = useState<LobbyModalTab>(initialTab);
  const [createMode, setCreateMode] = useState<CreateModeTab>('library');
  const [publicRooms, setPublicRooms] = useState<WatchPartyRoom[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string>('');
  const [lobbyGenre, setLobbyGenre] = useState<ModernGenre | 'All'>('All');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [createdRoomReady, setCreatedRoomReady] = useState<WatchPartyRoom | null>(initialCreatedRoom);
  const [joining, setJoining] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Custom Movie / VIP Host state
  const [customTitle, setCustomTitle] = useState('');
  const [customVideoUrl, setCustomVideoUrl] = useState('');
  const [isCustomPublic, setIsCustomPublic] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoChecking, setPromoChecking] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<PromoCodeValidationResult | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [customSubmitting, setCustomSubmitting] = useState(false);
  const [paypalLoading, setPaypalLoading] = useState(false);
  const [paypalSdkReady, setPaypalSdkReady] = useState(false);
  const [paypalError, setPaypalError] = useState<string | null>(null);
  const [paypalRetryKey, setPaypalRetryKey] = useState(0);
  const [completingPayPal, setCompletingPayPal] = useState(false);

  const sanitizePayPalMsg = (raw: unknown): string => {
    const text =
      raw instanceof Error
        ? raw.message
        : typeof raw === 'object' && raw
          ? (raw as { message?: string }).message || ''
          : typeof raw === 'string'
            ? raw
            : '';
    const cleaned = text.trim();
    if (!cleaned || /https?:\/\//i.test(cleaned) || cleaned.startsWith('{')) {
      return 'Unable to connect to PayPal right now. Please check your connection and tap Retry.';
    }
    return cleaned;
  };

  const handleRetryPayPal = () => {
    if (completingPayPal || paypalLoading) return;
    setPaypalError(null);
    setErrorMsg(null);
    resetPayPalSdk();
    setPaypalRetryKey((prev) => prev + 1);
  };

  const paypalContainerRef = useRef<HTMLDivElement | null>(null);
  const capturedRefsRef = useRef<Set<string>>(new Set());

  const sanitizedCustomUrl = useMemo(
    () => sanitizeCustomStreamUrl(customVideoUrl),
    [customVideoUrl]
  );
  const detectedSourceLabel = useMemo(
    () => (sanitizedCustomUrl ? describeVideoSourceLabel(sanitizedCustomUrl) : ''),
    [sanitizedCustomUrl]
  );
  const resolvedCustomSource = useMemo(
    () => (sanitizedCustomUrl ? resolveVideoSource(sanitizedCustomUrl) : { kind: 'empty', url: '', rawUrl: '' }),
    [sanitizedCustomUrl]
  );
  const customFormReady = Boolean(
    customTitle.trim().length >= 2 &&
      sanitizedCustomUrl &&
      resolvedCustomSource.kind !== 'empty'
  );

  const selectedUsdPrice = isCustomPublic
    ? CUSTOM_ROOM_PUBLIC_PRICE_USD
    : CUSTOM_ROOM_PRIVATE_PRICE_USD;
  const selectedMaxGuests = isCustomPublic
    ? CUSTOM_ROOM_PUBLIC_MAX_GUESTS
    : CUSTOM_ROOM_PRIVATE_MAX_GUESTS;

  const latestCustomContextRef = useRef({
    title: customTitle,
    customVideoUrl: sanitizedCustomUrl,
    isPublic: isCustomPublic,
    selectedUsdPrice,
    onCreateCustomRoom,
    onEnterCreatedRoom,
    onNotify,
  });

  useEffect(() => {
    latestCustomContextRef.current = {
      title: customTitle,
      customVideoUrl: sanitizedCustomUrl,
      isPublic: isCustomPublic,
      selectedUsdPrice,
      onCreateCustomRoom,
      onEnterCreatedRoom,
      onNotify,
    };
  }, [
    customTitle,
    sanitizedCustomUrl,
    isCustomPublic,
    selectedUsdPrice,
    onCreateCustomRoom,
    onEnterCreatedRoom,
    onNotify,
  ]);

  useEffect(() => {
    if (!open) {
      setCreatingRoom(false);
      setCreatedRoomReady(null);
      setCopiedType(null);
      setErrorMsg(null);
      setLobbyGenre('All');
      setCreateMode('library');
      setPromoError(null);
      setAppliedPromo(null);
      setPromoCodeInput('');
      setPaypalError(null);
      setPaypalSdkReady(false);
      setCustomSubmitting(false);
      setPaypalLoading(false);
      setCompletingPayPal(false);
      return;
    }
    setModalTab(initialTab === 'join' ? 'join' : 'create');
    setCreatedRoomReady(initialCreatedRoom || null);
    setErrorMsg(null);
    let active = true;
    let unsub: (() => void) | null = null;
    void ensureWatchPartyAuth()
      .then(() => {
        if (!active) return;
        unsub = subscribePublicWatchParties(
          (rooms) => setPublicRooms(rooms),
          () => setPublicRooms([])
        );
      })
      .catch(() => {
        if (active) setPublicRooms([]);
      });

    return () => {
      active = false;
      unsub?.();
    };
  }, [open, initialTab, initialCreatedRoom]);

  // Render direct PayPal Buttons JS SDK (USD capture) exclusively for Private ($2.99) or Public ($4.99) VIP Rooms
  useEffect(() => {
    if (
      !open ||
      createdRoomReady ||
      modalTab !== 'create' ||
      createMode !== 'custom' ||
      !customFormReady ||
      appliedPromo?.valid
    ) {
      return;
    }

    let cancelled = false;
    let buttonsInstance: PayPalButtonsInstance | null = null;
    const containerEl = paypalContainerRef.current;

    setPaypalLoading(true);
    setPaypalSdkReady(false);
    setPaypalError(null);

    void ensurePayPalButtonsSdkLoaded()
      .then((paypal) => {
        if (cancelled || !containerEl || !paypal.Buttons) return;
        containerEl.replaceChildren();

        const instance = paypal.Buttons({
          style: {
            layout: 'vertical',
            color: 'gold',
            shape: 'rect',
            label: 'pay',
            height: 44,
          },
          createOrder: (_data, actions) => {
            const ctx = latestCustomContextRef.current;
            return actions.order.create({
              intent: 'CAPTURE',
              purchase_units: [
                {
                  description: `DramaWin ${ctx.isPublic ? 'Public' : 'Private'} VIP Lobby: ${ctx.title.trim().slice(0, 60)}`,
                  amount: {
                    currency_code: 'USD',
                    value: ctx.selectedUsdPrice.toFixed(2),
                  },
                },
              ],
            });
          },
          onApprove: async (data, actions) => {
            if (!actions.order) {
              throw new Error('PayPal capture actions unavailable.');
            }
            const details = await actions.order.capture();
            if (details?.status !== 'COMPLETED') {
              if (!cancelled) {
                setPaypalError(`PayPal payment did not complete (${details?.status || 'UNKNOWN'}).`);
              }
              return;
            }

            const orderId = (details.id || data?.orderID || `${Date.now()}`).trim();
            const reference = `PAYPAL_${orderId.replace(/^PAYPAL_/i, '')}`;
            if (capturedRefsRef.current.has(reference)) return;
            capturedRefsRef.current.add(reference);

            if (!cancelled) {
              setCompletingPayPal(true);
              setPaypalError(null);
              setErrorMsg(null);
            }

            try {
              const ctx = latestCustomContextRef.current;
              if (!ctx.onCreateCustomRoom) {
                throw new Error('Custom Watch Party creation handler is unavailable.');
              }
              const room = await ctx.onCreateCustomRoom({
                title: ctx.title.trim(),
                customVideoUrl: ctx.customVideoUrl,
                isPublic: ctx.isPublic,
                paymentMethod: 'paypal',
                paymentReference: reference,
                priceUsd: ctx.selectedUsdPrice,
              });
              if (room) {
                const roomCode = room.roomCode || room.roomId;
                const roomUrl = buildWatchPartyInviteLink(roomCode);
                try {
                  const parsed = new URL(roomUrl);
                  if (parsed.origin === window.location.origin) {
                    window.history.replaceState(null, '', `${parsed.pathname}${parsed.search}`);
                  } else {
                    window.history.replaceState(null, '', `/?room=${encodeURIComponent(roomCode)}`);
                  }
                } catch {
                  // Ignore history API restrictions
                }
                setCreatedRoomReady(null);
                ctx.onNotify?.(
                  `VIP Room "${roomCode}" unlocked via PayPal! Entering lobby...`,
                  'gold'
                );
                onClose();
                ctx.onEnterCreatedRoom(room);
              }
            } catch (err) {
              capturedRefsRef.current.delete(reference);
              if (!cancelled) {
                setPaypalError(
                  err instanceof Error ? err.message : 'Unable to create your lobby room right now.'
                );
              }
            } finally {
              if (!cancelled) {
                setCompletingPayPal(false);
              }
            }
          },
          onCancel: () => {
            if (!cancelled) {
              setErrorMsg(null);
            }
          },
          onError: (err) => {
            console.error('PayPal lobby checkout error:', err);
            if (!cancelled) {
              setPaypalError(sanitizePayPalMsg(err));
            }
          },
        });

        buttonsInstance = instance;
        return instance.render(containerEl);
      })
      .then(() => {
        if (!cancelled) {
          setPaypalSdkReady(true);
          setPaypalLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPaypalSdkReady(false);
          setPaypalLoading(false);
          setPaypalError(sanitizePayPalMsg(err));
        }
      });

    return () => {
      cancelled = true;
      if (buttonsInstance?.close) {
        void buttonsInstance.close().catch(() => {});
      }
      if (containerEl) {
        containerEl.replaceChildren();
      }
    };
  }, [
    open,
    createdRoomReady,
    modalTab,
    createMode,
    customFormReady,
    isCustomPublic,
    appliedPromo?.valid,
    paypalRetryKey,
  ]);

  const allPlayableEpisodes = useMemo(() => {
    const map = new Map<string, DramaEpisode>();
    const seenSeriesEpNums = new Set<string>();
    const seenSeriesTitles = new Set<string>();
    const seenVideoKeys = new Set<string>();

    const tryAdd = (ep: DramaEpisode | null | undefined) => {
      if (!ep?.id || map.has(ep.id)) return;
      if (!isEnglishCatalogTitle(ep.title, ep.category)) return;
      const rawUrl = (ep.videoUrl || ep.youtubeUrl || '').trim();
      if (!rawUrl || resolveVideoSource(rawUrl).kind === 'empty') return;

      const seriesKey = normalizeSeriesGroupingKey(ep.series, ep.seriesId);
      const epNum = getEffectiveEpisodeNumber(ep, 0);
      const seriesEpKey = epNum > 0 ? `${seriesKey}::ep::${epNum}` : '';
      const cleanTitleKey = `${seriesKey}::title::${sanitizeVideoTitle(ep.title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()}`;
      const videoKey = getCanonicalVideoKey(rawUrl);

      if (seriesEpKey && seenSeriesEpNums.has(seriesEpKey)) return;
      if (cleanTitleKey && seenSeriesTitles.has(cleanTitleKey)) return;
      if (videoKey && seenVideoKeys.has(videoKey)) return;

      if (seriesEpKey) seenSeriesEpNums.add(seriesEpKey);
      if (cleanTitleKey) seenSeriesTitles.add(cleanTitleKey);
      if (videoKey) seenVideoKeys.add(videoKey);
      map.set(ep.id, ep);
    };

    tryAdd(initialEpisode);
    [...episodes]
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .forEach(tryAdd);

    return Array.from(map.values());
  }, [initialEpisode, episodes]);

  const lobbyMovies = useMemo(() => {
    const seen = new Set<string>();
    const seenVideo = new Set<string>();
    return episodes.filter((ep) => {
      if (ep.isLobbyMovie !== true) return false;
      const vKey = getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl);
      const tKey = sanitizeVideoTitle(ep.title).toLowerCase().trim();
      if (seen.has(ep.id) || (tKey && seen.has(tKey)) || (vKey && seenVideo.has(vKey))) {
        return false;
      }
      seen.add(ep.id);
      if (tKey) seen.add(tKey);
      if (vKey) seenVideo.add(vKey);
      return true;
    });
  }, [episodes]);

  const { filteredEpisodes, seriesCountMap, episodeLabelMap } = useMemo(() => {
    const genreFiltered =
      lobbyGenre === 'All'
        ? allPlayableEpisodes
        : allPlayableEpisodes.filter(
            (ep) => (ep.category || 'Drama').toLowerCase() === lobbyGenre.toLowerCase()
          );

    const counts = new Map<string, number>();
    const bySeries = new Map<string, DramaEpisode[]>();
    for (const ep of allPlayableEpisodes) {
      const sId = getEpisodeSeriesId(ep);
      counts.set(sId, (counts.get(sId) || 0) + 1);
      const list = bySeries.get(sId);
      if (list) {
        list.push(ep);
      } else {
        bySeries.set(sId, [ep]);
      }
    }

    const labelMap = new Map<string, string>();
    for (const group of bySeries.values()) {
      const sorted = [...group].sort((a, b) => {
        const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
        return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
      });
      const seenNums = new Set<number>();
      let hasDuplicateNums = false;
      for (const ep of sorted) {
        const rawNum = getEffectiveEpisodeNumber(ep, 0);
        if (rawNum <= 0 || seenNums.has(rawNum)) {
          hasDuplicateNums = true;
          break;
        }
        seenNums.add(rawNum);
      }
      sorted.forEach((ep, idx) => {
        const num = hasDuplicateNums ? idx + 1 : getEffectiveEpisodeNumber(ep, idx);
        labelMap.set(ep.id, `EP ${String(num).padStart(2, '0')}`);
      });
    }

    return {
      filteredEpisodes: genreFiltered.slice(0, 120),
      seriesCountMap: counts,
      episodeLabelMap: labelMap,
    };
  }, [allPlayableEpisodes, lobbyGenre]);

  useEffect(() => {
    if (!open) return;
    const validPool = filteredEpisodes.length > 0 ? filteredEpisodes : allPlayableEpisodes;
    if (initialEpisode?.id && validPool.some((ep) => ep.id === initialEpisode.id)) {
      setSelectedEpisodeId(initialEpisode.id);
    } else if (validPool[0]?.id) {
      setSelectedEpisodeId((prev) =>
        prev && validPool.some((ep) => ep.id === prev) ? prev : validPool[0].id
      );
    }
  }, [open, initialEpisode, filteredEpisodes, allPlayableEpisodes]);

  if (!open) return null;

  const selectedEpisode =
    allPlayableEpisodes.find((ep) => ep.id === selectedEpisodeId) ||
    filteredEpisodes[0] ||
    allPlayableEpisodes[0] ||
    null;

  const copyTextWithFeedback = async (value: string, type: 'code' | 'link', toastMsg: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        throw new Error('Clipboard unavailable');
      }
      setCopiedType(type);
      onNotify?.(toastMsg, 'neutral');
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = value;
        el.setAttribute('readonly', '');
        el.className = 'sr-only';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        setCopiedType(type);
        onNotify?.(toastMsg, 'neutral');
        window.setTimeout(() => setCopiedType(null), 2000);
      } catch {
        onNotify?.(`Room Code: ${value}`, 'neutral');
      }
    }
  };

  // Free Library room creation (100% untouched logic)
  const handleHostLobbyClick = async () => {
    if (!selectedEpisode || creatingRoom) return;
    setErrorMsg(null);
    setCreatingRoom(true);
    try {
      const room = await onCreateFreeRoom(selectedEpisode, isPublicRoom);
      if (room) {
        setCreatedRoomReady(room);
      } else {
        setErrorMsg('Unable to create Watch Party room right now. Please try again.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create Watch Party room right now.'
      );
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleApplyPromoCode = async () => {
    setPromoError(null);
    const trimmed = promoCodeInput.trim().toUpperCase();
    if (!trimmed) {
      setPromoError('Enter a Creator / VIP code first.');
      setAppliedPromo(null);
      return;
    }
    setPromoChecking(true);
    try {
      const result = await validatePromoCodeInFirestore(trimmed);
      if (result.valid) {
        setAppliedPromo(result);
        setPromoCodeInput(result.code);
      } else {
        setAppliedPromo(null);
        setPromoError(result.reason || 'Invalid or expired VIP code.');
      }
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err instanceof Error ? err.message : 'Unable to verify code right now.');
    } finally {
      setPromoChecking(false);
    }
  };

  const handleLaunchCustomWithPromo = async () => {
    if (customSubmitting) return;
    if (!onCreateCustomRoom) {
      const msg = 'Watch Party room creator is currently unavailable. Please refresh and try again.';
      setErrorMsg(msg);
      setPromoError(msg);
      onNotify?.(msg, 'error');
      return;
    }
    const cleanTitle = customTitle.trim();
    if (cleanTitle.length < 2) {
      const msg = 'Enter a Custom Room Title (at least 2 characters) above before launching.';
      setErrorMsg(msg);
      setPromoError(msg);
      onNotify?.(msg, 'error');
      return;
    }
    if (!sanitizedCustomUrl || resolvedCustomSource.kind === 'empty') {
      const msg =
        'Enter a valid Video Stream URL (YouTube, Vimeo, Cloudflare Stream, or direct .mp4) above before launching.';
      setErrorMsg(msg);
      setPromoError(msg);
      onNotify?.(msg, 'error');
      return;
    }
    if (!appliedPromo?.valid) {
      const msg = 'Apply a valid Creator / VIP Bypass code first.';
      setPromoError(msg);
      onNotify?.(msg, 'error');
      return;
    }

    setErrorMsg(null);
    setPromoError(null);
    setCustomSubmitting(true);
    try {
      const room = await onCreateCustomRoom({
        title: cleanTitle,
        customVideoUrl: sanitizedCustomUrl,
        isPublic: isCustomPublic,
        paymentMethod: 'promo',
        promoCode: appliedPromo.code,
        priceUsd: 0,
      });
      if (!room) {
        throw new Error('Unable to create VIP Watch Party room right now. Please try again.');
      }
      setCreatedRoomReady(null);
      if (!appliedPromo.unlimited) {
        setAppliedPromo(null);
        setPromoCodeInput('');
      }
      onNotify?.(
        `VIP Room "${room.roomCode || room.roomId}" launched free ($0.00)! Entering lobby...`,
        'gold'
      );
      onEnterCreatedRoom(room);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to launch VIP Watch Party room right now.';
      setErrorMsg(msg);
      setPromoError(msg);
      onNotify?.(msg, 'error');
      if (/invalid|inactive|not found|uses remaining|expired|already used/i.test(msg)) {
        setAppliedPromo(null);
      }
    } finally {
      setCustomSubmitting(false);
    }
  };



  const handleJoinByCode = async (rawCode: string) => {
    let targetCode = rawCode.trim();
    if (/room=|lobby=|party=/i.test(targetCode)) {
      try {
        const parsed = new URL(targetCode);
        targetCode =
          parsed.searchParams.get('room') ||
          parsed.searchParams.get('lobby') ||
          parsed.searchParams.get('party') ||
          targetCode;
      } catch {
        const match = targetCode.match(/(?:room|lobby|party)=([a-zA-Z0-9_-]+)/i);
        if (match?.[1]) targetCode = match[1];
      }
    }
    const cleanCode = normalizeRoomCode(targetCode.trim().toUpperCase());
    if (cleanCode.length < 4) {
      setErrorMsg('Enter a valid Watch Party code (e.g. DW-4TRJJE).');
      return;
    }

    setJoining(true);
    setErrorMsg(null);
    try {
      const room = await fetchWatchPartyRoom(cleanCode);
      if (!room || !isWatchPartyRoomOpen(room)) {
        setErrorMsg(`Lobby "${cleanCode}" was not found or has already ended.`);
        return;
      }
      const capacityCheck = await isWatchPartyRoomFull(room);
      if (capacityCheck.full) {
        setErrorMsg(
          `Room Full (${capacityCheck.viewerCount}/${capacityCheck.capacity} watching). This Watch Lobby has reached maximum capacity.`
        );
        return;
      }
      onClose();
      onRequestJoinRoom(room);
      setJoinCodeInput('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg && !msg.startsWith('{')) {
        setErrorMsg(msg);
      } else {
        setErrorMsg('Unable to look up that Watch Lobby right now.');
      }
    } finally {
      setJoining(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Watch Party Lobby"
      className="fixed inset-0 z-[80] bg-[#04060D]/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !customSubmitting) onClose();
      }}
    >
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto my-auto rounded-2xl bg-[#0D0B0E] border border-rose-500/45 shadow-[0_24px_72px_rgba(6,8,20,0.96)]">
        {/* Safe-area inside top-right circular X close button */}
        <button
          type="button"
          disabled={customSubmitting}
          onClick={() => {
            if (createdRoomReady) setCreatedRoomReady(null);
            onClose();
          }}
          aria-label="Close Watch Party lobby"
          className="absolute top-3 right-3 z-50 h-9 w-9 rounded-full bg-slate-900/95 hover:bg-slate-800 border border-rose-400/50 text-rose-200 hover:text-white flex items-center justify-center shadow-lg cursor-pointer transition disabled:opacity-50"
        >
          <X className="w-4 h-4 stroke-[2.5]" />
        </button>

        {createdRoomReady ? (
          (() => {
            const readyCode = createdRoomReady.roomCode || createdRoomReady.roomId;
            const inviteUrl = buildWatchPartyInviteLink(readyCode);
            const isReadyPrivate =
              createdRoomReady.isPrivate === true || createdRoomReady.isPublic === false;
            const isReadyVip = isPaidCustomRoomData(createdRoomReady);
            const readyCap = getWatchPartyCapacity(createdRoomReady);

            return (
              <div className="p-5 sm:p-7 space-y-5 text-center bg-gradient-to-b from-rose-950/35 via-[#0D0B0E] to-[#080B12]">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-600 via-rose-500 to-rose-400 text-white flex items-center justify-center shadow-[0_0_28px_rgba(253,164,175,0.4)]">
                  <CheckCircle2 className="w-7 h-7" />
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/45 text-[10px] font-black uppercase tracking-widest text-rose-200">
                      {isReadyPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                      <span>Room Ready · {isReadyPrivate ? 'Private Lobby' : 'Public Lobby'}</span>
                    </span>
                    {isReadyVip && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-rose-600 to-orange-600 text-[10px] font-black uppercase tracking-wider text-white shrink-0 whitespace-nowrap">
                        <Crown className="w-3 h-3 shrink-0" />
                        <span>VIP HOST · Up to {readyCap} Guests Free</span>
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-display font-extrabold text-white">
                    Share Your Room Code
                  </h2>
                  <p className="text-xs text-slate-300 line-clamp-1">
                    {isReadyVip
                      ? createdRoomReady.title || createdRoomReady.episodeTitle
                      : sanitizeVideoTitle(createdRoomReady.title || createdRoomReady.episodeTitle || '')}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#070A12] border border-[#5C1D2E]/50 p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                      Unique Room Code
                    </p>
                    <p className="font-mono-num text-2xl sm:text-3xl font-black tracking-[0.18em] text-rose-300">
                      {readyCode}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void copyTextWithFeedback(
                          readyCode,
                          'code',
                          `Room code copied: ${readyCode}`
                        )
                      }
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-rose-400/45 text-xs font-black text-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-[0.98]"
                    >
                      {copiedType === 'code' ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>{copiedType === 'code' ? 'Code Copied!' : 'Copy Room Code'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void copyTextWithFeedback(
                          inviteUrl,
                          'link',
                          `Invite link copied! (?room=${readyCode})`
                        )
                      }
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-rose-400/45 text-xs font-black text-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-[0.98]"
                    >
                      {copiedType === 'link' ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Link2 className="w-4 h-4" />
                      )}
                      <span>{copiedType === 'link' ? 'Link Copied!' : 'Copy Invite Link'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      const roomToEnter = createdRoomReady;
                      setCreatedRoomReady(null);
                      onEnterCreatedRoom(roomToEnter);
                    }}
                    className="w-full min-h-[52px] px-5 rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 text-white text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(225,29,72,0.45)] hover:brightness-110 active:scale-[0.98] cursor-pointer transition"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Enter Lobby</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCreatedRoomReady(null)}
                    className="text-xs font-semibold text-slate-400 hover:text-rose-200 underline underline-offset-4 cursor-pointer"
                  >
                    Back to Lobby Setup
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          <>
            {/* Header */}
            <div className="px-4 sm:px-6 pt-4 pb-3.5 pr-14 border-b border-[#5C1D2E]/50 bg-gradient-to-r from-rose-950/50 via-[#0E1324] to-[#0D0B0E]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-600 via-rose-500 to-rose-400 text-white flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(225,29,72,0.45)]">
                  <Users className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base sm:text-lg font-display font-bold text-white truncate">
                      Watch Party Lobby
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-orange-600 text-[10px] font-black text-white uppercase tracking-wider shrink-0">
                      Live Sync
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate">
                    Host free library rooms or sponsor custom VIP movie rooms
                  </p>
                </div>
              </div>
            </div>

            {/* Two-Tab Navigation ('Create' & 'Join') */}
            <div className="px-4 sm:px-6 pt-3 pb-2.5 bg-[#0D111E] border-b border-white/[0.06]">
              <div
                role="tablist"
                aria-label="Watch Party sections"
                className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#070A12] border border-[#5C1D2E]/50"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modalTab === 'create'}
                  onClick={() => {
                    setErrorMsg(null);
                    setModalTab('create');
                  }}
                  className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    modalTab === 'create'
                      ? 'bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 text-white shadow-[0_4px_16px_rgba(225,29,72,0.38)]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Crown className="w-4 h-4" />
                  <span>Create</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modalTab === 'join'}
                  onClick={() => {
                    setErrorMsg(null);
                    setModalTab('join');
                  }}
                  className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    modalTab === 'join'
                      ? 'bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 text-white shadow-[0_4px_16px_rgba(225,29,72,0.38)]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Join</span>
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {errorMsg && (
                <div className="rounded-xl bg-rose-950/75 border border-rose-500/55 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Active Room Banner */}
              {activeRoom && isWatchPartyRoomOpen(activeRoom) && (
                <div className="rounded-2xl bg-gradient-to-br from-rose-950/50 via-[#10162B] to-[#0D0B0E] border border-rose-400/50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Radio className="w-4 h-4 text-rose-400 animate-pulse" />
                      <span className="text-xs font-extrabold uppercase tracking-wider text-rose-200">
                        Active Room: {activeRoom.roomCode || activeRoom.roomId}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-300 truncate">
                      Host: {activeRoom.hostName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void copyTextWithFeedback(
                          buildWatchPartyInviteLink(activeRoom.roomCode || activeRoom.roomId),
                          'link',
                          `Invite link copied! (?room=${activeRoom.roomCode || activeRoom.roomId})`
                        )
                      }
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-rose-400/45 text-xs font-bold text-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedType === 'link' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedType === 'link' ? 'Link Copied' : 'Copy Invite Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEnterCreatedRoom(activeRoom)}
                      className="min-h-[40px] px-4 rounded-xl bg-rose-400 hover:bg-rose-300 text-slate-950 text-xs font-black cursor-pointer"
                    >
                      Return to Room
                    </button>
                  </div>
                </div>
              )}

              {modalTab === 'create' ? (
                <div className="space-y-3.5">
                  {/* Create Sub-Tab Switcher: DramaWin Library (Free) vs Custom Movie / VIP Host */}
                  <div
                    role="tablist"
                    aria-label="Room hosting mode"
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070A12] border border-[#5C1D2E]/50"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={createMode === 'library'}
                      onClick={() => {
                        setErrorMsg(null);
                        setCreateMode('library');
                      }}
                      className={`min-h-[38px] px-2 py-1 rounded-lg text-[10.5px] sm:text-xs font-extrabold leading-tight text-center inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                        createMode === 'library'
                          ? 'bg-rose-400 text-slate-950 shadow-[0_0_16px_rgba(253,164,175,0.32)]'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5 shrink-0" />
                      <span>Free Library</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={createMode === 'custom'}
                      onClick={() => {
                        setErrorMsg(null);
                        setCreateMode('custom');
                      }}
                      className={`min-h-[38px] px-2 py-1 rounded-lg text-[10.5px] sm:text-xs font-extrabold leading-tight text-center inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                        createMode === 'custom'
                          ? 'bg-gradient-to-r from-rose-600 to-orange-600 text-white shadow-[0_0_16px_rgba(168,85,247,0.42)]'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span>Custom URL (Free VIP)</span>
                    </button>
                  </div>

                  {createMode === 'library' ? (
                    <div className="rounded-2xl bg-[#101526] border border-[#5C1D2E]/50 p-3.5 sm:p-4 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-rose-400" />
                          <h3 className="text-sm font-bold text-white">Host a Free Watch Party</h3>
                        </div>

                        {/* Public / Private Segmented Toggle */}
                        <div
                          role="group"
                          aria-label="Lobby visibility"
                          className="inline-flex items-center rounded-full bg-[#070A12] border border-[#5C1D2E]/50 p-0.5"
                        >
                          <button
                            type="button"
                            onClick={() => setIsPublicRoom(true)}
                            aria-pressed={isPublicRoom}
                            className={`min-h-[34px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                              isPublicRoom
                                ? 'bg-rose-500/20 border border-rose-400/55 text-rose-200'
                                : 'text-slate-400 hover:text-white border border-transparent'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>Public ({WATCH_PARTY_PUBLIC_CAPACITY})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsPublicRoom(false)}
                            aria-pressed={!isPublicRoom}
                            className={`min-h-[34px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                              !isPublicRoom
                                ? 'bg-rose-500/25 border border-rose-400/60 text-rose-200'
                                : 'text-slate-400 hover:text-white border border-transparent'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Private ({WATCH_PARTY_PRIVATE_CAPACITY})</span>
                          </button>
                        </div>
                      </div>

                      {/* Dedicated Feature Movies Shelf */}
                      {lobbyMovies.length > 0 && (
                        <div className="space-y-2 pb-3 border-b border-[#5C1D2E]/50">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                              <span>🎬 Feature Movies</span>
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-500/25 text-[10px] font-mono-num text-rose-200">
                                {lobbyMovies.length}
                              </span>
                            </span>
                            <span className="text-[10px] text-slate-400">One-click Movie Night</span>
                          </div>
                          <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                            {lobbyMovies.map((movie) => {
                              const isSelected = selectedEpisode?.id === movie.id;
                              const poster =
                                movie.coverImage || movie.posterUrl || movie.thumbnailUrl || '';
                              return (
                                <button
                                  key={`feature-movie-${movie.id}`}
                                  type="button"
                                  onClick={() => setSelectedEpisodeId(movie.id)}
                                  className={`w-[125px] shrink-0 text-left rounded-xl p-2 border transition cursor-pointer flex flex-col gap-1.5 ${
                                    isSelected
                                      ? 'bg-rose-950/60 border-rose-400 ring-2 ring-rose-400/40 shadow-[0_0_16px_rgba(253,164,175,0.28)]'
                                      : 'bg-[#080B14] border-[#5C1D2E]/50 hover:border-rose-400/55'
                                  }`}
                                >
                                  <div className="w-full aspect-[2/3] rounded-lg overflow-hidden bg-black/80 relative border border-[#5C1D2E]/50">
                                    {poster ? (
                                      <img
                                        src={poster}
                                        alt={sanitizeVideoTitle(movie.title)}
                                        className="w-full h-full object-cover object-top brightness-110 contrast-105 saturate-110"
                                        referrerPolicy="no-referrer"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500">
                                        Movie
                                      </div>
                                    )}
                                    {movie.category && (
                                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/85 backdrop-blur-sm text-[9px] font-extrabold text-rose-200">
                                        {movie.category}
                                      </span>
                                    )}
                                  </div>
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="text-xs font-bold text-white truncate">
                                      {sanitizeVideoTitle(movie.title)}
                                    </p>
                                    <p className="text-[10px] font-mono-num text-slate-400">
                                      {movie.duration || '1h 45m'}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Episode Picker */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="block text-[11px] font-semibold text-slate-400">
                            Pick Episodic Series (
                            {isPublicRoom
                              ? 'Visible in Public Lobbies'
                              : 'Hidden · Join by Code Only'}
                            )
                          </span>
                          <span className="text-[11px] font-mono-num text-rose-300 font-bold">
                            {filteredEpisodes.length} Available
                          </span>
                        </div>

                        {/* Category Filter Pills */}
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                          {MODERN_GENRES.map((genre) => {
                            const active = lobbyGenre === genre;
                            return (
                              <button
                                key={`lobby-genre-${genre}`}
                                type="button"
                                onClick={() => setLobbyGenre(genre)}
                                className={`min-h-[34px] px-3 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition border ${
                                  active
                                    ? 'bg-gradient-to-r from-rose-600 to-rose-400 border-rose-300/60 text-white'
                                    : 'bg-white/5 border-[#5C1D2E]/50 text-slate-300 hover:text-white'
                                }`}
                              >
                                {genre}
                              </button>
                            );
                          })}
                        </div>

                        <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                          {filteredEpisodes.length === 0 ? (
                            <div className="rounded-xl bg-[#070A12] border border-[#5C1D2E]/50 p-4 text-center text-xs text-slate-400">
                              No playable episodes found in {lobbyGenre}. Try selecting All above.
                            </div>
                          ) : (
                            filteredEpisodes.map((ep) => {
                              const isSelected = selectedEpisode?.id === ep.id;
                              const poster = ep.coverImage || ep.posterUrl || ep.thumbnailUrl || '';
                              return (
                                <button
                                  key={ep.id}
                                  type="button"
                                  onClick={() => setSelectedEpisodeId(ep.id)}
                                  className={`w-full text-left rounded-xl p-2 border flex items-center justify-between gap-3 transition cursor-pointer ${
                                    isSelected
                                      ? 'bg-rose-950/60 border-rose-400 shadow-[0_0_14px_rgba(253,164,175,0.2)]'
                                      : 'bg-[#080B14] border-[#5C1D2E]/50 hover:border-rose-400/50'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-10 h-14 rounded-lg overflow-hidden bg-gradient-to-br from-rose-950 via-[#101528] to-[#080B14] border border-[#5C1D2E]/50 shrink-0">
                                      {poster ? (
                                        <img
                                          src={poster}
                                          alt=""
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                          onError={(e) => {
                                            e.currentTarget.style.display = 'none';
                                          }}
                                          className="w-full h-full object-cover object-top brightness-110 contrast-105 saturate-110"
                                        />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                          <Film className="w-4 h-4 text-rose-400" />
                                        </div>
                                      )}
                                    </div>
                                    <div className="min-w-0 space-y-0.5">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-[9px] font-bold uppercase text-rose-200">
                                          {ep.category || 'Drama'}
                                        </span>
                                        <span className="font-mono-num text-[10px] font-bold text-rose-300">
                                          {episodeLabelMap.get(ep.id) || ep.episodeLabel}
                                        </span>
                                        {(seriesCountMap.get(getEpisodeSeriesId(ep)) || 0) >= 2 && (
                                          <span className="font-mono-num text-[10px] text-slate-400">
                                            · {seriesCountMap.get(getEpisodeSeriesId(ep))} Eps
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-xs sm:text-sm font-bold text-white line-clamp-1">
                                        {sanitizeVideoTitle(ep.title)}
                                      </p>
                                    </div>
                                  </div>

                                  <span
                                    className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                                      isSelected
                                        ? 'bg-rose-400 border-rose-200 text-slate-950'
                                        : 'border-white/20 text-transparent'
                                    }`}
                                  >
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!selectedEpisode || creatingRoom}
                        onClick={() => void handleHostLobbyClick()}
                        className="w-full min-h-[48px] px-4 rounded-xl bg-rose-400 hover:bg-rose-300 text-slate-950 text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(253,164,175,0.34)] disabled:opacity-50 cursor-pointer transition"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>{creatingRoom ? 'Creating Room...' : 'Create Room'}</span>
                      </button>
                    </div>
                  ) : (
                    /* Custom Movie / VIP Host Mode */
                    <div className="rounded-2xl bg-[#101526] border border-[#5C1D2E]/50 p-3.5 sm:p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-600 to-orange-600 text-white flex items-center justify-center">
                            <Crown className="w-4 h-4" />
                          </span>
                          <div>
                            <h3 className="text-sm font-bold text-white">
                              Custom Movie / VIP Host
                            </h3>
                            <p className="text-[11px] text-slate-400">
                              Host pays once · All invited guests watch free in sync
                            </p>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950 border border-[#5C1D2E]/50 text-[10px] font-black uppercase tracking-wider text-rose-200">
                          <Crown className="w-3 h-3 text-rose-400" />
                          <span>VIP Bypass or Cash</span>
                        </span>
                      </div>

                      {/* Custom Room Title + Video Stream URL */}
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="vip-custom-room-title"
                            className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                          >
                            Custom Room Title
                          </label>
                          <input
                            id="vip-custom-room-title"
                            type="text"
                            maxLength={120}
                            value={customTitle}
                            onChange={(e) => {
                              setErrorMsg(null);
                              setCustomTitle(e.target.value);
                            }}
                            placeholder="e.g. Friday Night Movie Night"
                            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#070A12] border border-[#5C1D2E]/50 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="vip-custom-stream-url"
                              className="block text-[11px] font-bold uppercase tracking-wider text-slate-300"
                            >
                              Video Stream URL
                            </label>
                            {detectedSourceLabel && resolvedCustomSource.kind !== 'empty' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/45 text-[10px] font-bold text-rose-200">
                                <Video className="w-3 h-3" />
                                <span>{detectedSourceLabel}</span>
                              </span>
                            )}
                          </div>
                          <input
                            id="vip-custom-stream-url"
                            type="url"
                            value={customVideoUrl}
                            onChange={(e) => {
                              setErrorMsg(null);
                              setCustomVideoUrl(e.target.value);
                            }}
                            placeholder="YouTube, Vimeo, Cloudflare Stream, or direct .mp4 URL"
                            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#070A12] border border-[#5C1D2E]/50 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400"
                          />
                          <p className="text-[10px] text-slate-400">
                            Supports YouTube, Vimeo, Cloudflare Stream, or direct .mp4 links
                          </p>
                        </div>
                      </div>

                      {/* Privacy & Capacity Tier Cards */}
                      <div className="space-y-2">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
                          Room Privacy &amp; Guest Capacity
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setIsCustomPublic(false)}
                            aria-pressed={!isCustomPublic}
                            className={`text-left rounded-xl p-3 border transition cursor-pointer space-y-1.5 ${
                              !isCustomPublic
                                ? 'bg-rose-950/60 border-rose-400 ring-1 ring-rose-400/45 shadow-[0_0_16px_rgba(253,164,175,0.2)]'
                                : 'bg-[#070A12] border-[#5C1D2E]/50 hover:border-rose-400/45'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-black text-white">
                                <Lock className="w-3.5 h-3.5 text-rose-300" />
                                <span>Private Room</span>
                              </span>
                              <span className="font-mono-num text-xs font-black text-rose-300">
                                ${CUSTOM_ROOM_PRIVATE_PRICE_USD.toFixed(2)}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 leading-snug">
                              One-time host fee · Up to {CUSTOM_ROOM_PRIVATE_MAX_GUESTS} invited
                              guests join free via DW-XXXXXX code.
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setIsCustomPublic(true)}
                            aria-pressed={isCustomPublic}
                            className={`text-left rounded-xl p-3 border transition cursor-pointer space-y-1.5 ${
                              isCustomPublic
                                ? 'bg-gradient-to-br from-rose-950/80 via-[#151A36] to-[#0B1224] border-rose-400 ring-1 ring-rose-400/50 shadow-[0_0_18px_rgba(168,85,247,0.3)]'
                                : 'bg-[#070A12] border-[#5C1D2E]/50 hover:border-rose-400/45'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-black text-white">
                                <Globe className="w-3.5 h-3.5 text-rose-300" />
                                <span>Public Room</span>
                              </span>
                              <span className="font-mono-num text-xs font-black text-rose-300">
                                ${CUSTOM_ROOM_PUBLIC_PRICE_USD.toFixed(2)}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 leading-snug">
                              One-time host fee · Featured at top of Live Public Lobbies + up to{' '}
                              {CUSTOM_ROOM_PUBLIC_MAX_GUESTS} guests join free.
                            </p>
                          </button>
                        </div>
                      </div>

                      {/* Option A: Creator / VIP Bypass Code */}
                      <div className="rounded-xl bg-[#070A12] border border-[#5C1D2E]/50 p-3 space-y-2.5 overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-200 min-w-0">
                            <Ticket className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            <span className="truncate">Option A · Creator / VIP Bypass Code</span>
                          </span>
                          {appliedPromo?.valid && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-400/20 border border-rose-300 text-[10px] font-black text-rose-200 shadow-[0_0_14px_rgba(253,164,175,0.45)] shrink-0">
                              VIP Pass Applied — $0.00
                            </span>
                          )}
                        </div>

                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-400/10 border border-rose-300/35 text-[11px] font-semibold text-rose-200">
                          <Sparkles className="w-3 h-3 text-rose-300 shrink-0" />
                          <span>Have a VIP pass? Enter ADMIN_VIP for 1 free custom room</span>
                        </div>

                        <div className="flex items-center gap-2 w-full">
                          <input
                            type="text"
                            value={promoCodeInput}
                            onChange={(e) => {
                              setPromoCodeInput(e.target.value.toUpperCase());
                              setPromoError(null);
                              if (appliedPromo) setAppliedPromo(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleApplyPromoCode();
                              }
                            }}
                            placeholder="Enter VIP or Creator code"
                            className="min-w-0 flex-1 min-h-[40px] px-3 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 font-mono-num text-xs font-bold tracking-wider text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400"
                          />
                          <button
                            type="button"
                            disabled={promoChecking || !promoCodeInput.trim()}
                            onClick={() => void handleApplyPromoCode()}
                            className="min-h-[40px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-rose-400/45 text-xs font-black text-rose-200 disabled:opacity-50 cursor-pointer transition shrink-0 whitespace-nowrap"
                          >
                            {promoChecking ? 'Checking...' : 'Apply'}
                          </button>
                        </div>

                        {promoError && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-semibold text-rose-300">{promoError}</p>
                            {!appliedPromo?.valid && (
                              <button
                                type="button"
                                disabled
                                aria-disabled="true"
                                className="w-full min-h-[46px] px-4 rounded-xl bg-slate-800/80 border border-[#5C1D2E]/50 text-slate-500 text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 opacity-60 cursor-not-allowed"
                              >
                                <Sparkles className="w-4 h-4" />
                                <span>Launch VIP Room Free — $0.00</span>
                              </button>
                            )}
                          </div>
                        )}

                        {appliedPromo?.valid && (
                          <div className="space-y-2 pt-1">
                            <p className="text-[11px] text-rose-200/90">
                              Code <span className="font-mono-num font-bold">{appliedPromo.code}</span>{' '}
                              verified ({appliedPromo.usesLeft}{' '}
                              {appliedPromo.usesLeft === 1 ? 'use' : 'uses'} left) · Launches{' '}
                              {isCustomPublic
                                ? `Public (${CUSTOM_ROOM_PUBLIC_MAX_GUESTS} Guests)`
                                : `Private (${CUSTOM_ROOM_PRIVATE_MAX_GUESTS} Guests)`}{' '}
                              for $0.00.
                            </p>
                            <button
                              type="button"
                              disabled={customSubmitting}
                              onClick={() => void handleLaunchCustomWithPromo()}
                              className={`relative z-20 pointer-events-auto w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-rose-400 via-teal-300 to-orange-500 text-slate-950 text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(253,164,175,0.4)] hover:brightness-105 disabled:opacity-50 cursor-pointer transition ${
                                !customFormReady && !customSubmitting ? 'opacity-90' : ''
                              }`}
                            >
                              {customSubmitting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Sparkles className="w-4 h-4" />
                              )}
                              <span>
                                {customSubmitting
                                  ? 'Launching VIP Room...'
                                  : 'Launch VIP Room Free — $0.00'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Direct PayPal Checkout (Sole Payment Method) */}
                      {!appliedPromo?.valid && (
                        <div className="relative z-10 pointer-events-auto rounded-xl bg-[#070A12] border border-[#5C1D2E]/50 p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-200">
                              <CreditCard className="w-3.5 h-3.5 text-rose-400" />
                              <span>Option B · PayPal Checkout (USD)</span>
                            </span>
                            <span className="font-mono-num text-xs font-black text-rose-300">
                              ${selectedUsdPrice.toFixed(2)} USD
                            </span>
                          </div>

                          {!customFormReady ? (
                            <div className="rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 px-3 py-3 text-center text-[11px] text-slate-300">
                              Enter a Custom Room Title and a valid Video Stream URL above to
                              activate PayPal (${selectedUsdPrice.toFixed(2)} USD) checkout for up to{' '}
                              {selectedMaxGuests} guests.
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {completingPayPal && (
                                <div className="rounded-xl bg-rose-500/15 border border-rose-400/50 px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-bold text-rose-100">
                                  <Loader2 className="w-4 h-4 animate-spin text-rose-300" />
                                  <span>Payment confirmed! Launching your lobby room...</span>
                                </div>
                              )}

                              {paypalLoading && (
                                <div className="rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 flex items-center justify-center gap-2 py-3 text-xs text-rose-200">
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Loading PayPal Checkout (${selectedUsdPrice.toFixed(2)})...</span>
                                </div>
                              )}

                              {paypalError && !paypalLoading && (() => {
                                const directLobbyPayPalHref = buildPayPalDirectCheckoutUrl({
                                  itemName: `DramaWin ${isCustomPublic ? 'Public' : 'Private'} VIP Lobby: ${customTitle.trim().slice(0, 60)}`,
                                  amountUsd: selectedUsdPrice,
                                  customId: `${playerUid}:vip_lobby_${isCustomPublic ? 'public' : 'private'}`,
                                  itemNumber: isCustomPublic ? 'vip_lobby_public' : 'vip_lobby_private',
                                });
                                const inIframe = isInsideCrossOriginIframe();

                                return (
                                  <div className="rounded-xl bg-[#1A080E] border border-[#5C1D2E]/60 p-3.5 space-y-2.5 text-center">
                                    <p className="text-[11px] font-semibold text-rose-100/90 leading-snug">
                                      {inIframe
                                        ? 'Embedded PayPal buttons are restricted in preview frames. Continue securely via PayPal in a new tab.'
                                        : 'Inline PayPal buttons could not load here. Continue securely via Direct PayPal Checkout.'}
                                    </p>
                                    <a
                                      href={directLobbyPayPalHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="w-full min-h-[44px] px-4 rounded-xl bg-[#FFC439] hover:bg-[#F5BA28] active:scale-[0.98] text-[#003087] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(255,196,57,0.28)] cursor-pointer transition"
                                    >
                                      <span>Pay ${selectedUsdPrice.toFixed(2)} USD with PayPal</span>
                                      <ExternalLink className="w-4 h-4 shrink-0" />
                                    </a>
                                    <div className="flex flex-wrap items-center justify-center gap-3 pt-0.5">
                                      <button
                                        type="button"
                                        onClick={handleRetryPayPal}
                                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-300 hover:text-rose-200 underline underline-offset-4 cursor-pointer"
                                      >
                                        <RotateCcw className="w-3 h-3 shrink-0" />
                                        <span>Retry Inline PayPal</span>
                                      </button>
                                      {typeof window !== 'undefined' &&
                                        window.location.hostname !== 'watchdramawin.xyz' && (
                                          <a
                                            href={PUBLIC_APP_SHARE_ORIGIN}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300 hover:text-white underline underline-offset-4"
                                          >
                                            <span>Open Live Site</span>
                                            <ExternalLink className="w-3 h-3 shrink-0" />
                                          </a>
                                        )}
                                    </div>
                                  </div>
                                );
                              })()}

                              <div
                                key={`lobby-paypal-${isCustomPublic ? 'pub' : 'priv'}-${paypalRetryKey}`}
                                ref={paypalContainerRef}
                                className={
                                  paypalError && !paypalLoading
                                    ? 'hidden'
                                    : paypalSdkReady
                                      ? 'relative z-20 pointer-events-auto min-h-[44px] rounded-lg overflow-hidden'
                                      : 'min-h-[44px]'
                                }
                              />

                              <p className="text-center text-[10px] text-slate-400 leading-snug">
                                Paid exclusively via PayPal or Card • Automatically redirects into your live lobby room URL after payment.
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="rounded-2xl bg-[#101526] border border-[#5C1D2E]/50 p-4 sm:p-5 text-center space-y-3">
                    <label
                      htmlFor="watch-party-code-input"
                      className="block text-xs font-black text-rose-300 uppercase tracking-[0.18em]"
                    >
                      ENTER PARTY CODE
                    </label>

                    <input
                      id="watch-party-code-input"
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleJoinByCode(joinCodeInput);
                        }
                      }}
                      placeholder="DW-4TRJJE"
                      className="w-full max-w-xs mx-auto block min-h-[48px] px-4 rounded-xl bg-[#070A12] border border-rose-400/45 text-center font-mono-num text-base sm:text-lg font-black tracking-widest text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-300"
                    />

                    <button
                      type="button"
                      disabled={joining || !joinCodeInput.trim()}
                      onClick={() => void handleJoinByCode(joinCodeInput)}
                      className="w-full max-w-xs mx-auto min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 text-white text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(225,29,72,0.38)] hover:brightness-110 disabled:opacity-50 cursor-pointer transition"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{joining ? 'Checking...' : 'Enter Watch Lobby'}</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-0.5">
                      <div className="flex items-center gap-2">
                        <Flame className="w-4 h-4 text-rose-400" />
                        <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider">
                          Live Public Lobbies ({publicRooms.length})
                        </h3>
                      </div>
                      <span className="text-[11px] text-rose-300 font-semibold">
                        Free Guest Entry
                      </span>
                    </div>

                    {publicRooms.length === 0 ? (
                      <div className="rounded-2xl bg-white/[0.03] border border-[#5C1D2E]/50 p-5 text-center space-y-1.5">
                        <Film className="w-6 h-6 text-rose-400/75 mx-auto" />
                        <p className="text-xs font-semibold text-slate-300">
                          No public parties active right now
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Switch to the Create tab to launch a free or VIP public room!
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {publicRooms.map((room) => {
                          const capacity = getWatchPartyCapacity(room);
                          const viewerCount = Math.max(1, room.viewerCount || 1);
                          const isFull = viewerCount >= capacity;
                          const isVipHost = isPaidCustomRoomData(room);

                          return (
                            <div
                              key={room.roomId}
                              className={`rounded-xl p-3 flex items-center justify-between gap-3 transition border ${
                                isVipHost
                                  ? 'bg-gradient-to-r from-rose-950/60 via-[#12172D] to-[#0D0B0E] border-rose-400/55 shadow-[0_0_20px_rgba(225,29,72,0.22)] hover:border-rose-400/75'
                                  : 'bg-[#101526] border-[#5C1D2E]/50 hover:border-rose-400/45'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-10 h-14 rounded-lg overflow-hidden bg-gradient-to-br from-rose-950 via-[#11162B] to-[#080B14] border border-[#5C1D2E]/50 shrink-0">
                                  {room.coverImage ? (
                                    <img
                                      src={room.coverImage}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                      }}
                                      className="w-full h-full object-cover object-top brightness-110 contrast-105 saturate-110"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      {isVipHost ? (
                                        <Crown className="w-4 h-4 text-rose-300" />
                                      ) : (
                                        <Film className="w-4 h-4 text-rose-400" />
                                      )}
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="inline-block w-2 h-2 rounded-full bg-rose-400 animate-pulse shrink-0" />
                                    {isVipHost && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gradient-to-r from-rose-600 to-orange-600 text-[9px] font-black uppercase tracking-wider text-white shrink-0 whitespace-nowrap">
                                        <Crown className="w-2.5 h-2.5 shrink-0" />
                                        <span>VIP HOST</span>
                                      </span>
                                    )}
                                    <span className="font-mono-num text-[11px] font-bold text-rose-300">
                                      {room.roomCode || room.roomId}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-slate-300">
                                      {room.category}
                                    </span>
                                    <span className="font-mono-num text-[10px] text-slate-300">
                                      {viewerCount} / {capacity} watching
                                    </span>
                                    {isFull && (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-950/85 border border-rose-500/50 text-[9px] font-extrabold text-rose-300 uppercase tracking-wide">
                                        Room Full
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs sm:text-sm font-bold text-white truncate">
                                    {isVipHost
                                      ? room.title || room.episodeTitle
                                      : sanitizeVideoTitle(room.title || room.episodeTitle || '')}
                                  </p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    Host: {room.hostName} ·{' '}
                                    {isVipHost
                                      ? 'Free Guest Entry'
                                      : sanitizeVideoTitle(room.episodeLabel || '')}
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={joining || isFull}
                                onClick={() => {
                                  setErrorMsg(null);
                                  onClose();
                                  onRequestJoinRoom(room);
                                }}
                                className={`min-h-[40px] px-4 rounded-xl text-xs font-black inline-flex items-center gap-1 shrink-0 transition ${
                                  isFull
                                    ? 'bg-slate-800 text-slate-500 border border-[#5C1D2E]/50 cursor-not-allowed opacity-60'
                                    : isVipHost
                                      ? 'bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 text-white cursor-pointer hover:brightness-110 shadow-[0_4px_14px_rgba(225,29,72,0.35)]'
                                      : 'bg-rose-400 hover:bg-rose-300 text-slate-950 cursor-pointer'
                                }`}
                              >
                                {isFull ? (
                                  <span>Room Full</span>
                                ) : (
                                  <>
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    <span>Join</span>
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
