import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Sparkles, Zap } from 'lucide-react';
import { COIN_POT_BASE_REWARD, DEFAULT_SPONSOR_URL } from '../constants';
import { FeaturedPartnerOfferModal } from './FeaturedPartnerOfferModal';

interface DoubleRewardModalProps {
  open: boolean;
  baseCoins?: number;
  sponsorUrl?: string;
  episodeTitle?: string;
  baseClaimLabel?: string;
  directAdOpenOnClaim?: boolean;
  onStartSponsorTimer?: () => void;
  onStartSponsorReward?: (
    rewardAction?: () => Promise<void>,
    options?: {
      claimLabel?: string;
      readyHeadline?: string;
      initialVisited?: boolean;
      countdownSeconds?: number;
      autoClaimOnComplete?: boolean;
      onCancel?: () => void;
    }
  ) => void;
  onClaimDouble: () => Promise<void>;
  onContinueAfterAd?: () => void;
  onCancelAd?: () => void;
  onClaimBase: () => Promise<void>;
  onWatchMovieInLobby?: () => void;
}

const GoldCoinStackIllustration: React.FC = () => (
  <div className="relative w-24 h-20 mx-auto flex items-center justify-center">
    <div
      aria-hidden="true"
      className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.45)_0%,rgba(217,70,239,0.22)_48%,transparent_72%)] blur-lg"
    />
    <svg
      viewBox="0 0 120 96"
      className="relative w-24 h-20 drop-shadow-[0_10px_24px_rgba(250,204,21,0.5)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="coinRimGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#92400E" />
          <stop offset="35%" stopColor="#FBBF24" />
          <stop offset="55%" stopColor="#FEF08A" />
          <stop offset="85%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
        <radialGradient id="coinTopGrad" cx="35%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="35%" stopColor="#FDE047" />
          <stop offset="78%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#A16207" />
        </radialGradient>
      </defs>

      {[74, 66, 58].map((y, idx) => (
        <g key={`left-${idx}`}>
          <path
            d={`M18 ${y} v6 c0 5 11 9 24 9 s24-4 24-9 v-6 z`}
            fill="url(#coinRimGrad)"
            stroke="#78350F"
            strokeWidth="0.9"
          />
          <ellipse
            cx="42"
            cy={y}
            rx="24"
            ry="8.5"
            fill="url(#coinTopGrad)"
            stroke="#FEF9C3"
            strokeWidth="1"
          />
        </g>
      ))}

      {[76, 68, 60, 52, 44, 36].map((y, idx) => (
        <g key={`right-${idx}`}>
          <path
            d={`M52 ${y} v6 c0 5 12 9 26 9 s26-4 26-9 v-6 z`}
            fill="url(#coinRimGrad)"
            stroke="#78350F"
            strokeWidth="0.9"
          />
          <ellipse
            cx="78"
            cy={y}
            rx="26"
            ry="9"
            fill="url(#coinTopGrad)"
            stroke="#FEF9C3"
            strokeWidth="1.1"
          />
        </g>
      ))}

      <g transform="translate(0, 2)">
        <circle cx="56" cy="56" r="19" fill="#92400E" />
        <circle
          cx="54"
          cy="54"
          r="19"
          fill="url(#coinTopGrad)"
          stroke="#FEF9C3"
          strokeWidth="1.6"
        />
        <circle
          cx="54"
          cy="54"
          r="14.2"
          fill="none"
          stroke="#92400E"
          strokeWidth="1.1"
          strokeDasharray="2.2 2"
        />
        <text
          x="54"
          y="60"
          textAnchor="middle"
          fontSize="18"
          fontWeight="900"
          fontFamily="Georgia, serif"
          fill="#78350F"
        >
          $
        </text>
      </g>

      <path d="M26 26l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" fill="#FEF08A" />
      <path d="M98 18l1.6 3.5 3.5 1.6-3.5 1.6-1.6 3.5-1.6-3.5-3.5-1.6 3.5-1.6z" fill="#FFFFFF" />
      <circle cx="88" cy="24" r="2" fill="#F472B6" />
    </svg>
  </div>
);

export const DoubleRewardModal: React.FC<DoubleRewardModalProps> = ({
  open,
  baseCoins = COIN_POT_BASE_REWARD,
  sponsorUrl,
  episodeTitle,
  baseClaimLabel,
  directAdOpenOnClaim = false,
  onStartSponsorReward,
  onClaimDouble,
  onContinueAfterAd,
  onClaimBase,
  onWatchMovieInLobby,
}) => {
  const [submitting, setSubmitting] = useState<'base' | 'double' | null>(null);
  const [localOfferOpen, setLocalOfferOpen] = useState(false);

  const claimLockRef = useRef(false);
  const onClaimDoubleRef = useRef(onClaimDouble);
  const onContinueAfterAdRef = useRef(onContinueAfterAd);

  useEffect(() => {
    onClaimDoubleRef.current = onClaimDouble;
  }, [onClaimDouble]);

  useEffect(() => {
    onContinueAfterAdRef.current = onContinueAfterAd;
  }, [onContinueAfterAd]);

  useEffect(() => {
    if (open) {
      claimLockRef.current = false;
      setSubmitting(null);
      setLocalOfferOpen(false);
    }
  }, [open]);

  if (!open) return null;

  const doubledCoins = baseCoins * 2;

  const runDoubleClaim = async () => {
    if (claimLockRef.current) return;
    claimLockRef.current = true;
    setSubmitting('double');
    try {
      await onClaimDoubleRef.current();
      onContinueAfterAdRef.current?.();
    } catch {
      claimLockRef.current = false;
    } finally {
      setSubmitting(null);
    }
  };

  const handleOpenDoubleOffer = () => {
    if (submitting || claimLockRef.current) return;
    if (directAdOpenOnClaim) {
      const targetUrl = (sponsorUrl || DEFAULT_SPONSOR_URL).trim() || DEFAULT_SPONSOR_URL;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      void runDoubleClaim();
      return;
    }
    if (onStartSponsorReward) {
      onStartSponsorReward(runDoubleClaim, {
        claimLabel: `Claim +${doubledCoins.toLocaleString()}`,
        readyHeadline: `Sponsor Ad Verified • +${doubledCoins.toLocaleString()} Coins Unlocked!`,
        initialVisited: false,
        countdownSeconds: 10,
        autoClaimOnComplete: true,
      });
      return;
    }
    setLocalOfferOpen(true);
  };

  const handleBaseClaimClick = async () => {
    if (claimLockRef.current || submitting) return;
    claimLockRef.current = true;
    setSubmitting('base');
    try {
      await onClaimBase();
    } catch {
      claimLockRef.current = false;
    } finally {
      setSubmitting(null);
    }
  };

  const handleWatchInLobbyClick = async () => {
    if (!onWatchMovieInLobby || submitting) return;
    if (!claimLockRef.current) {
      claimLockRef.current = true;
      setSubmitting('base');
      try {
        await onClaimBase();
      } catch {
        claimLockRef.current = false;
        setSubmitting(null);
        return;
      }
      setSubmitting(null);
    }
    onWatchMovieInLobby();
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Congratulations! Episode Reward Unlocked"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        className="fixed inset-0 z-[95] bg-black/82 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      >
        <div className="relative w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-gradient-to-b from-[#201038] via-[#0D0A1A] to-[#050508] border border-violet-500/50 shadow-[0_0_75px_rgba(139,92,246,0.42)] p-5 sm:p-6 text-center space-y-4 my-auto">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-64 h-44 rounded-full bg-gradient-to-b from-amber-400/25 via-fuchsia-500/15 to-transparent blur-2xl"
          />

          <div className="relative space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/35 text-[11px] font-bold uppercase tracking-widest text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Coin Ring Complete</span>
            </div>
            <h3 className="text-2xl font-display font-bold bg-gradient-to-r from-amber-200 via-yellow-300 to-fuchsia-300 bg-clip-text text-transparent">
              Congratulations!
            </h3>
            {episodeTitle && (
              <p className="text-xs text-zinc-400 line-clamp-1 px-2">{episodeTitle}</p>
            )}
          </div>

          <GoldCoinStackIllustration />

          <div className="relative space-y-1">
            <p className="font-mono-num text-4xl font-black tracking-tight text-amber-300 drop-shadow-[0_0_16px_rgba(251,191,36,0.55)]">
              +{baseCoins.toLocaleString()}
            </p>
            <p className="text-xs font-medium text-zinc-400">
              Coins ready for your tournament wallet
            </p>
          </div>

          <div className="relative space-y-3 pt-1">
            <button
              type="button"
              disabled={Boolean(submitting)}
              onClick={handleOpenDoubleOffer}
              className="w-full min-h-[52px] px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-fuchsia-500 text-zinc-950 font-extrabold text-sm shadow-[0_0_28px_rgba(251,191,36,0.55)] hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span className="px-1.5 py-0.5 rounded bg-zinc-950/90 text-amber-300 font-mono-num text-[10px] font-black tracking-wider">
                AD
              </span>
              <Zap className="w-4 h-4 fill-current" />
              <span>
                {submitting === 'double'
                  ? 'Crediting...'
                  : `AD Double Rewards (x2) +${doubledCoins}`}
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </button>

            <button
              type="button"
              disabled={Boolean(submitting)}
              onClick={() => void handleBaseClaimClick()}
              className="w-full min-h-[44px] text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting === 'base' ? 'Claiming...' : baseClaimLabel || `Claim +${baseCoins}`}
            </button>

            {onWatchMovieInLobby && (
              <button
                type="button"
                disabled={Boolean(submitting)}
                onClick={() => void handleWatchInLobbyClick()}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] border border-indigo-400/40 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/30 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <span>🎬 Watch Full Movie in Lobby</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <FeaturedPartnerOfferModal
        open={localOfferOpen}
        sponsorUrl={sponsorUrl}
        claimLabel={`Claim +${doubledCoins.toLocaleString()}`}
        readyHeadline={`Sponsor Ad Verified • +${doubledCoins.toLocaleString()} Coins Unlocked!`}
        countdownSeconds={10}
        autoClaimOnComplete
        onClaim={async () => {
          setLocalOfferOpen(false);
          await runDoubleClaim();
        }}
        onCancel={() => setLocalOfferOpen(false)}
      />
    </>
  );
};
