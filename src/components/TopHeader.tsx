import React, { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Gift,
  HelpCircle,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface TopHeaderProps {
  coins: number;
  muted: boolean;
  onOpenGiftVault: () => void;
  onOpenCoinStore?: () => void;
  onOpenSpinWheel?: () => void;
  onToggleMute: () => void;
  onOpenAdmin: () => void;
  onReplayTour?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  coins,
  muted,
  onOpenGiftVault,
  onOpenCoinStore,
  onOpenSpinWheel,
  onToggleMute,
  onOpenAdmin,
  onReplayTour,
}) => {
  const [displayCoins, setDisplayCoins] = useState(coins);
  const [glowActive, setGlowActive] = useState(false);
  const prevCoinsRef = useRef(coins);
  const displayCoinsRef = useRef(coins);

  useEffect(() => {
    displayCoinsRef.current = displayCoins;
  }, [displayCoins]);

  useEffect(() => {
    const previous = prevCoinsRef.current;
    prevCoinsRef.current = coins;

    if (coins === displayCoinsRef.current) return;

    const delta = coins - previous;
    if (delta > 0) {
      setGlowActive(true);
      const glowTimer = window.setTimeout(() => setGlowActive(false), 900);

      const startVal = displayCoinsRef.current;
      const startTime = performance.now();
      const duration = 560;
      let rafId = 0;

      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const nextVal = Math.round(startVal + (coins - startVal) * eased);
        setDisplayCoins(nextVal);
        if (t < 1) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);

      return () => {
        window.clearTimeout(glowTimer);
        cancelAnimationFrame(rafId);
      };
    }

    setDisplayCoins(coins);
  }, [coins]);

  return (
    <header className="sticky top-0 z-30 w-full max-w-[100vw] bg-[#09090b]/92 backdrop-blur-xl border-b border-white/[0.08] pt-3.5 pb-2">
      <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
        {/* Top-Left: Coin Balance Pill + Coin Store Trigger */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onOpenCoinStore}
            aria-label="Open Coin Store Board"
            title="Buy Coins"
            className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-white/[0.06] backdrop-blur-md border px-2 sm:px-2.5 py-1 min-h-[32px] transition-all duration-300 min-w-0 max-w-full cursor-pointer hover:border-amber-300 ${
              glowActive
                ? 'border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.6)] scale-[1.03]'
                : 'border-amber-400/35'
            }`}
          >
            <span className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-gradient-to-br from-yellow-300 via-amber-400 to-amber-600 flex items-center justify-center text-zinc-950 shrink-0">
              <Coins className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[2.4]" />
            </span>
            <span className="font-mono-num text-[11px] sm:text-sm font-extrabold text-amber-200 whitespace-nowrap truncate">
              {displayCoins.toLocaleString()}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400/80 hidden sm:inline shrink-0">
              Coins
            </span>
            {onOpenCoinStore && (
              <span className="ml-0.5 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 border border-cyan-300/80 text-[8.5px] sm:text-[9px] leading-none font-black tracking-wider text-white shadow-[0_0_12px_rgba(37,99,235,0.75)] whitespace-nowrap shrink-0">
                + STORE
              </span>
            )}
          </button>
        </div>

        {/* Top-Right: Spin Wheel, Gift Box + Utility Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenSpinWheel && (
            <button
              type="button"
              data-tour-id="tour-spin-wheel"
              onClick={onOpenSpinWheel}
              aria-label="Open Lucky Spin Wheel"
              title="Lucky Spin Wheel"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#FFF3B0]/20 via-amber-500/20 to-amber-700/25 border border-amber-400/60 hover:border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.35)] flex items-center justify-center hover:brightness-110 active:scale-95 transition shrink-0 cursor-pointer"
            >
              <svg viewBox="0 0 36 36" className="w-[18px] h-[18px] sm:w-5 sm:h-5" aria-hidden="true">
                <circle cx="18" cy="18" r="16" fill="#181307" stroke="#FFF3B0" strokeWidth="1.5" />
                <path d="M18 18 L18 3 A15 15 0 0 1 31 10.5 Z" fill="#FBBF24" />
                <path d="M18 18 L31 10.5 A15 15 0 0 1 31 25.5 Z" fill="#EC4899" />
                <path d="M18 18 L31 25.5 A15 15 0 0 1 18 33 Z" fill="#F59E0B" />
                <path d="M18 18 L18 33 A15 15 0 0 1 5 25.5 Z" fill="#8B5CF6" />
                <path d="M18 18 L5 25.5 A15 15 0 0 1 5 10.5 Z" fill="#10B981" />
                <path d="M18 18 L5 10.5 A15 15 0 0 1 18 3 Z" fill="#FDE68A" />
                <circle cx="18" cy="18" r="4.5" fill="#FFFDF0" stroke="#181307" strokeWidth="1.5" />
              </svg>
            </button>
          )}

          <button
            type="button"
            data-tour-id="tour-daily-vault"
            onClick={onOpenGiftVault}
            aria-label="Open Gift Box Vault"
            title="Secret Mystery Gift Vault"
            className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-600 border-2 border-yellow-200 shadow-[0_0_14px_rgba(251,191,36,0.7)] flex items-center justify-center hover:brightness-110 active:scale-95 transition-transform shrink-0 cursor-pointer"
          >
            <Gift className="w-4 h-4 text-zinc-950 stroke-[2.3]" />
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 px-1 py-[1px] rounded-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 border border-yellow-200 text-[7.5px] sm:text-[8px] leading-tight font-black tracking-wider text-white shadow-[0_0_8px_rgba(249,115,22,0.9)]"
            >
              FREE
            </span>
          </button>

          {onReplayTour && (
            <button
              type="button"
              onClick={onReplayTour}
              aria-label="Replay App Walkthrough Tour"
              title="App Tour"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-950/70 border border-indigo-400/40 text-indigo-300 hover:text-white hover:border-indigo-400 hover:bg-indigo-900/60 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={!muted}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/[0.05] border border-white/[0.09] flex items-center justify-center text-zinc-300 hover:text-white hover:border-white/20 transition-colors shrink-0 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-zinc-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            aria-label="Open Admin Board"
            title="Admin Board"
            className="w-8 h-8 sm:w-9 sm:h-9 md:w-auto md:px-2.5 rounded-xl bg-white/[0.05] border border-white/[0.09] text-zinc-300 hover:text-amber-300 hover:border-amber-400/40 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors shrink-0 cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">Admin</span>
          </button>
        </div>
      </div>
    </header>
  );
};
