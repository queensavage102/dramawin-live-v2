import React, { useState, useCallback } from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Film,
  Gift,
  Loader2,
  Lock,
  Play,
  Share2,
  Smartphone,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { DEFAULT_SPONSOR_URL, MONETAG_LINK } from '../constants';
import { TOP_SHORTS_FEATURED } from '../utils/externalCatalog';
import { BoostTrackerState } from '../utils/localState';
import { FeaturedShortPosterArtwork } from './FeaturedShortPosterArtwork';
import { InstallAppWidget } from './InstallAppWidget';
import { RealisticGoldCoin } from './RealisticGoldCoin';

const SHORTPEAK_PARTNER_DRAMAS = TOP_SHORTS_FEATURED.map((item) =>
  item.id === 'top-short-american-tenant'
    ? { ...item, title: 'The American Talent' }
    : item
);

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
  onClaimHourlyMysteryBox: () => Promise<void>;
  onClaimVipPartner2500: () => Promise<void>;
  onClaimWhatsappShare1500: () => Promise<void>;
  referralUserId?: string;
}

export const BoostTab: React.FC<BoostTabProps> = ({
  coins,
  weeklyCoins,
  qualificationThreshold,
  boostState,
  onStartSponsorReward,
  onClaimAdBoost,
  onClaimHourlyMysteryBox,
  onClaimVipPartner2500,
  onClaimWhatsappShare1500,
}) => {
  const [claimingAd, setClaimingAd] = useState(false);
  const [claimingPartner, setClaimingPartner] = useState(false);
  const [claimingWhatsapp, setClaimingWhatsapp] = useState(false);
  const [claimingMysteryBox, setClaimingMysteryBox] = useState(false);

  const safeTarget = Math.max(500000, qualificationThreshold || 500000);
  const weeklyPct = Math.min(100, Math.max(0, (weeklyCoins / safeTarget) * 100));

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

  const handleVisitPartner = async () => {
    if (claimingPartner) return;
    setClaimingPartner(true);
    try {
      await onClaimVipPartner2500();
    } finally {
      setClaimingPartner(false);
    }
  };

  const handleShareWhatsapp = async () => {
    if (claimingWhatsapp) return;
    setClaimingWhatsapp(true);
    try {
      await onClaimWhatsappShare1500();
    } finally {
      setClaimingWhatsapp(false);
    }
  };

  const handleMysteryBox = async () => {
    if (claimingMysteryBox) return;
    setClaimingMysteryBox(true);
    try {
      await onClaimHourlyMysteryBox();
    } finally {
      setClaimingMysteryBox(false);
    }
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
            Complete partner tasks, ads &amp; invite friends to boost your wallet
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

      {/* 4 Working Boost Cards */}
      <div className="space-y-2.5">
        {/* Card A: Watch Sponsor Ad (+500 Coins) */}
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

        {/* Card B: VIP Partner Offers (+2,500 Coins) */}
        <div className="obsidian-card rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#16120B] via-[#111016] to-[#0B0A0F] p-3.5 flex items-center gap-3 shadow-lg">
          <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/60 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.3)] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-cyan-300" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-display font-bold text-[#FFF8E7] truncate">
                VIP Partner Offer
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-cyan-400/20 border border-cyan-400/40 font-mono-num text-[11px] font-black text-cyan-300 shrink-0">
                +2,500 Coins
              </span>
            </div>
            <p className="text-[11px] text-[#A69F91] truncate mt-0.5">
              Visit our verified affiliate partner app and claim +2,500 coins.
            </p>
          </div>

          <button
            type="button"
            disabled={claimingPartner}
            onClick={() => void handleVisitPartner()}
            className="min-h-[38px] px-4 rounded-xl border border-cyan-400/60 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-[0_0_16px_rgba(34,211,238,0.25)] active:scale-[0.98] transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {claimingPartner ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
            <span>{claimingPartner ? 'Claiming...' : 'Visit & Claim'}</span>
          </button>
        </div>

        {/* Card C: Invite Friends on WhatsApp (+1,500 Coins) */}
        <div className="obsidian-card rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#16120B] via-[#111016] to-[#0B0A0F] p-3.5 flex items-center gap-3 shadow-lg">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/60 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.3)] flex items-center justify-center shrink-0">
            <Share2 className="w-5 h-5 text-emerald-300" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-display font-bold text-[#FFF8E7] truncate">
                Invite on WhatsApp
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-400/40 font-mono-num text-[11px] font-black text-emerald-300 shrink-0">
                +1,500 Coins
              </span>
            </div>
            <p className="text-[11px] text-[#A69F91] truncate mt-0.5">
              Share your invite link with friends on WhatsApp and earn coins.
            </p>
          </div>

          <button
            type="button"
            disabled={claimingWhatsapp}
            onClick={() => void handleShareWhatsapp()}
            className="min-h-[38px] px-4 rounded-xl border border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-[0_0_16px_rgba(16,185,129,0.25)] active:scale-[0.98] transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {claimingWhatsapp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{claimingWhatsapp ? 'Opening...' : 'Share Now'}</span>
          </button>
        </div>

        {/* Card D: Daily Mystery Box & Streak (+500 Coins) */}
        <div className="obsidian-card rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#16120B] via-[#111016] to-[#0B0A0F] p-3.5 flex items-center gap-3 shadow-lg">
          <div className="w-11 h-11 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/60 text-fuchsia-300 shadow-[0_0_16px_rgba(232,121,249,0.3)] flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5 text-fuchsia-300" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-display font-bold text-[#FFF8E7] truncate">
                Daily Mystery Box &amp; Streak
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-fuchsia-400/20 border border-fuchsia-400/40 font-mono-num text-[11px] font-black text-fuchsia-300 shrink-0">
                +300 to +1,000
              </span>
            </div>
            <p className="text-[11px] text-[#A69F91] truncate mt-0.5">
              Claim your daily free chest and keep your check-in streak alive.
            </p>
          </div>

          <button
            type="button"
            disabled={claimingMysteryBox}
            onClick={() => void handleMysteryBox()}
            className="min-h-[38px] px-4 rounded-xl border border-fuchsia-400/60 bg-fuchsia-500/20 hover:bg-fuchsia-500/30 text-fuchsia-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-[0_0_16px_rgba(232,121,249,0.25)] active:scale-[0.98] transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {claimingMysteryBox ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Gift className="w-3.5 h-3.5" />}
            <span>{claimingMysteryBox ? 'Opening...' : 'Open Chest'}</span>
          </button>
        </div>
      </div>

      {/* Partner Drama Bonuses (ShortPeak / ReelsGo Affiliate Dramas) */}
      <section className="obsidian-card rounded-2xl border border-[#D4AF37]/35 bg-gradient-to-b from-[#15110A] via-[#100F14] to-[#0A0A0E] p-3.5 space-y-3 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-[#FBBF24] shrink-0" />
              <h2 className="text-sm sm:text-base font-display font-bold text-[#FFF8E7] truncate">
                Partner Drama Bonuses
              </h2>
            </div>
            <p className="text-[11px] text-[#A69F91] truncate mt-0.5">
              Stream exclusive ShortPeak partner series
            </p>
          </div>
          <span className="shrink-0 px-2.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[10px] font-bold uppercase tracking-wider text-[#FDE68A]">
            ShortPeak Partner
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {SHORTPEAK_PARTNER_DRAMAS.map((item) => (
            <a
              key={item.id}
              href={item.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative rounded-xl overflow-hidden border border-[#D4AF37]/30 hover:border-[#FBBF24]/75 bg-[#09090D] flex flex-col transition-all duration-200 hover:-translate-y-0.5 shadow-md"
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden">
                <FeaturedShortPosterArtwork item={item} showCenterTitle={false} variant="card" />
                <div className="pointer-events-none absolute inset-x-0 top-0 p-1.5 flex items-center justify-between gap-1 bg-gradient-to-b from-black/75 via-black/30 to-transparent">
                  <span className="px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] font-bold uppercase tracking-wide text-[#FDE68A]">
                    {item.genre}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-black/75 border border-white/15 font-mono-num text-[9px] font-bold text-white/90">
                    {item.episodesCount} Eps
                  </span>
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#09090D] via-[#09090D]/70 to-transparent" />
              </div>

              <div className="p-2 pt-1 flex-1 flex flex-col justify-between gap-1.5 bg-[#09090D]">
                <div>
                  <h3 className="text-[11px] font-display font-bold text-[#FFF8E7] leading-tight line-clamp-2 group-hover:text-[#FBBF24] transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-[9px] text-[#8D867A] truncate mt-0.5">
                    {item.tagline}
                  </p>
                </div>
                <span className="w-full py-1.5 px-2 rounded-lg bg-[#D4AF37]/15 group-hover:bg-[#D4AF37] border border-[#D4AF37]/40 text-[#FDE68A] group-hover:text-[#181307] text-[10px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors">
                  <span>Watch on ShortPeak</span>
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
