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
import { InstallAppWidget } from './InstallAppWidget';
import { RealisticGoldCoin } from './RealisticGoldCoin';
import { DramaEpisode } from '../types';

const TIKTOK_PROFILE_URL = 'https://tiktok.com/@faceless_creator_sa';
const TIKTOK_VERIFY_SECONDS = 15;

interface BoostTabProps {
  trackingId?: string;
  coins: number;
  weeklyCoins: number;
  qualificationThreshold: number;
  todayKey: string;
  boostState: BoostTrackerState;
  isSponsorOfferActive?: boolean;
  onStartSponsorReward?: (
    rewardAction?: () => Promise<void>,
    options?: {
      claimLabel?: string;
      readyHeadline?: string;
      initialVisited?: boolean;
      onCancel?: () => void;
    }
  ) => void;
  onClaimAdBoost: (kind: 'speed' | 'mega', rewardCoins: number, title: string) => Promise<void>;
  onClaimHourlyMysteryBox?: () => Promise<void>;
  onClaimVipPartner2500?: () => Promise<void>;
  onClaimWhatsappShare1500?: () => Promise<void>;
  referralUserId?: string;
  referralsJoinedCount?: number;
  onNotifyInviteLinkCopied?: (url: string) => void;
  onNotifyWhatsappShared?: () => void;
  onMarkTiktokVisited?: () => void;
  onClaimTiktokBoost?: (tiktokUsername: string) => Promise<void>;
  onSelectEpisode?: (episode: DramaEpisode) => void;
}

export const BoostTab: React.FC<BoostTabProps> = ({
  coins,
  weeklyCoins,
  qualificationThreshold,
  boostState,
  onStartSponsorReward,
  onClaimAdBoost,
  referralUserId = '',
  referralsJoinedCount = 0,
  onNotifyInviteLinkCopied,
  onNotifyWhatsappShared,
  onMarkTiktokVisited,
  onClaimTiktokBoost,
}) => {
  const [claimingAd, setClaimingAd] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [claimingTiktok, setClaimingTiktok] = useState(false);
  const [tiktokStarted, setTiktokStarted] = useState(false);
  const [tiktokSecondsLeft, setTiktokSecondsLeft] = useState(TIKTOK_VERIFY_SECONDS);
  const [tiktokTimerComplete, setTiktokTimerComplete] = useState(false);
  const [tiktokUsername, setTiktokUsername] = useState('');
  const [tiktokError, setTiktokError] = useState<string | null>(null);
  const tiktokStartedRef = useRef(false);
  const tiktokAccumulatedAwayMsRef = useRef(0);
  const tiktokAwayStartAtRef = useRef(0);

  const safeTarget = Math.max(500000, qualificationThreshold || 500000);
  const weeklyPct = Math.min(100, Math.max(0, (weeklyCoins / safeTarget) * 100));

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
    `🔥 Watch free short dramas & win virtual Coins on DramaWin! Join using my invite link: ${personalInviteLink}`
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

  const handleWatchSponsorAd = () => {
    if (claimingAd) return;
    if (onStartSponsorReward) {
      onStartSponsorReward(
        async () => {
          await onClaimAdBoost('speed', 500, '🎬 Sponsor Ad (+500 Coins)');
          setClaimingAd(false);
        },
        {
          claimLabel: 'Claim +500 Coins',
          readyHeadline: 'Sponsor Ad Verified • +500 Coins Credited!',
          initialVisited: false,
          onCancel: () => setClaimingAd(false),
        }
      );
      setClaimingAd(true);
      return;
    }
    window.open(MONETAG_LINK, '_blank');
  };

  return (
    <div className="space-y-3.5 pb-8 max-w-xl mx-auto w-full">
      {/* Header + Wallet Summary */}
      <section className="obsidian-card rounded-2xl px-4 py-3.5 border border-[#D4AF37]/40 bg-gradient-to-r from-[#161209] via-[#100F14] to-[#0A0A0E] flex items-center justify-between gap-3 shadow-xl">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-display font-bold text-[#F6F2E9] tracking-tight leading-tight">
            Earn Coins &amp; Boosts
          </h1>
          <p className="text-[11px] text-[#A69F91] truncate">
            Complete daily boosts, sponsor ads &amp; invite friends to grow your wallet
          </p>
        </div>

        <div className="shrink-0 rounded-xl bg-[#09090D] border border-[#D4AF37]/40 px-3 py-2 flex items-center gap-2">
          <RealisticGoldCoin sizePx={28} emblem="$" />
          <div className="text-right font-mono-num leading-tight">
            <div className="text-xs sm:text-sm font-extrabold gold-gradient-text whitespace-nowrap">
              {coins.toLocaleString()}
            </div>
            <div className="text-[10px] text-[#8D867A] flex items-center justify-end gap-1 whitespace-nowrap">
              <Trophy className="w-2.5 h-2.5 text-[#D4AF37]" />
              <span>{weeklyPct.toFixed(1)}%</span>
            </div>
          </div>
        </div>
      </section>

      {/* Install App Widget */}
      <InstallAppWidget storageKey="dramawin_install_boost_dismissed_v1" />

      {/* Watch Sponsor Ad */}
      <div className="space-y-3">
        <div className="obsidian-card rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#16120B] via-[#111016] to-[#0B0A0F] p-3.5 flex items-center gap-3 shadow-lg">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/60 text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.3)] flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5 text-[#FBBF24]" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-display font-bold text-[#FFF8E7] truncate">
                Watch Sponsor Ad
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 font-mono-num text-[11px] font-black text-[#FBBF24] shrink-0">
                +500 Coins
              </span>
            </div>
            <p className="text-[11px] text-[#A69F91] truncate mt-0.5">
              Watch a quick 10s sponsor banner ad and credit +500 coins instantly.
            </p>
          </div>

          <button
            type="button"
            disabled={claimingAd}
            onClick={handleWatchSponsorAd}
            className="min-h-[38px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-[0_0_16px_rgba(251,191,36,0.4)] hover:brightness-105 active:scale-[0.98] transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {claimingAd ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{claimingAd ? 'Verifying...' : 'Watch Ad'}</span>
          </button>
        </div>

        {/* Unified Invite & Social Section (Share on WhatsApp, Copy Personal Link, Follow TikTok) */}
        <section
          id="invite-social-section"
          aria-labelledby="invite-social-heading"
          className="obsidian-card rounded-2xl p-4 sm:p-5 border border-[#D4AF37]/45 bg-gradient-to-br from-[#161209] via-[#100F14] to-[#0A0A0E] shadow-[0_10px_32px_-16px_rgba(212,175,55,0.38)] space-y-3.5 scroll-mt-24"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl gold-gradient-bg text-[#181307] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="invite-social-heading"
                  className="text-base sm:text-lg font-display font-bold text-[#F6F2E9]"
                >
                  Invite &amp; Social
                </h2>
                <p className="text-[11px] sm:text-xs text-[#A69F91]">
                  Earn <strong className="text-[#FCE7A2]">+{REFERRAL_REWARD_COINS.toLocaleString()} Coins</strong> only when a new friend visits your personal link
                </p>
              </div>
            </div>

            <span className="font-mono-num text-xs font-bold text-[#FCE7A2] whitespace-nowrap">
              Friends Joined: {referralsJoinedCount}
            </span>
          </div>

          {/* Personal Referral Link Display */}
          <div className="rounded-xl bg-[#070709] border border-[#D4AF37]/30 px-3 py-2 flex items-center justify-between gap-2">
            <code className="font-mono-num text-[11px] sm:text-xs text-[#FCE7A2] truncate select-all">
              {personalInviteLink}
            </code>
            <span className="text-[10px] font-semibold text-[#8D867A] whitespace-nowrap shrink-0">
              Personal Link
            </span>
          </div>

          {/* Share on WhatsApp + Copy Personal Link (No instant coins on click) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={whatsappShareHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onNotifyWhatsappShared}
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:brightness-110 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>Share on WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => void handleCopyInviteLink()}
              className="min-h-[44px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-[#D4AF37]/25 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              {copiedInvite ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Personal Link Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" />
                  <span>Copy Personal Link</span>
                </>
              )}
            </button>
          </div>

          {/* Follow @faceless_creator_sa on TikTok Row (Strict 15s Off-Tab + @username Verification) */}
          <div className="pt-2.5 border-t border-white/[0.08] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-[#D4AF37]/35 flex items-center justify-center text-[#FCE7A2] shrink-0">
                  <Share2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[#F6F2E9] truncate">
                    Follow @faceless_creator_sa on TikTok
                  </div>
                  <div className="text-[11px] text-[#8D867A] font-mono-num">
                    +500 Coins · 15s TikTok stay + @username check
                  </div>
                </div>
              </div>

              {boostState.tiktokClaimed ? (
                <span className="min-h-[38px] px-3.5 rounded-full bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 shrink-0">
                  <Check className="w-3.5 h-3.5" />
                  <span>Claimed (+500)</span>
                </span>
              ) : (
                <a
                  href={TIKTOK_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleStartTiktokFollow}
                  className="min-h-[38px] px-4 rounded-full gold-gradient-bg text-[#181307] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 hover:brightness-105 cursor-pointer"
                >
                  <span>{tiktokStarted && !tiktokTimerComplete ? `Open TikTok (${tiktokSecondsLeft}s)` : 'Follow TikTok'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {!boostState.tiktokClaimed && tiktokStarted && (
              <form
                onSubmit={(e) => void handleClaimTiktok(e)}
                className="rounded-xl bg-[#070709] border border-[#D4AF37]/30 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                  {tiktokTimerComplete ? (
                    <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>15s TikTok check complete — confirm your @username below</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#FCE7A2]">
                      <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>
                        Paused ({tiktokSecondsLeft}s left) — Tap Open TikTok &amp; stay 15s to unlock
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
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#111117] border border-white/15 focus:border-[#D4AF37] text-xs sm:text-sm text-[#F6F2E9] placeholder:text-[#7A746A] focus:outline-none font-mono-num"
                  />
                  <button
                    type="submit"
                    disabled={!tiktokTimerComplete || !isValidTiktokHandle || claimingTiktok}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                      tiktokTimerComplete && isValidTiktokHandle && !claimingTiktok
                        ? 'gold-gradient-bg text-[#181307] shadow-[0_0_16px_rgba(251,191,36,0.45)] hover:brightness-105 cursor-pointer'
                        : 'bg-white/[0.06] border border-white/15 text-zinc-400 cursor-not-allowed opacity-80'
                    }`}
                  >
                    {tiktokTimerComplete && isValidTiktokHandle ? (
                      <Coins className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {claimingTiktok ? 'Claiming...' : 'Verify & Claim +500 Coins'}
                    </span>
                  </button>
                </div>

                {cleanedTiktokHandle.length > 0 && !isValidTiktokHandle && (
                  <p className="text-[11px] text-amber-300/90">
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
    </div>
  );
};
