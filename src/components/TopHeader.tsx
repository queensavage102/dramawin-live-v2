import React, { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Gift,
  HelpCircle,
  MoreVertical,
  Settings,
  Tv,
} from 'lucide-react';

interface TopHeaderProps {
  coins: number;
  hidden?: boolean;
  onOpenGiftVault: () => void;
  onOpenCoinStore?: () => void;
  onOpenSpinWheel?: () => void;
  onOpenWatchPartyLobby?: () => void;
  onOpenHowItWorks?: () => void;
  onOpenSettings?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  coins,
  hidden = false,
  onOpenGiftVault,
  onOpenCoinStore,
  onOpenSpinWheel,
  onOpenWatchPartyLobby,
  onOpenHowItWorks,
  onOpenSettings,
}) => {
  const [displayCoins, setDisplayCoins] = useState(coins);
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

    if (coins - previous > 0) {
      const startVal = displayCoinsRef.current;
      const startTime = performance.now();
      const duration = 560;
      let rafId = 0;

      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplayCoins(Math.round(startVal + (coins - startVal) * eased));
        if (t < 1) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
      return () => cancelAnimationFrame(rafId);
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

  if (hidden) return null;

  const runMenuAction = (action?: () => void) => {
    setMenuOpen(false);
    if (action) {
      action();
    }
  };

  return (
    <div
      ref={menuContainerRef}
      className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-40"
    >
      <button
        type="button"
        data-tour-id="tour-menu-button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label="Open options menu"
        title="More options"
        className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.55)] transition-all cursor-pointer active:scale-95 ${
          menuOpen
            ? 'bg-zinc-900/95 border-amber-400/60 text-amber-200'
            : 'bg-black/55 hover:bg-black/75 border-white/25 text-white hover:border-amber-400/50'
        }`}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Quick options"
          className="absolute top-full right-0 mt-1.5 w-60 rounded-xl bg-[#16161E]/98 backdrop-blur-xl border border-white/12 shadow-[0_16px_42px_rgba(0,0,0,0.85)] py-1.5 z-[80] origin-top-right"
        >
          {/* Top Item: Coin Store (+ STORE) with Live Balance */}
          {onOpenCoinStore && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => runMenuAction(onOpenCoinStore)}
                className="w-full px-3.5 py-2.5 text-left hover:bg-white/[0.08] flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-gradient-to-br from-yellow-300 via-amber-400 to-amber-600 flex items-center justify-center text-zinc-950 shrink-0">
                    <Coins className="w-3 h-3 stroke-[2.4]" />
                  </span>
                  <span className="text-[13px] font-bold text-amber-200 truncate">
                    Coin Store
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-num text-[11px] font-extrabold text-amber-300">
                    {displayCoins.toLocaleString()}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 border border-cyan-300/70 text-[8.5px] leading-none font-black tracking-wider text-white">
                    + STORE
                  </span>
                </span>
              </button>
              <div className="my-1 border-t border-white/[0.08]" />
            </>
          )}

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
  );
};
