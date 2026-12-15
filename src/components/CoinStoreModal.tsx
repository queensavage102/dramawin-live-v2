import React, { useEffect, useRef, useState } from 'react';
import {
  Coins,
  CreditCard,
  Loader2,
  Mail,
  Sparkles,
  X,
} from 'lucide-react';
import {
  PAYSTACK_COIN_PACKS,
  PAYSTACK_PUBLIC_KEY,
} from '../constants';
import { PaystackCoinPack } from '../types';
import {
  PayPalButtonsInstance,
  ensurePayPalButtonsSdkLoaded,
  ensurePaystackInlineLoaded,
} from '../utils/paymentSdks';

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

function PackGameIcon({ packId }: { packId: string }) {
  if (packId === 'starter_r20') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_10px_rgba(34,211,238,0.28)]" aria-hidden="true">
        <ellipse cx="32" cy="41" rx="18" ry="6" fill="#0E7490" stroke="#67E8F9" strokeWidth="1.4" />
        <path d="M14 35v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#0891B2" />
        <ellipse cx="32" cy="35" rx="18" ry="6" fill="#06B6D4" stroke="#A5F3FC" strokeWidth="1.4" />
        <path d="M14 27v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#0891B2" />
        <ellipse cx="32" cy="27" rx="18" ry="6" fill="#22D3EE" stroke="#CFFAFE" strokeWidth="1.4" />
        <path d="M14 19v6c0 3.3 8.1 6 18 6s18-2.7 18-6v-6" fill="#06B6D4" />
        <ellipse cx="32" cy="19" rx="18" ry="6" fill="#67E8F9" stroke="#ECFEFF" strokeWidth="1.5" />
        <text x="32" y="22" textAnchor="middle" fontSize="9" fontWeight="900" fill="#083344">
          $
        </text>
      </svg>
    );
  }

  if (packId === 'binge_r40') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_10px_rgba(139,92,246,0.32)]" aria-hidden="true">
        <ellipse cx="22" cy="40" rx="14" ry="5" fill="#5B21B6" />
        <ellipse cx="22" cy="35" rx="14" ry="5" fill="#7C3AED" stroke="#C4B5FD" strokeWidth="1.4" />
        <ellipse cx="22" cy="29" rx="14" ry="5" fill="#8B5CF6" stroke="#DDD6FE" strokeWidth="1.4" />
        <ellipse cx="22" cy="23" rx="14" ry="5" fill="#A78BFA" stroke="#F5F3FF" strokeWidth="1.4" />
        <ellipse cx="42" cy="42" rx="14" ry="5" fill="#0E7490" />
        <ellipse cx="42" cy="36" rx="14" ry="5" fill="#0891B2" stroke="#A5F3FC" strokeWidth="1.4" />
        <ellipse cx="42" cy="30" rx="14" ry="5" fill="#06B6D4" stroke="#CFFAFE" strokeWidth="1.4" />
        <ellipse cx="42" cy="24" rx="14" ry="5" fill="#22D3EE" stroke="#ECFEFF" strokeWidth="1.4" />
        <circle cx="32" cy="14" r="7" fill="#22D3EE" stroke="#ECFEFF" strokeWidth="1.5" />
        <text x="32" y="17" textAnchor="middle" fontSize="9" fontWeight="900" fill="#083344">
          $
        </text>
      </svg>
    );
  }

  if (packId === 'vip_party_r75') {
    return (
      <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_12px_rgba(217,70,239,0.4)]" aria-hidden="true">
        <path d="M12 22c0-7 9-12 20-12s20 5 20 12H12z" fill="#4C1D95" stroke="#E879F9" strokeWidth="2" />
        <rect x="11" y="22" width="42" height="23" rx="4" fill="#3B0764" stroke="#C084FC" strokeWidth="2" />
        <rect x="11" y="21" width="42" height="5" fill="#A855F7" />
        <circle cx="24" cy="19" r="4.5" fill="#22D3EE" stroke="#ECFEFF" strokeWidth="1.2" />
        <circle cx="32" cy="17" r="5" fill="#F472B6" stroke="#FDF2F8" strokeWidth="1.2" />
        <circle cx="40" cy="19" r="4.5" fill="#22D3EE" stroke="#ECFEFF" strokeWidth="1.2" />
        <rect x="28" y="24" width="8" height="9" rx="2" fill="#67E8F9" stroke="#1E1B4B" strokeWidth="1.5" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 52" className="w-12 h-10 drop-shadow-[0_4px_12px_rgba(34,211,238,0.34)]" aria-hidden="true">
      <rect x="10" y="10" width="44" height="34" rx="6" fill="#0F172A" stroke="#C084FC" strokeWidth="2.4" />
      <rect x="15" y="15" width="34" height="24" rx="3" fill="#1E1B4B" stroke="#22D3EE" strokeWidth="1.5" />
      <circle cx="24" cy="33" r="5.5" fill="#22D3EE" stroke="#ECFEFF" strokeWidth="1.2" />
      <circle cx="32" cy="30" r="6" fill="#A855F7" stroke="#F5F3FF" strokeWidth="1.2" />
      <circle cx="40" cy="33" r="5.5" fill="#22D3EE" stroke="#ECFEFF" strokeWidth="1.2" />
      <circle cx="28" cy="24" r="5" fill="#67E8F9" stroke="#ECFEFF" strokeWidth="1.2" />
      <circle cx="37" cy="24" r="5" fill="#C084FC" stroke="#F5F3FF" strokeWidth="1.2" />
      <path d="M46 21l6-3v18l-6-3z" fill="#22D3EE" stroke="#CFFAFE" strokeWidth="1.5" />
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

function getPackCardTheme(pack: PaystackCoinPack): PackCardTheme {
  if (pack.id === 'starter_r20') {
    return {
      headerBg: 'bg-slate-900/90 border-b border-cyan-500/25 text-cyan-300',
      headerText: 'STARTER',
      cardBg: 'bg-gradient-to-b from-[#11172B] via-[#0E1324] to-[#0A0D18]',
      borderClass: 'border-cyan-500/30 hover:border-cyan-400/75',
      btnClass:
        'bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black shadow-[0_4px_14px_rgba(34,211,238,0.3)]',
    };
  }
  if (pack.id === 'binge_r40') {
    return {
      headerBg: 'bg-violet-950/80 border-b border-violet-400/35 text-violet-200',
      headerText: '+20% BONUS',
      cardBg: 'bg-gradient-to-b from-[#131830] via-[#0F1426] to-[#0A0D18]',
      borderClass: 'border-violet-500/35 hover:border-cyan-400/75',
      btnClass:
        'bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black shadow-[0_4px_14px_rgba(34,211,238,0.3)]',
    };
  }
  if (pack.id === 'vip_party_r75') {
    return {
      headerBg:
        'bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 border-b border-pink-300/40 text-white',
      headerText: 'BEST VALUE',
      cardBg:
        'bg-[radial-gradient(circle_at_50%_15%,rgba(168,85,247,0.24)_0%,#12162B_58%,#0B0E1A_100%)]',
      borderClass:
        'border-fuchsia-400/80 ring-1 ring-violet-400/40 shadow-[0_0_24px_rgba(168,85,247,0.32)] hover:border-pink-300',
      btnClass:
        'bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-400 hover:brightness-110 text-white font-black shadow-[0_4px_18px_rgba(168,85,247,0.45)]',
    };
  }
  return {
    headerBg:
      'bg-gradient-to-r from-violet-700/75 via-indigo-700/75 to-cyan-600/65 border-b border-cyan-400/35 text-cyan-100',
    headerText: '2X SOVEREIGN',
    cardBg: 'bg-gradient-to-b from-[#141933] via-[#101427] to-[#0A0D18]',
    borderClass: 'border-violet-400/40 hover:border-cyan-400/80',
    btnClass:
      'bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black shadow-[0_4px_14px_rgba(34,211,238,0.32)]',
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
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [paypalLoading, setPaypalLoading] = useState(false);
  const [processingPayPal, setProcessingPayPal] = useState(false);
  const [paypalError, setPaypalError] = useState<string | null>(null);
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
    PAYSTACK_COIN_PACKS.find((pack) => pack.id === selectedPackId) || null;
  const isBusy = Boolean(activePackId) || processingPayPal;

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setPaypalError(null);
      setSelectedPackId(null);
      setActivePackId(null);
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
              const msg =
                err instanceof Error
                  ? err.message
                  : typeof err === 'object' && err
                    ? (err as { message?: string }).message || JSON.stringify(err)
                    : String(err || 'PayPal checkout hit an error.');
              setPaypalError(`PayPal error: ${msg}`);
            }
          },
        });

        buttonsInstance = instance;
        return instance.render(containerEl);
      })
      .catch((err) => {
        if (!cancelled) {
          setPaypalError(
            err instanceof Error
              ? err.message
              : 'Could not load PayPal checkout right now.'
          );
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
  }, [open, selectedPack, playerUid]);

  if (!open) return null;

  const handleSelectPack = (pack: PaystackCoinPack) => {
    if (isBusy) return;
    setErrorMsg(null);
    setPaypalError(null);
    setSuccessNotice(null);
    setSelectedPackId(pack.id);
  };

  const handleBuyPackWithPaystack = async (pack: PaystackCoinPack) => {
    if (isBusy) return;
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

  const selectedTheme = selectedPack ? getPackCardTheme(selectedPack) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coin-store-heading"
      onClick={() => {
        if (!isBusy) onClose();
      }}
      className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md p-3 sm:p-6 flex items-center justify-center overflow-y-auto"
    >
      {/* Deep Midnight Navy, Electric Violet & Neon Cyan Modal Board */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="coin-store-pop-in relative w-full max-w-[396px] max-h-[92vh] overflow-y-auto my-auto rounded-2xl border border-violet-500/40 bg-[#0B0E17] px-4 pt-5 pb-4 shadow-[0_24px_72px_rgba(0,0,0,0.95),0_0_48px_rgba(139,92,246,0.22),0_0_24px_rgba(34,211,238,0.14)] space-y-3.5 z-10"
      >
        {/* Top Violet-to-Cyan Gradient Rim & Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-64 h-36 rounded-full bg-violet-600/20 blur-2xl"
        />

        {/* High-Contrast Dark Slate Circular X Close Button (36x36px) Safely Inside Top-Right */}
        <button
          type="button"
          disabled={isBusy}
          onClick={onClose}
          aria-label="Close Coin Store"
          className="absolute top-3 right-3 z-50 w-9 h-9 rounded-full bg-slate-800/95 hover:bg-slate-700 border border-cyan-400/50 text-cyan-200 hover:text-white active:scale-95 flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.55)] transition cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4 stroke-[2.7]" />
        </button>

        {/* Sleek Electric Violet Header Pill + Subtitle */}
        <div className="relative z-10 pr-11 space-y-1.5 text-left">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_4px_16px_rgba(139,92,246,0.42)]">
            <Coins className="w-3.5 h-3.5 text-cyan-200 shrink-0" />
            <h2
              id="coin-store-heading"
              className="text-xs font-display font-black uppercase tracking-wider text-white"
            >
              COIN STORE
            </h2>
          </div>
          <p className="text-[11px] leading-snug text-slate-300">
            Use coins to host Watch Rooms, unlock episodes &amp; spin for rewards
          </p>
        </div>

        {/* Aligned Balance Pill (Glowing Cyan) + Compact Receipt Email Input */}
        <div className="relative z-10 grid grid-cols-12 gap-2 items-center">
          <div className="col-span-5 rounded-xl bg-[#111629] border border-cyan-400/45 px-2.5 py-1.5 flex items-center gap-2 shadow-[0_0_16px_rgba(34,211,238,0.14)] min-w-0">
            <Coins className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <div className="min-w-0 leading-tight">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-cyan-300/80">
                Balance
              </span>
              <span className="block font-mono-num text-xs font-black text-white truncate tabular-nums">
                {currentCoins.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="col-span-7 rounded-xl bg-[#111629] border border-slate-700/75 px-2.5 py-1.5 flex items-center gap-2 focus-within:border-cyan-400/75 transition-colors min-w-0">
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
            className="relative z-10 rounded-xl bg-gradient-to-r from-violet-600/30 via-cyan-500/20 to-violet-600/30 border border-cyan-400/65 px-3 py-2 flex items-center gap-2 text-cyan-100 shadow-[0_0_24px_rgba(34,211,238,0.28)]"
          >
            <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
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
            {PAYSTACK_COIN_PACKS.map((pack) => {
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
                className="inline-flex items-center gap-1 py-1 text-xs font-bold text-cyan-300 hover:text-cyan-200 transition cursor-pointer disabled:opacity-50"
              >
                ← Back to Packs
              </button>
              <span className="text-[10px] font-bold uppercase tracking-wider text-violet-300">
                USD Checkout
              </span>
            </div>

            {/* Selected Pack Summary Card */}
            <div
              className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                selectedTheme?.borderClass || 'border-violet-500/40'
              } ${selectedTheme?.cardBg || 'bg-[#111629]'}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <PackGameIcon packId={selectedPack.id} />
                <div className="min-w-0">
                  <span className="inline-block text-[9px] font-black uppercase tracking-wider text-cyan-300">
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
                <span className="font-mono-num text-base font-black text-cyan-300 tabular-nums">
                  ${selectedPack.priceUsd.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Live PayPal Checkout & Paystack Test Mode */}
            <div className="rounded-xl bg-[#111629] border border-violet-500/35 p-3 space-y-2.5">
              {processingPayPal && (
                <div className="rounded-xl bg-cyan-500/15 border border-cyan-400/50 px-3 py-2 flex items-center justify-center gap-2 text-xs font-bold text-cyan-100">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
                  <span>Crediting {selectedPack.coins.toLocaleString()} Coins...</span>
                </div>
              )}

              {paypalLoading && (
                <div className="rounded-xl bg-slate-900/80 border border-slate-700/80 py-2.5 flex items-center justify-center gap-2 text-xs font-medium text-cyan-200">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                  <span>Loading PayPal Checkout (${selectedPack.priceUsd.toFixed(2)})...</span>
                </div>
              )}

              {paypalError && (
                <div className="rounded-xl bg-rose-950/90 border border-rose-500/60 px-3 py-2 text-[11px] font-semibold text-rose-100">
                  {paypalError}
                </div>
              )}

              <div
                key={selectedPack.id}
                ref={paypalContainerRef}
                className="w-full min-h-[42px]"
              />

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleBuyPackWithPaystack(selectedPack)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-violet-500/40 text-xs font-semibold text-white inline-flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-60"
              >
                <span className="inline-flex items-center gap-2 min-w-0 truncate">
                  {activePackId === selectedPack.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-cyan-400" />
                  ) : (
                    <CreditCard className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  )}
                  <span className="truncate">
                    {activePackId === selectedPack.id
                      ? 'Opening Paystack...'
                      : `Pay with Paystack (R${selectedPack.priceZar})`}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/50 text-[9px] font-black uppercase tracking-wider text-violet-200 shrink-0">
                  TEST MODE
                </span>
              </button>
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
