import React, { useId } from 'react';
import { RealisticGoldCoin } from './RealisticGoldCoin';

interface GoldenCoinPotWidgetProps {
  progress: number;
  rewardAmount: number;
  isActive?: boolean;
  isInWatchLobby?: boolean;
  activeLobby?: boolean;
  className?: string;
}

export const GoldenCoinPotWidget: React.FC<GoldenCoinPotWidgetProps> = ({
  progress,
  rewardAmount,
  isActive = true,
  isInWatchLobby = false,
  activeLobby = false,
  className = '',
}) => {
  if (isInWatchLobby || activeLobby) return null;
  const uid = useId().replace(/:/g, '');
  const clampedProgress = Math.min(100, Math.max(0, Number.isFinite(progress) ? progress : 0));

  const ringSize = 58;
  const strokeWidth = 3.5;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedProgress / 100);

  const hasPositionClass = /\b(fixed|absolute|sticky|static|relative)\b/.test(className);

  return (
    <div
      aria-label={`Coin pot reward progress ${Math.round(clampedProgress)}% (+${rewardAmount.toLocaleString()} coins)`}
      title={`Watch to earn +${rewardAmount.toLocaleString()} Coins`}
      className={`pointer-events-none select-none ${hasPositionClass ? '' : 'relative'} flex flex-col items-center ${className}`}
    >
      {/* Circular Gold Progress Ring Surrounding Glowing Golden Pot of Coins */}
      <div className="relative w-[58px] h-[58px] flex items-center justify-center">
        {/* Soft Radial Gold Ambient Halo */}
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.42)_0%,rgba(212,175,55,0.12)_58%,transparent_76%)] blur-[4px] transition-opacity duration-300 ${
            isActive ? 'animate-pulse opacity-95' : 'opacity-40'
          }`}
        />

        {/* Circular Dark Glass Frame */}
        <div className="relative w-[54px] h-[54px] rounded-full bg-[#0B0A08]/88 backdrop-blur-md border border-[#D4AF37]/45 shadow-[0_6px_22px_rgba(0,0,0,0.78)] flex items-center justify-center">
          {/* Glowing Golden Pot of Coins Icon */}
          <svg
            viewBox="0 0 64 64"
            className={`w-9 h-9 ${isActive ? 'coin-pot-glow' : 'opacity-85'}`}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`potBody-${uid}`} x1="15%" y1="15%" x2="85%" y2="92%">
                <stop offset="0%" stopColor="#FFF6C4" />
                <stop offset="30%" stopColor="#FBBF24" />
                <stop offset="70%" stopColor="#D97706" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
              <linearGradient id={`potRim-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#92400E" />
                <stop offset="28%" stopColor="#FDE047" />
                <stop offset="55%" stopColor="#FFFBEB" />
                <stop offset="80%" stopColor="#D97706" />
                <stop offset="100%" stopColor="#78350F" />
              </linearGradient>
              <radialGradient id={`potCoin-${uid}`} cx="35%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#FFFDF0" />
                <stop offset="40%" stopColor="#FDE047" />
                <stop offset="82%" stopColor="#D97706" />
                <stop offset="100%" stopColor="#854D0E" />
              </radialGradient>
            </defs>

            {/* Overflowing Mound of Gold Coins Inside Pot */}
            <circle cx="24" cy="21" r="6" fill={`url(#potCoin-${uid})`} stroke="#78350F" strokeWidth="1" />
            <circle cx="40" cy="21" r="6" fill={`url(#potCoin-${uid})`} stroke="#78350F" strokeWidth="1" />
            <circle cx="32" cy="17" r="7" fill={`url(#potCoin-${uid})`} stroke="#FFFBEB" strokeWidth="1.1" />
            <circle cx="20" cy="25" r="5.5" fill={`url(#potCoin-${uid})`} stroke="#78350F" strokeWidth="0.9" />
            <circle cx="44" cy="25" r="5.5" fill={`url(#potCoin-${uid})`} stroke="#78350F" strokeWidth="0.9" />
            <circle cx="32" cy="24" r="6.2" fill={`url(#potCoin-${uid})`} stroke="#FEF08A" strokeWidth="1" />

            {/* Golden Cauldron / Pot Body */}
            <path
              d="M14 27 C12 43, 18 54, 32 54 C46 54, 52 43, 50 27 Z"
              fill={`url(#potBody-${uid})`}
              stroke="#FEF08A"
              strokeOpacity="0.65"
              strokeWidth="1.2"
            />

            {/* Specular Sheen on Left Pot Belly */}
            <path
              d="M19 32 C18 40, 21 47, 26 50"
              fill="none"
              stroke="#FFFBEB"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.55"
            />

            {/* Rolled Golden Pot Rim */}
            <rect
              x="12"
              y="24"
              width="40"
              height="6.5"
              rx="3.25"
              fill={`url(#potRim-${uid})`}
              stroke="#78350F"
              strokeWidth="1"
            />

            {/* Embossed Gold Emblem on Pot Belly */}
            <circle
              cx="32"
              cy="41.5"
              r="7.2"
              fill="#78350F"
              fillOpacity="0.35"
              stroke="#FFF3B0"
              strokeOpacity="0.8"
              strokeWidth="1"
            />
            <text
              x="32"
              y="44.8"
              textAnchor="middle"
              fontSize="10"
              fontWeight="900"
              fontFamily="Georgia, serif"
              fill="#FFFDF0"
            >
              $
            </text>

            {/* Sparkle Accents */}
            <path
              d="M52 14l1.1 2.5 2.5 1.1-2.5 1.1-1.1 2.5-1.1-2.5-2.5-1.1 2.5-1.1z"
              fill="#FFFBEB"
            />
          </svg>
        </div>

        {/* Circular Gold Progress Ring SVG */}
        <svg
          width={ringSize}
          height={ringSize}
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          className={`-rotate-90 absolute inset-0 m-auto transition-opacity ${
            isActive && clampedProgress > 0
              ? 'drop-shadow-[0_0_8px_rgba(251,191,36,0.75)] opacity-100'
              : 'opacity-90'
          }`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`potRingGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF7CC" />
              <stop offset="45%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke={`url(#potRingGrad-${uid})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-150 ease-linear"
          />
        </svg>

        {/* Floating Gold Star-Coin Badge at Top-Left of the Ring */}
        <div
          aria-hidden="true"
          className={`absolute -top-1.5 -left-1.5 z-10 ${isActive ? 'animate-bounce' : ''}`}
          style={isActive ? { animationDuration: '2.6s' } : undefined}
        >
          <RealisticGoldCoin sizePx={20} emblem="★" />
        </div>
      </div>

      {/* Dark Pill Badge Underneath Showing Current Reward Amount in Gold Text */}
      <div className="relative z-10 -mt-2 px-2 py-0.5 rounded-full bg-[#09090D]/95 border border-[#D4AF37]/80 shadow-[0_4px_12px_rgba(0,0,0,0.88)]">
        <span className="block font-mono-num text-[10px] font-black leading-none gold-gradient-text tracking-tight whitespace-nowrap">
          +{rewardAmount.toLocaleString()}
        </span>
      </div>
    </div>
  );
};
