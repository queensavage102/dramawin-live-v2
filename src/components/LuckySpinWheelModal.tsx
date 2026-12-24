import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { DailySpinState, MAX_EXTRA_SPINS_PER_DAY } from '../utils/localState';

export type SpinSliceKind = 'coins' | 'oops' | 'respin';

export interface SpinSliceSpec {
  id: string;
  kind: SpinSliceKind;
  coins: number;
  topText: string;
  bottomText: string;
  label: string;
}

export const LUCKY_SPIN_SLICES: readonly SpinSliceSpec[] = [
  { id: 'coins-100', kind: 'coins', coins: 100, topText: '+100', bottomText: 'COINS', label: '+100 Coins' },
  { id: 'oops', kind: 'oops', coins: 0, topText: 'Oops!', bottomText: 'TRY AGAIN', label: 'Oops! Try Again' },
  { id: 'coins-200', kind: 'coins', coins: 200, topText: '+200', bottomText: 'COINS', label: '+200 Coins' },
  { id: 'respin', kind: 'respin', coins: 0, topText: '🔄 Free', bottomText: 'RESPIN', label: '🔄 Free Respin' },
  { id: 'coins-300', kind: 'coins', coins: 300, topText: '+300', bottomText: 'COINS', label: '+300 Coins' },
  { id: 'coins-500', kind: 'coins', coins: 500, topText: '+500', bottomText: 'COINS', label: '+500 Coins' },
  { id: 'coins-750', kind: 'coins', coins: 750, topText: '+750', bottomText: 'COINS', label: '+750 Coins' },
  { id: 'coins-1000', kind: 'coins', coins: 1000, topText: '+1,000', bottomText: 'COINS', label: '+1,000 Coins' },
] as const;

interface LuckySpinWheelModalProps {
  open: boolean;
  spinState: DailySpinState;
  onSpinWin: (slice: SpinSliceSpec, usedExtraSpin: boolean) => Promise<void> | void;
  onUnlockExtraSpin: () => void;
  onClose: () => void;
}

const SLICE_COUNT = LUCKY_SPIN_SLICES.length;
const SLICE_DEG = 360 / SLICE_COUNT;
const WHEEL_SIZE = 300;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_RADIUS = 132;

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSectorPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x.toFixed(2),
    start.y.toFixed(2),
    'A',
    r,
    r,
    0,
    largeArc,
    0,
    end.x.toFixed(2),
    end.y.toFixed(2),
    'Z',
  ].join(' ');
}

export const LuckySpinWheelModal: React.FC<LuckySpinWheelModalProps> = ({
  open,
  spinState,
  onSpinWin,
  onUnlockExtraSpin,
  onClose,
}) => {
  const [rotationDeg, setRotationDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [lastSpinResult, setLastSpinResult] = useState<SpinSliceSpec | null>(null);
  const spinTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      if (spinTimeoutRef.current !== null) {
        window.clearTimeout(spinTimeoutRef.current);
        spinTimeoutRef.current = null;
      }
      setSpinning(false);
      setLastSpinResult(null);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (spinTimeoutRef.current !== null) {
        window.clearTimeout(spinTimeoutRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const freeSpinsLeft = spinState.freeSpinUsed ? 0 : 1;
  const extraSpinsAvailable = Math.max(
    0,
    spinState.extraSpinsUnlocked - spinState.extraSpinsUsed
  );
  const totalSpinsAvailable = freeSpinsLeft + extraSpinsAvailable;
  const canUnlockMoreExtra = spinState.extraSpinsUnlocked < MAX_EXTRA_SPINS_PER_DAY;
  const isOopsHighlight = lastSpinResult?.kind === 'oops' && !spinning;

  const handleSpinNow = () => {
    if (spinning || totalSpinsAvailable <= 0) return;

    const usedExtraSpin = spinState.freeSpinUsed;
    const chosenIdx = Math.floor(Math.random() * SLICE_COUNT);
    const chosenSlice = LUCKY_SPIN_SLICES[chosenIdx];

    const sliceCenterDeg = chosenIdx * SLICE_DEG + SLICE_DEG / 2;
    // Slight natural offset comfortably inside the 45deg wedge
    const jitter = (Math.random() - 0.5) * 18;
    const desiredMod = (360 - sliceCenterDeg + jitter + 360) % 360;
    const currentMod = ((rotationDeg % 360) + 360) % 360;
    const delta = (desiredMod - currentMod + 360) % 360;
    const nextRotation = rotationDeg + 5 * 360 + delta;

    setLastSpinResult(null);
    setSpinning(true);
    setRotationDeg(nextRotation);

    spinTimeoutRef.current = window.setTimeout(() => {
      spinTimeoutRef.current = null;
      setSpinning(false);
      setLastSpinResult(chosenSlice);
      void onSpinWin(chosenSlice, usedExtraSpin);
    }, 4300);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Daily Lucky Spin Wheel"
      className="fixed inset-0 z-50 w-full min-h-screen overflow-y-auto bg-[#12060A] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-[#5C1D2E]/50 bg-[#1A080E]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="inline-flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#FF6B00] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-display font-bold text-white leading-tight truncate">
              Lucky Spin Wheel
            </h2>
            <p className="text-[10.5px] font-bold uppercase tracking-widest text-[#FDA4AF] truncate">
              Daily Bonus Event
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={spinning}
          onClick={onClose}
          aria-label="Close Daily Lucky Spin"
          className="shrink-0 min-h-[38px] px-3.5 rounded-xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <X className="w-4 h-4" />
          <span>Close</span>
        </button>
      </header>

      <div className="flex-1 w-full max-w-md mx-auto px-4 py-6 text-center flex flex-col items-center justify-center gap-5">
        <p className="text-xs text-zinc-300">
          Win up to <strong className="text-[#FDA4AF]">+1,000 Coins</strong> or a{' '}
          <strong className="text-[#FF6B00]">Free Respin</strong> every day!
        </p>

        {/* Wheel Stage */}
        <div className="relative mx-auto w-[272px] h-[272px] sm:w-[296px] sm:h-[296px] flex items-center justify-center select-none">
          {/* Top Pointer */}
          <div
            aria-hidden="true"
            className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
          >
            <svg width="32" height="34" viewBox="0 0 32 34">
              <defs>
                <linearGradient id="spinPointerGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="48%" stopColor="#FF6B00" />
                  <stop offset="100%" stopColor="#E11D48" />
                </linearGradient>
              </defs>
              <path
                d="M16 32 L4 6 Q16 0 28 6 Z"
                fill="url(#spinPointerGrad)"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
            </svg>
          </div>

          {/* Outer Bezel Glow */}
          <div
            aria-hidden="true"
            className="absolute inset-2 rounded-full border-2 border-[#E11D48]/50 shadow-[0_0_36px_rgba(225,29,72,0.35)] pointer-events-none"
          />

          {/* Rotating Wheel SVG */}
          <div
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              transition: spinning
                ? 'transform 4.2s cubic-bezier(0.16, 1, 0.3, 1)'
                : 'none',
            }}
            className="w-full h-full will-change-transform"
          >
            <svg
              viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
              className="w-full h-full drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]"
            >
              <defs>
                <linearGradient id="spinCrimsonSlice" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F43F5E" />
                  <stop offset="55%" stopColor="#E11D48" />
                  <stop offset="100%" stopColor="#BE123C" />
                </linearGradient>
                <linearGradient id="spinMaroonSlice" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#3B101E" />
                  <stop offset="55%" stopColor="#2E0D17" />
                  <stop offset="100%" stopColor="#1A060C" />
                </linearGradient>
                <linearGradient id="spinOrangeSlice" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FF8533" />
                  <stop offset="55%" stopColor="#FF6B00" />
                  <stop offset="100%" stopColor="#C2410C" />
                </linearGradient>
                <radialGradient id="spinHubGrad" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#FF6B00" />
                  <stop offset="52%" stopColor="#E11D48" />
                  <stop offset="100%" stopColor="#9F1239" />
                </radialGradient>
              </defs>

              {/* Outer matte velvet rim */}
              <circle
                cx={WHEEL_CENTER}
                cy={WHEEL_CENTER}
                r={WHEEL_RADIUS + 10}
                fill="#1A060C"
                stroke="#5C1D2E"
                strokeWidth="3.5"
              />

              {/* 16 Outer Accent Studs */}
              {Array.from({ length: 16 }, (_, i) => {
                const pos = polarToCartesian(WHEEL_CENTER, WHEEL_CENTER, WHEEL_RADIUS + 5, i * 22.5);
                return (
                  <circle
                    key={`stud-${i}`}
                    cx={pos.x}
                    cy={pos.y}
                    r={i % 2 === 0 ? 3.1 : 2.1}
                    fill={i % 2 === 0 ? '#FF6B00' : '#E11D48'}
                  />
                );
              })}

              {/* 8 Alternating Cinema Crimson, Matte Maroon, and Neon Orange Slices */}
              {LUCKY_SPIN_SLICES.map((slice, idx) => {
                const startDeg = idx * SLICE_DEG;
                const endDeg = startDeg + SLICE_DEG;
                const midDeg = startDeg + SLICE_DEG / 2;
                const colorSlot = idx % 3;
                const sliceFill =
                  colorSlot === 0
                    ? 'url(#spinCrimsonSlice)'
                    : colorSlot === 1
                      ? 'url(#spinMaroonSlice)'
                      : 'url(#spinOrangeSlice)';
                const labelPos = polarToCartesian(
                  WHEEL_CENTER,
                  WHEEL_CENTER,
                  WHEEL_RADIUS * 0.68,
                  midDeg
                );

                return (
                  <g key={slice.id}>
                    <path
                      d={describeSectorPath(
                        WHEEL_CENTER,
                        WHEEL_CENTER,
                        WHEEL_RADIUS,
                        startDeg,
                        endDeg
                      )}
                      fill={sliceFill}
                      stroke="#0D0B0E"
                      strokeWidth="1.7"
                    />
                    <g
                      transform={`translate(${labelPos.x.toFixed(1)}, ${labelPos.y.toFixed(
                        1
                      )}) rotate(${midDeg})`}
                    >
                      <text
                        x="0"
                        y="-3"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={slice.kind === 'coins' ? '13.5' : '11.5'}
                        fontWeight="900"
                        fontFamily={
                          slice.kind === 'coins'
                            ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
                            : 'inherit'
                        }
                        fill="#FFFFFF"
                      >
                        {slice.topText}
                      </text>
                      <text
                        x="0"
                        y="10.5"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize="7.5"
                        fontWeight="800"
                        letterSpacing="0.7"
                        fill={colorSlot === 1 ? '#FDA4AF' : 'rgba(255,255,255,0.88)'}
                      >
                        {slice.bottomText}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Center Cinema Crimson & Neon Orange Hub */}
              <circle
                cx={WHEEL_CENTER}
                cy={WHEEL_CENTER}
                r="26"
                fill="url(#spinHubGrad)"
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              <text
                x={WHEEL_CENTER}
                y={WHEEL_CENTER + 1}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="11"
                fontWeight="900"
                letterSpacing="1"
                fill="#FFFFFF"
              >
                SPIN
              </text>
            </svg>
          </div>
        </div>

        {/* Result Status Banner */}
        {lastSpinResult !== null && !spinning && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-2.5 text-center space-y-0.5 border ${
              lastSpinResult.kind === 'oops'
                ? 'bg-[#2E0D17] border-[#5C1D2E]/50'
                : 'bg-gradient-to-r from-[#E11D48]/20 via-[#2E0D17] to-[#FF6B00]/20 border-[#E11D48]/50'
            }`}
          >
            {lastSpinResult.kind === 'respin' ? (
              <>
                <p className="text-sm font-extrabold text-[#FF6B00]">
                  Lucky! You won 1 Free Respin!
                </p>
                <p className="text-[11px] text-zinc-300">
                  +1 Free Spin granted — spin again right away!
                </p>
              </>
            ) : lastSpinResult.kind === 'oops' ? (
              <>
                <p className="text-sm font-extrabold text-[#FDA4AF]">
                  Oops! No coins this time—unlock an extra spin below!
                </p>
                <p className="text-[11px] text-zinc-400">0 Coins added</p>
              </>
            ) : (
              <>
                <p className="text-sm font-extrabold text-white">
                  You won +{lastSpinResult.coins.toLocaleString()} Coins!
                </p>
                <p className="text-[11px] text-[#FDA4AF]">
                  Added straight to your tournament wallet.
                </p>
              </>
            )}
          </div>
        )}

        {/* Action Controls */}
        <div className="relative w-full space-y-2.5 pt-1">
          {totalSpinsAvailable > 0 && (
            <button
              type="button"
              disabled={spinning}
              onClick={handleSpinNow}
              className="w-full min-h-[52px] px-5 rounded-2xl bg-gradient-to-r from-[#E11D48] via-[#BE123C] to-[#FF6B00] text-white font-extrabold text-sm sm:text-base shadow-[0_0_26px_rgba(225,29,72,0.45)] hover:brightness-110 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-wait"
            >
              <span>
                {spinning
                  ? 'Spinning the Wheel...'
                  : freeSpinsLeft > 0
                    ? 'Spin Free Wheel Now!'
                    : `Spin Extra Wheel (${extraSpinsAvailable} Left)`}
              </span>
            </button>
          )}

          {(totalSpinsAvailable === 0 || isOopsHighlight) && canUnlockMoreExtra && (
            <button
              type="button"
              disabled={spinning}
              onClick={onUnlockExtraSpin}
              className={`w-full min-h-[52px] px-4 rounded-2xl bg-gradient-to-r from-[#E11D48] to-[#FF6B00] text-white font-extrabold text-sm hover:brightness-110 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                isOopsHighlight
                  ? 'ring-2 ring-white/80 shadow-[0_0_32px_rgba(255,107,0,0.75)] animate-pulse'
                  : 'shadow-[0_0_26px_rgba(225,29,72,0.5)]'
              }`}
            >
              <span>Unlock Extra Spin (Partner Offer)</span>
            </button>
          )}

          {totalSpinsAvailable === 0 && !canUnlockMoreExtra && (
            <div className="rounded-2xl bg-white/[0.04] border border-[#5C1D2E]/50 px-4 py-3 text-xs font-semibold text-[#C4BDB0]">
              All daily spins claimed (1 Free + 3 Extra)! Come back tomorrow for a fresh Free Spin.
            </div>
          )}

          <p className="text-[11px] font-mono-num text-[#94A3B8]">
            Free Spin: {freeSpinsLeft}/1 · Extra Partner Spins Unlocked:{' '}
            {spinState.extraSpinsUnlocked}/{MAX_EXTRA_SPINS_PER_DAY}
          </p>
        </div>
      </div>
    </div>
  );
};
