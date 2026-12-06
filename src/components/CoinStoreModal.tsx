import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Loader2,
  Mail,
  Sparkles,
  X,
} from 'lucide-react';
import { PAYSTACK_COIN_PACKS, PAYSTACK_PUBLIC_KEY } from '../constants';
import { PaystackCoinPack } from '../types';

interface PaystackSetupOptions {
  key: string;
  email: string;
  amount: number;
  currency: string;
  ref?: string;
  metadata?: Record<string, unknown>;
  callback?: (response: { reference?: string; trxref?: string; status?: string }) => void;
  onClose?: () => void;
}

declare global {
  interface Window {
    PaystackPop?: {
      setup: (options: PaystackSetupOptions) => {
        openIframe: () => void;
      };
    };
  }
}

interface CoinStoreModalProps {
  open: boolean;
  currentCoins: number;
  playerUid: string;
  trackingId: string;
  defaultEmail?: string;
  onPurchaseSuccess: (pack: PaystackCoinPack, reference: string) => Promise<void> | void;
  onClose: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function playSparkleChimeFX() {
  try {
    const AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();

    const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98]; // C5, E5, G5, C6, E6, G6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.05);

      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.05);
      gain.gain.linearRampToValueAtTime(0.14, ctx.currentTime + idx * 0.05 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.05 + 0.38);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(ctx.currentTime + idx * 0.05);
      osc.stop(ctx.currentTime + idx * 0.05 + 0.42);
    });
  } catch {
    // Ignore audio restrictions
  }
}

export function playJackpotFanfareFX() {
  try {
    const AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();

    const chord = [261.63, 392.00, 523.25, 659.25, 783.99, 1046.50];
    const now = ctx.currentTime;

    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);

      gain.gain.setValueAtTime(0.001, now + i * 0.07);
      gain.gain.linearRampToValueAtTime(0.2, now + i * 0.07 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.07 + 0.9);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.95);
    });
  } catch {
    // Ignore audio restrictions
  }
}

function buildFallbackEmail(uid: string, defaultEmail?: string): string {
  const cleanDefault = (defaultEmail || '').trim();
  if (EMAIL_PATTERN.test(cleanDefault)) {
    return cleanDefault;
  }
  const cleanUid =
    (uid || 'guest')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 32) || 'guest';
  return `${cleanUid}@watchdramawin.xyz`;
}

function ensurePaystackInlineLoaded(): Promise<NonNullable<Window['PaystackPop']>> {
  if (typeof window !== 'undefined' && window.PaystackPop) {
    return Promise.resolve(window.PaystackPop);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="js.paystack.co/v1/inline.js"]'
    );
    const timeoutId = window.setTimeout(() => {
      reject(new Error('Paystack checkout timed out. Please check your connection and retry.'));
    }, 10000);

    const handleReady = () => {
      if (window.PaystackPop) {
        window.clearTimeout(timeoutId);
        resolve(window.PaystackPop);
      } else {
        window.clearTimeout(timeoutId);
        reject(new Error('Paystack checkout could not initialize in this browser.'));
      }
    };

    if (existing) {
      if (window.PaystackPop) {
        window.clearTimeout(timeoutId);
        resolve(window.PaystackPop);
        return;
      }
      existing.addEventListener('load', handleReady, { once: true });
      existing.addEventListener(
        'error',
        () => {
          window.clearTimeout(timeoutId);
          reject(new Error('Failed to load Paystack checkout script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v1/inline.js';
    script.async = true;
    script.onload = handleReady;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      reject(new Error('Failed to load Paystack checkout script.'));
    };
    document.head.appendChild(script);
  });
}

function PackGameIcon({ packId }: { packId: string }) {
  if (packId === 'starter_r20') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_8px_rgba(0,0,0,0.4)]" aria-hidden="true">
        <ellipse cx="32" cy="41" rx="18" ry="6" fill="#B45309" stroke="#FEF08A" strokeWidth="1.5" />
        <path d="M14 35v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#D97706" />
        <ellipse cx="32" cy="35" rx="18" ry="6" fill="#FBBF24" stroke="#FEF9C3" strokeWidth="1.5" />
        <path d="M14 27v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#D97706" />
        <ellipse cx="32" cy="27" rx="18" ry="6" fill="#FCD34D" stroke="#FEF9C3" strokeWidth="1.5" />
        <path d="M14 19v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#EAB308" />
        <ellipse cx="32" cy="19" rx="18" ry="6" fill="#FDE047" stroke="#FFFFFF" strokeWidth="1.5" />
        <text x="32" y="22" textAnchor="middle" fontSize="9" fontWeight="900" fill="#92400E">
          $
        </text>
      </svg>
    );
  }

  if (packId === 'binge_r40') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_8px_rgba(0,0,0,0.4)]" aria-hidden="true">
        <ellipse cx="22" cy="40" rx="14" ry="5" fill="#B45309" />
        <ellipse cx="22" cy="35" rx="14" ry="5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.4" />
        <ellipse cx="22" cy="29" rx="14" ry="5" fill="#FBBF24" stroke="#FEF9C3" strokeWidth="1.4" />
        <ellipse cx="22" cy="23" rx="14" ry="5" fill="#FDE047" stroke="#FFFFFF" strokeWidth="1.4" />
        <ellipse cx="42" cy="42" rx="14" ry="5" fill="#B45309" />
        <ellipse cx="42" cy="36" rx="14" ry="5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.4" />
        <ellipse cx="42" cy="30" rx="14" ry="5" fill="#FBBF24" stroke="#FEF9C3" strokeWidth="1.4" />
        <ellipse cx="42" cy="24" rx="14" ry="5" fill="#FDE047" stroke="#FFFFFF" strokeWidth="1.4" />
        <circle cx="32" cy="14" r="7" fill="#FACC15" stroke="#FFFBEB" strokeWidth="1.5" />
        <text x="32" y="17" textAnchor="middle" fontSize="9" fontWeight="900" fill="#78350F">
          $
        </text>
      </svg>
    );
  }

  if (packId === 'vip_party_r75') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)]" aria-hidden="true">
        <path d="M12 22c0-7 9-12 20-12s20 5 20 12H12z" fill="#78350F" stroke="#FDE047" strokeWidth="2" />
        <rect x="11" y="22" width="42" height="23" rx="4" fill="#92400E" stroke="#FDE047" strokeWidth="2" />
        <rect x="11" y="21" width="42" height="5" fill="#FBBF24" />
        <circle cx="24" cy="19" r="4.5" fill="#FDE047" stroke="#FFFBEB" strokeWidth="1.2" />
        <circle cx="32" cy="17" r="5" fill="#FACC15" stroke="#FFFFFF" strokeWidth="1.2" />
        <circle cx="40" cy="19" r="4.5" fill="#FDE047" stroke="#FFFBEB" strokeWidth="1.2" />
        <rect x="28" y="24" width="8" height="9" rx="2" fill="#FEF08A" stroke="#B45309" strokeWidth="1.5" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_10px_rgba(0,0,0,0.35)]" aria-hidden="true">
      <rect x="10" y="10" width="44" height="34" rx="6" fill="#1E293B" stroke="#FEF9C3" strokeWidth="2.5" />
      <rect x="15" y="15" width="34" height="24" rx="3" fill="#0F172A" stroke="#FBBF24" strokeWidth="1.5" />
      <circle cx="24" cy="33" r="5.5" fill="#FDE047" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="32" cy="30" r="6" fill="#FACC15" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="40" cy="33" r="5.5" fill="#FDE047" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="28" cy="24" r="5" fill="#FBBF24" stroke="#FEF9C3" strokeWidth="1.2" />
      <circle cx="37" cy="24" r="5" fill="#FBBF24" stroke="#FEF9C3" strokeWidth="1.2" />
      <path d="M46 21l6-3v18l-6-3z" fill="#FBBF24" stroke="#FEF08A" strokeWidth="1.5" />
    </svg>
  );
}

interface PackCardTheme {
  headerBg: string;
  headerText: string;
  cardBg: string;
  btnClass: string;
}

function getPackCardTheme(pack: PaystackCoinPack): PackCardTheme {
  if (pack.id === 'starter_r20') {
    return {
      headerBg:
        'bg-gradient-to-r from-[#7E22CE] via-[#9333EA] to-[#6B21A8] border-b border-[#FBBF24]/80 text-white',
      headerText: 'STARTER',
      cardBg:
        'bg-[radial-gradient(circle_at_50%_35%,#3B82F6_0%,#1D4ED8_55%,#1E3A8A_100%)]',
      btnClass:
        'bg-gradient-to-b from-[#34D399] via-[#10B981] to-[#047857] border-2 border-[#A7F3D0] text-white shadow-[0_3px_0_#064E3B]',
    };
  }
  if (pack.id === 'binge_r40') {
    return {
      headerBg:
        'bg-gradient-to-r from-[#F59E0B] via-[#FACC15] to-[#D97706] border-b border-yellow-100/85 text-[#1C1102]',
      headerText: '+20% BONUS',
      cardBg:
        'bg-[radial-gradient(circle_at_50%_35%,#8B5CF6_0%,#6D28D9_55%,#4C1D95_100%)]',
      btnClass:
        'bg-gradient-to-b from-[#34D399] via-[#10B981] to-[#047857] border-2 border-[#A7F3D0] text-white shadow-[0_3px_0_#064E3B]',
    };
  }
  if (pack.id === 'vip_party_r75') {
    return {
      headerBg:
        'bg-gradient-to-r from-[#06B6D4] via-[#22D3EE] to-[#0891B2] border-b border-cyan-100/85 text-[#042F2E]',
      headerText: 'BEST VALUE',
      cardBg:
        'bg-[radial-gradient(circle_at_50%_35%,#F472B6_0%,#DB2777_55%,#831843_100%)]',
      btnClass:
        'bg-gradient-to-b from-[#34D399] via-[#10B981] to-[#047857] border-2 border-[#A7F3D0] text-white shadow-[0_3px_0_#064E3B]',
    };
  }
  return {
    headerBg:
      'bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#B91C1C] border-b border-yellow-200/85 text-white',
    headerText: '2X SOVEREIGN',
    cardBg:
      'bg-[radial-gradient(circle_at_50%_35%,#FDE047_0%,#F59E0B_58%,#B45309_100%)]',
    btnClass:
      'bg-gradient-to-b from-[#2563EB] via-[#1D4ED8] to-[#1E3A8A] border-2 border-[#FEF08A] text-white shadow-[0_3px_0_#0A194E]',
  };
}

export const CoinStoreModal: React.FC<CoinStoreModalProps> = ({
  open,
  currentCoins,
  playerUid,
  trackingId,
  defaultEmail,
  onPurchaseSuccess,
  onClose,
}) => {
  const [emailInput, setEmailInput] = useState(() =>
    EMAIL_PATTERN.test((defaultEmail || '').trim()) ? (defaultEmail || '').trim() : ''
  );
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<{
    packName: string;
    coins: number;
    reference: string;
  } | null>(null);

  const creditedRefsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setActivePackId(null);
      setSuccessNotice(null);
      return;
    }
    playSparkleChimeFX();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activePackId) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, activePackId, onClose]);

  if (!open) return null;

  const handleBuyPack = async (pack: PaystackCoinPack) => {
    if (activePackId) return;
    setErrorMsg(null);
    setSuccessNotice(null);

    const trimmedEmail = emailInput.trim();
    if (trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address or leave it blank.');
      return;
    }

    const resolvedEmail = trimmedEmail || buildFallbackEmail(playerUid, defaultEmail);
    const txRef = `dw_${pack.id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    setActivePackId(pack.id);
    try {
      const PaystackPop = await ensurePaystackInlineLoaded();
      const handler = PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: resolvedEmail,
        amount: pack.amountKobo,
        currency: 'ZAR',
        ref: txRef,
        metadata: {
          custom_fields: [
            {
              display_name: 'Coin Pack',
              variable_name: 'coin_pack',
              value: `${pack.name} (${pack.coins.toLocaleString()} Coins)`,
            },
            {
              display_name: 'Player ID',
              variable_name: 'player_uid',
              value: playerUid,
            },
            {
              display_name: 'Tracking ID',
              variable_name: 'tracking_id',
              value: trackingId || playerUid,
            },
          ],
        },
        callback: (response) => {
          const finalRef = (response?.reference || response?.trxref || txRef).trim();
          if (creditedRefsRef.current.has(finalRef)) {
            setActivePackId(null);
            return;
          }
          creditedRefsRef.current.add(finalRef);

          void Promise.resolve(onPurchaseSuccess(pack, finalRef))
            .then(() => {
              playJackpotFanfareFX();
              setSuccessNotice({
                packName: pack.name,
                coins: pack.coins,
                reference: finalRef,
              });
            })
            .catch((err) => {
              creditedRefsRef.current.delete(finalRef);
              setErrorMsg(
                err instanceof Error
                  ? err.message
                  : 'Payment completed, but wallet credit failed. Contact VIP Support with reference ' +
                      finalRef
              );
            })
            .finally(() => {
              setActivePackId(null);
            });
        },
        onClose: () => {
          setActivePackId(null);
        },
      });

      handler.openIframe();
    } catch (err) {
      setActivePackId(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not open Paystack checkout right now. Please retry.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coin-store-heading"
      onClick={() => {
        if (!activePackId) onClose();
      }}
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-center justify-center p-3 overflow-hidden"
    >
      {/* Falling Gold, Purple, Cyan & Pink Confetti Particles + Sparkling Gold Dust */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        {Array.from({ length: 24 }).map((_, i) => {
          const leftPct = (i * 4.2) % 100;
          const animDelay = (i * 0.12) % 2.2;
          const animDuration = 1.8 + (i % 5) * 0.35;
          const colors = ['bg-amber-300', 'bg-yellow-400', 'bg-fuchsia-400', 'bg-cyan-300', 'bg-purple-400', 'bg-emerald-300'];
          const colorClass = colors[i % colors.length];
          const isSparkle = i % 3 === 0;

          return (
            <span
              key={`confetti-${i}`}
              className={`absolute top-[-20px] ${
                isSparkle ? 'w-2 h-2 rounded-full shadow-[0_0_8px_#FDE047]' : 'w-2.5 h-3.5 rounded-sm'
              } ${colorClass} opacity-90 animate-fall`}
              style={{
                left: `${leftPct}%`,
                animationDelay: `${animDelay}s`,
                animationDuration: `${animDuration}s`,
                animationIterationCount: 'infinite',
                animationTimingFunction: 'linear',
              }}
            />
          );
        })}
      </div>

      {/* Compact Centered Floating Classic Mobile Game Board Popup */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="coin-store-pop-in relative w-[86%] max-w-[325px] rounded-[24px] border-[3px] border-[#FACC15] bg-[radial-gradient(circle_at_50%_18%,#1D4ED8_0%,#0A194E_78%)] px-2.5 pt-7 pb-2.5 shadow-[0_0_50px_rgba(250,204,21,0.55),0_22px_56px_rgba(0,0,0,0.9),inset_0_2px_0_rgba(255,255,255,0.32)] space-y-2 z-10"
      >
        {/* Rotating Golden Light-Ray Sunburst Glow Behind Ribbon Header */}
        <div
          aria-hidden="true"
          className="coin-store-sunburst pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full bg-[conic-gradient(from_0deg_at_50%_50%,rgba(250,204,21,0.35)_0deg,transparent_45deg,rgba(253,224,71,0.45)_90deg,transparent_135deg,rgba(250,204,21,0.35)_180deg,transparent_225deg,rgba(253,224,71,0.45)_270deg,transparent_315deg)] blur-xl opacity-80"
        />

        {/* 3D Crimson-and-Gold Ribbon Banner */}
        <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center">
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="w-3 h-5 -mr-1.5 rounded-l-md bg-[#7F1D1D] border-y border-l border-[#FACC15]/80 translate-y-1 shadow-md"
            />
            <div className="relative z-10 px-5 py-1.5 rounded-full bg-gradient-to-b from-[#EF4444] via-[#DC2626] to-[#991B1B] border-2 border-[#FDE047] shadow-[0_5px_0_#7F1D1D,0_8px_18px_rgba(0,0,0,0.6)] ring-1 ring-inset ring-white/35">
              <h2
                id="coin-store-heading"
                className="text-sm font-display font-black uppercase tracking-wider text-[#FEF9C3] drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)] whitespace-nowrap"
              >
                COIN STORE
              </h2>
            </div>
            <span
              aria-hidden="true"
              className="w-3 h-5 -ml-1.5 rounded-r-md bg-[#7F1D1D] border-y border-r border-[#FACC15]/80 translate-y-1 shadow-md"
            />
          </div>
        </div>

        {/* Prominent Glossy Red & White Close Button */}
        <button
          type="button"
          disabled={Boolean(activePackId)}
          onClick={onClose}
          aria-label="Close Coin Store"
          className="absolute -top-3.5 -right-3 z-30 w-9 h-9 rounded-full bg-gradient-to-b from-[#FF5B5B] via-[#DC2626] to-[#991B1B] border-[2.5px] border-white text-white hover:brightness-110 active:scale-95 flex items-center justify-center shadow-[0_4px_0_#7F1D1D,0_8px_16px_rgba(0,0,0,0.65)] ring-1 ring-inset ring-white/40 transition cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4 stroke-[3.2]" />
        </button>

        {/* Compact Wallet Balance + Slim Optional Email Input */}
        <div className="grid grid-cols-12 gap-1.5 items-center pt-0.5">
          <div className="col-span-5 rounded-xl bg-[#061034]/90 border border-[#FACC15]/55 px-2 py-1 flex items-center gap-1.5 min-w-0 shadow-inner">
            <Coins className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
            <div className="min-w-0 leading-tight">
              <span className="block text-[8px] font-extrabold uppercase tracking-wider text-blue-200/80">
                Balance
              </span>
              <span className="block font-mono-num text-[11px] font-black text-[#FEF08A] truncate tabular-nums">
                {currentCoins.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="col-span-7 rounded-xl bg-[#061034]/90 border border-blue-300/35 px-2 py-1 flex items-center gap-1.5 focus-within:border-[#FACC15] transition-colors min-w-0 shadow-inner">
            <Mail className="w-3 h-3 text-blue-200/80 shrink-0" />
            <div className="flex-1 min-w-0 leading-tight">
              <label
                htmlFor="coinstore-email"
                className="block text-[8px] font-extrabold uppercase tracking-wider text-blue-200/80"
              >
                Receipt Email (Opt.)
              </label>
              <input
                id="coinstore-email"
                type="email"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="you@example.com"
                className="w-full bg-transparent text-[10px] font-medium text-white placeholder:text-blue-200/45 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Jackpot Celebration Banner on Successful Purchase */}
        {successNotice && (
          <div
            role="status"
            className="rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 border-2 border-yellow-100 px-3 py-2 flex items-center gap-2 text-zinc-950 shadow-[0_0_24px_rgba(251,191,36,0.8)] animate-bounce"
          >
            <Sparkles className="w-4 h-4 text-zinc-950 shrink-0" />
            <span className="text-[11px] font-black tracking-tight truncate">
              🎉 JACKPOT! +{successNotice.coins.toLocaleString()} Coins Credited!
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-rose-600/95 border border-rose-200 px-2.5 py-1.5 text-[10px] font-bold text-white"
          >
            {errorMsg}
          </div>
        )}

        {/* 2x2 Glossy Game Card Grid with Shimmer Sweep */}
        <div className="grid grid-cols-2 gap-2">
          {PAYSTACK_COIN_PACKS.map((pack) => {
            const isBuying = activePackId === pack.id;
            const theme = getPackCardTheme(pack);

            return (
              <article
                key={pack.id}
                className={`relative rounded-2xl border-2 border-[#FBBF24] overflow-hidden flex flex-col justify-between text-center shadow-[0_5px_0_rgba(0,0,0,0.55),0_8px_18px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/30 ${theme.cardBg}`}
              >
                {/* Subtle Glossy Light Shimmer Sweep */}
                <div
                  aria-hidden="true"
                  className="coin-card-shimmer pointer-events-none absolute inset-0 z-0 w-full h-full bg-gradient-to-r from-transparent via-white/30 to-transparent"
                />

                {/* Colored Top Label Header Strip */}
                <div
                  className={`relative z-10 w-full py-1 px-1.5 text-[9px] font-black uppercase tracking-wider leading-none shadow-sm ${theme.headerBg}`}
                >
                  {theme.headerText}
                </div>

                {/* Glossy Card Body */}
                <div className="relative p-2 flex flex-col items-center justify-between gap-1 flex-1 z-10">
                  {/* Subtle Top Sheen */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1 top-1 h-8 rounded-t-xl bg-gradient-to-b from-white/25 to-transparent"
                  />

                  {/* Custom Game Vector Art */}
                  <div className="relative z-10 py-0.5 flex items-center justify-center">
                    <PackGameIcon packId={pack.id} />
                  </div>

                  {/* Bold Drop-Shadowed Coin Text */}
                  <div className="relative z-10 leading-none">
                    <span className="block font-mono-num text-[15px] font-black text-white tabular-nums drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]">
                      {pack.coins.toLocaleString()} Coins
                    </span>
                  </div>

                  {/* Glossy Tactile Price CTA Button */}
                  <button
                    type="button"
                    disabled={Boolean(activePackId)}
                    onClick={() => void handleBuyPack(pack)}
                    className={`relative z-10 mt-0.5 w-full min-h-[34px] px-2.5 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1 active:translate-y-0.5 transition cursor-pointer disabled:opacity-60 ring-1 ring-inset ring-white/35 ${theme.btnClass}`}
                  >
                    {isBuying ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Opening...</span>
                      </>
                    ) : (
                      <span className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]">
                        R{pack.priceZar}
                      </span>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {/* Crisp International Payment Notice */}
        <p className="pt-0.5 text-center text-[9.5px] font-semibold leading-snug text-blue-100/90">
          🌍 SA &amp; International Cards Accepted (Visa / Mastercard • Auto-converts from ZAR)
        </p>
      </div>
    </div>
  );
};
