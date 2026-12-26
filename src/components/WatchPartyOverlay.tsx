import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Film,
  Search,
  Send,
  Tv,
  X,
} from 'lucide-react';
import {
  getEpisodeSeriesId,
  resolveVideoSource,
} from '../constants';
import {
  getWatchPartyClientUid,
  seedWatchPartyRoomCache,
  sendWatchPartyMessage,
  sendWatchPartyReaction,
  subscribeWatchPartyMessages,
  subscribeWatchPartyReactions,
} from '../services/watchPartyService';
import {
  DramaEpisode,
  WatchPartyEmoji,
  WatchPartyMessage,
  WatchPartyRoom,
} from '../types';
import {
  MODERN_GENRES,
  ModernGenre,
  isEnglishCatalogTitle,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';

const LOBBY_FREE_EMOJIS: WatchPartyEmoji[] = ['❤️', '🔥', '😂', '😱', '👏'];
const CHAT_BUBBLE_LIFETIME_MS = 5050;

interface FloatingBurstReaction {
  localKey: string;
  emoji: WatchPartyEmoji;
  username: string;
  isSuper: boolean;
  superCost: number;
  vipLabel?: string;
  rightPx: number;
}

interface FloatingChatPill {
  localKey: string;
  message: WatchPartyMessage;
}

interface WatchPartyOverlayProps {
  room: WatchPartyRoom;
  role: 'host' | 'guest';
  username: string;
  episodes: DramaEpisode[];
  episodeSwitcherOpen: boolean;
  onCloseEpisodeSwitcher: () => void;
  onRequestSwitchEpisode: (episode: DramaEpisode) => void;
  onNotify?: (message: string, tone?: 'gold' | 'neutral' | 'error') => void;
}

export const WatchPartyOverlay: React.FC<WatchPartyOverlayProps> = ({
  room,
  role,
  username,
  episodes,
  episodeSwitcherOpen,
  onCloseEpisodeSwitcher,
  onRequestSwitchEpisode,
  onNotify,
}) => {
  const [floatingChatPills, setFloatingChatPills] = useState<FloatingChatPill[]>([]);
  const [floatingBursts, setFloatingBursts] = useState<FloatingBurstReaction[]>([]);
  const [chatInput, setChatInput] = useState('');

  const [switcherGenre, setSwitcherGenre] = useState<ModernGenre>('All');
  const [switcherSearch, setSwitcherSearch] = useState('');

  const seenReactionIdsRef = useRef<Set<string>>(new Set());
  const initialReactionSnapDoneRef = useRef(false);
  const pendingLocalReactionsRef = useRef<Array<{ emoji: string; expiresAtMs: number }>>([]);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const initialMessageSnapDoneRef = useRef(false);
  const pendingLocalMessagesRef = useRef<Array<{ text: string; expiresAtMs: number }>>([]);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const pillTimersRef = useRef<number[]>([]);
  const reactionTimersRef = useRef<number[]>([]);

  useEffect(() => {
    seedWatchPartyRoomCache(room);
  }, [room]);

  useEffect(() => {
    seedWatchPartyRoomCache(room);
    seenReactionIdsRef.current.clear();
    initialReactionSnapDoneRef.current = false;
    pendingLocalReactionsRef.current = [];
    seenMessageIdsRef.current.clear();
    initialMessageSnapDoneRef.current = false;
    pendingLocalMessagesRef.current = [];
    setFloatingChatPills([]);
    setFloatingBursts([]);

    const unsubMessages = subscribeWatchPartyMessages(
      room.roomId,
      (list) => {
        const nowMs = Date.now();
        const myUid = getWatchPartyClientUid();
        pendingLocalMessagesRef.current = pendingLocalMessagesRef.current.filter(
          (entry) => entry.expiresAtMs > nowMs
        );
        const freshlyArrived: FloatingChatPill[] = [];

        if (!initialMessageSnapDoneRef.current) {
          list.forEach((m) => {
            seenMessageIdsRef.current.add(m.id);
          });
          initialMessageSnapDoneRef.current = true;
        } else {
          list.forEach((m) => {
            if (seenMessageIdsRef.current.has(m.id)) return;
            seenMessageIdsRef.current.add(m.id);
            if (m.uid === myUid || m.username === username) {
              const matchIdx = pendingLocalMessagesRef.current.findIndex(
                (entry) => entry.text === m.text
              );
              if (matchIdx >= 0) {
                pendingLocalMessagesRef.current.splice(matchIdx, 1);
                return;
              }
            }
            freshlyArrived.push({ localKey: `${m.id}_${nowMs}`, message: m });
          });
        }

        if (freshlyArrived.length > 0) {
          const capped = freshlyArrived.slice(-4);
          setFloatingChatPills((prev) => [...prev, ...capped].slice(-4));
          capped.forEach((item) => {
            const timerId = window.setTimeout(() => {
              setFloatingChatPills((prev) =>
                prev.filter((pill) => pill.localKey !== item.localKey)
              );
            }, CHAT_BUBBLE_LIFETIME_MS);
            pillTimersRef.current.push(timerId);
          });
        }
      },
      () => {}
    );

    const unsubReactions = subscribeWatchPartyReactions(
      room.roomId,
      (list) => {
        const nowMs = Date.now();
        const myUid = getWatchPartyClientUid();
        pendingLocalReactionsRef.current = pendingLocalReactionsRef.current.filter(
          (entry) => entry.expiresAtMs > nowMs
        );
        if (!initialReactionSnapDoneRef.current) {
          list.forEach((rx) => seenReactionIdsRef.current.add(rx.id));
          initialReactionSnapDoneRef.current = true;
          return;
        }
        const newlyAdded: FloatingBurstReaction[] = [];
        list.forEach((rx) => {
          if (seenReactionIdsRef.current.has(rx.id)) return;
          seenReactionIdsRef.current.add(rx.id);
          if (rx.uid === myUid || rx.username === username) {
            const matchIdx = pendingLocalReactionsRef.current.findIndex(
              (entry) => entry.emoji === rx.emoji
            );
            if (matchIdx >= 0) {
              pendingLocalReactionsRef.current.splice(matchIdx, 1);
              return;
            }
          }
          newlyAdded.push({
            localKey: `${rx.id}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
            emoji: rx.emoji,
            username: rx.username,
            isSuper: rx.isSuper,
            superCost: rx.superCost || 0,
            vipLabel: rx.vipLabel,
            rightPx: 14 + Math.round(Math.random() * 52),
          });
        });
        if (newlyAdded.length > 0) {
          setFloatingBursts((prev) => [...prev, ...newlyAdded].slice(-20));
          newlyAdded.forEach((item) => {
            const timerId = window.setTimeout(
              () => {
                setFloatingBursts((prev) => prev.filter((b) => b.localKey !== item.localKey));
              },
              item.isSuper ? 3400 : 2700
            );
            reactionTimersRef.current.push(timerId);
          });
        }
      },
      () => {}
    );

    return () => {
      unsubMessages();
      unsubReactions();
      pillTimersRef.current.forEach((id) => window.clearTimeout(id));
      pillTimersRef.current = [];
      reactionTimersRef.current.forEach((id) => window.clearTimeout(id));
      reactionTimersRef.current = [];
    };
  }, [room.roomId, username]);

  const { switcherCatalog, switcherSeriesCountMap } = useMemo(() => {
    const map = new Map<string, DramaEpisode>();
    const tryAdd = (ep: DramaEpisode) => {
      if (!ep?.id || map.has(ep.id)) return;
      if (!isEnglishCatalogTitle(ep.title)) return;
      const rawUrl = (ep.videoUrl || ep.youtubeUrl || '').trim();
      if (!rawUrl || resolveVideoSource(rawUrl).kind === 'empty') return;
      map.set(ep.id, ep);
    };

    const currentSeriesId =
      room.seriesId || (room.seriesTitle ? getEpisodeSeriesId({ series: room.seriesTitle }) : '');
    if (currentSeriesId) {
      episodes
        .filter((ep) => getEpisodeSeriesId(ep) === currentSeriesId)
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
        .forEach(tryAdd);
    }

    if (switcherGenre === 'All') {
      episodes.forEach(tryAdd);
    } else {
      episodes
        .filter((ep) => (ep.category || '').toLowerCase() === switcherGenre.toLowerCase())
        .forEach(tryAdd);
    }

    const bySeries = new Map<string, DramaEpisode[]>();
    for (const ep of map.values()) {
      const sId = getEpisodeSeriesId(ep);
      const list = bySeries.get(sId) || [];
      list.push(ep);
      bySeries.set(sId, list);
    }

    const counts = new Map<string, number>();
    const all: DramaEpisode[] = [];
    for (const [sId, list] of bySeries.entries()) {
      if (list.length < 1 && sId !== currentSeriesId) continue;
      const sorted = [...list].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      counts.set(sId, sorted.length);
      all.push(...sorted);
    }

    const cleanQ = switcherSearch.trim().toLowerCase();
    if (!cleanQ) {
      const currentSeriesEps = all.filter((ep) => getEpisodeSeriesId(ep) === currentSeriesId);
      const otherSeriesEps = all.filter((ep) => getEpisodeSeriesId(ep) !== currentSeriesId);
      return {
        switcherCatalog: [...currentSeriesEps, ...otherSeriesEps].slice(0, 120),
        switcherSeriesCountMap: counts,
      };
    }
    const tokens = cleanQ.split(/\s+/).filter(Boolean);
    return {
      switcherCatalog: all
        .filter((ep) => {
          const hay = `${ep.title} ${ep.series} ${ep.category || ''} ${ep.episodeLabel} ${ep.synopsis || ''}`.toLowerCase();
          return tokens.every((token) => hay.includes(token));
        })
        .slice(0, 80),
      switcherSeriesCountMap: counts,
    };
  }, [episodes, switcherGenre, switcherSearch, room.seriesId, room.seriesTitle]);

  const spawnLocalChatPill = (cleanText: string) => {
    const nowMs = Date.now();
    const localKey = `local_msg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const myUid = getWatchPartyClientUid();
    pendingLocalMessagesRef.current.push({ text: cleanText, expiresAtMs: nowMs + 8000 });
    const pill: FloatingChatPill = {
      localKey,
      message: {
        id: localKey,
        roomId: room.roomId,
        uid: role === 'host' ? room.hostUid : myUid,
        username: username || 'Player',
        text: cleanText,
        isSuper: false,
        superCost: 0,
      },
    };
    setFloatingChatPills((prev) => [...prev, pill].slice(-4));
    const timerId = window.setTimeout(() => {
      setFloatingChatPills((prev) => prev.filter((item) => item.localKey !== localKey));
    }, CHAT_BUBBLE_LIFETIME_MS);
    pillTimersRef.current.push(timerId);
  };

  const spawnLocalReactionBurst = (emoji: WatchPartyEmoji) => {
    const nowMs = Date.now();
    const localKey = `local_rx_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    pendingLocalReactionsRef.current.push({ emoji, expiresAtMs: nowMs + 8000 });
    const burst: FloatingBurstReaction = {
      localKey,
      emoji,
      username: username || 'Player',
      isSuper: false,
      superCost: 0,
      rightPx: 14 + Math.round(Math.random() * 52),
    };
    setFloatingBursts((prev) => [...prev, burst].slice(-20));
    const timerId = window.setTimeout(() => {
      setFloatingBursts((prev) => prev.filter((b) => b.localKey !== localKey));
    }, 2700);
    reactionTimersRef.current.push(timerId);
  };

  const handleSendChat = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const rawValue = chatInput || chatInputRef.current?.value || '';
    const clean = rawValue.trim();
    if (!clean) return;

    setChatInput('');
    if (chatInputRef.current) {
      chatInputRef.current.value = '';
    }

    spawnLocalChatPill(clean);

    try {
      await sendWatchPartyMessage(room.roomId, {
        username,
        text: clean,
        isSuper: false,
      });
    } catch {
      onNotify?.('Message shown locally — reconnecting live sync.', 'neutral');
    }
  };

  const handleFreeReaction = (emoji: WatchPartyEmoji) => {
    spawnLocalReactionBurst(emoji);
    void sendWatchPartyReaction(room.roomId, {
      username,
      emoji,
      isSuper: false,
      superCost: 0,
    }).catch(() => {});
  };

  return (
    <>
      {/* 1. Bottom-Left Disappearing Glass Chat Bubbles (Auto-Fade After 5s) */}
      {floatingChatPills.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute bottom-[max(7.1rem,calc(env(safe-area-inset-bottom)+6.75rem))] left-3 sm:left-4 z-25 max-w-[min(76vw,340px)] flex flex-col items-start gap-1.5"
        >
          {floatingChatPills.slice(-4).map(({ localKey, message }) => (
            <div
              key={localKey}
              className={`watch-party-chat-pill bg-black/50 backdrop-blur-md rounded-full px-3 py-1.5 text-xs leading-snug shadow-[0_4px_16px_rgba(0,0,0,0.45)] border max-w-full ${
                message.isSuper
                  ? 'border-[#E11D48]/65 text-[#FFF8E7]'
                  : 'border-white/20 text-white'
              }`}
            >
              <span
                className={`font-black mr-1.5 ${
                  message.uid === room.hostUid ? 'text-rose-300' : 'text-[#FDA4AF]'
                }`}
              >
                {message.uid === room.hostUid ? '👑 ' : ''}
                {message.username}:
              </span>
              <span className="break-words">{message.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* 2. Right-Side Rising Floating Emoji Reactions Layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-25 overflow-hidden"
      >
        {floatingBursts.map((burst) =>
          burst.isSuper ? (
            <div
              key={burst.localKey}
              className="watch-party-vip-float absolute bottom-[max(7.1rem,calc(env(safe-area-inset-bottom)+6.75rem))] flex flex-col items-end gap-1"
              style={{ right: `${burst.rightPx}px` }}
            >
              <span className="text-5xl sm:text-6xl drop-shadow-[0_0_24px_rgba(225,29,72,0.95)]">
                {burst.emoji}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider whitespace-nowrap shadow-lg border gold-gradient-bg border-rose-100 text-[#FFFFFF]">
                {burst.emoji} {burst.username}
              </span>
            </div>
          ) : (
            <div
              key={burst.localKey}
              className="watch-party-float absolute bottom-[max(7rem,calc(env(safe-area-inset-bottom)+6.6rem))] flex flex-col items-center"
              style={{ right: `${burst.rightPx}px` }}
            >
              <span className="text-3xl sm:text-4xl drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)]">
                {burst.emoji}
              </span>
            </div>
          )
        )}
      </div>

      {/* 3. Compact Translucent Floating Input Bar + Right Quick-Tap Emoji Buttons (❤️, 🔥, 😂, 😱, 👏) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="cinema-bottom-vignette pointer-events-none absolute inset-x-0 bottom-0 z-30 px-2.5 sm:px-4 pt-14 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <form
            onSubmit={(e) => void handleSendChat(e)}
            className="flex-1 min-w-0 flex items-center gap-1.5"
          >
            <input
              ref={chatInputRef}
              type="text"
              maxLength={240}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say something..."
              aria-label="Say something in Watch Party chat"
              className="flex-1 min-w-0 h-9 sm:h-10 px-3 sm:px-3.5 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-xs text-white placeholder:text-white/70 focus:outline-none focus:border-[#E11D48]"
            />
            {chatInput.trim().length > 0 && (
              <button
                type="submit"
                aria-label="Send chat message"
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-full gold-gradient-bg text-[#FFFFFF] flex items-center justify-center shrink-0 cursor-pointer shadow-md active:scale-95 transition"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>

          <div className="flex items-center gap-1 shrink-0">
            {LOBBY_FREE_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleFreeReaction(emoji)}
                aria-label={`React with ${emoji}`}
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/20 text-sm sm:text-base flex items-center justify-center active:scale-90 cursor-pointer transition shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Host Episode Switcher Modal */}
      {episodeSwitcherOpen && role === 'host' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Switch Watch Party Episode"
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) onCloseEpisodeSwitcher();
          }}
          className="fixed inset-0 z-[85] bg-black/85 backdrop-blur-md flex items-center justify-center p-3.5 sm:p-5"
        >
          <div className="w-full max-w-lg max-h-[82dvh] rounded-2xl bg-[#240A12] border border-[#E11D48]/50 flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3.5 border-b border-[#5C1D2E]/50 flex items-center justify-between gap-2 bg-[#141108]">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-[#E11D48] shrink-0" />
                  <h3 className="text-sm sm:text-base font-display font-bold text-white truncate">
                    Switch Lobby Episode
                  </h3>
                </div>
                <p className="text-[11px] text-rose-200/85">
                  Switch the movie immediately in sync for everyone
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseEpisodeSwitcher}
                aria-label="Close episode switcher"
                className="min-h-[36px] min-w-[36px] rounded-xl bg-white/5 border border-[#5C1D2E]/50 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 pt-3 pb-1 border-b border-white/[0.06]">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-rose-400/80 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={switcherSearch}
                  onChange={(e) => setSwitcherSearch(e.target.value)}
                  placeholder="Search romance, horror, thriller, drama, or anime..."
                  className="w-full min-h-[38px] pl-9 pr-9 rounded-xl bg-black/65 border border-[#5C1D2E]/50 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E11D48]"
                />
                {switcherSearch && (
                  <button
                    type="button"
                    onClick={() => setSwitcherSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-zinc-300 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {MODERN_GENRES.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setSwitcherGenre(genre)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer border ${
                    switcherGenre === genre
                      ? 'gold-gradient-bg border-rose-200 text-[#FFFFFF]'
                      : 'bg-white/5 border-[#5C1D2E]/50 text-zinc-300'
                  }`}
                >
                  {genre}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2">
              {switcherCatalog.length === 0 ? (
                <div className="rounded-xl bg-black/40 border border-[#5C1D2E]/50 p-4 text-center text-xs text-zinc-400">
                  No matching English titles found for &ldquo;{switcherSearch}&rdquo;.
                </div>
              ) : (
                switcherCatalog.map((ep) => {
                  const isCurrent = ep.id === room.episodeId;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      disabled={isCurrent}
                      onClick={() => {
                        onCloseEpisodeSwitcher();
                        onRequestSwitchEpisode(ep);
                      }}
                      className={`w-full text-left rounded-xl p-2.5 border flex items-center justify-between gap-3 transition cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-950/40 border-emerald-400/50 opacity-80 cursor-default'
                          : 'bg-[#14141d] border-[#5C1D2E]/50 hover:border-[#E11D48]/60'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-16 rounded-lg overflow-hidden bg-gradient-to-br from-[#2C0D16] via-[#131118] to-[#08080c] shrink-0 border border-[#5C1D2E]/50">
                          {ep.coverImage ? (
                            <img
                              src={ep.coverImage}
                              alt=""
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
                          <span className="text-[10px] font-bold uppercase text-rose-300">
                            {ep.category || 'Drama'} · {ep.episodeLabel}
                            {(switcherSeriesCountMap.get(getEpisodeSeriesId(ep)) || 0) >= 2
                              ? ` · ${switcherSeriesCountMap.get(getEpisodeSeriesId(ep))} Eps`
                              : ''}
                          </span>
                          <p className="text-xs sm:text-sm font-bold text-white line-clamp-1">
                            {sanitizeVideoTitle(ep.title)}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black inline-flex items-center gap-1 shrink-0 ${
                          isCurrent
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : 'gold-gradient-bg text-[#FFFFFF]'
                        }`}
                      >
                        <Tv className="w-3 h-3" />
                        <span>{isCurrent ? 'Playing' : 'Switch Live'}</span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
