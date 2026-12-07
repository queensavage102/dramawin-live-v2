import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, Sparkles, X } from 'lucide-react';

export const WALKTHROUGH_STORAGE_KEY = 'dramawin_walkthrough_done_v1';

export function hasCompletedWalkthrough(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(WALKTHROUGH_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markWalkthroughCompleted(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WALKTHROUGH_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage quota errors
  }
}

interface TourStepSpec {
  id: string;
  targetSelector: string;
  roundedClass: string;
  padding: number;
  isFixedTarget?: boolean;
  label: string;
  description: string;
}

const TOUR_STEPS: TourStepSpec[] = [
  {
    id: 'spin-wheel',
    targetSelector: '[data-tour-id="tour-spin-wheel"]',
    roundedClass: 'rounded-xl',
    padding: 5,
    isFixedTarget: true,
    label: 'Daily Bonus Spin',
    description: '🎡 Lucky Spin Wheel — Tap here daily for a free spin to win bonus coins!',
  },
  {
    id: 'daily-vault',
    targetSelector: '[data-tour-id="tour-daily-vault"]',
    roundedClass: 'rounded-xl',
    padding: 5,
    isFixedTarget: true,
    label: 'Vault & Promo Rewards',
    description:
      '🎁 Daily Vault & Rewards — Claim daily check-ins, play mini-games, and redeem promo codes for free coins.',
  },
  {
    id: 'watch-party',
    targetSelector: '[data-tour-id="tour-watch-party"]',
    roundedClass: 'rounded-2xl',
    padding: 4,
    isFixedTarget: false,
    label: 'Real-Time Rooms',
    description:
      '🍿 Live Watch Party — Create a room or join friends to watch and chat together in real time.',
  },
  {
    id: 'ai-assistant',
    targetSelector: '[data-tour-id="tour-ai-assistant"]',
    roundedClass: 'rounded-full',
    padding: 5,
    isFixedTarget: true,
    label: '24/7 Support & Picks',
    description:
      '✨ AI Concierge — Need help, drama recommendations, or support? Tap me anytime!',
  },
];

interface TargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

interface SpotlightWalkthroughProps {
  open: boolean;
  onClose: () => void;
}

export const SpotlightWalkthrough: React.FC<SpotlightWalkthroughProps> = ({ open, onClose }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetBox, setTargetBox] = useState<TargetBox | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));
  const [tooltipHeight, setTooltipHeight] = useState(176);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const currentStep = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  const finishTour = useCallback(() => {
    markWalkthroughCompleted();
    setStepIndex(0);
    onClose();
  }, [onClose]);

  const handleNext = useCallback(() => {
    if (stepIndex < TOUR_STEPS.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      finishTour();
    }
  }, [finishTour, stepIndex]);

  const measureTarget = useCallback(() => {
    if (!open || typeof document === 'undefined' || typeof window === 'undefined') return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
    if (!el) {
      setTargetBox(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      setTargetBox(null);
      return;
    }
    setTargetBox({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
      right: r.right,
    });
  }, [currentStep.targetSelector, open]);

  // Reset to step 0 when opened
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  // Scroll non-fixed target into comfortable view on step change & track resize/scroll
  useEffect(() => {
    if (!open) return;

    const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
    if (el && !currentStep.isFixedTarget) {
      const r = el.getBoundingClientRect();
      const comfortablyVisible =
        r.top >= 72 && r.bottom <= window.innerHeight - 210;
      if (!comfortablyVisible) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    measureTarget();
    const rafId = window.requestAnimationFrame(() => measureTarget());
    const settleTimer1 = window.setTimeout(() => measureTarget(), 140);
    const settleTimer2 = window.setTimeout(() => measureTarget(), 360);

    const handleSync = () => measureTarget();
    window.addEventListener('resize', handleSync);
    window.addEventListener('scroll', handleSync, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer1);
      window.clearTimeout(settleTimer2);
      window.removeEventListener('resize', handleSync);
      window.removeEventListener('scroll', handleSync, true);
    };
  }, [currentStep.isFixedTarget, currentStep.targetSelector, measureTarget, open, stepIndex]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishTour();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finishTour, handleNext, open]);

  useLayoutEffect(() => {
    if (!open || !tooltipRef.current) return;
    const measuredH = tooltipRef.current.offsetHeight;
    if (measuredH > 0 && Math.abs(measuredH - tooltipHeight) > 2) {
      setTooltipHeight(measuredH);
    }
  }, [open, stepIndex, tooltipHeight, viewport.w]);

  if (!open) return null;

  const pad = currentStep.padding;
  const edgeMargin = 12;
  const tooltipWidth = Math.min(340, Math.max(240, viewport.w - edgeMargin * 2));

  let highlightStyle: React.CSSProperties | null = null;
  let tooltipTop = Math.max(edgeMargin, Math.round((viewport.h - tooltipHeight) / 2));
  let tooltipLeft = Math.round((viewport.w - tooltipWidth) / 2);
  let placeAbove = false;
  let showArrow = false;
  let arrowLeft = Math.round(tooltipWidth / 2 - 6);

  if (targetBox) {
    const spotTop = Math.max(2, targetBox.top - pad);
    const spotLeft = Math.max(2, targetBox.left - pad);
    const spotRight = Math.min(viewport.w - 2, targetBox.right + pad);
    const spotBottom = Math.min(viewport.h - 2, targetBox.bottom + pad);
    const spotWidth = Math.max(24, spotRight - spotLeft);
    const spotHeight = Math.max(24, spotBottom - spotTop);

    highlightStyle = {
      top: spotTop,
      left: spotLeft,
      width: spotWidth,
      height: spotHeight,
    };

    const targetCenterX = spotLeft + spotWidth / 2;
    tooltipLeft = Math.min(
      Math.max(edgeMargin, targetCenterX - tooltipWidth / 2),
      viewport.w - tooltipWidth - edgeMargin
    );

    const gap = 14;
    const spaceBelow = viewport.h - spotBottom - edgeMargin;
    const spaceAbove = spotTop - edgeMargin;

    if (spaceBelow >= tooltipHeight + gap) {
      placeAbove = false;
      tooltipTop = Math.min(viewport.h - tooltipHeight - edgeMargin, spotBottom + gap);
    } else if (spaceAbove >= tooltipHeight + gap) {
      placeAbove = true;
      tooltipTop = Math.max(edgeMargin, spotTop - tooltipHeight - gap);
    } else if (spaceBelow >= spaceAbove) {
      placeAbove = false;
      tooltipTop = Math.min(
        viewport.h - tooltipHeight - edgeMargin,
        Math.max(edgeMargin, spotBottom + gap)
      );
    } else {
      placeAbove = true;
      tooltipTop = Math.max(edgeMargin, spotTop - tooltipHeight - gap);
    }

    showArrow = true;
    arrowLeft = Math.min(
      Math.max(18, targetCenterX - tooltipLeft - 6),
      tooltipWidth - 30
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`App Walkthrough Step ${stepIndex + 1} of ${TOUR_STEPS.length}`}
      className="fixed inset-0 z-[9990] pointer-events-auto"
    >
      {/* Click-blocking backdrop (transparent when spotlight cutout handles bg-black/75, dimmed fallback if target missing) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed inset-0 ${highlightStyle ? 'bg-transparent' : 'bg-black/75'}`}
      />

      {/* Spotlight Cutout Dimmer (bg-black/75 equivalent around the highlighted button) */}
      {highlightStyle && (
        <>
          <div
            aria-hidden="true"
            style={{
              ...highlightStyle,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.75)',
            }}
            className={`fixed pointer-events-none transition-all duration-300 ease-out ${currentStep.roundedClass}`}
          />
          <div
            aria-hidden="true"
            style={highlightStyle}
            className={`fixed pointer-events-none ring-2 ring-indigo-400 shadow-lg shadow-indigo-500/50 bg-indigo-500/[0.06] animate-pulse transition-all duration-300 ease-out ${currentStep.roundedClass}`}
          />
        </>
      )}

      {/* Sleek Black & Indigo Tooltip Card */}
      <div
        ref={tooltipRef}
        style={{
          top: tooltipTop,
          left: tooltipLeft,
          width: tooltipWidth,
        }}
        className="fixed z-[9992] rounded-2xl bg-[#070912]/95 border border-indigo-400/60 shadow-[0_22px_56px_rgba(0,0,0,0.95),0_0_32px_rgba(99,102,241,0.38)] backdrop-blur-xl p-4 text-white transition-all duration-300 ease-out"
      >
        {showArrow && (
          <span
            aria-hidden="true"
            style={{ left: arrowLeft }}
            className={`absolute w-3 h-3 rotate-45 bg-[#070912] border-indigo-400/60 ${
              placeAbove
                ? '-bottom-1.5 border-r border-b'
                : '-top-1.5 border-l border-t'
            }`}
          />
        )}

        <div className="flex items-center justify-between gap-2 pb-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/45 text-[10px] font-bold uppercase tracking-wider text-indigo-200">
            <Sparkles className="w-3 h-3 text-indigo-300 shrink-0" />
            <span>{currentStep.label}</span>
          </div>

          <button
            type="button"
            onClick={finishTour}
            aria-label="Close walkthrough tour"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-xs sm:text-[13px] leading-relaxed text-slate-100 font-medium">
          {currentStep.description}
        </p>

        {/* Progress Dots + Skip & Next Controls */}
        <div className="mt-3.5 pt-2.5 border-t border-indigo-500/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === stepIndex
                    ? 'w-5 bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.85)]'
                    : idx < stepIndex
                      ? 'w-1.5 bg-indigo-400/60'
                      : 'w-1.5 bg-white/20'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={finishTour}
              className="min-h-[34px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-slate-300 hover:text-white transition cursor-pointer"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[34px] px-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 hover:brightness-110 active:scale-[0.98] border border-indigo-300/40 text-[11px] font-bold text-white shadow-[0_6px_18px_rgba(99,102,241,0.45)] inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
            >
              <span>
                {stepIndex < TOUR_STEPS.length - 1
                  ? `Next (${stepIndex + 1}/4)`
                  : 'Finish (4/4)'}
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
