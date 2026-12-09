import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Film,
  Flame,
  Globe,
  Link2,
  Lock,
  Play,
  Radio,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  WATCH_PARTY_PRIVATE_CAPACITY,
  WATCH_PARTY_PUBLIC_CAPACITY,
  buildWatchPartyInviteLink,
  getEpisodeSeriesId,
  resolveVideoSource,
} from '../constants';
import {
  ensureWatchPartyAuth,
  fetchWatchPartyRoom,
  getWatchPartyCapacity,
  isWatchPartyRoomFull,
  isWatchPartyRoomOpen,
  normalizeRoomCode,
  subscribePublicWatchParties,
} from '../services/watchPartyService';
import { DramaEpisode, WatchPartyRoom } from '../types';
import {
  MODERN_GENRES,
  ModernGenre,
  isEnglishCatalogTitle,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';

interface WatchPartyLobbyModalProps {
  open: boolean;
  episodes: DramaEpisode[];
  initialEpisode?: DramaEpisode | null;
  initialTab?: 'create' | 'join';
  initialCreatedRoom?: WatchPartyRoom | null;
  activeRoom?: WatchPartyRoom | null;
  playerCoins?: number;
  onCreateFreeRoom: (episode: DramaEpisode, isPublic: boolean) => Promise<WatchPartyRoom | null>;
  onEnterCreatedRoom: (room: WatchPartyRoom) => void;
  onRequestJoinRoom: (room: WatchPartyRoom) => void;
  onNotify?: (message: string, tone?: 'gold' | 'neutral' | 'error') => void;
  onClose: () => void;
}

type LobbyModalTab = 'create' | 'join';

export const WatchPartyLobbyModal: React.FC<WatchPartyLobbyModalProps> = ({
  open,
  episodes,
  initialEpisode = null,
  initialTab = 'create',
  initialCreatedRoom = null,
  activeRoom = null,
  playerCoins = 0,
  onCreateFreeRoom,
  onEnterCreatedRoom,
  onRequestJoinRoom,
  onNotify,
  onClose,
}) => {
  const [modalTab, setModalTab] = useState<LobbyModalTab>(initialTab);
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

  useEffect(() => {
    if (!open) {
      setCreatingRoom(false);
      setCreatedRoomReady(null);
      setCopiedType(null);
      setErrorMsg(null);
      setLobbyGenre('All');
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

  const allPlayableEpisodes = useMemo(() => {
    const map = new Map<string, DramaEpisode>();
    const tryAdd = (ep: DramaEpisode | null | undefined) => {
      if (!ep?.id || map.has(ep.id)) return;
      if (!isEnglishCatalogTitle(ep.title, ep.category)) return;
      const rawUrl = (ep.videoUrl || ep.youtubeUrl || '').trim();
      if (!rawUrl || resolveVideoSource(rawUrl).kind === 'empty') return;
      map.set(ep.id, ep);
    };

    tryAdd(initialEpisode);
    [...episodes]
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .forEach(tryAdd);

    return Array.from(map.values());
  }, [initialEpisode, episodes]);

  const lobbyMovies = useMemo(() => {
    return episodes.filter((ep) => ep.isLobbyMovie === true);
  }, [episodes]);

  const { filteredEpisodes, seriesCountMap } = useMemo(() => {
    const genreFiltered =
      lobbyGenre === 'All'
        ? allPlayableEpisodes
        : allPlayableEpisodes.filter(
            (ep) => (ep.category || 'Drama').toLowerCase() === lobbyGenre.toLowerCase()
          );

    const counts = new Map<string, number>();
    for (const ep of allPlayableEpisodes) {
      const sId = getEpisodeSeriesId(ep);
      counts.set(sId, (counts.get(sId) || 0) + 1);
    }

    return {
      filteredEpisodes: genreFiltered.slice(0, 120),
      seriesCountMap: counts,
    };
  }, [allPlayableEpisodes, lobbyGenre]);

  useEffect(() => {
    if (!open) return;
    const validPool = filteredEpisodes.length > 0 ? filteredEpisodes : allPlayableEpisodes;
    if (initialEpisode?.id && validPool.some((ep) => ep.id === initialEpisode.id)) {
      setSelectedEpisodeId(initialEpisode.id);
    } else if (validPool[0]?.id) {
      setSelectedEpisodeId((prev) =>
        prev && validPool.some((ep) => ep.id === prev)
          ? prev
          : validPool[0].id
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
      onNotify?.(toastMsg, 'gold');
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
        onNotify?.(toastMsg, 'gold');
        window.setTimeout(() => setCopiedType(null), 2000);
      } catch {
        onNotify?.(`Room Code: ${value}`, 'neutral');
      }
    }
  };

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
      className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-3.5 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl my-auto rounded-2xl bg-[#0D0D13] border border-[#D4AF37]/45 shadow-[0_24px_72px_rgba(0,0,0,0.95)] overflow-hidden">
        {createdRoomReady ? (
          (() => {
            const readyCode = createdRoomReady.roomCode || createdRoomReady.roomId;
            const inviteUrl = buildWatchPartyInviteLink(readyCode);
            const isReadyPrivate =
              createdRoomReady.isPrivate === true || createdRoomReady.isPublic === false;
            return (
              <div className="p-5 sm:p-7 space-y-5 text-center bg-gradient-to-b from-[#1B150A]/90 via-[#0F0F16] to-[#0A0A0F]">
                <button
                  type="button"
                  onClick={() => {
                    setCreatedRoomReady(null);
                    onClose();
                  }}
                  aria-label="Close Room Ready modal"
                  className="absolute top-3.5 right-3.5 h-9 w-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="mx-auto w-14 h-14 rounded-2xl gold-gradient-bg text-[#181307] flex items-center justify-center shadow-[0_0_28px_rgba(212,175,55,0.5)]">
                  <CheckCircle2 className="w-7 h-7" />
                </div>

                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-[10px] font-black uppercase tracking-widest text-emerald-300">
                    {isReadyPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                    <span>Room Ready · {isReadyPrivate ? 'Private Lobby' : 'Public Lobby'}</span>
                  </span>
                  <h2 className="text-xl sm:text-2xl font-display font-extrabold text-white">
                    Share Your Room Code
                  </h2>
                  <p className="text-xs text-zinc-300 line-clamp-1">
                    {sanitizeVideoTitle(createdRoomReady.title || createdRoomReady.episodeTitle || '')}
                  </p>
                </div>

                <div className="rounded-2xl bg-black/75 border border-[#D4AF37]/50 p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                      Unique Room Code
                    </p>
                    <p className="font-mono-num text-2xl sm:text-3xl font-black tracking-[0.18em] text-[#FCE7A2]">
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
                      className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/45 text-xs font-black text-[#FCE7A2] inline-flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-[0.98]"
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
                      className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/45 text-xs font-black text-[#FCE7A2] inline-flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-[0.98]"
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
                    className="w-full min-h-[52px] px-5 rounded-2xl gold-gradient-bg text-[#181307] text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-[0.98] cursor-pointer transition"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Enter Lobby</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCreatedRoomReady(null)}
                    className="text-xs font-semibold text-zinc-400 hover:text-zinc-200 underline underline-offset-4 cursor-pointer"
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
        <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] bg-gradient-to-r from-[#1a1407] via-[#111118] to-[#0D0D13] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl gold-gradient-bg text-[#181307] flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(212,175,55,0.45)]">
              <Users className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-display font-bold text-white truncate">
                  Watch Party Lobby
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-extrabold text-emerald-300 uppercase tracking-wider shrink-0">
                  Free Host
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                Host public or private rooms &amp; watch live in sync
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Watch Party lobby"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 border border-white/10 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-Tab Navigation ('Create' & 'Join') */}
        <div className="px-4 sm:px-6 pt-3 pb-2 bg-[#0f0f16] border-b border-white/[0.06]">
          <div
            role="tablist"
            aria-label="Watch Party sections"
            className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black/60 border border-white/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modalTab === 'create'}
              onClick={() => {
                setErrorMsg(null);
                setModalTab('create');
              }}
              className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                modalTab === 'create'
                  ? 'gold-gradient-bg text-[#181307] shadow-[0_4px_16px_rgba(212,175,55,0.35)]'
                  : 'text-zinc-300 hover:text-white hover:bg-white/5'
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
              className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                modalTab === 'join'
                  ? 'gold-gradient-bg text-[#181307] shadow-[0_4px_16px_rgba(212,175,55,0.35)]'
                  : 'text-zinc-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Join</span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[72dvh] overflow-y-auto">
          {errorMsg && (
            <div className="rounded-xl bg-red-950/60 border border-red-500/50 px-3.5 py-2.5 text-xs font-semibold text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Active Room Banner */}
          {activeRoom && isWatchPartyRoomOpen(activeRoom) && (
            <div className="rounded-2xl bg-gradient-to-br from-[#211807] to-[#121218] border border-[#D4AF37]/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#FCE7A2]">
                    Active Room: {activeRoom.roomCode || activeRoom.roomId}
                  </span>
                </div>
                <span className="text-[11px] text-amber-200/80 truncate">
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
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/45 text-xs font-bold text-[#FCE7A2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
                  className="min-h-[40px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs font-black cursor-pointer"
                >
                  Return to Room
                </button>
              </div>
            </div>
          )}

          {modalTab === 'create' ? (
            (
              <div className="rounded-2xl bg-[#13131b] border border-[#D4AF37]/30 p-3.5 sm:p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#FBBF24]" />
                    <h3 className="text-sm font-bold text-white">Host a Free Watch Party</h3>
                  </div>

                  {/* Public / Private Segmented Toggle */}
                  <div
                    role="group"
                    aria-label="Lobby visibility"
                    className="inline-flex items-center rounded-full bg-black/60 border border-white/10 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setIsPublicRoom(true)}
                      aria-pressed={isPublicRoom}
                      className={`min-h-[34px] px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                        isPublicRoom
                          ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                          : 'text-zinc-400 hover:text-white border border-transparent'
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
                          ? 'bg-amber-400/20 border border-amber-400/50 text-[#FCE7A2]'
                          : 'text-zinc-400 hover:text-white border border-transparent'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Private ({WATCH_PARTY_PRIVATE_CAPACITY})</span>
                    </button>
                  </div>
                </div>

                {/* Dedicated Feature Movies Shelf */}
                {lobbyMovies.length > 0 && (
                  <div className="space-y-2 pb-3 border-b border-white/[0.08]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#FCE7A2] flex items-center gap-1.5">
                        <span>🎬 Feature Movies</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-[10px] font-mono-num text-amber-300">
                          {lobbyMovies.length}
                        </span>
                      </span>
                      <span className="text-[10px] text-zinc-400">One-click Movie Night</span>
                    </div>
                    <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                      {lobbyMovies.map((movie) => {
                        const isSelected = selectedEpisode?.id === movie.id;
                        const poster = movie.coverImage || movie.posterUrl || movie.thumbnailUrl || '';
                        return (
                          <button
                            key={`feature-movie-${movie.id}`}
                            type="button"
                            onClick={() => setSelectedEpisodeId(movie.id)}
                            className={`w-[125px] shrink-0 text-left rounded-xl p-2 border transition cursor-pointer flex flex-col gap-1.5 ${
                              isSelected
                                ? 'bg-[#241a07]/95 border-[#FBBF24] ring-2 ring-[#FBBF24]/50 shadow-[0_0_16px_rgba(251,191,36,0.3)]'
                                : 'bg-black/50 border-white/10 hover:border-[#D4AF37]/50'
                            }`}
                          >
                            <div className="w-full aspect-[2/3] rounded-lg overflow-hidden bg-black/80 relative border border-white/10">
                              {poster ? (
                                <img
                                  src={poster}
                                  alt={sanitizeVideoTitle(movie.title)}
                                  className="w-full h-full object-cover brightness-110 contrast-105 saturate-110"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-500">
                                  Movie
                                </div>
                              )}
                              {movie.category && (
                                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[9px] font-extrabold text-[#FCE7A2]">
                                  {movie.category}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-xs font-bold text-white truncate">{sanitizeVideoTitle(movie.title)}</p>
                              <p className="text-[10px] font-mono-num text-zinc-400">{movie.duration || '1h 45m'}</p>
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
                    <span className="block text-[11px] font-semibold text-zinc-400">
                      Pick Episodic Series ({isPublicRoom ? 'Visible in Public Lobbies' : 'Hidden · Join by Code Only'})
                    </span>
                    <span className="text-[11px] font-mono-num text-amber-300 font-bold">
                      {filteredEpisodes.length} Available
                    </span>
                  </div>

                  {/* Category Filter Pills (All, Romance, Horror, Thriller, Drama, Anime) */}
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
                              ? 'gold-gradient-bg border-amber-200 text-[#181307]'
                              : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white'
                          }`}
                        >
                          {genre}
                        </button>
                      );
                    })}
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                    {filteredEpisodes.length === 0 ? (
                      <div className="rounded-xl bg-black/40 border border-white/10 p-4 text-center text-xs text-zinc-400">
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
                                ? 'bg-[#241a07]/90 border-[#FBBF24] shadow-[0_0_14px_rgba(251,191,36,0.22)]'
                                : 'bg-black/45 border-white/10 hover:border-[#D4AF37]/45'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-10 h-14 rounded-lg overflow-hidden bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c] border border-white/10 shrink-0">
                                {poster ? (
                                  <img
                                    src={poster}
                                    alt=""
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                    className="w-full h-full object-cover brightness-110 contrast-105 saturate-110"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <Film className="w-4 h-4 text-amber-400" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-bold uppercase text-amber-300">
                                    {ep.category || 'Drama'}
                                  </span>
                                  <span className="font-mono-num text-[10px] font-bold text-[#FCE7A2]">
                                    {ep.episodeLabel}
                                  </span>
                                  {(seriesCountMap.get(getEpisodeSeriesId(ep)) || 0) >= 2 && (
                                    <span className="font-mono-num text-[10px] text-zinc-400">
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
                                  ? 'gold-gradient-bg border-amber-200 text-[#181307]'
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
                  className="w-full min-h-[48px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(212,175,55,0.4)] hover:brightness-105 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{creatingRoom ? 'Creating Room...' : 'Create Room'}</span>
                </button>
              </div>
            )
          ) : (
            <div className="space-y-5">
              <div className="rounded-2xl bg-[#13131b] border border-[#D4AF37]/35 p-4 sm:p-5 text-center space-y-3">
                <label
                  htmlFor="watch-party-code-input"
                  className="block text-xs font-black text-[#FCE7A2] uppercase tracking-[0.18em]"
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
                  className="w-full max-w-xs mx-auto block min-h-[48px] px-4 rounded-xl bg-black/70 border border-[#D4AF37]/45 text-center font-mono-num text-base sm:text-lg font-black tracking-widest text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FBBF24]"
                />

                <button
                  type="button"
                  disabled={joining || !joinCodeInput.trim()}
                  onClick={() => void handleJoinByCode(joinCodeInput)}
                  className="w-full max-w-xs mx-auto min-h-[46px] px-6 rounded-xl gold-gradient-bg text-[#181307] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(212,175,55,0.38)] hover:brightness-105 disabled:opacity-50 cursor-pointer transition"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{joining ? 'Checking...' : 'Enter Watch Lobby'}</span>
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-400" />
                    <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider">
                      Live Public Lobbies ({publicRooms.length})
                    </h3>
                  </div>
                  <span className="text-[11px] text-zinc-400">Live Sync</span>
                </div>

                {publicRooms.length === 0 ? (
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-5 text-center space-y-1.5">
                    <Film className="w-6 h-6 text-amber-400/60 mx-auto" />
                    <p className="text-xs font-semibold text-zinc-300">
                      No public parties active right now
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Switch to the Create tab to launch a free public room!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {publicRooms.map((room) => {
                      const capacity = getWatchPartyCapacity(room);
                      const viewerCount = Math.max(1, room.viewerCount || 1);
                      const isFull = viewerCount >= capacity;

                      return (
                        <div
                          key={room.roomId}
                          className="rounded-xl bg-[#13131b] border border-white/10 hover:border-[#D4AF37]/45 p-3 flex items-center justify-between gap-3 transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-14 rounded-lg overflow-hidden bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c] border border-white/10 shrink-0">
                              {room.coverImage ? (
                                <img
                                  src={room.coverImage}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                  className="w-full h-full object-cover brightness-110 contrast-105 saturate-110"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <Film className="w-4 h-4 text-amber-400" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                <span className="font-mono-num text-[11px] font-bold text-[#FCE7A2]">
                                  {room.roomCode || room.roomId}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-zinc-300">
                                  {room.category}
                                </span>
                                <span className="font-mono-num text-[10px] text-zinc-400">
                                  {viewerCount} / {capacity} watching
                                </span>
                                {isFull && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-950/80 border border-red-500/50 text-[9px] font-extrabold text-red-300 uppercase tracking-wide">
                                    Room Full
                                  </span>
                                )}
                              </div>
                              <p className="text-xs sm:text-sm font-bold text-white truncate">
                                {sanitizeVideoTitle(room.title || room.episodeTitle || '')}
                              </p>
                              <p className="text-[11px] text-zinc-400 truncate">
                                Host: {room.hostName} · {sanitizeVideoTitle(room.episodeLabel || '')}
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
                                ? 'bg-zinc-800 text-zinc-500 border border-white/10 cursor-not-allowed opacity-60'
                                : 'gold-gradient-bg text-[#181307] cursor-pointer hover:brightness-105'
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
