import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  Coins,
  Crown,
  Gift,
  HelpCircle,
  Menu,
  ShieldCheck,
  Sparkles,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BRAND_NAME } from '../constants';

interface TopHeaderProps {
  coins: number;
  muted: boolean;
  onOpenGiftVault: () => void;
  onOpenCoinStore?: () => void;
  onOpenSpinWheel?: () => void;
  onOpenAiAssistant?: () => void;
  onOpenWatchPartyLobby?: () => void;
  onOpenHowItWorks?: () => void;
  onOpenTermsSafety?: () => void;
  onToggleMute: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  coins,
  muted,
  onOpenGiftVault,
  onOpenCoinStore,
  onOpenSpinWheel,
  onOpenAiAssistant,
  onOpenWatchPartyLobby,
  onOpenHowItWorks,
  onOpenTermsSafety,
  onToggleMute,
}) => {
  const [displayCoins, setDisplayCoins] = useState(coins);
  const [glowActive, setGlowActive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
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

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const runMenuAction = (action?: () => void) => {
    setMenuOpen(false);
    if (action) {
      action();
    }
  };

  const drawerContent =
    menuOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[90] flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="DramaWin menu"
          >
            {/* Backdrop */}
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-pointer transition-opacity"
            />

            {/* Slide-Out Dark Drawer Panel */}
            <aside className="relative z-10 w-[82vw] max-w-[320px] h-full bg-[#0C0C11] border-l border-white/10 shadow-[-16px_0_48px_rgba(0,0,0,0.85)] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
              {/* Drawer Header */}
              <div className="px-4 py-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-300/20 via-amber-500/20 to-amber-700/25 border border-amber-400/40 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold tracking-tight text-white truncate">
                      {BRAND_NAME}
                    </p>
                    <p className="text-[11px] font-mono-num font-bold text-amber-300 truncate">
                      {displayCoins.toLocaleString()} Coins
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close menu drawer"
                  className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-zinc-200 cursor-pointer shrink-0 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Navigation Items */}
              <nav aria-label="Menu drawer links" className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5">
                <button
                  type="button"
                  onClick={() => runMenuAction(onOpenAiAssistant)}
                  className="w-full px-3 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-cyan-400/25 flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600/30 via-purple-600/30 to-cyan-500/30 border border-cyan-400/45 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-cyan-300" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">AI Assistant</p>
                      <p className="text-[11px] text-zinc-400 truncate">VIP Support</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-cyan-300 shrink-0 transition" />
                </button>

                <button
                  type="button"
                  onClick={() => runMenuAction(onOpenSpinWheel)}
                  className="w-full px-3 py-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] hover:border-amber-400/35 flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FFF3B0]/15 via-amber-500/20 to-amber-700/25 border border-amber-400/45 flex items-center justify-center shrink-0">
                      <svg viewBox="0 0 36 36" className="w-5 h-5" aria-hidden="true">
                        <circle cx="18" cy="18" r="16" fill="#181307" stroke="#FFF3B0" strokeWidth="1.5" />
                        <path d="M18 18 L18 3 A15 15 0 0 1 31 10.5 Z" fill="#FBBF24" />
                        <path d="M18 18 L31 10.5 A15 15 0 0 1 31 25.5 Z" fill="#EC4899" />
                        <path d="M18 18 L31 25.5 A15 15 0 0 1 18 33 Z" fill="#F59E0B" />
                        <path d="M18 18 L18 33 A15 15 0 0 1 5 25.5 Z" fill="#8B5CF6" />
                        <path d="M18 18 L5 25.5 A15 15 0 0 1 5 10.5 Z" fill="#10B981" />
                        <path d="M18 18 L5 10.5 A15 15 0 0 1 18 3 Z" fill="#FDE68A" />
                        <circle cx="18" cy="18" r="4.5" fill="#FFFDF0" stroke="#181307" strokeWidth="1.5" />
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">Daily Spin Wheel</p>
                      <p className="text-[11px] text-zinc-400 truncate">Win bonus coins daily</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-amber-300 shrink-0 transition" />
                </button>

                <button
                  type="button"
                  onClick={() => runMenuAction(onOpenGiftVault)}
                  className="w-full px-3 py-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] hover:border-amber-400/35 flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-400/25 via-amber-500/25 to-orange-600/25 border border-amber-300/45 flex items-center justify-center shrink-0">
                      <Gift className="w-4 h-4 text-amber-300" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-white truncate">Free Mystery Vault</p>
                        <span className="px-1.5 py-[1px] rounded-full bg-amber-400/20 border border-amber-300/40 text-[9px] font-black text-amber-200 shrink-0">
                          FREE
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 truncate">Open glowing gift boxes</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-amber-300 shrink-0 transition" />
                </button>

                <button
                  type="button"
                  onClick={() => runMenuAction(onOpenWatchPartyLobby)}
                  className="w-full px-3 py-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] hover:border-violet-400/40 flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600/30 via-fuchsia-600/25 to-indigo-600/30 border border-violet-400/45 flex items-center justify-center shrink-0">
                      <Tv className="w-4 h-4 text-violet-300" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">Watch Party Lobby</p>
                      <p className="text-[11px] text-zinc-400 truncate">Join or host live sync rooms</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-violet-300 shrink-0 transition" />
                </button>

                <div className="my-2 border-t border-white/[0.07]" />

                <button
                  type="button"
                  onClick={() => runMenuAction(onOpenHowItWorks)}
                  className="w-full px-3 py-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.07] border border-white/[0.06] flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-indigo-950/70 border border-indigo-400/35 flex items-center justify-center shrink-0">
                      <HelpCircle className="w-4 h-4 text-indigo-300" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-100 truncate">
                        How It Works / VIP Rules
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">Coins, rooms &amp; tour guide</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-indigo-300 shrink-0 transition" />
                </button>

                <button
                  type="button"
                  onClick={() => runMenuAction(onOpenTermsSafety)}
                  className="w-full px-3 py-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.07] border border-white/[0.06] flex items-center justify-between gap-3 text-left transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-emerald-950/55 border border-emerald-400/30 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-100 truncate">
                        Terms &amp; Safety
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">Privacy &amp; disclosures</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-emerald-300 shrink-0 transition" />
                </button>
              </nav>

              {/* Drawer Footer */}
              <div className="px-4 py-3 border-t border-white/[0.07] text-[11px] text-zinc-500 flex items-center justify-between">
                <span>{BRAND_NAME}</span>
                <span>Virtual Entertainment</span>
              </div>
            </aside>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <header className="sticky top-0 z-30 w-full max-w-[100vw] bg-[#09090b]/92 backdrop-blur-xl border-b border-white/[0.08] pt-3 pb-2">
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

          {/* Top-Right: Mute/Unmute Sound Icon + 3-Line Menu Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={!muted}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.09] flex items-center justify-center text-zinc-300 hover:text-white hover:border-white/20 transition-colors shrink-0 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-zinc-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-300" />
              )}
            </button>

            <button
              type="button"
              data-tour-id="tour-menu-button"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              aria-label="Open menu"
              title="Menu"
              className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-zinc-100 hover:text-amber-200 hover:border-amber-400/45 transition-colors shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>
      {drawerContent}
    </>
  );
};
