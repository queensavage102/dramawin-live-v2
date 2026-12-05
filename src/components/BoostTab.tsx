import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  MessageCircle,
  Play,
  Send,
  Share2,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  MONETAG_LINK,
  REFERRAL_REWARD_COINS,
  buildPersonalInviteLink,
} from '../constants';
import { BoostTrackerState } from '../utils/localState';
import { ArcadeGameId, MemoryArcadeSection } from './BoostMiniGames';

const TIKTOK_PROFILE_URL = 'https://tiktok.com/@faceless_creator_sa';
const TELEGRAM_CHANNEL_URL = 'https://t.me/DramaWinStream';
const TIKTOK_VERIFY_SECONDS = 15;
const QUICK_AD_COOLDOWN_MS = 60 * 60 * 1000;

interface BoostTabProps {
  trackingId?: string;
  coins: number;
  weeklyCoins: number;
  qualificationThreshold: number;
  todayKey: string;
  boostState: BoostTrackerState;
  telegramClaimed?: boolean;
  isSponsorOfferActive?: boolean;
  onStartSponsorReward?: (
    rewardAction?: () => Promise<void>,
    options?: {
      claimLabel?: string;
      readyHeadline?: string;
      initialVisited?: boolean;
      countdownSeconds?: number;
      onCancel?: () => void;
    }
  ) => void;
  onClaimAdBoost: (kind: 'speed' | 'mega', rewardCoins: number, title: string) => Promise<void>;
  onJoinTelegramChannel: () => Promise<void>;
  onClaimArcadeWin: (
    game: ArcadeGameId,
    baseCoins: number
  ) => Promise<{ awarded: number; reason?: 'cooldown' | 'cap' }>;
  referralUserId?: string;
  referralsJoinedCount?: number;
  onNotifyInviteLinkCopied?: (url: string) => void;
  onNotifyWhatsappShared?: () => void;
  onMarkTiktokVisited?: () => void;
  onClaimTiktokBoost?: (tiktokUsername: string) => Promise<void>;
}

export const BoostTab: React.FC<BoostTabProps> = ({
  coins,
  weeklyCoins,
  qualificationThreshold,
  boostState,
  telegramClaimed = false,
  onStartSponsorReward,
  onClaimAdBoost,
  onJoinTelegramChannel,
  onClaimArcadeWin,
  referralUserId = '',
  referralsJoinedCount = 0,
  onNotifyInviteLinkCopied,
  onNotifyWhatsappShared,
  onMarkTiktokVisited,
  onClaimTiktokBoost,
}) => {
  const [claimingAd, setClaimingAd] = useState(false);
  const [joiningTelegram, setJoiningTelegram] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [claimingTiktok, setClaimingTiktok] = useState(false);
  const [tiktokStarted, setTiktokStarted] = useState(false);
  const [tiktokSecondsLeft, setTiktokSecondsLeft] = useState(TIKTOK_VERIFY_SECONDS);
  const [tiktokTimerComplete, setTiktokTimerComplete] = useState(false);
  const [tiktokUsername, setTiktokUsername] = useState('');
  const [tiktokError, setTiktokError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const tiktokStartedRef = useRef(false);
  const tiktokAccumulatedAwayMsRef = useRef(0);
  const tiktokAwayStartAtRef = useRef(0);

  const safeTarget = Math.max(500000, qualificationThreshold || 500000);
  const weeklyPct = Math.min(100, Math.max(0, (weeklyCoins / safeTarget) * 100));
  const isTelegramDone = Boolean(telegramClaimed || boostState.telegramClaimed);

  const quickAdCooldownRemainingMs =
    boostState.speedBoostLastClaimAt > 0
      ? Math.max(0, boostState.speedBoostLastClaimAt + QUICK_AD_COOLDOWN_MS - nowMs)
      : 0;

  useEffect(() => {
    if (quickAdCooldownRemainingMs <= 0) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [quickAdCooldownRemainingMs]);

  // Strict 15-second off-tab (document.hidden === true) verification timer for TikTok follow
  useEffect(() => {
    if (!tiktokStarted || tiktokTimerComplete || boostState.tiktokClaimed) return;

    const totalMs = TIKTOK_VERIFY_SECONDS * 1000;

    const getEffectiveAwayMs = () => {
      if (tiktokAwayStartAtRef.current > 0 && document.hidden) {
        return Math.min(
          totalMs,
          tiktokAccumulatedAwayMsRef.current +
            Math.max(0, Date.now() - tiktokAwayStartAtRef.current)
        );
      }
      return Math.min(totalMs, tiktokAccumulatedAwayMsRef.current);
    };

    const syncCountdown = (effectiveMs: number) => {
      const remaining = Math.max(0, Math.ceil((totalMs - effectiveMs) / 1000));
      setTiktokSecondsLeft(remaining);
      if (effectiveMs >= totalMs) {
        tiktokAccumulatedAwayMsRef.current = totalMs;
        tiktokAwayStartAtRef.current = 0;
        setTiktokSecondsLeft(0);
        setTiktokTimerComplete(true);
      }
    };

    const handleVisibilityChange = () => {
      if (!tiktokStartedRef.current) return;

      if (document.hidden) {
        if (tiktokAwayStartAtRef.current === 0 && tiktokAccumulatedAwayMsRef.current < totalMs) {
          tiktokAwayStartAtRef.current = Date.now();
        }
        return;
      }

      if (tiktokAwayStartAtRef.current > 0) {
        const chunk = Math.max(0, Date.now() - tiktokAwayStartAtRef.current);
        tiktokAccumulatedAwayMsRef.current = Math.min(
          totalMs,
          tiktokAccumulatedAwayMsRef.current + chunk
        );
        tiktokAwayStartAtRef.current = 0;
      }
      syncCountdown(tiktokAccumulatedAwayMsRef.current);
    };

    const handlePageHide = () => {
      if (
        tiktokStartedRef.current &&
        tiktokAwayStartAtRef.current === 0 &&
        tiktokAccumulatedAwayMsRef.current < totalMs
      ) {
        tiktokAwayStartAtRef.current = Date.now();
      }
    };

    const handleReturnCheck = () => {
      if (!document.hidden) {
        handleVisibilityChange();
      }
    };

    const intervalId = window.setInterval(() => {
      if (!tiktokStartedRef.current) return;
      if (!document.hidden) return;
      if (tiktokAwayStartAtRef.current === 0) {
        tiktokAwayStartAtRef.current = Date.now();
      }
      syncCountdown(getEffectiveAwayMs());
    }, 250);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('focus', handleReturnCheck);
    window.addEventListener('pageshow', handleReturnCheck);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('focus', handleReturnCheck);
      window.removeEventListener('pageshow', handleReturnCheck);
    };
  }, [tiktokStarted, tiktokTimerComplete, boostState.tiktokClaimed]);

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
      window.setTimeout(() => setCopiedInvite(false), 2200);
      onNotifyInviteLinkCopied?.(personalInviteLink);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const cleanedTiktokHandle = tiktokUsername.trim();
  const isValidTiktokHandle =
    /^@[a-zA-Z0-9._]{2,24}$/.test(cleanedTiktokHandle) &&
    cleanedTiktokHandle.toLowerCase() !== '@faceless_creator_sa';

  const handleStartTiktokFollow = () => {
    setTiktokError(null);
    tiktokStartedRef.current = true;
    setTiktokStarted(true);
    if (document.hidden && tiktokAwayStartAtRef.current === 0) {
      tiktokAwayStartAtRef.current = Date.now();
    }
    onMarkTiktokVisited?.();
  };

  const handleClaimTiktok = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (boostState.tiktokClaimed || claimingTiktok || !onClaimTiktokBoost) return;
    setTiktokError(null);

    if (!tiktokTimerComplete) {
      setTiktokError(`Stay on the TikTok tab for ${tiktokSecondsLeft}s more before claiming.`);
      return;
    }
    if (!isValidTiktokHandle) {
      setTiktokError('Enter your own TikTok username starting with @ (e.g. @yourname).');
      return;
    }

    setClaimingTiktok(true);
    try {
      await onClaimTiktokBoost(cleanedTiktokHandle);
    } finally {
      setClaimingTiktok(false);
    }
  };

  const handleWatchQuickAd = () => {
    if (claimingAd || quickAdCooldownRemainingMs > 0) return;
    if (onStartSponsorReward) {
      onStartSponsorReward(
        async () => {
          await onClaimAdBoost('speed', 500, 'Watch Quick Ad (+500 Coins)');
          setClaimingAd(false);
          setNowMs(Date.now());
        },
        {
          claimLabel: 'Claim +500 Coins',
          readyHeadline: '10s Ad Verified · +500 Coins Credited!',
          initialVisited: false,
          countdownSeconds: 10,
          onCancel: () => setClaimingAd(false),
        }
      );
      setClaimingAd(true);
      return;
    }
    window.open(MONETAG_LINK, '_blank', 'noopener,noreferrer');
  };

  const handleJoinTelegramClick = () => {
    if (isTelegramDone || joiningTelegram) return;
    setJoiningTelegram(true);
    void onJoinTelegramChannel().finally(() => {
      setJoiningTelegram(false);
    });
  };

  const quickAdCooldownLabel =
    quickAdCooldownRemainingMs > 0
      ? `Cooldown ${Math.max(1, Math.ceil(quickAdCooldownRemainingMs / 60000))}m`
      : null;

  return (
    <div className="bg-[#07080F] text-slate-100 rounded-2xl sm:rounded-3xl p-3 sm:p-5 space-y-4 sm:space-y-5 max-w-4xl mx-auto w-full">
      {/* Header + Wallet Summary */}
      <section className="rounded-2xl bg-[#111322]/95 backdrop-blur-md border border-indigo-500/30 px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 shadow-xl shadow-black/40">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-display font-bold text-white tracking-tight leading-tight">
            Boost &amp; Earn
          </h1>
          <p className="text-xs text-slate-400 truncate mt-0.5">
            Quick actions, Memory Arcade &amp; social rewards
          </p>
        </div>

        <div className="shrink-0 rounded-xl bg-[#07080F] border border-indigo-500/30 px-3.5 py-2 flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/30">
            <Coins className="w-4 h-4" />
          </div>
          <div className="text-right font-mono-num leading-tight">
            <div className="text-sm font-extrabold text-white whitespace-nowrap">
              {coins.toLocaleString()}
            </div>
            <div className="text-[10px] text-indigo-300 flex items-center justify-end gap-1 whitespace-nowrap">
              <Trophy className="w-2.5 h-2.5 text-violet-400" />
              <span>{weeklyPct.toFixed(1)}% goal</span>
            </div>
          </div>
        </div>
      </section>

      {/* 1. Top Quick-Earn Action Row (2-Column Bento Grid) */}
      <section aria-label="Quick earn actions" className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3 sm:gap-4">
        {/* Card 1: Watch Quick Ad (+500 Coins) */}
        <article className="rounded-2xl bg-[#111322]/95 backdrop-blur-md border border-indigo-500/30 p-3.5 sm:p-5 flex flex-col justify-between gap-3.5 shadow-xl shadow-black/35">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-400 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <span className="font-mono-num text-xs sm:text-sm font-bold text-indigo-300 whitespace-nowrap">
                +500 Coins
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-display font-bold text-white leading-snug">
                Watch Quick Ad
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Quick 10s sponsor view for an instant wallet boost
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={claimingAd || quickAdCooldownRemainingMs > 0}
            onClick={handleWatchQuickAd}
            className={`min-h-[44px] w-full px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${
              quickAdCooldownRemainingMs > 0
                ? 'bg-[#07080F] border border-indigo-500/25 text-slate-400'
                : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/25 hover:brightness-110 active:scale-[0.98] disabled:opacity-60'
            }`}
          >
            {claimingAd ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : quickAdCooldownRemainingMs > 0 ? (
              <Clock className="w-4 h-4 shrink-0" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            )}
            <span>
              {claimingAd
                ? 'Verifying...'
                : quickAdCooldownLabel || 'Watch 10s Ad'}
            </span>
          </button>
        </article>

        {/* Card 2: Join DramaWin Stream on Telegram (+500 Coins) */}
        <article className="rounded-2xl bg-[#111322]/95 backdrop-blur-md border border-indigo-500/30 p-3.5 sm:p-5 flex flex-col justify-between gap-3.5 shadow-xl shadow-black/35">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <span className="font-mono-num text-xs sm:text-sm font-bold text-indigo-300 whitespace-nowrap">
                +500 Coins
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-display font-bold text-white leading-snug">
                Join DramaWin Stream on Telegram
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Free coin drops &amp; lobby codes
              </p>
            </div>
          </div>

          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleJoinTelegramClick}
            className={`min-h-[44px] w-full px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
              isTelegramDone
                ? 'bg-[#07080F] border border-emerald-500/40 text-emerald-300 hover:border-emerald-400/70'
                : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/25 hover:brightness-110 active:scale-[0.98]'
            }`}
          >
            {joiningTelegram ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : isTelegramDone ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Send className="w-3.5 h-3.5 shrink-0" />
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

      {/* 2. Interactive Mini Memory Games Section (Memory Arcade) */}
      <MemoryArcadeSection
        dailyGameCoins={boostState.dailyGameCoins}
        arcadeLastWinAt={boostState.arcadeLastWinAt}
        onClaimArcadeWin={onClaimArcadeWin}
      />

      {/* 3. Clean Invite & Social Hub (Compact Bottom Card) */}
      <section
        id="invite-social-section"
        aria-labelledby="invite-social-heading"
        className="rounded-2xl bg-[#111322]/95 backdrop-blur-md border border-indigo-500/30 p-4 sm:p-5 space-y-3.5 shadow-xl shadow-black/40 scroll-mt-24"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/25">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="invite-social-heading"
                className="text-base sm:text-lg font-display font-bold text-white"
              >
                Invite &amp; Social Hub
              </h2>
              <p className="text-xs text-slate-400">
                Earn{' '}
                <strong className="text-indigo-300 font-mono-num">
                  +{REFERRAL_REWARD_COINS.toLocaleString()} Coins
                </strong>{' '}
                when a new friend joins with your link
              </p>
            </div>
          </div>

          <span className="font-mono-num text-xs font-semibold text-indigo-300 whitespace-nowrap">
            Friends Joined: {referralsJoinedCount}
          </span>
        </div>

        {/* Personal Referral Link Input with Compact Inside Copy Icon Button + WhatsApp Share */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <div className="sm:col-span-7 relative flex items-center">
            <input
              type="text"
              readOnly
              value={personalInviteLink}
              aria-label="Personal referral link"
              onClick={(e) => e.currentTarget.select()}
              className="w-full min-h-[44px] rounded-xl bg-[#07080F] border border-indigo-500/30 focus:border-indigo-400 pl-3.5 pr-12 text-xs font-mono-num text-indigo-100 truncate focus:outline-none select-all"
            />
            <button
              type="button"
              onClick={() => void handleCopyInviteLink()}
              aria-label="Copy referral link"
              title="Copy referral link"
              className="absolute right-1.5 min-h-[36px] min-w-[36px] rounded-lg bg-indigo-600/25 hover:bg-indigo-600/45 border border-indigo-500/40 text-indigo-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              {copiedInvite ? (
                <Check className="w-4 h-4 text-emerald-300" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>

          <a
            href={whatsappShareHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onNotifyWhatsappShared}
            className="sm:col-span-5 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Share on WhatsApp</span>
          </a>
        </div>

        {/* Follow @faceless_creator_sa on TikTok (+500 Coins) */}
        <div className="pt-3 border-t border-indigo-500/20 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#07080F] border border-indigo-500/30 flex items-center justify-center text-indigo-300 shrink-0">
                <Share2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white truncate">
                  Follow @faceless_creator_sa on TikTok
                </div>
                <div className="text-[11px] text-slate-400 font-mono-num">
                  +500 Coins · 15s TikTok stay + @username check
                </div>
              </div>
            </div>

            {boostState.tiktokClaimed ? (
              <span className="min-h-[40px] px-3.5 rounded-xl bg-[#07080F] border border-emerald-500/40 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
                <Check className="w-3.5 h-3.5" />
                <span>Claimed (+500)</span>
              </span>
            ) : (
              <a
                href={TIKTOK_PROFILE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleStartTiktokFollow}
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-md shadow-indigo-600/20 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
              >
                <span>
                  {tiktokStarted && !tiktokTimerComplete
                    ? `Open TikTok (${tiktokSecondsLeft}s)`
                    : 'Follow TikTok'}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {!boostState.tiktokClaimed && tiktokStarted && (
            <form
              onSubmit={(e) => void handleClaimTiktok(e)}
              className="rounded-xl bg-[#07080F] border border-indigo-500/30 p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                {tiktokTimerComplete ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>15s TikTok check complete — confirm your @username below</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium text-indigo-200">
                    <Clock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span>
                      Paused ({tiktokSecondsLeft}s left) — Tap Follow TikTok &amp; stay 15s to unlock
                    </span>
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={tiktokUsername}
                  onChange={(e) => {
                    setTiktokUsername(e.target.value);
                    if (tiktokError) setTiktokError(null);
                  }}
                  maxLength={30}
                  placeholder="@tiktok_username"
                  aria-label="Enter your TikTok username"
                  className="flex-1 min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#111322] border border-indigo-500/30 focus:border-indigo-400 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none font-mono-num"
                />
                <button
                  type="submit"
                  disabled={!tiktokTimerComplete || !isValidTiktokHandle || claimingTiktok}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                    tiktokTimerComplete && isValidTiktokHandle && !claimingTiktok
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/25 hover:brightness-110 cursor-pointer'
                      : 'bg-[#111322] border border-indigo-500/20 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {tiktokTimerComplete && isValidTiktokHandle ? (
                    <Coins className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {claimingTiktok ? 'Claiming...' : 'Verify & Claim +500'}
                  </span>
                </button>
              </div>

              {cleanedTiktokHandle.length > 0 && !isValidTiktokHandle && (
                <p className="text-[11px] text-indigo-300">
                  {cleanedTiktokHandle.toLowerCase() === '@faceless_creator_sa'
                    ? 'Enter your own TikTok username, not @faceless_creator_sa.'
                    : 'Include @ at the start (e.g. @yourname).'}
                </p>
              )}
              {tiktokError && (
                <p className="text-[11px] text-rose-400 font-medium">{tiktokError}</p>
              )}
            </form>
          )}
        </div>
      </section>
    </div>
  );
};
