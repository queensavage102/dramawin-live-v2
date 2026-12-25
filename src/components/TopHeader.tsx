import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clapperboard,
  Coins,
  Gamepad2,
  Gift,
  HelpCircle,
  MoreVertical,
  ScrollText,
  Settings,
  Shield,
  Smartphone,
  Trophy,
  Tv,
  Users,
  Zap,
} from 'lucide-react';

interface TopHeaderProps {
  coins: number;
  hidden?: boolean;
  onOpenGiftVault: () => void;
  onOpenCoinStore?: () => void;
  onOpenLeaderboard?: () => void;
  onOpenBoost?: () => void;
  onOpenArcadeGames?: () => void;
  onOpenInviteShare?: () => void;
  onOpenSpinWheel?: () => void;
  onOpenWatchPartyLobby?: () => void;
  onOpenCreatorPortal?: () => void;
  onOpenTermsPrivacy?: () => void;
  onOpenHowItWorks?: () => void;
  onOpenInstallApp?: () => void;
  isAppInstalled?: boolean;
  onOpenSettings?: () => void;
  onOpenAdmin?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  coins,
  hidden = false,
  onOpenGiftVault,
  onOpenCoinStore,
  onOpenLeaderboard,
  onOpenBoost,
  onOpenArcadeGames,
  onOpenInviteShare,
  onOpenSpinWheel,
  onOpenWatchPartyLobby,
  onOpenCreatorPortal,
  onOpenTermsPrivacy,
  onOpenHowItWorks,
  onOpenInstallApp,
  isAppInstalled = false,
  onOpenSettings,
  onOpenAdmin,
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
            ? 'bg-[#2E0D17] border-[#E11D48] text-white'
            : 'bg-[#240A12]/80 hover:bg-[#2E0D17] border-[#5C1D2E]/50 text-white hover:border-[#E11D48]/60'
        }`}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Quick options"
          className="absolute top-full right-0 mt-1.5 w-72 max-h-[82vh] overflow-y-auto rounded-2xl bg-[#240A12]/98 backdrop-blur-xl border border-[#5C1D2E]/50 shadow-2xl shadow-black/80 py-1.5 z-50 origin-top-right"
        >
          {/* Top Item: Coin Store (+ STORE) with Live Balance */}
          {onOpenCoinStore && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => runMenuAction(onOpenCoinStore)}
                className="w-full px-3.5 py-2 text-left hover:bg-[#2E0D17] flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#E11D48] to-[#BE123C] flex items-center justify-center text-white shrink-0">
                    <Coins className="w-3 h-3 stroke-[2.4]" />
                  </span>
                  <span className="text-[13px] font-bold text-[#FDA4AF] truncate">
                    Coin Store
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-num text-[11px] font-extrabold text-white">
                    {displayCoins.toLocaleString()}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#E11D48] text-[8.5px] leading-none font-black tracking-wider text-white">
                    + STORE
                  </span>
                </span>
              </button>
              <div className="my-1 border-t border-[#5C1D2E]/40" />
            </>
          )}

          {onOpenLeaderboard && (
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onOpenLeaderboard)}
              className="w-full px-3.5 py-1.5 text-left text-[13px] font-semibold text-white hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <Trophy className="w-4 h-4 text-[#FF6B00] shrink-0" />
              <span className="truncate">🏆 Leaderboard</span>
            </button>
          )}

          {onOpenBoost && (
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onOpenBoost)}
              className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <Zap className="w-4 h-4 text-[#FDA4AF] shrink-0" />
              <span className="truncate">Boost &amp; Earn</span>
            </button>
          )}

          {onOpenArcadeGames && (
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onOpenArcadeGames)}
              className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <Gamepad2 className="w-4 h-4 text-[#FDA4AF] shrink-0" />
              <span className="truncate">🎮 Arcade Games</span>
            </button>
          )}

          {onOpenInviteShare && (
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onOpenInviteShare)}
              className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#FF6B00] shrink-0" />
              <span className="truncate">🤝 Invite &amp; Share</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => runMenuAction(onOpenWatchPartyLobby)}
            className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <Tv className="w-4 h-4 text-[#FF6B00] shrink-0" />
            <span className="truncate">Watch Party Lobby</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => runMenuAction(onOpenSpinWheel)}
            className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 36 36" className="w-4 h-4 shrink-0" aria-hidden="true">
              <circle cx="18" cy="18" r="16" fill="#2E0D17" stroke="#E11D48" strokeWidth="1.5" />
              <path d="M18 18 L18 3 A15 15 0 0 1 31 10.5 Z" fill="#E11D48" />
              <path d="M18 18 L31 10.5 A15 15 0 0 1 31 25.5 Z" fill="#2E0D17" />
              <path d="M18 18 L31 25.5 A15 15 0 0 1 18 33 Z" fill="#FF6B00" />
              <path d="M18 18 L18 33 A15 15 0 0 1 5 25.5 Z" fill="#E11D48" />
              <path d="M18 18 L5 25.5 A15 15 0 0 1 5 10.5 Z" fill="#2E0D17" />
              <path d="M18 18 L5 10.5 A15 15 0 0 1 18 3 Z" fill="#FF6B00" />
              <circle cx="18" cy="18" r="4.5" fill="#E11D48" stroke="#FFFFFF" strokeWidth="1.5" />
            </svg>
            <span className="truncate">Daily Spin Wheel</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => runMenuAction(onOpenGiftVault)}
            className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <Gift className="w-4 h-4 text-[#FDA4AF] shrink-0" />
            <span className="truncate">Free Mystery Vault</span>
          </button>

          {onOpenCreatorPortal && (
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onOpenCreatorPortal)}
              className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-100 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <Clapperboard className="w-4 h-4 text-[#FDA4AF] shrink-0" />
              <span className="truncate">🎬 Creator Portal</span>
            </button>
          )}

          <div className="my-1 border-t border-[#5C1D2E]/40" />

          <button
            type="button"
            role="menuitem"
            onClick={() => runMenuAction(onOpenHowItWorks)}
            className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-200 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-rose-300 shrink-0" />
            <span className="truncate">How It Works</span>
          </button>

          {onOpenTermsPrivacy && (
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onOpenTermsPrivacy)}
              className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-200 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <ScrollText className="w-4 h-4 text-rose-300 shrink-0" />
              <span className="truncate">📜 Terms &amp; Privacy</span>
            </button>
          )}

          {onOpenInstallApp && (
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onOpenInstallApp)}
              className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium hover:bg-[#2E0D17] flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                {isAppInstalled ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Smartphone className="w-4 h-4 text-[#FDA4AF] shrink-0" />
                )}
                <span className={`truncate ${isAppInstalled ? 'text-emerald-300' : 'text-zinc-100'}`}>
                  {isAppInstalled ? 'App Installed' : '📲 Install App'}
                </span>
              </span>
              {isAppInstalled && (
                <span className="text-[10px] font-bold text-emerald-400 shrink-0">✓</span>
              )}
            </button>
          )}

          {onOpenAdmin && (
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onOpenAdmin)}
              className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-rose-300 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <Shield className="w-4 h-4 text-[#E11D48] shrink-0" />
              <span className="truncate">🛡️ Admin Portal</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => runMenuAction(onOpenSettings)}
            className="w-full px-3.5 py-1.5 text-left text-[13px] font-medium text-zinc-200 hover:bg-[#2E0D17] flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4 text-zinc-300 shrink-0" />
            <span className="truncate">Settings</span>
          </button>
        </div>
      )}
    </div>
  );
};
