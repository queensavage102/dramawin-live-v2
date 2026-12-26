import React, { useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Loader2,
  MessageCircle,
  Play,
  Send,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { BoostTrackerState } from '../utils/localState';
import {
  REFERRAL_REWARD_COINS,
  buildPersonalInviteLink,
  buildTiktokProfileUrl,
  sanitizeWhatsappChannelUrl,
} from '../constants';

const TELEGRAM_CHANNEL_URL = 'https://t.me/DramaWinStream';
const DEFAULT_EXACT_WHATSAPP_CHANNEL_URL =
  'https://whatsapp.com/channel/0029VaypGH2CsU9JK4sfhX0c';

interface BoostTabProps {
  coins: number;
  adWatchCount: number;
  boostState: BoostTrackerState;
  claimedTasks?: Record<string, boolean>;
  telegramClaimed?: boolean;
  whatsappChannelClaimed?: boolean;
  whatsappChannelUrl?: string;
  tiktokClaimed?: boolean;
  tiktokHandle?: string;
  referralUserId?: string;
  referralsJoinedCount?: number;
  onInviteLinkCopied?: (url: string) => Promise<void> | void;
  onWhatsappShared?: () => Promise<void> | void;
  onOpenWatch5AdsModal: () => void;
  onJoinTelegramChannel: () => Promise<void>;
  onFollowWhatsappChannel: () => Promise<void>;
  onFollowTiktok: () => Promise<void>;
  onOpenCoinStore?: () => void;
}

export const BoostTab: React.FC<BoostTabProps> = ({
  coins,
  adWatchCount,
  boostState,
  claimedTasks = {},
  telegramClaimed = false,
  whatsappChannelClaimed = false,
  whatsappChannelUrl,
  tiktokClaimed = false,
  tiktokHandle,
  referralUserId = '',
  referralsJoinedCount = 0,
  onInviteLinkCopied,
  onWhatsappShared,
  onOpenWatch5AdsModal,
  onJoinTelegramChannel,
  onFollowWhatsappChannel,
  onFollowTiktok,
  onOpenCoinStore,
}) => {
  const sanitizedWhatsappUrl = sanitizeWhatsappChannelUrl(whatsappChannelUrl);
  const resolvedWhatsappChannelUrl =
    !sanitizedWhatsappUrl ||
    sanitizedWhatsappUrl === 'https://whatsapp.com' ||
    sanitizedWhatsappUrl === 'https://whatsapp.com/'
      ? DEFAULT_EXACT_WHATSAPP_CHANNEL_URL
      : sanitizedWhatsappUrl;
  const resolvedTiktokUrl = buildTiktokProfileUrl(tiktokHandle);

  const personalInviteLink = buildPersonalInviteLink(referralUserId);
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Watch free short dramas & earn Coins on DramaWin! Join with my invite link: ${personalInviteLink}`
  )}`;

  const [copiedInvite, setCopiedInvite] = useState(false);
  const [joiningTelegram, setJoiningTelegram] = useState(false);
  const [joiningWhatsapp, setJoiningWhatsapp] = useState(false);
  const [joiningTiktok, setJoiningTiktok] = useState(false);

  const safeAdWatchCount = Math.min(5, Math.max(0, Math.floor(adWatchCount || 0)));
  const isTelegramDone = Boolean(
    telegramClaimed ||
      claimedTasks.tg_join ||
      boostState.claimedTasks?.tg_join ||
      boostState.telegramClaimed
  );
  const isWhatsappChannelDone = Boolean(
    whatsappChannelClaimed ||
      claimedTasks.whatsapp_channel ||
      boostState.claimedTasks?.whatsapp_channel
  );
  const isTiktokDone = Boolean(
    tiktokClaimed ||
      claimedTasks.tiktok_follow ||
      boostState.claimedTasks?.tiktok_follow ||
      boostState.tiktokClaimed
  );

  const copyTextToClipboard = async (value: string) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
    const el = document.createElement('textarea');
    el.value = value;
    el.setAttribute('readonly', '');
    el.className = 'sr-only';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  };

  const handleCopyInviteLink = async () => {
    try {
      await copyTextToClipboard(personalInviteLink);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
      await onInviteLinkCopied?.(personalInviteLink);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const handleJoinTelegramClick = () => {
    if (isTelegramDone || joiningTelegram) return;
    setJoiningTelegram(true);
    void onJoinTelegramChannel().finally(() => {
      setJoiningTelegram(false);
    });
  };

  const handleFollowWhatsappClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const isAndroid =
      typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

    if (isAndroid) {
      e.preventDefault();
      let opened: Window | null = null;
      try {
        opened = window.open(resolvedWhatsappChannelUrl, '_blank');
        if (opened) {
          try {
            opened.opener = null;
          } catch {
            // Ignore cross-origin opener restriction
          }
        }
      } catch {
        opened = null;
      }
      if (!opened) {
        try {
          if (window.top && window.top !== window.self) {
            window.top.location.href = resolvedWhatsappChannelUrl;
          } else {
            window.location.assign(resolvedWhatsappChannelUrl);
          }
        } catch {
          window.location.assign(resolvedWhatsappChannelUrl);
        }
      }
    }

    if (isWhatsappChannelDone || joiningWhatsapp) return;
    setJoiningWhatsapp(true);
    void onFollowWhatsappChannel().finally(() => {
      setJoiningWhatsapp(false);
    });
  };

  const handleFollowTiktokClick = () => {
    if (isTiktokDone || joiningTiktok) return;
    setJoiningTiktok(true);
    void onFollowTiktok().finally(() => {
      setJoiningTiktok(false);
    });
  };

  return (
    <div className="bg-[#0D0B0E] text-slate-100 rounded-2xl p-2.5 sm:p-4 space-y-2.5 max-w-3xl mx-auto w-full">
      {/* Compact Rewards / Boost & Earn Header Bar */}
      <header className="rounded-2xl bg-[#240A12] border border-[#5C1D2E]/50 py-2 px-3 sm:px-3.5 flex items-center justify-between gap-2 shadow-lg shadow-black/40">
        <h1 className="text-base sm:text-lg font-display font-bold text-white tracking-tight whitespace-nowrap shrink-0">
          Boost &amp; Earn
        </h1>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenCoinStore && (
            <button
              type="button"
              onClick={onOpenCoinStore}
              className="min-h-[30px] px-2.5 sm:px-3 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white text-[11px] sm:text-xs font-black whitespace-nowrap shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer"
            >
              Buy Coins
            </button>
          )}
          <div className="shrink-0 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 px-2 sm:px-2.5 py-1 flex items-center gap-1.5 font-mono-num">
            <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-md bg-gradient-to-br from-[#E11D48] to-[#FF6B00] text-white flex items-center justify-center shrink-0">
              <Coins className="w-3 h-3" />
            </div>
            <span className="text-xs sm:text-sm font-extrabold text-white whitespace-nowrap tabular-nums">
              {coins.toLocaleString()}
              <span className="hidden min-[360px]:inline"> Coins</span>
            </span>
          </div>
        </div>
      </header>

      {/* 1. Top Section — Invite Friends (+1,000 Coins / Friend) */}
      <section
        aria-label="Invite friends"
        className="rounded-2xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 p-3 space-y-2 shadow-lg shadow-black/35"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-display font-bold text-white leading-tight">
                Invite Friends (+{REFERRAL_REWARD_COINS.toLocaleString()} Coins / Friend)
              </h2>
              <p className="text-[11px] text-zinc-400 leading-tight mt-0.5 truncate">
                Credits only when a new friend visits via your link
              </p>
            </div>
          </div>

          <div className="shrink-0 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 px-2.5 py-1 text-center">
            <div className="font-mono-num text-sm font-extrabold text-white leading-none">
              {referralsJoinedCount}
            </div>
            <div className="text-[9.5px] font-semibold text-[#FDA4AF]/80 mt-0.5 whitespace-nowrap">
              Friends Joined
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch gap-1.5">
          <div className="flex-1 min-w-0 flex items-stretch gap-1.5">
            <input
              type="text"
              readOnly
              value={personalInviteLink}
              aria-label="Your Invite Link"
              onClick={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 focus:border-[#E11D48] px-2.5 text-[11px] font-mono-num text-zinc-200 truncate focus:outline-none select-all"
            />
            <button
              type="button"
              onClick={() => void handleCopyInviteLink()}
              aria-label="Copy invite link"
              className="shrink-0 min-h-[36px] px-3 rounded-xl bg-[#0D0B0E] hover:bg-[#19080E] border border-[#5C1D2E]/70 hover:border-[#E11D48] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              {copiedInvite ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#FDA4AF] shrink-0" />
              )}
              <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <a
            href={whatsappShareHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void onWhatsappShared?.();
            }}
            className="shrink-0 min-h-[36px] px-3.5 rounded-xl bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md shadow-[#E11D48]/25 transition-all whitespace-nowrap cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Share on WhatsApp</span>
          </a>
        </div>
      </section>

      {/* 2. Middle Section — Watch 5 Ads Challenge (+2,000 Coins) */}
      <section
        aria-label="Watch 5 Ads Challenge"
        className="rounded-2xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 p-3 space-y-2 shadow-lg shadow-black/35"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-sm font-display font-bold text-white leading-tight truncate">
                  Watch 5 Ads (+2,000)
                </h2>
                <span className="font-mono-num text-[11px] font-bold text-[#FDA4AF] whitespace-nowrap shrink-0">
                  {safeAdWatchCount}/5
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-tight mt-0.5 truncate">
                Stay 20s per ad to unlock bonus
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenWatch5AdsModal}
            className="shrink-0 min-h-[36px] px-3.5 rounded-xl bg-[#E11D48] hover:brightness-110 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-md shadow-[#E11D48]/25 transition-all whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current shrink-0" />
            <span>Watch Ad ({safeAdWatchCount}/5)</span>
          </button>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#0D0B0E] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#E11D48] to-[#FF6B00] transition-all duration-300"
            style={{ width: `${(safeAdWatchCount / 5) * 100}%` }}
          />
        </div>
      </section>

      {/* 3. Bottom Section — Compact Social Follows (+500 Each) */}
      <section aria-label="Quick social follows" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {/* Join Telegram (+500) */}
        <article className="rounded-xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 px-3 py-2 sm:p-2.5 flex sm:flex-col items-center sm:items-stretch justify-between gap-2 shadow-md shadow-black/30">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
                <Send className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs font-display font-bold text-white leading-tight truncate">
                  Join Telegram
                </h2>
                <span className="font-mono-num text-[10.5px] font-bold text-[#FDA4AF]">
                  +500 Coins
                </span>
              </div>
            </div>
          </div>

          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleJoinTelegramClick}
            className={`shrink-0 sm:w-full min-h-[32px] px-3 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              isTelegramDone
                ? 'bg-[#0D0B0E] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                : 'bg-[#E11D48] text-white shadow-sm shadow-[#E11D48]/25 hover:brightness-110 active:scale-[0.98]'
            }`}
          >
            {joiningTelegram ? (
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            ) : isTelegramDone ? (
              <Check className="w-3 h-3 shrink-0" />
            ) : (
              <Send className="w-3 h-3 shrink-0" />
            )}
            <span>
              {joiningTelegram ? 'Crediting...' : isTelegramDone ? 'Joined' : 'Join'}
            </span>
          </a>
        </article>

        {/* Follow WhatsApp Channel (+500) */}
        <article className="rounded-xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 px-3 py-2 sm:p-2.5 flex sm:flex-col items-center sm:items-stretch justify-between gap-2 shadow-md shadow-black/30">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
                <MessageCircle className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs font-display font-bold text-white leading-tight truncate">
                  Follow WhatsApp Channel
                </h2>
                <span className="font-mono-num text-[10.5px] font-bold text-[#FDA4AF]">
                  +500 Coins
                </span>
              </div>
            </div>
          </div>

          <a
            href={resolvedWhatsappChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleFollowWhatsappClick}
            className={`shrink-0 sm:w-full min-h-[32px] px-3 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              isWhatsappChannelDone
                ? 'bg-[#0D0B0E] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                : 'bg-[#E11D48] text-white shadow-sm shadow-[#E11D48]/25 hover:brightness-110 active:scale-[0.98]'
            }`}
          >
            {joiningWhatsapp ? (
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            ) : isWhatsappChannelDone ? (
              <Check className="w-3 h-3 shrink-0" />
            ) : (
              <MessageCircle className="w-3 h-3 shrink-0" />
            )}
            <span>
              {joiningWhatsapp ? 'Crediting...' : isWhatsappChannelDone ? 'Joined' : 'Follow'}
            </span>
          </a>
        </article>

        {/* Follow on TikTok (+500) */}
        <article className="rounded-xl bg-gradient-to-br from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 px-3 py-2 sm:p-2.5 flex sm:flex-col items-center sm:items-stretch justify-between gap-2 shadow-md shadow-black/30">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[#FDA4AF] flex items-center justify-center shrink-0">
                <Video className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs font-display font-bold text-white leading-tight truncate">
                  Follow on TikTok
                </h2>
                <span className="font-mono-num text-[10.5px] font-bold text-[#FDA4AF]">
                  +500 Coins
                </span>
              </div>
            </div>
          </div>

          <a
            href={resolvedTiktokUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleFollowTiktokClick}
            className={`shrink-0 sm:w-full min-h-[32px] px-3 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              isTiktokDone
                ? 'bg-[#0D0B0E] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                : 'bg-[#E11D48] text-white shadow-sm shadow-[#E11D48]/25 hover:brightness-110 active:scale-[0.98]'
            }`}
          >
            {joiningTiktok ? (
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            ) : isTiktokDone ? (
              <Check className="w-3 h-3 shrink-0" />
            ) : (
              <Video className="w-3 h-3 shrink-0" />
            )}
            <span>
              {joiningTiktok ? 'Crediting...' : isTiktokDone ? 'Followed' : 'Follow'}
            </span>
          </a>
        </article>
      </section>
    </div>
  );
};
