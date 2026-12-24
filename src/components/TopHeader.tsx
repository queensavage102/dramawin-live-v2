import React, { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Gift,
  HelpCircle,
  MoreVertical,
  Settings,
  Sparkles,
  Tv,
} from 'lucide-react';

interface TopHeaderProps {
  coins: number;
  onOpenGiftVault: () => void;
  onOpenCoinStore?: () => void;
  onOpenSpinWheel?: () => void;
  onOpenAiAssistant?: () => void;
  onOpenWatchPartyLobby?: () => void;
  onOpenHowItWorks?: () => void;
  onOpenSettings?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  coins,
  onOpenGiftVault,
  onOpenCoinStore,
  onOpenSpinWheel,
  onOpenAiAssistant,
  onOpenWatchPartyLobby,
  onOpenHowItWorks,
  onOpenSettings,
}) => {
  const [displayCoins, setDisplayCoins] = useState(coins);
  const [glowActive, setGlowActive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const prevCoinsRef = useRef(coins);
  const displayCoinsRef = useRef(coins);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!menuOpen) return;

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const runMenuAction = (action?: () => void) => {
    setMenuOpen(false);
    if (action) {
      action();
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full max-w-[100vw] bg-[#09090b]/92 backdrop-blur-xl border-b border-white/[0.08] pt-2.5 pb-2">
      <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
        {/* Top-Left: Coin Balance Pill + Coin Store Trigger */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onOpenCoinStore}
            aria-label="Open Coin Store Board"
            title="Buy Coins"
            className={`inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] backdrop-blur-md border px-2.5 py-1 min-h-[34px] transition-all duration-300 min-w-0 max-w-full cursor-pointer hover:border-amber-300 ${
              glowActive
                ? 'border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.6)] scale-[1.03]'
                : 'border-amber-400/35'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-gradient-to-br from-yellow-300 via-amber-400 to-amber-600 flex items-center justify-center text-zinc-950 shrink-0">
              <Coins className="w-3 h-3 stroke-[2.4]" />
            </span>
            <span className="font-mono-num text-xs sm:text-sm font-extrabold text-amber-200 whitespace-nowrap truncate">
              {displayCoins.toLocaleString()}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400/80 hidden sm:inline shrink-0">
              Coins
            </span>
            {onOpenCoinStore && (
              <span className="ml-0.5 px-2 py-1 rounded-full bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 border border-cyan-300/80 text-[9px] leading-none font-black tracking-wider text-white shadow-[0_0_12px_rgba(37,99,235,0.75)] whitespace-nowrap shrink-0">
                + STORE
              </span>
            )}
          </button>
        </div>

        {/* Top-Right: WhatsApp-Style 3-Dot Overflow Menu (⋮) */}
        <div ref={menuContainerRef} className="relative flex items-center shrink-0">
          <button
            type="button"
            data-tour-id="tour-menu-button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="Open options menu"
            title="More options"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
              menuOpen
                ? 'bg-white/[0.14] text-amber-200'
                : 'bg-transparent hover:bg-white/[0.08] text-zinc-200 hover:text-white'
            }`}
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Quick options"
              className="absolute top-full right-0 mt-1.5 w-52 rounded-xl bg-[#16161E] border border-white/12 shadow-[0_14px_38px_rgba(0,0,0,0.82)] py-1.5 z-[80] origin-top-right"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => runMenuAction(onOpenWatchPartyLobby)}
                className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Tv className="w-4 h-4 text-violet-300 shrink-0" />
                <span className="truncate">Watch Party Lobby</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runMenuAction(onOpenSpinWheel)}
                className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <svg viewBox="0 0 36 36" className="w-4 h-4 shrink-0" aria-hidden="true">
                  <circle cx="18" cy="18" r="16" fill="#181307" stroke="#FFF3B0" strokeWidth="1.5" />
                  <path d="M18 18 L18 3 A15 15 0 0 1 31 10.5 Z" fill="#FBBF24" />
                  <path d="M18 18 L31 10.5 A15 15 0 0 1 31 25.5 Z" fill="#EC4899" />
                  <path d="M18 18 L31 25.5 A15 15 0 0 1 18 33 Z" fill="#F59E0B" />
                  <path d="M18 18 L18 33 A15 15 0 0 1 5 25.5 Z" fill="#8B5CF6" />
                  <path d="M18 18 L5 25.5 A15 15 0 0 1 5 10.5 Z" fill="#10B981" />
                  <path d="M18 18 L5 10.5 A15 15 0 0 1 18 3 Z" fill="#FDE68A" />
                  <circle cx="18" cy="18" r="4.5" fill="#FFFDF0" stroke="#181307" strokeWidth="1.5" />
                </svg>
                <span className="truncate">Daily Spin Wheel</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runMenuAction(onOpenGiftVault)}
                className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Gift className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="truncate">Free Mystery Vault</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runMenuAction(onOpenAiAssistant)}
                className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                <span className="truncate">AI Assistant</span>
              </button>

              <div className="my-1 border-t border-white/[0.07]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => runMenuAction(onOpenHowItWorks)}
                className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-zinc-200 hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-indigo-300 shrink-0" />
                <span className="truncate">How It Works</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runMenuAction(onOpenSettings)}
                className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-zinc-200 hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 text-zinc-300 shrink-0" />
                <span className="truncate">Settings</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
