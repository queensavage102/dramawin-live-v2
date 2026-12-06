import React, { useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Loader2,
  MessageCircle,
  Play,
  Send,
  Share2,
  Users,
  Zap,
} from 'lucide-react';
import {
  MONETAG_AD_URL,
  REFERRAL_REWARD_COINS,
  buildPersonalInviteLink,
} from '../constants';
import { BoostTrackerState } from '../utils/localState';
import { ArcadeGameId, MemoryArcadeSection } from './BoostMiniGames';

const TIKTOK_PROFILE_URL = 'https://tiktok.com/@faceless_creator_sa';
const TELEGRAM_CHANNEL_URL = 'https://t.me/DramaWinStream';

interface BoostTabProps {
  coins: number;
  adWatchCount: number;
  boostState: BoostTrackerState;
  claimedTasks?: Record<string, boolean>;
  telegramClaimed?: boolean;
  sponsorAdUrl?: string;
  onOpenWatch5AdsModal: () => void;
  onJoinTelegramChannel: () => Promise<void>;
  onClaimArcadeWin: (
    game: ArcadeGameId,
    baseCoins: number
  ) => Promise<{ awarded: number; reason?: 'cooldown' | 'cap' }>;
  referralUserId?: string;
  referralsJoinedCount?: number;
  onInviteLinkCopied: (url: string) => Promise<void> | void;
  onWhatsappShared: () => Promise<void> | void;
  onFollowTiktok: () => Promise<void> | void;
  onOpenCoinStore?: () => void;
}

export const BoostTab: React.FC<BoostTabProps> = ({
  coins,
  adWatchCount,
  boostState,
  claimedTasks = {},
  telegramClaimed = false,
  onOpenWatch5AdsModal,
  onJoinTelegramChannel,
  onClaimArcadeWin,
  referralUserId = '',
  referralsJoinedCount = 0,
  onInviteLinkCopied,
  onWhatsappShared,
  onFollowTiktok,
  onOpenCoinStore,
}) => {
  const [joiningTelegram, setJoiningTelegram] = useState(false);
  const [claimingTiktok, setClaimingTiktok] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const safeAdWatchCount = Math.min(5, Math.max(0, Math.floor(adWatchCount || 0)));
  const isTelegramDone = Boolean(
    telegramClaimed || claimedTasks.tg_join || boostState.claimedTasks?.tg_join || boostState.telegramClaimed
  );
  const isTiktokDone = Boolean(
    claimedTasks.tiktok_follow || boostState.claimedTasks?.tiktok_follow || boostState.tiktokClaimed
  );
  const isFirstShareDone = Boolean(
    claimedTasks.first_share || boostState.claimedTasks?.first_share
  );

  const personalInviteLink = buildPersonalInviteLink(referralUserId);
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Watch free short dramas & earn Coins on DramaWin! Join with my invite link: ${personalInviteLink}`
  )}`;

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
      await onInviteLinkCopied(personalInviteLink);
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

  const handleFollowTiktokClick = () => {
    if (isTiktokDone || claimingTiktok) return;
    setClaimingTiktok(true);
    void Promise.resolve(onFollowTiktok()).finally(() => {
      setClaimingTiktok(false);
    });
  };

  const handleWhatsappClick = () => {
    void onWhatsappShared();
  };

  return (
    <div className="bg-[#07080F] text-slate-100 rounded-2xl p-2.5 sm:p-4 space-y-2.5 max-w-3xl mx-auto w-full">
      {/* 1. Slim Top 'Boost' Bar (full non-truncated title beside Buy Coins + Wallet) */}
      <header className="rounded-2xl bg-[#111322] border border-indigo-500/30 py-2.5 px-3 sm:px-4 flex items-center justify-between gap-2 shadow-lg shadow-black/40">
        <h1 className="text-base sm:text-lg font-display font-bold text-white tracking-tight whitespace-nowrap shrink-0">
          Boost
        </h1>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenCoinStore && (
            <button
              type="button"
              onClick={onOpenCoinStore}
              className="min-h-[32px] px-2.5 sm:px-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-zinc-950 text-[11px] sm:text-xs font-black whitespace-nowrap shrink-0 hover:brightness-105 active:scale-95 transition cursor-pointer"
            >
              Buy Coins
            </button>
          )}
          <div className="shrink-0 rounded-xl bg-[#07080F] border border-indigo-500/30 px-2 sm:px-2.5 py-1 flex items-center gap-1.5 font-mono-num">
            <div className="w-5 h-5 rounded-md bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
              <Coins className="w-3 h-3" />
            </div>
            <span className="text-xs sm:text-sm font-extrabold text-white whitespace-nowrap tabular-nums">
              {coins.toLocaleString()}
              <span className="hidden min-[360px]:inline"> Coins</span>
            </span>
          </div>
        </div>
      </header>

      {/* 2. Top 2-Column Action Grid (grid-cols-2 gap-2.5, p-3) */}
      <section aria-label="Quick earn actions" className="grid grid-cols-2 gap-2.5">
        {/* Card 1: Watch 5 Ads (+2,000) */}
        <article className="rounded-2xl bg-[#111322] border border-indigo-500/30 p-3 flex flex-col justify-between gap-2.5 shadow-lg shadow-black/35">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-400 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-indigo-300 whitespace-nowrap">
                {safeAdWatchCount}/5
              </span>
            </div>

            <div>
              <h2 className="text-xs sm:text-sm font-display font-bold text-white leading-snug">
                Watch 5 Ads (+2,000)
              </h2>
              <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                Stay 20s per ad to unlock bonus
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-1 w-full rounded-full bg-[#07080F] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
                style={{ width: `${(safeAdWatchCount / 5) * 100}%` }}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                try {
                  window.open(MONETAG_AD_URL, '_blank', 'noopener,noreferrer');
                } catch {
                  // Mobile popup blockers handled by Open Partner Offer inside modal
                }
                onOpenWatch5AdsModal();
              }}
              className="min-h-[38px] w-full px-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/25 transition-all whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current shrink-0" />
              <span>Watch Ad ({safeAdWatchCount}/5)</span>
            </button>
          </div>
        </article>

        {/* Card 2: Join Telegram (+500) */}
        <article className="rounded-2xl bg-[#111322] border border-indigo-500/30 p-3 flex flex-col justify-between gap-2.5 shadow-lg shadow-black/35">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 flex items-center justify-center shrink-0">
                <Send className="w-4 h-4" />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-indigo-300 whitespace-nowrap">
                +500
              </span>
            </div>

            <div>
              <h2 className="text-xs sm:text-sm font-display font-bold text-white leading-snug">
                Join Telegram (+500)
              </h2>
              <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                Free coin drops &amp; lobby codes
              </p>
            </div>
          </div>

          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleJoinTelegramClick}
            className={`min-h-[38px] w-full px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              isTelegramDone
                ? 'bg-[#07080F] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/25 hover:brightness-110 active:scale-[0.98]'
            }`}
          >
            {joiningTelegram ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : isTelegramDone ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Send className="w-3 h-3 shrink-0" />
            )}
            <span>
              {joiningTelegram
                ? 'Crediting...'
                : isTelegramDone
                  ? 'Joined (+500)'
                  : 'Join Channel'}
            </span>
          </a>
        </article>
      </section>

      {/* 3. Compact Memory Arcade (p-3, h-14 tiles) */}
      <MemoryArcadeSection
        dailyGameCoins={boostState.dailyGameCoins}
        arcadeLastWinAt={boostState.arcadeLastWinAt}
        onClaimArcadeWin={onClaimArcadeWin}
      />

      {/* 4. Compact Invite & Social Hub (p-3.5) */}
      <section
        id="invite-social-section"
        aria-labelledby="invite-social-heading"
        className="rounded-2xl bg-[#111322] border border-indigo-500/30 p-3.5 space-y-2.5 shadow-lg shadow-black/40 scroll-mt-24"
      >
        {/* Top Row: Title + Friends Joined Badge */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </div>
            <h2
              id="invite-social-heading"
              className="text-xs sm:text-sm font-display font-bold text-white truncate"
            >
              Invite &amp; Social (+{REFERRAL_REWARD_COINS.toLocaleString()} / friend)
            </h2>
          </div>

          <span className="shrink-0 rounded-lg bg-[#07080F] border border-indigo-500/30 px-2 py-1 text-[11px] font-mono-num font-semibold text-indigo-300 whitespace-nowrap">
            Friends Joined: {referralsJoinedCount}
          </span>
        </div>

        {/* Middle: Slim Referral Link Input with Inline Copy Button */}
        <div className="relative flex items-center">
          <input
            type="text"
            readOnly
            value={personalInviteLink}
            aria-label="Personal referral link"
            onClick={(e) => e.currentTarget.select()}
            className="w-full min-h-[38px] rounded-xl bg-[#07080F] border border-indigo-500/30 focus:border-indigo-400 pl-3 pr-20 text-xs font-mono-num text-indigo-100 truncate focus:outline-none select-all"
          />
          <button
            type="button"
            onClick={() => void handleCopyInviteLink()}
            aria-label="Copy referral link"
            className="absolute right-1 min-h-[30px] px-2.5 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/40 text-indigo-100 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            {copiedInvite ? (
              <Check className="w-3 h-3 text-emerald-300" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{copiedInvite ? 'Copied' : isFirstShareDone ? 'Copy' : 'Copy +300'}</span>
          </button>
        </div>

        {/* Bottom 2-Column Row: WhatsApp (+300) + TikTok (+500) */}
        <div className="grid grid-cols-2 gap-2">
          <a
            href={whatsappShareHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleWhatsappClick}
            className="min-h-[38px] px-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/25 transition-all cursor-pointer whitespace-nowrap"
          >
            {isFirstShareDone ? (
              <Check className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
            ) : (
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>WhatsApp (+300)</span>
          </a>

          <a
            href={TIKTOK_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleFollowTiktokClick}
            className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              isTiktokDone
                ? 'bg-[#07080F] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] text-white shadow-md shadow-indigo-600/25'
            }`}
          >
            {claimingTiktok ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : isTiktokDone ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Share2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{claimingTiktok ? 'Crediting...' : 'TikTok (+500)'}</span>
          </a>
        </div>
      </section>
    </div>
  );
};
