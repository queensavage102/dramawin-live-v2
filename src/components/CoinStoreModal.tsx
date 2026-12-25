import React, { useEffect, useRef, useState } from 'react';
import {
  Coins,
  ExternalLink,
  Loader2,
  Mail,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { COIN_PACKS, PUBLIC_APP_SHARE_ORIGIN } from '../constants';
import { CoinPack } from '../types';
import {
  PayPalButtonsInstance,
  buildPayPalDirectCheckoutUrl,
  ensurePayPalButtonsSdkLoaded,
  isInsideCrossOriginIframe,
  resetPayPalSdk,
} from '../utils/paymentSdks';

interface CoinStoreModalProps {
  open: boolean;
  currentCoins: number;
  playerUid: string;
  trackingId: string;
  defaultEmail?: string;
  onPurchaseSuccess: (pack: CoinPack, reference: string) => Promise<void> | void;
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

function formatPayPalError(raw: unknown): string {
  if (raw instanceof Error && raw.message.trim()) {
    return raw.message.trim();
  }
  if (typeof raw === 'object' && raw) {
    const msg = (raw as { message?: string }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
    try {
      return JSON.stringify(raw);
    } catch {
      return 'Unknown PayPal SDK error.';
    }
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim();
  }
  return 'Unable to initialize PayPal JS SDK. Check VITE_PAYPAL_CLIENT_ID and network access.';
}

function PackGameIcon({ packId }: { packId: string }) {
  if (packId === 'starter_r20') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_10px_rgba(253,164,175,0.28)]" aria-hidden="true">
        <ellipse cx="32" cy="41" rx="18" ry="6" fill="#C2410C" stroke="#FECDD3" strokeWidth="1.4" />
        <path d="M14 35v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#BE123C" />
        <ellipse cx="32" cy="35" rx="18" ry="6" fill="#E11D48" stroke="#FFE4E6" strokeWidth="1.4" />
        <path d="M14 27v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#BE123C" />
        <ellipse cx="32" cy="27" rx="18" ry="6" fill="#FDA4AF" stroke="#CFFAFE" strokeWidth="1.4" />
        <path d="M14 19v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#E11D48" />
        <ellipse cx="32" cy="19" rx="18" ry="6" fill="#FECDD3" stroke="#ECFEFF" strokeWidth="1.5" />
        <text x="32" y="22" textAnchor="middle" fontSize="9" fontWeight="900" fill="#083344">
          $
        </text>
      </svg>
    );
  }

  if (packId === 'binge_r40') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_10px_rgba(225,29,72,0.32)]" aria-hidden="true">
        <ellipse cx="22" cy="40" rx="14" ry="5" fill="#C2410C" />
        <ellipse cx="22" cy="35" rx="14" ry="5" fill="#E11D48" stroke="#FDA4AF" strokeWidth="1.4" />
        <ellipse cx="22" cy="29" rx="14" ry="5" fill="#E11D48" stroke="#FECDD3" strokeWidth="1.4" />
        <ellipse cx="22" cy="23" rx="14" ry="5" fill="#FDA4AF" stroke="#F5F3FF" strokeWidth="1.4" />
        <ellipse cx="42" cy="42" rx="14" ry="5" fill="#C2410C" />
        <ellipse cx="42" cy="36" rx="14" ry="5" fill="#BE123C" stroke="#FFE4E6" strokeWidth="1.4" />
        <ellipse cx="42" cy="30" rx="14" ry="5" fill="#E11D48" stroke="#CFFAFE" strokeWidth="1.4" />
        <ellipse cx="42" cy="24" rx="14" ry="5" fill="#FDA4AF" stroke="#ECFEFF" strokeWidth="1.4" />
        <circle cx="32" cy="14" r="7" fill="#FDA4AF" stroke="#ECFEFF" strokeWidth="1.5" />
        <text x="32" y="17" textAnchor="middle" fontSize="9" fontWeight="900" fill="#083344">
          $
        </text>
      </svg>
    );
  }

  if (packId === 'vip_party_r75') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_12px_rgba(217,70,239,0.4)]" aria-hidden="true">
        <path d="M12 22c0-7 9-12 20-12s20 5 20 12H12z" fill="#9D174D" stroke="#E879F9" strokeWidth="2" />
        <rect x="11" y="22" width="42" height="23" rx="4" fill="#3B0764" stroke="#C084FC" strokeWidth="2" />
        <rect x="11" y="21" width="42" height="5" fill="#A855F7" />
        <circle cx="24" cy="19" r="4.5" fill="#FDA4AF" stroke="#ECFEFF" strokeWidth="1.2" />
        <circle cx="32" cy="17" r="5" fill="#F472B6" stroke="#FDF2F8" strokeWidth="1.2" />
        <circle cx="40" cy="19" r="4.5" fill="#FDA4AF" stroke="#ECFEFF" strokeWidth="1.2" />
        <rect x="28" y="24" width="8" height="9" rx="2" fill="#FECDD3" stroke="#1E1B4B" strokeWidth="1.5" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_12px_rgba(253,164,175,0.34)]" aria-hidden="true">
      <rect x="10" y="10" width="44" height="34" rx="6" fill="#0F172A" stroke="#C084FC" strokeWidth="2.4" />
      <rect x="15" y="15" width="34" height="24" rx="3" fill="#1E1B4B" stroke="#FDA4AF" strokeWidth="1.5" />
      <circle cx="24" cy="33" r="5.5" fill="#FDA4AF" stroke="#ECFEFF" strokeWidth="1.2" />
      <circle cx="32" cy="30" r="6" fill="#A855F7" stroke="#F5F3FF" strokeWidth="1.2" />
      <circle cx="40" cy="33" r="5.5" fill="#FDA4AF" stroke="#ECFEFF" strokeWidth="1.2" />
      <circle cx="28" cy="24" r="5" fill="#FECDD3" stroke="#ECFEFF" strokeWidth="1.2" />
      <circle cx="37" cy="24" r="5" fill="#C084FC" stroke="#F5F3FF" strokeWidth="1.2" />
      <path d="M46 21l6-3v18l-6-3z" fill="#FDA4AF" stroke="#CFFAFE" strokeWidth="1.5" />
    </svg>
  );
}

interface PackCardTheme {
  headerBg: string;
  headerText: string;
  cardBg: string;
  borderClass: string;
  btnClass: string;
}

function getPackCardTheme(pack: CoinPack): PackCardTheme {
  if (pack.id === 'starter_r20') {
    return {
      headerBg: 'bg-slate-900/90 border-b border-[#5C1D2E]/50 text-rose-300',
      headerText: 'STARTER',
      cardBg: 'bg-gradient-to-b from-[#11172B] via-[#0E1324] to-[#0A0D18]',
      borderClass: 'border-[#5C1D2E]/50 hover:border-rose-400/75',
      btnClass:
        'bg-rose-400 hover:bg-rose-300 text-slate-950 font-black shadow-[0_4px_14px_rgba(253,164,175,0.3)]',
    };
  }
  if (pack.id === 'binge_r40') {
    return {
      headerBg: 'bg-rose-950/80 border-b border-[#5C1D2E]/50 text-rose-200',
      headerText: '+20% BONUS',
      cardBg: 'bg-gradient-to-b from-[#131830] via-[#0F1426] to-[#0A0D18]',
      borderClass: 'border-[#5C1D2E]/50 hover:border-rose-400/75',
      btnClass:
        'bg-rose-400 hover:bg-rose-300 text-slate-950 font-black shadow-[0_4px_14px_rgba(253,164,175,0.3)]',
    };
  }
  if (pack.id === 'vip_party_r75') {
    return {
      headerBg:
        'bg-gradient-to-r from-rose-600 via-rose-500 to-rose-500 border-b border-rose-300/40 text-white',
      headerText: 'BEST VALUE',
      cardBg:
        'bg-[radial-gradient(circle_at_50%_15%,rgba(168,85,247,0.24)_0%,#12162B_58%,#0B0E1A_100%)]',
      borderClass:
        'border-rose-400/80 ring-1 ring-rose-400/40 shadow-[0_0_24px_rgba(168,85,247,0.32)] hover:border-rose-300',
      btnClass:
        'bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 hover:brightness-110 text-white font-black shadow-[0_4px_18px_rgba(168,85,247,0.45)]',
    };
  }
  return {
    headerBg:
      'bg-gradient-to-r from-rose-700/75 via-indigo-700/75 to-orange-600/65 border-b border-[#5C1D2E]/50 text-rose-100',
    headerText: '2X SOVEREIGN',
    cardBg: 'bg-gradient-to-b from-[#141933] via-[#101427] to-[#0A0D18]',
    borderClass: 'border-[#5C1D2E]/50 hover:border-rose-400/80',
    btnClass:
      'bg-rose-400 hover:bg-rose-300 text-slate-950 font-black shadow-[0_4px_14px_rgba(253,164,175,0.32)]',
  };
}

export const CoinStoreModal: React.FC<CoinStoreModalProps> = ({
  open,
  currentCoins,
  playerUid,
  defaultEmail,
  onPurchaseSuccess,
  onClose,
}) => {
  const [emailInput, setEmailInput] = useState(() =>
    EMAIL_PATTERN.test((defaultEmail || '').trim()) ? (defaultEmail || '').trim() : ''
  );
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [paypalLoading, setPaypalLoading] = useState(false);
  const [processingPayPal, setProcessingPayPal] = useState(false);
  const [paypalError, setPaypalError] = useState<string | null>(null);
  const [paypalRetryKey, setPaypalRetryKey] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<{
    packName: string;
    coins: number;
    reference: string;
  } | null>(null);

  const creditedRefsRef = useRef<Set<string>>(new Set());
  const paypalContainerRef = useRef<HTMLDivElement | null>(null);
  const onPurchaseSuccessRef = useRef(onPurchaseSuccess);

  useEffect(() => {
    onPurchaseSuccessRef.current = onPurchaseSuccess;
  }, [onPurchaseSuccess]);

  const selectedPack =
    COIN_PACKS.find((pack) => pack.id === selectedPackId) || null;
  const isBusy = processingPayPal;

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setPaypalError(null);
      setSelectedPackId(null);
      setPaypalLoading(false);
      setProcessingPayPal(false);
      setSuccessNotice(null);
      return;
    }
    playSparkleChimeFX();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isBusy, onClose]);

  useEffect(() => {
    if (!open || !selectedPack) return;

    let cancelled = false;
    let buttonsInstance: PayPalButtonsInstance | null = null;
    const containerEl = paypalContainerRef.current;

    setPaypalLoading(true);
    setPaypalError(null);

    void ensurePayPalButtonsSdkLoaded()
      .then((paypal) => {
        if (cancelled || !containerEl || !paypal.Buttons) return;
        containerEl.replaceChildren();

        const instance = paypal.Buttons({
          style: {
            layout: 'vertical',
            color: 'blue',
            shape: 'rect',
            label: 'paypal',
            height: 40,
          },
          createOrder: (_data, actions) => {
            return actions.order.create({
              intent: 'CAPTURE',
              purchase_units: [
                {
                  description: `${selectedPack.name} (${selectedPack.coins.toLocaleString()} Coins)`,
                  custom_id: `${playerUid}:${selectedPack.id}`,
                  amount: {
                    currency_code: 'USD',
                    value: selectedPack.priceUsd.toFixed(2),
                  },
                },
              ],
            });
          },
          onApprove: async (data, actions) => {
            if (!actions.order) {
              throw new Error('PayPal capture actions unavailable.');
            }
            const details = await actions.order.capture();
            if (details?.status !== 'COMPLETED') {
              if (!cancelled) {
                setErrorMsg(
                  `PayPal payment did not complete (${details?.status || 'UNKNOWN'}).`
                );
              }
              return;
            }

            const orderId = (details.id || data?.orderID || `${Date.now()}`).trim();
            const finalRef = `paypal_${orderId}`;
            if (creditedRefsRef.current.has(finalRef)) {
              return;
            }
            creditedRefsRef.current.add(finalRef);

            if (!cancelled) {
              setProcessingPayPal(true);
              setErrorMsg(null);
            }

            try {
              await Promise.resolve(onPurchaseSuccessRef.current(selectedPack, finalRef));
              playJackpotFanfareFX();
              if (!cancelled) {
                setSuccessNotice({
                  packName: selectedPack.name,
                  coins: selectedPack.coins,
                  reference: orderId,
                });
              }
            } catch (err) {
              creditedRefsRef.current.delete(finalRef);
              if (!cancelled) {
                setErrorMsg(
                  err instanceof Error
                    ? err.message
                    : `PayPal payment completed (${orderId}), but wallet credit failed. Contact VIP Support.`
                );
              }
            } finally {
              if (!cancelled) {
                setProcessingPayPal(false);
              }
            }
          },
          onCancel: () => {
            if (!cancelled) {
              setErrorMsg(null);
            }
          },
          onError: (err) => {
            console.error('PayPal checkout error:', err);
            if (!cancelled) {
              setPaypalError(formatPayPalError(err));
            }
          },
        });

        buttonsInstance = instance;
        return instance.render(containerEl);
      })
      .catch((err) => {
        if (!cancelled) {
          setPaypalError(formatPayPalError(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPaypalLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (buttonsInstance?.close) {
        void buttonsInstance.close().catch(() => {});
      }
      if (containerEl) {
        containerEl.replaceChildren();
      }
    };
  }, [open, selectedPack, playerUid, paypalRetryKey]);

  if (!open) return null;

  const handleSelectPack = (pack: CoinPack) => {
    if (isBusy) return;
    setErrorMsg(null);
    setPaypalError(null);
    setSuccessNotice(null);
    setSelectedPackId(pack.id);
  };

  const handleRetryPayPal = () => {
    if (isBusy || paypalLoading) return;
    setPaypalError(null);
    setErrorMsg(null);
    resetPayPalSdk();
    setPaypalRetryKey((prev) => prev + 1);
  };

  const selectedTheme = selectedPack ? getPackCardTheme(selectedPack) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coin-store-heading"
      className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E11D48] to-[#FF6B00] text-white flex items-center justify-center shadow-lg shadow-[#E11D48]/30 shrink-0">
            <Coins className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2
              id="coin-store-heading"
              className="text-base font-display font-bold text-white leading-tight truncate"
            >
              Coin Store
            </h2>
            <p className="text-[11px] text-[#FDA4AF]/80 truncate">
              Use coins to host Watch Rooms, unlock episodes &amp; spin for rewards
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isBusy}
          onClick={onClose}
          aria-label="Close Coin Store"
          className="shrink-0 min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
        >
          <X className="w-4 h-4" />
          <span>Close</span>
        </button>
      </header>

      {/* Full-Screen Matte Maroon Store Body */}
      <div className="flex-1 w-full max-w-lg mx-auto px-4 py-5 space-y-4">

        {/* Aligned Balance Pill (Glowing Cyan) + Compact Receipt Email Input */}
        <div className="relative z-10 grid grid-cols-12 gap-2 items-center">
          <div className="col-span-5 rounded-xl bg-[#240A12] border border-[#5C1D2E]/50 px-2.5 py-2 flex items-center gap-2 min-w-0">
            <Coins className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <div className="min-w-0 leading-tight">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-rose-300/80">
                Balance
              </span>
              <span className="block font-mono-num text-xs font-black text-white truncate tabular-nums">
                {currentCoins.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="col-span-7 rounded-xl bg-[#111629] border border-slate-700/75 px-2.5 py-1.5 flex items-center gap-2 focus-within:border-rose-400/75 transition-colors min-w-0">
            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <div className="flex-1 min-w-0 leading-tight">
              <label
                htmlFor="coinstore-email"
                className="block text-[9px] font-bold uppercase tracking-wider text-slate-400"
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
                className="w-full bg-transparent text-[11px] font-medium text-white placeholder:text-slate-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Celebration Banner on Successful Purchase */}
        {successNotice && (
          <div
            role="status"
            className="relative z-10 rounded-xl bg-gradient-to-r from-rose-600/30 via-rose-500/20 to-orange-600/30 border border-rose-400/65 px-3 py-2 flex items-center gap-2 text-rose-100 shadow-[0_0_24px_rgba(253,164,175,0.28)]"
          >
            <Sparkles className="w-4 h-4 text-rose-300 shrink-0" />
            <span className="text-xs font-black tracking-tight truncate">
              +{successNotice.coins.toLocaleString()} Coins Credited to Wallet!
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="relative z-10 rounded-xl bg-rose-950/90 border border-rose-500/60 px-3 py-2 text-[11px] font-semibold text-rose-100"
          >
            {errorMsg}
          </div>
        )}

        {/* Step 1: 2x2 Tier Grid  |  Step 2: Clean Inline Payment View */}
        {!selectedPack ? (
          <div className="relative z-10 grid grid-cols-2 gap-2.5">
            {COIN_PACKS.map((pack) => {
              const theme = getPackCardTheme(pack);

              return (
                <article
                  key={pack.id}
                  onClick={() => handleSelectPack(pack)}
                  className={`relative rounded-xl border overflow-hidden flex flex-col justify-between text-center transition cursor-pointer ${theme.borderClass} ${theme.cardBg}`}
                >
                  {/* Top Tier Label Strip */}
                  <div
                    className={`relative z-10 w-full py-1 px-2 text-[9px] font-black uppercase tracking-wider leading-none ${theme.headerBg}`}
                  >
                    {theme.headerText}
                  </div>

                  {/* Card Body */}
                  <div className="relative p-2.5 flex flex-col items-center justify-between gap-1.5 flex-1 z-10">
                    <div className="relative z-10 py-0.5 flex items-center justify-center">
                      <PackGameIcon packId={pack.id} />
                    </div>

                    <div className="relative z-10 leading-none">
                      <span className="block font-mono-num text-[14px] sm:text-[15px] font-black text-white tabular-nums">
                        {pack.coins.toLocaleString()} Coins
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectPack(pack);
                      }}
                      className={`relative z-10 mt-0.5 w-full min-h-[36px] px-2.5 rounded-lg text-xs inline-flex items-center justify-center gap-1 active:scale-[0.98] transition cursor-pointer disabled:opacity-60 ${theme.btnClass}`}
                    >
                      <span>${pack.priceUsd.toFixed(2)}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="relative z-10 space-y-3">
            {/* Back to Packs Navigation */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setSelectedPackId(null);
                  setPaypalError(null);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 py-1 text-xs font-bold text-rose-300 hover:text-rose-200 transition cursor-pointer disabled:opacity-50"
              >
                ← Back to Packs
              </button>
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                USD Checkout
              </span>
            </div>

            {/* Selected Pack Summary Card */}
            <div
              className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                selectedTheme?.borderClass || 'border-[#5C1D2E]/50'
              } ${selectedTheme?.cardBg || 'bg-[#111629]'}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <PackGameIcon packId={selectedPack.id} />
                <div className="min-w-0">
                  <span className="inline-block text-[9px] font-black uppercase tracking-wider text-rose-300">
                    {selectedTheme?.headerText || selectedPack.name}
                  </span>
                  <p className="font-mono-num text-sm font-black text-white truncate tabular-nums">
                    {selectedPack.coins.toLocaleString()} Coins
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="block text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                  Total
                </span>
                <span className="font-mono-num text-base font-black text-rose-300 tabular-nums">
                  ${selectedPack.priceUsd.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Live PayPal Checkout (Sole Checkout Method) */}
            <div className="rounded-xl bg-[#111629] border border-[#5C1D2E]/50 p-3 space-y-2.5">
              {processingPayPal && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/50 px-3 py-2 flex items-center justify-center gap-2 text-xs font-bold text-rose-100">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-300" />
                  <span>Crediting {selectedPack.coins.toLocaleString()} Coins...</span>
                </div>
              )}

              {paypalLoading && (
                <div className="rounded-xl bg-slate-900/80 border border-slate-700/80 py-2.5 flex items-center justify-center gap-2 text-xs font-medium text-rose-200">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                  <span>Loading PayPal Checkout (${selectedPack.priceUsd.toFixed(2)})...</span>
                </div>
              )}

              {paypalError && !paypalLoading && (() => {
                const directPayPalHref = buildPayPalDirectCheckoutUrl({
                  itemName: `${selectedPack.name} (${selectedPack.coins.toLocaleString()} Coins)`,
                  amountUsd: selectedPack.priceUsd,
                  customId: `${playerUid}:${selectedPack.id}`,
                  itemNumber: selectedPack.id,
                });
                const inIframe = isInsideCrossOriginIframe();

                return (
                  <div className="rounded-xl bg-[#1A080E] border border-[#5C1D2E]/60 p-3.5 space-y-2.5 text-center">
                    <p className="text-[11px] font-semibold text-rose-100/90 leading-snug">
                      {inIframe
                        ? 'Embedded PayPal buttons are restricted in preview frames. Continue securely via PayPal in a new tab.'
                        : 'Inline PayPal buttons could not load here. Continue securely via Direct PayPal Checkout.'}
                    </p>
                    <a
                      href={directPayPalHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] px-4 rounded-xl bg-[#FFC439] hover:bg-[#F5BA28] active:scale-[0.98] text-[#003087] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(255,196,57,0.28)] cursor-pointer transition"
                    >
                      <span>Pay ${selectedPack.priceUsd.toFixed(2)} USD with PayPal</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-0.5">
                      <button
                        type="button"
                        onClick={handleRetryPayPal}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-300 hover:text-rose-200 underline underline-offset-4 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        <span>Retry Inline PayPal</span>
                      </button>
                      {typeof window !== 'undefined' &&
                        window.location.hostname !== 'watchdramawin.xyz' && (
                          <a
                            href={PUBLIC_APP_SHARE_ORIGIN}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300 hover:text-white underline underline-offset-4"
                          >
                            <span>Open Live Site</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        )}
                    </div>
                  </div>
                );
              })()}

              <div
                key={`${selectedPack.id}-${paypalRetryKey}`}
                ref={paypalContainerRef}
                className={`w-full ${paypalError && !paypalLoading ? 'hidden' : 'min-h-[42px]'}`}
              />
            </div>
          </div>
        )}

        {/* Crisp USD Payment Notice */}
        <p className="relative z-10 pt-0.5 text-center text-[10px] font-medium leading-snug text-slate-400">
          Pay securely in USD via PayPal or Card • Instant Coin Delivery
        </p>
      </div>
    </div>
  );
};
